import * as T from 'three';
import { Clay, noise, ramp as smoothstep, type V3 } from '../Clay';
import { CHIMNEY, HOUSE, PORCH, stairs } from './plan';

const { PI, sin, cos, abs, min, max, floor, hypot } = Math, { lerp } = T.MathUtils;
const ink = (hex: number): T.Color => new T.Color(hex);
const { hx: HX, hz: HZ, z: MID, wall: WALL, ridge: RIDGE } = HOUSE, FRONT = MID - HZ, BACK = MID + HZ, PITCH = Math.atan2(RIDGE - WALL, HX + .5);
/** Where the eyes are, and how big. The night lights and curtains use this too. */
export const EYES = { x: 2.05, y: 4.55, r: .92 } as const;
export const hash = (n: number): number => { const s = sin(n * 127.1) * 43758.5453; return s - floor(s); };

/** The middle line of one horn, from the ridge round to its tip. The neon follows it too. */
export function hornPath(x: number): V3[] {
  return [[x * 1.75, 6.5, 4.35], ...Array.from({ length: 13 }, (_, i): V3 => { const t = i / 12, a = -.5 + t * 5.3, r = lerp(1.28, .5, t); return [x * (2.0 + t * 1.15 + .25 * sin(a)), 7.35 + r * sin(a + .35) + .55 * (1 - t), 4.6 - r * cos(a + .35) * .95 + .9 * t]; })];
}
/** Once round a rounded rectangle, by share of its length. */
export function around(u: number, hx: number, hz: number, r: number, out: { x: number; z: number; s: number }): void {
  const a = hx - r, b = hz - r, arc = PI * r / 2, total = 4 * (a + b) + 4 * arc; let s = (u % 1) * total; out.s = s;
  const legs: [number, number, number, number, number][] = [[-a, -hz, 1, 0, 2 * a], [hx, -b, 0, 1, 2 * b], [a, hz, -1, 0, 2 * a], [-hx, b, 0, -1, 2 * b]];
  const turns: [number, number, number][] = [[a, -b, -PI / 2], [a, b, 0], [-a, b, PI / 2], [-a, -b, PI]];
  for (let i = 0; i < 4; i++) {
    const [x, z, dx, dz, long] = legs[i]!; if (s <= long) { out.x = x + dx * s; out.z = z + dz * s; return; } s -= long;
    const [cx, cz, from] = turns[i]!; if (s <= arc) { const t = from + s / r; out.x = cx + cos(t) * r; out.z = cz + sin(t) * r; return; } s -= arc;
  }
  out.x = -a; out.z = -hz;
}
/** Staggered field stones: how far this point stands out, 0 in the mortar, and which stone it is. */
export function masonry(s: number, y: number, tall = .34, wide = .62): { rise: number; id: number } {
  const warp = .05 * noise(s * 3, y * 3, 2), row = floor((y + warp) / tall), t = (y + warp) / tall - row, shift = s / wide + hash(row) * 5, col = floor(shift), joint = .16 * (hash(col * 7 + row) - .5), c = shift - col;
  const left = c - joint, right = 1 + .16 * (hash((col + 1) * 7 + row) - .5) - c, edge = min(min(left, right) * wide, min(t, 1 - t) * tall);
  return { rise: Math.sqrt(smoothstep(edge, .012, .085)), id: col * 13 + row * 57 };
}
const STONES = [0x9c948a, 0x877f78, 0xb0a593, 0x7a7680, 0xa69a88].map(ink), MORTAR = ink(0xc9bda6), MOSS = ink(0x6c7d35), SOOT = ink(0x35302e);
export const stoneTint = (rise: number, id: number, moss = 0): T.Color => MORTAR.clone().multiplyScalar(.72).lerp(STONES[abs(id) % 5]!.clone().multiplyScalar(.82 + .3 * hash(id)), smoothstep(rise, .1, .5)).lerp(MOSS, moss);

const TIMBER = ink(0x5d3b22), WORN = ink(0x8a6038), GRIME = ink(0x7d6b52);
const timber = (seed: number) => (p: T.Vector3): T.Color => TIMBER.clone().lerp(WORN, .75 * noise(p.x * 1.7 + seed, p.y * 1.7, p.z * 1.7));
/** A hewn beam: never quite straight, edges knocked about. */
export function beam(c: Clay, at: V3, size: V3, seed: number, turn: V3 = [0, 0, 0]): void {
  const along = size.indexOf(max(...size)), n = max(3, Math.round(size[along]! / .42)); c.place(at, turn);
  c.block([0, 0, 0], size, .035, timber(seed), along === 0 ? 'beamx' : along === 1 ? 'wood' : 'beamz', { steps: 1, fill: [0, 1, 2].map(i => i === along ? n : 1) as unknown as V3, bend: p => {
    const t = [p.x, p.y, p.z][along]!, w = .022 * (noise(t * 1.4 + seed, 3, 1) - .5) * 2, d = .012 * (noise(p.x * 5 + seed, p.y * 5, p.z * 5) - .5);
    if (along !== 0) p.x += w + d; if (along !== 1) p.y += w + d; if (along !== 2) p.z += w + d;
  } });
  c.place();
}

