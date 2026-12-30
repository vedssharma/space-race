import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { metal, box, mesh, batch } from './vehicle.js'
import { organicCanopyGeo } from './geoSculpt.js'

const { PI, sin, cos, abs, min, max, hypot, floor } = Math

function markShared(r) {
  if (!r) return r
  r.userData = Object.assign(r.userData || {}, { shared: true })
  return r
}

function ensureIndexed(g) {
  if (!g.index) {
    const count = g.attributes.position.count
    const idx = count > 65535 ? new Uint32Array(count) : new Uint16Array(count)
    for (let i = 0; i < count; i++) idx[i] = i
    g.setIndex(new T.BufferAttribute(idx, 1))
  }
  return g
}

const _facadeCache = new Map()
const _groundTexCache = new Map()
const _groundNormCache = new Map()
const _archetypeCache = new Map()
let _urbanTreeCache = null

function cityRng(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
}

function makeCanvasTex(w, h, paint, srgb = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(c)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace
  tex.anisotropy = 8
  return tex
}

function heightToNormalTex(heightCanvas, strength = 2.2) {
  const w = heightCanvas.width, h = heightCanvas.height
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data
  const outC = document.createElement('canvas')
  outC.width = w; outC.height = h
  const outCtx = outC.getContext('2d')
  const img = outCtx.createImageData(w, h)
  const dst = img.data
  const sample = (x, y) => {
    const wx = ((x % w) + w) % w
    const wy = ((y % h) + h) % h
    return src[(wy * w + wx) * 4] / 255
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength
      let nx = -dx, ny = dy, nz = 1
      const inv = 1 / Math.hypot(nx, ny, nz)
      const i = (y * w + x) * 4
      dst[i] = Math.round((nx * inv * 0.5 + 0.5) * 255)
      dst[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255)
      dst[i + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255)
      dst[i + 3] = 255
    }
  }
  outCtx.putImageData(img, 0, 0)
  const tex = new T.CanvasTexture(outC)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.colorSpace = T.NoColorSpace
  tex.anisotropy = 8
  return tex
}

/**
 * Generates paired albedo, emissive, roughness, and normal textures per city architectural variant.
 * Major cities expose 7 variants (0..6); San Francisco exposes 6 variants (0..5).
 */
