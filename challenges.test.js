import test from 'node:test'
import assert from 'node:assert/strict'
import { cosmetics, normalizeProgress, isUnlocked } from './src/economy.js'
import {
  dayKey,
  weekKey,
  nextDailyReset,
  nextWeeklyReset,
  careerChallenges,
  dailyPool,
  weeklyPool,
  getDailyChallenges,
  getWeeklyChallenges,
  normalizeChallenges,
  recordRunForChallenges,
  listChallenges,
  claimableCount,
  claimChallenge
} from './src/challenges.js'

test('date keys, reset countdowns, and deterministic daily/weekly rotation work', () => {
  const day1 = new Date(2026, 11, 16, 14, 45)
  const day2 = new Date(2026, 11, 17, 10, 0)
  const nextWeek = new Date(2026, 11, 21, 9, 0)

  assert.equal(dayKey(day1), '2026-12-16')
  assert.equal(dayKey(day2), '2026-12-17')
  assert.notEqual(weekKey(day1), weekKey(nextWeek))
  assert.match(nextDailyReset(day1), /^\d+h \d+m$|^\d+m$/)
  assert.match(nextWeeklyReset(day1), /^\d+d \d+h$|^\d+h \d+m$/)

  const dA = getDailyChallenges(day1)
  const dB = getDailyChallenges(day1)
  assert.equal(dA.length, 3)
  assert.equal(dA[0].id, 'd_finish_1')
  assert.deepEqual(dA.map(c => c.id), dB.map(c => c.id))

  const wA = getWeeklyChallenges(day1)
  assert.equal(wA.length, 3)

  const state = normalizeProgress({ money: 0 })
  recordRunForChallenges(state, { trackId: 0, mode: 'race', place: 1, damage: 0.05, bestAir: 1, bestDrift: 0, boosts: 1, topSpeedKmh: 160 }, day1)
  assert.equal(listChallenges(state, 'daily', day1)[0].completed, true)
  // Next day resets daily progress
  assert.equal(listChallenges(state, 'daily', day2)[0].completed, false)
  // Weekly still intact before Monday, resets on nextWeek
  assert.ok(claimableCount(state, day1) >= 1)
  normalizeChallenges(state, nextWeek)
  assert.equal(state.challenges.weekly.key, weekKey(nextWeek))
})

test('every cosmetic reward in Career, Daily, and Weekly pools exists in economy catalog', () => {
  for (const def of [...careerChallenges, ...dailyPool, ...weeklyPool]) {
    if (def.reward.type === 'cosmetic') {
      const list = cosmetics[def.reward.category]
      assert.ok(Array.isArray(list), `Missing category ${def.reward.category} on ${def.id}`)
      assert.ok(list.some(c => c.id === def.reward.id), `Missing item ${def.reward.category}:${def.reward.id}`)
    } else {
      assert.equal(def.reward.type, 'money')
      assert.ok(def.reward.amount > 0)
    }
  }
})

test('finishing races and time trials unlocks career, daily, and weekly rewards and supports claiming', () => {
  const now = new Date(2026, 11, 16, 14, 0)
  const state = normalizeProgress({ money: 0 })
  normalizeChallenges(state, now)

  // Run 1: Time Trial on Tranquility Run under 45s, 0% damage, beating record, 2.6s air, 40m drift, 195 km/h
  const unlocked1 = recordRunForChallenges(state, {
    trackId: 0,
    mode: 'trial',
    assist: true,
    place: 1,
    finishTime: 41.5,
    beatRecord: true,
    damage: 0,
    hits: 0,
    bestAir: 2.6,
    bestDrift: 40,
    rotations: 1,
    boosts: 2,
    topSpeedKmh: 195
  }, now)

  const careerDoneIds = new Set(unlocked1.filter(c => c.scope === 'career').map(c => c.id))
  for (const id of ['clean_finish', 'untouchable', 'tt_pioneer', 'tt_breaker', 'tt_tranquility_45', 'air_king', 'drift_master', 'jet_speed']) {
    assert.ok(careerDoneIds.has(id), `Expected career challenge ${id} to complete`)
  }

  // Claim Boost · Prismatic Rainbow and check it unlocks directly into state.unlocked.boost
  assert.equal(isUnlocked(state, 'boost', 'rainbow'), false)
  const claimRainbow = claimChallenge(state, 'career', 'jet_speed', now)
  assert.equal(claimRainbow.ok, true)
  assert.equal(isUnlocked(state, 'boost', 'rainbow'), true)

  // Re-claiming fails cleanly
  assert.equal(claimChallenge(state, 'career', 'jet_speed', now).ok, false)

  // Winning all 9 circuits unlocks Lunar Contender (3 wins) & Grand Lunar Champion (9 wins)
  for (let id = 0; id < 9; id++) {
    recordRunForChallenges(state, {
      trackId: id,
      mode: 'race',
      assist: true,
      place: 1,
      finishTime: 50,
      beatRecord: false,
      damage: 0.05,
      hits: 1,
      bestAir: 1.5,
      bestDrift: 12,
      rotations: 0,
      boosts: 2,
      topSpeedKmh: 170
    }, now)
  }

  assert.equal(claimChallenge(state, 'career', 'first_win', now).ok, true)
  assert.equal(state.money, 8)
  assert.equal(claimChallenge(state, 'career', 'win_three_tracks', now).ok, true)
  assert.equal(isUnlocked(state, 'car', 'stratos'), true)
  assert.equal(claimChallenge(state, 'career', 'win_all_six', now).ok, true)
  assert.equal(isUnlocked(state, 'car', 'valkyrie'), true)

  // If a cosmetic reward was already bought, claiming awards fallback credits equal to its price
  state.unlocked.boost.push('flame')
  const beforeMoney = state.money
  const dupClaim = claimChallenge(state, 'career', 'clean_finish', now)
  assert.equal(dupClaim.ok, true)
  assert.equal(state.money, beforeMoney + 3)
})
