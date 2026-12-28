import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

function createWebAudioMock({ initialState = 'suspended' } = {}) {
  const createdContexts = []
  const oscStarts = []
  const oneShots = []
  const targetCalls = []

  class FakeParam {
    constructor(val = 0) { this.value = val }
    setTargetAtTime(v, t, tc) {
      if (!Number.isFinite(v) || !Number.isFinite(t) || !Number.isFinite(tc)) {
        throw new TypeError('Non-finite value passed to setTargetAtTime')
      }
      this.value = v
      targetCalls.push({ v, t, tc })
    }
    setValueAtTime(v) { this.value = v }
    linearRampToValueAtTime(v) { this.value = v }
    exponentialRampToValueAtTime() {}
    cancelScheduledValues() {}
  }
  class FakeNode {
    connect(next) { return next }
  }
  class FakeAudioContext {
    constructor() {
      this.state = initialState
      this.currentTime = 1.25
      this.sampleRate = 44100
      this.destination = new FakeNode()
      this.resumeCalls = 0
      createdContexts.push(this)
    }
    resume() {
      this.resumeCalls++
      this.state = 'running'
      return Promise.resolve()
    }
    createGain() {
      const n = new FakeNode()
      n.gain = new FakeParam(1)
      return n
    }
    createDynamicsCompressor() {
      const n = new FakeNode()
      n.threshold = new FakeParam(-12)
      n.knee = new FakeParam(12)
      n.ratio = new FakeParam(5)
      n.attack = new FakeParam(0.004)
      return n
    }
    createWaveShaper() {
      const n = new FakeNode()
      n.curve = null
      return n
    }
    createAnalyser() {
      const n = new FakeNode()
      n.fftSize = 256
      n.getFloatTimeDomainData = arr => arr.fill(0.12)
      return n
    }
    createBiquadFilter() {
      const n = new FakeNode()
      n.type = 'lowpass'
      n.frequency = new FakeParam(1000)
      n.Q = new FakeParam(1)
      return n
    }
    createBuffer(ch, len, sr) {
      const data = new Float32Array(len)
      return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: () => data }
    }
    createBufferSource() {
      const n = new FakeNode()
      n.buffer = null
      n.loop = false
      n.playbackRate = new FakeParam(1)
      n.start = () => oneShots.push(n)
      return n
    }
    createOscillator() {
      const n = new FakeNode()
      n.frequency = new FakeParam(440)
      n.start = () => oscStarts.push(n)
      n.stop = () => {}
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
    decodeAudioData(bytes) {
      return Promise.resolve({ length: bytes.byteLength || 100, getChannelData: () => new Float32Array(100) })
    }
  }
  return { FakeAudioContext, createdContexts, oscStarts, oneShots, targetCalls }
}

function loadAudioBusClass() {
  const musicBody = fs.readFileSync(path.resolve('./src/music.js'), 'utf8')
    .replace(/export const /g, 'const ')
    .replace(/export function /g, 'function ')
    .replace(/export class /g, 'class ')
  const body = fs.readFileSync(path.resolve('./src/audio.js'), 'utf8')
    .replace(/import idleUrl from '.*'\r?\nimport engineUrl from '.*'\r?\n/, 'const idleUrl="/idle.wav", engineUrl="/engine.wav";\n')
    .replace(/import \{clamp,mix\} from '\.\/mix\.js'/, 'const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(x,l)); const mix=(d)=>({lowRate:1,highRate:1,low:.2,high:.2,growl:.8,intake:.1,filter:1200,road:.3,skid:0,grit:0,boost:0});')
    .replace(/import \{MusicEngine\} from '\.\/music\.js'/, '')
    .replace(/export class AudioBus/, 'class AudioBus')
  return vm.runInThisContext(`(() => {\n${musicBody}\n${body}\nreturn AudioBus;\n})()`)
}

