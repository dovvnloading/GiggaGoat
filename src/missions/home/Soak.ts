import * as T from 'three';
import type { Vec3 } from '../../world/types';
import { glassMaterial } from '../finish';
import { Arms } from '../sets/Arms';
import type { Kit } from '../things/kit';

const { PI, sin, cos, min, max, hypot, exp, random } = Math, { lerp, damp, smoothstep, clamp } = T.MathUtils;
/** Metres in the tub's own space: how high the water stands, how wide it is, and where the top of the rim is. */
const LEVEL = .84, WIDE = 1.5, RIM = 1.02, BUBBLES = 90;
const WATER = `
  float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
  uniform float time, stir; uniform vec4 who;
  float tall(vec2 p){ float d = length(p - who.xy); return .009 * sin(p.x * 5. + time * 1.7) + .008 * sin(p.y * 6.3 - time * 1.3) + .03 * (n2(p * 4.5 + vec2(time * .7, -time * .5)) - .5) + .012 * (n2(p * 11. - time * 1.1) - .5)
    + (who.z * .012 + stir * .07) * sin(d * 15. - time * 8.) * exp(-d * 1.5); }`;

interface Bubble { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; age: number; life: number; kind: 0 | 1 | 2 }
interface Bather { root: T.Object3D; arms: Arms; bones: T.Object3D[]; was: T.Quaternion[]; set: T.Quaternion[]; home: T.Vector3; put: T.Vector3 }
export interface SoakFrame { time: number; dt: number; player: Vec3; goat?: T.Object3D; isRoman: boolean; night: boolean }

