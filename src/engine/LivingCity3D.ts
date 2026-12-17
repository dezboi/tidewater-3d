import * as THREE from 'three';
import type { MaterialSet } from './MaterialLibrary';
import { buildStriderHoverBike, buildBluffsHoverCar } from './VehicleBuilder';
import { NPCS, WIRING_PANELS, ROOFTOP_LIFT, NpcDef, WiringPanelDef } from '../game/GameData';

const TILE = 2.0;
const FLOOR_H = 1.9;

function g2w(gx: number, gy: number, gz = 0): THREE.Vector3 {
  return new THREE.Vector3((gx - 0.5) * TILE, gz * FLOOR_H, (gy - 0.5) * TILE);
}

interface TrafficAgent {
  group: THREE.Group;
  brakeLights: THREE.Mesh;
  axis: 'x' | 'y';
  dir: 1 | -1;
  minCoord: number;
  maxCoord: number;
  laneFixed: number;
  pos: number;
  baseSpeed: number;
  curSpeed: number;
  phase: number;
  crosswalkStops: number[];
  crosswalkWait: number;
}

interface TugboatAgent {
  group: THREE.Group;
  wake: THREE.Mesh;
  beacon: THREE.Mesh;
  minX: number;
  maxX: number;
  y: number;
  x: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
}

interface NpcVisual {
  def: NpcDef;
  group: THREE.Group;
  head: THREE.Group;
  marker: THREE.Mesh;
  ring: THREE.Mesh;
  phase: number;
}

interface PanelVisual {
  def: WiringPanelDef;
  group: THREE.Group;
  statusLed: THREE.Mesh;
  spark: THREE.Mesh;
  conduitMat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
}

export interface LivingCitySync {
  dt: number;
  t: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  solvedPanels: Set<string>;
  liftLevel: number; // 0..2 continuous height of rooftop lift
  salvagePos: { x: number; y: number; z: number } | null;
}

export class LivingCity3D {
  readonly root = new THREE.Group();
  private mats: MaterialSet;

  private traffic: TrafficAgent[] = [];
  private boats: TugboatAgent[] = [];
  private npcVisuals: NpcVisual[] = [];
  private panelVisuals: PanelVisual[] = [];

  private liftCarriage!: THREE.Group;
  private liftGlowMat!: THREE.MeshBasicMaterial;
  private vaultBars!: THREE.Group;
  private vaultPortal!: THREE.Mesh;
  private salvagePod!: THREE.Group;
  private salvageRing!: THREE.Mesh;

  private matBrakeOff = new THREE.MeshBasicMaterial({ color: '#451214' });
  private matBrakeOn = new THREE.MeshBasicMaterial({ color: '#ff3b4a' });
  private matLedLocked = new THREE.MeshBasicMaterial({ color: '#ff5252' });
  private matLedSolved = new THREE.MeshBasicMaterial({ color: '#5ceef7' });

  constructor(mats: MaterialSet) {
    this.mats = mats;
    this.buildStreetTraffic();
    this.buildHarborTugboats();
    this.buildNamedNpcs();
    this.buildWiringPanelsAndDevices();
    this.buildSalvagePod();
  }

