import test from 'node:test'
import assert from 'node:assert/strict'
import {chassis} from './src/contact.js'
import {boostDuration,boostPadRespawn,boostRecharge,collectBoostPads,shouldAiBoost,stepBoost,boostHudState} from './src/boost.js'
import {isInRampNoPadZone} from './src/boostPads.js'
import {circuits,getCircuits,newRace,tick,step} from './src/race.js'
import {planets} from './src/planets.js'

function makeDriver(overrides={}){
  return {i:0,missed:0,finish:0,...chassis(),...overrides}
}
function makeRace(overrides={}){
  return {time:2,boosts:0,...overrides}
}

test('chassis initializes boostRecharging to false alongside boost state',()=>{
  const c=chassis()
  assert.equal(c.boost,1)
  assert.equal(c.boosting,false)
  assert.equal(c.boostRecharging,false)
  assert.equal(c.boostFlame,0)
})

test('partial hold burns charge proportionally (~0.5s leaves ~72%) and releasing starts smooth recharge usable anytime',()=>{
  const race=makeRace()
  const d=makeDriver()
  const dt=1/120
  for(let n=0;n<60;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boosting,true)
  assert.equal(d.boostRecharging,false)
  assert.equal(race.boosts,1)
  assert.ok(Math.abs(d.boost-(1-0.5/boostDuration))<1e-9)
  assert.equal(Math.round(d.boost*100),72)
  assert.ok(d.boostFlame>0.9)

  const afterBurn=d.boost
  for(let n=0;n<120;n++)stepBoost(race,d,{boost:false},dt)
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,true)
  assert.ok(Math.abs(d.boost-(afterBurn+1/boostRecharge))<1e-9)
  assert.ok(d.boostFlame<0.35)

  // Can re-fire immediately while still charging
  const midCharge=d.boost
  stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boosting,true)
  assert.equal(d.boostRecharging,false)
  assert.equal(race.boosts,2)
  assert.ok(Math.abs(d.boost-(midCharge-dt/boostDuration))<1e-9)
})

test('re-holding mid-recharge immediately fires and resumes recharging on release across multiple bursts',()=>{
  const race=makeRace()
  const d=makeDriver()
  const dt=1/120

  for(let n=0;n<60;n++)stepBoost(race,d,{boost:true},dt)
  stepBoost(race,d,{boost:false},dt)
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,true)
  const afterFirstBurst=d.boost

  for(let n=0;n<60;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(race.boosts,2)
  assert.equal(d.boosting,true)
  assert.equal(d.boostRecharging,false)
  assert.ok(Math.abs(d.boost-(afterFirstBurst-0.5/boostDuration))<1e-9)

  stepBoost(race,d,{boost:false},dt)
  const afterSecondBurst=d.boost
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,true)
  assert.ok(d.boost>afterSecondBurst-dt/boostRecharge-1e-9)

  for(let n=0;n<60;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(race.boosts,3)
  assert.equal(d.boosting,true)
  assert.equal(d.boostRecharging,false)
  assert.ok(d.boost>0&&d.boost<0.2)
})

