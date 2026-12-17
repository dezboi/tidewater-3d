import * as THREE from 'three';
import type { MaterialSet } from './MaterialLibrary';

// ============================================================================
// MILESTONE 1.5 — ARTICULATED PLAYER CHARACTER RIG & PROCEDURAL ANIMATOR
// Full hierarchical joints (pelvis, torso, head, shoulders, elbows, hips,
// knees, boots) supporting idle breathing, walk cycle, stair climbing/descent,
// interact reach, bike/hover-bike leg-swing mount & seated riding, and
// gull-wing hover-car entry/exit & seated driving.
// ============================================================================

export type PlayerAnimMode =
  | 'idle'
  | 'walk'
  | 'stairs_up'
  | 'stairs_down'
  | 'stairs_idle'
  | 'mount_bike'
  | 'dismount_bike'
  | 'ride_bike'
  | 'ride_hover_bike'
  | 'enter_car'
  | 'exit_car'
  | 'drive_car';

export interface PlayerAnimInput {
  mode: PlayerAnimMode;
  speed: number;           // horizontal ground speed (tiles/sec)
  steer: number;           // -1..1 turn rate for leaning & steering
  transitionT: number;     // 0..1 progress during mount/dismount/enter/exit
  interactPulse: number;   // 0..1 decaying reach animation on [E]
  dt: number;
  t: number;
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export class PlayerAnimator {
  readonly root = new THREE.Group();

  private pelvis = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();

  private leftShoulder = new THREE.Group();
  private leftElbow = new THREE.Group();
  private rightShoulder = new THREE.Group();
  private rightElbow = new THREE.Group();

  private leftHip = new THREE.Group();
  private leftKnee = new THREE.Group();
  private rightHip = new THREE.Group();
  private rightKnee = new THREE.Group();

  private walkPhase = 0;
  private prevMode: PlayerAnimMode = 'idle';

  constructor(mats: MaterialSet) {
    const jacketMat = new THREE.MeshStandardMaterial({ color: '#d8823c', roughness: 0.72, metalness: 0.08 });
    const vestMat = new THREE.MeshStandardMaterial({ color: '#2b333c', roughness: 0.78, metalness: 0.25 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#394652', roughness: 0.85, metalness: 0.06 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#21262c', roughness: 0.76, metalness: 0.25 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: '#242a30', roughness: 0.8, metalness: 0.15 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#f5be62', roughness: 0.5 });

    // Pelvis sits at y=0.56 so boots kiss y=0.00 cleanly
    this.pelvis.position.set(0, 0.56, 0);
    this.root.add(this.pelvis);

    const hipCore = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.20), vestMat);
    hipCore.castShadow = true;
    this.pelvis.add(hipCore);

    // --- TORSO + COURIER PACK ---
    this.torso.position.set(0, 0.05, 0);
    this.pelvis.add(this.torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.22), jacketMat);
    chest.position.set(0, 0.19, 0);
    chest.castShadow = true;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.20), vestMat);
    collar.position.set(0, 0.36, 0);
    const chestStrap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 0.235), vestMat);
    chestStrap.position.set(0.05, 0.19, 0);
    chestStrap.rotation.z = 0.28;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.04), mats.amber);
    buckle.position.set(0, 0.03, 0.11);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.15), mats.container_teal);
    pack.position.set(0, 0.21, -0.17);
    pack.castShadow = true;
    const packStrip = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.04, 0.03), mats.cyan);
    packStrip.position.set(0, 0.29, -0.25);
    this.torso.add(chest, collar, chestStrap, buckle, pack, packStrip);

    // --- HEAD / HELMET + GLOWING VISOR ---
    this.head.position.set(0, 0.40, 0);
    this.torso.add(this.head);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 12), mats.dark_steel);
    helmet.position.set(0, 0.12, 0);
    helmet.castShadow = true;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.24), stripeMat);
    crest.position.set(0, 0.26, -0.02);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.085, 0.12), mats.cyan);
    visor.position.set(0, 0.12, 0.11);
    this.head.add(helmet, crest, visor);

    // --- LEFT & RIGHT ARMS (character left = +X, right = -X when facing +Z) ---
    const buildArm = (shoulder: THREE.Group, elbow: THREE.Group, sideX: number) => {
      shoulder.position.set(sideX * 0.22, 0.32, 0);
      this.torso.add(shoulder);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.21, 0.095), jacketMat);
      upper.position.set(0, -0.095, 0);
      upper.castShadow = true;
      shoulder.add(upper);

      elbow.position.set(0, -0.20, 0);
      shoulder.add(elbow);

      const fore = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.17, 0.082), vestMat);
      fore.position.set(0, -0.08, 0);
      fore.castShadow = true;
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, 0.085), gloveMat);
      hand.position.set(0, -0.18, 0.01);
      elbow.add(fore, hand);
    };
    buildArm(this.leftShoulder, this.leftElbow, 1);
    buildArm(this.rightShoulder, this.rightElbow, -1);

    // --- LEFT & RIGHT LEGS ---
    const buildLeg = (hip: THREE.Group, knee: THREE.Group, sideX: number) => {
      hip.position.set(sideX * 0.10, -0.02, 0);
      this.pelvis.add(hip);

      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.27, 0.12), pantsMat);
      thigh.position.set(0, -0.135, 0);
      thigh.castShadow = true;
      hip.add(thigh);

      knee.position.set(0, -0.27, 0);
      hip.add(knee);

      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.21, 0.105), pantsMat);
      shin.position.set(0, -0.105, 0);
      shin.castShadow = true;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.185), bootMat);
      boot.position.set(0, -0.228, 0.035);
      boot.castShadow = true;
      knee.add(shin, boot);
    };
    buildLeg(this.leftHip, this.leftKnee, 1);
    buildLeg(this.rightHip, this.rightKnee, -1);
  }

  update(input: PlayerAnimInput): void {
    const { mode, speed, steer, transitionT, interactPulse, dt, t } = input;
    const blend = Math.min(1, dt * 16);

    // Advance rhythmic walk/stair cycle proportional to movement speed
    if (mode === 'walk') {
      this.walkPhase += Math.max(2.2, speed * 3.0) * dt;
    } else if (mode === 'stairs_up' || mode === 'stairs_down') {
      this.walkPhase += Math.max(2.6, speed * 3.4) * dt;
    }

    // Target pose variables (anatomical conventions for +Z forward:
    // hip/shoulder X < 0 = swing forward, knee X > 0 = bend backward, elbow X < 0 = bend forward)
    let rootX = 0, rootY = 0, rootZ = 0, rootYaw = 0;
    let pelvisY = 0.56;
    let torsoX = 0, torsoY = 0, torsoZ = 0;
    let headX = 0, headY = 0;

    let lHipX = 0, lHipZ = 0, lKneeX = 0.05;
    let rHipX = 0, rHipZ = 0, rKneeX = 0.05;
    let lShX = 0, lShZ = 0.07, lElbX = -0.14;
    let rShX = 0, rShZ = -0.07, rElbX = -0.14;

    if (mode === 'idle') {
      const breath = Math.sin(t * 2.2);
      pelvisY = 0.56 + breath * 0.012;
      torsoX = 0.03 + breath * 0.015;
      headY = Math.sin(t * 0.75) * 0.18;
      lShX = 0.04; rShX = -0.04;
      lElbX = -0.22; rElbX = -0.22;
      lKneeX = 0.06; rKneeX = 0.06;
    } else if (mode === 'walk') {
      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);
      const amp = Math.min(1, 0.45 + speed * 0.18);

      // Double-frequency vertical stride bob + slight athletic forward lean
      pelvisY = 0.56 + Math.abs(c) * 0.048 * amp;
      torsoX = 0.13 * amp;
      torsoY = -s * 0.11 * amp;
      torsoZ = -steer * 0.08;
      headY = steer * 0.22;

      // Legs: forward swing bends knee crisply; stance leg extends
      lHipX = -s * 0.72 * amp;
      rHipX = s * 0.72 * amp;
      lKneeX = Math.max(0.06, (c * 0.45 + 0.35) * amp + (s > 0 ? s * 0.42 * amp : 0.08));
      rKneeX = Math.max(0.06, (-c * 0.45 + 0.35) * amp + (s < 0 ? -s * 0.42 * amp : 0.08));

      // Counter-phase arm swing with natural elbow flex
      lShX = s * 0.62 * amp;
      rShX = -s * 0.62 * amp;
      lElbX = -0.28 - Math.max(0, -s) * 0.48 * amp;
      rElbX = -0.28 - Math.max(0, s) * 0.48 * amp;
      lShZ = 0.09; rShZ = -0.09;
    } else if (mode === 'stairs_up') {
      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);
      // High-knee stair climb: pronounced step lift, forward torso lean, pumping arms!
      pelvisY = 0.52 + Math.abs(c) * 0.068;
      torsoX = 0.28;
      torsoY = -s * 0.13;
      headX = -0.14; // keep eyes looking up the stairs

      const lLift = Math.max(0, s);
      const rLift = Math.max(0, -s);
      lHipX = -0.22 - lLift * 0.96 + rLift * 0.28;
      rHipX = -0.22 - rLift * 0.96 + lLift * 0.28;
      lKneeX = 0.18 + lLift * 1.18 + Math.max(0, c) * 0.25;
      rKneeX = 0.18 + rLift * 1.18 + Math.max(0, -c) * 0.25;

      // Pumping bent arms for climbing balance
      lShX = s * 0.68 - 0.15;
      rShX = -s * 0.68 - 0.15;
      lElbX = -0.78 - Math.max(0, -s) * 0.32;
      rElbX = -0.78 - Math.max(0, s) * 0.32;
      lShZ = 0.14; rShZ = -0.14;
    } else if (mode === 'stairs_down') {
      const s = Math.sin(this.walkPhase);
      const c = Math.cos(this.walkPhase);
      // Controlled stair descent: upright braced torso, reaching step-down knees
      pelvisY = 0.53 + Math.abs(c) * 0.05;
      torsoX = -0.06;
      torsoY = -s * 0.09;
      headX = 0.16; // glance down at steps

      const lStep = Math.max(0, s);
      const rStep = Math.max(0, -s);
      lHipX = -0.15 - lStep * 0.55 + rStep * 0.22;
      rHipX = -0.15 - rStep * 0.55 + lStep * 0.22;
      lKneeX = 0.35 + rStep * 0.72;
      rKneeX = 0.35 + lStep * 0.72;

      lShX = s * 0.38; rShX = -s * 0.38;
      lShZ = 0.22; rShZ = -0.22; // arms slightly out for balance
      lElbX = -0.45; rElbX = -0.45;
    } else if (mode === 'stairs_idle') {
      // Staggered stance on a stair step: left foot perched higher on the step ahead
      pelvisY = 0.54 + Math.sin(t * 2.0) * 0.01;
      torsoX = 0.10;
      lHipX = -0.46; lKneeX = 0.72;
      rHipX = 0.12; rKneeX = 0.18;
      lElbX = -0.28; rElbX = -0.28;
    } else if (mode === 'ride_bike' || mode === 'ride_hover_bike') {
      const isHover = mode === 'ride_hover_bike';
      const microBob = Math.sin(t * (isHover ? 6.5 : 14)) * (speed > 0.2 ? 0.016 : 0.006);
      // Seated directly on the bike saddle, leaning forward, legs straddling chassis, hands on handlebars!
      rootY = isHover ? 0.04 : 0.0;
      rootZ = isHover ? -0.18 : -0.24;
      pelvisY = (isHover ? 0.56 : 0.62) + microBob;

      torsoX = isHover ? 0.56 : 0.42;
      torsoZ = -steer * 0.18;
      headX = isHover ? -0.34 : -0.26;
      headY = steer * 0.32;

      // Straddling outward & knees tucked to footpegs
      lHipX = isHover ? -0.45 : -0.62;
      rHipX = isHover ? -0.45 : -0.62;
      lHipZ = 0.36;
      rHipZ = -0.36;
      lKneeX = isHover ? 1.25 : 1.15;
      rKneeX = isHover ? 1.25 : 1.15;

      // Arms reaching forward gripping the handlebars + slight steering offset
      lShX = -1.02 + steer * 0.12;
      rShX = -1.02 - steer * 0.12;
      lShZ = 0.18; rShZ = -0.18;
      lElbX = -0.26; rElbX = -0.26;
    } else if (mode === 'mount_bike' || mode === 'dismount_bike') {
      // Smooth 0->1 swing-leg-over-saddle mount (reversed for dismount!)
      const p = mode === 'mount_bike' ? clamp01(transitionT) : 1 - clamp01(transitionT);
      const stepIn = smoothstep(0.0, 0.85, p);
      const legArc = Math.sin(p * Math.PI); // peaks mid-swing!

      rootX = lerp(0.58, 0, stepIn);
      rootZ = lerp(-0.18, -0.24, stepIn);
      rootYaw = lerp(-0.45, 0, smoothstep(0.25, 0.9, p));
      pelvisY = lerp(0.56, 0.62, stepIn) + legArc * 0.08;

      torsoX = lerp(0.08, 0.42, stepIn) + legArc * 0.12;
      headX = lerp(0, -0.26, stepIn);

      // Left leg stays planted on ground side then slides onto footpeg
      lHipX = lerp(-0.08, -0.62, stepIn);
      lHipZ = lerp(0.08, 0.36, stepIn);
      lKneeX = lerp(0.12, 1.15, stepIn);

      // Right leg swings high out and over the saddle!
      rHipX = lerp(0.0, -0.62, stepIn) - legArc * 0.55;
      rHipZ = lerp(-0.05, -0.36, stepIn) - legArc * 0.85;
      rKneeX = lerp(0.10, 1.15, stepIn) + legArc * 0.45;

      // Hands reach out to steady the handlebars early
      lShX = lerp(-0.25, -1.02, smoothstep(0.1, 0.8, p));
      rShX = lerp(-0.25, -1.02, smoothstep(0.15, 0.85, p));
      lElbX = -0.30; rElbX = -0.30;
    } else if (mode === 'drive_car') {
      // Visibly seated inside the Bluffs Hover Car translucent cabin, hands on cyan steering yoke!
      rootX = 0.16; // driver seat offset slightly toward +X (left-hand drive)
      rootY = 0.0;
      rootZ = -0.10;
      pelvisY = 0.26;

      torsoX = -0.10; // relaxed reclined bucket-seat posture
      torsoZ = -steer * 0.10;
      headX = 0.06;
      headY = steer * 0.34;

      // Seated legs forward into footwell
      lHipX = -1.42; rHipX = -1.42;
      lHipZ = 0.10; rHipZ = -0.10;
      lKneeX = 1.18; rKneeX = 1.18;

      // Hands holding steering wheel/yoke, rotating with steering
      lShX = -0.96 + steer * 0.16;
      rShX = -0.96 - steer * 0.16;
      lShZ = -0.06; rShZ = 0.06;
      lElbX = -0.52; rElbX = -0.52;
    } else if (mode === 'enter_car' || mode === 'exit_car') {
      // 3-phase sequence synchronized with gull-wing canopy opening (0..0.32),
      // duck-and-slide into driver seat (0.28..0.78), and canopy closing (0.72..1.0)!
      const p = mode === 'enter_car' ? clamp01(transitionT) : 1 - clamp01(transitionT);
      const slideIn = smoothstep(0.24, 0.78, p);
      const duck = Math.sin(smoothstep(0.18, 0.82, p) * Math.PI);

      rootX = lerp(0.95, 0.16, slideIn);
      rootZ = lerp(-0.14, -0.10, slideIn);
      rootYaw = lerp(-Math.PI * 0.42, 0, smoothstep(0.45, 0.85, p));
      pelvisY = lerp(0.56, 0.26, slideIn) - duck * 0.06;

      // Duck head & torso under the open gull-wing canopy while sliding in!
      torsoX = lerp(0.05, -0.10, slideIn) + duck * 0.52;
      headX = lerp(0, 0.06, slideIn) + duck * 0.25;

      // Legs step over door sill and swing into footwell
      lHipX = lerp(-0.1, -1.42, slideIn) - duck * 0.25;
      rHipX = lerp(-0.1, -1.42, smoothstep(0.18, 0.72, p)) - duck * 0.35;
      lKneeX = lerp(0.1, 1.18, slideIn);
      rKneeX = lerp(0.1, 1.18, slideIn);

      lShX = lerp(-0.15, -0.96, slideIn);
      rShX = lerp(-0.15, -0.96, slideIn);
      lElbX = lerp(-0.22, -0.52, slideIn);
      rElbX = lerp(-0.22, -0.52, slideIn);
    }

    // Additive interact reach animation (right arm reaches out to flip switch / tap console / mine!)
    if (interactPulse > 0.01 && (mode === 'idle' || mode === 'walk' || mode === 'stairs_idle')) {
      const reach = Math.sin(interactPulse * Math.PI);
      rShX = lerp(rShX, -1.32, reach);
      rElbX = lerp(rElbX, -0.25, reach);
      torsoY = lerp(torsoY, 0.22, reach);
    }

    // Smoothly apply all joint transforms (instant root handoff when finishing dismount!)
    const isScripted = mode === 'mount_bike' || mode === 'dismount_bike' || mode === 'enter_car' || mode === 'exit_car';
    const justDismounted = (this.prevMode === 'dismount_bike' || this.prevMode === 'exit_car') && !isScripted;
    const k = isScripted ? Math.min(1, dt * 24) : blend;
    const rootK = justDismounted ? 1 : k;

    this.root.position.set(
      lerp(this.root.position.x, rootX, rootK),
      lerp(this.root.position.y, rootY, rootK),
      lerp(this.root.position.z, rootZ, rootK)
    );
    this.root.rotation.y = lerp(this.root.rotation.y, rootYaw, rootK);
    this.pelvis.position.y = lerp(this.pelvis.position.y, pelvisY, k);

    this.torso.rotation.set(
      lerp(this.torso.rotation.x, torsoX, k),
      lerp(this.torso.rotation.y, torsoY, k),
      lerp(this.torso.rotation.z, torsoZ, k)
    );
    this.head.rotation.set(
      lerp(this.head.rotation.x, headX, k),
      lerp(this.head.rotation.y, headY, k),
      0
    );

    this.leftHip.rotation.set(lerp(this.leftHip.rotation.x, lHipX, k), 0, lerp(this.leftHip.rotation.z, lHipZ, k));
    this.rightHip.rotation.set(lerp(this.rightHip.rotation.x, rHipX, k), 0, lerp(this.rightHip.rotation.z, rHipZ, k));
    this.leftKnee.rotation.x = lerp(this.leftKnee.rotation.x, lKneeX, k);
    this.rightKnee.rotation.x = lerp(this.rightKnee.rotation.x, rKneeX, k);

    this.leftShoulder.rotation.set(lerp(this.leftShoulder.rotation.x, lShX, k), 0, lerp(this.leftShoulder.rotation.z, lShZ, k));
    this.rightShoulder.rotation.set(lerp(this.rightShoulder.rotation.x, rShX, k), 0, lerp(this.rightShoulder.rotation.z, rShZ, k));
    this.leftElbow.rotation.x = lerp(this.leftElbow.rotation.x, lElbX, k);
    this.rightElbow.rotation.x = lerp(this.rightElbow.rotation.x, rElbX, k);
    this.prevMode = mode;
  }
}
