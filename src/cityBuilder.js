import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { metal, box, mesh, batch } from './vehicle.js'

const { PI, sin, cos, abs, min, max, hypot, floor } = Math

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

/**
 * Generates paired albedo, emissive, and roughness textures per city architectural variant.
 * Structural masonry/metal/unlit glass stay #000000 in emissiveMap; only sparse interior
 * windows (and minimal tasteful street-level accents) emit natural light.
 */
export function cityFacadeSet(style = 'city_neon', variant = 0) {
  const seed = (style === 'city_neon' ? 110 : style === 'city_nyc' ? 220 : style === 'city_paris' ? 330 : 440) + variant * 37
  const r = cityRng(seed)
  const w = 512, h = 512

  const albedoC = document.createElement('canvas')
  albedoC.width = w; albedoC.height = h
  const a = albedoC.getContext('2d')

  const emitC = document.createElement('canvas')
  emitC.width = w; emitC.height = h
  const e = emitC.getContext('2d')
  e.fillStyle = '#000000'
  e.fillRect(0, 0, w, h)

  const roughC = document.createElement('canvas')
  roughC.width = w; roughC.height = h
  const rg = roughC.getContext('2d')
  rg.fillStyle = '#9a9a9a'
  rg.fillRect(0, 0, w, h)

  const winRect = (x, y, ww, wh, darkCol, litCol, roughHex, litChance, softGlow = true) => {
    a.fillStyle = darkCol
    a.fillRect(x, y, ww, wh)
    rg.fillStyle = roughHex
    rg.fillRect(x, y, ww, wh)
    if (r() < litChance) {
      a.fillStyle = litCol
      a.fillRect(x, y, ww, wh)
      if (softGlow) {
        a.fillStyle = 'rgba(0,0,0,0.16)'
        a.fillRect(x, y + wh * 0.62, ww, wh * 0.38)
      }
      e.fillStyle = litCol
      e.fillRect(x, y, ww, wh)
    }
  }

  if (style === 'city_neon') {
    if (variant === 0) {
      // Variant 0: Tokyo Corporate Dark Glass Curtain-Wall High-Rise
      a.fillStyle = '#182230'
      a.fillRect(0, 0, w, h)
      const floorH = 32, bayW = 32
      for (let y = 0; y < h; y += floorH) {
        const mechFloor = y === 224 || y === 448
        a.fillStyle = mechFloor ? '#222b38' : '#2b3646'
        a.fillRect(0, y, w, mechFloor ? floorH : 8)
        rg.fillStyle = '#b4b4b4'
        rg.fillRect(0, y, w, mechFloor ? floorH : 8)
        if (mechFloor) {
          a.fillStyle = '#161c26'
          for (let lx = 6; lx < w; lx += 12) a.fillRect(lx, y + 6, 6, floorH - 12)
          continue
        }
        const floorCluster = r() > 0.68 ? 0.52 : 0.19
        const floorTone = r() > 0.5 ? '#dfeaf5' : '#ffe3b3'
        for (let x = 0; x < w; x += bayW) {
          a.fillStyle = '#26303d'
          a.fillRect(x, y, 4, floorH)
          rg.fillStyle = '#b0b0b0'
          rg.fillRect(x, y, 4, floorH)
          const col = r() > 0.38 ? floorTone : r() > 0.5 ? '#ffd699' : '#c8def2'
          winRect(x + 4, y + 8, bayW - 5, floorH - 10, '#101824', col, '#282828', floorCluster)
        }
      }
    } else if (variant === 1) {
      // Variant 1: Everyday Tokyo Tiled Ceramic-Concrete Manshon / Office Mid-Rise
      a.fillStyle = '#9ea4ac'
      a.fillRect(0, 0, w, h)
      rg.fillStyle = '#d4d4d4'
      rg.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 16) {
        a.fillStyle = '#8b919a'
        a.fillRect(0, y, w, 1)
      }
      const floorH = 40, bayW = 42.6
      for (let y = 16; y < h - 56; y += floorH) {
        // Concrete balcony slab + thin metal railing
        a.fillStyle = '#adb2b9'
        a.fillRect(0, y + floorH - 10, w, 10)
        a.fillStyle = '#606670'
        a.fillRect(0, y + floorH - 14, w, 3)
        for (let x = 8; x < w - 12; x += bayW) {
          a.fillStyle = '#7e848d'
          a.fillRect(x - 2, y + 3, 30, 23)
          const col = r() > 0.45 ? '#ffd79a' : '#eaf2f8'
          winRect(x, y + 5, 26, 21, '#1a2029', col, '#303030', 0.23)
        }
      }
      // Quiet dark concrete ground floor with subtle konbini glass bay
      a.fillStyle = '#484e57'
      a.fillRect(0, h - 56, w, 56)
      for (let x = 24; x < w - 40; x += 128) {
        winRect(x, h - 42, 76, 36, '#141920', '#ffe4b5', '#2a2a2a', 0.8)
      }
    } else if (variant === 2) {
      // Variant 2: Tokyo Dark Granite & Steel Corporate Business Tower
      a.fillStyle = '#252932'
      a.fillRect(0, 0, w, h)
      rg.fillStyle = '#bcbcbc'
      rg.fillRect(0, 0, w, h)
      const pierW = 64, floorH = 28
      for (let x = 0; x < w; x += pierW) {
        a.fillStyle = '#363b47'
        a.fillRect(x, 0, 14, h)
        a.fillStyle = '#484e5c'
        a.fillRect(x + 2, 0, 4, h)
      }
      for (let y = 0; y < h - 48; y += floorH) {
        a.fillStyle = '#2c313b'
        a.fillRect(0, y, w, 7)
        for (let x = 14; x < w; x += pierW) {
          for (let sub = 0; sub < 2; sub++) {
            const wx = x + sub * 24 + 2
            const col = r() > 0.5 ? '#e6eff7' : '#ffdda6'
            winRect(wx, y + 8, 21, floorH - 10, '#131922', col, '#282828', 0.24)
          }
        }
      }
      a.fillStyle = '#1b1f27'
      a.fillRect(0, h - 48, w, 48)
      for (let x = 18; x < w; x += 128) winRect(x, h - 34, 44, 30, '#11141a', '#ffd596', '#282828', 0.65)
    } else {
      // Variant 3: Shinjuku/Shibuya Concrete Commercial Block + Localized Vertical Sign
      a.fillStyle = '#525761'
      a.fillRect(0, 0, w, h)
      rg.fillStyle = '#cccccc'
      rg.fillRect(0, 0, w, h)
      const floorH = 34, bayW = 36
      for (let y = 12; y < h - 64; y += floorH) {
        a.fillStyle = '#40444e'
        a.fillRect(0, y, w, 6)
        for (let x = 12; x < w - 58; x += bayW) {
          const col = r() > 0.48 ? '#e8f1fa' : '#ffd99c'
          winRect(x, y + 7, 26, floorH - 11, '#181e28', col, '#2e2e2e', 0.27)
        }
      }
      // One localized vertical commercial sign strip on right edge (subdued, realistic colors)
      a.fillStyle = '#191d26'
      a.fillRect(w - 50, 96, 36, 260)
      const signCols = [['#c93636', '#f7f4ed'], ['#245ea8', '#f2f6fa'], ['#2b313d', '#f5c25b']]
      const [sBg, sFg] = signCols[floor(r() * signCols.length)]
      a.fillStyle = sBg
      a.fillRect(w - 46, 104, 28, 244)
      e.fillStyle = sBg
      e.fillRect(w - 46, 104, 28, 244)
      a.fillStyle = sFg
      e.fillStyle = sFg
      for (let ky = 118; ky < 332; ky += 34) {
        a.fillRect(w - 40, ky, 16, 18)
        e.fillRect(w - 40, ky, 16, 18)
      }
      // Warm shopfront base
      a.fillStyle = '#252932'
      a.fillRect(0, h - 64, w, 64)
      for (let x = 18; x < w - 24; x += 86) {
        winRect(x, h - 48, 66, 42, '#141820', r() > 0.4 ? '#ffe2ad' : '#e6f2fa', '#262626', 0.85)
      }
    }
  } else if (style === 'city_nyc') {
    if (variant === 0) {
      // Variant 0: Midtown Reflective Blue-Charcoal Glass Skyscraper
      a.fillStyle = '#1b2636'
      a.fillRect(0, 0, w, h)
      const floorH = 26, bayW = 28
      for (let y = 0; y < h; y += floorH) {
        const mech = y === 234 || y === 468
        a.fillStyle = mech ? '#242c38' : '#354152'
        a.fillRect(0, y, w, mech ? floorH : 6)
        rg.fillStyle = '#909090'
        rg.fillRect(0, y, w, mech ? floorH : 6)
        if (mech) continue
        const floorRate = r() > 0.7 ? 0.5 : 0.22
        for (let x = 0; x < w; x += bayW) {
          a.fillStyle = '#3f4b5c'
          a.fillRect(x, y, 3, floorH)
          const col = r() > 0.45 ? '#ffe1ab' : '#dcebf7'
          winRect(x + 3, y + 6, bayW - 4, floorH - 7, '#152030', col, '#202020', floorRate)
        }
      }
    } else if (variant === 1) {
      // Variant 1: Classic Art-Deco Indiana Limestone Setback Skyscraper
      a.fillStyle = '#a89f90'
      a.fillRect(0, 0, w, h)
      rg.fillStyle = '#d8d8d8'
      rg.fillRect(0, 0, w, h)
      const pierW = 64, floorH = 26
      for (let x = 0; x < w; x += pierW) {
        a.fillStyle = '#bdb4a4'
        a.fillRect(x, 0, 12, h)
        a.fillStyle = '#8b8375'
        a.fillRect(x + 12, 0, 4, h)
      }
      for (let y = 0; y < h - 56; y += floorH) {
        a.fillStyle = '#6f6b63'
        a.fillRect(0, y, w, 5)
        for (let x = 16; x < w; x += pierW) {
          for (let sub = 0; sub < 3; sub++) {
            const wx = x + sub * 15 + 1
            const col = r() > 0.4 ? '#ffe0a3' : '#e6eef7'
            winRect(wx, y + 6, 12, floorH - 9, '#191f28', col, '#323232', 0.24)
          }
        }
      }
      // Subdued granite lobby with warm doorway glow (NO bright yellow bars)
      a.fillStyle = '#524e48'
      a.fillRect(0, h - 56, w, 56)
      for (let x = 22; x < w; x += pierW * 2) {
        winRect(x, h - 40, 32, 36, '#15181e', '#ffc978', '#303030', 0.75)
      }
    } else if (variant === 2) {
      // Variant 2: Pre-War Manhattan Red/Brown Brick Apartment Block
      a.fillStyle = '#753f30'
      a.fillRect(0, 0, w, h)
      rg.fillStyle = '#dfdfdf'
      rg.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 8) {
        a.fillStyle = y % 16 ? '#683628' : '#7f4737'
        a.fillRect(0, y, w, 2)
      }
      const bayW = 42.6, floorH = 38
      for (let y = 18; y < h - 52; y += floorH) {
        for (let x = 10; x < w - 16; x += bayW) {
          a.fillStyle = '#c4baa8'
          a.fillRect(x - 2, y - 4, 24, 4)
          a.fillRect(x - 2, y + 24, 24, 3)
          winRect(x, y, 20, 24, '#161920', r() > 0.3 ? '#ffd68c' : '#ffe8ba', '#303030', 0.28)
        }
      }
      // Dark stone ground trim & stoop
      a.fillStyle = '#47433f'
      a.fillRect(0, h - 52, w, 52)
      a.fillStyle = '#2d2a28'
      a.fillRect(0, h - 54, w, 4)
      for (let x = 28; x < w; x += 128) winRect(x, h - 38, 36, 32, '#14171c', '#ffd080', '#2a2a2a', 0.7)
    } else {
      // Variant 3: Mid-Century International Bronze/Smoked-Glass Slab
      a.fillStyle = '#232022'
      a.fillRect(0, 0, w, h)
      rg.fillStyle = '#9e9e9e'
      rg.fillRect(0, 0, w, h)
      const pierW = 42.6, floorH = 26
      for (let x = 0; x < w; x += pierW) {
        a.fillStyle = '#443a33'
        a.fillRect(x, 0, 5, h)
      }
      for (let y = 0; y < h - 44; y += floorH) {
        a.fillStyle = '#332c28'
        a.fillRect(0, y, w, 5)
        const floorBusy = r() > 0.65 ? 0.48 : 0.18
        for (let x = 5; x < w; x += pierW) {
          winRect(x + 2, y + 6, pierW - 6, floorH - 8, '#171a20', r() > 0.42 ? '#ffe0a8' : '#dde8f2', '#262626', floorBusy)
        }
      }
      a.fillStyle = '#18181b'
      a.fillRect(0, h - 44, w, 44)
    }
  } else if (style === 'city_paris') {
    // Authentic Parisian Mansard roof (v=0.76..1.0) + Haussmann limestone masonry (v=0..0.76)
    const roofH = 124
    const mansardCols = [['#333d4b', '#435062'], ['#2c3440', '#3a4454'], ['#39424f', '#4b5768'], ['#2f3640', '#3f4856']]
    const [mDark, mLight] = mansardCols[variant % 4]
    const mg = a.createLinearGradient(0, 0, 0, roofH)
    mg.addColorStop(0, mDark); mg.addColorStop(0.55, mLight); mg.addColorStop(1, mDark)
    a.fillStyle = mg; a.fillRect(0, 0, w, roofH)
    rg.fillStyle = '#929292'; rg.fillRect(0, 0, w, roofH)
    for (let x = 0; x < w; x += 28) {
      a.fillStyle = '#5a6678'; a.fillRect(x, 0, 2, roofH)
      a.fillStyle = '#242a34'; a.fillRect(x + 2, 0, 2, roofH)
    }
    for (let x = 22; x < w; x += 64) {
      a.fillStyle = '#d4cab5'; a.fillRect(x - 3, 36, 26, 44)
      winRect(x + 1, 42, 18, 36, '#1f2530', '#ffd588', '#303030', 0.25, false)
      a.fillStyle = '#4e596b'; a.fillRect(x - 5, 30, 30, 7)
    }
    const stones = ['#dfd4be', '#d3c2a7', '#e5dfd1', '#d8d2c7']
    const baseStone = stones[variant % 4]
    a.fillStyle = '#ede5d5'; a.fillRect(0, roofH, w, 12)
    a.fillStyle = baseStone; a.fillRect(0, roofH + 12, w, h - roofH - 12)
    rg.fillStyle = '#e0e0e0'; rg.fillRect(0, roofH, w, h - roofH)
    for (let y = roofH + 22; y < h; y += 18) {
      a.fillStyle = 'rgba(110,98,80,0.18)'; a.fillRect(0, y, w, 2)
    }
    const cols = 8, rows = 5, rowTop = roofH + 26, rowH = 62
    for (let row = 0; row < rows; row++) {
      const wy = rowTop + row * rowH
      for (let col = 0; col < cols; col++) {
        const wx = 14 + col * (w / cols)
        a.fillStyle = '#ede6d8'; a.fillRect(wx - 3, wy - 4, 38, 4)
        a.fillStyle = '#252a33'; a.fillRect(wx, wy, 32, 46)
        winRect(wx + 3, wy + 3, 12, 40, '#2a3644', '#ffd78a', '#303030', 0.16, false)
        winRect(wx + 17, wy + 3, 12, 40, '#2a3644', '#ffd78a', '#303030', 0.16, false)
        a.fillStyle = '#232830'; a.fillRect(wx + 14, wy + 2, 4, 42)
      }
      if (row === 1 || row === 3) {
        a.fillStyle = '#1f232a'; a.fillRect(0, wy + 34, w, 3); a.fillRect(0, wy + 46, w, 4)
        for (let bx = 0; bx < w; bx += 8) a.fillRect(bx, wy + 34, 2, 14)
      }
    }
    // Ground-floor café/shop stone arcades
    a.fillStyle = '#c4b8a2'; a.fillRect(0, h - 82, w, 82)
    for (let col = 0; col < cols; col += 2) {
      const wx = 16 + col * (w / cols)
      winRect(wx, h - 64, 56, 56, '#23272e', '#ffcf7a', '#2c2c2c', variant === 1 ? 0.65 : 0.45)
    }
  } else {
    // city_sf: Daylight San Francisco Financial District glass & granite
    const isGranite = variant % 2 === 1
    a.fillStyle = isGranite ? '#7a685c' : '#5e768c'
    a.fillRect(0, 0, w, h)
    rg.fillStyle = isGranite ? '#c8c8c8' : '#545454'
    rg.fillRect(0, 0, w, h)
    const pierW = 32, floorH = 26
    for (let x = 0; x < w; x += pierW) {
      a.fillStyle = isGranite ? '#8e7b6e' : '#b8c1ca'
      a.fillRect(x, 0, 7, h)
    }
    for (let y = 0; y < h; y += floorH) {
      a.fillStyle = isGranite ? '#68584d' : '#96a2ad'
      a.fillRect(0, y, w, 6)
      for (let x = 7; x < w; x += pierW) {
        a.fillStyle = isGranite ? '#2c3d4f' : '#2d4b66'
        a.fillRect(x, y + 6, pierW - 8, floorH - 7)
        a.fillStyle = 'rgba(205,228,248,0.28)'
        a.fillRect(x + 2, y + 8, pierW - 14, 5)
      }
    }
  }

  const map = new T.CanvasTexture(albedoC)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8

  const emissiveMap = new T.CanvasTexture(emitC)
  emissiveMap.wrapS = emissiveMap.wrapT = T.RepeatWrapping
  emissiveMap.colorSpace = T.SRGBColorSpace
  emissiveMap.anisotropy = 8

  const roughnessMap = new T.CanvasTexture(roughC)
  roughnessMap.wrapS = roughnessMap.wrapT = T.RepeatWrapping
  roughnessMap.colorSpace = T.NoColorSpace
  roughnessMap.anisotropy = 8

  return { map, emissiveMap, roughnessMap }
}

