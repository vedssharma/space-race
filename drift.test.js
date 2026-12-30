import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {circuits,newRace,recover,step,tick} from './src/race.js'
import {tireMarks} from './src/tracks.js'
import {mix} from './src/mix.js'

const neutral={gas:0,steer:0,reverse:0,brake:false,drift:false}
const velocity=p=>Math.hypot(p.v,p.side)
function solo(assist=true,v=30){
  const r=newRace(circuits[0],0,assist)
  r.time=1
  r.drivers.length=1
  r.drivers[0].v=v
  return r
}
function run(r,seconds,controls={}){
  for(let i=0;i<Math.round(seconds/step);i++)tick(r,{...neutral,...controls})
}

for(const assist of [true,false])for(const steer of [-1,1]){
  test((assist?'assisted':'natural')+' drift '+(steer<0?'left':'right')+' rotates, scrubs speed and recovers grip',()=>{
    const r=solo(assist),ref=solo(assist)
    const p=r.drivers[0],q=ref.drivers[0]
    run(r,.5,{steer,drift:true})
    run(ref,.5,{steer})
    assert.ok(p.drifting&&p.handbrake>.93)
    assert.ok(steer*p.slip>.32&&steer*p.slip<.62)
    assert.ok((p.yaw-q.yaw)*steer>.22)
    assert.ok(velocity(p)<velocity(q)&&p.rearTravel<p.travel*.5)
    assert.ok(mix(p).skid>mix(q).skid)
    assert.ok(r.bestDrift>7&&ref.bestDrift===0)
    run(r,1)
    assert.ok(!p.drifting&&p.handbrake===0&&Math.abs(p.slip)<.06)
    assert.equal(p.driftDistance,0)
    assert.ok(r.bestDrift>7)
  })
}
test('countersteering reverses a slide and recovery clears the brake',()=>{
  const r=solo(),p=r.drivers[0]
  run(r,.45,{drift:true,steer:1})
  assert.ok(p.slip>.36)
  run(r,.5,{drift:true,steer:-1})
  assert.ok(p.slip<-.30)
  recover(r)
  assert.equal(p.driftDistance+p.slip+p.handbrake,0)
  assert.ok(!p.drifting)
})
test('drift input at low speed, in reverse, under braking or straight gives no drift credit',()=>{
  for(const [v,controls] of [[4,{steer:1}],[-4,{steer:1,reverse:1}],[25,{steer:-1,brake:true}],[24,{}]]){
    const r=solo(true,v)
    run(r,.48,{...controls,drift:true})
    assert.equal(r.bestDrift,0)
    if(controls.steer)assert.equal(r.drivers[0].handbrake,0)
  }
})
test('Shift does not deflect an airborne car, or apply the handbrake to a rival',()=>{
  const r=newRace(circuits[0]),copy=newRace(circuits[0])
  run(r,8,{gas:1});run(copy,8,{gas:1})
  const p=r.drivers[0]
  assert.ok(p.air)
  run(r,.31,{steer:1,drift:true})
  run(copy,.31,{steer:1})
  for(const d of r.drivers){
    assert.equal(d.handbrake,0)
    for(const k of ['x','z','y','yaw','v','side','vy'])assert.equal(d[k],copy.drivers[d.i][k])
  }
})
test('tire marks darken on slip and never connect across airborne or reset gaps',()=>{
  const r=solo(),p=r.drivers[0],scene=new Scene(),draw=tireMarks(scene,r.track)
  const g=scene.getObjectByName('Tire tracks').geometry
  p.wheelSlipRatio=[0,0,.45,.45]
  draw([p],0);p.z-=1;draw([p],.1)
  assert.equal(g.drawRange.count,12)
  const normal=g.attributes.color.getW(3)
  p.handbrake=1;p.z-=1;draw([p],.2)
  assert.ok(g.attributes.color.getW(11)>normal)
  p.air=1;p.z-=1;draw([p],.3)
  p.air=0;p.z-=1;draw([p],.4)
  p.z-=6;draw([p],.5)
  assert.equal(g.drawRange.count,24)
  for(let i=0;i<2600;i++){p.z-=1;draw([p],.6+i*.01)}
  assert.equal(g.drawRange.count,g.index.count)
  assert.ok(g.attributes.position.array.every(Number.isFinite))
})
