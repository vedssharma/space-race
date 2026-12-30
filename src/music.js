export const midiToHz = midi => 440 * 2 ** ((midi - 69) / 12)

// Deterministic PRNG so procedural reverb IR and noise buffers are reproducible.
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PLANET_IDS = ['moon', 'mercury', 'venus', 'earth', 'mars']
const PLANET_NAMES = { moon: 'Moon', mercury: 'Mercury', venus: 'Venus', earth: 'Earth', mars: 'Mars' }

const SCALES = {
  naturalMinor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydianMinor: [0, 2, 3, 6, 7, 9, 10]
}

// 9 distinct 16-step electronic/motorsport drum grooves.
export const DRUM_STYLES = {
  fourOnFloor: {
    kicks: [0, 4, 8, 12],
    snares: [4, 12],
    closedHats: [1, 3, 5, 7, 9, 11, 13, 15],
    openHats: [2, 6, 10, 14]
  },
  breakbeat: {
    kicks: [0, 6, 10],
    snares: [4, 12, 15],
    closedHats: [0, 2, 3, 6, 8, 9, 11, 14],
    openHats: [2, 10]
  },
  synthDisco: {
    kicks: [0, 4, 8, 12],
    snares: [4, 12],
    closedHats: [0, 1, 4, 5, 8, 9, 12, 13],
    openHats: [2, 6, 10, 14]
  },
  cyberPulse: {
    kicks: [0, 3, 8, 11, 14],
    snares: [4, 12],
    closedHats: [1, 2, 5, 7, 9, 10, 13, 15],
    openHats: [6, 14]
  },
  halfTime: {
    kicks: [0, 7, 10],
    snares: [8],
    closedHats: [0, 2, 4, 6, 8, 10, 12, 14],
    openHats: [6, 14]
  },
  tranceDrive: {
    kicks: [0, 4, 8, 12],
    snares: [4, 12, 14],
    closedHats: [1, 3, 5, 7, 9, 11, 13, 15],
    openHats: [2, 6, 10, 14]
  },
  industrial: {
    kicks: [0, 2, 4, 8, 10, 12],
    snares: [4, 12, 15],
    closedHats: [1, 5, 9, 13],
    openHats: [3, 7, 11, 15]
  },
  dnbRush: {
    kicks: [0, 10],
    snares: [4, 12],
    closedHats: [0, 1, 2, 3, 5, 6, 7, 8, 9, 11, 13, 14, 15],
    openHats: [2, 10]
  },
  mythicHyper: {
    kicks: [0, 4, 7, 8, 12, 14],
    snares: [4, 12, 15],
    closedHats: [0, 1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 15],
    openHats: [2, 6, 10, 14]
  }
}

const DRUM_ORDER = Object.keys(DRUM_STYLES)

// 6 distinct synthesized lead voice types.
export const LEAD_STYLES = ['supersaw', 'fmBell', 'acidLead', 'retroSquare', 'brassLead', 'cyberPluck']

// 9 distinct 16-step bass rhythm patterns: 0=rest, 1=root, 2=octave, 3=fifth.
const BASS_RHYTHMS = [
  [1, 0, 2, 1, 1, 0, 2, 3, 1, 0, 2, 1, 1, 2, 1, 3],
  [1, 2, 1, 2, 1, 0, 2, 1, 1, 2, 3, 1, 2, 1, 2, 3],
  [1, 0, 1, 2, 1, 0, 3, 1, 1, 0, 1, 2, 0, 1, 2, 3],
  [1, 0, 2, 1, 0, 2, 1, 3, 1, 0, 2, 1, 1, 0, 2, 3],
  [1, 1, 2, 1, 1, 0, 2, 3, 1, 1, 2, 1, 2, 0, 1, 3],
  [1, 0, 0, 1, 2, 0, 1, 0, 1, 0, 3, 0, 2, 1, 0, 3],
  [1, 2, 0, 1, 2, 0, 3, 1, 1, 2, 0, 1, 3, 2, 1, 0],
  [1, 0, 3, 1, 0, 2, 1, 0, 1, 2, 0, 3, 1, 0, 2, 1],
  [1, 1, 0, 2, 1, 3, 2, 1, 1, 1, 0, 2, 3, 2, 1, 3]
]

// 9 distinct 16-step arpeggio chord-tone orders (-1 = rest).
const ARP_ORDERS = [
  [0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, -1, 3, 1],
  [0, 3, 1, 2, 3, 0, 2, 1, 3, 2, 0, 3, 1, 2, 3, -1],
  [0, 2, 1, 3, 2, -1, 1, 0, 3, 2, 1, 2, 0, 3, -1, 2],
  [0, 1, 2, 3, 1, 2, 3, 2, 0, 2, 3, 1, 2, 3, 1, 0],
  [0, 2, 3, 1, 2, 0, 3, 2, 1, 3, 2, 0, 3, -1, 2, 1],
  [3, 2, 1, 0, 2, 1, 3, 2, 3, 1, 0, 2, 3, -1, 1, 0],
  [0, -1, 2, 3, 1, -1, 3, 2, 0, 2, -1, 3, 1, 2, 0, 3],
  [0, 1, 0, 2, 0, 3, 0, 2, 1, 2, 1, 3, 2, 3, 1, 0],
  [0, 3, 2, 1, 3, 1, 2, 0, 2, 3, 0, 1, 3, 2, 1, 3]
]

