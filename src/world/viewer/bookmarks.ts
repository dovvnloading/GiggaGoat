import type { PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { PoiId, Vec3 } from '../types';

export interface ArtBookmark {
  id: string;
  label: string;
  district?: PoiId;
  camera: Vec3;
  target: Vec3;
  fov: number;
  day: number;
  tide: number;
}
/**
 * Camera compositions use the same north-up world map as the environment art.
 */
export const ART_BOOKMARKS: readonly ArtBookmark[] = [
  { id: '07', label: '07 · Billy Isle key art',
    camera: { x: -176, y: 12.5, z: 72 }, target: { x: -15, y: 37, z: 28 },
    fov: 52, day: 0.49, tide: 0 },
  { id: '18', label: '18 · Billy Isle map',
    camera: { x: 0, y: 740, z: 39 }, target: { x: 0, y: 0, z: 38 },
    fov: 58, day: 0.5, tide: 0 },
  { id: '08', label: '08 · Hoofington village', district: 'hoofington',
    camera: { x: -147, y: 11.5, z: 171 }, target: { x: -147, y: 10, z: 91 },
    fov: 64, day: 0.53, tide: 0 },
  { id: '09', label: '09 · Baa-ardwalk', district: 'baa-ardwalk',
    camera: { x: 60, y: 8.4, z: 253.5 }, target: { x: 58.3, y: 13.8, z: 319 },
    fov: 60, day: 0.29, tide: 0 },
  { id: '10', label: '10 · Crane Yard', district: 'crane-yard',
    camera: { x: 195, y: 11.5, z: -3 }, target: { x: 179, y: 19, z: -59 },
    fov: 60, day: 0.52, tide: 0 },
  { id: '11', label: '11 · Downtown Bleatsville', district: 'downtown-bleatsville',
    camera: { x: 145, y: 12, z: 158 }, target: { x: 145, y: 11, z: 81 },
    fov: 65, day: 0.53, tide: 0 },
  { id: '12', label: '12 · Mt. Gigga', district: 'mt-gigga',
    camera: { x: 132, y: 98, z: 148 }, target: { x: 0, y: 69, z: 0 },
    fov: 55, day: 0.5, tide: 0 },
  { id: '13', label: '13 · Whispering Pines', district: 'whispering-pines',
    camera: { x: -154, y: 22, z: -178 }, target: { x: -111, y: 11, z: -156 },
    fov: 58, day: 0.49, tide: 0 },
  { id: '14', label: '14 · The Dam', district: 'the-dam',
    camera: { x: -52, y: 26, z: -119 }, target: { x: -17, y: 16, z: -191 },
    fov: 57, day: 0.53, tide: 0 },
  { id: '15', label: '15 · Old Lighthouse', district: 'old-lighthouse',
    camera: { x: -310, y: 38, z: 100 }, target: { x: -259, y: 11, z: -18 },
    fov: 35, day: 0.29, tide: 0 },
  { id: '16', label: '16 · Rising tide',
    camera: { x: 264, y: 249, z: 284 }, target: { x: 0, y: 65, z: 0 },
    fov: 54, day: 0.43, tide: 49 },
] as const;
export function findBookmark(id: string): ArtBookmark | undefined {
  return ART_BOOKMARKS.find(bookmark => bookmark.id === id);
}
/**
 * Apply a bookmark's authored pose without an OrbitControls constraint or
 * pending damped drag silently moving the camera on the next update.
 */
export function applyBookmarkCamera(
  camera: PerspectiveCamera, orbit: OrbitControls, bookmark: ArtBookmark,
): void {
  const dx = bookmark.camera.x - bookmark.target.x;
  const dy = bookmark.camera.y - bookmark.target.y;
  const dz = bookmark.camera.z - bookmark.target.z;
  const distance = Math.hypot(dx, dy, dz);
  const polarAngle = distance === 0 ? 0 :
    Math.acos(Math.max(-1, Math.min(1, dy / distance)));
  orbit.maxPolarAngle = Math.max(Math.PI * 0.49, polarAngle + 0.02);
  orbit.minDistance = Math.min(orbit.minDistance, distance);
  orbit.maxDistance = Math.max(orbit.maxDistance, distance);

  // Consume any residual free-orbit damping before installing the saved pose.
  const damping = orbit.enableDamping;
  orbit.enableDamping = false;
  orbit.update();
  camera.position.set(bookmark.camera.x, bookmark.camera.y, bookmark.camera.z);
  camera.fov = bookmark.fov;
  camera.updateProjectionMatrix();
  orbit.target.set(bookmark.target.x, bookmark.target.y, bookmark.target.z);
  camera.lookAt(orbit.target);
  orbit.update();
  orbit.enableDamping = damping;
}
