import * as T from 'three';
import { Clay, bell, noise, type V3 } from './Clay';

const { smoothstep, lerp, clamp } = T.MathUtils, { sin, cos, abs, PI, max } = Math;
const ink = (hex: number): T.Color => new T.Color(hex);
const dice = (seed: number) => (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const TRUNK: V3[] = [[0, -.5, 0], [0, .6, .02], [0, 2.1, -.08], [0, 3.6, -.46], [0, 4.9, -1.06], [0, 6, -1.82]];

function trunk(): T.BufferGeometry {
  const c = new Clay(), bark = ink(0x9b7a57), pale = ink(0xcbb08a), dark = ink(0x4a3221), moss = ink(0x6f7a3c), wood = ink(0xe0bd8b);
  const ring = (t: number): number => (t * 34 + .12 * sin(t * 90)) % 1;
  // Each old leaf left a scar: a sharp lip on top and a smooth slope below it.
  c.loft(TRUNK, [.5, .3, .235, .21, .2, .19], [.5, .3, .235, .21, .2, .19], (t, a, p) => {
    const r = ring(t), fibre = noise(a * 16, p.y * 1.6, 2), col = bark.clone().lerp(pale, .75 * smoothstep(fibre, .45, .8)).lerp(dark, .8 * bell(r - .04, .09) + .4 * smoothstep(noise(a * 22, p.y * 5, 7), .62, .85));
    col.lerp(moss, .5 * smoothstep(1.1 - p.y, 0, 1) * smoothstep(noise(a * 2, p.y * 3, 4), .45, .7));
    return col.lerp(wood, .9 * dent(a, p.y));
  }, 'bark', { rings: 260, sides: 40, caps: [0, .01], bump: (t, a) => {
    const y = lerp(-.5, 6, t), r = ring(t);
    return 1 + .075 * (1 - r) ** 2 - .05 * bell(r - .03, .05) + .035 * noise(a * 9, y * 3, 1) + .2 * smoothstep(.5 - y, 0, .9) * noise(a * 2.2, 1, 3) - .16 * dent(a, y) * (.7 + .3 * noise(a * 20, y * 20, 1));
  } });
  // Roots gripping the sand.
  for (let i = 0; i < 15; i++) {
    const a = i / 15 * PI * 2 + .2 * sin(i * 5), long = .3 + .22 * ((i * .618) % 1), x = cos(a), z = sin(a);
    c.loft([[x * .24, .2, z * .24], [x * (.3 + long * .5), .07, z * (.3 + long * .5)], [x * (.32 + long), -.1, z * (.32 + long)]], [.06, .05, .015], [.05, .045, .015], (_, __, p) => bark.clone().lerp(dark, noise(p.x * 14, p.y * 14, p.z * 14)), 'bark', { rings: 12, sides: 9, side: [-z, 0, x], caps: [.05, .1] });
  }
  // Brown matting where the leaves come out.
  const top = TRUNK.at(-1)!;
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, x = cos(a), z = sin(a);
    c.loft([[top[0] + x * .15, top[1] - .5 + (i % 4) * .09, top[2] + z * .15 + .16], [top[0] + x * .25, top[1] - .1, top[2] + z * .25], [top[0] + x * .34, top[1] + .2, top[2] + z * .34]], [.13, .1, .05], [.03, .035, .03], (_, __, p) => dark.clone().lerp(bark, noise(p.x * 30, p.y * 6, p.z * 30)), 'husk', { rings: 12, sides: 12, side: [-z, 0, x], caps: [.1, .1] });
  }
  return c.geometry();
}
/** The worn patch at horn height, on the side people walk up to. */
const dent = (a: number, y: number): number => { let d = a - PI / 2; while (d > PI) d -= PI * 2; while (d < -PI) d += PI * 2; return bell(d, .55) * bell(y - .82, .2); };

