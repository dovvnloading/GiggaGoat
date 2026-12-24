import * as T from 'three';
import { ToyPaint } from '../core/PrizeArt';
import { made } from './finish';
import { trim } from './GarageModels';
import type { ThingModel } from './catalogue';
import { chicken, gull } from './things/birds';
import { doughnut } from './things/bakery';
import { crab } from './things/crabs';
import { battery, bottle, parcel, speaker, spot, suitcase } from './things/finds';
import { makeGate } from './things/gates';
import { junk } from './things/junk';
import type { Kit, ThingFrame, ThingView } from './things/kit';
import { peppers } from './things/kitchen';
import { antenna, heart, lantern, microphone } from './things/lights';
import { record } from './things/record';
import { fish, splat } from './things/sea';
import { grocery, lemon } from './things/shopping';
import { billy } from './things/snow';
import { dinner, honeyRolls, samples } from './things/table';
import { melon, radish } from './things/veg';

/** Picks the model for everything a job drops into the world. The models themselves live in things/, one theme to a file. */
type P = [number, number, number];
const half = Math.PI / 2, tau = Math.PI * 2;
const cream = 0xffedc4, gold = 0xffc62e, violet = 0x4b2c9e;

/** Castles and Pinchy have rigs of their own. */
export type DrawnModel = Exclude<ThingModel, 'sandcastle' | 'baby-crab'>;
/** `index` is its place in the job, so neighbours never match. */
export interface Maker { index: number; giver?: string; carried?: boolean; rare?: boolean }
const still = (view: { root: T.Group; update(f: never): boolean }, tick: (f: ThingFrame) => boolean): ThingView => ({ root: view.root, update: tick });
const gate = (kit: Kit, road: boolean, index: number): ThingView => { const g = makeGate(kit, road ? 'flower' : 'banner', road, false, index); return still(g, f => g.update({ time: f.time, dt: f.dt, next: true, passed: f.state === 'done' ? f.age : -1, turn: 0, calm: f.calm })); };
const MAKE: Record<DrawnModel, (kit: Kit, m: Maker) => ThingView> = {
  junk: (k, m) => junk(k, m.index, m.giver === 'max'), radish: (k, m) => radish(k, m.index), melon: (k, m) => melon(k, m.index), record: (k, m) => record(k, m.index, !!m.rare),
  'honey-roll': k => honeyRolls(k), doughnut: (k, m) => doughnut(k, m.index), 'fish-dish': k => dinner(k), lemon: (k, m) => m.carried ? samples(k) : lemon(k, m.index), grocery: (k, m) => grocery(k, m.index),
  heart: (k, m) => heart(k, m.index), lantern: (k, m) => lantern(k, m.index), antenna: (k, m) => antenna(k, m.index), microphone: (k, m) => microphone(k, m.index),
  battery: (k, m) => battery(k, m.index), bottle: (k, m) => bottle(k, m.index), suitcase: (k, m) => suitcase(k, m.index), parcel: (k, m) => parcel(k, m.index), speaker: k => speaker(k), spot: (k, m) => m.giver === 'pier-painter' ? { root: new T.Group(), update: f => f.state !== 'done' } : spot(k),
  fish: (k, m) => fish(k, m.index, m.index), splat: (k, m) => splat(k, m.index), crab: (k, m) => crab(k, m.index), chicken: (k, m) => chicken(k, m.index), gull: (k, m) => gull(k, m.index), 'snow-billy': (k, m) => billy(k, m.index),
  pepper: (k, m) => peppers(k, m.index),
  gate: (k, m) => gate(k, false, m.index), 'road-gate': (k, m) => gate(k, true, m.index),
};
export const makeThing = (kit: Kit, model: DrawnModel, maker: Maker): ThingView => MAKE[model](kit, maker);

/** A fat five-pointed star, puffed up like a balloon. */
function puffyStar(a: ToyPaint, colour: number, centre: P, radius: number, depth: number): void {
  const around = 120, rings = 14, points: number[] = [0, 0, -depth], index: number[] = [];
  const edge = (t: number): number => radius * (.5 + .5 * (.5 + .5 * Math.cos(5 * t)) ** 1.45);
  for (let j = 1; j <= rings * 2 - 1; j++) {
    const f = j / rings, s = f <= 1 ? f : 2 - f, z = (f <= 1 ? -1 : 1) * depth * Math.sqrt(Math.max(0, 1 - s ** 2.4));
    for (let i = 0; i < around; i++) { const t = i / around * tau, r = edge(t) * s; points.push(Math.sin(t) * r, Math.cos(t) * r, z); }
  }
  const last = points.length / 3; points.push(0, 0, depth);
  for (let i = 0; i < around; i++) {
    const n = (i + 1) % around, end = 1 + (rings * 2 - 2) * around;
    index.push(0, 1 + i, 1 + n, last, end + n, end + i);
    for (let j = 0; j < rings * 2 - 2; j++) { const p = 1 + j * around; index.push(p + i, p + around + i, p + n, p + n, p + around + i, p + around + n); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
  g.setIndex(index); g.computeVertexNormals();
  a.add(g, colour, centre);
}
const turned = (a: ToyPaint, colour: number, profile: Array<[number, number]>, y = 0): void =>
  a.add(new T.LatheGeometry(new T.SplineCurve(profile.map(p => new T.Vector2(...p))).getPoints(44), 56), colour, [0, y, 0]);

/** The gold mark that floats over somebody with work ("!") or a prize waiting ("?" would only confuse people, so it is a star). */
export function markArt(kind: 'offer' | 'ready' | 'talk'): T.BufferGeometry {
  const a = made(trim(new ToyPaint()), 'sign');
  if (kind === 'offer') {
    turned(a, gold, [[.001, .26], [.07, .275], [.1, .33], [.15, .6], [.185, .82], [.16, .92], [.08, .965], [.001, .975]]);
    a.add(new T.SphereGeometry(.115, 40, 28), gold, [0, .1, 0]);
  } else if (kind === 'ready') puffyStar(a, gold, [0, .5, 0], .56, .2);
  else for (const x of [-.24, 0, .24]) a.add(new T.SphereGeometry(.1, 36, 24), x ? cream : gold, [x, .45, 0]);
  return a.mesh(new T.MeshBasicMaterial()).geometry;
}
/** A chunky arrow that bobs over the next target. */
export function arrowArt(): T.BufferGeometry {
  const a = made(trim(new ToyPaint()), 'sign');
  turned(a, gold, [[.001, 0], [.045, .012], [.09, .07], [.21, .25], [.33, .42], [.345, .475], [.3, .515], [.19, .525], [.15, .55], [.14, .62], [.14, .82], [.12, .875], [.06, .9], [.001, .905]]);
  a.add(new T.TorusGeometry(.142, .036, 20, 56), violet, [0, .74, 0], [1, 1, 1], [half, 0, 0]);
  return a.mesh(new T.MeshBasicMaterial()).geometry;
}
