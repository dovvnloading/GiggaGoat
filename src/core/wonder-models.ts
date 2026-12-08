import * as THREE from 'three';
import { BAUBLES, MERRY_BULBS, PALETTE, WARM_BULBS, bowParts, candyCane, evergreen, gift, hash01, kit, lantern, lightString,
  mix, snowBall, snowDrift, starGeometry, tubeGeometry, wreathGeometry, type Kit } from '../world/winterlight-visuals';

/** Hand-built festive models for the Winterlight Wonders. Every model is one merged,
 * vertex-painted geometry in local metres (+Z forward, Y up), sharing the festival's
 * night-glow material, so each prop costs a single draw. */

export const WONDER_PALETTE = {
  ginger: 0xb5652b, gingerDark: 0x8a4519, gingerLight: 0xd68a47, icing: 0xfff7ee,
  fur: 0x8b5a3a, furDark: 0x5a3824, belly: 0xdcc5a2, antler: 0xe8d6b2, hoof: 0x2f241f,
  bronze: 0xc98f3d, bronzeDeep: 0x9a6424, silver: 0xdfe8f2, silverDeep: 0x9fb1c4,
  ice: 0xcdeeff, iceDeep: 0x8fc8ea, iceGlow: 0xe8f8ff, frost: 0xf4fbff,
  holly: 0x1d4e34, hollyLight: 0x2f6e48, hollyDark: 0x12321f, berry: 0xd2263a,
  timber: 0x7b4f37, timberDark: 0x5a3828, stone: 0x8c8f99, stoneDark: 0x5f636d, moss: 0x5b7a3c,
  navy: 0x263a6b, scarlet: 0xc8243a, cream: 0xfbf0dc, black: 0x1f1d24, paper: 0xffd58b, paperDark: 0x3a3e6e,
  dock: 0x4b5058, dockLine: 0xf2c230, mint: 0x7fd8b0, rose: 0xf08aa6,
} as const;
const W = WONDER_PALETTE;

const flat = (g: THREE.BufferGeometry, z = .55): THREE.BufferGeometry => g.scale(1, 1, z);
/** Crisp, flat-shaded facets for ice and crystal. */
const faceted = (g: THREE.BufferGeometry): THREE.BufferGeometry => { const n = g.toNonIndexed(); n.deleteAttribute('normal'); g.dispose(); return n; };

/** A plump little gingerbread runner, about 0.66 m tall, facing +Z. */
export function gingerbreadGeometry(seed = 0): THREE.BufferGeometry {
  const k = kit(), depth = .55;
  const shade = (base: number) => (p: THREE.Vector3) => mix(base, W.gingerLight, THREE.MathUtils.clamp(p.z * 6 + .1, 0, .35));
  k.add(new THREE.CylinderGeometry(.135, .135, .11, 20).rotateX(Math.PI / 2), shade(W.ginger), 0, .52, 0);
  k.add(flat(new THREE.CapsuleGeometry(.118, .14, 4, 14), depth), shade(W.ginger), 0, .29, 0);
  for (const side of [-1, 1]) {
    k.add(flat(new THREE.CapsuleGeometry(.058, .17, 3, 10), depth).rotateZ(side * (Math.PI / 2 - .38)), shade(W.ginger), side * .16, .35, 0);
    k.add(flat(new THREE.CapsuleGeometry(.064, .17, 3, 10), depth).rotateZ(side * .3), shade(W.ginger), side * .08, .1, 0);
    // Piped icing cuffs at wrist and ankle.
    const cuff = (x: number, y: number, turn: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector3(Math.cos(turn) * (i / 8 - .5) * .12 - Math.sin(turn) * (i % 2 ? .012 : -.012),
        Math.sin(turn) * (i / 8 - .5) * .12 + Math.cos(turn) * (i % 2 ? .012 : -.012), .045).add(new THREE.Vector3(x, y, 0)));
      k.tube(pts, .011, W.icing, 4);
    };
    cuff(side * .245, .4 + .02, side * .38 + Math.PI / 2);
    cuff(side * .115, .02, side * .3);
    k.add(new THREE.SphereGeometry(.018, 6, 4), W.black, side * .045, .55, .058);
  }
  // A crooked iced smile and three gumdrop buttons.
  const smile: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.15 + i / 8 * .7); smile.push(new THREE.Vector3(Math.cos(a) * .065, .52 + Math.sin(a) * .05, .058)); }
  k.tube(smile, .009, W.icing, 4);
  const gum = [W.scarlet, W.mint, W.icing, 0xf2b632] as const;
  for (let i = 0; i < 3; i++) k.add(new THREE.SphereGeometry(.026, 8, 5).scale(1, 1, .7), gum[(i + seed) % gum.length]!, 0, .36 - i * .075, .066);
  // Icing zig-zag across the head brim.
  const brim: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) { const a = Math.PI * (.18 + i / 10 * .64); brim.push(new THREE.Vector3(Math.cos(a) * (.11 + (i % 2) * .016), .52 + Math.sin(a) * (.11 + (i % 2) * .016), .058)); }
  k.tube(brim, .008, W.icing, 4);
  const g = k.merged('gingerbread-runner'); g.computeBoundingSphere();
  return g;
}

