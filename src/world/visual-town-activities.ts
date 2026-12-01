import * as T from 'three';
import { workshop } from './copper-claw-art';
import { HAUL_SECONDS, TownActivities, WATER_SECONDS } from './town-activities';
import { honey, iron, ivory, siteGround, teal, timber, type TownSite } from './town-details';
import type { IslandData } from './types';

const brass = 0xdfab55, rope = 0xc0a078;
const ease = T.MathUtils.smoothstep;
type Kit = ReturnType<typeof workshop>;
function hardcover(kit:Kit,x:number,y:number,z:number,color:number) {
  kit.box(x,y+.046,z,.396,.065,.259,ivory);
  for (const dy of [.009,.087]) kit.box(x,y+dy,z,.42,.018,.278,color);
  kit.box(x-.204,y+.048,z,.023,.085,.278,color);
  kit.box(x-.15,y+.099,z,.012,.005,.265,brass);
  kit.box(x+.028,y+.100,z,.086,.006,.086,brass,0,Math.PI/4);
  kit.box(x+.028,y+.104,z,.048,.005,.048,color,0,Math.PI/4);
  kit.box(x+.107,y+.047,z+.142,.041,.007,.054,0xbc5845);
}

/** A sling suspends the same edition against the flank from the animated back mount. */
export function borrowedBook(color:number,material:T.Material) {
  const kit=workshop();
  hardcover(kit,0,0,0,color);
  for(const x of [-.14,.14]) {
    kit.box(x,.109,0,.032,.012,.279,timber);
    kit.beam([x,.106,-.135],[x,-.004,-.184],.028,.023,timber);
  }
  const cover=kit.finish('borrowed-library-book',material);
  // Local +Z points toward the rump. Turn the jacket outward and the spine toward the nose.
  cover.rotation.set(1.34,Math.PI/2,0,'YXZ');
  cover.position.set(.305,-.20,.18);
  const rig=new T.Group(), straps=workshop();
  for(const z of [.04,.32]){
    straps.beam([-.22,-.10,z],[0,.008,z],.027,.031,timber);
    straps.beam([0,.008,z],[.235,-.085,z],.027,.031,timber);
    straps.beam([.235,-.085,z],[.303,-.18,z],.027,.031,timber);
  }
  rig.add(straps.finish('library-sling',material),cover);
  return rig;
}

export function releaseBook(rig:T.Group) {
  rig.removeFromParent();rig.traverse(object=>{if(object instanceof T.Mesh)object.geometry.dispose();});
}
function hoop(kit: Kit, x:number,y:number,z:number, radius:number, tube:number, color:number, horizontal=false) {
  const shape = new T.TorusGeometry(radius,tube,5,16);
  if (horizontal) shape.rotateX(Math.PI/2);
  kit.part(shape,color,x,y,z);
}

function exchange(site:TownSite, state:TownActivities, material:T.Material) {
  const group = new T.Group();
  const shelf = state.shelves.get(site.id)!;
  let order = '', stack: T.Mesh | undefined;
  const update = () => {
    const key = shelf.join('|');
    if (order === key) return;
    if (stack) { stack.removeFromParent(); stack.geometry.dispose(); stack = undefined; }
    order = key;
    if (!shelf.length) return;
    const kit = workshop();
    for (const [i,book] of shelf.entries()) {
      const x = .77 + i%2*.52, y = .511+Math.floor(i/2)*.097, z = .18;
      const color = state.volumes.get(book)![1];
      hardcover(kit,x,y,z,color);
    }
    stack=kit.finish('exchange-copies',material); group.add(stack);
  };
  update();
  return {group,update};
}

