import * as T from 'three';
import { SparkPool } from '../../core/wonder-effects';
import type { Game } from '../../core/Game';
import type { Vec3 } from '../../world/types';
import { CAR_IDS, HOME_LEVELS, YARD_IDS, type CarId, type YardId } from '../catalogue';
import { Clay } from '../Clay';
import { FINISH_ID, glassMaterial, livingMaterial, type Finish } from '../finish';
import { homePoint, YARD_SPOTS, type GoatHome, type HomeCue } from '../GoatHome';
import type { MissionFrame, MissionSound } from '../MissionScene';
import { carPorts, dustSheet, portGlass, signAt, signBoards } from './Garage';
import { CrabRig } from '../Crab';
import { rockPool } from './Pool';
import { bigSheet, letterbox, NAME_AT } from './Gate';
import { joinery, panes, roof, rooms, shell } from './House';
import { BAY_X, BAY_Z, CHIMNEY, LAMPS, LETTERBOX, POOL, POSTS, TOWER } from './plan';
import { Kit } from '../things/kit';
import { Thinner } from './Thinner';
import { Fireworks } from './Fireworks';
import { Gnomes } from './Gnomes';
import { Soak } from './Soak';
import { Painting } from './Painting';
import { BUNTING, bunting, flagCloth, garden, neon, searchlight, tower } from './Stages';
import * as Yard from './Yard';

const { PI, sin, cos, abs, max, min, floor, random, hypot } = Math, { damp, lerp, clamp } = T.MathUtils;
const smooth = (x: number): number => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const PARTY = [0xffd447, 0xff5d8f, 0x59c3ff, 0x7be495, 0xc77dff, 0xff7a3d] as const;


/** The model inside the player's root, whichever of the two they are. */
function model(root: T.Object3D | undefined): T.Object3D | undefined { let found: T.Object3D | undefined; root?.traverse(n => { if (!found && /^(rigged goat|Roman \|)/.test(n.name)) found = n; }); return found; }
/** The player's own model, cast in one solid material, with whatever they are `dressed` in. */
export function cast(hero: T.Object3D, tall: number, colour: number, finish: Finish, dressed = false): T.BufferGeometry | undefined {
  const position: number[] = [], index: number[] = [], at = new T.Vector3(), box = new T.Box3(), rest = new Map<T.Object3D, T.Matrix4>();
  hero.traverse(node => { if (node instanceof T.SkinnedMesh) node.skeleton.bones.forEach((b, i) => rest.set(b, node.skeleton.boneInverses[i]!.clone().invert())); });
  /** Where a worn piece sits when the wearer stands at rest. Hidden and see-through pieces are left out. */
  const wear = (node: T.Mesh): void => {
    const m = new T.Matrix4(); let up: T.Object3D | null = node;
    for (; up && !rest.has(up); up = up.parent) { if (!up.visible || up === hero) return; up.updateMatrix(); m.premultiply(up.matrix); }
    const g = node.geometry as T.BufferGeometry, p = g.getAttribute('position'), base = position.length / 3, material = [node.material].flat()[0];
    if (!up || !p || !material?.visible || material.transparent || node instanceof T.InstancedMesh) return;
    m.premultiply(rest.get(up)!);
    for (let i = 0; i < p.count; i++) { at.fromBufferAttribute(p, i).applyMatrix4(m); position.push(at.x, at.y, at.z); }
    for (let i = 0; i < (g.index?.count ?? p.count); i++) index.push(base + (g.index ? g.index.getX(i) : i));
  };
  hero.traverse(node => {
    if (dressed && node instanceof T.Mesh && !(node instanceof T.SkinnedMesh)) return wear(node);
    if (!(node instanceof T.SkinnedMesh)) return;
    const g = node.geometry as T.BufferGeometry, p = g.getAttribute('position'), base = position.length / 3, weld = new Map<string, number>(), first: number[] = [];
    for (let i = 0; i < p.count; i++) { at.fromBufferAttribute(p, i).applyMatrix4(node.bindMatrix); position.push(at.x, at.y, at.z); box.expandByPoint(at); const key = at.toArray().map(v => v.toFixed(4)).join(); first.push(weld.get(key) ?? i); if (!weld.has(key)) weld.set(key, i); }
    const pick = (i: number): number => base + first[g.index ? g.index.getX(i) : i]!;
    for (let i = 0; i < (g.index?.count ?? p.count); i++) index.push(pick(i));
  });
  if (!index.length) return;
  const g = new T.BufferGeometry(), size = box.getSize(new T.Vector3()), middle = box.getCenter(new T.Vector3()), s = tall / size.y;
  for (let i = 0; i < position.length; i += 3) { position[i] = (position[i]! - middle.x) * s; position[i + 1] = (position[i + 1]! - box.min.y) * s; position[i + 2] = (position[i + 2]! - middle.z) * s; }
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setIndex(index); g.computeVertexNormals();
  const n = position.length / 3, tint = new T.Color(colour), c = new Float32Array(n * 3); for (let i = 0; i < n; i++) tint.toArray(c, i * 3);
  g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setAttribute('finish', new T.BufferAttribute(new Float32Array(n).fill(FINISH_ID[finish]), 1));
  return g;
}

