import * as T from 'three';
import { bell, noise, type Clay, type V3 } from '../Clay';
import { grocery } from '../things/shopping';
import { TAU, abs, cos, ink, max, mix, rough, sin, smoothstep, type ThingFrame, type ThingView } from '../things/kit';
import type { MakeSet } from './set';

const W = .43, D = .33, H = .62;
/** A big new paper bag, folded square and still crisp, with a zigzag cut edge and a gingham heart on the front. */
function bag(c: Clay): void {
  const kraft = ink(0xcfa46c), dark = ink(0x9a7142), cream = ink(0xfff3dc), blue = ink(0x3f6fb0), square = (a: number): number => (abs(cos(a)) ** 9 + abs(sin(a)) ** 9) ** (-1 / 9);
  c.surface(168, 60, (u, v, out) => {
    const a = u * TAU, inn = v > .56, t = inn ? 1 - (v - .56) / .44 : v / .56, q = square(a), side = 1 - .1 * smoothstep(abs(cos(a)), .8, 1) * smoothstep(t, .1, .9), zig = t > .97 ? .012 * (abs(((u * 60) % 1) - .5) * 2) : 0, fold = bell(t - .34, .012) + bell(t - .67, .012), crease = .014 * noise(cos(a) * 3, t * 4, sin(a) * 3) + .005 * noise(cos(a) * 9, t * 12, sin(a) * 9) - .006 * fold, shut = t < .03 ? t / .03 : 1;
    out.set(cos(a) * q * (W * side + crease - (inn ? .006 : 0)) * shut, t * H + zig + .012 * sin(a * 2 + 1) * t, sin(a) * q * (D + crease - (inn ? .006 : 0)) * shut);
  }, (_, v, p) => {
    if (v > .56) return mix(dark, kraft, smoothstep(p.y, .2, H)); const line = max(bell(p.y - H * .34, .004), bell(p.y - H * .67, .004), abs(p.x) > W * .8 ? bell(p.z, .005) : 0), base = mix(mix(kraft, dark, .12 * rough(p, 6) + .1 * rough(p, 60)), dark, .4 * line + .3 * (1 - smoothstep(p.y, 0, .03)));
    if (p.z < -D * .9) { const x = p.x / .15, y = (p.y - .33) / .15 + .1, h = (x * x + y * y - .62) ** 3 - x * x * y ** 3; if (h < 0) { const g = (((p.x * 24) % 1 + 1) % 1 < .5 ? 1 : 0) + (((p.y * 24) % 1 + 1) % 1 < .5 ? 1 : 0); return mix(cream, blue, g * .45); } } return base;
  }, 'canvas');
}
/** Tissue scrunched into the bottom so nothing rolls about. */
const tissue = (c: Clay): void => { c.surface(60, 40, (u, v, out) => { const x = (u - .5) * W * 1.86, z = (v - .5) * D * 1.86; out.set(x, .36 + .09 * abs(noise(x * 11, z * 11, 3) - .5) + .05 * noise(x * 27, z * 27, 5), z); }, (_, __, p) => mix(ink(0xfffdf6), ink(0xd9d2c4), 1 - smoothstep(p.y, .36, .42)), 'cloth', true); };
/** Where each thing goes: place, turn and size, in the order the Mouse's list has them. */
const PLACES: readonly (readonly [at: V3, turn: V3, size: number])[] = [
  [[-.17, .4, -.13], [.1, .4, .12], .5],
  [[.18, .5, -.13], [0, 1, .1], .5],
  [[-.1, .6, .2], [-.1, .2, 1.3], .6],
  [[.27, .36, .17], [0, .5, -.05], .62],
  [[-.27, .43, .15], [0, .4, .08], .55],
  [[-.17, .62, -.08], [.05, .5, .06], .38],
  [[.0, .47, .08], [.2, .3, .1], .55],
  [[.03, .64, -.17], [-.25, .25, .1], .5],
];
/** A new bag beside the Mouse, filling up as the shopping is found. */
export const make: MakeSet = tools => {
  const g = tools.where('gingham-mouse'), at = g && tools.room(g, .4, 1.2, 3), { kit, k } = tools; if (!g || !at) return undefined;
  const root = new T.Group(), sack = new T.Group(), goods: { root: T.Group; view: ThingView; t: number; place: (typeof PLACES)[number] }[] = [], seen = new WeakSet<object>(), far = new T.Vector3(0, 0, -20); let things: readonly { readonly state: string }[] = [], bump = 9; root.add(sack); sack.position.set(at.x, at.y, at.z); sack.rotation.y = Math.atan2(g.x - at.x, g.z - at.z) + .4; kit.mesh('new bag', bag, sack); kit.mesh('bag tissue', tissue, sack);
  return { root, update(f) {
    if (f.step) things = f.step.things; bump += f.dt;
    things.forEach((t, i) => { if (t.state !== 'done' || seen.has(t)) return; seen.add(t); const place = PLACES[i % 8]!, view = grocery(kit, i), item = new T.Group(); view.root.getObjectByName('torn bag')?.removeFromParent(); item.add(view.root); item.rotation.set(...place[1]); sack.add(item); goods.push({ root: item, view, t: -.75, place }); });
    const frame: ThingFrame = { time: f.time, dt: f.dt, age: f.age, state: 'idle', speed: 0, energy: 1, player: far, over: false, calm: f.reducedMotion, done: 0, goal: 1, clock: 1, roman: f.isRoman, turn: 0 };
    for (const o of goods) { const was = o.t; o.t += f.dt; if (was < .3 && o.t >= .3) { bump = 0; tools.sound('market-rustle', sack.position, .6); } const e = Math.min(1, max(0, o.t / .3)), [[x, y, z], , size] = o.place; o.root.visible = o.t > 0; o.root.position.set(x, y + (1 - e) * (1 - e) * 1.1, z); o.root.scale.setScalar(size * Math.min(1, .3 + e)); o.view.update(frame); }
    const squash = Math.exp(-bump * 7) * sin(bump * 26) * .07, out = f.over < 0 ? 0 : smoothstep(f.over, 6, 6.5), up = Math.min(1, f.age * 3); sack.scale.set(k * up * (1 + squash) * (1 - out) + 1e-4, k * up * (1 - squash) * (1 - out) + 1e-4, k * up * (1 + squash) * (1 - out) + 1e-4); return f.over < 6.6;
  } };
};