// 9 distinct harmonic progression recipes (scale degrees 0..6, paired A and B).
const PROGRESSIONS = [
  { a: [0, 5, 2, 6], b: [0, 6, 5, 4] }, // i–VI–III–VII / i–VII–VI–v
  { a: [0, 6, 5, 4], b: [0, 3, 5, 6] }, // i–VII–VI–v   / i–iv–VI–VII
  { a: [0, 3, 5, 4], b: [5, 6, 0, 2] }, // i–iv–VI–v    / VI–VII–i–III
  { a: [0, 2, 6, 3], b: [0, 5, 3, 4] }, // i–III–VII–iv / i–VI–iv–v
  { a: [5, 6, 0, 0], b: [3, 5, 6, 0] }, // VI–VII–i–i   / iv–VI–VII–i
  { a: [0, 5, 3, 6], b: [2, 6, 0, 5] }, // i–VI–iv–VII  / III–VII–i–VI
  { a: [0, 1, 2, 1], b: [0, 6, 5, 1] }, // i–II–III–II  / i–VII–VI–II
  { a: [3, 5, 0, 6], b: [0, 2, 3, 5] }, // iv–VI–i–VII  / i–III–iv–VI
  { a: [0, 4, 5, 6], b: [5, 4, 3, 0] }  // i–v–VI–VII   / VI–v–iv–i
]

// Hand-composed scale-degree melody templates: [step, degreeOffset, durSteps].
// Degree offsets are relative to scale degrees (can exceed 7 for octave lifts).
const MELODY_TEMPLATES = [
  [[0, 7, 3], [3, 6, 2], [5, 4, 2], [7, 6, 2], [9, 7, 2], [11, 9, 3], [14, 8, 2]],
  [[0, 7, 2], [2, 8, 2], [4, 7, 2], [6, 6, 2], [8, 7, 2], [10, 9, 3], [13, 8, 2], [15, 7, 1]],
  [[0, 7, 3], [3, 9, 2], [5, 8, 2], [7, 7, 2], [9, 6, 2], [11, 5, 3], [14, 4, 2]],
  [[0, 9, 2], [2, 7, 2], [4, 8, 2], [6, 6, 2], [8, 5, 2], [10, 6, 2], [12, 7, 3], [15, 4, 1]],
  [[0, 4, 2], [2, 6, 2], [4, 7, 3], [7, 6, 2], [9, 4, 2], [11, 2, 3], [14, 3, 2]],
  [[0, 7, 1], [1, 7, 1], [3, 9, 2], [6, 11, 2], [8, 9, 2], [11, 7, 2], [13, 6, 2], [15, 7, 1]],
  [[0, 11, 3], [4, 9, 2], [6, 7, 2], [8, 9, 2], [10, 11, 2], [12, 10, 2], [14, 9, 2]],
  [[0, 4, 3], [3, 4, 1], [4, 7, 2], [7, 9, 2], [10, 7, 2], [12, 6, 2], [14, 4, 2]],
  [[0, 9, 2], [2, 11, 2], [4, 9, 2], [6, 7, 2], [8, 6, 3], [11, 7, 2], [13, 6, 2], [15, 4, 1]],
  [[0, 7, 2], [3, 4, 2], [6, 7, 2], [8, 11, 3], [11, 9, 2], [13, 8, 2], [15, 7, 1]],
  [[0, 6, 2], [2, 7, 2], [4, 9, 3], [8, 7, 2], [10, 6, 2], [12, 4, 2], [14, 6, 2]],
  [[0, 11, 2], [2, 9, 1], [4, 7, 2], [6, 9, 2], [8, 11, 2], [10, 13, 2], [12, 11, 3], [15, 9, 1]],
  [[0, 4, 2], [1, 7, 2], [4, 9, 2], [7, 7, 2], [9, 6, 2], [11, 4, 2], [13, 7, 3]],
  [[0, 7, 3], [4, 6, 2], [6, 4, 2], [8, 5, 3], [12, 7, 2], [14, 9, 2]]
]

const PLANET_PROFILES = {
  moon: {
    baseBpm: 118,
    scales: ['naturalMinor', 'dorian', 'naturalMinor', 'dorian', 'naturalMinor', 'lydianMinor', 'dorian', 'harmonicMinor', 'naturalMinor'],
    roots: [38, 40, 43, 36, 41, 45, 39, 42, 34] // D, E, G, C, F, A, Eb, F#, Bb
  },
  mercury: {
    baseBpm: 126,
    scales: ['phrygian', 'naturalMinor', 'phrygian', 'harmonicMinor', 'phrygian', 'dorian', 'harmonicMinor', 'phrygian', 'harmonicMinor'],
    roots: [40, 42, 39, 45, 37, 43, 41, 46, 35] // E, F#, Eb, A, C#, G, F, Bb, B
  },
  venus: {
    baseBpm: 114,
    scales: ['harmonicMinor', 'naturalMinor', 'phrygian', 'harmonicMinor', 'naturalMinor', 'dorian', 'harmonicMinor', 'lydianMinor', 'phrygian'],
    roots: [36, 39, 41, 43, 34, 44, 38, 46, 40] // C, Eb, F, G, Bb, Ab, D, Bb, E -> ensure 9 unique PCs below
  },
  earth: {
    baseBpm: 122,
    scales: ['naturalMinor', 'mixolydian', 'dorian', 'naturalMinor', 'mixolydian', 'dorian', 'naturalMinor', 'mixolydian', 'harmonicMinor'],
    roots: [45, 38, 40, 43, 36, 41, 47, 42, 44] // A, D, E, G, C, F, B, F#, Ab
  },
  mars: {
    baseBpm: 120,
    scales: ['dorian', 'phrygian', 'naturalMinor', 'harmonicMinor', 'dorian', 'phrygian', 'harmonicMinor', 'naturalMinor', 'phrygian'],
    roots: [42, 37, 44, 39, 45, 35, 38, 40, 41] // F#, C#, Ab, Eb, A, B, D, E, F
  }
}

// Keep all 9 root pitch classes strictly unique on Venus as well (use 37/C# instead of duplicate Bb).
PLANET_PROFILES.venus.roots = [36, 39, 41, 43, 34, 44, 38, 37, 40]

