import * as T from 'three';

export const RIBBON_POINTS = 19;
const bands = [-1, -.61, -.22, .19, 1];
const goo = [0x458346, 0x74bc24, 0xf2ffa1, 0xc0ed46, 0x528d35];
const mint = [0x8266c5, 0xb6a0ec, 0xe8fff4, 0x9df0df, 0x5e9cad];
const lilac = [0x705b96, 0x9a83e1, 0xe4d8ff, 0xbadaed, 0x878cc1];
const silkCoverage = [0, .49, .96, .64, 0], gelCoverage = [.12,.96,1,.96,.16];

export class Ribbon {
  readonly points = Array.from({length:RIBBON_POINTS}, () => new T.Vector3());
  readonly widths = new Float32Array(RIBBON_POINTS);
  readonly alpha = new Float32Array(RIBBON_POINTS);
  count = 0;
}

/** One depth-tested translucent draw, including the fine highlight down each strand. */
export class CostumeRibbons {
  readonly lanes: Ribbon[];
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private readonly position: T.BufferAttribute;
  private readonly rgba: T.BufferAttribute;
  private readonly side = new T.Vector3();
  private readonly tangent = new T.Vector3();
  private readonly eye = new T.Vector3();
  private readonly center = new T.Vector3();
  private readonly coverage: number[];

  constructor(kind: 'snot' | 'ghost') {
    this.lanes=Array.from({length:kind==='snot'?4:3},()=>new Ribbon());
    this.coverage=kind==='snot'?gelCoverage:silkCoverage;
    const vertices=this.lanes.length*RIBBON_POINTS*bands.length;
    const geometry=new T.BufferGeometry(), indices:number[]=[];
    this.position=new T.BufferAttribute(new Float32Array(vertices*3),3).setUsage(T.DynamicDrawUsage);
    this.rgba=new T.BufferAttribute(new Float32Array(vertices*4),4).setUsage(T.DynamicDrawUsage);
    const pigment=new T.Color();
    for(let lane=0;lane<this.lanes.length;lane++){
      const inks=kind==='snot'?goo:lane===1?lilac:mint;
      for(let row=0;row<RIBBON_POINTS;row++)for(let band=0;band<bands.length;band++){
        const index=(lane*RIBBON_POINTS+row)*bands.length+band;
        pigment.setHex(inks[band]!);
        this.rgba.setXYZW(index,pigment.r,pigment.g,pigment.b,0);
        if(row<RIBBON_POINTS-1 && band<bands.length-1){
          const next=index+bands.length;
          indices.push(index,next,index+1,index+1,next,next+1);
        }
      }
    }
    geometry.setIndex(indices);geometry.setAttribute('position',this.position);geometry.setAttribute('color',this.rgba);
    geometry.boundingSphere=new T.Sphere();
    this.mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
      side:T.DoubleSide,forceSinglePass:true,toneMapped:false}));
    this.mesh.name=kind==='snot'?'sneeze-reserve-liquid-jets':'ghost-sheet-silk-trail';
    this.mesh.visible=false;this.mesh.renderOrder=1;
  }

  draw(camera: T.Vector3, origin: T.Vector3): void {
    this.mesh.position.copy(origin);
    let radius=0;
    for(let laneIndex=0;laneIndex<this.lanes.length;laneIndex++){
      const lane=this.lanes[laneIndex]!;
      for(let i=0;i<RIBBON_POINTS;i++){
        const base=(laneIndex*RIBBON_POINTS+i)*bands.length;
        // Repeating the endpoint makes the unused triangles degenerate in both renderers.
        const point=lane.points[Math.max(0,Math.min(i,lane.count-1))]!;
        this.center.subVectors(point,origin);
        let width=0,opacity=0;
        if(lane.count>1 && i<lane.count){
          width=lane.widths[i]!;opacity=lane.alpha[i]!;
          this.tangent.subVectors(lane.points[Math.min(i+1,lane.count-1)]!,lane.points[Math.max(i-1,0)]!);
          this.eye.subVectors(camera,point);this.side.crossVectors(this.tangent,this.eye).normalize();
          if(this.side.lengthSq()<.01)this.side.set(1,0,0);
          if(opacity>.002)radius=Math.max(radius,this.center.length()+width);
        }
        for(let band=0;band<bands.length;band++){
          const offset=bands[band]!*width;
          this.position.setXYZ(base+band,this.center.x+this.side.x*offset,
            this.center.y+this.side.y*offset,this.center.z+this.side.z*offset);
          this.rgba.setW(base+band,opacity*this.coverage[band]!);
        }
      }
    }
    this.mesh.visible=radius>0;
    if(this.mesh.visible){
      this.mesh.geometry.boundingSphere!.radius=radius;
      this.position.needsUpdate=this.rgba.needsUpdate=true;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();
  }
}
