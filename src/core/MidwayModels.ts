import * as T from 'three';
import { ToyPaint } from './PrizeArt';
import { paintPot, type MidwayDrive, type MidwayId } from './MidwayRides';
import type { Craft } from './IslandTravel';

type P = [number, number, number];
const h = Math.PI / 2,
  tau = 2 * Math.PI;
const ivory = 0xffedc9,
  rubber = 0x24313a,
  iron = 0x43555c,
  chrome = 0xcad7cc,
  brass = 0xf5b450,
  red = 0xbb4342;
const enamel = 0x238982,
  navy = 0x294b60,
  plum = 0x734864,
  leaf = 0x7db653,
  orange = 0xf78533;
type Motion = (d: MidwayDrive, c: Craft, time: number, active: boolean) => void;
export interface RideModel {
  rig: T.Group;
  move: Motion;
}

function line(a: ToyPaint, col: number, points: P[], r: number, closed = false) {
  const curve = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(...p)),
    closed,
    'centripetal',
  );
  a.add(new T.TubeGeometry(curve, Math.max(10, points.length * 3), r, 7, closed), col);
}
function hoop(a: ToyPaint, col: number, p: P, rx: number, rz: number, r: number) {
  a.add(new T.TorusGeometry(1, r / Math.max(rx, rz), 8, 36), col, p, [rx, rz, Math.max(rx, rz)], [h, 0, 0]);
}
function panel(a: ToyPaint, col: number, points: P[], triangles: number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(points.length * 2), 2));
  g.setIndex(triangles);
  g.computeVertexNormals();
  a.add(g, col);
}
// Oval coachwork built from a sequence of outer and inner rings. The cockpit stays hollow.
function hull(a: ToyPaint, rings: [number, number, number, number][], colors: number[]) {
  for (let j = 1; j < rings.length; j++) {
    const pts: P[] = [],
      idx: number[] = [];
    for (const row of [rings[j - 1]!, rings[j]!]) {
      const [y, rx, rz, offset] = row;
      for (let i = 0; i < 40; i++) {
        const t = (tau * i) / 40;
        pts.push([rx * Math.sin(t), y, rz * Math.cos(t) + offset]);
      }
    }
    for (let i = 0; i < 40; i++) {
      const k = (i + 1) % 40;
      idx.push(i, k, i + 40, k, k + 40, i + 40);
    }
    panel(a, colors[j - 1]!, pts, idx);
  }
  // Close the belly and cockpit well so looking up at a jumping ride reveals its underside.
  for (const underside of [true, false]) {
    const [y, rx, rz, z] = underside ? rings[0]! : rings[rings.length - 1]!;
    const pts: P[] = [[0, y, z]], idx: number[] = [];
    for (let i = 0; i < 40; i++) {
      const angle = tau * i / 40;
      pts.push([rx * Math.sin(angle), y, z + rz * Math.cos(angle)]);
      const here = i + 1, next = 1 + (i + 1) % 40;
      idx.push(0, underside ? next : here, underside ? here : next);
    }
    panel(a, underside ? colors[0]! : colors[colors.length - 1]!, pts, idx);
  }
}
function axle(a: ToyPaint, col: number, p: P, r: number, length: number) {
  a.add(new T.CylinderGeometry(r, r, length, 24), col, p, [1, 1, 1], [0, 0, h]);
}
function wheel(radius: number, hub: number, tread: boolean) {
  const a = new ToyPaint(),
    r = radius;
  axle(a, rubber, [0, 0, 0], r, 0.26);
  for (const s of [-1, 1]) {
    a.ring(iron, [s * 0.12, 0, 0], r * 0.74, r * 0.18, [0, h, 0]);
    axle(a, hub, [s * 0.151, 0, 0], r * 0.59, 0.044);
    a.ring(ivory, [s * 0.174, 0, 0], r * 0.49, 0.021, [0, h, 0]);
    for (let i = 0; i < 5; i++) {
      const t = (i * tau) / 5;
      a.rod(
        rubber,
        [s * 0.183, Math.cos(t) * r * 0.19, Math.sin(t) * r * 0.19],
        [s * 0.183, Math.cos(t + 0.2) * r * 0.43, Math.sin(t + 0.2) * r * 0.43],
        0.025,
      );
    }
    axle(a, brass, [s * 0.195, 0, 0], r * 0.16, 0.045);
  }
  if (tread)
    for (let i = 0; i < 14; i++) {
      const t = (i * tau) / 14;
      const centre = Math.sqrt(r * r - (r * .145) ** 2) - .0265;
      a.box(iron, [0, centre * Math.cos(t), centre * Math.sin(t)], [0.32, 0.053, r * 0.29], [t, 0, 0]);
    }
  return a;
}
function makeModel(material: T.Material, deckMaterial: T.Material) {
  const rig = new T.Group(),
    body = new ToyPaint(),
    motions: Motion[] = [];
  function moving(
    part: ToyPaint,
    p: P,
    f: (m: T.Mesh, d: MidwayDrive, c: Craft, t: number, active: boolean) => void,
  ) {
    const m = part.mesh(material);
    m.position.set(...p);
    rig.add(m);
    motions.push((d, c, t, on) => f(m, d, c, t, on));
    return m;
  }
  function wheels(positions: P[], r: number, color: number, tread = false) {
    const template = wheel(r, color, tread).mesh(material);
    for (const [i, p] of positions.entries()) {
      const w = i === 0 ? template : template.clone();
      w.position.set(...p);
      rig.add(w);
      motions.push((d, c, _t, on) => {
        // The amphibious chassis draws its road wheels inside the hull as it takes on draft.
        if (c.kind === 'duck') {
          const retracted = Math.max(0, Math.min(1, -(c.lift ?? 0) / .3));
          w.position.y = p[1] + retracted * .24;
          w.position.x = p[0] * (1 - retracted * .42);
          w.visible = retracted < 1;
        }
        if (on) w.rotation.x = -d.wheel / r;
      });
    }
  }
  return {
    body,
    deckMaterial,
    rig,
    moving,
    wheels,
    finish(): RideModel {
      rig.add(body.mesh(material));
      return {
        rig,
        move: (d, c, t, on) => {
          for (const f of motions) f(d, c, t, on);
        },
      };
    },
  };
}
type Build = ReturnType<typeof makeModel>;

