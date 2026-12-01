import type { PropDescriptor, PropKind } from './types';

export interface Footprint { x: number; z: number; sx: number; sz: number; yaw: number }

/** Horizontal overlap of two rotated rectangular footprints. */
export function footprintOverlaps(a: Footprint, b: Footprint): boolean {
  const dx=b.x-a.x, dz=b.z-a.z;
  const ca=Math.cos(a.yaw), sa=Math.sin(a.yaw), cb=Math.cos(b.yaw), sb=Math.sin(b.yaw);
  const c=Math.abs(ca*cb+sa*sb), s=Math.abs(sa*cb-ca*sb);
  const epsilon=1e-5;
  return Math.abs(ca*dx-sa*dz)+epsilon < (a.sx+b.sx*c+b.sz*s)/2 &&
    Math.abs(sa*dx+ca*dz)+epsilon < (a.sz+b.sx*s+b.sz*c)/2 &&
    Math.abs(cb*dx-sb*dz)+epsilon < (b.sx+a.sx*c+a.sz*s)/2 &&
    Math.abs(sb*dx+cb*dz)+epsilon < (b.sz+a.sx*s+a.sz*c)/2;
}

const BUILDING_KINDS = new Set<PropKind>([
  'shop', 'house', 'barn', 'cottage', 'booth', 'windmill', 'silo', 'lighthouse', 'tower', 'control-house', 'lookout',
]);

export function buildingFootprints(props: readonly PropDescriptor[]): Footprint[] {
  return props.filter(prop => BUILDING_KINDS.has(prop.kind)).map(prop => ({
    x: prop.transform.position.x, z: prop.transform.position.z,
    sx: prop.size.x, sz: prop.size.z, yaw: prop.transform.rotationY,
  }));
}

/** Test the whole visible foliage envelope, not just its smaller trunk collider. */
export function foliageHitsBuilding(plant: Footprint, buildings: readonly Footprint[], margin: number): boolean {
  const expanded = { ...plant, sx: plant.sx + 2 * margin, sz: plant.sz + 2 * margin };
  const plantRadius = Math.hypot(expanded.sx, expanded.sz) / 2;
  return buildings.some(building =>
    Math.hypot(expanded.x - building.x, expanded.z - building.z) <
      plantRadius + Math.hypot(building.sx, building.sz) / 2 && footprintOverlaps(expanded, building));
}
