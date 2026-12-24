import * as T from 'three';
import { Gull } from './Gull';
import { Reaction } from './Reaction';
import type { MakeSet } from './set';

/** One gull comes to look at its own work, has a long think about doing it again, and leaves in a hurry when it is bleated at. */
export const make: MakeSet = tools => {
  const root = new T.Group(), { k } = tools, face = new Reaction(tools.kit), bird = new Gull(tools, 7), seen = new WeakSet<object>(), rules = tools.game.missions as { readonly bleatAt?: number }; root.add(face.root, bird.root); bird.root.visible = false;
  let things: readonly { readonly state: string; readonly position: { x: number; y: number; z: number } }[] = [], stage: 'away' | 'coming' | 'thinking' | 'leaving' = 'away', wait = 2.5, heard = rules.bleatAt ?? -99;
  const leave = (f: { player: { x: number; z: number } }): void => { const l = Math.hypot(bird.at.x - f.player.x, bird.at.z - f.player.z) || 1; stage = 'leaving'; bird.fly(new T.Vector3(bird.at.x + (bird.at.x - f.player.x) / l * 16 * k, bird.at.y + 9 * k, bird.at.z + (bird.at.z - f.player.z) / l * 16 * k), k, { pace: 7, high: 0 }); tools.sound('ambient-gull', bird.at, .8); for (let i = 0; i < 10; i++) tools.kit.loose('flake', bird.root, 0, .5, 0, (Math.random() - .5) * 2.6, 1 + Math.random(), (Math.random() - .5) * 2.6, { size: .12, colour: i % 3 ? 0xffffff : 0x9aa8b6, life: 2, gravity: 1, drag: 2, spin: 3 }); };
  return { root, update(f) {
    if (f.step) things = f.step.things; things.forEach((t, i) => { if (t.state === 'done' && !seen.has(t)) { seen.add(t); face.play(i % 3 === 2 ? 'worst' : 'bad'); } }); face.update(f); wait -= f.dt;
    const bleat = rules.bleatAt ?? -99, startled = bleat !== heard && Math.hypot(bird.at.x - f.player.x, bird.at.z - f.player.z) < 14 * k; heard = bleat;
    if (stage === 'away' && wait < 0 && f.over < 0) {
      // Beside a splat that is still there, near enough to see and not under anybody's feet.
      const left = things.filter(t => t.state !== 'done').map(t => ({ t, d: Math.hypot(t.position.x - f.player.x, t.position.z - f.player.z) })).filter(o => o.d > 2.4 * k && o.d < 16 * k).sort((a, b) => a.d - b.d)[0]?.t; wait = 1;
      if (left) { const a = Math.random() * 6.283, x = left.position.x + Math.sin(a) * 1.15 * k, z = left.position.z + Math.cos(a) * 1.15 * k, y = tools.floor(x, z, left.position.y); if (y !== undefined) { bird.at.set(x + 10 * k * Math.sin(a), y + 7 * k, z + 10 * k * Math.cos(a)); bird.fly(new T.Vector3(x, y, z), k, { pace: 6, high: 0 }); bird.root.visible = true; stage = 'coming'; } }
    }
    if (stage === 'coming' && !bird.flying) { stage = 'thinking'; wait = 14; }
    if ((stage === 'thinking' && (startled || wait < 0)) || (stage !== 'leaving' && stage !== 'away' && f.over >= 0 && !bird.flying)) leave(f);
    if (stage === 'leaving' && !bird.flying) { stage = 'away'; wait = 7; bird.root.visible = false; }
    if (bird.root.visible) bird.update(f, 'idle', f.player); return f.over < 0 || face.root.visible || (bird.root.visible && f.over < 12);
  } };
};
