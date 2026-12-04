import { ADDRESS_FIXTURES, COURTS, STREET_PLANS, type Lot, type StreetPlan } from './neighborhood-plans';
import type { DistrictSet } from './district-sets';
import { catmullRom, makeLocalStreets } from './roads';
import { TOWN_SCENES, type TownSite } from './town-details';
import { terrainFaceHeight } from './terrain';
import { ROADSIDE_GRAVEL, roadsideStops } from './roadside-stops';
import { gridCoordinate, gridSample, riverAt, segmentProjection, stampRoad } from './terrain';
import { DOWNTOWN_BUILDING_SIZES } from './visual-downtown';
import { downtownPublicSpaceAt, downtownPublicSpaces } from './downtown-public-space';
import { POI_IDS, type IslandData, type PoiId, type PropDescriptor, type PropKind, type Vec2 } from './types';

export interface StreetWalk { from: Vec2; to: Vec2; width: number }
export interface NeighborhoodStreet {
  id: string; name: string; district: PoiId; width: number; sidewalk: number;
  points: Vec2[]; walks: StreetWalk[]; courts: DistrictSet[];
}
interface Parcel extends Vec2 { yaw: number; halfX: number; halfZ: number }
const HOME_STYLES = ['creamHome', 'pinkHome', 'farmhouse', 'cottage', 'yellowHome'] as const;
const SAME_FOOTPRINT: readonly typeof HOME_STYLES[number][] = ['creamHome', 'pinkHome', 'yellowHome'];

function local(p: Parcel, x: number, z: number): Vec2 {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return { x: p.x + c * x + s * z, z: p.z - s * x + c * z };
}

function distance(p: Parcel, q: Vec2): number {
  const dx = q.x - p.x, dz = q.z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - p.halfX),
    Math.max(0, Math.abs(dx * s + dz * c) - p.halfZ));
}

/** A plant tests many possible sites against the same lots and roads. Index
 * their padded bounds once and do the exact oriented check in the local cell. */
function plantClearance(parcels: Parcel[], padding: number, cell: number) {
  const rows = new Map<number, Map<number, Parcel[]>>();
  for (const p of parcels) {
    const c = Math.abs(Math.cos(p.yaw)), s = Math.abs(Math.sin(p.yaw));
    const dx = c * p.halfX + s * p.halfZ + padding, dz = s * p.halfX + c * p.halfZ + padding;
    for (let z = Math.floor((p.z - dz) / cell); z <= Math.floor((p.z + dz) / cell); z++) {
      let row = rows.get(z);
      if (!row) { row = new Map(); rows.set(z, row); }
      for (let x = Math.floor((p.x - dx) / cell); x <= Math.floor((p.x + dx) / cell); x++) {
        const list = row.get(x);
        if (list) list.push(p); else row.set(x, [p]);
      }
    }
  }
  return (q: Vec2, radius: number): boolean =>
    rows.get(Math.floor(q.z / cell))?.get(Math.floor(q.x / cell))?.some(p => distance(p, q) < radius) ?? false;
}

function intersects(a: Parcel, b: Parcel): boolean {
  if (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > 2 * (a.halfX + a.halfZ + b.halfX + b.halfZ)) return false;
  const c = Math.abs(Math.cos(a.yaw - b.yaw)), s = Math.abs(Math.sin(a.yaw - b.yaw));
  function apart(p: Parcel, q: Parcel) {
    const dx = q.x - p.x, dz = q.z - p.z, u = Math.cos(p.yaw), v = Math.sin(p.yaw);
    return Math.abs(dx * u - dz * v) >= p.halfX + c * q.halfX + s * q.halfZ ||
      Math.abs(dx * v + dz * u) >= p.halfZ + s * q.halfX + c * q.halfZ;
  }
  return !apart(a, b) && !apart(b, a);
}

function block(prop: PropDescriptor): Parcel {
  return { ...prop.transform.position, yaw: prop.transform.rotationY, halfX: prop.size.x / 2, halfZ: prop.size.z / 2 };
}

function strips(points: Vec2[], halfWidth: number): Parcel[] {
  return points.slice(1).map((b, i) => {
    const a = points[i]!, dx = b.x - a.x, dz = b.z - a.z;
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(dx, dz),
      halfX: halfWidth, halfZ: Math.hypot(dx, dz) / 2 };
  });
}

