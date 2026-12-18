import test from 'node:test'
import assert from 'node:assert/strict'
import {boostDuration,boostRecharge,circuits,newRace,recover,step,tick} from './src/race.js'

const neutral={gas:0,steer:0,reverse:0,brake:false,drift:false}

test('4-wheel suspension compresses on landing and settles smoothly without diverging',()=>{
  const r=newRace(circuits[0],0,true)
  r.time=1;r.drivers.length=1
  const p=r.drivers[0]
  Object.assign(p,{air:1.2,y:.25,vy:-4.2,v:22})
  for(let i=0;i<20;i++)tick(r,neutral)
  assert.equal(p.air,0)
  assert.ok(p.heave<0,'chassis should compress downward after landing')
  assert.ok(p.wheelComp.every(c=>c>0&&Number.isFinite(c)))
  for(let i=0;i<240;i++)tick(r,neutral)
  assert.ok(Math.abs(p.heave)<.015)
  assert.ok(Math.abs(p.heaveVel)<.05)
})

test('longitudinal weight transfer shifts load rearward under throttle and forward under braking while heating brakes',()=>{
  const r=newRace(circuits[0],0,true)
  r.time=1;r.drivers.length=1
  const p=r.drivers[0]
  p.v=12
  for(let i=0;i<30;i++)tick(r,{...neutral,gas:1})
  const frontAccel=p.wheelLoad[0]+p.wheelLoad[1]
  const rearAccel=p.wheelLoad[2]+p.wheelLoad[3]
  assert.ok(rearAccel>frontAccel,'acceleration should transfer load to rear axle')

  p.v=34
  for(let i=0;i<30;i++)tick(r,{...neutral,brake:true})
  const frontBrake=p.wheelLoad[0]+p.wheelLoad[1]
  const rearBrake=p.wheelLoad[2]+p.wheelLoad[3]
  assert.ok(frontBrake>rearBrake,'braking should transfer load to front axle')
  assert.ok(p.brakeTemp>.1,'braking at speed should heat brake rotors')
  const hot=p.brakeTemp
  for(let i=0;i<120;i++)tick(r,neutral)
  assert.ok(p.brakeTemp<hot,'brakes should cool when released')
})

test('terrain vertical curvature modulates normalLoad over crests and valleys',()=>{
  const t=circuits[2],r=newRace(t,1,true)
  r.time=1;r.drivers.length=1
  const p=r.drivers[0]
  let minLoad=Infinity,maxLoad=0
  for(let s=260;s<t.length-100;s+=40){
    Object.assign(p,t.at(s),{s,v:36,side:0,air:0,y:0,vy:0,normalLoad:1})
    for(let i=0;i<12;i++)tick(r,{...neutral,gas:1})
    if(!p.air){
      minLoad=Math.min(minLoad,p.normalLoad)
      maxLoad=Math.max(maxLoad,p.normalLoad)
    }
  }
  assert.ok(minLoad<.97,'cresting ridges should unload suspension: '+minLoad)
  assert.ok(maxLoad>1.03,'valley compression should increase normal load: '+maxLoad)
})

test('natural traction launch produces wheelspin and recovery resets suspension telemetry',()=>{
  const r=newRace(circuits[0],1,false)
  r.time=1;r.drivers.length=1
  const p=r.drivers[0]
  for(let i=0;i<30;i++)tick(r,{...neutral,gas:1})
  assert.ok(p.wheelSlip>.3,'high-power launch on lunar regolith should induce wheelspin')
  assert.ok(p.wheelSpeed>p.v)
  recover(r,p)
  assert.equal(p.wheelSlip,0)
  assert.equal(p.brakeTemp,0)
  assert.equal(p.heave,0)
  assert.equal(p.normalLoad,1)
})

test('landing off-angle from a ramp does not snap yaw or reset position',()=>{
  const t=circuits[0],ramp=t.ramps[0],r=newRace(t,0,true)
  r.time=1;r.drivers.length=1
  const p=r.drivers[0]
  Object.assign(p,t.at(ramp.s,ramp.lane),{s:ramp.s,lane:ramp.lane,v:36,deck:t.height(ramp.s),grade:t.grade(ramp.s)})
  for(let i=0;i<3/step&&!p.air;i++)tick(r,{...neutral,gas:1})
  assert.ok(p.air>0,'car should launch off the ramp')
  let yawBefore=p.yaw,xBefore=p.x,zBefore=p.z,landed=false
  for(let i=0;i<6/step;i++){
    yawBefore=p.yaw;xBefore=p.x;zBefore=p.z
    // Steer in mid-air until ~65 deg off-axis, then hold steady into touchdown
    const steer=Math.abs(p.rotation)<1.15?1:0
    tick(r,{...neutral,gas:1,steer})
    if(!p.air){landed=true;break}
  }
  assert.ok(landed,'car should land cleanly on the track')
  assert.equal(p.missed,0,'staying inside track bounds should not trigger missed recovery')
  const yawJump=Math.abs(Math.atan2(Math.sin(p.yaw-yawBefore),Math.cos(p.yaw-yawBefore)))
  assert.ok(yawJump<.12,'touchdown should not snap yaw: '+yawJump)
  assert.ok(Math.hypot(p.x-xBefore,p.z-zBefore)<.5,'touchdown should not teleport position')
  const offAtLanding=Math.abs(Math.atan2(-p.side,Math.max(1,Math.abs(p.v))))
  for(let i=0;i<120;i++)tick(r,{...neutral,gas:1})
  assert.ok(Number.isFinite(p.v+p.side+p.yaw))
  const offAfter=Math.abs(Math.atan2(-p.side,Math.max(1,Math.abs(p.v))))
  assert.ok(offAfter<offAtLanding,'car should naturally align smoothly after landing')
})

