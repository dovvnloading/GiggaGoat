import type { IslandData, PropColliderDescriptor, PropDescriptor, PropKind, Vec3 } from './types';
import { accessGuard, type AccessSection } from './access-path';
import { gridSample, seabedHeight } from './terrain';

export const SPLASH_DIVE_BOARD_ID = 'baa-ardwalk-splash-dive-board';
export const BOARDWALK_SHORE_ID = 'baa-ardwalk-shore-entry-';
export const BOARDWALK_SHORE_GUARD_ID = BOARDWALK_SHORE_ID + 'guard-';
export const BOARDWALK_BERTH_ID = 'baa-ardwalk-boarding-';
const FERRIS_END_RAIL_INSET = .4;
const MAIN_PIER_END = 45;
// The floatplane (east) moors further out than the runabout: its tail and 10.4 m upper wing must
// clear the end of the access dock (10.15 m out) and its rails.
const BERTH_ROWS = [-1, 1].map(side => ({ side, along: side < 0 ? 15 : 7, out: side < 0 ? 12.4 : 15.6 }));

export function boardwalkPierDecks(island: IslandData): PropDescriptor[] {
  return island.props.filter(prop =>
    prop.poiId === 'baa-ardwalk' && (prop.kind === 'pier' || prop.id === SPLASH_DIVE_BOARD_ID) && prop.collidable);
}

/** Select only the seaward row across the end of the Ferris wheel deck. */
export function boardwalkFarEnd(island: IslandData) {
  const deck = boardwalkPierDecks(island).filter(prop => prop.kind === 'pier').at(-1);
  if (!deck) return null;
  const edgeZ = deck.transform.position.z + deck.size.z / 2;
  const railZ = edgeZ - FERRIS_END_RAIL_INSET * island.size / 600;
  const rails = island.props.filter(prop => prop.poiId === 'baa-ardwalk' &&
    prop.kind === 'pier-rail' && prop.collidable && !prop.climbable && prop.body.type === 'static' &&
    Math.abs(prop.transform.position.z - railZ) < .001);
  return { deck, edgeZ, rails };
}

// Bind the eight supports to the fitted white steel in ferris-wheel.glb.
const WHEEL_HEIGHT = 29;
const WHEEL_MODEL_MIN_Y = -.131678;
const WHEEL_MODEL_DEPTH = 5;
const WHEEL_MODEL_WIDTH = 29.5;
const WHEEL_MODEL_CENTER_Y = (WHEEL_HEIGHT + WHEEL_MODEL_MIN_Y) / 2;
const WHEEL_MODEL_SPAN_Y = WHEEL_HEIGHT - WHEEL_MODEL_MIN_Y;

// Lower ring of the +X/+Z diagonal beam. Its top ring is the same
// eight points translated towards the hub. The other beams mirror it.
const WHEEL_BRACE_BASE: readonly (readonly [number, number, number])[] = [
  [8.152895, -.131678, 2.050416], [8.225565, -.094289, 1.852308],
  [8.224977, -.091932, 2.248281], [8.400416, -.001666, 1.770005],
  [8.399584, .001666, 2.329995], [8.575024, .091932, 1.851719],
  [8.574435, .094289, 2.247692], [8.647104, .131678, 2.049584],
];

function wheelModelY(y: number, height: number): number {
  return (y - WHEEL_MODEL_CENTER_Y) * .98 * height / WHEEL_MODEL_SPAN_Y;
}

