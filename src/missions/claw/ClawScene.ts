import * as T from 'three';
import type { Game } from '../../core/Game';
import type { Vec3 } from '../../world/types';
import type { MissionFrame, MissionSound } from '../MissionScene';
import type { MissionCue } from '../Missions';
import { MILK, milkBarrel, unwrapped, type MilkBarrel } from '../things/kitchen';
import type { Kit } from '../things/kit';
import { Heat } from './heat';
import { Limbs } from './Limbs';
import { milkAt } from './pier';

const { sin, cos, max, min, abs, hypot, random } = Math, { damp, smoothstep, clamp } = T.MathUtils, jitter = (by: number): number => (random() - .5) * 2 * by;
/** Where the hot bits of a face are, in the space of the head's mount: up, sideways and back from the crown. */
const FACE = {
  goat: { mouth: [0, -.45, .1], back: [0, -.24, .5], deep: .8, ear: [.3, -.3, .64], cheek: [.13, -.41, .3], blush: .1, breath: 1 },
  roman: { mouth: [0, -.142, -.155], back: [0, .09, .03], deep: 1, ear: [.125, -.03, .02], cheek: [.062, -.1, -.105], blush: .042, breath: .62 },
} as const;
const DUNK = 2.1, UP = new T.Vector3(0, 1, 0);

/** The look of the Copper Claw's two jobs: a player on fire, the milk that saves them, and what was in the parcels. */
export class ClawScene {
  readonly root = new T.Group();
  private readonly heat = new Heat(320); private readonly limbs = new Limbs();
  private readonly blush: T.Mesh<T.SphereGeometry, T.ShaderMaterial>[]; private barrel?: MilkBarrel; private place?: Vec3;
  private hot = 0; private wasOn = false; private passed = 0; private doused = -9; private puffed = 0; private readyAt?: number; private dunkAt?: number; private dunked = false; private licks = 0; private ears = 0; private shimmer = 0;
  private readonly spot = new T.Vector3(); private readonly pace = new T.Vector3(); private readonly last = new T.Vector3(); private readonly right = new T.Vector3(); private readonly a = new T.Vector3(); private readonly b = new T.Vector3(); private readonly tip = new T.Quaternion(); private readonly hold = new T.Vector3();
  private readonly gifts: Array<{ view: ReturnType<typeof unwrapped>; at: number }> = []; private readonly due: Array<{ n: number; at: Vec3 }> = [];
  private readonly bones = new Map<string, T.Object3D | undefined>(); private skeleton?: T.Object3D; private readonly stop: () => void;

