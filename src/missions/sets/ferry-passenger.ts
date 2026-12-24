import * as T from 'three';
import { noise, type Clay } from '../Clay';
import { suitcase } from '../things/finds';
import { PI, TAU, abs, clamp, cos, ink, max, min, mix, roll, rough, sin, smoothstep, type ThingFrame, type ThingView } from '../things/kit';
import { Drips } from './Drips';
import type { MakeSet, SetFrame } from './set';

const brass = ink(0xdcae48), old = ink(0x9a6c24), red = ink(0x8e1f33), wine = ink(0x541021), dark = ink(0x202227), DECK = .3;
/** A hotel luggage trolley: a birdcage of brass tube over a red carpet, on four fat casters. */
function trolley(c: Clay): void {
  const metal = (_: number, __: number, p: T.Vector3): T.Color => mix(brass, old, .7 * smoothstep(noise(p.x * 7, p.y * 7, p.z * 7), .55, .85));
  c.block([0, DECK - .045, 0], [2.02, .07, .86], .034, p => metal(0, 0, p), 'brass', { steps: 3, fill: [16, 1, 6] });
  c.block([0, DECK - .006, 0], [1.9, .026, .75], .012, p => mix(red, wine, .25 + .6 * rough(p, 30)), 'wool', { steps: 2, fill: [30, 1, 12] });
  for (const s of [-1, 1]) { c.block([0, DECK + .007, s * .3], [1.78, .004, .02], .0015, brass, 'satin', { steps: 1 }); c.block([s * .88, DECK + .007, 0], [.02, .004, .62], .0015, brass, 'satin', { steps: 1 }); }
  // Four posts that bend over and meet under a ball.
  for (const x of [-1, 1]) for (const z of [-1, 1]) { c.cord([[x * .93, DECK - .02, z * .36], [x * .93, 1.2, z * .36], [x * .92, 1.85, z * .355], [x * .78, 2.18, z * .28], [x * .42, 2.32, z * .13], [0, 2.35, 0]], .026, metal, 'brass', { rings: 44, sides: 14 }); c.place([x * .93, DECK - .012, z * .36]).turned([[0, 0], [.056, 0], [.058, .014], [.036, .03], [.034, .06], [.027, .066]], brass, 'brass', 28).place(); }
  c.place([0, 2.33, 0]).turned([[0, -.04], [.055, -.03], [.06, .02], [.034, .05], [.03, .075], [.06, .11], [.066, .15], [.045, .19], [0, .205]], brass, 'brass', 40).place(); c.cord([[-.93, 1.62, .355], [0, 1.62, .358], [.93, 1.62, .355]], .021, metal, 'brass', { rings: 12, sides: 16 });
  for (const x of [-1, 1]) c.cord([[x * .93, 1.05, -.36], [x * .99, 1.05, -.18], [x * 1, 1.05, 0], [x * .99, 1.05, .18], [x * .93, 1.05, .36]], .021, metal, 'brass', { rings: 24, sides: 16 });
  // Rubber bumpers and a brass plate with a crown of dots.
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.place([x * .99, DECK - .045, z * .41]).turned([[0, -.045], [.045, -.045], [.055, -.03], [.055, .03], [.045, .045], [0, .045]], dark, 'rubber', 28).place();
  c.block([0, DECK - .045, -.437], [.34, .05, .012], .005, ink(0xf6e2a8), 'brass', { steps: 2 }); for (let i = -4; i <= 4; i++) c.ball([i * .032, DECK - .045, -.4445], [.007, .009, .004], old, 'brass', 8);
}
/** One caster, hanging from the origin and trailing towards +z. */
function caster(c: Clay): void {
  c.turned([[0, 0], [.05, 0], [.052, -.012], [.03, -.024], [0, -.024]], ink(0xc4cad2), 'chrome', 28); for (const s of [-1, 1]) c.cord([[s * .02, -.02, .005], [s * .036, -.05, .02], [s * .036, -.1, .045], [s * .036, -.13, .05]], .01, ink(0xc4cad2), 'chrome', { sides: 10 });
  c.place([0, -.13, .05], [0, 0, PI / 2]).turned([[0, -.024], [.03, -.026], [.036, -.02], [.05, -.024], [.077, -.022], [.084, -.01], [.084, .01], [.077, .022], [.05, .024], [.036, .02], [.03, .026], [0, .024]], (_, __, p) => Math.hypot(p.x, p.z) > .049 ? mix(dark, ink(0x4a4c52), .5 * rough(p, 40)) : brass, 'rubber', 44, 3).place();
}
/** How tall each case stands, so they can be stacked, and how it likes to lie. */
const TALL = [.56, .31, .47, .38, .42, .5], TURN = [0, PI / 2 + .06, -.05, .3, .04, -.08], CALM: Pick<ThingFrame, 'state' | 'speed' | 'energy' | 'over' | 'done' | 'goal' | 'clock' | 'roman' | 'turn'> = { state: 'idle', speed: 0, energy: 0, over: false, done: 0, goal: 0, clock: 1, roman: false, turn: 0 };

