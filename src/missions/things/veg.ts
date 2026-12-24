import * as T from 'three';
import { noise, type Clay } from '../Clay';
import { Eyes, blink, facing, gape, mouth } from './face';
import { PI, TAU, Wreck, abs, around, clamp, cos, hopHome, ink, lerp, max, min, mix, roll, rough, sin, smoothstep, type Kit, type ThingFrame, type ThingView } from './kit';

const skin = ink(0xe0245e), blush = ink(0xff6d94), root = ink(0xfff0e6), soil = ink(0x5a3a26), leafLight = ink(0x8fd04a), leafDark = ink(0x2f7d33), rib = ink(0xd8f0a0);

/** One arched, crinkled leaf on its stalk, growing up from the origin and leaning along −z. */
function leaf(c: Clay, long: number, wide: number, lean: number): void {
  const at = (v: number): [number, number] => [long * (v - .24 * lean * v ** 3), -long * lean * v * v * .8];
  c.cord([0, .2, .4, .65, .9].map(v => { const [y, z] = at(v); return [0, y, z + .004] as const; }), 1, (_, __, p) => mix(blush, rib, smoothstep(p.y, 0, long * .3)), 'fruit', { rings: 18, sides: 8, bump: t => lerp(.017, .005, t) });
  c.surface(14, 26, (u, v, out) => {
    const s = u * 2 - 1, t = .22 + v * .78, w = wide * sin(min(1, v * .9 + .1) * PI) ** .6 * (1 + .09 * sin(v * 30)) + .004, [y, z] = at(t); out.set(s * w, y, z + abs(s) * w * .4 + .012 * sin(v * 30 + s * 3));
  }, (u, v, p) => { const s = abs(u * 2 - 1), side = 1 - smoothstep(abs(((v * 8 - s * 1.6) % 1 + 1) % 1 - .5), .02, .15); return mix(mix(leafDark, leafLight, .2 + .6 * v + .3 * noise(p.x * 30, p.y * 30, 2)), rib, side * .5); }, 'petal', true);
}
function radishBody(c: Clay): void {
  c.surface(48, 46, (u, v, out) => {
    const a = u * TAU, dome = v < .4, b = v / .4 * PI / 2, s = clamp((v - .4) / .6, 0, 1), r = .27 * (dome ? sin(b) : lerp(cos(s * PI / 2) ** 1.25, .05 * (1 - s), smoothstep(s, .6, .95))), y = dome ? .5 + .21 * cos(b) : .5 - .42 * s, tail = smoothstep(s, .4, 1);
    const crease = 1 + .035 * noise(cos(a) * 2, y * 5, sin(a) * 2) - .03 * smoothstep(sin(y * 90 + cos(a) * 2), .6, 1) * tail; out.set(cos(a) * r * crease + .03 * tail * sin(v * 9), y - .035 * (1 - smoothstep(r, 0, .08)) * (dome ? 1 : 0), sin(a) * r * crease);
  }, (_, __, p) => { const t = smoothstep(p.y + .07 * (rough(p, 9) - .5), .14, .4); const base = mix(mix(root, blush, smoothstep(t, .05, .4)), skin, smoothstep(t, .3, .8)); return mix(base, soil, .75 * smoothstep(rough(p, 26, 3), .74, .8) * (1 - .6 * t)); }, 'fruit');
  around(16, (a, i) => { const y = .13 + .15 * roll(i), l = .05 + .07 * roll(i + 9), r = .05 + .5 * max(0, y - .12); c.cord([[cos(a) * r, y, sin(a) * r], [cos(a) * (r + l * .7), y - .015, sin(a) * (r + l * .7)], [cos(a + .3) * (r + l), y - .05, sin(a + .3) * (r + l)]], .0035, root, 'matte', { rings: 5, sides: 5 }); });
}
/** A little root limb hanging from its joint, ending in a foot or a mitten. */
const limb = (long: number, foot: boolean) => (c: Clay): void => {
  c.loft([[0, .01, 0], [.004, -long * .5, 0], [0, -long, 0]], [.036, .026, .032], [.036, .026, .032], (t, _, p) => mix(blush, root, t + .2 * rough(p, 20)), 'fruit', { rings: 12, sides: 12, side: [1, 0, 0] });
  if (foot) c.ball([0, -long - .005, -.035], [.05, .032, .085], p => mix(root, soil, .6 * smoothstep(-p.y, long + .005, long + .03)), 'fruit', 18);
  else { c.ball([0, -long, 0], [.038, .042, .038], root, 'fruit', 14); c.ball([.03, -long + .015, -.012], [.017, .026, .017], root, 'fruit', 10); }
};