export function cityFacadeSet(style = 'city_neon', variant = 0) {
  const mod = style === 'city_sf' ? 6 : 7
  const vKey = ((variant % mod) + mod) % mod
  const cacheKey = `${style}:${vKey}`
  const cached = _facadeCache.get(cacheKey)
  if (cached) return cached

  const isSF = style === 'city_sf'
  const seed = (style === 'city_neon' ? 110 : style === 'city_nyc' ? 220 : style === 'city_paris' ? 330 : 440) + vKey * 37
  const r = cityRng(seed)
  const w = 512, h = 512

  const albedoC = document.createElement('canvas')
  albedoC.width = w; albedoC.height = h
  const a = albedoC.getContext('2d')

  const emitC = isSF ? null : document.createElement('canvas')
  let e = null
  if (emitC) {
    emitC.width = w; emitC.height = h
    e = emitC.getContext('2d')
    e.fillStyle = '#000000'; e.fillRect(0, 0, w, h)
  }

  const roughC = document.createElement('canvas')
  roughC.width = w; roughC.height = h
  const rg = roughC.getContext('2d')
  rg.fillStyle = '#9a9a9a'; rg.fillRect(0, 0, w, h)

  const heightC = document.createElement('canvas')
  heightC.width = w; heightC.height = h
  const hc = heightC.getContext('2d')
  hc.fillStyle = '#b0b0b0'; hc.fillRect(0, 0, w, h)

  const winRect = (x, y, ww, wh, darkCol, litCol, roughHex, litChance, softGlow = true, depthHex = '#484848') => {
    a.fillStyle = darkCol; a.fillRect(x, y, ww, wh)
    rg.fillStyle = roughHex; rg.fillRect(x, y, ww, wh)
    hc.fillStyle = depthHex; hc.fillRect(x, y, ww, wh)
    if (r() < litChance) {
      a.fillStyle = litCol; a.fillRect(x, y, ww, wh)
      if (softGlow) {
        a.fillStyle = 'rgba(0,0,0,0.18)'; a.fillRect(x, y + wh * 0.60, ww, wh * 0.40)
        if (r() < 0.45) {
          a.fillStyle = 'rgba(20,24,32,0.34)'; a.fillRect(x, y, ww, wh * (0.22 + r() * 0.25))
        }
      }
      e.fillStyle = litCol; e.fillRect(x, y, ww, wh)
      if (softGlow && r() < 0.35) {
        e.fillStyle = 'rgba(0,0,0,0.32)'; e.fillRect(x, y + wh * 0.62, ww, wh * 0.38)
      }
    } else if (softGlow && r() < 0.35) {
      a.fillStyle = 'rgba(130,165,205,0.09)'; a.fillRect(x + 1, y + 1, ww - 2, wh * 0.42)
    }
  }

  let normalStrength = 2.1

  if (style === 'city_neon') {
    const v = variant % 7
    if (v === 0) {
      // Marunouchi / Roppongi dark glass curtain-wall high-rise
      normalStrength = 2.2
      a.fillStyle = '#1d2838'; a.fillRect(0, 0, w, h)
      const floorH = 32, bayW = 32
      for (let y = 0; y < h; y += floorH) {
        const mechFloor = y === 224 || y === 448
        a.fillStyle = mechFloor ? '#242e3e' : '#303e52'; a.fillRect(0, y, w, mechFloor ? floorH : 8)
        rg.fillStyle = '#b4b4b4'; rg.fillRect(0, y, w, mechFloor ? floorH : 8)
        hc.fillStyle = mechFloor ? '#969696' : '#d8d8d8'; hc.fillRect(0, y, w, mechFloor ? floorH : 8)
        if (mechFloor) {
          a.fillStyle = '#141b26'; hc.fillStyle = '#505050'
          for (let lx = 4; lx < w; lx += 8) { a.fillRect(lx, y + 5, 4, floorH - 10); hc.fillRect(lx, y + 5, 4, floorH - 10) }
          continue
        }
        const floorCluster = r() > 0.66 ? 0.54 : 0.17
        const floorTone = r() > 0.46 ? '#dfeaf5' : '#ffe3b3'
        for (let x = 0; x < w; x += bayW) {
          a.fillStyle = '#2d3a4d'; a.fillRect(x, y, 4, floorH)
          hc.fillStyle = '#e0e0e0'; hc.fillRect(x, y, 4, floorH)
          winRect(x + 4, y + 8, bayW - 5, floorH - 10, '#101926', r() > 0.36 ? floorTone : '#c4dcf2', '#222222', floorCluster, true, '#424242')
          a.fillStyle = '#212c3b'; a.fillRect(x + bayW * 0.5, y + 8, 1, floorH - 10)
        }
      }
    } else if (v === 1) {
      // Ceramic-tiled Japanese manshon apartment with recessed balconies & konbini base
      normalStrength = 2.6
      a.fillStyle = '#a0a5ad'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#d6d6d6'; rg.fillRect(0, 0, w, h)
      hc.fillStyle = '#c4c4c4'; hc.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 12) { a.fillStyle = 'rgba(72,78,86,0.28)'; a.fillRect(0, y, w, 1); hc.fillStyle = '#a2a2a2'; hc.fillRect(0, y, w, 1) }
      const floorH = 42, bayW = 42.6
      for (let y = 16; y < h - 56; y += floorH) {
        a.fillStyle = '#626872'; a.fillRect(0, y + 2, w, floorH - 12); hc.fillStyle = '#6e6e6e'; hc.fillRect(0, y + 2, w, floorH - 12)
        a.fillStyle = '#b4b9c0'; a.fillRect(0, y + floorH - 12, w, 12); hc.fillStyle = '#f2f2f2'; hc.fillRect(0, y + floorH - 12, w, 10)
        a.fillStyle = '#505661'; a.fillRect(0, y + floorH - 16, w, 3)
        for (let x = 8; x < w - 12; x += bayW) {
          a.fillStyle = '#8b9099'; a.fillRect(x - 6, y + 2, 4, floorH - 14)
          if (r() < 0.45) { a.fillStyle = '#d4d6d9'; a.fillRect(x + 26, y + floorH - 22, 9, 9) }
          winRect(x, y + 6, 24, 21, '#181e28', r() > 0.45 ? '#ffd79a' : '#eaf2f8', '#2b2b2b', 0.24, true, '#3b3b3b')
        }
      }
      a.fillStyle = '#40454f'; a.fillRect(0, h - 56, w, 56)
      for (let x = 24; x < w - 40; x += 128) {
        winRect(x, h - 42, 76, 36, '#141920', '#ffe4b5', '#282828', 0.78, false, '#444444')
        a.fillStyle = '#24805c'; a.fillRect(x - 2, h - 48, 80, 3)
        a.fillStyle = '#d96926'; a.fillRect(x - 2, h - 45, 80, 3)
        e.fillStyle = '#24805c'; e.fillRect(x - 2, h - 48, 80, 2)
      }
    } else if (v === 2) {
      // Shinjuku dark granite & steel corporate tower
      normalStrength = 2.4
      a.fillStyle = '#2b303a'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#bababa'; rg.fillRect(0, 0, w, h)
      hc.fillStyle = '#a4a4a4'; hc.fillRect(0, 0, w, h)
      const pierW = 64, floorH = 28
      for (let x = 0; x < w; x += pierW) {
        a.fillStyle = '#434a59'; a.fillRect(x, 0, 14, h)
        hc.fillStyle = '#eaeaea'; hc.fillRect(x, 0, 14, h)
      }
      for (let y = 0; y < h - 48; y += floorH) {
        a.fillStyle = '#333945'; a.fillRect(0, y, w, 7)
        for (let x = 14; x < w; x += pierW) {
          for (let sub = 0; sub < 2; sub++) {
            winRect(x + sub * 24 + 2, y + 8, 21, floorH - 10, '#141b26', r() > 0.48 ? '#e6eff7' : '#ffdda6', '#242424', 0.25, true, '#3e3e3e')
          }
        }
      }
      a.fillStyle = '#20242e'; a.fillRect(0, h - 48, w, 48)
      for (let x = 18; x < w; x += 128) winRect(x, h - 34, 46, 30, '#10141a', '#ffd596', '#262626', 0.65, false, '#404040')
    } else if (v === 3) {
      // Shinjuku/Shibuya narrow zakkyo block with vertical kanban signs
      normalStrength = 2.5
      a.fillStyle = '#5c616c'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#cacaca'; rg.fillRect(0, 0, w, h)
      const floorH = 34, bayW = 36
      for (let y = 12; y < h - 64; y += floorH) {
        a.fillStyle = '#444954'; a.fillRect(0, y, w, 6)
        for (let x = 12; x < w - 102; x += bayW) {
          winRect(x, y + 7, 26, floorH - 11, '#181e28', r() > 0.46 ? '#e8f1fa' : '#ffd99c', '#2b2b2b', 0.28, true, '#424242')
        }
      }
      const signPal = [['#c23030', '#f7f4ed'], ['#1e56a0', '#f2f6fa'], ['#262c36', '#f2bf58'], ['#f2eee4', '#b82a2a']]
      for (const [sx, sy, sh] of [[w - 92, 128, 224], [w - 48, 84, 286]]) {
        const [sBg, sFg] = signPal[floor(r() * signPal.length)]
        a.fillStyle = '#181b22'; a.fillRect(sx - 3, sy - 4, 34, sh + 8)
        a.fillStyle = sBg; a.fillRect(sx, sy, 28, sh)
        e.fillStyle = sBg; e.fillRect(sx, sy, 28, sh)
        a.fillStyle = sFg; e.fillStyle = sFg
        for (let ky = sy + 14; ky < sy + sh - 18; ky += 32) {
          a.fillRect(sx + 6, ky, 16, 4); e.fillRect(sx + 6, ky, 16, 4)
          a.fillRect(sx + 12, ky, 4, 20); e.fillRect(sx + 12, ky, 4, 20)
          a.fillRect(sx + 7, ky + 9, 14, 3); e.fillRect(sx + 7, ky + 9, 14, 3)
        }
      }
      e.fillStyle = 'rgba(0,0,0,0.22)'; e.fillRect(w - 98, 76, 94, 310)
      a.fillStyle = '#252932'; a.fillRect(0, h - 64, w, 64)
      for (let x = 16; x < w - 24; x += 82) winRect(x, h - 48, 64, 42, '#141820', r() > 0.4 ? '#ffe2ad' : '#e6f2fa', '#242424', 0.85, false, '#404040')
    } else if (v === 4) {
      // Silver-alucobond & horizontal sun-louver modern tower (Roppongi/Shibuya)
      normalStrength = 2.3
      a.fillStyle = '#8b95a3'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#848484'; rg.fillRect(0, 0, w, h)
      const floorH = 28
      for (let y = 0; y < h; y += floorH) {
        a.fillStyle = '#aeb8c4'; a.fillRect(0, y, w, 10)
        hc.fillStyle = '#ececec'; hc.fillRect(0, y, w, 10)
        a.fillStyle = '#6c7785'; a.fillRect(0, y + 10, w, 3)
        for (let x = 0; x < w; x += 42.6) {
          winRect(x + 2, y + 13, 38, floorH - 14, '#1b2c40', r() > 0.5 ? '#e4f0fc' : '#ffe3b8', '#222222', 0.22, true, '#444444')
        }
      }
    } else if (v === 5) {
      // Shibuya terraced department store with backlit media panels & wide glazing
      normalStrength = 2.1
      a.fillStyle = '#484d59'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#b0b0b0'; rg.fillRect(0, 0, w, h)
      for (let y = 0; y < h - 88; y += 64) {
        a.fillStyle = '#636a78'; a.fillRect(0, y, w, 14)
        for (let x = 16; x < w - 32; x += 96) {
          winRect(x, y + 18, 76, 40, '#18202c', r() > 0.4 ? '#fff0d4' : '#d6ebff', '#282828', 0.45, false, '#404040')
        }
      }
      // Two crisp billboard media rectangles
      a.fillStyle = '#1b4f8c'; a.fillRect(36, 120, 176, 86)
      e.fillStyle = '#2569ba'; e.fillRect(40, 124, 168, 78)
      a.fillStyle = '#f4f7fa'; e.fillStyle = '#f4f7fa'
      a.fillRect(58, 146, 118, 12); e.fillRect(58, 146, 118, 12)
      a.fillRect(58, 168, 84, 8); e.fillRect(58, 168, 84, 8)
      a.fillStyle = '#b32d3b'; a.fillRect(280, 240, 184, 78)
      e.fillStyle = '#c43746'; e.fillRect(284, 244, 176, 70)
      a.fillStyle = '#ffe5b0'; e.fillStyle = '#ffe5b0'
      a.fillRect(306, 268, 128, 12); e.fillRect(306, 268, 128, 12)
      // Bright retail ground floor
      a.fillStyle = '#262b35'; a.fillRect(0, h - 88, w, 88)
      for (let x = 14; x < w - 20; x += 122) winRect(x, h - 72, 102, 66, '#141820', '#ffe8be', '#202020', 0.92, false, '#404040')
    } else {
      // Warm taupe/charcoal architectural concrete office tower with narrow vertical ribbon windows
      normalStrength = 2.6
      a.fillStyle = '#7c766e'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#d4d4d4'; rg.fillRect(0, 0, w, h)
      hc.fillStyle = '#d0d0d0'; hc.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 32) {
        a.fillStyle = 'rgba(40,38,34,0.22)'; a.fillRect(0, y, w, 2)
      }
      for (let x = 10; x < w; x += 32) {
        for (let y = 8; y < h - 48; y += 32) {
          winRect(x, y, 16, 22, '#1d222b', r() > 0.5 ? '#ffe0a8' : '#e4eef7', '#262626', 0.28, true, '#3e3e3e')
        }
      }
      a.fillStyle = '#47433e'; a.fillRect(0, h - 48, w, 48)
    }
  } else if (style === 'city_nyc') {
    const v = variant % 7
    if (v === 0) {
      // Midtown reflective blue-charcoal diagrid glass supertall
      normalStrength = 2.0
      a.fillStyle = '#233042'; a.fillRect(0, 0, w, h)
      const floorH = 26, bayW = 28
      for (let y = 0; y < h; y += floorH) {
        const mech = y === 234 || y === 468
        a.fillStyle = mech ? '#2a3444' : '#3d4d63'; a.fillRect(0, y, w, mech ? floorH : 6)
        hc.fillStyle = mech ? '#848484' : '#d6d6d6'; hc.fillRect(0, y, w, mech ? floorH : 6)
        if (mech) {
          a.fillStyle = '#141a24'; for (let lx = 0; lx < w; lx += 6) a.fillRect(lx, y + 4, 2, floorH - 8)
          continue
        }
        const floorRate = r() > 0.68 ? 0.52 : 0.20
        for (let x = 0; x < w; x += bayW) {
          a.fillStyle = '#495970'; a.fillRect(x, y, 3, floorH)
          winRect(x + 3, y + 6, bayW - 4, floorH - 7, '#182638', r() > 0.45 ? '#ffe1ab' : '#dcebf7', '#1c1c1c', floorRate, true, '#444444')
        }
      }
      a.strokeStyle = 'rgba(84,102,126,0.34)'; a.lineWidth = 3
      for (let k = -w; k < w * 2; k += 256) {
        a.beginPath(); a.moveTo(k, 0); a.lineTo(k + 256, h); a.stroke()
        a.beginPath(); a.moveTo(k + 256, 0); a.lineTo(k, h); a.stroke()
      }
    } else if (v === 1) {
      // Art Deco Indiana limestone setback skyscraper
      normalStrength = 2.6
      a.fillStyle = '#b0a697'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#dadada'; rg.fillRect(0, 0, w, h)
      const pierW = 64, floorH = 26
      for (let x = 0; x < w; x += pierW) {
        a.fillStyle = '#c8bfb0'; a.fillRect(x, 0, 12, h)
        a.fillStyle = '#867e70'; a.fillRect(x + 12, 0, 4, h)
        hc.fillStyle = '#efefef'; hc.fillRect(x, 0, 12, h)
      }
      for (let y = 0; y < h - 56; y += floorH) {
        a.fillStyle = '#534f49'; a.fillRect(0, y, w, 6)
        for (let x = 16; x < w; x += pierW) {
          for (let sub = 0; sub < 3; sub++) {
            winRect(x + sub * 15 + 1, y + 6, 12, floorH - 8, '#171d26', r() > 0.38 ? '#ffe0a3' : '#e6eef7', '#2c2c2c', 0.24, true, '#3c3c3c')
          }
        }
      }
      a.fillStyle = '#524e48'; a.fillRect(0, h - 56, w, 56)
      for (let x = 22; x < w; x += pierW * 2) {
        a.fillStyle = '#8c7853'; a.fillRect(x - 3, h - 43, 38, 40)
        winRect(x, h - 40, 32, 36, '#15181e', '#ffc978', '#2a2a2a', 0.78, false, '#404040')
      }
    } else if (v === 2) {
      // Pre-war Manhattan red-brick apartment + wrought-iron fire escapes
      normalStrength = 2.8
      a.fillStyle = '#7b4333'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#dfdfdf'; rg.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 8) { a.fillStyle = y % 16 ? '#6b3729' : '#854b3b'; a.fillRect(0, y, w, 2) }
      const bayW = 42.6, floorH = 38
      for (let y = 18; y < h - 52; y += floorH) {
        for (let x = 10; x < w - 16; x += bayW) {
          a.fillStyle = '#cabfa9'; a.fillRect(x - 3, y - 5, 26, 5); a.fillRect(x - 3, y + 24, 26, 4)
          hc.fillStyle = '#ebebeb'; hc.fillRect(x - 3, y - 5, 26, 5); hc.fillRect(x - 3, y + 24, 26, 4)
          winRect(x, y, 20, 24, '#151820', r() > 0.3 ? '#ffd68c' : '#ffe8ba', '#2e2e2e', 0.28, true, '#3e3e3e')
        }
      }
      for (const fx of [92, 348]) {
        for (let y = 52; y < h - 52; y += floorH) {
          a.fillStyle = '#181a1e'; hc.fillStyle = '#f2f2f2'
          a.fillRect(fx, y + 2, 74, 3); a.fillRect(fx, y - 10, 74, 2)
          for (let bx = fx; bx <= fx + 72; bx += 6) a.fillRect(bx, y - 10, 2, 13)
          a.strokeStyle = '#181a1e'; a.lineWidth = 3
          a.beginPath()
          if ((Math.floor(y / floorH) % 2) === 0) { a.moveTo(fx + 10, y + 4); a.lineTo(fx + 58, y + floorH - 8) }
          else { a.moveTo(fx + 58, y + 4); a.lineTo(fx + 10, y + floorH - 8) }
          a.stroke()
        }
      }
      a.fillStyle = '#47413c'; a.fillRect(0, h - 52, w, 52)
    } else if (v === 3) {
      // Mid-century International Style dark bronze / smoked glass slab
      normalStrength = 2.1
      a.fillStyle = '#2d2729'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#9a9a9a'; rg.fillRect(0, 0, w, h)
      const pierW = 42.6, floorH = 26
      for (let x = 0; x < w; x += pierW) { a.fillStyle = '#57483d'; a.fillRect(x, 0, 5, h); hc.fillStyle = '#e8e8e8'; hc.fillRect(x, 0, 5, h) }
      for (let y = 0; y < h - 44; y += floorH) {
        a.fillStyle = '#3b322c'; a.fillRect(0, y, w, 5)
        const floorBusy = r() > 0.64 ? 0.50 : 0.17
        for (let x = 5; x < w; x += pierW) winRect(x + 2, y + 6, pierW - 6, floorH - 8, '#171a20', r() > 0.42 ? '#ffe0a8' : '#dde8f2', '#222222', floorBusy, true, '#404040')
      }
      a.fillStyle = '#18181b'; a.fillRect(0, h - 44, w, 44)
    } else if (v === 4) {
      // Classic Manhattan Brownstone townhouse facade
      normalStrength = 2.7
      a.fillStyle = '#6c5144'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#dcdcdc'; rg.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 20) { a.fillStyle = 'rgba(30,22,18,0.18)'; a.fillRect(0, y, w, 2) }
      // Deep upper cornice trim
      a.fillStyle = '#47342b'; a.fillRect(0, 0, w, 34)
      hc.fillStyle = '#f5f5f5'; hc.fillRect(0, 0, w, 30)
      for (let y = 62; y < h - 80; y += 84) {
        for (let x = 34; x < w - 40; x += 116) {
          a.fillStyle = '#8b6a5a'; a.fillRect(x - 6, y - 10, 68, 10)
          a.fillStyle = '#4f3a30'; a.fillRect(x - 4, y + 54, 64, 6)
          winRect(x, y, 56, 54, '#161920', r() > 0.35 ? '#ffd994' : '#ffe8c0', '#2b2b2b', 0.34, true, '#3e3e3e')
          a.fillStyle = '#d4cabd'; a.fillRect(x, y + 26, 56, 3)
        }
      }
      a.fillStyle = '#543e34'; a.fillRect(0, h - 80, w, 80)
    } else if (v === 5) {
      // SoHo / Tribeca cast-iron loft facade (pale cream pilasters & tall arched windows)
      normalStrength = 2.6
      a.fillStyle = '#d1cbbd'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#c4c4c4'; rg.fillRect(0, 0, w, h)
      for (let x = 0; x < w; x += 85.3) {
        a.fillStyle = '#e3dfd3'; a.fillRect(x, 0, 18, h)
        hc.fillStyle = '#efefef'; hc.fillRect(x, 0, 18, h)
      }
      for (let y = 16; y < h - 72; y += 88) {
        a.fillStyle = '#b9b2a2'; a.fillRect(0, y - 6, w, 8)
        for (let x = 22; x < w - 20; x += 85.3) {
          winRect(x, y + 8, 56, 62, '#1c2430', r() > 0.4 ? '#ffe0aa' : '#e6eff8', '#222222', 0.32, true, '#3c3c3c')
          a.beginPath(); a.arc(x + 28, y + 10, 28, PI, 0); a.fillStyle = '#1c2430'; a.fill()
          a.fillStyle = '#2d323b'; a.fillRect(x + 27, y - 16, 2, 86)
        }
      }
      a.fillStyle = '#4a4a4e'; a.fillRect(0, h - 72, w, 72)
    } else {
      // Modern sleek silver-grey reflective Hudson Yards / Billionaires' Row glass tower
      normalStrength = 1.9
      a.fillStyle = '#6c7c8f'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#686868'; rg.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 24) {
        a.fillStyle = '#9aa8b8'; a.fillRect(0, y, w, 4)
        for (let x = 0; x < w; x += 32) {
          winRect(x + 2, y + 4, 28, 19, '#39526c', r() > 0.4 ? '#ffe7bf' : '#e6f3ff', '#1a1a1a', 0.20, true, '#484848')
        }
      }
    }
  } else if (style === 'city_paris') {
    const v = variant % 7
    normalStrength = 2.6
    const roofH = 124
    const mansardCols = [
      ['#333f4e', '#455466'], ['#2d3642', '#3c4859'], ['#3a4452', '#4c5a6c'],
      ['#303843', '#414c5b'], ['#3e4856', '#526072'], ['#2c343f', '#3b4654'], ['#37414f', '#485668']
    ]
    const [mDark, mLight] = mansardCols[v]
    const mg = a.createLinearGradient(0, 0, 0, roofH)
    mg.addColorStop(0, mDark); mg.addColorStop(0.55, mLight); mg.addColorStop(1, mDark)
    a.fillStyle = mg; a.fillRect(0, 0, w, roofH)
    rg.fillStyle = '#8e8e8e'; rg.fillRect(0, 0, w, roofH)
    for (let x = 0; x < w; x += 24) { a.fillStyle = '#5e6b7f'; a.fillRect(x, 0, 2, roofH); a.fillStyle = '#222832'; a.fillRect(x + 2, 0, 2, roofH); hc.fillStyle = '#e0e0e0'; hc.fillRect(x, 0, 3, roofH) }
    for (let x = 22; x < w; x += 64) {
      a.fillStyle = '#d8ceba'; a.fillRect(x - 3, 38, 26, 44)
      a.beginPath(); a.arc(x + 10, 38, 13, PI, 0); a.fillStyle = '#536073'; a.fill()
      winRect(x + 1, 44, 18, 34, '#1f2530', '#ffd588', '#2a2a2a', 0.25, false, '#404040')
    }
    const stones = ['#e6dcc8', '#d9cab0', '#eae2d3', '#dfd4c0', '#dfd2ca', '#d6d0c4', '#e3d6b8']
    const shutters = ['#b8b3a8', '#8d9ba8', '#9aa69a', '#c2bcb2', '#9eaab5', '#b4aca2', '#a89f92']
    const baseStone = stones[v], shutterCol = shutters[v]
    a.fillStyle = '#f2eadb'; a.fillRect(0, roofH, w, 12)
    a.fillStyle = baseStone; a.fillRect(0, roofH + 12, w, h - roofH - 12)
    rg.fillStyle = '#e2e2e2'; rg.fillRect(0, roofH, w, h - roofH)
    for (let y = roofH + 22; y < h; y += 16) { a.fillStyle = 'rgba(105,94,76,0.18)'; a.fillRect(0, y, w, 2); hc.fillStyle = '#9e9e9e'; hc.fillRect(0, y, w, 1) }
    const cols = v === 3 ? 6 : 8, rows = 5, rowTop = roofH + 26, rowH = 62
    for (let row = 0; row < rows; row++) {
      const wy = rowTop + row * rowH
      for (let col = 0; col < cols; col++) {
        const wx = 14 + col * (w / cols)
        a.fillStyle = '#f4eee2'; a.fillRect(wx - 4, wy - 5, 40, 5)
        a.fillStyle = shutterCol; a.fillRect(wx - 6, wy + 1, 5, 45); a.fillRect(wx + 33, wy + 1, 5, 45)
        winRect(wx + 2, wy + 2, 28, 42, '#283340', '#ffd78a', '#262626', 0.17, false, '#383838')
        a.fillStyle = '#eee8db'; a.fillRect(wx + 15, wy + 2, 2, 42)
      }
      if (row === 1 || row === 3) {
        a.fillStyle = '#ece4d4'; a.fillRect(0, wy + 46, w, 5)
        a.fillStyle = '#1b1f26'; a.fillRect(0, wy + 33, w, 3); a.fillRect(0, wy + 45, w, 3)
        for (let bx = 0; bx < w; bx += 7) a.fillRect(bx, wy + 33, 2, 14)
      }
    }
    a.fillStyle = '#c8bca7'; a.fillRect(0, h - 82, w, 82)
    const awnings = ['#6e242c', '#1e4633', '#223552', '#7a5e3b', '#5e2438', '#243c4a', '#2e4a38']
    const awning = awnings[v]
    for (let col = 0; col < cols; col += 2) {
      const wx = 16 + col * (w / cols)
      winRect(wx, h - 58, 56, 52, '#1f242c', '#ffcf7a', '#262626', v % 2 ? 0.68 : 0.45, false, '#3c3c3c')
      a.fillStyle = awning; a.fillRect(wx - 4, h - 70, 64, 14)
      a.fillStyle = '#e8dfd0'; a.fillRect(wx - 4, h - 58, 64, 2)
    }
  } else {
    // city_sf: 0-1 Financial District; 2 Queen Anne Victorian; 3 Italianate; 4 Edwardian; 5 Marina stucco
    const v = variant % 6
    if (v < 2) {
      normalStrength = 2.1
      const isGranite = v === 1
      a.fillStyle = isGranite ? '#7a6357' : '#58748f'; a.fillRect(0, 0, w, h)
      rg.fillStyle = isGranite ? '#c4c4c4' : '#4a4a4a'; rg.fillRect(0, 0, w, h)
      for (let x = 0; x < w; x += 32) { a.fillStyle = isGranite ? '#91786b' : '#c0c8d0'; a.fillRect(x, 0, 7, h); hc.fillStyle = '#e6e6e6'; hc.fillRect(x, 0, 7, h) }
      for (let y = 0; y < h; y += 26) {
        a.fillStyle = isGranite ? '#685449' : '#96a5b4'; a.fillRect(0, y, w, 6)
        for (let x = 7; x < w; x += 32) {
          a.fillStyle = isGranite ? '#2c3d4f' : '#2b4a68'; a.fillRect(x, y + 6, 24, 19)
          a.fillStyle = 'rgba(215,235,252,0.32)'; a.fillRect(x + 2, y + 8, 18, 5)
        }
      }
    } else if (v === 2 || v === 3) {
      // Victorian / Italianate horizontal clapboard townhouse
      normalStrength = 2.4
      const siding = v === 2 ? '#c97e68' : '#73988e'
      const trim = '#f2ede2'
      a.fillStyle = siding; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#d4d4d4'; rg.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 10) { a.fillStyle = 'rgba(25,20,18,0.12)'; a.fillRect(0, y, w, 2); hc.fillStyle = '#9a9a9a'; hc.fillRect(0, y, w, 2) }
      a.fillStyle = trim; a.fillRect(0, 0, w, 28)
      for (let x = 14; x < w; x += 28) { a.fillStyle = '#dfd7c8'; a.fillRect(x, 12, 8, 18) }
      for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) {
        const wx = 26 + col * 122, wy = 56 + row * 124
        a.fillStyle = trim; a.fillRect(wx - 10, wy - 10, 88, 102)
        a.fillStyle = '#243545'; a.fillRect(wx, wy, 68, 82)
        hc.fillStyle = '#4a4a4a'; hc.fillRect(wx, wy, 68, 82)
        rg.fillStyle = '#2a2a2a'; rg.fillRect(wx, wy, 68, 82)
        a.fillStyle = trim; a.fillRect(wx, wy + 38, 68, 5); a.fillRect(wx + 32, wy, 4, 82)
      }
      a.fillStyle = '#b4b2aa'; a.fillRect(0, h - 68, w, 68)
      a.fillStyle = '#4f4f4b'; a.fillRect(190, h - 54, 132, 54)
    } else if (v === 4) {
      // Edwardian warm cream stucco apartment with bay-window grid
      normalStrength = 2.3
      a.fillStyle = '#dfd4be'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#d8d8d8'; rg.fillRect(0, 0, w, h)
      a.fillStyle = '#c8bca6'; a.fillRect(0, 0, w, 24)
      for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
        const wx = 28 + col * 122, wy = 46 + row * 102
        a.fillStyle = '#efe9dc'; a.fillRect(wx - 8, wy - 6, 84, 80)
        a.fillStyle = '#2b3e4f'; a.fillRect(wx, wy, 68, 68)
        hc.fillStyle = '#4a4a4a'; hc.fillRect(wx, wy, 68, 68)
        a.fillStyle = '#efe9dc'; a.fillRect(wx + 32, wy, 4, 68); a.fillRect(wx, wy + 32, 68, 4)
      }
      a.fillStyle = '#9c968d'; a.fillRect(0, h - 58, w, 58)
    } else {
      // Mediterranean / Marina stucco villa with arched windows
      normalStrength = 2.2
      a.fillStyle = '#e5d5bc'; a.fillRect(0, 0, w, h)
      rg.fillStyle = '#e0e0e0'; rg.fillRect(0, 0, w, h)
      a.fillStyle = '#a8523b'; a.fillRect(0, 0, w, 22)
      for (let row = 0; row < 2; row++) for (let col = 0; col < 3; col++) {
        const wx = 52 + col * 156, wy = 88 + row * 168
        a.fillStyle = '#293a48'; a.fillRect(wx, wy, 72, 108)
        a.beginPath(); a.arc(wx + 36, wy, 36, PI, 0); a.fill()
        a.fillStyle = '#f2eae0'; a.fillRect(wx + 34, wy - 34, 4, 142); a.fillRect(wx, wy + 52, 72, 4)
      }
      a.fillStyle = '#b8a993'; a.fillRect(0, h - 52, w, 52)
    }
  }

  const map = markShared(new T.CanvasTexture(albedoC))
  map.wrapS = map.wrapT = T.RepeatWrapping; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8
  const emissiveMap = emitC ? markShared(new T.CanvasTexture(emitC)) : null
  if (emissiveMap) {
    emissiveMap.wrapS = emissiveMap.wrapT = T.RepeatWrapping; emissiveMap.colorSpace = T.SRGBColorSpace; emissiveMap.anisotropy = 8
  }
  const roughnessMap = markShared(new T.CanvasTexture(roughC))
  roughnessMap.wrapS = roughnessMap.wrapT = T.RepeatWrapping; roughnessMap.colorSpace = T.NoColorSpace; roughnessMap.anisotropy = 8
  const normalMap = markShared(heightToNormalTex(heightC, normalStrength))
  const out = { map, emissiveMap, roughnessMap, normalMap }
  _facadeCache.set(cacheKey, out)
  return out
}