/** One hand-split slate. The nearer edge is thick, chipped and turned down a touch. */
export function slate(c: Clay, at: T.Vector3, turn: T.Quaternion, wide: number, long: number, tint: T.Color, seed: number): void {
  const p = new T.Vector3(), chip = .03 * hash(seed + 5);
  c.surface(4, 3, (u, v, out) => {
    const x = (u - .5) * wide, lip = v > .8 ? 1 : 0;
    p.set(x, lip ? -.012 : .026 + .008 * sin(u * 5 + seed), (min(v, .67) / .67 - .5) * long + (v > .3 ? chip * sin(u * 9 + seed) : 0)); out.copy(p.applyQuaternion(turn)).add(at);
  }, (_, v) => tint.clone().multiplyScalar(v < .3 ? .62 : v > .8 ? .5 : 1), 'slate', true);
}
/** Both slopes, row on row, each slate lying over the one below. `gold` is for the palace. */
export function roof(gold = false): T.BufferGeometry {
  const c = new Clay(), run = HX + .62, long = hypot(run, RIDGE - WALL) + .1, rows = 17, step = long / rows, deep = HZ + .62, turn = new T.Quaternion(), tilt = new T.Quaternion(), at = new T.Vector3(), out = new T.Vector3();
  const shades = gold ? [0xffc93a, 0xf5b529, 0xffd65c, 0xe9a21e].map(ink) : [0x5b6078, 0x4c5268, 0x6d6f86, 0x64586e, 0x545f6b].map(ink);
  for (const side of [-1, 1]) {
    turn.setFromEuler(new T.Euler(0, side * PI / 2, 0)); const down = new T.Vector3(side * cos(PITCH), -sin(PITCH), 0); out.set(side * sin(PITCH), cos(PITCH), 0);
    const base = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(out, down), out, down));
    // Boards under the slates, so no daylight shows through.
    c.surface(12, 12, (u, v, p) => { p.copy(down).multiplyScalar(v * long).add(at.set(0, RIDGE - .02, MID + (u - .5) * 2 * deep)); }, () => ink(gold ? 0x8a5a14 : 0x2c2a35), 'wood', true);
    for (let r = 0; r < rows; r++) for (let n = 0, z = -deep + (r % 2) * -.2; z < deep - .05; n++) {
      const seed = r * 71 + n * 13 + (side + 1) * 500, wide = .36 + .16 * hash(seed), slip = hash(seed + 2) > .965 ? .16 : .02 * hash(seed + 1); if (z + wide < -deep + .02) { z += wide; continue; }
      const mid = z + wide / 2, sag = .1 * sin((mid + deep) / (2 * deep) * PI) * sin((r + .5) / rows * PI), moss = gold ? 0 : .8 * smoothstep(noise(mid * .9 + side * 4, r * .22, 5), .58, .8) * (r / rows);
      at.copy(down).multiplyScalar((r + .5) * step + slip).addScaledVector(out, .055 - sag * .8).add(new T.Vector3(0, RIDGE, MID + mid));
      tilt.setFromEuler(new T.Euler(.07 + .03 * hash(seed + 3), (hash(seed + 4) - .5) * (slip > .1 ? .25 : .05), 0));
      slate(c, at, base.clone().multiply(tilt), wide - .018, step * 1.42, shades[floor(hash(seed + 6) * shades.length)]!.clone().multiplyScalar(.82 + .36 * hash(seed + 7)).lerp(MOSS, moss), seed); z += wide;
    }
  }
  if (gold) { const g = c.geometry(); (g.getAttribute('finish').array as Float32Array).fill(5); return g; }
  return c.geometry();
}