/** A radish that has had enough of the allotment. */
export function radish(kit: Kit, id: number): ThingView {
  const root = new T.Group(), body = new T.Group(), top = new T.Group(), legs: T.Mesh[] = [], arms: T.Mesh[] = []; root.add(body); let stride = id, clod = 0, sweat = 0;
  body.rotation.order = 'YXZ'; kit.mesh('radish', radishBody, body); top.position.y = .7; body.add(top);
  const leaves = [0, 1, 2, 3, 4].map(i => { const m = kit.mesh('radish leaf ' + i % 3, c => leaf(c, [.42, .34, .27][i % 3]!, [.105, .09, .075][i % 3]!, [.5, .75, .95][i % 3]!), top); m.rotation.order = 'YXZ'; m.rotation.y = i * 1.257 + .4; return m; });
  for (const s of [-1, 1]) { const l = kit.mesh('radish leg', limb(.21, true), body), a = kit.mesh('radish arm', limb(.2, false), body); l.position.set(s * .085, .24, 0); a.position.set(s * .25, .47, 0); a.rotation.order = 'ZXY'; legs.push(l); arms.push(a); }
  const eyes = new Eyes(kit, body, { r: .062, iris: 0x5b2a86, lid: 0xb81a4c, x: .088, y: .53, z: -.235, splay: .3 }), jaw = mouth(kit, body); jaw.position.set(0, .385, -.262); jaw.rotation.x = .1;
  return { root, update(f: ThingFrame): boolean {
    // Riding home in the basket: legs up, both mittens on the edge, having a good look round.
    if (f.state === 'held') {
      const bob = sin(f.time * 6 + id * 1.7) * min(1, f.speed / 3); body.position.set(0, .02 * bob, 0); body.rotation.set(.04 * bob, .5 * sin(f.time * .9 + id * 2.3), .07 * bob); body.scale.setScalar(1.3); legs.forEach(l => { l.visible = false; }); arms.forEach((a, i) => { a.rotation.set(-1.15, 0, (i ? 1 : -1) * .55); });
      leaves.forEach((l, i) => { l.rotation.x = -.18 - .3 * (i % 3) - .16 * bob * cos(i) - .08 * sin(f.time * 1.8 + i); }); eyes.set({ x: .7 * sin(f.time * 1.3 + id), y: .2, shut: blink(f.time, id), mood: 0 }); gape(jaw, .085, .012 + .02 * abs(bob)); return true;
    }
    const run = clamp(f.speed / 5, 0, 1), tired = f.state === 'idle' ? smoothstep(1 - f.energy, .45, .9) : 0, caught = f.state === 'done';
    stride += f.dt * (5 + 17 * run) * (run > .04 ? 1 : 0); const step = sin(stride), beat = abs(cos(stride)), go = smoothstep(run, .03, .3);
    legs.forEach((l, i) => { const s = i ? 1 : -1; l.rotation.x = caught ? 1.5 : s * step * 1.05 * go; l.position.y = caught ? .3 : .24 + max(0, -s * cos(stride)) * .05 * go; });
    arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.set(caught ? 0 : -s * step * .5 * go, 0, s * (caught ? 2.7 : .4 + go * (1.35 + .55 * sin(stride * 2 + i)) * (1 - .8 * tired) + .06 * sin(f.time * 2 + i))); });
    const squash = 1 - .1 * go * (1 - beat); body.scale.set(2 - squash, squash, 2 - squash).multiplyScalar(1.3);
    body.position.set(0, .09 * beat * go, 0); body.rotation.set(-.22 * run + .16 * tired, 0, .13 * step * go);
    leaves.forEach((l, i) => { l.rotation.x = -.18 - .3 * (i % 3) - .22 * go * sin(stride * 2 - .8 + i * .5) - .1 * sin(f.time * 1.8 + i) - .5 * run * cos(l.rotation.y) * -1; });
    const scared = f.player.length() < 8.5, see = facing(f.player); eyes.set({ x: scared ? 0 : see.x, y: see.y, shut: caught ? .9 : max(.45 * tired, blink(f.time, id)), mood: scared ? -1 : 0 });
    gape(jaw, .075 + .02 * run, caught ? .06 : scared ? .045 + .05 * tired + .02 * sin(stride * 2) : .008);
    if (go > .5 && !f.calm && (clod -= f.dt * run) < 0) { clod = .1; kit.loose('crumb', root, (Math.random() - .5) * .2, .05, .15, (Math.random() - .5), 1.3 + Math.random(), 1.6, { size: .05 + .05 * Math.random(), colour: 0x5a3a26, life: .6, gravity: 9 }); }
    if (tired > .4 && !f.calm && (sweat -= f.dt) < 0) { sweat = .22; const s = Math.random() < .5 ? -1 : 1; kit.loose('crumb', root, s * .25, .95, 0, s * 1.1, 1.2, .3, { size: .04, colour: 0xa8e2ff, life: .5, gravity: 7 }); }
    return !caught || hopHome(body, f);
  } };
}

