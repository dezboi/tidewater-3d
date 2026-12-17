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

export type FactionId = 'dock_union' | 'stacks_syndicate' | 'bluffs_guild' | 'archivist_order';

export type JobKind = 'standard' | 'timed' | 'fragile' | 'chain' | 'smuggle' | 'salvage' | 'bounty';

export interface JobStop {
  name: string;
  targetTerminal?: string;
  x?: number;
  y?: number;
  z?: number;
}

export interface JobDef {
  id: string;
  title: string;
  toName: string;
  targetTerminal: string;
  reward: number;
  kind?: JobKind;
  faction?: FactionId;
  repReward?: number;
  rivalFaction?: FactionId;
  rivalRepDelta?: number;
  timeLimitSec?: number;
  speedBonus?: number;
  pristineBonus?: number;
  bountyTargetCount?: number;
  stops?: JobStop[];
  salvagePos?: { x: number; y: number; z: number; label: string };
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
  { id: 'void_compass', name: 'Orbital Star-Chart Core', x: 69, y: 2, z: 1, requiresCircuit: null, sellValue: 820, buffText: 'Reveals deep-space coordinates (+20% payout)', buff: { payMult: 1.20 }, desc: 'Ancient navigation cube mounted on Vespera Spaceport Flight Control deck.' },
  { id: 'signal_scrambler', name: 'Syndicate Signal Scrambler', x: -99, y: -99, z: 0, requiresCircuit: null, sellValue: 640, buffText: 'Cloaks contraband scans & +18% contract pay', buff: { payMult: 1.18 }, desc: 'Illicit frequency jammer fenced inside the underground Crossroads Fixer Vault.' }
];

