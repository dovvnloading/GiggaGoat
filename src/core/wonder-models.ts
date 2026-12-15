import * as THREE from 'three';
import { BAUBLES, MERRY_BULBS, PALETTE, WARM_BULBS, bowParts, candyCane, evergreen, gift, hash01, kit, lantern, lightString,
  loft, mix, sleighHull, snowBall, snowDrift, starGeometry, wreathGeometry, type Kit } from '../world/winterlight-visuals';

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

export function gingerbreadGeometry(seed = 0): THREE.BufferGeometry {
  const k = kit(), dough = new THREE.Shape();
  const ribbons = [W.mint, W.scarlet, 0x8f4fc6, W.navy, 0xe34175, 0x14a1ac, 0xe33b2e];
  const ribbon = ribbons[seed % ribbons.length]!;
  const laughing = seed === 2 || seed === 4;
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
  k.add(new THREE.ExtrudeGeometry(dough, { depth: .073, bevelThickness: .012, bevelSize: .011, bevelSegments: 1,
    curveSegments: 6 }), p => mix(W.gingerDark, W.gingerLight, Math.abs(p.z) * 19), 0, 0, -.0365);
  k.tube(dough.getPoints(4).map(p => new THREE.Vector3(p.x * .946, .323 + (p.y - .323) * .953, .052)),
    .008, W.icing, 5);
  for (const s of [-1, 1]) {
    if (laughing || (seed === 0 && s > 0) || (seed === 6 && s < 0)) {
      const lid = new THREE.QuadraticBezierCurve3(new THREE.Vector3(.052 * s - .023, .54, .056),
        new THREE.Vector3(.052 * s, .581, .056), new THREE.Vector3(.052 * s + .023, .54, .056));
      k.tube(lid.getPoints(8), .009, W.black, 6);
    } else {
      k.oval(.051 * s, .546, .054, .038, .047, .025, W.black);
      k.oval(.051 * s - .004, .553, .068, .013, .013, .006, W.icing);
    }
    k.oval(.086 * s, .511, .051, .041, .026, .013, W.rose);
    for (const [x, y, dx, dy] of [[.213, .39, .015, -.047], [.116, .098, .05, .024]] as const) {
      const path: THREE.Vector3[] = [];
      for (let i = -3; i <= 3; i++) {
        path.push(new THREE.Vector3(s * (x + i / 3 * dx + (i % 2 ? -.006 : .006)), y + i / 3 * dy, .053));
      }
      k.tube(path, .009, W.icing, 4);
    }
  }
  if (laughing) {
    k.oval(0, .487, .057, .088, .068, .022, W.black);
    k.oval(0, .473, .068, .051, .023, .008, W.rose);
  } else {
    const smile = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.053, .496, .053),
      new THREE.Vector3(.003, seed === 3 ? .453 : .431, .053), new THREE.Vector3(.056, .505, .053));
    k.tube(smile.getPoints(9), .009, W.black, 5);
  }
  if (seed === 2 || seed === 6) {
    bowParts(k, seed === 2 ? .099 : -.099, .616, .073, .123, ribbon, false);
    for (let i = -2; i <= 2; i++) k.oval(i * .034, .394 + .006 * i * i, .055, .044, .044, .021, W.icing);
  } else {
    bowParts(k, 0, .404, .072, .164, ribbon);
  }
  if (seed === 3 || seed === 4) {
    const frosting = Array.from({ length: 21 }, (_, j) => {
      const x = (j - 10) / 10;
      return new THREE.Vector3(.109 * x, .614 - .026 * x * x + .009 * Math.cos(3 * Math.PI * x), .055);
    });
    k.tube(frosting, .012, W.icing, 6);
  }
  const gum = [W.scarlet, W.mint, W.icing, 0xf2b632];
  for (let i = 0; i < 3; i++) {
    const colour = gum[(i + seed) % 4]!;
    if (seed % 2) k.oval(0, .31 - i * .062, .057, .046, .046, .024, colour);
    else k.add(starGeometry(.03, .015), colour, 0, .31 - i * .062, .057);
  }
  const g = k.merged('gingerbread-runner'); g.computeBoundingSphere();
  return g;
}

export interface ReindeerParts { body: THREE.BufferGeometry; leg: THREE.BufferGeometry; hips: readonly THREE.Vector3[] }
/** The stride pivots stay fixed. Sections along the spine shape the haunch,
 * narrow flank and deep chest without a seam at the shoulder. */
export function reindeerParts(ribbon: number = W.scarlet, ice = false): ReindeerParts {
  const k = kit(), torso = kit();
  const fur = ice ? W.ice : 0xa7552b, dark = ice ? W.iceDeep : W.furDark;
  const cream = ice ? W.iceGlow : W.cream, glow = ice ? .45 : 0;
  loft(torso, [[-1, .01, .01, 0, -1.04], [-.92, .22, .28, 0, -1.04], [-.68, .39, .415, 0, -1.05],
    [-.42, .38, .39, 0, -1.04], [-.08, .31, .34, 0, -1.04], [.26, .36, .414, 0, -1.015],
    [.54, .4, .48, 0, -1.055], [.71, .33, .414, 0, -1.068], [.84, .18, .28, 0, -1.06], [.9, 0, 0, 0, -1.07]],
    p => mix(cream, fur, (-p.z - .72) * 4), 16, glow);
  k.adopt(torso.merged('chest').rotateX(Math.PI / 2));
  loft(k, [[.93, .2, .23, 0, .59], [1.09, .349, .345, 0, .57], [1.29, .303, .294, 0, .648],
    [1.52, .214, .224, 0, .793], [1.76, .18, .173, 0, .86]], p => mix(fur, cream, (p.z - .79) * 5.1), 16, glow);
  loft(k, [[1.398, .04, .03, 0, 1.05], [1.46, .179, .265, 0, 1.05], [1.55, .258, .33, 0, .979],
    [1.72, .286, .298, 0, .931], [1.85, .247, .244, 0, .89], [1.93, .14, .14, 0, .878], [1.96, 0, 0, 0, .873]],
    p => mix(dark, fur, (p.y - 1.43) * 3.8), 18, glow);
  k.oval(0, 1.54, 1.221, .421, .271, .34, cream);
  k.add(new THREE.SphereGeometry(.105, 12, 8).scale(1, .78, .81), ice ? W.iceDeep : W.scarlet, 0, 1.61, 1.355, .34);
  k.oval(-.033, 1.645, 1.418, .042, .027, .025, W.icing);
  for (const s of [-1, 1]) {
    const ear = kit();
    loft(ear, [[0, .057, .047], [.17, .113, .066], [.278, .086, .047], [.395, 0, 0]], fur, 10, glow);
    ear.oval(0, .19, .051, .152, .29, .057, ice ? W.iceDeep : 0xf59d83);
    k.adopt(ear.merged('ear').rotateZ(-s * .99).translate(s * .186, 1.76, .842));
    k.oval(s * .184, 1.703, 1.137, .117, .154, .085, W.black, s * .58);
    k.oval(s * .19, 1.733, 1.174, .04, .042, .034, W.icing);
    const beam = new THREE.CatmullRomCurve3([[.135, 1.85, .83], [.179, 2, .74], [.41, 2.13, .598],
      [.56, 2.306, .551], [.5, 2.48, .63]].map(([x, y, z]) => new THREE.Vector3(s * x!, y!, z!)));
    k.tube(beam.getPoints(14), t => .067 * (1 - t ** 2) + .003, cream, 7, glow);
    for (const [t, dx, dy, dz] of [[.22, .056, .196, .18], [.49, -.045, .241, .09], [.65, .187, .174, -.116]] as const) {
      const base = beam.getPoint(t), tip = base.clone().add(new THREE.Vector3(s * dx, dy, dz));
      k.tube(new THREE.QuadraticBezierCurve3(base, base.clone().lerp(tip, .62).add(new THREE.Vector3(-s * .036, 0, 0)), tip)
        .getPoints(5), u => .042 - .04 * u, cream, 6, glow);
    }
    for (const [y, z] of [[1.24, -.68], [1.18, -.49], [1.29, -.53]] as const) {
      k.oval(s * (y > 1.28 ? .306 : .35), y, z, .058, .076, .098, cream);
    }
  }
  loft(k, [[1, .035, .024, 0, -.955], [1.164, .141, .168, 0, -1.023], [1.312, .084, .11, 0, -1.064],
    [1.411, 0, 0, 0, -1.112]], cream, 10);
  if (!ice) {
    const collar = kit();
    loft(collar, [[-.078, .28, .273], [-.05, .281, .285], [.051, .273, .28], [.079, .262, .27]],
      (_, i) => i < 20 || i >= 60 ? PALETTE.gold : ribbon, 20);
    k.adopt(collar.merged('collar').rotateX(.49).translate(0, 1.42, .714));
    k.add(new THREE.IcosahedronGeometry(.097, 1), PALETTE.gold, 0, 1.22, .991, .22);
    k.oval(0, 1.193, 1.08, .045, .052, .021, dark);
  }
  const body = k.merged('reindeer-body'), l = kit();
  loft(l, [[-.745, .056, .07], [-.651, .062, .059, 0, -.041], [-.413, .072, .071, 0, -.064],
    [-.318, .098, .104, 0, -.043], [-.14, .122, .149], [.053, .171, .187], [.23, .136, .129], [.302, 0, 0]],
    p => p.y < -.53 ? dark : fur, 10, glow);
  loft(l, [[-.852, 0, 0], [-.852, .085, .117, 0, .035], [-.801, .087, .113, 0, .036],
    [-.713, .067, .072], [-.691, .038, .032]], ice ? W.iceDeep : W.hoof, 10, glow);
  const leg = l.merged('reindeer-leg');
  body.computeBoundingSphere(); leg.computeBoundingSphere();
  return { body, leg, hips: [new THREE.Vector3(-.22, .86, .62), new THREE.Vector3(.22, .86, .62),
    new THREE.Vector3(-.22, .86, -.62), new THREE.Vector3(.22, .86, -.62)] };
}