export interface ReindeerParts { body: THREE.BufferGeometry; leg: THREE.BufferGeometry; hips: readonly THREE.Vector3[] }
/** A reindeer about 1.9 m to the antler tips. Legs are separate so they can stride. */
export function reindeerParts(ribbon: number = W.scarlet, ice = false): ReindeerParts {
  const k = kit();
  const fur = ice ? W.ice : W.fur, dark = ice ? W.iceDeep : W.furDark, belly = ice ? W.iceGlow : W.belly, glow = ice ? .45 : 0;
  const body = new THREE.SphereGeometry(.5, 18, 12).scale(.92, 1.05, 2.05);
  k.paint(body.translate(0, .98, 0), p => ice ? mix(W.iceDeep, W.iceGlow, (p.y - .6) * 1.2) : mix(belly, fur, THREE.MathUtils.clamp((p.y - .78) * 3.2, 0, 1)), glow);
  k.rod([0, 1.08, .52], [0, 1.5, .82], .17, fur, 10);
  k.add(new THREE.SphereGeometry(.5, 14, 10).scale(.42, .46, .62).rotateX(.35), fur, 0, 1.62, .95, glow);
  k.add(new THREE.SphereGeometry(.5, 12, 8).scale(.3, .28, .32), dark, 0, 1.52, 1.2, glow);
  k.add(new THREE.SphereGeometry(.055, 8, 6), ice ? W.iceGlow : W.black, 0, 1.55, 1.36, glow);
  for (const side of [-1, 1]) {
    k.add(new THREE.SphereGeometry(.5, 8, 6).scale(.08, .2, .12).rotateZ(side * .9), fur, side * .2, 1.74, .86, glow);
    k.add(new THREE.SphereGeometry(.028, 6, 4), W.black, side * .13, 1.69, 1.1);
    // Antlers: a swept main beam with three tines.
    const beam: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      beam.push(new THREE.Vector3(side * (.09 + .34 * t), 1.78 + .5 * Math.sin(t * 1.4), .86 - .32 * t + .12 * t * t));
    }
    k.tube(beam, t => .045 - .025 * t, ice ? W.iceGlow : W.antler, 6, glow);
    for (const [at, up, out] of [[.35, .3, .06], [.6, .26, -.02], [.85, .2, .05]] as const) {
      const base = beam[Math.round(at * 10)]!, tip = base.clone().add(new THREE.Vector3(side * out, up, .1 - at * .1));
      k.tube([base, base.clone().lerp(tip, .5).add(new THREE.Vector3(0, .03, .03)), tip], t => .028 - .018 * t, ice ? W.iceGlow : W.antler, 5, glow);
    }
  }
  k.add(new THREE.SphereGeometry(.5, 10, 8).scale(.24, .26, .2), ice ? W.iceGlow : W.cream, 0, 1.08, -1.03, glow);
  if (!ice) {
    // A ribbon collar with a little gold bell.
    k.add(new THREE.TorusGeometry(.2, .045, 6, 18).rotateX(Math.PI / 2 - .55), ribbon, 0, 1.2, .64);
    k.add(new THREE.SphereGeometry(.07, 10, 8), PALETTE.gold, 0, 1.06, .8, .2);
    k.add(new THREE.SphereGeometry(.02, 6, 4), PALETTE.goldDeep, 0, 1.0, .82);
  }
  const bodyGeometry = k.merged('reindeer-body');
  const l = kit();
  l.cylinder(0, -.36, 0, .085, .06, .72, fur, 8, glow);
  l.cylinder(0, -.12, 0, .1, .085, .22, fur, 8, glow);
  l.cylinder(0, -.78, 0, .068, .075, .14, ice ? W.iceDeep : W.hoof, 8, glow);
  const leg = l.merged('reindeer-leg');
  bodyGeometry.computeBoundingSphere(); leg.computeBoundingSphere();
  return { body: bodyGeometry, leg, hips: [new THREE.Vector3(-.22, .86, .62), new THREE.Vector3(.22, .86, .62), new THREE.Vector3(-.22, .86, -.62), new THREE.Vector3(.22, .86, -.62)] };
}

/** A bronze hand-bell on a pivot: the rim hangs 0.72 m below its crown at the origin. */
export function bellGeometry(colour: number = W.bronze, size = 1): THREE.BufferGeometry {
  const k = kit(), s = size;
  const profile = ([[0, -.02], [.07, -.02], [.11, -.08], [.15, -.2], [.19, -.4], [.27, -.6], [.36, -.7], [.37, -.74], [.31, -.74], [.24, -.66]] as const)
    .map(([x, y]) => new THREE.Vector2(x * s, y * s));
  k.add(new THREE.LatheGeometry(profile, 22), p => mix(colour, 0xffe6a8, THREE.MathUtils.clamp(.3 - p.y / s * .25, 0, .5)), 0, 0, 0, .25);
  k.add(new THREE.TorusGeometry(.355 * s, .02 * s, 5, 24).rotateX(Math.PI / 2), mix(colour, 0xffffff, .2), 0, -.71 * s, 0, .25);
  k.add(new THREE.TorusGeometry(.06 * s, .022 * s, 5, 12), mix(colour, 0x000000, .25), 0, .03 * s, 0);
  k.rod([0, -.08 * s, 0], [0, -.6 * s, 0], .018 * s, mix(colour, 0x000000, .35), 5);
  k.add(new THREE.SphereGeometry(.07 * s, 10, 8), mix(colour, 0x000000, .3), 0, -.64 * s, 0);
  const g = k.merged('wonder-bell'); g.computeBoundingSphere();
  return g;
}

/** A gift-wrapped parcel under a striped parachute, ready to drift down. */
export function parachuteGeometry(colour: number, ribbon: number): THREE.BufferGeometry {
  const k = kit();
  gift(k, 0, -.26, 0, .44, .4, .44, colour, ribbon, 0);
  const canopy = new THREE.SphereGeometry(.62, 16, 7, 0, Math.PI * 2, 0, Math.PI * .45);
  k.paint(canopy.translate(0, .62, 0), p => (Math.floor((Math.atan2(p.x, p.z) / (Math.PI * 2) + 1) * 8) % 2 ? W.cream : W.scarlet));
  k.add(new THREE.SphereGeometry(.07, 8, 5), PALETTE.gold, 0, 1.25, 0, .4);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    k.rod([Math.sin(a) * .2, .16, Math.cos(a) * .2], [Math.sin(a) * .5, .82, Math.cos(a) * .5], .006, W.cream, 3);
  }
  const g = k.merged('wonder-parachute-parcel'); g.computeBoundingSphere();
  return g;
}