  // ============================================================================
  // 3.1A — AUTONOMOUS STREET HOVER-BIKES & BLUFFS HOVER-CARS
  // ============================================================================
  private buildStreetTraffic(): void {
    const specs: Array<{
      kind: 'hover_bike' | 'hover_car';
      axis: 'x' | 'y';
      dir: 1 | -1;
      minCoord: number;
      maxCoord: number;
      laneFixed: number;
      startPos: number;
      speed: number;
      crosswalks: number[];
    }> = [
      // Main Stella Beach <-> Coastal Viaduct <-> Vespera Highway (Westbound y=10.35, Eastbound y=11.45)
      { kind: 'hover_bike', axis: 'x', dir: 1, minCoord: 3.5, maxCoord: 63.0, laneFixed: 11.45, startPos: 7.0, speed: 4.1, crosswalks: [11.5, 59.5] },
      { kind: 'hover_car', axis: 'x', dir: 1, minCoord: 3.5, maxCoord: 63.0, laneFixed: 11.45, startPos: 28.0, speed: 4.9, crosswalks: [11.5, 59.5] },
      { kind: 'hover_car', axis: 'x', dir: 1, minCoord: 3.5, maxCoord: 63.0, laneFixed: 11.45, startPos: 50.0, speed: 4.7, crosswalks: [11.5, 59.5] },
      { kind: 'hover_bike', axis: 'x', dir: -1, minCoord: 3.5, maxCoord: 63.0, laneFixed: 10.35, startPos: 17.5, speed: 4.3, crosswalks: [12.5, 60.5] },
      { kind: 'hover_car', axis: 'x', dir: -1, minCoord: 3.5, maxCoord: 63.0, laneFixed: 10.35, startPos: 42.0, speed: 5.0, crosswalks: [12.5, 60.5] },
      // Bluffs Affluent Elevated Boulevard (y=3.35 & y=4.45)
      { kind: 'hover_car', axis: 'x', dir: 1, minCoord: 13.0, maxCoord: 22.8, laneFixed: 4.45, startPos: 15.0, speed: 3.4, crosswalks: [] },
      { kind: 'hover_car', axis: 'x', dir: -1, minCoord: 13.0, maxCoord: 22.8, laneFixed: 3.35, startPos: 21.0, speed: 3.5, crosswalks: [] },
      // Vespera Promenade Boulevard (y=3.35 & y=4.45)
      { kind: 'hover_car', axis: 'x', dir: 1, minCoord: 59.5, maxCoord: 67.5, laneFixed: 4.45, startPos: 61.5, speed: 3.2, crosswalks: [] },
      // Slums Crossroads N-S Avenue (x=11.45 / 12.45)
      { kind: 'hover_bike', axis: 'y', dir: 1, minCoord: 6.2, maxCoord: 15.2, laneFixed: 11.45, startPos: 8.4, speed: 3.1, crosswalks: [10.8] }
    ];

    const brakeGeo = new THREE.BoxGeometry(0.58, 0.1, 0.08);
    specs.forEach((s, idx) => {
      const rig = s.kind === 'hover_car' ? buildBluffsHoverCar(this.mats) : buildStriderHoverBike(this.mats);
      const wrap = new THREE.Group();
      // Slightly compact traffic scale so lanes stay spacious around the player
      rig.group.scale.setScalar(s.kind === 'hover_car' ? 0.84 : 0.86);
      wrap.add(rig.group);

      // Dynamic glowing brake light strip at the rear of the vehicle
      const brake = new THREE.Mesh(brakeGeo, this.matBrakeOff);
      brake.position.set(0, 0.42, s.kind === 'hover_car' ? -0.92 : -0.68);
      wrap.add(brake);

      this.root.add(wrap);
      this.traffic.push({
        group: wrap,
        brakeLights: brake,
        axis: s.axis,
        dir: s.dir,
        minCoord: s.minCoord,
        maxCoord: s.maxCoord,
        laneFixed: s.laneFixed,
        pos: s.startPos,
        baseSpeed: s.speed,
        curSpeed: s.speed,
        phase: idx * 1.37,
        crosswalkStops: s.crosswalks,
        crosswalkWait: 0
      });
    });
  }

