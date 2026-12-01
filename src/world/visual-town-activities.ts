import * as T from 'three';
import { workshop } from './copper-claw-art';
import { HAUL_SECONDS, TownActivities, WATER_SECONDS } from './town-activities';
import { honey, iron, ivory, siteGround, teal, timber, type TownSite } from './town-details';
import type { IslandData } from './types';

const brass = 0xdfab55, rope = 0xc0a078;
const ease = T.MathUtils.smoothstep;
type Kit = ReturnType<typeof workshop>;
type Point3 = [number,number,number];
// Sweep a changing section along a centreline. Parallel-transported frames
// keep pointed joints and the tips of the pincers from twisting at a bend.
function tapered(kit:Kit,points:Point3[],radii:number[],color:number) {
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),false,'centripetal');
  const steps=(points.length-1)*6, sides=10, frames=curve.computeFrenetFrames(steps,false);
  const pos:number[]=[],indices:number[]=[];
  for(let i=0;i<=steps;i++){
    const t=i/steps,p=curve.getPointAt(t),u=t*(radii.length-1),k=Math.min(radii.length-2,Math.floor(u));
    const r=T.MathUtils.lerp(radii[k]!,radii[k+1]!,u-k);
    for(let j=0;j<sides;j++){
      const a=j*2*Math.PI/sides,q=p.clone()
        .addScaledVector(frames.normals[i]!,Math.cos(a)*r)
        .addScaledVector(frames.binormals[i]!,Math.sin(a)*r);
      pos.push(q.x,q.y,q.z);
      if(i){const k=i*sides+j,n=i*sides+(j+1)%sides;indices.push(k-sides,n-sides,n,k-sides,n,k);}
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(indices);g.computeVertexNormals();kit.part(g,color,0,0,0);
}

function shoreCrab(kit:Kit) {
  const vermilion=0xc15c3b, coral=0xdc7750, ochre=0xf5c088;
  // Broad at the shoulders, scalloped along the cheeks, tucked in at the tail.
  const outline=[[0,.132],[.054,.130],[.082,.145],[.106,.114],[.149,.117],[.16,.087],
    [.198,.085],[.186,.05],[.211,.041],[.19,.007],[.201,-.006],[.172,-.051],
    [.125,-.098],[.064,-.123],[0,-.131]];
  const rim=[...outline,...outline.slice(1,-1).reverse().map(([x,z])=>[-x!,z!])];
  const positions:number[]=[],index:number[]=[],rings=[[.70,.247],[1,.305],[.93,.338],[.66,.373],[.27,.390]];
  for(let row=0;row<rings.length;row++){
    const [radius,y]=rings[row]!;
    for(let j=0;j<rim.length;j++){
      const [x,z]=rim[j]!;positions.push(x!*radius!,y!,z!*radius!);
      if(row){const k=row*rim.length+j,n=row*rim.length+(j+1)%rim.length;
        index.push(k-rim.length,n-rim.length,n,k-rim.length,n,k);}
    }
  }
  const last=(rings.length-1)*rim.length;
  for(let j=1;j<rim.length-1;j++){index.push(last,last+j,last+j+1,0,j+1,j);}
  const shell=new T.BufferGeometry();shell.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  shell.setIndex(index);shell.computeVertexNormals();kit.part(shell,vermilion,0,0,0);
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){
      const z=.048-j*.046;
      tapered(kit,[[side*.133,.289,z],[side*(.222-j*.009),.286,z-.014],
        [side*(.249-j*.012),.238,z-.044-j*.009],[side*(.245-j*.013),.186,z-.075]], [.015,.014,.010,.002],coral);
    }
    tapered(kit,[[side*.128,.303,.066],[side*.20,.343,.101],[side*.257,.396,.134],
      [side*.258,.426,.166]],[.021,.026,.045,.047],coral);
    kit.oval(side*.255,.425,.163,.091,.083,.089,coral);
    tapered(kit,[[side*.258,.425,.16],[side*.269,.461,.173],[side*.258,.498,.194],
      [side*.230,.515,.202]],[.043,.034,.018,.0025],coral);
    tapered(kit,[[side*.251,.426,.17],[side*.221,.454,.189],[side*.217,.482,.202]],
      [.032,.021,.003],ochre);
    tapered(kit,[[side*.071,.330,.116],[side*.077,.362,.142]],[.012,.015],coral);
    kit.oval(side*.077,.367,.145,.025,.029,.024,0x302e2b);
    kit.oval(side*.075,.373,.155,.007,.006,.006,ivory);
    for(let j=0;j<3;j++)kit.oval(side*(.098+j*.016),.382-j*.004,.032-j*.018,.016,.009,.014,ochre);
  }
}

