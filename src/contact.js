// Road plane is XZ. Positive yaw rotates the nose from -Z towards +X.
// Impulses are in N·s. An inverse mass of zero is a prescribed moving surface.
const {sin,cos,abs,min,max,sqrt}=Math
const limit=(n,a,b)=>min(b,max(a,n))
export const halfWidth=1.23, halfLength=2.45
export const hazardLane=(h,t)=>h.type==='slider'?5.2*sin(1.35*t+h.s):h.lane
const bodies=[]
const bodyPool=[]
const railBody={d:{x:0,z:0,yaw:0},c:0,s:0,w:halfWidth,l:halfLength,im:0,ii:0,vx:0,vz:0,omega:0}
const hazardBody={d:{x:0,z:0,yaw:0},c:0,s:0,w:2.3,l:.66,im:0,ii:0,vx:0,vz:0,omega:0}
const contactOut={nx:0,nz:0,depth:0,x:0,z:0}
const projTmp={x:0,z:0,yaw:0}
const hazPoint={x:0,z:0,yaw:0}

export function chassis(){
  return {
    yawKick:0,scrape:0,impact:0,contacts:new Map(),damage:0,
    zones:{front:0,rear:0,left:0,right:0},dents:[],lastHit:null,
    rpm:950,gear:1,shift:0,throttle:0,braking:false,landing:0,
    heave:0,heaveVel:0,pitchVel:0,rollVel:0,
    longG:0,latG:0,
    wheelComp:[0,0,0,0],wheelCompVel:[0,0,0,0],wheelLoad:[1,1,1,1],normalLoad:1,
    wheelSteer:[0,0,0,0],wheelRpm:[0,0,0,0],wheelAngle:[0,0,0,0],wheelSlipRatio:[0,0,0,0],
    offroadDist:0,wetDist:0,roadDustDist:0,dirtLevel:0,wheelWear:[0,0,0,0],
    wheelSlip:0,brakeTemp:0,boost:1,boosting:false,boostRecharging:false,boostFlame:0
  }
}

function fillBody(slot,d,w=halfWidth,l=halfLength){
  const c=cos(d.yaw),s=sin(d.yaw),im=d.model?1/d.model.mass:0
  slot.d=d;slot.c=c;slot.s=s;slot.w=w;slot.l=l
  slot.im=im;slot.ii=3*im/(w*w+l*l)
  slot.vx=s*d.v+c*d.side;slot.vz=-c*d.v+s*d.side
  slot.omega=d.yawKick||0
  return slot
}
function radius(b,x,z){
  return b.w*abs(b.c*x+b.s*z)+b.l*abs(b.s*x-b.c*z)
}
// Separating axes of two oriented boxes. Tangential extent gives a stable
// center of pressure for flat bumper contacts, including partial overlap.
function boxes(a,b,out){
  const dx=b.d.x-a.d.x,dz=b.d.z-a.d.z
  if(dx*dx+dz*dz>37)return null
  let nx,nz,depth=Infinity
  let x,z,dot,overlap,sign

  x=a.c;z=a.s
  dot=dx*x+dz*z
  overlap=radius(a,x,z)+radius(b,x,z)-abs(dot)
  if(overlap<=0)return null
  if(overlap<depth){sign=dot<0?-1:1;depth=overlap;nx=x*sign;nz=z*sign}

  x=a.s;z=-a.c
  dot=dx*x+dz*z
  overlap=radius(a,x,z)+radius(b,x,z)-abs(dot)
  if(overlap<=0)return null
  if(overlap<depth){sign=dot<0?-1:1;depth=overlap;nx=x*sign;nz=z*sign}

  x=b.c;z=b.s
  dot=dx*x+dz*z
  overlap=radius(a,x,z)+radius(b,x,z)-abs(dot)
  if(overlap<=0)return null
  if(overlap<depth){sign=dot<0?-1:1;depth=overlap;nx=x*sign;nz=z*sign}

  x=b.s;z=-b.c
  dot=dx*x+dz*z
  overlap=radius(a,x,z)+radius(b,x,z)-abs(dot)
  if(overlap<=0)return null
  if(overlap<depth){sign=dot<0?-1:1;depth=overlap;nx=x*sign;nz=z*sign}

  const along=radius(a,nx,nz)-depth*.5
  const ta=radius(a,-nz,nx),tb=radius(b,-nz,nx),mid=-nz*dx+nx*dz
  const across=(max(-ta,mid-tb)+min(ta,mid+tb))*.5
  const target=out||contactOut
  target.nx=nx;target.nz=nz;target.depth=depth
  target.x=a.d.x+nx*along-nz*across
  target.z=a.d.z+nz*along+nx*across
  return target
}
function rock(a,p,out){
  const dx=p.x-a.d.x,dz=p.z-a.d.z
  const x=limit(dx*a.c+dz*a.s,-a.w,a.w),f=limit(dx*a.s-dz*a.c,-a.l,a.l)
  const rx=x*a.c+f*a.s,rz=x*a.s-f*a.c
  const ex=dx-rx,ez=dz-rz
  const d2=ex*ex+ez*ez
  if(d2>=3.6864)return null
  const length=sqrt(d2)
  const target=out||contactOut
  target.nx=length>1e-6?ex/length:a.s
  target.nz=length>1e-6?ez/length:-a.c
  target.depth=1.92-length
  target.x=a.d.x+rx
  target.z=a.d.z+rz
  return target
}

