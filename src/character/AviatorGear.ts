import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {Tailor, type Point} from './CostumeTailor';

// Strap leather, padded back and keeper tabs. The original atlas UVs preserve
// the differences between leather, linen, brass and painted metal.
const palettes={
  'whoopee-pack':[0xb03663,0x502b53,0xff9da5],
  'chalk-saddle':[0x137881,0x213f59,0xffc759],
  'crane-winch':[0x344a58,0x296367,0xffbc3c],
  'scratch-deck':[0x853f72,0x3f2c56,0xfb8368],
  'bubble-organ':[0x147a87,0x263763,0xf48f9c],
  'honey-panniers':[0xb56631,0x673a3d,0xffca54],
  'dispatch-satchel':[0x35557b,0x213953,0xdb4e47],
  'surveyor-roll':[0x286957,0x2e5261,0xd89c54],
  'ufo-claw':[0x3d547e,0x392c5f,0x6df9db]
} as const;
const brass=0xe9b85e, porcelain=0xffefc2, midnight=0x25243b, coral=0xf35c54;
const {cos,sin,PI}=Math;

// Coordinates below are millimetres on the front of the left strap. Keeping
// this patch below the brass buckle leaves room for the lantern and medals.
function attachment(id:string,strap:number,back:number,trim:number){
  const b=new Tailor();
  // Assign each component a finish in the same four-swatch atlas as the pack.
  function add(g:T.BufferGeometry,c:number,swatch=1){
    const i=b.uv.length,uv=g.getAttribute('uv');
    b.part(g,c);
    for(let k=0;k<uv.count;k++){
      b.uv[i+2*k]=.5*(swatch%2)+.008+.484*T.MathUtils.clamp(uv.getX(k),0,1);
      b.uv[i+2*k+1]=(swatch>=2?.508:.008)+.484*T.MathUtils.clamp(uv.getY(k),0,1);
    }
  }
  function plaque(x:number,y:number,z:number,w:number,h:number,d:number,c:number,angle=0,swatch=1){
    const r=Math.min(5,w*.22,h*.22);
    const pts:number[][]=[[-w/2+r,-h/2],[w/2-r,-h/2],[w/2,-h/2+r],[w/2,h/2-r],
      [w/2-r,h/2],[-w/2+r,h/2],[-w/2,h/2-r],[-w/2,-h/2+r]];
    const shape=new T.Shape(pts.map(([a,u])=>new T.Vector2(a,u)));
    const g=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});
    // Scale the planar UVs back from millimetres before mapping the atlas.
    const uv=g.getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setXY(i,.5+uv.getX(i)/w,.5+uv.getY(i)/h);
    add(g.rotateZ(angle).translate(x,y,z-d*.5),c,swatch);
  }
  function dial(x:number,y:number,z:number,r:number,h:number,c:number,sides=24){
    add(new T.CylinderGeometry(r,r,h,sides).rotateX(PI/2).translate(x,y,z),c,c===brass?0:1);
  }
  function ring(x:number,y:number,z:number,r:number,t:number,c:number){
    add(new T.TorusGeometry(r,t,6,24).translate(x,y,z),c,c===brass?0:1);
  }
  function wire(points:Point[],r:number,c:number){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    add(new T.TubeGeometry(path,points.length*2,r,6),c,c===brass?0:1);
  }
  const button=(x:number,y:number,z:number,r:number,c:number)=>dial(x,y,z,r,3,c,10);

  // Fold the carrier behind the keeper so that even an open hook has an anchor.
  plaque(0,17,-15,36,89,18,strap,0,3);
  plaque(0,52,-6,43,10,6,trim,0,3);
  for(const x of [-14,14])button(x,52,-2,3,brass);
  switch(id){
    case 'whoopee-pack': {
      dial(0,2,-6,40,16,back);
      dial(0,2,3,35,5,porcelain);
      ring(0,2,5,35,3,trim);
      for(let i=-3;i<=3;i++){
        const a=i*.55;
        plaque(25*sin(a),2+25*cos(a),6,4,9,2,i>1?coral:midnight,-a);
      }
      wire([[-6,-4,9],[15,16,9]],3,coral);
      button(0,2,11,6,strap);
      plaque(0,-16,6,24,6,2,strap);
      break;
    }
    case 'chalk-saddle': {
      plaque(0,-12,-4,78,55,16,back,0,3);
      for(const [i,c] of [0xfa7c91,0x79d6cb,0xffcf58].entries()){
        const x=(i-1)*23,h=i===1?18:12;
        add(new T.CylinderGeometry(8,9,52,10).translate(x,h,3),c,2);
        add(new T.CylinderGeometry(9,9,9,10).translate(x,h-5,3),porcelain,2);
      }
      plaque(0,-21,10,78,35,7,strap,0,3);
      plaque(0,-8,15,78,6,4,trim);
      for(let i=-3;i<=3;i++)plaque(10*i,-32,14,6,2,2,porcelain);
      break;
    }
    case 'crane-winch': {
      plaque(0,19,-6,65,40,20,trim);
      for(const x of [-20,0,20])plaque(x,18,5,10,32,3,midnight,-.45);
      wire([[0,3,-2],[0,-11,0],[-14,-23,4],[-11,-38,6],[7,-41,6],[14,-26,6]],6,brass);
      wire([[0,-10,3],[14,-29,5]],2,back);
      button(0,3,7,7,midnight);
      break;
    }
    case 'scratch-deck': {
      dial(0,0,-6,41,17,trim);
      dial(0,0,3,38,5,midnight);
      for(const r of [20,27,33])ring(0,0,6,r,1.15,0x706186);
      dial(0,0,7,14,4,0xffb447);
      button(0,0,10,4,porcelain);
      wire([[30,27,7],[31,14,11],[27,-2,11],[20,-10,11]],2.7,porcelain);
      plaque(20,-10,12,8,13,5,trim,-.62);
      break;
    }
    case 'bubble-organ': {
      plaque(0,-18,-6,77,37,20,back,0,3);
      for(let i=0;i<5;i++)plaque(14*(i-2),-18,6,12,28,5,porcelain);
      for(const x of [-21,-7,21])plaque(x,-12,10,7,16,5,midnight);
      for(const [x,y,r] of [[-21,14,11],[1,23,15],[23,11,8]] as const){
        wire([[x,-4,-2],[x,y,-2]],4,brass);
        dial(x,y,3,r,7,0x53d1ce);
        ring(x,y,6,r,2.5,trim);
        button(x-r*.36,y+r*.36,8,3,porcelain);
      }
      break;
    }
    case 'honey-panniers': {
      dial(0,1,-6,43,16,brass,6);
      dial(0,1,4,37,5,back,6);
      for(const s of [-1,1])
        b.oval([s*13,9,8],[13,17,5],porcelain,[0,0,-s*.63],12);
      b.oval([0,-4,11],[13,21,6],trim,[0,0,0],12);
      for(const y of [-13,-3])plaque(0,y,17,22,5,3,midnight);
      dial(0,13,15,10,6,midnight,14);
      for(const x of [-4,4])button(x,14,19,2,porcelain);
      break;
    }
    case 'dispatch-satchel': {
      plaque(0,0,-6,82,62,18,trim,0,3);
      plaque(0,0,4,73,49,6,porcelain,0,2);
      for(const s of [-1,1]){
        wire([[s*34,21,8],[0,-5,8]],2,strap);
        wire([[s*34,-21,8],[s*8,0,8]],1.5,strap);
      }
      dial(0,-4,10,11,6,trim,16);
      button(0,-4,14,5,brass);
      break;
    }
    case 'surveyor-roll': {
      dial(0,0,-6,41,16,back);
      dial(0,0,3,37,5,porcelain);
      ring(0,0,5,36,3,brass);
      for(let i=0;i<8;i++){
        const a=i*PI/4;
        plaque(29*sin(a),29*cos(a),6,4,i%2?5:9,2,back,-a);
      }
      for(const s of [-1,1]){
        const needle=new T.ConeGeometry(7,27,6).rotateZ(s===1?-.43:PI-.43);
        add(needle.translate(5.63*s,12.27*s,10),s===1?coral:strap);
      }
      button(0,0,17,5,brass);
      break;
    }
    case 'ufo-claw': {
      dial(0,0,-6,41,17,strap);
      dial(0,0,4,36,5,back);
      ring(0,0,6,35,2,trim);
      b.oval([0,5,6],[16,15,9],trim,[0,0,0],14);
      b.oval([0,-4,12],[30,9,6],brass,[0,0,0],16);
      for(const x of [-15,0,15])button(x,-4,18,3,midnight);
      button(-16,18,8,3,porcelain);
      button(23,9,8,2,porcelain);
      break;
    }
  }
  const indexed=b.finish();
  const front=indexed.toNonIndexed();
  indexed.dispose();
  // Cant the plate to follow the roll of the jacket across the rib cage.
  return front.scale(.001,.001,.001).rotateY(PI+.14).translate(-.113,-.046,-.309);
}