/** Carries whatever touches the grass on down into it, so nothing hangs in the air on a slope. */
function rooted(g: T.BufferGeometry): T.BufferGeometry {
  const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getY(i) < .075) p.setY(i, p.getY(i) - .34);
  return g;
}

/** Draws the goat's house, its garage and its garden. `GoatHome` owns the walls and the rules. */
export class HomeScene {
  readonly root = new T.Group();
  private readonly paint = livingMaterial();
  private readonly lit = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  /** Paper with a candle behind it. */
  private readonly candle = new T.MeshBasicMaterial({ vertexColors: true });
  /** Casts a shadow and is otherwise not there. */
  private readonly shade = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  private readonly glass = glassMaterial(0xffffff, .05); private readonly sheets = glassMaterial(0xe8fbff, .1); private readonly water = glassMaterial(0x57c4d4, .62); private readonly spray = glassMaterial(0xdff8ff, .2); private arc?: T.Object3D;
  private readonly beams = new T.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, opacity: .16, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  private readonly smoke: SparkPool; private readonly stars: SparkPool; private readonly drops: SparkPool;
  /** Work still to do. One job a frame, so arriving never makes the game stutter. */
  private readonly todo: Array<() => void> = [];
  /** The same house with a quarter of the triangles: what you see from down the road, and what casts the shadow. */
  private far?: T.Mesh; private readonly close: T.Mesh[] = [];
  private readonly thinner = new Thinner(12); private looked = -9;
  private gnomes?: Gnomes; private painting?: Painting; private readonly levels: T.Group[] = [new T.Group(), new T.Group(), new T.Group(), new T.Group(), new T.Group()];
  private readonly covers = new Map<CarId, T.Mesh>(); private readonly slip = new Map<CarId, number>();
  private readonly items = new Map<YardId, T.Group>(); private readonly swivels: T.Group[] = [];
  private roofs?: { slate: T.Mesh; gold: T.Mesh }; private flag?: T.Mesh; private cover?: T.Mesh; private name?: { map: T.CanvasTexture; pen: CanvasRenderingContext2D }; private bed?: T.Mesh; private tiles?: T.InstancedMesh; private ball?: T.Mesh; private bigDuck?: T.Group; private lamps?: T.Group; private pool?: T.Group; private crab?: CrabRig; private snapAt = 0; private paper?: T.Mesh;
  private hero?: T.Object3D; private player?: T.Object3D; private mouth: readonly [y: number, z: number] = [2.12, .62]; private shown = -1; private grewAt = -Infinity; private puff = 0; private spit = 0; private glow = 0; private started = false;
  private readonly kit: Kit; private readonly works: Fireworks; private soak?: Soak; private heading = 0; private calm = false; private heard = -99; private spatAt = -99;
  private readonly top: number; private readonly stop: () => void;
  private readonly at = new T.Vector3(); private readonly pose = new T.Object3D(); private readonly tint = new T.Color();

