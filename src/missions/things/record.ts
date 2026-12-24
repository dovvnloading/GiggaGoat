import * as T from 'three';
import { ToyPaint } from '../../core/PrizeArt';
import { made } from '../finish';
import { trim } from '../GarageModels';
import { sin, type Kit, type ThingFrame, type ThingView } from './kit';

const half = Math.PI / 2;
/** A seven-inch the size of a dustbin lid, standing on its edge around the origin. The rare one is solid gold. */
function pressing(a: ToyPaint, rare: boolean): void {
  const wax = rare ? 0xf0a818 : 0x15101c, label = rare ? 0x5a35c9 : 0xff4a86, stripe = rare ? 0xffe9b8 : 0xffd34d;
  const turned = (colour: number, profile: Array<[number, number]>, sides = 96): void => {
    const g = new T.LatheGeometry(profile.map(([r, z]) => new T.Vector2(r, z)), sides).rotateX(half);
    a.add(g, colour);
  };
  made(a, 'vinyl');
  // Rim bead, playing surface, run-out and the step down to the label, front and back in one skin.
  const front: Array<[number, number]> = [[.17, .0085], [.182, .0105], [.44, .0105], [.45, .0145], [.459, .0135], [.4645, .008], [.466, 0]];
  turned(wax, [...front.map(([r, z]) => [r, -z] as [number, number]), ...front.slice(0, -1).reverse()]);
  made(a, 'matte');
  for (const side of [-1, 1]) {
    const disc = (colour: number, r: number, z: number, inner = .018): void => {
      a.add(new T.RingGeometry(inner, r, 72), colour, [0, 0, side * z], [1, 1, 1], side < 0 ? [0, Math.PI, 0] : [0, 0, 0]);
    };
    disc(label, .173, .0112); disc(stripe, .166, .0118, .157); disc(stripe, .05, .0118);
    // Two horns and a bolt: the shop's own label.
    for (const horn of [-1, 1]) {
      const s = new T.Shape();
      s.moveTo(horn * .026, .062); s.bezierCurveTo(horn * .05, .125, horn * .118, .13, horn * .128, .066); s.bezierCurveTo(horn * .112, .1, horn * .075, .094, horn * .062, .05); s.closePath();
      a.add(new T.ShapeGeometry(s, 14), stripe, [0, 0, side * .0122], [1, 1, 1], side < 0 ? [0, Math.PI, 0] : [0, 0, 0]);
    }
    for (const [y, w] of [[-.075, .15], [-.098, .11], [-.119, .075]] as const)
      a.add(new T.PlaneGeometry(w, .0085), 0x2a1430, [0, y, side * .0122], [1, 1, 1], side < 0 ? [0, Math.PI, 0] : [0, 0, 0]);
  }
}

const drawn = new Map<boolean, T.BufferGeometry>();
/** Hangs in the air, spinning, until somebody collects it. The rare one sheds gold. */
export function record(kit: Kit, id: number, rare: boolean): ThingView {
  const root = new T.Group(); let shape = drawn.get(rare), spark = 0; if (!shape) { const a = made(trim(new ToyPaint()), 'matte'); pressing(a, rare); drawn.set(rare, shape = a.mesh(new T.MeshBasicMaterial()).geometry); }
  const disc = new T.Mesh(shape, kit.paint); disc.castShadow = true; disc.position.y = .66; root.add(disc);
  return { root, floats: true, update(f: ThingFrame): boolean {
    disc.rotation.set(.16 * sin(f.time * 1.7 + id), 0, -f.time * 2.6);
    if (f.state === 'done') { root.scale.setScalar(Math.max(.01, (1 + 1.3 * f.age) * (1 - (f.age / .32) ** 3))); return f.age < .32; }
    if (rare && !f.calm && (spark -= f.dt) < 0) { spark = .11; const a = f.time * 5.1, r = .3 + .22 * Math.abs(sin(f.time * 3.3)); kit.loose('glint', root, Math.cos(a) * r, .85 + sin(a) * r, sin(a * 1.7) * .16, 0, .3, 0, { size: .07, colour: 0xffd34d, life: .8, drag: .6, twinkle: 9 }); }
    return true;
  } };
}
