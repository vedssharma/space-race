import test from 'node:test'
import assert from 'node:assert/strict'
import {chassis} from './src/contact.js'
import {boostDuration,boostRecharge,shouldAiBoost,stepBoost,boostHudState} from './src/boost.js'
import {circuits,newRace,tick,step} from './src/race.js'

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

test('partial hold burns charge proportionally (~0.5s leaves ~72%) and releasing pauses drain without triggering recharge',()=>{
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

  const pausedCharge=d.boost
  for(let n=0;n<120;n++)stepBoost(race,d,{boost:false},dt)
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,false)
  assert.equal(d.boost,pausedCharge)
  assert.ok(d.boostFlame<0.35)
})

test('re-holding consumes remaining charge seamlessly across multiple bursts',()=>{
  const race=makeRace()
  const d=makeDriver()
  const dt=1/120

  for(let n=0;n<60;n++)stepBoost(race,d,{boost:true},dt)
  stepBoost(race,d,{boost:false},dt)
  const afterFirstBurst=d.boost

  for(let n=0;n<60;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(race.boosts,2)
  assert.equal(d.boosting,true)
  assert.equal(d.boostRecharging,false)
  assert.ok(Math.abs(d.boost-(afterFirstBurst-0.5/boostDuration))<1e-9)

  stepBoost(race,d,{boost:false},dt)
  const afterSecondBurst=d.boost
  assert.equal(d.boosting,false)
  assert.equal(d.boost,afterSecondBurst)

  for(let n=0;n<60;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(race.boosts,3)
  assert.equal(d.boosting,true)
  assert.ok(d.boost>0&&d.boost<0.2)
})

test('reaching 0 enters 10s recharge, ignores input.boost during recharge, and resets when full',()=>{
  const race=makeRace()
  const d=makeDriver()
  const dt=1/120

  // Burn full 1.8s = 216 ticks
  for(let n=0;n<216;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boost,0)
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,true)
  assert.equal(race.boosts,1)

  // Holding boost during recharge is ignored and takes full 10s (1200 ticks)
  for(let n=0;n<600;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,true)
  assert.equal(race.boosts,1)
  assert.ok(Math.abs(d.boost-0.5)<1e-6)

  for(let n=0;n<599;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boostRecharging,true)
  assert.ok(d.boost<1)

  // 1200th tick completes recharge and resets boostRecharging
  stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boost,1)
  assert.equal(d.boostRecharging,false)
  assert.equal(d.boosting,false)

  // Next tick can fire boost again
  stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boosting,true)
  assert.equal(race.boosts,2)
  assert.ok(d.boost<1)
})

