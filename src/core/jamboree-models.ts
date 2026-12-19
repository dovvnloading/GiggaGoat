import * as THREE from 'three';
import { PALETTE, bowParts, hash01, kit, loft, mix, snowBall, snowDrift, starGeometry, type Kit } from '../world/winterlight-visuals';
import { WONDER_PALETTE as W, band, snowflakeGeometry, turned } from './wonder-models';
import { CRITTERS, type Critter } from '../gameplay/jamboree';

/** Hand-built models for the Snowgoat's Jamboree, in the festival's own vertex-painted
 * style: local metres, +Z forward, Y up, feet on y = 0 unless a model says otherwise.
 * The crowd pieces are deliberately light, because there are hundreds of them. */

const V = (x: number, y: number, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

/* ───────────────────────── Gingerbread folk ───────────────────────── */

export const COOKIE_TRIM = [W.scarlet, W.mint, 0x8f4fc6] as const;
/** A crowd cookie: the runaway gingerbread's silhouette at a twelfth of the triangles.
 * Variants 0 to 2 wear different trims; 3 is the golden cookie. 0.66 m tall. */
export function cookieGeometry(variant: number): THREE.BufferGeometry {
  const k = kit(), golden = variant === 3, dough = new THREE.Shape();
  const light = golden ? 0xffe08a : W.gingerLight, dark = golden ? 0xd89a1e : W.gingerDark;
  const trim = golden ? 0xffffff : COOKIE_TRIM[variant % COOKIE_TRIM.length]!, icing = W.icing;
  dough.moveTo(0, .657);
  dough.bezierCurveTo(.136, .657, .194, .519, .091, .433);
  dough.lineTo(.23, .46); dough.bezierCurveTo(.322, .489, .354, .369, .269, .337);
  dough.lineTo(.122, .293); dough.quadraticCurveTo(.1, .249, .129, .191); dough.lineTo(.189, .092);
  dough.bezierCurveTo(.247, -.005, .099, -.039, .059, .041);
  dough.quadraticCurveTo(0, .201, -.059, .041);
  dough.bezierCurveTo(-.099, -.039, -.247, -.005, -.189, .092);
  dough.lineTo(-.129, .191); dough.quadraticCurveTo(-.1, .249, -.122, .293); dough.lineTo(-.269, .337);
  dough.bezierCurveTo(-.354, .369, -.322, .489, -.23, .46);
  dough.lineTo(-.091, .433); dough.bezierCurveTo(-.194, .519, -.136, .657, 0, .657);
  k.add(new THREE.ExtrudeGeometry(dough, { depth: .08, bevelEnabled: false, curveSegments: 3 }),
    p => mix(dark, light, .25 + Math.abs(p.z) * 16), 0, 0, -.04, golden ? .35 : 0);
  // Eyes, a three-stroke smile and rosy cheeks, all proud of the dough so they read from afar.
  for (const side of [-1, 1]) {
    k.add(new THREE.OctahedronGeometry(.026).scale(1, 1.25, .5), W.black, .052 * side, .548, .046);
    k.add(new THREE.OctahedronGeometry(.024).scale(1.3, .8, .4), W.rose, .092 * side, .506, .044);
    // Icing cuffs on wrists and ankles.
    k.box(.238 * side, .4, .043, .03, .11, .012, icing, 0, 0, side * .28);
    k.box(.125 * side, .075, .043, .1, .03, .012, icing, 0, 0, side * -.5);
  }
  k.tube([V(-.05, .5, .046), V(-.022, .472, .046), V(.022, .472, .046), V(.05, .5, .046)], .0085, W.black, 3);
  if (variant === 1) {
    // A knitted scarf with one tail.
    k.box(0, .425, .046, .2, .042, .016, trim);
    k.box(.07, .36, .05, .05, .12, .014, trim, 0, 0, -.16);
    k.box(.076, .305, .052, .052, .018, .015, icing, 0, 0, -.16);
  } else {
    // A bow tie.
    for (const side of [-1, 1]) k.add(new THREE.ConeGeometry(.045, .085, 4).rotateZ(side * Math.PI / 2), trim, .05 * side, .424, .05);
    k.add(new THREE.OctahedronGeometry(.024), mix(trim, 0xffffff, .3), 0, .424, .056);
  }
  for (let i = 0; i < 2; i++) {
    k.add(new THREE.OctahedronGeometry(.027).scale(1, 1, .55), i ? icing : trim, 0, .33 - i * .075, .046, golden ? .5 : 0);
  }
  const geometry = k.merged('jamboree-cookie');
  geometry.computeBoundingSphere();
  return geometry;
}

/* ───────────────────────── Sweets ───────────────────────── */

export const SWEET_WRAPS: ReadonlyArray<readonly [number, number]> = [
  [0xe2334a, 0xfff7ee], [0x2fa860, 0xfff7ee], [0x7a45c8, 0xffd45a], [0xf08a2c, 0xfff1d0], [0xff6fb4, 0xffffff], [0x3d9be0, 0xeaf6ff],
];
/** A wrapped boiled sweet, about a hoof long, lying along X and centred on its middle. */
export function sweetGeometry(style: number): THREE.BufferGeometry {
  const k = kit(), [colour, stripe] = SWEET_WRAPS[((style % SWEET_WRAPS.length) + SWEET_WRAPS.length) % SWEET_WRAPS.length]!;
  k.add(new THREE.SphereGeometry(.5, 12, 8).rotateZ(Math.PI / 2).scale(.34, .27, .27),
    p => Math.sin(Math.atan2(p.y, p.z) * 4 + p.x * 21) > .15 ? colour : stripe, 0, 0, 0, .3);
  for (const side of [-1, 1]) {
    // The twisted cellophane: a pleated fan that flares away from the sweet.
    const fan = new THREE.ConeGeometry(.15, .2, 10, 1, true).rotateZ(side * Math.PI / 2), p = fan.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const pleat = 1 + .18 * Math.sin(Math.atan2(p.getY(i), p.getZ(i)) * 5);
      p.setXYZ(i, p.getX(i), p.getY(i) * pleat, p.getZ(i) * pleat);
    }
    k.add(fan, q => mix(colour, 0xffffff, .35 + .5 * Math.abs(Math.sin(Math.atan2(q.y, q.z) * 5))), side * .255, 0, 0, .2);
    k.add(new THREE.TorusGeometry(.052, .014, 4, 8).rotateY(Math.PI / 2), mix(stripe, PALETTE.gold, .5), side * .165, 0, 0);
  }
  const geometry = k.merged('jamboree-sweet');
  geometry.computeBoundingSphere();
  return geometry;
}

