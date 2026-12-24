import * as T from 'three';
import type { Vec3 } from '../../world/types';
import { max, min, sin, smoothstep } from '../things/kit';
import { Painted } from './Painted';

const W = 1024, H = 288;
/** A trick name shouted out loud: fat hand-cut letters that burst out over somebody's head. Always faces the camera. */
export class TrickName {
  readonly root: T.Mesh; private readonly picture = new Painted(W, H, () => undefined, { clear: true, both: true, rough: .5, glow: .55 }); private age = 9;
  constructor() { this.root = new T.Mesh(new T.PlaneGeometry(1, H / W), this.picture.material); this.root.name = 'trick name'; this.root.visible = false; this.root.renderOrder = 5; }
  shout(text: string, hue: string): void {
    this.age = 0; this.picture.paint(c => {
      const size = Math.min(150, 1300 / max(6, text.length)); c.translate(W / 2, H / 2); c.font = `900 ${size}px "Arial Black", Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; const wide = [...text].map(ch => c.measureText(ch).width * .96), all = wide.reduce((a, b) => a + b, 0), fit = min(1, (W - 90) / all); let x = -all / 2; c.scale(fit, fit);
      const each = (draw: (ch: string) => void): void => { x = -all / 2; [...text].forEach((ch, i) => { c.save(); c.translate(x + wide[i]! / 2, 26 * (x + wide[i]! / 2) ** 2 / (all * all / 4) + (i % 2 ? 5 : -5)); c.rotate((x + wide[i]! / 2) / all * .22 + (i % 2 ? .04 : -.04)); draw(ch); c.restore(); x += wide[i]!; }); };
      each(ch => { c.lineWidth = size * .44; c.strokeStyle = '#1d0b3d'; c.strokeText(ch, 5, 11); }); each(ch => { c.lineWidth = size * .24; c.strokeStyle = '#fff8e8'; c.strokeText(ch, 0, 0); }); each(ch => { const g = c.createLinearGradient(0, -size * .5, 0, size * .5); g.addColorStop(0, '#fff3b0'); g.addColorStop(.42, hue); g.addColorStop(1, hue); c.fillStyle = g; c.fillText(ch, 0, 0); c.globalAlpha = .5; c.save(); c.beginPath(); c.rect(-size, -size * .42, size * 2, size * .24); c.clip(); c.fillStyle = '#ffffff'; c.fillText(ch, 0, 0); c.restore(); });
    });
  }
  /** `at` is just above the shouter's head; `wide` is how wide the words are in world units. */
  update(dt: number, at: T.Vector3, camera: Vec3, wide: number, calm: boolean): void {
    this.age += dt; const t = this.age, on = t < 2.3; this.root.visible = on; if (!on) return; const grow = smoothstep(t, 0, .16) + (calm ? 0 : .28 * Math.exp(-t * 7) * sin(t * 24)), out = smoothstep(t, 1.8, 2.3);
    this.root.position.copy(at); this.root.position.y += wide * (.16 + .1 * out + .012 * sin(t * 4)); this.root.lookAt(camera.x, camera.y, camera.z); this.root.rotateZ(.05 + (calm ? 0 : .025 * sin(t * 9))); this.root.scale.setScalar(max(.001, wide * grow)); this.picture.material.opacity = 1 - out;
  }
  dispose(): void { this.root.removeFromParent(); this.root.geometry.dispose(); this.picture.dispose(); }
}
