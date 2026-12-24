import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { loadSkinnedAsset } from '../test-utils/load-skinned-asset';
import { PersonMotion, type Mood } from './people-motion';

const people = ['beth', 'erin', 'matt', 'max', 'noni', 'sailor', 'skyler'];
/** Boxes round things made of glass, metal and wood, in the rest pose, standing one unit tall. */
const HARD: Record<string, [name: string, from: [number, number, number], to: [number, number, number]][]> = {
  matt: [['test tubes', [.072, .545, .008], [.132, .640, .086]], ['round flask', [-.100, .440, .066], [-.048, .528, .115]], ['bottles', [-.164, .430, -.008], [-.103, .580, .072]],
    ['pocket watch', [.064, .475, .035], [.098, .540, .105]], ['goggles', [-.048, .752, .045], [.048, .802, .12]]],
  erin: [['rolling pin', [-.122, .515, .01], [-.088, .610, .05]], ['whisk', [.05, .515, .016], [.118, .575, .07]]],
  max: [['left clip', [.102, .638, .03], [.132, .688, .15]], ['right clip', [-.132, .638, .03], [-.102, .688, .15]]],
  noni: [['belt buckle', [-.01, .527, .03], [.024, .562, .15]]], sailor: [['belt buckle', [-.01, .547, .03], [.016, .586, .15]]],
};
/** Long coats and padding may pull a little further than fitted clothes, in body heights. */
const LOOSE: Record<string, number> = { max: .075, matt: .075, beth: .05, noni: .065, sailor: .065 };
const calm: Mood = { time: 0, heading: 0, moved: 0, walk: 0, near: false, talking: false, work: false, greetedAt: -Infinity };
const moods: [string, (t: number) => Partial<Mood>][] = [
  ['waving', () => ({ near: true, greetedAt: 100 })], ['talking', () => ({ talking: true, near: true, toward: { yaw: .6, pitch: .4 } })],
  ['busy', () => ({ work: true })], ['idle', () => ({})], ['walking', () => ({ walk: 1, moved: .36 / 60 })], ['turning', t => ({ heading: Math.min(2.4, t * 3) })],
];

describe.each(people)('%s', id => {
  it('moves without bending anything hard, tearing the clothes or lifting off the ground', async () => {
    const { scene } = await loadSkinnedAsset('assets/islanders/' + id + '.glb'), mesh = scene.getObjectByName('street') as THREE.SkinnedMesh;
    const at = mesh.geometry.attributes.position!, index = mesh.geometry.getIndex()!, rest = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i));
    const used = [...new Set(Array.from(index.array))], hard = (HARD[id] ?? []).map(([name, from, to]) => { const box = new THREE.Box3(new THREE.Vector3(...from), new THREE.Vector3(...to)), inside = used.filter(i => box.containsPoint(rest[i]!)); return { name, inside }; });
    for (const { name, inside } of hard) expect(inside.length, name).toBeGreaterThan(12);
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    for (const [mood, ask] of moods) {
      mesh.skeleton.pose(); const motion = PersonMotion.of(id, scene)!; expect(motion).toBeDefined();
      for (let frame = 0; frame <= 300; frame++) {
        const t = frame / 60; motion.update({ ...calm, ...ask(t), time: 100 + t }); if (frame % 25 !== 10) continue; scene.updateMatrixWorld(true);
        for (const { name, inside } of hard) for (let i = 1; i < inside.length; i += 3) {
          // Any two points of a solid thing stay exactly as far apart as they were made.
          const a = inside[0]!, b = inside[i]!; mesh.getVertexPosition(a, p); mesh.getVertexPosition(b, q); expect(Math.abs(p.distanceTo(q) - rest[a]!.distanceTo(rest[b]!)), `${name} while ${mood} at ${t.toFixed(2)} s`).toBeLessThan(.0012);
        }
        let low = Infinity, stretch = 0; const posed = new Map<number, THREE.Vector3>(); for (const i of used) { const v = mesh.getVertexPosition(i, new THREE.Vector3()); posed.set(i, v); low = Math.min(low, v.y); }
        for (let i = 0; i < index.count; i += 3) for (let e = 0; e < 3; e++) { const a = index.getX(i + e), b = index.getX(i + (e + 1) % 3); stretch = Math.max(stretch, posed.get(a)!.distanceTo(posed.get(b)!) - 1.7 * rest[a]!.distanceTo(rest[b]!)); }
        const when = `${mood} at ${t.toFixed(2)} s`; expect(low, 'soles, ' + when).toBeGreaterThan(-.02); expect(low, 'soles, ' + when).toBeLessThan(.012); expect(stretch, 'stretched cloth, ' + when).toBeLessThan(LOOSE[id] ?? .045);
      }
    }
  }, 60000);
  it('keeps a planted foot where it was put down', async () => {
    const { scene } = await loadSkinnedAsset('assets/islanders/' + id + '.glb'), motion = PersonMotion.of(id, scene)!, ball = scene.getObjectByName('toeL')!, at = new THREE.Vector3(), before = new THREE.Vector3();
    let planted = 0, worst = 0;
    for (let frame = 0; frame < 360; frame++) {
      motion.update({ ...calm, time: 100 + frame / 60, walk: 1, moved: .36 / 60 }); scene.updateMatrixWorld(true); ball.getWorldPosition(at); at.z += frame * .36 / 60;
      if (frame > 120 && at.y < .0183 && before.y < .0183 && at.y - before.y < .001) { planted++; worst = Math.max(worst, Math.abs(at.z - before.z)); }
      before.copy(at);
    }
    expect(planted).toBeGreaterThan(60); expect(worst).toBeLessThan(.0025);
  });
});
