import { WORLD_CHUNKS } from './chunks';
import { CHUNK_SIZE } from './schema/BlockChunk';
import { getChunkAt, isOnStairTile, loadWorldFromChunks, resolveWalkableZ } from './engine/WorldLoader';
import { ThreeScene, type LightingMood } from './engine/ThreeScene';
import type { InteriorHotspot } from './engine/InteriorScene';
import { TurnBattleArena, type BattleEnemySpec, type BattleSceneTheme } from './engine/TurnBattleArena';
import { soundFX } from './engine/SoundEngine';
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
import {
  ARTIFACTS,
  BLUEPRINTS,
  BOOKS,
  COMBAT_MOVES,
  DINER_RUMORS,
  EXPEDITIONS,
  FACTIONS,
  INTERIOR_DOORS,
  JOB_TEMPLATES,
  NPCS,
  ORES,
  ROOFTOP_LIFT,
  SHUTTLE_UPGRADES,
  VEHICLES,
  WEAPONS,
  WIRING_PANELS,
  getFactionRank,
  type EnemySpawnDef,
  type FactionId,
  type InteriorDoorDef,
  type InteriorId,
  type JobDef,
  type NpcDef,
  type WeaponCategory,
  type WeaponId,
  type WiringPanelDef
} from './game/GameData';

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
  refinedOres: Record<string, number>;
  activeJobId: string | null;
  completedJobs: number;
  circuits: { checkpoint: boolean; crane: boolean; relay: boolean };
  collectedArtifacts: Set<string>;
  equippedArtifacts: Set<string>;
  shuttleUpgrades: Set<string>;
  shuttleLightMode: 'warm' | 'cyan';
  marketPrices: Record<string, number>;
  factions: Record<FactionId, number>;
  solvedPanels: Set<string>;
  checkpointPass: boolean;
  hp: number;
  shield: number;
  vehHull: number;
  stims: number;
  ownedWeapons: Set<WeaponId>;
  activeWeaponId: WeaponId;
  learnedMoves: Set<string>;
  ownedBooks: Set<string>;
  readBooks: Set<string>;
  blueprints: Set<string>;
  bountiesCleared: number;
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
    refinedOres: { ferrite: 0, cobalt: 0, cryo: 0, aether: 0 },
    activeJobId: 'job_vespera_express',
    completedJobs: 0,
    circuits: { checkpoint: false, crane: false, relay: false },
    collectedArtifacts: new Set(),
    equippedArtifacts: new Set(),
    shuttleUpgrades: new Set(),
    shuttleLightMode: 'warm',
    marketPrices,
    factions: { dock_union: 15, stacks_syndicate: 10, bluffs_guild: 5, archivist_order: 10 },
    solvedPanels: new Set(),
    checkpointPass: false,
    hp: 100,
    shield: 60,
    vehHull: 100,
    stims: 2,
    ownedWeapons: new Set<WeaponId>(['slug_pistol', 'pulse_pistol']),
    activeWeaponId: 'pulse_pistol',
    learnedMoves: new Set<string>(['ma_street_jab', 'sw_vibro_slash']),
    ownedBooks: new Set<string>(),
    readBooks: new Set<string>(),
    blueprints: new Set<string>(),
    bountiesCleared: 0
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

// Milestone 2 — Walkable 3D Cutaway Interior State
let activeInteriorId: InteriorId | null = null;
let exteriorReturnPos: { x: number; y: number; z: number; yaw: number } | null = null;
let noodleBoostTimer = 0;
let rumorIdx = 0;

// Milestone 3 — Expanded Job Mechanics, Rooftop Lift & Contraband State
let jobTimer = 0;
let jobIntegrity = 100;
let jobStopIndex = 0;
let jobKills = 0;
let salvageCollected = false;
let smuggleScanCooldown = 0;
let fragileBumpCooldown = 0;
let liftLevel = 0;
let liftAnim: { fromZ: number; toZ: number; t: number; duration: number } | null = null;

// Milestone 3.5 Overhaul — 1-on-1 Turn-Based Side-View Spectacle Combat & Low-Frequency Randomizer
const battleArena = new TurnBattleArena();
let encounterCooldown = 15; // Calm grace period on boot; reset to 45s after every battle!
let encounterCheckTimer = 0; // Checks once every 2.5s only while moving in danger zones (8% / 14% wanted)
let stepSoundTimer = 0;
let shieldRegenDelay = 0;
let damageFlashTimer = 0;
const damageFlashEl = document.getElementById('damage-flash')!;

function syncAmbientSound(): void {
  if (battleArena.isOpen) {
    soundFX.setAmbientMode('battle');
  } else if (activeInteriorId) {
    soundFX.setAmbientMode('interior');
  } else if (state.mood === 'rain') {
    soundFX.setAmbientMode('outdoors_rain');
  } else {
    soundFX.setAmbientMode('outdoors_calm');
  }
}

function syncSoundToggleButtons(): void {
  const muted = soundFX.isMuted;
  const b = document.getElementById('btn-sound');
  if (b) {
    b.textContent = muted ? '🔇 Muted [M]' : '🔊 Sound [M]';
    b.classList.toggle('active', !muted);
  }
  const tb = document.getElementById('tbtn-sound');
  if (tb) {
    tb.textContent = muted ? '🔇' : '🔊';
  }
}

function toggleSoundWithUI(): void {
  const muted = soundFX.toggleMute();
  syncSoundToggleButtons();
  syncAmbientSound();
  toast(muted ? '🔇 Audio muted (press [M] or tap 🔇 to unmute).' : '🔊 Web Audio combat & ambient sound enabled!');
}

// Reliably unlock & resume Web Audio on iPhone / iOS Safari (touchend & click are required user gestures; also recovers after app switching!)
const ensureAudioUnlocked = () => {
  if (!soundFX.isRunning) {
    soundFX.unlock();
    syncAmbientSound();
    syncSoundToggleButtons();
  }
};
window.addEventListener('touchstart', ensureAudioUnlocked, { passive: true });
window.addEventListener('touchend', ensureAudioUnlocked, { passive: true });
window.addEventListener('click', ensureAudioUnlocked, { passive: true });
window.addEventListener('keydown', ensureAudioUnlocked, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !soundFX.isMuted) {
    soundFX.unlock();
    syncAmbientSound();
  }
});

function getActiveWeapon() {
  return WEAPONS.find(w => w.id === state.activeWeaponId) ?? WEAPONS[0];
}

function resolveBattleThemeAndLocation(): { theme: BattleSceneTheme; locationName: string } {
  if (activeInteriorId === 'combat_dojo') {
    return { theme: 'dojo', locationName: 'Iron Tide Dojo · Sparring Mat' };
  }
  const cc = getChunkAt(world, state.player.x, state.player.y);
  if (!cc) return { theme: 'docks', locationName: 'Stella Beach · Tidewater Docks' };
  const c = cc.chunk;
  if (c.theme === 'highway') return { theme: 'viaduct', locationName: `${c.city} · ${c.name}` };
  if (c.theme === 'bluffs') return { theme: 'bluffs', locationName: `${c.city} · ${c.name}` };
  if (c.city === 'Vespera Beach' || c.theme === 'spaceport' || c.theme === 'beach') {
    return { theme: 'vespera', locationName: `${c.city} · ${c.name}` };
  }
  if (c.name.toLowerCase().includes('stack') || c.name.toLowerCase().includes('crossroad') || c.name.toLowerCase().includes('quarry')) {
    return { theme: 'stacks', locationName: `${c.city} · ${c.name}` };
  }
  return { theme: 'docks', locationName: `${c.city} · ${c.name}` };
}

function startTurnBattle(enemyDef: EnemySpawnDef | BattleEnemySpec, isSparring = false): void {
  if (battleArena.isOpen) return;
  soundFX.unlock();
  closeModal();
  keys.clear();
  resetJoystick();

  const { theme, locationName } = resolveBattleThemeAndLocation();
  const backdropCanvas = scene3d.captureFrameCanvas();
  const sv = !activeInteriorId && state.player.mounted ? getBestStreetVehicle() : null;

  const spec: BattleEnemySpec = {
    id: enemyDef.id,
    name: enemyDef.name,
    kind: enemyDef.kind,
    maxHp: enemyDef.maxHp,
    maxShield: enemyDef.maxShield,
    damage: enemyDef.damage,
    rewardCr: enemyDef.rewardCr,
    isSparring
  };

  battleArena.start({
    enemy: spec,
    locationName,
    theme,
    backdropCanvas,
    playerHp: state.hp,
    playerShield: state.shield,
    playerVehicleId: sv ? sv.id : null,
    playerVehHull: state.vehHull,
    stims: state.stims,
    ownedWeapons: state.ownedWeapons,
    activeWeaponId: state.activeWeaponId,
    learnedMoves: state.learnedMoves,
    onFinish: (res) => {
      state.activeWeaponId = res.activeWeaponId;
      state.stims = res.stims;
      syncSoundToggleButtons();
      syncAmbientSound();
      if (isSparring) {
        state.hp = 100;
        state.shield = 60;
        toast(
          res.outcome === 'victory'
            ? '🥋 Dojo Sparring Victory! Sensei Kenji bows in respect (+25 CR training stipend, HP restored).'
            : '🥋 Dojo Sparring complete! HP & Shields restored — test new styles anytime.'
        );
        if (res.outcome === 'victory') state.credits += 25;
        autoSave();
        updateHUD();
        return;
      }

      state.hp = Math.max(1, res.playerHp);
      state.shield = Math.max(0, res.playerShield);
      state.vehHull = Math.max(0, res.playerVehHull);
      if (state.player.mounted && state.vehHull <= 0) {
        state.player.mounted = false;
        parkVehicleBesidePlayer();
      }

      if (res.outcome === 'victory') {
        encounterCooldown = 45; // 45s guaranteed calm exploration after battle!
        state.credits += spec.rewardCr;
        state.bountiesCleared += 1;
        const defeatedDef = scene3d.combat.markEnemyDefeated(spec.id);
        const activeJobNow = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
        if (activeJobNow?.kind === 'bounty') {
          jobKills += 1;
          const req = activeJobNow.bountyTargetCount ?? 2;
          toast(`🏆 Victory vs ${spec.name}! +${spec.rewardCr} CR · Bounty ${Math.min(jobKills, req)}/${req} · 45s calm patrol cooldown.`);
          if (jobKills === req) {
            soundFX.playObjectiveUpdate();
            showMissionFlash({
              kicker: '🎯 BOUNTY QUOTA CLEARED',
              title: activeJobNow.title,
              detail: `All ${req}/${req} hostiles neutralized — Return to ${activeJobNow.toName} to collect payout!`,
              accent: 'cyan'
            });
          }
        } else {
          toast(`🏆 Victory vs ${spec.name}! +${spec.rewardCr} CR bounty · 45s peaceful travel window.`);
        }
        if (defeatedDef?.factionOnKill && defeatedDef.repOnKill) {
          adjustFactionRep(defeatedDef.factionOnKill, defeatedDef.repOnKill, true);
        }
        // Chance to recover an unowned Blueprint from high-tier foes
        if (spec.kind === 'pursuit_interceptor' || spec.kind === 'directorate_drone') {
          const unownedBp = BLUEPRINTS.find(b => !state.blueprints.has(b.id));
          if (unownedBp && Math.random() < 0.45) {
            state.blueprints.add(unownedBp.id);
            soundFX.playCollectRelic();
            toast(`📜 Salvaged ${unownedBp.name}! Craft it at Tidewater Weapon Workshop.`);
          }
        }
      } else if (res.outcome === 'defeat') {
        encounterCooldown = 45;
        const fee = Math.min(state.credits, 40);
        state.credits -= fee;
        state.hp = 100;
        state.shield = 60;
        state.vehHull = Math.max(state.vehHull, 60);
        teleportTo(3.4, 10.4, 'Tidewater Docks Med-Bay');
        toast(`🚑 Emergency Med-Evac back to Tidewater Docks (${fee > 0 ? `-${fee} CR fee` : 'Union covered'}).`);
      } else {
        encounterCooldown = 30;
        toast('💨 Disengaged cleanly! 30s grace window before next encounter check.');
      }
      autoSave();
      updateHUD();
    }
  });
}

function triggerDuelNearest(): void {
  if (battleArena.isOpen || modalBackdrop.classList.contains('open') || mountAnim || liftAnim) return;
  if (activeInteriorId === 'combat_dojo') {
    startTurnBattle(
      {
        id: 'dojo_sparring_bot',
        name: 'Iron Tide Sparring Ronin',
        kind: 'syndicate_enforcer',
        maxHp: 110,
        maxShield: 35,
        damage: 11,
        rewardCr: 25,
        isSparring: true
      },
      true
    );
    return;
  }
  if (activeInteriorId) {
    toast('Step outside or visit the Iron Tide Dojo to duel!');
    return;
  }
  const nearEnemy = scene3d.combat.findNearestDuelEnemy(state.player.x, state.player.y, 10.0);
  if (nearEnemy) {
    startTurnBattle(nearEnemy.def, false);
    return;
  }
  // If no roaming hostile right next to you, offer a district challenger if in Quarry/Viaduct/Alley, else hint!
  const cand = scene3d.combat.getAmbushCandidate(state.player.x, state.player.y, false);
  if (cand) {
    startTurnBattle(cand, false);
  } else {
    toast('No hostiles in range here — walk near a patrol (Quarry, South Alley, Viaduct) or visit the Iron Tide Dojo to spar!');
  }
}

function useMedStim(): void {
  if (state.hp >= 100) { toast('HP is already full (100/100).'); return; }
  if (state.stims <= 0) { toast('Out of Med-Stims! Buy more at Terminals, Workshop, or Nomad Shuttle.'); return; }
  state.stims -= 1;
  state.hp = Math.min(100, state.hp + 55);
  state.shield = Math.min(60, state.shield + 20);
  soundFX.playHeal();
  toast(`✚ Med-Stim injected! HP ${Math.round(state.hp)}/100 (${state.stims} left).`);
  autoSave(); updateHUD();
}

function handlePlayerHit(rawDamage: number): void {
  shieldRegenDelay = 4.5;
  damageFlashTimer = 0.35;
  let rem = rawDamage;
  if (state.shield > 0) {
    const abs = Math.min(state.shield, rem);
    state.shield -= abs;
    rem -= abs;
  }
  if (rem > 0) state.hp = Math.max(1, state.hp - rem);
  updateHUD();
}

function adjustFactionRep(factionId: FactionId, delta: number, quiet = false): void {
  const prev = state.factions[factionId] ?? 0;
  const next = Math.max(-25, Math.min(100, prev + delta));
  state.factions[factionId] = next;
  if (!quiet && delta !== 0) {
    const f = FACTIONS.find(x => x.id === factionId);
    const prevRank = getFactionRank(prev);
    const nextRank = getFactionRank(next);
    const rankNote = prevRank !== nextRank ? ` → Rank: ${nextRank}!` : '';
    toast(`${delta > 0 ? '▲' : '▼'} ${f?.shortName ?? factionId} ${delta > 0 ? '+' : ''}${delta} (${next})${rankNote}`);
  }
}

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
    state.solvedPanels.has('panel_checkpoint_relay') ||
    state.checkpointPass ||
    (state.factions.bluffs_guild ?? 0) >= 50 ||
    state.ownedVehicles.has('hover_car') ||
    state.ownedVehicles.has('shuttle') ||
    state.ownedVehicles.has('starship')
  );
}

function isSmuggleProtected(): boolean {
  return (
    state.solvedPanels.has('panel_checkpoint_relay') ||
    state.checkpointPass ||
    (state.factions.bluffs_guild ?? 0) >= 50 ||
    (state.factions.stacks_syndicate ?? 0) >= 80 ||
    state.equippedArtifacts.has('signal_scrambler')
  );
}

function getCargoCapacity(): number {
  return getHighestVehicle().cargo + (state.shuttleUpgrades.has('cargo_racks') ? 20 : 0);
}

function getCargoUsed(): number {
  const raw = Object.values(state.ores).reduce((a, b) => a + b, 0);
  const ref = Object.values(state.refinedOres).reduce((a, b) => a + b, 0);
  return raw + ref;
}

function getSpeedMult(): number {
  let m = noodleBoostTimer > 0 ? 1.22 : 1.0;
  for (const id of state.equippedArtifacts) {
    const a = ARTIFACTS.find(x => x.id === id);
    if (a?.buff.speedMult) m *= a.buff.speedMult;
  }
  return m;
}

function getPayMult(job?: JobDef): number {
  let m = state.shuttleUpgrades.has('hydro_planter') ? 1.12 : 1.0;
  const dockRep = state.factions.dock_union ?? 0;
  if (dockRep >= 80) m *= 1.25;
  else if (dockRep >= 50) m *= 1.15;
  if (job?.kind === 'smuggle') {
    const synRep = state.factions.stacks_syndicate ?? 0;
    if (synRep >= 80) m *= 1.3;
    else if (synRep >= 50) m *= 1.2;
  }
  if ((state.factions.archivist_order ?? 0) >= 50) m *= 1.1;
  for (const id of state.equippedArtifacts) {
    const a = ARTIFACTS.find(x => x.id === id);
    if (a?.buff.payMult) m *= a.buff.payMult;
  }
  return m;
}

function getSellMultBonus(): number {
  let m = (state.factions.bluffs_guild ?? 0) >= 80 ? 1.18 : 1.0;
  for (const id of state.equippedArtifacts) {
    const a = ARTIFACTS.find(x => x.id === id);
    if (a?.buff.sellMult) m *= a.buff.sellMult;
  }
  return m;
}

function acceptJob(jobId: string): void {
  const job = JOB_TEMPLATES.find(j => j.id === jobId);
  if (!job) return;
  state.activeJobId = job.id;
  jobTimer = job.kind === 'timed' ? (job.timeLimitSec ?? 48) : 0;
  jobIntegrity = 100;
  jobStopIndex = 0;
  jobKills = 0;
  salvageCollected = false;
  smuggleScanCooldown = 0;
  toast(`📋 Contract Accepted: "${job.title}"${job.kind === 'timed' ? ` — ⏱ ${jobTimer}s heat bonus!` : job.kind === 'fragile' ? ' — 💎 Keep cargo pristine!' : job.kind === 'salvage' ? ' — 📦 Recover salvage pod first!' : job.kind === 'bounty' ? ` — 🎯 Neutralize ${job.bountyTargetCount ?? 2} hostiles!` : job.kind === 'smuggle' ? ' — ⚠ Watch Bluffs Checkpoint scans!' : ''}`);
  autoSave();
  updateHUD();
}