function scaleNote(root, scale, degree) {
  const len = scale.length
  const oct = Math.floor(degree / len)
  const idx = ((degree % len) + len) % len
  return root + oct * 12 + scale[idx]
}

function buildChordVoicing(root, scale, degree, ninth = false) {
  const base = root < 42 ? root + 12 : root
  const d0 = scaleNote(base, scale, degree)
  const d2 = scaleNote(base, scale, degree + 2)
  const d4 = scaleNote(base, scale, degree + 4)
  const dTop = scaleNote(base, scale, degree + (ninth ? 8 : 7))
  // Keep voicings inside comfortable synth pad MIDI range (38..74).
  return [d0, d2, d4, dTop].map(m => {
    let v = m
    while (v < 38) v += 12
    while (v > 74) v -= 12
    return v
  })
}

function renderMelody(root, scale, template, transpose = 0) {
  const base = root < 42 ? root + 24 : root + 12
  const out = new Array(16).fill(null)
  for (const [step, deg, dur] of template) {
    if (step >= 0 && step < 16) {
      let midi = scaleNote(base, scale, deg + transpose)
      while (midi < 62) midi += 12
      while (midi > 84) midi -= 12
      out[step] = { midi, dur }
    }
  }
  return out
}

const TRACK_SONG_CACHE = new Map()

export function getTrackSong(planetId = 'moon', trackId = 0) {
  const pId = PLANET_NAMES[planetId] ? planetId : 'moon'
  const tIdx = Math.max(0, Math.min(8, Number.isFinite(Number(trackId)) ? Math.floor(Number(trackId)) : 0))
  const key = `${pId}-${tIdx}`
  if (TRACK_SONG_CACHE.has(key)) return TRACK_SONG_CACHE.get(key)

  const pIdx = PLANET_IDS.indexOf(pId)
  const profile = PLANET_PROFILES[pId]
  const scaleName = profile.scales[tIdx]
  const scale = SCALES[scaleName]
  const root = profile.roots[tIdx]

  // Escalating tempo across Rookie (0) -> Mythic (8) with planet-unique offset.
  const bpm = Math.max(114, Math.min(144, profile.baseBpm + tIdx * 2 + (pIdx % 2 === 1 ? 1 : 0)))
  const prog = PROGRESSIONS[(tIdx + pIdx * 2) % PROGRESSIONS.length]
  const chordsA = prog.a.map(deg => buildChordVoicing(root, scale, deg, false))
  const chordsB = prog.b.map(deg => buildChordVoicing(root, scale, deg, true))

  const drumStyle = DRUM_ORDER[(tIdx + pIdx * 3) % DRUM_ORDER.length]
  const leadStyle = LEAD_STYLES[(tIdx + pIdx * 2) % LEAD_STYLES.length]
  const bassRhythm = BASS_RHYTHMS[(tIdx + pIdx * 4) % BASS_RHYTHMS.length]
  const arpOrder = ARP_ORDERS[(tIdx + pIdx * 5) % ARP_ORDERS.length]

  const tplA = MELODY_TEMPLATES[(tIdx + pIdx * 3) % MELODY_TEMPLATES.length]
  const tplB = MELODY_TEMPLATES[(tIdx * 2 + pIdx * 5 + 3) % MELODY_TEMPLATES.length]
  const transposeA = (pIdx + tIdx) % 3 === 2 ? 2 : 0
  const transposeB = pIdx % 2 === 1 ? 1 : 0
  const leadMelodyA = renderMelody(root, scale, tplA, transposeA)
  const leadMelodyB = renderMelody(root, scale, tplB, transposeB)

  const song = {
    id: key,
    planet: pId,
    track: tIdx,
    name: PLANET_NAMES[pId],
    bpm,
    root,
    scale: scaleName,
    chordsA,
    chordsB,
    drumStyle,
    leadStyle,
    bassRhythm,
    arpOrder,
    leadMelodyA,
    leadMelodyB
  }
  TRACK_SONG_CACHE.set(key, song)
  return song
}

// Backwards-compatible planet theme map (points to each planet's opening track song).
export const PLANET_THEMES = {
  moon: getTrackSong('moon', 0),
  mercury: getTrackSong('mercury', 0),
  venus: getTrackSong('venus', 0),
  earth: getTrackSong('earth', 0),
  mars: getTrackSong('mars', 0)
}

export const MODE_PROFILES = {
  menu: { gain: 0.78, filter: 6800, pad: 0.9, bass: 0.85, arp: 0.85, lead: 0.65, drums: 0.68, kickPump: 0.12 },
  garage: { gain: 0.72, filter: 4200, pad: 0.95, bass: 0.85, arp: 0.62, lead: 0.35, drums: 0.65, kickPump: 0.14 },
  countdown: { gain: 0.76, filter: 5200, pad: 0.85, bass: 0.95, arp: 0.72, lead: 0, drums: 0.8, kickPump: 0.18 },
  race: { gain: 0.72, filter: 14500, pad: 0.82, bass: 1.0, arp: 0.95, lead: 1.0, drums: 1.0, kickPump: 0.25 },
  paused: { gain: 0.42, filter: 680, pad: 0.8, bass: 0.7, arp: 0.45, lead: 0, drums: 0.45, kickPump: 0 },
  results: { gain: 0.76, filter: 7200, pad: 0.95, bass: 0.72, arp: 0.85, lead: 0.68, drums: 0.52, kickPump: 0 }
}

const safeSmooth = (param, value, t, tc = 0.05) => {
  if (param && Number.isFinite(value) && Number.isFinite(t) && Number.isFinite(tc)) {
    if (typeof param.setTargetAtTime === 'function') param.setTargetAtTime(value, t, tc)
    else param.value = value
  }
}

