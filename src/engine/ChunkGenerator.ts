import type { BlockChunk } from '../schema/BlockChunk';

// Deterministic seeded procedural generator for inter-city Coastal Viaduct Highway chunks
// and coastal city expansion blocks. Uses fixed edge-socket alignment (E-W highway on ly=2..3)
// so generated blocks snap seamlessly into hand-authored hero districts!

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function generateCoastalHighwayChunk(
  bx: number,
  by: number,
  variant: 'span' | 'outpost' | 'reef' | 'approach',
  seed: number
): BlockChunk {
  const rand = seededRand(seed + bx * 97 + by * 31);
  const isVesperaApproach = variant === 'approach';
  const roadType = isVesperaApproach ? 'road_bluffs' : 'road';
  const sideType = isVesperaApproach ? 'plaza_bluffs' : 'concrete';

  const groundOverrides: BlockChunk['groundOverrides'] = [
    // Raised 4-tile causeway deck spanning open ocean water (ly=1..4, road on ly=2..3)
    { x: 0, y: 1, w: 8, h: 1, type: sideType },
    { x: 0, y: 2, w: 8, h: 2, type: roadType },
    { x: 0, y: 4, w: 8, h: 1, type: sideType }
  ];

  const structures: BlockChunk['structures'] = [];
  const platforms: BlockChunk['platforms'] = [];
  const stairs: BlockChunk['stairs'] = [];
  const terminals: BlockChunk['terminals'] = [];
  const props: BlockChunk['props'] = [
    { type: 'lamp', x: 1.5, y: 1.3, z: 0, theme: isVesperaApproach ? 'bluffs' : 'slums' },
    { type: 'lamp', x: 5.5, y: 1.3, z: 0, theme: isVesperaApproach ? 'bluffs' : 'slums' },
    { type: 'lamp', x: 3.5, y: 4.7, z: 0, theme: isVesperaApproach ? 'bluffs' : 'slums' }
  ];

  if (variant === 'outpost') {
    // Mid-Bay Rest & Toll Platform widening out into the sea
    groundOverrides.push({ x: 1, y: 0, w: 6, h: 1, type: 'dock' });
    groundOverrides.push({ x: 1, y: 5, w: 6, h: 2, type: 'dock' });
    structures.push(
      { x: 2, y: 0, z: 0, style: 'container_teal', sign: 'BAY OUTPOST', door: true, ac: true },
      { x: 3, y: 0, z: 0, style: 'container_rust', roofProp: 'antenna' },
      { x: 5, y: 5, z: 0, style: 'utility', roofProp: 'ac' }
    );
    terminals.push({
      id: `term_bay_outpost_${bx}`,
      name: 'Mid-Bay Viaduct Rest Console',
      x: 4, y: 1, z: 0,
      kind: 'dispatch_market',
      theme: 'slums'
    });
    props.push(
      { type: 'charger', x: 2.2, y: 5.4, z: 0 },
      { type: 'crates', x: 3.8, y: 5.8, z: 0 },
      { type: 'barrels', x: 6.2, y: 5.5, z: 0 }
    );
  } else if (variant === 'reef') {
    // Basalt sea-stack reef & catwalk overlook next to the viaduct
    groundOverrides.push({ x: 2, y: 5, w: 4, h: 2, type: 'quarry' });
    structures.push(
      { x: 3, y: 6, z: 0, style: 'basalt' },
      { x: 4, y: 6, z: 0, style: 'basalt' }
    );
    platforms.push(
      { x: 3, y: 5, z: 1, style: 'metal' },
      { x: 4, y: 5, z: 1, style: 'metal' }
    );
    stairs.push({ x: 2, y: 5, z: 0, dir: 'E', style: 'metal' });
    props.push({ type: 'tugboat', x: 5.6, y: 0.6, z: -0.25 });
  } else if (variant === 'approach') {
    // Sleek Vespera coastal approach with palm trees & welcome beacons
    groundOverrides.push({ x: 0, y: 5, w: 8, h: 1, type: 'sand' });
    props.push(
      { type: 'palm', x: 2.2, y: 5.4, z: 0 },
      { type: 'palm', x: 5.8, y: 5.4, z: 0 },
      { type: 'charger', x: 6.2, y: 1.3, z: 0 }
    );
  } else {
    // Open ocean causeway span with subtle procedural variation
    if (rand() > 0.4) props.push({ type: 'charger', x: 4.0, y: 1.3, z: 0 });
    props.push({ type: 'crates', x: 6.2, y: 4.5, z: 0 });
  }

  const names: Record<typeof variant, string> = {
    span: 'Stella Causeway Span',
    outpost: 'Mid-Bay Viaduct Outpost',
    reef: 'Driftwood Reef Bridge',
    approach: 'Vespera Coastal Approach'
  };

  return {
    schemaVersion: 1,
    id: `highway_${variant}_${bx}_${by}`,
    name: names[variant],
    city: 'Coastal Viaduct',
    bx,
    by,
    theme: 'highway',
    generated: true,
    defaultGround: 'water',
    groundOverrides,
    structures,
    platforms,
    stairs,
    terminals,
    props
  };
}

