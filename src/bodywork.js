import * as T from 'three'

const {abs,sin,cos,exp,min,max}=Math
// Each dent is in the original chassis coordinate system. Rebuild only on
// impact so a stationary contact can't keep folding the same vertices inward.
export function damageBody(body){
  const panels=[]
  body.updateMatrixWorld()
  for(const obj of body.children){
    if(!obj.isMesh)continue
    const g=obj.geometry
    if(obj.position.lengthSq()){
      obj.updateMatrix()
      g.applyMatrix4(obj.matrix)
      obj.position.set(0,0,0);obj.quaternion.identity()
    }
    const positions=g.attributes.position
    const colors=new T.BufferAttribute(new Float32Array(positions.count*3).fill(1),3)
    g.setAttribute('color',colors)
    obj.material.vertexColors=true
    panels.push({g,positions,colors,original:positions.array.slice()})
  }
  let hit
  return d=>{
    if(!d.lastHit||hit===d.lastHit)return
    hit=d.lastHit
    for(const {g,positions,colors,original} of panels){
      let changed=false
      for(let i=0;i<positions.count;i++){
        const x=original[i*3],y=original[i*3+1],z=original[i*3+2]
        let dx=0,dy=0,dz=0,scar=0
        for(const dent of d.dents){
          const end=dent.zone==='front'||dent.zone==='rear'
          const r=(x-dent.x)**2+(z-dent.z)**2+1.4*(y-.73)**2
          if(r>3.2)continue
          const weight=exp(-r/(.31+dent.severity*.66))*dent.severity
          const buckle=sin(x*17+z*11)*cos(y*19-z*7)
          if(end)dz+=(dent.zone==='front'?1:-1)*(.44+.066*buckle)*weight
          else dx+=(dent.zone==='left'?1:-1)*(.245+.043*buckle)*weight
          dy+=weight*(.105*buckle+.05)
          scar+=weight*(.69+.25*sin(31*x+59*y+15*z))
        }
        const tint=max(.14,1-scar)
        colors.setXYZ(i,tint,tint,tint)
        const previous=positions.getX(i)!==x||positions.getY(i)!==y||positions.getZ(i)!==z
        if(!previous&&scar===0)continue
        positions.setXYZ(i,x+max(-.29,min(.29,dx)),y+max(-.14,min(.17,dy)),z+max(-.54,min(.54,dz)))
        changed=true
      }
      if(changed){
        positions.needsUpdate=true;colors.needsUpdate=true
        g.computeVertexNormals();g.computeBoundingSphere()
      }
    }
  }
}

// Broad chassis occlusion plus four short tire footprints anchors the car
// when real-time shadows are turned off, too.
export function underbody(){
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
  const mesh=new T.Mesh(new T.PlaneGeometry(4,8),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2
  }))
  mesh.rotation.x=-Math.PI/2
  return mesh
}
