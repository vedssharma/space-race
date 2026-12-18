import test from 'node:test'
import assert from 'node:assert/strict'
import { circuits, newRace, tick, step } from './src/race.js'
import { recordKey } from './src/guidance.js'

function driveSoloLap(track, delayTicks = 0, model = 0) {
  const race = newRace(track, model, true, 'trial')
  const player = race.drivers[0]
  assert.equal(race.mode, 'trial')
  assert.equal(race.drivers.length, 1)
  assert.equal(race.place, 1)
  assert.equal(player.s, 0)
  assert.equal(player.lane, 0)

  const maxTime = Math.max(180, Math.ceil(track.length / 18))
  for (let i = 0; i < maxTime / step && !player.finish; i++) {
    tick(race, {
      gas: race.time >= delayTicks * step ? 1 : 0,
      reverse: 0,
      steer: 0,
      brake: false,
      drift: false,
      boost: false
    })
  }
  return race
}

test('Time Trials mode spawns only the player car with no rivals', () => {
  for (const track of circuits) {
    const trial = newRace(track, 1, true, 'trial')
    assert.equal(trial.drivers.length, 1)
    assert.equal(trial.mode, 'trial')
    assert.equal(trial.place, 1)
    assert.equal(trial.drivers[0].model.number, '21')
    assert.equal(trial.drivers[0].s, 0)
    assert.equal(trial.drivers[0].lane, 0)

    const standard = newRace(track, 1, true, 'race')
    assert.equal(standard.drivers.length, 6)
    assert.equal(standard.place, 6)
    assert.equal(standard.mode, 'race')
  }
})

test('recordKey separates Time Trials records from Race records across tracks and handling', () => {
  for (const track of circuits) {
    const keys = [
      recordKey(track, true, 'race'),
      recordKey(track, false, 'race'),
      recordKey(track, true, 'trial'),
      recordKey(track, false, 'trial')
    ]
    assert.equal(new Set(keys).size, 4)
    assert.equal(recordKey(track, true), recordKey(track, true, 'race'))
    assert.ok(recordKey(track, true, 'trial').startsWith('tt-'))
  }
})

test('solo player finishes every circuit in Time Trials mode and improves repeat records separately', () => {
  const records = {}
  for (const track of circuits) {
    const run1 = driveSoloLap(track, 0)
    assert.ok(run1.drivers[0].finish > 0, `${track.name} should finish in Time Trials`)
    assert.equal(run1.drivers.length, 1)
    assert.equal(run1.place, 1)
    records[recordKey(track, true, 'trial')] = run1.drivers[0].finish
  }

  const baseTrack = circuits[0]
  const ttKey = recordKey(baseTrack, true, 'trial')
  const raceKey = recordKey(baseTrack, true, 'race')
  const slowerRun = driveSoloLap(baseTrack, 360)
  assert.ok(slowerRun.drivers[0].finish > records[ttKey], 'delayed baseline should be slower than immediate launch')
  records[ttKey] = slowerRun.drivers[0].finish
  const fasterRun = driveSoloLap(baseTrack, 0)
  assert.ok(fasterRun.drivers[0].finish < records[ttKey])
  records[ttKey] = Math.min(records[ttKey], fasterRun.drivers[0].finish)
  assert.equal(records[raceKey], undefined)
})