test('reaching 0 locks continuous hold against stutter, recharges 0->100% in 10s, and allows re-firing mid-recharge after release',()=>{
  const race=makeRace()
  const d=makeDriver()
  const dt=1/120

  // Burn full 1.8s = 216 ticks
  for(let n=0;n<216;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boost,0)
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,true)
  assert.equal(d.boostEmptyLock,true)
  assert.equal(race.boosts,1)

  // Holding boost continuously during recharge is locked against stutter and takes full 10s (1200 ticks)
  for(let n=0;n<600;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,true)
  assert.equal(d.boostEmptyLock,true)
  assert.equal(race.boosts,1)
  assert.ok(Math.abs(d.boost-0.5)<1e-6)

  for(let n=0;n<599;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boostRecharging,true)
  assert.ok(d.boost<1)

  // 1200th tick completes recharge and clears boostRecharging + boostEmptyLock
  stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boost,1)
  assert.equal(d.boostRecharging,false)
  assert.equal(d.boostEmptyLock,false)
  assert.equal(d.boosting,false)

  // Next tick can fire boost again even without releasing
  stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boosting,true)
  assert.equal(race.boosts,2)
  assert.ok(d.boost<1)

  // Drain to 0 again, release, recharge to ~25%, then press boost to immediately consume partial charge
  for(let n=0;n<215;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boost,0)
  assert.equal(d.boostEmptyLock,true)
  assert.equal(d.boostRecharging,true)

  for(let n=0;n<300;n++)stepBoost(race,d,{boost:false},dt)
  assert.equal(d.boostEmptyLock,false)
  assert.equal(d.boostRecharging,true)
  assert.ok(Math.abs(d.boost-0.25)<1e-6)

  const partialCharge=d.boost
  for(let n=0;n<30;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boosting,true)
  assert.equal(d.boostRecharging,false)
  assert.equal(race.boosts,3)
  assert.ok(Math.abs(d.boost-(partialCharge-0.25/boostDuration))<1e-9)

  // Releasing resumes recharging smoothly
  const afterPartialBurn=d.boost
  for(let n=0;n<60;n++)stepBoost(race,d,{boost:false},dt)
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,true)
  assert.ok(Math.abs(d.boost-(afterPartialBurn+0.5/boostRecharge))<1e-9)

  // Collecting a boost pad while empty-locked clears boostEmptyLock so holding boost fires immediately
  d.boost=0;d.boostRecharging=true;d.boostEmptyLock=true;d.s=150;d.lane=0
  const padRace={time:4,boostPads:[{id:0,s:150,lane:0,r:2.3,cooldown:0}],drivers:[d],boosts:race.boosts}
  collectBoostPads(padRace,dt)
  assert.equal(d.boost,1)
  assert.equal(d.boostRecharging,false)
  assert.equal(d.boostEmptyLock,false)
  stepBoost(padRace,d,{boost:true},dt)
  assert.equal(d.boosting,true)
})

test('missed driver recharges toward 100% whenever boost < 1 without starting boost and decays flame',()=>{
  const race=makeRace()
  const d=makeDriver({missed:1.5,boost:0.2,boosting:true,boostRecharging:true,boostEmptyLock:true,boostFlame:0.8})
  const dt=1/120

  for(let n=0;n<60;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,true)
  assert.equal(race.boosts,0)
  assert.ok(Math.abs(d.boost-(0.2+0.5/boostRecharge))<1e-9)
  assert.ok(d.boostFlame<0.8*Math.exp(-0.5*12)+1e-9)

  // Missed driver with boost < 1 and boostRecharging false still recharges toward 100%
  const dPartial=makeDriver({missed:1,boost:0.5,boosting:false,boostRecharging:false,boostFlame:0.5})
  for(let n=0;n<60;n++)stepBoost(race,dPartial,{boost:true},dt)
  assert.equal(dPartial.boosting,false)
  assert.equal(dPartial.boostRecharging,true)
  assert.ok(Math.abs(dPartial.boost-(0.5+0.5/boostRecharge))<1e-9)

  // Missed driver finishing recharge clears boostRecharging and boostEmptyLock
  const dAlmostFull=makeDriver({missed:1,boost:0.9999,boosting:false,boostRecharging:true,boostEmptyLock:true,boostFlame:0.1})
  stepBoost(race,dAlmostFull,{boost:true},dt)
  assert.equal(dAlmostFull.boost,1)
  assert.equal(dAlmostFull.boostRecharging,false)
  assert.equal(dAlmostFull.boostEmptyLock,false)
})