// The jacket flares over the hip pockets. Carry the lower ends of the leather
// runs forward with the keepers and stitching, rolling the webbing back in
// towards the sides as it disappears underneath the arms.
function fitWaist(p:T.BufferAttribute|T.InterleavedBufferAttribute,i:number){
  const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
  if(y>.17||z>-.15)return;
  const rise=T.MathUtils.clamp((.149-y)/.213,0,1);
  const turn=T.MathUtils.clamp((-.064-y)/.073,0,1);
  const edge=T.MathUtils.clamp(x-(.118+.05*turn),-.026,.026);
  const lift=.004+.022*rise+.023*turn-edge*(.18*rise+.45*turn);
  p.setZ(i,z-lift*T.MathUtils.smoothstep(-z,.15,.209));
}

/** Preserve the shared harness and keep each equipped variant a single draw. */
export function aviatorHarness(id:string,base:T.BufferGeometry):T.BufferGeometry{
  if(!Object.hasOwn(palettes,id))return base.clone();
  const [strap,back,trim]=palettes[id as keyof typeof palettes];
  const detail=attachment(id,strap,back,trim);
  const result=mergeGeometries([base,detail])!;
  detail.dispose();
  const dyes=new Map([
    [0x75452e,new T.Color(strap)],[0x304d62,new T.Color(back)],
    [0xb8824d,new T.Color(trim)],[0x367e82,new T.Color(trim)]
  ]);
  const rgb=result.getAttribute('color'),src=new T.Color();
  const pos=result.getAttribute('position');
  for(let i=0;i<base.getAttribute('position').count;i++){
    fitWaist(pos,i);
    const dye=dyes.get(src.fromBufferAttribute(rgb,i).getHex());
    if(dye)rgb.setXYZ(i,dye.r,dye.g,dye.b);
  }
  result.computeBoundingBox();result.computeBoundingSphere();
  return result;
}
