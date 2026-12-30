import * as T from 'three'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import {vehicle,metal,box,mesh,batch} from './vehicle'
import {stars,terrain,road,boostMarkers} from './landscape'
import {tireMarks} from './tracks.js'
import {debris} from './debris'
import {roadSpeed,hazardLane,clamp} from './race'
import {getPlanet} from './planets.js'
import {earthVisualsFor,earthOutposts} from './earthThemes.js'
import {sculptMountainGeo} from './geoSculpt.js'

const {sin,cos,min,PI}=Math
const sunY=[29,22,25,17,15,13,12,11,10]
const CAM_DIST=[8.1,12.2]
const CAM_HEIGHT=[3.55,6.0]
const CAM_PITCH=[-.16,-.258]

function spaceHardwareTextures(){
  const makeTex=(w,h,paint,srgb=true)=>{
    const c=document.createElement('canvas');c.width=w;c.height=h
    paint(c.getContext('2d'),w,h)
    const tex=new T.CanvasTexture(c)
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
    return tex
  }
  const solarMap=makeTex(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#102647';ctx.fillRect(0,0,w,h)
    for(let y=0;y<h;y+=32)for(let x=0;x<w;x+=64){
      ctx.fillStyle=(x/64+y/32)%2?'#16335e':'#132b50'
      ctx.fillRect(x+2,y+2,60,28)
      ctx.strokeStyle='#9ab4d4';ctx.lineWidth=1
      ctx.strokeRect(x+2,y+2,60,28)
    }
  },true)
  const hullMap=makeTex(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#d2d5d7';ctx.fillRect(0,0,w,h)
    ctx.strokeStyle='#9ea4ab';ctx.lineWidth=3
    for(let y=0;y<h;y+=64){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
    for(let x=0;x<w;x+=64){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()}
    ctx.fillStyle='#8c9299'
    for(let y=8;y<h;y+=64)for(let x=8;x<w;x+=64){ctx.fillRect(x,y,3,3);ctx.fillRect(x+46,y,3,3)}
  },true)
  const foilMap=makeTex(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#b89444';ctx.fillRect(0,0,w,h)
    for(let i=0;i<180;i++){
      const x=(i*73)%w,y=(i*137)%h
      ctx.fillStyle=i%2?'rgba(245,212,118,0.28)':'rgba(110,78,24,0.28)'
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+24,y+10);ctx.lineTo(x+8,y+26);ctx.closePath();ctx.fill()
    }
  },true)
  return {solarMap,hullMap,foilMap}
}
function outposts(scene,t,{ground,clearance},planet=getPlanet('moon')){
  const hw=spaceHardwareTextures()
  const base=new T.Group(),horizon=new T.Group()
  const foil=new T.MeshStandardMaterial({color:0xffffff,map:hw.foilMap,metalness:.82,roughness:.32})
  const shell=new T.MeshStandardMaterial({color:0xffffff,map:hw.hullMap,metalness:.36,roughness:.44})
  const black=metal(0x212735,.48,.42)
  const blue=new T.MeshStandardMaterial({color:0xffffff,map:hw.solarMap,metalness:.55,roughness:.24})
  const beacon=new T.MeshBasicMaterial({color:[0xff4b19,0xffb13b,0x96e3ff,0xff4778,0x28f5b8,0xffe04a,0xb37dff,0xff8b3d,0x38f2ff][t.id]})
  const span=(m,x,y,z,dx,dy,dz,w)=>{
    const strut=box(base,m,w,Math.hypot(dx,dy,dz),w,x+dx/2,y+dy/2,z+dz/2)
    strut.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,dy,dz).normalize())
  }
  const count=min(12,5+t.id*2)
  for(let j=0;j<count;j++){
    let p
    for(let k=0;k<14;k++){
      const s=j*t.length/count+109+Math.floor(k/2)*12
      p=t.at(s,((j+k)%2?1:-1)*(t.width+27))
      if(clearance(p.x,p.z)>21)break
    }
    const {x,z}=p
    if(clearance(x,z)<=21)continue
    const first=base.children.length
    const h=Math.min(ground(x,z),ground(x-8,z-10),ground(x+8,z-10),ground(x-8,z+10),ground(x+8,z+10))
    if(t.id===1&&j%2===0){
      // The ridge mines have lattice drill towers and a gantry with a hoist.
      const top=24+j
      mesh(base,new T.CylinderGeometry(1.25,1.5,top+24,16),black,x,(top-24)/2,z)
      for(const i of [-1,1])for(const k of [-1,1]){
        box(base,shell,.38,top+24,.38,x+i*3,top/2-12,z+k*3)
        for(let y=-4;y<top-4;y+=6){
          span(foil,x+i*3,y,z+k*3,-i*6,6,0,.18)
          span(foil,x+i*3,y,z+k*3,0,6,-k*6,.18)
        }
      }
      for(const y of [4,top-4,top]){
        box(base,black,8,.62,8,x,y,z)
        box(base,beacon,8.05,.15,8.05,x,y+.21,z)
      }
      box(base,foil,23,1.07,1.09,x+3,top+1,z)
      box(base,shell,3,2.1,3.5,x-7,top+1.55,z)
      span(black,x+12,top+1,z,0,-11,0,.14)
      mesh(base,new T.CylinderGeometry(.8,.55,2,8),foil,x+12,top-10,z)
    }else if(t.id===2&&j%3!==2){
      // Tilted paired solar wings with separate cell rows and support ribs.
      for(const k of [-1,1])for(let row=-2;row<=2;row++){
        const px=x+k*7,pz=z+row*5,y=8+k*3
        box(base,black,.5,y+24,.5,px,(y-24)/2,pz)
        box(base,blue,14.5,.26,4.73,px,y,pz).rotation.z=.405
        for(let l=-4;l<=4;l++)box(base,shell,.064,.3,4.73,px+l*1.66,y+l*.712,pz).rotation.z=.405
        for(const sign of [-1,1]){
          box(base,foil,14.6,.39,.12,px,y,pz+sign*2.36).rotation.z=.405
          span(black,px,y-3,pz,sign*5,2.69+sign*2.14,0,.21)
        }
      }
    }else if(!t.id&&j%2===0){
      for(let k=-1;k<=1;k++){
        const dish=mesh(base,new T.SphereGeometry(5,28,8,0,PI*2,0,1.13),shell,x+k*10,7,z)
        dish.scale.y=.37;dish.rotation.x=PI*.7;dish.rotation.z=-.3;shell.side=T.DoubleSide
        mesh(base,new T.CylinderGeometry(1.65,1.9,.9,14),black,x+k*10,6.6,z+.75).rotation.x=PI*.7
        mesh(base,new T.CylinderGeometry(.54,1.8,15,12),foil,x+k*10,-.5,z)
        for(const a of [-1,1])span(black,x+k*10+a*3.55,5.6,z+1.2,-a*3.55,3.7,-4.45,.105)
        box(base,beacon,.42,.42,.42,x+k*10,9.3,z-3.25)
      }
    }else if(t.id===3&&j%2===0){
      // Kepler thermal refinery: pressurized spheres, cooling towers, and pipe gantry.
      for(const k of [-1,1]){
        mesh(base,new T.SphereGeometry(4.2,24,14),shell,x+k*5.5,6.2,z)
        mesh(base,new T.CylinderGeometry(1.4,2.2,18,14),black,x+k*5.5,-2.5,z)
        mesh(base,new T.CylinderGeometry(2.6,3.6,20,20),foil,x+k*5.5,.5,z-9.5)
        mesh(base,new T.CylinderGeometry(2.75,2.75,.28,20),beacon,x+k*5.5,9.4,z-9.5)
      }
      box(base,black,13,.9,1.2,x,11.2,z-9.5)
      box(base,foil,12.5,.5,.5,x,6.2,z-4.5)
    }else if(t.id===4&&j%2===0){
      // Mare Crisium electromagnetic mass-driver launch rail + propellant silos.
      const rail=box(base,foil,1.9,.65,26,x,8.5,z)
      rail.rotation.x=.24
      for(let k=-2;k<=2;k++){
        const py=8.5-k*5*Math.sin(.24),pz=z+k*5*Math.cos(.24)
        box(base,black,.6,py+18,.6,x-1.2,(py-18)/2,pz)
        box(base,black,.6,py+18,.6,x+1.2,(py-18)/2,pz)
        if(k%2===0){
          const ring=box(base,beacon,3.2,2.6,.28,x,py+.6,pz)
          ring.rotation.x=.24
        }
      }
      for(const k of [-1,1])mesh(base,new T.CylinderGeometry(1.7,2.1,20,16),shell,x+k*5.2,-1.5,z-4)
    }else if(t.id===5&&j%2===0){
      // Shackleton polar observatory & deep-space reactor spire.
      mesh(base,new T.CylinderGeometry(7.6,9.2,20,28),black,x,-3.5,z)
      mesh(base,new T.SphereGeometry(7.5,28,12,0,PI*2,0,PI/2),shell,x,6.4,z).scale.y=.78
      box(base,black,1.8,5.2,7.8,x,9.4,z-1.2).rotation.x=-.28
      mesh(base,new T.CylinderGeometry(7.8,7.8,.25,28),beacon,x,6.4,z)
      for(const i of [-1,1])for(const k of [-1,1])box(base,foil,.35,36,.35,x+8.5+i*2.2,6,z+k*2.2)
      for(const y of [10,17,24])box(base,beacon,4.9,.26,4.9,x+8.5,y,z)
    }else if(t.id===6&&j%2===0){
      // Aristarchus orbital comms array: twin high-gain parabolic dishes + central transmitter tower.
      for(const k of [-1,1]){
        mesh(base,new T.CylinderGeometry(1.1,1.6,18,14),black,x+k*7.5,-1,z)
        const dish=mesh(base,new T.SphereGeometry(4.4,24,8,0,PI*2,0,1.08),shell,x+k*7.5,8.5,z)
        dish.scale.y=.38;dish.rotation.x=PI*.68;dish.rotation.z=k*.26;shell.side=T.DoubleSide
      }
      mesh(base,new T.CylinderGeometry(.55,.85,34,12),foil,x,6,z)
      for(const y of [10,16,22])mesh(base,new T.TorusGeometry(1.9,.14,8,20),beacon,x,y,z).rotation.x=PI/2
    }else if(t.id===7&&j%2===0){
      // Orientale deep-crust excavator silos, gantry truss, and cantilevered boom.
      for(const k of [-1,1]){
        mesh(base,new T.CylinderGeometry(2.8,3.2,22,18),black,x+k*6.2,-2,z)
        mesh(base,new T.CylinderGeometry(3.0,3.0,.28,18),beacon,x+k*6.2,8.4,z)
      }
      box(base,foil,16,1.1,1.4,x,10.2,z)
      const boom=box(base,foil,22,.85,.85,x+4,12.8,z)
      boom.rotation.z=.22
      span(black,x+13,15,z,0,-12,0,.16)
    }else if(t.id===8&&j%2===0){
      // Aitken South-Pole fusion core: containment plinth, plasma column, halo ring & radiator fins.
      mesh(base,new T.CylinderGeometry(6.8,8.4,18,24),black,x,-4,z)
      mesh(base,new T.CylinderGeometry(1.3,1.5,32,18),beacon,x,11,z)
      mesh(base,new T.TorusGeometry(6.4,.32,10,28),shell,x,16,z).rotation.x=PI/2
      for(const a of [0,1,2,3]){
        const fin=box(base,blue,.24,18,5.2,x+Math.cos(a*PI/2)*4.6,12,z+Math.sin(a*PI/2)*4.6)
        fin.rotation.y=-a*PI/2
      }
    }else{
      mesh(base,new T.SphereGeometry(10,32,12,0,PI*2,0,PI/2),shell,x,.5,z).scale.y=.71
      mesh(base,new T.CylinderGeometry(9.8,10.6,26,32),black,x,-10.5,z)
      mesh(base,new T.CylinderGeometry(9.87,9.87,.21,32),beacon,x,1.96,z)
      for(let k=-1;k<=1;k++){
        const tank=x+k*4.45
        mesh(base,new T.CylinderGeometry(2,2.2,26,16),foil,tank,-6.2,z-12)
        mesh(base,new T.SphereGeometry(2,16,8),shell,tank,6.7,z-12).scale.y=.6
        box(base,black,4.48,.37,.34,tank,4.3,z-14)
      }
    }
    const mast=[15,26,38,34,40,46,48,52,56][t.id]
    box(base,shell,.23,mast+26,.23,x-8,mast/2-13,z)
    for(let k=0;k<5;k++)box(base,beacon,.28,.6,.28,x-8,mast-k*2,z)
    for(let k=first;k<base.children.length;k++)base.children[k].position.y+=h
  }
  batch(base);scene.add(base)

  // Distant 360° uniquely sculpted planetary geological silhouettes tailored per non-Earth world
  const mtnMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,metalness:.04})
  const hGroup=horizon
  const glowGroup=new T.Group()
  const seedBase=t.id*31+planet.name.length*13
  if(planet.id==='mars'){
    const spots=[[120,-910,145,124,1.35,0.95],[460,-890,128,110,1.2,1.0],[-520,-200,140,126,1.4,0.92],[950,-140,142,128,1.3,1.0]]
    spots.forEach(([mx,mz,mr,mh,ws,ds],i)=>{
      mesh(hGroup,sculptMountainGeo(seedBase+i*7,{radius:mr,height:mh,style:'mesa',widthScale:ws,depthScale:ds,palette:{mesaTint:[1.15,.92,.82]}}),mtnMat,mx,-20,mz)
    })
    mesh(hGroup,sculptMountainGeo(seedBase+91,{radius:360,height:132,style:'volcano',widthScale:1.35,depthScale:1.0,palette:{base:[.42,.20,.14],hi:[.68,.36,.24]}}),mtnMat,-240,-22,-930)
  }else if(planet.id==='venus'){
    const spots=[[180,-900,195,104,1.4,0.95],[580,-860,168,90,1.3,1.0],[-420,-780,185,96,1.45,0.92],[930,-160,180,98,1.35,1.0]]
    spots.forEach(([mx,mz,mr,mh,ws,ds],i)=>{
      mesh(hGroup,sculptMountainGeo(seedBase+i*9,{radius:mr,height:mh,style:'volcano',widthScale:ws,depthScale:ds,palette:{base:[.36,.22,.10],hi:[.68,.44,.18]}}),mtnMat,mx,-20,mz)
    })
    const lavaGlow=new T.MeshBasicMaterial({color:0xff7b29})
    box(glowGroup,lavaGlow,160,1.6,12,180,-12,-810)
    box(glowGroup,lavaGlow,110,1.4,10,-320,-12,-760)
  }else if(planet.id==='mercury'){
    const spots=[[140,-905,220,124,1.6,0.72],[520,-890,185,104,1.5,0.78],[-460,-220,200,118,1.55,0.75],[940,-100,210,110,1.6,0.72]]
    spots.forEach(([mx,mz,mr,mh,ws,ds],i)=>{
      mesh(hGroup,sculptMountainGeo(seedBase+i*11,{radius:mr,height:mh,style:'scarp',widthScale:ws,depthScale:ds}),mtnMat,mx,-22,mz)
    })
  }else{
    const spots=[[210,-925,215,112,1.45,0.85],[-290,-895,195,98,1.35,0.88],[660,-885,205,102,1.4,0.86],[-560,-140,190,94,1.38,0.82],[960,-160,200,98,1.42,0.84]]
    spots.forEach(([mx,mz,mr,mh,ws,ds],i)=>{
      mesh(hGroup,sculptMountainGeo(seedBase+i*13,{radius:mr,height:mh,style:'crater',widthScale:ws,depthScale:ds}),mtnMat,mx,-24,mz)
    })
  }
  batch(hGroup)
  hGroup.traverse(c=>{if(c.isMesh)c.castShadow=false})
  scene.add(hGroup)
  if(glowGroup.children.length){
    batch(glowGroup)
    glowGroup.traverse(c=>{if(c.isMesh)c.castShadow=false})
    scene.add(glowGroup)
  }
}

