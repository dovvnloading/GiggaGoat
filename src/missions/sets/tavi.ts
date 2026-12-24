import { Group, Object3D } from 'three';
import { Queue } from './Queue';
import type { MakeSet } from './set';

const LONG = 3.4, STEP = .55, PLACES = 6;
/** Snow Billies: the passengers behind the snow goats finally get to move up, a place at a time. */
export const make: MakeSet = ({ kit, k, game, floor, where, sound }) => {
  const tavi = where('tavi'); if (!tavi) return undefined; const things = game.missions.step?.things.map(t => t.position) ?? [], me = game.goat.torso.translation(), far = LONG + PLACES * STEP + 1.4; let best: { yaw: number; score: number } | undefined;
  // Look all the way round for a clear strip that starts beside Tavi.
  for (let i = 0; i < 24; i++) { const yaw = i / 24 * Math.PI * 2, x = Math.sin(yaw), z = -Math.cos(yaw); let y = tavi.y, score = 9, d = 1.4; for (; d <= far + 1.4; d += .8) { const px = tavi.x + x * d * k, pz = tavi.z + z * d * k, h = floor(px, pz, y); if (h === undefined || Math.abs(h - y) > .4 * k) break; y = h; for (const p of [...things, me]) score = Math.min(score, Math.hypot(p.x - px, p.z - pz) / k); } if (d > far + 1.4 && score > .9 && (!best || score > best.score)) best = { yaw, score }; }
  if (!best) return undefined; const root = new Group(), at = new Object3D(), queue = new Queue({ x: tavi.x + Math.sin(best.yaw) * 1.6 * k, y: tavi.y, z: tavi.z - Math.cos(best.yaw) * 1.6 * k }, best.yaw, k, STEP, PLACES, floor); root.name = 'snow line'; root.add(queue.root, at); let done = 0, glad = false, off = false;
  return { root, update(f) {
    const now = f.step?.done ?? (f.ready || f.paid ? PLACES : done); if (now !== done) { done = now; queue.free(done); if (done) sound('footstep-sand', tavi, .5); } if (f.ready && !glad) { glad = true; queue.cheer(); }
    // Then they file off, and are gone in a flurry.
    if (f.over >= 0 && !off) { off = true; queue.leave(f.paid ? 1.2 : -1.5); } const size = f.over < 2.6 ? 1 : 1 - Math.min(1, (f.over - 2.6) / .45);
    if (f.over >= 2.6 && f.over - f.dt < 2.6) queue.each(p => { at.position.copy(p); at.scale.setScalar(k); for (let i = 0; i < 12; i++) { const a = i * .52; kit.puff(at, Math.cos(a) * .2, .2 + Math.random() * 1.3, Math.sin(a) * .2, Math.cos(a) * 1.1, .5 + Math.random(), Math.sin(a) * 1.1, { size: .3, grow: 2.6, life: 1, alpha: .6, colour: 0xf4faff }); } });
    queue.update(f.time, f.dt, size); return f.over < 3.1;
  }, dispose: () => queue.dispose() };
};
