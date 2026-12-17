import { WORLD_CHUNKS } from './chunks';
import { CHUNK_SIZE } from './schema/BlockChunk';
import { getChunkAt, isOnStairTile, loadWorldFromChunks, resolveWalkableZ } from './engine/WorldLoader';
import { ThreeScene, type LightingMood } from './engine/ThreeScene';
import {
  SAVE_VERSION,
  deleteSlot,
  exportSaveJson,
  listSlotSummaries,
  parseImportedSave,
  readSlot,
  writeSlot,
  type SaveDataV1,
  type SaveSlotId
} from './engine/SaveSystem';
import { ARTIFACTS, JOB_TEMPLATES, ORES, VEHICLES } from './game/GameData';

const world = loadWorldFromChunks(WORLD_CHUNKS);
const viewport = document.getElementById('viewport')!;
let scene3d!: ThreeScene;
try {
  scene3d = new ThreeScene(viewport, world);
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  viewport.innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#111821;color:#e2ecf4;padding:24px;text-align:center;font-family:system-ui,sans-serif;"><div style="max-width:460px;background:#16202b;border:1px solid rgba(92,238,247,0.4);border-radius:8px;padding:18px 20px;"><div style="color:#6cf2ff;font-family:ui-monospace,monospace;font-size:11px;margin-bottom:6px;">WEBGL INITIALIZATION NOTICE</div><div style="font-size:15px;font-weight:700;margin-bottom:8px;">Could not start 3D WebGL viewport</div><div style="font-size:12px;color:#9eb5c6;line-height:1.45;">${msg}</div></div></div>`;
  throw err;
}
const mapCanvas = document.getElementById('stream-map') as HTMLCanvasElement;
const mapCtx = mapCanvas.getContext('2d')!;

const STREET_VEH_IDS = ['bike', 'hover_bike', 'hover_car'] as const;

interface RuntimeState {
  day: number;
  credits: number;
  mood: LightingMood;
  chunkGridOn: boolean;
  player: { x: number; y: number; z: number; yaw: number; mounted: boolean };
  ownedVehicles: Set<string>;
  activeStreetVehicleId: string;
  ores: Record<string, number>;
  activeJobId: string | null;
  completedJobs: number;
  circuits: { checkpoint: boolean; crane: boolean; relay: boolean };
  collectedArtifacts: Set<string>;
  equippedArtifacts: Set<string>;
  marketPrices: Record<string, number>;
}

function createFreshState(): RuntimeState {
  const marketPrices: Record<string, number> = {};
  for (const o of ORES) marketPrices[o.id] = o.basePrice;
  return {
    day: 1,
    credits: 120,
    mood: 'dusk',
    chunkGridOn: false,
    player: { x: 3.4, y: 10.4, z: 0, yaw: 0, mounted: false },
    ownedVehicles: new Set(['bike']),
    activeStreetVehicleId: 'bike',
    ores: { ferrite: 0, cobalt: 0, cryo: 0, aether: 0 },
    activeJobId: 'job_vespera_express',
    completedJobs: 0,
    circuits: { checkpoint: false, crane: false, relay: false },
    collectedArtifacts: new Set(),
    equippedArtifacts: new Set(),
    marketPrices
  };
}

let state = createFreshState();
let lastStreamStats = { mounted: 0, total: world.chunks.length, calls: 0 };

// Milestone 1.5 — Smooth Mount/Dismount & Parked Personal Vehicle State
let mountAnim: { kind: 'mount' | 'dismount'; vehicleId: string; t: number; duration: number } | null = null;
let parkedVehicle: { id: string; x: number; y: number; yaw: number } | null = {
  id: 'bike',
  x: 4.15,
  y: 10.4,
  yaw: Math.PI * 0.5
};
let interactPulse = 0;

function getBestStreetVehicle() {
  if (state.ownedVehicles.has(state.activeStreetVehicleId)) {
    const chosen = VEHICLES.find(v => v.id === state.activeStreetVehicleId && v.mode === 'street');
    if (chosen) return chosen;
  }
  for (const id of ['hover_car', 'hover_bike', 'bike']) {
    if (state.ownedVehicles.has(id)) return VEHICLES.find(v => v.id === id) ?? null;
  }
  return null;
}

function getBestPadShip() {
  if (state.ownedVehicles.has('starship')) return VEHICLES.find(v => v.id === 'starship') ?? null;
  if (state.ownedVehicles.has('shuttle')) return VEHICLES.find(v => v.id === 'shuttle') ?? null;
  return null;
}

function getHighestVehicle() {
  for (let i = VEHICLES.length - 1; i >= 0; i--) {
    if (state.ownedVehicles.has(VEHICLES[i].id)) return VEHICLES[i];
  }
  return VEHICLES[0];
}

function isCheckpointOpen(): boolean {
  return (
    state.circuits.checkpoint ||
    state.ownedVehicles.has('hover_car') ||
    state.ownedVehicles.has('shuttle') ||
    state.ownedVehicles.has('starship')
  );
}

function getCargoUsed(): number {
  return Object.values(state.ores).reduce((a, b) => a + b, 0);
}

function snapshotState(label: string): SaveDataV1 {
  const cc = getChunkAt(world, state.player.x, state.player.y);
  const switchStates: Record<string, boolean> = {};
  for (const sw of world.switches) switchStates[sw.id] = sw.on;
  return {
    version: SAVE_VERSION,
    savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    label,
    districtName: cc ? `${cc.chunk.city} — ${cc.chunk.name}` : 'Stella Beach',
    day: state.day,
    credits: state.credits,
    player: { x: state.player.x, y: state.player.y, z: state.player.z, mounted: state.player.mounted },
    camAzimuth: scene3d.camState.targetAzimuth,
    mood: state.mood,
    ownedVehicles: Array.from(state.ownedVehicles),
    ores: { ...state.ores },
    activeJobId: state.activeJobId,
    completedJobs: state.completedJobs,
    switchStates,
    circuits: { ...state.circuits },
    collectedArtifacts: Array.from(state.collectedArtifacts),
    equippedArtifacts: Array.from(state.equippedArtifacts),
    marketPrices: { ...state.marketPrices }
  };
}

