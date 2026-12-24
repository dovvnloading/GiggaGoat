import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { Vec3 } from '../../world/types';
import { publicAssetUrl } from '../../world/public-assets';
import { PI, TAU, abs, cos, hypot, ink, min, roll, sin, smoothstep, type Kit } from '../things/kit';
import { Arm, type Held } from './Limb';
import { Puppet } from './Puppet';

const LOCALS = ['otis', 'bea', 'kit', 'fern', 'iko'] as const, HUES = [0xffc94a, 0xff6fb0, 0x6fe0ff, 0xb08cff, 0x7dffa8];
interface Fan { root: T.Group; puppet: Puppet; mixer: T.AnimationMixer; left?: Arm; right?: Arm; light?: Held; at: Vec3; seed: number; shy: T.Vector2; asset: GLTF }
/** Downtown locals who have come to watch. They bounce, wave their lights, and make room for the camera. */
export class Crowd {
  readonly root = new T.Group(); private readonly fans: Fan[] = []; private gone = false; private readonly v = new T.Vector3(); private readonly up = new T.Vector3(); private readonly out = new T.Vector3();
  constructor(kit: Kit, places: readonly Vec3[], tall: number) {
    this.root.name = 'crowd';
    places.slice(0, LOCALS.length).forEach((at, i) => { void new GLTFLoader().loadAsync(publicAssetUrl('assets/residents/' + LOCALS[i] + '.glb')).then(asset => { if (this.gone) { release(asset); return; } this.join(kit, asset, at, i, tall * (.88 + .2 * roll(i + 2))); }, () => undefined); });
  }
  private join(kit: Kit, asset: GLTF, at: Vec3, i: number, tall: number): void {
    const root = new T.Group(), body = asset.scene, box = new T.Box3().setFromObject(body, true), s = tall / Math.max(.1, box.max.y - box.min.y); body.scale.multiplyScalar(s); body.position.y -= box.min.y * s; const far = body.getObjectByName('close') && body.getObjectByName('street'); if (far) far.visible = false; body.traverse(o => { if (o instanceof T.Mesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } }); root.add(body); this.root.add(root);
    const mixer = new T.AnimationMixer(body), idle = asset.animations.find(a => a.name === 'idle'); if (idle) mixer.clipAction(idle).play(); mixer.setTime(i * .7);
    const puppet = new Puppet(root), left = Arm.of(puppet, 'left'), right = Arm.of(puppet, 'right'), light = right?.give(new T.Vector3(0, -.03, 0));
    light?.root.add(wand(kit, i)); this.fans.push({ root, puppet, mixer, left, right, light, at, seed: i * 1.7, shy: new T.Vector2(), asset });
  }
  /** `wild` 0 to 1: how loud they are. `bow` 0 to 1 bends them over. */
  update(dt: number, beat: number, show: number, wild: number, bow: number, player: Vec3, camera: T.Vector3, k: number, calm: boolean): void {
    for (const f of this.fans) {
      const { root, puppet: { pivot }, seed, at, shy } = f, here = smoothstep(show, .1 * roll(seed) + .1, .55 + .4 * roll(seed + 1)); root.visible = here > .01; if (!root.visible) continue; f.mixer.update(dt);
      // Step out of the line between the camera and the player.
      const dx = player.x - camera.x, dz = player.z - camera.z, l = hypot(dx, dz) || 1, ox = at.x - camera.x, oz = at.z - camera.z, along = (ox * dx + oz * dz) / l, off = (ox * dz - oz * dx) / l, block = along > -.4 * k && along < l - .5 * k ? Math.max(0, 1.05 * k - abs(off)) : 0, way = (off < 0 ? -1 : 1) * block; shy.x += (way * dz / l - shy.x) * min(1, dt * 4); shy.y += (-way * dx / l - shy.y) * min(1, dt * 4);
      const pace = calm ? .5 : 1, part = (beat * pace + (seed % 1) * .22) % 1, hop = abs(sin(part * PI)) * (.05 + .2 * wild) * k * (1 - bow), away = 1 - here; root.position.set(at.x + shy.x, at.y + hop, at.z + shy.y); root.scale.setScalar(.02 + .98 * smoothstep(here, 0, .5)); root.rotation.y = Math.atan2(player.x - root.position.x, player.z - root.position.z) + away * 2;
      pivot.rotation.x = .75 * bow; const squash = -.05 * (1 - abs(sin(part * PI))) * (.4 + wild); pivot.scale.set(1 - squash * .5, 1 + squash, 1 - squash * .5); pivot.rotation.z = .05 * sin(beat * PI + seed) * (1 - bow);
      const y = root.rotation.y, sx = cos(y), sz = -sin(y), fx = sin(y), fz = cos(y), wave = sin(beat * PI * (calm ? .5 : 1) + seed), high = .35 + .65 * wild; const aim = (arm: Arm | undefined, s: number, lift: number, swing: number): void => { if (!arm) return; const { up, out } = this; up.set(sx * (.35 * s + swing * .4) + fx * .5, -.7 + 1.7 * lift, sz * (.35 * s + swing * .4) + fz * .5).normalize(); out.set(sx * (.05 * s + swing * .7) + fx * .28, .3 + .7 * lift, sz * (.05 * s + swing * .7) + fz * .28).normalize(); arm.aim(up, out, 1 - .85 * bow); };
      // Their own right is −x when they look along +z.
      aim(f.right, -1, .55 + .45 * high, wave * .55); aim(f.left, 1, wild > .45 ? .5 + .5 * wild : .28 + .14 * wave, wild > .45 ? -wave * .5 : 0);
      if (f.light) { f.light.size = k * here; f.light.turn.setFromAxisAngle(this.v.set(fx, 0, fz), -wave * .4); }
    }
  }
  dispose(): void { this.gone = true; for (const f of this.fans) { f.left?.release(); f.right?.release(); f.light?.release(); f.mixer.stopAllAction(); release(f.asset); } this.fans.length = 0; this.root.removeFromParent(); }
}
/** A glowing star on a stick. */
function wand(kit: Kit, i: number): T.Group {
  const g = new T.Group(); kit.mesh('fan wand', c => c.turned([[0, -.07], [.014, -.07], [.016, -.06], [.015, .05], [.011, .06], [.008, .2]], (_, __, p) => p.y > .05 ? ink(0xe8e4f4) : ink(0x2a1c4e), 'plastic', 14), g);
  const star = kit.mesh('fan star ' + i, c => { const hue = ink(HUES[i % HUES.length]!); c.surface(40, 8, (u, v, p) => { const a = u * TAU, b = v * PI, r = .062 + .034 * cos(a * 5) + .006 * cos(a * 10); p.set(sin(a) * r * sin(b), .27 + cos(a) * r * sin(b), cos(b) * .026); }, (_, v) => hue.clone().lerp(ink(0xffffff), .3 * sin(v * PI)), 'glow'); }, g); star.castShadow = false; return g;
}
function release(asset: GLTF): void {
  asset.scene.traverse(o => { if (!(o instanceof T.Mesh)) return; if (o instanceof T.SkinnedMesh) o.skeleton.dispose(); (o.geometry as T.BufferGeometry).dispose(); for (const m of Array.isArray(o.material) ? o.material as T.Material[] : [o.material as T.Material]) { for (const t of Object.values(m)) if (t instanceof T.Texture) t.dispose(); m.dispose(); } });
}