/** A red mail sleigh with gold scrollwork and a sack of presents, 2.5 m long. */
export function sleighGeometry(): THREE.BufferGeometry {
  const k = kit();
  for (const side of [-1, 1]) {
    const runner: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      runner.push(t < .78 ? new THREE.Vector3(side * .55, .06, -1.15 + t / .78 * 2.1)
        : new THREE.Vector3(side * .55, .06 + Math.sin((t - .78) / .22 * Math.PI * .95) * .42, .95 + Math.sin((t - .78) / .22 * Math.PI * .5) * .3 - Math.max(0, (t - .9) * 2.2)));
    }
    k.tube(runner, .045, PALETTE.gold, 6, .2);
    for (const z of [-.75, .1, .7]) k.rod([side * .55, .06, z], [side * .5, .42, z], .035, PALETTE.goldDeep, 5);
    // Curved body sides with a scroll at the front.
    k.box(side * .52, .72, -.2, .08, .62, 1.7, W.scarlet);
    const scroll: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI * 2.2; const r = .3 - i * .011; scroll.push(new THREE.Vector3(side * .57, .82 + Math.sin(a) * r, .72 + Math.cos(a) * r * .8)); }
    k.tube(scroll, .03, PALETTE.gold, 5, .3);
    k.tube([new THREE.Vector3(side * .57, 1.04, -1.05), new THREE.Vector3(side * .57, 1.04, .62)], .025, PALETTE.gold, 4, .3);
  }
  k.box(0, .48, -.2, 1.08, .16, 1.75, mix(W.scarlet, 0x000000, .2));
  k.box(0, .95, -1.02, 1.08, .95, .12, W.scarlet);
  k.oval(0, 1.28, -1.02, 1.12, .2, .2, PALETTE.snow, 0, true);
  k.box(0, .72, .62, 1.08, .55, .1, W.scarlet);
  k.oval(0, .98, -.45, .95, .78, .8, 0x6b4a2b, 0, true);
  for (let i = 0; i < 4; i++) gift(k, -.32 + i * .21, 1.1 + (i % 2) * .08, -.35 + (i % 3) * .12, .2, .2, .2, BAUBLES[i]!, i % 2 ? PALETTE.gold : PALETTE.ivory, i * .5);
  lightString(k, [new THREE.Vector3(-.58, 1.08, -1.08), new THREE.Vector3(-.58, 1.0, .6)], { spacing: .32, sag: .03, bulb: .035, palette: WARM_BULBS });
  lightString(k, [new THREE.Vector3(.58, 1.08, -1.08), new THREE.Vector3(.58, 1.0, .6)], { spacing: .32, sag: .03, bulb: .035, palette: WARM_BULBS, seed: 1 });
  const g = k.merged('wonder-sleigh'); g.computeBoundingSphere();
  return g;
}

/** A holly hedge run of the given length (along X), 2.3 m tall with snow along its crown. */
export function hedge(k: Kit, x: number, y: number, z: number, length: number, horizontal: boolean, seed: number): void {
  const segs = Math.max(2, Math.ceil(length / .45)), h = 2.3, d = .95;
  const geometry = new THREE.BoxGeometry(length, h, d, segs, 5, 2), p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
    const n = Math.sin(px * 4.1 + seed) * Math.cos(py * 3.3 + px) * .07 + Math.sin(px * 9.3 + py * 7.1 + seed * 2) * .035;
    const top = py > h / 2 - .01 ? .12 * Math.sin(px * 2.3 + seed) : 0;
    p.setXYZ(i, px, py + top, pz * (1 + n * 2.2) + Math.sign(pz) * n);
  }
  geometry.computeVertexNormals();
  if (!horizontal) geometry.rotateY(Math.PI / 2);
  k.paint(geometry.translate(x, y + h / 2, z), q => {
    const v = hash01(Math.floor(q.x * 3.1) * 7.7 + Math.floor(q.y * 3.7) * 3.1 + Math.floor(q.z * 3.3) + seed);
    return q.y - y > h - .1 ? mix(W.hollyLight, PALETTE.snow, .7) : mix(mix(W.hollyDark, W.holly, .4 + (q.y - y) / h * .6), W.hollyLight, v * .35);
  });
  // A soft snow cap along the crown.
  const cap = new THREE.SphereGeometry(.5, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(length + .1, .26, d * 1.05);
  if (!horizontal) cap.rotateY(Math.PI / 2);
  k.paint(cap.translate(x, y + h - .02, z), q => mix(PALETTE.snowShade, PALETTE.snow, .5 + (q.y - y - h) * 4));
  // Berry clusters on both faces.
  const count = Math.max(1, Math.round(length * .9));
  for (let i = 0; i < count; i++) for (const face of [-1, 1]) {
    const u = (i + .5) / count - .5, hh = .5 + hash01(seed + i * 13 + face) * 1.45;
    const lx = u * length, lz = face * (d / 2 + .05);
    const bx = horizontal ? x + lx : x + lz, bz = horizontal ? z + lz : z - lx;
    for (let b = 0; b < 3; b++) {
      k.add(new THREE.SphereGeometry(.045, 5, 4), W.berry, bx + (b - 1) * .05 * (horizontal ? 1 : 0), y + hh + (b === 1 ? .05 : 0), bz + (b - 1) * .05 * (horizontal ? 0 : 1), .15);
    }
  }
}

/** A floating faceted star on a stone plinth: the heart of the maze. */
export function heartPlinth(k: Kit): void {
  k.cylinder(0, .3, 0, .55, .7, .6, W.stone, 12);
  k.cylinder(0, .64, 0, .62, .6, .08, W.stoneDark, 12);
  k.oval(0, .7, 0, 1.1, .14, 1.1, PALETTE.snow, 0, true);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.add(new THREE.SphereGeometry(.05, 5, 4), W.berry, Math.sin(a) * .66, .32, Math.cos(a) * .66, .2); }
}
export function bigStarGeometry(radius = .55): THREE.BufferGeometry {
  const k = kit();
  for (const turn of [0, Math.PI / 2]) k.add(starGeometry(radius, radius * .3).rotateY(turn), PALETTE.gold, 0, 0, 0, 1.4);
  const g = k.merged('wonder-star'); g.computeBoundingSphere();
  return g;
}

/** A shepherd's crook post for a small silver bell. */
export function crookPost(k: Kit, x: number, y: number, z: number, yaw: number): void {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector3(0, i / 6 * 1.6, 0));
  for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI; pts.push(new THREE.Vector3(.18 - Math.cos(a) * .18, 1.6 + Math.sin(a) * .18, 0)); }
  const g = tubeGeometry(pts, .035, 6)!;
  k.paint(g.rotateY(yaw).translate(x, y, z), W.timberDark);
  k.oval(x, y + .02, z, .5, .12, .5, PALETTE.snow);
}

/** A timber frame for a big carol bell, over a round stepping pad of the given colour. */
export function bellFrame(k: Kit, x: number, y: number, z: number, yaw: number, rim: number): void {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  for (const side of [-1, 1]) {
    const [px, pz] = at(side * .95, 0);
    k.box(px, y + 1.25, pz, .14, 2.5, .14, W.timber, yaw);
    k.oval(px, y + 2.52, pz, .26, .14, .26, PALETTE.snow);
  }
  k.box(x, y + 2.42, z, 2.1, .16, .16, W.timberDark, yaw);
  k.box(x, y + 2.55, z, 2.15, .1, .26, PALETTE.snow, yaw);
  k.cylinder(x, y + .04, z, .78, .82, .08, W.stone, 24);
  k.add(new THREE.TorusGeometry(.74, .05, 5, 32).rotateX(Math.PI / 2), rim, x, y + .09, z, .55);
  bowParts(k, x + Math.sin(yaw) * .1, y + 2.25, z + Math.cos(yaw) * .1, .34, rim);
}