interface WaypointTarget {
  x: number;
  y: number;
  z: number;
  label: string;
  accent: 'gold' | 'cyan' | 'crimson';
}

function getActiveJobWaypoint(): WaypointTarget | null {
  const job = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
  if (!job) return null;
  if (job.kind === 'salvage' && job.salvagePos && !salvageCollected) {
    return { x: job.salvagePos.x - 0.5, y: job.salvagePos.y - 0.5, z: job.salvagePos.z, label: job.salvagePos.label, accent: 'cyan' };
  }
  if (job.kind === 'bounty' && jobKills < (job.bountyTargetCount ?? 2) && !activeInteriorId) {
    const viaductOnly = job.id === 'job_viaduct_bounty';
    const host = scene3d.combat.findNearestBountyEnemy(state.player.x, state.player.y, viaductOnly);
    if (host) {
      return { x: host.x - 0.5, y: host.y - 0.5, z: host.z, label: host.name, accent: 'crimson' };
    }
  }
  if (job.kind === 'chain' && job.stops && job.stops[jobStopIndex]) {
    const stop = job.stops[jobStopIndex];
    const tm = world.terminals.find(t => t.id === stop.targetTerminal);
    if (tm) return { x: tm.x, y: tm.y, z: tm.z, label: stop.name, accent: 'cyan' };
  }
  const tm = world.terminals.find(t => t.id === job.targetTerminal);
  return tm ? { x: tm.x, y: tm.y, z: tm.z, label: job.toName, accent: 'gold' } : null;
}

function getMineBonus(): number {
  let b = 0;
  for (const id of state.equippedArtifacts) {
    const a = ARTIFACTS.find(x => x.id === id);
    if (a?.buff.mineBonus) b += a.buff.mineBonus;
  }
  return b;
}

function getRefineryMult(): number {
  return state.shuttleUpgrades.has('smelter_mk2') ? 1.95 : 1.60;
}

function advanceDayAndMarket(sourceLabel: string): void {
  state.day += 1;
  state.hp = 100;
  state.shield = 60;
  state.vehHull = Math.max(state.vehHull, 60);
  let hotOre = ORES[0];
  let bestRatio = 0;
  for (const o of ORES) {
    const factor = 0.74 + Math.random() * 0.56;
    state.marketPrices[o.id] = Math.max(12, Math.round(o.basePrice * factor));
    if (factor > bestRatio) {
      bestRatio = factor;
      hotOre = o;
    }
  }
  autoSave();
  updateHUD();
  toast(`☀ Day ${state.day} (${sourceLabel}) — HP/Shields restored & market refreshed! Hot demand: ${hotOre.name} (${state.marketPrices[hotOre.id]} CR).`);
}

function enterInteriorRoom(id: InteriorId): void {
  if (id === 'nomad_shuttle' && !getBestPadShip()) {
    toast('Purchase the Nomad Planetary Shuttle at Vespera Spaceport (or click Save/Load → Unlock All) to board!');
    return;
  }
  if (!activeInteriorId) {
    // Save exterior return coordinates so stepping back outside returns cleanly to the doorway
    exteriorReturnPos = {
      x: state.player.x,
      y: state.player.y,
      z: state.player.z,
      yaw: state.player.yaw
    };
  }
  mountAnim = null;
  state.player.mounted = false;
  activeInteriorId = id;
  const bp = scene3d.enterInterior(id);
  state.player.x = bp.spawn.x;
  state.player.y = bp.spawn.y;
  state.player.z = 0;
  state.player.yaw = Math.PI; // face into the room (-Z)
  soundFX.playDoorSlide();
  syncAmbientSound();
  closeModal();
  toast(`Entered ${bp.title}. Walk up to stations & press [E] (or tap USE).`);
  updateHUD();
}

function exitInteriorRoom(customDest?: { x: number; y: number; label: string }): void {
  if (!activeInteriorId) return;
  const prevId = activeInteriorId;
  activeInteriorId = null;
  scene3d.exitInterior();
  soundFX.playDoorSlide();
  syncAmbientSound();
  if (customDest) {
    state.player.x = customDest.x;
    state.player.y = customDest.y;
    state.player.z = 0;
    state.player.yaw = 0;
    toast(`Shuttle drop complete — landed at ${customDest.label}!`);
  } else if (exteriorReturnPos) {
    state.player.x = exteriorReturnPos.x;
    state.player.y = exteriorReturnPos.y;
    state.player.z = exteriorReturnPos.z;
    state.player.yaw = exteriorReturnPos.yaw;
  } else {
    const door = INTERIOR_DOORS.find(d => d.id === prevId);
    state.player.x = door ? door.x : 3.4;
    state.player.y = door ? door.y + 0.4 : 10.4;
    state.player.z = 0;
  }
  exteriorReturnPos = null;
  const wp = scene3d.gridToWorld(state.player.x - 0.5, state.player.y - 0.5, state.player.z);
  scene3d.camState.target.set(wp.x, wp.y + 0.8, wp.z);
  parkVehicleBesidePlayer();
  closeModal();
  updateHUD();
}

function snapshotState(label: string): SaveDataV1 {
  const p = activeInteriorId && exteriorReturnPos ? exteriorReturnPos : state.player;
  const cc = getChunkAt(world, p.x, p.y);
  const switchStates: Record<string, boolean> = {};
  for (const sw of world.switches) switchStates[sw.id] = sw.on;
  return {
    version: SAVE_VERSION,
    savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    label,
    districtName: cc ? `${cc.chunk.city} — ${cc.chunk.name}` : 'Stella Beach',
    day: state.day,
    credits: state.credits,
    player: { x: p.x, y: p.y, z: p.z, mounted: activeInteriorId ? false : state.player.mounted },
    camAzimuth: scene3d.camState.targetAzimuth,
    mood: state.mood,
    ownedVehicles: Array.from(state.ownedVehicles),
    ores: { ...state.ores },
    refinedOres: { ...state.refinedOres },
    activeJobId: state.activeJobId,
    completedJobs: state.completedJobs,
    switchStates,
    circuits: { ...state.circuits },
    collectedArtifacts: Array.from(state.collectedArtifacts),
    equippedArtifacts: Array.from(state.equippedArtifacts),
    shuttleUpgrades: Array.from(state.shuttleUpgrades),
    shuttleLightMode: state.shuttleLightMode,
    marketPrices: { ...state.marketPrices },
    factions: { ...state.factions },
    solvedPanels: Array.from(state.solvedPanels),
    checkpointPass: state.checkpointPass,
    hp: Math.round(state.hp),
    vehHull: Math.round(state.vehHull),
    stims: state.stims,
    ownedWeapons: Array.from(state.ownedWeapons),
    activeWeaponId: state.activeWeaponId,
    learnedMoves: Array.from(state.learnedMoves),
    ownedBooks: Array.from(state.ownedBooks),
    readBooks: Array.from(state.readBooks),
    blueprints: Array.from(state.blueprints),
    bountiesCleared: state.bountiesCleared
  };
}

