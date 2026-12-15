import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE, WARM_BULBS, kit, bowParts, lantern, lightString, mix, hash01, starGeometry, wreathGeometry } from '../world/winterlight-visuals';
import { WONDER_PALETTE as W, band, turned, bellGeometry } from './wonder-models';

const snow = PALETTE.snow, gold = PALETTE.gold;
const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

export function corralPost(gate = false): THREE.BufferGeometry {
  const k = kit();
  turned(k, [[-.064, .119], [.12, .119], [.23, .08], [.93, .074], [1.063, .106], [1.187, .095]], W.timberDark, 0, 0, 9);
  band(k, 1.03, .103, .019, W.bronze);
  band(k, .215, .089, .012, W.silverDeep);
  if (gate) {
    k.cylinder(0, 1.22, 0, .135, .11, .081, gold);
    bowParts(k, 0, 1.063, .083, .368, W.scarlet);
  } else k.oval(0, 1.177, 0, .265, .145, .257, snow);
  return k.merged('pen-post');
}

export function herdBellStand(): THREE.BufferGeometry {
  const k = kit();
  turned(k, [[0, .199], [.157, .193], [.303, .108], [1.9, .076], [2.074, .116], [2.52, .103]], W.timberDark);
  for (const y of [.31, 2.071, 2.47]) band(k, y, .115, .026, gold);
  k.tube([v(0, 1.85), v(.124, 2.125), v(.333, 2.342), v(.574, 2.45)], .047, W.bronze, 7);
  k.rod([-.179, 2.467, 0], [.757, 2.467, 0], .092, W.timber, 9);
  k.oval(.292, 2.552, 0, 1.025, .119, .257, snow);
  bowParts(k, 0, 2.237, .106, .394, W.scarlet);
  k.oval(0, .02, 0, .602, .183, .591, snow);
  return k.merged('herd-belfry');
}

export function gladeStone(): THREE.BufferGeometry {
  const k = kit();
  turned(k, [[-.06, .804], [.04, .807], [.152, .739], [.179, .658]], W.stoneDark, 0, 0, 12);
  band(k, .162, .692, .031, W.moss);
  band(k, .183, .548, .019, gold);
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * i / 6;
    k.add(new THREE.OctahedronGeometry(.046).scale(1, .62, 1), W.mint, .612 * Math.cos(a), .179, .612 * Math.sin(a), .37);
  }
  const x = -.72, z = -.55;
  turned(k, [[0, .132], [.27, .106], [.424, .061], [2.163, .05], [2.249, .083], [2.44, .052]], W.holly, x, z, 9);
  for (const y of [.286, 2.24]) band(k, y, .092, .019, gold, x, z);
  k.oval(x, .04, z, .481, .206, .427, snow);
  const hook = [v(x, 2.29, z)];
  for (let i = 0; i <= 14; i++) {
    const a = i * Math.PI / 14, r = .36 * (1 - Math.cos(a));
    hook.push(v(x + r * .72, 2.55 + .325 * Math.sin(a), z + r * .55));
  }
  k.tube(hook, .043, W.bronze, 8);
  const tip = hook.at(-1)!;
  k.rod([tip.x, tip.y, tip.z], [tip.x, tip.y - .25, tip.z], .014, W.navy, 5);
  return k.merged('glade-stone');
}

export function stump(): THREE.BufferGeometry {
  const k = kit();
  turned(k, [[0, .42], [.153, .381], [.293, .323], [.704, .303], [.813, .326]], W.timberDark, 0, 0, 11);
  for (let i = 0; i < 9; i++) {
    const a = i * 2 * Math.PI / 9;
    const p = (r: number, y: number) => v(r * Math.cos(a), y, r * Math.sin(a));
    k.tube([p(.48, .033), p(.35, .189), p(.309, .419), p(.314, .766)], t => .082 - .061 * t, i % 2 ? W.timber : W.furDark, 6);
  }
  k.oval(0, .808, 0, .738, .136, .712, snow);
  return k.merged('owl-roost');
}