/** The hot tub, running: water that churns, bubbles that come up and pop, steam, a duck, and whoever has climbed in sitting back in it. */
export class Soak {
  readonly root = new T.Group();
  private readonly water: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; private readonly balls: T.InstancedMesh; private readonly bubbles: Bubble[] = []; private readonly duck: T.Mesh;
  private next = 0; private steam = 0; private day = 1; private inside = false; private entered = -99; private sat = 0; private still = 0; private turn = 0; private drift = 0; private bather?: Bather;
  private readonly me = new T.Vector3(); private readonly last = new T.Vector3(); private readonly a = new T.Vector3(); private readonly b = new T.Vector3(); private readonly c = new T.Vector3(); private readonly q = new T.Quaternion(); private readonly r = new T.Quaternion(); private readonly pose = new T.Object3D();
  constructor(private readonly kit: Kit, duck: T.BufferGeometry) {
    this.root.name = 'soak'; const g = new T.RingGeometry(.001, WIDE, 96, 30).rotateX(-PI / 2);
    this.water = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, stir: { value: 0 }, who: { value: new T.Vector4() }, day: { value: 1 } },
      vertexShader: WATER + 'varying vec2 vP; varying vec3 vE; void main(){ vP = position.xz; vec4 w = modelMatrix * vec4(position.x, position.y + tall(vP), position.z, 1.); vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: WATER + `uniform float day; varying vec2 vP; varying vec3 vE;
        // Distance to the walls between cells: the skin between one bubble of foam and the next.
        vec2 cells(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), o = g + vec2(h1(i + g), h1(i + g + 7.7)) - f; float d = dot(o, o); if (d < a) { b = a; a = d; } else b = min(b, d); } return vec2(sqrt(a), sqrt(b)); }
        void main(){
          float e = .02, h = tall(vP), r = length(vP), d = length(vP - who.xy); vec3 n = normalize(vec3(h - tall(vP + vec2(e, 0.)), e, h - tall(vP + vec2(0., e)))), eye = normalize(vE);
          // The bench below, bent by the surface, with light playing over it.
          vec2 low = vP + n.xz * .35; float bench = smoothstep(1.02, 1.1, length(low)), net = pow(1. - abs(2. * n2(low * 5. + time * .35) - 1.), 6.) + pow(1. - abs(2. * n2(low * 7. - time * .3 + 9.) - 1.), 7.);
          vec3 c = mix(vec3(.012, .19, .25), vec3(.05, .36, .4), bench) + vec3(.1, .24, .22) * net * .45;
          float face = max(dot(n, eye), 0.), rim = .03 + .75 * pow(1. - face, 4.); vec3 back = reflect(-eye, n); c = mix(c, mix(vec3(.5, .72, .86), vec3(.2, .46, .8), max(back.y, 0.)), rim);
          c += vec3(1., .95, .85) * pow(max(dot(back, normalize(vec3(-.4, .8, -.35))), 0.), 160.) * 1.3;
          // Foam: turning rafts of it, a line round the edge, a collar round whoever is in, and a boil over each of the four jets.
          float spin = time * .16 * (1.3 - r * .5); mat2 m = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)); vec2 w = m * vP; float jets = 0.; for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708 + .6; jets += 1. - smoothstep(.0, .4 + .06 * sin(time * 3. + a), length(vP - 1.02 * vec2(cos(a), sin(a)))); }
          float foam = smoothstep(.52, .95, n2(w * 2.6) * .62 + n2(w * 6.5 + time * .12) * .38 + .32 * jets + .42 * smoothstep(1.3, 1.5, r) + who.z * .4 * (1. - smoothstep(.34, .62, abs(d - .12))) + stir * .2);
          vec2 q = cells(w * 30. + .7 * vec2(n2(w * 17. + time * .5), n2(w * 17. + 5.))), Q = cells(w * 13. + .7 * vec2(n2(w * 9.), n2(w * 9. + 8.)) + 3.); float skin = 1. - smoothstep(.02, .34, q.y - q.x), big = 1. - smoothstep(.0, .24, Q.y - Q.x), wet = .5 + .32 * skin + .2 * big + .25 * smoothstep(.35, .0, q.x) * n2(w * 26.);
          // Thin foam is only a lace of bubble skins with the water showing between; thick foam is white and has some depth to it.
          float body = clamp(foam * foam * .85 + foam * (skin * .75 + big * .55), 0., 1.), lump = n2(w * 7. + 4.) - n2(w * 7. + vec2(4.12, 3.9)); c = mix(c, vec3(.74, .87, .92) * (.62 + .2 * wet + .5 * lump) + .16 * skin, body * .95);
          gl_FragColor = vec4(c * mix(vec3(.13, .17, .28), vec3(1.), day), mix(.8, .97, max(body, rim)));
          #include <colorspace_fragment>
        }` }));
    this.water.position.y = LEVEL; this.water.renderOrder = 1; this.water.name = 'tub water';
    this.balls = new T.InstancedMesh(new T.SphereGeometry(1, 20, 14), glassMaterial(0xf2fdff, .16), BUBBLES); this.balls.frustumCulled = false; this.balls.renderOrder = 2; this.balls.name = 'tub bubbles'; this.balls.count = 0;
    this.duck = new T.Mesh(duck, kit.paint); this.duck.castShadow = this.duck.receiveShadow = true; this.duck.name = 'tub duck'; this.root.add(this.water, this.balls, this.duck);
  }
  /** Seconds since somebody last climbed in. */
  private since(time: number): number { return time - this.entered; }

  update({ time, dt, player, goat, isRoman, night }: SoakFrame): void {
    const { root, me, water } = this; root.updateWorldMatrix(true, false); const was = this.last.copy(me); root.worldToLocal(me.set(player.x, player.y, player.z)); const r = hypot(me.x, me.z), within = r < 1.42 && me.y < .75 && me.y > -.3;
    if (within && !this.inside) { this.entered = time; this.still = 0; this.throwWater(); } this.inside = within; const since = this.since(time), moved = hypot(me.x - was.x, me.z - was.z) / max(dt, .001);
    this.still = within && moved < .25 ? this.still + dt : 0; this.sat = damp(this.sat, within && this.still > .35 ? 1 : 0, within ? 3.2 : 9, dt); if (!within && this.sat < .02) this.sat = 0; this.day = damp(this.day, night ? 0 : 1, 1.2, dt);
    const u = water.material.uniforms, stir = exp(-1.3 * max(0, since)) * (within || since < 4 ? 1 : 0); u['time']!.value = time % 1000; u['stir']!.value = stir; u['day']!.value = this.day; water.position.y = damp(water.position.y, LEVEL + (within ? .03 : 0), 3, dt);
    if (this.sat > 0 && goat) this.recline(goat, isRoman, time); else this.settle(); const middle = this.b; if (this.sat > 0 && this.bather) root.worldToLocal(this.bather.arms.mouth(middle)); else middle.copy(me);
    const w = u['who']!.value as T.Vector4; w.set(lerp(me.x, middle.x, this.sat), lerp(me.z, middle.z, this.sat), damp(w.z, within ? 1 : 0, 4, dt), 0);
    this.float(time, dt, since, stir, within); this.fizz(dt, stir); if ((this.steam -= dt) < 0) { this.steam = .16; const a = random() * PI * 2, d = 1.25 * Math.sqrt(random()); this.kit.puff(root, cos(a) * d, LEVEL + .08, sin(a) * d, .16 + .1 * sin(time * .4), .34 + .16 * random(), .1 * cos(time * .3), { size: .34 + .2 * random(), grow: 3, life: 2.4 + random(), alpha: night ? .1 : .17, colour: night ? 0x7f8ca8 : 0xffffff, drag: .25 }); }
  }
  /** The duck goes round the far side from whoever is in, bobbing, and all but capsizes when they arrive. */
  private float(time: number, dt: number, since: number, stir: number, within: boolean): void {
    this.drift += dt * (.2 + 1.6 * stir); let a = this.drift; if (within) { const away = Math.atan2(-this.me.z, -this.me.x) + .75 * sin(time * .32), gap = Math.atan2(sin(away - a), cos(away - a)); this.drift += gap * min(1, dt * 1.1); a = this.drift; }
    this.turn += dt * (.3 + 2.2 * stir); const d = 1.02 + .12 * sin(time * .5), rock = since < 4 ? exp(-1.15 * since) : 0, duck = this.duck;
    duck.position.set(cos(a) * d, this.water.position.y - .045 + .014 * sin(time * 2.7) + .13 * rock * sin(since * 7.5), sin(a) * d); duck.rotation.set(.07 * sin(time * 2.1) + .75 * rock * sin(since * 7.5 + .6), -this.turn, .08 * sin(time * 1.7) + .55 * rock * sin(since * 6.1), 'YXZ');
  }
  private throwWater(): void {
    for (let i = 0; i < 34; i++) { const a = random() * PI * 2, p = .6 + random(); this.add({ x: this.me.x + cos(a) * .3, y: LEVEL, z: this.me.z + sin(a) * .3, vx: cos(a) * p, vy: 1.7 + 2.1 * random(), vz: sin(a) * p, r: .014 + .024 * random(), age: 0, life: 1.4, kind: 2 }); }
    for (let i = 0; i < 9; i++) { const a = i * .7; this.kit.puff(this.root, this.me.x + cos(a) * .3, LEVEL + .1, this.me.z + sin(a) * .3, cos(a) * .7, 1.1 + .5 * random(), sin(a) * .7, { size: .25, grow: 2.4, life: .7, alpha: .4, colour: 0xeefbff, drag: 2.4 }); }
  }
  private add(b: Bubble): void { if (this.bubbles.length < BUBBLES) this.bubbles.push(b); }
  /** Bubbles rise from the jets, sit on top as domes, swell, and go pop in a few drops. */
  private fizz(dt: number, stir: number): void {
    if ((this.next -= dt) < 0) { this.next = lerp(.055, .02, stir); const j = random() < .65, a = j ? (Math.floor(random() * 4) * PI / 2 + .6 + (random() - .5) * .5) : random() * PI * 2, d = j ? 1.02 + (random() - .5) * .4 : 1.35 * Math.sqrt(random()); if (this.bubbles.length < BUBBLES - 24) this.add({ x: cos(a) * d, y: .35, z: sin(a) * d, vx: (random() - .5) * .12, vy: .75 + .4 * random(), vz: (random() - .5) * .12, r: .014 + .04 * random() ** 2.2, age: 0, life: .5 + 1.1 * random(), kind: 0 }); }
    const { bubbles, pose, balls } = this, top = this.water.position.y; let n = 0;
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i]!; b.age += dt; let s = b.r, flat = 1;
      if (b.kind === 0) { b.y += b.vy * dt; b.x += (b.vx + .12 * sin(b.age * 14 + i)) * dt; b.z += b.vz * dt; s *= .7; if (b.y >= top) { b.kind = 1; b.age = 0; b.y = top; } }
      else if (b.kind === 1) { b.x += b.vx * dt; b.z += b.vz * dt; b.y = top; const t = b.age / b.life; s *= .85 + .5 * smoothstep(t, 0, .4) + .25 * smoothstep(t, .85, 1); flat = .8; if (t >= 1) { for (let d = 0; d < 3 && b.r > .025; d++) { const a = d * 2.1 + i; this.add({ x: b.x, y: top + b.r, z: b.z, vx: cos(a) * .35, vy: .8 + .5 * random(), vz: sin(a) * .35, r: .005 + .1 * b.r, age: 0, life: .5, kind: 2 }); } bubbles.splice(i, 1); continue; } }
      else { b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.age > b.life || (b.vy < 0 && b.y < (hypot(b.x, b.z) < WIDE ? top : .02))) { bubbles.splice(i, 1); continue; } }
      if (n < BUBBLES) { pose.position.set(b.x, b.y, b.z); pose.scale.set(s, s * flat, s); pose.updateMatrix(); balls.setMatrixAt(n++, pose.matrix); }
    }
    balls.count = n; balls.instanceMatrix.needsUpdate = true;
  }

  // Sitting back.
  private hold(goat: T.Object3D): Bather {
    if (this.bather?.root === goat) return this.bather; this.settle(); const found = new Map<string, T.Object3D>(); goat.traverse(o => { if (o instanceof T.Bone && !found.has(o.name)) found.set(o.name, o); });
    const bones = [goat, ...['Hips', 'Spine', 'Neck', 'ThighL', 'KneeL', 'ThighR', 'KneeR', 'ArmL', 'ElbowL', 'WristL', 'ArmR', 'ElbowR', 'WristR'].flatMap(n => found.get(n) ?? [])];
    return this.bather = { root: goat, arms: new Arms(goat, -1), bones, was: bones.map(b => b.quaternion.clone()), set: bones.map(() => new T.Quaternion(9, 9, 9, 9)), home: goat.position.clone(), put: new T.Vector3(NaN, 0, 0) };
  }
  /** Gives back whatever was changed, unless an animation has already written over it. */
  private settle(): void { const h = this.bather; if (!h) return; h.bones.forEach((b, i) => { if (b.quaternion.equals(h.set[i]!)) b.quaternion.copy(h.was[i]!); }); if (h.root.position.equals(h.put)) h.root.position.copy(h.home); this.bather = undefined; }
  private lean(bone: T.Object3D | undefined, right: T.Vector3, by: number): void { if (!bone) return; this.q.setFromAxisAngle(right, by); bone.parent!.getWorldQuaternion(this.r); bone.quaternion.premultiply(this.r).premultiply(this.q).premultiply(this.r.invert()); bone.updateWorldMatrix(false, true); }
  private aim(bone: T.Object3D | undefined, child: T.Object3D | undefined, way: T.Vector3): void { if (!bone || !child) return; const from = bone.getWorldPosition(new T.Vector3()), to = child.getWorldPosition(this.c).sub(from).normalize(); this.q.setFromUnitVectors(to, way.normalize()); bone.parent!.getWorldQuaternion(this.r); bone.quaternion.premultiply(this.r).premultiply(this.q).premultiply(this.r.invert()); bone.updateWorldMatrix(false, true); }
  private recline(goat: T.Object3D, roman: boolean, time: number): void {
    const h = this.hold(goat), amount = this.sat * this.sat * (3 - 2 * this.sat), tub = this.root, k = tub.getWorldScale(this.a).x;
    h.bones.forEach((b, i) => { if (b.quaternion.equals(h.set[i]!)) b.quaternion.copy(h.was[i]!); else h.was[i]!.copy(b.quaternion); }); if (goat.position.equals(h.put)) goat.position.copy(h.home); else h.home.copy(goat.position); goat.updateWorldMatrix(true, true);
    const turn = goat.getWorldQuaternion(new T.Quaternion()), ahead = new T.Vector3(0, 0, -1).applyQuaternion(turn).setY(0).normalize(), right = new T.Vector3(-ahead.z, 0, ahead.x), size = goat.getWorldScale(this.a).x, seat = tub.getWorldPosition(new T.Vector3()), breath = sin(time * 1.6) * .012;
    const find = (n: string): T.Object3D | undefined => h.bones.find(b => b.name === n), hips = find('Hips');
    if (roman && hips) {
      this.lean(hips, right, .36); this.lean(find('Spine'), right, .1 + breath); this.lean(find('Neck'), right, -.2 + .05 * sin(time * .5));
      for (const s of [-1, 1]) { const n = s < 0 ? 'L' : 'R', knee = find('Knee' + n), ankle = knee?.children.find(o => o.name === 'Ankle' + n); this.aim(find('Thigh' + n), knee, this.b.copy(ahead).multiplyScalar(.95).addScaledVector(right, s * .3).setY(.16)); this.aim(knee, ankle, this.b.copy(ahead).multiplyScalar(.45).addScaledVector(right, s * .05).setY(-1)); }
      const at = hips.getWorldPosition(this.b), wx = seat.x - ahead.x * .98 * k, wy = seat.y + (.44 + .012 * sin(time * 1.1)) * k, wz = seat.z - ahead.z * .98 * k; goat.position.x += (wx - at.x) * amount; goat.position.y += (wy - at.y) * amount; goat.position.z += (wz - at.z) * amount; goat.updateWorldMatrix(true, true);
      for (const s of [-1, 1]) { const a = .37; this.b.set(seat.x, seat.y + (RIM + .05) * k, seat.z).addScaledVector(ahead, -cos(a) * 1.6 * k).addScaledVector(right, s * sin(a) * 1.6 * k); h.arms.reach(s, this.b, 1, { out: 2.5 }); }
    } else {
      this.lean(goat, right, .34 + breath); goat.position.x = lerp(goat.position.x, seat.x - ahead.x * .62 * k, amount); goat.position.z = lerp(goat.position.z, seat.z - ahead.z * .62 * k, amount); goat.position.y = lerp(goat.position.y, seat.y + (LEVEL + .012 * sin(time * 1.1)) * k - .8 * size, amount);
    }
    h.bones.forEach((b, i) => { if (amount < 1) b.quaternion.slerpQuaternions(h.was[i]!, b.quaternion.clone(), clamp(amount, 0, 1)); h.set[i]!.copy(b.quaternion); }); h.put.copy(goat.position); goat.updateWorldMatrix(true, true);
  }
  dispose(): void { this.settle(); this.water.geometry.dispose(); this.water.material.dispose(); this.balls.geometry.dispose(); (this.balls.material as T.Material).dispose(); this.balls.dispose(); this.duck.geometry.dispose(); this.root.removeFromParent(); }
}
