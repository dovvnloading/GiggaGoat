import * as T from 'three';
import type { SoundId } from '../../audio/logic';
import { bell, noise, type Clay, type V3 } from '../Clay';
import { PI, TAU, Wreck, abs, cos, hypot, ink, max, min, mix, roll, rough, sin, smoothstep, type Kit } from '../things/kit';

/** What an obstacle needs to know about the moment. */
interface Moment { dt: number; time: number; /** Whether it should be standing now. */ up: boolean }
const barkA = ink(0x7a5636), barkB = ink(0x3b2616), moss = ink(0x7f9a4a), cut = ink(0xe0bd84), ring = ink(0xa9743f), ropeA = ink(0xd8bd8a), ropeB = ink(0x9a7a4a), red = ink(0xd8433a), cream = ink(0xfff1d8);
const bark = (p: T.Vector3): T.Color => mix(mix(barkA, barkB, rough(p, 11)), moss, .6 * smoothstep(rough(p, 5, 3), .58, .74) * smoothstep(p.y, -.02, .06));
const limb = (c: Clay, path: V3[], r: number, knots = 1): void => { c.cord(path, r, (_, __, p) => bark(p), 'bark', { rings: 40, sides: 16, caps: [.01, .01], bump: (t, a) => 1.08 - .22 * t + .05 * sin(a * 5 + t * 9) + .13 * knots * bell(t - .6, .025) }); };
const lash = (c: Clay, x: number, y: number, z: number, r: number): void => { for (let i = 0; i < 5; i++) c.surface(24, 7, (u, v, out) => { const a = u * TAU, b = v * TAU, q = r + .013 * cos(b); out.set(x + cos(a) * q, y + .02 * (i - 2) + .013 * sin(b) + .05 * sin(a + i) * (i % 2 ? 1 : -1), z + sin(a) * q); }, (u, v) => mix(ropeA, ropeB, .5 + .5 * sin(u * 70 + v * TAU)), 'canvas'); };
const shown = (now: number, f: Moment): number => max(0, min(1, now + (f.up ? f.dt * 1.8 : -f.dt * 2.2)));

