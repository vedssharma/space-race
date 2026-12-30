import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mesh,metal,box,batch} from './vehicle'
import {clamp,rampRise} from './race'
import {boostPadRespawn} from './boost.js'
import {terrainHeight} from './tracks.js'
import {getPlanet,planetTrackName} from './planets.js'
import {earthLocations,earthVisualsFor,cityBuildingTexture} from './earthThemes.js'
import {cityGroundTexture,cityGroundNormalTexture,buildCityDistricts,buildSanFranciscoDistrict} from './cityBuilder.js'
import {organicCanopyGeo,sculptRockGeometries} from './geoSculpt.js'
export {cityBuildingTexture}
import launch from './assets/launch.png'
import lunarDiffuse from './assets/moon_02_diff_1k.jpg'
import lunarNormals from './assets/moon_02_nor_gl_1k.jpg'

function markShared(r){
  if(!r)return r
  r.userData=Object.assign(r.userData||{},{shared:true})
  return r
}
function ensureIndexed(g){
  if(!g.index){
    const count=g.attributes.position.count
    const idx=count>65535?new Uint32Array(count):new Uint16Array(count)
    for(let i=0;i<count;i++)idx[i]=i
    g.setIndex(new T.BufferAttribute(idx,1))
  }
  return g
}

const _lunarMapCache=new Map()
let _waterNormalCache=null
let _dustCache=null
const _earthBiomeCache=new Map()
const _earthRoadCache=new Map()
const _earthPropCache=new Map()
let _earthGlobeCache=null
const _pmremCache=new WeakMap()

function lunarMap(url,scale=1){
  const key=`${url}:${scale}`
  let tex=_lunarMapCache.get(key)
  if(tex)return tex
  tex=markShared(new T.TextureLoader().load(url))
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.repeat.set(scale,scale);tex.anisotropy=8
  if(url===lunarDiffuse)tex.colorSpace=T.SRGBColorSpace
  _lunarMapCache.set(key,tex)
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
function texture(w,h,paint,srgb=true){
  const c=document.createElement('canvas');c.width=w;c.height=h
  paint(c.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(c)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
  tex.anisotropy=8
  return tex
}
function heightCanvasToNormal(heightC,strength=2.2){
  const w=heightC.width,h=heightC.height
  const src=heightC.getContext('2d').getImageData(0,0,w,h).data
  const outC=document.createElement('canvas');outC.width=w;outC.height=h
  const outCtx=outC.getContext('2d'),img=outCtx.createImageData(w,h),dst=img.data
  const smp=(x,y)=>src[((((y%h)+h)%h)*w+(((x%w)+w)%w))*4]/255
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const dx=(smp(x+1,y)-smp(x-1,y))*strength
    const dy=(smp(x,y+1)-smp(x,y-1))*strength
    let nx=-dx,ny=dy,nz=1
    const inv=1/Math.hypot(nx,ny,nz),i=(y*w+x)*4
    dst[i]=Math.round((nx*inv*.5+.5)*255)
    dst[i+1]=Math.round((ny*inv*.5+.5)*255)
    dst[i+2]=Math.round((nz*inv*.5+.5)*255)
    dst[i+3]=255
  }
  outCtx.putImageData(img,0,0)
  const tex=new T.CanvasTexture(outC)
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.NoColorSpace;tex.anisotropy=8
  return tex
}
function waterNormalTexture(){
  if(_waterNormalCache){
    _waterNormalCache.offset.set(0,0)
    return _waterNormalCache
  }
  const w=256,h=256,hc=document.createElement('canvas');hc.width=w;hc.height=h
  const ctx=hc.getContext('2d'),img=ctx.createImageData(w,h),px=img.data
  for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4){
    const u=x/w*PI*2,v=y/h*PI*2
    const wave=sin(u*3+v*2)*.26+cos(u*5-v*3)*.18+sin(u*9+v*7)*.11+cos(u*2-v*8)*.16+noise(x/8,y/8,31)*.32
    const val=clamp(128+wave*105,0,255)
    px[j]=px[j+1]=px[j+2]=val;px[j+3]=255
  }
  ctx.putImageData(img,0,0)
  _waterNormalCache=markShared(heightCanvasToNormal(hc,2.8))
  return _waterNormalCache
}
function dustPair(){
  if(_dustCache)return _dustCache
  const w=1024,h=1024
  const dC=document.createElement('canvas');dC.width=w;dC.height=h
  const dCtx=dC.getContext('2d'),dData=dCtx.createImageData(w,h),pixels=dData.data
  const rC=document.createElement('canvas');rC.width=w;rC.height=h
  const rCtx=rC.getContext('2d'),rData=rCtx.createImageData(w,h),rPix=rData.data
  const dRand=rng(1427)
  for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4){
    const fine=noise(x/4,y/4)*19+noise(x/16,y/16,63)*12
    const broad=noise(x/64,y/64,15)*32+noise(x/16,y/16,63)*19
    let tint=117+broad*.67+fine+(dRand()-.5)*47
    const stripe=noise(x/3,y/128,7)*18+noise(x/13,y/128,7)*15
    const rut=abs(((x+sin(y*PI/512)*8+34)%175)-87)
    const tread=sin(y*.79+abs(rut-43)*.42+sin(x))>0
    const inRut=abs(rut-43)<9
    tint+=stripe+(inRut?(tread?-24:-12):abs(rut-43)<12?6:0)-max(0,abs(x-512)-435)*.41
    pixels[j]=tint;pixels[j+1]=tint*.984;pixels[j+2]=tint*.983;pixels[j+3]=255
    const shoulder=clamp((abs(x-512)-390)/95,0,1)
    const roughVal=clamp((inRut?168:218)+shoulder*34+(dRand()-.5)*18,150,254)
    rPix[j]=rPix[j+1]=rPix[j+2]=roughVal;rPix[j+3]=255
  }
  dCtx.putImageData(dData,0,0)
  for(let i=0;i<5400;i++){
    const x=dRand()*w,y=dRand()*h,r=dRand()**4*2.4+.4
    dCtx.fillStyle='#11121b77';dCtx.beginPath();dCtx.ellipse(x-r*.6,y+r*.3,r*1.4,r*.72,-.45,0,2*PI);dCtx.fill()
    dCtx.fillStyle=dRand()>.5?'#d6d2cb99':'#a6a5a188';dCtx.beginPath();dCtx.arc(x,y,r*.76,0,PI*2);dCtx.fill()
  }
  rCtx.putImageData(rData,0,0)
  const map=markShared(new T.CanvasTexture(dC))
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const roughnessMap=markShared(new T.CanvasTexture(rC))
  roughnessMap.wrapS=roughnessMap.wrapT=T.RepeatWrapping;roughnessMap.colorSpace=T.NoColorSpace;roughnessMap.anisotropy=8
  _dustCache={map,roughnessMap}
  return _dustCache
}
function earthBiomeTextures(terrainMode='coastal'){
  const cached=_earthBiomeCache.get(terrainMode)
  if(cached)return cached
  const w=512,h=512
  const diffC=document.createElement('canvas');diffC.width=w;diffC.height=h
  const dCtx=diffC.getContext('2d'),dImg=dCtx.createImageData(w,h),dPx=dImg.data
  const hc=document.createElement('canvas');hc.width=w;hc.height=h
  const hCtx=hc.getContext('2d'),hImg=hCtx.createImageData(w,h),hPx=hImg.data

  for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4){
    let lum=212,ht=128
    if(terrainMode==='dunes'){
      // Wind-rippled Sahara sand micro-ripples
      const ripple=sin(y*.38+sin(x*.06)*2.4)*.55+sin(y*.19+noise(x/22,y/22,63)*3.0)*.45
      lum=218+ripple*18+(rand()-.5)*14
      ht=128+ripple*78+(rand()-.5)*16
    }else if(terrainMode==='canyon'){
      // Stratified sedimentary sandstone & desert grit
      const strata=sin(y*.22+noise(x/18,y/18,63)*2.2)*.5+noise(x/6,y/6,63)*.6
      lum=208+strata*26+(rand()-.5)*22
      ht=128+strata*70+(rand()-.5)*24
    }else{
      // Organic grass/meadow/moss & rocky scree detail
      const clump=noise(x/5,y/5)*34+noise(x/18,y/18,63)*22+noise(x/48,y/48,15)*14
      lum=212+clump+(rand()-.5)*26
      ht=128+clump*1.9+(rand()-.5)*28
    }
    dPx[j]=dPx[j+1]=dPx[j+2]=clamp(lum,140,254);dPx[j+3]=255
    hPx[j]=hPx[j+1]=hPx[j+2]=clamp(ht,0,255);hPx[j+3]=255
  }
  dCtx.putImageData(dImg,0,0)
  hCtx.putImageData(hImg,0,0)
  const map=markShared(new T.CanvasTexture(diffC))
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const normalMap=markShared(heightCanvasToNormal(hc,terrainMode==='dunes'?2.4:2.8))
  const out={map,normalMap}
  _earthBiomeCache.set(terrainMode,out)
  return out
}

/**
 * Generates authentic road albedo, normal, and roughness maps tailored to each real-world Earth location.
 */