/** One leaf, reaching out along +Z from the crown: a rib and up to eighty separate blades that hang from it. */
function frond(seed: number): T.BufferGeometry {
  const c = new Clay(), roll = dice(seed), long = 2.75 + .3 * roll(), rib = ink(0xa8b356), deep = ink(0x2c6b2c), leaf = ink(0x5da53a), sun = ink(0xb6cf58), dry = ink(0xb9924a);
  const spine = (t: number): T.Vector3 => new T.Vector3(.12 * sin(t * 3 + seed), .95 * sin(t * 1.9) * .62 - 1.15 * t * t, t * long * (1 - .1 * t * t));
  c.loft([0, .2, .4, .6, .8, 1].map(t => spine(t).toArray()), [.062, .042, .033, .024, .015, .004], [.04, .036, .028, .02, .013, .004], t => rib.clone().lerp(dry, 1 - smoothstep(t, 0, .12)), 'leaf', { rings: 30, sides: 9, caps: [.01, .01] });
  const pairs = 40, down = new T.Vector3(0, -1, 0), at = new T.Vector3(), way = new T.Vector3(), wide = new T.Vector3(), up = new T.Vector3();
  for (let i = 0; i < pairs; i++) for (const s of [-1, 1]) {
    const t = .1 + .895 * (i + .5 * (s > 0 ? .5 : 0)) / pairs; if (roll() < .035) continue;
    const root = spine(t), ahead = spine(t + .01).sub(root).normalize(), size = (.2 + .82 * sin(PI * (.12 + .8 * t)) ** .75) * (.88 + .22 * roll()), sweep = .55 + .55 * t + .14 * (roll() - .5), hang = .34 + .3 * roll(), brown = roll() < .1 ? .8 : 0, tint = roll();
    const dir = new T.Vector3(s * cos(sweep), .2 - .2 * t, 0).addScaledVector(ahead, sin(sweep)).normalize();
    c.surface(2, 7, (u, v, out) => {
      at.copy(root).addScaledVector(dir, v * size).addScaledVector(down, hang * size * v * v); way.copy(dir).addScaledVector(down, 2 * hang * v).normalize();
      wide.crossVectors(way, up.set(0, 1, 0)).normalize().applyAxisAngle(way, s * .5 + .5 * v * (tint - .5)); up.crossVectors(wide, way);
      const w = (u - .5) * 2, half = .036 * (.35 + 1.1 * sin(PI * Math.min(1, v * .82 + .14)) ** .8) * (1 - v ** 5);
      out.copy(at).addScaledVector(wide, w * half).addScaledVector(up, -(1 - abs(w)) * half * .5);
    }, (u, v) => deep.clone().lerp(leaf, .45 + .55 * tint).lerp(sun, .5 * bell(u - .5, .2) + .35 * smoothstep(t, .5, 1)).lerp(dry, clamp(brown + .9 * smoothstep(v, .86, 1), 0, 1)), 'leaf', true);
  }
  return c.geometry();
}
/** Brown ones are shaggy with three dark eyes. Green ones are smooth and faintly three-sided. */
function nut(green: boolean): T.BufferGeometry {
  const c = new Clay(), brown = ink(0x6e4526), light = ink(0xa9794a), dark = ink(0x2b180e), skin = ink(0x7ba53a), lime = ink(0xb7cc5a), roll = dice(77);
  if (green) {
    c.ball([0, 0, 0], [.215, .25, .215], p => skin.clone().lerp(lime, smoothstep(noise(p.x * 7, p.y * 4, p.z * 7), .4, .8)).lerp(light, smoothstep(p.y, .17, .25)), 'husk', 40, (x, y, z) => 1 + .045 * cos(Math.atan2(z, x) * 3) * (1 - y * y));
    return c.ball([0, .24, 0], [.075, .035, .075], light, 'husk', 18).geometry();
  }
  c.ball([0, 0, 0], [.195, .21, .195], p => brown.clone().lerp(light, .7 * smoothstep(noise(p.x * 60, p.y * 7, p.z * 60), .5, .85)), 'husk', 44, (x, y, z) => 1 + .05 * noise(x * 14, y * 3, z * 14) + .02 * noise(x * 40, y * 6, z * 40));
  for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + PI / 2, r = .075, x = cos(a) * r, y = sin(a) * r - .01; c.ball([x, y, .19], [.032, .034, .014], dark, 'husk', 14); }
  for (let i = 0; i < 230; i++) {
    const y = 1 - (i + .5) / 230 * 2, a = i * 2.4, r = Math.sqrt(1 - y * y), n = new T.Vector3(cos(a) * r, y, sin(a) * r), side = new T.Vector3(-sin(a), 0, cos(a)), low = new T.Vector3().crossVectors(n, side), l = .05 + .07 * roll(), curl = (roll() - .5) * .05; if (n.z > .86) continue;
    if (low.y > 0) low.negate();
    c.surface(1, 4, (u, v, out) => out.copy(n).multiplyScalar(.2 + .03 * sin(v * PI * .8) + .012 * v).addScaledVector(low, v * l).addScaledVector(side, (u - .5) * .009 * (1 - v * .8) + curl * v * v), () => (i % 3 ? light : brown).clone(), 'husk', true);
  }
  return c.geometry();
}

