import * as T from 'three';

export type Point=[number,number,number];
export type Row=[number,number,number,number,number]; // height, centre x/z, radii x/z
type Bind=(p:Point)=>[string,string?,number?];
const {sin,cos,PI,abs}=Math, tau=2*PI;
export const sea=0x127392, lagoon=0x159bb0, sky=0x55cfce, deep=0x103954, ink=0x102539;
export const cream=0xffedc3, ivory=0xfff8e5, gold=0xffb533, coral=0xeb6250, red=0xa53440;
export const smooth=T.MathUtils.smootherstep;
export const rigid=(bone:string):Bind=>()=>[bone];
export const blend=(a:string,b:string,t:number):ReturnType<Bind>=>[a,b,t];
const v=(p:Point)=>new T.Vector3(...p);

// A shared indexed mesh preserves smooth normals across seams. All piping,
// panels and stitching share the weighting function of their base fabric.
export class Tailor {
  pos:number[]=[]; index:number[]=[]; uv:number[]=[]; rgb:number[]=[];
  bones:number[]=[]; weights:number[]=[];
  bind:Bind=rigid('Head');
  private ids=new Map<string,number>();
  private seams:[number,number][]=[];
  private pigments=new Map<number,T.Color>();
  constructor(skeleton?:T.Skeleton,private readonly dyes:ReadonlyMap<number,number>=new Map()){
    skeleton?.bones.forEach((b,i)=>this.ids.set(b.name,i));
  }
  vertex(p:Point,c:number,u:number,w:number){
    this.pos.push(...p);
    let col=this.pigments.get(c);
    if(!col){col=new T.Color(this.dyes.get(c)??c);this.pigments.set(c,col);}
    this.rgb.push(col.r,col.g,col.b);
    const pigment=this.dyes.get(c)??c;
    const shiny=c===ink||c===gold||c===ivory||pigment===0x83e942||pigment===0xcbff74;
    this.uv.push((shiny?.508:.008)+.484*u,(shiny?.008:.508)+.484*w);
    if(this.ids.size){
      const [a,b=a,t=0]=this.bind(p);
      if(!this.ids.has(a)||!this.ids.has(b))throw Error('Missing costume joint '+a+' '+b);
      this.bones.push(this.ids.get(a)!,this.ids.get(b)!,0,0);
      this.weights.push(1-t,t,0,0);
    }
  }
  grid(n:number,m:number,c:number,fn:(a:number,t:number)=>Point,closed=true,reverse=false){
    // Complete a whole number of mirrored repeats around each closed panel.
    const span=closed?n/(2*Math.max(1,Math.round(n/32))):Math.min(16,n);
    const tile=(i:number,width:number)=>1-abs(1-i/width%2);
    for(let j=0;j<=m;j++){
      const base=this.pos.length/3;
      for(let i=0;i<=n;i++){
        const x=closed&&i===n?0:i;
        this.vertex(fn(x/n*tau,j/m),c,tile(x,span),tile(j,Math.min(13,m)));
        if(!i||!j)continue;
        const d=base+i,b=d-n-1;
        if(reverse)this.index.push(b-1,b,d,b-1,d,d-1);
        else this.index.push(b-1,d,b,b-1,d-1,d);
      }
      if(closed)this.seams.push([base,base+n]);
    }
  }
  part(g:T.BufferGeometry,c:number){
    const start=this.pos.length/3;
    const p=g.getAttribute('position'),uv=g.getAttribute('uv');
    for(let i=0;i<p.count;i++)this.vertex([p.getX(i),p.getY(i),p.getZ(i)],c,uv.getX(i),uv.getY(i));
    for(let i=0;i<(g.index?.count??p.count);i++)this.index.push(start+(g.index?.getX(i)??i));
    g.dispose();
  }
  oval(p:Point,r:Point,c:number,rot:Point=[0,0,0],segments=16){
    const g=new T.SphereGeometry(1,segments,Math.max(6,segments/2));
    g.scale(...r).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot))).translate(...p);
    this.part(g,c);
  }
  cord(path:Point[],r:number,c:number,closed=false,steps=path.length*2){
    const curve=new T.CatmullRomCurve3(path.map(v),closed);
    this.part(new T.TubeGeometry(curve,steps,r,6,closed),c);
    if(!closed)for(const p of [path[0]!,path.at(-1)!])this.oval(p,[r,r,r],c,[0,0,0],8);
  }
  ring(point:(a:number)=>Point,r:number,c:number){
    this.cord(Array.from({length:32},(_,i)=>point(i*tau/32)),r,c,true,48);
  }
  // Round loft with a smooth, non-uniform profile.
  loft(rows:Row[],c:number,orient:(x:number,y:number,z:number)=>Point=(x,y,z)=>[x,y,z],n=32,reverse=false){
    const profile=interpolate(rows);
    const start=this.pos.length/3,levels=(rows.length-1)*2;
    this.grid(n,levels,c,(a,t)=>{
      const [y,x,z,w,h]=profile(t);
      return orient(x+w*sin(a),y,z-h*cos(a));
    },true,reverse);
    for(const j of [0,levels]){
      const first=start+j*(n+1);
      for(let i=1;i<n-1;i++){
        if(Boolean(j)!==reverse)this.index.push(first,first+i+1,first+i);
        else this.index.push(first,first+i,first+i+1);
      }
    }
  }
  finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    if(this.ids.size){
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.bones,4));
      g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weights,4));
    }
    g.setIndex(this.index);
    g.computeVertexNormals();
    const normal=g.getAttribute('normal'),sum=new T.Vector3(),tmp=new T.Vector3();
    for(const [a,b] of this.seams){
      sum.fromBufferAttribute(normal,a).add(tmp.fromBufferAttribute(normal,b)).normalize();
      for(const i of [a,b])normal.setXYZ(i,sum.x,sum.y,sum.z);
    }
    g.computeBoundingBox();g.computeBoundingSphere();
    return g;
  }
}
export function interpolate(rows:Row[]){
  const centers=new T.CatmullRomCurve3(rows.map(([y,x,z])=>new T.Vector3(y,x,z)),false,'catmullrom',.38);
  const radii=new T.CatmullRomCurve3(rows.map(r=>new T.Vector3(r[3],r[4],0)),false,'catmullrom',.38);
  return (t:number):Row=>{
    const p=centers.getPoint(t),r=radii.getPoint(t);
    return [p.x,p.y,p.z,r.x,r.y];
  };
}
export const wave=(n:number,f:(t:number)=>Point)=>Array.from({length:n+1},(_,i)=>f(i/n));
