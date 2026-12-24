import * as T from 'three';
import type { Clay, V3 } from '../Clay';
import { radish } from '../things/veg';
import { TAU, abs, cos, ink, mix, rough, sin, smoothstep, type ThingFrame, type ThingView } from '../things/kit';
import type { MakeSet } from './set';

const R = .27, H = .3;
/** A willow basket, woven over and under its uprights, with a plaited rim. */
function basket(c: Clay): void {
  const willow = ink(0xc58f4e), pale = ink(0xe6bd7c), dark = ink(0x6e4522), rows = 13, posts = 18, wall = (t: number): number => R * (.82 + .2 * t), weave = (u: number, t: number): number => sin(u * posts * Math.PI + (Math.floor(t * rows) % 2) * Math.PI), strand = (t: number): number => Math.sqrt(Math.max(0, 1 - (((t * rows) % 1) * 2 - 1) ** 2));
  c.surface(180, 78, (u, v, out) => { const a = u * TAU, inn = v > .72, t = inn ? 1 - (v - .72) / .28 : v / .72, r = wall(t) + (inn ? -.022 : .011 * weave(u, t) * strand(t) + .008 * strand(t)); out.set(cos(a) * r, t * H, sin(a) * r); }, (u, v) => { const inn = v > .72, t = inn ? 1 - (v - .72) / .28 : v / .72; return inn ? mix(dark, willow, .5 * t) : mix(mix(dark, willow, .25 + .75 * strand(t)), pale, .55 * Math.max(0, weave(u, t)) * strand(t)); }, 'husk');
  c.turned([[0, .012], [wall(0), .012], [wall(0), 0], [0, 0]], dark, 'husk', 40);
  for (let i = 0; i < 3; i++) c.cord(Array.from({ length: 73 }, (_, j) => { const a = j / 72 * TAU, b = a * 11 + i / 3 * TAU; return [cos(a) * (wall(1) + .017 * cos(b)), H + .017 * sin(b), sin(a) * (wall(1) + .017 * cos(b))] as V3; }), .015, (_, a, p) => mix(willow, pale, .5 * smoothstep(sin(a), 0, 1) + .3 * rough(p, 20)), 'husk', { rings: 216, sides: 8 });
}
const strap = (points: readonly V3[], side: V3 = [0, 0, 1], wide = .034) => (c: Clay): void => { const hide = ink(0x7a4528), edge = ink(0xc08a55); c.loft(points, points.map(() => wide), points.map(() => .009), (_, a, p) => mix(mix(hide, ink(0x4a2814), .4 * rough(p, 14)), edge, .8 * smoothstep(abs(cos(a)), .86, .93) * (sin((p.y + p.z) * 260) > -.2 ? 1 : 0)), 'plastic', { rings: 48, sides: 18, side, caps: [0, 0] }); };
const SEATS: readonly V3[] = [[-.095, .1, -.085], [.095, .115, -.075], [-.08, .125, .09], [.09, .1, .095]];
/** The Gardener's basket goes along on the player's back, and the caught radishes ride home in it. */
export const make: MakeSet = tools => {
  const root = new T.Group(), pack = new T.Group(), { kit, k } = tools, riders: { root: T.Group; view: ThingView; t: number }[] = [], seen = new WeakSet<object>(), far = new T.Vector3(0, 0, -20); let things: readonly { readonly state: string }[] = [], jump = 9, quick = 0; const last = new T.Vector3(); root.add(pack); kit.mesh('willow basket', basket, pack);
  const goat = new T.Group(), roman = new T.Group(); pack.add(goat, roman);
  for (const [z, w] of [[-.13, 1], [.12, .8]] as const) kit.mesh('basket girth ' + z, strap([[-.24 * w, -.6, z], [-.32 * w, -.42, z], [-.33 * w, -.22, z], [-.25 * w, -.05, z], [0, .012, z], [.25 * w, -.05, z], [.33 * w, -.22, z], [.32 * w, -.42, z], [.24 * w, -.6, z]]), goat);
  // A wide strap over the shoulder, and a narrow one from its buckle back under the arm.
  for (const s of [-1, 1]) kit.mesh('basket strap ' + s, c => {
    strap([[s * .12, .1, -.2], [s * .14, .38, -.225], [s * .14, .56, -.235], [s * .14, .65, -.31], [s * .14, .645, -.4], [s * .14, .55, -.485], [s * .145, .42, -.53], [s * .155, .29, -.545]], [1, 0, 0])(c);
    strap([[s * .155, .31, -.55], [s * .185, .235, -.535], [s * .225, .17, -.48], [s * .245, .12, -.38], [s * .235, .09, -.28], [s * .15, .07, -.2]], [0, 1, 0], .02)(c);
    c.ball([s * .156, .3, -.556], [.042, .03, .01], ink(0xc9a04a), 'brass', 22);
  }, roman);
  return { root, update(f) {
    if (f.step) things = f.step.things; jump += f.dt; things.forEach((t, i) => { if (t.state !== 'done' || seen.has(t)) return; seen.add(t); const view = radish(kit, i), seat = new T.Group(); seat.add(view.root); seat.position.set(...SEATS[i % 4]!); seat.scale.setScalar(.36); seat.rotation.y = [.5, -.5, 2.6, -2.6][i % 4]!; pack.add(seat); riders.push({ root: seat, view, t: -.7 }); });
    const mount = f.mounts.back; mount.updateWorldMatrix(true, false); const s = f.size * f.k * Math.min(1, f.age * 3) * (f.over < 0 ? 1 : 1 - smoothstep(f.over, .3, .7)); goat.visible = !f.isRoman; roman.visible = f.isRoman; pack.position.set(0, f.isRoman ? -.19 : -.4, f.isRoman ? .2 : .36).applyMatrix4(mount.matrixWorld); mount.getWorldQuaternion(pack.quaternion); const bounce = Math.exp(-jump * 6) * sin(jump * 24) * .12; pack.scale.set(s * (1 + bounce), s * (1 - bounce), s * (1 + bounce)).multiplyScalar(f.isRoman ? .82 : 1).addScalar(1e-4);
    const speed = f.goat ? Math.hypot(f.player.x - last.x, f.player.z - last.z) / Math.max(f.dt, 1e-3) / f.k : 0; last.set(f.player.x, f.player.y, f.player.z); quick += (Math.min(8, speed) - quick) * Math.min(1, f.dt * 6);
    const frame: ThingFrame = { time: f.time, dt: f.dt, age: f.age, state: 'held', speed: quick, energy: 1, player: far, over: false, calm: f.reducedMotion, done: 0, goal: 1, clock: 1, roman: f.isRoman, turn: 0 };
    for (const r of riders) { const was = r.t; r.t += f.dt; if (was < 0 && r.t >= 0) { jump = 0; tools.sound('wonder-giggle', f.player, .5); } r.root.visible = r.t > 0; r.root.scale.setScalar(.32 * Math.min(1, Math.max(0, r.t * 5))); r.view.update(frame); } return f.over < .8;
  } };
};
