import * as T from 'three';
import { ToyPaint } from './PrizeArt';

type Point = [number, number, number];
const teal = 0x126c70,
  enamel = 0x278f88,
  shade = 0x143b45,
  brass = 0xffbc58,
  cream = 0xffe5a4;
const steel = 0xaac8c7,
  silver = 0xe1e3c9,
  black = 0x253139,
  berry = 0xd74235;
const rightAngle = Math.PI / 2;

function bend(a: ToyPaint, color: number, points: Point[], radius: number) {
  const line = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(...p)),
    false,
    'centripetal',
  );
  a.add(new T.TubeGeometry(line, points.length * 3, radius, 8, false), color);
}

// The bottom rail is short and the high rear rim flares around the groceries.
function outline(
  a: ToyPaint,
  y: number,
  back: number,
  nose: number,
  width: number,
  color: number,
  r: number,
  lift: number,
) {
  const corner = 0.16;
  const path = new T.Shape();
  path.moveTo(-width + corner, nose);
  path.lineTo(width - corner, nose);
  path.quadraticCurveTo(width, nose, width, nose + corner);
  path.lineTo(width, back - corner);
  path.quadraticCurveTo(width, back, width - corner, back);
  path.lineTo(-width + corner, back);
  path.quadraticCurveTo(-width, back, -width, back - corner);
  path.lineTo(-width, nose + corner);
  path.quadraticCurveTo(-width, nose, -width + corner, nose);
  const points = path.getPoints(4);
  points.pop();
  const frame = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(p.x, y + (lift * (p.y - nose)) / (back - nose), p.y)),
    true,
    'centripetal',
  );
  a.add(new T.TubeGeometry(frame, 72, r, 7, true), color);
}

export function cartFrame(material: T.Material) {
  const a = new ToyPaint();
  // A push bar joins the two grips across the back, at the height of a driver standing on the deck.
  bend(a, enamel, [[-0.78, 1.03, 1.08], [-0.66, 1.22, 1.05], [-0.4, 1.33, 1], [0.4, 1.33, 1], [0.66, 1.22, 1.05], [0.78, 1.03, 1.08]], 0.04);
  // A wishbone frame and continuous wraparound bumper.
  for (const side of [-1, 1]) {
    const x = (n: number) => side * n;
    bend(
      a,
      teal,
      [
        [x(0.49), 0.05, 0.89],
        [x(0.55), 0.08, 0.62],
        [x(0.56), 0.08, -0.72],
        [x(0.41), 0.18, -1.04],
      ],
      0.071,
    );
    bend(
      a,
      steel,
      [
        [x(0.49), 0.1, 0.77],
        [x(0.57), 0.24, 0.51],
        [x(0.64), 0.38, -0.71],
      ],
      0.045,
    );
    bend(
      a,
      steel,
      [
        [x(0.56), 0.09, -0.73],
        [x(0.63), 0.22, -0.35],
        [x(0.7), 0.4, 0.52],
      ],
      0.037,
    );
    bend(
      a,
      enamel,
      [
        [x(0.63), 0.21, 0.81],
        [x(0.7), 0.42, 0.71],
        [x(0.76), 0.97, 0.76],
        [x(0.78), 1.06, 0.87],
        [x(0.78), 1.03, 1.08],
      ],
      0.047,
    );
    a.rod(0x94472b, [x(0.78), 1.052, 0.92], [x(0.78), 1.025, 1.16], 0.063);
    a.rod(brass, [x(0.78), 1.054, 0.905], [x(0.78), 1.05, 0.939], 0.066);
    a.ball(brass, [x(0.78), 1.025, 1.16], [0.064, 0.059, 0.025]);
    // Sloped wire basket. Lower panel is solid, with a second open band above its painted sides.
    for (let n = 0; n <= 8; n++) {
      const t = n / 8,
        z = -0.92 + 1.51 * t;
      a.rod(steel, [x(0.606), 0.38, z], [x(0.75), 0.86 + 0.19 * t, -1.07 + 1.79 * t], 0.016);
    }
    bend(
      a,
      shade,
      [
        [x(0.66), 0.41, -0.97],
        [x(0.72), 0.4, -0.86],
        [x(0.72), 0.44, 0.53],
        [x(0.7), 0.5, 0.7],
      ],
      0.033,
    );
  }
  for (const z of [-0.94, 0.62]) {
    for (let n = -3; n <= 3; n++) {
      const pos = n * 0.174;
      a.rod(steel, [pos, 0.36, z], [pos * 1.15, z < 0 ? 0.86 : 1.05, z < 0 ? -1.075 : 0.718], 0.018);
    }
  }
  a.box(teal, [0, 0.347, -0.14], [1.25, 0.089, 1.51]);
  outline(a, 0.37, 0.64, -0.97, 0.62, shade, 0.032, 0.03);
  outline(a, 0.62, 0.69, -1.04, 0.648, steel, 0.022, 0.15);
  outline(a, 0.859, 0.73, -1.08, 0.751, silver, 0.042, 0.19);
  // The fire-red leading bumper protects the nose and makes its direction legible from above.
  bend(
    a,
    berry,
    [
      [-0.73, 0.59, -0.83],
      [-0.74, 0.56, -1.04],
      [-0.56, 0.55, -1.16],
      [0, 0.55, -1.2],
      [0.56, 0.55, -1.16],
      [0.74, 0.56, -1.04],
      [0.73, 0.59, -0.83],
    ],
    0.063,
  );
  a.box(teal, [0, 0.666, -1.06], [0.92, 0.24, 0.101], [-0.15, 0, 0]);
  for (const s of [-1, 1]) {
    a.box(shade, [s * 0.55, 0.665, -1.072], [0.26, 0.177, 0.12], [-0.16, 0, 0]);
    a.box(cream, [s * 0.55, 0.68, -1.135], [0.193, 0.104, 0.035], [-0.16, 0, 0]);
  }
  for (const z of [-0.81, 0.81]) a.rod(shade, [-0.64, 0.038, z], [0.64, 0.038, z], 0.059);
  return a.mesh(material);
}