/** A bronze hand-bell on a pivot: the rim hangs 0.72 m below its crown at the origin. */
export function bellGeometry(colour: number = W.bronze, size = 1): THREE.BufferGeometry {
  const k = kit(), edge = mix(colour, W.cream, .48), dark = mix(colour, W.black, .42);
  // Turn the inside as well as the skirt. The moving clapper is visible from below.
  const wall = [[0, -.02], [.095, -.02], [.16, -.062], [.19, -.12], [.2, -.25], [.225, -.39], [.28, -.53],
  [.36, -.63], [.405, -.66], [.414, -.7], [.39, -.72], [.35, -.71], [.303, -.64], [.24, -.55], [.16, -.36], [.13, -.13], [0, -.09]];
  k.add(new THREE.LatheGeometry(wall.map(([r, y]) => new THREE.Vector2(r, y)), 28), p =>
    mix(colour, edge, .35 + .3 * Math.sin(p.y * 12 + p.x * 5)), 0, 0, 0, .17);
  for (const [h, r] of [[-.135, .19], [-.19, .196], [-.56, .304], [-.67, .403]] as const) band(k, h, r, .015, edge);
  k.add(new THREE.TorusGeometry(.068, .022, 7, 16), dark, 0, .032, 0);
  k.rod([0, -.06, 0], [0, -.75, 0], .024, dark, 7);
  k.oval(0, -.75, 0, .175, .18, .175, dark);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    k.add(starGeometry(.07, .024).rotateX(-.28).rotateY(a), edge, .23 * Math.sin(a), -.39, .23 * Math.cos(a), .28);
  }
  return k.merged('wonder-bell').scale(size, size, size);
}

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const gold = PALETTE.gold, snow = PALETTE.snow;
export function band(k: Kit, y: number, r: number, wire: number, colour: number, x = 0, z = 0): void {
  k.add(new THREE.TorusGeometry(r, wire, 6, 24).rotateX(Math.PI / 2), colour, x, y, z, .16);
}
export function turned(k: Kit, rings: readonly (readonly [number, number])[], colour: number, x = 0, z = 0, sides = 16): void {
  loft(k, rings.map(([h, r]) => [h, r, r, x, z] as const), colour, sides);
  for (const end of [0, 1]) {
    const [y, r] = rings[end ? rings.length - 1 : 0]!;
    k.add(new THREE.CircleGeometry(r, sides).rotateX(end ? -Math.PI / 2 : Math.PI / 2).rotateY(Math.PI / 2), colour, x, y, z);
  }
}

/** Airmail parcels hang from eight individually billowed silk gores. */
export function parachuteGeometry(colour: number, ribbon: number): THREE.BufferGeometry {
  const k = kit();
  gift(k, 0, -.26, 0, .44, .4, .44, colour, ribbon, 0);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const p: number[] = [], indices: number[] = [], seam: THREE.Vector3[] = [];
    for (let row = 0; row <= 6; row++) for (let j = 0; j <= 4; j++) {
      const t = row / 6, u = j / 4, theta = a + u * Math.PI / 4, fullness = Math.sin(u * Math.PI);
      const r = (.595 + .052 * fullness) * Math.sin(t * 1.49);
      const v = new THREE.Vector3(r * Math.sin(theta), .703 + .48 * Math.cos(t * 1.47)
        + fullness * (.065 * Math.sin(t * Math.PI) - .081 * t ** 6), r * Math.cos(theta));
      p.push(v.x, v.y, v.z);
      if (row === 6) seam.push(v);
      if (row && j) {
        const q = row * 5 + j;
        indices.push(q - 6, q - 5, q, q, q - 1, q - 6);
      }
    }
    const silk = new THREE.BufferGeometry();
    silk.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); silk.setIndex(indices);
    k.add(silk, q => mix(i % 2 ? W.cream : colour, ribbon, Math.max(0, 1 - q.y) * .54));
    k.tube(seam, .012, PALETTE.gold, 4);
    k.rod([Math.sin(a) * .22, .147, Math.cos(a) * .22], [seam[0]!.x, seam[0]!.y, seam[0]!.z], .008, W.cream, 4);
  }
  k.add(new THREE.IcosahedronGeometry(.073, 1), PALETTE.gold, 0, 1.2, 0, .4);
  return k.merged('wonder-parachute-parcel');
}

export function sleighGeometry(): THREE.BufferGeometry {
  const k = kit();
  k.adopt(sleighHull().scale(.64, 1.04, .71).rotateY(-Math.PI / 2));
  loft(k, [[.54, .32, .29, 0, -.423], [.72, .46, .418, 0, -.42], [1.09, .49, .39, .028, -.45],
  [1.36, .33, .28, .091, -.54], [1.424, .198, .19, .117, -.563], [1.526, .278, .262, .135, -.57]],
    p => mix(0x4d1332, W.scarlet, p.y * .7), 14);
  bowParts(k, .12, 1.382, -.286, .465, PALETTE.gold);
  for (const s of [-1, 1]) {
    gift(k, s * .213, .63, .291, .39, s > 0 ? .44 : .603, .433, s > 0 ? W.mint : W.navy, PALETTE.gold, s * .101);
    gift(k, s * .129 + .122, 1.411, -.55, .235, s > 0 ? .27 : .37, .247, s > 0 ? PALETTE.pine : W.navy, PALETTE.ivory, s * .16);
    lightString(k, [new THREE.Vector3(s * .57, 1.234, -1.013), new THREE.Vector3(s * .57, .855, .063),
    new THREE.Vector3(s * .57, 1.069, .945)], { spacing: .26, sag: .039, bulb: .038, palette: WARM_BULBS });
  }
  k.adopt(wreathGeometry(.299, 19).translate(0, .766, .954));
  const g = k.merged('wonder-sleigh'); g.computeBoundingSphere();
  return g;
}