  constructor(private readonly game: Game, private readonly home: GoatHome, private readonly sound: MissionSound) {
    const { site } = home, ground = this.ground; this.root.name = 'Goat house';
    this.root.position.set(site.x, home.floor, site.z); this.root.rotation.y = site.yaw; this.root.scale.setScalar(site.scale); this.root.visible = false;
    this.smoke = new SparkPool('home smoke', new T.SphereGeometry(.5, 12, 9), new T.MeshStandardMaterial({ transparent: true, opacity: .32, roughness: 1, depthWrite: false }), 90);
    this.stars = new SparkPool('home sparks', new T.SphereGeometry(.5, 8, 6), new T.MeshBasicMaterial(), 620);
    this.drops = new SparkPool('home water', new T.SphereGeometry(.5, 8, 6), new T.MeshStandardMaterial({ color: 0xd9f6ff, transparent: true, opacity: .75, roughness: .1 }), 260);
    this.kit = new Kit(this.paint); this.works = new Fireworks(this.kit, sound);
    this.top = max(...POSTS.map(([x, z]) => ground(x, z)), ...BAY_X.map(x => ground(x, BAY_Z)));
    this.levels.forEach((g, i) => { g.name = 'stage ' + i; this.root.add(g); });
    this.plan();
    const cue = (c: HomeCue): void => this.cue(c); home.listeners.add(cue); this.stop = () => home.listeners.delete(cue);
  }
  /** World-space particles; they must not turn and scale with the house. */
  get loose(): T.Object3D[] { return [this.smoke.mesh, this.stars.mesh, this.drops.mesh, this.kit.root, this.works.light]; }
  /** Height of the grass, measured from the house floor. */
  private readonly ground = (x: number, z: number): number => (this.home.at(x, z).y - this.home.floor) / this.home.site.scale;
  private world(x: number, y: number, z: number): Vec3 { const p = homePoint(this.home.site, x, z); return { x: p.x, y: this.home.floor + y * this.home.site.scale, z: p.z }; }
  private mesh(g: T.BufferGeometry, material: T.Material, into: T.Object3D, shadow = true): T.Mesh { const m = new T.Mesh(g, material); m.castShadow = shadow; m.receiveShadow = true; into.add(m); return m; }

