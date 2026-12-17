import * as THREE from 'three';
import type { MaterialSet } from './MaterialLibrary';
import { createBloomSprite } from './AtmosphereFX';
import { buildRustRunnerBike, buildStriderHoverBike } from './VehicleBuilder';
import { ARTIFACTS, type InteriorId } from '../game/GameData';

// ============================================================================
// MILESTONE 2 — WALKABLE 3D CUTAWAY BUILDING INTERIORS & NOMAD SHUTTLE HOME
// Builds self-contained isometric diorama interiors (open on camera-facing
// +X/+Z sides) sharing the exact TILE=2.0 scale and articulated courier rig.
// ============================================================================

const TILE = 2.0;

export type InteriorAction =
  | 'exit'
  | 'rest'
  | 'pod_terminal'
  | 'garage_bay'
  | 'noodle_order'
  | 'exchange'
  | 'shuttle_cockpit'
  | 'shuttle_refinery'
  | 'shuttle_artifacts'
  | 'shuttle_bunk'
  | 'black_market_fence'
  | 'weapon_workshop'
  | 'dojo_train'
  | 'dojo_spar'
  | 'bookstore_stella'
  | 'bookstore_vespera';

export interface InteriorHotspot {
  id: string;
  x: number; // interior tile coords (centered around 0,0)
  y: number;
  label: string;
  action: InteriorAction;
  accent: 'cyan' | 'amber';
}

export interface RectBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface InteriorBlueprint {
  id: InteriorId;
  title: string;
  subtitle: string;
  theme: 'slums' | 'bluffs' | 'shuttle';
  bgColor: string;
  spawn: { x: number; y: number };
  walkBounds: RectBox;
  obstacles: RectBox[];
  hotspots: InteriorHotspot[];
  defaultZoom: number;
}

export interface InteriorSyncState {
  collectedArtifacts: Set<string>;
  equippedArtifacts: Set<string>;
  shuttleUpgrades: Set<string>;
  shuttleLightMode: 'warm' | 'cyan';
  bestStreetVehicleId: string | null;
  dt: number;
  t: number;
}

export class InteriorSceneManager {
  readonly root = new THREE.Group();
  activeBlueprint: InteriorBlueprint | null = null;

  private mats: MaterialSet;
  private disposables: { dispose(): void }[] = [];
  private spinners: THREE.Object3D[] = [];
  private steamPuffs: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  private thrusterPlumes: THREE.Mesh[] = [];
  private hotspotRings: THREE.Mesh[] = [];

  // Dynamic Milestone 2.3 handles inside Nomad Shuttle
  private artifactDisplays = new Map<string, { group: THREE.Group; eqRing: THREE.Mesh }>();
  private upgradeGroups = new Map<string, THREE.Object3D>();
  private cabinLights: THREE.PointLight[] = [];
  private cabinLedStrips: THREE.Mesh[] = [];
  private garageBikeBay: Record<string, THREE.Object3D> = {};

  constructor(mats: MaterialSet) {
    this.mats = mats;
    this.root.visible = false;
  }

  interiorToWorld(ix: number, iy: number): THREE.Vector3 {
    return new THREE.Vector3(ix * TILE, 0, iy * TILE);
  }

  isWalkable(nx: number, ny: number): boolean {
    const bp = this.activeBlueprint;
    if (!bp) return false;
    const r = 0.22;
    if (
      nx - r < bp.walkBounds.minX ||
      nx + r > bp.walkBounds.maxX ||
      ny - r < bp.walkBounds.minY ||
      ny + r > bp.walkBounds.maxY
    ) {
      return false;
    }
    for (const o of bp.obstacles) {
      if (nx + r > o.minX && nx - r < o.maxX && ny + r > o.minY && ny - r < o.maxY) {
        return false;
      }
    }
    return true;
  }

  findNearestHotspot(px: number, py: number): InteriorHotspot | null {
    const bp = this.activeBlueprint;
    if (!bp) return null;
    let best: InteriorHotspot | null = null;
    let bestD = 1.25;
    for (const hs of bp.hotspots) {
      const d = Math.hypot(px - hs.x, py - hs.y);
      if (d < bestD) {
        bestD = d;
        best = hs;
      }
    }
    return best;
  }

  unload(): void {
    while (this.root.children.length) this.root.remove(this.root.children[0]);
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.spinners = [];
    this.steamPuffs = [];
    this.thrusterPlumes = [];
    this.hotspotRings = [];
    this.artifactDisplays.clear();
    this.upgradeGroups.clear();
    this.cabinLights = [];
    this.cabinLedStrips = [];
    this.garageBikeBay = {};
    this.activeBlueprint = null;
    this.root.visible = false;
  }

