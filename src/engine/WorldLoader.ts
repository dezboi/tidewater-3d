import {
  CHUNK_SIZE,
  validateChunk,
  type BlockChunk,
  type GroundType,
  type StructureDef,
  type PlatformDef,
  type StairDef,
  type BarrierDef,
  type TerminalDef,
  type SwitchDef,
  type ConduitDef,
  type OreNodeDef,
  type PropDef,
  type CableDef
} from '../schema/BlockChunk';

export interface LoadedSwitch extends SwitchDef {
  on: boolean;
}

export interface LoadedOreNode extends OreNodeDef {
  charges: number;
  regenTimer: number;
}

export interface CompiledChunk {
  chunk: BlockChunk;
  key: string;
  ox: number;
  oy: number;
  ground: GroundType[][]; // local 8x8
  structures: StructureDef[];
  platforms: PlatformDef[];
  stairs: StairDef[];
  barriers: BarrierDef[];
  terminals: TerminalDef[];
  switches: LoadedSwitch[];
  conduits: ConduitDef[];
  oreNodes: LoadedOreNode[];
  props: PropDef[];
  cables: CableDef[];
}

export interface LoadedWorld {
  chunks: BlockChunk[];
  chunkMap: Map<string, CompiledChunk>;
  minBx: number;
  maxBx: number;
  minBy: number;
  maxBy: number;
  solidMap: Map<string, StructureDef>;
  platformMap: Map<string, PlatformDef>;
  barrierSet: Set<string>;
  stairs: StairDef[];
  terminals: TerminalDef[];
  switches: LoadedSwitch[];
  conduits: ConduitDef[];
  oreNodes: LoadedOreNode[];
}

export function chunkKey(bx: number, by: number): string {
  return `${bx},${by}`;
}

export function loadWorldFromChunks(chunks: BlockChunk[]): LoadedWorld {
  let minBx = Infinity, maxBx = -Infinity, minBy = Infinity, maxBy = -Infinity;
  const chunkMap = new Map<string, CompiledChunk>();
  const solidMap = new Map<string, StructureDef>();
  const platformMap = new Map<string, PlatformDef>();
  const barrierSet = new Set<string>();
  const stairs: StairDef[] = [];
  const terminals: TerminalDef[] = [];
  const switches: LoadedSwitch[] = [];
  const conduits: ConduitDef[] = [];
  const oreNodes: LoadedOreNode[] = [];

  for (const chunk of chunks) {
    const res = validateChunk(chunk);
    if (!res.valid) throw new Error(`Invalid BlockChunk (${chunk.id}): ${res.errors.join('; ')}`);

    if (chunk.bx < minBx) minBx = chunk.bx;
    if (chunk.bx > maxBx) maxBx = chunk.bx;
    if (chunk.by < minBy) minBy = chunk.by;
    if (chunk.by > maxBy) maxBy = chunk.by;

    const ox = chunk.bx * CHUNK_SIZE;
    const oy = chunk.by * CHUNK_SIZE;
    const ground: GroundType[][] = Array.from({ length: CHUNK_SIZE }, () =>
      Array.from({ length: CHUNK_SIZE }, () => chunk.defaultGround)
    );

    for (const ov of chunk.groundOverrides ?? []) {
      const w = ov.w ?? 1;
      const h = ov.h ?? 1;
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          const lx = ov.x + dx;
          const ly = ov.y + dy;
          if (lx >= 0 && lx < CHUNK_SIZE && ly >= 0 && ly < CHUNK_SIZE) {
            ground[ly][lx] = ov.type;
          }
        }
      }
    }

    const cStructs: StructureDef[] = [];
    for (const s of chunk.structures ?? []) {
      const gs = { ...s, x: ox + s.x, y: oy + s.y };
      cStructs.push(gs);
      solidMap.set(`${gs.x},${gs.y},${gs.z}`, gs);
    }

    const cPlats: PlatformDef[] = [];
    for (const p of chunk.platforms ?? []) {
      const gp = { ...p, x: ox + p.x, y: oy + p.y };
      cPlats.push(gp);
      platformMap.set(`${gp.x},${gp.y},${gp.z}`, gp);
    }

    const cStairs: StairDef[] = [];
    for (const st of chunk.stairs ?? []) {
      const gst = { ...st, x: ox + st.x, y: oy + st.y };
      cStairs.push(gst);
      stairs.push(gst);
    }

    const cBarriers: BarrierDef[] = [];
    for (const b of chunk.barriers ?? []) {
      const gb = { ...b, x: ox + b.x, y: oy + b.y };
      cBarriers.push(gb);
      barrierSet.add(`${gb.x},${gb.y}`);
    }

    const cTerms: TerminalDef[] = [];
    for (const t of chunk.terminals ?? []) {
      const gt = { ...t, x: ox + t.x, y: oy + t.y };
      cTerms.push(gt);
      terminals.push(gt);
    }

    const cSwitches: LoadedSwitch[] = [];
    for (const sw of chunk.switches ?? []) {
      const gsw: LoadedSwitch = { ...sw, x: ox + sw.x, y: oy + sw.y, on: false };
      cSwitches.push(gsw);
      switches.push(gsw);
    }

    const cConduits: ConduitDef[] = [];
    for (const c of chunk.conduits ?? []) {
      const gc: ConduitDef = {
        switchId: c.switchId,
        points: c.points.map(([lx, ly, z]) => [ox + lx, oy + ly, z])
      };
      cConduits.push(gc);
      conduits.push(gc);
    }

    const cOres: LoadedOreNode[] = [];
    for (const o of chunk.oreNodes ?? []) {
      const go: LoadedOreNode = { ...o, x: ox + o.x, y: oy + o.y, charges: o.maxCharges, regenTimer: 0 };
      cOres.push(go);
      oreNodes.push(go);
    }

    const cProps: PropDef[] = (chunk.props ?? []).map(pr => ({ ...pr, x: ox + pr.x, y: oy + pr.y }));
    const cCables: CableDef[] = (chunk.cables ?? []).map(cb => ({
      from: [ox + cb.from[0], oy + cb.from[1], cb.from[2]],
      to: [ox + cb.to[0], oy + cb.to[1], cb.to[2]]
    }));

    const key = chunkKey(chunk.bx, chunk.by);
    chunkMap.set(key, {
      chunk,
      key,
      ox,
      oy,
      ground,
      structures: cStructs,
      platforms: cPlats,
      stairs: cStairs,
      barriers: cBarriers,
      terminals: cTerms,
      switches: cSwitches,
      conduits: cConduits,
      oreNodes: cOres,
      props: cProps,
      cables: cCables
    });
  }

  return {
    chunks,
    chunkMap,
    minBx,
    maxBx,
    minBy,
    maxBy,
    solidMap,
    platformMap,
    barrierSet,
    stairs,
    terminals,
    switches,
    conduits,
    oreNodes
  };
}

