export interface VehicleDef {
  id: 'bike' | 'hover_bike' | 'hover_car' | 'shuttle' | 'starship';
  name: string;
  tier: number;
  cost: number;
  speed: number;
  cargo: number;
  mode: 'street' | 'pad';
  canCrossCanal: boolean;
  vipAccess: boolean;
  desc: string;
}

export interface OreDef {
  id: 'ferrite' | 'cobalt' | 'cryo' | 'aether';
  name: string;
  basePrice: number;
  color: string;
  glow: string;
  desc: string;
}

export interface ArtifactDef {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  requiresCircuit: 'checkpoint' | 'crane' | 'relay' | null;
  sellValue: number;
  buffText: string;
  buff: { speedMult?: number; payMult?: number; mineBonus?: number; sellMult?: number };
  desc: string;
}

export interface JobDef {
  id: string;
  title: string;
  toName: string;
  targetTerminal: string;
  reward: number;
  requiresBluffs?: boolean;
  interCity?: boolean;
  desc: string;
}

export const VEHICLES: VehicleDef[] = [
  { id: 'bike', name: 'Rust-Runner Bike', tier: 1, cost: 0, speed: 5.2, cargo: 6, mode: 'street', canCrossCanal: false, vipAccess: false, desc: 'Weathered street motorcycle parked at Stella Beach Docks.' },
  { id: 'hover_bike', name: 'Strider Hover Bike', tier: 2, cost: 320, speed: 7.4, cargo: 12, mode: 'street', canCrossCanal: true, vipAccess: false, desc: 'Repulsor-lifted courier bike. Fast enough for Coastal Viaduct runs.' },
  { id: 'hover_car', name: 'Bluffs Aero Hover Car', tier: 3, cost: 850, speed: 9.2, cargo: 22, mode: 'street', canCrossCanal: true, vipAccess: true, desc: 'Sleek white hover coupe. VIP Checkpoint clearance & rapid inter-city cruising.' },
  { id: 'shuttle', name: 'Nomad Planetary Shuttle', tier: 4, cost: 2100, speed: 9.5, cargo: 40, mode: 'pad', canCrossCanal: true, vipAccess: true, desc: 'Mobile home lander docked at Vespera Beach Orbital Spaceport.' },
  { id: 'starship', name: 'Vanguard Interplanetary Ship', tier: 5, cost: 4800, speed: 10.0, cargo: 80, mode: 'pad', canCrossCanal: true, vipAccess: true, desc: 'Quad-thruster heavy deep-space freighter berthed on Vespera Launch Apron.' }
];

export const ORES: OreDef[] = [
  { id: 'ferrite', name: 'Ferrite Ore', basePrice: 28, color: '#c48155', glow: '#f0a66b', desc: 'Common iron-silicate mined along Stella Beach Quarry.' },
  { id: 'cobalt', name: 'Cobalt-9', basePrice: 62, color: '#4db8e8', glow: '#72e3ff', desc: 'Conductive blue mineral prized in Vespera Beach shipyards.' },
  { id: 'cryo', name: 'Cryo-Quartz', basePrice: 125, color: '#6df5d8', glow: '#9effea', desc: 'Thermal-sink crystal cluster found on the upper basalt ridge.' },
  { id: 'aether', name: 'Aether Shard', basePrice: 290, color: '#f7cf63', glow: '#ffea94', desc: 'Rare resonant ore recovered from deep orbital expeditions.' }
];

