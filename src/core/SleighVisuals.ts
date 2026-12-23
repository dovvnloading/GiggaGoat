import * as THREE from 'three';
import { bowParts, candyCane, gift, kit, lantern, PALETTE as c, sleighHull, starGeometry,
  wreathGeometry } from '../world/winterlight-visuals';
import type { SleighMail } from './SleighMail';

function mailCoach() {
  const k = kit();
  k.adopt(sleighHull().rotateY(Math.PI/2).scale(1.58,1.25,1.52));
  k.box(0,.78,0,1.97,.14,2.6,c.purple);
  k.box(0,.96,0,1.2,.25,1.27,c.gold);
  k.box(0,1.09,0,1.22,.13,1.3,c.purple);
  k.box(0,1.09,.99,1.8,.66,.18,c.red);
  for (const side of [-1,1]) {
    k.rod([side*.95,1.08,1.94],[side*.95,1.08,-1.96],.065,c.gold);
    lantern(k,side*1.03,1.32,-1.95,.64);
    gift(k,side*.57,.74,1.56,.95,.78,.93,side<0 ? c.pine : c.purple,c.gold,side*.1);
    gift(k,side*.71,1.55,1.62,.62,.5,.61,side<0 ? c.red : 0x109b9b,c.ivory,-side*.14);
    candyCane(k,side*.97,1.33,1.79,1.15,-side*.55);
    for (let i=-2;i<=2;i++) k.oval(side*1.29,.84,i*.71,.15,.15,.15,i%2 ? c.gold : c.ivory);
  }
  // Ribbon reins with a peppermint grip for each hand.
  for (const side of [-1,1]) {
    k.rod([side*.95,1.1,-1.5],[side*.5,1.5,-.8],.03,c.red);
    k.rod([side*.5,1.5,-.8],[side*.22,1.64,-.22],.03,c.red);
    k.rod([side*.22,1.58,-.13],[side*.22,1.74,-.15],.042,c.ivory);
  }
  k.adopt(wreathGeometry(.45,3).translate(0,1.21,2.29));
  k.cylinder(0,1.09,-1.52,.37,.58,.76,c.iron,12);
  k.cylinder(0,1.47,-1.52,.51,.51,.13,c.gold,16);
  return k.merged('sleigh-mail-coach');
}

function boxOBlaster() {
  const k = kit();
  // Brass trunnions, a ribboned breech, peppermint barrel and flared bell.
  gift(k,0,-.39,.03,.97,.8,.9,c.red,c.gold,0);
  for (const side of [-1,1]) {
    k.rod([side*.48,0,0],[side*.59,0,0],.24,c.gold,12);
    k.oval(side*.59,0,0,.1,.28,.28,c.pine);
  }
  for (let i=0;i<6;i++) k.rod([0,0,-.4-i*.15],[0,0,-.55-i*.15],.316,i%2 ? c.red : c.ivory,16);
  for (const z of [-.45,-1.28,-1.49]) k.rod([0,0,z+.07],[0,0,z-.07],z===-.45?.38:.45,c.gold,16);
  k.rod([0,0,-1.28],[0,0,-1.49],.39,c.pine,16);
  k.add(new THREE.CircleGeometry(.397,16).rotateY(Math.PI),c.coal,0,0,-1.55);
  k.add(new THREE.TorusGeometry(.185,.044,6,16),c.gold,0,.61,-.88);
  k.box(0,.38,-.88,.07,.18,.07,c.gold);
  return k.merged('box-o-blaster');
}

function chimney() {
  const k = kit();
  for (let i=0;i<5;i++) for (const sign of [-1,1]) {
    const y=-3.65+i*.68;
    for (let j=-1;j<=1;j++) {
      k.box(j*1.18,y,sign*1.59,1.15,.65,.37,(i+j)%2 ? c.red : 0x992639);
      k.box(sign*1.59,y,j*.93,.37,.65,.9,(i+j)%2 ? c.red : 0x992639);
    }
    if (i===0 || i===4) {
      k.box(0,y+.37,sign*1.65,4.34,.43,1,c.gold);
      k.box(sign*1.65,y+.37,0,1,.43,2.32,c.gold);
      for (let n=-2;n<=2;n++) k.oval(n*.82,y+.6,sign*1.74,1.4,.62,1.17,c.snow);
    }
  }
  k.adopt(wreathGeometry(.86,7).translate(0,-2.29,1.88));
  k.box(0,-1,0,3,.2,3,c.coal);
  for (let i=0;i<8;i++) k.oval(2*Math.cos(i*.785),-4.31,2*Math.sin(i*.785),3.8,1.6,3.8,c.snow);
  return k.merged('sky-chimney');
}

