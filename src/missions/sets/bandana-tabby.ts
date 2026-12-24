import * as T from 'three';
import type { Clay } from '../Clay';
import { chicken } from '../things/birds';
import { TAU, cos, ink, mix, roll, sin, smoothstep, type Kit } from '../things/kit';
import { Arms } from './Arms';
import { Homecomers, type Homecomer } from './Homecomers';
import type { MakeSet } from './set';

/** A chipped enamel dish, heaped with corn. */
function dish(c: Clay): void {
  const blue = ink(0x2f6fb0), cream = ink(0xf6efdc), corn = ink(0xf6b92a), pale = ink(0xffe7a0);
  c.turned([[0, 0], [.1, 0], [.15, .05], [.162, .066], [.168, .062], [.17, .068], [.162, .074], [.15, .06], [.1, .012], [0, .012]], (_, a, p) => p.y > .06 && Math.hypot(p.x, p.z) > .155 ? blue : mix(cream, blue, sin(a * 5) > .97 ? .5 : 0), 'gloss', 56, 3);
  c.ball([0, .035, 0], [.125, .036, .125], mix(corn, ink(0xb87a14), .4), 'gloss', 24);
  for (let i = 0; i < 74; i++) { const far = i > 60, a = roll(i) * TAU, r = far ? .2 + .12 * roll(i + 9) : .118 * Math.sqrt(roll(i + 40)), y = far ? .008 : .04 + .036 * Math.sqrt(Math.max(0, 1 - (r / .125) ** 2)); c.place([cos(a) * r, y, sin(a) * r], [roll(i + 3) * 2, a, roll(i + 6)]).ball([0, 0, 0], [.013, .01, .016], p => mix(corn, pale, smoothstep(p.z, .002, .012)), 'gloss', 6); } c.place();
}
const TUCK = .9;
/** The Orchard Hand's hens: each one rides under a chin or an arm for a moment, then trots back and settles down to a dish of corn. */
export const make: MakeSet = tools => {
  const root = new T.Group(), { kit, k } = tools, dishes = new Map<number, T.Mesh>(), start = new Map<number, T.Vector3>(); let arms: Arms | undefined, of: object | undefined;
  const puff = (c: Homecomer): void => { for (let i = 0; i < 8; i++) kit.loose('flake', c.root, 0, .5, 0, (Math.random() - .5) * 2.4, 1 + Math.random(), (Math.random() - .5) * 2.4, { size: .11, colour: 0xfffaf0, life: 1.6, gravity: 1.2, drag: 2.2, spin: 3 }); };
  const flock = new Homecomers(tools, { model: 'chicken', giver: 'bandana-tabby', pace: 3, ring: 1.75, places: 5, patience: 5, make: index => chicken(kit, index), vanish: puff,
    held(c, f) {
      if (!start.has(c.index)) start.set(c.index, c.at.clone()); const s = f.size * f.k, [x, y, z] = f.isRoman ? [-.33, .86, -.1] as const : [.02, .42, -.8] as const, co = Math.cos(f.heading), si = Math.sin(f.heading), e = Math.min(1, c.since / .35), go = e * e * (3 - 2 * e);
      const to = new T.Vector3(f.player.x + (x * co - z * si) * s, f.player.y + y * s, f.player.z + (x * si + z * co) * s); c.at.lerpVectors(start.get(c.index)!, to, go); c.at.y += .5 * Math.sin(go * Math.PI) * k; c.yaw = f.heading + (f.isRoman ? 0 : 1.2); c.view.root.scale.setScalar(1 - .42 * go); return c.since < TUCK + .35;
    },
    mood(c, f) {
      const still = (-Math.PI / 2 - c.index * 2.1) / .8; if (c.stage === 'caught') return { speed: 0, player: new T.Vector3(0, 0, -9), time: still + .1 * Math.sin(f.time * 3) }; c.view.root.scale.setScalar(Math.min(1, .58 + c.since * 1.6));
      const sit = c.stage === 'home' ? smoothstep(c.since, .3, 1) : 0; c.view.root.position.y = -.2 * sit; return { player: new T.Vector3(3, 0, -9) };
    } });
  root.add(flock.root);
  return { root, update(f) {
    const tucked = f.isRoman && f.goat ? flock.all.find(c => c.stage === 'caught') : undefined;
    const going = f.over < 0 ? 0 : smoothstep(f.over, 6, 6.7); flock.update(f, { going }); if (f.over > 6 && f.over - f.dt <= 6) flock.all.forEach(puff);
    if (tucked && f.goat) { if (of !== f.goat) { arms = new Arms(f.goat, -1); of = f.goat; } const s = f.size * f.k, x = -.27, z = -.3, co = Math.cos(f.heading), si = Math.sin(f.heading); arms!.reach(-1, new T.Vector3(f.player.x + (x * co - z * si) * s, f.player.y + 1.12 * s, f.player.z + (x * si + z * co) * s), smoothstep(tucked.since, .1, .4) * (1 - smoothstep(tucked.since, TUCK + .15, TUCK + .35)), { out: 1.3 }); }
    for (const c of flock.all) if (c.stage === 'home') { let d = dishes.get(c.index); if (!d) { dishes.set(c.index, d = kit.mesh('corn dish', dish, root)); d.userData.at = 0; } d.userData.at += f.dt; const t = Math.min(1, d.userData.at / .35); d.scale.setScalar(Math.max(.001, k * (t + .25 * Math.sin(t * Math.PI)) * (1 - going))); d.position.set(c.at.x + Math.sin(c.yaw) * .55 * k, c.at.y + .004 * k, c.at.z - Math.cos(c.yaw) * .55 * k); }
    return f.over < 6.8;
  }, dispose() { flock.dispose(); } };
};
