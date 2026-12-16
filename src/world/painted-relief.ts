import * as THREE from 'three';

/**
 * Bake short-range occlusion into the existing paint. Each of the six elevations
 * stores the outer skin. Compare a vertex with the silhouette around it in the
 * elevation facing its normal. Inset joinery, wheel wells, cornices and handles
 * catch a cool shadow even when outside the moving sun shadow map.
 * Work in model space, once before instancing. No shadow textures at draw time.
 */
export function shadeRelief(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  const color = geometry.getAttribute('color');
  if (!normal || !color || !position.count) return;
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const size = bounds.getSize(new THREE.Vector3());
  const longest = Math.max(size.x, size.y, size.z);
  if (longest < 1e-6) return;
  const n = 128, scale = (n - 12) / longest;
  const skin = new Float32Array(n * n);
  const points = new Float32Array(position.count * 3);
  const face = new Int8Array(position.count);
  const index = geometry.index;
  const length = index?.count ?? position.count;
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(normal.getX(i)), y = Math.abs(normal.getY(i)), z = Math.abs(normal.getZ(i));
    const axis = x >= y && x >= z ? 0 : y >= z ? 1 : 2;
    face[i] = axis * 2 + Number(normal.getComponent(i, axis) < 0);
    for (let k = 0; k < 3; k++) {
      points[3*i+k] = (position.getComponent(i,k) - bounds.min.getComponent(k)) * scale + 6;
    }
  }

  for (let side = 0; side < 6; side++) {
    const axis = side >> 1, u = (axis + 1) % 3, v = (axis + 2) % 3;
    const sign = side % 2 ? -1 : 1;
    skin.fill(-Infinity);
    for (let j = 0; j < length; j += 3) {
      const a = (index ? index.getX(j) : j) * 3;
      const b = (index ? index.getX(j+1) : j+1) * 3;
      const c = (index ? index.getX(j+2) : j+2) * 3;
      const x = points[a+u]!, y = points[a+v]!, z = sign * points[a+axis]!;
      const dx = points[b+u]! - x, dy = points[b+v]! - y, dz = sign * points[b+axis]! - z;
      const ex = points[c+u]! - x, ey = points[c+v]! - y, ez = sign * points[c+axis]! - z;
      const area = dx*ey - dy*ex;
      if (Math.abs(area) < .01) continue;
      const right = x + Math.max(0,dx,ex), top = y + Math.max(0,dy,ey);
      const left = Math.ceil(x + Math.min(0,dx,ex));
      for (let row = Math.ceil(y + Math.min(0,dy,ey)); row <= top; row++) {
        for (let col = left; col <= right; col++) {
          const s = ((col-x)*ey - (row-y)*ex) / area;
          const t = ((row-y)*dx - (col-x)*dy) / area;
          if (s < 0 || t < 0 || s+t > 1) continue;
          const pixel = row*n + col;
          skin[pixel] = Math.max(skin[pixel]!, z + dz*s + ez*t);
        }
      }
    }
    for (let i = 0; i < position.count; i++) {
      if (face[i] !== side) continue;
      const x = points[i*3+u]!, y = points[i*3+v]!, z = sign * points[i*3+axis]!;
      const pixel = Math.round(x) + Math.round(y) * n;
      const nz = Math.max(.5, Math.abs(normal.getComponent(i,axis)));
      const sx = normal.getComponent(i,u) / nz, sy = normal.getComponent(i,v) / nz;
      let shade = 0;
      for (let d = 1; d <= 4; d *= 2) {
        // Subtract the tangent plane, so a pitched roof never shadows itself.
        const origin = z + .28 - sx*(Math.round(x)-x) - sy*(Math.round(y)-y);
        for (let dir = -1; dir <= 1; dir += 2) {
          const h = skin[pixel+dir*d]! - origin + sx*dir*d;
          const w = skin[pixel+dir*d*n]! - origin + sy*dir*d;
          shade += Math.min(1,Math.max(0,h/d)) + Math.min(1,Math.max(0,w/d));
        }
      }
      const occlusion = Math.min(.52, shade * .057);
      color.setXYZ(i, color.getX(i)*(1-occlusion), color.getY(i)*(1-.91*occlusion),
        color.getZ(i)*(1-.74*occlusion));
    }
  }
  color.needsUpdate = true;
}