export function cityGroundTexture(style = 'city_neon') {
  const cached = _groundTexCache.get(style)
  if (cached) return cached
  const tex = markShared(makeCanvasTex(512, 512, (ctx, w, h) => {
    const pal = style === 'city_paris'
      ? { block: '#696259', paver: '#7c756b', road: '#303338', curb: '#8e8679', line: '#bcb5a8' }
      : style === 'city_nyc'
      ? { block: '#42454e', paver: '#50545f', road: '#22252b', curb: '#6d727c', line: '#9e884f' }
      : { block: '#333944', paver: '#414957', road: '#1a1e26', curb: '#5e6675', line: '#929eb0' }
    ctx.fillStyle = pal.block; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = pal.paver
    for (const [bx, by] of [[52, 52], [292, 52], [52, 292], [292, 292]]) {
      ctx.fillRect(bx, by, 168, 168)
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2
      for (let g = 28; g < 168; g += 28) {
        ctx.beginPath(); ctx.moveTo(bx + g, by); ctx.lineTo(bx + g, by + 168); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(bx, by + g); ctx.lineTo(bx + 168, by + g); ctx.stroke()
      }
      ctx.strokeStyle = pal.curb; ctx.lineWidth = 9; ctx.strokeRect(bx, by, 168, 168)
    }
    ctx.fillStyle = pal.road
    ctx.fillRect(0, 0, 44, h); ctx.fillRect(236, 0, 40, h); ctx.fillRect(468, 0, 44, h)
    ctx.fillRect(0, 0, w, 44); ctx.fillRect(0, 236, w, 40); ctx.fillRect(0, 468, w, 44)
    ctx.fillStyle = pal.line
    for (let p = 52; p < h - 48; p += 28) {
      if (p > 224 && p < 280) continue
      ctx.fillRect(255, p, 3, 14); ctx.fillRect(p, 255, 14, 3)
    }
    ctx.fillStyle = style === 'city_paris' ? '#c8c2b6' : '#c6cbd4'
    for (let k = 0; k < 5; k++) {
      ctx.fillRect(241 + k * 7, 36, 3, 9); ctx.fillRect(241 + k * 7, 227, 3, 9)
      ctx.fillRect(35, 241 + k * 7, 9, 3); ctx.fillRect(227, 241 + k * 7, 9, 3)
    }
  }))
  _groundTexCache.set(style, tex)
  return tex
}

