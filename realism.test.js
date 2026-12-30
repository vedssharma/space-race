import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cars, circuits, getCircuits, newRace, recover, tick } from './src/race.js'
import { surfaceProfile } from './src/planets.js'
import { damageBody } from './src/bodywork.js'
import { vehicle } from './src/vehicle.js'
import { SKID_LIFETIME, SLIP_MARK_THRESHOLD, tireMarks } from './src/tracks.js'

const neutral = { gas: 0, steer: 0, reverse: 0, brake: false, drift: false }

function ensureMockDom() {
  if (typeof globalThis.document !== 'undefined') return
  const makeCtx = (w = 128, h = 128) => {
    const grad = { addColorStop() {} }
    return {
      canvas: { width: w, height: h },
      fillStyle: '#000', strokeStyle: '#000', font: '12px sans-serif', textAlign: 'left',
      globalCompositeOperation: 'source-over',
      save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
      beginPath() {}, closePath() {}, ellipse() {}, rect() {}, arc() {}, fill() {}, stroke() {},
      fillRect() {}, clearRect() {}, fillText() {},
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
      createImageData: (iw, ih) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
      putImageData() {}
    }
  }
  globalThis.document = {
    createElement: (tag) => tag === 'canvas'
      ? { width: 128, height: 128, getContext() { return makeCtx(this.width, this.height) } }
      : { style: {} }
  }
}

test('spring-damper chassis pitches forward under braking, squats backward under acceleration, and settles smoothly', () => {
  const r = newRace(circuits[0], 0, true)
  r.time = 1
  r.drivers.length = 1
  const p = r.drivers[0]
  p.v = 12
  for (let i = 0; i < 45; i++) tick(r, { ...neutral, gas: 1 })
  assert.ok(p.longG > 0.1, `expected positive longG during acceleration, got ${p.longG}`)
  assert.ok(p.pitch > 0.01, `expected positive pitch (rear squat) under acceleration, got ${p.pitch}`)

  p.v = 34
  for (let i = 0; i < 45; i++) tick(r, { ...neutral, brake: true })
  assert.ok(p.longG < -0.1, `expected negative longG during braking, got ${p.longG}`)
  assert.ok(p.pitch < -0.01, `expected negative pitch (forward nose dive) under braking, got ${p.pitch}`)

  p.v = 0
  for (let i = 0; i < 360; i++) tick(r, neutral)
  assert.ok(Math.abs(p.pitch) < 0.01, `pitch should settle near zero, got ${p.pitch}`)
  assert.ok(Math.abs(p.pitchVel) < 0.03, `pitchVel should damp near zero, got ${p.pitchVel}`)
})

test('softer suspension (Titan Baja) pitches more than stiff suspension (Aether F1)', () => {
  const rSoft = newRace(circuits[0], 5, true) // Titan Baja
  const rStiff = newRace(circuits[0], 6, true) // Aether F1
  rSoft.time = rStiff.time = 1
  rSoft.drivers.length = rStiff.drivers.length = 1
  rSoft.drivers[0].v = rStiff.drivers[0].v = 30
  let minSoft = 0, minStiff = 0
  for (let i = 0; i < 45; i++) {
    tick(rSoft, { ...neutral, brake: true })
    tick(rStiff, { ...neutral, brake: true })
    minSoft = Math.min(minSoft, rSoft.drivers[0].pitch)
    minStiff = Math.min(minStiff, rStiff.drivers[0].pitch)
  }
  assert.ok(Math.abs(minSoft) > Math.abs(minStiff) * 1.4, `soft ${minSoft} should dive noticeably more than stiff ${minStiff}`)
})

test('chassis rolls outward proportional to lateral G-force during corners', () => {
  const t = circuits[0]
  const rRight = newRace(t, 0, true)
  const rLeft = newRace(t, 0, true)
  rRight.time = rLeft.time = 1
  rRight.drivers.length = rLeft.drivers.length = 1
  rRight.drivers[0].v = rLeft.drivers[0].v = 30
  for (let i = 0; i < 45; i++) {
    tick(rRight, { ...neutral, gas: 1, steer: 1 })
    tick(rLeft, { ...neutral, gas: 1, steer: -1 })
  }
  const pr = rRight.drivers[0], pl = rLeft.drivers[0]
  assert.ok(pr.latG > 0.1, `right turn should produce positive latG, got ${pr.latG}`)
  assert.ok(pr.roll > 0.01, `right turn should roll outward left (positive roll), got ${pr.roll}`)
  assert.ok(pl.latG < -0.1, `left turn should produce negative latG, got ${pl.latG}`)
  assert.ok(pl.roll < -0.01, `left turn should roll outward right (negative roll), got ${pl.roll}`)

  // Higher speed produces stronger lateral G and larger outward roll magnitude.
  const rSlow = newRace(t, 0, true)
  rSlow.time = 1
  rSlow.drivers.length = 1
  rSlow.drivers[0].v = 10
  for (let i = 0; i < 45; i++) tick(rSlow, { ...neutral, gas: 1, steer: 1 })
  assert.ok(Math.abs(pr.roll) > Math.abs(rSlow.drivers[0].roll), 'higher-speed corner should produce greater outward roll')
})

