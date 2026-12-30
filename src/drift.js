// Heading and velocity separate under rear-axle braking. Use the velocity
// frame for forces so yawing the chassis cannot create speed or move it sideways.
const {atan2,abs,min,max,exp,cos,sin,sqrt}=Math
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const STEP=1/120
const ONE_MINUS_EXP_10=1-exp(-STEP*10)
const ONE_MINUS_EXP_7=1-exp(-STEP*7)
const ONE_MINUS_EXP_12=1-exp(-STEP*12)
export function driftState(){
  return {handbrake:0,slip:0,slideRate:0,driftDistance:0,driftGap:0,rearTravel:0,wheelSpeed:0,rearSpeed:0,drifting:false}
}
export function updateBrake(d,input,dt){
  const pull=!d.i&&!d.air&&d.v>5&&input.drift&&!input.reverse&&!input.brake
  const target=pull?clamp((d.v-5)/5,0,1):0
  const k=dt===STEP?(pull?ONE_MINUS_EXP_10:ONE_MINUS_EXP_7):(1-exp(-dt*(pull?10:7)))
  d.handbrake+=(target-d.handbrake)*k
  if(d.air||d.v<2||d.handbrake<.002){d.handbrake=0;d.slideRate=0}
}
export function rotateSlide(d,vx,vz,grip,thrust,normalRate,dt,assisted,out){
  const speed=sqrt(vx*vx+vz*vz),slip=atan2(-d.side,d.v)
  const entry=d.handbrake,front=clamp(d.steer,-1,1)
  const response=sqrt(1480/d.model.mass)
  const desired=front*entry*(assisted?.51:.57)*sqrt(12.4/d.model.grip)
  // The front tires lead the turn, while locked rears trade propulsion for
  // drag. The combined force stays inside the available traction circle.
  const drag=entry*(.25+.13*abs(front))*grip
  const drive=clamp(thrust*(1-entry*.73)-drag,-grip*.86,grip*.86)
  const budget=sqrt(max(0,grip*grip-drive*drive))
  const steerForce=front*budget*(.98-.09*entry)
  const corner=clamp(normalRate*speed,-budget,budget)
  const blend=min(1,entry*2)
  const lateral=corner*(1-blend)+steerForce*blend
  const bearing=atan2(vx,-vz)
  const newSpeed=max(0,speed+drive*dt)
  const direction=bearing+lateral*dt/max(3,speed)
  const recovery=(assisted?5.8:4.5)*response
  const targetRate=clamp((desired-slip)*recovery,-2.3,2.3)
  d.slideRate+=(targetRate-d.slideRate)*(dt===STEP?ONE_MINUS_EXP_12:(1-exp(-dt*12)))
  d.yaw+=direction-bearing+(d.slideRate+d.yawKick)*dt
  const nvx=sin(direction)*newSpeed,nvz=-cos(direction)*newSpeed
  if(out){
    out.vx=nvx;out.vz=nvz;out.lateral=lateral;out.drive=drive
    return out
  }
  return {vx:nvx,vz:nvz,lateral,drive}
}
export function measureDrift(race,d,dt){
  d.slip=d.air||d.v<3?0:atan2(-d.side,d.v)
  if(d.i)return
  d.drifting=d.handbrake>.16&&abs(d.slip)>.12&&d.v>6&&!d.air&&d.impact<.02
  if(d.drifting){
    d.driftDistance+=sqrt(d.v*d.v+d.side*d.side)*dt
    d.driftGap=0
    race.bestDrift=max(race.bestDrift,d.driftDistance)
  }else if(d.driftDistance){
    d.driftGap+=dt
    if(d.driftGap>.22||d.air||d.impact>.02){
      if(d.driftDistance>5&&race.time>race.until&&!d.air&&!d.impact){
        race.notice='DRIFT  /  '+Math.round(d.driftDistance)+' M'
        race.until=race.time+1.3
      }
      d.driftDistance=0
    }
  }
}
