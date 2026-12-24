import { copperClaw, DINING_TABLES, SUPPER_TABLES } from './copper-claw';
import { districtSets } from './district-sets';
import type { IslandData, PoiId, Vec2, Vec3 } from './types';
import { terrainSurfaceHeight } from './terrain';

export type SyncNpcCapsule = (id: string, foot: Vec3, height: number, radius: number, active: boolean) => void;

export interface IslandGuest {
  id: string;
  role: string;
  location: string;
  height: number;
  position: Vec3;
  yaw: number;
  seated?: boolean;
  seatedHeight?: number;
  walkTo?: Vec2;
}

/** Everybody starts their day at a different moment. */
export const guestPhase = (index: number): number => index * 2.731;

/**
 * Where somebody on a stroll is after `time` seconds: `along` runs from 0 at their own spot to 1 at the far end.
 * `turn` counts half turns and `weight` is how much of a walk it is right now.
 */
export function stroll(guest: IslandGuest, phase: number, time: number): { along: number; turn: number; travelled: number; weight: number } | undefined {
  const end = guest.walkTo, distance = end && Math.hypot(end.x - guest.position.x, end.z - guest.position.z);
  if (!distance) return;
  const smooth = (t: number, a: number, b: number): number => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
  const movingTime = distance / (guest.height * (guest.id === 'seafront-jogger' ? .88 : .49)), pause = 2.2 + phase % 2.1, leg = movingTime + pause;
  const clock = (time + phase) % (2 * leg), back = clock >= leg, t = clock % leg, u = Math.min(t / movingTime, 1);
  // Ease only at the ends so most of the stride runs at a steady speed.
  const ease = .12, r = u < ease ? u * u / (2 * ease) : u > 1 - ease ? 1 - ease - (1 - u) * (1 - u) / (2 * ease) : u - ease / 2, progress = r / (1 - ease);
  return { along: back ? 1 - progress : progress, turn: Number(back) + smooth((t - movingTime) / pause, .23, .88), travelled: distance * (Number(back) + progress) / guest.height, weight: Math.min(1, u / ease, (1 - u) / ease) };
}

// Each bench has two place settings. Leave the centre aisle and kitchen pass clear.
const dinnerParties = [
  // Final column is the crown height above the seat across the animated dining clip, in model units.
  ['dinner-reservation', 'Dinner guest', 1.59, SUPPER_TABLES.window, -1, .866],
  ['supper-club-penguin', 'Supper club regular', 1.49, SUPPER_TABLES.window, 1, .825],
  ['harbor-pilot', 'Visiting harbor pilot', 1.48, SUPPER_TABLES.veranda, -1, .876],
  ['striped-deckhand', 'Deckhand on shore leave', 1.74, SUPPER_TABLES.veranda, 1, .761],
  ['bandana-tabby', 'Orchard hand at supper', 1.67, SUPPER_TABLES.parasol, -1, .638],
  ['ferry-passenger', 'Ferry passenger', 1.40, SUPPER_TABLES.parasol, 1, .763],
] as const;

const townspeople: ReadonlyArray<readonly [
  id: string, role: string, height: number, district: PoiId, site: string, walk?: number,
]> = [
  ['field-recordist', 'Field recordist', 1.56, 'whispering-pines', 'Ranger bivouac'],
  ['trail-scout', 'Trail scout', 1.54, 'mt-gigga', 'Switchback trailhead', 5.8],
  ['boardwalk-skater', 'Promenade skater', 1.55, 'baa-ardwalk', 'Promenade parasols', 4.4],
  ['paddle-club-regular', 'Paddle club route guide', 1.61, 'baa-ardwalk', 'Paddle club'],
  ['bell-collar-kitten', 'Lemonade customer', 1.12, 'baa-ardwalk', 'Lemonade terrace'],
  ['garden-forager', 'Kitchen garden grower', 1.42, 'hoofington', 'Seed packing bench'],
  ['gingham-mouse', 'Market shopper', 1.38, 'downtown-bleatsville', 'Street market'],
  ['produce-mascot', 'Farm stand greeter', 1.57, 'hoofington', 'Harvest stand'],
  ['port-foreman', 'Port foreman', 1.92, 'crane-yard', 'Loader apron'],
  ['boardwalk-listener', 'Music fan', 1.38, 'downtown-bleatsville', 'Town square seating'],
  ['seafront-jogger', 'Seafront jogger', 1.43, 'baa-ardwalk', 'Seaside picnic', 7.5],
  ['junior-paddler', 'Junior paddler', 1.02, 'baa-ardwalk', 'Beach hire hut'],
];

