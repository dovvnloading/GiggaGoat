import * as THREE from 'three';
import type { Toybox, ToyCue, ToyId } from './Toybox';
import type { Vec3 } from '../physics';
import { FOAM_MAX_BLOBS, FOAM_MAX_PUFFS, FOAM_MAX_RIDERS } from './FoamCannon';

const PALETTE: Record<ToyId, number> = {gas:0x9edb42,glob:0x79f735,brew:0xf448a2,sock:0xbe82ff,pogo:0x88cb41,duck:0xffba27,foam:0xff9be0,
  chicken:0xffd53a,boombox:0x57d8e8,balloons:0xff5d8f,confetti:0xffc62e};
/** Candy tints that stripe the white foam like a squirt of rainbow toothpaste. */
const FOAM_TINTS = [0xff5fc0, 0x38d6f5, 0xffd83a, 0x5fe870].map(hex => new THREE.Color(hex));
const FOAM_WHITE = new THREE.Color(0xf4f0e6);
/** Each blob is a core with a ring of lobes and a few small bubbles on top: [x, y, z, size]. */
const FOAM_LOBES: readonly (readonly [number, number, number, number])[] = [
  [0,0,0,1], [.62,-.12,.18,.62], [-.5,-.08,.42,.66], [-.2,-.1,-.64,.6], [.4,.05,-.5,.55],
  [.1,.62,.12,.58], [-.34,.5,-.2,.42], [.36,.78,-.1,.3], [-.05,1.02,.08,.2],
];
const FOAM_INSTANCES = FOAM_MAX_BLOBS * FOAM_LOBES.length + FOAM_MAX_PUFFS + FOAM_MAX_RIDERS * 4;

