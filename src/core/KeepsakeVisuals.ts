import * as T from 'three';
import type { GoatCharacter } from '../character/GoatCharacter';
import { StuntVisuals } from './StuntVisuals';
import type { StuntGear } from './StuntGear';
import { SoftwareFrame, pixel, type ClipVertex } from './SoftwareFrame';
import { makeKeepsakeGeometry } from './KeepsakeModels';
import type {PrizeId} from './PrizeSites';
import { WEARABLES, type ItemId, type Keepsakes, type Slot, type WearableId } from './Keepsakes';

// Offsets from the neutral rig's accessory mounts. The sockets rotate with their bones.
const pose: Record<WearableId,[number,number,number]> = {
  'sneeze-tank':[0,.011,.065], 'burp-helmet':[0,.115,.032],
  'plunger-crown':[0,.115,.032], 'egg-beret':[0,.115,.032], 'pickle-crown':[0,.115,.032],
  'pants-medal':[0,-.085,-.11], 'whoopee-pack':[0,.011,.065], 'laundry-monster':[0,.011,.065],
  'ufo-claw':[0,.02,.05],'ghost-sheet':[0,.01,.04],'wreck-a-rex':[0,.01,.04],'slime-sling':[0,.01,.04],
  'land-shark':[0,.011,.065], 'chalk-saddle':[0,.011,.065],
  'crane-winch':[0,.011,.065],
  'scratch-deck':[0,.011,.065],
  'meteor-mail':[0,.011,.065],
  'beacon-crown':[0,.115,.032],
  'soda-jumper':[0,.011,.065], 'bubble-organ':[0,.011,.065], 'pinwheel-cap':[0,.115,.032],
  'saltwind-goggles':[0,.005,-.095], 'harbour-cap':[0,.115,.032],
  'lamp-charm':[0,-.085,-.075], 'backstage-rosette':[0,-.085,-.11],
  'honey-panniers':[0,.011,.065], 'dispatch-satchel':[0,.011,.065], 'surveyor-roll':[0,.012,.07],
};

