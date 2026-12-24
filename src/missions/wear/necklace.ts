import * as T from 'three';
import type { V3 } from '../Clay';
import { around, type Wearer } from './kit';

const { sin, cos, PI } = Math;
export interface Spot { at: T.Vector3; /** Along the necklace. */ way: T.Vector3; /** Away from the body. */ out: T.Vector3 }

/** Measured round the goat's scarf, in a plane that dips towards the chest: every 15° from the front to the back of the neck. */
const SCARF = [.268, .264, .256, .249, .243, .239, .237, .232, .226, .226, .232, .243, .25] as const;
const DIP = -.65;
/** Over Roman's hood and jacket: behind the neck, over the shoulders and down to his chest, each with its outward direction. */
const JACKET: readonly (readonly [at: V3, out: V3])[] = [
  [[0, -.035, -.004], [0, .1, -1]], [[.06, .03, .002], [.12, .12, -1]], [[.095, .125, .036], [.3, .3, -.9]], [[.113, .222, .058], [.5, .65, -.55]], [[.116, .266, .112], [.55, .8, -.2]], [[.1, .3, .18], [.45, .88, .1]], [[.06, .297, .24], [.25, .85, .45]], [[0, .262, .27], [0, .45, .9]],
];
/** The way a necklace lies on this wearer. `t` runs once round from the middle of the chest; `proud` is how far it stands off the cloth. */
export function necklace(wearer: Wearer, proud: number): (t: number) => Spot {
  const at: T.Vector3[] = [], out: T.Vector3[] = [];
  if (wearer === 'goat') {
    const ring = [...SCARF, ...SCARF.slice(1, -1).reverse()], tilt = new T.Vector3(1, 0, 0);
    for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2, n = new T.Vector3(sin(a), 0, -cos(a)).applyAxisAngle(tilt, DIP); at.push(n.clone().multiplyScalar(around(ring, a) + proud)); out.push(n.setY(n.y * .4).normalize()); }
  } else {
    const all = [...JACKET, ...JACKET.slice(1, -1).reverse().map(([p, n]) => [[-p[0], p[1], p[2]], [-n[0], n[1], n[2]]] as const)];
    for (const [p, n] of all) { const way = new T.Vector3(...n).normalize(); at.push(new T.Vector3(...p).addScaledVector(way, proud)); out.push(way); }
  }
  const curve = new T.CatmullRomCurve3(at, true, 'centripetal'), n = out.length;
  return t => {
    const share = ((t % 1) + 1) % 1, u = curve.getUtoTmapping(share, 0), x = u * n, i = Math.floor(x) % n, way = curve.getTangentAt(share);
    const away = out[i]!.clone().lerp(out[(i + 1) % n]!, x - Math.floor(x)); away.addScaledVector(way, -away.dot(way)).normalize();
    return { at: curve.getPointAt(share), way, out: away };
  };
}
/** How far below the highest point a spot hangs, 0 at the neck and 1 at the chest. */
export const slack = (wearer: Wearer, y: number): number => T.MathUtils.smoothstep(-y, wearer === 'goat' ? -.15 : -.28, wearer === 'goat' ? .22 : .05);