/** The conductor's music stand with an open scroll of carols. */
export function podium(k: Kit, x: number, y: number, z: number, yaw: number): void {
  k.cylinder(x, y + .55, z, .04, .05, 1.1, PALETTE.iron, 6);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; k.rod([x, y + .1, z], [x + Math.sin(a) * .35, y + .01, z + Math.cos(a) * .35], .025, PALETTE.iron, 4); }
  k.box(x, y + 1.18, z, .7, .5, .05, PALETTE.goldDeep, yaw, -.5);
  k.box(x + Math.sin(yaw) * .03, y + 1.19, z + Math.cos(yaw) * .03, .62, .42, .02, W.cream, yaw, -.5);
  for (let r = 0; r < 4; r++) k.box(x + Math.sin(yaw) * .045, y + 1.32 - r * .085, z + Math.cos(yaw) * .045 - r * .04, .5, .008, .01, W.black, yaw, -.5);
}

/** A little goat on a carousel pole, prancing (merged into the carousel's turning part). */
function carouselGoat(k: Kit, x: number, z: number, yaw: number, body: number, saddle: number): void {
  const g = kit();
  g.oval(0, 0, 0, .34, .32, .62, body);
  g.rod([0, .08, .22], [0, .32, .36], .08, body, 8);
  g.oval(0, .38, .44, .2, .2, .3, body);
  g.oval(0, .33, .58, .13, .12, .14, mix(body, 0x000000, .15));
  for (const side of [-1, 1]) {
    g.tube([new THREE.Vector3(side * .06, .45, .42), new THREE.Vector3(side * .13, .6, .36), new THREE.Vector3(side * .16, .66, .26)], .025, PALETTE.horn, 5);
    g.rod([side * .1, -.1, .18], [side * .1, -.36, .32], .04, body, 6);
    g.rod([side * .1, -.1, -.18], [side * .1, -.34, -.34], .04, body, 6);
  }
  g.box(0, .17, -.02, .36, .06, .32, saddle);
  g.oval(0, .02, -.33, .1, .14, .1, W.cream);
  k.adopt(g.merged('carousel-goat').rotateY(yaw).translate(x, 0, z));
}
export interface CarouselParts { base: THREE.BufferGeometry; turning: THREE.BufferGeometry }
/** A music-box carousel: a fixed base, and a canopy with six prancing goats that turns. */
export function carouselParts(): CarouselParts {
  const k = kit();
  k.cylinder(0, .14, 0, 1.55, 1.62, .28, PALETTE.goldDeep, 32);
  k.cylinder(0, .3, 0, 1.5, 1.5, .06, W.cream, 32);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.add(new THREE.SphereGeometry(.05, 6, 4), WARM_BULBS[i % 3]!, Math.sin(a) * 1.58, .16, Math.cos(a) * 1.58, 1.1); }
  const base = k.merged('carousel-base');
  const t = kit();
  t.cylinder(0, 1.6, 0, .09, .09, 2.6, p => (Math.floor(p.y * 6) % 2 ? W.scarlet : W.cream), 10);
  t.cylinder(0, .4, 0, 1.4, 1.4, .05, PALETTE.purple, 28);
  const canopy = new THREE.ConeGeometry(1.75, .9, 24, 1, true);
  t.paint(canopy.translate(0, 3.25, 0), p => (Math.floor((Math.atan2(p.x, p.z) / (Math.PI * 2) + 1) * 12) % 2 ? W.scarlet : W.cream));
  t.cylinder(0, 2.78, 0, 1.78, 1.78, .14, PALETTE.gold, 24, .2);
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2;
    t.add(new THREE.SphereGeometry(.12, 8, 5).scale(1, .7, .6), i % 2 ? W.scarlet : W.cream, Math.sin(a) * 1.78, 2.66, Math.cos(a) * 1.78);
    t.add(new THREE.SphereGeometry(.045, 6, 4), MERRY_BULBS[i % MERRY_BULBS.length]!, Math.sin(a) * 1.8, 2.86, Math.cos(a) * 1.8, 1.2);
  }
  for (const turn of [0, Math.PI / 2]) t.add(starGeometry(.26, .08).rotateY(turn), PALETTE.gold, 0, 3.92, 0, 1.4);
  const bodies = [0xf5efe3, 0xc9a57a, 0x8a6a52, 0xf5efe3, 0xd9c3a0, 0x6f5a4c] as const;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    t.cylinder(Math.sin(a) * 1.05, 1.6, Math.cos(a) * 1.05, .025, .025, 2.4, PALETTE.gold, 6, .3);
    carouselGoat(t, Math.sin(a) * 1.05, Math.cos(a) * 1.05, a + Math.PI / 2, bodies[i]!, BAUBLES[i % BAUBLES.length]!);
  }
  const turning = t.merged('carousel-turning');
  base.computeBoundingSphere(); turning.computeBoundingSphere();
  return { base, turning };
}

