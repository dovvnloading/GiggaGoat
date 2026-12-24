import * as T from 'three';
import { TAU, cos, ink, mix, rough, sin, smoothstep, type Kit } from '../things/kit';

const board = ink(0x9a6a3c), dark = ink(0x5f3c1e), page = ink(0xfdf8ea), line = ink(0x9fb6c8), green = ink(0x2f9a4a), brass = ink(0xd9a63c), red = ink(0xd8433a), yellow = ink(0xf2b632);
/** The Scout's clipboard: a box for every gate, ticked in green crayon, and the crayon on a string. */
export class Clipboard {
  readonly root = new T.Group(); private readonly ticks: T.Object3D[] = []; private readonly body = new T.Group();
  constructor(kit: Kit, boxes: number) {
    this.root.name = 'clipboard'; this.root.add(this.body); const rows = Math.ceil(boxes / 2), spot = (i: number): [number, number] => [i % 2 ? .055 : -.055, .1 - Math.floor(i / 2) * (.24 / rows)];
    kit.mesh('clipboard ' + boxes, c => {
      c.block([0, 0, 0], [.27, .37, .012], .006, p => mix(board, dark, .6 * rough(p, 22)), 'wood', { steps: 3 }); c.block([.002, -.01, -.0085], [.235, .315, .004], .0018, page, 'matte', { steps: 1, fill: [8, 8, 1], bend: p => { p.z -= .006 * smoothstep(-p.y, .1, .17) * smoothstep(p.x, .02, .12); } });
      c.block([0, .165, -.014], [.12, .036, .014], .006, brass, 'brass', { steps: 3 }); c.cord([[-.03, .18, -.014], [-.02, .212, -.014], [.02, .212, -.014], [.03, .18, -.014]], .005, brass, 'brass', { rings: 24, sides: 10 });
      c.block([0, .137, -.0115], [.16, .012, .002], .001, red, 'matte', { steps: 1 });
      for (let i = 0; i < boxes; i++) { const [x, y] = spot(i), r = .013; for (let j = 0; j < 4; j++) { const a = j * TAU / 4; c.place([x - .025 + cos(a) * r, y + sin(a) * r, -.0115], [0, 0, a]).block([0, 0, 0], [.0028, r * 2, .0015], .0006, dark, 'matte', { steps: 1 }); } c.place(); for (const [dy, l] of [[.006, .044], [-.005, .032]] as const) c.block([x + .002 + l / 2, y + dy, -.0113], [l, .003, .001], .0004, line, 'matte', { steps: 1 }); }
      c.cord([[.1, .17, -.005], [.16, .1, -.02], [.165, -.02, -.025], [.15, -.08, -.03]], .0025, ink(0xe8dcc0), 'wool', { rings: 30, sides: 6 }); c.cord([[.15, -.08, -.03], [.148, -.13, -.034], [.146, -.17, -.037]], .009, t => t > .82 ? green : t > .72 ? yellow : green, 'plastic', { rings: 24, sides: 14, bump: t => t > .84 ? 1 - (t - .84) * 4.6 : 1 });
    }, this.body);
    for (let i = 0; i < boxes; i++) { const [x, y] = spot(i), m = kit.mesh('crayon tick', c => { c.cord([[-.014, .002, 0], [-.004, -.012, 0], [.022, .024, 0]], .0042, (_, __, p) => mix(green, ink(0x1d6a30), rough(p, 160)), 'matte', { rings: 26, sides: 8, bump: t => .8 + .35 * sin(t * 30) }); }, this.body); m.position.set(x - .025, y, -.013); m.castShadow = false; m.visible = false; this.ticks.push(m); }
    this.root.traverse(o => { o.receiveShadow = true; });
  }
  /** The newest tick is drawn in as `since` counts up from 0. */
  update(done: number, since: number): void { this.ticks.forEach((m, i) => { m.visible = i < done; const t = i === done - 1 ? Math.min(1, since / .35) : 1; m.scale.set(t, t, 1).multiplyScalar(1 + .8 * sin(t * Math.PI)); }); }
}