export const JOB_TEMPLATES: JobDef[] = [
  { id: 'job_capacitor', title: 'Patched Capacitor Run', toName: 'Stella Crossroads Dispatch', targetTerminal: 'term_crossroads', reward: 115, kind: 'standard', faction: 'dock_union', repReward: 10, desc: 'Haul a jury-rigged surge capacitor from Tidewater Docks before the substation browns out.' },
  { id: 'job_hot_ramen', title: 'Timed Hot-Food Run: Burner Bowls', toName: 'Tidewater Garage Console', targetTerminal: 'term_tidewater', reward: 110, kind: 'timed', faction: 'dock_union', repReward: 10, timeLimitSec: 48, speedBonus: 65, desc: 'Dock crew pays a +65 CR heat bonus if you slam these sealed broth canisters down before they go lukewarm.' },
  { id: 'job_raider_sweep', title: 'Bounty: Clear Alley Scrap-Raiders', toName: 'Tidewater Garage Console', targetTerminal: 'term_tidewater', reward: 240, kind: 'bounty', faction: 'dock_union', repReward: 14, bountyTargetCount: 3, desc: 'Neutralize 3 hostile scrap-raiders, drones, or enforcers harassing Stella Beach docks and alleys, then report in.' },
  { id: 'job_viaduct_bounty', title: 'Viaduct Pursuit: Disable Interceptors', toName: 'Vespera Boardwalk Transit', targetTerminal: 'term_vespera_customs', reward: 390, kind: 'bounty', faction: 'stacks_syndicate', repReward: 16, rivalFaction: 'bluffs_guild', rivalRepDelta: -8, bountyTargetCount: 2, interCity: true, desc: 'Mount your Bike/Hover-Car and knock out 2 hostile pursuit units along the Coastal Viaduct Highway!' },
  { id: 'job_salvage_buoy', title: 'Harbor Salvage Recovery', toName: 'Tidewater Garage Console', targetTerminal: 'term_tidewater', reward: 185, kind: 'salvage', faction: 'dock_union', repReward: 12, salvagePos: { x: 5.4, y: 13.6, z: 0, label: 'Sunken Harbor Blackbox Pod' }, desc: 'Pull a waterlogged tug blackbox off Tidewater quay before corporate scrap-drones tag it.' },
  { id: 'job_archivist_signal', title: 'Relic Signal Dump Recovery', toName: 'Rooftop Telemetry Console', targetTerminal: 'term_sleep_upper', reward: 245, kind: 'salvage', faction: 'archivist_order', repReward: 18, rivalFaction: 'bluffs_guild', rivalRepDelta: -6, salvagePos: { x: 17.5, y: 10.5, z: 0, label: 'Pre-Collapse Signal Relay Core' }, desc: 'Pull an encrypted Founders signal core near Quarry road and upload it on the tier-2 Sleep Pods roof.' },
  { id: 'job_smuggle_bluffs', title: 'Contraband Run: Ghost Chips', toName: 'Stella Bluffs Exchange', targetTerminal: 'term_bluffs', reward: 360, kind: 'smuggle', faction: 'stacks_syndicate', repReward: 18, rivalFaction: 'bluffs_guild', rivalRepDelta: -10, requiresBluffs: true, desc: 'Slip unserialized neural chips past Bluffs Checkpoint. Hack the Relay Box, pay off Hale, or fight through drones!' },
  { id: 'job_fragile_optics', title: 'Fragile Cargo: Bluffs Lenses', toName: 'Vespera Boardwalk Transit', targetTerminal: 'term_vespera_customs', reward: 340, kind: 'fragile', faction: 'bluffs_guild', repReward: 14, pristineBonus: 90, interCity: true, desc: 'Directorate-sealed optical prisms bound for Vespera. Zero bumps means a +90 CR pristine payout.' },
  { id: 'job_courier_chain', title: 'Multi-Stop Express Chain (3 Stops)', toName: 'Vespera Orbital Hangar', targetTerminal: 'term_vespera_spaceport', reward: 540, kind: 'chain', faction: 'dock_union', repReward: 18, interCity: true, stops: [{ name: 'Crossroads Dispatch', targetTerminal: 'term_crossroads' }, { name: 'Vespera Boardwalk Customs', targetTerminal: 'term_vespera_customs' }, { name: 'Vespera Orbital Hangar', targetTerminal: 'term_vespera_spaceport' }], desc: 'Three-leg freight run: sign off at Crossroads, clear Vespera Customs, and drop at the Orbital Hangar.' },
  { id: 'job_vespera_express', title: 'Spaceport Thruster Injectors', toName: 'Vespera Orbital Hangar', targetTerminal: 'term_vespera_spaceport', reward: 420, kind: 'standard', faction: 'bluffs_guild', repReward: 12, interCity: true, desc: 'Burn east across the Coastal Viaduct to deliver replacement thruster injectors to Vespera Spaceport.' },
  { id: 'job_vespera_customs', title: 'Inter-City Customs Packet', toName: 'Vespera Boardwalk Transit', targetTerminal: 'term_vespera_customs', reward: 310, kind: 'standard', faction: 'bluffs_guild', repReward: 10, interCity: true, desc: 'Carry encrypted harbor clearance manifests across the bay to Vespera Boardwalk.' },
  { id: 'job_return_bluffs', title: 'Vespera Luxury Freight → Stella', toName: 'Stella Bluffs Exchange', targetTerminal: 'term_bluffs', reward: 390, kind: 'fragile', faction: 'bluffs_guild', repReward: 14, pristineBonus: 85, interCity: true, requiresBluffs: true, desc: 'Fragile off-world corporate hardware heading back to Stella Bluffs. Keep it off the guardrails.' },
  { id: 'job_manifest', title: 'Quarry Assay Manifest', toName: 'Stella Quarry Console', targetTerminal: 'term_quarry', reward: 145, kind: 'standard', faction: 'dock_union', repReward: 10, desc: 'Run ore purity chips out to the Stella Beach Basalt Quarry crusher crew.' }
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
  | 'nomad_shuttle'
  | 'black_market'
  | 'weapon_workshop'
  | 'combat_dojo'
  | 'stella_bookstore'
  | 'vespera_bookstore';

export interface InteriorDoorDef {
  id: InteriorId;
  name: string;
  city: string;
  x: number;
  y: number;
  z: number;
  theme: 'slums' | 'bluffs' | 'shuttle';
  requiresShuttle?: boolean;
  requiresPanel?: string;
}

export const INTERIOR_DOORS: InteriorDoorDef[] = [
  { id: 'tidewater_garage', name: 'Tidewater Express Garage', city: 'Stella Beach', x: 2.5, y: 9.15, z: 0, theme: 'slums' },
  { id: 'weapon_workshop', name: 'Tidewater Forge & Weapon Workshop', city: 'Stella Beach', x: 6.5, y: 12.15, z: 0, theme: 'slums' },
  { id: 'sleep_pod', name: 'Starter Sleep Pod #04', city: 'Stella Beach', x: 5.5, y: 3.15, z: 0, theme: 'slums' },
  { id: 'noodle_diner', name: 'Stacks Noodle Diner', city: 'Stella Beach', x: 2.5, y: 6.15, z: 0, theme: 'slums' },
  { id: 'combat_dojo', name: 'Iron Tide Martial & Sword Dojo', city: 'Stella Beach', x: 8.5, y: 6.15, z: 0, theme: 'slums' },
  { id: 'stella_bookstore', name: 'Tidewater Ink & Manuals Bookstore', city: 'Stella Beach', x: 13.5, y: 8.15, z: 0, theme: 'slums' },
  { id: 'bluffs_exchange', name: 'The Bluffs Exchange', city: 'Stella Beach', x: 17.5, y: 2.15, z: 0, theme: 'bluffs' },
  { id: 'vespera_bookstore', name: 'Vespera Grand Athenaeum Bookstore', city: 'Vespera Beach', x: 60.5, y: 2.15, z: 0, theme: 'bluffs' },
  { id: 'spaceport_concourse', name: 'Vespera Spaceport Concourse', city: 'Vespera Beach', x: 65.5, y: 2.15, z: 0, theme: 'bluffs' },
  { id: 'nomad_shuttle', name: 'Nomad Planetary Shuttle Cabin', city: 'Vespera Beach', x: 74.5, y: 5.15, z: 0, theme: 'shuttle', requiresShuttle: true },
  { id: 'black_market', name: 'Underground Fixer Vault', city: 'Stella Beach', x: 13.5, y: 12.85, z: 0, theme: 'slums', requiresPanel: 'panel_black_market' }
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
  'Crane riggers swear the rusted boom over Tidewater Docks hides a pre-collapse Gyro Coil—trace the conduit up the stairs and pull the lever.',
  'Follow the red live cable south of the Bluffs Checkpoint to its relay box. Route it right and Hale’s laser grid drops dead.',
  'Quarry shift saw a purple-cloaked Archivist snooping around Sleep Pods Alley—they pay heavy for Founders telemetry, not just scrap.',
  'Kestrel wired a dead-drop security latch into Crossroads South Alley. Crack the pin pattern and the Fixer Vault hatch pops open.',
  'Sleep Pods lift has been dead for months—trace its conduit to the junction box east of the stairs to ride straight to the tier-2 roof.',
  'Flight Control at Vespera Spaceport locked a Star-Chart Core on their upper catwalk. Directorate thinks nobody noticed.'
];

// ============================================================================
// MILESTONE 3 — 4 GRITTY FACTIONS, 7 NAMED NPCS & WIRING / POWER-ROUTING PANELS
// ============================================================================

export interface FactionDef {
  id: FactionId;
  name: string;
  shortName: string;
  color: string;
  perkTrusted: string;
  perkAlly: string;
}

export const FACTIONS: FactionDef[] = [
  {
    id: 'dock_union',
    name: 'Tidewater Dock Union',
    shortName: 'Dock Union',
    color: '#5ceef7',
    perkTrusted: 'Trusted (50+): +15% Union & freight payout',
    perkAlly: 'Ally (80+): +25% contract payout & priority salvage'
  },
  {
    id: 'stacks_syndicate',
    name: 'Stacks Fixer Syndicate',
    shortName: 'Fixer Synd.',
    color: '#f5b942',
    perkTrusted: 'Trusted (50+): +20% smuggling pay & Fixer Vault discounts',
    perkAlly: 'Ally (80+): Free Checkpoint spoof & +30% contraband bonus'
  },
  {
    id: 'bluffs_guild',
    name: 'Bluffs Corporate Directorate',
    shortName: 'Directorate',
    color: '#a8e6ff',
    perkTrusted: 'Trusted (50+): VIP Checkpoint Clearance (no Hover Car needed)',
    perkAlly: 'Ally (80+): +18% Bluffs/Vespera ore & ingot sell rates'
  },
  {
    id: 'archivist_order',
    name: 'The Hollow Archivists',
    shortName: 'Archivists',
    color: '#c78cff',
    perkTrusted: 'Trusted (50+): +15% relic buff & deep-space expedition yields',
    perkAlly: 'Ally (80+): +30% artifact telemetry bounties & hidden relic pings'
  }
];

export function getFactionRank(rep: number): string {
  if (rep >= 80) return 'Ally';
  if (rep >= 50) return 'Trusted';
  if (rep >= 20) return 'Known';
  if (rep < 0) return 'Hostile';
  return 'Outsider';
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  faction: FactionId;
  city: string;
  x: number;
  y: number;
  z: number;
  facing: number;
  coatColor: string;
  accentColor: string;
  hatStyle: 'cap' | 'hood' | 'visor' | 'beret' | 'slick' | 'archivist';
  greeting: string;
  rumor: string;
  offerJobId?: string;
  specialAction?: 'dock_favor' | 'noodle_boost' | 'checkpoint_pass' | 'vault_tip' | 'market_tip' | 'vespera_chain' | 'archivist_scan';
}

export const NPCS: NpcDef[] = [
  {
    id: 'npc_vance',
    name: 'Dockmaster Vance',
    role: 'Union Quay Foreman',
    faction: 'dock_union',
    city: 'Stella Beach',
    x: 4.5,
    y: 12.15,
    z: 0,
    facing: Math.PI * 0.15,
    coatColor: '#254c5c',
    accentColor: '#f5b942',
    hatStyle: 'cap',
    greeting: 'Salt eats steel faster than the Directorate eats wages. Keep your tires out of the tug slips and pull weight for the Union—we pay in clean creds.',
    rumor: 'Crane boom overhead is rusted half-shut over an old pre-collapse Gyro Coil. Follow the cable up the dock stairs and throw the breaker.',
    offerJobId: 'job_salvage_buoy',
    specialAction: 'dock_favor'
  },
  {
    id: 'npc_lin',
    name: 'Mama Lin',
    role: 'Stacks Burner-Bar Boss',
    faction: 'dock_union',
    city: 'Stella Beach',
    x: 3.6,
    y: 6.4,
    z: 0,
    facing: 0.4,
    coatColor: '#7a2c24',
    accentColor: '#ffcf6b',
    hatStyle: 'hood',
    greeting: 'Sit down or move along—broth is hot, rain is cold, and my dockside buyers hate lukewarm noodles. You got legs? Earn a quick tip.',
    rumor: 'That dead cargo lift east of Sleep Pods still has juice in the wall trunk. Follow the orange conduit to the junction box and route it right.',
    offerJobId: 'job_hot_ramen',
    specialAction: 'noodle_boost'
  },
  {
    id: 'npc_nyx',
    name: 'Archivist Nyx',
    role: 'Hollow Archivist Signal-Hunter',
    faction: 'archivist_order',
    city: 'Stella Beach',
    x: 3.45,
    y: 4.35,
    z: 0,
    facing: 0.25,
    coatColor: '#291f38',
    accentColor: '#c78cff',
    hatStyle: 'archivist',
    greeting: 'Static beneath the concrete... you hear it too, courier? The Directorate sells Founders tech as trinkets. Bring your relic telemetry to the Hollow Archivists instead.',
    rumor: 'Power the Sleep Pods lift to reach the tier-2 roof—an Archivist Cipher Key is still pinging up there. And Vespera Flight Control is sitting on a Star-Chart Core.',
    offerJobId: 'job_archivist_signal',
    specialAction: 'archivist_scan'
  },
  {
    id: 'npc_kestrel',
    name: 'Kestrel',
    role: 'Crossroads Syndicate Fixer',
    faction: 'stacks_syndicate',
    city: 'Stella Beach',
    x: 10.4,
    y: 9.25,
    z: 0,
    facing: -0.5,
    coatColor: '#362638',
    accentColor: '#f5a623',
    hatStyle: 'hood',
    greeting: 'Clean freight keeps the lights on; dirty runs buy ships. Just remember—slicing Directorate grids or moving ghost chips will piss off the Bluffs.',
    rumor: 'Trace the live red cable in Crossroads South Alley (x:13, y:12) to my security latch. Crack the relays and step down into the Fixer Vault for a Signal Scrambler.',
    offerJobId: 'job_smuggle_bluffs',
    specialAction: 'vault_tip'
  },
  {
    id: 'npc_hale',
    name: 'Officer Hale',
    role: 'Directorate Gate Enforcer',
    faction: 'bluffs_guild',
    city: 'Stella Beach',
    x: 12.6,
    y: 5.55,
    z: 0,
    facing: 0.1,
    coatColor: '#223040',
    accentColor: '#5ceef7',
    hatStyle: 'visor',
    greeting: 'Papers, Aero Hover Car registration, or Directorate Trusted clearance. No exceptions—unless you want to grease a quiet transit permit right now.',
    rumor: 'Syndicate rats keep eyeballing our relay box down near Crossroads. Somebody routes that junction and the whole laser fence drops—and I get blamed.',
    specialAction: 'checkpoint_pass'
  },
  {
    id: 'npc_aurelia',
    name: 'Broker Aurelia',
    role: 'Directorate Exchange Factor',
    faction: 'bluffs_guild',
    city: 'Stella Beach',
    x: 19.2,
    y: 2.6,
    z: 0,
    facing: 0.35,
    coatColor: '#dce6f0',
    accentColor: '#5ceef7',
    hatStyle: 'slick',
    greeting: 'Try not to drip harbor oil on the travertine. If you can haul Directorate optics without scratching the crate—or fence rare relics our way—we can do business.',
    rumor: 'Security sweep missed a Founders Transit Seal up on the Bluffs garden terrace. Worth a small fortune to either us or those hooded Archivist zealots.',
    offerJobId: 'job_fragile_optics',
    specialAction: 'market_tip'
  },
  {
    id: 'npc_solis',
    name: 'Harbormaster Solis',
    role: 'Vespera Customs Director',
    faction: 'bluffs_guild',
    city: 'Vespera Beach',
    x: 61.2,
    y: 9.4,
    z: 0,
    facing: -0.3,
    coatColor: '#264256',
    accentColor: '#72f0ff',
    hatStyle: 'beret',
    greeting: 'Made it across the Viaduct without losing your chassis? Good. Vespera Spaceport runs on tight launch windows—take our 3-stop chain if you have the speed.',
    rumor: 'Check the mid-bay Viaduct overlook if you need extra thrust—a Driftwood Nav Buoy Core has been pulsing out there since the last storm.',
    offerJobId: 'job_courier_chain',
    specialAction: 'vespera_chain'
  }
];

export interface WiringPanelDef {
  id: 'panel_checkpoint_relay' | 'panel_rooftop_lift' | 'panel_black_market';
  name: string;
  city: string;
  x: number;
  y: number;
  z: number;
  /** Physical 3D wire waypoints from the junction panel to its controlled mechanism */
  wirePath: Array<{ x: number; y: number; z?: number }>;
  unlockDesc: string;
  factionReward: FactionId;
  repGain: number;
  rivalFaction?: FactionId;
  rivalRepDelta?: number;
  /** Target states for the 4 relay nodes in the power-routing circuit puzzle */
  targetPattern: [boolean, boolean, boolean, boolean];
  /** Hint shown in the wiring schematic */
  schematicHint: string;
}

export const WIRING_PANELS: WiringPanelDef[] = [
  {
    id: 'panel_checkpoint_relay',
    name: 'Checkpoint Laser Relay Box',
    city: 'Stella Beach',
    x: 10.6,
    y: 7.4,
    z: 0,
    wirePath: [
      { x: 10.6, y: 7.4 },
      { x: 10.6, y: 5.5 },
      { x: 11.8, y: 5.5 }
    ],
    unlockDesc: 'Drops the Bluffs Checkpoint laser fence & kills contraband scanners! (+15 Fixer Synd., -8 Directorate)',
    factionReward: 'stacks_syndicate',
    repGain: 15,
    rivalFaction: 'bluffs_guild',
    rivalRepDelta: -8,
    targetPattern: [true, false, true, true],
    schematicHint: 'Route 120V through Bus A (ON), isolate Shunt B (OFF), and bridge Relays C & D (ON) to trip the laser fence.'
  },
  {
    id: 'panel_rooftop_lift',
    name: 'Sleep Pods Rooftop Lift Junction',
    city: 'Stella Beach',
    x: 7.35,
    y: 4.35,
    z: 0,
    wirePath: [
      { x: 7.35, y: 4.35 },
      { x: 7.35, y: 5.5 },
      { x: 6.5, y: 5.5 }
    ],
    unlockDesc: 'Energizes the Sleep Pods Hydraulic Rooftop Lift (Z=0 ↔ Z=2) straight to the Archivist rooftop!',
    factionReward: 'dock_union',
    repGain: 12,
    targetPattern: [true, true, false, true],
    schematicHint: 'Engage Motor Coils A & B (ON), bleed Brake Valve C (OFF), and lock Safeties D (ON) to power the lift.'
  },
  {
    id: 'panel_black_market',
    name: 'Crossroads Alley Security Latch',
    city: 'Stella Beach',
    x: 13.85,
    y: 12.4,
    z: 0,
    wirePath: [
      { x: 13.85, y: 12.4 },
      { x: 13.5, y: 12.4 },
      { x: 13.5, y: 12.85 }
    ],
    unlockDesc: 'Unbolts the secret Underground Fixer Vault hatch in Crossroads South Alley! (+18 Fixer Synd., -5 Directorate)',
    factionReward: 'stacks_syndicate',
    repGain: 18,
    rivalFaction: 'bluffs_guild',
    rivalRepDelta: -5,
    targetPattern: [false, true, true, false],
    schematicHint: 'Kill Outer Pins A & D (OFF) while energizing Cipher Core B & C (ON) to unbolt the Fixer Vault.'
  }
];

export interface RooftopLiftDef {
  id: string;
  panelId: WiringPanelDef['id'];
  x: number;
  y: number;
  zLow: number;
  zHigh: number;
  name: string;
}

export const ROOFTOP_LIFT: RooftopLiftDef = {
  id: 'lift_sleep_pods',
  panelId: 'panel_rooftop_lift',
  x: 6.5,
  y: 5.5,
  zLow: 0,
  zHigh: 2,
  name: 'Sleep Pods Hydraulic Rooftop Lift'
};




// ============================================================================
// MILESTONE 3.5 — TURN-BASED SPECTACLE COMBAT: WEAPONS, MOVES, BLUEPRINTS & BOOKS
// ============================================================================

export type WeaponCategory = 'projectile' | 'energy' | 'particle';

export type WeaponId =
  | 'slug_pistol'
  | 'flechette_smg'
  | 'gauss_rifle'
  | 'rail_cannon'
  | 'pulse_pistol'
  | 'arc_carbine'
  | 'prism_laser'
  | 'plasma_repeater'
  | 'ion_scatter'
  | 'cryo_emitter'
  | 'graviton_rifle'
  | 'aether_annihilator';

export type WeaponFxStyle =
  | 'slug'
  | 'flechette'
  | 'gauss'
  | 'rail'
  | 'pulse'
  | 'arc'
  | 'laser'
  | 'plasma'
  | 'ion'
  | 'cryo'
  | 'graviton'
  | 'aether';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: WeaponCategory;
  fxStyle: WeaponFxStyle;
  cost: number;
  damage: number;
  hits: number;
  focusCost: number;
  special?: 'pierce' | 'shred' | 'stun' | 'burn' | 'vortex';
  specialLabel: string;
  color: string;
  accent: string;
  /** Mineral recipe to craft at Tidewater Forge & Weapon Workshop */
  craftOres: Partial<Record<OreDef['id'], number>>;
  craftCr: number;
  blueprintId?: string;
  desc: string;
}

