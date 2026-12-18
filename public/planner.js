export const hour=3600000
export const horizon=6*hour

function remaining(window,at){
  if(window?.reset && window.reset<=at)return 100
  return window?.left ?? null
}

export function plan(accounts,now,offset=0){
  const at=now+offset*60000
  const rows=accounts.map(account=>{
    const {short,week,updated,error,duplicate}=account
    const name=account.label||account.workspaceName||account.email||'ChatGPT'
    const overdue=[short,week].some(w=>w?.reset && w.reset<=now)
    const stale=error||!updated||now-updated>10*60000||overdue
    const issue=duplicate?'Doppelt verbunden':!updated&&!error?'Wird geladen':stale?'Aktualisierung nötig':
      !short||!week?'Daten unvollständig':null
    const events=[]
    for(const [kind,w] of [['short',short],['week',week]]){
      if(!stale && w?.reset>now && w.reset<=now+horizon){
        events.push({kind,time:w.reset,weekLeft:remaining(week,w.reset)})
      }
    }
    events.sort((a,b)=>a.time-b.time)
    const ready=!issue&&short.left>0&&week.left>0
    const availableFrom=issue?Infinity:Math.max(...[short,week].map(w=>w.left>0?now:w.reset||Infinity))
    const s=remaining(short,at),w=remaining(week,at)
    const score=issue?0:Math.min(s,w)
    return {account,name,issue,ready,availableFrom,events,s,w,score}
  })
  const next=r=>r.events.find(e=>e.time>at)?.time??Infinity
  rows.sort((a,b)=>b.score-a.score ||
    (a.score ? b.w-a.w || next(a)-next(b) :
      Number(!!a.issue)-Number(!!b.issue) || a.availableFrom-b.availableFrom))
  const best=rows.find(r=>r.score>0)
  return {rows,best,at}
}