export interface Palm { root: T.Group; crown: T.Group; nuts: T.Mesh[]; /** `lean` is how far the last headbutt has it swaying right now. */ sway(time: number, breeze: number, lean: number): void; dispose(): void }
/** A tall lazy palm on the edge of the beach. Its worn side faces +Z. */
export function makePalm(material: T.Material): Palm {
  const root = new T.Group(), crown = new T.Group(), shapes = [frond(11), frond(37), frond(91)], nutShapes = [nut(false), nut(true)], top = TRUNK.at(-1)!;
  const stem = new T.Mesh(trunk(), material); root.name = 'Coconut tree'; stem.name = 'trunk'; stem.castShadow = stem.receiveShadow = true; root.add(stem);
  crown.position.set(...top); root.add(crown);
  const count = 21, leaves = shapes.map((g, i) => { const m = new T.InstancedMesh(g, material, count / 3); m.name = 'fronds-' + i; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; crown.add(m); return m; });
  const nuts: T.Mesh[] = [];
  for (let i = 0; i < 8; i++) { const m = new T.Mesh(nutShapes[i % 4 === 3 ? 1 : 0]!, material), a = i * 2.4; m.name = 'nut-' + i; m.position.set(cos(a) * (.3 + .05 * (i % 3)), -.26 - (i % 3) * .17, sin(a) * (.3 + .05 * (i % 3))); m.rotation.set(.4 * sin(i), a, .3 * cos(i * 3)); m.castShadow = m.receiveShadow = true; crown.add(m); nuts.push(m); }
  const q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), at = new T.Vector3(), size = new T.Vector3(), m = new T.Matrix4();
  const sway = (time: number, breeze: number, lean: number): void => {
    for (let i = 0; i < count; i++) {
      // The young leaves stand up in the middle and the oldest hang against the trunk.
      const age = i / (count - 1), turn = i * 2.39996, s = lerp(.74, 1.06, Math.min(1, age * 1.8)), wave = sin(time * (1.1 + .2 * (i % 4)) + i * 1.7), shiver = lean * sin(time * 27 + i * 2.1);
      e.set(lerp(-.95, .5, age ** .85) + breeze * .055 * wave + shiver * .22, turn + breeze * .03 * sin(time * .8 + i), breeze * .08 * sin(time * 1.6 + i * 2.3) + shiver * .1);
      m.compose(at.set(sin(turn) * .09, .06 - .1 * age, cos(turn) * .09), q.setFromEuler(e), size.setScalar(s)); leaves[i % 3]!.setMatrixAt((i / 3) | 0, m);
    }
    for (const l of leaves) l.instanceMatrix.needsUpdate = true;
    root.rotation.set(lean * .05 * sin(time * 21), 0, lean * .035 * sin(time * 17)); crown.rotation.set(lean * .16 * sin(time * 21 - .7), 0, lean * .12 * sin(time * 17 - .6));
  };
  sway(0, 0, 0);
  return { root, crown, nuts, sway, dispose: () => { stem.geometry.dispose(); for (const g of [...shapes, ...nutShapes]) g.dispose(); for (const l of leaves) l.dispose(); root.removeFromParent(); } };
}

