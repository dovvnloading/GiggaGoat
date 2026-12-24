import { Group, Vector3 } from 'three';
import type { MakeSet } from './set';
import { Course } from './Course';
import { Ghost } from './Ghost';
import { WaterTable } from './WaterTable';

const { max, min, hypot } = Math;
/** Leg Day: the Jogger's own time, as a ghost to race, and cups of water halfway round. */
export const make: MakeSet = ({ kit, k, game, floor, sound }) => {
  const root = new Group(), gates = game.missions.step?.gates ?? []; if (gates.length < 2) return undefined; root.name = 'leg day';
  const course = new Course(gates, floor), ghost = new Ghost('seafront-jogger', 1.72 * k, 0x6fe3ff), table = new WaterTable(kit), stand = new Group(); root.add(ghost.root, stand); stand.add(table.root);
  // The table stands beside the line, so nobody has to go round it.
  let placed = false; const half = Math.floor((gates.length - 1) / 2) + .5; for (const [gate, side] of [[half, 1.9], [half, -1.9], [half - 1, 1.9], [half - 1, -1.9], [half + 1, 1.9], [half + 1, -1.9]] as const) { const p = course.at(course.mark(gate), side * k), y = floor(p.x, p.z, p.y); if (y === undefined || Math.abs(y - p.y) > .35 * k) continue; stand.position.set(p.x, y, p.z); stand.rotation.y = -p.yaw + Math.PI / 2; stand.scale.setScalar(k); placed = true; break; }
  const feet = new Vector3(), last = new Vector3(), v = new Vector3(); let started = false, strength = 0, share = 0, misses = 0, noise = 0, home = 0;
  return { root, update(f) {
    const { step, dt } = f, on = !!step, left = step?.left, limit = step?.limit; if (step && step.misses !== misses) { misses = step.misses; table.reset(); }
    // The ghost keeps to the time to beat exactly. Before the start it warms up at the first gate, a little to one side.
    const was = share; if (left !== undefined && limit) { share = 1 - left / limit; started = true; } else if (step) { share = 0; started = false; } else if (started) share = min(1, share + dt * .02 * (home += dt));
    const p = course.at(share, -1.15 * k), speed = dt > 0 ? max(0, share - was) * course.length / dt : 0, close = hypot(f.camera.x - p.x, f.camera.z - p.z) / k, mine = hypot(f.player.x - p.x, f.player.z - p.z) / k;
    // It never gets between the camera and the player.
    const want = on ? min(1, max(0, (close - 1.6) / 1.6)) * (mine < .9 ? .45 : 1) : 0; strength += (want - strength) * min(1, dt * 5);
    ghost.update(dt, p, p.yaw, speed, strength * .92, f.night); if (speed > 1 && strength > .3 && !f.reducedMotion && Math.random() < dt * 26) kit.loose('glint', ghost.root, (Math.random() - .5) * .4, .25 + Math.random() * .6, -.15, 0, .15, -.6, { size: .05, colour: 0x9fefff, life: .7, twinkle: 8 });
    feet.set(f.player.x, f.player.y, f.player.z); v.subVectors(feet, last).divideScalar(max(dt, .001)); if (v.length() > 40 * k) v.set(0, 0, 0); last.copy(feet); noise -= dt;
    if (placed) { stand.updateWorldMatrix(true, false); const way = v.clone().applyAxisAngle(new Vector3(0, 1, 0), -stand.rotation.y).divideScalar(k); if (table.update(dt, stand.worldToLocal(feet.clone()), way, on || f.ready) && noise < 0) { noise = .15; sound('splash', stand.position, .35, .7); sound('footstep-wood', stand.position, .4); } }
    return f.over < 1.5 || !table.gone && placed;
  }, dispose: () => ghost.dispose() };
};
