import * as T from 'three';

/** A grid of points inside a sculpted shape: `around` steps one way, `down` the other. A sheet does not close on itself.
 * `edge` is how many of the steps at each end round off the edge of a block. */
export interface Patch { start: number; base: number; around: number; down: number; sheet: boolean; flip: boolean; edge?: number }

/** How many versions there are, from every point to one in nine. */
export const CUTS = 4;
/** Never fewer steps than this in either direction, so nothing collapses. */
const LEAST = 6;
const steps = (count: number, skip: number): number => Math.min(skip, Math.max(1, Math.floor(count / LEAST)));
function skips(cut: number, { around, down }: Patch): [number, number] {
  if (!cut) return [1, 1];
  if (cut === 1) return around >= down ? [steps(around, 2), 1] : [1, steps(down, 2)];
  return [steps(around, cut), steps(down, cut)];
}
/** 0 to `count`, both ends included, `skip` at a time. */
const picks = (count: number, skip: number): number[] => { const out: number[] = []; for (let i = 0; i < count; i += skip) out.push(i); out.push(count); return out; };
/** A block keeps the line where its flat side meets the rounding. Neighbouring sides pick the same points, so no seam opens. */
function sidePicks(count: number, edge: number, cut: number): number[] {
  const rim = picks(edge, cut === 1 ? Math.max(1, Math.ceil(edge / 2)) : edge), flat = picks(count - edge * 2, cut).slice(1, -1).map(i => i + edge);
  return [...rim, ...flat, ...rim.map(i => count - i).reverse()];
}
function chosen(cut: number, patch: Patch): [number[], number[]] {
  const { around, down, edge } = patch;
  if (cut && edge) return [sidePicks(around, edge, cut), sidePicks(down, edge, cut)];
  const [u, v] = skips(cut, patch); return [picks(around, u), picks(down, v)];
}

/** The same shape with rows of points left out. Every point that stays is exactly where it was, with its colour and its shading. */
function thinned(index: ArrayLike<number>, patches: readonly Patch[], cut: number): number[] {
  const out: number[] = []; let from = 0;
  const keep = (to: number): void => { for (; from < to; from++) out.push(index[from]!); };
  for (const patch of patches) {
    keep(patch.start); const { base, around, down, sheet, flip } = patch, cols = sheet ? around + 1 : around, [us, vs] = chosen(cut, patch);
    for (let j = 0; j + 1 < vs.length; j++) for (let i = 0; i + 1 < us.length; i++) {
      const left = us[i]!, right = sheet ? us[i + 1]! : us[i + 1]! % around, top = base + vs[j]! * cols, low = base + vs[j + 1]! * cols, a = top + left, b = top + right, c = low + left, d = low + right;
      if (flip) out.push(a, c, b, b, c, d); else out.push(a, b, c, b, d, c);
    }
    from = patch.start + around * down * 6;
  }
  keep(index.length); return out;
}

/** One shape in all its versions. They share their points, so a lighter one costs next to nothing to make or keep. */
export class Family {
  /** Triangles in each version. */
  readonly weight: readonly number[];
  private readonly made: Array<T.BufferGeometry | undefined> = [];
  private gone = false;
  constructor(readonly full: T.BufferGeometry, private readonly index: T.BufferAttribute, private readonly patches: readonly Patch[]) {
    const loose = index.count / 3 - patches.reduce((sum, p) => sum + p.around * p.down * 2, 0);
    this.weight = Array.from({ length: CUTS }, (_, cut) => patches.reduce((sum, p) => { const [us, vs] = chosen(cut, p); return sum + (us.length - 1) * (vs.length - 1) * 2; }, loose));
    full.addEventListener('dispose', this.drop);
  }
  /** False once somebody has cut the shape up in another way. */
  get whole(): boolean { return this.full.index === this.index; }
  of(cut: number): T.BufferGeometry {
    const ready = this.made[cut]; if (ready) return ready;
    const { full } = this, g = new T.BufferGeometry(), seen = thinned(this.index.array, this.patches, cut), shade = thinned(this.index.array, this.patches, CUTS - 1);
    this.gone = false; g.name = full.name; for (const name in full.attributes) g.setAttribute(name, full.attributes[name]!);
    // Flags, capes and chains bend by blending between poses.
    for (const [name, poses] of Object.entries(full.morphAttributes)) g.morphAttributes[name as 'position'] = poses;
    g.morphTargetsRelative = full.morphTargetsRelative;
    // The coarsest cut rides along behind the drawn one, for the shadow.
    g.setIndex([...seen, ...shade]); g.setDrawRange(0, seen.length); g.userData['shade'] = { start: seen.length, count: shade.length };
    g.boundingBox = full.boundingBox; g.boundingSphere = full.boundingSphere;
    g.addEventListener('dispose', this.drop); families.set(g, this); return this.made[cut] = g;
  }
  cutOf(g: T.BufferGeometry): number { return Math.max(0, this.made.indexOf(g)); }
  has(g: T.BufferGeometry): boolean { return this.made.includes(g); }
  /** They go together, whichever of them is thrown away. */
  private readonly drop = ({ target }: { target: unknown }): void => {
    if (this.gone) return; this.gone = true;
    for (const g of [this.full, ...this.made.splice(0)]) if (g !== target) g?.dispose();
  };
}
const families = new WeakMap<T.BufferGeometry, Family>();
export const familyOf = (g: T.BufferGeometry): Family | undefined => { const f = families.get(g); return f?.whole ? f : undefined; };
export function remember(g: T.BufferGeometry, patches: readonly Patch[]): void { if (patches.length && g.index) families.set(g, new Family(g, g.index, patches)); }

/** The shape as it was sculpted, whichever version is showing. */
export const fullOf = (g: T.BufferGeometry): T.BufferGeometry => familyOf(g)?.full ?? g;

export interface Shade { start: number; count: number }
/** Hooks for a mesh, so that its shadow is drawn from the coarsest cut. A shadow's own grain is far bigger than what is left out. */
export const shadeFirst: T.Object3D['onBeforeShadow'] = (_, __, ___, ____, g) => { const shade = g.userData['shade'] as Shade | undefined; if (shade) g.setDrawRange(shade.start, shade.count); };
export const shadeAfter: T.Object3D['onAfterShadow'] = (_, __, ___, ____, g) => { const shade = g.userData['shade'] as Shade | undefined; if (shade) g.setDrawRange(0, shade.start); };