export function tile(cell: number, ice: boolean, seed: number): THREE.BufferGeometry {
  const k = kit(), r = cell * .5 - .035, shape = new THREE.Shape(), b = r - .099;
  shape.moveTo(-b, -r); shape.lineTo(b, -r); shape.lineTo(r, -b); shape.lineTo(r, b);
  shape.lineTo(b, r); shape.lineTo(-b, r); shape.lineTo(-r, b); shape.lineTo(-r, -b); shape.closePath();
  const base = ice ? mix(W.iceDeep, W.frost, .273 + hash01(seed) * .294) : mix(W.dock, 0x6c767f, hash01(seed) * .67);
  k.add(new THREE.ExtrudeGeometry(shape, { depth: .066, bevelSegments: 1, bevelThickness: .017, bevelSize: .021 }).rotateX(-Math.PI / 2),
    p => mix(base, ice ? W.frost : W.silverDeep, p.y < .07 ? 0 : .176), 0, -.003, 0);
  if (ice) {
    const a = hash01(seed + 6) * Math.PI;
    for (let i = 0; i < 2; i++) {
      const shine = new THREE.OctahedronGeometry(1).scale(r * (i ? .205 : .532), .003, .023).translate(.16 * i, 0, .084 * i).rotateY(a);
      k.add(shine, W.frost, 0, .082, 0, .29);
    }
  } else {
    for (const x of [-b, b]) for (const z of [-b, b]) k.cylinder(x, .084, z, .032, .038, .014, W.silverDeep, 6);
  }
  return k.merged('winter-puzzle-tile');
}

export function entrance(span: number): THREE.BufferGeometry {
  const k = kit();
  const arc = Array.from({ length: 21 }, (_, i) => v(-Math.cos(i * Math.PI / 20) * span / 2, 1.75 + Math.sin(i * Math.PI / 20) * 1.15));
  k.tube(arc, .166, W.holly, 9);
  k.tube(arc.map(p => p.clone().add(v(0, .132))), .101, snow, 7);
  for (const [i, p] of arc.entries()) {
    if (i % 2 === 0) bowParts(k, p.x, p.y, .17, .24, W.scarlet);
    else k.oval(p.x, p.y + .11, .09, .382, .241, .328, snow);
  }
  for (const s of [-1, 1]) {
    const x = s * span / 2;
    turned(k, [[0, .217], [.31, .195], [.43, .124], [1.59, .107], [1.79, .17]], W.timberDark, x);
    band(k, .356, .163, .032, gold, x);
    band(k, 1.74, .161, .033, gold, x);
  }
  lightString(k, arc.map(p => p.clone().add(v(0, -.074, .187))), { spacing: .245, sag: .035, bulb: .055, palette: WARM_BULBS });
  k.adopt(wreathGeometry(.447, 7).translate(0, 2.95, .24));
  bowParts(k, 0, 2.605, .366, .47, W.scarlet);
  return k.merged('maze-portal');
}

export const RACK_SCALE = .66;
const RACK_TOP = .82, UPPER_RACK = 1.082;
export function rackHeight(z: number): number {
  return z < 0 ? UPPER_RACK : RACK_TOP;
}