export function cityGroundNormalTexture(style = 'city_neon') {
  const cached = _groundNormCache.get(style)
  if (cached) return cached
  const c = document.createElement('canvas'); c.width = 512; c.height = 512
  const ctx = c.getContext('2d'); ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 512, 512)
  for (const [bx, by] of [[52, 52], [292, 52], [52, 292], [292, 292]]) {
    ctx.fillStyle = '#d4d4d4'; ctx.fillRect(bx, by, 168, 168)
    ctx.strokeStyle = '#9a9a9a'; ctx.lineWidth = 2
    for (let g = 28; g < 168; g += 28) {
      ctx.beginPath(); ctx.moveTo(bx + g, by); ctx.lineTo(bx + g, by + 168); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(bx, by + g); ctx.lineTo(bx + 168, by + g); ctx.stroke()
    }
    ctx.strokeStyle = '#f0f0f0'; ctx.lineWidth = 8; ctx.strokeRect(bx, by, 168, 168)
  }
  const tex = markShared(heightToNormalTex(c, style === 'city_paris' ? 2.4 : 1.8))
  _groundNormCache.set(style, tex)
  return tex
}

function mergeCityParts(parts) {
  const geos = []
  const mat = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), pVec = new T.Vector3(), sVec = new T.Vector3()
  for (const p of parts) {
    const g = ensureIndexed(p.geo.clone())
    e.set(p.rx || 0, p.ry || 0, p.rz || 0); q.setFromEuler(e)
    pVec.set(p.x || 0, p.y || 0, p.z || 0); sVec.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1)
    mat.compose(pVec, q, sVec); g.applyMatrix4(mat)
    if (!g.attributes.normal) g.computeVertexNormals()
    const count = g.attributes.position.count
    if (!g.attributes.uv) g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(count * 2), 2))
    else if (p.uvRect) {
      const [u0, v0, u1, v1] = p.uvRect, uv = g.attributes.uv
      for (let i = 0; i < count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0))
    } else if (p.uvScale) {
      const [su, sv] = p.uvScale, uv = g.attributes.uv
      for (let i = 0; i < count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv)
    }
    const colArr = new Float32Array(count * 3)
    const [r, gr, b] = p.color || [1, 1, 1]
    for (let i = 0; i < count; i++) { colArr[i * 3] = r; colArr[i * 3 + 1] = gr; colArr[i * 3 + 2] = b }
    g.setAttribute('color', new T.Float32BufferAttribute(colArr, 3))
    geos.push(g)
    if (p.dispose !== false) p.geo.dispose()
  }
  const merged = mergeGeometries(geos, false)
  for (const g of geos) g.dispose()
  return merged
}

function cityArchetypeGeometry(style, variant) {
  const mod = style === 'city_sf' ? 6 : 7
  const v = ((variant % mod) + mod) % mod
  const key = `${style}:${v}`
  const cached = _archetypeCache.get(key)
  if (cached) return cached
  const built = buildCityArchetypeGeometry(style, v)
  markShared(built)
  _archetypeCache.set(key, built)
  return built
}