function dustPuffTexture(){
  const c=document.createElement('canvas');c.width=128;c.height=128
  const ctx=c.getContext('2d')
  const g=ctx.createRadialGradient(64,64,4,64,64,62)
  g.addColorStop(0,'rgba(225,220,212,0.85)')
  g.addColorStop(.38,'rgba(195,190,182,0.45)')
  g.addColorStop(.75,'rgba(160,156,150,0.14)')
  g.addColorStop(1,'rgba(140,136,130,0)')
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
  return new T.CanvasTexture(c)
}

function particles(scene,boostSpec,planet=getPlanet('moon'),trackId=0,surface=null){
  const pv=earthVisualsFor(planet,trackId),g=planet.gravity||1.62
  const puffMap=dustPuffTexture()
  const makeLayer=(count,size,color,opacity,map,additive=false,vColor=false,useLife=false)=>{
    const floors=new Float32Array(count),coords=new Float32Array(count*3).fill(-100),speeds=new Float32Array(count*3)
    const life=useLife?new Float32Array(count):null
    const geo=new T.BufferGeometry()
    const posAttr=new T.BufferAttribute(coords,3)
    posAttr.setUsage(T.DynamicDrawUsage)
    geo.setAttribute('position',posAttr)
    let cols=null,colAttr=null
    if(vColor){
      cols=new Float32Array(count*3).fill(1)
      colAttr=new T.BufferAttribute(cols,3)
      colAttr.setUsage(T.DynamicDrawUsage)
      geo.setAttribute('color',colAttr)
    }
    const mat=new T.PointsMaterial({size,color,map:map||null,transparent:true,opacity,depthWrite:false,vertexColors:vColor,blending:additive?T.AdditiveBlending:T.NormalBlending})
    const points=new T.Points(geo,mat)
    points.frustumCulled=false;scene.add(points)
    return {count,floors,coords,speeds,life,cols,posAttr,colAttr,geo,next:0,activeCount:0,posDirty:false,colorDirty:false}
  }
  const plume=makeLayer(900,.68,pv.dustColor??0xcac5bd,.36,puffMap)
  const grit=makeLayer(480,.085,pv.gritColor??0x9d9890,.75,null)
  const boostTrail=makeLayer(600,.52,0xffffff,.68,puffMap,true,true)
  const tireSmoke=makeLayer(720,1.08,surface?.smokeColor??0xdce1e8,.44,puffMap,false,false,true)
  const wetAmt=surface?.wet||0
  const playerParticleCol=new T.Color(boostSpec?.particle||'#70d8ff')
  const rivalParticleCol=new T.Color('#70d8ff')
  const tmpCol=new T.Color()
  const stepLayer=(layer,dt)=>{
    if(layer.activeCount===0&&!layer.posDirty&&!layer.colorDirty)return
    const {coords,speeds,floors,life}=layer
    let moved=false
    if(layer.activeCount>0){
      if(life){
        const drag=Math.max(0,1-dt*1.8)
        for(let idx=0;idx<life.length;idx++){
          if(life[idx]>0){
            const j=idx*3
            life[idx]-=dt
            speeds[j]*=drag;speeds[j+2]*=drag
            speeds[j+1]+=dt*.45
            coords[j]+=speeds[j]*dt
            coords[j+1]+=speeds[j+1]*dt
            coords[j+2]+=speeds[j+2]*dt
            moved=true
            if(life[idx]<=0){
              life[idx]=0
              coords[j+1]=-100
              if(layer.activeCount>0)layer.activeCount--
            }
          }
        }
      }else{
        for(let j=0;j<coords.length;j+=3){
          const idx=j/3
          if(coords[j+1]>floors[idx]){
            speeds[j+1]-=dt*g
            coords[j]+=speeds[j]*dt
            coords[j+1]+=speeds[j+1]*dt
            coords[j+2]+=speeds[j+2]*dt
            moved=true
            if(coords[j+1]<=floors[idx]){
              coords[j+1]=-100
              if(layer.activeCount>0)layer.activeCount--
            }
          }
        }
      }
    }
    if(moved||layer.posDirty){
      layer.posAttr.needsUpdate=true
      layer.posDirty=false
    }
    if(layer.colorDirty&&layer.colAttr){
      layer.colAttr.needsUpdate=true
      layer.colorDirty=false
    }
  }
  const emit=(layer,x,y,z,floor,vx,vy,vz,col=null,ttl=1.1)=>{
    const idx=layer.next
    const j=idx*3
    layer.next=(idx+1)%layer.count
    if(layer.life){
      if(layer.life[idx]<=0)layer.activeCount++
      layer.life[idx]=ttl
    }else if(layer.coords[j+1]<=layer.floors[idx]){
      layer.activeCount++
    }
    layer.coords[j]=x;layer.coords[j+1]=y;layer.coords[j+2]=z
    layer.floors[idx]=floor
    layer.speeds[j]=vx;layer.speeds[j+1]=vy;layer.speeds[j+2]=vz
    layer.posDirty=true
    if(layer.cols&&col){
      layer.cols[j]=col.r;layer.cols[j+1]=col.g;layer.cols[j+2]=col.b
      layer.colorDirty=true
    }
  }
  const lastPickups=new WeakMap()
  return (drivers,dt)=>{
    const now=performance.now()*.001
    for(const d of drivers){
      if(d.boostPickup&&lastPickups.get(d)!==d.boostPickup.time){
        lastPickups.set(d,d.boostPickup.time)
        for(let i=0;i<20;i++){
          const ang=i/20*PI*2+Math.random()*.2,spd=3.5+Math.random()*5.5
          const col=!d.i?(boostSpec?.style==='rainbow'?tmpCol.setHSL((now*.55+i/20)%1,.95,.62):playerParticleCol):rivalParticleCol
          emit(boostTrail,d.x+cos(ang)*.9,d.deck+d.y+.45,d.z+sin(ang)*.9,d.deck,cos(ang)*spd,2.2+Math.random()*3.2,sin(ang)*spd,col)
        }
      }
      if(!d.air&&!d.finish&&(Math.abs(d.v)>3||(d.wheelSlip||0)>.15)){
        const slipBoost=(d.wheelSlip||0)*140
        const amount=dt*Math.min(480,Math.abs(d.v)*3.4+Math.abs(d.side)*24+d.handbrake*170+slipBoost)
        for(let i=Math.random();i<amount;i++){
          const side=(Math.random()>.5?1:-1)+Math.random()*.3-.15
          const kick=Math.random()*Math.abs(d.v)*(.18+d.handbrake*.18+(d.wheelSlip||0)*.22)
          const px=d.x+cos(d.yaw)*side-sin(d.yaw)*1.75
          const pz=d.z+sin(d.yaw)*side+cos(d.yaw)*1.75
          const py=d.deck+d.y+.12
          const vx=Math.random()*3.6-1.8-sin(d.yaw)*kick
          const vy=Math.random()*(1.25+Math.min(1.2,Math.abs(d.side)*.2+(d.wheelSlip||0)*.8))
          const vz=Math.random()*3.6-1.8+cos(d.yaw)*kick
          if(Math.random()<.68)emit(plume,px,py,pz,d.deck,vx,vy,vz)
          else emit(grit,px,py,pz,d.deck,vx*1.15,vy*1.35,vz*1.15)
        }
      }
      if(!d.air&&!d.finish&&d.y<=.06&&d.wheelSlipRatio){
        const cy=cos(d.yaw),sy=sin(d.yaw),spd=Math.abs(d.v)
        for(let w=0;w<4;w++){
          const slipW=d.wheelSlipRatio[w]
          const isRear=w>=2
          const smokeEmit=slipW>.32&&(spd>2||Math.abs(d.wheelRpm?.[w]||0)>60)
          const sprayEmit=isRear&&wetAmt>.35&&spd>12
          if(!smokeEmit&&!sprayEmit)continue
          const sx=w%2===0?-1:1,fz=isRear?1:-1
          const ox=sx*1.032,oz=fz*1.47
          const wx=d.x+cy*ox-sy*oz
          const wz=d.z+sy*ox+cy*oz
          const wy=d.deck+d.y+.14
          if(smokeEmit){
            const sAmt=dt*Math.min(200,(slipW-.32)*180)
            for(let i=Math.random();i<sAmt;i++){
              const out=sx*(.4+Math.random()*.8)
              const back=1.5+Math.random()*2.5
              const vx=cy*out-sy*back+(Math.random()-.5)*1.2
              const vz=sy*out+cy*back+(Math.random()-.5)*1.2
              const vy=.6+Math.random()*1.0
              emit(tireSmoke,wx+(Math.random()-.5)*.28,wy,wz+(Math.random()-.5)*.28,d.deck,vx,vy,vz,null,.85+Math.random()*.65)
            }
          }
          if(sprayEmit){
            const wAmt=dt*Math.min(90,wetAmt*(spd-10)*3.2)
            for(let i=Math.random();i<wAmt;i++){
              const out=sx*(.3+Math.random()*.7)
              const back=2.2+Math.random()*3.0
              const vx=cy*out-sy*back+(Math.random()-.5)*1.0
              const vz=sy*out+cy*back+(Math.random()-.5)*1.0
              const vy=.8+Math.random()*1.1
              emit(tireSmoke,wx+(Math.random()-.5)*.25,wy+.06,wz+(Math.random()-.5)*.25,d.deck,vx,vy,vz,null,.55+Math.random()*.4)
            }
          }
        }
      }
      if(!d.air&&d.landing>.22){
        const burst=Math.round(d.landing*26)
        for(let i=0;i<burst;i++){
          const ang=Math.random()*PI*2,spd=1.8+Math.random()*4.5
          emit(plume,d.x+cos(ang)*1.2,d.deck+.14,d.z+sin(ang)*1.2,d.deck,cos(ang)*spd,.8+Math.random()*1.4,sin(ang)*spd)
        }
      }
      if(d.boosting&&!d.finish){
        const burst=Math.max(1,Math.round(dt*240))
        const isRainbow=!d.i&&boostSpec?.style==='rainbow'
        for(let i=0;i<burst;i++){
          const side=(Math.random()>.5?1:-1)*(.62+Math.random()*.2)
          const px=d.x+cos(d.yaw)*side-sin(d.yaw)*2.55
          const pz=d.z+sin(d.yaw)*side+cos(d.yaw)*2.55
          const py=d.deck+d.y+.52+(Math.random()-.5)*.14
          const exhaust=16+Math.random()*10
          const vx=-sin(d.yaw)*exhaust+(Math.random()-.5)*2.4
          const vz=cos(d.yaw)*exhaust+(Math.random()-.5)*2.4
          const vy=(Math.random()-.25)*1.4
          if(Math.random()<.55){
            const col=isRainbow?tmpCol.setHSL((now*.55+Math.random()*.18)%1,.95,.62):(d.i?rivalParticleCol:playerParticleCol)
            emit(boostTrail,px,py,pz,d.deck,vx,vy,vz,col)
          }else{
            emit(plume,px,py,pz,d.deck,vx,vy,vz)
          }
        }
      }
    }
    stepLayer(plume,dt)
    stepLayer(grit,dt)
    stepLayer(boostTrail,dt)
    stepLayer(tireSmoke,dt)
  }
}

