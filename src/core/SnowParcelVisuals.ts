import * as T from 'three';
import { SNOW_PALS, isExtraordinary, type SnowPal } from '../gameplay/snow-pals';
import { gift, hash01, kit, paintedMaterial, starGeometry } from '../world/winterlight-visuals';
import type { Vec3 } from '../world/types';
import type { ParcelCue, WinterlightFestival } from './WinterlightFestival';
import { snowflakeGeometry } from './wonder-models';
import { snowPalModel } from './SnowPalModels';

const wraps = [
  [0xbd1739, 0xffcd5c], [0x176655, 0xfff2cd], [0x512497, 0x89faff],
  [0x1452a2, 0xffcd55], [0xffe5c1, 0xdf2042],
] as const;
const gold = 0xffcc51, mint = 0x7dffdf, ice = 0xc1f2ff;

export function parcelModel(wrap: number, special: boolean) {
  const base = kit(), lid = kit(), [paper, silk] = wraps[wrap]!;
  const h = special ? 1.08 : .89, w = special ? 1.26 : 1.1;
  gift(base, 0, 0, 0, w, h, w, paper, silk, 0, lid);
  // Wax snowflake seals on all sides distinguish smashable parcels from deliveries.
  for (let i = 0; i < 4; i++) {
    const face = kit();
    face.add(new T.CylinderGeometry(.213,.21,.038,32).rotateX(Math.PI/2), 0x281c58, 0,h*.43,.024);
    face.add(new T.TorusGeometry(.203,.018,8,32), gold, 0,h*.43,.049,.33);
    face.adopt(snowflakeGeometry(.176).translate(0,h*.43,.055));
    if (special) {
      const scallop = Array.from({ length: 33 }, (_, j) =>
        new T.Vector3((j / 32 - .5) * w, h * .717 - .068 * Math.abs(Math.sin(j * Math.PI / 8)), .011));
      face.tube(scallop,.014,gold,6,.46);
      for (const s of [-1,1]) {
        face.add(new T.OctahedronGeometry(.066).scale(.67,1.23,.71),mint,s * w * .393,h*.406,.021,.77);
        face.box(s*w*.463,h*.406,0,.025,h*.795,.021,gold);
      }
    }
    base.adopt(face.merged('frost-seal').translate(0,0,w/2).rotateY(i * Math.PI/2));
  }
  return { base: base.merged('snow-parcel'), lid: lid.merged('snow-parcel-lid').translate(0,-h,0), h };
}

// Match the wrapping, crossed sash, seal and bow at a distance. The loose lid
// and embroidery return together as soon as the player approaches.
function wrappedSilhouette(wrap: number, special: boolean, h: number) {
  const k = kit(), [paper, silk] = wraps[wrap]!, w = special ? 1.26 : 1.1;
  k.box(0,h*.45,0,w,h*.9,w,paper);
  k.box(0,h*.94,0,w*1.06,h*.18,w*1.06,paper);
  for (const side of [-1,1]) {
    k.box(0,h*.52,side*w*.533,w*.16,h*1.04,.015,silk);
    k.box(side*w*.533,h*.52,0,.015,h*1.04,w*.16,silk);
    k.add(new T.OctahedronGeometry(.235).scale(1.16,.62,.68).rotateZ(side*.42),silk,side*.215,h*1.15,0,.2);
    k.add(new T.OctahedronGeometry(.18).scale(1,1,.25),special ? mint : gold,0,h*.43,side*w*.545,.45);
  }
  k.box(0,h*1.035,0,w*.16,.018,w*1.065,silk);
  k.box(0,h*1.035,0,w*1.065,.018,w*.16,silk);
  return k.merged('wrapped-silhouette');
}

function coin() {
  const k = kit();
  k.add(new T.CylinderGeometry(.148,.148,.046,24).rotateX(Math.PI/2),0xe78a13,0,0,0,.5);
  for (const s of [-1,1]) {
    k.add(new T.TorusGeometry(.132,.014,6,24),gold,0,0,.024*s,.6);
    k.add(starGeometry(.105,.013),0xffef9d,0,0,.027*s,.58);
  }
  return k.merged('cud-coin');
}