function parkVehicleBesidePlayer(): void {
  const sv = getBestStreetVehicle();
  if (!sv || state.player.mounted || activeInteriorId) {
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
  if (activeInteriorId) {
    activeInteriorId = null;
    exteriorReturnPos = null;
    scene3d.exitInterior();
  }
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
  state.refinedOres = { ferrite: 0, cobalt: 0, cryo: 0, aether: 0, ...(save.refinedOres || {}) };
  state.activeJobId = save.activeJobId ?? null;
  state.completedJobs = save.completedJobs ?? 0;
  state.circuits = {
    checkpoint: !!save.circuits?.checkpoint,
    crane: !!save.circuits?.crane,
    relay: !!save.circuits?.relay
  };
  state.collectedArtifacts = new Set(save.collectedArtifacts || []);
  state.equippedArtifacts = new Set(save.equippedArtifacts || []);
  state.shuttleUpgrades = new Set(save.shuttleUpgrades || []);
  state.shuttleLightMode = save.shuttleLightMode === 'cyan' ? 'cyan' : 'warm';
  state.marketPrices = { ...state.marketPrices, ...(save.marketPrices || {}) };
  state.factions = {
    dock_union: 15,
    stacks_syndicate: 10,
    bluffs_guild: 5,
    archivist_order: 10,
    ...(save.factions || {})
  };
  state.solvedPanels = new Set(save.solvedPanels || []);
  state.checkpointPass = !!save.checkpointPass;
  state.hp = typeof save.hp === 'number' ? Math.max(10, Math.min(100, save.hp)) : 100;
  state.shield = 60;
  state.vehHull = typeof save.vehHull === 'number' ? Math.max(0, Math.min(100, save.vehHull)) : 100;
  state.stims = typeof save.stims === 'number' ? save.stims : 2;
  state.ownedWeapons = new Set<WeaponId>((save.ownedWeapons?.length ? save.ownedWeapons : ['slug_pistol', 'pulse_pistol']) as WeaponId[]);
  state.ownedWeapons.add('slug_pistol');
  state.ownedWeapons.add('pulse_pistol');
  state.activeWeaponId = (save.activeWeaponId && state.ownedWeapons.has(save.activeWeaponId as WeaponId) ? save.activeWeaponId : 'pulse_pistol') as WeaponId;
  state.learnedMoves = new Set<string>(save.learnedMoves?.length ? save.learnedMoves : ['ma_street_jab', 'sw_vibro_slash']);
  state.learnedMoves.add('ma_street_jab');
  state.learnedMoves.add('sw_vibro_slash');
  state.ownedBooks = new Set<string>(save.ownedBooks || []);
  state.readBooks = new Set<string>(save.readBooks || []);
  state.blueprints = new Set<string>(save.blueprints || []);
  state.bountiesCleared = save.bountiesCleared ?? 0;
  jobTimer = 0;
  jobIntegrity = 100;
  jobStopIndex = 0;
  jobKills = 0;
  salvageCollected = false;
  liftAnim = null;
  liftLevel = state.player.z >= 1.5 ? 2 : 0;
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

// --- Toast Feed & High-Visibility Mission Complete Flash Banner ---
const toasts: string[] = [];
function toast(msg: string): void {
  toasts.push(msg);
  if (toasts.length > 4) toasts.shift();
  const el = document.getElementById('toasts')!;
  el.innerHTML = toasts.map(t => `<div class="toast">${t}</div>`).join('');
  setTimeout(() => {
    toasts.shift();
    el.innerHTML = toasts.map(t => `<div class="toast">${t}</div>`).join('');
  }, 4000);
}

const missionFlashEl = document.getElementById('mission-flash')!;
let missionFlashTimeout = 0;
let lastDeliveredBanner: { title: string; payout: string; detail: string; at: number } | null = null;
missionFlashEl.addEventListener('click', () => {
  missionFlashEl.classList.remove('show');
  window.clearTimeout(missionFlashTimeout);
});

function showMissionFlash(opts: {
  kicker: string;
  title: string;
  payout?: string;
  detail: string;
  accent?: 'gold' | 'cyan';
}): void {
  const isCyan = opts.accent === 'cyan';
  missionFlashEl.innerHTML = `
    <div class="mf-card ${isCyan ? 'cyan' : ''}">
      <div class="mf-kicker">${opts.kicker}</div>
      <div class="mf-title">${opts.title}</div>
      <div class="mf-detail">
        ${opts.payout ? `<span class="mf-payout">${opts.payout}</span>` : ''}
        <span>${opts.detail}</span>
      </div>
    </div>
  `;
  missionFlashEl.classList.remove('show');
  void missionFlashEl.offsetWidth; // restart pop animation cleanly
  missionFlashEl.classList.add('show');

  if (!isCyan) {
    document.body.classList.remove('mission-pulse');
    void document.body.offsetWidth;
    document.body.classList.add('mission-pulse');
    window.setTimeout(() => document.body.classList.remove('mission-pulse'), 900);
  }

  window.clearTimeout(missionFlashTimeout);
  missionFlashTimeout = window.setTimeout(() => {
    missionFlashEl.classList.remove('show');
  }, 4800);
}

function checkAndDeliverJobAtTerminal(term: (typeof world.terminals)[number]): void {
  const job = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
  if (!job) return;

  // Multi-stop courier chain leg check
  if (job.kind === 'chain' && job.stops && jobStopIndex < job.stops.length - 1) {
    const curStop = job.stops[jobStopIndex];
    if (curStop.targetTerminal === term.id) {
      jobStopIndex += 1;
      const nextStop = job.stops[jobStopIndex];
      soundFX.playObjectiveUpdate();
      showMissionFlash({
        kicker: `✓ CHAIN LEG ${jobStopIndex}/${job.stops.length} CLEARED`,
        title: job.title,
        detail: `Next stop → ${nextStop.name}`,
        accent: 'cyan'
      });
      toast(`✓ Chain Leg ${jobStopIndex}/${job.stops.length} Cleared! Next stop → ${nextStop.name}`);
      autoSave();
      updateHUD();
      return;
    }
  }

  const readyToDeliver =
    job.targetTerminal === term.id &&
    (job.kind !== 'salvage' || salvageCollected) &&
    (job.kind !== 'bounty' || jobKills >= (job.bountyTargetCount ?? 2)) &&
    (job.kind !== 'chain' || !job.stops || jobStopIndex >= job.stops.length - 1);

  if (readyToDeliver) {
    let bonus = 0;
    let bonusNote = '';
    if (job.kind === 'timed' && jobTimer > 0) {
      bonus = job.speedBonus ?? 65;
      bonusNote = `+${bonus} CR Hot-Delivery Tip`;
    } else if (job.kind === 'fragile') {
      if (jobIntegrity >= 90) {
        bonus = job.pristineBonus ?? 85;
        bonusNote = `+${bonus} CR Pristine Cargo Bonus`;
      } else {
        bonusNote = `Integrity ${jobIntegrity}%`;
      }
    }
    const basePay = Math.round(job.reward * getPayMult(job) * (job.kind === 'fragile' ? Math.max(0.55, jobIntegrity / 100) : 1));
    const payout = basePay + bonus;
    state.credits += payout;
    state.completedJobs += 1;
    state.activeJobId = null;
    jobTimer = 0;
    jobIntegrity = 100;
    jobStopIndex = 0;
    jobKills = 0;
    salvageCollected = false;

    const facDef = job.faction ? FACTIONS.find(f => f.id === job.faction) : null;
    const repDetail = facDef && job.repReward ? `${facDef.shortName} +${job.repReward}` : '';
    const detailParts = [bonusNote, repDetail, `Total Completed: ${state.completedJobs}`].filter(Boolean);
    const payoutStr = `+${payout.toLocaleString()} CR`;
    const detailStr = detailParts.join(' · ');

    lastDeliveredBanner = { title: job.title, payout: payoutStr, detail: detailStr, at: Date.now() };
    soundFX.playMissionComplete();
    showMissionFlash({
      kicker: '★ MISSION COMPLETE ★',
      title: job.title,
      payout: payoutStr,
      detail: detailStr,
      accent: 'gold'
    });
    toast(`✓ Contract Complete: "${job.title}" (+${payout} CR)${bonusNote ? ` (${bonusNote})` : ''}`);
    if (job.faction && job.repReward) adjustFactionRep(job.faction, job.repReward);
    if (job.rivalFaction && job.rivalRepDelta) adjustFactionRep(job.rivalFaction, job.rivalRepDelta);
    autoSave();
    updateHUD();
  } else if (job.kind === 'salvage' && job.targetTerminal === term.id && !salvageCollected) {
    toast(`📦 Retrieve the ${job.salvagePos?.label ?? 'Salvage Pod'} first (follow the golden beacon)!`);
  } else if (job.kind === 'bounty' && job.targetTerminal === term.id && jobKills < (job.bountyTargetCount ?? 2)) {
    toast(`🎯 Bounty progress: ${jobKills}/${job.bountyTargetCount ?? 2} hostiles neutralized!`);
  }
}

type NearbyItem =
  | { kind: 'interior_hotspot'; id: string; label: string; obj: InteriorHotspot }
  | { kind: 'door'; id: string; label: string; obj: InteriorDoorDef }
  | { kind: 'npc'; id: string; label: string; obj: NpcDef }
  | { kind: 'wiring_panel'; id: string; label: string; obj: WiringPanelDef }
  | { kind: 'rooftop_lift'; id: string; label: string }
  | { kind: 'salvage'; id: string; label: string; job: JobDef }
  | { kind: 'terminal'; id: string; label: string; obj: (typeof world.terminals)[number] }
  | { kind: 'switch'; id: string; label: string; obj: (typeof world.switches)[number] }
  | { kind: 'ore'; id: string; label: string; obj: (typeof world.oreNodes)[number] }
  | { kind: 'artifact'; id: string; label: string; obj: (typeof ARTIFACTS)[number] }
  | { kind: 'blueprint'; id: string; label: string; obj: (typeof BLUEPRINTS)[number] }
  | { kind: 'enemy'; id: string; label: string; obj: EnemySpawnDef };

let nearest: NearbyItem | null = null;

function findNearest(): NearbyItem | null {
  if (activeInteriorId) {
    const hs = scene3d.interiors.findNearestHotspot(state.player.x, state.player.y);
    return hs ? { kind: 'interior_hotspot', id: hs.id, label: hs.label, obj: hs } : null;
  }
  let best: NearbyItem | null = null;
  let bestDist = 1.85;
  const check = (x: number, y: number, z: number, item: NearbyItem, radius = 1.85) => {
    if (Math.abs(state.player.z - z) > 0.65) return;
    const d = Math.hypot(state.player.x - x, state.player.y - y);
    if (d < Math.min(bestDist, radius)) { bestDist = d; best = item; }
  };

  // Active Salvage Recovery Pod
  const activeJob = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
  if (activeJob?.kind === 'salvage' && activeJob.salvagePos && !salvageCollected) {
    const sp = activeJob.salvagePos;
    check(sp.x, sp.y, sp.z, { kind: 'salvage', id: `salv_${activeJob.id}`, label: `[E] Recover ${sp.label}`, job: activeJob }, 2.1);
  }

  // Named 3D NPCs (Milestone 3.2)
  for (const npc of NPCS) {
    check(npc.x, npc.y, npc.z, { kind: 'npc', id: npc.id, label: `[E] Talk to ${npc.name} (${npc.role})`, obj: npc }, 1.75);
  }

  // Interactive Wall Power-Routing Panels (Milestone 3.3)
  for (const p of WIRING_PANELS) {
    const solved = state.solvedPanels.has(p.id);
    check(
      p.x,
      p.y,
      p.z,
      { kind: 'wiring_panel', id: p.id, label: solved ? `[E] Inspect ${p.name} (ONLINE)` : `[E] Hack / Route ${p.name}`, obj: p },
      1.75
    );
  }

  // Sleep Pods Hydraulic Rooftop Lift (Z=0 <-> Z=2)
  const liftPowered = state.solvedPanels.has(ROOFTOP_LIFT.panelId);
  const atLiftLow = Math.abs(state.player.z - ROOFTOP_LIFT.zLow) <= 0.65;
  const atLiftHigh = Math.abs(state.player.z - ROOFTOP_LIFT.zHigh) <= 0.65;
  if (atLiftLow || atLiftHigh) {
    const liftZ = atLiftHigh ? ROOFTOP_LIFT.zHigh : ROOFTOP_LIFT.zLow;
    const liftLabel = !liftPowered
      ? `[E] ${ROOFTOP_LIFT.name} (UNPOWERED — Trace Conduit to Junction Box)`
      : atLiftHigh
        ? `[E] Ride Rooftop Lift Down (Z=2 → Z=0)`
        : `[E] Ride Rooftop Lift Up (Z=0 → Z=2)`;
    check(ROOFTOP_LIFT.x, ROOFTOP_LIFT.y, liftZ, { kind: 'rooftop_lift', id: ROOFTOP_LIFT.id, label: liftLabel }, 1.65);
  }

  // Exterior Building & Vault Doorways
  for (const d of INTERIOR_DOORS) {
    if (d.requiresShuttle && !getBestPadShip()) continue;
    if (d.requiresPanel && !state.solvedPanels.has(d.requiresPanel)) continue;
    const verb = d.theme === 'shuttle' ? 'Board' : 'Enter';
    check(d.x, d.y, d.z, { kind: 'door', id: `door_${d.id}`, label: `[E] ${verb} ${d.name}`, obj: d }, 1.65);
  }
  for (const t of world.terminals) check(t.x + 0.5, t.y + 0.5, t.z, { kind: 'terminal', id: t.id, label: `[E] ${t.name}`, obj: t });
  for (const s of world.switches) check(s.x + 0.5, s.y + 0.5, s.z, { kind: 'switch', id: s.id, label: `[E] Toggle ${s.name}`, obj: s });
  for (const o of world.oreNodes) check(o.x + 0.5, o.y + 0.5, o.z, { kind: 'ore', id: o.id, label: `[E] Mine ${ORES.find(x => x.id === o.oreId)?.name}`, obj: o });
  for (const a of ARTIFACTS) {
    if (a.x < 0) continue;
    if (state.collectedArtifacts.has(a.id)) continue;
    if (a.requiresCircuit && !state.circuits[a.requiresCircuit]) continue;
    check(a.x + 0.5, a.y + 0.5, a.z, { kind: 'artifact', id: a.id, label: `[E] Collect ${a.name}`, obj: a });
  }
  for (const bp of BLUEPRINTS) {
    if (bp.x === undefined || bp.y === undefined) continue;
    if (state.blueprints.has(bp.id)) continue;
    check(bp.x + 0.5, bp.y + 0.5, bp.z ?? 0, { kind: 'blueprint', id: bp.id, label: `[E] Collect ${bp.name}`, obj: bp }, 2.0);
  }
  const duelEnemy = scene3d.combat.findNearestDuelEnemy(state.player.x, state.player.y, 2.8);
  if (duelEnemy && state.player.z < 0.7) {
    check(duelEnemy.x, duelEnemy.y, 0, { kind: 'enemy', id: `duel_${duelEnemy.id}`, label: `[E] ⚔ Duel ${duelEnemy.def.name} (1v1 Turn-Based)`, obj: duelEnemy.def }, 2.8);
  }
  return best;
}

function triggerInteract(): void {
  if (!nearest || mountAnim || liftAnim || battleArena.isOpen) return;
  interactPulse = 1.0;

  if (nearest.kind === 'enemy') {
    startTurnBattle(nearest.obj, false);
    return;
  }

  if (nearest.kind === 'blueprint') {
    const bp = nearest.obj;
    state.blueprints.add(bp.id);
    soundFX.playCollectRelic();
    toast(`📜 Recovered ${bp.name}! Visit Tidewater Forge & Weapon Workshop to craft it.`);
    autoSave(); updateHUD();
    return;
  }

  if (nearest.kind === 'salvage') {
    salvageCollected = true;
    soundFX.playObjectiveUpdate();
    showMissionFlash({
      kicker: '📦 SALVAGE POD RECOVERED',
      title: nearest.job.title,
      detail: `Deliver ${nearest.job.salvagePos?.label ?? 'Salvage Pod'} → ${nearest.job.toName}`,
      accent: 'cyan'
    });
    toast(`📦 Recovered ${nearest.job.salvagePos?.label ?? 'Salvage Pod'}! Deliver it to ${nearest.job.toName}.`);
    updateHUD();
    return;
  }

  if (nearest.kind === 'npc') {
    openNpcModal(nearest.obj);
    return;
  }

  if (nearest.kind === 'wiring_panel') {
    openWiringPuzzleModal(nearest.obj);
    return;
  }

  if (nearest.kind === 'rooftop_lift') {
    if (!state.solvedPanels.has(ROOFTOP_LIFT.panelId)) {
      toast('⚡ Hydraulic Lift has no power! Follow the orange conduit east to the Sleep Pods Junction Box.');
      return;
    }
    if (state.player.mounted) {
      toast('Dismount your vehicle [F] before riding the rooftop lift.');
      return;
    }
    const goingUp = state.player.z < 1.0;
    const targetZ = goingUp ? ROOFTOP_LIFT.zHigh : ROOFTOP_LIFT.zLow;
    state.player.x = ROOFTOP_LIFT.x;
    state.player.y = ROOFTOP_LIFT.y;
    liftAnim = { fromZ: state.player.z, toZ: targetZ, t: 0, duration: 0.95 };
    toast(goingUp ? '⬆ Riding Hydraulic Lift to Tier-2 Sleep Pods Roof!' : '⬇ Lowering Hydraulic Lift to Street Level.');
    return;
  }

  if (nearest.kind === 'door') {
    enterInteriorRoom(nearest.obj.id);
    return;
  }

  if (nearest.kind === 'interior_hotspot') {
    const act = nearest.obj.action;
    if (act === 'exit') { exitInteriorRoom(); return; }
    if (act === 'rest') { advanceDayAndMarket('Sleep Pod #04'); return; }
    if (act === 'shuttle_bunk') { advanceDayAndMarket('Nomad Shuttle Bunk'); return; }
    if (act === 'noodle_order') {
      if (state.credits < 15) { toast('Need 15 CR for a steaming bowl of Stacks Noodles.'); return; }
      state.credits -= 15;
      noodleBoostTimer = 90;
      const tip = DINER_RUMORS[rumorIdx % DINER_RUMORS.length];
      rumorIdx += 1;
      toast(`🍜 Hot Noodles (+22% speed for 90s)! Rumor: "${tip}"`);
      autoSave(); updateHUD();
      return;
    }
    if (act === 'pod_terminal') {
      const term = world.terminals.find(t => t.id === 'term_sleep') ?? world.terminals[0];
      checkAndDeliverJobAtTerminal(term);
      openTerminalModal(term);
      return;
    }
    if (act === 'garage_bay') {
      const term = world.terminals.find(t => t.id === 'term_tidewater') ?? world.terminals[0];
      checkAndDeliverJobAtTerminal(term);
      openTerminalModal(term);
      return;
    }
    if (act === 'exchange') {
      const targetId = activeInteriorId === 'spaceport_concourse' ? 'term_vespera_spaceport' : 'term_bluffs';
      const term = world.terminals.find(t => t.id === targetId) ?? world.terminals[0];
      checkAndDeliverJobAtTerminal(term);
      openTerminalModal(term);
      return;
    }
    if (act === 'shuttle_cockpit') { openShuttleCockpitModal(); return; }
    if (act === 'shuttle_refinery') { openShuttleRefineryModal(); return; }
    if (act === 'shuttle_artifacts') { openShuttleArtifactsModal(); return; }
    if (act === 'black_market_fence') { openBlackMarketModal(); return; }
    if (act === 'weapon_workshop') { openWorkshopModal(); return; }
    if (act === 'dojo_train') { openDojoModal(); return; }
    if (act === 'dojo_spar') { triggerDuelNearest(); return; }
    if (act === 'bookstore_stella') { openBookstoreModal('stella_bookstore'); return; }
    if (act === 'bookstore_vespera') { openBookstoreModal('vespera_bookstore'); return; }
    return;
  }

  if (nearest.kind === 'switch') {
    const sw = nearest.obj;
    sw.on = !sw.on;
    soundFX.playRelayToggle(sw.on);
    const swA = world.switches.find(s => s.id === 'sw_checkpoint_a');
    const swB = world.switches.find(s => s.id === 'sw_checkpoint_b');
    if (swA?.on && swB?.on && !state.circuits.checkpoint) {
      state.circuits.checkpoint = true;
      soundFX.playCircuitSolved();
      adjustFactionRep('stacks_syndicate', 10);
      adjustFactionRep('bluffs_guild', -6);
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
    const cap = getCargoCapacity();
    const qty = Math.min(1 + getMineBonus(), cap - getCargoUsed());
    if (qty <= 0) { toast(`Cargo hold full (${cap}/${cap})! Sell/refine ore or upgrade vehicle.`); return; }
    node.charges -= 1; node.regenTimer = 28;
    state.ores[node.oreId] = (state.ores[node.oreId] ?? 0) + qty;
    soundFX.playMineOre();
    toast(`⛏ Mined +${qty} ${ORES.find(o => o.id === node.oreId)?.name}`);
    autoSave(); updateHUD();
    return;
  }
  if (nearest.kind === 'artifact') {
    const a = nearest.obj;
    state.collectedArtifacts.add(a.id);
    if (state.equippedArtifacts.size < 3) state.equippedArtifacts.add(a.id);
    soundFX.playCollectRelic();
    adjustFactionRep('archivist_order', 8, true);
    toast(`✦ Collected Artifact: ${a.name} (${a.buffText}) · +8 Archivists!`);
    autoSave(); updateHUD();
    return;
  }
  if (nearest.kind === 'terminal') {
    const term = nearest.obj;
    checkAndDeliverJobAtTerminal(term);
    openTerminalModal(term);
    updateHUD();
  }
}

// --- Modals ---
const modalBackdrop = document.getElementById('modal-backdrop')!;
const modalCard = document.getElementById('modal-card')!;

function closeModal(): void {
  modalBackdrop.classList.remove('open');
  lastDeliveredBanner = null;
}

function openTerminalModal(term: (typeof world.terminals)[number]): void {
  const isBluffs = term.theme === 'bluffs';
  const isVesperaSpaceport = term.kind === 'hangar' || term.kind === 'spaceport_exchange';
  modalCard.className = isBluffs ? 'modal-card modal-bluffs' : 'modal-card modal-slums';
  const baseSellMult = term.kind === 'spaceport_exchange' ? 1.25 : isBluffs ? 1.2 : 1.0;
  const sellMult = baseSellMult * getSellMultBonus();
  const refMult = getRefineryMult();

  const jobsHtml = JOB_TEMPLATES.filter(j => j.targetTerminal !== term.id).map(j => {
    const active = state.activeJobId === j.id;
    const pay = Math.round(j.reward * getPayMult(j));
    const kindBadge = j.kind === 'timed' ? '<span class="pill-tag">⏱ TIMED</span>'
      : j.kind === 'fragile' ? '<span class="pill-tag">💎 FRAGILE</span>'
      : j.kind === 'chain' ? '<span class="pill-tag">🔗 3-STOP</span>'
      : j.kind === 'bounty' ? '<span class="pill-warn">🎯 BOUNTY</span>'
      : j.kind === 'smuggle' ? '<span class="pill-warn">⚠ CONTRABAND</span>'
      : j.kind === 'salvage' ? '<span class="pill-violet">📦 SALVAGE</span>' : '';
    const fac = j.faction ? FACTIONS.find(f => f.id === j.faction) : null;
    const facNote = fac ? ` · ${fac.shortName} +${j.repReward ?? 8}` : '';
    const rivalNote = j.rivalFaction ? ` / ${FACTIONS.find(f => f.id === j.rivalFaction)?.shortName} ${j.rivalRepDelta}` : '';
    return `<div class="row">
      <div><strong>${j.title} ${kindBadge} ${j.interCity ? '<span class="pill-tag">INTER-CITY</span>' : ''}</strong><div class="sub">${j.desc}<br/>→ ${j.toName} (<span class="cr">${pay} CR</span>${facNote}${rivalNote})</div></div>
      <button class="btn ${active ? 'dim' : 'cyan'}" data-accept-job="${j.id}" ${active ? 'disabled' : ''}>${active ? 'Active' : 'Accept'}</button>
    </div>`;
  }).join('');

  const marketHtml = ORES.map(o => {
    const rawQty = state.ores[o.id] ?? 0;
    const refQty = state.refinedOres[o.id] ?? 0;
    const unitRaw = Math.round((state.marketPrices[o.id] ?? o.basePrice) * sellMult);
    const unitRef = Math.round(unitRaw * refMult);
    const totalQty = rawQty + refQty;
    return `<div class="row">
      <div><strong>${o.name}</strong><div class="sub">Raw: ${rawQty} (${unitRaw} CR) · Refined: ${refQty} (${unitRef} CR)</div></div>
      <button class="btn ${totalQty > 0 ? 'amber' : 'dim'}" data-sell-ore="${o.id}" data-mult="${sellMult}" ${totalQty > 0 ? '' : 'disabled'}>Sell All</button>
    </div>`;
  }).join('');

  const armoryHtml = `
    <div class="row">
      <div><strong>Repair Street Vehicle Hull (${Math.round(state.vehHull)}/100)</strong><div class="sub">Full chassis &amp; shield-emitter overhaul at Tidewater / Spaceport bay.</div></div>
      <button class="btn ${state.vehHull < 100 && state.credits >= 45 ? 'amber' : 'dim'}" id="btn-repair-hull" ${state.vehHull >= 100 || state.credits < 45 ? 'disabled' : ''}>${state.vehHull >= 100 ? '100% OK' : 'Repair (45 CR)'}</button>
    </div>
    <div class="row">
      <div><strong>Med-Stim Pack (Owned: ${state.stims})</strong><div class="sub">Restores +55 HP &amp; +20 Shield on demand via [H] or HUD button.</div></div>
      <button class="btn ${state.credits >= 35 ? 'cyan' : 'dim'}" id="btn-buy-stim" ${state.credits < 35 ? 'disabled' : ''}>Buy (35 CR)</button>
    </div>
    ${WEAPONS.filter(w => !w.blueprintId || state.ownedWeapons.has(w.id)).map(w => {
      const owned = state.ownedWeapons.has(w.id);
      const eq = state.activeWeaponId === w.id;
      const afford = state.credits >= w.cost;
      const catTag = `<span class="pill-tag">${w.category.toUpperCase()}</span>`;
      return `<div class="row">
        <div><strong>${w.name}</strong> ${catTag} ${eq ? '<span class="pill-tag">EQUIPPED</span>' : ''}<div class="sub">${w.desc} (${w.damage * w.hits} dmg · ${w.focusCost}F · ${w.specialLabel})</div></div>
        <button class="btn ${eq ? 'dim' : owned ? 'cyan' : afford ? 'amber' : 'dim'}" data-weapon-id="${w.id}" ${eq || (!owned && !afford) ? 'disabled' : ''}>${eq ? 'Active' : owned ? 'Equip' : `${w.cost} CR`}</button>
      </div>`;
    }).join('')}
    <div class="sub" style="margin-top:4px;opacity:0.85;">💡 Tip: Visit <strong>Tidewater Forge &amp; Weapon Workshop</strong> in Stella Beach to craft advanced Projectile, Energy &amp; Particle weapons cheaper using mined minerals &amp; found Blueprints!</div>
  `;

  const vehHtml = VEHICLES.map(v => {
    const owned = state.ownedVehicles.has(v.id);
    const afford = state.credits >= v.cost;
    const needsSpaceport = v.mode === 'pad' && !isVesperaSpaceport;
    return `<div class="row">
      <div><strong>Tier ${v.tier}: ${v.name}</strong><div class="sub">${v.desc} (Cargo ${v.cargo})</div></div>
      <button class="btn ${owned ? 'dim' : needsSpaceport ? 'dim' : afford ? 'amber' : 'dim'}" data-buy-veh="${v.id}" ${owned || !afford || needsSpaceport ? 'disabled' : ''}>${owned ? 'Owned' : needsSpaceport ? 'Vespera Spaceport' : `${v.cost} CR`}</button>
    </div>`;
  }).join('');

  const showDelivered = lastDeliveredBanner && Date.now() - lastDeliveredBanner.at < 8000;
  const deliveredHtml = showDelivered ? `
    <div class="modal-complete-strip">
      <div>
        <div class="mcs-kicker">★ MISSION COMPLETE · CONTRACT PAID</div>
        <div class="mcs-title">${lastDeliveredBanner!.title}</div>
        <div class="mcs-sub">${lastDeliveredBanner!.detail}</div>
      </div>
      <div class="mcs-pay">${lastDeliveredBanner!.payout}</div>
    </div>
  ` : '';

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">${isVesperaSpaceport ? 'VESPERA BEACH ORBITAL SPACEPORT' : isBluffs ? 'DIRECTORATE EXCHANGE NETWORK' : 'STELLA BEACH TERMINAL'}</div><div class="m-title">${term.name}</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      ${deliveredHtml}
      <div class="sec-title">CONTRACTS, BOUNTIES &amp; SMUGGLING</div>${jobsHtml}
      <div class="sec-title" style="margin-top:12px;">ARMORY, MED-STIMS &amp; CHASSIS REPAIR (MILESTONE 3.5)</div>${armoryHtml}
      <div class="sec-title" style="margin-top:12px;">ORE &amp; REFINED INGOT MARKET ${sellMult > 1.01 ? `(+${Math.round((sellMult - 1) * 100)}% BONUS)` : ''}</div>${marketHtml}
      <div class="sec-title" style="margin-top:12px;">VEHICLE &amp; STARSHIP BAY</div>${vehHtml}
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelector('#btn-repair-hull')?.addEventListener('click', () => {
    if (state.vehHull >= 100 || state.credits < 45) return;
    state.credits -= 45;
    state.vehHull = 100;
    toast('🔧 Vehicle hull & shield emitters restored to 100%!');
    autoSave(); updateHUD(); openTerminalModal(term);
  });
  modalCard.querySelector('#btn-buy-stim')?.addEventListener('click', () => {
    if (state.credits < 35) return;
    state.credits -= 35;
    state.stims += 1;
    toast(`✚ Purchased Med-Stim (Total: ${state.stims}). Press [H] anytime to heal!`);
    autoSave(); updateHUD(); openTerminalModal(term);
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-weapon-id]').forEach(b => {
    b.onclick = () => {
      const wid = b.dataset.weaponId as WeaponId;
      const w = WEAPONS.find(x => x.id === wid)!;
      if (!state.ownedWeapons.has(wid)) {
        if (state.credits < w.cost) return;
        state.credits -= w.cost;
        state.ownedWeapons.add(wid);
        toast(`🔫 Purchased & equipped ${w.name}!`);
      } else {
        toast(`🔫 Equipped ${w.name}.`);
      }
      state.activeWeaponId = wid;
      autoSave(); updateHUD(); openTerminalModal(term);
    };
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-accept-job]').forEach(b => {
    b.onclick = () => { acceptJob(b.dataset.acceptJob!); openTerminalModal(term); };
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-sell-ore]').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.sellOre!;
      const rawQty = state.ores[id] ?? 0;
      const refQty = state.refinedOres[id] ?? 0;
      const mult = Number(b.dataset.mult || 1);
      const unitRaw = Math.round((state.marketPrices[id] ?? 28) * mult);
      const unitRef = Math.round(unitRaw * getRefineryMult());
      const gain = rawQty * unitRaw + refQty * unitRef;
      state.ores[id] = 0;
      state.refinedOres[id] = 0;
      state.credits += gain;
      if (isBluffs && gain >= 120) adjustFactionRep('bluffs_guild', 4, true);
      toast(`Sold ${rawQty} raw + ${refQty} refined ${id} for +${gain} CR`);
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
      toast(`★ Purchased ${v.name}!${v.mode === 'pad' ? ' Docked on Vespera Orbital Launch Apron — walk over or tap Board Nomad Shuttle!' : ' Parked beside you — press [F] to board!'}`);
      autoSave(); updateHUD(); openTerminalModal(term);
    };
  });
  modalBackdrop.classList.add('open');
}