export const WEAPONS: WeaponDef[] = [
  // --- PROJECTILE WEAPONS ---
  {
    id: 'slug_pistol',
    name: 'K-9 Ballistic Slug Pistol',
    category: 'projectile',
    fxStyle: 'slug',
    cost: 0,
    damage: 22,
    hits: 1,
    focusCost: 0,
    specialLabel: 'Reliable ballistic round',
    color: '#ffb454',
    accent: '#fff2cc',
    craftOres: {},
    craftCr: 0,
    desc: 'Heavy-bore street revolver firing incandescent kinetic slugs.'
  },
  {
    id: 'flechette_smg',
    name: 'Quarry Flechette Shredder',
    category: 'projectile',
    fxStyle: 'flechette',
    cost: 280,
    damage: 11,
    hits: 3,
    focusCost: 10,
    special: 'pierce',
    specialLabel: '3-hit armor-piercing volley',
    color: '#ff8b42',
    accent: '#ffe4a8',
    craftOres: { ferrite: 3 },
    craftCr: 120,
    desc: 'Rapid-fire tungsten needle storm forged from Stella Quarry ferrite.'
  },
  {
    id: 'gauss_rifle',
    name: 'Vespera Mag-Gauss Rifle',
    category: 'projectile',
    fxStyle: 'gauss',
    cost: 520,
    damage: 42,
    hits: 1,
    focusCost: 18,
    special: 'pierce',
    specialLabel: 'Hyper-velocity armor pierce',
    color: '#6ff7ff',
    accent: '#ffffff',
    craftOres: { ferrite: 3, cobalt: 2 },
    craftCr: 210,
    blueprintId: 'bp_gauss',
    desc: 'Electromagnetic coil sniper that punches straight through heavy shields.'
  },
  {
    id: 'rail_cannon',
    name: 'Heavy Rail-Driver Cannon',
    category: 'projectile',
    fxStyle: 'rail',
    cost: 860,
    damage: 64,
    hits: 1,
    focusCost: 28,
    special: 'stun',
    specialLabel: 'Massive shockwave + Stun',
    color: '#ffcf5c',
    accent: '#ff6438',
    craftOres: { ferrite: 4, cobalt: 3, cryo: 2 },
    craftCr: 340,
    blueprintId: 'bp_rail',
    desc: 'Industrial ship-grade railgun that rips shockwaves across the arena.'
  },

  // --- ENERGY WEAPONS ---
  {
    id: 'pulse_pistol',
    name: 'K-9 Ion Pulse Sidearm',
    category: 'energy',
    fxStyle: 'pulse',
    cost: 0,
    damage: 20,
    hits: 1,
    focusCost: 0,
    special: 'shred',
    specialLabel: '+40% bonus vs. Shields',
    color: '#5ceef7',
    accent: '#c2fbff',
    craftOres: {},
    craftCr: 0,
    desc: 'Standard courier sidearm pulsing crisp cyan ion bolts.'
  },
  {
    id: 'arc_carbine',
    name: 'Tidewater Twin-Arc Carbine',
    category: 'energy',
    fxStyle: 'arc',
    cost: 340,
    damage: 17,
    hits: 2,
    focusCost: 12,
    special: 'shred',
    specialLabel: 'Twin lightning bolts · Shield Shred',
    color: '#6effd2',
    accent: '#5ceef7',
    craftOres: { cobalt: 3 },
    craftCr: 150,
    desc: 'Jury-rigged twin arc coils that chain crackling electricity into drones.'
  },
  {
    id: 'prism_laser',
    name: 'Bluffs Prism Beam Laser',
    category: 'energy',
    fxStyle: 'laser',
    cost: 610,
    damage: 46,
    hits: 1,
    focusCost: 20,
    special: 'burn',
    specialLabel: 'Sustained laser beam + Scorch',
    color: '#ff52a8',
    accent: '#ffd1f0',
    craftOres: { cobalt: 3, cryo: 2 },
    craftCr: 260,
    blueprintId: 'bp_prism',
    desc: 'Affluent Bluffs optical lens array focusing a blinding continuous beam.'
  },
  {
    id: 'plasma_repeater',
    name: 'Solar Plasma Lance',
    category: 'energy',
    fxStyle: 'plasma',
    cost: 920,
    damage: 62,
    hits: 1,
    focusCost: 26,
    special: 'burn',
    specialLabel: 'Superheated plasma + Heavy Burn',
    color: '#ff942e',
    accent: '#fff08a',
    craftOres: { cobalt: 2, cryo: 2, aether: 1 },
    craftCr: 380,
    blueprintId: 'bp_plasma',
    desc: 'Overclocked magnetic lance discharging miniature solar flares.'
  },

  // --- PARTICLE WEAPONS ---
  {
    id: 'ion_scatter',
    name: 'Ion Scatter-Blaster',
    category: 'particle',
    fxStyle: 'ion',
    cost: 360,
    damage: 14,
    hits: 3,
    focusCost: 14,
    special: 'shred',
    specialLabel: '3-orb ionized particle burst',
    color: '#46c8ff',
    accent: '#b8f4ff',
    craftOres: { ferrite: 2, cobalt: 2 },
    craftCr: 160,
    desc: 'Fires unstable cascades of ionized particles that fry enemy shields.'
  },
  {
    id: 'cryo_emitter',
    name: 'Cryo-Flux Particle Emitter',
    category: 'particle',
    fxStyle: 'cryo',
    cost: 640,
    damage: 38,
    hits: 1,
    focusCost: 20,
    special: 'stun',
    specialLabel: 'Sub-zero particle wave + Freeze Stun',
    color: '#6df5d8',
    accent: '#e0fff9',
    craftOres: { cryo: 3, cobalt: 1 },
    craftCr: 250,
    blueprintId: 'bp_cryo',
    desc: 'Projects a glittering blizzard of Cryo-Quartz particles that locks joints solid.'
  },
  {
    id: 'graviton_rifle',
    name: 'Graviton Singularity Rifle',
    category: 'particle',
    fxStyle: 'graviton',
    cost: 980,
    damage: 58,
    hits: 1,
    focusCost: 28,
    special: 'vortex',
    specialLabel: 'Imploding gravity vortex + Armor Crush',
    color: '#b56bff',
    accent: '#f0d6ff',
    craftOres: { cobalt: 3, cryo: 2, aether: 2 },
    craftCr: 420,
    blueprintId: 'bp_graviton',
    desc: 'Collapses dark-violet graviton particles into a roaring micro-singularity.'
  },
  {
    id: 'aether_annihilator',
    name: 'Founders Aether Annihilator',
    category: 'particle',
    fxStyle: 'aether',
    cost: 1450,
    damage: 78,
    hits: 1,
    focusCost: 35,
    special: 'vortex',
    specialLabel: 'Reality-shattering Aether Nova',
    color: '#f7cf63',
    accent: '#c78cff',
    craftOres: { cryo: 2, aether: 3 },
    craftCr: 550,
    blueprintId: 'bp_aether',
    desc: 'Pre-collapse Archivist particle cannon that detonates radiant starlight.'
  }
];