/** A walk-up gingerbread cottage, 2.4 × 2 m, door facing +Z. */
export function cottageGeometry(): THREE.BufferGeometry {
  const k = kit(), w = 2.2, d = 1.8, h = 1.55;
  k.box(0, h / 2, 0, w, h, d, p => mix(W.ginger, W.gingerDark, hash01(Math.floor(p.x * 5) + Math.floor(p.y * 5) * 7) * .3));
  // Icing roof slabs with candy tiles.
  for (const side of [-1, 1]) {
    k.box(side * w * .27, h + .52, 0, w * .62, .1, d + .35, W.icing, 0, 0, side * -.72);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      k.add(new THREE.SphereGeometry(.07, 8, 5).scale(1, .5, 1), BAUBLES[(r + c) % BAUBLES.length]!,
        side * (.2 + r * .22), h + .7 - r * .2, -d / 2 + .2 + c * .47, .25);
    }
    // Dripping icing along the eave.
    for (let i = 0; i < 10; i++) k.add(new THREE.SphereGeometry(.06, 6, 4).scale(1, 1.6, 1), W.icing, side * (w / 2 + .08), h + .06 - (i % 3) * .04, -d / 2 - .1 + i * .22);
  }
  k.box(0, h + .14, 0, w + .1, .1, d + .1, W.icing);
  k.box(.6, h + .95, -.3, .32, .6, .32, W.gingerDark);
  k.oval(.6, h + 1.27, -.3, .42, .14, .42, W.icing);
  // Door, candy-glass windows (they glow after dark) and a gumdrop path.
  k.box(0, .52, d / 2 + .02, .55, 1.04, .05, W.gingerDark);
  k.add(new THREE.SphereGeometry(.04, 6, 4), PALETTE.gold, .18, .52, d / 2 + .06);
  for (const x of [-.72, .72]) {
    k.add(new THREE.BoxGeometry(.45, .45, .04), (p: THREE.Vector3) => (p.x - x) * (p.y - .95) > 0 ? 0xff9a5a : 0xffd56e, x, .95, d / 2 + .03, 1.1);
    k.box(x, .95, d / 2 + .05, .5, .05, .04, W.icing); k.box(x, .95, d / 2 + .05, .05, .5, .04, W.icing);
    k.box(x, .7, d / 2 + .08, .6, .07, .12, W.icing);
  }
  for (const side of [-1, 1]) {
    k.add(new THREE.BoxGeometry(.04, .45, .45), 0xff7a7a, side * (w / 2 + .02), .95, 0, 1.1);
    candyCane(k, side * 1.0, 0, d / 2 + .45, 1.1, side > 0 ? Math.PI : 0);
  }
  for (let i = 0; i < 6; i++) k.add(new THREE.SphereGeometry(.11, 10, 6).scale(1, .75, 1), BAUBLES[i % BAUBLES.length]!, (i % 2 ? .25 : -.25), .06, d / 2 + .35 + i * .14, .15);
  // A big lollipop at the corner.
  k.cylinder(-1.25, .55, .8, .025, .025, 1.1, W.cream, 6);
  k.add(new THREE.CylinderGeometry(.24, .24, .06, 20).rotateX(Math.PI / 2), (p: THREE.Vector3) => Math.sin(Math.atan2(p.y - 1.2, p.x + 1.25) * 2 + Math.hypot(p.y - 1.2, p.x + 1.25) * 30) > 0 ? W.rose : W.cream, -1.25, 1.2, .8, .2);
  snowDrift(k, 0, 1.6, .12, 3);
  const g = k.merged('wonder-gingerbread-cottage'); g.computeBoundingSphere();
  return g;
}

export interface NutcrackerParts { body: THREE.BufferGeometry; arm: THREE.BufferGeometry; shoulder: THREE.Vector3 }
/** A 3 m nutcracker soldier. The right arm is separate so he can salute. */
export function nutcrackerParts(): NutcrackerParts {
  const k = kit();
  k.cylinder(0, .12, 0, .62, .66, .24, PALETTE.goldDeep, 16);
  for (const side of [-1, 1]) {
    k.cylinder(side * .17, .72, 0, .14, .15, .95, W.cream, 10);
    k.cylinder(side * .17, .35, .04, .16, .17, .32, W.black, 10);
    k.oval(side * .17, .25, .12, .3, .18, .4, W.black);
  }
  k.cylinder(0, 1.65, 0, .4, .36, 1.05, W.scarlet, 16);
  k.cylinder(0, 1.2, 0, .42, .42, .14, W.black, 16);
  k.add(new THREE.TorusGeometry(.41, .03, 4, 20).rotateX(Math.PI / 2), PALETTE.gold, 0, 1.2, 0, .2);
  for (let i = 0; i < 4; i++) k.add(new THREE.SphereGeometry(.035, 6, 4), PALETTE.gold, 0, 1.4 + i * .17, .39, .3);
  k.box(.0, 1.7, .03, .9, .1, .82, PALETTE.gold, 0, 0, .7);
  k.cylinder(-.48, 1.7, 0, .1, .1, .7, W.scarlet, 8);
  k.add(new THREE.SphereGeometry(.11, 8, 6), W.cream, -.48, 1.32, .02);
  k.cylinder(-.48, 1.15, .1, .03, .03, 1.5, PALETTE.iron, 6);
  for (const side of [-1, 1]) k.add(new THREE.SphereGeometry(.16, 10, 6).scale(1.2, .5, 1), PALETTE.gold, side * .44, 2.15, 0, .2);
  k.cylinder(0, 2.42, 0, .27, .3, .5, 0xf1c9a5, 16);
  k.oval(0, 2.34, .22, .16, .12, .1, 0xf1c9a5);
  k.add(new THREE.SphereGeometry(.05, 6, 4), 0xe07070, 0, 2.46, .3);
  for (const side of [-1, 1]) {
    k.add(new THREE.SphereGeometry(.035, 6, 4), W.black, side * .1, 2.55, .26);
    k.add(new THREE.SphereGeometry(.06, 6, 4).scale(1, .6, .5), 0xe9a0a0, side * .17, 2.42, .24);
    k.oval(side * .1, 2.34, .27, .16, .06, .06, W.cream);
  }
  k.oval(0, 2.22, .2, .42, .3, .25, W.cream);
  k.box(0, 2.27, .29, .2, .04, .02, W.black);
  k.cylinder(0, 2.95, 0, .3, .29, .62, W.black, 16);
  k.cylinder(0, 2.68, 0, .31, .31, .08, PALETTE.gold, 16);
  k.add(new THREE.SphereGeometry(.13, 8, 6).scale(.6, 1.5, .6), W.cream, .2, 3.32, .08);
  k.add(starGeometry(.08, .03), PALETTE.gold, 0, 2.95, .31, .6);
  const body = k.merged('nutcracker-body');
  const a = kit();
  a.cylinder(0, -.32, 0, .1, .1, .68, W.scarlet, 8);
  a.add(new THREE.SphereGeometry(.11, 8, 6), W.cream, 0, -.72, .02);
  const arm = a.merged('nutcracker-arm');
  body.computeBoundingSphere(); arm.computeBoundingSphere();
  return { body, arm, shoulder: new THREE.Vector3(.48, 2.04, 0) };
}

/** A clear ice reindeer in mid-leap on a frozen plinth. */
export function iceReindeerGeometry(): THREE.BufferGeometry {
  const k = kit(), parts = reindeerParts(W.ice, true);
  k.cylinder(0, .25, 0, .85, .95, .5, W.iceDeep, 7, .2);
  k.cylinder(0, .52, 0, .9, .85, .06, W.frost, 7, .3);
  k.adopt(parts.body.clone().rotateX(-.25).translate(0, .62, .1));
  const angles = [.65, .75, -.7, -.55];
  parts.hips.forEach((hip, i) => {
    k.adopt(parts.leg.clone().rotateX(angles[i]!).translate(hip.x, hip.y + .62 + (i < 2 ? .15 : -.08), hip.z + .1));
  });
  snowDrift(k, .9, 1.4, .1, 5);
  const g = k.merged('wonder-ice-reindeer'); g.computeBoundingSphere();
  parts.body.dispose(); parts.leg.dispose();
  return g;
}

