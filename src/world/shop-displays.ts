import * as T from 'three';
import { PaintedTrim } from './painted-trim';
import { BAKERY_NAME } from './bakery-sign';

const gilt=0xf3af47,ink=0x273747,cream=0xffe8b6,rose=0xf36074,teal=0x308875;
const cache=new Map<string,PaintedTrim>();

/** These ten shop interiors share an authored counter depth, front edge
 * at z=0. Work in metres so a cup is the same size on either street. */
export function shopDisplay(title:string, size:T.Vector3Like) {
  const key=[title,size.x,size.y,size.z].join('/');
  const existing=cache.get(key);
  if(existing)return existing;
  const t=new PaintedTrim();
  const width=size.x*.431;
  const marquee=title==='GOATFLIX'||title==='KID ARCADE';
  const top=title==='CAFE'||title==='BOOKS'?3.14:3.42;
  const y=top+.035;
  const sign=title==='KID ARCADE'?0x50286b:title==='GOATFLIX'?0x862d47:teal;
  function star(x:number,h:number,z:number,r:number,color:number) {
    const p=(a:number,d:number):[number,number,number]=>[x+Math.sin(a)*d,h+Math.cos(a)*d,z];
    for(let j=0;j<5;j++){
      const a=j*Math.PI*.4;
      t.face(color,[x,h,z+.055],p(a-.629,r*.46),p(a,r),p(a+.629,r*.46));
    }
  }
  function daisy(x:number,h:number,z:number,color:number,r:number){
    for(let j=0;j<7;j++){
      const a=j*.898;
      t.add(new T.SphereGeometry(1,8,5).scale(r*.32,r*.6,r*.28).rotateZ(-a),color,
        x+Math.sin(a)*r*.54,h+Math.cos(a)*r*.54,z);
    }
    t.oval(gilt,x,h,z+r*.27,r*.39,r*.39,r*.23);
  }
  function coffee(x:number,h:number,z:number,s:number) {
    t.oval(cream,x,h+.038*s,z,.68*s,.068*s,.5*s);
    t.ring(gilt,x+.51*s,h+.34*s,z,.188*s,.067*s);
    t.rod(0xfff4db,[x,h+.09*s,z],[x,h+.64*s,z],s*.31,s*.49,20);
    t.rod(0x593120,[x,h+.64*s,z],[x,h+.651*s,z],s*.425,s*.425,20);
    t.rod(teal,[x,h+.39*s,z],[x,h+.52*s,z],s*.42,s*.465,20);
  }
  function book(x:number,h:number,z:number,w:number,color:number) {
    t.box(color,x,h+.087,z,w,.172,.43,.027);
    t.box(cream,x+.04,h+.087,z+.034,w-.065,.104,.385);
    for(const dx of [-.35,.35])t.box(gilt,x+dx*w,h+.087,z+.231,.042,.16,.016);
  }
  function parcel(x:number,h:number,z:number,color:number,r:number) {
    t.box(color,x,h+r*.46,z,r,r*.92,r*.8,.03);
    t.box(gilt,x,h+r*.46,z,r*.14,r*.94,r*.815);
    t.box(gilt,x,h+r*.69,z,r*1.01,r*.1,r*.82);
    for(const side of [-1,1])t.ring(gilt,x+side*r*.126,h+r,z,r*.116,r*.036);
  }
  function apple(x:number,h:number,z:number,color:number,r:number) {
    for(const s of [-1,1])t.oval(color,x+s*r*.25,h+r,z,r*.78,r*.94,r*.88);
    t.rod(0x79512b,[x,h+1.66*r,z],[x+.21*r,h+2.36*r,z],.09*r);
    t.add(new T.SphereGeometry(1,9,5).scale(.58*r,.255*r,.2*r).rotateZ(.55),0x759839,x+.48*r,h+r*2.13,z);
  }
  if(marquee){
    t.box(sign,0,2.605,.045,2*width,.32,.15,.04);
    for(const h of [2.443,2.768])t.box(gilt,0,h,.118,width*2,.04,.065);
    for(let i=-width+.135;i<width;i+=.292)
      t.oval(title==='GOATFLIX'?0xffeeaa:Math.sin(i*11)<0?0x79fff2:0xff89c3,i,2.6,.134,.068,.068,.052);
  }else{
    // Turned brass supports and warm pendant lamps under the awning.
    for(const x of [-width+.129,width-1.41]){
      t.rod(ink,[x,1.03,-.24],[x,2.18,-.24],.035);
      for(const h of [1.12,2.04,2.125])t.rod(gilt,[x,h,-.24],[x,h+.07,-.24],.061);
      const u=x+Math.sign(-x)*.288;
      t.rod(ink,[u,2.04,-.365],[u,2.194,-.365],.022);
      t.rod(gilt,[u,1.964,-.365],[u,2.11,-.365],.174,.049,12);
      t.oval(0xffedaa,u,1.93,-.365,.087,.1,.087);
    }
  }
  switch(title){
    case 'CAFE':
      coffee(0,y,-.52,1.29);
      for(const x of [-.21,.07]){
        const curve=new T.CatmullRomCurve3([0,1,2,3,4].map(i=>new T.Vector3(x+.075*Math.sin(i*1.6),y+.82+i*.134,-.51)));
        t.add(new T.TubeGeometry(curve,10,.03,6,false),cream,0,0,0);
      }
      for(const x of [-3.88,2.68]){
        t.box(0x874c32,x,1.1,-.39,1.29,.1,.56,.04);
        for(const i of [-1,0,1])coffee(x+.39*i,1.15,-.39,.272);
      }
      break;
    case 'GOATFLIX':
      for(const s of [-1,1]){
        const x=s*1.19;
        t.rod(gilt,[x,y-.03,-.57],[x,y+.38,-.57],.113);
        t.rod(ink,[x,y+.47,-.69],[x,y+.47,-.38],.52,.52,24);
        t.ring(gilt,x,y+.47,-.36,.485,.045);
        for(let i=0;i<6;i++)t.oval(cream,x+.3*Math.cos(i*1.047),y+.47+.3*Math.sin(i*1.047),-.368,.1,.1,.03);
      }
      star(0,y+.387,-.4,.515,gilt);
      break;
    case 'BOUTIQUE':
      for(const s of [-1,1]){
        t.add(new T.TorusGeometry(.31,.121,8,20).scale(1.6,.86,1).rotateZ(s*.38),rose,.48*s,y+.37,-.5);
        t.add(new T.BoxGeometry(.24,.65,.134).rotateZ(s*.62),rose,.51*s,y+.105,-.47);
        const x=s*4.07-.64;
        t.rod(gilt,[x,1.034,-.44],[x,1.92,-.44],.039);
        t.rod(ink,[x,1.046,-.44],[x,1.114,-.44],.358);
        t.oval(cream,x,1.7,-.44,.226,.315,.203);
        t.oval(s>0?rose:teal,x,1.94,-.44,.602,.072,.41);
        t.oval(s>0?rose:teal,x,1.963,-.44,.35,.263,.31);
        t.rod(gilt,[x,1.985,-.44],[x,2.062,-.44],.365);
      }
      t.oval(gilt,0,y+.29,-.366,.199,.21,.164);
      break;
    case 'KID ARCADE':
      for(const s of [-1,1]){
        const x=s*3.45;
        t.box(ink,x,2.928,-.54,1.36,.373,.73,.09);
        t.rod(gilt,[x,3,-.54],[x+s*.33,3.81,-.54],.113);
        t.oval(rose,x+s*.33,3.88,-.54,.33,.33,.33);
        for(let j=0;j<3;j++){
          star(s*(4.57+j*.72),3.04,-.48,.296,j%2?0x65eee4:gilt);
          t.rod(ink,[s*(4.57+j*.72),2.731,-.5],[s*(4.57+j*.72),3.04,-.5],.038);
        }
        for(let j=0;j<3;j++){
          const u=s*(3.66+j*.7)-.59;
          t.box(j%2?0x39b7bd:0x823c94,u,1.359,-.55,.61,.98,.63,.042);
          t.box(ink,u,1.502,-.22,.535,.513,.04);
          star(u,1.51,-.18,.203,j%2?gilt:0x7efae4);
          t.box(gilt,u,1.146,-.164,.58,.079,.243);
        }
      }
      break;
    case BAKERY_NAME:
      for(let i=-3;i<=3;i++){
        t.add(new T.SphereGeometry(1,14,8).scale(.231,.405-Math.abs(i)*.061,.334).rotateZ(-.24*i),
          i%2?0xe69139:0xffbe51,i*.221,y+.392-i*i*.025,-.696);
      }
      break;
    case 'FLOWERS':
      for(let j=-2;j<=2;j++){
        const h=y+.49-.08*Math.abs(j);
        t.rod(teal,[j*.42,y-.09,-.54],[j*.42,h,-.54],.032);
        daisy(j*.42,h,-.49,j%2?cream:rose,.38-.04*Math.abs(j));
      }
      break;
    case 'BOOKS':
      for(let i=0;i<4;i++)book(i%2?.092:-.042,y+i*.17,-.54,1.34-i*.138,[0x8e3843,teal,0xb97038,ink][i]!);
      break;
    case 'ICE CREAM':
      for(let i=-1;i<=1;i++){
        const x=i*.686;
        t.rod(0xd98f45,[x,y-.06,-.56],[x,y+.61,-.56],.057,.28,12);
        t.oval([0x72d5b5,cream,rose][i+1]!,x,y+.717,-.56,.345,.325,.342);
        t.oval(0xee3342,x+.065,y+1.057,-.56,.101,.106,.107);
      }
      break;
    case 'HAY MART':
      apple(0,y-.055,-.58,0xd43428,.466);
      for(const s of [-1,1])apple(s*.688,y,-.58,0x86b437,.31);
      break;
    case 'HOOF & CO':
      parcel(0,y,-.61,teal,.812);
      for(const s of [-1,1])parcel(.701*s,y,-.61,s<0?rose:0x905078,.56);
      break;
  }
  for(let i=0;i<t.xyz.length;i+=3){
    t.xyz[i]=t.xyz[i]!*10/size.x;
    t.xyz[i+1]=t.xyz[i+1]!*10/size.y;
    t.xyz[i+2]=5+t.xyz[i+2]!*10/size.z;
  }
  cache.set(key,t);
  return t;
}
