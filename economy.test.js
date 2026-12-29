import test from 'node:test'
import assert from 'node:assert/strict'
import {
  payouts,
  racePayout,
  cosmetics,
  categories,
  carIndexById,
  normalizeProgress,
  isUnlocked,
  awardRacePayout,
  purchaseCosmetic,
  equipCosmetic,
  resolvedCosmetics,
  setCustomColor,
  clearCustomColors,
  normalizeHex
} from './src/economy.js'
import { circuits, newRace, tick } from './src/race.js'

test('race payouts award $15, $10, $6, $4, $2, $1 for 1st through 6th place', () => {
  assert.deepEqual(payouts, { 1: 15, 2: 10, 3: 6, 4: 4, 5: 2, 6: 1 })
  assert.equal(racePayout(1), 15)
  assert.equal(racePayout(2), 10)
  assert.equal(racePayout(3), 6)
  assert.equal(racePayout(4), 4)
  assert.equal(racePayout(5), 2)
  assert.equal(racePayout(6), 1)
  assert.equal(racePayout(0), 0)
  assert.equal(racePayout(7), 0)
})

test('normalizeProgress clamps money, preserves starters, and rejects invalid equipped IDs', () => {
  const dirty = normalizeProgress({
    money: -25.8,
    unlocked: { body: ['ghost_id', 'cobalt'], decal: 'bad', tires: ['cryo', 'cryo'] },
    equipped: { body: 'gold', decal: 'nonexistent', tires: 'cryo' }
  })
  assert.equal(dirty.money, 0)
  assert.deepEqual(dirty.unlocked.body, ['pearl', 'cobalt'])
  assert.deepEqual(dirty.unlocked.decal, ['stock'])
  assert.deepEqual(dirty.unlocked.tires, ['regolith', 'cryo'])
  assert.equal(dirty.equipped.body, 'pearl')
  assert.equal(dirty.equipped.decal, 'stock')
  assert.equal(dirty.equipped.tires, 'cryo')

  const nanMoney = normalizeProgress({ money: Number.NaN })
  assert.equal(nanMoney.money, 0)
})

test('awardRacePayout accumulates earnings across finishes', () => {
  const state = normalizeProgress({ money: 0 })
  assert.deepEqual(awardRacePayout(state, 1), { earned: 15, balance: 15 })
  assert.deepEqual(awardRacePayout(state, 2), { earned: 10, balance: 25 })
  assert.deepEqual(awardRacePayout(state, 3), { earned: 6, balance: 31 })
  assert.deepEqual(awardRacePayout(state, 4), { earned: 4, balance: 35 })
  assert.deepEqual(awardRacePayout(state, 5), { earned: 2, balance: 37 })
  assert.deepEqual(awardRacePayout(state, 6), { earned: 1, balance: 38 })
  assert.equal(state.money, 38)
})

test('purchaseCosmetic enforces funds, deducts price, unlocks, and auto-equips', () => {
  const state = normalizeProgress({ money: 3 })
  const tooExpensive = purchaseCosmetic(state, 'body', 'fire') // costs $4
  assert.equal(tooExpensive.ok, false)
  assert.equal(tooExpensive.reason, 'insufficient_funds')
  assert.equal(tooExpensive.needed, 1)
  assert.equal(state.money, 3)
  assert.equal(isUnlocked(state, 'body', 'fire'), false)

  awardRacePayout(state, 6) // +$1 -> $4
  const bought = purchaseCosmetic(state, 'body', 'fire')
  assert.equal(bought.ok, true)
  assert.equal(bought.balance, 0)
  assert.equal(isUnlocked(state, 'body', 'fire'), true)
  assert.equal(state.equipped.body, 'fire')

  const duplicate = purchaseCosmetic(state, 'body', 'fire')
  assert.equal(duplicate.ok, false)
  assert.equal(duplicate.reason, 'already_unlocked')
})

test('equipCosmetic only equips unlocked cosmetics', () => {
  const state = normalizeProgress({ money: 0 })
  assert.equal(equipCosmetic(state, 'decal', 'cyber').ok, false)
  assert.equal(state.equipped.decal, 'stock')

  state.money = 12
  assert.equal(purchaseCosmetic(state, 'decal', 'cyber').ok, true)
  assert.equal(equipCosmetic(state, 'decal', 'stock').ok, true)
  assert.equal(state.equipped.decal, 'stock')
  assert.equal(equipCosmetic(state, 'decal', 'cyber').ok, true)
  assert.equal(state.equipped.decal, 'cyber')
})