const HIDE = ink(0xfff2dc), HIDE_DARK = ink(0xe6c79c), HORN = ink(0xc98a3c), HORN_DARK = ink(0x7a4a20);
/** The stone base steps back behind the front door. */
const doorway = (q: { x: number; z: number }): number => q.z < 0 ? .5 * smoothstep(abs(q.x), .98, .84) : 0;
/** The part of the foundation you can walk up to, laid stone by stone. */
function footing(c: Clay, drop: (x: number, z: number) => number): void {
  const q = { x: 0, z: 0, s: 0 }, w = { x: 0, z: 0, s: 0 }, tall = .27, total = 4 * (HX + HZ);
  for (let row = 0; row < 9; row++) for (let u = .02 * hash(row), n = 0; u < 1; n++) {
    const id = row * 97 + n, long = .34 + .42 * hash(id), mid = u + long / 2 / total, y = .3 - row * tall; u += (long + .025) / total;
    around(mid, HX + .1, HZ + .1, .3, q); around(mid + .002, HX + .1, HZ + .1, .3, w); const z = MID + q.z;
    if (y + tall / 2 < drop(q.x, z) - .06 || (q.z < 0 && abs(q.x) < 1.02)) continue;
    const moss = .7 * smoothstep(noise(q.x * .7, y * 2, z * .7), .5, .75), tint = STONES[floor(hash(id + 5) * 5)]!.clone().multiplyScalar(.78 + .34 * hash(id + 2));
    c.place([q.x, y + .015 * (hash(id + 3) - .5), z], [0, -Math.atan2(w.z - q.z, w.x - q.x), .06 * (hash(id + 4) - .5)])
      .block([0, 0, 0], [long, tall - .03 + .02 * hash(id + 6), .16 + .1 * hash(id + 7)], .06, p => tint.clone().multiplyScalar(.8 + .4 * noise(p.x * 6 + id, p.y * 6, p.z * 6)).lerp(MOSS, moss * smoothstep(p.y, -.05, .12)), 'stone', { steps: 2 });
  }
  c.place();
}
/** Everything on the house that never changes: base, walls, timber, horns, ears, porch, chimney, ivy. `drop` is how far the ground falls below the floor. */
export function shell(drop: (x: number, z: number) => number, close = true): T.BufferGeometry {
  const c = new Clay(), q = { x: 0, z: 0, s: 0 };
  // Field-stone base, running down into the slope.
  c.surface(300, 30, (u, v, p) => { around(u, HX + .1, HZ + .1, .3, q); const door = doorway(q); const y = lerp(-2.6, .42, v), m = masonry(q.s, y), e = (m.rise * .075 + .02 * noise(q.x * 5, y * 5, q.z * 5)) * (v > .97 ? 0 : 1), f = 1 + e / hypot(q.x, q.z); p.set(q.x * f, y, MID + q.z * f + door); },
    (u, v) => { around(u, HX, HZ, .3, q); const y = lerp(-2.6, .42, v), m = masonry(q.s, y); return stoneTint(m.rise, m.id, .75 * smoothstep(noise(q.s * .7, y * 2, 9), .5, .75) * (1 - v * .6)).multiplyScalar(.85); }, 'stone');
  c.surface(120, 2, (u, v, p) => { const g = [.1, .02, -.1][Math.round(v * 2)]!; around(u, HX + g, HZ + g, .3, q); p.set(q.x, .42 + [0, .05, .05][Math.round(v * 2)]!, MID + q.z + doorway(q)); }, () => MORTAR, 'stone');
  if (close) footing(c, drop);
  // Lumpy lime plaster, dirty at the foot and shaded under the eaves.
  const lumps = (x: number, y: number, z: number): number => .05 * (noise(x * .8, y * .8, z * .8) - .5) + .018 * (noise(x * 3, y * 3, z * 3) - .5);
  const wash = (x: number, y: number, z: number, eave: number): T.Color => {
    const crack = smoothstep(abs(noise(x * 1.3 + 7, y * 1.1, z * 1.3) - .5), .012, .002) * smoothstep(noise(x * .5, y * .4, z * .5 + 8), .5, .62);
    return HIDE.clone().lerp(HIDE_DARK, .6 * smoothstep(noise(x * .55, y * .7, z * .55 + 3), .42, .8)).lerp(GRIME, .55 * smoothstep(y, 1.15 + .5 * noise(x * 2, 1, z * 2), .4)).multiplyScalar(1 - .38 * smoothstep(eave, .75, .05) - .45 * crack);
  };
  c.surface(220, 40, (u, v, p) => { around(u, HX, HZ, .16, q); const y = lerp(.4, WALL + .02, v), e = lumps(q.x, y, q.z), l = hypot(q.x, q.z); p.set(q.x * (1 + e / l), y, MID + q.z * (1 + e / l)); }, (_, __, p) => wash(p.x, p.y, p.z, abs(p.x) > HX - .3 ? WALL - p.y : 2), 'plaster');
  for (const end of [-1, 1]) c.surface(70, 26, (u, v, p) => { const x = (u - .5) * 2 * (HX - .02) * (1 - v), y = lerp(WALL - .02, RIDGE - .12, v); p.set(x, y, MID + end * (HZ + lumps(x, y, end * HZ))); }, (_, __, p) => wash(p.x, p.y, p.z, (RIDGE - p.y) * cos(PITCH) - abs(p.x) * sin(PITCH)), 'plaster', true);
  // Where the plaster has given up, old brick looks out through a ragged hole.
  const brick = [0xb5603f, 0xa04e36, 0xc4714f, 0x8f4733].map(ink);
  for (const [x, y, z, face, size] of [[-2.6, 1.7, FRONT, 0, .62], [4.1, 3.95, FRONT, 0, .46], [HX, 2.35, 7.45, 1, .5], [-HX, 4.2, 5.1, 3, .66], [-3.9, 4.1, BACK, 2, .6]] as const) {
    const out = face === 0 || face === 3 ? -1 : 1, flat = face === 0 || face === 2, put = (a: number, b: number, d: number): V3 => flat ? [x + a, y + b, z + out * d] : [x + out * d, y + b, z + a];
    const reach = (a: number): number => size * (.78 + .5 * noise(cos(a) * 2.2 + x, sin(a) * 2.2 + y, z));
    c.surface(40, 5, (u, v, p) => { const a = u * PI * 2, r = reach(a) * [1.13, 1.05, .98, .93, .6, 0][Math.round(v * 5)]!; p.set(...put(cos(a) * r, sin(a) * r * .8, [.0, .06, .07, .035, .035, .035][Math.round(v * 5)]!)); }, (_, v) => v < .5 ? HIDE.clone().multiplyScalar(.93) : MORTAR.clone().multiplyScalar(.6), 'plaster');
    for (let row = -7; row <= 7; row++) for (let col = -4; col <= 4; col++) {
      const a = (col + (abs(row) % 2) * .5) * .235, b = row * .1; if (hypot(a, b / .8) > reach(Math.atan2(b / .8, a)) - .1) continue; const i = abs(row * 9 + col);
      c.block(put(a, b, .035), flat ? [.215, .082, .06] : [.06, .082, .215], .014, brick[i % 4]!.clone().multiplyScalar(.8 + .35 * hash(i + x)), 'clay', { steps: 1 });
    }
  }
  // Timber frame.
  for (const x of [-1, 1]) for (const z of [FRONT, BACK]) beam(c, [x * (HX - .05), WALL / 2 + .2, z + (z === FRONT ? .05 : -.05)], [.34, WALL - .35, .34], x * 3 + z);
  for (const [z, s] of [[FRONT, -1], [BACK, 1]] as const) {
    beam(c, [0, WALL + .02, z + s * .05], [HX * 2 + .3, .3, .26], z); if (s > 0) beam(c, [0, .56, z + .05], [HX * 2 + .1, .24, .24], z + 2); else for (const x of [-1, 1]) beam(c, [x * 3.05, .56, z - .05], [HX * 2 - 6.1, .24, .24], z + x);
    for (const x of [-1, 1]) { beam(c, [x * 3.35, 1.9, z + s * .03], [.22, 2.5, .2], x + z); beam(c, [x * 4.2, 1.72, z + s * .02], [.2, 2.55, .16], x + z + 1, [0, 0, x * .62]); }
    beam(c, [0, 3.18, z + s * .04], [HX * 2, .22, .22], z + 6); beam(c, [0, (WALL + RIDGE) / 2 - .1, z + s * .04], [.26, RIDGE - WALL - .3, .2], z + 9);
    for (const x of [-1, 1]) beam(c, [x * 1.35, 6.05, z + s * .03], [.2, 2.05, .16], x * 5 + z, [0, 0, -x * .72]);
  }
  for (const x of [-1, 1]) { beam(c, [x * (HX + .04), WALL - .1, MID], [.24, .3, HZ * 2], x); beam(c, [x * (HX + .03), 3.18, MID], [.2, .22, HZ * 2], x + 4); for (const z of [4.9, 7.7]) beam(c, [x * (HX + .03), 1.9, z], [.18, 2.5, .22], z + x); }
  // Bargeboards along the gables, and a round ridge of tiles.
  for (const z of [FRONT - .58, BACK + .58]) for (const x of [-1, 1]) beam(c, [x * (HX + .6) / 2, (WALL + RIDGE) / 2 - .27, z], [hypot(HX + .6, RIDGE - WALL) + .1, .3, .1], x + z, [0, 0, -x * PITCH]);
  for (let i = 0; i < 17; i++) { const z = MID - HZ - .45 + i * .52; c.loft([[0, RIDGE + .07 + .02 * hash(i), z - .3], [0, RIDGE + .1, z + .28]], [.19, .165], [.13, .11], ink(0x8d4c3a).multiplyScalar(.8 + .4 * hash(i)), 'clay', { rings: 6, sides: 14, caps: [.05, .05] }); }
  // Curled ram's horns, one each side of the ridge.
  for (const x of [-1, 1]) {
    const path = hornPath(x);
    c.loft(path, [.62, .6, .55, .47, .38, .28, .17, .06], [.56, .55, .5, .43, .34, .25, .15, .05], (t, a) => HORN.clone().lerp(HORN_DARK, .75 * smoothstep(sin(t * 118 + sin(a) * .5), .2, .95) + .2 * t), 'husk', { rings: 170, sides: 28, side: [1, 0, 0], caps: [.01, .03], bump: (t, a) => 1 + .055 * abs(sin(t * 59 + sin(a) * .25)) });
    // Big soft ears, carved from board.
    c.surface(44, 30, (u, v, p) => { const a = u * PI * 2, w = .62 * sin(PI * v ** .72) ** .8 + .02, l = v * 2.35, y = sin(a) * w, dish = .14 * (1 - (y / w) ** 2) * w; p.set(x * (HX - .1 + l * .93 + .06 * y), 4.5 - l * .3 - .13 * l * l + y, FRONT + .3 - .22 * v + (cos(a) > 0 ? .1 * w : .1 * w - dish * 2.2 - .05) + .05 * cos(a)); },
      (u, v, p) => { const a = u * PI * 2; return HIDE.clone().lerp(HIDE_DARK, .5 * noise(p.x * 3, p.y * 3, p.z * 3)).lerp(ink(0xe88f8a), cos(a) < 0 ? smoothstep(abs(sin(a)), .86, .6) * smoothstep(v, .06, .2) * smoothstep(v, .96, .85) : 0); }, 'plaster');
  }
  // The snout: two soft cheeks either side of the door and a broad lip over it.
  const fur = (p: T.Vector3): T.Color => HIDE.clone().lerp(HIDE_DARK, .5 * noise(p.x * 1.4, p.y * 1.4, p.z * 1.4)).lerp(GRIME, .5 * smoothstep(p.y, .7, 0));
  const lump = (seed: number) => (p: T.Vector3): void => { const n = .06 * (noise(p.x * 1.6 + seed, p.y * 1.6, p.z * 1.6) - .5); p.x += n; p.z += n; };
  for (const x of [-1, 1]) c.block([x * 1.75, .4, 1.72], [.96, 3.9, 1.8], .3, fur, 'plaster', { steps: 5, fill: [3, 18, 6], bend: lump(x) });
  c.block([0, 2.78, 1.66], [4.5, 1.06, 1.94], .46, p => fur(p).lerp(ink(0xd98d86), .75 * smoothstep(p.y, 2.95, 3.25) * smoothstep(p.z, 1.15, .75) * smoothstep(abs(p.x), 1.3, .8)), 'plaster', { steps: 6, fill: [26, 3, 7], bend: p => { const f = smoothstep(p.z, 1.6, .7); p.y += .1 * cos(p.x * 1.35) * f - .05 * smoothstep(abs(p.x), .35, 0) * f; p.z -= .12 * cos(p.x * .8) * f; } });
  for (const x of [-1, 1]) { c.ball([x * .52, 3.0, .625], [.2, .15, .1], ink(0x5a2f33), 'matte', 26); c.surface(34, 14, (u, v, p) => { const a = u * PI * 2, b = v * PI * 2, r = .235 + .055 * cos(b); p.set(x * .52 + cos(a) * r, 3.0 + sin(a) * r * .78, .62 - sin(b) * .055); }, () => ink(0xd98d86), 'plaster'); }
  c.cord([[-1.25, 2.36, .74], [-.6, 2.3, .6], [0, 2.38, .56], [.6, 2.3, .6], [1.25, 2.36, .74]], .035, ink(0x5a2f33), 'matte', { rings: 30 });
  // Teeth over the doorway: two, very white, slightly gapped.
  for (const x of [-1, 1]) c.block([x * .2, 2.2, .78], [.36, .36, .14], .07, p => ink(0xfff6df).lerp(ink(0xe5cf9f), smoothstep(p.y, 2.2, 2.36)), 'gloss', { steps: 4, fill: 2 });
  chimney(c); ivy(c, drop);
  return c.geometry();
}
function chimney(c: Clay): void {
  const { x, z, top } = CHIMNEY, q = { x: 0, z: 0, s: 0 }, low = RIDGE - x * Math.tan(PITCH) - .5;
  c.surface(70, 34, (u, v, p) => { around(u, .46, .4, .08, q); const y = lerp(low, top, v), m = masonry(q.s, y, .2, .36), f = 1 + (m.rise * .04 + .12 * smoothstep(y, top - .28, top - .2)) / .42; p.set(x + q.x * f, y, z + q.z * f); }, (u, v) => { around(u, .46, .4, .08, q); const y = lerp(low, top, v), m = masonry(q.s, y, .2, .36); return stoneTint(m.rise, m.id).lerp(SOOT, .7 * smoothstep(v, .8, 1)); }, 'stone');
  c.surface(40, 2, (u, v, p) => { around(u, lerp(.56, .1, v), lerp(.5, .1, v), .07, q); p.set(x + q.x, top + .03 * v, z + q.z); }, () => SOOT, 'stone');
  c.place([x, top, z]).turned([[.24, 0], [.2, .1], [.17, .4], [.2, .5], [.24, .52], [.24, .6], [.24, .6], [.17, .6], [.17, .6], [.15, .3]], ink(0xb5603a), 'clay', 28, 4).place();
}
function ivy(c: Clay, drop: (x: number, z: number) => number): void {
  const green = [0x3f7a34, 0x2f6430, 0x5b9440, 0x7ba84a].map(ink), stem = ink(0x5a452c), leaf = (at: V3, turn: V3, size: number, tint: T.Color): void => {
    c.place(at, turn, size).surface(2, 4, (u, v, p) => { const x = (u - .5) * 2, w = (sin(v * PI) ** .8 * .55 + .22 * sin(v * PI * 2.4) ** 2 * (1 - v)) * (1 - .15 * abs(x)); p.set(x * w, v * 1.1 - .1, .16 * (1 - x * x) * sin(v * PI) - .1 * v); }, (u, v) => tint.clone().multiplyScalar(.75 + .4 * (1 - abs(u - .5) * 2) + .15 * v), 'leaf', true).place();
  };
  for (const [side, z0, wide, tall, seed] of [[1, 9.1, 1.5, 4.6, 1], [-1, 3.5, 1.3, 4.1, 2], [1, 3.4, .8, 2.4, 3]] as const) {
    const x = side * (HX + .05), foot = min(0, drop(x, z0));
    for (let i = 0; i < 9; i++) { const lean = (hash(seed * 20 + i) - .5) * wide * 1.6, up = tall * (.4 + .36 * hash(seed * 9 + i)); c.cord([[x, foot - .1, z0 + lean * .2], [x + side * .03, up * .4, z0 + lean * .55 + .12 * sin(i)], [x + side * .02, up, z0 + lean]], .022, stem, 'bark', { sides: 6, rings: 12 }); }
    for (let i = 0; i < 300; i++) {
      const h = seed * 1000 + i, t = hash(h) ** .8, y = foot + .05 + t * (tall - foot), spread = wide * (.35 + .65 * sin(min(1, t * 1.25) * PI) ** .5) * (hash(h + .3) - .5) * 1.5, z = min(BACK - .1, max(FRONT + .1, z0 + spread));
      leaf([x + side * (.06 + .1 * hash(h + .6)), y, z], [(hash(h + .1) - .5) * .7 + .35 * side * 0, side * PI / 2 + (hash(h + .2) - .5) * 1.1, PI + (hash(h + .4) - .5) * 1.5], .13 + .09 * hash(h + .5), green[floor(hash(h + .7) * 4)]!.clone().multiplyScalar(.75 + .4 * hash(h + .8)));
    }
  }
}

