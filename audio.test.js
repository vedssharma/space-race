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
    exponentialRampToValueAtTime() {}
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
    decodeAudioData(bytes) {
      return Promise.resolve({ length: bytes.byteLength || 100, getChannelData: () => new Float32Array(100) })
    }
  }
  return { FakeAudioContext, createdContexts, oscStarts, oneShots, targetCalls }
}

function loadAudioBusClass() {
  const body = fs.readFileSync(path.resolve('./src/audio.js'), 'utf8')
    .replace(/import idleUrl from '.*'\r?\nimport engineUrl from '.*'\r?\n/, 'const idleUrl="/idle.wav", engineUrl="/engine.wav";\n')
    .replace(/import \{clamp,mix\} from '\.\/mix\.js'/, 'const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(x,l)); const mix=(d)=>({lowRate:1,highRate:1,low:.2,high:.2,growl:.8,intake:.1,filter:1200,road:.3,skid:0,grit:0,boost:0});')
    .replace(/export class AudioBus/, 'class AudioBus')
  return vm.runInThisContext(`(() => {\n${body}\nreturn AudioBus;\n})()`)
}

test('AudioBus initializes, unlocks suspended AudioContext, decodes WAV banks, and exposes non-zero output status', async () => {
  const mock = createWebAudioMock({ initialState: 'suspended' })
  const prevWin = globalThis.window
  const prevFetch = globalThis.fetch
  globalThis.window = { AudioContext: mock.FakeAudioContext }
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(64) })

  try {
    const AudioBus = loadAudioBusClass()
    const bus = new AudioBus()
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

  try {
    const AudioBus = loadAudioBusClass()
    const bus = new AudioBus()
    bus.enabled = false
    bus.beep(440)
    assert.equal(mock.createdContexts.length, 0, 'disabled beep must not create context')

    bus.enabled = true
    bus.beep(660)
    await new Promise(r => setTimeout(r, 15))
    assert.equal(mock.createdContexts.length, 1)
    assert.equal(mock.oscStarts.length, 1, 'enabled beep should resume and play oscillator')
  } finally {
    globalThis.window = prevWin
    globalThis.fetch = prevFetch
  }
})

test('src/main.js wires gesture audio unlock across keydown, pointerdown, Settings, and Pause resume', () => {
  const mainSrc = fs.readFileSync(path.resolve('./src/main.js'), 'utf8')
  assert.match(mainSrc, /prefs\.sound\s*=\s*prefs\.sound\s*!==\s*false/)
  assert.match(mainSrc, /function unlockAudio\(\)/)
  assert.match(mainSrc, /if\(mode==='paused'\)\{.*unlockAudio\(\)/)
  assert.match(mainSrc, /\$\('apply'\)\.onclick=[\s\S]*unlockAudio\(\)/)
  assert.match(mainSrc, /addEventListener\('keydown',[\s\S]*unlockAudio\(\)/)
  assert.match(mainSrc, /addEventListener\('pointerdown',[\s\S]*unlockAudio\(\)/)
})