/** A holly hedge run of the given length (along X), 2.3 m tall with snow along its crown. */
export function hedge(k: Kit, x: number, y: number, z: number, length: number, horizontal: boolean, seed: number): void {
  const local = kit(), count = Math.ceil(length / .77);
  // Continuous clipped boxwood under layers of folded, toothed leaves. Keep the deep
  // green backing inside the maze wall even where two runs meet at right angles.
  const leafPositions: number[] = [], leafIndices: number[] = [];
  const leaf = (u: number, h: number, face: number, a: number, span: number, depth: number) => {
    const base = leafPositions.length / 3;
    for (const [t, width] of [[0,.009],[.21,.175],[.335,.316],[.395,.199],[.537,.19],
      [.649,.31],[.69,.15],[.82,.131],[1,.002]] as const) {
      const fold = Math.sin(t * Math.PI);
      for (const j of [-1, 0, 1]) {
        const lx = u + span * (Math.sin(a) * t + Math.cos(a) * width * j);
        const ly = h + span * (Math.cos(a) * t - Math.sin(a) * width * j);
        leafPositions.push(lx, Math.min(ly, crest(lx) - .087),
          face * (depth + span * (.145 * fold + .095 * t - .089 * Math.abs(j) * fold)));
        const n = leafPositions.length / 3 - 1;
        if (j > -1 && n >= base + 3) leafIndices.push(n - 4, n - 1, n, n, n - 3, n - 4);
      }
    }
  };
  const crest = (u: number) => 2.18 + .068 * Math.sin(u * 3.2 + seed) + .041 * Math.sin(7 * u - seed);
  for (let i = 0; i < count; i++) {
    const w = length / count, u = (i + .5) * w - length / 2, h = crest(u);
    loft(local, [[-.08, w * .67, .34, u], [.31, w * .77, .465, u], [1.16, w * .73, .447, u],
      [1.83, w * .79, .461, u], [h, w * .69, .398, u], [h + .07, w * .35, .25, u]],
      p => mix(W.hollyDark, W.holly, .22 + p.y * .22 + hash01(seed + p.x * 9 + p.z) * .22), 12);
    for (const s of [-1, 1]) {
      for (let row = 0; row < 7; row++) {
        const t = i * 72 + seed + s * 18 + row * 3;
        const cx = u + (hash01(t) - .5) * .34, cy = .145 + row * .274 + .094 * hash01(t + 1);
        for (let b = -2; b <= 2; b++) {
          leaf(cx, cy, s, b * .659 + .44 * Math.sin(t + b), .298 + hash01(t + b) * .177, .444 + .028 * hash01(t - b));
        }
      }
      const v = .66 + hash01(seed + i * 41 + s) * 1.185;
      for (let b = 0; b < 6; b++) leaf(u, v, s, b * Math.PI / 3 + .22, .343, .514);
      for (const b of [-1, 0, 1]) {
        const berryY = v + (b ? 0 : .095);
        local.oval(u + b * .091, berryY, s * .596, .136, .145, .141, b === -1 ? W.scarlet : 0xe23949);
        local.oval(u + b * .091 - .023, berryY + .034, s * .651, .028, .026, .023, W.cream);
      }
    }
  }
  const leaves = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(leafPositions, 3));
  leaves.setIndex(leafIndices);
  local.add(leaves, (p, i) => {
    const tint = hash01(seed + Math.floor(i / 27) * 7) * .49 + .16 * p.y;
    return mix(W.hollyDark, i % 3 === 1 ? 0x569f66 : 0x31784a, .21 + tint);
  });
  // A single wind-sculpted cap follows the entire run, with snow curling over either edge.
  const cover: number[] = [], index: number[] = [], steps = count * 8;
  for (let i = 0; i <= steps; i++) {
    const u = (i / steps - .5) * length;
    for (let j = 0; j <= 12; j++) {
      const a = j * Math.PI / 12, edge = Math.abs(Math.cos(a));
      const sag = Math.pow(.5 + .5 * Math.cos(8.3 * u + seed + Math.cos(a) * 2.26), 3);
      cover.push(u, crest(u) + .226 * Math.sin(a) - edge ** 5 * (.057 + .174 * sag), .588 * Math.cos(a));
      const n = i * 13 + j;
      if (i && j) index.push(n - 14, n - 1, n, n, n - 13, n - 14);
    }
  }
  const cap = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cover, 3));
  cap.setIndex(index);
  local.add(cap, p => mix(PALETTE.snowShade, snow, THREE.MathUtils.clamp(.68 + (p.y - crest(p.x)) * 2, 0, 1)));
  for (const side of [-1, 1]) local.oval(side * length / 2, crest(side * length / 2), 0, .658, .436, 1.148, snow, 0, true);
  k.adopt(local.merged('holly-wall').rotateY(horizontal ? 0 : Math.PI / 2).translate(x, y, z));
}

export function heartPlinth(k: Kit): void {
  turned(k, [[0, .74], [.09, .74], [.16, .61], [.23, .58], [.42, .46], [.53, .47], [.62, .66], [.71, .66]], W.navy);
  for (const [y, r] of [[.12, .69], [.26, .56], [.62, .65], [.72, .64]] as const) band(k, y, r, .028, gold);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    k.add(new THREE.OctahedronGeometry(.115).scale(.66, 1.24, .56).rotateY(a), i % 2 ? W.mint : W.rose, .51 * Math.sin(a), .414, .51 * Math.cos(a), .5);
  }
  k.oval(0, .71, 0, 1.22, .17, 1.22, snow);
  band(k, .79, .4, .027, W.mint);
}

export function bigStarGeometry(radius = .55): THREE.BufferGeometry {
  const k = kit();
  k.add(starGeometry(radius, .31 * radius, .48), PALETTE.goldDeep, 0, 0, 0, .55);
  for (const s of [-1, 1]) {
    k.add(starGeometry(radius * .87, .25 * radius, .45), gold, 0, 0, s * .1 * radius, .95);
    k.add(new THREE.OctahedronGeometry(radius * .34).scale(1, 1, .64), W.cream, 0, 0, s * .19 * radius, 1.25);
  }
  return k.merged('wonder-star');
}

export function crookPost(k: Kit, x: number, y: number, z: number, yaw: number): void {
  const p = kit(), pts = [V(0, .08)];
  for (let i = 0; i <= 14; i++) {
    const a = i * Math.PI / 14; pts.push(V(.2 - .2 * Math.cos(a), 2.04 + .25 * Math.sin(a)));
  }
  p.tube(pts, .046, W.silverDeep, 9);
  turned(p, [[0, .17], [.18, .15], [.22, .1], [.38, .065], [1.63, .052], [1.7, .09], [1.78, .07]], W.navy);
  for (const h of [.22, 1.7, 1.77]) band(p, h, h < 1 ? .1 : .081, .02, gold);
  bowParts(p, 0, 1.72, .068, .29, W.scarlet);
  p.oval(0, .03, 0, .56, .16, .53, snow);
  k.adopt(p.merged('maze-crook').rotateY(yaw).translate(x, y, z));
}

export function bellFrame(k: Kit, x: number, y: number, z: number, yaw: number, rim: number): void {
  const p = kit();
  for (const s of [-1, 1]) {
    const u = s * .95;
    turned(p, [[0, .146], [.28, .135], [.38, .082], [1.86, .068], [2.04, .1], [2.41, .095], [2.5, .14], [2.66, .07]], W.timber, u);
    for (const h of [.32, 1.95, 2.5]) band(p, h, .112, .024, gold, u);
    p.tube([V(u, 1.65), V(u * .91, 2.04), V(.65 * s, 2.3), V(.3 * s, 2.44)], .045, W.bronze, 7);
    p.oval(u, 2.67, 0, .24, .18, .24, snow);
    p.oval(u, .05, 0, .44, .17, .42, snow);
  }
  const rail = [V(-1.1, 2.45), V(-.7, 2.49), V(0, 2.56), V(.7, 2.49), V(1.1, 2.45)];
  p.tube(rail, .119, W.timberDark, 8);
  p.tube(rail.map(v => v.clone().add(V(0, .094))), .092, snow, 8);
  p.cylinder(0, 2.435, 0, .065, .04, .16, gold);
  bowParts(p, 0, 2.54, .135, .5, rim);
  p.cylinder(0, .034, 0, .8, .86, .076, W.navy, 32);
  p.cylinder(0, .08, 0, .69, .72, .03, rim, 32, .38);
  band(p, .09, .765, .038, gold);
  p.add(starGeometry(.39, .017).rotateX(-Math.PI / 2), W.cream, 0, .099, 0, .22);
  k.adopt(p.merged('carol-belfry').rotateY(yaw).translate(x, y, z));
}