const safeSet = (param, value, t) => {
  if (param && Number.isFinite(value) && Number.isFinite(t)) {
    if (typeof param.setValueAtTime === 'function') param.setValueAtTime(value, t)
    else param.value = value
  }
}

const safeExpRamp = (param, value, t) => {
  if (!param || !Number.isFinite(value) || !Number.isFinite(t)) return
  const clamped = Math.max(0.0001, value)
  if (typeof param.exponentialRampToValueAtTime === 'function') {
    param.exponentialRampToValueAtTime(clamped, t)
  } else if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(clamped, t)
  } else {
    param.value = clamped
  }
}

const safeLinRamp = (param, value, t) => {
  if (!param || !Number.isFinite(value) || !Number.isFinite(t)) return
  if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(value, t)
  } else {
    param.value = value
  }
}

const safeCancel = (param, t) => {
  if (param && Number.isFinite(t) && typeof param.cancelScheduledValues === 'function') {
    param.cancelScheduledValues(t)
  }
}

const clamp01 = v => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0)

function createNoiseBuffer(ctx, duration = 1.0) {
  const sr = ctx.sampleRate || 44100
  const len = Math.max(1, Math.floor(sr * duration))
  const buf = ctx.createBuffer(1, len, sr)
  const data = buf.getChannelData(0)
  const rand = mulberry32(0x51a7e2c1)
  for (let i = 0; i < len; i++) data[i] = rand() * 2 - 1
  return buf
}

function createReverbImpulse(ctx, duration = 1.3) {
  const sr = ctx.sampleRate || 44100
  const len = Math.max(1, Math.floor(sr * duration))
  const buf = ctx.createBuffer(2, len, sr)
  const rand = mulberry32(0x9e3779b9)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < len; i++) {
      const t = i / len
      const env = (1 - t) ** 2.6
      const w = rand() * 2 - 1
      lp = lp * 0.55 + w * 0.45
      data[i] = lp * env * 0.85
    }
  }
  return buf
}

export class MusicEngine {
  constructor() {
    this.enabled = true
    this.volume = 1
    this.playing = false
    this.ctx = null
    this.destination = null
    this.timer = null
    this.stepIndex = 0
    this.nextStepTime = 0
    this.noiseBuffer = null
    this.masterGain = null
    this.masterFilter = null
    this.tonalBus = null
    this.bassBus = null
    this.drumBus = null
    this.delaySend = null
    this.delayL = null
    this.delayR = null
    this.reverbSend = null
    this.snareFilter = null
    this.closedHatFilter = null
    this.openHatFilter = null
    this.arpFilter = null
    this.arpPanners = null
    this._lastSpeedQ = 0
    this.state = {
      mode: 'menu',
      planet: 'moon',
      track: 0,
      trial: false,
      speed: 0,
      boosting: false,
      air: false,
      hidden: false,
      victory: false
    }
  }

  _currentSong() {
    return getTrackSong(this.state.planet, this.state.track)
  }

  attach(ctx, destination) {
    if (!ctx || !destination) return
    if (this.ctx === ctx && this.masterGain) return
    this.stop()
    this.ctx = ctx
    this.destination = destination

    this.masterGain = ctx.createGain()
    this.masterGain.gain.value = 0

    this.masterFilter = ctx.createBiquadFilter()
    this.masterFilter.type = 'lowpass'
    this.masterFilter.frequency.value = MODE_PROFILES.menu.filter
    this.masterFilter.Q.value = 0.65

    this.tonalBus = ctx.createGain()
    this.tonalBus.gain.value = 1.0

    this.bassBus = ctx.createGain()
    this.bassBus.gain.value = 0.88

    this.drumBus = ctx.createGain()
    this.drumBus.gain.value = 0.95

    this.tonalBus.connect(this.masterFilter)
    this.bassBus.connect(this.masterFilter)
    this.drumBus.connect(this.masterFilter)
    this.masterFilter.connect(this.masterGain)
    this.masterGain.connect(destination)

    // Stereo BPM-synced delay send (gracefully skipped if AudioContext mock lacks createDelay)
    this.delaySend = null
    this.delayL = null
    this.delayR = null
    if (typeof ctx.createDelay === 'function') {
      this.delaySend = ctx.createGain()
      this.delaySend.gain.value = 0.48
      const song = this._currentSong()
      const beat = 60 / song.bpm

      const dL = ctx.createDelay(1.5)
      const dR = ctx.createDelay(1.5)
      dL.delayTime.value = Math.min(1.4, beat * 0.75) // dotted 8th
      dR.delayTime.value = Math.min(1.4, beat * 0.5)  // 8th

      const fbL = ctx.createGain()
      const fbR = ctx.createGain()
      fbL.gain.value = 0.26
      fbR.gain.value = 0.26

      const lpL = ctx.createBiquadFilter()
      const lpR = ctx.createBiquadFilter()
      lpL.type = 'lowpass'
      lpR.type = 'lowpass'
      lpL.frequency.value = 2400
      lpR.frequency.value = 2400

      this.delaySend.connect(dL)
      this.delaySend.connect(dR)
      dL.connect(lpL)
      dR.connect(lpR)
      lpL.connect(fbL)
      lpR.connect(fbR)
      fbL.connect(dL)
      fbR.connect(dR)

      if (typeof ctx.createStereoPanner === 'function') {
        const panL = ctx.createStereoPanner()
        const panR = ctx.createStereoPanner()
        panL.pan.value = -0.55
        panR.pan.value = 0.55
        lpL.connect(panL)
        lpR.connect(panR)
        panL.connect(this.tonalBus)
        panR.connect(this.tonalBus)
      } else {
        lpL.connect(this.tonalBus)
        lpR.connect(this.tonalBus)
      }
      this.delayL = dL
      this.delayR = dR
    }

    // Cosmic convolver reverb send (gracefully skipped if AudioContext mock lacks createConvolver)
    this.reverbSend = null
    if (typeof ctx.createConvolver === 'function') {
      try {
        const send = ctx.createGain()
        send.gain.value = 0.36
        const conv = ctx.createConvolver()
        conv.buffer = createReverbImpulse(ctx, 1.0)
        const hp = ctx.createBiquadFilter()
        hp.type = 'highpass'
        hp.frequency.value = 280
        const wet = ctx.createGain()
        wet.gain.value = 0.28
        send.connect(conv)
        conv.connect(hp)
        hp.connect(wet)
        wet.connect(this.tonalBus)
        this.reverbSend = send
      } catch {
        this.reverbSend = null
      }
    }

    // Persistent shared drum filters and arp filter/panner lanes (avoids per-16th-note node churn)
    this.snareFilter = ctx.createBiquadFilter()
    this.snareFilter.type = 'bandpass'
    this.snareFilter.frequency.value = 1850
    this.snareFilter.Q.value = 0.85
    this.snareFilter.connect(this.drumBus)
    if (this.reverbSend) this.snareFilter.connect(this.reverbSend)

    this.closedHatFilter = ctx.createBiquadFilter()
    this.closedHatFilter.type = 'highpass'
    this.closedHatFilter.frequency.value = 8200
    this.closedHatFilter.connect(this.drumBus)

    this.openHatFilter = ctx.createBiquadFilter()
    this.openHatFilter.type = 'highpass'
    this.openHatFilter.frequency.value = 6800
    this.openHatFilter.connect(this.drumBus)

    this.arpFilter = ctx.createBiquadFilter()
    this.arpFilter.type = 'lowpass'
    this.arpFilter.frequency.value = 3200
    this.arpFilter.Q.value = 1.4
    this.arpFilter.connect(this.tonalBus)
    if (this.delaySend) this.arpFilter.connect(this.delaySend)
    if (this.reverbSend) this.arpFilter.connect(this.reverbSend)

    this.arpPanners = null
    if (typeof ctx.createStereoPanner === 'function') {
      this.arpPanners = []
      for (let i = 0; i < 4; i++) {
        const panner = ctx.createStereoPanner()
        panner.pan.value = (i - 1.5) * 0.36
        panner.connect(this.arpFilter)
        this.arpPanners.push(panner)
      }
    }

    this.noiseBuffer = createNoiseBuffer(ctx, 1.0)
    this._updateDelayTimes()
    this._updateMix(ctx.currentTime || 0)
  }