/**
 * Generates paved urban street-grid & sidewalk ground texture for Earth city tracks.
 */
export function cityGroundTexture(style = 'city_neon') {
  return makeCanvasTex(512, 512, (ctx, w, h) => {
    const pal = style === 'city_paris'
      ? { block: '#54504a', road: '#2f3237', curb: '#7d776e', line: '#9c968b' }
      : style === 'city_nyc'
      ? { block: '#3b3e46', road: '#23262b', curb: '#636872', line: '#8e7d52' }
      : { block: '#2a2f38', road: '#1b1f26', curb: '#4f5664', line: '#7c8798' }

    ctx.fillStyle = pal.block
    ctx.fillRect(0, 0, w, h)
    // Concrete sidewalk grid slabs inside each city block
    ctx.strokeStyle = pal.curb
    ctx.lineWidth = 10
    ctx.strokeRect(48, 48, 176, 176)
    ctx.strokeRect(288, 48, 176, 176)
    ctx.strokeRect(48, 288, 176, 176)
    ctx.strokeRect(288, 288, 176, 176)

    // Orthogonal city avenues
    ctx.fillStyle = pal.road
    ctx.fillRect(0, 0, 44, h); ctx.fillRect(236, 0, 40, h); ctx.fillRect(468, 0, 44, h)
    ctx.fillRect(0, 0, w, 44); ctx.fillRect(0, 236, w, 40); ctx.fillRect(0, 468, w, 44)

    // Subtle dashed avenue lane markings & pedestrian crosswalks
    ctx.fillStyle = pal.line
    for (let p = 52; p < h - 48; p += 28) {
      if (p > 224 && p < 280) continue
      ctx.fillRect(255, p, 3, 14)
      ctx.fillRect(p, 255, 14, 3)
    }
    for (let k = 0; k < 5; k++) {
      ctx.fillRect(241 + k * 7, 36, 3, 8)
      ctx.fillRect(241 + k * 7, 228, 3, 8)
      ctx.fillRect(36, 241 + k * 7, 8, 3)
      ctx.fillRect(228, 241 + k * 7, 8, 3)
    }
  })
}

