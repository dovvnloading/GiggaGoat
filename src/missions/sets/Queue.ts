import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { AmbientResidentState } from '../../world/ambient-life';
import { RESIDENT_MODELS, createResidentRig } from '../../world/visual-ambient-life';
import { publicAssetUrl } from '../../world/public-assets';
import type { Vec3 } from '../../world/types';

const { max, min, sin, cos, atan2 } = Math, WHO = ['bea', 'otis', 'fern', 'kit'] as const, GAP = 1.05;
interface Waiting { rig: ReturnType<typeof createResidentRig>; state: AmbientResidentState; at: number; to: number; wait: number; cheer: number }

/** Real passengers in a line. Whenever a place comes free they shuffle up, one after another, the way queues do. */
export class Queue {
  readonly root = new T.Group();
  private readonly people: Waiting[] = []; private readonly assets: GLTF[] = []; private gone = false; private moved = 0;
  /** The line starts at `head` and runs back towards `yaw`. `step` is how far it moves for each free place. */
  constructor(private readonly head: Vec3, private readonly yaw: number, private readonly k: number, private readonly step: number, private readonly places: number, private readonly floor: (x: number, z: number, near: number) => number | undefined) {
    this.root.name = 'passengers'; WHO.forEach((who, i) => { void this.board(who, i); });
  }
  private async board(who: typeof WHO[number], i: number): Promise<void> {
    try {
      const asset = await new GLTFLoader().loadAsync(publicAssetUrl(RESIDENT_MODELS[who])); if (this.gone) { shred(asset); return; } this.assets.push(asset); const at = i * GAP + (this.places - this.moved) * this.step;
      const state: AmbientResidentState = { id: 'passenger-' + who, role: 'walker', model: who, position: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 0, distanceTravelled: i * .3, activity: 'idle', phase: (i * .37 + .1) % 1, reactionUntil: 0, height: (1.58 + .09 * ((i * 7) % 4)) * this.k, radius: .4 * this.k };
      const rig = createResidentRig(asset, state); rig.root.traverse(o => { if (o instanceof T.Mesh) o.castShadow = o.name === 'close'; }); this.root.add(rig.root); this.people.push({ rig, state, at, to: at, wait: 0, cheer: 0 });
    } catch (error) { console.warn('passenger', who, error); }
  }
  /** So many places are free now. */
  free(count: number): void { if (count === this.moved) return; const more = count - this.moved; this.moved = count; for (const p of this.people) { const i = WHO.indexOf(p.state.model as typeof WHO[number]); p.to = i * GAP + (this.places - count) * this.step; p.wait = max(p.wait, .25 + i * .24); if (more > 0 && (i + count) % 3 === 0) p.cheer = 1.5; } }
  /** Everybody cheers, once. */
  cheer(): void { for (const p of this.people) p.cheer = 2.6 + p.state.phase; }
  /** Off they go, past the head of the line. */
  leave(far: number): void { for (const p of this.people) { p.to = p.at - far; p.cheer = 0; p.wait = .2 * WHO.indexOf(p.state.model as typeof WHO[number]); } }
  update(time: number, dt: number, size: number): void {
    const { k, head, yaw } = this, x = sin(yaw), z = -cos(yaw), side = (p: Waiting): number => .12 * sin(p.state.phase * 40);
    for (const p of this.people) {
      const s = p.state; p.wait -= dt; p.cheer -= dt; const gap = p.at - p.to, go = p.wait <= 0 && gap > .01 ? min(gap / dt, (gap > 2 ? 1.3 : .85) * min(1, gap * 3 + .25)) : 0; p.at -= go * dt;
      s.speed = go * k; s.distanceTravelled += go * dt * k; s.activity = go > .05 ? 'walk' : p.cheer > 0 ? 'wave' : (time * .13 + s.phase * 3) % 1 > .82 ? 'startle' : 'idle';
      const wx = head.x + (x * p.at - z * side(p)) * k, wz = head.z + (z * p.at + x * side(p)) * k; s.position.y = this.floor(wx, wz, s.position.y || head.y) ?? (s.position.y || head.y); s.position.x = wx; s.position.z = wz; s.yaw = atan2(-x, -z) + (go > .05 ? 0 : .22 * sin(time * .5 + s.phase * 9)); p.rig.update(s, time); p.rig.root.scale.setScalar(max(.001, size));
    }
  }
  each(visit: (at: T.Vector3) => void): void { for (const p of this.people) visit(p.rig.root.position); }
  dispose(): void { this.gone = true; for (const p of this.people) { p.rig.dispose(); p.rig.root.removeFromParent(); } for (const a of this.assets) shred(a); this.people.length = this.assets.length = 0; }
}
function shred(asset: GLTF): void { asset.scene.traverse(o => { if (!(o instanceof T.Mesh)) return; (o.geometry as T.BufferGeometry).dispose(); for (const m of [o.material].flat() as T.Material[]) { for (const v of Object.values(m)) if (v instanceof T.Texture) v.dispose(); m.dispose(); } if (o instanceof T.SkinnedMesh) o.skeleton.dispose(); }); }
