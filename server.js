import http from 'node:http'
import {randomUUID} from 'node:crypto'
import {join,resolve} from 'node:path'
import {homedir} from 'node:os'
import {mkdir,readdir,readFile,writeFile,rm} from 'node:fs/promises'
import {connect,workspaceId} from './codex.js'

process.umask(0o077)
const root=resolve(process.env.QUOTA_HOME || join(homedir(),'.quota-monitor'))
const port=Number(process.env.PORT || 3210)
await mkdir(root,{recursive:true,mode:0o700})
const accounts=new Map()
const jobs=new Map()
const directory=id=>join(root,id)
const remove=id=>rm(directory(id),{recursive:true,force:true,maxRetries:4})
for(const entry of await readdir(root,{withFileTypes:true})){
  if(!entry.isDirectory() || !/^[a-f0-9-]{36}$/.test(entry.name)) continue
  const id=entry.name
  try{
    const label=await readFile(join(directory(id),'label'),'utf8')
    accounts.set(id,{id,label,workspace:await workspaceId(directory(id))})
  }catch(e){if(e.code!=='ENOENT')throw e}
}

let active=0
const queue=[]
function refresh(a){
  if(a.task) return a.task
  a.task=(async()=>{
    if(active>=4) await new Promise(resolve=>queue.push(resolve))
    active++
    let c
    try{
      c=await connect(directory(a.id))
      Object.assign(a,await c.read(),{error:null})
    }catch(e){a.error=e.message}
    finally{
      await c?.close()
      active--
      queue.shift()?.()
      delete a.task
    }
  })()
  return a.task
}
async function startLogin(label,device,workspace){
  const id=randomUUID()
  const home=directory(id)
  await mkdir(home,{mode:0o700})
  let c
  try{
    c=await connect(home,workspace)
    const {verificationUrl,userCode,done}=await c.login(device)
    const job={status:'waiting',cancel:()=>c.close()}
    jobs.set(id,job)
    async function finish(){
      try{
        const success=await done
        await c.close()
        const actual=await workspaceId(home)
        if(!success || job.cancelled || (workspace && actual?.toLowerCase()!==workspace)) throw Error()
        await writeFile(join(home,'label'),label)
        const a={id,label,workspace:actual}
        accounts.set(id,a)
        refresh(a)
        job.status='ok'
      }catch{
        job.status='failed'
        await remove(id).catch(()=>console.warn('Unvollständiges Profil konnte nicht entfernt werden.',id))
      }
      setTimeout(()=>jobs.delete(id),60000).unref()
    }
    finish()
    return {id,verificationUrl,userCode}
  }catch(e){await c?.close();await remove(id);throw e}
}
const assets=new Map([['/',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/style.css',['style.css','text/css']]])
assets.set('/planner.js',['planner.js','text/javascript'])
assets.set('/theme.js',['theme.js','text/javascript'])
assets.set('/favicon.svg',['favicon.svg','image/svg+xml'])
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  function json(data,status=200){
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify(data))
  }
  const host=req.headers.host
  if(!['localhost:'+port,'127.0.0.1:'+port].includes(host) ||
     (req.headers.origin && req.headers.origin!=='http://'+host))return json({},403)
  try{
    const path=req.url
    if(req.method==='GET' && assets.has(path)){
      const [file,mime]=assets.get(path)
      const content=await readFile(new URL('./public/'+file,import.meta.url))
      res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'})
      return res.end(content)
    }
    if(req.headers['x-quota']!=='1')return json({},403)
    if(req.method==='GET' && path==='/api/accounts'){
      const seen=new Set()
      return json([...accounts.values()].map(({task,workspace,...a})=>{
        const key=workspace && a.email && JSON.stringify([workspace,a.email.toLowerCase()])
        const duplicate=!!key && seen.has(key)
        if(key)seen.add(key)
        return {...a,workspaceHint:workspace?.slice(-8),duplicate,busy:!!task}
      }))
    }
    if(req.method!=='POST')return json({},404)
    let body=''
    req.setEncoding('utf8')
    for await(const part of req){body+=part;if(body.length>2048)return json({},413)}
    const {id,label,device,workspace=''}=JSON.parse(body||'{}')
    const name=String(label||'').trim().slice(0,50)
    if(path==='/api/rename' && accounts.has(id)){
      const a=accounts.get(id)
      await writeFile(join(directory(id),'label'),name)
      a.label=name
      return json({})
    }
    if(path==='/api/login'){
      if(typeof workspace!=='string'||(workspace&&!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(workspace)))return json({error:'Bitte eine gültige Workspace-ID eingeben.'},400)
      try{return json(await startLogin(name,device===true,workspace.toLowerCase()))}
      catch(e){return json({error:e.message},502)}
    }
    if(path==='/api/status')return json({status:accounts.has(id)?'ok':jobs.get(id)?.status||'failed'})
    if(path==='/api/cancel'){
      const job=jobs.get(id)
      if(job?.status==='waiting'){job.cancelled=true;await job.cancel()}
      return json({})
    }
    if(path==='/api/refresh'){
      for(const a of accounts.values())if(!a.deleting)refresh(a)
      return json({})
    }
    if(path==='/api/remove' && accounts.has(id)){
      const a=accounts.get(id)
      a.deleting=true
      try{await a.task;await remove(id);accounts.delete(id)}
      finally{delete a.deleting}
      return json({})
    }
    json({},404)
  }catch{json({error:'Aktion fehlgeschlagen. Bitte erneut versuchen.'},500)}
})
server.listen(port,'127.0.0.1',()=>console.log('Quota läuft auf http://127.0.0.1:'+port))
for(const a of accounts.values())refresh(a)
