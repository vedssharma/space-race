import { cars } from './race.js'

export const payouts = { 1: 15, 2: 10, 3: 6, 4: 4, 5: 2, 6: 1 }

export function racePayout(place) {
  return payouts[place] ?? 0
}

export const categories = [
  { id: 'car', label: 'Car' },
  { id: 'body', label: 'Body' },
  { id: 'decal', label: 'Decal' },
  { id: 'tires', label: 'Tires' },
  { id: 'boost', label: 'Boost' }
]

export const cosmetics = {
  car: cars.map((c, index) => ({
    id: c.id,
    name: c.name,
    number: c.number,
    price: c.price,
    detail: c.detail,
    index
  })),
  body: [
    { id: 'pearl', name: 'Lunar Pearl', price: 0, color: '#f2eee6', metalness: 0.49, roughness: 0.235, clearcoat: 0.93, clearcoatRoughness: 0.105, accent: '#ff4b0a' },
    { id: 'fire', name: 'McLaren Papaya', price: 4, color: '#ff8000', metalness: 0.52, roughness: 0.21, clearcoat: 0.95, clearcoatRoughness: 0.09, accent: '#181a1e' },
    { id: 'rosso', name: 'Rosso Corsa', price: 5, color: '#d40000', metalness: 0.46, roughness: 0.19, clearcoat: 0.97, clearcoatRoughness: 0.08, accent: '#fff200' },
    { id: 'gulf', name: 'Gulf Sky Blue', price: 6, color: '#91bfda', metalness: 0.42, roughness: 0.20, clearcoat: 0.95, clearcoatRoughness: 0.09, accent: '#ff8c2f' },
    { id: 'cobalt', name: 'Orbital Cobalt', price: 7, color: '#3b82e0', metalness: 0.62, roughness: 0.20, clearcoat: 0.96, clearcoatRoughness: 0.08, accent: '#eee9d6' },
    { id: 'yellow', name: 'Speed Yellow', price: 7, color: '#ffd100', metalness: 0.40, roughness: 0.20, clearcoat: 0.96, clearcoatRoughness: 0.08, accent: '#181a1e' },
    { id: 'mantis', name: 'Verde Mantis', price: 8, color: '#00a86b', metalness: 0.58, roughness: 0.19, clearcoat: 0.96, clearcoatRoughness: 0.08, accent: '#181a1e' },
    { id: 'brg', name: 'British Racing', price: 9, color: '#0b4628', metalness: 0.60, roughness: 0.21, clearcoat: 0.95, clearcoatRoughness: 0.09, accent: '#e8b931' },
    { id: 'carbon', name: 'Stealth Carbon', price: 10, color: '#22252b', metalness: 0.35, roughness: 0.38, clearcoat: 0.55, clearcoatRoughness: 0.22, accent: '#ff5726' },
    { id: 'martini_navy', name: 'Martini Midnight', price: 10, color: '#0a1647', metalness: 0.64, roughness: 0.20, clearcoat: 0.96, clearcoatRoughness: 0.08, accent: '#d91016' },
    { id: 'jade', name: 'Cryo Emerald', price: 12, color: '#18b899', metalness: 0.66, roughness: 0.19, clearcoat: 0.96, clearcoatRoughness: 0.08, accent: '#f0ece0' },
    { id: 'plum', name: 'Midnight Purple', price: 14, color: '#4a1c6b', metalness: 0.72, roughness: 0.18, clearcoat: 0.97, clearcoatRoughness: 0.07, accent: '#38d9ff' },
    { id: 'silver', name: 'Silver Arrow', price: 15, color: '#c6cbd2', metalness: 0.86, roughness: 0.17, clearcoat: 0.98, clearcoatRoughness: 0.06, accent: '#d91411' },
    { id: 'gold', name: 'Apollo Gold', price: 18, color: '#e8b931', metalness: 0.88, roughness: 0.18, clearcoat: 0.98, clearcoatRoughness: 0.07, accent: '#181a1e' }
  ],
  decal: [
    { id: 'stock', name: 'Factory Twin', price: 0, pattern: 'twin', color: null, emissive: 0, swatch: '#ff4b0a' },
    { id: 'stealth', name: 'Clean Slate', price: 2, pattern: 'none', color: '#3a3e46', emissive: 0, swatch: '#3a3e46' },
    { id: 'center', name: 'Apex Wide', price: 3, pattern: 'wide', color: '#d91411', emissive: 0, swatch: '#d91411' },
    { id: 'gulf_band', name: 'Gulf Heritage', price: 5, pattern: 'wide_border', color: '#ff8c2f', secondary: '#081e2d', emissive: 0, swatchBg: 'linear-gradient(135deg,#081e2d 22%,#ff8c2f 22% 78%,#081e2d 78%)' },
    { id: 'jps', name: 'JPS Gold Line', price: 6, pattern: 'pinstripe', color: '#e8b931', emissive: 0, swatch: '#e8b931' },
    { id: 'chevron', name: 'Mission Aero', price: 7, pattern: 'flank', color: '#f5f2e8', emissive: 0, swatch: '#f5f2e8' },
    { id: 'martini', name: 'Martini Tri-Stripe', price: 9, pattern: 'tricolor', color: '#d91016', secondary: '#2fb8ec', tertiary: '#05053c', emissive: 0, swatchBg: 'linear-gradient(135deg,#05053c 33%,#2fb8ec 33% 66%,#d91016 66%)' },
    { id: 'marlboro', name: 'Scuderia Chevron', price: 10, pattern: 'chevron', color: '#e80020', secondary: '#ffffff', emissive: 0, swatchBg: 'linear-gradient(135deg,#e80020 50%,#ffffff 50%)' },
    { id: 'checkered', name: 'Finish Checkered', price: 11, pattern: 'checkered', color: '#f4f5f7', secondary: '#14161a', emissive: 0, swatchBg: 'repeating-conic-gradient(#f4f5f7 0 25%,#14161a 0 50%) 0 0/10px 10px' },
    { id: 'cyber', name: 'Plasma Neon', price: 12, pattern: 'twin', color: '#38d9ff', emissive: 0.85, swatch: '#38d9ff' },
    { id: 'acid', name: 'Acid Volt', price: 13, pattern: 'flank', color: '#c8ff2e', emissive: 0.72, swatch: '#c8ff2e' },
    { id: 'goldleaf', name: 'Lunar Foil', price: 15, pattern: 'flank', color: '#f2c14e', emissive: 0.14, swatch: '#f2c14e' }
  ],
  tires: [
    { id: 'regolith', name: 'Regolith Stock', price: 0, rimStyle: 'stock', rubber: '#19191b', rim: '#85888b', spoke: '#3c4146', wall: null, wallEmissive: 0, hub: '#ff4b0a', metalness: 0.78, roughness: 0.26, swatch: '#85888b' },
    { id: 'whitewall', name: 'Lunar Whitewall', price: 3, rimStyle: 'stock', rubber: '#17181b', rim: '#d8dce2', spoke: '#c5cbd4', wall: '#f0ece1', wallEmissive: 0, hub: '#ff4b0a', metalness: 0.84, roughness: 0.22, swatch: '#f0ece1' },
    { id: 'pirelli_hard', name: 'Slick · White Hard', price: 4, rimStyle: 'twin5', rubber: '#151619', rim: '#2b2f38', spoke: '#404652', wall: '#f4f6f8', wallEmissive: 0, hub: '#f4f6f8', metalness: 0.72, roughness: 0.25, swatch: '#f4f6f8' },
    { id: 'pirelli_med', name: 'Slick · Yellow Med', price: 5, rimStyle: 'twin5', rubber: '#141517', rim: '#232730', spoke: '#363c48', wall: '#ffd426', wallEmissive: 0, hub: '#ffd426', metalness: 0.74, roughness: 0.25, swatch: '#ffd426' },
    { id: 'slick_red', name: 'Slick · Red Soft', price: 6, rimStyle: 'twin5', rubber: '#141517', rim: '#202328', spoke: '#2a2e36', wall: '#ff3224', wallEmissive: 0, hub: '#ff3224', metalness: 0.65, roughness: 0.30, swatch: '#ff3224' },
    { id: 'pirelli_wet', name: 'Wet · Blue Rain', price: 6, rimStyle: 'stock', rubber: '#16181c', rim: '#9ea4ae', spoke: '#6f7580', wall: '#2ea3ff', wallEmissive: 0, hub: '#2ea3ff', metalness: 0.80, roughness: 0.24, swatch: '#2ea3ff' },
    { id: 'bronze', name: 'Volk TE37 · Bronze', price: 8, rimStyle: 'te37', rubber: '#19181a', rim: '#b88644', spoke: '#a47335', wall: '#d6a45c', wallEmissive: 0, hub: '#181a1e', metalness: 0.86, roughness: 0.24, swatch: '#b88644' },
    { id: 'te37_white', name: 'Volk TE37 · White', price: 9, rimStyle: 'te37', rubber: '#16171a', rim: '#f2f0ea', spoke: '#e6e3dc', wall: '#ff3224', wallEmissive: 0, hub: '#ff3224', metalness: 0.58, roughness: 0.22, swatch: '#f2f0ea' },
    { id: 'bbs_gold', name: 'BBS Mesh · Gold', price: 10, rimStyle: 'bbs', rubber: '#171719', rim: '#d8dce2', spoke: '#d4a22a', wall: '#f2c14e', wallEmissive: 0, hub: '#d4a22a', metalness: 0.90, roughness: 0.18, swatchBg: 'radial-gradient(circle,#d4a22a 58%,#d8dce2 60%)' },
    { id: 'aero_turbo', name: 'Turbofan Aero Disc', price: 11, rimStyle: 'aero', rubber: '#151619', rim: '#eceae2', spoke: '#262a32', wall: '#ff5726', wallEmissive: 0, hub: '#ff5726', metalness: 0.55, roughness: 0.26, swatchBg: 'radial-gradient(circle,#ff5726 24%,#eceae2 26% 74%,#262a32 76%)' },
    { id: 'beadlock_baja', name: 'Baja Beadlock', price: 11, rimStyle: 'beadlock', rubber: '#191817', rim: '#22252b', spoke: '#32363e', wall: '#c4954c', wallEmissive: 0, hub: '#ff5726', metalness: 0.72, roughness: 0.34, swatch: '#c4954c' },
    { id: 'cryo', name: 'Ion Aero · Cyan', price: 14, rimStyle: 'aero', rubber: '#13161b', rim: '#1a212b', spoke: '#283342', wall: '#38d9ff', wallEmissive: 0.9, hub: '#38d9ff', metalness: 0.78, roughness: 0.22, swatch: '#38d9ff' },
    { id: 'titanium', name: 'Apollo Gold Mesh', price: 16, rimStyle: 'bbs', rubber: '#161618', rim: '#e8b931', spoke: '#d4a324', wall: '#f7d86c', wallEmissive: 0, hub: '#ff4b0a', metalness: 0.92, roughness: 0.16, swatch: '#e8b931' }
  ],
  boost: [
    { id: 'ion', name: 'Cryo Ion', price: 0, style: 'jet', core: '#ffffff', outer: '#38d9ff', light: '#66ccff', particle: '#70d8ff', hud: '#38d9ff', swatch: '#38d9ff' },
    { id: 'flame', name: 'Afterburner Flame', price: 3, style: 'flame', core: '#fff4b8', outer: '#ff5a14', light: '#ff6b24', particle: '#ff7a2e', hud: '#ff6b24', swatchBg: 'linear-gradient(135deg,#fff099 20%,#ff5a14 85%)' },
    { id: 'gold_rush', name: 'Alpha Gold Rush', price: 5, style: 'spark', core: '#fff9d6', outer: '#ffb81c', light: '#ffd24c', particle: '#ffd95e', hud: '#ffd24c', swatchBg: 'linear-gradient(135deg,#fff6c2 20%,#e8a614 85%)' },
    { id: 'crimson_rings', name: 'Crimson Plasma', price: 6, style: 'rings', core: '#ffd6dc', outer: '#ff1e42', light: '#ff2a4d', particle: '#ff4260', hud: '#ff3656', swatchBg: 'radial-gradient(circle,#ffd6dc 25%,#ff1e42 65%,#540814 100%)' },
    { id: 'venom', name: 'Venom Acid', price: 7, style: 'bubbles', core: '#e0ffea', outer: '#18f06e', light: '#28ff7a', particle: '#3eff8a', hud: '#28ff7a', swatch: '#18f06e' },
    { id: 'dark_matter', name: 'Dark Matter', price: 8, style: 'vortex', core: '#f0d6ff', outer: '#9b2eff', secondary: '#ff38c8', light: '#b84dff', particle: '#c66bff', hud: '#b84dff', swatchBg: 'linear-gradient(135deg,#9b2eff 35%,#ff38c8 90%)' },
    { id: 'lightning', name: 'Voltaic Lightning', price: 9, style: 'lightning', core: '#ffffff', outer: '#4cb8ff', secondary: '#b8f4ff', light: '#7ad8ff', particle: '#9ce8ff', hud: '#6ed4ff', swatchBg: 'linear-gradient(135deg,#ffffff 30%,#4cb8ff 85%)' },
    { id: 'frostbite', name: 'Subzero Frost', price: 10, style: 'crystals', core: '#ffffff', outer: '#7ce8ff', secondary: '#d8faff', light: '#9cf0ff', particle: '#c8f6ff', hud: '#94ecff', swatch: '#9cf0ff' },
    { id: 'solar', name: 'Supernova Solar', price: 11, style: 'rings', core: '#fffce0', outer: '#ff9412', secondary: '#ff3d00', light: '#ffa62b', particle: '#ffb347', hud: '#ffa62b', swatchBg: 'radial-gradient(circle,#fffce0 24%,#ff9412 64%,#a82600 100%)' },
    { id: 'synthwave', name: 'Synthwave Vapor', price: 12, style: 'vortex', core: '#ffd6f2', outer: '#ff2eb8', secondary: '#38d9ff', light: '#ff4cc4', particle: '#ff66cc', hud: '#ff4cc4', swatchBg: 'linear-gradient(135deg,#ff2eb8 40%,#38d9ff 90%)' },
    { id: 'sakura', name: 'Lunar Sakura', price: 13, style: 'bubbles', core: '#fff0f7', outer: '#ff78b8', secondary: '#ffd1e6', light: '#ff99cc', particle: '#ffb3d9', hud: '#ff8cc6', swatch: '#ff8cc6' },
    { id: 'rainbow', name: 'Prismatic Rainbow', price: 16, style: 'rainbow', core: '#ffffff', outer: '#38d9ff', light: '#ffffff', particle: '#ffffff', hud: '#ff66cc', swatchBg: 'conic-gradient(#ff3b30,#ffcc00,#34c759,#38d9ff,#af52de,#ff2d55,#ff3b30)' }
  ]
}