for(const assist of [true,false]){
  test((assist?'assisted':'natural')+' hold-to-boost pauses on release, resumes remaining fuel, and recharges over 10s after depletion',()=>{
    const r=newRace(circuits[0],0,assist),ref=newRace(circuits[0],0,assist)
    r.time=1;r.drivers.length=1;r.boostPads=[];ref.time=1;ref.drivers.length=1;ref.boostPads=[]
    const p=r.drivers[0],q=ref.drivers[0]
    p.v=q.v=34
    assert.equal(p.boost,1)
    assert.equal(p.boosting,false)
    assert.equal(p.boostRecharging,false)
    // Hold boost for ~0.5s: consumes partial boost while accelerating past baseline
    const partialSteps=Math.round(.5/step)
    for(let i=0;i<partialSteps;i++){
      tick(r,{...neutral,gas:1,boost:true})
      tick(ref,{...neutral,gas:1,boost:false})
    }
    assert.equal(p.boosting,true)
    assert.ok(p.v>q.v+3,'holding jet boost should accelerate past baseline speed')
    assert.ok(p.boost>.65&&p.boost<.78,'partial hold should retain remaining boost: '+p.boost)
    const heldBoost=p.boost
    // Releasing pauses drain at remaining fuel without triggering cooldown recharge
    for(let i=0;i<Math.round(.4/step);i++)tick(r,{...neutral,gas:1,boost:false})
    assert.equal(p.boosting,false)
    assert.equal(p.boostRecharging,false)
    assert.equal(p.boost,heldBoost)
    // Hold again to exhaust remaining fuel to 0% -> enters 10s recharge
    for(let i=0;i<Math.round(boostDuration/step)&&p.boost>0;i++)tick(r,{...neutral,gas:1,boost:true})
    assert.equal(p.boost,0)
    assert.equal(p.boosting,false)
    assert.equal(p.boostRecharging,true)
    // Holding boost mid-recharge must not ignite before 100%
    tick(r,{...neutral,gas:1,boost:true})
    assert.equal(p.boosting,false)
    // Halfway through 10s recharge (~5s)
    for(let i=0;i<Math.round((boostRecharge/2)/step);i++)tick(r,{...neutral,gas:1,boost:true})
    assert.equal(p.boosting,false)
    assert.equal(p.boostRecharging,true)
    assert.ok(p.boost>.45&&p.boost<.56,'boost should be ~50% after 5s: '+p.boost)
    // Complete remaining 5s recharge -> back to 100%
    for(let i=0;i<Math.round((boostRecharge/2)/step)+4;i++)tick(r,{...neutral,gas:1})
    assert.equal(p.boost,1)
    assert.equal(p.boosting,false)
    assert.equal(p.boostRecharging,false)
    // Fresh hold ignites cleanly once back at 100%
    tick(r,{...neutral,gas:1,boost:true})
    assert.equal(p.boosting,true)
  })
}

test('straddling the side edge of a ramp launches into a partial jump instead of clipping through',()=>{
  const t=circuits[0],ramp=t.ramps[0]
  const sideLane=ramp.lane+ramp.w/2+.35
  const r=newRace(t,0,false)
  r.time=1;r.drivers.length=1
  const p=r.drivers[0]
  Object.assign(p,t.at(ramp.s-.5,sideLane),{s:ramp.s-.5,lane:sideLane,v:36,deck:t.height(ramp.s),grade:t.grade(ramp.s)})
  let maxY=0,launched=false,rollTilt=0
  for(let i=0;i<3/step;i++){
    tick(r,{...neutral,gas:1})
    maxY=Math.max(maxY,p.y)
    rollTilt=Math.max(rollTilt,Math.abs(p.roll))
    if(p.air>0)launched=true
    if(launched&&!p.air)break
  }
  assert.ok(launched,'side-edge ramp hit should launch the car into the air')
  assert.ok(maxY>.25,'partial jump should lift cleanly off the ramp edge: '+maxY)
  assert.ok(rollTilt>.04,'straddling the ramp edge should tilt chassis roll: '+rollTilt)
})
