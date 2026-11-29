import * as T from 'three';
import type { StuntGear } from './StuntGear';

export class StuntVisuals {
  private rotorAngle = 0;
  private lastTime = 0;
  private readonly exhaust = new T.Group();
  private readonly foam = new T.Group();
  private readonly captured = new T.Group();
  private readonly cone = new T.ConeGeometry(1,1,14).translate(0,.5,0);
  private readonly pearl = new T.SphereGeometry(1,20,14);
  private readonly rim = new T.TorusGeometry(.91,.022,5,36,1.28);
  private readonly hot = new T.MeshBasicMaterial({color:0xfff2ab});
  private readonly flame = new T.MeshBasicMaterial({color:0xff884e});
  private readonly film = new T.MeshPhysicalMaterial({color:0x8fe7e0,transparent:true,opacity:.23,
    roughness:.12,metalness:.13,iridescence:.9,depthWrite:false});
  private readonly glint = new T.MeshBasicMaterial({color:0xffe0f3});

  constructor(world: T.Group) {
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
    for(let i=0;i<6;i++)this.foam.add(this.captured.clone());
    world.add(this.captured);
    this.captured.visible=false;
  }

  update(back:T.Mesh|undefined, head:T.Mesh|undefined, state:StuntGear, time:number, roam:boolean, camera:T.Vector3): void {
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
    const age=time-state.blowingAt;
    this.foam.visible=roam && back?.name==='bubble-organ' && age<1.25;
    if(this.foam.visible && back){
      if(this.foam.parent!==back)back.add(this.foam);
      this.foam.children.forEach((bubble,i)=>{
        const t=age-i*.09,side=i%2?1:-1;
        bubble.visible=t>=0 && t<.75;
        if(!bubble.visible)return;
        bubble.position.set(side*(.30+.27*t), (side<0?.42:.33)+t*.84,.15+t*.42);
        bubble.scale.setScalar((.04+.074*t)*(i%3===0?1.3:1));
      });
    }
    const target=state.bubble;
    this.captured.visible=roam && !!target;
    if(target && roam){
      this.captured.position.copy(target.position);
      this.captured.scale.setScalar(target.radius*(1+.035*Math.sin(time*12)));
      this.captured.lookAt(camera);
    }
  }

  dispose(): void {
    this.exhaust.removeFromParent();this.foam.removeFromParent();this.captured.removeFromParent();
    this.cone.dispose();this.pearl.dispose();this.rim.dispose();
    this.hot.dispose();this.flame.dispose();this.film.dispose();this.glint.dispose();
  }
}
