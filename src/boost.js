import {hazardLane} from './contact.js'

export const boostDuration=1.8, boostRecharge=10, boostPadRespawn=6
const LOOK_DISTS_ASSIST=[0,18,36,54,76,100,130]
const LOOK_DISTS_NATURAL=[0,18,36,54,78,106,140,180]
const STEP=1/120
const EXP_STEP_12=Math.exp(-STEP*12)
const ONE_MINUS_EXP_STEP_12=1-Math.exp(-STEP*12)
const ONE_MINUS_EXP_STEP_22=1-Math.exp(-STEP*22)

export function collectBoostPads(race,dt){
  const pads=race?.boostPads
  if(!pads?.length)return
  const padLen=pads.length
  for(let i=0;i<padLen;i++){
    const pad=pads[i]
    if(pad.cooldown>0)pad.cooldown=Math.max(0,pad.cooldown-dt)
  }
  if(race.time<0)return
  const drivers=race.drivers
  if(!drivers)return
  const padsSorted=pads._sorted===true
  for(let di=0;di<drivers.length;di++){
    const d=drivers[di]
    if(d.finish||d.missed||d.y>1.6)continue
    let pStart=0
    if(padsSorted){
      const minS=d.s-5
      let pi=d._padIdx|0
      if(pi>padLen)pi=padLen
      while(pi>0&&pads[pi-1].s>=minS)pi--
      while(pi<padLen&&pads[pi].s<minS)pi++
      d._padIdx=pi
      pStart=pi
    }
    const maxS=d.s+5
    for(let pi=pStart;pi<padLen;pi++){
      const pad=pads[pi]
      if(padsSorted&&pad.s>maxS)break
      if(pad.cooldown>0)continue
      if(Math.abs(d.s-pad.s)<=pad.r+1.8&&Math.abs(d.lane-pad.lane)<=pad.r+1.15){
        const refilled=d.boostRecharging||d.boost<0.999
        d.boost=1
        d.boostRecharging=false
        d.boostEmptyLock=false
        d.boostPickup={time:race.time,padId:pad.id,x:d.x,z:d.z,y:(d.deck||0)+(d.y||0)}
        pad.cooldown=boostPadRespawn
        if(!d.i&&refilled&&race.time>=(race.until||0)){
          race.notice='BOOST REFILLED  /  100%'
          race.until=race.time+0.95
        }
        break
      }
    }
  }
}