// Bone origins in the skinned model differ from the procedural fallback sockets.
const fitted: Record<WearableId,[number,number,number,number]> = {
  'sneeze-tank':[0,-.34,.07,.92], 'burp-helmet':[0,-.10,.475,.93],
  'plunger-crown':[0,-.075,.49,.95], 'egg-beret':[0,-.081,.48,.99], 'pickle-crown':[0,-.078,.50,.94],
  'pants-medal':[.14,-.23,.15,1.02], 'whoopee-pack':[0,-.34,.07,.92], 'laundry-monster':[0,-.34,.07,.92],
  'ufo-claw':[0,-.34,.07,.92],'ghost-sheet':[0,-.34,.07,.92],'wreck-a-rex':[0,-.34,.07,.92],'slime-sling':[0,-.34,.07,.92],
  'land-shark':[0,-.34,.07,.92], 'chalk-saddle':[0,-.34,.07,.92],
  'crane-winch':[0,-.34,.07,.92],
  'scratch-deck':[0,-.34,.07,.92],
  'meteor-mail':[0,-.34,.07,.92],
  'beacon-crown':[0,-.14,.53,.89],
  'soda-jumper':[0,-.34,.07,.92], 'bubble-organ':[0,-.34,.07,.92], 'pinwheel-cap':[0,-.14,.53,.89],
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
  private stuntVisuals?:StuntVisuals;
  private capShell?:T.BufferGeometry;
  private capRotor?:T.BufferGeometry;
  private sharkCoat?:T.BufferGeometry;
  private sharkHood?:T.Mesh<T.BufferGeometry,T.Material>;
  private loan: false|'land-shark'|PrizeId=false;
  private rexCoat?:T.BufferGeometry;
  private rexHood?:T.Mesh;
  private ghostCoat?:T.BufferGeometry;
  private ghostHood?:T.Mesh;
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
    const geometry=id==='ghost-sheet' ? (this.ghostCoat ??= makeKeepsakeGeometry(id,'coat')) : id==='wreck-a-rex' ? (this.rexCoat ??= makeKeepsakeGeometry(id,'coat')) : id==='land-shark' ? (this.sharkCoat ??= makeKeepsakeGeometry(id,'coat')) : id==='pinwheel-cap' ? (this.capShell ??= makeKeepsakeGeometry(id,'helmet')) : this.geometry(id);
    const finish=geometry.groups.length ? [this.material,this.glass] : (id==='lamp-charm' ? this.lampMaterial : this.material);
    const mesh=new T.Mesh(geometry,finish);
    if(id==='pinwheel-cap'){
      const rotor=new T.Mesh(this.capRotor ??= makeKeepsakeGeometry(id,'rotor'),this.material);
      rotor.name='whirlybird-rotor';rotor.position.y=.405;mesh.add(rotor);
    }
    mesh.name=id; mesh.castShadow=true; mesh.receiveShadow=true;
    return mesh;
  }
  update(camera: T.Vector3, roam:boolean, state?:StuntGear, time=0, loan:false|'land-shark'|PrizeId=false): void {
    if(this.loan!==loan || this.revision!==this.collection.revision || this.rigged!==this.goat.isReady){
      this.loan=loan;
      const backId=loan || this.collection.equipped.back;
      const shark=backId==='land-shark';
      this.rigged=this.goat.isReady;
      this.revision=this.collection.revision;
      for(const item of WEARABLES){
        const current=this.worn.get(item.slot);
        const equipped = item.slot==='back' ? backId : item.slot==='head' && (shark || backId==='wreck-a-rex' || backId==='ghost-sheet') ? undefined : this.collection.equipped[item.slot];
        if(equipped===item.id){
          const mesh=current?.name===item.id ? current : this.mesh(item.id);
          if(mesh!==current){
            current?.removeFromParent();this.goat.mounts[item.slot].add(mesh);this.worn.set(item.slot,mesh);
          }
          if(this.rigged){
            const [x,y,z,s]=fitted[item.id];mesh.position.set(x,y,z);mesh.scale.setScalar(s);
            if(item.slot==='back')mesh.scale.set(1.04,.86,s);
            // Follow the brow up toward the horn roots. The beret sits cocked on one side.
            if (item.id==='egg-beret') mesh.rotation.set(-.18,0,-.14);
            if (item.id==='burp-helmet' || item.id==='pickle-crown') mesh.rotation.x=-.16;
            if (item.id==='plunger-crown') mesh.rotation.set(-.13,0,.08);
          }else{
            mesh.position.set(...pose[item.id]);mesh.scale.setScalar(1);mesh.rotation.set(0,0,0);
          }
        } else if(current?.name===item.id){current.removeFromParent();this.worn.delete(item.slot);}
      }
      if(backId==='ghost-sheet'){
        this.ghostHood??=new T.Mesh(makeKeepsakeGeometry('ghost-sheet','hood'),this.material);
        this.goat.mounts.head.add(this.ghostHood);
        this.ghostHood.position.set(0,this.rigged?-.14:.105,this.rigged ? .53 : .032);
      }else this.ghostHood?.removeFromParent();
      if(backId==='wreck-a-rex'){
        this.rexHood??=new T.Mesh(makeKeepsakeGeometry('wreck-a-rex','hood'),this.material);
        this.goat.mounts.head.add(this.rexHood);
        this.rexHood.position.set(0,this.rigged?-.14:.105,this.rigged ? .53 : .032);
      }else this.rexHood?.removeFromParent();
      if(shark){
        if(!this.sharkHood){
          this.sharkHood=new T.Mesh(makeKeepsakeGeometry('land-shark','hood'),this.material);
          this.sharkHood.name='land-shark-hood';this.sharkHood.castShadow=true;
        }
        this.goat.mounts.head.add(this.sharkHood);
        if(this.rigged)this.sharkHood.position.set(0,-.14,.53);
        else this.sharkHood.position.set(0,.105,.032);
        this.sharkHood.scale.setScalar(this.rigged ? .96 : 1);
      }else this.sharkHood?.removeFromParent();
    }
    if(this.worn.get('neck')?.name==='lamp-charm' && this.lampMaterial){
      this.goat.mounts.neck.getWorldPosition(this.lanternPosition);
      const strength=roam ? this.collection.lanternStrength(this.lanternPosition,24*this.scale) : 0;
      this.lampMaterial.emissiveIntensity=.36+2.4*strength;
    }
    const back=this.worn.get('back');
    if(back)back.visible=this.goat.action!=='glide' && back.name!=='ufo-claw';
    if(this.rigged)this.goat.fitWearables(back?.visible ? back : undefined,this.worn.get('neck'));
    const head=this.worn.get('head');
    if(state && (this.stuntVisuals || back?.name==='chalk-saddle' || back?.name==='meteor-mail' || head?.name==='beacon-crown' || back?.name==='scratch-deck' || back?.name==='soda-jumper' || back?.name==='bubble-organ' || head?.name==='pinwheel-cap')){
      this.stuntVisuals ??= new StuntVisuals(this.root);
      this.stuntVisuals.update(back,head,state,time,roam,camera);
    }
    this.root.visible=roam;
    if(!roam)return;
    for(const site of this.collection.sites){
      const p=site.position;
      const distanceSquared=(p.x-camera.x)**2+(p.z-camera.z)**2;
      const visible=!this.collection.found.has(site.id) && distanceSquared < (53*this.scale)**2;
      let mesh=this.pickups.get(site.id);
      if(visible && !mesh){
        mesh=this.mesh(site.id);mesh.scale.setScalar(this.scale*1.29);
        mesh.position.set(p.x,p.y-mesh.geometry.boundingBox!.min.y*mesh.scale.y,p.z);mesh.rotation.y=site.yaw;
        this.pickups.set(site.id,mesh);this.root.add(mesh);
      }
      if(mesh){
        mesh.visible=visible;
        // A tabletop-sized pickup casts a readable contact shadow only close to the player.
        mesh.castShadow=distanceSquared < (14*this.scale)**2;
      }
    }
  }
  dispose(): void {
    for(const mesh of this.worn.values())mesh.removeFromParent();
    this.ghostCoat?.dispose();this.ghostHood?.removeFromParent();this.ghostHood?.geometry.dispose();
    this.rexCoat?.dispose();this.rexHood?.removeFromParent();this.rexHood?.geometry.dispose();
    this.sharkCoat?.dispose();this.sharkHood?.removeFromParent();this.sharkHood?.geometry.dispose();
    this.stuntVisuals?.dispose();this.capShell?.dispose();this.capRotor?.dispose();
    this.root.removeFromParent();this.root.clear();
    this.geometries.forEach(g=>g.dispose());this.glass.dispose();this.material.map?.dispose();this.lampMaterial?.dispose();this.material.dispose();
  }
}

