import type { IslandData, PropDescriptor, PropKind } from './types';
import { gridSample } from './terrain';

/** Metre-space plan shared by the layout and its regression tests.
 * +Z is the public approach; the road continues through the north gate.
 */
export const CRANE_YARD_PLAN = {
  halfWidth: 40,
  halfDepth: 36,
  tower: { x: -19, z: -7, width: 29, depth: 26, roof: 23.6 },
  crane: { x: 21, z: -12, height: 40.5, jibLength: 78 },
  frontGate: { min: 8, max: 32 },
  rearGate: { min: -16, max: 8 },
} as const;

export const CRANE_SWITCHBACK_PREFIX = 'crane-yard-ramp-';
export const CRANE_RAMP_GUARD_PREFIX = CRANE_SWITCHBACK_PREFIX + 'guard-';

interface YardOptions {
  idKind?: string;
  /** Height of the bottom of the local box, in metres above the central paved pad. */
  bottom?: number;
  /** Upper storeys share the same datum instead of tilting with terrain. */
  fixedToPad?: boolean;
  yaw?: number;
  pitch?: number;
  roll?: number;
  color?: number;
  dynamicMass?: number;
  collidable?: boolean;
  climbable?: boolean;
  restitution?: number;
  shape?: PropDescriptor['shape'];
}

/**
 * A deliberately composed, walkable construction site, not randomly scattered
 * scaffold columns. Structural slabs, columns, mast, rails and cargo remain
 * individual physics props; cables are visual-only. All positions and sizes
 * scale together with the island and are seed-stable relative to its POI.
 */
