import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FIXTURES, type LampStyle } from './verge-lamps';

const ink = 0x284645,
  brass = 0xd2a556,
  cream = 0xffe8bc,
  cedar = 0x956343,
  plank = 0xc28d58;
type Point = [number, number, number];

/** How far the village book cupboard stands out from its lamp pole, in metres before island scale. */
export const BOOK_SWAP_OFFSET = 0.16;

/** Build one indexed prototype per silhouette. Glass and painted metal share a draw. */
export function fixtureGeometry(style: LampStyle | 'rail', ornament: boolean, distant = false): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const put = (
    g: THREE.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    tilt?: THREE.Quaternion,
    glass = false,
  ) => {
    if (tilt) g.applyQuaternion(tilt);
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count,
      c = new THREE.Color(color);
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('litGlass', new THREE.Float32BufferAttribute(new Float32Array(n).fill(Number(glass)), 1));
    parts.push(g);
  };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, col: number, roll = 0) => {
    put(
      new THREE.BoxGeometry(w, h, d),
      col,
      x,
      y,
      z,
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll),
    );
  };
  const cone = (
    x: number,
    y: number,
    z: number,
    top: number,
    bottom: number,
    h: number,
    col: number,
    sides = 8,
    glass = false,
  ) => put(new THREE.CylinderGeometry(top, bottom, h, sides), col, x, y, z, undefined, glass);
  const rod = (a: Point, b: Point, r: number, col: number) => {
    const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    put(
      new THREE.CylinderGeometry(r, r, v.length(), 6),
      col,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      new THREE.Quaternion().setFromUnitVectors(up, v.normalize()),
    );
  };
  const arc = (points: Point[], r: number, col: number) => {
    const curve = new THREE.CatmullRomCurve3(points.map((v) => new THREE.Vector3(...v)));
    put(new THREE.TubeGeometry(curve, 12, r, 6, false), col, 0, 0, 0);
  };
  const { lensX: x, lensY: y } = FIXTURES[style === 'rail' ? 'trail' : style];
  if (distant) {
    // At street-to-street distances keep the lit lens, arm and accessory silhouettes.
    // The bolts, book spines and individual petals are smaller than a pixel.
    if (style === 'trail' || style === 'rail') {
      if (style === 'trail') box(0, .56, 0, .26, 1.23, .26, cedar);
      cone(0, y, 0, .165, .17, .25, cream, 6, true);
      cone(0, 1.53, 0, .09, .26, .16, ink, 6);
    } else {
      const pole = style === 'harbor' ? cedar : style === 'village' ? 0x476153 :
        style === 'market' ? 0x28494a : 0x59676b;
      cone(0, .15, 0, .21, .34, .35, pole, 5);
      cone(0, (y + .62) / 2, 0, .085, .14, y + .05, pole, 5);
      rod([0, y - .25, 0], [x * .6, y + .4, 0], .067, pole);
      rod([x * .6, y + .4, 0], [x, y + .27, 0], .059, pole);
      rod([x, y + .27, 0], [x, y + .13, 0], .04, pole);
      const wide = style === 'market' || style === 'works';
      cone(x, y + (wide ? .12 : .248), 0, .09, wide ? .46 : .31, wide ? .2 : .13,
        style === 'works' ? 0xc38747 : style === 'market' ? 0x42756e : pole, 6);
      cone(x, y - (wide ? .065 : 0), 0, wide ? .27 : .22, .15, wide ? .17 : .4, cream, 6, true);
      if (ornament && style === 'village') {
        box(.36, 1.55, 0, .41, .65, .7, plank);
        for (const side of [-1, 1]) box(.38, 1.93, side * .206, .54, .063, .49, 0xa75042, side * .33);
      } else if (ornament && style === 'market') {
        rod([0, 2.7, 0], [.62, 2.82, 0], .037, brass);
        rod([.62, 2.82, 0], [.62, 2.28, 0], .022, ink);
        cone(.62, 2.17, 0, .33, .2, .22, 0xa65f43, 6);
        cone(.62, 2.32, 0, .27, .35, .16, 0x4e7550, 7);
        for (const [i, tint] of [0xf8b5c8, 0xe97d88, 0xffc485].entries())
          cone(.62 + .16 * Math.cos(i * 2.1), 2.4, .16 * Math.sin(i * 2.1), .09, .12, .09, tint, 5);
      } else if (ornament && style === 'harbor') {
        box(.08, 1.77, 0, .2, .08, .64, brass);
        for (const side of [-1, 1]) {
          rod([.12, 1.77, side * .245], [.12, 1.29, side * .245], .023, plank);
          cone(.12, 1.2 + .065 * side, side * .245, .1, .115, .35, side > 0 ? 0x477e82 : 0xcf6347, 5);
        }
      } else if (ornament && style === 'works') {
        box(.11, 1.62, 0, .17, .78, .53, pole);
        box(.21, 1.62, 0, .05, .69, .46, cream);
      }
    }
  } else if (style === 'trail' || style === 'rail') {
    // A timber trail bollard with an opal band, a rain cap and reflective blazes.
    if (style === 'trail') {
      box(0, 0.56, 0, 0.26, 1.23, 0.26, cedar);
      box(0, 0.2, 0, 0.29, 0.06, 0.29, ink);
      box(0.137, 0.86, 0, 0.018, 0.18, 0.13, 0xf3c071);
      box(0.149, 0.86, 0, 0.012, 0.052, 0.088, 0x486654);
    }
    cone(0, 1.16, 0, 0.22, 0.15, 0.1, ink);
    cone(0, y, 0, 0.165, 0.17, 0.25, cream, 8, true);
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5])
      rod(
        [0.16 * Math.cos(a), 1.16, 0.16 * Math.sin(a)],
        [0.16 * Math.cos(a), 1.46, 0.16 * Math.sin(a)],
        0.018,
        ink,
      );
    cone(0, 1.53, 0, 0.09, 0.26, 0.16, ink);
  } else {
    const iron =
      style === 'market'
        ? 0x28494a
        : style === 'village'
          ? 0x476153
          : style === 'harbor'
            ? 0x365c69
            : 0x59676b;
    const wood = style === 'harbor';
    cone(0, 0.028, 0, 0.32, 0.36, 0.13, 0x8b887c);
    cone(0, 0.12, 0, 0.23, 0.29, 0.32, wood ? 0x74736b : iron);
    for (const z of [-0.17, 0.17])
      for (const x of [-0.17, 0.17]) cone(x, 0.11, z, 0.027, 0.03, 0.05, brass, 6);
    cone(0, 0.34, 0, 0.16, 0.22, 0.16, wood ? cedar : iron);
    cone(0, (y + 0.65) / 2, 0, 0.083, 0.138, y - 0.14, wood ? cedar : iron);
    for (const h of [0.46, 0.62, y - 0.45]) cone(0, h, 0, 0.149, 0.149, 0.065, wood ? ink : brass);
    if (style === 'works') {
      rod([0, y - 0.22, 0], [0.48, y + 0.43, 0], 0.076, iron);
      rod([0.46, y + 0.42, 0], [x, y + 0.42, 0], 0.076, iron);
      rod([x, y + 0.42, 0], [x, y + 0.18, 0], 0.056, iron);
      for (const h of [0.65, 0.87]) cone(0, h, 0, 0.14, 0.14, 0.1, 0xf8b744);
    } else if (wood) {
      box(0.4, y + 0.4, 0, 1.2, 0.14, 0.15, cedar);
      rod([0, y - 0.19, 0], [0.66, y + 0.38, 0], 0.06, cedar);
      cone(0, y + 0.56, 0, 0.045, 0.17, 0.25, ink);
      rod([x, y + 0.41, 0], [x, y + 0.2, 0], 0.036, brass);
      for (const h of [0.79, 0.84, 0.89]) cone(0, h, 0, 0.148, 0.148, 0.033, plank, 10);
    } else {
      arc(
        [
          [0, y - 0.37, 0],
          [0.1, y + 0.02, 0],
          [0.55 * x, y + 0.41, 0],
          [0.9 * x, y + 0.39, 0],
          [x, y + 0.21, 0],
        ],
        0.055,
        iron,
      );
      arc(
        [
          [0.04, y - 0.32, 0],
          [0.39, y - 0.09, 0],
          [0.48, y + 0.1, 0],
          [0.37, y + 0.16, 0],
          [0.32, y + 0.08, 0],
        ],
        0.028,
        brass,
      );
      cone(0, y + 0.13, 0, 0.02, 0.1, 0.24, brass);
    }
    if (style === 'market' || style === 'works') {
      cone(x, y + 0.12, 0, 0.13, 0.46, 0.2, style === 'market' ? 0x42756e : 0xc38747, 12);
      cone(x, y + 0.025, 0, 0.46, 0.38, 0.046, cream, 12);
      cone(x, y - 0.065, 0, 0.27, 0.17, 0.17, cream, 12, true);
      cone(x, y - 0.17, 0, 0.17, 0.09, 0.06, brass);
    } else {
      cone(x, y, 0, 0.22, 0.145, 0.4, cream, 6, true);
      cone(x, y + 0.248, 0, 0.055, 0.31, 0.13, iron, 6);
      cone(x, y - 0.232, 0, 0.19, 0.105, 0.1, iron, 6);
      cone(x, y - 0.32, 0, 0.075, 0.016, 0.09, brass);
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3,
          sx = Math.sin(a),
          sz = Math.cos(a);
        rod([x + sx * 0.145, y - 0.2, sz * 0.145], [x + sx * 0.22, y + 0.2, sz * 0.22], 0.016, iron);
      }
    }
    if (ornament && style === 'village') {
      // An open book exchange: pitched red roof, inset back, shelf and coloured spines. It stands
      // off the pole on two iron straps (BOOK_SWAP_OFFSET) instead of being sunk into it.
      const o = BOOK_SWAP_OFFSET;
      for (const h of [1.33, 1.72]) box(0.08 + o / 2, h, 0, 0.16 + o, 0.05, 0.1, iron);
      box(0.14 + o, 1.53, 0, 0.3, 0.66, 0.7, cedar);
      box(0.31 + o, 1.52, 0, 0.055, 0.45, 0.59, 0x493f3d);
      for (const z of [-0.34, 0.34]) box(0.28 + o, 1.53, z, 0.38, 0.66, 0.065, plank);
      box(0.28 + o, 1.27, 0, 0.4, 0.065, 0.72, plank);
      const spines = [0x53807d, 0xbc5f49, 0xd9ab62, 0x657d95, 0xa65452];
      spines.forEach((color, i) => {
        const h = 0.2 + (i % 3) * 0.055,
          z = -0.23 + i * 0.099;
        box(0.35 + o, 1.31 + h / 2, z, 0.18, h, 0.076, color);
        box(0.446 + o, 1.36, z, 0.013, 0.021, 0.051, cream);
      });
      for (const side of [-1, 1]) box(0.22 + o, 1.93, side * 0.206, 0.54, 0.063, 0.49, 0xa75042, side * 0.33);
      box(0.39 + o, 1.785, 0, 0.075, 0.15, 0.7, cream);
    }
    if (ornament && style === 'market') {
      // A suspended flower basket beneath the brass return arm.
      rod([0, 2.68, 0], [0.64, 2.82, 0], 0.037, brass);
      for (let j = 0; j < 3; j++) {
        const a = (j * 2 * Math.PI) / 3;
        rod([0.62, 2.8, 0], [0.62 + 0.31 * Math.cos(a), 2.26, 0.31 * Math.sin(a)], 0.014, ink);
      }
      cone(0.62, 2.17, 0, 0.33, 0.2, 0.22, 0xa65f43, 10);
      cone(0.62, 2.26, 0, 0.35, 0.35, 0.06, brass, 10);
      for (let j = 0; j < 12; j++) {
        const a = j * 2.4,
          r = 0.1 + (0.22 * (j % 3)) / 2,
          xx = 0.62 + r * Math.cos(a),
          zz = r * Math.sin(a);
        cone(xx, 2.3 + 0.045 * Math.sin(a), zz, 0.086, 0.057, 0.16, 0x4e7550, 5);
        const bloom = 2.39 + 0.05 * Math.sin(a),
          petal = [0xf8b5c8, 0xe97d88, 0xffc485][j % 3]!;
        for (let k = 0; k < 4; k++) {
          const curl = a + (k * Math.PI) / 2;
          cone(
            xx + 0.042 * Math.cos(curl),
            bloom,
            zz + 0.042 * Math.sin(curl),
            0.047,
            0.024,
            0.048,
            petal,
            5,
          );
        }
        cone(xx, bloom + 0.018, zz, 0.031, 0.026, 0.035, 0xefbf62, 6);
      }
    }
    if (ornament && style === 'harbor') {
      // A cleat with a pair of returned fishing floats and their painted waterlines.
      box(0.08, 1.77, 0, 0.2, 0.08, 0.64, brass);
      for (const [j, z] of [-0.245, 0.245].entries()) {
        const h = 1.13 + 0.13 * j,
          color = j ? 0x477e82 : 0xcf6347;
        rod([0.12, 1.78, z], [0.12, h + 0.18, z], 0.025, plank);
        cone(0.12, h + 0.17, z, 0.047, 0.12, 0.15, cream);
        cone(0.12, h, z, 0.12, 0.105, 0.2, color);
        cone(0.12, h + 0.055, z, 0.124, 0.124, 0.044, cream);
        cone(0.12, h - 0.15, z, 0.105, 0.025, 0.1, color);
      }
    }
    if (ornament && style === 'works') {
      box(0.11, 1.62, 0, 0.17, 0.78, 0.53, iron);
      box(0.21, 1.62, 0, 0.05, 0.69, 0.46, cream);
      box(0.13, 2.02, 0, 0.34, 0.06, 0.62, iron);
    }
  }
  const geometry = mergeGeometries(parts)!;
  parts.forEach((part) => part.dispose());
  return geometry;
}
