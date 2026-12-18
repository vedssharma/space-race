import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mesh,metal,box,batch} from './vehicle'
import {clamp,rampRise} from './race'
import {boostPadRespawn} from './boost.js'
import {terrainHeight} from './tracks.js'
import {getPlanet} from './planets.js'
import {earthLocations,earthVisualsFor,cityBuildingTexture} from './earthThemes.js'
import {cityGroundTexture,buildCityDistricts} from './cityBuilder.js'
export {cityBuildingTexture}
import launch from './assets/launch.png'
import lunarDiffuse from './assets/moon_02_diff_1k.jpg'
import lunarNormals from './assets/moon_02_nor_gl_1k.jpg'

function lunarMap(url,scale=1){
  const tex=new T.TextureLoader().load(url)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.repeat.set(scale,scale);tex.anisotropy=8
  if(url===lunarDiffuse)tex.colorSpace=T.SRGBColorSpace
  return tex
}

const {sin,cos,abs,max,min,hypot,floor,PI}=Math
function rng(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
const rand=rng(932)
const values=Float32Array.from({length:65536},()=>rand()-.5)
function noise(x,y,mask=255){
  const a=floor(x),b=floor(y)
  let u=x-a,v=y-b;u*=u*(3-2*u);v*=v*(3-2*v)
  const ix=a&mask,jx=(a+1)&mask,iy=(b&mask)*256,jy=((b+1)&mask)*256
  return (values[ix+iy]*(1-u)+values[jx+iy]*u)*(1-v)+(values[ix+jy]*(1-u)+values[jx+jy]*u)*v
}
function texture(w,h,paint){
  const c=document.createElement('canvas');c.width=w;c.height=h
  paint(c.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(c)
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
  return tex
}
function dust(rough){
  return texture(1024,1024,(ctx,w,h)=>{
    const data=ctx.createImageData(w,h),pixels=data.data
    const rData=rough?ctx.createImageData(w,h):null,rPix=rData?.data
    for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4){
      const fine=noise(x/4,y/4)*19+noise(x/16,y/16,63)*12
      const broad=noise(x/64,y/64,15)*32+noise(x/16,y/16,63)*19
      let tint=117+broad*.67+fine+(rand()-.5)*47
      const stripe=noise(x/3,y/128,7)*18+noise(x/13,y/128,7)*15
      const rut=abs(((x+sin(y*PI/512)*8+34)%175)-87)
      const tread=sin(y*.79+abs(rut-43)*.42+sin(x))>0
      const inRut=abs(rut-43)<9
      tint+=stripe+(inRut?(tread?-24:-12):abs(rut-43)<12?6:0)-max(0,abs(x-512)-435)*.41
      pixels[j]=tint;pixels[j+1]=tint*.984;pixels[j+2]=tint*.983;pixels[j+3]=255
      if(rPix){
        // Compacted tire ruts catch low-angle sunlight; loose shoulders stay powdery matte.
        const shoulder=clamp((abs(x-512)-390)/95,0,1)
        const roughVal=clamp((inRut?172:218)+shoulder*34+(rand()-.5)*18,155,254)
        rPix[j]=rPix[j+1]=rPix[j+2]=roughVal;rPix[j+3]=255
      }
    }
    ctx.putImageData(rData||data,0,0)
    if(!rough){
      for(let i=0;i<5400;i++){
        const x=rand()*w,y=rand()*h,r=rand()**4*2.4+.4
        ctx.fillStyle='#11121b77';ctx.beginPath();ctx.ellipse(x-r*.6,y+r*.3,r*1.4,r*.72,-.45,0,2*PI);ctx.fill()
        ctx.fillStyle=rand()>.5?'#d6d2cb99':'#a6a5a188';ctx.beginPath();ctx.arc(x,y,r*.76,0,PI*2);ctx.fill()
      }
    }
  })
}
function earthGroundTexture(){
  return texture(512,512,(ctx,w,h)=>{
    const data=ctx.createImageData(w,h),px=data.data
    for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4){
      const n=210+noise(x/5,y/5)*24+noise(x/20,y/20,63)*16+(rand()-.5)*22
      px[j]=px[j+1]=px[j+2]=clamp(n,145,252);px[j+3]=255
    }
    ctx.putImageData(data,0,0)
  })
}
function earthAsphaltTexture(laneStyle='yellow'){
  return texture(512,1024,(ctx,w,h)=>{
    const data=ctx.createImageData(w,h),px=data.data
    for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4){
      const agg=noise(x/2,y/2)*14+(rand()-.5)*18
      const rut=abs(x-w*.32)<36||abs(x-w*.68)<36?-9:0
      const v=clamp(54+agg+rut,28,88)
      px[j]=v;px[j+1]=v+1;px[j+2]=v+4;px[j+3]=255
    }
    ctx.putImageData(data,0,0)
    // Shoulder white stripes
    ctx.fillStyle=laneStyle==='neon'?'#42e8ff':'#edeae0'
    ctx.fillRect(16,0,10,h);ctx.fillRect(w-26,0,10,h)
    // Center lane marking
    if(laneStyle==='yellow'){
      ctx.fillStyle='#f0b429'
      ctx.fillRect(w/2-9,0,5,h);ctx.fillRect(w/2+4,0,5,h)
    }else if(laneStyle==='white'||laneStyle==='desert'){
      ctx.fillStyle=laneStyle==='desert'?'#f7d06b':'#f2f4f7'
      for(let y=24;y<h;y+=128)ctx.fillRect(w/2-5,y,10,64)
    }else if(laneStyle==='neon'){
      ctx.fillStyle='#3be8ff'
      for(let y=20;y<h;y+=112)ctx.fillRect(w/2-5,y,10,58)
    }
  })
}
function mergeParts(parts,keepUv=false){
  const geos=[],mat=new T.Matrix4(),q=new T.Quaternion(),euler=new T.Euler(),pos=new T.Vector3(),scl=new T.Vector3()
  for(const p of parts){
    const g=p.geo.index?p.geo.toNonIndexed():p.geo.clone()
    euler.set(p.rx||0,p.ry||0,p.rz||0);q.setFromEuler(euler)
    pos.set(p.x||0,p.y||0,p.z||0);scl.set(p.sx??1,p.sy??1,p.sz??1)
    mat.compose(pos,q,scl);g.applyMatrix4(mat)
    if(!g.attributes.normal)g.computeVertexNormals()
    const count=g.attributes.position.count
    if(keepUv){
      if(!g.attributes.uv)g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(count*2),2))
      else if(p.uvRect){
        const [u0,v0,u1,v1]=p.uvRect,uv=g.attributes.uv
        for(let i=0;i<count;i++)uv.setXY(i,u0+uv.getX(i)*(u1-u0),v0+uv.getY(i)*(v1-v0))
      }else if(p.uvScale){
        const [su,sv]=p.uvScale,uv=g.attributes.uv
        for(let i=0;i<count;i++)uv.setXY(i,uv.getX(i)*su,uv.getY(i)*sv)
      }
    }else if(g.attributes.uv){
      g.deleteAttribute('uv')
    }
    const colArr=new Float32Array(count*3)
    if(typeof p.color==='function'){
      const pAttr=g.attributes.position
      for(let i=0;i<count;i++){
        const [r,gr,b]=p.color(pAttr.getX(i),pAttr.getY(i),pAttr.getZ(i))
        colArr[i*3]=r;colArr[i*3+1]=gr;colArr[i*3+2]=b
      }
    }else{
      const [r,gr,b]=p.color||[1,1,1]
      for(let i=0;i<count;i++){colArr[i*3]=r;colArr[i*3+1]=gr;colArr[i*3+2]=b}
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colArr,3))
    geos.push(g)
    if(p.dispose!==false)p.geo.dispose()
  }
  const merged=mergeGeometries(geos,false)
  for(const g of geos)g.dispose()
  return merged
}
function earthPropGeometry(propType,trackId){
  if(propType==='pine'){
    if(trackId===4){
      // Swiss Alps: tapered brown trunk + 3 stacked evergreen boughs with snow-dusted upper tips.
      const snowTint=(base,yTop)=>(x,y,z)=>y>yTop?[0.93,0.97,1.0]:base
      return mergeParts([
        {geo:new T.CylinderGeometry(.14,.24,1.5,7),y:.75,color:[.42,.26,.14]},
        {geo:new T.ConeGeometry(1.1,1.45,7),y:1.65,color:snowTint([.14,.35,.18],2.05)},
        {geo:new T.ConeGeometry(.86,1.35,7),y:2.45,color:snowTint([.15,.37,.19],2.72)},
        {geo:new T.ConeGeometry(.60,1.25,7),y:3.22,color:snowTint([.17,.39,.21],3.32)}
      ])
    }
    // Yosemite: taller reddish-brown Sequoia trunk + rich evergreen foliage.
    return mergeParts([
      {geo:new T.CylinderGeometry(.20,.35,2.5,8),y:1.25,color:[.52,.24,.15]},
      {geo:new T.ConeGeometry(1.08,1.55,8),y:2.55,color:[.13,.36,.17]},
      {geo:new T.ConeGeometry(.84,1.45,8),y:3.38,color:[.16,.40,.19]},
      {geo:new T.ConeGeometry(.58,1.30,8),y:4.12,color:[.19,.45,.22]}
    ])
  }
  if(propType==='cypress'){
    // San Francisco Bay: dark trunk + layered windswept coastal cypress canopies.
    return mergeParts([
      {geo:new T.CylinderGeometry(.13,.24,2.0,7),y:1.0,rz:.07,color:[.34,.24,.16]},
      {geo:new T.CylinderGeometry(.08,.13,1.2,6),x:.30,y:1.85,rz:-.52,color:[.32,.22,.15]},
      {geo:new T.IcosahedronGeometry(.88,1),x:-.22,y:2.08,sx:1.35,sy:.45,sz:1.08,color:[.16,.38,.19]},
      {geo:new T.IcosahedronGeometry(.78,1),x:.34,y:2.35,sx:1.32,sy:.44,sz:1.05,color:[.19,.42,.21]},
      {geo:new T.IcosahedronGeometry(.70,1),x:.05,y:2.72,sx:1.28,sy:.42,sz:1.02,color:[.21,.46,.23]},
      {geo:new T.IcosahedronGeometry(.54,1),x:.26,y:3.04,sx:1.20,sy:.40,sz:.95,color:[.23,.49,.25]}
    ])
  }
  if(propType==='palm'){
    // Giza Plateau: slender curved trunk + 6 radiating arched palm fronds.
    const parts=[
      {geo:new T.CylinderGeometry(.14,.21,1.15,7),y:.57,rz:.05,color:[.54,.39,.24]},
      {geo:new T.CylinderGeometry(.11,.14,1.10,7),x:-.04,y:1.64,rz:.08,color:[.58,.42,.26]},
      {geo:new T.CylinderGeometry(.09,.11,1.05,7),x:-.10,y:2.66,rz:.04,color:[.60,.44,.28]}
    ]
    for(let k=0;k<6;k++){
      const a=k*PI/3,ca=cos(a),sa=sin(a)
      parts.push({geo:new T.BoxGeometry(.34,.06,1.22),x:-.10+sa*.58,y:3.18,z:ca*.58,ry:a,rx:.20,color:[.24,.50,.18]})
      parts.push({geo:new T.BoxGeometry(.24,.05,.90),x:-.10+sa*1.38,y:2.82,z:ca*1.38,ry:a,rx:.66,color:[.29,.56,.22]})
    }
    return mergeParts(parts)
  }
  if(propType==='sakura'){
    // Mount Fuji Pass: dark trunk + branching upper limbs + clustered soft-pink blossom puffs.
    return mergeParts([
      {geo:new T.CylinderGeometry(.16,.28,1.6,7),y:.8,color:[.28,.20,.18]},
      {geo:new T.CylinderGeometry(.08,.13,1.2,6),x:.34,y:1.75,rz:-.48,color:[.30,.21,.19]},
      {geo:new T.CylinderGeometry(.08,.13,1.2,6),x:-.30,y:1.72,z:.18,rz:.45,rx:.25,color:[.30,.21,.19]},
      {geo:new T.CylinderGeometry(.07,.12,1.1,6),x:-.08,y:1.80,z:-.34,rx:-.46,color:[.30,.21,.19]},
      {geo:new T.IcosahedronGeometry(.92,1),x:0,y:2.55,sx:1.25,sy:.72,sz:1.18,color:[.98,.74,.84]},
      {geo:new T.IcosahedronGeometry(.78,1),x:.72,y:2.28,z:.14,sx:1.15,sy:.68,sz:1.10,color:[1.0,.82,.90]},
      {geo:new T.IcosahedronGeometry(.76,1),x:-.64,y:2.24,z:.36,sx:1.12,sy:.66,sz:1.08,color:[.95,.66,.79]},
      {geo:new T.IcosahedronGeometry(.72,1),x:-.18,y:2.35,z:-.66,sx:1.10,sy:.68,sz:1.08,color:[.99,.78,.87]},
      {geo:new T.IcosahedronGeometry(.62,1),x:.12,y:2.96,z:-.06,sx:1.10,sy:.64,sz:1.05,color:[1.0,.86,.92]}
    ])
  }
  if(propType==='cactus'){
    // Grand Canyon: fluted green Saguaro trunk + 2 curved side arms.
    const trunk=new T.CylinderGeometry(.26,.32,2.7,12)
    const p=trunk.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),ang=Math.atan2(z,x),flute=1+.10*cos(ang*6)
      p.setX(i,x*flute);p.setZ(i,z*flute)
    }
    trunk.computeVertexNormals()
    const col=[.23,.48,.20],colArm=[.26,.52,.22]
    return mergeParts([
      {geo:trunk,y:1.35,color:col},
      {geo:new T.SphereGeometry(.26,8,6),y:2.7,color:col},
      {geo:new T.CylinderGeometry(.17,.19,.52,8),x:-.38,y:1.50,rz:PI/2,color:colArm},
      {geo:new T.SphereGeometry(.18,8,6),x:-.60,y:1.50,color:colArm},
      {geo:new T.CylinderGeometry(.16,.18,.86,8),x:-.60,y:1.93,color:colArm},
      {geo:new T.SphereGeometry(.16,8,6),x:-.60,y:2.36,color:colArm},
      {geo:new T.CylinderGeometry(.16,.18,.48,8),x:.36,y:1.18,rz:PI/2,color:colArm},
      {geo:new T.SphereGeometry(.17,8,6),x:.56,y:1.18,color:colArm},
      {geo:new T.CylinderGeometry(.15,.17,.78,8),x:.56,y:1.57,color:colArm},
      {geo:new T.SphereGeometry(.15,8,6),x:.56,y:1.96,color:colArm}
    ])
  }
  if(propType==='city_paris'){
    // Paris: 5-7 story Haussmann block + limestone cornice + sloped blue-grey slate Mansard roof.
    const mansard=new T.CylinderGeometry(.76,1.0,.68,4)
    return mergeParts([
      {geo:new T.BoxGeometry(3.2,2.6,2.8),y:1.3,uvRect:[0,0,1,.72],color:[1,1,1]},
      {geo:new T.BoxGeometry(3.36,.15,2.96),y:2.66,uvRect:[.05,.24,.95,.28],color:[.92,.89,.82]},
      {geo:mansard,y:3.06,ry:PI/4,sx:3.26/Math.SQRT2,sz:2.86/Math.SQRT2,uvRect:[0,.77,1,.99],color:[.96,.98,1]},
      {geo:new T.BoxGeometry(2.42,.08,2.12),y:3.42,uvRect:[.1,.85,.9,.95],color:[.38,.44,.52]}
    ],true)
  }
  if(propType==='city_neon'){
    // Tokyo: sleek glass-and-neon tower with penthouse, vertical neon signage blade & crown.
    return mergeParts([
      {geo:new T.BoxGeometry(2.4,4.4,2.4),y:2.2,uvScale:[1,1.8],color:[1,1,1]},
      {geo:new T.BoxGeometry(1.66,.95,1.66),y:4.87,uvScale:[.7,.45],color:[.96,.98,1]},
      {geo:new T.BoxGeometry(.16,3.1,.54),x:1.25,y:2.35,uvRect:[.03,.08,.07,.92],color:[1,1,1]},
      {geo:new T.BoxGeometry(1.76,.14,1.76),y:5.38,uvRect:[.03,.48,.07,.54],color:[1,1,1]},
      {geo:new T.BoxGeometry(.10,.88,.10),y:5.86,uvRect:[.04,.5,.06,.53],color:[.88,.94,1]}
    ],true)
  }
  // city_nyc: stepped Art-Deco / Manhattan skyscraper block.
  return mergeParts([
    {geo:new T.BoxGeometry(2.7,1.1,2.7),y:.55,uvRect:[0,0,1,.18],color:[1,1,1]},
    {geo:new T.BoxGeometry(2.3,2.6,2.3),y:2.4,uvRect:[0,.18,1,.96],color:[1,1,1]},
    {geo:new T.BoxGeometry(1.72,1.4,1.72),y:4.4,uvRect:[0,.22,.85,.82],color:[.98,.98,1]},
    {geo:new T.BoxGeometry(1.12,.85,1.12),y:5.52,uvRect:[0,.26,.65,.72],color:[.96,.97,1]},
    {geo:new T.CylinderGeometry(.03,.09,1.15,6),y:6.50,uvRect:[.45,.45,.5,.5],color:[.88,.90,.95]}
  ],true)
}
export function stars(scene,renderer,planet=getPlanet('moon'),trackId=0){
  const v=earthVisualsFor(planet,trackId)
  const sky=new T.Group()
  if(v.skyDome){
    const domeTex=texture(64,512,(ctx,w,h)=>{
      const g=ctx.createLinearGradient(0,0,0,h)
      const [top,mid,horizon,low]=v.skyDome
      g.addColorStop(0,top);g.addColorStop(.38,mid);g.addColorStop(.52,horizon);g.addColorStop(.72,low);g.addColorStop(1,low)
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
    })
    domeTex.wrapS=domeTex.wrapT=T.ClampToEdgeWrapping
    const dome=new T.Mesh(new T.SphereGeometry(1850,32,20),new T.MeshBasicMaterial({map:domeTex,side:T.BackSide,depthWrite:false,fog:false}))
    dome.name='skyDome';sky.add(dome)
  }
  if(v.stars!=='none'){
    const geo=new T.BufferGeometry(),positions=[],colors=[]
    for(let i=0;i<5200;i++){
      const a=rand()*PI*2,y=rand(),r=Math.sqrt(1-y*y),b=.03+rand()**6*.58
      const temp=rand()
      const cr=temp<.28?.82:temp>.76?1:.98,cg=temp<.28?.89:temp>.76?.91:.98,cb=temp<.28?1:temp>.76?.78:.97
      positions.push(1700*r*sin(a),1700*y,1700*r*cos(a));colors.push(b*cr,b*cg,b*cb)
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    sky.add(new T.Points(geo,new T.PointsMaterial({vertexColors:true,size:1.3,sizeAttenuation:false,fog:false,transparent:true,opacity:v.stars==='faint'?.32:.92})))
  }
  const halo=texture(256,256,c=>{
    const gradient=c.createRadialGradient(128,128,0,128,128,128)
    for(const [r,val] of [[0,1],[.053,1],[.067,.53],[.11,.23],[.3,.071],[1,0]])gradient.addColorStop(r,'rgba(255,247,235,'+val+')')
    c.fillStyle=gradient;c.fillRect(0,0,256,256)
  })
  const sun=new T.Sprite(new T.SpriteMaterial({map:halo,depthWrite:false,fog:false,toneMapped:false,blending:T.AdditiveBlending}))
  sun.name='solarDisc';sun.scale.setScalar(v.sunScale||293);sky.add(sun)
  if(v.showEarth){
    // Key out the dark rectangular background from the cropped Earth asset so it
    // blends seamlessly into the vacuum starfield without a quad outline.
    const earthCanvas=document.createElement('canvas');earthCanvas.width=512;earthCanvas.height=512
    const earthTex=new T.CanvasTexture(earthCanvas);earthTex.colorSpace=T.SRGBColorSpace
    const earthImg=new Image()
    earthImg.onload=()=>{
      const ctx=earthCanvas.getContext('2d')
      const sx=earthImg.width*.609,sy=earthImg.height*(1-.735-.21),sw=earthImg.width*.098,sh=earthImg.height*.21
      ctx.drawImage(earthImg,sx,sy,sw,sh,0,0,512,512)
      const imgData=ctx.getImageData(0,0,512,512),px=imgData.data
      let bgR=0,bgG=0,bgB=0,samples=0
      for(const [cx,cy] of [[8,8],[503,8],[8,503],[503,503]]){
        const idx=(cy*512+cx)*4;bgR+=px[idx];bgG+=px[idx+1];bgB+=px[idx+2];samples++
      }
      bgR/=samples;bgG/=samples;bgB/=samples
      for(let y=0;y<512;y++)for(let x=0;x<512;x++){
        const idx=(y*512+x)*4
        const dist=hypot(x-256,y-256)/256
        const mask=clamp((.94-dist)/.18,0,1)
        px[idx]=clamp((px[idx]-bgR)*1.04*mask,0,255)
        px[idx+1]=clamp((px[idx+1]-bgG)*1.04*mask,0,255)
        px[idx+2]=clamp((px[idx+2]-bgB)*1.04*mask,0,255)
        const lum=px[idx]*.299+px[idx+1]*.587+px[idx+2]*.114
        px[idx+3]=clamp((lum-1.5)/8,0,1)*mask*255
      }
      ctx.putImageData(imgData,0,0)
      earthTex.needsUpdate=true
    }
    earthImg.src=launch
    const globe=new T.Sprite(new T.SpriteMaterial({map:earthTex,fog:false,toneMapped:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    globe.name='earthGlobe';globe.position.set(370,324,-1480);globe.scale.setScalar(282);sky.add(globe)
  }
  scene.add(sky)
  const env=texture(1024,512,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,0,h)
    for(const [s,c] of v.envStops)g.addColorStop(s,c)
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
    const solar=ctx.createRadialGradient(w*.22,h*.36,4,w*.22,h*.36,110)
    solar.addColorStop(0,'#ffffff');solar.addColorStop(.22,'rgba(255,244,225,0.85)');solar.addColorStop(1,'rgba(255,240,210,0)')
    ctx.fillStyle=solar;ctx.fillRect(0,0,w,h)
    if(v.showEarth){
      const earthShine=ctx.createRadialGradient(w*.62,h*.38,8,w*.62,h*.38,140)
      earthShine.addColorStop(0,'rgba(110,165,240,0.42)');earthShine.addColorStop(1,'rgba(40,70,120,0)')
      ctx.fillStyle=earthShine;ctx.fillRect(0,0,w,h)
    }
  })
  env.mapping=T.EquirectangularReflectionMapping
  if(renderer){
    const pmrem=new T.PMREMGenerator(renderer)
    pmrem.compileEquirectangularShader()
    scene.environment=pmrem.fromEquirectangular(env).texture
    env.dispose();pmrem.dispose()
  }else{
    scene.environment=env
  }
  return sky
}
export function terrain(scene,t,planet=getPlanet('moon')){
  const isEarth=planet.id==='earth'
  const loc=isEarth?(earthLocations[t.id]||earthLocations[0]):null
  const pv=earthVisualsFor(planet,t.id),[tr,tg,tb]=pv.terrainTint
  const random=rng(t.id+38)
  const n=340,spacing=5,cx=205,cz=-125
  const geo=new T.PlaneGeometry(n*spacing,n*spacing,n,n)
  geo.rotateX(-PI/2);geo.translate(cx,0,cz)
  const pos=geo.attributes.position,uv=geo.attributes.uv
  const distances=new Float32Array(pos.count).fill(500),decks=new Float32Array(pos.count)
  let minDeck=0
  for(let i=0;i<t.length;i+=4)minDeck=min(minDeck,t.height(i))
  for(let i=0;i<t.length;i+=3){
    const p=t.pts[i],ix=Math.round((p.x-cx)/spacing+n/2),iz=Math.round((p.z-cz)/spacing+n/2)
    for(let z=iz-16;z<=iz+16;z++)for(let x=ix-16;x<=ix+16;x++){
      if(x<0||x>n||z<0||z>n)continue
      const j=z*(n+1)+x
      const distance=hypot(pos.getX(j)-p.x,pos.getZ(j)-p.z)
      if(distance<distances[j]){
        distances[j]=distance
        decks[j]=t.height(i+(pos.getX(j)-p.x)*sin(p.yaw)-(pos.getZ(j)-p.z)*cos(p.yaw))
      }
    }
  }
  const relief=new Float32Array(pos.count)
  if(!isEarth){
    // Overlapping bowl craters and ejecta rims, kept outside the road cut.
    for(let i=0;i<265;i++){
      const ix=floor(random()*n),iz=floor(random()*n),radius=2+random()**2*15
      const outer=Math.ceil(radius*1.6)
      for(let z=max(0,iz-outer);z<=min(n,iz+outer);z++)for(let x=max(0,ix-outer);x<=min(n,ix+outer);x++){
        const q=hypot(x-ix,z-iz)/radius
        if(q<1.6)relief[z*(n+1)+x]+=radius*spacing*(.09*Math.exp(-((q-1)**2)/.034)-.22*max(0,1-q*q))
      }
    }
  }else if(loc.terrainMode==='dunes'){
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i)
      relief[i]=sin(x*.042+sin(z*.02)*1.6)*3.2+cos(z*.036)*2.1
    }
  }
  const isCity=isEarth&&loc.terrainMode==='city'
  const waterLevel=minDeck-2.4
  const color=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),d=distances[i],r=hypot(x-cx,z-cz)
    const warp=42*noise(x/87,z/87)
    let ridge=(.53-abs(noise((x+warp)/168,(z-warp)/133)))*1.14+
      noise(x/60,z/60)*.49+noise(x/23,z/23)*.185+noise(x/10,z/10)*.081
    if(isEarth){
      if(loc.terrainMode==='canyon'){
        const steps=ridge*6.2,frac=steps-floor(steps)
        ridge=(floor(steps)+clamp((frac-.52)/.48,0,1))/6.2+.035*noise(x/18,z/18)
      }else if(loc.terrainMode==='alpine'){
        ridge=Math.pow(max(0,ridge+.30),1.48)*1.24-.14+abs(noise(x/24,z/24))*.18
      }else if(loc.terrainMode==='yosemite'){
        const wall=max(0,ridge+.12)
        ridge=wall*wall*1.48-.18+(d>t.width+46?clamp((d-t.width-46)/60,0,1)*.32:0)
      }else if(loc.terrainMode==='fuji'){
        ridge=ridge*.74+noise(x/55,z/55)*.22
      }else if(isCity){
        ridge*=.25
      }
    }
    const baseScale=[14,38,62,74,84,94,102,110,118][t.id]+clamp((r-313)/309,0,1)*102
    const scale=isEarth?baseScale*loc.scaleMul:baseScale
    const jitter=isCity?0:isEarth?random()*.55:random()*1.45
    let y=terrainHeight(decks[i],d,t.width,r,ridge,scale,jitter,relief[i])
    if(isEarth&&loc.waterColor!=null&&d>t.width+32&&r<620){
      const basin=noise(x/145,z/145),thresh=loc.terrainMode==='fuji'?.06:-.01
      if(basin<thresh){
        const dip=clamp((thresh-basin)/.28,0,1)*clamp((d-t.width-32)/22,0,1)
        y=y*(1-dip)+(waterLevel-3.4)*dip
      }
    }
    pos.setY(i,y);uv.setXY(i,x/(isCity?38:18),-z/(isCity?38:18))
    const c=.88+noise(x/46,z/46)*.41+noise(x/18,z/18)*.15+random()*.095
    const mare=clamp(.85+noise(x/145,z/145)*.42,.7,1.15)
    const ejecta=clamp(relief[i]*.12,0,.22)
    if(isEarth){
      const mix=(a,b,u)=>a+(b-a)*u
      const elev=y-minDeck
      const shade=isCity?1:c*mare
      let pr,pg,pb
      if(isCity){
        pr=.94;pg=.94;pb=.96
      }else if(loc.terrainMode==='canyon'){
        const strata=.5+.5*sin(y*.52+noise(x/34,z/34)*1.3)
        const fine=.5+.5*cos(y*1.25+.6)
        const gorge=clamp(elev/9,0,1)
        const rBand=mix(mix(.68,.88,strata),.96,fine*.45)
        const gBand=mix(mix(.25,.48,strata),.74,fine*.52)
        const bBand=mix(mix(.16,.28,strata),.52,fine*.55)
        pr=mix(.38,rBand,gorge);pg=mix(.19,gBand,gorge);pb=mix(.14,bBand,gorge)
      }else if(loc.terrainMode==='alpine'){
        const snowLine=25+noise(x/42,z/42)*7
        const rockU=clamp((elev-9)/10,0,1)
        const snowU=clamp((elev-snowLine)/7,0,1)
        pr=mix(mix(.24,.45,rockU),.98,snowU)
        pg=mix(mix(.54,.48,rockU),1.0,snowU)
        pb=mix(mix(.24,.53,rockU),1.04,snowU)
      }else if(loc.terrainMode==='yosemite'){
        const wallU=clamp((elev-8)/11,0,1)
        const highU=clamp((elev-24)/22,0,1)
        const streak=.92+.14*noise(x/18,z/18)
        pr=mix(mix(.22,.72*streak,wallU),.88,highU)
        pg=mix(mix(.44,.72*streak,wallU),.88,highU)
        pb=mix(mix(.20,.70*streak,wallU),.86,highU)
      }else if(loc.terrainMode==='fuji'){
        const slopeU=clamp((elev-10)/18,0,1)
        const mistU=clamp((elev-32)/20,0,1)
        pr=mix(mix(.22,.37,slopeU),.80,mistU)
        pg=mix(mix(.47,.36,slopeU),.79,mistU)
        pb=mix(mix(.25,.42,slopeU),.85,mistU)
      }else{
        const pal=loc.palette
        const tLow=clamp((elev-1)/18,0,1)
        const tHigh=clamp((elev-22)/24,0,1)
        pr=mix(mix(pal.low[0],pal.mid[0],tLow),pal.high[0],tHigh)
        pg=mix(mix(pal.low[1],pal.mid[1],tLow),pal.high[1],tHigh)
        pb=mix(mix(pal.low[2],pal.mid[2],tLow),pal.high[2],tHigh)
      }
      color.push(shade*pr,shade*pg,shade*pb)
    }else{
      color.push(c*mare*tr+ejecta,c*mare*tg+ejecta,c*mare*tb+ejecta)
    }
  }
  // Bake long-range occlusion from hills outside the moving shadow camera.
  // This follows the key light direction and keeps distant ridges in relief.
  const slope=[29,22,25,17,15,13,12,11,10][t.id]/62
  for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
    const i=z*(n+1)+x
    const y=pos.getY(i)
    let shadow=0
    for(let k=1;k<=68&&x+k<=n;k++){
      const row=z+Math.round(k*32/62)
      if(row>n)break
      const rise=pos.getY(row*(n+1)+x+k)-y-k*spacing*slope
      if(rise>0)shadow=max(shadow,min(.69,rise/(1+k*.18)))
      if(shadow>=.69)break
    }
    for(let j=0;j<3;j++)color[3*i+j]*=1-(isEarth?shadow*.62:shadow)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));geo.computeVertexNormals()
  const regolith=isCity?cityGroundTexture(loc.propType):isEarth?earthGroundTexture():lunarMap(lunarDiffuse),normals=lunarMap(lunarNormals)
  const surface=mesh(scene,geo,new T.MeshStandardMaterial({map:regolith,normalMap:normals,
    normalScale:new T.Vector2(isCity?.14:isEarth?.85:1.35,isCity?.14:isEarth?.85:1.35),vertexColors:true,roughness:isCity?.88:.96}))
  surface.castShadow=false
  if(isEarth&&loc.waterColor!=null){
    const water=mesh(scene,new T.PlaneGeometry(n*spacing,n*spacing),new T.MeshStandardMaterial({color:loc.waterColor,roughness:.18,metalness:.36}),cx,waterLevel,cz)
    water.rotation.x=-PI/2;water.castShadow=false
  }
  const rocks=new T.IcosahedronGeometry(1,1)
  const attr=rocks.attributes.position
  for(let i=0;i<attr.count;i++){
    const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i)
    const q=.91+.42*noise(x*6+z,y*5)+.12*noise(x*4,y*4+z)
    attr.setXYZ(i,x*q,y*q,z*q)
  }
  rocks.computeVertexNormals()
  const stone=metal(pv.stoneColor||0xc5c6d0,.035,.94)
  stone.map=regolith;stone.normalMap=normals;stone.normalScale.set(1.7,1.7)
  const boulder=new T.IcosahedronGeometry(1,4)
  const v=boulder.attributes.position
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i),z=v.getZ(i)
    const q=.92+.28*noise(x*3+z*1.7,y*3)+.128*noise(x*9,y*9+z*3)
    v.setXYZ(i,x*q,y*q,z*q)
  }
  boulder.computeVertexNormals()
  // Interpolate the same two triangles as the terrain mesh. Nearby ridges
  // can be substantially higher or lower than the road at the same station.
  function sample(x,z,values){
    const u=clamp((x-cx)/spacing+n/2,0,n-.001),v=clamp((z-cz)/spacing+n/2,0,n-.001)
    const i=floor(u)+floor(v)*(n+1),a=u-floor(u),b=v-floor(v)
    const at=j=>values?values[j]:pos.getY(j)
    return a+b<=1?at(i)*(1-a-b)+at(i+1)*a+at(i+n+1)*b:
      at(i+n+2)*(a+b-1)+at(i+1)*(1-b)+at(i+n+1)*(1-a)
  }
  const ground=(x,z)=>sample(x,z)
  const clearance=(x,z)=>sample(x,z,distances)-t.width
  if(isCity){
    buildCityDistricts(scene,t,loc,{ground,clearance,waterLevel})
    return {stone,rocks:boulder,ground,clearance}
  }
  let propGeo=rocks,propMat=stone
  if(isEarth){
    propGeo=earthPropGeometry(loc.propType,t.id)
    if(loc.propType.startsWith('city_')){
      const facadeTex=cityBuildingTexture(loc.propType)
      if(loc.propType==='city_neon'){
        propMat=new T.MeshStandardMaterial({color:0xffffff,map:facadeTex,emissiveMap:facadeTex,emissive:0xffffff,emissiveIntensity:.92,vertexColors:true,roughness:.36,metalness:.42})
      }else if(loc.propType==='city_nyc'){
        propMat=new T.MeshStandardMaterial({color:0xffffff,map:facadeTex,emissiveMap:facadeTex,emissive:0xffffff,emissiveIntensity:.46,vertexColors:true,roughness:.48,metalness:.32})
      }else{
        propMat=new T.MeshStandardMaterial({color:0xffffff,map:facadeTex,vertexColors:true,roughness:.72,metalness:.08})
      }
    }else{
      propMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.88,metalness:.04})
    }
  }
  const cluster=new T.InstancedMesh(propGeo,propMat,5200)
  const o=new T.Object3D()
  for(let i=0;i<cluster.count;i++){
    const d=random()**2*54+(isEarth?3.5:1.5),s=random()*t.length,p=t.at(s,(random()>.5?-1:1)*(t.width+d))
    // Exclude decorative boulders/props near the opposite leg of a hairpin.
    const clear=clearance(p.x,p.z)
    const size=max(0,min((clear-(isEarth?2.4:.7))*.6,.16+random()**5*(min(t.id,3)*1.72+4)))
    const baseH=size?min(ground(p.x,p.z),ground(p.x+size*.6,p.z),ground(p.x-size*.6,p.z),ground(p.x,p.z+size*.6),ground(p.x,p.z-size*.6)):0
    if(isEarth){
      const gy=ground(p.x,p.z)
      const isCity=loc.propType.startsWith('city_')
      const valid=size>.35&&clear>(isCity?5.8:3.0)&&(loc.waterColor==null||gy>waterLevel+.3)
      o.position.set(p.x,valid?gy-.15:-200,p.z)
      o.rotation.set(0,random()*PI*2,0)
      if(valid){
        if(loc.propType==='city_paris')o.scale.set(1.3+random()*.9,1.4+random()*1.0,1.3+random()*.8)
        else if(loc.propType==='city_neon')o.scale.set(.95+random()*1.25,1.3+random()**1.8*5.8,.95+random()*1.25)
        else if(loc.propType==='city_nyc')o.scale.set(1.0+random()*1.15,1.5+random()**1.65*6.4,1.0+random()*1.15)
        else o.scale.set(.65+size*.55,.82+size*.85,.65+size*.55)
      }else o.scale.setScalar(.01)
      o.updateMatrix();cluster.setMatrixAt(i,o.matrix)
      const col=new T.Color()
      if(loc.propType==='city_neon')col.setRGB(.84+random()*.22,.86+random()*.20,.92+random()*.18)
      else if(loc.propType==='city_paris')col.setRGB(.92+random()*.12,.89+random()*.12,.82+random()*.14)
      else if(loc.propType==='city_nyc')col.setRGB(.82+random()*.22,.82+random()*.22,.85+random()*.20)
      else col.setRGB(.84+random()*.24,.84+random()*.24,.80+random()*.24)
      cluster.setColorAt(i,col)
    }else{
      const ry=size?min(ground(p.x,p.z)-size*.22,baseH+size*.15):-200
      o.position.set(p.x,ry,p.z);o.rotation.set(random(),random()*6,random())
      if(size)o.scale.set(size*1.25,size*.86,size);else o.scale.setScalar(.01);o.updateMatrix();cluster.setMatrixAt(i,o.matrix)
      cluster.setColorAt(i,new T.Color().setScalar(.3+random()*.71))
    }
  }
  cluster.castShadow=true;cluster.receiveShadow=true;scene.add(cluster)
  return {stone,rocks:boulder,ground,clearance}
}
function ribbon(scene,t,from,to,left,right,m,y=0,repeats=1){
  const pts=[],uv=[],indices=[],count=Math.ceil((to-from)/1.8)
  for(let i=0;i<=count;i++){
    const f=i/count,s=from+(to-from)*f
    for(const lane of [left,right]){
      const p=t.at(s,lane)
      pts.push(p.x,t.height(s)+(typeof y==='function'?y(f):y),p.z);uv.push(lane===left?0:1,f*repeats)
    }
    const j=2*i
    if(i)indices.push(j-2,j-1,j,j,j-1,j+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  const obj=mesh(scene,g,m);obj.castShadow=false
  return obj
}
export function road(scene,t,rock,planet=getPlanet('moon')){
  const isEarth=planet.id==='earth',loc=isEarth?(earthLocations[t.id]||earthLocations[0]):null
  const pv=earthVisualsFor(planet,t.id)
  const fixed=new T.Group();scene.add(fixed)
  const black=metal(0x22252a),silver=metal(0xaeb2b7),bright=new T.MeshBasicMaterial({color:0xff541a})
  const megaCol=new T.MeshBasicMaterial({color:0x38d9ff})
  const white=new T.MeshBasicMaterial({color:0xf4efe3}),asphalt=isEarth?earthAsphaltTexture(loc.laneStyle):dust(false),roadRough=dust(true)
  roadRough.colorSpace=T.NoColorSpace
  const roadMat=new T.MeshStandardMaterial({color:isEarth?0xffffff:(pv.roadColor||0xffffff),map:asphalt,roughnessMap:roadRough,normalMap:lunarMap(lunarNormals,4),normalScale:new T.Vector2(isEarth?.24:.55,isEarth?.24:.55),roughness:isEarth?.86:.96})
  ribbon(scene,t,0,t.length,-t.width,t.width,roadMat,0,Math.round(t.length/24))
  const place=(g,s,lane,y,m,w,h,l)=>{
    const p=t.at(s,lane),obj=box(g,m,w,h,l,p.x,y+t.height(s),p.z)
    obj.rotation.set(Math.atan(t.grade(s)),-p.yaw,0,'YXZ')
    return obj
  }
  const edge=texture(128,512,(ctx,w,h)=>{
    ctx.fillStyle='#434347';ctx.fillRect(0,0,w,h);ctx.fillStyle='#df4919';ctx.fillRect(0,0,w,h/2)
    ctx.fillStyle='#e4ddd2';ctx.fillRect(0,0,14,h);ctx.fillRect(w-14,0,14,h)
  })
  const railTex=texture(256,128,(c,w,h)=>{
    c.fillStyle='#24272d';c.fillRect(0,0,w,h)
    c.fillStyle='#a6acb3';c.fillRect(0,0,w,h*.33)
    c.fillStyle='#16181c';c.fillRect(0,h*.33,w,4)
    c.fillStyle='#ff541a';c.fillRect(0,h*.68,w,h*.12)
  })
  const railMat=new T.MeshStandardMaterial({map:railTex,metalness:.28,roughness:.62})
  for(const k of [-1,1]){
    const off=k*(t.width-.4)
    ribbon(scene,t,0,t.length,off-.36,off+.36,new T.MeshStandardMaterial({map:edge}),.017,Math.round(t.length/9))
    const lane=k*(t.width+.05)
    // Continuous curved Armco guardrail profile (inner wall, top cap, outer wall)
    // sampled smoothly so tight corners never leave protruding straight segments.
    const rPts=[],rUv=[],rIdx=[],steps=Math.ceil(t.length/1.8)
    const prof=[[-.16,.02],[-.16,.46],[.16,.46],[.16,.02]]
    for(let i=0;i<=steps;i++){
      const f=i/steps,s=f*t.length,y0=t.height(s)
      for(let j=0;j<4;j++){
        const p=t.at(s,lane+prof[j][0])
        rPts.push(p.x,y0+prof[j][1],p.z)
        rUv.push(f*Math.round(t.length/6),j/3)
      }
      if(i){
        const b=(i-1)*4,c=i*4
        for(let j=0;j<3;j++)rIdx.push(b+j,b+j+1,c+j,c+j,b+j+1,c+j+1)
      }
    }
    const rGeo=new T.BufferGeometry()
    rGeo.setAttribute('position',new T.Float32BufferAttribute(rPts,3))
    rGeo.setAttribute('uv',new T.Float32BufferAttribute(rUv,2))
    rGeo.setIndex(rIdx);rGeo.computeVertexNormals()
    railMat.side=T.DoubleSide
    mesh(scene,rGeo,railMat).castShadow=true
    for(let s=0;s<t.length;s+=10){
      place(fixed,s,lane,.44,black,.21,1.14,.22)
      place(fixed,s,lane,.93,bright,.239,.34,.24)
      place(fixed,s,lane,.72,white,.236,.061,.238)
    }
  }
  const arrows=texture(512,1024,(c,w,h)=>{
    c.fillStyle='#383c41';c.fillRect(0,0,w,h)
    for(let i=0;i<h;i+=20){c.fillStyle='#1b1c1e';c.fillRect(0,i,w,3)}
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(53,288+i*288);c.lineTo(256,130+i*288);c.lineTo(459,288+i*288)
      c.lineWidth=46;c.strokeStyle='#ff6019';c.stroke()
    }
    c.fillStyle='#f9eee4';c.fillRect(5,0,10,h);c.fillRect(w-15,0,10,h)
  })
  for(const r of t.ramps){
    const rise=rampRise(r,planet.gravity),mega=r.rise>=1.1,trim=mega?megaCol:bright
    const h=f=>.028+rise*f
    ribbon(scene,t,r.s,r.s+r.len,r.lane-r.w/2,r.lane+r.w/2,new T.MeshStandardMaterial({map:arrows,side:T.DoubleSide}),h)
    for(const sign of [-1,1]){
      const edge=r.lane+sign*r.w/2
      ribbon(scene,t,r.s,r.s+r.len,edge-.11,edge+.11,trim,f=>h(f)+.02)
      for(let j=1;j<=r.len;j++){
        const height=h(j/r.len)
        place(fixed,r.s+j-.5,edge,height/2-.06,black,.16,height,1)
      }
    }
    place(fixed,r.s+r.len,r.lane,rise/2,black,r.w,rise,.08)
  }
  const moving=[]
  for(const h of t.hazards){
    const p=t.at(h.s,h.lane)
    if(h.type==='rock'){
      const b=mesh(scene,rock.rocks,rock.stone,p.x,t.height(h.s)+.32,p.z)
      b.scale.set(2.3,2.19,2.2);b.rotation.y=h.s
      for(const k of [-1,1])place(fixed,h.s-1,h.lane+k*2,.6,bright,.17,1.2,.17)
    }else{
      const g=new T.Group()
      box(g,black,4.6,1.55,1.28,0,.76,0,.12)
      for(let j=-3;j<=3;j++)box(g,bright,.31,1.19,1.31,j*.59,.79,0).rotation.z=-.38
      box(g,silver,4.6,.095,1.34,0,1.48,0)
      for(const k of [-1,1])box(g,white,.19,.28,.22,k*1.98,1.69,0)
      batch(g);g.position.set(p.x,t.height(h.s),p.z);g.rotation.set(Math.atan(t.grade(h.s)),-p.yaw,0,'YXZ');scene.add(g)
      if(h.type==='slider')moving.push({g,h})
    }
  }
  const chevron=texture(128,128,c=>{
    c.fillStyle='#171719';c.fillRect(0,0,128,128);c.fillStyle='#ff5b20'
    c.beginPath();c.moveTo(10,9);c.lineTo(63,9);c.lineTo(118,64);c.lineTo(63,119);c.lineTo(10,119);c.lineTo(65,64);c.fill()
  })
  const signMat=new T.MeshBasicMaterial({map:chevron,side:T.DoubleSide})
  for(let s=20;s<t.length;s+=19){
    const bend=t.curveAt(s)
    if(abs(bend)<.009)continue
    const side=-Math.sign(bend),lane=side*(t.width+.85)
    const p=t.at(s,lane)
    const sign=mesh(scene,new T.PlaneGeometry(2.7,2.7),signMat,p.x,t.height(s)+1.96,p.z)
    sign.rotation.y=-p.yaw-side*1.1
    if(side===1)sign.rotation.z=PI
    place(fixed,s,lane,.84,silver,.15,2,.15)
  }
  for(let j=0;j<t.gates;j++){
    const s=j?j*t.length/t.gates:-15
    for(const k of [-1,1]){
      const lane=k*(t.width-.07)
      place(fixed,s,lane,3,black,.66,6,.67)
      place(fixed,s,lane,3.14,bright,.72,5.43,.72)
      place(fixed,s,lane,5.94,white,.74,.35,.76)
      place(fixed,s,lane-k*1.08,6.24,black,2.85,.65,.72)
      place(fixed,s,lane-k*1.08,6,bright,2.83,.135,.743)
    }
  }
  const grid=texture(128,128,c=>{
    c.fillStyle='#191919';c.fillRect(0,0,128,128);c.fillStyle='#e0e0df';c.fillRect(0,0,64,64);c.fillRect(64,64,64,64)
  })
  grid.repeat.set(t.width,1)
  ribbon(scene,t,-15,-13.1,-t.width,t.width,new T.MeshStandardMaterial({map:grid}),.021)
  const banner=texture(2048,128,(c,w,h)=>{
    c.fillStyle='#17191b';c.fillRect(0,0,w,h)
    c.fillStyle='#ff551f';c.fillRect(0,0,350,h);c.fillRect(w-350,0,350,h)
    c.textAlign='center';c.fillStyle='white';c.font='italic 900 85px Arial';c.fillText('S E L E N E    /    F I N I S H',1024,97)
  })
  const end=t.at(-15)
  mesh(scene,new T.PlaneGeometry(t.width*2,1.46),new T.MeshBasicMaterial({map:banner,side:T.DoubleSide}),end.x,6.6,end.z).rotation.y=-end.yaw
  batch(fixed)
  return moving
}

export function boostMarkers(scene,t){
  const pads=t.boostPads||[]
  if(!pads.length)return ()=>{}
  const map=texture(128,256,(c,w,h)=>{
    c.clearRect(0,0,w,h)
    const g=c.createLinearGradient(0,0,0,h)
    g.addColorStop(0,'rgba(56,217,255,0.12)')
    g.addColorStop(0.5,'rgba(56,217,255,0.42)')
    g.addColorStop(1,'rgba(56,217,255,0.12)')
    c.fillStyle=g;c.fillRect(10,12,w-20,h-24)
    c.fillStyle='#8cf0ff'
    c.fillRect(10,12,7,h-24);c.fillRect(w-17,12,7,h-24)
    for(let i=0;i<3;i++){
      const y0=64+i*58
      c.beginPath();c.moveTo(28,y0+28);c.lineTo(w/2,y0);c.lineTo(w-28,y0+28)
      c.lineTo(w-28,y0+46);c.lineTo(w/2,y0+18);c.lineTo(28,y0+46);c.closePath()
      c.fillStyle=i===0?'#ffffff':'#a8f4ff'
      c.fill()
    }
  })
  map.wrapS=map.wrapT=T.ClampToEdgeWrapping
  const items=pads.map(pad=>{
    const p=t.at(pad.s,pad.lane),y=t.height(pad.s),slope=Math.atan(t.grade(pad.s))
    const baseMat=new T.MeshBasicMaterial({
      map,color:new T.Color('#48e5ff').multiplyScalar(1.9),
      transparent:true,opacity:.92,depthWrite:false,side:T.DoubleSide,toneMapped:false
    })
    const padMesh=new T.Mesh(new T.PlaneGeometry(pad.r*1.9,pad.r*2.35),baseMat)
    padMesh.position.set(p.x,y+.045,p.z)
    padMesh.rotation.set(-PI/2+slope,-p.yaw,0,'YXZ')
    scene.add(padMesh)
    const haloMat=new T.MeshBasicMaterial({
      color:new T.Color('#38d9ff').multiplyScalar(2.2),
      transparent:true,opacity:.65,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,toneMapped:false
    })
    const halo=new T.Mesh(new T.RingGeometry(pad.r*.62,pad.r*.85,24),haloMat)
    halo.position.set(p.x,y+.24,p.z)
    halo.rotation.set(-PI/2+slope,-p.yaw,0,'YXZ')
    scene.add(halo)
    return {padMesh,baseMat,halo,haloMat,baseY:y}
  })
  return (racePads,time=0)=>{
    for(let i=0;i<items.length;i++){
      const it=items[i],cd=racePads?.[i]?.cooldown||0
      if(cd>0){
        const frac=1-Math.min(1,cd/boostPadRespawn)
        it.halo.visible=false
        it.baseMat.opacity=.14+.22*frac
        it.baseMat.color.set('#38d9ff').multiplyScalar(.55)
      }else{
        const pulse=.88+.12*sin(time*5.5+i*1.1)
        it.halo.visible=true
        it.halo.position.y=it.baseY+.24+.09*sin(time*4.5+i)
        it.halo.scale.setScalar(.94+.08*sin(time*5.5+i))
        it.haloMat.opacity=.55*pulse
        it.baseMat.opacity=.92
        it.baseMat.color.set('#48e5ff').multiplyScalar(1.75+.35*pulse)
      }
    }
  }
}