  private plan(): void {
    const { ground, levels, paint, todo } = this, [always, second, third, fourth] = levels as [T.Group, T.Group, T.Group, T.Group];
    todo.push(
      () => { this.far = this.mesh(Clay.at(.3, () => shell(ground, false)), paint, always); },
      () => { this.close.push(this.mesh(Clay.at(.62, () => shell(ground)), paint, always, false)); }, () => { this.close.push(this.mesh(Clay.at(.6, () => joinery(ground)), paint, always, false)); },
      () => { const slate = this.mesh(roof(), paint, always), gold = this.mesh(roof(true), paint, always); gold.visible = false; this.roofs = { slate, gold }; this.mesh(rooms(), this.lit, always, false); this.mesh(panes(), this.glass, always, false); },
      () => { this.mesh(Clay.at(.45, () => carPorts(ground, this.top)), paint, always); this.mesh(Clay.at(.5, () => signBoards(this.top)), paint, always, false); this.mesh(portGlass(this.top), this.sheets, always, false); this.signs(always); },
      () => { const box = new T.Group(); box.position.set(LETTERBOX.x, ground(LETTERBOX.x, LETTERBOX.z), LETTERBOX.z); box.rotation.y = .18; this.mesh(letterbox(), paint, box); this.plate(box); always.add(box); },
      () => { this.cover = this.mesh(Clay.at(.8, () => bigSheet(ground)), paint, this.root); this.cover.visible = false; },
      () => { CAR_IDS.forEach((id, i) => { if (this.game.missions.ownsCar(id)) return; const sheet = this.mesh(Clay.at(.7, () => dustSheet(id)), paint, always); sheet.position.set(BAY_X[i]!, ground(BAY_X[i]!, BAY_Z) + .03, BAY_Z); this.covers.set(id, sheet); }); },
      () => { this.mesh(Clay.at(.55, () => garden(ground)), paint, second, false); this.mesh(bunting(BUNTING(this.top)), paint, second, false); },
      () => { this.mesh(Clay.at(.6, tower), paint, third); this.flag = this.mesh(Clay.at(.5, flagCloth), paint, third); this.flag.position.set(TOWER.x, TOWER.tip + 1.2, TOWER.z); },
      () => {
        const tubes = neon(), lamp = searchlight(), cone = new T.CylinderGeometry(1.9, .3, 26, 40, 1, true).translate(0, 13.3, 0).rotateX(-PI / 2); this.mesh(tubes.pink, paint, fourth, false); this.mesh(tubes.blue, paint, fourth, false);
        const fade = new Float32Array(cone.getAttribute('position').count * 3); for (let i = 0; i < fade.length / 3; i++) fade.fill(max(0, 1 + cone.getAttribute('position').getZ(i) / 26), i * 3, i * 3 + 3); cone.setAttribute('color', new T.BufferAttribute(fade, 3)); this.beams.vertexColors = true;
        for (const [x, z] of LAMPS) { const stand = new T.Group(), drum = new T.Group(); stand.position.set(x, ground(x, z), z); drum.position.y = .98; drum.rotation.order = 'YXZ'; this.mesh(lamp.stand, paint, stand); this.mesh(lamp.drum, paint, drum); this.mesh(lamp.lens, paint, drum, false); const beam = this.mesh(cone, this.beams, drum, false); beam.receiveShadow = false; stand.add(drum); fourth.add(stand); this.swivels.push(drum); }
      });
  }
  /** The house changes its name as it grows. */
  private plate(into: T.Object3D): void {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'); canvas.width = 768; canvas.height = 164; if (!pen) return;
    const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; this.name = { map, pen };
    const board = this.mesh(new T.PlaneGeometry(NAME_AT.wide, NAME_AT.tall), new T.MeshStandardMaterial({ map, transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 }), into, false);
    board.position.set(0, NAME_AT.y, NAME_AT.z); board.rotation.y = PI; this.christen(this.game.missions.level);
  }
  private christen(level: number): void {
    if (!this.name) return; const { pen, map } = this.name;
    pen.clearRect(0, 0, 768, 164); pen.font = '900 92px Georgia, serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = '#5a2f96'; pen.fillText(HOME_LEVELS[level]!.name, 384, 86, 740); map.needsUpdate = true;
  }
  /** Each bay's name, brushed on by hand. */
  private signs(into: T.Object3D): void {
    if (typeof document === 'undefined') return;
    const names: Record<CarId, string> = { hotrod: 'HOT ROD', banana: 'BANANA', icecream: 'ICE CREAM', monster: 'MONSTER', saucer: 'SAUCER', limo: 'LIMO' };
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'); canvas.width = 1024; canvas.height = 1152; if (!pen) return;
    pen.font = '900 128px Georgia, serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = '#5a2f96'; CAR_IDS.forEach((id, i) => pen.fillText(names[id], 512, 192 * i + 100, 900));
    const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
    const material = new T.MeshStandardMaterial({ map, transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 });
    CAR_IDS.forEach((_, i) => { const g = new T.PlaneGeometry(2.3, 2.3 * 192 / 1024), uv = g.getAttribute('uv'); for (let n = 0; n < uv.count; n++) uv.setY(n, 1 - (i + 1 - uv.getY(n)) / 6); const m = this.mesh(g, material, into, false); m.position.set(...signAt(this.top, i)); m.position.z -= .034; m.rotation.y = PI; });
  }
  /** Words cut into the brass under the statue: a dark groove with a bright lower lip. */
  private plaque(into: T.Object3D): void {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'); canvas.width = 720; canvas.height = 320; if (!pen) return;
    pen.textAlign = 'center'; pen.textBaseline = 'middle';
    for (const [size, y, words] of [['900 104px', 92, 'THE GOAT'], ['700 46px', 184, 'Hero. Legend. Menace.'], ['italic 700 40px', 256, 'Please do not lick.']] as const) {
      pen.font = size + ' Georgia, serif'; pen.fillStyle = '#ffeaa8'; pen.fillText(words, 361, y + 3, 660); pen.fillStyle = '#4b2a08'; pen.fillText(words, 360, y, 660);
    }
    const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
    const m = this.mesh(new T.PlaneGeometry(.9, .4), new T.MeshStandardMaterial({ map, transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 }), into, false); m.position.set(0, .66, -.734); m.rotation.y = PI;
  }
  private build(id: YardId): void {
    const g = new T.Group(), [x, z] = YARD_SPOTS[id], { ground, paint } = this, y = (this.home.spot(id).y - this.home.floor) / this.home.site.scale, local = (a: number, b: number): number => ground(x + a, z + b) - y; g.position.set(x, y, z); g.name = id; this.items.set(id, g); this.root.add(g);
    const put = (geo: T.BufferGeometry | undefined, material: T.Material = paint, shadow = true): T.Mesh | undefined => geo && this.mesh(geo, material, g, shadow);
    if (id === 'hot-tub') { const p = Clay.at(.7, Yard.hotTub); put(rooted(p['solid']!)); this.soak = new Soak(this.kit, p['duck']!); g.add(this.soak.root); }
    else if (id === 'trampoline') { const p = Clay.at(.7, Yard.trampoline); put(rooted(p['solid']!)); this.bed = put(p['bed']); }
    else if (id === 'fountain') { const p = Clay.at(.65, Yard.fountain); put(rooted(p['solid']!)); put(p['water'], this.water, false); const goat = this.hero && cast(this.hero, 1.5, 0xb9b2a6, 'stone'); this.mouth = this.hero?.name.startsWith('Roman') ? [2.37, .13] : [2.12, .62]; if (goat) put(goat)!.position.y = 1.07; this.arc = put(Yard.jet(this.mouth), this.spray, false); this.arc?.position.set(0, this.mouth[0], -this.mouth[1]); }
    else if (id === 'gnomes') this.gnomes = Clay.at(.62, () => new Gnomes(g, paint, local));
    else if (id === 'fireworks') { put(rooted(Clay.at(.55, Yard.fireworkRack)['solid']!)); this.works.mount(g); }
    else if (id === 'lanterns') { const p = Clay.at(.55, () => Yard.lanterns(this.top - y)); this.lamps = new T.Group(); this.lamps.position.set(-x, 0, -z); g.add(this.lamps); put(p['solid'], paint, false); this.paper = put(p['lamps'], paint, false); g.children.filter(c => c !== this.lamps).forEach(c => this.lamps!.add(c)); }
    else if (id === 'flamingos') put(Clay.at(.62, () => Yard.flamingos(local))['solid']);
    else if (id === 'giant-duck') { put(Clay.at(.75, Yard.giantDuck)['solid']); this.bigDuck = g; }
    else if (id === 'disco-floor') { const p = Yard.discoFloor(), n = Yard.TILES; put(rooted(p['solid']!), paint, false); this.tiles = new T.InstancedMesh(p['tile']!, paint, n * n); for (let i = 0; i < n * n; i++) { this.pose.position.set((i % n - (n - 1) / 2) * 3.9 / n, .1, (floor(i / n) - (n - 1) / 2) * 3.9 / n); this.pose.rotation.set(0, 0, 0); this.pose.scale.setScalar(1); this.pose.updateMatrix(); this.tiles.setMatrixAt(i, this.pose.matrix); this.tiles.setColorAt(i, this.tint.set(0x402060)); } g.add(this.tiles); this.ball = put(p['ball']); this.ball!.position.y = 2.6; }
    else if (id === 'statue') { put(rooted(Clay.at(.4, Yard.plinth)['solid']!)); const goat = this.hero && cast(this.hero, 3.1, 0xffc93a, 'gold', true); if (goat) put(goat)!.position.y = 1.18; this.plaque(g); }
  }

