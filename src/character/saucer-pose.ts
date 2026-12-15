import type {Object3D} from 'three';
import type {GoatRagdoll,Vec3} from '../physics';

// The flight deck and its pilot bank around the same pivot. The character
// mesh starts at the soles, .83 local metres below the saucer centre.
export function placeSaucer(object:Object3D,goat:GoatRagdoll,position:Vec3):void {
  const velocity=goat.torso.linvel();
  object.position.copy(position);
  object.position.y-=.28*goat.size;
  object.scale.setScalar(goat.size);
  object.rotation.set(.045*Math.sin(goat.world.time*2)+velocity.z*.009,
    -goat.locomotion.heading,-velocity.x*.009);
}
