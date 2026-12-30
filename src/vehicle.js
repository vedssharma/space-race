import * as T from 'three'
import {damageBody, underbody, getWearNoiseTex, applySurfaceWearMaterial, applyTireWearMaterial} from './bodywork.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export const paintColors=['#f2eee6','#fb5624','#488edd','#ffd238','#21b69e','#454853']
const COMP_MAP=[0,2,1,3]

let _plumeTex=null
const _coreGeoByKind={}
const _plasmaGeoByKind={}
const _fxGeoByStyle={}
let _ghostMat=null

function getPlumeTex(){
  if(!_plumeTex){
    const pCan=document.createElement('canvas');pCan.width=32;pCan.height=128
    const pCtx=pCan.getContext('2d'),pGrad=pCtx.createLinearGradient(0,0,0,128)
    pGrad.addColorStop(0,'rgba(255,255,255,1)')
    pGrad.addColorStop(.25,'rgba(255,255,255,0.85)')
    pGrad.addColorStop(.65,'rgba(255,255,255,0.34)')
    pGrad.addColorStop(1,'rgba(255,255,255,0)')
    pCtx.fillStyle=pGrad;pCtx.fillRect(0,0,32,128)
    _plumeTex=new T.CanvasTexture(pCan)
    _plumeTex.userData.shared=true
  }
  return _plumeTex
}
function getThrusterGeos(formula){
  const key=formula?'f1':'std'
  if(!_coreGeoByKind[key]){
    const cg=new T.ConeGeometry(formula?.11:.075,formula?1.65:1.35,12,1,true)
    cg.translate(0,formula?-.825:-.675,0);cg.rotateX(-Math.PI/2)
    cg.userData.shared=true
    _coreGeoByKind[key]=cg
  }
  if(!_plasmaGeoByKind[key]){
    const pg=new T.ConeGeometry(formula?.20:.145,formula?2.55:2.15,14,1,true)
    pg.translate(0,formula?-1.275:-1.075,0);pg.rotateX(-Math.PI/2)
    pg.userData.shared=true
    _plasmaGeoByKind[key]=pg
  }
  return {coreGeo:_coreGeoByKind[key],plasmaGeo:_plasmaGeoByKind[key]}
}
function getFxGeo(bStyle){
  if(bStyle==='jet')return null
  if(!_fxGeoByStyle[bStyle]){
    const geo=(bStyle==='rings'||bStyle==='rainbow')?new T.TorusGeometry(.13,.020,6,20)
      :bStyle==='vortex'?new T.TorusGeometry(.135,.018,6,18)
      :bStyle==='lightning'?new T.BoxGeometry(.026,.026,.75)
      :bStyle==='bubbles'?new T.SphereGeometry(.075,10,8)
      :new T.OctahedronGeometry(.07,0)
    geo.userData.shared=true
    _fxGeoByStyle[bStyle]=geo
  }
  return _fxGeoByStyle[bStyle]
}
function getGhostMaterial(){
  if(!_ghostMat){
    _ghostMat=new T.MeshStandardMaterial({
      color:0x38d9ff,emissive:0x1a9cff,emissiveIntensity:.75,
      transparent:true,opacity:.32,depthWrite:false,roughness:.25,side:T.DoubleSide
    })
    _ghostMat.userData.shared=true
  }
  return _ghostMat
}
function ensureIndexed(g){
  if(g.index)return g
  const count=g.attributes.position.count
  const idx=count<=65535?new Uint16Array(count):new Uint32Array(count)
  for(let i=0;i<count;i++)idx[i]=i
  g.setIndex(new T.BufferAttribute(idx,1))
  return g
}
function matNeedsUv(mat){
  return Boolean(mat&&(mat.map||mat.normalMap||mat.roughnessMap||mat.emissiveMap))
}