export interface BlueprintDef {
  id: string;
  name: string;
  weaponId: WeaponId;
  x?: number;
  y?: number;
  z?: number;
  desc: string;
}

export const BLUEPRINTS: BlueprintDef[] = [
  { id: 'bp_gauss', name: 'Blueprint: Mag-Gauss Rifle', weaponId: 'gauss_rifle', x: 20.5, y: 12.2, z: 0, desc: 'Found in Stella Quarry or Tidewater Ink Bookstore.' },
  { id: 'bp_prism', name: 'Blueprint: Bluffs Prism Laser', weaponId: 'prism_laser', x: 19.5, y: 5.4, z: 1, desc: 'Found on Bluffs Skywalk or Tidewater Ink Bookstore.' },
  { id: 'bp_cryo', name: 'Blueprint: Cryo-Flux Emitter', weaponId: 'cryo_emitter', x: 35.5, y: 11.4, z: 0, desc: 'Found along the Coastal Viaduct or Vespera Athenaeum.' },
  { id: 'bp_rail', name: 'Blueprint: Rail-Driver Cannon', weaponId: 'rail_cannon', desc: 'Rare engineering schematics stocked at Vespera Grand Athenaeum.' },
  { id: 'bp_plasma', name: 'Blueprint: Solar Plasma Lance', weaponId: 'plasma_repeater', x: 63.2, y: 4.5, z: 0, desc: 'Found near Vespera Promenade or Vespera Athenaeum.' },
  { id: 'bp_graviton', name: 'Blueprint: Graviton Singularity Rifle', weaponId: 'graviton_rifle', desc: 'Advanced particle blueprints at Vespera Athenaeum & Fixer Vault.' },
  { id: 'bp_aether', name: 'Blueprint: Founders Aether Annihilator', weaponId: 'aether_annihilator', desc: 'Forbidden Founders particle schematics at Vespera Athenaeum.' }
];

