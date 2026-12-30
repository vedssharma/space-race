import * as T from 'three'

const {cos,sin,abs,hypot,min,max}=Math

// Compute terrain elevation while keeping the road cut strictly below the deck,
// including outer crater rim uplift beyond radius 510.
export function terrainHeight(deck,d,width,r,ridge,scale,jitter,relief){
  const u=min(1,max(0,(d-width-5)/58))
  const height=u*u*(3-2*u)
  const rim=min(1,max(0,(r-510)/180))*26
  return deck*(1-height)-.36+height*(ridge*scale+jitter+relief+rim)
}

export const SLIP_MARK_THRESHOLD=.28
export const SKID_LIFETIME=28

// One ring of indexed strips for all 4 tires. Only lay rubber when a tire's
// slip ratio exceeds the traction threshold, aligned with the exact contact
// patch travel vector, fading smoothly over SKID_LIFETIME via GPU shader.
export function tireMarks(scene,track,surface=null){
  const count=5120,geo=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(count*12),3).setUsage(T.DynamicDrawUsage)
  const colors=new T.BufferAttribute(new Float32Array(count*16),4).setUsage(T.DynamicDrawUsage)
  const birth=new T.BufferAttribute(new Float32Array(count*8),2).setUsage(T.DynamicDrawUsage)
  const uv=new Float32Array(count*8),indices=new Uint16Array(count*6)
  for(let i=0;i<count;i++){
    const v=i*4
    indices.set([v,v+1,v+2,v+1,v+3,v+2],i*6)
    uv.set([0,0,1,0,0,1,1,1],i*8)
  }
  geo.setAttribute('position',position)
  geo.setAttribute('color',colors)
  geo.setAttribute('aBirth',birth)
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  geo.setIndex(new T.BufferAttribute(indices,1))
  const pixels=new Uint8Array(32*64*4).fill(255)
  for(let j=0;j<64;j++)for(let i=0;i<32;i++){
    const tread=(j+abs(i-15.5)*.45)%8<5?245:128
    const edge=min(1,i/4,(31-i)/4)
    pixels[(j*32+i)*4+3]=Math.round(edge*tread)
  }
  const map=new T.DataTexture(pixels,32,64)
  map.magFilter=T.LinearFilter;map.needsUpdate=true
  const skidUniforms={uTime:{value:0}}
  const mat=new T.MeshBasicMaterial({
    color:0xffffff,map,transparent:true,vertexColors:true,depthWrite:false,
    side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  })
  mat.forceSinglePass=true
  mat.customProgramCacheKey=()=>'selene-skid-fade-v1'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uTime=skidUniforms.uTime
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec2 aBirth;\nvarying vec2 vBirth;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvBirth = aBirth;')
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform float uTime;\nvarying vec2 vBirth;')
      .replace('#include <color_fragment>',`#include <color_fragment>
float skidAge = max(0.0, uTime - vBirth.x);
float skidLife = max(1.0, vBirth.y);
float skidFade = 1.0 - smoothstep(skidLife * 0.45, skidLife, skidAge);
diffuseColor.a *= skidFade;`)
  }
  const marks=new T.Mesh(geo,mat)
  marks.name='Tire tracks';marks.frustumCulled=false;marks.userData.skidUniforms=skidUniforms;scene.add(marks)
  geo.setDrawRange(0,0)

  const roadCol=new T.Color(surface?.skidColor??0x121115)
  const offCol=new T.Color(surface?.offroadSkidColor??0x3b352f)
  const vergeStart=track.width*.68,vergeDen=max(1,track.width*.24)
  const hw=.205
  const last=[]
  let head=0,size=0
  return (drivers,time=0)=>{
    skidUniforms.uTime.value=time
    const start=head
    for(let di=0;di<drivers.length;di++){
      const d=drivers[di]
      if(d.air||d.missed||d.finish||d.y>.04||abs(d.v)<1.0){
        for(let w=0;w<4;w++)last[d.i*4+w]=null
        continue
      }
      const c=cos(d.yaw),s=sin(d.yaw)
      const trackYaw=track.yawAt?track.yawAt(d.s):track.at(d.s).yaw
      const delta=d.yaw-trackYaw
      const cosD=cos(delta),sinD=sin(delta)
      const landing=d.landing||0
      for(let w=0;w<4;w++){
        const slot=d.i*4+w
        if(d.wheelLoad&&d.wheelLoad[w]<.08){last[slot]=null;continue}
        let slipW=d.wheelSlipRatio?d.wheelSlipRatio[w]:min(1,max(abs(d.side)*.2,d.handbrake||0,d.braking?.5:0,(d.wheelSlip||0)*.55))
        if(w>=2&&d.handbrake>0)slipW=max(slipW,d.handbrake)
        if(slipW<=SLIP_MARK_THRESHOLD&&landing<=.35){
          last[slot]=null
          continue
        }
        const sx=w%2===0?-1:1,fz=w<2?-1:1
        const ox=sx*1.032,oz=fz*1.47
        const wx=d.x+c*ox-s*oz
        const wz=d.z+s*ox+c*oz
        const wy=d.deck+d.y+.026-(oz*cosD+ox*sinD)*d.grade
        const old=last[slot]
        const gap=old?hypot(wx-old.x,wz-old.z):Infinity
        if(gap<.38)continue
        const loadW=min(1.15,max(.35,(d.wheelLoad?d.wheelLoad[w]:1)*.85))
        const slipEff=max(0,(slipW-SLIP_MARK_THRESHOLD)/(1.1-SLIP_MARK_THRESHOLD))
        const alpha=min(.84,max(.12,slipEff*.78*loadW+landing*.28))
        const offT=min(1,max(0,(abs(d.lane+ox)-vergeStart)/vergeDen))
        const cr=roadCol.r+(offCol.r-roadCol.r)*offT
        const cg=roadCol.g+(offCol.g-roadCol.g)*offT
        const cb=roadCol.b+(offCol.b-roadCol.b)*offT
        let nx=c,nz=s
        if(old&&gap<=4.2){
          const tx=(wx-old.x)/gap,tz=(wz-old.z)/gap
          nx=-tz;nz=tx
        }
        const p={x:wx,y:wy,z:wz,nx,nz,r:cr,g:cg,b:cb,a:alpha,t:time,fresh:!old||gap>4.2}
        last[slot]=p
        if(!old||gap>4.2)continue
        const a0=old.fresh?alpha*.18:old.a
        const nx0=old.fresh?nx:old.nx,nz0=old.fresh?nz:old.nz
        const v=head*4
        position.setXYZ(v,  old.x-nx0*hw,old.y,old.z-nz0*hw)
        position.setXYZ(v+1,old.x+nx0*hw,old.y,old.z+nz0*hw)
        position.setXYZ(v+2,p.x-nx*hw,   p.y,  p.z-nz*hw)
        position.setXYZ(v+3,p.x+nx*hw,   p.y,  p.z+nz*hw)
        colors.setXYZW(v,  old.r,old.g,old.b,a0)
        colors.setXYZW(v+1,old.r,old.g,old.b,a0)
        colors.setXYZW(v+2,p.r,  p.g,  p.b,  p.a)
        colors.setXYZW(v+3,p.r,  p.g,  p.b,  p.a)
        birth.setXY(v,  old.t,SKID_LIFETIME)
        birth.setXY(v+1,old.t,SKID_LIFETIME)
        birth.setXY(v+2,p.t,  SKID_LIFETIME)
        birth.setXY(v+3,p.t,  SKID_LIFETIME)
        head=(head+1)%count
        size=min(size+1,count)
      }
    }
    if(head!==start){
      for(const a of [position,colors,birth]){
        const n=a.itemSize*4
        a.addUpdateRange(n*start,n*((head<start?count:head)-start))
        if(head<start&&head)a.addUpdateRange(0,n*head)
        a.needsUpdate=true
      }
      geo.setDrawRange(0,size*6)
    }
  }
}