/** Reuse a fixed set of opaque meshes. Toy use never adds particles to the physics world. */
export class ToyEffects {
  readonly root = new THREE.Group();
  private readonly ball = new THREE.SphereGeometry(1, 12, 8);
  private readonly materials = new Map<number, THREE.MeshToonMaterial>();
  private readonly duck = new THREE.Group();
  private readonly glob: THREE.Mesh;
  private readonly can = new THREE.Group();
  private readonly pickle = new THREE.Group();
  private readonly cylinder = new THREE.CylinderGeometry(1,1,1,16);
  private readonly coil = new THREE.TorusGeometry(.19,.035,6,16);
  private readonly cone = new THREE.CylinderGeometry(1,.55,1,16);
  private readonly spike = new THREE.ConeGeometry(1,1,10);
  private readonly foamBall = new THREE.SphereGeometry(1, 20, 14);
  /** Where a foamed prop is drawn this frame; supplied by the view, which owns interpolation. */
  riderPosition?: (handle: number) => Vec3 | undefined;
  /** Roman's right hand while he carries the cannon; false when the goat is the one playing. */
  hand?: (active: boolean, out: THREE.Vector3) => boolean;
  private readonly grip = new THREE.Vector3();
  private readonly gripOffset = new THREE.Vector3();
  private pickleAge = 10;
  private sipAge = 10;
  private readonly motes: { mesh: THREE.Mesh; velocity: THREE.Vector3; age: number; radius: number }[] = [];
  private slot = 0;
  private trailAt = 0;
  private lastTime = -1;
  private readonly foam: THREE.InstancedMesh;
  private readonly zooka = new THREE.Group();
  private readonly lump = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private bubbleAt = 0;
  private readonly pulse = (cue: ToyCue) => {
    if (cue.toy === 'pogo') this.pickleAge = 0;
    if (cue.toy === 'brew') this.sipAge = 0;
    const count = cue.toy === 'gas' ? 16 : 7;
    for (let i=0; i<count; i++) {
      const a = i * 2.39996;
      const radius = (cue.toy === 'gas' ? .52 : .18) * cue.strength;
      this.spawn(cue.position, PALETTE[cue.toy], radius, Math.cos(a)*2.6, .6+i%4*.65, Math.sin(a)*2.6);
    }
  };
  constructor(private readonly toys: Toybox) {
    const bulb = (parent: THREE.Group, color: number, x:number,y:number,z:number, sx:number,sy:number,sz:number) => {
      const mesh = new THREE.Mesh(this.ball, this.material(color));
      mesh.position.set(x,y,z); mesh.scale.set(sx,sy,sz); parent.add(mesh); return mesh;
    };
    const tin = (color:number, y:number, radius:number, height:number) => {
      const mesh=new THREE.Mesh(this.cylinder,this.material(color));
      mesh.position.y=y; mesh.scale.set(radius,height,radius);
      this.can.add(mesh);
    };
    tin(0xdf2887,0,.20,.55);
    tin(0xe4ece7,.29,.21,.033); tin(0xf2d6ca,-.29,.21,.036);
    tin(0xfce08e,-.07,.204,.12);
    bulb(this.can,0x64344f,0,.31,-.055,.078,.012,.046);
    bulb(this.pickle,0x6eaf29,0,.12,0,.26,.19,.50);
    for (let i=0;i<5;i++) {
      const ring=new THREE.Mesh(this.coil,this.material(0xd9d7e2));
      ring.position.y=-.04-i*.075; ring.rotation.x=Math.PI/2+.12;
      this.pickle.add(ring);
    }
    bulb(this.pickle,0xe59828,0,-.39,0,.22,.042,.22);
    for (const side of [-1,1]) bulb(this.pickle,0x97cd4a,side*.19,.22,.13,.073,.057,.074);
    this.can.visible=this.pickle.visible=false;
    this.root.add(this.can,this.pickle);
    this.root.name='Free-roam toys';
    this.root.add(this.duck);
    bulb(this.duck,0xffbd19,0,.33,0,.49,.31,.62);
    bulb(this.duck,0xffce2c,0,.75,-.27,.35,.34,.34);
    bulb(this.duck,0xff7828,0,.69,-.59,.22,.084,.20);
    for (const side of [-1,1]) {
      bulb(this.duck,0x2c2138,side*.19,.82,-.51,.054,.065,.049);
      bulb(this.duck,0xff9e1b,side*.43,.39,.03,.12,.15,.31);
    }
    this.glob=bulb(this.root,PALETTE.glob,0,0,0,.24,.19,.31);
    for(let i=0;i<72;i++) {
      const mesh=bulb(this.root,PALETTE.gas,0,0,0,1,1,1);
      mesh.visible=false;
      this.motes.push({mesh,velocity:new THREE.Vector3(),age:1,radius:0});
    }
    this.duck.visible=this.glob.visible=false;
    // All foam is one instanced draw: blobs, flying dollops and the hats on foamed props.
    // Glossy and smoothly shaded, so each lobe reads as a round wet bubble rather than a flat disc.
    this.foam = new THREE.InstancedMesh(this.foamBall,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3, metalness: 0, emissive: 0x241a2c }), FOAM_INSTANCES);
    this.foam.name = 'Foam-zooka foam';
    this.foam.frustumCulled = false;
    this.foam.count = 0;
    this.foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.foam.setColorAt(0, FOAM_WHITE);
    this.root.add(this.foam);
    this.buildZooka(bulb);
    toys.listeners.add(this.pulse);
  }
  /** A chunky toy cannon: teal barrel, orange trumpet muzzle, a pink foam tank and a rhino-horn sight. */
  private buildZooka(bulb: (parent: THREE.Group, color: number, x:number,y:number,z:number, sx:number,sy:number,sz:number) => THREE.Mesh): void {
    const tube = (color:number, z:number, radius:number, length:number, flare = 1) => {
      const mesh = new THREE.Mesh(flare === 1 ? this.cylinder : this.cone, this.material(color));
      mesh.rotation.x = -Math.PI/2; mesh.position.z = z; mesh.scale.set(radius, length, radius);
      this.zooka.add(mesh); return mesh;
    };
    tube(0x18bfc4, 0, .2, .86);
    for (const z of [-.3, .06, .36]) tube(0xffd23f, z, .225, .07);
    tube(0xff7a1a, -.58, .34, .34, 0);
    tube(0xffb347, -.745, .345, .05);
    bulb(this.zooka, 0xfffdf4, 0, 0, -.7, .25, .25, .12);
    bulb(this.zooka, 0xff5fc0, 0, .34, .12, .27, .25, .3);
    bulb(this.zooka, 0xffffff, .1, .46, .02, .07, .05, .08);
    bulb(this.zooka, 0x7deaff, 0, .56, .12, .1, .07, .1);
    const horn = new THREE.Mesh(this.spike, this.material(0xfff3d6));
    horn.position.set(0, .3, -.36); horn.scale.set(.07, .26, .07); horn.rotation.x = -.5;
    this.zooka.add(horn);
    const grip = new THREE.Mesh(this.cylinder, this.material(0x6b3fa0));
    grip.position.set(0, -.27, .2); grip.scale.set(.075, .34, .075); grip.rotation.x = .3;
    this.zooka.add(grip);
    bulb(this.zooka, 0x0f8f9c, 0, 0, .44, .19, .19, .08);
    this.zooka.visible = false;
    this.root.add(this.zooka);
  }
  private lumpAt(index:number, x:number, y:number, z:number, sx:number, sy:number, color:THREE.Color): number {
    if (index >= FOAM_INSTANCES) return index;
    this.lump.position.set(x,y,z); this.lump.scale.set(sx,sy,sx); this.lump.updateMatrix();
    this.foam.setMatrixAt(index,this.lump.matrix); this.foam.setColorAt(index,color);
    return index+1;
  }
  private updateFoam(now:number, p:Vec3, size:number, heading:number):void {
    const foam=this.toys.foam;
    this.zooka.visible=foam.spray>0;
    const held=this.hand?.(foam.spray>0,this.grip) ?? false;
    if(held) {
      // Roman grips the handle: the cannon hangs from his raised right hand and points where he aims.
      const kick=Math.sin(now*38)*.03, scale=size*1.3;
      this.zooka.scale.setScalar(scale*(1+kick));
      this.zooka.rotation.set(Math.asin(Math.max(-1,Math.min(1,foam.aim.y))),-heading,Math.sin(now*19)*.05,'YXZ');
      this.zooka.position.copy(this.grip).sub(this.gripOffset.set(0,-.42,.22).multiplyScalar(scale).applyEuler(this.zooka.rotation));
    } else if(this.zooka.visible) {
      const sn=Math.sin(heading), cs=Math.cos(heading), kick=Math.sin(now*38)*.035;
      // Shoulder-mounted and toed out a little, so the barrel shows from the chase camera.
      this.zooka.position.set(p.x+(.7*sn+.85*cs)*size,p.y+(.95+kick)*size,p.z+(-.7*cs+.85*sn)*size);
      this.zooka.scale.setScalar(size*1.6*(1+kick));
      this.zooka.rotation.set(Math.asin(Math.max(-1,Math.min(1,foam.aim.y))),-heading-.32,Math.sin(now*19)*.06,'YXZ');
    }
    for(const splat of foam.drainSplats()) {
      for(let i=0;i<5;i++) {
        const a=i*1.2566+splat.hue;
        this.spawn(splat.position,i%2?0xfffdf4:FOAM_TINTS[splat.hue % FOAM_TINTS.length]!.getHex(),.2,Math.cos(a)*1.9,1.4+i%3*.7,Math.sin(a)*1.9);
      }
    }
    let n=0;
    for(const blob of foam.blobs) {
      const age=now-blob.born, left=blob.expires-now, tint=FOAM_TINTS[blob.hue % FOAM_TINTS.length]!;
      // Pop in with an overshoot, jiggle forever, squash when bounced on and shiver before popping.
      const pop=1+.32*Math.sin(Math.min(1,age/.55)*Math.PI)*(1-Math.min(1,age/.55));
      const dying=left<1.2 ? .82+.18*left/1.2+.05*Math.sin(now*46) : 1;
      const squash=now-blob.bouncedAt<.4 ? Math.sin((now-blob.bouncedAt)/.4*Math.PI)*.3 : 0;
      const r=blob.size*pop*dying;
      for(const [i,[x,y,z,s]] of FOAM_LOBES.entries()) {
        const wobble=1+.1*Math.sin(now*5.2+blob.id*1.9+i*2.1);
        const spin=blob.id*1.37, cx=x*Math.cos(spin)-z*Math.sin(spin), cz=x*Math.sin(spin)+z*Math.cos(spin);
        this.tint.copy(FOAM_WHITE);
        // A white core, a rainbow ring of lobes and white bubbles on top.
        if(i===0) this.tint.lerp(tint,.12); else if(i<7) this.tint.lerp(FOAM_TINTS[(blob.hue+i) % FOAM_TINTS.length]!,i%2?.9:.55);
        n=this.lumpAt(n,blob.position.x+cx*r*(1+squash*.5),blob.position.y+(y*(1-squash)-.08*squash)*r,blob.position.z+cz*r*(1+squash*.5),
          r*s*wobble*(1+squash*.4),r*s*(2-wobble)*(1-squash*.7),this.tint);
      }
      if(now>=this.bubbleAt && (blob.id+Math.floor(now*3))%4===0) {
        this.spawn({x:blob.position.x+Math.sin(now*7+blob.id)*r*.5,y:blob.position.y+r*.9,z:blob.position.z+Math.cos(now*5+blob.id)*r*.5},
          0xffffff,.09,Math.sin(now*3+blob.id)*.3,1.1,Math.cos(now*4+blob.id)*.3);
      }
    }
    if(now>=this.bubbleAt) this.bubbleAt=now+.16;
    for(const [i,puff] of foam.puffs.entries()) {
      const s=.16+.22*Math.min(1,(2.2-puff.life)/.5);
      this.tint.copy(FOAM_WHITE);
      if(i%2) this.tint.lerp(FOAM_TINTS[puff.hue % FOAM_TINTS.length]!,.8);
      n=this.lumpAt(n,puff.position.x,puff.position.y,puff.position.z,s,s*.9,this.tint);
    }
    for(const rider of foam.riders) {
      const at=this.riderPosition?.(rider.handle);
      if(!at) continue;
      const fade=Math.min(1,(rider.until-now)/.5), tint=FOAM_TINTS[rider.hue % FOAM_TINTS.length]!;
      for(let i=0;i<4;i++) {
        const a=i*1.5708+now*1.4+rider.handle, s=(i?.3:.46)*fade*(1+.08*Math.sin(now*8+i));
        n=this.lumpAt(n,at.x+(i?Math.cos(a)*.34:0),at.y+.62+(i?-.12:.06),at.z+(i?Math.sin(a)*.34:0),s,s,i%2?tint:FOAM_WHITE);
      }
    }
    this.foam.count=n;
    this.foam.visible=n>0;
    if(n) {
      this.foam.instanceMatrix.needsUpdate=true;
      if(this.foam.instanceColor) this.foam.instanceColor.needsUpdate=true;
    }
  }
  private material(color:number): THREE.MeshToonMaterial {
    let mat=this.materials.get(color);
    if(!mat) {mat=new THREE.MeshToonMaterial({color});this.materials.set(color,mat);}
    return mat;
  }
  private spawn(p:Vec3,color:number,radius:number,x:number,y:number,z:number):void {
    const m=this.motes[this.slot++ % this.motes.length]!;
    m.age=0;m.radius=radius;m.velocity.set(x,y,z);
    m.mesh.position.set(p.x,p.y,p.z);m.mesh.scale.setScalar(radius*.55);
    m.mesh.material=this.material(color);m.mesh.visible=true;
  }
  update(now:number, p:Vec3, size:number, heading:number, grounded:boolean):void {
    const dt=this.lastTime<0 ? 0 : Math.min(.1, Math.max(0,now-this.lastTime));
    this.lastTime=now;
    this.sipAge+=dt; this.pickleAge+=dt;
    const sn=Math.sin(heading), cs=Math.cos(heading);
    this.can.visible=this.sipAge<.72 && this.toys.brew>0;
    if(this.can.visible) {
      this.can.position.set(p.x+(.8*sn+.34*cs)*size,p.y+.55*size,p.z+(-.8*cs+.34*sn)*size);
      this.can.scale.setScalar(size); this.can.rotation.set(.28,-heading,-.9*Math.sin(this.sipAge/.72*Math.PI));
    }
    this.pickle.visible=this.pickleAge<2.4 && (!grounded || this.pickleAge<.10);
    if(this.pickle.visible) {
      this.pickle.position.set(p.x,p.y-.65*size,p.z); this.pickle.rotation.y=-heading;
      this.pickle.scale.set(size*1.25, size*(.75+.24*Math.min(1,this.pickleAge/.14)),size*1.25);
    }
    this.root.visible=this.toys.available;
    this.updateFoam(now,p,size,heading);
    this.duck.visible=!!this.toys.duck;
    if(this.toys.duck) {
      const d=this.toys.duck.position;
      this.duck.position.set(d.x,d.y+.04,d.z);
      this.duck.rotation.y=now*.8;
    }
    const shot=this.toys.glob;
    this.glob.visible=!!shot;
    if(shot) {
      this.glob.position.set(shot.position.x,shot.position.y,shot.position.z);
      const s=shot.stuck ? .34+.065*Math.sin(now*30) : .23;
      this.glob.scale.set(s,s*.85,s);
    }
    if(now>=this.trailAt) {
      this.trailAt=now+.08;
      if(this.toys.brew>0) {
        const side = Math.floor(now*12)%2 ? 1 : -1;
        const at = {x:p.x+(.34*side*cs-.52*sn)*size, y:p.y-.16*size, z:p.z+(.34*side*sn+.52*cs)*size};
        this.spawn(at,side>0 ? 0xff86d0 : 0x83f1ef,.075*size,cs*side*.8,.4,sn*side*.8);
      }
      if(this.toys.magnet>0) {
        const a=now*7;
        this.spawn({x:p.x+2*Math.cos(a),y:p.y+.4,z:p.z+2*Math.sin(a)},PALETTE.sock,.14,-Math.cos(a)*2,0,-Math.sin(a)*2);
      }
      if(shot && !shot.stuck) this.spawn(shot.position,PALETTE.glob,.13,0,-.5,0);
    }
    for(const m of this.motes) {
      if(!m.mesh.visible) continue;
      m.age+=dt;
      if(m.age>=.62) {m.mesh.visible=false;continue;}
      m.mesh.position.addScaledVector(m.velocity,dt);
      m.mesh.scale.setScalar(m.radius*(.6+Math.sin(m.age/.62*Math.PI)*.7)*(1-m.age/.62));
    }
  }
  dispose():void {
    this.toys.listeners.delete(this.pulse);
    this.root.removeFromParent();this.ball.dispose(); this.cylinder.dispose(); this.coil.dispose(); this.cone.dispose(); this.spike.dispose(); this.foamBall.dispose();
    this.foam.dispose(); (this.foam.material as THREE.Material).dispose();
    for(const m of this.materials.values()) m.dispose();
  }
}