export type MoveCategory = 'martial_arts' | 'sword_style';

export type MoveFxStyle =
  | 'jab_flurry'
  | 'iron_palm'
  | 'cyclone_kick'
  | 'shatter_elbow'
  | 'dragon_upper'
  | 'hundred_fist'
  | 'void_counter'
  | 'seismic_slam'
  | 'vibro_slash'
  | 'iaijutsu_draw'
  | 'twin_moon'
  | 'saber_thrust'
  | 'crimson_cleave'
  | 'arc_sever'
  | 'tempest_petals'
  | 'aether_rift';

export interface CombatMoveDef {
  id: string;
  name: string;
  category: MoveCategory;
  styleName: string;
  fxStyle: MoveFxStyle;
  damage: number;
  hits: number;
  focusCost: number;
  special?: 'pierce' | 'shred' | 'stun' | 'burn' | 'guard_up' | 'crit';
  specialLabel: string;
  color: string;
  accent: string;
  source: 'starter' | 'dojo' | 'book';
  dojoCost?: number;
  desc: string;
}

export const COMBAT_MOVES: CombatMoveDef[] = [
  // --- MARTIAL ARTS (8 MOVES ACROSS STYLES) ---
  {
    id: 'ma_street_jab',
    name: 'Street Jab Combo',
    category: 'martial_arts',
    styleName: 'Tidewater Boxing',
    fxStyle: 'jab_flurry',
    damage: 11,
    hits: 2,
    focusCost: 0,
    specialLabel: 'Fast 2-hit opener (+10 Focus)',
    color: '#f5ca64',
    accent: '#ffffff',
    source: 'starter',
    desc: 'Crisp dockside boxing left-right combination that builds combat focus.'
  },
  {
    id: 'ma_iron_palm',
    name: 'Iron Palm Breaker',
    category: 'martial_arts',
    styleName: 'Iron-Palm Kung Fu',
    fxStyle: 'iron_palm',
    damage: 34,
    hits: 1,
    focusCost: 14,
    special: 'shred',
    specialLabel: 'Shockwave impact · Crushes Shields',
    color: '#ff9642',
    accent: '#ffe79c',
    source: 'dojo',
    dojoCost: 140,
    desc: 'Concentrated palm thrust releasing a booming ring of kinetic force.'
  },
  {
    id: 'ma_cyclone_kick',
    name: 'Cyclone Heel Kick',
    category: 'martial_arts',
    styleName: 'Zero-G Muay Thai',
    fxStyle: 'cyclone_kick',
    damage: 38,
    hits: 1,
    focusCost: 16,
    special: 'crit',
    specialLabel: 'High crit aerial spinning strike',
    color: '#5ceef7',
    accent: '#c2fbff',
    source: 'dojo',
    dojoCost: 190,
    desc: 'Acrobatic mid-air heel sweep trailing twin cyan wind ribbons.'
  },
  {
    id: 'ma_shatter_elbow',
    name: 'Shatter-Point Elbow',
    category: 'martial_arts',
    styleName: 'Cyber-Jujutsu',
    fxStyle: 'shatter_elbow',
    damage: 36,
    hits: 1,
    focusCost: 18,
    special: 'stun',
    specialLabel: 'Armor-piercing nerve stun',
    color: '#7dffb2',
    accent: '#ffffff',
    source: 'book',
    desc: 'Pinpoint joint-lock elbow drop that short-circuits organic & synth foes.'
  },
  {
    id: 'ma_dragon_upper',
    name: 'Dragon-Rise Uppercut',
    category: 'martial_arts',
    styleName: 'Solar-Fist Kenpo',
    fxStyle: 'dragon_upper',
    damage: 48,
    hits: 1,
    focusCost: 22,
    special: 'burn',
    specialLabel: 'Blazing skyward spiral + Burn',
    color: '#ff5c38',
    accent: '#ffea75',
    source: 'book',
    desc: 'Explosive rising uppercut wrapped in roaring solar-amber embers.'
  },
  {
    id: 'ma_hundred_fist',
    name: 'Hundred-Fist Flurry',
    category: 'martial_arts',
    styleName: 'Iron-Palm Mastery',
    fxStyle: 'hundred_fist',
    damage: 12,
    hits: 5,
    focusCost: 26,
    special: 'pierce',
    specialLabel: '5-hit afterimage barrage',
    color: '#ffcf5c',
    accent: '#5ceef7',
    source: 'dojo',
    dojoCost: 340,
    desc: 'Unleashes a blinding blur of glowing phantom fists across the target.'
  },
  {
    id: 'ma_void_counter',
    name: 'Void-Step Chi Riposte',
    category: 'martial_arts',
    styleName: 'Hollow Archivist Art',
    fxStyle: 'void_counter',
    damage: 54,
    hits: 1,
    focusCost: 26,
    special: 'guard_up',
    specialLabel: 'Violet chi burst + Boosts Shield',
    color: '#c78cff',
    accent: '#6ff7ff',
    source: 'book',
    desc: 'Phase-steps behind the opponent with a resonant violet energy strike.'
  },
  {
    id: 'ma_seismic_slam',
    name: 'Seismic Drop-Slam',
    category: 'martial_arts',
    styleName: 'Heavy Grappler Style',
    fxStyle: 'seismic_slam',
    damage: 62,
    hits: 1,
    focusCost: 30,
    special: 'stun',
    specialLabel: 'Arena-shaking impact + Stun',
    color: '#ff7733',
    accent: '#ffe082',
    source: 'book',
    desc: 'Leaping meteoric slam that fractures the arena deck in glowing shockwaves.'
  },

  // --- SWORD FIGHTING STYLES (8 MOVES ACROSS STYLES) ---
  {
    id: 'sw_vibro_slash',
    name: 'Vibro-Edge Slash',
    category: 'sword_style',
    styleName: 'Street Bladework',
    fxStyle: 'vibro_slash',
    damage: 24,
    hits: 1,
    focusCost: 0,
    specialLabel: 'Clean neon blade cut (+8 Focus)',
    color: '#5ceef7',
    accent: '#ffffff',
    source: 'starter',
    desc: 'Swift diagonal draw-cut with a humming high-frequency vibro-blade.'
  },
  {
    id: 'sw_iaijutsu_draw',
    name: 'Iaijutsu Flash-Draw',
    category: 'sword_style',
    styleName: 'Iaijutsu Quick-Draw',
    fxStyle: 'iaijutsu_draw',
    damage: 44,
    hits: 1,
    focusCost: 18,
    special: 'crit',
    specialLabel: 'Blink-dash instant white-gold cut',
    color: '#fff4b8',
    accent: '#5ceef7',
    source: 'dojo',
    dojoCost: 210,
    desc: 'Vanish in a flash of light and cleave straight through the target in one blink.'
  },
  {
    id: 'sw_twin_moon',
    name: 'Twin-Moon Cross Slash',
    category: 'sword_style',
    styleName: 'Dual-Arc Kenjutsu',
    fxStyle: 'twin_moon',
    damage: 21,
    hits: 2,
    focusCost: 16,
    special: 'shred',
    specialLabel: 'Double X-crescent energy waves',
    color: '#6df5d8',
    accent: '#5ceef7',
    source: 'dojo',
    dojoCost: 180,
    desc: 'Carves a blazing twin-crescent X-slash that tears open shields.'
  },
  {
    id: 'sw_vespera_riposte',
    name: 'Vespera Saber Thrust',
    category: 'sword_style',
    styleName: 'Bluffs Fencing',
    fxStyle: 'saber_thrust',
    damage: 40,
    hits: 1,
    focusCost: 16,
    special: 'pierce',
    specialLabel: 'Pinpoint high-crit armor pierce',
    color: '#a8e6ff',
    accent: '#ffffff',
    source: 'book',
    desc: 'Aristocratic Bluffs fencing lunge driving a lance of pure silver light.'
  },
  {
    id: 'sw_crimson_cleave',
    name: 'Crimson Horizon Cleave',
    category: 'sword_style',
    styleName: 'Heavy Vibro-Cleaver',
    fxStyle: 'crimson_cleave',
    damage: 54,
    hits: 1,
    focusCost: 24,
    special: 'burn',
    specialLabel: 'Giant blazing arc + Burn',
    color: '#ff3b5c',
    accent: '#ffcf5c',
    source: 'book',
    desc: 'Colossal two-handed thermal edge sweep painting the arena in molten sparks.'
  },
  {
    id: 'sw_arc_sever',
    name: 'Arc-Conduit Sever',
    category: 'sword_style',
    styleName: 'Cyber-Kenjutsu Mastery',
    fxStyle: 'arc_sever',
    damage: 52,
    hits: 1,
    focusCost: 24,
    special: 'stun',
    specialLabel: 'Electrified blade · Stuns Drones',
    color: '#4deeff',
    accent: '#ffea75',
    source: 'dojo',
    dojoCost: 360,
    desc: 'Supercharges the blade with high-voltage arcs that short-circuit mech cores.'
  },
  {
    id: 'sw_tempest_petals',
    name: 'Tempest Petal Dance',
    category: 'sword_style',
    styleName: 'Wind-Blade Style',
    fxStyle: 'tempest_petals',
    damage: 16,
    hits: 4,
    focusCost: 28,
    special: 'crit',
    specialLabel: '4-hit swirling razor vortex',
    color: '#ff85d0',
    accent: '#6ff7ff',
    source: 'book',
    desc: 'Whirlwind 4-slash dance leaving glowing neon petals spinning in mid-air.'
  },
  {
    id: 'sw_aether_rift',
    name: 'Aether-Rift Judgement',
    category: 'sword_style',
    styleName: 'Founders Resonance Blade',
    fxStyle: 'aether_rift',
    damage: 76,
    hits: 1,
    focusCost: 35,
    special: 'pierce',
    specialLabel: 'Tears a radiant spatial rift',
    color: '#c78cff',
    accent: '#f7cf63',
    source: 'book',
    desc: 'Ultimate sword art slicing open a dazzling violet-gold rift across the battlefield.'
  }
];

