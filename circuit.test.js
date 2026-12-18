import test from 'node:test'
import assert from 'node:assert/strict'
import {circuits,hazardLane,newRace,step,tick,roadSpeed,gearLabel} from './src/race.js'
import {drivingCue,recordKey,landingLane} from './src/guidance.js'
import {terrainHeight} from './src/tracks.js'

const coast={gas:0,steer:0,reverse:0,brake:false}
function setup(t,s,v,lane=0){
  const r=newRace(t,1)
  r.time=1;r.drivers.length=1
  Object.assign(r.drivers[0],t.at(s,lane),{s,lane,v,deck:t.height(s),grade:t.grade(s)})
  return r
}
for(const t of circuits){
  test(t.name+' has continuous grades, separate records and a safe runout on every ramp',()=>{
    assert.notEqual(recordKey(t,true),recordKey(t,false))
    let climb=0
    for(let i=0;i<t.length;i++){
      assert.ok(Math.abs(t.grade(i))<.08)
      climb+=Math.max(0,t.height(i+1)-t.height(i))
    }
    assert.ok(climb>5)
    for(const ramp of t.ramps)for(const speed of [20,30,40,48,50])for(const mode of ['assisted','natural','lip']){
      const s=ramp.s+(mode==='lip'?ramp.len-.02:0)
      const r=setup(t,s,speed,ramp.lane),p=r.drivers[0]
      r.assist=mode==='assisted'
      if(mode==='lip')p.y=ramp.rise-.001
      let launched=false
      for(let i=0;i<8/step;i++){
        const {x,z}=p
        tick(r,coast)
        assert.ok(Math.hypot(x-p.x,z-p.z)<.44,'position discontinuity at '+p.s)
        if(p.air)launched=true
        if(launched&&!p.air)break
      }
      assert.ok(launched&&!p.air&&!p.missed&&Math.abs(p.lane)<t.width-1.05)
      assert.equal(r.hits,0)
    }
  })
}
test('overshooting the rail holds the touchdown position, then recovers without adding progress',()=>{
  const t=circuits[0],r=setup(t,117,29,t.width+10),p=r.drivers[0]
  Object.assign(p,{y:.003,vy:-2.5,air:2})
  tick(r,coast)
  assert.ok(p.missed>1&&p.damage>0&&r.hits===1)
  assert.ok(p.lane>t.width+9)
  const {s,x,z,gate,damage}=p
  for(let i=0;i<.8/step;i++)tick(r,coast)
  assert.deepEqual([p.x,p.z,p.gate],[x,z,gate])
  for(let i=0;i<.6/step;i++)tick(r,coast)
  assert.ok(!p.missed&&p.s<=s&&Math.abs(p.lane)<t.width-2)
  assert.equal(p.damage,damage)
})
test('guidance forecasts moving barriers at arrival and warns before a blind bend',()=>{
  const t=circuits[2],h=t.hazards.find(h=>h.type==='slider')
  const r=setup(t,h.s-32.45,30)
  for(const time of [1,3,5,7]){
    r.time=time
    const lane=hazardLane(h,time+1)
    r.drivers[0].lane=lane
    assert.match(drivingCue(r),lane>0?/PASS LEFT/:/PASS RIGHT/)
  }
  const bend=setup(circuits[0],1180,42)
  assert.match(drivingCue(bend),/BRAKE/)
  bend.drivers[0].v=10
  assert.doesNotMatch(drivingCue(bend),/BRAKE/)
})
test('launch cue accounts for a curving landing zone and shows which way to correct',()=>{
  const t=circuits[0],jump=t.ramps[0]
  const r=setup(t,jump.s+jump.len-.1,48),p=r.drivers[0]
  assert.match(drivingCue(r),/ALIGNED/)
  p.yaw+=.14
  assert.ok(landingLane(t,jump,p)>t.width)
  assert.match(drivingCue(r),/AIM LEFT/)
  p.yaw-=.28
  assert.match(drivingCue(r),/AIM RIGHT/)
})
test('a 360 keeps the same road speed, gear and wheel direction throughout flight',()=>{
  const t=circuits[0],jump=t.ramps[0]
  const r=setup(t,jump.s,46,jump.lane),p=r.drivers[0]
  for(let i=0;i<2/step&&!p.air;i++)tick(r,coast)
  assert.ok(p.air)
  const speed=roadSpeed(p),gear=gearLabel(p)
  let backwards=false
  for(let i=0;i<5/step&&p.air;i++){
    const {travel,rearTravel}=p
    tick(r,{...coast,steer:p.air<1.91?1:0})
    if(p.v< -30)backwards=true
    assert.ok(Math.abs(roadSpeed(p)-speed)<1e-6)
    if(p.air)assert.equal(gearLabel(p),gear) // The automatic may upshift on touchdown.
    assert.ok(p.travel>travel&&p.rearTravel>rearTravel)
  }
  assert.ok(backwards&&r.rotations===1)
})
test('natural-grip rivals manage Tycho moving barriers and complete a full lap',()=>{
  const r=newRace(circuits[2],0,false),drivers=r.drivers.slice(1)
  let recoveries=0,sliderHits=0
  for(let n=0;n<390/step&&!drivers.every(d=>d.finish);n++){
    const prior=drivers.map(d=>({s:d.s,hit:d.lastHit}))
    tick(r,coast)
    drivers.forEach((d,i)=>{
      if(d.s<prior[i].s-3)recoveries++
      if(d.lastHit!==prior[i].hit&&d.lastHit?.kind==='slider')sliderHits++
    })
  }
  assert.ok(drivers.every(d=>d.finish))
  assert.ok(recoveries<=1&&sliderHits<=1)
})
test('all 9 circuits have progressive difficulty, stay inside terrain bounds and never self-overlap',()=>{
  assert.equal(circuits.length,9)
  assert.equal(new Set(circuits.map(t=>t.name)).size,9)
  assert.equal(new Set(circuits.map(t=>t.difficulty)).size,9)
  for(let i=0;i<circuits.length;i++){
    const t=circuits[i]
    if(i){
      assert.ok(t.length>circuits[i-1].length,t.name+' should be longer than '+circuits[i-1].name)
      assert.ok(t.width<=circuits[i-1].width,t.name+' should not be wider than '+circuits[i-1].name)
    }
    for(let s=0;s<t.length;s+=4){
      const p=t.pts[s]
      assert.ok(p.x>=-480&&p.x<=890&&p.z>=-810&&p.z<=560,t.name+' out of terrain bounds at '+s)
      for(let o=s+92;o<t.length;o+=4){
        if(Math.min(o-s,t.length-(o-s))<=90)continue
        const q=t.pts[o]
        assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>=2*t.width+6,t.name+' self-overlap at '+s+' and '+o)
      }
    }
  }
})
test('terrain never pokes through the road deck and hazards stay within road width on all 9 circuits',()=>{
  const {sin,cos,abs,max,min,hypot,floor}=Math
  function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
  const rand=rng(932),values=Float32Array.from({length:65536},()=>rand()-.5)
  function noise(x,y,mask=255){
    const a=floor(x),b=floor(y)
    let u=x-a,v=y-b;u*=u*(3-2*u);v*=v*(3-2*v)
    const ix=a&mask,jx=(a+1)&mask,iy=(b&mask)*256,jy=((b+1)&mask)*256
    return (values[ix+iy]*(1-u)+values[jx+iy]*u)*(1-v)+(values[ix+jy]*(1-u)+values[jx+jy]*u)*v
  }
  for(const t of circuits){
    const random=rng(t.id+38),n=340,spacing=5,cx=205,cz=-125,count=(n+1)*(n+1)
    const posX=new Float32Array(count),posY=new Float32Array(count),posZ=new Float32Array(count)
    for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
      const i=z*(n+1)+x;posX[i]=(x-n/2)*spacing+cx;posZ[i]=(z-n/2)*spacing+cz
    }
    const distances=new Float32Array(count).fill(500),decks=new Float32Array(count)
    for(let i=0;i<t.length;i+=3){
      const p=t.pts[i],ix=Math.round((p.x-cx)/spacing+n/2),iz=Math.round((p.z-cz)/spacing+n/2)
      for(let z=iz-16;z<=iz+16;z++)for(let x=ix-16;x<=ix+16;x++){
        if(x<0||x>n||z<0||z>n)continue
        const j=z*(n+1)+x,d=hypot(posX[j]-p.x,posZ[j]-p.z)
        if(d<distances[j]){distances[j]=d;decks[j]=t.height(i+(posX[j]-p.x)*sin(p.yaw)-(posZ[j]-p.z)*cos(p.yaw))}
      }
    }
    const relief=new Float32Array(count)
    for(let i=0;i<265;i++){
      const ix=floor(random()*n),iz=floor(random()*n),radius=2+random()**2*15,outer=Math.ceil(radius*1.6)
      for(let z=max(0,iz-outer);z<=min(n,iz+outer);z++)for(let x=max(0,ix-outer);x<=min(n,ix+outer);x++){
        const q=hypot(x-ix,z-iz)/radius
        if(q<1.6)relief[z*(n+1)+x]+=radius*spacing*(.09*Math.exp(-((q-1)**2)/.034)-.22*max(0,1-q*q))
      }
    }
    for(let i=0;i<count;i++){
      const x=posX[i],z=posZ[i],d=distances[i],r=hypot(x-cx,z-cz)
      const warp=42*noise(x/87,z/87)
      const ridge=(.53-abs(noise((x+warp)/168,(z-warp)/133)))*1.14+noise(x/60,z/60)*.49+noise(x/23,z/23)*.185+noise(x/10,z/10)*.081
      const scale=[14,38,62,74,84,94,102,110,118][t.id]+min(1,max(0,(r-313)/309))*102
      posY[i]=terrainHeight(decks[i],d,t.width,r,ridge,scale,random()*1.45,relief[i])
    }
    const sample=(x,z)=>{
      const u=min(n-.001,max(0,(x-cx)/spacing+n/2)),v=min(n-.001,max(0,(z-cz)/spacing+n/2))
      const i=floor(u)+floor(v)*(n+1),a=u-floor(u),b=v-floor(v)
      return a+b<=1?posY[i]*(1-a-b)+posY[i+1]*a+posY[i+n+1]*b:posY[i+n+2]*(a+b-1)+posY[i+1]*(1-b)+posY[i+n+1]*(1-a)
    }
    for(let s=0;s<t.length;s+=2){
      const deck=t.height(s)
      for(const lane of [-t.width,-t.width*.5,0,t.width*.5,t.width]){
        const p=t.at(s,lane)
        assert.ok(sample(p.x,p.z)<deck-.08,t.name+' terrain poked road at s='+s+' lane='+lane)
      }
    }
    for(const h of t.hazards){
      const maxExtent=h.type==='slider'?5.2+2.3:abs(h.lane)+h.r
      assert.ok(maxExtent<=t.width+.05,t.name+' hazard outside road at s='+h.s)
    }
  }
})
test('natural-grip rivals finish Kepler Caldera through Aitken Singularity cleanly',()=>{
  for(const id of [3,4,5,6,7,8]){
    const r=newRace(circuits[id],0,false),drivers=r.drivers.slice(1)
    let recoveries=0
    for(let n=0;n<480/step&&!drivers.every(d=>d.finish);n++){
      const prior=drivers.map(d=>d.s)
      tick(r,coast)
      drivers.forEach((d,i)=>{if(d.s<prior[i]-3)recoveries++})
    }
    assert.ok(drivers.every(d=>d.finish),circuits[id].name+' AI should finish')
    assert.ok(recoveries<=4,circuits[id].name+' natural AI recoveries='+recoveries)
  }
})