  _updateDelayTimes() {
    if (!this.ctx || !this.delayL || !this.delayR) return
    const song = this._currentSong()
    const beat = 60 / song.bpm
    const now = this.ctx.currentTime || 0
    safeSmooth(this.delayL.delayTime, Math.min(1.4, beat * 0.75), now, 0.08)
    safeSmooth(this.delayR.delayTime, Math.min(1.4, beat * 0.5), now, 0.08)
  }

  _updateMix(now) {
    if (!this.ctx || !this.masterGain || !this.masterFilter) return
    const profile = MODE_PROFILES[this.state.mode] || MODE_PROFILES.menu
    const active = this.enabled && !this.state.hidden
    let targetGain = active ? profile.gain : 0
    let targetFilter = profile.filter

    if (active && this.state.mode === 'race') {
      const speedLift = clamp01(this.state.speed) * 2600
      const boostLift = this.state.boosting ? 2800 : 0
      const airLift = this.state.air ? 1200 : 0
      targetFilter = Math.min(16500, profile.filter + speedLift + boostLift + airLift)
      if (this.state.boosting) targetGain += 0.03
      if (this.state.air) targetGain += 0.02
    } else if (active && this.state.mode === 'results' && this.state.victory) {
      targetFilter = Math.min(10000, profile.filter + 1200)
      targetGain += 0.03
    }

    targetGain *= this.volume
    safeSmooth(this.masterGain.gain, targetGain, now, active ? 0.09 : 0.04)
    safeSmooth(this.masterFilter.frequency, targetFilter, now, 0.11)
    if (this.arpFilter) {
      safeSmooth(this.arpFilter.frequency, this.state.boosting ? 5200 : 3200, now, 0.05)
    }
  }

  setVolume(v) {
    this.volume = clamp01(Number(v))
    if (this.ctx) {
      this._updateMix(this.ctx.currentTime || 0)
    }
  }

  setState(next) {
    if (!next || typeof next !== 'object') return
    const prevMode = this.state.mode
    const prevPlanet = this.state.planet
    const prevTrack = this.state.track
    const prevHidden = this.state.hidden
    const prevBoosting = this.state.boosting
    const prevAir = this.state.air
    const prevVictory = this.state.victory

    if (typeof next.mode === 'string' && Object.prototype.hasOwnProperty.call(MODE_PROFILES, next.mode)) {
      this.state.mode = next.mode
    }
    if (typeof next.planet === 'string' && Object.prototype.hasOwnProperty.call(PLANET_THEMES, next.planet)) {
      this.state.planet = next.planet
    }
    if ('track' in next && Number.isFinite(Number(next.track))) {
      this.state.track = Math.max(0, Math.min(8, Math.floor(Number(next.track))))
    }
    if ('trial' in next) this.state.trial = Boolean(next.trial)
    if ('speed' in next) this.state.speed = clamp01(Number(next.speed))
    if ('boosting' in next) this.state.boosting = Boolean(next.boosting)
    if ('air' in next) this.state.air = Boolean(next.air)
    if ('hidden' in next) this.state.hidden = Boolean(next.hidden)
    if ('victory' in next) this.state.victory = Boolean(next.victory)

    const speedQ = Math.round(this.state.speed * 50) / 50
    const mixChanged =
      prevMode !== this.state.mode ||
      prevHidden !== this.state.hidden ||
      prevBoosting !== this.state.boosting ||
      prevAir !== this.state.air ||
      prevVictory !== this.state.victory ||
      speedQ !== this._lastSpeedQ

    const songChanged = prevPlanet !== this.state.planet || prevTrack !== this.state.track
    // Start the new song cleanly on Bar 1 Beat 1, or drop onto Beat 1 when lights go green.
    if (songChanged || (prevMode === 'countdown' && this.state.mode === 'race')) {
      this.stepIndex = 0
    }
    if (songChanged) {
      this._updateDelayTimes()
    }
    if (mixChanged || songChanged) {
      this._lastSpeedQ = speedQ
      if (this.ctx) {
        this._updateMix(this.ctx.currentTime || 0)
      }
    }
    if (prevHidden !== this.state.hidden) {
      if (this.state.hidden) {
        this.stop()
      } else if (this.enabled && this.ctx) {
        this.start()
      }
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag)
    if (!this.ctx) return
    const now = this.ctx.currentTime || 0
    if (!this.enabled) {
      if (this.masterGain) safeSmooth(this.masterGain.gain, 0, now, 0.04)
      this.stop()
      return
    }
    this._updateMix(now)
    if (!this.state.hidden) this.start()
  }