function parkVehicleBesidePlayer(): void {
  const sv = getBestStreetVehicle();
  if (!sv || state.player.mounted) {
    parkedVehicle = null;
    return;
  }
  // Place vehicle cleanly beside the player on street level (z=0) if walkable
  const ox = state.player.x + 0.72;
  const oy = state.player.y;
  const rz = resolveWalkableZ(world, ox, oy, 0, state.player.x, state.player.y, false, false, isCheckpointOpen());
  parkedVehicle = {
    id: sv.id,
    x: typeof rz === 'number' && rz === 0 ? ox : state.player.x,
    y: oy,
    yaw: state.player.yaw
  };
}

function hydrateState(save: SaveDataV1): void {
  state.day = save.day;
  state.credits = save.credits;
  state.player.x = save.player.x;
  state.player.y = save.player.y;
  state.player.z = save.player.z;
  state.player.mounted = !!save.player.mounted;
  state.mood = save.mood || 'dusk';
  state.ownedVehicles = new Set(save.ownedVehicles.length ? save.ownedVehicles : ['bike']);
  const bestStreet = (['hover_car', 'hover_bike', 'bike'] as const).find(id => state.ownedVehicles.has(id)) ?? 'bike';
  state.activeStreetVehicleId = bestStreet;
  state.ores = { ferrite: 0, cobalt: 0, cryo: 0, aether: 0, ...(save.ores || {}) };
  state.activeJobId = save.activeJobId ?? null;
  state.completedJobs = save.completedJobs ?? 0;
  state.circuits = {
    checkpoint: !!save.circuits?.checkpoint,
    crane: !!save.circuits?.crane,
    relay: !!save.circuits?.relay
  };
  state.collectedArtifacts = new Set(save.collectedArtifacts || []);
  state.equippedArtifacts = new Set(save.equippedArtifacts || []);
  state.marketPrices = { ...state.marketPrices, ...(save.marketPrices || {}) };
  for (const sw of world.switches) sw.on = !!save.switchStates?.[sw.id];
  mountAnim = null;
  parkVehicleBesidePlayer();
  scene3d.camState.targetAzimuth = typeof save.camAzimuth === 'number' ? save.camAzimuth : Math.PI * 0.25;
  scene3d.camState.azimuth = scene3d.camState.targetAzimuth;
  scene3d.setMood(state.mood);
  updateHUD();
}

function autoSave(): void {
  writeSlot('autosave', snapshotState('Auto-Save'));
}

// --- Toast Feed ---
const toasts: string[] = [];
function toast(msg: string): void {
  toasts.push(msg);
  if (toasts.length > 4) toasts.shift();
  const el = document.getElementById('toasts')!;
  el.innerHTML = toasts.map(t => `<div class="toast">${t}</div>`).join('');
  setTimeout(() => {
    toasts.shift();
    el.innerHTML = toasts.map(t => `<div class="toast">${t}</div>`).join('');
  }, 3800);
}

type NearbyItem =
  | { kind: 'terminal'; id: string; label: string; obj: (typeof world.terminals)[number] }
  | { kind: 'switch'; id: string; label: string; obj: (typeof world.switches)[number] }
  | { kind: 'ore'; id: string; label: string; obj: (typeof world.oreNodes)[number] }
  | { kind: 'artifact'; id: string; label: string; obj: (typeof ARTIFACTS)[number] };

let nearest: NearbyItem | null = null;

function findNearest(): NearbyItem | null {
  let best: NearbyItem | null = null;
  let bestDist = 1.85;
  const check = (x: number, y: number, z: number, item: NearbyItem) => {
    if (Math.abs(state.player.z - z) > 0.65) return;
    const d = Math.hypot(state.player.x - (x + 0.5), state.player.y - (y + 0.5));
    if (d < bestDist) { bestDist = d; best = item; }
  };
  for (const t of world.terminals) check(t.x, t.y, t.z, { kind: 'terminal', id: t.id, label: `[E] ${t.name}`, obj: t });
  for (const s of world.switches) check(s.x, s.y, s.z, { kind: 'switch', id: s.id, label: `[E] Toggle ${s.name}`, obj: s });
  for (const o of world.oreNodes) check(o.x, o.y, o.z, { kind: 'ore', id: o.id, label: `[E] Mine ${ORES.find(x => x.id === o.oreId)?.name}`, obj: o });
  for (const a of ARTIFACTS) {
    if (state.collectedArtifacts.has(a.id)) continue;
    if (a.requiresCircuit && !state.circuits[a.requiresCircuit]) continue;
    check(a.x, a.y, a.z, { kind: 'artifact', id: a.id, label: `[E] Collect ${a.name}`, obj: a });
  }
  return best;
}

function triggerInteract(): void {
  if (!nearest || mountAnim) return;
  interactPulse = 1.0;
  if (nearest.kind === 'switch') {
    const sw = nearest.obj;
    sw.on = !sw.on;
    const swA = world.switches.find(s => s.id === 'sw_checkpoint_a');
    const swB = world.switches.find(s => s.id === 'sw_checkpoint_b');
    if (swA?.on && swB?.on && !state.circuits.checkpoint) {
      state.circuits.checkpoint = true;
      toast('⚡ Stella Beach Checkpoint Bypassed! The Bluffs is now open.');
    } else if (sw.circuit === 'crane') {
      state.circuits.crane = sw.on;
      toast(sw.on ? '⚡ Tidewater Crane energized — Artifact revealed below!' : 'Tidewater Crane powered down.');
    } else if (sw.circuit === 'relay') {
      state.circuits.relay = sw.on;
      toast(sw.on ? '⚡ Bluffs Relay online!' : 'Relay powered down.');
    } else {
      toast(`${sw.name}: ${sw.on ? 'ON' : 'OFF'}`);
    }
    autoSave(); updateHUD();
    return;
  }
  if (nearest.kind === 'ore') {
    const node = nearest.obj;
    if (node.charges <= 0) { toast('Ore vein depleted — wait for seam regeneration.'); return; }
    const cap = getHighestVehicle().cargo;
    if (getCargoUsed() >= cap) { toast(`Cargo hold full (${cap}/${cap})! Sell ore or upgrade vehicle.`); return; }
    node.charges -= 1; node.regenTimer = 28;
    state.ores[node.oreId] = (state.ores[node.oreId] ?? 0) + 1;
    toast(`⛏ Mined +1 ${ORES.find(o => o.id === node.oreId)?.name}`);
    autoSave(); updateHUD();
    return;
  }
  if (nearest.kind === 'artifact') {
    const a = nearest.obj;
    state.collectedArtifacts.add(a.id);
    if (state.equippedArtifacts.size < 3) state.equippedArtifacts.add(a.id);
    toast(`✦ Collected Artifact: ${a.name} (${a.buffText})`);
    autoSave(); updateHUD();
    return;
  }
  if (nearest.kind === 'terminal') {
    const term = nearest.obj;
    const job = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
    if (job && job.targetTerminal === term.id) {
      state.credits += job.reward;
      state.completedJobs += 1;
      state.activeJobId = null;
      toast(`✓ Contract Complete: "${job.title}" (+${job.reward} CR)`);
      autoSave();
    }
    openTerminalModal(term);
    updateHUD();
  }
}