export function cartDeck(material: T.Material) {
  // The deck grows aft from its hinge to support all four tiers.
  const a = new ToyPaint();
  a.box(teal, [0, 0.14, 0.5], [1.26, 0.18, 1]);
  a.box(shade, [0, 0.239, 0.5], [1.1, 0.031, 0.91]);
  for (let n = 0; n < 6; n++) {
    const z = 0.13 + n * 0.148;
    for (const s of [-1, 1]) a.rod(0x526365, [s * 0.49, 0.256, z], [s * 0.13, 0.256, z + 0.049], 0.012);
  }
  a.box(brass, [0, 0.158, 0.981], [1.13, 0.074, 0.041]);
  for (const x of [-0.5, 0.5]) for (const z of [0.09, 0.9]) a.tube(silver, [x, 0.259, z], 0.027, 0.016);
  return a.mesh(material);
}

export function cartWheel(material: T.Material) {
  const a = new ToyPaint();
  // Revolve the sidewall, shoulders and tread as one tyre, with its axle along X.
  const profile = [
    [0.126, -0.085],
    [0.2, -0.096],
    [0.24, -0.093],
    [0.272, -0.077],
    [0.286, -0.042],
    [0.288, 0.045],
    [0.272, 0.078],
    [0.239, 0.095],
    [0.199, 0.097],
    [0.126, 0.084],
    [0.126, -0.085],
  ];
  a.add(
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      32,
    ),
    black,
    [0, 0, 0],
    [1, 1, 1],
    [0, 0, -rightAngle],
  );
  a.add(new T.CylinderGeometry(0.176, 0.176, 0.17, 28), shade, [0, 0, 0], [1, 1, 1], [0, 0, rightAngle]);
  for (const side of [-1, 1]) {
    const x = 0.09 * side;
    a.ring(cream, [x, 0, 0], 0.204, 0.019, [0, rightAngle, 0]);
    a.ring(brass, [x, 0, 0], 0.151, 0.012, [0, rightAngle, 0]);
    for (let n = 0; n < 5; n++) {
      const phi = (n * 2 * Math.PI) / 5;
      a.rod(
        enamel,
        [x, 0.063 * Math.cos(phi), 0.063 * Math.sin(phi)],
        [x, 0.14 * Math.cos(phi + 0.24), 0.14 * Math.sin(phi + 0.24)],
        0.026,
      );
    }
    a.add(
      new T.CylinderGeometry(0.063, 0.07, 0.026, 6),
      silver,
      [x * 1.15, 0, 0],
      [1, 1, 1],
      [0, 0, rightAngle],
    );
    a.ball(berry, [x * 1.29, 0, 0], [0.022, 0.041, 0.041]);
  }
  return a.mesh(material).geometry;
}