/** Frames, shutters, sills and the front door. */
export function joinery(drop: (x: number, z: number) => number): T.BufferGeometry {
  const c = new Clay(), white = (p: T.Vector3): T.Color => ink(0xf3ead6).lerp(ink(0xb89f7c), .5 * smoothstep(noise(p.x * 9, p.y * 5, p.z * 9), .55, .85)), red = ink(0x9c2f3a), brass = ink(0xe0ae45);
  // Eyes: deep round frames, a slate lid over each, and a goat's bar pupil built as a window box.
  for (const x of [-1, 1]) {
    const cx = x * EYES.x, { y, r } = EYES;
    c.surface(72, 16, (u, v, p) => { const a = u * PI * 2, b = v * PI * 2, k = r + .02 + .11 * cos(b); p.set(cx + cos(a) * k, y + sin(a) * k, FRONT - .09 - .13 * sin(b)); }, (_, __, p) => white(p), 'wood');
    // The lid hangs lower on the outside: sleepy, and a little smug.
    for (let row = 0; row < 4; row++) for (let i = 0; i < 9; i++) {
      const a = PI * (.06 + .88 * (i + .5 + (row % 2) * .3) / 9.3), k = r + .24 - row * .13, px = cx + cos(a) * k, py = y + sin(a) * k * .98 + .1 - .1 * x * cos(a) * 0; if (sin(a) * k < .16) continue;
      c.place([px, py, FRONT - .2 - row * .055], [.62, 0, a - PI / 2], 1).block([0, 0, 0], [.3, .24, .035], .015, ink([0x5b6078, 0x4c5268, 0x6d6f86][(i + row) % 3]!).multiplyScalar(.85 + .3 * hash(i + row * 9)), 'slate', { steps: 1 }).place();
    }
    beam(c, [cx, y - .02, FRONT - .13], [1.72, .1, .08], x + 20); beam(c, [cx, y, FRONT - .12], [.08, 1.76, .06], x + 21);
    c.block([cx, y - .16, FRONT - .3], [1.24, .26, .3], .04, ink(0x2c2230), 'beamx', { steps: 2 });
  }
  // Side and back windows with shutters.
  for (const [x, z, turn] of [[HX + .02, 6.3, PI / 2], [-HX - .02, 6.3, -PI / 2], [HX + .02, 8.85, PI / 2], [-HX - .02, 8.85, -PI / 2], [2.2, BACK + .02, 0], [-2.2, BACK + .02, 0]] as const) {
    const put = (at: V3, size: V3, tint: T.Color | ((p: T.Vector3) => T.Color), finish: 'wood' | 'beamx' | 'stone', round = .02): void => { c.place([x, 1.95, z], [0, turn, 0]).block(at, size, round, tint, finish, { steps: 1 }).place(); };
    for (const s of [-1, 1]) { put([s * .58, 0, .05], [.12, 1.5, .16], white, 'wood'); put([0, s * .72, .05], [1.24, .12, .16], white, 'beamx'); for (let i = 0; i < 6; i++) put([s * .94, -.56 + i * .225, .06], [.5, .2, .05], red.clone().multiplyScalar(.85 + .2 * hash(i)), 'beamx'); put([s * .73, 0, .075], [.09, 1.44, .06], red, 'wood'); put([s * 1.16, 0, .075], [.09, 1.44, .06], red, 'wood'); }
    put([0, 0, .05], [.055, 1.36, .07], white, 'wood'); put([0, .1, .05], [1.08, .055, .07], white, 'beamx'); put([0, -.84, .12], [1.5, .12, .32], ink(0xa69a88), 'stone', .04);
  }
  // The door: arched planks, iron straps and a brass goat with a ring in its mouth.
  const top = (x: number): number => 1.62 + Math.sqrt(max(0, .62 ** 2 - x * x)) * .85;
  for (let i = 0; i < 5; i++) { const x = (i - 2) * .235; c.surface(12, 26, (u, v, p) => { const a = u * PI * 2, w = .11, e = max(abs(cos(a)), abs(sin(a))), px = x + cos(a) / e * w * (.97 + .03 * e); p.set(px, lerp(.05, top(px), v), FRONT - .1 - sin(a) / e * .045); }, (_, __, p) => red.clone().lerp(ink(0x5d1a24), .6 * noise(p.x * 30, p.y * 2, 4 + i)), 'wood'); }
  for (const y of [.5, 1.45]) { c.cord([[-.56, y, FRONT - .165], [.2, y, FRONT - .165], [.42, y + .06, FRONT - .165]], .028, ink(0x2b2a30), 'iron'); for (let i = 0; i < 4; i++) c.ball([-.5 + i * .23, y, FRONT - .19], [.026, .026, .018], ink(0x3a3940), 'iron', 12); }
  c.surface(60, 12, (u, v, p) => { const t = u, b = v * PI * 2, a = t * PI, k = .7 + .09 * cos(b), up = 1.62; const s = t < .2 ? 0 : t > .8 ? 1 : (t - .2) / .6; if (s === 0) p.set(-k, lerp(.02, up, t / .2), 0); else if (s === 1) p.set(k, lerp(up, .02, (t - .8) / .2), 0); else p.set(-cos(s * PI) * k, up + sin(s * PI) * k * .86, 0); p.z = FRONT - .08 - .1 * sin(b) - a * 0; }, (_, __, p) => white(p), 'wood', true);
  knocker(c, brass);
  // Two worn steps, then the tongue: a very long red mat that rolls down them and out over the grass.
  const { half, front, top: deck, rise, run } = PORCH, steps = stairs(drop), worn = (seed: number) => (p: T.Vector3): T.Color => STONES[seed % 3]!.clone().multiplyScalar(.85 + .3 * noise(p.x * 3, seed, p.z * 3)).lerp(MOSS, .4 * smoothstep(noise(p.x * 2, seed + 4, p.z * 2), .6, .8));
  c.block([0, deck - .8, (front + 2.7) / 2], [half * 2, 1.6, 2.7 - front], .05, worn(0), 'stone', { steps: 3, fill: [10, 4, 8] });
  for (let i = 0; i < steps; i++) { const low = drop(0, front - run * (i + .5)) - .3, high = deck - rise * (i + 1); c.block([.03 * (hash(i) - .5), (low + high) / 2, front - run * (i + .4)], [half * 2 - .1 + .1 * hash(i + 3), high - low, run * 1.25], .05, worn(i + 1), 'stone', { steps: 3, fill: [8, 1, 1], bend: p => { p.y -= .03 * Math.exp(-p.x * p.x * 2) * smoothstep(p.y, high - .1, high); } }); }
  const mat = (z: number): number => {
    const t = (front - z) / run, i = floor(t); if (t <= 0) return deck + .035;
    const stair = deck + .04 - rise * (i + smoothstep(t - i, 0, .3)), grass = drop(0, z) + .05; return t < steps ? max(stair, grass) : lerp(max(deck + .04 - rise * steps, grass), grass, smoothstep(t - steps, 0, .5));
  };
  c.surface(26, 230, (u, v, p) => { const z = lerp(2.3, -3.6, v), end = smoothstep(v, .82, 1), w = .62 * Math.sqrt(max(.0001, 1 - end * end)), x = (u - .5) * 2; p.set(x * w + .05 * sin(z * 1.3), mat(z) + .014 * sin(z * 5) * abs(x) - .012 * Math.exp(-x * x * 30) + .012, z); },
    (u, v) => { const x = abs(u - .5) * 2; return ink(0xd8485a).lerp(ink(0xf08a8f), .55 * x).lerp(ink(0xffd36a), x > .86 && x < .93 ? .9 : 0).multiplyScalar(.9 + .1 * sin(v * 200)); }, 'wool', true);
  return c.geometry();
}
function knocker(c: Clay, brass: T.Color): void {
  const z = FRONT - .2; c.place([0, 1.42, z]);
  c.ball([0, 0, .02], [.13, .15, .05], brass, 'brass', 30).ball([0, -.02, -.03], [.075, .095, .07], brass, 'brass', 30).ball([0, -.075, -.075], [.05, .042, .05], brass, 'brass', 22);
  for (const s of [-1, 1]) { c.ball([s * .035, .025, -.085], [.012, .014, .01], ink(0x4a2e10), 'gloss', 12); c.loft([[s * .03, .07, -.03], [s * .1, .13, -.02], [s * .15, .07, -.02], [s * .115, .02, -.03]], [.024, .02, .014, .005], [.024, .02, .014, .005], brass, 'brass', { rings: 26, sides: 12, side: [0, 0, 1], bump: t => 1 + .08 * sin(t * 70) }); c.loft([[s * .06, .02, -.02], [s * .125, -.005, -.02]], [.018, .006], [.03, .012], brass, 'brass', { rings: 8, sides: 10, side: [0, 0, 1] }); }
  c.surface(44, 12, (u, v, p) => { const a = u * PI * 2, b = v * PI * 2, r = .085 + .014 * cos(b); p.set(cos(a) * r, -.17 + sin(a) * r, -.085 - .014 * sin(b)); }, () => brass, 'brass'); c.place();
}