test('player boost input does not trigger AI, and countdown/finished drivers cannot boost',()=>{
  const dt=1/120
  const ai=makeDriver({i:1})
  const r1=makeRace()
  stepBoost(r1,ai,{boost:true},dt)
  assert.equal(ai.boosting,false)
  assert.equal(r1.boosts,0)

  const preStart=makeDriver()
  const r2=makeRace({time:-1})
  stepBoost(r2,preStart,{boost:true},dt)
  assert.equal(preStart.boosting,false)
  assert.equal(r2.boosts,0)

  const aiPreStart=makeDriver({i:1})
  stepBoost(r2,aiPreStart,{aiBoost:true},dt)
  assert.equal(aiPreStart.boosting,false)
  assert.equal(r2.boosts,0)

  const finished=makeDriver({finish:10})
  const r3=makeRace()
  stepBoost(r3,finished,{boost:true},dt)
  assert.equal(finished.boosting,false)
  assert.equal(r3.boosts,0)

  const aiFinished=makeDriver({i:2,finish:10})
  stepBoost(r3,aiFinished,{aiBoost:true},dt)
  assert.equal(aiFinished.boosting,false)
  assert.equal(r3.boosts,0)
})

test('AI stepBoost uses identical continuous recharge and mid-recharge firing mechanics without incrementing race.boosts',()=>{
  const race=makeRace()
  const ai=makeDriver({i:1})
  const dt=1/120

  for(let n=0;n<60;n++)stepBoost(race,ai,{aiBoost:true},dt)
  assert.equal(ai.boosting,true)
  assert.equal(ai.boostRecharging,false)
  assert.equal(race.boosts,0)
  assert.ok(Math.abs(ai.boost-(1-0.5/boostDuration))<1e-9)

  const afterBurst=ai.boost
  for(let n=0;n<60;n++)stepBoost(race,ai,{aiBoost:false},dt)
  assert.equal(ai.boosting,false)
  assert.equal(ai.boostRecharging,true)
  assert.ok(Math.abs(ai.boost-(afterBurst+0.5/boostRecharge))<1e-9)

  // Re-engaging aiBoost mid-recharge immediately fires until empty
  const midCharge=ai.boost
  stepBoost(race,ai,{aiBoost:true},dt)
  assert.equal(ai.boosting,true)
  assert.equal(ai.boostRecharging,false)
  assert.ok(Math.abs(ai.boost-(midCharge-dt/boostDuration))<1e-9)

  for(let n=0;n<216&&ai.boost>0;n++)stepBoost(race,ai,{aiBoost:true},dt)
  assert.equal(ai.boost,0)
  assert.equal(ai.boosting,false)
  assert.equal(ai.boostRecharging,true)
  assert.equal(ai.boostEmptyLock,true)
  assert.equal(race.boosts,0)

  for(let n=0;n<1200;n++)stepBoost(race,ai,{aiBoost:true},dt)
  assert.equal(ai.boost,1)
  assert.equal(ai.boostRecharging,false)
  assert.equal(ai.boostEmptyLock,false)
  assert.equal(ai.boosting,false)

  stepBoost(race,ai,{aiBoost:true},dt)
  assert.equal(ai.boosting,true)
  assert.equal(race.boosts,0)

  const missedAi=makeDriver({i:2,missed:1,boost:0.2,boosting:true,boostRecharging:true,boostFlame:0.8})
  for(let n=0;n<60;n++)stepBoost(race,missedAi,{aiBoost:true},dt)
  assert.equal(missedAi.boosting,false)
  assert.equal(missedAi.boostRecharging,true)
  assert.ok(Math.abs(missedAi.boost-(0.2+0.5/boostRecharge))<1e-9)
  assert.ok(missedAi.boostFlame<0.8*Math.exp(-0.5*12)+1e-9)
})

