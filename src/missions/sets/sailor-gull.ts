import * as T from 'three';
import type { Clay } from '../Clay';
import { TAU, cos, ink, mix, rough, roll, sin, smoothstep } from '../things/kit';
import { Gull } from './Gull';
import type { MakeSet } from './set';
import { tend, untend } from './tended';

const GAP = .82, HIGH = [1.25, 1.7, 1.45, 1.05, 1.55] as const;
/** A tarred mooring post, split at the top, green at the foot and white where gulls have sat before. */
const post = (n: number) => (c: Clay): void => {
  const h = HIGH[n]!, oak = ink(0x7d6a52), dark = ink(0x3a3028), moss = ink(0x4f6a35), chalk = ink(0xf2f1e8);
  c.turned([[.001, -.5], [.17, -.5], [.17, -.3], [.16, h * .4], [.155, h - .07], [.155, h - .07], [.145, h - .02], [.11, h], [0, h + .012]], (_, a, p) => {
    const grain = .6 * smoothstep(sin(a * 17 + 3 * rough(p, 3)), .5, .95) + .3 * rough(p, 14), top = p.y > h - .1, drip = smoothstep(sin(a * 5 + n * 2) * .5 + .5, .45, .8) * smoothstep(p.y, h - .5 * roll(n + 3) - .12, h - .06); return mix(mix(mix(oak, dark, grain), moss, .75 * (1 - smoothstep(p.y, .05, .42)) * smoothstep(rough(p, 7), .3, .6)), chalk, .85 * (top ? smoothstep(rough(p, 9, n), .35, .55) : drip));
  }, 'bark', 64, 8);
};
const rope = (c: Clay): void => { const hemp = ink(0xb79a6a), dark = ink(0x7a6238); for (let i = 0; i < 3; i++) c.cord(Array.from({ length: 40 }, (_, j) => { const t = j / 39, a = t * TAU * 7 + i / 3 * TAU; return [t * GAP, -.24 * 4 * t * (1 - t) + cos(a) * .017, sin(a) * .017] as const; }), .019, (_, a) => mix(hemp, dark, .5 * smoothstep(sin(a * 3), -.2, .9)), 'canvas', { rings: 90, sides: 8 }); };

/** The gang's posts, well out of the way. Every gull that is bleated at ends up here with its back turned, sulking. */
export const make: MakeSet = tools => {
  const root = new T.Group(), { kit, k } = tools, g = tools.where('sailor-gull'), spot = g && tools.room(g, 2, 7, 14), seen = new WeakSet<object>(), gang: { bird: Gull; index: number; wait: number }[] = []; let things: readonly { readonly state: string; readonly position: { x: number; y: number; z: number } }[] = [];
  if (!g || !spot) return undefined; tend(kit, 'gull'); const row = new T.Group(), to = Math.atan2(g.x - spot.x, g.z - spot.z), tops: T.Vector3[] = []; root.add(row); row.position.set(spot.x, spot.y, spot.z); row.rotation.y = to; row.scale.setScalar(k);
  for (let i = 0; i < 5; i++) { const p = kit.mesh('gull post ' + i, post(i), row); p.position.set((i - 2) * GAP, 0, .16 * sin(i * 2.4)); p.rotation.y = i * 1.7; row.updateMatrixWorld(true); tops.push(new T.Vector3(0, HIGH[i]! - .02, 0).applyMatrix4(p.matrixWorld));
    if (i < 4) { const a = new T.Vector3((i - 2) * GAP, HIGH[i]! - .22, .16 * sin(i * 2.4) + .15), b = new T.Vector3((i - 1) * GAP, HIGH[i + 1]! - .22, .16 * sin((i + 1) * 2.4) + .15), line = new T.Group(), d = b.sub(a), r = kit.mesh('post rope', rope, line); line.position.copy(a); line.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), d.clone().normalize()); r.scale.x = d.length() / GAP; row.add(line); } }
  const away = new T.Vector3(sin(to) * -9 * k, 5 * k, cos(to) * -9 * k);
  return { root, update(f) {
    if (f.step) things = f.step.things;
    things.forEach((t, index) => { if (t.state !== 'done' || seen.has(t)) return; seen.add(t); const l = Math.hypot(t.position.x - f.player.x, t.position.z - f.player.z) || 1, bird = new Gull(tools, index); bird.at.set(t.position.x + (t.position.x - f.player.x) / l * 4.7 * k, t.position.y + 1.8 * k, t.position.z + (t.position.z - f.player.z) / l * 4.7 * k); bird.yaw = Math.atan2(t.position.x - f.player.x, -(t.position.z - f.player.z)); bird.root.visible = false; root.add(bird.root); gang.push({ bird, index, wait: 1.3 }); });
    for (const m of gang) { if (m.wait > 0) { m.wait -= f.dt; if (m.wait > 0) continue; m.bird.root.visible = true; m.bird.fly(tops[m.index % 5]!, k, { pace: 7, high: 1.6 }); } m.bird.update(f, 'held', { x: 2 * m.bird.at.x - f.player.x, z: 2 * m.bird.at.z - f.player.z }); }
    const going = f.over < 0 ? 0 : smoothstep(f.over, 6.4, 8.4); if (f.over > 4.5 && f.over - f.dt <= 4.5) gang.forEach((m, i) => m.bird.fly(tops[m.index % 5]!.clone().add(away).add(new T.Vector3((i - 2) * .8 * k, i * .3 * k, 0)), k, { pace: 5, high: 0 }));
    row.position.y = spot.y - going * 2.2 * k; const s = Math.min(1, f.age * 2); row.scale.setScalar(k * s); if (f.over > 7.2) gang.forEach(m => { m.bird.root.visible = false; }); return f.over < 8.5;
  }, dispose() { untend(kit, 'gull'); } };
};
