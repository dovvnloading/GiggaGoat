import * as T from 'three';
import { SparkPool } from '../../core/wonder-effects';
import type { Game } from '../../core/Game';
import { terrainSurfaceHeight } from '../../world/terrain';
import type { Vec3 } from '../../world/types';
import { CrabRig } from '../Crab';
import { livingMaterial } from '../finish';
import type { MissionFrame, MissionSound } from '../MissionScene';
import { clawMarks, makePalm, makeSign } from '../Palm';
import { CLAWD, type CoveCue, type CrabCove } from './CrabCove';

const { clamp, damp, lerp, smoothstep } = T.MathUtils, { sin, cos, PI, hypot, random } = Math;
const WATER = [0xe9fbff, 0xbfeaf5, 0x8fd3e8], SAND = [0xe6c68c, 0xc9a469, 0xf0d9a8];
const swing = (from: number, to: number): number => Math.atan2(sin(to - from), cos(to - from));
interface Loose { mesh: T.Mesh; grown: T.Mesh; velocity: T.Vector3; spin: number; until: number }

/** The palm, the sign, and King Clawd coming up out of the sea. `CrabCove` decides when; this only draws it. */
export class CoveScene {
  readonly root = new T.Group();
  /** How hard the ground is shaking here, 0–1. */
  tremor = 0;
  private readonly dry = livingMaterial(); private readonly shell = livingMaterial();
  private readonly palm = makePalm(this.dry); private readonly sign = makeSign(this.dry); private readonly marks = new T.Mesh(clawMarks(), this.dry);
  private readonly king = new CrabRig(this.shell, true);
  private readonly water: SparkPool; private readonly grains: SparkPool; private readonly leaf: SparkPool;
  private readonly soaked: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  private readonly loose: Loose[] = [];
  private readonly at = new T.Vector3();
  private before = 0; private turned = false; private bubble = 0; private steps = 0; private cheerUntil = -Infinity; private talkUntil = -Infinity; private greeted = false; private time = 0;

