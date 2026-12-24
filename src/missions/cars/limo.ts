import { MeshBasicMaterial, AdditiveBlending, DoubleSide, Vector3 } from 'three';
import type { RideModel } from '../../core/MidwayModels';
import { Clay, noise, type V3 } from '../Clay';
import { box, bulkheads, CarBuild, CHROME, DARK, gauge, GOLD, horns, ink, IRON, IVORY, lamp, mix, padded, pedals, rimOf, roadWheel, Shell, STEEL, TAU, words } from './kit';

const NEON = [0xff4fa8, 0xffb52e, 0x4fe3c4, 0x5fb0ff, 0xb06bff] as const;
/** Vesper's tour limo: a dance floor, a hot tub, and somewhere to sit if you must. */
export function limo(): RideModel {
  const car = new CarBuild('limo', 1.2), c = car.body, midnight = ink(0x141a4a), flake = ink(0x5566c8), plum = ink(0xd8307c), night = ink(0x1c1436);
  const shell = new Shell([[-2.62, .6, .36, .72], [-2.42, .78, .3, .86], [-1.86, .88, .26, .94], [-1.0, .9, .25, .97], [.3, .9, .25, .95], [1.6, .9, .25, .95], [2.3, .84, .28, .92], [2.62, .66, .38, .82]], { corner: [.4, .34], caps: [.08, .08], arches: [[-1.86, .34, .42, .58], [1.78, .34, .42, .58]] });
  // Metal flake: tiny bright grains under the lacquer.
  const paint = (p: Vector3): ReturnType<typeof ink> => { const n = noise(p.x * 61, p.y * 61, p.z * 61); return mix(midnight, flake, n > .66 ? (n - .66) * 2.6 : .05).clone(); };
  const rim = .46, front = -.96, back = .92;
  shell.skin(c, paint, 'paint', { a: [Math.PI - rim, TAU + rim], around: 56, every: .058 });
  shell.skin(c, paint, 'paint', { a: [rim, Math.PI - rim], to: front, around: 28, every: .05 }).skin(c, paint, 'paint', { a: [rim, Math.PI - rim], from: back, around: 28, every: .06 });
  shell.skin(c, night, 'felt', { a: [Math.PI - rim, TAU + rim], from: -1.3, to: back, around: 36, every: .12, lift: -.05, floor: .45 });
  bulkheads(c, shell, -1.3, back, .45, rim, night, 'felt');
  c.cord(rimOf(shell, front, back, rim), .026, CHROME, 'chrome', { rings: 110, sides: 8, side: [0, 1, 0], caps: [0, 0] });
  shell.lips(c, CHROME, 'chrome', .02);
  for (const s of [-1, 1]) {
    c.cord(shell.line(s, () => .7, -2.36, 2.44, 22, .004), .013, CHROME, 'chrome', { rings: 60, sides: 8, side: [0, 1, 0] });
    c.cord(shell.line(s, () => .345, -1.36, 1.28, 8, .004), .022, CHROME, 'chrome', { rings: 20, sides: 8, side: [0, 1, 0] });
    for (const z of [-.98, -.02, .96]) { c.cord([.9, .7, .5, .32].map(y => shell.point(z, shell.angle(z, y, s), new Vector3(), .001).toArray() as V3), .0045, ink(0x05060f), 'matte', { rings: 10, sides: 6, side: [0, 0, 1] }); }
    for (const z of [-.86, .1]) { const p = shell.point(z + .1, shell.angle(z + .1, .77, s), new Vector3(), .02); c.cord([[p.x - s * .02, p.y, p.z - .08], [p.x + s * .008, p.y, p.z - .05], [p.x + s * .008, p.y, p.z + .05], [p.x - s * .02, p.y, p.z + .08]], .011, CHROME, 'chrome', { rings: 12, sides: 8, side: [0, 1, 0] }); }
    // Gold stars fly down the flank.
    for (let i = 0; i < 5; i++) { const cz = -1.2 + i * .56, r = .075 - i * .008; shell.decal(c, s, (x, t) => { const a = t * TAU, k = (x + 1) / 2, d = r * k * (.62 + .38 * Math.cos(a * 5) ** 1); return [cz + Math.sin(a) * d, .54 + .02 * Math.sin(i * 2) + Math.cos(a) * d]; }, GOLD, 'paint', .004, 3, 40); }
  }
  // Grille, bumper and star-shaped sunglasses.
  box(c, [0, .55, -2.6], [.72, .34, .06], .03, DARK, 'matte');
  for (let i = -8; i <= 8; i++) c.cord([[i * .04, .4, -2.632], [i * .04, .55, -2.65], [i * .04, .7, -2.632]], .008, CHROME, 'chrome', { rings: 6, sides: 6, side: [1, 0, 0] });
  const frame: V3[] = []; for (let i = 0; i <= 24; i++) { const t = (i + .5) / 24 * TAU, f = (v: number): number => Math.sign(v) * Math.abs(v) ** .4; frame.push([f(Math.cos(t)) * .37, .55 + f(Math.sin(t)) * .175, -2.635]); }
  c.cord(frame, .024, CHROME, 'chrome', { rings: 72, sides: 10, side: [0, 0, 1], caps: [0, 0] });
  for (const z of [-1, 1]) { c.loft([[-.86, .34, z * 2.42], [-.6, .33, z * 2.66], [0, .33, z * 2.71], [.6, .33, z * 2.66], [.86, .34, z * 2.42]], [.075, .075], [.05, .05], CHROME, 'chrome', { rings: 34, sides: 14, side: [0, 1, 0] }); for (const s of [-1, 1]) c.place([s * .34, .34, z * 2.72], [z * Math.PI / 2, 0, 0]).turned([[.07, -.02], [.066, .04], [.03, .09], [0, .1]], CHROME, 'chrome', 20, 2).place(); }
  for (const s of [-1, 1]) {
    lamp(car, s * .46, .78, -2.56, .12, { lens: false });
    const star = (k: number, a: number): V3 => { const d = k * (.78 + .22 * Math.cos(a * 5)) * .21; return [s * .46 + Math.sin(a) * d, .78 + Math.cos(a) * d, -2.69 + .02 * k]; };
    c.cord(Array.from({ length: 51 }, (_, i) => star(1, i / 50 * TAU)), .018, GOLD, 'gold', { rings: 100, sides: 8, side: [0, 0, 1], caps: [0, 0] });
    car.pane().surface(40, 4, (u, v, out) => out.set(...star(v, u * TAU)), () => CHROME, 'gloss');
  }
  c.cord([[-.28, .8, -2.68], [0, .84, -2.7], [.28, .8, -2.68]], .016, GOLD, 'gold', { rings: 12, sides: 8, side: [0, 0, 1] });
  horns(c, .12, .92, -2.06, .62);
  // Windscreen.
  const pane = (u: number, v: number): V3 => { const x = u * 2 - 1; return [x * (.76 - .07 * v), .95 + v * .42, -1.15 + v * .2 - (1 - x * x) * .09]; };
  car.pane().surface(20, 6, (u, v, out) => out.set(...pane(u, v)), () => CHROME, 'gloss', true);
  c.cord([...[0, .3, .6, .85].map(v => pane(0, v)), ...[0, .1, .25, .5, .75, .9, 1].map(u => pane(u, 1)), ...[.85, .6, .3, 0].map(v => pane(1, v))], .015, CHROME, 'chrome', { rings: 56, sides: 8, side: [0, .1, 1] });

  // Driver's bench.
  c.place([0, .93, -1.03], [-.2, 0, 0]); box(c, [0, 0, 0], [1.26, .16, .07], .025, ink(0x3a1a2c), 'gloss'); c.place();
  gauge(c, [-.32, .94, -.985], -.2, .055, .9); gauge(c, [.32, .94, -.985], -.2, .055, -.6); pedals(c, .2, .55, -1.23);
  padded(c, [0, .73, -.42], [Math.PI / 2 - .08, 0, 0], [1.4, .6, .16], plum, { cols: 8, rows: 3, piping: GOLD });
  padded(c, [0, 1.02, -.06], [-.17, 0, 0], [1.4, .62, .17], plum, { cols: 8, rows: 4, piping: GOLD });
  car.steering('limo', [0, .95, -1.0], IVORY, (w, r) => { w.place([0, 0, 0], [Math.PI / 2, 0, 0]).turned([[r * .3, -.012], [r * .3, .01], [r * .18, .024], [0, .028]], GOLD, 'gold', 22, 2).place(); });

  // Dance floor: tiles that change with the music, whether or not there is any.
  box(c, [0, .8, .55], [1.44, .08, .72], .02, STEEL, 'steel');
  for (let k = 0; k < 2; k++) {
    const tiles = new Clay(); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === k) tiles.block([(i - 2.5) * .225, 0, (j - 1) * .225], [.212, .03, .212], .012, ink(NEON[(i + j * 2) % 5]!), 'glow', { steps: 1 });
    car.moving(tiles, [0, .85, .55], (m, { time, on }) => { m.position.y = .85 + (on && Math.floor(time * 3.6) % 2 === k ? .012 : 0); });
    const off = new Clay(); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === k) off.block([(i - 2.5) * .225, 0, (j - 1) * .225], [.214, .03, .214], .012, mix(ink(NEON[(i + j * 2) % 5]!), night, .55).clone(), 'gloss', { steps: 1 });
    car.moving(off, [0, .853, .55], (m, { time, on }) => { m.position.y = on && Math.floor(time * 3.6) % 2 === k ? .848 : .856; });
  }
  // Mirror ball: two hundred small glass squares, each catching the light its own way.
  c.cord([[.6, .8, .86], [.6, 1.6, .86], [.5, 2.16, .8], [.2, 2.28, .68], [0, 2.22, .62], [0, 2.02, .62]], .022, CHROME, 'chrome', { rings: 40, sides: 10, side: [1, 0, .3] });
  const ball = new Clay().ball([0, 0, 0], [.3, .3, .3], ink(0x30323c), 'matte', 24);
  for (let j = 0; j < 12; j++) { const b = (j + .5) / 12 * Math.PI, n = Math.max(3, Math.round(Math.sin(b) * 24)); for (let i = 0; i < n; i++) { const a = i / n * TAU, way = new Vector3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)), tilt = way.clone().add(new Vector3(noise(i, j, 1) - .5, noise(i, j, 5) - .5, noise(i, j, 9) - .5).multiplyScalar(.16)).normalize(), up = new Vector3(0, 1, 0).projectOnPlane(tilt).normalize(), side = up.clone().cross(tilt), p = way.multiplyScalar(.306);
    ball.surface(1, 1, (u, v, out) => out.copy(p).addScaledVector(side, (u - .5) * .072 * Math.min(1, TAU * Math.sin(b) * .306 / n / .078)).addScaledVector(up, (v - .5) * .072), () => mix(CHROME, ink(NEON[(i * 3 + j) % 5]!), .18).clone(), 'chrome', true); } }
  car.moving(ball, [0, 1.72, .62], (m, { time, on }) => { m.rotation.y = time * (on ? 1.1 : .25); });

  // Hot tub: cedar staves, brass hoops, warm water and one regular.
  const wood = ink(0xa8683a), tub: V3 = [0, .92, 1.72];
  c.place(tub).surface(96, 10, (u, v, out) => { const a = u * TAU, stave = Math.abs(((u * 24) % 1) - .5) * 2, r = .69 - .012 * stave ** 8 - .03 * (1 - v) ; out.set(Math.cos(a) * r, v * .4, Math.sin(a) * r); }, u => mix(wood, ink(0x6e3f22), .55 * noise(Math.floor(u * 24) * 3.3, 1, 1) + (Math.abs(((u * 24) % 1) - .5) > .46 ? .5 : 0)).clone(), 'wood')
    .turned([[.69, .4], [.7, .42], [.67, .435], [.61, .435], [.59, .41], [.585, .05]], mix(wood, IVORY, .2).clone(), 'wood', 56, 2);
  for (const y of [.09, .3]) c.place([tub[0], tub[1] + y, tub[2]]).turned([[.672 + y * .07, -.022], [.688 + y * .07, -.018], [.688 + y * .07, .018], [.672 + y * .07, .022]], GOLD, 'gold', 56, 1);
  c.place();
  const water = new Clay().surface(40, 14, (u, v, out) => out.set(Math.cos(u * TAU) * v * .6, 0, Math.sin(u * TAU) * v * .6), (_u, v) => mix(ink(0x7ff0ee), ink(0x2aa9c8), v).clone(), 'gloss');
  car.moving(water, [0, 1.25, 1.72], (m, { time, on, craft }) => { const p = m.geometry.getAttribute('position'), k = .008 + (on ? Math.min(.02, Math.abs(craft.speed) * .0016) : 0); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, k * (Math.sin(x * 11 + time * 3.1) + Math.sin(z * 13 - time * 2.6) + .7 * Math.sin((x + z) * 19 + time * 5))); } p.needsUpdate = true; m.geometry.computeVertexNormals(); });
  const foam = new Clay(); for (let i = 0; i < 100; i++) { const h = (q: number): number => { const v = Math.sin((i + 1) * q) * 43758.5453; return v - Math.floor(v); }, a = h(12.99) * TAU, r = .575 - (.06 + .3 * Math.max(0, Math.sin(a * 2 + 1)) ** 2) * h(78.23), s = .016 + .055 * h(37.72) ** 3; foam.ball([Math.cos(a) * r, s * .15, Math.sin(a) * r], [s, s * .7, s], IVORY, 'icing', 7); }
  car.moving(foam, [0, 1.255, 1.72], (m, { time }) => { m.rotation.y = Math.sin(time * .35) * .3; m.position.y = 1.255 + Math.sin(time * 2.2) * .006; });
  const duck = new Clay(), yolk = ink(0xffc81e); duck.loft([[0, .05, .15], [0, .04, .06], [0, .04, -.05], [0, .06, -.12]], [.02, .1, .105, .05], [.02, .065, .075, .05], yolk, 'plastic', { rings: 18, sides: 18, caps: [.1, .2] }).ball([0, .165, -.07], [.066, .064, .066], yolk, 'plastic', 18).loft([[0, .155, -.12], [0, .15, -.16], [0, .152, -.185]], [.035, .034, .016], [.016, .011, .005], ink(0xff7a1e), 'plastic', { rings: 10, sides: 12 });
  for (const s of [-1, 1]) duck.ball([s * .034, .185, -.124], [.012, .015, .009], DARK, 'gloss', 10).loft([[s * .09, .07, -.03], [s * .108, .075, .03], [s * .09, .1, .1]], [.02, .02, .006], [.035, .04, .01], yolk, 'plastic', { rings: 10, sides: 10 });
  car.moving(duck, [.12, 1.25, 1.7], (m, { time, steer }) => { m.position.set(.12 + Math.sin(time * .5) * .2 - steer * .1, 1.25 + Math.sin(time * 2.7) * .012, 1.7 + Math.cos(time * .37) * .2); m.rotation.set(Math.sin(time * 2.3) * .1, time * .3, Math.sin(time * 1.9) * .12); });
  c.cord([[.5, 1.33, 2.02], [.52, 1.5, 2.04], [.44, 1.54, 1.98], [.38, 1.47, 1.93]], .02, GOLD, 'gold', { rings: 18, sides: 10, side: [1, 0, -1] });

  // The strip under the sills, and the light it throws on the road.
  const tube = new MeshBasicMaterial({ color: NEON[0] }), spill = new MeshBasicMaterial({ color: NEON[0], vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
  const strip = new Clay(); for (const s of [-1, 1]) strip.cord([[s * .84, 0, -1.36], [s * .86, 0, 0], [s * .84, 0, 1.28]], .024, IVORY, 'glow', { rings: 14, sides: 10, side: [0, 1, 0] }); for (const z of [-2.5, 2.5]) strip.cord([[-.62, .02, z], [.62, .02, z]], .022, IVORY, 'glow', { rings: 4, sides: 10, side: [0, 1, 0] });
  car.moving(strip, [0, .22, 0], (_m, { drive, on }) => { const hue = NEON[on ? drive.color % NEON.length : 0]!; tube.color.setHex(hue); spill.color.setHex(hue); }, tube);
  const pool = new Clay().surface(56, 12, (u, v, out) => { const a = u * TAU, f = (q: number): number => Math.sign(q) * Math.abs(q) ** .55; out.set(f(Math.cos(a)) * (.62 + v * .82), 0, f(Math.sin(a)) * (2.2 + v * .82)); }, (_u, v) => ink(0xffffff).multiplyScalar(.3 * Math.sin(Math.min(1, v * 1.0) * Math.PI) ** .8 * (1 - v * .5)), 'matte');
  car.moving(pool, [0, .03, 0], () => {}, spill);

  const stop = new Clay();
  for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { c.place([s * (.3 + i * .15), .66, 2.62 - i * .03], [Math.PI / 2, 0, 0]).turned([[0, .04], [.04, .035], [.05, .01]], ink(0x9c0f1c), 'gloss', 16, 2).turned([[.05, -.04], [.062, 0], [.06, .02], [.05, .024]], CHROME, 'chrome', 16, 2).place(); stop.ball([s * (.3 + i * .15), .66, 2.655 - i * .03], [.046, .046, .02], ink(0xff3020), 'glow', 12); } }
  car.brake(stop);
  box(c, [0, .52, 2.64], [.44, .13, .02], .008, GOLD, 'gloss'); words(c, 'ENCORE', [0, .52, 2.652], [0, Math.PI, 0], .0145, midnight);
  for (const z of [-1.86, 1.78]) c.cord([[-.75, .34, z], [.75, .34, z]], .05, IRON, 'steel', { rings: 4, side: [0, 0, 1], caps: [0, 0] });
  car.wheels([[-.82, .34, -1.86], [.82, .34, -1.86], [-.82, .34, 1.78], [.82, .34, 1.78]], .34, roadWheel(.34, .2, .22, plum, { lugs: 24, band: IVORY, print: 'STAR' }, GOLD, 'gold'));
  return car.finish();
}