export function podium(k: Kit, x: number, y: number, z: number, yaw: number): void {
  const stand = kit(), book = kit();
  turned(stand, [[0, .34], [.06, .34], [.12, .21], [.2, .105], [.32, .057], [.91, .05], [1, .11], [1.13, .12]], W.navy);
  for (const h of [.1, .28, .95]) band(stand, h, h === .1 ? .26 : .08, .018, gold);
  for (const s of [-1, 1]) {
    const leaf = kit();
    leaf.box(0, 0, 0, .49, .61, .045, W.scarlet);
    leaf.box(0, 0, .035, .45, .56, .045, W.cream);
    for (const line of [-1, 1]) {
      const cy = line * .122;
      for (let n = -2; n <= 2; n++) leaf.box(0, cy + n * .026, .061, .38, .006, .004, W.bronze);
      for (let n = -2; n <= 2; n++) {
        const h = cy + .039 * Math.sin(n * 2 + line + s);
        leaf.oval(n * .074, h, .067, .046, .035, .014, W.navy);
        leaf.box(n * .074 + .016, h + .041, .067, .01, .08, .009, W.navy);
      }
    }
    book.adopt(leaf.merged('sheet').rotateY(-s * .24).translate(s * .236, 0, .056));
  }
  book.box(0, -.301, .064, 1.04, .041, .22, gold);
  book.box(0, -.1, .072, .034, .58, .014, W.scarlet);
  stand.adopt(book.merged('carols').rotateX(-.62).translate(0, 1.21, 0));
  k.adopt(stand.merged('music-stand').rotateY(yaw).translate(x, y, z));
}

/** Each rider is posed about the saddle, then mounted on its pole. */
function carouselGoat(body: number, saddle: number): THREE.BufferGeometry {
  const g = kit();
  g.oval(0, 0, 0, .45, .48, .86, body, 0, true);
  loft(g, [[-.12, .16, .14, 0, .28], [.13, .19, .16, 0, .32], [.36, .12, .12, 0, .43], [.53, .11, .1, 0, .47]], body);
  g.oval(0, .46, .5, .34, .32, .37, body);
  g.oval(0, .405, .655, .24, .17, .18, W.belly);
  g.oval(0, .435, .739, .105, .06, .043, W.hoof);
  g.tube([V(0, .39, .65), V(0, .299, .62), V(0, .202, .58)], t => .075 * (1 - t) + .005, body, 7);
  g.tube([V(0, .06, -.35), V(0, .15, -.51), V(0, .25, -.54)], t => .065 - .053 * t, body, 7);
  g.oval(0, .14, -.04, .5, .27, .43, saddle);
  g.oval(0, .233, -.04, .43, .12, .35, W.timberDark);
  for (const s of [-1, 1]) {
    g.oval(.132 * s, .49, .6, .054, .073, .059, W.black);
    g.oval(.145 * s, .505, .623, .018, .021, .018, snow);
    g.tube([V(.08 * s, .55, .45), V(.11 * s, .68, .37), V(.15 * s, .72, .23), V(.15 * s, .69, .14)], t => .052 - .047 * t, gold, 7);
    g.tube([V(.1 * s, .52, .46), V(.235 * s, .565, .42), V(.31 * s, .59, .385)], t => .063 - .05 * t, body, 6);
    g.tube([V(.18 * s, .18, .135), V(.252 * s, .016, -.04), V(.18 * s, .18, -.235)], .018, gold, 5);
    for (const f of [-1, 1]) {
      const knee = V(.138 * s, -.31 + .095 * f, .409 * f + .085 * s);
      const foot = V(.146 * s, -.51 + .06 * f + .043 * s, .39 * f + .082 * s - .13);
      g.tube([V(.13 * s, -.04, f * .264), knee, foot], t => .095 - .053 * t, body, 8);
      g.oval(foot.x, foot.y, foot.z, .121, .125, .146, W.hoof);
    }
  }
  band(g, .26, .16, .026, saddle, 0, .39);
  return g.merged('prancing-goat');
}

export interface CarouselParts { base: THREE.BufferGeometry; turning: THREE.BufferGeometry }
export function carouselParts(): CarouselParts {
  const k = kit(), t = kit();
  turned(k, [[0, 1.6], [.08, 1.63], [.17, 1.56], [.28, 1.59], [.33, 1.5]], W.scarlet, 0, 0, 36);
  for (const y of [.08, .27]) band(k, y, 1.6, .046, gold);
  t.cylinder(0, .384, 0, 1.52, 1.5, .098, W.navy, 40);
  band(t, .43, 1.45, .035, gold);
  turned(t, [[.4, .48], [.53, .46], [.625, .34], [.9, .28], [1.8, .28], [2.37, .38], [2.79, .75]], W.scarlet);
  for (const h of [.63, 1.93, 2.38]) band(t, h, h > 2 ? .39 : .32, .038, gold);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5, x = 1.067 * Math.sin(a), z = 1.067 * Math.cos(a);
    t.cylinder(x, 1.59, z, .024, .024, 2.35, gold, 9, .24);
    for (const h of [.52, 2.48]) t.oval(x, h, z, .115, .18, .115, gold);
    const body = [W.cream, W.gingerLight, W.frost][i % 3]!;
    t.adopt(carouselGoat(body, BAUBLES[i % BAUBLES.length]!).rotateY(a + Math.PI / 2).translate(x, 1.17 + .16 * (i % 2), z));
  }
  const canopy = [[1.76, 2.72], [1.76, 2.82], [1.49, 2.89], [1.17, 3.01], [.76, 3.19], [.36, 3.45], [.09, 3.71]] as const;
  for (let i = 0; i < 16; i++) {
    const a = Math.PI * i / 8, b = a + Math.PI / 16;
    t.add(new THREE.LatheGeometry(canopy.map(([r, y]) => new THREE.Vector2(r, y)), 4, a, Math.PI / 8), i % 2 ? W.cream : W.scarlet);
    t.tube(canopy.map(([r, y]) => V(r * Math.sin(a), y, r * Math.cos(a))), .022, gold, 5);
    t.oval(1.68 * Math.sin(b), 2.7, 1.68 * Math.cos(b), .68, .4, .17, i % 2 ? W.scarlet : W.navy, b);
    for (const [y, r] of [[.17, 1.58], [2.63, 1.775]] as const)
      (y < 1 ? k : t).add(new THREE.IcosahedronGeometry(.057, 1), WARM_BULBS[i % 3]!, r * Math.sin(b), y, r * Math.cos(b), 1.05);
  }
  t.cylinder(0, 2.755, 0, 1.74, 1.74, .083, W.navy, 48);
  band(t, 2.79, 1.76, .043, gold);
  t.adopt(bigStarGeometry(.25).translate(0, 3.88, 0));
  return { base: k.merged('carousel-base'), turning: t.merged('carousel-turning') };
}