export function bakeryTable(): THREE.BufferGeometry {
  const k = kit();
  for (const x of [-.94, 1.16]) for (const z of [-.36, .36]) {
    turned(k, [[0, .071], [.091, .086], [.195, .05], [.49, .067], [.54, .096], [.69, .07]], W.timberDark, x, z, 9);
    band(k, .57, .086, .014, gold, x, z);
  }
  for (let i = 0; i < 5; i++) k.box(.11, .715, -.393 + .196 * i, 2.341, .092, .191, i % 2 ? W.timber : W.gingerDark);
  // A draped linen skirt leaves the top free for the animated runners.
  for (let i = 0; i < 11; i++) {
    const x = -.95 + i * .212, h = .518 - .104 * Math.sin(Math.PI * i / 10);
    const hem = new THREE.Shape();
    hem.moveTo(-.106, .755); hem.lineTo(-.106, h + .075);
    hem.bezierCurveTo(-.08, h - .023, .08, h - .023, .106, h + .075);
    hem.lineTo(.106, .755); hem.closePath();
    const fabric = new THREE.ExtrudeGeometry(hem, { depth: .016, bevelEnabled: false, curveSegments: 8 });
    const points = fabric.getAttribute('position');
    for (let j = 0; j < points.count; j++) {
      const fold = Math.cos(points.getX(j) * Math.PI / .212);
      points.setZ(j, points.getZ(j) + (.755 - points.getY(j)) * (.1 + .142 * fold));
    }
    fabric.computeVertexNormals();
    k.add(fabric, i % 2 ? W.cream : W.scarlet, x, 0, .49);
    if (!(i % 2)) k.add(starGeometry(.059, .009), W.paper, x, h + .122, .52 + (.633 - h) * .24);
  }
  k.add(new RoundedBoxGeometry(2.4, .05, 1.03, 2, .024), W.gingerLight, .11, .741, 0);
  k.add(new RoundedBoxGeometry(2.164, .07, .689, 1, .029), W.timber, .11, .154, 0);
  for (const [x, colour] of [[-.555, W.mint], [.105, W.scarlet], [.735, W.navy]] as const) {
    turned(k, [[.189, .116], [.207, .153], [.245, .196], [.331, .223], [.36, .219], [.36, .199], [.258, .163]], colour, x);
    band(k, .35, .22, .012, W.cream, x);
    k.oval(x, .322, 0, .41, .135, .41, W.icing);
  }
  k.box(.11, .777, 0, 2.06, .029, .667, W.dock);
  for (const s of [-1, 1]) {
    k.rod([-.919, .803, .324 * s], [1.14, .803, .324 * s], .021, W.silver, 9);
    const x = .11 + 1.028 * s;
    k.tube([v(x, .8, -.325), v(x, .8, -.226), v(x + s * .104, .866, -.167),
      v(x + s * .104, .866, .167), v(x, .8, .226), v(x, .8, .325)], .019, W.silver, 8);
  }
  for (let i = 0; i < 16; i++) k.rod([-.884 + .133 * i, .808, -.316], [-.884 + .133 * i, .808, .316], .009, W.silver, 5);
  for (const z of [-.28, 0, .28]) k.rod([-.894, .797, z], [1.115, .797, z], .011, W.silverDeep);
  for (const z of [.157, .192, .227]) k.rod([-.894, RACK_TOP - .012, z], [1.115, RACK_TOP - .012, z], .012, W.silver, 8);
  // Raised back row keeps all four faces visible behind the three little ones.
  for (const x of [-.843, 1.063]) {
    k.tube([v(x, .81, -.311), v(x, 1.037, -.311), v(x, 1.059, -.289),
      v(x, 1.059, -.083), v(x, 1.037, -.061), v(x, .81, -.061)], .017, W.silverDeep, 8);
  }
  for (const z of [-.31, -.249, -.187, -.125, -.064]) {
    k.rod([-.889, UPPER_RACK - .012, z], [1.109, UPPER_RACK - .012, z], .012, W.silver, 8);
  }
  k.add(new THREE.CylinderGeometry(.062, .062, .464, 16).rotateZ(Math.PI / 2), W.gingerLight, -.692, .825, .423);
  for (const s of [-1, 1]) k.oval(-.692 + s * .279, .825, .423, .143, .063, .063, W.timberDark);
  turned(k, [[0, .166], [.084, .25], [.294, .26], [.521, .18], [.589, .079], [.673, .17]], W.cream, -1.337, .46);
  band(k, .584, .092, .018, W.scarlet, -1.337, .46);
  bowParts(k, -1.337, .578, .55, .205, W.scarlet);
  k.add(starGeometry(.123, .018), W.ginger, -1.337, .291, .711);
  return k.merged('baking-rack');
}

