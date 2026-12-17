import * as THREE from 'three';
import type { MaterialSet } from './MaterialLibrary';
import { buildBluffsHoverCar } from './VehicleBuilder';
import { ENEMY_SPAWNS, type EnemySpawnDef, type FactionId } from '../game/GameData';

const TILE = 2.0;
const FLOOR_H = 1.9;

function g2w(gx: number, gy: number, gz = 0): THREE.Vector3 {
  return new THREE.Vector3((gx - 0.5) * TILE, gz * FLOOR_H, (gy - 0.5) * TILE);
}

export interface EnemyKilledEvent {
  id: string;
  name: string;
  kind: EnemySpawnDef['kind'];
  rewardCr: number;
  factionOnKill?: FactionId;
  repOnKill?: number;
}

interface ActiveEnemy {
  def: EnemySpawnDef;
  group: THREE.Group;
  hpBarFill: THREE.Mesh;
  shdBarFill: THREE.Mesh;
  stunHalo: THREE.Mesh;
  sirenL?: THREE.Mesh;
  sirenR?: THREE.Mesh;
  ringSpin?: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  shield: number;
  alive: boolean;
  respawnTimer: number;
  temporary: boolean;
  fireCooldown: number;
  stunTimer: number;
  hitFlash: number;
  provoked: boolean;
  patrolDir: 1 | -1;
  strafeSign: 1 | -1;
  phase: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  fromPlayer: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  damage: number;
  life: number;
  hitRadius: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface Shockwave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

export interface CombatUpdateParams {
  dt: number;
  t: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerMounted: boolean;
  playerInvuln: boolean;
  playerWanted: boolean; // smuggling unprotected or Hostile (<0) with Directorate
  paused: boolean;
  onPlayerHit: (damage: number, sourceName: string) => void;
  onEnemyKilled: (ev: EnemyKilledEvent) => void;
}

export interface PlayerFireOpts {
  damage: number;
  boltSpeed: number;
  range: number;
  boltsPerShot: number;
  color: string;
}

export class CombatSystem3D {
  readonly root = new THREE.Group();
  private mats: MaterialSet;

  private enemies: ActiveEnemy[] = [];
  private projectiles: Projectile[] = [];
  private sparks: SparkParticle[] = [];
  private waves: Shockwave[] = [];

  private boltGeo = new THREE.BoxGeometry(0.14, 0.14, 0.72);
  private sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  private stunGeo = new THREE.TorusGeometry(0.56, 0.045, 6, 18);
  private waveGeo = new THREE.TorusGeometry(1.0, 0.08, 8, 28);

  private matEnemyBolt = new THREE.MeshBasicMaterial({ color: '#ff5268' });
  private matStun = new THREE.MeshBasicMaterial({ color: '#5ceef7', transparent: true, opacity: 0.85 });
  private matSirenRed = new THREE.MeshBasicMaterial({ color: '#ff3344' });
  private matSirenBlue = new THREE.MeshBasicMaterial({ color: '#44ccff' });
  private matSirenOff = new THREE.MeshBasicMaterial({ color: '#1b2430' });

  private dynamicCounter = 0;

  constructor(mats: MaterialSet) {
    this.mats = mats;
    for (const def of ENEMY_SPAWNS) {
      this.spawnEnemyFromDef(def, false);
    }
  }

