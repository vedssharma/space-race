import { CatmullRomCurve3, Vector3, MathUtils } from 'three'

import { chassis, hazardLane, project, solveContacts } from './contact.js'
import {driftState,updateBrake,rotateSlide,measureDrift} from './drift.js'
import {getPlanet,surfaceProfile} from './planets.js'
import {routeFor,planetIndex} from './trackLayouts.js'
import {boostDuration,boostPadRespawn,boostRecharge,collectBoostPads,shouldAiBoost,stepBoost} from './boost.js'
import {placeBoostPads,rampPadClearance} from './boostPads.js'
import {updatePlayerSteer,computePlayerCornering} from './steering.js'
import {resolveRamps} from './ramps.js'
export {hazardLane,boostDuration,boostPadRespawn,boostRecharge,rampPadClearance}

export const gravity = 1.62
export const clamp = MathUtils.clamp
const { sin, cos, atan2, abs, min, max, sqrt, PI } = Math
const TWO_PI = PI * 2
const angle = a => atan2(sin(a),cos(a))
const fastAngle = d => {
  while (d > PI) d -= TWO_PI
  while (d < -PI) d += TWO_PI
  return d
}
const WHEEL_RADIUS = .474
const RAD_S_TO_RPM = 60 / TWO_PI
const RPM_TO_RAD_S = TWO_PI / 60
const GEAR_RATIOS = [.28,.435,.615,.815,1.07]
export const step = 1/120
const EXP_DT_7 = Math.exp(-step*7)
const EXP_DT_11 = Math.exp(-step*11)
const EXP_DT_12 = Math.exp(-step*12)
const EXP_DT_10 = Math.exp(-step*10)
const EXP_DT_1_1 = Math.exp(-step*1.1)
const EXP_DT_4_7 = Math.exp(-step*4.7)
const EXP_DT_6 = Math.exp(-step*6)
const EXP_DT_0_16 = Math.exp(-step*.16)
const EXP_DT_0_32 = Math.exp(-step*.32)
const ONE_MINUS_EXP_DT_12 = 1 - Math.exp(-step*12)
const ONE_MINUS_EXP_DT_13 = 1 - Math.exp(-step*13)
const ONE_MINUS_EXP_DT_14 = 1 - Math.exp(-step*14)
const ONE_MINUS_EXP_DT_16 = 1 - Math.exp(-step*16)
const ONE_MINUS_EXP_DT_24 = 1 - Math.exp(-step*24)
const ONE_MINUS_EXP_DT_5 = 1 - Math.exp(-step*5)
const ONE_MINUS_EXP_DT_9 = 1 - Math.exp(-step*9)
const herePose = {x:0,z:0,yaw:0}
const aheadPose = {x:0,z:0,yaw:0}
const coastPose = {x:0,z:0,yaw:0}
const aiBoostCtx = {here:herePose,laneErr:0,grip:0,paceLimit:0,safetyLimit:0,maxSpeed:0,b0:0,b1:0,b2:0,b3:0}
const aiBoostInput = {aiBoost:false}
const turnParams = {
  speed:0,dir:1,grip:0,thrust:0,bend:0,steer:0,guidance:0,
  assist:true,hereYaw:0,aheadYaw:0,dYaw:0,center:0,handbrake:0,side:0
}
const turnOut = {yawRate:0,wheelAngle:0,latBudget:0,sideDamp:0,cornerTightness:0}
const slideOut = {vx:0,vz:0,lateral:0,drive:0}
const rampOut = {floor:0,vx:0,vz:0}
const prevS = []
export const cars = [
  {id:'apex', style:'gt', price:0, name:'Apex GT', number:'07', mass:1480, speed:43, power:7.4, grip:12.4, springK:26, damperC:6.2, travelMax:.16, peakRpm:5800, height:1.51, cowlY:1.70, pitchRatio:1, detail:'GT3 Coupe • Balanced AWD'},
  {id:'vega', style:'sport', price:0, name:'Vega RS', number:'21', mass:1320, speed:50, power:8.1, grip:10.8, springK:34, damperC:7.4, travelMax:.12, peakRpm:6400, height:1.39, cowlY:1.58, pitchRatio:1.09, detail:'Supercar • High top speed'},
  {id:'atlas', style:'heavy', price:0, name:'Atlas X', number:'46', mass:1780, speed:37, power:8.5, grip:15, springK:19, damperC:5.1, travelMax:.24, peakRpm:4800, height:1.78, cowlY:1.92, pitchRatio:.88, detail:'Dakar Hatch • High lunar grip'},
  {id:'stratos', style:'rally', price:10, name:'Stratos 84', number:'77', mass:1240, speed:45, power:8.6, grip:13.8, springK:23, damperC:5.8, travelMax:.20, peakRpm:6100, height:1.44, cowlY:1.66, pitchRatio:1.04, detail:'Group B Rally • Agile wedge'},
  {id:'solstice', style:'hypercar', price:12, name:'Solstice LMP', number:'91', mass:1180, speed:51, power:8.4, grip:13.4, springK:36, damperC:7.8, travelMax:.11, peakRpm:6800, height:1.24, cowlY:1.46, pitchRatio:1.16, detail:'Le Mans LMH • Endurance aero'},
  {id:'titan', style:'trophy', price:14, name:'Titan Baja', number:'88', mass:1850, speed:38, power:8.7, grip:15.5, springK:17, damperC:4.8, travelMax:.28, peakRpm:4600, height:1.88, cowlY:2.04, pitchRatio:.82, detail:'Trophy Truck • Long-travel Baja'},
  {id:'aether', style:'formula', price:18, name:'Aether F1', number:'01', mass:1050, speed:52, power:8.7, grip:14.2, springK:40, damperC:8.4, travelMax:.09, peakRpm:7200, height:1.12, cowlY:1.32, pitchRatio:1.32, detail:'Open-Wheel • Featherweight F1'},
  {id:'valkyrie', style:'cyber', price:22, name:'Valkyrie X', number:'99', mass:1260, speed:53, power:8.8, grip:13.6, springK:35, damperC:7.6, travelMax:.12, peakRpm:7000, height:1.22, cowlY:1.44, pitchRatio:1.22, detail:'Vision GT • Cyber prototype'}
]
export function circuit(id,planetId='moon') {
  const waypoints=routeFor(planetId,id)
  const pIdx=planetIndex(planetId)
  const curve = new CatmullRomCurve3(waypoints.map(([x,z])=>new Vector3(x,0,z)),true)
  curve.arcLengthDivisions=3000
  const length=Math.round(curve.getLength())
  const baseWidth=[12,10,9,8.6,8.3,8.0,7.85,7.7,7.55][id]
  const width=[15.8,14.5,13.6,13.1,12.8,12.5,12.2,12.0,11.8][id]
  const pts=curve.getSpacedPoints(length)
  const wrap=s=>(s%length+length)%length
  for(let i=0;i<length;i++){
    const a=pts[wrap(i-2)],b=pts[wrap(i+2)]
    pts[i].yaw=atan2(b.x-a.x,a.z-b.z)
  }
  pts[length]=pts[0]
  const px=new Float64Array(length+1)
  const pz=new Float64Array(length+1)
  const pyaw=new Float64Array(length+1)
  const dYaw=new Float64Array(length)
  for(let i=0;i<=length;i++){
    px[i]=pts[i].x
    pz[i]=pts[i].z
    pyaw[i]=pts[i].yaw
  }
  for(let i=0;i<length;i++){
    dYaw[i]=angle(pyaw[i+1]-pyaw[i])
  }
  function yawAt(s){
    let n=s%length;if(n<0)n+=length
    let i=Math.floor(n);if(i>=length){i=0;n=0}
    return pyaw[i]+dYaw[i]*(n-i)
  }
  function atInto(s,lane,out){
    let n=s%length;if(n<0)n+=length
    let i=Math.floor(n);if(i>=length){i=0;n=0}
    const u=n-i
    const yaw=pyaw[i]+dYaw[i]*u
    const x=px[i]+(px[i+1]-px[i])*u
    const z=pz[i]+(pz[i+1]-pz[i])*u
    if(lane===0){
      out.x=x;out.z=z;out.yaw=yaw
    }else{
      out.x=x+cos(yaw)*lane
      out.z=z+sin(yaw)*lane
      out.yaw=yaw
    }
    return out
  }
  function at(s,lane=0){
    let n=s%length;if(n<0)n+=length
    let i=Math.floor(n);if(i>=length){i=0;n=0}
    const u=n-i
    const yaw=pyaw[i]+dYaw[i]*u
    const x=px[i]+(px[i+1]-px[i])*u
    const z=pz[i]+(pz[i+1]-pz[i])*u
    if(lane===0)return {x,z,yaw}
    return {x:x+cos(yaw)*lane,z:z+sin(yaw)*lane,yaw}
  }
  const curveAt=s=>fastAngle(yawAt(s+5)-yawAt(s-5))*.1
  // Scan straight corridors per layout so no two worlds or tracks open with the same jump.
  let ramps
  if(planetId==='moon'&&id===0){
    ramps=[[46,0,0.85,13.0,22],[439,5.6,0.22,5.0,11],[836,0,0.48,10.6,20]].map(([s,lane,rise,w,len])=>({s,lane,rise,w,len}))
  }else{
    const targetCount=[3,3,4,4,5,5,5,5,6][id]
    const minStart=id===0?(150+pIdx*32):(165+((id*73+pIdx*113)%190))
    const candidates=[]
    for(let s=minStart;s<length-165;s+=10){
      let bestRun=0
      const base=at(s,0),lip=at(s+18,0)
      for(let d=28;d<=310;d+=8){
        const bx=base.x+(d+18)*sin(base.yaw),bz=base.z-(d+18)*cos(base.yaw)
        const lx=lip.x+d*sin(lip.yaw),lz=lip.z-d*cos(lip.yaw)
        const q=at(s+18+d,0)
        const bl=abs((bx-q.x)*cos(q.yaw)+(bz-q.z)*sin(q.yaw))
        const ll=abs((lx-q.x)*cos(q.yaw)+(lz-q.z)*sin(q.yaw))
        if(max(bl,ll)>baseWidth-2.6)break
        bestRun=d
      }
      let preCurve=0
      for(let k=-90;k<=0;k+=15)preCurve=max(preCurve,abs(curveAt(s+k)))
      if(bestRun>=70)candidates.push({s,run:bestRun,pre:preCurve,score:bestRun-preCurve*5500})
    }
    candidates.sort((a,b)=>b.score-a.score)
    const chosen=[]
    for(const c of candidates){
      if(chosen.every(p=>abs(p.s-c.s)>=250&&length-abs(p.s-c.s)>=200))chosen.push(c)
      if(chosen.length>=targetCount)break
    }
    if(chosen.length<2){
      for(let s=220;s<length-180&&chosen.length<3;s+=Math.floor((length-400)/3)){
        if(chosen.every(p=>abs(p.s-s)>=200))chosen.push({s,run:75,pre:0,score:75})
      }
    }
    chosen.sort((a,b)=>a.s-b.s)
    let heroIdx=0
    for(let j=1;j<chosen.length;j++)if(chosen[j].score>chosen[heroIdx].score)heroIdx=j
    ramps=chosen.map((c,j)=>{
      const mix=(j+id+pIdx)%4
      let w,len,maxRise
      if(j===heroIdx&&c.run>=195){w=Number((width*2-1.0).toFixed(1));len=30;maxRise=1.85}
      else if(j===heroIdx){w=Number((width*2-1.0).toFixed(1));len=22;maxRise=1.10}
      else if(c.run>=145&&mix!==2){w=min(width*2-2.2,Number((width*1.45).toFixed(1)));len=22;maxRise=1.10}
      else if(mix===2&&c.run<120){w=5.0;len=11;maxRise=.28}
      else {w=min(width*2-2.4,Number((width*1.32).toFixed(1)));len=18;maxRise=.68}
      const base=at(c.s,0),lip=at(c.s+len,0)
      let rise=.22
      for(let r=maxRise;r>=.20;r-=.04){
        const slope=r/len,vy=50*slope,fl=(vy+sqrt(vy*vy+2*1.62*r))/1.62
        const dist=50*(1/sqrt(1+slope*slope))*fl
        const pad=r>.9?3.8:2.75
        let ok=c.s+len+dist<length-35
        for(const frac of [.5,.85,1]){
          const dd=dist*frac,q=at(c.s+len+dd,0)
          const bx=base.x+(len+dd)*sin(base.yaw),bz=base.z-(len+dd)*cos(base.yaw)
          const lx=lip.x+dd*sin(lip.yaw),lz=lip.z-dd*cos(lip.yaw)
          const bl=abs((bx-q.x)*cos(q.yaw)+(bz-q.z)*sin(q.yaw))
          const ll=abs((lx-q.x)*cos(q.yaw)+(lz-q.z)*sin(q.yaw))
          if(max(bl,ll)>=baseWidth-pad){ok=false;break}
        }
        if(ok){rise=Number(r.toFixed(2));break}
      }
      return {s:c.s,lane:0,rise,w,len}
    })
  }
  const rampRunout=r=>{
    const slope=r.rise/r.len,vy=50*slope
    const flight=(vy+sqrt(vy*vy+2*gravity*r.rise))/gravity
    return max(158,Math.ceil(r.len+50*flight+24))
  }
  // A cosine crown connects flat jump runouts to the next approach. Both
  // the grade and the elevation reach zero at each join.
  const ridges=ramps.map((r,j)=>{
    const start=r.s+rampRunout(r),span=(ramps[j+1]?.s??length)-start-22
    const peak=Math.min([4.6,10.5,16,18,20,22,24,26,28][id],span*.024)*(j%2?-1:1)
    return {start,end:start+span,span,invSpan:PI/span,peak}
  }).filter(h=>h.span>60)
  if(ramps.length&&ramps[0].s>240){
    const start=60,span=ramps[0].s-start-26
    if(span>80)ridges.unshift({start,end:start+span,span,invSpan:PI/span,peak:Math.min([4.6,10.5,16,18,20,22,24,26,28][id]*.7,span*.022)})
  }
  function height(s){
    for(let i=0;i<ridges.length;i++){
      const h=ridges[i]
      if(s<=h.start)return 0
      if(s<h.end){
        const v=sin((s-h.start)*h.invSpan)
        return h.peak*v*v
      }
    }
    return 0
  }
  function grade(s){return (height(s+1)-height(s-1))*.5}
  const hazards=[]
  const count=[6,11,16,18,21,24,27,30,33][id]
  for(let i=0;i<count;i++){
    const s=Math.round(210+(length-290)*i/count)
    if(ramps.some(r=>s>r.s-36&&s<r.s+(r.rise>=.9?rampRunout(r)-3:155)))continue
    const rawSlider=(id===2&&i%3===1)||(id===3&&(i%3===1||i%5===0))||(id===4&&i%2===1)||(id===5&&(i%2===1||i%4===0))||(id>=6&&(i%2===1||i%3===0))
    const slider=rawSlider&&(id<3||max(abs(curveAt(s-20)),abs(curveAt(s)),abs(curveAt(s+20)))<=.011)
    const type=slider?'slider':rawSlider?'rock':i%2?'barrier':'rock'
    // Close the outside line beyond the last crest on Tranquility.
    const lane=id===0&&planetId==='moon'&&i===5?-7.6:(i%2?-1:1)*(i%3===0?1.7:baseWidth*(id<3?.49:.48))
    hazards.push({s,type,lane,r:type==='rock'?1.92:2.3})
  }
  const boostPads=placeBoostPads({length,width,id,pIdx,gravity:getPlanet(planetId).gravity,ramps,hazards})
  ramps._sorted=true
  hazards._sorted=true
  boostPads._sorted=true
  return {id,length,width,at,atInto,yawAt,pts,height,grade,curveAt,ramps,hazards,boostPads,gates:[12,16,20,22,24,26,28,30,32][id],
    name:['Tranquility Run','Copernicus Ridge','Tycho Rift','Kepler Caldera','Mare Crisium','Shackleton Abyss','Aristarchus Spine','Orientale Trench','Aitken Singularity'][id],
    difficulty:['Rookie','Sport','Expert','Master','Pro','Legend','Apex','Titan','Mythic'][id]}
}
const planetCircuitCache=new Map()
export function getCircuits(planetId='moon'){
  const key=planetId||'moon'
  if(!planetCircuitCache.has(key))planetCircuitCache.set(key,[0,1,2,3,4,5,6,7,8].map(id=>circuit(id,key)))
  return planetCircuitCache.get(key)
}
export const circuits=getCircuits('moon')
export function rampRise(r,g=gravity){
  const scale=clamp(Math.pow(g/gravity,.56),1,2.75)
  return min(r.rise*scale,r.len*.17,4.6)
}
export function roadSpeed(d){return sqrt(d.v*d.v+d.side*d.side)}
export function gearLabel(d){return (d.air?d.wheelSpeed:d.v)<-.3?'R':'D'+d.gear}
export function newRace(track,model=0,assist=true,mode='race',planetId='moon'){
  const solo=mode==='trial'
  const planet=typeof planetId==='object'&&planetId?planetId:getPlanet(planetId)
  const boostPads=(track.boostPads||[]).map(p=>({...p,cooldown:0}))
  if(track.boostPads?._sorted)boostPads._sorted=true
  const rampScale=clamp(Math.pow(planet.gravity/gravity,.56),1,2.75)
  const race={track,assist,mode,planet,gravity:planet.gravity,rampScale,surface:surfaceProfile(planet,track.id),time:-3,place:solo?1:6,bestAir:0,bestDrift:0,rotations:0,hits:0,boosts:0,topSpeed:0,notice:'',until:0,boostPads}
  const grid=solo?[model]:[model,1,2,0,3,4]
  race.drivers=grid.map((m,i)=>{
    const s=[0,6,10,14,18,22][i],lane=[0,-5.2,5.2,-1.8,2.4,-5.0][i]
    return {i,s,lane,...track.at(s,lane),v:0,side:0,vy:0,y:0,air:0,pitch:0,roll:0,
      spin:0,rotation:0,steer:0,deck:0,grade:0,roadSteer:0,missed:0,model:cars[m],gate:0,finish:0,...chassis(),...driftState(),bounce:0,travel:0,stuck:0,progressAt:s}
  })
  return race
}
export function recover(race,d=race.drivers[0]){
  let s=Math.max(0,d.s-6)
  const onRamp=pos=>race.track.ramps.some(r=>pos>=r.s-3&&pos<=r.s+r.len+3)
  while(s>0&&(onRamp(s)||race.track.hazards.some(h=>abs(h.s-s)<6)||race.drivers.some(o=>o!==d&&abs(o.s-s)<5&&abs(o.lane)<2.6)))s=max(0,s-6)
  const hazard=race.track.hazards.find(h=>h.s>=s&&h.s<s+30)
  const lane=hazard?(hazardLane(hazard,race.time+1.4)>0?-1:1)*(race.track.width-3.5):0
  Object.assign(d,race.track.at(s,lane),{s,v:0,side:0,vy:0,y:0,air:0,lane,pitch:0,roll:0,spin:0,rotation:0,steer:0,yawKick:0,impact:0,stuck:0,progressAt:s,crossing:null,scrape:0,...driftState(),rearTravel:d.travel,missed:0,deck:race.track.height(s),grade:race.track.grade(s),roadSteer:0,heave:0,heaveVel:0,pitchVel:0,rollVel:0,longG:0,latG:0,wheelComp:[0,0,0,0],wheelCompVel:[0,0,0,0],wheelLoad:[1,1,1,1],normalLoad:1,wheelSteer:[0,0,0,0],wheelRpm:[0,0,0,0],wheelSlipRatio:[0,0,0,0],wheelSlip:0,brakeTemp:0,boosting:false,boostFlame:0,boostEmptyLock:false,rampClimb:null})
}
function notice(race,msg,duration=1.5){race.notice=msg;race.until=race.time+duration}
function impact(race,d,scale){
  d.v*=scale; d.impact=1; d.damage=min(1,d.damage+.04)
  if(!d.i){race.hits++;notice(race,'IMPACT  /  SPEED LOST',1)}
}
// A low-grip rival needs several seconds to change lanes. Commit to a
// crossing window while the moving barrier is farthest from the chosen side.
function planCrossing(d,h,time,dist,speed,laneLimit=5){
  speed=max(2,speed)
  const side=d.lane<0?-1:1,period=2*PI/1.35
  const estimate=time+dist/clamp(speed,10,17)
  let best=Infinity,pass
  for(const direction of [side,-side]){
    const phase=(-direction*PI/2-h.s)/1.35
    const soonest=time+dist/(speed+min(3,dist*.05))
    const arrival=phase+period*Math.ceil((max(soonest,estimate-.65)-phase)/period)
    const cost=abs(arrival-estimate)+(direction===side?0:1.1)
    if(cost<best){
      best=cost
      pass={h,arrival,lane:direction*laneLimit}
    }
  }
  return pass
}
function move(race,d,input){
  const {track:t,time}=race, {model:m,i}=d,dt=step,g=race.gravity??gravity
  if(d.missed){
    d.missed=max(0,d.missed-dt)
    d.impact=max(0,d.impact-dt*3);d.bounce*=EXP_DT_7
    d.rpm+=(925-d.rpm)*dt*7;d.throttle=0
    stepBoost(race,d,input,dt)
    if(!d.missed)recover(race,d)
    return
  }
  const ai=i>0, assisted=ai||race.assist, speed=abs(d.v),dir=Math.sign(d.v)||1
  const maxSpeed=m.speed*(1-.105*d.damage-.065*d.zones.rear-.205*clamp((d.damage-.85)/.15,0,1))
  if(!ai)stepBoost(race,d,input,dt)
  let gas=input.gas, brake=input.brake, steer=input.steer, reverse=input.reverse
  const ahead=t.atInto(d.s+clamp(speed*.72,8,31)*dir,0,aheadPose)
  const here=t.atInto(d.s,0,herePose)
  const bend=t.curveAt(d.s+speed*.35)
  let center=d.lane
  if(ai){
    let ideal=([0,-5.4,5.4,-1.8,2.4,-6.0][i]??0)+sin(d.s*.023+i)*1.2
    const ds=race.drivers
    for(let oi=0;oi<ds.length;oi++){
      const other=ds[oi]
      if(other===d||other.finish||other.missed||other.s<=d.s||other.s>d.s+30)continue
      if(abs(other.lane-ideal)<3.2&&other.v<d.v+2){
        const shift=other.lane>0?other.lane-5.2:other.lane+5.2
        ideal=clamp(shift,-(t.width-2.6),t.width-2.6)
      }
    }
    const b0=abs(t.curveAt(d.s))
    const b1=abs(t.curveAt(d.s+18))
    const b2=abs(t.curveAt(d.s+36))
    const b3=abs(t.curveAt(d.s+54))
    const maxBend=max(b0,b1,b2,b3)
    const grip=race.assist?m.grip:g*1.28
    const paceBonus=[0,4.7,3.4,2.2,1.1,0][i]??0
    const paceLimit=(34+min(20,3*t.id)+paceBonus)*(1+.045*sin(time*.6+i))
    let safetyLimit=sqrt(grip*(race.assist?1.24:.91)/max(.0001,maxBend))
    let nearHazard=false
    const hazards=t.hazards, hazLen=hazards.length, hazSorted=hazards._sorted===true
    let hStart=0
    if(hazSorted){
      const minS=d.s-6
      let hi=d._hazIdx|0
      if(hi>hazLen)hi=hazLen
      while(hi>0&&hazards[hi-1].s>=minS)hi--
      while(hi<hazLen&&hazards[hi].s<minS)hi++
      d._hazIdx=hi
      hStart=hi
    }
    const hMaxS=d.s+74
    for(let hi=hStart;hi<hazLen;hi++){
      const h=hazards[hi]
      if(hazSorted&&h.s>hMaxS)break
      const dist=h.s-d.s
      if(dist<-6||dist>74)continue
      nearHazard=true
      if(race.assist){
        const loc=hazardLane(h,time+dist/max(speed,8))
        if(abs(loc-ideal)<4.6)ideal=loc>0?-4.5:4.5
      }else if(h.type==='slider'){
        if(d.crossing?.h!==h)d.crossing=planCrossing(d,h,time,dist,speed,min(5,t.width-2.9))
        ideal=d.crossing.lane
        const left=d.crossing.arrival-time
        if(left>.2&&dist>2)safetyLimit=min(safetyLimit,clamp(dist/left,6,18))
      }else{
        // Pass outside if already clear on the wider outer shoulder; otherwise
        // hold a line past the inside edge rather than sweeping back across.
        const outsideOk=abs(h.lane)+h.r+4.0<t.width
        if(outsideOk&&Math.sign(d.lane)===Math.sign(h.lane)&&abs(d.lane)>abs(h.lane)+1.2){
          const outSide=h.lane>0?1:-1
          ideal=outSide*min(t.width-2.0,max(abs(h.lane)+h.r+2.2,abs(ideal)))
        }else{
          const side=h.lane>0?-1:1
          ideal=side*max(5.6-abs(h.lane),side*ideal)
        }
      }
    }
    if(race.assist&&!nearHazard&&(d.boostRecharging||d.boost<0.65)&&race.boostPads?.length){
      const pads=race.boostPads, padLen=pads.length, padsSorted=pads._sorted===true
      let pStart=0
      if(padsSorted){
        const minS=d.s+6
        let pi=d._padIdx|0
        if(pi>padLen)pi=padLen
        while(pi>0&&pads[pi-1].s>=minS)pi--
        while(pi<padLen&&pads[pi].s<minS)pi++
        d._padIdx=pi
        pStart=pi
      }
      let bestPad=null,bestDist=55
      for(let pi=pStart;pi<padLen;pi++){
        const pad=pads[pi]
        const dist=pad.s-d.s
        if(padsSorted&&dist>=bestDist)break
        if(pad.cooldown>0)continue
        if(dist>=6&&dist<bestDist&&abs(pad.lane-ideal)<4.8){bestDist=dist;bestPad=pad}
      }
      if(bestPad)ideal=bestPad.lane
    }
    if(t.id>=3)ideal=clamp(ideal,-(t.width-2.6),t.width-2.6)
    center-=ideal
    const laneErr=center
    // A high power-to-grip ratio leaves less margin for steering under
    // acceleration. Lead the line by a fraction of a second of lateral travel.
    const tractionLimited=!race.assist||m.power/m.grip>.7
    if(tractionLimited){
      const yaw=d.yaw-here.yaw
      center+=(race.assist?.25:.55)*(sin(yaw)*d.v+cos(yaw)*d.side)
      if(!race.assist)safetyLimit=min(safetyLimit,clamp(18*sqrt(g/1.62),18,42))
    }
    aiBoostCtx.here=here
    aiBoostCtx.laneErr=laneErr
    aiBoostCtx.grip=grip
    aiBoostCtx.paceLimit=paceLimit
    aiBoostCtx.safetyLimit=safetyLimit
    aiBoostCtx.maxSpeed=maxSpeed
    aiBoostCtx.b0=b0
    aiBoostCtx.b1=b1
    aiBoostCtx.b2=b2
    aiBoostCtx.b3=b3
    aiBoostInput.aiBoost=shouldAiBoost(race,d,aiBoostCtx)
    stepBoost(race,d,aiBoostInput,dt)
    const limit=min(paceLimit,safetyLimit)
    gas=d.boosting?1:(speed<limit?1:0)
    brake=!d.boosting&&speed>safetyLimit+1
    steer=0;reverse=false
    // Unload the drivetrain to leave the tire friction budget for lateral
    // grip when the car starts sliding on a low-gravity corner.
    if(!d.boosting&&tractionLimited&&abs(d.side)>(race.assist?1.2:1)&&speed>4){gas=0;brake=false}
  }
  if(ai)d.steer+=(steer-d.steer)*dt*8
  else updatePlayerSteer(d,steer,dt)
  updateBrake(d,input,dt)
  d.throttle=gas||reverse?1:0
  d.braking=!!(brake||(reverse&&d.v>.4))
  d.scrape*=EXP_DT_11
  d.landing*=EXP_DT_12
  const suspension=(d.zones.left+d.zones.right)*.5
  const power=m.power*(1-.18*d.damage-.15*d.zones.front)
  d.impact=max(0,d.impact-dt*3)
  d.bounce*=EXP_DT_7
  if(d.braking&&!d.air&&speed>3){
    d.brakeTemp=min(1,d.brakeTemp+dt*(.28+speed*.014))
  }else{
    d.brakeTemp*=d.air?EXP_DT_0_16:EXP_DT_0_32
  }
  const gradeCurv=(t.grade(d.s+2)-t.grade(d.s-2))*.25
  const gEff=race.assist?max(g,m.grip/1.28):g
  const targetLoad=d.air?0:clamp(1+(d.v*d.v*gradeCurv)/max(g,gEff),.38,1.62)
  d.normalLoad+=d.air?-d.normalLoad*ONE_MINUS_EXP_DT_14:(targetLoad-d.normalLoad)*ONE_MINUS_EXP_DT_16
  let sy=sin(d.yaw),cy=cos(d.yaw)
  let vx=sy*d.v+cy*d.side
  let vz=-cy*d.v+sy*d.side
  if(!d.air){
    // Body-frame tire forces. Load-sensitive lunar traction + engine torque curve.
    const loadGrip=.7+.3*Math.pow(max(.1,d.normalLoad),.85)
    const grip=(race.assist?m.grip:g*1.28)*(1-.15*suspension)*loadGrip
    const effectiveMax=d.boosting?maxSpeed*1.32:maxSpeed
    const deltaPeak=(d.rpm-m.peakRpm)/3800
    const torqueBand=clamp(1.08-.24*deltaPeak*deltaPeak,.82,1.08)*(d.shift>.06?.38:1)
    const requestedDrive=gas?power*torqueBand*clamp((effectiveMax-d.v)/11,0,1):0
    const drive=brake||(reverse&&d.v>.4)||(gas&&d.v<-.4)?-dir*min(speed/dt,grip*.93)
      :gas?requestedDrive:reverse?-m.power*.65*clamp((10+d.v)/3,0,1):-dir*min(speed/dt,.48)
    const hill=g*t.grade(d.s)*cos(d.yaw-here.yaw)
    const thrust=clamp((speed>effectiveMax&&d.v>0?min(drive,-1.8):drive)-hill,-grip*.86,grip*.86)
    const slipDemand=gas&&d.v>=0?max(0,requestedDrive-grip*.86):brake&&speed>3?grip*.32:0
    d.wheelSlip=clamp(slipDemand/max(1,grip),0,1)
    let yawRate,wheelAngle,latBudget,sideDamp=1.8
    if(ai){
      const correction=clamp(-center*.045,-.46,.46)
      const lock=.16+.37/(1+speed*.07)
      const target=here.yaw+angle(ahead.yaw-here.yaw)*.48+dir*(d.steer*lock+correction)
      yawRate=angle(target-d.yaw)*3.8+bend*d.v*.7
      const maxTurn=min(speed*.19,grip*1.24/max(1,speed))
      yawRate=clamp(yawRate,-maxTurn,maxTurn)
      wheelAngle=Math.atan2(yawRate*2.85,max(1,speed))
      latBudget=sqrt(max(0,grip*grip-thrust*thrust))
    }else{
      const guidance=[1,.68,.45,.38,.32,.28,.25,.22,.19][t.id]
      turnParams.speed=speed;turnParams.dir=dir;turnParams.grip=grip;turnParams.thrust=thrust
      turnParams.bend=bend;turnParams.steer=d.steer;turnParams.guidance=guidance;turnParams.assist=race.assist
      turnParams.hereYaw=here.yaw;turnParams.aheadYaw=ahead.yaw;turnParams.dYaw=d.yaw
      turnParams.center=center;turnParams.handbrake=d.handbrake;turnParams.side=d.side
      const turn=computePlayerCornering(turnParams,turnOut)
      yawRate=turn.yawRate;wheelAngle=turn.wheelAngle;latBudget=turn.latBudget;sideDamp=turn.sideDamp
    }
    d.roadSteer+=(wheelAngle-d.roadSteer)*ONE_MINUS_EXP_DT_14
    const slipAngle=atan2(-d.side,max(2.5,speed))
    const pacejka=sin(1.42*atan2(6.2*slipAngle,1))
    const frontBias=clamp(.5-thrust/max(1,grip)*.14,.35,.65)
    let corner=clamp(pacejka*latBudget*(.85+.25*frontBias)+yawRate*d.v*.85-d.side*sideDamp,-latBudget,latBudget)
    let longitudinal=thrust
    if(d.handbrake){
      const slide=rotateSlide(d,vx,vz,grip,thrust,yawRate,dt,assisted,slideOut)
      vx=slide.vx;vz=slide.vz;corner=slide.lateral;longitudinal=slide.drive
      sy=sin(d.yaw);cy=cos(d.yaw)
    }else{
      vx+=(sy*thrust+cy*corner)*dt
      vz+=(-cy*thrust+sy*corner)*dt
      d.yaw+=(yawRate+d.yawKick)*dt
      sy=sin(d.yaw);cy=cos(d.yaw)
    }
    const jetThrust=d.boosting?13.5*clamp((effectiveMax+2-d.v)/4,0,1):0
    if(jetThrust){
      vx+=sy*jetThrust*dt
      vz-=cy*jetThrust*dt
      longitudinal+=jetThrust*.65
    }
    d.yawKick*=EXP_DT_4_7
    const microBump=(sin(d.travel*1.85)*.008+sin(d.travel*4.3)*.004)*clamp(speed/28,0,1)
    const restHeave=-(d.normalLoad-1)*.045+microBump
    d.heaveVel+=((restHeave-d.heave)*m.springK-d.heaveVel*m.damperC)*dt
    d.heave=clamp(d.heave+d.heaveVel*dt,-m.travelMax,m.travelMax*.6)
    d.bounce=max(d.bounce,clamp(-d.heave,0,.22))
    const compliance=clamp((26/m.springK)*(m.height/1.51),.55,1.85)
    const longAccel=longitudinal+(d.shift>.06&&gas?-1.4:0)
    d.longG=longAccel/9.81
    d.latG=corner/9.81
    const pitchGain=longAccel<0?.0105:.0085
    const targetPitch=clamp(longAccel*pitchGain*compliance,-.15,.14)
    d.pitchVel+=((targetPitch-d.pitch)*(m.springK*1.05)-d.pitchVel*(m.damperC*1.15))*dt
    d.pitch=clamp(d.pitch+d.pitchVel*dt,-.32,.32)
    // Outward roll: positive corner force (turning right) leans roof toward -X (positive rotation.z).
    const targetRoll=clamp(corner*.0105*compliance,-.18,.18)
    d.rollVel+=((targetRoll-d.roll)*(m.springK*.95)-d.rollVel*(m.damperC*1.05))*dt
    d.roll=clamp(d.roll+d.rollVel*dt,-.35,.35)
    const longTransfer=clamp(longAccel/max(1,grip)*.35,-.42,.42)
    const latTransfer=clamp(corner/max(1,grip)*.38,-.45,.45)
    d.wheelLoad[0]=clamp(d.normalLoad*(1-longTransfer+latTransfer),.15,1.9)
    d.wheelLoad[1]=clamp(d.normalLoad*(1-longTransfer-latTransfer),.15,1.9)
    d.wheelLoad[2]=clamp(d.normalLoad*(1+longTransfer+latTransfer),.15,1.9)
    d.wheelLoad[3]=clamp(d.normalLoad*(1+longTransfer-latTransfer),.15,1.9)
    // Ackermann front steering geometry.
    const steerCenter=d.roadSteer-d.slip*d.handbrake*1.28
    if(abs(steerCenter)>.002){
      const absDelta=min(.62,abs(steerCenter)),sgn=steerCenter>0?1:-1
      const turnR=2.94/Math.tan(absDelta)
      const inner=Math.atan(2.94/max(1.2,turnR-1.032))
      const outer=Math.atan(2.94/(turnR+1.032))
      if(sgn>0){d.wheelSteer[0]=outer;d.wheelSteer[1]=inner}
      else{d.wheelSteer[0]=-inner;d.wheelSteer[1]=-outer}
    }else{
      d.wheelSteer[0]=steerCenter;d.wheelSteer[1]=steerCenter
    }
    d.wheelSteer[2]=0;d.wheelSteer[3]=0
    const surf=race.surface||surfaceProfile(race.planet,t.id)
    const distStep=sqrt(vx*vx+vz*vz)*dt
    const vergeStart=t.width*.68,vergeFull=t.width*.90
    const vergeDen=max(1,vergeFull-vergeStart)
    const sprayBoost=1+(d.wheelSlip||0)*1.2+d.handbrake*.9
    const wetRate=surf.wet*(.35+.65*clamp(speed/28,0,1))
    let offSum=0
    for(let w=0;w<4;w++){
      const fz=w<2?-1:1,sx=w%2===0?-1:1
      const wBump=(sin((d.travel+sx*1.15)*1.85+fz*.9)*.008+sin((d.travel-sx*.7)*4.3+fz*1.4)*.004)*clamp(speed/28,0,1)
      const pitchGeo=fz*1.47*d.pitch*.14
      const rollGeo=-sx*1.032*d.roll*.28
      const targetComp=clamp(-d.heave+(d.wheelLoad[w]-1)*.065+pitchGeo+rollGeo+wBump,-m.travelMax*.75,m.travelMax)
      d.wheelCompVel[w]+=((targetComp-d.wheelComp[w])*(m.springK*1.85)-d.wheelCompVel[w]*(m.damperC*1.65))*dt
      d.wheelComp[w]=clamp(d.wheelComp[w]+d.wheelCompVel[w]*dt,-m.travelMax*.75,m.travelMax)

      const vGroundW=d.v-sx*1.032*yawRate
      const loadW=max(.25,d.wheelLoad[w])
      let vWheelW=vGroundW,longSlipW=0
      if(w>=2&&d.handbrake>.05){
        vWheelW=vGroundW*(1-.88*d.handbrake)
        longSlipW=clamp(d.handbrake*.92+(abs(vGroundW)>2?abs(vWheelW-vGroundW)/max(3,abs(vGroundW)):0)*.5,0,1.2)
      }else if(d.braking&&speed>2.5){
        const lockRatio=clamp((.35+speed*.008)/loadW,0,.85)*(brake?1:.7)
        vWheelW=vGroundW*(1-lockRatio*.65)
        longSlipW=clamp(lockRatio*(w<2?.75:.55),0,1.1)
      }else if(gas&&d.v>=-.2){
        const driveBias=w>=2?1.15:.85
        const spinW=clamp((slipDemand*driveBias)/max(.6,grip*loadW),0,1.2)
        vWheelW=vGroundW+spinW*(w>=2?4.8:3.6)
        longSlipW=spinW
      }
      const vLatW=d.side-fz*1.47*yawRate
      const latSlipW=clamp(abs(vLatW)/max(3.2,grip*.42*loadW),0,1.3)
      d.wheelSlipRatio[w]=clamp(sqrt(longSlipW*longSlipW+latSlipW*latSlipW),0,1.5)
      const omegaW=vWheelW/WHEEL_RADIUS
      d.wheelRpm[w]=omegaW*RAD_S_TO_RPM
      d.wheelAngle[w]+=omegaW*dt

      const offW=clamp((abs(d.lane+sx*1.032)-vergeStart)/vergeDen,0,1)
      offSum+=offW
      if(!d.finish&&!d.missed&&distStep>0){
        const wearDelta=(offW*surf.offroadRate*sprayBoost/120+wetRate/220+surf.roadDust/620)*distStep
        d.wheelWear[w]=clamp(d.wheelWear[w]+wearDelta*(1-d.wheelWear[w]*.85),0,1)
      }
    }
    if(!d.finish&&!d.missed&&distStep>0){
      const offFactor=max(clamp((abs(d.lane)-vergeStart)/vergeDen,0,1),offSum*.25)
      if(offFactor>.01)d.offroadDist+=distStep*offFactor*surf.offroadRate*sprayBoost
      if(surf.wet>.01)d.wetDist+=distStep*surf.wet*(.45+.55*clamp(speed/28,0,1))*(1+.6*offFactor)
      if(surf.roadDust>.01)d.roadDustDist+=distStep*surf.roadDust*(.4+.6*sprayBoost)
      d.dirtLevel=clamp(1-Math.exp(-(d.offroadDist/130+d.wetDist/220+d.roadDustDist/600)),0,1)
    }
  }else {
    // Reaction wheels rotate the chassis without changing its ballistic path.
    d.wheelSlip=0
    d.longG=0;d.latG=0
    d.heave+=(-d.heave)*ONE_MINUS_EXP_DT_5
    d.heaveVel*=EXP_DT_6;d.pitchVel=0;d.rollVel=0
    const airDroop=-min(.12,m.travelMax*.55)
    for(let w=0;w<4;w++){
      d.wheelLoad[w]=0
      d.wheelCompVel[w]*=EXP_DT_6
      d.wheelComp[w]+=(airDroop-d.wheelComp[w])*ONE_MINUS_EXP_DT_9
      d.wheelSlipRatio[w]=0
      d.wheelRpm[w]*=EXP_DT_0_32
      d.wheelAngle[w]+=d.wheelRpm[w]*RPM_TO_RAD_S*dt
    }
    d.spin+=(steer*3.35-d.spin)*dt*4.8
    d.rotation+=d.spin*dt
    d.yaw+=(d.spin+d.yawKick)*dt
    sy=sin(d.yaw);cy=cos(d.yaw)
    d.pitch+=((gas-reverse)*.22-d.pitch)*dt*1.7
    d.roll+=(-steer*.25-d.roll)*dt*2
    if(d.boosting){
      vx+=sy*10.5*dt
      vz-=cy*10.5*dt
    }
  }
  d.v=sy*vx-cy*vz
  d.side=cy*vx+sy*vz
  d.x+=vx*dt;d.z+=vz*dt
  // Wheels free-spin at takeoff speed during a stunt. Body-frame velocity
  // reverses during a 360 even though the axle and gearbox do not.
  if(!d.air){
    d.wheelSpeed=d.v+d.wheelSlip*(gas?3.8:-2.2)
    d.rearSpeed=d.v*(1-.84*d.handbrake)+d.wheelSlip*(gas?4.4:0)
  }
  d.travel+=d.wheelSpeed*dt
  d.rearTravel+=d.rearSpeed*dt
  const prev=d.s
  const point=project(t,d)
  const lastDeck=t.height(prev)
  d.deck=t.height(d.s)
  d.grade=t.grade(d.s)
  const rampRes=resolveRamps(race,d,prev,dt,g,vx,vz,null,rampOut)
  const floor=rampRes.floor
  vx=rampRes.vx;vz=rampRes.vz
  if(d.air||d.y>floor+.03){
    d.y+=d.vy*dt-.5*g*dt*dt+lastDeck-d.deck;d.vy-=g*dt;d.air+=dt
    if(d.y<=floor){
      if(abs(d.lane)>t.width+.8){
        // An overshoot finishes its entire arc. Hold the landing location
        // during recovery instead of instantly pulling it through the rail.
        d.y=0;d.air=0;d.vy=0;d.v=0;d.side=0;d.landing=1;d.bounce=.16;d.missed=1.25
        d.handbrake=0;d.drifting=false;d.impact=1
        d.damage=min(1,d.damage+.055)
        if(!i){race.hits++;notice(race,'MISSED LANDING  /  RECOVERING',1.25)}
        return
      }
      if(!i&&d.air>.5){
        race.bestAir=max(race.bestAir,d.air)
        const rotations=Math.floor((abs(d.rotation)+.4)/(PI*2))
        const clean=abs(angle(d.yaw-point.yaw))<.57&&abs(d.lane)<t.width-1
        if(clean&&rotations){
          race.rotations+=rotations
          notice(race,(rotations*360)+'° SPIN  /  CLEAN LANDING',2.2)
        }else {
          const bearing=atan2(vx,-vz)
          const offAngle=angle(bearing-d.yaw)
          if(abs(offAngle)>.35){
            d.yawKick=clamp(d.yawKick+clamp(offAngle*1.35,-1.5,1.5),-2.4,2.4)
          }
          if(abs(offAngle)>.72&&abs(d.rotation)>.65){
            d.v*=.86;d.side*=.82
            d.impact=max(d.impact,.55);d.damage=min(1,d.damage+.025)
            race.hits++;notice(race,'ROUGH LANDING',1.1)
          }else{
            notice(race,'TOUCHDOWN  /  '+d.air.toFixed(2)+' S')
          }
        }
      }
      d.yawKick=clamp(d.yawKick+d.spin*.25,-2.4,2.4)
      const landImp=max(0,-d.vy)
      d.landing=min(1,-d.vy/4);d.y=floor;d.air=0;d.spin=0;d.rotation=0;d.bounce=min(.16,-d.vy*.025);d.heaveVel-=landImp*.36;for(let w=0;w<4;w++)d.wheelCompVel[w]+=landImp*.42;d.pitchVel-=d.landing*.18;d.rollVel+=clamp(d.side*.06,-.22,.22)*d.landing;d.vy=0
    }
  }else d.y=floor
  if(!d.air&&(d.s< -10||abs(d.lane)>60))recover(race,d)
  // A car wedged between rock and rail can show wheel speed even though
  // contact resolution cancels every step. Measure actual progress instead.
  if(!gas||brake||reverse||d.air||d.s>d.progressAt+.85){
    d.stuck=0;d.progressAt=d.s
  }else if((assisted||speed<3)&&race.time>0){
    d.stuck+=dt
    if(d.stuck>(ai?1.45:2.6))recover(race,d)
  }
  d.shift=max(0,d.shift-dt)
  if(!d.air&&!d.shift){
    const g=d.gear
    if(g<5&&speed>m.speed*GEAR_RATIOS[g-1]*.945)d.gear++
    if(g>1&&speed<m.speed*GEAR_RATIOS[g-2]*.76)d.gear--
    if(g!==d.gear)d.shift=.16
  }
  const target=d.air?(gas?7350:1950):max(910+d.throttle*(600+2750*d.handbrake+1450*d.wheelSlip),speed*7500/(m.speed*GEAR_RATIOS[d.gear-1]))
  d.rpm+=(min(7580,target)-d.rpm)*ONE_MINUS_EXP_DT_13
}
function coastFinished(race,d,dt){
  if(!(d.i>0&&d.finish>0&&race.time-d.finish<4.5))return
  d.v=max(0,d.v*EXP_DT_1_1)
  d.s+=d.v*dt
  const p=race.track.atInto(d.s,d.lane,coastPose)
  d.x=p.x;d.z=p.z;d.yaw=p.yaw
  d.deck=race.track.height(d.s)
  d.grade=race.track.grade(d.s)
  d.travel+=d.v*dt
  d.rearTravel+=d.v*dt
  d.boosting=false
  d.boostFlame*=EXP_DT_10
  d.rpm+=(950-d.rpm)*dt*5
}
export function tick(race,input){
  race.time+=step
  if(race.time<0){
    const p=race.drivers[0]
    if(p){
      p.throttle=input?.gas?1:0
      p.wheelSlip=0
      const revTarget=input?.gas?5600+700*sin(race.time*28):950
      p.rpm+=(revTarget-p.rpm)*ONE_MINUS_EXP_DT_12
    }
    return
  }
  const ds=race.drivers
  for(let i=0;i<ds.length;i++){
    const d=ds[i]
    if(d.finish){if(d.i)coastFinished(race,d,step);continue}
    move(race,d,input)
  }
  for(let i=0;i<ds.length;i++)prevS[i]=ds[i].s
  solveContacts(race)
  collectBoostPads(race,step)
  const t=race.track
  for(let i=0;i<ds.length;i++){
    const d=ds[i]
    if(!d.finish&&!d.missed){
      if(d.s!==prevS[i]){d.deck=t.height(d.s);d.grade=t.grade(d.s)}
      measureDrift(race,d,step)
      d.gate=max(d.gate,Math.floor(d.s*t.gates/t.length))
      if(d.s>=t.length-15){d.finish=race.time;d.gate=t.gates}
    }
  }
  race.topSpeed=max(race.topSpeed,roadSpeed(ds[0]))
  const p0s=ds[0].s
  let aheadCount=0
  for(let i=1;i<ds.length;i++){
    if(ds[i].finish||ds[i].s>p0s)aheadCount++
  }
  race.place=1+aheadCount
}
