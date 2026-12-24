import * as T from 'three';
import type { GoatCharacter } from '../character/GoatCharacter';
import {aviatorHarness} from '../character/AviatorGear';
import {isWorkwear} from '../character/StuntOutfits';
import {hasHood,costumeHood,costumeBack,isCostume,CostumeSkin,type CostumeId} from '../character/RomanCostumes';
import { fitHood, romanCuts, tailor } from './RomanWardrobe';
import { StuntVisuals } from './StuntVisuals';
import { WearableParticles } from './WearableParticles';
import { WearableParticleBatch } from '../vfx/WearableParticleBatch';
import { GhostSheetTrail } from './GhostSheetTrail';
import { SneezeReserveSpray } from './SneezeReserveSpray';
import type { Game } from './Game';
import type { StuntGear } from './StuntGear';
import { SoftwareFrame, pixel, type ClipVertex, type SoftwareTexture } from './SoftwareFrame';
import { makeKeepsakeGeometry } from './KeepsakeModels';
import { keepsakeFinishMap } from './WearableSurfaces';
import type {PrizeId} from './PrizeSites';
import { WEARABLES, type ItemId, type Keepsakes, type Slot, type WearableId } from './Keepsakes';

import { CraftStand, craft, isCrafted, scrap, type CraftId } from '../missions/crafted';
import { stir } from '../missions/wear/motion';
import { DRAPED } from '../missions/MissionWear';
/** From the scarf's pin to the middle of the neck, measured on the standing goat. */
const SCARF_CENTRE={shift:new T.Vector3(.0119,.0073,.0487),turn:new T.Quaternion(-.0563,.3764,-.1464,.9131).normalize()} as const;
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
  'chef-tower':[0,.115,.032], 'captain-bicorne':[0,.115,.032], 'astro-bubble':[0,.115,.032], 'party-afro':[0,.1,.04], 'clam-crown':[0,.1,.04],
  'goat-chain':[0,-.085,-.11], 'flower-lei':[0,-.085,-.11], 'hero-cape':[0,.011,.03], 'butterfly-wings':[0,.011,.065], 'stowaway-box':[0,.011,.03],
};

// Bone origins in the skinned model differ from the procedural fallback sockets.
const fitted: Record<WearableId,[number,number,number,number]> = {
  'sneeze-tank':[0,-.34,.07,.92], 'burp-helmet':[0,-.10,.475,.93],
  'plunger-crown':[0,-.075,.49,.95], 'egg-beret':[0,-.081,.48,.99], 'pickle-crown':[0,-.078,.50,.94],
  'pants-medal':[.14,-.23,.15,.86], 'whoopee-pack':[0,-.34,.07,.92], 'laundry-monster':[0,-.34,.07,.92],
  'ufo-claw':[0,-.34,.07,.92],'ghost-sheet':[0,-.34,.07,.92],'wreck-a-rex':[0,-.34,.07,.92],'slime-sling':[0,-.34,.07,.92],
  'land-shark':[0,-.34,.07,.92], 'chalk-saddle':[0,-.34,.07,.92],
  'crane-winch':[0,-.34,.07,.92],
  'scratch-deck':[0,-.34,.07,.92],
  'meteor-mail':[0,-.34,.07,.92],
  'beacon-crown':[0,-.14,.53,.89],
  'soda-jumper':[0,-.34,.07,.92], 'bubble-organ':[0,-.34,.07,.92], 'pinwheel-cap':[0,-.14,.53,.89],
  'saltwind-goggles':[0,-.29,.405,.92], 'harbour-cap':[0,-.14,.53,.89],
  'lamp-charm':[.16,-.21,.16,.67], 'backstage-rosette':[.14,-.23,.15,.79],
  'honey-panniers':[0,-.34,.07,.92], 'dispatch-satchel':[0,-.34,.07,.92], 'surveyor-roll':[0,-.34,.07,.92],
  'chef-tower':[0,-.1,.53,.92], 'captain-bicorne':[0,-.1,.53,.92], 'astro-bubble':[0,-.1,.53,.92], 'party-afro':[0,-.17,.54,.95], 'clam-crown':[0,-.1,.53,.92],
  'goat-chain':[0,-.23,.15,1], 'flower-lei':[0,-.23,.15,1], 'hero-cape':[0,-.34,.04,1], 'butterfly-wings':[0,-.34,.07,1], 'stowaway-box':[0,-.34,.04,1],
};

