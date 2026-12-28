import test from 'node:test'
import assert from 'node:assert/strict'
import { updatePlayerSteer, computePlayerCornering } from './src/steering.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))

function legacyCornering({ speed, dir, grip, thrust, bend, steer, guidance, assist, hereYaw, aheadYaw, dYaw, center }) {
  let yawRate
  if (assist) {
    const correction = clamp(-center * 0.012, -0.46, 0.46)
    const lock = 0.16 + 0.37 / (1 + speed * 0.07)
    const target = hereYaw + angle(aheadYaw - hereYaw) * 0.48 + dir * (steer * lock + correction)
    yawRate = angle(target - dYaw) * 3.8 * guidance + bend * (speed * dir) * 0.7 * guidance + steer * (1 - guidance) * dir * 0.85
  } else {
    yawRate = (speed * dir) * Math.tan(steer * (0.52 / (1 + speed * 0.055))) / 2.85
  }
  const maxTurn = Math.min(speed * 0.19, grip * 1.24 / Math.max(1, speed))
  return {
    yawRate: clamp(yawRate, -maxTurn, maxTurn),
    wheelAngle: steer * (0.45 / (1 + speed * 0.052)),
    latBudget: Math.sqrt(Math.max(0, grip * grip - thrust * thrust)),
  }
}

const baseParams = {
  speed: 25,
  dir: 1,
  grip: 3.2,
  thrust: 2.0,
  bend: 0.024,
  steer: 1,
  guidance: 0.38,
  assist: true,
  hereYaw: 0,
  aheadYaw: 0.25,
  dYaw: 0,
  center: 0,
  handbrake: 0,
  side: 0,
}

test('updatePlayerSteer responds faster than legacy dt*8 smoothing and returns faster than turn-in', () => {
  const dt = 1 / 120

  // Turn-in from center
  const dNew = { steer: 0 }
  const dLegacy = { steer: 0 }
  for (let i = 0; i < 6; i++) {
    const out = updatePlayerSteer(dNew, 1, dt)
    assert.equal(out, dNew.steer)
    dLegacy.steer += (1 - dLegacy.steer) * dt * 8
  }
  assert.ok(dNew.steer > dLegacy.steer, `expected ${dNew.steer} > ${dLegacy.steer}`)

  // Return-to-center rate (16) is faster than turn-in rate (12)
  const dTurnIn = { steer: 0 }
  const dCenter = { steer: 1 }
  updatePlayerSteer(dTurnIn, 1, dt)
  updatePlayerSteer(dCenter, 0, dt)
  const turnInDelta = Math.abs(dTurnIn.steer - 0)
  const centerDelta = Math.abs(dCenter.steer - 1)
  assert.ok(centerDelta > turnInDelta, `expected centerDelta ${centerDelta} > turnInDelta ${turnInDelta}`)

  // Countersteer rate (16) is also faster than turn-in rate (12)
  const dCounter = { steer: 1 }
  updatePlayerSteer(dCounter, -1, dt)
  const counterFraction = Math.abs(dCounter.steer - 1) / 2
  assert.ok(counterFraction > turnInDelta, `expected counterFraction ${counterFraction} > turnInDelta ${turnInDelta}`)

  // Finite and bounded across large dt and repeated steps
  const dBound = { steer: 0.8 }
  for (const target of [-1, 1, 0, -1, 1]) {
    const out = updatePlayerSteer(dBound, target, 10)
    assert.ok(Number.isFinite(out))
    assert.ok(out >= -1 && out <= 1, `expected bounded steer, got ${out}`)
  }
  const dTiny = { steer: 0.5 }
  assert.equal(updatePlayerSteer(dTiny, 0.5, 0), 0.5)
})

test('cornerTightness is 0 on straights and ramps cleanly to 1 on tight hairpins', () => {
  for (const bend of [0, 0.001, -0.002, 0.003, -0.003]) {
    const res = computePlayerCornering({ ...baseParams, bend })
    assert.equal(res.cornerTightness, 0)
  }

  const quarter = computePlayerCornering({ ...baseParams, bend: 0.003 + 0.018 * 0.25 })
  const half = computePlayerCornering({ ...baseParams, bend: 0.003 + 0.018 * 0.5 })
  const threeQuarter = computePlayerCornering({ ...baseParams, bend: -0.003 - 0.018 * 0.75 })
  assert.ok(Math.abs(quarter.cornerTightness - 0.25) < 1e-12)
  assert.ok(Math.abs(half.cornerTightness - 0.5) < 1e-12)
  assert.ok(Math.abs(threeQuarter.cornerTightness - 0.75) < 1e-12)

  for (const bend of [0.021, -0.021, 0.05, -1]) {
    const res = computePlayerCornering({ ...baseParams, bend })
    assert.equal(res.cornerTightness, 1)
  }
})

