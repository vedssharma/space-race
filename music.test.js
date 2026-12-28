import test from 'node:test'
import assert from 'node:assert/strict'
import { midiToHz, PLANET_THEMES, MODE_PROFILES, DRUM_STYLES, LEAD_STYLES, getTrackSong, MusicEngine } from './src/music.js'

function createMusicMock({ initialState = 'running' } = {}) {
  const oscs = []
  const bufSrcs = []
  const paramEvents = []
  const checkFinite = (...vals) => {
    for (const v of vals) {
      if (!Number.isFinite(v)) throw new TypeError(`Non-finite audio param: ${v}`)
    }
  }
  class FakeParam {
    constructor(val = 0) { this.value = val }
    setTargetAtTime(v, t, tc) { checkFinite(v, t, tc); this.value = v; paramEvents.push({ op: 'target', v, t, tc }) }
    setValueAtTime(v, t) { checkFinite(v, t); this.value = v; paramEvents.push({ op: 'set', v, t }) }
    linearRampToValueAtTime(v, t) { checkFinite(v, t); this.value = v; paramEvents.push({ op: 'lin', v, t }) }
    exponentialRampToValueAtTime(v, t) { checkFinite(v, t); if (v <= 0) throw new RangeError('exp ramp <= 0'); this.value = v; paramEvents.push({ op: 'exp', v, t }) }
    cancelScheduledValues(t) { checkFinite(t); paramEvents.push({ op: 'cancel', t }) }
  }
  class FakeNode {
    connect(next) { return next }
  }
  class FakeCtx {
    constructor() {
      this.state = initialState
      this.currentTime = 0
      this.sampleRate = 44100
      this.destination = new FakeNode()
    }
    createGain() { const n = new FakeNode(); n.gain = new FakeParam(1); return n }
    createBiquadFilter() {
      const n = new FakeNode()
      n.type = 'lowpass'
      n.frequency = new FakeParam(1000)
      n.Q = new FakeParam(1)
      return n
    }
    createOscillator() {
      const n = new FakeNode()
      n.type = 'sine'
      n.frequency = new FakeParam(440)
      n.detune = new FakeParam(0)
      n.start = t => { if (t !== undefined) checkFinite(t); oscs.push({ n, t }) }
      n.stop = t => { if (t !== undefined) checkFinite(t) }
      return n
    }
    createBuffer(ch, len, sr) {
      const channels = Array.from({ length: ch }, () => new Float32Array(len))
      return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: i => channels[i] }
    }
    createBufferSource() {
      const n = new FakeNode()
      n.buffer = null
      n.loop = false
      n.start = t => { if (t !== undefined) checkFinite(t); bufSrcs.push({ n, t }) }
      n.stop = t => { if (t !== undefined) checkFinite(t) }
      return n
    }
    createStereoPanner() {
      const n = new FakeNode()
      n.pan = new FakeParam(0)
      return n
    }
    createDelay() {
      const n = new FakeNode()
      n.delayTime = new FakeParam(0.25)
      return n
    }
    createConvolver() {
      const n = new FakeNode()
      n.buffer = null
      return n
    }
  }
  return { ctx: new FakeCtx(), oscs, bufSrcs, paramEvents }
}

test('midiToHz computes standard concert pitch frequencies', () => {
  assert.equal(midiToHz(69), 440)
  assert.equal(midiToHz(57), 220)
  assert.equal(midiToHz(81), 880)
  assert.ok(Math.abs(midiToHz(60) - 261.6256) < 0.001)
})

test('all five planetary themes define complete, valid musical data', () => {
  const expected = ['moon', 'mercury', 'venus', 'earth', 'mars']
  assert.deepEqual(Object.keys(PLANET_THEMES), expected)
  for (const id of expected) {
    const t = PLANET_THEMES[id]
    assert.equal(t.planet, id)
    assert.ok(t.bpm >= 114 && t.bpm <= 144, `${id} BPM out of range`)
    assert.ok(Number.isFinite(t.root) && t.root >= 32 && t.root <= 50)
    assert.equal(t.chordsA.length, 4)
    assert.equal(t.chordsB.length, 4)
    for (const c of [...t.chordsA, ...t.chordsB]) {
      assert.ok(c.length >= 3 && c.length <= 4)
      assert.ok(c.every(m => Number.isFinite(m) && m >= 36 && m <= 76))
    }
    assert.equal(t.bassRhythm.length, 16)
    assert.equal(t.arpOrder.length, 16)
    assert.equal(t.leadMelodyA.length, 16)
    assert.equal(t.leadMelodyB.length, 16)
    assert.ok(t.leadMelodyA.some(Boolean), `${id} leadMelodyA must contain notes`)
    assert.ok(t.leadMelodyB.some(Boolean), `${id} leadMelodyB must contain notes`)
    for (const note of [...t.leadMelodyA, ...t.leadMelodyB]) {
      if (note !== null) {
        assert.ok(Number.isFinite(note.midi) && Number.isFinite(note.dur) && note.dur > 0)
      }
    }
  }
})