export function oven(): THREE.BufferGeometry {
  const k = kit();
  // Offset each course by half a brick. The joint returns follow the dome taper.
  const dome = [[0, .918], [.18, .918], [.361, .862], [.565, .858], [.759, .843],
    [.951, .81], [1.125, .746], [1.297, .65], [1.451, .518], [1.595, .302]] as const;
  turned(k, dome, 0x774334, 0, 0, 48);
  for (let row = 1; row < dome.length; row++) {
    const [y, r] = dome[row - 1]!, [top, rim] = dome[row]!;
    const step = Math.PI * 2 / Math.round(15 * r);
    const profile = [[r - .026, y], [r + .024, y + .011], [r + .034, y + .027],
      [rim + .034, top - .027], [rim + .024, top - .011], [rim - .026, top]];
    for (let i = 0; i < Math.round(15 * r); i++) {
      const a = (i + .5 * (row % 2)) * step;
      const brick = new THREE.LatheGeometry(profile.map(([x, h]) => new THREE.Vector2(x, h)), 6, a + .011, step - .022);
      const colour = mix(0x9f382b, 0xd77849, hash01(row * 23 + i) * .76);
      k.paint(brick, p => mix(colour, 0x702c24, .28 * (top - p.y) / (top - y)));
    }
  }
  k.oval(0, 1.525, 0, 1.22, .367, 1.213, snow, 0, true);
  turned(k, [[1.27, .141], [1.879, .132], [1.916, .179], [2.05, .18]], W.dock, .25, -.3, 16);
  band(k, 1.876, .143, .017, W.bronze, .25, -.3);
  band(k, 2.05, .16, .038, snow, .25, -.3);
  const mouth = new THREE.Shape();
  mouth.moveTo(-.406, .27); mouth.lineTo(-.406, .64);
  mouth.absarc(0, .64, .406, Math.PI, 0, true); mouth.lineTo(.406, .27); mouth.closePath();
  k.add(new THREE.ShapeGeometry(mouth), p => mix(0x241625, 0xff5016, Math.pow(Math.max(0, 1 - p.y), 3)), 0, 0, .913, .37);
  const step = Math.PI / 11;
  for (let i = 0; i < 11; i++) {
    const a = i * step + .024, b = (i + 1) * step - .024, block = new THREE.Shape();
    const radius = i === 5 ? .627 : .559;
    block.absarc(0, 0, radius, a, b, false); block.absarc(0, 0, .39, b, a, true); block.closePath();
    k.add(new THREE.ExtrudeGeometry(block, { depth: .404, bevelThickness: .01, bevelSize: .007,
      bevelSegments: 2, curveSegments: 3 }), i === 5 ? W.paper : i % 2 ? 0xd08347 : 0xe89f62, 0, .64, .612);
  }
  k.add(starGeometry(.081, .016), W.scarlet, 0, 1.149, 1.028);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++)
    k.add(new RoundedBoxGeometry(.178, .17, .414, 2, .014), i ? 0xd08347 : 0xe89f62, s * .475, .37 + i * .18, .818);
  k.add(new RoundedBoxGeometry(1.28, .126, .656, 2, .044), W.stoneDark, 0, .226, .877);
  for (const i of [-1, 0, 1]) {
    const x = i * .188, h = i ? .349 : .553;
    k.tube([v(x, .334, .965), v(x, .45, .968), v(x - .045, .35 + h * .65, .957),
      v(x + .035, .35 + h * .887, .948), v(x + .012, .35 + h, .941)], t => .121 * (1 - t * t) + .003, 0xff6519, 10, 1.12);
    k.tube([v(x, .34, 1.033), v(x, .45, 1.041), v(x - .047, .34 + h * .686, 1.022)], t => .073 * (1 - t) + .002, 0xffdf72, 8, 1.22);
    k.add(new THREE.CylinderGeometry(.056, .059, .235, 10).rotateX(Math.PI / 2), W.timberDark, x, .346, 1.014);
    k.add(new THREE.CircleGeometry(.041, 10), W.gingerLight, x, .346, 1.133);
  }
  return k.merged('bakery-oven');
}