  constructor(private readonly game: Game, private readonly kit: Kit, private readonly sound: MissionSound) {
    this.root.name = 'Copper Claw jobs'; this.root.add(this.heat.mesh);
    const glow = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { power: { value: 0 } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec3 p; uniform float power; void main(){ float r = length(p.yz) / .62; float a = power * pow(max(0., 1. - r * r), 1.4); if (a < .004) discard; gl_FragColor = vec4(vec3(.86, .035, .02), a);\n#include <colorspace_fragment>\n}' });
    this.blush = [-1, 1].map(side => { const m = new T.Mesh(new T.SphereGeometry(1, 24, 16), glow); m.name = 'blush ' + side; m.renderOrder = 2; m.visible = false; return m; });
    const cue = ({ type, model, done, position }: MissionCue & { done?: number }): void => { if (type === 'item' && model === 'parcel') this.due.push({ n: (done ?? 1) - 1, at: { ...position } }); };
    game.missions.listeners.add(cue); this.stop = () => { game.missions.listeners.delete(cue); };
  }

  update(f: MissionFrame): void {
    const { missions } = this.game, k = missions.scale, { time, dt, player, heading, size } = f, job = f.active && missions.active?.giver === 'chef-otter' ? missions.active : undefined, running = !!job && missions.stepIndex === 1, burning = running && !!missions.step, ready = running && missions.ready;
    this.a.set(player.x, player.y, player.z); if (dt > 0 && this.last.distanceTo(this.a) < 3 * k) this.pace.lerp(this.b.copy(this.a).sub(this.last).divideScalar(dt), min(1, dt * 12)); else this.pace.set(0, 0, 0); this.last.copy(this.a);
    const face = FACE[f.isRoman ? 'roman' : 'goat'], head = f.mounts.head, sn = sin(heading), cs = cos(heading), speed = hypot(this.pace.x, this.pace.z) / k; this.right.set(cs, 0, sn); this.limbs.begin();

    // Alight from the sixth pepper until the milk.
    if (burning && !this.wasOn) { this.hot = 1.25; this.passed = 0; this.dunked = false; this.dunkAt = this.readyAt = undefined; this.sound('wonder-rocket', player, .7); this.kit.dust(head, 6, .6, 0xffffff, .2); }
    this.wasOn = burning; if (ready) this.readyAt ??= time; else if (burning) this.readyAt = undefined;
    const late = this.readyAt === undefined ? 0 : time - this.readyAt, want = burning ? 1 : ready && !this.dunked && late < 9 ? .8 : 0;
    this.hot = damp(this.hot, want * (time - this.doused < .5 ? .3 : 1), want ? 3 : 5, dt); if (!job) this.dunkAt = undefined;

    // The barrel. It is light enough to skid the last bit to whoever needs it.
    const show = running || this.dunkAt !== undefined; let bow = 0;
    if (show) {
      const m = this.barrel ??= this.stand(), near = hypot(player.x - this.home.x, player.z - this.home.z) / k, reach = (f.isRoman ? .6 : .88) * size + MILK.radius * .1 * k, spot = m.root.position;
      if (ready && !this.dunked && this.dunkAt === undefined && near < 4.2 && speed < 6.5 && f.goat) this.dunkAt = time;
      const t = this.dunkAt === undefined ? -1 : time - this.dunkAt, going = t >= 0 && t < DUNK && speed < 7.5, x = going ? player.x + sn * reach : this.home.x, z = going ? player.z - cs * reach : this.home.z, slide = 1 - Math.exp(-(going ? 13 : 2.2) * dt);
      m.root.visible = f.active; spot.set(spot.x + (x - spot.x) * slide, this.home.y, spot.z + (z - spot.z) * slide); m.root.rotation.set(0, 0, 0);
      if (going) {
        bow = smoothstep(t, .22, .5) * (1 - smoothstep(t, 1.45, 1.8)); this.a.set(spot.x, spot.y + (MILK.high - .05) * k, spot.z);
        if (!this.dunked && t > .42) { this.dunked = true; this.sound('splash', spot, .9); this.sound('soda-pop', spot, .7); this.splash(this.a, 54, 2.7, k); for (let i = 0; i < 16; i++) this.steam(this.a, .3, 1.7, .16, k); }
        if (t > .55 && t < 1.4 && random() < dt * 40) this.splash(this.a, 2, .9, k);
        if (t > 1.72 && this.puffed !== this.dunkAt) this.sigh(head, face, k * size, this.dunkAt!);
      } else if (t >= DUNK) this.dunkAt = undefined;
      m.update(time, going ? bow : 0, this.dunked ? 1 : 0);
    } else if (this.barrel) { this.barrel.root.visible = false; }
    if (bow > 0) { this.bow(f, bow); this.lift(head, face, bow, k, time); }

    // Every bucket hisses.
    const done = burning ? missions.step!.done : this.passed; if (burning && done > this.passed) { this.doused = time; this.sound('splash', player, .6); this.sound('soda-pop', player, .5); this.a.set(player.x, player.y + 1.1 * size * k, player.z); for (let i = 0; i < 12; i++) this.steam(this.a, .35, 1.5, .15, k); this.splash(this.a, 22, 1.9, k, 0xbfe6ff); } this.passed = done;
    head.updateWorldMatrix(true, false); if (this.hot > .03 && bow < .3) this.burn(f, face, k * size, sn, cs); this.redden(head, face, min(1, this.hot * 1.1));
    // White whiskers drip for a while.
    if (this.dunked && this.puffed && time - this.puffed < 6 && ready && random() < dt * 9) { this.at(head, face.mouth, jitter(.05), -.02); this.kit.loose('crumb', this.root, this.spot.x, this.spot.y, this.spot.z, 0, -.2, 0, { size: .035 * size * k, colour: 0xfffaf0, life: .7, gravity: 7 * k }); }
    if (f.isRoman) this.arms(f, job ? this.hot * (1 - bow) : 0, bow);

    // Hot air over the peppers still lying about.
    if (job && missions.stepIndex === 0 && !f.reducedMotion && (this.shimmer -= dt) < 0) { this.shimmer = .13; for (const { state, position: p } of missions.step?.things ?? []) if (state === 'idle' && hypot(p.x - f.camera.x, p.z - f.camera.z) < 26 * k) this.heat.emit('shimmer', p.x + jitter(.05) * k, p.y + .5 * k, p.z + jitter(.05) * k, 0, .2 * k, 0, { size: .13 * k, long: .42 * k, life: 1.1, alpha: .1, way: [0, 1, 0] }); }
    this.heat.update(dt, time); this.open(f, k);
  }

  private get home(): Vec3 { return this.place ??= milkAt(this.game.island); }
  private stand(): MilkBarrel { const m = milkBarrel(this.kit); m.root.scale.setScalar(this.game.missions.scale); m.root.position.set(this.home.x, this.home.y, this.home.z); m.root.rotation.y = 0; this.root.add(m.root); return m; }
  private at(head: T.Object3D, [x, y, z]: readonly [number, number, number] | readonly number[], dx = 0, dy = 0): T.Vector3 { return this.spot.set(x! + dx, y! + dy, z!).applyMatrix4(head.matrixWorld); }
  private steam(p: T.Vector3, wide: number, up: number, size: number, k: number): void { this.heat.emit('steam', p.x + jitter(wide) * k, p.y + jitter(.2) * k, p.z + jitter(wide) * k, jitter(.9) * k, (.4 + random()) * up * k, jitter(.9) * k, { size: size * k, grow: 3, life: .8 + random() * .5, alpha: .5, drag: 1.5 }); }
  private splash(p: T.Vector3, count: number, power: number, k: number, colour = 0xfffaf0): void { for (let i = 0; i < count; i++) { const a = random() * 6.283, v = power * (.3 + .7 * random()); this.kit.loose('crumb', this.root, p.x + cos(a) * .2 * k, p.y, p.z + sin(a) * .2 * k, cos(a) * v * .55 * k, v * (1 + random() * .5) * k, sin(a) * v * .55 * k, { size: (.014 + .034 * random()) * k, colour, life: 1, gravity: 9 * k }); } }
  /** One long, happy breath out. */
  private sigh(head: T.Object3D, face: typeof FACE['goat' | 'roman'], k: number, id: number): void {
    this.puffed = id; head.updateWorldMatrix(true, false); const p = this.at(head, face.mouth), way = this.a.set(0, .25, -1).transformDirection(head.matrixWorld); this.sound('wonder-poof', p, .7);
    for (let i = 0; i < 22; i++) { const v = (.5 + 1.5 * random()) * k; this.heat.emit('steam', p.x, p.y, p.z, (way.x + jitter(.22)) * v, (way.y + jitter(.16) + .1) * v, (way.z + jitter(.22)) * v, { size: .05 * k, grow: 5, life: 1.3 + random() * .9, alpha: .46, drag: 1.1, rise: .12 }); }
    for (let i = 0; i < 5; i++) this.kit.loose('heart', this.root, p.x, p.y + .25 * k, p.z, (way.x * .7 + jitter(.5)) * k, (.7 + random() * .5) * k, (way.z * .7 + jitter(.5)) * k, { size: .1 * k, colour: i % 2 ? 0xffffff : 0xff8fb0, life: 1.7, drag: .8, spin: 1 });
  }
  private burn(f: MissionFrame, face: typeof FACE['goat' | 'roman'], k: number, sn: number, cs: number): void {
    const { dt, reducedMotion: calm } = f, { hot, pace } = this, head = f.mounts.head, b = face.breath; this.licks += dt * (calm ? 8 : 19) * hot; this.ears += dt * (calm ? 5 : 15) * hot;
    for (; this.licks > 1; this.licks--) {
      const p = this.at(head, face.mouth, jitter(.018)), out = (.35 + .5 * random()) * b * k, up = (.05 + .35 * random()) * b * k, wx = sn + jitter(.16), wz = -cs + jitter(.16);
      this.heat.emit('flame', p.x + sn * .01, p.y, p.z - cs * .01, pace.x + wx * out, pace.y * .8 + up, pace.z + wz * out, { size: (.07 + .035 * random()) * b * k * min(1, hot), long: (.36 + .22 * random()) * b * k * hot, grow: 1.35, life: .3 + .16 * random(), way: [wx, .28 + jitter(.18), wz], alpha: .85 });
      if (random() < .12) this.heat.emit('ember', p.x + sn * .2 * k, p.y, p.z - cs * .2 * k, pace.x * .8 + wx * out, up + .5 * k, pace.z * .8 + wz * out, { size: .013 * k, life: .7, rise: .8 });
      if (random() < .14) this.heat.emit('smoke', p.x + sn * .35 * b * k, p.y + .05 * k, p.z - cs * .35 * b * k, pace.x * .6, .7 * k, pace.z * .6, { size: .05 * b * k, grow: 3, life: .8, alpha: .22, drag: .8 });
    }
    for (; this.ears > 1; this.ears--) for (const s of [-1, 1]) { const p = this.at(head, [face.ear[0] * s, face.ear[1], face.ear[2]]), side = s * (1.1 + .4 * random()) * k * b, puff = .65 + .35 * sin(f.time * 11); this.heat.emit('steam', p.x, p.y, p.z, pace.x * .85 + cs * side, pace.y * .8 + (.75 + .4 * random()) * k, pace.z * .85 + sn * side, { size: .032 * k * b * puff, grow: 4.5, life: .65, alpha: .6 * min(1, hot), drag: 1.6 }); }
  }
  private redden(head: T.Object3D, face: typeof FACE['goat' | 'roman'], power: number): void {
    this.blush.forEach((m, i) => { const s = i ? 1 : -1; m.visible = power > .02; if (!m.visible) return; if (m.parent !== head) head.add(m); const r = face.blush; m.position.set(s * (face.cheek[0] - r * .62), face.cheek[1], face.cheek[2]); m.scale.setScalar(r); m.rotation.set(0, face === FACE.roman ? s * .75 : s * .3, 0); m.material.uniforms['power']!.value = power * .56; });
  }
  /** Tips the tub up over the player's face, the way anybody would. */
  private lift(head: T.Object3D, face: typeof FACE['goat' | 'roman'], amount: number, k: number, time: number): void {
    const m = this.barrel!.root, up = this.b; head.updateWorldMatrix(true, false); this.at(head, face.mouth); up.set(...(face.back as readonly [number, number, number])).applyMatrix4(head.matrixWorld); this.a.copy(this.spot).lerp(up, face.deep);
    up.sub(this.spot).normalize().lerp(UP, .3).normalize(); this.tip.setFromUnitVectors(UP, up); this.a.addScaledVector(up, -MILK.high * k); this.a.y += .012 * sin(time * 21) * k;
    m.position.lerp(this.a, amount); m.quaternion.slerp(this.tip, amount); m.updateMatrixWorld(true);
  }
  private bone(f: MissionFrame, name: string): T.Object3D | undefined { if (this.skeleton !== f.goat) { this.skeleton = f.goat; this.bones.clear(); } if (!this.bones.has(name)) this.bones.set(name, f.goat?.getObjectByName(name)); return this.bones.get(name); }
  /** Folds the player forward until the whole head is in the barrel. */
  private bow(f: MissionFrame, amount: number): void {
    const wobble = .05 * sin(f.time * 19) * amount;
    if (f.isRoman) for (const [name, angle] of [['Spine', -.8], ['Chest', -.62], ['Neck', -.42], ['Head', -.1]] as const) this.limbs.bend(this.bone(f, name), this.right, angle * amount + wobble * .3);
    else { let bone: T.Object3D | null = f.mounts.head.parent; for (const angle of [-.12, -.8, -.86]) { this.limbs.bend(bone, this.right, angle * amount + wobble * .4); bone = bone?.parent ?? null; } }
  }
  /** Roman fans his mouth while it burns, and holds a parcel in both arms. */
  private arms(f: MissionFrame, fan: number, hug: number): void {
    const { game: { missions }, right } = this, k = missions.scale * f.size, held = missions.step?.objective.kind === 'deliver' && missions.step.things[0]?.model === 'parcel' && missions.step.things[0].state === 'held' && f.active && !this.game.travel?.active;
    const reach = (side: 'L' | 'R', x: number, y: number, z: number, amount: number, to?: T.Vector3): void => { const upper = this.bone(f, 'Arm' + side), lower = this.bone(f, 'Elbow' + side), wrist = this.bone(f, 'Wrist' + side); if (!upper || !lower || !wrist) return;
      const s = side === 'R' ? 1 : -1, sn = sin(f.heading), cs = cos(f.heading); this.b.set(f.player.x + right.x * x * k + sn * z * k, f.player.y + y * k, f.player.z + right.z * x * k - cs * z * k); if (to) this.b.copy(to);
      // Elbow down and out, then the hand to where it is wanted.
      this.a.copy(this.b); upper.getWorldPosition(this.spot).lerp(this.a, .5); this.spot.y -= .16 * k; this.spot.addScaledVector(right, s * .09 * k); this.limbs.aim(upper, lower, this.spot, amount); this.limbs.aim(lower, wrist, this.b.copy(this.a), amount); };
    if (hug > .05) for (const side of ['L', 'R'] as const) reach(side, 0, 0, 0, hug, this.hold.set(side === 'R' ? MILK.radius : -MILK.radius, MILK.high * .5, .12).applyMatrix4(this.barrel!.root.matrixWorld));
    else if (held) { const bob = .012 * sin(f.time * 6); reach('L', -.25, 1.15 + bob, .42, 1); reach('R', .25, 1.15 - bob, .42, 1); }
    else if (fan > .1) { const wave = sin(f.time * 24), p = this.at(f.mounts.head, FACE.roman.mouth), y = (p.y - f.player.y) / k; reach('R', .1 + .11 * wave, y + .015 * abs(wave), .34, clamp(fan * 1.4, 0, 1)); }
  }
  /** Whoever gets a parcel opens it on the spot. */
  private open(f: MissionFrame, k: number): void {
    for (const { n, at } of this.due.splice(0)) { const dx = f.player.x - at.x, dz = f.player.z - at.z, d = hypot(dx, dz) || 1, out = min(.85 * k, d * .5), view = unwrapped(this.kit, clamp(n, 0, 2)); view.root.scale.setScalar(k * 1.15); view.root.position.set(at.x + dx / d * out, max(at.y, min(f.player.y, at.y + .6 * k)), at.z + dz / d * out); this.root.add(view.root); this.gifts.push({ view, at: f.time }); this.sound('wonder-unwrap', at, .9); }
    for (let i = this.gifts.length; i--;) { const { view, at } = this.gifts[i]!; view.root.visible = f.active; if (!view.update(f.time, f.time - at, f.dt)) { view.root.removeFromParent(); this.gifts.splice(i, 1); } }
  }
  dispose(): void { this.stop(); this.heat.dispose(); this.blush[0]!.material.dispose(); for (const m of this.blush) { m.removeFromParent(); m.geometry.dispose(); } this.root.removeFromParent(); this.root.clear(); }
}