/** Two metres of log on crossed branches. Jump it, run round it, or knock it off. */
export class LogHurdle {
  readonly root = new T.Group(); private readonly stands = new T.Group(); private readonly bar: T.Object3D; private wreck?: Wreck; private show = 0; private jolt = 0; private cleared = false; private leaves = 0;
  constructor(private readonly kit: Kit, seed: number) {
    this.root.add(this.stands); this.stands.rotation.order = 'YXZ';
    for (const s of [-1, 1]) { const m = kit.mesh('hurdle stand', c => { limb(c, [[.02, -.03, .3], [0, .3, .06], [-.02, .72, -.2]], .042); limb(c, [[-.02, -.03, -.3], [0, .3, -.06], [.03, .7, .2]], .04); lash(c, 0, .4, 0, .06); for (let i = 0; i < 5; i++) c.place([.03 * cos(i * 2.2), .7 + .01 * i, .2 + .02 * sin(i * 2)], [.5 * sin(i), i * 1.3, .3]).surface(6, 8, (u, v, out) => { const q = u * 2 - 1; out.set(q * .035 * sin(min(1, v * .94 + .05) * PI) ** .8, abs(q) * .008 + .02 * sin(v * PI), v * .13); }, (_, v) => mix(ink(0x4f8a35), ink(0xa8cf5a), v), 'leaf', true); c.place(); }, this.stands); m.position.x = s * .92; m.rotation.y = s > 0 ? PI : 0; }
    this.bar = kit.mesh('hurdle log ' + seed % 2, c => {
      const R = .082, bendy = seed % 2 ? .025 : -.02, L = 1.12;
      // Rings of points sit right on the edges of the paint, so the bands are clean.
      const xs = Array.from({ length: 58 }, (_, i) => (i / 57 * 2 - 1) * L).concat([.225, .375, .545, .695].flatMap(e => [-e - .0015, -e + .0015, e - .0015, e + .0015])).sort((a, b) => a - b), n = xs.length - 1;
      c.surface(40, n, (u, v, out) => { const a = u * TAU, x = xs[Math.round(v * n)]!, r = R * (1 + .035 * sin(a * 7 + x * 3) + .06 * (noise(x * 7, cos(a) * 2, sin(a) * 2) - .5) + .28 * bell(x - .38, .035) * max(0, cos(a - 1)) - .06 * (v > .97 || v < .03 ? 1 : 0)); out.set(x, cos(a) * r + bendy * cos(x * 1.4), sin(a) * r); }, (_, __, p) => { const band = min(abs(abs(p.x) - .3), abs(abs(p.x) - .62)); return band < .075 ? mix(abs(p.x) < .45 ? red : cream, barkA, .3 * smoothstep(rough(p, 30), .6, .8)) : bark(p); }, 'bark');
      // Sawn ends with their rings showing.
      for (const s of [-1, 1]) c.surface(40, 14, (u, v, out) => { const a = u * TAU, r = v * R * .97; out.set(s * (L + .004 * (1 - v)), cos(a) * r + bendy * cos(L * 1.4), sin(a) * r); }, (_, v, p) => v > .93 ? barkB : mix(cut, ring, .75 * smoothstep(sin((v + .1 * noise(p.y * 30, p.z * 30, 1)) * 44), .1, .9)), 'wood');
      for (let i = 0; i < 3; i++) c.place([-.75 + i * .07, R * .7 + bendy * .6, -R * .75], [.9, 0, 0]).turned([[0, 0], [.012, .0], [.012, .035], [.034 - i * .005, .036], [.03 - i * .004, .055], [0, .066]], (_, __, p) => p.y > .035 ? mix(ink(0xe88a3a), cream, .3 * rough(p, 60)) : cream, 'matte', 20);
      c.place();
    }, this.root); this.bar.position.y = .52; this.bar.castShadow = true;
  }
  reset(): void { this.wreck = undefined; this.cleared = false; this.bar.position.set(0, .52, 0); this.bar.quaternion.identity(); this.bar.scale.setScalar(1); }
  get gone(): boolean { return this.show <= 0; }
  /** `player` and `v` are in the hurdle's own space. Returns a sound when something happens. */
  update(f: Moment, player: T.Vector3, v: T.Vector3, on: boolean): SoundId | undefined {
    this.show = shown(this.show, f); const s = 1 - (1 - this.show) ** 3; this.root.visible = s > .01; this.root.scale.setScalar(max(.01, s)); this.jolt *= Math.exp(-4 * f.dt); this.stands.rotation.x = .1 * this.jolt * sin(f.time * 26); this.wreck?.tick(f.dt); const across = abs(player.x) < 1.15 && player.z * (Math.sign(v.z) || 1) > -.8 && player.z * (Math.sign(v.z) || 1) < .4; let heard: SoundId | undefined;
    if (on && !this.wreck && across && player.y < .34 && hypot(v.x, v.z) > .8) {
      this.wreck = new Wreck(); this.wreck.add(this.bar, .085); const ahead = Math.sign(v.z || -1); this.wreck.blow(new T.Vector3(player.x * .3, 0, -ahead * .5), .95 + .11 * min(8, hypot(v.x, v.z))); this.jolt = 1; heard = 'footstep-wood';
      for (let i = 0; i < 12; i++) this.kit.loose('crumb', this.root, player.x + (roll(i) - .5) * .6, .5, 0, (roll(i + 4) - .5) * 2.4, 1 + 2 * roll(i + 8), ahead * (1 + 2 * roll(i + 2)), { size: .04, colour: i % 2 ? 0x5a3c22 : 0xb98a58, life: 1.1, gravity: 9, spin: 8 }); this.kit.dust(this.root, 7, .9, 0xbfa27a, .26);
    } else if (on && !this.wreck && !this.cleared && across && player.y >= .34) { this.cleared = true; this.leaves = 14; heard = 'combo'; }
    while (this.leaves > 0) { this.leaves--; this.kit.loose('flake', this.root, (Math.random() - .5) * 2, .6, 0, (Math.random() - .5) * 1.6, 1.6 + Math.random() * 1.6, (Math.random() - .5) * 1.6, { size: .1, colour: [0x8fd05a, 0xffd34d, 0x4f9a3a][this.leaves % 3]!, life: 1.6, gravity: 2.6, drag: 1.3, spin: 6 }); }
    return heard;
  }
}