export const ARTIFACTS: ArtifactDef[] = [
  { id: 'gyro_coil', name: 'Pre-Collapse Gyro Coil', x: 2, y: 10, z: 0, requiresCircuit: 'crane', sellValue: 260, buffText: '+22% movement speed', buff: { speedMult: 1.22 }, desc: 'Stabilizer uncovered beneath the Stella Beach harbor crane.' },
  { id: 'cipher_key', name: 'Archivist Cipher Key', x: 2, y: 2, z: 2, requiresCircuit: null, sellValue: 340, buffText: '+20% contract payout', buff: { payMult: 1.20 }, desc: 'Optical drive hidden on the tier-2 Sleep Pods rooftop.' },
  { id: 'scanner_lens', name: 'Quantum Ore Lens', x: 22, y: 13, z: 1, requiresCircuit: null, sellValue: 390, buffText: '+1 bonus ore per extraction', buff: { mineBonus: 1 }, desc: 'Spectrometer wedged into Stella Quarry basalt overlook.' },
  { id: 'reef_beacon', name: 'Driftwood Nav Buoy Core', x: 44, y: 13, z: 1, requiresCircuit: null, sellValue: 440, buffText: '+18% speed on Coastal Viaduct', buff: { speedMult: 1.18 }, desc: 'Salt-crusted telemetry core perched on the Driftwood Reef Bridge overlook.' },
  { id: 'bluffs_medallion', name: 'Founders Transit Seal', x: 21, y: 1, z: 1, requiresCircuit: null, sellValue: 520, buffText: '+15% market sell prices', buff: { sellMult: 1.15 }, desc: 'Titanium pass tucked beside Stella Bluffs rooftop garden.' },
  { id: 'void_compass', name: 'Orbital Star-Chart Core', x: 69, y: 2, z: 1, requiresCircuit: null, sellValue: 820, buffText: 'Reveals deep-space coordinates (+20% payout)', buff: { payMult: 1.20 }, desc: 'Ancient navigation cube mounted on Vespera Spaceport Flight Control deck.' }
];

export const JOB_TEMPLATES: JobDef[] = [
  { id: 'job_capacitor', title: 'Patched Capacitor Run', toName: 'Stella Crossroads Dispatch', targetTerminal: 'term_crossroads', reward: 115, desc: 'Deliver a surge capacitor from Tidewater Docks to Crossroads.' },
  { id: 'job_vespera_express', title: 'Spaceport Thruster Parts', toName: 'Vespera Orbital Hangar', targetTerminal: 'term_vespera_spaceport', reward: 420, interCity: true, desc: 'Race east across the Coastal Viaduct Highway to deliver thruster injectors to Vespera Beach Spaceport!' },
  { id: 'job_vespera_customs', title: 'Inter-City Customs Packet', toName: 'Vespera Boardwalk Transit', targetTerminal: 'term_vespera_customs', reward: 310, interCity: true, desc: 'Carry harbor manifests from Stella Beach across the bay to Vespera Beach.' },
  { id: 'job_return_bluffs', title: 'Vespera Luxury Freight → Stella', toName: 'Stella Bluffs Exchange', targetTerminal: 'term_bluffs', reward: 380, interCity: true, requiresBluffs: true, desc: 'Haul off-world luxury electronics from Vespera Beach back to Stella Bluffs.' },
  { id: 'job_noodles', title: 'Hot Noodles to Docks', toName: 'Tidewater Garage Console', targetTerminal: 'term_tidewater', reward: 95, desc: 'Bring sealed thermal bowls down to the Stella Beach harbor crew.' },
  { id: 'job_manifest', title: 'Quarry Assay Manifest', toName: 'Stella Quarry Console', targetTerminal: 'term_quarry', reward: 145, desc: 'Deliver ore grading chips out to Stella Beach Basalt Quarry.' }
];

// ============================================================================
// MILESTONE 2 — WALKABLE INTERIORS, NOMAD SHUTTLE UPGRADES & EXPEDITIONS
// ============================================================================

export type InteriorId =
  | 'sleep_pod'
  | 'tidewater_garage'
  | 'noodle_diner'
  | 'bluffs_exchange'
  | 'spaceport_concourse'
  | 'nomad_shuttle';

export interface InteriorDoorDef {
  id: InteriorId;
  name: string;
  city: string;
  x: number;
  y: number;
  z: number;
  theme: 'slums' | 'bluffs' | 'shuttle';
  requiresShuttle?: boolean;
}

export const INTERIOR_DOORS: InteriorDoorDef[] = [
  { id: 'tidewater_garage', name: 'Tidewater Express Garage', city: 'Stella Beach', x: 2.5, y: 9.15, z: 0, theme: 'slums' },
  { id: 'sleep_pod', name: 'Starter Sleep Pod #04', city: 'Stella Beach', x: 5.5, y: 3.15, z: 0, theme: 'slums' },
  { id: 'noodle_diner', name: 'Stacks Noodle Diner', city: 'Stella Beach', x: 2.5, y: 6.15, z: 0, theme: 'slums' },
  { id: 'bluffs_exchange', name: 'The Bluffs Exchange', city: 'Stella Beach', x: 17.5, y: 2.15, z: 0, theme: 'bluffs' },
  { id: 'spaceport_concourse', name: 'Vespera Spaceport Concourse', city: 'Vespera Beach', x: 65.5, y: 2.15, z: 0, theme: 'bluffs' },
  { id: 'nomad_shuttle', name: 'Nomad Planetary Shuttle Cabin', city: 'Vespera Beach', x: 74.5, y: 5.15, z: 0, theme: 'shuttle', requiresShuttle: true }
];

