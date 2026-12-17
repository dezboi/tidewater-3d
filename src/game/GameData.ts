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
  | 'black_market';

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
  { id: 'sleep_pod', name: 'Starter Sleep Pod #04', city: 'Stella Beach', x: 5.5, y: 3.15, z: 0, theme: 'slums' },
  { id: 'noodle_diner', name: 'Stacks Noodle Diner', city: 'Stella Beach', x: 2.5, y: 6.15, z: 0, theme: 'slums' },
  { id: 'bluffs_exchange', name: 'The Bluffs Exchange', city: 'Stella Beach', x: 17.5, y: 2.15, z: 0, theme: 'bluffs' },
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
// MILESTONE 3.5 — STREET & VEHICULAR COMBAT: WEAPONS & HOSTILE SPAWNS
// ============================================================================

export type WeaponId = 'pulse_pistol' | 'arc_carbine' | 'plasma_repeater';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  cost: number;
  damage: number;
  cooldown: number;
  range: number;
  boltSpeed: number;
  boltsPerShot: number;
  color: string;
  desc: string;
}

export const WEAPONS: WeaponDef[] = [
  {
    id: 'pulse_pistol',
    name: 'K-9 Pulse Sidearm',
    cost: 0,
    damage: 20,
    cooldown: 0.26,
    range: 10.5,
    boltSpeed: 22,
    boltsPerShot: 1,
    color: '#5ceef7',
    desc: 'Standard courier pulse pistol. Crisp, reliable kinetic-ion bolts.'
  },
  {
    id: 'arc_carbine',
    name: 'Tidewater Twin-Arc Carbine',
    cost: 320,
    damage: 18,
    cooldown: 0.24,
    range: 12.5,
    boltSpeed: 26,
    boltsPerShot: 2,
    color: '#72ffda',
    desc: 'Fires twin parallel arc bolts that shred drone shields and street armor.'
  },
  {
    id: 'plasma_repeater',
    name: 'Syndicate Heavy Plasma Repeater',
    cost: 640,
    damage: 36,
    cooldown: 0.30,
    range: 14.0,
    boltSpeed: 28,
    boltsPerShot: 1,
    color: '#f5b942',
    desc: 'Overclocked black-market plasma cannon built for stopping Directorate interceptors.'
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
