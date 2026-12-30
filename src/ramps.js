/**
 * Resolve ramp surface support, partial edge straddling, mid-ramp edge drop-off,
 * lip launch, and lateral side-wall collisions.
 */
const rampPose = { x: 0, z: 0, yaw: 0 }
const snappedPose = { x: 0, z: 0, yaw: 0 }

export function resolveRamps(race, d, prev, dt, g, vx, vz, rampRiseFn, out) {
  const carHW = 1.08
  const wallHW = 1.23
  let floor = 0
  let onRamp = false
  const ramps = race.track.ramps
  const rampsSorted = ramps._sorted === true
  const atInto = race.track.atInto

  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i]
    if (rampsSorted && r.s > d.s) break
    if (d.s < r.s || prev > r.s + r.len) continue

    const offset = d.lane - r.lane
    const dist = Math.abs(offset)
    const sideSign = offset >= 0 ? 1 : -1
    if (dist > r.w / 2 + carHW) continue

    const cover = Math.max(0, Math.min(1, (r.w / 2 + carHW - dist) / (carHW + 0.38)))
    const rise = rampRiseFn
      ? rampRiseFn(r, g)
      : Math.min(
          r.rise * (typeof race.rampScale === 'number' && g === race.gravity
            ? race.rampScale
            : Math.min(2.75, Math.max(1, Math.pow(g / 1.62, 0.56)))),
          r.len * 0.17,
          4.6
        )
    const slope = rise / r.len
    const h = (d.s - r.s) * slope
    const hEff = h * (0.25 + 0.75 * cover)
    const effSlope = slope * (0.35 + 0.65 * cover)

    if (d.s <= r.s + r.len) {
      if (d.y >= hEff - 0.38) {
        onRamp = true
        floor = Math.max(floor, hEff)
        if (!d.air) {
          d.pitch = Math.atan(effSlope)
          if (cover < 0.99) {
            const edgeRoll = sideSign * Math.min(0.36, Math.atan2(h * 0.85, carHW * 2) * (1 - cover * 0.65))
            d.roll += (edgeRoll - d.roll) * Math.min(1, dt * 18)
          }
          if (d.rampClimb) {
            d.rampClimb.slope = effSlope
            d.rampClimb.sideSign = sideSign
            d.rampClimb.cover = cover
            d.rampClimb.sEnd = r.s + r.len
          } else {
            d.rampClimb = { slope: effSlope, sideSign, cover, sEnd: r.s + r.len }
          }
        }
      } else if (!d.air && d.s > r.s + 1.2) {
        const here = atInto ? atInto(d.s, 0, rampPose) : race.track.at(d.s)
        const targetLane = r.lane + sideSign * (r.w / 2 + wallHW)
        const snapped = atInto ? atInto(d.s, targetLane, snappedPose) : race.track.at(d.s, targetLane)
        d.x = snapped.x
        d.z = snapped.z
        d.lane = targetLane

        const nx = Math.cos(here.yaw)
        const nz = Math.sin(here.yaw)
        const tx = Math.sin(here.yaw)
        const tz = -Math.cos(here.yaw)
        const fwd = vx * tx + vz * tz
        let lat = vx * nx + vz * nz
        if (lat * sideSign < 0) lat = sideSign * Math.max(0.6, Math.abs(lat) * 0.25)
        vx = tx * fwd + nx * lat
        vz = tz * fwd + nz * lat
        d.v = Math.sin(d.yaw) * vx - Math.cos(d.yaw) * vz
        d.side = Math.cos(d.yaw) * vx + Math.sin(d.yaw) * vz

        d.scrape = Math.max(d.scrape || 0, 0.55)
        d.yawKick = Math.max(-2.4, Math.min(2.4, (d.yawKick || 0) + sideSign * 0.25))
      }
    } else {
      onRamp = true
      if (!d.air && d.y > Math.max(0.06, rise * (0.25 + 0.75 * cover) - 0.28)) {
        const fwd = Math.max(0, (d.s - prev) / dt)
        d.vy = fwd * (effSlope + d.grade)
        d.v *= 1 / Math.sqrt(1 + effSlope * effSlope)
        d.air = dt
        if (cover < 0.95) {
          d.roll = Math.max(-0.45, Math.min(0.45, d.roll + sideSign * 0.14 * (1 - cover)))
          d.spin = (d.spin || 0) + sideSign * 0.35 * (1 - cover)
        }
        d.rampClimb = null
      }
    }
  }

  if (!onRamp && !d.air && d.rampClimb && d.y > 0.08) {
    const fwd = Math.max(0, (d.s - prev) / dt)
    const rcSlope = d.rampClimb.slope
    d.vy = fwd * (rcSlope + d.grade)
    d.v *= 1 / Math.sqrt(1 + rcSlope * rcSlope)
    d.air = dt
    d.roll = Math.max(-0.45, Math.min(0.45, d.roll + d.rampClimb.sideSign * 0.16))
    d.rampClimb = null
  } else if (!onRamp) {
    d.rampClimb = null
  }

  if (out) {
    out.floor = floor
    out.vx = vx
    out.vz = vz
    return out
  }
  return { floor, vx, vz }
}