export interface ShuttleUpgradeDef {
  id: 'smelter_mk2' | 'cargo_racks' | 'holo_scanner' | 'hydro_planter' | 'ambient_lighting';
  name: string;
  cost: number;
  perkText: string;
  desc: string;
}

export const SHUTTLE_UPGRADES: ShuttleUpgradeDef[] = [
  {
    id: 'smelter_mk2',
    name: 'Plasma Micro-Smelter Mk.II',
    cost: 450,
    perkText: 'Refining bonus +60% → +95%',
    desc: 'Installs an amber-cyan induction furnace on the galley bench for high-purity ingots.'
  },
  {
    id: 'cargo_racks',
    name: 'Reinforced Cargo Racks',
    cost: 380,
    perkText: '+20 max ore cargo capacity',
    desc: 'Bolts heavy strapped cargo pods along the lower deck bulkhead.'
  },
  {
    id: 'holo_scanner',
    name: 'Holo-Scanner Cartography Desk',
    cost: 520,
    perkText: '+35% expedition ore & credit yield',
    desc: 'Mounts an orbital holo-globe projector onto the central cabin table.'
  },
  {
    id: 'hydro_planter',
    name: 'Hydroponic Planter & Star Charts',
    cost: 240,
    perkText: '+12% contract & expedition morale bonus',
    desc: 'Adds a glowing indoor fern planter beside the lockers and framed star-chart posters.'
  },
  {
    id: 'ambient_lighting',
    name: 'Dual-Tone Cabin Lighting Rig',
    cost: 190,
    perkText: 'Unlocks Warm Amber / Cyber Cyan cabin mode',
    desc: 'Installs overhead LED mood strips across the bunk alcove and galley ceiling.'
  }
];

export interface ExpeditionDef {
  id: string;
  name: string;
  biome: string;
  fuelCost: number;
  creditsReward: number;
  ores: Partial<Record<OreDef['id'], number>>;
  desc: string;
}

export const EXPEDITIONS: ExpeditionDef[] = [
  {
    id: 'exp_cinder',
    name: 'Cinder Flats Crater',
    biome: 'Volcanic Basalt Basin',
    fuelCost: 60,
    creditsReward: 210,
    ores: { ferrite: 3, cobalt: 3 },
    desc: 'Skim the basalt caldera to dredge rich Cobalt-9 and Ferrite seams.'
  },
  {
    id: 'exp_glacial',
    name: 'Glacial Shelf Relay',
    biome: 'Frozen Research Outpost',
    fuelCost: 110,
    creditsReward: 360,
    ores: { cobalt: 2, cryo: 3 },
    desc: 'Land near the abandoned ice relay to harvest pure Cryo-Quartz clusters.'
  },
  {
    id: 'exp_drift',
    name: 'Orbital Freighter Drift',
    biome: 'Zero-G Salvage Belt',
    fuelCost: 180,
    creditsReward: 540,
    ores: { cryo: 2, aether: 2 },
    desc: 'Dock with a derelict pre-collapse freighter for rare resonant Aether Shards.'
  }
];

export const DINER_RUMORS: string[] = [
  'Dockhands say flipping the crane lever above Tidewater Docks swings the boom clear of an old Gyro Coil relic.',
  'Two wired security switches in the Lower Stacks bypass the Bluffs Checkpoint laser — or just buy a Bluffs Hover Car.',
  'Word from the quarry crew: there is a Quantum Ore Lens wedged along the upper basalt ridge at Stella Quarry.',
  'Couriers crossing the Coastal Viaduct spotted a glowing Driftwood Nav Buoy Core perched on the mid-bay overlook.',
  'Flight Control at Vespera Beach Spaceport keeps an ancient Orbital Star-Chart Core on their upper catwalk deck.'
];

