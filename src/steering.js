const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const STEP = 1 / 120
const ONE_MINUS_EXP_12 = 1 - Math.exp(-STEP * 12)
const ONE_MINUS_EXP_16 = 1 - Math.exp(-STEP * 16)

export function updatePlayerSteer(d, steer, dt) {
  const turningIn = steer !== 0 && (d.steer === 0 || Math.sign(steer) === Math.sign(d.steer))
  const k = dt === STEP ? (turningIn ? ONE_MINUS_EXP_12 : ONE_MINUS_EXP_16) : (1 - Math.exp(-dt * (turningIn ? 12 : 16)))
  d.steer += (steer - d.steer) * k
  return d.steer
}

export function computePlayerCornering({
  speed,
  dir,
  grip,
  thrust,
  bend,
  steer,
  guidance,
  assist,
  hereYaw,
  aheadYaw,
  dYaw,
  center,
  handbrake,
  side,
}, out) {
  const cornerTightness = clamp((Math.abs(bend) - 0.003) / 0.018, 0, 1)
  let yawRate
  let wheelAngle

  if (assist) {
    const correction = clamp(-center * 0.012, -0.46, 0.46)
    const lock = 0.20 + 0.42 / (1 + speed * 0.058)
    const target = hereYaw + angle(aheadYaw - hereYaw) * (0.48 + 0.14 * cornerTightness) + dir * (steer * lock + correction)
    const effGuidance = Math.max(guidance, 0.34 * cornerTightness)
    const rawYaw = angle(target - dYaw) * (3.8 + 0.8 * cornerTightness) * guidance
      + bend * (speed * dir) * (0.76 + 0.18 * cornerTightness) * Math.max(guidance, 0.36)
      + steer * (1 - guidance) * dir * (1.02 + 0.48 * cornerTightness)
    const maxTurn = Math.min(speed * 0.22, grip * (1.36 + 0.42 * cornerTightness) / Math.max(1, speed))
    yawRate = clamp(rawYaw, -maxTurn, maxTurn)
    wheelAngle = steer * (0.48 / (1 + speed * 0.045))
  } else {
    const rawYaw = (speed * dir) * Math.tan(steer * (0.56 / (1 + speed * 0.042))) / 2.85
    const turnGrip = Math.max(grip * (1.42 + 0.44 * cornerTightness), (9.8 + grip * 1.1) * cornerTightness)
    const maxTurn = Math.min(speed * 0.21, turnGrip / Math.max(1, speed))
    yawRate = clamp(rawYaw, -maxTurn, maxTurn)
    wheelAngle = steer * (0.50 / (1 + speed * 0.042))
  }

  const effectiveThrustForLat = thrust * (1 - 0.38 * Math.abs(steer))
  const latBudget = Math.sqrt(Math.max(0, grip * grip - effectiveThrustForLat * effectiveThrustForLat))
  const sideDamp = handbrake ? 1.8 : 1.8 + 0.75 * cornerTightness

  if (out) {
    out.yawRate = yawRate
    out.wheelAngle = wheelAngle
    out.latBudget = latBudget
    out.sideDamp = sideDamp
    out.cornerTightness = cornerTightness
    return out
  }
  return { yawRate, wheelAngle, latBudget, sideDamp, cornerTightness }
}