/** What you see through the panes: a papered room, a lamp, curtains. Its own light comes from the material. */
export function rooms(): T.BufferGeometry {
  const c = new Clay(), glow = ink(0xffc873), deep = ink(0x5a2c1c), paper = (d: number, y: number): T.Color => deep.clone().lerp(glow, Math.exp(-d * d * 1.3) * (.75 + .25 * y)), cloth = ink(0x7a3fb0);
  for (const x of [-1, 1]) {
    const cx = x * EYES.x;
    c.surface(48, 10, (u, v, p) => { const a = u * PI * 2, r = v * (EYES.r - .02); p.set(cx + cos(a) * r, EYES.y + sin(a) * r, FRONT - .045); }, (_, __, p) => { const d = hypot(p.x - cx + x * .1, p.y - EYES.y + .12); return ink(0xf0b429).lerp(ink(0xffe37a), smoothstep(d, .7, .15)).lerp(ink(0xa65d14), smoothstep(d, .72, .95)); }, 'matte');
  }
  for (const [x, z, turn] of [[HX + .05, 6.3, PI / 2], [-HX - .05, 6.3, -PI / 2], [HX + .05, 8.85, PI / 2], [-HX - .05, 8.85, -PI / 2], [2.2, BACK + .05, 0], [-2.2, BACK + .05, 0]] as const) {
    c.place([x, 1.95, z], [0, turn, 0]);
    c.surface(12, 14, (u, v, p) => { p.set((u - .5) * 1.1, (v - .5) * 1.4, .012); }, (_, __, p) => { const chair = p.y < -.2 && abs(p.x - .16) < .2 - .1 * smoothstep(p.y, -.3, -.2), shelf = abs(p.y - .32) < .025; return paper(hypot(p.x + .15, p.y - .1), .5).multiplyScalar(chair || shelf ? .3 : 1); }, 'matte', true);
    for (const s of [-1, 1]) c.surface(22, 12, (u, v, p) => { const pull = lerp(.3, .2, sin(v * PI) ** 2 * .9); p.set(s * (.54 - u * pull), (v - .5) * 1.36, .035 + .014 * sin(u * 26)); }, u => cloth.clone().multiplyScalar(.65 + .4 * sin(u * 26) ** 2), 'cloth', true);
    c.place();
  }
  return c.geometry();
}

/** Clear panes in front of every room. */
export function panes(): T.BufferGeometry {
  const c = new Clay(), clear = ink(0xffffff);
  for (const x of [-1, 1]) c.surface(48, 8, (u, v, p) => { const a = u * PI * 2, r = v * EYES.r; p.set(x * EYES.x + cos(a) * r, EYES.y + sin(a) * r, FRONT - .075 - .1 * (1 - v * v)); }, () => clear, 'gloss');
  for (const s of [-1, 1]) { for (const z of [6.3, 8.85]) c.place([s * (HX + .11), 1.95, z], [0, s * PI / 2, 0]).surface(4, 4, (u, v, p) => { p.set((u - .5) * 1.1, (v - .5) * 1.4, .01 * sin(u * PI)); }, () => clear, 'gloss', true); c.place([s * 2.2, 1.95, BACK + .11]).surface(4, 4, (u, v, p) => { p.set((u - .5) * 1.1, (v - .5) * 1.4, .01 * sin(u * PI)); }, () => clear, 'gloss', true); }
  return c.place().geometry();
}