export function getCosmetic(category, id) {
  const list = cosmetics[category]
  if (!list) return null
  return list.find(item => item.id === id) || list[0]
}

export function carIndexById(id) {
  const idx = cars.findIndex(c => c.id === id)
  return idx >= 0 ? idx : 0
}

export function normalizeHex(val) {
  if (typeof val !== 'string') return null
  const trimmed = val.trim().toLowerCase()
  return /^#[0-9a-f]{6}$/.test(trimmed) ? trimmed : null
}

const categoryMeta = categories.map(({ id: cat }) => {
  const list = cosmetics[cat]
  const starters = list.filter(item => item.price === 0).map(item => item.id)
  const valid = new Set(list.map(item => item.id))
  return { cat, starters, valid }
})

export function normalizeProgress(state) {
  const rawMoney = Number(state.money)
  const validMoney = Number.isFinite(rawMoney) && rawMoney >= 0 && Math.floor(rawMoney) === rawMoney
  if (validMoney && state.unlocked && typeof state.unlocked === 'object' && state.equipped && typeof state.equipped === 'object' && state.customColors && typeof state.customColors === 'object') {
    const p = state.customColors.primary, s = state.customColors.secondary
    const colorsOk = (p === null || (typeof p === 'string' && normalizeHex(p) === p)) && (s === null || (typeof s === 'string' && normalizeHex(s) === s))
    if (colorsOk) {
      let ok = true
      for (let m = 0; m < categoryMeta.length && ok; m++) {
        const { cat, starters, valid } = categoryMeta[m]
        const arr = state.unlocked[cat]
        if (!Array.isArray(arr) || arr.length < starters.length) { ok = false; break }
        for (let i = 0; i < arr.length; i++) {
          const id = arr[i]
          if (!valid.has(id)) { ok = false; break }
          for (let j = 0; j < i; j++) { if (arr[j] === id) { ok = false; break } }
          if (!ok) break
        }
        if (!ok) break
        for (let i = 0; i < starters.length; i++) {
          if (!arr.includes(starters[i])) { ok = false; break }
        }
        if (!ok || !arr.includes(state.equipped[cat])) { ok = false; break }
      }
      if (ok) return state
    }
  }
  state.money = Number.isFinite(rawMoney) ? Math.max(0, Math.floor(rawMoney)) : 0
  if (!state.unlocked || typeof state.unlocked !== 'object') state.unlocked = {}
  if (!state.equipped || typeof state.equipped !== 'object') state.equipped = {}
  state.customColors = {
    primary: normalizeHex(state.customColors?.primary),
    secondary: normalizeHex(state.customColors?.secondary)
  }
  const legacyCar = Number.isInteger(state.car) && cars[state.car]?.price === 0 ? cars[state.car].id : null
  if (!state.equipped.car && legacyCar) state.equipped.car = legacyCar
  for (let m = 0; m < categoryMeta.length; m++) {
    const { cat, starters, valid } = categoryMeta[m]
    const rawList = Array.isArray(state.unlocked[cat]) ? state.unlocked[cat] : []
    const unlocked = starters.slice()
    for (let i = 0; i < rawList.length; i++) {
      const itemId = rawList[i]
      if (valid.has(itemId) && !unlocked.includes(itemId)) unlocked.push(itemId)
    }
    state.unlocked[cat] = unlocked
    state.equipped[cat] = unlocked.includes(state.equipped[cat]) ? state.equipped[cat] : starters[0]
  }
  return state
}