  start() {
    if (!this.ctx || !this.enabled || this.state.hidden) return
    if (this.timer !== null) return
    this.playing = true
    this.nextStepTime = 0
    this.timer = setInterval(() => this._tick(), 25)
    this.timer.unref?.()
  }

  stop() {
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
    this.playing = false
    this.nextStepTime = 0
  }

  _tick() {
    const c = this.ctx
    if (!c || !this.enabled || this.state.hidden || c.state !== 'running') return
    const now = Number.isFinite(c.currentTime) ? c.currentTime : 0

    const song = this._currentSong()
    const stepDur = 60 / song.bpm / 4

    if (this.nextStepTime === 0 || this.nextStepTime < now - 0.2) {
      this.nextStepTime = now + 0.03
    }

    while (this.nextStepTime < now + 0.12) {
      this._scheduleStep(this.stepIndex, this.nextStepTime, stepDur)
      this.nextStepTime += stepDur
      this.stepIndex = (this.stepIndex + 1) % 256
    }
  }

  _scheduleStep(step, time, stepDur) {
    const c = this.ctx
    if (!c || !this.masterGain) return
    const song = this._currentSong()
    const groove = DRUM_STYLES[song.drumStyle] || DRUM_STYLES.fourOnFloor
    const profile = MODE_PROFILES[this.state.mode] || MODE_PROFILES.menu
    const bar = Math.floor(step / 16) // 0..15
    const sub = step % 16             // 0..15
    const section = Math.floor(bar / 4) // 0=Verse, 1=Lift, 2=Chorus, 3=Climax
    const useB = section === 1 || section === 3
    const chords = useB ? song.chordsB : song.chordsA
    const chord = chords[bar % 4]
    const airFactor = this.state.mode === 'race' && this.state.air ? 0.52 : 1.0

    // 1. PAD (full-bar overlapping warm detuned chords)
    if (sub === 0 && profile.pad > 0) {
      const padVol = profile.pad * (this.state.air ? 0.36 : 0.28)
      this._playPad(chord, time, stepDur * 16.5, padVol)
    }

    // 2. BASS (track-unique synthwave pulse / countdown drive / showroom groove)
    if (profile.bass > 0) {
      let bassCode = song.bassRhythm[sub]
      if (this.state.mode === 'countdown') {
        bassCode = sub % 2 === 0 ? 1 : 0
      } else if (this.state.mode === 'garage' || this.state.mode === 'results') {
        bassCode = sub % 4 === 0 ? 1 : sub % 4 === 2 ? 2 : 0
      }
      if (bassCode > 0) {
        const rootMidi = chord[0] >= 48 ? chord[0] - 12 : chord[0]
        const midi = bassCode === 2 ? rootMidi + 12 : bassCode === 3 ? rootMidi + 7 : rootMidi
        const accent = sub % 4 === 0 ? 1.0 : 0.78
        const dur = this.state.mode === 'countdown' ? stepDur * 1.15 : stepDur * 0.95
        this._playBass(midi, time, dur, profile.bass * accent * 0.46 * airFactor)
      }
    }

    // 3. ARP (crystalline stereo chord-tone sparkle)
    if (profile.arp > 0 && (section >= 1 || this.state.mode === 'race' || this.state.mode === 'menu' || this.state.mode === 'results')) {
      const idx = song.arpOrder[sub]
      if (idx >= 0) {
        const octaveLift = (this.state.trial || this.state.boosting) && sub % 4 === 2 ? 24 : 12
        const midi = chord[idx % chord.length] + octaveLift
        const pan = ((sub % 4) - 1.5) * 0.36
        const boostGain = this.state.boosting ? 1.25 : 1.0
        this._playArp(midi, time, stepDur * 0.9, profile.arp * 0.22 * boostGain, pan)
      }
    }

    // 4. LEAD (track-unique voice & melody, enters early so tracks feel immediately distinct)
    const playLead =
      profile.lead > 0 &&
      ((this.state.mode === 'race' && section >= 1) ||
        ((this.state.mode === 'menu' || this.state.mode === 'results') && (bar >= 2 && section !== 1)) ||
        (this.state.mode === 'garage' && section === 2))
    if (playLead) {
      const melody = section === 3 ? song.leadMelodyB : song.leadMelodyA
      const note = melody[sub]
      if (note && Number.isFinite(note.midi)) {
        const dur = Math.max(stepDur * 0.8, stepDur * (note.dur || 2) * 0.95)
        this._playLead(note.midi, time, dur, profile.lead * 0.24, song.leadStyle)
      }
    }

    // 5. DRUMS (track-unique groove from DRUM_STYLES + bar-15 pickup fill)
    if (profile.drums > 0) {
      const isFill = bar === 15 && sub >= 12
      const isKick = this.state.mode === 'countdown'
        ? (sub === 0 || sub === 4 || sub === 8 || sub === 12)
        : groove.kicks.includes(sub)
      const isSnare = groove.snares.includes(sub)
      const isClosedHat = groove.closedHats.includes(sub) || (this.state.mode === 'race' && section >= 2 && sub % 2 === 1)
      const isOpenHat = groove.openHats.includes(sub)

      if (isKick && (!isFill || sub === 12)) {
        const kickVol = profile.drums * (this.state.mode === 'countdown' ? 0.52 : 0.62) * airFactor
        this._playKick(time, kickVol, profile.kickPump)
      }
      if ((isSnare || (isFill && sub >= 13)) && this.state.mode !== 'countdown' && this.state.mode !== 'results') {
        const fillBoost = isFill ? 0.72 + (sub - 12) * 0.1 : 1.0
        this._playSnare(time, profile.drums * 0.38 * fillBoost * airFactor)
      }
      if (this.state.mode === 'countdown' && (sub % 2 === 1)) {
        this._playHat(time, false, profile.drums * 0.12)
      } else if (isOpenHat && section >= 1) {
        this._playHat(time, true, profile.drums * 0.14 * airFactor)
      } else if (isClosedHat) {
        this._playHat(time, false, profile.drums * 0.12 * airFactor)
      }
    }
  }