export interface BookDef {
  id: string;
  title: string;
  author: string;
  store: 'stella_bookstore' | 'vespera_bookstore';
  cost: number;
  teachesMoveId?: string;
  teachesBlueprintId?: string;
  categoryLabel: string;
  excerpt: string;
}

export const BOOKS: BookDef[] = [
  // --- STELLA BEACH: TIDEWATER INK & MANUALS ---
  {
    id: 'book_jujutsu',
    title: 'Grease & Nerve: Street Cyber-Jujutsu',
    author: 'R. Vance-Kuroda',
    store: 'stella_bookstore',
    cost: 165,
    teachesMoveId: 'ma_shatter_elbow',
    categoryLabel: 'Martial Arts Manual',
    excerpt: '“Every servo has a blind joint, every mercenary drops their guard on the second breath. Drive the elbow straight through the seam.”'
  },
  {
    id: 'book_solar_kenpo',
    title: 'Rising Ember: Solar-Fist Kenpo',
    author: 'Master H. Sato',
    store: 'stella_bookstore',
    cost: 220,
    teachesMoveId: 'ma_dragon_upper',
    categoryLabel: 'Martial Arts Manual',
    excerpt: '“Anchor the heel into wet steel, twist the hips like a turbine spooling up, and carry the sky upward on your knuckles.”'
  },
  {
    id: 'book_fencing',
    title: 'The Alabaster Line: Bluffs Saber Fencing',
    author: 'Duelist C. Valen',
    store: 'stella_bookstore',
    cost: 195,
    teachesMoveId: 'sw_vespera_riposte',
    categoryLabel: 'Sword Style Treatise',
    excerpt: '“Why swing wide when a millimeter of vibranium-tip light finds the gap between armor plates in half a heartbeat?”'
  },
  {
    id: 'book_cleaver',
    title: 'Foundry Edge: Heavy Vibro-Cleaver Forms',
    author: 'K. Drax',
    store: 'stella_bookstore',
    cost: 260,
    teachesMoveId: 'sw_crimson_cleave',
    categoryLabel: 'Sword Style Treatise',
    excerpt: '“Let the oscillator scream red-hot before you step in—momentum does the cutting, gravity finishes the fight.”'
  },
  {
    id: 'book_bp_gauss',
    title: 'Coil & Barrel: Mag-Gauss Field Schematics',
    author: 'Tidewater Arms Press',
    store: 'stella_bookstore',
    cost: 210,
    teachesBlueprintId: 'bp_gauss',
    categoryLabel: 'Weapon Blueprint',
    excerpt: '“Wrap four cobalt windings in staggered phase over a ferrite rail; test outside unless you enjoy replacing your ceiling.”'
  },
  {
    id: 'book_bp_prism',
    title: 'Optics of the Bluffs: Prism Laser Compendium',
    author: 'Dr. M. Orlov',
    store: 'stella_bookstore',
    cost: 245,
    teachesBlueprintId: 'bp_prism',
    categoryLabel: 'Weapon Blueprint',
    excerpt: '“Cool the sapphire focusing array with Cryo-Quartz dust and the beam holds coherence across an entire city block.”'
  },

  // --- VESPERA BEACH: VESPERA GRAND ATHENAEUM ---
  {
    id: 'book_void_chi',
    title: 'Echoes of the Quiet: Hollow Archivist Chi',
    author: 'Archivist Nyx (Annotated)',
    store: 'vespera_bookstore',
    cost: 310,
    teachesMoveId: 'ma_void_counter',
    categoryLabel: 'Martial Arts Manual',
    excerpt: '“Do not meet force with steel. Step sideways into the static between heartbeats and return their own momentum tenfold.”'
  },
  {
    id: 'book_seismic',
    title: 'Gravity Well: Heavy Orbital Grappling',
    author: 'Capt. T. Orson',
    store: 'vespera_bookstore',
    cost: 340,
    teachesMoveId: 'ma_seismic_slam',
    categoryLabel: 'Martial Arts Manual',
    excerpt: '“On high-G pads, your own mass is a siege hammer. Drop straight down and let the deck plate rattle their optics loose.”'
  },
  {
    id: 'book_petals',
    title: 'Four Winds of Vespera: Petal-Blade Kata',
    author: 'Lady S. Arashi',
    store: 'vespera_bookstore',
    cost: 360,
    teachesMoveId: 'sw_tempest_petals',
    categoryLabel: 'Sword Style Treatise',
    excerpt: '“Four cuts before the first spark touches the marble—spin with the harbor wind until the blade becomes a storm.”'
  },
  {
    id: 'book_aether_rift',
    title: 'Codex of the Severed Horizon',
    author: 'Pre-Collapse Founders Archive',
    store: 'vespera_bookstore',
    cost: 490,
    teachesMoveId: 'sw_aether_rift',
    categoryLabel: 'Rare Sword Treatise',
    excerpt: '“Resonate the edge to the Aether frequency. The blade does not cut armor—it parts the space holding armor together.”'
  },
  {
    id: 'book_bp_rail_cryo',
    title: 'Orbital Ordnance: Rail-Driver & Cryo Schematics',
    author: 'Vespera Shipyard Guild',
    store: 'vespera_bookstore',
    cost: 320,
    teachesBlueprintId: 'bp_rail',
    categoryLabel: 'Weapon Blueprint',
    excerpt: '“Capacitor discharge diagrams for heavy kinetic rail-drivers—recommended for clearing Viaduct pursuit interceptors.”'
  },
  {
    id: 'book_bp_graviton',
    title: 'Sub-Atomic Arms: Graviton & Aether Theory',
    author: 'Archivist Council',
    store: 'vespera_bookstore',
    cost: 440,
    teachesBlueprintId: 'bp_graviton',
    categoryLabel: 'Rare Particle Blueprint',
    excerpt: '“Suspend an Aether shard inside twin Cryo rings to fold local gravity into a weaponized singularity emitter.”'
  },
  {
    id: 'book_bp_aether',
    title: 'The Founders Annihilator Folio',
    author: 'Vault Zero Recovery',
    store: 'vespera_bookstore',
    cost: 580,
    teachesBlueprintId: 'bp_aether',
    categoryLabel: 'Mythic Particle Blueprint',
    excerpt: '“Complete harmonic lattice for the Founders Aether Annihilator—handle with extreme reverence at the Weapon Workshop.”'
  }
];