const rind = ink(0x1f5a2a), stripe = ink(0x9fd06a), pale = ink(0xf0e6a8), flesh = ink(0xf0384a), wet = ink(0xc4162e), whiteRind = ink(0xe9f4d2), seed = ink(0x1c1014);
const rindTint = (p: T.Vector3): T.Color => {
  const a = Math.atan2(p.x, p.z), jag = .5 * noise(p.y * 9, cos(a) * 3, sin(a) * 3) + .22 * noise(p.y * 26, cos(a) * 8, sin(a) * 8), band = abs(((a / TAU * 9 + jag) % 1 + 1) % 1 - .5) * 2;
  const base = mix(mix(stripe, rind, .18 + .3 * rough(p, 30)), rind, smoothstep(band, .36, .52)), sat = smoothstep(-(p.z * -.55 + p.y * .83 - .08), .33, .47); return mix(base, pale, .85 * sat);
};
const MW = .52, MH = .47;
function melonShell(c: Clay): void {
  c.surface(66, 44, (u, v, out) => { const a = u * TAU, b = v * PI, w = 1 + .012 * noise(cos(a) * 3, cos(b) * 3, sin(a) * 3), dimple = .045 * (1 - smoothstep(b, 0, .28)); out.set(cos(a) * sin(b) * MW * w, cos(b) * MH * w - dimple, sin(a) * sin(b) * MW * w); }, (_, __, p) => rindTint(p), 'fruit');
}
function stem(c: Clay): void { c.loft([[0, -.02, 0], [.01, .06, .01], [.07, .12, .02], [.13, .1, .05], [.13, .05, .06], [.095, .05, .05]], [.045, .026, .02, .017, .012, .006], [.045, .026, .02, .017, .012, .006], (t, a, p) => mix(ink(0x6f7a35), ink(0xa88a50), .5 * t + .5 * abs(sin(a * 3)) * rough(p, 30)), 'bark', { rings: 40, sides: 14, side: [0, 0, 1] }); }
function bow(c: Clay): void {
  const red = ink(0xd62a3e), dark = ink(0x7d1024), dot = ink(0xfff0d8);
  for (const s of [-1, 1]) c.surface(44, 40, (u, v, out) => { const a = u * TAU, w = .03 + .1 * sin(min(1, v * 1.05) * PI * .62), fold = 1 + .16 * sin(a * 2 + v * 5) * v; out.set(s * (.015 + v * .2), sin(a) * w * fold, cos(a) * (.022 + .045 * sin(v * PI)) * fold); }, (_, v, p) => mix(mix(red, dark, .75 * (1 - smoothstep(v, 0, .35)) * abs(sin(p.y * 120))), dot, 1 - smoothstep(Math.hypot((((p.x * 17) % 1 + 1) % 1) - .5, ((p.y * 17 + floorOdd(p.x * 17)) % 1 + 1) % 1 - .5), .2, .27)), 'satin');
  c.block([0, 0, -.015], [.06, .075, .075], .025, dark, 'satin');
}
const floorOdd = (x: number): number => Math.floor(x) % 2 ? .5 : 0;
/** One wet wedge out of the middle, with the rind still on. */
const chunk = (n: number) => (c: Clay): void => {
  const wide = .5 + .25 * roll(n), high = .55 + .3 * roll(n + 5), R = .5;
  c.surface(30, 26, (u, v, out) => {
    const a = u * TAU, b = v * PI, x = sin(b) * cos(a), y = sin(b) * sin(a), z = cos(b), box = 1 / (abs(x) ** 5 + abs(y) ** 5 + abs(z) ** 5) ** .2, th = x * box * wide, ph = y * box * high, r = R * lerp(.12 + .16 * noise(th * 6 + n, ph * 6, 1), 1, (z * box + 1) / 2); out.set(sin(th) * cos(ph) * r, sin(ph) * r, cos(th) * cos(ph) * r - R * .7);
  }, (_, __, p) => { const r = Math.hypot(p.x, p.y, p.z + R * .7); if (r > R * .985) return mix(rind, stripe, smoothstep(noise(p.x * 14 + n, p.y * 3, 1), .5, .6)); return mix(mix(wet, flesh, smoothstep(r, .15, .32) + .3 * (rough(p, 22) - .5)), whiteRind, smoothstep(r, R * .86, R * .93)); }, 'icing');
  for (let i = 0; i < 7; i++) { const th = (roll(i + n) - .5) * wide * 1.6, up = i % 2 ? 1 : -1, r = R * (.55 + .25 * roll(i + 3)); c.ball([sin(th) * r * cos(high), sin(high * up) * r, cos(th) * cos(high) * r - R * .7], [.013, .013, .024], seed, 'gloss', 10); }
};
function juice(c: Clay): void { c.surface(64, 14, (u, v, out) => { const a = u * TAU, r = v * (.62 + .5 * noise(cos(a) * 2.4, sin(a) * 2.4, 5) + .3 * noise(cos(a) * 7, sin(a) * 7, 2)); out.set(cos(a) * r, .012 + .016 * (1 - v ** 4), sin(a) * r); }, (_, v) => mix(ink(0x8e0f22), wet, v), 'icing'); }

