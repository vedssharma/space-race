import test from 'node:test'
import assert from 'node:assert/strict'
import { circuits, gravity, newRace, rampRise, step } from './src/race.js'
import { resolveRamps } from './src/ramps.js'

function setupDriver(track, s, lane, speed) {
  const race = newRace(track, 1)
  race.time = 1
  race.drivers.length = 1
  const d = race.drivers[0]
  const pose = track.at(s, lane)
  Object.assign(d, pose, {
    s,
    lane,
    v: speed,
    side: 0,
    y: 0,
    vy: 0,
    air: 0,
    pitch: 0,
    roll: 0,
    spin: 0,
    yawKick: 0,
    scrape: 0,
    rampClimb: null,
    deck: track.height(s),
    grade: track.grade(s)
  })
  return { race, d }
}

function advanceAlongTrack(race, d, speed, lane, dt = step) {
  const prev = d.s
  const nextS = prev + speed * dt
  const pose = race.track.at(nextS, lane)
  d.x = pose.x
  d.z = pose.z
  d.yaw = pose.yaw
  d.s = nextS
  d.lane = lane
  d.grade = race.track.grade(nextS)
  const vx = Math.sin(d.yaw) * speed
  const vz = -Math.cos(d.yaw) * speed
  const res = resolveRamps(race, d, prev, dt, gravity, vx, vz, rampRise)
  if (!d.air) d.y = res.floor
  return { prev, res }
}

test('dead-center ramp crossing (cover === 1) achieves full rise, exact slope/pitch, and full vy launch', () => {
  const track = circuits[0]
  const r = track.ramps[0]
  const speed = 36
  const fullRise = rampRise(r, gravity)
  const fullSlope = fullRise / r.len
  const { race, d } = setupDriver(track, r.s, r.lane, speed)

  let maxFloor = 0
  let maxPitch = 0
  let launched = false
  let expectedFullVy = 0

  while (d.s <= r.s + r.len + 1) {
    const { prev, res } = advanceAlongTrack(race, d, speed, r.lane)
    if (!d.air) {
      maxFloor = Math.max(maxFloor, res.floor)
      maxPitch = Math.max(maxPitch, d.pitch)
      assert.equal(d.roll, 0)
    } else if (!launched) {
      launched = true
      const fwd = (d.s - prev) / step
      expectedFullVy = fwd * (fullSlope + d.grade)
    }
  }

  assert.ok(launched, 'dead-center run must launch off the ramp lip')
  assert.ok(Math.abs(maxFloor - fullRise) < 0.04, `expected floor near fullRise=${fullRise}, got ${maxFloor}`)
  assert.ok(Math.abs(maxPitch - Math.atan(fullSlope)) < 1e-9, 'pitch should match exact ramp slope angle')
  assert.ok(Math.abs(d.vy - expectedFullVy) < 1e-9, 'launch vy should match full slope + grade')
  assert.ok(Math.abs(d.v - speed * Math.cos(Math.atan(fullSlope))) < 1e-9, 'forward speed should project along ramp slope')
})

test('side-edge straddling crossing achieves partial floor, outward roll, and partial vy launch', () => {
  const track = circuits[0]
  const r = track.ramps[0]
  const speed = 36
  const fullRise = rampRise(r, gravity)
  const fullSlope = fullRise / r.len
  const straddleLane = r.lane + r.w / 2 + 0.35

  const { race, d } = setupDriver(track, r.s, straddleLane, speed)

  let maxFloor = 0
  let maxRoll = 0
  let launched = false
  let fullVyAtLip = 0

  while (d.s <= r.s + r.len + 1) {
    const { prev, res } = advanceAlongTrack(race, d, speed, straddleLane)
    if (!d.air) {
      maxFloor = Math.max(maxFloor, res.floor)
      maxRoll = Math.max(maxRoll, d.roll)
    } else if (!launched) {
      launched = true
      const fwd = (d.s - prev) / step
      fullVyAtLip = fwd * (fullSlope + d.grade)
    }
  }

  assert.ok(maxFloor > 0 && maxFloor < fullRise, `expected partial floor in (0, ${fullRise}), got ${maxFloor}`)
  assert.ok(maxRoll > 0, `expected positive outward roll while straddling +lane edge, got ${maxRoll}`)
  assert.ok(launched && d.air > 0, 'straddling crossing should launch at the lip')
  assert.ok(d.vy > 0 && d.vy < fullVyAtLip, `expected partial launch 0 < ${d.vy} < ${fullVyAtLip}`)
})