function studioEnvironment(renderer){
  const c=document.createElement('canvas');c.width=1024;c.height=512
  const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,0,512)
  for(const [s,col] of [[0,'#0c0f15'],[.35,'#171b24'],[.52,'#222630'],[.75,'#111318'],[1,'#090a0d']])g.addColorStop(s,col)
  ctx.fillStyle=g;ctx.fillRect(0,0,1024,512)
  ctx.fillStyle='#ffffff';ctx.fillRect(140,68,260,34);ctx.fillRect(620,68,260,34)
  ctx.fillStyle='#a8c8ff';ctx.fillRect(420,165,180,26)
  ctx.fillStyle='#ff7b47';ctx.fillRect(40,265,120,16)
  const tex=new T.CanvasTexture(c);tex.mapping=T.EquirectangularReflectionMapping;tex.colorSpace=T.SRGBColorSpace
  const pmrem=new T.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const rt=pmrem.fromEquirectangular(tex)
  rt.userData=Object.assign(rt.userData||{},{shared:true})
  rt.texture.userData=Object.assign(rt.texture.userData||{},{shared:true})
  tex.dispose();pmrem.dispose()
  return rt
}

function garageLookKey(spec,look){
  const isStr=typeof look==='string'
  const decal=isStr?null:look?.decal
  const tires=isStr?null:look?.tires
  const boost=isStr?null:look?.boost
  return `${spec?.id||spec?.number||''}|${spec?.style||''}|${decal?.pattern||'twin'}|${tires?.rimStyle||'stock'}|${tires?.wall?1:0}|${boost?.style||'jet'}`
}

