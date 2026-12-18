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

// One ring of indexed strips for all rear tires. Reuse old segments and
// disconnect on takeoff or recovery so no streak can bridge a jump.
export function tireMarks(scene,track){
  const count=3072,geo=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(count*12),3).setUsage(T.DynamicDrawUsage)
  const colors=new T.BufferAttribute(new Float32Array(count*16),4).setUsage(T.DynamicDrawUsage)
  const uv=new Float32Array(count*8),indices=new Uint16Array(count*6)
  for(let i=0;i<count;i++){
    const v=i*4
    indices.set([v,v+1,v+2,v+1,v+3,v+2],i*6)
    uv.set([0,0,1,0,0,1,1,1],i*8)
  }
  geo.setAttribute('position',position)
  geo.setAttribute('color',colors)
  geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  geo.setIndex(new T.BufferAttribute(indices,1))
  const pixels=new Uint8Array(32*64*4).fill(255)
  for(let j=0;j<64;j++)for(let i=0;i<32;i++){
    const tread=(j+abs(i-15.5)*.45)%8<5?240:135
    pixels[(j*32+i)*4+3]=min(1,i/4,(31-i)/4)*tread
  }
  const map=new T.DataTexture(pixels,32,64)
  map.magFilter=T.LinearFilter;map.needsUpdate=true
  const marks=new T.Mesh(geo,new T.MeshBasicMaterial({
    color:0x151318,map,transparent:true,vertexColors:true,depthWrite:false,
    side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }))
  marks.material.forceSinglePass=true
  marks.name='Tire tracks';marks.frustumCulled=false;scene.add(marks)

  // Separate strip pool for front tires (braking, cornering, and landing load).
  const fCount=2048,fGeo=new T.BufferGeometry()
  const fPos=new T.BufferAttribute(new Float32Array(fCount*12),3).setUsage(T.DynamicDrawUsage)
  const fCol=new T.BufferAttribute(new Float32Array(fCount*16),4).setUsage(T.DynamicDrawUsage)
  const fUv=new Float32Array(fCount*8),fIdx=new Uint16Array(fCount*6)
  for(let i=0;i<fCount;i++){
    const v=i*4
    fIdx.set([v,v+1,v+2,v+1,v+3,v+2],i*6)
    fUv.set([0,0,1,0,0,1,1,1],i*8)
  }
  fGeo.setAttribute('position',fPos);fGeo.setAttribute('color',fCol)
  fGeo.setAttribute('uv',new T.BufferAttribute(fUv,2));fGeo.setIndex(new T.BufferAttribute(fIdx,1))
  const fMarks=new T.Mesh(fGeo,marks.material)
  fMarks.name='Front tire tracks';fMarks.frustumCulled=false;scene.add(fMarks)
  fGeo.setDrawRange(0,0)

  const last=[]
  let head=0,size=0,fHead=0,fSize=0
  geo.setDrawRange(0,0)
  return drivers=>{
    const start=head,fStart=fHead
    for(const d of drivers){
      if(d.air||d.missed||d.finish||d.y>.015||abs(d.v)<1.5){
        last[d.i]=null
        continue
      }
      const old=last[d.i],gap=old?hypot(d.x-old.x,d.z-old.z):Infinity
      if(gap<.63)continue
      const c=cos(d.yaw),s=sin(d.yaw),delta=d.yaw-track.at(d.s).yaw
      const y=d.deck+.024-1.47*d.grade*cos(delta)
      const fy=d.deck+.024+1.47*d.grade*cos(delta)
      const slip=min(1,max(abs(d.side)*.2,d.handbrake,d.braking?.5:0,(d.wheelSlip||0)*.55))
      const fSlip=min(1,max(abs(d.side)*.18,d.braking?.65:0,(d.wheelSlip||0)*.5,d.landing*.7))
      const p={x:d.x,z:d.z,c,s,y,fy,slope:d.grade*sin(delta),opacity:.16+.54*slip,fOpacity:.08+.52*fSlip}
      last[d.i]=p
      if(gap>4.8)continue
      for(const sign of [-1,1]){
        let v=head*4
        for(const q of [old,p])for(const offset of [-.205,.205]){
          const x=sign*1.032+offset
          position.setXYZ(v,q.x+q.c*x-q.s*1.47,q.y-q.slope*x,q.z+q.s*x+q.c*1.47)
          colors.setXYZW(v++,1,1,1,q.opacity)
        }
        head=(head+1)%count
        size=min(size+1,count)

        let fv=fHead*4
        for(const q of [old,p])for(const offset of [-.205,.205]){
          const x=sign*1.032+offset
          fPos.setXYZ(fv,q.x+q.c*x+q.s*1.47,q.fy-q.slope*x,q.z+q.s*x-q.c*1.47)
          fCol.setXYZW(fv++,1,1,1,q.fOpacity)
        }
        fHead=(fHead+1)%fCount
        fSize=min(fSize+1,fCount)
      }
    }
    if(head!==start){
      for(const a of [position,colors]){
        const n=a.itemSize*4
        a.addUpdateRange(n*start,n*((head<start?count:head)-start))
        if(head<start&&head)a.addUpdateRange(0,n*head)
        a.needsUpdate=true
      }
      geo.setDrawRange(0,size*6)
    }
    if(fHead!==fStart){
      for(const a of [fPos,fCol]){
        const n=a.itemSize*4
        a.addUpdateRange(n*fStart,n*((fHead<fStart?fCount:fHead)-fStart))
        if(fHead<fStart&&fHead)a.addUpdateRange(0,n*fHead)
        a.needsUpdate=true
      }
      fGeo.setDrawRange(0,fSize*6)
    }
  }
}