function hit(race,b,key,kind,px,pz,nx,nz,closing,delta,slip){
  const d=b.d
  d.scrape=max(d.scrape,min(1,slip/20)*min(1,delta*2.5))
  const last=d.contacts.get(key)??-Infinity
  d.contacts.set(key,race.time)
  if(closing<1.15||delta<.68||race.time-last<.24)return
  const x=limit((px-d.x)*b.c+(pz-d.z)*b.s,-b.w,b.w)
  const z=limit((pz-d.z)*b.c-(px-d.x)*b.s,-b.l,b.l)
  const front=abs(nx*b.s-nz*b.c)>.707
  const zone=front?(z<0?'front':'rear'):(x<0?'left':'right')
  // Crush energy scales with squared change in velocity. Low-speed rubs
  // scuff paint without destroying panels or repeatedly counting as impacts.
  const loss=min(.26,.00027*max(0,delta-1)**2+.0012*delta)
  d.damage=min(1,d.damage+loss)
  d.zones[zone]=min(1,d.zones[zone]+loss*2.9)
  const severity=limit(delta/17,.04,1)
  d.impact=max(d.impact,severity)
  d.lastHit={time:race.time,x:px,z:pz,y:d.deck+d.y+.62,nx,nz,kind,severity,zone,loss}
  if(d.dents.length<32)d.dents.push({x,z,severity,zone})
  else {
    const weakest=d.dents.reduce((a,b)=>a.severity<b.severity?a:b)
    if(weakest.severity<severity)Object.assign(weakest,{x,z,severity,zone})
  }
  if(!d.i){
    race.hits++
    const label=kind==='car'?'CONTACT':kind==='rail'?'BARRIER':kind==='rock'?'ROCK':'IMPACT'
    race.notice=label+'  /  '+zone.toUpperCase()+(loss>=.01?'  −'+Math.round(loss*100)+'%':'')
    race.until=race.time+1.15
  }
}