export interface SnowGlobeParts { base: THREE.BufferGeometry; glass: THREE.BufferGeometry; radius: number; centreY: number }
/** A 3.4 m snow globe on a gilded base, with a tiny winter village inside. */
export function snowGlobeParts(): SnowGlobeParts {
  const k = kit(), R = 1.5, cy = 1.95;
  k.cylinder(0, .3, 0, 1.25, 1.55, .6, W.timberDark, 28);
  k.cylinder(0, .65, 0, 1.18, 1.26, .12, PALETTE.gold, 28, .25);
  k.add(new THREE.TorusGeometry(1.4, .06, 5, 40).rotateX(Math.PI / 2), PALETTE.gold, 0, .1, 0, .2);
  // Inside: a snowy mound, a little church, two cottages and a lit tree.
  const v = kit();
  v.add(new THREE.SphereGeometry(1.3, 24, 8, 0, Math.PI * 2, 0, Math.PI * .22).translate(0, -1.0, 0), PALETTE.snow);
  const house = (x: number, z: number, w: number, h: number, wall: number, yaw: number) => {
    v.box(x, .26 + h / 2, z, w, h, w * .9, wall, yaw);
    v.add(new THREE.ConeGeometry(w * .78, h * .8, 4).rotateY(Math.PI / 4 + yaw), PALETTE.snow, x, .26 + h + h * .4, z);
    v.add(new THREE.BoxGeometry(w * .3, h * .3, .02), 0xffd27a, x + Math.sin(yaw) * w * .46, .26 + h * .5, z + Math.cos(yaw) * w * .46, 1.4);
  };
  house(-.45, .2, .42, .38, 0xd8b58a, .4); house(.5, .25, .36, .3, 0xc77e6a, -.5);
  house(.05, -.45, .36, .56, 0xe8e1d4, 0);
  v.cylinder(.05, 1.05, -.45, .04, .1, .4, 0xe8e1d4, 6);
  const tree = kit();
  evergreen(tree, { height: .9, radius: .3, base: .1, tips: [7, 6, 5], seed: 9, bulb: .02, bauble: .028, sag: .02, palette: MERRY_BULBS, topper: .06 });
  v.adopt(tree.merged('globe-tree').translate(-.1, .25, .45));
  k.adopt(v.merged('globe-village').translate(0, .72, 0));
  const base = k.merged('snow-globe-base');
  const glass = new THREE.SphereGeometry(R, 40, 24);
  base.computeBoundingSphere();
  return { base, glass, radius: R, centreY: cy };
}

/** A tunnel of paper lanterns on a bent-wood arch spanning 3.4 m. */
export function lanternArchGeometry(): THREE.BufferGeometry {
  const k = kit(), span = 1.7, rise = 3.1;
  for (const z of [-.7, .7]) {
    const arc: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI; arc.push(new THREE.Vector3(-Math.cos(a) * span, Math.sin(a) * rise, z)); }
    k.tube(arc, .06, W.timberDark, 6);
    const garland = arc.map(p => p.clone().multiplyScalar(.97).add(new THREE.Vector3(0, 0, z * .05)));
    k.tube(garland, .1, p => hash01(p.x * 13 + p.y * 7) > .5 ? PALETTE.pine : PALETTE.pineLight, 5);
    for (let i = 2; i <= 22; i += 2) { const p = arc[i]!; k.add(new THREE.SphereGeometry(.05, 5, 4), MERRY_BULBS[i % MERRY_BULBS.length]!, p.x * .97, p.y * .97 - .1, z, 1.2); }
  }
  for (const x of [-span, span]) { k.box(x, .12, 0, .3, .24, 1.7, W.stone); k.oval(x, .26, 0, .4, .12, 1.8, PALETTE.snow); }
  for (let i = 0; i < 7; i++) {
    const a = (i + .5) / 7 * Math.PI, x = -Math.cos(a) * span * .78, y = Math.sin(a) * rise * .78 - .25;
    k.rod([x, y + .5, 0], [x, y + .22, 0], .008, W.black, 3);
    k.add(new THREE.SphereGeometry(.2, 12, 8).scale(1, 1.25, 1), i % 2 ? W.paper : 0xff9a6a, x, y, 0, 1.25);
    k.cylinder(x, y + .24, 0, .08, .1, .05, W.scarlet, 8); k.cylinder(x, y - .24, 0, .1, .08, .05, W.scarlet, 8);
  }
  const g = k.merged('wonder-lantern-arch'); g.computeBoundingSphere();
  return g;
}

/** A great gold star on a 6 m mast. The star sits at y = 6.3. */
export function beaconGeometry(): THREE.BufferGeometry {
  const k = kit();
  k.cylinder(0, .2, 0, .55, .7, .4, W.stone, 10);
  k.cylinder(0, 3.2, 0, .09, .14, 6, PALETTE.iron, 8);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; k.rod([0, 2.2, 0], [Math.sin(a) * .5, .4, Math.cos(a) * .5], .04, PALETTE.iron, 5); }
  const spiral: THREE.Vector3[] = [];
  for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 14; spiral.push(new THREE.Vector3(Math.sin(a) * .17, .6 + i / 60 * 5.4, Math.cos(a) * .17)); }
  k.tube(spiral, .022, PALETTE.wire, 3);
  for (let i = 0; i <= 60; i += 3) k.add(new THREE.SphereGeometry(.045, 5, 4), WARM_BULBS[i % 3]!, spiral[i]!.x * 1.15, spiral[i]!.y, spiral[i]!.z * 1.15, 1.2);
  snowDrift(k, .5, 1.1, .12, 2);
  const g = k.merged('wonder-beacon-mast'); g.computeBoundingSphere();
  return g;
}

