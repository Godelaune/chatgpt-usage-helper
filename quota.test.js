import test from 'node:test'
import assert from 'node:assert/strict'
import {windows} from './codex.js'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'

test('Dauer statt Reihenfolge, leere Werte und anderer Limit-Typ',()=>{
  const primary={windowDurationMins:10080,usedPercent:100,resetsAt:1700000000}
  const secondary={windowDurationMins:300,usedPercent:0,resetsAt:null}
  const codex={primary,secondary}
  assert.deepEqual(windows({rateLimitsByLimitId:{codex},rateLimits:{}}),{
    short:{left:100,reset:null},week:{left:0,reset:1700000000000}
  })
  assert.deepEqual(windows({rateLimits:{primary:{...primary,windowDurationMins:60}}}),{short:null,week:null})
  assert.throws(()=>windows({}))
})

test('Zwei getrennte Profile, Neustart, Zugriffsschutz und Entfernen',{timeout:30000},async t=>{
  const root=await mkdtemp(resolve('test-data-'))
  const cli=join(root,'fake.js')
  await writeFile(cli,`
    import {createInterface} from 'node:readline'
    import {basename} from 'node:path'
    import {writeFileSync} from 'node:fs'
    const send=x=>console.log(JSON.stringify(x))
    for await(const line of createInterface({input:process.stdin})){
      const {id,method,params}=JSON.parse(line)
      if(!id)continue
      let result={}
      if(method==='account/login/start'){
        const forced=process.argv.find(arg=>arg.startsWith('forced_chatgpt_workspace_id='))
        const account_id=forced?JSON.parse(forced.split('=')[1]):basename(process.env.CODEX_HOME)
        writeFileSync('auth.json',JSON.stringify({tokens:{account_id}}))
        result=params.type==='chatgpt'?{authUrl:'https://auth.openai.com/'}:{verificationUrl:'https://auth.openai.com/codex/device',userCode:'TEST'}
        send({method:'account/login/completed',params:{success:true}})
      }
      if(method==='account/read')result={account:{email:'same@example.com',planType:'team'}}
      if(method==='account/rateLimits/read')result={rateLimits:{primary:{usedPercent:17,windowDurationMins:300}}}
      send({id,result})
    }
  `)
  let proc
  const stop=async()=>{if(proc && proc.exitCode===null){const done=once(proc,'exit');proc.kill();await done}}
  t.after(async()=>{await stop();await rm(root,{recursive:true,force:true,maxRetries:5})})
  const start=async()=>{
    proc=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'18327',QUOTA_HOME:root,CODEX_BIN:cli},stdio:['ignore','pipe','inherit']})
    await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('Start fehlgeschlagen')})])
  }
  const base='http://127.0.0.1:18327/api/'
  async function api(path,body){
    const res=await fetch(base+path,{headers:{'X-Quota':'1'},method:body?'POST':'GET',body:JSON.stringify(body)})
    assert.equal(res.status,200)
    return res.json()
  }
  await start()
  assert.equal((await fetch(base+'accounts')).status,403)
  assert.equal((await fetch(base+'accounts',{headers:{'X-Quota':'1',Origin:'https://example.org'}})).status,403)
  for(const device of [false,true]){
    const r=await api('login',{device,label:device?'B':'A',workspace:device?'00000000-0000-4000-8000-000000000001':''})
    assert.equal(r.userCode,device?'TEST':null)
    while((await api('status',{id:r.id})).status==='waiting')await new Promise(r=>setTimeout(r,50))
  }
  async function loaded(){
    let a
    do{await new Promise(r=>setTimeout(r,100));a=await api('accounts')}while(a.some(x=>x.busy))
    assert.equal(a.length,2)
    assert.equal(a[0].email,a[1].email)
    assert.notEqual(a[0].workspaceHint,a[1].workspaceHint)
    assert.equal(a.find(x=>x.label==='B').workspaceHint,'00000001')
    assert.ok(a.every(x=>x.plan==='Business'&&!x.duplicate))
    assert.equal(a[0].short.left,83)
    assert.equal(a[0].week,null)
    return a
  }
  const first=(await loaded()).find(x=>x.label==='A')
  await api('rename',{id:first.id,label:'Beispiel GmbH'})
  await stop()
  await start()
  const a=await loaded()
  assert.equal(a.find(x=>x.id===first.id).label,'Beispiel GmbH')
  assert.equal((await api('status',{id:first.id})).status,'ok')
  await api('remove',{id:a[0].id})
  assert.equal((await api('accounts')).length,1)
})
