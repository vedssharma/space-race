/**
 * Post-ramp boost-pad clearance and placement logic.
 * Zero external dependencies.
 */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

/**
 * Minimum distance past the ramp lip (r.s + r.len) where a car travelling at
 * race speed (50 m/s) is guaranteed to have landed and settled on gravity g.
 */
export function rampPadClearance(r, g = 1.62, rampRiseFn) {
  const effRise = typeof rampRiseFn === 'function'
    ? rampRiseFn(r, g)
    : Math.min(r.rise * Math.min(2.75, Math.max(1, Math.pow(g / 1.62, 0.56))), r.len * 0.17, 4.6)
  const slope = effRise / Math.max(0.1, r.len)
  const vy = 50 * slope
  const flight = (vy + Math.sqrt(vy * vy + 2 * g * effRise)) / g
  const airDist = 50 * flight
  return Math.max(80, Math.ceil(airDist + 24))
}

/**
 * Returns true if track position s falls inside any ramp's no-pad zone:
 * approach (-20m), deck, or post-ramp airborne/settle runout.
 */
export function isInRampNoPadZone(s, ramps = [], g = 1.62) {
  return ramps.some(r => s > r.s - 20 && s < r.s + r.len + rampPadClearance(r, g))
}

/**
 * Merge ramp no-pad zones clipped to [minS, maxS] and return complementary
 * integer-snapped grounded safe intervals [lo, hi].
 */
function buildSafeIntervals(minS, maxS, ramps, gravity) {
  if (maxS < minS) return []

  const forbidden = ramps
    .map(r => [r.s - 20, r.s + r.len + rampPadClearance(r, gravity)])
    .filter(([a, b]) => b > minS && a < maxS)
    .map(([a, b]) => [Math.max(minS, a), Math.min(maxS, b)])
    .sort((x, y) => x[0] - y[0])

  const merged = []
  for (const [a, b] of forbidden) {
    if (!merged.length || a > merged[merged.length - 1][1]) {
      merged.push([a, b])
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b)
    }
  }

  const rawSafe = []
  let cursor = minS
  for (const [fStart, fEnd] of merged) {
    if (fStart > cursor) rawSafe.push([cursor, fStart])
    cursor = Math.max(cursor, fEnd)
  }
  if (cursor < maxS) rawSafe.push([cursor, maxS])

  const safe = []
  for (const [a, b] of rawSafe) {
    const lo = Math.ceil(a)
    const hi = Math.floor(b)
    if (hi >= lo) safe.push({ lo, hi, span: hi - lo })
  }
  return safe
}

/**
 * Distribute targetCount positions proportionally across grounded safe intervals
 * while respecting minimum spacing. Returns { positions, spacing } or null if
 * the requested spacing cannot fit targetCount pads.
 */
function distributeAcrossIntervals(safeIntervals, targetCount, spacing) {
  const caps = safeIntervals.map(iv => Math.floor(iv.span / spacing) + 1)
  const totalCap = caps.reduce((acc, c) => acc + c, 0)
  if (totalCap < targetCount) return null

  const totalWeight = safeIntervals.reduce((acc, iv) => acc + Math.max(1, iv.span + spacing), 0)
  const raw = safeIntervals.map(iv => (Math.max(1, iv.span + spacing) / totalWeight) * targetCount)
  const alloc = raw.map((val, k) => Math.min(caps[k], Math.floor(val)))
  let assigned = alloc.reduce((acc, n) => acc + n, 0)

  // Assign remaining slots to intervals with the largest fractional remainder
  // (or, once remainders are exhausted, the widest per-pad gap).
  while (assigned < targetCount) {
    let best = -1
    let bestFrac = -Infinity
    let bestGap = -Infinity
    for (let k = 0; k < safeIntervals.length; k++) {
      if (alloc[k] >= caps[k]) continue
      const frac = raw[k] - alloc[k]
      const gap = safeIntervals[k].span / (alloc[k] + 1)
      if (frac > bestFrac + 1e-9 || (Math.abs(frac - bestFrac) <= 1e-9 && gap > bestGap)) {
        best = k
        bestFrac = frac
        bestGap = gap
      }
    }
    if (best === -1) break
    alloc[best]++
    assigned++
  }

  const positions = []
  for (let k = 0; k < safeIntervals.length; k++) {
    const count = alloc[k]
    if (count <= 0) continue
    const { lo, hi, span } = safeIntervals[k]
    const ivPos = []
    if (count === 1) {
      ivPos.push(Math.round((lo + hi) / 2))
    } else {
      // Use centered spacing when the interval has extra slack beyond the minimum
      // spacing; otherwise span edge-to-edge so every gap stays >= spacing.
      const insetStep = span / count
      if (insetStep >= spacing) {
        for (let j = 0; j < count; j++) {
          ivPos.push(clamp(Math.round(lo + insetStep * (j + 0.5)), lo, hi))
        }
      } else {
        const step = span / (count - 1)
        for (let j = 0; j < count; j++) {
          ivPos.push(clamp(Math.round(lo + step * j), lo, hi))
        }
      }

      // Enforce spacing strictly after rounding while staying within [lo, hi].
      // Since count <= Math.floor(span / spacing) + 1, both passes succeed.
      for (let j = 1; j < ivPos.length; j++) {
        if (ivPos[j] - ivPos[j - 1] < spacing) ivPos[j] = ivPos[j - 1] + spacing
      }
      if (ivPos[ivPos.length - 1] > hi) {
        ivPos[ivPos.length - 1] = hi
        for (let j = ivPos.length - 2; j >= 0; j--) {
          if (ivPos[j + 1] - ivPos[j] < spacing) ivPos[j] = ivPos[j + 1] - spacing
        }
      }
    }
    for (const s of ivPos) positions.push(s)
  }
  return positions
}

