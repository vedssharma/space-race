import test from 'node:test'
import assert from 'node:assert/strict'
import { getCircuits } from './src/race.js'
import { planets } from './src/planets.js'
import { isInRampNoPadZone, placeBoostPads, rampPadClearance } from './src/boostPads.js'

test('rampPadClearance is always >= 80, grows with taller ramps, and grows under lower gravity', () => {
  const shortRamp = { s: 200, lane: 0, rise: 0.22, w: 5.0, len: 11 }
  const tallRamp = { s: 200, lane: 0, rise: 1.85, w: 20.0, len: 30 }

  for (const planet of planets) {
    assert.ok(rampPadClearance(shortRamp, planet.gravity) >= 80)
    assert.ok(rampPadClearance(tallRamp, planet.gravity) >= 80)
    assert.ok(
      rampPadClearance(tallRamp, planet.gravity) > rampPadClearance(shortRamp, planet.gravity),
      `expected tall ramp clearance > short ramp clearance on ${planet.id}`
    )
  }

  // Lower gravity (Moon 1.62) launches further than Earth (9.81) on a tall ramp
  const moonClearance = rampPadClearance(tallRamp, 1.62)
  const earthClearance = rampPadClearance(tallRamp, 9.81)
  assert.ok(moonClearance > earthClearance, `expected Moon (${moonClearance}) > Earth (${earthClearance})`)

  // Custom rampRiseFn override is respected
  const flatClearance = rampPadClearance(tallRamp, 1.62, () => 0)
  assert.equal(flatClearance, 80)
  const customBig = rampPadClearance(tallRamp, 1.62, () => 4.0)
  assert.ok(customBig > 80)
})

test('isInRampNoPadZone rejects approach, deck, and airborne runout while allowing grounded positions', () => {
  const ramp = { s: 300, lane: 0, rise: 1.5, w: 16, len: 24 }
  const g = 1.62
  const clearance = rampPadClearance(ramp, g)

  assert.equal(isInRampNoPadZone(ramp.s - 20, [ramp], g), false)
  assert.equal(isInRampNoPadZone(ramp.s - 10, [ramp], g), true)
  assert.equal(isInRampNoPadZone(ramp.s + ramp.len / 2, [ramp], g), true)
  assert.equal(isInRampNoPadZone(ramp.s + ramp.len + 30, [ramp], g), true)
  assert.equal(isInRampNoPadZone(ramp.s + ramp.len + clearance - 1, [ramp], g), true)
  assert.equal(isInRampNoPadZone(ramp.s + ramp.len + clearance, [ramp], g), false)
  assert.equal(isInRampNoPadZone(ramp.s + ramp.len + clearance + 10, [ramp], g), false)
})

test('placeBoostPads covers all 45 circuits across all 5 planets with zero ramp-zone overlaps', () => {
  for (let pIdx = 0; pIdx < planets.length; pIdx++) {
    const planet = planets[pIdx]
    const circuits = getCircuits(planet.id)
    assert.equal(circuits.length, 9)

    for (const t of circuits) {
      const pads = placeBoostPads({
        length: t.length,
        width: t.width,
        id: t.id,
        pIdx,
        gravity: planet.gravity,
        ramps: t.ramps,
        hazards: t.hazards
      })

      assert.ok(pads.length >= 8, `${planet.id} ${t.name} has only ${pads.length} pads`)
      if (t.id >= 2) {
        assert.ok(pads.length >= 20, `${planet.id} ${t.name} should have >= 20 pads, got ${pads.length}`)
      }

      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i]
        assert.equal(pad.id, i, `${planet.id} ${t.name} non-sequential pad id`)
        assert.equal(pad.r, 2.3)
        if (i > 0) {
          assert.ok(pad.s > pads[i - 1].s, `${planet.id} ${t.name} pads not strictly sorted`)
          assert.ok(pad.s - pads[i - 1].s >= 48, `${planet.id} ${t.name} pads too close: ${pad.s - pads[i - 1].s}`)
        }
        assert.ok(pad.s >= 110 && pad.s <= t.length - 80, `${planet.id} ${t.name} pad ${pad.id} out of s bounds: ${pad.s}`)
        assert.ok(Math.abs(pad.lane) + pad.r <= t.width, `${planet.id} ${t.name} pad ${pad.id} exceeds track width`)
        assert.equal(
          isInRampNoPadZone(pad.s, t.ramps, planet.gravity),
          false,
          `${planet.id} ${t.name} pad ${pad.id} at s=${pad.s} lies inside ramp no-pad zone`
        )

        for (const h of t.hazards) {
          if (h.type === 'slider' || Math.abs(h.s - pad.s) >= 18) continue
          assert.ok(
            Math.abs(pad.lane - h.lane) >= h.r + 1.5,
            `${planet.id} ${t.name} pad ${pad.id} (s=${pad.s}, lane=${pad.lane}) too close to ${h.type} (s=${h.s}, lane=${h.lane}, r=${h.r})`
          )
        }
      }
    }
  }
})

