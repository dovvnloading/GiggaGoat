import * as T from 'three';
import { WearableParticleBatch } from '../vfx/WearableParticleBatch';
import type { WearableMark } from '../vfx/WearableParticleAtlas';
import type { StuntGear } from './StuntGear';
import type { Slot } from './Keepsakes';

type StuntCues = Pick<StuntGear, 'jetAt' | 'blowingAt' | 'windmilling' | 'diving' | 'impact' | 'bubble'>;
const packs = new Set(['soda-jumper', 'bubble-organ', 'meteor-mail', 'honey-panniers']);
const TAU = Math.PI * 2;

// Keep the original cadence on slow frames and skip missed emissions after a hitch.
function nextTick(previous: number, time: number, interval: number): number {
  return previous + (1 + Math.floor(Math.max(0, time - previous) / interval)) * interval;
}

export class WearableParticles {
  private batch?: WearableParticleBatch;
  private back?: T.Mesh;
  private head?: T.Mesh;
  private neck?: T.Mesh;
  private backSince = 0;
  private nextBack = 0;
  private nextHead = 0;
  private nextNeck = 0;
  private lastCue = -Infinity;
  private lastTime = -Infinity;
  private side = 1;
  private seed = 0x3658cd;
  private readonly previousAnchor = new T.Vector3();
  private readonly anchor = new T.Vector3();
  private readonly socket = new T.Matrix4();
  private readonly basis = new T.Matrix3();
  private readonly mouth = new T.Vector3();
  private readonly flow = new T.Vector3();
  private scale = 1;
  private readonly captured = new T.Vector3();
  private capturedUntil = -Infinity;
  private capturedRadius = 0;

  constructor(private readonly world: T.Group) {}

  private random(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 0x100000000;
  }

  // The fitted gear already follows the animated skin. Sample its transform only on emission.
  private useMesh(mesh: T.Mesh): void {
    mesh.updateWorldMatrix(true, false);
    this.socket.copy(mesh.matrixWorld);
    this.basis.setFromMatrix4(this.socket);
    this.scale = this.socket.getMaxScaleOnAxis();
  }

  private emit(mark: WearableMark, slot: Slot, time: number, size: number, life: number) {
    if (!this.batch) {
      this.batch = new WearableParticleBatch();
      this.world.add(this.batch.mesh);
    }
    return this.batch.emit(mark, slot, time, size, life);
  }

  private atSocket(mark: WearableMark, slot: Slot, time: number, size: number, life: number) {
    const p = this.emit(mark, slot, time, size * this.scale, life);
    p.origin.copy(this.mouth).applyMatrix4(this.socket);
    p.velocity.copy(this.flow).applyMatrix3(this.basis);
    return p;
  }

  private reset(): void {
    this.batch?.clear();
    this.back = this.head = this.neck = undefined;
    this.capturedUntil = this.lastTime = -Infinity;
  }

  update(time: number, camera: T.Vector3, visible: boolean, sparse: boolean, state: StuntCues,
    backMesh: T.Mesh | undefined, headMesh: T.Mesh | undefined, neckMesh: T.Mesh | undefined, warmth: number): void {
    const back = backMesh?.visible && packs.has(backMesh.name) ? backMesh : undefined;
    const head = headMesh?.visible && headMesh.name === 'pinwheel-cap' ? headMesh : undefined;
    const neck = neckMesh?.visible && neckMesh.name === 'lamp-charm' ? neckMesh : undefined;
    const mount = back ?? head ?? neck;
    if (!visible || !mount) {
      if (this.back || this.head || this.neck) this.reset();
      return;
    }
    if (time < this.lastTime || (Number.isFinite(this.lastTime) && time - this.lastTime > .75)) this.reset();
    if (back !== this.back) {
      this.batch?.clear('back'); this.back = back;
      this.backSince = this.nextBack = time;
      this.lastCue = this.capturedUntil = -Infinity; this.side = 1;
    }
    if (head !== this.head) { this.batch?.clear('head'); this.head = head; this.nextHead = time; }
    if (neck !== this.neck) { this.batch?.clear('neck'); this.neck = neck; this.nextNeck = time; }

    const hadParticles = !!this.batch?.active;
    if (hadParticles) {
      mount.getWorldPosition(this.anchor);
      if (this.anchor.distanceToSquared(this.previousAnchor) > (14 * mount.matrixWorld.getMaxScaleOnAxis()) ** 2) {
        this.batch!.clear();
        this.backSince = time;
        this.capturedUntil = -Infinity;
      }
    }
    if (back) {
      switch (back.name) {
        case 'soda-jumper': this.soda(back, time, sparse, state.jetAt); break;
        case 'bubble-organ': this.organ(back, time, sparse, state); break;
        case 'meteor-mail': this.mail(back, time, sparse, state); break;
        case 'honey-panniers': this.bakery(back, time, sparse); break;
      }
    }
    if (head && state.windmilling && time >= this.nextHead) this.rotor(head, time, sparse);
    if (neck && time >= this.nextNeck) this.lantern(neck, time, sparse, warmth);
    if (this.batch?.active) {
      if (!hadParticles) mount.getWorldPosition(this.anchor);
      this.batch.draw(time, camera, this.anchor);
      this.previousAnchor.copy(this.anchor);
    }
    this.lastTime = time;
  }