test('shouldAiBoost fires on clear acceleration opportunities and holds back in unsafe situations',()=>{
  const t=circuits[0]
  const straightPose=t.at(60,0)
  const makeAiRace=(assist=true)=>{
    const r=newRace(t,0,assist)
    r.time=2
    const ai=r.drivers[1]
    Object.assign(ai,straightPose,{s:60,lane:0,v:22,side:0,air:0,missed:0,finish:0,stuck:0,boost:1,boosting:false,boostRecharging:false})
    for(const o of r.drivers)if(o!==ai)o.s=0
    return {r,ai}
  }

  // Clear straight: fires
  {
    const {r,ai}=makeAiRace(true)
    const ctx={here:straightPose,laneErr:0,grip:ai.model.grip,paceLimit:45,safetyLimit:60,maxSpeed:ai.model.speed}
    assert.equal(shouldAiBoost(r,ai,ctx),true)
  }

  // Airborne, countdown, finished, empty, or insufficient inactive partial charge: suppressed
  // Recharging with >= 0.25 charge (and active with > 0): allowed
  {
    const {r,ai}=makeAiRace(true)
    const ctx={here:straightPose,laneErr:0,grip:ai.model.grip,paceLimit:45,safetyLimit:60,maxSpeed:ai.model.speed}
    ai.air=0.2
    assert.equal(shouldAiBoost(r,ai,ctx),false)
    ai.air=0;r.time=-0.5
    assert.equal(shouldAiBoost(r,ai,ctx),false)
    r.time=2;ai.finish=15
    assert.equal(shouldAiBoost(r,ai,ctx),false)
    ai.finish=0;ai.boostRecharging=true;ai.boost=0
    assert.equal(shouldAiBoost(r,ai,ctx),false)
    ai.boost=0.24;ai.boosting=false
    assert.equal(shouldAiBoost(r,ai,ctx),false)
    ai.boost=0.25;ai.boosting=false
    assert.equal(shouldAiBoost(r,ai,ctx),true)
    ai.boost=0.1;ai.boosting=true;ai.boostRecharging=false
    assert.equal(shouldAiBoost(r,ai,ctx),true)
    ai.boost=0;ai.boosting=true
    assert.equal(shouldAiBoost(r,ai,ctx),false)
  }

  // Misaligned heading or lateral slide: suppressed
  {
    const {r,ai}=makeAiRace(true)
    const ctx={here:straightPose,laneErr:0,grip:ai.model.grip,paceLimit:45,safetyLimit:60,maxSpeed:ai.model.speed}
    ai.yaw=straightPose.yaw+0.3
    assert.equal(shouldAiBoost(r,ai,ctx),false)
    ai.yaw=straightPose.yaw;ai.side=1.5
    assert.equal(shouldAiBoost(r,ai,ctx),false)
  }

  // Blocked by slower car ahead in same lane: suppressed
  {
    const {r,ai}=makeAiRace(true)
    r.drivers[0].s=72
    r.drivers[0].lane=0.5
    r.drivers[0].v=20
    const ctx={here:straightPose,laneErr:0,grip:ai.model.grip,paceLimit:45,safetyLimit:60,maxSpeed:ai.model.speed}
    assert.equal(shouldAiBoost(r,ai,ctx),false)
  }

  // Approaching a slider in natural grip: suppressed
  {
    const tycho=circuits[2]
    const slider=tycho.hazards.find(h=>h.type==='slider')
    const r=newRace(tycho,0,false)
    r.time=3
    const ai=r.drivers[1]
    const s=slider.s-40
    const pose=tycho.at(s,0)
    Object.assign(ai,pose,{s,lane:0,v:24,side:0,air:0,missed:0,finish:0,stuck:0})
    const ctx={here:pose,laneErr:0,grip:r.gravity*1.28,paceLimit:45,safetyLimit:40,maxSpeed:ai.model.speed}
    assert.equal(shouldAiBoost(r,ai,ctx),false)
  }

  // Approaching a sharp bend faster than braking envelope: suppressed
  {
    const r=newRace(t,0,true)
    r.time=3
    const ai=r.drivers[1]
    let sharpS=null
    for(let s=100;s<t.length-100;s+=10){
      if(Math.abs(t.curveAt(s+54))>0.014){sharpS=s;break}
    }
    assert.ok(sharpS!==null)
    const pose=t.at(sharpS,0)
    Object.assign(ai,pose,{s:sharpS,lane:0,v:48,side:0,air:0,missed:0,finish:0,stuck:0})
    const ctx={here:pose,laneErr:0,grip:ai.model.grip,paceLimit:50,safetyLimit:50,maxSpeed:ai.model.speed}
    assert.equal(shouldAiBoost(r,ai,ctx),false)
  }
})