/** Fit small public and household uses into the finished verges. Run after the
 * terrain, addresses and lamps have settled, so every seed keeps its access. */
export function placeTownSites(island: IslandData): TownSite[] {
  const scale = island.size / 600, streets = island.streets ?? [];
  const reserved = island.props.map(block);
  const square = (p: Vec2, r: number) => reserved.push({ ...p, halfX:r*scale, halfZ:r*scale, yaw:0 });
  for (const r of [...island.roads, ...makeLocalStreets(island), ...streets]) {
    reserved.push(...strips(r.points, r.width/2 + ('sidewalk' in r ? r.sidewalk : 1.5*scale)));
  }
  for (const s of streets) for (const w of s.walks) reserved.push(...strips([w.from,w.to],w.width/2+.4*scale));
  for (const s of [...island.districtSets ?? [], ...streets.flatMap(s=>s.courts)]) {
    reserved.push(...strips([s.approach.from,s.approach.to],1.4*scale));
    for (const p of s.pieces) square(p.bottom,p.length/scale*.56);
  }
  for (const p of [...island.spawns,...island.relics]) square(p.position,3.5);
  for (const lamp of island.vergeLamps ?? []) square(lamp.foot,.85);
  const farm = island.pois.find(p=>p.id==='hoofington')!.center;
  reserved.push({x:farm.x,z:farm.z+54*scale,halfX:43*scale,halfZ:21*scale,yaw:0});
  const result: TownSite[] = [];
  for (const street of streets) {
    const themes = TOWN_SCENES[street.id];
    if (!themes) continue;
    const obstacles = reserved.filter(p=>street.points.some(q=>
      Math.abs(p.x-q.x)<p.halfX+p.halfZ+18*scale && Math.abs(p.z-q.z)<p.halfX+p.halfZ+18*scale));
    for (const [index,kind] of themes.entries()) {
      const count = street.points.length, target = (index+.53)/themes.length;
      const stations = street.points.map((_,i)=>i).slice(2,-2).sort((a,b)=>Math.abs(a/count-target)-Math.abs(b/count-target));
      findSite: for (const i of stations) {
        const a=street.points[i-1]!, b=street.points[i]!, dx=b.x-a.x, dz=b.z-a.z, len=Math.hypot(dx,dz);
        if (len<.001) continue;
        for (const extra of [0,1.8,3.6]) for (const side of (index%2 ? [-1,1] : [1,-1])) {
          const nx=side*dz/len,nz=-side*dx/len;
          const inset=street.width/2+street.sidewalk+(2.8+extra)*scale;
          const parcel={x:b.x+nx*inset,z:b.z+nz*inset,yaw:Math.atan2(-nx,-nz),halfX:2.8*scale,halfZ:1.8*scale};
          if (obstacles.some(p=>intersects(parcel,p)) || result.some(p=>Math.hypot(p.x-parcel.x,p.z-parcel.z)<12*scale)) continue;
          const y=terrainFaceHeight(island,parcel.x,parcel.z), river=riverAt(parcel,island.river);
          if (y<island.seaLevel+.8*scale || (river.distance<river.width/2+3*scale && y<river.level+scale)) continue;
          const corners=[-1,1].flatMap(u=>[-1,1].map(v=>local(parcel,u*parcel.halfX,v*parcel.halfZ)));
          if (corners.some(q=>Math.abs(terrainFaceHeight(island,q.x,q.z)-y)>.23*scale)) continue;
          result.push({id:'town-'+street.id+'-'+index,street:street.id,kind,x:parcel.x,y,z:parcel.z,yaw:parcel.yaw,variant:result.length});
          break findSite;
        }
      }
    }
  }
  return result;
}