/** A walk-up gingerbread cottage, 2.4 × 2 m, door facing +Z. */
export function cottageGeometry(): THREE.BufferGeometry {
  const k = kit();
  const wall = new THREE.Shape();
  wall.moveTo(-1.07, .01); wall.lineTo(1.07, .01); wall.lineTo(1.07, 1.56);
  wall.lineTo(0, 2.39); wall.lineTo(-1.07, 1.56); wall.closePath();
  k.add(new THREE.ExtrudeGeometry(wall, { depth: 1.76, bevelSize: .032, bevelThickness: .023, bevelSegments: 2 }),
    p => mix(0x783315, W.gingerLight, .14 + p.y * .37), 0, 0, -.88);
  for (const s of [-1, 1]) {
    const roof = kit();
    roof.box(.796, 0, 0, 1.65, .128, 2.137, W.gingerDark);
    roof.box(.788, .077, 0, 1.64, .057, 2.16, W.icing);
    // Piped scallops and candy buttons follow both roof planes.
    for (let row = 0; row < 3; row++) {
      const icing: THREE.Vector3[] = [];
      for (let i = 0; i <= 40; i++) {
        icing.push(new THREE.Vector3(.22 + row * .49 + .142 * Math.abs(Math.sin(i * Math.PI / 8)),
          .119, -1.04 + i * .052));
        if (i % 8 === 4) roof.add(new THREE.IcosahedronGeometry(.096), BAUBLES[(row + i / 8 - .5) % 5]!,
          .22 + row * .49, .115, -1.04 + i * .052, .12);
      }
      roof.tube(icing, .027, W.rose, 4);
    }
    for (const tip of [-1, 1]) roof.rod([0, .061, tip * 1.075], [1.61, .061, tip * 1.075], .067, W.icing, 7);
    k.adopt(roof.merged('iced roof').rotateZ(-.657).rotateY(s < 0 ? Math.PI : 0).translate(0, 2.417, 0));
    for (let i = 0; i < 12; i++) {
      k.add(new THREE.SphereGeometry(.5, 6, 4).scale(.152, .192 + .29 * hash01(i), .196),
        W.icing, s * 1.31, 1.433, -.974 + i * .177);
    }
    k.rod([s * 1.08, .08, .9], [s * 1.08, 1.55, .9], .076, W.icing, 8);
    candyCane(k, s * 1.14, 0, 1.28, 1.28, s > 0 ? Math.PI : 0);
    for (const depth of [-1, 1]) {
      const win = kit();
      win.add(new THREE.CylinderGeometry(.237, .237, .046, 18).rotateX(Math.PI / 2), 0xffad4b, 0, 0, 0, 1.18);
      win.add(new THREE.TorusGeometry(.244, .047, 6, 18), W.icing);
      win.box(0, 0, .04, .48, .035, .046, W.icing);
      win.box(0, 0, .04, .035, .48, .046, W.icing);
      const g = win.merged('candy window');
      k.adopt(g.clone().rotateY(s * Math.PI / 2).translate(s * 1.11, .909, depth * .42));
      k.adopt(g.rotateY(depth < 0 ? Math.PI : 0).translate(s * .726, .94, depth * .919));
    }
  }
  k.box(.627, 2.39, -.481, .344, .94, .34, W.gingerDark);
  for (const y of [2.26, 2.44, 2.62, 2.8]) k.box(.627, y, -.481, .363, .036, .368, W.cream);
  k.oval(.627, 2.857, -.481, .55, .213, .55, W.icing);
  k.rod([0, 2.51, -1.09], [0, 2.51, 1.09], .114, W.icing, 9);
  const door = new THREE.Shape();
  door.moveTo(-.304, 0); door.lineTo(.304, 0); door.lineTo(.304, .855);
  door.absarc(0, .855, .304, 0, Math.PI, false); door.lineTo(-.304, 0);
  k.add(new THREE.ExtrudeGeometry(door, { depth: .06, bevelEnabled: false }), 0x671732, 0, 0, .9);
  k.tube(door.getPoints(9).map(p => new THREE.Vector3(p.x, p.y, .964)), .043, W.icing, 7);
  k.adopt(wreathGeometry(.162, 4).translate(0, .817, 1.013));
  k.add(new THREE.IcosahedronGeometry(.051, 1), PALETTE.gold, .174, .479, .99);
  k.add(starGeometry(.268, .071), PALETTE.gold, 0, 1.717, .965, 1.2);
  for (let j = 0; j < 8; j++) k.oval(j % 2 ? .34 : -.34, .082, 1.07 + Math.floor(j / 2) * .242,
    .244, .195, .243, BAUBLES[j % BAUBLES.length]!);
  snowDrift(k, 0, 1.6, .12, 3);
  const g = k.merged('wonder-gingerbread-cottage'); g.computeBoundingSphere();
  return g;
}

export interface NutcrackerParts { body: THREE.BufferGeometry; arm: THREE.BufferGeometry; shoulder: THREE.Vector3 }
/** A 3 m nutcracker soldier. The right arm is separate so he can salute. */
export function nutcrackerParts(): NutcrackerParts {
  const k = kit(), a = kit(), skin = 0xf4bf90;
  turned(k, [[0, .65], [.08, .67], [.2, .61], [.24, .61]], W.navy);
  band(k, .18, .62, .035, gold);
  for (const s of [-1, 1]) {
    const x = .18 * s;
    turned(k, [[.42, .118], [.91, .134], [1.08, .158], [1.25, .154]], W.cream, x);
    turned(k, [[.23, .163], [.31, .163], [.44, .118], [.69, .143], [.75, .162]], W.black, x);
    k.oval(x, .33, .139, .324, .194, .55, W.black);
    band(k, .72, .151, .022, gold, x);
  }
  turned(k, [[1, .445], [1.11, .43], [1.38, .329], [1.86, .403], [2, .437], [2.12, .294]], W.scarlet);
  turned(k, [[1.235, .39], [1.36, .373]], W.black);
  k.box(0, 1.296, .385, .18, .116, .041, gold);
  for (let i = 0; i < 4; i++) {
    const y = 1.455 + i * .15, r = .345 + i * .022;
    k.tube([V(-.186, y, r - .046), V(0, y - .053, r + .01), V(.186, y, r - .046)], .014, gold, 5);
    for (const s of [-1, 1]) k.oval(s * .186, y, r - .045, .07, .073, .074, gold);
  }
  turned(k, [[2.04, .22], [2.14, .257], [2.24, .318], [2.58, .337], [2.78, .285]], skin);
  k.oval(0, 2.36, .349, .105, .17, .122, skin);
  k.box(0, 2.175, .304, .214, .114, .055, W.black);
  for (let i = -2; i <= 2; i++)k.box(i * .036, 2.2, .334, .032, .047, .016, W.cream);
  for (const s of [-1, 1]) {
    k.oval(.128 * s, 2.455, .314, .078, .106, .045, W.navy);
    k.oval(.117 * s, 2.472, .335, .023, .022, .019, snow);
    k.oval(.216 * s, 2.341, .257, .107, .081, .043, 0xf18676, s * .65);
    k.tube([V(.066 * s, 2.54, .331), V(.139 * s, 2.566, .313), V(.202 * s, 2.545, .271)], .019, W.timberDark, 6);
    k.tube([V(0, 2.297, .37), V(.108 * s, 2.269, .35), V(.222 * s, 2.24, .281), V(.29 * s, 2.301, .233)], t => .062 * (1 - t) + .008, W.cream, 8);
    for (let j = 0; j < 3; j++)k.oval(.31 * s, 2.23 + .127 * j, 0, .168, .177, .36, W.cream);
    k.oval(.467 * s, 2.027, 0, .341, .152, .365, gold);
  }
  turned(k, [[2.604, .358], [2.67, .351], [3.19, .407], [3.27, .39], [3.3, .33]], W.navy);
  for (const h of [2.632, 2.712, 3.237]) band(k, h, h > 3 ? .405 : .36, .026, gold);
  k.add(starGeometry(.154, .044), gold, 0, 2.973, .391, .29);
  k.tube([V(.19, 3.23), V(.27, 3.4), V(.395, 3.51), V(.51, 3.52)], t => .031 + .077 * Math.sin(t * Math.PI), W.scarlet, 9);
  turned(a, [[-.68, .103], [-.55, .116], [-.31, .088], [-.08, .127], [0, .11]], W.scarlet);
  for (const y of [-.652, -.571]) band(a, y, .116, .019, gold);
  a.oval(0, -.764, .016, .218, .245, .216, W.cream);
  a.oval(-.064, -.733, .087, .123, .134, .126, W.cream);
  const arm = a.merged('nutcracker-arm');
  k.adopt(arm.clone().rotateY(Math.PI).translate(-.48, 2.04, 0));
  return { body: k.merged('nutcracker'), arm, shoulder: V(.48, 2.04) };
}

/** A clear ice reindeer in mid-leap on a frozen plinth. */
export function iceReindeerGeometry(): THREE.BufferGeometry {
  const k = kit(), parts = reindeerParts(W.ice, true);
  loft(k, [[0, 1, 1], [.1, 1.03, 1.03], [.18, .93, .93], [.38, .86, .86], [.51, .97, .97],
  [.56, .89, .89], [.56, 0, 0]], p => mix(W.iceDeep, W.iceGlow, p.y * 1.76), 12, .22);
  const pitch = -.23, shift = new THREE.Vector3(0, .613, .08);
  k.adopt(parts.body.clone().rotateX(pitch).translate(shift.x, shift.y, shift.z));
  const angles = [-.72, -1.04, .14, .46];
  parts.hips.forEach((hip, i) => {
    const p = hip.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), pitch).add(shift);
    k.adopt(parts.leg.clone().rotateX(angles[i]!).translate(p.x, p.y, p.z));
  });
  snowDrift(k, .9, 1.4, .1, 5);
  const g = k.merged('wonder-ice-reindeer'); g.computeBoundingSphere();
  parts.body.dispose(); parts.leg.dispose();
  return g;
}