/**
 * Pick a lane that stays clear of nearby static hazards (|h.s - s| < 18).
 */
function avoidStaticHazards(s, preferredLane, width, hazards) {
  const maxLane = Math.max(0, width - 2.8)
  const near = hazards.filter(h => Math.abs(h.s - s) < 18 && h.type !== 'slider')
  let lane = clamp(preferredLane, -maxLane, maxLane)
  if (!near.length) return lane

  const minClearance = cand => {
    let worst = Infinity
    for (const h of near) {
      worst = Math.min(worst, Math.abs(h.lane - cand) - (h.r + 3.0))
    }
    return worst
  }

  if (minClearance(lane) >= 0) return lane

  for (const h of near) {
    if (Math.abs(h.lane - lane) < h.r + 3.0) {
      const flipped = (h.lane > 0 ? -1 : 1) * Math.min(width - 3.2, Math.max(2.8, width * 0.42))
      const clampedFlip = clamp(flipped, -maxLane, maxLane)
      if (minClearance(clampedFlip) >= 0) return clampedFlip
      lane = clampedFlip
    }
  }

  if (minClearance(lane) >= 0) return lane

  // Fallback: sample across the safe width and pick the lane with best clearance
  // (ties broken by closeness to the preferred lane).
  let bestLane = lane
  let bestScore = minClearance(lane)
  let bestDist = Math.abs(lane - preferredLane)
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    const cand = -maxLane + (2 * maxLane * i) / steps
    const score = minClearance(cand)
    const dist = Math.abs(cand - preferredLane)
    if (score > bestScore + 1e-6 || (Math.abs(score - bestScore) <= 1e-6 && dist < bestDist)) {
      bestLane = cand
      bestScore = score
      bestDist = dist
    }
  }
  return bestLane
}

/**
 * Place boost pads strictly on grounded, post-landing track sections.
 */
export function placeBoostPads({
  length,
  width,
  id = 0,
  pIdx = 0,
  gravity = 1.62,
  ramps = [],
  hazards = []
}) {
  const minS = 110
  const maxS = Math.floor(length - 80)
  const safeIntervals = buildSafeIntervals(minS, maxS, ramps, gravity)
  if (!safeIntervals.length) return []

  const minTarget = id >= 2 ? 20 : 8
  const targetCount = Math.max(minTarget, Math.round((length - 200) / 145))

  let chosenSpacing = 58
  let positions = null

  // Prefer >= 58m spacing; relax smoothly toward 48m to hit targetCount.
  for (let sp = 58; sp >= 48; sp -= 2) {
    const attempt = distributeAcrossIntervals(safeIntervals, targetCount, sp)
    if (attempt) {
      positions = attempt
      chosenSpacing = sp
      break
    }
  }

  // Extreme fallback for very tight synthetic tracks: relax below 48m as far
  // as needed to hit targetCount.
  if (!positions) {
    for (let sp = 46; sp >= 1; sp--) {
      const attempt = distributeAcrossIntervals(safeIntervals, targetCount, sp)
      if (attempt) {
        positions = attempt
        chosenSpacing = sp
        break
      }
    }
  }

  // Last resort if the total safe integer positions are fewer than targetCount.
  if (!positions) {
    positions = []
    for (const iv of safeIntervals) {
      for (let s = iv.lo; s <= iv.hi; s++) positions.push(s)
    }
    chosenSpacing = 1
  }

  const maxLane = Math.max(0, width - 2.8)
  const laneFracs = [-0.52, 0, 0.52, -0.28, 0.28]
  const pads = []

  for (let idx = 0; idx < positions.length; idx++) {
    let s = positions[idx]
    if (s < minS || s > maxS || isInRampNoPadZone(s, ramps, gravity)) continue

    let lane = laneFracs[(idx + id + pIdx) % laneFracs.length] * (width - 3.2)
    const nearSlider = hazards.find(h => h.type === 'slider' && Math.abs(h.s - s) < 18)
    if (nearSlider) {
      const nudged = Math.round(nearSlider.s + 22)
      const spacingOk = positions.every((other, j) => j === idx || Math.abs(other - nudged) >= chosenSpacing)
      if (
        nudged >= minS &&
        nudged <= maxS &&
        !isInRampNoPadZone(nudged, ramps, gravity) &&
        spacingOk
      ) {
        s = nudged
        positions[idx] = nudged
      } else {
        lane = (idx % 2 ? 1 : -1) * Math.min(width - 2.6, Math.max(7.9, width - 2.8))
      }
    }

    lane = avoidStaticHazards(s, lane, width, hazards)
    pads.push({
      id: 0,
      s,
      lane: Number(clamp(lane, -maxLane, maxLane).toFixed(2)),
      r: 2.3
    })
  }

  pads.sort((a, b) => a.s - b.s)
  for (let i = 0; i < pads.length; i++) pads[i].id = i
  return pads
}