export const metal=(color,metalness=.38,roughness=.45)=>new T.MeshStandardMaterial({color,metalness,roughness})
export function mesh(parent,geo,mat,x=0,y=0,z=0){
  const item=new T.Mesh(geo,mat)
  item.position.set(x,y,z)
  item.receiveShadow=true;item.castShadow=!mat?.isMeshBasicMaterial
  parent.add(item)
  return item
}
export function box(parent,m,w,h,l,x,y,z,r=0){
  return mesh(parent,r?new RoundedBoxGeometry(w,h,l,2,r):new T.BoxGeometry(w,h,l),m,x,y,z)
}
// Combine fixed parts sharing a finish, keeping suspension and tires separate.
export function batch(group){
  const groups=new Map()
  const children=group.children.slice()
  for(let i=0;i<children.length;i++){
    const child=children[i]
    if(!child.isMesh)continue
    child.updateMatrix()
    const g=child.geometry.clone()
    g.userData={}
    ensureIndexed(g)
    g.applyMatrix4(child.matrix)
    let bucket=groups.get(child.material)
    if(!bucket){
      bucket={geos:[],castShadow:false,receiveShadow:false}
      groups.set(child.material,bucket)
    }
    bucket.geos.push(g)
    if(child.castShadow)bucket.castShadow=true
    if(child.receiveShadow)bucket.receiveShadow=true
    group.remove(child)
    if(!child.geometry.userData?.shared)child.geometry.dispose()
  }
  for(const [m,bucket] of groups){
    const {geos}=bucket
    let keepUv=matNeedsUv(m)
    if(keepUv){
      for(let i=0;i<geos.length;i++){
        if(!geos[i].attributes.uv){keepUv=false;break}
      }
    }
    if(!keepUv){
      for(let i=0;i<geos.length;i++)if(geos[i].attributes.uv)geos[i].deleteAttribute('uv')
    }
    const merged=geos.length===1?geos[0]:mergeGeometries(geos,false)
    if(geos.length>1)for(let i=0;i<geos.length;i++)geos[i].dispose()
    if(merged){
      const item=new T.Mesh(merged,m)
      item.castShadow=bucket.castShadow&&!m?.isMeshBasicMaterial
      item.receiveShadow=bucket.receiveShadow
      group.add(item)
    }
  }
}
function surface(parent,mat,rows,flip=false){
  const points=[],indices=[]
  for(let i=0;i<rows.length;i++){
    for(let j=0;j<rows[i].length;j++){
      const n=points.length/3,w=rows[i].length
      points.push(...rows[i][j])
      if(i&&j){
        if(flip)indices.push(n-w-1,n,n-w,n-w-1,n-1,n)
        else indices.push(n-w-1,n-w,n,n-w-1,n,n-1)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  mat.side=T.DoubleSide
  return mesh(parent,geo,mat)
}

function resolveLook(look){
  const defBoost={style:'jet',core:'#ffffff',outer:'#38d9ff',secondary:null,light:'#66ccff',particle:'#70d8ff',hud:'#38d9ff'}
  if(typeof look==='string'){
    return {
      body:{color:look,metalness:.49,roughness:.235,clearcoat:.93,clearcoatRoughness:.105,accent:look===paintColors[0]?'#ff4b0a':'#eee9d6'},
      decal:{pattern:'twin',color:null,secondary:null,tertiary:null,emissive:0},
      tires:{rimStyle:'stock',rubber:'#19191b',rim:'#85888b',spoke:null,wall:null,wallEmissive:0,hub:look===paintColors[0]?'#ff4b0a':'#eee9d6',metalness:.78,roughness:.26},
      boost:defBoost
    }
  }
  const body=look?.body||{color:paintColors[0],metalness:.49,roughness:.235,clearcoat:.93,clearcoatRoughness:.105,accent:'#ff4b0a'}
  const decal=look?.decal||{pattern:'twin',color:null,secondary:null,tertiary:null,emissive:0}
  const tires=look?.tires||{rimStyle:'stock',rubber:'#19191b',rim:'#85888b',spoke:'#3c4146',wall:null,wallEmissive:0,hub:'#ff4b0a',metalness:.78,roughness:.26}
  const boost=look?.boost||defBoost
  return {body,decal,tires,boost}
}

export function vehicleLookKey(spec,look){
  const {decal,tires,boost}=resolveLook(look)
  return `${spec?.id||spec?.number||''}|${spec?.style||''}|${decal.pattern||'twin'}|${tires.rimStyle||'stock'}|${tires.wall?1:0}|${boost.style||'jet'}`
}

function spanTube(parent,mat,x1,y1,z1,x2,y2,z2,r=.024){
  const dx=x2-x1,dy=y2-y1,dz=z2-z1
  const s=mesh(parent,new T.CylinderGeometry(r,r,Math.hypot(dx,dy,dz),8),mat,(x1+x2)*.5,(y1+y2)*.5,(z1+z2)*.5)
  s.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,dy,dz).normalize())
  return s
}

function drawRoofAndDeckDecals(body,pattern,mats,sections,cabin,k,flip,drawRoof=true){
  const {p1,p2,p3}=mats
  const strip=(rows,mat,o=0,w1=0,w2=.16)=>surface(body,mat,rows.map(([z,x,y])=>[[k*w1,y+o,z],[k*w2,y+o-.004,z]]),flip)
  if(pattern==='twin'||pattern==='flank'){
    strip(sections,p1,.009,.026,.168)
    if(drawRoof)strip(cabin,p1,.019,.025,.168)
    if(pattern==='flank')
      surface(body,p1,sections.slice(6,36).map(([z,x,y])=>[[k*(x*.997+.009),(y-.095)*.8+.75*.2,z],[k*(x*.991+.009),(y-.095)*.35+.75*.65,z]]),flip)
  }else if(pattern==='wide'){
    strip(sections,p1,.010,0,.22)
    strip(sections,p1,.005,.26,.295)
    if(drawRoof)strip(cabin,p1,.020,0,.22)
  }else if(pattern==='wide_border'){
    strip(sections,p1,.010,0,.185)
    strip(sections,p2,.009,.195,.255)
    if(drawRoof){strip(cabin,p1,.020,0,.185);strip(cabin,p2,.019,.195,.255)}
  }else if(pattern==='pinstripe'){
    strip(sections,p1,.009,.08,.112)
    strip(sections,p1,.006,.34,.368)
    if(drawRoof)strip(cabin,p1,.019,.08,.112)
  }else if(pattern==='tricolor'){
    strip(sections,p3,.011,0,.075)
    strip(sections,p2,.010,.080,.150)
    strip(sections,p1,.009,.155,.215)
    if(drawRoof){
      strip(cabin,p3,.021,0,.075)
      strip(cabin,p2,.020,.080,.150)
      strip(cabin,p1,.019,.155,.215)
    }
    surface(body,p2,sections.slice(6,36).map(([z,x,y])=>[[k*(x*.997+.009),(y-.095)*.82+.75*.18,z],[k*(x*.994+.009),(y-.095)*.56+.75*.44,z]]),flip)
    surface(body,p1,sections.slice(6,36).map(([z,x,y])=>[[k*(x*.994+.009),(y-.095)*.56+.75*.44,z],[k*(x*.990+.009),(y-.095)*.30+.75*.70,z]]),flip)
  }else if(pattern==='chevron'){
    const chev=rows=>rows.map(([z,x,y],i)=>{const s=i/Math.max(1,rows.length-1);const shift=.12+.24*Math.abs(s-.35);return [[k*shift,y+.009,z],[k*(shift+.16),y+.006,z]]})
    surface(body,p1,chev(sections),flip)
    surface(body,p2,sections.map(([z,x,y])=>[[0,y+.010,z],[k*.095,y+.008,z]]),flip)
    if(drawRoof){strip(cabin,p1,.020,0,.14);strip(cabin,p2,.019,.145,.24)}
  }else if(pattern==='checkered'){
    for(let i=2;i<sections.length-3;i+=2){
      const m=i%4===2?p1:p2
      surface(body,m,sections.slice(i,i+2).map(([z,x,y])=>[[0,y+.010,z],[k*.135,y+.008,z]]),flip)
      surface(body,m===p1?p2:p1,sections.slice(i,i+2).map(([z,x,y])=>[[k*.135,y+.008,z],[k*.27,y+.005,z]]),flip)
    }
    for(let i=6;i<35;i+=3){
      const m=(i/3)%2?p1:p2
      surface(body,m,sections.slice(i,i+2).map(([z,x,y])=>[[k*(x*.996+.009),(y-.095)*.78+.75*.22,z],[k*(x*.991+.009),(y-.095)*.38+.75*.62,z]]),flip)
    }
    if(drawRoof)strip(cabin,p1,.019,.02,.15)
  }
}

export function vehicle(spec,look,plateNumber=spec.number,options={}){
  const isGhost=Boolean(options?.ghost)
  const root=new T.Group(),body=new T.Group(),wheels=[],wheelSpins=[]
  root.add(body)
  const wearUniforms=isGhost?null:{
    uWearAmount:{value:new T.Vector2(0,0)},
    uWearColor:{value:new T.Color(0xb8b3aa)},
    uWearWet:{value:0},
    uWearMap:{value:getWearNoiseTex()}
  }
  const {body:bodySpec,decal:decalSpec,tires:tireSpec,boost:boostSpec}=resolveLook(look)
  const ghostMat=isGhost?getGhostMaterial():null
  const color=bodySpec.color
  const paint=ghostMat||new T.MeshPhysicalMaterial({color,metalness:bodySpec.metalness??.49,roughness:bodySpec.roughness??.235,clearcoat:bodySpec.clearcoat??.93,clearcoatRoughness:bodySpec.clearcoatRoughness??.105})
  const black=ghostMat||metal(0x181a1e,.46,.39)
  const glass=ghostMat||new T.MeshPhysicalMaterial({color:0x0b1620,roughness:.05,metalness:.14,clearcoat:1,clearcoatRoughness:.04,transparent:true,opacity:.74})
  const alloy=ghostMat||metal(0x85888b,.78,.26)
  const accentColor=decalSpec.color||bodySpec.accent||(color===paintColors[0]?0xff4b0a:0xeee9d6)
  const makeDecalMat=(col,em=0,m=.32,r=.31)=>em?new T.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:em,metalness:.35,roughness:.22}):metal(col,m,r)
  const orange=ghostMat||makeDecalMat(accentColor,decalSpec.emissive||0)
  const accent2=ghostMat||(decalSpec.secondary?makeDecalMat(decalSpec.secondary,(decalSpec.emissive||0)*.35):makeDecalMat(0x181a1e,0,.46,.39))
  const accent3=ghostMat||(decalSpec.tertiary?makeDecalMat(decalSpec.tertiary,0):makeDecalMat(0x3c4146,0,.76,.31))
  const red=ghostMat||new T.MeshBasicMaterial({color:new T.Color(1.4,0.12,0.06),toneMapped:false})
  const white=ghostMat||new T.MeshBasicMaterial({color:new T.Color(1.7,1.78,1.88),toneMapped:false})
  const amber=ghostMat||new T.MeshBasicMaterial({color:new T.Color(1.7,0.92,0.14),toneMapped:false})
  const dark=ghostMat||metal(0x070809,.19,.76)
  const trim=ghostMat||metal(0x3c4146,.76,.31)
  if(!isGhost){
    applySurfaceWearMaterial(paint,wearUniforms)
    applySurfaceWearMaterial(orange,wearUniforms)
    applySurfaceWearMaterial(accent2,wearUniforms)
    applySurfaceWearMaterial(accent3,wearUniforms)
    applySurfaceWearMaterial(black,wearUniforms)
    applySurfaceWearMaterial(trim,wearUniforms)
  }
  const brakeLights=ghostMat?[ghostMat,ghostMat]:[-1,1].map(()=>new T.MeshBasicMaterial({color:new T.Color(1.5,0.14,0.07),toneMapped:false}))
  const shell=ghostMat||metal(0x591208,.36,.24)
  const rotorMat=ghostMat||new T.MeshStandardMaterial({color:0x585c63,metalness:.85,roughness:.3,emissive:0xff3b08,emissiveIntensity:0})

  const style=spec.style||(spec.number==='46'?'heavy':spec.number==='21'?'sport':'gt')
  const heavy=style==='heavy',sport=style==='sport',rally=style==='rally',hyper=style==='hypercar',trophy=style==='trophy',formula=style==='formula',cyber=style==='cyber'
  const chassisLift=trophy?.135:0
  const roof=heavy?1.73:trophy?1.86:sport?1.39:rally?1.44:hyper?1.24:cyber?1.22:formula?1.08:1.51
  let exhaustLayout=[[-.778,.54,2.44],[-.596,.54,2.44],[.596,.54,2.44],[.778,.54,2.44]]

  if(formula){
    // Dedicated Open-Wheel F1 chassis: narrow monocoque nosecone, multi-element wings, sidepods & exposed wishbones.
    const nose=[[-2.58,.14,.42],[-2.15,.22,.50],[-1.52,.31,.62],[-.72,.38,.74],[.15,.40,.84],[.95,.34,.82],[1.78,.24,.70],[2.32,.16,.62]]
    const fSections=new T.CatmullRomCurve3(nose.map(p=>new T.Vector3(...p))).getPoints(36).map(p=>p.toArray())
    for(const k of [-1,1]){
      const flip=k>0
      surface(body,paint,fSections.map(([z,x,y])=>[[0,y,z],[k*x*.68,y-.03,z],[k*x,y-.13,z],[k*x*.96,.30,z],[0,.28,z]]),flip)
      if(!isGhost&&decalSpec.pattern!=='none'){
        const m1=orange,m2=decalSpec.secondary?accent2:orange
        surface(body,m1,fSections.slice(0,22).map(([z,x,y])=>[[0,y+.008,z],[k*x*.45,y+.004,z]]),flip)
        surface(body,m2,fSections.slice(22).map(([z,x,y])=>[[k*x*.35,y-.01,z],[k*x*.78,y-.08,z]]),flip)
      }
      // Sculpted aerodynamic sidepods & bargeboard floor edge.
      const pod=[[-.68,.38,.76],[-.32,.84,.78],[.35,.86,.74],[1.05,.62,.66],[1.65,.32,.56]]
      const pSections=new T.CatmullRomCurve3(pod.map(p=>new T.Vector3(...p))).getPoints(20).map(p=>p.toArray())
      surface(body,paint,pSections.map(([z,x,y])=>[[k*.30,y,z],[k*(x*.88),y-.03,z],[k*x,y-.14,z],[k*x*.95,.28,z],[k*.30,.28,z]]),flip)
      if(!isGhost&&decalSpec.pattern!=='none')
        surface(body,orange,pSections.slice(4,16).map(([z,x,y])=>[[k*(x*.96+.008),y-.11,z],[k*(x*.98+.008),.42,z]]),flip)
      box(body,dark,.38,.36,.08,k*.58,.55,-.60)
      box(body,black,.56,.04,2.35,k*.62,.27,.45,.01)
      // Front wing cascade & endplates.
      box(body,black,1.22,.038,.44,k*.63,.24,-2.42,.01)
      box(body,orange,1.16,.032,.18,k*.61,.31,-2.28,.01).rotation.x=-.24
      box(body,paint,.045,.28,.58,k*1.23,.34,-2.40,.01)
      box(body,orange,.05,.04,.55,k*1.23,.47,-2.40)
      // Exposed upper & lower carbon wishbone suspension arms to wheel hubs.
      for(const z of [-1.47,1.47]){
        const rootX=k*.26
        spanTube(body,trim,rootX,.62,z-.22,k*1.01,.56,z,.022)
        spanTube(body,trim,rootX,.62,z+.22,k*1.01,.56,z,.022)
        spanTube(body,black,rootX,.34,z-.24,k*1.01,.43,z,.024)
        spanTube(body,black,rootX,.34,z+.24,k*1.01,.43,z,.024)
        spanTube(body,trim,rootX,.68,z-(z<0?-.14:.14),k*.95,.46,z,.018)
      }
      // Open-wheel mirror pods & DRS rear wing endplates.
      box(body,paint,.19,.08,.12,k*.54,.84,-.42,.025)
      box(body,paint,.04,.46,.56,k*.74,1.14,2.14,.01)
      box(body,orange,.045,.05,.54,k*.74,1.35,2.14)
      if(!isGhost)box(body,brakeLights[k<0?0:1],.045,.26,.04,k*.735,1.10,2.41,.01)
    }
    // Carbon floorplank, cockpit tub, Halo hoop, driver helmet, airbox intake & DRS rear wing.
    box(body,black,.78,.055,4.6,0,.27,-.1,.015)
    box(body,dark,.46,.16,.88,0,.64,-.12,.04)
    mesh(body,new T.SphereGeometry(.17,14,10),orange,0,.85,.04)
    if(!isGhost)mesh(body,new T.SphereGeometry(.155,12,8),glass,0,.86,-.02)
    box(body,trim,.05,.06,.55,0,.95,-.42).rotation.x=.52
    mesh(body,new T.TorusGeometry(.27,.03,6,18,Math.PI),trim,0,.88,-.10).rotation.x=Math.PI/2-.22
    box(body,paint,.24,.36,.84,0,1.02,.52,.04)
    box(body,dark,.18,.18,.08,0,1.08,.11,.02)
    box(body,black,.14,.11,.24,0,1.25,.55,.02)
    box(body,black,1.46,.05,.38,0,1.29,2.10,.015).rotation.x=-.14
    box(body,orange,1.46,.04,.22,0,1.38,2.24,.01).rotation.x=-.26
    box(body,trim,.06,.56,.18,0,.96,2.08).rotation.x=-.18
    // Central F1 rain light & mega single rocket exhaust cone.
    if(!isGhost)box(body,red,.08,.16,.06,0,.44,2.38,.015)
    mesh(body,new T.CylinderGeometry(.145,.135,.28,20),alloy,0,.55,2.30).rotation.x=Math.PI/2
    mesh(body,new T.CylinderGeometry(.115,.115,.04,20),dark,0,.55,2.43).rotation.x=Math.PI/2
    exhaustLayout=[[0,.55,2.44]]
  }else{
    // Longitudinal stations: bumper, wheel arches, belt line, rear deck.
    const stations=[[-2.48,.86,.72],[-2.32,1.04,.86],[-1.52,1.11,1],[-.9,1.04,1.02],
      [-.1,.99,1.03],[.79,1.05,1.07],[1.48,1.14,1.12],[2.13,1.1,1.02],[2.32,1,.97]]
    if(heavy){
      stations[0]=[-2.47,.96,.94];stations[1]=[-2.3,1.07,1.02]
      stations[2][2]=1.08;stations[6][2]=1.16;stations[8][2]=1.12
    }else if(trophy){
      stations[0]=[-2.48,.98,1.06];stations[1]=[-2.32,1.10,1.14]
      stations[2][2]=1.20;stations[5]=[.78,1.08,1.18];stations[6]=[1.50,1.15,1.18];stations[8]=[2.32,1.04,1.16]
    }else if(sport){
      stations[0]=[-2.5,.79,.59];stations[1]=[-2.25,1.04,.77]
      stations[5]=[.86,1.12,1.08];stations[7]=[2.16,1.13,.99]
    }else if(rally){
      stations[0]=[-2.44,.88,.66];stations[1]=[-2.22,1.08,.84]
      stations[2]=[-.95,1.14,.98];stations[5]=[.75,1.10,1.08];stations[7]=[2.06,1.10,1.12];stations[8]=[2.22,1.02,1.10]
    }else if(hyper){
      stations[0]=[-2.54,.76,.48];stations[1]=[-2.28,1.02,.68]
      stations[2]=[-1.45,1.12,.92];stations[4]=[-.1,.96,.90];stations[6]=[1.52,1.15,.98];stations[8]=[2.34,1.02,.84]
    }else if(cyber){
      stations[0]=[-2.55,.80,.54];stations[1]=[-2.28,1.06,.74]
      stations[4]=[-.1,.98,.94];stations[6]=[1.54,1.16,1.02];stations[8]=[2.36,1.04,.92]
    }

    const cabin=heavy?
      [[-1.2,.87,1.04],[-.52,.79,roof-.06],[-.31,.79,roof],[1.33,.8,roof],[1.59,.82,roof-.035],[1.98,.97,1.14]]
      :trophy?[[-1.12,.90,1.16],[-.58,.83,roof-.05],[-.28,.83,roof],[.46,.83,roof],[.58,.86,roof-.03],[.68,.95,1.16]]
      :hyper?[[-1.22,.76,.88],[-.48,.60,roof-.05],[-.18,.56,roof],[.32,.56,roof],[.82,.62,roof-.08],[1.78,.72,.92]]
      :cyber?[[-1.32,.80,.88],[-.48,.66,roof-.04],[-.15,.62,roof],[.45,.62,roof],[.96,.68,roof-.06],[1.92,.88,.96]]
      :rally?[[-1.24,.86,.98],[-.48,.76,roof-.05],[-.22,.74,roof],[.55,.74,roof],[1.15,.78,roof-.06],[1.92,.96,1.12]]
      :[[-1.26,.85,1.01],[-.45,.729,roof-.06],[-.21,.706,roof],[sport?.24:.49,.71,roof],[sport?.57:.79,.74,roof-.066],[sport?1.86:1.62,.92,1.095]]

    const sections=new T.CatmullRomCurve3(stations.map(p=>new T.Vector3(...p))).getPoints(42).map(p=>p.toArray())
    const decalMats={p1:orange,p2:accent2,p3:accent3}
    const lowRocker=trophy?.50:.38

    for(const k of [-1,1]){
      const flip=k>0
      surface(body,paint,sections.map(([z,x,y])=>[[0,y,z],[k*x*.42,y-.01,z],[k*x*.62,y-.02,z],[k*x*.82,y+.017,z],[k*x*.9,y+.012,z],[k*x*.985,y-.049,z],[k*x,y-.095,z],[k*x*.986,.75+chassisLift*.4,z],[k*x*.96,.56+chassisLift*.3,z],[k*x*.81,lowRocker,z],[0,lowRocker,z]]),flip)
      if(!isGhost)drawRoofAndDeckDecals(body,decalSpec.pattern,decalMats,sections,cabin,k,flip,true)

      box(body,black,.16,.18,2.1,k*1.01,.41+chassisLift*.4,0,.048)
      if(!isGhost)box(body,orange,.055,.068,1.94,k*1.09,.48+chassisLift*.4,0).rotation.x=-.04
      box(body,black,.26,.085,.14,k*1.03,1.07+chassisLift*.5,-.68,.035)
      if(!isGhost)box(body,orange,.22,.117,.24,k*1.19,1.12+chassisLift*.5,-.68,.045)
      surface(body,glass,cabin.map(([z,x,y])=>[[0,y,z],[k*x*.82,y-.016,z],[k*x,y-.055,z],[k*.93,1+chassisLift*.6,z]]),flip)
      surface(body,paint,cabin.slice(1,5).map(([z,x,y])=>[[0,y+.011,z],[k*x*.82,y-.003,z],[k*x,y-.033,z]]),flip)
      surface(body,paint,cabin.slice(3).map(([z,x,y],i)=>[[k*x,y-.046,z],[k*(i?.964:.78),i?1.06+chassisLift*.6:y-.1,z+.03]]),flip)
      if(!trophy){
        box(body,black,.08,roof-1,.105,k*.835,(roof+1)/2,.36).rotation.z=k*(heavy?.18:.41)
        box(body,black,.08,.312,.67,k*.99,.795,.654,.04).rotation.y=k*.17
      }
      box(body,black,.44,.14,.14,k*.71,.76+chassisLift*.8,-2.374,.055).rotation.y=-k*.23
      if(!isGhost)box(body,white,.445,.045,.051,k*.703,.782+chassisLift*.8,-2.451,.02).rotation.y=-k*.23

      if(heavy){
        box(body,black,.095,.105,1.89,k*.672,roof+.052,.62,.033)
        box(body,trim,.1,.68,.135,k*.89,1.36,1.38).rotation.z=k*.16
        box(body,trim,.093,.63,.14,k*.62,.711,-2.509,.035)
        box(body,black,.138,.156,1.89,k*1.118,.36,0,.043)
        box(body,black,.212,.50,.205,k*.955,.867,2.29,.038)
        if(!isGhost)for(let j=0;j<4;j++)box(body,brakeLights[k<0?0:1],.139,.064,.061,k*.957,.738+j*.105,2.4,.018)
        box(body,trim,.13,.53,.137,k*.84,1.414,1.806).rotation.x=-.59
      }else if(trophy){
        // Desert Trophy Truck: tubular bed cage, lifted fenders & vertical chase bar.
        spanTube(body,trim,k*.84,roof-.08,.62,k*.92,1.18,2.15,.045)
        spanTube(body,black,k*.88,1.46,1.15,k*.88,1.16,1.15,.035)
        box(body,black,.14,.16,1.95,k*1.12,.52,0,.04)
        box(body,trim,.08,.36,.12,k*.72,.78,-2.52,.03)
        box(body,black,.19,.44,.19,k*.96,.94,2.30,.035)
        if(!isGhost)for(let j=0;j<3;j++)box(body,brakeLights[k<0?0:1],.13,.07,.05,k*.96,.82+j*.11,2.40,.015)
      }else if(rally){
        // Group B Rally: quad fog lamps, wide box fender flares, mudflaps & big wing.
        mesh(body,new T.CylinderGeometry(.11,.11,.08,16),alloy,k*.32,.66,-2.48).rotation.x=Math.PI/2
        if(!isGhost)mesh(body,new T.CylinderGeometry(.09,.09,.02,16),white,k*.32,.66,-2.52).rotation.x=Math.PI/2
        mesh(body,new T.CylinderGeometry(.095,.095,.07,16),alloy,k*.58,.64,-2.46).rotation.x=Math.PI/2
        if(!isGhost)mesh(body,new T.CylinderGeometry(.075,.075,.02,16),white,k*.58,.64,-2.50).rotation.x=Math.PI/2
        box(body,paint,.12,.38,.52,k*1.16,1.34,1.96,.02).rotation.x=-.10
        box(body,orange,.06,.34,.18,k*.76,1.24,1.96)
        box(body,orange,.36,.28,.03,k*.96,.30,1.96)
      }else if(hyper){
        // Le Mans LMH: sculpted aero wheel-arch fins & swan-neck wing endplates.
        box(body,black,.06,.38,.52,k*.44,1.18,1.94)
        box(body,paint,.055,.32,.56,k*1.12,1.26,2.04,.02)
        box(body,orange,.06,.04,.52,k*1.12,1.40,2.04)
      }else if(cyber){
        // Vision GT Cyber: canted vertical tailfins & glowing side blade vents.
        const fin=box(body,paint,.05,.46,.92,k*.92,1.28,1.76,.015)
        fin.rotation.z=-k*.22;fin.rotation.x=.14
        box(body,orange,.055,.045,.90,k*.97,1.48,1.76)
        box(body,orange,.04,.035,.68,k*1.13,.66,-.15)
      }else{
        box(body,black,.085,sport?.6:.41,.15,k*.695,sport?1.30:1.22,1.93).rotation.x=.27
        box(body,orange,.059,sport?.33:.18,sport?.62:.47,k*1.14,sport?1.52:1.433,2,.023).rotation.x=-.14
        if(sport){
          for(const y of [.46,.56])
            box(body,trim,.30,.038,.55,k*1.038,y,-2.142,.015).rotation.x=-.28
          box(body,black,.125,.14,1.85,k*1.12,.355,0,.033)
          box(body,orange,.097,.022,1.88,k*1.16,.351,0)
          box(body,black,.72,.16,.176,k*.59,.803,2.282,.052)
          if(!isGhost)box(body,brakeLights[k<0?0:1],.89,.038,.045,k*.457,.811,2.403,.013)
        }
      }

      if(!trophy&&!isGhost){
        box(body,black,.56,.16,.15,k*.71,.813,2.292,.05)
        const lamp=brakeLights[k<0?0:1]
        box(body,shell,.56,.121,.065,k*.71,.815,2.368,.026)
        for(let j=0;j<9;j++)box(body,lamp,.049,.042,.028,k*(.474+j*.056),.84,2.399,.009)
        box(body,lamp,.052,.10,.04,k*.947,.799,2.393,.012)
        box(body,lamp,.37,.014,.03,k*.727,.786,2.404)
      }

      // Machined exhaust collars on outer valance (or skip outer if center-mounted on hyper/cyber).
      if(!hyper&&!cyber&&!isGhost){
        for(const offset of (heavy||trophy)?[0]:[-.091,.091]){
          const x=k*(.687+offset)
          mesh(body,new T.CylinderGeometry(.087,.084,.19,18),alloy,x,.54+chassisLift*.5,2.345).rotation.x=Math.PI/2
          mesh(body,new T.CylinderGeometry(.07,.07,.025,18),dark,x,.54+chassisLift*.5,2.435).rotation.x=Math.PI/2
        }
      }
      if(!isGhost){
        box(body,trim,.42,.032,.081,k*.694,.686+chassisLift*.5,2.338,.014)
        box(body,orange,.126,.038,.124,k*.87,.371+chassisLift*.4,2.34,.01)
        for(let j=0;j<5;j++){
          box(body,black,.025,.155,.053,k*(.29+j*.1),.56+chassisLift*.7,-2.482).rotation.z=k*.24
          if(!trophy)box(body,trim,.34,.021,.043,k*.66,1.088-j*.006,1.764+j*.062).rotation.x=.1
        }
        box(body,trim,.037,.036,.19,k*1.019,.89+chassisLift*.5,.247,.009)
        box(body,orange,.041,.041,.185,k*1.078,.712+chassisLift*.4,-.787,.014)
        box(body,black,.024,.028,1.61,k*.956,1.024+chassisLift*.6,-.02)
        box(body,alloy,.028,.025,1.51,k*1.018,.56+chassisLift*.4,-.025).rotation.x=-.036
        const run=cabin[1][0]-cabin[0][0],rise=cabin[1][2]-cabin[0][2]
        const pillar=box(body,black,.061,.052,Math.hypot(run,rise),k*(heavy||trophy?.83:.785),cabin[0][2]+rise*.5-.039,cabin[0][0]+run*.5,.017)
        pillar.rotation.x=-Math.atan2(rise,run);pillar.rotation.y=k*(heavy||trophy?-.11:-.144)
        for(let j=0;j<3;j++)box(body,black,.03,.014,.38,k*(.31+j*.054),.978+chassisLift*.7,-1.604).rotation.x=-.131
      }
      const fDrop=trophy?0:.045
      for(const z of [-1.47,1.47]){
        const fender=[]
        const segs=isGhost?12:20
        for(let i=0;i<=segs;i++){
          const a=(i/segs*1.16-.08)*Math.PI
          fender.push([[.89,.657+fDrop],[1.16,.632+fDrop],[1.227,.576+fDrop],[1.227,.542+fDrop]].map(([x,r])=>[k*x,.482+chassisLift*.5+r*Math.sin(a),z+r*Math.cos(a)]))
        }
        surface(body,black,fender,k<0)
        if(!isGhost)surface(body,paint,fender.map(row=>row.slice(0,2).map(([x,y,z])=>[x,y+.012,z])),k<0)
      }
      if(!isGhost){
        box(body,dark,.36,.44,.12,k*.31,.93+chassisLift*.6,.28).rotation.x=-.22
        box(body,trim,.04,.04,.98,k*.58,roof-.12,.16)
      }
    }

    // Cockpit dashboard cowling and steering wheel rim.
    if(!isGhost){
      box(body,dark,1.16,.14,.32,0,.97+chassisLift*.6,-.56,.03)
      mesh(body,new T.TorusGeometry(.14,.02,6,18),trim,-.31,1.03+chassisLift*.6,-.44)
    }
    box(body,black,2.04,.113,4.78,0,.35+chassisLift*.4,-.028,.045)
    box(body,black,1.82,.26,.14,0,.557+chassisLift*.7,-2.414,.065)
    box(body,black,2.06,.12,.195,0,.392+chassisLift*.4,-2.417,.034)

    if(heavy){
      for(const z of [-.18,.28,.74,1.2])box(body,alloy,1.49,.053,.075,0,roof+.121,z,.019)
      box(body,black,1.4,.16,.19,0,roof+.108,-.305,.034)
      if(!isGhost)for(let j=-4;j<=4;j++)box(body,white,.108,.089,.048,j*.15,roof+.111,-.4,.021)
      box(body,black,1.63,.127,.134,0,roof-.049,1.634,.023)
      if(!isGhost)box(body,red,.82,.037,.047,0,roof-.045,1.702,.012)
      box(body,alloy,1.92,.112,.12,0,.7,-2.544,.048)
      box(body,trim,2.11,.155,.167,0,.386,2.391,.038)
      box(body,black,1.56,.18,.17,0,1.021,2.29,.034)
      if(!isGhost)for(let j=-3;j<=3;j++)box(body,trim,.13,.048,.035,j*.191,1.028,2.369)
      exhaustLayout=[[-.687,.54,2.44],[.687,.54,2.44]]
    }else if(trophy){
      // Roof LED bar, rear amber chase bar, tubular bullbar & dual angled spare tires in bed.
      box(body,black,1.52,.13,.16,0,roof+.08,-.18,.03)
      if(!isGhost)for(let j=-5;j<=5;j++)box(body,white,.10,.07,.04,j*.13,roof+.08,-.26,.018)
      if(!isGhost)box(body,amber,.72,.055,.06,0,roof-.04,.64,.015)
      box(body,alloy,1.94,.16,.14,0,.74,-2.55,.04)
      box(body,trim,2.10,.16,.18,0,.48,2.38,.035)
      for(const sx of [-.48,.48]){
        const spare=new T.Group()
        spare.position.set(sx,1.26,1.38)
        spare.rotation.x=-.52
        mesh(spare,new T.CylinderGeometry(.42,.42,.26,20),black,0,0,0).rotation.z=Math.PI/2
        if(!isGhost){
          mesh(spare,new T.CylinderGeometry(.25,.25,.28,16),alloy,0,0,0).rotation.z=Math.PI/2
          mesh(spare,new T.CylinderGeometry(.09,.09,.30,12),orange,0,0,0).rotation.z=Math.PI/2
        }
        body.add(spare)
      }
      exhaustLayout=[[-.687,.60,2.44],[.687,.60,2.44]]
    }else if(hyper){
      // Central LMH shark-fin + wide swan-neck endurance wing + twin center exhausts.
      surface(body,paint,[[[-.02,roof-.02,.25],[.02,roof-.02,.25],[.02,roof+.22,.25],[-.02,roof+.22,.25]],
        [[-.025,.96,1.98],[.025,.96,1.98],[.025,1.42,1.98],[-.025,1.42,1.98]]])
      if(!isGhost)surface(body,orange,[[[-.024,roof+.19,.30],[.024,roof+.19,.30],[.024,roof+.23,.30],[-.024,roof+.23,.30]],
        [[-.028,1.39,1.96],[.028,1.39,1.96],[.028,1.43,1.96],[-.028,1.43,1.96]]])
      box(body,black,2.24,.075,.42,0,1.40,2.02,.025).rotation.x=-.14
      if(!isGhost)box(body,orange,2.20,.025,.05,0,1.45,2.22)
      if(!isGhost)box(body,red,1.92,.038,.045,0,.78,2.40,.01)
      if(!isGhost)for(const x of [-.14,.14]){
        mesh(body,new T.CylinderGeometry(.092,.088,.22,18),alloy,x,.48,2.34).rotation.x=Math.PI/2
        mesh(body,new T.CylinderGeometry(.074,.074,.03,18),dark,x,.48,2.44).rotation.x=Math.PI/2
      }
      exhaustLayout=[[-.14,.48,2.44],[.14,.48,2.44]]
    }else if(cyber){
      // Full-width cyber LED tailblade & triple center exhaust array.
      box(body,black,2.28,.065,.34,0,.32,-2.39,.015)
      if(!isGhost){
        box(body,orange,2.24,.024,.05,0,.32,-2.56)
        box(body,red,2.04,.034,.045,0,.84,2.40,.01)
        for(const x of [-.19,0,.19]){
          mesh(body,new T.CylinderGeometry(.078,.075,.20,16),alloy,x,.49,2.35).rotation.x=Math.PI/2
          mesh(body,new T.CylinderGeometry(.062,.062,.028,16),dark,x,.49,2.44).rotation.x=Math.PI/2
        }
      }
      exhaustLayout=[[-.19,.49,2.44],[0,.49,2.44],[.19,.49,2.44]]
    }else{
      const y=sport?1.56:rally?1.50:1.42,z=sport?2.235:rally?2.14:2.172
      box(body,black,rally?2.26:2.32,.083,sport?.47:rally?.42:.345,0,y,rally?1.96:2,.03).rotation.x=-.12
      if(!isGhost){
        box(body,orange,rally?2.24:2.2,.028,.05,0,y+.065,z)
        box(body,red,.47,.037,.044,0,y+.015,z+.01,.014)
      }
      if(sport){
        box(body,trim,2.3,.055,.323,0,1.427,2.077,.019).rotation.x=-.15
        box(body,black,2.29,.061,.348,0,.332,-2.363,.017)
        if(!isGhost)box(body,orange,2.24,.023,.05,0,.328,-2.536)
        surface(body,paint,[[[-.018,1.373,.44],[.018,1.373,.44],[.018,1.38,.44],[-.018,1.38,.44]],
          [[-.035,1.09,1.84],[.035,1.09,1.84],[.035,1.55,1.84],[-.035,1.55,1.84]]])
      }
    }

    box(body,black,1.94,.4,.185,0,.579+chassisLift*.5,2.27,.073)
    if(!isGhost)box(body,red,1.3,.022,.035,0,.82+chassisLift*.5,2.343)
    box(body,trim,1.82,.055,.36,0,.327+chassisLift*.4,2.292,.024).rotation.x=-.12
    if(!isGhost){
      for(let j=-4;j<=4;j++)box(body,black,.036,.175,.44,j*.174,.342+chassisLift*.4,2.274,.016).rotation.x=.16
      for(let j=0;j<5;j++)box(body,trim,1.2,.018,.045,0,.524+chassisLift*.5+j*.04,-2.477).rotation.x=.23
    }
    if(!heavy&&!trophy){
      box(body,black,.5,.084,.61,0,roof+.035,.093,.041)
      if(!isGhost){
        box(body,dark,.41,.052,.034,0,roof+.039,-.216,.012)
        for(let j=0;j<6;j++)box(body,black,1.23,.04,.053,0,1.135+j*(sport||hyper||cyber?.027:.048),(sport||hyper||cyber?1.76:1.58)-j*.113).rotation.x=.29
      }
    }
  }

  // Ghost fast path: single shared translucent material + 4 silhouette wheels, merged into 1 draw call.
  if(isGhost){
    for(const k of [-1,1])for(const z of [-1.47,1.47]){
      const wg=new T.CylinderGeometry(.474,.474,.395,20)
      wg.rotateZ(Math.PI/2)
      mesh(body,wg,ghostMat,k*1.032,.5,z)
    }
    body.updateMatrixWorld(true)
    const nested=[]
    body.traverse(o=>{if(o.isMesh&&o.parent!==body)nested.push(o)})
    for(let i=0;i<nested.length;i++){
      const o=nested[i]
      const g=o.geometry.clone()
      g.applyMatrix4(o.matrixWorld)
      if(!o.geometry.userData?.shared)o.geometry.dispose()
      body.add(new T.Mesh(g,ghostMat))
      o.parent.remove(o)
    }
    for(let i=body.children.length-1;i>=0;i--){
      if(!body.children[i].isMesh)body.remove(body.children[i])
    }
    batch(body)
    body.traverse(o=>{
      if(o.isMesh){
        o.castShadow=false
        o.receiveShadow=false
      }
    })
    return {root,update(){}}
  }

  // Disable shadows on non-silhouette body details (glass, interior/recessed dark, taillight recess).
  for(let i=0;i<body.children.length;i++){
    const child=body.children[i]
    if(child.isMesh&&(child.material===glass||child.material===dark||child.material===shell)){
      child.castShadow=false
    }
  }
  batch(body)
  const plate=document.createElement('canvas');plate.width=384;plate.height=96
  const ctx=plate.getContext('2d')
  ctx.fillStyle='#121315';ctx.fillRect(0,0,384,96);ctx.fillStyle='#f4ede1'
  ctx.font='italic 800 55px Arial';ctx.textAlign='center';ctx.fillText('SELENE   '+plateNumber,192,68)
  const logo=new T.CanvasTexture(plate);logo.colorSpace=T.SRGBColorSpace
  const plateMesh=mesh(body,new T.PlaneGeometry(formula?.52:.75,formula?.13:.1875,12,3),new T.MeshBasicMaterial({map:logo}),0,formula?.84:.605+chassisLift*.5,formula?2.22:2.369)
  plateMesh.castShadow=false

  // Dedicated Wheel + Tire Cosmetics with 6 distinct 3D rim geometries.
  const wRubber=metal(tireSpec.rubber||'#19191b',.04,.85)
  applyTireWearMaterial(wRubber,wearUniforms)
  const wRim=metal(tireSpec.rim||'#85888b',tireSpec.metalness??.78,tireSpec.roughness??.26)
  const wBarrel=metal(0x181a1e,.46,.39)
  const spokeCol=tireSpec.spoke||(heavy?'#181a1e':sport?'#85888b':'#3c4146')
  const wSpoke=metal(spokeCol,tireSpec.metalness??.76,tireSpec.roughness??.31)
  const hubCol=tireSpec.hub||(bodySpec.accent||'#ff4b0a')
  const wHub=metal(hubCol,.32,.31)
  const wWall=tireSpec.wall?(tireSpec.wallEmissive?new T.MeshStandardMaterial({color:tireSpec.wall,emissive:tireSpec.wall,emissiveIntensity:tireSpec.wallEmissive,metalness:.25,roughness:.3}):metal(tireSpec.wall,.12,.45)):null
  const rimStyle=tireSpec.rimStyle||'stock'

  const wheel=new T.Group()
  const tire=(r,w,m,x)=>{const part=mesh(wheel,new T.CylinderGeometry(r,r,w,24),m,x,0,0);part.rotation.z=Math.PI/2}
  tire(.474,.395,wRubber,0); tire(.34,.429,wRim,0); tire(.312,.441,wBarrel,0)
  mesh(wheel,new T.CylinderGeometry(.245,.245,.045,20),rotorMat,0,0,0).rotation.z=Math.PI/2
  for(const k of [-1,1]){
    for(const [r,t,m] of [[.41,.061,wRubber],[.343,.018,wRim],[.302,.012,wRim],[.241,.015,wSpoke]]){
      mesh(wheel,new T.TorusGeometry(r,t,6,24),m,k*.186,0,0).rotation.y=Math.PI/2
    }
    if(wWall)mesh(wheel,new T.TorusGeometry(.378,.016,6,24),wWall,k*.232,0,0).rotation.y=Math.PI/2
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3
      mesh(wheel,new T.CylinderGeometry(.015,.015,.015,6),wSpoke,k*.251,.085*Math.sin(a),.085*Math.cos(a)).rotation.z=Math.PI/2
    }
    if(rimStyle==='aero'){
      mesh(wheel,new T.CylinderGeometry(.328,.328,.024,24),wRim,k*.222,0,0).rotation.z=Math.PI/2
      mesh(wheel,new T.TorusGeometry(.21,.014,6,24),wSpoke,k*.236,0,0).rotation.y=Math.PI/2
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8
        const fin=box(wheel,wSpoke,.018,.085,.024,k*.236,.265*Math.cos(a),.265*Math.sin(a))
        fin.rotation.x=a+.25
      }
    }else if(rimStyle==='bbs'){
      mesh(wheel,new T.TorusGeometry(.336,.022,6,24),wRim,k*.214,0,0).rotation.y=Math.PI/2
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5
        for(const s of [-.14,.14]){
          const arm=box(wheel,wSpoke,.036,.24,.022,k*.222,.198*Math.cos(a+s*.4),.198*Math.sin(a+s*.4))
          arm.rotation.x=a+s
        }
      }
    }else if(rimStyle==='te37'){
      mesh(wheel,new T.TorusGeometry(.336,.02,6,24),wRim,k*.21,0,0).rotation.y=Math.PI/2
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3
        const arm=box(wheel,wSpoke,.048,.245,.074,k*.224,.198*Math.cos(a),.198*Math.sin(a))
        arm.rotation.x=a
      }
    }else if(rimStyle==='twin5'){
      for(let i=0;i<5;i++){
        const a=i*Math.PI*2/5
        for(const s of [-.13,.13]){
          const arm=box(wheel,wSpoke,.045,.245,.026,k*.226,.195*Math.cos(a+s*.3),.195*Math.sin(a+s*.3))
          arm.rotation.x=a+s*.6
        }
      }
    }else if(rimStyle==='beadlock'){
      mesh(wheel,new T.TorusGeometry(.342,.026,6,24),wSpoke,k*.218,0,0).rotation.y=Math.PI/2
      for(let j=0;j<12;j++){
        const a=j*Math.PI/6
        mesh(wheel,new T.CylinderGeometry(.014,.014,.018,6),wHub,k*.242,.342*Math.sin(a),.342*Math.cos(a)).rotation.z=Math.PI/2
      }
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3
        box(wheel,wSpoke,.052,.242,.088,k*.226,.195*Math.cos(a),.195*Math.sin(a)).rotation.x=a
      }
    }else{
      const spokes=heavy?6:sport?5:8
      for(let i=0;i<spokes;i++)for(const taper of sport?[-.15,.15]:[0]){
        const a=i*Math.PI*2/spokes+taper
        const arm=box(wheel,wSpoke,.051,.244,heavy?.091:sport?.032:.05,k*.226,.195*Math.cos(a),.195*Math.sin(a))
        arm.rotation.x=a+(sport?taper:heavy?0:.18)
      }
    }
  }
  tire(.112,.49,wRim,0);tire(.062,.505,wHub,0)
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16
    for(const k of [-1,1]){
      const block=box(wheel,wRubber,.206,.052,.077,k*.112,.478*Math.cos(a),.478*Math.sin(a))
      block.rotation.order='XYZ';block.rotation.x=a;block.rotation.y=k*.24
    }
  }
  for(let i=0;i<wheel.children.length;i++)wheel.children[i].castShadow=false
  batch(wheel)
  for(let i=0;i<wheel.children.length;i++)wheel.children[i].castShadow=false
  for(const k of [-1,1])for(const z of [-1.47,1.47]){
    const hub=new T.Group();hub.position.set(k*1.032,.5,z)
    const spin=wheel.clone()
    hub.add(spin)
    root.add(hub);wheels.push(hub);wheelSpins.push(spin)
  }
  const deform=damageBody(body)
  const shade=underbody()
  // Jet propulsion thruster plumes + style-specific 3D FX attached after batch/damageBody.
  const thrusters=new T.Group()
  thrusters.visible=false
  body.add(thrusters)
  const plumeTex=getPlumeTex()
  const {coreGeo,plasmaGeo}=getThrusterGeos(formula)
  const coreMat=new T.MeshBasicMaterial({map:plumeTex,color:new T.Color(boostSpec.core||'#ffffff').multiplyScalar(3.4),transparent:true,opacity:.95,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,toneMapped:false})
  const plasmaMat=new T.MeshBasicMaterial({map:plumeTex,color:new T.Color(boostSpec.outer||'#38d9ff').multiplyScalar(2.4),transparent:true,opacity:.74,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,toneMapped:false})
  const fxMat1=new T.MeshBasicMaterial({color:new T.Color(boostSpec.outer||'#38d9ff').multiplyScalar(2.6),transparent:true,opacity:.88,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
  const fxMat2=new T.MeshBasicMaterial({color:new T.Color(boostSpec.secondary||boostSpec.core||'#ffffff').multiplyScalar(2.8),transparent:true,opacity:.88,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
  const bStyle=boostSpec.style||'jet'
  const cones=[],fxItems=[]
  const fxGeo=getFxGeo(bStyle)
  const fxCount=bStyle==='rings'||bStyle==='rainbow'||bStyle==='lightning'?4:fxGeo?5:0
  exhaustLayout.forEach(([x,y,z],exIdx)=>{
    const cMesh=new T.Mesh(coreGeo,coreMat);cMesh.position.set(x,y,z);cMesh.castShadow=false
    const pMesh=new T.Mesh(plasmaGeo,plasmaMat);pMesh.position.set(x,y,z);pMesh.castShadow=false
    thrusters.add(cMesh,pMesh);cones.push(cMesh,pMesh)
    for(let idx=0;idx<fxCount;idx++){
      const m=new T.Mesh(fxGeo,idx%2?fxMat2:fxMat1)
      m.castShadow=false
      thrusters.add(m)
      fxItems.push({mesh:m,x,y,z,idx,exIdx})
    }
  })

  function applyLook(nextLook){
    const r=resolveLook(nextLook)
    const bs=r.body,ds=r.decal,ts=r.tires,bo=r.boost
    paint.color.set(bs.color)
    paint.metalness=bs.metalness??.49
    paint.roughness=bs.roughness??.235
    paint.clearcoat=bs.clearcoat??.93
    paint.clearcoatRoughness=bs.clearcoatRoughness??.105
    const aCol=ds.color||bs.accent||(bs.color===paintColors[0]?0xff4b0a:0xeee9d6)
    const em=ds.emissive||0
    orange.color.set(aCol)
    if(em){
      orange.emissive.set(aCol);orange.emissiveIntensity=em
      orange.metalness=.35;orange.roughness=.22
    }else{
      orange.emissive.setHex(0);orange.emissiveIntensity=0
      orange.metalness=.32;orange.roughness=.31
    }
    if(ds.secondary){
      accent2.color.set(ds.secondary)
      if(em){accent2.emissive.set(ds.secondary);accent2.emissiveIntensity=em*.35}
      else{accent2.emissive.setHex(0);accent2.emissiveIntensity=0}
      accent2.metalness=.32;accent2.roughness=.31
    }else{
      accent2.color.setHex(0x181a1e);accent2.emissive.setHex(0);accent2.emissiveIntensity=0
      accent2.metalness=.46;accent2.roughness=.39
    }
    if(ds.tertiary){
      accent3.color.set(ds.tertiary)
      accent3.metalness=.32;accent3.roughness=.31
    }else{
      accent3.color.setHex(0x3c4146)
      accent3.metalness=.76;accent3.roughness=.31
    }
    wRubber.color.set(ts.rubber||'#19191b')
    wRim.color.set(ts.rim||'#85888b')
    wRim.metalness=ts.metalness??.78;wRim.roughness=ts.roughness??.26
    wSpoke.color.set(ts.spoke||(heavy?'#181a1e':sport?'#85888b':'#3c4146'))
    wSpoke.metalness=ts.metalness??.76;wSpoke.roughness=ts.roughness??.31
    wHub.color.set(ts.hub||(bs.accent||'#ff4b0a'))
    if(wWall&&ts.wall){
      wWall.color.set(ts.wall)
      if(ts.wallEmissive){
        wWall.emissive.set(ts.wall);wWall.emissiveIntensity=ts.wallEmissive
        wWall.metalness=.25;wWall.roughness=.3
      }else{
        wWall.emissive.setHex(0);wWall.emissiveIntensity=0
        wWall.metalness=.12;wWall.roughness=.45
      }
    }
    coreMat.color.set(bo.core||'#ffffff').multiplyScalar(3.4)
    plasmaMat.color.set(bo.outer||'#38d9ff').multiplyScalar(2.4)
    fxMat1.color.set(bo.outer||'#38d9ff').multiplyScalar(2.6)
    fxMat2.color.set(bo.secondary||bo.core||'#ffffff').multiplyScalar(2.8)
  }

  function animateBoost(flame,time=performance.now()*.001){
    thrusters.visible=flame>.01
    if(!thrusters.visible)return
    if(bStyle==='rainbow'){
      const h=(time*.55)%1
      coreMat.color.setHSL(h,.85,.68).multiplyScalar(3.2)
      plasmaMat.color.setHSL((h+.16)%1,.95,.56).multiplyScalar(2.4)
      fxMat1.color.setHSL((h+.36)%1,1,.6).multiplyScalar(2.7)
      fxMat2.color.setHSL((h+.68)%1,1,.6).multiplyScalar(2.7)
    }
    const flicker=.85+Math.random()*.3
    for(let i=0;i<cones.length;i++){
      const isCore=i%2===0
      cones[i].scale.set((isCore?.85:1)*(.92+flame*.18),(isCore?.85:1)*(.92+flame*.18),flame*(isCore?flicker:flicker*1.1))
    }
    for(let i=0;i<fxItems.length;i++){
      const {mesh:m,x,y,z,idx,exIdx}=fxItems[i]
      const rate=bStyle==='vortex'?2.6:bStyle==='rings'||bStyle==='rainbow'?2.4:3.0
      const p=(time*rate+idx*.22+exIdx*.13)%1
      if(bStyle==='rings'||bStyle==='rainbow'){
        m.position.set(x,y,z+p*2.4*flame)
        const s=(.55+p*1.45)*flame;m.scale.set(s,s,1)
      }else if(bStyle==='vortex'){
        m.position.set(x,y,z+p*2.3*flame)
        m.rotation.set(Math.sin(time*8+idx)*.55,Math.cos(time*7+idx)*.55,time*10+idx)
        const s=(.7+Math.sin(p*Math.PI)*.9)*flame;m.scale.set(s,s,1)
      }else if(bStyle==='lightning'){
        m.position.set(x+(Math.random()-.5)*.16,y+(Math.random()-.5)*.16,z+(.35+idx*.42)*flame)
        m.rotation.set((Math.random()-.5)*.9,(Math.random()-.5)*.9,Math.random()*Math.PI)
        m.scale.set(1,1,(.7+Math.random()*.7)*flame)
      }else if(bStyle==='bubbles'){
        m.position.set(x+Math.sin(time*9+idx*2+exIdx)*.14*p,y+Math.cos(time*7+idx)*.10*p+p*.12,z+p*2.6*flame)
        m.scale.setScalar(Math.max(.01,Math.sin(p*Math.PI)*1.25*flame))
      }else{
        const ang=idx*1.7+exIdx*2.1
        m.position.set(x+Math.cos(ang)*.22*p,y+Math.sin(ang)*.22*p,z+p*2.5*flame)
        m.rotation.set(time*6+idx,time*8+exIdx,time*4)
        m.scale.setScalar(Math.max(.01,(1-p*.65)*1.25*flame))
      }
    }
  }

  function setSurfaceProfile(surface){
    if(!surface)return
    wearUniforms.uWearColor.value.setHex(surface.color)
    wearUniforms.uWearWet.value=surface.wet||0
  }

  return {
    root,body,wheels,wheelSpins,wearUniforms,paint,paintMat:paint,shade,
    decalMats:{p1:orange,p2:accent2,p3:accent3},
    tireMats:{rubber:wRubber,rim:wRim,spoke:wSpoke,hub:wHub,wall:wWall},
    boostMats:{core:coreMat,plasma:plasmaMat,fx1:fxMat1,fx2:fxMat2},
    lookKey:vehicleLookKey(spec,look),
    applyLook,animateBoost,setSurfaceProfile,
    update(d){
      deform(d)
      animateBoost(d.boostFlame||0)
      shade.position.set(d.x,d.deck+.045,d.z)
      shade.rotation.set(-Math.PI/2+Math.atan(d.grade),-d.yaw,0,'YXZ')
      shade.material.opacity=.86/(1+d.y*1.25)
      const braking=d.braking||d.handbrake>.2
      const dents=d.dents
      for(let i=0;i<brakeLights.length;i++){
        let broken=false
        if(d.zones.rear>.6){
          for(let j=0;j<dents.length;j++){
            const p=dents[j]
            if(p.zone==='rear'&&p.severity>.55&&(i===0?p.x<0:p.x>=0)){broken=true;break}
          }
        }
        const lamp=brakeLights[i]
        if(broken)lamp.color.setRGB(.18,.03,.03)
        else if(braking)lamp.color.setRGB(3.1,.3,.14)
        else lamp.color.setRGB(1.75,.16,.08)
      }
      if(braking)red.color.setRGB(2.9,.26,.12)
      else red.color.setRGB(1.1,.09,.05)
      rotorMat.emissiveIntensity=Math.pow(d.brakeTemp||0,1.5)*2.4
      if(d.wheelWear){
        const leftW=Math.max(d.dirtLevel||0,(d.wheelWear[0]+d.wheelWear[2])*.55)
        const rightW=Math.max(d.dirtLevel||0,(d.wheelWear[1]+d.wheelWear[3])*.55)
        wearUniforms.uWearAmount.value.set(leftW,rightW)
      }else{
        const dl=d.dirtLevel||0
        wearUniforms.uWearAmount.value.set(dl,dl)
      }
      root.position.set(d.x,d.deck+d.y+.02,d.z)
      root.rotation.set(d.air||d.y>0?d.pitch:Math.atan(d.grade),-d.yaw,d.air?d.roll:0,'YXZ')
      body.rotation.x=d.air||d.y>0?0:d.pitch*.92
      body.rotation.z=d.air?0:d.roll*.92+(d.zones.left-d.zones.right)*.028
      body.position.y=(heavy?.079:trophy?.04:0)+(d.heave||0)
      for(let idx=0;idx<wheels.length;idx++){
        const wIdx=COMP_MAP[idx]
        const hub=wheels[idx],spin=wheelSpins[idx]
        const comp=d.wheelComp?d.wheelComp[wIdx]:(d.air?-.078:0)
        const sx=hub.position.x<0?-1:1
        const bent=sx<0?d.zones.left:d.zones.right
        const angleW=d.wheelAngle?d.wheelAngle[wIdx]:2*(hub.position.z<0?d.travel:d.rearTravel)
        hub.position.y=.5+comp
        hub.rotation.set(0,d.wheelSteer?-d.wheelSteer[wIdx]:(hub.position.z<0?-d.roadSteer+d.slip*d.handbrake*1.28:0),-sx*comp*.24+bent*(.075*sx+.022*Math.sin(angleW)),'YZX')
        spin.rotation.x=-angleW
      }
    }
  }
}