export function setCustomColor(state, slot, hex) {
  normalizeProgress(state)
  if (slot !== 'primary' && slot !== 'secondary') return { ok: false, reason: 'invalid_slot' }
  const normalized = normalizeHex(hex)
  if (!normalized) return { ok: false, reason: 'invalid_color' }
  state.customColors[slot] = normalized
  return { ok: true, slot, color: normalized }
}

export function clearCustomColors(state) {
  normalizeProgress(state)
  state.customColors = { primary: null, secondary: null }
  return { ok: true }
}

export function isUnlocked(state, category, id) {
  return Boolean(state?.unlocked?.[category]?.includes(id))
}

export function awardRacePayout(state, place) {
  normalizeProgress(state)
  const earned = racePayout(place)
  state.money += earned
  return { earned, balance: state.money }
}

export function purchaseCosmetic(state, category, id) {
  normalizeProgress(state)
  const list = cosmetics[category]
  const item = list?.find(entry => entry.id === id)
  if (!item) return { ok: false, reason: 'invalid_item', balance: state.money }
  if (isUnlocked(state, category, id)) return { ok: false, reason: 'already_unlocked', balance: state.money }
  if (state.money < item.price) {
    return { ok: false, reason: 'insufficient_funds', needed: item.price - state.money, balance: state.money }
  }
  state.money -= item.price
  state.unlocked[category].push(id)
  state.equipped[category] = id
  return { ok: true, item, balance: state.money }
}

export function equipCosmetic(state, category, id) {
  normalizeProgress(state)
  if (!isUnlocked(state, category, id)) return { ok: false, reason: 'locked' }
  state.equipped[category] = id
  if (category === 'body') {
    state.customColors.primary = null
    state.customColors.secondary = null
  }
  return { ok: true, item: getCosmetic(category, id) }
}

export function resolvedCosmetics(state, overrides = {}) {
  normalizeProgress(state)
  let body = getCosmetic('body', overrides.body || state.equipped.body)
  let decal = getCosmetic('decal', overrides.decal || state.equipped.decal)
  const tires = getCosmetic('tires', overrides.tires || state.equipped.tires)
  const boost = getCosmetic('boost', overrides.boost || state.equipped.boost)
  if (!overrides.body) {
    const { primary, secondary } = state.customColors
    if (primary) body = { ...body, color: primary }
    if (secondary) {
      body = { ...body, accent: secondary }
      decal = { ...decal, color: secondary }
    }
  }
  return { body, decal, tires, boost }
}