test('climbing halfway up the ramp then sliding laterally off the side edge launches into a partial jump', () => {
  const track = circuits[0]
  const r = track.ramps[0]
  const speed = 30
  const { race, d } = setupDriver(track, r.s, r.lane, speed)

  while (d.s < r.s + r.len * 0.5) {
    advanceAlongTrack(race, d, speed, r.lane)
  }
  assert.ok(d.y > 0.08 && d.rampClimb, 'car should be elevated mid-ramp with rampClimb state')

  const outsideLane = r.lane + r.w / 2 + 1.15
  const { res } = advanceAlongTrack(race, d, speed, outsideLane)

  assert.equal(res.floor, 0, 'floor outside ramp width should be 0')
  assert.ok(d.air > 0, 'sliding off the ramp side edge mid-ramp should enter air state')
  assert.ok(d.vy > 0, `expected upward launch vy > 0 on mid-ramp edge drop-off, got ${d.vy}`)
  assert.ok(d.y > 0.08, 'car should not snap down to 0 when launching off the side edge')
  assert.ok(d.roll > 0, 'side edge drop-off should induce outward roll')
  assert.equal(d.rampClimb, null, 'rampClimb should clear on side edge launch')
})

test('impacting the tall side of the ramp from d.y = 0 laterally at s = r.s + r.len * 0.7 deflects outside r.w / 2 + 1.23', () => {
  const track = circuits[0]
  const r = track.ramps[0]
  const sImpact = r.s + r.len * 0.7
  const insideWallLane = r.lane + r.w / 2
  const { race, d } = setupDriver(track, sImpact, insideWallLane, 28)

  const here = track.at(sImpact)
  const tx = Math.sin(here.yaw)
  const tz = -Math.cos(here.yaw)
  const nx = Math.cos(here.yaw)
  const nz = Math.sin(here.yaw)

  // Moving forward while angled inward (-nx, -nz) into the +lane ramp side wall from ground level.
  const fwdSpeed = 28
  const inwardLat = -6
  const vx = tx * fwdSpeed + nx * inwardLat
  const vz = tz * fwdSpeed + nz * inwardLat
  d.v = Math.sin(d.yaw) * vx - Math.cos(d.yaw) * vz
  d.side = Math.cos(d.yaw) * vx + Math.sin(d.yaw) * vz
  d.y = 0
  d.air = 0

  const prev = sImpact - fwdSpeed * step
  const res = resolveRamps(race, d, prev, step, gravity, vx, vz, rampRise)

  const minOutsideLane = r.lane + r.w / 2 + 1.23
  assert.ok(d.lane >= minOutsideLane - 1e-9, `expected deflection outside ${minOutsideLane}, got ${d.lane}`)
  assert.equal(res.floor, 0, 'low side-wall impact should not lift onto the ramp top')
  assert.equal(d.air, 0, 'low side-wall impact should stay grounded')

  const latAfter = res.vx * nx + res.vz * nz
  assert.ok(latAfter > 0, `expected inward lateral velocity to reflect outward (> 0), got ${latAfter}`)
  assert.ok(d.scrape >= 0.55, `expected scrape >= 0.55, got ${d.scrape}`)
  assert.ok(d.yawKick > 0, `expected positive deflection yawKick, got ${d.yawKick}`)
})