export function buildCraneYard(island: IslandData): PropDescriptor[] {
  const poi = island.pois.find(p => p.id === 'crane-yard');
  if (!poi) throw new Error('Crane Yard POI is required');
  const centre = poi.center;
  const scale = island.size / 600;
  const padY = gridSample(island, centre.x, centre.z);
  const props: PropDescriptor[] = [];
  let serial = 0;

  function put(kind: PropKind, dx: number, dz: number,
    width: number, height: number, depth: number, options: YardOptions = {}): PropDescriptor {
    const x = centre.x + dx * scale;
    const z = centre.z + dz * scale;
    const size = { x: width * scale, y: height * scale, z: depth * scale };
    const ground = options.fixedToPad ? padY : gridSample(island, x, z);
    const prop: PropDescriptor = {
      id: 'crane-yard-' + (options.idKind ?? kind) + '-' + serial++,
      kind, poiId: 'crane-yard',
      transform: {
        position: { x, y: ground + ((options.bottom ?? 0) + height / 2) * scale, z },
        rotationY: options.yaw ?? 0,
        ...(options.pitch === undefined ? {} : { rotationX: options.pitch }),
        ...(options.roll === undefined ? {} : { rotationZ: options.roll }),
      },
      size, shape: options.shape ?? 'cuboid',
      body: options.dynamicMass === undefined
        ? { type: 'static' } : { type: 'dynamic', mass: options.dynamicMass },
      collidable: options.collidable ?? true,
      breakable: options.dynamicMass !== undefined,
      lickable: options.collidable !== false,
      climbable: options.climbable ?? (options.dynamicMass === undefined && options.collidable !== false),
      ...(options.restitution === undefined ? {} : { restitution: options.restitution }),
      ...(options.color === undefined ? {} : { color: options.color }),
    };
    props.push(prop);
    return prop;
  }

  // Compatibility marker for the existing demolition gig, which still
  // locates its spawn via kind='tower'. Keep its footprint negligible and
  // non-colliding so it cannot fill or block our genuinely open concrete bays.
  put('tower', -12, 13, 0.07, 0.07, 0.07,
    { fixedToPad: true, collidable: false, climbable: false });

  // Four genuine concrete floors with open bays; their horizontal colliders
  // let goats land on each level rather than a fake solid tower-sized box.
  const { tower, crane } = CRANE_YARD_PLAN;
  const floorBottoms = [4.5, 10.7, 16.9, 23.1];
  const floorThickness = 1.15;
  const roofDeck = floorBottoms[3]! + floorThickness;
  const landings = floorBottoms.slice(0, 3).map(bottom => bottom + floorThickness);
  const frontage = tower.z + tower.depth / 2;
  const landing = { x: -28.2, width: 9.5, depth: 3, thickness: .55 };
  const landingEast = landing.x + landing.width / 2;
  const landingLip = frontage + landing.depth;
  for (const x of [-32, -19, -6]) for (const z of [-18, -7, 4]) {
    // Cap the column beside the rooftop gate at deck height to clear the route.
    const height = x === -6 && z === 4 ? roofDeck : 27.5;
    put('concrete-column', x, z, 1.65, height, 1.65,
      { fixedToPad: true, color: 0xd3d6d7 });
  }
  for (const [index, bottom] of floorBottoms.entries()) {
    put('concrete-slab', tower.x, tower.z, tower.width, floorThickness, tower.depth,
      { bottom, fixedToPad: true, color: 0xcdd0d1 });
    const railBottom = bottom + floorThickness;
    // The first three floors open onto guarded landings beside the front cage.
    const start = index < landings.length ? landingEast : -32.55;
    for (const [left, right] of [[start, -19.45], [-18.55, -5.45]] as const) {
      put('safety-rail', (left + right) / 2, 6.4, right - left, 1.25, 0.18,
        { bottom: railBottom, fixedToPad: true });
    }
    put('safety-rail', -19, -20.4, 28, 1.25, 0.18,
      { bottom: railBottom, fixedToPad: true });
    put('safety-rail', -33.9, -7, 24.8, 1.25, 0.18,
      { bottom: railBottom, fixedToPad: true, yaw: Math.PI / 2 });
    // The east rail ends before the landing into each storey.
    const gateAtNorth = index % 2 === 0;
    put('safety-rail', -4.1, gateAtNorth ? -2.5 : -8.25, gateAtNorth ? 15.8 : 22.3,
      1.25, 0.18, { bottom: railBottom, fixedToPad: true, yaw: Math.PI / 2 });
  }
  // Keep the west lattice clear of the tower guard and the front lattice beyond
  // the landing lip, where its diagonal bars can run uninterrupted.
  put('yard-scaffold', -36.45, 3.4, 4.6, 22.7, 9.3,
    { fixedToPad: true, color: 0xffcb35 });
  const cageDepth = 3.2;
  put('yard-scaffold', landing.x, landingLip + cageDepth / 2 + .08, 10.5, 17.6, cageDepth,
    { fixedToPad: true, color: 0xf6c22e });
  for (const level of landings) {
    put('concrete-slab', landing.x, frontage + landing.depth / 2, landing.width, landing.thickness, landing.depth,
      { bottom: level - landing.thickness, fixedToPad: true, color: 0xa0a4a6 });
  }
  put('bunting', -18.7, 6.9, 20, 1.4, 0.12,
    { bottom: 16, fixedToPad: true, collidable: false });
  put('site-banner', -12.5, 7.15, 4, 3.2, 0.15,
    { bottom: 12.4, fixedToPad: true, color: 0xf47a46, collidable: false });

  // Main yellow tower crane: a tall solid-footprint lattice mast, horizontal
  // triangular truss, glazed operator cabin and a visibly *hanging* red beam.
  put('crane', crane.x, crane.z, 3.35, crane.height, 3.35,
    { fixedToPad: true, color: 0xffffff });
  put('crane-jib', 13, crane.z, crane.jibLength, 3.1, 3.25,
    { bottom: 38.2, fixedToPad: true, color: 0xffffff });
  put('crane-cab', 24.5, crane.z + 3.0, 5.2, 3.7, 4.1,
    { bottom: 34.9, fixedToPad: true, color: 0xffffff });
  put('beam', -19, crane.z, 6.3, 3.5, 3.4,
    { bottom: 37.8, fixedToPad: true, color: 0x555964 });
  const beamTop = 26.65, hook = 30.25;
  put('crane-cable', 43, crane.z, 0.17, 38.3 - hook, 0.17,
    { bottom: hook, fixedToPad: true, color: 0xffffff, collidable: false });
  put('red-girder', 43, crane.z, 21.5, 1.5, 1.65,
    { bottom: 25.15, fixedToPad: true, color: 0xffffff });
  // Both slings meet the main cable above the beam.
  for (const x of [35.3, 50.7]) {
    const length = Math.hypot(43 - x, hook - beamTop);
    put('crane-cable', (43 + x) / 2, crane.z, 0.12, length, 0.12,
      { bottom: (beamTop + hook - length) / 2, roll: -Math.atan2(43 - x, hook - beamTop),
        fixedToPad: true, color: 0xffffff, collidable: false });
  }
  put('concrete-slab', crane.x, crane.z, 5.8, 1.1, 5.8,
    { fixedToPad: true, color: 0x999da2 });

  // A second, smaller tower crane behind the main building adds the art's
  // overlapping depth without a forest of unsupported scaffold poles.
  put('crane', -1.8, -30, 2.5, 29.5, 2.5,
    { fixedToPad: true, color: 0xffffff });
  put('crane-jib', -12, -30, 43, 2.2, 2.5,
    { bottom: 27.4, fixedToPad: true, color: 0xffffff });
  put('crane-cable', -30, -30, 0.12, 7.1, 0.12,
    { bottom: 20.3, fixedToPad: true, color: 0xffffff, collidable: false });
  put('crate', -30, -30, 3.1, 2.7, 3,
    { bottom: 17.6, fixedToPad: true, color: 0x9d744a });

  // Perimeter chain-link fence, not Hoofington's solid white pickets.
  // Two gated breaks align with the through-road and are left traversable.
  for (let i = 0; i < 10; i++) {
    const x = -36 + i * 8;
    if (x !== 12 && x !== 20 && x !== 28) {
      put('chain-fence', x, CRANE_YARD_PLAN.halfDepth, 8, 2.85, 0.18);
    }
    if (x !== -12 && x !== -4 && x !== 4) {
      put('chain-fence', x, -CRANE_YARD_PLAN.halfDepth, 8, 2.85, 0.18);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      put('chain-fence', side * CRANE_YARD_PLAN.halfWidth,
        -32 + i * 8, 8, 2.85, 0.18, { yaw: Math.PI / 2 });
    }
  }
  // Gates swung back into the yard so they read as real construction entrances.
  put('chain-fence', 9.0, 33.3, 5.7, 2.85, 0.18, { yaw: 1.10 });
  put('chain-fence', 31.0, 33.3, 5.7, 2.85, 0.18, { yaw: -1.10 });
  put('chain-fence', -15.5, -33.1, 4.3, 2.85, 0.18, { yaw: -1.15 });
  put('chain-fence', 7.5, -33.1, 4.3, 2.85, 0.18, { yaw: 1.15 });

  // Containers hug the rear and side fence instead of covering the building.
  for (const [x, z, yaw, color] of [
    [-31, -28, 0, 0x4589ba], [-17, -26, 0, 0x367da7],
    [33, 24, Math.PI / 2, 0xc95241], [33, 7, Math.PI / 2, 0xda6844],
    [33, -26, Math.PI / 2, 0x4c98ad],
  ] as const) {
    put('container', x, z, 12.2, 3.2, 3.0, { yaw, color });
  }

  // Keep the heavy freight stack in the staging bay. The two low groups
  // flank the front approach and can be licked or broken on the first visit.
  put('crate', -13.8, 26, 2.5, 1.9, 2.3, { color: 0x9d744a });
  put('crate', -13.8, 26, 2.2, 1.65, 2.0, { bottom: 1.9, color: 0xad8252 });
  for (const [x, z, yaw, width, height, color] of [
    [-19, 20.8, -0.10, 1.25, 1.06, 0xc39159],
    [-17, 20.6, 0.12, 1.1, 0.95, 0xb88a61],
    [-18.6, 22.8, 0.18, 1.32, 1.18, 0xc39159],
    [-16.5, 22.6, -0.08, 1.02, 0.91, 0xd4a36a],
    [26.5, 22.8, -0.18, 1.32, 1.18, 0xc39159],
    [28.6, 23.1, 0.10, 1.15, 1.0, 0xd4a36a],
    [26.6, 25.1, 0.09, 1.12, 0.95, 0xb88a61],
    [28.5, 25.2, -0.12, 1.28, 1.13, 0xc39159],
  ] as const) {
    put('crate', x, z, width, height, width * 0.94,
      { yaw, color, dynamicMass: 5 + width * height * 5, climbable: false });
  }
  for (const [x, z] of [[-29, 25], [-20, 27], [28, -24]] as const) {
    put('pipe-stack', x, z, 6, 4.2, 6.2,
      { color: 0xb3b7b9 });
  }
  for (const [x, z] of [[29, 16], [28.5, 12], [26, 17], [-29, 15]] as const) {
    put('barrel', x, z, 1.9, 2.3, 1.9,
      { color: 0xdd9c35, dynamicMass: 12, climbable: false, shape: 'cylinder' });
  }
  for (const [x, z, yaw] of [
    // The barrier beside the west pipe stack stands 1.9 m clear of it: at z 31 it
    // sat 0.45 m off the stack's footprint and read as shoved into the pipes.
    [-35, 28, 0], [-28, 31, 0], [-18, 32, 0], [2, 31, 0],
    // The east gate swings back to x 32.3; this barrier stands 1.4 m clear of the mesh.
    [10.8, 29.15, 0], [34.2, 33, Math.PI / 2], [34, -2.65, Math.PI / 2],
    [-34, -13, Math.PI / 2],
  ] as const) {
    put('site-barrier', x, z, 4.3, 1.65, 0.9,
      { yaw, color: 0xf8efdf });
  }
  for (const [x, z] of [
    [-25, 18], [-19, 18], [-13, 18], [-7, 18], [0, 18], [7, 18],
    [10, 27], [29, 28], [35, 28], [-31, 13.6], [-29, 3],
    [13, -20], [28, -20], [12, 3], [30, -4],
  ] as const) {
    put('cone', x, z, 0.5, 0.75, 0.5,
      { color: 0xff8e21, dynamicMass: 2, climbable: false, shape: 'cylinder' });
  }
  // The inner floodlight faces the frame; the gate floodlight faces the access lane.
  for (const [x, z, yaw] of [
    [-37, 14, 0.9], [6, 29.5, 1.08],
  ] as const) {
    put('floodlight', x, z, 1.6, 7, 1.6, { yaw, fixedToPad: true });
  }
  // Distinct painted worksite clutter, well away from the road-gate openings.
  for (const [x, z, yaw] of [
    [27, -16, 0.3], [-6, 22, 1.2],
  ] as const) {
    put('cable-spool', x, z, 2.0, 1.6, 1.6, { yaw, fixedToPad: true });
  }
  for (const [x, z, yaw] of [
    [21, 30, 0.2], [-33, 20, 1.4], [30, -12, 0.7],
  ] as const) {
    put('pallet-stack', x, z, 1.4, 0.8, 1.2, { yaw, fixedToPad: true });
  }

  // A switchback construction ramp climbs around the open east edge. Its
  // lower mouth faces the public gate and each wide landing opens to a floor.
  const front = 3.6, rear = -11.4, run = front - rear;
  const treadWidth = 3.4, treadDepth = .26, accessTint = 0x8ac9d5;
  const landingCenterX = 1.05, landingWidth = 11.2;
  // A sprint impact should not rebound the goat across the narrow landings.
  const rampRail = { restitution: 0, fixedToPad: true };
  const flights = floorBottoms.map((bottom, i) => ({
    fromFront: i % 2 === 0, x: i % 2 === 0 ? .15 : 4.55,
    base: i === 0 ? -.18 : floorBottoms[i - 1]! + 1.15,
    floor: bottom + 1.15,
  }));
  for (const { fromFront, x, base, floor } of flights) {
    const slope = floor - base;
    const pitch = -Math.atan2(slope, run);
    const direction = fromFront ? -1 : 1;
    // The top face follows the original wedge plane. Sink the box centre
    // along its normal so both ends meet their landings at the same height.
    put('concrete-slab', x, (front + rear) / 2 - direction * Math.sin(pitch) * treadDepth / 2,
      treadWidth, treadDepth, Math.hypot(slope, run), {
        idKind: 'ramp', yaw: fromFront ? Math.PI : 0, pitch, fixedToPad: true,
        bottom: (base + floor) / 2 - (1 + Math.cos(pitch)) * treadDepth / 2,
        color: accessTint,
      });
    const landingZ = fromFront ? rear - 1.8 : front + 1.8;
    put('concrete-slab', landingCenterX, landingZ, landingWidth, .38, 3.6,
      { bottom: floor - .40, fixedToPad: true, color: 0x8ba2a5 });
    put('safety-rail', 1.05, landingZ + (fromFront ? -1.7 : 1.7), 10.9, 1.15, .18,
      { ...rampRail, bottom: floor });
    put('safety-rail', 6.52, landingZ, 3.4, 1.15, .18,
      { ...rampRail, bottom: floor, yaw: Math.PI / 2 });
    if (fromFront) {
      put('safety-rail', -4.1, -17.1, 4.6, 1.25, .18,
        { bottom: floor, fixedToPad: true, yaw: Math.PI / 2 });
    }
  }
  put('site-barrier', -2.16, 6.3, 2.4, 1.18, .80,
    { yaw: Math.PI / 2, color: 0xf4e7b9 });
  put('site-barrier', 2.5, 6.3, 2.4, 1.18, .80,
    { yaw: Math.PI / 2, color: 0xf4e7b9 });

  const frame = { idKind: 'ramp-frame', fixedToPad: true, climbable: false, color: 0xefbe55 };
  const stations = [rear + run / 4, front - run / 4] as const;
  const postWidth = .28, postOffset = (treadWidth + postWidth) / 2 + .02;
  for (const [i, flight] of flights.entries()) {
    const { x, fromFront, base, floor } = flight;
    const height = (z: number) => base +
      (floor - base) * (fromFront ? front - z : z - rear) / run;
    for (const z of stations) {
      put('concrete-slab', x, z, 2 * postOffset + postWidth, .22, .42,
        { ...frame, bottom: height(z) - .46 });
      if (i < 2) continue;
      // Each pair of posts supports the two stacked flights. The posts
      // stand outside the full walking width of both lanes.
      for (const side of [-1, 1]) {
        put('concrete-column', x + side * postOffset, z, postWidth, height(z) - .22, postWidth,
          { ...frame, bottom: -.10 });
      }
    }
    const [lowZ, highZ] = fromFront ? [stations[1], stations[0]] : stations;
    const lowY = Math.max(.12, height(lowZ) - 2.1);
    const highY = height(highZ) - .62;
    const length = Math.hypot(highZ - lowZ, highY - lowY);
    const pitch = Math.atan2(highZ - lowZ, highY - lowY);
    for (const side of [-1, 1]) {
      put('concrete-column', x + side * postOffset, (lowZ + highZ) / 2, .19, length, .19,
        { ...frame, bottom: (lowY + highY - length) / 2, pitch });
    }
  }
  const railHeight = 1.15, railWidth = .18, landingClearance = .25;
  for (const [index, { fromFront, x, base, floor }] of flights.entries()) {
    const slope = floor - base;
    const pitch = -Math.atan2(slope, run);
    const direction = fromFront ? -1 : 1;
    // Embed the rail feet slightly into each tread, leaving room at the turns.
    const normalOffset = railHeight / 2 - .04;
    const railZ = (front + rear) / 2 + direction * Math.sin(pitch) * normalOffset;
    const railBottom = (base + floor) / 2 + Math.cos(pitch) * normalOffset - railHeight / 2;
    const railLength = (run - 2 * landingClearance) / Math.cos(pitch);
    for (const side of [-1, 1]) {
      put('safety-rail', x + side * (treadWidth + railWidth) / 2, railZ,
        railWidth, railHeight, railLength, {
          ...rampRail, idKind: 'ramp-guard', bottom: railBottom,
          yaw: fromFront ? Math.PI : 0, pitch, climbable: false,
        });
    }
    // At each turn, guard the exposed lip up to the two usable ramp mouths.
    // Only the east flight reaches the roof.
    const westEdge = landingCenterX - landingWidth / 2;
    const flightHalfWidth = treadWidth / 2;
    const eastLaneStart = flights[1]!.x - flightHalfWidth;
    const gaps: [number, number][] = index === flights.length - 1
      ? [[westEdge, eastLaneStart]]
      : [[westEdge, flights[0]!.x - flightHalfWidth], [flights[0]!.x + flightHalfWidth, eastLaneStart]];
    const landingLip = fromFront ? rear - railWidth / 2 : front + railWidth / 2;
    for (const [start, end] of gaps) {
      put('safety-rail', (start + end) / 2, landingLip, end - start, railHeight, railWidth, {
        ...rampRail, idKind: 'ramp-landing-guard', bottom: floor - .02, climbable: false,
      });
    }
  }
  // Append returns so existing tower, crane, and switchback IDs stay stable.
  for (const level of landings) {
    const guard = { idKind: 'scaffold-landing-guard', bottom: level, fixedToPad: true, climbable: false };
    const railDepth = .18;
    for (const side of [-1, 1]) {
      const x = landing.x + side * (landing.width - railDepth) / 2;
      put('safety-rail', x, frontage + (landing.depth - railDepth) / 2, landing.depth - railDepth,
        1.25, railDepth, { ...guard, yaw: Math.PI / 2 });
    }
    put('safety-rail', landing.x, landingLip - railDepth / 2, landing.width, 1.25, railDepth, guard);
  }
  return props;
}
