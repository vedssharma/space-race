import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {circuits} from './src/race.js'

// Run the actual menu, start callback, HUD and frame loop. Only the browser
// surfaces are stand-ins. A scene-only test misses exceptions in the minimap.
test('every circuit starts, draws nearby hazards and responds to throttle',async t=>{
  const main=new URL('./src/main.js',import.meta.url)
  const stubs=new Map([
    ['./view','export class View { resize(){} load(){} draw(){} clear(){} dragGarage(){} }'],
    ['./audio','export class AudioBus { start(){} beep(){} drive(){} setMusic(){} setMusicEnabled(){} syncEnabled(){} setSfxVolume(){} setMusicVolume(){} }'],
    ['./vehicle','export const paintColors=["white"]']
  ])
  const hooks=registerHooks({
    resolve(id,context,next){
      if(context.parentURL===main.href&&stubs.has(id))
        return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(stubs.get(id))}
      return next(id,context)
    }
  })
  t.after(()=>hooks.deregister())

  const element=()=>({classList:{add(){},remove(){},toggle(){}},setAttribute(){},
    focus(){},blur(){},style:{},firstElementChild:{style:{}}})
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8')
  const ui=Object.fromEntries(Array.from(html.matchAll(/id="([\w-]+)"/g),m=>[m[1],element()]))
  for(const id of ['resume','recover','pause-settings','retry','exit','start-error'])ui[id]=element()
  const courses=circuits.map((_,id)=>({...element(),dataset:{id}}))
  const planetCards=['moon','mercury','venus','earth','mars'].map(planet=>({...element(),dataset:{planet}}))
  const queue=[],listeners={}
  const frame=time=>queue.splice(0).forEach(fn=>fn(time))
  const markers=[]
  const ctx={clearRect(){markers.length=0},save(){},scale(){},translate(){},stroke(){},
    fillRect(x,y){markers.push([x,y])},beginPath(){},arc(){},rotate(){},moveTo(){},
    lineTo(){},closePath(){},fill(){},restore(){}}
  ui.minimap.getContext=()=>ctx
  let savedPrefs=null
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>savedPrefs,setItem(_,v){savedPrefs=v}}})
  Object.assign(globalThis,{
    Path2D:class {},requestAnimationFrame:fn=>queue.push(fn),
    addEventListener:(event,handler)=>{listeners[event]=handler},
    document:{
      getElementById:id=>ui[id],activeElement:element(),addEventListener(){},
      querySelectorAll:q=>q==='.course'?courses:q==='[data-planet]'?planetCards:[],querySelector:()=>element()
    }
  })
  await import(main.href)
  // App starts at the Planet Selector step, then enters Track Selector.
  assert.equal(ui['planet-panel'].hidden,false)
  assert.equal(ui['circuit-panel'].hidden,true)
  planetCards[0].onclick()
  assert.equal(ui['planet-panel'].hidden,true)
  assert.equal(ui['circuit-panel'].hidden,false)

  // Tracks 6..8 start locked until the player finishes 2nd+ on tracks 0..5.
  courses[6].onclick()
  assert.equal(ui.hud.hidden,true)

  for(const [i,track] of circuits.slice(0,6).entries()){
    courses[i].onclick()
    ui.start.onclick()
    frame(performance.now());frame(performance.now())
    assert.equal(ui.modal.hidden,true,ui['start-error'].textContent)
    assert.equal(ui.hud.hidden,false)
    assert.equal(ui['race-title'].textContent,'Moon · '+track.name)
    assert.equal(ui.countdown.textContent,'3')
    assert.ok(markers.length>0&&markers.flat().every(Number.isFinite))
    listeners.keydown({code:'KeyW',preventDefault(){}})
    const start=performance.now()
    for(let j=1;j<=90;j++)frame(start+j*50)
    assert.ok(+ui.speed.textContent>0,track.name+' did not move')
    listeners.keyup({code:'KeyW'})
    ui.pause.onclick()
    ui.exit.onclick()
    assert.equal(ui.menu.hidden,false)
  }

  // Test starting on Mars as well.
  ui['back-planets'].onclick()
  assert.equal(ui['planet-panel'].hidden,false)
  planetCards[4].onclick()
  courses[0].onclick()
  ui.start.onclick()
  frame(performance.now());frame(performance.now())
  assert.equal(ui['race-title'].textContent,'Mars · Jezero Delta')
  ui.pause.onclick()
  ui.exit.onclick()
})