  load(id: InteriorId): InteriorBlueprint {
    this.unload();

    let bp: InteriorBlueprint;
    if (id === 'sleep_pod') bp = this.buildSleepPod();
    else if (id === 'tidewater_garage') bp = this.buildTidewaterGarage();
    else if (id === 'noodle_diner') bp = this.buildNoodleDiner();
    else if (id === 'bluffs_exchange') bp = this.buildExchangeLounge(id, 'The Bluffs Exchange', 'Stella Beach · High-Value Brokerage');
    else if (id === 'spaceport_concourse') bp = this.buildExchangeLounge(id, 'Vespera Spaceport Concourse', 'Vespera Beach · Orbital Terminal');
    else if (id === 'black_market') bp = this.buildBlackMarketVault();
    else if (id === 'weapon_workshop') bp = this.buildWeaponWorkshop();
    else if (id === 'combat_dojo') bp = this.buildCombatDojo();
    else if (id === 'stella_bookstore') bp = this.buildBookstore(id, 'Tidewater Ink & Manuals', 'Stella Beach · Combat Scrolls & Blueprints', false);
    else if (id === 'vespera_bookstore') bp = this.buildBookstore(id, 'Vespera Grand Athenaeum', 'Vespera Beach · Martial & Particle Archives', true);
    else bp = this.buildNomadShuttle();

    // Add glowing floor interaction discs for every hotspot
    for (const hs of bp.hotspots) {
      const wp = this.interiorToWorld(hs.x, hs.y);
      const rGeo = new THREE.RingGeometry(0.38, 0.52, 22);
      const rMat = new THREE.MeshBasicMaterial({
        color: hs.accent === 'amber' ? '#f5ca64' : '#5ceef7',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72
      });
      const ring = new THREE.Mesh(rGeo, rMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(wp.x, 0.03, wp.z);
      this.root.add(ring);
      this.hotspotRings.push(ring);
      this.disposables.push(rGeo, rMat);
    }

    this.activeBlueprint = bp;
    this.root.visible = true;
    return bp;
  }

  private addBox(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    shadow = true
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    this.disposables.push(geo);
    return mesh;
  }

  private addLight(color: string, intensity: number, dist: number, x: number, y: number, z: number): THREE.PointLight {
    const l = new THREE.PointLight(color, intensity, dist, 1.5);
    l.position.set(x, y, z);
    this.root.add(l);
    return l;
  }

  private addBloom(tex: THREE.Texture, x: number, y: number, z: number, sx: number, sy: number, opacity: number): void {
    const sp = createBloomSprite(tex, sx, sy, opacity);
    sp.position.set(x, y, z);
    this.root.add(sp);
    this.disposables.push(sp.material);
  }

  private buildCutawayRoomShell(
    tilesW: number,
    tilesD: number,
    wallH: number,
    floorMat: THREE.Material,
    wallMat: THREE.Material,
    trimMat: THREE.Material
  ): void {
    const W = tilesW * TILE;
    const D = tilesD * TILE;
    // Heavy diorama sub-deck base + floor slab
    this.addBox(this.root, W + 0.6, 0.65, D + 0.6, this.mats.dark_steel, 0, -0.45, 0, false);
    this.addBox(this.root, W, 0.24, D, floorMat, 0, -0.12, 0, false);

    // Back walls on -Z (North) and -X (West) — open on +Z and +X for crisp isometric cutaway!
    this.addBox(this.root, W + 0.28, wallH, 0.28, wallMat, 0, wallH * 0.5, -D * 0.5 - 0.14);
    this.addBox(this.root, 0.28, wallH, D + 0.28, wallMat, -W * 0.5 - 0.14, wallH * 0.5, 0);

    // Cutaway knee-walls along +Z and +X edges with glowing top cross-section trim
    this.addBox(this.root, W + 0.2, 0.34, 0.18, this.mats.dark_steel, 0, 0.17, D * 0.5 + 0.09);
    this.addBox(this.root, 0.18, 0.34, D + 0.2, this.mats.dark_steel, W * 0.5 + 0.09, 0.17, 0);
    this.addBox(this.root, W + 0.32, 0.08, 0.30, trimMat, 0, wallH + 0.04, -D * 0.5 - 0.14, false);
    this.addBox(this.root, 0.30, 0.08, D + 0.32, trimMat, -W * 0.5 - 0.14, wallH + 0.04, 0, false);
  }

  // --------------------------------------------------------------------------
  // 2.1A — STARTER SLEEP POD #04 (Converted Shipping Container Micro-Home)
  // --------------------------------------------------------------------------
  private buildSleepPod(): InteriorBlueprint {
    this.buildCutawayRoomShell(4.2, 3.6, 2.75, this.mats.grate, this.mats.container_rust, this.mats.dark_steel);

    const blanketMat = new THREE.MeshStandardMaterial({ color: '#457685', roughness: 0.88 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: '#e6dfd1', roughness: 0.9 });
    this.disposables.push(blanketMat, pillowMat);

    // Cozy recessed container bunk bed against North-West corner
    this.addBox(this.root, 2.2, 0.42, 1.35, this.mats.dark_steel, -2.5, 0.21, -2.4);
    this.addBox(this.root, 2.08, 0.22, 1.24, blanketMat, -2.5, 0.52, -2.4);
    this.addBox(this.root, 0.48, 0.16, 0.86, pillowMat, -3.25, 0.68, -2.4);
    // Warm amber reading sconce above bunk
    this.addBox(this.root, 0.45, 0.14, 0.12, this.mats.amber, -2.5, 1.48, -3.48, false);
    this.addLight('#ffbe6a', 3.4, 8.5, -2.4, 1.6, -2.6);
    this.addBloom(this.mats.glowAmberTex, -2.5, 1.48, -3.35, 2.2, 1.4, 0.55);

    // Cyberpunk Wall Desk & glowing dual-CRT courier terminal (North-East wall)
    this.addBox(this.root, 1.8, 0.72, 0.85, this.mats.container_slate, 1.8, 0.36, -2.95);
    this.addBox(this.root, 0.76, 0.52, 0.12, this.mats.dark_steel, 1.5, 1.04, -3.18);
    this.addBox(this.root, 0.64, 0.38, 0.05, this.mats.cyan, 1.5, 1.06, -3.11, false);
    this.addBox(this.root, 0.42, 0.34, 0.1, this.mats.amber, 2.25, 0.96, -3.12, false);
    this.addLight('#64eeff', 2.4, 7.5, 1.6, 1.35, -2.6);
    this.addBloom(this.mats.glowCyanTex, 1.5, 1.06, -2.95, 2.2, 1.6, 0.48);

    // Tall locker, mini-fridge & stacked courier crates against West wall
    this.addBox(this.root, 0.88, 1.95, 1.1, this.mats.container_teal, -3.55, 0.98, 0.4);
    this.addBox(this.root, 0.62, 0.62, 0.62, this.mats.ochre, -3.4, 0.31, 1.85);
    this.addBox(this.root, 0.52, 0.48, 0.52, this.mats.container_teal, -3.4, 0.86, 1.85);

    // Overhead neon sign strip & exit doorway mat
    this.addBox(this.root, 1.7, 0.32, 0.08, this.mats.getSignMat('POD #04 · STELLA', false), -0.3, 2.25, -3.52, false);
    this.addBox(this.root, 1.35, 0.06, 0.7, this.mats.cyan, 0.2, 0.03, 3.1, false);

    return {
      id: 'sleep_pod',
      title: 'Starter Sleep Pod #04',
      subtitle: 'Stella Beach · Converted Container Micro-Home',
      theme: 'slums',
      bgColor: '#0e141b',
      spawn: { x: 0.1, y: 1.05 },
      walkBounds: { minX: -1.7, maxX: 1.75, minY: -1.35, maxY: 1.55 },
      obstacles: [
        { minX: -2.0, maxX: -0.65, minY: -1.7, maxY: -0.8 }, // bunk
        { minX: 0.4, maxX: 1.5, minY: -1.7, maxY: -1.2 }, // desk
        { minX: -2.0, maxX: -1.45, minY: -0.15, maxY: 1.15 } // locker & crates
      ],
      hotspots: [
        { id: 'pod_bunk', x: -1.0, y: -0.35, label: '[E] Sleep & Advance Day (Refresh Market Prices)', action: 'rest', accent: 'amber' },
        { id: 'pod_term', x: 0.9, y: -0.75, label: '[E] Personal Courier Terminal (Jobs & Ore Market)', action: 'pod_terminal', accent: 'cyan' },
        { id: 'pod_exit', x: 0.1, y: 1.38, label: '[E] Exit to Sleep Pods Alley', action: 'exit', accent: 'cyan' }
      ],
      defaultZoom: 1.26
    };
  }

  // --------------------------------------------------------------------------
  // 2.1B — TIDEWATER EXPRESS GARAGE (Repair Lift, Parked Bike Bay & Workbench)
  // --------------------------------------------------------------------------
  private buildTidewaterGarage(): InteriorBlueprint {
    this.buildCutawayRoomShell(5.4, 4.4, 3.0, this.mats.concrete, this.mats.container_teal, this.mats.rust_steel);

    // Hydraulic center vehicle lift pad with glowing amber hazard border
    this.addBox(this.root, 3.0, 0.16, 2.2, this.mats.dark_steel, -0.3, 0.08, -0.3);
    this.addBox(this.root, 3.12, 0.05, 0.12, this.mats.amber, -0.3, 0.17, 0.82, false);
    this.addBox(this.root, 3.12, 0.05, 0.12, this.mats.amber, -0.3, 0.17, -1.42, false);

    // Live 3D showcase bike/hover-bike mounted on the hydraulic lift!
    const bikeRig = buildRustRunnerBike(this.mats);
    bikeRig.group.position.set(-0.3, 0.16, -0.3);
    bikeRig.group.rotation.y = Math.PI * 0.35;
    const hBikeRig = buildStriderHoverBike(this.mats);
    hBikeRig.group.position.set(-0.3, 0.26, -0.3);
    hBikeRig.group.rotation.y = Math.PI * 0.35;
    hBikeRig.group.visible = false;
    this.root.add(bikeRig.group, hBikeRig.group);
    this.garageBikeBay = { bike: bikeRig.group, hover_bike: hBikeRig.group };

    // Heavy toolbench & glowing diagnostic console along North wall
    this.addBox(this.root, 3.6, 0.85, 0.95, this.mats.container_rust, 1.8, 0.42, -3.75);
    this.addBox(this.root, 3.65, 0.08, 1.0, this.mats.dark_steel, 1.8, 0.88, -3.75);
    this.addBox(this.root, 1.15, 0.65, 0.12, this.mats.dark_steel, 1.8, 1.48, -4.18);
    this.addBox(this.root, 0.96, 0.48, 0.05, this.mats.cyan, 1.8, 1.48, -4.11, false);
    this.addBox(this.root, 2.1, 0.36, 0.1, this.mats.getSignMat('TIDEWATER GARAGE', false), -1.8, 2.38, -4.3, false);

    // Oil drums, stacked tires & parts shelving along West wall
    const barrelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.95, 10);
    this.disposables.push(barrelGeo);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(barrelGeo, i % 2 === 0 ? this.mats.container_rust : this.mats.container_teal);
      m.position.set(-4.6, 0.48, -2.5 + i * 0.95);
      m.castShadow = true;
      this.root.add(m);
    }
    // Industrial rolling tool chest with drawer rails + yellow spare parts crate
    this.addBox(this.root, 0.88, 1.48, 1.75, this.mats.container_rust, -4.55, 0.74, 1.35);
    this.addBox(this.root, 0.92, 0.08, 1.8, this.mats.bluffs_white, -4.55, 1.5, 1.35);
    for (let d = 0; d < 4; d++) {
      this.addBox(this.root, 0.06, 0.08, 1.35, this.mats.bluffs_white, -4.09, 0.34 + d * 0.3, 1.35, false);
    }
    this.addBox(this.root, 0.58, 0.38, 0.82, this.mats.ochre, -4.55, 1.72, 1.15);

    // Warm overhead workshop floodlights + cyan diagnostic glow
    this.addLight('#ffd08a', 3.6, 12, -0.5, 2.9, -0.5);
    this.addLight('#64eeff', 2.6, 8, 1.8, 1.8, -3.2);
    this.addBloom(this.mats.glowAmberTex, -0.5, 2.7, -0.5, 2.8, 2.2, 0.42);
    this.addBloom(this.mats.glowCyanTex, 1.8, 1.48, -3.9, 2.4, 1.6, 0.48);

    // Wide rolling garage door exit threshold
    this.addBox(this.root, 2.2, 0.06, 0.65, this.mats.amber, 0.4, 0.03, 3.9, false);