function buildCityArchetypeGeometry(style, v) {
  if (style === 'city_neon') {
    if (v === 0) return mergeCityParts([
      { geo: new T.BoxGeometry(10.2, 42, 9.2), y: 21, uvScale: [1, 3.2], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(10.6, 0.9, 9.6), y: 42.1, uvRect: [0.02, 0.45, 0.14, 0.55], color: [0.42, 0.46, 0.54] },
      { geo: new T.BoxGeometry(7.2, 4.6, 6.4), y: 44.3, uvScale: [0.6, 0.3], color: [0.76, 0.80, 0.86] },
      { geo: new T.CylinderGeometry(0.14, 0.25, 7.2, 6), x: -2.2, y: 50.0, z: -1.5, uvRect: [0.02, 0.46, 0.06, 0.5], color: [0.8, 0.84, 0.9] },
      { geo: new T.CylinderGeometry(0.10, 0.18, 5.2, 6), x: 0.2, y: 49.0, z: 1.8, uvRect: [0.02, 0.46, 0.06, 0.5], color: [0.75, 0.8, 0.86] }
    ])
    if (v === 1) return mergeCityParts([
      { geo: new T.BoxGeometry(13.5, 22, 9.5), y: 11, uvScale: [1.2, 1.5], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(14.0, 0.9, 10.0), y: 22.3, uvRect: [0.02, 0.44, 0.12, 0.5], color: [0.74, 0.77, 0.82] },
      { geo: new T.BoxGeometry(4.4, 3.0, 3.6), x: -2.8, y: 24.1, uvRect: [0.02, 0.44, 0.12, 0.5], color: [0.65, 0.68, 0.74] },
      { geo: new T.CylinderGeometry(1.15, 1.15, 2.3, 10), x: 3.6, y: 23.9, uvRect: [0.02, 0.44, 0.12, 0.5], color: [0.84, 0.86, 0.90] }
    ])
    if (v === 2) return mergeCityParts([
      { geo: new T.BoxGeometry(12.6, 9, 12.6), y: 4.5, uvRect: [0, 0, 1, 0.24], color: [0.95, 0.96, 1] },
      { geo: new T.BoxGeometry(10.5, 27, 10.5), y: 22.5, uvScale: [1, 2.2], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(8.2, 8.5, 8.2), y: 40.2, uvScale: [0.8, 0.7], color: [0.9, 0.92, 0.96] }
    ])
    if (v === 3) return mergeCityParts([
      { geo: new T.BoxGeometry(11.5, 25, 10.5), y: 12.5, uvScale: [1, 1.7], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(12.3, 0.75, 11.3), y: 4.8, uvRect: [0.02, 0.1, 0.2, 0.18], color: [0.34, 0.37, 0.44] },
      { geo: new T.BoxGeometry(0.45, 13.5, 1.4), x: 6.1, y: 14.0, z: 3.4, uvRect: [0.90, 0.16, 0.98, 0.78], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(7.2, 3.4, 1.4), y: 27.0, z: 2.2, uvRect: [0.02, 0.45, 0.15, 0.52], color: [0.28, 0.32, 0.38] }
    ])
    if (v === 4) return mergeCityParts([
      // Octagonal / rounded-corner modern glass tower with horizontal louver bands
      { geo: new T.CylinderGeometry(6.1, 6.4, 38, 8), y: 19, ry: PI / 8, uvScale: [1.8, 2.8], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(6.5, 6.5, 0.9, 8), y: 14, ry: PI / 8, uvRect: [0.02, 0.04, 0.2, 0.1], color: [0.74, 0.78, 0.84] },
      { geo: new T.CylinderGeometry(6.4, 6.4, 0.9, 8), y: 27, ry: PI / 8, uvRect: [0.02, 0.04, 0.2, 0.1], color: [0.74, 0.78, 0.84] },
      { geo: new T.CylinderGeometry(4.4, 5.4, 5.0, 8), y: 40.5, ry: PI / 8, uvScale: [1.2, 0.4], color: [0.85, 0.88, 0.94] }
    ])
    if (v === 5) return mergeCityParts([
      // Wide terraced Shibuya commercial podium + recessed upper office + rooftop sign frame
      { geo: new T.BoxGeometry(16.0, 12, 13.0), y: 6, uvRect: [0, 0, 1, 0.55], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(12.2, 16, 9.6), x: -1.2, y: 20, uvRect: [0, 0.4, 1, 1], color: [0.95, 0.96, 1] },
      { geo: new T.BoxGeometry(8.2, 3.6, 1.2), x: -1.2, y: 29.8, z: 3.4, uvRect: [0.1, 0.55, 0.42, 0.72], color: [1, 1, 1] }
    ])
    // v === 6: Slanted diagonal-roof Shinjuku architectural concrete tower
    return mergeCityParts([
      { geo: new T.BoxGeometry(10.8, 30, 10.2), y: 15, uvScale: [1.1, 2.2], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(0.1, 7.6, 8.5, 4), y: 34.2, ry: PI / 4, sx: 1.0, sz: 0.95, uvScale: [0.6, 0.5], color: [0.82, 0.80, 0.78] }
    ])
  }

  if (style === 'city_nyc') {
    if (v === 0) return mergeCityParts([
      { geo: new T.BoxGeometry(11.6, 48, 11.6), y: 24, uvScale: [1, 3.2], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(8.6, 5.5, 8.6), y: 50.6, uvRect: [0.02, 0.22, 0.5, 0.45], color: [0.76, 0.80, 0.88] },
      { geo: new T.CylinderGeometry(0.16, 0.48, 10.5, 6), y: 58.4, uvRect: [0.02, 0.44, 0.08, 0.5], color: [0.78, 0.82, 0.88] }
    ])
    if (v === 1) return mergeCityParts([
      { geo: new T.BoxGeometry(14.2, 12, 12.6), y: 6, uvRect: [0, 0, 1, 0.3], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(11.4, 24, 10.2), y: 24, uvScale: [0.95, 2.0], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(8.4, 10, 7.6), y: 41, uvScale: [0.75, 0.9], color: [0.96, 0.96, 0.98] },
      { geo: new T.BoxGeometry(5.6, 5.5, 5.2), y: 48.6, uvScale: [0.55, 0.55], color: [0.92, 0.93, 0.96] },
      { geo: new T.CylinderGeometry(0.18, 0.55, 7.5, 8), y: 55.0, uvRect: [0.02, 0.44, 0.12, 0.5], color: [0.78, 0.78, 0.82] }
    ])
    if (v === 2) {
      const wt = [
        { geo: new T.BoxGeometry(13.6, 19, 10.6), y: 9.5, uvScale: [1.1, 1.35], color: [1, 1, 1] },
        { geo: new T.BoxGeometry(14.2, 1.0, 11.2), y: 19.3, uvRect: [0.02, 0.18, 0.16, 0.25], color: [0.76, 0.72, 0.65] },
        { geo: new T.BoxGeometry(4.4, 2.6, 4.2), x: -2.8, y: 20.7, uvRect: [0.02, 0.04, 0.18, 0.18], color: [0.46, 0.28, 0.22] },
        { geo: new T.CylinderGeometry(1.48, 1.48, 2.7, 10), x: 3.1, y: 22.9, uvRect: [0.02, 0.44, 0.1, 0.5], color: [0.58, 0.42, 0.28] },
        { geo: new T.ConeGeometry(1.68, 1.2, 10), x: 3.1, y: 24.8, uvRect: [0.02, 0.44, 0.1, 0.5], color: [0.30, 0.32, 0.36] }
      ]
      for (const sx of [-0.72, 0.72]) for (const sz of [-0.72, 0.72]) wt.push({ geo: new T.BoxGeometry(0.18, 2.2, 0.18), x: 3.1 + sx, y: 20.5, z: sz, uvRect: [0.02, 0.44, 0.1, 0.5], color: [0.26, 0.28, 0.32] })
      return mergeCityParts(wt)
    }
    if (v === 3) return mergeCityParts([
      { geo: new T.BoxGeometry(10.6, 4.8, 8.8), y: 2.4, uvRect: [0, 0, 1, 0.16], color: [0.74, 0.74, 0.78] },
      { geo: new T.BoxGeometry(13.4, 33, 9.6), y: 21.3, uvScale: [1.15, 2.4], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(12.2, 2.6, 8.8), y: 39.0, uvRect: [0.02, 0.44, 0.2, 0.54], color: [0.30, 0.28, 0.30] }
    ])
    if (v === 4) return mergeCityParts([
      // Classic Manhattan Brownstone rowhouse pair with front stone stoops & cornice
      { geo: new T.BoxGeometry(6.8, 15.5, 11.4), x: -3.5, y: 7.75, uvScale: [0.65, 1.0], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(6.8, 14.2, 11.4), x: 3.5, y: 7.1, uvScale: [0.65, 0.95], color: [0.92, 0.88, 0.84] },
      { geo: new T.BoxGeometry(14.6, 1.2, 12.2), y: 15.6, uvRect: [0.05, 0.92, 0.9, 0.99], color: [0.46, 0.34, 0.28] },
      { geo: new T.BoxGeometry(2.6, 2.4, 2.6), x: -3.5, y: 1.2, z: 6.4, uvRect: [0.05, 0.05, 0.2, 0.15], color: [0.58, 0.46, 0.38] },
      { geo: new T.BoxGeometry(2.6, 2.2, 2.6), x: 3.5, y: 1.1, z: 6.4, uvRect: [0.05, 0.05, 0.2, 0.15], color: [0.58, 0.46, 0.38] }
    ])
    if (v === 5) return mergeCityParts([
      // Wide cast-iron SoHo / Tribeca loft block with parapet & water tank
      { geo: new T.BoxGeometry(17.5, 18.5, 12.0), y: 9.25, uvScale: [1.2, 1.2], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(18.0, 1.3, 12.5), y: 18.8, uvRect: [0.05, 0.12, 0.9, 0.20], color: [0.85, 0.82, 0.76] },
      { geo: new T.CylinderGeometry(1.3, 1.3, 2.6, 10), x: -4.8, y: 21.8, uvRect: [0.02, 0.44, 0.1, 0.5], color: [0.56, 0.40, 0.27] }
    ])
    // v === 6: Sleek cantilevered modern glass tower with angled crown
    return mergeCityParts([
      { geo: new T.BoxGeometry(11.0, 40, 10.6), y: 20, uvScale: [1.0, 3.0], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(12.2, 10, 11.4), x: 0.8, y: 38, uvScale: [1.0, 0.8], color: [0.92, 0.96, 1] },
      { geo: new T.CylinderGeometry(0.1, 8.2, 7.5, 4), x: 0.8, y: 46.6, ry: PI / 4, uvScale: [0.7, 0.5], color: [0.85, 0.90, 0.96] }
    ])
  }

  if (style === 'city_sf') {
    if (v < 2) return mergeCityParts([
      { geo: new T.BoxGeometry(12, 30 + v * 8, 11), y: 15 + v * 4, uvScale: [1, 2.4], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(9.6, 3.2, 8.6), y: 31.6 + v * 8, uvRect: [0.05, 0.05, 0.4, 0.3], color: [0.80, 0.84, 0.88] }
    ])
    if (v === 2) return mergeCityParts([
      // Queen Anne Victorian with front gable + corner octagonal turret
      { geo: new T.BoxGeometry(7.0, 11.4, 10.0), y: 5.7, uvScale: [0.65, 1.0], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(1.75, 1.75, 12.6, 8), x: 2.6, y: 6.3, z: 4.1, uvScale: [0.4, 1.0], color: [1, 1, 1] },
      { geo: new T.ConeGeometry(2.05, 3.8, 8), x: 2.6, y: 14.5, z: 4.1, uvRect: [0.05, 0.88, 0.25, 0.92], color: [0.28, 0.32, 0.38] },
      { geo: new T.ConeGeometry(5.1, 3.4, 4), y: 13.1, ry: PI / 4, sx: 1.0, sz: 1.4, uvRect: [0.05, 0.88, 0.25, 0.92], color: [0.32, 0.35, 0.40] }
    ])
    if (v === 3) return mergeCityParts([
      // Italianate flat-roof bay-window townhouse with heavy bracketed cornice
      { geo: new T.BoxGeometry(6.8, 12.0, 9.8), y: 6.0, uvScale: [0.65, 1.05], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(3.2, 8.2, 1.6), x: -0.9, y: 6.8, z: 5.4, uvRect: [0.05, 0.15, 0.48, 0.8], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(7.4, 1.1, 10.4), y: 12.4, uvRect: [0.05, 0.92, 0.95, 0.99], color: [0.95, 0.93, 0.88] }
    ])
    if (v === 4) return mergeCityParts([
      // Wide Edwardian 4-story corner apartment with twin rounded bay windows
      { geo: new T.BoxGeometry(11.4, 13.8, 10.2), y: 6.9, uvScale: [1.0, 1.0], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(1.5, 1.5, 9.8, 10), x: -3.2, y: 7.4, z: 5.2, uvScale: [0.4, 0.8], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(1.5, 1.5, 9.8, 10), x: 3.2, y: 7.4, z: 5.2, uvScale: [0.4, 0.8], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(12.0, 1.0, 10.8), y: 14.2, uvRect: [0.05, 0.92, 0.95, 0.99], color: [0.90, 0.86, 0.78] }
    ])
    // v === 5: Mediterranean Marina stucco villa with terracotta hipped roof
    return mergeCityParts([
      { geo: new T.BoxGeometry(9.2, 9.4, 9.6), y: 4.7, uvScale: [0.85, 0.9], color: [1, 1, 1] },
      { geo: new T.ConeGeometry(6.8, 2.8, 4), y: 10.8, ry: PI / 4, sx: 1.0, sz: 1.05, uvRect: [0.05, 0.88, 0.25, 0.92], color: [0.68, 0.34, 0.24] }
    ])
  }

  // city_paris: 7 distinct Parisian Haussmann / Beaux-Arts archetypes
  if (v === 0) {
    const mansard = new T.CylinderGeometry(0.76, 1.0, 4.2, 4)
    const parts = [
      { geo: new T.BoxGeometry(17.5, 14.5, 13.0), y: 7.25, uvRect: [0, 0, 1, 0.73], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(18.1, 0.55, 13.6), y: 5.4, uvRect: [0.05, 0.22, 0.95, 0.26], color: [0.90, 0.86, 0.78] },
      { geo: new T.BoxGeometry(18.2, 0.55, 13.7), y: 10.6, uvRect: [0.05, 0.22, 0.95, 0.26], color: [0.90, 0.86, 0.78] },
      { geo: new T.BoxGeometry(18.2, 0.85, 13.7), y: 14.9, uvRect: [0.05, 0.22, 0.95, 0.28], color: [0.92, 0.89, 0.82] },
      { geo: mansard, y: 17.4, ry: PI / 4, sx: 17.6 / Math.SQRT2, sz: 13.1 / Math.SQRT2, uvRect: [0, 0.77, 1, 0.99], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(13.2, 0.45, 9.8), y: 19.7, uvRect: [0.1, 0.85, 0.9, 0.95], color: [0.42, 0.47, 0.55] }
    ]
    for (const cx of [-4.4, 0, 4.4]) {
      parts.push({ geo: new T.BoxGeometry(1.15, 1.75, 0.9), x: cx, y: 20.6, uvRect: [0.05, 0.25, 0.2, 0.32], color: [0.76, 0.68, 0.58] })
      parts.push({ geo: new T.CylinderGeometry(0.12, 0.14, 0.7, 6), x: cx - 0.25, y: 21.75, uvRect: [0.05, 0.25, 0.1, 0.3], color: [0.74, 0.38, 0.26] })
    }
    return mergeCityParts(parts)
  }
  if (v === 1) {
    return mergeCityParts([
      { geo: new T.BoxGeometry(14.5, 14.5, 13.5), y: 7.25, uvRect: [0, 0, 1, 0.73], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(0.76, 1.0, 4.0, 4), y: 16.5, ry: PI / 4, sx: 14.6 / Math.SQRT2, sz: 13.6 / Math.SQRT2, uvRect: [0, 0.77, 1, 0.99], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(3.85, 3.85, 15.2, 12), x: 5.5, y: 7.6, z: 5.0, uvRect: [0, 0, 0.65, 0.73], color: [1, 1, 1] },
      { geo: new T.SphereGeometry(3.95, 12, 8, 0, PI * 2, 0, PI * 0.52), x: 5.5, y: 15.2, z: 5.0, sy: 1.18, uvRect: [0.1, 0.8, 0.9, 0.98], color: [0.36, 0.43, 0.52] }
    ])
  }
  if (v === 2) {
    return mergeCityParts([
      // Beaux-Arts gabled central pavilion with triangular stone pediment & bistro awning
      { geo: new T.BoxGeometry(19.0, 13.8, 12.0), y: 6.9, uvRect: [0, 0, 1, 0.73], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(7.2, 15.6, 13.2), y: 7.8, uvRect: [0.15, 0, 0.85, 0.73], color: [1, 1, 1] },
      { geo: new T.ConeGeometry(4.4, 2.8, 3), y: 17.0, z: 6.3, sx: 1.1, sy: 1.0, sz: 0.25, ry: PI / 2, uvRect: [0.05, 0.22, 0.25, 0.28], color: [0.92, 0.89, 0.82] },
      { geo: new T.BoxGeometry(19.4, 0.35, 13.2), y: 3.1, uvRect: [0.08, 0.08, 0.3, 0.14], color: [0.46, 0.16, 0.20] },
      { geo: new T.CylinderGeometry(0.76, 1.0, 3.8, 4), y: 16.3, ry: PI / 4, sx: 19.1 / Math.SQRT2, sz: 12.1 / Math.SQRT2, uvRect: [0, 0.77, 1, 0.99], color: [1, 1, 1] }
    ])
  }
  if (v === 3) {
    return mergeCityParts([
      // Narrow tall Parisian townhouse with steep double-height Mansard
      { geo: new T.BoxGeometry(11.0, 15.6, 12.4), y: 7.8, uvRect: [0, 0, 0.85, 0.74], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(0.74, 1.0, 4.8, 4), y: 18.0, ry: PI / 4, sx: 11.2 / Math.SQRT2, sz: 12.5 / Math.SQRT2, uvRect: [0, 0.77, 1, 0.99], color: [1, 1, 1] }
    ])
  }
  if (v === 4) {
    return mergeCityParts([
      // Belle Époque curved bow-window block
      { geo: new T.BoxGeometry(15.5, 14.2, 11.8), y: 7.1, uvRect: [0, 0, 1, 0.73], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(3.2, 3.2, 11.8, 12), y: 8.1, z: 5.4, uvRect: [0.2, 0.12, 0.65, 0.72], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(0.76, 1.0, 4.0, 4), y: 16.2, ry: PI / 4, sx: 15.6 / Math.SQRT2, sz: 11.9 / Math.SQRT2, uvRect: [0, 0.77, 1, 0.99], color: [1, 1, 1] }
    ])
  }
  if (v === 5) {
    return mergeCityParts([
      // U-shaped courtyard hôtel particulier with twin projecting wing pavilions
      { geo: new T.BoxGeometry(18.0, 13.5, 8.8), y: 6.75, z: -2.0, uvRect: [0, 0, 1, 0.73], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(5.0, 14.8, 6.2), x: -6.5, y: 7.4, z: 3.2, uvRect: [0, 0, 0.45, 0.73], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(5.0, 14.8, 6.2), x: 6.5, y: 7.4, z: 3.2, uvRect: [0.55, 0, 1, 0.73], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(0.76, 1.0, 3.6, 4), x: -6.5, y: 16.6, z: 3.2, ry: PI / 4, sx: 5.1 / Math.SQRT2, sz: 6.3 / Math.SQRT2, uvRect: [0, 0.77, 1, 0.99], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(0.76, 1.0, 3.6, 4), x: 6.5, y: 16.6, z: 3.2, ry: PI / 4, sx: 5.1 / Math.SQRT2, sz: 6.3 / Math.SQRT2, uvRect: [0, 0.77, 1, 0.99], color: [1, 1, 1] }
    ])
  }
  return mergeCityParts([
    { geo: new T.BoxGeometry(15.5, 14.5, 12.5), y: 7.25, uvRect: [0, 0, 1, 0.74], color: [1, 1, 1] },
    { geo: new T.BoxGeometry(16.1, 0.5, 13.1), y: 10.6, uvRect: [0.05, 0.22, 0.95, 0.26], color: [0.90, 0.86, 0.78] },
    { geo: new T.BoxGeometry(16.0, 1.6, 13.0), y: 15.3, uvRect: [0, 0.78, 1, 0.98], color: [0.42, 0.48, 0.56] }
  ])
}

