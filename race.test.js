import test from 'node:test'
import assert from 'node:assert/strict'
import {cars,circuits,newRace,tick,step,recover} from './src/race.js'

const throttle = {gas:1,brake:false,steer:0,reverse:0}
for(const track of circuits)for(const [model,spec] of cars.entries()){
  test(spec.name+' and five opponents can finish '+track.name,()=>{
    const r=newRace(track,model)
    assert.equal(r.drivers.length,6)
    const p=r.drivers[0]
    const maxTime=Math.max(180,Math.ceil(track.length/18))
    for(let n=0;n<maxTime/step&&!r.drivers.every(d=>d.finish);n++){
      tick(r,throttle)
      if(r.time<0)assert.equal(p.s,0)
    }
    assert.ok(r.bestAir>1)
    for(const d of r.drivers){
      assert.ok(d.finish>track.length/55&&d.finish<maxTime)
      assert.equal(d.gate,track.gates)
      assert.ok(Number.isFinite(d.x+d.z+d.y))
    }
  })
}
test('airborne yaw leaves vacuum trajectory and lunar acceleration unchanged',()=>{
  const r=newRace(circuits[0])
  const p=r.drivers[0]
  for(let i=0;i<12/step&&!p.air;i++)tick(r,throttle)
  assert.ok(p.air>0)
  const {y,vy,x,z,yaw,v,side}=p
  const vx=Math.sin(yaw)*v+Math.cos(yaw)*side
  const vz=-Math.cos(yaw)*v+Math.sin(yaw)*side
  for(let i=1;i<=2/step;i++){
    tick(r,{...throttle,steer:i*step<1.88?1:0})
    const t=i*step
    assert.ok(Math.abs(p.y-(y+vy*t-.81*t*t))<1e-7)
    assert.ok(Math.hypot(p.x-x-vx*t,p.z-z-vz*t)<1e-6)
  }
  for(let i=0;i<3/step&&p.air;i++)tick(r,throttle)
  assert.equal(r.rotations,1)
  assert.equal(p.y,0)
})
test('natural traction limits acceleration and recovery never advances the car',()=>{
  const r=newRace(circuits[1],0,false)
  for(let i=0;i<6/step;i++)tick(r,throttle)
  const d=r.drivers[0]
  assert.ok(d.v>4&&d.v<6.3)
  const before=d.s
  recover(r)
  assert.ok(d.s<=before)
  assert.equal(d.lane,0)
  assert.equal(d.v,0)
  assert.equal(d.vy,0)
})
test('an obstacle costs speed and braking brings the car to rest',()=>{
  const t=circuits[2],r=newRace(t)
  r.time=1
  const d=r.drivers[0],rock=t.hazards.find(h=>h.type==='rock')
  Object.assign(d,{s:rock.s-2.7,lane:rock.lane,v:27},t.at(rock.s-2.7,rock.lane))
  tick(r,throttle)
  assert.equal(r.hits,1)
  assert.ok(d.v<14)
  for(let i=0;i<4/step;i++)tick(r,{...throttle,brake:true})
  assert.ok(Math.abs(d.v)<.1)
})
