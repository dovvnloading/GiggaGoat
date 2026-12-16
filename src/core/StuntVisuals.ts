import { shoeTread } from './ShoePrint';
import * as T from 'three';
import type { StuntGear } from './StuntGear';

export class StuntVisuals {
  private rotorAngle = 0;
  private lastTime = 0;
  private readonly exhaust = new T.Group();
  private readonly captured = new T.Group();
  private readonly cone = new T.ConeGeometry(1,1,14).translate(0,.5,0);
  private readonly pearl = new T.SphereGeometry(1,20,14);
  private readonly rim = new T.TorusGeometry(.91,.022,5,36,1.28);
  private readonly hot = new T.MeshBasicMaterial({color:0xfff2ab});
  private readonly flame = new T.MeshBasicMaterial({color:0xff884e});
  private readonly film = new T.MeshPhysicalMaterial({color:0x8fe7e0,transparent:true,opacity:.23,
    roughness:.12,metalness:.13,iridescence:.9,depthWrite:false});
  private readonly glint = new T.MeshBasicMaterial({color:0xffe0f3});

  private readonly effects = new T.Group();
  private readonly chalkMaterial = new T.MeshBasicMaterial({polygonOffset:true,polygonOffsetFactor:-1});
  private readonly stampGeometry = new T.SphereGeometry(1,8,5);
  private readonly stamps = new T.InstancedMesh(this.stampGeometry,this.chalkMaterial,128);
  private readonly soles = new T.InstancedMesh(shoeTread(),this.chalkMaterial,64);
  private readonly transform = new T.Object3D();
  private readonly up = new T.Vector3(0,1,0);
  private readonly normal = new T.Vector3();
  private readonly pigment = new T.Color();
  private readonly palette = [0xff6082,0xffac40,0xffe695,0x48dbaf,0x67cadc,0x8784f1,0xf59ae8,0xdf89ff,0xffebd2];
  private readonly fireflies = new T.Group();
  private readonly wingMaterial=new T.MeshBasicMaterial({color:0xb9f1da});
  private readonly wings=new T.InstancedMesh(this.stampGeometry,this.wingMaterial,18);
  private readonly waveGeometry = new T.TorusGeometry(1,.025,6,64);
  private readonly wave = new T.Mesh(this.waveGeometry,this.hot);
  private readonly notes = new T.Group();