test('independent 4-wheel Ackermann steering, differential RPM, handbrake lockup, and 3D hub/spin rig', () => {
  ensureMockDom()
  const r = newRace(circuits[0], 0, true)
  r.time = 1
  r.drivers.length = 1
  const p = r.drivers[0]
  p.v = 24
  for (let i = 0; i < 40; i++) tick(r, { ...neutral, gas: 1, steer: 1 })

  // Ackermann on a right turn: inner right front wheel (1) steers steeper than outer left front (0).
  assert.ok(p.wheelSteer[1] > p.wheelSteer[0] && p.wheelSteer[0] > 0, `expected Ackermann right turn wheelSteer[1] > wheelSteer[0] > 0, got ${p.wheelSteer}`)
  assert.equal(p.wheelSteer[2], 0)
  assert.equal(p.wheelSteer[3], 0)
  // Outer left wheels travel faster around a right turn than inner right wheels.
  assert.ok(p.wheelRpm[0] > p.wheelRpm[1], `outer FL RPM ${p.wheelRpm[0]} should exceed inner FR RPM ${p.wheelRpm[1]}`)
  assert.ok(p.wheelRpm[2] > p.wheelRpm[3], `outer RL RPM ${p.wheelRpm[2]} should exceed inner RR RPM ${p.wheelRpm[3]}`)

  // Handbrake locks rear wheels and spikes rear slip ratio above front.
  for (let i = 0; i < 25; i++) tick(r, { ...neutral, gas: 1, steer: 1, drift: true })
  assert.ok(p.wheelSlipRatio[2] > 0.6 && p.wheelSlipRatio[3] > 0.6, `expected high rear slip during handbrake drift, got ${p.wheelSlipRatio}`)
  assert.ok(Math.abs(p.wheelRpm[2]) < Math.abs(p.wheelRpm[0]) * 0.6, `handbrake should slow rear wheel RPM relative to front: ${p.wheelRpm}`)

  // Verify 3D vehicle hub (position.y, rotation.y) and spin (rotation.x) update independently.
  const car = vehicle(cars[0], '#f2eee6', '07')
  car.setSurfaceProfile(r.surface)
  p.wheelComp = [0.09, -0.04, 0.03, -0.02]
  p.wheelSteer = [0.22, 0.28, 0, 0]
  p.wheelAngle = [1.1, 1.5, 2.3, 2.8]
  p.wheelWear = [0.7, 0.2, 0.8, 0.2]
  p.dirtLevel = 0.1
  car.update(p)
  // wheels index mapping: 0=FL(0), 1=RL(2), 2=FR(1), 3=RR(3)
  assert.ok(Math.abs(car.wheels[0].position.y - 0.59) < 1e-6)
  assert.ok(Math.abs(car.wheels[2].position.y - 0.46) < 1e-6)
  assert.ok(Math.abs(car.wheels[0].rotation.y - (-0.22)) < 1e-6)
  assert.ok(Math.abs(car.wheels[2].rotation.y - (-0.28)) < 1e-6)
  assert.ok(Math.abs(car.wheelSpins[0].rotation.x - (-1.1)) < 1e-6)
  assert.ok(Math.abs(car.wheelSpins[3].rotation.x - (-2.8)) < 1e-6)
  assert.ok(car.wearUniforms.uWearAmount.value.x > car.wearUniforms.uWearAmount.value.y, 'left side wear should exceed right side wear')
})