// UVs are wound independently on each side so the racing number reads correctly on both cheeks.
export function cheek(side: number, material: T.Material) {
  const y0 = 0.385,
    y1 = 0.822,
    z0 = -0.975,
    z1 = 0.657;
  const points = [
    new T.Vector3(side * 0.668, y0, z0 + 0.07),
    new T.Vector3(side * 0.668, y0 + 0.045, z1 - 0.06),
    new T.Vector3(side * 0.75, y1 + 0.125, z1),
    new T.Vector3(side * 0.75, y1, z0),
  ];
  const order = side === 1 ? [1, 0, 3, 1, 3, 2] : [0, 1, 2, 0, 2, 3];
  const uv =
    side === 1
      ? [
          [1, 0],
          [0, 0],
          [0, 1],
          [1, 1],
        ]
      : [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ];
  const g = new T.BufferGeometry();
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      order.flatMap((i) => points[i]!.toArray()),
      3,
    ),
  );
  g.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      order.flatMap((i) => uv[i]!),
      2,
    ),
  );
  g.computeVertexNormals();
  const m = new T.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function cartGrocery(name: string, material: T.Material) {
  const a = new ToyPaint();
  if (name === 'rubber duck') {
    a.ball(0xffb835, [0, -0.076, 0.018], [0.285, 0.229, 0.34]);
    a.ball(0xffcf44, [0, 0.18, -0.123], [0.213, 0.215, 0.204]);
    a.ball(0xf7a524, [0, -0.006, 0.252], [0.145, 0.165, 0.137], [-0.48, 0, 0]);
    a.ball(0xffcf49, [0, 0.094, 0.3], [0.077, 0.12, 0.068], [-0.42, 0, 0]);
    a.ball(0xc36324, [0, 0.128, -0.304], [0.151, 0.04, 0.139]);
    a.ball(0xff8530, [0, 0.153, -0.323], [0.164, 0.054, 0.148]);
    for (const s of [-1, 1]) {
      a.ball(0xffd85c, [s * 0.241, -0.051, 0.042], [0.072, 0.115, 0.187], [0.31, 0, s * 0.1]);
      a.ball(0xc88e2c, [s * 0.152, 0.223, -0.243], [0.049, 0.059, 0.044]);
      a.ball(0x282b31, [s * 0.159, 0.224, -0.251], [0.042, 0.051, 0.042]);
      a.ball(0xffffed, [s * 0.178, 0.242, -0.279], [0.014, 0.016, 0.012]);
    }
    // A jaunty sailor cap gives the duck a distinct profile even when facing away.
    a.ball(0xfff2ce, [0, 0.373, -0.115], [0.162, 0.077, 0.141], [0.03, 0, -0.14]);
    a.add(
      new T.CylinderGeometry(0.154, 0.127, 0.052, 22),
      0x2e6277,
      [0.001, 0.341, -0.113],
      [1, 1, 0.88],
      [0, 0, -0.14],
    );
    a.ball(berry, [-0.067, 0.436, -0.111], [0.041, 0.035, 0.038]);
    return a.mesh(material);
  }
  const melon = name === 'melon';
  const geo = new T.SphereGeometry(1, melon ? 64 : 48, 32);
  const pos = geo.getAttribute('position'),
    colors: number[] = [];
  const v = new T.Vector3(),
    color = new T.Color();
  const holes = [
    [-0.2, 0.3, -1],
    [0.2, 0.26, -1],
    [0.016, -0.18, -1],
  ].map((n) => new T.Vector3(...(n as [number, number, number])).normalize());
  const low = new T.Color(melon ? 0x306639 : 0x34244c),
    high = new T.Color(melon ? 0xa1b955 : 0x935d99);
  const fleck = new T.Color(melon ? 0xcaba68 : 0x1e1929);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (melon) {
      const lon = Math.atan2(v.z, v.x),
        stripe = Math.cos(lon * 11 + 0.86 * Math.sin(v.y * 7 + lon * 3) + 0.19 * Math.sin(v.y * 21));
      color.copy(low).lerp(high, T.MathUtils.smoothstep(stripe, -0.38, 0.59) * 0.81 + 0.09);
      color.lerp(fleck, T.MathUtils.smoothstep(-v.y, 0.58, 0.98) * 0.74);
      pos.setXYZ(i, v.x * 0.327, v.y * 0.305, v.z * 0.385);
    } else {
      const veins = Math.sin(8 * v.x + 4 * v.y + 4 * Math.sin(2 * v.z + v.y) + 2 * Math.sin(5 * v.y));
      color.copy(low).lerp(high, 0.11 + 0.56 * T.MathUtils.smoothstep(veins, 0.27, 0.91));
      const d = Math.min(...holes.map((h) => v.distanceTo(h)));
      const cavity = 1 - T.MathUtils.smoothstep(d, 0.094, 0.17);
      color.lerp(fleck, cavity);
      v.multiplyScalar(0.3 * (1 - 0.14 * cavity));
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    colors.push(color.r, color.g, color.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