// Fit a gently bending lane through the authored corridor. Adjacent stations
// may drift one step laterally; the two junctions always stay on their host road.
function fitLane(island: IslandData, points: Vec2[], radius: number, blocks: Parcel[]): Vec2[] {
  const scale = island.size / 600, middle = 9, count = middle * 2 + 1;
  const nearby = blocks.filter(p => points.some(q => Math.abs(q.x - p.x) < p.halfX + p.halfZ + 22 * scale &&
    Math.abs(q.z - p.z) < p.halfX + p.halfZ + 22 * scale));
  const parents: number[][] = [], rows: Vec2[][] = [];
  let costs = Array<number>(count).fill(Infinity);
  costs[middle] = 0;
  for (const [i, p] of points.entries()) {
    const a = points[Math.max(0, i - 1)]!, b = points[Math.min(points.length - 1, i + 1)]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const next: number[] = [], back: number[] = [], row: Vec2[] = [];
    const sweep = middle * 1.45 * scale + radius;
    const localBlocks = nearby.filter(block => Math.max(Math.abs(block.x - p.x), Math.abs(block.z - p.z))
      <= sweep + block.halfX + block.halfZ);
    for (let j = 0; j < count; j++) {
      const offset = (j - middle) * 1.45 * scale;
      const q = { x: p.x + (b.z - a.z) / len * offset, z: p.z - (b.x - a.x) / len * offset };
      let best = costs[j]!, prev = j;
      for (const k of [j - 1, j + 1]) if ((costs[k] ?? Infinity) + 5 < best) {
        best = costs[k]! + 5; prev = k;
      }
      const clearance = localBlocks.reduce((closest, block) => Math.min(closest, distance(block, q)), radius);
      const squeeze = (radius - clearance) / scale;
      const wet = Math.max(0, .65 - gridSample(island, q.x, q.z) / scale);
      next.push((i === 0 && j !== middle) ? Infinity : best + .12 * (j - middle) ** 2 +
        350 * (squeeze * squeeze + wet * wet));
      back.push(prev); row.push(q);
    }
    costs = next; rows.push(row); parents.push(back);
  }
  let j = middle;
  const route = points.slice();
  for (let i = points.length - 1; i >= 0; i--) {
    route[i] = rows[i]![j]!;
    j = parents[i]![j]!;
  }
  return route.map((p, i) => i === 0 || i === route.length - 1 ? p : {
    x: (route[i-1]!.x + 2*p.x + route[i+1]!.x) / 4, z: (route[i-1]!.z + 2*p.z + route[i+1]!.z) / 4 });
}

function makeStreet(island: IslandData, plan: StreetPlan, streets: NeighborhoodStreet[], fixed: Parcel[]): NeighborhoodStreet {
  const scale = island.size / 600;
  const knots = plan.knots.map(([x,z]) => ({ x: x * scale, z: z * scale }));
  for (const [i, end] of [0, knots.length - 1].entries()) {
    const road = [...island.roads, ...streets].find(r => r.id === plan.joins[i])!;
    const target = knots[end]!;
    let best = Infinity;
    let fallbackCost = Infinity, fallback = target;
    for (const [j, b] of road.points.entries()) {
      if (!j || ('bridge' in b && b.bridge)) continue;
      const a = road.points[j - 1]!;
      if ('bridge' in a && a.bridge) continue;
      const { t, distance: gap } = segmentProjection(target, a, b);
      if (gap >= best) continue;
      const junction = { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) };
      let deckRise = 0;
      if ('y' in a && 'y' in b) {
        const deck = Number(a.y) + t * (Number(b.y) - Number(a.y));
        const dx = b.x - a.x, dz = b.z - a.z, span = Math.hypot(dx,dz);
        if (span < .001) continue;
        deckRise = Math.max(...[-.5, 0, .5].map(side => Math.abs(deck - gridSample(island,
          junction.x + side * road.width * dz / span, junction.z - side * road.width * dx / span))));
      }
      const clearance = (plan.width / 2 + .7) * scale;
      const margin = fixed.reduce((nearest, p) => Math.max(Math.abs(p.x - junction.x), Math.abs(p.z - junction.z))
        > clearance + p.halfX + p.halfZ ? nearest : Math.min(nearest, distance(p, junction)), clearance);
      if (deckRise > .32 * scale || margin < clearance) {
        // Coarsely sampled terrain can have no flush segment. Still meet the
        // host road at its least obstructed, most level available approach.
        const cost = gap + 45 * Math.max(0, deckRise - .32 * scale) + 60 * (clearance - margin);
        if (cost < fallbackCost) { fallbackCost = cost; fallback = junction; }
        continue;
      }
      best = gap;
      knots[end] = junction;
    }
    if (best === Infinity) knots[end] = fallback;
  }
  return { id: plan.id, name: plan.name, district: plan.district, width: plan.width * scale,
    sidewalk: plan.sidewalk * scale, walks: [], courts: [],
    points: fitLane(island, catmullRom(knots, 2.6 * scale), (plan.width / 2 + plan.sidewalk + 1) * scale, fixed) };
}

