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
  test((assist?'assisted':'natural')+' hold-to-boost recharges continuously on release and is usable while charging',()=>{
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
    // Releasing automatically begins recharging toward 100%
    for(let i=0;i<Math.round(.4/step);i++)tick(r,{...neutral,gas:1,boost:false})
    assert.equal(p.boosting,false)
    assert.equal(p.boostRecharging,true)
    assert.ok(p.boost>heldBoost&&p.boost<1,'releasing boost should start recharging: '+p.boost)
    // Hold again to exhaust remaining fuel to 0% -> enters empty-locked recharge
    for(let i=0;i<Math.round(boostDuration/step)&&p.boost>0;i++)tick(r,{...neutral,gas:1,boost:true})
    assert.equal(p.boost,0)
    assert.equal(p.boosting,false)
    assert.equal(p.boostRecharging,true)
    // Continuing to hold from empty must not stutter-fire
    tick(r,{...neutral,gas:1,boost:true})
    assert.equal(p.boosting,false)
    // Recharge ~3s while holding -> climbs smoothly to ~30% without stutter
    for(let i=0;i<Math.round(3/step);i++)tick(r,{...neutral,gas:1,boost:true})
    assert.equal(p.boosting,false)
    assert.equal(p.boostRecharging,true)
    assert.ok(p.boost>.26&&p.boost<.34,'boost should be ~30% after 3s: '+p.boost)
    // Release for one tick, then press mid-recharge -> immediately fires partial boost!
    tick(r,{...neutral,gas:1,boost:false})
    const vBeforeMid=p.v
    for(let i=0;i<Math.round(.25/step);i++)tick(r,{...neutral,gas:1,boost:true})
    assert.equal(p.boosting,true,'mid-recharge boost press should ignite immediately')
    assert.ok(p.v>vBeforeMid,'mid-recharge boost should accelerate car')
    assert.ok(p.boost<.2,'mid-recharge boost should consume partial charge')
  })
}

test('player car carves tight corners smoothly in both Assisted and Natural Grip without plowing off road',()=>{
  const t=circuits[2]
  let cornerS=null,cornerBend=0
  for(let s=120;s<t.length-150;s+=5){
    const b=t.curveAt(s)
    if(Math.abs(b)>0.015){cornerS=s;cornerBend=b;break}
  }
  assert.ok(cornerS!==null,'should find a tight corner on Tycho Rift')
  const steerDir=cornerBend>0?1:-1
  for(const assist of [true,false]){
    const r=newRace(t,0,assist)
    r.time=2;r.drivers.length=1;r.boostPads=[]
    const p=r.drivers[0]
    const startS=Math.max(0,cornerS-15)
    Object.assign(p,t.at(startS,0),{s:startS,lane:0,v:22,side:0,air:0,deck:t.height(startS),grade:t.grade(startS)})
    const startYaw=p.yaw
    for(let i=0;i<Math.round(1.1/step);i++){
      tick(r,{...neutral,gas:1,steer:steerDir})
    }
    const turned=(p.yaw-startYaw)*steerDir
    assert.ok(turned>0.32,`assist=${assist} should turn decisively into tight corner, got ${turned.toFixed(3)} rad`)
    assert.ok(Math.abs(p.lane)<t.width,'assist='+assist+' should remain inside track width, got lane='+p.lane.toFixed(2))
  }
})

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

test('recover() stays clear of ramps, never advances s, clears boostEmptyLock, and keeps lane stable',()=>{
  const t=circuits[0],ramp=t.ramps[0],r=newRace(t,0,true)
  r.time=2;r.drivers.length=1
  const p=r.drivers[0]
  const startS=ramp.s+ramp.len+2
  Object.assign(p,t.at(startS,ramp.lane),{s:startS,lane:ramp.lane,v:18,boostEmptyLock:true})
  recover(r,p)
  assert.ok(p.s<=startS,'recover() must not advance s past d.s')
  assert.equal(p.boostEmptyLock,false,'recover() must clear boostEmptyLock')
  for(const rm of t.ramps){
    assert.ok(p.s<rm.s-3||p.s>rm.s+rm.len+3,`recovered s=${p.s} must be outside ramp span [${rm.s-3}, ${rm.s+rm.len+3}]`)
  }
  const laneBefore=p.lane
  tick(r,{...neutral,gas:1})
  assert.ok(Math.abs(p.lane-laneBefore)<.2,'lane should remain stable on the next tick without sideways snap: '+Math.abs(p.lane-laneBefore))
})

test('holding gas during countdown revs rpm while keeping player pinned at start',()=>{
  const r=newRace(circuits[0],0,true)
  const p=r.drivers[0]
  for(let i=0;i<Math.round(1.5/step);i++)tick(r,{...neutral,gas:1})
  assert.ok(r.time<0,'should still be in countdown')
  assert.equal(p.s,0)
  assert.equal(p.v,0)
  assert.equal(p.wheelSlip,0)
  assert.equal(p.throttle,1)
  assert.ok(p.rpm>3000,'holding gas during countdown should rev rpm above 3000, got '+p.rpm)
})

test('finished AI rival coasts smoothly past the finish line while keeping finish and gate immutable',()=>{
  const t=circuits[0],r=newRace(t,0,true)
  r.time=25
  const rival=r.drivers[1]
  const startS=t.length-10,startV=32,finishTime=24.5
  Object.assign(rival,t.at(startS,0),{s:startS,lane:0,v:startV,finish:finishTime,gate:t.gates,boosting:true,boostFlame:1,rpm:6000})
  for(let i=0;i<Math.round(1/step);i++)tick(r,neutral)
  assert.ok(rival.s>startS,'finished rival should coast forward past finish line')
  assert.ok(rival.v>0&&rival.v<startV,'finished rival speed should decay smoothly: '+rival.v)
  assert.ok(Number.isFinite(rival.x+rival.z+rival.y+rival.deck+rival.grade),'coasting rival coords must stay finite')
  assert.equal(rival.finish,finishTime,'d.finish must remain immutable')
  assert.equal(rival.gate,t.gates,'d.gate must remain immutable')
  assert.equal(rival.boosting,false)
  assert.ok(rival.boostFlame<.1)
  assert.ok(rival.rpm<6000)
  // After 4.5s post-finish, rival stops coasting
  for(let i=0;i<Math.round(4/step);i++)tick(r,neutral)
  const sAfterWindow=rival.s
  for(let i=0;i<Math.round(.5/step);i++)tick(r,neutral)
  assert.equal(rival.s,sAfterWindow,'rival should stop coasting once 4.5s have elapsed since finish')
})
