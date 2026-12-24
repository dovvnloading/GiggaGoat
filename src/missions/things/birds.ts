import * as T from 'three';
import { bell, noise, type Clay } from '../Clay';
import { tended } from '../sets/tended';
import { Eyes, blink, facing } from './face';
import { PI, TAU, abs, clamp, cos, damp, hopHome, ink, lerp, max, min, mix, roll, sin, smoothstep, type Kit, type ThingFrame, type ThingView } from './kit';

type Tone = (p: T.Vector3) => T.Color;
/** One feather from the origin along +z, lying flat, with its shaft and a few splits in the vane. */
export function quill(c: Clay, long: number, wide: number, tone: T.Color, tip = tone, curl = .1): void {
  const shaft = mix(tone, ink(0xfff6e0), .6);
  c.surface(6, 9, (u, v, out) => { const s = u * 2 - 1, w = wide * sin(min(1, v * .86 + .1) * PI) ** .55 * (1 - .12 * smoothstep(sin(v * 31 + abs(s) * 6), .8, 1) * abs(s)); out.set(s * w, abs(s) * -wide * .22 + .008 * (1 - abs(s)) + curl * long * sin(v * PI * .6), v * long); },
    (u, v) => { const s = abs(u * 2 - 1); return mix(mix(tone, tip, smoothstep(v, .62, .75)), shaft, s < .13 ? .75 : .18 * smoothstep(sin(v * 60 + s * 9), .2, 1)); }, 'petal', true);
}
/** A folded wing against the side of the body: long flight feathers under two rows of shorter ones. */
function wingArt(c: Clay, long: number, tone: T.Color, over: T.Color, tip: T.Color): void {
  const count = [8, 7, 6, 6, 5], reach = [1, .64, .4, .28, .2], shrink = [.42, .3, .1, .05, 0], drop = [.24, .22, .2, .15, .1];
  for (let row = 0; row < 5; row++) for (let i = 0, n = count[row]!; i < n; i++) {
    const t = i / (n - 1), l = long * reach[row]! * (1 - shrink[row]! * t); c.place([.012 + .009 * row, .05 + .006 * row - t * long * drop[row]!, -.05 + t * .04 - row * .008], [.05 + t * .26, 0, PI / 2 - .1 - row * .05]); quill(c, l, long * (row > 2 ? .07 : .085), row > 1 ? over : tone, row ? (row > 1 ? over : tone) : tip, .05);
  }
  c.place().ball([.012, .02, -.03], [.03, .055, .05], over, 'feather', 16);
}
interface Legs { hips: T.Group[]; stride(phase: number, amount: number): void }
function legs(kit: Kit, parent: T.Object3D, name: string, build: (c: Clay) => void, x: number, y: number, z: number): Legs {
  const hips = [-1, 1].map(s => { const g = new T.Group(); g.position.set(s * x, y, z); parent.add(g); kit.mesh(name, build, g); return g; });
  return { hips, stride(phase, amount) { hips.forEach((h, i) => { const p = phase + i * PI; h.rotation.x = sin(p) * .85 * amount; h.position.y = y + max(0, cos(p)) * .06 * amount; }); } };
}
const shank = (c: Clay, y: number, hue: T.Color, thigh: Tone | T.Color, web = false): void => {
  const nail = ink(0x4a3a2c), scale: Tone = p => mix(hue, mix(hue, nail, .5), .6 * smoothstep(sin(p.y * 190), .3, .8)); c.ball([0, web ? .01 : -.02, .02], web ? [.048, .085, .062] : [.07, .1, .085], thigh, 'feather', 20);
  c.cord([[0, -.06, .02], [0, -y * .55, .045], [0, -y + .02, 0]], .017, (_, __, p) => scale(p), 'plastic', { sides: 10 });
  for (const a of [-.5, 0, .5, PI]) { const l = a === PI ? .055 : .11, dx = sin(a) * l, dz = -cos(a) * l; c.cord([[0, -y + .022, 0], [dx * .6, -y + .024, dz * .6], [dx, -y + .01, dz]], .012, (_, __, p) => mix(hue, nail, .35 * smoothstep(sin((p.x * sin(a) - p.z * cos(a)) * 160), .3, .8)), 'plastic', { rings: 9, sides: 8 }); c.loft([[dx, -y + .012, dz], [dx * 1.2, -y + .008, dz * 1.2], [dx * 1.32, -y + .002, dz * 1.32]], [.008, .006, .001], [.008, .006, .001], nail, 'gloss', { rings: 5, sides: 7 }); }
  if (web) c.surface(18, 6, (u, v, out) => { const a = (u * 2 - 1) * .5, l = .105 * v * (1 - .22 * cos((u * 4 + 1) * PI) ** 2 * smoothstep(v, .5, 1)); out.set(sin(a) * l, -y + .013, -cos(a) * l); }, () => hue, 'petal', true);
};