test('getTrackSong generates 45 unique, valid songs across all 5 planets and 9 tracks', () => {
  const planets = ['moon', 'mercury', 'venus', 'earth', 'mars']
  const allFingerprints = new Set()
  const drumKeys = Object.keys(DRUM_STYLES)
  assert.equal(drumKeys.length, 9)
  assert.equal(LEAD_STYLES.length, 6)

  for (const planet of planets) {
    const roots = new Set()
    const drums = new Set()
    const melodies = new Set()
    for (let track = 0; track < 9; track++) {
      const s = getTrackSong(planet, track)
      assert.equal(s.id, `${planet}-${track}`)
      assert.equal(s.planet, planet)
      assert.equal(s.track, track)
      assert.ok(s.bpm >= 114 && s.bpm <= 144, `${s.id} bpm ${s.bpm} out of range`)
      assert.ok(s.root >= 34 && s.root <= 47, `${s.id} root ${s.root} out of range`)
      assert.equal(s.chordsA.length, 4)
      assert.equal(s.chordsB.length, 4)
      for (const chord of [...s.chordsA, ...s.chordsB]) {
        assert.equal(chord.length, 4)
        assert.ok(chord.every(m => Number.isFinite(m) && m >= 36 && m <= 76))
      }
      assert.equal(s.bassRhythm.length, 16)
      assert.equal(s.arpOrder.length, 16)
      assert.equal(s.leadMelodyA.length, 16)
      assert.equal(s.leadMelodyB.length, 16)
      assert.ok(s.leadMelodyA.some(Boolean))
      assert.ok(s.leadMelodyB.some(Boolean))
      assert.ok(Object.prototype.hasOwnProperty.call(DRUM_STYLES, s.drumStyle))
      assert.ok(LEAD_STYLES.includes(s.leadStyle))

      const melSig = JSON.stringify([s.leadMelodyA, s.leadMelodyB])
      const fp = JSON.stringify([s.bpm, s.root, s.scale, s.chordsA, s.drumStyle, s.leadStyle, s.bassRhythm, s.arpOrder, melSig])
      assert.ok(!allFingerprints.has(fp), `duplicate song fingerprint at ${s.id}`)
      allFingerprints.add(fp)
      roots.add(s.root)
      drums.add(s.drumStyle)
      melodies.add(melSig)
    }
    assert.equal(roots.size, 9, `${planet} tracks should have 9 distinct roots`)
    assert.equal(drums.size, 9, `${planet} tracks should use all 9 drum styles`)
    assert.equal(melodies.size, 9, `${planet} tracks should have 9 distinct melodies`)
  }
  assert.equal(allFingerprints.size, 45)
})

test('MusicEngine schedules valid nodes across every drum groove and lead synth voice', () => {
  const mock = createMusicMock()
  const engine = new MusicEngine()
  engine.attach(mock.ctx, mock.ctx.destination)
  for (let track = 0; track < 9; track++) {
    engine.setState({ mode: 'race', planet: 'moon', track, speed: 0.7 })
    const before = mock.oscs.length + mock.bufSrcs.length
    // Schedule bars 4 and 15 to exercise lead voices, open hats, and bar-15 fills.
    for (let step = 64; step < 80; step++) engine._scheduleStep(step, step * 0.12, 0.12)
    for (let step = 240; step < 256; step++) engine._scheduleStep(step, step * 0.12, 0.12)
    assert.ok(mock.oscs.length + mock.bufSrcs.length > before, `track ${track} should schedule notes`)
  }
  engine.stop()
})

test('MusicEngine resets stepIndex when changing track/planet, not on same-song telemetry updates', () => {
  const mock = createMusicMock()
  const engine = new MusicEngine()
  engine.attach(mock.ctx, mock.ctx.destination)
  engine.setState({ mode: 'race', planet: 'moon', track: 0 })
  engine.stepIndex = 42
  engine.setState({ speed: 0.8, boosting: true })
  assert.equal(engine.stepIndex, 42, 'same-song telemetry must not reset stepIndex')

  engine.setState({ track: 1 })
  assert.equal(engine.stepIndex, 0, 'switching track must reset stepIndex to 0')
  assert.equal(engine.status().track, 1)
  assert.equal(engine.status().songId, 'moon-1')
  assert.equal(engine.status().bpm, getTrackSong('moon', 1).bpm)

  engine.stepIndex = 19
  engine.setState({ track: 4 })
  assert.equal(engine.stepIndex, 0, 'switching track again must reset stepIndex to 0')
  assert.equal(engine.status().songId, 'moon-4')
  assert.equal(engine.status().bpm, getTrackSong('moon', 4).bpm)
  engine.stop()
})