/** The festival's candy cane, in any three colours and any thickness. The crook leans along local +X. */
export function stripedCane(k: Kit, x: number, y: number, z: number, height: number, yaw: number,
  colours: readonly [number, number, number], girth = 1, glow = 0): void {
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.LineCurve3(V(0, -.03), V(0, .82)));
  path.add(new THREE.CubicBezierCurve3(V(0, .82), V(0, 1.055), V(.32, 1.055), V(.32, .82)));
  const tube = new THREE.TubeGeometry(path, 36, .044 * girth, 10, false), p = tube.getAttribute('position'), point = new THREE.Vector3();
  for (let i = 0; i <= 36; i++) {
    const mid = path.getPointAt(i / 36), axis = path.getTangentAt(i / 36);
    for (let j = 0; j <= 10; j++) {
      const n = i * 11 + j;
      point.fromBufferAttribute(p, n).sub(mid).applyAxisAngle(axis, i * .83).add(mid);
      p.setXYZ(n, point.x, point.y, point.z);
    }
  }
  tube.computeVertexNormals();
  const stripes = tube.toNonIndexed(); tube.dispose();
  k.add(stripes.scale(height, height, height).rotateY(yaw), (_, i) => {
    const stripe = Math.floor(i / 6) % 10;
    return stripe < 4 ? colours[0] : stripe === 6 ? colours[1] : colours[2];
  }, x, y, z, glow);
  k.add(new THREE.SphereGeometry(height * .044 * girth, 8, 4), colours[0], x + .32 * height * Math.cos(yaw),
    y + .82 * height, z - .32 * height * Math.sin(yaw), glow);
}

