import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { TownSite } from './town-details';

import { isTrade, type Trade } from './frontage-layout';

export type PaintPart = (geometry:T.BufferGeometry, color:number, x:number,y:number,z:number,
  rx?:number,ry?:number,rz?:number, print?:Trade)=>void;
type P = [number,number,number];
const brass=0xbf9650, bronze=0x56483c, cream=0xf1dfb4, cedar=0x87583d;

/** Structural wood and weatherproof metalwork follow the actual working stations. */
export function carveFrontage(site:TownSite,paint:PaintPart,ground:(x:number,z:number)=>number) {
  if(!isTrade(site.kind))return;
  const rounded=(x:number,y:number,z:number,w:number,h:number,d:number,r:number,color:number)=>
    paint(new RoundedBoxGeometry(w,h,d,2,r),color,x,y,z);
  const line=(points:P[],radius:number,color:number)=>{
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),false,'centripetal');
    paint(new T.TubeGeometry(curve,Math.max(6,(points.length-1)*4),radius,8,false),color,0,0,0);
  };
  const turned=(x:number,y:number,z:number,profile:number[][],color:number)=>
    paint(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r!,h!)),28),color,x,y,z);
  function sign(kind:Trade,x:number,y:number,z:number,w:number,h:number) {
    rounded(x,y,z,w+.075,h+.075,.070,.033,bronze);
    rounded(x,y,z+.037,w+.033,h+.033,.033,.016,brass);
    paint(new T.BoxGeometry(w,h,.018),cream,x,y,z+.058,0,0,0,kind);
    for(const dx of [-1,1])for(const dy of [-1,1])
      paint(new T.SphereGeometry(.013,10,6).scale(1,1,.35),brass,x+dx*(w/2-.032),y+dy*(h/2-.032),z+.068);
  }
  if(site.kind==='books'){
    const x=-.65,z=-.31;
    // A bell-cast, hipped copper roof. Its eaves flare out over the open
    // cabinet, with folded seams following the curved profile to the finial.
    const profile=[
      [.83,.47,2.055],[.865,.505,2.095],[.86,.50,2.125],[.77,.446,2.15],
      [.68,.382,2.19],[.59,.32,2.26],[.49,.268,2.35],[.38,.21,2.46],
      [.265,.152,2.57],[.165,.101,2.628],[.082,.055,2.646],
    ] as const;
    const faces=[[[-1,1],[1,1]],[[1,1],[1,-1]],[[1,-1],[-1,-1]],[[-1,-1],[-1,1]]] as const;
    for(const [a,b] of faces){
      const positions:number[]=[],indices:number[]=[];
      for(const [w,d,y] of profile){
        positions.push(x+a[0]*w,y,z+a[1]*d,x+b[0]*w,y,z+b[1]*d);
      }
      for(let i=0;i<profile.length-1;i++){const k=i*2;indices.push(k,k+1,k+2,k+2,k+1,k+3);}
      const sheet=new T.BufferGeometry();sheet.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      sheet.setIndex(indices);sheet.computeVertexNormals();paint(sheet,0x427b76,0,0,0);
      for(const f of [0,.35,.68]){
        const u=a[0]+(b[0]-a[0])*f,v=a[1]+(b[1]-a[1])*f;
        line(profile.slice(2).map(([w,d,y])=>[x+u*w,y+.008,z+v*d]),.011,0x68928a);
      }
    }
    rounded(x,2.065,z,1.71,.080,1.01,.035,brass);
    turned(x,2.62,z,[[.084,0],[.084,.035],[.036,.052],[.056,.09],[.039,.13],[.012,.154],[0,.194]],brass);
    const ink=0x304e59;
    for(const dx of [-.59,.59]) {
      rounded(x+dx,1.56,-.076,.074,.99,.073,.018,ink);
      rounded(x+dx,1.20,-.033,.088,.10,.035,.012,brass);
    }
    for(const y of [1.085,2.045])rounded(x,y,-.066,1.30,.070,.11,.018,ink);
    const wood=(px:number,py:number,pz:number,w:number,h:number,d:number,color:number)=>
      paint(new T.BoxGeometry(w,h,d),color,px,py,pz);
    wood(x,1.55,-.081,1.11,.85,.045,0x584938);
    const bindings=[0x39677b,0xab6053,0x8a7646,0x644e71,0x617e64,0x944f3a,0x50647c];
    for(const [row,level] of [1.16,1.56].entries()){
      rounded(x,level,-.012,1.15,.047,.22,.012,cedar);
      let edge=x-.51;
      for(let i=0;i<(row?5:8);i++){
        const w=[.10,.135,.084,.122][(i+row)%4]!,h=.24+.028*((i*2+site.variant+row)%4);
        const cx=edge+w/2,cy=level+.024+h/2,cz=.047+(i%3)*.009;
        const color=bindings[(i+site.variant+3*row)%bindings.length]!;
        // Cased bindings have a rounded spine, two projecting boards and a recessed page block.
        wood(cx,cy,cz-.074,w-.016,h-.018,.133,0xd4c39e);
        for(const side of [-1,1])wood(cx+side*(w/2-.004),cy,cz-.076,.009,h,.158,color);
        const spine=(y:number,height:number,factor:number,tint:number)=>
          paint(new T.CylinderGeometry(1,1,height,10,1,false,-Math.PI/2,Math.PI)
            .scale(w*.5*factor,1,.028*factor),tint,cx,y,cz);
        spine(cy,h,1,color);
        for(const dy of [-.33,.33])spine(cy+h*dy,.009,1.04,brass);
        wood(cx,cy+.022,cz+.028,w*.44,.042,.005,i%2?cream:bronze);
        edge+=w+.010;
      }
      if(row)for(let i=0;i<3;i++){
        const cy=level+.047+i*.052,cx=x+.339-i*.012;
        wood(cx,cy,.008,.321,.035,.141,0xd4c39e);
        for(const side of [-1,1])wood(cx,cy+.023*side,.01,.34,.009,.158,bindings[i+1]!);
        wood(cx-.161,cy,.011,.013,.046,.153,bindings[i+1]!);
      }
    }
    // The enamel panel fills the door of the closed cabinet below the shelves.
    sign('books',x,.673,-.067,1.018,.665);
    for(const y of [.37,.97])rounded(x-.50,y,.006,.115,.028,.018,.008,bronze);
    const foot=ground(x,z);
    rounded(x,foot+.062,z,.47,.15,.44,.034,0x827e70);
    rounded(x,(foot+.30)/2,z,.31,.30-foot,.32,.021,ink);
    rounded(x,.285,z,.37,.065,.36,.019,brass);
    // The seat boards follow a shallow saddle and span the two scrolled iron ends.
    for(const end of [.49,1.57]){
      const fore=ground(end,.39),aft=ground(end,-.08);
      line([[end,aft+.033,-.10],[end,.18,-.048],[end,.34,.055],[end,.43,.19],
        [end,.34,.299],[end,.18,.34],[end,fore+.033,.422]],.043,bronze);
      for(const [pz,y] of [[-.10,aft],[.422,fore]] as const)rounded(end,y+.037,pz,.118,.065,.136,.023,bronze);
      line([[end,.43,.403],[end,.435,.16],[end,.45,-.044],[end,.64,-.085],[end,.88,-.15],[end,1.075,-.186]],.033,bronze);
      line([[end,.48,.346],[end,.63,.355],[end,.69,.301],[end,.70,.14],[end,.73,.006],[end,.84,-.107]],.024,bronze);
    }
    for(let i=0;i<4;i++)rounded(1.03,.481+Math.abs(i-1.5)*.003,-.038+i*.14,1.41,.051,.124,.014,i%2?0xae7952:0x9c6947);
    for(let j=0;j<3;j++)rounded(1.03,.75+j*.13,-.077-j*.031,1.31,.108,.055,.022,0xad7750);
  } else if(site.kind==='seedlings') {
    // Woven canvas spans both table and carriage. Each gore uses the same
    // crown and hem as its neighbour. The bias-cut valance dips between seams.
    const left=-1.48,right=2.19,back=-.86,front=.76;
    const height=(v:number)=>2.70-.16*v+.16*Math.sin(v*Math.PI);
    const creamStripe=0xf1dfb3, greenStripe=0x4d8b76;
    const stripes=11, across=8, rows=12;
    for(let j=0;j<stripes;j++) {
      const pos:number[]=[],indices:number[]=[];
      for(let row=0;row<=rows+2;row++)for(let col=0;col<=across;col++){
        const u=col/across,v=Math.min(row,rows)/rows;
        const scallop=Math.sin(u*Math.PI), ripple=.017*scallop*Math.sin(v*Math.PI);
        const y=height(v)+ripple-(row===rows+1?.085:row===rows+2?.145+.071*scallop:0);
        pos.push(left+(right-left)*(j+u)/stripes,y,back+(front-back)*v+.011*(row>rows?scallop:0));
        if(row&&col){const k=row*(across+1)+col;indices.push(k-across-2,k-1,k,k-across-2,k,k-across-1);}
      }
      const cloth=new T.BufferGeometry();cloth.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      cloth.setIndex(indices);cloth.computeVertexNormals();paint(cloth,j%2?greenStripe:creamStripe,0,0,0);
    }
    for(const edge of [-1.2,1.2]){
      line([[edge,1.88,-.55],[edge,2.32,-.55],[edge,2.57,-.53],[edge,2.67,-.74]],.047,0x396150);
      line([[edge,2.24,-.54],[edge,2.39,-.39],[edge,2.48,-.12],[edge,2.51,.58]],.031,brass);
    }
    // Enclosed seed drawers anchor the stall. The painting is the centre drawer
    // bank's front, flanked by real pulls and individual panel joints.
    sign('seedlings',0,.48,.360,.99,.64);
    for(const dx of [-.88,.88])for(let j=0;j<3;j++){
      const y=.26+j*.218;
      rounded(dx,y,.357,.54,.20,.064,.018,j%2?0x78917a:0x698572);
      line([[dx-.067,y+.025,.394],[dx-.059,y-.012,.420],[dx+.059,y-.012,.420],[dx+.067,y+.025,.394]],.011,brass);
    }
  } else {
    for(const x of [-1.98,1.98]){
      const b=ground(x,-.22);
      turned(x,b,-.22,[[.125,-.04],[.136,.036],[.143,.09],[.130,.13],[.127,.52],[.112,.62],
        [.108,1.96-b],[.131,2.05-b],[.129,2.19-b],[.150,2.24-b],[.112,2.31-b],[.038,2.35-b],[0,2.35-b]],cedar);
      for(const y of [.47+b,2.08])turned(x,y,-.22,[[.128,0],[.137,.012],[.137,.062],[.126,.073]],bronze);
    }
    // Hang the tally board over the mending bay, leaving the hauling bay open.
    for(const dx of [-.35,.35])line([[-.88+dx,2.23,-.20],[-.88+dx,2.37,-.17],[-.88+dx,2.46,-.14]],.022,bronze);
    sign('nets',-.88,2.57,-.14,1.11,.72);
  }
}
