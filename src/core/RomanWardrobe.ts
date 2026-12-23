import type * as T from 'three';
import type { WearableId } from './Keepsakes';

// Relative to the brow, upper chest or flight harness. Each pack keeps its
// authored local coordinates, including moving parts and particle outlets.
type Cut = [x:number,y:number,z:number,width:number,height:number,depth:number,pitch?:number,roll?:number];
export const romanCuts:Record<WearableId,Cut> = {
  'burp-helmet': [0,-.016,0,.636,.681,.69,-.04],
  'plunger-crown': [0, .039,0,.59,.704,.67,-.086,.083],
  'egg-beret': [-.006,.066,0,.69,.73,.78,-.051,-.15],
  'pickle-crown': [0,-.009,0,.68,.68,.796,-.022],
  'beacon-crown': [0,-.004,0,.758,.717,.86,.055],
  'pinwheel-cap': [0,-.013,0,.72,.823,.806,-.045],
  'harbour-cap': [0,-.012,0,.745,.859,.848,.036],
  'saltwind-goggles': [0,-.054,-.115,.522,.496,1.027,-.04],
  'pants-medal': [.086,.035,.034,.48,.48,.47,0,-.13],
  'backstage-rosette': [.088,.038,.034,.52,.52,.49,0,.105],
  'lamp-charm': [0,-.024,.008,.533,.537,.52,.255],
  'sneeze-tank': [0,-.168,.179,.632,.72,.70,.05],
  'whoopee-pack': [0,.01,.084,.628,.724,.754,1.44],
  'laundry-monster': [0,-.182,.176,.69,.74,.75,.058],
  'soda-jumper': [0,-.087,.127,.733,.85,.837,.32],
  'chalk-saddle': [0,.042,.124,.61,.83,.954,1.18],
  'crane-winch': [0,.03,.079,.766,.828,.898,1.25],
  'scratch-deck': [0,.052,.066,.816,.765,.896,1.17],
  'meteor-mail': [0,-.122,.113,.803,.936,.856,.19],
  'bubble-organ': [0,-.161,.123,.754,.733,.771,.126],
  'honey-panniers': [0,.046,.16,.63,.75,.836,.14],
  'dispatch-satchel': [0,.059,.165,.646,.767,.78,.062],
  'surveyor-roll': [0,-.114,.082,.737,.84,.857,.42],
  'chef-tower': [0,-.012,0,.72,.78,.80,.03],
  'captain-bicorne': [0,-.006,0,.745,.76,.83,.02],
  'astro-bubble': [0,-.012,0,.74,.74,.8,.02],
  'party-afro': [0,-.03,.01,.78,.78,.86],
  'clam-crown': [0,-.006,0,.745,.78,.83,.02],
  'goat-chain': [0,.075,.03,.62,.62,.52],
  'flower-lei': [0,.075,.03,.66,.64,.54],
  'hero-cape': [0,.05,.105,.8,.72,.98,1.36],
  'butterfly-wings': [0,-.03,.09,.86,.86,.86,1.42],
  // Upright dorsal costumes run down the back, with their tails past the belt.
  'ghost-sheet': [0,0,0,1,1,1],
  'wreck-a-rex': [0,0,0,1,1,1],
  'slime-sling': [0,0,0,1,1,1],
  'land-shark': [0,0,0,1,1,1],
  // The active claw ship has its own flying rig. This mount is the folded kit.
  'ufo-claw': [0,0,.223,.231,.21,.231,1.57],
};
const hoods = {
  'ghost-sheet': [0,0,0,1,1,1],
  'wreck-a-rex': [0,0,0,1,1,1],
  'land-shark': [0,0,0,1,1,1],
} satisfies Record<string,Cut>;

export function tailor(mesh:T.Object3D,cut:Cut):void {
  const [x,y,z,w,h,d,pitch=0,roll=0]=cut;
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  mesh.rotation.set(pitch,0,roll);
}
export function fitHood(mesh:T.Object3D,id:keyof typeof hoods,roman:boolean,rigged:boolean):void {
  if(roman) tailor(mesh,hoods[id]);
  else {
    mesh.rotation.set(rigged?(id==='land-shark'?.135:id==='ghost-sheet'?.108:.081):0,0,0);
    mesh.position.set(0,rigged?-.14:.105,rigged?.53:.032);
    mesh.scale.setScalar(id==='land-shark' && rigged ? .96 : 1);
  }
}