interface Breed { body: Tone; hackle: T.Color; wing: T.Color; over: T.Color; tail: T.Color; shank: T.Color; loose: number }
const white = ink(0xfffaf0), soot = ink(0x2b2d33), rust = ink(0xb5541f), amber = ink(0xe0923a), petrol = ink(0x17443f);
const BREEDS: Breed[] = [
  { body: p => mix(white, ink(0xe0d3bc), .5 * smoothstep(-p.y + .45, 0, .25)), hackle: white, wing: ink(0xf0e8d8), over: white, tail: ink(0xf4ecdc), shank: ink(0xf0b030), loose: 0xfffaf0 },
  { body: p => mix(soot, white, smoothstep(noise(p.x * 24, p.y * 24, p.z * 24), .5, .58)), hackle: ink(0xe4e2dc), wing: ink(0x3a3d45), over: ink(0x8d9096), tail: soot, shank: ink(0xe8c27a), loose: 0x9a9da3 },
  { body: p => mix(rust, amber, smoothstep(noise(p.x * 9, p.y * 9, p.z * 9) + p.y, .7, 1.2)), hackle: ink(0xf0a83e), wing: ink(0x7c3413), over: rust, tail: petrol, shank: ink(0xf0b030), loose: 0xc8662a },
];
const comb = ink(0xd41f2c), combDeep = ink(0x8c0f1c);
/** A hen that has decided against going home. White, speckled or ginger. */
export function chicken(kit: Kit, id: number): ThingView {
  const n = id % 3, b = BREEDS[n]!, root = new T.Group(), body = new T.Group(), neck = new T.Group(), head = new T.Group(), wings = [-1, 1].map(s => { const g = new T.Group(); g.position.set(s * .185, .54, -.1); g.scale.x = s; body.add(g); kit.mesh('hen wing ' + n, c => wingArt(c, .34, b.wing, b.over, n === 2 ? petrol : b.wing), g); return g; });
  root.add(body); body.add(neck); neck.position.set(0, .55, -.2); neck.add(head); head.position.set(0, .25, -.05);
  kit.mesh('hen body ' + n, c => {
    c.loft([[0, .62, .33], [0, .5, .16], [0, .44, -.04], [0, .47, -.2], [0, .56, -.27]], [.05, .185, .225, .2, .1], [.07, .185, .215, .19, .1], (_, __, p) => b.body(p), 'feather', { rings: 44, sides: 40, caps: [.04, .06], bump: (t, a) => 1 + .02 * noise(cos(a) * 9, t * 26, sin(a) * 9) });
    for (let i = 0; i < 11; i++) { const s = (i - 5) / 5; c.place([s * .035, .58 + .03 * (1 - abs(s)), .28], [-.95 + .28 * abs(s), s * .55, s * .5]); quill(c, .3 - .06 * abs(s), .035, b.tail, n === 1 ? ink(0xe4e2dc) : b.tail, .2); } c.place();
    for (let i = 0; i < 26; i++) { const a = (roll(i) - .5) * 2.4, v = roll(i + 40); c.place([sin(a) * .2, .5 - .16 * v, -.13 - .1 * cos(a) * (1 - .2 * v)], [1.75, -a, 0]); quill(c, .1, .032, n === 2 ? amber : b.over, undefined, .12); } c.place();
  }, body);
  kit.mesh('hen neck ' + n, c => {
    c.loft([[0, -.04, .02], [0, .09, -.03], [0, .2, -.05], [0, .27, -.05]], [.125, .1, .072, .06], [.13, .1, .072, .06], b.hackle, 'feather', { rings: 26, sides: 28 });
    for (let i = 0; i < 40; i++) { const a = roll(i) * TAU, v = floorRow(i), r = lerp(.068, .115, v); c.place([sin(a) * r, .21 - .17 * v, -.045 + .04 * v - cos(a) * r], [1.35 + .1 * roll(i + 7), -a, 0]); quill(c, .1, .02, b.hackle, n === 2 ? rust : b.hackle, .06); } c.place();
  }, neck);
  kit.mesh('hen head ' + n, c => {
    c.ball([0, .02, 0], [.074, .078, .085], p => mix(b.hackle, comb, .75 * bell(p.z + .05, .035) * smoothstep(.05 - abs(p.y - .015), 0, .03)), 'feather', 30);
    c.loft([[0, .012, -.07], [0, .01, -.12], [0, -.014, -.158]], [.03, .021, .003], [.022, .017, .003], ink(0xf0ab2c), 'gloss', { rings: 12, sides: 16 }); c.loft([[0, -.012, -.07], [0, -.016, -.1], [0, -.022, -.13]], [.022, .015, .003], [.011, .009, .002], ink(0xc9811c), 'gloss', { rings: 9, sides: 14 });
    c.surface(44, 14, (u, v, out) => { const t = v < .5 ? v * 2 : 2 - v * 2, x = u, high = .03 + .062 * sin(min(1, x * .9 + .12) * PI) ** .7 * (.55 + .45 * abs(sin(x * PI * 4.4)) ** .55); out.set((v < .5 ? 1 : -1) * .013 * (1 - t) ** .5 * (1 + .3 * noise(u * 18, v * 9, 1)), .06 + t * high, -.075 + x * .16); }, (_, v) => mix(comb, combDeep, .5 * abs(v * 2 - 1)), 'fruit', true);
  }, head);
  const wattles = [-1, 1].map(s => { const w = kit.mesh('hen wattle', c => c.ball([0, -.035, 0], [.012, .042, .022], p => mix(comb, combDeep, .5 * noise(p.x * 60, p.y * 60, p.z * 60)), 'fruit', 18, (_, y) => 1 - .25 * y), head); w.position.set(s * .017, -.035, -.075); return w; });
  const eyes = new Eyes(kit, head, { r: .034, iris: 0xf08a18, lid: 0xe8685a, x: .052, y: .035, z: -.036, splay: .85, pupil: .42 }), walk = legs(kit, body, 'hen leg ' + n, c => shank(c, .32, b.shank, b.body), .09, .33, 0);
  let phase = 0, flap = 0, shed = 0, stretch = 0;
  return { root, update(f: ThingFrame): boolean {
    if (f.state === 'done' && tended(kit, 'chicken')) return false;
    const caught = f.state === 'done', scared = !caught && (f.speed > 2.5 || f.player.length() < 6), go = smoothstep(f.speed, .2, 3.5); phase += f.speed * f.dt * 5.2; flap = damp(flap, scared || caught ? 1 : 0, 9, f.dt); stretch = damp(stretch, scared ? 1 : 0, 8, f.dt); walk.stride(phase, go);
    const beat = sin(f.time * 26 + id); wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.set(.35 * flap, s * .2 * flap, s * flap * (1.05 + .75 * beat)); }); body.position.y = .03 * go * abs(sin(phase)) + .02 * flap * beat; body.rotation.set(-.12 * stretch, 0, .09 * go * sin(phase));
    const peck = scared || caught ? 0 : smoothstep(sin(f.time * .8 + id * 2.1), .35, .6), tap = peck * abs(sin(f.time * 9)); neck.rotation.set(-.75 * stretch - 1.75 * peck - .25 * tap + .1 * go * sin(phase * 2), 0, 0); head.rotation.set(.6 * stretch + .9 * peck, scared ? .5 * sin(f.time * 5) : .5 * Math.sign(sin(f.time * 1.7 + id)) * (1 - peck), 0);
    wattles.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * .1 + .4 * sin(f.time * 17 + i) * max(go, tap); }); const see = facing(f.player); eyes.set({ x: see.x * .4, y: see.y * .3, shut: blink(f.time, id), mood: scared ? -1 : 0 });
    if ((scared && f.speed > 1.5 || caught && f.age < .4) && !f.calm && (shed -= f.dt) < 0) { shed = caught ? .035 : .28; kit.loose('flake', root, (roll(phase) - .5) * .4, .6, .1, (Math.random() - .5) * 1.6, 1 + Math.random(), .8 * Math.random(), { size: .11, colour: b.loose, life: 2.2, gravity: 1.1, drag: 2.2, spin: 3 }); }
    return !caught || hopHome(root.children[0]!, f);
  } };
}
const floorRow = (i: number): number => Math.floor(i / 10) / 3;