// ============================================================================
// MILESTONE 3.2 — GRITTY CYBERPUNK NPC DIALOGUE & 4-FACTION INTEL MODALS
// ============================================================================
function openFactionsModal(): void {
  modalCard.className = 'modal-card modal-slums';
  const facHtml = FACTIONS.map(f => {
    const rep = state.factions[f.id] ?? 0;
    const rank = getFactionRank(rep);
    const pct = Math.max(0, Math.min(100, rep));
    return `<div class="row" style="flex-direction:column;align-items:stretch;gap:4px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong style="color:${f.color};">${f.name}</strong>
        <span class="pill-tag">${rank.toUpperCase()} (${rep}/100)</span>
      </div>
      <div class="fac-bar-wrap"><div class="fac-bar-fill" style="width:${pct}%;background:${f.color};"></div></div>
      <div class="sub">${f.perkTrusted}<br/>${f.perkAlly}</div>
    </div>`;
  }).join('');

  const circuitsHtml = WIRING_PANELS.map(p => {
    const solved = state.solvedPanels.has(p.id);
    return `<div class="row">
      <div><strong>${p.name}</strong> ${solved ? '<span class="pill-tag">ROUTED / ONLINE</span>' : '<span class="pill-warn">LOCKED</span>'}<div class="sub">${p.unlockDesc}</div></div>
      <button class="btn ${solved ? 'dim' : 'cyan'}" data-jump-panel="${p.id}">Locate</button>
    </div>`;
  }).join('');

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">MILESTONE 3 · SOFT-TENSION STANDING &amp; GRID INTEL</div><div class="m-title">District Factions &amp; Exposed Wiring Grid</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="sec-title">4 DISTRICT FACTIONS (NORMAL JOBS NEUTRAL · SMUGGLING &amp; HACKS SHIFT RIVALS)</div>
      ${facHtml}
      <div class="sec-title" style="margin-top:12px;">EXPOSED WIRING &amp; POWER-ROUTING CIRCUITS</div>
      ${circuitsHtml}
      <div class="sub" style="margin-top:8px;">Bluffs Checkpoint Clearance: <strong style="color:${isCheckpointOpen() ? '#5ceef7' : '#ff8c7a'};">${isCheckpointOpen() ? 'OPEN / BYPASSED' : 'LOCKED (Hack Relay, Bribe Hale, Hit Directorate Trusted 50+, or Buy Hover Car)'}</strong></div>
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelectorAll<HTMLButtonElement>('[data-jump-panel]').forEach(b => {
    b.onclick = () => {
      const p = WIRING_PANELS.find(x => x.id === b.dataset.jumpPanel)!;
      teleportTo(p.x - 0.35, p.y + 0.35, p.name);
    };
  });
  modalBackdrop.classList.add('open');
}

function openNpcModal(npc: NpcDef): void {
  const fac = FACTIONS.find(f => f.id === npc.faction)!;
  const rep = state.factions[npc.faction] ?? 0;
  const rank = getFactionRank(rep);
  modalCard.className = npc.faction === 'bluffs_guild' && npc.id === 'npc_aurelia' ? 'modal-card modal-bluffs' : 'modal-card modal-slums';

  const offerJob = npc.offerJobId ? JOB_TEMPLATES.find(j => j.id === npc.offerJobId) : null;
  const jobActive = offerJob && state.activeJobId === offerJob.id;

  let specialHtml = '';
  if (npc.specialAction === 'checkpoint_pass') {
    const freeSpoof = (state.factions.stacks_syndicate ?? 0) >= 80;
    const alreadyOpen = isCheckpointOpen();
    specialHtml = `<div class="row">
      <div><strong>${freeSpoof ? 'Syndicate Backchannel Pass (FREE)' : 'Grease a Quiet Transit Permit'}</strong><div class="sub">${alreadyOpen ? 'You already have Bluffs Checkpoint clearance.' : freeSpoof ? 'Fixer Syndicate Ally perk clears Hale’s scanners at zero cost.' : 'Slip Hale 180 CR under the table for permanent Bluffs Checkpoint clearance & scan immunity.'}</div></div>
      <button class="btn ${alreadyOpen ? 'dim' : 'amber'}" id="npc-special-btn" ${alreadyOpen || (!freeSpoof && state.credits < 180) ? 'disabled' : ''}>${alreadyOpen ? 'Cleared' : freeSpoof ? 'Claim Free' : 'Bribe 180 CR'}</button>
    </div>`;
  } else if (npc.specialAction === 'archivist_scan') {
    const ownedCount = state.collectedArtifacts.size;
    const bounty = 140 + ((state.factions.archivist_order ?? 0) >= 80 ? 45 : 0);
    specialHtml = `<div class="row">
      <div><strong>Share Founders Relic Telemetry</strong><div class="sub">Upload scan logs from your ${ownedCount} collected artifact(s) to the Hollow Archivists (+${bounty} CR &amp; +14 Archivists). Keeps your physical relics!</div></div>
      <button class="btn ${ownedCount > 0 ? 'cyan' : 'dim'}" id="npc-special-btn" ${ownedCount > 0 ? '' : 'disabled'}>Upload Logs</button>
    </div>`;
  } else if (npc.specialAction === 'noodle_boost') {
    specialHtml = `<div class="row">
      <div><strong>Hot Burner Broth (15 CR)</strong><div class="sub">+22% sprint &amp; bike speed for 90s — essential for Timed Hot-Food Runs.</div></div>
      <button class="btn ${state.credits >= 15 ? 'amber' : 'dim'}" id="npc-special-btn" ${state.credits >= 15 ? '' : 'disabled'}>Buy (15 CR)</button>
    </div>`;
  } else if (npc.specialAction === 'dock_favor') {
    specialHtml = `<div class="row">
      <div><strong>Union Grease &amp; Quick Tune (25 CR)</strong><div class="sub">Boosts Dock Union standing (+8) and refreshes street sprint speed for 60s.</div></div>
      <button class="btn ${state.credits >= 25 ? 'cyan' : 'dim'}" id="npc-special-btn" ${state.credits >= 25 ? '' : 'disabled'}>Tune (25 CR)</button>
    </div>`;
  } else if (npc.specialAction === 'vault_tip') {
    const open = state.solvedPanels.has('panel_black_market');
    specialHtml = `<div class="row">
      <div><strong>Underground Fixer Vault Access</strong><div class="sub">${open ? 'Hatch is unbolted! Step straight down into the Fixer Vault.' : 'Hack the Crossroads Alley Security Latch (x:13, y:12) to enter Kestrel’s secret vault.'}</div></div>
      <button class="btn ${open ? 'amber' : 'cyan'}" id="npc-special-btn">${open ? 'Enter Vault' : 'Trace Latch'}</button>
    </div>`;
  } else if (npc.specialAction === 'market_tip') {
    const ownedRelics = Array.from(state.collectedArtifacts);
    specialHtml = `<div class="row">
      <div><strong>Corporate Relic Appraisal</strong><div class="sub">Directorate pays +35% over market for a physical artifact—at the cost of -8 Hollow Archivists standing.</div></div>
      <button class="btn ${ownedRelics.length > 0 ? 'amber' : 'dim'}" id="npc-special-btn" ${ownedRelics.length > 0 ? '' : 'disabled'}>Sell 1 Relic (+35%)</button>
    </div>`;
  }

  const jobHtml = offerJob ? `<div class="row">
    <div><strong>${offerJob.title}</strong><div class="sub">${offerJob.desc}<br/>Payout: <span class="cr">${Math.round(offerJob.reward * getPayMult(offerJob))} CR</span> · ${fac.shortName} +${offerJob.repReward ?? 10}${offerJob.rivalFaction ? ` · ${FACTIONS.find(f => f.id === offerJob.rivalFaction)?.shortName} ${offerJob.rivalRepDelta}` : ''}</div></div>
    <button class="btn ${jobActive ? 'dim' : 'cyan'}" id="npc-accept-job" ${jobActive ? 'disabled' : ''}>${jobActive ? 'Active' : 'Take Job'}</button>
  </div>` : '';

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker" style="color:${fac.color};">${fac.name.toUpperCase()} · ${rank.toUpperCase()} (${rep}/100)</div><div class="m-title">${npc.name} — ${npc.role}</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="npc-quote">“${npc.greeting}”</div>
      <div class="npc-rumor"><strong>STREET INTEL:</strong> ${npc.rumor}</div>
      ${jobHtml}
      ${specialHtml}
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  const accBtn = modalCard.querySelector<HTMLButtonElement>('#npc-accept-job');
  if (accBtn && offerJob) {
    accBtn.onclick = () => { acceptJob(offerJob.id); closeModal(); };
  }
  const spBtn = modalCard.querySelector<HTMLButtonElement>('#npc-special-btn');
  if (spBtn) {
    spBtn.onclick = () => {
      if (npc.specialAction === 'checkpoint_pass') {
        const freeSpoof = (state.factions.stacks_syndicate ?? 0) >= 80;
        if (!freeSpoof) {
          if (state.credits < 180) return;
          state.credits -= 180;
        }
        state.checkpointPass = true;
        adjustFactionRep('bluffs_guild', 8);
        toast('🪪 Officer Hale pocketed the grease—Bluffs Checkpoint clearance & contraband blind-eye active!');
        autoSave(); updateHUD(); openNpcModal(npc);
      } else if (npc.specialAction === 'archivist_scan') {
        const bounty = 140 + ((state.factions.archivist_order ?? 0) >= 80 ? 45 : 0);
        state.credits += bounty;
        adjustFactionRep('archivist_order', 14);
        toast(`✦ Archivist Nyx decoded your relic signatures (+${bounty} CR)!`);
        autoSave(); updateHUD(); closeModal();
      } else if (npc.specialAction === 'noodle_boost') {
        if (state.credits < 15) return;
        state.credits -= 15;
        noodleBoostTimer = 90;
        adjustFactionRep('dock_union', 4, true);
        toast('🍜 Mama Lin’s burner broth hits hard! +22% speed for 90s.');
        autoSave(); updateHUD(); closeModal();
      } else if (npc.specialAction === 'dock_favor') {
        if (state.credits < 25) return;
        state.credits -= 25;
        noodleBoostTimer = Math.max(noodleBoostTimer, 60);
        adjustFactionRep('dock_union', 8);
        toast('🔧 Dockmaster Vance tuned your rig! +22% speed for 60s.');
        autoSave(); updateHUD(); closeModal();
      } else if (npc.specialAction === 'vault_tip') {
        if (state.solvedPanels.has('panel_black_market')) {
          enterInteriorRoom('black_market');
        } else {
          teleportTo(13.3, 12.9, 'Crossroads Alley Security Latch');
        }
      } else if (npc.specialAction === 'market_tip') {
        const firstId = Array.from(state.collectedArtifacts)[0];
        const art = ARTIFACTS.find(a => a.id === firstId);
        if (!art) return;
        const pay = Math.round(art.sellValue * 1.35);
        state.collectedArtifacts.delete(art.id);
        state.equippedArtifacts.delete(art.id);
        state.credits += pay;
        adjustFactionRep('bluffs_guild', 12);
        adjustFactionRep('archivist_order', -8);
        toast(`💼 Broker Aurelia acquired ${art.name} for +${pay} CR!`);
        autoSave(); updateHUD(); openNpcModal(npc);
      }
    };
  }
  modalBackdrop.classList.add('open');
}

// ============================================================================
// MILESTONE 3.3 — INTERACTIVE 4-RELAY POWER-ROUTING CIRCUIT PUZZLE MODAL
// ============================================================================
function openWiringPuzzleModal(panel: WiringPanelDef): void {
  modalCard.className = 'modal-card modal-slums';
  const alreadySolved = state.solvedPanels.has(panel.id);
  const relayStates: [boolean, boolean, boolean, boolean] = alreadySolved
    ? [...panel.targetPattern]
    : [false, false, false, false];
  const labels = ['BUS A', 'SHUNT B', 'RELAY C', 'LOCK D'];

  const renderBoard = () => {
    const matched = relayStates.every((v, i) => v === panel.targetPattern[i]);
    const matchCount = relayStates.filter((v, i) => v === panel.targetPattern[i]).length;
    const pct = Math.round((matchCount / 4) * 100);
    const nodesHtml = relayStates.map((on, i) => `
      <button class="relay-node ${on ? 'on' : ''}" data-relay-idx="${i}" ${alreadySolved ? 'disabled' : ''}>
        <span class="r-lbl">${labels[i]}</span>
        <span class="r-st">${on ? 'ON ●' : 'OFF ○'}</span>
      </button>
    `).join('');

    modalCard.innerHTML = `
      <div class="modal-hdr">
        <div><div class="kicker">EXPOSED WIRING · POWER-ROUTING JUNCTION</div><div class="m-title">${panel.name}</div></div>
        <button class="close-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="npc-rumor"><strong>SCHEMATIC TRACE:</strong> ${panel.schematicHint}</div>
        <div class="wiring-board">
          <div style="display:flex;justify-content:space-between;font-family:ui-monospace,monospace;font-size:11px;color:#8bb3c7;">
            <span>INPUT: 120V LIVE TRUNK</span>
            <span style="color:${matched ? '#5ceef7' : '#f5b942'};">SIGNAL ALIGNMENT: ${pct}%</span>
          </div>
          <div class="wiring-bus">${nodesHtml}</div>
          <div class="sub">${panel.unlockDesc}</div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px;">
          ${alreadySolved
            ? '<span class="pill-tag">CIRCUIT ROUTED &amp; ONLINE</span>'
            : `<button class="btn ${matched ? 'cyan' : 'dim'}" id="btn-commit-wire" ${matched ? '' : 'disabled'}>Engage Bypass Circuit</button>`}
        </div>
      </div>
    `;

    modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
    modalCard.querySelectorAll<HTMLButtonElement>('[data-relay-idx]').forEach(b => {
      b.onclick = () => {
        const idx = Number(b.dataset.relayIdx);
        relayStates[idx] = !relayStates[idx];
        soundFX.playRelayToggle(relayStates[idx]);
        renderBoard();
      };
    });
    const commitBtn = modalCard.querySelector<HTMLButtonElement>('#btn-commit-wire');
    if (commitBtn) {
      commitBtn.onclick = () => {
        state.solvedPanels.add(panel.id);
        soundFX.playCircuitSolved();
        if (panel.id === 'panel_checkpoint_relay') {
          state.circuits.checkpoint = true;
        }
        toast(`⚡ ${panel.name} Routed! ${panel.unlockDesc}`);
        adjustFactionRep(panel.factionReward, panel.repGain);
        if (panel.rivalFaction && panel.rivalRepDelta) {
          adjustFactionRep(panel.rivalFaction, panel.rivalRepDelta);
        }
        autoSave(); updateHUD(); closeModal();
      };
    }
  };

  renderBoard();
  modalBackdrop.classList.add('open');
}