test('completing a simulated race awards place payout to unlock body, decal, and tires', () => {
  const race = newRace(circuits[0], 0, true)
  const player = race.drivers[0]
  const state = normalizeProgress({ money: 0 })
  for (let i = 0; i < 6500 && !player.finish; i++) {
    const t = race.track
    const ahead = t.at(player.s + 14)
    const steer = Math.max(-1, Math.min(1, Math.atan2(
      Math.sin(ahead.yaw - player.yaw),
      Math.cos(ahead.yaw - player.yaw)
    ) * 2.4 - player.lane * 0.14))
    tick(race, { gas: 1, reverse: 0, steer, brake: false, drift: false, boost: i >= 420 && i < 636 })
  }
  assert.ok(player.finish > 0, 'player should finish Tranquility Run')
  const { earned } = awardRacePayout(state, race.place)
  assert.equal(earned, payouts[race.place])

  // Ensure enough to test unlocking across all three categories
  while (state.money < 10) awardRacePayout(state, 1)
  const startBal = state.money
  const bodyItem = cosmetics.body.find(c => c.id === 'fire')
  const decalItem = cosmetics.decal.find(c => c.id === 'center')
  const tireItem = cosmetics.tires.find(c => c.id === 'whitewall')

  assert.equal(purchaseCosmetic(state, 'body', bodyItem.id).ok, true)
  assert.equal(purchaseCosmetic(state, 'decal', decalItem.id).ok, true)
  assert.equal(purchaseCosmetic(state, 'tires', tireItem.id).ok, true)
  assert.equal(state.money, startBal - bodyItem.price - decalItem.price - tireItem.price)

  const look = resolvedCosmetics(state)
  assert.equal(look.body.id, 'fire')
  assert.equal(look.decal.id, 'center')
  assert.equal(look.tires.id, 'whitewall')
})

test('expanded catalog includes 8 cars, 14 paints, 12 decals, 13 tires, 12 boosts and unlockable cars/boosts', () => {
  assert.deepEqual(categories.map(c => c.id), ['car', 'body', 'decal', 'tires', 'boost'])
  assert.equal(cosmetics.car.length, 8)
  assert.equal(cosmetics.body.length, 14)
  assert.equal(cosmetics.decal.length, 12)
  assert.equal(cosmetics.tires.length, 13)
  assert.equal(cosmetics.boost.length, 12)

  const state = normalizeProgress({ money: 44 })
  assert.deepEqual(state.unlocked.car, ['apex', 'vega', 'atlas'])
  assert.deepEqual(state.unlocked.boost, ['ion'])
  assert.equal(isUnlocked(state, 'car', 'aether'), false)
  assert.equal(equipCosmetic(state, 'car', 'aether').ok, false)

  const buyCar = purchaseCosmetic(state, 'car', 'aether')
  assert.equal(buyCar.ok, true)
  assert.equal(state.equipped.car, 'aether')
  assert.equal(state.money, 26)
  assert.equal(carIndexById(state.equipped.car), 6)
  assert.equal(equipCosmetic(state, 'car', 'atlas').ok, true)
  assert.equal(carIndexById(state.equipped.car), 2)

  assert.equal(purchaseCosmetic(state, 'boost', 'flame').ok, true)
  assert.equal(state.money, 23)
  assert.equal(resolvedCosmetics(state).boost.id, 'flame')

  assert.equal(purchaseCosmetic(state, 'boost', 'rainbow').ok, true)
  assert.equal(state.money, 7)
  assert.equal(resolvedCosmetics(state).boost.id, 'rainbow')
  assert.equal(equipCosmetic(state, 'boost', 'ion').ok, true)
  assert.equal(resolvedCosmetics(state).boost.id, 'ion')
})

test('custom primary and secondary colors sanitize, apply to resolvedCosmetics, preserve finish, yield to previews, and reset on preset equip', () => {
  assert.equal(normalizeHex('#12ABef'), '#12abef')
  assert.equal(normalizeHex('#fff'), null)
  assert.equal(normalizeHex('blue'), null)

  const state = normalizeProgress({
    money: 20,
    customColors: { primary: '#ABCDEF', secondary: 'invalid' }
  })
  assert.deepEqual(state.customColors, { primary: '#abcdef', secondary: null })

  const baseBody = cosmetics.body.find(b => b.id === 'pearl')
  assert.equal(resolvedCosmetics(state).body.color, '#abcdef')
  assert.equal(resolvedCosmetics(state).body.metalness, baseBody.metalness)
  assert.equal(resolvedCosmetics(state).body.clearcoat, baseBody.clearcoat)

  // Secondary color updates both body.accent and decal.color
  assert.equal(setCustomColor(state, 'secondary', '#FFDD00').ok, true)
  assert.equal(setCustomColor(state, 'primary', 'bad').ok, false)
  assert.equal(setCustomColor(state, 'badslot', '#112233').ok, false)

  const customLook = resolvedCosmetics(state)
  assert.equal(customLook.body.color, '#abcdef')
  assert.equal(customLook.body.accent, '#ffdd00')
  assert.equal(customLook.decal.color, '#ffdd00')

  // Previewing a locked body preset must NOT be masked by customColors
  const previewLook = resolvedCosmetics(state, { body: 'rosso' })
  assert.equal(previewLook.body.id, 'rosso')
  assert.equal(previewLook.body.color, '#d40000')

  // Equipping a body preset clears customColors
  assert.equal(purchaseCosmetic(state, 'body', 'fire').ok, true)
  assert.equal(setCustomColor(state, 'primary', '#008080').ok, true)
  assert.equal(resolvedCosmetics(state).body.color, '#008080')
  assert.equal(equipCosmetic(state, 'body', 'pearl').ok, true)
  assert.deepEqual(state.customColors, { primary: null, secondary: null })
  assert.equal(resolvedCosmetics(state).body.color, baseBody.color)

  // clearCustomColors clears both slots explicitly
  setCustomColor(state, 'primary', '#111111')
  setCustomColor(state, 'secondary', '#222222')
  clearCustomColors(state)
  assert.deepEqual(state.customColors, { primary: null, secondary: null })
})
