import * as T from 'three';
import type { Vec3 } from '../../world/types';
import { bell, type Clay } from '../Clay';
import type { Thing } from '../Missions';
import { PI, TAU, cos, damp, floor as whole, hypot, ink, max, min, mix, roll, sin, smoothstep } from '../things/kit';
import { Beam } from './Beam';
import { Halos } from './Halos';
import type { MakeSet, SetFrame } from './set';

const WARM = ink(0xffa94a), GAP = 1.9, JARS = 90;
/** An old jam jar with a wire handle, half full of sand. */
function jar(c: Clay): void {
  const sand = ink(0xcbb083), wire = ink(0x4a4640);
  c.turned([[0, .004], [.062, .004], [.07, .012], [.07, .05], [.066, .056], [0, .06]], sand, 'sand', 16, 2); c.turned([[.05, .145], [.056, .15], [.056, .165], [.05, .17]], wire, 'iron', 16, 1);
  c.cord([[-.054, .158, 0], [-.05, .23, 0], [0, .265, 0], [.05, .23, 0], [.054, .158, 0]], .0035, wire, 'iron', { rings: 16, sides: 5 }); c.turned([[0, .056], [.022, .056], [.022, .09], [.016, .094], [0, .092]], (_, __, p) => mix(ink(0x9a5a2c), ink(0xffd9a0), smoothstep(p.y, .056, .094)), 'glow', 12, 2);
}
const glass = (c: Clay): void => { c.turned([[.05, 0], [.072, .008], [.075, .03], [.075, .11], [.068, .13], [.054, .143], [.054, .165]], ink(0xffffff), 'gloss', 18, 3); };
const flame = (c: Clay): void => { c.surface(12, 10, (u, v, out) => { const a = u * TAU, r = .013 * sin(v ** .62 * PI) ** 1.1; out.set(cos(a) * r, .092 + v * .052, sin(a) * r); }, (_, v) => mix(ink(0xffa02e), ink(0xfff3c0), bell(v - .4, .25)), 'glow'); };