function nursery(island:IslandData, site:TownSite, state:TownActivities, material:T.Material) {
  const group = new T.Group(), kit = workshop();
  kit.cone(0,.21,0,.19,.22,.42,teal,12);
  kit.cone(0,.424,0,.18,.195,.035,ivory,12); kit.cone(0,.444,0,.127,.127,.009,iron);
  hoop(kit,-.20,.29,0,.15,.027,brass);
  kit.beam([.14,.14,0],[.47,.41,0],.069,.069,teal,true);
  kit.oval(.49,.43,0,.12,.075,.105,brass);
  const can=kit.finish('garden-watering-can',material);
  can.rotation.order='YXZ'; can.rotation.y=Math.PI;
  group.add(can);
  // A nursery's hand-operated watering trolley. The guide sits over the actual
  // pots, with the can tethered to the moving carriage even when parked.
  const rail=workshop(), guideY=2.42;
  for(const x of [-1.20,1.20]){
    rail.beam([x,1.91,-.55],[x,guideY,-.55],.072,.072,teal);
    rail.beam([x,guideY,-.55],[x,guideY,.34],.072,.072,teal);
    rail.beam([x,2.10,-.55],[x,guideY,.16],.040,.040,iron);
  }
  rail.beam([-.92,guideY,.34],[2.05,guideY,.34],.077,.080,iron);
  for(const x of [-.94,2.06])rail.box(x,guideY,.34,.071,.155,.13,brass);
  group.add(rail.finish('watering-trolley-rail',material));
  const block=workshop();block.box(0,-.03,0,.19,.091,.14,teal);
  for(const x of [-.055,.055])hoop(block,x,.033,.068,.046,.016,brass);
  const carriage=block.finish('watering-trolley',material);group.add(carriage);
  const cableKit=workshop();cableKit.cone(0,.5,0,.012,.012,1,rope,6);
  const cable=cableKit.finish('watering-can-tether',material);group.add(cable);
  const bloomsKit=workshop();
  for (let i=0;i<5;i++) for(let row=0;row<2;row++) {
    const x=-1.02+i*.49,z=-.33+row*.43,h=.46+.11*((i+row)%3);
    bloomsKit.beam([x,.18,z],[x+.033,h,z],.021,.021,0x467340,true);
    for (let j=0;j<5;j++) {
      const a=j*2*Math.PI/5, hue=[0xe38565,0xf1ce73,0xba86aa][(site.variant+i+row)%3]!;
      bloomsKit.oval(x+.033+.078*Math.cos(a),h+.065*Math.sin(a),z+.018,.11,.105,.072,hue);
    }
    bloomsKit.oval(x+.033,h,z+.054,.084,.078,.04,brass);
  }
  const blooms=bloomsKit.finish('bench-in-bloom',material);blooms.position.y=.924;group.add(blooms);
  const spray=new T.InstancedMesh(new T.IcosahedronGeometry(.021,0),material,18);
  // The shared vertex-painted material expects a color attribute on the droplets too.
  const count=spray.geometry.attributes.position!.count, colors=new Float32Array(count*3);
  const blue=new T.Color(0x8bd6df);
  for(let i=0;i<count;i++)blue.toArray(colors,i*3);
  spray.geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  spray.name='watering-spray'; spray.frustumCulled=false; group.add(spray);
  const home=siteGround(island,site,1.68,.34), muzzle=new T.Vector3(), pin=new T.Vector3(), drop=new T.Object3D();
  function update(time:number) {
    const age=time-(state.wateredAt.get(site.id)??-Infinity), active=age>=0 && age<WATER_SECONDS;
    const lift=active ? ease(age,0,.78)*(1-ease(age,3.39,WATER_SECONDS)) : 0;
    const pour=active ? ease(age,.82,1.2)*(1-ease(age,3.02,3.35)) : 0;
    const sweep=active ? ease(age,1.28,2.98) : 0;
    can.position.set(1.68+lift*(-.14-1.91*sweep),home+(1.60-home)*lift,.34);
    can.rotation.z=-.98*pour;
    can.updateMatrix();pin.set(-.20,.44,0).applyMatrix4(can.matrix);
    carriage.position.set(pin.x,guideY,.34);
    cable.position.copy(pin);cable.scale.y=guideY-.055-pin.y;
    blooms.visible=state.gardens.has(site.id);
    // On a second watering the already open flowers stay open.
    blooms.scale.y=state.wateredAt.has(site.id) && state.firstBloomAt.get(site.id)===state.wateredAt.get(site.id)
      ? .43+.57*ease(age,1.45,3.4) : 1;
    spray.visible=pour>.03;
    if(!spray.visible)return;
    muzzle.set(.52,.435,0).applyMatrix4(can.matrix);
    for(let i=0;i<spray.count;i++){
      const phase=(age*2.45+i/spray.count)%1, spread=Math.sin(i*2.4)*phase*.08;
      drop.position.set(muzzle.x-phase*.42+spread,muzzle.y-(muzzle.y-1.22)*phase*phase,
        muzzle.z-phase*.24+phase*.055*Math.cos(i*2.4));
      drop.scale.setScalar(pour);drop.scale.y*=1.7;drop.updateMatrix();spray.setMatrixAt(i,drop.matrix);
    }
    spray.instanceMatrix.needsUpdate=true;
  }
  return {group,update};
}

