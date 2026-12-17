# Tidewater 3D — Development Roadmap

## Milestone 0 — Architecture, Stack & Persistence Lock-In ✅ COMPLETE
- [x] **0.1 Choose Target Engine / Stack** — Three.js Orthographic 3D + TypeScript + Vite
- [x] **0.2 Modular 8×8 Block Data Schema (`BlockChunk` JSON)** — `src/schema/BlockChunk.ts` + 6 chunks in `src/chunks/` + `WorldLoader.ts`
- [x] **0.3 Save / Load & State Serialization** — `src/engine/SaveSystem.ts` (3 slots + autosave + JSON export/import)
- [x] **0.4 Dual-City Chunk Streaming & Instanced Rendering** — `Stella Beach` ↔ procedural Coastal Viaduct Highway ↔ `Vespera Beach & Orbital Spaceport` (16 chunks with live O(1) streaming & `InstancedMesh` batching)

## Milestone 1 — Visual & Atmospheric Upgrade ✅ COMPLETE
- [x] **1.1 Material & Surface Pass** (`src/engine/MaterialLibrary.ts`: 512px corrugated/stenciled PBR maps, Bluffs interior-lit glass, emissive cyan roads, toggleable `[O]` Ink Lines)
- [x] **1.2 Dynamic Lighting, Bloom & Weather** (`src/engine/AtmosphereFX.ts`: additive neon/lamp bloom, flickering wall consoles, spinning AC fans, animated water, diagonal rain + wet sheen)
- [x] **1.3 Smart Occlusion & Cutaway Walls** (`ThreeScene.ts` sightline cutaway for upper-tier stacks)
- [x] **1.4 Detailed Vehicle Models & Animations** (`src/engine/VehicleBuilder.ts`: sculpted Bike, Hover Bike, Hover Car, Nomad Shuttle & Vanguard Starship with banking & trails)
- [x] **1.5 Articulated Player Character & Vehicle Mount Animations** (`src/engine/PlayerAnimator.ts`: multi-joint walk cycle, stair climbing/descent, interact reach, parked personal vehicles, leg-swing bike mounting & riding with spinning wheels, and gull-wing Hover Car entry/exit with visible seated driver)

## Milestone 2 — Walkable Interiors & Shuttle Mobile Home ✅ COMPLETE
- [x] **2.1 Seamless Cutaway Building Interiors** (`src/engine/InteriorScene.ts`: Tidewater Express Garage, Starter Sleep Pod #04, Stacks Noodle Diner, Bluffs Exchange, Vespera Spaceport Concourse)
- [x] **2.2 Walkable Nomad Shuttle Interior** (3D cutaway matching `IMG_3245`: twin cockpit expeditions, blue water cooler galley & ore refinery, lockers, warm-lit bunks, landing legs, rear cyan thrusters)
- [x] **2.3 Shuttle Customization & Artifact Display** (5 physical 3D cabin upgrades saved in `SaveDataV1` + live 3D Artifact Display Shelf)

## Milestone 3 — Living City: NPCs, Traffic, Factions & Wiring Puzzles ✅ COMPLETE
- [x] **3.1 Ambient Street & Harbor Traffic** (`src/engine/LivingCity3D.ts`: autonomous hover-bikes & Bluffs hover-cars with crosswalk/player braking + brake lights, and harbor canal tugboats with wakes)
- [x] **3.2 Named NPCs, Dialogue & 4 District Factions** (7 gritty cyberpunk NPCs including Archivist Nyx across **Tidewater Dock Union**, **Stacks Fixer Syndicate**, **Bluffs Corporate Directorate**, and **The Hollow Archivists** with soft-tension standing & rank perks)
- [x] **3.3 Deeper Wall-Console & Exposed Wiring Systems** (traced 3D glowing wire runs + interactive 4-relay circuit panels unlocking the Bluffs Checkpoint, Sleep Pods Hydraulic Rooftop Lift, and walkable cutaway **Underground Fixer Vault**)
- [x] **3.4 Expanded Odd Jobs & Smuggling Loop** (timed hot-food runs, fragile cargo integrity, 3-stop courier chains, contraband Checkpoint scans, and physical 3D salvage pod recovery)

## Milestone 3.5 — Street & Vehicular Combat ✅ COMPLETE
- [x] **3.5.1 On-Foot Combat & Survival** (`src/engine/CombatSystem3D.ts`: mouse-click/keyboard `[J]` firing, mobile auto-aim `FIRE` button, `[X]` EMP stun-pulse, `[Shift]` dodge-dash, HP/Shield/Hull vitals HUD, `[H]` Med-Stims, Terminal Armory & weapons)
- [x] **3.5.2 Hostile Faction Threats & Patrols** (Alley Scrap-Raiders, Syndicate Turf Enforcers, Directorate Security Drones + dynamic Pursuit Drones on contraband scan)
- [x] **3.5.3 Vehicular Combat & Viaduct Chases** (automatic Bike sidearm, Hover Bike Twin Nose Blasters & Hover Car Heavy Twin Plasma Cannons, Coastal Viaduct Pursuit Interceptors, chassis repairs at Garage/Terminals)

## Milestone 4 — Playable Off-World Biomes & Active Mining (NEXT)
- [ ] **4.1 Playable Off-World Mini-Maps**
- [ ] **4.2 Active Mining & Scanning Gameplay**
- [ ] **4.3 Environmental Hazards, Ruin Defense Turrets & Ancient Ruins**

## Milestone 5 — City Expansion, Modular Building & Interplanetary Arc
- [ ] **5.1 Expanded City Districts & Chunk Streaming**
- [ ] **5.2 Optional Modular Building / Outpost Customization**
- [ ] **5.3 Interplanetary Ship Outfitting, Ship-to-Ship Battles & Mystery Finale**

## Milestone 6 — Audio, Polish & Release Prep
- [ ] **6.1 Dynamic Adaptive Audio & Ambient Soundscape**
- [ ] **6.2 UX, Accessibility & Controller Support**
- [ ] **6.3 Build & Distribution**