// ============================================================================
// MILESTONE 3.3 — UNDERGROUND FIXER VAULT BLACK-MARKET FENCE MODAL
// ============================================================================
function openBlackMarketModal(): void {
  modalCard.className = 'modal-card modal-slums';
  const synRep = state.factions.stacks_syndicate ?? 0;
  const discount = synRep >= 50 ? 0.8 : 1.0;
  const scramOwned = state.collectedArtifacts.has('signal_scrambler');
  const scramPrice = Math.round(420 * discount);
  const spoofPrice = Math.round(135 * discount);

  const oreRows = ORES.map(o => {
    const raw = state.ores[o.id] ?? 0;
    const ref = state.refinedOres[o.id] ?? 0;
    const total = raw + ref;
    const unitRaw = Math.round((state.marketPrices[o.id] ?? o.basePrice) * 1.28 * getSellMultBonus());
    const unitRef = Math.round(unitRaw * getRefineryMult());
    return `<div class="row">
      <div><strong>${o.name}</strong><div class="sub">Fence Raw: ${raw} (${unitRaw} CR) · Refined: ${ref} (${unitRef} CR)</div></div>
      <button class="btn ${total > 0 ? 'amber' : 'dim'}" data-bm-sell="${o.id}" ${total > 0 ? '' : 'disabled'}>Fence All (+28%)</button>
    </div>`;
  }).join('');

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">UNDERGROUND FIXER VAULT · STACKS SYNDICATE (${synRep}/100)</div><div class="m-title">Black-Market Fence &amp; Illicit Gear</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="sec-title">ILLICIT HARDWARE ${discount < 1 ? '(TRUSTED -20% DISCOUNT ACTIVE)' : ''}</div>
      <div class="row">
        <div><strong>✦ Syndicate Signal Scrambler (Relic)</strong><div class="sub">Cloaks Bluffs Checkpoint contraband scans &amp; adds +18% contract payout. Displays on your Shuttle shelf!</div></div>
        <button class="btn ${scramOwned ? 'dim' : state.credits >= scramPrice ? 'amber' : 'dim'}" id="bm-buy-scram" ${scramOwned || state.credits < scramPrice ? 'disabled' : ''}>${scramOwned ? 'Owned' : `${scramPrice} CR`}</button>
      </div>
      <div class="row">
        <div><strong>Forged Directorate Transit Chip</strong><div class="sub">Permanently spoofs Bluffs Checkpoint laser clearance without alerting Officer Hale.</div></div>
        <button class="btn ${state.checkpointPass ? 'dim' : state.credits >= spoofPrice ? 'cyan' : 'dim'}" id="bm-buy-spoof" ${state.checkpointPass || state.credits < spoofPrice ? 'disabled' : ''}>${state.checkpointPass ? 'Active' : `${spoofPrice} CR`}</button>
      </div>
      <div class="sec-title" style="margin-top:12px;">UNREGISTERED ORE FENCE (+28% PAY · -4 DIRECTORATE)</div>
      ${oreRows}
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelector('#bm-buy-scram')?.addEventListener('click', () => {
    if (scramOwned || state.credits < scramPrice) return;
    state.credits -= scramPrice;
    state.collectedArtifacts.add('signal_scrambler');
    if (state.equippedArtifacts.size < 3) state.equippedArtifacts.add('signal_scrambler');
    adjustFactionRep('stacks_syndicate', 10);
    toast('✦ Acquired Syndicate Signal Scrambler! Contraband scans are now cloaked.');
    autoSave(); updateHUD(); openBlackMarketModal();
  });
  modalCard.querySelector('#bm-buy-spoof')?.addEventListener('click', () => {
    if (state.checkpointPass || state.credits < spoofPrice) return;
    state.credits -= spoofPrice;
    state.checkpointPass = true;
    adjustFactionRep('stacks_syndicate', 8);
    adjustFactionRep('bluffs_guild', -5);
    toast('⚡ Forged Transit Chip loaded — Bluffs Checkpoint gate bypassed!');
    autoSave(); updateHUD(); openBlackMarketModal();
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-bm-sell]').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.bmSell!;
      const raw = state.ores[id] ?? 0;
      const ref = state.refinedOres[id] ?? 0;
      const unitRaw = Math.round((state.marketPrices[id] ?? 28) * 1.28 * getSellMultBonus());
      const unitRef = Math.round(unitRaw * getRefineryMult());
      const gain = raw * unitRaw + ref * unitRef;
      if (gain <= 0) return;
      state.ores[id] = 0; state.refinedOres[id] = 0;
      state.credits += gain;
      adjustFactionRep('stacks_syndicate', 5, true);
      adjustFactionRep('bluffs_guild', -4);
      toast(`🕶 Fenced ${id} in the Fixer Vault for +${gain} CR!`);
      autoSave(); updateHUD(); openBlackMarketModal();
    };
  });
  modalBackdrop.classList.add('open');
}

// --- Milestone 2.2 & 2.3: Nomad Planetary Shuttle Interactive Station Modals ---
function openShuttleCockpitModal(): void {
  modalCard.className = 'modal-card modal-slums';
  const yieldMult = (state.shuttleUpgrades.has('holo_scanner') ? 1.35 : 1.0) * getPayMult();

  const expHtml = EXPEDITIONS.map(ex => {
    const canFuel = state.credits >= ex.fuelCost;
    const estCr = Math.round(ex.creditsReward * yieldMult);
    const oreList = Object.entries(ex.ores)
      .map(([k, v]) => `+${Math.round((v ?? 0) * (state.shuttleUpgrades.has('holo_scanner') ? 1.35 : 1.0))} ${k}`)
      .join(', ');
    return `<div class="row">
      <div><strong>${ex.name}</strong> <span class="pill-tag">${ex.biome}</span><div class="sub">${ex.desc}<br/>Est. Yield: <span class="cr">${estCr} CR</span> &amp; ${oreList}</div></div>
      <button class="btn ${canFuel ? 'cyan' : 'dim'}" data-launch-exp="${ex.id}" ${canFuel ? '' : 'disabled'}>Launch (${ex.fuelCost} CR)</button>
    </div>`;
  }).join('');

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">NOMAD PLANETARY SHUTTLE · TWIN COCKPIT</div><div class="m-title">Orbital Flight Console &amp; Expeditions</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="sec-title">OFF-WORLD EXPEDITIONS ${state.shuttleUpgrades.has('holo_scanner') ? '(+35% HOLO-SCANNER BOOST)' : ''}</div>
      ${expHtml}
      <div class="sec-title" style="margin-top:12px;">PLANETARY SHUTTLE DROP (FAST-TRAVEL EXIT)</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn amber" id="drop-vespera">Exit to Vespera Spaceport Apron</button>
        <button class="btn cyan" id="drop-stella">Shuttle Drop → Stella Beach Docks</button>
      </div>
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelector('#drop-vespera')!.addEventListener('click', () => exitInteriorRoom({ x: 74.5, y: 5.5, label: 'Vespera Orbital Launch Apron' }));
  modalCard.querySelector('#drop-stella')!.addEventListener('click', () => exitInteriorRoom({ x: 3.4, y: 10.4, label: 'Stella Beach — Tidewater Docks' }));
  modalCard.querySelectorAll<HTMLButtonElement>('[data-launch-exp]').forEach(b => {
    b.onclick = () => {
      const ex = EXPEDITIONS.find(x => x.id === b.dataset.launchExp)!;
      if (state.credits < ex.fuelCost) return;
      state.credits -= ex.fuelCost;
      const crGain = Math.round(ex.creditsReward * yieldMult);
      state.credits += crGain;
      const cap = getCargoCapacity();
      let addedSummary: string[] = [];
      for (const [oreId, baseAmt] of Object.entries(ex.ores)) {
        const want = Math.round((baseAmt ?? 0) * (state.shuttleUpgrades.has('holo_scanner') ? 1.35 : 1.0));
        const room = Math.max(0, cap - getCargoUsed());
        const add = Math.min(want, room);
        if (add > 0) {
          state.ores[oreId] = (state.ores[oreId] ?? 0) + add;
          addedSummary.push(`+${add} ${oreId}`);
        }
      }
      state.day += 1;
      toast(`🚀 Expedition "${ex.name}" complete! +${crGain} CR${addedSummary.length ? ` · Cargo: ${addedSummary.join(', ')}` : ' (Cargo hold full!)'}`);
      autoSave(); updateHUD(); openShuttleCockpitModal();
    };
  });
  modalBackdrop.classList.add('open');
}

function openShuttleRefineryModal(): void {
  modalCard.className = 'modal-card modal-slums';
  const bonusPct = Math.round((getRefineryMult() - 1) * 100);
  const rows = ORES.map(o => {
    const raw = state.ores[o.id] ?? 0;
    const ref = state.refinedOres[o.id] ?? 0;
    const base = state.marketPrices[o.id] ?? o.basePrice;
    const refPrice = Math.round(base * getRefineryMult());
    return `<div class="row">
      <div><strong>${o.name}</strong><div class="sub">Raw: ${raw} (${base} CR) → Refined Ingots: ${ref} (<span class="cr">${refPrice} CR</span> each)</div></div>
      <button class="btn ${raw > 0 ? 'amber' : 'dim'}" data-refine-ore="${o.id}" ${raw > 0 ? '' : 'disabled'}>Refine All (+${bonusPct}%)</button>
    </div>`;
  }).join('');

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">NOMAD PLANETARY SHUTTLE · GALLEY &amp; SMELTER</div><div class="m-title">Micro-Refinery Bench (+${bonusPct}% Ore Value)</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="sec-title">ORE REFINING ${state.shuttleUpgrades.has('smelter_mk2') ? '· PLASMA MK.II INSTALLED' : '· UPGRADE ON ARTIFACT SHELF FOR +95%'}</div>
      ${rows}
      <div class="sec-title" style="margin-top:12px;">GALLEY SYNTH-COFFEE &amp; WATER COOLER</div>
      <div class="row">
        <div><strong>Brew Synth-Coffee</strong><div class="sub">Free on-board perk: refreshes +22% movement speed for 90s.</div></div>
        <button class="btn cyan" id="btn-coffee">Brew Free</button>
      </div>
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelector('#btn-coffee')!.addEventListener('click', () => {
    noodleBoostTimer = 90;
    toast('☕ Hot Synth-Coffee! +22% courier speed for 90s.');
    updateHUD();
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-refine-ore]').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.refineOre!;
      const raw = state.ores[id] ?? 0;
      if (raw <= 0) return;
      state.ores[id] = 0;
      state.refinedOres[id] = (state.refinedOres[id] ?? 0) + raw;
      toast(`🔥 Refined ${raw} ${id} into high-purity ingots (+${bonusPct}% market value)!`);
      autoSave(); updateHUD(); openShuttleRefineryModal();
    };
  });
  modalBackdrop.classList.add('open');
}

function openShuttleArtifactsModal(): void {
  modalCard.className = 'modal-card modal-slums';

  const artRows = ARTIFACTS.map(a => {
    const owned = state.collectedArtifacts.has(a.id);
    const eq = state.equippedArtifacts.has(a.id);
    return `<div class="row">
      <div><strong>${owned ? '✦ ' : '○ '}${a.name}</strong> ${eq ? '<span class="pill-tag">EQUIPPED</span>' : ''}<div class="sub">${owned ? `${a.buffText} · Mounted in 3D on your cabin shelf` : `Undiscovered — ${a.desc}`}</div></div>
      ${owned
        ? `<div style="display:flex;gap:6px;">
             <button class="btn ${eq ? 'amber' : 'cyan'}" data-toggle-art="${a.id}">${eq ? 'Unequip' : 'Equip'}</button>
             <button class="btn" data-sell-art="${a.id}">Sell (${a.sellValue} CR)</button>
           </div>`
        : `<span class="sub">Locked</span>`}
    </div>`;
  }).join('');

  const upgRows = SHUTTLE_UPGRADES.map(u => {
    const owned = state.shuttleUpgrades.has(u.id);
    const afford = state.credits >= u.cost;
    return `<div class="row">
      <div><strong>${u.name}</strong> ${owned ? '<span class="pill-tag">INSTALLED IN 3D</span>' : ''}<div class="sub">${u.perkText} — ${u.desc}</div></div>
      <button class="btn ${owned ? 'dim' : afford ? 'amber' : 'dim'}" data-buy-upg="${u.id}" ${owned || !afford ? 'disabled' : ''}>${owned ? 'Installed' : `${u.cost} CR`}</button>
    </div>`;
  }).join('');

  const lightBtnHtml = state.shuttleUpgrades.has('ambient_lighting')
    ? `<div class="row">
         <div><strong>Cabin Ambient Lighting Mode</strong><div class="sub">Current mode: ${state.shuttleLightMode === 'cyan' ? 'Cyberpunk Cyan' : 'Cozy Warm Amber'}</div></div>
         <button class="btn cyan" id="btn-toggle-cabin-light">Switch to ${state.shuttleLightMode === 'cyan' ? 'Warm Amber' : 'Cyber Cyan'}</button>
       </div>`
    : '';

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">NOMAD PLANETARY SHUTTLE · MILESTONE 2.3</div><div class="m-title">3D Artifact Display Shelf &amp; Cabin Customization</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="sec-title">PHYSICAL 3D SHUTTLE CABIN UPGRADES (SAVED IN SaveDataV1)</div>
      ${lightBtnHtml}
      ${upgRows}
      <div class="sec-title" style="margin-top:12px;">3D ARTIFACT DISPLAY SHELF (${state.collectedArtifacts.size}/${ARTIFACTS.length} COLLECTED · ${state.equippedArtifacts.size}/3 EQUIPPED)</div>
      ${artRows}
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  const lightBtn = modalCard.querySelector<HTMLButtonElement>('#btn-toggle-cabin-light');
  if (lightBtn) {
    lightBtn.onclick = () => {
      state.shuttleLightMode = state.shuttleLightMode === 'warm' ? 'cyan' : 'warm';
      toast(`💡 Cabin lighting set to ${state.shuttleLightMode === 'cyan' ? 'Cyberpunk Cyan' : 'Cozy Warm Amber'}!`);
      autoSave(); openShuttleArtifactsModal();
    };
  }
  modalCard.querySelectorAll<HTMLButtonElement>('[data-buy-upg]').forEach(b => {
    b.onclick = () => {
      const u = SHUTTLE_UPGRADES.find(x => x.id === b.dataset.buyUpg)!;
      if (state.credits < u.cost || state.shuttleUpgrades.has(u.id)) return;
      state.credits -= u.cost;
      state.shuttleUpgrades.add(u.id);
      toast(`★ Installed ${u.name} inside your Nomad Shuttle!`);
      autoSave(); updateHUD(); openShuttleArtifactsModal();
    };
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-toggle-art]').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.toggleArt!;
      if (state.equippedArtifacts.has(id)) {
        state.equippedArtifacts.delete(id);
      } else {
        if (state.equippedArtifacts.size >= 3) {
          toast('Max 3 artifacts equipped — unequip one first.');
          return;
        }
        state.equippedArtifacts.add(id);
      }
      autoSave(); updateHUD(); openShuttleArtifactsModal();
    };
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-sell-art]').forEach(b => {
    b.onclick = () => {
      const a = ARTIFACTS.find(x => x.id === b.dataset.sellArt)!;
      state.collectedArtifacts.delete(a.id);
      state.equippedArtifacts.delete(a.id);
      state.credits += a.sellValue;
      toast(`Sold ${a.name} for +${a.sellValue} CR.`);
      autoSave(); updateHUD(); openShuttleArtifactsModal();
    };
  });
  modalBackdrop.classList.add('open');
}

function hasCraftOres(recipe: Partial<Record<string, number>>): boolean {
  for (const [oreId, need] of Object.entries(recipe)) {
    if (!need) continue;
    const total = (state.ores[oreId] ?? 0) + (state.refinedOres[oreId] ?? 0);
    if (total < need) return false;
  }
  return true;
}

function consumeCraftOres(recipe: Partial<Record<string, number>>): void {
  for (const [oreId, need] of Object.entries(recipe)) {
    if (!need) continue;
    let rem = need;
    const rawHave = state.ores[oreId] ?? 0;
    const takeRaw = Math.min(rawHave, rem);
    state.ores[oreId] = rawHave - takeRaw;
    rem -= takeRaw;
    if (rem > 0) {
      const refHave = state.refinedOres[oreId] ?? 0;
      state.refinedOres[oreId] = Math.max(0, refHave - rem);
    }
  }
}

function formatOreRecipe(recipe: Partial<Record<string, number>>): string {
  const parts = Object.entries(recipe)
    .filter(([, n]) => !!n)
    .map(([id, n]) => {
      const ore = ORES.find(o => o.id === id);
      const have = (state.ores[id] ?? 0) + (state.refinedOres[id] ?? 0);
      return `${ore?.name.split(' ')[0] ?? id} ${have}/${n}`;
    });
  return parts.length ? parts.join(' · ') : 'No ores needed';
}

function openWorkshopModal(): void {
  modalCard.className = 'modal-card modal-slums';
  const oreStock = ORES.map(o => `${o.name.split(' ')[0]}: <strong>${(state.ores[o.id] ?? 0) + (state.refinedOres[o.id] ?? 0)}</strong>`).join(' &nbsp;|&nbsp; ');

  const renderCategory = (cat: WeaponCategory, title: string, accent: string) => {
    const items = WEAPONS.filter(w => w.category === cat);
    const rows = items.map(w => {
      const owned = state.ownedWeapons.has(w.id);
      const eq = state.activeWeaponId === w.id;
      const needsBp = !!w.blueprintId && !state.blueprints.has(w.blueprintId);
      const bpDef = w.blueprintId ? BLUEPRINTS.find(b => b.id === w.blueprintId) : null;
      const canCraft = !owned && !needsBp && state.credits >= w.craftCr && hasCraftOres(w.craftOres);
      const recipeText = owned
        ? `Owned · ${w.damage * w.hits} dmg · ${w.focusCost}F · ${w.specialLabel}`
        : needsBp
          ? `🔒 Requires ${bpDef?.name ?? w.blueprintId} (${bpDef?.desc ?? 'Explore or visit Bookstores'})`
          : `Craft: ${w.craftCr} CR + ${formatOreRecipe(w.craftOres)} · ${w.damage * w.hits} dmg · ${w.specialLabel}`;
      return `<div class="row">
        <div>
          <strong style="color:${w.color}">${w.name}</strong> ${eq ? '<span class="pill-tag">ACTIVE</span>' : owned ? '<span class="pill-tag">IN ARSENAL</span>' : needsBp ? '<span class="pill-warn">BLUEPRINT LOCKED</span>' : '<span class="pill-violet">READY TO FORGE</span>'}
          <div class="sub">${w.desc}<br/>${recipeText}</div>
        </div>
        <button class="btn ${eq ? 'dim' : owned ? 'cyan' : canCraft ? 'amber' : 'dim'}" data-craft-weap="${w.id}" ${eq || (!owned && !canCraft) ? 'disabled' : ''}>
          ${eq ? 'Equipped' : owned ? 'Equip' : needsBp ? 'Locked' : `Forge (${w.craftCr} CR)`}
        </button>
      </div>`;
    }).join('');
    return `<div class="sec-title" style="margin-top:12px;color:${accent};">${title}</div>${rows}`;
  };

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">TIDEWATER FORGE &amp; WEAPON WORKSHOP · STELLA BEACH</div><div class="m-title">Develop Weapons from Mined Minerals &amp; Blueprints</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="npc-rumor">⛏ <strong>Mineral Stockpile:</strong> ${oreStock}<br/>📜 <strong>Blueprints Unlocked:</strong> ${state.blueprints.size}/${BLUEPRINTS.length} · <strong>Credits:</strong> ${state.credits.toLocaleString()} CR<br/>Crafted weapons appear immediately inside your Turn-Based Battle dropdown categories!</div>
      <div class="row">
        <div><strong>Vehicle Chassis Repair (${Math.round(state.vehHull)}/100) &amp; Med-Stims (${state.stims})</strong><div class="sub">Patch hull plating or restock stimpacks before heading out on the Viaduct.</div></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn ${state.vehHull < 100 && state.credits >= 45 ? 'amber' : 'dim'}" id="ws-repair" ${state.vehHull >= 100 || state.credits < 45 ? 'disabled' : ''}>Repair (45 CR)</button>
          <button class="btn ${state.credits >= 35 ? 'cyan' : 'dim'}" id="ws-stim" ${state.credits < 35 ? 'disabled' : ''}>+Stim (35 CR)</button>
        </div>
      </div>
      ${renderCategory('projectile', 'PROJECTILE WEAPONS (BALLISTIC / GAUSS / RAIL)', '#ffbb66')}
      ${renderCategory('energy', 'ENERGY WEAPONS (ION / ARC / LASER / PLASMA)', '#5ceef7')}
      ${renderCategory('particle', 'PARTICLE WEAPONS (ION SCATTER / CRYO / GRAVITON / AETHER)', '#d699ff')}
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelector('#ws-repair')?.addEventListener('click', () => {
    if (state.vehHull >= 100 || state.credits < 45) return;
    state.credits -= 45;
    state.vehHull = 100;
    toast('🔧 Vehicle hull fully restored to 100%!');
    autoSave(); updateHUD(); openWorkshopModal();
  });
  modalCard.querySelector('#ws-stim')?.addEventListener('click', () => {
    if (state.credits < 35) return;
    state.credits -= 35;
    state.stims += 1;
    toast(`✚ Bought Med-Stim (${state.stims} carried).`);
    autoSave(); updateHUD(); openWorkshopModal();
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-craft-weap]').forEach(b => {
    b.onclick = () => {
      const wid = b.dataset.craftWeap as WeaponId;
      const w = WEAPONS.find(x => x.id === wid)!;
      if (state.ownedWeapons.has(wid)) {
        state.activeWeaponId = wid;
        toast(`🔫 Equipped ${w.name} (${w.category.toUpperCase()})!`);
        autoSave(); updateHUD(); openWorkshopModal();
        return;
      }
      if (w.blueprintId && !state.blueprints.has(w.blueprintId)) return;
      if (state.credits < w.craftCr || !hasCraftOres(w.craftOres)) return;
      state.credits -= w.craftCr;
      consumeCraftOres(w.craftOres);
      state.ownedWeapons.add(wid);
      state.activeWeaponId = wid;
      soundFX.playForgeCraft();
      toast(`🔥 Forged & equipped ${w.name}! Now available in your ${w.category.toUpperCase()} battle dropdown!`);
      autoSave(); updateHUD(); openWorkshopModal();
    };
  });
  modalBackdrop.classList.add('open');
}

