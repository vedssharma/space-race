import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { metal, box, mesh } from './vehicle.js'
import { cityFacadeSet } from './cityBuilder.js'

const { PI, sin, cos, abs, max, min, atan2 } = Math

export function cityBuildingTexture(style = 'city_neon') {
  return cityFacadeSet(style, 0).map
}

export const earthLocations = [
  {
    id: 0,
    name: 'San Francisco Bay',
    bg: 0x6ea6d6,
    fog: { color: 0xb9d2e8, density: 0.00068 },
    skyDome: ['#195096', '#5693d1', '#e8c49e', '#92adc4'],
    stars: 'none',
    sunScale: 240,
    sunColor: 0xffe4bd,
    sunIntensity: 5.5,
    hemiSky: 0x99ccff,
    hemiGround: 0x5c5b48,
    hemiIntensity: 0.72,
    terrainMode: 'coastal',
    scaleMul: 0.72,
    waterColor: 0x164e78,
    propType: 'cypress',
    laneStyle: 'yellow',
    stoneColor: 0x727880,
    roadColor: 0x7c828a,
    dustColor: 0xc2b8a8,
    gritColor: 0x7a7468,
    palette: { low: [0.42, 0.56, 0.34], mid: [0.68, 0.62, 0.44], high: [0.76, 0.70, 0.58] },
    envStops: [[0, '#1a4f94'], [0.38, '#5a97d4'], [0.5, '#ebd0b0'], [0.58, '#4e6346'], [1, '#1d364d']]
  },
  {
    id: 1,
    name: 'Grand Canyon',
    bg: 0x8c4728,
    fog: { color: 0xc26e44, density: 0.0009 },
    skyDome: ['#2e1945', '#8f4135', '#f29552', '#a8522d'],
    stars: 'none',
    sunScale: 255,
    sunColor: 0xffb878,
    sunIntensity: 5.4,
    hemiSky: 0xf0a672,
    hemiGround: 0x6e311a,
    hemiIntensity: 0.62,
    terrainMode: 'canyon',
    scaleMul: 1.08,
    waterColor: null,
    propType: 'cactus',
    laneStyle: 'yellow',
    stoneColor: 0x9c4d2f,
    roadColor: 0x9e7d6c,
    dustColor: 0xd47d50,
    gritColor: 0x8c4625,
    palette: { low: [0.76, 0.36, 0.22], mid: [0.92, 0.52, 0.32], high: [0.98, 0.70, 0.48] },
    envStops: [[0, '#2c173d'], [0.36, '#964535'], [0.5, '#f29652'], [0.65, '#8a4224'], [1, '#3d1c0f']]
  },
  {
    id: 2,
    name: 'Tokyo Expressway',
    bg: 0x091020,
    fog: { color: 0x0d152b, density: 0.00088 },
    skyDome: ['#040814', '#0d1730', '#232b48', '#111626'],
    stars: 'faint',
    sunScale: 130,
    sunColor: 0x9fc2ff,
    sunIntensity: 3.1,
    hemiSky: 0x5c7ec7,
    hemiGround: 0x1c202b,
    hemiIntensity: 0.62,
    terrainMode: 'city',
    scaleMul: 0.045,
    waterColor: 0x0b182e,
    propType: 'city_neon',
    laneStyle: 'neon',
    stoneColor: 0x353b4d,
    roadColor: 0x5c6475,
    dustColor: 0x7090b8,
    gritColor: 0x44526b,
    palette: { low: [0.18, 0.21, 0.27], mid: [0.23, 0.26, 0.34], high: [0.30, 0.34, 0.44] },
    envStops: [[0, '#040814'], [0.42, '#132044'], [0.5, '#2b325c'], [0.58, '#171d2e'], [1, '#090c14']]
  },
  {
    id: 3,
    name: 'Giza Plateau',
    bg: 0x72a8db,
    fog: { color: 0xe3c898, density: 0.00088 },
    skyDome: ['#195bb0', '#5897d6', '#f2dbb0', '#d1aa71'],
    stars: 'none',
    sunScale: 300,
    sunColor: 0xfff0c4,
    sunIntensity: 5.9,
    hemiSky: 0xffe4b8,
    hemiGround: 0x997442,
    hemiIntensity: 0.68,
    terrainMode: 'dunes',
    scaleMul: 0.46,
    waterColor: null,
    propType: 'palm',
    laneStyle: 'desert',
    stoneColor: 0xc29e68,
    roadColor: 0xb59c78,
    dustColor: 0xe6c38e,
    gritColor: 0xa68353,
    palette: { low: [0.92, 0.77, 0.52], mid: [0.98, 0.84, 0.60], high: [1.0, 0.89, 0.68] },
    envStops: [[0, '#1a5bb0'], [0.4, '#6ea6db'], [0.51, '#f2d9aa'], [0.64, '#b88f56'], [1, '#6e522d']]
  },
  {
    id: 4,
    name: 'Swiss Alps',
    bg: 0x62a2e0,
    fog: { color: 0xc6e2f7, density: 0.00072 },
    skyDome: ['#0f3e87', '#4b8fd4', '#d8eeff', '#9ec5e6'],
    stars: 'none',
    sunScale: 240,
    sunColor: 0xffffff,
    sunIntensity: 5.5,
    hemiSky: 0xb8e0ff,
    hemiGround: 0x456143,
    hemiIntensity: 0.76,
    terrainMode: 'alpine',
    scaleMul: 1.18,
    waterColor: null,
    propType: 'pine',
    laneStyle: 'white',
    stoneColor: 0x79828c,
    roadColor: 0x727a82,
    dustColor: 0xe6eef5,
    gritColor: 0x8994a0,
    palette: { low: [0.30, 0.58, 0.28], mid: [0.56, 0.60, 0.64], high: [1.02, 1.04, 1.08] },
    envStops: [[0, '#10408a'], [0.38, '#5a9be0'], [0.5, '#e2f2ff'], [0.6, '#486b42'], [1, '#2d3a33']]
  },
  {
    id: 5,
    name: 'Paris Champs',
    bg: 0x563f6e,
    fog: { color: 0xc28a7c, density: 0.00068 },
    skyDome: ['#19244f', '#6b476e', '#eb9b7d', '#9e625c'],
    stars: 'none',
    sunScale: 240,
    sunColor: 0xffc69c,
    sunIntensity: 4.9,
    hemiSky: 0xe3a89a,
    hemiGround: 0x4a4540,
    hemiIntensity: 0.66,
    terrainMode: 'city',
    scaleMul: 0.05,
    waterColor: 0x264869,
    propType: 'city_paris',
    laneStyle: 'white',
    stoneColor: 0xb5aa98,
    roadColor: 0x73777d,
    dustColor: 0xc2b9ae,
    gritColor: 0x75706a,
    palette: { low: [0.46, 0.44, 0.40], mid: [0.56, 0.53, 0.48], high: [0.64, 0.61, 0.55] },
    envStops: [[0, '#19244f'], [0.38, '#7a4f73'], [0.51, '#eba184'], [0.62, '#5c5750'], [1, '#2b2926']]
  },
  {
    id: 6,
    name: 'New York Skyline',
    bg: 0x161f3d,
    fog: { color: 0x3b3550, density: 0.00076 },
    skyDome: ['#0a132c', '#263058', '#d48256', '#3c3448'],
    stars: 'faint',
    sunScale: 195,
    sunColor: 0xffb482,
    sunIntensity: 4.3,
    hemiSky: 0x92a8e8,
    hemiGround: 0x333540,
    hemiIntensity: 0.68,
    terrainMode: 'city',
    scaleMul: 0.05,
    waterColor: 0x152c45,
    propType: 'city_nyc',
    laneStyle: 'yellow',
    stoneColor: 0x5c6270,
    roadColor: 0x676d78,
    dustColor: 0x9aa2ad,
    gritColor: 0x595f69,
    palette: { low: [0.28, 0.30, 0.35], mid: [0.38, 0.41, 0.46], high: [0.48, 0.51, 0.58] },
    envStops: [[0, '#0a122b'], [0.38, '#363a6b'], [0.5, '#de885b'], [0.6, '#363a42'], [1, '#191b21']]
  },
  {
    id: 7,
    name: 'Yosemite Valley',
    bg: 0x5696d1,
    fog: { color: 0xaed2ed, density: 0.00074 },
    skyDome: ['#145096', '#4a91d4', '#cfe8fa', '#86b5db'],
    stars: 'none',
    sunScale: 235,
    sunColor: 0xfff6e0,
    sunIntensity: 5.3,
    hemiSky: 0x9dd1ff,
    hemiGround: 0x3b5436,
    hemiIntensity: 0.72,
    terrainMode: 'yosemite',
    scaleMul: 1.24,
    waterColor: null,
    propType: 'pine',
    laneStyle: 'yellow',
    stoneColor: 0x9ba0a6,
    roadColor: 0x767c82,
    dustColor: 0xc2b8a5,
    gritColor: 0x756f64,
    palette: { low: [0.28, 0.52, 0.25], mid: [0.64, 0.64, 0.62], high: [0.88, 0.88, 0.88] },
    envStops: [[0, '#165299'], [0.38, '#559ad9'], [0.5, '#d1eafc'], [0.6, '#48633e'], [1, '#2a3328']]
  },
  {
    id: 8,
    name: 'Mount Fuji Pass',
    bg: 0x595285,
    fog: { color: 0xe3b4bf, density: 0.00078 },
    skyDome: ['#16265c', '#695c94', '#f5a8ba', '#ffd4b5'],
    stars: 'none',
    sunScale: 260,
    sunColor: 0xffd2b8,
    sunIntensity: 5.0,
    hemiSky: 0xf7b8cc,
    hemiGround: 0x3d543b,
    hemiIntensity: 0.72,
    terrainMode: 'fuji',
    scaleMul: 0.92,
    waterColor: 0x1e385c,
    propType: 'sakura',
    laneStyle: 'white',
    stoneColor: 0x626770,
    roadColor: 0x6d727a,
    dustColor: 0xe8cdd6,
    gritColor: 0x7a757a,
    palette: { low: [0.28, 0.54, 0.30], mid: [0.52, 0.50, 0.54], high: [0.98, 0.96, 1.0] },
    envStops: [[0, '#17275c'], [0.36, '#7a6396'], [0.5, '#f7b2c2'], [0.64, '#415c3e'], [1, '#222b25']]
  }
]

