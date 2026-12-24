import * as T from 'three';
import type { GiverId } from '../catalogue';
import { LEMON_SLOPES, lemonBody } from '../things/shopping';
import { slice } from '../things/table';
import { PI, TAU, ink, mix, sin, smoothstep, type Kit } from '../things/kit';
import { Bearer } from './Bearer';
import { Diner, type Meal } from './Diner';
import { LemonadeStand } from './LemonadeStand';
import { Service } from './served';
import type { MakeSet } from './set';
import { Sour } from './Sour';
import { tend, untend } from './tended';

const SIPS = 3;
/** One paper-strawed cup that goes down sip by sip. */
function cup(kit: Kit): Meal {
  const root = new T.Group(), seat = new T.Group(), white = ink(0xf6fbff); root.add(seat); seat.scale.setScalar(.95); seat.position.y = -.1;
  const drink = kit.mesh('cup of lemonade', c => c.turned([[0, 0], [.05, 0], [.0655, .165], [.064, .168], [0, .168]], (_, __, p) => mix(ink(0xffe25a), ink(0xfff3b0), p.y * 5), 'icing', 40), seat); drink.position.y = .01;
  kit.mesh('cup trimmings', c => { c.cord([[.02, .02, -.02], [-.02, .2, .01], [-.05, .3, .05]], .009, (_, a, p) => mix(white, ink(0xe8385a), smoothstep(sin(p.y * 150 + a), -.2, .2)), 'matte', { rings: 60 }); c.place([.066, .185, 0], [0, PI / 2 + .3, 0]); slice(c, .042); c.place(); }, seat);
  kit.glass('big sample cup', 0xffffff, .09, c => c.turned([[0, 0], [.052, 0], [.0725, .21], [.0765, .213], [.0725, .205], [.05, .006], [0, .006]], white, 'gloss', 48), seat);
  return { root, style: 'hand', bites: SIPS, show(n, since) { const left = 1 - (n - 1 + Math.min(1, since / .4)) / SIPS * (n ? 1 : 0); drink.scale.y = Math.max(.02, left); drink.visible = left > .04; } };
}
/** When Life Drops You Lemons: the stand, a jug that fills with every lemon brought back, and two customers who had no idea how sharp it would be. */
export const make: MakeSet = tools => {
  const { kit, k, room, where, job } = tools, root = new T.Group(), kid = where('bell-collar-kitten'), lemons = tools.game.missions.step?.things.map(t => t.position) ?? [], stand = new LemonadeStand(kit), me = tools.game.goat.torso.translation(), at = kid && room(kid, 1.25, 2.7, 8, [...lemons, me]);
  root.name = 'lemonade'; const spot = new T.Group(); if (at && kid) { spot.position.set(at.x, at.y, at.z); spot.rotation.y = Math.atan2(at.x - me.x, at.z - me.z); spot.scale.setScalar(k); spot.add(stand.root); root.add(spot); }
  const gather = job.steps.find(s => s.kind === 'deliver'), diners = (gather?.kind === 'deliver' ? gather.to : [] as readonly GiverId[]).map(id => ({ it: new Diner(tools, id, cup(kit), { crumbs: 0xfff0a0, snout: .24 }), t: 0, sour: undefined as Sour | undefined, over: false })), service = new Service(diners.map(d => d.it)), bearer = new Bearer('both'); for (const d of diners) root.add(d.it.root);
  // Spilled lemons roll downhill, whichever way that is here.
  for (const [i, t] of (tools.game.missions.step?.things ?? []).entries()) { const p = t.position, h = (x: number, z: number): number => tools.floor(p.x + x * k, p.z + z * k, p.y) ?? p.y, dx = h(-1, 0) - h(1, 0), dz = h(0, -1) - h(0, 1); if (Math.hypot(dx, dz) > .02 * k) { t.yaw = Math.atan2(dx, -dz); LEMON_SLOPES.set(i, (h(-1.5 * Math.sin(t.yaw), 1.5 * Math.cos(t.yaw)) - p.y) / 1.5 / k); } }
  if (at) tend(kit, 'lemon');
  const flying: Array<{ node: T.Object3D; from: T.Vector3; t: number }> = [], jug = new T.Vector3(); let full = 0;
  return { root,
    cue(cue) { if (!at || cue.type !== 'item' || cue.model !== 'lemon' || full >= 1) return; const node = kit.mesh('lemon', lemonBody, root); flying.push({ node, from: new T.Vector3(cue.position.x, cue.position.y + 1.1 * k, cue.position.z), t: 0 }); },
    update(f) {
      const { step } = f; if (step?.objective.kind === 'gather') full = step.done / Math.max(1, step.goal); else if (step) full = 1 - .16 * step.done; else full = .68; bearer.update(f, step?.things);
      let busy = service.update(f); if (at) { if (stand.update(f.dt, f.time, Math.max(0, full - flying.length / 8), f.over < 1)) busy = true; }
      // Each lemon goes straight to the jug, in a high arc.
      for (let i = flying.length - 1; i >= 0; i--) { const l = flying[i]!; l.t += f.dt / .85; jug.set(-.4, 1.35, -.16); spot.localToWorld(jug); const t = Math.min(1, l.t); l.node.position.lerpVectors(l.from, jug, t); l.node.position.y += sin(t * PI) * 1.9 * k; l.node.rotation.set(t * 9, t * 5, 0); l.node.scale.setScalar(k * (.95 - .55 * t)); if (t >= 1) { l.node.removeFromParent(); flying.splice(i, 1); stand.plop(); tools.sound('splash', jug, .2, .5); } }
      for (const d of diners) {
        if (!d.it.served || d.over) continue; d.t += f.dt; const t = d.t - (d.it.length - 1.8), p = tools.puppet(d.it.id); if (t < 0 || !p) { busy = true; continue; }
        if (!d.sour) { d.sour = new Sour(p); const m = p.bone(/^head$/i)?.getWorldPosition(new T.Vector3()) ?? p.root.getWorldPosition(new T.Vector3()); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; tools.glints.emit({ x: m.x, y: m.y + .25 * k, z: m.z, vx: Math.cos(a) * 1.7 * k, vy: (.9 + sin(a * 3) * .5) * k, vz: sin(a) * 1.7 * k, life: .8, size: .07 * k, colour: i % 2 ? 0xffe23a : 0xc8f06a, gravity: 1.5 * k, drag: 1.6, twinkle: f.reducedMotion ? 0 : 9 }); } }
        d.sour.update(t, f.reducedMotion); if (t > Sour.LONG) { d.sour.release(); d.sour = undefined; d.over = true; } else busy = true;
      }
      return f.over < 0 || busy;
    }, dispose() { if (at) untend(kit, 'lemon'); LEMON_SLOPES.clear(); stand.dispose(); for (const d of diners) d.sour?.release(); } };
};
