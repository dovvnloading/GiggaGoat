import { MARKET_CART_COURSE } from '../world/downtown-public-space';
import { makeLocalStreets } from '../world/roads';
import { terrainFaceHeight, segmentProjection } from '../world/terrain';
import { isInsideDowntownInfillFootprint } from '../world/visual-downtown';
import type { IslandData, Vec2, Vec3 } from '../world/types';
import type { HappeningSite } from './IslandHappenings';

export const TOWN_SECRETS = [
  [
    'pumpkin',
    'Pumpkin Bowling',
    'A pumpkin faces three suspiciously tidy milk bottles.',
    'Headbutt the pumpkin down the lane. Aim along the bottle rack.',
    'A dairy strike!',
  ],
  [
    'sock',
    'The Great Sock Escape',
    'One red sock is under an alarming amount of tension.',
    'Lick the red sock, back away while holding Lick, then release.',
    'Special delivery to the laundry basket.',
  ],
  [
    'tractor',
    'The Tractor That Hiccups',
    'The spare tractor motor has a cap that barely fits.',
    'Give the flywheel three quick headbutts before it winds down.',
    'The motor fired. There goes the cap!',
  ],
  [
    'egg',
    'An Egg With Trust Issues',
    'The nest and the empty eggcup make a pair.',
    'Lick the egg. Walk it to the striped cup. Running or jumping will drop it.',
    'One intact breakfast.',
  ],
  [
    'sunflower',
    'Thirsty Giant',
    'A watering can hangs over three very small pots.',
    'Hold Lick on the can and walk it slowly along all three pots.',
    'That last seed was a sunflower giant.',
  ],
  [
    'scarecrow',
    'Grandmother’s Hoofsteps',
    'This scarecrow never seems to be where you left it.',
    'Stay by its flat stone and look away. Catch it looking at you up close.',
    'Caught red-handed. Or straw-handed.',
  ],
  [
    'striker',
    'Hayloft High Striker',
    'Someone wired a feed scale to a brass dinner bell.',
    'Jump and land on the red pedal to throw the weight into the bell.',
    'Dinner is officially too loud.',
  ],
  [
    'churn',
    'Butter by the Lap',
    'The cream churn has a hoof-worn circle around it.',
    'Walk a full lap around the churn without cutting through the middle.',
    'One lap of locally churned butter.',
  ],
  [
    'apple',
    'Newton’s Lunch',
    'One apple is hanging over a rather small target.',
    'Headbutt the trunk. Get under the falling apple before it lands.',
    'Newton owes you lunch.',
  ],
  [
    'regatta',
    'Rain Gutter Regatta',
    'A walnut boat sits in a gutter with three foot pumps.',
    'Step on the three blue pumps from the striped end to the checkered end.',
    'The smallest boat in town wins the cup.',
  ],
  [
    'echo',
    'Wrong Number',
    'Two brass speaking tubes point at an empty patch of street.',
    'Bleat into the red horn. Reach the blue horn before your echo fades.',
    'You answered your own call.',
  ],
  [
    'pedals',
    'Noni’s Floor Solo',
    'Three old effects pedals are still patched into an amp.',
    'Watch the amp lamps. Step on the matching pedals in that order.',
    'Noni just gave the sidewalk a solo.',
  ],
  [
    'biscuit',
    'EAP’s Most Wanted Shortbread',
    'The bakery press has a suspiciously goat-sized plate.',
    'Headbutt the lever, then stand in front of the press before it stamps.',
    'Your face is wanted on a biscuit.',
  ],
  [
    'photo',
    'The Passport Photobomber',
    'The unattended street camera insists it sees two subjects.',
    'Stand still on the brass footprints until the shutter clicks.',
    'Look who slipped into the photo.',
  ],
  [
    'hydrant',
    'The Upstairs Fountain',
    'A brass valve rattles beside a slotted drain.',
    'Lick the hydrant valve. Get onto the drain before the pressure peaks.',
    'Express trip to the second floor!',
  ],
  [
    'magnet',
    'Keys to the Underworld',
    'There is something brass at the bottom of the storm drain.',
    'Hold Lick to sweep the inspection magnet. Release when it crosses the key.',
    'The sewer returned a skeleton key.',
  ],
  [
    'saturn',
    'Saturn Between Buildings',
    'Three crooked brass rings stand beside a blue viewing stone.',
    'Stand on the blue stone and look through the rings until they line up.',
    'A pocket-sized Saturn, hiding in plain sight.',
  ],
  [
    'foley',
    'The Six-Inch Monster Movie',
    'A tiny cinema shares a cart with a thunder sheet.',
    'Headbutt the sheet for thunder, then bleat into the horn for the monster.',
    'Thunder by goat. Monster also by goat.',
  ],
  [
    'zip',
    'Priority Goat Mail',
    'The parcel trolley has one extra strap hanging down.',
    'Hold Lick on the striped trolley handle and ride it to the far post.',
    'Parcel delivered with horns attached.',
  ],
  [
    'ducks',
    'The Duck Commute',
    'A clockwork duck is waiting at the wrong end of its crossing.',
    'Bleat beside the duck, then walk it to the nest. Stay close and let it catch up.',
    'The evening duck service has arrived.',
  ],
] as const;