// --- Modals ---
const modalBackdrop = document.getElementById('modal-backdrop')!;
const modalCard = document.getElementById('modal-card')!;

function closeModal(): void {
  modalBackdrop.classList.remove('open');
}

function openTerminalModal(term: (typeof world.terminals)[number]): void {
  const isBluffs = term.theme === 'bluffs';
  const isVesperaSpaceport = term.kind === 'hangar' || term.kind === 'spaceport_exchange';
  modalCard.className = isBluffs ? 'modal-card modal-bluffs' : 'modal-card modal-slums';
  const sellMult = term.kind === 'spaceport_exchange' ? 1.25 : isBluffs ? 1.2 : 1.0;

  const jobsHtml = JOB_TEMPLATES.filter(j => j.targetTerminal !== term.id).map(j => {
    const active = state.activeJobId === j.id;
    return `<div class="row">
      <div><strong>${j.title} ${j.interCity ? '<span class="pill-tag">INTER-CITY</span>' : ''}</strong><div class="sub">${j.desc} → ${j.toName} (${j.reward} CR)</div></div>
      <button class="btn ${active ? 'dim' : 'cyan'}" data-accept-job="${j.id}" ${active ? 'disabled' : ''}>${active ? 'Active' : 'Accept'}</button>
    </div>`;
  }).join('');

  const marketHtml = ORES.map(o => {
    const qty = state.ores[o.id] ?? 0;
    const unit = Math.round((state.marketPrices[o.id] ?? o.basePrice) * sellMult);
    return `<div class="row">
      <div><strong>${o.name}</strong><div class="sub">In hold: ${qty} · Price: ${unit} CR</div></div>
      <button class="btn ${qty > 0 ? 'amber' : 'dim'}" data-sell-ore="${o.id}" data-mult="${sellMult}" ${qty > 0 ? '' : 'disabled'}>Sell All</button>
    </div>`;
  }).join('');

  const vehHtml = VEHICLES.map(v => {
    const owned = state.ownedVehicles.has(v.id);
    const afford = state.credits >= v.cost;
    const needsSpaceport = v.mode === 'pad' && !isVesperaSpaceport;
    return `<div class="row">
      <div><strong>Tier ${v.tier}: ${v.name}</strong><div class="sub">${v.desc} (Cargo ${v.cargo})</div></div>
      <button class="btn ${owned ? 'dim' : needsSpaceport ? 'dim' : afford ? 'amber' : 'dim'}" data-buy-veh="${v.id}" ${owned || !afford || needsSpaceport ? 'disabled' : ''}>${owned ? 'Owned' : needsSpaceport ? 'Vespera Spaceport' : `${v.cost} CR`}</button>
    </div>`;
  }).join('');

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">${isVesperaSpaceport ? 'VESPERA BEACH ORBITAL SPACEPORT' : isBluffs ? 'BLUFFS NETWORK' : 'STELLA BEACH TERMINAL'}</div><div class="m-title">${term.name}</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="sec-title">CONTRACTS &amp; INTER-CITY HAULS</div>${jobsHtml}
      <div class="sec-title" style="margin-top:12px;">ORE MARKET ${sellMult > 1 ? `(+${Math.round((sellMult - 1) * 100)}% PREMIUM)` : ''}</div>${marketHtml}
      <div class="sec-title" style="margin-top:12px;">VEHICLE &amp; STARSHIP BAY</div>${vehHtml}
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelectorAll<HTMLButtonElement>('[data-accept-job]').forEach(b => {
    b.onclick = () => { state.activeJobId = b.dataset.acceptJob!; toast('Contract accepted.'); autoSave(); updateHUD(); openTerminalModal(term); };
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-sell-ore]').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.sellOre!;
      const qty = state.ores[id] ?? 0;
      const mult = Number(b.dataset.mult || 1);
      const gain = qty * Math.round((state.marketPrices[id] ?? 28) * mult);
      state.ores[id] = 0; state.credits += gain;
      toast(`Sold ${qty} ${id} for +${gain} CR`);
      autoSave(); updateHUD(); openTerminalModal(term);
    };
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-buy-veh]').forEach(b => {
    b.onclick = () => {
      const v = VEHICLES.find(x => x.id === b.dataset.buyVeh)!;
      if (state.credits < v.cost) return;
      state.credits -= v.cost; state.ownedVehicles.add(v.id);
      if (v.mode === 'street') {
        state.activeStreetVehicleId = v.id;
        parkVehicleBesidePlayer();
      }
      toast(`★ Purchased ${v.name}!${v.mode === 'pad' ? ' Docked on Vespera Orbital Launch Apron!' : ' Parked beside you — press [F] to board!'}`);
      autoSave(); updateHUD(); openTerminalModal(term);
    };
  });
  modalBackdrop.classList.add('open');
}

function teleportTo(x: number, y: number, label: string): void {
  mountAnim = null;
  state.player.x = x;
  state.player.y = y;
  state.player.z = 0;
  parkVehicleBesidePlayer();
  const wp = scene3d.gridToWorld(x - 0.5, y - 0.5, 0);
  scene3d.camState.target.set(wp.x, wp.y + 0.8, wp.z);
  toast(`Fast-traveled to ${label}. Chunks streamed dynamically!`);
  updateHUD();
  closeModal();
}

