# Tidewater 3D — Stella Beach & Vespera Beach

An isometric science-fiction sandbox game built with **Three.js Orthographic 3D + TypeScript + Vite**.

Explore multi-tiered interconnected 8×8 diorama blocks spanning weathered cyberpunk shipping-container stacks (**Stella Beach**), a procedurally generated **Coastal Viaduct Highway**, and the sleek affluent district & orbital launch pads of **Vespera Beach**. Earn credits through odd jobs, inter-city contracts, ore mining, wired switch puzzles, and relic hunting to upgrade your fleet from a starter bike all the way to an interplanetary starship.

## Play in the Browser

- **GitHub Pages (Live):** Play directly in any browser at **https://dezboi.github.io/tidewater-3d/** (served from `main` → `/docs`).
- **Offline Single-File Build:** Open [`docs/index.html`](./docs/index.html) directly in any modern browser — Three.js, styles, and all 16 city chunks are bundled inline with zero external dependencies.

## Controls

| Key | Action |
|---|---|
| `W` `A` `S` `D` / Arrow Keys | Move along isometric grid streets, catwalks & stairs |
| `E` / `Space` | Interact with consoles, switches, ore veins, artifacts, blueprints, patrols & doorways |
| `B` | Open Manuals & Gear Library (read owned books, view moves, blueprints & arsenal) |
| `J` | Challenge nearest patrol to a 1-on-1 Turn-Based Battle (or Spar inside the Dojo) |
| `H` | Inject Med-Stim (+55 HP / +20 Shield) |
| `M` | Toggle procedural Web Audio combat &amp; ambient sound (`🔊` / `🔇`) |
| `F` | Mount / dismount street ride, enter Hover Car, or exit current interior |
| `V` | Swap between owned street rides (Bike, Hover Bike, Hover Car) |
| `Q` / `R` or Mouse Drag | Rotate camera (90° snap or free orbit) |
| Mouse Wheel | Zoom in / out |
| `O` | Toggle graphic-novel ink outlines |
| `G` | Toggle 8×8 chunk grid overlay |

### Mobile & Touch Controls
- **Virtual Directional Thumbstick (bottom-left):** Auto-enabled on phones/touchscreens (or toggled anytime via **Touch Stick**). Moves smoothly along the isometric grid with soft cardinal assist for stairs, catwalks, and cutaway interiors.
- **Right-Hand Action Cluster:** `USE` / `MINE` / `FLIP` / `ENTER` / `BOARD` / `DUEL` (or tap the interact banner), `DUEL` / `SPAR`, `RIDE` / `CAR` / `EXIT`, `SWAP`, `BOOKS` (Manuals & Gear), `⟲` / `⟳` 90° camera buttons, and `MENU`.
- **Direct Touch Camera:** 1-finger drag on the map to orbit; 2-finger pinch to zoom.
- **Compact Phone HUD & Mobile Battle Deck:** Top-right `☰ Menu` keeps exploration clean, and the Turn-Based Battle Arena adapts cleanly to portrait phones with stacked quick-select weapon/move dropdowns.

## Local Development

```bash
npm install
npm run dev
```

Build a fresh self-contained single-file browser export:

```bash
npm run build:standalone -- docs/index.html
```

## Architecture & Milestones

See [`ROADMAP.md`](./ROADMAP.md) for full milestone tracking:
- **M0 / M0.4:** Three.js Orthographic 3D + TypeScript stack, modular 8×8 `BlockChunk` JSON schema, 3-slot `SaveDataV1` persistence, and O(1) dual-city chunk streaming (`Stella Beach` ↔ `Coastal Viaduct` ↔ `Vespera Beach Spaceport`).
- **M1 / M1.5:** Weathered corrugated PBR materials, additive neon bloom, 3D rain & wet-road sheen, smart camera cutaway occlusion, sculpted 5-tier vehicles/ships, and articulated multi-joint courier animations (walking, stair climbing, bike mounting/riding, and gull-wing Hover Car canopy entry).
- **M2:** Walkable 3D cutaway building interiors (Tidewater Express Garage, Starter Sleep Pod #04, Stacks Noodle Diner, Bluffs Exchange, Vespera Spaceport Concourse) and a fully walkable **Nomad Planetary Shuttle** mobile home with twin-seat cockpit expeditions, ore refinery smelter, live 3D Artifact Display Shelf, and 5 purchasable physical 3D cabin upgrades.
- **M3:** Living city with autonomous hover-bike/car traffic (yielding with brake lights at crosswalks) & harbor canal tugboats, 7 gritty cyberpunk NPCs across 4 soft-tension factions (Dock Union, Fixer Syndicate, Bluffs Directorate, Hollow Archivists), traced 3D wire runs + 4-relay power-routing junction panels (Checkpoint Bypass, Sleep Pods Hydraulic Rooftop Lift, walkable cutaway Underground Fixer Vault), and expanded timed/fragile/chain/contraband/salvage jobs.
- **M3.5:** 1-on-1 **Turn-Based Side-View Spectacle Combat** (`src/engine/TurnBattleArena.ts`) with blurred live 3D location backdrops + foreground silhouettes, exaggerated dynamic slash/beam/particle/dying FX, quick dropdown categories (**Projectile**, **Energy**, **Particle** weapons + **Martial Arts** & **Sword Styles**), walkable **Tidewater Forge & Weapon Workshop** (craft from mined ores + 3D Blueprint Data-Pods), **Iron Tide Martial & Sword Dojo** (training + safe sparring ring), **Bookstores in both cities** (*Tidewater Ink & Manuals* in Stella Beach & *Vespera Grand Athenaeum* in Vespera Beach), and a low-frequency encounter randomizer (`8%` per `2.5s` in danger zones + `45s` post-battle calm cooldown).
- **Next (M4+):** Playable off-world mining biomes with ruin defense turrets, modular outpost building, and interplanetary ship-to-ship battles.
