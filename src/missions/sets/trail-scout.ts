import { Euler, Group, Quaternion, Vector3 } from 'three';
import type { MakeSet } from './set';
import { Clipboard } from './Clipboard';
import { Course } from './Course';
import { Arm, type Held } from './Limb';
import { DuckRope, LogHurdle } from './Obstacles';

const { sin, abs, max, min, PI } = Math;
/** Top Goat Badge: logs to jump and a rope to duck, and a Scout who marks everything down. */
export const make: MakeSet = ({ kit, k, game, floor, puppet, sound, paper }) => {
  const root = new Group(), gates = game.missions.step?.gates ?? []; if (gates.length < 3) return undefined; root.name = 'scout trail';
  const course = new Course(gates, floor), board = new Clipboard(kit, gates.length), things: Array<{ it: LogHurdle | DuckRope; node: Group; gate: number }> = [], feet = new Vector3(), last = new Vector3(), v = new Vector3(), high = new Vector3(0, 1, 0);
  // One between each pair of gates, and never a wall: two metres of log with open ground on both sides.
  const order = ['log', 'log', 'rope', 'log', 'rope', 'log', 'log'] as const;
  for (let i = 0; i + 1 < gates.length; i++) { const p = course.at(course.mark(i + .5)), y = floor(p.x, p.z, p.y); if (y === undefined || Math.hypot(gates[i]!.position.x - gates[i + 1]!.position.x, gates[i]!.position.z - gates[i + 1]!.position.z) < 5.5 * k) continue; const it = order[i % order.length] === 'log' ? new LogHurdle(kit, i) : new DuckRope(kit), node = new Group(); node.position.set(p.x, y, p.z); node.rotation.y = -p.yaw; node.scale.setScalar(k); node.add(it.root); root.add(node); things.push({ it, node, gate: i }); }
  let ticks = 0, misses = 0, tick = 9, joy = 0, party = 0, keep = 0, arm: Arm | undefined, right: Arm | undefined, held: Held | undefined; const q = new Quaternion(), tilt = new Quaternion(), page = new Euler(), way = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyQuaternion(q);
  return { root, update(f) {
    const { step, dt } = f, on = f.over < 0; if (step && step.misses !== misses) { misses = step.misses; ticks = 0; for (const t of things) t.it.reset(); }
    feet.set(f.player.x, f.player.y, f.player.z); v.subVectors(feet, last).divideScalar(max(dt, .001)); if (v.length() > 40 * k) v.set(0, 0, 0); last.copy(feet); let stood = false;
    for (const { it, node, gate } of things) { node.updateWorldMatrix(true, false); const up = !!step && gate > step.done - 3 && gate < step.done + 2, hit = it.update({ dt, time: f.time, up }, node.worldToLocal(feet.clone()), v.clone().applyAxisAngle(high, -node.rotation.y).divideScalar(k), !!step); if (hit) sound(hit, node.position, .5); stood ||= !it.gone; }
    const done = f.ready || f.paid ? gates.length : step?.done ?? 0; if (done > ticks) tick = 0; ticks = done; tick += dt;
    const scout = puppet('trail-scout'); if (scout) {
      arm ??= Arm.of(scout, 'left'); right ??= Arm.of(scout, 'right'); if (arm && !held) { held = arm.give(new Vector3(.02, .1, -.085)); held.root.add(board.root); } board.update(ticks, tick);
      const { pivot } = scout, glad = f.ready || f.paid && f.over < 5; joy += ((glad ? 1 : 0) - joy) * min(1, dt * 6);
      if (on || f.over < 5) { if (step || glad) scout.face(f.player, dt); } else scout.relax(dt);
      // Jumps for joy in bursts, with a breath in between.
      const beat = f.age * 1.9 % 4, hop = beat < 3 ? abs(sin(beat * PI)) : 0, nod = tick < .5 ? sin(tick / .5 * PI) : 0, own = pivot.parent!.scale.y || 1;
      pivot.position.y = joy * hop * .42 * k / own; pivot.scale.set(1 - .05 * joy * (hop - .4), 1 + .07 * joy * (hop - .4), 1 - .05 * joy * (hop - .4)); pivot.rotation.x = .1 * nod; pivot.rotation.z = joy * .09 * sin(f.age * 6);
      // The board is held out in front, so the ticks can be read. The other hand draws each one, and both fly up at the end.
      keep += ((on || f.over < 4 ? 1 : 0) - keep) * min(1, dt * 5); pivot.getWorldQuaternion(q); const draw = max(0, sin(min(1, tick / .7) * PI)), wave = .25 * sin(f.age * 11) * joy;
      arm?.aim(way(.35, -.85 + 1.55 * joy, .3), way(-.12 + .3 * joy + wave, -.12 + 1.45 * joy, .95 - .8 * joy), keep); right?.aim(way(-.3, -.8 + 1.6 * joy, .4), way(.75 - .95 * joy + wave, .12 + .9 * joy + .08 * sin(tick * 40) * draw, .8 - .7 * joy), max(draw, joy) * keep);
      if (held) { held.size = 1.15 * k * max(.001, keep); held.turn.copy(q).multiply(tilt.setFromEuler(page.set(-.55 * (1 - joy), PI - .12, .06 + wave * .5))); }
      if (glad && (party -= dt) < 0) { party = f.reducedMotion ? 1.6 : .7; const p = scout.root.getWorldPosition(new Vector3()); for (let i = 0; i < 12; i++) paper.emit({ x: p.x, y: p.y + 1.7 * k, z: p.z, vx: (Math.random() - .5) * 3 * k, vy: (2 + Math.random() * 2) * k, vz: (Math.random() - .5) * 3 * k, life: 1.8, size: .07 * k, colour: [0x8fd05a, 0xffc93a, 0xfff4dc, 0xe8553a][i % 4]!, gravity: 3.5 * k, drag: 1.4, spin: 8 }); }
    }
    return f.over < 6 || stood;
  }, dispose: () => { arm?.release(); right?.release(); held?.release(); } };
};