interface Path { spots: Array<{ x: number; y: number; z: number; at: number; seed: number }>; strip: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>; long: number; age: number }
/** Candles in jam jars light up between one lit lantern and the next, and the ground warms with them. When all six burn, the old lighthouse swings its beam over. */
export const make: MakeSet = tools => {
  const { game, kit, k, floor, sound, job, where } = tools, root = new T.Group(), lit: Thing[] = [], seen = new Set<Thing>(), paths: Path[] = [], halos = new Halos(JARS), pose = new T.Object3D(); root.name = 'headland lights'; root.add(halos.points);
  const many = (name: string, build: (c: Clay) => void, material?: T.Material): T.InstancedMesh => { const m = new T.InstancedMesh(kit.shape(name, build), material ?? kit.paint, JARS); m.count = 0; m.frustumCulled = false; root.add(m); return m; };
  const probe = kit.glass('path jar glass', 0xeaf6f0, .08, glass), jars = many('path jar', jar), panes = many('path jar glass', glass, probe.material as T.Material), flames = many('path jar flame', flame); panes.renderOrder = 2;
  let beam: Beam | undefined, lamp: Vec3 | undefined, asked = false, swing = 0, turn = 0, shine = 0, power = 1, middle = { x: 0, y: 0, z: 0 };
  const lay = (a: Vec3, b: Vec3): void => {
    const dx = b.x - a.x, dz = b.z - a.z, long = hypot(dx, dz) / k; if (long < 2) return; const steps = max(4, Math.round(long / .55)), sx = -dz / (long * k), sz = dx / (long * k), bend = min(1.6, long * .09) * (paths.length % 2 ? 1 : -1), at = (t: number): { x: number; z: number } => { const off = sin(t * PI) * bend + .25 * sin(t * TAU * 1.5); return { x: a.x + dx * t + sx * off * k, z: a.z + dz * t + sz * off * k }; };
    const p: number[] = [], c: number[] = [], index: number[] = [], wide = 1.25; let near = a.y;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, q = at(t), end = min(1, min(t, 1 - t) * steps / 3); let ground = floor(q.x, q.z, near); const open = ground !== undefined; ground ??= a.y + (b.y - a.y) * t; near = ground;
      for (let j = 0; j < 7; j++) { const s = j / 3 - 1, x = q.x + sx * s * wide * k, z = q.z + sz * s * wide * k, y = (open ? floor(x, z, ground) : undefined) ?? ground, light = open ? (1 - s * s) ** 1.6 * smoothstep(end, 0, 1) : 0; p.push(x, y + .045 * k, z); c.push(light, light, light); }
      if (i < steps) for (let j = 0; j < 6; j++) { const o = i * 7 + j; index.push(o, o + 1, o + 7, o + 1, o + 8, o + 7); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(index);
    const strip = new T.Mesh(g, new T.MeshBasicMaterial({ color: WARM, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 })); strip.frustumCulled = false; root.add(strip);
    const count = max(2, whole(long / GAP)), spots: Path['spots'] = []; near = a.y;
    for (let i = 1; i < count; i++) { const t = i / count, q = at(t), side = (i % 2 ? 1 : -1) * (.7 + .2 * roll(i + paths.length * 9)) * k, x = q.x + sx * side, z = q.z + sz * side, y = floor(x, z, near); if (y === undefined) continue; near = y; spots.push({ x, y, z, at: t, seed: roll(i * 3 + paths.length) }); }
    paths.push({ spots, strip, long, age: 0 });
  };
  /** The real lamp at the top of the island's own lighthouse, if it has one. */
  const find = (): void => {
    asked = true; let top: T.Object3D = root; while (top.parent) top = top.parent; const old = top.getObjectByName('lighthouse-offshore-beacon-beam');
    if (old) { const p = old.getWorldPosition(new T.Vector3()); lamp = { x: p.x, y: p.y, z: p.z }; } else { const tower = game.island.props.find(p => p.kind === 'lighthouse'); if (tower) lamp = { x: tower.transform.position.x, y: tower.transform.position.y + tower.size.y * .46, z: tower.transform.position.z }; }
    if (!lamp) return; for (const { position } of lit) { middle.x += position.x / lit.length; middle.y += position.y / lit.length; middle.z += position.z / lit.length; }
    beam = new Beam(120 * k, .7 * k, 9 * k); root.add(beam.mesh); turn = Math.atan2(middle.x - lamp.x, -(middle.z - lamp.z)) - PI * 1.15; sound('wonder-oracle', lamp, 1);
  };
  return { root, update(f: SetFrame): boolean {
    const { time, dt } = f; if (f.over > 0) power = 1 - smoothstep(f.over, .5, 2.6);
    for (const t of f.step?.things ?? []) if (t.model === 'lantern') seen.add(t);
    for (const t of seen) if (t.state === 'done' && !lit.includes(t)) { const near = [...lit].sort((a, b) => hypot(a.position.x - t.position.x, a.position.z - t.position.z) - hypot(b.position.x - t.position.x, b.position.z - t.position.z))[0]; if (near) lay(near.position, t.position); lit.push(t); }
    if (f.ready && !asked) { const from = job.giver && where(job.giver), near = from && [...lit].sort((a, b) => hypot(a.position.x - from.x, a.position.z - from.z) - hypot(b.position.x - from.x, b.position.z - from.z))[0]; if (from && near) lay(near.position, from); find(); }
    // The beam comes round from the sea, sweeps the whole headland, then keeps slow watch over it.
    let sweep = -99; if (beam && lamp) {
      swing += dt; const want = Math.atan2(middle.x - lamp.x, -(middle.z - lamp.z)), out = hypot(middle.x - lamp.x, middle.z - lamp.z), dip = Math.atan2(max(2 * k, lamp.y - middle.y - 2 * k), max(30 * k, out * 1.1));
      if (f.reducedMotion) turn = want; else if (swing < 6) turn = want - PI * 1.15 + (PI * 1.15 + .9) * smoothstep(swing, .4, 6); else turn = want + .9 * cos((swing - 6) * .42);
      shine = damp(shine, power, 1.6, dt); beam.aim(lamp, turn, dip, shine * (f.night ? .42 : .2), time); sweep = turn;
    }
    let n = 0; for (const path of paths) {
      path.age += dt; const reach = path.age / (.5 + path.long * .07); path.strip.geometry.setDrawRange(0, whole(min(1, reach) * path.strip.geometry.index!.count / 36) * 36); path.strip.material.opacity = power * (f.night ? .36 : .16) * smoothstep(path.age, 0, 1);
      for (const s of path.spots) {
        if (n >= JARS) break; const born = smoothstep(reach, s.at, s.at + .12) * power; if (born < .01) continue; const passed = lamp && sweep > -90 ? max(0, cos(Math.atan2(s.x - lamp.x, -(s.z - lamp.z)) - sweep)) ** 60 * shine : 0;
        pose.position.set(s.x, s.y, s.z); pose.rotation.set(0, s.seed * TAU, 0); pose.scale.setScalar(1.5 * k * (.9 + .25 * s.seed) * born); pose.updateMatrix(); jars.setMatrixAt(n, pose.matrix); panes.setMatrixAt(n, pose.matrix);
        const lick = f.reducedMotion ? 1 : 1 + .16 * sin(time * 15 + s.seed * 40); pose.scale.y *= lick; pose.updateMatrix(); flames.setMatrixAt(n, pose.matrix); halos.set(n, s.x, s.y + .17 * k, s.z, (.9 + .5 * passed) * k, WARM, born * ((f.night ? .5 : .15) * (.85 + .15 * lick) + .3 * passed)); n++;
      }
    }
    for (let i = n; i < jars.count; i++) halos.set(i, 0, 0, 0, 0, WARM, 0);
    for (const m of [jars, panes, flames]) { m.count = n; m.instanceMatrix.needsUpdate = true; } return f.over < 2.8;
  }, dispose(): void { halos.dispose(); beam?.dispose(); for (const m of [jars, panes, flames]) m.dispose(); for (const { strip } of paths) { strip.geometry.dispose(); strip.material.dispose(); } } };
};
