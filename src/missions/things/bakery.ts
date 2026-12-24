import * as T from 'three';
import { bell, noise, type Clay } from '../Clay';
import { Eyes, blink, gape, mouth } from './face';
import { PI, TAU, abs, clamp, cos, damp, hypot, ink, lerp, max, mix, roll, rough, sin, smoothstep, type Kit, type ThingFrame, type ThingView } from './kit';

const R = .32, r = .175, fried = ink(0xc9782a), golden = ink(0xe8a54a), pale = ink(0xfbe3b0), dark = ink(0x8a4313);
const FLAVOURS = [[0xff7fb8, 0xe04a90], [0x5a2a14, 0x3a1608], [0xfff3dc, 0xf0d6a8], [0x4fb4f0, 0x2a7fd0]] as const;
const SPRINKLES = [0xffd23a, 0xff4f6a, 0x4fd0ff, 0xffffff, 0x7be04a, 0x9a5cff];
/** Slightly out of true, the way a hand-dropped doughnut is. */
const uneven = (a: number): number => 1 + .045 * sin(a * 2 + 1) + .025 * sin(a * 3 + 2);
function dough(c: Clay): void {
  c.surface(72, 26, (u, v, out) => { const a = u * TAU, b = v * TAU, w = uneven(a) * (1 + .02 * noise(cos(a) * 6, sin(a) * 6, b)), ring = R + cos(b) * r * w; out.set(cos(a) * ring, sin(a) * ring, sin(b) * r * .82 * w); },
    (_, __, p) => { const ring = hypot(p.x, p.y), side = bell(p.z, .032) * smoothstep(ring, R + .02, R + .1); return mix(mix(golden, fried, .4 + .6 * rough(p, 9)), side > .02 ? pale : dark, side > .02 ? side : .35 * smoothstep(abs(p.z), .1, .15)); }, 'baked');
}
const reach = (a: number): number => 1.28 + .2 * noise(cos(a) * 3 + 7, sin(a) * 3, 1) + .55 * max(0, noise(cos(a) * 6.5, sin(a) * 6.5, 4) - .55);
const icing = (n: number) => (c: Clay): void => {
  const [hex, deep] = FLAVOURS[n]!, main = ink(hex), low = ink(deep), over = (a: number, s: number, lift: number, out: T.Vector3): T.Vector3 => { const b = -PI / 2 + s * reach(a + (s > 0 ? 0 : 9)), w = uneven(a), q = r * w + lift, ring = R + cos(b) * q; return out.set(cos(a) * ring, sin(a) * ring, sin(b) * q * .84); };
  c.surface(84, 20, (u, v, out) => { const s = v * 2 - 1; over(u * TAU, s, .03 * Math.sqrt(max(0, 1 - abs(s) ** 5)) - .002, out); }, (_, v) => mix(main, low, .75 * smoothstep(abs(v * 2 - 1), .72, 1)), 'icing');
  const at = new T.Vector3(), up = new T.Vector3();
  for (let i = 0; i < 64; i++) { const a = roll(i + n * 100) * TAU, s = (roll(i + 200 + n) * 2 - 1) * .82; if (a > .75 && a < 2.4 && s > -.5) continue; over(a, s, .028, at); over(a, s, .1, up).sub(at).normalize(); c.placeOn(at, up, roll(i + 300) * TAU).block([0, .004, 0], [.044, .017, .017], .0085, ink(SPRINKLES[i % 6]!), 'icing', { steps: 1 }); }
  c.place();
};
/** A doughnut making a break for it on its edge. The iced side is turned towards whoever is after it, so its face can always be read. */
export function doughnut(kit: Kit, id: number): ThingView {
  const root = new T.Group(), body = new T.Group(), wheel = new T.Group(), face = new T.Group(), n = id % 4; root.add(body); body.add(wheel, face); body.rotation.order = 'YXZ';
  kit.mesh('doughnut', dough, wheel); kit.mesh('icing ' + n, icing(n), wheel); const high = R + r;
  const eyes = new Eyes(kit, face, { r: .078, iris: [0x3a9a5a, 0xd08a2a, 0x5a6fd8, 0x7a4a2a][n]!, lid: FLAVOURS[n]![1], x: .12, y: R + .045, z: -.165, splay: .12 }), jaw = mouth(kit, face); jaw.position.set(0, -R + .03, -.2);
  let side = id % 2 ? 1 : -1, yaw = side * 2, crumbs = 0, lean = 0;
  return { root, update(f: ThingFrame): boolean {
    if (f.state === 'done') {
      // Round and round like a dropped coin, lower and lower, then flat on its back.
      const t = clamp(f.age / 1.15, 0, 1), tilt = lerp(.12, PI / 2, t * t), spin = f.age * (17 - 9 * t); body.rotation.set(tilt, yaw + (t < 1 ? spin : 1.15 * 8), 0); body.position.y = lerp(high, .16, t * t) + (t < 1 ? 0 : .04 * abs(sin((f.age - 1.15) * 16)) * Math.exp(-(f.age - 1.15) * 7));
      eyes.set({ x: sin(f.age * 13), y: cos(f.age * 13), shut: f.age > 1.4 ? .7 : 0 }); gape(jaw, .07, .06); const fade = 1 - smoothstep(f.age, 1.75, 2.1); body.scale.setScalar(max(.01, fade)); return f.age < 2.1;
    }
    const scared = f.player.length() < 8.5; if (scared && abs(f.player.x) > .5) side = f.player.x > 0 ? -1 : 1; yaw = damp(yaw, side * (PI / 2 + (scared ? .55 : .15)), 5, f.dt); lean = damp(lean, clamp(f.turn, -1, 1), 5, f.dt);
    wheel.rotation.z -= side * f.speed / high * f.dt; const wobble = .07 * sin(f.time * 5.3 + id) * smoothstep(f.speed, .3, 2); body.rotation.set(side * lean * .4 + wobble, yaw, 0); body.position.y = high + .05 * abs(sin(f.time * 9 + id)) * smoothstep(f.speed, 2, 4); face.rotation.z = .1 * sin(f.time * 7 + id) * smoothstep(f.speed, .5, 3);
    const tired = smoothstep(1 - f.energy, .5, .9); eyes.set({ x: scared ? .5 * side * -1 : .5 * sin(f.time), shut: max(.4 * tired, blink(f.time, id)), mood: scared ? -1 : 0 }); gape(jaw, .1, scared ? .055 + .03 * tired + .012 * sin(f.time * 14) : .008);
    if (f.speed > 1.5 && !f.calm && (crumbs -= f.dt) < 0) { crumbs = .16; kit.loose('crumb', root, 0, .4 + Math.random() * .5, .2, (Math.random() - .5) * 1.5, 1.4, 1.4, { size: .035, colour: SPRINKLES[Math.floor(Math.random() * 6)]!, life: .8, gravity: 8 }); }
    return true;
  } };
}
