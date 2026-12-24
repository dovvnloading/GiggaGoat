import { Object3D } from 'three';
import { Stepper } from '../trails/steps';
import type { MakeSet } from './set';
import { WetGround } from './Wet';

const { cos, sin, random, PI, hypot } = Math;
/** Dry Run: every gate stands in a puddle, so the whole course feels like a paddle. Feet splash in it and stay wet for a while. */
export const make: MakeSet = ({ kit, k, floor, sound, game }) => {
  const wet = new WetGround(floor), steps = new Stepper(), at = new Object3D(); let soaked = 0, was = 0, quiet = 0; wet.root.name = 'dry run'; wet.root.add(at);
  const splash = (x: number, y: number, z: number, size: number, vx = 0, vz = 0): void => {
    at.position.set(x, y, z); at.scale.setScalar(k); const n = Math.round(9 + 26 * size);
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + random() * .5, v = (.7 + random() * 1.5) * (.5 + size); kit.loose('crumb', at, cos(a) * .12, .04, sin(a) * .12, cos(a) * v + vx * .3, (1.5 + random() * 2.3) * (.45 + size * .75), sin(a) * v + vz * .3, { size: .035 + .05 * random() * (.6 + size), colour: i % 4 ? 0xbfe8f4 : 0xffffff, life: .75, gravity: 9.5, drag: .4 }); }
    for (let i = 0; i < 3 + 7 * size; i++) { const a = random() * PI * 2; kit.puff(at, cos(a) * .15, .08, sin(a) * .15, cos(a) * (.6 + size), .6 + size * random(), sin(a) * (.6 + size), { size: .12 + .12 * size, grow: 2.4, life: .5, alpha: .5, colour: 0xe8f7fc }); }
  };
  return { root: wet.root, update(f) {
    const { step } = f, done = step?.done ?? was, gates = step?.gates ?? [], { feet, vx, vz } = steps.motion;
    // The one just run through stays wet until the next is reached.
    wet.keep(gates.map((g, id) => ({ id, position: g.position, yaw: g.yaw })).filter(g => g.id >= done - 1 && g.id < done + 2), k);
    if (step && done > was) { splash(f.player.x, f.player.y, f.player.z, 1, vx, vz); wet.touch(feet.x, feet.z); wet.touch(gates[done - 1]!.position.x, gates[done - 1]!.position.z); soaked = 6 * k; } was = done; quiet -= f.dt;
    steps.update(f.player, f.heading, f.size, game.goat.locomotion.grounded && !game.travel.active, f.isRoman ? 'boot' : 'hoof', f.dt, s => {
      if (wet.touch(s.x, s.z)) { soaked = 6 * k; splash(s.x, s.y, s.z, Math.min(.35, s.speed * .04), vx, vz); if (quiet < 0) { quiet = .3; sound('splash', s, .16, .5); } }
      else if (soaked > 0) { wet.print(f.isRoman ? 'boot' : 'hoof', s.x, floor(s.x, s.z, s.y) ?? s.y, s.z, s.yaw + s.side * .06, s.size); soaked -= hypot(vx, vz) * .08; if (random() < .5) splash(s.x, s.y, s.z, .02); }
    });
    return wet.update(f.dt, f.night) || f.over < 7;
  }, dispose: () => wet.dispose() };
};
