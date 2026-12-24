import * as T from 'three';
import { bell, noise, type Clay } from '../Clay';
import { Eyes, blink, facing, gape, mouth } from './face';
import { PI, TAU, abs, cos, hypot, ink, lerp, max, min, mix, roll, rough, sin, smoothstep, type Kit, type ThingFrame, type ThingView } from './kit';

const pine = ink(0xc79a63), pineDark = ink(0x8a5f34), rope = ink(0xc9ac78), iceA = ink(0xf4fbff), iceB = ink(0xb9dff0), silver = ink(0xe8f0f2), black = ink(0x16202a);
/** A slatted fish crate with rope handles, heaped with crushed ice. */
function crate(c: Clay): void {
  const wood = (seed: number) => (p: T.Vector3): T.Color => mix(pine, pineDark, .25 * roll(seed) + .5 * rough(p, 7, seed));
  for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) { c.block([0, .07 + i * .135, s * .36], [1.24, .115, .026], .008, wood(i + s), 'wood', { steps: 2, fill: 3 }); c.block([s * .61, .07 + i * .135, 0], [.026, .115, .72], .008, wood(i + s * 3), 'wood', { steps: 2, fill: 3 }); } for (const t of [-1, 1]) c.block([s * .585, .14, t * .335], [.04, .28, .04], .008, wood(s * t + 7), 'wood', { steps: 2 }); }
  for (let i = 0; i < 4; i++) c.block([0, .018, -.27 + i * .18], [1.2, .022, .15], .006, wood(i + 11), 'wood', { steps: 1 });
  for (const s of [-1, 1]) { c.cord([[s * .63, .2, -.14], [s * .7, .13, -.09], [s * .72, .1, 0], [s * .7, .13, .09], [s * .63, .2, .14]], .017, (_, a, p) => mix(rope, pineDark, .5 + .5 * sin(a * 3 + p.z * 160)), 'canvas', { rings: 36, sides: 12 }); for (const t of [-1, 1]) c.ball([s * .635, .2, t * .14], [.026, .026, .026], rope, 'canvas', 12); for (const t of [-1, 1]) for (const y of [.07, .205]) c.ball([s * .55, y, t * .376], [.011, .011, .005], ink(0x6b7078), 'steel', 8); }
  for (let i = 0; i < 54; i++) { const x = (roll(i) - .5) * 1.12, z = (roll(i + 200) - .5) * .64; c.place([x, .19 + .06 * (1 - (x / .6) ** 2) * roll(i + 5) + .03 * roll(i + 9), z], [roll(i + 1) * 6, roll(i + 2) * 6, roll(i + 3) * 6]).block([0, 0, 0], [.08 + .07 * roll(i + 4), .07, .07 + .05 * roll(i + 6)], .014, mix(iceA, iceB, roll(i + 7)), 'icing', { steps: 1 }); } c.place();
  c.block([0, .15, 0], [1.16, .1, .66], .03, iceB, 'icing');
}
interface Kind { long: number; tall: number; wide: number; back: T.Color; side: T.Color; belly: T.Color; iris: number; paint?: (x: number, y: number, p: T.Vector3) => [T.Color, number] }
const KINDS: Record<string, Kind> = {
  mackerel: { long: 1, tall: .15, wide: .13, back: ink(0x1f7a80), side: ink(0x5fc0c8), belly: silver, iris: 0xd8b040, paint: (x, y) => [ink(0x0e2f3c), smoothstep(y, .1, .4) * smoothstep(sin(x * 46 + 2.4 * sin(y * 7)), .1, .5)] },
  bream: { long: .86, tall: .27, wide: .13, back: ink(0xc95a5a), side: ink(0xf08078), belly: ink(0xffe6dc), iris: 0xe04a2a, paint: (x, y) => [ink(0xffd86a), .5 * bell(y - .15, .16) + .5 * bell(x + .3, .05)] },
  flounder: { long: .9, tall: .11, wide: .3, back: ink(0x7a5a30), side: ink(0xa07a40), belly: ink(0xe8dcc2), iris: 0xe0b060, paint: (_x, _y, p) => [ink(0xe2783a), smoothstep(noise(p.x * 13, 3, p.z * 13), .66, .72)] },
  puffer: { long: .66, tall: .27, wide: .27, back: ink(0xd0a03a), side: ink(0xf0d06a), belly: ink(0xfffbea), iris: 0x3fb0a0, paint: (_x, y, p) => [ink(0x5a3a1a), smoothstep(y, -.1, .3) * smoothstep(noise(p.x * 12, p.y * 12, p.z * 12), .62, .68)] },
};
const profile = (name: string, t: number): number => name === 'puffer' ? sin(min(1, t * 1.16) * PI) ** .55 * (1 - smoothstep(t, .74, .92) * .72) + .12 * smoothstep(t, .8, 1) : lerp(sin(t ** .72 * PI) ** .62, .19, smoothstep(t, .72, .95));
const rainbow = new T.Color(), AROUND = 24, ALONG = 24;
/** Overlapping scales, each one lying over the next towards the tail, from behind the gills to the root of the tail. `lift` is highest at a scale's free edge. */
function scale(u: number, v: number): { lift: number; rim: number; tint: number } {
  const on = smoothstep(v, .26, .31) * (1 - smoothstep(v, .9, .96)); if (on === 0) return { lift: 0, rim: 0, tint: 0 }; let lift = 0, rim = 0, tint = 0, top = -1;
  // The scale whose middle is nearest the head wins wherever two overlap.
  for (let row = Math.floor(v * ALONG) - 1; row <= Math.floor(v * ALONG) + 1; row++) { const x = u * AROUND + (row % 2 ? .5 : 0), col = Math.round(x), dx = (x - col) * 1.75, dy = v * ALONG - row - .1, d = hypot(dx, dy * .82); if (dy < -.1 || d > 1 || -row <= top && top !== -1) continue; if (top === -1 || -row > top) { top = -row; lift = .35 + .65 * d * d; rim = smoothstep(d, .8, .97); tint = roll((col % AROUND) * 7 + row * 31); } }
  return { lift: lift * on, rim: rim * on, tint: tint * on };
}
/** Lies along x, nose at −x. `name` says which fish. */
const fishBody = (name: string) => (c: Clay): void => {
  const k = KINDS[name]!, half = k.long / 2;
  c.surface(110, 116, (u, v, out) => { const a = u * TAU, r = max(.0, v === 0 || v === 1 ? 0 : profile(name, v)) * (1 + (name === 'puffer' ? .012 : .022) * scale(u, v).lift); out.set(-half + v * k.long * .86, sin(a) * k.tall * r, cos(a) * k.wide * r); }, (u, v, p) => {
    const y = p.y / k.tall, base = mix(mix(k.side, k.back, smoothstep(y, .15, .75)), k.belly, smoothstep(-y, .05, .6)), [paint, amount] = k.paint!(p.x, y, p), gill = bell(v - .24 - .02 * cos(y * 2.4), .007) * (1 - smoothstep(abs(y), .55, .75)); const s = scale(u, v); return mix(mix(mix(mix(mix(base, paint, amount), rainbow.setHSL((.5 + .38 * sin(u * 9 + v * 13)) % 1, .75, .62), .24 * s.lift), k.belly, .1 * s.tint), black, .5 * s.rim), black, .75 * gill);
  }, 'gloss');
  if (name === 'puffer') for (let i = 0; i < 64; i++) { const v = .16 + .56 * roll(i), a = roll(i + 100) * TAU, r = profile(name, v), up = new T.Vector3(0, sin(a), cos(a)).normalize(); c.placeOn(new T.Vector3(-half + v * k.long * .86, sin(a) * k.tall * r, cos(a) * k.wide * r), up).loft([[0, -.01, 0], [0, .03, 0], [0, .065, 0]], [.012, .007, .001], [.012, .007, .001], k.belly, 'plastic', { rings: 5, sides: 7 }); } c.place();
};
/** A clear fin held open by its rays. */
const fin = (long: number, high: number, sweep: number, hue: T.Color, rays = 9) => (c: Clay): void => {
  c.surface(rays * 4, 14, (u, v, out) => { const ray = cos(u * rays * TAU), h = high * sin(min(1, u * .8 + .2) * PI) ** .7; out.set((u - .5) * long + v * sweep, v * h * (1 - .06 * (1 - ray)), .003 * ray + .012 * v * sin(u * 9)); }, (u, v) => mix(hue, black, .45 * smoothstep(cos(u * rays * TAU), .5, .95) * (1 - .4 * v)), 'petal', true);
};
/** A forked tail: narrow at the root, spreading along −x. */
const fork = (hue: T.Color, deep: number) => (c: Clay): void => {
  c.surface(44, 16, (u, v, out) => { const s = u * 2 - 1, long = .25 * (1 - deep * (1 - abs(s)) ** 1.3), ray = cos(u * 12 * TAU); out.set(v * long - .02, s * lerp(.035, .17, v ** .9), .003 * ray + .012 * v * sin(s * 5)); }, (u, v) => mix(hue, black, .45 * smoothstep(cos(u * 12 * TAU), .5, .95) * (1 - .4 * v)), 'petal', true);
};
function boot(c: Clay): void {
  const hide = ink(0x7a4a2c), worn = ink(0xb0875c), sole = ink(0x2c2420), lace = ink(0xe8d8b0), leather = (p: T.Vector3): T.Color => mix(hide, worn, .75 * smoothstep(rough(p, 8), .52, .8) + .5 * smoothstep(-p.x, .26, .36));
  c.surface(56, 30, (u, v, out) => { const a = u * TAU, inn = v > .8, t = inn ? 1 - (v - .8) / .2 * .5 : v / .8, r = (inn ? .108 : .125) * (1 + .1 * smoothstep(t, .8, 1) + .05 * noise(t * 7, cos(a) * 2, sin(a) * 2)); out.set(.16 + cos(a) * r * 1.12 + .03 * sin(t * 9) * .4, .08 + t * .38, sin(a) * r * .9); }, (_, __, p) => leather(p), 'plastic');
  c.surface(48, 36, (u, v, out) => { const a = u * TAU, t = v, r = v === 0 ? 0 : sin(min(1, t * .9 + .1) * PI * .56) ** .6; out.set(-.36 + t * .5, .02 + max(0, sin(a)) * (.13 + .1 * smoothstep(t, .35, 1)) * r + .04, cos(a) * (.135 - .04 * smoothstep(t, .5, 1)) * r); }, (_, __, p) => leather(p), 'plastic');
  c.surface(64, 10, (u, v, out) => { const a = u * TAU, x = cos(a), z = sin(a), r = v < .5 ? 1 : 1 - (v - .5) * 2, pinch = 1 - .2 * bell(x - .15, .3); out.set((x * .345 - .04) * (v < .5 ? 1 : r), .064 - (v < .5 ? v * .128 : .064) - (x > .35 && v >= .5 ? .02 : 0), z * .15 * pinch * r); }, () => sole, 'rubber');
  for (let i = 0; i < 4; i++) { const x = i ? .062 : .0, y = .225 + i * .055, m = i ? .012 : -.05; c.cord([[x, y, -.082], [m, y + .02, 0], [x, y + .012, .082]], .009, lace, 'canvas', { rings: 14, sides: 8 }); for (const s of [-1, 1]) c.ball([x, y, s * .086], [.013, .013, .009], ink(0xd0a040), 'brass', 10); }
  c.cord([[.01, .42, .02], [-.05, .43, .08], [-.04, .3, .13], [-.07, .15, .15]], .008, lace, 'canvas'); 
}
const ORDER = ['mackerel', 'bream', 'flounder', 'puffer', 'boot'] as const;
/** One lot from Sir Flaps's stall. It will not enjoy being tasted, and it will not forget it. */
export function fish(kit: Kit, id: number, index = id): ThingView {
  const root = new T.Group(), body = new T.Group(), name = ORDER[index % 5]!, k = KINDS[name]; kit.mesh('fish crate', crate, root); root.add(body); const rest = name === 'flounder' ? .33 : name === 'puffer' ? .43 : .4, tail = new T.Group(); let eyes: Eyes | undefined, jaw: T.Group | undefined, spark = 0;
  if (k) {
    kit.mesh('fish ' + name, fishBody(name), body); const half = k.long / 2; body.add(tail); tail.position.x = -half + k.long * .845;
    const t = kit.mesh('tail ' + name, fork(mix(k.back, k.side, .5), name === 'mackerel' ? .62 : name === 'bream' ? .45 : .15), tail); t.scale.setScalar(name === 'puffer' ? .8 : 1);
    const flat = name === 'flounder', top = kit.mesh('back fin ' + name, fin(flat ? k.long * .7 : .34, flat ? .1 : .13, .06, mix(k.back, k.side, .3), 13), body); if (flat) { top.position.set(.02, 0, -k.wide * .86); top.rotation.x = -PI / 2; const low = kit.mesh('back fin ' + name, fin(.6, .1, .06, k.back, 13), body); low.position.set(.02, 0, k.wide * .86); low.rotation.x = PI / 2; } else { const v = .42; top.position.set(-half + v * k.long * .86 - .03, k.tall * profile(name, v) - .035, 0); top.rotation.z = -.16; }
    if (!flat) for (const s of [-1, 1]) { const f = kit.mesh('side fin ' + name, fin(.12, .16, .07, mix(k.side, k.belly, .4), 7), body); f.position.set(-half * .36, -.01, s * k.wide * .88); f.rotation.set(s * 1.1, 0, -.9); }
    // It lies on its side, so both eyes end up looking at you like a disappointed uncle.
    const face = new T.Group(); body.add(face); const d = profile(name, .13); eyes = new Eyes(kit, face, { r: name === 'puffer' ? .072 : .052, iris: k.iris, lid: k.back.getHex(), x: flat ? .075 : k.wide * d * .92, y: flat ? .1 : .05, z: 0, splay: 0, pupil: .42 }); face.position.set(-half + k.long * .12, 0, 0); face.rotation.y = PI / 2; if (!flat) { face.children[0]!.rotation.y = 1.15; face.children[1]!.rotation.y = -1.15; } else { face.children.forEach(e => { e.rotation.x = .9; }); }
    jaw = mouth(kit, body, false); jaw.position.set(-half + .012, name === 'puffer' ? -.03 : -.01, 0); jaw.rotation.y = PI / 2;
  } else kit.mesh('old boot', boot, body);
  return { root, update(f: ThingFrame): boolean {
    const licked = f.state === 'done', t = f.age, shiver = licked ? Math.exp(-t * 2.4) * smoothstep(t, .05, .2) : 0, breath = .5 + .5 * sin(f.time * 1.7 + id), flop = !licked && k ? max(0, sin(f.time * .9 + id * 2)) ** 14 : 0;
    body.position.set(.03 * shiver * sin(t * 60), rest + flop * .08 - (name === 'boot' ? .09 : 0), 0); body.rotation.set(name === 'boot' ? .1 : name === 'flounder' ? .06 : .34 + flop * .3, .18, (name === 'boot' ? .12 : .05) + shiver * .16 * sin(t * 52)); tail.rotation.y = .2 * sin(f.time * 2 + id) + .8 * shiver * sin(t * 38) + flop * sin(f.time * 30) * .6; if (name === 'puffer') { const s = 1 + (licked ? .24 * smoothstep(t, .1, .35) : .03 * breath); body.scale.setScalar(s); }
    const see = facing(f.player); eyes?.set(licked ? { x: 0, y: .1, shut: t < .7 ? .85 : .5, mood: 1 } : { x: see.x * .5, y: see.y, shut: blink(f.time, id), mood: -.1 }); if (jaw) gape(jaw, .05, licked ? (t < .7 ? .055 : .008) : .012 + .012 * breath);
    if (licked && t < .5 && (spark -= f.dt) < 0) { spark = .05; kit.loose('crumb', root, (Math.random() - .5) * .7, rest + .1, 0, (Math.random() - .5) * 2, 1.6, (Math.random() - .5) * 2, { size: .03, colour: 0xd8f4ff, life: .5, gravity: 8 }); }
    if (((licked && t < 1.6) || index % 5 === 2) && !f.calm && (spark -= f.dt) < 0) { spark = licked ? .12 : .7; kit.loose('glint', root, (Math.random() - .5) * .7, rest + .12, (Math.random() - .5) * .25, 0, .25, 0, { size: .06, colour: licked ? 0xffffff : 0xffd34d, life: .7, twinkle: 9 }); }
    return !f.over;
  } };
}