type Box = { root: T.Group; lid: T.Mesh; base: T.Mesh; h: number; near: T.BufferGeometry; far: T.BufferGeometry; opened?: ParcelCue };
const palettes = [0xed3354, gold, 0x31cc94, ice, 0xf56eba, mint];
const sparkle = () => {
  const k = kit();
  k.add(starGeometry(.103,.029), 0xfff3b3, 0,0,0,1.04);
  return k.merged('spark');
};

export class SnowParcelVisuals {
  readonly root = new T.Group();
  private readonly clock = { value: 0 };
  private readonly glow = { value: .38 };
  private readonly paint = paintedMaterial(this.clock, this.glow);
  private readonly boxes = new Map<string, Box>();
  private readonly models = new Map<string, ReturnType<typeof parcelModel> & { far: T.BufferGeometry }>();
  private readonly flakes = new T.InstancedMesh(snowflakeGeometry(.106), this.paint, 128);
  private readonly coins = new T.InstancedMesh(coin(), this.paint, 96);
  private readonly stars = new T.InstancedMesh(sparkle(), this.paint, 320);
  private readonly foil = new T.InstancedMesh(new T.PlaneGeometry(.078,.142),
    new T.MeshBasicMaterial({ side:T.DoubleSide }), 384);
  private readonly pose = new T.Object3D();
  private readonly color = new T.Color();
  private pal?: ReturnType<typeof snowPalModel>;
  private palId?: SnowPal;
  private reveal?: ParcelCue;
  private readonly anchor = new T.Vector3();
  private previousTime = -Infinity;
  private built = false;

  constructor(private readonly festival: WinterlightFestival, private readonly scale: number) {
    this.root.name = 'snow-presents-and-pals';
    for (const m of [this.flakes,this.coins,this.stars,this.foil]) {
      m.frustumCulled = false;
      m.count = 0;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.root.add(m);
    }
    festival.parcelListeners.add(this.open);
  }

  private build() {
    for (const site of this.festival.parcelSites) {
      if (this.festival.event.hasOpened(site.id)) continue;
      const key = site.wrap + (site.odds ? '-embroidered' : '');
      let shape = this.models.get(key);
      if (!shape) {
        const detailed = parcelModel(site.wrap, !!site.odds);
        shape = { ...detailed, far: wrappedSilhouette(site.wrap, !!site.odds, detailed.h) };
        this.models.set(key, shape);
      }
      const root = new T.Group(), base = new T.Mesh(shape.base,this.paint), lid = new T.Mesh(shape.lid,this.paint);
      root.name = 'hidden-present-' + site.id;
      root.position.copy(site.position); root.rotation.y = site.yaw; root.scale.setScalar(this.scale);
      base.receiveShadow = true;
      const shadow = new T.Mesh(shape.far,this.paint);
      shadow.layers.set(1);
      shadow.castShadow = true;
      base.add(shadow);
      lid.position.y = shape.h;
      root.add(base,lid);
      this.root.add(root);
      this.boxes.set(site.id, {root, base, lid, h:shape.h, near:shape.base, far:shape.far});
    }
    this.built = true;
  }

  private readonly open = (cue: ParcelCue) => {
    const box = this.boxes.get(cue.id);
    if (box) box.opened = cue;
    if (cue.pal) this.reveal = cue;
  };

  private emit(m: T.InstancedMesh, x: number,y: number,z: number, size: number, spin: number, tint = 0xffffff) {
    if (m.count >= m.instanceMatrix.count || size <= 0) return;
    const pose = this.pose;
    pose.position.set(x,y,z); pose.scale.setScalar(size * this.scale);
    pose.rotation.set(.48 * Math.cos(spin),spin,spin*.7); pose.updateMatrix();
    m.setMatrixAt(m.count,pose.matrix);
    m.setColorAt(m.count++, this.color.setHex(tint));
  }

