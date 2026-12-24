import * as T from 'three';
import { bell, noise, type Clay } from '../Clay';
import { TRAY } from '../sets/tray';
import { PI, TAU, Wreck, abs, cos, damp, floor, hypot, ink, max, min, mix, roll, rough, sin, smoothstep, type Kit, type ThingFrame, type ThingView } from './kit';

const china = ink(0xfdfaf2), blue = ink(0x2f5fa8), copper = ink(0xb5632e), butter = ink(0xf6d27a), gold = ink(0xd58a2c), toast = ink(0x8f4a16), honey = ink(0xf0a01e);

/** A china plate with a real foot and rim. `band` paints the rim; `claw` adds the Copper Claw's little crab claws round it. */
export const plate = (r: number, band: T.Color, claw = false) => (c: Clay): void => {
  c.turned([[0, .012], [r * .5, .012], [r * .55, 0], [r * .6, 0], [r * .64, .016], [r * .96, .06], [r, .072], [r * .985, .082], [r * .93, .078], [r * .66, .034], [r * .58, .028], [0, .026]], (_, a, p) => {
    const d = hypot(p.x, p.z) / r, top = p.y > .03 + (d - .66) * .1; let t = top ? bell(d - .955, .018) + .8 * bell(d - .7, .006) : 0;
    if (claw && top) { const q = ((a / TAU * 14) % 1 + 1) % 1 - .5, h = (d - .83) / .085, x = q * 2.4; t = max(t, (1 - smoothstep(hypot(x, h), .55, .66)) * smoothstep(hypot(x - .02, h - .42) + .12 * abs(h), .2, .3)); } return mix(china, band, t);
  }, 'gloss', 84, 3);
};
/** A checked napkin laid over the plate, its corners hanging past the rim. */
export const napkin = (size: number, colour: T.Color, checks = 9) => (c: Clay): void => {
  c.surface(45, 45, (u, v, out) => {
    const x = (u - .5) * size, z = (v - .5) * size, d = hypot(x, z), fold = .014 * sin(x * 21 + z * 8) * smoothstep(d, .06, .3) + .012 * noise(x * 9, z * 9, 3), hang = max(0, d - .33); out.set(x * (1 - hang * .35), .05 + .055 * smoothstep(d, .2, .33) + fold - hang * hang * 2.4 - hang * .18, z * (1 - hang * .35));
  }, (u, v) => { const a = floor(u * checks) % 2, b = floor(v * checks) % 2, edge = max(abs(u - .5), abs(v - .5)) > .485 ? 1 : 0; return mix(china, colour, edge ? .85 : a + b === 2 ? 1 : a + b === 1 ? .48 : 0); }, 'cloth', true);
};
/** One soft roll, golden on top and pale where it touched its neighbours, with honey running off it. */
export function bun(c: Clay): void {
  c.surface(36, 24, (u, v, out) => {
    const a = u * TAU, b = v * PI, x = sin(b) * cos(a), y = cos(b), z = sin(b) * sin(a), swirl = Math.atan2(z, x) / TAU + hypot(x, z) * 1.6, groove = y > 0 ? .035 * bell(((swirl % 1) + 1) % 1 - .5, .1) * smoothstep(hypot(x, z), .08, .25) : 0, w = 1 + .05 * noise(x * 3, y * 3, z * 3) - groove;
    out.set(x * .19 * w, .115 + (y > 0 ? y * .125 : y * .1) * w - groove * .12, z * .19 * w);
  }, (_, __, p) => { const t = smoothstep(p.y + .03 * rough(p, 14), .08, .24), s = ((Math.atan2(p.z, p.x) / TAU + hypot(p.x, p.z) / .19 * 1.6) % 1 + 1) % 1; return mix(mix(butter, gold, smoothstep(t, .15, .6)), toast, .55 * smoothstep(t, .55, 1) - .35 * bell(s - .5, .12)); }, 'baked');
  c.surface(44, 14, (u, v, out) => {
    const a = u * TAU, run = 1.02 + .32 * noise(cos(a) * 2.2 + 4, sin(a) * 2.2, 1) + .3 * max(0, noise(cos(a) * 6, sin(a) * 6, 3) - .55), b = v * run, l = 1 + .045 * (1 - v ** 6); out.set(sin(b) * cos(a) * .192 * l, .115 + cos(b) * .127 * l, sin(b) * sin(a) * .192 * l);
  }, (_, v) => mix(honey, ink(0xc96c0c), .35 + .4 * v), 'icing');
  for (let i = 0; i < 26; i++) { const a = roll(i) * TAU, b = .12 + .75 * Math.sqrt(roll(i + 40)); c.place([sin(b) * cos(a) * .2, .117 + cos(b) * .134, sin(b) * sin(a) * .2], [b * sin(a), a, -b * cos(a)]).ball([0, 0, 0], [.013, .005, .0075], ink(0xfff1cc), 'matte', 6); } c.place();
}
const steam = (kit: Kit, root: T.Object3D, y: number, wide: number, strong: number): void => { const a = Math.random() * TAU, r = Math.random() * wide; kit.puff(root, cos(a) * r, y, sin(a) * r, .1 * sin(a * 3), .55, .1 * cos(a * 2), { size: .12, grow: 3.4, life: 1.5, alpha: .26 * strong, colour: 0xffffff, drag: .4 }); };