function openSaveModal(): void {
  modalCard.className = 'modal-card modal-slums';
  const summaries = listSlotSummaries();
  const slotsHtml = summaries.map(s => {
    const title = s.slotId === 'autosave' ? 'Auto-Save Slot' : s.slotId.replace('slot_', 'Manual Slot ');
    const info = s.exists ? `${s.districtName} · Day ${s.day} · ${s.credits} CR · ${s.topVehicle} · ${s.savedAt}` : 'Empty slot';
    return `<div class="row">
      <div><strong>${title}</strong><div class="sub">${info}</div></div>
      <div style="display:flex;gap:6px;">
        ${s.slotId !== 'autosave' ? `<button class="btn cyan" data-save="${s.slotId}">Save</button>` : ''}
        <button class="btn ${s.exists ? 'amber' : 'dim'}" data-load="${s.slotId}" ${s.exists ? '' : 'disabled'}>Load</button>
        ${s.exists ? `<button class="btn" data-del="${s.slotId}">Del</button>` : ''}
      </div>
    </div>`;
  }).join('');

  const chunksHtml = world.chunks.map(c => {
    const live = scene3d.mountedChunks.has(`${c.bx},${c.by}`);
    return `<div class="chunk-pill ${live ? 'live' : ''}"><strong>${c.name}</strong><br/>${c.city} (${c.bx},${c.by}) · ${c.generated ? 'Procedural' : 'Hero JSON'} · ${live ? 'MOUNTED' : 'UNLOADED'}</div>`;
  }).join('');

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">MILESTONE 1.5 · ANIMATED COURIER &amp; DUAL-CITY STREAMING</div><div class="m-title">Save / Load, Fast Travel &amp; Chunk Streamer</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="sec-title">QUICK TRAVEL &amp; VEHICLE ANIMATION TEST CONTROLS</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button class="btn cyan" id="tp-stella">Stella Beach Docks</button>
        <button class="btn cyan" id="tp-viaduct">Coastal Viaduct Mid-Bay</button>
        <button class="btn cyan" id="tp-vespera">Vespera Boardwalk</button>
        <button class="btn amber" id="tp-spaceport">Vespera Spaceport</button>
        <button class="btn amber" id="btn-unlock-all">Unlock All Vehicles + Ships</button>
      </div>
      <div class="sec-title">PERSISTENT SAVE SLOTS (SaveDataV1)</div>
      ${slotsHtml}
      <div class="sec-title" style="margin-top:12px;">PORTABLE JSON BACKUP / TRANSFER</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <button class="btn cyan" id="btn-export-json">Export State JSON</button>
        <button class="btn amber" id="btn-import-json">Import JSON</button>
        <button class="btn" id="btn-new-game">Reset New Game</button>
      </div>
      <textarea id="save-json-box" rows="3" placeholder="Exported SaveDataV1 JSON appears here..."></textarea>
      <div class="sec-title" style="margin-top:12px;">STREAMED CHUNK REGISTRY (${scene3d.mountedChunks.size} MOUNTED / ${world.chunks.length} TOTAL · RADIUS=${scene3d.streamRadius})</div>
      <div class="chunk-grid">${chunksHtml}</div>
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelector('#tp-stella')!.addEventListener('click', () => teleportTo(3.4, 10.4, 'Stella Beach — Tidewater Docks'));
  modalCard.querySelector('#tp-viaduct')!.addEventListener('click', () => teleportTo(35.5, 10.5, 'Coastal Viaduct — Mid-Bay Outpost'));
  modalCard.querySelector('#tp-vespera')!.addEventListener('click', () => teleportTo(58.5, 10.5, 'Vespera Beach — Boardwalk'));
  modalCard.querySelector('#tp-spaceport')!.addEventListener('click', () => teleportTo(68.5, 3.5, 'Vespera Beach — Orbital Spaceport'));
  modalCard.querySelector('#btn-unlock-all')!.addEventListener('click', () => {
    VEHICLES.forEach(v => state.ownedVehicles.add(v.id));
    state.activeStreetVehicleId = 'hover_car';
    state.credits += 2500;
    state.player.mounted = false;
    mountAnim = null;
    parkVehicleBesidePlayer();
    toast('★ Unlocked Bike, Hover Bike, Hover Car & Starships! Press [F] to enter the Hover Car or [V] to swap rides.');
    autoSave(); updateHUD(); closeModal();
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-save]').forEach(b => {
    b.onclick = () => { writeSlot(b.dataset.save as SaveSlotId, snapshotState(b.dataset.save!)); toast('Saved slot.'); openSaveModal(); };
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-load]').forEach(b => {
    b.onclick = () => { const d = readSlot(b.dataset.load as SaveSlotId); if (d) { hydrateState(d); toast('Loaded slot!'); closeModal(); } };
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-del]').forEach(b => {
    b.onclick = () => { deleteSlot(b.dataset.del as SaveSlotId); openSaveModal(); };
  });
  modalCard.querySelector('#btn-export-json')!.addEventListener('click', () => {
    const box = modalCard.querySelector<HTMLTextAreaElement>('#save-json-box')!;
    box.value = exportSaveJson(snapshotState('Exported Save')); box.select();
  });
  modalCard.querySelector('#btn-import-json')!.addEventListener('click', () => {
    const parsed = parseImportedSave(modalCard.querySelector<HTMLTextAreaElement>('#save-json-box')!.value);
    if (!parsed) { toast('Invalid SaveDataV1 JSON.'); return; }
    hydrateState(parsed); autoSave(); toast('Imported save state!'); closeModal();
  });
  modalCard.querySelector('#btn-new-game')!.addEventListener('click', () => {
    state = createFreshState();
    mountAnim = null;
    parkVehicleBesidePlayer();
    for (const sw of world.switches) sw.on = false;
    scene3d.setMood(state.mood); updateHUD(); closeModal(); toast('Started fresh New Game.');
  });

  modalBackdrop.classList.add('open');
}