function earthRoadTextures(roadStyle='california'){
  const cached=_earthRoadCache.get(roadStyle)
  if(cached)return cached
  const w=512,h=1024
  const dC=document.createElement('canvas');dC.width=w;dC.height=h
  const dCtx=dC.getContext('2d'),dImg=dCtx.createImageData(w,h),dPx=dImg.data
  const rC=document.createElement('canvas');rC.width=w;rC.height=h
  const rCtx=rC.getContext('2d'),rImg=rCtx.createImageData(w,h),rPx=rImg.data
  const hC=document.createElement('canvas');hC.width=w;hC.height=h
  const hCtx=hC.getContext('2d'),hImg=hCtx.createImageData(w,h),hPx=hImg.data

  const isCobble=roadStyle==='paris_cobble'
  const isDesert=roadStyle==='desert_tarmac'||roadStyle==='arizona'
  const isAlpine=roadStyle==='swiss_pass'
  const baseV=isCobble?78:roadStyle==='shuto'?46:roadStyle==='nyc_avenue'?50:roadStyle==='arizona'?66:60

  for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4){
    const agg=noise(x/2,y/2)*14+(rand()-.5)*14
    const inRut=abs(x-w*.30)<38||abs(x-w*.70)<38
    const rutDark=inRut?-9:0
    let v=baseV+agg+rutDark,ht=128+agg*2.4,rg=inRut?(roadStyle==='shuto'?192:212):(roadStyle==='shuto'?226:240)
    // Subtle road wear & aggregate variation
    if(isDesert){
      const shoulderDust=clamp((abs(x-w/2)-170)/86,0,1)
      const rOff=shoulderDust*(roadStyle==='arizona'?48:54)
      const gOff=shoulderDust*(roadStyle==='arizona'?22:42)
      const bOff=shoulderDust*(roadStyle==='arizona'?10:22)
      dPx[j]=clamp(v+rOff,26,220);dPx[j+1]=clamp(v+gOff,26,200);dPx[j+2]=clamp(v+bOff,28,175);dPx[j+3]=255
      rg=clamp(rg+shoulderDust*38,130,250)
    }else if(isAlpine){
      const frost=clamp((abs(x-w/2)-208)/48,0,1)*noise(x/8,y/8,63)
      const fAmt=max(0,frost)*95
      dPx[j]=clamp(v+fAmt,26,230);dPx[j+1]=clamp(v+2+fAmt,26,235);dPx[j+2]=clamp(v+5+fAmt*1.08,30,245);dPx[j+3]=255
    }else{
      dPx[j]=clamp(v,24,115);dPx[j+1]=clamp(v+1,25,118);dPx[j+2]=clamp(v+4,28,124);dPx[j+3]=255
    }
    hPx[j]=hPx[j+1]=hPx[j+2]=clamp(ht,0,255);hPx[j+3]=255
    rPx[j]=rPx[j+1]=rPx[j+2]=clamp(rg+(rand()-.5)*14,120,250);rPx[j+3]=255
  }
  dCtx.putImageData(dImg,0,0)
  hCtx.putImageData(hImg,0,0)
  rCtx.putImageData(rImg,0,0)

  if(isCobble){
    // Authentic Parisian Champs-Élysées granite cobblestones (pavés)
    const cw=32,ch=20
    for(let row=0;row<h/ch;row++){
      const y=row*ch,off=(row%2)*(cw/2)
      for(let col=-1;col<=w/cw;col++){
        const x=col*cw+off,shade=62+floor(rand()*28)
        dCtx.fillStyle=`rgb(${shade+3},${shade+2},${shade})`
        dCtx.fillRect(x+2,y+2,cw-4,ch-4)
        hCtx.fillStyle=`rgb(${195+floor(rand()*35)},${195},${195})`
        hCtx.fillRect(x+2,y+2,cw-4,ch-4)
        rCtx.fillStyle=`rgb(${168+floor(rand()*40)},170,170)`
        rCtx.fillRect(x+2,y+2,cw-4,ch-4)
      }
    }
  }else{
    // Subtle tar-sealed cracks & expansion joints
    dCtx.strokeStyle='rgba(20,22,26,0.45)';dCtx.lineWidth=2
    for(let y=128;y<h;y+=256){
      dCtx.beginPath();dCtx.moveTo(0,y);dCtx.lineTo(w,y);dCtx.stroke()
      hCtx.strokeStyle='#484848';hCtx.lineWidth=2
      hCtx.beginPath();hCtx.moveTo(0,y);hCtx.lineTo(w,y);hCtx.stroke()
    }
    if(roadStyle==='nyc_avenue'){
      // Cast-iron manhole covers on Manhattan avenue
      for(const [mx,my] of [[w*.32,260],[w*.68,740]]){
        dCtx.fillStyle='#2a2c30';dCtx.beginPath();dCtx.arc(mx,my,16,0,PI*2);dCtx.fill()
        dCtx.strokeStyle='#5c6066';dCtx.lineWidth=2;dCtx.stroke()
        hCtx.fillStyle='#f0f0f0';hCtx.beginPath();hCtx.arc(mx,my,15,0,PI*2);hCtx.fill()
      }
    }
    if(roadStyle==='japan_touge'){
      // Delicate scattered pink sakura petals along mountain pass shoulders
      for(let i=0;i<160;i++){
        const px=rand()>.5?18+rand()*52:w-70+rand()*52,py=rand()*h
        dCtx.fillStyle=rand()>.5?'#f7b8cc':'#fde0e8'
        dCtx.beginPath();dCtx.ellipse(px,py,3.2,2.0,rand()*PI,0,PI*2);dCtx.fill()
      }
    }
  }

  // Authentic real-world lane markings
  dCtx.fillStyle='#ebe8de'
  dCtx.fillRect(16,0,10,h);dCtx.fillRect(w-26,0,10,h)
  if(roadStyle==='california'||roadStyle==='arizona'||roadStyle==='nyc_avenue'||roadStyle==='yosemite_park'){
    // US double-yellow centerline
    dCtx.fillStyle='#e8af28'
    dCtx.fillRect(w/2-9,0,5,h);dCtx.fillRect(w/2+4,0,5,h)
  }else if(roadStyle==='japan_touge'){
    // Authentic Japanese mountain pass solid amber-orange no-passing centerline
    dCtx.fillStyle='#e68c1e'
    dCtx.fillRect(w/2-6,0,12,h)
  }else if(roadStyle==='desert_tarmac'){
    dCtx.fillStyle='#e8cc78'
    for(let y=24;y<h;y+=128)dCtx.fillRect(w/2-5,y,10,64)
  }else{
    // Shuto Expressway, Swiss Alps & Paris Champs dashed white centerline
    dCtx.fillStyle='#f0f2f4'
    for(let y=24;y<h;y+=128)dCtx.fillRect(w/2-5,y,10,68)
    if(roadStyle==='shuto'){
      // Crisp Japanese diamond lane marker ahead symbol
      dCtx.strokeStyle='rgba(242,245,248,0.72)';dCtx.lineWidth=6
      for(const cx of [w*.26,w*.74]){
        dCtx.beginPath();dCtx.moveTo(cx,452);dCtx.lineTo(cx+22,512);dCtx.lineTo(cx,572);dCtx.lineTo(cx-22,512);dCtx.closePath();dCtx.stroke()
      }
    }
  }

  const map=markShared(new T.CanvasTexture(dC));map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const roughnessMap=markShared(new T.CanvasTexture(rC));roughnessMap.wrapS=roughnessMap.wrapT=T.RepeatWrapping;roughnessMap.colorSpace=T.NoColorSpace;roughnessMap.anisotropy=8
  const normalMap=markShared(heightCanvasToNormal(hC,isCobble?2.8:1.4))
  const out={map,normalMap,roughnessMap}
  _earthRoadCache.set(roadStyle,out)
  return out
}