  _playPad(chord, time, dur, vol) {
    const c = this.ctx
    const filter = c.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = this.state.air ? 2600 : 1900
    filter.Q.value = 0.7

    const env = c.createGain()
    safeSet(env.gain, 0.0001, time)
    safeLinRamp(env.gain, vol / Math.max(1, chord.length), time + 0.18)
    safeLinRamp(env.gain, (vol / Math.max(1, chord.length)) * 0.78, time + dur * 0.72)
    safeExpRamp(env.gain, 0.0001, time + dur)

    filter.connect(env)
    env.connect(this.tonalBus)
    if (this.reverbSend) env.connect(this.reverbSend)

    for (const midi of chord) {
      const hz = midiToHz(midi)
      for (const detune of [-7, 7]) {
        const osc = c.createOscillator()
        osc.type = 'sawtooth'
        osc.frequency.value = hz
        if (osc.detune) osc.detune.value = detune
        osc.connect(filter)
        osc.start(time)
        osc.stop(time + dur + 0.04)
      }
    }
  }

  _playBass(midi, time, dur, vol) {
    const c = this.ctx
    const hz = midiToHz(midi)
    const filter = c.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = 3.2
    const bright = this.state.boosting ? 2800 : this.state.mode === 'race' ? 2200 : 1550
    safeSet(filter.frequency, bright, time)
    safeExpRamp(filter.frequency, 260, time + dur * 0.9)

    const env = c.createGain()
    safeSet(env.gain, 0.0001, time)
    safeLinRamp(env.gain, vol, time + 0.008)
    safeExpRamp(env.gain, 0.0001, time + dur)

    const saw = c.createOscillator()
    saw.type = 'sawtooth'
    saw.frequency.value = hz

    const sub = c.createOscillator()
    sub.type = 'sine'
    sub.frequency.value = hz * 0.5

    const subGain = c.createGain()
    subGain.gain.value = 0.55

    saw.connect(filter)
    sub.connect(subGain)
    subGain.connect(env)
    filter.connect(env)
    env.connect(this.bassBus)

    saw.start(time)
    saw.stop(time + dur + 0.03)
    sub.start(time)
    sub.stop(time + dur + 0.03)
  }

  _playArp(midi, time, dur, vol, pan = 0) {
    const c = this.ctx
    const osc = c.createOscillator()
    osc.type = this.state.boosting ? 'sawtooth' : 'triangle'
    osc.frequency.value = midiToHz(midi)

    const env = c.createGain()
    safeSet(env.gain, 0.0001, time)
    safeLinRamp(env.gain, vol, time + 0.006)
    safeExpRamp(env.gain, 0.0001, time + dur)

    osc.connect(env)
    if (this.arpPanners) {
      const lane = Math.max(0, Math.min(3, Math.round(pan / 0.36 + 1.5)))
      env.connect(this.arpPanners[lane])
    } else if (this.arpFilter) {
      env.connect(this.arpFilter)
    } else {
      env.connect(this.tonalBus)
    }

    osc.start(time)
    osc.stop(time + dur + 0.03)
  }