export const FIND_CANES: ReadonlyArray<readonly [number, number, number]> = [
  [PALETTE.redLight, PALETTE.red, PALETTE.ivory], [0x35b56b, 0x1f7a4a, PALETTE.ivory], [PALETTE.redLight, 0x2f9a5c, PALETTE.ivory],
];
/** A candy cane to find: knee-high to a goat, planted in a little snow mound with a bow. */
export function findCaneGeometry(style: number): THREE.BufferGeometry {
  const k = kit(), colours = FIND_CANES[((style % FIND_CANES.length) + FIND_CANES.length) % FIND_CANES.length]!;
  snowDrift(k, 0, .42, .2, style * 3 + 1, 14);
  stripedCane(k, -.12, .08, 0, 1.25, 0, colours, 1.5, .22);
  bowParts(k, -.12, .62, .075, .3, style === 1 ? PALETTE.red : 0x2f9a5c);
  for (const side of [-1, 1]) {
    k.add(new THREE.OctahedronGeometry(.1).scale(1.5, .5, .25).rotateZ(side * .5), PALETTE.pineLight, -.12 + side * .12, .52, .07);
  }
  const geometry = k.merged('jamboree-find-cane');
  geometry.computeBoundingSphere();
  return geometry;
}

export const STOCKINGS: ReadonlyArray<readonly [number, number, number]> = [
  [0xc8243a, 0xfff7ee, 0x2f9a5c], [0x1f8a55, 0xfff7ee, 0xf4c55c], [0x7445b8, 0xfff1d8, 0xf4c55c], [0x2f6fc2, 0xf3f9ff, 0xdff4ff],
];
/** The post a stocking hangs from: a short candy crook in a snow mound. The hook is at
 * `STOCKING_HOOK`, where the stocking's own origin goes. */
export const STOCKING_HOOK = { x: .5, y: 1.3 } as const;
export function stockingPostGeometry(): THREE.BufferGeometry {
  const k = kit();
  snowDrift(k, 0, .55, .22, 5, 16);
  stripedCane(k, 0, .05, 0, 1.56, 0, [PALETTE.redLight, PALETTE.red, PALETTE.ivory], 1.45);
  bowParts(k, 0, .95, .09, .32, 0x2f9a5c);
  const geometry = k.merged('jamboree-stocking-post');
  geometry.computeBoundingSphere();
  return geometry;
}
/** A stuffed Christmas stocking, hanging from its loop (the origin) so it can swing. */
export function stockingGeometry(style: number): THREE.BufferGeometry {
  const k = kit(), [knit, cuff, accent] = STOCKINGS[((style % STOCKINGS.length) + STOCKINGS.length) % STOCKINGS.length]!;
  const pattern = (p: THREE.Vector3): number => {
    if (style === 0) return Math.floor((p.y + 2) * 11) % 3 === 0 ? cuff : knit;
    if (style === 3) return hash01(Math.round(p.x * 19) * 7 + Math.round(p.y * 19) * 13) > .82 ? cuff : knit;
    return Math.abs(Math.sin(p.y * 26 + p.x * 9)) > .93 ? accent : knit;
  };
  // Leg, then a foot that turns forward (+Z) at the ankle.
  loft(k, [[-.86, .15, .17, 0, .05], [-.78, .19, .2, 0, .02], [-.6, .2, .2], [-.3, .21, .2], [-.12, .22, .21]], pattern, 14);
  k.add(new THREE.SphereGeometry(.5, 12, 8).scale(.4, .34, .62), pattern, 0, -.82, .2);
  k.add(new THREE.SphereGeometry(.5, 10, 6).scale(.37, .3, .3), accent, 0, -.84, .46);
  k.add(new THREE.SphereGeometry(.5, 10, 6).scale(.38, .3, .3), accent, 0, -.8, -.06);
  // A thick fluffy cuff and the hanging loop.
  k.add(new THREE.TorusGeometry(.2, .085, 7, 16).rotateX(Math.PI / 2), q => mix(cuff, 0xcfdcee, .5 - q.y * 3 - .3), 0, -.1, 0);
  k.add(new THREE.TorusGeometry(.07, .018, 4, 10), accent, 0, .03, -.16);
  // Goodies poking out of the top.
  stripedCane(k, -.07, -.1, .02, .4, .5, [PALETTE.redLight, PALETTE.red, PALETTE.ivory], 1.2);
  k.add(starGeometry(.1, .03), PALETTE.gold, .09, .12, .03, .7);
  k.rod([.09, -.05, .03], [.09, .08, .03], .012, PALETTE.goldDeep, 4);
  k.add(new THREE.SphereGeometry(.07, 8, 6), 0xb5713a, 0, .02, .1);
  for (const side of [-1, 1]) k.add(new THREE.SphereGeometry(.03, 6, 4), 0xb5713a, side * .055, .08, .1);
  const geometry = k.merged('jamboree-stocking');
  geometry.computeBoundingSphere();
  return geometry;
}