export function getChunkAt(world: LoadedWorld, gx: number, gy: number): CompiledChunk | undefined {
  const bx = Math.floor(gx / CHUNK_SIZE);
  const by = Math.floor(gy / CHUNK_SIZE);
  return world.chunkMap.get(chunkKey(bx, by));
}

export function getGroundAt(world: LoadedWorld, tx: number, ty: number): GroundType | null {
  const bx = Math.floor(tx / CHUNK_SIZE);
  const by = Math.floor(ty / CHUNK_SIZE);
  const cc = world.chunkMap.get(chunkKey(bx, by));
  if (!cc) return null;
  const lx = tx - bx * CHUNK_SIZE;
  const ly = ty - by * CHUNK_SIZE;
  return cc.ground[ly]?.[lx] ?? null;
}

export function resolveWalkableZ(
  world: LoadedWorld,
  nx: number,
  ny: number,
  curZ: number,
  curX: number,
  curY: number,
  mounted: boolean,
  canCrossCanal: boolean,
  checkpointOpen: boolean
): number | 'checkpoint_blocked' | 'no_vehicle_stairs' | null {
  const tx = Math.floor(nx);
  const ty = Math.floor(ny);

  // Sparse chunk existence check: players can only traverse tiles inside authored/generated chunks!
  const gType = getGroundAt(world, tx, ty);
  if (!gType) return null;

  // Stella Beach Checkpoint gate across road (x=11..12, y=5) & skybridge (x=11..12, y=2, z=1)
  if (!checkpointOpen) {
    if (curZ < 0.5 && ty <= 5 && ny < 5.35 && tx >= 11 && tx <= 12 && curY >= 5.1) {
      return 'checkpoint_blocked';
    }
    if (curZ >= 0.6 && ty === 2 && nx > 10.9 && tx >= 11 && tx <= 12 && curX <= 11.1) {
      return 'checkpoint_blocked';
    }
  }

  // Climbable stairs
  for (const s of world.stairs) {
    if (tx === s.x && ty === s.y && Math.abs(curZ - s.z) <= 1.15) {
      if (mounted) return 'no_vehicle_stairs';
      let frac = 0;
      if (s.dir === 'N') frac = 1 - (ny - s.y);
      else if (s.dir === 'S') frac = ny - s.y;
      else if (s.dir === 'E') frac = nx - s.x;
      else if (s.dir === 'W') frac = 1 - (nx - s.x);
      return s.z + Math.max(0, Math.min(1, frac));
    }
  }

  const targetTier = curZ >= 0.65 ? Math.round(curZ) : 0;
  if (targetTier > 0) {
    if (mounted) return null;
    const key = `${tx},${ty},${targetTier}`;
    return world.platformMap.has(key) && !world.solidMap.has(key) ? targetTier : null;
  }

  if (gType === 'water') return mounted && canCrossCanal ? -0.18 : null;
  if (world.barrierSet.has(`${tx},${ty}`)) return null;
  if (world.solidMap.has(`${tx},${ty},0`)) return null;
  return 0;
}

export function isOnStairTile(world: LoadedWorld, gx: number, gy: number, gz: number): boolean {
  const tx = Math.floor(gx);
  const ty = Math.floor(gy);
  for (const s of world.stairs) {
    if (tx === s.x && ty === s.y && gz >= s.z - 0.1 && gz <= s.z + 1.1) return true;
  }
  return false;
}