function layOutLot(island: IslandData, street: NeighborhoodStreet, parcel: Parcel, lot: Lot,
  address: number, walk: StreetWalk): void {
  const scale = island.size / 600;
  const base = 'street-' + street.id + '-' + address + '-';
  function prop(kind: PropKind, x: number, z: number, w: number, h: number, d: number,
    turn = 0, mass?: number): PropDescriptor {
    const p = local(parcel, x * scale, z * scale);
    const size = { x: w * scale, y: h * scale, z: d * scale };
    const round = ['trampoline', 'tree-oak', 'lamp', 'barrel', 'bush', 'flower'].includes(kind);
    const solid = !['flower', 'bush'].includes(kind);
    const item: PropDescriptor = {
      id: base + kind, kind, streetDistrict: street.district, size,
      transform: { position: { ...p, y: gridSample(island, p.x, p.z) + size.y / 2 }, rotationY: parcel.yaw + turn },
      body: mass ? { type: 'dynamic', mass } : { type: 'static' }, shape: round ? 'cylinder' : 'cuboid',
      lickable: solid, climbable: solid && !mass, breakable: !!mass, collidable: solid,
    };
    // One mailbox per spot: a lot beside a village-street mailbox shares it instead of stacking a second.
    if (kind === 'mailbox' && island.props.some(other => other.kind === 'mailbox' &&
      Math.hypot(other.transform.position.x - p.x, other.transform.position.z - p.z) < 2.4 * scale)) return item;
    island.props.push(item);
    return item;
  }
  street.walks.push(walk);
  if (lot === 'home') {
    let style: typeof HOME_STYLES[number] = HOME_STYLES[(address + (street.id === 'mill' ? 2 : 0)) % HOME_STYLES.length]!;
    // Never pair two identical homes side by side or across a lane. The three painted
    // homes share one footprint, so swapping among them leaves the lot layout untouched.
    const site = local(parcel, 0, -1.8 * scale);
    const nearby = new Set(island.props.filter(o => o.homeStyle &&
      Math.hypot(o.transform.position.x - site.x, o.transform.position.z - site.z) < 24 * scale).map(o => o.homeStyle));
    if (nearby.has(style) && SAME_FOOTPRINT.includes(style))
      style = SAME_FOOTPRINT.find(other => !nearby.has(other)) ?? style;
    const house = prop('house', 0, -1.8, style === 'farmhouse' ? 10 : 8.8, style === 'cottage' ? 7.1 : 8.5, 8.4);
    house.homeStyle = style;
    const side = address % 2 ? -1 : 1;
    prop('mailbox', side * 3.7, 5.4, 1.3, 2.2, 1, side * .12);
    if (address % 3 === 0) prop('bench', -side * 3.2, 4.3, 2, .95, .75, side * .35);
    else prop('fence', -side * 3.5, 5.25, 4.1, 1.45, .35);
    prop(address % 3 === 2 ? 'bush' : 'flower', side * 3.2, 3.2, 1.3, .85, 1);
    if (address % 4 === 1) prop('tree-oak', -side * 6.3, 3.2, 3.3, 5.8, 3.3);
    if (address % 4 === 2) prop('gnome', -side * 2.1, 3.4, .5, .9, .5, .25);
    return;
  }
  if (lot in DOWNTOWN_BUILDING_SIZES) {
    const style = lot as keyof typeof DOWNTOWN_BUILDING_SIZES, size = DOWNTOWN_BUILDING_SIZES[style];
    const shop = prop('shop', 0, -1.85, size.x, size.y, size.z);
    shop.shopStyle = style;
    prop(address % 2 ? 'lamp' : 'planter', size.x / 2 - .6, size.z / 2 + .5,
      address % 2 ? .72 : 1.5, address % 2 ? 7.8 : 1.1, address % 2 ? .72 : 1.5);
    return;
  }
  if (lot === 'playYard') {
    prop('trampoline', 0, -1, 4.8, .85, 4.8);
    prop('bench', -4, 1.8, 2, .95, .75, Math.PI / 2);
    prop('tree-oak', 4.9, -4.3, 4.2, 6.5, 4.2);
    return;
  }
  if (lot === 'freight') {
    prop('container', -.8, -2.5, 12.2, 3.2, 3).color = address % 2 ? 0x4589ba : 0xc95241;
    prop('crate', -3.8, 1.3, 1.6, 1.5, 1.6, .15, 12);
    prop('barrel', -1.7, 1.5, 1.1, 1.55, 1.1, 0, 10);
    prop('pallet-stack', 5.1, 4.25, 2.5, 1.2, 1.8);
    return;
  }
  const kit = COURTS[lot as keyof typeof COURTS];
  const fixtures = ADDRESS_FIXTURES[street.id + '-' + address] ?? [];
  const pieces = [...kit, ...fixtures].map(([model, x, z, length, turn, mount]) => {
    const p = local(parcel, x * scale, z * scale);
    return { model, bottom: { ...p, y: gridSample(island, p.x, p.z) }, length: length * scale,
      yaw: parcel.yaw + (turn ?? 0) * Math.PI / 180, ...(mount && { mount }) };
  });
  street.courts.push({ name: street.name + ' ' + address, district: street.district, pieces,
    approach: { from: walk.from, to: walk.to, landmark: street.name } });
  if (lot === 'boatRepair' || lot === 'pumpHouse') prop('barrel', -4.6, 3.3, 1.1, 1.4, 1.1, 0, 10);
  if (['greengrocer','craneDepot','loadingBay','sawyers','fishMarket'].includes(lot))
    prop('crate', 4.75, 3.4, 1.25, 1.15, 1.25, .16, 11);
}