/** Six cases come back from the sea one by one and pile up on a trolley beside the Tourist. */
export const make: MakeSet = ({ kit, k, job, where, room, sound, puppet }) => {
  const giver = job.giver && where(job.giver); if (!giver || !job.giver) return undefined;
  const spot = room(giver, 1.15, 1.9, 5); if (!spot) return undefined;
  const root = new T.Group(), rig = new T.Group(), sway = new T.Group(), id = job.giver, away = Math.atan2(spot.x - giver.x, -(spot.z - giver.z)); root.name = 'luggage trolley'; root.add(rig); rig.add(sway); rig.position.set(spot.x, spot.y, spot.z); rig.rotation.y = -(away + PI / 2);
  // Its long side shows to whoever comes to talk.
  if (cos(rig.rotation.y) < 0) rig.rotation.y += PI;
  kit.mesh('luggage trolley', trolley, sway); const wheels = [-1, 1].flatMap(x => [-1, 1].map(z => { const m = kit.mesh('luggage caster', caster, rig); m.position.set(x * .84, DECK - .075, z * .33); m.rotation.y = roll(x + z * 3 + 9) * TAU; return m; })); void wheels;
  const pile: Array<{ view: ThingView; hold: T.Group; age: number; y: number; n: number }> = [], top = [DECK, DECK], seen = new Set<string>(), here = new T.Vector3(); let jolt = 0, hush = 1.2, duffel: T.Object3D | undefined; const wet = new Drips(.36, .205, .21), facing = new T.Quaternion(), size = new T.Vector3(), scratch = new T.Matrix4(); wet.root.visible = false; root.add(wet.root);
  const load = (thing: { id: string }, n: number, now: boolean): void => {
    seen.add(thing.id); const side = top[0]! <= top[1]! ? 0 : 1, hold = new T.Group(), view = suitcase(kit, n); hold.add(view.root); sway.add(hold); hold.position.set((side ? .47 : -.47) + (roll(n + 4) - .5) * .06, top[side]!, (roll(n + 8) - .5) * .08); hold.rotation.y = TURN[n]!; if (n === 1) { view.root.rotation.x = PI / 2; view.root.position.set(0, .155, -.36); }
    pile.push({ view, hold, age: now ? 0 : 9, y: top[side]!, n }); top[side]! += TALL[n]!;
  };
  return { root, update(f: SetFrame): boolean {
    const { time, dt } = f; f.step?.things.forEach((t, i) => { if (t.state === 'done' && !seen.has(String(t.id))) load({ id: String(t.id) }, i % 6, f.age > .5); });
    // The trunk with the gnomes in it whispers when you come near, and falls silent once it is found.
    const trunk = f.step?.things.find((t, i) => i % 6 === 0 && t.state !== 'done'); hush -= dt; if (trunk && f.over < 0 && hush < 0 && Math.hypot(trunk.position.x - f.player.x, trunk.position.z - f.player.z) < 9 * k) { hush = 2.6 + 1.8 * roll(Math.floor(time)); sound('wonder-giggle', trunk.position, .28); }
    // The duffel came out of the sea. It drips until somebody picks it up.
    const soaked = f.step?.things.find((t, i) => i % 6 === 4 && t.state !== 'done'); wet.root.visible = Boolean(soaked) && f.over < 0;
    if (soaked && f.over < 0) { if (!duffel) { let top: T.Object3D = root; while (top.parent) top = top.parent; top.traverse(o => { if (!duffel && o.name === 'case 4') duffel = o; }); } if (duffel) { duffel.updateWorldMatrix(true, false); root.updateWorldMatrix(true, false); scratch.copy(root.matrixWorld).invert().multiply(duffel.matrixWorld).decompose(here, facing, size); wet.root.position.set(here.x, soaked.position.y + .012 * k, here.z); wet.root.quaternion.copy(facing); wet.root.scale.setScalar(k); wet.update(time, f.reducedMotion); } else wet.root.visible = false; }
    const grow = f.over > 0 ? 1 - smoothstep(f.over, f.paid ? 6.4 : .4, f.paid ? 7 : 1) : smoothstep(f.age, 0, .5); rig.scale.setScalar(k * max(.001, grow)); jolt = max(0, jolt - dt * 2.4); sway.rotation.z = f.reducedMotion ? 0 : .022 * jolt * sin(time * 26); sway.position.y = f.reducedMotion ? 0 : -.012 * jolt * abs(sin(time * 20));
    for (const p of pile) {
      const was = p.age; p.age += dt; const t = p.age - .55, fall = clamp(t / .42, 0, 1); p.hold.visible = t > 0; p.hold.position.y = p.y + 1.5 * (1 - fall * fall); if (was < .97 && p.age >= .97) { jolt = 1; sound('landing', rig.position, .7); for (const x of [-1, 1]) kit.puff(p.hold, x * .3, .05, -.2, x * .7, .25, -.4, { size: .22, colour: 0xe9dcc4, life: .7, alpha: .4 }); }
      const flat = smoothstep(t, .42, .5) * (1 - smoothstep(t, .5, .8)); p.hold.scale.set(1 + .08 * flat, 1 - .14 * flat, 1 + .08 * flat); p.hold.updateWorldMatrix(true, false); p.hold.worldToLocal(here.set(f.player.x, f.player.y, f.player.z)); p.view.update({ ...CALM, time, dt, age: p.age, player: here, calm: f.reducedMotion });
    }
    // The Tourist hops for every case, and won't stop at the end.
    const p = puppet(id); if (p) { const last = pile.reduce((a, q) => min(a, q.age), 9), joy = f.over > 0 ? (f.paid && f.over < 5 ? 1 : 0) : last > .9 && last < 1.9 ? 1 : 0; if (joy) p.pivot.position.y = f.reducedMotion ? 0 : .14 * abs(sin(time * 7.5)); else p.relax(dt); }
    return f.over < (f.paid ? 7 : 1);
  }, dispose(): void { wet.dispose(); for (const p of pile) p.view.dispose?.(); } };
};
