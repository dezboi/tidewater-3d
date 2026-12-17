import * as THREE from 'three';
import type { MaterialSet } from './MaterialLibrary';

// ============================================================================
// MILESTONE 1.4 — SCULPTED 3D MODELS FOR ALL 5 VEHICLE & SHIP TIERS
// Matches concept references: Rust-Runner Bike (IMG_3240), Strider Hover Bike
// (IMG_3247), Bluffs Hover Car (IMG_3249), Nomad Shuttle (IMG_3245), and
// Vanguard Interplanetary Ship (IMG_3246).
// ============================================================================

export interface VehicleRig {
  group: THREE.Group;
  plumes: THREE.Mesh[];
  underglow?: THREE.Sprite;
  wheels?: THREE.Object3D[];
  handlebars?: THREE.Object3D;
  canopyPivot?: THREE.Group;
  hoverRing?: THREE.Object3D;
}

function makeGlowSprite(tex: THREE.Texture, scaleX: number, scaleY: number, opacity: number): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity,
    depthWrite: false
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleX, scaleY, 1);
  return sp;
}

export function buildRustRunnerBike(mats: MaterialSet): VehicleRig {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1b1f24', roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#8f98a0', roughness: 0.45, metalness: 0.7 });
  const bagMat = new THREE.MeshStandardMaterial({ color: '#6b4d38', roughness: 0.88 });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ff4842' });

  const makeWheel = () => {
    const wg = new THREE.Group();
    const tireGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.16, 14);
    tireGeo.rotateZ(Math.PI * 0.5);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    // Spoke cross-bar so wheel spin is clearly visible!
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.05), rimMat);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.34), rimMat);
    wg.add(tire, spoke, spoke2);
    return wg;
  };

  // Chunky front & rear tires (aligned along +Z forward)
  const wFront = makeWheel();
  wFront.position.set(0, 0.24, 0.52);
  const wRear = makeWheel();
  wRear.position.set(0, 0.24, -0.50);

  // Frame, engine block, footpegs & teardrop fuel tank
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.56), mats.dark_steel);
  engine.position.set(0, 0.34, 0.0); engine.castShadow = true;
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.52), mats.container_rust);
  tank.position.set(0, 0.54, 0.14); tank.castShadow = true;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.44), tireMat);
  seat.position.set(0, 0.50, -0.26);
  const pegs = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.54, 6), mats.pipe);
  pegs.rotation.z = Math.PI * 0.5; pegs.position.set(0, 0.24, -0.10);

  // Steerable front fork + handlebars + warm headlight
  const steerGrp = new THREE.Group();
  steerGrp.position.set(0, 0.56, 0.38);
  const fork = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.08), mats.pipe);
  fork.position.set(0, -0.08, 0.06); fork.rotation.x = -0.32;
  const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.64, 8), mats.pipe);
  bars.rotation.z = Math.PI * 0.5; bars.position.set(0, 0.18, -0.04);
  const headlight = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), mats.amber);
  headlight.position.set(0, 0.06, 0.16);
  const headGlow = makeGlowSprite(mats.glowAmberTex, 1.1, 1.1, 0.55);
  headGlow.position.set(0, 0.02, 0.27);
  steerGrp.add(fork, bars, headlight, headGlow);

  // Twin leather courier saddlebags & taillight
  for (const sx of [-0.22, 0.22]) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.34), bagMat);
    bag.position.set(sx, 0.42, -0.44); bag.castShadow = true;
    g.add(bag);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.06), tailMat);
  tail.position.set(0, 0.5, -0.66);

  g.add(wFront, wRear, engine, tank, seat, pegs, steerGrp, tail);
  return { group: g, plumes: [], wheels: [wFront, wRear], handlebars: steerGrp };
}