// The pier ------------------------------------------------------------------
const chalk = ink(0xf7f6ee), olive = ink(0x8f9470), grey = ink(0x5b6058);
type Place = 'deck' | 'rail' | 'bollard';
const placeOf = (id: number): Place => id % 6 === 4 ? 'bollard' : id % 6 === 5 ? 'rail' : 'deck';
const CAP = .27, CAP_Y = .62, BEAM = .1, BEAM_Y = .86;
/** Lays a flat shape over whatever it landed on: down over the edge of a rail, or round the cap of a bollard. `up` is how thick it is there. */
function drape(place: Place, x: number, up: number, z: number, out: T.Vector3): T.Vector3 {
  if (place === 'rail') { const over = max(0, abs(z) - BEAM), bend = smoothstep(over, 0, .05); return out.set(x, BEAM_Y - over + up * (1 - bend), Math.sign(z) * (min(abs(z), BEAM) + up * bend)); }
  if (place === 'bollard') { const r = hypot(x, z) || 1e-6, over = max(0, r - CAP), bend = smoothstep(over, 0, .05), q = min(r, CAP) + up * bend; return out.set(x / r * q, CAP_Y - .055 * (min(r, CAP) / CAP) ** 2 - over + up * (1 - bend), z / r * q); }
  return out.set(x, up, z);
}
/** A length of the pier's own handrail, or a cast-iron mooring bollard, for the two gulls with better aim. */
function perch(place: Place): (c: Clay) => void {
  const oak = ink(0x94764e), deep = ink(0x54402a), iron = ink(0x3d434d), rust = ink(0x8a4a26);
  return c => {
    if (place === 'rail') {
      const grain = (p: T.Vector3): T.Color => mix(mix(oak, deep, .5 * smoothstep(sin(p.z * 120 + 6 * noise(p.x * 2, p.y * 9, p.z * 9)), .1, .9) + .3 * rough(p, 9)), ink(0xc7b390), .35 * smoothstep(rough(p, 5, 2), .55, .75)); c.block([0, BEAM_Y - .055, 0], [1.7, .11, BEAM * 2], .018, grain, 'wood', { steps: 3, fill: [16, 3, 4] });
      for (const s of [-1, 1]) { c.block([s * .66, .4, 0], [.13, .82, .13], .016, p => mix(oak, deep, .5 * smoothstep(sin(p.x * 130 + p.y * 3), .1, .9) + .3 * rough(p, 8)), 'wood', { steps: 3, fill: [3, 12, 3] }); for (const z of [-1, 1]) c.ball([s * .66, BEAM_Y - .055, z * (BEAM + .001)], [.016, .016, .007], iron, 'iron', 14); }
      c.cord(Array.from({ length: 30 }, (_, i) => { const t = i / 29; return [(t - .5) * 1.32, .5 - .1 * 4 * t * (1 - t), 0] as const; }), .02, (_, a, p) => mix(ink(0xb79a6a), ink(0x7a6238), .55 * smoothstep(sin(a * 3 + p.x * 90), 0, .8)), 'canvas', { rings: 60, sides: 12 });
    } else c.turned([[0, 0], [.33, 0], [.33, 0], [.34, .02], [.33, .05], [.33, .05], [.2, .08], [.17, .16], [.165, .4], [.18, .5], [.255, .525], [CAP + .004, .55], [CAP, .572], [CAP - .02, .588], [.14, CAP_Y - .018], [0, CAP_Y - .004]], (_, a, p) => mix(mix(iron, rust, .8 * smoothstep(rough(p, 7), .52, .72)), ink(0xc7ccd4), .3 * bell(p.y - .16, .03) * (sin(a * 3) > .2 ? 1 : 0)), 'iron', 72, 4);
  };
}
/** One of six splats: thick and wet in the middle, thin and dried to chalk at the edge where the grain of the wood shows through, with runs and flecks. */
const splatShape = (n: number) => (c: Clay): void => {
  const place = placeOf(n), brown = ink(0x55422c), wood = ink(0x9a7a52), arms = 9 + n % 4, lobes = Array.from({ length: arms }, (_, i) => ({ a: (i + .7 * roll(i + n * 13)) / arms * TAU, long: roll(i + n * 17) ** 2.2, wide: .13 + .1 * roll(i + 3 + n) })), body = .27 + .035 * roll(n);
  const edge = (a: number): number => { let r = body + .045 * noise(cos(a) * 2.2 + n, sin(a) * 2.2, 1) + .018 * noise(cos(a) * 9, sin(a) * 9, n); for (const l of lobes) { const d = Math.atan2(sin(a - l.a), cos(a - l.a)); r += l.long * .3 * bell(d, l.wide * (1 - .45 * l.long)) + .035 * bell(d, l.wide); } return r; }, p2 = new T.Vector3();
  c.surface(150, 34, (u, v, out) => {
    const a = u * TAU, e = edge(a), r = e * v, x = cos(a) * r, z = sin(a) * r, pool = smoothstep(.24 - r + .05 * noise(x * 7, z * 7, n), 0, .13), bead = bell(v - .93, .045) * smoothstep(e, body + .08, body + .2), grain = .0009 * sin(z * 95 + 3 * noise(x * 3, z * 12, 1)) * (1 - pool);
    drape(place, x, (.007 + .021 * pool + .01 * pool * noise(x * 13, z * 13, n + 2) + .02 * bead + grain) * (1 - v ** 14) + .0015, z, out);
  }, (u, v) => {
    const a = u * TAU, r = edge(a) * v; p2.set(cos(a) * r, 0, sin(a) * r); const swirl = noise(p2.x * 9 + 2.4 * noise(p2.x * 5, p2.z * 5, n), p2.z * 9 + 2.4 * noise(p2.z * 5, p2.x * 5, n + 3), n), wet = 1 - smoothstep(r, .06, .2 + .05 * swirl), dry = smoothstep(v, .72, 1) * (1 - smoothstep(edge(a), body + .1, body + .24)); let t = mix(chalk, ink(0xdfe0d2), .5 * rough(p2, 12));
    t = mix(t, olive, .8 * wet * smoothstep(swirl, .4, .56)); t = mix(t, grey, .75 * wet * smoothstep(swirl, .54, .64)); t = mix(t, brown, .8 * wet * smoothstep(rough(p2, 22, n), .66, .76)); return mix(t, wood, .7 * dry * smoothstep(sin(p2.z * 95 + 3 * noise(p2.x * 3, p2.z * 12, 1)), .1, .8));
  }, 'icing');
  for (let i = 0; i < 26; i++) { const l = lobes[i % arms]!, a = l.a + (roll(i + 31) - .5) * .5, d = edge(a) + .03 + .3 * roll(i + 8 + n) ** 1.6, s = .006 + .02 * roll(i + 3 + n) ** 2; drape(place, cos(a) * d, .003, sin(a) * d, p2); c.place([p2.x, p2.y, p2.z], [0, -a, 0]).ball([0, 0, 0], [s * (1 + 1.4 * roll(i + 5)), s * .4, s], mix(chalk, olive, .3 * roll(i)), 'icing', 10); } c.place();
};
/** Freshly licked wood: darker, with a little shine. */
const damp = new T.MeshStandardMaterial({ color: 0x3a2414, transparent: true, opacity: .3, roughness: .35, depthWrite: false, side: T.FrontSide });
/** A gift from the gulls. Licking takes it off in streaks and leaves clean wet wood that dries. */
export function splat(kit: Kit, id: number): ThingView {
  const n = id % 6, place = placeOf(n), root = new T.Group(), mess = new T.Group(), top = place === 'rail' ? BEAM_Y : place === 'bollard' ? CAP_Y : 0; root.add(mess); const skin = kit.mesh('splat ' + n, splatShape(n), mess); skin.castShadow = false;
  const post = place === 'deck' ? undefined : kit.mesh('splat ' + place, perch(place), root); let gone = 0;
  const streaks = [0, 1, 2].map(i => { const m = kit.mesh('wet ' + place + i, c => c.surface(24, 44, (u, v, out) => { const s = u * 2 - 1, along = -sin((v - .5) * PI), wide = Math.sqrt(max(0, 1 - along ** 6)); drape(place, (i - 1) * .24 + s * .122 * wide * (1 + .1 * noise(along * 5, 2, 3 + i)), .0035 + .003 * (1 - s * s) * wide, along * (.46 + .06 * wide * noise(s * 6, 2, 3)), out); }, () => chalk, 'gloss', true), root); m.material = damp; m.castShadow = false; m.visible = false; return m; });
  return { root, update(f: ThingFrame): boolean {
    if (f.state !== 'done') return true; const t = f.age;
    streaks.forEach((m, i) => { const go = smoothstep(t, i * .22, i * .22 + .2) * (1 - smoothstep(t, 3.2 + i * .4, 4.8 + i * .4)); m.visible = go > .01; m.scale.set(1, 1, place === 'deck' ? max(.01, smoothstep(t, i * .22, i * .22 + .2)) : 1); m.position.y = -.012 * (1 - smoothstep(go, 0, .5)); });
    const left = 1 - smoothstep(t, .04, .7); mess.visible = left > .02; mess.scale.set(max(.05, left), place === 'deck' ? max(.05, left) : 1, 1); mess.position.set(.42 * (1 - left), 0, .05 * sin(t * 30) * left);
    if (t < .7 && Math.random() < f.dt * 24) kit.loose('crumb', root, (Math.random() - .5) * .7, top + .05, 0, (Math.random() - .5) * 1.6, 1.4, (Math.random() - .5) * 1.6, { size: .035, colour: 0xf4f4ea, life: .45, gravity: 8 }); if (place === 'deck') return t < 5.7;
    // The rail and the bollard stay for the rest of the job.
    if (!f.over) return true; gone += f.dt; post!.scale.setScalar(max(.01, 1 - gone / .5)); return gone < .5;
  } };
}
