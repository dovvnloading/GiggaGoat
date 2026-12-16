import { BoxGeometry, TorusGeometry } from 'three';
import { PaintedTrim, type Point } from './painted-trim';

const ivory=0xffe8bd, gold=0xf4ab40, ink=0x283b48, copper=0xba6840, verdigris=0x36747a;
const cache=new Map<string,PaintedTrim>();

/** Local measurements in tenths of the source bounds, with y=0 on the floor. */
export function villageTrim(model:string) {
  if(cache.has(model))return cache.get(model)!;
  const t=new PaintedTrim();
  function chimney(x:number,z:number,y:number,brick:number) {
    t.box(brick,x,y-1.16,z,.86,2.14,.8,.035);
    for(let k=1;k<8;k++){
      const row=y-k*.24;
      t.box(0xe8b28c,x,row,z,.872,.025,.812);
      t.box(0xe8b28c,x+(k%2?.18:-.18),row+.12,z,.026,.23,.818);
      t.box(0xe8b28c,x,row+.12,z+(k%2?-.16:.16),.88,.23,.022);
    }
    t.box(ink,x,y-.13,z,1.04,.12,.97);
    t.box(ivory,x,y,z,1.14,.17,1.04,.038);
    for(const s of [-1,1]){
      const cx=x+.238*s;
      t.rod(copper,[cx,y,z],[cx,y+.43,z],.215,.154,12);
      t.rod(0xdf8755,[cx,y+.36,z],[cx,y+.48,z],.204,.204,12);
      t.rod(ink,[cx,y+.478,z],[cx,y+.49,z],.148,.148,12);
    }
  }
  function gable(x:number,y:number,z:number,side:number,paint:number) {
    const yaw=side*Math.PI/2;
    const point=(a:number,b:number,d:number):Point=>[x+Math.cos(yaw)*a+Math.sin(yaw)*d,y+b,z-Math.sin(yaw)*a+Math.cos(yaw)*d];
    t.rod(ink,point(0,0,-.05),point(0,0,.095),.63,.63,24);
    t.rod(paint,point(0,0,.09),point(0,0,.115),.53,.53,24);
    for(const [r,d,g] of [[.63,.1,.096],[.51,.132,.038]] as const)
      t.add(new TorusGeometry(r,g,6,28).rotateY(yaw),ivory,x+Math.sin(yaw)*d,y,z+Math.cos(yaw)*d);
    for(let k=-2;k<=2;k++){
      const h=.164*k,w=Math.sqrt(.235-h*h);
      t.rod(ivory,point(-w,h,.14),point(w,h,.14),.045);
    }
  }
  function rainwater(x0:number,x1:number,y:number,z:number,wall:number,paint:number) {
    t.rod(paint,[x0,y,z],[x1,y,z],.094);
    t.rod(ivory,[x0,y+.073,z],[x1,y+.073,z],.034);
    const x=x1-.21;
    const run:Point[]=[[x,y,z],[x,y-.24,z],[x,y-.53,wall],[x,.42,wall],[x,.21,wall+.24]];
    for(let i=1;i<run.length;i++)t.rod(paint,run[i-1]!,run[i]!,.073);
    for(const h of [.49,2.91,y-.62,y-.14]){
      const offset=h>y-.3?z:wall;
      t.rod(gold,[x,h-.052,offset],[x,h+.052,offset],.097);
    }
  }
  function trellis(x:number,z:number,w:number,h:number,rose:number,base=0) {
    const first=t.xyz.length;
    for(const s of [-1,1]){
      for(let i=0;i<=6;i++){
        const a=x-w*.5+w*i/6;
        const length=Math.min(h,s===1?x+w*.5-a:a-x+w*.5);
        if(length>.02)t.rod(0xa16a41,[a,.21,z],[a+s*length,.21+length,z],.031);
      }
      t.rod(0x784631,[x+s*w/2,.18,z],[x+s*w/2,h+.26,z],.058);
    }
    for(let k=0;k<5;k++){
      let prev:Point=[x+(k-2)*w*.19,.23,z+.06];
      for(let i=1;i<=9;i++){
        const a=i*1.75+k*1.2,dx=Math.cos(a)*.18;
        const q:Point=[x+(k-2)*w*.19+dx,.2+h*(.82+.18*Math.sin(k*2))*i/9,z+.09+.05*Math.sin(a)];
        t.rod(0x395636,prev,q,.028);
        const [u,v,d]=q;
        for(const s of [-1,1]){
          const tip:Point=[u+s*.25,v+.14*Math.sin(a),d+.11];
          t.face(i%2?0x4c813d:0x648f38,q,[u+s*.11,v-.106,d+.11],tip,[u+s*.133,v+.02,d+.18]);
          t.face(0x88b54a,q,[u+s*.12,v+.14,d+.094],tip,[u+s*.133,v+.02,d+.18]);
        }
        if((k*7+i)%4===0){
          for(let l=0;l<5;l++){
            const b=l*Math.PI*.4;
            t.oval(rose,u+.106*Math.cos(b),v+.106*Math.sin(b),d+.155,.087,.086,.069);
          }
          t.oval(gold,u,v,d+.207,.082,.08,.065);
        }
        prev=q;
      }
    }
    for(let i=first+1;i<t.xyz.length;i+=3)t.xyz[i]=t.xyz[i]!+base;
  }
  function loft() {
    const first=t.xyz.length;
    for(const s of [-1,1]){
      const x=s*3;
      for(let k=-3;k<=3;k++)t.box(k%2?0xa63327:0xc74632,x+k*.278,1.34,3.99,.262,2.55,.108);
      for(const i of [-1,1]){
        t.box(ivory,x+i*.93,1.34,4.068,.11,2.61,.08);
        t.box(ivory,x,1.34+i*1.235,4.08,1.92,.116,.096);
        t.add(new BoxGeometry(.125,2.96,.084).rotateZ(i*.65),ivory,x,1.34,4.099);
        t.box(ink,x+.64*i,2.76,4.08,.1,.52,.11);
        t.rod(ink,[x+.64*i,2.91,4.06],[x+.64*i,2.91,4.26],.123);
      }
      t.box(ink,x-.73*s,1.29,4.17,.103,.48,.12,.036);
    }
    t.box(ink,0,2.9,4.075,7.96,.103,.12);
    t.box(ivory,0,3.061,4.11,8.12,.11,.38);
    for(let j=first+2;j<t.xyz.length;j+=3)t.xyz[j]=t.xyz[j]!+.225;
    for(let i=-2;i<=2;i++)t.box(0xe9d6a9,i*.34,10.22,0,.33,1.18,1.56);
    for(const s of [-1,1]){
      for(let i=0;i<4;i++){
        t.box(0x674638,0,9.98+i*.18,s*.79,1.15,.116,.086);
        t.box(0x674638,s*.86,9.98+i*.18,0,.085,.116,1.1);
      }
      t.add(new BoxGeometry(1.32,.132,2.02).rotateZ(s*-.49),ink,s*.536,11.04,0);
    }
    t.rod(gold,[0,11.29,0],[0,12.01,0],.05);
    t.rod(gold,[-.74,11.85,0],[.71,11.85,0],.04);
    t.face(gold,[.62,11.65,0],[1,11.85,0],[.62,12.05,0]);
    t.face(gold,[-.82,11.62,0],[-.45,11.85,0],[-.82,12.08,0]);
  }
  switch(model){
    case 'waterTower':
      for(let i=0;i<20;i++){
        const a=Math.PI*i/10;
        const x=Math.sin(a),z=Math.cos(a);
        t.rod(ink,[x*4.18,4.11,z*4.18],[x*4.18,8.12,z*4.18],.038);
        t.rod(copper,[x*4.92,8.13,z*4.92],[x*.42,9.73,z*.42],.061);
      }
      for(const h of [4.16,7.84])t.rod(verdigris,[0,h,0],[0,h+.15,0],4.42,4.42,24);
      t.rod(verdigris,[0,9.45,0],[0,9.91,0],1.06,.34,16);
      t.oval(gold,0,9.985,0,.295,.195,.295);
      break;
    case 'highrise':
    case 'townhouse':
    case 'brickHouse':
    case 'kayHouse':{
      const [w,h,d,ratio,accent]=model==='townhouse'?[2.2,1.48,4.96,.63,0x276863] as const:
        model==='brickHouse'?[2.52,1.07,4.95,.398,0x9f3344] as const:
        model==='kayHouse'?[3.7,1.99,4.94,.496,0x644574] as const:[4.26,1.067,5,.302,0x145572] as const;
      const count=model==='highrise'?19:13;
      for(let i=0;i<count;i++){
        const r=w/count,x=-w+(i*2+1)*r;
        const color=i%2?ivory:accent;
        t.box(color,x,h-.126*ratio,d,r*2,.27*ratio,.121);
        t.oval(color,x,h-.247*ratio,d,r,.131*ratio,.062);
      }
      for(const s of [-1,1]){
        const x=s*w*.904;
        t.rod(ink,[x,h,d-.25],[x,h+.451*ratio,d-.25],.056);
        t.rod(gold,[x,h+.402*ratio,d-.25],[x,h+.531*ratio,d-.25],.201,.18);
        t.oval(ivory,x,h+.733*ratio,d-.25,.24,.29*ratio,.24);
        t.rod(ink,[x,h+ratio,d-.25],[x,h+ratio*1.22,d-.25],.27,.039);
        const u=x+s*.64;
        t.rod(0xb86044,[u,0,d-.43],[u,.68*ratio,d-.43],.294,.469);
        t.rod(0xe79955,[u,.612*ratio,d-.43],[u,.726*ratio,d-.43],.485);
        for(let k=0;k<3;k++)t.oval([0x366844,0x4d8447,0x76a449][k]!,u,(.98+k*.42)*ratio,d-.43,
          .51-k*.095,.481*ratio,.48-k*.084);
      }
      break;
    }
    case 'pinkHome':
      chimney(2.27,-.37,10.47,0xa45046);
      rainwater(-4.06,4.72,6.84,4.312,4.03,verdigris);
      trellis(-1.96,4.034,2.14,2.17,0xffefa6,3.78);
      break;
    case 'creamHome':
      chimney(2.53,-.87,10.42,0xa85438);
      rainwater(-4.79,4.77,6.77,3.032,2.74,0x477369);
      for(const s of [-1,1])gable(s*4.48,7.91,.04,s,0x33635b);
      break;
    case 'yellowHome':
      rainwater(-4.94,4.87,6.85,4.105,3.68,0x366474);
      for(const s of [-1,1])gable(s*4.61,7.92,.06,s,0x295979);
      break;
    case 'cottage':
      chimney(-1.04,-2.52,10.28,0xb5523b);
      gable(.23,7.94,3.36,0,0x315970);
      trellis(-1.16,3.42,3.36,3,0xff5667);
      break;
    case 'farmhouse':
      chimney(-.79,-1.38,10.23,0xb65234);
      gable(4.48,6.46,.06,1,0x326256);
      trellis(2.81,3.677,2.55,2.84,0xe94761);
      rainwater(1.63,4.76,5.77,4.053,3.66,verdigris);
      break;
    case 'barn':loft();break;
    case 'windmill':
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4-.286;
        const p=(u:number,v:number,z:number):Point=>[u*Math.cos(a)-v*Math.sin(a),6.515+.695*(u*Math.sin(a)+v*Math.cos(a)),z];
        for(let j=0;j<5;j++){
          const u=2.06+j*.55;
          const c=j===3?0xc83d2a:j===4?gold:0xffe6ad;
          for(const s of [-1,1])
            t.face(c,p(u,0,3.91),p(u,.302*s,3.71),p(u+.544,.302*s,3.71),p(u+.544,0,3.91));
        }
        t.rod(copper,p(.5,0,3.72),p(2.12,0,3.72),.044);
      }
      t.rod(ink,[0,6.515,3.55],[0,6.515,4.51],.415,.37,16);
      t.oval(gold,0,6.515,4.57,.274,.189,.23);
      break;
    case 'silo':
      for(const y of [1.83,3.44,5.07,6.61,7.96])
        t.rod(verdigris,[-.23,y-.046,.075],[-.23,y+.046,.075],4.72,4.72,24);
      t.rod(ink,[-.23,9.91,.07],[-.23,10.39,.07],.99,.99,16);
      t.rod(ivory,[-.23,10.37,.07],[-.23,10.68,.07],1.43,.14,18);
      for(let i=0;i<8;i++){
        const a=i*Math.PI*.25;
        const pt=(u:number):Point=>[-.23+4.44*Math.sin(u)*Math.cos(a),7.95+2.07*Math.cos(u),.075+4.17*Math.sin(u)*Math.sin(a)];
        for(let j=1;j<8;j++)t.rod(0xbc492f,pt(j*Math.PI/16),pt((j+1)*Math.PI/16),.056);
      }
      break;
  }
  cache.set(model,t);
  return t;
}
