const scalePts = (pts, f) => pts.map(([x, z]) => [Math.round(x * f), Math.round(z * f)])

function xform(pts, { rot = 0, flipX = false, flipZ = false, rev = false, shift = 0 }) {
  const cx = 205
  const cz = -125
  const out = pts.map(([x, z]) => {
    let dx = x - cx
    let dz = z - cz
    if (flipX) dx = -dx
    if (flipZ) dz = -dz
    for (let r = 0; r < rot; r++) {
      const t = dx
      dx = -dz
      dz = t
    }
    return [Math.round(cx + dx), Math.round(cz + dz)]
  })
  if (rev) out.reverse()
  const k = ((shift % out.length) + out.length) % out.length
  return out.slice(k).concat(out.slice(0, k))
}

export const moonRoutes = [
  // 0 Tranquility Run (D-Oval)
  [[0, 0], [0, -84], [0, -184], [25, -260], [155, -315], [300, -265], [357, -133], [320, -40], [235, 45], [175, 165], [42, 175], [0, 92]],
  // 1 Copernicus Ridge (Kidney Power Loop)
  [[0, 0], [0, -84], [0, -181], [-68, -266], [-29, -380], [114, -390], [205, -300], [360, -290], [442, -210], [372, -122], [224, -171], [148, -85], [240, 30], [400, 66], [355, 196], [203, 212], [42, 150]],
  // 2 Tycho Rift (Serpentine S-Canyon)
  [[0, 0], [0, -84], [0, -172], [76, -240], [-50, -375], [37, -466], [181, -402], [265, -485], [405, -450], [375, -315], [496, -225], [456, -122], [332, -148], [262, -275], [158, -188], [238, -58], [449, 21], [485, 164], [340, 208], [200, 80], [132, 202], [-22, 166]],
  // 3 Kepler Caldera (Diamond Arrowhead GP)
  scalePts([[0, 0], [0, -140], [-130, -270], [-330, -310], [-410, -160], [-340, 20], [-180, 140], [-120, 320], [60, 440], [260, 360], [360, 180], [540, 120], [680, -40], [620, -260], [440, -420], [240, -560], [110, -400], [180, -210], [80, -60]], 0.90),
  // 4 Mare Crisium (Twin-Lobe Hourglass)
  scalePts([[0, 0], [0, -160], [-150, -280], [-320, -390], [-390, -560], [-220, -690], [20, -670], [250, -660], [470, -650], [620, -510], [540, -340], [340, -270], [210, -140], [350, 10], [570, 60], [650, 230], [520, 390], [290, 410], [70, 380], [-140, 340], [-260, 180], [-130, 60]], 0.81),
  // 5 Shackleton Abyss (Three-Finger Trident)
  scalePts([[0, 0], [0, -160], [-160, -230], [-350, -230], [-420, -380], [-310, -520], [-120, -470], [-60, -650], [120, -710], [320, -710], [520, -710], [680, -570], [640, -370], [450, -320], [550, -160], [700, -20], [590, 170], [410, 160], [370, 340], [190, 370], [50, 240], [-130, 310], [-230, 150], [-100, 40]], 0.84),
  // 6 Aristarchus Spine (Grand Hexagon + Inner Dogleg)
  scalePts([[0, 0], [0, -170], [-120, -360], [-250, -540], [-110, -700], [120, -720], [360, -720], [600, -700], [760, -530], [760, -300], [730, -80], [530, -60], [420, -220], [270, -150], [350, 30], [580, 100], [700, 260], [570, 430], [340, 460], [100, 460], [-140, 440], [-320, 310], [-340, 110], [-170, 40]], 0.80),
  // 7 Orientale Trench (West-First Crescent Peninsula)
  scalePts([[0, 0], [-140, -100], [-320, -120], [-410, -280], [-380, -490], [-240, -660], [-20, -730], [220, -730], [460, -710], [680, -620], [780, -440], [690, -260], [500, -240], [400, -390], [230, -350], [250, -160], [440, -110], [640, -80], [730, 100], [630, 280], [440, 240], [330, 390], [140, 450], [-80, 430], [-270, 340], [-310, 150], [-140, 90]], 0.81),
  // 8 Aitken Singularity (4-Quadrant Starburst Crown)
  scalePts([[0, 0], [0, -160], [-170, -260], [-370, -290], [-420, -470], [-280, -630], [-110, -520], [-40, -710], [170, -750], [390, -740], [610, -710], [770, -560], [730, -360], [540, -310], [390, -430], [260, -290], [410, -160], [630, -150], [780, 0], [730, 210], [560, 310], [410, 170], [270, 300], [340, 470], [140, 510], [-70, 440], [-180, 280], [-340, 260], [-390, 80], [-210, 10], [-90, 80]], 0.77)
]