function mergeCityParts(parts) {
  const geos = []
  const mat = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), pVec = new T.Vector3(), sVec = new T.Vector3()
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone()
    e.set(p.rx || 0, p.ry || 0, p.rz || 0)
    q.setFromEuler(e)
    pVec.set(p.x || 0, p.y || 0, p.z || 0)
    sVec.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1)
    mat.compose(pVec, q, sVec)
    g.applyMatrix4(mat)
    if (!g.attributes.normal) g.computeVertexNormals()
    const count = g.attributes.position.count
    if (!g.attributes.uv) {
      g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(count * 2), 2))
    } else if (p.uvRect) {
      const [u0, v0, u1, v1] = p.uvRect
      const uv = g.attributes.uv
      for (let i = 0; i < count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0))
    } else if (p.uvScale) {
      const [su, sv] = p.uvScale
      const uv = g.attributes.uv
      for (let i = 0; i < count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv)
    }
    const colArr = new Float32Array(count * 3)
    const [r, gr, b] = p.color || [1, 1, 1]
    for (let i = 0; i < count; i++) {
      colArr[i * 3] = r; colArr[i * 3 + 1] = gr; colArr[i * 3 + 2] = b
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colArr, 3))
    geos.push(g)
    if (p.dispose !== false) p.geo.dispose()
  }
  const merged = mergeGeometries(geos, false)
  for (const g of geos) g.dispose()
  return merged
}