function bathtub(b: Build) {
  const a = b.body;
  hull(
    a,
    [
      [0.25, 0.53, 1.08, 0],
      [0.34, 0.73, 1.34, 0],
      [0.87, 0.98, 1.66, 0],
      [1.06, 1, 1.62, 0],
      [1.06, 0.89, 1.51, 0],
      [0.65, 0.7, 1.2, 0],
    ],
    [brass, enamel, 0x65b8a9, ivory, ivory],
  );
  hoop(a, ivory, [0, 1.06, 0], 1, 1.62, 0.08);
  a.box(0xc69c75, [0, 0.665, 0], [1.42, 0.11, 2.18]);
  for (const z of [-1.03, 1.03]) {
    axle(a, iron, [0, 0.26, z], 0.08, 1.52);
    a.rod(iron, [0, 0.26, z], [0, 0.4, z * 0.7], 0.12);
  }
  for (const s of [-1, 1]) {
    for (const z of [-0.96, 0.96]) a.ball(brass, [s * 0.66, 0.2, z], [0.19, 0.19, 0.25]);
    line(
      a,
      brass,
      [
        [s * 0.44, 0.94, -1.39],
        [s * 0.44, 1.32, -1.36],
        [s * 0.35, 1.4, -1.19],
        [s * 0.35, 1.29, -1.12],
      ],
      0.056,
    );
    a.ring(s === 1 ? red : navy, [s * 0.44, 1.23, -1.42], 0.13, 0.04, [0, 0, 0]);
    a.ball(iron, [s * 0.91, 0.6, 0.64], [0.235, 0.235, 0.9]);
    for (const z of [0.54, 1.02]) a.ring(chrome, [s * 0.91, 0.6, z], 0.236, 0.035, [0, 0, 0]);
    a.add(new T.CylinderGeometry(0.27, 0.19, 0.28, 20), brass, [s * 0.91, 0.6, 1.46], [1, 1, 1], [h, 0, 0]);
    const suds = new ToyPaint();
    for (let i = 0; i < 6; i++)
      suds.ball(
        i % 2 ? 0xa9e4d7 : 0xf1f7e2,
        [Math.sin(i * 3) * 0.09, Math.cos(i * 2) * 0.11, i * 0.19],
        [0.17 - i * 0.012, 0.17 - i * 0.012, 0.25],
      );
    b.moving(suds, [s * 0.91, 0.6, 1.57], (m, d, _c, t, on) => {
      m.visible = on && d.pulse > 0.02;
      m.scale.setScalar(0.7 + d.pulse * 1.05);
      m.rotation.z = t * 5;
    });
    // A burst of bubbles streams back from each tap and rises, swelling until it pops.
    for (let i = 0; i < 7; i++) {
      const bubble = new ToyPaint();
      bubble.ball(i % 3 ? 0xd8f3ee : 0xa9e4d7, [0, 0, 0], [1, 1, 1]);
      bubble.ball(0xffffff, [-0.38, 0.42, -0.5], [0.24, 0.24, 0.24]);
      const lane = Math.sin(i * 2.4 + s) * 0.3;
      b.moving(bubble, [s * 0.91, 0.6, 1.57], (m, d, _c, t, on) => {
        const phase = (t * 1.45 + i / 7) % 1;
        m.visible = on && d.pulse > 0.05 && phase < 0.93;
        if (!m.visible) return;
        m.position.set(s * (0.91 + phase * 0.55) + lane * phase, 0.6 + phase * (1.1 + lane), 1.57 + phase * 2.4);
        m.scale.setScalar((0.1 + phase * 0.2) * (0.55 + d.pulse * 0.6) * (phase > 0.86 ? 1.25 : 1));
      });
    }
  }
  b.wheels(
    [
      [-0.71, 0.26, -1.03],
      [0.71, 0.26, -1.03],
      [-0.71, 0.26, 1.03],
      [0.71, 0.26, 1.03],
    ],
    0.26,
    enamel,
  );
}

