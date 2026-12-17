import * as THREE from 'three';

// ============================================================================
// MILESTONE 1.1 — HIGH-DETAIL PBR MATERIAL & PROCEDURAL TEXTURE LIBRARY
// 512x512 diffuse, bump, roughness, and emissive maps capturing the weathered
// shipping-container cyberpunk look vs. gleaming alabaster/glass Bluffs style.
// ============================================================================

export interface MaterialSet {
  // Structures
  container_rust: THREE.MeshStandardMaterial;
  container_teal: THREE.MeshStandardMaterial;
  container_slate: THREE.MeshStandardMaterial;
  utility: THREE.MeshStandardMaterial;
  basalt: THREE.MeshStandardMaterial;
  bluffs_white: THREE.MeshStandardMaterial;
  bluffs_glass: THREE.MeshStandardMaterial;
  spaceport_tower: THREE.MeshStandardMaterial;
  glass_rail: THREE.MeshStandardMaterial;

  // Ground & Water
  concrete: THREE.MeshStandardMaterial;
  dock: THREE.MeshStandardMaterial;
  sand: THREE.MeshStandardMaterial;
  quarry: THREE.MeshStandardMaterial;
  pad: THREE.MeshStandardMaterial;
  plaza_bluffs: THREE.MeshStandardMaterial;
  road: THREE.MeshStandardMaterial;
  road_bluffs: THREE.MeshStandardMaterial;
  crosswalk: THREE.MeshStandardMaterial;
  crosswalk_bluffs: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;

  // Hardware & Emissives
  dark_steel: THREE.MeshStandardMaterial;
  rust_steel: THREE.MeshStandardMaterial;
  grate: THREE.MeshStandardMaterial;
  pipe: THREE.MeshStandardMaterial;
  cyan: THREE.MeshStandardMaterial;
  amber: THREE.MeshStandardMaterial;
  red_laser: THREE.MeshStandardMaterial;
  open_laser: THREE.MeshStandardMaterial;
  ac_body: THREE.MeshStandardMaterial;
  solar: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  leaf: THREE.MeshStandardMaterial;
  palm_leaf: THREE.MeshStandardMaterial;
  ochre: THREE.MeshStandardMaterial;
  hull_white: THREE.MeshStandardMaterial;
  hull_olive: THREE.MeshStandardMaterial;
  ink_edge: THREE.LineBasicMaterial;

  // Dynamic textures we animate each frame
  waterTex: THREE.CanvasTexture;
  glowAmberTex: THREE.CanvasTexture;
  glowCyanTex: THREE.CanvasTexture;
  glowRedTex: THREE.CanvasTexture;