export type EnemyKind = 'scrap_raider' | 'syndicate_enforcer' | 'directorate_drone' | 'pursuit_interceptor';

export interface EnemySpawnDef {
  id: string;
  kind: EnemyKind;
  name: string;
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
  patrolMinY: number;
  patrolMaxY: number;
  maxHp: number;
  maxShield: number;
  damage: number;
  speed: number;
  aggroRange: number;
  rewardCr: number;
  factionOnKill?: FactionId;
  repOnKill?: number;
  /** If true, only turns hostile when player is smuggling, hostile with Directorate, or shoots first */
  lawEnforcement?: boolean;
}

export const ENEMY_SPAWNS: EnemySpawnDef[] = [
  {
    id: 'raider_dock_east',
    kind: 'scrap_raider',
    name: 'Dockside Scrap-Raider',
    x: 8.6,
    y: 13.6,
    patrolMinX: 6.8,
    patrolMaxX: 10.2,
    patrolMinY: 12.8,
    patrolMaxY: 14.8,
    maxHp: 62,
    maxShield: 0,
    damage: 9,
    speed: 2.3,
    aggroRange: 5.4,
    rewardCr: 45,
    factionOnKill: 'dock_union',
    repOnKill: 4
  },
  {
    id: 'raider_quarry_road',
    kind: 'scrap_raider',
    name: 'Quarry Ambush Raider',
    x: 17.6,
    y: 12.2,
    patrolMinX: 16.4,
    patrolMaxX: 20.4,
    patrolMinY: 10.6,
    patrolMaxY: 13.8,
    maxHp: 68,
    maxShield: 15,
    damage: 10,
    speed: 2.4,
    aggroRange: 5.8,
    rewardCr: 55,
    factionOnKill: 'dock_union',
    repOnKill: 5
  },
  {
    id: 'enforcer_south_alley',
    kind: 'syndicate_enforcer',
    name: 'Rogue Turf Enforcer',
    x: 14.8,
    y: 14.2,
    patrolMinX: 13.2,
    patrolMaxX: 15.6,
    patrolMinY: 13.2,
    patrolMaxY: 15.2,
    maxHp: 85,
    maxShield: 25,
    damage: 12,
    speed: 2.5,
    aggroRange: 5.2,
    rewardCr: 70,
    factionOnKill: 'dock_union',
    repOnKill: 5
  },
  {
    id: 'drone_checkpoint',
    kind: 'directorate_drone',
    name: 'Directorate Patrol Drone',
    x: 14.2,
    y: 4.5,
    patrolMinX: 12.6,
    patrolMaxX: 17.2,
    patrolMinY: 3.4,
    patrolMaxY: 5.6,
    maxHp: 56,
    maxShield: 35,
    damage: 11,
    speed: 3.2,
    aggroRange: 6.4,
    rewardCr: 65,
    factionOnKill: 'stacks_syndicate',
    repOnKill: 5,
    lawEnforcement: true
  },
  {
    id: 'interceptor_viaduct_west',
    kind: 'pursuit_interceptor',
    name: 'Viaduct Pursuit Interceptor',
    x: 31.0,
    y: 11.4,
    patrolMinX: 25.0,
    patrolMaxX: 40.0,
    patrolMinY: 10.2,
    patrolMaxY: 11.6,
    maxHp: 110,
    maxShield: 45,
    damage: 14,
    speed: 5.4,
    aggroRange: 9.5,
    rewardCr: 135,
    factionOnKill: 'stacks_syndicate',
    repOnKill: 7
  },
  {
    id: 'interceptor_viaduct_east',
    kind: 'pursuit_interceptor',
    name: 'Viaduct Heavy Enforcer',
    x: 47.0,
    y: 10.4,
    patrolMinX: 39.0,
    patrolMaxX: 55.0,
    patrolMinY: 10.2,
    patrolMaxY: 11.6,
    maxHp: 125,
    maxShield: 55,
    damage: 15,
    speed: 5.8,
    aggroRange: 9.8,
    rewardCr: 155,
    factionOnKill: 'stacks_syndicate',
    repOnKill: 8
  }
];