  private soda(mesh: T.Mesh, time: number, sparse: boolean, cue: number): void {
    const age = time - cue;
    if (cue < this.backSince || age < 0 || age > .45) return;
    const opening = cue !== this.lastCue;
    if (!opening && time < this.nextBack) return;
    this.lastCue = cue;
    this.nextBack = nextTick(opening ? time : this.nextBack, time, sparse ? .13 : .074);
    this.useMesh(mesh);
    for (let side = -1; side <= 1; side += 2) {
      // The jet bells tilt aft by .62 radians and flare out from the saddle.
      this.mouth.set(side * .281, -.052, .267);
      const kick = 1 - age;
      this.flow.set(side * (.36 + this.random() * .36), -2.6 * kick, (1.7 + this.random()) * kick);
      const bead = this.atSocket('fizz', 'back', time, .23 + this.random() * .12, .46 + this.random() * .20);
      bead.gravity = -1.2 * this.scale; bead.growth = .24; bead.spin = side * 1.5;
      if (opening || !sparse) {
        this.flow.multiplyScalar(1.32);
        const spark = this.atSocket('cinder', 'back', time, opening ? .41 : .29, .31);
        spark.angle = side * (.23 + this.random() * .42); spark.growth = -.4;
      }
    }
  }

  private organ(mesh: T.Mesh, time: number, sparse: boolean, state: StuntCues): void {
    const captive = state.bubble;
    if (captive) {
      this.captured.copy(captive.position); this.capturedRadius = captive.radius; this.capturedUntil = captive.until;
    } else if (Number.isFinite(this.capturedUntil)) {
      if (time >= this.capturedUntil - .04 && time < this.capturedUntil + .25) {
        const ring = this.emit('pop', 'back', time, this.capturedRadius * 2.55, .24);
        ring.origin.copy(this.captured); ring.growth = .49;
        for (let i = 0; i < (sparse ? 4 : 8); i++) {
          const a = TAU * i / (sparse ? 4 : 8);
          const glint = this.emit('glint', 'back', time, .22 + this.capturedRadius * .14, .41);
          glint.velocity.set(Math.cos(a) * 2, .4 + this.random() * 1.5, Math.sin(a) * 2);
          glint.origin.copy(this.captured).addScaledVector(glint.velocity, this.capturedRadius * .34);
          glint.gravity = -2.7; glint.spin = Math.sin(a) * 3;
        }
      }
      this.capturedUntil = -Infinity;
    }
    const cue = state.blowingAt, age = time - cue;
    if (cue < this.backSince || age < 0 || age > .76) return;
    const opening = this.lastCue !== cue;
    if (!opening && time < this.nextBack) return;
    this.lastCue = cue;
    this.nextBack = nextTick(opening ? time : this.nextBack, time, sparse ? .20 : .116);
    this.useMesh(mesh);
    for (let i = 0; i < (opening ? 2 : 1); i++) {
      const s = this.side; this.side = -s;
      this.mouth.set(s * .285, s < 0 ? .416 : .326, .147);
      this.flow.set(s * (.48 + this.random() * .45), .55, .30 + this.random() * .36);
      const p = this.atSocket('soap', 'back', time, .23 + this.random() * .26, .70 + this.random() * .58);
      p.velocity.y += .32 * this.scale; p.gravity = .28 * this.scale; p.growth = .68;
      p.sway = .07 * this.scale; p.angle = (this.random() - .5) * .65; p.spin = s * .31;
    }
  }