export function boardwalkWheelSupports(wheel: PropDescriptor): PropColliderDescriptor[] {
  const { position, rotationY } = wheel.transform;
  const xScale = .98 * wheel.size.x / WHEEL_MODEL_WIDTH;
  const yScale = .98 * wheel.size.y / WHEEL_MODEL_SPAN_Y;
  const zScale = .98 * wheel.size.z / WHEEL_MODEL_DEPTH;
  const cos = Math.cos(rotationY), sin = Math.sin(rotationY);
  function worldPosition(x: number, y: number, z: number): Vec3 {
    const across = x * xScale, along = z * zScale;
    return {
      x: position.x + cos * across + sin * along,
      y: position.y + wheelModelY(y, wheel.size.y),
      z: position.z - sin * across + cos * along,
    };
  }
  const supports: PropColliderDescriptor[] = [];
  for (const [side, across] of [[-1, 'left'], [1, 'right']] as const) {
    for (const [row, along] of [[-1, 'shore'], [1, 'sea']] as const) {
      const id = wheel.id + '-' + across + '-' + along;
      supports.push({
        id: id + '-pad', shape: 'cuboid', body: wheel.body,
        transform: { position: worldPosition(side * 8.4, .15, row * 2.05), rotationY },
        size: { x: xScale, y: .30 * yScale, z: .90 * zScale },
      });
      const centreX = 4.35, centreY = 7.6, centreZ = 1.99875;
      const beam: number[] = [];
      for (const [dx, dy, dz] of [[0, 0, 0], [-8.10, 15.20, -.1025]] as const) {
        for (const [x, y, z] of WHEEL_BRACE_BASE) {
          beam.push(side * (x + dx - centreX) * xScale,
            (y + dy - centreY) * yScale, row * (z + dz - centreZ) * zScale);
        }
      }
      supports.push({
        id: id + '-brace', shape: 'convex', body: wheel.body,
        transform: { position: worldPosition(side * centreX, centreY, row * centreZ), rotationY },
        size: { x: 8.594209 * xScale, y: 15.463356 * yScale, z: .662490 * zScale },
        vertices: new Float32Array(beam),
      });
    }
  }
  return supports;
}

/** The same sloped tread, guard and pile positions drive art and collision. */
export function boardwalkShoreEntry(island: IslandData) {
  const pier = boardwalkPierDecks(island).find(prop => prop.kind === 'pier');
  if (!pier) return null;
  const scale = island.size / 600;
  const { x, y, z } = pier.transform.position;
  const shore = z - pier.size.z / 2;
  const halfWidth = 5 * scale;
  const start = shore - 7.5 * scale;
  const end = shore + 1.05 * scale;
  // Bury the leading sill where the beach is still firm across the entire mouth.
  const startY = Math.min(...[-halfWidth, 0, halfWidth].map(dx =>
    gridSample(island, x + dx, start))) - .045 * scale;
  const endY = y + pier.size.y / 2 - .02 * scale;
  const section = (at: number): AccessSection => {
    const height = startY + (endY - startY) * (at - start) / (end - start);
    return { outer: { x: x - halfWidth, y: height, z: at }, inner: { x: x + halfWidth, y: height, z: at } };
  };
  const sections = [section(start), section(end)] as const;
  const guarded = [section(shore - 4.1 * scale), sections[1]];
  const guards = [accessGuard(guarded, 'outer', scale), accessGuard(guarded, 'inner', scale)];
  const thickness = .26 * scale;
  const piles: PropColliderDescriptor[] = [-1, 1].map((side, index) => {
    const pileZ = shore - .9 * scale;
    const pileX = x + side * (halfWidth - .54 * scale);
    const top = section(pileZ).outer.y - thickness * .75;
    const bottom = Math.min(top - .08 * scale, gridSample(island, pileX, pileZ) - .23 * scale);
    return {
      id: BOARDWALK_SHORE_ID + 'pile-' + index,
      shape: 'cuboid', body: { type: 'static' },
      transform: { position: { x: pileX, y: (top + bottom) / 2, z: pileZ }, rotationY: 0 },
      size: { x: .38 * scale, y: top - bottom, z: .38 * scale },
    };
  });
  return { sections, guards, thickness, piles, scale };
}