/** Reserve the original gameplay world first. Lay out addresses by distance along the new
 * streets, facing the actual curb, with enough space for each complete garden or court. */
export function expandNeighborhoods(island: IslandData): void {
  const scale = island.size / 600;
  const farm = island.pois.find(p => p.id === 'hoofington')!.center;
  const meadow = island.props.filter(p => {
    if (!p.wildPlant) return false;
    if (!p.kind.startsWith('tree-')) return true;
    const { x, z } = p.transform.position;
    // The village's eastern oak grove and the mature district trees are landmarks.
    return !p.poiId && Math.hypot(x - farm.x - 54 * scale, z - farm.z + 12 * scale) > 24 * scale;
  });
  const movable = new Set(meadow);
  const fixed = island.props.filter(p => !movable.has(p) && p.kind !== 'crane-jib').map(block);
  for (const stop of roadsideStops(island)) {
    const far = ROADSIDE_GRAVEL.laneEnd * scale;
    fixed.push(...strips([stop.origin, { x: stop.origin.x + stop.normal.x * far,
      z: stop.origin.z + stop.normal.z * far }], ROADSIDE_GRAVEL.laneHalfWidth * scale));
  }
  for (const set of island.districtSets ?? []) {
    fixed.push(...strips([set.approach.from, set.approach.to], 1.3 * scale));
    for (const piece of set.pieces) fixed.push({ ...piece.bottom, yaw: piece.yaw,
      halfX: piece.length / 2, halfZ: piece.length / 2 });
  }
  // Saved Mow-down offers can occupy either side of the south entrance.
  fixed.push({ x: farm.x, z: farm.z + 54 * scale, halfX: 42 * scale, halfZ: 20 * scale, yaw: 0 });
  for (const { position } of [...island.spawns, ...island.relics]) {
    fixed.push({ ...position, yaw: 0, halfX: 3 * scale, halfZ: 3 * scale });
  }
  const streets: NeighborhoodStreet[] = [];
  for (const plan of STREET_PLANS) streets.push(makeStreet(island, plan, streets, fixed));
  island.streets = streets;
  const landing = streets.find(street => street.id === 'landing');
  if (landing && landing.points.length > 8) {
    const approach = landing.points.slice(-8);
    const stations = [0];
    for (let i = 1; i < approach.length; i++) {
      const a = approach[i - 1]!, b = approach[i]!;
      stations.push(stations[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z));
    }
    const start = gridSample(island, approach[0]!.x, approach[0]!.z);
    const endPoint = approach.at(-1)!;
    const end = gridSample(island, endPoint.x, endPoint.z);
    const span = stations.at(-1)!;
    const profile = approach.map((point, i) => ({ ...point, y: start + (end - start) * stations[i]! / span }));
    for (let i = 1; i < profile.length; i++) stampRoad(island, profile[i - 1]!, profile[i]!,
      landing.width + 2 * landing.sidewalk, []);
  }
  const roads = island.roads.flatMap(road => strips(road.points, road.width / 2 + .8 * scale));
  const streetStrips = streets.map(street => strips(street.points, street.width / 2 + street.sidewalk));
  const lanes = streetStrips.flat();
  const parcels: Parcel[] = [];
  // Reserve the short village green for its public uses before its adjoining
  // Mill Lane gardens can occupy both corners.
  const frontageOrder = [...streets.entries()].sort(([, a], [, b]) =>
    Number(b.id === 'green') - Number(a.id === 'green'));
  for (const [index, street] of frontageOrder) {
    const plan = STREET_PLANS[index]!, points = street.points;
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! +
      Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z));
    const length = lengths.at(-1)!;
    const bounds = (p: Parcel) => points.some(q => Math.abs(q.x - p.x) < p.halfX + p.halfZ + 35 * scale &&
      Math.abs(q.z - p.z) < p.halfX + p.halfZ + 35 * scale);
    const obstacles = [...fixed, ...roads, ...lanes].filter(bounds);
    const otherRoads = [...roads, ...streetStrips.filter((_, i) => i !== index).flat()].filter(bounds);
    for (const [bank, lots] of plan.banks.entries()) for (const [j, lot] of lots.entries()) {
      const side = bank === 0 ? -1 : 1;
      const shop = DOWNTOWN_BUILDING_SIZES[lot as keyof typeof DOWNTOWN_BUILDING_SIZES];
      const court = lot in COURTS;
      const halfX = (shop ? shop.x / 2 + .7 : lot === 'freight' ? 7.6 : 6.4) * scale;
      const halfZ = (shop ? shop.z / 2 + 2.3 : court ? 5.6 : 6.8) * scale;
      const address = j * 2 + bank + 1;
      addressSite: for (const extra of [0, 3, 6.5, 9.5, 12]) for (const shift of [0, -2, 2, -4, 4, -7, 7, -10, 10]) {
        const station = 8 * scale + (j + .5) / lots.length * (length - 16 * scale) + shift * scale;
        const i = lengths.findIndex(v => v >= station);
        if (i < 1) continue;
        const a = points[i - 1]!, b = points[i]!, span = lengths[i]! - lengths[i - 1]!;
        const f = (station - lengths[i - 1]!) / span, nx = side * (b.z - a.z) / span, nz = -side * (b.x - a.x) / span;
        const x = a.x + f * (b.x - a.x), z = a.z + f * (b.z - a.z);
        const verge = street.width / 2 + street.sidewalk;
        const setback = verge + halfZ + (extra + (shop ? 1.6 : 2.3)) * scale;
        const parcel = { x: x + nx * setback, z: z + nz * setback, halfX, halfZ, yaw: Math.atan2(-nx, -nz) };
        if (obstacles.some(p => intersects(parcel, p)) || parcels.some(p => intersects(parcel, p))) continue;
        const h = gridSample(island, parcel.x, parcel.z);
        if (h < scale || [-1, 1].some(u => [-1, 1].some(v => {
          const q = local(parcel, u * halfX, v * halfZ);
          return Math.abs(gridSample(island, q.x, q.z) - h) > (court ? .87 : .58) * scale;
        }))) continue;
        const water = riverAt(parcel, island.river);
        if (water.distance < water.width / 2 + halfZ && h < water.level + scale) continue;
        const depth = lot === 'home' ? 2 * scale : shop ? (shop.z / 2 - 2.2) * scale : 0;
        const walk = { from: { x: x + nx * verge, z: z + nz * verge }, to: local(parcel, 0, depth),
          width: (shop ? shop.x : lot === 'home' ? 1.5 : 2.6) * scale };
        const approach = strips([walk.from, walk.to], walk.width / 2)[0]!;
        if (fixed.some(p => intersects(approach, p)) || parcels.some(p => intersects(approach, p)) ||
          otherRoads.some(p => intersects(approach, p))) continue;
        layOutLot(island, street, parcel, lot, address, walk);
        parcels.push(parcel, approach);
        break addressSite;
      }
    }
    // Put a street blade beside the first junction with room to read it from the lane.
    let signed = false;
    for (let i = 3; i < points.length / 2 && !signed; i++) for (const side of [1, -1]) {
      const a = points[i - 1]!, b = points[i]!, yaw = Math.atan2(a.x - b.x, a.z - b.z);
      const offset = side * (street.width / 2 + street.sidewalk + 2.5 * scale);
      const blade = { x: b.x + Math.cos(yaw) * offset, z: b.z - Math.sin(yaw) * offset,
        yaw, halfX: 1.8 * scale, halfZ: .3 * scale };
      // Lot lamps stand at the frontage, outside the parcel rectangles; keep the board clear of their poles.
      if (obstacles.some(p => intersects(blade, p)) || parcels.some(p => intersects(blade, p)) ||
        island.props.some(p => p.kind === 'lamp' && intersects(blade, block(p)))) continue;
      island.props.push({ id: 'street-' + street.id + '-sign', kind: 'sign',
        transform: { position: { x: blade.x, z: blade.z, y: gridSample(island, blade.x, blade.z) + 1.35 * scale },
          rotationY: yaw }, size: { x: 3.6 * scale, y: 2.7 * scale, z: .6 * scale },
        body: { type: 'static' }, shape: 'cuboid', collidable: true, breakable: false, lickable: true, climbable: false });
      parcels.push(blade);
      signed = true;
      break;
    }
  }

  // Transplant generic vegetation out of the new lots. Retain its descriptor and collider ID.
  const occupied = [...lanes, ...parcels, ...island.props.filter(p => p.shopStyle || p.homeStyle).map(block)];
  const padding = meadow.reduce((r, p) => Math.max(r, Math.hypot(p.size.x, p.size.z) / 2), 0) + .4 * scale;
  const onLot = plantClearance(occupied, padding, 16 * scale);
  const blocked = plantClearance([...occupied, ...fixed, ...roads], padding, 16 * scale);
  const crane = island.pois.find(p => p.id === 'crane-yard')!.center;
  const cityPaving = downtownPublicSpaces(island);
  for (const plant of meadow) {
    const pos = plant.transform.position, radius = Math.hypot(plant.size.x, plant.size.z) / 2;
    if (!onLot(pos, radius + .2 * scale)) continue;
    let moved = false;
    for (let ring = 1; ring <= 30 && !moved; ring++) for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI / 12 + ring * .31;
      const q = { x: pos.x + Math.cos(angle) * ring * 4 * scale, z: pos.z + Math.sin(angle) * ring * 4 * scale };
      const h = gridSample(island, q.x, q.z);
      if (h < scale || Math.abs(h - (pos.y - plant.size.y / 2)) > 2.4 * scale ||
        (Math.abs(q.x - crane.x) <= 41 * scale + radius && Math.abs(q.z - crane.z) <= 37 * scale + radius) ||
        downtownPublicSpaceAt(cityPaving, q.x, q.z, radius) ||
        island.pois.some(p => Math.hypot(q.x - p.center.x, q.z - p.center.z) < p.radius * 1.25 + radius) ||
        blocked(q, radius + .4 * scale) ||
        meadow.some(other => other !== plant && (q.x - other.transform.position.x) ** 2 +
          (q.z - other.transform.position.z) ** 2 < (radius + other.size.x / 2) ** 2)) continue;
      Object.assign(pos, q, { y: h + plant.size.y / 2 });
      moved = true;
      break;
    }
  }

  // The field guide and the in-game zone banner recognise the new streets all the way to the curb.
  const n = island.resolution, cell = island.size / (n - 1);
  for (const street of streets) {
    const code = POI_IDS.indexOf(street.district) + 1;
    const radius = street.width / 2 + street.sidewalk + 18 * scale;
    for (const p of street.points) {
      const cx = (p.x + island.size / 2) / cell, cz = (p.z + island.size / 2) / cell, r = radius / cell;
      for (let iz = Math.max(0, Math.ceil(cz - r)); iz <= Math.min(n - 1, Math.floor(cz + r)); iz++)
        for (let ix = Math.max(0, Math.ceil(cx - r)); ix <= Math.min(n - 1, Math.floor(cx + r)); ix++) {
          const k = iz * n + ix;
          if (!island.zoneMap[k] && island.heights[k]! > island.seaLevel &&
              Math.hypot(gridCoordinate(island.size, n, ix) - p.x, gridCoordinate(island.size, n, iz) - p.z) < radius)
            island.zoneMap[k] = code;
        }
    }
  }
}