export function stable(): THREE.BufferGeometry {
  const k = kit();
  // Sweep the eaves upwards at both ends, with a separate overhanging snow lip.
  const roof = new THREE.Shape();
  roof.moveTo(0, 2.519);
  roof.bezierCurveTo(.46, 2.328, 1.064, 1.81, 1.565, 1.907);
  roof.quadraticCurveTo(1.586, 1.74, 1.434, 1.718);
  roof.bezierCurveTo(.958, 1.718, .52, 2.103, 0, 2.323); roof.closePath();
  const drift = new THREE.Shape();
  drift.moveTo(0, 2.635);
  drift.bezierCurveTo(.433, 2.62, 1.026, 1.924, 1.554, 2.022);
  drift.bezierCurveTo(1.697, 2.019, 1.632, 1.814, 1.49, 1.863);
  drift.bezierCurveTo(.988, 1.833, .536, 2.224, 0, 2.461);
  drift.bezierCurveTo(-.536, 2.224, -.988, 1.833, -1.49, 1.863);
  drift.bezierCurveTo(-1.632, 1.814, -1.697, 2.019, -1.554, 2.022);
  drift.bezierCurveTo(-1.026, 1.924, -.433, 2.62, 0, 2.635); drift.closePath();
  k.add(new THREE.ExtrudeGeometry(drift, { depth: 1.72, bevelSize: .04, bevelThickness: .04,
    bevelSegments: 3, curveSegments: 16 }), p => mix(PALETTE.snowShade, snow, .5 + .6 * (p.y - 1.83)), 0, 0, -.86);
  for (const s of [-1, 1]) {
    for (const z of [-.51, .59]) {
      turned(k, [[0, .128], [.18, .119], [.27, .079], [1.715, .073], [1.816, .108]], W.timberDark, s * 1.194, z, 8);
      for (const y of [.209, 1.627]) band(k, y, .094, .019, W.bronze, s * 1.194, z);
      k.rod([s * 1.19, 1.247, z], [s * .813, 1.775, z], .051, W.timber);
    }
    const eave = new THREE.ExtrudeGeometry(roof, { depth: 1.622, bevelSize: .018, bevelThickness: .018,
      bevelSegments: 3, curveSegments: 13 }).translate(0, 0, -.811);
    if (s < 0) eave.rotateY(Math.PI);
    k.paint(eave, W.timberDark);
    for (let i = 0; i < 4; i++) {
      const z = -.61 + .4 * i;
      k.oval(s * 1.558, 1.943, z, .199, .271 - .08 * hash01(i), .478, snow, 0, true);
    }
    k.tube([v(0, 2.413, .839), v(s * .46, 2.174, .839), v(s * .84, 1.975, .839),
      v(s * 1.193, 1.834, .839), v(s * 1.528, 1.802, .839)], .021, W.paper, 7);
    k.rod([s * 1.416, 1.8, .607], [s * 1.416, 1.596, .607], .018, W.bronze);
    lantern(k, s * 1.416, 1.173, .607, .455);
    for (let j = 0; j < 5; j++)k.box(s * 1.18, .295 + j * .2, .038, .079, .186, 1.04, W.timber);
  }
  for (let j = 0; j < 8; j++)k.box(0, .229 + j * .194, -.503, 2.362, .189, .094, j % 2 ? W.timber : W.gingerDark);
  for (let i = -5; i <= 5; i++) {
    const h = .665 - .108 * Math.abs(i);
    k.box(i * .21, 1.742 + h / 2, .587, .206, h, .084, i % 2 ? W.gingerDark : W.timber);
  }
  // Round hay bales with a spiral end grain and two lengths of binding cord.
  for (const [x, y] of [[-.706, .364], [0, .36], [.706, .356], [-.353, .962]] as const) {
    k.add(new THREE.CylinderGeometry(.34, .35, .598, 22).rotateX(Math.PI / 2),
      p => mix(W.gingerLight, W.paper, .37 + .28 * Math.sin(37 * p.x)), x, y, -.1);
    for (const z of [-.27, .054]) k.add(new THREE.TorusGeometry(.345, .014, 5, 22), W.bronzeDeep, x, y, z);
    k.tube(Array.from({ length: 76 }, (_, j) => {
      const r = .026 + j * .004;
      return v(x + r * Math.cos(.36 * j), y + r * Math.sin(.36 * j), .202);
    }), .013, W.bronzeDeep, 5);
  }
  for (const s of [-1, 1]) {
    k.add(new RoundedBoxGeometry(.105, .471, .381, 1, .028), W.timberDark, s * .765, .24, .534);
    k.box(0, .307, .548 + .17 * s, 1.521, .36, .055, W.timberDark, 0, s * .264);
    k.add(new RoundedBoxGeometry(1.648, .066, .077, 2, .025), W.gingerLight, 0, .492, .548 + .219 * s);
  }
  for (let i = 0; i < 12; i++) k.box(-.66 + i * .12, .313, .757, .113, .334, .042,
    i % 2 ? W.timber : W.gingerDark, 0, .264);
  k.oval(0, .43, .543, 1.54, .248, .427, gold);
  for (let i = 0; i < 9; i++) {
    const x = -.62 + i * .155, y = .554 + .148 * hash01(i), z = .547 + .09 * Math.sin(i);
    const tilt = .143 * Math.cos(i * 2.2);
    k.tube([v(x - tilt, .39, z), v(x, y, z), v(x + tilt * .2, y + .026, z)],
      t => .016 + .059 * Math.sin(t * 2.494), i % 2 ? 0xfb7315 : 0xff9c23, 9);
    for (const s of [-1, 1]) k.tube([v(x, y, z), v(x + tilt * .4 + s * .051, y + .107, z), v(x + tilt * .72 + s * .092, y + .146, z)],
      t => .007 + .026 * Math.sin(t * Math.PI), s < 0 ? W.hollyLight : 0x75aa42, 5);
  }
  k.box(0, 1.75, .671, 2.673, .127, .146, W.timber);
  lightString(k, [v(-1.21, 1.721, .764), v(1.21, 1.721, .764)], { spacing: .29, bulb: .056, sag: .091 });
  k.adopt(wreathGeometry(.306, 3).translate(0, 1.988, .792));
  return k.merged('reindeer-stable');
}