// --- Dual-City Live Chunk Streaming Minimap ---
function drawStreamMinimap(): void {
  const W = mapCanvas.width, H = mapCanvas.height;
  mapCtx.clearRect(0, 0, W, H);
  mapCtx.fillStyle = '#0c1218';
  mapCtx.fillRect(0, 0, W, H);

  const cols = world.maxBx - world.minBx + 1;
  const rows = world.maxBy - world.minBy + 1;
  const padX = 8, padY = 18;
  const cellW = (W - padX * 2) / cols;
  const cellH = (H - padY - 8) / rows;

  // City region labels
  mapCtx.font = 'bold 8.5px ui-monospace, monospace';
  mapCtx.fillStyle = '#7de8f5';
  mapCtx.fillText('STELLA BEACH', padX, 11);
  mapCtx.fillStyle = '#f5ca64';
  mapCtx.fillText('VIADUCT', padX + cellW * 3.8, 11);
  mapCtx.fillStyle = '#9effd5';
  mapCtx.fillText('VESPERA BEACH', padX + cellW * 7, 11);

  for (const c of world.chunks) {
    const x = padX + (c.bx - world.minBx) * cellW;
    const y = padY + (c.by - world.minBy) * cellH;
    const mounted = scene3d.mountedChunks.has(`${c.bx},${c.by}`);
    const fill = c.theme === 'spaceport' ? '#3a5468'
      : c.theme === 'bluffs' ? '#7a94a8'
      : c.theme === 'beach' ? '#8c7e5b'
      : c.theme === 'highway' ? '#2c4854'
      : '#4a433d';
    mapCtx.fillStyle = mounted ? fill : 'rgba(38, 46, 54, 0.45)';
    mapCtx.fillRect(x + 1.5, y + 1.5, cellW - 3, cellH - 3);
    mapCtx.strokeStyle = mounted ? (c.generated ? '#f5ca64' : '#5ceef7') : 'rgba(110, 130, 148, 0.25)';
    mapCtx.lineWidth = mounted ? 1.5 : 0.8;
    mapCtx.strokeRect(x + 1.5, y + 1.5, cellW - 3, cellH - 3);
  }

  // Active job target dot
  const job = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
  if (job) {
    const tm = world.terminals.find(t => t.id === job.targetTerminal);
    if (tm) {
      const tx = padX + (tm.x / CHUNK_SIZE - world.minBx) * cellW;
      const ty = padY + (tm.y / CHUNK_SIZE - world.minBy) * cellH;
      mapCtx.fillStyle = '#f7cf63';
      mapCtx.beginPath(); mapCtx.arc(tx, ty, 3.2, 0, Math.PI * 2); mapCtx.fill();
    }
  }

  // Player dot
  const px = padX + (state.player.x / CHUNK_SIZE - world.minBx) * cellW;
  const py = padY + (state.player.y / CHUNK_SIZE - world.minBy) * cellH;
  mapCtx.fillStyle = '#ffffff';
  mapCtx.beginPath(); mapCtx.arc(px, py, 3.3, 0, Math.PI * 2); mapCtx.fill();
  mapCtx.strokeStyle = '#5ceef7'; mapCtx.lineWidth = 1.5; mapCtx.stroke();
}

function updateHUD(): void {
  const cc = getChunkAt(world, state.player.x, state.player.y);
  const sv = getBestStreetVehicle();
  document.getElementById('hud-city')!.textContent = (cc ? cc.chunk.city : 'STELLA BEACH').toUpperCase();
  document.getElementById('hud-district')!.textContent = cc ? `${cc.chunk.name} (${cc.chunk.bx},${cc.chunk.by})` : '—';
  document.getElementById('hud-tier')!.textContent = `Z=${Math.round(state.player.z)}`;
  document.getElementById('hud-credits')!.textContent = `${state.credits.toLocaleString()} CR`;
  document.getElementById('hud-cargo')!.textContent = `${getCargoUsed()}/${getHighestVehicle().cargo}`;
  document.getElementById('hud-stream')!.textContent = `${lastStreamStats.mounted}/${lastStreamStats.total} CHUNKS · ${lastStreamStats.calls} CALLS`;
  document.getElementById('hud-vehicle')!.textContent = state.player.mounted && sv
    ? `${sv.id === 'hover_car' ? 'DRIVING' : 'RIDING'}: ${sv.name}`
    : `ACTIVE RIDE: ${sv?.name ?? getHighestVehicle().name}`;

  const mountBtn = document.getElementById('btn-mount')!;
  if (mountAnim) {
    mountBtn.textContent = mountAnim.kind === 'mount' ? 'Boarding…' : 'Exiting…';
  } else if (state.player.mounted) {
    mountBtn.textContent = sv?.id === 'hover_car' ? 'Exit Car [F]' : 'Dismount [F]';
  } else {
    mountBtn.textContent = sv?.id === 'hover_car' ? 'Enter Car [F]' : 'Mount Bike [F]';
  }
  mountBtn.classList.toggle('active', state.player.mounted);

  const cycleBtn = document.getElementById('btn-cycle-veh')!;
  const ownedStreet = STREET_VEH_IDS.filter(id => state.ownedVehicles.has(id));
  cycleBtn.style.display = ownedStreet.length > 1 ? 'inline-block' : 'none';
  if (sv) cycleBtn.textContent = `Swap Ride [V]: ${sv.id === 'hover_car' ? 'Car' : sv.id === 'hover_bike' ? 'HoverBike' : 'Bike'}`;

  const job = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
  document.getElementById('hud-job')!.innerHTML = job
    ? `<span class="badge">CONTRACT</span> <strong>${job.title}</strong> → ${job.toName} <span class="cr">(${job.reward} CR)</span>`
    : `<span class="badge">SANDBOX</span> Drive east along the Coastal Viaduct Highway from Stella Beach to Vespera Beach Spaceport!`;

  const promptEl = document.getElementById('interact-prompt')!;
  if (nearest) { promptEl.textContent = nearest.label; promptEl.style.display = 'block'; }
  else promptEl.style.display = 'none';

  // Sync mobile/touch action buttons
  const tUse = document.getElementById('tbtn-use');
  if (tUse) {
    tUse.classList.toggle('ready', !!nearest);
    tUse.textContent = nearest
      ? (nearest.kind === 'ore' ? 'MINE' : nearest.kind === 'switch' ? 'FLIP' : nearest.kind === 'artifact' ? 'GET' : 'USE')
      : 'USE';
  }
  const tMount = document.getElementById('tbtn-mount');
  if (tMount) {
    tMount.classList.toggle('active', state.player.mounted);
    tMount.textContent = mountAnim
      ? '…'
      : state.player.mounted
        ? 'EXIT'
        : sv?.id === 'hover_car' ? 'CAR' : 'RIDE';
  }
  const tSwap = document.getElementById('tbtn-swap');
  if (tSwap) {
    tSwap.style.display = ownedStreet.length > 1 ? 'flex' : 'none';
  }
}