  _playLead(midi, time, dur, vol, style = 'supersaw') {
    const c = this.ctx
    const hz = midiToHz(midi)

    const filter = c.createBiquadFilter()
    filter.type = 'lowpass'

    const env = c.createGain()
    safeSet(env.gain, 0.0001, time)

    filter.connect(env)
    env.connect(this.tonalBus)
    if (this.delaySend) env.connect(this.delaySend)
    if (this.reverbSend) env.connect(this.reverbSend)

    const addOsc = (type, freq, detune = 0, gainVal = 1) => {
      const osc = c.createOscillator()
      osc.type = type
      osc.frequency.value = freq
      if (osc.detune) osc.detune.value = detune
      if (gainVal !== 1) {
        const g = c.createGain()
        g.gain.value = gainVal
        osc.connect(g)
        g.connect(filter)
      } else {
        osc.connect(filter)
      }
      osc.start(time)
      osc.stop(time + dur + 0.04)
    }

    switch (style) {
      case 'fmBell':
        filter.Q.value = 1.2
        safeSet(filter.frequency, 6200, time)
        safeExpRamp(filter.frequency, 1800, time + dur)
        safeLinRamp(env.gain, vol, time + 0.006)
        safeExpRamp(env.gain, 0.0001, time + dur)
        addOsc('triangle', hz, 0, 1)
        addOsc('sine', hz * 2, 0, 0.35)
        break
      case 'acidLead':
        filter.Q.value = 6.5
        safeSet(filter.frequency, 4200, time)
        safeExpRamp(filter.frequency, 520, time + dur)
        safeLinRamp(env.gain, vol * 0.9, time + 0.01)
        safeLinRamp(env.gain, vol * 0.65, time + dur * 0.5)
        safeExpRamp(env.gain, 0.0001, time + dur)
        addOsc('sawtooth', hz, 0, 1)
        break
      case 'retroSquare':
        filter.Q.value = 1.4
        safeSet(filter.frequency, 3200, time)
        safeExpRamp(filter.frequency, 1100, time + dur)
        safeLinRamp(env.gain, vol * 0.85, time + 0.008)
        safeLinRamp(env.gain, vol * 0.65, time + dur * 0.6)
        safeExpRamp(env.gain, 0.0001, time + dur)
        addOsc('square', hz, 0, 0.85)
        addOsc('triangle', hz * 2, 0, 0.3)
        break
      case 'brassLead':
        filter.Q.value = 1.6
        safeSet(filter.frequency, 900, time)
        safeLinRamp(filter.frequency, 3600, time + Math.min(0.06, dur * 0.35))
        safeExpRamp(filter.frequency, 1800, time + dur)
        safeLinRamp(env.gain, vol * 0.95, time + Math.min(0.055, dur * 0.35))
        safeLinRamp(env.gain, vol * 0.72, time + dur * 0.65)
        safeExpRamp(env.gain, 0.0001, time + dur)
        addOsc('sawtooth', hz, -6, 0.85)
        addOsc('sawtooth', hz, 6, 0.85)
        break
      case 'cyberPluck':
        filter.Q.value = 2.6
        safeSet(filter.frequency, 5400, time)
        safeExpRamp(filter.frequency, 700, time + dur * 0.75)
        safeLinRamp(env.gain, vol, time + 0.005)
        safeExpRamp(env.gain, 0.0001, time + dur)
        addOsc('square', hz, 0, 0.75)
        addOsc('sawtooth', hz, 12, 0.65)
        break
      case 'supersaw':
      default:
        filter.Q.value = 1.8
        safeSet(filter.frequency, 4600, time)
        safeExpRamp(filter.frequency, 1450, time + dur)
        safeLinRamp(env.gain, vol, time + 0.014)
        safeLinRamp(env.gain, vol * 0.72, time + dur * 0.55)
        safeExpRamp(env.gain, 0.0001, time + dur)
        addOsc('sawtooth', hz, -8, 0.8)
        addOsc('sawtooth', hz, 8, 0.8)
        break
    }
  }

  _playKick(time, vol, pump = 0) {
    const c = this.ctx
    const osc = c.createOscillator()
    osc.type = 'sine'
    safeSet(osc.frequency, 152, time)
    safeExpRamp(osc.frequency, 44, time + 0.11)

    const env = c.createGain()
    safeSet(env.gain, Math.max(0.0001, vol), time)
    safeExpRamp(env.gain, 0.0001, time + 0.22)

    osc.connect(env)
    env.connect(this.drumBus)
    osc.start(time)
    osc.stop(time + 0.24)

    // Subtle 4-on-the-floor sidechain pump on tonal bus during driving modes.
    if (pump > 0 && this.tonalBus) {
      const dip = Math.max(0.55, 1 - pump)
      safeCancel(this.tonalBus.gain, time)
      safeSet(this.tonalBus.gain, dip, time)
      safeLinRamp(this.tonalBus.gain, 1.0, time + 0.19)
    }
  }

  _playSnare(time, vol) {
    const c = this.ctx
    if (this.noiseBuffer) {
      const src = c.createBufferSource()
      src.buffer = this.noiseBuffer

      const nEnv = c.createGain()
      safeSet(nEnv.gain, Math.max(0.0001, vol), time)
      safeExpRamp(nEnv.gain, 0.0001, time + 0.16)

      src.connect(nEnv)
      if (this.snareFilter) {
        nEnv.connect(this.snareFilter)
      } else {
        nEnv.connect(this.drumBus)
        if (this.reverbSend) nEnv.connect(this.reverbSend)
      }
      src.start(time)
      src.stop?.(time + 0.18)
    }

    const body = c.createOscillator()
    body.type = 'triangle'
    safeSet(body.frequency, 195, time)
    safeExpRamp(body.frequency, 92, time + 0.08)

    const bEnv = c.createGain()
    safeSet(bEnv.gain, Math.max(0.0001, vol * 0.65), time)
    safeExpRamp(bEnv.gain, 0.0001, time + 0.1)

    body.connect(bEnv)
    bEnv.connect(this.drumBus)
    body.start(time)
    body.stop(time + 0.12)
  }

  _playHat(time, open, vol) {
    const c = this.ctx
    if (!this.noiseBuffer) return
    const src = c.createBufferSource()
    src.buffer = this.noiseBuffer

    const dur = open ? 0.14 : 0.045
    const env = c.createGain()
    safeSet(env.gain, Math.max(0.0001, vol), time)
    safeExpRamp(env.gain, 0.0001, time + dur)

    src.connect(env)
    env.connect((open ? this.openHatFilter : this.closedHatFilter) || this.drumBus)
    src.start(time)
    src.stop?.(time + dur + 0.02)
  }

  status() {
    const song = this._currentSong()
    return {
      enabled: this.enabled,
      volume: this.volume,
      playing: this.playing,
      mode: this.state.mode,
      planet: this.state.planet,
      track: this.state.track,
      songId: song.id,
      bpm: song.bpm,
      drumStyle: song.drumStyle,
      leadStyle: song.leadStyle,
      step: this.stepIndex
    }
  }
}
