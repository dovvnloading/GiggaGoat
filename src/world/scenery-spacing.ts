import { buildingFootprints, foliageHitsBuilding, footprintOverlaps, type Footprint } from './footprints';
import { frontagePlantClearance } from './frontage-layout';
import { makeLocalStreets } from './roads';
import { gridSample, riverAt, terrainFaceHeight } from './terrain';
import type { IslandData, PropDescriptor, PropKind, Vec2 } from './types';
import { makeHoofingtonPlacements } from './visual-hoofington';
import { makeDowntownPlacements } from './visual-downtown';
import { mountainTierSites } from './visual-mountain';
import { downtownPublicSpaces } from './downtown-public-space';
import {
  HOOFINGTON_FIELD_ENTRANCES,
  HOOFINGTON_YARD_ENTRANCES,
  HOOFINGTON_HAUL_LANE,
  HOOFINGTON_HAUL_CONNECTOR,
  HOOFINGTON_HAUL_DROP_APRON,
  HOOFINGTON_FRONT_WALKS,
} from './hoofington-entrances';
import { PINES_LOG_ENTRY_LENGTH } from './pines-log-access';
import { placeIslandHappenings } from '../core/IslandHappenings';
import { gigBoardPosition } from './gig-board-sites';
import { collision } from './district-kit';
import { isIslandTree, treePaving } from './tree-paving';
import { plantingPaving } from './planting-paving';

interface Space extends Footprint {
  bottom: number;
  top: number;
}
const plants = new Set<PropKind>([
  'tree-pine',
  'tree-oak',
  'bush',
  'fern',
  'mushroom',
  'flower',
  'grass-tuft',
  'stump',
]);
const tree = (p: PropDescriptor) => p.kind === 'tree-pine' || p.kind === 'tree-oak';
const looseBale = (p: PropDescriptor) => p.kind === 'hay-bale' && /^(detail-)?hoofington-hay-bale-\d+$/.test(p.id);

/** Loose pieces are placed after the fixed architecture, street furniture and
 * walkways are known. Keep their identities, mission anchors and RNG sequence. */