/** A rival melon with an opinion of itself. Three of a kind: smug, bored and posing. */
export function melon(kit: Kit, id: number): ThingView {
  const root = new T.Group(), body = new T.Group(), whole = new T.Group(), kind = id % 3; root.add(body); body.add(whole); body.position.y = MH - .01; body.scale.setScalar(1.08);
  kit.mesh('melon', melonShell, whole); const stalk = kit.mesh('melon stem', stem, whole); stalk.position.y = MH - .055; stalk.rotation.y = roll(id) * 6;
  const tie = kit.mesh('melon bow', bow, whole); tie.position.set(0, -.245, -.475); tie.rotation.set(-.5, 0, .06 * (kind - 1));
  const eyes = new Eyes(kit, whole, { r: .088, iris: [0x3f8f3a, 0x8a5a2a, 0x2f7fb8][kind]!, lid: 0x3d7a35, x: .15, y: .11, z: -.445, splay: .32 }), jaw = mouth(kit, whole); jaw.position.set(0, -.08, -.518); let wreck: Wreck | undefined, bits: T.Group | undefined, pool: T.Mesh | undefined;
  return { root, update(f: ThingFrame): boolean {
    const d = f.player.length(), panic = 1 - smoothstep(d, 2.4, 4.2), see = facing(f.player);
    if (f.state !== 'done') {
      const shake = panic * (f.calm ? 0 : .02), pose = kind === 2 ? sin(f.time * 1.6 + id) : 0; body.position.x = shake * sin(f.time * 47); body.rotation.set(0, pose * .3, (kind === 0 ? .07 : 0) + pose * .1 + .02 * sin(f.time * 1.3 + id) + shake * 3 * sin(f.time * 39));
      eyes.set(panic > .4 ? { x: see.x, y: .3, shut: -.18, mood: -1 } : { x: see.x, y: see.y * .4, shut: max(blink(f.time, id), [.42, .56, .15][kind]!), mood: [.5, -.2, .1][kind]! });
      gape(jaw, lerp([.13, .08, .15][kind]!, .1, panic), lerp([.012, .006, .05][kind]!, .1 + .015 * sin(f.time * 31), panic)); jaw.rotation.z = (1 - panic) * (kind === 0 ? .2 : 0); return true;
    }
    if (!wreck) {
      wreck = new Wreck(); bits = new T.Group(); root.add(bits); whole.visible = false;
      for (let i = 0; i < 11; i++) { const m = kit.mesh('melon chunk ' + i % 4, chunk(i % 4), bits), a = i * 2.4; m.position.set(sin(a) * .25, .28 + .5 * roll(i), cos(a) * .25); m.rotation.set(i, a, i * 2); m.scale.setScalar(.72 + .4 * roll(i + 2)); wreck.add(m, .12); }
      wreck.blow(f.player); pool = kit.mesh('melon juice', juice, root); pool.castShadow = false; pool.rotation.y = id;
      for (let i = 0; i < 34; i++) { const a = Math.random() * TAU, p = 1 + 3 * Math.random(), dark = i % 4 === 0; kit.loose('crumb', root, 0, .5, 0, sin(a) * p, 2 + 3 * Math.random(), cos(a) * p, { size: dark ? .035 : .05 + .07 * Math.random(), colour: dark ? 0x1c1014 : 0xf0384a, life: .9, gravity: 10 }); }
      for (let i = 0; i < 8; i++) { const a = i * .785; kit.puff(root, 0, .5, 0, sin(a) * 2, 1, cos(a) * 2, { size: .5, grow: 2, life: .5, alpha: .5, colour: 0xff7a84 }); }
    }
    pool!.scale.setScalar(.72 * max(.01, smoothstep(f.age, .15, .6) * (1 - smoothstep(f.age, 5, 6.4)))); wreck.tick(f.dt, f.age > 4.6 ? 1 : 0); return f.age < 6.4;
  } };
}
