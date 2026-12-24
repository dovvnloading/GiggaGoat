import * as T from 'three';
import { type Clay, type V3 } from '../Clay';
import { CrabRig, type CrabCoat } from '../Crab';
import { tended } from '../sets/tended';
import { PI, TAU, abs, clamp, cos, damp, floor, ink, max, mix, sin, smoothstep, type Kit, type ThingFrame, type ThingView } from './kit';

const DETAIL = .5;
const COATS: CrabCoat[] = [
  { name: 'party plum', main: 0x9a4fd8, deep: 0x5a2496, warm: 0xc884f0, rim: 0xe6c2ff, pale: 0xf6e4ff, joint: 0xd8aef0, detail: DETAIL },
  { name: 'party teal', main: 0x1fa6a8, deep: 0x0f5f72, warm: 0x5fd4c4, rim: 0xb4f2e4, pale: 0xe2fff4, joint: 0x96dcd0, detail: DETAIL },
  { name: 'party gold', main: 0xf2b01e, deep: 0xb8650e, warm: 0xffd766, rim: 0xffeeb0, pale: 0xfff8dc, joint: 0xffdf94, detail: DETAIL },
  { name: 'party pink', main: 0xf0578f, deep: 0xa8235c, warm: 0xff95b8, rim: 0xffcbdc, pale: 0xffeaf1, joint: 0xffb9cf, detail: DETAIL },
  { name: 'party blue', main: 0x3f78e0, deep: 0x1f3a90, warm: 0x7fb0ff, rim: 0xc4dcff, pale: 0xeaf4ff, joint: 0xa8c8f4, detail: DETAIL },
];
const cream = ink(0xfff6df), dark = ink(0x1c1d24), gold = ink(0xe8b43c);
/** A cone of striped card with a paper tuft on top and elastic under the chin. */
const hat = (c: Clay): void => {
  const hues = [ink(0xffc93a), ink(0xff5d8f), ink(0x4fc3d9)]; c.surface(72, 26, (u, v, out) => { const a = u * TAU, inn = v > .85, t = inn ? 0 : v / .85, r = (.3 * (1 - t) + .008) * (inn ? .94 : 1); out.set(cos(a) * r, t * .72 + .012 * sin(a * 2) * (1 - t), sin(a) * r); }, (u, v) => { const s = ((u * 6 + v * 2.4) % 3 + 3) % 3; return v < .035 ? cream : hues[floor(s)]!; }, 'canvas');
  for (let i = 0; i < 26; i++) { const a = i * 2.4, up = .4 + .5 * sin(i * 1.7) ** 2; c.place([0, .72, 0], [0, a, .5 + .9 * (1 - up)]).surface(2, 6, (u, v, out) => { const s = u - .5; out.set(s * .03 * (1 - .4 * v), v * .19, .05 * v * v * sin(i)); }, () => i % 3 ? hues[i % 3]! : cream, 'satin', true); } c.place();
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; c.ball([cos(a) * .3, .008, sin(a) * .3], [.035, .035, .035], cream, 'wool', 8); }
};
const shades = (c: Clay): void => {
  for (const s of [-1, 1]) { c.surface(40, 8, (u, v, out) => { const a = u * TAU, h = cos(a), w = sin(a); out.set(s * .305 + h * .215 * v, w * v * (w > 0 ? .13 : .19), .05 * (1 - v * v)); }, (_, v, p) => mix(ink(0x241a3f), ink(0xff7ab8), smoothstep(p.y, -.16, .12) * .8 * (1 - .2 * v)), 'gloss'); c.surface(56, 9, (u, v, out) => { const a = u * TAU, b = v * TAU, w = sin(a), q = 1 + .13 * cos(b) + .05; out.set(s * .305 + cos(a) * .215 * q, w * q * (w > 0 ? .13 : .19), .03 * sin(b) + .01); }, () => ink(0xffc93a), 'gloss'); c.cord([[s * .51, .06, 0], [s * .56, .06, -.14], [s * .54, .03, -.34]], .025, ink(0xffc93a), 'gloss', { sides: 9 }); }
  c.cord([[-.12, .05, .01], [0, .09, .025], [.12, .05, .01]], .028, ink(0xffc93a), 'gloss', { sides: 10 });
};
const band = (c: Clay): void => { c.surface(48, 12, (u, v, out) => { const a = u * TAU, b = v * TAU; out.set(cos(a) * (.245 + .042 * cos(b)), sin(a) * (.255 + .042 * cos(b)), .042 * sin(b)); }, u => mix(ink(0x5dff9a), ink(0x39e0ff), .5 + .5 * sin(u * TAU * 3)), 'glow'); };
const bow = (c: Clay): void => {
  const red = ink(0xd62a4a); for (const s of [-1, 1]) c.surface(26, 22, (u, v, out) => { const a = u * TAU, h = .05 + .13 * smoothstep(v, 0, .75) * (v > .92 ? 1 - (v - .92) * 5 : 1), pleat = 1 + .1 * sin(a * 5) * (1 - v); out.set(s * v * .33, sin(a) * h * pleat, cos(a) * (.035 + .055 * sin(v * PI)) * pleat); }, (u, v) => { const x = ((v * 6 + 6) % 1) - .5, y = ((u * 8) % 1) - .5; return x * x + y * y < .06 ? cream : red; }, 'satin'); c.ball([0, 0, .02], [.055, .07, .06], mix(red, dark, .25), 'satin', 18);
};
const cans = (c: Clay): void => {
  c.cord([[-.62, -.05, 0], [-.6, .3, -.02], [-.32, .58, -.04], [0, .66, -.05], [.32, .58, -.04], [.6, .3, -.02], [.62, -.05, 0]], .036, (_, a) => sin(a) > .3 ? ink(0xff5d8f) : dark, 'rubber', { rings: 60, sides: 14 });
  for (const s of [-1, 1]) { c.place([s * .6, -.08, 0], [0, 0, -s * PI / 2]).turned([[0, -.09], [.13, -.1], [.17, -.07], [.17, -.02], [.17, -.02], [.18, -.01], [.18, .045], [.15, .07], [.15, .07], [.06, .075], [0, .07]], (_, __, p) => p.y < -.02 ? dark : p.y > .066 ? gold : ink(0xff5d8f), 'plastic', 44).place(); }
};
type Dress = (kit: Kit, rig: CrabRig) => void;
const on = (parent: T.Object3D, m: T.Object3D, at: V3, turn: V3 = [0, 0, 0], size = 1): void => { m.position.set(...at); m.rotation.set(...turn); m.scale.setScalar(size); parent.add(m); };
const DRESS: Dress[] = [
  (kit, rig) => on(rig.body, kit.mesh('party hat', hat), [.05, .56, -.08], [-.12, 0, -.2], 1.15),
  (kit, rig) => on(rig.body, kit.mesh('party shades', shades), [0, .56, 1.0], [-.08, 0, 0], 1.12),
  (kit, rig) => { const m: T.Mesh[] = []; rig.root.traverse(o => { if (o.name === 'elbow') m.push(o as T.Mesh); }); m.forEach((e, i) => { const g = kit.mesh('glow band', band); g.castShadow = false; on(e.parent!, g, [0, .01, .2 + .02 * i]); }); },
  (kit, rig) => on(rig.body, kit.mesh('party bow', bow), [0, -.29, .8], [.3, 0, 0], .95),
  (kit, rig) => on(rig.body, kit.mesh('party cans', cans), [0, .4, .5], [.12, 0, 0], 1.12),
];
const SIZE = .33;
/** One of the Junior Paddler's guests, dressed for the occasion and not ready to go home. */
export function crab(kit: Kit, id: number): ThingView {
  const n = id % COATS.length, root = new T.Group(), seat = new T.Group(), rig = new CrabRig(kit.paint, false, COATS[n]); root.add(seat); seat.add(rig.root); rig.root.scale.setScalar(SIZE); DRESS[n]!(kit, rig); let yaw = PI, run = 0, step = 0; const beat = 2.1 + n * .06;
  rig.onStep = at => { if (run > .5 && ++step % 5 === 0) kit.puff(seat, at.x * SIZE, .03, at.z * SIZE, 0, .3, .3, { size: .07, grow: 2.4, life: .5, alpha: .3, colour: 0xe6d0a0, drag: 2 }); };
  const swing = (to: number, dt: number, rate: number): void => { yaw += Math.atan2(sin(to - yaw), cos(to - yaw)) * (1 - Math.exp(-rate * dt)); seat.rotation.y = yaw; };
  return { root, dispose: () => rig.dispose(), update(f: ThingFrame): boolean {
    const at = Math.atan2(f.player.x, f.player.z), t = f.age;
    if (f.state === 'held') { swing(at, f.dt, 10); seat.position.y = .05 * abs(sin(f.time * 7)); seat.rotation.z = 0; rig.pose(f.time, f.dt, { walk: 0, cheer: .7 + .3 * sin(f.time * 13), open: .5 + .5 * sin(f.time * 13), lookUp: 1 }); return true; }
    if (f.state === 'done' && tended(kit, 'crab')) return false;
    if (f.state === 'done') {
      // A wave, then off home sideways, digging in once it is out of the way.
      const go = smoothstep(t, 1.3, 1.7), home = at + PI, d = max(0, t - 1.4) * 2.1, dug = smoothstep(t, 2.9, 3.6); swing(at + go * PI / 2, f.dt, 8); seat.position.set(sin(home) * d, -.3 * dug, cos(home) * d); rig.pose(f.time, f.dt, { walk: go * (1 - dug) * .8, cheer: (1 - go) * (.7 + .3 * sin(t * 13)), open: .5 + .5 * sin(t * 13), blink: t > .4 && t < .6 ? 1 : 0, lookUp: 1 - go, crouch: dug }); if (dug > 0 && dug < 1 && Math.random() < .5) kit.puff(seat, (Math.random() - .5) * .6, .35 * dug, 0, 0, .4, 0, { size: .1, grow: 2, life: .5, alpha: .4, colour: 0xe6d0a0, drag: 2 }); return t < 3.7;
    }
    run = damp(run, clamp(f.speed / 4, 0, 1), 9, f.dt); const near = f.player.length() < 8.5, dance = near ? 0 : 1 - run, tired = smoothstep(1 - f.energy, .55, .95);
    if (run > .15) { swing(PI / 2, f.dt, 9); seat.position.y = .03 * abs(sin(f.time * 11 + id)); rig.pose(f.time, f.dt, { walk: run, open: .5 + .5 * sin(f.time * 15), cheer: .75 - .4 * tired, look: f.player.z > 0 ? -.8 : .8, blink: tired * .5 }); }
    else { const b = f.time * beat * PI, hop = abs(sin(b)); swing(near ? at : at + .5 * sin(b * .5), f.dt, 7); seat.position.y = dance * .1 * hop; seat.rotation.z = dance * .13 * sin(b); rig.pose(f.time, f.dt, { walk: dance * .35 * sin(b * .5), cheer: dance * (.55 + .45 * sin(b)) + (near ? .15 : 0), open: dance * hop + (near ? .5 : 0), look: 0, lookUp: near ? .5 : 0 }); } if (run > .15) seat.rotation.z = 0; return true;
  } };
}