function shutoSignTexture(jpTop, enTop, jpSub, enSub, routeCode) {
  return makeCanvasTex(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0c5e3a'; ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#f4f7f5'; ctx.lineWidth = 10; ctx.strokeRect(12, 12, w - 24, h - 24)
    ctx.fillStyle = '#0c5e3a'; ctx.fillRect(40, 46, 118, 164)
    ctx.strokeStyle = '#f4f7f5'; ctx.lineWidth = 6; ctx.strokeRect(42, 48, 114, 160)
    ctx.fillStyle = '#f4f7f5'; ctx.textAlign = 'center'
    ctx.font = 'bold 64px sans-serif'; ctx.fillText(routeCode, 99, 138)
    ctx.font = 'bold 26px sans-serif'; ctx.fillText('首都高', 99, 184)
    ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 68px sans-serif'; ctx.fillText(jpTop, 200, 106)
    ctx.font = 'bold 34px sans-serif'; ctx.fillStyle = '#e6f5ed'; ctx.fillText(enTop, 204, 152)
    ctx.fillStyle = '#f2c14e'; ctx.font = 'bold 32px sans-serif'; ctx.fillText(`${jpSub}  ${enSub}`, 204, 208)
    ctx.fillStyle = '#ffffff'
    for (const ax of [810, 910]) {
      ctx.beginPath()
      ctx.moveTo(ax, 54); ctx.lineTo(ax - 32, 106); ctx.lineTo(ax - 12, 106)
      ctx.lineTo(ax - 12, 198); ctx.lineTo(ax + 12, 198); ctx.lineTo(ax + 12, 106)
      ctx.lineTo(ax + 32, 106); ctx.closePath(); ctx.fill()
    }
  })
}

function urbanTreeVariants() {
  if (_urbanTreeCache) return _urbanTreeCache
  // 3 distinct organic boulevard tree shapes (no spherical blobs)
  _urbanTreeCache = [
    // Broad multi-lobed London plane tree
    markShared(mergeCityParts([
      { geo: new T.CylinderGeometry(0.20, 0.32, 3.2, 7), y: 1.6, rz: 0.04, color: [0.34, 0.25, 0.17] },
      { geo: new T.CylinderGeometry(0.09, 0.14, 1.3, 6), x: 0.36, y: 2.8, rz: -0.55, color: [0.32, 0.23, 0.16] },
      { geo: organicCanopyGeo(1.75, 11, 1.15, 0.86, 1.12, 1), y: 4.3, color: [0.21, 0.42, 0.19] },
      { geo: organicCanopyGeo(1.25, 12, 1.05, 0.82, 1.02, 1), x: 0.72, y: 4.5, z: 0.35, color: [0.26, 0.49, 0.22] },
      { geo: organicCanopyGeo(1.18, 13, 1.02, 0.80, 1.0, 1), x: -0.68, y: 4.2, z: -0.32, color: [0.18, 0.37, 0.17] }
    ])),
    // Taller tapered linden / elm tree
    markShared(mergeCityParts([
      { geo: new T.CylinderGeometry(0.18, 0.28, 3.4, 7), y: 1.7, rz: -0.05, color: [0.32, 0.23, 0.16] },
      { geo: organicCanopyGeo(1.45, 21, 0.92, 1.25, 0.92, 1), y: 4.5, color: [0.19, 0.44, 0.20] },
      { geo: organicCanopyGeo(1.10, 22, 0.85, 1.08, 0.86, 1), y: 5.6, x: 0.18, color: [0.24, 0.50, 0.23] }
    ])),
    // Compact manicured chestnut with twin crown tufts
    markShared(mergeCityParts([
      { geo: new T.CylinderGeometry(0.22, 0.30, 2.7, 7), y: 1.35, color: [0.36, 0.24, 0.16] },
      { geo: organicCanopyGeo(1.55, 31, 1.12, 0.95, 1.06, 1), y: 3.7, color: [0.22, 0.43, 0.18] },
      { geo: organicCanopyGeo(1.15, 32, 0.96, 0.84, 0.96, 1), x: -0.35, y: 4.6, z: 0.22, color: [0.29, 0.51, 0.22] }
    ]))
  ]
  return _urbanTreeCache
}