export function mailPost(): THREE.BufferGeometry {
  const k = kit();
  turned(k, [[0, .421], [.09, .435], [.211, .354], [.32, .312], [1.206, .312], [1.234, .391], [1.316, .399], [1.369, .312], [1.455, .16]], W.scarlet);
  for (const [y, r] of [[.187, .376], [.299, .317], [1.239, .394], [1.32, .379]] as const) band(k, y, r, .021, gold);
  k.oval(0, 1.411, 0, .697, .174, .69, snow);
  k.box(0, 1.031, .321, .426, .144, .093, gold);
  k.box(0, 1.016, .371, .368, .072, .018, W.black);
  k.box(0, .684, .321, .381, .253, .054, W.cream);
  for (const s of [-1, 1]) {
    k.rod([s * .18, .799, .351], [0, .676, .351], .012, W.ginger);
    k.tube([v(s * .226, 1.44), v(s * .206, 1.926), v(0, 2.024)], .034, W.navy, 7);
  }
  k.add(starGeometry(.071, .018), W.scarlet, 0, .667, .357);
  k.adopt(bellGeometry(gold, .43).translate(0, 1.986, 0));
  return k.merged('sleigh-mail');
}

export function dockCrate(w: number, seed: number): THREE.BufferGeometry {
  const k = kit();
  const half = w / 2, edge = half - .092, span = w - .264;
  k.box(0, .749, 0, w - .256, 1.41, w - .256, W.timberDark);
  for (let i = 0; i < 6; i++) {
    const x = w * ((i + .5) / 6 - .5);
    k.add(new RoundedBoxGeometry(w / 6 - .008, .083, w - .049, 1, .012), W.timber, x, 1.475, 0);
  }
  for (let i = 0; i < 4; i++) {
    const face = kit();
    for (let j = 0; j < 6; j++) {
      const x = span * ((j + .5) / 6 - .5);
      const colour = mix(W.timber, W.gingerLight, .14 + .53 * hash01(seed * 27 + i * 6 + j));
      face.add(new RoundedBoxGeometry(span / 6 - .007, 1.298, .057, 1, .009),
        p => mix(W.timberDark, colour, .53 + .44 * Math.sin(p.y * 2.13)), x, .758, -.093);
    }
    for (const s of [-1, 1]) {
      face.add(new RoundedBoxGeometry(w - .044, .158, .125, 1, .015), W.timberDark, 0, .759 + s * .659, -.076);
      face.add(new RoundedBoxGeometry(.142, 1.16, .093, 1, .014), W.timber, s * edge, .759, -.078);
      for (const h of [.143, 1.371]) {
        const bracket = new THREE.Shape();
        bracket.moveTo(0, 0); bracket.lineTo(.367, 0); bracket.lineTo(.367, .094);
        bracket.lineTo(.113, .314); bracket.lineTo(0, .314); bracket.closePath();
        const plate = new THREE.ExtrudeGeometry(bracket, { depth: .047, bevelThickness: .003, bevelSize: .004, bevelSegments: 1 });
        const above = h > 1;
        if (s > 0) plate.rotateY(Math.PI);
        if (above) plate.rotateX(Math.PI);
        face.add(plate, 0x344664, s * (half - .008), above ? 1.497 : .021, (s > 0) !== above ? .011 : -.036);
        for (const offset of [.075, .273]) face.oval(s * (half - offset), above ? 1.429 : .089, .017, .05, .05, .026, W.bronze);
      }
    }
    if (i % 2) {
      face.add(new RoundedBoxGeometry(Math.hypot(1.103, w - .367), .135, .062, 1, .009)
        .rotateZ(Math.atan2(1.103, w - .367)), W.timber, 0, .759, -.037);
    } else {
      // Recessed rope pulls and a painted anchor distinguish fixed cargo from goal stars.
      for (const s of [-1, 1]) face.add(new THREE.TorusGeometry(.055, .018, 6, 14), W.dock, s * .312, 1.171, -.041);
      const pull = new THREE.CatmullRomCurve3([v(-.312, 1.17, -.062), v(-.297, 1.084, .024),
        v(-.18, 1.025, .062), v(0, 1.012, .074), v(.18, 1.025, .062), v(.297, 1.084, .024), v(.312, 1.17, -.062)]);
      face.tube(pull.getPoints(30), .031, W.paper, 9);
      face.add(new THREE.TorusGeometry(.077, .021, 6, 18), W.cream, 0, .841, -.049);
      face.box(0, .588, -.052, .051, .365, .028, W.cream);
      face.box(0, .696, -.052, .292, .046, .029, W.cream);
      for (const s of [-1, 1]) {
        const arm = new THREE.CubicBezierCurve3(v(0, .401, -.049), v(s * .153, .455, -.049),
          v(s * .231, .519, -.049), v(s * .26, .602, -.049));
        face.tube(arm.getPoints(10), .025, W.cream, 6);
        face.add(new THREE.ConeGeometry(.073, .113, 3).rotateZ(-s * .207), W.cream, s * .26, .602, -.045);
      }
    }
    k.adopt(face.merged('crate-frame').translate(0, 0, half).rotateY(i * Math.PI / 2));
  }
  const cap = new RoundedBoxGeometry(w - .095, .134, w - .093, 3, .066);
  const p = cap.getAttribute('position');
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j), z = p.getZ(j);
    p.setY(j, p.getY(j) + .024 * Math.cos(x * 4 + z + seed) + .022 * Math.sin(z * 6 + seed));
  }
  cap.computeVertexNormals();
  k.add(cap, q => mix(PALETTE.snowShade, snow, (q.y - 1.489) * 9), 0, 1.533, 0);
  return k.merged('dock-crate');
}