function benchFlowers(kit:Kit,i:number,row:number,variant:number) {
  const x=-1.02+i*.49,z=-.33+row*.43, species=(i+row+variant)%3;
  const h=.48+.12*((i+row)%3),lean=(i%2?1:-1)*.052;
  tapered(kit,[[x,.18,z],[x-lean*.25,h*.60,z],[x+lean*.4,h*.86,z+.018],[x+lean,h,z+.03]],
    [.015,.013,.010,.007],0x54744a);
  if(species===0){
    // A spire of foxgloves. Hollow flared bells turn alternately away from
    // the stem; the rolled lip and spotted throat read from pavement height.
    for(let j=0;j<6;j++){
      const side=j%2?1:-1,y=h-.21+j*.053,dx=side*(.064-j*.004),r=.069-j*.005;
      const bell=new T.LatheGeometry([[.004,.035],[r*.49,.03],[r*.81,.012],
        [r,-.034],[r*.98,-.056],[r*.85,-.060],[r*.71,-.038],[r*.26,.009],[.001,.01]]
        .map(([w,v])=>new T.Vector2(w!,v!)),16);
      bell.rotateZ(side*.64).rotateX(-.84);
      kit.part(bell,j%2?0xcc8099:0xb56b88,x+lean+dx,y,z+.056);
      kit.oval(x+lean+dx*1.18,y-.026,z+.094,.017,.019,.013,0xf7d8a8);
    }
  }else{
    const turns=species===1?13:9,ox=x+lean,oz=z+.033;
    for(let p=0;p<turns;p++){
      const angle=p/turns*Math.PI*2;
      const petal=new T.SphereGeometry(1,12,8);
      const pos=petal.attributes.position!;
      for(let k=0;k<pos.count;k++){
        const v=(pos.getY(k)+1)*.5;
        pos.setXYZ(k,pos.getX(k)*(.021+.010*v),v*.116,
          pos.getZ(k)*.012+.025*Math.sin(v*Math.PI)-.023*v*v);
      }
      petal.computeVertexNormals();petal.rotateZ(angle).rotateX(-.37);
      kit.part(petal,species===1?(p%2?0xf0a047:0xf3b760):(p%2?0xf2dfbe:0xffeccc),ox,h,oz);
    }
    kit.oval(ox,h+.006,oz+.018,.078,.065,.040,species===1?0x96663b:0xd5a24e);
  }
}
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
  const canProfile=[[.002,0],[.175,0],[.202,.016],[.209,.036],[.204,.054],
    [.205,.10],[.196,.33],[.183,.385],[.16,.412],[.131,.429],[.124,.424],[.124,.408]];
  kit.part(new T.LatheGeometry(canProfile.map(([r,y])=>new T.Vector2(r!,y!)),32),teal,0,0,0);
  hoop(kit,0,.052,0,.202,.009,brass,true);hoop(kit,0,.35,0,.192,.008,brass,true);
  kit.cone(0,.407,0,.125,.13,.014,iron,32);
  hoop(kit,-.20,.29,0,.15,.027,brass);
  tapered(kit,[[.147,.136,0],[.251,.188,0],[.366,.288,0],[.48,.413,0]],[.067,.052,.037,.025],teal);
  kit.part(new T.LatheGeometry([[.024,-.04],[.034,-.021],[.067,.014],[.071,.034],[.062,.045],[.001,.048]]
    .map(([r,y])=>new T.Vector2(r!,y!)),24).rotateZ(-.85),brass,.479,.410,0);
  const can=kit.finish('garden-watering-can',material);
  can.scale.setScalar(.78);can.rotation.order='YXZ'; can.rotation.y=Math.PI;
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
    benchFlowers(bloomsKit,i,row,site.variant);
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
    can.position.set(1.68+lift*(-.14-1.96*sweep),home+.028+(1.60-home-.028)*lift,.34);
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
      drop.position.set(muzzle.x-phase*.11+spread,muzzle.y-(muzzle.y-1.22)*phase*phase,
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
    trap.beam([.215*c,.07,.215*s],[.303*c,.265,.303*s],.024,.031,honey);
    if(i%4===0)trap.beam([.303*c,.265,.303*s],[0,.61,0],.017,.017,rope,true);
  }
  for(const [y,r] of [[.09,.226],[.17,.26],[.26,.303]] as const)hoop(trap,0,y,0,r,.013,0x806042,true);
  for(let ring=0;ring<6;ring++){
    const y=.087+ring*.028,r=.224+ring*.0132;
    const wicker=Array.from({length:48},(_,i)=>{
      const a=i*Math.PI/24,rad=r+.009*Math.cos(12*a+ring*Math.PI);
      return new T.Vector3(Math.cos(a)*rad,y,Math.sin(a)*rad);
    });
    trap.part(new T.TubeGeometry(new T.CatmullRomCurve3(wicker,true),72,.0075,5,true),
      ring%2?honey:0xb98553,0,0,0);
  }
  // A layer of seaweed supports the catch above the shallow wicker rim.
  trap.oval(0,.149,0,.435,.205,.38,0x647352);
  shoreCrab(trap);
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