interface Tray { root: T.Group; tip: T.Group; items: T.Object3D[]; update(f: ThingFrame): boolean }
/** Something carried flat: it leans in the turns, its load slides towards the edge, and a tumble sends it rolling. */
function tray(tip: T.Group, items: T.Object3D[], slide: number, each?: (f: ThingFrame) => void, hold: readonly [number, number, number] = TRAY.both): Tray {
  const root = new T.Group(), homes = items.map(i => i.position.clone()), turns = items.map(i => i.rotation.clone()); root.add(tip); let lean = 0, carried = false, spilt: Wreck | undefined;
  return { root, tip, items, update(f: ThingFrame): boolean {
    lean = damp(lean, f.state === 'held' ? f.turn : 0, 4, f.dt);
    if (f.state === 'held') carried = true; if (f.state === 'idle' && carried && !spilt) { spilt = new Wreck(); for (const i of items) spilt.add(i, .1); spilt.blow(f.player.clone().set(sin(f.time), 0, cos(f.time)), .55); }
    if (spilt && f.state === 'held') { spilt = undefined; items.forEach((i, n) => { i.position.copy(homes[n]!); i.rotation.copy(turns[n]!); }); }
    // The scene puts carried things 46 cm in front of Roman's feet and 102 cm up; from there it goes to his hands.
    const mine = f.state === 'held' && f.roman; if (mine) { tip.position.set(hold[0], hold[1] - 1.02, hold[2] + .46); tip.scale.setScalar(TRAY.scale); } else { tip.position.set(0, 0, 0); tip.scale.setScalar(1); }
    if (spilt) { spilt.tick(f.dt); tip.rotation.set(.12, 0, .1); return f.state !== 'done'; }
    tip.rotation.set(.03 * sin(f.time * 6), 0, lean * .2 + .035 * sin(f.time * 5)); items.forEach((i, n) => { i.position.x = homes[n]!.x - lean * slide; i.position.y = homes[n]!.y + abs(sin(f.time * 9 + n)) * .008 * min(1, f.speed); }); each?.(f); return f.state !== 'done';
  } };
}
/** Pip's hot rolls: one fewer after every customer, and the steam thins as the clock runs down. */
export function honeyRolls(kit: Kit): ThingView {
  const tip = new T.Group(), rolls: T.Object3D[] = []; kit.mesh('plate blue', plate(.43, blue), tip); kit.mesh('napkin red', napkin(.92, ink(0xc92f3c)), tip);
  for (let i = 0; i < 4; i++) { const m = kit.mesh('honey roll', bun, tip), a = i * TAU / 3 + .3; m.position.set(i < 3 ? cos(a) * .19 : 0, i < 3 ? .06 : .245, i < 3 ? sin(a) * .19 : 0); m.rotation.y = i * 1.9; rolls.push(m); }
  let puff = 0; const t = tray(tip, rolls, .1, f => { if (!f.calm && (puff -= f.dt) < 0) { puff = .11; steam(kit, tip, .32, .22, .35 + .65 * f.clock); } });
  return { root: t.root, update(f) { rolls.forEach((r, i) => { r.visible = i < max(1, f.goal + 1 - f.done); }); return t.update(f); } };
}