function mergeParts(parts,keepUv=false){
  const geos=[],mat=new T.Matrix4(),q=new T.Quaternion(),euler=new T.Euler(),pos=new T.Vector3(),scl=new T.Vector3()
  for(const p of parts){
    const g=ensureIndexed(p.geo.clone())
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
function earthPropVariants(propType,trackId){
  const key=`${propType}:${propType==='pine'?trackId:0}`
  const cached=_earthPropCache.get(key)
  if(cached)return cached
  const built=buildEarthPropVariants(propType,trackId)
  for(const g of built)markShared(g)
  _earthPropCache.set(key,built)
  return built
}
function buildEarthPropVariants(propType,trackId){
  const makePalm=(seed,lean=0.10,heightMul=1)=>{
    const parts=[
      {geo:new T.CylinderGeometry(.14,.21,1.15*heightMul,7),y:.57*heightMul,rz:lean*.45,color:[.52,.38,.23]},
      {geo:new T.CylinderGeometry(.11,.14,1.10*heightMul,7),x:-.04*heightMul,y:1.64*heightMul,rz:lean*.8,color:[.56,.41,.25]},
      {geo:new T.CylinderGeometry(.09,.11,1.05*heightMul,7),x:-.10*heightMul,y:2.66*heightMul,rz:lean*.4,color:[.58,.43,.27]}
    ]
    for(let k=0;k<8;k++){
      const a=k*PI/4+seed*.3,ca=cos(a),sa=sin(a),lift=3.18*heightMul+(k%2)*.14
      parts.push({geo:new T.BoxGeometry(.30,.05,1.18),x:-.10*heightMul+sa*.56,y:lift,z:ca*.56,ry:a,rx:.16+(k%2)*.12,color:[.22,.49,.17]})
      parts.push({geo:new T.BoxGeometry(.22,.04,.88),x:-.10*heightMul+sa*1.32,y:lift-.36,z:ca*1.32,ry:a,rx:.68,color:[.27,.55,.21]})
    }
    return parts
  }

  if(propType==='pine'){
    if(trackId===4){
      // Swiss Alps: 4 distinct alpine species
      const snowTint=(base,yTop)=>(x,y)=>y>yTop?[0.93,0.97,1.0]:base
      return [
        // 0: Tall jagged Norway spruce with 5 irregular snow-laden tiers
        mergeParts([
          {geo:new T.CylinderGeometry(.14,.25,1.7,7),y:.85,color:[.40,.25,.14]},
          {geo:new T.ConeGeometry(1.18,1.35,7),y:1.55,ry:.2,color:snowTint([.13,.33,.17],1.92)},
          {geo:new T.ConeGeometry(.96,1.25,7),y:2.28,ry:.7,color:snowTint([.14,.35,.18],2.58)},
          {geo:new T.ConeGeometry(.76,1.15,7),y:2.96,ry:1.3,color:snowTint([.15,.37,.19],3.22)},
          {geo:new T.ConeGeometry(.56,1.05,7),y:3.58,ry:2.0,color:snowTint([.17,.39,.21],3.76)},
          {geo:new T.ConeGeometry(.38,.95,7),y:4.16,color:snowTint([.19,.41,.23],4.12)}
        ]),
        // 1: Broad Alpine Larch (exposed trunk + asymmetric warm olive/gold snow-dusted boughs)
        mergeParts([
          {geo:new T.CylinderGeometry(.13,.22,2.4,7),y:1.2,rz:.08,color:[.46,.31,.19]},
          {geo:organicCanopyGeo(1.05,41,1.32,.46,1.15,1),x:.28,y:2.35,color:snowTint([.44,.48,.20],2.60)},
          {geo:organicCanopyGeo(.88,42,1.22,.44,1.08,1),x:-.30,y:2.95,color:snowTint([.50,.50,.21],3.18)},
          {geo:organicCanopyGeo(.66,43,1.05,.42,.95,1),x:.08,y:3.55,color:snowTint([.54,.52,.22],3.70)}
        ]),
        // 2: Twin-trunk snow-dusted sapling thicket
        mergeParts([
          {geo:new T.CylinderGeometry(.10,.16,1.4,6),x:-.38,y:.7,rz:.12,color:[.42,.27,.16]},
          {geo:new T.ConeGeometry(.82,1.5,6),x:-.44,y:1.75,color:snowTint([.15,.36,.20],2.05)},
          {geo:new T.ConeGeometry(.56,1.2,6),x:-.44,y:2.45,color:snowTint([.17,.38,.22],2.68)},
          {geo:new T.CylinderGeometry(.09,.15,1.2,6),x:.40,y:.6,rz:-.14,color:[.42,.27,.16]},
          {geo:new T.ConeGeometry(.70,1.35,6),x:.46,y:1.48,color:snowTint([.16,.38,.21],1.78)},
          {geo:new T.ConeGeometry(.46,1.05,6),x:.46,y:2.08,color:snowTint([.18,.40,.23],2.28)}
        ]),
        // 3: Low snow-dusted alpine juniper bush
        mergeParts([
          {geo:organicCanopyGeo(.85,46,1.45,.52,1.28,1),y:.42,color:snowTint([.18,.34,.20],.62)},
          {geo:organicCanopyGeo(.62,47,1.22,.48,1.12,1),x:.55,y:.36,z:.28,color:snowTint([.20,.37,.22],.54)}
        ])
      ]
    }
    // Yosemite Valley (Track 7): 4 distinct Sierra species
    return [
      // 0: Towering Giant Sequoia with buttressed reddish trunk & high crown
      mergeParts([
        {geo:new T.CylinderGeometry(.24,.44,3.4,8),y:1.7,color:[.52,.23,.14]},
        {geo:new T.ConeGeometry(1.12,1.45,8),y:3.05,color:[.13,.35,.16]},
        {geo:new T.ConeGeometry(.92,1.40,8),y:3.88,color:[.15,.38,.18]},
        {geo:new T.ConeGeometry(.68,1.28,8),y:4.65,color:[.17,.42,.20]},
        {geo:organicCanopyGeo(.52,71,1.1,.68,1.1,1),y:5.22,color:[.18,.44,.21]}
      ]),
      // 1: Tall slender Ponderosa pine with open trunk & staggered foliage tufts
      mergeParts([
        {geo:new T.CylinderGeometry(.14,.24,3.2,7),y:1.6,rz:-.06,color:[.44,.28,.17]},
        {geo:organicCanopyGeo(.76,72,1.35,.48,1.08,1),x:.26,y:2.85,color:[.14,.38,.17]},
        {geo:organicCanopyGeo(.68,73,1.25,.46,1.04,1),x:-.22,y:3.48,color:[.17,.42,.19]},
        {geo:organicCanopyGeo(.58,74,1.1,.52,.98,1),x:.08,y:4.08,color:[.19,.45,.21]}
      ]),
      // 2: Full-skirted Sierra incense cedar
      mergeParts([
        {geo:new T.CylinderGeometry(.16,.28,1.4,7),y:.7,color:[.46,.26,.16]},
        {geo:new T.ConeGeometry(1.18,1.75,7),y:1.45,color:[.15,.39,.19]},
        {geo:new T.ConeGeometry(.90,1.60,7),y:2.38,color:[.17,.42,.20]},
        {geo:new T.ConeGeometry(.62,1.40,7),y:3.22,color:[.20,.46,.23]}
      ]),
      // 3: Spreading Yosemite Valley black oak (organic deciduous canopy)
      mergeParts([
        {geo:new T.CylinderGeometry(.16,.28,1.9,7),y:.95,rz:.06,color:[.30,.22,.16]},
        {geo:new T.CylinderGeometry(.09,.14,1.2,6),x:.38,y:1.92,rz:-.58,color:[.29,.21,.15]},
        {geo:new T.CylinderGeometry(.08,.13,1.1,6),x:-.34,y:1.86,z:.18,rz:.52,color:[.29,.21,.15]},
        {geo:organicCanopyGeo(1.05,76,1.25,.72,1.15,1),x:.32,y:2.55,color:[.26,.46,.19]},
        {geo:organicCanopyGeo(.92,77,1.18,.70,1.08,1),x:-.38,y:2.42,z:.15,color:[.32,.50,.21]},
        {geo:organicCanopyGeo(.76,78,1.12,.68,1.0,1),y:2.95,color:[.36,.52,.22]}
      ])
    ]
  }

  if(propType==='cypress'){
    // San Francisco Bay: 4 distinct coastal species
    return [
      // 0: Windswept Monterey Cypress with flat asymmetric layered boughs
      mergeParts([
        {geo:new T.CylinderGeometry(.13,.24,2.0,7),y:1.0,rz:.10,color:[.34,.24,.16]},
        {geo:new T.CylinderGeometry(.08,.13,1.3,6),x:.34,y:1.88,rz:-.56,color:[.32,.22,.15]},
        {geo:organicCanopyGeo(.88,1,1.42,.40,1.12,1),x:-.20,y:2.10,color:[.16,.38,.19]},
        {geo:organicCanopyGeo(.78,2,1.38,.38,1.08,1),x:.42,y:2.38,color:[.19,.42,.21]},
        {geo:organicCanopyGeo(.66,3,1.28,.36,1.0,1),x:.08,y:2.76,color:[.21,.46,.23]}
      ]),
      // 1: Tall California Fan Palm
      mergeParts(makePalm(2,0.12,1.08)),
      // 2: Spreading Coast Live Oak / Eucalyptus
      mergeParts([
        {geo:new T.CylinderGeometry(.16,.26,1.8,7),y:.9,rz:-.05,color:[.35,.27,.20]},
        {geo:new T.CylinderGeometry(.08,.13,1.2,6),x:-.34,y:1.82,rz:.48,color:[.34,.26,.19]},
        {geo:organicCanopyGeo(1.02,5,1.22,.78,1.10,1),x:-.34,y:2.52,color:[.19,.41,.22]},
        {geo:organicCanopyGeo(.94,6,1.15,.74,1.06,1),x:.38,y:2.38,z:.18,color:[.23,.46,.25]},
        {geo:organicCanopyGeo(.74,7,1.08,.72,1.0,1),y:2.98,color:[.26,.49,.28]}
      ]),
      // 3: Low coastal chaparral / scrub shrub cluster
      mergeParts([
        {geo:organicCanopyGeo(.78,8,1.35,.55,1.20,1),y:.44,color:[.24,.42,.22]},
        {geo:organicCanopyGeo(.58,9,1.22,.50,1.08,1),x:.55,y:.36,z:-.22,color:[.30,.46,.25]}
      ])
    ]
  }

  if(propType==='palm'){
    // Giza Plateau: 4 distinct desert oasis species
    return [
      mergeParts(makePalm(1,0.12,1.05)),
      // 1: Twin leaning oasis palms
      mergeParts([
        ...makePalm(3,0.18,0.92).map(p=>({...p,x:(p.x||0)-.38})),
        ...makePalm(5,-0.16,0.72).map(p=>({...p,x:(p.x||0)+.44}))
      ]),
      // 2: Flat-topped desert umbrella acacia tree
      mergeParts([
        {geo:new T.CylinderGeometry(.13,.22,1.9,7),y:.95,rz:.12,color:[.42,.31,.20]},
        {geo:new T.CylinderGeometry(.07,.11,1.3,6),x:.40,y:1.95,rz:-.62,color:[.42,.31,.20]},
        {geo:new T.CylinderGeometry(.07,.11,1.2,6),x:-.38,y:1.90,rz:.58,color:[.42,.31,.20]},
        {geo:organicCanopyGeo(1.08,52,1.52,.32,1.25,1),y:2.55,color:[.26,.44,.19]},
        {geo:organicCanopyGeo(.84,53,1.38,.28,1.12,1),x:.56,y:2.42,z:.18,color:[.30,.48,.21]}
      ]),
      // 3: Low dry date-palm shrub & scrub
      mergeParts(makePalm(7,0.06,0.44))
    ]
  }

  if(propType==='sakura'){
    // Mount Fuji Pass: authentic mix of weeping sakura, yaezakura, Japanese cedar (sugi), & crimson maple
    return [
      // 0: Wide-canopy pale-pink weeping sakura
      mergeParts([
        {geo:new T.CylinderGeometry(.16,.28,1.6,7),y:.8,color:[.28,.20,.18]},
        {geo:new T.CylinderGeometry(.08,.13,1.2,6),x:.34,y:1.75,rz:-.48,color:[.30,.21,.19]},
        {geo:new T.CylinderGeometry(.08,.13,1.2,6),x:-.30,y:1.72,z:.18,rz:.45,rx:.25,color:[.30,.21,.19]},
        {geo:organicCanopyGeo(.94,81,1.30,.66,1.18,1),y:2.52,color:[.98,.75,.85]},
        {geo:organicCanopyGeo(.76,82,1.20,.64,1.10,1),x:.74,y:2.24,z:.14,color:[1.0,.83,.91]},
        {geo:organicCanopyGeo(.76,83,1.18,.64,1.08,1),x:-.66,y:2.20,z:.34,color:[.96,.68,.80]},
        {geo:organicCanopyGeo(.62,84,1.12,.60,1.02,1),x:.12,y:2.94,z:-.06,color:[1.0,.87,.93]}
      ]),
      // 1: Rich rose-pink compact yaezakura blossom tree
      mergeParts([
        {geo:new T.CylinderGeometry(.15,.24,1.55,7),y:.77,rz:-.08,color:[.28,.20,.18]},
        {geo:organicCanopyGeo(.92,85,1.10,.88,1.06,1),y:2.35,color:[.94,.52,.69]},
        {geo:organicCanopyGeo(.68,86,1.04,.80,.98,1),x:.42,y:2.75,color:[.99,.66,.79]}
      ]),
      // 2: Tall dark-green Japanese Cedar (Sugi) conifer
      mergeParts([
        {geo:new T.CylinderGeometry(.15,.26,2.1,7),y:1.05,color:[.36,.24,.17]},
        {geo:new T.ConeGeometry(1.02,1.65,7),y:2.05,color:[.12,.30,.16]},
        {geo:new T.ConeGeometry(.80,1.55,7),y:2.95,color:[.14,.33,.18]},
        {geo:new T.ConeGeometry(.56,1.35,7),y:3.78,color:[.16,.36,.20]}
      ]),
      // 3: Crimson-amber Japanese Maple (Momiji)
      mergeParts([
        {geo:new T.CylinderGeometry(.12,.21,1.45,7),y:.72,rz:.10,color:[.32,.22,.18]},
        {geo:organicCanopyGeo(.88,88,1.28,.54,1.15,1),y:1.95,color:[.78,.22,.16]},
        {geo:organicCanopyGeo(.68,89,1.22,.50,1.08,1),x:.48,y:2.28,color:[.88,.36,.18]},
        {geo:organicCanopyGeo(.64,90,1.16,.48,1.05,1),x:-.42,y:2.18,z:.22,color:[.70,.16,.14]}
      ])
    ]
  }

  // Grand Canyon ('cactus'): 4 distinct desert flora species
  const makeFluted=(r0,r1,h)=>{
    const tr=new T.CylinderGeometry(r0,r1,h,10),p=tr.attributes.position
    for(let i=0;i<p.count;i++){const f=1+.10*cos(Math.atan2(p.getZ(i),p.getX(i))*6);p.setX(i,p.getX(i)*f);p.setZ(i,p.getZ(i)*f)}
    tr.computeVertexNormals();return tr
  }
  const cCol=[.23,.48,.20],cArm=[.26,.52,.22]
  return [
    // 0: Asymmetric 2-arm Saguaro
    mergeParts([
      {geo:makeFluted(.25,.31,2.75),y:1.37,color:cCol},
      {geo:new T.SphereGeometry(.25,8,6),y:2.75,color:cCol},
      {geo:new T.CylinderGeometry(.16,.18,.52,7),x:-.38,y:1.62,rz:PI/2,color:cArm},
      {geo:new T.CylinderGeometry(.16,.17,.92,7),x:-.58,y:2.08,color:cArm},
      {geo:new T.SphereGeometry(.16,8,6),x:-.58,y:2.54,color:cArm},
      {geo:new T.CylinderGeometry(.15,.17,.46,7),x:.35,y:1.10,rz:PI/2,color:cArm},
      {geo:new T.CylinderGeometry(.15,.16,.72,7),x:.54,y:1.46,color:cArm},
      {geo:new T.SphereGeometry(.15,8,6),x:.54,y:1.82,color:cArm}
    ]),
    // 1: Old-growth 4-arm Saguaro
    mergeParts([
      {geo:makeFluted(.28,.35,3.2),y:1.6,color:cCol},
      {geo:new T.SphereGeometry(.28,8,6),y:3.2,color:cCol},
      {geo:new T.CylinderGeometry(.16,.18,.52,7),x:-.42,y:1.45,rz:PI/2,color:cArm},
      {geo:new T.CylinderGeometry(.16,.17,.98,7),x:-.64,y:1.94,color:cArm},
      {geo:new T.CylinderGeometry(.15,.17,.48,7),x:.40,y:1.85,rz:PI/2,color:cArm},
      {geo:new T.CylinderGeometry(.15,.16,.88,7),x:.60,y:2.28,color:cArm},
      {geo:new T.CylinderGeometry(.14,.16,.44,7),z:.36,y:1.25,rx:PI/2,color:cArm},
      {geo:new T.CylinderGeometry(.14,.15,.68,7),z:.54,y:1.58,color:cArm},
      {geo:new T.CylinderGeometry(.14,.16,.44,7),z:-.36,y:2.10,rx:PI/2,color:cArm},
      {geo:new T.CylinderGeometry(.14,.15,.62,7),z:-.54,y:2.40,color:cArm}
    ]),
    // 2: Forked Joshua Tree / Desert Yucca
    mergeParts([
      {geo:new T.CylinderGeometry(.16,.24,1.8,7),y:.9,rz:.06,color:[.44,.34,.24]},
      {geo:new T.CylinderGeometry(.10,.15,1.0,6),x:.36,y:1.85,rz:-.52,color:[.42,.33,.23]},
      {geo:new T.CylinderGeometry(.10,.15,1.0,6),x:-.34,y:1.78,rz:.48,color:[.42,.33,.23]},
      {geo:organicCanopyGeo(.52,61,1.15,.85,1.15,1),x:.62,y:2.28,color:[.30,.44,.22]},
      {geo:organicCanopyGeo(.48,62,1.12,.82,1.12,1),x:-.58,y:2.18,color:[.33,.46,.23]},
      {geo:organicCanopyGeo(.46,63,1.10,.80,1.10,1),y:2.05,color:[.28,.41,.20]}
    ]),
    // 3: Desert prickly-pear & sagebrush scrub cluster
    mergeParts([
      {geo:organicCanopyGeo(.58,66,1.35,.58,1.18,1),y:.32,color:[.36,.44,.28]},
      {geo:new T.CylinderGeometry(.22,.22,.10,7),x:.46,y:.38,rx:PI/2,rz:.3,color:[.25,.50,.22]},
      {geo:new T.CylinderGeometry(.18,.18,.09,7),x:.56,y:.66,rx:PI/2,rz:-.2,color:[.28,.54,.24]}
    ])
  ]
}

export function stars(scene,renderer,planet=getPlanet('moon'),trackId=0){
  const v=earthVisualsFor(planet,trackId)
  const sky=new T.Group()
  if(v.skyDome){
    const domeTex=texture(1024,512,(ctx,w,h)=>{
      const g=ctx.createLinearGradient(0,0,0,h)
      const [top,mid,horizon,low]=v.skyDome
      g.addColorStop(0,top);g.addColorStop(.36,mid);g.addColorStop(.52,horizon);g.addColorStop(.72,low);g.addColorStop(1,low)
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
      // Procedural layered atmospheric clouds tailored per planet/Earth location
      const cs=v.cloudStyle||planet.id
      if(cs!=='none'){
        const cRng=rng(trackId*131+planet.name.length*19)
        const cloudRGB=cs==='sunset_paris'?'rgba(255,198,162,':cs==='canyon'?'rgba(255,186,136,':cs==='twilight_nyc'?'rgba(186,152,174,':cs==='dawn_fuji'?'rgba(255,214,224,':cs==='night_tokyo'?'rgba(56,72,118,':cs==='venus'?'rgba(232,162,68,':cs==='mars'?'rgba(224,158,128,':'rgba(248,252,255,'
        const count=cs==='venus'?75:cs==='desert'?20:cs==='mars'?22:cs==='night_tokyo'?32:54
        for(let i=0;i<count;i++){
          const cx=cRng()*w,cy=h*(0.30+cRng()*0.19)
          const rx=cs==='venus'?110+cRng()*180:46+cRng()*125
          const ry=cs==='venus'?14+cRng()*24:8+cRng()*22
          const alpha=cs==='venus'?0.24:cs==='night_tokyo'?0.20:cs==='desert'?0.22:cs==='mars'?0.20:0.34+cRng()*0.24
          const cg=ctx.createRadialGradient(cx,cy,rx*0.08,cx,cy,rx)
          cg.addColorStop(0,cloudRGB+alpha+')')
          cg.addColorStop(0.55,cloudRGB+(alpha*0.58)+')')
          cg.addColorStop(1,cloudRGB+'0)')
          ctx.save();ctx.translate(cx,cy);ctx.scale(1,ry/rx)
          ctx.fillStyle=cg;ctx.beginPath();ctx.arc(0,0,rx,0,PI*2);ctx.fill()
          ctx.restore()
        }
      }
    })
    domeTex.wrapS=T.RepeatWrapping;domeTex.wrapT=T.ClampToEdgeWrapping
    const dome=new T.Mesh(new T.SphereGeometry(1850,40,24),new T.MeshBasicMaterial({map:domeTex,side:T.BackSide,depthWrite:false,fog:false}))
    dome.name='skyDome';sky.add(dome)
  }
  if(v.stars!=='none'){
    const geo=new T.BufferGeometry(),positions=[],colors=[]
    for(let i=0;i<5600;i++){
      const a=rand()*PI*2,y=rand(),r=Math.sqrt(1-y*y),b=.03+rand()**6*.62
      const temp=rand()
      const cr=temp<.28?.82:temp>.76?1:.98,cg=temp<.28?.89:temp>.76?.91:.98,cb=temp<.28?1:temp>.76?.78:.97
      positions.push(1700*r*sin(a),1700*y,1700*r*cos(a));colors.push(b*cr,b*cg,b*cb)
    }
    // Subtle diagonal Milky Way star-dust band for vacuum worlds (Moon & Mercury)
    if(v.stars==='full'){
      for(let i=0;i<1800;i++){
        const a=rand()*PI*2,band=(rand()+rand()-1)*.24
        const y=clamp(sin(a)*.38+band+.32,.02,.98),r=Math.sqrt(1-y*y),b=.06+rand()**3*.18
        positions.push(1700*r*sin(a),1700*y,1700*r*cos(a));colors.push(b*.86,b*.92,b*1.0)
      }
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    sky.add(new T.Points(geo,new T.PointsMaterial({vertexColors:true,size:1.3,sizeAttenuation:false,fog:false,transparent:true,opacity:v.stars==='faint'?.32:.94})))
  }
  const halo=texture(256,256,c=>{
    const gradient=c.createRadialGradient(128,128,0,128,128,128)
    for(const [r,val] of [[0,1],[.053,1],[.067,.53],[.11,.23],[.3,.071],[1,0]])gradient.addColorStop(r,'rgba(255,247,235,'+val+')')
    c.fillStyle=gradient;c.fillRect(0,0,256,256)
  })
  const sun=new T.Sprite(new T.SpriteMaterial({map:halo,depthWrite:false,fog:false,toneMapped:false,blending:T.AdditiveBlending}))
  sun.name='solarDisc';sun.scale.setScalar(v.sunScale||293);sky.add(sun)
  if(v.showEarth){
    if(!_earthGlobeCache){
      const earthCanvas=document.createElement('canvas');earthCanvas.width=512;earthCanvas.height=512
      const earthTex=markShared(new T.CanvasTexture(earthCanvas));earthTex.colorSpace=T.SRGBColorSpace
      _earthGlobeCache=earthTex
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
    }
    const globe=new T.Sprite(new T.SpriteMaterial({map:_earthGlobeCache,fog:false,toneMapped:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    globe.name='earthGlobe';globe.position.set(370,324,-1480);globe.scale.setScalar(282);sky.add(globe)
  }
  scene.add(sky)
  const envKey=`${planet.id}:${trackId}`
  if(renderer){
    let map=_pmremCache.get(renderer)
    if(!map){map=new Map();_pmremCache.set(renderer,map)}
    let rt=map.get(envKey)
    if(!rt){
      const env=texture(1024,512,(ctx,w,h)=>{
        const g=ctx.createLinearGradient(0,0,0,h)
        for(const [s,c] of v.envStops)g.addColorStop(s,c)
        ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
        const solar=ctx.createRadialGradient(w*.22,h*.36,4,w*.22,h*.36,115)
        solar.addColorStop(0,'#ffffff');solar.addColorStop(.22,'rgba(255,244,225,0.85)');solar.addColorStop(1,'rgba(255,240,210,0)')
        ctx.fillStyle=solar;ctx.fillRect(0,0,w,h)
        if(v.showEarth){
          const earthShine=ctx.createRadialGradient(w*.62,h*.38,8,w*.62,h*.38,140)
          earthShine.addColorStop(0,'rgba(110,165,240,0.42)');earthShine.addColorStop(1,'rgba(40,70,120,0)')
          ctx.fillStyle=earthShine;ctx.fillRect(0,0,w,h)
        }
      })
      env.mapping=T.EquirectangularReflectionMapping
      const pmrem=new T.PMREMGenerator(renderer)
      pmrem.compileEquirectangularShader()
      rt=pmrem.fromEquirectangular(env)
      markShared(rt)
      markShared(rt.texture)
      env.dispose();pmrem.dispose()
      map.set(envKey,rt)
    }
    scene.environment=rt.texture
  }else{
    const env=texture(1024,512,(ctx,w,h)=>{
      const g=ctx.createLinearGradient(0,0,0,h)
      for(const [s,c] of v.envStops)g.addColorStop(s,c)
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
    })
    env.mapping=T.EquirectangularReflectionMapping
    scene.environment=env
  }
  return sky
}

export function terrain(scene,t,planet=getPlanet('moon')){
  const isEarth=planet.id==='earth'
  const loc=isEarth?(earthLocations[t.id]||earthLocations[0]):null
  const isCity=isEarth&&loc.terrainMode==='city'
  const pv=earthVisualsFor(planet,t.id),[tr,tg,tb]=pv.terrainTint
  const random=rng(t.id+38)
  const n=isCity?170:340,spacing=isCity?10:5,cx=205,cz=-125
  const pad=isCity?8:16
  const geo=new T.PlaneGeometry(n*spacing,n*spacing,n,n)
  geo.rotateX(-PI/2);geo.translate(cx,0,cz)
  const pos=geo.attributes.position,uv=geo.attributes.uv,posArr=pos.array
  const vCount=pos.count
  const distSq=new Float32Array(vCount).fill(250000)
  const nearIdx=new Int32Array(vCount).fill(-1)
  const distances=new Float32Array(vCount).fill(500),decks=new Float32Array(vCount)
  let minDeck=0
  for(let i=0;i<t.length;i+=4)minDeck=min(minDeck,t.height(i))
  for(let i=0;i<t.length;i+=3){
    const p=t.pts[i],px=p.x,pz=p.z
    const ix=Math.round((px-cx)/spacing+n/2),iz=Math.round((pz-cz)/spacing+n/2)
    const zMin=max(0,iz-pad),zMax=min(n,iz+pad),xMin=max(0,ix-pad),xMax=min(n,ix+pad)
    for(let z=zMin;z<=zMax;z++){
      const rowOff=z*(n+1)
      for(let x=xMin;x<=xMax;x++){
        const j=rowOff+x,j3=j*3
        const dx=posArr[j3]-px,dz=posArr[j3+2]-pz
        const d2=dx*dx+dz*dz
        if(d2<distSq[j]){
          distSq[j]=d2
          nearIdx[j]=i
        }
      }
    }
  }
  const yawSin=new Float32Array(t.length),yawCos=new Float32Array(t.length)
  for(let i=0;i<t.length;i+=3){
    const yw=t.pts[i].yaw
    yawSin[i]=sin(yw);yawCos[i]=cos(yw)
  }
  for(let j=0;j<vCount;j++){
    const ni=nearIdx[j]
    if(ni>=0){
      const p=t.pts[ni],j3=j*3
      distances[j]=Math.sqrt(distSq[j])
      decks[j]=t.height(ni+(posArr[j3]-p.x)*yawSin[ni]-(posArr[j3+2]-p.z)*yawCos[ni])
    }
  }
  const relief=new Float32Array(vCount)
  if(!isEarth){
    for(let i=0;i<265;i++){
      const ix=floor(random()*n),iz=floor(random()*n),radius=2+random()**2*15
      const outer=Math.ceil(radius*1.6)
      for(let z=max(0,iz-outer);z<=min(n,iz+outer);z++)for(let x=max(0,ix-outer);x<=min(n,ix+outer);x++){
        const q=hypot(x-ix,z-iz)/radius
        if(q<1.6)relief[z*(n+1)+x]+=radius*spacing*(.09*Math.exp(-((q-1)**2)/.034)-.22*max(0,1-q*q))
      }
    }
  }else if(loc.terrainMode==='dunes'){
    for(let i=0;i<vCount;i++){
      const x=posArr[i*3],z=posArr[i*3+2]
      relief[i]=sin(x*.042+sin(z*.02)*1.6)*3.2+cos(z*.036)*2.1
    }
  }
  const waterLevel=minDeck-(loc?.terrainMode==='canyon'?8.2:2.4)
  const color=new Float32Array(vCount*3)
  let maxTerrainY=-1e9
  const ridgeFreqA=150+(t.id*23+planet.name.length*11)%65
  const ridgeFreqB=122+(t.id*19+planet.name.length*17)%58
  const seedShiftX=(t.id*47+planet.name.length*13)%180
  const seedShiftZ=(t.id*31+planet.name.length*29)%180
  for(let i=0;i<vCount;i++){
    const i3=i*3,x=posArr[i3],z=posArr[i3+2],d=distances[i],r=hypot(x-cx,z-cz)
    const warp=42*noise((x+seedShiftX)/87,(z-seedShiftZ)/87)
    let ridge=(.53-abs(noise((x+warp)/ridgeFreqA,(z-warp)/ridgeFreqB)))*1.14+
      noise((x+seedShiftZ)/60,(z+seedShiftX)/60)*.49+noise(x/23,z/23)*.185+noise(x/10,z/10)*.081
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
      const basin=noise(x/145,z/145)
      const thresh=loc.terrainMode==='fuji'?.06:loc.terrainMode==='canyon'?-.08:loc.terrainMode==='yosemite'?-.05:-.01
      if(basin<thresh){
        const dip=clamp((thresh-basin)/.28,0,1)*clamp((d-t.width-32)/22,0,1)
        y=y*(1-dip)+(waterLevel-3.4)*dip
      }
    }
    posArr[i3+1]=y;if(y>maxTerrainY)maxTerrainY=y
    uv.setXY(i,x/(isCity?38:18),-z/(isCity?38:18))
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
      color[i3]=shade*pr;color[i3+1]=shade*pg;color[i3+2]=shade*pb
    }else{
      color[i3]=c*mare*tr+ejecta;color[i3+1]=c*mare*tg+ejecta;color[i3+2]=c*mare*tb+ejecta
    }
  }
  geo.computeVertexNormals()
  // Slope-aware rock cliff shading on Earth natural terrains (steep cliffs expose rock even above grass/snowline)
  if(isEarth&&!isCity&&loc.terrainMode!=='dunes'){
    const nAttr=geo.attributes.normal
    for(let i=0;i<vCount;i++){
      const steep=clamp((0.86-nAttr.getY(i))/0.30,0,1)
      if(steep>0.02){
        const rockR=loc.terrainMode==='canyon'?0.52:loc.terrainMode==='coastal'?0.44:0.42
        const rockG=loc.terrainMode==='canyon'?0.24:loc.terrainMode==='coastal'?0.42:0.44
        const rockB=loc.terrainMode==='canyon'?0.16:loc.terrainMode==='coastal'?0.38:0.47
        const k=steep*0.72,i3=i*3
        color[i3]=color[i3]*(1-k)+rockR*k
        color[i3+1]=color[i3+1]*(1-k)+rockG*k
        color[i3+2]=color[i3+2]*(1-k)+rockB*k
      }
    }
  }
  // Bake long-range occlusion from hills outside the moving shadow camera (skipped on flat city tracks).
  if(!isCity){
    const slope=[29,22,25,17,15,13,12,11,10][t.id]/62
    const stepRowDelta=new Int32Array(69),stepOff=new Int32Array(69)
    const stepSlope=new Float32Array(69),stepAtten=new Float32Array(69)
    const stride=n+1
    for(let k=1;k<=68;k++){
      const dr=Math.round(k*32/62)
      stepRowDelta[k]=dr
      stepOff[k]=dr*stride+k
      stepSlope[k]=k*spacing*slope
      stepAtten[k]=1/(1+k*.18)
    }
    const earthMul=isEarth?.58:1
    for(let z=0;z<=n;z++){
      const zBase=z*stride
      for(let x=0;x<=n;x++){
        const i=zBase+x,y=posArr[i*3+1]
        let shadow=0
        const maxK=min(68,n-x)
        for(let k=1;k<=maxK;k++){
          if(z+stepRowDelta[k]>n)break
          const riseLimit=y+stepSlope[k]
          if(riseLimit>=maxTerrainY)break
          const rise=posArr[(i+stepOff[k])*3+1]-riseLimit
          if(rise>0){
            const s=rise*stepAtten[k]
            if(s>shadow)shadow=s>=.69?.69:s
            if(shadow>=.69)break
          }
        }
        if(shadow>0){
          const f=1-shadow*earthMul,i3=i*3
          color[i3]*=f;color[i3+1]*=f;color[i3+2]*=f
        }
      }
    }
  }
  geo.setAttribute('color',new T.BufferAttribute(color,3))
  let regolith,normals
  if(isCity){
    regolith=cityGroundTexture(loc.propType)
    normals=cityGroundNormalTexture(loc.propType)
  }else if(isEarth){
    const bt=earthBiomeTextures(loc.terrainMode)
    regolith=bt.map;normals=bt.normalMap
  }else{
    regolith=lunarMap(lunarDiffuse);normals=lunarMap(lunarNormals)
  }
  const surface=mesh(scene,geo,new T.MeshStandardMaterial({
    map:regolith,normalMap:normals,
    normalScale:new T.Vector2(isCity?.32:isEarth?.92:1.35,isCity?.32:isEarth?.92:1.35),
    vertexColors:true,roughness:isCity?.88:.95
  }))
  surface.castShadow=false

  let waterMap=null
  if(isEarth&&loc.waterColor!=null){
    waterMap=waterNormalTexture()
    waterMap.repeat.set(42,42)
    const water=mesh(scene,new T.PlaneGeometry(n*spacing,n*spacing),new T.MeshStandardMaterial({
      color:loc.waterColor,normalMap:waterMap,normalScale:new T.Vector2(.58,.58),
      roughness:.24,metalness:.18,envMapIntensity:1.15
    }),cx,waterLevel,cz)
    water.rotation.x=-PI/2;water.castShadow=false
  }

  const stone=metal(pv.stoneColor||0xc5c6d0,.035,.94)
  stone.map=regolith;stone.normalMap=normals;stone.normalScale.set(1.7,1.7)
  const boulder=new T.IcosahedronGeometry(1,2)
  const v=boulder.attributes.position
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i),z=v.getZ(i)
    const q=.92+.28*noise(x*3+z*1.7,y*3)+.128*noise(x*9,y*9+z*3)
    v.setXYZ(i,x*q,y*q,z*q)
  }
  boulder.computeVertexNormals()
  function sample(x,z,values){
    const u=clamp((x-cx)/spacing+n/2,0,n-.001),v=clamp((z-cz)/spacing+n/2,0,n-.001)
    const i=floor(u)+floor(v)*(n+1),a=u-floor(u),b=v-floor(v)
    const at=j=>values?values[j]:posArr[j*3+1]
    return a+b<=1?at(i)*(1-a-b)+at(i+1)*a+at(i+n+1)*b:
      at(i+n+2)*(a+b-1)+at(i+1)*(1-b)+at(i+n+1)*(1-a)
  }
  const ground=(x,z)=>sample(x,z)
  const clearance=(x,z)=>sample(x,z,distances)-t.width
  if(isCity){
    buildCityDistricts(scene,t,loc,{ground,clearance,waterLevel})
    return {stone,rocks:boulder,ground,clearance,waterMap}
  }
  const rockVariants=sculptRockGeometries(t.id*7+planet.name.length*3)
  if(isEarth&&t.id===0){
    buildSanFranciscoDistrict(scene,t,loc,{ground,clearance,waterLevel})
  }
  const o=new T.Object3D(),tmpCol=new T.Color()
  const addChunkedScatter=(geos,mat,items,isSharedGeo,colorFn)=>{
    let minX=1e9,maxX=-1e9,minZ=1e9,maxZ=-1e9
    for(const it of items){
      if(it.x<minX)minX=it.x;if(it.x>maxX)maxX=it.x
      if(it.z<minZ)minZ=it.z;if(it.z>maxZ)maxZ=it.z
    }
    const spanX=max(1,maxX-minX),spanZ=max(1,maxZ-minZ)
    const used=new Uint8Array(geos.length)
    // Bucket key: variant * 32 + chunk * 2 + (casts ? 1 : 0)
    const buckets=new Map()
    for(const it of items){
      const gx=min(3,floor((it.x-minX)/spanX*4))
      const gz=min(3,floor((it.z-minZ)/spanZ*4))
      const key=it.v*32+(gz*4+gx)*2+(it.casts?1:0)
      used[it.v]=1
      let list=buckets.get(key)
      if(!list){list=[];buckets.set(key,list)}
      list.push(it)
    }
    if(!isSharedGeo){
      for(let k=0;k<geos.length;k++)if(!used[k])geos[k].dispose()
    }
    for(const [key,list] of buckets){
      const vIdx=key>>5,casts=(key&1)===1
      const inst=new T.InstancedMesh(geos[vIdx],mat,list.length)
      for(let i=0;i<list.length;i++){
        const it=list[i]
        o.position.set(it.x,it.y,it.z);o.rotation.set(it.rx,it.ry,it.rz);o.scale.set(it.sx,it.sy,it.sz)
        o.updateMatrix();inst.setMatrixAt(i,o.matrix)
        colorFn(tmpCol,it);inst.setColorAt(i,tmpCol)
      }
      inst.instanceMatrix.needsUpdate=true
      if(inst.instanceColor)inst.instanceColor.needsUpdate=true
      inst.computeBoundingSphere()
      inst.castShadow=casts;inst.receiveShadow=true
      scene.add(inst)
    }
  }
  if(isEarth){
    const propGeos=earthPropVariants(loc.propType,t.id)
    const propMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.88,metalness:.04})
    const treeItems=[]
    for(let i=0;i<5200;i++){
      const d=random()**2*54+3.5,s=random()*t.length,p=t.at(s,(random()>.5?-1:1)*(t.width+d))
      const clear=clearance(p.x,p.z)
      const size=max(0,min((clear-2.4)*.6,.16+random()**5*(min(t.id,3)*1.72+4)))
      const gy=ground(p.x,p.z)
      if(size<=.35||clear<=3.0||(loc.waterColor!=null&&gy<=waterLevel+.3))continue
      const probe=max(1.0,size*.75)
      const baseH=min(gy,ground(p.x+probe,p.z),ground(p.x-probe,p.z),ground(p.x,p.z+probe),ground(p.x,p.z-probe))
      const slopeDrop=gy-baseH
      if(slopeDrop>2.0)continue
      treeItems.push({
        v:floor(random()*propGeos.length),casts:d<=48,
        x:p.x,y:min(gy-.22,baseH+.06),z:p.z,
        rx:(random()-.5)*.08,ry:random()*PI*2,rz:(random()-.5)*.08,
        sx:(.62+size*.55)*(.82+random()*.36),
        sy:(.80+size*.85)*(.78+random()*.42),
        sz:(.62+size*.55)*(.82+random()*.36),
        r:.82+random()*.28,g:.82+random()*.28,b:.78+random()*.26
      })
    }
    addChunkedScatter(propGeos,propMat,treeItems,true,(c,it)=>c.setRGB(it.r,it.g,it.b))

    // Secondary 3-variant natural rock scatter on Earth biomes
    const rockMat=new T.MeshStandardMaterial({color:pv.stoneColor||0x8a8f96,roughness:.92,metalness:.04})
    const rockItems=[]
    for(let i=0;i<620;i++){
      const d=4+random()**1.5*44,s=random()*t.length,p=t.at(s,(random()>.5?-1:1)*(t.width+d))
      const clear=clearance(p.x,p.z),gy=ground(p.x,p.z)
      if(clear<=3.2||(loc.waterColor!=null&&gy<=waterLevel+.2))continue
      const sz=.35+random()**2*1.65
      rockItems.push({v:i%3,casts:sz>=.7&&d<=24,x:p.x,y:gy-sz*.22,z:p.z,rx:random()*3,ry:random()*6,rz:random()*3,sx:sz*(1.05+random()*.55),sy:sz*(.58+random()*.42),sz:sz*(.85+random()*.45),s:.68+random()*.46})
    }
    addChunkedScatter(rockVariants,rockMat,rockItems,false,(c,it)=>c.setScalar(it.s))
  }else{
    // Non-Earth planets: scatter rocks across 3 distinct rock geometries in 4x4 chunks with near/far shadow split
    const rockItems=[]
    for(let i=0;i<5200;i++){
      const d=random()**2*54+1.5,s=random()*t.length,p=t.at(s,(random()>.5?-1:1)*(t.width+d))
      const clear=clearance(p.x,p.z)
      const size=max(0,min((clear-.7)*.6,.16+random()**5*(min(t.id,3)*1.72+4)))
      if(!size)continue
      const baseH=min(ground(p.x,p.z),ground(p.x+size*.6,p.z),ground(p.x-size*.6,p.z),ground(p.x,p.z+size*.6),ground(p.x,p.z-size*.6))
      const ry=min(ground(p.x,p.z)-size*.22,baseH+size*.15)
      rockItems.push({v:i%3,casts:size>=.7&&d<=24,x:p.x,y:ry,z:p.z,rx:random(),ry:random()*6,rz:random(),sx:size*(1.05+random()*.45),sy:size*(.68+random()*.38),sz:size*(.82+random()*.38),s:.3+random()*.71})
    }
    addChunkedScatter(rockVariants,stone,rockItems,false,(c,it)=>c.setScalar(it.s))
  }
  return {stone,rocks:boulder,ground,clearance,waterMap}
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
  const white=new T.MeshBasicMaterial({color:0xf4efe3})
  const amberRef=new T.MeshBasicMaterial({color:0xf2a93b})

  let roadMat
  if(isEarth){
    const er=earthRoadTextures(loc.roadStyle)
    roadMat=new T.MeshStandardMaterial({
      color:0xffffff,map:er.map,roughnessMap:er.roughnessMap,normalMap:er.normalMap,
      normalScale:new T.Vector2(loc.roadStyle==='paris_cobble'?.85:.36,loc.roadStyle==='paris_cobble'?.85:.36),
      roughness:loc.roadStyle==='shuto'?.90:.96,metalness:0.0
    })
  }else{
    const {map:asphalt,roughnessMap:roadRough}=dustPair()
    roadMat=new T.MeshStandardMaterial({
      color:pv.roadColor||0xffffff,map:asphalt,roughnessMap:roadRough,
      normalMap:lunarMap(lunarNormals,4),normalScale:new T.Vector2(.55,.55),roughness:.96
    })
  }
  ribbon(scene,t,0,t.length,-t.width,t.width,roadMat,0,Math.round(t.length/24))
  const place=(g,s,lane,y,m,w,h,l)=>{
    const p=t.at(s,lane),obj=box(g,m,w,h,l,p.x,y+t.height(s),p.z)
    obj.rotation.set(Math.atan(t.grade(s)),-p.yaw,0,'YXZ')
    return obj
  }

  const rs=isEarth?loc.railStyle:'space'
  const edge=texture(128,512,(ctx,w,h)=>{
    if(rs==='paris_iron'){
      ctx.fillStyle='#6c6964';ctx.fillRect(0,0,w,h);ctx.fillStyle='#52504c';ctx.fillRect(0,0,w,h/2)
      ctx.fillStyle='#8c877e';ctx.fillRect(0,0,12,h);ctx.fillRect(w-12,0,12,h)
    }else if(rs==='yosemite_stone'){
      ctx.fillStyle='#83878c';ctx.fillRect(0,0,w,h);ctx.fillStyle='#686c72';ctx.fillRect(0,0,w,h/2)
    }else if(rs==='giza_sandstone'){
      ctx.fillStyle='#b89a6a';ctx.fillRect(0,0,w,h);ctx.fillStyle='#9c7f52';ctx.fillRect(0,0,w,h/2)
    }else if(rs==='nps_timber'){
      ctx.fillStyle='#8a5838';ctx.fillRect(0,0,w,h);ctx.fillStyle='#6c4228';ctx.fillRect(0,0,w,h/2)
    }else if(isEarth){
      ctx.fillStyle='#787c82';ctx.fillRect(0,0,w,h);ctx.fillStyle='#62666c';ctx.fillRect(0,0,w,h/2)
      ctx.fillStyle='#b5b8bc';ctx.fillRect(0,0,10,h);ctx.fillRect(w-10,0,10,h)
    }else{
      ctx.fillStyle='#434347';ctx.fillRect(0,0,w,h);ctx.fillStyle='#df4919';ctx.fillRect(0,0,w,h/2)
      ctx.fillStyle='#e4ddd2';ctx.fillRect(0,0,14,h);ctx.fillRect(w-14,0,14,h)
    }
  })

  const railTex=texture(256,128,(c,w,h)=>{
    if(rs==='tokyo_shuto'){
      c.fillStyle='#8a8f96';c.fillRect(0,0,w,h)
      c.fillStyle='#686d75';c.fillRect(0,0,w,h*.18)
      for(let y=h*.28;y<h*.9;y+=16){c.fillStyle='#70757e';c.fillRect(0,y,w,4)}
      c.fillStyle='#e6b23c';c.fillRect(0,h*.65,w,h*.08)
    }else if(rs==='paris_iron'){
      c.fillStyle='#1d2420';c.fillRect(0,0,w,h)
      c.fillStyle='#3a453f';c.fillRect(0,0,w,h*.28)
      c.fillStyle='#b89448';c.fillRect(0,h*.30,w,h*.10)
    }else if(rs==='yosemite_stone'){
      c.fillStyle='#7f8388';c.fillRect(0,0,w,h)
      for(let y=0;y<h;y+=32)for(let x=(y/32%2)*32;x<w;x+=64){
        c.fillStyle=`rgb(${120+floor(rand()*36)},${122+floor(rand()*32)},${126+floor(rand()*30)})`
        c.fillRect(x+2,y+2,60,28)
      }
    }else if(rs==='giza_sandstone'){
      c.fillStyle='#c4a26a';c.fillRect(0,0,w,h)
      c.fillStyle='#a88754';c.fillRect(0,h*.5,w,4)
    }else if(rs==='nps_timber'){
      c.fillStyle='#6b4730';c.fillRect(0,0,w,h)
      c.fillStyle='#4f3220';c.fillRect(0,h*.33,w,6);c.fillRect(0,h*.68,w,6)
    }else if(rs==='fuji_guardrail'){
      c.fillStyle='#e6eaee';c.fillRect(0,0,w,h)
      c.fillStyle='#c2c8ce';c.fillRect(0,h*.38,w,h*.24)
    }else if(isEarth){
      c.fillStyle='#8c929a';c.fillRect(0,0,w,h)
      c.fillStyle='#b5bcc4';c.fillRect(0,0,w,h*.32)
      c.fillStyle='#666c75';c.fillRect(0,h*.32,w,6)
    }else{
      c.fillStyle='#24272d';c.fillRect(0,0,w,h)
      c.fillStyle='#a6acb3';c.fillRect(0,0,w,h*.33)
      c.fillStyle='#16181c';c.fillRect(0,h*.33,w,4)
      c.fillStyle='#ff541a';c.fillRect(0,h*.68,w,h*.12)
    }
  })
  const railMat=new T.MeshStandardMaterial({map:railTex,metalness:rs==='yosemite_stone'||rs==='giza_sandstone'||rs==='nps_timber'?.06:.34,roughness:rs==='yosemite_stone'||rs==='giza_sandstone'?.92:.58})
  railMat.side=T.DoubleSide
  const edgeMat=new T.MeshStandardMaterial({map:edge})
  const parisPostMat=rs==='paris_iron'?metal(0x1f2822,.45,.45):null
  const parisCapMat=rs==='paris_iron'?metal(0xb89448,.65,.32):null
  const masonryPostMat=rs==='nps_timber'?metal(0x633e24,.06,.9):rs==='yosemite_stone'?metal(0x7c8086,.06,.9):null
  const railH=rs==='tokyo_shuto'?0.68:rs==='yosemite_stone'?0.62:0.46
  for(const k of [-1,1]){
    const off=k*(t.width-.4)
    ribbon(scene,t,0,t.length,off-.36,off+.36,edgeMat,.017,Math.round(t.length/9))
    const lane=k*(t.width+.05)
    const rPts=[],rUv=[],rIdx=[],steps=Math.ceil(t.length/1.8)
    const prof=[[-.16,.02],[-.16,railH],[.16,railH],[.16,.02]]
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
    mesh(scene,rGeo,railMat).castShadow=true

    for(let s=0;s<t.length;s+=10){
      if(rs==='swiss_pass'){
        place(fixed,s,lane,.48,white,.18,1.08,.18)
        place(fixed,s,lane,.82,black,.20,.26,.20)
        place(fixed,s,lane,.98,bright,.21,.10,.21)
      }else if(rs==='paris_iron'){
        place(fixed,s,lane,.42,parisPostMat,.18,.95,.18)
        place(fixed,s,lane,.92,parisCapMat,.20,.09,.20)
      }else if(rs==='tokyo_shuto'||rs==='nyc_fdr'||rs==='fuji_guardrail'||rs==='sf_coastal'||rs==='giza_sandstone'){
        place(fixed,s,lane,.48,rs==='fuji_guardrail'?white:silver,.18,.96,.18)
        place(fixed,s,lane,.88,k<0?amberRef:white,.22,.16,.22)
      }else if(rs==='nps_timber'||rs==='yosemite_stone'){
        place(fixed,s,lane,.44,masonryPostMat,.26,.92,.26)
      }else{
        place(fixed,s,lane,.44,black,.21,1.14,.22)
        place(fixed,s,lane,.93,bright,.239,.34,.24)
        place(fixed,s,lane,.72,white,.236,.061,.238)
      }
    }
  }

  const arrows=texture(512,1024,(c,w,h)=>{
    c.fillStyle='#383c41';c.fillRect(0,0,w,h)
    for(let i=0;i<h;i+=20){c.fillStyle='#1b1c1e';c.fillRect(0,i,w,3)}
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(53,288+i*288);c.lineTo(256,130+i*288);c.lineTo(459,288+i*288)
      c.lineWidth=46;c.strokeStyle=isEarth?'#f0b429':'#ff6019';c.stroke()
    }
    c.fillStyle='#f9eee4';c.fillRect(5,0,10,h);c.fillRect(w-15,0,10,h)
  })
  const rampMat=new T.MeshStandardMaterial({map:arrows,side:T.DoubleSide})
  for(const r of t.ramps){
    const rise=rampRise(r,planet.gravity),mega=r.rise>=1.1,trim=mega?megaCol:(isEarth?amberRef:bright)
    const h=f=>.028+rise*f
    ribbon(scene,t,r.s,r.s+r.len,r.lane-r.w/2,r.lane+r.w/2,rampMat,h)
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

  const moving=[],rockHazards=[]
  for(const h of t.hazards){
    const p=t.at(h.s,h.lane)
    if(h.type==='rock'){
      rockHazards.push({x:p.x,y:t.height(h.s)+.32,z:p.z,ry:h.s})
      for(const k of [-1,1])place(fixed,h.s-1,h.lane+k*2,.6,isEarth?amberRef:bright,.17,1.2,.17)
    }else{
      const g=new T.Group()
      box(g,black,4.6,1.55,1.28,0,.76,0,.12)
      for(let j=-3;j<=3;j++)box(g,isEarth?amberRef:bright,.31,1.19,1.31,j*.59,.79,0).rotation.z=-.38
      box(g,silver,4.6,.095,1.34,0,1.48,0)
      for(const k of [-1,1])box(g,white,.19,.28,.22,k*1.98,1.69,0)
      batch(g);g.position.set(p.x,t.height(h.s),p.z);g.rotation.set(Math.atan(t.grade(h.s)),-p.yaw,0,'YXZ');scene.add(g)
      if(h.type==='slider')moving.push({g,h})
    }
  }
  const instObj=new T.Object3D()
  if(rockHazards.length){
    const rInst=new T.InstancedMesh(rock.rocks,rock.stone,rockHazards.length)
    for(let i=0;i<rockHazards.length;i++){
      const rh=rockHazards[i]
      instObj.position.set(rh.x,rh.y,rh.z)
      instObj.rotation.set(0,rh.ry,0)
      instObj.scale.set(2.3,2.19,2.2)
      instObj.updateMatrix()
      rInst.setMatrixAt(i,instObj.matrix)
    }
    rInst.instanceMatrix.needsUpdate=true
    rInst.computeBoundingSphere()
    rInst.castShadow=true;rInst.receiveShadow=true
    scene.add(rInst)
  }else{
    rock.rocks?.dispose()
  }

  const chevron=texture(128,128,c=>{
    c.fillStyle='#171719';c.fillRect(0,0,128,128)
    c.fillStyle=isEarth?(loc.roadStyle==='swiss_pass'||loc.roadStyle==='paris_cobble'?'#f2f4f7':'#f0b429'):'#ff5b20'
    c.beginPath();c.moveTo(10,9);c.lineTo(63,9);c.lineTo(118,64);c.lineTo(63,119);c.lineTo(10,119);c.lineTo(65,64);c.fill()
  })
  const signMat=new T.MeshBasicMaterial({map:chevron,side:T.DoubleSide})
  const chevrons=[]
  for(let s=20;s<t.length;s+=19){
    const bend=t.curveAt(s)
    if(abs(bend)<.009)continue
    const side=-Math.sign(bend),lane=side*(t.width+.85)
    const p=t.at(s,lane)
    chevrons.push({x:p.x,y:t.height(s)+1.96,z:p.z,ry:-p.yaw-side*1.1,rz:side===1?PI:0})
    place(fixed,s,lane,.84,silver,.15,2,.15)
  }
  if(chevrons.length){
    const chevGeo=new T.PlaneGeometry(2.7,2.7)
    const chevInst=new T.InstancedMesh(chevGeo,signMat,chevrons.length)
    for(let i=0;i<chevrons.length;i++){
      const ch=chevrons[i]
      instObj.position.set(ch.x,ch.y,ch.z)
      instObj.rotation.set(0,ch.ry,ch.rz)
      instObj.scale.set(1,1,1)
      instObj.updateMatrix()
      chevInst.setMatrixAt(i,instObj.matrix)
    }
    chevInst.instanceMatrix.needsUpdate=true
    chevInst.computeBoundingSphere()
    chevInst.castShadow=false;chevInst.receiveShadow=false
    scene.add(chevInst)
  }else{
    signMat.dispose();chevron.dispose()
  }

  const gTrim=isEarth?(loc.roadStyle==='paris_cobble'?metal(0xb89448,.6,.35):loc.roadStyle==='shuto'?metal(0x0c5e3a,.2,.55):amberRef):bright
  for(let j=0;j<t.gates;j++){
    const s=j?j*t.length/t.gates:-15
    for(const k of [-1,1]){
      const lane=k*(t.width-.07)
      place(fixed,s,lane,3,black,.66,6,.67)
      place(fixed,s,lane,3.14,gTrim,.72,5.43,.72)
      place(fixed,s,lane,5.94,white,.74,.35,.76)
      place(fixed,s,lane-k*1.08,6.24,black,2.85,.65,.72)
      place(fixed,s,lane-k*1.08,6,gTrim,2.83,.135,.743)
    }
  }

  const grid=texture(128,128,c=>{
    c.fillStyle='#191919';c.fillRect(0,0,128,128);c.fillStyle='#e0e0df';c.fillRect(0,0,64,64);c.fillRect(64,64,64,64)
  })
  grid.repeat.set(t.width,1)
  ribbon(scene,t,-15,-13.1,-t.width,t.width,new T.MeshStandardMaterial({map:grid}),.021)

  const bannerText=isEarth?planetTrackName('earth',t.id).toUpperCase()+'  /  FINISH':'S E L E N E    /    F I N I S H'
  const bannerAccent=isEarth?(loc.roadStyle==='shuto'?'#0c5e3a':loc.roadStyle==='paris_cobble'?'#8a6d36':'#1f4d78'):'#ff551f'
  const banner=texture(2048,128,(c,w,h)=>{
    c.fillStyle='#15181c';c.fillRect(0,0,w,h)
    c.fillStyle=bannerAccent;c.fillRect(0,0,280,h);c.fillRect(w-280,0,280,h)
    c.textAlign='center';c.fillStyle='white';c.font='italic 900 72px Arial';c.fillText(bannerText,1024,90)
  })
  const end=t.at(-15)
  const bannerMesh=mesh(scene,new T.PlaneGeometry(t.width*2,1.46),new T.MeshBasicMaterial({map:banner,side:T.DoubleSide}),end.x,6.6,end.z)
  bannerMesh.rotation.y=-end.yaw;bannerMesh.castShadow=false;bannerMesh.receiveShadow=false
  batch(fixed)
  fixed.traverse(c=>{if(c.isMesh&&c.material?.isMeshBasicMaterial){c.castShadow=false;c.receiveShadow=false}})
  return moving
}

