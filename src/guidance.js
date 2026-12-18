import {gravity,hazardLane,clamp,rampRise} from './race.js'
import {project} from './contact.js'

const {abs,min,max,sqrt,sin,cos,hypot}=Math
export const recordKey=(t,assist,mode='race',planetId='moon')=>(planetId&&planetId!=='moon'?planetId+'-':'')+(mode==='trial'?'tt-':'')+t.id+'-'+(assist?'assisted':'natural')

// Preview a constant-speed launch with the current slip, then find where
// the ballistic path intersects the road. A curving runout can be several
// lanes away from the tangent even when the car is perfectly straight.
export function landingLane(t,r,d,g=gravity){
  const lip=r.s+r.len,launch=t.at(lip,d.lane),rise=rampRise(r,g)
  const offset=d.yaw+Math.atan2(d.side,d.v)-t.at(d.s).yaw
  const speed=hypot(d.v,d.side)
  const vy=speed*cos(offset)*rise/r.len
  const flight=(vy+sqrt(vy*vy+2*g*rise))/g
  const range=flight*speed*cos(Math.atan(rise/r.len))
  const end={s:lip+range,x:launch.x+range*sin(launch.yaw+offset),z:launch.z-range*cos(launch.yaw+offset)}
  project(t,end)
  return end.lane
}

export function drivingCue(race){
  const {track:t,time,assist}=race,d=race.drivers[0],g=race.gravity??gravity
  if(time<0||d.air||d.missed||d.v<5)return ''
  const heading=d.yaw-t.at(d.s).yaw
  const speed=d.v*cos(heading)-d.side*sin(heading)
  if(speed<4)return ''
  const lateral=d.v*sin(heading)+d.side*cos(heading)
  const grip=(assist?d.model.grip:g*1.28)*(1-.075*(d.zones.left+d.zones.right))
  // Forecast the obstacle's position when the nose reaches it. Limit lateral
  // extrapolation because the driver can change steering before arrival.
  for(const h of t.hazards){
    const dist=h.s-d.s
    if(dist<=1||dist>min(115,speed*(assist?2.25:3.2)))continue
    const eta=max(0,dist-2.45)/speed
    const lane=hazardLane(h,time+eta)
    const approach=d.lane+clamp(lateral*min(.54,eta),-4,4)
    if(min(abs(d.lane-lane),abs(approach-lane))>h.r+2.1)continue
    const left=lane>0
    const label=h.type==='slider'?'MOVING BARRIER':h.type==='rock'?'ROCK':'BARRIER'
    return left?'‹‹  PASS LEFT  /  '+label:label+'  /  PASS RIGHT  ››'
  }
  for(const r of t.ramps){
    const dist=r.s-d.s
    if(dist< -r.len||dist>speed*1.65||abs(d.lane-r.lane)>r.w*.5)continue
    const lane=landingLane(t,r,d,g)
    if(abs(lane)>t.width-2.1)return lane>0?'‹‹  AIM LEFT  /  JUMP':'JUMP  /  AIM RIGHT  ››'
    if(dist>0)return 'RAMP  /  '+Math.ceil(dist/5)*5+' M'
    return 'JUMP  /  ALIGNED'
  }
  // Find the most restrictive bend inside braking distance, including
  // reaction time. Account for available traction in both handling modes.
  let target=Infinity,turn=0
  const braking=grip*.75
  const range=min(175,speed*.9+speed*speed/(2*braking),t.length-15-d.s)
  for(let dist=5;dist<range;dist+=5){
    const curve=t.curveAt(d.s+dist)
    const safe=grip/max(.0001,abs(curve))
    const v2=safe+2*braking*max(0,dist-speed*.84)
    if(v2<target){target=v2;turn=curve}
  }
  if(speed**2>target*1.12)return turn>0?'BRAKE  /  RIGHT  ››':'‹‹  LEFT  /  BRAKE'
  return ''
}
