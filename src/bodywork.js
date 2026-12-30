import * as T from 'three'

const {sin,cos,exp,min,max}=Math

let _underbodyTex=null,_underbodyGeo=null,_wearNoiseTex=null
const clamp01=v=>v<0?0:v>1?1:v
const smoothstep=(e0,e1,x)=>{
  const t=clamp01((x-e0)/(e1-e0))
  return t*t*(3-2*t)
}

export function getWearNoiseTex(){
  if(_wearNoiseTex)return _wearNoiseTex
  const size=256,c=document.createElement('canvas')
  c.width=size;c.height=size
  const ctx=c.getContext('2d')
  const img=ctx.createImageData(size,size),d=img.data
  let seed=0x51a77e1
  const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
  // Low-frequency mud/dust blotch grid wrapped seamlessly.
  const gN=16,grid=new Float32Array(gN*gN)
  for(let i=0;i<grid.length;i++)grid[i]=rnd()
  const g2=32,grid2=new Float32Array(g2*g2)
  for(let i=0;i<grid2.length;i++)grid2[i]=rnd()
  const bilerp=(g,n,u,v)=>{
    const x=u*n,y=v*n
    const x0=Math.floor(x)%n,y0=Math.floor(y)%n
    const x1=(x0+1)%n,y1=(y0+1)%n
    const fx=x-Math.floor(x),fy=y-Math.floor(y)
    const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy)
    const a=g[y0*n+x0],b=g[y0*n+x1],e=g[y1*n+x0],f=g[y1*n+x1]
    return (a+(b-a)*sx)*(1-sy)+(e+(f-e)*sx)*sy
  }
  for(let y=0;y<size;y++){
    const v=y/size
    for(let x=0;x<size;x++){
      const u=x/size
      // R: streaky blotches elongated along horizontal travel axis (wheel spray streaks)
      const streak=bilerp(grid,gN,u*.7,v*2.1)*.62+bilerp(grid2,g2,u*1.2,v*3.2)*.38
      // G: fine edge breakup & splatter droplets
      const fine=bilerp(grid2,g2,u*2.5,v*2.5)*.65+rnd()*.35
      // B: micro dust grain
      const micro=rnd()
      const idx=(y*size+x)*4
      d[idx]=Math.round(clamp01(streak)*255)
      d[idx+1]=Math.round(clamp01(fine)*255)
      d[idx+2]=Math.round(clamp01(micro)*255)
      d[idx+3]=255
    }
  }
  ctx.putImageData(img,0,0)
  // Paint crisp mud/gravel droplet splatters into R/G channels.
  ctx.globalCompositeOperation='lighter'
  for(let i=0;i<220;i++){
    const sx=rnd()*size,sy=rnd()*size,rx=2+rnd()*9,ry=1+rnd()*4
    ctx.fillStyle=`rgba(${Math.round(90+rnd()*130)},${Math.round(120+rnd()*120)},0,0.45)`
    ctx.beginPath();ctx.ellipse(sx,sy,rx,ry,(rnd()-.5)*.25,0,Math.PI*2);ctx.fill()
  }
  ctx.globalCompositeOperation='source-over'
  _wearNoiseTex=new T.CanvasTexture(c)
  _wearNoiseTex.wrapS=_wearNoiseTex.wrapT=T.RepeatWrapping
  _wearNoiseTex.userData=Object.assign(_wearNoiseTex.userData||{},{shared:true})
  return _wearNoiseTex
}

export function applySurfaceWearMaterial(mat,wearUniforms){
  if(!mat||mat.userData?.shared||mat.userData?.seleneWear)return mat
  mat.userData=Object.assign(mat.userData||{},{seleneWear:true})
  mat.customProgramCacheKey=()=>'selene-wear-v1'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uWearAmount=wearUniforms.uWearAmount
    shader.uniforms.uWearColor=wearUniforms.uWearColor
    shader.uniforms.uWearWet=wearUniforms.uWearWet
    shader.uniforms.uWearMap=wearUniforms.uWearMap
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec4 aWear;\nvarying vec4 vWear;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvWear = aWear;')
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
uniform vec2 uWearAmount;
uniform vec3 uWearColor;
uniform float uWearWet;
uniform sampler2D uWearMap;
varying vec4 vWear;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
float seleneWearMask = 0.0;
{
  float wearSide = mix(uWearAmount.x, uWearAmount.y, vWear.y);
  float wearGeo = vWear.x * wearSide;
  if (wearGeo > 0.004) {
    vec2 wUv = vWear.zw;
    vec3 wTex1 = texture2D(uWearMap, wUv).rgb;
    vec3 wTex2 = texture2D(uWearMap, wUv * 2.3 + vec2(0.37, 0.71)).rgb;
    float splat = wTex1.r * 0.62 + wTex1.g * 0.24 + wTex2.g * 0.14;
    float threshold = mix(0.88, 0.10, clamp(wearGeo * 1.18, 0.0, 1.0));
    seleneWearMask = smoothstep(threshold - 0.16, threshold + 0.22, splat) * clamp(wearGeo * 1.35, 0.0, 0.92);
    vec3 wearCol = uWearColor * (0.76 + 0.42 * wTex2.b + 0.14 * wTex1.g);
    diffuseColor.rgb = mix(diffuseColor.rgb, wearCol, seleneWearMask);
  }
}`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, mix(0.94, 0.34, uWearWet), seleneWearMask);`)
  }
  return mat
}