test('latBudget matches straight-line formula at steer=0 and improves under throttle + steer', () => {
  const straight = computePlayerCornering({ ...baseParams, steer: 0, bend: 0, grip: 4.0, thrust: 2.5 })
  const naive = Math.sqrt(4.0 * 4.0 - 2.5 * 2.5)
  assert.ok(Math.abs(straight.latBudget - naive) < 1e-12)

  for (const steer of [-1, 1]) {
    const corner = computePlayerCornering({ ...baseParams, steer, bend: 0.025, grip: 4.0, thrust: 3.4 })
    const cornerNaive = Math.sqrt(4.0 * 4.0 - 3.4 * 3.4)
    assert.ok(corner.latBudget > cornerNaive, `expected ${corner.latBudget} > ${cornerNaive}`)
  }

  // Also holds at thrust === grip
  const fullGripThrust = computePlayerCornering({ ...baseParams, steer: 1, grip: 3.0, thrust: 3.0 })
  assert.ok(fullGripThrust.latBudget > 0)
})

test('tight-corner turning authority improves over legacy in Assisted and Natural Grip including Moon gravity', () => {
  const moonNaturalGrip = 1.62 * 1.28

  const scenarios = [
    { label: 'assisted standard grip', assist: true, grip: 3.5, speed: 25, guidance: 0.38, bend: 0.025, aheadYaw: 0.25 },
    { label: 'assisted low guidance', assist: true, grip: 3.5, speed: 30, guidance: 0.19, bend: 0.03, aheadYaw: 0.3 },
    { label: 'assisted moon grip', assist: true, grip: moonNaturalGrip, speed: 22, guidance: 0.32, bend: 0.026, aheadYaw: 0.28 },
    { label: 'natural standard grip', assist: false, grip: 3.5, speed: 25, guidance: 0, bend: 0.025, aheadYaw: 0.25 },
    { label: 'natural moon grip', assist: false, grip: moonNaturalGrip, speed: 22, guidance: 0, bend: 0.026, aheadYaw: 0.28 },
  ]

  for (const s of scenarios) {
    const params = { ...baseParams, ...s, steer: 1, thrust: s.grip * 0.8 }
    const next = computePlayerCornering(params)
    const old = legacyCornering(params)
    assert.ok(
      Math.abs(next.yawRate) > Math.abs(old.yawRate),
      `${s.label}: expected |${next.yawRate}| > |${old.yawRate}|`
    )
    assert.ok(
      Math.abs(next.wheelAngle) > Math.abs(old.wheelAngle),
      `${s.label}: expected wheelAngle |${next.wheelAngle}| > |${old.wheelAngle}|`
    )
  }

  // Symmetric for left turns
  const right = computePlayerCornering({ ...baseParams, assist: false, grip: moonNaturalGrip, steer: 1, bend: 0.026 })
  const left = computePlayerCornering({ ...baseParams, assist: false, grip: moonNaturalGrip, steer: -1, bend: -0.026 })
  assert.ok(Math.abs(right.yawRate + left.yawRate) < 1e-12)
})

test('sideDamp stays 1.8 when drifting or on straights and rises on tight non-drift corners', () => {
  assert.equal(computePlayerCornering({ ...baseParams, bend: 0, handbrake: 0 }).sideDamp, 1.8)
  assert.equal(computePlayerCornering({ ...baseParams, bend: 0.002, handbrake: 0 }).sideDamp, 1.8)
  assert.equal(computePlayerCornering({ ...baseParams, bend: 0.025, handbrake: 0.5 }).sideDamp, 1.8)
  assert.equal(computePlayerCornering({ ...baseParams, bend: 0.025, handbrake: 1 }).sideDamp, 1.8)

  const mid = computePlayerCornering({ ...baseParams, bend: 0.003 + 0.009, handbrake: 0 }).sideDamp
  const full = computePlayerCornering({ ...baseParams, bend: 0.025, handbrake: 0 }).sideDamp
  assert.ok(mid > 1.8 && mid < full)
  assert.ok(Math.abs(mid - (1.8 + 0.75 * 0.5)) < 1e-12)
  assert.ok(Math.abs(full - 2.55) < 1e-12)
})

test('all outputs remain strictly finite at edge inputs', () => {
  const edgeCases = [
    { speed: 0, bend: 0, guidance: 0, grip: 0, thrust: 0, steer: 0, assist: true, handbrake: 0 },
    { speed: 0, bend: 1000, guidance: 0, grip: 2.0, thrust: 5.0, steer: 1, assist: true, handbrake: 0 },
    { speed: 0, bend: -1000, guidance: 0, grip: 0, thrust: 10, steer: -1, assist: false, handbrake: 1 },
    { speed: 120, bend: 500, guidance: 0, grip: 1.62 * 1.28, thrust: 2.5, steer: 1, assist: true, handbrake: 0 },
    { speed: 120, bend: -500, guidance: 1, grip: 1.62 * 1.28, thrust: 2.5, steer: -1, assist: false, handbrake: 0 },
    { speed: 0.01, bend: 0.03, guidance: 0, grip: 0.1, thrust: 0.5, steer: 1, assist: true, handbrake: 0.2 },
  ]

  for (const c of edgeCases) {
    const res = computePlayerCornering({ ...baseParams, ...c })
    for (const key of ['yawRate', 'wheelAngle', 'latBudget', 'sideDamp', 'cornerTightness']) {
      assert.ok(Number.isFinite(res[key]), `expected finite ${key} for ${JSON.stringify(c)}, got ${res[key]}`)
    }
  }
})