    return {
      id: 'tidewater_garage',
      title: 'Tidewater Express Garage',
      subtitle: 'Stella Beach · Vehicle Upgrades & Tuning Bay',
      theme: 'slums',
      bgColor: '#0e141a',
      spawn: { x: 0.45, y: 1.05 },
      walkBounds: { minX: -2.2, maxX: 2.35, minY: -1.75, maxY: 1.95 },
      obstacles: [
        { minX: -1.0, maxX: 0.7, minY: -0.78, maxY: 0.48 }, // lift pad + bike
        { minX: -0.1, maxX: 1.95, minY: -2.2, maxY: -1.45 }, // workbench
        { minX: -2.6, maxX: -1.9, minY: -1.8, maxY: 1.35 } // barrels & shelves
      ],
      hotspots: [
        { id: 'gar_bench', x: 0.9, y: -1.1, label: '[E] Vehicle Upgrade & Tuning Bay', action: 'garage_bay', accent: 'cyan' },
        { id: 'gar_lift', x: -0.15, y: 0.92, label: '[E] Inspect & Upgrade Active Ride', action: 'garage_bay', accent: 'amber' },
        { id: 'gar_exit', x: 0.2, y: 1.85, label: '[E] Exit to Tidewater Docks', action: 'exit', accent: 'amber' }
      ],
      defaultZoom: 1.15
    };
  }

  // --------------------------------------------------------------------------
  // 2.1C — STACKS NOODLE DINER (Counter, Steaming Broth Pots, Lanterns & Rumors)
  // --------------------------------------------------------------------------
  private buildNoodleDiner(): InteriorBlueprint {
    this.buildCutawayRoomShell(4.4, 3.8, 2.8, this.mats.concrete, this.mats.container_slate, this.mats.amber);

    const counterMat = new THREE.MeshStandardMaterial({ color: '#6b3e28', roughness: 0.65 });
    const stoolMat = new THREE.MeshStandardMaterial({ color: '#c44638', roughness: 0.6 });
    const steamMat = new THREE.MeshBasicMaterial({ color: '#eef7ff', transparent: true, opacity: 0.42 });
    this.disposables.push(counterMat, stoolMat, steamMat);

    // L-shaped ramen bar counter + glowing cyan under-strip
    this.addBox(this.root, 4.6, 0.92, 0.92, counterMat, 0.2, 0.46, -1.65);
    this.addBox(this.root, 4.66, 0.08, 1.0, this.mats.dark_steel, 0.2, 0.94, -1.65);
    this.addBox(this.root, 4.5, 0.06, 0.08, this.mats.amber, 0.2, 0.14, -1.16, false);

    // Steaming broth pots behind counter + animated steam cubes!
    const potGeo = new THREE.CylinderGeometry(0.30, 0.28, 0.38, 12);
    const puffGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.disposables.push(potGeo, puffGeo);
    for (let i = 0; i < 2; i++) {
      const pot = new THREE.Mesh(potGeo, this.mats.pipe);
      pot.position.set(-0.6 + i * 1.1, 1.12, -1.78);
      this.root.add(pot);
      for (let k = 0; k < 3; k++) {
        const puff = new THREE.Mesh(puffGeo, steamMat);
        puff.position.set(-0.6 + i * 1.1 + (k - 1) * 0.12, 1.45 + k * 0.24, -1.78);
        this.root.add(puff);
        this.steamPuffs.push({ mesh: puff, baseY: 1.38, phase: i * 1.8 + k * 2.1 });
      }
    }

    // 4 Barstools along the front of the noodle counter
    const legGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.56, 8);
    const seatGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.1, 12);
    this.disposables.push(legGeo, seatGeo);
    for (let i = 0; i < 4; i++) {
      const sx = -1.45 + i * 1.05;
      const leg = new THREE.Mesh(legGeo, this.mats.dark_steel);
      leg.position.set(sx, 0.28, -0.78);
      const seat = new THREE.Mesh(seatGeo, stoolMat);
      seat.position.set(sx, 0.58, -0.78);
      this.root.add(leg, seat);
    }

    // Glowing NOODLES & RUMOR BOARD on North wall + hanging warm paper lanterns
    this.addBox(this.root, 2.5, 0.44, 0.1, this.mats.getSignMat('STACKS NOODLES', false), 0.2, 2.22, -3.72, false);
    this.addBox(this.root, 1.1, 0.85, 0.12, this.mats.dark_steel, -2.9, 1.55, -3.7);
    this.addBox(this.root, 0.95, 0.68, 0.05, this.mats.cyan, -2.9, 1.55, -3.62, false);

    // 3 Warm hanging amber lanterns!
    for (let i = 0; i < 3; i++) {
      const lx = -1.5 + i * 1.65;
      this.addBox(this.root, 0.34, 0.42, 0.34, this.mats.amber, lx, 2.38, -1.65, false);
      this.addBloom(this.mats.glowAmberTex, lx, 2.38, -1.65, 2.1, 2.1, 0.62);
    }
    this.addLight('#ffba60', 3.8, 11, 0.1, 2.4, -1.2);
    this.addLight('#64eeff', 2.0, 8, -2.8, 1.7, -2.8);

    // Vending machine against West wall
    this.addBox(this.root, 0.85, 1.92, 1.05, this.mats.container_teal, -3.85, 0.96, 0.6);
    this.addBox(this.root, 0.08, 0.95, 0.72, this.mats.cyan, -3.4, 1.18, 0.6, false);

    this.addBox(this.root, 1.5, 0.06, 0.65, this.mats.cyan, 0.2, 0.03, 3.35, false);

    return {
      id: 'noodle_diner',
      title: 'Stacks Noodle Diner',
      subtitle: 'Stella Beach · Hot Bowls & Street Rumors',
      theme: 'slums',
      bgColor: '#12151c',
      spawn: { x: 0.1, y: 1.2 },
      walkBounds: { minX: -1.75, maxX: 1.85, minY: -0.35, maxY: 1.65 },
      obstacles: [
        { minX: -1.35, maxX: 1.45, minY: -1.45, maxY: -0.25 }, // counter + stools
        { minX: -2.2, maxX: -1.65, minY: -0.05, maxY: 0.7 } // vending machine
      ],
      hotspots: [
        { id: 'diner_order', x: 0.1, y: 0.08, label: '[E] Order Hot Noodles (15 CR · Speed Boost + Artifact Rumor)', action: 'noodle_order', accent: 'amber' },
        { id: 'diner_board', x: -1.15, y: 0.1, label: '[E] Check Street Rumor Board & Contracts', action: 'pod_terminal', accent: 'cyan' },
        { id: 'diner_exit', x: 0.1, y: 1.55, label: '[E] Exit to Lower Stacks', action: 'exit', accent: 'cyan' }
      ],
      defaultZoom: 1.24
    };
  }

  // --------------------------------------------------------------------------
  // 2.1D — THE BLUFFS EXCHANGE / VESPERA SPACEPORT CONCOURSE (Sleek Affluent)
  // --------------------------------------------------------------------------
  private buildExchangeLounge(id: InteriorId, title: string, subtitle: string): InteriorBlueprint {
    this.buildCutawayRoomShell(5.4, 4.4, 3.1, this.mats.plaza_bluffs, this.mats.bluffs_white, this.mats.cyan);

    const velvetMat = new THREE.MeshStandardMaterial({ color: '#27485c', roughness: 0.72 });
    this.disposables.push(velvetMat);

    // Panoramic architectural curtain-wall window on North wall
    this.addBox(this.root, 6.2, 1.9, 0.16, this.mats.bluffs_glass, -0.4, 1.55, -4.25, false);
    this.addBox(this.root, 3.2, 0.42, 0.12, this.mats.getSignMat(id === 'spaceport_concourse' ? 'VESPERA ORBITAL BAY' : 'BLUFFS EXCHANGE', true), 0.2, 2.75, -4.2, false);

    // Curved-style gleaming alabaster broker desk + spinning holo-market prism!
    this.addBox(this.root, 3.6, 0.96, 1.0, this.mats.bluffs_white, 0.2, 0.48, -2.1);
    this.addBox(this.root, 3.45, 0.07, 0.08, this.mats.cyan, 0.2, 0.92, -1.58, false);
    const holoGeo = new THREE.OctahedronGeometry(0.36, 0);
    const holo = new THREE.Mesh(holoGeo, this.mats.cyan);
    holo.position.set(0.2, 1.48, -2.1);
    this.root.add(holo);
    this.spinners.push(holo);
    this.disposables.push(holoGeo);
    this.addBloom(this.mats.glowCyanTex, 0.2, 1.48, -2.1, 2.5, 2.5, 0.55);

    // Indoor hydroponic planter with lush palm/tree in North-West corner
    this.addBox(this.root, 1.4, 0.55, 1.4, this.mats.bluffs_white, -4.1, 0.28, -2.8);
    const trGeo = new THREE.CylinderGeometry(0.09, 0.13, 1.1, 8);
    const crGeo = new THREE.DodecahedronGeometry(0.68, 1);
    const trunk = new THREE.Mesh(trGeo, this.mats.bark);
    trunk.position.set(-4.1, 0.95, -2.8);
    const crown = new THREE.Mesh(crGeo, this.mats.leaf);
    crown.position.set(-4.1, 1.75, -2.8);
    crown.castShadow = true;
    this.root.add(trunk, crown);
    this.disposables.push(trGeo, crGeo);

    // Sleek VIP lounge sofa & glass coffee table on West side
    this.addBox(this.root, 0.9, 0.48, 2.4, velvetMat, -4.3, 0.24, 1.0);
    this.addBox(this.root, 0.22, 0.85, 2.4, velvetMat, -4.68, 0.56, 1.0);
    this.addBox(this.root, 0.85, 0.36, 1.4, this.mats.glass_rail, -2.95, 0.18, 1.0);

    // Bright serene architectural lighting
    this.addLight('#e8f6ff', 3.6, 14, 0.2, 3.0, 0.2);
    this.addLight('#7af4ff', 2.4, 9, 0.2, 1.8, -2.0);
    this.addBox(this.root, 2.0, 0.06, 0.65, this.mats.cyan, 0.2, 0.03, 3.9, false);

    return {
      id,
      title,
      subtitle,
      theme: 'bluffs',
      bgColor: '#16212c',
      spawn: { x: 0.1, y: 1.55 },
      walkBounds: { minX: -2.25, maxX: 2.35, minY: -1.75, maxY: 1.95 },
      obstacles: [
        { minX: -0.95, maxX: 1.15, minY: -1.45, maxY: -0.75 }, // broker desk
        { minX: -2.55, maxX: -1.65, minY: -1.9, maxY: -0.95 }, // planter
        { minX: -2.6, maxX: -1.2, minY: -0.2, maxY: 1.25 } // lounge sofa + table
      ],
      hotspots: [
        {
          id: 'exch_desk',
          x: 0.1,
          y: -0.35,
          label: id === 'spaceport_concourse'
            ? '[E] Orbital Hangar, Starship Bay & +25% Ore Exchange'
            : '[E] Bluffs High-Value Ore Exchange (+20% Premium) & Contracts',
          action: 'exchange',
          accent: 'cyan'
        },
        { id: 'exch_exit', x: 0.1, y: 1.85, label: '[E] Exit Through Glass Doors', action: 'exit', accent: 'cyan' }
      ],
      defaultZoom: 1.15
    };
  }

  // --------------------------------------------------------------------------
  // 2.2 & 2.3 — WALKABLE 3D NOMAD PLANETARY SHUTTLE CUTAWAY (IMG_3245.jpeg!)
  // --------------------------------------------------------------------------
  private buildNomadShuttle(): InteriorBlueprint {
    const hullMat = this.mats.hull_white;
    const deckMat = this.mats.grate;
    const trimMat = this.mats.dark_steel;
    const seatTanMat = new THREE.MeshStandardMaterial({ color: '#9c8364', roughness: 0.82 });
    const waterJugMat = new THREE.MeshStandardMaterial({ color: '#58b8e6', emissive: '#1e5f80', emissiveIntensity: 0.45, roughness: 0.18, transparent: true, opacity: 0.82 });
    const cabinetMat = new THREE.MeshStandardMaterial({ color: '#cfd6dc', roughness: 0.58, metalness: 0.18 });
    const blanketMat = new THREE.MeshStandardMaterial({ color: '#8f8470', roughness: 0.92 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: '#ece6d8', roughness: 0.9 });
    const posterMat = new THREE.MeshStandardMaterial({ color: '#d89b48', emissive: '#6e4214', emissiveIntensity: 0.35, roughness: 0.65 });
    const glassSlopeMat = new THREE.MeshStandardMaterial({ color: '#5ca9c4', roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.34 });
    this.disposables.push(seatTanMat, waterJugMat, cabinetMat, blanketMat, pillowMat, posterMat, glassSlopeMat);

    // Shuttle fuselage dimensions: 7.4 tiles long (-7.4..+7.4 in X) x 3.6 tiles wide (-3.6..+3.6 in Z)
    const L = 14.4;
    const W = 6.8;
    const wallH = 3.15;

    // 1. Heavy Spacecraft Belly, Walkable Deck & 4 Articulated Hydraulic Landing Legs!
    this.addBox(this.root, L, 0.55, W, trimMat, 0, -0.45, 0, false);
    this.addBox(this.root, L - 0.5, 0.18, W - 0.5, deckMat, 0, -0.09, 0, false);

    // 4 Heavy articulated hydraulic landing legs underneath hull (matching IMG_3245!)
    for (const [lx, lz, side] of [[-3.2, -3.4, -1], [-3.2, 3.4, 1], [3.6, -3.4, -1], [3.6, 3.4, 1]] as const) {
      this.addBox(this.root, 1.05, 1.05, 0.95, hullMat, lx, -0.95, lz, false);
      const legGeo = new THREE.CylinderGeometry(0.22, 0.26, 1.65, 8);
      const piston = new THREE.Mesh(legGeo, trimMat);
      piston.position.set(lx, -1.78, lz + side * 0.25);
      piston.rotation.x = side * 0.24;
      this.root.add(piston);
      this.disposables.push(legGeo);
      this.addBox(this.root, 1.45, 0.24, 1.45, this.mats.pipe, lx, -2.55, lz + side * 0.45, false);
    }

    // 2. Cutaway Armored Outer Hull (Back -Z wall, Rear +X bulkhead with airlock, Partial roof crown, Low front +Z sill + boarding step!)
    this.addBox(this.root, L - 2.2, wallH, 0.34, hullMat, 0.8, wallH * 0.5, -W * 0.5 - 0.12);
    this.addBox(this.root, 0.36, wallH, W + 0.2, hullMat, L * 0.5 + 0.12, wallH * 0.5, 0);
    // Roof crown overhang along back wall + radiator vents + comms antennas
    this.addBox(this.root, L - 2.6, 0.28, 2.2, hullMat, 1.0, wallH + 0.14, -W * 0.5 + 0.85);
    this.addBox(this.root, 1.6, 0.14, 1.2, trimMat, 4.4, wallH + 0.32, -2.2);
    const antGeo = new THREE.CylinderGeometry(0.04, 0.06, 1.6, 6);
    const ant = new THREE.Mesh(antGeo, this.mats.pipe);
    ant.position.set(3.2, wallH + 1.0, -2.7);
    this.root.add(ant);
    this.disposables.push(antGeo);

    // Cutaway Front Sill (+Z wall) with central side-airlock hatch opening + fold-down boarding step!
    this.addBox(this.root, 5.2, 0.52, 0.28, hullMat, -4.4, 0.26, W * 0.5 + 0.1);
    this.addBox(this.root, 4.6, 0.52, 0.28, hullMat, 4.8, 0.26, W * 0.5 + 0.1);
    this.addBox(this.root, 2.8, 0.12, 0.72, this.mats.grate, 0.25, -0.22, W * 0.5 + 0.52); // fold-down step!
    this.addBox(this.root, 2.5, 0.06, 0.45, this.mats.cyan, 0.25, 0.03, W * 0.5 - 0.28, false); // glowing airlock threshold

    // 3. Quad Rear Ion Thrusters (+X exterior) with animated blue-cyan plumes!
    const nozGeo = new THREE.CylinderGeometry(0.55, 0.72, 0.95, 14);
    nozGeo.rotateZ(Math.PI * 0.5);
    const plumeGeo = new THREE.ConeGeometry(0.52, 1.8, 12);
    plumeGeo.rotateZ(-Math.PI * 0.5);
    this.disposables.push(nozGeo, plumeGeo);
    for (const [py, pz] of [[2.15, -1.75], [2.15, 1.75], [0.85, -1.75], [0.85, 1.75]] as const) {
      const noz = new THREE.Mesh(nozGeo, trimMat);
      noz.position.set(L * 0.5 + 0.65, py, pz);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.06, 8, 16), this.mats.cyan);
      ring.rotation.y = Math.PI * 0.5;
      ring.position.set(L * 0.5 + 1.02, py, pz);
      const pl = new THREE.Mesh(plumeGeo, this.mats.cyan);
      pl.position.set(L * 0.5 + 1.85, py, pz);
      this.root.add(noz, ring, pl);
      this.thrusterPlumes.push(pl);
      this.disposables.push(ring.geometry);
    }

    // 4. SLOPED TWIN-SEAT COCKPIT (-X Nose, matching IMG_3245!)
    this.addBox(this.root, 2.0, 1.12, W - 0.3, hullMat, -6.5, 0.56, 0);
    // Sloped transparent canopy struts & angled windshield
    const wind = this.addBox(this.root, 0.14, 2.4, W - 0.6, glassSlopeMat, -6.2, 1.92, 0, false);
    wind.rotation.z = -0.58;
    // Twin forward glowing headlights on nose exterior
    for (const hz of [-2.2, 2.2]) {
      this.addBox(this.root, 0.14, 0.45, 0.48, this.mats.cyan, -7.52, 0.58, hz, false);
    }
    // Glowing wrap-around holographic instrument dash + 3 cockpit screens
    this.addBox(this.root, 1.05, 0.88, 5.2, trimMat, -5.65, 0.58, 0);
    this.addBox(this.root, 0.18, 0.34, 1.2, this.mats.cyan, -5.12, 1.12, -1.4, false);
    this.addBox(this.root, 0.18, 0.34, 1.2, this.mats.cyan, -5.12, 1.12, 1.4, false);
    this.addBox(this.root, 0.18, 0.28, 1.0, this.mats.amber, -5.12, 1.08, 0, false);
    this.addBloom(this.mats.glowCyanTex, -5.0, 1.18, -1.2, 2.4, 1.6, 0.55);
    this.addBloom(this.mats.glowCyanTex, -5.0, 1.18, 1.2, 2.4, 1.6, 0.55);

    // Twin tan contoured pilot seats + joysticks
    for (const sz of [-1.25, 1.25]) {
      this.addBox(this.root, 0.88, 0.26, 0.92, seatTanMat, -4.2, 0.46, sz);
      this.addBox(this.root, 0.22, 1.15, 0.88, seatTanMat, -3.76, 0.98, sz);
      this.addBox(this.root, 0.32, 0.45, 0.32, trimMat, -4.2, 0.22, sz);
      this.addBox(this.root, 0.1, 0.36, 0.1, trimMat, -4.82, 0.72, sz);
    }
    // Cockpit / Cabin dividing bulkhead with walk-through doorway gap in middle!
    this.addBox(this.root, 0.24, wallH - 0.1, 1.9, hullMat, -2.95, wallH * 0.5, -2.35);
    this.addBox(this.root, 0.24, 0.85, 1.5, hullMat, -2.95, 0.42, 2.45);

    // 5. COMPACT GALLEY & ORE REFINERY BAY (Back wall -Z, mid-left!)
    // Iconic BLUE WATER COOLER JUG on white dispenser!
    this.addBox(this.root, 0.72, 1.02, 0.72, cabinetMat, -2.25, 0.51, -2.85);
    const jugGeo = new THREE.CylinderGeometry(0.28, 0.30, 0.68, 12);
    const jug = new THREE.Mesh(jugGeo, waterJugMat);
    jug.position.set(-2.25, 1.38, -2.85);
    this.root.add(jug);
    this.disposables.push(jugGeo);

    // Galley sink cabinet + countertop + glowing warm micro-oven / ore refinery!
    this.addBox(this.root, 1.95, 0.95, 0.92, cabinetMat, -0.75, 0.48, -2.85);
    this.addBox(this.root, 0.78, 0.06, 0.58, trimMat, -1.1, 0.98, -2.85); // sink basin
    this.addBox(this.root, 1.18, 0.56, 0.62, trimMat, -0.75, 1.95, -2.95); // overhead microwave/smelter
    this.addBox(this.root, 0.76, 0.34, 0.06, this.mats.amber, -0.82, 1.95, -2.62, false);
    this.addBloom(this.mats.glowAmberTex, -0.82, 1.95, -2.45, 1.8, 1.2, 0.52);

    // Tall Twin Crew Lockers right next to galley!
    this.addBox(this.root, 1.35, 2.38, 0.96, this.mats.container_slate, 1.05, 1.19, -2.85);
    this.addBox(this.root, 0.05, 2.1, 0.05, trimMat, 1.05, 1.19, -2.35, false);

    // 6. WARM-LIT UPPER & LOWER BUNK ALCOVE (Back-right corner, matching IMG_3245!)
    this.addBox(this.root, 0.24, wallH - 0.1, 2.3, hullMat, 2.15, wallH * 0.5, -2.2); // bunk divider wall
    // Lower bunk + drawers + mattress + pillow
    this.addBox(this.root, 3.65, 0.48, 1.85, cabinetMat, 4.15, 0.24, -2.4);
    this.addBox(this.root, 3.5, 0.22, 1.72, blanketMat, 4.15, 0.58, -2.4);
    this.addBox(this.root, 0.62, 0.18, 1.1, pillowMat, 5.42, 0.76, -2.4);
    // Upper bunk + mattress + pillow + vertical metal ladder!
    this.addBox(this.root, 3.65, 0.22, 1.85, trimMat, 4.15, 1.62, -2.4);
    this.addBox(this.root, 3.5, 0.22, 1.72, blanketMat, 4.15, 1.84, -2.4);
    this.addBox(this.root, 0.62, 0.18, 1.1, pillowMat, 5.42, 2.02, -2.4);
    for (const lx of [4.85, 5.35]) this.addBox(this.root, 0.07, 1.85, 0.07, this.mats.pipe, lx, 1.05, -1.45);
    for (let r = 0; r < 5; r++) this.addBox(this.root, 0.54, 0.06, 0.06, this.mats.pipe, 5.1, 0.35 + r * 0.36, -1.45);
    // Warm bunk sconces (upper & lower!)
    this.addBox(this.root, 0.25, 0.14, 0.14, this.mats.amber, 5.75, 1.25, -3.25, false);
    this.addBox(this.root, 0.25, 0.14, 0.14, this.mats.amber, 5.75, 2.52, -3.25, false);
    this.addBloom(this.mats.glowAmberTex, 5.5, 1.25, -2.9, 2.4, 1.8, 0.62);
    this.addBloom(this.mats.glowAmberTex, 5.5, 2.52, -2.9, 2.4, 1.8, 0.62);

    // Rear pressurized airlock bulkhead door (+X right wall)
    this.addBox(this.root, 0.16, 2.25, 1.48, cabinetMat, L * 0.5 - 0.1, 1.15, 0.75);
    this.addBox(this.root, 0.18, 0.1, 1.2, this.mats.cyan, L * 0.5 - 0.12, 2.38, 0.75, false);

    // 7. CENTER LIVING DECK: Folding Table with Glowing Tablet + Stowed Cargo Crates
    this.addBox(this.root, 1.35, 0.12, 1.05, cabinetMat, -0.35, 0.68, 1.45);
    this.addBox(this.root, 0.24, 0.68, 0.24, trimMat, -0.35, 0.34, 1.45);
    this.addBox(this.root, 0.42, 0.05, 0.30, this.mats.cyan, -0.45, 0.76, 1.45, false); // glowing blue tablet
    // Olive-green cargo crates stowed near front-left bulkhead
    this.addBox(this.root, 0.92, 0.62, 0.78, this.mats.hull_olive, -2.2, 0.31, 2.55);
    this.addBox(this.root, 0.76, 0.54, 0.72, this.mats.ochre, -1.25, 0.27, 2.62);

    // 8. MILESTONE 2.3 — PHYSICAL 3D ARTIFACT DISPLAY SHELF (Mounted on Bunker Divider & East Side!)
    // Displays glowing miniature 3D relics for every collected artifact!
    const shelfX = 2.65;
    const shelfZ = 2.55;
    this.addBox(this.root, 2.65, 0.92, 0.78, trimMat, shelfX, 0.46, shelfZ);
    this.addBox(this.root, 2.55, 0.07, 0.68, this.mats.cyan, shelfX, 0.94, shelfZ, false);

    ARTIFACTS.forEach((art, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const ax = shelfX - 0.85 + col * 0.85;
      const az = shelfZ - 0.16 + row * 0.34;
      const grp = new THREE.Group();
      grp.position.set(ax, 1.02, az);

      const relGeo = idx % 3 === 0
        ? new THREE.OctahedronGeometry(0.16, 0)
        : idx % 3 === 1
          ? new THREE.TorusKnotGeometry(0.11, 0.035, 24, 6)
          : new THREE.DodecahedronGeometry(0.15, 0);
      const relMesh = new THREE.Mesh(relGeo, idx % 2 === 0 ? this.mats.amber : this.mats.cyan);
      relMesh.position.y = 0.24;

      const eqRingGeo = new THREE.RingGeometry(0.18, 0.24, 16);
      const eqRing = new THREE.Mesh(eqRingGeo, new THREE.MeshBasicMaterial({ color: '#6cf2ff', side: THREE.DoubleSide }));
      eqRing.rotation.x = -Math.PI * 0.5;
      eqRing.position.y = 0.02;

      grp.add(relMesh, eqRing);
      grp.visible = false;
      this.root.add(grp);
      this.spinners.push(relMesh);
      this.artifactDisplays.set(art.id, { group: grp, eqRing });
      this.disposables.push(relGeo, eqRingGeo, eqRing.material as THREE.Material);
    });

    // 9. MILESTONE 2.3 — 5 PURCHASABLE PHYSICAL 3D SHUTTLE CABIN UPGRADES!
    // (a) smelter_mk2: Glowing induction furnace on galley counter
    const gSmelter = new THREE.Group();
    this.addBox(gSmelter, 0.72, 0.64, 0.64, trimMat, -0.05, 1.28, -2.85);
    const core = this.addBox(gSmelter, 0.42, 0.36, 0.68, this.mats.amber, -0.05, 1.28, -2.85, false);
    this.spinners.push(core);
    gSmelter.visible = false;
    this.root.add(gSmelter);
    this.upgradeGroups.set('smelter_mk2', gSmelter);

    // (b) cargo_racks: Stacked heavy reinforced olive/teal cargo pods on East-South deck
    const gCargo = new THREE.Group();
    this.addBox(gCargo, 1.05, 0.72, 0.88, this.mats.hull_olive, 5.45, 0.36, 2.45);
    this.addBox(gCargo, 0.92, 0.62, 0.78, this.mats.container_teal, 5.45, 1.02, 2.45);
    this.addBox(gCargo, 0.95, 0.68, 0.82, this.mats.ochre, 4.35, 0.34, 2.52);
    gCargo.visible = false;
    this.root.add(gCargo);
    this.upgradeGroups.set('cargo_racks', gCargo);

    // (c) holo_scanner: Spinning cyan holo-planet globe projector on the center cabin table!
    const gHolo = new THREE.Group();
    const globeGeo = new THREE.IcosahedronGeometry(0.32, 1);
    const globeMat = new THREE.MeshBasicMaterial({ color: '#5ceef7', wireframe: true });
    const globe = new THREE.Mesh(globeGeo, globeMat);
    globe.position.set(-0.35, 1.22, 1.45);
    const orbRingGeo = new THREE.TorusGeometry(0.45, 0.025, 6, 20);
    const orbRing = new THREE.Mesh(orbRingGeo, this.mats.amber);
    orbRing.position.set(-0.35, 1.22, 1.45);
    orbRing.rotation.x = Math.PI * 0.38;
    gHolo.add(globe, orbRing);
    gHolo.visible = false;
    this.root.add(gHolo);
    this.spinners.push(globe, orbRing);
    this.upgradeGroups.set('holo_scanner', gHolo);
    this.disposables.push(globeGeo, globeMat, orbRingGeo);

    // (d) hydro_planter: Lush glowing indoor fern planter + framed star-chart posters!
    const gHydro = new THREE.Group();
    this.addBox(gHydro, 0.85, 0.58, 0.72, this.mats.bluffs_white, 1.72, 0.29, -1.55);
    const fernGeo = new THREE.DodecahedronGeometry(0.42, 1);
    const fern = new THREE.Mesh(fernGeo, this.mats.leaf);
    fern.position.set(1.72, 0.85, -1.55);
    gHydro.add(fern);
    this.addBox(gHydro, 0.72, 0.52, 0.06, posterMat, 2.85, 2.42, -3.32, false);
    this.addBox(gHydro, 0.58, 0.45, 0.06, this.mats.cyan, 3.65, 2.45, -3.32, false);
    gHydro.visible = false;
    this.root.add(gHydro);
    this.upgradeGroups.set('hydro_planter', gHydro);
    this.disposables.push(fernGeo);

    // (e) ambient_lighting: Overhead LED ceiling light strips along the cabin spine
    const gLightRig = new THREE.Group();
    const strip1 = this.addBox(gLightRig, 6.2, 0.09, 0.14, this.mats.amber, 0.2, wallH - 0.12, -3.15, false);
    const strip2 = this.addBox(gLightRig, 3.8, 0.09, 0.14, this.mats.amber, 4.1, wallH - 0.12, -3.15, false);
    this.cabinLedStrips.push(strip1, strip2);
    gLightRig.visible = false;
    this.root.add(gLightRig);
    this.upgradeGroups.set('ambient_lighting', gLightRig);

    // Interior lighting rig (warm cabin + cool cockpit)
    const cabinL1 = this.addLight('#ffca7a', 3.4, 14, 0.2, 2.7, -0.6);
    const cabinL2 = this.addLight('#ffbe6a', 3.0, 12, 4.2, 2.4, -1.6);
    const cockL = this.addLight('#64eeff', 2.8, 10, -4.8, 2.0, 0);
    this.cabinLights.push(cabinL1, cabinL2);
    void cockL;

    return {
      id: 'nomad_shuttle',
      title: 'Nomad Planetary Shuttle',
      subtitle: 'Walkable Mobile Home · Vespera Spaceport Pad',
      theme: 'shuttle',
      bgColor: '#0c1218',
      spawn: { x: 0.5, y: 0.12 },
      walkBounds: { minX: -2.45, maxX: 3.1, minY: -0.78, maxY: 1.38 },
      obstacles: [
        { minX: -2.6, maxX: -1.65, minY: -0.95, maxY: -0.35 }, // pilot seat L
        { minX: -2.6, maxX: -1.65, minY: 0.35, maxY: 0.95 }, // pilot seat R
        { minX: -0.62, maxX: 0.16, minY: 0.42, maxY: 1.02 }, // center table
        { minX: 0.78, maxX: 2.02, minY: 0.88, maxY: 1.55 }, // artifact display shelf
        { minX: 1.1, maxX: 3.2, minY: -1.5, maxY: -0.68 } // bunk alcove base
      ],
      hotspots: [
        { id: 'sh_cockpit', x: -2.05, y: 0.0, label: '[E] Cockpit Flight Console (Expeditions & City Drop)', action: 'shuttle_cockpit', accent: 'cyan' },
        { id: 'sh_refinery', x: -0.45, y: -0.58, label: '[E] Galley & Ore Refinery Bench (+60% / +95% Value)', action: 'shuttle_refinery', accent: 'amber' },
        { id: 'sh_bunk', x: 2.05, y: -0.25, label: '[E] Shuttle Bunk Beds (Free Rest & Market Cycle)', action: 'shuttle_bunk', accent: 'amber' },
        { id: 'sh_shelf', x: 1.38, y: 0.42, label: '[E] 3D Artifact Display Shelf & Cabin Upgrades', action: 'shuttle_artifacts', accent: 'cyan' },
        { id: 'sh_exit', x: 0.15, y: 1.32, label: '[E] Airlock Hatch → Exit to Vespera Spaceport', action: 'exit', accent: 'cyan' }
      ],
      defaultZoom: 0.96
    };
  }

  update(state: InteriorSyncState): void {
    const bp = this.activeBlueprint;
    if (!bp) return;
    const { dt, t, collectedArtifacts, equippedArtifacts, shuttleUpgrades, shuttleLightMode, bestStreetVehicleId } = state;

    for (const s of this.spinners) s.rotation.y += dt * 1.4;
    for (const r of this.hotspotRings) {
      const sc = 0.92 + Math.sin(t * 3.8 + r.position.x) * 0.08;
      r.scale.set(sc, sc, 1);
    }
    for (const p of this.steamPuffs) {
      const cyc = ((t * 0.75 + p.phase) % 1);
      p.mesh.position.y = p.baseY + cyc * 0.95;
      p.mesh.scale.setScalar(0.65 + cyc * 0.9);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - cyc) * 0.45;
    }
    for (const pl of this.thrusterPlumes) {
      pl.scale.y = 0.85 + Math.sin(t * 16 + pl.position.z * 2) * 0.22;
    }

    // Garage bike bay dynamically displays player's bike or hover bike!
    if (bp.id === 'tidewater_garage') {
      const showHover = bestStreetVehicleId === 'hover_bike';
      if (this.garageBikeBay.bike) this.garageBikeBay.bike.visible = !showHover;
      if (this.garageBikeBay.hover_bike) {
        this.garageBikeBay.hover_bike.visible = showHover;
        this.garageBikeBay.hover_bike.position.y = 0.26 + Math.sin(t * 4.5) * 0.05;
      }
    }

    // Nomad Shuttle dynamic 3D Artifact Shelf + 5 Physical Upgrades + Dual-Tone Lighting!
    if (bp.id === 'nomad_shuttle') {
      for (const [artId, handle] of this.artifactDisplays) {
        const owned = collectedArtifacts.has(artId);
        handle.group.visible = owned;
        if (owned) {
          handle.eqRing.visible = equippedArtifacts.has(artId);
        }
      }
      for (const [upgId, grp] of this.upgradeGroups) {
        grp.visible = shuttleUpgrades.has(upgId);
      }
      const isCyan = shuttleUpgrades.has('ambient_lighting') && shuttleLightMode === 'cyan';
      const lightHex = isCyan ? '#68f2ff' : '#ffca7a';
      for (const l of this.cabinLights) l.color.set(lightHex);
      const stripMat = isCyan ? this.mats.cyan : this.mats.amber;
      for (const m of this.cabinLedStrips) m.material = stripMat;
    }
  }

  // --------------------------------------------------------------------------
  // 3.3 — UNDERGROUND FIXER VAULT (Secret Black-Market Cutaway Interior)
  // --------------------------------------------------------------------------
  private buildBlackMarketVault(): InteriorBlueprint {
    this.buildCutawayRoomShell(4.8, 4.0, 2.85, this.mats.grate, this.mats.dark_steel, this.mats.amber);

    // Server cipher racks along North wall with glowing cyan/amber LEDs
    for (let i = 0; i < 3; i++) {
      const rx = -2.8 + i * 1.45;
      this.addBox(this.root, 0.95, 2.1, 0.72, this.mats.rust_steel, rx, 1.05, -3.42);
      this.addBox(this.root, 0.68, 0.14, 0.08, i === 1 ? this.mats.amber : this.mats.cyan, rx, 1.65, -3.02, false);
      this.addBox(this.root, 0.68, 0.10, 0.08, this.mats.cyan, rx, 1.25, -3.02, false);
    }

    // Neon FIXER VAULT wall sign
    this.addBox(this.root, 2.25, 0.36, 0.1, this.mats.getSignMat('FIXER VAULT', false), 1.65, 2.32, -3.9, false);

    // Contraband fence counter & glowing Signal Scrambler hologram display
    this.addBox(this.root, 2.6, 0.88, 0.95, this.mats.container_rust, 1.6, 0.44, -2.55);
    this.addBox(this.root, 2.66, 0.08, 1.0, this.mats.bluffs_white, 1.6, 0.9, -2.55);

    const scramGeo = new THREE.OctahedronGeometry(0.28, 0);
    const scram = new THREE.Mesh(scramGeo, this.mats.amber);
    scram.position.set(1.6, 1.45, -2.55);
    const scramRingGeo = new THREE.TorusGeometry(0.42, 0.035, 6, 20);
    const scramRing = new THREE.Mesh(scramRingGeo, this.mats.cyan);
    scramRing.position.set(1.6, 1.45, -2.55);
    scramRing.rotation.x = Math.PI * 0.42;
    this.root.add(scram, scramRing);
    this.spinners.push(scram, scramRing);
    this.disposables.push(scramGeo, scramRingGeo);

    // Stacked smuggling crates along West wall
    this.addBox(this.root, 1.05, 0.78, 1.05, this.mats.ochre, -3.95, 0.39, -0.8);
    this.addBox(this.root, 0.92, 0.68, 0.92, this.mats.container_teal, -3.95, 0.34, 0.55);
    this.addBox(this.root, 0.78, 0.56, 0.78, this.mats.container_rust, -3.95, 1.05, -0.75);

    // Moody cyberpunk amber & cyan vault lights
    this.addLight('#ffaa44', 3.4, 11, 1.4, 2.5, -1.8);
    this.addLight('#4eeeff', 3.2, 11, -1.6, 2.4, -1.6);
    this.addBloom(this.mats.glowAmberTex, 1.6, 1.45, -2.55, 2.2, 1.8, 0.52);
    this.addBloom(this.mats.glowCyanTex, -1.4, 1.65, -3.0, 2.4, 1.5, 0.44);

    // Hatch ascent pad
    this.addBox(this.root, 1.4, 0.06, 0.95, this.mats.cyan, 0.0, 0.03, 3.4, false);

    return {
      id: 'black_market',
      title: 'Underground Fixer Vault',
      subtitle: 'Stella Beach · Secret Black-Market Fence',
      theme: 'slums',
      bgColor: '#0b0e14',
      spawn: { x: 0.0, y: 0.85 },
      walkBounds: { minX: -1.65, maxX: 2.05, minY: -0.95, maxY: 1.68 },
      obstacles: [
        { minX: 0.1, maxX: 1.65, minY: -1.6, maxY: -0.85 }, // fence counter
        { minX: -2.4, maxX: -1.55, minY: -1.1, maxY: 0.75 } // crates
      ],
      hotspots: [
        { id: 'bm_fence', x: 0.85, y: -0.45, label: '[E] Black-Market Fence & Signal Scrambler', action: 'black_market_fence', accent: 'amber' },
        { id: 'bm_exit', x: 0.0, y: 1.55, label: '[E] Climb Hatch → Crossroads South Alley', action: 'exit', accent: 'cyan' }
      ],
      defaultZoom: 1.18
    };
  }

  // --------------------------------------------------------------------------
  // 3.5A — TIDEWATER FORGE & WEAPON WORKSHOP (Craft Weapons from Ores + Blueprints)
  // --------------------------------------------------------------------------
  private buildWeaponWorkshop(): InteriorBlueprint {
    this.buildCutawayRoomShell(5.2, 4.2, 2.95, this.mats.grate, this.mats.container_rust, this.mats.amber);

    // Neon FORGE & ARMORY wall sign
    this.addBox(this.root, 2.55, 0.38, 0.1, this.mats.getSignMat('WEAPON FORGE', false), 0.2, 2.42, -4.08, false);

    // Central plasma crucible / anvil workbench on North side
    this.addBox(this.root, 3.2, 0.92, 1.05, this.mats.dark_steel, 0.2, 0.46, -2.75);
    this.addBox(this.root, 3.28, 0.08, 1.12, this.mats.rust_steel, 0.2, 0.94, -2.75);

    // Spinning plasma weapon prototype & cyan holographic blueprint rings over anvil
    const protoGeo = new THREE.OctahedronGeometry(0.28, 1);
    const protoMat = new THREE.MeshBasicMaterial({ color: '#ff8a3d', wireframe: true });
    const proto = new THREE.Mesh(protoGeo, protoMat);
    proto.position.set(0.2, 1.52, -2.75);
    const holoRingGeo = new THREE.TorusGeometry(0.5, 0.035, 8, 24);
    const holoRing = new THREE.Mesh(holoRingGeo, this.mats.cyan);
    holoRing.position.set(0.2, 1.52, -2.75);
    holoRing.rotation.x = Math.PI * 0.4;
    this.root.add(proto, holoRing);
    this.spinners.push(proto, holoRing);
    this.disposables.push(protoGeo, protoMat, holoRingGeo);

    // Illuminated weapon rack on West wall (Projectile, Energy, Particle display rifles & blades)
    this.addBox(this.root, 0.42, 2.1, 3.4, this.mats.dark_steel, -4.8, 1.05, -0.4);
    const gunColors = ['#ffaa44', '#5ceef7', '#d86bff'];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.MeshBasicMaterial({ color: gunColors[i] });
      this.disposables.push(m);
      this.addBox(this.root, 0.14, 0.18, 1.05, m, -4.52, 0.78 + i * 0.52, -1.2 + i * 0.8, false);
    }

    // Stacked raw mineral ore bins (Ferrite, Cobalt, Cryo, Aether) along North-East corner
    const oreMats = [
      new THREE.MeshStandardMaterial({ color: '#c47b4a', roughness: 0.6, metalness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: '#4589d6', roughness: 0.45, metalness: 0.6 }),
      new THREE.MeshStandardMaterial({ color: '#6ff2ff', emissive: '#228fa6', emissiveIntensity: 0.7 }),
      new THREE.MeshStandardMaterial({ color: '#c968ff', emissive: '#6e28b5', emissiveIntensity: 0.8 })
    ];
    this.disposables.push(...oreMats);
    for (let i = 0; i < 4; i++) {
      const bx = 2.65 + (i % 2) * 1.1;
      const bz = -3.1 + Math.floor(i / 2) * 1.05;
      this.addBox(this.root, 0.88, 0.56, 0.88, this.mats.hull_olive, bx, 0.28, bz);
      const chunkGeo = new THREE.DodecahedronGeometry(0.28, 0);
      const chunk = new THREE.Mesh(chunkGeo, oreMats[i]);
      chunk.position.set(bx, 0.68, bz);
      this.root.add(chunk);
      this.disposables.push(chunkGeo);
    }

    // Forge vents + warm orange/cyan lighting
    this.addLight('#ff8f3a', 3.6, 13, 0.2, 2.6, -2.0);
    this.addLight('#5ceef7', 2.8, 12, -2.8, 2.3, -0.4);
    this.addBloom(this.mats.glowAmberTex, 0.2, 1.52, -2.75, 2.6, 2.2, 0.58);
    this.addBloom(this.mats.glowCyanTex, -4.4, 1.35, -0.4, 2.0, 2.0, 0.42);

    // Exit mat
    this.addBox(this.root, 1.5, 0.06, 0.95, this.mats.cyan, 0.0, 0.03, 3.65, false);

    return {
      id: 'weapon_workshop',
      title: 'Tidewater Forge & Weapon Workshop',
      subtitle: 'Stella Beach · Craft Projectile, Energy & Particle Arms',
      theme: 'slums',
      bgColor: '#120e12',
      spawn: { x: 0.0, y: 1.05 },
      walkBounds: { minX: -1.95, maxX: 2.15, minY: -0.85, maxY: 1.75 },
      obstacles: [
        { minX: -0.95, maxX: 1.1, minY: -1.8, maxY: -0.95 }, // anvil workbench
        { minX: 1.0, maxX: 2.35, minY: -1.9, maxY: -0.75 }, // ore bins
        { minX: -2.6, maxX: -2.1, minY: -1.5, maxY: 1.0 } // weapon rack
      ],
      hotspots: [
        { id: 'ws_forge', x: 0.1, y: -0.45, label: '[E] Weapon Forge & Blueprint Bench (Craft Arms / Repair)', action: 'weapon_workshop', accent: 'amber' },
        { id: 'ws_exit', x: 0.0, y: 1.65, label: '[E] Exit Workshop → Stella Beach Industrial Row', action: 'exit', accent: 'cyan' }
      ],
      defaultZoom: 1.15
    };
  }

  // --------------------------------------------------------------------------
  // 3.5B — IRON TIDE MARTIAL & SWORD DOJO (Learn Styles + Live Sparring Ring!)
  // --------------------------------------------------------------------------
  private buildCombatDojo(): InteriorBlueprint {
    const tatamiMat = new THREE.MeshStandardMaterial({ color: '#9c8657', roughness: 0.92, metalness: 0.02 });
    const timberMat = new THREE.MeshStandardMaterial({ color: '#3b2419', roughness: 0.85, metalness: 0.08 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#8f2626', roughness: 0.78 });
    const lanternMat = new THREE.MeshBasicMaterial({ color: '#ffca66' });
    this.disposables.push(tatamiMat, timberMat, redMat, lanternMat);

    this.buildCutawayRoomShell(5.6, 4.6, 3.0, tatamiMat, timberMat, redMat);

    // Traditional cyberpunk dojo sparring mat center border
    this.addBox(this.root, 5.4, 0.04, 4.2, redMat, 0.0, 0.02, 0.15, false);
    this.addBox(this.root, 4.8, 0.05, 3.6, tatamiMat, 0.0, 0.03, 0.15, false);

    // Neon DOJO calligraphy plaque on North wall
    this.addBox(this.root, 2.5, 0.42, 0.1, this.mats.getSignMat('IRON TIDE DOJO', false), 0.0, 2.45, -4.48, false);

    // Glowing Katana & Vibro-Blade rack along West wall
    this.addBox(this.root, 0.36, 1.65, 2.8, timberMat, -5.15, 0.82, -0.6);
    const bladeMat = new THREE.MeshBasicMaterial({ color: '#5ceef7' });
    const goldBladeMat = new THREE.MeshBasicMaterial({ color: '#ffbe55' });
    this.disposables.push(bladeMat, goldBladeMat);
    for (let i = 0; i < 3; i++) {
      this.addBox(this.root, 0.08, 0.09, 1.8, i === 1 ? goldBladeMat : bladeMat, -4.92, 0.62 + i * 0.42, -0.6, false);
    }

    // Sensei Kenji figure standing on North dais
    this.addBox(this.root, 2.2, 0.22, 1.2, timberMat, -1.6, 0.11, -3.55);
    const robeMat = new THREE.MeshStandardMaterial({ color: '#1c2432', roughness: 0.82 });
    const sashMat = new THREE.MeshStandardMaterial({ color: '#d4443b', roughness: 0.75 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d6a47e', roughness: 0.72 });
    this.disposables.push(robeMat, sashMat, skinMat);
    this.addBox(this.root, 0.48, 0.86, 0.34, robeMat, -1.6, 0.65, -3.55);
    this.addBox(this.root, 0.52, 0.16, 0.38, sashMat, -1.6, 0.58, -3.55);
    this.addBox(this.root, 0.28, 0.28, 0.28, skinMat, -1.6, 1.24, -3.55);

    // Wooden Wing-Chun / Sparring Makiwara Dummy on North-East sparring corner
    const dummyPostGeo = new THREE.CylinderGeometry(0.16, 0.2, 1.65, 10);
    const dummyPost = new THREE.Mesh(dummyPostGeo, timberMat);
    dummyPost.position.set(2.8, 0.82, -2.9);
    dummyPost.castShadow = true;
    const arm1 = this.addBox(this.root, 0.78, 0.1, 0.1, this.mats.amber, 2.8, 1.18, -2.9);
    const arm2 = this.addBox(this.root, 0.1, 0.1, 0.72, this.mats.cyan, 2.8, 0.94, -2.9);
    this.root.add(dummyPost);
    this.spinners.push(arm1, arm2);
    this.disposables.push(dummyPostGeo);

    // Hanging warm paper lanterns flanking the dojo plaque
    for (const lx of [-3.2, 3.2]) {
      this.addBox(this.root, 0.36, 0.52, 0.36, lanternMat, lx, 2.48, -3.95, false);
      this.addBloom(this.mats.glowAmberTex, lx, 2.48, -3.85, 2.2, 2.0, 0.48);
    }

    this.addLight('#ffba66', 3.4, 15, 0.0, 2.8, -1.5);
    this.addLight('#5ceef7', 2.2, 11, 2.6, 2.2, -2.4);

    // Exit mat
    this.addBox(this.root, 1.5, 0.06, 0.95, this.mats.cyan, 0.0, 0.04, 4.05, false);

    return {
      id: 'combat_dojo',
      title: 'Iron Tide Martial & Sword Dojo',
      subtitle: 'Stella Beach · Master Martial Arts, Swordplay & Sparring',
      theme: 'slums',
      bgColor: '#16110d',
      spawn: { x: 0.0, y: 1.25 },
      walkBounds: { minX: -2.25, maxX: 2.35, minY: -1.35, maxY: 1.95 },
      obstacles: [
        { minX: -1.45, maxX: -0.15, minY: -2.15, maxY: -1.35 }, // Sensei dais
        { minX: 1.15, maxX: 1.75, minY: -1.8, maxY: -1.15 } // training dummy
      ],
      hotspots: [
        { id: 'dojo_train', x: -0.8, y: -0.9, label: '[E] Sensei Kenji · Learn Martial Arts & Sword Styles', action: 'dojo_train', accent: 'amber' },
        { id: 'dojo_spar', x: 1.3, y: -0.55, label: '[E] Sparring Ring · Practice Turn-Based Combat (Safe)', action: 'dojo_spar', accent: 'cyan' },
        { id: 'dojo_exit', x: 0.0, y: 1.85, label: '[E] Exit Dojo → Stella Beach', action: 'exit', accent: 'cyan' }
      ],
      defaultZoom: 1.1
    };
  }

  // --------------------------------------------------------------------------
  // 3.5C — BOOKSTORES IN BOTH CITIES (Stella Beach & Vespera Beach)
  // --------------------------------------------------------------------------
  private buildBookstore(
    id: 'stella_bookstore' | 'vespera_bookstore',
    title: string,
    subtitle: string,
    isVespera: boolean
  ): InteriorBlueprint {
    const floorMat = isVespera ? this.mats.bluffs_white : this.mats.grate;
    const wallMat = isVespera ? this.mats.bluffs_white : this.mats.container_teal;
    const trimMat = isVespera ? this.mats.cyan : this.mats.amber;
    this.buildCutawayRoomShell(5.2, 4.2, 2.95, floorMat, wallMat, trimMat);

    const shelfMat = new THREE.MeshStandardMaterial({
      color: isVespera ? '#cfd8e4' : '#4a3222',
      roughness: isVespera ? 0.35 : 0.85,
      metalness: isVespera ? 0.2 : 0.05
    });
    const rugMat = new THREE.MeshStandardMaterial({
      color: isVespera ? '#1e425e' : '#6e2c26',
      roughness: 0.92
    });
    const spineColors = isVespera
      ? ['#5ceef7', '#7fa8ff', '#d86bff', '#ffbe55', '#e6f0f8']
      : ['#d9534f', '#f0ad4e', '#5bc0de', '#8e62b5', '#68b684'];
    const spineMats = spineColors.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 }));
    this.disposables.push(shelfMat, rugMat, ...spineMats);

    // Center reading rug
    this.addBox(this.root, 3.6, 0.04, 2.4, rugMat, 0.0, 0.02, 0.3, false);

    // Illuminated Bookstore Sign on North wall
    this.addBox(
      this.root,
      2.75,
      0.38,
      0.1,
      this.mats.getSignMat(isVespera ? 'ATHENAEUM' : 'INK & MANUALS', isVespera),
      0.1,
      2.42,
      -4.08,
      false
    );

    // Tall filled bookshelves along North & West walls
    for (let s = 0; s < 3; s++) {
      const sx = -2.8 + s * 2.4;
      this.addBox(this.root, 1.9, 2.15, 0.56, shelfMat, sx, 1.07, -3.72);
      for (let row = 0; row < 3; row++) {
        for (let b = 0; b < 5; b++) {
          const bm = spineMats[(s * 3 + row * 2 + b) % spineMats.length];
          this.addBox(this.root, 0.26, 0.42, 0.36, bm, sx - 0.66 + b * 0.33, 0.48 + row * 0.62, -3.52, false);
        }
      }
    }
    for (let s = 0; s < 2; s++) {
      const sz = -1.6 + s * 2.25;
      this.addBox(this.root, 0.56, 2.05, 1.85, shelfMat, -4.75, 1.02, sz);
      for (let row = 0; row < 3; row++) {
        const bm = spineMats[(s + row) % spineMats.length];
        this.addBox(this.root, 0.34, 0.4, 1.45, bm, -4.55, 0.48 + row * 0.6, sz, false);
      }
    }

    // Reading & Manual Checkout Counter with floating holographic codex
    this.addBox(this.root, 2.35, 0.9, 0.92, shelfMat, 1.85, 0.45, -1.75);
    this.addBox(this.root, 2.42, 0.08, 0.98, isVespera ? this.mats.cyan : this.mats.amber, 1.85, 0.92, -1.75, false);

    const codexGeo = new THREE.BoxGeometry(0.46, 0.09, 0.6);
    const codex = new THREE.Mesh(codexGeo, isVespera ? this.mats.cyan : this.mats.amber);
    codex.position.set(1.85, 1.38, -1.75);
    codex.rotation.z = 0.22;
    this.root.add(codex);
    this.spinners.push(codex);
    this.disposables.push(codexGeo);

    // Warm cozy study lamp (Stella) vs crisp archival illumination (Vespera)
    this.addLight(isVespera ? '#9fe8ff' : '#ffc87a', 3.4, 14, 0.6, 2.6, -1.2);
    this.addLight(isVespera ? '#e5d4ff' : '#5ceef7', 2.4, 12, -2.5, 2.4, -1.4);
    this.addBloom(isVespera ? this.mats.glowCyanTex : this.mats.glowAmberTex, 1.85, 1.38, -1.75, 2.2, 1.8, 0.52);

    // Exit threshold pad
    this.addBox(this.root, 1.5, 0.06, 0.95, this.mats.cyan, 0.0, 0.03, 3.65, false);

    return {
      id,
      title,
      subtitle,
      theme: isVespera ? 'bluffs' : 'slums',
      bgColor: isVespera ? '#172230' : '#14110f',
      spawn: { x: 0.0, y: 1.05 },
      walkBounds: { minX: -1.9, maxX: 2.15, minY: -0.95, maxY: 1.75 },
      obstacles: [
        { minX: 0.25, maxX: 1.65, minY: -1.35, maxY: -0.45 }, // checkout counter
        { minX: -2.55, maxX: -2.0, minY: -1.7, maxY: 1.1 } // west shelves
      ],
      hotspots: [
        {
          id: isVespera ? 'bs_vespera' : 'bs_stella',
          x: 0.85,
          y: -0.05,
          label: isVespera
            ? '[E] Browse Vespera Grand Athenaeum (Buy & Read Manuals)'
            : '[E] Browse Tidewater Ink & Manuals (Buy & Read Books)',
          action: isVespera ? 'bookstore_vespera' : 'bookstore_stella',
          accent: isVespera ? 'cyan' : 'amber'
        },
        {
          id: 'bs_exit',
          x: 0.0,
          y: 1.65,
          label: isVespera ? '[E] Exit Bookstore → Vespera Beach' : '[E] Exit Bookstore → Stella Beach',
          action: 'exit',
          accent: 'cyan'
        }
      ],
      defaultZoom: 1.15
    };
  }
}
