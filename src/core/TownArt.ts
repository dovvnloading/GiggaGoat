import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ToyPaint, ink, cream, gold, mint, coral, blue } from './PrizeArt';
import { bowlingPins, pedalX } from './TownSecrets';
import type { TownId } from './TownSites';

const wood = 0x986345,
  pale = 0xe2ac71,
  iron = 0x455362,
  green = 0x588764,
  red = 0xb74b43,
  white = 0xfff3da,
  dark = 0x342f3d,
  copper = 0xbd7547;
type Build = (a: ToyPaint) => void;
type V = [number, number, number];
export interface TownPiece {
  mesh: T.Mesh;
  x: number;
  y: number;
  z: number;
}
export interface TownModel {
  root: T.Group;
  parts: Record<string, TownPiece>;
}
const eye = (a: ToyPaint, x: number, y: number, z: number, r = 0.042) => a.ball(dark, [x, y, z], [r, r, r]);
function feet(a: ToyPaint, c: number, x: number, z: number) {
  for (const s of [-1, 1]) a.ball(c, [x + s * 0.18, 0.055, z + s * 0.2], [0.115, 0.05, 0.2], [0, s * 0.18, 0]);
}
function basket(a: ToyPaint, r = 0.46) {
  a.tube(wood, [0, 0.22, 0], r, 0.4, r * 0.76);
  for (const h of [0.14, 0.32, 0.44]) a.ring(pale, [0, h, 0], r * (0.72 + h * 0.62), 0.032);
  a.tube(0x654833, [0, 0.428, 0], r * 0.86, 0.018);
}
function post(a: ToyPaint, h: number) {
  a.box(wood, [0, h / 2, 0], [0.14, h, 0.16]);
  a.box(pale, [0, h + 0.03, 0], [0.18, 0.09, 0.2]);
  a.box(iron, [0, 0.14, 0], [0.19, 0.27, 0.21]);
}
function wheel(a: ToyPaint, r: number) {
  a.ring(iron, [0, 0, 0], r, 0.07, [0, 0, 0]);
  a.ball(copper, [0, 0, 0], [0.11, 0.11, 0.09]);
  for (let i = 0; i < 4; i++) {
    const t = (i * Math.PI) / 4;
    a.rod(blue, [-r * Math.cos(t), -r * Math.sin(t), 0], [r * Math.cos(t), r * Math.sin(t), 0], 0.036);
  }
}
function duck(a: ToyPaint) {
  a.ball(gold, [0, 0.34, 0], [0.43, 0.27, 0.28]);
  a.ball(gold, [0.28, 0.61, 0], [0.22, 0.23, 0.22]);
  a.ball(coral, [0.49, 0.56, 0.01], [0.16, 0.063, 0.13]);
  a.ball(cream, [-0.12, 0.37, 0.24], [0.21, 0.13, 0.055], [0, 0, -0.23]);
  eye(a, 0.36, 0.66, 0.17);
  eye(a, 0.36, 0.66, -0.17);
  for (const x of [-0.22, 0.21]) for (const z of [-0.19, 0.19]) a.ball(iron, [x, 0.12, z], [0.12, 0.12, 0.045]);
  a.rod(copper, [0, 0.33, 0.22], [0, 0.33, 0.44], 0.037);
  for (const x of [-0.095, 0.095]) a.ring(gold, [x, 0.36, 0.44], 0.087, 0.027, [0, 0, 0]);
  a.rod(wood, [-0.38, 0.36, 0], [-0.66, 0.4, 0], 0.034);
  a.ring(gold, [-0.65, 0.42, 0], 0.1, 0.03, [0, 0, 0]);
}
function horn(a: ToyPaint, c: number) {
  a.tube(iron, [0, 0.44, 0], 0.09, 0.88);
  a.tube(copper, [0, 0.88, 0], 0.15, 0.22, 0.09);
  a.tube(c, [0, 1.1, 0], 0.34, 0.3, 0.13);
  a.tube(ink, [0, 1.255, 0], 0.29, 0.012);
  a.ring(gold, [0, 1.26, 0], 0.32, 0.036);
}
function cookie(a: ToyPaint) {
  a.ball(0xe9a55b, [0, 0.2, 0], [0.33, 0.31, 0.115]);
  a.ball(pale, [0, 0.09, 0.08], [0.22, 0.13, 0.09]);
  for (const s of [-1, 1]) {
    a.ball(0xe9a55b, [s * 0.33, 0.23, 0], [0.16, 0.075, 0.08], [0, 0, s * 0.32]);
    a.rod(copper, [s * 0.16, 0.4, 0], [s * 0.26, 0.57, -0.03], 0.064);
    a.rod(copper, [s * 0.26, 0.57, -0.03], [s * 0.18, 0.62, -0.1], 0.048);
    eye(a, s * 0.11, 0.24, 0.111, 0.027);
  }
}
export function buildTownModel(id: TownId, mat: T.Material, ground: (x: number, z: number) => number): TownModel {
  const root = new T.Group(),
    parts: Record<string, TownPiece> = {},
    fixed: T.BufferGeometry[] = [];
  function piece(name: string, x: number, y: number, z: number, build: Build) {
    const a = new ToyPaint();
    build(a);
    const m = a.mesh(mat);
    const h = ground(x, z) + y;
    if (name) {
      m.name = name;
      m.position.set(x, h, z);
      parts[name] = { mesh: m, x, y: h, z };
      root.add(m);
    } else {
      m.geometry.translate(x, h, z);
      fixed.push(m.geometry);
    }
  }
  const set = (x: number, z: number, build: Build) => piece('', x, 0, z, build);
  switch (id) {
    case 'pumpkin':
      set(-1.9, 0, a => {
        for (const z of [-0.43, 0.43]) a.box(wood, [0, 0.11, z], [0.94, 0.2, 0.1]);
      });
      piece('actor', -1.9, 0.42, 0, a => {
        for (let j = 0; j < 8; j++) {
          const t = (j * Math.PI) / 4;
          a.ball(j % 2 ? 0xe68036 : 0xe99b38, [0.21 * Math.cos(t), 0, 0.21 * Math.sin(t)], [0.235, 0.36, 0.235]);
        }
        a.rod(green, [0, 0.31, 0], [0.08, 0.51, 0.02], 0.056);
      });
      // The milkman's measuring ticks give the player a sight line down the lane.
      for (const x of [-1.25, -0.55, 0.15, 0.85])
        for (const z of [-0.57, 0.57]) set(x, z, a => a.box(pale, [0, 0.034, 0], [0.14, 0.045, 0.055]));
      bowlingPins.forEach(([x, z], i) =>
        piece('pin' + i, x, 0, z, a => {
          a.tube(white, [0, 0.23, 0], 0.125, 0.45, 0.15);
          a.tube(cream, [0, 0.5, 0], 0.065, 0.13, 0.125);
          a.tube(coral, [0, 0.59, 0], 0.074, 0.06);
          a.ring(blue, [0, 0.28, 0], 0.133, 0.018);
        }),
      );
      break;
    case 'sock':
      for (const x of [-1.85, 1.95]) set(x, 0, a => post(a, 1.6));
      set(0, 0, a => {
        a.rod(ink, [-1.85, 1.56, 0], [1.95, 1.56, 0], 0.018);
        for (const x of [-0.5, 0.12, 0.71]) {
          a.box(x === 0.12 ? mint : cream, [x, 1.31, 0], [0.37, 0.47, 0.04], [0, 0, 0.06]);
          a.box(pale, [x, 1.59, 0], [0.047, 0.14, 0.05]);
        }
      });
      piece('actor', -1.67, 1.46, 0.06, a => {
        a.box(red, [0, -0.2, 0], [0.25, 0.42, 0.13]);
        a.ball(coral, [0.11, -0.4, 0.02], [0.22, 0.113, 0.091]);
        a.box(cream, [0, 0, 0], [0.27, 0.11, 0.15]);
      });
      set(2, 0.6, a => basket(a));
      break;
    case 'tractor':
      set(0, 0, a => {
        a.box(iron, [0, 0.16, 0], [1.55, 0.23, 0.85]);
        a.box(0x567d65, [0.12, 0.62, 0], [1.22, 0.84, 0.76]);
        for (let i = 0; i < 6; i++) a.box(ink, [0.73, 0.62, -0.27 + i * 0.106], [0.055, 0.48, 0.046]);
        a.tube(iron, [0.48, 1.27, 0], 0.105, 0.57);
        a.box(gold, [-0.25, 0.85, 0.39], [0.3, 0.13, 0.025]);
        a.ball(iron, [-0.48, 1.03, 0], [0.22, 0.16, 0.26]);
      });
      piece('wheel', -0.32, 0.6, 0.48, a => wheel(a, 0.42));
      piece('actor', 0.48, 1.59, 0, a => {
        a.tube(iron, [0, 0, 0], 0.17, 0.09, 0.14);
        a.tube(copper, [0, 0.058, 0], 0.09, 0.05);
      });
      break;
    case 'egg':
      set(-2, 0, a => {
        for (let i = 0; i < 10; i++) {
          const t = (i * Math.PI) / 5;
          a.ball(
            i % 2 ? pale : wood,
            [0.31 * Math.cos(t), 0.14, 0.31 * Math.sin(t)],
            [0.27, 0.105, 0.125],
            [0, -t + 1.4, 0],
          );
        }
      });
      set(2, 0, a => {
        a.tube(blue, [0, 0.09, 0], 0.29, 0.12);
        a.tube(cream, [0, 0.27, 0], 0.13, 0.27);
        a.tube(coral, [0, 0.52, 0], 0.36, 0.32, 0.13);
        a.ring(white, [0, 0.61, 0], 0.32, 0.024);
      });
      piece('actor', -2, 0.31, 0, a => {
        a.ball(0xf4d5a5, [0, 0, 0], [0.22, 0.31, 0.23]);
        for (const [x, y] of [
          [-0.07, 0.05],
          [0.09, -0.05],
          [0.02, 0.17],
        ])
          a.ball(0xb28a67, [x!, y!, 0.194], [0.025, 0.022, 0.018]);
      });
      break;
    case 'sunflower':
      for (let i = 0; i < 3; i++) {
        const x = pedalX(i);
        set(x, -0.12, a => {
          a.tube(copper, [0, 0.19, 0], 0.33, 0.36, 0.23);
          a.ring(pale, [0, 0.38, 0], 0.33, 0.045);
          a.tube(dark, [0, 0.38, 0], 0.29, 0.025);
        });
        piece('plant' + i, x, 0.38, -0.12, a => {
          a.rod(green, [0, 0, 0], [0, 1.11, 0], 0.045);
          for (const s of [-1, 1]) a.ball(green, [s * 0.17, 0.5 + s * 0.12, 0], [0.24, 0.095, 0.08], [0, 0, s * 0.5]);
          for (let j = 0; j < 9; j++) {
            const t = (j * Math.PI * 2) / 9;
            a.ball(gold, [0.22 * Math.cos(t), 1.1 + 0.22 * Math.sin(t), 0], [0.175, 0.095, 0.058], [0, 0, t]);
          }
          a.ball(wood, [0, 1.1, 0.075], [0.16, 0.16, 0.068]);
        });
      }
      piece('actor', -2, 0.1, 0.62, a => {
        a.tube(blue, [0, 0.23, 0], 0.25, 0.4);
        a.ring(copper, [-0.25, 0.34, 0], 0.19, 0.043, [0, 0, 0]);
        a.rod(blue, [0.13, 0.18, 0], [0.49, 0.5, 0], 0.069);
        a.ball(mint, [0.51, 0.5, 0], [0.105, 0.077, 0.09]);
      });
      break;
    case 'scarecrow':
      set(0, 1.45, a => {
        a.ball(0xa5a69a, [0, 0.048, 0], [0.7, 0.11, 0.51]);
        feet(a, cream, 0, 0);
      });
      piece('actor', 0, 0, -2.2, a => {
        a.rod(wood, [0, 0, 0], [0, 1.61, 0], 0.071);
        a.rod(pale, [-0.68, 1.11, 0], [0.68, 1.11, 0], 0.059);
        a.ball(0x617d89, [0, 0.86, 0], [0.33, 0.41, 0.2]);
        a.ball(pale, [0, 1.37, 0], [0.27, 0.26, 0.24]);
        a.tube(wood, [0, 1.59, 0], 0.41, 0.065);
        a.tube(wood, [0, 1.7, 0], 0.22, 0.22, 0.28);
        eye(a, -0.095, 1.39, 0.219);
        eye(a, 0.095, 1.39, 0.219);
        a.box(coral, [0, 1.14, 0.09], [0.38, 0.09, 0.24], [0, 0, -0.13]);
        for (const s of [-1, 1]) a.ball(0x617d89, [s * 0.38, 1.07, 0], [0.26, 0.13, 0.135], [0, 0, s * 0.21]);
      });
      break;
    case 'striker':
      set(0, 0, a => {
        a.box(wood, [0, 1.16, -0.26], [0.27, 2.32, 0.24]);
        a.rod(iron, [0, 0.15, -0.06], [0, 2.23, -0.06], 0.038);
        for (let i = 0; i < 6; i++) a.box(cream, [0.11, 0.52 + i * 0.26, -0.11], [0.15, 0.034, 0.06]);
        a.tube(gold, [0, 2.37, -0.19], 0.105, 0.29, 0.32);
        a.ring(copper, [0, 2.23, -0.19], 0.3, 0.034);
        a.box(iron, [0, 0.08, 0.48], [0.85, 0.15, 1.17]);
        a.box(coral, [0, 0.18, 0.7], [0.78, 0.1, 0.64]);
      });
      piece('actor', 0, 0.3, 0.005, a => a.tube(blue, [0, 0, 0], 0.136, 0.19));
      break;
    case 'churn':
      set(0, 0, a => {
        a.tube(wood, [0, 0.48, 0], 0.4, 0.92, 0.46);
        for (const y of [0.14, 0.66, 0.94]) a.ring(iron, [0, y, 0], 0.45 - y * 0.055, 0.037);
        a.tube(pale, [0, 0.96, 0], 0.42, 0.09);
        a.rod(iron, [0, 0.92, 0], [0, 1.31, 0], 0.05);
      });
      piece('wheel', 0, 1.29, 0, a => {
        a.rod(gold, [0, 0, 0], [0.37, 0, 0], 0.043);
        a.tube(wood, [0.37, 0.08, 0], 0.075, 0.18);
      });
      piece('actor', 0, 1.02, 0.06, a => {
        a.box(0xffcf63, [0, 0.12, 0], [0.5, 0.24, 0.35], [0, 0.13, 0]);
      });
      break;
    case 'apple':
      set(-1.8, 0, a => {
        a.tube(wood, [0, 0.83, 0], 0.12, 1.66, 0.2);
        a.rod(wood, [0, 1.04, 0], [0.52, 1.76, 0], 0.095);
        for (const [x, y, z] of [
          [-0.35, 1.82, 0],
          [0.08, 2.1, -0.11],
          [0.51, 1.95, -0.13],
        ])
          a.ball(green, [x!, y!, z!], [0.5, 0.42, 0.49]);
      });
      set(1.1, 0, a => {
        a.ring(pale, [0, 0.075, 0], 0.52, 0.038);
      });
      piece('actor', -1.8, 1.85, 0.32, a => {
        a.ball(red, [0, 0, 0], [0.22, 0.22, 0.21]);
        a.rod(wood, [0, 0.15, 0], [0.033, 0.29, 0], 0.026);
        a.ball(green, [0.098, 0.23, 0], [0.103, 0.044, 0.056], [0, 0, 0.28]);
      });
      break;
    case 'regatta':
      set(0, -0.16, a => {
        a.box(blue, [0, 0.28, 0], [4.75, 0.26, 0.5]);
        a.box(0x77c6ca, [0, 0.421, 0], [4.58, 0.018, 0.36]);
        for (const z of [-0.27, 0.27]) a.box(pale, [0, 0.45, z], [4.8, 0.11, 0.069]);
        for (const x of [-1.85, 1.85]) a.box(wood, [x, 0.13, 0], [0.26, 0.26, 0.57]);
      });
      for (let i = 0; i < 3; i++)
        set(pedalX(i), 0.68, a => {
          a.tube(iron, [0, 0.07, 0], 0.31, 0.14);
          a.tube(blue, [0, 0.17, 0], 0.26, 0.11);
        });
      for (const side of [-1, 1])
        set(side * 2.22, -0.44, a => {
          a.rod(wood, [0, 0.28, 0], [0, 0.95, 0], 0.025);
          for (let row = 0; row < 2; row++)
            for (let col = 0; col < 3; col++)
              a.box(
                side < 0 ? (col % 2 ? cream : coral) : (row + col) % 2 ? cream : ink,
                [col * 0.074, 0.85 + row * 0.07, 0],
                [0.074, 0.07, 0.026],
              );
        });
      piece('actor', -1.85, 0.46, -0.16, a => {
        a.ball(wood, [0, 0.1, 0], [0.3, 0.115, 0.14]);
        a.rod(pale, [0, 0.12, 0], [0, 0.56, 0], 0.018);
        a.add(new T.ConeGeometry(0.21, 0.36, 3), cream, [0.025, 0.34, 0], [1, 1, 0.17]);
      });
      break;
    case 'echo':
      set(-2, 0, a => horn(a, red));
      set(2, 0, a => horn(a, blue));
      piece('actor', -2, 1.22, 0, a => {
        for (let i = 0; i < 3; i++) a.ring(gold, [0, 0.12 * i, 0], 0.19 + i * 0.078, 0.023);
      });
      break;
    case 'pedals':
      set(0, -0.65, a => {
        a.box(iron, [0, 0.56, 0], [1.88, 1.1, 0.62]);
        a.box(wood, [0, 0.56, 0.315], [1.65, 0.81, 0.032]);
        for (const x of [-0.44, 0.44]) {
          a.ring(dark, [x, 0.54, 0.352], 0.29, 0.048, [0, 0, 0]);
          a.ball(ink, [x, 0.54, 0.366], [0.19, 0.19, 0.042]);
        }
        a.box(ink, [0, 1.16, 0], [0.64, 0.09, 0.16]);
      });
      for (let i = 0; i < 3; i++) {
        const color = [coral, gold, mint][i]!;
        set(pedalX(i), 0.7, a => {
          a.box(iron, [0, 0.07, 0], [0.6, 0.14, 0.65]);
          a.box(color, [0, 0.16, 0], [0.5, 0.09, 0.5], [-0.13, 0, 0]);
          a.tube(cream, [0, 0.22, 0.13], 0.068, 0.05);
        });
        piece('lamp' + i, (i - 1) * 0.42, 0.99, -0.3, a => a.ball(color, [0, 0, 0], [0.088, 0.082, 0.05]));
      }
      break;
    case 'biscuit':
      set(0.9, 0, a => {
        a.box(wood, [0, 0.15, -0.19], [1.16, 0.29, 1.0]);
        a.box(copper, [0, 0.34, -0.18], [1.02, 0.07, 0.79]);
        for (const x of [-0.48, 0.48]) a.rod(iron, [x, 0.37, -0.53], [x, 1.55, -0.53], 0.059);
        a.box(iron, [0, 1.54, -0.48], [1.09, 0.12, 0.22]);
        feet(a, cream, 0, 0.78);
      });
      set(-1.5, 0, a => {
        a.box(iron, [0, 0.12, 0], [0.4, 0.24, 0.46]);
        a.rod(copper, [0, 0.15, 0], [0.18, 0.79, 0], 0.055);
        a.ball(red, [0.18, 0.85, 0], [0.108, 0.108, 0.108]);
      });
      piece('press', 0.9, 1.45, -0.22, a => {
        a.tube(iron, [0, -0.2, 0], 0.069, 0.42);
        a.tube(copper, [0, -0.46, 0], 0.34, 0.1);
      });
      piece('actor', 0.9, 0.39, 0.08, cookie);
      break;
    case 'photo':
      set(0, -1.25, a => {
        for (let i = 0; i < 3; i++) {
          const t = i * 2.094;
          a.rod(wood, [0.47 * Math.sin(t), 0, 0.47 * Math.cos(t)], [0, 1.13, 0], 0.046);
        }
        a.box(wood, [0, 1.37, 0], [0.84, 0.55, 0.48]);
        a.ball(ink, [0.1, 1.38, 0.25], [0.19, 0.18, 0.15]);
        a.ring(gold, [0.1, 1.38, 0.36], 0.15, 0.025, [0, 0, 0]);
        a.box(cream, [-0.26, 1.73, 0], [0.31, 0.17, 0.13]);
        a.rod(iron, [0.42, 1.32, 0], [0.65, 0.82, 0.2], 0.018);
      });
      set(0, 1.45, a => feet(a, gold, 0, 0));
      piece('actor', 0, 1.12, -0.96, a => {
        a.box(cream, [0, -0.29, 0], [0.61, 0.61, 0.045]);
        a.box(blue, [0, -0.28, 0.031], [0.52, 0.46, 0.025]);
        for (const [x, y, c] of [
          [-0.105, -0.28, pale],
          [0.14, -0.21, mint],
        ]) {
          a.ball(c!, [x!, y!, 0.065], [0.115, 0.13, 0.032]);
          a.rod(copper, [x! - 0.07, y! + 0.09, 0.06], [x! - 0.1, y! + 0.18, 0.05], 0.024);
          a.rod(copper, [x! + 0.07, y! + 0.09, 0.06], [x! + 0.1, y! + 0.18, 0.05], 0.024);
          eye(a, x! - 0.04, y!, 0.099, 0.014);
          eye(a, x! + 0.04, y!, 0.099, 0.014);
        }
      });
      break;
    case 'hydrant':
      set(-1.6, 0, a => {
        a.tube(red, [0, 0.55, 0], 0.235, 0.91, 0.27);
        a.ball(red, [0, 1.02, 0], [0.28, 0.23, 0.28]);
        a.ring(cream, [0, 0.2, 0], 0.265, 0.048);
        a.ring(copper, [0, 0.93, 0], 0.245, 0.05);
        for (const s of [-1, 1]) a.ball(red, [s * 0.27, 0.61, 0], [0.17, 0.14, 0.14]);
        a.tube(gold, [0, 1.24, 0], 0.083, 0.1);
      });
      set(1.3, 0, a => {
        a.tube(iron, [0, 0.044, 0], 0.55, 0.088);
        for (let i = -2; i <= 2; i++) a.box(dark, [i * 0.15, 0.092, 0], [0.069, 0.016, 0.63 - Math.abs(i) * 0.076]);
      });
      piece('actor', 1.3, 0.08, 0, a => {
        for (let i = 0; i < 7; i++) {
          const t = i * 0.897;
          a.ball(
            i % 2 ? 0x77d1d0 : 0xbedfe4,
            [0.14 * Math.sin(t), 0.82 + i * 0.045, 0.14 * Math.cos(t)],
            [0.089, 0.87, 0.09],
          );
        }
      });
      break;
    case 'magnet':
      set(0, 0, a => {
        a.box(iron, [0, 0.11, 0], [3.9, 0.2, 0.81]);
        a.box(dark, [0, 0.219, 0], [3.66, 0.03, 0.64]);
        for (const x of [-1.84, 1.84]) a.rod(copper, [x, 0.2, -0.32], [x, 1.55, -0.32], 0.06);
        a.rod(iron, [-1.87, 1.55, -0.32], [1.87, 1.55, -0.32], 0.05);
      });
      piece('wheel', 0, 0.5, 0, a => {
        a.rod(ink, [0, 0.26, 0], [0, 1.05, -0.32], 0.017);
        a.ring(red, [0, 0.18, 0], 0.13, 0.052, [0, 0, 0]);
        a.box(cream, [-0.105, 0.08, 0], [0.076, 0.092, 0.09]);
      });
      piece('actor', 1.05, 0.26, 0, a => {
        a.ring(gold, [-0.14, 0, 0], 0.112, 0.03);
        a.rod(gold, [-0.03, 0, 0], [0.25, 0, 0], 0.032);
        a.box(gold, [0.19, 0.015, 0.063], [0.075, 0.055, 0.12]);
      });
      break;
    case 'saturn':
      set(0, 2.15, a => {
        a.tube(blue, [0, 0.045, 0], 0.49, 0.09);
        feet(a, gold, 0, 0);
      });
      for (let i = 0; i < 3; i++) {
        const z = 0.8 - i * 0.95;
        set(0, z, a => {
          a.rod(copper, [0, 0, 0], [0, 0.82, 0], 0.035);
          a.add(
            new T.TorusGeometry(0.36 + i * 0.047, 0.036, 6, 24, Math.PI * 0.81),
            gold,
            [0, 1.17, 0],
            [1, 1, 1],
            [0, 0, i * 2.08],
          );
        });
      }
      piece('actor', 0, 1.17, -1.18, a => {
        a.ball(coral, [0, 0, 0], [0.28, 0.25, 0.28]);
        a.ring(gold, [0, 0, 0], 0.46, 0.043, [1.11, 0.2, 0.32]);
        a.ball(cream, [0.52, 0.2, 0.05], [0.075, 0.075, 0.075]);
      });
      break;
    case 'foley':
      set(-1.65, 0, a => {
        for (const x of [-0.45, 0.45]) postAt(a, x, 1.5);
        a.rod(iron, [-0.49, 1.49, 0], [0.49, 1.49, 0], 0.037);
      });
      piece('wheel', -1.65, 1.44, 0, a => {
        a.box(0x9ca8a1, [0, -0.46, 0], [0.77, 0.85, 0.043], [0, 0.03, 0.045]);
      });
      set(1.6, 0, a => horn(a, blue));
      set(0, -0.65, a => {
        a.box(red, [0, 0.5, 0], [1.3, 0.95, 0.39]);
        a.box(ink, [0, 0.62, 0.22], [1.12, 0.64, 0.055]);
        for (let i = 0; i < 4; i++)
          a.box(cream, [-0.42 + i * 0.26, 0.42 + (i % 2) * 0.07, 0.26], [0.16, 0.22 + (i % 2) * 0.14, 0.042]);
        for (const x of [-0.56, 0.56]) a.box(gold, [x, 0.88, 0.25], [0.09, 0.58, 0.09]);
      });
      piece('actor', 0, 0.68, -0.34, a => {
        a.ball(green, [0, 0.09, 0], [0.18, 0.24, 0.065]);
        a.ball(mint, [0.1, 0.31, 0], [0.15, 0.14, 0.067]);
        eye(a, 0.15, 0.35, 0.055, 0.021);
        for (let i = 0; i < 3; i++) a.ball(coral, [-0.16, 0.05 + i * 0.11, 0], [0.06, 0.06, 0.04]);
      });
      break;
    case 'zip':
      for (const x of [-2.25, 2.25])
        set(x, -0.38, a => {
          post(a, 2.23);
          a.rod(iron, [0, 2.16, 0], [0, 2.16, 0.38], 0.04);
        });
      set(0, 0, a => a.rod(iron, [-2.25, 2.15, 0], [2.25, 2.15, 0], 0.027));
      piece('actor', -2.2, 2.1, 0, a => {
        a.ball(iron, [0, 0.06, 0], [0.138, 0.138, 0.075]);
        a.box(coral, [0, -0.1, 0], [0.35, 0.18, 0.19]);
        a.rod(pale, [0, -0.16, 0], [0, -0.66, 0], 0.027);
        a.ring(gold, [0, -0.76, 0], 0.12, 0.031, [0, 0, 0]);
      });
      break;
    case 'ducks':
      set(2, 0, a => {
        basket(a, 0.51);
        a.ball(cream, [0.12, 0.48, 0], [0.11, 0.15, 0.115]);
      });
      piece('actor', -2, 0, 0, duck);
      break;
  }
  if (fixed.length) {
    const geom = mergeGeometries(fixed)!;
    fixed.forEach(g => g.dispose());
    const m = new T.Mesh(geom, mat);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  }
  return { root, parts };
}
function postAt(a: ToyPaint, x: number, h: number) {
  a.box(wood, [x, h / 2, 0], [0.11, h, 0.12]);
}