// The Copper Claw's kitchen -------------------------------------------------
const lemonSkin = ink(0xffd52e), lemonFlesh = ink(0xffe98a);
/** A lemon slice standing on its edge, facing along z. */
export function slice(c: Clay, r = .06): void {
  c.surface(44, 14, (u, v, out) => { const a = u * TAU, s = v * 2 - 1, q = 1 - abs(s) ** 3; out.set(cos(a) * r * (v < .5 ? v * 2 : (1 - v) * 2) ** .5, sin(a) * r * (v < .5 ? v * 2 : (1 - v) * 2) ** .5, (s < 0 ? -1 : 1) * .012 * (.35 + .65 * q)); }, (u, _, p) => { const d = hypot(p.x, p.y) / r, seg = abs((((u * 9) % 1) + 1) % 1 - .5); return mix(mix(lemonFlesh, china, max(smoothstep(seg, .4, .47), bell(d, .1), bell(d - .87, .05))), lemonSkin, smoothstep(d, .9, .95)); }, 'icing');
}
export function grilledFish(c: Clay): void {
  const skin = ink(0xd09a56), crisp = ink(0x5e2f12), belly = ink(0xf4d7a0);
  c.loft([[-.27, .075, 0], [-.17, .09, .01], [0, .095, .02], [.14, .085, .01], [.22, .075, 0]], [.018, .075, .098, .066, .03], [.02, .055, .062, .05, .022], (_, a, p) => { const bar = bell((((p.x + p.z * .8) * 13) % 1 + 1) % 1 - .5, .14); return mix(mix(belly, skin, smoothstep(sin(a) * -1, -.7, .3) + .3 * rough(p, 30)), crisp, .85 * bar + .35 * rough(p, 18)); }, 'fish', { rings: 44, sides: 28, side: [0, 0, 1], caps: [.1, .06] });
  c.surface(20, 12, (u, v, out) => { const s = u * 2 - 1; out.set(.2 + v * .13 * (1 - .4 * (1 - abs(s))), .075 + .01 * sin(u * 40), s * (.02 + v * .1)); }, (u) => mix(crisp, skin, .5 + .5 * sin(u * 60)), 'fish', true);
  c.surface(18, 10, (u, v, out) => { out.set(-.1 + u * .2, .145 + v * .04 * sin(u * PI), .015 + v * .02); }, u => mix(crisp, skin, .5 + .5 * sin(u * 70)), 'fish', true);
  c.ball([-.215, .1, .03], [.012, .012, .008], china, 'eye', 12); c.ball([-.216, .101, .037], [.006, .006, .004], ink(0x111111), 'eye', 8);
  for (const [x, z, t] of [[.02, -.17, .3], [-.13, -.16, -.4]] as const) { c.place([x, .1, z], [-.5, t, .2]); slice(c, .062); } c.place();
  for (let i = 0; i < 9; i++) { const a = roll(i) * TAU, x = .17 + .08 * roll(i + 3), z = .12 + .1 * roll(i + 9); c.place([x, .05, z], [roll(i) * .7, a, roll(i + 4) - .5]).surface(8, 8, (u, v, out) => { const s = u * 2 - 1; out.set(s * .022 * sin(v * PI) ** .5 * (1 + .3 * sin(v * 18)), .012 * sin(v * 3), v * .07); }, (_, v) => mix(ink(0x2f7a2e), ink(0x8fcf50), v), 'petal', true); } c.place();
}
export function prawns(c: Clay): void {
  const pink = ink(0xff8f6a), pale = ink(0xffe1cf), red = ink(0xe2452c);
  for (let i = 0; i < 9; i++) {
    const layer = i < 5 ? 0 : i < 8 ? 1 : 2, a = i * 1.26 + layer * .6, r = [.13, .075, 0][layer]!; c.place([cos(a) * r, .05 + layer * .085, sin(a) * r], [-.35, -a, .15]);
    c.loft([[.0, .02, .09], [.07, .03, .05], [.085, .08, 0], [.05, .13, -.03], [-.02, .13, -.045]], [.008, .022, .029, .031, .028], [.008, .024, .032, .034, .026], (t) => mix(mix(pink, pale, .5 + .5 * sin(t * 44)), red, bell(t - .02, .06)), 'icing', { rings: 40, sides: 14, side: [0, 0, 1], caps: [.05, .1], bump: t => 1 + .05 * sin(t * 44) });
    for (const s of [-1, 0, 1]) c.surface(6, 8, (u, v, out) => { const q = u * 2 - 1; out.set(-.012 + q * .012 * sin(v * PI * .8 + .4) + s * v * .02, .018 - v * .008, .085 + v * .055); }, (_, v) => mix(red, pink, v), 'icing', true);
  }
  c.place([0, .345, 0], [.3, 0, 0]); slice(c, .055); c.place();
}
export function chowder(c: Clay): void {
  c.turned([[.09, .03], [.17, .055], [.235, .13], [.262, .2], [.255, .212], [.238, .2], [.215, .14], [.12, .07], [0, .06]], (_, __, p) => mix(china, copper, bell(p.y - .185, .008)), 'gloss', 64);
  c.ball([0, .16, 0], [.226, .012, .226], p => mix(ink(0xfff0cf), ink(0xeec98a), smoothstep(rough(p, 14), .45, .75)), 'icing', 56, (x, _, z) => 1 + .03 * noise(x * 6, 1, z * 6));
  for (let i = 0; i < 15; i++) { const a = roll(i) * TAU, r = .18 * Math.sqrt(roll(i + 20)), kind = i % 3; c.place([cos(a) * r, .172, sin(a) * r], [roll(i), a, roll(i + 2)]).block([0, 0, 0], kind === 1 ? [.05, .016, .016] : [.034, .026, .03], .008, [ink(0xf8dc9a), ink(0xff8a4a), ink(0xffb9a3)][kind]!, kind ? 'icing' : 'baked', { steps: 2 }); }
  for (let i = 0; i < 16; i++) { const a = roll(i + 50) * TAU, r = .2 * Math.sqrt(roll(i + 70)); c.place([cos(a) * r, .176, sin(a) * r], [0, a, 0]).block([0, 0, 0], [.02, .004, .006], .002, ink(0x3f9a3a), 'petal', { steps: 1 }); } c.place();
}
/** The Copper Claw's own plate with its folded linen. */
export function plateOfTheHouse(kit: Kit, parent: T.Object3D): void {
  kit.mesh('plate claw', plate(.44, copper, true), parent);
  const linen = kit.mesh('linen', c => c.block([0, 0, 0], [.13, .022, .3], .01, p => mix(china, copper, bell(abs(p.x) - .05, .005)), 'cloth', { fill: 10, bend: p => { p.y += .012 * sin(p.z * 24); } }), parent); linen.position.set(.35, .09, 0); linen.rotation.z = .16;
}
/** Three plates for three diners; each one is a different dinner. */
export function dinner(kit: Kit): ThingView {
  const tip = new T.Group(), food = new T.Group(); plateOfTheHouse(kit, tip); tip.add(food);
  const dishes = [kit.mesh('grilled fish', grilledFish, food), kit.mesh('prawns', prawns, food), kit.mesh('chowder', chowder, food)]; let puff = 0;
  const t = tray(tip, [food], .13, f => { if (!f.calm && (puff -= f.dt) < 0) { puff = .16; steam(kit, tip, .26, .12, f.done % 3 === 2 ? 1 : .45); } }, TRAY.waiter);
  return { root: t.root, update(f) { dishes.forEach((d, i) => { d.visible = i === f.done % 3; }); return t.update(f); } };
}
/** The Lemonade Kid's free samples: ice, a paper straw and a slice on every rim. */
export function samples(kit: Kit): ThingView {
  const tip = new T.Group(), wood = ink(0xb0763f), cups: T.Object3D[] = [];
  kit.mesh('sample tray', c => { c.block([0, .02, 0], [.82, .03, .5], .012, p => mix(wood, ink(0x7b4a24), .4 * rough(p, 5)), 'wood'); for (const s of [-1, 1]) { c.block([0, .055, s * .25], [.84, .07, .025], .01, wood, 'wood'); c.block([s * .41, .055, 0], [.025, .07, .5], .01, wood, 'wood'); } }, tip);
  for (let i = 0; i < 4; i++) {
    const cup = new T.Group(); cup.position.set((i % 2 - .5) * .36, .036, (i > 1 ? .5 : -.5) * .22); tip.add(cup); cups.push(cup);
    kit.mesh('lemonade', c => {
      c.turned([[0, .008], [.05, .008], [.064, .17], [.064, .17], [0, .172]], (_, __, p) => mix(ink(0xffe25a), ink(0xfff3b0), p.y * 5), 'icing', 32);
      for (const [x, z, t] of [[.02, .02, .4], [-.025, -.01, 1.2]] as const) c.place([x, .178, z], [t, t, .3]).block([0, 0, 0], [.035, .035, .035], .008, ink(0xeefaff), 'icing', { steps: 2 });
      c.place().cord([[.02, .02, -.02], [-.03, .3, .03]], .009, (_, __, p) => mix(china, ink(0xe8385a), smoothstep(sin(p.y * 150 + Math.atan2(p.z, p.x) * 1), -.2, .2)), 'matte', { rings: 40 }); c.place([.066, .185, 0], [0, PI / 2 + .3, 0]); slice(c, .042); c.place();
    }, cup); kit.glass('sample cup', 0xffffff, .08, c => c.turned([[.052, 0], [.07, .21], [.074, .213], [.07, .205]], china, 'gloss', 36), cup);
  }
  const t = tray(tip, cups, .07); return { root: t.root, update(f) { cups.forEach((c, i) => { c.visible = i < max(1, 2 * (f.goal - f.done)); }); return t.update(f); } };
}