test('surface wear accumulates off-road dust on Moon and wet mud on Earth tracks, biasing lower fenders/wheel wells', () => {
  ensureMockDom()
  // Moon dust profile & off-road accumulation.
  const moonSurf = surfaceProfile('moon', 0)
  assert.equal(moonSurf.type, 'dust')
  const rMoon = newRace(circuits[0], 0, true, 'race', 'moon')
  rMoon.time = 1
  rMoon.drivers.length = 1
  const pm = rMoon.drivers[0]
  const startLane = circuits[0].width * 0.92
  Object.assign(pm, circuits[0].at(100, startLane), { s: 100, lane: startLane, v: 26 })
  for (let i = 0; i < 180; i++) tick(rMoon, { ...neutral, gas: 1 })
  assert.ok(pm.offroadDist > 10, `expected offroadDist > 10, got ${pm.offroadDist}`)
  assert.ok(pm.dirtLevel > 0.1, `expected dirtLevel > 0.1, got ${pm.dirtLevel}`)
  assert.ok(pm.wheelWear[1] > pm.wheelWear[0], `right off-road wheels should accumulate more wear than inner left wheels: ${pm.wheelWear}`)

  // Earth wet mud profile (Tokyo Expressway trackId 2).
  const earthTracks = getCircuits('earth')
  const tokyoSurf = surfaceProfile('earth', 2)
  assert.equal(tokyoSurf.type, 'mud')
  assert.ok(tokyoSurf.wet > 0.5)
  const rEarth = newRace(earthTracks[2], 0, true, 'race', 'earth')
  rEarth.time = 1
  rEarth.drivers.length = 1
  const pe = rEarth.drivers[0]
  pe.v = 30
  for (let i = 0; i < 180; i++) tick(rEarth, { ...neutral, gas: 1 })
  assert.ok(pe.wetDist > 10, `expected wetDist > 10 on wet Tokyo track, got ${pe.wetDist}`)
  assert.ok(pe.dirtLevel > 0.1, `expected dirtLevel > 0.1 from wet spray, got ${pe.dirtLevel}`)

  // Verify recover() preserves wear while resetting dynamic suspension telemetry.
  const savedDirt = pe.dirtLevel
  recover(rEarth, pe)
  assert.equal(pe.dirtLevel, savedDirt)
  assert.equal(pe.longG, 0)
  assert.equal(pe.latG, 0)

  // Verify aWear vertex attribute weights lower fenders/wheel wells higher than roof.
  const testBody = new T.Group()
  const panelGeo = new T.BufferGeometry()
  panelGeo.setAttribute('position', new T.Float32BufferAttribute([
    -1.0, 0.45, -1.2, // lower front fender / wheel well
     0.0, 1.45,  0.0  // roof crown
  ], 3))
  testBody.add(new T.Mesh(panelGeo, new T.MeshStandardMaterial()))
  damageBody(testBody)
  const aWear = panelGeo.getAttribute('aWear')
  assert.ok(aWear, 'damageBody should attach aWear attribute')
  assert.ok(aWear.getX(0) > 0.6, `lower fender wear weight should be high, got ${aWear.getX(0)}`)
  assert.equal(aWear.getX(1), 0, `roof crown wear weight should be 0, got ${aWear.getX(1)}`)
})

test('tireMarks only emit segments above slip threshold and stamp birth/lifetime fade uniforms', () => {
  const scene = new T.Scene()
  const t = circuits[0]
  const update = tireMarks(scene, t, surfaceProfile('moon', 0))
  const mesh = scene.getObjectByName('Tire tracks')
  assert.ok(mesh, 'Tire tracks mesh should be added to scene')
  assert.ok(mesh.userData.skidUniforms, 'skidUniforms should be exposed')

  const r = newRace(t, 0, true)
  const d = r.drivers[0]
  d.air = 0; d.y = 0; d.v = 20; d.landing = 0

  // Below threshold -> zero skid segments drawn.
  d.wheelSlipRatio = [0.05, 0.05, 0.05, 0.05]
  Object.assign(d, t.at(100, 0), { s: 100, lane: 0 })
  update([d], 1.0)
  Object.assign(d, t.at(102, 0), { s: 102, lane: 0 })
  update([d], 1.1)
  assert.equal(mesh.geometry.drawRange.count, 0, 'sub-threshold slip should not lay skid marks')

  // Above threshold on rear wheels -> emits contact-patch-aligned skid segments with fade timestamps.
  d.wheelSlipRatio = [0.1, 0.1, SLIP_MARK_THRESHOLD + 0.5, SLIP_MARK_THRESHOLD + 0.5]
  Object.assign(d, t.at(104, 0), { s: 104, lane: 0 })
  update([d], 2.0)
  Object.assign(d, t.at(106, 0), { s: 106, lane: 0 })
  update([d], 2.2)
  assert.equal(mesh.geometry.drawRange.count, 12, 'expected 2 rear wheel quads (12 indices) above threshold')
  assert.equal(mesh.userData.skidUniforms.uTime.value, 2.2)
  const aBirth = mesh.geometry.getAttribute('aBirth')
  assert.ok(Math.abs(aBirth.getX(0) - 2.0) < 1e-5)
  assert.equal(aBirth.getY(0), SKID_LIFETIME)
  assert.ok(Math.abs(aBirth.getX(2) - 2.2) < 1e-5)
})
