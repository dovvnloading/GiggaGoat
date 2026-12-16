import { shoeTread } from './ShoePrint';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainFaceHeight } from '../world/terrain';
import type { IslandData } from '../world/types';
import { PRINT_LIMIT, type SnowGoats } from './SnowGoats';

const snow = 0xe3f1f5, shadow = 0xc2d9e4, wool = 0xb83837, stripe = 0xffb34c;


/** Hand-packed snow body, split hooves, curled ridged horns and a striped scarf. */
function sculptureParts(distant: boolean): THREE.BufferGeometry[] {
  const ball = () => new THREE.SphereGeometry(1, distant ? 8 : 16, distant ? 6 : 12);
  const body: THREE.BufferGeometry[] = [], head: THREE.BufferGeometry[] = [];
  const pose = new THREE.Object3D();
  function part(list: THREE.BufferGeometry[], source: THREE.BufferGeometry, colour: number,
    x: number, y: number, z: number, sx: number, sy: number, sz: number, tilt = 0, roll = 0) {
    const g = source.index ? source.toNonIndexed() : source;
    if (g !== source) source.dispose();
    g.deleteAttribute('uv');
    pose.position.set(x,y,z); pose.scale.set(sx,sy,sz); pose.rotation.set(tilt,0,roll); pose.updateMatrix();
    g.applyMatrix4(pose.matrix);
    const c = new THREE.Color(colour), colours = new Float32Array(g.getAttribute('position').count*3);
    for (let i=0;i<colours.length;i+=3) { colours[i]=c.r; colours[i+1]=c.g; colours[i+2]=c.b; }
    g.setAttribute('color',new THREE.BufferAttribute(colours,3)); list.push(g);
  }
  part(body,ball(),snow,0,.65,.13,.52,.54,.69);
  for (const side of [-1,1]) for (const fore of [-1,1]) {
    part(body,ball(),shadow,side*.29,.25,.15+fore*.39,.175,.29,.185);
  }
  part(body,ball(),snow,0,.83,.76,.13,.24,.12,.68);
  part(body,ball(),snow,0,.98,-.30,.35,.45,.36);
  part(body,ball(),wool,0,1.08,-.32,.365,.145,.365,-.10);
  part(body,ball(),stripe,0,1.12,-.32,.368,.048,.368,-.10);
  part(body,ball(),wool,.245,.90,-.61,.117,.285,.05,-.19,-.24);
  part(body,ball(),stripe,.275,.77,-.633,.115,.033,.051,-.19,-.24);
  // Head coordinates are relative to the scarf so the greeting pivots at the neck.
  part(head,ball(),snow,0,.24,-.08,.34,.32,.34);
  part(head,ball(),shadow,0,.14,-.34,.235,.175,.215);
  part(head,ball(),0x424b56,0,.17,-.53,.092,.049,.045);
  part(head,ball(),snow,0,-.03,-.35,.078,.175,.074,.18);
  for (const s of [-1,1]) {
    part(head,ball(),snow,s*.33,.25,-.045,.205,.08,.10,0,-s*.36);
    part(head,ball(),0x283849,s*.211,.30,-.297,.049,.057,.043);
    part(head,ball(),0xffffff,s*.221,.317,-.332,.016,.016,.011);
    const ridges = distant ? 5 : 12;
    for (let i=0; i<ridges; i++) {
      const f=i/(ridges-1), a=-1.8+f*4.5, radius=.225-.072*f, r=.103*(1-.72*f);
      part(head,new THREE.SphereGeometry(1,distant ? 5 : 9,distant ? 4 : 7),i%3===0?0x839aa8:0xb9cad5,
        s*(.29+Math.sin(a)*radius),.43+Math.cos(a)*radius,.082+f*.025,r,r*1.06,r);
    }
  }
  return [body,head].map(parts => {
    const merged = mergeGeometries(parts)!; parts.forEach(g=>g.dispose()); return merged;
  });
}

function hoof(): THREE.BufferGeometry {
  // Two narrow toes leave the cleft visible even at the normal follow-camera distance.
  const parts = [-1,1].map(side => {
    const g = new THREE.SphereGeometry(1,8,5);
    // Sized and toned to read from the follow camera: pressed powder shows as cool blue shadow.
    g.scale(.1,.016,.22); g.rotateY(-side*.13); g.translate(side*.1,0,0);
    return g;
  });
  const merged = mergeGeometries(parts)!; parts.forEach(g=>g.dispose()); return merged;
}

