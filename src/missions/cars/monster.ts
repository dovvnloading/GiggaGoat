import type { Vector3 } from 'three';
import type { RideModel } from '../../core/MidwayModels';
import { Clay, noise } from '../Clay';
import { box, bulkheads, CarBuild, CHROME, coil, DARK, flameTongue, gauge, GOLD, horns, ink, IRON, IVORY, lamp, mix, outward, padded, pedals, rimOf, Shell, smoke, squash, STEEL, TAU, tyre, words } from './kit';

/** Mad Max's Hoof Crusher: a truck that eats crates and never brushes its teeth. */
export function monster(): RideModel {
  const car = new CarBuild('monster', 1.7), c = car.body, green = ink(0x4f9a1c), lime = ink(0x86c92a), mud = ink(0x5a3d25), dry = ink(0x8a6a46), bare = ink(0x9aa0a6), worn = ink(0x8d8a84), purple = ink(0x5320b4);
  const shell = new Shell([[-1.86, .7, 1.2, 1.72], [-1.55, .84, 1.12, 1.86], [-.8, .9, 1.08, 1.9], [0, .92, 1.08, 1.86], [.8, .92, 1.08, 1.88], [1.5, .9, 1.12, 1.88], [1.8, .82, 1.2, 1.82]], { corner: [.36, .32], caps: [.09, .07], arches: [[-1.2, .8, .95, .6], [1.2, .8, .95, .6]] });
  const paint = (p: Vector3): ReturnType<typeof ink> => { const n = noise(p.x * 3, p.y * 5, p.z * 3) * .6 + noise(p.x * 11, p.y * 11, p.z * 11) * .4; return mix(mix(green, lime, (p.y - 1.45) * 1.3 + .1).clone(), dry, Math.max(0, 1.42 - p.y + n * .3 - .16) * 1.5).clone(); };
  const rim = .55, front = -.62, back = .74;
  shell.skin(c, paint, 'paint', { a: [Math.PI - rim, TAU + rim], around: 52, every: .06 });
  shell.skin(c, paint, 'paint', { a: [rim, Math.PI - rim], to: front, around: 24, every: .06 }).skin(c, paint, 'paint', { a: [rim, Math.PI - rim], from: back, around: 24, every: .08 });
  shell.skin(c, ink(0x24212c), 'rubber', { a: [Math.PI - rim, TAU + rim], from: -.86, to: back, around: 36, every: .1, lift: -.05, floor: 1.3 });
  bulkheads(c, shell, -.86, back, 1.3, rim, ink(0x24212c), 'rubber');
  c.cord(rimOf(shell, front, back, rim), .032, ink(0x24212c), 'rubber', { rings: 90, sides: 8, side: [0, 1, 0], caps: [0, 0] });
  shell.lips(c, ink(0x24212c), 'rubber', .042);
  // Real mud, thrown up from the wheels, and paint knocked off the corners.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 26; i++) { const q = (i * .618) % 1, w = i % 2 ? 1.2 : -1.2, z = w + (q - .5) * 1.5, y = 1.2 + ((i * .381) % 1) ** 1.7 * .5; if (Math.hypot(z - w, y - .8) < .99 || Math.abs(z) > 1.72) continue; shell.splat(c, s, z, y, .022 + .07 * ((i * .27) % 1) ** 2, i % 3 ? mud : dry, 'clay', .012, 1.5); }
    for (let i = 0; i < 9; i++) shell.splat(c, s, -.62 + i * .155, 1.16 + .03 * Math.sin(i * 4), .06 + .03 * Math.sin(i * 7), mud, 'clay', .014, 1.4);
    for (const [z, y, r, k] of [[-1.7, 1.7, .04, 2], [-.1, 1.78, .028, 3], [1.66, 1.72, .045, 1.6], [.45, 1.5, .02, 5], [-.45, 1.62, .016, 6], [1.0, 1.8, .025, 4]] as const) shell.splat(c, s, z, y, r, bare, 'steel', .003, k);
    for (let i = 0; i < 9; i++) { const z = -.55 + ((i * .618) % 1) * 1.2, y = 1.36 + ((i * .77) % 1) * .4, slope = .2 + .5 * ((i * .3) % 1); shell.decal(c, s, (x, t) => [z + t * .2, y + t * .2 * slope * (i % 2 ? 1 : -1) + x * .0045 * Math.sin(t * Math.PI)], bare, 'steel', .003, 2, 8); }
    // A hoof on each door.
    for (const d of [-1, 1]) shell.decal(c, s, (x, t) => { const w = Math.sin(Math.min(1, t * 1.15 + .06) * Math.PI) ** .6; return [.08 + d * (.012 + (x * .5 + .5) * .095 * w), 1.4 + t * .27 - .04 * (x * .5 + .5) ** 2]; }, GOLD, 'paint', .004, 6, 14);
    // Riveted steel sill.
    c.cord([[s * .9, 1.1, -.5], [s * .95, 1.08, 0], [s * .9, 1.1, .5]], .045, worn, 'steel', { rings: 14, sides: 12, side: [0, 1, 0] });
  }
  // Roll cage, with a rail of lights that have seen some trees.
  for (const s of [-1, 1]) {
    c.cord([[s * .8, 1.84, -.66], [s * .77, 2.3, -.54], [s * .7, 2.84, -.28], [s * .7, 2.92, .06], [s * .72, 2.86, .5], [s * .8, 1.84, .86]], .042, DARK, 'gloss', { rings: 44, sides: 12, side: [1, 0, 0] });
    c.cord([[s * .745, 2.5, .62], [s * .8, 2.1, 1.1], [s * .8, 1.84, 1.5]], .034, DARK, 'gloss', { rings: 14, sides: 10, side: [1, 0, 0] });
  }
  for (const [z, y] of [[-.24, 2.87], [.5, 2.86]] as const) c.cord([[-.7, y, z], [0, y + .03, z], [.7, y, z]], .042, DARK, 'gloss', { rings: 12, sides: 12, side: [0, 0, 1] });
  for (const x of [-.48, -.16, .16, .48]) lamp(car, x, 3.0, -.3, .095, { tint: DARK, finish: 'gloss' });

  // Brow plates, bolted on in a bad mood.
  for (const s of [-1, 1]) {
    lamp(car, s * .44, 1.6, -1.84, .15, { light: ink(0xffd23a) });
    c.place([s * .44, 1.79, -1.83], [-.2, 0, s * .32]); box(c, [0, 0, 0], [.46, .1, .16], .02, worn, 'steel'); for (const x of [-.18, .18]) c.ball([x, .0, -.082], [.022, .022, .014], IRON, 'steel', 10); c.place();
  }
  // Teeth: each one a separate tapered casting, none of them quite straight.
  box(c, [0, 1.29, -1.835], [1.3, .3, .08], .06, DARK, 'matte');
  for (let i = 0; i < 9; i++) for (const up of [-1, 1]) {
    const x = (i - 4) * .135, lean = .09 * Math.sin(i * 5 + up), long = .115 + .03 * Math.sin(i * 3.1 + up * 2), y = 1.29 - up * .13;
    c.loft([[x, y - up * .02, -1.88], [x + lean * .2, y + up * long * .55, -1.905], [x + lean * .4, y + up * long, -1.9]], [.062, .055, .012], [.034, .03, .01], p => mix(worn, IVORY, .25 + .5 * p).clone(), 'steel', { rings: 9, sides: 12, caps: [.05, .1] });
  }
  for (const y of [1.45, 1.13]) c.loft([[-.7, y, -1.85], [-.4, y, -1.9], [.4, y, -1.9], [.7, y, -1.85]], [.045, .045], [.04, .04], worn, 'steel', { rings: 18, sides: 12, side: [0, 1, 0] });
  c.loft([[-.68, 1.02, -1.86], [-.4, 1.0, -1.95], [.4, 1.0, -1.95], [.68, 1.02, -1.86]], [.075, .075], [.06, .06], IRON, 'steel', { rings: 24, sides: 14, side: [0, 1, 0] });
  for (const s of [-1, 1]) c.cord([[s * .4, 1.0, -1.95], [s * .4, .93, -2.0], [s * .4, .88, -1.97], [s * .4, .9, -1.92]], .022, ink(0xe0322c), 'gloss', { rings: 12, sides: 8, side: [1, 0, 0] });
  horns(c, .2, 1.86, -1.32, .78);

  // Exhaust stacks and what comes out of them.
  for (const s of [-1, 1]) {
    c.cord([[s * .56, 1.7, 1.05], [s * .56, 2.1, 1.1], [s * .56, 2.45, 1.1], [s * .56, 2.6, 1.17]], .075, CHROME, 'chrome', { rings: 26, sides: 18, side: [1, 0, 0], caps: [0, 0] });
    c.place([s * .56, 2.62, 1.18], [.4, 0, 0]).turned([[.077, -.02], [.088, .0], [.084, .015], [.06, .01], [.058, -.06], [0, -.06]], DARK, 'steel', 20, 1).place();
    c.place([s * .56, 2.1, 1.1]).turned([[.09, -.16], [.1, -.14], [.1, .14], [.09, .16]], STEEL, 'steel', 18, 1).place();
    for (let i = 0; i < 5; i++) for (const d of [-.5, 0, .5]) c.block([s * .56 + Math.sin(d) * .1, 1.99 + i * .055, 1.1 + Math.cos(d) * .1], [.035, .02, .012], .005, DARK, 'matte', { steps: 1 });
    smoke(car, [s * .56, 2.66, 1.22], ink(0x5a5862), m => Math.max(m.drive.pulse, m.craft.speed > .5 && m.craft.speed < 7 ? .7 : .25 * Math.min(1, Math.abs(m.craft.speed) / 8)), 5);
    car.moving(flameTongue(), [s * .56, 2.66, 1.2], (m, { drive, on, time }) => { m.visible = on && drive.pulse > .35; m.rotation.set(-1.2, 0, 0); m.scale.set(.5, .5, .7 + .3 * Math.sin(time * 41 + s)); }, 'light').visible = false;
  }
  // The flag has a job: tell crates what is about to happen.
  c.cord([[-.7, 1.8, 1.62], [-.71, 2.5, 1.66], [-.73, 3.12, 1.74]], .014, STEEL, 'steel', { rings: 12, sides: 8, side: [1, 0, 0] }).ball([-.73, 3.13, 1.74], [.03, .03, .03], GOLD, 'gold', 12);
  const cols = 84, rows = 52, flag = new Clay().surface(cols, rows, (u, v, out) => out.set(0, -v * .4, u * .62), (u, v) => { const x = Math.abs(u - .46) * 1.55, y = v - .5, wide = .2 - .13 * Math.max(0, -y / .34) ** 1.7 - .05 * Math.max(0, y / .34) ** 3, inside = Math.min(wide - x, x - .02 - .05 * Math.max(0, -y - .1), .34 - Math.abs(y)), edge = u > .965 || u < .02 || v < .05 || v > .95; return edge ? GOLD : purple.clone().lerp(GOLD, Math.min(1, Math.max(0, inside / .026 + .5))); }, 'canvas', true);
  car.moving(flag, [-.725, 3.08, 1.735], (m, { time, craft, on }) => {
    const p = m.geometry.getAttribute('position'), go = on ? Math.min(1, Math.abs(craft.speed) / 9) : 0; for (let i = 0; i < p.count; i++) { const u = (i % (cols + 1)) / cols, v = Math.floor(i / (cols + 1)) / rows, droop = (1 - go) * .55 * u; p.setXYZ(i, Math.sin(u * 7 - time * (4 + go * 13) + v) * u * (.05 + go * .055), -v * .4 - droop * .62 + Math.sin(u * 5 - time * 9) * .02 * u, u * .62 * (1 - .28 * (1 - go))); }
    p.needsUpdate = true; m.geometry.computeVertexNormals();
  });

  c.place([0, 1.8, -.63], [-.2, 0, 0]); box(c, [0, 0, 0], [1.4, .18, .08], .025, ink(0x24212c), 'rubber'); c.place();
  gauge(c, [-.33, 1.83, -.582], -.2, .06, 1.6); gauge(c, [.33, 1.83, -.582], -.2, .06, 2.0); words(c, 'MOO', [.0, 1.755, -.588], [-.2, Math.PI, 0], .011, GOLD);
  pedals(c, .2, 1.4, -.72);
  const hide = ink(0x3a2c4e);
  padded(c, [0, 1.63, .14], [Math.PI / 2 - .08, 0, 0], [.94, .6, .17], hide, { cols: 6, rows: 3, piping: lime });
  padded(c, [0, 1.98, .455], [-.15, 0, 0], [.94, .74, .17], hide, { cols: 6, rows: 4, piping: lime });
  car.steering('monster', [0, 1.82, -.6], DARK, (w, r) => { w.place([0, 0, 0], [Math.PI / 2, 0, 0]).turned([[r * .34, -.012], [r * .34, .012], [r * .2, .03], [0, .034]], GOLD, 'gold', 22, 2).place(); }, 'rubber');

  // Ladder frame, live axles, and springs you can watch working.
  for (const s of [-1, 1]) box(c, [s * .42, 1.05, 0], [.1, .12, 3.3], .02, IRON, 'steel');
  for (const [k, z] of [[0, -1.2], [2, 1.2]] as const) {
    const axle = new Clay().cord([[-.95, 0, 0], [-.3, 0, 0], [.3, 0, 0], [.95, 0, 0]], .07, IRON, 'steel', { rings: 8, sides: 14, side: [0, 0, 1] }).ball([0, 0, 0], [.2, .19, .2], IRON, 'steel', 22);
    car.moving(axle, [0, .78, z], (m, now) => { m.position.y = .78 + (car.travel(now, k, .1) + car.travel(now, k + 1, .1)) / 2; }, 'living', car.rig);
    for (const s of [-1, 1]) {
      const spring = coil(.085, .02, 6, ink(0xffb400)), i = k + (s > 0 ? 1 : 0), long = .58;
      car.moving(spring, [s * .69, 1.38, z], (m, now) => { m.scale.y = long - car.travel(now, i, .1); }).scale.y = long;
      c.cord([[s * .69, 1.4, z], [s * .69, 1.05, z]], .035, CHROME, 'chrome', { rings: 4, sides: 12, side: [1, 0, 0] });
    }
  }
  const stop = new Clay();
  for (const s of [-1, 1]) { box(c, [s * .66, 1.56, 1.79], [.16, .16, .05], .03, ink(0x9c0f1c), 'gloss'); stop.block([s * .66, 1.56, 1.797], [.14, .14, .05], .03, ink(0xff3020), 'glow', { steps: 2 }); }
  car.brake(stop);
  box(c, [0, 1.52, 1.81], [.62, .17, .02], .01, GOLD, 'gloss'); words(c, 'CRUNCH', [0, 1.52, 1.822], [0, Math.PI, 0], .02, purple);
  c.loft([[-.74, 1.12, 1.78], [-.4, 1.1, 1.84], [.4, 1.1, 1.84], [.74, 1.12, 1.78]], [.07, .07], [.05, .05], IRON, 'steel', { rings: 20, sides: 12, side: [0, 1, 0] });

  const r = .78, wide = .6, bore = .4, w = new Clay();
  tyre(w, r, wide, bore, { lugs: 15, groove: .07, soft: .7, print: 'CRUSH', times: 3 });
  outward(w).turned([[bore * 1.02, -wide * .4], [bore * .9, -wide * .25], [bore * .86, 0], [bore * .92, wide * .3], [bore * 1.04, wide * .42], [bore * 1.04, wide * .42], [bore * 1.01, wide * .46], [bore * .94, wide * .38]], CHROME, 'chrome', 32, 2).turned([[bore * .9, wide * .05], [bore * .5, wide * .1], [bore * .3, wide * .3]], purple, 'gloss', 32, 2).turned([[bore * .36, wide * .24], [bore * .34, wide * .46], [bore * .22, wide * .56], [0, wide * .58]], GOLD, 'gold', 28, 2).turned([[bore * .9, -wide * .15], [0, -wide * .15]], IRON, 'steel', 24, 1);
  for (let i = 0; i < 8; i++) { const t = i / 8 * TAU; outward(w, wide * .1, Math.cos(t) * bore * .62, Math.sin(t) * bore * .62).turned([[.026, 0], [.026, .035], [0, .042]], CHROME, 'chrome', 6, 1); }
  w.place();
  car.wheels([[-1.12, r, -1.2], [1.12, r, -1.2], [-1.12, r, 1.2], [1.12, r, 1.2]], r, w, .1, squash(r, wide, bore), .25);
  return car.finish();
}
