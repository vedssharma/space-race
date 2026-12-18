import test from 'node:test'
import assert from 'node:assert/strict'
import { circuits, getCircuits, newRace, tick, step, rampRise } from './src/race.js'
import { landingLane, recordKey } from './src/guidance.js'
import { earthLocations } from './src/earthThemes.js'
import {
  planets,
  getPlanet,
  planetTrackName,
  normalizeWorldUnlocks,
  top2TracksForPlanet,
  isTrackUnlocked,
  recordTop2Finish
} from './src/planets.js'

const expectedGravities = {
  moon: 1.62,
  mercury: 3.70,
  venus: 8.87,
  earth: 9.81,
  mars: 3.72
}

test('all 5 destinations have exact real-life gravities, unique names, and 9 track names each', () => {
  assert.deepEqual(planets.map(p => p.id), ['moon', 'mercury', 'venus', 'earth', 'mars'])
  for (const p of planets) {
    assert.equal(p.gravity, expectedGravities[p.id], `${p.id} gravity mismatch`)
    assert.equal(p.tracks.length, 9, `${p.id} should name all 9 tracks`)
    assert.equal(new Set(p.tracks).size, 9, `${p.id} track names must be unique`)
  }
  assert.equal(planetTrackName('moon', 0), 'Tranquility Run')
  assert.equal(planetTrackName('moon', 8), 'Aitken Singularity')
  assert.deepEqual(getPlanet('earth').tracks, [
    'San Francisco Bay',
    'Grand Canyon',
    'Tokyo Expressway',
    'Giza Plateau',
    'Swiss Alps',
    'Paris Champs',
    'New York Skyline',
    'Yosemite Valley',
    'Mount Fuji Pass'
  ])
  assert.equal(earthLocations.length, 9)
  assert.equal(new Set(earthLocations.map(l => l.bg)).size, 9)
  assert.equal(new Set(earthLocations.map(l => l.terrainMode + '-' + l.propType)).size >= 6, true)
})

test('ramps have varied widths, lengths, heights and produce markedly different airtimes & peak altitudes', () => {
  const allRamps = planets.flatMap(p => getCircuits(p.id).flatMap(t => t.ramps))
  const widths = allRamps.map(r => r.w)
  const lens = allRamps.map(r => r.len)
  const moonRises = getCircuits('moon').flatMap(t => t.ramps.map(r => rampRise(r, 1.62)))
  const earthRises = getCircuits('earth').flatMap(t => t.ramps.map(r => rampRise(r, 9.81)))

  assert.ok(Math.min(...widths) <= 5.0 && Math.max(...widths) >= 9.0, 'Ramp widths should vary from compact to wide')
  assert.ok(Math.min(...lens) <= 11 && Math.max(...lens) >= 30, 'Ramp lengths should vary strongly')
  assert.ok(Math.min(...moonRises) <= 0.25 && Math.max(...moonRises) >= 1.50, 'Moon ramp heights should span kickers to mega-ramps')
  assert.ok(Math.min(...earthRises) <= 0.70 && Math.max(...earthRises) >= 3.5, 'Earth ramp heights should scale meaningfully')

  function findExtremes(planetId) {
    const list = getCircuits(planetId)
    let small = null, mega = null
    for (const t of list) {
      for (const rmp of t.ramps) {
        if (!small || rmp.rise < small.rmp.rise) small = { t, rmp }
        if (!mega || rmp.rise > mega.rmp.rise) mega = { t, rmp }
      }
    }
    return { small, mega }
  }

  function launchStats(t, rmp, planetId) {
    const r = newRace(t, 1, true, 'race', planetId)
    r.time = 1; r.drivers.length = 1
    const p = r.drivers[0]
    Object.assign(p, t.at(rmp.s, rmp.lane), { s: rmp.s, lane: rmp.lane, v: 42, deck: t.height(rmp.s), grade: t.grade(rmp.s) })
    let launched = false, maxY = 0, airT = 0
    for (let i = 0; i < 8 / step; i++) {
      tick(r, { gas: 0, reverse: 0, steer: 0, brake: false })
      maxY = Math.max(maxY, p.y)
      if (p.air) { launched = true; airT = p.air }
      if (launched && !p.air) break
    }
    return { maxY, airT }
  }

  const moonEx = findExtremes('moon')
  const moonSmall = launchStats(moonEx.small.t, moonEx.small.rmp, 'moon')
  const moonMega = launchStats(moonEx.mega.t, moonEx.mega.rmp, 'moon')
  assert.ok(moonMega.maxY > moonSmall.maxY * 2.5, 'Mega-ramp peak altitude on Moon should far exceed kicker')
  assert.ok(moonMega.airT > moonSmall.airT * 2.0, 'Mega-ramp airtime on Moon should be >2x kicker airtime')

  const earthEx = findExtremes('earth')
  const earthSmall = launchStats(earthEx.small.t, earthEx.small.rmp, 'earth')
  const earthMega = launchStats(earthEx.mega.t, earthEx.mega.rmp, 'earth')
  assert.ok(earthMega.maxY > earthSmall.maxY * 2.5, 'Mega-ramp peak altitude on Earth should far exceed kicker')
  assert.ok(earthMega.airT > earthSmall.airT * 1.8, 'Mega-ramp airtime on Earth should be >1.8x kicker airtime')
})

