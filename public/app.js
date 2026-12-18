const $=id=>document.getElementById(id)
const login=$('login')
let demo=false, accounts=[], timer, attempt, selected
const now=Date.now()
const sample=[['Privat','alex',82,61,163,4690],['Arbeit','team',36,78,87,7610],['Projekte','studio',12,42,44,1870]].map(([label,name,s,w,x,y])=>({
  label,email:name+'@example.com',plan:name==='team'?'Business':'Plus',updated:now,
  short:{left:s,reset:now+x*60000},week:{left:w,reset:now+y*60000}
}))
async function api(action,data){
  const res=await fetch('/api/'+action,{headers:{'X-Quota':'1'},method:data?'POST':'GET',body:JSON.stringify(data)})
  const result=await res.json()
  if(!res.ok)throw Error(result.error||'Server nicht erreichbar.')
  return result
}
function element(tag,cls='',text=''){
  const el=document.createElement(tag)
  el.className=cls
  el.textContent=text
  return el
}
const clock=new Intl.DateTimeFormat('de-DE',{hour:'2-digit',minute:'2-digit'})
const date=new Intl.DateTimeFormat('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
function metric(w,title,cls){
  const cell=element('div',cls+(w?.left<=15?' low':''))
  const value=element('div','value')
  value.append(element('small','',title),element('strong','',w?w.left.toLocaleString('de-DE')+' %':'—'))
  if(w)value.append(element('span','','übrig'))
  const bar=element('div','bar'),fill=element('i')
  fill.style.width=(w?.left||0)+'%'
  bar.append(fill)
  const time=element('div','time')
  if(w?.reset){
    const m=Math.ceil((w.reset-Date.now())/60000)
    const duration=m>=1440?Math.floor(m/1440)+' T '+Math.floor(m%1440/60)+' Std.':m>=60?Math.floor(m/60)+' Std. '+m%60+' Min.':m+' Min.'
    time.append(element('b','',m>0?'Reset in '+duration:'Reset-Zeit erreicht'),date.format(w.reset)+' Uhr')
  }else time.textContent=w?'Reset unbekannt':'Nicht verfügbar'
  cell.append(value,bar,time)
  return cell
}
function render(){
  const data=demo?sample:accounts
  const busy=data.some(a=>a.busy)
  $('demo').textContent=demo?'Demo beenden':'Demo ansehen'
  $('subtitle').textContent=demo?'Demo mit Beispieldaten':data.length?data.length+(data.length===1?' ChatGPT-Konto':' ChatGPT-Konten')+' · Codex-Nutzung':'Verfügbare Codex-Nutzung deiner ChatGPT-Konten'
  $('empty').hidden=!!data.length
  $('list').hidden=!data.length
  $('refresh').hidden=demo||!data.length
  $('refresh').disabled=busy
  $('status').textContent=demo?'Beispieldaten · keine Live-Werte':busy?'Wird aktualisiert …':data.length?'Automatische Aktualisierung alle 5 Minuten':''
  $('zone').textContent=data.length?'Ortszeit · '+Intl.DateTimeFormat().resolvedOptions().timeZone:''
  $('rows').replaceChildren(...data.map(a=>{
    const row=element('article','row')
    const person=element('div','person')
    const name=a.label||a.workspaceName||a.email||'ChatGPT'
    const details=element('div')
    details.append(element('strong','',name))
    if(name!==a.email&&a.email)details.append(element('span','meta',a.email))
    if(a.workspaceHint && a.plan==='Business')details.append(element('span','meta','Workspace · …'+a.workspaceHint))
    if(a.duplicate)details.append(element('span','error','Dieser Workspace ist bereits verbunden.'))
    if(!demo){
      const edit=element('button','ghost edit','Name ändern')
      edit.onclick=()=>{
        selected=a.id
        $('newName').value=a.label||a.workspaceName||''
        $('rename').showModal()
      }
      details.append(edit)
    }
    if(a.updated)details.append(element('span','meta',[a.plan,'Stand '+clock.format(a.updated)+' Uhr'].filter(Boolean).join(' · ')))
    person.append(element('span','avatar',name[0].toUpperCase()),details)
    row.append(person)
    if(a.updated){
      row.append(metric(a.short,'5 Stunden','short'),metric(a.week,'Woche','week'))
      if(a.error){
        details.append(element('span','error','Veraltet · '+a.error))
        row.querySelectorAll('.short,.week').forEach(el=>el.classList.add('stale'))
      }
    }else row.append(element('div',a.error?'error':'error meta',a.error||'Daten werden geladen …'))
    if(!demo){
      const btn=element('button','ghost delete','×')
      btn.title=name+' entfernen'
      btn.setAttribute('aria-label',btn.title)
      btn.onclick=()=>{
        selected=a.id
        $('remove').querySelector('p').textContent='Das lokale Anmeldeprofil für '+name+' wird gelöscht. Dein ChatGPT-Konto bleibt bestehen.'
        $('remove').showModal()
      }
      row.append(btn)
    }
    return row
  }))
}
function error(e){
  $('alert').hidden=false
  $('alert').textContent=e.message||'Keine Verbindung zum Server.'
}
let generation=0
async function load(refresh=false){
  const version=++generation
  clearTimeout(timer)
  try{
    if(refresh)await api('refresh',{})
    const result=await api('accounts')
    if(version!==generation)return
    accounts=result
    if(attempt?.id && accounts.some(a=>a.id===attempt.id))complete(attempt)
    $('alert').hidden=true
    render()
    if(accounts.some(a=>a.busy))timer=setTimeout(load,1200)
  }catch(e){error(e);timer=setTimeout(load,10000)}
}
$('saveName').onclick=async()=>{
  $('rename').close()
  try{await api('rename',{id:selected,label:$('newName').value});load()}catch(e){error(e)}
}
$('newName').onkeydown=e=>{if(e.key==='Enter')$('saveName').click()}
$('confirm').onclick=async()=>{
  $('remove').close()
  try{await api('remove',{id:selected});load()}catch(e){error(e)}
}
$('demo').onclick=()=>{demo=!demo;render()}
$('refresh').onclick=()=>load(true)
$('add').onclick=()=>{
  $('choices').hidden=false
  $('pending').hidden=true
  $('label').value=''
  $('workspace').value=''
  $('business').open=false
  login.showModal()
}
$('first').onclick=()=>{$('add').click();start(false)}
document.querySelectorAll('.close,#cancel').forEach(b=>b.onclick=()=>b.closest('dialog').close())
login.onclose=()=>{
  if(attempt?.id)api('cancel',{id:attempt.id}).catch(error)
  attempt=null
}
$('direct').onclick=()=>start(false)
$('device').onclick=()=>start(true)
async function start(device){
  const current=attempt={}
  $('choices').hidden=true
  $('pending').hidden=false
  $('hint').textContent='Verbindung zu OpenAI wird vorbereitet …'
  $('code').hidden=$('url').hidden=$('warning').hidden=true
  const tab=device?null:window.open('about:blank','_blank')
  if(tab)tab.opener=null
  try{
    const {id,userCode,verificationUrl}=await api('login',{device,label:$('label').value,workspace:$('workspace').value.trim()})
    if(current!==attempt){tab?.close();await api('cancel',{id});return}
    current.id=id
    $('url').href=verificationUrl
    $('url').hidden=false
    $('code').hidden=$('warning').hidden=!device
    $('code').textContent=userCode||''
    $('hint').textContent=device?'Öffne OpenAI und bestätige diesen Gerätecode.':'Schließe die Anmeldung bei OpenAI ab. Falls sich kein Tab öffnet, nutze den Link unten.'
    current.tab=tab
    try{if(tab)tab.location.replace(verificationUrl)}catch{}
    while(current===attempt){
      await new Promise(resolve=>setTimeout(resolve,1500))
      if(current!==attempt)return
      let status
      try{({status}=await api('status',{id}))}catch{load();continue}
      if(current!==attempt)return
      if(status==='failed')throw Error('Anmeldung abgebrochen, abgelaufen oder falscher Workspace. Bitte erneut versuchen.')
      if(status==='ok'){
        complete(current)
        await load()
        return
      }
    }
  }catch(e){
    if(!current.id)tab?.close()
    if(current===attempt){
      $('hint').textContent=e.message
      $('code').hidden=$('url').hidden=$('warning').hidden=true
    }
  }
}
function complete(current){
  if(attempt!==current)return
  attempt=null
  demo=false
  login.close()
  try{current.tab?.close()}catch{}
}
window.addEventListener('focus',()=>load())
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()})
setInterval(()=>{if(!demo)load(true)},300000)
setInterval(()=>{if(!document.querySelector('button.delete:focus'))render()},30000)
load()