export function buildStriderHoverBike(mats: MaterialSet): VehicleRig {
  const g = new THREE.Group();
  const plumes: THREE.Mesh[] = [];

  // Sleek angular chassis + twin forward intake nacelles
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 1.32), mats.container_teal);
  hull.position.set(0, 0.38, 0.04); hull.castShadow = true;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.48), mats.dark_steel);
  seat.position.set(0, 0.51, -0.22);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.48), mats.container_slate);
  nose.position.set(0, 0.36, 0.78); nose.rotation.x = 0.14;
  const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.20, 0.34), mats.bluffs_glass);
  windscreen.position.set(0, 0.54, 0.38); windscreen.rotation.x = -0.45;

  const bars = new THREE.Group();
  bars.position.set(0, 0.62, 0.28);
  const barRod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 8), mats.pipe);
  barRod.rotation.z = Math.PI * 0.5;
  bars.add(barRod);

  // Twin side repulsor pods & glowing cyan under-strips
  for (const sx of [-0.28, 0.28]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.92), mats.dark_steel);
    pod.position.set(sx, 0.32, 0.08);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.78), mats.cyan);
    strip.position.set(sx, 0.22, 0.08);
    // Rear thruster cone
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.45, 8), mats.cyan);
    plume.rotation.x = -Math.PI * 0.5;
    plume.position.set(sx * 0.75, 0.34, -0.82);
    plumes.push(plume);
    g.add(pod, strip, plume);
  }

  // Cyan hover ring & soft additive underglow
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.54, 22),
    new THREE.MeshBasicMaterial({ color: '#5ceef7', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
  );
  ring.rotation.x = -Math.PI * 0.5; ring.position.y = 0.05;
  const glow = makeGlowSprite(mats.glowCyanTex, 2.2, 2.2, 0.55);
  glow.position.set(0, 0.18, 0);

  g.add(hull, seat, nose, windscreen, bars, ring, glow);
  return { group: g, plumes, underglow: glow, handlebars: bars, hoverRing: ring };
}

export function buildBluffsHoverCar(mats: MaterialSet): VehicleRig {
  const g = new THREE.Group();
  const plumes: THREE.Mesh[] = [];
  const tailMat = new THREE.MeshStandardMaterial({ color: '#ff5c5c', emissive: '#ff3b3b', emissiveIntensity: 1.6 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: '#18222c', roughness: 0.85, metalness: 0.2 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#2b3946', roughness: 0.78 });
  const canopyGlassMat = new THREE.MeshStandardMaterial({
    color: '#5ca9c4',
    emissive: '#143140',
    emissiveIntensity: 0.4,
    roughness: 0.12,
    metalness: 0.35,
    transparent: true,
    opacity: 0.46
  });

  // Sculpted white aero coupe lower body + tapered hood + fenders (IMG_3249)
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.30, 2.15), mats.bluffs_white);
  lower.position.set(0, 0.32, 0); lower.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.55), mats.bluffs_white);
  nose.position.set(0, 0.32, 1.18); nose.rotation.x = 0.18;
  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.26, 0.58), mats.bluffs_white);
  rearDeck.position.set(0, 0.42, -1.04);

  // Recessed cockpit interior (visible through translucent canopy AND when canopy opens!)
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 1.16), cabinMat);
  cabinFloor.position.set(0, 0.46, -0.06);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.18, 0.24), cabinMat);
  dash.position.set(0, 0.58, 0.44);
  const holoDash = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.06), mats.cyan);
  holoDash.position.set(0, 0.66, 0.34);
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.10, 0.05), mats.pipe);
  yoke.position.set(0.16, 0.66, 0.24);
  for (const sx of [0.18, -0.22]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.10), seatMat);
    seatBack.position.set(sx, 0.64, -0.34); seatBack.rotation.x = -0.18;
    g.add(seatBack);
  }

  // Articulated Gull-Wing / Forward-Hinged Translucent Canopy!
  // Hinges at the front hood seam (z=+0.56, y=0.50) and swings smoothly upward on entry/exit!
  const canopyPivot = new THREE.Group();
  canopyPivot.position.set(0, 0.50, 0.56);

  const canopyGlass = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.50, 1.24), canopyGlassMat);
  canopyGlass.position.set(0, 0.27, -0.60);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.07, 0.90), mats.bluffs_white);
  roof.position.set(0, 0.54, -0.64); roof.castShadow = true;
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.50, 0.07), mats.bluffs_white);
  pillarL.position.set(0.47, 0.27, -0.05); pillarL.rotation.x = -0.32;
  const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.50, 0.07), mats.bluffs_white);
  pillarR.position.set(-0.47, 0.27, -0.05); pillarR.rotation.x = -0.32;
  const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.035, 1.24), mats.cyan);
  canopyTrim.position.set(0, 0.03, -0.60);
  canopyPivot.add(canopyGlass, roof, pillarL, pillarR, canopyTrim);

  // Cyan side skirt lightbars + forward headlights + red tailbar
  for (const sx of [-0.62, 0.62]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 1.75), mats.cyan);
    trim.position.set(sx, 0.24, 0);
    g.add(trim);
  }
  const headbar = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.08), mats.cyan);
  headbar.position.set(0, 0.36, 1.42);
  const tailbar = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.08), tailMat);
  tailbar.position.set(0, 0.46, -1.32);

  // Soft glowing hover ring + additive cyan underglow
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.88, 28),
    new THREE.MeshBasicMaterial({ color: '#5ceef7', side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
  );
  ring.rotation.x = -Math.PI * 0.5; ring.position.y = 0.04;
  const glow = makeGlowSprite(mats.glowCyanTex, 3.2, 3.2, 0.62);
  glow.position.set(0, 0.18, 0);

  g.add(lower, nose, rearDeck, cabinFloor, dash, holoDash, yoke, canopyPivot, headbar, tailbar, ring, glow);
  return { group: g, plumes, underglow: glow, canopyPivot, hoverRing: ring };
}

