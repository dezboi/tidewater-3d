// Modular 8x8 World Block Schema (Milestone 0.4 — Multi-City & Streaming Ready)
// Every district block is authored in local 0..7 coordinates and placed at sparse (bx, by).

export const CHUNK_SIZE = 8;

export type DistrictTheme = 'slums' | 'border' | 'bluffs' | 'industrial' | 'highway' | 'spaceport' | 'beach';

export type GroundType =
  | 'concrete'
  | 'dock'
  | 'road'
  | 'crosswalk'
  | 'water'
  | 'sand'
  | 'plaza_bluffs'
  | 'road_bluffs'
  | 'crosswalk_bluffs'
  | 'quarry'
  | 'pad';

export type StructureStyle =
  | 'container_rust'
  | 'container_teal'
  | 'container_slate'
  | 'utility'
  | 'bluffs_white'
  | 'bluffs_glass'
  | 'spaceport_tower'
  | 'basalt';

export type RoofPropType = 'ac' | 'ac_dish' | 'antenna' | 'solar' | 'garden' | 'helipad' | 'radar';

export interface GroundOverride {
  x: number;
  y: number;
  w?: number;
  h?: number;
  type: GroundType;
}

export interface StructureDef {
  x: number;
  y: number;
  z: number;
  style: StructureStyle;
  door?: boolean;
  garage?: boolean;
  awning?: boolean;
  ac?: boolean;
  sign?: string;
  roofProp?: RoofPropType;
}

export interface PlatformDef {
  x: number;
  y: number;
  z: number;
  style: 'metal' | 'glass' | 'roof' | 'basalt_top';
}

export interface StairDef {
  x: number;
  y: number;
  z: number;
  dir: 'N' | 'S' | 'E' | 'W';
  style: 'metal' | 'glass';
}

export interface BarrierDef {
  x: number;
  y: number;
  style: 'bluffs_wall' | 'slums_fence';
}

export interface TerminalDef {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  kind: 'garage' | 'rest_jobs' | 'dispatch_market' | 'bluffs_exchange' | 'market' | 'hangar' | 'relay' | 'spaceport_exchange';
  theme: 'slums' | 'bluffs';
  loreId?: string;
}

export interface SwitchDef {
  id: string;
  name: string;
  circuit: 'checkpoint' | 'crane' | 'relay';
  x: number;
  y: number;
  z: number;
  hint: string;
}

export interface ConduitDef {
  switchId: string;
  points: [number, number, number][];
}

export interface OreNodeDef {
  id: string;
  oreId: 'ferrite' | 'cobalt' | 'cryo';
  x: number;
  y: number;
  z: number;
  maxCharges: number;
}

export interface PropDef {
  type:
    | 'tugboat'
    | 'crane'
    | 'lamp'
    | 'tree'
    | 'palm'
    | 'fountain'
    | 'charger'
    | 'crates'
    | 'barrels'
    | 'checkpoint_gate'
    | 'hover_car_npc'
    | 'fuel_tank'
    | 'arch_sign';
  x: number;
  y: number;
  z: number;
  theme?: 'slums' | 'bluffs';
  label?: string;
}

export interface CableDef {
  from: [number, number, number];
  to: [number, number, number];
}

export interface BlockChunk {
  schemaVersion: 1;
  id: string;
  name: string;
  city: string;
  bx: number;
  by: number;
  theme: DistrictTheme;
  generated?: boolean;
  defaultGround: GroundType;
  groundOverrides?: GroundOverride[];
  structures?: StructureDef[];
  platforms?: PlatformDef[];
  stairs?: StairDef[];
  barriers?: BarrierDef[];
  terminals?: TerminalDef[];
  switches?: SwitchDef[];
  conduits?: ConduitDef[];
  oreNodes?: OreNodeDef[];
  props?: PropDef[];
  cables?: CableDef[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateChunk(chunk: BlockChunk): ValidationResult {
  const errors: string[] = [];
  if (chunk.schemaVersion !== 1) errors.push(`Unsupported schemaVersion: ${chunk.schemaVersion}`);
  if (!chunk.id || !chunk.name || !chunk.city) errors.push('Chunk missing id, name, or city');

  const inBounds = (x: number, y: number, label: string) => {
    if (x < 0 || x >= CHUNK_SIZE || y < 0 || y >= CHUNK_SIZE) {
      errors.push(`${chunk.id}: ${label} out of 0..${CHUNK_SIZE - 1} bounds at (${x},${y})`);
    }
  };

  for (const s of chunk.structures ?? []) inBounds(s.x, s.y, `structure(${s.style})`);
  for (const p of chunk.platforms ?? []) inBounds(p.x, p.y, 'platform');
  for (const st of chunk.stairs ?? []) inBounds(st.x, st.y, 'stair');
  for (const t of chunk.terminals ?? []) inBounds(t.x, t.y, `terminal(${t.id})`);
  for (const sw of chunk.switches ?? []) inBounds(sw.x, sw.y, `switch(${sw.id})`);
  for (const o of chunk.oreNodes ?? []) inBounds(o.x, o.y, `ore(${o.id})`);

  return { valid: errors.length === 0, errors };
}