function cityArchetypeGeometry(style, variant) {
  if (style === 'city_neon') {
    if (variant === 0) {
      // Sleek rectangular glass high-rise with setback mechanical penthouse & twin roof antennas
      return mergeCityParts([
        { geo: new T.BoxGeometry(10, 42, 9), y: 21, uvScale: [1, 3.2], color: [1, 1, 1] },
        { geo: new T.BoxGeometry(7.2, 4.5, 6.4), y: 44.2, uvScale: [0.6, 0.3], color: [0.76, 0.80, 0.86] },
        { geo: new T.BoxGeometry(10.3, 0.9, 9.3), y: 42.1, uvRect: [0.02, 0.45, 0.14, 0.55], color: [0.42, 0.46, 0.54] },
        { geo: new T.CylinderGeometry(0.14, 0.25, 6.5, 6), x: -2.2, y: 49.5, z: -1.5, uvRect: [0.02, 0.46, 0.06, 0.5], color: [0.8, 0.84, 0.9] },
        { geo: new T.BoxGeometry(0.45, 0.45, 0.45), x: -4.4, y: 42.8, z: -4.0, uvRect: [0.02, 0.46, 0.04, 0.48], color: [1.0, 0.25, 0.2] }
      ])
    }
    if (variant === 1) {
      // Everyday Japanese tiled-concrete mid-rise (Manshon) with parapet, water tank & HVAC boxes
      return mergeCityParts([
        { geo: new T.BoxGeometry(13.5, 22, 9.5), y: 11, uvScale: [1.2, 1.5], color: [1, 1, 1] },
        { geo: new T.BoxGeometry(13.9, 0.8, 9.9), y: 22.3, uvRect: [0.02, 0.44, 0.12, 0.5], color: [0.76, 0.78, 0.82] },
        { geo: new T.BoxGeometry(4.2, 2.8, 3.6), x: -2.5, y: 24.0, uvRect: [0.02, 0.44, 0.12, 0.5], color: [0.65, 0.68, 0.74] },
        { geo: new T.CylinderGeometry(1.1, 1.1, 2.2, 10), x: 3.4, y: 23.8, uvRect: [0.02, 0.44, 0.12, 0.5], color: [0.82, 0.85, 0.88] }
      ])
    }
    if (variant === 2) {
      // Dark granite/steel business tower with podium base & recessed notched crown
      return mergeCityParts([
        { geo: new T.BoxGeometry(12.5, 9, 12.5), y: 4.5, uvRect: [0, 0, 1, 0.24], color: [0.95, 0.96, 1] },
        { geo: new T.BoxGeometry(10.5, 27, 10.5), y: 22.5, uvScale: [1, 2.2], color: [1, 1, 1] },
        { geo: new T.BoxGeometry(8.2, 8.5, 8.2), y: 40.2, uvScale: [0.8, 0.7], color: [0.9, 0.92, 0.96] },
        { geo: new T.BoxGeometry(8.5, 0.7, 8.5), y: 44.8, uvRect: [0.02, 0.44, 0.1, 0.5], color: [0.46, 0.50, 0.58] }
      ])
    }
    // Variant 3: Shinjuku commercial mid-rise block with awning & rooftop billboard frame
    return mergeCityParts([
      { geo: new T.BoxGeometry(11.5, 25, 10.5), y: 12.5, uvScale: [1, 1.7], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(12.2, 0.7, 11.2), y: 4.8, uvRect: [0.02, 0.1, 0.2, 0.18], color: [0.35, 0.38, 0.44] },
      { geo: new T.BoxGeometry(6.8, 3.2, 1.6), y: 26.8, z: 2.2, uvRect: [0.02, 0.45, 0.15, 0.52], color: [0.30, 0.34, 0.40] }
    ])
  }

  if (style === 'city_nyc') {
    if (variant === 0) {
      // Sleek modern glass supertall with setback mechanical crown & antenna spire
      return mergeCityParts([
        { geo: new T.BoxGeometry(11.5, 48, 11.5), y: 24, uvScale: [1, 3.2], color: [1, 1, 1] },
        { geo: new T.BoxGeometry(8.4, 5.5, 8.4), y: 50.6, uvRect: [0.02, 0.22, 0.5, 0.45], color: [0.76, 0.80, 0.88] },
        { geo: new T.CylinderGeometry(0.16, 0.48, 10, 6), y: 58.2, uvRect: [0.02, 0.44, 0.08, 0.5], color: [0.78, 0.82, 0.88] }
      ])
    }
    if (variant === 1) {
      // Classic Art-Deco limestone tiered setback skyscraper
      return mergeCityParts([
        { geo: new T.BoxGeometry(14, 12, 12.5), y: 6, uvRect: [0, 0, 1, 0.3], color: [1, 1, 1] },
        { geo: new T.BoxGeometry(11.4, 24, 10.2), y: 24, uvScale: [0.95, 2.0], color: [1, 1, 1] },
        { geo: new T.BoxGeometry(8.4, 10, 7.6), y: 41, uvScale: [0.75, 0.9], color: [0.96, 0.96, 0.98] },
        { geo: new T.BoxGeometry(5.6, 5.5, 5.2), y: 48.6, uvScale: [0.55, 0.55], color: [0.92, 0.93, 0.96] },
        { geo: new T.CylinderGeometry(0.18, 0.55, 7, 8), y: 54.8, uvRect: [0.02, 0.44, 0.12, 0.5], color: [0.78, 0.78, 0.82] }
      ])
    }
    if (variant === 2) {
      // Pre-war Manhattan red-brick apartment block + wooden rooftop water tower on steel trestle
      const wtParts = [
        { geo: new T.BoxGeometry(13.5, 19, 10.5), y: 9.5, uvScale: [1.1, 1.35], color: [1, 1, 1] },
        { geo: new T.BoxGeometry(14.0, 0.9, 11.0), y: 19.3, uvRect: [0.02, 0.18, 0.16, 0.25], color: [0.74, 0.70, 0.64] },
        { geo: new T.BoxGeometry(4.2, 2.4, 4.2), x: -2.8, y: 20.6, uvRect: [0.02, 0.04, 0.18, 0.18], color: [0.46, 0.28, 0.22] },
        { geo: new T.CylinderGeometry(1.45, 1.45, 2.6, 10), x: 3.1, y: 22.8, uvRect: [0.02, 0.44, 0.1, 0.5], color: [0.58, 0.42, 0.28] },
        { geo: new T.ConeGeometry(1.65, 1.15, 10), x: 3.1, y: 24.6, uvRect: [0.02, 0.44, 0.1, 0.5], color: [0.32, 0.34, 0.38] }
      ]
      for (const sx of [-0.7, 0.7]) for (const sz of [-0.7, 0.7]) {
        wtParts.push({ geo: new T.BoxGeometry(0.18, 2.2, 0.18), x: 3.1 + sx, y: 20.5, z: sz, uvRect: [0.02, 0.44, 0.1, 0.5], color: [0.28, 0.30, 0.35] })
      }
      return mergeCityParts(wtParts)
    }
    // Variant 3: Mid-century dark bronze International Style slab tower on recessed plinth
    return mergeCityParts([
      { geo: new T.BoxGeometry(10.5, 4.5, 9.0), y: 2.25, uvRect: [0, 0, 1, 0.16], color: [0.72, 0.72, 0.76] },
      { geo: new T.BoxGeometry(13.2, 33, 9.6), y: 21, uvScale: [1.15, 2.4], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(12.2, 2.4, 8.8), y: 38.7, uvRect: [0.02, 0.44, 0.2, 0.54], color: [0.30, 0.28, 0.30] }
    ])
  }

  // city_paris: 4 distinct Parisian Haussmann / Beaux-Arts architectural archetypes (all uniform 5-7 story height)
  if (variant === 0) {
    // Long classic Haussmann boulevard block with Mansard roof & terracotta chimney stacks
    const mansard = new T.CylinderGeometry(0.76, 1.0, 4.2, 4)
    const parts = [
      { geo: new T.BoxGeometry(17.5, 14.5, 13.0), y: 7.25, uvRect: [0, 0, 1, 0.73], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(18.1, 0.8, 13.6), y: 14.9, uvRect: [0.05, 0.22, 0.95, 0.28], color: [0.92, 0.89, 0.82] },
      { geo: mansard, y: 17.4, ry: PI / 4, sx: 17.6 / Math.SQRT2, sz: 13.1 / Math.SQRT2, uvRect: [0, 0.77, 1, 0.99], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(13.2, 0.45, 9.8), y: 19.7, uvRect: [0.1, 0.85, 0.9, 0.95], color: [0.42, 0.47, 0.55] }
    ]
    for (const cx of [-4.2, 0, 4.2]) {
      parts.push({ geo: new T.BoxGeometry(1.1, 1.7, 0.9), x: cx, y: 20.6, uvRect: [0.05, 0.25, 0.2, 0.32], color: [0.76, 0.68, 0.58] })
      parts.push({ geo: new T.CylinderGeometry(0.12, 0.14, 0.65, 6), x: cx - 0.25, y: 21.7, uvRect: [0.05, 0.25, 0.1, 0.3], color: [0.72, 0.38, 0.28] })
      parts.push({ geo: new T.CylinderGeometry(0.12, 0.14, 0.65, 6), x: cx + 0.25, y: 21.7, uvRect: [0.05, 0.25, 0.1, 0.3], color: [0.72, 0.38, 0.28] })
    }
    return mergeCityParts(parts)
  }
  if (variant === 1) {
    // Haussmann Corner Rotunda with cylindrical stone drum & domed zinc cupola
    const mansard = new T.CylinderGeometry(0.76, 1.0, 4.0, 4)
    return mergeCityParts([
      { geo: new T.BoxGeometry(14.5, 14.5, 13.5), y: 7.25, uvRect: [0, 0, 1, 0.73], color: [1, 1, 1] },
      { geo: mansard, y: 16.5, ry: PI / 4, sx: 14.6 / Math.SQRT2, sz: 13.6 / Math.SQRT2, uvRect: [0, 0.77, 1, 0.99], color: [1, 1, 1] },
      { geo: new T.CylinderGeometry(3.8, 3.8, 15.2, 12), x: 5.5, y: 7.6, z: 5.0, uvRect: [0, 0, 0.65, 0.73], color: [1, 1, 1] },
      { geo: new T.SphereGeometry(3.9, 12, 8, 0, PI * 2, 0, PI * 0.52), x: 5.5, y: 15.2, z: 5.0, sy: 1.15, uvRect: [0.1, 0.8, 0.9, 0.98], color: [0.36, 0.43, 0.52] }
    ])
  }
  if (variant === 2) {
    // Beaux-Arts U-wing boulevard block with crisp limestone cornice & Mansard roof
    const mansard = new T.CylinderGeometry(0.76, 1.0, 3.8, 4)
    return mergeCityParts([
      { geo: new T.BoxGeometry(19.0, 13.8, 12.0), y: 6.9, uvRect: [0, 0, 1, 0.73], color: [1, 1, 1] },
      { geo: new T.BoxGeometry(19.5, 0.75, 12.5), y: 14.1, uvRect: [0.05, 0.22, 0.95, 0.28], color: [0.92, 0.89, 0.82] },
      { geo: mansard, y: 16.3, ry: PI / 4, sx: 19.1 / Math.SQRT2, sz: 12.1 / Math.SQRT2, uvRect: [0, 0.77, 1, 0.99], color: [1, 1, 1] }
    ])
  }
  // Variant 3: Crisp limestone-and-glass Parisian avenue block matching uniform cornice height
  return mergeCityParts([
    { geo: new T.BoxGeometry(15.5, 14.5, 12.5), y: 7.25, uvRect: [0, 0, 1, 0.74], color: [1, 1, 1] },
    { geo: new T.BoxGeometry(16.0, 1.6, 13.0), y: 15.3, uvRect: [0, 0.78, 1, 0.98], color: [0.42, 0.48, 0.56] }
  ])
}