/* ───────────────────────── The Cane Critters' canes ───────────────────────── */

export const CRITTER_CANE_HEIGHT = 3.3;
/** Where the tip of a critter cane's crook hangs, for the charm and the sparkles. */
export const CRITTER_CANE_TIP = { x: .32 * CRITTER_CANE_HEIGHT, y: .8 * CRITTER_CANE_HEIGHT } as const;
/** A gumdrop: a sugared dome. */
export function gumdrop(k: Kit, x: number, y: number, z: number, size: number, colour: number, glow = .25): void {
  k.add(new THREE.LatheGeometry([[.5, 0], [.5, .22], [.42, .5], [.24, .72], [0, .8]].map(([r, h]) => new THREE.Vector2(r! * size, h! * size)), 9),
    p => hash01(Math.round(p.x * 61) + Math.round(p.y * 67) * 3 + Math.round(p.z * 71) * 7) > .8 ? 0xffffff : mix(colour, 0xffffff, (p.y - y) / size * .28),
    x, y, z, glow);
}
/** A giant candy cane in one critter's own colours, dressed to hint at who is hiding inside. */
export function critterCaneGeometry(critter: Critter): THREE.BufferGeometry {
  const k = kit(), [a, b, c] = CRITTERS[critter].stripes, H = CRITTER_CANE_HEIGHT, tip = CRITTER_CANE_TIP;
  stripedCane(k, 0, .1, 0, H, 0, [a, b, c], 1.25, .32);
  const mound = kit();
  snowDrift(mound, 0, 1.25, .5, critter.length * 3, 22);
  k.adopt(mound.merged('cane-mound'));
  bowParts(k, 0, 1.55, .16, .62, critter === 'toffee' ? 0x5a2f1a : b);
  // A charm dangles from the crook on a ribbon.
  k.rod([tip.x, tip.y, 0], [tip.x, tip.y - .42, 0], .014, PALETTE.ivory, 4);
  if (critter === 'plum') {
    k.add(starGeometry(.26, .08), 0xffd45a, tip.x, tip.y - .62, 0, .95);
    for (let i = 0; i < 5; i++) {
      const angle = i * TAU / 5 + .4;
      k.add(starGeometry(.19, .06).rotateY(angle), i % 2 ? 0xffd45a : 0xcfa8ff, Math.sin(angle) * .95, .34, Math.cos(angle) * .95, .8);
      k.add(new THREE.SphereGeometry(.14, 8, 6), 0x7a3fc4, Math.sin(angle + .6) * .78, .33, Math.cos(angle + .6) * .78, .2);
    }
  } else if (critter === 'gumdrop') {
    gumdrop(k, tip.x, tip.y - .78, 0, .42, 0x4fc94a, .5);
    const jelly = [0x4fc94a, 0xffe14d, 0xff5a64, 0xff9f45, 0x74c0ff, 0xc9a0ff, 0x4fc94a];
    for (let i = 0; i < 7; i++) {
      const angle = i * TAU / 7, reach = .8 + (i % 2) * .22;
      gumdrop(k, Math.sin(angle) * reach, .2 + (i % 2) * .04, Math.cos(angle) * reach, .36 + (i % 3) * .05, jelly[i]!);
    }
  } else if (critter === 'flurry') {
    k.adopt(snowflakeGeometry(.3).translate(tip.x, tip.y - .68, 0));
    k.adopt(snowflakeGeometry(.24).rotateY(.5).translate(-.02, 2.25, .2));
    for (let i = 0; i < 6; i++) {
      const angle = i * TAU / 6 + .3, length = .5 + hash01(i * 5) * .5;
      // Ice shards stand in the mound like a frozen crown.
      k.add(new THREE.ConeGeometry(.13, length, 5), q => mix(0x8fc8ea, 0xeaf8ff, (q.y - .2) / length),
        Math.sin(angle) * .85, .2 + length / 2, Math.cos(angle) * .85, .45);
    }
    for (let i = 0; i < 5; i++) {
      k.add(new THREE.ConeGeometry(.045, .22 + hash01(i) * .2, 5).rotateX(Math.PI), 0xdff4ff, tip.x - .5 + i * .16, tip.y + .5 - Math.abs(i - 2) * .12, 0, .3);
    }
  } else if (critter === 'toffee') {
    // A toffee swirl lolly for the charm, cinnamon sticks and toffees in the mound.
    k.add(new THREE.CylinderGeometry(.27, .27, .09, 18).rotateX(Math.PI / 2),
      p => Math.sin(Math.atan2(p.y - (tip.y - .66), p.x - tip.x) * 3 + Math.hypot(p.x - tip.x, p.y - (tip.y - .66)) * 26) > 0 ? 0xc9772a : 0xffe9c4,
      tip.x, tip.y - .66, 0, .3);
    for (let i = 0; i < 4; i++) {
      const angle = i * 1.7 + .3;
      k.rod([Math.sin(angle) * .5, .18, Math.cos(angle) * .5], [Math.sin(angle) * 1.02, .62, Math.cos(angle) * 1.02], .055, 0x7a4424, 6);
    }
    for (let i = 0; i < 5; i++) {
      const angle = i * TAU / 5 + 1;
      k.box(Math.sin(angle) * .88, .3, Math.cos(angle) * .88, .26, .17, .2, i % 2 ? 0x5a2f1a : 0xd9903a, angle, .2);
      k.box(Math.sin(angle) * .88, .39, Math.cos(angle) * .88, .27, .02, .21, 0xffe9c4, angle, .2);
    }
  } else if (critter === 'bubbles') {
    k.add(new THREE.SphereGeometry(.26, 14, 10), 0xffb3dc, tip.x, tip.y - .7, 0, .7);
    k.add(new THREE.SphereGeometry(.07, 6, 4), 0xffffff, tip.x - .1, tip.y - .6, .2, .9);
    for (let i = 0; i < 9; i++) {
      const angle = i * 2.4, reach = .5 + hash01(i * 3) * .55, size = .12 + hash01(i * 7) * .16;
      k.add(new THREE.SphereGeometry(size, 10, 7), i % 3 === 0 ? 0x8cebe4 : i % 3 === 1 ? 0xffa3d6 : 0xfff3fa,
        Math.sin(angle) * reach, .28 + size + (i % 4) * .08, Math.cos(angle) * reach, .55);
    }
  } else {
    // Comet: a golden star with a swept tail, over a midnight mound of little stars.
    k.add(starGeometry(.27, .09), 0xffc93f, tip.x, tip.y - .64, 0, 1);
    k.tube([V(tip.x, tip.y - .6), V(tip.x + .3, tip.y - .32, .1), V(tip.x + .56, tip.y + .06, .16), V(tip.x + .68, tip.y + .5, .12)],
      t => .1 * (1 - t) + .004, (_, i) => mix(0xffc93f, 0xf2f6ff, i / 40), 6, .8);
    for (let i = 0; i < 6; i++) {
      const angle = i * TAU / 6 + .2;
      k.add(starGeometry(.15 + (i % 2) * .06, .05).rotateY(angle), i % 2 ? 0xf2f6ff : 0xffc93f, Math.sin(angle) * .92, .36, Math.cos(angle) * .92, .85);
    }
    k.add(new THREE.SphereGeometry(.5, 12, 6).scale(1.5, .3, 1.5), 0x23326e, 0, .3, 0);
  }
  const geometry = k.merged('critter-cane-' + critter);
  geometry.computeBoundingSphere();
  return geometry;
}

