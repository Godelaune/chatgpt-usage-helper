import test from 'node:test'
import assert from 'node:assert/strict'
import {hour,plan} from './public/planner.js'

const now=Date.UTC(2026,0,1,23,30)
function profile(s,w,x,y){
  return {updated:now,short:{left:s,reset:now+x*hour},week:{left:w,reset:now+y*hour}}
}

test('Wochenrest bei Reset vor, nach und gleichzeitig mit Wochenreset',()=>{
  const {rows}=plan([profile(20,33,1,2),profile(10,11,3,2),profile(10,21,2,2)],now)
  assert.deepEqual(rows.map(r=>r.events.map(e=>e.weekLeft)),[[33,100],[100,100],[100,100]])
})

test('Bei zwei leeren Fenstern zählt der spätere Reset, inklusive Ende des Zeitraums',()=>{
  const a=profile(0,0,2,6)
  const b=profile(55,20,3,7)
  const {rows,best}=plan([a,b],now)
  assert.equal(rows[0].ready,false)
  assert.equal(rows[0].availableFrom,now+6*hour)
  assert.equal(rows[0].events.length,2)
  assert.equal(rows[1].events.length,1)
  assert.equal(best.account,b)
  assert.equal(plan([a],now,359).best,undefined)
  assert.equal(plan([a,b],now,360).best.account,a)
})

test('Empfehlung wechselt nach dem Reset und schließt unsichere Daten aus',()=>{
  const a=profile(20,80,1,24)
  const b=profile(42,43,3,24)
  const c=profile(99,99,2,24)
  const data=[a,b,{...c,duplicate:true},{...c,error:'offline'},{...c,week:null},
    {...c,updated:now-hour},profile(77,80,-1,7)]
  assert.equal(plan(data,now).best.account,b)
  assert.equal(plan(data,now,60).best.account,a)
  assert.equal(plan(data.slice(2),now).best,undefined)
})