function toggleMount(): void {
  if (mountAnim) return;
  const sv = getBestStreetVehicle();
  if (!sv) return;

  if (!state.player.mounted) {
    if (state.player.z > 0.35) {
      toast('Descend to street level to mount your vehicle.');
      return;
    }
    // If parked nearby on street level, board it right where it sits; otherwise recall beside player!
    if (parkedVehicle && parkedVehicle.id === sv.id) {
      const dist = Math.hypot(state.player.x - parkedVehicle.x, state.player.y - parkedVehicle.y);
      if (dist <= 2.8) {
        state.player.x = parkedVehicle.x;
        state.player.y = parkedVehicle.y;
        state.player.yaw = parkedVehicle.yaw;
      }
    }
    parkedVehicle = null;
    mountAnim = {
      kind: 'mount',
      vehicleId: sv.id,
      t: 0,
      duration: sv.id === 'hover_car' ? 0.82 : 0.48
    };
    toast(sv.id === 'hover_car' ? `Opening canopy — entering ${sv.name}…` : `Mounting ${sv.name}…`);
    updateHUD();
  } else {
    mountAnim = {
      kind: 'dismount',
      vehicleId: sv.id,
      t: 0,
      duration: sv.id === 'hover_car' ? 0.82 : 0.48
    };
    toast(sv.id === 'hover_car' ? `Landing & opening canopy — exiting ${sv.name}…` : `Dismounting ${sv.name}…`);
    updateHUD();
  }
}

function cycleStreetVehicle(): void {
  if (mountAnim) return;
  const ownedStreet = STREET_VEH_IDS.filter(id => state.ownedVehicles.has(id));
  if (ownedStreet.length <= 1) {
    toast('Purchase Hover Bike or Hover Car (or use Save/Load → Unlock All) to swap rides!');
    return;
  }
  const idx = ownedStreet.indexOf(state.activeStreetVehicleId as (typeof STREET_VEH_IDS)[number]);
  const nextId = ownedStreet[(idx + 1) % ownedStreet.length];
  state.activeStreetVehicleId = nextId;
  const v = VEHICLES.find(x => x.id === nextId)!;
  if (!state.player.mounted) {
    parkVehicleBesidePlayer();
    toast(`Swapped parked ride to ${v.name} — tap RIDE or press [F] to ${nextId === 'hover_car' ? 'enter' : 'mount'}!`);
  } else {
    toast(`Switched active ride to ${v.name}!`);
  }
  updateHUD();
}