export function dockSwitch(): THREE.BufferGeometry {
  const k = kit();
  turned(k, [[0, .363], [.146, .342], [.236, .239], [.89, .224], [.954, .307], [1.088, .307]], W.navy, 0, 0, 12);
  for (const y of [.276, .716, .813]) band(k, y, .235, .031, W.dockLine);
  k.cylinder(0, 1.109, 0, .257, .306, .043, gold, 16);
  k.oval(0, 1.174, 0, .408, .293, .408, W.scarlet, 0, true);
  k.add(new THREE.TorusGeometry(.116, .019, 6, 18, .8 * Math.PI * 2).rotateZ(.75), W.paper, 0, .508, .232, .31);
  k.add(new THREE.ConeGeometry(.051, .09, 3).rotateZ(-.74), W.paper, .096, .609, .237, .4);
  return k.merged('dock-reset');
}

export function shrine(): THREE.BufferGeometry {
  const k = kit();
  turned(k, [[0, .57], [.17, .543], [.24, .414], [.326, .368], [.623, .251], [.73, .334], [.814, .491], [.891, .49]], W.stoneDark, 0, 0, 8);
  band(k, .27, .404, .023, gold);
  for (const s of [-1, 1]) for (const d of [-1, 1]) k.cylinder(s * .275, 1.126, d * .245, .043, .043, .53, W.timberDark);
  k.cylinder(0, .966, 0, .114, .128, .176, W.cream);
  k.tube([v(0, 1.038), v(0, 1.137), v(.019, 1.226), v(-.03, 1.276)], t => .095 * Math.sin(t * Math.PI) + .007, W.paper, 9, 1.92);
  turned(k, [[1.342, .702], [1.396, .706], [1.462, .497], [1.651, .223], [1.751, .139]], W.holly, 0, 0, 8);
  turned(k, [[1.393, .719], [1.463, .611], [1.59, .391], [1.76, .186], [1.783, .038]], snow, 0, 0, 8);
  k.oval(0, 1.817, 0, .176, .206, .176, gold);
  return k.merged('glade-shrine');
}