  private mail(mesh: T.Mesh, time: number, sparse: boolean, state: StuntCues): void {
    if (state.diving && time >= this.nextBack) {
      this.nextBack = nextTick(this.nextBack, time, sparse ? .15 : .084);
      this.useMesh(mesh);
      for (let side = -1; side <= 1; side += 2) {
        this.mouth.set(side * .33, .23, .13);
        this.flow.set(side * .52, .32, .5);
        const trail = this.atSocket('cinder', 'back', time, .35 + this.random() * .13, .42);
        trail.velocity.y += .85 * this.scale; trail.angle = side * .31; trail.growth = -.43;
      }
    }
    const impact = state.impact;
    if (!impact || impact.at < this.backSince || impact.at > time || impact.at === this.lastCue || time - impact.at > .22) return;
    this.lastCue = impact.at;
    const count = sparse ? 5 : 8, scale = impact.radius / 6.5;
    for (let i = 0; i < count; i++) {
      const a = (i + this.random() * .33) * TAU / count, x = Math.cos(a), z = Math.sin(a);
      const paper = this.emit('post', 'back', time, (.35 + this.random() * .13) * scale, .77 + this.random() * .26);
      paper.origin.copy(impact.position); paper.origin.y += .16 * scale;
      paper.origin.x += x * .24 * scale; paper.origin.z += z * .24 * scale;
      paper.velocity.set(x * 2.8, 1.8 + this.random() * 1.2, z * 2.8).multiplyScalar(scale);
      paper.gravity = -5.1 * scale; paper.angle = a; paper.spin = (i % 2 ? 1 : -1) * (2 + this.random() * 3);
      if (i % 2 === 0) {
        const flash = this.emit('glint', 'back', time, .38 * scale, .34);
        flash.origin.copy(paper.origin); flash.velocity.copy(paper.velocity).multiplyScalar(1.4);
      }
    }
  }

  private rotor(mesh: T.Mesh, time: number, sparse: boolean): void {
    this.nextHead = nextTick(this.nextHead, time, sparse ? .21 : .13);
    this.useMesh(mesh);
    this.mouth.set(0, .408, 0); this.flow.set(0, -.41, .10);
    const wash = this.atSocket('wind', 'head', time, .91, .44);
    wash.right.set(1, 0, 0).transformDirection(this.socket);
    wash.up.set(0, 0, -1).transformDirection(this.socket);
    wash.angle = time * 23; wash.spin = 5.6; wash.growth = .62; wash.opacity = .88;
  }

  private bakery(mesh: T.Mesh, time: number, sparse: boolean): void {
    if (time < this.nextBack) return;
    this.nextBack = nextTick(this.nextBack, time, sparse ? .53 : .34);
    const s = this.side; this.side = -s; this.useMesh(mesh);
    this.mouth.set(s * .292, .089, .07);
    this.flow.set(s * .12, .08, .10);
    const steam = this.atSocket('steam', 'back', time, .46, 1.22);
    steam.velocity.y += .51 * this.scale; steam.growth = .55; steam.opacity = .82;
    steam.sway = .048 * this.scale; steam.angle = s * .17; steam.spin = s * .18;
  }

  private lantern(mesh: T.Mesh, time: number, sparse: boolean, warmth: number): void {
    this.nextNeck = nextTick(this.nextNeck, time, (sparse ? 1.25 : 1) / (1.05 + warmth * 5));
    this.useMesh(mesh);
    this.mouth.set(.024, -.033, -.16);
    this.flow.set(.20 + this.random() * .26, .18, (this.random() - .55) * .31);
    const mote = this.atSocket('glint', 'neck', time, .22 + warmth * .12, .88 + warmth * .28);
    mote.velocity.y += (.49 + .22 * warmth) * this.scale; mote.sway = .08 * this.scale;
    mote.angle = this.random() * 2; mote.spin = .9; mote.opacity = .73 + .25 * warmth;
  }

  dispose(): void { this.batch?.dispose(); }
}