  constructor(world: T.Group) {
    this.soles.count=0;
    this.soles.name='chalk-sneakers';
    this.soles.frustumCulled=false;
    this.effects.add(this.soles);
    this.stamps.count=0;
    this.stamps.frustumCulled=false;
    this.wave.rotation.x=Math.PI/2;
    this.wave.visible=false;
    for(let i=0;i<9;i++){
      const insect=new T.Mesh(this.pearl,this.hot);
      insect.scale.set(.063,.048,.082);
      this.fireflies.add(insect);
    }
    for(let i=0;i<3;i++){
      const note=new T.Group();
      const head=new T.Mesh(this.pearl,this.hot);
      head.scale.set(.027,.018,.016);note.add(head);
      const stem=new T.Mesh(this.pearl,this.hot);
      stem.scale.set(.005,.044,.005);stem.position.set(.023,.036,0);note.add(stem);
      this.notes.add(note);
    }
    this.wings.frustumCulled=false;
    this.effects.add(this.stamps,this.fireflies,this.wings,this.wave);
    world.add(this.effects);
    // The thin film stays clear over the prop and catches colour around its silhouette.
    this.film.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.0);
        vec3 filmTint = mix(vec3(.15,.85,.95), vec3(1.0,.41,.70), smoothstep(.28,.77,rim));
        outgoingLight = mix(outgoingLight, filmTint, .36 + rim*.56);
        diffuseColor.a = .12 + .84*rim;
        #include <opaque_fragment>`);
    };
    for(const side of [-1,1]){
      const nozzle = new T.Group();
      nozzle.position.set(side*.255,.145,.125);
      nozzle.rotation.set(-.62,0,side*.13,'ZXY');
      const plume = new T.Mesh(this.cone,this.flame);
      plume.position.y=-.239;plume.rotation.z=Math.PI;plume.scale.set(.076,.39,.076);
      const core = new T.Mesh(this.cone,this.hot);
      core.position.y=-.242;core.rotation.z=Math.PI;core.scale.set(.085,.21,.085);
      nozzle.add(plume,core);this.exhaust.add(nozzle);
    }
    const shell = new T.Mesh(this.pearl,this.film);
    const glint = new T.Mesh(this.rim,this.glint);
    glint.position.z=.4;glint.rotation.z=.55;
    this.captured.add(shell,glint);
    world.add(this.captured);
    this.captured.visible=false;
  }

  update(back:T.Mesh|undefined, head:T.Mesh|undefined, state:StuntGear, time:number, roam:boolean, camera:T.Vector3): void {
    this.extraEffects(back,head,state,time,roam);
    const rotor = head?.getObjectByName('whirlybird-rotor');
    const dt = Math.max(0, Math.min(.1, time-this.lastTime));
    this.lastTime = time;
    if(rotor){
      this.rotorAngle = (this.rotorAngle+dt*(roam && state.windmilling ? 28 : 2.6))%(2*Math.PI);
      rotor.rotation.y = this.rotorAngle;
    }
    const jetAge = time-state.jetAt;
    this.exhaust.visible = roam && back?.name==='soda-jumper' && jetAge<.48;
    if(this.exhaust.visible && back){
      if(this.exhaust.parent!==back)back.add(this.exhaust);
      const length = Math.min(1,(.48-jetAge)*6)*(.9+.1*Math.cos(jetAge*64));
      for(const nozzle of this.exhaust.children){
        nozzle.children[0]!.scale.y=.39*length;
        nozzle.children[1]!.scale.y=.21*length;
      }
    }
    const target=state.bubble;
    this.captured.visible=roam && !!target;
    if(target && roam){
      this.captured.position.copy(target.position);
      this.captured.scale.setScalar(target.radius*(1+.035*Math.sin(time*12)));
      this.captured.lookAt(camera);
    }
  }

  private extraEffects(back:T.Mesh|undefined, head:T.Mesh|undefined,state:StuntGear,time:number,roam:boolean):void {
    this.effects.visible=roam;
    this.stamps.count=this.soles.count=0;
    if(roam && back?.name==='chalk-saddle'){
      for(const mark of state.prints){
        const age=time-mark.time;
        if(age>=18)continue;
        const fade=Math.min(1,18-age),t=this.transform;
        this.normal.copy(mark.normal).normalize();
        if(mark.shoe){
          t.position.copy(mark.position).addScaledVector(this.normal,.017);
          t.quaternion.setFromUnitVectors(this.up,this.normal);
          t.rotateY(-mark.heading);
          t.translateX(mark.side*.117*mark.size);
          t.rotateY(-mark.side*.095);
          t.scale.setScalar(fade*mark.size);t.updateMatrix();
          const index=this.soles.count++;
          this.soles.setMatrixAt(index,t.matrix);
          this.soles.setColorAt(index,this.pigment.setHex(this.palette[mark.colour]!));
          continue;
        }
        for(const toe of [-1,1]){
          t.position.copy(mark.position).addScaledVector(this.normal,.016);
          t.quaternion.setFromUnitVectors(this.up,this.normal);
          t.rotateY(-mark.heading);
          t.translateX((mark.colour%2 ? .12 : -.12)+toe*.047);
          t.rotateY(toe*.17);
          t.scale.set(.041*fade,.014,.112*fade);t.updateMatrix();
          const index=this.stamps.count++;
          this.stamps.setMatrixAt(index,t.matrix);
          this.stamps.setColorAt(index,this.pigment.setHex(this.palette[mark.colour]!));
        }
      }
      this.soles.instanceMatrix.needsUpdate=true;
      if(this.soles.instanceColor)this.soles.instanceColor.needsUpdate=true;
      this.stamps.instanceMatrix.needsUpdate=true;
      if(this.stamps.instanceColor)this.stamps.instanceColor.needsUpdate=true;
    }
    const beacon=state.beacon;
    this.fireflies.visible=!!beacon && time-beacon.at<3 && head?.name==='beacon-crown';
    this.wings.visible=this.fireflies.visible;
    if(beacon && this.fireflies.visible){
      const age=time-beacon.at,d=beacon.direction;
      this.fireflies.children.forEach((f,i)=>{
        const phase=(age*.63+i/9)%1,dist=phase*beacon.reach,wave=Math.sin(phase*9+i)*.24;
        f.position.set(beacon.from.x+d.x*dist-d.z*wave,beacon.from.y+.26+Math.sin(phase*5+i)*.17,beacon.from.z+d.z*dist+d.x*wave);
        const size=.046+.036*Math.sin(Math.PI*phase);
        f.scale.set(size*.65,size*.63,size*1.2);
        f.rotation.y=Math.atan2(d.x,d.z);
        const flap=.45+.4*Math.sin(age*29+i);
        for(const side of [-1,1]){
          const t=this.transform;t.position.copy(f.position);t.rotation.set(0,f.rotation.y,0);
          t.translateX(side*size*.88);t.translateZ(size*.72);t.translateY(size*.52);
          t.rotateZ(side*flap);t.scale.set(size*.98,size*.16,size*.48);t.updateMatrix();
          this.wings.setMatrixAt(2*i+(side===1?1:0),t.matrix);
        }
      });
    }
    if(this.wings.visible)this.wings.instanceMatrix.needsUpdate=true;
    const impact=state.impact;
    this.wave.visible=!!impact && back?.name==='meteor-mail' && time-impact.at<.43;
    if(impact && this.wave.visible){
      const t=(time-impact.at)/.43;
      this.wave.position.copy(impact.position);this.wave.position.y+=.13+.58*t;
      this.wave.scale.setScalar(.12+impact.radius*t);
    }
    const scratch=state.scratch;
    this.notes.visible=roam && back?.name==='scratch-deck' && !!scratch && time-scratch.at<.85;
    if(this.notes.visible && back && scratch){
      if(this.notes.parent!==back)back.add(this.notes);
      this.notes.children.forEach((n,i)=>{const t=time-scratch.at;n.position.set(.11*Math.sin(i*2+t*5),.22+t*.55+i*.066,.1+t*.26);});
    }
  }

  dispose(): void {
    this.notes.removeFromParent();this.effects.removeFromParent();this.stamps.dispose();
    this.soles.dispose();this.soles.geometry.dispose();
    this.wings.dispose();this.wingMaterial.dispose();
    this.waveGeometry.dispose();this.stampGeometry.dispose();this.chalkMaterial.dispose();
    this.exhaust.removeFromParent();this.captured.removeFromParent();
    this.cone.dispose();this.pearl.dispose();this.rim.dispose();
    this.hot.dispose();this.flame.dispose();this.film.dispose();this.glint.dispose();
  }
}