export interface SnowGlobeParts { base: THREE.BufferGeometry; glass: THREE.BufferGeometry; radius: number; centreY: number }
/** A 3.4 m snow globe on a gilded base, with a tiny winter village inside. */
export function snowGlobeParts(): SnowGlobeParts {
  const k = kit(), v = kit(), tree = kit();
  turned(k, [[0, 1.51], [.08, 1.55], [.17, 1.46], [.24, 1.31], [.48, 1.26], [.6, 1.34], [.69, 1.29]], W.navy, 0, 0, 36);
  for (const [h, r] of [[.12, 1.51], [.22, 1.34], [.57, 1.34], [.69, 1.3]] as const) band(k, h, r, .036, gold);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    k.add(starGeometry(.11, .036).rotateY(a), i % 2 ? W.rose : gold, 1.3 * Math.sin(a), .395, 1.3 * Math.cos(a), .5);
  }
  k.oval(0, .732, 0, 2.46, .41, 2.46, snow, 0, true);
  function house(x: number, z: number, h: number, wall: number, yaw: number) {
    const c = kit();
    c.box(0, h / 2, 0, .45, h, .43, wall);
    c.box(0, h - .02, 0, .311, .311, .42, wall, 0, 0, Math.PI / 4);
    for (const s of [-1, 1]) {
      c.box(.135 * s, h + .088, 0, .42, .062, .561, W.timberDark, 0, 0, -s * .72);
      c.box(.135 * s, h + .136, 0, .436, .077, .574, snow, 0, 0, -s * .72);
      c.box(.14 * s, h - .19, .221, .104, .143, .026, W.navy);
      for (const d of [-1, 1]) c.add(new THREE.BoxGeometry(.034, .12, .02), W.paper, .14 * s + .021 * d, h - .19, .238, 1.4);
    }
    c.box(0, .148, .225, .11, .275, .026, W.timberDark);
    c.box(.138, h + .216, -.1, .091, .258, .11, W.ginger);
    c.oval(.138, h + .35, -.1, .127, .055, .147, snow);
    c.add(new THREE.SphereGeometry(.052, 10, 6), gold, 0, h + .034, .207, 1);
    v.adopt(c.merged('globe-cottage').rotateY(yaw).translate(x, .79, z));
  }
  house(-.56, .19, .51, W.scarlet, .37); house(.59, .14, .537, W.holly, -.31); house(.097, -.485, .896, 0x9965ad, 0);
  evergreen(tree, { height: 1.08, radius: .35, base: .11, tips: [7, 6, 5], seed: 9, bulb: .025, bauble: .032, sag: .02, palette: MERRY_BULBS, topper: .087 });
  v.adopt(tree.merged('globe-tree').translate(-.03, .88, .516));
  k.adopt(v.merged('village'));
  return { base: k.merged('snow-globe-base'), glass: new THREE.SphereGeometry(1.5, 40, 24), radius: 1.5, centreY: 1.95 };
}

export function lanternArchGeometry(): THREE.BufferGeometry {
  const k = kit();
  const point = (i: number, z: number) => V(-1.68 * Math.cos(i * Math.PI / 24), 1.56 + 1.62 * Math.sin(i * Math.PI / 24), z);
  for (const z of [-.68, .68]) {
    for (const x of [-1.68, 1.68]) {
      turned(k, [[0, .238], [.23, .22], [.38, .139], [1.34, .09], [1.47, .16], [1.61, .117]], W.scarlet, x, z);
      for (const y of [.294, 1.455]) band(k, y, y < 1 ? .184 : .158, .026, gold, x, z);
      k.oval(x, .052, z, .62, .22, .69, snow);
    }
    const arch = Array.from({ length: 25 }, (_, i) => point(i, z));
    k.tube(arch, .113, W.holly, 9);
    lightString(k, arch.map(v => v.clone().add(V(0, 0, z * .16))), { bulb: .053, spacing: .33, palette: WARM_BULBS });
    bowParts(k, 0, 3.16, z + Math.sign(z) * .11, .48, W.scarlet);
  }
  for (let i = 0; i <= 24; i += 4) {
    const { x, y } = point(i, 0);
    k.rod([x, y, -.76], [x, y, .76], .069, W.timberDark, 8);
    const drop = i === 12 ? .32 : .51;
    k.rod([x, y, 0], [x, y - drop, 0], .016, gold, 5);
    k.adopt(glowLanternGeometry().scale(.81, .81, .81).translate(x, y - drop - .23, 0));
  }
  return k.merged('lantern-walk');
}

export function beaconGeometry(): THREE.BufferGeometry {
  const k = kit();
  turned(k, [[0, .72], [.15, .72], [.23, .64], [.57, .58], [.7, .46], [1.23, .36], [3.9, .18], [4.36, .27], [4.53, .55], [4.68, .53]], W.navy);
  for (const [y, r] of [[.14, .71], [.69, .49], [1.2, .39], [2.65, .282], [4.16, .24], [4.58, .55]] as const) band(k, y, r, .049, gold);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, pt = (r: number, y: number) => V(r * Math.sin(a), y, r * Math.cos(a));
    k.tube([pt(.68, .18), pt(.655, .91), pt(.43, 1.77), pt(.28, 2.66), pt(.212, 3.93), pt(.49, 4.5)], .043, W.bronze, 7);
    k.tube([pt(.49, 4.59), pt(.38, 5.02), pt(.19, 5.29), pt(.12, 5.57)], .051, gold, 7);
    const v = pt(.448, 4.64);
    k.add(new THREE.OctahedronGeometry(.154).scale(.7, 1.69, .7), W.mint, v.x, v.y, v.z, .78);
  }
  k.add(new THREE.OctahedronGeometry(.34).scale(1, 1.92, 1), W.paper, 0, 4.94, 0, 1.25);
  lightString(k, Array.from({ length: 78 }, (_, i) => V((.516 - i * .0036) * Math.sin(i * .36), .81 + i * .042, (.516 - i * .0036) * Math.cos(i * .36))), { spacing: .37, bulb: .052, palette: WARM_BULBS });
  snowDrift(k, .56, 1.12, .13, 2);
  return k.merged('wonder-beacon-mast');
}

