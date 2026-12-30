export const ELITE_START_INDEX = 6
export const REQUIRED_OPENING_TRACKS = [0, 1, 2, 3, 4, 5]

export const planets = [
  {
    id: 'moon',
    name: 'Moon',
    gravity: 1.62,
    tag: 'Lunar Satellite',
    subtitle: 'Low-gravity basalt maria & impact craters',
    accent: '#d6dbe2',
    orb: 'radial-gradient(circle at 32% 30%, #f0f2f5 0%, #aeb4bd 42%, #474c54 78%, #181a1e 100%)',
    tracks: [
      'Tranquility Run',
      'Copernicus Ridge',
      'Tycho Rift',
      'Kepler Caldera',
      'Mare Crisium',
      'Shackleton Abyss',
      'Aristarchus Spine',
      'Orientale Trench',
      'Aitken Singularity'
    ],
    visuals: {
      bg: 0x010205,
      fog: null,
      skyDome: null,
      stars: 'full',
      showEarth: true,
      sunScale: 293,
      sunColor: null,
      sunIntensityMul: 1,
      hemiSky: 0x9bb8e8,
      hemiGround: 0x6e6a65,
      hemiIntensity: 0.22,
      terrainTint: [0.97, 0.96, 0.94],
      stoneColor: 0xc5c6d0,
      roadColor: 0xffffff,
      dustColor: 0xcac5bd,
      gritColor: 0x9d9890,
      envStops: [[0, '#020306'], [0.44, '#07090e'], [0.495, '#2a2d33'], [0.525, '#6f6c68'], [0.68, '#454341'], [1, '#242322']]
    }
  },
  {
    id: 'mercury',
    name: 'Mercury',
    gravity: 3.70,
    tag: 'Innermost Planet',
    subtitle: 'Blistering iron crust under a giant sun',
    accent: '#c4b8aa',
    orb: 'radial-gradient(circle at 32% 30%, #ebe1d5 0%, #a8998a 44%, #4f463e 78%, #1a1714 100%)',
    tracks: [
      'Caloris Basin',
      'Rachmaninoff Rim',
      'Discovery Rupes',
      'Beethoven Gorge',
      'Tolstoj Crater',
      'Borealis Plain',
      'Apollodorus Web',
      'Debussy Rays',
      'Kuiper Core'
    ],
    visuals: {
      bg: 0x020204,
      fog: null,
      skyDome: null,
      stars: 'full',
      showEarth: false,
      sunScale: 680,
      sunColor: 0xfff0d4,
      sunIntensityMul: 1.18,
      hemiSky: 0xc9bfa8,
      hemiGround: 0x524c46,
      hemiIntensity: 0.24,
      terrainTint: [0.79, 0.76, 0.73],
      stoneColor: 0x9c968e,
      roadColor: 0xd0c9c0,
      dustColor: 0x9e978f,
      gritColor: 0x736d66,
      envStops: [[0, '#020204'], [0.44, '#0a090c'], [0.495, '#35312c'], [0.525, '#7a7168'], [0.68, '#443e39'], [1, '#1e1b19']]
    }
  },
  {
    id: 'venus',
    name: 'Venus',
    gravity: 8.87,
    tag: 'Volcanic Greenhouse',
    subtitle: 'Dense sulfuric haze & scorched basalt ridges',
    accent: '#eba846',
    orb: 'radial-gradient(circle at 32% 30%, #fce2a6 0%, #d9943b 45%, #754213 80%, #291405 100%)',
    tracks: [
      'Maxwell Montes',
      'Ishtar Terra',
      'Aphrodite Rift',
      'Maat Mons',
      'Atalanta Planitia',
      'Beta Regio',
      'Diana Chasma',
      'Lakshmi Plateau',
      'Devana Abyss'
    ],
    visuals: {
      bg: 0x452b0e,
      fog: { color: 0x593612, density: 0.0022 },
      skyDome: ['#2a1807', '#6e4214', '#c7832e', '#7d4b18'],
      stars: 'none',
      showEarth: false,
      sunScale: 360,
      sunColor: 0xffc66e,
      sunIntensityMul: 0.92,
      hemiSky: 0xe6ad56,
      hemiGround: 0x613914,
      hemiIntensity: 0.62,
      terrainTint: [1.18, 0.85, 0.45],
      stoneColor: 0xba8b52,
      roadColor: 0xd9b380,
      dustColor: 0xd49c56,
      gritColor: 0x99692d,
      envStops: [[0, '#3b220a'], [0.42, '#85511b'], [0.52, '#c78634'], [0.72, '#6e4316'], [1, '#38200a']]
    }
  },
  {
    id: 'earth',
    name: 'Earth',
    gravity: 9.81,
    tag: 'Homeworld',
    subtitle: 'High-gravity alpine passes & sunlit canyons',
    accent: '#4da6ff',
    orb: 'radial-gradient(circle at 32% 30%, #9ad4ff 0%, #2e7dd1 48%, #215948 76%, #0c2238 100%)',
    tracks: [
      'San Francisco Bay',
      'Grand Canyon',
      'Tokyo Expressway',
      'Giza Plateau',
      'Swiss Alps',
      'Paris Champs',
      'New York Skyline',
      'Yosemite Valley',
      'Mount Fuji Pass'
    ],
    visuals: {
      bg: 0x4888c8,
      fog: { color: 0x8cc0e8, density: 0.00072 },
      skyDome: ['#194b8e', '#4b8ed1', '#a7d3f2', '#74a3c7'],
      stars: 'none',
      showEarth: false,
      sunScale: 245,
      sunColor: 0xfff8eb,
      sunIntensityMul: 1.05,
      hemiSky: 0x9ad2ff,
      hemiGround: 0x5c6852,
      hemiIntensity: 0.72,
      terrainTint: [0.88, 0.92, 0.80],
      earthBiome: true,
      stoneColor: 0x8a8f96,
      roadColor: 0x767c84,
      dustColor: 0xbcb09e,
      gritColor: 0x7d7468,
      envStops: [[0, '#1c4f94'], [0.38, '#5ea0dd'], [0.5, '#bcdcf5'], [0.56, '#68735b'], [0.76, '#4d5446'], [1, '#2c3029']]
    }
  },
  {
    id: 'mars',
    name: 'Mars',
    gravity: 3.72,
    tag: 'The Red Planet',
    subtitle: 'Iron-oxide dust canyons & polar scarps',
    accent: '#e6633c',
    orb: 'radial-gradient(circle at 32% 30%, #ff9d73 0%, #c9522c 48%, #632212 82%, #240c06 100%)',
    tracks: [
      'Jezero Delta',
      'Tharsis Rise',
      'Valles Marineris',
      'Olympus Flank',
      'Gale Caldera',
      'Hellas Basin',
      'Noctis Labyrinthus',
      'Kasei Trench',
      'Acidalia Singularity'
    ],
    visuals: {
      bg: 0x33160d,
      fog: { color: 0x6e3522, density: 0.0012 },
      skyDome: ['#170a08', '#5c2919', '#b86442', '#6b321e'],
      stars: 'faint',
      showEarth: false,
      sunScale: 210,
      sunColor: 0xffd1b0,
      sunIntensityMul: 0.96,
      hemiSky: 0xd98a68,
      hemiGround: 0x5e2c1c,
      hemiIntensity: 0.45,
      terrainTint: [1.26, 0.66, 0.44],
      stoneColor: 0x9c5a42,
      roadColor: 0xd69b7e,
      dustColor: 0xc9704c,
      gritColor: 0x8c472d,
      envStops: [[0, '#1b0c09'], [0.4, '#612b1a'], [0.51, '#b56241'], [0.68, '#66311f'], [1, '#30160d']]
    }
  }
]

