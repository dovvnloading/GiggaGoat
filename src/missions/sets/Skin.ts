import * as T from 'three';

/** Reads the colour of a model's skin at a point on its picture. */
export function reader(material: T.Material): (u: number, v: number, out: T.Color) => void {
  const { map, color } = material as T.MeshStandardMaterial, image = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined; let data: Uint8ClampedArray | undefined; const n = 256;
  if (image?.width && typeof document !== 'undefined') try { const canvas = document.createElement('canvas'); canvas.width = canvas.height = n; const pen = canvas.getContext('2d', { willReadFrequently: true }); if (pen) { pen.drawImage(image, 0, 0, n, n); data = pen.getImageData(0, 0, n, n).data; } } catch { data = undefined; }
  const wrap = (x: number): number => Math.min(n - 1, Math.floor((x - Math.floor(x)) * n));
  return (u, v, out) => { if (!data) { out.copy(color ?? out.set(0xf4e6ce)); return; } const o = (wrap(map!.flipY ? 1 - v : v) * n + wrap(u)) * 4; out.setRGB(data[o]! / 255, data[o + 1]! / 255, data[o + 2]! / 255, T.SRGBColorSpace); };
}
/** The biggest skinned mesh on show: the goat or Roman, not what they wear. */
export function bodyOf(hero: T.Object3D | undefined): T.SkinnedMesh | undefined {
  let body: T.SkinnedMesh | undefined; hero?.traverseVisible(o => { if (o instanceof T.SkinnedMesh && (!body || o.geometry.getAttribute('position').count > body.geometry.getAttribute('position').count)) body = o; }); return body;
}
/** Bring a body's bones up to this frame, before asking where any of it is. The renderer would only do it later. */
export const fresh = (body: T.SkinnedMesh): void => { body.updateWorldMatrix(true, false); let top: T.Object3D = body.skeleton.bones[0] ?? body; while (top.parent && !(top.parent as T.Scene).isScene) top = top.parent; top.updateMatrixWorld(true); body.updateMatrixWorld(true); };
/** Where one corner of a skinned mesh is in the world right now. */
export const pointOn = (body: T.SkinnedMesh, i: number, out: T.Vector3): T.Vector3 => body.applyBoneTransform(i, out.fromBufferAttribute(body.geometry.getAttribute('position'), i)).applyMatrix4(body.matrixWorld);
/** The highest point to sit on: the top of a hat if there is one, otherwise the tip of a horn or the top of the hair. Ask again each frame. */
export class Crown {
  private body?: T.SkinnedMesh; private corner = 0; private readonly box = new T.Box3(); private readonly at = new T.Vector3();
  find(hero: T.Object3D | undefined, head: T.Object3D, out: T.Vector3): boolean {
    const body = bodyOf(hero); if (!body) return false; fresh(body);
    if (body !== this.body) { this.body = body; let best = -Infinity; const n = body.geometry.getAttribute('position').count; for (let i = 0; i < n; i += 2) { pointOn(body, i, this.at); if (this.at.y > best) { best = this.at.y; this.corner = i; } } }
    pointOn(body, this.corner, out); this.box.makeEmpty(); for (const worn of head.children) if (worn.visible && worn.children.length + Number(worn instanceof T.Mesh)) this.box.expandByObject(worn);
    if (!this.box.isEmpty() && this.box.max.y > out.y && this.box.max.y - out.y < 1.5) { this.box.getCenter(this.at); out.set(this.at.x, this.box.max.y, this.at.z); } return true;
  }
}
/** Places on somebody's coat that face the sky, for things to settle on: each one is a corner of the mesh and which way it leans there. */
export const settle = (hero: T.Object3D | undefined, many: number): { body: T.SkinnedMesh; corners: number[]; leans: T.Quaternion[] } | undefined => {
  const body = bodyOf(hero); if (!body) return undefined; fresh(body);
  const p = body.geometry.getAttribute('position'), n = body.geometry.getAttribute('normal'), at = new T.Vector3(), out = new T.Vector3(), up = new T.Vector3(0, 1, 0), size = new T.Box3(), open: { i: number; at: T.Vector3; lean: T.Quaternion }[] = [], step = Math.max(1, Math.floor(p.count / 5000));
  for (let i = 0; i < p.count; i += step) {
    pointOn(body, i, at); size.expandByPoint(at); body.applyBoneTransform(i, out.fromBufferAttribute(p, i).addScaledVector(new T.Vector3().fromBufferAttribute(n, i), .01)); out.applyMatrix4(body.matrixWorld).sub(at).normalize(); if (out.y > .72) open.push({ i, at: at.clone(), lean: new T.Quaternion().setFromUnitVectors(up, out) });
  }
  // Only what the sky can see, above the knees, and spread out.
  const tall = size.max.y - size.min.y, sky = open.filter(a => a.at.y > size.min.y + tall * .42 && !open.some(b => b.at.y > a.at.y + tall * .05 && Math.hypot(b.at.x - a.at.x, b.at.z - a.at.z) < tall * .05)), picked: typeof open = [];
  for (let l = 0; l < many && sky.length; l++) { let best = sky[0]!, far = -1; for (let t = 0; t < 14; t++) { const c = sky[Math.floor(Math.random() * sky.length)]!, near = picked.reduce((d, q) => Math.min(d, q.at.distanceTo(c.at)), 9); if (near > far) { far = near; best = c; } } picked.push(best); }
  return picked.length ? { body, corners: picked.map(q => q.i), leans: picked.map(q => q.lean) } : undefined;
};
