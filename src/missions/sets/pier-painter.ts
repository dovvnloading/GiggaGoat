import * as T from 'three';
import { noise, type Clay, type V3 } from '../Clay';
import { PI, TAU, abs, cos, damp, ink, max, min, mix, roll, sin, smoothstep } from '../things/kit';
import { PaintMark } from './PaintMark';
import { GOAT, Poser, ROMAN } from './Pose';
import { Portrait, keep, signature } from './Portrait';
import type { MakeSet, SetFrame } from './set';
import { copperClaw } from '../../world/copper-claw';

const beech = ink(0xc58f56), dark = ink(0x7d4f28), brass = ink(0xd9a63c), linen = ink(0xe9dfc8), BLOBS = [0x1f6fe0, 0xe8362c, 0xffb21a, 0x2fa35a, 0xffffff, 0x7a3fc0, 0xff7fae];
const wood = (_: number, __: number, p: T.Vector3): T.Color => mix(dark, beech, .3 + .7 * noise(p.x * 30, p.y * 3 + noise(p.x * 9, 1, p.z * 9), p.z * 30)), board = (p: T.Vector3): T.Color => wood(0, 0, p);
/** Splashes of every colour in the box, on whatever they fell on. */
const splashed = (base: (p: T.Vector3) => T.Color, amount = 1) => (p: T.Vector3): T.Color => { const n = noise(p.x * 21, p.y * 21, p.z * 21), i = Math.floor(noise(p.x * 6 + 4, p.y * 6, p.z * 6) * 13) % BLOBS.length; return mix(base(p), ink(BLOBS[i]!), amount * smoothstep(n, .77, .8)); };
const HIGH = 1.32, WIDE = HIGH * 4 / 3, MID = 1.42, LEAN = .13;
/** A big studio easel. The picture faces −z and leans back a little. */
function easel(c: Clay): void {
  const leg = (a: V3, b: V3, w: number): void => { c.loft([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], [w, w, w], [w * .62, w * .62, w * .62], wood, 'wood', { rings: 20, sides: 20, side: [1, 0, 0], caps: [.012, .012] }); };
  for (const s of [-1, 1]) leg([s * .66, .01, -.2], [s * .1, 2.5, .2], .036); leg([0, .01, .92], [0, 2.3, .19], .034); leg([0, .5, .0], [0, 2.62, .25], .03);
  for (const y of [.42, 1.0]) { const x = .66 - .56 * y / 2.5, z = -.2 + .4 * y / 2.5; c.block([0, y, z + .01], [x * 2 + .1, .06, .035], .012, board, 'wood', { steps: 3, fill: [20, 2, 1] }); for (const s of [-1, 1]) c.ball([s * x, y, z - .024], [.016, .016, .01], brass, 'brass', 14); }
  // The shelf, thick with old paint, and the clamp on top with its brass screw.
  c.block([0, MID - HIGH / 2 - .04, -.06], [1.5, .05, .17], .014, splashed(board), 'wood', { steps: 3, fill: [60, 2, 8] }).block([0, MID - HIGH / 2 - .01, -.138], [1.5, .05, .018], .007, splashed(board), 'wood', { steps: 2, fill: [60, 2, 1] });
  c.block([0, MID + HIGH / 2 + .05, .1], [.24, .09, .11], .018, board, 'wood', { steps: 3, fill: 4 }).ball([0, MID + HIGH / 2 + .05, .03], [.026, .026, .02], brass, 'brass', 18);
  // Tubes, a rag and brushes in a jar on the shelf.
  const y = MID - HIGH / 2 - .012; BLOBS.slice(0, 5).forEach((t, i) => { const x = .18 + i * .1; c.place([x, y + .019, -.1], [0, .5 * (roll(i) - .5), 0]).loft([[0, 0, .05], [0, .0, .01], [0, 0, -.03]], [.021, .02, .017], [.004, .013, .017], ink(0xdfe3e8), 'satin', { rings: 12, sides: 16, caps: [.02, .05] }).loft([[0, 0, .018], [0, 0, -.018]], [.0208, .0195], [.0125, .0165], ink(t), 'gloss', { rings: 6, sides: 16, caps: [.01, .01] }).loft([[0, 0, -.03], [0, 0, -.045]], [.009, .009], [.009, .009], ink(0x20242a), 'plastic', { rings: 4, sides: 12 }).place(); });
  c.surface(26, 22, (u, v, out) => { const a = (u - .5) * .3; out.set(-.52 + a, y + .012 + .012 * sin(u * 17) * (1 - v) - v * v * .24, -.09 - .075 * smoothstep(v, .0, .35) - .02 * sin(u * 14 + v * 3) * v); }, (_, __, p) => splashed(() => linen, 1)(p), 'cloth', true);
}
/** A stool with a palette and a jar of brushes on it. */
function stool(c: Clay): void {
  c.turned([[0, .56], [.19, .56], [.205, .575], [.205, .595], [.19, .612], [0, .612]], (_, __, p) => splashed(board, .8)(p), 'wood', 48, 4); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4; c.cord([[cos(a) * .12, .56, sin(a) * .12], [cos(a) * .23, .01, sin(a) * .23]], .021, wood, 'wood', { rings: 14, sides: 14, bump: t => 1 + .25 * sin(t * PI) * sin(t * 22) ** 2 }); }
  c.surface(56, 10, (u, v, out) => { const a = u * TAU, r = v * .2 * (1 + .14 * sin(a + .6) + .06 * sin(a * 2)) * (1 - .4 * smoothstep(cos(a - 2.4), .86, 1)); out.set(cos(a) * r * 1.2 - .02, .622 + .004 * (1 - v ** 8), sin(a) * r); }, (_, __, p) => mix(beech, dark, .5 * noise(p.x * 8, 1, p.z * 60)), 'gloss');
  BLOBS.forEach((t, i) => { const a = i / 7 * 4.6 + .4; c.surface(20, 10, (u, v, out) => { const b = u * TAU, r = v * (.024 + .007 * sin(b * 3 + i)); out.set(cos(a) * .15 - .02 + cos(b) * r, .626 + .017 * (1 - v * v) + .003 * sin(b * 2 + v * 9), sin(a) * .115 + sin(b) * r); }, () => ink(t), 'gloss'); });
  c.place([.11, .61, .1]).turned([[0, .004], [.042, .004], [.046, .012], [.046, .1], [.043, .1], [.04, .02]], ink(0xb8563a), 'clay', 28, 2); for (let i = 0; i < 6; i++) { const a = i * 1.05, l = .2 + .05 * roll(i), x = cos(a), z = sin(a), tip: V3 = [x * .06, l, z * .06]; c.cord([[x * .012, .02, z * .012], [x * .04, l * .6, z * .04], tip], .005, ink([0xc9a067, 0xb8352c, 0x2c6ea8][i % 3]!), 'gloss', { rings: 10, sides: 8 }).cord([tip, [x * .066, l + .028, z * .066]], .0065, ink(0xc3cad3), 'chrome', { rings: 4, sides: 10 }).loft([[x * .066, l + .026, z * .066], [x * .073, l + .055, z * .073], [x * .08, l + .085, z * .08]], [.0065, .0095, .001], [.0065, .008, .001], ink(BLOBS[i]!), 'felt', { rings: 10, sides: 10 }); } c.place();
}
interface Mark { mark: PaintMark; held: number; taken: number }
/** Where the Painter stands for each sitting, and where it goes on the canvas. */
const VIEWS = [{ turn: .75, up: .12, place: [-.6, -.24, .62] }, { turn: -1.15, up: .06, place: [.6, -.2, .66] }, { turn: -.75, up: .02, place: [0, -.16, .92] }] as const;

