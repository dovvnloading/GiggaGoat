import { Group, Vector3 } from 'three';
import type { MissionCue } from '../Missions';
import { hypot, max, min, sin, cos, smoothstep } from '../things/kit';
import { DanceFloor } from './DanceFloor';
import { Dancer, type Step } from './Dancer';
import { Ground, inTheWay, lay } from './Ground';
import { MirrorBall } from './MirrorBall';
import type { MakeSet, SetFrame } from './set';
import { SpeakerStack } from './SpeakerStack';

/** Two beats a second, the same as the thump. */
const BEAT = .5;
/** Vesper's dance battle: a glass floor, two speaker stacks and a mirror ball. */
export const make: MakeSet = tools => {
  const { k, kit, sound, game } = tools, home = tools.where('vesper'), at = home && tools.room(home, 3.1, 3.1, 11); if (!home || !at) return undefined;
  const root = new Group(), stage = new Group(), floor = new DanceFloor(kit), ball = new MirrorBall(kit, 2.8, 4.1), stacks = [new SpeakerStack(kit), new SpeakerStack(kit)], ground = new Ground(tools, at, 8.4), seen = new Vector3(), duck = [0, 0];
  root.name = 'Vesper’s dance battle'; lay(stage, tools, at, 2.6, Math.atan2(at.x - home.x, home.z - at.z)); root.add(stage, ball.spots); stage.add(floor.root, ball.root); ball.root.position.z = 1.15;
  stacks.forEach((s, i) => { const a = (i ? 1 : -1) * .73, r = 3.4; s.root.position.set(sin(a) * r, 0, cos(a) * r); s.root.rotation.y = a; stage.add(s.root); });
  let dancer: Dancer | undefined, hit = 0, miss = 0, last = -1, done = -1, burst = false;
  return {
    root,
    cue(cue: MissionCue): void {
      if (cue.type === 'item') { hit = 1; miss = 0; dancer?.yes(); stacks.forEach(s => s.shake()); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = .6 + 1.7 * Math.random(); kit.loose('glint', stage, sin(a) * r, .1, cos(a) * r, sin(a) * .5, 2.2 + 2 * Math.random(), cos(a) * .5, { size: .07 + .05 * Math.random(), colour: [0xffd34d, 0xff6fb5, 0x7fe0ff, 0xfff3d0][i % 4]!, life: .9 + .5 * Math.random(), gravity: 3.4 }); } }
      if (cue.type === 'miss') { miss = 1; hit = 0; dancer?.no(); dancer?.again(); sound('record-scratch', at, 1); }
    },
    update(f: SetFrame): boolean {
      const { dt } = f; ground.learn(); if (f.step) done = -1; else done = done < 0 ? 0 : done + dt;
      // A last bright chorus when the battle is won, then everything folds away.
      const away = f.over >= 0 && !f.paid ? done : max(0, done - 3.2), open = min(smoothstep(f.age, .1, 1.5), 1 - smoothstep(away, .9, 2)), tall = min(smoothstep(f.age, .7, 1.7), 1 - smoothstep(away, .3, 1.2)), hang = min(smoothstep(f.age, 1.1, 2.4), 1 - smoothstep(away, 0, 1.1));
      if (done >= 0 && away === 0) hit = max(hit, .55 + .25 * sin(f.time * 6) * (f.reducedMotion ? 0 : 1)); if (away > 0 && !burst) { burst = true; ball.burst(); sound('wonder-poof', at, .8); }
      hit = max(0, hit - dt * 1.15); miss = max(0, miss - dt * .8); const beat = f.time / BEAT, n = Math.floor(beat);
      if (n !== last) { last = n; if (tall > .9 && miss < .35 && hypot(f.player.x - at.x, f.player.z - at.z) < 16 * k) sound('toy-boombox', at, n % 4 ? .28 : .42); }
      floor.update(beat, hit, miss, open, f.reducedMotion, f.night); ball.update(dt, hang, miss, f.reducedMotion, f.night, ground, k);
      stacks.forEach((s, i) => { s.root.getWorldPosition(seen); const hide = inTheWay(seen, .75 * k, f.camera, f.player) * (hypot(seen.x - f.camera.x, seen.z - f.camera.z) < 9 * k ? 1 : .8); duck[i]! += (hide - duck[i]!) * min(1, dt * 7); s.update((beat % 1) * BEAT, 1 - .8 * miss, tall * (1 - .78 * duck[i]!), f.reducedMotion); });
      const puppet = tools.puppet('vesper'); if (puppet) { dancer ??= new Dancer(puppet); const metre = k / max(1e-3, puppet.root.getWorldScale(seen).y); if (f.step) dancer.update(dt, game.missions.currentMove as Step | undefined, beat, f.player, metre, f.reducedMotion); else if (away === 0 && f.over < 0) dancer.update(dt, undefined, beat, f.player, metre, f.reducedMotion); else dancer.rest(dt); }
      return f.over < 0 || open > .01 || tall > .01 || hang > .01 || f.over < 1.2;
    },
    dispose(): void { floor.dispose(); ball.dispose(); dancer?.release(); },
  };
};
