import * as T from 'three'

const { PI, sin, cos, abs, max, min, atan2, hypot, pow } = Math

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x
}

function mix(a, b, t) {
  return a + (b - a) * t
}

/**
 * Builds an organically displaced foliage cluster from an icosahedron so tree
 * canopies look leafy, asymmetrical, and natural rather than smooth spheres.
 */
export function organicCanopyGeo(radius = 1, seed = 1, sx = 1, sy = 1, sz = 1, detail = 1) {
  const g = new T.IcosahedronGeometry(radius, detail)
  const p = g.attributes.position
  const s1 = seed * 1.73, s2 = seed * 3.17, s3 = seed * 5.09
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const inv = 1 / max(1e-4, Math.hypot(x, y, z))
    const nx = x * inv, ny = y * inv, nz = z * inv
    const lobe = 0.80
      + 0.16 * sin(nx * 3.4 + ny * 2.1 + s1)
      + 0.13 * cos(nz * 4.2 - ny * 2.6 + s2)
      + 0.09 * sin((nx + nz) * 5.8 + s3)
    // Slightly flatten bottom of foliage clusters like real branch-supported boughs
    const baseFlat = ny < -0.25 ? 0.86 + (ny + 1) * 0.18 : 1.0
    p.setXYZ(i, x * lobe * sx, y * lobe * sy * baseFlat, z * lobe * sz)
  }
  g.computeVertexNormals()
  return g
}

/**
 * Generates 3 distinct rock/boulder geometries so scatter rocks never look cloned:
 *   0: angular fractured crag
 *   1: stratified flat-topped ledge rock
 *   2: weathered asymmetric talus boulder
 */
export function sculptRockGeometries(seed = 1) {
  const s = seed * 2.31
  const out = []

  // Variant 0: Angular fractured crag
  {
    const g = new T.IcosahedronGeometry(1, 1)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const q = 0.78 + 0.34 * abs(sin(x * 2.9 + z * 1.7 + s)) + 0.16 * cos(y * 3.8 - x * 2.1 + s)
      p.setXYZ(i, x * q * 1.12, y * q * 0.96, z * q * 0.92)
    }
    g.computeVertexNormals()
    out.push(g)
  }

  // Variant 1: Stratified flat-topped ledge rock
  {
    const g = new T.IcosahedronGeometry(1, 1)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const step = 0.88 + 0.12 * sin(y * 6.5 + s)
      const wide = 1.18 - clamp01((y + 0.5) * 0.45) * 0.28
      const ridge = 0.90 + 0.18 * sin(atan2(z, x) * 3 + s)
      if (y > 0.42) y = 0.42 + (y - 0.42) * 0.28
      p.setXYZ(i, x * wide * step * ridge, y * 0.72, z * wide * step * ridge * 0.86)
    }
    g.computeVertexNormals()
    out.push(g)
  }

  // Variant 2: Weathered asymmetric talus boulder
  {
    const g = new T.IcosahedronGeometry(1, 1)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const q = 0.86 + 0.24 * sin(x * 2.3 - y * 2.8 + s * 1.4) + 0.15 * cos(z * 4.1 + x * 1.9 - s)
      p.setXYZ(i, x * q * 1.32, y * q * 0.68, z * q * 0.95)
    }
    g.computeVertexNormals()
    out.push(g)
  }

  return out
}

/**
 * Generates a uniquely sculpted, vertex-colored mountain / mesa / granite / coastal /
 * volcano / scarp / crater geological formation so distant horizons never repeat cones.
 */