function bullfrog(b: Build) {
  const a = b.body;
  a.ball(leaf, [0, 0.55, 0.09], [0.91, 0.36, 1.24]);
  a.ball(0xcddf83, [0, 0.49, -0.66], [0.81, 0.3, 0.71]);
  a.ball(0x90c963, [0, 0.76, -0.9], [0.93, 0.47, 0.72]);
  line(
    a,
    0x476346,
    [
      [-0.8, 0.72, -1.2],
      [-0.53, 0.58, -1.48],
      [0, 0.57, -1.62],
      [0.53, 0.58, -1.48],
      [0.8, 0.72, -1.2],
    ],
    0.034,
  );
  a.box(0xb47d46, [0, 0.91, 0.2], [1.08, 0.1, 1.45]);
  for (const s of [-1, 1]) {
    a.ball(leaf, [s * 0.56, 1.1, -1.02], [0.31, 0.37, 0.32]);
    a.ball(0xeede89, [s * 0.58, 1.15, -1.18], [0.247, 0.245, 0.2]);
    a.ball(rubber, [s * 0.62, 1.17, -1.32], [0.11, 0.14, 0.092]);
    a.ball(ivory, [s * 0.65, 1.23, -1.38], [0.035, 0.035, 0.026]);
    for (let i = 0; i < 3; i++)
      a.ball(
        0x528c4d,
        [s * (0.53 + 0.1 * Math.sin(i)), 0.96 - i * 0.025, 0.59 + i * 0.18],
        [0.105, 0.035, 0.13],
      );
    const leg = new ToyPaint();
    for (let j = 0; j < 4; j++) leg.ring(brass, [s * 0.12, 0.2 + j * 0.064, 0.35 + j * 0.037], 0.13, 0.028);
    leg.ball(0x529858, [0, 0.43, 0.15], [0.33, 0.27, 0.67], [0.24, 0, s * 0.25]);
    leg.rod(brass, [0, 0.35, 0.52], [s * 0.19, 0.07, -0.12], 0.09);
    leg.ball(leaf, [s * 0.17, 0.075, -0.29], [0.3, 0.08, 0.45]);
    for (let i = -1; i < 2; i++)
      leg.ball(0xafc966, [s * 0.17 + i * 0.14, 0.068, -0.63 - Math.cos(i) * 0.065], [0.09, 0.055, 0.19]);
    b.moving(leg, [s * 0.83, 0, 0.49], (m, d, c, _t, on) => {
      m.rotation.x = on ? d.charge * 0.26 - Math.min(1, Math.abs(c.vertical) / 10) * 0.5 : 0;
    });
    a.rod(0x609d52, [s * 0.7, 0.47, -0.65], [s * 0.93, 0.1, -0.98], 0.09);
    a.ball(leaf, [s * 0.91, 0.086, -1.1], [0.21, 0.08, 0.31]);
  }
  const key = new ToyPaint();
  key.rod(brass, [0, 0, 0], [0, 0, 0.28], 0.07);
  for (const s of [-1, 1]) key.ring(brass, [s * 0.18, 0, 0.3], 0.17, 0.052, [0, 0, 0]);
  b.moving(key, [0, 0.77, 1.27], (m, d, _c, _t, on) => {
    m.rotation.z = on ? d.charge * 7 + d.wheel * 0.18 : 0;
  });
}