  setWetness(wet: boolean): void;
  getSignMat(text: string, isBluffs: boolean): THREE.MeshStandardMaterial;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function makeCorrugatedPBR(
  baseHex: string,
  accentHex: string,
  stencil: string,
  rustStrength: number
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(256, 256);
  const [rc, rctx] = makeCanvas(256, 256);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  rctx.fillStyle = '#c4c4c4';
  rctx.fillRect(0, 0, 256, 256);

  // Corrugated steel ribs (12px pitch at 256px)
  for (let x = 0; x < 256; x += 12) {
    const g = ctx.createLinearGradient(x, 0, x + 12, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.36)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.04)');
    g.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 12, 256);
  }

  // Heavy top & bottom container rail beams + corner rivets
  ctx.fillStyle = 'rgba(18, 22, 26, 0.45)';
  ctx.fillRect(0, 0, 256, 14);
  ctx.fillRect(0, 242, 256, 14);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(0, 14, 256, 2);
  ctx.fillRect(0, 240, 256, 2);

  // Vertical corner posts & bolt heads
  ctx.fillStyle = 'rgba(18, 22, 26, 0.42)';
  ctx.fillRect(0, 0, 12, 256);
  ctx.fillRect(244, 0, 12, 256);
  ctx.fillStyle = 'rgba(220, 210, 195, 0.25)';
  for (let y = 22; y < 240; y += 32) {
    ctx.fillRect(4, y, 3, 3);
    ctx.fillRect(248, y, 3, 3);
  }

  // Faded industrial container stencil number
  ctx.save();
  ctx.fillStyle = 'rgba(240, 232, 215, 0.28)';
  ctx.font = 'bold 16px ui-monospace, monospace';
  ctx.fillText(stencil, 20, 38);
  // Subtle hazard stripe corner
  ctx.fillStyle = 'rgba(235, 175, 65, 0.30)';
  for (let i = 0; i < 4; i++) ctx.fillRect(195 + i * 10, 226, 5, 11);
  ctx.restore();

  // Grime & water-runoff patina at base + top drip streaks
  const grime = ctx.createLinearGradient(0, 155, 0, 256);
  grime.addColorStop(0, 'rgba(42, 22, 12, 0)');
  grime.addColorStop(1, `rgba(42, 20, 10, ${0.56 * rustStrength})`);
  ctx.fillStyle = grime;
  ctx.fillRect(0, 155, 256, 101);

  // Deterministic rust drips & paint chips
  for (let i = 0; i < 55; i++) {
    const rx = (i * 47 + 11) % 240;
    const ry = (i * 69 + 9) % 220;
    const rw = 4 + (i % 8);
    const rh = 12 + (i % 34);
    ctx.fillStyle = i % 3 === 0 ? accentHex : `rgba(118, 54, 24, ${0.22 * rustStrength})`;
    ctx.fillRect(rx, ry, rw, rh);
    rctx.fillStyle = '#f2f2f2';
    rctx.fillRect(rx, ry, rw, rh);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 2;
  const roughnessMap = new THREE.CanvasTexture(rc);
  return { map, roughnessMap };
}

function makeBumpCorrugated(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 16);
  for (let x = 0; x < 256; x += 12) {
    const g = ctx.createLinearGradient(x, 0, x + 12, 0);
    g.addColorStop(0, '#181818');
    g.addColorStop(0.28, '#f0f0f0');
    g.addColorStop(0.65, '#8c8c8c');
    g.addColorStop(1, '#181818');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 12, 16);
  }
  return new THREE.CanvasTexture(c);
}