export function sculptMountainGeo(seed = 1, {
  radius = 160,
  height = 180,
  style = 'alpine',
  widthScale = 1,
  depthScale = 1,
  palette = null
} = {}) {
  const radSegs = 36, hSegs = 16
  const topR = style === 'mesa' ? 0.56 : style === 'granite' ? 0.42 : style === 'volcano' ? 0.22 : style === 'crater' ? 0.82 : 0.06
  const g = new T.CylinderGeometry(topR, 1.0, 1.0, radSegs, hSegs, false)
  g.translate(0, 0.5, 0)

  const p = g.attributes.position
  const s1 = seed * 1.91, s2 = seed * 3.37, s3 = seed * 5.13, s4 = seed * 7.01

  // Pre-build 2-3 asymmetric sub-peak directions for multi-peaked silhouettes
  const peakAngA = (seed * 1.7) % (PI * 2)
  const peakAngB = peakAngA + 2.1 + 0.4 * sin(s2)
  const subH = 0.48 + 0.26 * (0.5 + 0.5 * sin(s3))

  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const u = clamp01(y)
    const ang = atan2(z, x)
    const r = hypot(x, z)

    let radMul = 1.0
    let hMul = 1.0
    let dx = 0, dz = 0

    if (style === 'alpine') {
      // Multi-peaked serrated ridge massif with sharp arêtes & shoulder peaks
      const arete = 0.72 + 0.34 * pow(abs(cos(ang * 2.5 + s1)), 1.6) + 0.16 * sin(ang * 6 + s2)
      const gully = 0.90 + 0.14 * cos(ang * 9 + u * 5.2 + s3)
      const shoulderA = 0.32 * expPeak(ang - peakAngA, 0.85) * sin(u * PI)
      const shoulderB = 0.26 * expPeak(ang - peakAngB, 0.95) * sin(u * PI) * subH
      radMul = (arete * gully) * (1 - u * 0.12) + shoulderA + shoulderB
      hMul = 0.72 + 0.34 * pow(0.5 + 0.5 * cos(ang * 2 + s1), 1.4) + 0.12 * sin(ang * 5 + s4)
      if (u > 0.96) hMul = 0.92 + 0.18 * sin(x * 8 + s2)
      dx = u * u * 0.18 * sin(s1)
      dz = u * u * 0.12 * cos(s2)
    } else if (style === 'mesa') {
      // Flat-topped canyon mesa / butte with stepped horizontal talus benches
      const lobe = 0.76 + 0.28 * sin(ang * 3 + s1) + 0.16 * cos(ang * 5 - s2) + 0.08 * sin(ang * 9 + s3)
      const stair = Math.floor(u * 4.5) / 4.5
      const ledge = mix(u, stair, 0.42)
      const flute = 0.93 + 0.10 * sin(ang * 14 + s4)
      radMul = lobe * flute * (1.14 - ledge * 0.42)
      hMul = u > 0.92 ? 0.98 + 0.03 * sin(ang * 6 + s2) : 1.0
    } else if (style === 'granite') {
      // Sheer glacially carved granite monolith / prow / dome-shoulder
      const facet = 0.78 + 0.26 * cos(ang * 3 + s1) + 0.14 * sin(ang * 7 + s2)
      const sheer = u < 0.75 ? 1.05 - pow(u, 2.2) * 0.16 : 0.89 - (u - 0.75) * 1.4
      radMul = facet * max(0.25, sheer)
      hMul = 0.84 + 0.22 * (0.5 + 0.5 * sin(ang * 1.5 + s3))
      if (u > 0.94) hMul = 0.96 + 0.07 * sin(x * 6 + s1)
    } else if (style === 'coastal') {
      // Sweeping rolling coastal headland / foothill ridge
      const sweep = 0.78 + 0.28 * sin(ang * 2 + s1) + 0.15 * cos(ang * 4 + s2)
      const wave = 0.92 + 0.12 * sin(ang * 7 + u * 3 + s3)
      radMul = sweep * wave * (1 - u * 0.18)
      hMul = 0.65 + 0.38 * (0.5 + 0.5 * cos(ang * 1.8 + s2)) + 0.10 * sin(ang * 4 + s4)
      if (u > 0.95) hMul = 0.90 + 0.12 * cos(ang * 3 + s1)
    } else if (style === 'volcano') {
      // Broad rugged volcanic shield with dark basalt ribs & slight summit depression
      const ribs = 0.86 + 0.18 * sin(ang * 8 + s1) + 0.10 * cos(ang * 13 + s2)
      radMul = ribs * (1.28 - pow(u, 0.72) * 0.92)
      hMul = 0.90 + 0.12 * sin(ang * 5 + s3)
      if (r < 0.18 && u > 0.95) hMul -= 0.10
    } else if (style === 'scarp') {
      // Jagged stepped lobate fault scarp (Mercury)
      const blade = 0.65 + 0.42 * abs(sin(ang * 2 + s1)) + 0.18 * cos(ang * 7 + s2)
      const step = Math.floor(u * 3.5) / 3.5
      radMul = blade * (1.12 - mix(u, step, 0.48) * 0.72)
      hMul = 0.70 + 0.38 * pow(0.5 + 0.5 * sin(ang * 2.5 + s3), 1.5)
    } else {
      // 'crater': lunar crater-rim wall segment / peaked massif
      const rim = 0.78 + 0.28 * cos(ang * 3 + s1) + 0.14 * sin(ang * 6 + s2)
      radMul = rim * (1.06 - u * 0.15)
      hMul = 0.76 + 0.30 * pow(0.5 + 0.5 * cos(ang * 2 + s3), 1.2)
    }

    p.setXYZ(
      i,
      (x * radMul + dx) * radius * widthScale,
      y * hMul * height,
      (z * radMul + dz) * radius * depthScale
    )
  }

  g.computeVertexNormals()
  const nAttr = g.attributes.normal
  const cols = new Float32Array(p.count * 3)

  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const u = clamp01(y / max(1, height))
    const ny = nAttr.getY(i)
    const ang = atan2(z, x)
    let cr, cg, cb

    if (style === 'alpine') {
      const snowGate = 0.38 + 0.12 * sin(ang * 5 + s2) + (1 - ny) * 0.34
      if (u > snowGate && ny > 0.38) {
        const sv = 0.90 + 0.08 * sin(ang * 8 + u * 6)
        cr = sv; cg = sv + 0.03; cb = min(1, sv + 0.07)
      } else {
        const low = clamp01(u / 0.28)
        const rock = 0.32 + u * 0.20 + 0.06 * sin(ang * 7 + s1)
        cr = mix(0.20, rock, low)
        cg = mix(0.32, rock + 0.03, low)
        cb = mix(0.20, rock + 0.08, low)
      }
    } else if (style === 'mesa') {
      const band = 0.5 + 0.5 * sin(u * 19 + sin(ang * 4 + s1) * 0.6)
      const fine = 0.5 + 0.5 * cos(u * 38 + s2)
      cr = mix(mix(0.46, 0.72, band), 0.88, fine * 0.35)
      cg = mix(mix(0.20, 0.36, band), 0.60, fine * 0.35)
      cb = mix(mix(0.13, 0.21, band), 0.38, fine * 0.38)
      if (u > 0.86) { cr = mix(cr, 0.86, 0.45); cg = mix(cg, 0.66, 0.45); cb = mix(cb, 0.44, 0.45) }
      if (palette?.mesaTint) { cr *= palette.mesaTint[0]; cg *= palette.mesaTint[1]; cb *= palette.mesaTint[2] }
    } else if (style === 'granite') {
      const streak = 0.80 + 0.22 * sin(ang * 14 + s2)
      const sheer = clamp01((0.76 - ny) / 0.38)
      const base = mix(0.68, 0.46, sheer) * streak
      cr = base + 0.01; cg = base + 0.01; cb = base + 0.03
      if (u < 0.18) { cr = mix(0.22, cr, u / 0.18); cg = mix(0.38, cg, u / 0.18); cb = mix(0.20, cb, u / 0.18) }
    } else if (style === 'coastal') {
      const grass = palette?.grass || [0.30, 0.44, 0.26]
      const rock = palette?.rock || [0.46, 0.45, 0.42]
      const steep = clamp01((0.78 - ny) / 0.32)
      const patch = 0.88 + 0.18 * sin(ang * 6 + u * 5 + s3)
      cr = mix(grass[0], rock[0], steep) * patch
      cg = mix(grass[1], rock[1], steep) * patch
      cb = mix(grass[2], rock[2], steep) * patch
    } else if (style === 'volcano') {
      const base = palette?.base || [0.36, 0.28, 0.22]
      const hi = palette?.hi || [0.58, 0.38, 0.26]
      const rib = 0.88 + 0.16 * sin(ang * 11 + s2)
      cr = mix(base[0], hi[0], u) * rib
      cg = mix(base[1], hi[1], u) * rib
      cb = mix(base[2], hi[2], u) * rib
    } else if (style === 'scarp') {
      const shade = (0.34 + u * 0.28) * (0.86 + 0.20 * sin(ang * 9 + s1))
      cr = shade * 1.04; cg = shade * 0.99; cb = shade * 0.94
    } else {
      // 'crater' lunar ridges
      const shade = (0.38 + u * 0.34) * (0.88 + 0.18 * cos(ang * 8 + s2))
      cr = shade * 1.0; cg = shade * 0.99; cb = shade * 0.97
    }

    cols[i * 3] = clamp01(cr)
    cols[i * 3 + 1] = clamp01(cg)
    cols[i * 3 + 2] = clamp01(cb)
  }

  g.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
  return g
}

function expPeak(diff, width) {
  const a = Math.atan2(sin(diff), cos(diff))
  return Math.exp(-(a * a) / (width * width))
}