/** Render the real mesh with the same depth-tested rasterizer as software Free Roam.
 * Orthographic framing keeps thin objects readable while the player rotates them. */
export function drawKeepsake(canvas: HTMLCanvasElement, geometry:T.BufferGeometry, angle:number, elevation=.28):void {
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  const shadow=ctx.createRadialGradient(w/2,h*.90,0,w/2,h*.90,w*.28);
  shadow.addColorStop(0,'rgba(14,23,27,.44)');shadow.addColorStop(1,'rgba(14,23,27,0)');
  ctx.save();ctx.translate(0,h*.90);ctx.scale(1,.15);ctx.translate(0,-h*.90);
  ctx.fillStyle=shadow;ctx.fillRect(0,-h*4,w,h*10);ctx.restore();

  const surface=document.createElement('canvas');
  surface.width=w*2;surface.height=h*2;
  const surfaceCtx=surface.getContext('2d')!;
  const frame=new SoftwareFrame(surfaceCtx.createImageData(surface.width,surface.height));
  const glassStart=geometry.groups.find(group=>group.materialIndex===1)?.start ?? Infinity;
  const glass=Number.isFinite(glassStart) ? new SoftwareFrame(surfaceCtx.createImageData(surface.width,surface.height)) : undefined;
  const center=geometry.boundingBox!.getCenter(new T.Vector3());
  const rotation=new T.Quaternion().setFromEuler(new T.Euler(elevation,angle,0,'XYZ'));
  const pos=geometry.getAttribute('position'),paint=geometry.getAttribute('color'),normals=geometry.getAttribute('normal');
  const points:T.Vector3[]=[];
  let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity;
  for(let i=0;i<pos.count;i++){
    const p=new T.Vector3().fromBufferAttribute(pos,i).sub(center).applyQuaternion(rotation);
    points.push(p);left=Math.min(left,p.x);right=Math.max(right,p.x);low=Math.min(low,p.y);high=Math.max(high,p.y);
  }
  const scale=Math.min(w*.76/(right-left || 1),h*.78/(high-low || 1));
  const ox=-(left+right)*scale/w,oy=.04-(high+low)*scale/h;
  const localLight=new T.Vector3(-.45,.72,.88).normalize().applyQuaternion(rotation.invert());
  const normal=new T.Vector3(),color=new T.Color(),radius=geometry.boundingSphere!.radius;
  const corners:ClipVertex[]=Array.from({length:3},()=>({x:0,y:0,w:1,u:0,v:0}));
  for(let i=0;i<points.length;i+=3){
    for(let j=0;j<3;j++){
      const index=i+j,point=points[index]!,v=corners[j]!;
      // SoftwareFrame interpolates reciprocal w. Encoding linear model depth
      // there gives exact orthographic depth even on broad, nearly coplanar flaps.
      v.w=1/(3+point.z/radius);
      v.x=(ox+point.x*scale*2/w)*v.w;v.y=(oy+point.y*scale*2/h)*v.w;
      const shade=.50+.55*Math.max(0,normal.fromBufferAttribute(normals,index).dot(localLight));
      const hex=color.fromBufferAttribute(paint,index).multiplyScalar(shade).getHex();
      v.tint=pixel(hex>>16,hex>>8 & 255,hex & 255);
    }
    const layer=i>=glassStart ? glass! : frame;
    layer.triangle(corners[0]!,corners[1]!,corners[2]!,.01,0xffffffff,undefined,T.FrontSide,1);
  }
  if(glass){
    // Preserve the canvas alpha outside the object, including the clear glass
    // between struts. Only the nearest glass surface can tint a solid pixel.
    for(let i=0;i<frame.depth.length;i++){
      if(glass.depth[i]!<=frame.depth[i]!)continue;
      const tint=glass.pixels[i]!,base=frame.pixels[i]!;
      frame.pixels[i]=frame.depth[i]===0 ? (tint & 0xffffff) | (62<<24) :
        pixel((base&255)*.76+(tint&255)*.24,(base>>>8&255)*.76+(tint>>>8&255)*.24,
          (base>>>16&255)*.76+(tint>>>16&255)*.24);
    }
  }
  surfaceCtx.putImageData(frame.image,0,0);
  ctx.drawImage(surface,0,0,w,h);
}