function openDojoModal(): void {
  modalCard.className = 'modal-card modal-slums';
  const dojoMoves = COMBAT_MOVES.filter(m => m.source === 'dojo');
  const maMoves = dojoMoves.filter(m => m.category === 'martial_arts');
  const swMoves = dojoMoves.filter(m => m.category === 'sword_style');

  const renderMoveRows = (list: typeof COMBAT_MOVES) => list.map(m => {
    const learned = state.learnedMoves.has(m.id);
    const cost = m.dojoCost ?? 150;
    const afford = state.credits >= cost;
    return `<div class="row">
      <div>
        <strong style="color:${m.color}">${m.name}</strong> <span class="pill-tag">${m.styleName}</span> ${learned ? '<span class="pill-tag">MASTERED</span>' : ''}
        <div class="sub">${m.desc}<br/>${m.damage * m.hits} dmg (${m.hits} hit${m.hits > 1 ? 's' : ''}) · ${m.focusCost} Focus · ${m.specialLabel}</div>
      </div>
      <button class="btn ${learned ? 'dim' : afford ? 'amber' : 'dim'}" data-learn-move="${m.id}" ${learned || !afford ? 'disabled' : ''}>
        ${learned ? 'Learned' : `Train (${cost} CR)`}
      </button>
    </div>`;
  }).join('');

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">IRON TIDE MARTIAL &amp; SWORD DOJO · SENSEI KENJI</div><div class="m-title">Master New Fighting Styles &amp; Live Sparring</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="npc-quote">“Steel bends, batteries drain, but disciplined form stays sharp forever. Train your body here—and seek rare scrolls at the bookstores in Stella Beach and Vespera Beach.” — Sensei Kenji</div>
      <div class="row">
        <div><strong>⚔ Safe Turn-Based Sparring Match</strong><div class="sub">Test every Martial Art, Sword Style, and crafted Weapon right here on the Dojo mat! Full HP/Shield restored afterward (+25 CR on win).</div></div>
        <button class="btn cyan" id="dojo-start-spar">Start Sparring</button>
      </div>
      <div class="sec-title" style="margin-top:12px;color:#ffbb66;">MARTIAL ARTS TRAINING</div>
      ${renderMoveRows(maMoves)}
      <div class="sec-title" style="margin-top:12px;color:#5ceef7;">SWORD FIGHTING STYLES TRAINING</div>
      ${renderMoveRows(swMoves)}
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelector('#dojo-start-spar')!.addEventListener('click', () => {
    closeModal();
    triggerDuelNearest();
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-learn-move]').forEach(b => {
    b.onclick = () => {
      const mid = b.dataset.learnMove!;
      const m = COMBAT_MOVES.find(x => x.id === mid)!;
      const cost = m.dojoCost ?? 150;
      if (state.learnedMoves.has(mid) || state.credits < cost) return;
      state.credits -= cost;
      state.learnedMoves.add(mid);
      soundFX.playDojoLearn();
      toast(`🥋 Mastered "${m.name}" [${m.styleName}]! Available immediately in your battle dropdown!`);
      autoSave(); updateHUD(); openDojoModal();
    };
  });
  modalBackdrop.classList.add('open');
}

function readBookAndUnlock(bookId: string): void {
  const book = BOOKS.find(b => b.id === bookId);
  if (!book) return;
  state.readBooks.add(book.id);
  soundFX.playBookRead();
  if (book.teachesMoveId) {
    const mv = COMBAT_MOVES.find(m => m.id === book.teachesMoveId);
    state.learnedMoves.add(book.teachesMoveId);
    toast(`📖 Read "${book.title}" — Learned Move: ${mv?.name ?? book.teachesMoveId} [${mv?.styleName ?? ''}]!`);
  } else if (book.teachesBlueprintId) {
    const bp = BLUEPRINTS.find(x => x.id === book.teachesBlueprintId);
    state.blueprints.add(book.teachesBlueprintId);
    toast(`📖 Studied "${book.title}" — Unlocked ${bp?.name ?? book.teachesBlueprintId} for the Weapon Workshop!`);
  }
  autoSave();
  updateHUD();
}

function openBookstoreModal(storeId: 'stella_bookstore' | 'vespera_bookstore'): void {
  const isVespera = storeId === 'vespera_bookstore';
  modalCard.className = isVespera ? 'modal-card modal-bluffs' : 'modal-card modal-slums';
  const catalog = BOOKS.filter(b => b.store === storeId);

  const rowsHtml = catalog.map(b => {
    const owned = state.ownedBooks.has(b.id);
    const read = state.readBooks.has(b.id);
    const afford = state.credits >= b.cost;
    const rewardLabel = b.teachesMoveId
      ? (() => {
          const mv = COMBAT_MOVES.find(m => m.id === b.teachesMoveId);
          return `Teaches Move: <strong>${mv?.name}</strong> (${mv?.styleName} · ${mv ? mv.damage * mv.hits : 0} dmg)`;
        })()
      : (() => {
          const bp = BLUEPRINTS.find(x => x.id === b.teachesBlueprintId);
          return `Unlocks Schematic: <strong>${bp?.name}</strong>`;
        })();
    return `<div class="row" style="flex-direction:column;align-items:stretch;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
        <div>
          <strong>${b.title}</strong> <span class="pill-tag">${b.categoryLabel}</span> ${read ? '<span class="pill-tag">STUDIED</span>' : owned ? '<span class="pill-violet">OWNED · UNREAD</span>' : ''}
          <div class="sub">By ${b.author} · ${rewardLabel}</div>
        </div>
        ${
          !owned
            ? `<button class="btn ${afford ? 'amber' : 'dim'}" data-buy-book="${b.id}" ${afford ? '' : 'disabled'}>Buy (${b.cost} CR)</button>`
            : !read
              ? `<button class="btn cyan" data-read-book="${b.id}">📖 Read &amp; Learn</button>`
              : `<button class="btn dim" disabled>✓ Learned</button>`
        }
      </div>
      ${owned ? `<div class="book-excerpt">${b.excerpt}</div>` : ''}
    </div>`;
  }).join('');

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div>
        <div class="kicker">${isVespera ? 'VESPERA BEACH · ARCHIVAL BOOKSTORE' : 'STELLA BEACH · STREET BOOKSTORE'}</div>
        <div class="m-title">${isVespera ? 'Vespera Grand Athenaeum' : 'Tidewater Ink & Manuals'}</div>
      </div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="npc-rumor">📚 Buy combat manuals, sword treatises, and weapon blueprints—then click <strong>Read &amp; Learn</strong> (or open <strong>Manuals &amp; Gear [B]</strong> anytime) to permanently add them to your battle dropdowns &amp; Weapon Workshop!</div>
      <div class="sec-title">${isVespera ? 'RARE MARTIAL, SWORD & PARTICLE VOLUMES' : 'MARTIAL ARTS, SWORDPLAY & BALLISTIC MANUALS'} (${state.credits.toLocaleString()} CR)</div>
      ${rowsHtml}
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelectorAll<HTMLButtonElement>('[data-buy-book]').forEach(btn => {
    btn.onclick = () => {
      const b = BOOKS.find(x => x.id === btn.dataset.buyBook)!;
      if (state.ownedBooks.has(b.id) || state.credits < b.cost) return;
      state.credits -= b.cost;
      state.ownedBooks.add(b.id);
      toast(`📚 Purchased "${b.title}"! Click "Read & Learn" to master its techniques.`);
      autoSave(); updateHUD(); openBookstoreModal(storeId);
    };
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-read-book]').forEach(btn => {
    btn.onclick = () => {
      readBookAndUnlock(btn.dataset.readBook!);
      openBookstoreModal(storeId);
    };
  });
  modalBackdrop.classList.add('open');
}

function openManualsLibraryModal(): void {
  modalCard.className = 'modal-card modal-slums';
  const myBooks = BOOKS.filter(b => state.ownedBooks.has(b.id));
  const booksHtml = myBooks.length
    ? myBooks.map(b => {
        const read = state.readBooks.has(b.id);
        return `<div class="row" style="flex-direction:column;align-items:stretch;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div><strong>${b.title}</strong> <span class="pill-tag">${b.categoryLabel}</span><div class="sub">By ${b.author}</div></div>
            ${read ? '<span class="pill-tag">✓ STUDIED</span>' : `<button class="btn cyan" data-lib-read="${b.id}">📖 Read &amp; Learn</button>`}
          </div>
          <div class="book-excerpt">${b.excerpt}</div>
        </div>`;
      }).join('')
    : `<div class="sub" style="margin-bottom:10px;">No manuals owned yet. Visit <strong>Tidewater Ink &amp; Manuals</strong> (Stella Beach) or <strong>Vespera Grand Athenaeum</strong> (Vespera Beach)!</div>`;

  const movesHtml = COMBAT_MOVES.filter(m => state.learnedMoves.has(m.id)).map(m => `
    <div class="row">
      <div><strong style="color:${m.color}">${m.name}</strong> <span class="pill-tag">${m.category === 'martial_arts' ? 'MARTIAL ARTS' : 'SWORD STYLE'}</span> <span class="pill-violet">${m.styleName}</span><div class="sub">${m.damage * m.hits} dmg · ${m.focusCost}F · ${m.specialLabel}</div></div>
    </div>
  `).join('');

  const weaponsHtml = WEAPONS.filter(w => state.ownedWeapons.has(w.id)).map(w => {
    const eq = state.activeWeaponId === w.id;
    return `<div class="row">
      <div><strong style="color:${w.color}">${w.name}</strong> <span class="pill-tag">${w.category.toUpperCase()}</span><div class="sub">${w.damage * w.hits} dmg · ${w.focusCost}F · ${w.specialLabel}</div></div>
      <button class="btn ${eq ? 'dim' : 'cyan'}" data-lib-equip="${w.id}" ${eq ? 'disabled' : ''}>${eq ? 'Active' : 'Equip'}</button>
    </div>`;
  }).join('');

  modalCard.innerHTML = `
    <div class="modal-hdr">
      <div><div class="kicker">COURIER CODEX &amp; LOADOUT · [B]</div><div class="m-title">Manuals Library, Learned Moves &amp; Weapon Arsenal</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="npc-rumor">⚔ <strong>Encounter Randomizer Status:</strong> Low-frequency mode active (8% chance per 2.5s only while moving in danger zones + 45s guaranteed calm cooldown after every fight). ${encounterCooldown > 0 ? `Current calm timer: <strong>${Math.ceil(encounterCooldown)}s</strong>.` : 'Walk up to patrols & press [E] or tap DUEL anytime.'}</div>
      <div class="sec-title">OWNED BOOKS &amp; MANUALS (${myBooks.length}/${BOOKS.length})</div>
      ${booksHtml}
      <div class="sec-title" style="margin-top:12px;">LEARNED MARTIAL ARTS &amp; SWORD STYLES (${state.learnedMoves.size}/${COMBAT_MOVES.length})</div>
      ${movesHtml}
      <div class="sec-title" style="margin-top:12px;">OWNED WEAPONS BY CATEGORY (${state.ownedWeapons.size}/${WEAPONS.length}) · BLUEPRINTS (${state.blueprints.size}/${BLUEPRINTS.length})</div>
      ${weaponsHtml}
    </div>
  `;

  modalCard.querySelector('#m-close')!.addEventListener('click', closeModal);
  modalCard.querySelectorAll<HTMLButtonElement>('[data-lib-read]').forEach(btn => {
    btn.onclick = () => { readBookAndUnlock(btn.dataset.libRead!); openManualsLibraryModal(); };
  });
  modalCard.querySelectorAll<HTMLButtonElement>('[data-lib-equip]').forEach(btn => {
    btn.onclick = () => {
      state.activeWeaponId = btn.dataset.libEquip as WeaponId;
      toast(`🔫 Equipped ${getActiveWeapon().name}.`);
      autoSave(); updateHUD(); openManualsLibraryModal();
    };
  });
  modalBackdrop.classList.add('open');
}

