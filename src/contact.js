// Road plane is XZ. Positive yaw rotates the nose from -Z towards +X.
// Impulses are in N·s. An inverse mass of zero is a prescribed moving surface.
const {sin,cos,abs,min,max,hypot}=Math
const limit=(n,a,b)=>min(b,max(a,n))
export const halfWidth=1.23, halfLength=2.45
export const hazardLane=(h,t)=>h.type==='slider'?5.2*sin(1.35*t+h.s):h.lane

export function chassis(){
  return {
    yawKick:0,scrape:0,impact:0,contacts:new Map(),damage:0,
    zones:{front:0,rear:0,left:0,right:0},dents:[],lastHit:null,
    rpm:950,gear:1,shift:0,throttle:0,braking:false,landing:0,
    heave:0,heaveVel:0,pitchVel:0,rollVel:0,
    wheelComp:[0,0,0,0],wheelLoad:[1,1,1,1],normalLoad:1,
    wheelSlip:0,brakeTemp:0,boost:1,boosting:false,boostRecharging:false,boostFlame:0
  }
}

function body(d,w=halfWidth,l=halfLength){
  const c=cos(d.yaw),s=sin(d.yaw),im=d.model?1/d.model.mass:0
  return {d,c,s,w,l,im,ii:3*im/(w*w+l*l),vx:s*d.v+c*d.side,vz:-c*d.v+s*d.side,
    omega:d.yawKick||0}
}
function radius(b,x,z){
  return b.w*abs(b.c*x+b.s*z)+b.l*abs(b.s*x-b.c*z)
}
// Separating axes of two oriented boxes. Tangential extent gives a stable
// center of pressure for flat bumper contacts, including partial overlap.
function boxes(a,b){
  const dx=b.d.x-a.d.x,dz=b.d.z-a.d.z
  if(dx*dx+dz*dz>37)return
  let nx,nz,depth=Infinity
  for(const [x,z] of [[a.c,a.s],[a.s,-a.c],[b.c,b.s],[b.s,-b.c]]){
    const dot=dx*x+dz*z
    const overlap=radius(a,x,z)+radius(b,x,z)-abs(dot)
    if(overlap<=0)return
    if(overlap<depth){
      const sign=dot<0?-1:1
      depth=overlap;nx=x*sign;nz=z*sign
    }
  }
  const along=radius(a,nx,nz)-depth*.5
  const ta=radius(a,-nz,nx),tb=radius(b,-nz,nx),mid=-nz*dx+nx*dz
  const across=(max(-ta,mid-tb)+min(ta,mid+tb))*.5
  return {nx,nz,depth,x:a.d.x+nx*along-nz*across,z:a.d.z+nz*along+nx*across}
}
function rock(a,p){
  const dx=p.x-a.d.x,dz=p.z-a.d.z
  const x=limit(dx*a.c+dz*a.s,-a.w,a.w),f=limit(dx*a.s-dz*a.c,-a.l,a.l)
  const rx=x*a.c+f*a.s,rz=x*a.s-f*a.c
  const length=hypot(dx-rx,dz-rz)
  if(length>=1.92)return
  return {nx:length>1e-6?(dx-rx)/length:a.s,nz:length>1e-6?(dz-rz)/length:-a.c,
    depth:1.92-length,x:a.d.x+rx,z:a.d.z+rz}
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
  const relative=(x,z)=>(a.vx-b.vx-a.omega*az+b.omega*bz)*x+(a.vz-b.vz+a.omega*ax-b.omega*bx)*z
  const effective=(x,z)=>inv+(ax*z-az*x)**2*a.ii+(bx*z-bz*x)**2*b.ii
  const closing=relative(nx,nz),slip=abs(relative(-nz,nx))
  if(closing>0){
    const restitution=closing<1.7?0:kind==='car'?.18:kind==='rock'?.13:.09
    const j=closing*(1+restitution)/effective(nx,nz)
    impulse(a,ax,az,-nx*j,-nz*j)
    impulse(b,bx,bz,nx*j,nz*j)
    const friction=(kind==='rail'?.28:.45)*j
    const tangent=limit(relative(-nz,nx)/effective(-nz,nx),-friction,friction)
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
  for(let i=0;i<2;i++){
    const p=t.at(d.s)
    d.s+=limit((d.x-p.x)*sin(p.yaw)-(d.z-p.z)*cos(p.yaw),-4,4)
  }
  const p=t.at(d.s)
  d.lane=(d.x-p.x)*cos(p.yaw)+(d.z-p.z)*sin(p.yaw)
  return p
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
  const rail=body({...point,v:0,side:0})
  resolve(race,a,rail,{nx,nz,depth,x,z},'rail','rail'+sign)
}

export function solveContacts(race){
  const bodies=race.drivers.filter(d=>!d.finish&&!d.missed).map(d=>body(d))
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
        const p=boxes(a,b)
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
          for(const car of [upper,lower]){
            const other=car===upper?lower:upper
            hit(race,car,other.d.i,'car',p.x,p.z,car.s,-car.c,closing,closing*1.15,0)
          }
          continue
        }
        if(p){resolve(race,a,b,p,'car',b.d.i);changed=true}
      }
      for(const h of race.track.hazards){
        if(abs(d.s-h.s)>8||d.y>(h.type==='rock'?1.98:1.49))continue
        const point=race.track.at(h.s,hazardLane(h,race.time))
        const side=h.type==='slider'?7.02*cos(1.35*race.time+h.s):0
        const b=body({...point,v:0,side},2.3,.66)
        const p=h.type==='rock'?rock(a,point):boxes(a,b)
        if(p){resolve(race,a,b,p,h.type,h);changed=true}
      }
      edges(race,a)
    }
    if(!changed)break
  }
  for(const a of bodies){
    const d=a.d
    project(race.track,d)
    d.v=a.s*a.vx-a.c*a.vz
    d.side=a.c*a.vx+a.s*a.vz
    d.yawKick=a.omega
  }
}
