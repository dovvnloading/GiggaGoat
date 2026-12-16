import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type Point = [number,number,number];

/** Author fittings in the local frame and fold them into the owning mesh. */
export class PaintedTrim {
  readonly xyz:number[]=[];
  readonly rgb:number[]=[];
  private readonly tint=new T.Color();
  private readonly point=new T.Vector3();

  face(paint:number,a:Point,b:Point,c:Point,d?:Point) {
    const t=this.tint.setHex(paint);
    for(const p of d?[a,b,c,a,c,d]:[a,b,c]) {
      this.xyz.push(...p);
      this.rgb.push(t.r,t.g,t.b);
    }
  }

  add(g:T.BufferGeometry,paint:number,x:number,y:number,z:number) {
    const pos=g.getAttribute('position'), t=this.tint.setHex(paint);
    for(let i=0;i<(g.index?.count??pos.count);i++){
      const v=this.point.fromBufferAttribute(pos,g.index?.getX(i)??i);
      this.xyz.push(v.x+x,v.y+y,v.z+z);
      this.rgb.push(t.r,t.g,t.b);
    }
    g.dispose();
  }

  box(paint:number,x:number,y:number,z:number,w:number,h:number,d:number,r=0) {
    this.add(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),paint,x,y,z);
  }

  oval(paint:number,x:number,y:number,z:number,w:number,h:number,d:number) {
    this.add(new T.SphereGeometry(1,10,6).scale(w,h,d),paint,x,y,z);
  }

  rod(paint:number,a:Point,b:Point,r:number,top=r,sides=8) {
    const dir=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length=dir.length();
    if(length<1e-6)return;
    const g=new T.CylinderGeometry(top,r,length,sides);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    this.add(g,paint,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
  }

  /** Ring on a wall facing +Z. */
  ring(paint:number,x:number,y:number,z:number,r:number,gauge:number) {
    this.add(new T.TorusGeometry(r,gauge,6,24),paint,x,y,z);
  }

  finish() {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    return geo;
  }
}
