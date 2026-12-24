import * as T from 'three';
import type { P } from '../core/MidwayModels';
import type { ToyPaint } from '../core/PrizeArt';
import { seg } from './fidelity';

/** The garage. Every car is built in its own file under `cars/`. */
export { CARS } from './cars';

const h = Math.PI / 2;
/** Spend triangles on the big round shapes, not on the sprinkles. */
export function trim(a: ToyPaint): ToyPaint {
  a.ball = (colour, p, s, rot = [0, 0, 0]) => {
    const size = Math.max(...s), wide = seg(size < .07 ? 10 : size < .16 ? 14 : size < .4 ? 20 : 28);
    a.add(new T.SphereGeometry(1, wide, Math.ceil(wide * .6)), colour, p, s, rot);
  };
  a.ring = (colour, p, r, wire, rot = [h, 0, 0]) => {
    a.add(new T.TorusGeometry(r, wire, seg(wire < .03 ? 6 : 8), seg(r < .25 ? 22 : 36)), colour, p, [1, 1, 1], rot);
  };
  a.tube = (colour, p, r, height, r2 = r) => { a.add(new T.CylinderGeometry(r, r2, height, seg(20)), colour, p); };
  a.rod = (colour, from, to, r) => {
    const start = new T.Vector3(...from), end = new T.Vector3(...to), run = end.clone().sub(start), length = run.length();
    const g = new T.CylinderGeometry(r, r, length, seg(12));
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), run.normalize()));
    a.add(g, colour, start.lerp(end, .5).toArray() as P);
  };
  return a;
}