export type TownId = (typeof TOWN_SECRETS)[number][0];
export type TownEntry = (typeof TOWN_SECRETS)[number];
export interface TownSite {
  entry: TownEntry;
  at: Vec3;
  yaw: number;
  scale: number;
  district: 'hoofington' | 'downtown-bleatsville';
}

// Blueprint offsets put farm toys in working yards and street toys along the shopping blocks.
const preferences = [
  [12, -15],
  [-18, -23],
  [41, -12],
  [44, -6],
  [19, 24],
  [-33, 19],
  [-35, 6],
  [-24, 4],
  [41, 19],
  [14, 36],
  [-12, 45],
  [0, 0],
  [0, 0],
  [10, -24],
  [-10, -28],
  [12, 27],
  [-20, -47],
  [12, -42],
  [-28, 15],
  [17, 46],
] as const;

export function townWorld(s: TownSite, x: number, z: number): Vec2 {
  const c = Math.cos(s.yaw),
    n = Math.sin(s.yaw);
  return { x: s.at.x + (c * x + n * z) * s.scale, z: s.at.z + (c * z - n * x) * s.scale };
}

export function placeTownSecrets(
  island: IslandData,
  shops: readonly HappeningSite[],
  avoid: readonly Vec2[],
): TownSite[] {
  const sites: TownSite[] = [],
    scale = island.size / 600;
  for (const district of ['hoofington', 'downtown-bleatsville'] as const) {
    const centre = island.pois.find(p => p.id === district)?.center;
    if (!centre) continue;
    const cartCourse = district === 'downtown-bleatsville' ? {
      start: { x: centre.x + MARKET_CART_COURSE.homeX * scale, z: centre.z + MARKET_CART_COURSE.z * scale },
      finish: { x: centre.x + (MARKET_CART_COURSE.rampX - 8) * scale, z: centre.z + MARKET_CART_COURSE.z * scale },
      halfWidth: MARKET_CART_COURSE.rampHalfWidth * scale,
    } : undefined;
    const nearTown = (p: Vec2) => Math.abs(p.x - centre.x) < 100 * scale && Math.abs(p.z - centre.z) < 100 * scale;
    const boxes = [
      ...island.props.filter(p => p.collidable || p.size.y > 1.3 * scale),
      ...island.colliders.filter(c => c.shape !== 'heightfield'),
    ]
      .filter(p => nearTown(p.transform.position))
      .map(p => ({
        p: p.transform.position,
        x: p.size.x / 2,
        z: p.size.z / 2,
        c: Math.cos(p.transform.rotationY),
        n: Math.sin(p.transform.rotationY),
      }));
    const roads = [...island.roads, ...makeLocalStreets(island)]
      .flatMap(r => r.points.slice(1).map((b, i) => ({ a: r.points[i]!, b, w: r.width / 2 })))
      .filter(r => nearTown(r.a) || nearTown(r.b));
    for (const [i, entry] of TOWN_SECRETS.entries()) {
      if (i < 10 !== (district === 'hoofington')) continue;
      const shop =
        entry[0] === 'pedals'
          ? shops.find(s => s.definition.id === 'needle-drop')
          : entry[0] === 'biscuit'
            ? shops.find(s => s.definition.id === 'honey-rolls')
            : undefined;
      const [px, pz] = preferences[i]!;
      const landmarks: Partial<Record<TownId, string>> = {
        pumpkin: 'Roadside pumpkin cart',
        tractor: 'Tractor yard',
        egg: 'Tractor yard',
        churn: 'Seed packing bench',
        apple: 'Orchard picking row',
        echo: 'Town square seating',
        photo: 'Cafe delivery',
        magnet: 'Market service court',
        saturn: 'Pocket garden',
        zip: 'Delivery alley',
        ducks: 'Street market',
      };
      const landmark = island.districtSets?.find(set => set.district === district && set.name === landmarks[entry[0]]);
      const anchor = shop?.position ?? landmark?.approach.to ?? { x: centre.x + px * scale, z: centre.z + pz * scale };
      let placed = false;
      for (let ring = 0; ring < 22 && !placed; ring++) {
        const count = ring === 0 ? 1 : 12 + ring * 2;
        for (let j = 0; j < count && !placed; j++) {
          const angle = (j * 2 * Math.PI) / count + ring * 0.59;
          const at = {
            x: anchor.x + Math.cos(angle) * ring * 2.1 * scale,
            y: 0,
            z: anchor.z + Math.sin(angle) * ring * 2.1 * scale,
          };
          const yaw = shop?.yaw ?? Math.atan2(centre.x - at.x, centre.z - at.z);
          if (shop && ((at.x - centre.x) * (shop.position.x - centre.x) < 0 || Math.abs(at.x - centre.x) > 16 * scale))
            continue;
          if (
            avoid.some(b => Math.hypot(at.x - b.x, at.z - b.z) < (shop ? 4.2 : 8.0) * scale) ||
            sites.some(s => Math.hypot(at.x - s.at.x, at.z - s.at.z) < 8.6 * scale)
          )
            continue;
          const site = { entry, district, at, scale, yaw };
          // Test the entire play lane, including the far pedal, against street traffic and scenery.
          const nearby = boxes.filter(
            b => Math.abs(at.x - b.p.x) < b.x + b.z + 4 * scale && Math.abs(at.z - b.p.z) < b.x + b.z + 4 * scale,
          );
          const pavement = roads.filter(r => segmentProjection(at, r.a, r.b).distance < r.w + 4.4 * scale);
          const samples = [-2.4, -1.2, 0, 1.2, 2.4].flatMap(x => [-1, 0.35, 1.65].map(z => townWorld(site, x, z)));
          if (
            samples.some(
              p =>
                (cartCourse && segmentProjection(p, cartCourse.start, cartCourse.finish).distance < cartCourse.halfWidth + 1.25 * scale) ||
                nearby.some(b => {
                  const x = p.x - b.p.x,
                    z = p.z - b.p.z;
                  return (
                    Math.hypot(
                      Math.max(0, Math.abs(b.c * x - b.n * z) - b.x),
                      Math.max(0, Math.abs(b.n * x + b.c * z) - b.z),
                    ) <
                    0.87 * scale
                  );
                }) || pavement.some(r => segmentProjection(p, r.a, r.b).distance < r.w + 0.78 * scale),
            )
          )
            continue;
          at.y = terrainFaceHeight(island, at.x, at.z);
          if (
            at.y < island.seaLevel + scale ||
            [
              [0, 0],
              [3, 0],
              [-3, 0],
              [0, 3],
              [0, -3],
              [2, 2],
              [-2, 2],
              [2, -2],
              [-2, -2],
            ].some(([u, v]) => {
              const x = at.x + u! * scale,
                z = at.z + v! * scale;
              return (
                Math.abs(terrainFaceHeight(island, x, z) - at.y) > 0.34 * scale ||
                (district === 'downtown-bleatsville' && isInsideDowntownInfillFootprint(island, x, z))
              );
            })
          )
            continue;
          sites.push(site);
          placed = true;
        }
      }
    }
  }
  return sites;
}