test('all five AI opponents actively boost, recharge, and finish cleanly in assisted and natural races',()=>{
  const neutral={gas:1,brake:false,steer:0,reverse:0,boost:false}
  for(const [trackId,assist] of [[0,true],[2,true],[0,false],[2,false]]){
    const t=circuits[trackId]
    const r=newRace(t,0,assist)
    const aiDrivers=r.drivers.slice(1)
    assert.equal(aiDrivers.length,5)
    const ignitions=aiDrivers.map(()=>0)
    const recharges=aiDrivers.map(()=>0)
    const pickups=aiDrivers.map(()=>0)
    const prevBoosting=aiDrivers.map(()=>false)
    const prevRecharging=aiDrivers.map(()=>false)
    const lastPickup=aiDrivers.map(()=>null)

    const maxSteps=Math.ceil(360/step)
    for(let n=0;n<maxSteps&&!aiDrivers.every(d=>d.finish);n++){
      tick(r,neutral)
      aiDrivers.forEach((d,idx)=>{
        if(d.boosting&&!prevBoosting[idx])ignitions[idx]++
        if(d.boostRecharging&&!prevRecharging[idx])recharges[idx]++
        if(d.boostPickup&&d.boostPickup!==lastPickup[idx]){pickups[idx]++;lastPickup[idx]=d.boostPickup}
        prevBoosting[idx]=d.boosting
        prevRecharging[idx]=d.boostRecharging
      })
    }

    assert.equal(r.boosts,0,`${t.name} (assist=${assist}) should not count AI boosts as player boosts`)
    for(let idx=0;idx<aiDrivers.length;idx++){
      assert.ok(aiDrivers[idx].finish>0,`${t.name} (assist=${assist}) AI ${idx+1} should finish`)
      assert.ok(ignitions[idx]>=2,`${t.name} (assist=${assist}) AI ${idx+1} ignited boost only ${ignitions[idx]} times`)
      assert.ok(recharges[idx]+pickups[idx]>=1,`${t.name} (assist=${assist}) AI ${idx+1} neither recharged nor collected pads`)
    }
  }
})

test('boostHudState returns expected labels and flags across all states',()=>{
  assert.deepEqual(boostHudState(makeDriver()),{
    pct:100,
    active:false,
    charging:false,
    label:'JET READY · HOLD LMB'
  })
  assert.deepEqual(boostHudState(makeDriver({boost:0.724,boosting:true})),{
    pct:72,
    active:true,
    charging:false,
    label:'JET BOOST · 72%'
  })
  assert.deepEqual(boostHudState(makeDriver({boost:0.65,boosting:false})),{
    pct:65,
    active:false,
    charging:false,
    label:'JET READY · 65%'
  })
  assert.deepEqual(boostHudState(makeDriver({boost:0.4,boostRecharging:true})),{
    pct:40,
    active:false,
    charging:true,
    label:'CHARGING · 40% · READY'
  })
  assert.deepEqual(boostHudState(makeDriver({boost:0,boostRecharging:true})),{
    pct:0,
    active:false,
    charging:true,
    label:'RECHARGING · 0%'
  })
})

test('all 45 circuits across 5 planets generate boostPads inside track width and clear of ramps',()=>{
  for(const planet of planets){
    for(const t of getCircuits(planet.id)){
      assert.ok(Array.isArray(t.boostPads),`${planet.id} ${t.name} missing boostPads`)
      assert.ok(t.boostPads.length>=8,`${planet.id} ${t.name} has only ${t.boostPads.length} boostPads`)
      if(t.id>=2)assert.ok(t.boostPads.length>=20,`${planet.id} ${t.name} should have >=20 boostPads, got ${t.boostPads.length}`)
      for(const pad of t.boostPads){
        assert.ok(Math.abs(pad.lane)+pad.r<=t.width,`${planet.id} ${t.name} pad ${pad.id} exceeds width`)
        const onRamp=t.ramps.some(r=>pad.s>r.s-18&&pad.s<r.s+r.len+22)
        assert.equal(onRamp,false,`${planet.id} ${t.name} pad ${pad.id} overlaps ramp`)
        assert.equal(isInRampNoPadZone(pad.s,t.ramps,planet.gravity),false,`${planet.id} ${t.name} pad ${pad.id} at s=${pad.s} falls inside post-ramp flight zone`)
      }
    }
  }
})

