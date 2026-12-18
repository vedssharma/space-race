import test from 'node:test'
import assert from 'node:assert/strict'
import {circuits,newRace,recover,tick} from './src/race.js'
import {solveContacts,halfLength,halfWidth} from './src/contact.js'

function setup(){
  const r=newRace(circuits[0])
  r.time=2
  const [a,b]=r.drivers
  r.drivers=[a,b]
  for(const d of r.drivers)Object.assign(d,{s:50,lane:0,yaw:0,x:0,z:-50})
  return {r,a,b}
}
test('bumper hit transfers longitudinal momentum, crushes the right panels and separates both bodies',()=>{
  const {r,a,b}=setup()
  a.v=30;b.v=9;b.z-=4.7
  const momentum=()=>a.v*a.model.mass+b.v*b.model.mass
  const before=momentum()
  solveContacts(r)
  assert.ok(Math.abs(momentum()-before)<1e-6)
  assert.ok(a.v>9&&a.v<b.v&&b.v<30)
  assert.ok(a.z-b.z>=2*halfLength)
  assert.ok(a.zones.front>0&&b.zones.rear>0)
  assert.equal(a.zones.rear,0)
  assert.equal(r.hits,1)
  const loss=a.damage
  solveContacts(r)
  recover(r)
  assert.equal(a.damage,loss)
  assert.equal(newRace(circuits[0]).drivers[0].damage,0)
})
test('lateral impact spins an offset rival and removes closing velocity',()=>{
  const {r,a,b}=setup()
  b.z-=1.2;b.x=2.3;a.side=9;a.v=b.v=20
  solveContacts(r)
  assert.ok(b.x-a.x>=halfWidth*2)
  assert.ok(b.side>0&&a.side<9)
  assert.ok(Math.abs(b.yawKick)>.2&&Math.abs(a.yawKick)>.2)
  assert.ok(a.zones.right>0&&b.zones.left>0)
})
test('rotated nose reaches a rival beyond the lane test, while vertical clearance allows a jump',()=>{
  const {r,a,b}=setup()
  a.yaw=Math.PI/3;a.v=19;b.x=3.25;a.y=2
  solveContacts(r)
  assert.equal(r.hits,0)
  a.y=0
  solveContacts(r)
  assert.equal(r.hits,1)
  assert.ok(b.side>0)
})
test('wall scrape retains more speed and does less damage than a direct hit',()=>{
  function into(angle){
    const {r,a}=setup()
    r.drivers=[a]
    Object.assign(a,{x:r.track.width-.9,yaw:angle,v:26})
    solveContacts(r)
    return a
  }
  const skim=into(.08),headOn=into(Math.PI/2)
  assert.ok(skim.v>22&&skim.damage<headOn.damage)
  assert.ok(headOn.v<0&&headOn.damage>.1)
})
test('opposing cars cannot cross through one another at maximum speed',()=>{
  const {r,a,b}=setup()
  a.v=b.v=50;b.z-=5.45;b.yaw=Math.PI
  tick(r,{gas:0,steer:0,brake:0,reverse:0})
  assert.ok(a.z-b.z>=4.89)
  assert.ok(a.damage>0&&b.damage>0)
})
test('landing on a roof loads the suspension without ejecting either car sideways',()=>{
  const {r,a,b}=setup()
  Object.assign(a,{air:2,vy:-3.5,y:1.38,v:18})
  b.v=18
  solveContacts(r)
  assert.ok(a.vy>0&&a.y>=1.39&&b.bounce>0)
  assert.equal(a.x,0)
  assert.equal(b.x,0)
  assert.ok(a.damage>0&&b.damage>0)
})
test('a crushed nose continues to limit acceleration after recovery',()=>{
  const {r,a,b}=setup()
  a.v=44;b.z-=4.75
  solveContacts(r)
  recover(r)
  const clean=newRace(circuits[0])
  clean.time=r.time
  const baseline=clean.drivers[0]
  Object.assign(baseline,clean.track.at(a.s),{s:a.s})
  r.drivers=[a];clean.drivers=[baseline]
  const input={gas:1,steer:0,brake:0,reverse:0}
  for(let n=0;n<120;n++){tick(r,input);tick(clean,input)}
  assert.ok(a.v<baseline.v*.93)
})
