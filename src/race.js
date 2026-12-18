import { CatmullRomCurve3, Vector3, MathUtils } from 'three'

import { chassis, hazardLane, project, solveContacts } from './contact.js'
import {driftState,updateBrake,rotateSlide,measureDrift} from './drift.js'
import {getPlanet} from './planets.js'
import {routeFor,planetIndex} from './trackLayouts.js'
import {boostDuration,boostPadRespawn,boostRecharge,collectBoostPads,shouldAiBoost,stepBoost} from './boost.js'
import {resolveRamps} from './ramps.js'
export {hazardLane,boostDuration,boostPadRespawn,boostRecharge}

export const gravity = 1.62
export const clamp = MathUtils.clamp
const { sin, cos, atan2, abs, min, max, sqrt, PI } = Math
const angle = a => atan2(sin(a),cos(a))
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
  function at(s,lane=0){
    const n=wrap(s),i=Math.floor(n),u=n-i,a=pts[i],b=pts[i+1]
    const yaw=a.yaw+angle(b.yaw-a.yaw)*u
    return {x:a.x+(b.x-a.x)*u+cos(yaw)*lane,z:a.z+(b.z-a.z)*u+sin(yaw)*lane,yaw}
  }
  const curveAt=s=>angle(at(s+5).yaw-at(s-5).yaw)/10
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
        const dist=50*cos(Math.atan(slope))*fl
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
    return {start,span,peak}
  }).filter(h=>h.span>60)
  if(ramps.length&&ramps[0].s>240){
    const start=60,span=ramps[0].s-start-26
    if(span>80)ridges.unshift({start,span,peak:Math.min([4.6,10.5,16,18,20,22,24,26,28][id]*.7,span*.022)})
  }
  function height(s){
    for(const h of ridges)if(s>h.start&&s<h.start+h.span)
      return h.peak*sin(PI*(s-h.start)/h.span)**2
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
  const boostPads=[]
  const padCount=max(8,Math.round((length-200)/145))
  const laneFracs=[-0.52,0,0.52,-0.28,0.28]
  for(let i=0;i<padCount;i++){
    let s=Math.round(130+(length-220)*i/max(1,padCount-1))
    const hitRamp=ramps.find(r=>s>r.s-20&&s<r.s+r.len+26)
    if(hitRamp)s=Math.round(hitRamp.s+hitRamp.len+28)
    if(s<110||s>length-80)continue
    if(ramps.some(r=>s>r.s-18&&s<r.s+r.len+22))continue
    if(boostPads.some(p=>abs(p.s-s)<70))continue
    let lane=laneFracs[(i+id+pIdx)%laneFracs.length]*(width-3.2)
    const nearHazards=hazards.filter(h=>abs(h.s-s)<18)
    const nearSlider=nearHazards.find(h=>h.type==='slider')
    if(nearSlider){
      const nudged=Math.round(nearSlider.s+22)
      if(nudged<=length-80&&!ramps.some(r=>nudged>r.s-18&&nudged<r.s+r.len+22)&&!boostPads.some(p=>abs(p.s-nudged)<70)){
        s=nudged
      }else{
        lane=(i%2?1:-1)*min(width-2.6,max(7.9,width-2.8))
      }
    }
    for(const h of hazards){
      if(abs(h.s-s)>=18||h.type==='slider')continue
      if(abs(h.lane-lane)<h.r+3.0){
        lane=(h.lane>0?-1:1)*min(width-3.2,max(2.8,width*0.42))
      }
    }
    boostPads.push({id:boostPads.length,s,lane:Number(clamp(lane,-(width-2.8),width-2.8).toFixed(2)),r:2.3})
  }
  return {id,length,width,at,pts,height,grade,curveAt,ramps,hazards,boostPads,gates:[12,16,20,22,24,26,28,30,32][id],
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
export const step=1/120
export function rampRise(r,g=gravity){
  const scale=clamp(Math.pow(g/gravity,.56),1,2.75)
  return min(r.rise*scale,r.len*.17,4.6)
}
export function roadSpeed(d){return Math.hypot(d.v,d.side)}
export function gearLabel(d){return (d.air?d.wheelSpeed:d.v)<-.3?'R':'D'+d.gear}
export function newRace(track,model=0,assist=true,mode='race',planetId='moon'){
  const solo=mode==='trial'
  const planet=typeof planetId==='object'&&planetId?planetId:getPlanet(planetId)
  const race={track,assist,mode,planet,gravity:planet.gravity,time:-3,place:solo?1:6,bestAir:0,bestDrift:0,rotations:0,hits:0,boosts:0,topSpeed:0,notice:'',until:0,boostPads:(track.boostPads||[]).map(p=>({...p,cooldown:0}))}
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
  while(s>0&&(race.track.hazards.some(h=>abs(h.s-s)<6)||race.drivers.some(o=>o!==d&&abs(o.s-s)<5&&abs(o.lane)<2.6)))s=max(0,s-6)
  const hazard=race.track.hazards.find(h=>h.s>=s&&h.s<s+30)
  const lane=hazard?(hazardLane(hazard,race.time+1.4)>0?-1:1)*(race.track.width-3.5):0
  Object.assign(d,race.track.at(s,lane),{s,v:0,side:0,vy:0,y:0,air:0,lane,pitch:0,roll:0,spin:0,rotation:0,steer:0,yawKick:0,impact:0,stuck:0,progressAt:s,crossing:null,scrape:0,...driftState(),rearTravel:d.travel,missed:0,deck:race.track.height(s),grade:race.track.grade(s),roadSteer:0,heave:0,heaveVel:0,pitchVel:0,rollVel:0,wheelComp:[0,0,0,0],wheelLoad:[1,1,1,1],normalLoad:1,wheelSlip:0,brakeTemp:0,boosting:false,boostFlame:0,rampClimb:null})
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
    d.impact=max(0,d.impact-dt*3);d.bounce*=Math.exp(-dt*7)
    d.rpm+=(925-d.rpm)*dt*7;d.throttle=0
    stepBoost(race,d,input,dt)
    if(!d.missed)recover(race,d)
    return
  }
  const ai=i>0, assisted=ai||race.assist, speed=abs(d.v),dir=Math.sign(d.v)||1
  const maxSpeed=m.speed*(1-.105*d.damage-.065*d.zones.rear-.205*clamp((d.damage-.85)/.15,0,1))
  if(!ai)stepBoost(race,d,input,dt)
  let gas=input.gas, brake=input.brake, steer=input.steer, reverse=input.reverse
  const ahead=t.at(d.s+clamp(speed*.72,8,31)*dir)
  const here=t.at(d.s)
  const bend=t.curveAt(d.s+speed*.35)
  let center=d.lane
  if(ai){
    let ideal=([0,-5.4,5.4,-1.8,2.4,-6.0][i]??0)+sin(d.s*.023+i)*1.2
    for(const other of race.drivers){
      if(other===d||other.finish||other.missed||other.s<=d.s||other.s>d.s+30)continue
      if(abs(other.lane-ideal)<3.2&&other.v<d.v+2){
        const shift=other.lane>0?other.lane-5.2:other.lane+5.2
        ideal=clamp(shift,-(t.width-2.6),t.width-2.6)
      }
    }
    const maxBend=Math.max(...[0,18,36,54].map(k=>abs(t.curveAt(d.s+k))))
    const grip=race.assist?m.grip:g*1.28
    const paceBonus=[0,4.7,3.4,2.2,1.1,0][i]??0
    const paceLimit=(34+min(20,3*t.id)+paceBonus)*(1+.045*sin(time*.6+i))
    let safetyLimit=sqrt(grip*(race.assist?1.24:.91)/max(.0001,maxBend))
    let nearHazard=false
    for(const h of t.hazards){
      const dist=h.s-d.s
      if(dist < -6 || dist>74)continue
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
      let bestPad=null,bestDist=55
      for(const pad of race.boostPads){
        if(pad.cooldown>0)continue
        const dist=pad.s-d.s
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
    const aiBoost=shouldAiBoost(race,d,{here,laneErr,grip,paceLimit,safetyLimit,maxSpeed})
    stepBoost(race,d,{aiBoost},dt)
    const limit=min(paceLimit,safetyLimit)
    gas=d.boosting?1:(speed<limit?1:0)
    brake=!d.boosting&&speed>safetyLimit+1
    steer=0;reverse=false
    // Unload the drivetrain to leave the tire friction budget for lateral
    // grip when the car starts sliding on a low-gravity corner.
    if(!d.boosting&&tractionLimited&&abs(d.side)>(race.assist?1.2:1)&&speed>4){gas=0;brake=false}
  }
  d.steer+=(steer-d.steer)*dt*8
  updateBrake(d,input,dt)
  d.throttle=gas||reverse?1:0
  d.braking=!!(brake||(reverse&&d.v>.4))
  d.scrape*=Math.exp(-dt*11)
  d.landing*=Math.exp(-dt*12)
  const suspension=(d.zones.left+d.zones.right)*.5
  const power=m.power*(1-.18*d.damage-.15*d.zones.front)
  d.impact=max(0,d.impact-dt*3)
  d.bounce*=Math.exp(-dt*7)
  if(d.braking&&!d.air&&speed>3){
    d.brakeTemp=min(1,d.brakeTemp+dt*(.28+speed*.014))
  }else{
    d.brakeTemp*=Math.exp(-dt*(d.air?.16:.32))
  }
  const gradeCurv=(t.grade(d.s+2)-t.grade(d.s-2))*.25
  const gEff=race.assist?max(g,m.grip/1.28):g
  const targetLoad=d.air?0:clamp(1+(d.v*d.v*gradeCurv)/max(g,gEff),.38,1.62)
  d.normalLoad+=d.air?-d.normalLoad*(1-Math.exp(-dt*14)):(targetLoad-d.normalLoad)*(1-Math.exp(-dt*16))
  let vx=sin(d.yaw)*d.v+cos(d.yaw)*d.side
  let vz=-cos(d.yaw)*d.v+sin(d.yaw)*d.side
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
    let yawRate
    if(assisted){
      const correction=clamp(-center*(ai?.045:.012),-.46,.46)
      // Scale the response to short keyboard taps at race speed. Full lock
      // remains available at low speed and the handbrake has its own yaw model.
      const lock=.16+.37/(1+speed*.07)
      const target=here.yaw+angle(ahead.yaw-here.yaw)*.48+dir*(d.steer*lock+correction)
      // On harder courses retain more of the driver's line through a bend.
      const guidance=ai?1:[1,.68,.45,.38,.32,.28,.25,.22,.19][t.id]
      yawRate=angle(target-d.yaw)*3.8*guidance+bend*d.v*.7*guidance+d.steer*(1-guidance)*dir*.85
    }else yawRate=d.v*Math.tan(d.steer*(.52/(1+speed*.055)))/2.85
    const maxTurn=min(speed*.19,grip*1.24/max(1,speed))
    yawRate=clamp(yawRate,-maxTurn,maxTurn)
    const wheelAngle=ai?Math.atan2(yawRate*2.85,max(1,speed)):d.steer*(.45/(1+speed*.052))
    d.roadSteer+=(wheelAngle-d.roadSteer)*(1-Math.exp(-dt*14))
    const latBudget=sqrt(max(0,grip**2-thrust**2))
    const slipAngle=atan2(-d.side,max(2.5,speed))
    const pacejka=sin(1.42*atan2(6.2*slipAngle,1))
    const frontBias=clamp(.5-thrust/max(1,grip)*.14,.35,.65)
    let corner=clamp(pacejka*latBudget*(.85+.25*frontBias)+yawRate*d.v*.85-d.side*1.8,-latBudget,latBudget)
    let longitudinal=thrust
    if(d.handbrake){
      const slide=rotateSlide(d,vx,vz,grip,thrust,yawRate,dt,assisted)
      vx=slide.vx;vz=slide.vz;corner=slide.lateral;longitudinal=slide.drive
    }else{
      vx+=(sin(d.yaw)*thrust+cos(d.yaw)*corner)*dt
      vz+=(-cos(d.yaw)*thrust+sin(d.yaw)*corner)*dt
      d.yaw+=(yawRate+d.yawKick)*dt
    }
    const jetThrust=d.boosting?13.5*clamp((effectiveMax+2-d.v)/4,0,1):0
    if(jetThrust){
      vx+=sin(d.yaw)*jetThrust*dt
      vz-=cos(d.yaw)*jetThrust*dt
      longitudinal+=jetThrust*.45
    }
    d.yawKick*=Math.exp(-dt*4.7)
    const microBump=(sin(d.travel*1.85)*.008+sin(d.travel*4.3)*.004)*clamp(speed/28,0,1)
    const restHeave=-(d.normalLoad-1)*.045+microBump
    d.heaveVel+=((restHeave-d.heave)*m.springK-d.heaveVel*m.damperC)*dt
    d.heave=clamp(d.heave+d.heaveVel*dt,-m.travelMax,m.travelMax*.6)
    d.bounce=max(d.bounce,clamp(-d.heave,0,.22))
    const targetPitch=clamp(longitudinal*.0048,-.09,.09)
    d.pitchVel+=((targetPitch-d.pitch)*(m.springK*1.15)-d.pitchVel*(m.damperC*1.25))*dt
    d.pitch=clamp(d.pitch+d.pitchVel*dt,-.32,.32)
    const targetRoll=clamp(-corner*.0068,-.12,.12)
    d.rollVel+=((targetRoll-d.roll)*(m.springK*1.1)-d.rollVel*(m.damperC*1.2))*dt
    d.roll=clamp(d.roll+d.rollVel*dt,-.35,.35)
    const longTransfer=clamp(longitudinal/max(1,grip)*.35,-.42,.42)
    const latTransfer=clamp(corner/max(1,grip)*.38,-.45,.45)
    d.wheelLoad[0]=clamp(d.normalLoad*(1-longTransfer+latTransfer),.15,1.9)
    d.wheelLoad[1]=clamp(d.normalLoad*(1-longTransfer-latTransfer),.15,1.9)
    d.wheelLoad[2]=clamp(d.normalLoad*(1+longTransfer+latTransfer),.15,1.9)
    d.wheelLoad[3]=clamp(d.normalLoad*(1+longTransfer-latTransfer),.15,1.9)
    for(let w=0;w<4;w++){
      const targetComp=clamp(-d.heave+(d.wheelLoad[w]-1)*.065+(w%2?-1:1)*microBump*.5,-m.travelMax*.7,m.travelMax)
      d.wheelComp[w]+=(targetComp-d.wheelComp[w])*(1-Math.exp(-dt*24))
    }
  }else {
    // Reaction wheels rotate the chassis without changing its ballistic path.
    d.wheelSlip=0
    d.heave+=(-d.heave)*(1-Math.exp(-dt*5))
    d.heaveVel*=Math.exp(-dt*6);d.pitchVel=0;d.rollVel=0
    for(let w=0;w<4;w++){
      d.wheelLoad[w]=0
      d.wheelComp[w]+=(-.085-d.wheelComp[w])*(1-Math.exp(-dt*9))
    }
    d.spin+=(steer*3.35-d.spin)*dt*4.8
    d.rotation+=d.spin*dt
    d.yaw+=(d.spin+d.yawKick)*dt
    d.pitch+=((gas-reverse)*.22-d.pitch)*dt*1.7
    d.roll+=(-steer*.25-d.roll)*dt*2
    if(d.boosting){
      vx+=sin(d.yaw)*10.5*dt
      vz-=cos(d.yaw)*10.5*dt
    }
  }
  d.v=sin(d.yaw)*vx-cos(d.yaw)*vz
  d.side=cos(d.yaw)*vx+sin(d.yaw)*vz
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
  const rampRes=resolveRamps(race,d,prev,dt,g,vx,vz,rampRise)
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
      d.landing=min(1,-d.vy/4);d.y=floor;d.air=0;d.spin=0;d.rotation=0;d.bounce=min(.16,-d.vy*.025);d.heaveVel-=max(0,-d.vy)*.36;d.vy=0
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
  const ratios=[.28,.435,.615,.815,1.07]
  d.shift=max(0,d.shift-dt)
  if(!d.air&&!d.shift){
    const g=d.gear
    if(g<5&&speed>m.speed*ratios[g-1]*.945)d.gear++
    if(g>1&&speed<m.speed*ratios[g-2]*.76)d.gear--
    if(g!==d.gear)d.shift=.16
  }
  const target=d.air?(gas?7350:1950):max(910+d.throttle*(600+2750*d.handbrake+1450*d.wheelSlip),speed*7500/(m.speed*ratios[d.gear-1]))
  d.rpm+=(min(7580,target)-d.rpm)*(1-Math.exp(-dt*13))
}
export function tick(race,input){
  race.time+=step
  if(race.time<0)return
  const ds=race.drivers
  for(const d of ds)if(!d.finish)move(race,d,input)
  solveContacts(race)
  collectBoostPads(race,step)
  const t=race.track
  for(const d of ds)if(!d.finish&&!d.missed){
    d.deck=t.height(d.s);d.grade=t.grade(d.s)
    measureDrift(race,d,step)
    d.gate=max(d.gate,Math.floor(d.s*t.gates/t.length))
    if(d.s>=t.length-15){d.finish=race.time;d.gate=t.gates}
  }
  race.topSpeed=max(race.topSpeed,roadSpeed(ds[0]))
  race.place=1+ds.slice(1).filter(d=>d.finish||d.s>ds[0].s).length
}