  private fill(): void {
    const { solid, water } = rockPool(), g = this.pool = new T.Group(); g.position.set(POOL.x, this.ground(POOL.x, POOL.z), POOL.z); g.rotation.y = PI + .4; this.root.add(g);
    this.mesh(rooted(solid), this.paint, g); this.mesh(water, this.water, g, false);
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'); canvas.width = 384; canvas.height = 128; if (!pen) return;
    pen.font = '900 82px Georgia, serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = '#a3322a'; pen.fillText('PINCHY', 192, 68, 360); const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace;
    const board = this.mesh(new T.PlaneGeometry(.56, .19), new T.MeshStandardMaterial({ map, transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 }), g, false); board.position.set(.7, .72, .761);
  }
  /** Pinchy in his pool, when he has been told to stay home: dozing, until somebody comes to see him. */
  private paddle(time: number, dt: number, player: Vec3, far: number): void {
    const inside = !!this.pool && this.game.missions.petHome && far < 50; if (this.crab) this.crab.root.visible = inside; if (!inside) return;
    if (!this.crab) { this.crab = new CrabRig(this.paint, false); this.crab.root.scale.setScalar(.3); this.pool!.add(this.crab.root); }
    const at = this.world(POOL.x, 0, POOL.z), close = hypot(player.x - at.x, player.z - at.z) < 4 * this.home.site.scale, since = time - this.snapAt;
    if (close && since > 3.2) { this.snapAt = time; this.sound('crab-snap', at, .5, .5); }
    const hop = close && since < .5 ? sin(since / .5 * PI) : 0, stroll = sin(time * .35);
    this.crab.root.position.set(.26 * stroll, .19 + .1 * hop, .26); this.crab.pose(time, dt, { walk: close ? 0 : .3 * abs(cos(time * .35)), open: hop, cheer: hop, blink: close ? 0 : .5 + .5 * sin(time * .5), crouch: close ? 0 : .4, look: .5 * sin(time * .8) });
  }
  private cue({ type, position }: HomeCue): void {
    const k = this.home.site.scale;
    if (type === 'fireworks') this.works.launch(this.heading, this.calm);
    else if (type === 'bounce') this.sound('toy-pogo', position, .8);
    else if (type === 'squeak') this.sound('toy-duck', position, 1, 2);
    else if (type === 'soak') this.sound('splash', position, .35);
    else if (type === 'disco') this.sound('toy-boombox', position, .5);
    else if (type === 'gnome') { const patch = this.items.get('gnomes'); if (patch && this.gnomes) { this.gnomes.bump(patch.worldToLocal(this.at.copy(position))); this.sound('wonder-knock', position, .7); } }
  }
  private cloud(p: Vec3, size: number, colour: number, rise: number, life: number, push = 0): void {
    const k = this.home.site.scale, a = random() * PI * 2; this.smoke.emit({ x: p.x, y: p.y, z: p.z, vx: (sin(a) * push + .25) * k, vy: rise * k, vz: cos(a) * push * k, life, size: size * k, colour, drag: .5, grow: 1.6, spin: .4 });
  }