/** Show the character faces, turntable controls and side pockets on first inspection. */
export function exhibitView(id:ItemId):[number,number] {
  switch(id){
    case 'land-shark': case 'wreck-a-rex': return [2.28,.32];
    case 'ghost-sheet': case 'slime-sling': return [2.64,.32];
    case 'scratch-deck': return [-.46,.73];
    case 'egg-beret': return [2.62,.61];
    case 'crane-winch': return [-.99,.41];
    case 'meteor-mail': case 'bubble-organ': case 'sneeze-tank': return [-.47,.36];
    case 'laundry-monster': return [-.33,.33];
    case 'chalk-saddle': case 'honey-panniers': return [-.87,.49];
    case 'dispatch-satchel': return [-1.12,.35];
    case 'downhill-compass': return [-.34,1.03];
  }
  const item=WEARABLES.find(item=>item.id===id);
  if(!item)return [-.34,.28];
  return item.slot==='back'?[-.68,.38]:[2.74,.32];
}

export class KeepsakeVisuals {
  readonly root=new T.Group();
  private readonly particles=new WearableParticles(this.root);
  private costumeMarks?:WearableParticleBatch;
  private ghostTrail?:GhostSheetTrail;
  private reserveSpray?:SneezeReserveSpray;
  private effectMount?:T.Mesh;
  private effectShell?:number;
  private effectTeleport=-1;
  private effectTime=-Infinity;
  private readonly carrierPosition=new T.Vector3();
  private readonly geometries=new Map<ItemId,T.BufferGeometry>();
  private readonly finish=keepsakeFinishMap();
  readonly material=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1,
    roughnessMap:this.finish,metalnessMap:this.finish});
  private exhibitAtlas?:SoftwareTexture;
  private repaint?:()=>void;
  private readonly glass=new T.MeshPhysicalMaterial({vertexColors:true,transparent:true,opacity:.22,
    roughness:.12,metalness:.08,clearcoat:1,depthWrite:false});
  private readonly worn=new Map<Slot,T.Mesh>();
  private readonly pickups=new Map<ItemId,T.Mesh>();
  private revision=-1;
  private rigged?:boolean;
  private roman=false;
  private harness?:T.Mesh;
  private straps?:T.BufferGeometry;
  private readonly outfitStraps=new Map<WearableId,T.BufferGeometry>();
  private plate?:T.BufferGeometry;
  private flightSaddle?:T.Mesh;
  private readonly stayStart=new T.Vector3();
  private readonly stayDelta=new T.Vector3();
  private readonly vertical=new T.Vector3(0,1,0);
  private wings?:T.Mesh;
  private readonly pinned = new Map<WearableId,T.BufferGeometry>();
  private readonly adapted = new Map<WearableId,T.BufferGeometry>();
  private readonly crafts = new Map<string,T.Group>();
  private stand?:CraftStand;
  private readonly lanternPosition=new T.Vector3();
  private stuntVisuals?:StuntVisuals;
  private capShell?:T.BufferGeometry;
  private capRotor?:T.BufferGeometry;
  private readonly suits=new Map<CostumeId,CostumeSkin>();
  private suit?:CostumeSkin;
  private readonly hoods=new Map<string,T.Mesh>();
  private activeHood?:T.Mesh;
  private sharkCoat?:T.BufferGeometry;
  private loan: false|'land-shark'|PrizeId=false;
  private rexCoat?:T.BufferGeometry;
  private ghostCoat?:T.BufferGeometry;
  private lampMaterial?:T.MeshStandardMaterial;

  constructor(private readonly collection: Keepsakes, private readonly goat: GoatCharacter, private readonly scale:number,
    private readonly game?:Game) {
    this.root.name='island-artifact-finds';
    if(typeof Image!=='undefined'){
      this.material.map=new T.TextureLoader().load(import.meta.env.BASE_URL+'assets/generated/keepsake-materials.webp',()=>{
        this.repaint?.();this.repaint=undefined;
      });
      this.material.map.colorSpace=T.SRGBColorSpace;
      this.material.map.anisotropy=4;
    }
  }
  geometry(id: ItemId): T.BufferGeometry {
    let geometry=this.geometries.get(id);
    if (!geometry) { geometry=makeKeepsakeGeometry(id); this.geometries.set(id,geometry); }
    return geometry;
  }
  paint(canvas:HTMLCanvasElement,id:ItemId,angle:number,elevation:number):void {
    if(isCrafted(id)){(this.stand??=new CraftStand()).draw(canvas,id,angle,elevation);return;}
    const source=this.material.map?.image as HTMLImageElement|undefined;
    if(source?.naturalWidth && !this.exhibitAtlas){
      // The wardrobe uses the same linen, grain and brushed-metal swatches as the island.
      const swatch=document.createElement('canvas'),pen=swatch.getContext('2d',{willReadFrequently:true});
      if(pen){
        const levels:SoftwareTexture[]=[];
        for(let size=source.naturalWidth;size>=4;size=Math.floor(size/2)){
          swatch.width=swatch.height=size;
          pen.drawImage(source,0,0,size,size);
          levels.push({width:size,height:size,pixels:pen.getImageData(0,0,size,size).data,
            flipY:true,repeatU:false,repeatV:false,vertexTint:true});
        }
        const [base,...mipmaps]=levels;
        if(base)this.exhibitAtlas={...base,mipmaps};
      }
    }else if(this.material.map && !source?.naturalWidth){
      this.repaint=()=>{if(canvas.isConnected)this.paint(canvas,id,angle,elevation);};
    }
    drawKeepsake(canvas,this.geometry(id),angle,elevation,this.exhibitAtlas);
  }
  /** Swings, sloshes and flaps the loose parts of whatever prizes are being worn. */
  private stirCrafts(time:number):void {
    if(!this.crafts.size)return;
    const game=this.game, v=game?.goat.torso.linvel();
    const air={time,speed:v ? Math.min(1,Math.hypot(v.x,v.z)/(8*this.scale)) : 0,airborne:!!game && !game.goat.locomotion.grounded,seated:!!game?.driver || (!this.roman && this.goat.action==='flop')};
    for(const mount of this.worn.values())if(isCrafted(mount.name) && mount.children[0])stir(mount.children[0],air);
  }
  /** A crafted piece hangs from an empty mesh, so it is fitted and tailored like everything else. */
  private dress(mesh:T.Mesh,id:CraftId):void {
    const wearer=this.roman?'roman':'goat', key=id+':'+wearer;
    let piece=this.crafts.get(key);
    if(!piece){piece=craft(id,wearer);this.crafts.set(key,piece);}
    if(mesh.children[0]===piece)return;
    mesh.clear();mesh.add(piece);
    mesh.geometry.boundingBox=piece.userData['box'] as T.Box3;
  }
  private mesh(id: ItemId): T.Mesh {
    if(isCrafted(id)){
      const mount=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([],3)),this.material);
      mount.name=id;
      this.dress(mount,id);
      return mount;
    }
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
  update(camera: T.Vector3, roam:boolean, state?:StuntGear, time=0, loan:false|'land-shark'|PrizeId=false, sparseEffects=false): void {
    if(this.roman!==this.goat.isRoman || this.loan!==loan || this.revision!==this.collection.revision || this.rigged!==this.goat.isReady){
      this.roman=this.goat.isRoman;
      this.loan=loan;
      const backId=loan || this.collection.equipped.back;
      if(this.roman && !backId){
        this.wings??=new T.Mesh(makeKeepsakeGeometry('flight-wings'),this.material);
        this.wings.name='Roman • aviator patch';
        this.goat.mounts.back.add(this.wings);
      } else this.wings?.removeFromParent();
      if(this.roman){
        const support=isCostume(backId) ? (this.plate??=makeKeepsakeGeometry('roman-harness','integrated')) :
          (this.straps??=makeKeepsakeGeometry('roman-harness'));
        if(backId && !isCostume(backId) && !isCrafted(backId) && !this.outfitStraps.has(backId))
          this.outfitStraps.set(backId,aviatorHarness(backId,support));
        this.harness??=new T.Mesh(support,this.material);
        this.harness.geometry=support;
        this.harness.name='Roman • flight harness';
        this.harness.castShadow=this.harness.receiveShadow=true;
        this.goat.mounts.back.add(this.harness);
      } else this.harness?.removeFromParent();
      const fittedSuit=this.roman && isCostume(backId);
      let suit:CostumeSkin|undefined;
      if(fittedSuit){
        suit=this.suits.get(backId);
        if(!suit){
          const source=this.goat.root.getObjectByName('Aviator');
          if(source instanceof T.SkinnedMesh){
            suit=new CostumeSkin(source,this.material,backId);
            this.suits.set(backId,suit);
          }
        }
      }
      if(this.suit!==suit){
        this.suit?.show(false);
        this.suit=suit;
        suit?.show(true);
      }
      const hoodId=hasHood(backId)?backId:undefined;
      this.rigged=this.goat.isReady;
      this.revision=this.collection.revision;
      for(const item of WEARABLES){
        const current=this.worn.get(item.slot);
        const equipped = item.slot==='back' ? backId : item.slot==='head' && hoodId ? undefined : this.collection.equipped[item.slot];
        if(equipped===item.id){
          const mesh=current?.name===item.id ? current : this.mesh(item.id);
          if(mesh!==current){
            current?.removeFromParent();this.goat.mounts[item.slot].add(mesh);this.worn.set(item.slot,mesh);
          }
          mesh.rotation.set(0,0,0);
          if(isCrafted(item.id))this.dress(mesh,item.id);
          else if(item.slot==='neck'){
            if(!this.pinned.has(item.id))this.pinned.set(item.id,makeKeepsakeGeometry(item.id,'pinned'));
            mesh.geometry=this.pinned.get(item.id)!;
          }
          if(item.id==='saltwind-goggles' || (item.slot==='back' && !isCrafted(item.id))){
            if(this.roman && !this.adapted.has(item.id))this.adapted.set(item.id,isCostume(item.id) && !isWorkwear(item.id)?costumeBack(item.id):makeKeepsakeGeometry(item.id,'aviator'));
            mesh.geometry=this.roman ? this.adapted.get(item.id)! :
              item.id==='ghost-sheet'?this.ghostCoat! : item.id==='wreck-a-rex'?this.rexCoat! :
              item.id==='land-shark'?this.sharkCoat! : this.geometry(item.id);
          }
          if(this.roman){
            tailor(mesh,romanCuts[item.id]);
            // Keep the outer rosette clear of the padded mitt on the upswing.
            if(fittedSuit && item.slot==='neck'){
              // Tip the lantern away from the zipper while keeping its hook sewn in.
              if(item.id==='lamp-charm')mesh.rotation.x+=.073;
              else mesh.position.x-=.036;
            }
          }
          else if(this.rigged){
            const [x,y,z,s]=fitted[item.id];mesh.position.set(x,y,z);mesh.scale.setScalar(s);
            if(item.slot==='back' && !isCrafted(item.id))mesh.scale.set(1.04,.86,s);
            // Follow the brow up toward the horn roots. The beret sits cocked on one side.
            if (item.id==='egg-beret') mesh.rotation.set(-.18,0,-.14);
            if (item.id==='burp-helmet' || item.id==='pickle-crown') mesh.rotation.x=-.16;
            if (item.id==='plunger-crown') mesh.rotation.set(-.13,0,.08);
          }else{
            mesh.position.set(...pose[item.id]);mesh.scale.setScalar(1);mesh.rotation.set(0,0,0);
          }
        } else if(current?.name===item.id){current.removeFromParent();this.worn.delete(item.slot);}
      }
      // Both fits stay ready while a piece is worn. Taking it off lets them go.
      const on=new Set([...this.worn.values()].map(mesh=>mesh.name));
      for(const [key,piece] of this.crafts)if(!on.has(key.split(':')[0]!)){scrap(piece);this.crafts.delete(key);}
      this.activeHood?.removeFromParent();
      this.activeHood=undefined;
      if(hoodId){
        const key=(this.roman?'roman:':'goat:')+hoodId;
        let hood=this.hoods.get(key);
        if(!hood){
          hood=new T.Mesh(this.roman?costumeHood(hoodId):makeKeepsakeGeometry(hoodId,'hood'),this.material);
          hood.name=hoodId+'-hood';
          hood.castShadow=hood.receiveShadow=true;
          this.hoods.set(key,hood);
        }
        fitHood(hood,hoodId,this.roman,this.rigged);
        this.goat.mounts.head.add(hood);
        this.activeHood=hood;
      }
    }
    const neck=this.worn.get('neck');
    let lanternStrength=0;
    if(neck?.name==='lamp-charm' && this.lampMaterial){
      this.goat.mounts.neck.getWorldPosition(this.lanternPosition);
      lanternStrength=roam ? this.collection.lanternStrength(this.lanternPosition,24*this.scale) : 0;
      this.lampMaterial.emissiveIntensity=.36+2.4*lanternStrength;
    }
    const back=this.worn.get('back');
    const sail=this.goat.mounts.back.getObjectByName('optional hang-glider cosmetic');
    const flying=!!sail?.visible && this.rigged;
    if(back)back.visible=!flying && this.goat.action!=='glide' && (back.name!=='ufo-claw' || (this.roman && this.game?.prizes.active!=='ufo-claw'));
    if(this.wings)this.wings.visible=!flying;
    if(this.harness && this.roman){
      this.harness.visible=flying || (!!back?.visible && !this.suit && !isCrafted(back.name));
      this.harness.geometry=this.suit?this.plate!:this.outfitStraps.get(back?.name as WearableId) && !flying?this.outfitStraps.get(back!.name as WearableId)!:this.straps!;
    }
    if(flying && !this.roman && !this.flightSaddle){
      this.flightSaddle=new T.Mesh(makeKeepsakeGeometry('flight-saddle'),this.material);
      this.flightSaddle.name='flight-saddle';
      this.flightSaddle.castShadow=this.flightSaddle.receiveShadow=true;
      this.goat.mounts.back.add(this.flightSaddle);
    }
    if(this.flightSaddle)this.flightSaddle.visible=flying && !this.roman;
    if(this.rigged && !this.roman){
      this.goat.fitWearables(flying ? this.flightSaddle : back?.visible ? back : undefined,neck);
      if(neck && this.goat.variant==='hero' && DRAPED.has(neck.name)){
        // The scarf's own pin sits off to one side. A necklace hangs level, centred on the neck.
        neck.position.add(SCARF_CENTRE.shift.clone().applyQuaternion(neck.quaternion));
        neck.quaternion.multiply(SCARF_CENTRE.turn);
      }else if(neck && this.goat.variant==='hero' && neck.name!=='lamp-charm'){
        // Pin to the lower fold of the scarf, outside the arc of the muzzle.
        neck.translateY(-.113);
        neck.translateX(.098);
        neck.translateZ(-.052);
        neck.rotateY(-.22);
        neck.rotateX(.14);
      }
    }
    if(flying && sail)this.fitSail(sail);
    this.stirCrafts(time);
    const head=this.worn.get('head');
    if(state && (this.stuntVisuals || back?.name==='chalk-saddle' || back?.name==='meteor-mail' || head?.name==='beacon-crown' || back?.name==='scratch-deck' || back?.name==='soda-jumper' || back?.name==='bubble-organ' || head?.name==='pinwheel-cap')){
      this.stuntVisuals ??= new StuntVisuals(this.root);
      this.stuntVisuals.update(back,head,state,time,roam,camera);
    }
    if(state)this.particles.update(time,camera,roam && this.goat.root.visible,sparseEffects,state,back,head,neck,lanternStrength);
    if(this.effectMount || back?.name==='sneeze-tank' || back?.name==='ghost-sheet')this.costumeEffects(back,camera,time,roam,sparseEffects);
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
  // Fit the four suspension stays to the live shoulder buckles or saddle
  // rivets, even while the cloth is unfurling across the span.
  private fitSail(sail:T.Object3D):void{
    const base=this.roman?this.harness!:this.flightSaddle!;
    const lift=this.roman?.245:.35, offset=this.roman?.19:.257;
    sail.position.copy(base.position);
    sail.quaternion.copy(base.quaternion);
    sail.translateY(lift);
    sail.translateZ(offset);
    for(const rod of sail.children){
      if(!rod.name.endsWith('harness stay'))continue;
      const side=Math.sign(rod.position.x);
      const forward=rod.name.startsWith('forward');
      const start=this.stayStart;
      if(this.roman)start.set(side*.118,forward?.13:-.15,.09);
      else start.set(side*.137,.089,forward?.074:.287);
      start.x/=sail.scale.x;
      start.y-=lift;start.z-=offset;
      const delta=this.stayDelta.set(side*.96,1.01,.13).sub(start);
      const cylinder=rod as T.Mesh<T.CylinderGeometry>;
      rod.scale.y=delta.length()/cylinder.geometry.parameters.height;
      rod.position.copy(start).addScaledVector(delta,.5);
      rod.quaternion.setFromUnitVectors(this.vertical,delta.normalize());
    }
  }

  private costumeEffects(back:T.Mesh|undefined,camera:T.Vector3,time:number,roam:boolean,sparse:boolean):void {
    const game=this.game;
    if(!game)return;
    const ghost=back?.name==='ghost-sheet';
    const shell=ghost && game.prizes.active==='ghost-sheet' ? game.prizes.cargo.held : undefined;
    const mount=roam && back?.visible && (this.goat.root.visible || shell) && (ghost || back.name==='sneeze-tank') ? back : undefined;
    if(!mount && !this.effectMount)return;
    const changed=mount!==this.effectMount || shell?.body.handle!==this.effectShell || game.teleportVersion!==this.effectTeleport
      || time<this.effectTime || time-this.effectTime>.75;
    if(changed){
      this.costumeMarks?.clear();this.ghostTrail?.reset();this.reserveSpray?.reset(time);
      this.effectMount=mount;this.effectShell=shell?.body.handle;this.effectTeleport=game.teleportVersion;
    }
    this.effectTime=time;
    if(!mount)return;
    if(!this.costumeMarks){
      this.costumeMarks=new WearableParticleBatch('costumes');this.root.add(this.costumeMarks.mesh);
    }
    const body=shell?.body??game.goat.torso;
    this.carrierPosition.copy(game.physics.getInterpolatedTransform(body,game.physics.alpha).translation);
    if(ghost){
      this.ghostTrail??=new GhostSheetTrail(this.root,this.costumeMarks);
      this.ghostTrail.update(time,camera,mount,this.carrierPosition,game.goat.size,game.goat.locomotion.grounded,sparse,shell?.radius,this.roman);
    }else{
      if(!this.reserveSpray){
        this.reserveSpray=new SneezeReserveSpray(this.root,this.costumeMarks);this.reserveSpray.reset(time);
      }
      this.reserveSpray.update(time,camera,mount,this.carrierPosition,game.goat.size,sparse,game.stuntGear.sneezeAt,game.toys.glob);
    }
    if(this.costumeMarks.active)this.costumeMarks.draw(time,camera,this.carrierPosition);
  }

  dispose(): void {
    this.pinned.forEach(g=>g.dispose());this.pinned.clear();

    this.crafts.forEach(scrap);this.crafts.clear();this.stand?.dispose();
    this.flightSaddle?.removeFromParent();this.flightSaddle?.geometry.dispose();
    this.outfitStraps.forEach(g=>g.dispose());this.outfitStraps.clear();
    this.harness?.removeFromParent();this.plate?.dispose();this.straps?.dispose();this.wings?.removeFromParent();
    this.wings?.geometry.dispose();this.adapted.forEach(g=>g.dispose());this.adapted.clear();
    this.costumeMarks?.dispose();this.ghostTrail?.dispose();this.reserveSpray?.dispose();
    this.particles.dispose();
    for(const mesh of this.worn.values())mesh.removeFromParent();
    this.ghostCoat?.dispose();this.rexCoat?.dispose();this.sharkCoat?.dispose();
    this.activeHood?.removeFromParent();
    this.hoods.forEach(m=>m.geometry.dispose());this.hoods.clear();
    this.suits.forEach(s=>s.dispose());this.suits.clear();
    this.stuntVisuals?.dispose();this.capShell?.dispose();this.capRotor?.dispose();
    this.root.removeFromParent();this.root.clear();
    this.geometries.forEach(g=>g.dispose());this.glass.dispose();this.material.map?.dispose();this.lampMaterial?.dispose();this.material.dispose();
    this.finish.dispose();this.repaint=undefined;this.exhibitAtlas=undefined;
  }
}