test('collectBoostPads refills recharging, partial, and full boost to 100%, allows any of 6 racers, and enforces respawn cooldown',()=>{
  const t=circuits[0]
  const dt=1/120
  const pad={id:0,s:150,lane:0,r:2.3,cooldown:0}

  // Player during 10s recharge -> refills to 100%, clears boostRecharging, allows boost on next tick
  {
    const r=newRace(t,0,true)
    r.time=4
    r.boostPads=[{...pad}]
    const p=r.drivers[0]
    p.s=150;p.lane=0;p.boost=0.2;p.boostRecharging=true;p.boosting=false
    collectBoostPads(r,dt)
    assert.equal(p.boost,1)
    assert.equal(p.boostRecharging,false)
    assert.equal(r.boostPads[0].cooldown,boostPadRespawn)
    assert.equal(r.notice,'BOOST REFILLED  /  100%')
    stepBoost(r,p,{boost:true},dt)
    assert.equal(p.boosting,true)
  }

  // Partial boost -> fills to 100%
  {
    const r=newRace(t,0,true)
    r.time=4
    r.boostPads=[{...pad}]
    const p=r.drivers[0]
    p.s=150;p.lane=1.0;p.boost=0.45;p.boostRecharging=false
    collectBoostPads(r,dt)
    assert.equal(p.boost,1)
    assert.equal(p.boostRecharging,false)
  }

  // Full boost -> stays at 100% and consumes pad
  {
    const r=newRace(t,0,true)
    r.time=4
    r.boostPads=[{...pad}]
    const p=r.drivers[0]
    p.s=150;p.lane=0;p.boost=1;p.boostRecharging=false
    collectBoostPads(r,dt)
    assert.equal(p.boost,1)
    assert.equal(r.boostPads[0].cooldown,boostPadRespawn)
    assert.equal(r.notice,'')
  }

  // Any AI racer (i=1..5) can pick up pad; cooldown blocks second racer until boostPadRespawn elapses
  for(const idx of [1,2,3,4,5]){
    const r=newRace(t,0,true)
    r.time=4
    r.boostPads=[{...pad}]
    const ai=r.drivers[idx]
    const trailing=r.drivers[0]
    ai.s=150;ai.lane=0;ai.boost=0.1;ai.boostRecharging=true
    trailing.s=100;trailing.lane=0;trailing.boost=0.3;trailing.boostRecharging=true
    collectBoostPads(r,dt)
    assert.equal(ai.boost,1)
    assert.equal(ai.boostRecharging,false)
    assert.equal(r.boostPads[0].cooldown,boostPadRespawn)

    // Move trailing racer onto the consumed pad -> blocked while cooldown > 0
    trailing.s=150
    collectBoostPads(r,dt)
    assert.equal(trailing.boost,0.3,'consumed pad must not refill second racer while on cooldown')
    assert.equal(trailing.boostRecharging,true)

    // Advance just shy of full respawn -> still unavailable
    collectBoostPads(r,boostPadRespawn-0.1)
    assert.ok(r.boostPads[0].cooldown>0)
    assert.equal(trailing.boost,0.3)

    // Complete respawn -> trailing racer picks it up and triggers a fresh cooldown
    collectBoostPads(r,0.2)
    assert.equal(trailing.boost,1)
    assert.equal(trailing.boostRecharging,false)
    assert.equal(r.boostPads[0].cooldown,boostPadRespawn)
  }
})