export function islandGuests(island: IslandData, pavedHeight = (_x: number, _z: number) => -Infinity): IslandGuest[] {
  const { origin, scale } = copperClaw(island);
  const result: IslandGuest[] = [];
  function onDeck(id: string, role: string, height: number, x: number, y: number, z: number, yaw: number, seatFraction?: number) {
    result.push({ id, role, height: height * scale, location: 'The Copper Claw', yaw,
      seated: seatFraction !== undefined, seatedHeight: seatFraction === undefined ? undefined : seatFraction * height * scale,
      position: { x: origin.x + x * scale, y: origin.y + y * scale, z: origin.z + z * scale } });
  }
  for (const [id, role, height, table, side, seatFraction] of dinnerParties) {
    const [x, z] = DINING_TABLES[table];
    onDeck(id, role, height, x + side * .38, .56, z + side * .975, (side > 0 ? Math.PI : 0) + .12, seatFraction);
  }
  onDeck('pier-painter', 'Harbor watercolorist', 1.47, -6.72, 0, 15.52, -1.12);
  onDeck('sailor-gull', 'Tide watcher', 1.42, 8.5, 0, 17.30, .23);

  const sites = [...(island.districtSets ?? districtSets(island)), ...(island.streets ?? []).flatMap(s => s.courts)];
  const used = new Set<string>();
  const reserved = new Set(townspeople.map(t => t[4]));
  const floor = (x: number, z: number) => Math.max(terrainSurfaceHeight(island, x, z), pavedHeight(x, z));
  for (const [i, [id, role, height, district, preferred, walk]] of townspeople.entries()) {
    const free = (s: typeof sites[number]) => !used.has(s.name) && !reserved.has(s.name);
    const site = sites.find(s => s.name === preferred) ??
      sites.find(s => s.district === district && free(s)) ?? sites.find(free);
    // On very small islands a district can run out of clear approaches.
    if (!site) {
      onDeck(id, role, height, -6.6 + (i % 6) * 3.05, .012, i < 6 ? 1.15 : 17.6,
        i < 6 ? Math.PI : 0);
      continue;
    }
    used.add(site.name);
    const { from, to } = site.approach;
    const dx = from.x - to.x, dz = from.z - to.z;
    const length = Math.hypot(dx, dz);
    let x = to.x, z = to.z;
    if (!walk && length > 0) {
      // The plaza edging can cross a standing mark. Find room for both shoes on one surface.
      const tx = dx / length, tz = dz / length, half = height * scale * .19;
      let best = Infinity;
      // The foreman's mark sits at the loader's bucket: he stands a step back from it.
      const marks = id === 'port-foreman'
        ? [[.62, 0], [.6, -.18], [.6, .18]] as const
        : [[0, 0], [.3, 0], [0, -.3], [0, .3], [.55, -.35], [.55, .35]] as const;
      for (const [along, side] of marks) {
        const alongMetres = Math.min(along * scale, length * .4);
        const cx = to.x + tx * alongMetres - tz * side * scale, cz = to.z + tz * alongMetres + tx * side * scale;
        const samples = [floor(cx, cz), floor(cx - tz*half, cz + tx*half), floor(cx + tz*half, cz - tx*half),
          floor(cx + tx*half*.55, cz + tz*half*.55), floor(cx - tx*half*.55, cz - tz*half*.55)];
        const range = Math.max(...samples) - Math.min(...samples);
        if (range < best) { best = range; x = cx; z = cz; }
        if (best < .024 * scale) break;
      }
    }
    const guest: IslandGuest = { id, role, location: site.name, height: height * scale,
      position: { x, y: floor(x, z), z }, yaw: Math.atan2(-dx, -dz) };
    if (id === 'produce-mascot') guest.yaw += Math.PI;
    // The district generator validates the full approach against scenery, slopes and water.
    // Stay on its public end and leave room where it joins the road.
    if (walk && length > 1.4 * scale) {
      const fraction = Math.min(.68, walk * scale / length);
      guest.walkTo = { x: to.x + dx * fraction, z: to.z + dz * fraction };
      guest.yaw = Math.atan2(dx, dz);
    }
    result.push(guest);
  }
  return result;
}
