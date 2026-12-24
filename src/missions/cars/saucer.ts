import { Vector3 } from 'three';
import type { RideModel } from '../../core/MidwayModels';
import { Clay, noise, type V3 } from '../Clay';
import { box, CarBuild, CHROME, DARK, gauge, GOLD, horns, ink, IVORY, mix, padded, pedals, roadGlow, STEEL, TAU, words } from './kit';

/** Matt's flying saucer. Bought second-hand, one careful owner, eleven light years on the clock. */
export function saucer(): RideModel {
  const car = new CarBuild('saucer', .4), c = car.body, lilac = ink(0xc9a4ff), blue = ink(0x6fa8ff), rose = ink(0xffb7e6), night = ink(0x2b2150), pink = ink(0xf06aa8);
  // The metal turns from lilac to blue as it goes round and as it curves away.
  const sheen = (p: Vector3): ReturnType<typeof ink> => { const a = Math.atan2(p.z, p.x), r = Math.hypot(p.x, p.z); return mix(mix(lilac, blue, .5 + .5 * Math.sin(a * 2 + r * 2.4)).clone(), rose, .35 * (.5 + .5 * Math.sin(a * 3 - r * 5 + 1))).clone(); };
  const lathe = (profile: readonly (readonly [number, number])[], finish: 'pearl' | 'steel' | 'felt', down = 40, tint: (p: Vector3) => ReturnType<typeof ink> = sheen, around = 96): void => {
    const pts = profile.map(p => new Vector3(p[0], p[1], 0));
    c.surface(around, down, (u, v, out) => { const f = v * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i, a = pts[Math.max(0, i - 1)]!, b = pts[i]!, d = pts[i + 1]!, e = pts[Math.min(pts.length - 1, i + 2)]!; const q = (k: 'x' | 'y'): number => .5 * (2 * b[k] + (d[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t ** 3); out.set(Math.cos(u * TAU) * Math.max(0, q('x')), q('y'), Math.sin(u * TAU) * Math.max(0, q('x'))); }, (_u, _v, p) => tint(p), finish);
  };
  lathe([[.86, .99], [1.0, .95], [1.25, .84], [1.52, .7], [1.69, .59], [1.74, .51]], 'pearl');
  lathe([[1.74, .51], [1.7, .44], [1.45, .36], [1.1, .28], [.7, .235], [.52, .23]], 'pearl');
  // The cabin, and a rolled lip for the glass to sit in.
  lathe([[.86, .99], [.83, .9], [.8, .7], [.74, .54], [.6, .5], [0.001, .5]], 'felt', 24, () => night, 56);
  c.surface(72, 10, (u, v, out) => { const a = u * TAU, b = v * TAU; out.set(Math.cos(a) * (.87 + Math.cos(b) * .035), .995 + Math.sin(b) * .035, Math.sin(a) * (.87 + Math.cos(b) * .035)); }, () => CHROME, 'chrome');
  c.surface(96, 10, (u, v, out) => { const a = u * TAU, b = v * TAU; out.set(Math.cos(a) * (1.735 + Math.cos(b) * .03), .51 + Math.sin(b) * .035, Math.sin(a) * (1.735 + Math.cos(b) * .03)); }, () => CHROME, 'chrome');
  // Panel seams with a rivet here and there.
  for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * TAU, at = (r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r]; c.cord([at(.92, .984), at(1.25, .845), at(1.4, .77)], .006, night, 'steel', { rings: 8, sides: 6, side: [-Math.sin(a), 0, Math.cos(a)] }); for (const [r, y] of [[1.0, .955], [1.18, .88]] as const) c.ball([Math.cos(a + .035) * r, y, Math.sin(a + .035) * r], [.014, .012, .014], STEEL, 'steel', 8); }

  // Sixteen bulbs under glass, lit in turn.
  const bulbs = 16, hues = [0xff5fa8, 0xffd23a, 0x5ff0c0, 0x66b8ff].map(ink), lit = [new Clay(), new Clay(), new Clay(), new Clay()];
  for (let i = 0; i < bulbs; i++) {
    const a = i / bulbs * TAU, r = 1.53, n = new Vector3(Math.cos(a) * .5, .87, Math.sin(a) * .5).normalize(), at = new Vector3(Math.cos(a) * r, .692, Math.sin(a) * r), hue = hues[i % 4]!;
    c.placeOn(at, n).turned([[.115, -.02], [.115, .012], [.1, .024], [.088, .012]], CHROME, 'chrome', 22, 2).turned([[.09, .012], [0, .008]], mix(hue, DARK, .5).clone(), 'gloss', 16, 1).ball([0, .03, 0], [.045, .05, .045], mix(hue, IVORY, .3).clone(), 'gloss', 12);
    lit[i % 4]!.placeOn(at, n).ball([0, .03, 0], [.05, .055, .05], mix(hue, IVORY, .35).clone(), 'glow', 12).turned([[.088, .016], [0, .014]], hue, 'glow', 16, 1);
    car.pane().placeOn(at, n).turned([[.098, .014], [.09, .055], [.05, .088], [0, .096]], CHROME, 'gloss', 20, 3);
  }
  c.place(); car.glass.place();
  lit.forEach((clay, i) => car.moving(clay, [0, 0, 0], (m, { time, on }) => { m.visible = on ? Math.floor(time * 9) % 4 === i : (Math.floor(time * 1.4) + i) % 4 === 0; }));

  // One clear bubble, with two chrome ribs and an aerial.
  const bubble = (a: number, b: number): V3 => [Math.cos(a) * Math.cos(b) * .86, 1.0 + Math.sin(b) ** .92 * 1.12, Math.sin(a) * Math.cos(b) * .86];
  car.pane().surface(56, 22, (u, v, out) => out.set(...bubble(u * TAU, v * Math.PI / 2)), () => CHROME, 'gloss');
  c.cord(Array.from({ length: 13 }, (_, i) => { const t = i / 12 * Math.PI; return bubble(t < Math.PI / 2 ? 0 : Math.PI, t < Math.PI / 2 ? t : Math.PI - t); }), .014, CHROME, 'chrome', { rings: 48, sides: 8, side: [0, 0, 1] });
  c.place([0, 2.11, 0]).turned([[.075, 0], [.07, .03], [.03, .05], [.014, .08], [.012, .3], [0, .3]], CHROME, 'chrome', 20, 3).ball([0, .33, 0], [.05, .05, .05], pink, 'gloss', 16).place();
  const beep = new Clay().ball([0, 0, 0], [.053, .053, .053], ink(0xff9ad0), 'glow', 14); car.moving(beep, [0, 2.44, 0], (m, { time }) => { m.visible = time % 1.2 < .25; });

  // Inside: a proper chair, a wheel, and buttons nobody has tried.
  padded(c, [0, .69, .14], [Math.PI / 2 - .06, 0, 0], [.78, .56, .16], pink, { cols: 5, rows: 3, piping: IVORY });
  padded(c, [0, 1.02, .465], [-.16, 0, 0], [.76, .66, .16], pink, { cols: 5, rows: 4, piping: IVORY });
  c.place([0, .5, .16]).turned([[.24, 0], [.22, .03], [.07, .06], [.07, .14]], CHROME, 'chrome', 24, 2).place();
  c.loft([[-.56, .93, -.36], [-.34, .97, -.58], [0, .985, -.66], [.34, .97, -.58], [.56, .93, -.36]], [.09, .13, .14, .13, .09], [.05, .06, .06, .06, .05], ink(0x3d3170), 'gloss', { rings: 30, sides: 16, side: [0, 0, 1] });
  gauge(c, [-.13, 1.055, -.63], -1.0, .05, .4); gauge(c, [.13, 1.055, -.63], -1.0, .05, -1); for (let i = 0; i < 7; i++) if (i !== 3) c.ball([(i - 3) * .125, 1.035 - Math.abs(i - 3) * .008, -.52 + Math.abs(i - 3) * .042], [.022, .02, .022], hues[i % 4]!, 'gloss', 12);
  // A little steering yoke. Up and down are on the pedals, probably.
  car.steering('saucer', [0, 1.02, -.6], DARK, (w, r) => { w.place([0, 0, 0], [Math.PI / 2, 0, 0]).turned([[r * .36, -.012], [r * .36, .01], [r * .24, .03], [0, .036]], pink, 'gloss', 24, 3).place(); }, 'rubber');
  pedals(c, .18, .6, -.65);
  horns(c, .16, .93, -1.02, .6);
  words(c, 'HONK', [0, .796, -1.36], [1.09, 0, 0], .014, GOLD, 'gold');

  // Three landing legs that fold when it takes off.
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + Math.PI / 2, leg = new Clay().cord([[0, .02, 0], [.12, -.16, 0], [.2, -.31, 0]], .03, CHROME, 'chrome', { rings: 10, sides: 10, side: [0, 0, 1] }).place([.21, -.36, 0]).turned([[0, .05], [.05, .045], [.11, .015], [.12, 0], [.11, -.012], [0, -.012]], STEEL, 'steel', 22, 2).place();
    const swing = car.moving(leg, [Math.cos(a) * 1.0, .37, Math.sin(a) * 1.0], (m, { on, dt }) => { m.rotation.z += ((on ? 1.35 : 0) - m.rotation.z) * (1 - Math.exp(-6 * dt)); }); swing.rotation.set(0, -a, 0, 'YXZ');
  }
  // Under the hull: a glowing ring, and the beam.
  c.place([0, .225, 0]).turned([[.52, .02], [.5, -.02], [.42, -.03], [.4, 0]], CHROME, 'chrome', 40, 2).turned([[.41, -.004], [0, -.004]], ink(0x9ff5ff), 'glow', 32, 1).place();
  const beam = new Clay().surface(48, 14, (u, v, out) => { const a = u * TAU, r = .4 + v * .75; out.set(Math.cos(a) * r, -v * 2.4, Math.sin(a) * r); }, (u, v) => ink(0x7fe9ff).multiplyScalar((.04 + .11 * noise(Math.cos(u * TAU) * 4, 0, Math.sin(u * TAU) * 4)) * (1 - v) ** .7), 'matte');
  car.moving(beam, [0, .2, 0], (m, { drive, on, time }) => { m.visible = on && drive.pulse > .05; m.scale.set(drive.pulse, 1, drive.pulse); m.rotation.y = time * .7; }, 'light').visible = false;
  car.lamps.push({ x: 0, y: 0, z: 0, r: .1, tint: ink(0x7fe9ff), under: true });
  car.moving(roadGlow(2.4, 2.4, ink(0x7fe9ff), .5), [0, -2.1, 0], (m, { drive, on }) => { m.visible = on && drive.pulse > .05; }, 'light').visible = false;
  // Dust, torn grass and a surprised daisy spiral up the middle.
  for (let k = 0; k < 3; k++) {
    const bits = new Clay();
    for (let i = 0; i < 26; i++) { const h = (q: number): number => { const v = Math.sin((i + 1) * q + k * 7.7) * 43758.5453; return v - Math.floor(v); }, a = h(12.99) * TAU, r = .12 + .8 * h(78.23), y = h(37.72) * .75; if (i % 3) bits.place([Math.cos(a) * r, y, Math.sin(a) * r], [i, i * 2, i * 3]).loft([[0, -.09, 0], [.02, 0, 0], [.08, .1, 0]], [.017, .014, .002], [.005, .005, .002], ink(i % 2 ? 0x5fa82c : 0x86c545), 'leaf', { rings: 5, sides: 6, side: [0, 0, 1] }); else bits.place().ball([Math.cos(a) * r, y, Math.sin(a) * r], [.02 + .03 * h(5.1), .018 + .02 * h(9.7), .03], ink(i % 2 ? 0x9a7a52 : 0x6e5236), 'clay', 8); }
    if (!k) { bits.place([.3, .3, .1], [.5, 0, .4]); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; bits.ball([Math.cos(a) * .042, 0, Math.sin(a) * .042], [.024, .006, .024], IVORY, 'petal', 8); } bits.ball([0, .005, 0], [.024, .014, .024], GOLD, 'matte', 10); }
    car.moving(bits, [0, -2, 0], (m, { drive, on, time }) => { const t = (time * .42 + k / 3) % 1; m.visible = on && drive.pulse > .05; m.position.y = -2.1 + t * 2.0; m.rotation.y = time * 2.6 + k; const s = (1.05 - .62 * t) * Math.min(1, t * 6) * Math.min(1, (1 - t) * 6); m.scale.set(s, 1, s); }).visible = false;
  }
  const stop = new Clay(); for (const s of [-1, 1]) { stop.ball([s * .3, .575, 1.683], [.075, .03, .024], ink(0xff3020), 'glow', 14); c.ball([s * .3, .575, 1.675], [.085, .038, .03], CHROME, 'chrome', 16).ball([s * .3, .575, 1.68], [.074, .029, .032], ink(0x9c0f1c), 'gloss', 14); } car.brake(stop);
  return car.finish();
}