export function earthVisualsFor(planet, trackId = 0) {
  if (!planet || planet.id !== 'earth') return planet.visuals
  const loc = earthLocations[trackId] || earthLocations[0]
  return { ...planet.visuals, ...loc }
}

export function earthOutposts(scene, t, { ground, clearance }) {
  const foreground = new T.Group()
  const horizon = new T.Group()

  const concrete = metal(0xc8c5bc, 0.08, 0.85)
  const paleLimestone = metal(0xd8cfbd, 0.06, 0.88)
  const darkStone = metal(0x464b55, 0.08, 0.9)
  const darkSteel = metal(0x232834, 0.65, 0.38)
  const bronzeIron = metal(0x3f3932, 0.58, 0.44)
  const silver = metal(0xd4d8de, 0.78, 0.28)
  const gateRed = metal(0xc93b21, 0.35, 0.55)
  const sandStone = metal(0xd19f62, 0.04, 0.92)
  const ochreStone = metal(0xc97b3b, 0.04, 0.92)
  const buffStone = metal(0xe4b882, 0.04, 0.9)
  const canyonRock = metal(0x9e4b2c, 0.05, 0.92)
  const darkRedRock = metal(0x742d1a, 0.05, 0.94)
  const granite = metal(0x969aa1, 0.06, 0.9)
  const timber = metal(0x6b4528, 0.04, 0.88)
  const sequoiaBark = metal(0x6d3520, 0.04, 0.9)
  const foliage = metal(0x24592c, 0.03, 0.9)
  const roofWhite = metal(0xeef4fa, 0.05, 0.75)
  const skytreeWhite = metal(0xdce6f0, 0.35, 0.45)
  const roofRed = metal(0xb32a20, 0.15, 0.65)
  const slateRoof = metal(0x3a4454, 0.18, 0.62)
  const libertyGreen = metal(0x5ba693, 0.22, 0.65)
  const glassBlue = new T.MeshStandardMaterial({ color: 0x3b5875, metalness: 0.72, roughness: 0.16 })
  const sfBayGlass = new T.MeshStandardMaterial({ color: 0x628fb3, metalness: 0.68, roughness: 0.18 })
  const louvreGlass = new T.MeshStandardMaterial({ color: 0x76b8e0, metalness: 0.65, roughness: 0.12, transparent: true, opacity: 0.86 })
  const waterGlow = new T.MeshBasicMaterial({ color: 0xc2ebff })
  const goldMat = new T.MeshBasicMaterial({ color: 0xffd166 })
  const warmWhiteLight = new T.MeshBasicMaterial({ color: 0xfff0d4 })
  const winWarm = new T.MeshBasicMaterial({ color: 0xffe099 })
  const beaconRed = new T.MeshBasicMaterial({ color: 0xff3322 })

  const facadeMat = (style, variant, emitInt, metalness = 0.25) => {
    const { map, emissiveMap, roughnessMap } = cityFacadeSet(style, variant)
    return new T.MeshStandardMaterial({
      color: 0xffffff,
      map,
      emissiveMap,
      emissive: emitInt > 0 ? 0xffffff : 0x000000,
      emissiveIntensity: emitInt,
      roughnessMap,
      roughness: 0.88,
      metalness
    })
  }

  const sfGlassMat = t.id === 0 ? facadeMat('city_sf', 0, 0, 0.48) : null
  const sfGraniteMat = t.id === 0 ? facadeMat('city_sf', 1, 0, 0.16) : null
  const tokyoGlassMat = t.id === 2 ? facadeMat('city_neon', 0, 0.54, 0.45) : null
  const tokyoConcreteMat = t.id === 2 ? facadeMat('city_neon', 1, 0.46, 0.12) : null
  const tokyoDarkMat = t.id === 2 ? facadeMat('city_neon', 2, 0.50, 0.28) : null
  const parisStoneMat = t.id === 5 ? facadeMat('city_paris', 0, 0.25, 0.06) : null
  const parisOchreMat = t.id === 5 ? facadeMat('city_paris', 1, 0.25, 0.06) : null
  const nycGlassMat = t.id === 6 ? facadeMat('city_nyc', 0, 0.48, 0.45) : null
  const nycLimestoneMat = t.id === 6 ? facadeMat('city_nyc', 1, 0.44, 0.14) : null
  const nycBrickMat = t.id === 6 ? facadeMat('city_nyc', 2, 0.42, 0.08) : null
  const nycBronzeMat = t.id === 6 ? facadeMat('city_nyc', 3, 0.44, 0.34) : null

  const span = (parent, m, x1, y1, z1, x2, y2, z2, r = 0.25) => {
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1
    const len = Math.hypot(dx, dy, dz)
    if (len < 1e-4) return null
    const s = mesh(parent, new T.CylinderGeometry(r, r, len, 6), m, (x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5)
    s.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx, dy, dz).normalize())
    return s
  }

  const cableCurve = (parent, m, pts, radius = 0.22, segs = 16) => {
    const curve = new T.CatmullRomCurve3(pts.map(([x, y, z]) => new T.Vector3(x, y, z)))
    return mesh(parent, new T.TubeGeometry(curve, segs, radius, 6, false), m)
  }

  const uvBox = (parent, m, w, h, l, x, y, z, uvRect = null, uvScale = null) => {
    const g = new T.BoxGeometry(w, h, l)
    const uv = g.attributes.uv
    if (uvRect) {
      const [u0, v0, u1, v1] = uvRect
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0))
    } else if (uvScale) {
      const [su, sv] = uvScale
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv)
    }
    return mesh(parent, g, m, x, y, z)
  }

  const batchGroup = (group, { castShadow = true } = {}) => {
    group.updateMatrixWorld(true)
    const collected = []
    group.traverse(child => { if (child.isMesh) collected.push(child) })
    const buckets = new Map()
    for (const child of collected) {
      const raw = child.geometry
      const g = raw.index ? raw.toNonIndexed() : raw.clone()
      g.applyMatrix4(child.matrixWorld)
      if (!g.attributes.normal) g.computeVertexNormals()
      const hasUv = Boolean(g.attributes.uv && (child.material.map || child.material.emissiveMap))
      const hasColor = Boolean(g.attributes.color)
      if (!hasUv && g.attributes.uv) g.deleteAttribute('uv')
      const key = `${child.material.uuid}:${hasUv ? 'u' : 'n'}:${hasColor ? 'c' : 'n'}`
      if (!buckets.has(key)) buckets.set(key, { mat: child.material, geos: [] })
      buckets.get(key).geos.push(g)
      child.geometry.dispose()
    }
    group.clear()
    for (const { mat, geos } of buckets.values()) {
      const merged = mergeGeometries(geos, false)
      const item = mesh(group, merged, mat)
      item.castShadow = castShadow
      item.receiveShadow = true
      for (const g of geos) g.dispose()
    }
  }

  // Sculpted reusable landmark geometries
  const halfDomeGeo = (radius, height) => {
    const g = new T.SphereGeometry(radius, 24, 16, 0, PI * 2, 0, PI * 0.56)
    g.scale(1, height / radius, 1)
    const p = g.attributes.position
    const cols = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const sheer = z > -0.15
      if (z > 0) p.setZ(i, 0)
      if (sheer) {
        const streak = 0.88 + 0.14 * sin(x * 0.45 + y * 0.12)
        cols[i * 3] = 0.42 * streak; cols[i * 3 + 1] = 0.44 * streak; cols[i * 3 + 2] = 0.48 * streak
      } else {
        const hi = min(1, max(0, y / height))
        cols[i * 3] = 0.72 + hi * 0.18; cols[i * 3 + 1] = 0.72 + hi * 0.18; cols[i * 3 + 2] = 0.70 + hi * 0.17
      }
    }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
    g.computeVertexNormals()
    return g
  }

  const matterhornGeo = (radius, height) => {
    const g = new T.ConeGeometry(radius, height, 20, 14)
    g.translate(0, height * 0.5, 0)
    const p = g.attributes.position
    const cols = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const u = min(1, max(0, y / height))
      const ang = atan2(z, x)
      const ridge = 0.76 + 0.34 * Math.pow(abs(cos(ang * 2 + 0.35)), 1.9)
      const pinch = u < 0.7 ? 1 : 1 - (u - 0.7) * 0.18
      x = x * ridge * pinch + u * u * radius * 0.24
      z = z * ridge * pinch - u * u * radius * 0.08
      p.setXYZ(i, x, y, z)
      const snowGate = 0.46 + 0.10 * sin(ang * 4 + 0.5)
      if (u > snowGate) {
        cols[i * 3] = 0.94; cols[i * 3 + 1] = 0.97; cols[i * 3 + 2] = 1.0
      } else {
        const rock = 0.32 + u * 0.18
        cols[i * 3] = rock; cols[i * 3 + 1] = rock + 0.03; cols[i * 3 + 2] = rock + 0.08
      }
    }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
    g.computeVertexNormals()
    return g
  }

  const fujiVolcanoGeo = (baseR = 355, height = 208, craterR = 46) => {
    const profile = []
    for (let i = 0; i <= 18; i++) {
      const f = i / 18
      const y = height * Math.pow(f, 1.48)
      const r = craterR + (baseR - craterR) * Math.pow(1 - f, 1.58)
      profile.push(new T.Vector2(r, y))
    }
    profile.push(new T.Vector2(craterR * 0.78, height - 3))
    profile.push(new T.Vector2(craterR * 0.45, height - 11))
    profile.push(new T.Vector2(0, height - 13))
    const g = new T.LatheGeometry(profile, 64)
    const p = g.attributes.position
    const cols = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const theta = atan2(z, x)
      const rad = Math.hypot(x, z)
      const snowLine = height * 0.54 + sin(theta * 7) * 14 + cos(theta * 11) * 9 + sin(theta * 3) * 7
      if (y > snowLine && rad > craterR * 0.5) {
        cols[i * 3] = 0.96; cols[i * 3 + 1] = 0.97; cols[i * 3 + 2] = 1.0
      } else if (y > snowLine) {
        cols[i * 3] = 0.62; cols[i * 3 + 1] = 0.63; cols[i * 3 + 2] = 0.68
      } else if (y < height * 0.28) {
        cols[i * 3] = 0.23; cols[i * 3 + 1] = 0.29; cols[i * 3 + 2] = 0.34
      } else {
        const tSlope = (y - height * 0.28) / (snowLine - height * 0.28)
        cols[i * 3] = 0.26 + tSlope * 0.14
        cols[i * 3 + 1] = 0.30 + tSlope * 0.10
        cols[i * 3 + 2] = 0.37 + tSlope * 0.10
      }
    }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
    g.computeVertexNormals()
    return g
  }

  const buildEiffel = (parent, x, z, scale = 1, matIron = bronzeIron) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      mesh(parent, new T.BoxGeometry(2.0 * scale, 2.2 * scale, 2.0 * scale), concrete, x + sx * 5.6 * scale, 0.2 * scale, z + sz * 5.6 * scale)
      span(parent, matIron, x + sx * 5.6 * scale, 1.2 * scale, z + sz * 5.6 * scale, x + sx * 3.8 * scale, 7.5 * scale, z + sz * 3.8 * scale, 0.62 * scale)
      span(parent, matIron, x + sx * 3.8 * scale, 7.5 * scale, z + sz * 3.8 * scale, x + sx * 2.5 * scale, 13.5 * scale, z + sz * 2.5 * scale, 0.52 * scale)
      span(parent, matIron, x + sx * 2.5 * scale, 13.5 * scale, z + sz * 2.5 * scale, x + sx * 1.45 * scale, 22.5 * scale, z + sz * 1.45 * scale, 0.40 * scale)
      span(parent, matIron, x + sx * 1.45 * scale, 22.5 * scale, z + sz * 1.45 * scale, x + sx * 0.55 * scale, 36.5 * scale, z + sz * 0.55 * scale, 0.26 * scale)
    }
    for (const side of [-1, 1]) {
      box(parent, matIron, 6.2 * scale, 0.85 * scale, 0.7 * scale, x, 10.6 * scale, z + side * 3.1 * scale)
      box(parent, matIron, 0.7 * scale, 0.85 * scale, 6.2 * scale, x + side * 3.1 * scale, 10.6 * scale, z)
    }
    box(parent, matIron, 6.6 * scale, 1.4 * scale, 6.6 * scale, x, 13.4 * scale, z)
    box(parent, goldMat, 6.8 * scale, 0.28 * scale, 6.8 * scale, x, 13.5 * scale, z)
    box(parent, matIron, 4.0 * scale, 1.2 * scale, 4.0 * scale, x, 22.4 * scale, z)
    box(parent, matIron, 1.8 * scale, 1.1 * scale, 1.8 * scale, x, 36.6 * scale, z)
    mesh(parent, new T.CylinderGeometry(0.16 * scale, 0.36 * scale, 4.8 * scale, 8), silver, x, 39.4 * scale, z)
    mesh(parent, new T.SphereGeometry(0.55 * scale, 10, 8), goldMat, x, 42.0 * scale, z)
  }

  const buildTokyoTower = (parent, x, z, scale = 1) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      span(parent, gateRed, x + sx * 6.8 * scale, -2 * scale, z + sz * 6.8 * scale, x + sx * 3.8 * scale, 12 * scale, z + sz * 3.8 * scale, 0.52 * scale)
      span(parent, roofWhite, x + sx * 3.8 * scale, 12 * scale, z + sz * 3.8 * scale, x + sx * 2.4 * scale, 22 * scale, z + sz * 2.4 * scale, 0.42 * scale)
      span(parent, gateRed, x + sx * 2.4 * scale, 22 * scale, z + sz * 2.4 * scale, x + sx * 1.1 * scale, 34 * scale, z + sz * 1.1 * scale, 0.30 * scale)
    }
    box(parent, gateRed, 6.2 * scale, 0.7 * scale, 6.2 * scale, x, 12 * scale, z)
    box(parent, roofWhite, 5.8 * scale, 2.2 * scale, 5.8 * scale, x, 22 * scale, z)
    box(parent, warmWhiteLight, 6.0 * scale, 0.45 * scale, 6.0 * scale, x, 22.1 * scale, z)
    box(parent, gateRed, 3.0 * scale, 1.5 * scale, 3.0 * scale, x, 34.5 * scale, z)
    mesh(parent, new T.CylinderGeometry(0.35 * scale, 0.75 * scale, 6 * scale, 6), roofWhite, x, 38 * scale, z)
    mesh(parent, new T.CylinderGeometry(0.16 * scale, 0.35 * scale, 5 * scale, 6), gateRed, x, 43.5 * scale, z)
    mesh(parent, new T.SphereGeometry(0.55 * scale, 8, 8), beaconRed, x, 46.2 * scale, z)
  }

  const buildTokyoSkytree = (parent, x, z, scale = 1) => {
    mesh(parent, new T.CylinderGeometry(16 * scale, 30 * scale, 32 * scale, 6), silver, x, 14 * scale, z)
    mesh(parent, new T.CylinderGeometry(6.5 * scale, 15 * scale, 175 * scale, 12), skytreeWhite, x, 116 * scale, z)
    // Dual authentic Tembo observation decks with restrained cool-white ring accents
    mesh(parent, new T.CylinderGeometry(14 * scale, 15.5 * scale, 9 * scale, 18), silver, x, 150 * scale, z)
    mesh(parent, new T.CylinderGeometry(14.6 * scale, 14.6 * scale, 1.8 * scale, 18), warmWhiteLight, x, 150 * scale, z)
    mesh(parent, new T.CylinderGeometry(10 * scale, 11 * scale, 7 * scale, 18), silver, x, 184 * scale, z)
    mesh(parent, new T.CylinderGeometry(10.5 * scale, 10.5 * scale, 1.4 * scale, 18), warmWhiteLight, x, 184 * scale, z)
    mesh(parent, new T.CylinderGeometry(1.5 * scale, 4.5 * scale, 62 * scale, 10), silver, x, 232 * scale, z)
    mesh(parent, new T.SphereGeometry(2.6 * scale, 8, 8), beaconRed, x, 264 * scale, z)
  }

  const buildShinjukuTMG = (parent, x, z, scale = 1, wallMat = tokyoConcreteMat) => {
    uvBox(parent, wallMat, 18 * scale, 18 * scale, 11 * scale, x, 9 * scale, z, null, [1.5, 1.4])
    for (const side of [-4.9 * scale, 4.9 * scale]) {
      uvBox(parent, wallMat, 6.8 * scale, 28 * scale, 9.2 * scale, x + side, 32 * scale, z, null, [0.7, 2.1])
      uvBox(parent, tokyoGlassMat || glassBlue, 4.8 * scale, 3.6 * scale, 8.6 * scale, x + side, 47.6 * scale, z, null, [0.5, 0.35])
      box(parent, darkSteel, 1.8 * scale, 4.2 * scale, 8.8 * scale, x + side - 2.3 * scale, 47.9 * scale, z)
      box(parent, darkSteel, 1.8 * scale, 4.2 * scale, 8.8 * scale, x + side + 2.3 * scale, 47.9 * scale, z)
      mesh(parent, new T.SphereGeometry(0.42 * scale, 6, 6), beaconRed, x + side, 50.2 * scale, z)
    }
    box(parent, silver, 4.2 * scale, 2.4 * scale, 6.4 * scale, x, 31 * scale, z)
  }

  const buildGoldenGateTower = (parent, x, z, scale = 1) => {
    mesh(parent, new T.CylinderGeometry(2.8 * scale, 3.4 * scale, 8 * scale, 12), concrete, x, -3 * scale, z)
    for (const side of [-4.4 * scale, 4.4 * scale]) {
      box(parent, gateRed, 2.1 * scale, 15 * scale, 2.5 * scale, x + side, 7.5 * scale, z)
      box(parent, gateRed, 1.7 * scale, 14 * scale, 2.0 * scale, x + side, 21.5 * scale, z)
      box(parent, gateRed, 1.3 * scale, 11 * scale, 1.6 * scale, x + side, 33.5 * scale, z)
    }
    for (const barY of [11, 20, 29, 37.5]) box(parent, gateRed, 9.8 * scale, 1.7 * scale, 1.9 * scale, x, barY * scale, z)
    for (const [y0, y1] of [[12, 19], [21, 28], [30, 37]]) {
      span(parent, gateRed, x - 4.2 * scale, y0 * scale, z, x + 4.2 * scale, y1 * scale, z, 0.24 * scale)
      span(parent, gateRed, x + 4.2 * scale, y0 * scale, z, x - 4.2 * scale, y1 * scale, z, 0.24 * scale)
    }
    box(parent, gateRed, 2.4 * scale, 1.2 * scale, 32 * scale, x, 11.2 * scale, z)
    box(parent, darkSteel, 6.2 * scale, 0.55 * scale, 32 * scale, x, 11.9 * scale, z)
    for (const side of [-4.4 * scale, 4.4 * scale]) {
      const pts = []
      for (let k = -4; k <= 4; k++) {
        const dz = k * 4.0 * scale
        const u = abs(k) / 4
        const cy = (39.2 - 19.5 * u * u) * scale
        pts.push([x + side, cy, z + dz])
        if (k !== 0) span(parent, silver, x + side, cy, z + dz, x + side, 12.0 * scale, z + dz, 0.08 * scale)
      }
      cableCurve(parent, gateRed, pts, 0.24 * scale, 20)
    }
  }

  const buildEmpireState = (parent, x, z, scale = 1, wallMat = nycLimestoneMat || paleLimestone) => {
    uvBox(parent, wallMat, 15 * scale, 7 * scale, 13 * scale, x, 3.5 * scale, z, [0, 0, 1, 0.22])
    uvBox(parent, wallMat, 11 * scale, 26 * scale, 10 * scale, x, 20 * scale, z, null, [1.0, 2.2])
    uvBox(parent, wallMat, 8.2 * scale, 10 * scale, 7.6 * scale, x, 38 * scale, z, null, [0.75, 0.85])
    uvBox(parent, wallMat, 5.4 * scale, 6 * scale, 5.2 * scale, x, 46 * scale, z, null, [0.55, 0.55])
    mesh(parent, new T.CylinderGeometry(1.1 * scale, 2.2 * scale, 7 * scale, 12), silver, x, 52.5 * scale, z)
    mesh(parent, new T.CylinderGeometry(1.25 * scale, 1.25 * scale, 0.8 * scale, 12), winWarm, x, 55.4 * scale, z)
    mesh(parent, new T.CylinderGeometry(0.18 * scale, 0.55 * scale, 8.5 * scale, 8), silver, x, 59.5 * scale, z)
    mesh(parent, new T.SphereGeometry(0.42 * scale, 8, 8), beaconRed, x, 64.0 * scale, z)
  }

  const buildOneWTC = (parent, x, z, scale = 1) => {
    box(parent, darkStone, 11 * scale, 7 * scale, 11 * scale, x, 3.5 * scale, z)
    mesh(parent, new T.CylinderGeometry(4.6 * scale, 7.4 * scale, 46 * scale, 8), nycGlassMat || glassBlue, x, 30 * scale, z).rotation.y = PI / 8
    mesh(parent, new T.CylinderGeometry(4.8 * scale, 4.8 * scale, 0.8 * scale, 16), silver, x, 53.3 * scale, z)
    mesh(parent, new T.CylinderGeometry(2.6 * scale, 3.4 * scale, 2.2 * scale, 12), silver, x, 54.6 * scale, z)
    mesh(parent, new T.CylinderGeometry(0.16 * scale, 0.48 * scale, 14 * scale, 8), silver, x, 62.5 * scale, z)
    mesh(parent, new T.SphereGeometry(0.46 * scale, 8, 8), beaconRed, x, 69.8 * scale, z)
  }

  const buildChrysler = (parent, x, z, scale = 1, wallMat = nycLimestoneMat || paleLimestone) => {
    uvBox(parent, wallMat, 12 * scale, 7 * scale, 12 * scale, x, 3.5 * scale, z, [0, 0, 1, 0.22])
    uvBox(parent, wallMat, 9.2 * scale, 28 * scale, 9.2 * scale, x, 21 * scale, z, null, [0.9, 2.4])
    for (let tier = 0; tier < 5; tier++) {
      const r = (4.6 - tier * 0.78) * scale
      const cy = (36.2 + tier * 2.1) * scale
      const arch = mesh(parent, new T.CylinderGeometry(r * 0.82, r, 2.3 * scale, 12), silver, x, cy, z)
      arch.rotation.y = PI / 4
      if (tier % 2 === 0) mesh(parent, new T.CylinderGeometry(r * 1.02, r * 1.02, 0.22 * scale, 12), winWarm, x, cy + 0.5 * scale, z)
    }
    mesh(parent, new T.CylinderGeometry(0.12 * scale, 0.6 * scale, 10 * scale, 8), silver, x, 50.5 * scale, z)
  }

  // Roadside Outposts
  const count = Math.min(14, 7 + t.id)
  for (let j = 0; j < count; j++) {
    let p
    for (let k = 0; k < 14; k++) {
      const s = (j * t.length) / count + 92 + Math.floor(k / 2) * 12
      p = t.at(s, ((j + k) % 2 ? 1 : -1) * (t.width + 29))
      if (clearance(p.x, p.z) > 21) break
    }
    const { x, z } = p
    if (clearance(x, z) <= 21) continue
    const h = Math.min(
      ground(x, z),
      ground(x - 8, z - 10),
      ground(x + 8, z - 10),
      ground(x - 8, z + 10),
      ground(x + 8, z + 10)
    )
    const g = new T.Group()

    if (t.id === 0) {
      if (j % 2 === 0) {
        buildGoldenGateTower(g, 0, 0, 1)
      } else {
        const colors = [0x4c8cb8, 0xd46a4e, 0xe8c474, 0x709e7a]
        for (const offset of [-5.2, 5.2]) {
          const houseMat = metal(colors[(j + (offset > 0 ? 1 : 0)) % 4], 0.08, 0.72)
          box(g, concrete, 8.6, 1.4, 7.6, offset, -0.3, 0)
          box(g, houseMat, 8.2, 9.2, 7.2, offset, 5.0, 0)
          box(g, houseMat, 3.6, 7.4, 1.6, offset, 5.2, 4.1)
          box(g, roofWhite, 8.6, 0.6, 7.8, offset, 9.8, 0)
          const gable = mesh(g, new T.ConeGeometry(5.9, 4.2, 4), slateRoof, offset, 12.1, 0)
          gable.rotation.y = PI / 4
          for (const wx of [-2.4, 0, 2.4]) box(g, winWarm, 1.0, 1.8, 0.2, offset + wx, 6.2, wx === 0 ? 4.95 : 3.7)
        }
      }
      g.position.set(x, h, z)
      g.rotation.y = -p.yaw
    } else if (t.id === 1) {
      if (j % 2 === 0) {
        mesh(g, new T.CylinderGeometry(11.5, 16.5, 8, 9), darkRedRock, 0, 1.5, 0)
        mesh(g, new T.CylinderGeometry(9.2, 11.4, 6.5, 8), canyonRock, 0, 8.5, 0)
        mesh(g, new T.CylinderGeometry(6.8, 9.0, 5.5, 8), ochreStone, 0, 14.5, 0)
        mesh(g, new T.CylinderGeometry(4.8, 6.5, 4.5, 7), buffStone, 0, 19.5, 0)
        mesh(g, new T.CylinderGeometry(3.8, 4.5, 2.8, 7), canyonRock, 0, 23.0, 0)
      } else {
        mesh(g, new T.CylinderGeometry(2.6, 4.4, 17, 7), darkRedRock, -7.5, 5.5, 0)
        mesh(g, new T.CylinderGeometry(2.6, 4.4, 17, 7), darkRedRock, 7.5, 5.5, 0)
        const arch = mesh(g, new T.TorusGeometry(7.5, 2.1, 8, 16, PI), canyonRock, 0, 13.5, 0)
        arch.scale.set(1, 1.1, 1.3)
        box(g, sandStone, 15.5, 2.4, 4.2, 0, 22.0, 0)
      }
      g.position.set(x, h, z)
    } else if (t.id === 2) {
      // Tokyo Expressway landmarks aligned parallel to road tangent
      if (j % 4 === 0) {
        buildTokyoTower(g, 0, 0, 0.96)
      } else if (j % 4 === 1) {
        buildShinjukuTMG(g, 0, 0, 0.9, tokyoConcreteMat)
      } else if (j % 4 === 2) {
        // Mode Gakuen Cocoon Tower inspired oval glass tower
        box(g, darkStone, 12, 4, 10, 0, 2, 0)
        mesh(g, new T.CylinderGeometry(4.2, 5.8, 36, 12), tokyoGlassMat, 0, 22, 0)
        mesh(g, new T.CylinderGeometry(1.6, 4.2, 8, 12), tokyoGlassMat, 0, 44, 0)
        mesh(g, new T.SphereGeometry(0.45, 6, 6), beaconRed, 0, 48.5, 0)
      } else {
        // Normal dark glass/charcoal Tokyo corporate tower
        const bh = 32 + (j % 3) * 8
        uvBox(g, tokyoDarkMat, 12, bh, 11, 0, bh * 0.5, 0, null, [1.1, bh / 14])
        box(g, darkSteel, 8.2, 3.6, 7.6, 0, bh + 1.8, 0)
        mesh(g, new T.CylinderGeometry(0.16, 0.3, 6, 6), silver, -2.5, bh + 6.5, 0)
        mesh(g, new T.SphereGeometry(0.4, 6, 6), beaconRed, 4.2, bh + 0.5, 3.8)
      }
      g.position.set(x, h, z)
      g.rotation.y = -p.yaw
    } else if (t.id === 3) {
      if (j % 3 === 0) {
        const size = 20 + (j % 3) * 5
        mesh(g, new T.ConeGeometry(size, size * 0.92, 4), sandStone, 0, size * 0.42 - 4, 0).rotation.y = PI / 4
        mesh(g, new T.ConeGeometry(size * 0.20, size * 0.19, 4), buffStone, 0, size * 0.79 - 4, 0).rotation.y = PI / 4
      } else if (j % 3 === 1) {
        box(g, sandStone, 9, 2.2, 22, 0, 0.1, 0)
        box(g, sandStone, 6.4, 5.4, 13.5, 0, 3.8, -1.5)
        box(g, sandStone, 1.7, 2.0, 7.5, -2.1, 2.0, 7.2)
        box(g, sandStone, 1.7, 2.0, 7.5, 2.1, 2.0, 7.2)
        mesh(g, new T.CylinderGeometry(2.1, 2.6, 4.8, 8), sandStone, 0, 8.2, 3.5)
        box(g, buffStone, 6.2, 3.8, 2.2, 0, 8.4, 3.2)
        box(g, goldMat, 0.5, 1.1, 0.6, 0, 10.6, 5.2)
      } else {
        for (const [ox, oz, oh] of [[0, 0, 22], [7, -4, 18]]) {
          box(g, darkStone, 3.4, 2.4, 3.4, ox, -0.5, oz)
          mesh(g, new T.CylinderGeometry(0.75, 1.35, oh, 4), sandStone, ox, oh * 0.5 + 0.6, oz).rotation.y = PI / 4
          mesh(g, new T.ConeGeometry(0.95, 2.2, 4), goldMat, ox, oh + 1.6, oz).rotation.y = PI / 4
        }
      }
      g.position.set(x, h, z)
    } else if (t.id === 4) {
      if (j % 2 === 0) {
        box(g, darkStone, 11.4, 2.6, 9.4, 0, 0.2, 0)
        box(g, timber, 10.6, 5.2, 8.6, 0, 4.1, 0)
        box(g, timber, 12.2, 0.45, 10.4, 0, 4.2, 0)
        for (const bx of [-5.2, -2.6, 0, 2.6, 5.2]) box(g, timber, 0.35, 1.1, 0.35, bx, 4.8, 5.0)
        box(g, roofWhite, 13.4, 0.9, 6.8, 0, 8.2, -2.4).rotation.x = -0.46
        box(g, roofWhite, 13.4, 0.9, 6.8, 0, 8.2, 2.4).rotation.x = 0.46
        box(g, darkStone, 1.4, 4.2, 1.4, 3.4, 9.4, -1.2)
        for (const wx of [-2.8, 0, 2.8]) box(g, winWarm, 1.4, 1.6, 0.2, wx, 5.2, 4.4)
      } else {
        for (let k = -1; k <= 1; k++) {
          mesh(g, new T.CylinderGeometry(0.48, 0.82, 6, 8), timber, k * 5.2, 1, 0)
          mesh(g, new T.ConeGeometry(3.6, 6.5, 8), foliage, k * 5.2, 6.2, 0)
          mesh(g, new T.ConeGeometry(2.9, 5.8, 8), foliage, k * 5.2, 9.2, 0)
          mesh(g, new T.ConeGeometry(2.0, 4.8, 8), roofWhite, k * 5.2, 12.0, 0)
        }
      }
      g.position.set(x, h, z)
      g.rotation.y = -p.yaw
    } else if (t.id === 5) {
      // Paris Champs: Eiffel Tower, Arc de Triomphe, Haussmann corner block, Notre-Dame, Louvre
      if (j % 4 === 0) {
        buildEiffel(g, 0, 0, 1.0, bronzeIron)
      } else if (j % 4 === 1) {
        box(g, paleLimestone, 5.0, 15.5, 7.6, -5.4, 6.5, 0)
        box(g, paleLimestone, 5.0, 15.5, 7.6, 5.4, 6.5, 0)
        const vault = mesh(g, new T.TorusGeometry(3.2, 1.6, 8, 16, PI), paleLimestone, 0, 11.2, 0)
        vault.scale.set(1, 1.25, 2.4)
        box(g, paleLimestone, 16.4, 5.2, 8.0, 0, 16.8, 0)
        box(g, buffStone, 17.2, 0.9, 8.6, 0, 14.2, 0)
        box(g, buffStone, 17.0, 1.1, 8.4, 0, 19.6, 0)
      } else if (j % 4 === 2) {
        uvBox(g, parisOchreMat, 16, 13, 11, 0, 6.5, 0, [0, 0, 1, 0.73])
        box(g, paleLimestone, 16.6, 0.7, 11.6, 0, 13.3, 0)
        const mansard = mesh(g, new T.CylinderGeometry(0.76, 1.0, 3.8, 4), slateRoof, 0, 15.5, 0)
        mansard.rotation.y = PI / 4
        mansard.scale.set(16.1 / Math.SQRT2, 1, 11.1 / Math.SQRT2)
      } else if (j % 8 === 3) {
        for (const side of [-4.2, 4.2]) {
          box(g, paleLimestone, 4.6, 20, 5.4, side, 8.8, 0)
          box(g, buffStone, 5.0, 0.8, 5.8, side, 19.0, 0)
        }
        box(g, paleLimestone, 5.2, 13, 4.8, 0, 5.5, 0)
        mesh(g, new T.CylinderGeometry(1.7, 1.7, 0.5, 16), goldMat, 0, 9.6, 2.45).rotation.x = PI / 2
        mesh(g, new T.ConeGeometry(0.65, 10, 6), slateRoof, 0, 20.5, -1.2)
      } else {
        box(g, paleLimestone, 20, 2.0, 20, 0, -0.5, 0)
        mesh(g, new T.ConeGeometry(10.5, 10.5, 4), louvreGlass, 0, 5.5, 0).rotation.y = PI / 4
        box(g, buffStone, 5.5, 7.5, 14, -12, 3.2, 0)
      }
      g.position.set(x, h, z)
      g.rotation.y = -p.yaw
    } else if (t.id === 6) {
      // New York Skyline landmarks aligned cleanly to road tangent
      if (j % 4 === 0) {
        buildEmpireState(g, 0, 0, 0.88, nycLimestoneMat)
      } else if (j % 4 === 1) {
        buildOneWTC(g, 0, 0, 0.90)
      } else if (j % 4 === 2) {
        buildChrysler(g, 0, 0, 0.90, nycLimestoneMat)
      } else {
        box(g, concrete, 12.6, 7, 5.2, 0, 1.5, 0)
        for (const px of [-4.6, 0, 4.6]) box(g, concrete, 2.2, 26, 3.8, px, 17, 0)
        box(g, concrete, 12.2, 4.2, 4.0, 0, 28.8, 0)
        for (const sx of [-2.3, 2.3]) mesh(g, new T.TorusGeometry(2.1, 0.65, 6, 12, PI), concrete, sx, 25.5, 0)
        box(g, darkSteel, 12.8, 1.1, 34, 0, 12.5, 0)
        for (const side of [-4.6, 4.6]) {
          cableCurve(g, silver, [[side, 19, -16], [side, 30.8, 0], [side, 19, 16]], 0.22, 16)
          for (const dz of [-14, -9, -4, 4, 9, 14]) span(g, silver, side, 29.8, 0, side, 13.0, dz, 0.08)
        }
      }
      g.position.set(x, h, z)
      g.rotation.y = -p.yaw
    } else if (t.id === 7) {
      if (j % 3 === 0) {
        mesh(g, halfDomeGeo(14.5, 48), granite, 0, -4, 0).rotation.y = (j % 2) * 0.6 - 0.3
      } else if (j % 3 === 1) {
        mesh(g, new T.CylinderGeometry(10.5, 13.5, 50, 7), granite, 0, 21, 0)
        box(g, waterGlow, 2.4, 24, 1.4, 0, 33, 10.6)
        box(g, granite, 6.2, 2.4, 4.2, 0, 20.5, 10.2)
        box(g, waterGlow, 2.8, 22, 1.5, 0, 9.5, 11.4)
        mesh(g, new T.CylinderGeometry(5.5, 6.2, 0.8, 14), waterGlow, 0, -1.2, 12.2)
      } else {
        for (let k = -1; k <= 1; k++) {
          mesh(g, new T.CylinderGeometry(1.05, 1.65, 22, 9), sequoiaBark, k * 5.6, 8, 0)
          mesh(g, new T.ConeGeometry(4.4, 14, 9), foliage, k * 5.6, 20, 0)
          mesh(g, new T.ConeGeometry(3.2, 12, 9), foliage, k * 5.6, 27, 0)
        }
      }
      g.position.set(x, h, z)
    } else {
      if (j % 3 === 0) {
        for (const s of [-5.2, 5.2]) {
          mesh(g, new T.CylinderGeometry(0.95, 1.2, 2.2, 10), darkStone, s, 0.1, 0)
          mesh(g, new T.CylinderGeometry(0.72, 0.88, 16, 12), gateRed, s, 9.0, 0)
        }
        box(g, gateRed, 15.2, 1.1, 1.1, 0, 13.4, 0)
        box(g, gateRed, 1.1, 2.8, 0.9, 0, 15.0, 0)
        for (let seg = -3; seg <= 3; seg++) {
          const sx = seg * 2.55, curveY = 16.5 + seg * seg * 0.16, tilt = seg * 0.10
          box(g, gateRed, 2.7, 1.0, 1.5, sx, curveY, 0).rotation.z = tilt
          box(g, darkSteel, 2.85, 0.55, 1.75, sx, curveY + 0.72, 0).rotation.z = tilt
        }
      } else if (j % 3 === 1) {
        box(g, darkStone, 11.5, 2.0, 11.5, 0, 0, 0)
        for (let tier = 0; tier < 5; tier++) {
          const w = 9.4 - tier * 1.15
          const py = 1.0 + tier * 5.0
          box(g, roofWhite, w - 1.4, 3.8, w - 1.4, 0, py + 1.9, 0)
          for (const cx of [-1, 1]) for (const cz of [-1, 1]) {
            box(g, gateRed, 0.55, 3.9, 0.55, cx * (w * 0.5 - 0.8), py + 1.9, cz * (w * 0.5 - 0.8))
          }
          box(g, roofRed, w + 0.8, 0.55, w + 0.8, 0, py + 3.9, 0)
          box(g, slateRoof, w + 2.2, 0.75, w + 2.2, 0, py + 4.45, 0)
        }
        mesh(g, new T.CylinderGeometry(0.18, 0.42, 7.5, 8), goldMat, 0, 29.5, 0)
      } else {
        for (const ox of [-4.5, 4.5]) {
          mesh(g, new T.CylinderGeometry(0.55, 0.85, 3.8, 6), concrete, ox, 1.0, 0)
          box(g, winWarm, 1.2, 1.2, 1.2, ox, 3.4, 0)
          mesh(g, new T.ConeGeometry(1.4, 1.2, 6), darkStone, ox, 4.5, 0)
        }
      }
      g.position.set(x, h, z)
      g.rotation.y = -p.yaw
    }
    foreground.add(g)
  }

  // Monumental 360° Distant Horizon Landmarks & Skylines (castShadow = false)
  if (t.id === 0) {
    // San Francisco Bay: Golden Gate Bridge + Downtown SF Skyline + Sutro Tower
    const gBridge = new T.Group()
    buildGoldenGateTower(gBridge, -290, -880, 2.8)
    buildGoldenGateTower(gBridge, -130, -880, 2.8)
    box(gBridge, gateRed, 280, 3.5, 7, -210, 31, -880)
    cableCurve(gBridge, gateRed, [[-370, 52, -880], [-290, 110, -880], [-210, 44, -880], [-130, 110, -880], [-50, 52, -880]], 0.9, 28)
    gBridge.position.y = -24
    horizon.add(gBridge)

    // Transamerica Pyramid, Salesforce Tower, 555 California, Coit Tower, Sutro Tower
    const tp = mesh(horizon, new T.ConeGeometry(30, 185, 4), roofWhite, 210, 68, -900)
    tp.rotation.y = PI / 4
    box(horizon, roofWhite, 12, 110, 44, 210, 32, -900)
    mesh(horizon, new T.SphereGeometry(2.5, 8, 8), warmWhiteLight, 210, 162, -900)

    mesh(horizon, new T.CylinderGeometry(11, 23, 215, 16), sfGlassMat || sfBayGlass, 320, 82, -910)
    mesh(horizon, new T.CylinderGeometry(11.4, 11.4, 8, 16), roofWhite, 320, 182, -910)

    uvBox(horizon, sfGraniteMat || darkStone, 34, 145, 34, 130, 48, -915, null, [1.5, 3.0])
    uvBox(horizon, sfGlassMat || sfBayGlass, 28, 122, 28, 265, 37, -920, null, [1.2, 2.6])
    uvBox(horizon, sfGlassMat || sfBayGlass, 30, 112, 26, 390, 32, -922, null, [1.2, 2.4])

    mesh(horizon, new T.SphereGeometry(48, 16, 8), foliage, 470, -24, -880).scale.set(1.5, 0.72, 1.2)
    mesh(horizon, new T.CylinderGeometry(8.5, 10.5, 72, 12), concrete, 470, 32, -880)
    mesh(horizon, new T.CylinderGeometry(9.5, 9.5, 7, 12), winWarm, 470, 68, -880)

    // Twin Peaks Sutro Tower (3-pronged red & white broadcast tower)
    const stx = 690, stz = -840
    for (const ang of [0, 2.09, 4.19]) {
      span(horizon, gateRed, stx + cos(ang) * 14, 18, stz + sin(ang) * 14, stx + cos(ang) * 5, 95, stz + sin(ang) * 5, 1.4)
      span(horizon, roofWhite, stx + cos(ang) * 5, 95, stz + sin(ang) * 5, stx + cos(ang) * 5, 135, stz + sin(ang) * 5, 0.8)
    }
    box(horizon, gateRed, 16, 3.5, 16, stx, 70, stz)
  } else if (t.id === 1) {
    for (const [mx, mz, mr, mh] of [[80, -920, 115, 125], [390, -910, 95, 110], [-560, -180, 110, 130], [980, -120, 120, 135]]) {
      mesh(horizon, new T.CylinderGeometry(mr * 0.72, mr, mh * 0.48, 9), darkRedRock, mx, mh * 0.24 - 18, mz)
      mesh(horizon, new T.CylinderGeometry(mr * 0.52, mr * 0.70, mh * 0.30, 9), canyonRock, mx, mh * 0.62 - 18, mz)
      mesh(horizon, new T.CylinderGeometry(mr * 0.38, mr * 0.50, mh * 0.22, 8), buffStone, mx, mh * 0.88 - 18, mz)
    }
  } else if (t.id === 2) {
    // Tokyo 360° Horizon: Shinjuku cluster (NW), Minato/Tokyo Tower + Rainbow Bridge (N), Tokyo Skytree (E)
    const gShinjuku = new T.Group()
    buildShinjukuTMG(gShinjuku, -180, -895, 3.1, tokyoConcreteMat)
    gShinjuku.position.y = -20
    horizon.add(gShinjuku)

    // Mode Gakuen Cocoon & Sompo Japan flared monolith
    mesh(horizon, new T.CylinderGeometry(14, 21, 142, 12), tokyoGlassMat, -285, 52, -910)
    mesh(horizon, new T.CylinderGeometry(15, 28, 128, 4), tokyoConcreteMat, -80, 44, -915).rotation.y = PI / 4
    // Shinjuku Park Tower (3 staggered pitched monoliths)
    for (const [k, bh] of [[-1, 145], [0, 165], [1, 130]]) {
      uvBox(horizon, tokyoDarkMat, 16, bh, 22, -370 + k * 19, bh * 0.5 - 20, -905, null, [0.9, bh / 24])
    }

    // Minato / Tokyo Tower + Rainbow Bridge
    const gMinato = new T.Group()
    buildTokyoTower(gMinato, 165, -900, 3.4)
    // Rainbow Bridge suspension towers
    for (const rx of [295, 425]) {
      for (const side of [-10, 10]) box(gMinato, skytreeWhite, 5, 76, 5, rx + side, 26, -885)
      box(gMinato, skytreeWhite, 25, 4.5, 5, rx, 58, -885)
      box(gMinato, skytreeWhite, 25, 4.0, 5, rx, 36, -885)
    }
    box(gMinato, darkSteel, 240, 3.8, 14, 360, 18, -885)
    cableCurve(gMinato, warmWhiteLight, [[245, 22, -885], [295, 64, -885], [360, 26, -885], [425, 64, -885], [475, 22, -885]], 0.7, 24)
    gMinato.position.y = -20
    horizon.add(gMinato)

    // Sumida / Tokyo Skytree in the East horizon
    const gSumida = new T.Group()
    buildTokyoSkytree(gSumida, 940, -140, 1.05)
    gSumida.position.y = -22
    horizon.add(gSumida)

    // Varied distant corporate skyscrapers wrapping all 3 clusters
    const horizonTowers = [
      [-450, -890, 28, 118, tokyoGlassMat], [-25, -920, 32, 134, tokyoDarkMat], [45, -915, 26, 112, tokyoConcreteMat],
      [95, -905, 30, 148, tokyoGlassMat], [225, -925, 28, 128, tokyoDarkMat], [545, -905, 30, 136, tokyoGlassMat],
      [625, -895, 26, 114, tokyoConcreteMat], [910, -320, 32, 142, tokyoDarkMat], [925, 40, 28, 120, tokyoGlassMat],
      [-555, -240, 30, 128, tokyoGlassMat], [-545, 10, 26, 108, tokyoConcreteMat]
    ]
    for (const [tx, tz, bw, bh, mat] of horizonTowers) {
      uvBox(horizon, mat, bw, bh, bw, tx, bh * 0.5 - 20, tz, null, [1.2, bh / 26])
      box(horizon, darkSteel, bw * 0.65, 10, bw * 0.65, tx, bh - 15, tz)
      mesh(horizon, new T.SphereGeometry(1.8, 6, 6), beaconRed, tx, bh - 8, tz)
    }
  } else if (t.id === 3) {
    mesh(horizon, new T.ConeGeometry(122, 110, 4), sandStone, 70, 38, -915).rotation.y = PI / 4
    mesh(horizon, new T.ConeGeometry(108, 98, 4), sandStone, 270, 32, -895).rotation.y = PI / 4
    mesh(horizon, new T.ConeGeometry(28, 25.5, 4), roofWhite, 270, 68.5, -895).rotation.y = PI / 4
    mesh(horizon, new T.ConeGeometry(68, 62, 4), sandStone, 440, 16, -905).rotation.y = PI / 4
  } else if (t.id === 4) {
    const alpineMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04 })
    mesh(horizon, matterhornGeo(175, 248), alpineMat, 235, -18, -920)
    mesh(horizon, matterhornGeo(140, 185), alpineMat, -190, -22, -910).rotation.y = 1.1
    mesh(horizon, matterhornGeo(145, 195), alpineMat, 680, -20, -895).rotation.y = -0.8
  } else if (t.id === 5) {
    // Paris Horizon: Eiffel Tower, uniform Haussmann skyline, La Défense Grande Arche & Montmartre Sacré-Cœur
    const eGroup = new T.Group()
    buildEiffel(eGroup, 180, -900, 4.8, bronzeIron)
    eGroup.position.y = -18
    horizon.add(eGroup)

    for (const [hx, hw, hh] of [[-50, 46, 40], [35, 50, 42], [290, 48, 40], [380, 46, 42], [465, 48, 40]]) {
      uvBox(horizon, parisStoneMat, hw, hh, 34, hx, hh * 0.5 - 16, -905, [0, 0, 1, 0.72])
      const man = mesh(horizon, new T.CylinderGeometry(0.76, 1.0, 10, 4), slateRoof, hx, hh - 11, -905)
      man.rotation.y = PI / 4; man.scale.set(hw / Math.SQRT2, 1, 34 / Math.SQRT2)
    }
    // La Défense modern glass cluster + hollow white Grande Arche in West horizon
    const lx = -560, lz = -220
    for (const [ox, oz, w] of [[0, -28, 18], [0, 28, 18]]) box(horizon, roofWhite, 52, 85, w, lx + ox, 24, lz + oz)
    box(horizon, roofWhite, 52, 16, 74, lx, 68, lz)
    box(horizon, roofWhite, 52, 12, 74, lx, -12, lz)
    uvBox(horizon, glassBlue, 28, 118, 28, lx - 35, 42, lz - 95, null, [1, 2])
    uvBox(horizon, glassBlue, 26, 105, 26, lx + 25, 36, lz + 95, null, [1, 2])

    // Sacré-Cœur Basilica silhouette on Montmartre hill
    mesh(horizon, new T.SphereGeometry(72, 16, 8), foliage, 610, -34, -890).scale.set(1.6, 0.72, 1.2)
    box(horizon, roofWhite, 36, 22, 28, 610, 24, -890)
    mesh(horizon, new T.SphereGeometry(11, 12, 8), roofWhite, 610, 44, -890).scale.y = 1.45
    mesh(horizon, new T.SphereGeometry(6.5, 10, 8), roofWhite, 594, 39, -890).scale.y = 1.35
    mesh(horizon, new T.SphereGeometry(6.5, 10, 8), roofWhite, 626, 39, -890).scale.y = 1.35
  } else if (t.id === 6) {
    // New York Harbor & Manhattan Multi-Cluster Horizon: Midtown + Lower Manhattan + Brooklyn Bridge + Statue of Liberty
    const gNYC = new T.Group()
    buildOneWTC(gNYC, 120, -915, 3.2)
    buildEmpireState(gNYC, 290, -910, 3.1, nycLimestoneMat)
    buildChrysler(gNYC, 420, -915, 2.9, nycLimestoneMat)
    gNYC.position.y = -24
    horizon.add(gNYC)

    // Citigroup Center (45° slanted white crown) & One Vanderbilt spire
    uvBox(horizon, roofWhite, 28, 128, 28, 495, 42, -918)
    const slant = mesh(horizon, new T.CylinderGeometry(0.1, 20, 28, 4), roofWhite, 495, 118, -918)
    slant.rotation.y = PI / 4
    uvBox(horizon, nycGlassMat, 30, 148, 30, 215, 52, -920, null, [1.4, 3.0])
    mesh(horizon, new T.CylinderGeometry(0.8, 3.5, 38, 8), silver, 215, 145, -920)

    const manhattanFill = [
      [-15, -920, 28, 112, nycBrickMat], [45, -925, 28, 122, nycGlassMat], [175, -915, 26, 134, nycBronzeMat],
      [355, -925, 30, 136, nycGlassMat], [565, -910, 28, 118, nycLimestoneMat], [640, -900, 30, 104, nycBrickMat],
      [930, -240, 30, 132, nycGlassMat], [920, 20, 26, 118, nycBronzeMat], [935, 180, 28, 102, nycLimestoneMat]
    ]
    for (const [bx, bz, bw, bh, mat] of manhattanFill) {
      uvBox(horizon, mat, bw, bh, bw, bx, bh * 0.5 - 24, bz, null, [1.2, bh / 24])
    }
    // Statue of Liberty on Liberty Island pedestal
    const lx = -310, lz = -870
    box(horizon, concrete, 34, 28, 34, lx, -10, lz)
    box(horizon, concrete, 22, 22, 22, lx, 14, lz)
    mesh(horizon, new T.CylinderGeometry(5.5, 8.2, 42, 10), libertyGreen, lx, 46, lz)
    mesh(horizon, new T.SphereGeometry(4.2, 10, 8), libertyGreen, lx, 70, lz)
    span(horizon, libertyGreen, lx + 4.5, 62, lz, lx + 7.5, 86, lz, 1.5)
    mesh(horizon, new T.SphereGeometry(2.6, 8, 8), goldMat, lx + 7.5, 88, lz)
  } else if (t.id === 7) {
    const hdMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.04 })
    mesh(horizon, halfDomeGeo(145, 215), hdMat, 330, -24, -920).rotation.y = -0.35
    mesh(horizon, new T.CylinderGeometry(95, 125, 225, 8), granite, -160, 88, -915)
    mesh(horizon, new T.CylinderGeometry(85, 115, 175, 8), granite, 650, 62, -910)
  } else {
    const fujiMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.04 })
    mesh(horizon, fujiVolcanoGeo(355, 208, 46), fujiMat, 220, -18, -895)
  }

  batchGroup(foreground, { castShadow: true })
  batchGroup(horizon, { castShadow: false })
  scene.add(foreground, horizon)
}
