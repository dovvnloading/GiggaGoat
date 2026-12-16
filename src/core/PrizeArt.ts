import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

type P=[number,number,number];
const half=Math.PI/2;
export const ink=0x294358,cream=0xffebbe,gold=0xffbd52,coral=0xef755d,mint=0x8de4cb,blue=0x47889e;
/** Bake each toy's painted components into one draw call. */
export class ToyPaint {
  private pieces:T.BufferGeometry[]=[];
  constructor(private readonly fine=false) {}
  add(g:T.BufferGeometry,c:number,p:P=[0,0,0],scale:P=[1,1,1],rot:P=[0,0,0]):void{
    g.scale(...scale);g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)));g.translate(...p);
    const b=g.index?g.toNonIndexed():g;if(b!==g)g.dispose();
    const rgb=new T.Color(c),n=b.getAttribute('position').count,colors=new Float32Array(n*3);
    for(let i=0;i<n;i++)rgb.toArray(colors,i*3);
    b.setAttribute('color',new T.BufferAttribute(colors,3));this.pieces.push(b);
  }
  ball(c:number,p:P,s:P,rot:P=[0,0,0]):void{this.add(new T.SphereGeometry(1,this.fine?26:16,this.fine?15:10),c,p,s,rot);}
  box(c:number,p:P,s:P,rot:P=[0,0,0]):void{this.add(new RoundedBoxGeometry(...s,this.fine?2:1,Math.min(this.fine?.084:.055,Math.min(...s)*(this.fine?.21:.17))),c,p,[1,1,1],rot);}
  tube(c:number,p:P,r:number,h:number,r2=r):void{this.add(new T.CylinderGeometry(r,r2,h,this.fine?36:18),c,p);}
  ring(c:number,p:P,r:number,wire:number,rot:P=[half,0,0]):void{this.add(new T.TorusGeometry(r,wire,this.fine?11:8,this.fine?56:40),c,p,[1,1,1],rot);}
  rod(c:number,a:P,b:P,r:number):void{
    const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p);
    const g=new T.CylinderGeometry(r,r,d.length(),this.fine?16:10);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));
    this.add(g,c,p.lerp(q,.5).toArray() as P);
  }
  mesh(material:T.Material):T.Mesh{
    const geometry=mergeGeometries(this.pieces)!;this.pieces.forEach(g=>g.dispose());this.pieces.length=0;
    const m=new T.Mesh(geometry,material);m.castShadow=m.receiveShadow=true;return m;
  }
}
export function cargoArt(name:string,mat:T.Material):T.Mesh{
  const a=new ToyPaint();
  if(name==='plush sea monster'){
    a.ball(0x50b59b,[0,-.13,0],[.71,.48,.79]);a.ball(0xa5d7a5,[0,-.34,-.09],[.56,.33,.65]);
    a.ball(0x50b59b,[0,.36,-.46],[.284,.65,.28],[-.26,0,0]);a.ball(0x69c6a2,[0,.83,-.68],[.39,.32,.42]);
    a.ball(0xbadca4,[0,.73,-.96],[.33,.185,.29]);
    a.ball(0x50b59b,[0,.01,.79],[.18,.21,.42],[.43,0,0]);
    for(const s of [-1,1]){
      a.ball(0x4ca791,[s*.57,-.30,.04],[.39,.10,.21],[0,-s*.51,-s*.15]);
      a.ball(ink,[s*.29,.88,-.83],[.082,.094,.08]);a.ball(cream,[s*.329,.916,-.876],[.027,.029,.026]);
      a.ball(coral,[s*.317,.747,-.79],[.048,.035,.051]);
      a.ball(0x527970,[s*.119,.876,-1.086],[.028,.017,.032]);
      for(let i=0;i<4;i++)a.box(cream,[s*.635,-.11,.29-i*.15],[.023,.06,.017],[.36,0,0]);
    }
    for(let i=0;i<4;i++)a.ball(coral,[0,.32-i*.036,.05+i*.175],[.109,.18-.018*i,.106]);
    a.ring(gold,[0,.49,-.04],.14,.032,[0,0,0]);
  }else if(name==='water tower'){
    a.tube(0x82b6ba,[0,.17,0],.55,.67);a.tube(coral,[0,.59,0],.055,.23,.62);
    for(const y of [-.11,.35])a.ring(cream,[0,y,0],.55,.027);
    for(const i of [-1,1])for(const j of [-1,1])a.rod(0xaf805e,[i*.38,-.71,j*.38],[i*.28,-.12,j*.28],.052);
    a.rod(cream,[-.37,-.65,.35],[.29,-.16,.29],.026);
  }else if(name==='traffic cone'){
    a.box(ink,[0,-.51,0],[.84,.12,.84]);
    a.tube(coral,[0,-.015,0],.077,.97,.35);a.tube(cream,[0,.018,0],.169,.15,.213);
  }else if(name==='wheelie bin'){
    a.box(0x458477,[0,-.07,0],[.79,1.19,.75]);a.box(0x28665f,[0,.58,0],[.88,.13,.83],[-.045,0,0]);
    for(const s of [-1,1])a.ball(ink,[s*.36,-.61,.26],[.13,.15,.15]);
    a.box(mint,[0,.12,-.384],[.34,.22,.018]);
  }else{
    a.tube(0xb58b61,[0,-.30,0],.075,.91);a.box(blue,[0,.25,0],[.68,.50,.86]);
    a.ball(blue,[0,.47,0],[.34,.215,.43]);a.box(cream,[0,.26,-.44],[.37,.068,.02]);
    a.rod(coral,[.35,.25,.17],[.35,.80,.17],.025);a.box(coral,[.35,.74,.08],[.044,.15,.19]);
  }
  return a.mesh(mat);
}
export function trialArt(kind:string,mat:T.Material,index=0):T.Mesh{
  const a=new ToyPaint();
  if(kind==='chute'){
    a.tube(ink,[0,.06,0],1.56,.12);a.tube(blue,[0,.14,0],1.44,.07);
    for(let i=0;i<12;i++){
      const angle=i*Math.PI/6,x=Math.cos(angle),z=Math.sin(angle);
      a.rod(i%2?coral:cream,[x*1.34,.16,z*1.34],[x*1.57,.86,z*1.57],.057);
    }
    a.ring(gold,[0,.89,0],1.58,.074);a.ring(cream,[0,.22,0],1.37,.047);
  }else if(kind==='block'){
    const h=[1.45,2.05,1.72][index]!,c=[0xe3a164,0xada898,0xafc3ac][index]!;
    a.box(c,[0,h/2,0],[1.41,h,1.15]);a.box(0x966a51,[0,h,0],[1.49,.10,1.22]);
    for(let i=0;i<3;i++)for(let j=0;j<2;j++)a.box(i%2?gold:ink,[(j-.5)*.57,.30+i*(h-.43)/3,-.583],[.29,.215,.018]);
    a.rod(ink,[-.28,h+.05,0],[-.28,h+.43,0],.035);
  }else if(kind==='truck'){
    a.box(coral,[0,.46,0],[1.23,.61,2.0]);a.box(coral,[0,.87,-.64],[1.15,.60,.75]);
    a.box(blue,[0,.91,-1.02],[.91,.3,.02]);a.box(cream,[0,.76,.37],[.33,.11,1.26]);
    a.ball(gold,[0,1.23,-.64],[.13,.12,.13]);
    for(const s of [-1,1])for(const z of [-.63,.67])a.ball(ink,[s*.60,.25,z],[.115,.24,.24]);
  }else if(kind==='doughnut'){
    a.ring(0xc07c47,[0,0,0],2.02,.38,[0,0,0]);a.ring(0xfa8ca8,[0,0,.15],2.03,.30,[0,0,0]);
    for(let i=0;i<27;i++){const t=i*Math.PI*2/27;
      a.box([cream,mint,gold,blue][i%4]!,[Math.sin(t)*2.03,Math.cos(t)*2.03,.437],[.145,.046,.042],[0,0,i*2.4]);}
  }else if(kind==='lantern'){
    a.tube(ink,[0,.38,0],.085,.72);a.tube(cream,[0,.86,0],.17,.31);
    a.tube(blue,[0,1.08,0],.03,.16,.25);
  }else if(kind==='keeper'){
    for(let i=0;i<3;i++){const t=i*Math.PI*2/3;a.rod(0x987751,[Math.sin(t)*.56,.035,Math.cos(t)*.56],[Math.sin(t)*.12,1.05,Math.cos(t)*.12],.064);}
    a.tube(ink,[0,1.08,0],.20,.17);a.rod(gold,[-.38,1.14,0],[-.38,1.55,0],.055);
    a.rod(gold,[.38,1.14,0],[.38,1.55,0],.055);
    a.add(new T.CylinderGeometry(.42,.30,.68,22),blue,[0,1.59,0],[1,1,1],[Math.PI/2,0,0]);
    a.ring(gold,[0,1.59,.35],.414,.044,[0,0,0]);a.ball(0xffe489,[0,1.59,.344],[.391,.39,.07]);
    a.box(ink,[0,1.99,.24],[.83,.075,.53]);
  }else{
    a.tube(ink,[0,.095,0],.56,.17,.62);a.tube(blue,[0,.44,0],.17,.66,.29);a.tube(gold,[0,.79,0],.42,.11);
  }
  return a.mesh(mat);
}