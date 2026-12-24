import { Group, Quaternion, Euler, Vector3 } from 'three';
import type { MissionCue } from '../Missions';
import { max, min, sin, smoothstep } from '../things/kit';
import { AirRing, airGoal } from './AirRing';
import { Ears } from './Ears';
import { belowSomethingHigh, lay } from './Ground';
import { pitch } from './Awning';
import { Host } from './Host';
import type { Held } from './Limb';
import { FlightLog, landingBat } from './PilotKit';
import { Runway } from './Runway';
import type { MakeSet, SetFrame } from './set';
import { WindStreaks } from './WindStreaks';

const BOARD = new Quaternion().setFromEuler(new Euler(-.5, .25, .06)), PENCIL = 2.4;
/** The Harbour Pilot's test flights: a runway under something worth jumping off, landing bats, a cockpit dial round the player, and a form to fill in. */
export const make: MakeSet = tools => {
  const { k, kit, sound, game, job } = tools, home = tools.where('harbor-pilot'), at = home && belowSomethingHigh(tools, home, 2.7), root = new Group(), pad = new Group(), goal = job.steps.find(s => s.kind === 'airtime'), ring = new AirRing(kit, airGoal(job), 'dial'), wind = new WindStreaks(7), host = Host.when(tools, 'harbor-pilot');
  root.name = 'Harbour Pilot’s test flights'; root.add(ring.root, wind.root); const bed = pitch(tools, root, home); const strip = at && new Runway(kit); if (at && home && strip) { lay(pad, tools, at, 2.4, Math.atan2(at.x - home.x, home.z - at.z)); pad.add(strip.root); root.add(pad); }
  const middle = new Vector3(), points = Array.from({ length: 7 }, () => new Vector3()), before = new Vector3(), log = new FlightLog(kit, goal && 'count' in goal ? goal.count : 3); let bats: Array<Held | undefined> = [], board: Held | undefined, ears: Ears | undefined, wrote = 9, quit = 0, fall = 0, called = false;
  return {
    root,
    cue(cue: MissionCue): void { if (cue.type === 'item') { wrote = 0; log.mark(cue.done); } },
    update(f: SetFrame): boolean {
      const { dt, time, player, size, heading } = f, thrown = bed(time, min(smoothstep(f.age, .1, .9), 1 - smoothstep(quit, 0, .9)), f.reducedMotion), flying = !game.goat.locomotion.grounded && !thrown, on = flying && !!f.step; middle.set(player.x, player.y + .82 * size, player.z); quit = f.over >= 0 ? quit + dt : 0; wrote += dt;
      if (dt > 0) fall += ((player.y - before.y) / dt / (6 * k) - fall) * min(1, dt * 10); before.set(player.x, player.y, player.z);
      const news = ring.update(dt, time, flying, !!f.step, middle, f.camera, size, f.reducedMotion); if (news === 'gold') sound('wonder-handbell', middle, .8); if (news === 'down') { sound('gig-success', player, .5); for (let i = 0; i < 14; i++) { const a = i * .449; kit.puff(root, player.x + sin(a) * .4 * size, player.y + .1, player.z + Math.cos(a) * .4 * size, sin(a) * 2 * k, .4 * k, Math.cos(a) * 2 * k, { size: .3 * size, grow: 2.6, life: .8, alpha: .4 }); } }
      if (on && ring.root.visible && !called) { called = true; sound('ambient-wind', middle, .7); } if (!flying) called = false;
      // Wisps from horns, shoulders and hooves; from hands, shoulders and shoes on Roman.
      const s = Math.cos(heading), c = Math.sin(heading); points.forEach((p, i) => { const side = [-.34, .34, -.2, .2, 0, -.26, .26][i]! * size, y = (f.isRoman ? [.8, .8, .12, .12, 1.72, 1.35, 1.35] : [1.5, 1.5, .15, .15, 1.0, .2, .2])[i]! * size, back = (f.isRoman ? [0, 0, 0, 0, 0, 0, 0] : [.45, .45, .4, .4, -.5, -.35, -.35])[i]! * size; p.set(player.x + s * side + c * back, player.y + y, player.z + c * side - s * back); });
      wind.update(dt, time, on && ring.root.visible, points, f.camera, size, f.night);
      if (!f.isRoman && f.goat) { ears ??= new Ears(f.goat); ears.update(dt, time, on, heading, fall, f.reducedMotion); }
      const out = min(smoothstep(f.age, .2, 2), 1 - smoothstep(quit, 0, 1.4)); strip?.update(time, out, f.reducedMotion); log.update(dt);
      const who = host(); if (who) {
        if (!bats.length) bats = (['left', 'right'] as const).map(w => { const h = who.give(w); h?.root.add(landingBat(kit)); return h; }); if (!board) { board = who.give('left', new Vector3(0, .1, 0)); board?.root.add(log.root); }
        const page = f.over < 0 ? smoothstep(wrote, 0, .3) * (1 - smoothstep(wrote, PENCIL, PENCIL + .35)) : 0, wave = f.over < 0 ? 1 - page : 0, slow = f.reducedMotion ? .5 : 1; if (f.over >= 0) who.rest(dt); else {
          who.watch(player, dt); who.lean(.14 * page, on ? .05 * sin(time * 5 * slow) : 0); who.hop(time, on ? .06 : 0, 1.4);
          if (page > .5) { who.arm('left', [.25, -.75, .6], [-.45, .1, 1]); who.arm('right', [-.35, -.8, .5], [.5, .22 + .05 * sin(time * 16), .95]); }
          else if (on) { const w = .5 + .5 * sin(time * 7 * slow); who.arm('left', [.85, .25 + .6 * w, .15], [.75 - .95 * w, .35 + .75 * w, .2]); who.arm('right', [-.85, .25 + .6 * w, .15], [-.75 + .95 * w, .35 + .75 * w, .2]); }
          // Come in, come in: bats sweep up towards the shoulders.
          else if (f.step) { const w = .5 + .5 * sin(time * 2.6); who.arm('left', [.6, -.6, .35], [.45, .95 * w, .9 - .7 * w]); who.arm('right', [-.6, -.6, .35], [-.45, .95 * w, .9 - .7 * w]); }
          else for (const w of ['left', 'right'] as const) who.arm(w, [w === 'left' ? .4 : -.4, .9, .1], [w === 'left' ? .2 : -.2, 1, .1]);
        }
        bats.forEach((h, i) => { if (!h) return; h.size = 1.25 * k * max(.001, wave); h.root.visible = wave > .02; who.along(h, i ? 'right' : 'left'); }); if (board) { board.root.visible = page > .02; board.size = 1.5 * k * max(.001, page); who.face(board, BOARD); }
      }
      return f.over < 0 || out > .01 || quit < .8;
    },
    dispose(): void { ring.dispose(); wind.dispose(); strip?.dispose(); ears?.release(); host()?.release(); },
  };
};