function netHauler(island:IslandData,site:TownSite,state:TownActivities,material:T.Material) {
  const group=new T.Group(), frame=workshop();
  const drumX=1.70, basketX=.96, z=.37, top=2.08, base=siteGround(island,site,basketX,z)+.028;
  frame.beam([basketX,2.21,-.22],[basketX,2.21,z],.09,.08,iron);
  frame.beam([1.98,1.54,-.22],[drumX,1.54,z],.09,.09,iron);
  hoop(frame,basketX,top+.017,z,.089,.024,iron);
  frame.beam([basketX+.054,top+.072,z],[drumX,1.54,z],.033,.033,rope,true);
  group.add(frame.finish('pulley-and-cork-line',material));
  const wheel=workshop();hoop(wheel,0,0,0,.18,.033,teal);
  for(let i=0;i<3;i++){const a=i*2*Math.PI/3;wheel.beam([0,0,0],[.18*Math.cos(a),.18*Math.sin(a),0],.029,.029,brass);}
  wheel.beam([.17,0,-.012],[.17,0,.14],.053,.053,honey,true);
  const crank=wheel.finish('harbor-handwheel',material);crank.position.set(drumX,1.54,z+.033);group.add(crank);
  const trap=workshop();
  trap.cone(0,.046,0,.23,.21,.088,timber,12);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,c=Math.cos(a),s=Math.sin(a);
    trap.beam([.215*c,.07,.215*s],[.303*c,.36,.303*s],.034,.042,honey);
    if(i%4===0)trap.beam([.303*c,.36,.303*s],[0,.61,0],.021,.021,rope,true);
  }
  for(const [y,r] of [[.13,.24],[.25,.275],[.35,.303]] as const)hoop(trap,0,y,0,r,.019,teal,true);
  trap.oval(0,.22,0,.32,.145,.19,0xc95d40);
  for(const side of [-1,1]){
    for(let j=0;j<3;j++)trap.beam([side*.092,.20,j*.052-.055],[side*(.16+j*.012),.137,j*.064-.07],.025,.025,0xac4a36);
    trap.beam([side*.11,.23,.065],[side*.19,.33,.094],.039,.039,0xd36b47);
    trap.oval(side*.187,.344,.098,.102,.086,.067,0xe17852);
    trap.oval(side*.065,.287,.074,.031,.04,.028,iron);
  }
  const basket=trap.finish('crab-basket',material);group.add(basket);
  const lineKit=workshop();lineKit.cone(0,.5,0,.016,.016,1,rope,6);
  const line=lineKit.finish('basket-rope',material);group.add(line);
  function update(time:number){
    const age=time-(state.hauledAt.get(site.id)??-Infinity);
    const lift=age>=0 && age<HAUL_SECONDS ? ease(age,0,1.9)*(1-ease(age,3.85,HAUL_SECONDS)) : 0;
    basket.position.set(basketX,base+lift*.88,z);
    const knot=basket.position.y+.61;
    line.position.set(basketX,knot,z);line.scale.y=top-knot;
    crank.rotation.z=lift*Math.PI*3.6;
  }
  return {group,update};
}

export function buildTownActivity(island:IslandData,site:TownSite,state:TownActivities,material:T.Material) {
  switch(site.kind){
    case 'books': return exchange(site,state,material);
    case 'seedlings': return nursery(island,site,state,material);
    case 'nets': return netHauler(island,site,state,material);
  }
}
