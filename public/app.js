import {plan,hour,horizon} from './planner.js'
const $=id=>document.getElementById(id)
const login=$('login')
let demo=false, accounts=[], timer, attempt, selected
const now=Date.now()
const sample=[['Privat','alex',82,61,163,4690],['Arbeit','team',36,78,87,265],['Projekte','studio',0,42,44,1870]].map(([label,name,s,w,x,y])=>({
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
let timeline=location.hash==='#zeitleiste'
function switchView(value){
  timeline=value
  history.replaceState(null,'',value?'#zeitleiste':location.pathname)
  $('cursor').value=0
  render()
}
$('overview').onclick=()=>switchView(false)
$('timeline').onclick=()=>switchView(true)
$('cursor').oninput=()=>drawPlan(demo?sample:accounts)
$('backNow').onclick=()=>{$('cursor').value=0;$('cursor').oninput()}
const pct=n=>n==null?'—':n.toLocaleString('de-DE')+' %'
function weekBar(left){
  const bar=element('i','weekBar')
  bar.setAttribute('aria-hidden','true')
  bar.style.setProperty('--left',left+'%')
  return bar
}
function drawPlan(data){
  const start=demo?now:Date.now()
  const offset=Number($('cursor').value)
  const {rows,best,at}=plan(data,start,offset)
  const position=t=>100*(t-start)/horizon+'%'
  const time=offset?'Um '+clock.format(at)+' Uhr':'Jetzt'
  $('when').textContent=time+' · '+rows.filter(r=>r.score>0).length+' nutzbar'
  $('backNow').hidden=!offset
  $('cursor').setAttribute('aria-valuetext',clock.format(at)+' Uhr')
  $('choice').textContent=best?time+' empfohlen · '+best.name:time+' keine sichere Empfehlung'
  const identity=best?[best.account.email!==best.name?best.account.email:null,best.account.workspaceHint?'…'+best.account.workspaceHint:null].filter(Boolean).join(' · '):''
  $('reason').textContent=best?(identity?identity+' · ':'')+'5 Std. '+pct(best.s)+' · Woche '+pct(best.w)+' übrig. Bevorzugt wird das Konto mit der größten Reserve im knapperen der beiden Limits.':'Beide Kontingente müssen verfügbar und aktuell sein.'
  $('ticks').replaceChildren(...Array.from({length:7},(_,i)=>element('span','',clock.format(start+i*hour))))
  $('lanes').replaceChildren(...rows.map(r=>{
    const {account:a}=r
    const row=element('article','planGrid lane'+(r===best?' picked':''))
    const info=element('div','laneInfo')
    const name=element('strong','',r.name)
    const dot=element('span','state '+(r.issue?'unknown':r.ready?'usable':'blocked'))
    const left=a.short?.left
    const state=r.issue||(r.ready?'Jetzt nutzbar':'Jetzt erschöpft')
    dot.title=state+' · 5 Std. '+(left==null?'unbekannt':pct(left)+' übrig')
    dot.style.setProperty('--left',(left??0)+'%')
    dot.setAttribute('role','img')
    dot.setAttribute('aria-label',dot.title)
    name.prepend(dot)
    info.append(name)
    const id=[a.email!==r.name?a.email:null,a.workspaceHint?'…'+a.workspaceHint:null].filter(Boolean).join(' · ')
    if(id)info.append(element('small','',id))
    if(a.error&&!demo)info.append(reconnectButton(a))
    const track=element('div','track')
    if(r.availableFrom<start+horizon){
      const bar=element('div','openTime')
      bar.style.left=position(r.availableFrom)
      track.append(bar)
    }
    const cursor=element('div','pointer')
    cursor.style.left=position(at)
    track.append(cursor)
    for(const event of r.events){
      const point=element('div','point '+event.kind)
      point.style.left=position(event.time)
      const note=element('span','',clock.format(event.time)+' · Woche '+pct(event.weekLeft))
      if(event.weekLeft!=null)note.append(weekBar(event.weekLeft))
      note.style.transform='translateX(-'+position(event.time)+')'
      point.title=(event.kind==='week'?'Wochenreset':'5-Std.-Reset')+' um '+clock.format(event.time)+' Uhr · Wochenrest danach '+pct(event.weekLeft)
      point.append(note)
      track.append(point)
    }
    if(!r.events.length)track.append(element('span','noReset',r.issue||'Kein Reset gemeldet'))
    row.append(info,track)
    return row
  }))
}
function reconnectButton(a){
  const btn=element('button','ghost edit','Erneut anmelden')
  btn.onclick=()=>openLogin(a)
  return btn
}
function render(){
  const data=demo?sample:accounts
  const busy=data.some(a=>a.busy)
  $('demo').textContent=demo?'Demo beenden':'Demo ansehen'
  $('subtitle').textContent=demo?'Demo mit Beispieldaten':data.length?data.length+(data.length===1?' ChatGPT-Konto':' ChatGPT-Konten')+' · Codex-Nutzung':'Verfügbare Codex-Nutzung deiner ChatGPT-Konten'
  $('empty').hidden=!!data.length
  $('views').hidden=!data.length
  $('overview').setAttribute('aria-pressed',String(!timeline))
  $('timeline').setAttribute('aria-pressed',String(timeline))
  $('list').hidden=!data.length||timeline
  $('planner').hidden=!data.length||!timeline
  if(timeline&&data.length)drawPlan(data)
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
      if(a.error)details.append(reconnectButton(a))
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
let reconnect
$('add').onclick=()=>openLogin()
function openLogin(a){
  reconnect=a
  $('loginTitle').textContent=a?'Erneut anmelden':'Konto verbinden'
  $('newAccount').hidden=!!a
  $('reconnectInfo').hidden=!a
  $('reconnectInfo').textContent=a?'Melde dich wieder mit diesem Konto an. '+[a.label||a.workspaceName,a.email,a.workspaceHint?'Workspace …'+a.workspaceHint:null].filter(Boolean).join(' · '):''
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
    const {id,userCode,verificationUrl}=await api('login',{id:reconnect?.id,device,label:$('label').value,workspace:$('workspace').value.trim()})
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
      let status,message
      try{({status,error:message}=await api('status',{id}))}catch{load();continue}
      if(current!==attempt)return
      if(status==='failed')throw Error(message||'Anmeldung abgebrochen, abgelaufen oder falscher Workspace. Bitte erneut versuchen.')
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
let lastResetCheck=0
setInterval(()=>{
  const time=Date.now()
  const due=accounts.some(a=>[a.short,a.week].some(w=>w?.reset && w.reset<=time && w.reset>a.updated))
  if(!demo && due && time-lastResetCheck>=60000 && !accounts.some(a=>a.busy)){
    lastResetCheck=time
    load(true)
  }else if(!document.querySelector('button.delete:focus'))render()
},15000)
load()