/* ───────────────────────── Game and party props ───────────────────────── */

/** A peppermint swirl disc lying flat, its top at `y + thickness`. */
export function peppermint(k: Kit, x: number, y: number, z: number, radius: number, thickness = .1, colour: number = PALETTE.redLight, glow = 0): void {
  k.add(new THREE.CylinderGeometry(radius, radius * 1.04, thickness, 20),
    p => Math.sin(Math.atan2(p.z - z, p.x - x) * 6 + Math.hypot(p.x - x, p.z - z) / radius * 2.4) > 0 ? colour : PALETTE.ivory, x, y + thickness / 2, z, glow);
}
/** A straight striped pole lying along local +Z from the origin: the Jingle Jump's sweeping arm. */
export function jumpArmGeometry(length: number, radius: number): THREE.BufferGeometry {
  const k = kit(), pole = new THREE.CylinderGeometry(radius, radius, length, 10, 18).rotateX(Math.PI / 2).toNonIndexed();
  k.add(pole, p => Math.sin(p.z * 5 + Math.atan2(p.y, p.x)) > 0 ? PALETTE.redLight : PALETTE.ivory, 0, 0, length / 2, .3);
  k.add(new THREE.SphereGeometry(radius * 1.5, 10, 7), PALETTE.gold, 0, 0, length, .7);
  k.add(new THREE.SphereGeometry(radius * 1.2, 8, 6), PALETTE.red, 0, 0, 0);
  for (let i = 1; i <= 3; i++) {
    k.add(new THREE.SphereGeometry(radius * .7, 6, 5), PALETTE.gold, 0, -radius * 1.5, length * i / 3.4, .6);
  }
  const geometry = k.merged('jamboree-jump-arm');
  geometry.computeBoundingSphere();
  return geometry;
}
/** One half of the Great Cracker, lying along local X with its torn middle at the origin. */
export function crackerHalfGeometry(side: 1 | -1): THREE.BufferGeometry {
  const k = kit(), paper = side > 0 ? 0xc8243a : 0x1f8a55;
  // Barrel, pinched waist, then a frilled end.
  const rings: Array<[number, number]> = [[0, .5], [.9, .5], [1.02, .44], [1.14, .22], [1.24, .2], [1.36, .42], [1.72, .58]];
  const body = kit();
  loft(body, rings.map(([h, r]) => [h, r, r] as const), p => {
    if (p.y > 1.02 && p.y < 1.26) return PALETTE.gold;
    if (p.y > 1.3) return Math.sin(Math.atan2(p.z, p.x) * 9) > 0 ? paper : PALETTE.ivory;
    return Math.abs(Math.sin(p.y * 7.5)) > .9 ? PALETTE.gold : paper;
  }, 18);
  // The torn edge: a ring of paper teeth.
  for (let i = 0; i < 12; i++) {
    const angle = i * TAU / 12;
    body.add(new THREE.ConeGeometry(.13, .22, 3).rotateX(Math.PI), PALETTE.ivory, Math.sin(angle) * .44, -.08, Math.cos(angle) * .44);
  }
  for (let i = 0; i < 5; i++) {
    const angle = i * TAU / 5 + .3;
    body.add(starGeometry(.13, .03).rotateY(angle), PALETTE.gold, Math.sin(angle) * .51, .46, Math.cos(angle) * .51, .6);
  }
  k.adopt(body.merged('cracker-half').rotateZ(-side * Math.PI / 2));
  const geometry = k.merged('jamboree-cracker');
  geometry.computeBoundingSphere();
  return geometry;
}
/** A gingerbread-sized party hat with a pom-pom, its brim on y = 0. Light enough for a crowd. */
export function partyHatGeometry(size: number, colour = 0x7445b8): THREE.BufferGeometry {
  const k = kit();
  k.add(new THREE.ConeGeometry(.42 * size, size, 12, 3, true).toNonIndexed(),
    p => Math.sin(Math.atan2(p.z, p.x) * 3 + p.y / size * 5) > 0 ? colour : PALETTE.gold, 0, size / 2, 0, .25);
  k.add(new THREE.IcosahedronGeometry(.17 * size, 0), PALETTE.ivory, 0, size * 1.04, 0, .3);
  const geometry = k.merged('jamboree-party-hat');
  geometry.computeBoundingSphere();
  return geometry;
}
/** A little dressed tree for the gingerbread ring dance. */
export function miniTree(k: Kit, x: number, y: number, z: number, height: number): void {
  k.cylinder(x, y + height * .08, z, height * .05, height * .065, height * .16, PALETTE.bark, 6);
  for (let tier = 0; tier < 3; tier++) {
    const radius = height * (.36 - tier * .09), base = y + height * (.14 + tier * .25);
    k.add(new THREE.ConeGeometry(radius, height * .42, 9), p => mix(PALETTE.pineDark, PALETTE.pineLight, (p.y - base) / (height * .42) + .2),
      x, base + height * .21, z);
    k.add(new THREE.ConeGeometry(radius * .8, height * .1, 9), PALETTE.snow, x, base + height * .4, z);
    for (let i = 0; i < 5; i++) {
      const angle = i * TAU / 5 + tier, r = radius * .78;
      k.add(new THREE.OctahedronGeometry(height * .035), [0xd8344a, 0xf2c14e, 0xa9d3f0, 0x8d5cc6][(i + tier) % 4]!,
        x + Math.sin(angle) * r, base + height * .07, z + Math.cos(angle) * r, .85);
    }
  }
  k.add(starGeometry(height * .09, height * .03), PALETTE.gold, x, y + height * 1.0, z, 1);
}
/** A wooden sled, runners along local Z, its deck at about a cookie's seat. */
export function sled(k: Kit, x: number, y: number, z: number, yaw: number, colour: number): void {
  const s = kit();
  for (const side of [-1, 1]) {
    s.tube([V(side * .17, .03, -.4), V(side * .17, .03, .3), V(side * .17, .09, .44), V(side * .17, .2, .48)], .02, PALETTE.iron, 5);
    for (const at of [-.25, .2]) s.rod([side * .17, .03, at], [side * .15, .16, at], .016, PALETTE.iron, 4);
  }
  for (let i = -1; i <= 1; i++) s.box(i * .11, .18, -.03, .1, .025, .74, i ? colour : mix(colour, 0xffffff, .25));
  s.box(0, .16, .3, .36, .02, .05, PALETTE.bark);
  k.adopt(s.merged('sled').rotateY(yaw).translate(x, y, z));
}
/** A marching drum on a little stand. */
export function drum(k: Kit, x: number, y: number, z: number, size: number): void {
  k.cylinder(x, y + size * .55, z, size * .34, size * .34, size * .42, 0xc8243a, 14);
  for (const h of [.34, .76]) band(k, y + size * h, size * .35, size * .028, PALETTE.gold, x, z);
  k.cylinder(x, y + size * .765, z, size * .32, size * .32, size * .012, PALETTE.ivory, 14);
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7, b = a + TAU / 14;
    k.rod([x + Math.sin(a) * size * .35, y + size * .36, z + Math.cos(a) * size * .35],
      [x + Math.sin(b) * size * .35, y + size * .74, z + Math.cos(b) * size * .35], size * .012, PALETTE.ivory, 3);
  }
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3;
    k.rod([x + Math.sin(a) * size * .2, y + size * .34, z + Math.cos(a) * size * .2], [x + Math.sin(a) * size * .34, y, z + Math.cos(a) * size * .34], size * .022, PALETTE.bark, 4);
  }
}
/** A brass horn resting bell-up. */
export function horn(k: Kit, x: number, y: number, z: number, size: number): void {
  turned(k, [[y, .05 * size], [y + .5 * size, .06 * size], [y + .72 * size, .13 * size], [y + .82 * size, .3 * size]], PALETTE.gold, x, z, 10);
  band(k, y + .82 * size, .3 * size, .02 * size, PALETTE.goldDeep, x, z);
}
/** A low wall of packed snow blocks, curving round the origin: half of a snowball fight. */
export function snowFort(k: Kit, x: number, y: number, z: number, yaw: number): void {
  const fort = kit();
  for (let row = 0; row < 2; row++) for (let i = -2; i <= 2 - row; i++) {
    const angle = (i + row * .5) * .36, r = 1.05;
    fort.box(Math.sin(angle) * r, .16 + row * .3, Math.cos(angle) * r, .36, .29, .3,
      p => mix(PALETTE.snowShade, PALETTE.snow, .4 + p.y * 1.2), angle);
  }
  for (let i = 0; i < 4; i++) snowBall(fort, -.34 + (i % 2) * .23 + (i > 2 ? .1 : 0), .1 + (i > 2 ? .17 : 0), .48 + (i % 3) * .1, .12, 1, i, 8, 6);
  k.adopt(fort.merged('snow-fort').rotateY(yaw).translate(x, y, z));
}
/** A glowing snow dot for the Sky Doodle: a star pressed flat into the snow. */
export function doodleDotGeometry(): THREE.BufferGeometry {
  const k = kit();
  k.add(new THREE.CylinderGeometry(.42, .46, .05, 14), 0xdff4ff, 0, .025, 0, .5);
  k.add(starGeometry(.34, .05).rotateX(-Math.PI / 2), 0xffe27a, 0, .07, 0, 1);
  const geometry = k.merged('jamboree-doodle-dot');
  geometry.computeBoundingSphere();
  return geometry;
}
/** A unit segment of glowing doodle line along local +Z, from the origin. */
export function doodleLineGeometry(): THREE.BufferGeometry {
  const k = kit();
  k.add(new THREE.BoxGeometry(.16, .06, 1), 0xfff1b0, 0, .05, .5, 1);
  const geometry = k.merged('jamboree-doodle-line');
  geometry.computeBoundingSphere();
  return geometry;
}
/** A little heart, for the hops the Jingle Jump still forgives. */
export function heartGeometry(size: number): THREE.BufferGeometry {
  const heart = new THREE.Shape();
  heart.moveTo(0, -.5);
  heart.bezierCurveTo(-.9, .1, -.55, .75, 0, .32);
  heart.bezierCurveTo(.55, .75, .9, .1, 0, -.5);
  const k = kit();
  k.add(new THREE.ExtrudeGeometry(heart, { depth: .24, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -.12).scale(size, size, size), 0xff5a7a, 0, 0, 0, .9);
  const geometry = k.merged('jamboree-heart');
  geometry.computeBoundingSphere();
  return geometry;
}