  private burst(cue: ParcelCue, age: number, reduced: boolean, player: Vec3) {
    const {x,y,z} = cue.site.position, s = this.scale;
    const rare = cue.pal && isExtraordinary(cue.pal);
    const count = reduced ? 8 : rare ? 110 : cue.pal ? 76 : 52;
    for (let i=0;i<count;i++) {
      const seed = i + cue.site.angle * 19, t = age - .055 - hash01(seed)*.17;
      if (t < 0) continue;
      const a = seed * 2.4, coin = !cue.pal && i < cue.coins;
      const fall = coin ? 6.5 : 3.2, launch = (coin ? 5.8 : 3.4) + hash01(seed+7)*2.3;
      const altitude = .81 + t*(launch - fall*t);
      if (altitude < .03 && !coin) continue;
      const r = reduced ? .6 : (1 - Math.exp(-3.4*t)) * ((cue.pal ? 1.17 : .5) + hash01(seed+2) * (rare ? 2.55 : 1.82));
      // Arc back into the goat, even while sprinting away from the box.
      const pull = coin && !reduced ? T.MathUtils.smootherstep(t,.37,.85 + i*.04) : 0;
      const fade = Math.min(1,coin && !reduced ? (1-pull)*4 : altitude*1.7, (2-age)*2);
      const mesh = coin ? this.coins : i%5===0 ? this.flakes : i%4===0 ? this.stars : this.foil;
      this.emit(mesh, T.MathUtils.lerp(x+s*r*Math.sin(a),player.x,pull),
        T.MathUtils.lerp(y+s*(reduced ? 1.12+.22*Math.sin(a) : altitude),player.y,pull),
        T.MathUtils.lerp(z+s*r*Math.cos(a),player.z,pull), fade * (mesh === this.foil ? .76 : 1), reduced ? a : a+t*(4+hash01(seed+8)*6),
        mesh === this.foil ? palettes[i%palettes.length]! : 0xffffff);
    }
  }

  private clearPal() {
    if (!this.pal) return;
    this.root.remove(this.pal.root);
    this.pal.root.traverse(node => { if (node instanceof T.Mesh) node.geometry.dispose(); });
    this.pal = undefined;
    this.palId = undefined;
  }

  private follow(id: SnowPal, time: number, dt: number, player: Vec3, heading: number, size: number, reduced: boolean) {
    const rare = isExtraordinary(id), s = this.scale;
    if (!this.pal) {
      this.pal = snowPalModel(id,this.paint); this.palId = id;
      this.root.add(this.pal.root); dt = Infinity;
    }
    const pet = this.pal.root;
    const reveal = this.reveal, age = reveal ? time - reveal.time : Infinity;
    const lift = rare ? .88 : .58;
    const side = .76*s + .68*size, back = .63*size;
    this.anchor.set(player.x + side*Math.cos(heading) - back*Math.sin(heading),
      player.y + lift*s + size*.21, player.z + side*Math.sin(heading) + back*Math.cos(heading));
    if (reveal && age < 1.65 && !reduced) {
      const u = T.MathUtils.smoothstep(age,.64,1.65);
      this.anchor.lerp(reveal.site.position,1-u);
      this.anchor.y += (1-u)*s*(.64+1.05*T.MathUtils.smootherstep(age,.04,.64));
    } else this.reveal = undefined;
    const snap = reduced || dt>.4 || pet.position.distanceToSquared(this.anchor)>64*s*s;
    pet.position.lerp(this.anchor,snap?1:1-Math.exp(-dt*9));
    if (!reduced) pet.position.y += Math.sin(time*3.4)*.072*s*(1-Math.exp(-dt*9));
    const turn = Math.atan2(player.x-pet.position.x,player.z-pet.position.z);
    const yaw = age < 1.3 ? -heading : turn;
    pet.rotation.y += Math.atan2(Math.sin(yaw-pet.rotation.y),Math.cos(yaw-pet.rotation.y))*(snap?1:1-Math.exp(-dt*6));
    pet.rotation.z = reduced ? 0 : .08*Math.sin(time*3.4);
    pet.scale.setScalar((rare?1.07:.82)*s*(reduced ? 1 : T.MathUtils.smoothstep(age,.14,.57)));
    this.pal.flap(reduced ? 0 : time*(rare ? 5.8 : 3.4));
    if (rare && !reduced && age > .47) {
      const dragon = id === 'aurora', {x,y,z} = pet.position;
      for (let i=0;i<24;i++) {
        const u = (time*.57+i/24)%1, a = 2*Math.PI*(u*1.27+i%2*.5)+time;
        const r = s*(.51+.41*u);
        this.emit(dragon ? this.flakes : this.stars,x+r*Math.cos(a),y+s*(1.53*u-.15),z+r*Math.sin(a),
          .77*Math.sin(Math.PI*u),a,i%2 ? SNOW_PALS[id].color : 0xffffff);
      }
    }
  }