test('AudioBus initializes, unlocks suspended AudioContext, decodes WAV banks, and exposes non-zero output status', async () => {
  const mock = createWebAudioMock({ initialState: 'suspended' })
  const prevWin = globalThis.window
  const prevFetch = globalThis.fetch
  globalThis.window = { AudioContext: mock.FakeAudioContext }
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(64) })

  let bus
  try {
    const AudioBus = loadAudioBusClass()
    bus = new AudioBus()
    assert.equal(bus.enabled, true)
    assert.equal(bus.status().state, 'uninitialized')

    bus.start()
    await new Promise(r => setTimeout(r, 15))

    assert.equal(mock.createdContexts.length, 1)
    assert.equal(mock.createdContexts[0].resumeCalls, 1)
    assert.equal(bus.ctx.state, 'running')
    assert.equal(bus.banks.length, 3, 'should initialize intake + low + high WAV banks')

    // Simulated driver ticks master gain up to 0.85 and triggers gear + jetIgnite + land FX
    const shotsBefore = mock.oneShots.length
    const driver = {
      rpm: 3400, throttle: 1, braking: false, shift: 0,
      model: { pitchRatio: 1 }, air: 0, v: 26, side: 0,
      wheelSlip: 0, scrape: 0, boostFlame: 0.8, boosting: true,
      gear: 2, landing: 0, yaw: 0, lastHit: null
    }
    bus.drive(driver)
    const st = bus.status()
    assert.equal(st.enabled, true)
    assert.equal(st.state, 'running')
    assert.ok(st.gain > 0.8, 'master gain should open up when driving')
    assert.ok(st.rms > 0.05, 'analyser meter should report active PCM output')
    assert.equal(mock.oneShots.length, shotsBefore + 1, 'jetIgnite oneShot should fire on boost start')

    // NaN driver telemetry must never throw or break setTargetAtTime
    assert.doesNotThrow(() => bus.drive({ ...driver, yaw: NaN, landing: NaN, gear: 3 }))

    // Disabling mutes level gain cleanly
    bus.drive(null)
    assert.equal(bus.status().gain, 0)
  } finally {
    bus?.stop?.()
    globalThis.window = prevWin
    globalThis.fetch = prevFetch
  }
})

test('AudioBus.beep auto-starts and resumes suspended context only when enabled', async () => {
  const mock = createWebAudioMock({ initialState: 'suspended' })
  const prevWin = globalThis.window
  const prevFetch = globalThis.fetch
  globalThis.window = { AudioContext: mock.FakeAudioContext }
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(16) })

  let bus
  try {
    const AudioBus = loadAudioBusClass()
    bus = new AudioBus()
    bus.enabled = false
    bus.beep(440)
    assert.equal(mock.createdContexts.length, 0, 'disabled beep must not create context')

    bus.enabled = true
    bus.beep(660)
    await new Promise(r => setTimeout(r, 15))
    assert.equal(mock.createdContexts.length, 1)
    assert.equal(mock.oscStarts.filter(o => o.frequency.value === 660).length, 1, 'enabled beep should resume and play oscillator')
  } finally {
    bus?.stop?.()
    globalThis.window = prevWin
    globalThis.fetch = prevFetch
  }
})

test('AudioBus plays adaptive background music independently of drive(null) and respects toggles', async () => {
  const mock = createWebAudioMock({ initialState: 'running' })
  const prevWin = globalThis.window
  const prevFetch = globalThis.fetch
  globalThis.window = { AudioContext: mock.FakeAudioContext }
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(32) })

  let bus
  try {
    const AudioBus = loadAudioBusClass()
    bus = new AudioBus()
    bus.setMusic({ mode: 'menu', planet: 'mars' })
    assert.equal(mock.createdContexts.length, 0, 'setMusic must not create AudioContext before user gesture')

    bus.start()
    bus.drive(null)
    assert.equal(bus.status().gain, 0, 'car engine bus stays silent on menus')
    assert.equal(bus.status().musicPlaying, true)
    assert.equal(bus.status().musicMode, 'menu')
    assert.equal(bus.status().musicPlanet, 'mars')

    await new Promise(r => setTimeout(r, 45))
    assert.ok(mock.oscStarts.length > 0, 'music scheduler should synthesize notes in menu')

    bus.setMusic({ mode: 'garage', planet: 'earth', track: 2 })
    assert.equal(bus.status().musicMode, 'garage')
    assert.equal(bus.status().musicPlanet, 'earth')
    assert.equal(bus.status().musicTrack, 2)
    assert.equal(bus.status().musicSong, 'earth-2')
    assert.ok(Number.isFinite(bus.status().musicBpm) && bus.status().musicBpm >= 114)

    bus.setMusicEnabled(false)
    assert.equal(bus.status().musicEnabled, false)
    assert.equal(bus.status().musicPlaying, false)

    bus.setMusicEnabled(true)
    assert.equal(bus.status().musicPlaying, true)

    bus.syncEnabled(false)
    assert.equal(bus.status().enabled, false)
    assert.equal(bus.status().musicPlaying, false)
  } finally {
    bus?.stop?.()
    globalThis.window = prevWin
    globalThis.fetch = prevFetch
  }
})