export function boardwalkBerths(island: IslandData) {
  const pier = boardwalkPierDecks(island).find(prop => prop.kind === 'pier');
  if (!pier) return [];
  const scale = island.size / 600;
  const { x, y, z } = pier.transform.position;
  const top = y + pier.size.y / 2;
  const middle = z + pier.size.z / 2 - MAIN_PIER_END * scale;
  return BERTH_ROWS.map(({ side, along, out: mooring }) => {
    const lane = middle + along * scale;
    const edge = x + side * pier.size.x / 2;
    const sections: AccessSection[] = [[-.28, top - .025 * scale], [2.1, top - .7 * scale],
      [7.4, island.seaLevel + 1.15 * scale], [10.15, island.seaLevel + 1.15 * scale]].map(([out, y]) => {
      const x = edge + side * out! * scale;
      return { outer: { x, y: y!, z: lane + 2.15 * scale }, inner: { x, y: y!, z: lane - 2.15 * scale } };
    });
    const piles: PropColliderDescriptor[] = sections.slice(1).flatMap((section, row) => [section.outer, section.inner].map(
      (point, end) => {
        const x = point.x - side * .23 * scale, z = point.z + (end ? 1 : -1) * .36 * scale;
        const top = point.y - .15 * scale;
        const foot = Math.min(top - .55 * scale, seabedHeight(island, x, z) - .48 * scale);
        return { id: BOARDWALK_BERTH_ID + side + '-pile-' + row + '-' + end,
          shape: 'cuboid' as const, body: { type: 'static' as const },
          transform: { position: { x, y: (foot + top) / 2, z }, rotationY: 0 },
          size: { x: .46 * scale, y: top - foot, z: .46 * scale } };
      }));
    return { side, sections,
      piles,
      guards: [accessGuard(sections.slice(0, 3), 'outer', scale), accessGuard(sections.slice(0, 3), 'inner', scale)],
      stop: { x: edge - side * 1.65 * scale, y: top, z: lane },
      sign: { x: edge - side * 2.25 * scale, y: top, z: lane + (side < 0 ? 3.15 : -3.15) * scale },
      home: { x: edge + side * mooring * scale, y: island.seaLevel, z: lane },
    };
  });
}

interface Detail {
  id?: string;
  /** The ground or deck surface supporting the bottom of this object. */
  floor?: number;
  /** World-space centre for suspended decorations and underwater piles. */
  centreY?: number;
  yaw?: number;
  color?: number;
  shape?: PropDescriptor['shape'];
  mass?: number;
  collidable?: boolean;
  climbable?: boolean;
  lickable?: boolean;
}

/**
 * The Baa-ardwalk is assembled in one coordinate system. All offsets are in
 * unscaled metres relative to the seed-jittered POI centre, facing out to sea
 * (+Z). In particular, NOTHING on the pier uses the beach height as its floor.
 *
 * The shore end is on dry land; the wide far platform sits beyond the surf.
 * Decks overlap at one level so neither visuals nor physics have a gap.
 */
