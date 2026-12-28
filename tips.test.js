import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {circuits} from './src/race.js'

const tipPattern=/BRAKE\s+\/\s+RIGHT|LEFT\s+\/\s+BRAKE|PASS LEFT|PASS RIGHT|AIM LEFT|AIM RIGHT|RAMP\s+\/|JUMP\s+\/\s+ALIGNED/

test('src/main.js neither imports nor renders drivingCue into #stunt',()=>{
  const src=readFileSync(new URL('./src/main.js',import.meta.url),'utf8')
  assert.doesNotMatch(src,/\bdrivingCue\b/)
  assert.match(src,/\$\('stunt'\)\.textContent=p\.air\?'AIR  \/  '\+p\.air\.toFixed\(2\)\+' S'\+\(Math\.abs\(p\.rotation\)>\.2\?'  \/  '\+Math\.round\(Math\.abs\(p\.rotation\)\*180\/Math\.PI\)\+'°':''\):wrong\?'WRONG WAY':time<race\.until\?race\.notice:''/)
})

test('runtime #stunt HUD omits driving tips while preserving air, WRONG WAY, and race notices',async t=>{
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
  const ctx={clearRect(){},save(){},scale(){},translate(){},stroke(){},
    fillRect(){},beginPath(){},arc(){},rotate(){},moveTo(){},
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
  planetCards[0].onclick()
  courses[0].onclick()
  ui.start.onclick()
  let now=performance.now()
  frame(now);frame(now)

  const seenStunt=new Set()
  listeners.keydown({code:'KeyW',preventDefault(){}})
  for(let j=1;j<=420;j++){
    frame(now+j*50)
    const text=ui.stunt.textContent||''
    seenStunt.add(text)
    assert.doesNotMatch(text,tipPattern,'Unexpected driving tip in #stunt: '+text)
  }
  // Steer into a side barrier/rail while moving to trigger an impact notice.
  listeners.keydown({code:'KeyD',preventDefault(){}})
  for(let j=421;j<=500;j++){
    frame(now+j*50)
    const text=ui.stunt.textContent||''
    seenStunt.add(text)
    assert.doesNotMatch(text,tipPattern,'Unexpected driving tip in #stunt: '+text)
  }
  listeners.keyup({code:'KeyD'})
  listeners.keyup({code:'KeyW'})

  assert.ok([...seenStunt].some(s=>s.startsWith('AIR  /  ')),'Expected AIR status in #stunt during ramp jump; saw: '+[...seenStunt].join(', '))
  assert.ok([...seenStunt].some(s=>s==='IMPACT  /  SPEED LOST'||s.startsWith('TOUCHDOWN  /  ')),'Expected race notice in #stunt; saw: '+[...seenStunt].join(', '))

  // Recover and reverse to trigger WRONG WAY in #stunt.
  listeners.keydown({code:'KeyR',preventDefault(){}})
  listeners.keyup({code:'KeyR'})
  listeners.keydown({code:'KeyS',preventDefault(){}})
  let sawWrongWay=false
  now+=500*50
  for(let j=1;j<=160;j++){
    frame(now+j*50)
    const text=ui.stunt.textContent||''
    assert.doesNotMatch(text,tipPattern,'Unexpected driving tip while reversing: '+text)
    if(text==='WRONG WAY')sawWrongWay=true
  }
  listeners.keyup({code:'KeyS'})
  assert.ok(sawWrongWay,'Expected WRONG WAY in #stunt when reversing')

  ui.pause.onclick()
  ui.exit.onclick()
})
