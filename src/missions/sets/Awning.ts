import { Group } from 'three';
import type { Mesh } from 'three';
import type { Clay, V3 } from '../Clay';
import { Springboard } from '../Springboard';
import { TAU, abs, cos, ink, max, mix, rough, sin, smoothstep, type Kit } from '../things/kit';
import { lay } from './Ground';
import type { SetTools } from './set';

const H = Springboard.HALF, BED = Springboard.BED, VIOLET = ink(0x6a35a4), CREAM = ink(0xf8ecd2), GOLD = ink(0xe3a935), OAK = ink(0x6b4526), PALE = ink(0xb08250), HEMP = ink(0xcdb07c), STRIPES = 7;
/** Sewn stripes, a little faded on top, with a stitched line where two of them meet. */
const stripe = (across: number): ReturnType<typeof ink> => { const s = (across / H * .5 + .5) * STRIPES, near = abs(s - Math.round(s)); return mix(Math.floor(s) % 2 ? CREAM.clone() : VIOLET.clone(), GOLD, .75 * (1 - smoothstep(near, .035, .06))); };
const sagging = (x: number, z: number): number => .085 * (1 - (x / H) ** 2) * (1 - (z / H) ** 2);

function frame(c: Clay): void {
  const wood = (_: number, __: number, p: { x: number; y: number; z: number }) => mix(OAK.clone(), PALE, .25 + .6 * rough(p as never, 13));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (H + .03), z = sz * (H + .03), out = .1;
    c.loft([[x, BED + .09, z], [x + sx * out * .45, .32, z + sz * out * .45], [x + sx * out, -.12, z + sz * out]], [.05, .058, .064], [.05, .058, .064], wood, 'wood', { rings: 22, sides: 20, caps: [.05, .05] });
    c.ball([x, BED + .15, z], [.062, .066, .062], GOLD, 'brass', 24);
    // Rope wound round every corner, and one long end tied off to a peg.
    for (let n = 0; n < 5; n++) c.cord(Array.from({ length: 17 }, (_, i): V3 => { const a = i / 16 * TAU; return [x + cos(a) * .066, BED - .03 - n * .023 + .008 * sin(a), z + sin(a) * .066]; }), .0135, HEMP, 'canvas', { rings: 34, sides: 9 });
    c.cord([[x, BED - .06, z], [x + sx * .22, .34, z + sz * .22], [x + sx * .46, .02, z + sz * .46]], .013, HEMP, 'canvas', { rings: 24, sides: 9 });
    c.loft([[x + sx * .42, .1, z + sz * .42], [x + sx * .47, .02, z + sz * .47], [x + sx * .5, -.12, z + sz * .5]], [.024, .022, .008], [.024, .022, .008], wood, 'wood', { rings: 9, sides: 12 });
  }
  for (const s of [-1, 1]) {
    c.loft([[-H - .06, BED, s * (H + .03)], [0, BED - .012, s * (H + .03)], [H + .06, BED, s * (H + .03)]], [.04, .042, .04], [.04, .042, .04], wood, 'beamx', { rings: 40, sides: 18, side: [0, 0, 1], caps: [.05, .05] });
    c.loft([[s * (H + .03), BED, -H - .06], [s * (H + .03), BED - .012, 0], [s * (H + .03), BED, H + .06]], [.04, .042, .04], [.04, .042, .04], wood, 'beamz', { rings: 40, sides: 18, caps: [.05, .05] });
  }
}
function sheet(c: Clay): void {
  c.surface(84, 60, (u, v, p) => { const x = (u * 2 - 1) * H, z = (v * 2 - 1) * H, edge = max(abs(x), abs(z)) / H; p.set(x, .05 - sagging(x, z) + .006 * sin(x * 21) * smoothstep(edge, .7, 1) + .004 * rough(p.set(x, 0, z), 5), z); }, (_, __, p) => stripe(p.x), 'canvas', true);
}
/** The scalloped skirt round the edge, with a gold hem and a bobble on every point. */
function skirt(c: Clay): void {
  for (const side of [0, 1, 2, 3]) {
    c.place([0, 0, 0], [0, side * Math.PI / 2, 0]);
    c.surface(112, 18, (u, v, p) => { const s = u * STRIPES, drop = .13 + .085 * abs(sin(s * Math.PI)); const over = smoothstep(v, 0, .18), fall = max(0, v - .12) / .88; p.set((u * 2 - 1) * (H + .07 * over), .056 + .012 * sin(over * Math.PI) - fall * drop, -(H - .03 + .1 * over) - .03 * fall - .016 * sin(s * TAU + 1) * fall); }, (u, v) => mix(stripe((u * 2 - 1) * H), GOLD, smoothstep(v, .86, .93)), 'canvas', true);
    for (let i = 0; i < STRIPES; i++) { const x = ((i + .5) / STRIPES * 2 - 1) * (H + .07); c.ball([x, -.18, -(H + .1)], [.021, .023, .021], GOLD, 'wool', 14); }
  }
  c.place();
}
/** A striped shop awning somebody stretched over a frame, because it turned out to be extremely bouncy. */
export class Awning {
  readonly root = new Group();
  private readonly cloth = new Group(); private readonly bed: Mesh;
  constructor(kit: Kit) {
    kit.mesh('awning frame', frame, this.root); this.cloth.position.y = BED; this.root.add(this.cloth); this.bed = kit.mesh('awning sheet', sheet, this.cloth); kit.mesh('awning skirt', skirt, this.cloth);
  }
  /** `since` is how long ago it threw somebody. */
  update(since: number, calm: boolean): void {
    const swing = since < 1.5 ? Math.exp(-3.2 * since) * cos(since * 20) : 0;
    this.bed.scale.y = 1 + (calm ? 1.2 : 3.4) * swing; this.cloth.rotation.z = calm ? 0 : .012 * swing;
  }
}
/** Puts the awning up where the rules want it. `update` says true on the frame it throws somebody. */
export function pitch(tools: SetTools, root: Group, towards?: { x: number; z: number }): (time: number, out: number, calm: boolean) => boolean {
  const spring = tools.game.missions.spring; if (!spring) return () => false;
  const stand = new Group(), awning = new Awning(tools.kit), at = spring.position, turn = towards ? Math.atan2(towards.x - at.x, at.z - towards.z) : 0; let last = spring.at;
  lay(stand, tools, at, H, turn); const size = stand.scale.x; stand.add(awning.root); root.add(stand);
  return (time, out, calm) => {
    const thrown = spring.at !== last; last = spring.at; stand.visible = out > .01; stand.scale.setScalar(size * max(.01, out)); awning.update(time - spring.at, calm);
    if (thrown) { tools.sound('toy-pogo', at, .8); for (let i = 0; i < 8; i++) { const a = i * .785; tools.kit.puff(stand, sin(a) * H, .2, cos(a) * H, sin(a) * .8, .3, cos(a) * .8, { size: .22, grow: 2.2, life: .7, alpha: .3 }); } }
    return thrown;
  };
}
