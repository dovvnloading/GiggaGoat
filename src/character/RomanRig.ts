import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { publicAssetUrl } from '../world/public-assets';
import type { GoatRagdoll } from '../physics';
import type { LegacyGoatCharacter } from './LegacyGoatCharacter';
import { placeSaucer } from './saucer-pose';
import { updateSail } from './mesh';
import { SEATED_DROP } from './skinned-seat-pose';
import { RomanDriver, type DriverSeat } from './RomanDriver';

const clips = ['Idle','Walk','Run','Jump','Land','Climb','Glide','Barge','Hiccup','Ride','Flop'] as const;
type Clip = typeof clips[number];
type Mounts = LegacyGoatCharacter['mounts'];
const sockets = ['head','neck','back'] as const;
const UP = new T.Vector3(0,1,0);
// Lower hull of the two sneaker sections, local to the ankle and toe joints.
const soleProbes = [
  ['Ankle',-.109,.070], ['Ankle',-.115,.045], ['Ankle',-.116,-.008],
  ['Ankle',-.116,-.103], ['Toe',-.036,-.008], ['Toe',-.034,-.040],
  ['Toe',-.029,-.072], ['Toe',-.019,-.101],
] as const;

/** One player, two skins. The persistent mounts carry the existing wardrobe,
 * glider and reward targets across the switch, including live particle emitters. */
export class RomanRig {
  readonly model: T.Group;
  private readonly mixer: T.AnimationMixer;
  private readonly actions = {} as Record<Clip,T.AnimationAction>;
  private readonly bones = new Map<string,T.Bone>();
  private restore?: () => void;
  private airborne = false;
  private stride = 0;
  private readonly driver: RomanDriver;
  private driving = false;
  private clock = 0;
  /** Set while he is at the controls of something. */
  seat?: DriverSeat;
  private shot?: { name: 'Barge'|'Hiccup'|'Land'; time:number; duration:number };
  private readonly v = new T.Vector3();
  private readonly reach = new T.Quaternion().setFromEuler(new T.Euler(1.12,0,-1.24));
  private readonly line = new T.Mesh(new T.CylinderGeometry(.011,.011,1,8),
    new T.MeshStandardMaterial({color:0xffbc34,roughness:.58}));

  static async load(): Promise<RomanRig> {
    return new RomanRig(await new GLTFLoader().loadAsync(publicAssetUrl('assets/characters/roman/roman.glb?atlas=stitched')));
  }

