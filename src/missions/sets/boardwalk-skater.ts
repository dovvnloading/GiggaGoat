import { Group, Quaternion, Vector3 } from 'three';
import type { MissionCue } from '../Missions';
import { max, min, sin, smoothstep } from '../things/kit';
import { ChalkHooves } from './ChalkHooves';
import { CountingHand } from './CountingHands';
import { inTheWay, lay } from './Ground';
import { Host } from './Host';
import type { Held } from './Limb';
import { Ramp } from './Ramp';
import type { MakeSet, SetFrame } from './set';
import { TrickName } from './TrickName';
import { WheelBurst } from './WheelBurst';

const TRICKS = [['KICK-BAA!', '#ff4f94'], ['HOOF PLANT!', '#ffb01e'], ['THE WOOLLY 360!', '#25c9b4'], ['NO-HOOFER!', '#8a5cff'], ['BLEAT GRAB!', '#ff7a24'], ['GOATED!', '#ffc21e']] as const, NONE = new Quaternion();
/** Flip school: a plywood ramp for show, a teacher who counts on big gloves and shouts out every trick, and chalk round each landing. */
export const make: MakeSet = tools => {
  const { k, kit, sound } = tools, home = tools.where('boardwalk-skater'); if (!home) return undefined; const at = tools.room(home, 1.45, 2.4, 9), root = new Group(), pad = new Group(), ramp = at && new Ramp(kit), chalk = new ChalkHooves(tools), name = new TrickName(), burst = new WheelBurst(kit), host = Host.when(tools, 'boardwalk-skater'), over = new Vector3();
  root.name = 'Flip school'; if (at && ramp) { lay(pad, tools, at, 1.2, Math.atan2(at.x - home.x, home.z - at.z) + .5); pad.add(ramp.root); root.add(pad); } root.add(chalk.root, name.root, burst.root);
  const gloves: Array<{ held: Held; hand: CountingHand }> = []; let count = 0, since = 9, quit = 0, duck = 0, heading = 0, size = 1, roman = false;
  return {
    root,
    cue(cue: MissionCue): void {
      if (cue.type !== 'item') return; count = cue.done; since = 0; const [text, hue] = TRICKS[(cue.done - 1) % TRICKS.length]!; name.shout(text, hue); sound('rhino-kid', home, 1, .8 + .08 * cue.done); chalk.add(cue.position, heading, size, roman);
      if (cue.done >= cue.goal) { lay(burst.root, tools, cue.position, .6, heading); burst.go(); sound('wonder-boom', cue.position, .55, 1.5); }
    },
    update(f: SetFrame): boolean {
      const { dt, time, player } = f; ({ heading, size } = f); roman = f.isRoman; since += dt; quit = f.over >= 0 ? quit + dt : 0;
      if (at && ramp) { duck += (inTheWay(at, 1.1 * k, f.camera, player) - duck) * min(1, dt * 7); ramp.update(min(smoothstep(f.age, .1, .9), 1 - smoothstep(quit, .1, .9)) * (1 - .82 * duck)); }
      chalk.update(dt, smoothstep(quit, 0, 1.4)); burst.update(dt); const who = host(), show = f.over < 0 ? smoothstep(since, .05, .25) * (1 - smoothstep(since, 2.9, 3.25)) : 0;
      if (who) {
        if (!gloves.length) for (const side of [1, -1] as const) { const held = who.give(side > 0 ? 'right' : 'left', new Vector3(0, -.01, 0)); if (held) { const hand = new CountingHand(kit, side); held.root.add(hand.root); gloves.push({ held, hand }); } }
        if (f.over >= 0) who.rest(dt); else { const wild = count >= 6 ? 1 : .45; who.watch(player, dt); who.hop(time, show * .2 * wild + (f.step ? .02 : 0), f.reducedMotion ? .8 : 1.5); who.lean(-.05 * show, .05 * show * sin(time * 9));
          const two = count > 5; who.arm('right', show > 0 ? [-1, .3, .25] : [0, -1, 0], show > 0 ? [-.62, 1, .3] : [0, -1, 0], show); who.arm('left', two ? [1, .3, .25] : [.6, -.65, .3], two ? [.62, 1, .3] : [-.5, -.35, .7], show); }
        gloves.forEach(({ held, hand }, i) => { const n = i ? max(0, count - 5) : min(5, count), on = i && !n ? 0 : show; held.root.visible = on > .02; held.size = 2 * k * max(.001, on); who.face(held, NONE); hand.update(dt, since > .3 ? n : 0); });
        who.puppet.root.getWorldPosition(over); over.y += 2.75 * k;
      } else over.set(home.x, home.y + 2.75 * k, home.z);
      name.update(dt, over, f.camera, 2.3 * k, f.reducedMotion); return f.over < 0 || quit < 1.5;
    },
    dispose(): void { ramp?.dispose(); chalk.dispose(); name.dispose(); host()?.release(); },
  };
};