function pizza(b: Build) {
  const a = b.body;
  const corners: P[] = [
    [-1.15, 0.39, 1.26],
    [1.15, 0.39, 1.26],
    [0, 0.39, -1.8],
    [-1.15, 0.59, 1.26],
    [1.15, 0.59, 1.26],
    [0, 0.59, -1.8],
  ];
  panel(a, 0xd78446, corners, [0, 2, 1, 3, 4, 5, 0, 4, 3, 0, 1, 4, 1, 5, 4, 1, 2, 5, 2, 3, 5, 2, 0, 3]);
  const top = new T.BufferGeometry();
  top.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1.13, 0.605, 1.23, 1.13, 0.605, 1.23, 0, 0.605, -1.76], 3),
  );
  top.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  top.computeVertexNormals();
  const cheese = new T.Mesh(top, b.deckMaterial);
  cheese.receiveShadow = true;
  b.rig.add(cheese);
  a.ball(0xe39859, [0, 0.69, 1.21], [1.17, 0.18, 0.22]);
  // Two brass grip rails leave the cheese visible between the goat's hooves.
  for (const s of [-1, 1]) {
    a.box(brass, [s * 0.27, 0.634, 0.05], [0.1, 0.032, 1.22]);
  }
  a.rod(chrome, [0, 0.32, -1.26], [0, 0.49, -0.87], 0.09);
  // The rider sits on a pepperoni pad against a crust bolster, with a grab bar ahead.
  a.box(0xab3e33, [0, 0.655, 0.42], [0.82, 0.07, 0.74]);
  a.ball(0xe39859, [0, 1.02, 0.98], [0.6, 0.27, 0.15]);
  for (const s of [-1, 1]) {
    a.rod(brass, [s * 0.44, 0.62, 1.04], [s * 0.44, 1.0, 1.0], 0.04);
    a.rod(chrome, [s * 0.36, 0.62, -0.84], [s * 0.36, 0.92, -0.9], 0.035);
  }
  a.rod(chrome, [-0.38, 0.92, -0.9], [0.38, 0.92, -0.9], 0.04);
  for (const x of [-0.8, -0.38, 0.18, 0.65]) a.ball(0xc78342, [x, 0.834, 1.23], [0.1, 0.03, 0.064]);
  for (const [x, z] of [
    [-0.68, 0.72],
    [0.68, 0.77],
    [-0.36, -0.19],
    [0.32, -0.26],
    [0, -1.0],
  ] as const) {
    a.tube(0xab3e33, [x, 0.629, z], 0.14, 0.045);
    for (let j = 0; j < 3; j++)
      a.ball(
        0xe4885a,
        [x + 0.065 * Math.sin(j * 2), 0.654, z + 0.065 * Math.cos(j * 2)],
        [0.022, 0.009, 0.031],
      );
  }
  for (const s of [-1, 1]) {
    a.rod(iron, [s * 0.48, 0.32, 0.72], [s * 1.07, 0.34, 0.79], 0.1);
    a.rod(chrome, [s * 0.21, 0.35, -1.11], [s * 0.21, 0.59, -0.67], 0.049);
  }
  b.wheels(
    [
      [-1.05, 0.34, 0.82],
      [1.05, 0.34, 0.82],
      [0, 0.34, -1.26],
    ],
    0.34,
    red,
  );
  for (const s of [-1, 1]) {
    const sparks = new ToyPaint();
    for (let i = 0; i < 4; i++)
      sparks.rod(
        i % 2 ? ivory : brass,
        [0, 0.02, 0],
        [s * (0.09 + i * 0.05), 0.03 + i * 0.065, 0.22 + i * 0.14],
        0.024,
      );
    b.moving(sparks, [s * 1.03, 0.1, 1.05], (m, d, _c, t, on) => {
      m.visible = on && (d.charge > 0.18 || d.pulse > 0.1);
      m.scale.setScalar(0.75 + Math.sin(t * 28) * 0.22 + d.pulse * 0.55);
    });
  }
}

