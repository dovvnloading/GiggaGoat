import * as T from 'three';

// Offline triangle crossing tests. Keep one topology per mesh, then refit
// the hierarchy from the actual skinned vertices at each animation sample.
class Face extends T.Triangle {
  readonly box=new T.Box3();
  readonly centre=new T.Vector3();
  constructor(a:T.Vector3,b:T.Vector3,c:T.Vector3,readonly index:number){
    super(a,b,c);
    this.getMidpoint(this.centre);
  }
  refit(){this.box.copy(empty).expandByPoint(this.a).expandByPoint(this.b).expandByPoint(this.c);}
}
const empty=new T.Box3();
class Branch {
  readonly bounds=new T.Box3();
  left?:Branch;
  right?:Branch;
  constructor(readonly faces:Face[],readonly start:number,readonly end:number){
    if(end-start<=5)return;
    const extent=new T.Box3();
    for(let i=start;i<end;i++)extent.expandByPoint(faces[i]!.centre);
    const {x,y,z}=extent.getSize(new T.Vector3());
    const axis=x>y && x>z?'x':y>z?'y':'z';
    const sorted=faces.slice(start,end).sort((a,b)=>a.centre[axis]-b.centre[axis]);
    for(let i=0;i<sorted.length;i++)faces[start+i]=sorted[i]!;
    const mid=(start+end)>>>1;
    this.left=new Branch(faces,start,mid);
    this.right=new Branch(faces,mid,end);
  }
  refit(){
    if(this.left && this.right){
      this.left.refit();this.right.refit();
      this.bounds.copy(this.left.bounds).union(this.right.bounds);
    }else{
      this.bounds.makeEmpty();
      for(let i=this.start;i<this.end;i++){
        const f=this.faces[i]!;
        f.refit();
        this.bounds.union(f.box);
      }
    }
  }
}
const ray=new T.Ray(), point=new T.Vector3();
function crosses(a:T.Vector3,b:T.Vector3,t:Face){
  ray.origin.copy(a);
  ray.direction.subVectors(b,a);
  return ray.intersectTriangle(t.a,t.b,t.c,false,point)!==null &&
    point.distanceToSquared(a)<ray.direction.lengthSq();
}
type OnHit=(a:number,b:number,point:T.Vector3)=>void;
function visit(a:Branch,b:Branch,hit:OnHit):void{
  if(!a.bounds.intersectsBox(b.bounds))return;
  if(a.left && a.right && (!b.left || a.end-a.start>=b.end-b.start)){
    visit(a.left,b,hit);visit(a.right,b,hit);
  }else if(b.left && b.right){
    visit(a,b.left,hit);visit(a,b.right,hit);
  }else{
    for(let i=a.start;i<a.end;i++){
      const p=a.faces[i]!;
      if(!p.box.intersectsBox(b.bounds))continue;
      for(let j=b.start;j<b.end;j++){
        const q=b.faces[j]!;
        if(!p.box.intersectsBox(q.box))continue;
        if(crosses(p.a,p.b,q)||crosses(p.b,p.c,q)||crosses(p.c,p.a,q)||
            crosses(q.a,q.b,p)||crosses(q.b,q.c,p)||crosses(q.c,q.a,p))hit(p.index,q.index,point);
      }
    }
  }
}

export class Surface {
  private readonly local:T.Vector3[]=[];
  private readonly world:T.Vector3[]=[];
  private readonly tree:Branch;
  readonly matrix=new T.Matrix4();
  readonly inverse=new T.Matrix4();
  readonly faces:Face[]=[];
  constructor(readonly geometry:T.BufferGeometry){
    const p=geometry.getAttribute('position'),index=geometry.index;
    const ids=new Map<string,number>();
    const get=(i:number)=>{
      const source=index?index.getX(i):i;
      let k=source;
      if(!index){
        const key=p.getX(source)+','+p.getY(source)+','+p.getZ(source);
        k=ids.get(key)??ids.size;
        ids.set(key,k);
      }
      if(!this.local[k]){
        this.local[k]=new T.Vector3().fromBufferAttribute(p,source);
        this.world[k]=this.local[k]!.clone();
      }
      return this.world[k]!;
    };
    for(let i=0;i<(index?.count??p.count);i+=3)this.faces.push(new Face(get(i),get(i+1),get(i+2),i/3));
    this.tree=new Branch(this.faces.slice(),0,this.faces.length);
  }
  update(mesh:T.Mesh){
    this.matrix.copy(mesh.matrixWorld);
    this.inverse.copy(this.matrix).invert();
    const skin=mesh instanceof T.SkinnedMesh;
    for(let i=0;i<this.world.length;i++){
      const w=this.world[i];
      if(!w)continue;
      if(skin)mesh.getVertexPosition(i,w);
      else w.copy(this.local[i]!);
      w.applyMatrix4(this.matrix);
    }
    this.tree.refit();
    return this;
  }
  contacts(other:Surface,hit:OnHit){visit(this.tree,other.tree,hit);}
  get bounds(){return this.tree.bounds;}
}