/** A carved, leaning prism with an opaque blue foot and a pale chisel cut. */
function crystal(k: Kit, x: number, y: number, z: number, h: number, r: number, lean: number, angle: number): void {
  const p: number[] = [];
  const corner = (i: number, t: number, scale: number) => {
    const a = i * Math.PI / 3 + angle;
    return [r * scale * Math.cos(a) + Math.cos(angle) * lean * t, h * t, r * scale * Math.sin(a) + Math.sin(angle) * lean * t];
  };
  for (let i = 0; i < 6; i++) {
    const foot = corner(i, 0, 1), next = corner(i + 1, 0, 1);
    const cut = (n: number) => corner(n, .74 + .087 * Math.sin(n * Math.PI / 3), .76);
    p.push(...foot, ...cut(i), ...next, ...next, ...cut(i), ...cut(i + 1), ...cut(i), ...corner(0, 1, 0), ...cut(i + 1));
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  k.add(g, q => mix(0x4370b0, W.iceGlow, Math.min(1, .12 + (q.y - y) / h)), x, y, z, .19);
}

export function oracleGeometry(): THREE.BufferGeometry {
  const k = kit();
  turned(k, [[0, .84], [.16, .91], [.3, .73], [.96, .47], [1.16, .52], [1.36, .76], [1.48, .68]], 0x4983b7, 0, 0, 10);
  for (const y of [.23, 1.36]) band(k, y, y < 1 ? .803 : .748, .039, gold);
  for (let i = 0; i < 9; i++) {
    const a = i * 2 * Math.PI / 9;
    crystal(k, .74 * Math.cos(a), .04, .74 * Math.sin(a), .52 + hash01(i) * .5, .188, .32, a);
  }
  snowDrift(k, .69, 1.42, .149, 6);
  loft(k, [[1.35, .31, .35], [1.65, .46, .4], [1.95, .476, .51, 0, .13], [2.31, .61, .574, 0, .063], [2.55, .546, .49], [2.76, .317, .34], [2.81, .05, .07]],
    p => mix(W.iceDeep, W.iceGlow, (p.y - 1.35) * .62), 18);
  k.oval(0, 1.99, .55, .756, .526, .84, W.iceGlow, 0, true);
  k.oval(0, 2.056, .941, .336, .18, .137, 0x305083);
  k.tube([V(0, 1.99, .926), V(0, 1.8, .81), V(0, 1.525, .74), V(0, 1.286, .81)], t => .207 * (1 - t) + .006, W.ice, 9);
  for (const s of [-1, 1]) {
    k.tube([V(0, 1.951, .965), V(.105 * s, 1.919, .946), V(.205 * s, 1.954, .899)], .018, W.navy, 6);
    k.oval(.31 * s, 2.329, .548, .205, .264, .149, W.navy, .43 * s, true);
    k.oval(.323 * s, 2.351, .604, .101, .16, .062, 0x58dfef, .43 * s);
    k.oval(.3 * s, 2.4, .634, .054, .054, .033, snow);
    k.tube([V(.18 * s, 2.497, .545), V(.31 * s, 2.551, .469), V(.458 * s, 2.495, .322)], .046, 0x497bad, 7);
    const horn = [V(.34 * s, 2.56), V(.499 * s, 2.883, -.035), V(.775 * s, 3.051, -.12), V(1.013 * s, 2.966, -.211), V(1.116 * s, 2.728, -.222), V(1.046 * s, 2.557, -.173), V(.911 * s, 2.558, -.052), V(.88 * s, 2.687, .014)];
    k.tube(horn, t => .158 - .147 * t, p => mix(0x426eaa, W.ice, p.y - 2.28), 10);
    k.tube([V(.44 * s, 2.737), V(.467 * s, 2.797, -.023)], .154, gold, 10);
    k.tube([V(.45 * s, 2.366), V(.759 * s, 2.323, .105), V(1.017 * s, 2.41, .18)], t => .149 - .131 * t, W.iceDeep, 8);
    k.oval(.714 * s, 2.34, .214, .313, .111, .079, W.rose, -.23 * s);
  }
  k.add(new THREE.OctahedronGeometry(.128).scale(.69, 1.47, .66), gold, 0, 2.596, .494, .5);
  return k.merged('frost-oracle');
}

export function pillarGeometry(rim: number): THREE.BufferGeometry {
  const k = kit();
  turned(k, [[0, .414], [.18, .43], [.285, .325], [.43, .31], [.85, .239], [1.093, .353], [1.22, .307], [1.65, .261], [1.73, .341]], W.iceDeep, 0, 0, 8);
  for (const [y, r] of [[.16, .413], [.347, .315], [1.085, .349], [1.702, .337]] as const) band(k, y, r, .041, rim);
  for (const s of [-1, 1]) {
    crystal(k, .225 * s, .14, .116, .704, .107, .22, s > 0 ? 0 : Math.PI);
    k.rod([.398 * s, 1.11, .285], [.398 * s, 1.652, .285], .042, gold, 7);
  }
  k.box(0, 1.38, .28, .848, .552, .094, rim);
  k.add(new THREE.OctahedronGeometry(.247).scale(.86, 1.39, .86), rim, 0, 1.948, 0, .38);
  snowDrift(k, .315, .78, .107, 4);
  return k.merged('answer-pillar');
}

/** Sculpt the glass in XY, then align the reflective normal to the puzzle's X axis. */
export function mirrorParts(): { post: THREE.BufferGeometry; face: THREE.BufferGeometry } {
  const k = kit(), f = kit();
  turned(k, [[0, .402], [.105, .397], [.17, .257], [.218, .161], [.338, .081], [.47, .082]], W.navy);
  band(k, .109, .359, .032, gold);
  band(k, .283, .129, .027, W.silver);
  f.add(new THREE.CylinderGeometry(.489, .489, .071, 32).rotateX(Math.PI / 2).scale(1, 1.13, 1),
    p => mix(0x388bc3, W.iceGlow, .53 + .42 * Math.sin(p.x * 5 - p.y * 6)), 0, 0, 0, .4);
  for (const [r, wire, c] of [[.511, .049, W.navy], [.46, .018, gold], [.555, .016, W.silver]] as const)
    f.add(new THREE.TorusGeometry(r, wire, 7, 32).scale(1, 1.13, 1), c);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) f.box(-.239 + i * .112, .119, .04 * s, .038, .35 + i * .147, .012, W.frost, 0, 0, -.603);
    f.add(new THREE.OctahedronGeometry(.104).scale(.9, 1.3, .75), gold, .523 * s, 0, 0, .25);
    f.tube([V(.506 * s, .13), V(.53 * s, .42), V(.39 * s, .554), V(.17 * s, .608)], .024, W.silver, 7);
  }
  f.add(starGeometry(.142, .074), gold, 0, .639, 0, .57);
  return { post: k.merged('mirror-post'), face: f.merged('mirror-face').rotateY(Math.PI / 2) };
}

export function iceRock(k: Kit, x: number, y: number, z: number, seed: number): void {
  crystal(k, x, y, z, 1.32, .268, .12, seed);
  for (let i = 0; i < 6; i++) {
    const a = seed + i * Math.PI / 3;
    crystal(k, x + .192 * Math.cos(a), y, z + .192 * Math.sin(a), .36 + .62 * hash01(seed + i), .148 + .053 * hash01(seed + 23 * i), .29, a);
  }
  k.oval(x, y + .052, z, 1.14, .183, 1.117, snow);
}

export function giftPedestalGeometry(a: number, b: number): { dais: THREE.BufferGeometry; left: THREE.BufferGeometry; right: THREE.BufferGeometry } {
  const k = kit();
  turned(k, [[0, 1], [.052, 1.045], [.14, .974], [.23, .982], [.27, .93]], W.scarlet, 0, 0, 32);
  k.oval(0, .257, 0, 1.92, .156, 1.92, PALETTE.purple, 0, true);
  band(k, .062, 1.037, .029, gold); band(k, .25, .964, .034, gold);
  for (let i = 0; i < 16; i++) {
    const t = i * Math.PI / 8;
    k.add(new THREE.OctahedronGeometry(.068).rotateY(t), W.paper, .987 * Math.sin(t), .158, .987 * Math.cos(t), .64);
  }
  const dais = k.merged('gift-dais');
  const box = (colour: number, ribbon: number) => { const g = kit(); gift(g, 0, 0, 0, .55, .5, .55, colour, ribbon, 0); return g.merged('gift-choice'); };
  return { dais, left: box(a, PALETTE.gold), right: box(b, PALETTE.ivory) };
}

/** A small wooden start hut for the slalom, with a bell on its ridge. Faces +Z (downhill). */
export function startHut(k: Kit, x: number, y: number, z: number): void {
  const hut = kit();
  for (let j = 0; j < 11; j++) {
    const h = .092 + j * .169;
    for (const s of [-1, 1]) {
      hut.rod([-1.189, h, .682 * s], [1.189, h, .682 * s], .104, j % 2 ? W.timber : W.gingerDark, 10);
      hut.rod([1.01 * s, h, -.793], [1.01 * s, h, .793], .103, W.timber, 10);
      hut.oval(1.01 * s, h, .792, .17, .17, .036, W.gingerLight);
    }
  }
  for (const s of [-1, 1]) {
    for (let row = 0; row < 5; row++)hut.box(0, 1.902 + row * .147, .667 * s, 2.1 - row * .437, .154, .121, W.timberDark);
    hut.box(.64 * s, 2.195, 0, 1.65, .143, 1.95, W.timberDark, 0, 0, -s * .571);
    hut.box(.64 * s, 2.294, 0, 1.68, .119, 2.019, snow, 0, 0, -s * .571);
    hut.oval(1.287 * s, 1.885, 0, .215, .217, 2.04, snow);
    hut.box(.348 + .375 * s, .803, .811, .094, 1.614, .145, W.cream);
    hut.rod([.282 * s, 2.59, 0], [.282 * s, 3.264, 0], .047, W.timberDark);
    hut.box(.174 * s, 3.295, 0, .471, .103, .577, W.scarlet, 0, 0, -s * .42);
    hut.box(.174 * s, 3.369, 0, .49, .085, .596, snow, 0, 0, -s * .42);
  }
  hut.rod([0, 2.727, -1.006], [0, 2.727, 1.006], .087, snow, 9);
  for (let j = 0; j < 5; j++)hut.box(.096 + j * .126, .782, .817, .119, 1.531, .068, W.holly);
  hut.box(.348, 1.592, .815, .851, .11, .14, W.cream);
  hut.oval(.566, .719, .892, .102, .102, .105, gold);
  hut.box(-.549, 1.096, .811, .701, .77, .134, W.navy);
  for (const u of [-.144, .144]) for (const v of [-.16, .16])
    hut.add(new THREE.BoxGeometry(.246, .271, .024), W.paper, -.549 + u, 1.096 + v, .889, 1.05);
  hut.oval(-.54, .709, .908, .832, .102, .231, snow);
  hut.adopt(bellGeometry(gold, .49).translate(0, 3.218, 0));
  hut.adopt(wreathGeometry(.227, 4).translate(.339, 1.159, .889));
  lightString(hut, [V(-1.268, 1.762, .982), V(0, 2.587, .982), V(1.268, 1.762, .982)], { spacing: .28, sag: .059, bulb: .068 });
  k.adopt(hut.merged('slalom-chalet').translate(x, y, z));
}