  update(time: number, camera: Vec3, player: Vec3, heading: number, size: number,
    active: boolean, showPal: boolean, reduced: boolean) {
    if (active && !this.built) this.build();
    const dt = Math.max(0,time-this.previousTime); this.previousTime = time;
    this.clock.value = time;
    const id = showPal ? this.festival.event.equippedPal : undefined;
    if (id !== this.palId) this.clearPal();
    for (const m of [this.flakes,this.coins,this.stars,this.foil]) m.count=0;
    for (const [key,box] of this.boxes) {
      const { root, lid, base, h, opened } = box;
      const {x,y,z} = root.position;
      const dist = Math.hypot(camera.x-x,camera.y-y,camera.z-z)/this.scale;
      root.visible = active && dist < 92;
      lid.visible = !!opened || dist < 24;
      base.geometry = lid.visible ? box.near : box.far;
      if (opened) {
        const t = time-opened.time;
        if (t>=2 || !active) {
          this.root.remove(root); this.boxes.delete(key); continue;
        }
        if (dist>92) continue;
        const u = T.MathUtils.clamp(t/.68,0,1);
        lid.position.y = h+(reduced?0:4.8*u*(1-u));
        lid.position.x = reduced ? 0 : u*.89;
        lid.rotation.z = reduced ? 0 : -u*2.81;
        lid.scale.setScalar(1-T.MathUtils.smoothstep(u,.39,.94));
        base.scale.setScalar(1-T.MathUtils.smoothstep(t,.065,.395));
        this.burst(opened,t,reduced,player);
      } else if (root.visible && dist<36) {
        const a = reduced ? 0 : time*2.03+x;
        lid.rotation.z = reduced ? 0 : .025*Math.sin(a*6)*Math.pow(Math.max(0,Math.sin(a)),6);
        for (let j=0;j<3;j++) {
          const b=a+j*2.094;
          this.emit(this.stars,x+Math.cos(b)*.67*this.scale,y+this.scale*(h+.48+.17*Math.sin(b*2)),
            z+Math.sin(b)*.67*this.scale,.54+.29*Math.sin(b*4),b);
        }
      }
    }
    if (id) this.follow(id,time,dt,player,heading,size,reduced);
    for (const m of [this.flakes,this.coins,this.stars,this.foil]) {
      m.visible = m.count>0;
      if (m.visible) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    }
  }

  dispose() {
    this.festival.parcelListeners.delete(this.open);
    this.clearPal();
    for (const model of this.models.values()) { model.base.dispose(); model.lid.dispose(); model.far.dispose(); }
    for (const m of [this.flakes,this.coins,this.stars,this.foil]) { m.geometry.dispose(); m.dispose(); }
    this.foil.material.dispose(); this.paint.dispose(); this.root.clear(); this.root.removeFromParent();
  }
}