function bandit(b: Build) {
  const a = b.body;
  hull(
    a,
    [
      [0.11, 0.75, 1.1, 0],
      [0.28, 1.16, 1.5, 0],
      [0.48, 1.14, 1.48, 0],
      [0.77, 0.95, 1.22, 0],
      [0.77, 0.78, 0.99, 0.03],
      [0.49, 0.72, 0.92, 0],
    ],
    [rubber, rubber, 0xc65368, ivory, plum],
  );
  hoop(a, chrome, [0, 0.45, 0], 1.15, 1.48, 0.05);
  a.box(navy, [0, 0.475, 0], [1.4, 0.11, 1.89]);
  a.ball(red, [0, 0.69, -1.06], [0.88, 0.24, 0.55]);
  for (const s of [-1, 1]) a.ball(0xffe29a, [s * 0.58, 0.78, -1.3], [0.17, 0.11, 0.13]);
  line(
    a,
    chrome,
    [
      [0.81, 0.6, 0.94],
      [0.84, 1.76, 1.09],
      [0.92, 2.25, 1.16],
    ],
    0.038,
  );
  a.ball(0xf2858f, [0.92, 2.28, 1.16], [0.13, 0.14, 0.13]);
  a.ring(brass, [0, 0.66, -1.55], 0.23, 0.055, [0, 0, 0]);
  const plunger = new ToyPaint();
  plunger.rod(chrome, [0, 0, 0.97], [0, 0, -0.23], 0.11);
  plunger.ball(red, [0, 0, -0.22], [0.34, 0.22, 0.15]);
  plunger.ball(ivory, [0, 0, -0.326], [0.16, 0.105, 0.054]);
  b.moving(plunger, [0, 0.63, -1.37], (m, d, _c, _t, on) => {
    m.position.z = -1.37 - (on ? d.pulse * 0.67 : 0);
  });
}

function manta(b: Build) {
  const a = b.body;
  a.ball(0x366585, [0, 0.46, -0.13], [0.7, 0.24, 1.42]);
  a.ball(0x90c6c2, [0, 0.4, -0.41], [0.57, 0.16, 1.06]);
  a.box(0x84624f, [0, 0.67, 0], [0.96, 0.1, 1.57]);
  line(
    a,
    0x497da0,
    [
      [0, 0.57, 0.91],
      [0, 0.64, 1.62],
      [0.19, 0.77, 2.15],
      [0.1, 1.01, 2.78],
    ],
    0.076,
  );
  for (const s of [-1, 1]) {
    a.ball(0x5a91a3, [s * 0.4, 0.54, -1.22], [0.18, 0.16, 0.48], [-0.08, -s * 0.27, 0]);
    a.ball(0xf3c86b, [s * 0.5, 0.64, -1.12], [0.1, 0.08, 0.1]);
    const wing = new ToyPaint();
    const shape: P[] = [
      [0, 0.13, -0.99],
      [s * 0.76, 0.25, -0.78],
      [s * 1.66, 0.39, -0.33],
      [s * 2.24, 0.52, -0.41],
      [s * 1.82, 0.25, 0.34],
      [s * 1.0, 0.12, 0.68],
      [0, -0.03, 1.03],
      [s * 0.72, 0.32, 0.05],
    ];
    for (let i = 0; i < 7; i++)
      panel(
        wing,
        [0x345e90, 0x437a99, 0x73b2af, 0x56839c, 0x465d91, 0x465483, 0x365182][i]!,
        [shape[i]!, shape[(i + 1) % 7]!, shape[7]!],
        s > 0 ? [0, 2, 1] : [0, 1, 2],
      );
    line(wing, 0xb1dcd0, shape.slice(0, 4), 0.044);
    for (const j of [1, 3, 5]) wing.rod(0x93b5be, shape[7]!, shape[j]!, 0.022);
    for (let i = 0; i < 3; i++)
      wing.ball(ivory, [s * (0.37 + i * 0.24), 0.303 + i * 0.022, -0.37 + i * 0.15], [0.035, 0.035, 0.035]);
    b.moving(wing, [s * 0.34, 0.4, 0], (m, _d, c, t, on) => {
      m.rotation.z =
        s * (on ? 0.07 * Math.sin(t * 5) + Math.max(-0.18, Math.min(0.28, c.vertical * 0.02)) : 0);
    });
    a.rod(brass, [s * 0.53, 0.18, 0.69], [s * 0.42, 0.41, -0.48], 0.055);
    a.ball(navy, [s * 0.52, 0.12, 0.05], [0.095, 0.12, 0.91]);
  }
}