function disposeCarResources(car,scene){
  if(!car)return
  const trash=new Set()
  for(const node of [car.root,car.shade]){
    if(!node)continue
    node.traverse(o=>{
      if(o.geometry&&!o.geometry.userData?.shared)trash.add(o.geometry)
      if(o.material){
        const mats=Array.isArray(o.material)?o.material:[o.material]
        for(const mat of mats){
          if(!mat||mat.userData?.shared)continue
          trash.add(mat)
          for(const key of ['map','normalMap','bumpMap','roughnessMap','emissiveMap']){
            const tex=mat[key]
            if(tex&&!tex.userData?.shared)trash.add(tex)
          }
        }
      }
    })
    if(scene)scene.remove(node)
  }
  for(const r of trash)if(r&&!r.userData?.shared)r.dispose()
}

export class View{
  constructor(canvas){
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.toneMapping=T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure=1.06
    this.camera=new T.PerspectiveCamera(59,1,.08,2650)
    this.camLag=0;this.camLat=0
    this.garageOrbit={yaw:1,pitch:.12,lastDrag:-10}
    this._studioEnvRT=null
    this._inGarage=false
    this._garageViewW=0;this._garageViewH=0;this._garageViewBoost=null
    this._composerSamples=4
    this._composerW=0;this._composerH=0;this._composerDpr=0
    this._camState={heading:0,camLag:0,camLat:0,jitter:0}
    this._camPose={position:[0,0,0],rotation:[0,0,0],fov:57}
    try{
      const rt=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4})
      this.composer=new EffectComposer(this.renderer,rt)
      this.renderPass=new RenderPass(new T.Scene(),this.camera)
      this.bloomPass=new UnrealBloomPass(new T.Vector2(1,1),.22,.35,1.55)
      this.outputPass=new OutputPass()
      this.composer.addPass(this.renderPass)
      this.composer.addPass(this.bloomPass)
      this.composer.addPass(this.outputPass)
    }catch(e){
      console.warn('Composer fallback to direct rendering',e)
      this.composer=null
    }
    this.resize()
  }
  resize(quality=this.quality||'High'){
    const qualityChanged=this.quality!==quality
    this.quality=quality
    const dpr=Math.min(devicePixelRatio,quality==='High'?1.65:1)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(innerWidth,innerHeight,false)
    this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix()
    this.renderer.shadowMap.enabled=quality!=='Low'
    if(qualityChanged&&this.sun?.shadow){
      const shadowSize=quality==='High'?2048:1024
      if(this.sun.shadow.mapSize.x!==shadowSize||this.sun.shadow.mapSize.y!==shadowSize){
        this.sun.shadow.mapSize.setScalar(shadowSize)
        if(this.sun.shadow.map){
          this.sun.shadow.map.dispose()
          this.sun.shadow.map=null
        }
      }
    }
    if(this.composer){
      const targetSamples=quality==='High'?4:2
      let resetComposer=false
      if(quality!=='Low'&&this._composerSamples!==targetSamples){
        this._composerSamples=targetSamples
        const rw=Math.max(1,Math.floor(innerWidth*dpr))
        const rh=Math.max(1,Math.floor(innerHeight*dpr))
        this.composer.reset(new T.WebGLRenderTarget(rw,rh,{type:T.HalfFloatType,samples:targetSamples}))
        resetComposer=true
      }
      if(resetComposer||this._composerW!==innerWidth||this._composerH!==innerHeight||this._composerDpr!==dpr){
        this._composerW=innerWidth;this._composerH=innerHeight;this._composerDpr=dpr
        this.composer._pixelRatio=dpr
        this.composer.setSize(innerWidth,innerHeight)
        this.bloomPass.setSize(Math.max(1,Math.floor(innerWidth*.5)),Math.max(1,Math.floor(innerHeight*.5)))
      }
      this.bloomPass.enabled=quality!=='Low'
      this.bloomPass.strength=quality==='High'?.22:.16
    }
    this._garageViewW=0;this._garageViewH=0
  }
  renderScene(){
    if(this.composer&&this.quality!=='Low'){
      this.renderPass.scene=this.scene
      this.composer.render()
    }else{
      this.renderer.render(this.scene,this.camera)
    }
  }
  clear(){
    if(!this.scene)return
    const trash=new Set()
    if(this.scene.environment&&!this.scene.environment.userData?.shared)trash.add(this.scene.environment)
    const envRT=this.scene.userData?.envRT
    if(envRT&&!envRT.userData?.shared)trash.add(envRT)
    this.scene.traverse(o=>{
      if(o.geometry&&!o.geometry.userData?.shared)trash.add(o.geometry)
      if(o.material){
        const mats=Array.isArray(o.material)?o.material:[o.material]
        for(const mat of mats){
          if(!mat||mat.userData?.shared)continue
          trash.add(mat)
          for(const key of ['map','normalMap','bumpMap','roughnessMap','emissiveMap']){
            const tex=mat[key]
            if(tex&&!tex.userData?.shared)trash.add(tex)
          }
        }
      }
      if(o.shadow&&!o.shadow.userData?.shared)o.shadow.dispose()
      if(o.isInstancedMesh)o.dispose()
    })
    for(const r of trash)if(r&&!r.userData?.shared)r.dispose()
    this.scene=null;this.cars=null;this.ghost=null;this.preview=null;this.moving=null;this.boostPads=null;this.chips=null;this.dust=null;this.traces=null;this.headlight=null;this.beams=null;this.jetLight=null;this.garageJetLight=null;this.waterMap=null;this.earthBeacons=null;this.sunOffset=null;this.boostPreview=false;this.boostSpec=null
    this._inGarage=false;this._garageViewW=0;this._garageViewH=0;this._garageViewBoost=null
  }
  makeScene(withSky=true,planet=null,trackId=0){
    this.clear()
    const p=planet||getPlanet('moon'),v=earthVisualsFor(p,trackId)
    const scene=this.scene=new T.Scene()
    scene.background=new T.Color(withSky?v.bg:0x0a0c11)
    if(withSky)this.sky=stars(scene,this.renderer,p,trackId)
    else this.sky=null
    scene.add(new T.HemisphereLight(withSky?v.hemiSky:0x8da6cf,withSky?v.hemiGround:0x23262e,withSky?v.hemiIntensity:.55))
    const sun=this.sun=new T.DirectionalLight(0xfff6ea,withSky?5.4:3.6)
    sun.castShadow=true
    sun.shadow.mapSize.setScalar(this.quality==='High'?2048:1024)
    const span=withSky?(this.quality==='High'?56:44):5.5
    Object.assign(sun.shadow.camera,{top:span,bottom:-span,left:-span,right:span,near:1,far:220})
    sun.shadow.normalBias=withSky?.035:.022;sun.shadow.bias=withSky?-.0004:-.0002;sun.shadow.radius=2.5
    scene.add(sun,sun.target)
    return scene
  }
  dragGarage(dx,dy){
    this.garageOrbit.yaw-=dx*.009
    this.garageOrbit.pitch=clamp(this.garageOrbit.pitch+dy*.006,-.25,.55)
    this.garageOrbit.lastDrag=performance.now()*.001
  }
  _syncGarageJetLight(previewBoost){
    if(!this.scene)return
    if(previewBoost){
      if(!this.garageJetLight){
        this.garageJetLight=new T.PointLight(this.boostSpec?.light||0x66ccff,22,14,1.4)
        this.garageJetLight.position.set(0,.75,3.3)
        this.scene.add(this.garageJetLight)
      }else{
        this.garageJetLight.visible=true
        this.garageJetLight.color.set(this.boostSpec?.light||0x66ccff)
        this.garageJetLight.intensity=22
      }
    }else if(this.garageJetLight){
      this.garageJetLight.visible=false
    }
  }
  garage(spec,look,previewBoost=false){
    const prevBoost=this.boostPreview
    if(this._inGarage&&this.scene&&this.preview){
      this.boostPreview=previewBoost;this.boostSpec=look?.boost||null
      if(previewBoost&&!prevBoost){
        this.garageOrbit.yaw=PI-.42
        this.garageOrbit.pitch=.04
        this.garageOrbit.lastDrag=-10
      }
      this.setGarageLook(spec,look)
      this._syncGarageJetLight(previewBoost)
      if(previewBoost)this.preview.animateBoost(.92,performance.now()*.001)
      else this.preview.animateBoost(0)
      return
    }
    const scene=this.makeScene(false)
    this._inGarage=true
    this.boostPreview=previewBoost;this.boostSpec=look?.boost||null
    this.garageOrbit.lastDrag=-10
    if(previewBoost){
      this.garageOrbit.yaw=PI-.42
      this.garageOrbit.pitch=.04
    }
    scene.fog=new T.FogExp2(0x0a0c11,.032)
    if(!this._studioEnvRT)this._studioEnvRT=studioEnvironment(this.renderer)
    scene.environment=this._studioEnvRT.texture
    scene.environmentIntensity=.95
    const car=vehicle(spec,look,spec.number)
    scene.add(car.root,car.shade)
    car.shade.position.y=.016
    const floor=mesh(scene,new T.CylinderGeometry(5.8,5.8,.2,96),metal(0x20232a,.58,.3),0,-.1,0)
    floor.castShadow=false
    const studio=mesh(scene,new T.CircleGeometry(36,64),metal(0x111318,.22,.78),0,-.005,0)
    studio.rotation.x=-PI/2;studio.castShadow=false
    const ring=mesh(scene,new T.RingGeometry(3.32,3.37,96),new T.MeshBasicMaterial({color:new T.Color(2.2,.52,.14),toneMapped:false}),0,.01,0)
    ring.rotation.x=-PI/2
    const rim=new T.DirectionalLight(0x7fb4ff,1.9)
    rim.position.set(-5,4,6)
    scene.add(rim)
    this._syncGarageJetLight(previewBoost)
    if(previewBoost)car.animateBoost(.92,0)
    this.sun.position.set(5,8,-5)
    this.preview=car
    this._garageViewW=0;this._garageViewH=0
  }
  setGarageLook(spec,look){
    if(!this.scene||!this.preview){
      this.garage(spec,look,this.boostPreview)
      return
    }
    this.boostSpec=look?.boost||null
    const old=this.preview
    const nextKey=garageLookKey(spec,look)
    if(old.lookKey===nextKey&&typeof old.applyLook==='function'){
      old.applyLook(look)
      if(this.garageJetLight&&this.boostPreview){
        this.garageJetLight.color.set(this.boostSpec?.light||0x66ccff)
      }
      return
    }
    disposeCarResources(old,this.scene)
    const car=vehicle(spec,look,spec.number)
    car.shade.position.y=.016
    this.scene.add(car.root,car.shade)
    if(this.boostPreview)car.animateBoost(.92,performance.now()*.001)
    if(this.garageJetLight&&this.boostPreview){
      this.garageJetLight.color.set(this.boostSpec?.light||0x66ccff)
    }
    this.preview=car
  }
  displayGarage(time){
    const camera=this.camera
    const w=innerWidth,h=Math.max(1,innerHeight)
    const aspect=w/h
    const r=w<740?8.2:aspect<1.1?7.6:5.9
    if(this.boostPreview&&this.preview){
      this.preview.animateBoost(.92+.08*sin(time*7),time)
      if(this.garageJetLight){
        this.garageJetLight.intensity=22+6*sin(time*13)
        if(this.boostSpec?.style==='rainbow')this.garageJetLight.color.setHSL((time*.55)%1,.95,.6)
      }
    }
    if(time-this.garageOrbit.lastDrag>2.5){
      if(!this.boostPreview)this.garageOrbit.yaw+=.003
      else{
        const swayAng=PI-.42+.38*sin(time*.34)
        this.garageOrbit.yaw+=Math.atan2(sin(swayAng-this.garageOrbit.yaw),cos(swayAng-this.garageOrbit.yaw))*.04
      }
    }
    const ang=this.garageOrbit.yaw
    camera.position.set(r*sin(ang),(this.boostPreview?1.95:2.1)+this.garageOrbit.pitch*3.0,-r*cos(ang))
    camera.lookAt(0,this.boostPreview?.68:.74,this.boostPreview?.55:0)
    if(w!==this._garageViewW||h!==this._garageViewH||this.boostPreview!==this._garageViewBoost){
      this._garageViewW=w;this._garageViewH=h;this._garageViewBoost=this.boostPreview
      camera.fov=aspect<1.1?45:41
      const offX=w<740?0:-w*(aspect<1.1?.085:.16)
      const offY=w<740?h*.19:aspect<1.1?-h*.05:0
      camera.setViewOffset(w,h,offX,offY,w,h)
    }
    this.renderScene()
  }
  load(race,look){
    const planet=race.planet||getPlanet('moon'),t=race.track,v=earthVisualsFor(planet,t.id)
    const scene=this.makeScene(true,planet,t.id)
    this.boostPreview=false;this.boostSpec=look?.boost||null
    this.camera.clearViewOffset()
    scene.fog=v.fog?new T.FogExp2(v.fog.color,v.fog.density):null
    scene.environmentIntensity=.72
    const trackHex=[0xfff6ea,0xffe2be,0xeaf2ff,0xffc896,0xd6ebff,0xebe6ff,0xd9d6ff,0xffb88c,0xc9e4ff][t.id]
    if(v.sunColor==null)this.sun.color.setHex(trackHex)
    else if(planet.id==='earth')this.sun.color.setHex(v.sunColor)
    else this.sun.color.setHex(trackHex).lerp(new T.Color(v.sunColor),.72)
    this.sun.intensity=v.sunIntensity??([5.4,5.1,4.8,4.9,4.7,4.6,4.5,4.45,4.4][t.id]*(v.sunIntensityMul||1))
    this.sky.rotation.y=[0,.51,-.14,1.18,2.05,-.92,1.62,-1.74,2.78][t.id]
    const sunOff=this.sunOffset=v.sunPos||[62,sunY[t.id],32]
    const sunVector=new T.Vector3(sunOff[0],sunOff[1],sunOff[2])
    this.sky.getObjectByName('solarDisc').position.copy(sunVector).normalize().multiplyScalar(1470).applyAxisAngle(new T.Vector3(0,1,0),-this.sky.rotation.y)
    const rock=terrain(scene,t,planet)
    this.waterMap=rock.waterMap||null
    this.moving=road(scene,t,rock,planet)
    this.boostPads=boostMarkers(scene,t)
    if(planet.id==='earth')this.earthBeacons=earthOutposts(scene,t,rock)?.beacons||[]
    else{outposts(scene,t,rock,planet);this.earthBeacons=[]}
    const platePool=['04','18','33','12','55','64'].filter(n=>n!==race.drivers[0].model.number)
    this.cars=race.drivers.map((d,i)=>{
      const plate=i===0?d.model.number:(platePool[i-1]||String(10+i))
      const car=vehicle(d.model,[look,'#f39a25','#468cec','#bf2544','#22c58b','#a855f7'][i]||'#e5e7eb',plate)
      car.setSurfaceProfile?.(race.surface)
      scene.add(car.root,car.shade)
      return car
    })
    if(race.mode==='trial'){
      this.ghost=vehicle(race.drivers[0].model,'#38d9ff','PB',{ghost:true})
      this.ghost.root.visible=false
      scene.add(this.ghost.root)
    }
    const headlight=this.headlight=new T.SpotLight(0xf3f7ff,22,78,.56,.65,1.3)
    scene.add(headlight,headlight.target)
    this.jetLight=new T.PointLight(this.boostSpec?.light||0x66ccff,0,24,1.4)
    scene.add(this.jetLight)
    const beamGeo=new T.ConeGeometry(.85,9,18,1,true)
    beamGeo.translate(0,-4.5,0);beamGeo.rotateX(PI/2)
    const beamC=document.createElement('canvas');beamC.width=32;beamC.height=128
    const bCtx=beamC.getContext('2d'),bGrad=bCtx.createLinearGradient(0,0,0,128)
    bGrad.addColorStop(0,'rgba(220,238,255,0.85)');bGrad.addColorStop(.28,'rgba(220,238,255,0.38)');bGrad.addColorStop(1,'rgba(220,238,255,0)')
    bCtx.fillStyle=bGrad;bCtx.fillRect(0,0,32,128)
    const beamMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(beamC),transparent:true,opacity:.036,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
    this.beams=[-1,1].map(k=>{
      const m=new T.Mesh(beamGeo,beamMat)
      m.position.set(k*.703,.76,-2.45)
      this.cars[0].body.add(m)
      return m
    })
    this.traces=tireMarks(scene,t,race.surface)
    this.dust=particles(scene,this.boostSpec,planet,t.id,race.surface)
    this.chips=debris(scene,planet.gravity)
    this.heading=race.drivers[0].yaw
    this.camLag=0;this.camLat=0
  }
  draw(race,dt,mode,lookBack=false){
    const d=race.drivers[0],t=race.track,c=this.camera
    const cars=this.cars
    for(let i=0;i<cars.length;i++){
      const car=cars[i],drv=race.drivers[i]
      const vis=i===0?true:(!drv.finish||race.time-drv.finish<4.2)
      car.root.visible=vis
      car.shade.visible=vis
      car.update(drv)
    }
    if(this.ghost){
      const gp=race.ghostPose
      if(gp){
        this.ghost.root.visible=true
        this.ghost.root.position.set(gp.x,gp.y,gp.z)
        this.ghost.root.rotation.set(0,-gp.yaw,0,'YXZ')
      }else this.ghost.root.visible=false
    }
    if(this.headlight){
      const on=this.quality!=='Low'&&d.zones.front<.75
      this.headlight.visible=on
      for(let i=0;i<this.beams.length;i++)this.beams[i].visible=on&&mode!==2
      if(on){
        const sy=sin(d.yaw),cy=cos(d.yaw),sp=d.air?d.pitch:Math.atan(d.grade)+d.pitch*.7
        this.headlight.position.set(d.x+sy*2.35,d.deck+d.y+.82+(d.heave||0),d.z-cy*2.35)
        this.headlight.target.position.set(d.x+sy*26,d.deck+d.y+.4+Math.sin(sp)*22,d.z-cy*26)
      }
    }
    if(this.jetLight){
      const flame=d.boostFlame||0
      const active=this.quality!=='Low'&&flame>.01
      this.jetLight.visible=active
      if(active){
        const sy=sin(d.yaw),cy=cos(d.yaw)
        this.jetLight.position.set(d.x-sy*3.1,d.deck+d.y+.72+(d.heave||0),d.z+cy*3.1)
        this.jetLight.intensity=flame*(32+Math.random()*10)
        if(this.boostSpec?.style==='rainbow')this.jetLight.color.setHSL((performance.now()*.0006)%1,.95,.6)
      }
    }
    for(let i=0;i<this.moving.length;i++){
      const {g,h}=this.moving[i]
      const p=t.at(h.s,hazardLane(h,race.time))
      g.position.set(p.x,t.height(h.s),p.z)
    }
    const nowS=performance.now()*.001
    this.boostPads?.(race.boostPads,nowS)
    if(this.waterMap){
      this.waterMap.offset.x=(this.waterMap.offset.x+dt*.022)%1
      this.waterMap.offset.y=(this.waterMap.offset.y+dt*.014)%1
    }
    if(this.earthBeacons?.length){
      for(let i=0;i<this.earthBeacons.length;i++){
        this.earthBeacons[i].visible=((nowS*1.3+i*.41)%1)<.65
      }
    }
    this.traces(race.drivers,race.time)
    this.dust(race.drivers,dt)
    this.chips(race.drivers,dt)
    const speed=roadSpeed(d)
    const flame=d.boostFlame||0
    const jolt=d.impact*.045+d.landing*.018+d.scrape*.007+flame*.008+(!d.air?clamp((speed-18)/35,0,1)*.0045:0)
    const jitter=jolt*(Math.random()-.5)
    if(mode!==2){
      const slipTrack=Math.max(d.handbrake*.82,clamp(Math.abs(d.slip)*1.25,0,.72))
      const targetHeading=d.air?d.yaw+Math.atan2(d.side,d.v):d.yaw-d.slip*slipTrack
      const delta=targetHeading-this.heading
      this.heading+=Math.atan2(sin(delta),cos(delta))*(1-Math.exp(-dt*6))
      const targetLag=clamp(d.throttle*.55-(d.braking?.65:0)+flame*.85,-.65,1.4)
      this.camLag+=(targetLag-this.camLag)*(1-Math.exp(-dt*5.5))
      const targetLat=clamp(-d.side*.09,-1.1,1.1)
      this.camLat+=(targetLat-this.camLat)*(1-Math.exp(-dt*4.5))
    }
    const cs=this._camState
    cs.heading=this.heading;cs.camLag=this.camLag;cs.camLat=this.camLat;cs.jitter=jitter
    const pose=cameraPoseInto(this._camPose,d,t,mode,cs,lookBack)
    c.position.set(pose.position[0],pose.position[1],pose.position[2])
    if(Math.abs(c.fov-pose.fov)>1e-4){
      c.fov=pose.fov
      c.updateProjectionMatrix()
    }
    c.rotation.set(pose.rotation[0],pose.rotation[1],pose.rotation[2],'YXZ')
    this.sky.position.copy(c.position)
    const so=this.sunOffset
    const sx=so?so[0]:62,sy=so?so[1]:sunY[t.id],sz=so?so[2]:32
    this.sun.position.set(d.x+sx,d.deck+sy,d.z+sz)
    this.sun.target.position.set(d.x,d.deck,d.z)
    this.renderScene()
  }
}

