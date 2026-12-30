import * as T from 'three'

// A fixed pool of incandescent fragments. Their initial velocity inherits
// part of the car velocity, then they cool and fall without air resistance.
export function debris(scene,g=1.62){
  const count=220,lines=new T.BufferGeometry()
  const posArr=new Float32Array(count*6)
  const colArr=new Float32Array(count*6)
  const pos=new T.BufferAttribute(posArr,3)
  const color=new T.BufferAttribute(colArr,3)
  pos.setUsage(T.DynamicDrawUsage)
  color.setUsage(T.DynamicDrawUsage)
  lines.setAttribute('position',pos);lines.setAttribute('color',color)
  lines.setDrawRange(0,0)
  const stream=new T.LineSegments(lines,new T.LineBasicMaterial({vertexColors:true,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
  stream.frustumCulled=false;scene.add(stream)
  const pool=Array.from({length:count},()=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,floor:0,life:0,heat:0,bounced:false}))
  const seen=new WeakSet()
  let activeCount=0,cursor=0,prevActive=0
  return (drivers,dt)=>{
    for(let di=0;di<drivers.length;di++){
      const d=drivers[di]
      const h=d.lastHit
      if(!h||typeof h!=='object'||seen.has(h))continue
      seen.add(h)
      const spawn=7+Math.round(h.severity*38)
      const sinY=Math.sin(d.yaw)*d.v*.66,cosY=Math.cos(d.yaw)*d.v*.66
      for(let i=0;i<spawn;i++){
        let p
        if(activeCount<count){
          p=pool[activeCount++]
        }else{
          p=pool[cursor]
          cursor=(cursor+1)%count
        }
        const out=Math.random()*6,spread=(Math.random()-.5)*15
        p.x=h.x;p.z=h.z;p.y=h.y;p.floor=d.deck;p.bounced=false
        p.vx=sinY-h.nx*out-h.nz*spread
        p.vz=-cosY-h.nz*out+h.nx*spread
        p.vy=(Math.random()-.22)*6
        p.life=.18+Math.random()*.52;p.heat=.45+h.severity
      }
    }
    let i=0
    while(i<activeCount){
      const p=pool[i]
      p.life-=dt;p.vy-=dt*g
      p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt
      if(p.y<p.floor+.02){
        if(!p.bounced&&p.life>.05&&p.vy<-.4){
          p.y=p.floor+.025;p.vy=-p.vy*.35;p.vx*=.78;p.vz*=.78;p.bounced=true
        }else{
          p.life=0
        }
      }
      if(p.life<=0){
        activeCount--
        if(i<activeCount){
          pool[i]=pool[activeCount]
          pool[activeCount]=p
        }
        continue
      }
      const b=Math.min(1,Math.max(0,p.life*4))*p.heat
      const i6=i*6
      posArr[i6]=p.x;posArr[i6+1]=p.y;posArr[i6+2]=p.z
      posArr[i6+3]=p.x-p.vx*.024;posArr[i6+4]=p.y-p.vy*.024;posArr[i6+5]=p.z-p.vz*.024
      colArr[i6]=2.8*b;colArr[i6+1]=1.15*b;colArr[i6+2]=.32*b
      colArr[i6+3]=1.05*b;colArr[i6+4]=.22*b;colArr[i6+5]=.03*b
      i++
    }
    if(activeCount!==prevActive){
      lines.setDrawRange(0,activeCount*2)
      prevActive=activeCount
    }
    if(activeCount>0){
      pos.needsUpdate=true
      color.needsUpdate=true
    }
  }
}
