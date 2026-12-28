import {hazardLane} from './contact.js'

export const boostDuration=1.8, boostRecharge=10, boostPadRespawn=6

export function collectBoostPads(race,dt){
  if(!race?.boostPads?.length)return
  for(const pad of race.boostPads){
    if(pad.cooldown>0)pad.cooldown=Math.max(0,pad.cooldown-dt)
  }
  if(race.time<0)return
  for(const d of race.drivers||[]){
    if(d.finish||d.missed||d.y>1.6)continue
    for(const pad of race.boostPads){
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

  const grip=ctx.grip??(race.assist?d.model.grip:g*1.28)
  const aBrake=grip*(race.assist?0.55:0.78)
  const brakeBuffer=race.assist?54:10
  const cornerFactor=race.assist?1.18:0.85
  const lookDists=race.assist?[0,18,36,54,76,100,130]:[0,18,36,54,78,106,140,180]
  const finishS=t.length-15
  let safeBoostSpeed=Infinity
  for(const k of lookDists){
    if(d.s+k>finishS)break
    const bendK=Math.abs(t.curveAt(d.s+k))
    const vCorner=Math.sqrt(grip*cornerFactor/Math.max(0.0001,bendK))
    const vSafeK=Math.sqrt(vCorner*vCorner+2*aBrake*Math.max(0,k-brakeBuffer))
    if(vSafeK<safeBoostSpeed)safeBoostSpeed=vSafeK
  }

  for(const h of t.hazards){
    const dist=h.s-d.s
    if(dist<-2||dist>(race.assist?70:120))continue
    if(h.type==='slider'){
      if(!race.assist)return false
      if(dist<56){
        const loc=hazardLane(h,race.time+dist/Math.max(speed+8,12))
        if(Math.abs(loc-d.lane)<(dist<32?5.0:4.5))return false
      }
    }else if(dist<(race.assist?45:75)&&Math.abs(h.lane-d.lane)<3.6){
      return false
    }
  }

  for(const r of t.ramps){
    if(r.s-d.s<=28&&d.s<=r.s+r.len&&Math.abs(d.lane-r.lane)<=r.w/2+1.5){
      if(speed>(g<3&&r.rise>=0.7?40:44))return false
    }
  }

  for(const other of race.drivers||[]){
    if(other===d||other.finish||other.missed)continue
    const dist=other.s-d.s
    if(dist>0&&dist<20&&Math.abs(other.lane-d.lane)<2.6&&other.v<speed+6)return false
  }

  const naturalCap=!race.assist?Math.max(18,Math.min(42,18*Math.sqrt(g/1.62)))*1.32:Infinity
  const maxSpeed=ctx.maxSpeed??d.model?.speed??45
  const paceLimit=ctx.paceLimit??maxSpeed
  const boostedCap=Math.min(maxSpeed*1.32,paceLimit*1.32,safeBoostSpeed,naturalCap)
  return active?speed<boostedCap-0.5:(boostedCap-speed)>=(race.assist?4.5:3.0)
}

export function stepBoost(race,d,input,dt){
  if(d.missed){
    d.boosting=false
    d.boostFlame*=Math.exp(-dt*12)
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
  d.boostFlame+=((d.boosting?1:0)-d.boostFlame)*(1-Math.exp(-dt*(d.boosting?22:12)))
}

export function boostHudState(d){
  const pct=Math.round(Math.max(0,Math.min(1,d.boost??1))*100)
  const active=!!d.boosting, charging=!!d.boostRecharging
  const label=active?'JET BOOST · '+pct+'%':charging&&pct>0?'CHARGING · '+pct+'% · READY':charging?'RECHARGING · 0%':pct>=100?'JET READY · HOLD LMB':'JET READY · '+pct+'%'
  return {pct,active,charging,label}
}