function duck(b: Build) {
  const a = b.body;
  hull(
    a,
    [
      [0.15, 0.47, 0.88, 0.05],
      [0.42, 0.93, 1.34, 0.04],
      [0.68, 1, 1.48, 0],
      [0.89, 0.9, 1.27, 0],
      [0.89, 0.7, 1.02, 0],
      [0.64, 0.67, 0.98, 0],
    ],
    [0xdf9430, 0xf3ac37, 0xf9be43, 0xffda71, 0xb78037],
  );
  a.box(enamel, [0, 0.67, 0], [1.31, 0.1, 1.55]);
  a.ball(0xfcc94d, [0, 1.1, -1.12], [0.6, 0.67, 0.55]);
  a.ball(orange, [0, 0.98, -1.63], [0.47, 0.13, 0.4]);
  a.ball(0xb85336, [0, 0.907, -1.61], [0.39, 0.072, 0.35]);
  a.tube(navy, [0, 1.72, -1.09], 0.43, 0.105, 0.415);
  a.ball(ivory, [0, 1.77, -1.09], [0.407, 0.16, 0.407]);
  for (const s of [-1, 1]) {
    a.ball(rubber, [s * 0.41, 1.22, -1.45], [0.1, 0.13, 0.1]);
    a.ball(ivory, [s * 0.46, 1.28, -1.49], [0.031, 0.039, 0.028]);
    a.ball(0xf4b440, [s * 0.79, 0.75, 0.23], [0.26, 0.21, 0.78], [-0.23, 0, 0]);
    const paddle = new ToyPaint();
    axle(paddle, enamel, [0, 0, 0], 0.22, 0.24);
    for (let i = 0; i < 8; i++) {
      const t = (i * tau) / 8;
      paddle.rod(brass, [0, 0, 0], [0, Math.cos(t) * 0.49, Math.sin(t) * 0.49], 0.035);
      paddle.box(
        i % 2 ? 0x46a695 : ivory,
        [0, Math.cos(t) * 0.47, Math.sin(t) * 0.47],
        [0.36, 0.13, 0.27],
        [t, 0, 0],
      );
    }
    paddle.ring(brass, [s * 0.174, 0, 0], 0.42, 0.036, [0, h, 0]);
    b.moving(paddle, [s * 1.01, 0.53, 0.16], (m, d, _c, _t, on) => {
      if (on) m.rotation.x = -d.wheel * 2;
    });
  }
  a.ball(0xffc447, [0, 0.85, 1.26], [0.4, 0.25, 0.47], [-0.6, 0, 0]);
  b.wheels(
    [
      [-0.65, 0.23, -0.86],
      [0.65, 0.23, -0.86],
      [-0.65, 0.23, 0.89],
      [0.65, 0.23, 0.89],
    ],
    0.23,
    orange,
  );
}

