import * as T from 'three';

/** Sweep a moulded sill and a narrow cream sash around measured, upright
 * windows. Stay in the parent batch, including its per-lot culling range.
 * Open storefront displays, decorative glass and very small panes stay clear. */
export function fitWindowJoinery(start:number, xyz:number[], rgb:number[], facade:number[],
  glass:number[], residential:boolean) {
  const end=xyz.length/3;
  const up=new T.Vector3(0,1,0);
  const seen=new Set<string>();
  const point=(i:number)=>new T.Vector3().fromArray(xyz,3*i);
  for (let i=start;i<end;i+=3) {
    if (!glass[i] || !glass[i+1] || !glass[i+2]) continue;
    const corners=[point(i),point(i+1),point(i+2)];
    const normal=T.Triangle.getNormal(corners[0]!,corners[1]!,corners[2]!,new T.Vector3());
    if (Math.abs(normal.y)>.001) continue;
    const along=up.clone().cross(normal);
    const u=corners.map(p=>p.dot(along)), heights=corners.map(p=>p.y);
    const width=Math.max(...u)-Math.min(...u), height=Math.max(...heights)-Math.min(...heights);
    const base=Math.min(...heights);
    const floor=facade[4*i+1]! - (corners[0]!.y-base);
    if (width<.44 || width>3.7 || height<.53 || height>2.55 || floor<(residential ? .38 : 2.65)) continue;
    const centre=corners[0]!.clone().addScaledVector(along,Math.min(...u)+width/2-u[0]!);
    centre.y=base;
    const key=centre.toArray().map(n=>n.toFixed(3)).join('/');
    if (seen.has(key)) continue;
    seen.add(key);
    const at=(x:number,y:number,d:number)=>centre.clone().addScaledVector(along,x)
      .addScaledVector(up,y).addScaledVector(normal,d);
    function face(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,paint:number) {
      const color=new T.Color(paint);
      for (const p of d===a || d.equals(a) ? [a,b,c] : [a,b,c,a,c,d]) {
        xyz.push(p.x,p.y,p.z);
        rgb.push(color.r,color.g,color.b);
        facade.push(0,0,0,0);
        glass.push(0);
      }
    }
    const w=width*.5, r=Math.min(.05,width*.045);
    const cream=0xffe6b9, shade=0xaf7960;
    // Stepped drip edge with an undercut, end returns and a sloping cap.
    const profile=[[-.075,-.016],[-.075,.101],[-.053,.111],[-.048,.159],[-.009,.159],[.013,-.016]] as const;
    const sill=(s:number,k:number)=>at(s*(w+.055),profile[k]![0],profile[k]![1]);
    for (let k=1;k<profile.length;k++) {
      face(sill(-1,k-1),sill(1,k-1),sill(1,k),sill(-1,k),k<4?shade:cream);
      if (k>1) for (const s of [-1,1]) face(sill(s,0),sill(s,k-1),sill(s,k),sill(s,0),cream);
    }
    for (const x of [-w,w]) {
      const side=Math.sign(x);
      face(at(x-r,0,.056),at(x+r,0,.056),at(x+r,height,.056),at(x-r,height,.056),cream);
      for (const s of [-1,1]) {
        const edge=x+r*s;
        face(at(edge,0,-.01),at(edge,height,-.01),at(edge,height,.056),at(edge,0,.056),s===side ? shade : 0xab8672);
      }
    }
    // A half-round cap leaves the model's existing meeting rail exposed.
    const arc=(s:number,k:number)=>at(s*(w+r),height+r*Math.sin(k*Math.PI/4),.074*Math.cos(k*Math.PI/4)+.002);
    for (let k=-2;k<2;k++) face(arc(-1,k),arc(1,k),arc(1,k+1),arc(-1,k+1),k===-2?shade:cream);
    if (width<.55 || height<.61) continue;

    // Flared lintel. Keep the narrow shadow line below the top lip even
    // when viewed from the pavement looking up into the eaves.
    const courses = [[0,.065,.081],[.046,.072,.109],[.079,.113,.158],
      [.092,.119,.18],[.128,.119,.18],[.15,.102,.015]] as const;
    const cap=(s:number,k:number,back=false)=>{
      const [rise,overhang,depth]=courses[k]!;
      return at(s*(w+overhang),height+rise,back?-.012:depth);
    };
    for (let k=1;k<courses.length;k++) {
      face(cap(-1,k-1),cap(1,k-1),cap(1,k),cap(-1,k),k===2?0xc59269:cream);
      for (const s of [-1,1]) {
        face(cap(s,k-1,true),cap(s,k-1),cap(s,k),cap(s,k,true),0xecc49b);
      }
    }

    // Swept wooden cheeks under the sill, with a concave cutout.
    const bracket=[[-.26,.012],[-.246,.053],[-.188,.06],[-.154,.079],
      [-.124,.111],[-.113,.149],[-.059,.149]] as const;
    for (const side of [-1,1]) {
      const cheek=(s:number,k:number,back=false)=>{
        const [y,d]=bracket[k]!;
        return at(side*(w-.095)+s*.048,y,back?-.02:d);
      };
      for (let k=1;k<bracket.length;k++) {
        face(cheek(-1,k-1),cheek(1,k-1),cheek(1,k),cheek(-1,k),k===5?shade:cream);
        for (const s of [-1,1]) {
          face(cheek(s,k-1,true),cheek(s,k-1),cheek(s,k),cheek(s,k,true),0xe1ad83);
        }
      }
    }
    // Fit a window box only to clear upper sills. Use the original lot
    // geometry to leave room for balconies, planters and lower roofs.
    const offsets=[i,i+1,i+2].map(j=>facade[4*j]!+facade[4*j+2]!);
    const address=(Math.min(...offsets)+Math.max(...offsets))*.5;
    if (floor<2.65 || Math.sin(address*4.7+floor*3.2)<.18) continue;
    let clear=true;
    for (let j=start;j<end;j++) {
      const y=xyz[3*j+1]!-base;
      if (y<-.35 || y>.62) continue;
      const dx=xyz[3*j]!-centre.x, dz=xyz[3*j+2]!-centre.z;
      const depth=dx*normal.x+dz*normal.z;
      if (depth>.175 && depth<.62 && Math.abs(dx*along.x+dz*along.z)<w+.06) {
        clear=false;
        break;
      }
    }
    if (!clear) continue;
    // The house frames extend below the pane. Seat the box on the
    // original ledge and tie the base back into the wall with iron straps.
    const boxPoint=(x:number,y:number,d:number)=>at(x,y-(residential ? .185 : 0),d);
    for (const s of [-1,1]) {
      const x=s*w*.65;
      const strap=(side:number,y:number,d:number)=>boxPoint(x+side*.027,y,d);
      face(strap(-1,-.063,-.035),strap(1,-.063,-.035),strap(1,.013,.332),strap(-1,.013,.332),0x4d3c39);
      face(strap(-1,.013,.332),strap(1,.013,.332),strap(1,.177,.396),strap(-1,.177,.396),0x6c4740);
      for (const side of [-1,1]) {
        const back=strap(side,-.063,-.035);
        face(back,strap(side,-.163,-.035),strap(side,.013,.332),back,0x4d3c39);
      }
    }
    const trough=[[-.035,.135],[.008,.31],[.176,.385],[.195,.408],[.244,.408],[.244,.042]] as const;
    const clay=[0x7a4040,0x8e4b40,0xba6246,0x87403a,0xe18758,0x533733];
    const pot=(s:number,k:number,back=false)=>{
      const [y,d]=trough[k]!;
      return boxPoint(s*(w*.86+y*.24),y,back ? .042 : d);
    };
    for (let k=1;k<trough.length;k++) {
      face(pot(-1,k-1),pot(1,k-1),pot(1,k),pot(-1,k),clay[k]!);
      if (k<5) for (const s of [-1,1])
        face(pot(s,k-1,true),pot(s,k-1),pot(s,k),pot(s,k,true),clay[k]!);
    }

    // Folded leaves, then cupped petals on a staggered line of flower heads.
    const blooms=Math.max(3,Math.round(width/.27));
    for (let j=0;j<blooms;j++) {
      const x=w*1.68*((j+.5)/blooms-.5), seed=j*2.4+floor;
      const root=boxPoint(x,.222,.24);
      for (let k=0;k<6;k++) {
        const a=k*Math.PI/3+seed, dx=Math.cos(a), dz=Math.sin(a);
        const h=.29+.115*Math.cos(seed*3+k);
        const tip=boxPoint(x+.205*dx,h,.26+.205*dz);
        const fold=boxPoint(x+.135*dx,h+.098,.26+.135*dz);
        for (const s of [-1,1]) {
          const edge=boxPoint(x+.116*dx+s*.063*dz,h+.049,.26+.116*dz-s*.063*dx);
          face(root,edge,tip,fold,s<0?0x38674c:0x74a64b);
        }
      }
      const y=.465+.063*Math.sin(seed), d=.28+.088*Math.cos(seed);
      const centre=boxPoint(x,y,d);
      face(boxPoint(x-.012,.228,.24),boxPoint(x+.012,.228,.24),boxPoint(x+.012,y,d),boxPoint(x-.012,y,d),0x416c40);
      for (let k=0;k<5;k++) {
        const a=seed+k*2*Math.PI/5;
        const petal=(r:number,offset:number,z:number)=>boxPoint(x+r*Math.cos(a+offset),y+r*Math.sin(a+offset),d+z);
        face(centre,petal(.077,-.48,.028),petal(.104,0,.018),petal(.077,.48,.028),j%2?0xff5667:0xffc043);
        face(petal(.038,-.64,.034),petal(.038,.64,.034),petal(0,0,.051),petal(.038,-.64,.034),0xffefaa);
      }
    }
  }
}