/**
 * Populates a city circuit with 4 distinct architectural InstancedMeshes aligned cleanly
 * to the street frontage and orthogonal background city grid, plus urban streetlights and trees.
 */
export function buildCityDistricts(scene, t, loc, { ground, clearance, waterLevel }) {
  const style = loc.propType
  const rand = cityRng(t.id * 97 + 41)
  const slots = [[], [], [], []]

  // Pass 1: Continuous boulevard frontage aligned cleanly to the road tangent on both sides
  const stepS = style === 'city_paris' ? 25 : 22
  for (let s = 26; s < t.length - 18; s += stepS) {
    for (const side of [-1, 1]) {
      const dist = t.width + (style === 'city_paris' ? 14.5 : 15 + rand() * 5)
      const p = t.at(s, side * dist)
      const clear = clearance(p.x, p.z)
      const gy = ground(p.x, p.z)
      if (clear <= 11.5 || (loc.waterColor != null && gy <= waterLevel + 0.35)) continue
      const v = floor(rand() * 4)
      const yaw = -p.yaw + (side > 0 ? PI : 0)
      let sx = 0.88 + rand() * 0.30, sy = 0.85 + rand() * 0.45, sz = 0.88 + rand() * 0.25
      if (style === 'city_paris') {
        sx = 0.92 + rand() * 0.22; sy = 0.88 + rand() * 0.22; sz = 0.9 + rand() * 0.18
      } else if (style === 'city_neon') {
        sy = v === 1 || v === 3 ? 0.65 + rand() * 0.55 : 0.72 + rand() * 0.85
      } else {
        sy = v === 2 ? 0.68 + rand() * 0.45 : 0.72 + rand() * 0.88
      }
      const maxS = min(1.35, clear / 11.5)
      sx = min(sx, maxS); sz = min(sz, maxS)
      slots[v].push({ x: p.x, y: gy - 0.25, z: p.z, yaw, sx, sy, sz, shade: 0.88 + rand() * 0.14 })
    }
  }

  // Pass 2: Orthogonal city block grid with clear cross-avenues & natural downtown clusters
  const cell = style === 'city_paris' ? 32 : 30
  const gridRot = [0, PI / 2, PI, -PI / 2]
  const peaks = style === 'city_neon'
    ? [[120, -280, 1.5], [460, -40, 1.4], [-110, 40, 1.3]]
    : [[190, -180, 1.55], [410, -320, 1.4], [-70, -120, 1.35]]

  for (let gx = -520; gx <= 920; gx += cell) {
    for (let gz = -820; gz <= 560; gz += cell) {
      const ix = Math.round((gx + 520) / cell), iz = Math.round((gz + 820) / cell)
      if (ix % 4 === 0 || iz % 4 === 0) continue // Open arterial avenues
      const px = gx + (rand() - 0.5) * 4, pz = gz + (rand() - 0.5) * 4
      if (hypot(px - 205, pz + 125) > 770) continue
      const clear = clearance(px, pz)
      if (clear < 22) continue
      const gy = ground(px, pz)
      if (loc.waterColor != null && gy <= waterLevel + 0.45) continue

      const v = floor(rand() * 4)
      const yaw = gridRot[(ix + iz + floor(rand() * 4)) & 3]
      let clusterBoost = 0.72
      if (style !== 'city_paris') {
        for (const [kx, kz, mul] of peaks) {
          const d = hypot(px - kx, pz - kz)
          clusterBoost = max(clusterBoost, 0.75 + mul * Math.exp(-(d * d) / (230 * 230)))
        }
      }
      let sx = 0.9 + rand() * 0.4, sz = 0.9 + rand() * 0.38, sy
      if (style === 'city_paris') {
        sx = 0.95 + rand() * 0.28; sz = 0.92 + rand() * 0.25; sy = 0.86 + rand() * 0.24
      } else if (style === 'city_neon') {
        sy = (v === 1 || v === 3 ? 0.55 + rand() * 0.55 : 0.70 + rand() * 0.95) * clusterBoost
      } else {
        sy = (v === 2 ? 0.65 + rand() * 0.42 : 0.72 + rand() * 1.05) * clusterBoost
      }
      slots[v].push({ x: px, y: gy - 0.25, z: pz, yaw, sx, sy, sz, shade: 0.84 + rand() * 0.18 })
    }
  }

  const obj = new T.Object3D()
  const col = new T.Color()
  const emitInt = style === 'city_neon' ? 0.55 : style === 'city_nyc' ? 0.46 : 0.26
  for (let v = 0; v < 4; v++) {
    const list = slots[v]
    if (!list.length) continue
    const geo = cityArchetypeGeometry(style, v)
    const { map, emissiveMap, roughnessMap } = cityFacadeSet(style, v)
    const mat = new T.MeshStandardMaterial({
      color: 0xffffff,
      map,
      emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: emitInt,
      roughnessMap,
      roughness: 0.88,
      metalness: style === 'city_paris' ? 0.06 : v === 0 ? 0.45 : 0.22,
      vertexColors: true
    })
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
    inst.castShadow = true
    inst.receiveShadow = true
    scene.add(inst)
  }

  // Street-level life: boulevard streetlamps across all 3 cities + Champs-Élysées chestnut trees in Paris
  const streetGroup = new T.Group()
  const poleMat = metal(0x282d36, 0.55, 0.42)
  const lampColor = style === 'city_paris' ? 0xffd28a : style === 'city_nyc' ? 0xffda9e : 0xfff0d4
  const lampMat = new T.MeshBasicMaterial({ color: lampColor })
  for (let s = 18; s < t.length - 12; s += 44) {
    const sign = (Math.floor(s / 44) % 2) ? 1 : -1
    const p = t.at(s, sign * (t.width + 1.8))
    const h = t.height(s)
    box(streetGroup, poleMat, 0.24, 6.2, 0.24, p.x, h + 3.0, p.z)
    const arm = box(streetGroup, poleMat, 1.9, 0.16, 0.16, p.x - cos(p.yaw) * sign * 0.85, h + 6.0, p.z - sin(p.yaw) * sign * 0.85)
    arm.rotation.y = -p.yaw
    const bulb = box(streetGroup, lampMat, 0.65, 0.18, 0.36, p.x - cos(p.yaw) * sign * 1.55, h + 5.88, p.z - sin(p.yaw) * sign * 1.55)
    bulb.rotation.y = -p.yaw
  }
  batch(streetGroup)
  scene.add(streetGroup)

  if (style === 'city_paris') {
    const treeGeo = mergeCityParts([
      { geo: new T.CylinderGeometry(0.24, 0.34, 3.0, 7), y: 1.5, color: [0.36, 0.25, 0.16] },
      { geo: new T.IcosahedronGeometry(1.75, 1), y: 4.1, sx: 1.05, sy: 0.92, sz: 1.05, color: [0.22, 0.42, 0.20] },
      { geo: new T.IcosahedronGeometry(1.25, 1), x: 0.5, y: 4.8, z: 0.3, color: [0.26, 0.48, 0.23] }
    ])
    const treeSpots = []
    for (let s = 14; s < t.length - 12; s += 26) {
      for (const side of [-1, 1]) {
        const p = t.at(s, side * (t.width + 6.4))
        if (clearance(p.x, p.z) > 4.2) treeSpots.push({ x: p.x, y: ground(p.x, p.z) - 0.1, z: p.z })
      }
    }
    if (treeSpots.length) {
      const trees = new T.InstancedMesh(treeGeo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04 }), treeSpots.length)
      for (let i = 0; i < treeSpots.length; i++) {
        obj.position.set(treeSpots[i].x, treeSpots[i].y, treeSpots[i].z)
        obj.rotation.set(0, i * 1.1, 0)
        const sc = 0.88 + (i % 3) * 0.1
        obj.scale.set(sc, sc, sc)
        obj.updateMatrix()
        trees.setMatrixAt(i, obj.matrix)
      }
      trees.castShadow = true
      trees.receiveShadow = true
      scene.add(trees)
    }
  }
}