/** The sign that has never once worked, with the letters painted by hand and faded by the sun. */
export function makeSign(material: T.Material): { root: T.Group; dispose(): void } {
  const c = new Clay(), root = new T.Group(), grey = ink(0xa79c8c), pale = ink(0xd9d0bf), dark = ink(0x4e4238), rust = ink(0x8b4a25);
  const grain = (seed: number) => (_: number, __: number, p: T.Vector3): T.Color => grey.clone().lerp(pale, smoothstep(noise(p.x * 3 + seed, p.y * 26, p.z * 9), .35, .75)).lerp(dark, .75 * smoothstep(noise(p.x * 2 + seed, p.y * 44, 3), .66, .85));
  c.loft([[-.02, -.45, -.03], [.015, .5, -.02], [-.01, 1.72, -.03]], [.062, .055, .05], [.055, .052, .046], (_, __, p) => grey.clone().lerp(dark, .7 * smoothstep(noise(p.x * 40, p.y * 3, p.z * 40), .5, .8)), 'wood', { rings: 40, sides: 12, caps: [.01, .02], bump: (t, a) => 1 + .1 * noise(a * 3, t * 9, 1) });
  // Three warped planks, none of them quite level.
  for (let i = 0; i < 3; i++) {
    const y = 1.49 - i * .235, tilt = [.035, -.02, .028][i]!, long = [.78, .84, .74][i]!; c.place([(i - 1) * .02, y, .045], [0, 0, tilt]);
    c.surface(64, 26, (u, v, out) => {
      const a = u * PI * 2, b = v * PI, x = cos(b), yy = sin(b) * cos(a), z = sin(b) * sin(a), n = 9, k = (abs(x) ** 22 + abs(yy) ** n + abs(z) ** n) ** -(1 / n), end = long + .035 * noise(yy * 9, i * 7, Math.sign(x)) ;
      const px = clamp(x * k, -1, 1) * end, py = clamp(yy * k, -1, 1) * (.105 + .008 * sin(px * 6 + i)); out.set(px, py, clamp(z * k, -1, 1) * .024 + .012 * sin(px * 2.4 + i) - .004 * smoothstep(noise(px * 2 + i * 9, py * 44, 3), .62, .8));
    }, (_, __, p) => grain(i * 9)(0, 0, p), 'wood');
    for (const x of [-.045, .04]) c.ball([x, .03 - x, .034], [.017, .017, .009], rust, 'iron', 14);
  }
  c.place(); const wood = new T.Mesh(c.geometry(), material); wood.castShadow = wood.receiveShadow = true; root.name = 'Do not headbutt sign'; root.add(wood);
  let paint: T.MeshStandardMaterial | undefined, face: T.PlaneGeometry | undefined;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'); canvas.width = 1024; canvas.height = 480;
    if (pen) {
      const roll = dice(5); pen.fillStyle = '#7a1d14'; pen.textAlign = 'center'; pen.textBaseline = 'middle';
      ['PLEASE DO NOT', 'HEADBUTT THE', 'COCONUT TREE'].forEach((line, i) => { pen.font = '900 128px "Trebuchet MS", sans-serif'; const w = Math.min(1, 900 / pen.measureText(line).width); pen.save(); pen.translate(512 + (i - 1) * 12, 82 + i * 158); pen.rotate([-.035, .02, -.028][i]!); pen.scale(w, 1); pen.fillText(line, 0, 4); pen.restore(); });
      // Weather scratches the paint off along the grain.
      pen.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { pen.globalAlpha = .25 + .6 * roll(); pen.fillRect(roll() * 1024, roll() * 480, 10 + 60 * roll(), 1 + 2 * roll()); }
      const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; paint = new T.MeshStandardMaterial({ map, transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
      face = new T.PlaneGeometry(1.5, .72, 24, 6); const p = face.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setZ(i, .012 * sin(p.getX(i) * 2.4 + clamp(Math.round(1 - p.getY(i) / .235), 0, 2)));
      const words = new T.Mesh(face, paint); words.position.set(0, 1.255, .08); words.receiveShadow = true; root.add(words);
    }
  }
  return { root, dispose: () => { wood.geometry.dispose(); face?.dispose(); paint?.map?.dispose(); paint?.dispose(); root.removeFromParent(); } };
}
/** Sand that something very large has turned over: a low rim, a hollow, and three rakes on the way to the water (+Z). */
export function clawMarks(): T.BufferGeometry {
  const c = new Clay(), dry = ink(0xe2c48d), damp = ink(0xa37d4c);
  c.surface(72, 26, (u, v, out) => {
    const a = u * PI * 2, r = v * 1.05 * (1 + .12 * noise(cos(a) * 2, sin(a) * 2, 5)), rim = .13 * bell(v - .66, .17) - .05 * bell(v, .4), rake = max(...[-.3, 0, .3].map(o => bell(cos(a) * r - o - .06 * sin(sin(a) * r * 5), .065))) * smoothstep(sin(a), .1, .5);
    out.set(cos(a) * r, .075 * (1 - smoothstep(v, .88, 1)) + rim * (.8 + .5 * noise(cos(a) * 5, sin(a) * 5, v * 6)) - .075 * rake * smoothstep(v, .1, .4) * (1 - smoothstep(v, .8, 1)) - .06 * smoothstep(v, .9, 1), sin(a) * r * 1.2);
  }, (_, v, p) => damp.clone().lerp(dry, clamp(p.y * 7 + .3 * noise(p.x * 9, 1, p.z * 9) + .5 * smoothstep(v, .8, 1), 0, 1)), 'sand');
  return c.geometry();
}
