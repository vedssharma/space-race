import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { circuits, newRace } from './src/race.js'

test('cameraPose flips behind/ahead cleanly across Chase, Wide, and Hood modes when lookBack is held', async t => {
  const viewUrl = new URL('./src/view.js', import.meta.url)
  const raceUrl = new URL('./src/race.js', import.meta.url)
  const stubs = new Map([
    ['./vehicle', 'export function vehicle(){} export function metal(){} export function box(){} export function mesh(){} export function batch(){}'],
    ['./landscape', 'export function stars(){} export function terrain(){} export function road(){} export function boostMarkers(){}'],
    ['./debris', 'export function debris(){}']
  ])
  const hooks = registerHooks({
    resolve(id, context, next) {
      if (context.parentURL === viewUrl.href) {
        if (stubs.has(id)) {
          return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs.get(id)) }
        }
        if (id === './race') {
          return { shortCircuit: true, url: raceUrl.href }
        }
      }
      return next(id, context)
    }
  })
  t.after(() => hooks.deregister())

  const { cameraPose } = await import(viewUrl.href)
  const track = circuits[0]
  const r = newRace(track, 0, true)
  const d = r.drivers[0]
  Object.assign(d, track.at(120, 0), { s: 120, yaw: 0, v: 30, side: 0, grade: 0.04, deck: 2, y: 0, pitch: 0.02, roll: 0.1, heave: 0 })
  const camState = { heading: 0, camLag: 0.4, camLat: 0.2, jitter: 0 }

  for (const mode of [0, 1]) {
    const fwd = cameraPose(d, track, mode, camState, false)
    const rev = cameraPose(d, track, mode, camState, true)

    assert.ok(fwd.position[2] > d.z, `mode ${mode} forward camera should sit behind car (+Z when yaw=0)`)
    assert.ok(rev.position[2] < d.z, `mode ${mode} reverse camera should sit ahead of car (-Z when yaw=0)`)
    assert.ok(Math.abs((rev.rotation[1] - fwd.rotation[1]) - Math.PI) < 1e-9, `mode ${mode} reverse yaw should rotate by PI`)
    assert.ok(Math.abs((fwd.position[2] - d.z) + (rev.position[2] - d.z)) < 1e-9, `mode ${mode} longitudinal offset should mirror around car`)
    assert.ok(rev.rotation[0] < fwd.rotation[0], `mode ${mode} uphill grade pitch should mirror when looking back`)
    assert.equal(rev.fov, fwd.fov)
  }

  const hoodFwd = cameraPose(d, track, 2, camState, false)
  const hoodRev = cameraPose(d, track, 2, camState, true)
  assert.ok(hoodFwd.position[2] < d.z, 'hood forward camera should sit ahead of center')
  assert.ok(hoodRev.position[2] > d.z, 'hood reverse camera should mount toward rear deck')
  assert.ok(Math.abs((hoodRev.rotation[1] - hoodFwd.rotation[1]) - Math.PI) < 1e-9, 'hood reverse yaw should rotate by PI')
  assert.equal(hoodRev.fov, hoodFwd.fov)
})

test('src/main.js wires KeyB reverse camera hold into view.draw', () => {
  const mainSrc = readFileSync(new URL('./src/main.js', import.meta.url), 'utf8')
  assert.match(mainSrc, /'KeyB'/)
  assert.match(mainSrc, /view\.draw\(race,dt,prefs\.camera,keys\.has\('KeyB'\)\)/)
})

test('src/view.js uses PCFShadowMap, defines dragGarage, and matches boost-pad pickup particles to playerParticleCol', () => {
  const viewSrc = readFileSync(new URL('./src/view.js', import.meta.url), 'utf8')
  assert.match(viewSrc, /T\.PCFShadowMap\b/)
  assert.doesNotMatch(viewSrc, /PCFSoftShadowMap/)
  assert.match(viewSrc, /\bdragGarage\(/)
  const pickupBlock = viewSrc.slice(viewSrc.indexOf('if(d.boostPickup&&'), viewSrc.indexOf('if(!d.air&&!d.finish'))
  assert.match(pickupBlock, /playerParticleCol/)
  assert.match(pickupBlock, /boostSpec\?\.style==='rainbow'/)
})