function makeBluffsWindowTextures(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(256, 256);
  const [ec, ectx] = makeCanvas(256, 256);

  // Tinted architectural curtain-wall glass
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#508ea8');
  g.addColorStop(0.55, '#3b738c');
  g.addColorStop(1, '#264f63');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal venetian blinds / interior glow band
  ectx.fillStyle = '#081117';
  ectx.fillRect(0, 0, 256, 256);
  const ig = ectx.createLinearGradient(0, 120, 0, 240);
  ig.addColorStop(0, 'rgba(255, 212, 140, 0.08)');
  ig.addColorStop(0.6, 'rgba(255, 212, 140, 0.45)');
  ig.addColorStop(1, 'rgba(255, 200, 115, 0.25)');
  ectx.fillStyle = ig;
  ectx.fillRect(14, 120, 228, 115);

  // Vertical mullions + diagonal glass specular reflection
  ctx.strokeStyle = 'rgba(220, 242, 255, 0.22)';
  ctx.lineWidth = 18;
  ctx.beginPath(); ctx.moveTo(-20, 220); ctx.lineTo(180, -20); ctx.stroke();

  ctx.strokeStyle = '#253542';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 250);
  ctx.beginPath();
  ctx.moveTo(85, 0); ctx.lineTo(85, 256);
  ctx.moveTo(171, 0); ctx.lineTo(171, 256);
  ctx.stroke();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function makeBluffsPanelTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#e7eff5';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(130, 152, 170, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 248);
  ctx.beginPath(); ctx.moveTo(0, 128); ctx.lineTo(256, 128); ctx.stroke();
  // Clean brushed highlight
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(140,165,185,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeConcreteTexture(light = false): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = light ? '#dbe5ed' : '#736f67';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = light ? 'rgba(105, 130, 150, 0.32)' : 'rgba(18, 22, 26, 0.4)';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 250, 250);
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.moveTo(0, 128); ctx.lineTo(256, 128); ctx.stroke();
  if (!light) {
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(0,0,0,0.08)' : i % 3 === 1 ? 'rgba(135,72,38,0.09)' : 'rgba(255,245,230,0.04)';
      ctx.fillRect((i * 71) % 236, (i * 53) % 236, 18, 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoadTextures(isBluffs: boolean, isCrosswalk = false): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(256, 256);
  const [ec, ectx] = makeCanvas(256, 256);

  ctx.fillStyle = isBluffs ? '#45515c' : '#2f353b';
  ctx.fillRect(0, 0, 256, 256);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  // Subtle asphalt grit & wheel tracks
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fillRect(46, 0, 42, 256);
  ctx.fillRect(168, 0, 42, 256);

  if (isCrosswalk) {
    ctx.fillStyle = isBluffs ? 'rgba(235, 246, 254, 0.8)' : 'rgba(195, 192, 185, 0.56)';
    for (let y = 24; y < 236; y += 44) ctx.fillRect(28, y, 200, 22);
  } else {
    // Emissive glowing cyan road dashes!
    ctx.fillStyle = '#6cf4ff';
    ctx.fillRect(122, 22, 12, 82);
    ctx.fillRect(122, 150, 12, 82);
    ectx.fillStyle = '#5eeeff';
    ectx.fillRect(120, 20, 16, 86);
    ectx.fillRect(120, 148, 16, 86);
    if (isBluffs) {
      ctx.fillStyle = 'rgba(115, 245, 255, 0.52)';
      ctx.fillRect(6, 0, 8, 256); ctx.fillRect(242, 0, 8, 256);
      ectx.fillStyle = 'rgba(92, 235, 248, 0.55)';
      ectx.fillRect(6, 0, 8, 256); ectx.fillRect(242, 0, 8, 256);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function makeWaterTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1b5356';
  ctx.fillRect(0, 0, 256, 256);
  // Layered caustic wave bands for UV scroll animation
  for (let i = 0; i < 42; i++) {
    const x = (i * 59) % 256;
    const y = (i * 37) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 210, 208, 0.16)' : 'rgba(14, 42, 46, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x, y, 32, 7, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSandTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#ccb48d';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 110; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,246,225,0.18)' : 'rgba(130,104,68,0.14)';
    ctx.fillRect((i * 67) % 244, (i * 41) % 244, 24, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGrateTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#4e4842';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#201d1a';
  ctx.lineWidth = 3;
  for (let i = -128; i < 256; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 128, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i + 128, 0); ctx.lineTo(i, 128); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlowSpriteTexture(rgbaCenter: string, rgbaMid: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, rgbaCenter);
  g.addColorStop(0.38, rgbaMid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(text: string, bg: string, fg: string, border: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(320, 64);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 320, 64);
  ctx.strokeStyle = border; ctx.lineWidth = 5; ctx.strokeRect(4, 4, 312, 56);
  ctx.fillStyle = fg; ctx.font = 'bold 26px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 160, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterialLibrary(): MaterialSet {
  const bump = makeBumpCorrugated();
  const rustPBR = makeCorrugatedPBR('#8f5133', 'rgba(168,78,34,0.34)', 'SB-04', 1.1);
  const tealPBR = makeCorrugatedPBR('#4b787d', 'rgba(135,68,36,0.28)', 'TW-19', 0.9);
  const slatePBR = makeCorrugatedPBR('#55616e', 'rgba(110,60,34,0.26)', 'SP-08', 0.8);
  const utilPBR = makeCorrugatedPBR('#6d6960', 'rgba(90,62,42,0.24)', 'PWR', 0.7);
  const bluffsWin = makeBluffsWindowTextures();
  const bluffsPanel = makeBluffsPanelTexture();
  const roadSlums = makeRoadTextures(false, false);
  const roadBluffs = makeRoadTextures(true, false);
  const crossSlums = makeRoadTextures(false, true);
  const crossBluffs = makeRoadTextures(true, true);
  const waterTex = makeWaterTexture();

  const concrete = new THREE.MeshStandardMaterial({ map: makeConcreteTexture(false), roughness: 0.9, metalness: 0.05 });
  const plaza_bluffs = new THREE.MeshStandardMaterial({ map: makeConcreteTexture(true), roughness: 0.42, metalness: 0.12 });
  const road = new THREE.MeshStandardMaterial({ map: roadSlums.map, emissiveMap: roadSlums.emissiveMap, emissive: '#62f2ff', emissiveIntensity: 1.35, roughness: 0.72, metalness: 0.16 });
  const road_bluffs = new THREE.MeshStandardMaterial({ map: roadBluffs.map, emissiveMap: roadBluffs.emissiveMap, emissive: '#6ef6ff', emissiveIntensity: 1.5, roughness: 0.46, metalness: 0.22 });
  const crosswalk = new THREE.MeshStandardMaterial({ map: crossSlums.map, roughness: 0.74, metalness: 0.12 });
  const crosswalk_bluffs = new THREE.MeshStandardMaterial({ map: crossBluffs.map, roughness: 0.48, metalness: 0.18 });
  const pad = new THREE.MeshStandardMaterial({ color: '#424950', roughness: 0.68, metalness: 0.28 });

  const signCache = new Map<string, THREE.MeshStandardMaterial>();

  return {
    container_rust: new THREE.MeshStandardMaterial({ map: rustPBR.map, roughnessMap: rustPBR.roughnessMap, bumpMap: bump, bumpScale: 0.09, roughness: 0.82, metalness: 0.28 }),
    container_teal: new THREE.MeshStandardMaterial({ map: tealPBR.map, roughnessMap: tealPBR.roughnessMap, bumpMap: bump, bumpScale: 0.09, roughness: 0.76, metalness: 0.30 }),
    container_slate: new THREE.MeshStandardMaterial({ map: slatePBR.map, roughnessMap: slatePBR.roughnessMap, bumpMap: bump, bumpScale: 0.08, roughness: 0.78, metalness: 0.32 }),
    utility: new THREE.MeshStandardMaterial({ map: utilPBR.map, roughnessMap: utilPBR.roughnessMap, roughness: 0.84, metalness: 0.35 }),
    basalt: new THREE.MeshStandardMaterial({ color: '#4a443e', roughness: 0.94, metalness: 0.05 }),
    bluffs_white: new THREE.MeshStandardMaterial({ map: bluffsPanel, roughness: 0.28, metalness: 0.16 }),
    bluffs_glass: new THREE.MeshStandardMaterial({ map: bluffsWin.map, emissiveMap: bluffsWin.emissiveMap, emissive: '#ffd28c', emissiveIntensity: 0.85, roughness: 0.14, metalness: 0.42 }),
    spaceport_tower: new THREE.MeshStandardMaterial({ map: bluffsPanel, color: '#ced8e2', roughness: 0.34, metalness: 0.26 }),
    glass_rail: new THREE.MeshStandardMaterial({ color: '#8ae3f7', roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.38 }),

    concrete,
    dock: new THREE.MeshStandardMaterial({ color: '#786b5b', roughness: 0.86 }),
    sand: new THREE.MeshStandardMaterial({ map: makeSandTexture(), roughness: 0.92 }),
    quarry: new THREE.MeshStandardMaterial({ color: '#585048', roughness: 0.94 }),
    pad,
    plaza_bluffs,
    road,
    road_bluffs,
    crosswalk,
    crosswalk_bluffs,
    water: new THREE.MeshStandardMaterial({ map: waterTex, color: '#216366', roughness: 0.14, metalness: 0.34, transparent: true, opacity: 0.92 }),

    dark_steel: new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.7, metalness: 0.65 }),
    rust_steel: new THREE.MeshStandardMaterial({ color: '#5c4134', roughness: 0.82, metalness: 0.55 }),
    grate: new THREE.MeshStandardMaterial({ map: makeGrateTexture(), roughness: 0.76, metalness: 0.55 }),
    pipe: new THREE.MeshStandardMaterial({ color: '#6b757d', roughness: 0.48, metalness: 0.78 }),
    cyan: new THREE.MeshStandardMaterial({ color: '#5ceef7', emissive: '#4de4f5', emissiveIntensity: 1.85 }),
    amber: new THREE.MeshStandardMaterial({ color: '#f5be62', emissive: '#f5aa42', emissiveIntensity: 1.55 }),
    red_laser: new THREE.MeshStandardMaterial({ color: '#ff5252', emissive: '#ff3b3b', emissiveIntensity: 1.9, transparent: true, opacity: 0.46, side: THREE.DoubleSide }),
    open_laser: new THREE.MeshStandardMaterial({ color: '#5cf2c8', emissive: '#3ef0ba', emissiveIntensity: 1.5, transparent: true, opacity: 0.16, side: THREE.DoubleSide }),
    ac_body: new THREE.MeshStandardMaterial({ color: '#aba69c', roughness: 0.82 }),
    solar: new THREE.MeshStandardMaterial({ color: '#1b3e5c', metalness: 0.74, roughness: 0.18 }),
    bark: new THREE.MeshStandardMaterial({ color: '#6a503a', roughness: 0.9 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#4d9247', roughness: 0.78 }),
    palm_leaf: new THREE.MeshStandardMaterial({ color: '#52a358', roughness: 0.72, side: THREE.DoubleSide }),
    ochre: new THREE.MeshStandardMaterial({ color: '#d49d44', roughness: 0.48, metalness: 0.36 }),
    hull_white: new THREE.MeshStandardMaterial({ map: bluffsPanel, color: '#dfd9cc', roughness: 0.52, metalness: 0.24 }),
    hull_olive: new THREE.MeshStandardMaterial({ color: '#5b6c57', roughness: 0.76, metalness: 0.22 }),
    ink_edge: new THREE.LineBasicMaterial({ color: '#0d1217', transparent: true, opacity: 0.72 }),

    waterTex,
    glowAmberTex: makeGlowSpriteTexture('rgba(255, 206, 118, 0.82)', 'rgba(245, 166, 68, 0.32)'),
    glowCyanTex: makeGlowSpriteTexture('rgba(112, 246, 255, 0.85)', 'rgba(68, 212, 235, 0.32)'),
    glowRedTex: makeGlowSpriteTexture('rgba(255, 102, 92, 0.80)', 'rgba(255, 62, 52, 0.28)'),

    setWetness(wet: boolean) {
      // Wet-road & concrete sheen during Night Rain!
      road.roughness = wet ? 0.16 : 0.72;
      road.metalness = wet ? 0.52 : 0.16;
      road_bluffs.roughness = wet ? 0.12 : 0.46;
      road_bluffs.metalness = wet ? 0.55 : 0.22;
      concrete.roughness = wet ? 0.32 : 0.90;
      plaza_bluffs.roughness = wet ? 0.14 : 0.42;
      pad.roughness = wet ? 0.22 : 0.68;
      crosswalk.roughness = wet ? 0.2 : 0.74;
      crosswalk_bluffs.roughness = wet ? 0.15 : 0.48;
    },

    getSignMat(text: string, isBluffs: boolean) {
      const key = `${text}|${isBluffs}`;
      let m = signCache.get(key);
      if (!m) {
        const tex = makeSignTexture(text, isBluffs ? '#1c2b38' : '#131d26', isBluffs ? '#edf9ff' : '#7af4ff', isBluffs ? '#72e8f5' : '#5ce6f2');
        m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.95 });
        signCache.set(key, m);
      }
      return m;
    }
  };
}
