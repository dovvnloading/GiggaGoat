import { Group, Vector3 } from 'three';
import type { MissionCue } from '../Missions';
import { PI, abs, cos, hypot, max, min, roll, sin, smoothstep } from '../things/kit';
import { Bouquet } from './Bouquet';
import { Crowd } from './Crowd';
import { Fist } from './Fist';
import { lay } from './Ground';
import { Arm } from './Limb';
import { MicStand } from './MicStand';
import type { MakeSet, SetFrame } from './set';
import { DEEP, Theatre, WIDE } from './Theatre';

const BEAT = .5, SEATS = [-1.02, -.68, -.35, .37, .71] as const;
/** The Superfan's encore: a plank stage, a microphone, a crowd, and roses at the end. */
export const make: MakeSet = tools => {
  const { k, kit, sound } = tools, home = tools.where('boardwalk-listener'), at = home && tools.room(home, 3, 5, 13); if (!home || !at) return undefined;
  const root = new Group(), stage = new Group(), hall = new Theatre(kit), mic = new MicStand(kit), flowers = new Bouquet(kit), spot = new Vector3(), fist = new Vector3(), v = new Vector3();
  root.name = 'Superfan’s encore'; lay(stage, tools, at, 2.6, Math.atan2(home.x - at.x, at.z - home.z)); root.add(stage); stage.add(hall.root, mic.root, flowers.root); mic.root.position.set(0, .032, -1.12); stage.updateWorldMatrix(true, true);
  const crowd = new Crowd(kit, SEATS.map((a, i) => { const r = 3.5 + .5 * roll(i + 3), p = stage.localToWorld(new Vector3(sin(a) * r, 0, -cos(a) * r)); return { x: p.x, y: tools.floor(p.x, p.z, at.y) ?? p.y, z: p.z }; }), 1.45 * k); root.add(crowd.root);
  let roman: Fist | undefined, left: Arm | undefined, right: Arm | undefined, wild = .15, loud = 0, glow = 0, end = -1, quit = -1, thrown = false, shut = false, cheers = 0, next = 0;
  const singer = (f: SetFrame, over: number, bow: number): void => {
    const { mounts: { head }, player, heading } = f, near = hypot(player.x - at.x, player.z - at.z) < 2.6 * k && f.over < 0; let mouth: Vector3 | undefined, held = false;
    if (near) { head.updateWorldMatrix(true, false); if (f.isRoman) spot.setFromMatrixPosition(head.matrixWorld).add(v.set(sin(heading) * .1, -.2, -cos(heading) * .1).multiplyScalar(f.size)); else spot.set(0, -.4, .16).applyMatrix4(head.matrixWorld); mouth = mic.root.worldToLocal(spot);
      }
    if (f.isRoman && f.goat && (near || roman)) { roman ??= new Fist(f.goat); held = roman.update(f.dt, near && !!f.step && over < 0, heading, f.size, sin(f.time * 3), fist); if (held) mic.root.worldToLocal(fist); }
    mic.update(f.dt, f.time, mouth, held ? fist : undefined, bow, loud);
  };
  const fan = (f: SetFrame, beat: number, bow: number, away: number): void => {
    const puppet = tools.puppet('boardwalk-listener'); if (!puppet) return; const { pivot } = puppet; left ??= Arm.of(puppet, 'left'); right ??= Arm.of(puppet, 'right'); pivot.rotation.order = 'YXZ';
    if (away > 0) { puppet.relax(f.dt); for (const a of [left, right]) if (a) a.upper.weight = a.fore.weight = a.upper.weight * max(0, 1 - f.dt * 5); return; }
    const e = puppet.root.getWorldScale(v).y, m = k / max(1e-3, e), hop = abs(sin(beat * PI * (f.reducedMotion ? .5 : 1))); puppet.face(f.player, f.dt); pivot.position.y = hop * (.05 + .16 * wild) * m * (1 - bow); pivot.rotation.x = .8 * bow; pivot.rotation.z = .06 * sin(beat * PI) * (1 - bow);
    const y = puppet.root.rotation.y + pivot.rotation.y, s = sin(beat * PI), aim = (arm: Arm | undefined, side: number): void => { arm?.aim(v.set(cos(y) * .5 * side + sin(y) * .25, .2 + .7 * wild, -sin(y) * .5 * side + cos(y) * .25).normalize().clone(), v.set(cos(y) * (.12 * side + .35 * s), 1, -sin(y) * (.12 * side + .35 * s)).normalize().clone(), .9 * (1 - .8 * bow)); };
    aim(left, 1); aim(right, -1);
  };
  return {
    root,
    cue(cue: MissionCue): void {
      if (cue.type === 'item') { wild = min(1, .3 + .7 * cue.done / max(1, cue.goal)); loud = glow = 1; cheers = 1 + Math.ceil(3 * wild); next = 0; }
      if (cue.type === 'miss') wild = max(.1, wild - .25);
    },
    update(f: SetFrame): boolean {
      const { dt, time } = f, beat = time / BEAT; end = f.step ? -1 : end < 0 ? 0 : end + dt; if (f.over >= 0 && !f.paid) quit = quit < 0 ? 0 : quit + dt; loud = max(0, loud - dt * 1.4); glow = max(0, glow - dt * .9);
      const away = quit >= 0 ? quit : max(0, end - 8.2), up = min(smoothstep(f.age, .1, 1.7), 1 - smoothstep(away, .5, 1.6)), here = min(smoothstep(f.age, .5, 2), 1 - smoothstep(away, 0, 1.1));
      const bow = end > 3.9 ? smoothstep(end, 3.9, 4.6) * (1 - smoothstep(end, 5.2, 5.9)) : 0, close = end > 5.6 ? smoothstep(end, 5.6, 7.1) : 0, party = end >= 0 && end < 3.9 ? 1 : 0; wild = party ? 1 : wild;
      if (cheers > 0 && (next -= dt) < 0) { next = .34 + .2 * Math.random(); cheers -= 3; sound('crowd-cheer', at, .25 + .7 * wild, 1.1 - .2 * Math.random()); }
      // Roses and cups from the crowd, landing round the player's feet.
      if (end >= .25 && !thrown && quit < 0) { thrown = true; cheers = 8; flowers.go(i => { const a = SEATS[i % SEATS.length]!; return new Vector3(sin(a) * 3.6, 1.35, -cos(a) * 3.6); }, i => { const a = roll(i * 3 + 1) * PI * 2, r = .7 + .75 * roll(i * 5 + 2); return new Vector3(max(-WIDE / 2 + .2, min(WIDE / 2 - .2, sin(a) * r * 1.35)), .035, max(-DEEP / 2 + .25, min(DEEP / 2 - .35, cos(a) * r))); }); }
      if (close > .5 && !shut) { shut = true; sound('wonder-whoosh', at, .7); }
      // The painted cloth rolls up whenever it would come between the camera and the player.
      stage.worldToLocal(v.copy(f.camera)); const behind = v.z > DEEP / 2 - .3 && abs(v.x) < WIDE / 2 + 2.6 ? 1 : 0; hall.update(dt, time, up, close, behind, max(glow, party), f.reducedMotion, f.night);
      singer(f, end, bow); mic.root.visible = up > .5; mic.root.scale.setScalar(max(.01, smoothstep(up, .5, 1)));
      crowd.update(dt, beat, here, wild, bow, f.player, f.camera, k, f.reducedMotion); flowers.update(dt, away > 0 ? smoothstep(away, .1, .9) : 0); fan(f, beat, bow, away);
      return f.over < 0 || (up > .01 || here > .01);
    },
    dispose(): void { hall.dispose(); mic.dispose(); crowd.dispose(); flowers.dispose(); left?.release(); right?.release(); roman?.release(); },
  };
};