export function owl(): THREE.BufferGeometry {
  const k = kit();
  k.oval(0, .308, 0, .466, .566, .409, W.frost, 0, true);
  k.oval(0, .583, .028, .527, .409, .422, W.silver, 0, true);
  for (const s of [-1, 1]) {
    k.oval(.101 * s, .586, .174, .273, .265, .176, snow, 0, true);
    k.oval(.106 * s, .592, .249, .163, .162, .064, gold);
    k.oval(.104 * s, .591, .272, .114, .124, .055, W.navy);
    k.oval(.087 * s, .617, .297, .034, .034, .012, snow);
    k.tube([v(.117 * s, .69), v(.195 * s, .745), v(.24 * s, .83)], t => .081 - .077 * t, snow, 7);
    k.oval(.191 * s, .322, -.043, .156, .411, .335, W.silverDeep, .38 * s);
    for (let i = 0; i < 3; i++) {
      k.oval(.235 * s, .347 - i * .071, .039, .069, .147, .137, W.silver, .43 * s);
      k.oval((.048 + i * .041) * s, .042, .137, .042, .066, .135, W.bronze);
      k.oval(.077 * s, .32 - i * .067, .182 - i * .013, .088, .048, .027, W.silverDeep);
    }
  }
  k.add(new THREE.OctahedronGeometry(.058).scale(1, 1.45, 1.34), W.bronze, 0, .512, .241);
  return k.merged('glade-owl');
}

export function beamStand(receiver: boolean): THREE.BufferGeometry {
  const k = kit(), y = receiver ? 1.013 : .64;
  turned(k, [[0, .541], [.114, .53], [.226, .367], [y * .7, .259], [y - .07, .417], [y, .426]], W.navy, 0, 0, 10);
  band(k, .162, .464, .032, gold); band(k, y, .427, .034, gold);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const pt = (r: number, h: number) => v(Math.sin(a) * r, h, Math.cos(a) * r);
    k.tube([pt(.416, .188), pt(.286, y * .667), pt(.411, y)], .027, W.silver, 6);
    const p = pt(.394, y);
    if (!receiver) k.tube([p, pt(.365, .902), pt(.428, 1.104), pt(.35, 1.21)], t => .052 - .039 * t, gold, 8);
    k.add(new THREE.OctahedronGeometry(.071).scale(1, 1.7, 1), W.mint, p.x, p.y, p.z, .67);
  }
  k.cylinder(0, y, 0, .312, .312, .041, W.iceDeep, 16, .38);
  return k.merged('sleigh-star-stand');
}