/** A rope across the way with rags tied on. It rides over whoever goes under it, then swings back. */
export class DuckRope {
  readonly root = new T.Group(); private readonly swing = new T.Group(); private readonly rags: T.Object3D[] = []; private angle = 0; private speed = 0; private show = 0; private heard = false;
  constructor(kit: Kit) {
    this.root.add(this.swing); this.swing.position.y = 1.62; const W = 1.35, sag = .34, hang = (x: number): number => -sag * (1 - (x / W) ** 2);
    for (const s of [-1, 1]) { const m = kit.mesh('rope post', c => { limb(c, [[0, -.05, 0], [.03, .9, .02], [0, 1.86, 0]], .058); limb(c, [[.42, -.03, .05], [.2, .55, .02], [.02, 1.05, 0]], .034, 0); lash(c, .03, 1.02, 0, .062); lash(c, 0, 1.62, 0, .056); limb(c, [[0, 1.4, .02], [-.1, 1.66, .1], [-.2, 1.78, .14]], .02, 0); }, this.root); m.position.x = s * W; m.scale.x = s; }
    kit.mesh('duck rope', c => { c.cord(Array.from({ length: 13 }, (_, i): V3 => { const x = (i / 6 - 1) * W; return [x, hang(x), 0]; }), .022, (t, a) => mix(ropeA, ropeB, .5 + .5 * sin(a * 3 + t * 260)), 'canvas', { rings: 150, sides: 10, bump: (t, a) => 1 + .12 * sin(a * 3 + t * 260) }); }, this.swing);
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * .4, m = kit.mesh('rope rag ' + i % 3, c => { const tone = ink([0xd8433a, 0xffc93a, 0x3f9ad0][i % 3]!); c.surface(12, 22, (u, v, out) => { const q = u * 2 - 1, notch = v > .9 ? (1 - abs(q)) * .06 * (v - .9) * 10 : 0; out.set(q * (.045 + .03 * v) + .012 * sin(v * 7 + i), -.33 * v + notch, .028 * sin(v * 6 + q * 1.6 + i) * v); }, (_, v, p) => v > .84 && v < .92 ? cream : mix(tone, barkB, .16 * rough(p, 26)), 'canvas', true); c.surface(20, 10, (u, v, out) => { const a = u * TAU, b = v * TAU, r = .03 + .012 * cos(b); out.set(.016 * sin(b) + .006 * sin(a * 2), cos(a) * r, sin(a) * r); }, () => tone, 'canvas'); }, this.swing); m.position.set(x, hang(x), 0); this.rags.push(m); }
  }
  reset(): void { this.heard = false; }
  get gone(): boolean { return this.show <= 0; }
  update(f: Moment, player: T.Vector3, v: T.Vector3, on: boolean): SoundId | undefined {
    this.show = shown(this.show, f); const s = 1 - (1 - this.show) ** 3; this.root.visible = s > .01; this.root.scale.setScalar(max(.01, s)); const under = on && abs(player.x) < 1.25 && abs(player.z) < .85 && player.y < 1.1; let heard: SoundId | undefined;
    if (under) { const ahead = Math.sign(v.z) || (this.angle < 0 ? 1 : -1), want = -ahead * 2.25 * smoothstep(.85 + ahead * player.z, .15, .8) * (1 - smoothstep(ahead * player.z, .62, .85)); this.speed = (want - this.angle) * 16; if (!this.heard) { this.heard = true; heard = 'build-snap'; } }
    else this.speed += (-34 * sin(this.angle) - 2.6 * this.speed) * f.dt; this.angle += max(-22, min(22, this.speed)) * f.dt; this.swing.rotation.x = this.angle + .035 * sin(f.time * 1.6);
    // The rags hang down whichever way the rope is turned, and lag behind it.
    this.rags.forEach((r, i) => { r.rotation.x = -this.angle * .85 - max(-1, min(1, this.speed * .05)) + .16 * sin(f.time * 3.1 + i * 1.7); }); return heard;
  }
}
