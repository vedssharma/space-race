import * as T from 'three'

// A fixed pool of incandescent fragments. Their initial velocity inherits
// part of the car velocity, then they cool and fall without air resistance.
export function debris(scene,g=1.62){
  const count=220,lines=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(count*6),3)
  const color=new T.BufferAttribute(new Float32Array(count*6),3)
  lines.setAttribute('position',pos);lines.setAttribute('color',color)
  const stream=new T.LineSegments(lines,new T.LineBasicMaterial({vertexColors:true,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
  stream.frustumCulled=false;scene.add(stream)
  const active=Array.from({length:count},()=>({life:0})),seen=new Set()
  let cursor=0
  return (drivers,dt)=>{
    for(const d of drivers){
      const h=d.lastHit
      if(!h||seen.has(h))continue
      seen.add(h)
      const count=7+Math.round(h.severity*38)
      for(let i=0;i<count;i++){
        const p=active[cursor]
        cursor=(cursor+1)%active.length
        const out=Math.random()*6,spread=(Math.random()-.5)*15
        p.x=h.x;p.z=h.z;p.y=h.y;p.floor=d.deck;p.bounced=false
        p.vx=Math.sin(d.yaw)*d.v*.66-h.nx*out-h.nz*spread
        p.vz=-Math.cos(d.yaw)*d.v*.66-h.nz*out+h.nx*spread
        p.vy=(Math.random()-.22)*6
        p.life=.18+Math.random()*.52;p.heat=.45+h.severity
      }
    }
    for(let i=0;i<count;i++){
      const p=active[i]
      if(p.life<=0)continue
      p.life-=dt;p.vy-=dt*g
      p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt
      if(p.y<p.floor+.02){
        if(!p.bounced&&p.life>.05&&p.vy<-.4){
          p.y=p.floor+.025;p.vy=-p.vy*.35;p.vx*=.78;p.vz*=.78;p.bounced=true
        }else{p.life=0}
      }
      const b=Math.min(1,Math.max(0,p.life*4))*p.heat
      pos.setXYZ(2*i,p.x,p.y,p.z)
      pos.setXYZ(2*i+1,p.x-p.vx*.024,p.y-p.vy*.024,p.z-p.vz*.024)
      color.setXYZ(2*i,2.8*b,1.15*b,.32*b)
      color.setXYZ(2*i+1,1.05*b,.22*b,.03*b)
    }
    pos.needsUpdate=true;color.needsUpdate=true
  }
}
