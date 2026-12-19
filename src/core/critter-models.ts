import * as T from 'three';
import { kit, loft, bowParts, mix, starGeometry, type Kit } from '../world/winterlight-visuals';
import { CRITTERS, type Critter } from '../gameplay/jamboree';
import { band, snowflakeGeometry } from './wonder-models';
import { gumdrop } from './jamboree-models';

/** The six Cane Critters, built on the Snow Pals' chassis so the two families sit side by
 * side: the same round body, big head and bright eyes, about a metre tall before scaling. */

const milk = 0xfff6df, ink = 0x231837, gold = 0xffbc34;
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const sides = [-1, 1] as const;

function plume(k: Kit, points: T.Vector3[], width: number, color: number, tip: number, glow = 0) {
  const curve = new T.CatmullRomCurve3(points);
  k.tube(curve.getPoints(16), t => .002 + width * Math.pow(Math.sin(Math.PI * t), .68) * (1.28 - .63 * t),
    (_, i) => mix(color, tip, (i / 160) ** 2), 10, glow);
}
/** A cone standing on a round surface, pointing along `direction`. */
function spike(k: Kit, centre: T.Vector3, direction: T.Vector3, reach: number, radius: number, length: number, color: number, tip: number) {
  const d = direction.clone().normalize(), at = centre.clone().addScaledVector(d, reach + length * .4);
  const cone = new T.ConeGeometry(radius, length, 5).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d));
  k.add(cone, p => mix(color, tip, Math.max(0, p.clone().sub(at).dot(d) / length + .35)), at.x, at.y, at.z);
}

const FUR: Record<Critter, number> = { plum: 0x9a6fe0, gumdrop: 0x6fd65c, flurry: 0xf2f8ff, toffee: 0xd9913f, bubbles: 0xff8fca, comet: 0xfff3dc };
const SHADE: Record<Critter, number> = { plum: 0x4a2a86, gumdrop: 0x2f8a3a, flurry: 0x9cc4e6, toffee: 0x7a4420, bubbles: 0xc24f93, comet: 0xcbb893 };
const BELLY: Record<Critter, number> = { plum: 0xf3e6ff, gumdrop: 0xfff3a8, flurry: 0xd8efff, toffee: 0xffe9c4, bubbles: 0xffe1f1, comet: 0xfffaf0 };

function arm(id: Critter, side: number) {
  const k = kit(), s = side, fur = id === 'comet' ? 0x2b3a7c : FUR[id];
  const paw = { plum: 0xc9a8ff, gumdrop: 0xff9f45, flurry: 0xffffff, toffee: 0xffe9c4, bubbles: 0xffb3dc, comet: 0x1b2552 }[id];
  plume(k, [v(-.023 * s, .025, 0), v(.104 * s, -.097, .06), v(.153 * s, -.208, .122)], id === 'flurry' ? .11 : .093, fur, SHADE[id]);
  k.oval(.147 * s, -.183, .103, id === 'flurry' ? .17 : .134, .145, .142, paw, 0, true);
  if (id === 'plum' || id === 'flurry') {
    const pad = id === 'plum' ? 0xff9ec4 : 0x7cc3f0;
    k.oval(.147 * s, -.193, .17, .065, .052, .019, pad);
    for (const j of [-1, 0, 1]) k.oval(.147 * s + .031 * j, -.153 + .009 * Math.abs(j), .166, .02, .021, .012, pad);
  }
  if (id === 'gumdrop') for (const j of [-1, 0, 1]) k.oval(.147 * s + .05 * j, -.225, .15, .05, .05, .05, 0xffc56b);
  return k.merged(id + '-arm');
}