function cameraPoseInto(out,d,t,mode,camState={},lookBack=false){
  const speed=roadSpeed(d),flame=d.boostFlame||0,jitter=camState.jitter||0
  const narrow=typeof innerWidth!=='undefined'&&typeof innerHeight!=='undefined'&&innerWidth<innerHeight
  const pos=out.position,rot=out.rotation
  if(mode===2){
    const cowlY=(d.model.cowlY||1.70)+(d.heave||0)
    const pitchBase=d.air||d.y>0?d.pitch:Math.atan(d.grade)+d.pitch*.65
    const sy=sin(d.yaw),cy=cos(d.yaw)
    out.fov=(narrow?74:58)+speed*.15+flame*7.5
    if(lookBack){
      const rearZ=.85
      pos[0]=d.x-sy*rearZ
      pos[1]=d.deck+d.y+.02+cowlY+.14-Math.sin(pitchBase)*rearZ+jitter*.5
      pos[2]=d.z+cy*rearZ
      rot[0]=-pitchBase-.08+jitter
      rot[1]=-d.yaw+PI
      rot[2]=-(d.air?d.roll:d.roll*.45)
      return out
    }
    const cowlZ=-.72
    pos[0]=d.x-sy*cowlZ
    pos[1]=d.deck+d.y+.02+cowlY-Math.sin(pitchBase)*cowlZ+jitter*.5
    pos[2]=d.z+cy*cowlZ
    rot[0]=pitchBase-.115+jitter
    rot[1]=-d.yaw
    rot[2]=d.air?d.roll:d.roll*.45
    return out
  }
  const a=camState.heading??d.yaw
  const camLag=camState.camLag||0,camLat=camState.camLat||0
  const dist=CAM_DIST[mode]+speed*.034+camLag
  const grade=Math.atan(d.grade)*Math.cos(d.yaw-t.at(d.s).yaw)
  const kick=d.lastHit?d.impact*(d.lastHit.nx*cos(a)+d.lastHit.nz*sin(a)):0
  const baseH=CAM_HEIGHT[mode],basePitch=CAM_PITCH[mode]
  const dirSign=lookBack?1:-1
  const lift=d.deck+baseH+d.y*.82+dirSign*dist*grade*.76
  const sinA=sin(a),cosA=cos(a)
  pos[0]=d.x+dirSign*sinA*dist+cosA*camLat+kick*cosA*.29
  pos[1]=lift+jitter+d.landing*.09
  pos[2]=d.z-dirSign*cosA*dist+sinA*camLat+kick*sinA*.29
  rot[0]=basePitch+(d.air?-.026:-dirSign*grade*.73)+jitter
  rot[1]=lookBack?-a+PI:-a
  rot[2]=(lookBack?1:-1)*(d.roll*.12-kick*.041)
  out.fov=(narrow?74:57)+speed*.17+flame*7.5
  return out
}

export function cameraPose(d,t,mode,camState={},lookBack=false){
  return cameraPoseInto({position:[0,0,0],rotation:[0,0,0],fov:57},d,t,mode,camState,lookBack)
}