const planetById = new Map(planets.map(p => [p.id, p]))

export function getPlanet(id) {
  return planetById.get(id) || planets[0]
}

export function planetTrackName(planetId, trackId) {
  const planet = getPlanet(planetId)
  return planet.tracks[trackId] || planets[0].tracks[trackId] || `Circuit ${trackId + 1}`
}

export function normalizeWorldUnlocks(state) {
  if (!state || typeof state !== 'object') return state
  state.planet = planetById.has(state.planet) ? state.planet : 'moon'
  if (!state.top2ByPlanet || typeof state.top2ByPlanet !== 'object') state.top2ByPlanet = {}
  const cleaned = {}
  for (const p of planets) {
    const raw = Array.isArray(state.top2ByPlanet[p.id]) ? state.top2ByPlanet[p.id] : []
    const unique = []
    for (const id of raw) {
      const n = Number(id)
      if (Number.isInteger(n) && n >= 0 && n < ELITE_START_INDEX && !unique.includes(n)) {
        unique.push(n)
      }
    }
    cleaned[p.id] = unique.sort((a, b) => a - b)
  }
  state.top2ByPlanet = cleaned
  return state
}

export function top2TracksForPlanet(state, planetId = 'moon') {
  normalizeWorldUnlocks(state)
  const p = getPlanet(planetId)
  return state.top2ByPlanet[p.id] || []
}