test('missed driver continues in-progress recharge without starting boost and decays flame',()=>{
  const race=makeRace()
  const d=makeDriver({missed:1.5,boost:0.2,boosting:true,boostRecharging:true,boostFlame:0.8})
  const dt=1/120

  for(let n=0;n<60;n++)stepBoost(race,d,{boost:true},dt)
  assert.equal(d.boosting,false)
  assert.equal(d.boostRecharging,true)
  assert.equal(race.boosts,0)
  assert.ok(Math.abs(d.boost-(0.2+0.5/boostRecharge))<1e-9)
  assert.ok(d.boostFlame<0.8*Math.exp(-0.5*12)+1e-9)

  // Missed driver not recharging does not recharge and cannot boost
  const dPaused=makeDriver({missed:1,boost:0.5,boosting:false,boostRecharging:false,boostFlame:0.5})
  stepBoost(race,dPaused,{boost:true},dt)
  assert.equal(dPaused.boost,0.5)
  assert.equal(dPaused.boosting,false)
  assert.equal(dPaused.boostRecharging,false)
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

test('AI stepBoost uses identical fuel, pause, and 10s recharge mechanics without incrementing race.boosts',()=>{
  const race=makeRace()
  const ai=makeDriver({i:1})
  const dt=1/120

  for(let n=0;n<60;n++)stepBoost(race,ai,{aiBoost:true},dt)
  assert.equal(ai.boosting,true)
  assert.equal(ai.boostRecharging,false)
  assert.equal(race.boosts,0)
  assert.ok(Math.abs(ai.boost-(1-0.5/boostDuration))<1e-9)

  const pausedCharge=ai.boost
  for(let n=0;n<60;n++)stepBoost(race,ai,{aiBoost:false},dt)
  assert.equal(ai.boosting,false)
  assert.equal(ai.boostRecharging,false)
  assert.equal(ai.boost,pausedCharge)

  for(let n=0;n<156;n++)stepBoost(race,ai,{aiBoost:true},dt)
  assert.equal(ai.boost,0)
  assert.equal(ai.boosting,false)
  assert.equal(ai.boostRecharging,true)
  assert.equal(race.boosts,0)

  for(let n=0;n<1200;n++)stepBoost(race,ai,{aiBoost:true},dt)
  assert.equal(ai.boost,1)
  assert.equal(ai.boostRecharging,false)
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
    r.drivers[0].s=0
    r.drivers[2].s=0
    r.drivers[3].s=0
    return {r,ai}
  }

  // Clear straight: fires
  {
    const {r,ai}=makeAiRace(true)
    const ctx={here:straightPose,laneErr:0,grip:ai.model.grip,paceLimit:45,safetyLimit:60,maxSpeed:ai.model.speed}
    assert.equal(shouldAiBoost(r,ai,ctx),true)
  }

  // Airborne, countdown, finished, recharging: suppressed
  {
    const {r,ai}=makeAiRace(true)
    const ctx={here:straightPose,laneErr:0,grip:ai.model.grip,paceLimit:45,safetyLimit:60,maxSpeed:ai.model.speed}
    ai.air=0.2
    assert.equal(shouldAiBoost(r,ai,ctx),false)
    ai.air=0;r.time=-0.5
    assert.equal(shouldAiBoost(r,ai,ctx),false)
    r.time=2;ai.finish=15
    assert.equal(shouldAiBoost(r,ai,ctx),false)
    ai.finish=0;ai.boostRecharging=true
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

test('all three AI opponents actively boost, recharge, and finish cleanly in assisted and natural races',()=>{
  const neutral={gas:1,brake:false,steer:0,reverse:0,boost:false}
  for(const [trackId,assist] of [[0,true],[2,true],[0,false],[2,false]]){
    const t=circuits[trackId]
    const r=newRace(t,0,assist)
    const aiDrivers=r.drivers.slice(1)
    const ignitions=[0,0,0]
    const recharges=[0,0,0]
    const prevBoosting=[false,false,false]
    const prevRecharging=[false,false,false]

    const maxSteps=Math.ceil(360/step)
    for(let n=0;n<maxSteps&&!aiDrivers.every(d=>d.finish);n++){
      tick(r,neutral)
      aiDrivers.forEach((d,idx)=>{
        if(d.boosting&&!prevBoosting[idx])ignitions[idx]++
        if(d.boostRecharging&&!prevRecharging[idx])recharges[idx]++
        prevBoosting[idx]=d.boosting
        prevRecharging[idx]=d.boostRecharging
      })
    }

    assert.equal(r.boosts,0,`${t.name} (assist=${assist}) should not count AI boosts as player boosts`)
    for(let idx=0;idx<3;idx++){
      assert.ok(aiDrivers[idx].finish>0,`${t.name} (assist=${assist}) AI ${idx+1} should finish`)
      assert.ok(ignitions[idx]>=2,`${t.name} (assist=${assist}) AI ${idx+1} ignited boost only ${ignitions[idx]} times`)
      assert.ok(recharges[idx]>=1,`${t.name} (assist=${assist}) AI ${idx+1} triggered recharge ${recharges[idx]} times`)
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
    label:'RECHARGING · 40%'
  })
})