export function spaceLooseScenery(island: IslandData) {
  const scale = island.size / 600,
    cell = 16 * scale;
  const grid = new Map<string, Space[]>();
  function cells(p: Footprint, visit: (key: string) => void) {
    const c = Math.abs(Math.cos(p.yaw)),
      s = Math.abs(Math.sin(p.yaw));
    const w = (p.sx * c + p.sz * s) / 2,
      d = (p.sx * s + p.sz * c) / 2;
    for (let x = Math.floor((p.x - w) / cell); x <= Math.floor((p.x + w) / cell); x++)
      for (let z = Math.floor((p.z - d) / cell); z <= Math.floor((p.z + d) / cell); z++) visit(x + ',' + z);
  }
  function reserve(p: Space) {
    cells(p, (key) => {
      const list = grid.get(key);
      if (list) list.push(p);
      else grid.set(key, [p]);
    });
  }
  function occupied(p: Space) {
    let hit = false;
    cells(p, (key) => {
      if (!hit)
        hit =
          grid
            .get(key)
            ?.some(
              (q) =>
                q.top > p.bottom + 0.02 * scale &&
                p.top > q.bottom + 0.02 * scale &&
                Math.abs(q.x - p.x) + Math.abs(q.z - p.z) < q.sx + q.sz + p.sx + p.sz &&
                footprintOverlaps(q, p)
            ) ?? false;
    });
    return hit;
  }
  const bounds = (p: PropDescriptor): Space => ({
    x: p.transform.position.x,
    z: p.transform.position.z,
    sx: p.size.x,
    sz: p.size.z,
    yaw: p.transform.rotationY,
    bottom: p.transform.position.y - p.size.y / 2,
    top: p.transform.position.y + p.size.y / 2,
  });
  const ground = (p: Vec2) => terrainFaceHeight(island, p.x, p.z);
  const paved = treePaving(island);
  const onPaving = plantingPaving(island);
  const buildings = buildingFootprints(island.props);
  const trunkOnPaving = (p: Vec2) => paved(p.x, p.z, ground(p), .25 * scale);
  // Reserved delivery stock and clear street addresses retain their sites.
  const loose = island.props.filter(p => {
    if (isIslandTree(p) && trunkOnPaving(p.transform.position)) return true;
    if (p.streetDistrict || p.id.startsWith('roadside-') || (p.poiId === 'whispering-pines' && p.kind === 'fern'))
      return false;
    return plants.has(p.kind) || p.kind === 'gnome' || looseBale(p) || p.kind === 'stepping-stone' ||
      (p.kind === 'planter' && p.poiId === 'hoofington') ||
      (p.kind === 'rock' && p.id.startsWith('detail-old-lighthouse-'));
  });
  const moving = new Set(loose);
  for (const solid of island.colliders) {
    if (solid.shape === 'heightfield' || !solid.id.startsWith('the-dam-wall')) continue;
    const { position, rotationY } = solid.transform;
    reserve({
      ...position,
      yaw: rotationY,
      sx: solid.size.x,
      sz: solid.size.z,
      bottom: position.y - solid.size.y / 2,
      top: position.y + solid.size.y / 2,
    });
  }
  for (const piece of [...makeHoofingtonPlacements(island), ...makeDowntownPlacements(island)]) {
    if (piece.source) continue;
    const { position, size, yaw } = piece;
    reserve({
      ...position,
      sx: size.x,
      sz: size.z,
      yaw,
      bottom: position.y - size.y / 2,
      top: position.y + size.y / 2,
    });
  }
  for (const p of island.props)
    if (!moving.has(p)) {
      const box = bounds(p);
      // Leave the same half-metre working space as the yard interaction volumes.
      if (p.kind === 'silo') {
        box.sx += 4 * scale;
        box.sz += 4 * scale;
      }
      if (p.kind === 'lamp' || p.kind === 'trampoline') {
        box.sx += 1;
        box.sz += 1;
      }
      if (p.kind === 'fern' && p.poiId === 'whispering-pines') {
        box.sx = Math.max(3, box.sx);
        box.sz = Math.max(3, box.sz);
        box.bottom = -Infinity;
        box.top = Infinity;
      }
      if (p.kind === 'cave-mouth') {
        const reach = box.sz / 2 + 1.5 * scale;
        reserve({
          ...box,
          x: box.x + Math.sin(box.yaw) * reach,
          z: box.z + Math.cos(box.yaw) * reach,
          sx: box.sx + 2 * scale,
          sz: 5 * scale,
          bottom: box.bottom - 3 * scale,
          top: box.top,
        });
      }
      reserve(box);
    }
  for (const set of [...(island.districtSets ?? []), ...(island.streets?.flatMap((s) => s.courts) ?? [])]) {
    for (const p of set.pieces) {
      const [w, h, d] = collision[p.model].span;
      reserve({
        ...p.bottom,
        sx: w! * p.length,
        sz: d! * p.length,
        yaw: p.yaw,
        bottom: p.bottom.y,
        top: p.bottom.y + h! * p.length,
      });
    }
  }
  function corridor(a: Vec2, b: Vec2, width: number, ay: number, by: number) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      length = Math.hypot(dx, dz);
    if (length < 0.01) return;
    reserve({
      x: (a.x + b.x) / 2,
      z: (a.z + b.z) / 2,
      sx: width,
      sz: length,
      yaw: Math.atan2(dx, dz),
      bottom: Math.min(ay, by) - 0.22 * scale,
      top: Math.max(ay, by) + 2.4 * scale,
    });
  }
  for (const r of [...island.roads, ...(island.damCarriageways ?? []), ...makeLocalStreets(island)]) {
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1]!,
        b = r.points[i]!;
      corridor(a, b, r.width, a.y, b.y);
    }
  }
  for (const set of [...(island.districtSets ?? []), ...(island.streets?.flatMap((s) => s.courts) ?? [])]) {
    const { from, to } = set.approach;
    corridor(from, to, 3.2 * scale, ground(from), ground(to));
  }
  const farm = island.pois.find((p) => p.id === 'hoofington')!.center;
  for (const rect of [
    ...HOOFINGTON_FIELD_ENTRANCES,
    ...HOOFINGTON_YARD_ENTRANCES,
    HOOFINGTON_HAUL_LANE,
    HOOFINGTON_HAUL_CONNECTOR,
    HOOFINGTON_HAUL_DROP_APRON,
  ]) {
    reserve({
      x: farm.x + rect.x * scale,
      z: farm.z + rect.z * scale,
      sx: (rect.length + 1) * scale,
      sz: (rect.width + 1) * scale,
      yaw: 0,
      bottom: -Infinity,
      top: Infinity,
    });
  }
  for (const walk of HOOFINGTON_FRONT_WALKS) {
    let previous = { x: farm.x + walk.side * 3.4 * scale, z: farm.z + walk.entryZ * scale };
    for (const [x, z] of walk.points) {
      const next = { x: farm.x + walk.side * x * scale, z: farm.z + z * scale };
      corridor(previous, next, 2.15 * scale, ground(previous), ground(next));
      previous = next;
    }
  }
  // The launch has a wide basket and drifts downwind as it rises and lands.
  reserve({
    x: farm.x - 15 * scale,
    z: farm.z + 40 * scale,
    sx: 13 * scale,
    sz: 14 * scale,
    yaw: 0,
    bottom: -Infinity,
    top: Infinity,
  });
  for (const p of downtownPublicSpaces(island))
    reserve({
      x: (p.left + p.right) / 2,
      z: (p.near + p.far) / 2,
      sx: p.right - p.left,
      sz: p.far - p.near,
      yaw: 0,
      bottom: -Infinity,
      top: Infinity,
    });
  const log = island.props.find((p) => p.kind === 'log-bridge' && p.poiId === 'whispering-pines');
  if (log)
    reserve({
      ...bounds(log),
      sx: 2.6 * scale,
      sz: log.size.z + 2 * PINES_LOG_ENTRY_LENGTH * scale,
      bottom: -Infinity,
      top: Infinity,
    });
  for (const street of island.streets ?? []) {
    for (let i = 1; i < street.points.length; i++) {
      const a = street.points[i - 1]!,
        b = street.points[i]!;
      corridor(a, b, street.width + 2 * street.sidewalk, ground(a), ground(b));
    }
    for (const w of street.walks) corridor(w.from, w.to, w.width, ground(w.from), ground(w.to));
  }
  for (const s of island.townSites ?? [])
    reserve({ ...s, sx: 4.6 * scale, sz: 2.5 * scale, bottom: s.y - 0.2 * scale, top: s.y + 3 * scale });
  for (const l of island.vergeLamps ?? [])
    reserve({
      ...l.foot,
      sx: 0.9 * scale,
      sz: 0.9 * scale,
      yaw: 0,
      bottom: l.foot.y - 0.1 * scale,
      top: l.foot.y + 5 * scale,
    });
  const boards = island.pois.map((p) => gigBoardPosition(island, p));
  for (const site of placeIslandHappenings(island, boards))
    reserve({ ...site.position, sx: 4.8 * scale, sz: 4.8 * scale, yaw: 0, bottom: -Infinity, top: Infinity });
  const onCourt = frontagePlantClearance(island);
  for (const { foot } of mountainTierSites(island)) {
    const width = 2 * (foot.radius + 1.6 * scale);
    reserve({
      ...foot,
      yaw: 0,
      sx: width,
      sz: width,
      bottom: ground(foot) - 0.25 * scale,
      top: ground(foot) + 5 * scale,
    });
  }
  const summit = island.pois.find((p) => p.id === 'mt-gigga')!.center;
  const anchors = island.props
    .filter((p) => p.poiId === 'mt-gigga' && !plants.has(p.kind))
    .map((p) => p.transform.position);
  const forbidden = new Map<string, Vec2[]>();
  const range = 5 * scale,
    upperWater = island.river.slice(0, 5);
  for (const p of [...anchors, ...island.roads.flatMap((r) => r.points)]) {
    if (Math.hypot(p.x - summit.x, p.z - summit.z) > 108 * scale) continue;
    for (let i = Math.floor((p.x - range) / range); i <= Math.floor((p.x + range) / range); i++)
      for (let j = Math.floor((p.z - range) / range); j <= Math.floor((p.z + range) / range); j++) {
        const key = i + ',' + j,
          list = forbidden.get(key);
        if (list) list.push(p);
        else forbidden.set(key, [p]);
      }
  }
  let terraces: Vec2[] | undefined;

  const tierPlant = (p: PropDescriptor) =>
    p.id.startsWith('detail-mt-gigga-') && (p.kind === 'tree-pine' || p.kind === 'bush');
  function tierSite(x: number, z: number) {
    const r = Math.hypot(x - summit.x, z - summit.z) / scale;
    if (
      ![
        [22, 38],
        [45, 56],
        [63, 74],
        [81, 100],
      ].some(([lo, hi]) => r >= lo! && r <= hi!)
    )
      return false;
    const step = 1.5 * scale;
    const dx = gridSample(island, x + step, z) - gridSample(island, x - step, z);
    const dz = gridSample(island, x, z + step) - gridSample(island, x, z - step);
    if (
      Math.hypot(dx, dz) >= step ||
      (forbidden.get(Math.floor(x / range) + ',' + Math.floor(z / range)) ?? []).some(
        (p) => (x - p.x) ** 2 + (z - p.z) ** 2 < range * range
      )
    )
      return false;
    const water = riverAt({ x, z }, upperWater);
    return water.distance > water.width / 2 + 1.7 * scale;
  }
  // Settle mature crowns and larger stock first, then fit understory and small objects.
  loose.sort((a, b) => Number(tree(b)) - Number(tree(a)) || b.size.x * b.size.z - a.size.x * a.size.z);
  for (const prop of loose) {
    const original = bounds(prop),
      gap = 0.09 * scale,
      box = { ...original, sx: original.sx + gap, sz: original.sz + gap };
    const radius = Math.hypot(box.sx, box.sz) / 2;
    const onTier = tierPlant(prop);
    const needsSoil = isIslandTree(prop);
    const lowPlant = !needsSoil && plants.has(prop.kind);
    const surfaceBlocked = (site: Space) => onCourt(site.x, site.z, radius) ||
      (needsSoil && !!trunkOnPaving(site)) ||
      (lowPlant && Math.abs(site.bottom - ground(site)) < .5 * scale && onPaving(site, radius)) ||
      ((needsSoil || prop.kind === 'bush') && foliageHitsBuilding(site, buildings, .15 * scale));
    if (!occupied(box) && !surfaceBlocked(box) && (!onTier || tierSite(box.x, box.z))) {
      reserve(original);
      continue;
    }
    const originGround = ground(original);
    const lift = original.bottom - gridSample(island, original.x, original.z);
    const maxGrade = tree(prop) ? 0.54 : 0.42,
      step = Math.max(0.42 * scale, Math.min(1.5 * scale, radius * 0.56));
    if (onTier) {
      if (!terraces) {
        terraces = [];
        for (let u = -100; u <= 100; u += 1.35)
          for (let v = -100; v <= 100; v += 1.35) {
            const x = summit.x + u * scale,
              z = summit.z + v * scale;
            if (tierSite(x, z)) terraces.push({ x, z });
          }
      }
      let best = Infinity,
        seat: { x: number; y: number; z: number } | undefined;
      for (const p of terraces) {
        const dist = (p.x - original.x) ** 2 + (p.z - original.z) ** 2;
        if (dist >= best) continue;
        const y = terrainFaceHeight(island, p.x, p.z);
        // A sharp change across the cell leaves too little level ground for the roots.
        if (Math.abs(y - gridSample(island, p.x, p.z)) > 0.22 * scale) continue;
        const score = dist + 4 * (y - originGround) ** 2;
        if (score >= best) continue;
        const test = { ...box, ...p, bottom: y, top: y + prop.size.y };
        if (occupied(test) || surfaceBlocked(test)) continue;
        best = score;
        seat = { ...p, y: y + prop.size.y / 2 };
      }
      if (seat) {
        Object.assign(prop.transform.position, seat);
        reserve(bounds(prop));
        continue;
      }
    }
    let found = false;
    for (let ring = 1; ring * step <= 38 * scale && !found; ring++) {
      const samples = Math.min(64, Math.max(12, ring * 6));
      for (let j = 0; j < samples; j++) {
        const angle = (j * 2 * Math.PI) / samples + ring * 0.37,
          reach = ring * step;
        box.x = original.x + reach * Math.cos(angle);
        box.z = original.z + reach * Math.sin(angle);
        const y = ground(box);
        const sampled = gridSample(island, box.x, box.z);
        box.bottom = tree(prop)
          ? prop.poiId === 'the-dam'
            ? sampled
            : Math.min(y, sampled + 0.2 * scale)
          : Math.min(y, sampled) + Math.min(0.3 * scale, lift);
        box.top = box.bottom + prop.size.y;
        if (
          y < island.seaLevel + 0.35 * scale ||
          Math.abs(y - originGround) > Math.max(2 * scale, reach * 0.38) ||
          occupied(box) ||
          surfaceBlocked(box) ||
          (looseBale(prop) && box.x > farm.x - 27 * scale)
        )
          continue;
        if (onTier && !tierSite(box.x, box.z)) continue;
        const river = riverAt(box, island.river);
        if (river.distance < river.width / 2 + radius && y < river.level + scale) continue;
        if (
          [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ].some(
            ([dx, dz]) =>
              Math.abs(terrainFaceHeight(island, box.x + dx! * radius, box.z + dz! * radius) - y) >
              maxGrade * radius + 0.1 * scale
          )
        )
          continue;
        const at = prop.transform.position;
        at.x = box.x;
        at.z = box.z;
        at.y = box.bottom + prop.size.y / 2;
        found = true;
        break;
      }
    }
    reserve(bounds(prop));
  }
}