export function buildCityDistricts(scene, t, loc, { ground, clearance, waterLevel }) {
  const style = loc.propType
  const rand = cityRng(t.id * 97 + 41)
  const numVariants = 7
  const nearSlots = Array.from({ length: numVariants }, () => [[], [], [], []])
  const farSlots = Array.from({ length: numVariants }, () => [[], [], [], []])
  const quadIdx = (px, pz) => (px >= 205 ? 1 : 0) + (pz >= -125 ? 2 : 0)

  const stepS = style === 'city_paris' ? 25 : 22
  for (let s = 26; s < t.length - 18; s += stepS) {
    for (const side of [-1, 1]) {
      const dist = t.width + (style === 'city_paris' ? 14.5 : 15 + rand() * 5)
      const p = t.at(s, side * dist)
      const clear = clearance(p.x, p.z)
      const gy = ground(p.x, p.z)
      if (clear <= 11.5 || (loc.waterColor != null && gy <= waterLevel + 0.35)) continue
      const v = floor(rand() * numVariants)
      const yaw = -p.yaw + (side > 0 ? PI : 0)
      let sx = 0.88 + rand() * 0.30, sy = 0.85 + rand() * 0.45, sz = 0.88 + rand() * 0.25
      if (style === 'city_paris') { sx = 0.92 + rand() * 0.22; sy = 0.86 + rand() * 0.26; sz = 0.9 + rand() * 0.18 }
      else if (style === 'city_neon') sy = (v === 1 || v === 3 || v === 5) ? 0.65 + rand() * 0.58 : 0.72 + rand() * 0.88
      else sy = (v === 2 || v === 4 || v === 5) ? 0.68 + rand() * 0.48 : 0.72 + rand() * 0.92
      const maxS = min(1.35, clear / 11.5)
      sx = min(sx, maxS); sz = min(sz, maxS)
      nearSlots[v][quadIdx(p.x, p.z)].push({ x: p.x, y: gy - 0.25, z: p.z, yaw, sx, sy, sz, shade: 0.86 + rand() * 0.16 })
    }
  }

  const cell = style === 'city_paris' ? 32 : 30
  const gridRot = [0, PI / 2, PI, -PI / 2]
  const peaks = style === 'city_neon'
    ? [[120, -280, 1.5], [460, -40, 1.4], [-110, 40, 1.3]]
    : [[190, -180, 1.55], [410, -320, 1.4], [-70, -120, 1.35]]

  for (let gx = -520; gx <= 920; gx += cell) {
    for (let gz = -820; gz <= 560; gz += cell) {
      const ix = Math.round((gx + 520) / cell), iz = Math.round((gz + 820) / cell)
      if (ix % 4 === 0 || iz % 4 === 0) continue
      const px = gx + (rand() - 0.5) * 4, pz = gz + (rand() - 0.5) * 4
      if (hypot(px - 205, pz + 125) > 770) continue
      const clear = clearance(px, pz)
      if (clear < 22) continue
      const gy = ground(px, pz)
      if (loc.waterColor != null && gy <= waterLevel + 0.45) continue

      const v = floor(rand() * numVariants)
      const yaw = gridRot[(ix + iz + floor(rand() * 4)) & 3]
      let clusterBoost = 0.72
      if (style !== 'city_paris') {
        for (const [kx, kz, mul] of peaks) {
          const d = hypot(px - kx, pz - kz)
          clusterBoost = max(clusterBoost, 0.75 + mul * Math.exp(-(d * d) / (230 * 230)))
        }
      }
      let sx = 0.9 + rand() * 0.4, sz = 0.9 + rand() * 0.38, sy
      if (style === 'city_paris') { sx = 0.95 + rand() * 0.28; sz = 0.92 + rand() * 0.25; sy = 0.84 + rand() * 0.28 }
      else if (style === 'city_neon') sy = ((v === 1 || v === 3 || v === 5) ? 0.55 + rand() * 0.55 : 0.70 + rand() * 0.98) * clusterBoost
      else sy = ((v === 2 || v === 4 || v === 5) ? 0.65 + rand() * 0.45 : 0.72 + rand() * 1.08) * clusterBoost
      const target = clear <= 42 ? nearSlots : farSlots
      target[v][quadIdx(px, pz)].push({ x: px, y: gy - 0.25, z: pz, yaw, sx, sy, sz, shade: 0.84 + rand() * 0.18 })
    }
  }

  const obj = new T.Object3D()
  const col = new T.Color()
  const emitInt = style === 'city_neon' ? 0.54 : style === 'city_nyc' ? 0.44 : 0.26
  const addChunk = (geo, mat, list, castShadow) => {
    if (!list.length) return
    const inst = new T.InstancedMesh(geo, mat, list.length)
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      obj.position.set(b.x, b.y, b.z)
      obj.rotation.set(0, b.yaw, 0)
      obj.scale.set(b.sx, b.sy, b.sz)
      obj.updateMatrix()
      inst.setMatrixAt(i, obj.matrix)
      col.setRGB(b.shade, b.shade, b.shade * (style === 'city_paris' ? 0.98 : 1.02))
      inst.setColorAt(i, col)
    }
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    inst.computeBoundingSphere()
    inst.castShadow = castShadow; inst.receiveShadow = true
    scene.add(inst)
  }
  for (let v = 0; v < numVariants; v++) {
    const nChunks = nearSlots[v], fChunks = farSlots[v]
    const hasAny = nChunks.some(l => l.length) || fChunks.some(l => l.length)
    if (!hasAny) continue
    const geo = cityArchetypeGeometry(style, v)
    const { map, emissiveMap, roughnessMap, normalMap } = cityFacadeSet(style, v)
    const mat = new T.MeshStandardMaterial({
      color: 0xffffff, map, emissiveMap, emissive: 0xffffff, emissiveIntensity: emitInt,
      roughnessMap, normalMap,
      normalScale: new T.Vector2(style === 'city_paris' ? 0.85 : 0.65, style === 'city_paris' ? 0.85 : 0.65),
      roughness: 0.88,
      metalness: style === 'city_paris' ? 0.06 : (v === 0 || v === 4 || v === 6) ? 0.48 : 0.20,
      vertexColors: true
    })
    for (let q = 0; q < 4; q++) {
      addChunk(geo, mat, nChunks[q], true)
      addChunk(geo, mat, fChunks[q], false)
    }
  }

  // City-specific street-level furniture
  const streetGroup = new T.Group()
  const poleMat = metal(style === 'city_paris' ? 0x1e2c24 : style === 'city_nyc' ? 0x3b4048 : 0x2a303a, 0.58, 0.42)
  const yellowSignalMat = metal(0xd9a129, 0.35, 0.45)
  const greenLampMat = new T.MeshBasicMaterial({ color: 0x3de88c })
  const amberLampMat = new T.MeshBasicMaterial({ color: 0xffb830 })
  const redLampMat = new T.MeshBasicMaterial({ color: 0xff3b2f })
  const lampColor = style === 'city_paris' ? 0xffd28a : style === 'city_nyc' ? 0xffda9e : 0xfff0d4
  const lampMat = new T.MeshBasicMaterial({ color: lampColor })

  if (style === 'city_paris') {
    for (let s = 22; s < t.length - 12; s += 38) {
      for (const side of [-1, 1]) {
        const p = t.at(s, side * (t.width + 2.1)), h = t.height(s)
        mesh(streetGroup, new T.CylinderGeometry(0.14, 0.24, 1.3, 8), poleMat, p.x, h + 0.65, p.z)
        mesh(streetGroup, new T.CylinderGeometry(0.08, 0.12, 4.4, 8), poleMat, p.x, h + 3.4, p.z)
        box(streetGroup, poleMat, 1.15, 0.12, 0.12, p.x, h + 5.3, p.z).rotation.y = -p.yaw
        for (const o of [-0.52, 0.52]) {
          const lx = p.x + cos(p.yaw) * o, lz = p.z + sin(p.yaw) * o
          mesh(streetGroup, new T.SphereGeometry(0.26, 8, 6), lampMat, lx, h + 5.62, lz)
          mesh(streetGroup, new T.ConeGeometry(0.22, 0.18, 8), poleMat, lx, h + 5.88, lz)
        }
      }
    }
    const posterMat = new T.MeshStandardMaterial({ color: 0xd9c7a3, roughness: 0.72, metalness: 0.04 })
    for (let s = 70; s < t.length - 60; s += 190) {
      const side = Math.floor(s / 190) % 2 ? 1 : -1
      const p = t.at(s, side * (t.width + 5.2))
      if (clearance(p.x, p.z) < 4.5) continue
      const h = ground(p.x, p.z)
      mesh(streetGroup, new T.CylinderGeometry(0.88, 0.95, 0.45, 10), poleMat, p.x, h + 0.22, p.z)
      mesh(streetGroup, new T.CylinderGeometry(0.76, 0.76, 3.2, 12), posterMat, p.x, h + 2.0, p.z)
      mesh(streetGroup, new T.CylinderGeometry(0.95, 0.85, 0.35, 12), poleMat, p.x, h + 3.7, p.z)
      mesh(streetGroup, new T.SphereGeometry(0.78, 12, 8, 0, PI * 2, 0, PI * 0.5), poleMat, p.x, h + 3.85, p.z)
    }
  } else if (style === 'city_nyc') {
    for (let s = 18; s < t.length - 12; s += 44) {
      const idx = Math.floor(s / 44), sign = idx % 2 ? 1 : -1
      const p = t.at(s, sign * (t.width + 1.9)), h = t.height(s)
      box(streetGroup, poleMat, 0.24, 6.4, 0.24, p.x, h + 3.1, p.z)
      box(streetGroup, poleMat, 2.2, 0.16, 0.16, p.x - cos(p.yaw) * sign * 1.0, h + 6.15, p.z - sin(p.yaw) * sign * 1.0).rotation.y = -p.yaw
      box(streetGroup, lampMat, 0.72, 0.18, 0.36, p.x - cos(p.yaw) * sign * 1.85, h + 6.02, p.z - sin(p.yaw) * sign * 1.85).rotation.y = -p.yaw
      if (idx % 4 === 0) {
        box(streetGroup, poleMat, 3.6, 0.16, 0.16, p.x - cos(p.yaw) * sign * 1.7, h + 5.15, p.z - sin(p.yaw) * sign * 1.7).rotation.y = -p.yaw
        const sx = p.x - cos(p.yaw) * sign * 3.1, sz = p.z - sin(p.yaw) * sign * 3.1
        box(streetGroup, yellowSignalMat, 0.36, 0.96, 0.28, sx, h + 4.65, sz).rotation.y = -p.yaw
        box(streetGroup, redLampMat, 0.18, 0.18, 0.31, sx, h + 4.92, sz).rotation.y = -p.yaw
        box(streetGroup, idx % 8 === 0 ? greenLampMat : amberLampMat, 0.18, 0.18, 0.31, sx, h + 4.40, sz).rotation.y = -p.yaw
      }
    }
    const subGreen = metal(0x1f4734, 0.45, 0.45)
    const subGlobe = new T.MeshBasicMaterial({ color: 0x5ee68a })
    for (let s = 110; s < t.length - 80; s += 260) {
      const p = t.at(s, -(t.width + 4.8))
      if (clearance(p.x, p.z) < 4.5) continue
      const h = ground(p.x, p.z)
      box(streetGroup, subGreen, 0.18, 1.05, 4.6, p.x, h + 0.52, p.z).rotation.y = -p.yaw
      for (const end of [-2.2, 2.2]) {
        const px = p.x - sin(p.yaw) * end, pz = p.z + cos(p.yaw) * end
        mesh(streetGroup, new T.CylinderGeometry(0.11, 0.14, 3.0, 8), subGreen, px, h + 1.5, pz)
        mesh(streetGroup, new T.SphereGeometry(0.24, 8, 6), subGlobe, px, h + 3.12, pz)
      }
    }
  } else {
    for (let s = 18; s < t.length - 12; s += 38) {
      const sign = (Math.floor(s / 38) % 2) ? 1 : -1
      const p = t.at(s, sign * (t.width + 1.8)), h = t.height(s)
      box(streetGroup, poleMat, 0.22, 6.2, 0.22, p.x, h + 3.0, p.z)
      box(streetGroup, poleMat, 2.0, 0.16, 0.16, p.x - cos(p.yaw) * sign * 0.9, h + 6.0, p.z - sin(p.yaw) * sign * 0.9).rotation.y = -p.yaw
      box(streetGroup, lampMat, 0.68, 0.18, 0.36, p.x - cos(p.yaw) * sign * 1.65, h + 5.88, p.z - sin(p.yaw) * sign * 1.65).rotation.y = -p.yaw
    }
  }
  batch(streetGroup)
  streetGroup.traverse(c => { if (c.isMesh && c.material?.isMeshBasicMaterial) { c.castShadow = false; c.receiveShadow = false } })
  scene.add(streetGroup)

  if (style === 'city_neon') {
    const signDefs = [
      ['新宿', 'SHINJUKU', '銀座', 'GINZA', 'C1'],
      ['渋谷', 'SHIBUYA', '六本木', 'ROPPONGI', '3'],
      ['お台場', 'ODAIBA', '湾岸線', 'WANGAN', 'B'],
      ['羽田', 'HANEDA', '横浜', 'YOKOHAMA', '1'],
      ['池袋', 'IKEBUKURO', '東京', 'TOKYO', '5']
    ]
    const trussMat = metal(0x7c848e, 0.62, 0.42)
    const gantryGroup = new T.Group()
    const count = 5
    for (let i = 0; i < count; i++) {
      const s = 140 + i * Math.floor((t.length - 260) / count)
      if (s < 70 || s > t.length - 70) continue
      const p = t.at(s, 0), h = t.height(s), spanW = t.width * 2 + 1.8
      const g = new T.Group()
      for (const side of [-1, 1]) box(g, trussMat, 0.46, 8.2, 0.46, side * (spanW * 0.5), 4.0, 0)
      box(g, trussMat, spanW + 0.6, 0.55, 0.55, 0, 7.6, 0)
      box(g, trussMat, spanW + 0.6, 0.38, 0.38, 0, 6.2, 0)
      g.position.set(p.x, h, p.z); g.rotation.y = -p.yaw
      gantryGroup.add(g)

      const tex = shutoSignTexture(...signDefs[i % signDefs.length])
      const panel = mesh(scene, new T.PlaneGeometry(min(spanW * 0.72, 11.4), 2.75), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }), p.x, h + 7.1, p.z)
      panel.rotation.y = -p.yaw; panel.castShadow = false
    }
    gantryGroup.updateMatrixWorld(true)
    const gGeos = []
    gantryGroup.traverse(c => {
      if (c.isMesh) {
        const gg = ensureIndexed(c.geometry.clone())
        gg.applyMatrix4(c.matrixWorld)
        if (gg.attributes.uv) gg.deleteAttribute('uv')
        gGeos.push(gg); c.geometry.dispose()
      }
    })
    if (gGeos.length) {
      const m = mesh(scene, mergeGeometries(gGeos, false), trussMat)
      m.castShadow = true; m.receiveShadow = true
      gGeos.forEach(g => g.dispose())
    }
  }

  // 3 distinct organic boulevard tree species in Paris & NYC
  if (style === 'city_paris' || style === 'city_nyc') {
    const tGeos = urbanTreeVariants()
    const treeBuckets = [[], [], []]
    const step = style === 'city_paris' ? 24 : 68
    for (let s = 14; s < t.length - 12; s += step) {
      for (const side of [-1, 1]) {
        const p = t.at(s, side * (t.width + (style === 'city_paris' ? 6.4 : 4.2)))
        if (clearance(p.x, p.z) > (style === 'city_paris' ? 4.2 : 3.2)) {
          treeBuckets[floor(rand() * 3)].push({
            x: p.x, y: ground(p.x, p.z) - 0.1, z: p.z,
            ry: rand() * PI * 2,
            sx: (style === 'city_paris' ? 0.88 : 0.78) + rand() * 0.32,
            sy: (style === 'city_paris' ? 0.86 : 0.76) + rand() * 0.36,
            tint: [0.85 + rand() * 0.28, 0.86 + rand() * 0.26, 0.78 + rand() * 0.22]
          })
        }
      }
    }
    const treeMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04 })
    for (let k = 0; k < 3; k++) {
      const list = treeBuckets[k]
      if (!list.length) continue
      const inst = new T.InstancedMesh(tGeos[k], treeMat, list.length)
      for (let i = 0; i < list.length; i++) {
        const tr = list[i]
        obj.position.set(tr.x, tr.y, tr.z)
        obj.rotation.set(0, tr.ry, 0)
        obj.scale.set(tr.sx, tr.sy, tr.sx)
        obj.updateMatrix()
        inst.setMatrixAt(i, obj.matrix)
        col.setRGB(tr.tint[0], tr.tint[1], tr.tint[2])
        inst.setColorAt(i, col)
      }
      inst.computeBoundingSphere()
      inst.castShadow = true; inst.receiveShadow = true
      scene.add(inst)
    }
  }
}

