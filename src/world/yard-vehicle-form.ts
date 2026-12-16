import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { formPanels, type Form } from './panel-form';
import { PaintedTrim } from './painted-trim';

const ease=T.MathUtils.smoothstep;
type Axle = readonly [outside:number, height:number, z:number, thickness:number, offset?:number];
const wheels:Record<string,readonly Axle[]>={
  tractor:[[.256,.148,.332,.137],[.305,.239,-.261,.184]],
  loader:[[.268,.109,.167,.117],[.336,.177,-.278,.152]],
  truck:[[.219,.109,.285,.123],[.219,.109,-.232,.123]],
  delivery:[[.185,.092,.318,.091],[.185,.092,-.18,.091]],
  harvestCart:[[.333,.175,.127,.068]],farmWagon:[[.321,.168,.104,.064]],
  'works-hose-cart':[[.398,.164,-.149,.086,-.076]],
  'works-generator-trailer':[[.306,.139,-.264,.096]],
  'town-hand-truck':[[.263,.146,-.119,.088]],
  'fair-candyfloss-cart':[[.335,.123,.031,.068,-.036]],
  'town-espresso-cart':[[.334,.077,-.112,.044],[.334,.077,.175,.044]],
};

function profile(model:string):Form {
  const small=model==='canoe'||model==='skiff';
  const sail=model==='harborSailboat';
  const loader=model==='loader',farm=model==='tractor'||loader;
  return p=>{
    const {x,y,z}=p, a=Math.abs(x);
    if(small){
      // Rocker and sheer, with a fuller midship section below the gunwale.
      const end=Math.min(1,Math.abs(z)/(model==='canoe'?.5:.432));
      p.y+=(model==='canoe'?.082:.055)*end**2.7;
      p.x*=1+.104*Math.sin(Math.min(1,y/.22)*Math.PI)-.137*end**2;
      p.z*=1.038;
    }else if(sail||model==='harborFishingBoat'){
      const bow=ease(z,.191,.493);
      const deck=ease(y,.04,.213);
      p.y+=.063*bow**2*deck+.021*(1-ease(z,-.5,-.244))*deck;
      p.x*=1+.139*Math.sin(deck*Math.PI)-.129*bow;
      p.z+=.054*bow*(deck-1);
      if(sail){
        // The foot and head stay on the spar while the belly fills with wind.
        p.x+=.094*ease(y,.367,.656)*(1-ease(y,.657,1.032))*ease(Math.abs(z-.061),.014,.221);
      }else{
        p.z-=.052*ease(y,.271,.417)*ease(z,.077,.276);
        p.y-=.028*ease(y,.33,.441)*ease(a,.079,.222);
      }
    }else if(model==='harvestCart'||model==='farmWagon'){
      const height=ease(y,.162,.454);
      p.x*=.956+.139*height;
      p.y+=.021*height*(z-.1)**2*6;
      if(model==='farmWagon')p.y+=.034*ease(y,.388,.603)*(1-ease(a,.02,.221));
    }else if(farm||model==='delivery'||model==='truck'){
      const top=loader?.604:farm?.706:model==='delivery'?.482:.484;
      const cab=ease(y,top-.217,top);
      const hood=ease(z,loader?.133:.27,loader?.39:.468)*ease(y,.104,.309);
      const shoulder=Math.min(1,a/(farm?.147:.194))**3;
      p.z-=.059*hood*shoulder+.043*cab*ease(z,farm?-.174:.114,farm?.136:.334);
      p.x*=1-.152*cab-.129*hood;
      p.y-=.042*cab*shoulder+.037*hood*(1+shoulder*.6);
      if(loader)p.z-=.041*Math.sin(Math.PI*ease(y,0,.283))*ease(z,.282,.434);
    }else if(model==='town-hand-truck'){
      p.z-=.062*ease(y,.437,.86);
      p.x*=1-.117*ease(y,.554,.987);
    }else if(model==='works-hose-cart'){
      p.z-=.059*ease(y,.619,.884);
      p.y+=.035*ease(y,.708,.878)*(1-ease(Math.abs(x+.076),.023,.318));
    }else if(model==='works-generator-trailer'){
      p.x*=1-.126*ease(y,.431,.599);
      p.y-=.047*ease(y,.43,.59)*ease(a,.086,.223);
      p.z+=.033*ease(a,.104,.215)*ease(y,.2,.54);
    }else if(model==='fair-candyfloss-cart'){
      p.x*=.786+.214*ease(y,.159,.469);
      p.z*=.823+.177*ease(y,.159,.455);
      p.y+=.034*ease(y,.241,.443)*ease(a,.124,.341);
    }else if(model==='town-espresso-cart'){
      p.x*=.884+.116*ease(y,.143,.598);
      p.z-=.049*ease(a,.201,.341)*ease(y,.211,.561);
      p.y-=.048*ease(y,.778,.933)*ease(a,.074,.301);
    }
  };
}

function smallHull(name:string){return name==='skiff'||name==='canoe';}

