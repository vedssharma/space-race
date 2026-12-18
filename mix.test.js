import test from 'node:test'
import assert from 'node:assert/strict'
import {circuits,newRace,tick} from './src/race.js'
import {mix} from './src/mix.js'

test('acceleration shifts gears, unloads the motor, and mutes tire rumble in flight',()=>{
  const r=newRace(circuits[0]),d=r.drivers[0]
  let shifts=0,air=false
  const idle=mix(d)
  assert.ok(idle.low>idle.high)
  for(let i=0;i<1350;i++){
    const before=d.gear
    tick(r,{gas:1,steer:0,brake:0,reverse:0})
    const sound=mix(d)
    if(d.gear>before){
      shifts++
      assert.ok(sound.high<mix({...d,shift:0}).high)
    }
    if(d.air){
      air=true
      assert.equal(sound.road+sound.skid,0)
      assert.ok(sound.high>0)
    }
    assert.ok(Object.values(sound).every(Number.isFinite))
  }
  assert.ok(shifts>=2&&air)
  assert.ok(mix({...d,throttle:0}).filter<mix(d).filter)
})