function body(id: Critter) {
  const k = kit(), accent = CRITTERS[id].color, fur = FUR[id], shade = SHADE[id];
  const wide = id === 'gumdrop' || id === 'bubbles';
  const ell = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, angle = 0, glow = 0) =>
    k.add(new T.SphereGeometry(.5, 22, 15).scale(w, h, d).rotateZ(angle), c, x, y, z, glow);
  loft(k, [[.076, .022, .026], [.103, .152, .15], [.195, .217, .211], [.301, .21, .207],
    [.399, .166, .16], [.474, .111, .111]], q => mix(fur, shade, .5 * (1 - q.y * 2)), 24);
  k.oval(0, .247, .116, .343, .314, .231, BELLY[id], 0, true);

  // Head. The hedgehog wears a spiny hood round a cream face; the lamb has a midnight face in a cloud of wool.
  const face = id === 'toffee' ? 0xffe9c4 : id === 'comet' ? 0x2b3a7c : fur;
  if (id === 'toffee') ell(0, .63, -.075, .62, .55, .46, 0x7a4420);
  ell(0, wide ? .59 : .605, id === 'toffee' ? .02 : 0, wide ? .68 : .591, wide ? .47 : .518, wide ? .5 : .497, face);
  if (id === 'flurry') ell(0, .575, .13, .42, .36, .27, 0xa9dcf7);

  // Feet.
  const foot = { plum: fur, gumdrop: 0xff9f45, flurry: 0xdcefff, toffee: 0xffe9c4, bubbles: 0xffb3dc, comet: 0x1b2552 }[id];
  for (const s of sides) {
    ell(s * .11, .091, .067, id === 'flurry' ? .2 : .16, .127, id === 'gumdrop' ? .28 : .233, foot, s * .14);
    if (id === 'gumdrop') for (const j of [-1, 0, 1]) k.oval(s * .11 + .05 * j, .06, .19, .06, .05, .07, 0xffc56b);
  }

  // Eyes: the frog's sit on top of its head, on little turrets.
  const eye = id === 'gumdrop' ? { x: .165, y: .86, z: .1 } : id === 'bubbles' ? { x: .17, y: .62, z: .195 } : { x: .108, y: .608, z: .243 };
  const iris = { plum: 0x39b889, gumdrop: 0xb0421f, flurry: 0x3f8fd6, toffee: 0x80424a, bubbles: 0x7b3fb0, comet: 0xf2a91e }[id];
  for (const s of sides) {
    if (id === 'gumdrop') { ell(s * eye.x, .8, .03, .25, .27, .25, fur); ell(s * eye.x, .85, .07, .17, .17, .12, milk); }
    if (id === 'comet') ell(s * eye.x, eye.y, eye.z - .012, .15, .17, .07, 0xfffaf0);
    ell(s * eye.x, eye.y, eye.z, .115, .141, .068, ink);
    ell(s * eye.x, eye.y - .02, eye.z + .026, .078, .076, .02, iris);
    ell(s * eye.x - .016, eye.y + .027, eye.z + .031, .046, .048, .017, 0xffffff);
    ell(s * eye.x + .024, eye.y - .022, eye.z + .036, .019, .018, .008, 0xfffaff);
    const blush = id === 'comet' ? 0xff8fa8 : id === 'gumdrop' ? 0xffb07a : 0xf57b82;
    ell(s * (wide ? .25 : .181), wide ? .55 : .525, wide ? .17 : .231, .072, .04, .024, blush);
  }

  // Mouths and noses.
  if (wide) {
    k.tube([v(-.17, .535, .215), v(-.09, .5, .25), v(0, .487, .262), v(.09, .5, .25), v(.17, .535, .215)], .008, ink, 6);
    for (const s of sides) ell(s * .035, .585, .245, .02, .015, .012, id === 'gumdrop' ? 0x2f8a3a : 0xc24f93);
  } else {
    const muzzle = id === 'comet' ? 0x3d4f9c : id === 'flurry' ? 0xd8efff : id === 'toffee' ? 0xfff3dc : milk;
    if (id === 'toffee') ell(0, .525, .25, .22, .17, .22, muzzle);
    else for (const s of sides) ell(.046 * s, .516, .225, .142, .126, .122, muzzle);
    const nose = id === 'toffee' ? { z: .36, w: .075, c: ink } : id === 'plum' ? { z: .288, w: .06, c: 0xff8fb5 } :
      id === 'comet' ? { z: .288, w: .08, c: 0xff9fb4 } : { z: .288, w: .073, c: 0x5b7fb5 };
    ell(0, .554, nose.z, nose.w, .05, .066, nose.c);
    const z = id === 'toffee' ? .345 : .285;
    k.tube([v(-.043, .499, z), v(-.02, .485, z - .001), v(0, .482, z - .001), v(.02, .485, z - .001), v(.043, .499, z)], .0065, ink, 6);
  }

  if (id === 'plum') {
    for (const s of sides) {
      plume(k, [v(.13 * s, .68, .01), v(.235 * s, .8, 0), v(s * .3, 1.0, -.02)], .13, fur, shade);
      plume(k, [v(.155 * s, .72, .08), v(.235 * s, .8, .075), v(s * .283, .94, .04)], .06, 0xff9ec4, milk);
      for (const j of [-1, 0, 1]) k.tube([v(s * .1, .522 + .012 * j, .262), v(s * .33, .535 + .05 * j, .2)], .0045, milk, 4);
    }
    for (const j of [-1, 0, 1]) ell(.07 * j, .845 - .012 * Math.abs(j), .08, .034, .03, .11, shade);
    plume(k, [v(0, .17, -.138), v(.22, .2, -.31), v(.35, .43, -.3), v(.27, .64, -.24)], .075, fur, gold, .2);
    k.add(starGeometry(.075, .022), gold, .26, .7, -.23, .9);
    k.add(starGeometry(.07, .02), gold, 0, .765, .215, .85);
  } else if (id === 'gumdrop') {
    gumdrop(k, 0, .79, -.04, .23, 0xff5a64, .45);
    for (let i = 0; i < 9; i++) {
      const a = 2.2 + i * .34, h = .2 + (i % 3) * .1;
      k.add(new T.OctahedronGeometry(.018), 0xffffff, Math.sin(a) * .215, h, Math.cos(a) * .2, .5);
    }
    for (const s of sides) ell(s * .2, .7, -.12, .1, .08, .08, 0x9aea7a);
  } else if (id === 'flurry') {
    for (const s of sides) {
      // Ice horns, cheek ruffs and a shaggy brow.
      k.tube([v(.13 * s, .8, -.03), v(.2 * s, .93, -.05), v(.29 * s, .99, -.05), v(.31 * s, 1.1, -.04)], t => .05 - .042 * t, 0x8fd2ff, 8, .6);
      for (const j of [0, 1, 2]) plume(k, [v(.24 * s, .58 - .07 * j, .02), v(.34 * s, .56 - .09 * j, .0), v(.4 * s, .47 - .1 * j, -.02)], .07, fur, 0xc9e6fb);
      plume(k, [v(.06 * s, .74, .2), v(.14 * s, .76, .22), v(.21 * s, .71, .2)], .045, fur, 0xc9e6fb);
    }
    for (const j of [-2, -1, 0, 1, 2]) plume(k, [v(.06 * j, .82, 0), v(.085 * j, .93, -.02), v(.11 * j, 1.0 - .03 * Math.abs(j), -.07)], .075, fur, 0xc9e6fb);
    k.adopt(snowflakeGeometry(.085).translate(0, .26, .236));
  } else if (id === 'toffee') {
    const head = v(0, .63, -.075), torso = v(0, .28, -.03);
    for (let row = 0; row < 5; row++) for (let j = -3; j <= 3; j++) {
      // Rows of spines sweep from the brow over the crown and down the back.
      const lift = 1.25 - row * .5, swing = j * (.34 + row * .02) + (row % 2 ? .17 : 0);
      const d = v(Math.sin(swing) * Math.cos(lift * .55), Math.sin(lift), -Math.cos(swing) * Math.cos(lift * .55) - .25);
      if (d.z > .12 && d.y < .7) continue;
      spike(k, head, d, .25, .058, .2, 0x5a2f1a, 0xf0a043);
    }
    for (let row = 0; row < 3; row++) for (let j = -2; j <= 2; j++) {
      const swing = j * .5 + (row % 2 ? .25 : 0), d = v(Math.sin(swing), .35 - row * .3, -Math.cos(swing));
      spike(k, torso, d, .19, .052, .17, 0x5a2f1a, 0xf0a043);
    }
    for (const s of sides) { ell(s * .21, .8, .07, .13, .13, .06, 0xd9913f); ell(s * .21, .8, .095, .075, .075, .03, 0xffc79a); }
  } else if (id === 'bubbles') {
    for (const s of sides) for (const j of [-1, 0, 1]) {
      // Feathery gills fan out from behind each cheek.
      plume(k, [v(s * .3, .62 + j * .05, -.03), v(s * .45, .66 + j * .11, -.07), v(s * (.56 + .02 * j), .73 + j * .18, -.11)],
        .062, 0x45d6cf, 0xff6fb4, .55);
    }
    plume(k, [v(0, .15, -.14), v(0, .19, -.4), v(0, .34, -.6), v(0, .52, -.66)], .12, fur, 0x45d6cf, .3);
    for (const [x, y, z, r] of [[.1, .93, .04, .085], [-.07, 1.02, 0, .055], [.2, 1.05, -.03, .04]] as const) {
      k.add(new T.SphereGeometry(r, 12, 9), 0xd6fbff, x, y, z, .85);
      k.add(new T.SphereGeometry(r * .28, 6, 4), 0xffffff, x - r * .4, y + r * .45, z + r * .7, 1);
    }
    for (const s of sides) for (const j of [0, 1]) ell(s * (.1 + j * .05), .7 - j * .02, .21 - j * .02, .02, .018, .01, 0xe0559f);
  } else {
    // Comet: a woolly lamb with a star on its brow and a comet for a tail.
    const wool = 0xfffaf0;
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9;
      ell(Math.sin(a) * .15, .28 + (i % 2) * .07, Math.cos(a) * .15 - .03, .2, .19, .2, mix(wool, 0xe6d8bd, (i % 3) * .2));
    }
    for (const [x, y, z, r] of [[0, .86, .06, .24], [.15, .83, -.02, .2], [-.15, .83, -.02, .2], [0, .8, -.17, .26], [.19, .7, -.15, .2],
      [-.19, .7, -.15, .2], [0, .64, -.24, .22], [.09, .89, -.1, .17], [-.09, .89, -.1, .17]] as const) ell(x, y, z, r, r * .92, r, wool);
    for (const s of sides) {
      plume(k, [v(.24 * s, .7, .02), v(.37 * s, .68, .03), v(.45 * s, .56, .05)], .085, 0x2b3a7c, 0x1b2552);
      plume(k, [v(.26 * s, .69, .05), v(.37 * s, .67, .06), v(.43 * s, .58, .075)], .04, 0xff9fb4, 0xffd0da);
    }
    k.add(starGeometry(.085, .026), gold, 0, .735, .235, 1);
    k.add(starGeometry(.1, .03), gold, 0, .3, -.3, 1);
    for (const j of [-1, 0, 1]) {
      plume(k, [v(0, .3, -.3), v(.07 * j, .42, -.46), v(.13 * j, .62, -.56), v(.16 * j, .86 - .06 * Math.abs(j), -.6)], .05, gold, 0xffffff, .75);
    }
  }

  // Everyone wears a festival scarf in their cane's colours.
  const scarf = id === 'toffee' ? 0x5a2f1a : id === 'flurry' ? 0x4aa8e8 : id === 'comet' ? 0x2b3a7c : id === 'gumdrop' ? 0xffe14d :
    id === 'plum' ? 0xffd45a : 0x45d6cf;
  band(k, .388, .185, .048, scarf); band(k, .355, .187, .018, id === 'plum' || id === 'gumdrop' ? accent : gold);
  if (id === 'bubbles' || id === 'toffee') bowParts(k, 0, .371, .246, .195, id === 'toffee' ? 0xf0a043 : 0xff6fb4);
  else k.add(starGeometry(.062, .021), id === 'flurry' ? 0xffffff : gold, 0, .348, .237, .5);
  return k.merged('critter-' + id);
}

export function critterModel(id: Critter, material: T.Material) {
  const root = new T.Group(), trunk = new T.Mesh(body(id), material);
  root.name = 'cane-critter-' + id;
  root.add(trunk);
  const arms = sides.map(s => {
    const limb = new T.Mesh(arm(id, s), material);
    limb.position.set(.161 * s, .325, 0); root.add(limb);
    return limb;
  });
  return { root, flap(phase: number) {
    for (const [i, limb] of arms.entries()) limb.rotation.z = sides[i]! * (.32 + .28 * Math.sin(phase + (id === 'gumdrop' ? i * Math.PI : 0)));
  }, dispose() {
    trunk.geometry.dispose();
    for (const limb of arms) limb.geometry.dispose();
  } };
}
export type CritterModel = ReturnType<typeof critterModel>;