test('AudioBus supports independent SFX and Music volume controls', async () => {
  const mock = createWebAudioMock({ initialState: 'running' })
  const prevWin = globalThis.window
  const prevFetch = globalThis.fetch
  globalThis.window = { AudioContext: mock.FakeAudioContext }
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(16) })

  let bus
  try {
    const AudioBus = loadAudioBusClass()
    bus = new AudioBus()
    assert.equal(bus.sfxVolume, 1)
    assert.equal(bus.musicVolume, 1)
    assert.equal(bus.status().sfxVolume, 1)
    assert.equal(bus.status().musicVolume, 1)

    // Pre-start volume changes persist into start()
    bus.setMusicVolume(0.4)
    assert.equal(bus.musicVolume, 0.4)
    assert.equal(bus.music.volume, 0.4)
    assert.equal(bus.status().musicVolume, 0.4)

    bus.start()
    assert.equal(bus.music.volume, 0.4, 'start() should apply stored musicVolume to MusicEngine')

    const driver = {
      rpm: 3000, throttle: 1, braking: false, shift: 0,
      model: { pitchRatio: 1 }, air: 0, v: 20, side: 0,
      wheelSlip: 0, scrape: 0, boostFlame: 0, boosting: false,
      gear: 1, landing: 0, yaw: 0, lastHit: null
    }
    bus.drive(driver)
    assert.ok(Math.abs(bus.status().gain - 0.85) < 1e-6)

    bus.setSfxVolume(0.5)
    assert.equal(bus.status().sfxVolume, 0.5)
    assert.ok(Math.abs(bus.status().gain - 0.85 * 0.5) < 1e-6, 'setSfxVolume(0.5) should scale driving gain')

    const oscsBeforeMute = mock.oscStarts.length
    bus.setSfxVolume(0)
    assert.equal(bus.status().sfxVolume, 0)
    assert.equal(bus.status().gain, 0)
    bus.beep(880)
    assert.equal(mock.oscStarts.length, oscsBeforeMute, 'beep() should skip when sfxVolume === 0')
  } finally {
    bus?.stop?.()
    globalThis.window = prevWin
    globalThis.fetch = prevFetch
  }
})

test('src/main.js wires gesture audio unlock across keydown, pointerdown, Settings, and Pause resume', () => {
  const mainSrc = fs.readFileSync(path.resolve('./src/main.js'), 'utf8')
  assert.match(mainSrc, /prefs\.sound\s*=\s*prefs\.sound\s*!==\s*false/)
  assert.match(mainSrc, /prefs\.music\s*=\s*prefs\.music\s*!==\s*false/)
  assert.match(mainSrc, /function syncMusic\(\)/)
  assert.match(mainSrc, /audio\.setMusic\?\.\(\{[\s\S]*\btrack\b/)
  assert.match(mainSrc, /id="music"/)
  assert.match(mainSrc, /function unlockAudio\(\)/)
  assert.match(mainSrc, /if\(mode==='paused'\)\{.*unlockAudio\(\)/)
  assert.match(mainSrc, /\$\('apply'\)\.onclick=[\s\S]*unlockAudio\(\)/)
  assert.match(mainSrc, /addEventListener\('keydown',[\s\S]*unlockAudio\(\)/)
  assert.match(mainSrc, /addEventListener\('pointerdown',[\s\S]*unlockAudio\(\)/)
})
