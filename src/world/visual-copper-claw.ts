import { startGalley } from './visual-galley';
import { loadClawStaff } from './claw-staff';
import { shadeRelief } from './painted-relief';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { skylineGeometry } from './district-lod';
import { workshop, paintedFinish, signTexture } from './copper-claw-art';
import { copperClaw, DINING_TABLES, SUPPER_TABLES, type Dinner } from './copper-claw';
import { terrainSurfaceHeight } from './terrain';
import type { IslandData } from './types';

type P = [number, number, number];
const navy = 0x244c54,
  teal = 0x39747a,
  lightTeal = 0x558c8a,
  cream = 0xf6e4bb,
  trim = 0xe1cda7;
const red = 0xad4a35,
  coral = 0xd96645,
  brass = 0xd69958,
  iron = 0x334748,
  wood = 0xa37851,
  darkWood = 0x684c39;
const boards = [0xb38962, 0xb98e69, 0xa87d59, 0xb88a60, 0xae805c, 0xbd9570];

/** One painted sign sheet for the gable, the road blade and the specials board. */
function signs(entrance: number, entryY: number) {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1536;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const band = (y: number, h: number, bg: string, edge: string) => {
    g.fillStyle = bg;
    g.fillRect(0, y, 1024, h);
    g.strokeStyle = edge;
    g.lineWidth = 5;
    g.strokeRect(9, y + 8, 1006, h - 16);
  };
  const line = (s: string, y: number, font: string, color: string) => {
    g.font = font;
    g.fillStyle = color;
    g.fillText(s, 512, y, 965);
  };
  band(0, 230, '#19444c', '#ca9766');
  line('THE COPPER CLAW', 103, 'bold 99px Georgia', '#fff0cd');
  line('L O B S T E R   H O U S E', 180, 'bold 35px Georgia', '#edb780');
  band(230, 176, '#f1ddbd', '#34716f');
  line('COPPER CLAW', 287, 'bold 80px Georgia', '#22494c');
  line('LOBSTER HOUSE   •   OUT ON THE PIER', 363, 'bold 34px sans-serif', '#974632');
  band(406, 618, '#244949', '#e0b17a');
  line('From the galley', 480, 'italic bold 83px Georgia', '#f7ddad');
  line('—   HOUSE SPECIALS   —', 567, 'bold 37px sans-serif', '#e8a36f');
  line('Butter-poached lobster', 656, 'bold 65px Georgia', '#fff1cf');
  line('Lemon, herbs & new potatoes', 717, 'italic 43px Georgia', '#e5d3ae');
  line('Lobster & grilled steak', 822, 'bold 65px Georgia', '#fff1cf');
  line('Garlic butter & greens', 885, 'italic 43px Georgia', '#e5d3ae');
  line('ORDER AT THE COUNTER', 968, 'bold 39px sans-serif', '#edb580');
  band(1024, 384, '#f1dfbd', '#a5573d');
  line('S O U T H   S H O R E', 1095, 'bold 40px Georgia', '#366365');
  line('The Copper Claw', 1212, 'italic bold 104px Georgia', '#244e51');
  line('LOBSTER   •   OYSTERS   •   FISH', 1330, 'bold 44px Georgia', '#a5573d');
  band(1408, 128, '#3d6969', '#ecdebc');
  line('COPPER CLAW   /   FRESH FISH', 1474, 'bold 72px Georgia', '#f5e7c9');
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  function panel(x: number, y: number, z: number, w: number, h: number, row: number, end: number, yaw = 0) {
    const start = pos.length / 3;
    // Faces point shoreward (-Z). Lettering reads left to right from the shore.
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      const dx = (0.5 - u) * w;
      pos.push(x + dx * Math.cos(yaw), y + (v - 0.5) * h, z - dx * Math.sin(yaw));
      uv.push(u, 1 - (v ? row : end) / canvas.height);
    }
    idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  panel(0, 4.59, 2.82, 9.55, 1.01, 0, 230);
  panel(-2.95, entryY + 2.18, entrance + 1.1, 2.8, 0.81, 230, 406);
  panel(-6.1, 2.18, 8.0, 3.0, 1.95, 406, 1024, -Math.PI / 2);
  panel(0, 4.51, 13.69, 6.35, 1.39, 1024, 1408, Math.PI);
  panel(-7.22, 0.63, 4.977, 0.84, 0.177, 1408, 1536);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const map = signTexture(g);
  const mat = new THREE.MeshLambertMaterial({
    map,
    emissive: 0xffdaa2,
    emissiveMap: map,
    emissiveIntensity: 0.16,
  });
  mat.addEventListener('dispose', () => map.dispose());
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'copper-claw-painted-signs';
  return mesh;
}