function addArticulatedLeg(parent: THREE.Group, x: number, z: number, side: number, mats: MaterialSet, scale = 1): void {
  const hip = new THREE.Mesh(new THREE.BoxGeometry(0.45 * scale, 0.48 * scale, 0.42 * scale), mats.hull_white);
  hip.position.set(x, 0.92 * scale, z); hip.castShadow = true;
  const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.13 * scale, 0.92 * scale, 8), mats.dark_steel);
  piston.position.set(x, 0.46 * scale, z + side * 0.18 * scale);
  piston.rotation.x = side * 0.22;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.66 * scale, 0.12 * scale, 0.68 * scale), mats.pipe);
  pad.position.set(x, 0.06 * scale, z + side * 0.28 * scale); pad.castShadow = true;
  parent.add(hip, piston, pad);
}

// Nomad Planetary Shuttle (faithfully modeled after IMG_3245!)
export function buildNomadShuttle(mats: MaterialSet): VehicleRig {
  const g = new THREE.Group();
  const plumes: THREE.Mesh[] = [];

  // 4 Heavy articulated hydraulic landing legs
  addArticulatedLeg(g, -1.25, -1.05, -1, mats, 1.0);
  addArticulatedLeg(g, -1.25,  1.05,  1, mats, 1.0);
  addArticulatedLeg(g,  1.25, -1.05, -1, mats, 1.0);
  addArticulatedLeg(g,  1.25,  1.05,  1, mats, 1.0);

  // Main off-white weathered spacecraft fuselage + lower armored belly
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.48, 2.3), mats.hull_white);
  body.position.set(0.1, 1.38, 0); body.castShadow = true; body.receiveShadow = true;
  const belly = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.36, 2.15), mats.dark_steel);
  belly.position.set(0.1, 0.62, 0);
  const roofSpine = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 1.65), mats.hull_white);
  roofSpine.position.set(0.25, 2.22, 0); roofSpine.castShadow = true;

  // Sloped twin-seat cockpit nose + glowing cyan instrument dash
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 2.18), mats.hull_white);
  nose.position.set(-2.35, 1.02, 0); nose.castShadow = true;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.92, 1.98), mats.bluffs_glass);
  glass.position.set(-2.12, 1.56, 0); glass.rotation.z = 0.42;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 1.55), mats.cyan);
  dash.position.set(-2.15, 1.38, 0);

  // Side airlock hatch + glowing blue doorway strip + fold-down boarding step
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.15, 0.12), mats.pipe);
  hatch.position.set(0.25, 1.24, 1.16);
  const hatchLight = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.14), mats.cyan);
  hatchLight.position.set(0.25, 1.88, 1.18);
  const step = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.42), mats.grate);
  step.position.set(0.25, 0.56, 1.32);

  // Roof radiator vent + comms antennas + headlights
  const vent = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 1.1), mats.dark_steel);
  vent.position.set(1.2, 2.36, 0);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.95, 6), mats.pipe);
  ant.position.set(0.6, 2.75, -0.5);
  for (const sz of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.26), mats.cyan);
    hl.position.set(-2.92, 0.95, sz);
    g.add(hl);
  }

  // Twin rear thruster nacelles + animated cyan plasma glow
  for (const sz of [-0.62, 0.62]) {
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.55, 12), mats.dark_steel);
    noz.rotation.z = Math.PI * 0.5; noz.position.set(2.38, 1.42, sz);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 10), mats.cyan);
    plume.rotation.z = -Math.PI * 0.5; plume.position.set(3.05, 1.42, sz);
    const glow = makeGlowSprite(mats.glowCyanTex, 2.0, 2.0, 0.65);
    glow.position.set(2.75, 1.42, sz);
    plumes.push(plume);
    g.add(noz, plume, glow);
  }

  g.add(body, belly, roofSpine, nose, glass, dash, hatch, hatchLight, step, vent, ant);
  return { group: g, plumes };
}