function impulse(b,x,z,fx,fz){
  b.vx+=fx*b.im;b.vz+=fz*b.im
  b.omega=limit(b.omega+(x*fz-z*fx)*b.ii,-2.8,2.8)
}
function resolve(race,a,b,p,kind,key){
  const {nx,nz,depth,x,z}=p
  const ax=x-a.d.x,az=z-a.d.z,bx=x-b.d.x,bz=z-b.d.z
  const inv=a.im+b.im
  const rvx=a.vx-b.vx-a.omega*az+b.omega*bz
  const rvz=a.vz-b.vz+a.omega*ax-b.omega*bx
  const closing=rvx*nx+rvz*nz
  const tx=-nz,tz=nx
  const relT=rvx*tx+rvz*tz
  const slip=abs(relT)
  if(closing>0){
    const restitution=closing<1.7?0:kind==='car'?.18:kind==='rock'?.13:.09
    const acN=ax*nz-az*nx,bcN=bx*nz-bz*nx
    const effN=inv+acN*acN*a.ii+bcN*bcN*b.ii
    const j=closing*(1+restitution)/effN
    impulse(a,ax,az,-nx*j,-nz*j)
    impulse(b,bx,bz,nx*j,nz*j)
    const friction=(kind==='rail'?.28:.45)*j
    const acT=ax*tz-az*tx,bcT=bx*tz-bz*tx
    const effT=inv+acT*acT*a.ii+bcT*bcT*b.ii
    const tangent=limit(relT/effT,-friction,friction)
    impulse(a,ax,az,nz*tangent,-nx*tangent)
    impulse(b,bx,bz,-nz*tangent,nx*tangent)
    hit(race,a,key,kind,x,z,nx,nz,closing,j*a.im,slip)
    if(b.im)hit(race,b,a.d.i,kind,x,z,-nx,-nz,closing,j*b.im,slip)
  }
  const push=(depth+.0001)/inv
  a.d.x-=nx*push*a.im;a.d.z-=nz*push*a.im
  b.d.x+=nx*push*b.im;b.d.z+=nz*push*b.im
}

export function project(t,d){
  if(d._pt===t&&d._px===d.x&&d._pz===d.z&&d._ps===d.s&&d._proj){
    return d._proj
  }
  const atInto=t.atInto
  const out=d._proj||(d._proj={x:0,z:0,yaw:0})
  if(atInto){
    for(let i=0;i<2;i++){
      const p=atInto(d.s,0,projTmp)
      d.s+=limit((d.x-p.x)*sin(p.yaw)-(d.z-p.z)*cos(p.yaw),-4,4)
    }
    atInto(d.s,0,out)
  }else{
    for(let i=0;i<2;i++){
      const p=t.at(d.s)
      d.s+=limit((d.x-p.x)*sin(p.yaw)-(d.z-p.z)*cos(p.yaw),-4,4)
    }
    const p=t.at(d.s)
    out.x=p.x;out.z=p.z;out.yaw=p.yaw
  }
  d.lane=(d.x-out.x)*cos(out.yaw)+(d.z-out.z)*sin(out.yaw)
  d._pt=t;d._px=d.x;d._pz=d.z;d._ps=d.s
  return out
}

function edges(race,a){
  const t=race.track,d=a.d,point=project(t,d)
  if(d.air)return
  const sign=d.lane<0?-1:1,nx=sign*cos(point.yaw),nz=sign*sin(point.yaw)
  const depth=abs(d.lane)+radius(a,nx,nz)-t.width+.115
  if(depth<=0)return
  const along=limit((nx*a.s-nz*a.c)*6,-1,1)*a.l
  const side=limit((nx*a.c+nz*a.s)*6,-1,1)*a.w
  const x=d.x+a.c*side+a.s*along,z=d.z+a.s*side-a.c*along
  railBody.d.x=point.x;railBody.d.z=point.z;railBody.d.yaw=point.yaw
  railBody.c=cos(point.yaw);railBody.s=sin(point.yaw)
  railBody.vx=0;railBody.vz=0;railBody.omega=0
  contactOut.nx=nx;contactOut.nz=nz;contactOut.depth=depth;contactOut.x=x;contactOut.z=z
  resolve(race,a,railBody,contactOut,'rail','rail'+sign)
}

