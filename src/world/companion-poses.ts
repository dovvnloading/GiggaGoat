import * as THREE from 'three';
import { COMPANION_CAR_SEATS } from './companion-car-model';

export type CompanionId = keyof typeof COMPANION_CAR_SEATS;
export interface CompanionRig {
  chest: THREE.Object3D;
  head: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  forearmL: THREE.Object3D;
  forearmR: THREE.Object3D;
  thighL: THREE.Object3D;
  thighR: THREE.Object3D;
  shinL: THREE.Object3D;
  shinR: THREE.Object3D;
}

/** All islander GLBs put the hip joint .48 of their standing height above their soles. */
export const COMPANION_HIP_HEIGHT = .48;

/** Match the rendered chassis, including fixed-step interpolation, pitch and bank.
 * Figure and chassis roots share the world frame; the figure keeps its authored human height. */
export function seatCompanionFigure(figure: THREE.Object3D, id: CompanionId, height: number,
  chassis: THREE.Object3D): void {
  const seat = COMPANION_CAR_SEATS[id];
  figure.scale.setScalar(height);
  figure.position.set(seat.x * chassis.scale.x,
    seat.y * chassis.scale.y - COMPANION_HIP_HEIGHT * height, seat.z * chassis.scale.z)
    .applyQuaternion(chassis.quaternion).add(chassis.position);
  figure.quaternion.copy(chassis.quaternion);
}

/** A planted seated pose with a two-handed driver and an independently animated passenger.
 * Forearm hinge correction is shared with the standing crew renderer. */
export function poseCompanionRig(r: CompanionRig, id: CompanionId, time: number,
  curvature: number, acknowledgementAge: number): void {
  const breath = Math.sin(time * 1.9 + (id === 'beth' ? 0 : 2.2));
  // The low GT seat needs a forward footwell pose. A chair's vertical shins
  // put the real GLB's boots through the floor, especially on taller Skyler.
  const thigh = id === 'beth' ? -1.8 : -1.9;
  r.thighL.rotation.set(thigh, 0, -.035);
  r.thighR.rotation.set(thigh, 0, .035);
  r.shinL.rotation.set(.6, 0, 0);
  r.shinR.rotation.set(.6, 0, 0);
  r.chest.rotation.set(-.025 + .009 * breath, 0, 0);
  const greeting = acknowledgementAge >= 0 && acknowledgementAge < 1.6
    ? Math.sin(Math.PI * acknowledgementAge / 1.6) ** 2 : 0;
  if (id === 'beth') {
    const steer = THREE.MathUtils.clamp(curvature * 3.1, -.24, .24);
    // Fitted against the skinned palm vertices, with both palms on the wheel
    // rim and the elbows comfortably bent instead of hovering over the lap.
    r.armL.rotation.set(-.820 + steer * .15, .1, -.570 - steer * .25);
    r.armR.rotation.set(-.804 - steer * .15, -.1, .579 - steer * .25);
    r.forearmL.rotation.set(-.818, 0, 0);
    r.forearmR.rotation.set(-.825, 0, 0);
    r.head.rotation.set(.025 * breath + greeting * .10, steer * .35, 0);
  } else {
    r.armL.rotation.set(-.18, 0, -.27 + greeting * 1.18);
    r.armR.rotation.set(-.22, 0, .27);
    r.forearmL.rotation.set(-.82 - greeting * .45, 0,
      greeting > 0 ? greeting * (.17 + .12 * Math.sin(acknowledgementAge * 17)) : 0);
    r.forearmR.rotation.set(-.86, 0, 0);
    r.head.rotation.set(.025 * breath, -.18 + .12 * Math.sin(time * .43), -.018);
  }
}