// Vanguard Interplanetary Ship (faithfully modeled after IMG_3246!)
export function buildVanguardStarship(mats: MaterialSet): VehicleRig {
  const g = new THREE.Group();
  const plumes: THREE.Mesh[] = [];

  // 4 Heavy quad articulated landing gear
  addArticulatedLeg(g, -1.6, -1.55, -1, mats, 1.25);
  addArticulatedLeg(g, -1.6,  1.55,  1, mats, 1.25);
  addArticulatedLeg(g,  1.5, -1.55, -1, mats, 1.25);
  addArticulatedLeg(g,  1.5,  1.55,  1, mats, 1.25);

  // Massive multi-segment armored hull + stepped bridge + cargo spine
  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.72, 2.95), mats.hull_white);
  mainHull.position.set(-0.1, 1.72, 0); mainHull.castShadow = true; mainHull.receiveShadow = true;
  const lowerBelly = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.55, 2.55), mats.dark_steel);
  lowerBelly.position.set(-0.1, 0.85, 0);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.78, 1.95), mats.hull_white);
  bridge.position.set(0.3, 2.95, 0); bridge.castShadow = true;

  // Armored forward prow + angled panoramic cockpit canopy
  const prow = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.15, 2.25), mats.hull_white);
  prow.position.set(-3.35, 1.42, 0); prow.castShadow = true;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.85, 1.92), mats.bluffs_glass);
  canopy.position.set(-3.05, 2.15, 0); canopy.rotation.z = 0.34;

  // Ventral twin-barrel turret underneath prow
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.34, 10), mats.dark_steel);
  turretBase.position.set(-3.1, 0.72, 0);
  for (const sz of [-0.14, 0.14]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.25, 8), mats.pipe);
    barrel.rotation.z = Math.PI * 0.5; barrel.position.set(-3.75, 0.68, sz);
    g.add(barrel);
  }
  // Forward floodlights
  for (const sz of [-0.8, 0.8]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.28), mats.amber);
    fl.position.set(-4.22, 1.38, sz);
    g.add(fl);
  }

  // Strapped olive-green exterior cargo pods & yellow/ochre side catwalks on both flanks
  for (const sz of [-1.62, 1.62]) {
    const pod1 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.92, 0.68), mats.hull_olive);
    pod1.position.set(0.35, 1.85, sz); pod1.castShadow = true;
    const pod2 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.92, 0.68), mats.hull_olive);
    pod2.position.set(-0.92, 1.85, sz); pod2.castShadow = true;
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.38), mats.ochre);
    catwalk.position.set(-0.2, 1.28, sz + Math.sign(sz) * 0.34);
    g.add(pod1, pod2, catwalk);
  }

  // Roof communications dish & antenna
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.12, 0.22, 12), mats.bluffs_white);
  dish.position.set(1.0, 3.55, -0.55); dish.rotation.z = 0.45;
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.25, 6), mats.pipe);
  ant.position.set(-1.6, 3.05, 0.45);

  // Quad massive ochre-cowled rear thrusters with blue-amber plasma plumes!
  const enginePositions: [number, number][] = [
    [2.25, -1.62], [2.25, 1.62], [1.28, -1.62], [1.28, 1.62]
  ];
  for (const [ey, ez] of enginePositions) {
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 2.2, 12), mats.ochre);
    cowl.rotation.z = Math.PI * 0.5; cowl.position.set(3.25, ey, ez); cowl.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.32, 12), mats.dark_steel);
    collar.rotation.z = Math.PI * 0.5; collar.position.set(4.25, ey, ez);

    // Inner amber core + outer cyan plasma plume
    const innerPlume = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.25, 10), mats.amber);
    innerPlume.rotation.z = -Math.PI * 0.5; innerPlume.position.set(4.85, ey, ez);
    const outerPlume = new THREE.Mesh(new THREE.ConeGeometry(0.48, 2.05, 10), mats.cyan);
    outerPlume.rotation.z = -Math.PI * 0.5; outerPlume.position.set(5.2, ey, ez);
    const glow = makeGlowSprite(mats.glowCyanTex, 2.8, 2.8, 0.55);
    glow.position.set(4.8, ey, ez);

    plumes.push(innerPlume, outerPlume);
    g.add(cowl, collar, innerPlume, outerPlume, glow);
  }

  g.add(mainHull, lowerBelly, bridge, prow, canopy, turretBase, dish, ant);
  return { group: g, plumes };
}