/** A crystal oracle: an ice goat's head on a frozen column. Eyes glow. */
export function oracleGeometry(): THREE.BufferGeometry {
  const k = kit();
  const facet = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, glow = .35) => k.add(faceted(geometry), (p: THREE.Vector3) => mix(W.iceDeep, W.iceGlow, THREE.MathUtils.clamp(.4 + p.y * .12 + hash01(p.x * 9 + p.z * 5) * .3, 0, 1)), x, y, z, glow);
  facet(new THREE.CylinderGeometry(.6, .85, 1.3, 7), 0, .65, 0);
  facet(new THREE.CylinderGeometry(.75, .62, .2, 7), 0, 1.4, 0);
  facet(new THREE.IcosahedronGeometry(.62, 1).scale(.95, 1.05, 1.2), 0, 2.15, .05, .45);
  facet(new THREE.IcosahedronGeometry(.4, 1).scale(.8, .75, 1.1), 0, 1.98, .6, .45);
  for (const side of [-1, 1]) {
    const horn: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14, a = t * Math.PI * 1.3; horn.push(new THREE.Vector3(side * (.25 + .35 * Math.sin(a) * (1 - t * .3)), 2.55 + .45 * Math.sin(a * .8), -.1 - .55 * (1 - Math.cos(a)) * .6)); }
    k.tube(horn, t => .11 - .08 * t, W.iceGlow, 7, .5);
    k.add(new THREE.SphereGeometry(.08, 10, 8), 0x9fe8ff, side * .26, 2.2, .52, 2.2);
    facet(new THREE.IcosahedronGeometry(.18, 0).scale(.5, 1.3, .8), side * .58, 2.3, -.05, .4);
  }
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, r = .95 + hash01(i * 3.1) * .35, h = .35 + hash01(i * 7.7) * .55;
    facet(new THREE.ConeGeometry(.12, h, 5), Math.sin(a) * r, h / 2, Math.cos(a) * r, .3);
  }
  snowDrift(k, .7, 1.6, .14, 6);
  const g = k.merged('wonder-frost-oracle'); g.computeBoundingSphere();
  return g;
}
/** A hexagonal ice obelisk that holds an answer plaque at 1.45 m. */
export function pillarGeometry(rim: number): THREE.BufferGeometry {
  const k = kit();
  k.add(faceted(new THREE.CylinderGeometry(.3, .38, 1.6, 6)), (p: THREE.Vector3) => mix(W.iceDeep, W.iceGlow, .35 + p.y * .25), 0, .8, 0, .35);
  k.add(faceted(new THREE.ConeGeometry(.3, .5, 6)), W.iceGlow, 0, 1.85, 0, .5);
  k.add(new THREE.TorusGeometry(.36, .04, 5, 6).rotateX(Math.PI / 2), rim, 0, .1, 0, .6);
  k.add(new THREE.TorusGeometry(.31, .03, 5, 6).rotateX(Math.PI / 2), rim, 0, 1.62, 0, .6);
  snowDrift(k, .35, .8, .08, 4);
  const g = k.merged('wonder-answer-pillar'); g.computeBoundingSphere();
  return g;
}

/** An ice mirror in a silver frame, pivoting on a short post. The face is in the YZ plane. */
export function mirrorParts(): { post: THREE.BufferGeometry; face: THREE.BufferGeometry } {
  const k = kit();
  k.cylinder(0, .3, 0, .09, .14, .6, W.silverDeep, 8);
  k.cylinder(0, .05, 0, .32, .36, .1, W.stoneDark, 12);
  const post = k.merged('mirror-post');
  const f = kit();
  f.add(new THREE.CylinderGeometry(.5, .5, .05, 24).rotateZ(Math.PI / 2).scale(1, 1.2, 1), (p: THREE.Vector3) => mix(W.iceGlow, 0xffffff, THREE.MathUtils.clamp(p.y + .3, 0, 1) * .6), 0, 0, 0, .9);
  f.add(new THREE.TorusGeometry(.5, .045, 6, 28).rotateY(Math.PI / 2).scale(1, 1.2, 1), W.silver, 0, 0, 0, .2);
  f.rod([0, -.62, 0], [0, -.35, 0], .05, W.silverDeep, 6);
  for (const s of [-1, 1]) f.add(starGeometry(.08, .025).rotateY(Math.PI / 2), PALETTE.gold, 0, s * .62, 0, .8);
  const face = f.merged('mirror-face');
  post.computeBoundingSphere(); face.computeBoundingSphere();
  return { post, face };
}

/** A frosted crystal cluster: the beam stops here. */
export function iceRock(k: Kit, x: number, y: number, z: number, seed: number): void {
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + seed, h = .45 + hash01(seed + i) * .65, lean = .25 + hash01(seed * 3 + i) * .35;
    const g = faceted(new THREE.ConeGeometry(.16 + hash01(seed + i * 5) * .08, h, 5)).rotateZ(Math.cos(a) * lean).rotateX(Math.sin(a) * lean);
    k.add(g, (p: THREE.Vector3) => mix(W.iceDeep, W.iceGlow, THREE.MathUtils.clamp(p.y * 1.2 + .2, 0, 1)), x + Math.sin(a) * .18, y + h * .42, z + Math.cos(a) * .18, .35);
  }
  k.add(faceted(new THREE.IcosahedronGeometry(.32, 0)).scale(1, .7, 1), W.iceDeep, x, y + .15, z, .2);
}

/** A two-gift pedestal: the choice waiting for the goat. */
export function giftPedestalGeometry(a: number, b: number): { dais: THREE.BufferGeometry; left: THREE.BufferGeometry; right: THREE.BufferGeometry } {
  const k = kit();
  k.cylinder(0, .12, 0, .95, 1.05, .24, PALETTE.goldDeep, 24);
  k.cylinder(0, .26, 0, .9, .9, .05, PALETTE.purple, 24, .2);
  for (let i = 0; i < 12; i++) { const ang = i / 12 * Math.PI * 2; k.add(new THREE.SphereGeometry(.04, 6, 4), WARM_BULBS[i % 3]!, Math.sin(ang) * 1.0, .14, Math.cos(ang) * 1.0, 1.2); }
  const dais = k.merged('gift-dais');
  const box = (colour: number, ribbon: number) => { const g = kit(); gift(g, 0, 0, 0, .55, .5, .55, colour, ribbon, 0); return g.merged('gift-choice'); };
  return { dais, left: box(a, PALETTE.gold), right: box(b, PALETTE.ivory) };
}

/** A small wooden start hut for the slalom, with a bell on its ridge. Faces +Z (downhill). */
export function startHut(k: Kit, x: number, y: number, z: number): void {
  k.box(x, y + 1.0, z, 2.2, 2.0, 1.5, p => mix(W.timber, W.timberDark, hash01(Math.floor(p.y * 6)) * .4));
  for (const side of [-1, 1]) k.box(x + side * .62, y + 2.28, z, 1.35, .12, 1.8, PALETTE.snow, 0, 0, side * -.6);
  k.box(x, y + 2.68, z, .14, .14, 1.8, W.timberDark);
  k.box(x, y + .95, z + .76, .8, 1.5, .04, W.timberDark);
  k.add(new THREE.BoxGeometry(.5, .4, .03), 0xffd27a, x - .62, y + 1.2, z + .77, 1);
  k.adopt(bellGeometry(PALETTE.gold, .55).translate(x, y + 3.15, z));
  k.rod([x - .3, y + 2.7, z], [x, y + 3.18, z], .03, W.timberDark, 4); k.rod([x + .3, y + 2.7, z], [x, y + 3.18, z], .03, W.timberDark, 4);
  lightString(k, [new THREE.Vector3(x - 1.12, y + 1.95, z + .78), new THREE.Vector3(x + 1.12, y + 1.95, z + .78)], { spacing: .3, sag: .06 });
  k.add(wreathGeometry(.28, 4), PALETTE.pine, x + .45, y + 1.35, z + .8);
}

