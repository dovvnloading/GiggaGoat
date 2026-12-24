import * as T from 'three';
import type { Clay } from '../Clay';
import { crab } from '../things/crabs';
import { TAU, cos, ink, mix, rough, sin, smoothstep } from '../things/kit';
import { Homecomers, type Homecomer } from './Homecomers';
import type { MakeSet } from './set';

const HUES = [0xffc93a, 0xff5d8f, 0x4fc3d9, 0x7be04a, 0x9a5cff] as const, R = 3, HIGH = 2.95;
/** A bleached driftwood pole with a rag of paper tied round the top. */
function pole(c: Clay): void {
  const pale = ink(0xd8c7a8), dark = ink(0x8a7354);
  c.loft([[0, -.35, 0], [.03, .5, .01], [-.02, 1.6, -.02], [.02, 2.5, .01], [0, HIGH + .08, 0]], [.062, .055, .05, .043, .034], [.058, .054, .046, .043, .032], (_, a, p) => mix(pale, dark, .55 * smoothstep(sin(a * 9 + p.y * 3 + 4 * rough(p, 5)), .35, .95)), 'wood', { rings: 60, sides: 26, caps: [.1, .2], bump: (t, a) => 1 + .05 * sin(a * 3 + t * 22) + .03 * sin(a * 7 - t * 31) });
  for (let i = 0; i < 4; i++) c.cord(Array.from({ length: 13 }, (_, j) => { const a = j / 12 * TAU; return [cos(a) * .043, HIGH - .06 + i * .02 + .01 * sin(a), sin(a) * .043] as const; }), .011, ink(0xfff1d8), 'matte', { rings: 30, sides: 8 });
}
const LONG = 2 * R * Math.sin(Math.PI / 5);
/** Twisted crepe paper, crinkled along both edges, sagging along +x. */
const crepe = (hue: number, sag: number, twists: number) => (c: Clay): void => {
  const tone = ink(hue), light = mix(tone, ink(0xffffff), .4); c.surface(150, 4, (u, v, out) => { const a = u * twists * TAU, s = (v - .5) * .13 * (1 + .1 * sin(u * 300)); out.set(u * LONG, -sag * 4 * u * (1 - u) + cos(a) * s, sin(a) * s); }, (u, v) => mix(tone, light, .5 * Math.abs(sin(u * 260)) + .3 * Math.abs(v - .5)), 'satin', true);
};
const curl = (hue: number) => (c: Clay): void => { const tone = ink(hue), light = mix(tone, ink(0xffffff), .35); c.surface(4, 64, (u, v, out) => { const a = v * TAU * 3.2, r = .03 + .05 * v, s = (u - .5) * .055; out.set(cos(a) * r, -v * .75 + s, sin(a) * r); }, (_, v) => mix(tone, light, .5 + .5 * sin(v * 40)), 'satin', true); };

/** Every party crab goes back to the hut by itself. When the last one is in, they dance round the Junior Paddler under paper streamers. */
export const make: MakeSet = tools => {
  const root = new T.Group(), { kit, k } = tools, party = new T.Group(), swing: { node: T.Object3D; seed: number; free: boolean }[] = []; root.add(party); party.visible = false; let up = 0, spin = 0, rain = 0;
  const dig = (c: Homecomer): void => { for (let i = 0; i < 9; i++) { const a = i * .7; kit.puff(c.root, sin(a) * .2, .1, cos(a) * .2, sin(a) * 1.2, .7, cos(a) * 1.2, { size: .22, grow: 2.2, life: .7, alpha: .5, colour: 0xe6d0a0, drag: 2.4 }); } };
  const guests = new Homecomers(tools, { model: 'crab', giver: 'junior-paddler', pace: 2, ring: 1.75, places: 5, patience: 3.2, make: index => crab(kit, index), vanish: dig, held: c => c.since < 1.15,
    mood: c => c.stage === 'caught' ? { state: 'held' } : { player: new T.Vector3(0, 0, -20) } });
  root.add(guests.root);
  const raise = (): void => {
    const g = tools.where('junior-paddler'); if (!g) return; const tops: (T.Vector3 | undefined)[] = [];
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .3, x = g.x + sin(a) * R * k, z = g.z + cos(a) * R * k, y = tools.floor(x, z, g.y); if (y === undefined) { tops.push(undefined); continue; } const p = kit.mesh('driftwood pole', pole, party); p.position.set(x, y, z); p.rotation.y = i * 2.1; p.scale.setScalar(k); tops.push(new T.Vector3(x, y + HIGH * k, z));
      for (const [j, hue] of [HUES[i]!, HUES[(i + 2) % 5]!].entries()) { const q = kit.mesh('paper curl ' + hue, curl(hue), party); q.position.set(x + .05 * k * (j ? 1 : -1), y + (HIGH - .05) * k, z); q.rotation.y = j * 2 + i; q.scale.setScalar(k); swing.push({ node: q, seed: i + j * 9, free: true }); } }
    tops.forEach((a, i) => { const b = tops[(i + 1) % 5]; if (!a || !b) return; const d = b.clone().sub(a); for (const [j, sag] of [.3, .56].entries()) { const hue = HUES[(i + j * 3) % 5]!, line = new T.Group(), s = kit.mesh('crepe ' + hue + sag, crepe(hue, sag, 5 + j), line); line.position.copy(a); line.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), d.clone().normalize()); line.scale.set(d.length() / LONG, k, k); party.add(line); swing.push({ node: s, seed: i * 2 + j, free: false }); } });
  };
  return { root, update(f) {
    const on = f.ready || f.paid; if (on && !party.visible) { party.visible = true; raise(); }
    const out = f.over < 0 ? 0 : smoothstep(f.over, 9, 9.8); up = Math.min(1, up + (on ? f.dt * 1.6 : 0)); const e = 1 - (1 - up) ** 3, g = tools.where('junior-paddler'); if (g) party.position.y = -(1 - e + out) * 3.6 * k;
    for (const { node, seed, free } of swing) node.rotation[free ? 'z' : 'x'] = (free ? .2 : .3) * sin(f.time * 1.7 + seed); if (on && guests.all.every(c => c.stage === 'home')) spin += f.dt * .55 * (1 - out);
    if (on && !f.reducedMotion && out === 0 && g && (rain -= f.dt) < 0) { rain = .16; const a = Math.random() * TAU, r = R * Math.random(); tools.paper.emit({ x: g.x + sin(a) * r * k, y: g.y + (HIGH + .4) * k, z: g.z + cos(a) * r * k, vx: 0, vy: 0, vz: 0, life: 3, size: .1 * k, colour: HUES[Math.floor(Math.random() * 5)]!, gravity: 1.6 * k, drag: 2, spin: 3 }); }
    guests.update(f, { spin, going: out }); if (f.over > 9 && f.over - f.dt <= 9) guests.all.forEach(dig); const p = on && f.over < 9 ? tools.puppet('junior-paddler') : undefined; if (p) p.pivot.position.y = .1 * Math.abs(sin(f.time * 6)); else if (f.over > 9) tools.puppet('junior-paddler')?.relax(f.dt);
    return f.over < 0 || (f.paid ? f.over < 9.9 : f.over < 2 && (guests.all.forEach(c => { if (f.over < f.dt * 1.5) dig(c); }), false));
  }, dispose() { guests.dispose(); } };
};
