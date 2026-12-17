// Versioned Save/Load & State Serialization System (Milestone 0.3)
// Supports 3 manual slots + autosave in localStorage (with safe memory fallback)
// plus portable JSON export and import.

export const SAVE_VERSION = 1;
const STORAGE_PREFIX = 'tidewater3d_save_';

export type SaveSlotId = 'autosave' | 'slot_1' | 'slot_2' | 'slot_3';

export interface SaveDataV1 {
  version: 1;
  savedAt: string;
  label: string;
  districtName: string;
  day: number;
  credits: number;
  player: { x: number; y: number; z: number; mounted: boolean };
  camAzimuth: number;
  mood: 'day' | 'dusk' | 'rain';
  ownedVehicles: string[];
  ores: Record<string, number>;
  activeJobId: string | null;
  completedJobs: number;
  switchStates: Record<string, boolean>;
  circuits: { checkpoint: boolean; crane: boolean; relay: boolean };
  collectedArtifacts: string[];
  equippedArtifacts: string[];
  marketPrices: Record<string, number>;
  refinedOres?: Record<string, number>;
  shuttleUpgrades?: string[];
  shuttleLightMode?: 'warm' | 'cyan';
  factions?: Record<string, number>;
  solvedPanels?: string[];
  checkpointPass?: boolean;
  hp?: number;
  vehHull?: number;
  stims?: number;
  ownedWeapons?: string[];
  activeWeaponId?: string;
  bountiesCleared?: number;
  learnedMoves?: string[];
  ownedBooks?: string[];
  readBooks?: string[];
  blueprints?: string[];
}

export interface SlotSummary {
  slotId: SaveSlotId;
  exists: boolean;
  label?: string;
  savedAt?: string;
  districtName?: string;
  day?: number;
  credits?: number;
  topVehicle?: string;
}

const memoryFallback = new Map<string, string>();

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function storageSet(key: string, val: string): void {
  try {
    window.localStorage.setItem(key, val);
  } catch {
    memoryFallback.set(key, val);
  }
}

function storageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    memoryFallback.delete(key);
  }
}

export function validateSaveData(raw: unknown): SaveDataV1 | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<SaveDataV1>;
  if (d.version !== 1) return null;
  if (typeof d.credits !== 'number' || typeof d.day !== 'number') return null;
  if (!d.player || typeof d.player.x !== 'number' || typeof d.player.y !== 'number') return null;
  if (!Array.isArray(d.ownedVehicles)) return null;
  return d as SaveDataV1;
}

export function writeSlot(slotId: SaveSlotId, data: SaveDataV1): void {
  storageSet(STORAGE_PREFIX + slotId, JSON.stringify(data));
}

export function readSlot(slotId: SaveSlotId): SaveDataV1 | null {
  const str = storageGet(STORAGE_PREFIX + slotId);
  if (!str) return null;
  try {
    return validateSaveData(JSON.parse(str));
  } catch {
    return null;
  }
}

export function deleteSlot(slotId: SaveSlotId): void {
  storageRemove(STORAGE_PREFIX + slotId);
}

export function listSlotSummaries(): SlotSummary[] {
  const slots: SaveSlotId[] = ['autosave', 'slot_1', 'slot_2', 'slot_3'];
  return slots.map(slotId => {
    const data = readSlot(slotId);
    if (!data) return { slotId, exists: false };
    const topVehicle = data.ownedVehicles[data.ownedVehicles.length - 1] ?? 'bike';
    return {
      slotId,
      exists: true,
      label: data.label,
      savedAt: data.savedAt,
      districtName: data.districtName,
      day: data.day,
      credits: data.credits,
      topVehicle
    };
  });
}

export function exportSaveJson(data: SaveDataV1): string {
  return JSON.stringify(data, null, 2);
}

export function parseImportedSave(jsonText: string): SaveDataV1 | null {
  try {
    return validateSaveData(JSON.parse(jsonText));
  } catch {
    return null;
  }
}
