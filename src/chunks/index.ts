import type { BlockChunk } from '../schema/BlockChunk';
import { generateCoastalHighwayChunk, generateVesperaCoastalChunk } from '../engine/ChunkGenerator';

import sleepPods from './sleep_pods.json';
import checkpointBorder from './checkpoint_border.json';
import theBluffs from './the_bluffs.json';
import tidewaterDocks from './tidewater_docks.json';
import slumsCrossroads from './slums_crossroads.json';
import basaltQuarry from './basalt_quarry.json';

import vesperaBoardwalk from './vespera_boardwalk.json';
import vesperaPromenade from './vespera_promenade.json';
import vesperaSpaceportWest from './vespera_spaceport_west.json';
import vesperaSpaceportEast from './vespera_spaceport_east.json';

// Full Dual-City World Registry (16 modular 8x8 chunks):
//   Stella Beach (bx: 0..2, by: 0..1)          — 6 hero JSON chunks
//   Coastal Viaduct Highway (bx: 3..6, by: 1)  — 4 procedurally generated ocean highway chunks
//   Vespera Beach & Spaceport (bx: 7..9, 0..1) — 4 hero JSON chunks + 2 procedural coastal chunks
export const WORLD_CHUNKS: BlockChunk[] = [
  // Stella Beach
  sleepPods as BlockChunk,
  checkpointBorder as BlockChunk,
  theBluffs as BlockChunk,
  tidewaterDocks as BlockChunk,
  slumsCrossroads as BlockChunk,
  basaltQuarry as BlockChunk,

  // Coastal Viaduct Highway (procedurally generated!)
  generateCoastalHighwayChunk(3, 1, 'span', 401),
  generateCoastalHighwayChunk(4, 1, 'outpost', 402),
  generateCoastalHighwayChunk(5, 1, 'reef', 403),
  generateCoastalHighwayChunk(6, 1, 'approach', 404),

  // Vespera Beach & Orbital Spaceport
  vesperaBoardwalk as BlockChunk,
  vesperaPromenade as BlockChunk,
  vesperaSpaceportWest as BlockChunk,
  vesperaSpaceportEast as BlockChunk,
  generateVesperaCoastalChunk(8, 1, 'slipway', 701),
  generateVesperaCoastalChunk(9, 1, 'marina', 702)
];