test('placeBoostPads handles edge-case ramps extending past length - 80 or overlapping near start', () => {
  const edgeRamps = [
    { s: 90, lane: 0, rise: 1.4, w: 14, len: 24 },
    { s: 1380, lane: 0, rise: 1.6, w: 14, len: 28 }
  ]
  const pads = placeBoostPads({
    length: 1500,
    width: 12,
    id: 0,
    pIdx: 0,
    gravity: 1.62,
    ramps: edgeRamps,
    hazards: []
  })

  assert.equal(pads.length, 9) // Math.round((1500 - 200) / 145) === 9
  for (const pad of pads) {
    assert.ok(pad.s >= 110 && pad.s <= 1420)
    assert.equal(isInRampNoPadZone(pad.s, edgeRamps, 1.62), false)
    assert.ok(Math.abs(pad.lane) + pad.r <= 12)
  }

  // Slider nudge right before a ramp must NOT push pad into the ramp no-pad zone
  const sliderRamp = [{ s: 400, lane: 0, rise: 1.0, w: 14, len: 20 }]
  const sliderHazards = [{ s: 375, type: 'slider', lane: 0, r: 2.3 }]
  const sliderPads = placeBoostPads({
    length: 1500,
    width: 12,
    id: 0,
    pIdx: 0,
    gravity: 1.62,
    ramps: sliderRamp,
    hazards: sliderHazards
  })
  for (const pad of sliderPads) {
    assert.equal(isInRampNoPadZone(pad.s, sliderRamp, 1.62), false)
    assert.ok(pad.s >= 110 && pad.s <= 1420)
  }

  // Tight grounded space relaxes smoothly below 48m when needed to hit targetCount
  const tightRamps = [
    { s: 120, lane: 0, rise: 1.2, w: 14, len: 22 },
    { s: 400, lane: 0, rise: 1.2, w: 14, len: 22 },
    { s: 680, lane: 0, rise: 1.2, w: 14, len: 22 }
  ]
  const tightPads = placeBoostPads({
    length: 1000,
    width: 12,
    id: 0,
    pIdx: 0,
    gravity: 1.62,
    ramps: tightRamps,
    hazards: []
  })
  assert.equal(tightPads.length, 8)
  for (const pad of tightPads) {
    assert.ok(pad.s >= 110 && pad.s <= 920)
    assert.equal(isInRampNoPadZone(pad.s, tightRamps, 1.62), false)
  }
  const minGap = Math.min(...tightPads.slice(1).map((p, i) => p.s - tightPads[i].s))
  assert.ok(minGap < 48, `expected tight synthetic track to relax spacing below 48m, got ${minGap}`)
  assert.ok(minGap >= 1)

  // Completely covered track returns []
  const blocked = placeBoostPads({
    length: 400,
    width: 12,
    id: 0,
    pIdx: 0,
    gravity: 1.62,
    ramps: [{ s: 100, lane: 0, rise: 1.8, w: 14, len: 30 }],
    hazards: []
  })
  assert.deepEqual(blocked, [])
})