export function isTrackUnlocked(state, trackId, planetId = 'moon') {
  if (trackId < ELITE_START_INDEX) return true
  const cleared = top2TracksForPlanet(state, planetId)
  return REQUIRED_OPENING_TRACKS.every(req => cleared.includes(req))
}

export function recordTop2Finish(state, planetId, trackId, place, mode = 'race') {
  normalizeWorldUnlocks(state)
  const p = getPlanet(planetId)
  const list = state.top2ByPlanet[p.id]
  const wasUnlocked = REQUIRED_OPENING_TRACKS.every(req => list.includes(req))
  let recorded = false
  if (mode !== 'trial' && place > 0 && place <= 2 && Number.isInteger(trackId) && trackId >= 0 && trackId < ELITE_START_INDEX) {
    if (!list.includes(trackId)) {
      list.push(trackId)
      list.sort((a, b) => a - b)
      recorded = true
    }
  }
  const nowUnlocked = REQUIRED_OPENING_TRACKS.every(req => list.includes(req))
  return {
    recorded,
    unlockedEliteNow: !wasUnlocked && nowUnlocked,
    count: list.length,
    required: REQUIRED_OPENING_TRACKS.length
  }
}

const PLANET_SURFACES = {
  moon: { type: 'dust', color: 0xb8b3aa, wet: 0.0, roadDust: 0.18, offroadRate: 1.0, smokeColor: 0xd0ccc4, skidColor: 0x262426, offroadSkidColor: 0x3b3835 },
  mercury: { type: 'dust', color: 0x8f877d, wet: 0.0, roadDust: 0.20, offroadRate: 1.0, smokeColor: 0xb8b0a6, skidColor: 0x222020, offroadSkidColor: 0x3a3530 },
  venus: { type: 'dust', color: 0xb88242, wet: 0.0, roadDust: 0.22, offroadRate: 1.0, smokeColor: 0xd4ad76, skidColor: 0x291e14, offroadSkidColor: 0x4d341a },
  mars: { type: 'dust', color: 0xb85e3a, wet: 0.0, roadDust: 0.25, offroadRate: 1.1, smokeColor: 0xd48e6e, skidColor: 0x2b1a14, offroadSkidColor: 0x5c2d1b }
}

const EARTH_SURFACES = [
  { type: 'mud', color: 0x5a544a, wet: 0.45, roadDust: 0.08, offroadRate: 1.2, smokeColor: 0xdde3ea, skidColor: 0x111114, offroadSkidColor: 0x3b3428 },
  { type: 'dust', color: 0xb35e3a, wet: 0.0, roadDust: 0.18, offroadRate: 1.2, smokeColor: 0xd9a88e, skidColor: 0x161212, offroadSkidColor: 0x5c301d },
  { type: 'mud', color: 0x3b4048, wet: 0.72, roadDust: 0.06, offroadRate: 1.1, smokeColor: 0xc8d8eb, skidColor: 0x0e0f12, offroadSkidColor: 0x22262e },
  { type: 'dust', color: 0xcfb07e, wet: 0.0, roadDust: 0.22, offroadRate: 1.25, smokeColor: 0xe6d4b3, skidColor: 0x1b1714, offroadSkidColor: 0x6b5638 },
  { type: 'mud', color: 0x7a8086, wet: 0.58, roadDust: 0.08, offroadRate: 1.2, smokeColor: 0xe4edf5, skidColor: 0x121317, offroadSkidColor: 0x45494f },
  { type: 'mud', color: 0x5c5349, wet: 0.40, roadDust: 0.07, offroadRate: 1.1, smokeColor: 0xd8dce3, skidColor: 0x111114, offroadSkidColor: 0x38322b },
  { type: 'mud', color: 0x42454c, wet: 0.65, roadDust: 0.06, offroadRate: 1.1, smokeColor: 0xcfd6e0, skidColor: 0x0f1013, offroadSkidColor: 0x27292e },
  { type: 'mud', color: 0x4f3d2c, wet: 0.55, roadDust: 0.10, offroadRate: 1.35, smokeColor: 0xdadfe6, skidColor: 0x131214, offroadSkidColor: 0x36281c },
  { type: 'mud', color: 0x4a4542, wet: 0.62, roadDust: 0.09, offroadRate: 1.3, smokeColor: 0xdce2ea, skidColor: 0x111114, offroadSkidColor: 0x332c26 }
]

export function surfaceProfile(planetOrId = 'moon', trackId = 0) {
  const id = typeof planetOrId === 'object' && planetOrId ? planetOrId.id : planetOrId
  if (id === 'earth') return EARTH_SURFACES[trackId] || EARTH_SURFACES[0]
  return PLANET_SURFACES[id] || PLANET_SURFACES.moon
}