export function shouldAiBoost(race,d,ctx={}){
  if(!race?.track||!d||race.time<0||d.finish||d.missed||d.air>0||d.v<-0.5||d.stuck>0.35)return false
  const active=Boolean(d.boosting)
  if(active?d.boost<=0:d.boost<0.25)return false
  if(race.time<0.25+d.i*0.14)return false

  const t=race.track
  const here=ctx.here||t.at(d.s)
  const speed=Math.abs(d.v)
  const g=race.gravity??1.62

  const yawErr=Math.abs(Math.atan2(Math.sin(d.yaw-here.yaw),Math.cos(d.yaw-here.yaw)))
  if(yawErr>(race.assist?(active?0.28:0.20):(active?0.18:0.12)))return false
  if(Math.abs(d.side)>(race.assist?(active?1.8:1.2):(active?0.95:0.65)))return false
  if(Math.abs(ctx.laneErr??0)>(active?3.2:2.3)||Math.abs(d.lane)>t.width-1.9)return false

  const margin=active?0.5:(race.assist?4.5:3.0)
  const required=speed+margin
  const naturalCap=!race.assist?Math.max(18,Math.min(42,18*Math.sqrt(g/1.62)))*1.32:Infinity
  const maxSpeed=ctx.maxSpeed??d.model?.speed??45
  const paceLimit=ctx.paceLimit??maxSpeed
  const baseCap=Math.min(maxSpeed*1.32,paceLimit*1.32,naturalCap)
  if(active?baseCap<=required:baseCap<required)return false

  const drivers=race.drivers
  if(drivers){
    for(let i=0;i<drivers.length;i++){
      const other=drivers[i]
      if(other===d||other.finish||other.missed)continue
      const dist=other.s-d.s
      if(dist>0&&dist<20&&Math.abs(other.lane-d.lane)<2.6&&other.v<speed+6)return false
    }
  }

  const ramps=t.ramps
  const rampsSorted=ramps._sorted===true
  const rampSpeedLimit=g<3?40:44
  for(let i=0;i<ramps.length;i++){
    const r=ramps[i]
    if(rampsSorted&&r.s-d.s>28)break
    if(r.s-d.s<=28&&d.s<=r.s+r.len&&Math.abs(d.lane-r.lane)<=r.w/2+1.5){
      if(speed>(r.rise>=0.7?rampSpeedLimit:44))return false
    }
  }

  const hazards=t.hazards
  const hazLen=hazards.length
  const hazSorted=hazards._sorted===true
  const hazMaxDist=race.assist?70:120
  const staticDist=race.assist?45:75
  let hStart=0
  if(hazSorted){
    const minS=d.s-2
    let hi=d._hazIdx|0
    if(hi>hazLen)hi=hazLen
    while(hi>0&&hazards[hi-1].s>=minS)hi--
    while(hi<hazLen&&hazards[hi].s<minS)hi++
    d._hazIdx=hi
    hStart=hi
  }
  for(let i=hStart;i<hazLen;i++){
    const h=hazards[i]
    const dist=h.s-d.s
    if(hazSorted&&dist>hazMaxDist)break
    if(dist<-2||dist>hazMaxDist)continue
    if(h.type==='slider'){
      if(!race.assist)return false
      if(dist<56){
        const loc=hazardLane(h,race.time+dist/Math.max(speed+8,12))
        if(Math.abs(loc-d.lane)<(dist<32?5.0:4.5))return false
      }
    }else if(dist<staticDist&&Math.abs(h.lane-d.lane)<3.6){
      return false
    }
  }

  const grip=ctx.grip??(race.assist?d.model.grip:g*1.28)
  const aBrake=grip*(race.assist?0.55:0.78)
  const brakeBuffer=race.assist?54:10
  const gripCorner=grip*(race.assist?1.18:0.85)
  const lookDists=race.assist?LOOK_DISTS_ASSIST:LOOK_DISTS_NATURAL
  const finishS=t.length-15
  const required2=required*required
  const twoABrake=2*aBrake
  for(let i=0;i<lookDists.length;i++){
    const k=lookDists[i]
    if(d.s+k>finishS)break
    let bendK
    if(i===0&&ctx.b0!==undefined)bendK=ctx.b0
    else if(i===1&&ctx.b1!==undefined)bendK=ctx.b1
    else if(i===2&&ctx.b2!==undefined)bendK=ctx.b2
    else if(i===3&&ctx.b3!==undefined)bendK=ctx.b3
    else bendK=Math.abs(t.curveAt(d.s+k))
    const vCorner2=gripCorner/Math.max(0.0001,bendK)
    const dBrake=k-brakeBuffer
    const vSafeK2=dBrake>0?vCorner2+twoABrake*dBrake:vCorner2
    if(active?vSafeK2<=required2:vSafeK2<required2)return false
  }

  return true
}

export function stepBoost(race,d,input,dt){
  if(d.missed){
    d.boosting=false
    d.boostFlame*=dt===STEP?EXP_STEP_12:Math.exp(-dt*12)
    if(d.boost<1){
      d.boost=Math.min(1,d.boost+dt/boostRecharge)
      d.boostRecharging=d.boost<1
      if(d.boost>=1){d.boost=1;d.boostRecharging=false;d.boostEmptyLock=false}
    }
    return
  }
  const ai=d.i>0
  const trigger=ai?Boolean(input?.aiBoost):Boolean(input?.boost)
  if(!trigger)d.boostEmptyLock=false
  if(trigger&&!d.boostEmptyLock&&d.boost>0&&!d.finish&&race.time>=0){
    if(!d.boosting&&!ai)race.boosts=(race.boosts||0)+1
    d.boosting=true
    d.boostRecharging=false
    d.boost=Math.max(0,d.boost-dt/boostDuration)
    if(d.boost<=0){d.boost=0;d.boosting=false;d.boostRecharging=true;d.boostEmptyLock=true}
  }else{
    d.boosting=false
    if(d.boost<1&&(race.time>=0||d.boostRecharging)){
      d.boost=Math.min(1,d.boost+dt/boostRecharge)
      d.boostRecharging=d.boost<1
      if(d.boost>=1){d.boost=1;d.boostRecharging=false;d.boostEmptyLock=false}
    }
  }
  const k=dt===STEP?(d.boosting?ONE_MINUS_EXP_STEP_22:ONE_MINUS_EXP_STEP_12):(1-Math.exp(-dt*(d.boosting?22:12)))
  d.boostFlame+=((d.boosting?1:0)-d.boostFlame)*k
}

export function boostHudState(d){
  const pct=Math.round(Math.max(0,Math.min(1,d.boost??1))*100)
  const active=!!d.boosting, charging=!!d.boostRecharging
  const label=active?'JET BOOST · '+pct+'%':charging&&pct>0?'CHARGING · '+pct+'% · READY':charging?'RECHARGING · 0%':pct>=100?'JET READY · HOLD LMB':'JET READY · '+pct+'%'
  return {pct,active,charging,label}
}
