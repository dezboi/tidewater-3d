import * as THREE from 'three';
import { CHUNK_SIZE, type GroundType } from '../schema/BlockChunk';
import { getGroundAt, type CompiledChunk, type LoadedWorld } from './WorldLoader';
import { ARTIFACTS, BLUEPRINTS, INTERIOR_DOORS, ORES, type InteriorId } from '../game/GameData';
import { createMaterialLibrary, type MaterialSet } from './MaterialLibrary';
import {
  buildBluffsHoverCar,
  buildNomadShuttle,
  buildRustRunnerBike,
  buildStriderHoverBike,
  buildVanguardStarship,
  type VehicleRig
} from './VehicleBuilder';
import { AtmosphereFX, createBloomSprite } from './AtmosphereFX';
import { PlayerAnimator, type PlayerAnimMode } from './PlayerAnimator';
import { InteriorSceneManager, type InteriorBlueprint } from './InteriorScene';
import { LivingCity3D } from './LivingCity3D';
import { CombatSystem3D } from './CombatSystem3D';

export const TILE = 2.0;
export const FLOOR_H = 1.9;
export type LightingMood = 'day' | 'dusk' | 'rain';

interface CutawayEntry {
  mesh: THREE.Mesh;
  baseMat: THREE.Material;
  fadeMat: THREE.MeshStandardMaterial;
  worldPos: THREE.Vector3;
  faded: boolean;
}

interface ConsoleBlink {
  screen: THREE.Mesh;
  ledA: THREE.Mesh;
  ledB: THREE.Mesh;
  phase: number;
}

interface MountedChunk {
  key: string;
  group: THREE.Group;
  gridLine: THREE.Line;
  inkLines: THREE.Object3D[];
  lights: THREE.PointLight[];
  bloomSprites: { sprite: THREE.Sprite; baseOpacity: number }[];
  radars: THREE.Object3D[];
  fans: THREE.Object3D[];
  boats: THREE.Object3D[];
  hoverCars: THREE.Object3D[];
  craneBooms: THREE.Object3D[];
  consoles: ConsoleBlink[];
  cutaways: CutawayEntry[];
  disposables: { dispose(): void }[];
}

export class ThreeScene {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  world: LoadedWorld;
  interiors!: InteriorSceneManager;

  camState = {
    azimuth: Math.PI * 0.25,
    targetAzimuth: Math.PI * 0.25,
    elevation: Math.atan(1 / Math.sqrt(2)),
    zoom: 1.0,
    target: new THREE.Vector3()
  };

  streamRadius = 2;
  cutawayEnabled = true;
  inkOutlinesEnabled = true;
  bloomEnabled = true;

  private mood: LightingMood = 'dusk';
  private chunkGridVisible = false;
  private frustum = 19.5;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private mats: MaterialSet;
  private fadeSlumsMat: THREE.MeshStandardMaterial;
  private fadeBluffsMat: THREE.MeshStandardMaterial;
  private ledGreenMat: THREE.MeshBasicMaterial;
  private ledRedMat: THREE.MeshBasicMaterial;
  private screenPulseMats: THREE.MeshStandardMaterial[];
  private container: HTMLElement;
  private geos!: Record<string, THREE.BufferGeometry>;
  private edgeBoxGeo!: THREE.EdgesGeometry;
  private atmosphere: AtmosphereFX;
  private exteriorGroup = new THREE.Group();
  private doorMarkers = new Map<string, THREE.Mesh>();
  livingCity!: LivingCity3D;
  combat!: CombatSystem3D;
  private aimRaycaster = new THREE.Raycaster();

  mountedChunks = new Map<string, MountedChunk>();
  private lastStreamCenter = '';

  private checkpointLaser: THREE.Mesh | null = null;
  private switchVisuals = new Map<string, { lever: THREE.Mesh; beacon: THREE.Mesh }>();
  private conduitMats = new Map<string, THREE.MeshStandardMaterial>();
  private oreVisuals = new Map<string, THREE.Group>();
  private artifactVisuals = new Map<string, THREE.Group>();
  private blueprintVisuals = new Map<string, THREE.Group>();
  private waypointMarker!: THREE.Group;
  private navArrowGroup!: THREE.Group;
  private navArrowMat!: THREE.MeshBasicMaterial;
  private navArrowSubMat!: THREE.MeshBasicMaterial;

  private playerGroup = new THREE.Group();
  private playerAnimator!: PlayerAnimator;
  private playerRing!: THREE.Mesh;
  private streetVehicleRigs: Record<string, VehicleRig> = {};
  private parkedVehicleGroup = new THREE.Group();
  private parkedVehicleRigs: Record<string, VehicleRig> = {};
  private padShipRigs: Record<string, VehicleRig> = {};
  private prevPlayerPos = new THREE.Vector3();
  private prevGridZ = 0;
  private prevYaw = 0;
  private bankAngle = 0;
  private steerSmooth = 0;
  private wheelSpin = 0;
  private trailTimer = 0;

