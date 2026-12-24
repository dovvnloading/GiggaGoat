import * as T from 'three';
import type { Clay } from '../Clay';
import type { Thing } from '../Missions';
import { PI, TAU, abs, cos, damp, hypot, ink, max, min, mix, roll, sin, smoothstep } from '../things/kit';
import { LightString, overhead } from './Strings';
import type { MakeSet, SetFrame } from './set';

/** A glass heart with a filament in it, hanging point down from its cap. */
function bulb(c: Clay): void {
  const core = ink(0xffffff), rim = ink(0xffc9d4);
  c.surface(18, 10, (u, v, out) => { const a = u * TAU, l = cos(v * PI), r = sin(v * PI) ** .74, x = 16 * sin(a) ** 3, y = 13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a); out.set(x / 17 * r * .078, -.095 + y / 17 * r * .078, l * .034 * (.7 + .3 * r)); }, (_, v) => mix(rim, core, sin(v * PI) < .7 ? 1 : .35), 'glow');
}
/** Five paper hearts. Once all of them glow, strings of little hearts join them up and lead back to the shop. */
export const make: MakeSet = tools => {
  const { job, k, kit, where, floor, sound, puppet } = tools, root = new T.Group(), giver = job.giver && where(job.giver), hearts: Thing[] = [], strings: Array<{ line: LightString; from: number }> = []; let hung = false, readyFor = 0, power = 1, post: T.Mesh | undefined, beat = 0, turned = 0;
  root.name = 'paper heart strings';
  /** The tip of the crook each heart hangs from. */
  const tip = (t: Thing): T.Vector3 => new T.Vector3(0, 2.13, -.12).applyAxisAngle(new T.Vector3(0, 1, 0), -t.yaw).multiplyScalar(k).add(new T.Vector3(t.position.x, t.position.y, t.position.z));
  const hang = (): void => {
    hung = true; if (!giver || !hearts.length) return;
    // Farthest first, always on to the nearest one left, so the last string is the one that reaches the shop.
    const left = [...hearts].sort((a, b) => hypot(b.position.x - giver.x, b.position.z - giver.z) - hypot(a.position.x - giver.x, a.position.z - giver.z)), order = [left.shift()!];
    while (left.length) { const last = order.at(-1)!.position; left.sort((a, b) => hypot(a.position.x - last.x, a.position.z - last.z) - hypot(b.position.x - last.x, b.position.z - last.z)); order.push(left.shift()!); }
    const last = order.at(-1)!.position, away = Math.atan2(giver.x - last.x, giver.z - last.z); let foot = { x: giver.x, y: giver.y, z: giver.z };
    // The end post goes up beside Sailor, clear of anybody walking in from the last heart.
    for (const side of [1.9, -1.9, 2.6, -2.6]) { const x = giver.x + cos(away) * side * k, z = giver.z - sin(away) * side * k, y = floor(x, z, giver.y); if (y !== undefined && abs(y - giver.y) < .5 * k) { foot = { x, y, z }; break; } }
    post = kit.mesh('heart pole', () => undefined, root); post.position.set(foot.x, foot.y, foot.z); post.scale.set(k, .001, k); post.rotation.y = away + PI;
    const points = [...order.map(tip), new T.Vector3(foot.x, foot.y + 2.13 * k, foot.z)]; let from = 0;
    for (let i = 0; i + 1 < points.length; i++) { const line = new LightString(kit, overhead(tools, points[i]!, points[i + 1]!, .28), k, { bulb, name: 'heart bulb', hues: [0xff5d86, 0xff2f55, 0xff9dbb, 0xff7a9e] }); strings.push({ line, from }); from += .55; root.add(line.root); }
  };
  /** Sailor and Noni forget anybody else is there. */
  const together = (f: SetFrame): void => {
    const pair = ['sailor', 'noni'].map(id => puppet(id)); if (!pair[0] || !pair[1]) return; const at = pair.map(p => p!.root.getWorldPosition(new T.Vector3())) as [T.Vector3, T.Vector3]; if (at[0].distanceTo(at[1]) > 14 * k) return;
    const t = f.over, leave = t > 9; pair.forEach((p, i) => { if (leave) { p!.relax(f.dt); return; } p!.face(at[1 - i]!, f.dt, 3); const lean = smoothstep(t, 1.4, 2.4) * .09; p!.pivot.rotation.x = damp(p!.pivot.rotation.x, lean, 5, f.dt); p!.pivot.position.y = f.reducedMotion ? 0 : .1 * max(0, sin((t - 1 - i * .25) * 7)) * (t > 1 + i * .25 && t < 2.8 ? 1 : 0); });
    if (leave || t < 1.6) return; turned = 1;
    if ((beat -= f.dt) < 0) { beat = .24; const mid = at[0].clone().lerp(at[1], .5), a = Math.random() * TAU; kit.root.worldToLocal(mid); spot.position.copy(mid); spot.scale.setScalar(k); kit.loose('heart', spot, sin(a) * .3, 1.35 + .3 * Math.random(), cos(a) * .3, sin(a) * .25, .75, cos(a) * .25, { size: .1 + .1 * roll(f.time * 9), colour: Math.random() < .5 ? 0xff4d74 : 0xff9dbb, life: 1.7, drag: .5, spin: 1.4 }); }
  };
  const spot = new T.Object3D(); kit.root.add(spot);
  return { root, update(f: SetFrame): boolean {
    for (const t of f.step?.things ?? []) if (t.model === 'heart' && !hearts.includes(t)) hearts.push(t);
    if (f.ready && !hung) { hang(); if (giver) sound('wonder-music-box', giver, .8); }
    if (hung) readyFor += f.dt; if (f.over > 0) power = 1 - smoothstep(f.over, .8, 1.9);
    if (post) { const up = min(1, readyFor / .6), s = up < 1 ? 1 - Math.exp(-6 * up) * cos(up * 9) : 1, last = f.over > 0 ? 1 - smoothstep(f.over, 1.4, 2.1) : 1; post.scale.set(k * last, k * max(.001, s * last), k * last); }
    for (const { line, from } of strings) line.update(f.time, f.reducedMotion ? min(1, max(0, readyFor - .2)) : (readyFor - .4 - from) / .7, power, f.reducedMotion);
    if (f.over < 0) return true;
    if (!f.paid) return f.over < 2.2;
    together(f); return f.over < (turned ? 10 : 3);
  }, dispose(): void { for (const { line } of strings) line.dispose(); spot.removeFromParent(); } };
};