export function gateGeometry(width: number, finish = false): THREE.BufferGeometry {
  const k = kit(), half = width / 2;
  for (const s of [-1, 1]) {
    const x = s * half;
    candyCane(k, x, 0, 0, finish ? 3.17 : 2.56, s > 0 ? 0 : Math.PI);
    turned(k, [[0, .235], [.11, .244], [.23, .158], [.437, .13]], W.navy, x);
    band(k, .412, .14, .024, gold, x);
    k.oval(x, .06, 0, .75, .21, .709, snow);
    bowParts(k, x, 2.09, .118, .42, finish ? gold : W.holly);
    if (finish) k.adopt(bigStarGeometry(.355).translate(x, 3.19, 0));
  }
  const at = (u: number) => V((u - .5) * width, (finish ? 2.827 : 2.444) - .254 * Math.sin(u * Math.PI), .069 * Math.sin(u * 2 * Math.PI));
  const path = Array.from({ length: 25 }, (_, i) => at(i / 24));
  k.tube(path, .046, gold, 7);
  if (finish) {
    for (let j = 0; j < 24; j++) {
      const l = at(j / 24), r = at((j + 1) / 24), m = l.clone().lerp(r, .5);
      for (let row = 0; row < 2; row++)k.box(m.x, m.y - .107 - .194 * row, m.z, width / 24 + .014, .201, .036, (j + row) % 2 ? W.navy : snow, 0, 0, Math.atan2(r.y - l.y, r.x - l.x));
    }
    lightString(k, path.map(p => p.clone().add(V(0, -.411, .068))), { spacing: .29, bulb: .052, palette: WARM_BULBS });
  } else {
    for (let i = 1; i < 12; i++) {
      const p = at(i / 12);
      k.add(new THREE.ConeGeometry(.183, .319, 4).rotateY(.785).rotateX(Math.PI).scale(1, .98, .169), i % 2 ? W.scarlet : gold, p.x, p.y - .158, p.z, .12);
    }
  }
  return k.merged(finish ? 'chequered-finish' : 'slalom-gate');
}

/** Pleated warm paper alternating with narrow bamboo ribs. */
export function glowLanternGeometry(): THREE.BufferGeometry {
  const k = kit();
  const ribs = [[-.286, .121], [-.247, .191], [-.171, .237], [-.088, .265], [0, .27], [.088, .265], [.171, .237], [.247, .191], [.286, .121]] as const;
  loft(k, ribs.map(([h, r]) => [h, r, r]), p => mix(0xffaa52, 0xffedab, 1 - Math.abs(p.y) * 3), 18, 1.09);
  for (const [y, r] of ribs) band(k, y, r, .007, 0xb65b34);
  for (const s of [-1, 1]) {
    k.cylinder(0, s * .298, 0, .139, .139, .054, W.scarlet, 14);
    band(k, s * .322, .128, .01, gold);
  }
  k.add(new THREE.TorusGeometry(.053, .012, 5, 14), gold, 0, .346, 0);
  k.oval(0, -.36, 0, .084, .084, .084, gold);
  turned(k, [[-.522, .048], [-.489, .041], [-.399, .018]], W.scarlet, 0, 0, 8);
  return k.merged('glow-lantern');
}

export function skyLanternGeometry(): THREE.BufferGeometry {
  const k = kit();
  const ribs = [[-.317, .14], [-.261, .189], [-.059, .271], [.173, .294], [.289, .261], [.343, .197], [.366, .017]] as const;
  loft(k, ribs.map(([y, r]) => [y, r, r]), p => mix(0xffe87c, 0xec5637, (p.y + .33) * 1.36), 12, 1.25);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    k.tube(ribs.map(([y, r]) => V(Math.sin(a) * r, y, Math.cos(a) * r)), .007, 0xffcf71, 4, .56);
    k.add(starGeometry(.065, .02).rotateY(a + .524), W.cream, .293 * Math.sin(a + .524), .067, .293 * Math.cos(a + .524), 1.32);
  }
  band(k, -.317, .143, .014, W.bronzeDeep);
  band(k, .297, .257, .009, gold);
  k.rod([-.14, -.317, 0], [.14, -.317, 0], .009, W.timberDark);
  k.add(new THREE.SphereGeometry(.061, 8, 6).scale(1, 1.78, 1), W.cream, 0, -.28, 0, 2);
  return k.merged('sky-lantern');
}

export function crownGeometry(colour: number): THREE.BufferGeometry {
  const k = kit();
  k.cylinder(0, .037, 0, .207, .198, .073, colour, 32, .12, true);
  for (const y of [.006, .068]) band(k, y, .202, .009, gold);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const gem = i % 2 ? W.mint : W.scarlet;
    const leaf = new THREE.Shape();
    leaf.moveTo(-.085, .064); leaf.quadraticCurveTo(-.026, .106, 0, .189);
    leaf.quadraticCurveTo(.026, .106, .085, .064); leaf.closePath();
    k.add(new THREE.ExtrudeGeometry(leaf, { depth: .007, bevelSize: .004, bevelThickness: .003, bevelSegments: 1, curveSegments: 5 }).rotateX(.126).translate(0, 0, .185).rotateY(a), colour);
    k.add(new THREE.OctahedronGeometry(.032).scale(.8, 1.27, .54).rotateY(a), gem, .211 * Math.sin(a), .083, .211 * Math.cos(a), .18);
    k.oval(.211 * Math.sin(a), .187, .211 * Math.cos(a), .037, .039, .037, W.cream);
  }
  return k.merged('cracker-crown');
}

export function collarGeometry(): THREE.BufferGeometry {
  const k = kit();
  k.cylinder(0, 0, 0, .19, .211, .074, W.scarlet, 32, 0, true);
  for (const s of [-1, 1]) band(k, .033 * s, .202 - .01 * s, .007, gold);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, x = .228 * Math.sin(a), z = .228 * Math.cos(a);
    k.add(new THREE.TorusGeometry(.022, .006, 5, 10).rotateY(a), W.bronzeDeep, x, -.028, z);
    k.oval(x, -.086, z, .106, .116, .106, gold, 0, true);
    band(k, -.082, .053, .005, W.bronze, x, z);
    for (const s of [-1, 1]) {
      const angle = a + s * .37;
      k.oval(x + .049 * Math.sin(angle), -.103, z + .049 * Math.cos(angle), .018, .02, .017, W.timberDark);
    }
    k.box(x + .049 * Math.sin(a), -.103, z + .049 * Math.cos(a), .041, .007, .007, W.timberDark, a);
  }
  return k.merged('jingle-collar');
}

/** Each branch is cut from one sheet so the halo stays light enough for snowfall. */
export function snowflakeGeometry(radius = .16): THREE.BufferGeometry {
  const k = kit(), arm = new THREE.Shape();
  arm.moveTo(-.05, 0);
  const edge = [[.05, 0], [.05, .232], [.188, .32], [.16, .396], [.05, .337], [.05, .523], [.24, .686], [.19, .751], [.05, .659], [.05, .806], [.105, .876], [0, 1]] as const;
  for (const [x, y] of edge) arm.lineTo(x, y);
  for (const [x, y] of [...edge].reverse().slice(1)) arm.lineTo(-x, y);
  for (let i = 0; i < 6; i++)k.add(new THREE.ExtrudeGeometry(arm, { depth: .052, bevelEnabled: false }).translate(0, 0, -.026).rotateZ(i * Math.PI / 3),
    p => mix(W.iceDeep, W.iceGlow, .34 + .64 * Math.hypot(p.x, p.y)), 0, 0, 0, .79);
  k.add(new THREE.OctahedronGeometry(.19), 0x65cff7, 0, 0, 0, .61);
  return k.merged('snowflake').scale(radius, radius, radius);
}

export { snowBall, lantern, candyCane, gift, starGeometry, snowDrift, lightString, wreathGeometry, evergreen, bowParts };