function teleportTo(x: number, y: number, label: string): void {
  if (activeInteriorId) {
    activeInteriorId = null;
    exteriorReturnPos = null;
    scene3d.exitInterior();
  }
  mountAnim = null;
  state.player.x = x;
  state.player.y = y;
  state.player.z = 0;
  parkVehicleBesidePlayer();
  const wp = scene3d.gridToWorld(x - 0.5, y - 0.5, 0);
  scene3d.camState.target.set(wp.x, wp.y + 0.8, wp.z);
  toast(`Fast-traveled to ${label}. Chunks streamed dynamically!`);
  nearest = findNearest();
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
      <div><div class="kicker">MILESTONE 3.5 · TURN-BASED COMBAT, WORKSHOP, DOJO &amp; BOOKSTORES</div><div class="m-title">Save / Load, Fast Travel &amp; Interiors</div></div>
      <button class="close-btn" id="m-close">✕</button>
    </div>
    <div class="modal-body">
      <div class="sec-title">WALKABLE 3D CUTAWAY INTERIORS</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button class="btn amber" id="int-workshop">Weapon Workshop</button>
        <button class="btn amber" id="int-dojo">Iron Tide Dojo</button>
        <button class="btn cyan" id="int-book-stella">Stella Bookstore</button>
        <button class="btn cyan" id="int-book-vespera">Vespera Bookstore</button>
        <button class="btn" id="int-garage">Tidewater Garage</button>
        <button class="btn" id="int-pod">Sleep Pod #04</button>
        <button class="btn" id="int-diner">Noodle Diner</button>
        <button class="btn" id="int-bluffs">Bluffs Exchange</button>
        <button class="btn amber" id="int-shuttle">Nomad Shuttle Cabin</button>
        <button class="btn ${state.solvedPanels.has('panel_black_market') ? 'amber' : 'dim'}" id="int-vault" ${state.solvedPanels.has('panel_black_market') ? '' : 'disabled'}>Fixer Vault ${state.solvedPanels.has('panel_black_market') ? '' : '(Locked)'}</button>
      </div>
      <div class="sec-title">QUICK TRAVEL &amp; SANDBOX TEST CONTROLS</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
        <button class="btn cyan" id="tp-stella">Stella Beach Docks</button>
        <button class="btn cyan" id="tp-crossroads">Crossroads &amp; Checkpoint</button>
        <button class="btn combat-btn" id="tp-viaduct">Viaduct Pursuit Zone</button>
        <button class="btn cyan" id="tp-vespera">Vespera Boardwalk</button>
        <button class="btn amber" id="tp-spaceport">Vespera Spaceport</button>
        <button class="btn amber" id="btn-unlock-all">Unlock All Vehicles, Weapons, Moves, Blueprints &amp; Ores</button>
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
  modalCard.querySelector('#int-workshop')!.addEventListener('click', () => enterInteriorRoom('weapon_workshop'));
  modalCard.querySelector('#int-dojo')!.addEventListener('click', () => enterInteriorRoom('combat_dojo'));
  modalCard.querySelector('#int-book-stella')!.addEventListener('click', () => enterInteriorRoom('stella_bookstore'));
  modalCard.querySelector('#int-book-vespera')!.addEventListener('click', () => enterInteriorRoom('vespera_bookstore'));
  modalCard.querySelector('#int-garage')!.addEventListener('click', () => enterInteriorRoom('tidewater_garage'));
  modalCard.querySelector('#int-pod')!.addEventListener('click', () => enterInteriorRoom('sleep_pod'));
  modalCard.querySelector('#int-diner')!.addEventListener('click', () => enterInteriorRoom('noodle_diner'));
  modalCard.querySelector('#int-bluffs')!.addEventListener('click', () => enterInteriorRoom('bluffs_exchange'));
  modalCard.querySelector('#int-shuttle')!.addEventListener('click', () => enterInteriorRoom('nomad_shuttle'));
  modalCard.querySelector('#int-vault')?.addEventListener('click', () => {
    if (state.solvedPanels.has('panel_black_market')) enterInteriorRoom('black_market');
  });

  modalCard.querySelector('#tp-stella')!.addEventListener('click', () => teleportTo(3.4, 10.4, 'Stella Beach — Tidewater Docks'));
  modalCard.querySelector('#tp-crossroads')!.addEventListener('click', () => teleportTo(10.8, 9.6, 'Stella Beach — Crossroads & Checkpoint'));
  modalCard.querySelector('#tp-viaduct')!.addEventListener('click', () => teleportTo(28.5, 11.2, 'Coastal Viaduct — Pursuit Highway'));
  modalCard.querySelector('#tp-vespera')!.addEventListener('click', () => teleportTo(58.5, 10.5, 'Vespera Beach — Boardwalk'));
  modalCard.querySelector('#tp-spaceport')!.addEventListener('click', () => teleportTo(68.5, 3.5, 'Vespera Beach — Orbital Spaceport'));
  modalCard.querySelector('#btn-unlock-all')!.addEventListener('click', () => {
    VEHICLES.forEach(v => state.ownedVehicles.add(v.id));
    (['slug_pistol', 'flechette_smg', 'gauss_rifle', 'pulse_pistol', 'arc_carbine', 'prism_laser', 'ion_scatter', 'cryo_emitter', 'graviton_rifle', 'aether_annihilator'] as WeaponId[]).forEach(id => state.ownedWeapons.add(id));
    BLUEPRINTS.forEach(bp => state.blueprints.add(bp.id));
    ['ma_street_jab', 'ma_iron_palm', 'ma_cyclone_kick', 'ma_dragon_upper', 'ma_hundred_fist', 'ma_void_counter', 'sw_vibro_slash', 'sw_iaijutsu_draw', 'sw_twin_moon', 'sw_crimson_cleave', 'sw_tempest_petals', 'sw_aether_rift'].forEach(id => state.learnedMoves.add(id));
    state.activeWeaponId = 'prism_laser';
    state.activeStreetVehicleId = 'hover_car';
    state.vehHull = 100;
    state.hp = 100;
    state.shield = 60;
    state.stims = Math.max(state.stims, 5);
    state.credits += 3500;
    ['gyro_coil', 'cipher_key', 'void_compass'].forEach(id => {
      state.collectedArtifacts.add(id);
      if (state.equippedArtifacts.size < 3) state.equippedArtifacts.add(id);
    });
    state.ores.ferrite = (state.ores.ferrite ?? 0) + 8;
    state.ores.cobalt = (state.ores.cobalt ?? 0) + 6;
    state.ores.cryo = (state.ores.cryo ?? 0) + 5;
    state.ores.aether = (state.ores.aether ?? 0) + 4;
    state.player.mounted = false;
    mountAnim = null;
    parkVehicleBesidePlayer();
    toast('★ Unlocked Vehicles, Projectile/Energy/Particle Arms, Martial & Sword Styles, Blueprints, Ores & 3,500 CR!');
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
    if (activeInteriorId) { activeInteriorId = null; exteriorReturnPos = null; scene3d.exitInterior(); }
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

  // Active job target dot & directional vector line
  const px = padX + (state.player.x / CHUNK_SIZE - world.minBx) * cellW;
  const py = padY + (state.player.y / CHUNK_SIZE - world.minBy) * cellH;
  const wp = getActiveJobWaypoint();
  if (wp) {
    const tx = padX + ((wp.x + 0.5) / CHUNK_SIZE - world.minBx) * cellW;
    const ty = padY + ((wp.y + 0.5) / CHUNK_SIZE - world.minBy) * cellH;
    mapCtx.save();
    mapCtx.strokeStyle = 'rgba(247, 207, 99, 0.65)';
    mapCtx.lineWidth = 1.2;
    mapCtx.setLineDash([3, 2]);
    mapCtx.beginPath();
    mapCtx.moveTo(px, py);
    mapCtx.lineTo(tx, ty);
    mapCtx.stroke();
    mapCtx.restore();
    mapCtx.fillStyle = '#f7cf63';
    mapCtx.beginPath(); mapCtx.arc(tx, ty, 3.2, 0, Math.PI * 2); mapCtx.fill();
  }

  // Player dot
  mapCtx.fillStyle = '#ffffff';
  mapCtx.beginPath(); mapCtx.arc(px, py, 3.3, 0, Math.PI * 2); mapCtx.fill();
  mapCtx.strokeStyle = '#5ceef7'; mapCtx.lineWidth = 1.5; mapCtx.stroke();
}

const waypointNavEl = document.getElementById('waypoint-nav')!;
waypointNavEl.innerHTML = `
  <div class="wn-arrow-wrap">
    <svg class="wn-arrow" id="wn-arrow-svg" viewBox="0 0 24 24" width="16" height="16">
      <path d="M4 5l16 7-16 7 4.2-7z" fill="currentColor" />
    </svg>
  </div>
  <div class="wn-text">
    <span class="wn-label" id="wn-label"></span>
    <span class="wn-dist" id="wn-dist"></span>
  </div>
`;
const wnArrowSvg = document.getElementById('wn-arrow-svg')!;
const wnLabelEl = document.getElementById('wn-label')!;
const wnDistEl = document.getElementById('wn-dist')!;
let lastNavDistText = '--m';

function updateHUD(): void {
  const bp = activeInteriorId ? scene3d.interiors.activeBlueprint : null;
  const cc = getChunkAt(world, exteriorReturnPos ? exteriorReturnPos.x : state.player.x, exteriorReturnPos ? exteriorReturnPos.y : state.player.y);
  const sv = getBestStreetVehicle();

  document.getElementById('hud-city')!.textContent = bp
    ? (bp.theme === 'shuttle' ? 'NOMAD SHUTTLE' : 'INTERIOR')
    : (cc ? cc.chunk.city : 'STELLA BEACH').toUpperCase();
  document.getElementById('hud-district')!.textContent = bp
    ? bp.title
    : (cc ? `${cc.chunk.name} (${cc.chunk.bx},${cc.chunk.by})` : '—');
  document.getElementById('hud-tier')!.textContent = bp ? 'INDOOR' : `Z=${Math.round(state.player.z)}`;
  document.getElementById('hud-credits')!.textContent = `${state.credits.toLocaleString()} CR`;
  document.getElementById('hud-cargo')!.textContent = `${getCargoUsed()}/${getCargoCapacity()}`;
  document.getElementById('hud-stream')!.textContent = bp
    ? `DAY ${state.day} · ${lastStreamStats.calls} CALLS`
    : `${lastStreamStats.mounted}/${lastStreamStats.total} CHUNKS · ${lastStreamStats.calls} CALLS`;
  document.getElementById('hud-vehicle')!.textContent = bp
    ? bp.subtitle
    : state.player.mounted && sv
      ? `${sv.id === 'hover_car' ? 'DRIVING' : 'RIDING'}: ${sv.name}`
      : `ACTIVE RIDE: ${sv?.name ?? getHighestVehicle().name}`;

  const boardBtn = document.getElementById('btn-board-shuttle');
  if (boardBtn) {
    boardBtn.style.display = getBestPadShip() && activeInteriorId !== 'nomad_shuttle' ? 'inline-block' : 'none';
  }

  const mountBtn = document.getElementById('btn-mount')!;
  if (activeInteriorId) {
    mountBtn.textContent = 'Exit Interior [F]';
    mountBtn.classList.add('active');
  } else if (mountAnim) {
    mountBtn.textContent = mountAnim.kind === 'mount' ? 'Boarding…' : 'Exiting…';
    mountBtn.classList.remove('active');
  } else if (state.player.mounted) {
    mountBtn.textContent = sv?.id === 'hover_car' ? 'Exit Car [F]' : 'Dismount [F]';
    mountBtn.classList.add('active');
  } else {
    mountBtn.textContent = sv?.id === 'hover_car' ? 'Enter Car [F]' : 'Mount Bike [F]';
    mountBtn.classList.remove('active');
  }

  const cycleBtn = document.getElementById('btn-cycle-veh')!;
  const ownedStreet = STREET_VEH_IDS.filter(id => state.ownedVehicles.has(id));
  cycleBtn.style.display = !activeInteriorId && ownedStreet.length > 1 ? 'inline-block' : 'none';
  if (sv) cycleBtn.textContent = `Swap Ride [V]: ${sv.id === 'hover_car' ? 'Car' : sv.id === 'hover_bike' ? 'HoverBike' : 'Bike'}`;

  const job = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
  const boostTag = noodleBoostTimer > 0 ? ` <span class="pill-tag">⚡ SPEED ${Math.ceil(noodleBoostTimer)}s</span>` : '';
  let jobExtra = '';
  let targetLabel = job?.toName ?? '';
  if (job) {
    if (job.kind === 'timed') {
      jobExtra = jobTimer > 0 ? ` <span class="pill-tag">⏱ ${Math.ceil(jobTimer)}s (+${job.speedBonus ?? 65} CR)</span>` : ' <span class="pill-warn">COLD</span>';
    } else if (job.kind === 'fragile') {
      jobExtra = ` <span class="${jobIntegrity >= 90 ? 'pill-tag' : 'pill-warn'}">💎 ${jobIntegrity}%</span>`;
    } else if (job.kind === 'chain' && job.stops) {
      jobExtra = ` <span class="pill-tag">🔗 STOP ${jobStopIndex + 1}/${job.stops.length}</span>`;
      targetLabel = job.stops[jobStopIndex]?.name ?? job.toName;
    } else if (job.kind === 'salvage') {
      jobExtra = salvageCollected ? ' <span class="pill-tag">📦 RECOVERED</span>' : ' <span class="pill-violet">📦 RETRIEVE POD</span>';
      if (!salvageCollected && job.salvagePos) targetLabel = job.salvagePos.label;
    } else if (job.kind === 'bounty') {
      const req = job.bountyTargetCount ?? 2;
      jobExtra = jobKills >= req ? ` <span class="pill-tag">🎯 ${jobKills}/${req} CLEARED</span>` : ` <span class="pill-warn">🎯 ${jobKills}/${req} HOSTILES</span>`;
    } else if (job.kind === 'smuggle') {
      jobExtra = isSmuggleProtected() ? ' <span class="pill-tag">🕶 CLOAKED</span>' : ' <span class="pill-warn">⚠ CONTRABAND</span>';
    }
  }

  const navChip = job
    ? `<span class="nav-inline-chip"><span id="hud-job-arrow" class="nav-inline-arrow">➤</span><span id="hud-job-dist">${lastNavDistText}</span></span> `
    : '';

  document.getElementById('hud-job')!.innerHTML = bp
    ? `<span class="badge">${bp.theme === 'shuttle' ? 'SHUTTLE HOME' : 'INTERIOR'}</span> ${navChip}<strong>${bp.title}</strong> — Walk to glowing pads &amp; press [E] (or [F] to exit)${boostTag}`
    : job
      ? `<span class="badge">${job.kind === 'smuggle' ? 'SMUGGLE' : job.kind === 'bounty' ? 'BOUNTY' : 'CONTRACT'}</span> ${navChip}<strong>${job.title}</strong> → ${targetLabel} <span class="cr">(${Math.round(job.reward * getPayMult(job))} CR)</span>${jobExtra}${boostTag}`
      : `<span class="badge">SANDBOX</span> Visit Workshop, Dojo &amp; Bookstores · [B] Manuals &amp; Gear · [J] Duel Nearby${boostTag}`;

  // Sync Combat Vitals HUD (Milestone 3.5)
  const vitalsEl = document.getElementById('hud-vitals');
  if (vitalsEl) vitalsEl.style.display = bp ? 'none' : 'flex';
  const hpPct = Math.max(0, Math.min(100, state.hp));
  const shdPct = Math.max(0, Math.min(100, (state.shield / 60) * 100));
  const hullPct = Math.max(0, Math.min(100, state.vehHull));
  const barHp = document.getElementById('bar-hp'); if (barHp) barHp.style.width = `${hpPct}%`;
  const valHp = document.getElementById('val-hp'); if (valHp) valHp.textContent = `${Math.round(state.hp)}`;
  const barShd = document.getElementById('bar-shd'); if (barShd) barShd.style.width = `${shdPct}%`;
  const valShd = document.getElementById('val-shd'); if (valShd) valShd.textContent = `${Math.round(state.shield)}`;
  const hullChip = document.getElementById('vital-hull');
  if (hullChip) hullChip.style.display = (state.player.mounted || state.vehHull < 100) ? 'flex' : 'none';
  const barHull = document.getElementById('bar-hull'); if (barHull) barHull.style.width = `${hullPct}%`;
  const valHull = document.getElementById('val-hull'); if (valHull) valHull.textContent = `${Math.round(state.vehHull)}`;
  const valStims = document.getElementById('val-stims'); if (valStims) valStims.textContent = `${state.stims}`;
  const valWeap = document.getElementById('val-weapon');
  if (valWeap) {
    valWeap.textContent = `${getActiveWeapon().name.replace('Tidewater ', '').replace('Founders ', '')} · ${state.learnedMoves.size} Moves`;
  }
  const tDuel = document.getElementById('tbtn-duel');
  if (tDuel) {
    tDuel.style.display = activeInteriorId && activeInteriorId !== 'combat_dojo' ? 'none' : 'flex';
    tDuel.textContent = activeInteriorId === 'combat_dojo' ? 'SPAR' : 'DUEL';
  }

  const promptEl = document.getElementById('interact-prompt')!;
  if (nearest && !battleArena.isOpen) { promptEl.textContent = nearest.label; promptEl.style.display = 'block'; }
  else promptEl.style.display = 'none';

  // Sync mobile/touch action buttons
  const tUse = document.getElementById('tbtn-use');
  if (tUse) {
    tUse.classList.toggle('ready', !!nearest);
    tUse.textContent = nearest
      ? (nearest.kind === 'door'
        ? (nearest.obj.theme === 'shuttle' ? 'BOARD' : 'ENTER')
        : nearest.kind === 'interior_hotspot'
          ? (nearest.obj.action === 'exit' ? 'EXIT' : 'USE')
          : nearest.kind === 'enemy' ? 'DUEL'
          : nearest.kind === 'blueprint' ? 'PLAN'
          : nearest.kind === 'npc' ? 'TALK'
          : nearest.kind === 'wiring_panel' ? 'HACK'
          : nearest.kind === 'rooftop_lift' ? 'LIFT'
          : nearest.kind === 'salvage' ? 'GRAB'
          : nearest.kind === 'ore' ? 'MINE' : nearest.kind === 'switch' ? 'FLIP' : nearest.kind === 'artifact' ? 'GET' : 'USE')
      : 'USE';
  }
  const tMount = document.getElementById('tbtn-mount');
  if (tMount) {
    tMount.classList.toggle('active', state.player.mounted || !!activeInteriorId);
    tMount.textContent = activeInteriorId
      ? 'EXIT'
      : mountAnim
        ? '…'
        : state.player.mounted
          ? 'EXIT'
          : sv?.id === 'hover_car' ? 'CAR' : 'RIDE';
  }
  const tSwap = document.getElementById('tbtn-swap');
  if (tSwap) {
    tSwap.style.display = !activeInteriorId && ownedStreet.length > 1 ? 'flex' : 'none';
  }
}

function toggleMount(): void {
  if (battleArena.isOpen) return;
  if (activeInteriorId) {
    exitInteriorRoom();
    return;
  }
  if (mountAnim) return;
  const sv = getBestStreetVehicle();
  if (!sv) return;

  if (!state.player.mounted) {
    if (state.vehHull <= 0) {
      toast('🔧 Vehicle hull is disabled (0/100)! Repair at Tidewater Garage, Weapon Workshop, or any Terminal for 45 CR.');
      return;
    }
    if (state.player.z > 0.35) {
      toast('Descend to street level to mount your vehicle.');
      return;
    }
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
    soundFX.playVehicleMount(sv.id, true);
    toast(sv.id === 'hover_car' ? `Opening canopy — entering ${sv.name}…` : `Mounting ${sv.name}…`);
    updateHUD();
  } else {
    mountAnim = {
      kind: 'dismount',
      vehicleId: sv.id,
      t: 0,
      duration: sv.id === 'hover_car' ? 0.82 : 0.48
    };
    soundFX.playVehicleMount(sv.id, false);
    toast(sv.id === 'hover_car' ? `Landing & opening canopy — exiting ${sv.name}…` : `Dismounting ${sv.name}…`);
    updateHUD();
  }
}

function cycleStreetVehicle(): void {
  if (mountAnim || battleArena.isOpen) return;
  const ownedStreet = STREET_VEH_IDS.filter(id => state.ownedVehicles.has(id));
  if (ownedStreet.length <= 1) {
    toast('Purchase Hover Bike or Hover Car (or use Save/Load → Unlock All) to swap rides!');
    return;
  }
  const idx = ownedStreet.indexOf(state.activeStreetVehicleId as (typeof STREET_VEH_IDS)[number]);
  const nextId = ownedStreet[(idx + 1) % ownedStreet.length];
  state.activeStreetVehicleId = nextId;
  const v = VEHICLES.find(x => x.id === nextId)!;
  soundFX.playUiClick();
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
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleSoundWithUI(); return; }
  if (battleArena.isOpen) return;
  if (modalBackdrop.classList.contains('open')) { if (e.key === 'Escape') closeModal(); return; }
  keys.add(k);
  if (k === 'e' || k === ' ') { e.preventDefault(); triggerInteract(); }
  else if (k === 'f') toggleMount();
  else if (k === 'v') cycleStreetVehicle();
  else if (k === 'b') openManualsLibraryModal();
  else if (k === 'j') triggerDuelNearest();
  else if (k === 'h') useMedStim();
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
const camPointers = new Map<number, { x: number; y: number; startX: number; startY: number; moved: number; btn: number }>();
let lastPinchDist = 0;
const canvasEl = scene3d.renderer.domElement;

canvasEl.addEventListener('contextmenu', e => e.preventDefault());

canvasEl.addEventListener('pointerdown', e => {
  if (modalBackdrop.classList.contains('open') || battleArena.isOpen) return;
  canvasEl.setPointerCapture(e.pointerId);
  camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: 0, btn: e.button });
  if (camPointers.size === 2) {
    const pts = Array.from(camPointers.values());
    lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
});

canvasEl.addEventListener('pointermove', e => {
  const prev = camPointers.get(e.pointerId);
  if (!prev) return;
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  prev.moved += Math.hypot(dx, dy);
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
  if (battleArena.isOpen) return;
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
  if (joyPointerId !== null || battleArena.isOpen) return;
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

// Right-hand Touch Buttons + Tappable Interact Prompt + Combat/Manuals Triggers
document.getElementById('interact-prompt')!.onclick = () => triggerInteract();
document.getElementById('tbtn-use')!.onclick = () => triggerInteract();
document.getElementById('tbtn-duel')!.onclick = () => triggerDuelNearest();
document.getElementById('tbtn-manuals')!.onclick = () => { closeDrawer(); openManualsLibraryModal(); };
document.getElementById('tbtn-mount')!.onclick = () => toggleMount();
document.getElementById('tbtn-swap')!.onclick = () => cycleStreetVehicle();
document.getElementById('tbtn-rot-l')!.onclick = () => { scene3d.camState.targetAzimuth -= Math.PI * 0.5; };
document.getElementById('tbtn-rot-r')!.onclick = () => { scene3d.camState.targetAzimuth += Math.PI * 0.5; };
document.getElementById('tbtn-sound')!.onclick = () => toggleSoundWithUI();
document.getElementById('tbtn-save')!.onclick = () => { closeDrawer(); openSaveModal(); };

document.getElementById('btn-manuals')!.onclick = () => { closeDrawer(); openManualsLibraryModal(); };
document.getElementById('btn-duel')!.onclick = () => { closeDrawer(); triggerDuelNearest(); };
document.getElementById('btn-stim')!.onclick = () => useMedStim();
document.getElementById('btn-sound')!.onclick = () => toggleSoundWithUI();

document.querySelectorAll<HTMLButtonElement>('[data-mood]').forEach(btn => {
  btn.onclick = () => {
    state.mood = btn.dataset.mood as LightingMood;
    scene3d.setMood(state.mood);
    syncAmbientSound();
    document.querySelectorAll('[data-mood]').forEach(b => b.classList.toggle('active', b === btn));
  };
});
document.getElementById('btn-save-ui')!.onclick = () => { closeDrawer(); openSaveModal(); };
document.getElementById('btn-factions')!.onclick = () => { closeDrawer(); openFactionsModal(); };
document.getElementById('btn-vespera-jump')!.onclick = () => { closeDrawer(); teleportTo(68.5, 3.5, 'Vespera Beach — Orbital Spaceport'); };
document.getElementById('btn-board-shuttle')!.onclick = () => { closeDrawer(); enterInteriorRoom('nomad_shuttle'); };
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
    ? 'Welcome to Stella Beach! Visit the Weapon Workshop, Dojo & Bookstores in both cities — tap DUEL near patrols for 1v1 turn-based combat!'
    : 'Welcome to Stella Beach! Visit the Weapon Workshop, Iron Tide Dojo & Bookstores in both cities — press [B] for Manuals or [J] to duel nearby!');
}
syncSoundToggleButtons();
updateHUD();

// --- Main 60fps Loop ---
let lastTs = performance.now();
let warnCooldown = 0;

function tick(now: number): void {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  const t = now / 1000;

  // Pause overworld simulation cleanly while 1-on-1 Turn-Based Battle Arena is open!
  if (battleArena.isOpen) return;

  if (warnCooldown > 0) warnCooldown -= dt;
  if (interactPulse > 0) interactPulse = Math.max(0, interactPulse - dt * 2.5);
  if (noodleBoostTimer > 0) noodleBoostTimer = Math.max(0, noodleBoostTimer - dt);
  if (smuggleScanCooldown > 0) smuggleScanCooldown -= dt;
  if (fragileBumpCooldown > 0) fragileBumpCooldown -= dt;
  if (encounterCooldown > 0) encounterCooldown = Math.max(0, encounterCooldown - dt);
  if (shieldRegenDelay > 0) shieldRegenDelay = Math.max(0, shieldRegenDelay - dt);
  else if (state.shield < 60 && !activeInteriorId) {
    state.shield = Math.min(60, state.shield + 9 * dt);
  }
  if (damageFlashTimer > 0) {
    damageFlashTimer = Math.max(0, damageFlashTimer - dt);
    damageFlashEl.style.opacity = `${Math.min(1, damageFlashTimer * 2.8)}`;
  } else if (damageFlashEl.style.opacity !== '0') {
    damageFlashEl.style.opacity = '0';
  }

  // Timed Hot-Food Run live countdown
  const activeJobNow = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
  if (activeJobNow?.kind === 'timed' && jobTimer > 0 && !modalBackdrop.classList.contains('open')) {
    jobTimer = Math.max(0, jobTimer - dt);
    if (jobTimer === 0) toast('⚠ Broth went lukewarm! You can still finish for base pay, minus the heat tip.');
  }

  // Hydraulic Rooftop Lift smooth Z=0 <-> Z=2 elevation animation
  if (liftAnim) {
    liftAnim.t += dt;
    const p = Math.min(1, liftAnim.t / liftAnim.duration);
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const curZ = liftAnim.fromZ + (liftAnim.toZ - liftAnim.fromZ) * eased;
    state.player.z = curZ;
    liftLevel = curZ;
    if (p >= 1) {
      state.player.z = liftAnim.toZ;
      liftLevel = liftAnim.toZ;
      if (liftAnim.toZ >= 2) {
        state.player.x = 5.5;
        state.player.y = 4.6;
      }
      liftAnim = null;
      updateHUD();
    }
  }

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
  if (!modalBackdrop.classList.contains('open') && !mountAnim && !liftAnim) {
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

  const isMoving = ix !== 0 || iy !== 0;
  if (stepSoundTimer > 0) stepSoundTimer -= dt;
  if (isMoving) {
    if (!state.player.mounted && stepSoundTimer <= 0) {
      const stairFoot = !activeInteriorId && isOnStairTile(world, state.player.x, state.player.y, state.player.z);
      soundFX.playFootstep(stairFoot, !!activeInteriorId);
      stepSoundTimer = 0.34;
    }
    const l = Math.hypot(ix, iy); ix /= l; iy /= l;
    const snappedIsoAngle =
      Math.round((scene3d.camState.azimuth - Math.PI * 0.25) / (Math.PI * 0.5)) * (Math.PI * 0.5);
    const ca = Math.cos(snappedIsoAngle), sa = Math.sin(snappedIsoAngle);
    const wx = ix * ca + iy * sa;
    const wy = -ix * sa + iy * ca;

    if (activeInteriorId) {
      const spd = 2.8 * speedScale * getSpeedMult();
      const nx = state.player.x + wx * spd * dt;
      const ny = state.player.y + wy * spd * dt;
      if (scene3d.interiors.isWalkable(nx, ny)) {
        state.player.x = nx; state.player.y = ny;
      } else if (scene3d.interiors.isWalkable(nx, state.player.y)) {
        state.player.x = nx;
      } else if (scene3d.interiors.isWalkable(state.player.x, ny)) {
        state.player.y = ny;
      }
      state.player.yaw = Math.atan2(wx, wy);
    } else {
      const sv = state.player.mounted ? getBestStreetVehicle() : null;
      const spd = (sv ? sv.speed : 3.4) * speedScale * getSpeedMult();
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
          toast('⛔ Bluffs Checkpoint Locked! Hack the Relay Box, bribe Officer Hale, hit Directorate Trusted (50+), or buy a Hover Car.');
        }
        if (activeJobNow?.kind === 'fragile' && fragileBumpCooldown <= 0 && jobIntegrity > 20) {
          fragileBumpCooldown = 1.4;
          jobIntegrity = Math.max(20, jobIntegrity - 12);
          toast(`💥 Fragile cargo bumped! Integrity dropped to ${jobIntegrity}%.`);
        }
        const rx = resolveWalkableZ(world, nx, state.player.y, state.player.z, state.player.x, state.player.y, state.player.mounted, canCanal, cpOpen);
        const ry = resolveWalkableZ(world, state.player.x, ny, state.player.z, state.player.x, state.player.y, state.player.mounted, canCanal, cpOpen);
        if (typeof rx === 'number') { state.player.x = nx; state.player.z = rx; }
        else if (typeof ry === 'number') { state.player.y = ny; state.player.z = ry; }
      }
      state.player.yaw = Math.atan2(wx, wy);

      // Contraband Checkpoint Scanner Enforcement -> 1-on-1 Directorate Patrol Drone Turn Battle
      if (
        activeJobNow?.kind === 'smuggle' &&
        !isSmuggleProtected() &&
        smuggleScanCooldown <= 0 &&
        state.player.x > 11.2 && state.player.x < 14.5 &&
        state.player.y > 2.2 && state.player.y < 6.0 &&
        state.player.z < 0.5
      ) {
        smuggleScanCooldown = 20.0;
        adjustFactionRep('bluffs_guild', -8);
        startTurnBattle({
          id: 'checkpoint_intercept_drone',
          kind: 'directorate_drone',
          name: 'Directorate Checkpoint Interceptor',
          maxHp: 88,
          maxShield: 45,
          damage: 13,
          rewardCr: 95
        }, false);
        return;
      }
    }
  }

  // Roaming Overworld Patrols + Low-Frequency Turn-Based Encounter Randomizer
  if (!activeInteriorId) {
    const playerWanted =
      (activeJobNow?.kind === 'smuggle' && !isSmuggleProtected()) ||
      (state.factions.bluffs_guild ?? 0) < 0;

    scene3d.combat.update({
      dt,
      t,
      playerX: state.player.x,
      playerY: state.player.y,
      playerZ: state.player.z,
      playerMounted: state.player.mounted,
      playerInvuln: false,
      playerWanted,
      paused: modalBackdrop.classList.contains('open'),
      onPlayerHit: (dmg) => handlePlayerHit(dmg),
      onEnemyKilled: () => {}
    });

    // Low-Frequency Encounter Randomizer:
    // Checks once every 2.5s ONLY while moving outdoors in danger zones (8% chance, 14% if wanted),
    // gated behind a strict 45s post-battle calm cooldown!
    if (isMoving && encounterCooldown <= 0 && !modalBackdrop.classList.contains('open') && state.player.z < 0.5) {
      encounterCheckTimer += dt;
      if (encounterCheckTimer >= 2.5) {
        encounterCheckTimer = 0;
        const cand = scene3d.combat.getAmbushCandidate(state.player.x, state.player.y, playerWanted);
        const chance = playerWanted ? 0.14 : 0.08;
        if (cand && Math.random() < chance) {
          startTurnBattle(cand, false);
          return;
        }
      }
    }
  }

  for (const node of world.oreNodes) {
    if (node.charges < node.maxCharges) {
      node.regenTimer -= dt;
      if (node.regenTimer <= 0) { node.charges += 1; node.regenTimer = 28; }
    }
  }

  const activeJob = JOB_TEMPLATES.find(j => j.id === state.activeJobId);
  const wpTarget = getActiveJobWaypoint();
  const interiorNav = resolveInteriorNavTarget(activeJob, wpTarget);
  const salvagePos =
    !activeInteriorId && activeJob?.kind === 'salvage' && activeJob.salvagePos && !salvageCollected
      ? { x: activeJob.salvagePos.x, y: activeJob.salvagePos.y, z: activeJob.salvagePos.z }
      : null;
  const onStairs = !activeInteriorId && !state.player.mounted && !mountAnim && !liftAnim && isOnStairTile(world, state.player.x, state.player.y, state.player.z);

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
    collectedBlueprints: state.blueprints,
    equippedArtifacts: state.equippedArtifacts,
    shuttleUpgrades: state.shuttleUpgrades,
    shuttleLightMode: state.shuttleLightMode,
    activeInteriorId,
    activeTargetPos: wpTarget ? { x: wpTarget.x, y: wpTarget.y, z: wpTarget.z, accent: wpTarget.accent } : null,
    interiorNavWorldPos: interiorNav ? { x: interiorNav.wx, z: interiorNav.wz, accent: interiorNav.accent } : null,
    solvedPanels: state.solvedPanels,
    liftLevel,
    salvagePos,
    dt,
    t
  });

  const prevNear = nearest?.id;
  nearest = findNearest();
  if (prevNear !== nearest?.id || Math.floor(t * 2) !== Math.floor((t - dt) * 2)) {
    updateHUD();
  }
  updateWaypointNavigator(wpTarget, interiorNav);
  if (!activeInteriorId) drawStreamMinimap();
}

