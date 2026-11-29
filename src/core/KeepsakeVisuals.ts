import * as T from 'three';
import type { GoatCharacter } from '../character/GoatCharacter';
import { makeKeepsakeGeometry } from './KeepsakeModels';
import { WEARABLES, type ItemId, type Keepsakes, type Slot, type WearableId } from './Keepsakes';

// Offsets from the neutral rig's accessory mounts. The sockets rotate with their bones.
const pose: Record<WearableId,[number,number,number]> = {
  'saltwind-goggles':[0,.005,-.095], 'harbour-cap':[0,.115,.032],
  'lamp-charm':[0,-.085,-.075], 'backstage-rosette':[0,-.085,-.11],
  'honey-panniers':[0,.011,.065], 'dispatch-satchel':[0,.011,.065], 'surveyor-roll':[0,.012,.07],
};

// Bone origins in the skinned model differ from the procedural fallback sockets.
const fitted: Record<WearableId,[number,number,number,number]> = {
  'saltwind-goggles':[0,-.29,.405,.92], 'harbour-cap':[0,-.14,.53,.89],
  'lamp-charm':[.16,-.21,.16,.67], 'backstage-rosette':[.14,-.23,.15,.85],
  'honey-panniers':[0,-.34,.07,.92], 'dispatch-satchel':[0,-.34,.07,.92], 'surveyor-roll':[0,-.34,.07,.92],
};

export class KeepsakeVisuals {
  readonly root=new T.Group();
  private readonly geometries=new Map<ItemId,T.BufferGeometry>();
  private readonly material=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.13});
  private readonly glass=new T.MeshPhysicalMaterial({vertexColors:true,transparent:true,opacity:.22,
    roughness:.12,metalness:.08,clearcoat:1,depthWrite:false});
  private readonly worn=new Map<Slot,T.Mesh>();
  private readonly pickups=new Map<ItemId,T.Mesh>();
  private revision=-1;
  private rigged?:boolean;
  private readonly lanternPosition=new T.Vector3();
  private lampMaterial?:T.MeshStandardMaterial;

  constructor(private readonly collection: Keepsakes, private readonly goat: GoatCharacter, private readonly scale:number) {
    this.root.name='island-artifact-finds';
    if(typeof Image!=='undefined'){
      this.material.map=new T.TextureLoader().load(import.meta.env.BASE_URL+'assets/generated/keepsake-materials.webp');
      this.material.map.colorSpace=T.SRGBColorSpace;
      this.material.map.anisotropy=4;
    }
  }
  geometry(id: ItemId): T.BufferGeometry {
    let geometry=this.geometries.get(id);
    if (!geometry) { geometry=makeKeepsakeGeometry(id); this.geometries.set(id,geometry); }
    return geometry;
  }
  private mesh(id: ItemId): T.Mesh {
    if(id==='lamp-charm' && !this.lampMaterial){
      this.lampMaterial=this.material.clone();
      this.lampMaterial.emissive.setRGB(.52,.20,.035);
      // Only the painted amber pane emits in darkness. The iron cage still responds to scene lighting.
      this.lampMaterial.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance *= step(.87,vColor.r) * (1.0-step(.12,vColor.b));');
      };
    }
    const geometry=this.geometry(id);
    const finish=geometry.groups.length ? [this.material,this.glass] : (id==='lamp-charm' ? this.lampMaterial : this.material);
    const mesh=new T.Mesh(geometry,finish);
    mesh.name=id; mesh.castShadow=true; mesh.receiveShadow=true;
    return mesh;
  }
  update(camera: T.Vector3, roam:boolean): void {
    if(this.revision!==this.collection.revision || this.rigged!==this.goat.isReady){
      this.rigged=this.goat.isReady;
      this.revision=this.collection.revision;
      for(const item of WEARABLES){
        const current=this.worn.get(item.slot);
        if(this.collection.equipped[item.slot]===item.id){
          const mesh=current?.name===item.id ? current : this.mesh(item.id);
          if(mesh!==current){
            current?.removeFromParent();this.goat.mounts[item.slot].add(mesh);this.worn.set(item.slot,mesh);
          }
          if(this.rigged){
            const [x,y,z,s]=fitted[item.id];mesh.position.set(x,y,z);mesh.scale.setScalar(s);
            if(item.slot==='back')mesh.scale.set(1.04,.86,s);
          }else{
            mesh.position.set(...pose[item.id]);mesh.scale.setScalar(1);mesh.rotation.set(0,0,0);
          }
        } else if(current?.name===item.id){current.removeFromParent();this.worn.delete(item.slot);}
      }
    }
    if(this.worn.get('neck')?.name==='lamp-charm' && this.lampMaterial){
      this.goat.mounts.neck.getWorldPosition(this.lanternPosition);
      const strength=roam ? this.collection.lanternStrength(this.lanternPosition,24*this.scale) : 0;
      this.lampMaterial.emissiveIntensity=.36+2.4*strength;
    }
    const back=this.worn.get('back');
    if(back)back.visible=this.goat.action!=='glide';
    if(this.rigged)this.goat.fitWearables(back?.visible ? back : undefined,this.worn.get('neck'));
    this.root.visible=roam;
    if(!roam)return;
    for(const site of this.collection.sites){
      const p=site.position;
      const visible=!this.collection.found.has(site.id) && (p.x-camera.x)**2+(p.z-camera.z)**2 < (53*this.scale)**2;
      let mesh=this.pickups.get(site.id);
      if(visible && !mesh){
        mesh=this.mesh(site.id);mesh.scale.setScalar(this.scale*1.29);
        mesh.position.set(p.x,p.y-mesh.geometry.boundingBox!.min.y*mesh.scale.y,p.z);mesh.rotation.y=site.yaw;
        this.pickups.set(site.id,mesh);this.root.add(mesh);
      }
      if(mesh)mesh.visible=visible;
    }
  }
  dispose(): void {
    for(const mesh of this.worn.values())mesh.removeFromParent();
    this.root.removeFromParent();this.root.clear();
    this.geometries.forEach(g=>g.dispose());this.glass.dispose();this.material.map?.dispose();this.lampMaterial?.dispose();this.material.dispose();
  }
}