export const make: MakeSet = ({ kit, k, job, game, where, room, floor, sound, puppet }) => {
  const root = new T.Group(), giver = job.giver && where(job.giver), id = job.giver; root.name = 'hold still, masterpiece'; const portrait = new Portrait(), poser = new Poser(), marks = new Map<string, Mark>(); root.add(portrait.hook);
  // The easel stands within the Painter's reach, with the picture towards whoever is coming.
  const rig = new T.Group(), eye = game.goat.torso.translation(), out = giver ? Math.atan2(eye.x - giver.x, -(eye.z - giver.z)) : 0; let face: T.Mesh | undefined, small: T.Object3D | undefined, asked = false, spot: { x: number; y: number; z: number } | undefined;
  if (giver) for (const turn of [1.25, -1.25, 1.75, -1.75]) { const at = (d: number, s: number): [number, number] => [giver.x + (sin(out + turn) * d + cos(out + turn) * s) * k, giver.z + (-cos(out + turn) * d + sin(out + turn) * s) * k]; if ([[1.5, 0], [.8, 0], [2.3, 0], [1.5, .8], [1.5, -.8]].every(([d, s]) => { const [x, z] = at(d!, s!), y = floor(x, z, giver.y); return y !== undefined && abs(y - giver.y) < .3 * k; })) { const [x, z] = at(1.5, 0); spot = { x, y: giver.y, z }; break; } }
  if (giver) spot ??= room(giver, .85, 1.25, 4);
  if (giver && spot) {
    // Turned a little towards the Painter, who stands beside it.
    const away = out + .3 * Math.sign(sin(Math.atan2(giver.x - spot.x, -(giver.z - spot.z)) - out)); rig.position.set(spot.x, spot.y, spot.z); rig.rotation.y = -away; root.add(rig); kit.mesh('painter easel', easel, rig);
    const hang = new T.Group(); hang.position.set(0, MID, -.02); hang.rotation.x = LEAN; rig.add(hang); kit.mesh('stretched canvas', c => { c.block([0, 0, .022], [WIDE + .012, HIGH + .012, .04], .006, linen, 'canvas', { steps: 2, fill: 3 }); for (const s of [-1, 1]) { c.block([s * (WIDE / 2 - .03), 0, .05], [.05, HIGH, .03], .006, board, 'wood', { steps: 1, fill: [1, 12, 1] }).block([0, s * (HIGH / 2 - .03), .05], [WIDE, .05, .03], .006, board, 'wood', { steps: 1, fill: [12, 1, 1] }); } }, hang);
    face = new T.Mesh(new T.PlaneGeometry(WIDE, HIGH), portrait.material()); face.rotation.y = PI; face.position.z = -.0015; face.receiveShadow = true; face.name = 'the painting'; hang.add(face); const seat = kit.mesh('painter stool', stool, rig); seat.position.set(-1.12, 0, -.12);
  }
  const middle = new T.Vector3(), under = (x: number, z: number): number => { let yaw = 0, near = Infinity; for (const p of game.island.props) if (p.kind === 'pier' || p.kind === 'deck' || p.kind === 'dock') { const d = Math.hypot(p.transform.position.x - x, p.transform.position.z - z); if (d < near) { near = d; yaw = p.transform.rotationY; } } return yaw; };
  // The restaurant's deck is laid in fifty boards running left to right.
  const claw = copperClaw(game.island), WIDTH = 18.4 / 50, boards = (x: number, z: number): [grain: number, plank?: [number, number]] => { const dx = (x - claw.origin.x) / claw.scale, dz = (z - claw.origin.z) / claw.scale; return dx > -8.5 && dx < 12.5 && dz > 0 && dz < 18.4 ? [PI / 2, [WIDTH, dz]] : [under(x, z)]; };
  let much = 0, which = 0, until = -Infinity, shots = 0, signed = false, kept = false;
  const take = (m: Mark, f: SetFrame): void => {
    const { time } = f, hero = f.goat;
    // Got it. Hold the pose a moment longer while the picture is taken.
    m.taken = time; which = min(2, shots); until = time + .75; const tall = f.isRoman ? 1.85 : 1.55, view = VIEWS[which]!, heading = -f.heading;
    if (hero) { if (!shots) portrait.sky(1.5); const all = f.isRoman ? ROMAN : GOAT; middle.set(f.player.x, f.player.y + tall * .56 * k * f.size, f.player.z); const at = middle.clone(), reach = tall * .72 * k * f.size, gain = f.night ? 5 : 2.1, pick = which % 3, turn = view.turn - heading; portrait.sit(() => ({ sitter: hero, at, reach, turn, up: view.up, place: view.place, gain, pose: () => poser.apply(hero, all[pick]!, 1), relax: () => poser.apply(hero, all[pick]!, much) })); }
    shots++; sound('wonder-sparkle', m.mark.mesh.position, .8); for (let n = 0; n < 16; n++) { const a = n / 16 * TAU; kit.loose('crumb', m.mark.mesh, sin(a) * .8, .03, cos(a) * .8, sin(a) * (.6 + Math.random()), 1.4 + Math.random() * 1.4, cos(a) * (.6 + Math.random()), { size: .05 + .03 * Math.random(), colour: m.mark.colour, life: .7, gravity: 7 }); }
  };
  return { root, update(f: SetFrame): boolean {
    const { time, dt } = f, step = f.step?.objective.kind === 'pose' ? f.step : undefined, hero = f.goat;
    if (!asked) { asked = true; let top: T.Object3D = root; while (top.parent) top = top.parent; if (giver && spot) top.traverse(o => { if (!small && o.name === 'Harbor watercolor') small = o; }); if (small) small.visible = false; }
    let nearest: string | undefined, gap = 1.6 * k; step?.things.forEach((t, i) => {
      const key = String(t.id); let m = marks.get(key); if (!m) { m = { mark: new PaintMark(i, ...boards(t.position.x, t.position.z)), held: 0, taken: -1 }; marks.set(key, m); root.add(m.mark.mesh); m.mark.mesh.position.set(t.position.x, t.position.y + .012 * k, t.position.z); m.mark.mesh.scale.setScalar(k); }
      const d = Math.hypot(t.position.x - f.player.x, t.position.z - f.player.z); if (t.state !== 'done' && d < gap) { gap = d; nearest = key; }
      if (t.state === 'done' && m.taken < 0) take(m, f);
    });
    // The last one ends the job, so its mark is no longer on the list.
    if (f.ready) for (const m of marks.values()) if (m.taken < 0) take(m, f);
    for (const [key, m] of marks) { const held = m.taken >= 0 ? 1 : key === nearest && step ? step.hold : 0; if (held > 0 && m.held === 0) which = min(2, shots); m.held = held; m.mark.update(dt, held, f.isRoman); const mesh = m.mark.mesh, gone = f.over > 0 ? 1 - smoothstep(f.over, .2, 1.6) : 1; mesh.visible = gone > 0; (mesh.material as T.Material).opacity = gone; mesh.scale.setScalar(k * (.6 + .4 * gone) * smoothstep(f.age, 0, .4)); }
    // Strike a pose, a different one on every mark, and let it go afterwards.
    const holding = step && step.hold > .02 && time > until, want = holding || time < until ? 1 : 0; if (holding) which = min(2, shots); much = damp(much, want, want ? 7 : 9, dt); if (hero) poser.apply(hero, (f.isRoman ? ROMAN : GOAT)[which % 3]!, smoothstep(much, 0, 1));
    if (shots >= 3 && !signed) { signed = true; const words = signature(); if (words) portrait.sign(words); }
    if (signed && portrait.dry && !kept) { kept = true; keep(portrait); }
    // The Painter works away while there is something to paint, and bounces when it is finished.
    if (rig.parent) { const grow = f.over > 0 ? 1 - smoothstep(f.over, f.paid ? 7 : .3, f.paid ? 7.8 : 1) : smoothstep(f.age, 0, .5); rig.scale.setScalar(k * max(.001, grow)); const p = id && puppet(id); if (p) { if (!portrait.dry && shots) { p.face(rig.position, dt); p.pivot.rotation.z = .05 * sin(time * 9); p.pivot.rotation.x = .05 * sin(time * 6.3); } else if (f.over > 0 && f.paid && f.over < 5) { p.face(f.player, dt); p.pivot.position.y = f.reducedMotion ? 0 : .1 * abs(sin(time * 6)); } else p.relax(dt); } }
    const on = f.over < (f.paid ? 7.8 : 1.7); if (!on && small) small.visible = true; return on;
  }, dispose(): void { poser.release(); if (small) small.visible = true; for (const { mark } of marks.values()) mark.dispose(); if (face) { face.geometry.dispose(); (face.material as T.Material).dispose(); } if (kept) portrait.hook.removeFromParent(); else portrait.dispose(); } };
};