const _boostPadActive=new T.Color('#48e5ff')
const _boostPadCool=new T.Color('#38d9ff').multiplyScalar(.55)
const _boostHaloActive=new T.Color('#38d9ff').multiplyScalar(2.2)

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

  const padGeo=new T.PlaneGeometry(1.9,2.35)
  const padMat=new T.MeshBasicMaterial({
    map,color:0xffffff,
    transparent:true,opacity:.92,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,toneMapped:false
  })
  const padInst=new T.InstancedMesh(padGeo,padMat,pads.length)
  padInst.castShadow=false;padInst.receiveShadow=false

  const haloGeo=new T.RingGeometry(.62,.85,24)
  const haloMat=new T.MeshBasicMaterial({
    color:0xffffff,
    transparent:true,opacity:.65,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,toneMapped:false
  })
  const haloInst=new T.InstancedMesh(haloGeo,haloMat,pads.length)
  haloInst.castShadow=false;haloInst.receiveShadow=false

  const mat4=new T.Matrix4(),pos=new T.Vector3(),quat=new T.Quaternion(),scl=new T.Vector3()
  const euler=new T.Euler(0,0,0,'YXZ'),tmpCol=new T.Color()
  const items=pads.map((pad,i)=>{
    const p=t.at(pad.s,pad.lane),y=t.height(pad.s),slope=Math.atan(t.grade(pad.s))
    euler.set(-PI/2+slope,-p.yaw,0,'YXZ')
    quat.setFromEuler(euler)
    const qCopy=quat.clone()
    pos.set(p.x,y+.045,p.z);scl.set(pad.r,pad.r,1)
    mat4.compose(pos,qCopy,scl)
    padInst.setMatrixAt(i,mat4)
    tmpCol.copy(_boostPadActive).multiplyScalar(1.9)
    padInst.setColorAt(i,tmpCol)

    pos.set(p.x,y+.24,p.z);scl.set(pad.r,pad.r,1)
    mat4.compose(pos,qCopy,scl)
    haloInst.setMatrixAt(i,mat4)
    haloInst.setColorAt(i,_boostHaloActive)
    return {x:p.x,z:p.z,baseY:y,r:pad.r,quat:qCopy}
  })
  padInst.instanceMatrix.needsUpdate=true
  if(padInst.instanceColor)padInst.instanceColor.needsUpdate=true
  padInst.computeBoundingSphere()
  haloInst.instanceMatrix.needsUpdate=true
  if(haloInst.instanceColor)haloInst.instanceColor.needsUpdate=true
  haloInst.computeBoundingSphere()
  if(haloInst.boundingSphere)haloInst.boundingSphere.radius+=.2
  scene.add(padInst,haloInst)

  return (racePads,time=0)=>{
    let matDirty=false,colDirty=false
    for(let i=0;i<items.length;i++){
      const it=items[i],cd=racePads?.[i]?.cooldown||0
      if(cd>0){
        const frac=1-Math.min(1,cd/boostPadRespawn)
        pos.set(it.x,it.baseY+.24,it.z);scl.set(0,0,0)
        mat4.compose(pos,it.quat,scl)
        haloInst.setMatrixAt(i,mat4)
        tmpCol.copy(_boostPadCool).multiplyScalar(.22+.32*frac)
        padInst.setColorAt(i,tmpCol)
        matDirty=true;colDirty=true
      }else{
        const pulse=.88+.12*sin(time*5.5+i*1.1)
        const hScale=it.r*(.94+.08*sin(time*5.5+i))
        pos.set(it.x,it.baseY+.24+.09*sin(time*4.5+i),it.z);scl.set(hScale,hScale,1)
        mat4.compose(pos,it.quat,scl)
        haloInst.setMatrixAt(i,mat4)
        tmpCol.copy(_boostHaloActive).multiplyScalar(.85*pulse)
        haloInst.setColorAt(i,tmpCol)
        tmpCol.copy(_boostPadActive).multiplyScalar(1.75+.35*pulse)
        padInst.setColorAt(i,tmpCol)
        matDirty=true;colDirty=true
      }
    }
    if(matDirty)haloInst.instanceMatrix.needsUpdate=true
    if(colDirty){
      if(padInst.instanceColor)padInst.instanceColor.needsUpdate=true
      if(haloInst.instanceColor)haloInst.instanceColor.needsUpdate=true
    }
  }
}
