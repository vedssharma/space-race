import { getCosmetic, isUnlocked, normalizeProgress } from './economy.js'

const DAY_MS = 86400000
const trackKey = (planetId, trackId) => `${planetId || 'moon'}:${trackId}`
const normTrackEntry = v => typeof v === 'string' && v.includes(':') ? v : `moon:${v}`

export function dayKey(now = new Date()) {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function weekKey(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const day = d.getDay() || 7
  d.setDate(d.getDate() + 4 - day)
  const yearStart = new Date(d.getFullYear(), 0, 1)
  const week = Math.ceil((((d - yearStart) / DAY_MS) + 1) / 7)
  return `${d.getFullYear()}-W${String(week).padStart(2, '0')}`
}

function formatCountdown(ms) {
  const totalMin = Math.max(1, Math.ceil(ms / 60000))
  const days = Math.floor(totalMin / 1440)
  const hours = Math.floor((totalMin % 1440) / 60)
  const mins = totalMin % 60
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${mins}m`
  return `${mins}m`
}

export function nextDailyReset(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return formatCountdown(next - now)
}

export function nextWeeklyReset(now = new Date()) {
  const dow = now.getDay()
  const daysUntilMon = (8 - dow) % 7 || 7
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilMon)
  return formatCountdown(next - now)
}

function seedHash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function pickRotated(pool, key, count) {
  const items = [...pool]
  let s = seedHash(key)
  for (let i = items.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0
    const j = s % (i + 1)
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items.slice(0, count)
}

export const careerChallenges = [
  { id: 'first_win', title: 'First Flag', desc: 'Place 1st in any Race', target: 1, reward: { type: 'money', amount: 8 }, progress: s => s.raceWins > 0 ? 1 : 0 },
  { id: 'clean_finish', title: 'Clean Sweep', desc: 'Finish any run with under 10% damage', target: 1, reward: { type: 'cosmetic', category: 'boost', id: 'flame' }, progress: s => s.cleanRuns10 > 0 ? 1 : 0 },
  { id: 'untouchable', title: 'Untouchable', desc: 'Finish any run with 0% damage', target: 1, reward: { type: 'cosmetic', category: 'body', id: 'brg' }, progress: s => s.zeroDamageRuns > 0 ? 1 : 0 },
  { id: 'tt_pioneer', title: 'Clock Chaser', desc: 'Complete your first Time Trial run', target: 1, reward: { type: 'cosmetic', category: 'decal', id: 'gulf_band' }, progress: s => s.ttRuns > 0 ? 1 : 0 },
  { id: 'tt_breaker', title: 'Record Breaker', desc: 'Beat an existing Time Trial personal best', target: 1, reward: { type: 'cosmetic', category: 'tires', id: 'bronze' }, progress: s => s.ttRecordsBeaten > 0 ? 1 : 0 },
  { id: 'tt_tranquility_45', title: 'Tranquility Express', desc: 'Finish Tranquility Run Time Trial under 00:45.00', target: 1, reward: { type: 'cosmetic', category: 'boost', id: 'gold_rush' }, progress: s => s.tranquilitySub45 ? 1 : 0 },
  { id: 'tt_all_six', title: 'Master of Time', desc: 'Finish a Time Trial on all 9 circuits', target: 9, reward: { type: 'cosmetic', category: 'car', id: 'solstice' }, progress: s => s.ttTracks.length },
  { id: 'win_three_tracks', title: 'Lunar Contender', desc: 'Place 1st in Race mode on 3 different circuits', target: 3, reward: { type: 'cosmetic', category: 'car', id: 'stratos' }, progress: s => s.winTracks.length },
  { id: 'win_all_six', title: 'Grand Lunar Champion', desc: 'Place 1st in Race mode on all 9 circuits', target: 9, reward: { type: 'cosmetic', category: 'car', id: 'valkyrie' }, progress: s => s.winTracks.length },
  { id: 'air_king', title: 'Low-G Flyer', desc: 'Hold a single jump for at least 2.5 seconds', target: 1, reward: { type: 'cosmetic', category: 'boost', id: 'lightning' }, progress: s => s.bestAir >= 2.5 ? 1 : 0 },
  { id: 'drift_master', title: 'Regolith Drifter', desc: 'Hold a single drift for 35m or farther', target: 1, reward: { type: 'cosmetic', category: 'tires', id: 'bbs_gold' }, progress: s => s.bestDrift >= 35 ? 1 : 0 },
  { id: 'jet_speed', title: 'Supersonic Burst', desc: 'Reach 190 km/h with Jet Boost', target: 1, reward: { type: 'cosmetic', category: 'boost', id: 'rainbow' }, progress: s => s.bestSpeedKmh >= 190 ? 1 : 0 }
]

export const dailyPool = [
  { id: 'd_finish_1', title: 'Daily Warmup', desc: 'Complete 1 Race or Time Trial', target: 1, reward: { type: 'money', amount: 4 }, apply: (p, run) => p + 1 },
  { id: 'd_win_1', title: 'Daily Victory', desc: 'Place 1st in a Race today', target: 1, reward: { type: 'money', amount: 6 }, apply: (p, run) => p + (run.mode !== 'trial' && run.place === 1 ? 1 : 0) },
  { id: 'd_boost_2', title: 'Thruster Burn', desc: 'Use Jet Boost 2+ times in one run', target: 1, reward: { type: 'money', amount: 5 }, apply: (p, run) => p + (run.boosts >= 2 ? 1 : 0) },
  { id: 'd_tt_1', title: 'Solo Sprint', desc: 'Complete 1 Time Trial run today', target: 1, reward: { type: 'money', amount: 4 }, apply: (p, run) => p + (run.mode === 'trial' ? 1 : 0) },
  { id: 'd_clean_20', title: 'Careful Driver', desc: 'Finish a run under 20% damage', target: 1, reward: { type: 'money', amount: 5 }, apply: (p, run) => p + (run.damage < 0.20 ? 1 : 0) },
  { id: 'd_podium_2', title: 'Double Podium', desc: 'Finish 1st or 2nd in 2 Races today', target: 2, reward: { type: 'money', amount: 8 }, apply: (p, run) => p + (run.mode !== 'trial' && run.place <= 2 ? 1 : 0) },
  { id: 'd_air_2', title: 'Orbital Launch', desc: 'Hit a 2.0s+ jump in any run', target: 1, reward: { type: 'money', amount: 5 }, apply: (p, run) => p + (run.bestAir >= 2.0 ? 1 : 0) },
  { id: 'd_speed_175', title: 'Overdrive', desc: 'Reach 175 km/h during a run', target: 1, reward: { type: 'money', amount: 5 }, apply: (p, run) => p + (run.topSpeedKmh >= 175 ? 1 : 0) },
  { id: 'd_drift_20', title: 'Sideways Dust', desc: 'Hold a 20m+ drift in any run', target: 1, reward: { type: 'money', amount: 6 }, apply: (p, run) => p + (run.bestDrift >= 20 ? 1 : 0) }
]

export const weeklyPool = [
  { id: 'w_races_5', title: 'Endurance Driver', desc: 'Finish 5 runs across any mode', target: 5, reward: { type: 'money', amount: 15 }, apply: (p, run) => p + 1 },
  { id: 'w_wins_3', title: 'Podium Regular', desc: 'Place 1st in 3 Races this week', target: 3, reward: { type: 'money', amount: 18 }, apply: (p, run) => p + (run.mode !== 'trial' && run.place === 1 ? 1 : 0) },
  { id: 'w_tt_3', title: 'Time Attack Week', desc: 'Complete 3 Time Trial runs this week', target: 3, reward: { type: 'cosmetic', category: 'tires', id: 'aero_turbo' }, apply: (p, run) => p + (run.mode === 'trial' ? 1 : 0) },
  { id: 'w_clean_3', title: 'Clean Streak', desc: 'Finish 3 runs under 15% damage', target: 3, reward: { type: 'cosmetic', category: 'body', id: 'plum' }, apply: (p, run) => p + (run.damage < 0.15 ? 1 : 0) },
  { id: 'w_boost_10', title: 'Rocket Fuel', desc: 'Fire Jet Boost 10 times this week', target: 10, reward: { type: 'cosmetic', category: 'boost', id: 'dark_matter' }, apply: (p, run) => p + (run.boosts || 0) },
  { id: 'w_tracks_3', title: 'Lunar Explorer', desc: 'Finish runs on 3 different circuits this week', target: 3, reward: { type: 'track_set' }, apply: null }
]
// Give Lunar Explorer its cosmetic reward cleanly
weeklyPool[5].reward = { type: 'cosmetic', category: 'decal', id: 'martini' }

export function getDailyChallenges(now = new Date()) {
  const key = dayKey(now)
  return [dailyPool[0], ...pickRotated(dailyPool.slice(1), 'daily-' + key, 2)]
}

export function getWeeklyChallenges(now = new Date()) {
  const key = weekKey(now)
  return pickRotated(weeklyPool, 'weekly-' + key, 3)
}

export function rewardLabel(reward) {
  if (!reward) return ''
  if (reward.type === 'money') return `+$${reward.amount}`
  const item = getCosmetic(reward.category, reward.id)
  const catNames = { car: 'Car', body: 'Body', decal: 'Decal', tires: 'Tires', boost: 'Boost' }
  return `${catNames[reward.category] || reward.category} · ${item?.name || reward.id}`
}

function ensureTrackKeys(arr) {
  if (!Array.isArray(arr)) return []
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i]
    if (typeof v !== 'string' || !v.includes(':')) return [...new Set(arr.map(normTrackEntry))]
    for (let j = 0; j < i; j++) {
      if (arr[j] === v) return [...new Set(arr.map(normTrackEntry))]
    }
  }
  return arr
}

export function normalizeChallenges(state, now = new Date()) {
  normalizeProgress(state)
  if (!state.challenges || typeof state.challenges !== 'object') state.challenges = {}
  const ch = state.challenges
  if (!ch.stats || typeof ch.stats !== 'object') ch.stats = {}
  const st = ch.stats
  st.raceWins = Number(st.raceWins) || 0
  st.cleanRuns10 = Number(st.cleanRuns10) || 0
  st.zeroDamageRuns = Number(st.zeroDamageRuns) || 0
  st.ttRuns = Number(st.ttRuns) || 0
  st.ttRecordsBeaten = Number(st.ttRecordsBeaten) || 0
  st.tranquilitySub45 = Boolean(st.tranquilitySub45)
  st.ttTracks = ensureTrackKeys(st.ttTracks)
  st.winTracks = ensureTrackKeys(st.winTracks)
  st.bestAir = Number(st.bestAir) || 0
  st.bestDrift = Number(st.bestDrift) || 0
  st.bestSpeedKmh = Number(st.bestSpeedKmh) || 0
  if (!Array.isArray(ch.claimed)) ch.claimed = []

  const dk = dayKey(now)
  if (!ch.daily || ch.daily.key !== dk) {
    ch.daily = { key: dk, progress: {}, claimed: [] }
  }
  if (!ch.daily.progress || typeof ch.daily.progress !== 'object') ch.daily.progress = {}
  if (!Array.isArray(ch.daily.claimed)) ch.daily.claimed = []

  const wk = weekKey(now)
  if (!ch.weekly || ch.weekly.key !== wk) {
    ch.weekly = { key: wk, progress: {}, tracks: [], claimed: [] }
  }
  if (!ch.weekly.progress || typeof ch.weekly.progress !== 'object') ch.weekly.progress = {}
  ch.weekly.tracks = ensureTrackKeys(ch.weekly.tracks)
  if (!Array.isArray(ch.weekly.claimed)) ch.weekly.claimed = []
  return ch
}

function defsForScope(scope, now) {
  if (scope === 'daily') return getDailyChallenges(now)
  if (scope === 'weekly') return getWeeklyChallenges(now)
  return careerChallenges
}

function listChallengesNormalized(ch, scope, now) {
  const defs = defsForScope(scope, now)
  return defs.map(def => {
    let rawProg = 0
    let claimed = false
    if (scope === 'career') {
      rawProg = def.progress(ch.stats)
      claimed = ch.claimed.includes(def.id)
    } else {
      const bucket = ch[scope]
      rawProg = def.id === 'w_tracks_3' ? bucket.tracks.length : (Number(bucket.progress[def.id]) || 0)
      claimed = bucket.claimed.includes(def.id)
    }
    const progress = Math.min(def.target, Math.max(0, rawProg))
    const completed = progress >= def.target
    return {
      id: def.id,
      scope,
      title: def.title,
      desc: def.desc,
      progress,
      target: def.target,
      completed,
      claimed,
      claimable: completed && !claimed,
      reward: def.reward,
      rewardLabel: rewardLabel(def.reward)
    }
  })
}

export function listChallenges(state, scope = 'daily', now = new Date()) {
  return listChallengesNormalized(normalizeChallenges(state, now), scope, now)
}

export function claimableCount(state, now = new Date()) {
  const ch = normalizeChallenges(state, now)
  let count = 0
  for (const scope of ['daily', 'weekly', 'career']) {
    const list = listChallengesNormalized(ch, scope, now)
    for (let i = 0; i < list.length; i++) if (list[i].claimable) count++
  }
  return count
}

export function recordRunForChallenges(state, run, now = new Date()) {
  const ch = normalizeChallenges(state, now)
  const before = new Map()
  for (const scope of ['daily', 'weekly', 'career']) {
    for (const c of listChallengesNormalized(ch, scope, now)) {
      before.set(scope + ':' + c.id, c.completed)
    }
  }

  const st = ch.stats
  const isTrial = run.mode === 'trial'
  const planetId = run.planetId || 'moon'
  const key = trackKey(planetId, run.trackId)
  if (!isTrial && run.place === 1) {
    st.raceWins++
    if (!st.winTracks.includes(key)) st.winTracks.push(key)
  }
  if (run.damage < 0.10) st.cleanRuns10++
  if (run.damage <= 0.001) st.zeroDamageRuns++
  if (isTrial) {
    st.ttRuns++
    if (run.beatRecord) st.ttRecordsBeaten++
    if (planetId === 'moon' && run.trackId === 0 && run.finishTime < 45) st.tranquilitySub45 = true
    if (!st.ttTracks.includes(key)) st.ttTracks.push(key)
  }
  st.bestAir = Math.max(st.bestAir, run.bestAir || 0)
  st.bestDrift = Math.max(st.bestDrift, run.bestDrift || 0)
  st.bestSpeedKmh = Math.max(st.bestSpeedKmh, run.topSpeedKmh || 0)

  for (const def of getDailyChallenges(now)) {
    const prev = Number(ch.daily.progress[def.id]) || 0
    ch.daily.progress[def.id] = Math.min(def.target, def.apply(prev, run))
  }
  for (const def of getWeeklyChallenges(now)) {
    if (def.id === 'w_tracks_3') {
      if (!ch.weekly.tracks.includes(key)) ch.weekly.tracks.push(key)
      ch.weekly.progress[def.id] = Math.min(def.target, ch.weekly.tracks.length)
    } else {
      const prev = Number(ch.weekly.progress[def.id]) || 0
      ch.weekly.progress[def.id] = Math.min(def.target, def.apply(prev, run))
    }
  }

  const newlyCompleted = []
  for (const scope of ['daily', 'weekly', 'career']) {
    for (const c of listChallengesNormalized(ch, scope, now)) {
      if (c.completed && !before.get(scope + ':' + c.id)) newlyCompleted.push(c)
    }
  }
  return newlyCompleted
}

export function claimChallenge(state, scope, id, now = new Date()) {
  const ch = normalizeChallenges(state, now)
  const item = listChallengesNormalized(ch, scope, now).find(c => c.id === id)
  if (!item) return { ok: false, reason: 'not_found' }
  if (!item.completed) return { ok: false, reason: 'not_completed' }
  if (item.claimed) return { ok: false, reason: 'already_claimed' }

  if (scope === 'career') ch.claimed.push(id)
  else ch[scope].claimed.push(id)

  const rw = item.reward
  if (rw.type === 'money') {
    state.money += rw.amount
    return { ok: true, rewardText: `+$${rw.amount}`, cashBonus: rw.amount, unlockedItem: null, balance: state.money }
  }

  const cos = getCosmetic(rw.category, rw.id)
  if (isUnlocked(state, rw.category, rw.id)) {
    const fallback = cos?.price || 5
    state.money += fallback
    return { ok: true, rewardText: `+$${fallback} (${cos?.name || rw.id} already owned)`, cashBonus: fallback, unlockedItem: null, balance: state.money }
  }
  state.unlocked[rw.category].push(rw.id)
  return { ok: true, rewardText: rewardLabel(rw), cashBonus: 0, unlockedItem: { category: rw.category, item: cos }, balance: state.money }
}