export const earthRoutes = [
  // 0 San Francisco Bay (Waterfront Bridge Causeway)
  [[0, 0], [0, -150], [0, -300], [130, -370], [300, -370], [440, -270], [440, -90], [330, 70], [170, 100], [20, 100], [-60, 40]],
  // 1 Grand Canyon (Meandering Red-Rock Rim)
  scalePts([[0, 0], [0, -130], [-150, -220], [-280, -360], [-140, -480], [60, -410], [210, -520], [380, -440], [370, -240], [210, -170], [330, -20], [420, 140], [260, 250], [80, 190], [-80, 120]], 0.85),
  // 2 Tokyo Expressway (Wangan Urban Grid)
  scalePts([[0, 0], [0, -160], [0, -330], [0, -480], [150, -530], [330, -530], [500, -530], [580, -400], [580, -240], [420, -200], [280, -200], [240, -90], [390, -50], [550, -40], [590, 110], [500, 250], [320, 270], [140, 270], [-40, 270], [-130, 150], [-110, 40]], 0.93),
  // 3 Giza Plateau (Monumental Desert Triangle)
  scalePts([[0, 0], [0, -180], [-120, -360], [-240, -540], [-90, -670], [120, -570], [320, -450], [520, -330], [690, -190], [730, 10], [580, 160], [390, 260], [200, 360], [0, 420], [-180, 310], [-260, 120], [-130, 20]], 0.98),
  // 4 Swiss Alps (Stacked Alpine Pass Hairpins)
  scalePts([[0, 0], [0, -150], [170, -230], [360, -230], [520, -320], [460, -480], [270, -480], [90, -480], [-100, -510], [-250, -620], [-120, -730], [110, -720], [340, -720], [570, -690], [720, -540], [710, -330], [640, -120], [520, 60], [340, 180], [150, 270], [-50, 260], [-210, 160], [-150, 20]], 0.82),
  // 5 Paris Champs (Grand Avenue & Arc Loop)
  scalePts([[0, 0], [0, -190], [0, -380], [0, -570], [140, -690], [330, -690], [460, -570], [420, -410], [250, -380], [220, -220], [390, -170], [590, -170], [730, -40], [710, 160], [550, 290], [350, 290], [180, 160], [50, 310], [-160, 340], [-320, 220], [-310, 20], [-160, -60], [-90, 80]], 0.91),
  // 6 New York Skyline (Manhattan Street Grid)
  scalePts([[0, 0], [0, -170], [0, -350], [0, -530], [140, -630], [330, -630], [520, -630], [680, -550], [680, -380], [510, -360], [360, -360], [320, -240], [490, -220], [660, -210], [690, -50], [530, 0], [350, 0], [310, 120], [480, 140], [620, 240], [510, 370], [320, 380], [130, 380], [-60, 380], [-220, 310], [-240, 140], [-130, 60]], 0.91),
  // 7 Yosemite Valley (Glacial U-Valley)
  scalePts([[0, 0], [-150, -110], [-310, -220], [-400, -400], [-320, -590], [-140, -710], [90, -730], [320, -710], [540, -670], [720, -540], [760, -340], [620, -190], [430, -230], [310, -390], [130, -440], [0, -300], [150, -150], [350, -60], [550, -10], [690, 140], [610, 330], [410, 390], [200, 320], [40, 420], [-170, 380], [-280, 210], [-140, 90]], 0.80),
  // 8 Mount Fuji Pass (Volcanic Touge Ring)
  scalePts([[0, 0], [0, -160], [-140, -310], [-320, -390], [-410, -560], [-270, -710], [-50, -750], [180, -750], [410, -750], [640, -710], [790, -550], [760, -340], [590, -260], [440, -380], [270, -350], [210, -190], [360, -100], [560, -100], [740, 20], [750, 220], [600, 370], [400, 390], [250, 250], [120, 400], [-90, 460], [-280, 380], [-360, 190], [-220, 60], [-90, 90]], 0.82)
]

const planetPlans = {
  moon: moonRoutes,
  earth: earthRoutes,
  mercury: [
    xform(earthRoutes[0], { rot: 1, shift: 3 }),
    xform(moonRoutes[1], { flipX: true, shift: 5 }),
    xform(earthRoutes[2], { rot: 3, rev: true, shift: 4 }),
    xform(moonRoutes[3], { rot: 2, shift: 6 }),
    xform(earthRoutes[4], { flipX: true, shift: 7 }),
    xform(moonRoutes[5], { rot: 1, rev: true, shift: 8 }),
    xform(earthRoutes[6], { rot: 2, shift: 9 }),
    xform(moonRoutes[7], { flipZ: true, shift: 10 }),
    xform(earthRoutes[8], { rot: 1, shift: 11 })
  ],
  venus: [
    xform(moonRoutes[0], { rot: 3, rev: true, shift: 4 }),
    xform(earthRoutes[1], { rot: 1, shift: 4 }),
    xform(moonRoutes[2], { flipX: true, shift: 6 }),
    xform(earthRoutes[3], { rot: 2, rev: true, shift: 5 }),
    xform(moonRoutes[4], { rot: 1, shift: 6 }),
    xform(earthRoutes[5], { flipZ: true, shift: 7 }),
    xform(moonRoutes[6], { rot: 3, rev: true, shift: 8 }),
    xform(earthRoutes[7], { rot: 2, shift: 9 }),
    xform(moonRoutes[8], { flipX: true, shift: 10 })
  ],
  mars: [
    xform(earthRoutes[0], { flipX: true, rot: 2, shift: 5 }),
    xform(earthRoutes[1], { rot: 3, rev: true, shift: 6 }),
    xform(earthRoutes[2], { flipZ: true, shift: 7 }),
    xform(moonRoutes[3], { rot: 1, rev: true, shift: 5 }),
    xform(earthRoutes[4], { flipX: true, rev: true, shift: 7 }),
    xform(earthRoutes[5], { rot: 2, shift: 8 }),
    xform(moonRoutes[6], { rot: 1, shift: 9 }),
    xform(moonRoutes[7], { rot: 3, rev: true, shift: 10 }),
    xform(earthRoutes[8], { flipX: true, rev: true, shift: 11 })
  ]
}

export const planetOrder = ['moon', 'mercury', 'venus', 'earth', 'mars']

export function planetIndex(planetId = 'moon') {
  const idx = planetOrder.indexOf(planetId)
  return idx >= 0 ? idx : 0
}

export function routeFor(planetId = 'moon', id = 0) {
  const list = planetPlans[planetId] || moonRoutes
  return list[id] || list[0]
}
