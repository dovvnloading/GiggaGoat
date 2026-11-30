/** Fit a rigid chassis to its axle contact patches. Local +X is across the axle.
 * Axle distances are signed along local Z, independent of the direction of travel. */
export function axleFooting(
  height: (x: number, z: number) => number, x: number, z: number, yaw: number,
  track: number, rear: number, front: number, frontTrack = track,
) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const sample = (u: number, v: number) => height(x + c * u + s * v, z - s * u + c * v);
  const rl = sample(-track, rear), rr = sample(track, rear);
  const fl = sample(-frontTrack, front), fr = frontTrack ? sample(frontTrack, front) : fl;
  const along = (fl + fr - rl - rr) / (2 * (front - rear));
  const across = ((rr - rl) * track + (fr - fl) * frontTrack) / (2 * (track ** 2 + frontTrack ** 2));
  const pitch = -Math.atan(along);
  return { y: (rl + rr) / 2 - along * rear, pitch, roll: Math.atan(across * Math.cos(pitch)) };
}