export function generateVesperaCoastalChunk(
  bx: number,
  by: number,
  kind: 'slipway' | 'marina',
  seed: number
): BlockChunk {
  const rand = seededRand(seed + bx * 131 + by * 17);
  if (kind === 'slipway') {
    return {
      schemaVersion: 1,
      id: `vespera_slipway_${bx}_${by}`,
      name: 'Vespera Cargo Slipway',
      city: 'Vespera Beach',
      bx,
      by,
      theme: 'industrial',
      generated: true,
      defaultGround: 'concrete',
      groundOverrides: [
        { x: 0, y: 2, w: 8, h: 2, type: 'road_bluffs' },
        { x: 3, y: 0, w: 2, h: 3, type: 'road_bluffs' },
        { x: 0, y: 6, w: 8, h: 2, type: 'sand' },
        { x: 2, y: 7, w: 4, h: 1, type: 'water' }
      ],
      structures: [
        { x: 1, y: 0, z: 0, style: 'container_teal', door: true, ac: true },
        { x: 1, y: 0, z: 1, style: 'container_slate', roofProp: 'ac' },
        { x: 6, y: 0, z: 0, style: 'bluffs_white', door: true },
        { x: 6, y: 0, z: 1, style: 'bluffs_glass', roofProp: 'solar' },
        { x: 1, y: 5, z: 0, style: 'utility', roofProp: 'antenna' }
      ],
      terminals: [
        { id: 'term_vespera_slipway', name: 'Vespera Cargo Slipway Console', x: 5, y: 1, z: 0, kind: 'market', theme: 'bluffs' }
      ],
      props: [
        { type: 'crane', x: 6.4, y: 5.5, z: 0 },
        { type: 'crates', x: 2.5, y: 5.2, z: 0 },
        { type: 'palm', x: 0.6, y: 6.4, z: 0 },
        { type: 'palm', x: 7.2, y: 6.4, z: 0 },
        { type: 'lamp', x: 2.4, y: 1.5, z: 0, theme: 'bluffs' },
        { type: 'lamp', x: 5.6, y: 4.5, z: 0, theme: 'bluffs' }
      ]
    };
  }

  // Vespera Beach Marina (golden sand + turquoise water + palms + boats)
  return {
    schemaVersion: 1,
    id: `vespera_marina_${bx}_${by}`,
    name: 'Vespera Beach Marina',
    city: 'Vespera Beach',
    bx,
    by,
    theme: 'beach',
    generated: true,
    defaultGround: 'sand',
    groundOverrides: [
      { x: 0, y: 0, w: 8, h: 4, type: 'plaza_bluffs' },
      { x: 0, y: 2, w: 5, h: 2, type: 'road_bluffs' },
      { x: 2, y: 0, w: 2, h: 3, type: 'road_bluffs' },
      { x: 0, y: 5, w: 8, h: 3, type: 'water' },
      { x: 1, y: 4, w: 6, h: 1, type: 'sand' },
      { x: 4, y: 5, w: 1, h: 2, type: 'dock' }
    ],
    structures: [
      { x: 5, y: 0, z: 0, style: 'bluffs_white', sign: 'MARINA CLUB', door: true },
      { x: 6, y: 0, z: 0, style: 'bluffs_glass', awning: true },
      { x: 6, y: 0, z: 1, style: 'bluffs_white', roofProp: 'garden' }
    ],
    props: [
      { type: 'tugboat', x: 2.4, y: 6.3, z: -0.25 },
      { type: 'palm', x: 1.4, y: 4.4, z: 0 },
      { type: 'palm', x: 6.4, y: 4.4, z: 0 },
      { type: 'palm', x: 7.2, y: 3.4, z: 0 },
      { type: 'lamp', x: 4.4, y: 4.5, z: 0, theme: 'bluffs' },
      ...(rand() > 0.3 ? [{ type: 'hover_car_npc' as const, x: 5.5, y: 2.5, z: 0 }] : [])
    ]
  };
}