export class SleighVisuals {
  readonly root = new THREE.Group();
  private readonly paint = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  private readonly bright = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false});
  private readonly coach = new THREE.Mesh(mailCoach(),this.paint);
  private readonly gun = new THREE.Mesh(boxOBlaster(),this.paint);
  private readonly receiver = new THREE.Mesh(chimney(),this.paint);
  private readonly gate = new THREE.Mesh(wreathGeometry(8,9),this.bright);
  private readonly star = new THREE.Mesh(starGeometry(2.1,.54),new THREE.MeshBasicMaterial({color:c.gold,fog:false}));
  private readonly ice = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4,0),
    new THREE.MeshPhongMaterial({color:0x6adbff,flatShading:true,transparent:true,opacity:.83}));
  private readonly parcel;
  private readonly sparkles;
  private readonly post;
  // A moving veil beyond the coach. The star and wreath draw over it even in a whiteout.
  private readonly cloud = new THREE.Mesh(new THREE.SphereGeometry(26,24,16),
    new THREE.ShaderMaterial({
      side:THREE.BackSide, depthWrite:false, transparent:true,
      uniforms:{ clock:{value:0}, strength:{value:0} },
      vertexShader:`varying vec3 ray;
        void main(){
          ray=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec3 ray;
        uniform float clock, strength;
        void main(){
          vec3 v=normalize(ray);
          float w=dot(v,vec3(5.,12.,-4.)) + clock;
          float swirl=sin(w+sin(v.z*9.+clock*.5))*.23 + sin(w*2.4+v.x*7.)*.1;
          float frost=clamp(.35-.42*v.y+swirl+strength*.21,0.,1.);
          gl_FragColor=vec4(mix(vec3(.17,.30,.55),vec3(.69,.83,.96),frost), .87*smoothstep(0.,.65,strength));
          #include <colorspace_fragment>
        }`,
    }));

  constructor() {
    const post = kit();
    for (const side of [-1,1]) {
      candyCane(post,side*2.6,-.47,2.35,4.6,side*1.55);
      lantern(post,side*2.6,3,2.35,.9);
    }
    post.adopt(wreathGeometry(.98,5).translate(0,4.45,2.35));
    bowParts(post,0,3.65,2.58,.6,c.red);
    for (const side of [-1,1]) post.rod([side*.83,4.56,2.35],[side*2.62,3.5,2.35],.066,c.gold);
    this.post = post.finish('summit-mail-arch',this.paint);
    const box = kit();
    gift(box,0,-.42,0,1,.84,1,c.red,c.gold,0);
    this.parcel = box.finish('express-parcel',this.bright);
    const stars = kit();
    for (let i=0;i<16;i++) stars.add(starGeometry(.27,.12),i%2 ? c.gold : c.ivory,
      Math.cos(i*2.4)*3,i%5-2,Math.sin(i*2.4)*3);
    this.sparkles = stars.finish('mail-stars',this.bright);
    this.coach.add(this.gun);
    this.cloud.renderOrder = 4;
    this.star.material.transparent = this.bright.transparent = true;
    this.star.renderOrder = this.gate.renderOrder = this.parcel.renderOrder = this.sparkles.renderOrder = 5;
    this.root.add(this.cloud);
    this.root.add(this.coach,this.post,this.receiver,this.ice,this.gate,this.star,this.parcel,this.sparkles);
    this.coach.castShadow = this.gun.castShadow = true;
  }

  update(mail:SleighMail, time:number, reduced:boolean, storm:number) {
    const { flying, position, heading, shot, burst } = mail;
    this.cloud.visible = storm>0;
    this.cloud.position.copy(position);
    this.cloud.scale.setScalar(Math.max(1,mail.size));
    this.cloud.material.uniforms.clock!.value = reduced ? 0 : time*1.2;
    this.cloud.material.uniforms.strength!.value = storm;
    this.coach.position.copy(position);
    this.coach.rotation.y = flying ? -heading : -.37;
    this.coach.scale.setScalar(mail.size);
    this.gun.position.set(0,1.83,-1.52+(shot && !reduced ? .22*Math.max(0,1-shot.progress*4) : 0));
    this.gun.rotation.y = -mail.swivel;
    this.post.visible = !flying;
    this.post.position.copy(mail.dock);
    this.post.rotation.y = .78;
    this.receiver.visible = flying && !mail.ring;
    this.gate.visible = flying && mail.ring;
    this.ice.visible = flying && mail.iced;
    this.parcel.visible = !!shot;
    this.sparkles.visible = !!burst;
    this.star.visible = !flying || !mail.ring;
    const target = flying ? mail.target.position : mail.dock;
    this.star.position.copy(target);
    this.star.position.y += (flying ? 4.8 : 6.1)+(reduced ? 0 : .23*Math.sin(time*3));
    this.star.scale.setScalar(flying ? Math.max(.7,mail.range/66) : .42);
    this.star.material.color.setHex(flying && mail.locked ? 0x44ffb0 : c.gold);
    this.star.rotation.y = -heading;
    if (!flying) return;
    const yaw = Math.atan2(position.x-target.x,position.z-target.z);
    for (const mesh of [this.receiver,this.gate,this.ice]) {
      mesh.position.copy(target);
      mesh.rotation.y = yaw;
    }
    this.ice.position.y -= 1.4;
    if (shot) {
      const t = shot.progress;
      this.parcel.position.lerpVectors(shot.from,shot.to,t);
      this.parcel.position.y += 14*t*(1-t);
      this.parcel.rotation.y = reduced ? 0 : t*Math.PI*2;
    }
    if (burst) {
      this.sparkles.position.copy(burst.position);
      this.sparkles.scale.setScalar(reduced ? 1 : .5+burst.age*2.4);
    }
  }

  dispose() {
    this.root.traverse(child => { if (child instanceof THREE.Mesh) child.geometry.dispose(); });
    for (const material of [this.paint,this.bright,this.star.material,this.ice.material,this.cloud.material]) material.dispose();
    this.root.removeFromParent();
  }
}