/** Render the actual vertex-painted model into the menu even when WebGL is unavailable.
 * Painter-sort a small orthographic view only when the selection or angle changes. */
export function drawKeepsake(canvas: HTMLCanvasElement, geometry:T.BufferGeometry, angle:number, elevation=.28):void {
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  const bounds=geometry.boundingBox!, center=bounds.getCenter(new T.Vector3());
  const rotation=new T.Matrix4().makeRotationFromEuler(new T.Euler(elevation,angle,0,'XYZ'));
  const pos=geometry.getAttribute('position'), paint=geometry.getAttribute('color');
  const points:T.Vector3[]=[];
  let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity;
  for(let i=0;i<pos.count;i++){
    const v=new T.Vector3().fromBufferAttribute(pos,i).sub(center).applyMatrix4(rotation);
    points.push(v);left=Math.min(left,v.x);right=Math.max(right,v.x);low=Math.min(low,v.y);high=Math.max(high,v.y);
  }
  const scale=Math.min(w*.76/(right-left || 1),h*.78/(high-low || 1));
  const ox=w*.5-(left+right)*scale/2,oy=h*.48+(high+low)*scale/2;
  const shadow=ctx.createRadialGradient(w/2,h*.90,0,w/2,h*.90,w*.28);
  shadow.addColorStop(0,'rgba(14,23,27,.44)');shadow.addColorStop(1,'rgba(14,23,27,0)');
  ctx.save();ctx.translate(0,h*.90);ctx.scale(1,.15);ctx.translate(0,-h*.90);
  ctx.fillStyle=shadow;ctx.fillRect(0,-h*4,w,h*10);ctx.restore();
  const light=new T.Vector3(-.45,.72,.88).normalize(), normal=new T.Vector3(), edge=new T.Vector3(), color=new T.Color();
  const glassStart=geometry.groups.find(group=>group.materialIndex===1)?.start ?? Infinity;
  const faces:{i:number;z:number;color:string}[]=[];
  for(let i=0;i<points.length;i+=3){
    const a=points[i]!,b=points[i+1]!,c=points[i+2]!;
    normal.subVectors(b,a).cross(edge.subVectors(c,a));
    if(normal.z<=0)continue;
    const shade=.59+.50*Math.max(0,normal.normalize().dot(light));
    color.setRGB(paint.getX(i),paint.getY(i),paint.getZ(i)).multiplyScalar(shade);
    faces.push({i,z:a.z+b.z+c.z,color:'#'+color.getHexString()});
  }
  faces.sort((a,b)=>a.z-b.z);
  ctx.lineWidth=.62;ctx.lineJoin='round';
  for(const f of faces){
    const a=points[f.i]!,b=points[f.i+1]!,c=points[f.i+2]!;
    ctx.globalAlpha=f.i>=glassStart ? .19 : 1;
    ctx.fillStyle=ctx.strokeStyle=f.color;ctx.beginPath();ctx.moveTo(ox+a.x*scale,oy-a.y*scale);
    ctx.lineTo(ox+b.x*scale,oy-b.y*scale);ctx.lineTo(ox+c.x*scale,oy-c.y*scale);ctx.closePath();ctx.fill();if(f.i<glassStart)ctx.stroke();
  }
  ctx.globalAlpha=1;
}