// Sweep both skins from shared keel, chine and gunwale stations. The canoe
// comes to two points while the tender closes against a broad transom.
function fitClinkerHull(t:PaintedTrim,model:string){
  const canoe=model==='canoe', half=canoe?.5:.432, high=canoe?.158:.233;
  const form=profile(model);
  const section=[[0,0],[.42,.07],[.71,.243],[.879,.494],[.965,.733],[1,.94],
    [1,1],[.889,.977],[.864,.872],[.793,.599],[.674,.357],[.38,.184],[0,.149]] as const;
  const paint=[0x193947,0x224858,0x20566a,0x246679,0x277388,0xffe6ae,0xb57040,
    0xf6d795,0x35747d,0x205669,0x1c4456,0x254856];
  for(const side of [-1,1]){
    const station=(u:number)=>section.map(([w,h],j):[number,number,number]=>{
      const breadth=canoe?.13*(1-u*u):.26*(1-.34*Math.max(0,-u)**5-Math.max(0,u)**2.64);
      const p=new T.Vector3(side*w*breadth,high*h,u*half*(.872+.128*h));
      form(p);
      if(!canoe&&j>=7)p.z+=.014*Math.max(0,-u)**5;
      return [p.x,p.y,p.z];
    });
    let a=station(-1);
    if(!canoe){
      // Close both the outer stern and the inboard face up to the cap rail.
      for(const [start,end] of [[0,6],[12,7]] as const){
        const step=start<end?1:-1;
        for(let j:number=start;j!==end;j+=step){
          const l=a[j]!,r=a[j+step]!;
          const points:[number,number,number][]=[[0,l[1],l[2]],l,r,[0,r[1],r[2]]];
          if(side===step)points.reverse();
          t.face(start===0?0x24546a:0x946448,points[0]!,points[1]!,points[2]!,points[3]!);
        }
      }
      const l=a[6]!,r=a[7]!;
      t.face(0xb57040,l,[0,l[1],l[2]],[0,r[1],r[2]],r);
      t.rod(0x7e482c,[0,l[1],l[2]],l,.006);
    }
    for(let i=1;i<=32;i++){
      const b=station(i/16-1);
      for(let j=0;j<paint.length;j++){
        const v=[a[j]!,a[j+1]!,b[j+1]!,b[j]!];
        if(side<0)v.reverse();
        t.face(paint[j]!,v[0]!,v[1]!,v[2]!,v[3]!);
      }
      t.rod(0x7e482c,a[6]!,b[6]!,canoe?.004:.006);
      a=b;
    }
  }
}

/** Replace the kit's octagonal tyres, keeping the hub and ground plane.
 * Discard rigid paddle blanks before fitting the narrower blades. */
export function formYardVehicle(model:string,source:T.BufferGeometry,originalCount=source.getAttribute('position').count) {
  const axles=wheels[model]??[];
  const farmCart=model==='farmWagon'||model==='harvestCart';
  const p=source.getAttribute('position'), c=source.getAttribute('color');
  const t=new PaintedTrim();
  const keep:number[]=[];
  for(let i=0;i<p.count;i+=3) {
    const x=Math.abs(p.getX(i)), y=p.getY(i), z=p.getZ(i);
    const blue=c.getZ(i),red=c.getX(i);
    const rubber=blue<.094&&red<.067;
    const tyre=i<originalCount&&axles.some(([outer,h,cz,w,offset=0])=>{
      if(farmCart ? blue<red+.02 : !rubber)return false;
      const dx=Math.abs(p.getX(i)-offset);
      return dx>outer-w-(farmCart?.082:.019) && dx<=outer+.007 && Math.hypot(y-h,z-cz)<=h+.006;
    });
    if(tyre)continue;
    if(smallHull(model) && i<originalCount)continue;
    keep.push(i,i+1,i+2);
  }
  source.setIndex(keep);
  const curved=formPanels(source,profile(model),.0018);
  const hull=curved.toNonIndexed();
  curved.dispose();
  source.dispose();
  for(const [x,h,z,w,offset=0] of axles)for(const s of [-1,1]){
    const outline=farmCart?[[.781,-.5],[.957,-.5],[1,-.36],[1,.36],[.957,.5],[.781,.5],[.781,-.5]]:
      [[.001,-.406],[.787,-.461],[.933,-.401],[1,-.247],[1,.247],[.933,.401],[.787,.461],[.001,.406]];
    const g=new T.LatheGeometry(outline.map(([r,d])=>new T.Vector2(r!*h,d!*w)),32).rotateZ(-Math.PI/2);
    t.add(g,farmCart?0x635048:0x232c36,offset+s*(x-w/2),h,z);
    if(model.includes('-')){
      t.add(new T.TorusGeometry(h*.63,.009,6,24).rotateY(Math.PI/2),0xb4bfc4,offset+s*(x-.004),h,z);
    }
  }
  if(smallHull(model)) fitClinkerHull(t,model);
  if(model==='skiff')for(const s of [-1,1]){
    t.rod(0x946448,[s*.248,.219,-.089],[s*.248,.247,-.089],.009);
    t.rod(0xad663b,[s*.127,.301,-.061],[s*.39,.137,-.111],.012,.008,12);
    const blade=new T.SphereGeometry(1,14,8).scale(.095,.012,.044).rotateZ(-s*.695);
    t.add(blade,0xce8351,s*.442,.093,-.119);
  }
  if(!t.xyz.length)return hull;
  const parts=[hull,t.finish()];
  const result=mergeGeometries(parts)!;
  parts.forEach(g=>g.dispose());
  return result;
}