  constructor(container: HTMLElement, world: LoadedWorld) {
    this.container = container;
    this.world = world;

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
    } catch {
      this.renderer = new THREE.WebGLRenderer({ antialias: false });
    }
    const initW = Math.max(1, container.clientWidth || window.innerWidth || 1280);
    const initH = Math.max(1, container.clientHeight || window.innerHeight || 720);
    this.renderer.setSize(initW, initH);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', e => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#111821');
    this.scene.fog = new THREE.FogExp2('#111821', 0.0068);
    this.scene.add(this.exteriorGroup);

    const aspect = initW / initH;
    const effFrustum = aspect < 1 ? this.frustum / Math.max(0.62, Math.sqrt(aspect)) : this.frustum;
    this.camera = new THREE.OrthographicCamera(
      -effFrustum * aspect * 0.5, effFrustum * aspect * 0.5,
      effFrustum * 0.5, -effFrustum * 0.5,
      -90, 200
    );

    this.hemiLight = new THREE.HemisphereLight('#88b8db', '#3c2e24', 0.74);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffd8ad', 1.82);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    const s = 32;
    this.sunLight.shadow.camera.left = -s;
    this.sunLight.shadow.camera.right = s;
    this.sunLight.shadow.camera.top = s;
    this.sunLight.shadow.camera.bottom = -s;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#4fc8e8', 0.52);
    this.rimLight.position.set(-24, 16, -20);
    this.scene.add(this.rimLight);

    this.mats = createMaterialLibrary();
    this.interiors = new InteriorSceneManager(this.mats);
    this.scene.add(this.interiors.root);
    this.livingCity = new LivingCity3D(this.mats);
    this.exteriorGroup.add(this.livingCity.root);
    this.combat = new CombatSystem3D(this.mats);
    this.exteriorGroup.add(this.combat.root);

    this.fadeSlumsMat = new THREE.MeshStandardMaterial({
      color: '#7b8b96', transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.3
    });
    this.fadeBluffsMat = new THREE.MeshStandardMaterial({
      color: '#b8d8e8', transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.3
    });
    this.ledGreenMat = new THREE.MeshBasicMaterial({ color: '#6eff9a' });
    this.ledRedMat = new THREE.MeshBasicMaterial({ color: '#ff5c5c' });
    this.screenPulseMats = [
      this.mats.cyan.clone(),
      this.mats.amber.clone(),
      this.mats.cyan.clone(),
      this.mats.amber.clone()
    ];

    this.initSharedGeometries();
    this.atmosphere = new AtmosphereFX(this.scene);
    this.buildGlobalEntities();

    window.addEventListener('resize', () => this.onResize());
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.onResize()).observe(container);
    }
  }

  gridToWorld(gx: number, gy: number, gz = 0): THREE.Vector3 {
    return new THREE.Vector3(gx * TILE, gz * FLOOR_H, gy * TILE);
  }

  screenToGrid(clientX: number, clientY: number, zPlane = 0): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.aimRaycaster.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(zPlane * FLOOR_H + 0.85));
    const hit = new THREE.Vector3();
    if (!this.aimRaycaster.ray.intersectPlane(plane, hit)) return null;
    return { x: hit.x / TILE + 0.5, y: hit.z / TILE + 0.5 };
  }

  /** Projects a 3D world-space position into viewport pixel coordinates using the active orthographic camera */
  projectWorldToScreen(worldPos: THREE.Vector3): { x: number; y: number; width: number; height: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth || 1280);
    const h = Math.max(1, rect.height || window.innerHeight || 720);
    const proj = worldPos.clone().project(this.camera);
    return {
      x: rect.left + (proj.x * 0.5 + 0.5) * w,
      y: rect.top + (-proj.y * 0.5 + 0.5) * h,
      width: w,
      height: h
    };
  }

  private onResize(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 720);
    const a = w / h;
    const effFrustum = a < 1 ? this.frustum / Math.max(0.62, Math.sqrt(a)) : this.frustum;
    this.camera.left = -effFrustum * a * 0.5;
    this.camera.right = effFrustum * a * 0.5;
    this.camera.top = effFrustum * 0.5;
    this.camera.bottom = -effFrustum * 0.5;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private initSharedGeometries(): void {
    const boxFull = new THREE.BoxGeometry(TILE - 0.1, FLOOR_H - 0.04, TILE - 0.1);
    this.edgeBoxGeo = new THREE.EdgesGeometry(boxFull);
    this.geos = {
      tile: new THREE.BoxGeometry(TILE - 0.02, 0.28, TILE - 0.02),
      water: new THREE.BoxGeometry(TILE, 0.95, TILE),
      pier: new THREE.BoxGeometry(0.92, 1.82, 0.56),
      strut: new THREE.BoxGeometry(0.14, 1.5, 0.14),
      pipeH: new THREE.BoxGeometry(TILE, 0.15, 0.15),
      boxFull,
      boxUtil: new THREE.BoxGeometry(TILE - 0.16, FLOOR_H * 0.72, TILE - 0.16),
      plat: new THREE.BoxGeometry(TILE - 0.04, 0.15, TILE - 0.04),
      consoleBox: new THREE.BoxGeometry(0.52, 0.68, 0.14),
      screen: new THREE.PlaneGeometry(0.38, 0.22),
      led: new THREE.BoxGeometry(0.055, 0.055, 0.04),
      acWall: new THREE.BoxGeometry(0.28, 0.42, 0.56),
      acBlade: new THREE.BoxGeometry(0.03, 0.24, 0.05),
      acRoof: new THREE.BoxGeometry(0.84, 0.4, 0.7),
      winBand: new THREE.BoxGeometry(TILE - 0.04, FLOOR_H * 0.54, TILE - 0.04),
      trimBand: new THREE.BoxGeometry(TILE - 0.04, 0.07, TILE - 0.04),
      lampPole: new THREE.CylinderGeometry(0.05, 0.07, 2.2, 7),
      lampBulb: new THREE.SphereGeometry(0.11, 8, 8),
      fuelTank: new THREE.CylinderGeometry(0.62, 0.62, 2.4, 14)
    };
  }

  // --- O(1) CHUNK STREAMING ---
  updateStreamedChunks(playerGx: number, playerGy: number): { mounted: number; total: number } {
    const pBx = Math.floor(playerGx / CHUNK_SIZE);
    const pBy = Math.floor(playerGy / CHUNK_SIZE);
    const centerKey = `${pBx},${pBy},${this.streamRadius}`;
    if (centerKey === this.lastStreamCenter) {
      return { mounted: this.mountedChunks.size, total: this.world.chunks.length };
    }
    this.lastStreamCenter = centerKey;

    const desired = new Set<string>();
    for (const [key, cc] of this.world.chunkMap) {
      if (Math.abs(cc.chunk.bx - pBx) <= this.streamRadius && Math.abs(cc.chunk.by - pBy) <= this.streamRadius) {
        desired.add(key);
      }
    }

    for (const [key, handle] of this.mountedChunks) {
      if (!desired.has(key)) {
        this.exteriorGroup.remove(handle.group);
        this.exteriorGroup.remove(handle.gridLine);
        for (const d of handle.disposables) d.dispose();
        this.mountedChunks.delete(key);
      }
    }

    for (const key of desired) {
      if (!this.mountedChunks.has(key)) {
        const cc = this.world.chunkMap.get(key);
        if (cc) this.mountedChunks.set(key, this.mountChunk(cc));
      }
    }
    return { mounted: this.mountedChunks.size, total: this.world.chunks.length };
  }

  private mountChunk(cc: CompiledChunk): MountedChunk {
    const group = new THREE.Group();
    const disposables: { dispose(): void }[] = [];
    const inkLines: THREE.Object3D[] = [];
    const lights: THREE.PointLight[] = [];
    const bloomSprites: { sprite: THREE.Sprite; baseOpacity: number }[] = [];
    const radars: THREE.Object3D[] = [];
    const fans: THREE.Object3D[] = [];
    const boats: THREE.Object3D[] = [];
    const hoverCars: THREE.Object3D[] = [];
    const craneBooms: THREE.Object3D[] = [];
    const consoles: ConsoleBlink[] = [];
    const cutaways: CutawayEntry[] = [];
    const dummy = new THREE.Object3D();

    const addBloom = (tex: THREE.Texture, pos: THREE.Vector3, sx: number, sy: number, opacity: number) => {
      const sp = createBloomSprite(tex, sx, sy, opacity);
      sp.position.copy(pos);
      sp.visible = this.bloomEnabled;
      group.add(sp);
      bloomSprites.push({ sprite: sp, baseOpacity: opacity });
      disposables.push(sp.material);
    };

    // === 1. INSTANCED GROUND TILES ===
    const groundBuckets = new Map<GroundType, { x: number; y: number; rotY: number }[]>();
    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const gt = cc.ground[ly][lx];
        const gx = cc.ox + lx, gy = cc.oy + ly;
        let rotY = 0;
        if (gt === 'road' || gt === 'road_bluffs') {
          const hasN = getGroundAt(this.world, gx, gy - 1);
          const hasS = getGroundAt(this.world, gx, gy + 1);
          const isNS = (hasN === 'road' || hasN === 'road_bluffs' || hasN === 'crosswalk' || hasN === 'crosswalk_bluffs') &&
                       (hasS === 'road' || hasS === 'road_bluffs' || hasS === 'crosswalk' || hasS === 'crosswalk_bluffs');
          if (!isNS) rotY = Math.PI * 0.5;
        }
        let arr = groundBuckets.get(gt);
        if (!arr) { arr = []; groundBuckets.set(gt, arr); }
        arr.push({ x: gx, y: gy, rotY });
      }
    }

    for (const [gt, list] of groundBuckets) {
      const geo = gt === 'water' ? this.geos.water : this.geos.tile;
      const mat = this.mats[gt] ?? this.mats.concrete;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.receiveShadow = true;
      list.forEach((item, i) => {
        const wp = this.gridToWorld(item.x, item.y, 0);
        dummy.position.set(wp.x, gt === 'water' ? -0.78 : -0.14, wp.z);
        dummy.rotation.set(0, item.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      group.add(im);
      disposables.push(im);
    }

    // === 2. INSTANCED SUB-DECK FOUNDATION, PIERS & STEEL CROSS-TRUSSES ===
    const chunkCenter = this.gridToWorld(cc.ox + CHUNK_SIZE * 0.5 - 0.5, cc.oy + CHUNK_SIZE * 0.5 - 0.5, 0);
    const footerGeo = new THREE.BoxGeometry(CHUNK_SIZE * TILE, 0.46, CHUNK_SIZE * TILE);
    const footer = new THREE.Mesh(footerGeo, this.mats.concrete);
    footer.position.set(chunkCenter.x, -1.85, chunkCenter.z);
    group.add(footer); disposables.push(footerGeo);

    const pierTr: { p: THREE.Vector3; rotY: number }[] = [];
    const strutTr: { p: THREE.Vector3; rx: number; rz: number }[] = [];
    const pipeTr: { p: THREE.Vector3; rotY: number }[] = [];
    const hasN = this.world.chunkMap.has(`${cc.chunk.bx},${cc.chunk.by - 1}`);
    const hasS = this.world.chunkMap.has(`${cc.chunk.bx},${cc.chunk.by + 1}`);
    const hasW = this.world.chunkMap.has(`${cc.chunk.bx - 1},${cc.chunk.by}`);
    const hasE = this.world.chunkMap.has(`${cc.chunk.bx + 1},${cc.chunk.by}`);

    for (let i = 0; i < CHUNK_SIZE; i++) {
      if (!hasS && cc.ground[CHUNK_SIZE - 1][i] !== 'water') {
        const wp = this.gridToWorld(cc.ox + i, cc.oy + CHUNK_SIZE - 1, 0), zE = wp.z + TILE * 0.48;
        if (i === 0 || i === CHUNK_SIZE - 1) pierTr.push({ p: new THREE.Vector3(wp.x, -1.1, zE), rotY: 0 });
        else { strutTr.push({ p: new THREE.Vector3(wp.x, -0.96, zE), rx: 0, rz: 0.58 }, { p: new THREE.Vector3(wp.x, -0.96, zE), rx: 0, rz: -0.58 }); pipeTr.push({ p: new THREE.Vector3(wp.x, -0.82, zE - 0.14), rotY: 0 }); }
      }
      if (!hasN && cc.ground[0][i] !== 'water') {
        const wp = this.gridToWorld(cc.ox + i, cc.oy, 0), zE = wp.z - TILE * 0.48;
        if (i === 0 || i === CHUNK_SIZE - 1) pierTr.push({ p: new THREE.Vector3(wp.x, -1.1, zE), rotY: 0 });
        else { strutTr.push({ p: new THREE.Vector3(wp.x, -0.96, zE), rx: 0, rz: 0.58 }, { p: new THREE.Vector3(wp.x, -0.96, zE), rx: 0, rz: -0.58 }); pipeTr.push({ p: new THREE.Vector3(wp.x, -0.82, zE + 0.14), rotY: 0 }); }
      }
      if (!hasE && cc.ground[i][CHUNK_SIZE - 1] !== 'water') {
        const wp = this.gridToWorld(cc.ox + CHUNK_SIZE - 1, cc.oy + i, 0), xE = wp.x + TILE * 0.48;
        if (i === 0 || i === CHUNK_SIZE - 1) pierTr.push({ p: new THREE.Vector3(xE, -1.1, wp.z), rotY: Math.PI * 0.5 });
        else { strutTr.push({ p: new THREE.Vector3(xE, -0.96, wp.z), rx: 0.58, rz: 0 }, { p: new THREE.Vector3(xE, -0.96, wp.z), rx: -0.58, rz: 0 }); pipeTr.push({ p: new THREE.Vector3(xE - 0.14, -0.82, wp.z), rotY: Math.PI * 0.5 }); }
      }
      if (!hasW && cc.ground[i][0] !== 'water') {
        const wp = this.gridToWorld(cc.ox, cc.oy + i, 0), xE = wp.x - TILE * 0.48;
        if (i === 0 || i === CHUNK_SIZE - 1) pierTr.push({ p: new THREE.Vector3(xE, -1.1, wp.z), rotY: Math.PI * 0.5 });
        else { strutTr.push({ p: new THREE.Vector3(xE, -0.96, wp.z), rx: 0.58, rz: 0 }, { p: new THREE.Vector3(xE, -0.96, wp.z), rx: -0.58, rz: 0 }); pipeTr.push({ p: new THREE.Vector3(xE + 0.14, -0.82, wp.z), rotY: Math.PI * 0.5 }); }
      }
    }

    if (pierTr.length) {
      const im = new THREE.InstancedMesh(this.geos.pier, this.mats.concrete, pierTr.length);
      pierTr.forEach((tr, i) => { dummy.position.copy(tr.p); dummy.rotation.set(0, tr.rotY, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
      im.instanceMatrix.needsUpdate = true; group.add(im); disposables.push(im);
    }
    if (strutTr.length) {
      const im = new THREE.InstancedMesh(this.geos.strut, this.mats.rust_steel, strutTr.length);
      strutTr.forEach((tr, i) => { dummy.position.copy(tr.p); dummy.rotation.set(tr.rx, 0, tr.rz); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
      im.instanceMatrix.needsUpdate = true; group.add(im); disposables.push(im);
    }
    if (pipeTr.length) {
      const im = new THREE.InstancedMesh(this.geos.pipeH, this.mats.pipe, pipeTr.length);
      pipeTr.forEach((tr, i) => { dummy.position.copy(tr.p); dummy.rotation.set(0, tr.rotY, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
      im.instanceMatrix.needsUpdate = true; group.add(im); disposables.push(im);
    }

    if (cc.chunk.id === 'vespera_spaceport_east') {
      const padC = this.gridToWorld(cc.ox + 2.5, cc.oy + 3.5, 0.02);
      const rGeo = new THREE.RingGeometry(4.2, 4.65, 36);
      const iGeo = new THREE.RingGeometry(2.9, 3.15, 32);
      const r = new THREE.Mesh(rGeo, new THREE.MeshBasicMaterial({ color: '#5ceef7', side: THREE.DoubleSide }));
      r.rotation.x = -Math.PI * 0.5; r.position.copy(padC);
      const inn = new THREE.Mesh(iGeo, new THREE.MeshBasicMaterial({ color: '#f5be62', side: THREE.DoubleSide }));
      inn.rotation.x = -Math.PI * 0.5; inn.position.copy(padC);
      group.add(r, inn); disposables.push(rGeo, iGeo);
    }

    // === 3. STRUCTURES (z=0 Instanced; z>=1 Cutaway-Capable + Ink Edge Outlines!) ===
    const groundBodies = new Map<string, { pos: THREE.Vector3; isUtil: boolean }[]>();

    for (const s of cc.structures) {
      const isUtil = s.style === 'utility';
      const isBluffs = s.style.startsWith('bluffs') || s.style === 'spaceport_tower';
      const h = isUtil ? FLOOR_H * 0.72 : FLOOR_H;
      const wp = this.gridToWorld(s.x, s.y, s.z);
      const center = new THREE.Vector3(wp.x, wp.y + h * 0.5, wp.z);
      const bKey = s.style === 'bluffs_glass' ? 'bluffs_white' : s.style;
      const baseMat = (this.mats[bKey as keyof MaterialSet] as THREE.Material) ?? this.mats.container_rust;

      if (s.z === 0) {
        let arr = groundBodies.get(bKey);
        if (!arr) { arr = []; groundBodies.set(bKey, arr); }
        arr.push({ pos: center, isUtil });
      } else {
        // Upper-tier (z >= 1) structures get individual cutaway handles using shared fade materials
        const mesh = new THREE.Mesh(this.geos.boxFull, baseMat);
        mesh.position.copy(center); mesh.castShadow = true; mesh.receiveShadow = true;
        group.add(mesh);
        cutaways.push({
          mesh,
          baseMat,
          fadeMat: isBluffs ? this.fadeBluffsMat : this.fadeSlumsMat,
          worldPos: center,
          faded: false
        });
      }

      // Crisp Ink Edge Outlines (toggleable [O]!)
      if (!isUtil && s.style !== 'basalt') {
        const edge = new THREE.LineSegments(this.edgeBoxGeo, this.mats.ink_edge);
        edge.position.copy(center);
        edge.visible = this.inkOutlinesEnabled;
        group.add(edge);
        inkLines.push(edge);
      }

      // Architectural face details: Bluffs curtain-wall windows OR Slums flickering consoles + spinning AC fans
      if (isBluffs) {
        const winBand = new THREE.Mesh(this.geos.winBand, this.mats.bluffs_glass);
        winBand.position.set(center.x, center.y + 0.04, center.z);
        const trim = new THREE.Mesh(this.geos.trimBand, this.mats.cyan);
        trim.position.set(center.x, center.y + h * 0.44, center.z);
        group.add(winBand, trim);
      } else if (s.style !== 'basalt') {
        // Animated flickering wall console + blinking green/red LEDs (shared materials for fast GPU boot!)
        const cBox = new THREE.Mesh(this.geos.consoleBox, this.mats.dark_steel);
        cBox.position.set(center.x + 0.42, center.y - 0.08, center.z + TILE * 0.5 - 0.02);
        const scrMat = this.screenPulseMats[Math.abs(s.x + s.y + s.z) % this.screenPulseMats.length];
        const scr = new THREE.Mesh(this.geos.screen, scrMat);
        scr.position.set(center.x + 0.42, center.y + 0.04, center.z + TILE * 0.5 + 0.06);
        const ledA = new THREE.Mesh(this.geos.led, this.ledGreenMat);
        ledA.position.set(center.x + 0.28, center.y - 0.22, center.z + TILE * 0.5 + 0.06);
        const ledB = new THREE.Mesh(this.geos.led, this.ledRedMat);
        ledB.position.set(center.x + 0.54, center.y - 0.22, center.z + TILE * 0.5 + 0.06);
        group.add(cBox, scr, ledA, ledB);
        consoles.push({ screen: scr, ledA, ledB, phase: s.x * 2.1 + s.y * 1.7 + s.z * 4.3 });

        if (s.door || s.garage) {
          const dw = s.garage ? 1.32 : 0.66;
          const doorGeo = new THREE.BoxGeometry(dw, 1.2, 0.08);
          const door = new THREE.Mesh(doorGeo, this.mats.dark_steel);
          door.position.set(center.x + (s.garage ? 0 : -0.35), center.y - 0.28, center.z + TILE * 0.5 - 0.02);
          const stripGeo = new THREE.BoxGeometry(dw + 0.08, 0.08, 0.1);
          const strip = new THREE.Mesh(stripGeo, s.garage ? this.mats.amber : this.mats.cyan);
          strip.position.set(center.x + (s.garage ? 0 : -0.35), center.y + 0.48, center.z + TILE * 0.5 + 0.02);
          group.add(door, strip);
          disposables.push(doorGeo, stripGeo);
          addBloom(s.garage ? this.mats.glowAmberTex : this.mats.glowCyanTex, new THREE.Vector3(center.x + (s.garage ? 0 : -0.35), center.y + 0.48, center.z + TILE * 0.5 + 0.18), 1.8, 0.9, 0.45);
        }
        if (s.ac) {
          const ac = new THREE.Mesh(this.geos.acWall, this.mats.ac_body);
          ac.position.set(center.x + TILE * 0.5 + 0.08, center.y + 0.34, center.z - 0.28);
          const blade = new THREE.Mesh(this.geos.acBlade, this.mats.pipe);
          blade.position.set(center.x + TILE * 0.5 + 0.24, center.y + 0.34, center.z - 0.28);
          group.add(ac, blade);
          fans.push(blade);
        }
      }

      if (s.sign) {
        const sGeo = new THREE.BoxGeometry(1.65, 0.38, 0.09);
        const sm = new THREE.Mesh(sGeo, this.mats.getSignMat(s.sign, isBluffs));
        sm.position.set(center.x, center.y + 0.62, center.z + TILE * 0.5 + 0.08);
        group.add(sm); disposables.push(sGeo);
        addBloom(this.mats.glowCyanTex, new THREE.Vector3(center.x, center.y + 0.62, center.z + TILE * 0.5 + 0.22), 2.8, 1.3, 0.42);
      }

      if (s.roofProp === 'ac' || s.roofProp === 'ac_dish') {
        const rac = new THREE.Mesh(this.geos.acRoof, this.mats.ac_body);
        rac.position.set(center.x - 0.2, center.y + h * 0.5 + 0.2, center.z - 0.1); rac.castShadow = true;
        group.add(rac);
      }
      if (s.roofProp === 'solar') {
        const solGeo = new THREE.BoxGeometry(1.3, 0.06, 1.05);
        const sol = new THREE.Mesh(solGeo, this.mats.solar);
        sol.position.set(center.x, center.y + h * 0.5 + 0.16, center.z); sol.rotation.x = 0.22;
        group.add(sol); disposables.push(solGeo);
      }
      if (s.roofProp === 'garden') {
        const trGeo = new THREE.CylinderGeometry(0.07, 0.1, 0.55, 7);
        const crGeo = new THREE.DodecahedronGeometry(0.45, 1);
        const trunk = new THREE.Mesh(trGeo, this.mats.bark); trunk.position.set(center.x, center.y + h * 0.5 + 0.32, center.z);
        const crown = new THREE.Mesh(crGeo, this.mats.leaf); crown.position.set(center.x, center.y + h * 0.5 + 0.78, center.z); crown.castShadow = true;
        group.add(trunk, crown); disposables.push(trGeo, crGeo);
      }
      if (s.roofProp === 'radar') {
        const rGrp = new THREE.Group();
        const mastGeo = new THREE.CylinderGeometry(0.08, 0.12, 1.2, 8);
        const dishGeo = new THREE.BoxGeometry(1.65, 0.42, 0.12);
        const mast = new THREE.Mesh(mastGeo, this.mats.dark_steel); mast.position.y = 0.6;
        const dish = new THREE.Mesh(dishGeo, this.mats.bluffs_white); dish.position.y = 1.25;
        const tip = new THREE.Mesh(this.geos.lampBulb, this.mats.cyan); tip.position.y = 1.65;
        rGrp.add(mast, dish, tip); rGrp.position.set(center.x, center.y + h * 0.5, center.z);
        group.add(rGrp); radars.push(rGrp); disposables.push(mastGeo, dishGeo);
        addBloom(this.mats.glowCyanTex, new THREE.Vector3(center.x, center.y + h * 0.5 + 1.65, center.z), 1.8, 1.8, 0.55);
      }
    }

    for (const [style, list] of groundBodies) {
      const geo = list[0].isUtil ? this.geos.boxUtil : this.geos.boxFull;
      const mat = (this.mats[style as keyof MaterialSet] as THREE.Material) ?? this.mats.container_rust;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.castShadow = true; im.receiveShadow = true;
      list.forEach((item, i) => {
        dummy.position.copy(item.pos); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true; group.add(im); disposables.push(im);
    }

    // === 4. INSTANCED CATWALKS, SKYWALKS & STAIRS ===
    const metalPlats = cc.platforms.filter(p => p.style === 'metal' || p.style === 'roof');
    const glassPlats = cc.platforms.filter(p => p.style === 'glass');
    for (const [arr, mat] of [[metalPlats, this.mats.grate], [glassPlats, this.mats.bluffs_white]] as const) {
      if (!arr.length) continue;
      const im = new THREE.InstancedMesh(this.geos.plat, mat, arr.length);
      im.castShadow = true; im.receiveShadow = true;
      arr.forEach((p, i) => {
        const wp = this.gridToWorld(p.x, p.y, p.z);
        dummy.position.set(wp.x, wp.y - 0.08, wp.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true; group.add(im); disposables.push(im);
    }

    for (const st of cc.stairs) {
      const steps = 6, wp = this.gridToWorld(st.x, st.y, st.z);
      const tGeo = st.dir === 'E' || st.dir === 'W'
        ? new THREE.BoxGeometry(TILE / steps + 0.04, 0.14, TILE * 0.78)
        : new THREE.BoxGeometry(TILE * 0.78, 0.14, TILE / steps + 0.04);
      const im = new THREE.InstancedMesh(tGeo, st.style === 'glass' ? this.mats.bluffs_white : this.mats.grate, steps);
      im.castShadow = true; im.receiveShadow = true;
      for (let i = 0; i < steps; i++) {
        const frac = (i + 1) / steps;
        let ox = 0, oz = 0;
        if (st.dir === 'N') oz = TILE * 0.5 - frac * TILE;
        else if (st.dir === 'S') oz = -TILE * 0.5 + frac * TILE;
        else if (st.dir === 'E') ox = -TILE * 0.5 + frac * TILE;
        else ox = TILE * 0.5 - frac * TILE;
        dummy.position.set(wp.x + ox, wp.y + frac * FLOOR_H - 0.07, wp.z + oz);
        dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true; group.add(im); disposables.push(tGeo, im);
    }

    // === 5. BARRIERS, TERMINALS, SWITCHES, CONDUITS, ORES ===
    for (const b of cc.barriers) {
      const wp = this.gridToWorld(b.x, b.y, 0);
      const g = b.style === 'bluffs_wall' ? new THREE.BoxGeometry(TILE, 1.05, 0.42) : new THREE.BoxGeometry(0.28, 1.25, TILE);
      const m = new THREE.Mesh(g, b.style === 'bluffs_wall' ? this.mats.bluffs_white : this.mats.rust_steel);
      m.position.set(wp.x, b.style === 'bluffs_wall' ? 0.52 : 0.62, wp.z); m.castShadow = true;
      group.add(m); disposables.push(g);
    }

    for (const t of cc.terminals) {
      const wp = this.gridToWorld(t.x, t.y, t.z);
      const pedGeo = new THREE.BoxGeometry(0.54, 1.15, 0.44);
      const scrGeo = new THREE.BoxGeometry(0.42, 0.34, 0.48);
      const ped = new THREE.Mesh(pedGeo, t.theme === 'bluffs' ? this.mats.bluffs_white : this.mats.dark_steel);
      ped.position.set(wp.x, wp.y + 0.58, wp.z); ped.castShadow = true;
      const scr = new THREE.Mesh(scrGeo, this.mats.cyan); scr.position.set(wp.x, wp.y + 0.82, wp.z);
      group.add(ped, scr); disposables.push(pedGeo, scrGeo);
      addBloom(this.mats.glowCyanTex, new THREE.Vector3(wp.x, wp.y + 0.9, wp.z), 1.6, 1.6, 0.45);
    }

    for (const sw of cc.switches) {
      const wp = this.gridToWorld(sw.x, sw.y, sw.z);
      const bGeo = new THREE.BoxGeometry(0.38, 0.95, 0.24), lGeo = new THREE.BoxGeometry(0.08, 0.38, 0.08);
      const box = new THREE.Mesh(bGeo, this.mats.dark_steel); box.position.set(wp.x, wp.y + 0.48, wp.z);
      const lever = new THREE.Mesh(lGeo, this.mats.amber); lever.position.set(wp.x, wp.y + 0.65, wp.z + 0.14);
      const bMat = new THREE.MeshBasicMaterial({ color: sw.on ? '#6effb0' : '#ff6b4a' });
      const beacon = new THREE.Mesh(this.geos.lampBulb, bMat); beacon.position.set(wp.x, wp.y + 1.05, wp.z);
      group.add(box, lever, beacon);
      this.switchVisuals.set(sw.id, { lever, beacon });
      disposables.push(bGeo, lGeo, bMat);
    }

    for (const c of cc.conduits) {
      const pts = c.points.map(([gx, gy, gz]) => this.gridToWorld(gx, gy, gz));
      const tubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.065, 7, false);
      const mat = new THREE.MeshStandardMaterial({ color: '#6b4c39', emissive: '#000000', roughness: 0.55, metalness: 0.65 });
      group.add(new THREE.Mesh(tubeGeo, mat));
      this.conduitMats.set(c.switchId, mat);
      disposables.push(tubeGeo, mat);
    }

    for (const o of cc.oreNodes) {
      const oreDef = ORES.find(x => x.id === o.oreId) ?? ORES[0];
      const wp = this.gridToWorld(o.x, o.y, o.z);
      const grp = new THREE.Group();
      const rGeo = new THREE.DodecahedronGeometry(0.5, 0), cGeo = new THREE.OctahedronGeometry(0.28, 0);
      const cMat = new THREE.MeshStandardMaterial({ color: oreDef.color, emissive: oreDef.glow, emissiveIntensity: 0.9, roughness: 0.22 });
      const rock = new THREE.Mesh(rGeo, this.mats.basalt); rock.position.y = 0.3; rock.scale.set(1.2, 0.7, 1.1);
      const c1 = new THREE.Mesh(cGeo, cMat); c1.position.set(-0.15, 0.62, 0.08); c1.scale.set(0.65, 1.5, 0.65);
      const c2 = new THREE.Mesh(cGeo, cMat); c2.position.set(0.2, 0.54, -0.1); c2.scale.set(0.6, 1.3, 0.6); c2.rotation.z = -0.35;
      grp.add(rock, c1, c2); grp.position.copy(wp); group.add(grp);
      this.oreVisuals.set(o.id, grp);
      disposables.push(rGeo, cGeo, cMat);
    }

    // === 6. ENVIRONMENTAL PROPS WITH ADDITIVE STREETLAMP BLOOM ===
    for (const pr of cc.props) {
      const wp = this.gridToWorld(pr.x - 0.5, pr.y - 0.5, pr.z);
      if (pr.type === 'lamp') {
        const isB = pr.theme === 'bluffs';
        const pole = new THREE.Mesh(this.geos.lampPole, isB ? this.mats.bluffs_white : this.mats.dark_steel);
        pole.position.set(wp.x, 1.1, wp.z);
        const bulb = new THREE.Mesh(this.geos.lampBulb, isB ? this.mats.cyan : this.mats.amber);
        bulb.position.set(wp.x + 0.22, 2.15, wp.z);
        group.add(pole, bulb);
        addBloom(isB ? this.mats.glowCyanTex : this.mats.glowAmberTex, new THREE.Vector3(wp.x + 0.22, 2.15, wp.z), 2.3, 2.3, 0.55);
        if (lights.length < 2) {
          const pl = new THREE.PointLight(isB ? '#a6f2ff' : '#ffbd68', this.mood === 'rain' ? 3.2 : this.mood === 'day' ? 0.6 : 2.0, 9.0, 1.8);
          pl.position.set(wp.x + 0.22, 2.0, wp.z);
          group.add(pl); lights.push(pl);
        }
      } else if (pr.type === 'palm') {
        const trGeo = new THREE.CylinderGeometry(0.08, 0.14, 2.4, 7);
        const trunk = new THREE.Mesh(trGeo, this.mats.bark);
        trunk.position.set(wp.x, 1.15, wp.z); trunk.rotation.z = 0.12; trunk.castShadow = true;
        group.add(trunk); disposables.push(trGeo);
        const frondGeo = new THREE.BoxGeometry(1.35, 0.06, 0.34);
        for (let k = 0; k < 5; k++) {
          const f = new THREE.Mesh(frondGeo, this.mats.palm_leaf);
          const ang = (k / 5) * Math.PI * 2;
          f.position.set(wp.x - 0.14 + Math.cos(ang) * 0.55, 2.25, wp.z + Math.sin(ang) * 0.55);
          f.rotation.y = -ang; f.rotation.z = -0.35;
          group.add(f);
        }
        disposables.push(frondGeo);
      } else if (pr.type === 'arch_sign') {
        const pilGeo = new THREE.BoxGeometry(0.28, 3.0, 0.28);
        const p1 = new THREE.Mesh(pilGeo, this.mats.bluffs_white); p1.position.set(wp.x, 1.5, wp.z - TILE * 1.15);
        const p2 = new THREE.Mesh(pilGeo, this.mats.bluffs_white); p2.position.set(wp.x, 1.5, wp.z + TILE * 1.15);
        const signGeo = new THREE.BoxGeometry(0.22, 0.62, TILE * 2.45);
        const sign = new THREE.Mesh(signGeo, this.mats.getSignMat(pr.label ?? 'HIGHWAY', true));
        sign.position.set(wp.x, 2.85, wp.z);
        group.add(p1, p2, sign); disposables.push(pilGeo, signGeo);
        addBloom(this.mats.glowCyanTex, new THREE.Vector3(wp.x, 2.85, wp.z), 4.2, 1.6, 0.45);
      } else if (pr.type === 'fuel_tank') {
        const tank = new THREE.Mesh(this.geos.fuelTank, this.mats.bluffs_white);
        tank.position.set(wp.x, 1.2, wp.z); tank.castShadow = true;
        const bandGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.25, 14);
        const band = new THREE.Mesh(bandGeo, this.mats.ochre); band.position.set(wp.x, 1.65, wp.z);
        group.add(tank, band); disposables.push(bandGeo);
      } else if (pr.type === 'tugboat') {
        const boat = new THREE.Group();
        const hGeo = new THREE.BoxGeometry(2.5, 0.55, 1.2), cGeo = new THREE.BoxGeometry(0.85, 0.72, 0.8), wGeo = new THREE.BoxGeometry(0.88, 0.2, 0.6);
        const hull = new THREE.Mesh(hGeo, this.mats.container_rust);
        const cab = new THREE.Mesh(cGeo, this.mats.ac_body); cab.position.set(-0.4, 0.62, 0);
        const win = new THREE.Mesh(wGeo, this.mats.amber); win.position.set(-0.4, 0.72, 0);
        boat.add(hull, cab, win); boat.position.set(wp.x, -0.22, wp.z); boat.rotation.y = 0.25;
        group.add(boat); boats.push(boat); disposables.push(hGeo, cGeo, wGeo);
      } else if (pr.type === 'crane') {
        const mGeo = new THREE.BoxGeometry(0.3, 3.5, 0.3), aGeo = new THREE.BoxGeometry(2.6, 0.24, 0.24);
        const mast = new THREE.Mesh(mGeo, this.mats.rust_steel); mast.position.set(wp.x, 1.75, wp.z);
        const boom = new THREE.Group();
        const arm = new THREE.Mesh(aGeo, this.mats.container_rust); arm.position.set(-1.1, 0, 0);
        boom.add(arm); boom.position.set(wp.x, 3.45, wp.z);
        group.add(mast, boom); craneBooms.push(boom); disposables.push(mGeo, aGeo);
      } else if (pr.type === 'checkpoint_gate') {
        const pGeo = new THREE.BoxGeometry(0.3, 2.6, 0.3), bGeo = new THREE.BoxGeometry(TILE * 2 + 0.3, 0.28, 0.32), lGeo = new THREE.PlaneGeometry(TILE * 2 - 0.2, 2.3);
        const p1 = new THREE.Mesh(pGeo, this.mats.bluffs_white); p1.position.set(wp.x - TILE, 1.3, wp.z);
        const p2 = new THREE.Mesh(pGeo, this.mats.bluffs_white); p2.position.set(wp.x + TILE, 1.3, wp.z);
        const bar = new THREE.Mesh(bGeo, this.mats.bluffs_white); bar.position.set(wp.x, 2.55, wp.z);
        const laser = new THREE.Mesh(lGeo, this.mats.red_laser); laser.position.set(wp.x, 1.2, wp.z);
        group.add(p1, p2, bar, laser); this.checkpointLaser = laser; disposables.push(pGeo, bGeo, lGeo);
        addBloom(this.mats.glowRedTex, new THREE.Vector3(wp.x, 1.4, wp.z), 4.2, 2.4, 0.42);
      } else if (pr.type === 'fountain') {
        const bGeo = new THREE.CylinderGeometry(0.85, 0.92, 0.26, 14), wGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.28, 14);
        const base = new THREE.Mesh(bGeo, this.mats.bluffs_white); base.position.set(wp.x, 0.13, wp.z);
        const wat = new THREE.Mesh(wGeo, this.mats.cyan); wat.position.set(wp.x, 0.14, wp.z);
        group.add(base, wat); disposables.push(bGeo, wGeo);
      } else if (pr.type === 'tree') {
        const tGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.7, 7), cGeo = new THREE.DodecahedronGeometry(0.52, 1);
        const trunk = new THREE.Mesh(tGeo, this.mats.bark); trunk.position.set(wp.x, 0.45, wp.z);
        const crown = new THREE.Mesh(cGeo, this.mats.leaf); crown.position.set(wp.x, 1.05, wp.z); crown.castShadow = true;
        group.add(trunk, crown); disposables.push(tGeo, cGeo);
      } else if (pr.type === 'hover_car_npc') {
        const rig = buildBluffsHoverCar(this.mats);
        rig.group.position.set(wp.x, 0.05, wp.z);
        rig.group.rotation.y = Math.PI * 0.5;
        group.add(rig.group); hoverCars.push(rig.group);
      } else if (pr.type === 'crates' || pr.type === 'barrels' || pr.type === 'charger') {
        const g = pr.type === 'barrels' ? new THREE.CylinderGeometry(0.24, 0.24, 0.65, 8) : new THREE.BoxGeometry(0.64, 0.62, 0.64);
        const m = new THREE.Mesh(g, pr.type === 'charger' ? this.mats.dark_steel : this.mats.container_teal);
        m.position.set(wp.x, 0.32, wp.z); group.add(m); disposables.push(g);
        if (pr.type === 'charger') {
          const lGeo = new THREE.BoxGeometry(0.4, 0.2, 0.68);
          const led = new THREE.Mesh(lGeo, this.mats.cyan); led.position.set(wp.x, 0.44, wp.z);
          group.add(led); disposables.push(lGeo);
        }
      }
    }

    for (const cb of cc.cables) {
      const a = this.gridToWorld(cb.from[0] - 0.5, cb.from[1] - 0.5, cb.from[2]);
      const b = this.gridToWorld(cb.to[0] - 0.5, cb.to[1] - 0.5, cb.to[2]);
      const mid = a.clone().lerp(b, 0.5); mid.y -= 0.72;
      const tGeo = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 12, 0.03, 5, false);
      group.add(new THREE.Mesh(tGeo, this.mats.dark_steel)); disposables.push(tGeo);
    }

    // Chunk 8x8 wireframe border line
    const size = CHUNK_SIZE * TILE;
    const pts = [
      new THREE.Vector3(chunkCenter.x - size * 0.5, 0.2, chunkCenter.z - size * 0.5),
      new THREE.Vector3(chunkCenter.x + size * 0.5, 0.2, chunkCenter.z - size * 0.5),
      new THREE.Vector3(chunkCenter.x + size * 0.5, 0.2, chunkCenter.z + size * 0.5),
      new THREE.Vector3(chunkCenter.x - size * 0.5, 0.2, chunkCenter.z + size * 0.5),
      new THREE.Vector3(chunkCenter.x - size * 0.5, 0.2, chunkCenter.z - size * 0.5)
    ];
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({ color: cc.chunk.generated ? '#f5ca64' : '#5ceef7', transparent: true, opacity: 0.78 });
    const gridLine = new THREE.Line(lineGeo, lineMat);
    gridLine.visible = this.chunkGridVisible;
    disposables.push(lineGeo, lineMat);

    this.exteriorGroup.add(group);
    this.exteriorGroup.add(gridLine);
    return { key: cc.key, group, gridLine, inkLines, lights, bloomSprites, radars, fans, boats, hoverCars, craneBooms, consoles, cutaways, disposables };
  }

  private buildGlobalEntities(): void {
    // Articulated 3D Courier Character Rig + ground locator ring (Milestone 1.5!)
    this.playerAnimator = new PlayerAnimator(this.mats);

    this.playerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.36, 0.48, 22),
      new THREE.MeshBasicMaterial({ color: '#62f2ff', side: THREE.DoubleSide, transparent: true, opacity: 0.52 })
    );
    this.playerRing.rotation.x = -Math.PI * 0.5;
    this.playerRing.position.y = 0.04;

    // Sculpted Street Vehicles (Tier 1..3) attached to playerGroup while mounted/transitioning
    const bikeRig = buildRustRunnerBike(this.mats);
    const hoverBikeRig = buildStriderHoverBike(this.mats);
    const hoverCarRig = buildBluffsHoverCar(this.mats);
    bikeRig.group.visible = false;
    hoverBikeRig.group.visible = false;
    hoverCarRig.group.visible = false;
    this.streetVehicleRigs = { bike: bikeRig, hover_bike: hoverBikeRig, hover_car: hoverCarRig };

    this.playerGroup.add(this.playerAnimator.root, this.playerRing, bikeRig.group, hoverBikeRig.group, hoverCarRig.group);
    this.scene.add(this.playerGroup);

    // World-space Parked Street Vehicle rigs (stays visibly parked on the street when on foot!)
    const pBike = buildRustRunnerBike(this.mats);
    const pHoverBike = buildStriderHoverBike(this.mats);
    const pHoverCar = buildBluffsHoverCar(this.mats);
    pBike.group.visible = false;
    pHoverBike.group.visible = false;
    pHoverCar.group.visible = false;
    this.parkedVehicleRigs = { bike: pBike, hover_bike: pHoverBike, hover_car: pHoverCar };
    this.parkedVehicleGroup.add(pBike.group, pHoverBike.group, pHoverCar.group);
    this.exteriorGroup.add(this.parkedVehicleGroup);

    // Sculpted Pad Ships at VESPERA BEACH ORBITAL SPACEPORT (74.5, 3.5)
    const padPos = this.gridToWorld(74.5, 3.5, 0);
    const shuttleRig = buildNomadShuttle(this.mats);
    shuttleRig.group.position.copy(padPos);
    shuttleRig.group.visible = false;

    const starshipRig = buildVanguardStarship(this.mats);
    starshipRig.group.position.copy(padPos);
    starshipRig.group.visible = false;

    this.padShipRigs = { shuttle: shuttleRig, starship: starshipRig };
    this.exteriorGroup.add(shuttleRig.group, starshipRig.group);

    // Glowing Exterior Doorway Threshold Markers (Milestone 2.1 & 2.2!)
    for (const door of INTERIOR_DOORS) {
      const wp = this.gridToWorld(door.x - 0.5, door.y - 0.5, door.z);
      const dRing = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.58, 22),
        new THREE.MeshBasicMaterial({
          color: door.theme === 'shuttle' ? '#f5ca64' : '#5ceef7',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78
        })
      );
      dRing.rotation.x = -Math.PI * 0.5;
      dRing.position.set(wp.x, wp.y + 0.04, wp.z);
      this.exteriorGroup.add(dRing);
      this.doorMarkers.set(door.id, dRing);
    }

    // Collectible Artifacts
    for (const a of ARTIFACTS) {
      if (a.x < 0) continue;
      const wp = this.gridToWorld(a.x, a.y, a.z);
      const grp = new THREE.Group();
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), this.mats.amber); gem.position.y = 0.85;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 8, 18), this.mats.cyan); ring.position.y = 0.85; ring.rotation.x = Math.PI * 0.4;
      const glow = createBloomSprite(this.mats.glowAmberTex, 1.8, 1.8, 0.58); glow.position.y = 0.85;
      grp.add(gem, ring, glow); grp.position.copy(wp);
      this.exteriorGroup.add(grp);
      this.artifactVisuals.set(a.id, grp);
    }

    // Collectible Holographic Weapon Blueprint Data-Pods (Milestone 3.5 Workshop!)
    const bpMat = new THREE.MeshBasicMaterial({ color: '#c968ff' });
    for (const bp of BLUEPRINTS) {
      if (bp.x === undefined || bp.y === undefined) continue;
      const wp = this.gridToWorld(bp.x, bp.y, bp.z ?? 0);
      const grp = new THREE.Group();
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.14), this.mats.cyan);
      cube.position.y = 0.88;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 20), bpMat);
      halo.position.y = 0.88;
      halo.rotation.x = Math.PI * 0.35;
      const glow = createBloomSprite(this.mats.glowCyanTex, 1.8, 1.8, 0.62);
      glow.position.y = 0.88;
      grp.add(cube, halo, glow);
      grp.position.copy(wp);
      this.exteriorGroup.add(grp);
      this.blueprintVisuals.set(bp.id, grp);
    }

    // Waypoint Beacon
    this.waypointMarker = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.86, 4), this.mats.amber);
    cone.rotation.x = Math.PI;
    const wpRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.58, 24),
      new THREE.MeshBasicMaterial({ color: '#ffd257', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    wpRing.rotation.x = -Math.PI * 0.5;
    wpRing.position.y = -1.45;
    const wpGlow = createBloomSprite(this.mats.glowAmberTex, 2.2, 2.2, 0.65);
    this.waypointMarker.add(cone, wpRing, wpGlow);
    this.waypointMarker.visible = false;
    this.exteriorGroup.add(this.waypointMarker);

    // 3D Player-Orbiting Directional Navigator Arrow (double chevron pointing along local +Z)
    this.navArrowGroup = new THREE.Group();
    this.navArrowMat = new THREE.MeshBasicMaterial({
      color: '#ffd257',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
      depthTest: false
    });
    this.navArrowSubMat = new THREE.MeshBasicMaterial({
      color: '#ffd257',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthTest: false
    });

    const chevShape = new THREE.Shape();
    chevShape.moveTo(0, 0.44);       // forward tip (+Y -> rotated +X90 -> +Z)
    chevShape.lineTo(0.34, -0.14);   // right wing
    chevShape.lineTo(0.18, -0.22);
    chevShape.lineTo(0, 0.10);       // inner notch
    chevShape.lineTo(-0.18, -0.22);
    chevShape.lineTo(-0.34, -0.14);  // left wing
    chevShape.closePath();

    const chevGeo = new THREE.ExtrudeGeometry(chevShape, { depth: 0.055, bevelEnabled: false });
    const leadChev = new THREE.Mesh(chevGeo, this.navArrowMat);
    leadChev.rotation.x = Math.PI * 0.5;
    leadChev.position.y = 0.06;
    leadChev.renderOrder = 15;

    const trailChev = new THREE.Mesh(chevGeo, this.navArrowSubMat);
    trailChev.rotation.x = Math.PI * 0.5;
    trailChev.scale.set(0.74, 0.74, 0.8);
    trailChev.position.set(0, 0.05, -0.28);
    trailChev.renderOrder = 14;

    this.navArrowGroup.add(leadChev, trailChev);
    this.navArrowGroup.visible = false;
    this.scene.add(this.navArrowGroup);
  }

  /** Renders current 3D location and captures a crisp offscreen copy for Turn-Based Battle backdrop blur */
  captureFrameCanvas(): HTMLCanvasElement {
    this.renderer.render(this.scene, this.camera);
    const off = document.createElement('canvas');
    off.width = 480;
    off.height = 270;
    const octx = off.getContext('2d');
    if (octx) {
      octx.drawImage(this.renderer.domElement, 0, 0, off.width, off.height);
    }
    return off;
  }

  enterInterior(id: InteriorId): InteriorBlueprint {
    const bp = this.interiors.load(id);
    this.exteriorGroup.visible = false;
    this.atmosphere.setRainEnabled(false);
    this.scene.background = new THREE.Color(bp.bgColor);
    (this.scene.fog as THREE.FogExp2).color.set(bp.bgColor);
    this.sunLight.intensity = bp.theme === 'bluffs' ? 1.55 : 1.05;
    this.hemiLight.intensity = bp.theme === 'bluffs' ? 0.95 : 0.65;
    this.camState.targetAzimuth = Math.PI * 0.25;
    this.camState.azimuth = Math.PI * 0.25;
    const vw = Math.max(1, this.renderer.domElement.clientWidth || window.innerWidth);
    const vh = Math.max(1, this.renderer.domElement.clientHeight || window.innerHeight);
    const portraitScale = vw / vh < 0.75 ? 0.72 : 1.0;
    this.camState.zoom = bp.defaultZoom * portraitScale;
    const sp = this.interiors.interiorToWorld(bp.spawn.x, bp.spawn.y);
    this.camState.target.set(sp.x * 0.4, 0.85, sp.z * 0.4);
    this.prevPlayerPos.copy(sp);
    return bp;
  }

  exitInterior(): void {
    this.interiors.unload();
    this.exteriorGroup.visible = true;
    this.camState.zoom = 1.0;
    this.setMood(this.mood);
  }

  setChunkGridVisible(visible: boolean): void {
    this.chunkGridVisible = visible;
    for (const h of this.mountedChunks.values()) h.gridLine.visible = visible;
  }

  setInkOutlinesVisible(visible: boolean): void {
    this.inkOutlinesEnabled = visible;
    for (const h of this.mountedChunks.values()) {
      for (const line of h.inkLines) line.visible = visible;
    }
  }

  setBloomEnabled(enabled: boolean): void {
    this.bloomEnabled = enabled;
    for (const h of this.mountedChunks.values()) {
      for (const b of h.bloomSprites) b.sprite.visible = enabled;
    }
  }

  setMood(mood: LightingMood): void {
    this.mood = mood;
    const isRain = mood === 'rain';
    this.mats.setWetness(isRain);
    this.atmosphere.setRainEnabled(isRain);

    const lampInt = isRain ? 3.2 : mood === 'day' ? 0.6 : 2.0;
    const bloomMult = isRain ? 1.35 : mood === 'day' ? 0.45 : 1.0;
    for (const h of this.mountedChunks.values()) {
      for (const l of h.lights) l.intensity = lampInt;
      for (const b of h.bloomSprites) (b.sprite.material as THREE.SpriteMaterial).opacity = Math.min(1, b.baseOpacity * bloomMult);
    }

    if (mood === 'day') {
      this.scene.background = new THREE.Color('#273545'); (this.scene.fog as THREE.FogExp2).color.set('#273545');
      this.sunLight.intensity = 2.35; this.sunLight.color.set('#fff5e4'); this.hemiLight.intensity = 1.02;
    } else if (isRain) {
      this.scene.background = new THREE.Color('#0a1017'); (this.scene.fog as THREE.FogExp2).color.set('#0a1017');
      this.sunLight.intensity = 0.72; this.sunLight.color.set('#8ab8db'); this.hemiLight.intensity = 0.46;
    } else {
      this.scene.background = new THREE.Color('#111821'); (this.scene.fog as THREE.FogExp2).color.set('#111821');
      this.sunLight.intensity = 1.82; this.sunLight.color.set('#ffd8ad'); this.hemiLight.intensity = 0.74;
    }
  }

  // Smart Cutaway Occlusion: smoothly fades upper-tier containers directly between camera & player!
  private updateSmartCutaway(playerWorld: THREE.Vector3): void {
    const camDir = new THREE.Vector3().subVectors(this.camera.position, playerWorld).normalize();
    for (const h of this.mountedChunks.values()) {
      for (const c of h.cutaways) {
        let shouldFade = false;
        if (this.cutawayEnabled) {
          const toBlock = new THREE.Vector3().subVectors(c.worldPos, playerWorld);
          const along = toBlock.dot(camDir);
          if (along > 0.4 && along < 14.0) {
            const closest = playerWorld.clone().addScaledVector(camDir, along);
            const perpDist = closest.distanceTo(c.worldPos);
            if (perpDist < 2.35) shouldFade = true;
          }
        }
        if (shouldFade !== c.faded) {
          c.faded = shouldFade;
          c.mesh.material = shouldFade ? c.fadeMat : c.baseMat;
        }
      }
    }
  }

  syncState(params: {
    player: { x: number; y: number; z: number; yaw: number; mounted: boolean };
    bestStreetVehicleId: string | null;
    bestPadShipId: string | null;
    onStairs: boolean;
    interactPulse: number;
    mountAnim: { kind: 'mount' | 'dismount'; vehicleId: string; progress: number } | null;
    parkedVehicle: { id: string; x: number; y: number; yaw: number } | null;
    checkpointOpen: boolean;
    circuits: { checkpoint: boolean; crane: boolean; relay: boolean };
    collectedArtifacts: Set<string>;
    collectedBlueprints: Set<string>;
    equippedArtifacts: Set<string>;
    shuttleUpgrades: Set<string>;
    shuttleLightMode: 'warm' | 'cyan';
    activeInteriorId: InteriorId | null;
    activeTargetPos: { x: number; y: number; z: number; accent?: 'gold' | 'cyan' | 'crimson' } | null;
    interiorNavWorldPos?: { x: number; z: number; accent?: 'gold' | 'cyan' | 'crimson' } | null;
    solvedPanels: Set<string>;
    liftLevel: number;
    salvagePos: { x: number; y: number; z: number } | null;
    dt: number;
    t: number;
  }): { mounted: number; total: number; calls: number } {
    const {
      player, bestStreetVehicleId, bestPadShipId, onStairs, interactPulse,
      mountAnim, parkedVehicle, checkpointOpen, circuits, collectedArtifacts,
      collectedBlueprints, equippedArtifacts, shuttleUpgrades, shuttleLightMode, activeInteriorId,
      activeTargetPos, interiorNavWorldPos, solvedPanels, liftLevel, salvagePos, dt, t
    } = params;

    // === MILESTONE 2: WALKABLE 3D CUTAWAY INTERIOR MODE ===
    if (activeInteriorId && this.interiors.activeBlueprint) {
      const pp = this.interiors.interiorToWorld(player.x, player.y);
      const horizDist = Math.hypot(pp.x - this.prevPlayerPos.x, pp.z - this.prevPlayerPos.z);
      const horizSpeed = dt > 0.0001 ? horizDist / dt : 0;

      let yawDelta = player.yaw - this.prevYaw;
      if (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      const rawSteer = dt > 0.0001 ? Math.max(-1, Math.min(1, (yawDelta / dt) * 0.18)) : 0;
      this.steerSmooth += (rawSteer - this.steerSmooth) * Math.min(1, dt * 10);

      this.playerGroup.position.set(pp.x, 0, pp.z);
      this.playerGroup.rotation.set(0, player.yaw, 0);
      this.playerAnimator.root.visible = true;
      this.playerRing.visible = true;
      for (const rig of Object.values(this.streetVehicleRigs)) rig.group.visible = false;

      if (interiorNavWorldPos) {
        const idx = interiorNavWorldPos.x - pp.x;
        const idz = interiorNavWorldPos.z - pp.z;
        const idist = Math.hypot(idx, idz);
        if (idist > 1.25) {
          const ang = Math.atan2(idx, idz);
          const rad = 0.85 + Math.sin(t * 5.2) * 0.06;
          const col = interiorNavWorldPos.accent === 'crimson' ? '#ff6478' : interiorNavWorldPos.accent === 'cyan' ? '#5ceef7' : '#ffd257';
          this.navArrowMat.color.set(col);
          this.navArrowSubMat.color.set(col);
          this.navArrowGroup.visible = true;
          this.navArrowGroup.position.set(pp.x + Math.sin(ang) * rad, 0.08, pp.z + Math.cos(ang) * rad);
          this.navArrowGroup.rotation.set(0, ang, 0);
        } else {
          this.navArrowGroup.visible = false;
        }
      } else {
        this.navArrowGroup.visible = false;
      }

      this.playerAnimator.update({
        mode: horizSpeed > 0.25 ? 'walk' : 'idle',
        speed: horizSpeed / TILE,
        steer: this.steerSmooth,
        transitionT: 0,
        interactPulse,
        dt,
        t
      });

      this.interiors.update({
        collectedArtifacts,
        equippedArtifacts,
        shuttleUpgrades,
        shuttleLightMode,
        bestStreetVehicleId,
        dt,
        t
      });

      this.prevPlayerPos.copy(pp);
      this.prevYaw = player.yaw;

      // Gently frame the cutaway room around the player
      this.camState.target.lerp(new THREE.Vector3(pp.x * 0.55, 0.9, pp.z * 0.55), Math.min(1, dt * 5.5));
      this.camState.azimuth += (this.camState.targetAzimuth - this.camState.azimuth) * Math.min(1, dt * 8);
      this.sunLight.position.set(16, 26, 18);
      this.sunLight.target.position.set(0, 0, 0);

      const dist = 42;
      const cx = this.camState.target.x + Math.cos(this.camState.elevation) * Math.sin(this.camState.azimuth) * dist;
      const cy = this.camState.target.y + Math.sin(this.camState.elevation) * dist;
      const cz = this.camState.target.z + Math.cos(this.camState.elevation) * Math.cos(this.camState.azimuth) * dist;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(this.camState.target);
      this.camera.zoom = this.camState.zoom;
      this.camera.updateProjectionMatrix();

      this.renderer.render(this.scene, this.camera);
      return { mounted: this.mountedChunks.size, total: this.world.chunks.length, calls: this.renderer.info.render.calls };
    }

    const streamInfo = this.updateStreamedChunks(player.x, player.y);

    // Pulse enterable exterior doorway threshold pads
    for (const door of INTERIOR_DOORS) {
      const m = this.doorMarkers.get(door.id);
      if (!m) continue;
      const chunkLoaded = this.mountedChunks.has(`${Math.floor(door.x / CHUNK_SIZE)},${Math.floor(door.y / CHUNK_SIZE)}`);
      const allowed = !door.requiresShuttle || bestPadShipId !== null;
      m.visible = chunkLoaded && allowed;
      if (m.visible) {
        const sc = 0.92 + Math.sin(t * 3.5 + door.x) * 0.1;
        m.scale.set(sc, sc, 1);
      }
    }

    // Animate caustic ocean & canal water UV scroll!
    this.mats.waterTex.offset.x = t * 0.045;
    this.mats.waterTex.offset.y = Math.sin(t * 0.35) * 0.08;

    // Player world position, movement speed, vertical stair velocity, steering & banking
    const pp = this.gridToWorld(player.x - 0.5, player.y - 0.5, player.z);
    const horizDist = Math.hypot(pp.x - this.prevPlayerPos.x, pp.z - this.prevPlayerPos.z);
    const horizSpeed = dt > 0.0001 ? horizDist / dt : 0;
    const gridDz = dt > 0.0001 ? (player.z - this.prevGridZ) / dt : 0;

    const activeVehId = mountAnim ? mountAnim.vehicleId : bestStreetVehicleId;
    const showAttachedVeh = (player.mounted || !!mountAnim) && !!activeVehId;
    const isHoverVeh = activeVehId === 'hover_bike' || activeVehId === 'hover_car';

    // Hover height ramps smoothly during mount/dismount so car settles to ground for entry/exit!
    let hoverLift = 0;
    if (showAttachedVeh && isHoverVeh) {
      if (!mountAnim) {
        hoverLift = Math.sin(t * 5.2) * 0.07 + 0.14;
      } else if (mountAnim.kind === 'mount') {
        const ramp = Math.max(0, (mountAnim.progress - 0.72) / 0.28);
        hoverLift = ramp * (Math.sin(t * 5.2) * 0.05 + 0.14);
      } else {
        const ramp = Math.max(0, 1 - mountAnim.progress / 0.26);
        hoverLift = ramp * (Math.sin(t * 5.2) * 0.05 + 0.14);
      }
    }

    // Smooth turn steering & banking angle
    let yawDelta = player.yaw - this.prevYaw;
    if (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    const rawSteer = dt > 0.0001 ? Math.max(-1, Math.min(1, (yawDelta / dt) * 0.18)) : 0;
    this.steerSmooth += (rawSteer - this.steerSmooth) * Math.min(1, dt * 10);
    const targetBank = player.mounted && !mountAnim ? Math.max(-0.28, Math.min(0.28, yawDelta * 3.5)) : 0;
    this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 10);

    this.playerGroup.position.set(pp.x, pp.y + hoverLift, pp.z);
    this.playerGroup.rotation.set(0, player.yaw, this.bankAngle);
    this.playerAnimator.root.visible = true;
    this.playerRing.visible = !player.mounted && !mountAnim;

    // Determine exact PlayerAnimMode for articulated character rig (Milestone 1.5!)
    let animMode: PlayerAnimMode = 'idle';
    if (mountAnim) {
      if (mountAnim.vehicleId === 'hover_car') {
        animMode = mountAnim.kind === 'mount' ? 'enter_car' : 'exit_car';
      } else {
        animMode = mountAnim.kind === 'mount' ? 'mount_bike' : 'dismount_bike';
      }
    } else if (player.mounted) {
      animMode = activeVehId === 'hover_car' ? 'drive_car' : activeVehId === 'hover_bike' ? 'ride_hover_bike' : 'ride_bike';
    } else if (onStairs) {
      if (horizSpeed > 0.25) {
        animMode = gridDz < -0.06 ? 'stairs_down' : 'stairs_up';
      } else {
        animMode = 'stairs_idle';
      }
    } else if (horizSpeed > 0.25) {
      animMode = 'walk';
    }

    this.playerAnimator.update({
      mode: animMode,
      speed: horizSpeed / TILE,
      steer: this.steerSmooth,
      transitionT: mountAnim ? mountAnim.progress : 0,
      interactPulse,
      dt,
      t
    });

    // Spin wheels proportionally to distance traveled
    if (player.mounted && activeVehId === 'bike' && horizDist > 0.001) {
      this.wheelSpin += horizDist / 0.24;
    }

    // Update attached street vehicles (wheels, handlebars, thruster plumes, gull-wing car canopy!)
    for (const [id, rig] of Object.entries(this.streetVehicleRigs)) {
      const vis = showAttachedVeh && activeVehId === id;
      rig.group.visible = vis;
      if (!vis) continue;

      for (const pl of rig.plumes) {
        pl.scale.y = (mountAnim ? 0.45 : 0.85) + Math.sin(t * 18) * 0.25 + (horizDist > 0.02 ? 0.35 : 0);
      }
      if (rig.wheels) {
        for (const w of rig.wheels) w.rotation.x = this.wheelSpin;
      }
      if (rig.handlebars) {
        rig.handlebars.rotation.y = this.steerSmooth * 0.34;
      }
      if (rig.canopyPivot) {
        let openAmt = 0;
        if (mountAnim && id === 'hover_car') {
          const p = mountAnim.progress;
          // Opens smoothly 0..0.28, holds open while courier slides in/out, closes 0.72..1.0!
          if (p < 0.28) openAmt = p / 0.28;
          else if (p <= 0.72) openAmt = 1;
          else openAmt = Math.max(0, 1 - (p - 0.72) / 0.28);
          openAmt = openAmt * openAmt * (3 - 2 * openAmt);
        }
        rig.canopyPivot.rotation.x = openAmt * 0.88;
      }
    }

    // World-space Parked Personal Street Vehicle (stays visible on the street while on foot!)
    const showParked = !player.mounted && !mountAnim && !!parkedVehicle;
    this.parkedVehicleGroup.visible = showParked;
    if (showParked && parkedVehicle) {
      const parkedChunkKey = `${Math.floor(parkedVehicle.x / CHUNK_SIZE)},${Math.floor(parkedVehicle.y / CHUNK_SIZE)}`;
      const inLoadedChunk = this.mountedChunks.has(parkedChunkKey);
      this.parkedVehicleGroup.visible = inLoadedChunk;
      if (inLoadedChunk) {
        const pk = this.gridToWorld(parkedVehicle.x - 0.5, parkedVehicle.y - 0.5, 0);
        this.parkedVehicleGroup.position.set(pk.x, pk.y, pk.z);
        this.parkedVehicleGroup.rotation.set(0, parkedVehicle.yaw, 0);
        for (const [id, rig] of Object.entries(this.parkedVehicleRigs)) {
          rig.group.visible = id === parkedVehicle.id;
          if (rig.group.visible) {
            if (rig.canopyPivot) rig.canopyPivot.rotation.x = 0;
            for (const pl of rig.plumes) pl.scale.y = 0.28 + Math.sin(t * 8) * 0.06;
          }
        }
      }
    }

    // Spawn vehicle exhaust / repulsor trail particles while moving
    this.trailTimer -= dt;
    if (player.mounted && !mountAnim && horizDist > 0.03 && this.trailTimer <= 0) {
      this.atmosphere.spawnVehicleTrail(pp, isHoverVeh);
      this.trailTimer = 0.055;
    }
    this.prevPlayerPos.copy(pp);
    this.prevGridZ = player.z;
    this.prevYaw = player.yaw;

    // Pad Ships at Vespera Orbital Spaceport + animated thruster plumes!
    const padChunkLoaded = this.mountedChunks.has('9,0');
    this.padShipRigs.shuttle.group.visible = padChunkLoaded && bestPadShipId === 'shuttle';
    this.padShipRigs.starship.group.visible = padChunkLoaded && bestPadShipId === 'starship';
    for (const rig of Object.values(this.padShipRigs)) {
      if (!rig.group.visible) continue;
      for (const pl of rig.plumes) pl.scale.y = 0.88 + Math.sin(t * 16 + pl.position.z * 3) * 0.22;
    }

    if (this.checkpointLaser) {
      this.checkpointLaser.material = checkpointOpen ? this.mats.open_laser : this.mats.red_laser;
    }

    for (const sw of this.world.switches) {
      const vis = this.switchVisuals.get(sw.id);
      if (vis) {
        vis.lever.rotation.z = sw.on ? -0.55 : 0.55;
        (vis.beacon.material as THREE.MeshBasicMaterial).color.set(sw.on ? '#6effb0' : '#ff6b4a');
      }
      const cMat = this.conduitMats.get(sw.id);
      if (cMat) { cMat.emissive.set(sw.on ? '#4de4f5' : '#000000'); cMat.emissiveIntensity = sw.on ? 1.6 : 0; }
    }
    for (const o of this.world.oreNodes) {
      const grp = this.oreVisuals.get(o.id);
      if (grp) grp.scale.setScalar(o.charges > 0 ? 0.72 + (o.charges / o.maxCharges) * 0.35 : 0.45);
    }
    for (const a of ARTIFACTS) {
      const grp = this.artifactVisuals.get(a.id);
      if (!grp) continue;
      const chunkLoaded = this.mountedChunks.has(`${Math.floor(a.x / CHUNK_SIZE)},${Math.floor(a.y / CHUNK_SIZE)}`);
      grp.visible = chunkLoaded && (!a.requiresCircuit || circuits[a.requiresCircuit]) && !collectedArtifacts.has(a.id);
      if (grp.visible) { grp.rotation.y = t * 1.8; grp.position.y = a.z * FLOOR_H + Math.sin(t * 3.5) * 0.12; }
    }
    for (const bp of BLUEPRINTS) {
      if (bp.x === undefined || bp.y === undefined) continue;
      const grp = this.blueprintVisuals.get(bp.id);
      if (!grp) continue;
      const chunkLoaded = this.mountedChunks.has(`${Math.floor(bp.x / CHUNK_SIZE)},${Math.floor(bp.y / CHUNK_SIZE)}`);
      grp.visible = chunkLoaded && !collectedBlueprints.has(bp.id);
      if (grp.visible) { grp.rotation.y = -t * 2.1; grp.position.y = (bp.z ?? 0) * FLOOR_H + Math.sin(t * 4.0 + bp.x) * 0.14; }
    }

    if (activeTargetPos) {
      const wp = this.gridToWorld(activeTargetPos.x, activeTargetPos.y, activeTargetPos.z + 1.65);
      this.waypointMarker.visible = true;
      this.waypointMarker.position.set(wp.x, wp.y + Math.sin(t * 4.5) * 0.22, wp.z);
      this.waypointMarker.rotation.y = t * 2.2;

      const dx = wp.x - pp.x;
      const dz = wp.z - pp.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.9) {
        const ang = Math.atan2(dx, dz);
        const baseRad = showAttachedVeh ? 1.58 : 0.98;
        const rad = baseRad + Math.sin(t * 5.4) * 0.08;
        const col = activeTargetPos.accent === 'crimson' ? '#ff6478' : activeTargetPos.accent === 'cyan' ? '#5ceef7' : '#ffd257';
        this.navArrowMat.color.set(col);
        this.navArrowSubMat.color.set(col);
        this.navArrowGroup.visible = true;
        this.navArrowGroup.position.set(pp.x + Math.sin(ang) * rad, pp.y + 0.14, pp.z + Math.cos(ang) * rad);
        this.navArrowGroup.rotation.set(0, ang, 0);
      } else {
        this.navArrowGroup.visible = false;
      }
    } else {
      this.waypointMarker.visible = false;
      this.navArrowGroup.visible = false;
    }

    // Pulse shared CRT screen materials once per frame
    for (let i = 0; i < this.screenPulseMats.length; i++) {
      this.screenPulseMats[i].emissiveIntensity = 1.2 + Math.sin(t * 4.5 + i * 1.6) * 0.45;
    }

    // Per-chunk live animations (radars, AC fans, flickering CRT consoles, boats, cranes)
    for (const h of this.mountedChunks.values()) {
      for (const r of h.radars) r.rotation.y += dt * 1.3;
      for (const f of h.fans) f.rotation.x += dt * 10;
      for (const b of h.boats) { b.position.y = -0.22 + Math.sin(t * 2.0 + b.position.x) * 0.06; b.rotation.z = Math.sin(t * 1.4) * 0.03; }
      for (const hc of h.hoverCars) hc.position.y = 0.08 + Math.sin(t * 3.5) * 0.07;
      for (const cr of h.craneBooms) cr.rotation.y += ((circuits.crane ? 0.85 : 0) - cr.rotation.y) * Math.min(1, dt * 4);
      for (const c of h.consoles) {
        c.ledA.visible = Math.sin(t * 3.6 + c.phase) > 0;
        c.ledB.visible = !c.ledA.visible;
      }
    }

    // Milestone 3 Living City simulation (traffic, tugboats, NPCs, wiring panels, rooftop lift, salvage)
    this.livingCity.update({
      dt,
      t,
      playerX: player.x,
      playerY: player.y,
      playerZ: player.z,
      solvedPanels,
      liftLevel,
      salvagePos
    });

    // Sync locked black-market / shuttle exterior door rings
    for (const door of INTERIOR_DOORS) {
      const m = this.doorMarkers.get(door.id);
      if (!m) continue;
      if (door.requiresPanel) {
        m.visible = solvedPanels.has(door.requiresPanel);
      } else if (door.requiresShuttle) {
        m.visible = bestPadShipId === 'shuttle' || bestPadShipId === 'starship';
      }
    }

    // Camera + Shadow Frustum + AtmosphereFX + Smart Cutaway
    this.camState.target.lerp(new THREE.Vector3(pp.x, pp.y + 0.8, pp.z), Math.min(1, dt * 6.5));
    this.camState.azimuth += (this.camState.targetAzimuth - this.camState.azimuth) * Math.min(1, dt * 8);

    this.sunLight.position.set(this.camState.target.x + 24, 38, this.camState.target.z + 22);
    this.sunLight.target.position.copy(this.camState.target);
    this.atmosphere.update(dt, t, this.camState.target);

    const dist = 48;
    const cx = this.camState.target.x + Math.cos(this.camState.elevation) * Math.sin(this.camState.azimuth) * dist;
    const cy = this.camState.target.y + Math.sin(this.camState.elevation) * dist;
    const cz = this.camState.target.z + Math.cos(this.camState.elevation) * Math.cos(this.camState.azimuth) * dist;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.camState.target);
    this.camera.zoom = this.camState.zoom;
    this.camera.updateProjectionMatrix();

    this.updateSmartCutaway(pp);
    this.renderer.render(this.scene, this.camera);
    return { ...streamInfo, calls: this.renderer.info.render.calls };
  }
}