function resolveInteriorNavTarget(
  job: (typeof JOB_TEMPLATES)[number] | undefined,
  wpTarget: WaypointTarget | null
): { wx: number; wz: number; label: string; accent: 'gold' | 'cyan' | 'crimson' } | null {
  if (!activeInteriorId || !scene3d.interiors.activeBlueprint || !job || !wpTarget) return null;
  const bp = scene3d.interiors.activeBlueprint;
  // Check if the current active target terminal is served right inside this room!
  const targetTermId =
    job.kind === 'chain' && job.stops && job.stops[jobStopIndex]
      ? job.stops[jobStopIndex].targetTerminal
      : job.targetTerminal;
  const readyForTerm =
    (job.kind !== 'salvage' || salvageCollected) &&
    (job.kind !== 'bounty' || jobKills >= (job.bountyTargetCount ?? 2));

  if (readyForTerm) {
    let wantAction: string | null = null;
    if (activeInteriorId === 'sleep_pod' && targetTermId === 'term_sleep') wantAction = 'pod_terminal';
    else if (activeInteriorId === 'tidewater_garage' && targetTermId === 'term_tidewater') wantAction = 'garage_bay';
    else if (activeInteriorId === 'bluffs_exchange' && targetTermId === 'term_bluffs') wantAction = 'exchange';
    else if (activeInteriorId === 'spaceport_concourse' && targetTermId === 'term_vespera_spaceport') wantAction = 'exchange';
    if (wantAction) {
      const hs = bp.hotspots.find(h => h.action === wantAction);
      if (hs) {
        const w = scene3d.interiors.interiorToWorld(hs.x, hs.y);
        return { wx: w.x, wz: w.z, label: hs.label, accent: wpTarget.accent };
      }
    }
  }
  const exitHs = bp.hotspots.find(h => h.action === 'exit');
  if (!exitHs) return null;
  const ew = scene3d.interiors.interiorToWorld(exitHs.x, exitHs.y);
  return { wx: ew.x, wz: ew.z, label: `Exit → ${wpTarget.label}`, accent: wpTarget.accent };
}

function updateWaypointNavigator(
  wpTarget: WaypointTarget | null,
  interiorNav: { wx: number; wz: number; label: string; accent: 'gold' | 'cyan' | 'crimson' } | null
): void {
  if (!wpTarget || battleArena.isOpen || modalBackdrop.classList.contains('open')) {
    waypointNavEl.classList.remove('show');
    return;
  }

  let ppWorld = scene3d.gridToWorld(state.player.x - 0.5, state.player.y - 0.5, state.player.z + 0.65);
  let wpWorld = scene3d.gridToWorld(wpTarget.x, wpTarget.y, wpTarget.z + 1.55);
  let label = wpTarget.label;
  let accent = wpTarget.accent;
  let tierDiff = Math.round(wpTarget.z - state.player.z);

  if (activeInteriorId && interiorNav) {
    const ip = scene3d.interiors.interiorToWorld(state.player.x, state.player.y);
    ppWorld = ip.clone();
    ppWorld.y = 0.75;
    wpWorld = ip.clone();
    wpWorld.set(interiorNav.wx, 1.15, interiorNav.wz);
    label = interiorNav.label;
    accent = interiorNav.accent;
    tierDiff = 0;
  }

  const distMeters = Math.max(0, Math.round(Math.hypot(wpWorld.x - ppWorld.x, wpWorld.z - ppWorld.z)));
  const tierTag = tierDiff > 0 ? ' ▲UP' : tierDiff < 0 ? ' ▼DN' : '';
  const distStr = distMeters <= 3 ? 'HERE' : `${distMeters}m${tierTag}`;
  lastNavDistText = distStr;

  const pScr = scene3d.projectWorldToScreen(ppWorld);
  const wScr = scene3d.projectWorldToScreen(wpWorld);
  const vw = wScr.width;
  const vh = wScr.height;
  const isCompact = vw <= 900;

  // Compute screen-space direction vector from player to waypoint
  const rawDx = wScr.x - pScr.x;
  const rawDy = wScr.y - pScr.y;
  const angleDeg = Math.atan2(rawDy, rawDx) * (180 / Math.PI);

  // Update inline compass chip in #hud-job bar too
  const inlineArrow = document.getElementById('hud-job-arrow');
  if (inlineArrow) inlineArrow.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;
  const inlineDist = document.getElementById('hud-job-dist');
  if (inlineDist && inlineDist.textContent !== distStr) inlineDist.textContent = distStr;

  // Safe viewport inner bounds (clear of top HUD/vitals, interact prompt, and bottom buttons/thumbstick)
  const promptShown = nearest !== null;
  const minX = isCompact ? 98 : 124;
  const maxX = Math.max(minX + 40, vw - (isCompact ? 98 : 124));
  const minY = isCompact ? 140 : 144;
  const bottomReserve = isCompact ? (promptShown ? 248 : 204) : (promptShown ? 196 : 154);
  const maxY = Math.max(minY + 40, vh - bottomReserve);

  const onScreen = wScr.x >= minX && wScr.x <= maxX && wScr.y >= minY && wScr.y <= maxY;
  let posX = wScr.x;
  let posY = wScr.y;
  let arrowDeg = angleDeg;

  if (onScreen) {
    // Hover neatly above the visible 3D waypoint beacon with a downward pointer
    posX = Math.max(minX, Math.min(maxX, wScr.x));
    posY = Math.max(minY, Math.min(maxY, wScr.y - 26));
    arrowDeg = 90;
  } else {
    // Clamp along ray from player's screen position to the safe perimeter box
    const ox = Math.max(minX + 16, Math.min(maxX - 16, pScr.x));
    const oy = Math.max(minY + 16, Math.min(maxY - 16, pScr.y));
    const dx = wScr.x - ox;
    const dy = wScr.y - oy;
    let tx = Infinity;
    let ty = Infinity;
    if (dx > 0.001) tx = (maxX - ox) / dx;
    else if (dx < -0.001) tx = (minX - ox) / dx;
    if (dy > 0.001) ty = (maxY - oy) / dy;
    else if (dy < -0.001) ty = (minY - oy) / dy;
    const tHit = Math.max(0, Math.min(1, Math.min(tx, ty)));
    posX = ox + dx * tHit;
    posY = oy + dy * tHit;
    arrowDeg = Math.atan2(dy, dx) * (180 / Math.PI);
  }

  const accentCls = accent === 'crimson' ? ' crimson' : accent === 'cyan' ? ' cyan' : '';
  const wantClass = `waypoint-nav show${accentCls}`;
  if (waypointNavEl.className !== wantClass) waypointNavEl.className = wantClass;
  waypointNavEl.style.left = `${posX.toFixed(1)}px`;
  waypointNavEl.style.top = `${posY.toFixed(1)}px`;
  wnArrowSvg.style.transform = `rotate(${arrowDeg.toFixed(1)}deg)`;
  if (wnLabelEl.textContent !== label) wnLabelEl.textContent = label;
  if (wnDistEl.textContent !== distStr) wnDistEl.textContent = distStr;
}

requestAnimationFrame(tick);
