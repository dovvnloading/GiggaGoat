import * as THREE from 'three';
import { COMPANION_CAR_SEATS, STEERING_WHEEL } from './companion-car-model';

export type CompanionId = keyof typeof COMPANION_CAR_SEATS;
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

/** The middle of the steering wheel, measured from the driver's hip point in coachwork metres. */
export const companionWheel = { at: new THREE.Vector3(...STEERING_WHEEL.at).sub(COMPANION_CAR_SEATS.beth), tilt: STEERING_WHEEL.tilt, radius: STEERING_WHEEL.radius, tube: STEERING_WHEEL.tube };
/** How far the wheel is turned towards the driver's left on a bend, in radians. Curvature is per metre, positive to the left. */
export const companionSteer = (curvature: number): number => THREE.MathUtils.clamp(curvature * 5, -.5, .5);
