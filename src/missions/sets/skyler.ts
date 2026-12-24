import { Group, Quaternion, Vector3 } from 'three';
import type { MissionCue } from '../Missions';
import { sin, smoothstep } from '../things/kit';
import { AirRing, airGoal } from './AirRing';
import { pitch } from './Awning';
import { Host } from './Host';
import type { Held } from './Limb';
import { Notes } from './Notes';
import { scoreCard } from './ScoreCard';
import type { MakeSet, SetFrame } from './set';

const SCORES = [7, 8, 9, 10] as const, TILT = new Quaternion();
/** Skyler's hang time: a ring that counts the seconds in the air, notes that float along, and a judge with score cards. */
export const make: MakeSet = tools => {
  const { k, kit, sound, game, job } = tools, root = new Group(), ring = new AirRing(kit, airGoal(job), 'gold'), notes = new Notes(kit), host = Host.when(tools, 'skyler'), middle = new Vector3();
  root.name = 'Skyler’s hang time'; root.add(ring.root, notes.root); const bed = pitch(tools, root, tools.where('skyler')); const cards: Array<Held | undefined> = []; let shown = 9, score = -1, sang = false, drums = 0, wait = 0, quit = 0;
  return {
    root,
    cue(cue: MissionCue): void { if (cue.type === 'item') { score = Math.min(SCORES.length, cue.done) - 1; shown = 0; } },
    update(f: SetFrame): boolean {
      const { dt, time, player } = f, out = Math.min(smoothstep(f.age, .1, .9), 1 - smoothstep(quit, 0, .9)), thrown = bed(time, out, f.reducedMotion), flying = !game.goat.locomotion.grounded && !thrown; middle.set(player.x, player.y + .82 * f.size, player.z); quit = f.over >= 0 ? quit + dt : 0; shown += dt;
      const news = ring.update(dt, time, flying, !!f.step, middle, f.camera, f.size, f.reducedMotion), floating = flying && !!f.step && ring.root.visible;
      // Soft tines while floating; the drums come in with the landing.
      if (floating && !sang) { sang = true; sound('wonder-music-box', middle, .5); } if (!flying) sang = false;
      if (news === 'gold') { sound('wonder-sparkle', middle, .9); for (let i = 0; i < 18; i++) { const a = i * .349; tools.glints.emit({ x: middle.x + sin(a) * 1.1 * f.size, y: middle.y, z: middle.z + Math.cos(a) * 1.1 * f.size, vx: sin(a) * 1.6 * k, vy: .8 * k, vz: Math.cos(a) * 1.6 * k, life: .8, size: .09 * k, colour: i % 3 ? 0xffd34d : 0xffffff, gravity: 2.4 * k, twinkle: f.reducedMotion ? 0 : 12 }); } }
      if (news === 'down') { drums = 4; wait = 0; notes.scatter(middle, f.size); } if (drums > 0 && (wait -= dt) <= 0) { sound('toy-boombox', player, drums === 1 ? 1 : .7, drums === 1 ? 1 : 1.25); drums--; wait = .17; }
      notes.update(dt, time, floating, middle, f.camera, f.size);
      const who = host(); if (who) {
        SCORES.forEach((s, i) => { if (!cards[i]) { const h = who.give('right', new Vector3(-.033, -.01, -.016)); if (h) { h.root.add(scoreCard(kit, s)); h.root.visible = false; cards[i] = h; } } });
        const up = f.over < 0 ? smoothstep(shown, 0, .22) * (1 - smoothstep(shown, 2.9, 3.3)) : 0, look = floating ? 1 : 0; if (f.over >= 0) who.rest(dt); else { who.watch(player, dt); who.hop(time, up * .14, .9); who.lean(look * -.1 + up * -.04, up * .05 * sin(time * 6)); }
        // The card goes up in the right hand; the left punches the air for a ten.
        if (up > 0) { who.arm('right', [-.62, .55, .4], [-.1, 1, .3], up); who.arm('left', score === 3 ? [.4, .8, .2] : [.7, -.6, .3], score === 3 ? [.1, 1, .1] : [-.4, -.5, .7], up); } else if (f.over < 0) for (const s of ['left', 'right'] as const) who.arm(s, [0, -1, 0], [0, -1, 0], 0);
        cards.forEach((h, i) => { if (!h) return; h.root.visible = i === score && up > .02; h.size = 2.3 * k * up; TILT.setFromAxisAngle(AXIS, .12 * sin(time * 5)); who.face(h, TILT); });
      }
      return f.over < 0 || quit < 1;
    },
    dispose(): void { ring.dispose(); host()?.release(); },
  };
};
const AXIS = new Vector3(0, 0, 1);