  private spawnEnemyFromDef(def: EnemySpawnDef, temporary: boolean): ActiveEnemy {
    const grp = new THREE.Group();
    let sirenL: THREE.Mesh | undefined;
    let sirenR: THREE.Mesh | undefined;
    let ringSpin: THREE.Mesh | undefined;
    let barY = 2.15;

    if (def.kind === 'directorate_drone') {
      barY = 2.2;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), this.mats.bluffs_white);
      core.position.y = 1.25;
      core.castShadow = true;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), this.matSirenRed);
      eye.position.set(0, 1.25, 0.36);
      ringSpin = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.055, 6, 20), this.mats.cyan);
      ringSpin.rotation.x = Math.PI * 0.5;
      ringSpin.position.y = 1.25;
      grp.add(core, eye, ringSpin);
    } else if (def.kind === 'pursuit_interceptor') {
      barY = 2.05;
      const carRig = buildBluffsHoverCar(this.mats);
      carRig.group.scale.setScalar(0.92);
      // Dark tactical armored hull accent roof & twin nose blasters
      const armor = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.24, 1.7), this.mats.dark_steel);
      armor.position.set(0, 0.72, -0.05);
      sirenL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.16), this.matSirenRed);
      sirenL.position.set(-0.22, 0.88, -0.05);
      sirenR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.16), this.matSirenBlue);
      sirenR.position.set(0.22, 0.88, -0.05);
      const gunL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.45), this.mats.amber);
      gunL.position.set(-0.46, 0.46, 0.95);
      const gunR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.45), this.mats.amber);
      gunR.position.set(0.46, 0.46, 0.95);
      grp.add(carRig.group, armor, sirenL, sirenR, gunL, gunR);
    } else {
      // scrap_raider or syndicate_enforcer humanoid tactical mesh
      const isEnf = def.kind === 'syndicate_enforcer';
      const armorMat = new THREE.MeshStandardMaterial({
        color: isEnf ? '#2a222e' : '#5e3424',
        roughness: 0.72,
        metalness: 0.28
      });
      const visorMat = new THREE.MeshBasicMaterial({ color: isEnf ? '#f5b942' : '#ff683b' });
      const legGeo = new THREE.BoxGeometry(0.17, 0.46, 0.17);
      const legL = new THREE.Mesh(legGeo, this.mats.dark_steel);
      legL.position.set(-0.12, 0.23, 0);
      const legR = new THREE.Mesh(legGeo, this.mats.dark_steel);
      legR.position.set(0.12, 0.23, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.58, 0.3), armorMat);
      torso.position.set(0, 0.75, 0);
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), armorMat);
      head.position.set(0, 1.18, 0);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.08), visorMat);
      visor.position.set(0, 1.19, 0.14);
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.56), this.mats.dark_steel);
      gun.position.set(0.3, 0.78, 0.28);
      grp.add(legL, legR, torso, head, visor, gun);
    }

    // Floating 3D HP & Shield bars above enemy
    const bgBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.1, 0.05),
      new THREE.MeshBasicMaterial({ color: '#141b22' })
    );
    bgBar.position.set(0, barY, 0);
    const hpFill = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.08, 0.07),
      new THREE.MeshBasicMaterial({ color: '#ff4f5e' })
    );
    hpFill.position.set(0, barY, 0);

    const shdFill = new THREE.Mesh(
      new THREE.BoxGeometry(1.06, 0.055, 0.07),
      new THREE.MeshBasicMaterial({ color: '#5ceef7' })
    );
    shdFill.position.set(0, barY + 0.1, 0);
    shdFill.visible = def.maxShield > 0;
    grp.add(bgBar, hpFill, shdFill);

    // Crackling EMP stun halo
    const stunHalo = new THREE.Mesh(this.stunGeo, this.matStun);
    stunHalo.rotation.x = Math.PI * 0.5;
    stunHalo.position.set(0, 0.95, 0);
    stunHalo.visible = false;
    grp.add(stunHalo);

    const wp = g2w(def.x, def.y, 0);
    grp.position.set(wp.x, wp.y, wp.z);
    this.root.add(grp);

    const ent: ActiveEnemy = {
      def,
      group: grp,
      hpBarFill: hpFill,
      shdBarFill: shdFill,
      stunHalo,
      sirenL,
      sirenR,
      ringSpin,
      x: def.x,
      y: def.y,
      z: 0,
      yaw: 0,
      hp: def.maxHp,
      shield: def.maxShield,
      alive: true,
      respawnTimer: 0,
      temporary,
      fireCooldown: 0.9 + Math.random() * 0.6,
      stunTimer: 0,
      hitFlash: 0,
      provoked: false,
      patrolDir: 1,
      strafeSign: Math.random() > 0.5 ? 1 : -1,
      phase: Math.random() * 6.28
    };
    this.enemies.push(ent);
    return ent;
  }

  /** Dynamically spawns a Directorate Security Drone when contraband scan triggers or Wanted */
  spawnPursuitDrone(x: number, y: number): void {
    const liveTemp = this.enemies.filter(e => e.temporary && e.alive).length;
    if (liveTemp >= 3) return;
    this.dynamicCounter += 1;
    const def: EnemySpawnDef = {
      id: `pursuit_drone_${this.dynamicCounter}`,
      kind: 'directorate_drone',
      name: 'Directorate Pursuit Drone',
      x,
      y,
      patrolMinX: x - 6,
      patrolMaxX: x + 6,
      patrolMinY: y - 4,
      patrolMaxY: y + 4,
      maxHp: 58,
      maxShield: 35,
      damage: 11,
      speed: 3.9,
      aggroRange: 11.5,
      rewardCr: 75,
      factionOnKill: 'stacks_syndicate',
      repOnKill: 6,
      lawEnforcement: false
    };
    const ent = this.spawnEnemyFromDef(def, true);
    ent.provoked = true;
  }

  /** Smart auto-target finder for mobile FIRE button & keyboard [J] */
  findBestTarget(px: number, py: number, maxRange: number): { x: number; y: number; name: string; dist: number } | null {
    let best: { x: number; y: number; name: string; dist: number } | null = null;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - px, e.y - py);
      if (d <= maxRange && (!best || d < best.dist)) {
        best = { x: e.x, y: e.y, name: e.def.name, dist: d };
      }
    }
    return best;
  }

  getActiveHostilesNear(px: number, py: number, range = 14): number {
    let n = 0;
    for (const e of this.enemies) {
      if (e.alive && Math.hypot(e.x - px, e.y - py) <= range) n += 1;
    }
    return n;
  }

  /** Player fires sidearm, carbine, plasma repeater, or mounted vehicle blasters */
  firePlayerShot(px: number, py: number, pz: number, dirX: number, dirY: number, opts: PlayerFireOpts): void {
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / len;
    const ny = dirY / len;
    const perpX = -ny;
    const perpY = nx;
    const boltMat = new THREE.MeshBasicMaterial({ color: opts.color });

    const count = opts.boltsPerShot;
    for (let i = 0; i < count; i++) {
      const lateral = count === 2 ? (i === 0 ? -0.18 : 0.18) : 0;
      const sx = px + nx * 0.45 + perpX * lateral;
      const sy = py + ny * 0.45 + perpY * lateral;
      const mesh = new THREE.Mesh(this.boltGeo, boltMat);
      const wp = g2w(sx, sy, pz);
      mesh.position.set(wp.x, wp.y + 0.85, wp.z);
      mesh.rotation.y = Math.atan2(nx, ny);
      this.root.add(mesh);

      this.projectiles.push({
        mesh,
        fromPlayer: true,
        x: sx,
        y: sy,
        z: pz,
        vx: nx * opts.boltSpeed,
        vy: ny * opts.boltSpeed,
        damage: opts.damage,
        life: opts.range / opts.boltSpeed,
        hitRadius: 0.72
      });
    }
    this.spawnSparks(px + nx * 0.4, py + ny * 0.4, pz + 0.42, opts.color, 3);
  }

  /** Expanding 3D EMP Shockwave that strips enemy shields & stuns hostiles in radius */
  triggerEmpPulse(px: number, py: number, pz: number): number {
    const empRadius = 5.4;
    const wMat = new THREE.MeshBasicMaterial({ color: '#5ceef7', transparent: true, opacity: 0.92 });
    const ring = new THREE.Mesh(this.waveGeo, wMat);
    ring.rotation.x = Math.PI * 0.5;
    const wp = g2w(px, py, pz);
    ring.position.set(wp.x, wp.y + 0.25, wp.z);
    ring.scale.setScalar(0.35);
    this.root.add(ring);
    this.waves.push({ mesh: ring, life: 0.55, maxLife: 0.55, maxRadius: empRadius * TILE });

    let stunned = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.x - px, e.y - py) <= empRadius) {
        e.shield = 0;
        e.hp = Math.max(1, e.hp - 12);
        e.stunTimer = 3.6;
        e.provoked = true;
        stunned += 1;
        this.spawnSparks(e.x, e.y, e.z + 0.5, '#5ceef7', 7);
      }
    }
    return stunned;
  }

  spawnDashTrail(px: number, py: number, pz: number): void {
    this.spawnSparks(px, py, pz + 0.35, '#5ceef7', 6);
  }

  private spawnSparks(gx: number, gy: number, gz: number, color: string, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color });
    const wp = g2w(gx, gy, 0);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sparkGeo, mat);
      m.position.set(wp.x, gz * FLOOR_H + 0.3, wp.z);
      this.root.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.2;
      this.sparks.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 1.5 + Math.random() * 4.0,
        vz: Math.sin(ang) * spd,
        life: 0.32 + Math.random() * 0.22,
        maxLife: 0.54
      });
    }
  }

  private fireEnemyShot(e: ActiveEnemy, tx: number, ty: number): void {
    const dx = tx - e.x;
    const dy = ty - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d;
    const ny = dy / d;
    const spd = e.def.kind === 'pursuit_interceptor' ? 14.5 : 10.5;
    const mesh = new THREE.Mesh(this.boltGeo, this.matEnemyBolt);
    const wp = g2w(e.x + nx * 0.45, e.y + ny * 0.45, e.z);
    mesh.position.set(wp.x, wp.y + 0.9, wp.z);
    mesh.rotation.y = Math.atan2(nx, ny);
    this.root.add(mesh);

    this.projectiles.push({
      mesh,
      fromPlayer: false,
      x: e.x + nx * 0.45,
      y: e.y + ny * 0.45,
      z: e.z,
      vx: nx * spd,
      vy: ny * spd,
      damage: e.def.damage,
      life: 1.15,
      hitRadius: 0.62
    });
  }

  update(p: CombatUpdateParams): void {
    const { dt, t, playerX, playerY, playerZ, playerInvuln, playerWanted, paused, onPlayerHit, onEnemyKilled } = p;
    if (paused) return;

    // 1. Update Enemies (Patrol, Pursuit AI, EMP Stun, Firing & Respawn)
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        if (e.temporary) {
          this.root.remove(e.group);
          this.enemies.splice(i, 1);
          continue;
        }
        e.respawnTimer -= dt;
        if (e.respawnTimer <= 0) {
          e.alive = true;
          e.x = e.def.x;
          e.y = e.def.y;
          e.hp = e.def.maxHp;
          e.shield = e.def.maxShield;
          e.stunTimer = 0;
          e.provoked = false;
          e.group.visible = true;
        }
        continue;
      }

      const dist = Math.hypot(playerX - e.x, playerY - e.y);
      const active = dist < 34;
      e.group.visible = active;
      if (!active) continue;

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      if (e.ringSpin) e.ringSpin.rotation.z += dt * 3.5;
      if (e.sirenL && e.sirenR) {
        const flip = Math.sin(t * 14) > 0;
        e.sirenL.material = flip ? this.matSirenRed : this.matSirenOff;
        e.sirenR.material = flip ? this.matSirenOff : this.matSirenBlue;
      }

      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        e.stunHalo.visible = true;
        e.stunHalo.rotation.z = t * 9;
        e.stunHalo.scale.setScalar(0.92 + Math.sin(t * 18) * 0.14);
      } else {
        e.stunHalo.visible = false;
        const hostileNow = !e.def.lawEnforcement || playerWanted || e.provoked;
        const aggro = hostileNow && dist <= e.def.aggroRange && Math.abs(playerZ - e.z) < 1.2;

        if (aggro) {
          const dx = playerX - e.x;
          const dy = playerY - e.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = dx / len;
          const ny = dy / len;
          e.yaw = Math.atan2(nx, ny);

          const idealDist = e.def.kind === 'pursuit_interceptor' ? 4.4 : 3.2;
          let mx = 0;
          let my = 0;
          if (len > idealDist + 0.5) {
            mx = nx;
            my = ny;
          } else if (len < idealDist - 0.8) {
            mx = -nx * 0.6;
            my = -ny * 0.6;
          } else {
            // Tactical strafe
            mx = -ny * e.strafeSign * 0.65;
            my = nx * e.strafeSign * 0.65;
          }

          const nxPos = Math.max(e.def.patrolMinX - 4, Math.min(e.def.patrolMaxX + 4, e.x + mx * e.def.speed * dt));
          const nyPos = Math.max(e.def.patrolMinY - 1.5, Math.min(e.def.patrolMaxY + 1.5, e.y + my * e.def.speed * dt));
          e.x = nxPos;
          e.y = nyPos;

          e.fireCooldown -= dt;
          if (e.fireCooldown <= 0 && dist < e.def.aggroRange + 1.5) {
            this.fireEnemyShot(e, playerX, playerY);
            e.fireCooldown = e.def.kind === 'pursuit_interceptor' ? 0.95 : 1.25;
            if (Math.random() < 0.35) e.strafeSign = e.strafeSign === 1 ? -1 : 1;
          }
        } else {
          // Patrol along designated turf / viaduct lane
          e.x += e.patrolDir * e.def.speed * 0.45 * dt;
          if (e.x >= e.def.patrolMaxX) e.patrolDir = -1;
          if (e.x <= e.def.patrolMinX) e.patrolDir = 1;
          e.yaw = e.patrolDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        }
      }

      // Sync 3D transform & health/shield bars
      const wp = g2w(e.x, e.y, e.z);
      const hoverY = e.def.kind === 'directorate_drone' ? Math.sin(t * 4.0 + e.phase) * 0.12
        : e.def.kind === 'pursuit_interceptor' ? 0.14 + Math.sin(t * 4.5 + e.phase) * 0.04 : 0;
      e.group.position.set(wp.x, wp.y + hoverY, wp.z);
      e.group.rotation.y = e.yaw;

      const hpRatio = Math.max(0.01, e.hp / e.def.maxHp);
      e.hpBarFill.scale.x = hpRatio;
      if (e.def.maxShield > 0) {
        e.shdBarFill.visible = e.shield > 0;
        e.shdBarFill.scale.x = Math.max(0.01, e.shield / e.def.maxShield);
      }
    }

    // 2. Update Projectiles & Hit Detection
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      const wp = g2w(pr.x, pr.y, pr.z);
      pr.mesh.position.set(wp.x, wp.y + 0.85, wp.z);

      let hit = false;
      if (pr.fromPlayer) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const r = e.def.kind === 'pursuit_interceptor' ? 1.1 : pr.hitRadius;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) <= r) {
            hit = true;
            e.provoked = true;
            e.hitFlash = 1.0;
            let rem = pr.damage;
            if (e.shield > 0) {
              const absorbed = Math.min(e.shield, rem);
              e.shield -= absorbed;
              rem -= absorbed;
              this.spawnSparks(e.x, e.y, e.z + 0.5, '#5ceef7', 4);
            }
            if (rem > 0) {
              e.hp -= rem;
              this.spawnSparks(e.x, e.y, e.z + 0.45, '#ffaa44', 5);
            }
            if (e.hp <= 0) {
              e.alive = false;
              e.group.visible = false;
              e.respawnTimer = 45;
              this.spawnSparks(e.x, e.y, e.z + 0.55, '#ff683b', 16);
              this.spawnSparks(e.x, e.y, e.z + 0.55, '#5ceef7', 8);
              onEnemyKilled({
                id: e.def.id,
                name: e.def.name,
                kind: e.def.kind,
                rewardCr: e.def.rewardCr,
                factionOnKill: e.def.factionOnKill,
                repOnKill: e.def.repOnKill
              });
            }
            break;
          }
        }
      } else {
        if (!playerInvuln && Math.abs(playerZ - pr.z) < 1.1 && Math.hypot(playerX - pr.x, playerY - pr.y) <= pr.hitRadius) {
          hit = true;
          this.spawnSparks(playerX, playerY, playerZ + 0.45, '#ff4858', 6);
          onPlayerHit(pr.damage, 'Hostile Fire');
        }
      }

      if (hit || pr.life <= 0) {
        this.root.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 3. Update Explosion / Hit Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      sp.vy -= 12 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y = Math.max(0.05, sp.mesh.position.y + sp.vy * dt);
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.scale.setScalar(Math.max(0.05, sp.life / sp.maxLife));
      if (sp.life <= 0) {
        this.root.remove(sp.mesh);
        this.sparks.splice(i, 1);
      }
    }

    // 4. Update Expanding EMP Shockwaves
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= dt;
      const prog = 1 - Math.max(0, w.life / w.maxLife);
      w.mesh.scale.setScalar(0.35 + prog * w.maxRadius);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.9;
      if (w.life <= 0) {
        this.root.remove(w.mesh);
        (w.mesh.material as THREE.Material).dispose();
        this.waves.splice(i, 1);
      }
    }
  }
}