export function buildBaaardwalk(island: IslandData): PropDescriptor[] {
  const scale = island.size / 600;
  const centre = island.pois.find(p => p.id === 'baa-ardwalk')!.center;
  const result: PropDescriptor[] = [];
  let serial = 0;

  // Sample along the shore axis for the first waterline crossing, keeping
  // 6 m of decking on dry sand and never shifting the pier landward.
  const originalShore = -38;
  let shore = originalShore;
  for (let dz = -60; dz <= 40; dz++) {
    if (gridSample(island, centre.x, centre.z + dz * scale) <
      island.seaLevel + 0.3 * scale) {
      shore = Math.max(originalShore, dz - 6);
      break;
    }
  }
  const shoreShift = shore - originalShore;

  function place(kind: PropKind, dx: number, dz: number,
    sx: number, sy: number, sz: number, detail: Detail = {}): PropDescriptor {
    const x = centre.x + dx * scale, z = centre.z + (dz + shoreShift) * scale;
    const size = { x: sx * scale, y: sy * scale, z: sz * scale };
    const floor = detail.floor ?? gridSample(island, x, z);
    const y = detail.centreY ?? floor + size.y / 2;
    const prop: PropDescriptor = {
      id: detail.id ?? 'baa-ardwalk-art-' + kind + '-' + serial++,
      kind, poiId: 'baa-ardwalk',
      transform: { position: { x, y, z }, rotationY: detail.yaw ?? 0 },
      size,
      body: detail.mass === undefined
        ? { type: 'static' } : { type: 'dynamic', mass: detail.mass },
      shape: detail.shape ?? 'cuboid',
      collidable: detail.collidable ?? true,
      breakable: detail.mass !== undefined && kind !== 'bumper',
      lickable: detail.lickable ?? true,
      climbable: detail.climbable ?? (detail.mass === undefined && detail.collidable !== false),
      ...(detail.color === undefined ? {} : { color: detail.color }),
    };
    result.push(prop);
    return prop;
  }

  // Anchor the deck top to the sand height at the new shore.
  const beachY = gridSample(island, centre.x, centre.z + shore * scale);
  const deckY = Math.max(beachY + 0.42 * scale, 4.8 * scale);
  const headY = deckY;
  const thickness = 0.92;
  const mainEnd = MAIN_PIER_END, headStart = 44, headEnd = 71;
  place('pier', 0, (originalShore + mainEnd) / 2, 27, thickness, mainEnd - originalShore,
    { floor: deckY - thickness * scale, color: 0xbd8353 });
  place('pier', 0, (headStart + headEnd) / 2, 39, thickness, headEnd - headStart,
    { floor: headY - thickness * scale, color: 0xc18c60 });

  // Rows of timber piles genuinely reach into the water beneath the deck.
  for (let z = -29; z <= 70; z += 11) {
    for (const side of [-1, 1]) {
      const isHead = z > 44;
      const x = side * (isHead ? 17 : 11.8);
      const top = (isHead ? headY : deckY) - thickness * scale;
      const worldX = centre.x + x * scale, worldZ = centre.z + (z + shoreShift) * scale;
      const bottom = Math.min(top - scale, seabedHeight(island, worldX, worldZ) - .6 * scale);
      const pileHeight = top - bottom;
      place('scaffold', x, z, 0.92, pileHeight / scale, 0.92, {
        centreY: (top + bottom) / 2, color: 0x946641,
      });
    }
  }

  // Painted white two-rail balustrades keep ordinary walking on the deck.
  // Leave the landward entrance open; return around the widened wheel deck.
  for (let z = -33; z <= 39; z += 8) {
    for (const side of [-1, 1]) {
      if (BERTH_ROWS.some(berth => side === berth.side && z === berth.along)) {
        for (const end of [-1, 1]) place('pier-rail', side * 13.2, z + end * 3.27, 1.48, 2.65, .5,
          { ...(end > 0 && { id: BOARDWALK_BERTH_ID + side + '-entrance-rail' }),
            floor: deckY, yaw: Math.PI / 2, color: 0xffffff, climbable: false });
        continue;
      }
      if (side === 1 && z === 23) {
        // Leave a wide doorway to the diving board between the promenade rails.
        place('pier-rail', 13.2, z - 3.1, 1.8, 2.65, 0.5,
          { floor: deckY, yaw: Math.PI / 2, color: 0xffffff, climbable: false });
        place('pier-rail', 13.2, z + 3.1, 1.8, 2.65, 0.5,
          { id: 'baa-ardwalk-splash-dive-rail', floor: deckY, yaw: Math.PI / 2,
            color: 0xffffff, climbable: false });
        continue;
      }
      place('pier-rail', side * 13.2, z, 8.0, 2.65, 0.5,
        { floor: deckY, yaw: Math.PI / 2, color: 0xffffff, climbable: false });
    }
  }
  place('platform', 15.25, 23, 4.1, .42, 3.8,
    { id: SPLASH_DIVE_BOARD_ID, floor: deckY - .42 * scale, color: 0x57a9b2 });
  for (let z = 48; z <= 64; z += 8) {
    for (const side of [-1, 1]) {
      place('pier-rail', side * 19.1, z, 8.1, 2.65, 0.5,
        { floor: headY, yaw: Math.PI / 2, color: 0xffffff, climbable: false });
    }
  }
  for (const x of [-15, -7.5, 0, 7.5, 15]) {
    place('pier-rail', x, headEnd - FERRIS_END_RAIL_INSET, 7.6, 2.65, 0.5,
      { floor: headY, color: 0xffffff, climbable: false });
  }

  // Painted life rings hang on the walkway face of the white balustrade (x ±12.95), facing the
  // promenade, clear of the pier's own edge rail. Berth gaps have no balustrade, so a ring there
  // moves to the neighbouring full panel instead of floating in the opening.
  for (const side of [-1, 1]) for (const panel of [-25, 7, 39]) {
    const z = BERTH_ROWS.some(berth => side === berth.side && panel === berth.along) ? panel - 8 : panel;
    // A 0.72 m ring hung at 0.8 m sits inside the 1.25 m balustrade instead of
    // a goat-height 0.9 m ring standing proud of the top rail.
    place('life-ring', side * 12.8, z, 0.72, 0.72, 0.16, {
      centreY: deckY + 0.8 * scale, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2,
      collidable: false, lickable: false, climbable: false,
    });
  }

  // Alternate the kiosks across the promenade. The glTF +Z front always
  // faces the walking lane, regardless of which rail the stall backs onto.
  const concessions = [
    { kiosk: 'kiosk-icecream', sign: 'kiosk-sign-icecream', height: 4.8, depth: 4.5 },
    { kiosk: 'kiosk-popcorn', sign: 'kiosk-sign-popcorn', height: 4.95, depth: 4.8 },
    { kiosk: 'kiosk-games', sign: 'kiosk-sign-games', height: 4.3, depth: 4.2 },
    { kiosk: 'kiosk-prizes', sign: 'kiosk-sign-prizes', height: 5.25, depth: 4.65 },
    { kiosk: 'kiosk-candy', sign: 'kiosk-sign-candy', height: 4.4, depth: 4.15 },
  ] as const satisfies ReadonlyArray<{ kiosk: PropKind; sign: PropKind; height: number; depth: number }>;
  for (const [i, { kiosk, sign, height, depth }] of concessions.entries()) {
    const z = -27 + i * 11;
    const side = i % 2 === 0 ? 1 : -1;
    const yaw = -side * Math.PI / 2;
    // Each GLB includes its own scalloped canopy, lanterns and counter goods.
    place(kiosk, side * 8.55, z, 5.0, height, depth, {
      floor: deckY, yaw,
    });
    // Each stall's end wall carries a backing panel (model x 2.51 of the 2.925
    // half-width, y 1.4-2.4 of 4.81) under a small ledge with hanger hooks.
    // Hang the board flush on that panel, centred on its height, instead of
    // 24 cm proud of the wall in front of a blank panel.
    place(sign, side * 8.55, z - (2.51 * 5 / 5.85 + .115), 3.0, 0.87, 0.21, {
      centreY: deckY + 1.9 * height / 4.81 * scale, yaw: Math.PI,
      collidable: false, lickable: false, climbable: false,
    });
  }

  // The centred fit leaves the actual pads above the box floor. Set
  // their baked bottom on the terminal deck, including on scaled islands.
  const padLift = (WHEEL_HEIGHT / 2 + wheelModelY(0, WHEEL_HEIGHT)) * scale;
  place('ferris-wheel', 0.5, 55, WHEEL_MODEL_WIDTH, WHEEL_HEIGHT, 4.6, {
    floor: headY - padLift, collidable: false, lickable: false, climbable: false,
  });
  // Lamps and strung triangular pennants echo the illuminated painting.
  for (const z of [-29, -11, 7, 25, 39]) {
    place('lamp', -11.3, z, 0.72, 7.8, 0.72,
      { floor: deckY, shape: 'cylinder', color: 0xffedc2 });
  }
  for (const x of [-16.2, 16.2]) {
    place('lamp', x, 65, 0.72, 7.8, 0.72,
      { floor: headY, shape: 'cylinder', color: 0xffedc2 });
  }
  const pennants = { yaw: Math.PI / 2, collidable: false, lickable: false, climbable: false };
  // Seat the long cable in the iron lantern caps. The model's tall export
  // bounds include invisible anchors, so use the visible height of the cap.
  place('bunting', -11.3, -20, 18.37, 1.5, 0.22, {
    ...pennants, centreY: deckY + 3.25 * scale,
  });
  // The short strands span a whole 8 m balustrade panel, so each end ties into a 1.25 m post.
  for (const z of [-25, -9]) {
    place('bunting', -13.08, z, 8.0, .7, 0.16, {
      ...pennants, centreY: deckY + .94 * scale,
    });
  }

  for (const z of [-21, -2, 17]) {
    place('bench', -8.2, z, 2.0, 0.95, 0.75,
      { floor: deckY, yaw: -Math.PI / 2, color: 0xa77853 });
  }
  // Seating bays sit between the kiosks. Keep the dive board and trampoline
  // approaches open, and turn the benches in toward the walking lane.
  for (const [side, z] of [[-1, -32], [1, -18], [1, 1], [-1, 30], [1, 40]] as const) {
    place('bench', 9.9 * side, z, 2, .95, .75,
      { id: 'baa-ardwalk-promenade-bench-' + z, floor: deckY, yaw: -side * Math.PI / 2 });
    for (const end of [-1, 1]) {
      place('planter', 10.1 * side, z + end * 1.92, 1.42, .98, 1.42, {
        id: 'baa-ardwalk-promenade-planter-' + z + '-' + end, floor: deckY,
      });
    }
  }
  // Cargo occupies the gaps between stops, with two stacks on the west
  // and one between the games and the candy stall.
  for (const [x, z] of [[-6.5, -12], [7.2, 6], [-6.5, 27]] as const) {
    place('crate', x, z, 1.0, 1.0, 1.0, { floor: deckY, mass: 8 });
    place('crate', x, z, 1.0, 1.0, 1.0, { floor: deckY + 1.0 * scale, mass: 8 });
  }
  for (const z of [-11, 2, 23, 34]) {
    place('barrel', -9.6, z, 0.8, 1.0, 0.8, { floor: deckY, mass: 7, shape: 'cylinder' });
  }
  // A light overhead promenade gateway gives the first stops a common arrival point.
  for (const side of [-1, 1]) {
    place('scaffold', side * 5.8, -29, .44, 5.2, .44, {
      id: 'baa-ardwalk-entry-gate-' + side, floor: deckY, color: 0xa65748,
    });
    // Planters flank the gateway just inside its posts, clear of them.
    place('planter', side * 4.45, -29, 1.36, .95, 1.36,
      { id: 'baa-ardwalk-entry-planter-' + side, floor: deckY });
  }
  // Game registers the spring surface at this art's bounds.
  place('trampoline', 7.8, 33, 3.6, 0.8, 3.6, {
    floor: deckY, color: 0x5d8fe6, collidable: false, lickable: false, climbable: false,
  });
  place('bench', -15.5, 67, 2.0, 0.95, 0.75,
    { floor: headY, yaw: Math.PI / 2 });
  place('bench', 15.5, 67, 2.0, 0.95, 0.75,
    { floor: headY, yaw: Math.PI / 2 });

  // The sandy forecourt is landward of the shore entrance; skip any
  // independently sampled piece if this seed's coastline reaches it.
  function placeDryForecourt(kind: 'bumper' | 'bench', dx: number, dz: number,
    sx: number, sy: number, sz: number, detail: Detail): void {
    const x = centre.x + dx * scale;
    const z = centre.z + (dz + shoreShift) * scale;
    if (gridSample(island, x, z) < 1.0) return;
    place(kind, dx, dz, sx, sy, sz, detail);
  }
  for (const side of [-1, 1]) {
    placeDryForecourt('bumper', side * 10, -42, 1.0, 1.0, 1.0,
      { mass: 10, shape: 'cylinder', color: side < 0 ? 0xffb76a : 0x75c4e0 });
    placeDryForecourt('bench', side * 15, -46, 2.0, 0.95, 0.75,
      { yaw: Math.PI / 3, color: 0x9e7653 });
  }
  // Four coastal palms; never plant the model below the actual shifted
  // waterline. Use place() so positions follow the same shoreShift as the pier.
  for (const [dx, dz, height, yaw] of [
    [-24, -44, 9.5, 0.4], [-31, -52, 10.5, 2.1],
    [26, -48, 10, 3.6], [34, -41, 9, 5.2],
  ] as const) {
    const x = centre.x + dx * scale;
    const z = centre.z + (dz + shoreShift) * scale;
    if (gridSample(island, x, z) < island.seaLevel + 0.3 * scale) continue;
    place('palm-tree', dx, dz, height * 0.5, height, height * 0.5,
      { yaw });
  }
  place('bench', -7.8, 33.5, 2.0, 0.95, 0.75,
    { floor: deckY, yaw: -Math.PI / 2, color: 0xa77853 });
  return result;
}