  update(frame: MissionFrame): void {
    const { root, home, game } = this, { time, dt, goat: hero } = frame, { missions } = game, k = home.site.scale, far = hypot(frame.camera.x - home.site.x, frame.camera.z - home.site.z) / k;
    this.heading = frame.heading; this.calm = frame.reducedMotion;
    if (hero !== this.player) { this.player = hero; this.hero = model(hero) ?? this.hero; }
    // Build on the title screen, or as soon as anyone sets off this way.
    if (this.todo.length && (!frame.active || far < 260)) this.todo.shift()!();
    root.visible = far < 330 && frame.active; this.smoke.update(dt, time); this.stars.update(dt, time); this.drops.update(dt, time);
    if (!root.visible) return;
    this.garden(frame, far); this.stage(frame, far);
    if (time - this.looked > 1 || time < this.looked) { this.looked = time; this.thinner.watch(root); } this.thinner.update(frame.camera, k);
    if (far < 75) { this.soak?.update(frame); this.works.update(frame); this.kit.night = frame.night; this.kit.update(dt, time); }
    if (!this.painting && !this.todo.length && missions.done?.has('pier-painter')) { this.painting = new Painting(this.paint); this.painting.root.position.set(3.1, 1.95, 2.38); this.root.add(this.painting.root); }
    this.painting?.update(hero?.visible ? hero : undefined, frame.isRoman, k, frame.night, dt, far < 60);
    // Up close the coarse house only casts the shadow. Swapping one for the other is hidden by the distance.
    const fine = far < 46 && !this.todo.length; for (const m of this.close) m.visible = fine;
    if (this.far) this.far.material = fine ? this.shade : this.paint;
    for (const id of ['gnomes', 'flamingos', 'fireworks', 'hot-tub'] as const) { const g = this.items.get(id); if (g) g.visible = far < 75; }
    const near = far < 95, night = frame.night ? 1 : 0; this.glow = damp(this.glow, night, 1.2, dt);
    this.lit.color.setScalar(lerp(.5, 1.25, this.glow)); this.beams.opacity = .2 * this.glow;
    if (this.paper) { this.paper.material = this.glow > .3 ? this.candle : this.paint; this.candle.color.setScalar(1.05 + .06 * sin(time * 7) * sin(time * 3.1)); }
    for (const [id, sheet] of this.covers) {
      const from = this.slip.get(id); if (from === undefined) { if (missions.ownsCar(id)) { if (far < 45) { this.slip.set(id, time); this.sound('wonder-gift', this.world(sheet.position.x, 1, BAY_Z), .8); } else { sheet.visible = false; this.covers.delete(id); } } continue; }
      // Whisked off backwards, up and over.
      const t = (time - from) / .9; sheet.position.z = BAY_Z + 3.4 * t * t; sheet.position.y = this.ground(sheet.position.x, BAY_Z) + 1.3 * sin(min(1, t) * PI); sheet.scale.set(1 - .3 * t, max(.05, 1 - .85 * t), max(.1, 1 - .5 * t)); sheet.rotation.x = -.7 * t;
      if (t >= 1) { sheet.removeFromParent(); sheet.geometry.dispose(); this.covers.delete(id); }
    }
    if (!near) return;
    if ((this.puff -= dt) < 0) { this.puff = .42; this.cloud(this.world(CHIMNEY.x, CHIMNEY.top + .7, CHIMNEY.z), .3, 0xe8e4de, .9, 3.4); }
    if (this.flag && this.levels[2]!.visible) this.wave(this.flag, time, home.site.yaw);
    this.swivels.forEach((s, i) => { s.rotation.set(.75 + .18 * sin(time * .4 + i), (i ? -1 : 1) * (.35 + .55 * sin(time * .33 + i * 2)), 0); });
  }
  /** Cloth pinned along the pole, rippling harder towards the free end. */
  private wave(flag: T.Mesh, time: number, yaw: number): void {
    const p = flag.geometry.getAttribute('position') as T.BufferAttribute, rest = (flag.userData['rest'] ??= (p.array as Float32Array).slice()) as Float32Array;
    for (let i = 0; i < p.count; i++) { const x = rest[i * 3]!, y = rest[i * 3 + 1]!; p.setXYZ(i, x * (1 - .04 * x), y - .05 * x * x + .03 * x * sin(x * 4 - time * 6), .13 * x * sin(x * 4.6 - time * 6.5 + y * 1.4)); }
    p.needsUpdate = true; flag.geometry.computeVertexNormals(); flag.rotation.y = -yaw + .35 * sin(time * .3);
  }
  /** Shows as much of the house as the job book has earned, with a proper fuss when it changes in front of you. */
  private stage(frame: MissionFrame, far: number): void {
    const { level } = this.game.missions, { time } = frame;
    if (this.todo.length) { this.levels.forEach((g, i) => { g.visible = i <= level; }); return; }
    if (!this.started) { this.started = true; this.shown = level; this.dress(level); return; }
    if (level > this.shown && far < 60) {
      if (this.grewAt === -Infinity) { this.grewAt = time; this.sound('crate-break', this.home.position, .7); }
      const t = time - this.grewAt; if (random() < .55) { const x = (random() - .5) * 11; this.cloud(this.world(x, random() * 5, 2.2), .8 + random() * .7, 0xf0e6d2, .7, 1.2, .8); }
      if (floor(t * 4) !== floor((t - frame.dt) * 4)) this.sound('prop-break', this.home.position, .35);
      if (this.cover) { const c = this.cover, drop = clamp((t - 2.05) / .7, 0, 1); c.visible = true; c.scale.set(1 + .16 * drop, max(.02, (1 - Math.exp(-7 * t) * cos(t * 13)) * (1 - drop * drop)) * (1 + .012 * sin(t * 25)), 1 + .16 * drop); }
      if (t > 2.4 && this.dressed !== level) this.dress(level);
      if (t > 2.75) {
        if (this.cover) this.cover.visible = false;
        this.shown = level; this.grewAt = -Infinity; this.dress(level); this.levels[level]!.userData['at'] = time; this.sound('wonder-fanfare', this.home.position, 1);
        for (let i = 0; i < 150; i++) { const p = this.world((random() - .5) * 12, 3 + random() * 5, 1.5), a = random() * PI * 2; this.stars.emit({ ...p, vx: sin(a) * 4, vy: 3 + random() * 6, vz: cos(a) * 4, life: 1.2 + random(), size: .12, colour: PARTY[i % PARTY.length]!, gravity: 6, drag: 1, twinkle: 9 }); }
      }
    } else if (level !== this.shown && far >= 60) { this.shown = level; this.grewAt = -Infinity; if (this.cover) this.cover.visible = false; this.dress(level); }
    for (const g of this.levels) { const at = g.userData['at'] as number | undefined; if (at === undefined) continue; const t = clamp((time - at) / .7, 0, 1); g.scale.y = t >= 1 ? 1 : 1 - Math.exp(-6 * t) * cos(t * 11); if (t >= 1) delete g.userData['at']; }
  }
  private dressed = -1;
  private dress(level: number): void {
    this.dressed = level; this.christen(level);
    this.levels.forEach((g, i) => { g.visible = i <= level; });
    if (this.roofs) { this.roofs.gold.visible = level >= 4; this.roofs.slate.visible = level < 4; }
  }
  /** The garden: things arrive with a bounce, then get on with it. */
  private garden({ time, dt, player, reducedMotion }: MissionFrame, far: number): void {
    const { home, game } = this, k = home.site.scale, since = (type: HomeCue['type']): number => game.physics.time - (home.last[type] ?? -Infinity);
    if (!this.todo.length && this.hero) for (const id of YARD_IDS) if (game.missions.ownsYard(id) && !this.items.has(id)) { this.build(id); const g = this.items.get(id)!; if (this.started && far < 60) { g.userData['at'] = time; this.sound('wonder-gift', home.spot(id), .8); } break; }
    if (!this.todo.length && !this.pool && game.missions.ownsPet) this.fill();
    if (far > 95) return;
    this.paddle(time, dt, player, far);
    for (const [id, g] of this.items) {
      const at = g.userData['at'] as number | undefined; if (at !== undefined) { const t = clamp((time - at) / .8, 0, 1), s = t >= 1 ? 1 : 1 - Math.exp(-5.5 * t) * cos(t * 12); g.scale.setScalar(max(.01, s)); if (t >= 1) delete g.userData['at']; }
      if (id === 'trampoline' && this.bed) { const t = since('bounce'); const dip = t < 1.4 ? .26 * Math.exp(-3.4 * t) * cos(t * 21) : 0, s = max(.2, 1 + 4 * dip); this.bed.scale.y = s; this.bed.position.y = .64 * (1 - s);
        if (t < dt * 1.5) { const p = home.spot(id); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; this.cloud({ x: p.x + sin(a) * 1.1 * k, y: p.y + .7 * k, z: p.z + cos(a) * 1.1 * k }, .22, 0xd9c9a4, .5, .7); } } }
      else if (id === 'fountain') {
        // A bleat makes the statue spit much further, then it settles.
        const p = home.spot(id), bleat = game.missions.bleatAt; if (bleat !== this.heard) { this.heard = bleat; if (hypot(player.x - p.x, player.z - p.z) < 9 * k && time - bleat < 1) this.spatAt = time; }
        const spat = time - this.spatAt, far = 1 + 3 * (spat < 2.6 ? smooth(spat / .25) * (1 - smooth((spat - 1.1) / 1.5)) : 0), reach = (1.02 - this.mouth[1]) * far; if (this.arc) this.arc.scale.set(1, 1, far);
        this.spit += dt * 26; while (this.spit > 1) { this.spit--; const f = -home.site.yaw, d = this.mouth[1] + reach, j = (): number => (random() - .5); this.drops.emit({ x: p.x + sin(f) * d * k, y: p.y + (d > 1.6 ? .12 : .62) * k, z: p.z - cos(f) * d * k, vx: j() * 1.2 * k, vy: (.8 + random() * .9) * k, vz: j() * 1.2 * k, life: .4, size: (.02 + random() * .035) * k, colour: 0xe9fbff, gravity: 9 * k }); }
      }
      else if (id === 'gnomes') this.gnomes?.update(time, g.worldToLocal(this.at.copy(player)), reducedMotion);
      else if (id === 'lanterns' && this.lamps) this.lamps.rotation.set(0, 0, .012 * sin(time * 1.1));
      else if (id === 'giant-duck' && this.bigDuck && at === undefined) { const t = since('squeak'), s = t < 1.2 ? Math.exp(-4 * t) * cos(t * 22) : 0; this.bigDuck.scale.set(1 + .16 * s, 1 - .26 * s, 1 + .16 * s); this.bigDuck.rotation.y = .06 * sin(time * .7); }
      else if (id === 'disco-floor' && this.tiles) {
        const on = since('disco') < 2.6, n = Yard.TILES, beat = floor(time * 2.6); if (this.ball) this.ball.rotation.y = time * .5;
        const c = cos(home.site.yaw), s = sin(home.site.yaw), p = home.spot(id), dx = (player.x - p.x) / k, dz = (player.z - p.z) / k, px = c * dx - s * dz, pz = s * dx + c * dz;
        for (let i = 0; i < n * n; i++) { const x = (i % n - (n - 1) / 2) * 3.9 / n, z = (floor(i / n) - (n - 1) / 2) * 3.9 / n, d = hypot(x - px, z - pz), h = (sin(i * 12.99 + beat * 7.3) * 43758.5) % 1; this.tint.setHSL(abs(on ? h : i / (n * n) * .4 + .7) % 1, .9, on ? .56 : d < .7 ? .6 : .2 + .05 * sin(time + i)); this.tiles.setColorAt(i, this.tint); } this.tiles.instanceColor!.needsUpdate = true;
      }
    }
  }
  dispose(): void {
    this.stop(); this.todo.length = 0; this.thinner.dispose(); this.soak?.dispose(); this.works.dispose(); this.kit.dispose(); this.painting?.dispose(); this.crab?.dispose(); this.shade.dispose(); this.paint.dispose(); this.candle.dispose();
    this.root.traverse(n => { if (n instanceof T.Mesh) { (n.geometry as T.BufferGeometry).dispose(); const m = n.material as T.MeshStandardMaterial; m.map?.dispose(); m.dispose(); } });
    for (const pool of [this.smoke, this.stars, this.drops]) { pool.mesh.geometry.dispose(); (pool.mesh.material as T.Material).dispose(); pool.mesh.dispose(); }
    this.root.removeFromParent(); this.loose.forEach(m => m.removeFromParent());
  }
}