/** Render the real mesh with the same depth-tested rasterizer as software Free Roam.
 * Orthographic framing keeps thin objects readable while the player rotates them. */
export function drawKeepsake(canvas: HTMLCanvasElement, geometry:T.BufferGeometry, angle:number, elevation=.28, atlas?:SoftwareTexture):void {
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
  const uv=geometry.getAttribute('uv'),points=new Float32Array(pos.count*3),point=new T.Vector3();
  let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity;
  for(let i=0;i<pos.count;i++){
    point.fromBufferAttribute(pos,i).sub(center).applyQuaternion(rotation).toArray(points,i*3);
    left=Math.min(left,point.x);right=Math.max(right,point.x);low=Math.min(low,point.y);high=Math.max(high,point.y);
  }
  const scale=Math.min(w*.76/(right-left || 1),h*.78/(high-low || 1));
  const ox=-(left+right)*scale/w,oy=.04-(high+low)*scale/h;
  rotation.invert();
  const localLight=new T.Vector3(-.65,.84,.60).normalize().applyQuaternion(rotation);
  const sky=new T.Vector3(0,1,0).applyQuaternion(rotation);
  const halfLight=new T.Vector3(0,0,1).applyQuaternion(rotation).add(localLight).normalize();
  const normal=new T.Vector3(),color=new T.Color(),radius=geometry.boundingSphere!.radius;
  const corners:ClipVertex[]=Array.from({length:3},()=>({x:0,y:0,w:1,u:0,v:0}));
  for(let i=0;i<pos.count;i+=3){
    for(let j=0;j<3;j++){
      const index=i+j,v=corners[j]!;
      point.fromArray(points,index*3);
      // SoftwareFrame interpolates reciprocal w. Encoding linear model depth
      // there gives exact orthographic depth even on broad, nearly coplanar flaps.
      v.w=1/(3+point.z/radius);
      v.x=(ox+point.x*scale*2/w)*v.w;v.y=(oy+point.y*scale*2/h)*v.w;
      v.u=uv.getX(index);v.v=uv.getY(index);
      normal.fromBufferAttribute(normals,index);
      const diffuse=Math.max(0,normal.dot(localLight));
      const shade=.38+.16*normal.dot(sky)+.74*diffuse;
      const soft=v.v>.5,metal=!soft && v.u<.5;
      const gloss=Math.max(0,normal.dot(halfLight))**(soft?12:metal?19:35);
      const shine=gloss*(soft?(v.u<.5?.014:.062):metal?.33:.23);
      const hex=color.fromBufferAttribute(paint,index).multiplyScalar(shade).addScalar(shine).getHex();
      v.tint=pixel(hex>>16,hex>>8 & 255,hex & 255);
    }
    const layer=i>=glassStart ? glass! : frame;
    layer.triangle(corners[0]!,corners[1]!,corners[2]!,.01,0xffffffff,i<glassStart?atlas:undefined,T.FrontSide,1);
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