// --- Controls (Keyboard + Unified Pointer Orbit/Pinch + Virtual Directional Thumbstick) ---
const keys = new Set<string>();
window.addEventListener('keydown', e => {
  if (modalBackdrop.classList.contains('open')) { if (e.key === 'Escape') closeModal(); return; }
  const k = e.key.toLowerCase(); keys.add(k);
  if (k === 'e' || k === ' ') { e.preventDefault(); triggerInteract(); }
  else if (k === 'f') toggleMount();
  else if (k === 'v') cycleStreetVehicle();
  else if (k === 'q') scene3d.camState.targetAzimuth -= Math.PI * 0.5;
  else if (k === 'r') scene3d.camState.targetAzimuth += Math.PI * 0.5;
  else if (k === 'o') {
    const next = !scene3d.inkOutlinesEnabled;
    scene3d.setInkOutlinesVisible(next);
    document.getElementById('btn-ink')!.classList.toggle('active', next);
  }
  else if (k === 'g') {
    state.chunkGridOn = !state.chunkGridOn;
    scene3d.setChunkGridVisible(state.chunkGridOn);
    document.getElementById('btn-grid')!.classList.toggle('active', state.chunkGridOn);
  }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

// Unified Pointer Camera Orbit (1 finger / mouse drag) & Pinch-to-Zoom (2 fingers)
const camPointers = new Map<number, { x: number; y: number }>();
let lastPinchDist = 0;
const canvasEl = scene3d.renderer.domElement;

canvasEl.addEventListener('pointerdown', e => {
  if (modalBackdrop.classList.contains('open')) return;
  canvasEl.setPointerCapture(e.pointerId);
  camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (camPointers.size === 2) {
    const pts = Array.from(camPointers.values());
    lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
});

canvasEl.addEventListener('pointermove', e => {
  const prev = camPointers.get(e.pointerId);
  if (!prev) return;
  const dx = e.clientX - prev.x;
  prev.x = e.clientX;
  prev.y = e.clientY;
  if (camPointers.size === 1) {
    scene3d.camState.targetAzimuth -= dx * 0.007;
  } else if (camPointers.size === 2) {
    const pts = Array.from(camPointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist > 10 && dist > 10) {
      scene3d.camState.zoom = Math.max(0.42, Math.min(2.1, scene3d.camState.zoom * (dist / lastPinchDist)));
    }
    lastPinchDist = dist;
  }
});

const releaseCamPointer = (e: PointerEvent) => {
  camPointers.delete(e.pointerId);
  if (camPointers.size < 2) lastPinchDist = 0;
};
canvasEl.addEventListener('pointerup', releaseCamPointer);
canvasEl.addEventListener('pointercancel', releaseCamPointer);

canvasEl.addEventListener('wheel', e => {
  e.preventDefault();
  scene3d.camState.zoom = Math.max(0.42, Math.min(2.1, scene3d.camState.zoom * (e.deltaY < 0 ? 1.09 : 0.92)));
}, { passive: false });

// Virtual Directional Thumbstick (true multi-touch with pointer capture & isometric soft-notch!)
let joyX = 0;
let joyY = 0;
let joyPointerId: number | null = null;
const joyBase = document.getElementById('touch-joy')!;
const joyKnob = document.getElementById('touch-knob')!;

function updateJoystickFromClient(clientX: number, clientY: number): void {
  const rect = joyBase.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const maxR = Math.max(24, rect.width * 0.35);
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }
  joyKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

  const normMag = Math.min(1, dist / maxR);
  if (normMag < 0.14) {
    joyX = 0;
    joyY = 0;
    return;
  }
  let nx = dx / maxR;
  let ny = dy / maxR;
  // Subtle ±11° cardinal assist so steering straight along isometric streets & stairs feels effortless!
  const ang = Math.atan2(ny, nx);
  const nearestCard = Math.round(ang / (Math.PI * 0.5)) * (Math.PI * 0.5);
  if (Math.abs(ang - nearestCard) < 0.20) {
    nx = Math.cos(nearestCard) * normMag;
    ny = Math.sin(nearestCard) * normMag;
  }
  joyX = nx;
  joyY = ny;
}

function resetJoystick(): void {
  joyPointerId = null;
  joyX = 0;
  joyY = 0;
  joyBase.classList.remove('active');
  joyKnob.style.transform = 'translate3d(0, 0, 0)';
}

joyBase.addEventListener('pointerdown', e => {
  e.preventDefault();
  e.stopPropagation();
  if (joyPointerId !== null) return;
  joyPointerId = e.pointerId;
  joyBase.setPointerCapture(e.pointerId);
  joyBase.classList.add('active');
  updateJoystickFromClient(e.clientX, e.clientY);
});

joyBase.addEventListener('pointermove', e => {
  if (e.pointerId !== joyPointerId) return;
  e.preventDefault();
  updateJoystickFromClient(e.clientX, e.clientY);
});

const endJoy = (e: PointerEvent) => {
  if (e.pointerId !== joyPointerId) return;
  resetJoystick();
};
joyBase.addEventListener('pointerup', endJoy);
joyBase.addEventListener('pointercancel', endJoy);

// Touch Control Visibility (auto-enabled on phones/touchscreens + manual toolbar toggle)
const btnTouchToggle = document.getElementById('btn-touch-toggle')!;
function setTouchControlsEnabled(enabled: boolean): void {
  document.body.classList.toggle('touch-on', enabled);
  btnTouchToggle.classList.toggle('active', enabled);
}
const autoTouch =
  window.matchMedia('(pointer: coarse)').matches ||
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0 ||
  window.innerWidth <= 900;
setTouchControlsEnabled(autoTouch);
window.addEventListener('touchstart', () => setTouchControlsEnabled(true), { once: true, passive: true });
btnTouchToggle.onclick = () => setTouchControlsEnabled(!document.body.classList.contains('touch-on'));

// Mobile Menu Drawer Toggle
const hudBottom = document.getElementById('hud-bottom')!;
const btnMobileMenu = document.getElementById('btn-mobile-menu')!;
const closeDrawer = () => {
  hudBottom.classList.remove('drawer-open');
  btnMobileMenu.textContent = '☰ Menu';
};
btnMobileMenu.onclick = () => {
  const open = hudBottom.classList.toggle('drawer-open');
  btnMobileMenu.textContent = open ? '✕ Close' : '☰ Menu';
};

// Right-hand Touch Buttons + Tappable Interact Prompt
document.getElementById('interact-prompt')!.onclick = () => triggerInteract();
document.getElementById('tbtn-use')!.onclick = () => triggerInteract();
document.getElementById('tbtn-mount')!.onclick = () => toggleMount();
document.getElementById('tbtn-swap')!.onclick = () => cycleStreetVehicle();
document.getElementById('tbtn-rot-l')!.onclick = () => { scene3d.camState.targetAzimuth -= Math.PI * 0.5; };
document.getElementById('tbtn-rot-r')!.onclick = () => { scene3d.camState.targetAzimuth += Math.PI * 0.5; };
document.getElementById('tbtn-save')!.onclick = () => { closeDrawer(); openSaveModal(); };

document.querySelectorAll<HTMLButtonElement>('[data-mood]').forEach(btn => {
  btn.onclick = () => {
    state.mood = btn.dataset.mood as LightingMood;
    scene3d.setMood(state.mood);
    document.querySelectorAll('[data-mood]').forEach(b => b.classList.toggle('active', b === btn));
  };
});
document.getElementById('btn-save-ui')!.onclick = () => { closeDrawer(); openSaveModal(); };
document.getElementById('btn-vespera-jump')!.onclick = () => { closeDrawer(); teleportTo(68.5, 3.5, 'Vespera Beach — Orbital Spaceport'); };
document.getElementById('btn-ink')!.onclick = (e) => {
  const next = !scene3d.inkOutlinesEnabled;
  scene3d.setInkOutlinesVisible(next);
  (e.target as HTMLElement).classList.toggle('active', next);
};
document.getElementById('btn-cutaway')!.onclick = (e) => {
  scene3d.cutawayEnabled = !scene3d.cutawayEnabled;
  const el = e.target as HTMLElement;
  el.textContent = scene3d.cutawayEnabled ? 'Cutaway: ON' : 'Cutaway: OFF';
  el.classList.toggle('active', scene3d.cutawayEnabled);
};
document.getElementById('btn-grid')!.onclick = (e) => {
  state.chunkGridOn = !state.chunkGridOn;
  scene3d.setChunkGridVisible(state.chunkGridOn);
  (e.target as HTMLElement).classList.toggle('active', state.chunkGridOn);
};
document.getElementById('btn-mount')!.onclick = () => { closeDrawer(); toggleMount(); };
document.getElementById('btn-cycle-veh')!.onclick = () => { closeDrawer(); cycleStreetVehicle(); };
document.getElementById('btn-rot-l')!.onclick = () => { scene3d.camState.targetAzimuth -= Math.PI * 0.5; };
document.getElementById('btn-rot-r')!.onclick = () => { scene3d.camState.targetAzimuth += Math.PI * 0.5; };
modalBackdrop.onclick = e => { if (e.target === modalBackdrop) closeModal(); };

// Restore autosave if present
const existingAuto = readSlot('autosave');
if (existingAuto) {
  hydrateState(existingAuto);
  toast(`Resumed Auto-Save (${existingAuto.districtName}).`);
} else {
  toast(autoTouch
    ? 'Welcome to Stella Beach! Use the thumbstick to walk, drag to rotate camera, pinch to zoom, and tap RIDE to mount your bike!'
    : 'Welcome to Stella Beach! Walk with WASD, climb stairs, or press [F] to mount your parked Rust-Runner Bike!');
}
updateHUD();

// --- Main 60fps Loop ---
let lastTs = performance.now();
let warnCooldown = 0;

function tick(now: number): void {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  const t = now / 1000;
  if (warnCooldown > 0) warnCooldown -= dt;
  if (interactPulse > 0) interactPulse = Math.max(0, interactPulse - dt * 2.5);

  // Advance smooth Mount / Dismount / Hover Car Canopy sequence
  if (mountAnim) {
    mountAnim.t += dt;
    if (mountAnim.t >= mountAnim.duration) {
      const finished = mountAnim;
      mountAnim = null;
      if (finished.kind === 'mount') {
        state.player.mounted = true;
        parkedVehicle = null;
      } else {
        state.player.mounted = false;
        const vehX = state.player.x;
        const vehY = state.player.y;
        const vehYaw = state.player.yaw;
        parkedVehicle = { id: finished.vehicleId, x: vehX, y: vehY, yaw: vehYaw };
        // Step player smoothly onto the driver-left (+X in local vehicle coords) pavement beside the parked ride!
        const sideDist = finished.vehicleId === 'hover_car' ? 0.48 : 0.30;
        const stepX = vehX + Math.cos(vehYaw) * sideDist;
        const stepY = vehY - Math.sin(vehYaw) * sideDist;
        const stepZ = resolveWalkableZ(world, stepX, stepY, 0, vehX, vehY, false, false, isCheckpointOpen());
        if (typeof stepZ === 'number' && stepZ === 0) {
          state.player.x = stepX;
          state.player.y = stepY;
        }
      }
      updateHUD();
    }
  }

  let ix = 0, iy = 0;
  let speedScale = 1;
  if (!modalBackdrop.classList.contains('open') && !mountAnim) {
    if (keys.has('w') || keys.has('arrowup')) iy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) iy += 1;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
    if (keys.has('d') || keys.has('arrowright')) ix += 1;
    if (ix === 0 && iy === 0 && (joyX !== 0 || joyY !== 0)) {
      ix = joyX;
      iy = joyY;
      speedScale = Math.min(1, 0.35 + Math.hypot(joyX, joyY) * 0.65);
    }
  }

  if (ix !== 0 || iy !== 0) {
    const l = Math.hypot(ix, iy); ix /= l; iy /= l;
    // Isometric grid-aligned movement: snap camera azimuth to nearest 90° isometric quadrant
    // so WASD, Arrow keys, and virtual thumbstick cardinals move dead-straight along streets & stairs!
    const snappedIsoAngle =
      Math.round((scene3d.camState.azimuth - Math.PI * 0.25) / (Math.PI * 0.5)) * (Math.PI * 0.5);
    const ca = Math.cos(snappedIsoAngle), sa = Math.sin(snappedIsoAngle);
    const wx = ix * ca + iy * sa;
    const wy = -ix * sa + iy * ca;
    const sv = state.player.mounted ? getBestStreetVehicle() : null;
    const spd = (sv ? sv.speed : 3.4) * speedScale;
    const nx = state.player.x + wx * spd * dt;
    const ny = state.player.y + wy * spd * dt;
    const canCanal = !!sv?.canCrossCanal;
    const cpOpen = isCheckpointOpen();

    const rz = resolveWalkableZ(world, nx, ny, state.player.z, state.player.x, state.player.y, state.player.mounted, canCanal, cpOpen);
    if (typeof rz === 'number') {
      state.player.x = nx; state.player.y = ny; state.player.z = rz;
    } else {
      if (rz === 'checkpoint_blocked' && warnCooldown <= 0) {
        warnCooldown = 2.4;
        toast('⛔ Stella Checkpoint Locked! Flip both Slums switches or acquire a Hover Car.');
      }
      const rx = resolveWalkableZ(world, nx, state.player.y, state.player.z, state.player.x, state.player.y, state.player.mounted, canCanal, cpOpen);
      const ry = resolveWalkableZ(world, state.player.x, ny, state.player.z, state.player.x, state.player.y, state.player.mounted, canCanal, cpOpen);
      if (typeof rx === 'number') { state.player.x = nx; state.player.z = rx; }
      else if (typeof ry === 'number') { state.player.y = ny; state.player.z = ry; }
    }
    state.player.yaw = Math.atan2(wx, wy);
  }

  for (const node of world.oreNodes) {
    if (node.charges < node.maxCharges) {
      node.regenTimer -= dt;
      if (node.regenTimer <= 0) { node.charges += 1; node.regenTimer = 28; }
    }
  }

  const activeJob = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
  const targetTerm = activeJob ? world.terminals.find(tm => tm.id === activeJob.targetTerminal) : null;
  const onStairs = !state.player.mounted && !mountAnim && isOnStairTile(world, state.player.x, state.player.y, state.player.z);

  lastStreamStats = scene3d.syncState({
    player: state.player,
    bestStreetVehicleId: getBestStreetVehicle()?.id ?? null,
    bestPadShipId: getBestPadShip()?.id ?? null,
    onStairs,
    interactPulse,
    mountAnim: mountAnim
      ? { kind: mountAnim.kind, vehicleId: mountAnim.vehicleId, progress: Math.min(1, mountAnim.t / mountAnim.duration) }
      : null,
    parkedVehicle,
    checkpointOpen: isCheckpointOpen(),
    circuits: state.circuits,
    collectedArtifacts: state.collectedArtifacts,
    activeTargetPos: targetTerm ? { x: targetTerm.x, y: targetTerm.y, z: targetTerm.z } : null,
    dt,
    t
  });

  const prevNear = nearest?.id;
  nearest = findNearest();
  if (prevNear !== nearest?.id || Math.floor(t * 2) !== Math.floor((t - dt) * 2)) {
    updateHUD();
  }
  drawStreamMinimap();
}

requestAnimationFrame(tick);