test('all 45 circuits across 5 planets have unique shapes, varied opening ramps, valid bounds and no self-overlap', () => {
  const shapeKey = t => t.pts.slice(0, 6).map(p => `${Math.round(p.x / 5)},${Math.round(p.z / 5)}`).join('|') + ':' + t.length
  const perIndex = Array.from({ length: 9 }, () => new Set())
  for (const planet of planets) {
    const list = getCircuits(planet.id)
    assert.equal(list.length, 9)
    const keys = new Set()
    let nonOpening46 = 0
    for (let i = 0; i < list.length; i++) {
      const t = list[i]
      if (i) assert.ok(t.length > list[i - 1].length, `${planet.id} ${i} length should increase`)
      keys.add(shapeKey(t))
      perIndex[i].add(shapeKey(t))
      if (t.ramps.length > 0 && t.ramps[0].s >= 140) nonOpening46++
      for (let s = 0; s < t.length; s += 8) {
        const p = t.pts[s]
        assert.ok(p.x >= -480 && p.x <= 890 && p.z >= -810 && p.z <= 560, `${planet.id} ${i} out of bounds at ${s}`)
        for (let o = s + 96; o < t.length; o += 8) {
          if (Math.min(o - s, t.length - (o - s)) <= 90) continue
          const q = t.pts[o]
          assert.ok(Math.hypot(p.x - q.x, p.z - q.z) >= 2 * t.width + 6, `${planet.id} ${i} self-overlap`)
        }
      }
    }
    assert.equal(keys.size, 9, `${planet.id} should have 9 distinct circuit layouts`)
    assert.ok(nonOpening46 >= 8, `${planet.id} should vary opening ramp placement instead of always starting at s=46`)
  }
  for (let i = 0; i < 9; i++) {
    assert.equal(perIndex[i].size, 5, `Track slot ${i} should differ across all 5 planets`)
  }
})

test('airborne jump trajectories follow each planet exact real-life gravity', () => {
  const track = circuits[0]
  for (const planet of planets) {
    const r = newRace(track, 0, true, 'race', planet.id)
    assert.equal(r.gravity, expectedGravities[planet.id])
    const p = r.drivers[0]
    r.time = 1
    Object.assign(p, track.at(120, 0), {
      s: 120,
      lane: 0,
      v: 40,
      vy: 6,
      y: 0.4,
      air: 0.01,
      deck: track.height(120),
      grade: track.grade(120)
    })
    const { y: y0, vy: vy0 } = p
    const flightTicks = 60 // 0.5 seconds in flight
    for (let i = 1; i <= flightTicks; i++) {
      tick(r, { gas: 0, reverse: 0, steer: 0, brake: false })
      const t = i * step
      const expectedY = y0 + vy0 * t - 0.5 * planet.gravity * t * t
      assert.ok(Math.abs(p.y - expectedY) < 1e-6, `${planet.id} airborne y diverged at t=${t}`)
      assert.ok(Math.abs(p.vy - (vy0 - planet.gravity * t)) < 1e-6, `${planet.id} airborne vy diverged`)
    }
    const preview = landingLane(track, track.ramps[0], { ...p, y: 0, air: 0, vy: 0, side: 0, v: 42 }, planet.gravity)
    assert.ok(Number.isFinite(preview))
  }
})

test('cars finish races cleanly and recordKey isolates every planet', () => {
  const throttle = { gas: 1, brake: false, steer: 0, reverse: 0 }
  const keys = new Set()
  for (const planet of planets) {
    const r = newRace(circuits[0], 0, true, 'race', planet.id)
    for (let n = 0; n < 180 / step && !r.drivers.every(d => d.finish); n++) {
      tick(r, throttle)
    }
    for (const d of r.drivers) {
      assert.ok(d.finish > 0 && d.finish < 180, `${planet.id} driver failed to finish cleanly`)
      assert.ok(Number.isFinite(d.x + d.y + d.z))
    }
    keys.add(recordKey(circuits[0], true, 'race', planet.id))
  }
  assert.equal(keys.size, 5)
})

test('last 3 circuits stay locked until player places 2nd or higher on each of the first 6 circuits per planet', () => {
  const state = normalizeWorldUnlocks({ top2ByPlanet: {} })
  for (const p of planets) {
    for (let i = 0; i < 6; i++) assert.equal(isTrackUnlocked(state, i, p.id), true)
    for (let i = 6; i < 9; i++) assert.equal(isTrackUnlocked(state, i, p.id), false)
  }

  // 3rd place and Time Trials do NOT count toward unlocking tracks 6..8
  assert.equal(recordTop2Finish(state, 'moon', 0, 3, 'race').recorded, false)
  assert.equal(recordTop2Finish(state, 'moon', 0, 1, 'trial').recorded, false)
  assert.equal(top2TracksForPlanet(state, 'moon').length, 0)

  // Place 1st or 2nd on tracks 0..4 (still missing track 5)
  for (const [idx, place] of [[0, 2], [1, 1], [2, 2], [3, 2], [4, 1]]) {
    const res = recordTop2Finish(state, 'moon', idx, place, 'race')
    assert.equal(res.recorded, true)
    assert.equal(res.unlockedEliteNow, false)
  }
  assert.equal(top2TracksForPlanet(state, 'moon').length, 5)
  assert.equal(isTrackUnlocked(state, 6, 'moon'), false)

  // Placing 2nd on track 5 unlocks tracks 6, 7, 8 on Moon (and keeps Mars locked)
  const unlock = recordTop2Finish(state, 'moon', 5, 2, 'race')
  assert.equal(unlock.recorded, true)
  assert.equal(unlock.unlockedEliteNow, true)
  assert.equal(unlock.count, 6)
  for (let i = 6; i < 9; i++) {
    assert.equal(isTrackUnlocked(state, i, 'moon'), true)
    assert.equal(isTrackUnlocked(state, i, 'mars'), false)
  }
  assert.equal(getPlanet('unknown').id, 'moon')
})
