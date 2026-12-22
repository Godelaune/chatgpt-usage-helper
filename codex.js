import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {existsSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {join,delimiter} from 'node:path'

export function windows(data) {
  const limits = data.rateLimitsByLimitId?.codex ?? data.rateLimits
  if (!limits) throw Error('Keine Kontingente erhalten.')
  function find(minutes) {
    const w = [limits.primary,limits.secondary].find(x => x?.windowDurationMins === minutes)
    if (!Number.isFinite(w?.usedPercent)) return null
    return {left: Math.max(0, Math.min(100,100-w.usedPercent)),
      reset: Number.isFinite(w.resetsAt) ? w.resetsAt*1000 : null}
  }
  return {short:find(300), week:find(10080)}
}

export async function workspaceId(home){
  try{
    const data=JSON.parse(await readFile(join(home,'auth.json'),'utf8'))
    return data.tokens?.account_id || null
  }catch{return null}
}

export async function connect(home,workspace='') {
  const env = {...process.env,CODEX_HOME:home}
  for (const key of ['OPENAI_API_KEY','CODEX_API_KEY','CODEX_ACCESS_TOKEN','CODEX_INTERNAL_ORIGINATOR_OVERRIDE']) delete env[key]
  let bin = process.env.CODEX_BIN || 'codex'
  if(process.platform==='win32' && !process.env.CODEX_BIN){
    for(const dir of (process.env.PATH||'').split(delimiter).filter(Boolean)){
      const exe=join(dir,'codex.exe')
      const js=join(dir,'node_modules','@openai','codex','bin','codex.js')
      if(existsSync(exe)){bin=exe;break}
      if(existsSync(js)){bin=js;break}
    }
  }
  const args = ['app-server','-c','cli_auth_credentials_store="file"']
  if(workspace)args.push('-c','forced_chatgpt_workspace_id='+JSON.stringify(workspace))
  if (process.platform==='win32' && /\.cmd$/i.test(bin)) {
    throw Error('Bitte CODEX_BIN auf codex.exe oder codex.js setzen.')
  }
  if (/\.js$/i.test(bin)) { args.unshift(bin); bin=process.execPath }
  const proc=spawn(bin,args,{env,cwd:home,windowsHide:true,stdio:['pipe','pipe','ignore']})
  const pending=new Map()
  let seq=0, stopped=false
  const exited=once(proc,'close').catch(()=>{})
  function fail(message){
    stopped=true
    for(const p of pending.values()) p.reject(Error(message))
    pending.clear()
  }
  proc.on('error',()=>fail('Codex CLI konnte nicht gestartet werden. Installation und CODEX_BIN prüfen.'))
  proc.stdin.on('error',()=>fail('Verbindung zu Codex unterbrochen.'))
  proc.on('close',()=>fail('Codex wurde beendet.'))
  const lines=createInterface({input:proc.stdout})
  lines.on('line',line=>{
    let msg
    try {msg=JSON.parse(line)} catch {return}
    const id=msg.method==='account/login/completed'?'login':msg.id
    const p=pending.get(id)
    if(!p) return
    pending.delete(id)
    if(msg.error) p.reject(Error(p.message))
    else p.resolve(msg.params ?? msg.result)
  })
  function wait(id,message,ms=30000){
    let timer
    return new Promise((resolve,reject)=>{
      if(stopped) return reject(Error('Codex ist nicht erreichbar.'))
      pending.set(id,{resolve,reject,message})
      timer=setTimeout(()=>reject(Error('Zeitüberschreitung bei Codex.')),ms)
    }).finally(()=>{clearTimeout(timer);pending.delete(id)})
  }
  function send(msg){proc.stdin.write(JSON.stringify(msg)+'\n')}
  function request(method,params,message){
    const id=++seq
    const result=wait(id,message)
    send({id,method,params})
    return result
  }
  async function close(){
    proc.stdin.end()
    const timer=setTimeout(()=>proc.kill(),1200)
    await exited
    clearTimeout(timer)
  }
  async function identity(){
    const {account}=await request('account/read',{refreshToken:false},'Konto konnte nicht gelesen werden.')
    if(!account?.email) throw Error('Bitte das Konto erneut verbinden.')
    const plan=['team','business'].includes(account.planType?.toLowerCase())?'Business':account.planType
    return {email:account.email,plan,workspaceName:account.workspaceName||account.accountName}
  }
  try{
    await request('initialize',{clientInfo:{name:'quota_monitor',title:'Quota',version:'1.0.0'}},'Codex-Initialisierung fehlgeschlagen.')
    send({method:'initialized'})
    return {
      close,
      async login(device=false){
        const done=wait('login','',15*60*1000).then(r=>!!r.success,()=>false)
        const result=await request('account/login/start',device?{type:'chatgptDeviceCode'}:{type:'chatgpt',codexStreamlinedLogin:false},'Anmeldung fehlgeschlagen. Netzwerk und Codex-Version prüfen oder andere Anmeldemethode wählen.')
        const verificationUrl=device?result.verificationUrl:result.authUrl
        const userCode=device?result.userCode:null
        if(!verificationUrl || !['https://auth.openai.com','https://chatgpt.com'].includes(new URL(verificationUrl).origin) || (device && !userCode)) throw Error('Ungültige Anmeldeantwort.')
        return {verificationUrl,userCode,done}
      },
      identity,
      async limits(){
        const data=await request('account/rateLimits/read',{},'Abruf fehlgeschlagen. Verbindung und Anmeldung prüfen.')
        return {...windows(data),updated:Date.now()}
      }
    }
  }catch(e){await close();throw e}
}
