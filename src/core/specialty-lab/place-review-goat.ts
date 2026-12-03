import type { Game } from '../Game';
import type { Vec3 } from '../../physics';

/** A paused inspection must refresh support without advancing the island. */
export function placeReviewGoat(game: Game, ground: Vec3, yaw: number): void {
  // teleport accepts a foot-level position, moves every rigid body and snaps
  // both interpolation snapshots. Adding the torso offset here would lift it twice.
  game.teleport(ground, yaw);
  const goat = game.goat;
  goat.resetForRespawn();
  goat.locomotion.setInput({
    x: 0, z: 0, cameraYaw: -yaw, sprint: false,
    canSprint: false, canClimb: false, canGlide: false, inWater: false,
    climbContact: null, acceptForwardSupport: undefined, safetyRail: undefined,
  });
  // Normal gameplay replaces groundHit on its next fixed tick. Paused review
  // has no next tick: the authored idle rig would use the previous road's plane.
  // Run the real support query at dt=0 after clearing pending traversal/actions.
  goat.locomotion.update(0);
}