export function buildSanFranciscoDistrict(scene, t, loc, { ground, clearance, waterLevel }) {
  const rand = cityRng(701)
  const houseSpots = [[], [], [], []] // variants 2..5 of city_sf

  for (let s = 38; s < t.length - 28; s += 68) {
    for (const side of [-1, 1]) {
      const baseDist = t.width + 18 + rand() * 8
      const p0 = t.at(s, side * baseDist)
      if (clearance(p0.x, p0.z) < 12) continue
      const gy0 = ground(p0.x, p0.z)
      if (loc.waterColor != null && gy0 <= waterLevel + 1.0) continue
      const rowLen = 3 + (rand() > 0.5 ? 1 : 0)
      for (let k = 0; k < rowLen; k++) {
        const pk = t.at(s + k * 7.8, side * baseDist)
        const gy = ground(pk.x, pk.z)
        if (clearance(pk.x, pk.z) < 10.5 || (loc.waterColor != null && gy <= waterLevel + 0.8)) continue
        const vi = floor(rand() * 4)
        houseSpots[vi].push({
          x: pk.x, y: gy - 0.55, z: pk.z,
          yaw: -pk.yaw + (side > 0 ? PI : 0),
          sx: 0.90 + rand() * 0.22, sy: 0.86 + rand() * 0.32, sz: 0.90 + rand() * 0.18,
          shade: 0.90 + rand() * 0.14
        })
      }
    }
  }

  const obj = new T.Object3D(), col = new T.Color()
  const sfPalette = [
    [0.97, 0.95, 0.91], [0.84, 0.92, 0.99], [0.99, 0.90, 0.77], [0.86, 0.95, 0.86],
    [0.96, 0.84, 0.84], [0.90, 0.88, 0.95], [0.82, 0.94, 0.91], [0.94, 0.89, 0.78]
  ]
  for (let vi = 0; vi < 4; vi++) {
    const list = houseSpots[vi]
    if (!list.length) continue
    const geo = cityArchetypeGeometry('city_sf', 2 + vi)
    const { map, roughnessMap, normalMap } = cityFacadeSet('city_sf', 2 + vi)
    const mat = new T.MeshStandardMaterial({
      color: 0xffffff, map, roughnessMap, normalMap,
      normalScale: new T.Vector2(0.7, 0.7), roughness: 0.85, metalness: 0.04, vertexColors: true
    })
    const inst = new T.InstancedMesh(geo, mat, list.length)
    for (let i = 0; i < list.length; i++) {
      const h = list[i]
      obj.position.set(h.x, h.y, h.z)
      obj.rotation.set(0, h.yaw, 0)
      obj.scale.set(h.sx, h.sy, h.sz)
      obj.updateMatrix()
      inst.setMatrixAt(i, obj.matrix)
      const tint = sfPalette[(i + vi * 3) % sfPalette.length]
      col.setRGB(tint[0] * h.shade, tint[1] * h.shade, tint[2] * h.shade)
      inst.setColorAt(i, col)
    }
    inst.instanceMatrix.needsUpdate = true
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true
    inst.computeBoundingSphere()
    inst.castShadow = true; inst.receiveShadow = true
    scene.add(inst)
  }

  // Vintage SF Embarcadero double-globe streetlamps
  const lampGroup = new T.Group()
  const poleMat = metal(0x2d353c, 0.55, 0.42)
  const globeMat = new T.MeshBasicMaterial({ color: 0xffebb8 })
  for (let s = 26; s < t.length - 16; s += 46) {
    for (const side of [-1, 1]) {
      const p = t.at(s, side * (t.width + 2.0)), h = t.height(s)
      mesh(lampGroup, new T.CylinderGeometry(0.11, 0.2, 5.2, 8), poleMat, p.x, h + 2.5, p.z)
      box(lampGroup, poleMat, 1.0, 0.1, 0.1, p.x, h + 5.05, p.z).rotation.y = -p.yaw
      for (const o of [-0.45, 0.45]) {
        mesh(lampGroup, new T.SphereGeometry(0.24, 8, 6), globeMat, p.x + cos(p.yaw) * o, h + 5.32, p.z + sin(p.yaw) * o)
      }
    }
  }
  batch(lampGroup)
  lampGroup.traverse(c => { if (c.isMesh && c.material?.isMeshBasicMaterial) { c.castShadow = false; c.receiveShadow = false } })
  scene.add(lampGroup)
}