export function solveContacts(race){
  bodies.length=0
  const ds=race.drivers
  let poolIdx=0
  for(let i=0;i<ds.length;i++){
    const d=ds[i]
    if(d.finish||d.missed)continue
    let slot=bodyPool[poolIdx]
    if(!slot){
      slot={d:null,c:0,s:0,w:halfWidth,l:halfLength,im:0,ii:0,vx:0,vz:0,omega:0}
      bodyPool[poolIdx]=slot
    }
    poolIdx++
    bodies.push(fillBody(slot,d))
  }
  const hazards=race.track.hazards
  const hazLen=hazards.length
  const hazSorted=hazards._sorted===true
  const atInto=race.track.atInto
  for(let k=0;k<4;k++){
    let changed=false
    for(let i=0;i<bodies.length;i++){
      const a=bodies[i],d=a.d
      for(let j=i+1;j<bodies.length;j++){
        const b=bodies[j]
        const upper=d.y>b.d.y?a:b,lower=upper===a?b:a
        const gap=upper.d.y-lower.d.y
        const height=lower.d.model.height||1.51
        if(gap>=height)continue
        const p=boxes(a,b,contactOut)
        if(p&&upper.d.air&&gap>height-.18&&upper.d.vy<lower.d.vy){
          // A descending undertray meets the roof before the side panels.
          // Absorb the normal load in the suspension, keeping horizontal speed.
          const closing=lower.d.vy-upper.d.vy
          upper.d.y=lower.d.y+height
          upper.d.vy=lower.d.vy+closing*.16
          upper.d.landing=min(1,closing/4)
          upper.d.heaveVel-=closing*.45
          lower.d.bounce=min(.16,closing*.038)
          lower.d.heaveVel-=closing*.38
          hit(race,upper,lower.d.i,'car',p.x,p.z,upper.s,-upper.c,closing,closing*1.15,0)
          hit(race,lower,upper.d.i,'car',p.x,p.z,lower.s,-lower.c,closing,closing*1.15,0)
          continue
        }
        if(p){resolve(race,a,b,p,'car',b.d.i);changed=true}
      }
      let hStart=0
      if(hazSorted){
        const minS=d.s-8
        let hi=d._hazIdx|0
        if(hi>hazLen)hi=hazLen
        while(hi>0&&hazards[hi-1].s>=minS)hi--
        while(hi<hazLen&&hazards[hi].s<minS)hi++
        d._hazIdx=hi
        hStart=hi
      }
      const hMaxS=d.s+8
      for(let hi=hStart;hi<hazLen;hi++){
        const h=hazards[hi]
        if(hazSorted&&h.s>hMaxS)break
        if(abs(d.s-h.s)>8||d.y>(h.type==='rock'?1.98:1.49))continue
        const hLane=hazardLane(h,race.time)
        const point=atInto?atInto(h.s,hLane,hazPoint):race.track.at(h.s,hLane)
        const side=h.type==='slider'?7.02*cos(1.35*race.time+h.s):0
        const hc=cos(point.yaw),hs=sin(point.yaw)
        hazardBody.d.x=point.x;hazardBody.d.z=point.z;hazardBody.d.yaw=point.yaw
        hazardBody.c=hc;hazardBody.s=hs
        hazardBody.vx=hc*side;hazardBody.vz=hs*side
        const p=h.type==='rock'?rock(a,point,contactOut):boxes(a,hazardBody,contactOut)
        if(p){resolve(race,a,hazardBody,p,h.type,h);changed=true}
      }
      edges(race,a)
    }
    if(!changed)break
  }
  for(let i=0;i<bodies.length;i++){
    const a=bodies[i],d=a.d
    project(race.track,d)
    d.v=a.s*a.vx-a.c*a.vz
    d.side=a.c*a.vx+a.s*a.vz
    d.yawKick=a.omega
  }
}
