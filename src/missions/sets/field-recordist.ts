import * as T from 'three';
import { bell, noise, type Clay } from '../Clay';
import { PI, TAU, abs, around, clamp, cos, hypot, ink, max, min, mix, roll, rough, sin, smoothstep } from '../things/kit';
import type { MakeSet, SetFrame } from './set';
import { Crown, fresh, pointOn, settle } from './Skin';
import { Songbird } from './Songbird';

const steel = ink(0xc6ccd4), dark = ink(0x23262c), walnut = ink(0x5b3520), pale = ink(0x9a6a40), gold = ink(0xd8a640), cream = ink(0xf4ead2), LEAVES = [0xd98a2b, 0xb8452a, 0xe3b33a, 0x7f9a3a, 0xc96a24, 0x5f8a3f], ON = 18, BARS = 12, TINTS = LEAVES.map(ink);
const wood = (p: T.Vector3): T.Color => mix(walnut, pale, .6 * noise(p.x * 3, p.y * 34 + 2 * noise(p.x * 5, p.y * 4, 1), p.z * 34));

/** A portable tape machine on a folding table, with a horn to play it back through. */
function machine(c: Clay): void {
  // The table.
  c.block([0, .62, 0], [1.02, .035, .52], .012, p => mix(ink(0x3d5a44), ink(0x2a4132), .6 * rough(p, 14)), 'canvas', { steps: 2, fill: 6 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) c.cord([[x * .44, .6, z * .2], [x * .46, .3, -z * .02], [x * .47, .012, -z * .23]], .013, steel, 'steel', { rings: 8, sides: 10 }).ball([x * .47, .014, -z * .23], [.02, .014, .02], dark, 'rubber', 10);
  // The machine: a walnut case leaning back, a steel deck, knobs, two meters and a carrying handle.
  c.place([-.17, .64, .04], [-.32, 0, 0]);
  c.block([0, .17, 0], [.56, .36, .17], .022, wood, 'wood', { steps: 3, fill: [10, 14, 4] }); c.block([0, .185, -.088], [.51, .3, .012], .006, p => mix(steel, ink(0x9aa2ac), .5 * abs(noise(p.x * 3, p.y * 150, 1) - .5) * 2), 'steel', { steps: 2 });
  for (const x of [-1, 1]) for (const y of [0, 1]) c.block([x * .268, .015 + y * .312, -.068], [.045, .045, .05], .01, gold, 'brass', { steps: 2 });
  c.cord([[-.13, .35, 0], [-.12, .4, 0], [0, .412, 0], [.12, .4, 0], [.13, .35, 0]], .013, ink(0x3a2618), 'baked', { rings: 26 });
  for (let i = 0; i < 4; i++) { c.place([-.17, .64, .04], [-.32, 0, 0]); const x = -.19 + i * .062; c.surface(26, 10, (u, v, out) => { const a = u * TAU, r = .02 * (v < .8 ? 1 + .05 * sin(a * 14) : sin((1 - v) / .2 * PI / 2)); out.set(x + cos(a) * r, .066 + sin(a) * r, -.096 - .026 * min(1, v * 1.25)); }, () => dark, 'plastic'); c.block([x, .078, -.123], [.004, .014, .003], .001, cream, 'gloss', { steps: 1 }); }
  c.block([0, .19, -.1], [.05, .05, .022], .008, dark, 'plastic', { steps: 2 }); for (const x of [-.05, .05]) c.place([-.17, .64, .04], [-.32, 0, 0]).cord([[x, .165, -.09], [x, .165, -.118]], .008, steel, 'chrome', { sides: 12 });
  for (const x of [.095, .185]) { c.block([x, .07, -.097], [.078, .052, .012], .006, cream, 'glow', { steps: 2 }); c.block([x + .02, .078, -.1035], [.024, .006, .002], .001, ink(0xd63a2e), 'glow', { steps: 1 }); }
  // The horn: brass, flared like a lily, on its own swan neck.
  c.place(); c.cord([[.18, .7, .05], [.28, .69, .06], [.36, .74, .08], [.35, .88, .1], [.34, .97, .06]], .024, gold, 'brass', { rings: 40, sides: 18 }).turned([[0, .636], [.075, .636], [.08, .645], [.07, .66], [.03, .672], [.028, .7]], gold, 'brass', 30, 3);
}
/** One petal-edged brass horn, opening along −z from the origin. */
function horn(c: Clay): void {
  c.surface(72, 30, (u, v, out) => { const a = u * TAU, r = .022 + .19 * v ** 2.6 * (1 + .05 * cos(a * 8) * v ** 4); out.set(cos(a) * r, sin(a) * r, -.34 * v - .02 * cos(a * 8) * v ** 6); }, (u, v) => mix(mix(gold, ink(0x8a5a1c), .5 * bell(cos(u * TAU * 8) + 1, .3) * v), ink(0xffe0a0), .3 * v), 'brass', false);
  c.surface(72, 26, (u, v, out) => { const a = u * TAU, r = .018 + .186 * v ** 2.6 * (1 + .05 * cos(a * 8) * v ** 4); out.set(cos(a) * r, sin(a) * r, -.338 * v - .02 * cos(a * 8) * v ** 6); }, (_, v) => mix(ink(0x3a1420), ink(0xa8324a), v), 'satin', true);
  around(8, a => c.cord([[cos(a) * .024, sin(a) * .024, -.02], [cos(a + .0) * .058, sin(a) * .058, -.22], [cos(a) * .2, sin(a) * .2, -.345]], .0035, gold, 'brass', { rings: 14, sides: 6 }));
}
/** A seven-inch reel with three holes and brown tape wound on it, facing −z. */
function reel(c: Clay): void {
  const tape = ink(0x4a2a1a); c.place([0, 0, 0], [-PI / 2, 0, 0]).turned([[.03, .002], [.074, .002], [.076, .006], [.074, .016], [.03, .016]], (_, __, p) => mix(tape, ink(0x2c1810), .5 + .5 * sin(hypot(p.x, p.y) * 1400)), 'plastic', 44, 1);
  c.turned([[0, .02], [.012, .02], [.014, .03], [.008, .036], [0, .037]], dark, 'plastic', 20, 2).place();
  for (const z of [-.019, 0]) { c.surface(48, 3, (u, v, out) => { const a = u * TAU, r = .078 + v * .012; out.set(cos(a) * r, sin(a) * r, z); }, () => steel, 'steel'); c.surface(36, 3, (u, v, out) => { const a = u * TAU, r = .008 + v * .024; out.set(cos(a) * r, sin(a) * r, z); }, () => steel, 'steel'); for (let i = 0; i < 3; i++) { const m = i / 3 * TAU; c.surface(8, 5, (u, v, out) => { const r = .03 + v * .05, a = m + (u - .5) * (.75 - .25 * sin(v * PI)); out.set(cos(a) * r, sin(a) * r, z); }, () => steel, 'steel', true); } }
}
/** A fallen leaf, curled at the edges, lying in the xz plane. */
const leaf = (c: Clay): void => { c.surface(10, 14, (u, v, out) => { const s = u * 2 - 1, w = .036 * sin(min(1, v * .95 + .05) * PI) ** .75 * (1 + .16 * sin(v * 22)); out.set(s * w, .018 * s * s + .014 * sin(v * PI * 1.3), (v - .5) * .12); }, (u, v) => mix(ink(0xffffff), ink(0xb8a890), .7 * bell(u - .5, .05) + .3 * abs(((v * 6) % 1) - .5)), 'petal', true); c.cord([[0, .003, .058], [.004, .006, .08], [.01, .012, .096]], .002, ink(0xc9b090), 'bark', { rings: 6, sides: 5 }); };

/** What the machine plays back: the four bleats, somebody being a tree, and the robin who fell for it. */
const TAPE: ReadonlyArray<readonly [at: number, sound: 'bleat' | 'market-rustle' | 'ambient-bird', loud: number, pitch: number]> = [[.8, 'bleat', .9, 1], [1.75, 'bleat', .9, .75], [2.6, 'bleat', 1, 1.5], [3.7, 'bleat', 1, 2.4], [4.9, 'market-rustle', .8, 1], [5.7, 'ambient-bird', 1, 1], [6.6, 'bleat', 1, 1]];
export const make: MakeSet = ({ kit, k, job, where, floor, sound, puppet }) => {
  const root = new T.Group(), rig = new T.Group(), giver = job.giver && where(job.giver); root.name = 'field recording'; let reels: T.Mesh[] = [], bell_: T.Object3D | undefined, bars: T.Mesh[] = [], needles: T.Mesh[] = [], loud = 0, spin = 0, played = 0;
  if (giver) for (const [x, z] of [[1.35, .1], [-1.35, .1], [1.2, -1], [-1.2, -1], [0, -1.5]] as const) {
    const y = floor(giver.x + x * k, giver.z + z * k, giver.y); if (y === undefined || abs(y - giver.y) > .4 * k) continue; rig.position.set(giver.x + x * k, y, giver.z + z * k); rig.scale.setScalar(k * 1.15); rig.rotation.y = PI; root.add(rig); break;
  }
  if (rig.parent) {
    kit.mesh('tape machine', machine, rig); const deck = new T.Group(); deck.position.set(-.17, .64, .04); deck.rotation.x = -.32; rig.add(deck);
    reels = [-1, 1].map(s => { const m = kit.mesh('tape reel', reel, deck); m.position.set(s * .125, .245, -.1); return m; });
    needles = [.095, .185].map(x => { const m = kit.mesh('meter needle', c => c.block([0, .017, 0], [.0025, .036, .0015], .0006, ink(0x1c1c20), 'matte', { steps: 1 }), deck); m.position.set(x, .05, -.1045); return m; });
    bell_ = new T.Group(); bell_.position.set(.34, .97, .06); bell_.rotation.x = .12; rig.add(bell_); kit.mesh('playback horn', horn, bell_);
    bars = Array.from({ length: BARS }, (_, i) => { const m = kit.mesh('playback bar ' + (i > 9 ? 'hot' : i > 6 ? 'warm' : 'cool'), c => c.block([0, .05, 0], [.028, .1, .012], .004, ink(i > 9 ? 0xff5a4a : i > 6 ? 0xffd34d : 0x5fe08a), 'glow', { steps: 1 }), rig); m.position.set(-.45 + i * .046, .645, -.215); m.castShadow = false; return m; });
  }
  const rings = Array.from({ length: 5 }, () => { const m = new T.Mesh(kit.shape('sound ring', c => c.surface(56, 8, (u, v, out) => { const a = u * TAU, b = v * TAU; out.set(cos(a) * (1 + .018 * cos(b)), sin(a) * (1 + .018 * cos(b)), .018 * sin(b)); }, () => cream, 'glow')), new T.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; m.userData['age'] = 9; root.add(m); return m; });
  const bird = new Songbird(kit), crown = new Crown(), perch = new T.Vector3(), turn = new T.Quaternion(), tilt = new T.Euler(), pose = new T.Object3D(), lodged = new T.InstancedMesh(kit.shape('fallen leaf', leaf), kit.paint, ON), landed = new Float32Array(ON).fill(-1), spot = new T.Object3D(); lodged.frustumCulled = false; lodged.castShadow = true; lodged.count = 0; lodged.setColorAt(0, TINTS[0]!); root.add(bird.root, lodged); kit.root.add(spot);
  let still = 0, tree = false, rests: ReturnType<typeof settle>, rest = 0, drift = 0, ring = 0; const stood = new T.Vector3();
  const pulse = (): void => { if (!bell_) return; const m = rings[ring++ % rings.length]!; m.userData['age'] = 0; bell_.getWorldPosition(m.position); bell_.getWorldQuaternion(m.quaternion); m.translateZ(-.34 * k); };
  const shed = (f: SetFrame): void => { spot.position.set(f.player.x, f.player.y, f.player.z); spot.scale.setScalar(k * f.size); let n = 0; for (let i = 0; i < ON; i++) if (landed[i]! >= 0) { landed[i] = -1; n++; } for (let i = 0; i < n; i++) kit.loose('flake', spot, (Math.random() - .5) * .5, .9 + .3 * Math.random(), (Math.random() - .5) * .8, (Math.random() - .5) * 2.4, 1 + Math.random(), (Math.random() - .5) * 2.4, { size: .15, colour: LEAVES[i % LEAVES.length]!, life: 1.6, gravity: 2.2, drag: 1.6, spin: 5 }); };
  return { root, update(f: SetFrame): boolean {
    const { time, dt } = f, posing = f.step?.objective.kind === 'pose', hold = posing ? f.step!.hold : 0, calm = f.reducedMotion;
    // Being a tree: leaves come down and stay, and after a while so does the robin.
    if (posing && hold > 0 && hold >= still) { if (!tree) { tree = true; rests = settle(f.goat, ON); stood.set(f.player.x, f.player.y, f.player.z); rest = 0; } for (let i = 0; i < ON; i++) if (landed[i]! < 0 && hold > .04 + i / ON * .72) landed[i] = 0; if (hold > .34 && bird.state === 'away' && crown.find(f.goat, f.mounts.head, perch)) bird.come(perch, k); }
    const moved = tree && hypot(f.player.x - stood.x, f.player.z - stood.z) > .25 * k; if (!posing) rest += dt; still = hold;
    if (tree && (moved || (posing && hold < .02) || rest > 7 || f.over > 1)) { tree = false; shed(f); bird.leave(k); }
    if (tree && (drift -= dt) < 0) { drift = .16; spot.position.set(f.player.x, f.player.y, f.player.z); spot.scale.setScalar(k); const a = Math.random() * TAU, r = .4 + 1.3 * Math.random(); kit.loose('flake', spot, sin(a) * r, 3 + .6 * Math.random(), cos(a) * r, (Math.random() - .5) * .7, -.5, (Math.random() - .5) * .7, { size: .14 + .06 * Math.random(), colour: LEAVES[Math.floor(Math.random() * LEAVES.length)]!, life: 3.4, gravity: .55, drag: .5, spin: 1.6 }); }
    // Leaves that have come to rest ride along on the coat.
    let n = 0; if (rests && landed.some(l => l >= 0)) fresh(rests.body); for (let i = 0; i < ON; i++) {
      if (landed[i]! < 0 || !rests) continue; landed[i]! += dt; const j = i % rests.corners.length, t = min(1, landed[i]! / 1.1), sway = (1 - t) * .3 * k; pointOn(rests.body, rests.corners[j]!, pose.position); pose.position.x += sway * sin(t * 9 + i); pose.position.z += sway * cos(t * 7 + i); pose.position.y += ((1 - t) ** 1.4 * 1.5 + .012) * k;
      pose.quaternion.copy(rests.leans[j]!).multiply(turn.setFromEuler(tilt.set(.35 * (roll(i) - .5) + (1 - t) * sin(t * 11), roll(i + 7) * TAU, .35 * (roll(i + 2) - .5) + (1 - t) * cos(t * 10)))); pose.scale.setScalar(k * f.size * (.85 + .4 * roll(i + 4))); pose.updateMatrix(); lodged.setMatrixAt(n, pose.matrix); lodged.setColorAt(n++, TINTS[i % TINTS.length]!);
    }
    lodged.count = n; lodged.instanceMatrix.needsUpdate = true; if (lodged.instanceColor) lodged.instanceColor.needsUpdate = true;
    if (bird.state !== 'away') { crown.find(f.goat, f.mounts.head, perch); if (bird.update(dt, time, perch, k, calm)) sound('ambient-bird', perch, .7); }
    // The tape turns all through the job, and everybody hears it back at the end.
    if (f.over > 0 && f.paid && rig.parent) for (; played < TAPE.length && f.over > TAPE[played]![0]; played++) { const [, id, much, pitch] = TAPE[played]!; sound(id, rig.position, much, pitch); loud = id === 'market-rustle' ? .5 : 1; pulse(); if (id === 'bleat') pulse(); }
    loud = max(0, loud - dt * 1.5); if (rig.parent) {
      const end = f.over > 0 ? 1 - smoothstep(f.over, f.paid ? 8.6 : .4, f.paid ? 9.2 : 1) : 1; rig.scale.setScalar(k * 1.15 * max(.001, end * min(1, .2 + f.age * 2.4))); spin += dt * (f.over > 0 ? 5 : 1.6); reels.forEach((m, i) => { m.rotation.z = -spin * (i ? .8 : 1); });
      needles.forEach((m, i) => { m.rotation.z = .75 - 1.5 * clamp(.12 + .06 * sin(time * 3 + i) + loud * (.85 + .15 * sin(time * 31 + i)), 0, 1); }); bars.forEach((m, i) => { m.scale.y = max(.05, .1 + .06 * sin(time * (3 + i * .6) + i) + loud * (1.7 - abs(i - 5) * .16) * (calm ? .8 : .65 + .35 * sin(time * 24 + i * 1.7))); });
      if (bell_) { const push = 1 + .09 * loud * (calm ? .5 : sin(time * 46) * .5 + .5); bell_.scale.set(push, push, 1 + .05 * loud); }
      const p = job.giver && puppet(job.giver); if (p && f.over > 0 && f.paid) { if (f.over < 8) { p.pivot.position.y = calm ? 0 : .05 * abs(sin(time * 7)) * (loud > .2 ? 1 : 0); p.pivot.rotation.z = .06 * sin(time * 3.5); } else p.relax(dt); }
    }
    for (const m of rings) { const age = (m.userData['age'] as number) + dt; m.userData['age'] = age; m.visible = age < 1; if (!m.visible) continue; m.translateZ(-2.4 * k * dt); m.scale.setScalar(k * (.16 + age * .75)); (m.material as T.MeshBasicMaterial).opacity = .55 * (1 - age) ** 1.5; }
    return f.over < (f.paid ? 9.4 : 2.2);
  }, dispose(): void { lodged.dispose(); spot.removeFromParent(); for (const m of rings) (m.material as T.Material).dispose(); } };
};