  // ============================================================================
  // 3.1B — HARBOR CANAL TUGBOATS & COASTAL BAY CARGO BARGES
  // ============================================================================
  private buildHarborTugboats(): void {
    const boatSpecs = [
      // Close harbor tugboat right past Tidewater Docks pier!
      { minX: -1.5, maxX: 5.0, y: 14.35, startX: 1.8, dir: 1 as const, speed: 0.72, rust: true },
      // Mid-bay cargo barge cruising south of Stella Docks -> Viaduct -> Vespera!
      { minX: 1.0, maxX: 64.0, y: 16.4, startX: 8.5, dir: 1 as const, speed: 1.35, rust: false },
      { minX: 1.0, maxX: 64.0, y: 17.5, startX: 56.0, dir: -1 as const, speed: 1.2, rust: true }
    ];

    const wakeGeo = new THREE.PlaneGeometry(2.6, 0.95);
    const wakeMat = new THREE.MeshBasicMaterial({
      color: '#9cf6ff',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide
    });

    boatSpecs.forEach((b, i) => {
      const grp = new THREE.Group();

      // Industrial tugboat hull
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.56, 1.32), b.rust ? this.mats.container_rust : this.mats.container_teal);
      hull.position.set(0, 0.14, 0);
      hull.castShadow = true;
      grp.add(hull);

      // Bow wedge nose
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.54, 1.05), this.mats.dark_steel);
      bow.position.set(1.55, 0.18, 0);
      grp.add(bow);

      // Deck plating & glowing warm wheelhouse cabin
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.16), this.mats.dark_steel);
      deck.position.set(-0.05, 0.45, 0);
      grp.add(deck);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.78, 0.88), this.mats.bluffs_white);
      cabin.position.set(0.42, 0.86, 0);
      cabin.castShadow = true;
      grp.add(cabin);

      const win = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.24, 0.92), this.mats.amber);
      win.position.set(0.42, 0.98, 0);
      grp.add(win);

      // Exhaust funnel + pulsing amber mast beacon
      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.65, 8), this.mats.rust_steel);
      funnel.position.set(-0.22, 1.02, 0);
      grp.add(funnel);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), this.mats.amber);
      beacon.position.set(0.42, 1.44, 0);
      grp.add(beacon);

      // Rear stacked cargo container crate on barge deck
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.54, 0.86), i % 2 === 0 ? this.mats.ochre : this.mats.container_rust);
      crate.position.set(-0.82, 0.74, 0);
      grp.add(crate);

      // Trailing water wake ribbon
      const wake = new THREE.Mesh(wakeGeo, wakeMat);
      wake.rotation.x = -Math.PI * 0.5;
      wake.position.set(-2.55, -0.02, 0);
      grp.add(wake);

      this.root.add(grp);
      this.boats.push({
        group: grp,
        wake,
        beacon,
        minX: b.minX,
        maxX: b.maxX,
        y: b.y,
        x: b.startX,
        dir: b.dir,
        speed: b.speed,
        phase: i * 2.1
      });
    });
  }

  // ============================================================================
  // 3.2 — NAMED 3D NPCS WITH DISTINCT FACTION SILHOUETTES & FLOATING MARKERS
  // ============================================================================
  private buildNamedNpcs(): void {
    const legGeo = new THREE.BoxGeometry(0.16, 0.44, 0.16);
    const torsoGeo = new THREE.BoxGeometry(0.44, 0.56, 0.28);
    const armGeo = new THREE.BoxGeometry(0.13, 0.44, 0.13);
    const headGeo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
    const markerGeo = new THREE.OctahedronGeometry(0.16, 0);
    const ringGeo = new THREE.RingGeometry(0.36, 0.48, 20);
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d9b194', roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e2833', roughness: 0.85 });

    NPCS.forEach((npc, idx) => {
      const grp = new THREE.Group();
      const coatMat = new THREE.MeshStandardMaterial({ color: npc.coatColor, roughness: 0.72, metalness: 0.15 });
      const accentMat = new THREE.MeshStandardMaterial({
        color: npc.accentColor,
        emissive: new THREE.Color(npc.accentColor),
        emissiveIntensity: 0.35,
        roughness: 0.4
      });

      // Legs
      const legL = new THREE.Mesh(legGeo, pantsMat);
      legL.position.set(-0.11, 0.22, 0);
      const legR = new THREE.Mesh(legGeo, pantsMat);
      legR.position.set(0.11, 0.22, 0);
      grp.add(legL, legR);

      // Coat / Torso + accent scarf/belt
      const torso = new THREE.Mesh(torsoGeo, coatMat);
      torso.position.set(0, 0.72, 0);
      torso.castShadow = true;
      grp.add(torso);

      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.1, 0.31), accentMat);
      belt.position.set(0, 0.56, 0);
      grp.add(belt);

      // Arms
      const armL = new THREE.Mesh(armGeo, coatMat);
      armL.position.set(-0.29, 0.72, 0);
      armL.rotation.z = 0.08;
      const armR = new THREE.Mesh(armGeo, coatMat);
      armR.position.set(0.29, 0.72, 0);
      armR.rotation.z = -0.08;
      grp.add(armL, armR);

      // Head group (rotates gently to track player)
      const headGrp = new THREE.Group();
      headGrp.position.set(0, 1.14, 0);
      const headMesh = new THREE.Mesh(headGeo, skinMat);
      headMesh.castShadow = true;
      headGrp.add(headMesh);

      // Distinct hat/visor per NPC
      if (npc.hatStyle === 'cap') {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.11, 0.34), coatMat);
        cap.position.set(0, 0.14, 0.04);
        headGrp.add(cap);
      } else if (npc.hatStyle === 'visor') {
        const helm = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.22, 0.30), coatMat);
        helm.position.set(0, 0.06, 0);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.09, 0.08), accentMat);
        visor.position.set(0, 0.03, 0.14);
        headGrp.add(helm, visor);
      } else if (npc.hatStyle === 'hood') {
        const hood = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.31, 0.32), coatMat);
        hood.position.set(0, 0.04, -0.03);
        headGrp.add(hood);
      } else if (npc.hatStyle === 'archivist') {
        const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.34, 0.35), coatMat);
        cowl.position.set(0, 0.05, -0.02);
        const optic = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.08), accentMat);
        optic.position.set(0, 0.03, 0.16);
        headGrp.add(cowl, optic);
      } else if (npc.hatStyle === 'beret') {
        const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.08, 10), accentMat);
        beret.position.set(0.03, 0.16, 0);
        headGrp.add(beret);
      } else {
        const hair = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.29), new THREE.MeshStandardMaterial({ color: '#2b323d', roughness: 0.5 }));
        hair.position.set(0, 0.13, -0.01);
        headGrp.add(hair);
      }
      grp.add(headGrp);

      // Floating faction diamond beacon + subtle floor interact ring
      const markerMat = new THREE.MeshBasicMaterial({ color: npc.accentColor });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.set(0, 1.88, 0);
      grp.add(marker);

      const ringMat = new THREE.MeshBasicMaterial({
        color: npc.accentColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.52
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(0, 0.04, 0);
      grp.add(ring);

      const wp = g2w(npc.x, npc.y, npc.z);
      grp.position.set(wp.x, wp.y, wp.z);
      grp.rotation.y = npc.facing;
      this.root.add(grp);

      this.npcVisuals.push({ def: npc, group: grp, head: headGrp, marker, ring, phase: idx * 1.1 });
    });
  }

  // ============================================================================
  // 3.3 — WALL POWER-ROUTING PANELS, EXPOSED CONDUITS, ROOFTOP LIFT & FIXER VAULT
  // ============================================================================
  private buildWiringPanelsAndDevices(): void {
    const panelBodyGeo = new THREE.BoxGeometry(0.68, 0.92, 0.34);
    const ledGeo = new THREE.BoxGeometry(0.38, 0.16, 0.08);
    const sparkGeo = new THREE.OctahedronGeometry(0.14, 0);
    const ringGeo = new THREE.RingGeometry(0.38, 0.52, 18);

    WIRING_PANELS.forEach(p => {
      const grp = new THREE.Group();
      const wp = g2w(p.x, p.y, p.z);
      grp.position.set(wp.x, wp.y, wp.z);

      // Heavy industrial junction cabinet on sturdy pedestal
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), this.mats.dark_steel);
      post.position.set(0, 0.36, 0);
      const box = new THREE.Mesh(panelBodyGeo, this.mats.rust_steel);
      box.position.set(0, 1.05, 0);
      box.castShadow = true;
      grp.add(post, box);

      // Glowing status LED screen
      const statusLed = new THREE.Mesh(ledGeo, this.matLedLocked);
      statusLed.position.set(0, 1.22, 0.18);
      grp.add(statusLed);

      // Exposed flickering spark crystal above unhacked panel
      const spark = new THREE.Mesh(sparkGeo, this.mats.amber);
      spark.position.set(0, 1.66, 0);
      grp.add(spark);

      // Physical 3D traced conduit cables linking this junction box to its target mechanism!
      const conduitMat = new THREE.MeshBasicMaterial({ color: '#ff5d42' });
      for (let i = 0; i < p.wirePath.length - 1; i++) {
        const a = g2w(p.wirePath[i].x, p.wirePath[i].y, p.wirePath[i].z ?? 0);
        const b = g2w(p.wirePath[i + 1].x, p.wirePath[i + 1].y, p.wirePath[i + 1].z ?? 0);
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.05) continue;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, len + 0.12), conduitMat);
        seg.position.set((a.x + b.x) * 0.5, 0.055, (a.z + b.z) * 0.5);
        seg.rotation.y = Math.atan2(dx, dz);
        this.root.add(seg);
      }

      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: '#f5b942', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.set(0, 0.04, 0.35);
      grp.add(ring);

      this.root.add(grp);
      this.panelVisuals.push({ def: p, group: grp, statusLed, spark, conduitMat, ring });
    });

    // --- HYDRAULIC ROOFTOP LIFT AT SLEEP PODS (x=6.5, y=5.5, z=0..2) ---
    const liftRoot = new THREE.Group();
    const lwp = g2w(ROOFTOP_LIFT.x, ROOFTOP_LIFT.y, 0);
    liftRoot.position.set(lwp.x, lwp.y, lwp.z);

    // Twin steel vertical guide columns spanning z=0 -> z=2
    const railH = FLOOR_H * 2.25;
    const railGeo = new THREE.BoxGeometry(0.14, railH, 0.14);
    const railL = new THREE.Mesh(railGeo, this.mats.dark_steel);
    railL.position.set(-0.78, railH * 0.5, -0.78);
    const railR = new THREE.Mesh(railGeo, this.mats.dark_steel);
    railR.position.set(0.78, railH * 0.5, -0.78);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.16, 0.18), this.mats.ochre);
    topBar.position.set(0, railH, -0.78);
    liftRoot.add(railL, railR, topBar);

    // Moving lift carriage platform
    this.liftCarriage = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 1.58), this.mats.grate);
    deck.position.set(0, 0.07, 0);
    this.liftGlowMat = new THREE.MeshBasicMaterial({ color: '#ff5c4a' });
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.06, 1.64), this.liftGlowMat);
    trim.position.set(0, 0.14, 0);
    this.liftCarriage.add(deck, trim);
    liftRoot.add(this.liftCarriage);
    this.root.add(liftRoot);

    // --- SECRET BLACK-MARKET VAULT HATCH (Crossroads South Alley x=13.5, y=12.85) ---
    const vaultRoot = new THREE.Group();
    const vwp = g2w(13.5, 12.85, 0);
    vaultRoot.position.set(vwp.x, vwp.y, vwp.z);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 1.45), this.mats.dark_steel);
    frame.position.set(0, 0.07, 0);
    vaultRoot.add(frame);

    this.vaultPortal = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.08, 1.15),
      new THREE.MeshBasicMaterial({ color: '#5ceef7', transparent: true, opacity: 0.72 })
    );
    this.vaultPortal.position.set(0, 0.12, 0);
    this.vaultPortal.visible = false;
    vaultRoot.add(this.vaultPortal);

    this.vaultBars = new THREE.Group();
    const barMat = new THREE.MeshBasicMaterial({ color: '#ff4848' });
    for (let i = -1; i <= 1; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.09), barMat);
      b.position.set(0, 0.18, i * 0.34);
      this.vaultBars.add(b);
    }
    vaultRoot.add(this.vaultBars);
    this.root.add(vaultRoot);
  }

  // ============================================================================
  // 3.4 — PHYSICAL SALVAGE TRANSPONDER CRATE BEACON
  // ============================================================================
  private buildSalvagePod(): void {
    this.salvagePod = new THREE.Group();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.76), this.mats.ochre);
    crate.position.y = 0.42;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.8), this.mats.cyan);
    band.position.y = 0.42;
    this.salvageRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.05, 8, 22),
      new THREE.MeshBasicMaterial({ color: '#f5b942' })
    );
    this.salvageRing.rotation.x = Math.PI * 0.5;
    this.salvageRing.position.y = 0.16;
    this.salvagePod.add(crate, band, this.salvageRing);
    this.salvagePod.visible = false;
    this.root.add(this.salvagePod);
  }

  // ============================================================================
  // PER-FRAME LIVING CITY SIMULATION
  // ============================================================================
  update(s: LivingCitySync): void {
    const { dt, t, playerX, playerY, playerZ, solvedPanels, liftLevel, salvagePos } = s;

    // 1. Update Street Hover-Bikes & Bluffs Hover-Cars with smart crosswalk/player braking
    for (const v of this.traffic) {
      const gx = v.axis === 'x' ? v.pos : v.laneFixed;
      const gy = v.axis === 'y' ? v.pos : v.laneFixed;

      // Distance culling outside streamed area
      const distPlayer = Math.hypot(gx - playerX, gy - playerY);
      const active = distPlayer < 36;
      v.group.visible = active;

      // Check if player is in front of vehicle along its lane (crosswalk yielding!)
      let mustYield = false;
      if (playerZ < 0.5) {
        const ahead = v.axis === 'x' ? (playerX - gx) * v.dir : (playerY - gy) * v.dir;
        const lateral = v.axis === 'x' ? Math.abs(playerY - gy) : Math.abs(playerX - gx);
        if (ahead > -0.35 && ahead < 3.4 && lateral < 1.35) {
          mustYield = true;
        }
      }

      // Brief polite pause at main crosswalk intersections when player is nearby
      if (!mustYield && v.crosswalkWait > 0) {
        v.crosswalkWait -= dt;
        mustYield = true;
      } else if (!mustYield && distPlayer < 14) {
        for (const cw of v.crosswalkStops) {
          if (Math.abs(v.pos - cw) < 0.25 && Math.sin(t * 0.5 + v.phase) > 0.85) {
            v.crosswalkWait = 1.6;
            mustYield = true;
          }
        }
      }

      const targetSpeed = mustYield ? 0 : v.baseSpeed;
      v.curSpeed += (targetSpeed - v.curSpeed) * Math.min(1, dt * 7.5);
      v.pos += v.curSpeed * v.dir * dt;
      if (v.dir > 0 && v.pos > v.maxCoord) v.pos = v.minCoord;
      if (v.dir < 0 && v.pos < v.minCoord) v.pos = v.maxCoord;

      v.brakeLights.material = mustYield ? this.matBrakeOn : this.matBrakeOff;

      if (active) {
        const nx = v.axis === 'x' ? v.pos : v.laneFixed;
        const ny = v.axis === 'y' ? v.pos : v.laneFixed;
        const wp = g2w(nx, ny, 0);
        const hoverBob = Math.sin(t * 4.2 + v.phase) * 0.045;
        v.group.position.set(wp.x, wp.y + 0.14 + hoverBob, wp.z);
        if (v.axis === 'x') {
          v.group.rotation.y = v.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else {
          v.group.rotation.y = v.dir > 0 ? 0 : Math.PI;
        }
      }
    }

    // 2. Update Harbor Canal Tugboats & Cargo Barges
    for (const b of this.boats) {
      b.x += b.speed * b.dir * dt;
      if (b.dir > 0 && b.x > b.maxX) b.dir = -1;
      if (b.dir < 0 && b.x < b.minX) b.dir = 1;

      const dist = Math.hypot(b.x - playerX, b.y - playerY);
      b.group.visible = dist < 40;
      if (b.group.visible) {
        const wp = g2w(b.x, b.y, 0);
        const bob = Math.sin(t * 2.1 + b.phase) * 0.07;
        const roll = Math.sin(t * 1.5 + b.phase) * 0.04;
        b.group.position.set(wp.x, wp.y - 0.16 + bob, wp.z);
        b.group.rotation.y = b.dir > 0 ? 0 : Math.PI;
        b.group.rotation.z = roll;
        b.wake.scale.x = 0.85 + Math.sin(t * 6 + b.phase) * 0.15;
        b.beacon.scale.setScalar(0.85 + Math.sin(t * 5 + b.phase) * 0.22);
      }
    }

    // 3. Animate Named 3D NPCs (idle breathing + head look toward nearby player)
    for (const nv of this.npcVisuals) {
      const dist = Math.hypot(nv.def.x - playerX, nv.def.y - playerY);
      nv.group.visible = dist < 34;
      if (!nv.group.visible) continue;

      nv.marker.position.y = 1.88 + Math.sin(t * 3.0 + nv.phase) * 0.08;
      nv.marker.rotation.y = t * 1.8 + nv.phase;
      const pulse = 0.94 + Math.sin(t * 3.2 + nv.phase) * 0.06;
      nv.ring.scale.set(pulse, pulse, 1);

      if (dist < 4.2) {
        const dx = (playerX - nv.def.x);
        const dy = (playerY - nv.def.y);
        const worldAngle = Math.atan2(dx, dy);
        let rel = worldAngle - nv.def.facing;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        rel = Math.max(-0.9, Math.min(0.9, rel));
        nv.head.rotation.y += (rel - nv.head.rotation.y) * Math.min(1, dt * 6);
      } else {
        nv.head.rotation.y += (Math.sin(t * 0.9 + nv.phase) * 0.25 - nv.head.rotation.y) * Math.min(1, dt * 4);
      }
    }

    // 4. Update Wall Power-Routing Panels, Rooftop Lift & Black-Market Vault Hatch
    for (const pv of this.panelVisuals) {
      const solved = solvedPanels.has(pv.def.id);
      pv.statusLed.material = solved ? this.matLedSolved : this.matLedLocked;
      pv.spark.visible = !solved;
      if (!solved) {
        pv.spark.rotation.y = t * 5.2;
        pv.spark.scale.setScalar(0.75 + Math.abs(Math.sin(t * 9.0)) * 0.55);
      }
      pv.conduitMat.color.set(solved ? '#5ceef7' : (Math.sin(t * 6.0) > 0 ? '#ff6448' : '#b83824'));
      const rMat = pv.ring.material as THREE.MeshBasicMaterial;
      rMat.color.set(solved ? '#5ceef7' : '#f5b942');
    }

    // Rooftop Lift carriage height & power glow
    const liftPowered = solvedPanels.has(ROOFTOP_LIFT.panelId);
    this.liftGlowMat.color.set(liftPowered ? '#5ceef7' : '#ff5252');
    this.liftCarriage.position.y = liftLevel * FLOOR_H;

    // Secret Black-Market Vault Hatch open/locked visuals
    const vaultOpen = solvedPanels.has('panel_black_market');
    this.vaultBars.visible = !vaultOpen;
    this.vaultPortal.visible = vaultOpen;
    if (vaultOpen) {
      (this.vaultPortal.material as THREE.MeshBasicMaterial).opacity = 0.58 + Math.sin(t * 3.8) * 0.22;
    }

    // 5. Update Active Salvage Recovery Beacon Pod
    if (salvagePos) {
      this.salvagePod.visible = true;
      const wp = g2w(salvagePos.x, salvagePos.y, salvagePos.z);
      this.salvagePod.position.set(wp.x, wp.y + Math.sin(t * 3.0) * 0.1, wp.z);
      this.salvagePod.rotation.y = t * 1.4;
      const sp = 0.9 + Math.sin(t * 4.5) * 0.12;
      this.salvageRing.scale.set(sp, sp, 1);
    } else {
      this.salvagePod.visible = false;
    }
  }
}