function couch(b: Build) {
  const a = b.body;
  a.box(iron, [0, 0.46, 0], [1.96, 0.22, 2.22]);
  a.box(0x864e65, [0, 0.72, -0.02], [1.98, 0.41, 2.12]);
  a.box(0xc47987, [0, 0.845, -0.08], [1.65, 0.27, 1.81]);
  a.box(0xa95f74, [0, 1.24, 0.98], [2.02, 1.02, 0.38], [-0.12, 0, 0]);
  for (let i = -2; i <= 2; i++)
    for (let j = 0; j < 2; j++)
      a.ball(0xe3a093, [i * 0.32, 1.13 + j * 0.29, 0.765 + j * 0.018], [0.057, 0.057, 0.043]);
  for (const s of [-1, 1]) {
    a.ball(0xb86b7b, [s * 0.96, 1.02, 0.03], [0.23, 0.26, 1.16]);
    a.ball(0xde9292, [s * 0.97, 1.1, -0.92], [0.22, 0.23, 0.28]);
    line(
      a,
      0xf2baa0,
      [
        [s * 0.81, 1.1, -0.99],
        [s * 0.87, 1.22, -0.6],
        [s * 0.89, 1.24, 0.4],
        [s * 0.88, 1.26, 0.83],
      ],
      0.035,
    );
    a.rod(chrome, [s * 0.82, 0.36, 0.85], [s * 0.73, 0.8, 0.6], 0.085);
    a.rod(chrome, [s * 0.82, 0.36, -0.8], [s * 0.7, 0.7, -0.53], 0.085);
  }
  a.rod(chrome, [1.15, 0.72, 0.51], [1.25, 1.16, 0.28], 0.055);
  a.ball(0x734435, [1.25, 1.16, 0.27], [0.11, 0.095, 0.15]);
  b.wheels(
    [
      [-1.06, 0.46, -0.78],
      [1.06, 0.46, -0.78],
      [-1.06, 0.46, 0.89],
      [1.06, 0.46, 0.89],
    ],
    0.46,
    brass,
    true,
  );
}

function roller(b: Build) {
  const a = b.body;
  a.box(0xd78e38, [0, 0.69, 0.03], [1.61, 0.41, 1.85]);
  a.box(navy, [0, 0.91, 0.1], [1.6, 0.12, 1.73]);
  for (const s of [-1, 1]) {
    a.rod(iron, [s * 1.02, 0.4, -1.26], [s * 0.73, 0.66, -0.32], 0.092);
    a.ball(brass, [s * 1.02, 0.41, -1.27], [0.14, 0.14, 0.14]);
    a.rod(brass, [s * 0.69, 0.88, -0.49], [s * 0.71, 1.31, -0.74], 0.056);
  }
  const drum = new ToyPaint();
  axle(drum, 0x71aca5, [0, 0, 0], 0.43, 1.93);
  for (let i = 0; i < 5; i++) axle(drum, paintPot[i]!, [(i - 2) * 0.374, 0, 0], 0.437, 0.34);
  for (const s of [-1, 1]) axle(drum, navy, [s * 0.967, 0, 0], 0.37, 0.04);
  b.moving(drum, [0, 0.435, -1.27], (m, d, _c, _t, on) => {
    if (on) m.rotation.x = -d.wheel / 0.435;
  });
  a.rod(chrome, [-0.71, 1.31, -0.74], [0.71, 1.31, -0.74], 0.055);
  for (const s of [-1, 1]) {
    a.tube(s < 0 ? enamel : red, [s * 0.6, 1.1, 0.94], 0.27, 0.65);
    a.ring(ivory, [s * 0.6, 1.41, 0.94], 0.27, 0.035);
    a.tube(brass, [s * 0.6, 1.44, 0.94], 0.11, 0.065);
  }
  b.wheels(
    [
      [-0.83, 0.37, 0.78],
      [0.83, 0.37, 0.78],
    ],
    0.37,
    brass,
    true,
  );
}

export function midwayModel(id: MidwayId, material: T.Material, deckMaterial: T.Material): RideModel {
  const b = makeModel(material, deckMaterial);
  ({ tub: bathtub, frog: bullfrog, pizza, bumper: bandit, manta, duck, sofa: couch, roller })[id](b);
  const result = b.finish();
  result.rig.name = id;
  return result;
}