/** A candy-cane slalom gate: two poles with a ribbon banner and a bell at its middle. */
export function gateGeometry(width: number, finish = false): THREE.BufferGeometry {
  const k = kit(), half = width / 2;
  for (const side of [-1, 1]) {
    candyCane(k, side * half, 0, 0, 2.5, side > 0 ? Math.PI : 0);
    k.oval(side * half, .02, 0, .55, .14, .55, PALETTE.snow);
  }
  const banner: THREE.Vector3[] = [];
  for (let i = 0; i <= 16; i++) { const t = i / 16; banner.push(new THREE.Vector3(-half + t * width, 2.3 - Math.sin(t * Math.PI) * .25, 0)); }
  k.tube(banner, .05, finish ? PALETTE.gold : W.scarlet, 5, finish ? .4 : .1);
  for (let i = 1; i < 16; i += 2) {
    const p = banner[i]!;
    k.add(new THREE.ConeGeometry(.11, .26, 3).rotateX(Math.PI).rotateY(Math.PI / 6), i % 4 === 1 ? PALETTE.gold : W.cream, p.x, p.y - .17, p.z, .15);
  }
  const g = k.merged(finish ? 'slalom-finish' : 'slalom-gate'); g.computeBoundingSphere();
  return g;
}

/** A paper lantern hanging from a short crook. Lit or dark is a material choice. */
export function glowLanternGeometry(): THREE.BufferGeometry {
  const k = kit();
  const paper = new THREE.SphereGeometry(.26, 14, 10).scale(1, 1.2, 1);
  k.add(paper, (p: THREE.Vector3) => Math.abs(Math.sin(p.y * 22)) < .18 ? mix(W.paper, W.scarlet, .5) : W.paper, 0, 0, 0, 1.3);
  k.cylinder(0, .31, 0, .1, .13, .06, W.scarlet, 10);
  k.cylinder(0, -.31, 0, .13, .1, .06, W.scarlet, 10);
  k.rod([0, -.34, 0], [0, -.48, 0], .01, PALETTE.gold, 3);
  k.add(new THREE.SphereGeometry(.03, 5, 4), PALETTE.gold, 0, -.5, 0, .5);
  const g = k.merged('glow-lantern'); g.computeBoundingSphere();
  return g;
}

/** A sky lantern: a warm paper bag with a flame at the mouth. */
export function skyLanternGeometry(): THREE.BufferGeometry {
  const k = kit();
  const bag = new THREE.CylinderGeometry(.3, .2, .62, 10, 3, true), p = bag.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); const f = 1 + .12 * Math.sin((y + .31) / .62 * Math.PI); p.setXYZ(i, p.getX(i) * f, y, p.getZ(i) * f); }
  bag.computeVertexNormals();
  k.add(bag, (q: THREE.Vector3) => mix(0xffb15a, 0xffe2a0, (q.y + .31) * 1.3), 0, 0, 0, 1.5);
  k.add(new THREE.CircleGeometry(.3, 10).rotateX(-Math.PI / 2), 0xffd58a, 0, .31, 0, 1.2);
  k.add(new THREE.SphereGeometry(.06, 6, 4).scale(1, 1.6, 1), 0xfff1b0, 0, -.28, 0, 2.5);
  const g = k.merged('sky-lantern'); g.computeBoundingSphere();
  return g;
}

/** A paper crown from a cracker, sized for the goat's head. */
export function crownGeometry(colour: number): THREE.BufferGeometry {
  const k = kit(), points = 8, positions: number[] = [];
  for (let i = 0; i < points; i++) {
    const a0 = i / points * Math.PI * 2, a1 = (i + .5) / points * Math.PI * 2, a2 = (i + 1) / points * Math.PI * 2, r = .2;
    const P = (a: number, y: number) => [Math.sin(a) * r, y, Math.cos(a) * r];
    positions.push(...P(a0, 0), ...P(a2, 0), ...P(a1, .17), ...P(a0, 0), ...P(a0, .1), ...P(a1, .17), ...P(a1, .17), ...P(a2, .1), ...P(a2, 0));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  k.paint(geometry, colour, .1);
  const g = k.merged('cracker-crown'); g.computeBoundingSphere();
  return g;
}

/** A small collar of sleigh bells for the goat's neck. */
export function collarGeometry(): THREE.BufferGeometry {
  const k = kit();
  k.add(new THREE.TorusGeometry(.2, .035, 6, 20).rotateX(Math.PI / 2), W.scarlet);
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (.6 + i * .2);
    k.add(new THREE.SphereGeometry(.05, 10, 8), PALETTE.gold, Math.cos(a) * .22, -.05, -Math.sin(a) * .22, .35);
    k.add(new THREE.SphereGeometry(.012, 5, 4), PALETTE.goldDeep, Math.cos(a) * .24, -.09, -Math.sin(a) * .24);
  }
  const g = k.merged('jingle-collar'); g.computeBoundingSphere();
  return g;
}

/** A flat six-armed snowflake for halos and globe blizzards. */
export function snowflakeGeometry(radius = .16): THREE.BufferGeometry {
  const k = kit();
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    k.add(new THREE.BoxGeometry(radius, radius * .13, radius * .05).translate(radius / 2, 0, 0).rotateZ(a), W.iceGlow, 0, 0, 0, 1);
    for (const side of [-1, 1]) {
      k.add(new THREE.BoxGeometry(radius * .35, radius * .1, radius * .05).translate(radius * .17, 0, 0).rotateZ(a + side * .7),
        W.iceGlow, c * radius * .55, s * radius * .55, 0, 1);
    }
  }
  const g = k.merged('snowflake'); g.computeBoundingSphere();
  return g;
}

export { snowBall, lantern, candyCane, gift, starGeometry, snowDrift, lightString, wreathGeometry, evergreen, bowParts };