test('MusicEngine schedules valid nodes across all 6 modes and full 16-bar form', () => {
  const mock = createMusicMock()
  const engine = new MusicEngine()
  engine.attach(mock.ctx, mock.ctx.destination)

  const modes = Object.keys(MODE_PROFILES)
  assert.deepEqual(modes, ['menu', 'garage', 'countdown', 'race', 'paused', 'results'])

  for (const mode of modes) {
    engine.setState({ mode, planet: 'moon', speed: 0.6, boosting: false, air: false, victory: mode === 'results' })
    const before = mock.oscs.length + mock.bufSrcs.length
    for (let step = 0; step < 256; step++) {
      engine._scheduleStep(step, step * 0.12, 0.12)
    }
    assert.ok(mock.oscs.length + mock.bufSrcs.length > before, `mode ${mode} should schedule audio nodes`)
  }
  engine.stop()
})

test('MusicEngine handles telemetry, NaN inputs, countdown->race drop, disable, hidden, and stop cleanly', () => {
  const mock = createMusicMock()
  const engine = new MusicEngine()
  engine.attach(mock.ctx, mock.ctx.destination)
  engine.setEnabled(true)
  assert.equal(engine.playing, true)
  assert.ok(engine.timer !== null)

  // Countdown advances steps, then race transition snaps cleanly onto step 0 (Bar 1 Beat 1)
  engine.setState({ mode: 'countdown', planet: 'mars' })
  assert.equal(engine.status().bpm, PLANET_THEMES.mars.bpm)
  engine.stepIndex = 23
  engine.setState({ mode: 'race' })
  assert.equal(engine.stepIndex, 0, 'countdown -> race must snap to Bar 1 Beat 1')

  // Extreme & invalid telemetry must never throw
  assert.doesNotThrow(() => {
    engine.setState({ speed: NaN, boosting: true, air: true, trial: true, planet: 'venus' })
    engine._tick()
    mock.ctx.currentTime += 0.15
    engine._tick()
    engine.setState({ mode: 'unknown-mode', planet: 'pluto', speed: 99 })
    assert.equal(engine.state.mode, 'race')
    assert.equal(engine.state.planet, 'venus')
    assert.equal(engine.state.speed, 1)
  })

  // Hidden pauses timer and clears it
  engine.setState({ hidden: true })
  assert.equal(engine.playing, false)
  assert.equal(engine.timer, null)
  engine.setState({ hidden: false })
  assert.equal(engine.playing, true)
  assert.ok(engine.timer !== null)

  // Disabling silences masterGain and clears timer
  engine.setEnabled(false)
  assert.equal(engine.playing, false)
  assert.equal(engine.timer, null)
  assert.equal(engine.masterGain.gain.value, 0)

  // Idempotent stop
  engine.stop()
  assert.equal(engine.timer, null)
})

test('MusicEngine.setVolume scales masterGain across normal, boosted, muted, and NaN inputs', () => {
  const mock = createMusicMock()
  const engine = new MusicEngine()
  engine.attach(mock.ctx, mock.ctx.destination)
  assert.equal(engine.volume, 1)
  assert.equal(engine.status().volume, 1)

  engine.setState({ mode: 'race', planet: 'moon', boosting: true, air: true })
  const fullGain = engine.masterGain.gain.value
  const expectedFull = MODE_PROFILES.race.gain + 0.03 + 0.02
  assert.ok(Math.abs(fullGain - expectedFull) < 1e-6, `expected full gain ${expectedFull}, got ${fullGain}`)

  engine.setVolume(0.5)
  assert.equal(engine.volume, 0.5)
  assert.equal(engine.status().volume, 0.5)
  assert.ok(Math.abs(engine.masterGain.gain.value - fullGain * 0.5) < 1e-6, 'setVolume(0.5) should halve masterGain')

  engine.setVolume(0)
  assert.equal(engine.volume, 0)
  assert.equal(engine.status().volume, 0)
  assert.equal(engine.masterGain.gain.value, 0, 'setVolume(0) should set masterGain to 0')

  engine.setVolume(NaN)
  assert.equal(engine.volume, 0, 'setVolume(NaN) should clamp safely to 0')
  assert.equal(engine.status().volume, 0)
  assert.equal(engine.masterGain.gain.value, 0)

  engine.stop()
})