  constructor(gltf: GLTF) {
    this.model = gltf.scene;
    this.model.name = 'Roman | Young Aviator';
    this.model.visible = false;
    this.model.traverse(object => {
      if (object instanceof T.Bone) this.bones.set(object.name,object);
      if (object instanceof T.SkinnedMesh) {
        object.castShadow = object.receiveShadow = true;
        object.frustumCulled = false;
        // A little diffuse fill preserves the dark canvas in winter shade.
        const canvas = object.material as T.MeshStandardMaterial;
        // The first two levels share matched texels at the 675 UV islands.
        // Coarser automatic mips average across unrelated patches of skin,
        // hair and leather. Keep filtering within the baked border.
        canvas.customProgramCacheKey=()=> 'roman-stitched-atlas';
        canvas.onBeforeCompile=shader=>{
          // Some tiny UV charts contain stray skin-coloured texels inside
          // dark cloth. Use rest coordinates so the mask follows the suit
          // without changing skin, the shirt, front hardware or shoe trim.
          shader.vertexShader='varying vec3 romanRest;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\nromanRest=position;');
          shader.fragmentShader=`
            varying vec3 romanRest;
            vec3 romanFabric(vec3 color) {
              float x=abs(romanRest.x), y=romanRest.y, z=romanRest.z;
              float cloth=smoothstep(.17,.24,y)*(1.-smoothstep(.55,.595,x));
              cloth*=1.-smoothstep(1.43,1.51,y)*(1.-smoothstep(.08,.14,z));
              cloth*=1.-smoothstep(1.51,1.57,y);
              cloth*=1.-smoothstep(.82,.91,y)*(1.-smoothstep(-.06,.01,z));
              float peak=max(max(color.r,color.g),color.b);
              float jacket=smoothstep(.77,.95,y);
              float cutoff=mix(.023,.055,jacket);
              vec3 base=mix(vec3(.012,.011,.013),vec3(.023,.021,.013),jacket);
              if(y>1.26 && z>.16)base=vec3(.006,.005,.008);
              return mix(color,base,cloth*smoothstep(cutoff*.56,cutoff,peak));
            }
            vec4 romanAtlas(sampler2D atlas, vec2 coords) {
              vec2 p=coords*vec2(textureSize(atlas,0));
              vec2 dx=dFdx(p),dy=dFdy(p);
              float footprint=max(dot(dx,dx),dot(dy,dy));
              return textureLod(atlas,coords,.5*log2(clamp(footprint,1.0,4.0)));
            }
          `+shader.fragmentShader;
          for(const name of ['map_fragment','emissivemap_fragment','roughnessmap_fragment','metalnessmap_fragment','normal_fragment_maps'] as const){
            shader.fragmentShader=shader.fragmentShader.replace('#include <'+name+'>',
              T.ShaderChunk[name].replaceAll('texture2D(', 'romanAtlas(')
                .replace('diffuseColor *= sampledDiffuseColor;', 'diffuseColor *= vec4(romanFabric(sampledDiffuseColor.rgb),sampledDiffuseColor.a);')
                .replace('totalEmissiveRadiance *= emissiveColor.rgb;', 'totalEmissiveRadiance *= romanFabric(emissiveColor.rgb);'));
          }
        };
        canvas.emissiveMap=canvas.map;
        canvas.emissive.setRGB(.19,.17,.155);
      }
    });
    // Measured before any clip has touched the joints.
    this.driver = new RomanDriver(this.model,this.bones);
    this.line.name = 'Roman • whistle cord';
    this.line.visible = false;
    this.model.add(this.line);
    this.mixer = new T.AnimationMixer(this.model);
    for (const name of clips) {
      const clip = T.AnimationClip.findByName(gltf.animations,name);
      if (!clip) throw Error('Missing Roman animation ' + name);
      const action = this.actions[name] = this.mixer.clipAction(clip);
      action.setEffectiveWeight(Number(name === 'Idle')).play();
      action.paused = name !== 'Idle' && name !== 'Glide' && name !== 'Ride' && name !== 'Flop';
    }
  }

  equip(mounts: Mounts): void {
    const saved = sockets.map(name => {
      const mount = mounts[name], parent = mount.parent!;
      const position = mount.position.clone(), rotation = mount.quaternion.clone();
      this.bones.get(name === 'head' ? 'Head' : 'Chest')!.add(mount);
      mount.quaternion.identity();
      // Head is at the base of the skull. Other sockets are on the jacket, clear of the hood.
      if (name === 'head') mount.position.set(0,.166,-.003);
      if (name === 'neck') mount.position.set(0,.113,-.145);
      if (name === 'back') mount.position.set(0,0,.139);
      return () => {
        parent.add(mount);
        mount.position.copy(position);
        mount.quaternion.copy(rotation);
      };
    });
    this.restore = () => saved.forEach(fn => fn());
    this.model.visible = true;
    this.play('Hiccup',.68);
  }

  unequip(): void {
    this.restore?.();
    this.restore = undefined;
    this.model.visible = false;
    this.airborne = false;
    this.shot = undefined;
  }

  play(name:'Hiccup'|'Barge'|'Land',duration:number): void {
    this.shot = {name,duration,time:0};
  }

  /** Raise the right arm to carry a held toy, the same reach used for the tether. */
  brace = false;
  wrist(out:T.Vector3):T.Vector3 { return this.bones.get('WristR')!.getWorldPosition(out); }

  sole(index:number,out:T.Vector3):boolean {
    const ankle = this.bones.get(index ? 'AnkleR' : 'AnkleL')!;
    out.set(0,-.115,-.078).applyMatrix4(ankle.matrixWorld);
    return true;
  }

  update(g:GoatRagdoll, dt:number, alpha:number, mounts:Mounts, pilot:boolean):void {
    if(this.seat && !pilot){this.drive(this.seat,g,dt,alpha);return;}
    // Clips do not key every finger, so hand the joints back exactly as they were built.
    if(this.driving){this.driving=false;this.driver.release();}
    const {model,actions} = this;
    const loc = g.locomotion, size = g.size;
    const pose = g.world.getInterpolatedTransform(g.torso,alpha);
    const velocity = g.torso.linvel();
    const seated = pilot || (g.seated && !g.torso.isEnabled());
    const grounded = loc.grounded || g.pose === 'walk' || g.pose === 'gallop';
    const flight = !grounded && !seated && !loc.isClinging && !g.isRagdoll;
    const speed = Math.hypot(velocity.x,velocity.z)/size**.16;
    const moving = T.MathUtils.smoothstep(speed,.08,1.45);
    const run = T.MathUtils.smoothstep(speed,2.1,5.8);
    const special = seated ? 'Ride' : g.isRagdoll ? 'Flop' : loc.isClinging ? 'Climb' :
      loc.isGliding ? 'Glide' : flight ? 'Jump' : undefined;
    if (this.airborne && !special && !this.shot) this.play('Land',.28);
    this.airborne = flight;
    const sail = mounts.back.getObjectByName('optional hang-glider cosmetic');
    if (sail) updateSail(sail, special === 'Glide',dt);
    const ground = loc.groundHit;
    model.scale.setScalar(size);
    model.quaternion.copy(pose.rotation);
    if (!seated && !g.isRagdoll && !loc.isFlipping) {
      // Keep the human upright when the spring-suspended quadruped leans.
      this.v.set(0,0,1).applyQuaternion(model.quaternion);
      model.quaternion.setFromAxisAngle(UP,Math.atan2(this.v.x,this.v.z));
    }
    model.position.copy(pose.translation).addScaledVector(this.v.set(0,-.92,0).applyQuaternion(model.quaternion),size);
    if(pilot){
      placeSaucer(model,g,pose.translation);
      model.translateY(-.83*size);
    } else if(seated) model.position.y-=SEATED_DROP*size;
    this.stride = (this.stride + dt * T.MathUtils.clamp(speed/(1.7+run*1.24),.45,2.6))%1;
    for (const name of ['Walk','Run'] as const) actions[name].time = this.stride*actions[name].getClip().duration;
    const climb = loc.climbPhaseAt(pose.translation);
    actions.Climb.time = ((climb%1)+1)%1 * actions.Climb.getClip().duration;
    actions.Jump.time = loc.isFlipping ? .5 : T.MathUtils.clamp(.5-velocity.y/(16*Math.sqrt(size)),.22,.86);
    const shot = this.shot;
    let weight = 0;
    if (shot) {
      shot.time += dt;
      const t = Math.min(1,shot.time/shot.duration);
      actions[shot.name].time = t*actions[shot.name].getClip().duration;
      weight = Math.min(1,t*6,(1-t)*5);
      if (seated || g.isRagdoll || (special && shot.name === 'Land')) weight = 0;
      if (t>=1) this.shot=undefined;
    }
    const blend = dt ? 1-Math.exp(-22*dt) : 1;
    for(const name of clips){
      const base = special ? Number(name===special) : name==='Idle' ? 1-moving :
        name==='Walk' ? moving*(1-run) : name==='Run' ? moving*run : 0;
      const target = base*(1-weight)+(shot?.name===name ? weight : 0);
      const action=actions[name];
      action.weight += (target-action.weight)*blend;
      if (target===0 && action.weight<.0001) action.weight=0;
    }
    this.mixer.update(dt);
    const tether = g.interactions.tongueAnchorPoint;
    const arm = this.bones.get('ArmR')!;
    if(tether || this.brace) arm.quaternion.slerp(this.reach,.88);
    model.updateMatrixWorld(true);
    if(!special && ground && ground.normal.y>.55){
      // Ground the lower contact of the animated shoes, including heel strike.
      let clearance = Infinity;
      for (const side of ['L','R']) {
        for(const [joint,y,z] of soleProbes){
          const bone=this.bones.get(joint+side)!;
          this.v.set(0,y,z).applyMatrix4(bone.matrixWorld);
          const n=ground.normal,p=ground.point;
          clearance=Math.min(clearance,this.v.y-p.y+((this.v.x-p.x)*n.x+(this.v.z-p.z)*n.z)/n.y);
        }
      }
      // Only plant the support foot. Between strides the pelvis carries
      // through the airborne arc instead of dipping to drag a toe.
      if(actions.Run.weight>0){
        const hip=this.bones.get('Hips')!.getWorldPosition(this.v);
        const arc=(.856+.054*Math.cos(this.stride*4*Math.PI))*size;
        const correction=hip.y-ground.point.y-arc;
        clearance+=actions.Run.weight*Math.min(0,correction-clearance);
      }
      model.position.y-=T.MathUtils.clamp(clearance,-.24*size,.24*size);
      model.updateMatrixWorld(true);
    }
    this.line.visible=!!tether;
    if(tether){
      const hand=this.bones.get('WristR')!;
      model.worldToLocal(hand.getWorldPosition(this.line.position));
      model.worldToLocal(this.v.copy(tether)).sub(this.line.position);
      this.line.scale.y=this.v.length();
      this.line.position.addScaledVector(this.v,.5);
      this.line.quaternion.setFromUnitVectors(UP,this.v.normalize());
    }
  }

  private drive(seat:DriverSeat, g:GoatRagdoll, dt:number, alpha:number):void {
    const pose=g.world.getInterpolatedTransform(g.torso,alpha);
    this.clock+=dt;
    this.shot=undefined;this.airborne=false;this.line.visible=false;
    if(!this.driving){this.driving=true;this.driver.settle();}
    this.v.set(0,-.92*g.size,0).applyQuaternion(pose.rotation as T.Quaternion).add(pose.translation as T.Vector3);
    this.driver.apply(seat,this.v,pose.rotation as T.Quaternion,dt,this.clock);
  }

  dispose():void{
    this.unequip();
    this.model.removeFromParent();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    this.model.traverse(obj=>{
      if(obj instanceof T.SkinnedMesh)obj.skeleton.dispose();
      if(obj instanceof T.Mesh){
        obj.geometry.dispose();
        const m=obj.material as T.MeshStandardMaterial;
        m.map?.dispose(); m.normalMap?.dispose(); m.metalnessMap?.dispose(); m.dispose();
      }
    });
  }
}