export function applyTireWearMaterial(mat,wearUniforms){
  if(!mat||mat.userData?.shared||mat.userData?.seleneTireWear)return mat
  mat.userData=Object.assign(mat.userData||{},{seleneTireWear:true})
  mat.customProgramCacheKey=()=>'selene-tire-wear-v1'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uWearAmount=wearUniforms.uWearAmount
    shader.uniforms.uWearColor=wearUniforms.uWearColor
    shader.uniforms.uWearWet=wearUniforms.uWearWet
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
uniform vec2 uWearAmount;
uniform vec3 uWearColor;
uniform float uWearWet;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
float seleneTireWear = clamp((uWearAmount.x + uWearAmount.y) * 0.5, 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, uWearColor * 0.85, seleneTireWear * 0.42);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, mix(0.96, 0.42, uWearWet), seleneTireWear * 0.55);`)
  }
  return mat
}

function getUnderbodyShared(){
  if(!_underbodyTex){
    const c=document.createElement('canvas')
    c.width=128;c.height=256
    const ctx=c.getContext('2d')
    function spot(x,y,w,h,opacity){
      ctx.save();ctx.translate(x,y);ctx.scale(w,h)
      const fade=ctx.createRadialGradient(0,0,.26,0,0,1)
      fade.addColorStop(0,'rgba(0,0,0,'+opacity+')');fade.addColorStop(1,'rgba(0,0,0,0)')
      ctx.fillStyle=fade;ctx.fillRect(-1,-1,2,2);ctx.restore()
    }
    spot(64,128,61,118,.87)
    for(const x of [31,97])for(const y of [81,175])spot(x,y,18,26,.97)
    _underbodyTex=new T.CanvasTexture(c)
    _underbodyTex.userData.shared=true
  }
  if(!_underbodyGeo){
    _underbodyGeo=new T.PlaneGeometry(4,8)
    _underbodyGeo.userData.shared=true
  }
  return {tex:_underbodyTex,geo:_underbodyGeo}
}

// Each dent is in the original chassis coordinate system. Rebuild only on
// impact so a stationary contact can't keep folding the same vertices inward.
export function damageBody(body){
  const panels=[]
  body.updateMatrixWorld()
  for(let ci=0;ci<body.children.length;ci++){
    const obj=body.children[ci]
    if(!obj.isMesh)continue
    const g=obj.geometry
    if(obj.position.lengthSq()){
      obj.updateMatrix()
      g.applyMatrix4(obj.matrix)
      obj.position.set(0,0,0);obj.quaternion.identity()
    }
    const positions=g.attributes.position
    const posArr=positions.array
    const count=positions.count
    const colArr=new Float32Array(count*3)
    colArr.fill(1)
    const colors=new T.BufferAttribute(colArr,3)
    g.setAttribute('color',colors)
    obj.material.vertexColors=true
    const original=posArr.slice()
    const wearArr=new Float32Array(count*4)
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity
    for(let i=0;i<count;i++){
      const i3=i*3,i4=i*4
      const x=original[i3],y=original[i3+1],z=original[i3+2]
      if(x<minX)minX=x;if(x>maxX)maxX=x
      if(y<minY)minY=y;if(y>maxY)maxY=y
      if(z<minZ)minZ=z;if(z>maxZ)maxZ=z
      const lowW=smoothstep(.96,.32,y)
      const sideEdge=smoothstep(.45,.92,Math.abs(x))
      const topFade=smoothstep(1.16,.88,y)
      // Front wheel-well arch and trailing fender spray zone (z around -1.47 -> -0.35).
      const dZF=(z-(-1.18))/.68
      const dYF=(y-.50)/.48
      const archF=Math.exp(-(dZF*dZF*.85+dYF*dYF*1.1))*sideEdge*(z<-.18?1:0)
      // Rear wheel-well arch and trailing quarter-panel/bumper spray zone (z around +1.47 -> +2.45).
      const dZR=(z-1.82)/.72
      const dYR=(y-.52)/.52
      const archR=Math.exp(-(dZR*dZR*.8+dYR*dYR*1.0))*sideEdge*(z>.82?1:0)
      const rearWake=smoothstep(1.65,2.40,z)*smoothstep(1.02,.42,y)*.62
      const frontLip=smoothstep(-1.75,-2.40,z)*smoothstep(.76,.32,y)*.52
      const wearWeight=clamp01((lowW*.74+Math.max(archF,archR)*.96+rearWake+frontLip)*topFade)
      wearArr[i4]=wearWeight
      wearArr[i4+1]=clamp01(x*.8+.5)
      wearArr[i4+2]=z*.58+Math.abs(x)*.35
      wearArr[i4+3]=y*1.55+z*.12
    }
    g.setAttribute('aWear',new T.BufferAttribute(wearArr,4))
    panels.push({g,positions,posArr,colors,colArr,original,count,minX,maxX,minY,maxY,minZ,maxZ,dirty:false})
  }
  const nearDents=[]
  let hit
  return d=>{
    if(!d.lastHit||hit===d.lastHit)return
    hit=d.lastHit
    const dents=d.dents
    const dentLen=dents.length
    for(let pIdx=0;pIdx<panels.length;pIdx++){
      const panel=panels[pIdx]
      nearDents.length=0
      const {minX,maxX,minY,maxY,minZ,maxZ}=panel
      for(let di=0;di<dentLen;di++){
        const dent=dents[di]
        const cx=dent.x<minX?minX-dent.x:dent.x>maxX?dent.x-maxX:0
        const cy=.73<minY?minY-.73:.73>maxY?.73-maxY:0
        const cz=dent.z<minZ?minZ-dent.z:dent.z>maxZ?dent.z-maxZ:0
        if(cx*cx+cz*cz+1.4*cy*cy<=3.2)nearDents.push(dent)
      }
      const nLen=nearDents.length
      if(!nLen&&!panel.dirty)continue
      const {g,positions,posArr,colors,colArr,original,count}=panel
      let changed=false
      for(let i=0;i<count;i++){
        const i3=i*3
        const x=original[i3],y=original[i3+1],z=original[i3+2]
        let dx=0,dy=0,dz=0,scar=0
        for(let di=0;di<nLen;di++){
          const dent=nearDents[di]
          const rx=x-dent.x,rz=z-dent.z,ry=y-.73
          const r=rx*rx+rz*rz+1.4*ry*ry
          if(r>3.2)continue
          const end=dent.zone==='front'||dent.zone==='rear'
          const weight=exp(-r/(.31+dent.severity*.66))*dent.severity
          const buckle=sin(x*17+z*11)*cos(y*19-z*7)
          if(end)dz+=(dent.zone==='front'?1:-1)*(.44+.066*buckle)*weight
          else dx+=(dent.zone==='left'?1:-1)*(.245+.043*buckle)*weight
          dy+=weight*(.105*buckle+.05)
          scar+=weight*(.69+.25*sin(31*x+59*y+15*z))
        }
        const previous=posArr[i3]!==x||posArr[i3+1]!==y||posArr[i3+2]!==z
        if(!previous&&scar===0)continue
        const tint=max(.14,1-scar)
        colArr[i3]=tint;colArr[i3+1]=tint;colArr[i3+2]=tint
        posArr[i3]=x+max(-.29,min(.29,dx))
        posArr[i3+1]=y+max(-.14,min(.17,dy))
        posArr[i3+2]=z+max(-.54,min(.54,dz))
        changed=true
      }
      if(changed){
        panel.dirty=nLen>0
        positions.needsUpdate=true;colors.needsUpdate=true
        g.computeVertexNormals();g.computeBoundingSphere()
      }
    }
  }
}

// Broad chassis occlusion plus four short tire footprints anchors the car
// when real-time shadows are turned off, too.
export function underbody(){
  const {tex,geo}=getUnderbodyShared()
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({
    map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2
  }))
  mesh.rotation.x=-Math.PI/2
  return mesh
}