  constructor(private readonly game: Game, private readonly cove: CrabCove, private readonly sound: MissionSound) {
    const { tree, stand, heading, scale: k } = cove.site, { palm, sign, marks, king } = this, ground = (x: number, z: number): number => terrainSurfaceHeight(game.island, x, z);
    this.root.name = 'King Clawd’s cove';
    // The worn side of the trunk faces inland, where a goat would line up, so the crown hangs out over the sea.
    palm.root.position.set(tree.x, tree.y, tree.z); palm.root.rotation.order = 'YXZ'; palm.root.scale.setScalar(k);
    const beside = (across: number, inland: number): [number, number] => [tree.x + (cos(heading) * across - sin(heading) * inland) * k, tree.z + (sin(heading) * across + cos(heading) * inland) * k];
    const [sx, sz] = beside(2.2, 1.2), [mx, mz] = beside(-2.3, -1.4);
    sign.root.position.set(sx, ground(sx, sz), sz); sign.root.rotation.y = -heading + .16; sign.root.scale.setScalar(k);
    marks.position.set(mx, ground(mx, mz) - .03 * k, mz); marks.rotation.y = PI - heading; marks.scale.setScalar(k); marks.receiveShadow = true;
    king.root.scale.setScalar(CLAWD.radius * .8 * k); king.root.visible = false; king.onStep = at => this.step(at);
    this.water = new SparkPool('crab water', new T.SphereGeometry(.5, 10, 8).scale(.4, 1.35, .4), new T.MeshStandardMaterial({ roughness: .04, transparent: true, opacity: .5, depthWrite: false }), 460);
    this.grains = new SparkPool('crab sand', new T.IcosahedronGeometry(.5, 1), new T.MeshStandardMaterial({ roughness: .95 }), 220);
    this.leaf = new SparkPool('palm bits', new T.PlaneGeometry(.22, 1, 1, 3), new T.MeshStandardMaterial({ roughness: .6, side: T.DoubleSide }), 70);
    this.soaked = new T.Mesh(this.puddle(ground), new T.MeshStandardMaterial({ color: 0x4d3a22, vertexColors: true, transparent: true, opacity: 0, roughness: .35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.soaked.position.set(stand.x, 0, stand.z); this.soaked.receiveShadow = true;
    this.root.add(palm.root, sign.root, marks, king.root, this.soaked, this.water.mesh, this.grains.mesh, this.leaf.mesh);
  }
  /** Damp sand, laid over the real slope of the beach and fading out at its edge. */
  private puddle(ground: (x: number, z: number) => number): T.BufferGeometry {
    const { stand, scale: k } = this.cove.site, g = new T.RingGeometry(.02, 4.6 * k, 56, 12).rotateX(-PI / 2), p = g.getAttribute('position'), c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = hypot(x, z) / (4.6 * k), ragged = r + .08 * sin(Math.atan2(z, x) * 5) + .05 * sin(Math.atan2(z, x) * 11 + 2); p.setY(i, ground(stand.x + x, stand.z + z) + .025 * k);
      c.set([1, 1, 1, .62 * (1 - smoothstep(ragged, .5, .95))], i * 4);
    }
    g.setAttribute('color', new T.BufferAttribute(c, 4)); g.computeVertexNormals(); return g;
  }

  cue({ type, position }: CoveCue): void {
    if (type === 'bonk') { this.shake(); }
    else if (type === 'rise') { this.sound('crab-rumble', position, 1); this.greeted = false; }
    else if (type === 'sink') this.sound('crab-voice', position, .8);
    else if (type === 'land') { this.cheerUntil = this.time + 1.9; this.sound('crab-voice', position, 1); this.sound('crab-snap', position, 1); }
  }
  cheer(): void { this.cheerUntil = this.time + 2.6; this.sound('crab-snap', this.cove.position, 1); this.sound('crab-voice', this.cove.position, .8); }
  talk(seconds = 3): void { this.talkUntil = this.time + seconds; this.sound('crab-voice', this.cove.position, .9); }

  private step(foot: T.Vector3): void {
    const { king, at } = this, k = this.cove.site.scale, sea = this.game.water.seaLevel, dip = this.steps++;
    if (!king.root.visible || !this.cove.awake && this.cove.rise < .3) return;
    at.copy(foot).applyMatrix4(king.root.matrixWorld); this.tremor = Math.max(this.tremor, .5);
    if (dip % 2 === 0) this.sound('crab-step', at, .8);
    const wet = at.y < sea - .05 * k;
    for (let i = 0; i < 7; i++) {
      const a = random() * 6.28, v = (.5 + random()) * k;
      (wet ? this.water : this.grains).emit({ x: at.x + sin(a) * .2 * k, y: (wet ? sea : at.y) + .04 * k, z: at.z + cos(a) * .2 * k, vx: sin(a) * v, vy: (1.2 + random() * 1.7) * k, vz: cos(a) * v, life: .7, size: (.05 + random() * .07) * k, colour: (wet ? WATER : SAND)[i % 3]!, gravity: 8 * k, drag: .6 });
    }
  }
  private shake(): void {
    const { tree, scale: k } = this.cove.site, { at } = this; let dropped = 0; this.tremor = Math.max(this.tremor, .35);
    for (const grown of this.palm.nuts) {
      if (dropped === 2 || !grown.visible) continue;
      grown.getWorldPosition(at); grown.visible = false;
      const mesh = new T.Mesh(grown.geometry, this.dry), a = dropped * 2.6 + this.time; mesh.castShadow = mesh.receiveShadow = true; mesh.position.copy(at); mesh.scale.setScalar(k); this.root.add(mesh);
      this.loose.push({ mesh, grown, velocity: new T.Vector3(sin(a) * 1.3 * k, .5 * k, cos(a) * 1.3 * k), spin: 4 + dropped * 2, until: this.time + 11 }); dropped++;
    }
    this.palm.crown.getWorldPosition(at);
    for (let i = 0; i < 34; i++) {
      const a = random() * 6.28, r = (.4 + 2.2 * random()) * k;
      this.leaf.emit({ x: at.x + sin(a) * r, y: at.y - random() * .8 * k, z: at.z + cos(a) * r, vx: sin(a) * .8 * k, vy: .2 * k, vz: cos(a) * .8 * k, life: 2.4 + random() * 1.4, size: (.16 + random() * .2) * k, colour: [0x5da53a, 0x7fbf4a, 0xb9924a][i % 3]!, gravity: 1.7 * k, drag: 1.5, spin: 3 + random() * 4 });
      if (i < 10) this.grains.emit({ x: tree.x, y: tree.y + .8 * k, z: tree.z, vx: sin(a) * 2 * k, vy: (1 + random()) * k, vz: cos(a) * 2 * k, life: .6, size: (.03 + random() * .05) * k, colour: 0x9b7a57, gravity: 8 * k, drag: 1 });
    }
  }
  private splash(x: number, z: number, strength: number): void {
    const k = this.cove.site.scale, y = this.game.water.seaLevel;
    for (let i = 0; i < 210; i++) {
      const a = i * 2.4, ring = (.7 + 1.7 * random()) * k, v = (1 + 2.4 * random()) * k * strength;
      this.water.emit({ x: x + sin(a) * ring, y, z: z + cos(a) * ring, vx: sin(a) * v, vy: (3 + 6.5 * random()) * k * strength, vz: cos(a) * v, life: 1.5, size: (.1 + .3 * random() ** 2) * k, colour: WATER[i % 3]!, gravity: 9.4 * k, drag: .25 });
    }
  }
  private dropNuts(dt: number): void {
    const k = this.cove.site.scale;
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const nut = this.loose[i]!, p = nut.mesh.position, v = nut.velocity; v.y -= 14 * k * dt; p.addScaledVector(v, dt);
      const x = p.x, z = p.z, y = terrainSurfaceHeight(this.game.island, x, z), floor = y + .2 * k;
      if (p.y < floor) {
        if (v.y < -2.5 * k) this.sound('crab-step', p, .5);
        p.y = floor; v.y = v.y < -1.2 * k ? -v.y * .38 : 0;
        // It rolls the way the beach falls.
        const sx = (terrainSurfaceHeight(this.game.island, x + .4 * k, z) - y) / (.4 * k), sz = (terrainSurfaceHeight(this.game.island, x, z + .4 * k) - y) / (.4 * k), drag = Math.exp(-1.6 * dt);
        v.x = v.x * drag - sx * 6 * k * dt; v.z = v.z * drag - sz * 6 * k * dt; nut.spin = hypot(v.x, v.z) / (.2 * k);
      }
      const way = hypot(v.x, v.z); if (way > .02 * k) nut.mesh.rotateOnWorldAxis(this.at.set(v.z / way, 0, -v.x / way), nut.spin * dt);
      nut.mesh.scale.setScalar(k * clamp((nut.until - this.time) * 2, 0, 1));
      if (this.time < nut.until) continue;
      nut.grown.visible = true; nut.grown.scale.setScalar(.01); nut.mesh.removeFromParent(); this.loose.splice(i, 1);
    }
    for (const nut of this.palm.nuts) if (nut.visible && nut.scale.x < 1) nut.scale.setScalar(Math.min(1, damp(nut.scale.x, 1.02, 1.4, dt)));
  }

  update(frame: MissionFrame, distance: number): void {
    const { cove, king, palm, shell } = this, { bed, stand, heading, scale: k } = cove.site, { time, dt, player } = frame, rise = cove.rise, sea = this.game.water.seaLevel;
    this.time = time; this.tremor = damp(this.tremor, 0, 5, dt); this.root.visible = distance < 160 * k;
    if (!this.root.visible) { this.before = rise; return; }
    const age = time - cove.shaken; palm.root.rotation.y = 0; palm.sway(time, frame.reducedMotion ? .15 : 1, age >= 0 && age < 4 ? Math.exp(-age * 1.5) : 0); palm.root.rotation.y = -heading;
    this.dropNuts(dt);
    for (const pool of [this.water, this.grains, this.leaf]) pool.update(dt, time);
    this.soaked.material.opacity = damp(this.soaked.material.opacity, rise > .9 ? 1 : 0, rise > .9 ? 2.5 : .09, dt);
    if (!rise) {
      king.root.visible = false; this.turned = false; this.before = 0; this.bubble -= dt;
      // A slow string of bubbles gives away that something is asleep down there.
      if (frame.active && distance < 90 * k && this.bubble <= 0) { this.bubble = .3 + .5 * random(); this.bubbles(bed, 1); }
      return;
    }
    // Bubbles, then eyes, then all of him, then the walk up the sand. Going back runs the same way in reverse.
    const eyes = smoothstep(rise, .13, .23), heave = smoothstep(rise, .42, .53), stroll = smoothstep(rise, .56, 1), at = king.root.position, size = CLAWD.radius * .8;
    at.x = lerp(bed.x, stand.x, stroll); at.z = lerp(bed.z, stand.z, stroll); const floor = terrainSurfaceHeight(this.game.island, at.x, at.z);
    const hidden = sea - 2.6 * size * k, peeking = sea - .93 * size * k; at.y = lerp(lerp(hidden, peeking, eyes), Math.max(floor, sea - 1.1 * k), heave);
    if (rise < .42) { this.bubble -= dt; if (this.bubble <= 0) { this.bubble = .05; this.bubbles(at, 3); } this.tremor = Math.max(this.tremor, .12); }
    if (this.before < .43 && rise >= .43) { this.splash(at.x, at.z, 1.1); this.tremor = 1; this.sound('crab-rise', at, 1); }
    if (this.before > .44 && rise <= .44) { this.splash(at.x, at.z, .8); this.sound('crab-rise', at, .7); }
    const near = hypot(player.x - stand.x, player.z - stand.z) / k, toPlayer = Math.atan2(player.x - at.x, player.z - at.z), inland = -heading, moving = rise > .56 && rise < 1;
    // He walks the only way a crab can, so his side leads until he is ashore.
    const want = moving ? inland - PI / 2 * (1 - smoothstep(rise, .86, .98)) : near < 18 ? toPlayer : inland;
    if (!this.turned) { king.root.rotation.y = inland - PI / 2 * .5; this.turned = true; }
    king.root.rotation.y += swing(king.root.rotation.y, want) * Math.min(1, dt * (moving ? 3 : 2.4)); king.root.visible = distance < 190 * k;
    // Water comes off him in sheets, then in drips.
    shell.wet.value = rise < 1 ? 1 : damp(shell.wet.value, .12, .07, dt);
    const pour = heave * (rise < 1 ? 1 - .75 * stroll : 0) + (rise >= 1 ? shell.wet.value * .06 : 0), drops = pour * (frame.reducedMotion ? 3 : 12);
    for (let i = 0; i < drops - random(); i++) {
      const a = random() * 6.28, r = size * k * (.92 + .1 * random()), y = at.y + size * k * (.86 + .1 * random());
      this.water.emit({ x: at.x + sin(a) * r, y, z: at.z + cos(a) * r * .72, vx: sin(a) * .5 * k, vy: -.3 * k, vz: cos(a) * .5 * k, life: .8, size: (.06 + .13 * random()) * k, colour: WATER[i % 3]!, gravity: 9.4 * k });
    }
    if (floor < sea && heave > .3) for (let i = 0; i < 2; i++) { const a = random() * 6.28, r = (1.1 + random()) * size * k; this.water.emit({ x: at.x + sin(a) * r, y: sea + .02 * k, z: at.z + cos(a) * r, vx: sin(a) * .3 * k, vy: .15 * k, vz: cos(a) * .3 * k, life: .9, size: (.14 + .12 * random()) * k, colour: 0xffffff, grow: 1.4 }); }
    const peek = rise > .2 && rise < .44, glance = swing(king.root.rotation.y, toPlayer), cheer = time < this.cheerUntil ? smoothstep(this.cheerUntil - time, 0, .35) : 0;
    if (near < 9 && cove.up && !this.greeted) { this.greeted = true; this.talk(2.2); }
    const talk = time < this.talkUntil ? 1 : 0;
    king.pose(time, dt, { walk: moving ? (cove.awake ? -1 : 1) : Math.abs(glance) > .25 && rise >= 1 ? .35 * Math.sign(glance) : 0, cheer, open: cheer * (.5 + .5 * sin(time * 14)), talk, crouch: heave < 1 ? 1 - heave : 0,
      look: peek ? sin(time * 2.6) : clamp(glance, -1, 1), lookUp: rise < 1 ? 0 : -clamp((1.9 * k - (player.y - at.y)) / (5 * k), 0, .4) });
    this.before = rise;
  }
  private bubbles(at: Vec3, count: number): void {
    const k = this.cove.site.scale;
    for (let i = 0; i < count; i++) { const a = random() * 6.28, r = (count > 1 ? 1.9 : .5) * Math.sqrt(random()) * k; this.water.emit({ x: at.x + sin(a) * r, y: this.game.water.seaLevel - .03 * k, z: at.z + cos(a) * r, vy: (.25 + .5 * random()) * k, life: .55 + .4 * random(), size: (.08 + .13 * random()) * k, colour: WATER[i % 2]!, grow: .7, gravity: 1.1 * k }); }
  }
  dispose(): void {
    this.palm.dispose(); this.sign.dispose(); this.king.dispose(); this.marks.geometry.dispose(); this.soaked.geometry.dispose(); this.soaked.material.dispose(); this.dry.dispose(); this.shell.dispose();
    for (const { mesh } of [this.water, this.grains, this.leaf]) { mesh.geometry.dispose(); (mesh.material as T.Material).dispose(); mesh.dispose(); }
    this.root.clear();
  }
}