export class WinterVisuals {
  readonly root = new THREE.Group();
  private readonly material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.96});
  // The old 0x7d97ae matched the toon snow's own shade tone, so a trail vanished on shaded
  // snow and barely showed in sun. A deeper print that also takes the ground's shadows reads on both.
  private readonly prints = new THREE.InstancedMesh(hoof(), new THREE.MeshLambertMaterial({
    color:0x4f6884, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 }), PRINT_LIMIT);
  private readonly shoes = new THREE.InstancedMesh(shoeTread(), this.prints.material, PRINT_LIMIT);
  private shapes?: THREE.BufferGeometry[];
  private distantShapes?: THREE.BufferGeometry[];
  private printAgeBucket = -1;
  private readonly statues: THREE.Group[] = [];
  private readonly pose = new THREE.Object3D();
  private readonly up = new THREE.Vector3(0,1,0);
  private readonly normal = new THREE.Vector3();
  private lastSerial = 0;

  constructor(private readonly island: IslandData, private readonly activity: SnowGoats) {
    this.root.name='winter-workshop'; this.root.visible=false;
    this.shoes.name='sneaker-trail'; this.shoes.count=0; this.shoes.frustumCulled=false; this.shoes.receiveShadow=true;
    this.shoes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(this.shoes);
    this.prints.name='split-hoof-trail'; this.prints.count=0; this.prints.frustumCulled=false; this.prints.receiveShadow=true;
    this.prints.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(this.prints);
  }

  update(winter: boolean, time: number, camera: THREE.Vector3): void {
    this.root.visible=winter;
    if (!winter) return;
    const ageBucket = Math.floor(time/2);
    if (this.activity.serial !== this.lastSerial || ((this.prints.count || this.shoes.count) && ageBucket !== this.printAgeBucket)) {
      this.prints.count=this.shoes.count=0;
      for (const p of this.activity.prints) {
        if(time-p.time>=70)continue;
        const remaining = 1 - THREE.MathUtils.smoothstep(time - p.time, 36, 70);
        const h = (x:number,z:number) => terrainFaceHeight(this.island,x,z);
        this.normal.set(h(p.x-.14,p.z)-h(p.x+.14,p.z),.28,h(p.x,p.z-.14)-h(p.x,p.z+.14)).normalize();
        this.pose.position.set(p.x,p.y+.017,p.z);
        this.pose.quaternion.setFromUnitVectors(this.up,this.normal); this.pose.rotateY(-p.yaw-(p.shoe?p.side*.095:0));
        this.pose.scale.setScalar(p.size*remaining); this.pose.updateMatrix(); const trail=p.shoe?this.shoes:this.prints;
        trail.setMatrixAt(trail.count++,this.pose.matrix);
      }
      this.lastSerial=this.activity.serial; this.printAgeBucket=ageBucket;
      this.shoes.instanceMatrix.needsUpdate=true;
      this.prints.instanceMatrix.needsUpdate=true;
    }
    for (const [i,s] of this.activity.sculptures.entries()) {
      let statue=this.statues[i];
      if (!statue) {
        this.shapes ??= sculptureParts(false);
        statue=new THREE.Group(); statue.name='snow-goat-'+(i+1);
        for (const geometry of this.shapes) {
          const mesh=new THREE.Mesh(geometry,this.material); mesh.castShadow=mesh.receiveShadow=true;
          statue.add(mesh);
        }
        statue.children[1]!.position.set(0,1.10,-.34);
        statue.position.set(s.x,terrainFaceHeight(this.island,s.x,s.z)-.035,s.z); statue.rotation.y=s.yaw;
        this.statues.push(statue); this.root.add(statue);
      }
      const distanceSq=statue.position.distanceToSquared(camera);
      statue.visible=distanceSq<85**2;
      if (statue.visible) {
        const parts=distanceSq<19**2 ? this.shapes! : (this.distantShapes ??= sculptureParts(true));
        for (let j=0;j<2;j++) (statue.children[j] as THREE.Mesh).geometry=parts[j]!;
        const t=time-this.activity.celebratedAt;
        const bow=i===this.activity.celebrated && t>=0 && t<1.6 ? Math.sin(t*Math.PI/1.6)**2 : 0;
        statue.children[1]!.rotation.x=-.36*bow;
      }
    }
  }
  dispose(): void {
    this.shoes.dispose();this.shoes.geometry.dispose();
    this.prints.dispose(); this.prints.geometry.dispose(); this.prints.material.dispose();
    this.shapes?.forEach(g=>g.dispose()); this.distantShapes?.forEach(g=>g.dispose()); this.material.dispose(); this.root.removeFromParent();
  }
}