export function buildCopperClaw(
  island: IslandData,
  night: { value: number },
  illuminate: (model: THREE.Object3D) => void,
) {
  const { origin, scale, walk, solids } = copperClaw(island);
  const group = new THREE.Group();
  group.name = 'the-copper-claw';
  group.position.copy(origin);
  group.scale.setScalar(scale);
  const paint = paintedFinish(night);
  const shop = workshop(),
    { box, beam, oval, cone, part } = shop;
  const walkY = (z: number) => {
    const i = walk.findIndex((p) => p.z >= z);
    if (i <= 0) return i < 0 ? 0 : walk[0]!.y;
    const a = walk[i - 1]!,
      b = walk[i]!;
    return a.y + ((b.y - a.y) * (z - a.z)) / (b.z - a.z);
  };
  const start = walk[0]!.z;
  function pile(x: number, z: number, top: number, r: number) {
    const bottom =
      (terrainSurfaceHeight(island, origin.x + x * scale, origin.z + z * scale) - origin.y) / scale - 0.45;
    if (bottom >= top) return;
    cone(x, (bottom + top) / 2, z, r, r * 0.92, top - bottom, darkWood);
    if (top - bottom > 1.2) cone(x, top - 0.45, z, r * 1.04, r * 1.04, 0.105, iron);
  }
  function lamp(x: number, y: number, z: number, size = 1) {
    cone(x, y + 0.1 * size, z, 0.23 * size, 0.16 * size, 0.32 * size, 0xffe5a9, 8, 1);
    cone(x, y - 0.09 * size, z, 0.18 * size, 0.13 * size, 0.085 * size, navy);
    cone(x, y + 0.32 * size, z, 0.075 * size, 0.29 * size, 0.14 * size, navy);
    for (const dx of [-0.13, 0.13])
      for (const dz of [-0.13, 0.13])
        beam(
          [x + dx * size, y - 0.065 * size, z + dz * size],
          [x + dx * size, y + 0.24 * size, z + dz * size],
          0.026 * size,
          0.026 * size,
          iron,
        );
  }

  // Board tops follow the same piecewise grade as the continuous Rapier slabs.
  for (let i = 1, serial = 0; i < walk.length; i++) {
    const a = walk[i - 1]!,
      b = walk[i]!,
      dz = b.z - a.z,
      dy = b.y - a.y,
      angle = -Math.atan2(dy, dz);
    const n = Math.ceil(dz / 0.36);
    for (let j = 0; j < n; j++, serial++) {
      const t = (j + 0.5) / n;
      box(
        0,
        a.y + dy * t - 0.087,
        a.z + t * dz,
        4,
        0.175,
        Math.hypot(dz, dy) / n - 0.013,
        boards[(serial * 7 + Math.floor(serial / 5)) % boards.length]!,
        angle,
      );
    }
    for (const x of [-1.83, 1.83])
      box(x, (a.y + b.y) / 2 - 0.26, (a.z + b.z) / 2, 0.2, 0.24, Math.hypot(dz, dy) + 0.01, darkWood, angle);
  }
  const stations = walk.filter((_, i) => i > 0 && (i % 2 === 1 || i === walk.length - 1));
  for (const [i, p] of stations.entries())
    for (const side of [-1, 1]) {
      const x = side * 1.94;
      pile(x, p.z, p.y - 0.14, 0.19);
      box(x, p.y + 0.52, p.z, 0.18, 1.27, 0.18, teal);
      cone(x, p.y + 1.18, p.z, 0.16, 0.14, 0.09, brass);
      if (i % 3 === 0 || i === stations.length - 1) lamp(x, p.y + 1.3, p.z, 0.77);
      if (!i) continue;
      const a = stations[i - 1]!;
      for (const height of [0.6, 1.07])
        beam(
          [x, a.y + height, a.z],
          [x, p.y + height, p.z],
          height > 1 ? 0.12 : 0.065,
          height > 1 ? 0.14 : 0.065,
          height > 1 ? wood : trim,
        );
    }
  const signFoot =
    (terrainSurfaceHeight(island, origin.x - 2.95 * scale, origin.z + (start + 1.33) * scale) - origin.y) /
      scale -
    0.16;
  const signHead = walkY(start + 1.1) + 2.44;
  box(-2.95, (signHead + signFoot) / 2, start + 1.33, 0.2, signHead - signFoot, 0.21, teal);
  box(-2.95, walkY(start + 1.1) + 2.18, start + 1.17, 2.95, 0.92, 0.12, wood);

  // Dining platform, fascia, piles and braced bents.
  box(2, -0.28, 9.2, 21, 0.27, 18.4, darkWood);
  for (let i = 0; i < 50; i++) {
    const z = ((i + 0.5) * 18.4) / 50,
      split = -3.7 + ((i * 3) % 10);
    for (const [a, b] of [
      [-8.5, split],
      [split, 12.5],
    ] as const)
      box(
        (a + b) / 2,
        -0.079,
        z,
        b - a - 0.017,
        0.158,
        18.4 / 50 - 0.014,
        boards[(i + (a === -8.5 ? 1 : 3)) % 6]!,
      );
  }
  for (const z of [0.2, 5.9, 12.5, 18.15]) {
    box(2, -0.48, z, 21.15, 0.38, 0.3, wood);
    for (const x of [-8.12, -3.2, 2.0, 7.2, 12.1]) {
      pile(x, z, -0.38, 0.27);
      if (x < 12) beam([x, -1.97, z], [x + 2, -0.46, z], 0.18, 0.19, darkWood);
    }
  }
  for (const b of solids) {
    if (b.name === 'deck') continue;
    if (b.name === 'rail') {
      const along = b.d > b.w,
        len = along ? b.d : b.w,
        n = Math.ceil(len / 2.85);
      box(b.x, 1.15, b.z, along ? 0.19 : len, 0.13, along ? len : 0.19, wood);
      for (const h of [0.34, 0.77]) box(b.x, h, b.z, along ? 0.055 : len, 0.055, along ? len : 0.055, trim);
      for (let j = 0; j <= n; j++) {
        const t = (j / n - 0.5) * len,
          x = b.x + (along ? 0 : t),
          z = b.z + (along ? t : 0);
        box(x, 0.6, z, 0.15, 1.2, 0.15, navy);
        box(x, 1.24, z, 0.19, 0.09, 0.19, brass);
      }
      continue;
    }
    if (b.name === 'table' || b.name === 'seat') continue;
    const color =
      b.name === 'counter' || b.name === 'back-bar'
        ? navy
        : b.name === 'wainscot'
          ? teal
          : b.name === 'lintel'
            ? lightTeal
            : cream;
    box(b.x, b.y, b.z, b.w, b.h, b.d, color);
    if (b.name === 'wainscot') {
      for (let j = 1; j < 6; j++)
        box(b.x, j * 0.18, b.z, b.w + 0.035, 0.028, b.d + 0.035, j % 2 ? lightTeal : teal);
      box(b.x, 1.08, b.z, b.w + 0.1, 0.08, b.d + 0.1, cream);
    }
    if (b.name === 'counter' || b.name === 'back-bar') {
      box(b.x, b.h + 0.045, b.z, b.w + 0.13, 0.09, b.d + 0.14, wood);
      if (b.name === 'counter')
        for (let j = -2; j <= 2; j++) box(b.x + 0.731, 0.61, b.z + j * 0.72, 0.042, 0.85, 0.051, lightTeal);
    }
  }
  // Front and rear gables, standing seams, fascia and exposed roof trusses.
  const pitch = Math.atan2(2.87, 6.86);
  for (const side of [-1, 1]) {
    box(side * 3.43, 5.42, 8.245, Math.hypot(6.86, 2.87), 0.18, 11.5, red, 0, 0, -side * pitch);
    for (let z = 2.68; z < 14; z += 0.72) beam([0, 6.96, z], [side * 6.88, 4.09, z], 0.055, 0.062, 0xcd7651);
    for (const z of [2.48, 14.01]) beam([0, 6.96, z], [side * 6.96, 4.05, z], 0.19, 0.21, cream);
  }
  box(0, 6.94, 8.24, 0.19, 0.15, 11.65, brass);
  for (const z of [3.0, 13.5]) {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-6.5, 4.04, 0, 6.5, 4.04, 0, 0, 6.82, 0], 3),
    );
    tri.setIndex(z === 3 ? [0, 2, 1] : [0, 1, 2]);
    tri.computeVertexNormals();
    part(tri, teal, 0, 0, z);
    for (let y = 4.18; y < 6.8; y += 0.24) {
      const w = (6.84 - y) * 4.62;
      box(0, y, z, w, 0.035, 0.085, lightTeal);
    }
  }
  for (const z of [3.16, 6.45, 10.05, 13.35]) {
    beam([-6.4, 4, z], [6.4, 4, z], 0.16, 0.16, wood);
    for (const s of [-1, 1]) {
      beam([0, 6.72, z], [s * 6.4, 4, z], 0.16, 0.19, wood);
      beam([s * 4.9, 4, z], [s * 3.7, 5.18, z], 0.105, 0.12, wood);
    }
    beam([0, 4.0, z], [0, 6.72, z], 0.1, 0.12, wood);
  }
  for (const z of [3, 13.5])
    for (const side of [-1, 1]) {
      const x = side * 3.94;
      for (const dx of [-1.92, 0, 1.92]) box(x + dx, 2.02, z, 0.085, 1.91, 0.13, cream);
      box(x, 2.65, z, 4.85, 0.08, 0.14, cream);
      box(x, 2.89, z, 4.79, 0.38, 0.055, 0x93b5aa);
      box(x, 1.21, z, 4.89, 0.08, 0.29, trim);
    }
  for (const side of [-1, 1])
    for (const z of [4.1, 6.1, 11.2, 12.8]) box(side * 6.38, 2.84, z, 0.14, 0.09, 1.6, cream);

  // Paired life rings and coiled grab ropes flank the dining room entrance.
  for(const s of [-1,1]){
    const x=5.628*s;
    part(new THREE.TorusGeometry(.465,.024,6,32),cream,x,1.984,2.806);
    for(let k=0;k<8;k++){
      const hoop=new THREE.TorusGeometry(.358,.086,8,6,Math.PI/4+.004);
      part(hoop.rotateZ(k*Math.PI/4),k%2?cream:coral,x,1.984,2.819);
    }
    for(const a of [-1,1])beam([x+.387*a,2.245,2.815],[x+.387*a,2.65,2.975],.036,.036,brass,true);
  }
  // Venetian red and sailcloth canvas valances run along the open veranda.
  const awningPitch = Math.atan2(0.61, 5.72);
  for (let j = 0; j < 20; j++) {
    const z = 1.95 + ((j + 0.5) * 11.97) / 20,
      c = j % 2 ? cream : coral;
    box(9.28, 3.75, z, 5.77, 0.103, 11.97 / 20 + 0.005, c, 0, 0, -awningPitch);
    box(12.1, 3.32, z, 0.095, 0.27, 11.97 / 20 + 0.005, c);
  }
  for (const z of [2.35, 7.9, 13.5]) {
    beam([6.4, 4.0, z], [11.84, 3.39, z], 0.14, 0.14, wood);
    beam([11.8, 2.64, z], [11.1, 3.48, z], 0.11, 0.13, cream);
  }
  // A louvered cupola and a copper fish weather vane give the house a silhouette from town.
  box(0, 6.98, 9.85, 1.36, 0.62, 1.42, cream);
  for (let j = 0; j < 3; j++) box(0, 6.85 + j * 0.15, 9.85, 1.38, 0.055, 1.45, navy);
  part(new THREE.ConeGeometry(1.21, 0.79, 4).rotateY(Math.PI / 4), 0x56827a, 0, 7.66, 9.85);
  beam([0, 7.97, 9.85], [0, 8.7, 9.85], 0.051, 0.051, brass, true);
  oval(0.03, 8.55, 9.85, 0.79, 0.28, 0.1, brass);
  for (const side of [-1, 1]) beam([-0.31, 8.55, 9.85], [-0.53, 8.55 + side * 0.13, 9.85], 0.08, 0.06, brass);
  box(0, 4.59, 2.92, 9.76, 1.16, 0.17, wood);
  box(0, 4.51, 13.59, 6.51, 1.55, 0.18, wood);
  for (const side of [-1, 1]) {
    box(side * 3.53, 3.76, 13.69, 0.13, 0.22, 0.18, brass);
    beam([side * 3.53, 3.82, 13.73], [side * 3.53, 3.82, 14.03], 0.049, 0.049, brass, true);
    lamp(side * 3.53, 3.42, 14.03, 0.9);
  }
  part(new THREE.CylinderGeometry(0.44, 0.44, 0.12, 20).rotateX(Math.PI / 2), 0x6dadae, 0, 5.92, 13.6, 0.22);
  part(new THREE.TorusGeometry(0.44, 0.071, 7, 24), brass, 0, 5.92, 13.7);
  box(0, 5.92, 13.69, 0.045, 0.81, 0.04, cream);
  box(0, 5.92, 13.69, 0.81, 0.045, 0.04, cream);
  box(-6.22, 2.18, 8.0, 0.17, 2.09, 3.13, wood);
  // A tiled stove bay, copper stockpot and a vent that meets the outside wall.
  box(-6.27, 2.12, 5.36, 0.15, 2.05, 2.16, lightTeal);
  for (let j = 0; j < 6; j++) box(-6.18, 1.24 + j * 0.32, 5.36, 0.022, 0.023, 2.16, trim);
  for (let j = 0; j < 5; j++) box(-6.18, 2.13, 4.49 + j * 0.43, 0.022, 2.04, 0.022, trim);
  box(-5.87, 1.26, 5.52, 0.53, 0.08, 0.9, iron);
  part(new THREE.CylinderGeometry(0.397, 0.342, 0.37, 20, 1, true), brass, -5.95, 1.5, 5.52);
  cone(-5.95, 1.54, 5.52, 0.385, 0.38, 0.022, 0xb77a32, 20);
  part(new THREE.TorusGeometry(0.397, 0.021, 6, 24).rotateX(Math.PI / 2), cream, -5.95, 1.685, 5.52);
  for (const side of [-1, 1]) box(-5.95, 1.6, 5.52 + side * 0.43, 0.15, 0.043, 0.1, iron);
  box(-5.96, 2.83, 5.52, 0.62, 0.17, 1.12, brass);
  box(-6.11, 3.35, 5.52, 0.26, 0.92, 0.35, navy);
  // A quartered lifering faces the sea from the stern rail.
  for (let i = 0; i < 8; i++) {
    const ring = new THREE.TorusGeometry(0.35, 0.084, 7, 8, Math.PI / 4).rotateZ((i * Math.PI) / 4);
    part(ring, i % 2 ? cream : coral, 7.4, 0.77, 18.39);
  }
  for (const s of [-1, 1])
    beam([7.4 + s * 0.23, 1.03, 18.38], [7.4 + s * 0.18, 1.2, 18.24], 0.028, 0.028, trim, true);

  // A copper lobster in relief above the hand-lettered fascia.
  const shell = 0xdc7951;
  oval(0, 5.67, 2.86, 0.53, 0.83, 0.26, shell);
  for (let j = 0; j < 3; j++) oval(0, 5.26 - j * 0.105, 2.84, 0.38 - j * 0.05, 0.16, 0.24, coral);
  for (const s of [-1, 1]) {
    beam([s * 0.18, 5.78, 2.83], [s * 0.51, 5.92, 2.82], 0.135, 0.11, shell);
    oval(s * 0.67, 6.0, 2.82, 0.42, 0.45, 0.24, shell);
    oval(s * 0.8, 6.22, 2.82, 0.13, 0.28, 0.17, shell);
    beam([s * 0.12, 5.99, 2.83], [s * 0.37, 6.45, 2.82], 0.032, 0.032, brass, true);
    for (let j = 0; j < 3; j++)
      beam([s * 0.2, 5.55 + j * 0.1, 2.83], [s * 0.42, 5.4 + j * 0.12, 2.81], 0.042, 0.04, shell);
  }

  function table(x: number, z: number, index: number) {
    const occupied = Object.values(SUPPER_TABLES).some(i => i === index);
    for (const s of [-1, 1]) {
      box(x + s * 0.66, 0.47, z, 0.12, 0.88, 0.85, teal);
      const zz = z + s * 1.08;
      for (const side of [-1, 1]) box(x + side * 0.6, 0.23, zz, 0.12, 0.45, 0.34, teal);
      box(x, 0.46, zz, 1.65, 0.14, 0.43, wood);
      box(x, 0.53, zz, 1.68, 0.06, 0.46, index % 2 ? 0x63918a : 0xb15c48);
    }
    box(x, 0.91, z, 1.8, 0.13, 1.2, wood);
    box(x, 0.987, z, 0.62, 0.015, 1.22, cream);
    for (const s of [-1, 1]) {
      box(x + s * 0.245, 0.998, z, 0.035, 0.008, 1.22, coral);
      if (!occupied) cone(x + s * 0.56, 1.003, z, 0.225, 0.2, 0.038, cream, 16);
      cone(x + s * 0.55, 1.09, z + (occupied ? -s * .10 : .34), 0.066, 0.055, 0.19, 0x8baea5);
      const nx = x + s * (occupied ? .75 : .55), nz = z + (occupied ? s * .26 : 0);
      const ny = occupied ? 1.00 : 1.037;
      box(nx, ny, nz - .014, .2, .021, .23, teal, 0, s * .17);
      box(nx, ny + .014, nz - .025, .196, .009, .032, cream, 0, s * .17);
      box(nx + s * (occupied ? .02 : .24), occupied ? 1.026 : 1.0, nz, .025, .019, .37, trim);
    }
    cone(x, 1.1, z, 0.09, 0.065, 0.23, 0x5a9295);
    for (const s of [-1, 1]) {
      beam([x, 1.18, z], [x + s * 0.075, 1.4, z + 0.02], 0.018, 0.018, 0x688b53, true);
      oval(x + s * 0.075, 1.4, z + 0.02, 0.11, 0.09, 0.09, index % 2 ? coral : 0xe6b45e);
    }
  }
  DINING_TABLES.forEach(([x, z], i) => table(x, z, i));
  // The aft tables catch full sun beyond the permanent canopy.
  for (const x of [-4.5, 3]) {
    const z = 16.65;
    cone(x, 1.42, z, 0.034, 0.043, 2.78, wood);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5,
        color = i % 2 ? cream : x > 0 ? teal : coral;
      const cover = new THREE.CylinderGeometry(0.041, 1.36, 0.48, 1, 1, true, a, Math.PI / 5);
      const lining = cover.clone(),
        index = lining.getIndex()!;
      for (let k = 0; k < index.count; k += 3) {
        const next = index.getX(k + 1);
        index.setX(k + 1, index.getX(k + 2));
        index.setX(k + 2, next);
      }
      lining.computeVertexNormals();
      part(lining, i % 2 ? cream : trim, x, 2.592, z);
      part(cover, color, x, 2.61, z);
      part(new THREE.CylinderGeometry(1.36, 1.33, 0.14, 1, 1, true, a, Math.PI / 5), color, x, 2.3, z);
      beam([x, 2.78, z], [x + 1.32 * Math.sin(a), 2.345, z + 1.32 * Math.cos(a)], 0.041, 0.041, trim);
    }
    cone(x, 2.89, z, 0.035, 0.089, 0.13, brass);
  }
  for (const s of [-1, 1]) {
    // Herb boxes frame the doorway with enough room for the goat and camera.
    box(s * 3.8, 0.72, 2.68, 2.54, 0.31, 0.37, wood);
    for (let j = 0; j < 12; j++) {
      const x = s * 3.8 + (j - 5.5) * 0.19;
      oval(x, 0.97 + (j % 3) * 0.04, 2.67, 0.28, 0.36, 0.32, j % 2 ? 0x758752 : 0x517552);
      if (j % 3 !== 1) oval(x, 1.14 + (j % 3) * 0.03, 2.61, 0.17, 0.15, 0.17, j % 2 ? coral : 0xf0c485);
    }
    lamp(s * 1.68, 2.06, 2.73, 0.82);
  }
  // Coils of line, painted trap floats and a slatted lobster pot on the service porch.
  for (const [x, z] of [
    [-7.1, 1.4],
    [-7.05, 3.1],
  ] as const) {
    box(x, 0.09, z, 1.32, 0.14, 0.85, darkWood);
    for (const y of [0.26, 0.48, 0.68])
      for (const s of [-1, 1]) box(x, y, z + s * 0.39, 1.3, 0.085, 0.074, wood);
    for (const s of [-1, 1])
      for (const t of [-1, 1]) box(x + s * 0.59, 0.4, z + t * 0.36, 0.075, 0.79, 0.075, wood);
    for (let j = 0; j < 6; j++) box(x - 0.56 + j * 0.225, 0.77, z, 0.105, 0.08, 0.83, wood);
  }
  for (const [j, x] of [-5.85, -5.52, -5.23].entries()) {
    const y = 2.26 + j * 0.12;
    beam([x, 3.08, 2.74], [x, y + 0.22, 2.74], 0.026, 0.026, trim, true);
    oval(x, y, 2.74, 0.19, 0.49, 0.19, j % 2 ? brass : coral);
    cone(x, y, 2.74, 0.1, 0.1, 0.065, cream);
  }
  // At the service rail a handcart carries crushed ice and the morning's silver fish.
  const cartX = -7.22,
    cartZ = 5.58;
  box(cartX, 0.4, cartZ, 1.07, 0.13, 1.49, navy);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1])
      part(
        new THREE.CylinderGeometry(0.15, 0.15, 0.08, 10).rotateZ(Math.PI / 2),
        iron,
        cartX + side * 0.47,
        0.15,
        cartZ + end * 0.58,
      );
    beam(
      [cartX + side * 0.46, 0.39, cartZ + 0.64],
      [cartX + side * 0.46, 1.14, cartZ + 0.8],
      0.054,
      0.054,
      brass,
      true,
    );
    box(cartX + side * 0.44, 0.62, cartZ, 0.12, 0.37, 1.18, lightTeal);
    box(cartX, 0.62, cartZ + side * 0.55, 0.89, 0.37, 0.09, teal);
  }
  box(cartX, 1.14, cartZ + 0.8, 0.96, 0.058, 0.06, wood);
  box(cartX, 0.705, cartZ, 0.8, 0.12, 1.02, 0xd2e3d9);
  for (let i = 0; i < 32; i++) {
    const x = cartX + (((i * 17) % 31) / 30 - 0.5) * 0.73,
      z = cartZ + (((i * 13) % 29) / 28 - 0.5) * 0.96;
    part(
      new THREE.OctahedronGeometry(0.044 + (i % 3) * 0.008).rotateY(i * 0.84),
      i % 2 ? 0xe6f3ec : 0xb8d5da,
      x,
      0.774,
      z,
    );
  }
  for (let j = 0; j < 3; j++) {
    const x = cartX - 0.22 + j * 0.21,
      z = cartZ - 0.13 + (j % 2) * 0.15;
    oval(x, 0.8, z, 0.145, 0.11, 0.53, j % 2 ? 0x95b5b3 : 0x719e9e, 0.13);
    for (const s of [-1, 1])
      oval(x + s * 0.039 - 0.025, 0.79, z - 0.235, 0.084, 0.054, 0.15, 0x648f95, -s * 0.38);
    oval(x - 0.021, 0.824, z + 0.189, 0.118, 0.056, 0.116, 0xacc5c2, 0.13);
    oval(x + 0.032, 0.844, z + 0.206, 0.029, 0.022, 0.026, iron);
  }
  for (let i = 0; i < 4; i++)
    part(
      new THREE.TorusGeometry(0.18 + i * 0.041, 0.033, 5, 16).rotateX(Math.PI / 2),
      trim,
      -7.22,
      0.045,
      7.06,
    );
  // Lamps sag with the festoon cable. The veranda remains open to the ocean.
  for (const x of [7.15, 11.79]) {
    let a: P = [x, 3.23, 2.35];
    for (let i = 1; i <= 14; i++) {
      const z = 2.35 + (i * 11.15) / 14,
        y = 3.23 - 0.34 * Math.abs(Math.sin((i * Math.PI) / 7));
      const b: P = [x, y, z];
      beam(a, b, 0.029, 0.029, iron, true);
      a = b;
      if (i % 2) {
        cone(x, y - 0.054, z, 0.047, 0.047, 0.11, iron);
        cone(x, y - 0.165, z, 0.086, 0.055, 0.14, 0xffdd95, 8, 0.88);
      }
    }
  }
  for (const z of [6.2, 11.0]) {
    beam([0, 4.0, z], [0, 3.55, z], 0.036, 0.036, iron, true);
    cone(0, 3.49, z, 0.09, 0.41, 0.2, teal);
    cone(0, 3.36, z, 0.25, 0.17, 0.12, cream, 12, 1);
  }
  // Brass pendant over the service counter.
  beam([-4.44, 4.0, 6.45], [-4.44, 2.93, 6.45], 0.029, 0.029, iron, true);
  cone(-4.44, 2.89, 6.45, 0.075, 0.24, 0.16, brass);
  cone(-4.44, 2.79, 6.45, 0.14, 0.085, 0.09, cream, 10, 1);
  const chef = loadClawStaff('chef-otter', illuminate);
  chef.group.position.set(-5.38, 0.025, 6.22);
  chef.group.rotation.y = Math.PI / 2;
  chef.group.scale.setScalar(2.26);
  group.add(chef.group);
  // Register, service bell, crockery and bottles on the back bar.
  box(-4.38, 1.33, 4.67, 0.44, 0.12, 0.4, iron);
  box(-4.51, 1.5, 4.67, 0.085, 0.3, 0.39, navy, 0, 0, -0.22);
  cone(-4.19, 1.34, 5.07, 0.11, 0.14, 0.1, brass);
  for (let j = 0; j < 5; j++) cone(-5.87, 1.24 + j * 0.044, 7.91, 0.246, 0.218, 0.04, cream, 14);
  for (let j = 0; j < 4; j++) {
    cone(-5.9, 1.42, 4.1 + j * 0.23, 0.1, 0.11, 0.42, j % 2 ? teal : 0xad7546);
    cone(-5.9, 1.69, 4.1 + j * 0.23, 0.045, 0.052, 0.14, wood);
  }
  const house = shop.finish('copper-claw-house-and-pier', paint);
  const closeHouse = house.geometry;
  shadeRelief(closeHouse);
  let farHouse = closeHouse, disposed = false;
  if (MeshoptSimplifier.supported) void MeshoptSimplifier.ready.then(() => {
    if (!disposed) farHouse = skylineGeometry(closeHouse, .14, .10, false, true);
  });
  group.add(house);
  const lettering = signs(start, walkY(start + 1.1));
  if (lettering) group.add(lettering);

  const shellArt = workshop();
  {
    const lx = 0,
      y = 0,
      z = 0;
    shellArt.oval(lx, y + 0.11, z, 0.22, 0.17, 0.32, coral);
    for (let i = 0; i < 4; i++)
      shellArt.oval(lx, y + 0.085, z + 0.14 + i * 0.06, 0.2 - i * 0.023, 0.12, 0.105, 0xde7347);
    for (const side of [-1, 1]) {
      shellArt.oval(lx + side * 0.057, y + 0.166, z - 0.122, 0.032, 0.033, 0.033, iron);
      shellArt.beam(
        [lx + side * 0.05, y + 0.14, z - 0.14],
        [lx + side * 0.096, y + 0.18, z - 0.36],
        0.014,
        0.014,
        red,
        true,
      );
      shellArt.oval(lx + side * 0.059, y + 0.075, z + 0.345, 0.106, 0.055, 0.15, coral, side * 0.52);
      for (let k = 0; k < 4; k++) {
        const dz = -0.06 + k * 0.065;
        shellArt.beam(
          [lx + side * 0.072, y + 0.1, z + dz],
          [lx + side * 0.148, y + 0.096, z + dz + 0.02],
          0.021,
          0.021,
          red,
          true,
        );
        shellArt.beam(
          [lx + side * 0.148, y + 0.096, z + dz + 0.02],
          [lx + side * 0.184, y + 0.052, z + dz + 0.053],
          0.017,
          0.017,
          coral,
          true,
        );
      }
      shellArt.beam(
        [lx + side * 0.08, y + 0.07, z - 0.07],
        [lx + side * 0.19, y + 0.07, z - 0.18],
        0.055,
        0.055,
        red,
      );
      shellArt.oval(lx + side * 0.2, y + 0.097, z - 0.22, 0.14, 0.11, 0.21, coral, -side * 0.32);
      shellArt.oval(lx + side * 0.24, y + 0.096, z - 0.33, 0.066, 0.088, 0.12, coral, -side * 0.32);
      shellArt.oval(lx + side * 0.17, y + 0.096, z - 0.319, 0.038, 0.058, 0.119, coral, side * 0.18);
    }
  }
  const lobster = shellArt.finish('galley-lobster', paint);
  group.add(lobster);
  function plate(steak: boolean) {
    const plate = workshop(),
      x = 0,
      y = 0,
      z = 0;
    plate.oval(x, y, z, 0.95, 0.077, 1.02, 0xffebc9);
    if (steak) {
      plate.oval(x - 0.23, y + 0.097, z + 0.03, 0.32, 0.13, 0.48, 0x90513c, 0.22);
      for (let i = 0; i < 3; i++)
        plate.box(x - 0.23, y + 0.155, z - 0.085 + 0.1 * i, 0.18, 0.015, 0.021, darkWood, 0, 0.3);
    } else
      for (const dz of [-0.11, 0.035, 0.17])
        plate.oval(x - 0.26, y + 0.09, z + dz, 0.13, 0.13, 0.15, 0xd6ad69);
    plate.part(
      new THREE.SphereGeometry(0.09, 12, 6, 0, Math.PI).scale(1.1, 0.95, 0.74),
      0xe8bc4e,
      x + 0.28,
      y + 0.105,
      z + 0.19,
    );
    plate.cone(x + 0.19, y + 0.08, z + 0.32, 0.07, 0.061, 0.077, cream, 12);
    plate.cone(x + 0.19, y + 0.119, z + 0.32, 0.058, 0.057, 0.006, 0xe5b654, 12);
    for (let j = 0; j < 3; j++)
      plate.oval(x - 0.13 + j * 0.07, y + 0.075, z + 0.36, 0.09, 0.07, 0.12, 0x71914d, 0.52);
    const mesh = plate.finish(steak ? 'copper-claw-surf-and-turf' : 'copper-claw-lobster-supper', paint);
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  }
  const meals = { lobster: plate(false), steak: plate(true) };
  // Reuse the galley's actual shell and garnishes at the six occupied place settings.
  const supperSettings = Object.values(SUPPER_TABLES).flatMap(i => [-1, 1].map(side => ({
    x: DINING_TABLES[i][0] + side * .38, z: DINING_TABLES[i][1] + side * .275,
    angle: (side < 0 ? Math.PI : 0) + .15, steak: i === SUPPER_TABLES.window && side < 0,
  })));
  const covers = new THREE.Group();
  covers.name = 'Occupied place settings';
  for (const [source, isShell] of [[meals.lobster, false], [meals.steak, false], [lobster, true]] as const) {
    const settings = supperSettings.filter(s => isShell || s.steak === (source === meals.steak));
    const batch = new THREE.InstancedMesh(source.geometry, paint, settings.length);
    const place = new THREE.Object3D();
    settings.forEach((s, i) => {
      place.position.set(s.x, isShell ? 1.043 : 1.012, s.z);
      place.rotation.y = s.angle;
      if (isShell) place.translateX(.052);
      place.scale.setScalar(isShell ? .56 : .52);
      place.updateMatrix();
      batch.setMatrixAt(i, place.matrix);
    });
    batch.receiveShadow = true;
    covers.add(batch);
  }
  group.add(covers);
  const galleyDetails = new THREE.Group();
  galleyDetails.name = 'copper-claw-galley-details';
  group.add(galleyDetails);
  galleyDetails.add(lobster);
  const galley = startGalley(galleyDetails, chef, lobster, meals, paint);
  return {
    group,
    covers,
    chef: chef.group,
    setDistance(distance: number) {
      const detailed = distance < 63 * scale;
      covers.visible = detailed;
      chef.group.visible = detailed;
      galleyDetails.visible = detailed;
      house.geometry = detailed ? closeHouse : farHouse;
    },
    serve: galley.serve,
    update: galley.update,
    dispose() {
      disposed = true;
      house.geometry = closeHouse;
      if (farHouse !== closeHouse) farHouse.dispose();
      for (const mesh of covers.children) (mesh as THREE.InstancedMesh).dispose();
      chef.dispose();
      galley.dispose();
    },
  };
}