/** A crinkle-cut chip along y: ridged, golden, browner at the ends, with salt stuck to it. */
const chip = (c: Clay, seed: number): void => {
  const gold = ink(0xf2b02c), brown = ink(0xa8590f), pale = ink(0xffd466), l = .13 + .08 * roll(seed), ridge = (y: number): number => sin(y * 250 + seed), at = (y: number): number => .012 * sin(y * 14 + seed);
  c.surface(20, 44, (u, v, out) => { const a = u * TAU, cap = min(1, min(v, 1 - v) * 9) ** .4, y = (v - .5) * l, q = (abs(cos(a)) ** 5 + abs(sin(a)) ** 5) ** -.2 * .0125 * cap * (1 + .1 * ridge(y)); out.set(cos(a) * q + at(y), y, sin(a) * q); },
    (_, __, p) => mix(mix(mix(gold, pale, .45 + .45 * ridge(p.y)), brown, .75 * smoothstep(abs(p.y) / l, .38, .5)), brown, .4 * smoothstep(noise(p.x * 60, p.y * 24, p.z * 60 + seed), .5, .8)), 'baked');
  for (let i = 0; i < 7; i++) { const y = (roll(i + seed) - .5) * l * .85, a = i * 1.57; c.place([at(y) + cos(a) * .0135, y, sin(a) * .0135], [i, i * 2, 0]).block([0, 0, 0], [.004, .004, .004], .001, ink(0xffffff), 'gloss', { steps: 1 }); } c.place();
};
const paperCone = (c: Clay): void => {
  const news = ink(0xf2ead6), print = ink(0x8a8577), grease = ink(0xc9a866);
  c.surface(48, 24, (u, v, out) => { const a = u * TAU, inn = v > .62, t = inn ? 1 - (v - .62) / .38 * .5 : v / .62, r = lerp(.012, .098, t) * (inn ? .95 : 1) * (1 + .05 * sin(a * 3 + t * 4)); out.set(cos(a) * r, .22 * t + .035 * cos(a) * t ** 3, sin(a) * r); }, (_, __, p) => { const a = Math.atan2(p.z, p.x), line = smoothstep(sin(p.y * 260), .1, .5) * (abs(sin(a * 4)) > .16 ? 1 : 0) * smoothstep(noise(a * 9, p.y * 60, 1), .35, .5); return mix(mix(news, print, .5 * line), grease, .6 * smoothstep(noise(p.x * 14, p.y * 14, p.z * 14), .52, .68)); }, 'canvas');
};
/** A chip thief. It holds its ground until somebody bleats, then it is somebody else's problem. */
export function gull(kit: Kit, id: number, role: 'thief' | 'rival' | 'guest' = 'thief'): ThingView {
  const thief = role === 'thief', paired = role === 'rival' || (thief && (id % 5 === 0 || id % 5 === 3));
  const root = new T.Group(), body = new T.Group(), neck = new T.Group(), head = new T.Group(), jaw = new T.Group(), snow = ink(0xfdfdfb), grey = ink(0x9aa8b6), black = ink(0x23262c), yolk = ink(0xf3b72b); root.add(body); body.add(neck); neck.position.set(0, .5, -.2); neck.add(head); head.position.set(0, .2, -.06); head.add(jaw); jaw.position.set(0, -.012, -.07);
  const feathers: Tone = p => mix(snow, ink(0xc3ccd6), .55 * smoothstep(.42 - p.y, 0, .14));
  kit.mesh('gull body', c => {
    c.loft([[0, .49, .4], [0, .46, .2], [0, .42, 0], [0, .44, -.17], [0, .52, -.25]], [.035, .12, .172, .155, .08], [.03, .11, .165, .16, .085], (_, __, p) => p.y > .47 && p.z > -.12 ? mix(feathers(p), grey, smoothstep(p.y, .47, .52)) : feathers(p), 'feather', { rings: 40, sides: 34, caps: [.04, .06] });
    for (let i = 0; i < 7; i++) { const s = (i - 3) / 3; c.place([s * .03, .5 - .008 * abs(s), .33], [-.08, s * .3, 0]); quill(c, .22, .032, snow, snow, .02); } c.place();
    for (let i = 0; i < 24; i++) { const a = (roll(i) - .5) * 2.4, v = roll(i + 40); c.place([sin(a) * .145, .49 - .14 * v, -.12 - .09 * cos(a)], [1.75, -a, 0]); quill(c, .09, .028, snow, undefined, .1); } c.place();
  }, body);
  const wings = [-1, 1].map(s => { const g = new T.Group(); g.position.set(s * .145, .51, -.1); g.scale.x = s; body.add(g); kit.mesh('gull wing', c => { wingArt(c, .5, grey, mix(grey, snow, .25), black); for (let i = 0; i < 3; i++) { c.place([.012, .01 - i * .03, .43 - i * .06], [0, 0, 0]).ball([0, 0, 0], [.004, .008, .012], snow, 'matte', 8); } c.place(); }, g); return g; });
  kit.mesh('gull neck', c => c.loft([[0, -.05, .03], [0, .07, -.03], [0, .17, -.05], [0, .2, -.055]], [.1, .082, .068, .06], [.11, .084, .07, .06], snow, 'feather', { rings: 24, sides: 26 }), neck);
  kit.mesh('gull head', c => {
    c.ball([0, .02, -.005], [.07, .068, .088], snow, 'feather', 28);
    c.loft([[0, .012, -.07], [0, .018, -.14], [0, .008, -.19], [0, -.026, -.212]], [.025, .021, .016, .003], [.021, .019, .018, .003], (_, __, p) => mix(yolk, ink(0xc9811c), smoothstep(-p.z, .17, .21)), 'gloss', { rings: 20, sides: 16 });
  }, head);
  kit.mesh('gull jaw', c => c.loft([[0, 0, 0], [0, -.008, -.06], [0, -.006, -.115]], [.021, .017, .004], [.01, .013, .003], (_, __, p) => mix(yolk, comb, 1 - smoothstep(p.distanceTo(new T.Vector3(0, -.016, -.082)), .018, .026)), 'gloss', { rings: 22, sides: 18 }), jaw);
  const eyes = new Eyes(kit, head, { r: .03, iris: 0xf2d23a, lid: 0xf08a4a, x: .05, y: .036, z: -.045, splay: .8, pupil: .3 }), walk = legs(kit, body, 'gull leg', c => shank(c, .3, ink(0xf0a08a), snow, true), .075, .3, .02);
  const meal = new T.Group(), cone = new T.Group(); root.add(meal); meal.add(cone); cone.position.set(.2, .06, -.5); cone.rotation.set(PI / 2 - .12, 0, .5); kit.mesh('chip cone', paperCone, cone);
  for (let i = 0; i < 9; i++) { const m = kit.mesh('chip ' + i % 4, c => chip(c, i % 4 * 5), i < 6 ? cone : meal); if (i < 6) { m.position.set(cos(i * 1.1) * .045, .23, sin(i * 1.1) * .045); m.rotation.set(sin(i * 1.1) * .3, 0, -cos(i * 1.1) * .3); } else { m.position.set(-.1 + .15 * (i - 6), .014, -.62 - .08 * (i % 2)); m.rotation.set(PI / 2, 0, i * 1.3); } }
  const bite = kit.mesh('chip 1', c => chip(c, 5), jaw); bite.position.set(0, .006, -.095); bite.rotation.z = PI / 2 - .2; const dir = new T.Vector3(0, 0, 1); let phase = 0, flap = 0, seen = 0, coins = false, shed = 0; meal.visible = bite.visible = thief;
  // Two of the cones have a second gull with a claim on them.
  const rival = thief && paired ? gull(kit, id, 'rival') : undefined, there = new T.Vector3(), sky = new T.Vector3(0, 1, 0); if (rival) { rival.root.position.set(.42, 0, -1.08); rival.root.rotation.y = PI - .3; root.add(rival.root); }
  return { root, update(f: ThingFrame): boolean {
    if (rival) { rival.root.visible = f.state !== 'held'; if (rival.root.visible) rival.root.visible = rival.update({ ...f, player: there.copy(f.player).sub(rival.root.position).applyAxisAngle(sky, -rival.root.rotation.y) }); }
    // Carried off by a set: flying while it moves, sulking on its post when it stops.
    if (f.state === 'held') {
      meal.visible = bite.visible = false; const fly = smoothstep(f.speed, .3, 1.2), look = smoothstep(sin(f.time * .6 + id * 1.3), .55, .8), huff = max(0, sin(f.time * 1.1 + id)) ** 6; flap = damp(flap, fly, 8, f.dt); body.position.set(0, .02 * huff, 0); body.rotation.set(-.22 * fly, 0, .16 * fly * sin(f.time * 4)); walk.stride(0, 0); walk.hips.forEach(h => { h.rotation.x = 1.2 * fly; });
      wings.forEach((w, i) => { w.rotation.set(.1 * flap, 0, (i ? 1 : -1) * (flap * (1.3 + .8 * sin(f.time * 17)) + .06 * huff)); }); body.scale.setScalar(1 + .035 * huff); neck.rotation.x = lerp(-.34, -.7, fly); head.rotation.set(lerp(-.3, .5, fly), 1.9 * look * (1 - fly), 0); jaw.rotation.x = .05 + .12 * huff; eyes.set({ x: 0, y: -.2, shut: fly > .5 ? 0 : max(.42, blink(f.time, id)), mood: 1 }); return true;
    }
    if (thief && f.state === 'done' && f.age > 1.3 && tended(kit, 'gull')) body.visible = false;
    const gone = f.state === 'done', t = f.age, see = facing(f.player), near = 1 - smoothstep(f.player.length(), 2.6, 6);
    if (!gone) {
      seen = damp(seen, near, 5, f.dt); // Round and round: strut about, pull a chip out and gulp it, then fall out over who found it first.
      const beat = (f.time * .13 + id * .37) % 1, calm = 1 - seen, strut = calm * smoothstep(beat, 0, .05) * (1 - smoothstep(beat, .33, .38)), dip = calm * smoothstep(beat, .4, .46) * (1 - smoothstep(beat, .55, .58)), gulp = calm * smoothstep(beat, .58, .61) * (1 - smoothstep(beat, .68, .72)), row = paired ? calm * smoothstep(beat, .74, .78) * (1 - smoothstep(beat, .95, 1)) : 0, lunge = row * max(0, sin(f.time * 7 + (thief ? 0 : PI)));
      phase += strut * f.dt * 8; walk.stride(phase + lunge, .45 * strut + .15 * row); body.rotation.set(-.42 * dip - .16 * lunge, seen * clamp(see.x, -1, 1) * .5 + calm * (1 - dip) * (1 - row) * .5 * sin(f.time * .5 + id) - .25 * dip, .05 * strut * sin(phase)); body.position.set(0, .012 * strut * abs(sin(phase)) + .05 * lunge, .06 - .09 * lunge);
      neck.rotation.x = -.2 * seen - 1.5 * dip - .1 * dip * sin(f.time * 21) + .42 * gulp - .5 * lunge + .12 * strut * sin(phase * 2); head.rotation.set(-.1 * seen - .35 * dip + .7 * gulp + .25 * lunge, .25 * sin(f.time * 1.3 + id) * calm * (1 - dip) * (1 - row), seen * .3 * sin(f.time * .9)); jaw.rotation.x = .1 + .2 * gulp * abs(sin(f.time * 15)) + .45 * lunge; bite.visible = thief && (seen > .4 || (beat > .5 && beat < .66));
      flap = damp(flap, .12 * seen + row * (.5 + .4 * lunge), 7, f.dt); wings.forEach((w, i) => { w.rotation.set(0, 0, (i ? 1 : -1) * flap); }); if (row > .5 && !f.calm && (shed -= f.dt) < 0) { shed = .45; kit.loose('flake', body, 0, .45, -.2, Math.random() - .5, .9, Math.random() - .5, { size: .07, colour: 0xffffff, life: 1.4, gravity: 1, drag: 2, spin: 3 }); }
      eyes.set({ x: see.x * .5, y: see.y, shut: max(.22 * seen, blink(f.time, id)), mood: max(.8 * seen, row) }); return true;
    }
    if (!coins) { coins = true; const l = Math.hypot(f.player.x, f.player.z) || 1; dir.set(-f.player.x / l, 0, -f.player.z / l); bite.visible = false; for (let i = 0; i < 10; i++) kit.loose('glint', root, .1, .25, -.4, (Math.random() - .5) * 2.4, 1.6 + 1.6 * Math.random(), (Math.random() - .5) * 2.4, { size: .1, colour: 0xffc93a, life: 1, gravity: 6, twinkle: 9 }); for (let i = 0; i < 14; i++) kit.loose('flake', root, 0, .5, 0, (Math.random() - .5) * 2.4 + dir.x, 1.5 * Math.random(), (Math.random() - .5) * 2.4 + dir.z, { size: .12, colour: i % 3 ? 0xffffff : 0x9aa8b6, life: 2.4, gravity: 1, drag: 2, spin: 3 }); }
    // Tumbled over backwards by the noise, then up, round and off in a sulk.
    const tumble = smoothstep(t, 0, .5), up = max(0, t - .45), far = 1.7 * tumble + up * up * 2.6 + up * 1.4; body.position.set(dir.x * far, .35 * sin(min(1, t / .5) * PI) + up * 1.6 + up * up * .6, dir.z * far); const turn = Math.atan2(-dir.x, -dir.z); body.rotation.set(t < .5 ? -t / .5 * TAU : -.25, lerp(0, turn, smoothstep(t, .3, .7)), .2 * sin(t * 5)); wings.forEach((w, i) => { w.rotation.set(.1, 0, (i ? 1 : -1) * (1.35 + .85 * sin(t * 19))); }); walk.stride(t * 14, t < .8 ? 1 : 0); neck.rotation.x = -.7; jaw.rotation.x = .5 + .2 * sin(t * 30); eyes.set({ x: 0, y: .2, shut: 0, mood: -1 });
    if (t < 1.4 && (shed -= f.dt) < 0) { shed = .12; kit.loose('flake', body, 0, .5, .1, (Math.random() - .5), .4, (Math.random() - .5), { size: .11, colour: 0xffffff, life: 1.8, gravity: 1, drag: 2, spin: 3 }); }
    body.scale.setScalar(max(.01, 1 - smoothstep(t, 2.1, 2.8))); cone.rotation.z = .5 + 1.4 * smoothstep(t, 0, .35); cone.position.y = .06 + .25 * sin(min(1, t / .35) * PI); meal.scale.setScalar(max(.01, 1 - smoothstep(t, 3.4, 4))); return t < 4;
  } };
}
