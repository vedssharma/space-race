# SELENE — Solar Rush

**Play online:** [space-race-ten.vercel.app](https://space-race-ten.vercel.app/)

A 3D planetary motorsport racing game built with Three.js and Vite. Race across five worlds with real-life surface gravities, launch off variable-scale ramps, drift on low-gravity regolith, manage directional chassis damage, and duel tactical boost-equipped rivals.

---

## Destinations & Circuits (5 Worlds · 45 Circuits)

Every destination uses its real-life surface gravity for traction, suspension load, ramp scaling, and airborne ballistics, and features 9 distinct circuits from Rookie to Mythic:

| Planet | Gravity | Description | Sample / Signature Circuits |
| --- | --- | --- | --- |
| **Moon** | `1.62 m/s²` | Low-gravity basalt maria & impact craters | Tranquility Run, Copernicus Ridge, Tycho Rift, Aitken Singularity |
| **Mercury** | `3.70 m/s²` | Blistering iron crust under a giant sun | Caloris Basin, Rachmaninoff Rim, Discovery Rupes, Kuiper Core |
| **Venus** | `8.87 m/s²` | Dense sulfuric haze & scorched basalt ridges | Maxwell Montes, Ishtar Terra, Aphrodite Rift, Devana Abyss |
| **Earth** | `9.81 m/s²` | High-gravity alpine passes & sunlit canyons | San Francisco Bay, Grand Canyon, Tokyo Expressway, Giza Plateau, Swiss Alps, Paris Champs, New York Skyline, Yosemite Valley, Mount Fuji Pass |
| **Mars** | `3.72 m/s²` | Iron-oxide dust canyons & polar scarps | Jezero Delta, Tharsis Rise, Valles Marineris, Acidalia Singularity |

- **Elite Track Progression:** Place **1st or 2nd** in Race mode on all 6 opening circuits (`1–6`) on a world to unlock its 3 Elite circuits (`7–9`).

---

## Features & Mechanics

- **Two Game Modes:**
  - **Race:** 6-car grid against 5 AI opponents with payouts (`$15` / `$10` / `$6` / `$4` / `$2` / `$1` for 1st–6th).
  - **Time Trials:** Solo time attack with separate per-planet, per-handling personal best records.
- **Handling Modes:**
  - **Assisted:** Adds lateral grip and corner guidance.
  - **Natural Grip:** Uses gravity-scaled planetary traction and fully manual steering.
- **Fair, Tactical Jet Boost (`1.8s` burn · `10s` recharge):**
  - Hold left click to fire jet boost in short bursts or one full burn (`1.32x` top speed cap and thruster thrust). Releasing pauses fuel drain; depleting the tank triggers a `10s` recharge.
  - All 5 AI rivals use the exact same boost duration, recharge cycle, and thrust, deciding when to boost based on alignment, corner braking envelopes, moving barriers, hazards, ramps, and traffic.
  - **Ground Boost Markers:** Glowing cyan boost pads placed across all 45 circuits replenish boost to `100%` on pickup for any of the 6 racers (cancelling an active `10s` recharge or topping off partial charge, with a `6s` pad respawn cooldown).
- **4-Wheel Physics, Ramps & Stunts:**
  - Suspension heave, pitch, roll, weight transfer under acceleration/braking, brake rotor heating, and wheelspin telemetry.
  - Handbrake drifting (`Shift`) with countersteering and drift distance tracking.
  - Variable kickers and mega-ramps with edge-straddling physics, mid-air pitch control, and clean 360° spin detection.
- **Directional Damage & Hazards:**
  - Static rocks, barriers, and oscillating moving barriers (`slider` hazards) plus car-to-car and guardrail collisions.
  - 4-zone panel deformation (`front`, `rear`, `left`, `right`) affecting power, top speed, and grip.
- **Cameras, Audio & Touch Support:**
  - **3 Cameras + Reverse View:** Chase, Wide, and Hood view (`C`), plus hold-to-look-back reverse camera (`B`).
  - **Procedural Web Audio Engine:** Multi-band engine loop, gear shifts, road/skid/grit layers, jet boost ignition/burn, and directional collision transients (`M` to mute).
  - **Responsive Touch HUD:** On-screen driving, drift, brake, and jet controls for touch/mobile screens.

---

## Garage, Economy & Challenges

- **8 Vehicles:**
  - *Starters:* **Apex GT** (`#07`), **Vega RS** (`#21`), **Atlas X** (`#46`)
  - *Unlockable:* **Stratos 84** (`#77`), **Solstice LMP** (`#91`), **Titan Baja** (`#88`), **Aether F1** (`#01`), **Valkyrie X** (`#99`)
- **Deep Customization:** 14 metallic/clearcoat paints, 12 decals, 13 rim/tire styles, and 12 jet boost visual effects (with live 3D showroom preview).
- **Challenges:** Rotating **Daily**, **Weekly**, and **Career** challenges rewarding credits and exclusive cosmetics.

---

## Controls

| Action | Input |
| --- | --- |
| Accelerate / Reverse (or Air Pitch) | `W` / `S` or `↑` / `↓` |
| Steer (or Air 360° Spin) | `A` / `D` or `←` / `→` |
| Drift (while steering above 25 km/h) | Hold `Shift` |
| Brake | `Space` |
| Jet Boost | Hold Left Mouse Button (`LMB`) |
| Recover Car | `R` |
| Cycle Camera (Chase / Wide / Hood) | `C` |
| Reverse Camera (Look Back) | Hold `B` |
| Pause | `Esc` or `P` |
| Mute / Unmute Audio | `M` |
| Toggle Fullscreen | `F` |

---

## Local Development & Tests

```bash
# Install dependencies
npm install

# Start the local Vite dev server
npm run dev

# Run the unit & simulation test suite (155 tests)
node --test *.test.js

# Build production bundle (dist/ + standalone Lunar Rush.html)
npm run build

# Preview production build
npm run preview
```

### Project Structure

```text
├── index.html          # Main application shell, menus, and HUD
├── standalone.js       # Bundles dist/ into a single-file Lunar Rush.html
├── src/
│   ├── main.js         # UI flow, input handling, minimap, HUD loop
│   ├── race.js         # Circuit generator, physics tick, AI driver logic
│   ├── boost.js        # Player & tactical AI jet boost state machine
│   ├── contact.js      # Oriented-box collisions, rails, hazards, damage
│   ├── ramps.js        # Ramp support, edge straddling, and lip launch
│   ├── drift.js        # Handbrake drift dynamics and scoring
│   ├── planets.js      # 5 planetary destinations, gravities, elite unlocks
│   ├── trackLayouts.js # 45 circuit waypoint layouts
│   ├── landscape.js    # Procedural terrain, road ribbons, rails, and props
│   ├── earthThemes.js  # Earth biome visuals & landmark outposts
│   ├── cityBuilder.js  # Procedural city architecture for Earth urban tracks
│   ├── vehicle.js      # Procedural 3D car models, damage deformation, boost FX
│   ├── bodywork.js     # Chassis bodywork & dent deformation
│   ├── view.js         # Three.js renderer, UnrealBloomPass, particles, cameras
│   ├── audio.js        # Web Audio API engine & FX synthesizer
│   ├── economy.js      # Credits, garage catalog, unlocks, equipped look
│   └── challenges.js   # Daily, weekly, and career challenge tracker
└── *.test.js           # Node test runner suite (physics, AI, circuits, UI)
```

---

## Credits

See [CREDITS.txt](CREDITS.txt) for third-party audio and texture attributions:
- **Engine loop:** qubodup ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/))
- **Idle loop:** domasx2 (CC0)
- **Moon 02 surface textures:** Poly Haven ([CC0](https://creativecommons.org/publicdomain/zero/1.0/))
