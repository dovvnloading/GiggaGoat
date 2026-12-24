import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GraphicsQuality } from '../core/GraphicsQuality';
import type { IslandTraffic, TrafficVehicle } from '../core/IslandTraffic';
import { angleDelta } from './traffic-lanes';
import { publicAssetUrl } from './public-assets';
import { createSpecialtyVehicle } from './specialty-vehicle-models';
import { passengerModel, isPassengerCar } from './passenger-body';
import { commercialProfile, formPanels } from './panel-form';
import { turnedWheel } from './turned-wheel';
import { cabinAndGrille, lacquer, trimFinish } from './vehicle-finish';
import { createCompanionCar } from './companion-car-model';
import { companionSteer } from './companion-poses';

const BRANDS = {
  post: { tile: 0, paint: 0x12646b },
  bakery: { tile: 1, paint: 0xe8bf86 },
  records: { tile: 2, paint: 0x3a3943 },
  express: { tile: 3, paint: 0x83c7ba },
};
const HEADLAMP = 0xffedb9,
  BRAKE = 0xff3927,
  AMBER = 0xffae37;

/** Print the local registration directly on the manufacturer's molded license plate. */
function registration(code: string): THREE.CanvasTexture | undefined {
  const sheet = document.createElement('canvas');
  sheet.width = 256;
  sheet.height = 128;
  const ink = sheet.getContext('2d');
  if (!ink) return;
  ink.fillStyle = '#fbebba';
  ink.fillRect(0, 0, 256, 128);
  ink.strokeStyle = '#244651';
  ink.lineWidth = 5;
  ink.strokeRect(7, 6, 242, 116);
  ink.textAlign = 'center';
  ink.fillStyle = '#245367';
  ink.font = 'bold 19px sans-serif';
  ink.fillText('B I L L Y   I S L E', 128, 31);
  ink.fillStyle = '#152f38';
  ink.font = 'bold 55px monospace';
  ink.fillText(code, 128, 93, 213);
  const texture = new THREE.CanvasTexture(sheet);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
/** The donor taxi's roof sign is a bare grey slab; this painted board encloses it. */
function taxiBoard(): { geometry: THREE.BoxGeometry; map: THREE.CanvasTexture } | undefined {
  if (typeof document === 'undefined') return;
  const sheet = document.createElement('canvas');
  sheet.width = 256;
  sheet.height = 104;
  const ink = sheet.getContext('2d');
  if (!ink) return;
  ink.fillStyle = '#f6c840';
  ink.fillRect(0, 0, 256, 104);
  ink.strokeStyle = '#4b2a63';
  ink.lineWidth = 9;
  ink.strokeRect(5, 5, 246, 94);
  ink.fillStyle = '#4b2a63';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.font = 'bold 66px sans-serif';
  ink.fillText('TAXI', 128, 56, 220);
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { geometry: new THREE.BoxGeometry(.347,.115,.178), map };
}
type Finish = THREE.MeshStandardMaterial;
interface Rig {
  car: TrafficVehicle;
  root: THREE.Group;
  near: THREE.Object3D;
  far: THREE.Object3D;
  wheels: { node: THREE.Object3D; hub: THREE.Vector3; radius: number; front: boolean }[];
  lamps: Map<string, Finish>;
  finishes: THREE.Material[];
  shadow: THREE.Mesh;
  caster?: THREE.Object3D;
  hatch?: THREE.Object3D; steering?: THREE.Object3D;
  arm?: THREE.Object3D;
  motions: {
    node: THREE.Object3D;
    kind: string;
    axis: 'x' | 'y' | 'z';
    rate: number;
    phase: number;
    rotation: number;
    scale: THREE.Vector3;
    position: THREE.Vector3;
  }[];
  glow: { material: Finish; intensity: number }[];
}

/** The print follows the donor vehicle's sheet metal, including the shuttle's inclined rear quarter. */
function sidePanels(shuttle: boolean, tile: number): THREE.BufferGeometry {
  const verts: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  const y0 = shuttle ? 0.81 : 0.66,
    y1 = shuttle ? 1.24 : 1.52;
  const z0 = shuttle ? -1.17 : -1.42,
    z1 = shuttle ? -0.29 : 0.33;
  const left = (tile % 2) * 0.5 + 0.003,
    right = left + 0.494,
    top = 1 - Math.floor(tile / 2) * 0.5 - 0.003,
    bottom = top - 0.494;
  for (const side of [-1, 1]) {
    const first = verts.length / 3;
    for (const [u, v, z, y] of [
      [left, bottom, side > 0 ? z1 : z0, y0],
      [right, bottom, side > 0 ? z0 : z1, y0],
      [right, top, side > 0 ? z0 : z1, y1],
      [left, top, side > 0 ? z1 : z0, y1],
    ]) {
      const x = shuttle ? 0.5525 - 0.2 * (y! - 0.8) : 0.6525;
      verts.push(side * x, y!, z!);
      uv.push(u!, v!);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function releaseScene(root: THREE.Object3D): void {
  const geometry = new Set<THREE.BufferGeometry>(),
    mats = new Set<THREE.Material>(),
    maps = new Set<THREE.Texture>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    geometry.add(node.geometry);
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) {
      mats.add(m);
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) maps.add(value);
    }
  });
  for (const g of geometry) g.dispose();
  for (const m of mats) m.dispose();
  for (const t of maps) t.dispose();
}

export class TrafficVisuals {
  readonly root = new THREE.Group();
  private readonly rigs: Rig[] = [];
  private readonly contact = new THREE.Vector3();
  private readonly panels = new Map<number, THREE.BufferGeometry>();
  private readonly shadowShape = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly shadows = new Map<string, THREE.MeshBasicMaterial>();
  private readonly assets: THREE.Object3D[] = [];
  private readonly shells = new Set<THREE.BufferGeometry>();
  private readonly rims = new Map<boolean, THREE.BufferGeometry>();
  private readonly fittings = new Map<string, THREE.Mesh>();
  private readonly plates: THREE.Texture[] = [];
  private atlas?: THREE.Texture;
  private taxiSign?: ReturnType<typeof taxiBoard>;
  private readonly headlamps: THREE.SpotLight[] = [];
  private disposed = false;

  /** The animated islanders share the interpolated vehicle transform when seated. */
  get companionRoot(): THREE.Group | undefined {
    return this.rigs.find(rig => rig.car.service.companions)?.root;
  }

  constructor(private readonly traffic: IslandTraffic,
    private readonly prepareModel?: (model: THREE.Object3D) => Promise<unknown>) {
    this.root.name = 'island-road-traffic';
    for (let i = 0; i < 2; i++) {
      const lamp = new THREE.SpotLight(0xffe6b3, 0, 16 * traffic.scale, 0.4, 0.72, 1.8);
      this.root.add(lamp, lamp.target);
      this.headlamps.push(lamp);
    }
    this.root.userData.ready = false;
    if (typeof document !== 'undefined') {
      for (const car of traffic.vehicles) car.available = false;
      void this.load();
    }
  }
  private async load(): Promise<void> {
    const loader = new GLTFLoader();
    // The bespoke convertible is self-contained and remains available if a fleet download fails.
    for (const car of this.traffic.vehicles) if (car.service.companions) this.install(car, new THREE.Group());
    const atlas = new THREE.TextureLoader()
      .loadAsync(publicAssetUrl('assets/island-traffic/service-liveries.webp'))
      .then(
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = 4;
          if (this.disposed) texture.dispose();
          else {
            this.atlas = texture;
            for (const rig of this.rigs) this.paintService(rig);
          }
        },
        () => {}
      );
    try {
      const gltf = await loader.loadAsync(publicAssetUrl('assets/island-traffic/fleet.glb'));
      if (this.disposed) {
        releaseScene(gltf.scene);
        return;
      }
      this.assets.push(gltf.scene);
      for (const car of this.traffic.vehicles) {
        if (car.service.companions) continue;
        const prototype = gltf.scene.children.find((model) => model.userData.fleetModel === car.service.model);
        if (prototype) this.install(car, prototype);
      }
    } catch {
      // An unavailable optimized bundle can still use the original licensed models already shipped on Pages.
      await Promise.all(
        [...new Set(this.traffic.vehicles.map((c) => c.service.model))].map(async (model) => {
          if (this.disposed) return;
          try {
            const { scene } = await loader.loadAsync(
              publicAssetUrl('assets/library/kenney/car-kit/' + model + '.glb')
            );
            if (this.disposed) {
              releaseScene(scene);
              return;
            }
            this.assets.push(scene);
            for (const car of this.traffic.vehicles)
              if (!car.service.companions && car.service.model === model) this.install(car, scene);
          } catch {
            /* Other vehicles remain available if an individual donor asset is offline. */
          }
        })
      );
    }
    await atlas;
    const first = this.rigs[0];
    if (!this.disposed && this.prepareModel && first) {
      // The fleet shares shader programs. One vehicle warms the transparent
      // paint used when a car passes close to the camera.
      const opaque = first.finishes.filter(material => !material.transparent);
      let fading: Promise<unknown>;
      try {
        for (const material of opaque) material.transparent = true;
        fading = this.prepareModel(first.root);
      } finally {
        for (const material of opaque) material.transparent = false;
      }
      await fading;
    }
    if (!this.disposed) this.root.userData.ready = true;
  }
  private install(car: TrafficVehicle, template: THREE.Object3D): void {
    const formed = isPassengerCar(car.service) && template.children.some(n=>n.userData.detail);
    if (formed) {
      template = passengerModel(template,car.service);
      this.assets.push(template);
    }
    if (car.service.companions) {
      template = createCompanionCar();
      this.assets.push(template);
    } else if (car.service.specialty) {
      template = createSpecialtyVehicle(template, car.service.specialty);
      this.assets.push(template);
    }
    const root = new THREE.Group(),
      model = template.clone(true);
    const near = model.children.find((c) => c.userData.detail) ?? model;
    const far = model.children.find((c) => c.userData.distant) ?? near;
    const commercial = !isPassengerCar(car.service) && !car.service.companions && near!==far;
    const profile = commercial ? commercialProfile(car.service) : undefined;
    if (profile) {
      model.updateMatrixWorld(true);
      // Form the cab in chassis space while retaining the working axles and hatch.
      const shape = (node:THREE.Object3D, distant:boolean) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.geometry=formPanels(node.geometry,profile,distant?.023:.005,node.matrixWorld);
        this.shells.add(node.geometry);
      };
      near.children.find(child=>child.userData.part==='body')?.traverse(node=>shape(node,false));
      far.traverse(node=>shape(node,true));
    }
    const wheels: Rig['wheels'] = [],
      lamps: Rig['lamps'] = new Map();
    const materials = new Map<THREE.Material, Finish>();
    let distantGlass: Finish | undefined;
    const brand = car.service.livery && BRANDS[car.service.livery];
    const finish = (original: Finish): Finish => {
      let m = materials.get(original);
      if (m) return m;
      m = original.clone();
      materials.set(original, m);
      // The kit uses a thin shell and a palette atlas painted for its outside.
      // Light the reverse faces with inward normals and a separate cabin finish.
      if (!/^(driver-|specialty-|companion-|registration$|front-|rear-)/.test(m.name)) {
        const glass = m.name === 'windscreen';
        m.side = THREE.DoubleSide;
        m.forceSinglePass = true;
        m.customProgramCacheKey = () => glass ? 'traffic-window' : 'traffic-lining';
        m.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
            #include <color_fragment>
            if (!gl_FrontFacing) {
              ${glass ? '' : 'diffuseColor.rgb = vec3(0.085, 0.094, 0.099);'}
            }`);
        };
      }
      if (m.name === 'registration') {
        const fleet = { post: 'POST', bakery: 'EAP', records: 'AMP', express: 'CAPE' };
        const prefix = car.service.livery ? fleet[car.service.livery] : 'BI';
        const number = String(this.traffic.vehicles.indexOf(car) + 1).padStart(2, '0');
        const customs = { starfall: 'STAR 01', lawnmageddon: 'MOW 06', sundae: 'SCOOP', royal: 'BAA VIP', bass: 'BASS 11' };
        const plate = registration(car.service.companions ? 'BS 01' :
          car.service.specialty ? customs[car.service.specialty] : prefix + ' ' + number);
        m.map = plate ?? null;
        if (plate) this.plates.push(plate);
        m.roughness = 0.52;
      }
      if (m.name === 'coachwork' && brand) {
        m.map = null;
        m.color.setHex(brand.paint);
      }
      if (m.name === 'windscreen') {
        m.map = null;
        m.color.setHex(0x6c9ea9);
        m.roughness = 0.19;
        m.metalness = 0.08;
        m.transparent = true;
        m.opacity = 0.38;
        m.depthWrite = false;
        m.userData.trafficOpacity = 0.38;
      }
      if (/^(front|rear)-/.test(m.name)) lamps.set(m.name, m);
      if (/^(base$|coachwork$|windscreen$|front-|rear-|specialty-(enamel|accent|brushed|machined)|companion-(pearl|polished|champagne))/.test(m.name))
        lacquer(m, car.service);
      trimFinish(m, car.service.specialty==='bass');
      return m;
    };
    let hatch: THREE.Object3D | undefined, arm: THREE.Object3D | undefined, steering: THREE.Object3D | undefined;
    const motions: Rig['motions'] = [];
    const mounts: { node: THREE.Object3D; centre: THREE.Vector3; radius: number; front: boolean }[] = [];
    model.traverse((node) => {
      const part = String(node.userData.part ?? node.name);
      let ancestor: THREE.Object3D | null = node;
      if (/^wheel-(front|middle|back)-(left|right)$/.test(part)) {
        while (ancestor && ancestor !== near) ancestor = ancestor.parent;
      }
      // Distant wheels are static silhouettes; only the detail rig owns
      // suspension pivots and tire contact shadows.
      if (ancestor === near && /^wheel-(front|middle|back)-(left|right)$/.test(part)) {
        const wheelMesh =
          node instanceof THREE.Mesh ? node : node.children.find((child) => child instanceof THREE.Mesh);
        if (wheelMesh instanceof THREE.Mesh) {
          wheelMesh.geometry.computeBoundingBox();
          const box = wheelMesh.geometry.boundingBox!;
          mounts.push({
            node,
            centre: box.getCenter(new THREE.Vector3()),
            radius: (box.max.y - box.min.y) * 0.5 * car.scale,
            front: part.startsWith('wheel-front'),
          });
        }
      }
      if (part === 'door' && car.service.specialty !== 'bass') hatch = node;
      if (part === 'arm') arm = node;
      if (part === 'steering') steering = node;
      if (node.userData.specialtyMotion) {
        const axis: 'x' | 'y' | 'z' = node.userData.specialtyAxis === 'x' || node.userData.specialtyAxis === 'z'
          ? node.userData.specialtyAxis : 'y';
        motions.push({ node, kind: String(node.userData.specialtyMotion), axis,
          rate: Number(node.userData.specialtyRate ?? 1), phase: Number(node.userData.specialtyPhase ?? 0),
          rotation: node.rotation[axis], scale: node.scale.clone(), position: node.position.clone() });
      }
      if (node instanceof THREE.Mesh) {
        node.receiveShadow = true;
        node.material = Array.isArray(node.material)
          ? node.material.map((m) => finish(m))
          : finish(node.material);
      }
    });
    // The donor's wheel origin is on the inner sidewall. Steer at the centre
    // of the tread. Fit the new wheel to the unmodified donor bounds.
    const sport = car.service.model.endsWith('sports');
    let tyrePaint: Finish | undefined;
    for (const { node, centre, radius, front } of mounts) {
      const stock = node instanceof THREE.Mesh && node.material.name === 'base';
      const pivot = new THREE.Group();
      pivot.position.copy(node.position).add(centre);
      node.parent!.add(pivot);
      pivot.add(node);
      if (stock) {
        const box = node.geometry.boundingBox!;
        let rim = this.rims.get(sport);
        if (!rim) {
          rim = turnedWheel(sport);
          this.rims.set(sport,rim);
        }
        tyrePaint ??= new THREE.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.17});
        node.geometry = rim;
        node.material = tyrePaint;
        node.position.set(0,0,0);
        node.scale.set(box.max.x-box.min.x,radius/car.scale,radius/car.scale);
        node.rotation.y = pivot.position.x < 0 ? Math.PI : 0;
      } else node.position.copy(centre).negate();

      wheels.push({ node: pivot, hub: pivot.position.clone(), radius, front });
    }
    if (far !== near)
      far.traverse((node) => {
        if (!(node instanceof THREE.Mesh) || node.material.name !== 'windscreen') return;
        if (!distantGlass) {
          distantGlass = node.material.clone();
          distantGlass!.color.setHex(0x385462);
          distantGlass!.opacity = 1;
          distantGlass!.transparent = false;
          distantGlass!.depthWrite = true;
          distantGlass!.userData.trafficOpacity = 1;
        }
        node.material = distantGlass;
      });
    root.add(model);
    const finishes: THREE.Material[] = [...materials.values()];
    if (tyrePaint) finishes.push(tyrePaint);
    if (profile && near.children.some(child=>child.userData.part==='body')) {
      const key = car.service.name;
      const cached = this.fittings.get(key);
      const furniture = cached ? cached.clone() : cabinAndGrille(car.service);
      if (cached) furniture.material = (cached.material as Finish).clone();
      else {
        const source=furniture.geometry;
        furniture.geometry=formPanels(source,profile,.005);
        source.dispose();
        this.fittings.set(key,furniture);
      }
      if (car.service.specialty === 'royal') furniture.scale.z = 1.19;
      if (car.service.specialty === 'lawnmageddon') furniture.position.y = .24;
      near.add(furniture);
      finishes.push(furniture.material as Finish);
    }
    if (distantGlass) finishes.push(distantGlass);
    const body = car.service.model === 'taxi' && !car.service.specialty
      ? near.children.find((c) => c.userData.part === 'body') : undefined;
    const board = body ? (this.taxiSign ??= taxiBoard()) : undefined;
    if (body && board) {
      const paint = new THREE.MeshStandardMaterial({ map: board.map, roughness: 0.5 });
      const sign = new THREE.Mesh(board.geometry, paint);
      sign.name = 'taxi-roof-sign';
      sign.position.set(0, formed ? 1.4 : 1.252, -.168);
      sign.receiveShadow = true;
      body.add(sign);
      finishes.push(paint);
    }
    const width = car.width / car.scale * 1.25, length = car.length / car.scale * 1.12;
    const shadowKey = car.service.companions ? 'pearl-regent' : car.service.specialty ?? car.service.model;
    let shade = this.shadows.get(shadowKey);
    if (!shade) {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;
      const patch = (x: number, z: number, rx: number, rz: number, opacity: number) => {
        ctx.save();
        ctx.translate((.5 + x / width) * canvas.width, (.5 + z / length) * canvas.height);
        ctx.scale(rx / width * canvas.width, rz / length * canvas.height);
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        gradient.addColorStop(0, 'rgba(32,38,43,' + opacity + ')');
        gradient.addColorStop(1, 'rgba(32,38,43,0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(-1,-1,2,2);
        ctx.restore();
      };
      patch(0, 0, width * .5, length * .5, .39);
      for (const {hub, radius} of wheels) patch(hub.x, hub.z, .23, radius / car.scale * .83, .62);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      shade = new THREE.MeshBasicMaterial({map, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2});
      this.shadows.set(shadowKey, shade);
    }
    const shadow = new THREE.Mesh(this.shadowShape, shade);
    shadow.scale.set(width, 1, length);
    shadow.position.y = 0.021;
    root.add(shadow);
    root.scale.setScalar(car.scale);
    const caster = far !== near ? far.clone(true) : undefined;
    if (caster) {
      caster.traverse((n) => {
        n.layers.set(1);
        if (n instanceof THREE.Mesh) {
          n.castShadow = true;
          n.receiveShadow = false;
        }
      });
      root.add(caster);
    }
    root.rotation.order = 'YXZ';
    root.visible = false;
    root.name = car.service.name;
    this.root.add(root);
    const glow = [...materials.values()]
      .filter(material => material.name.startsWith('specialty-') && material.emissiveIntensity > 0)
      .map(material => ({ material, intensity: material.emissiveIntensity }));
    const rig = { root, car, near, far, wheels, lamps, finishes, shadow, caster, hatch, arm, steering, motions, glow };
    this.rigs.push(rig);
    this.paintService(rig);
    car.available = true;
  }

  private paintService({ car, root, finishes }: Rig): void {
    const brand = car.service.livery && BRANDS[car.service.livery];
    if (brand && this.atlas) {
      let geometry = this.panels.get(brand.tile);
      if (!geometry) {
        const flat = sidePanels(car.service.model === 'van', brand.tile);
        geometry = formPanels(flat,commercialProfile(car.service),.0009);
        geometry.scale(1.012,1,1);
        flat.dispose();
        this.panels.set(brand.tile, geometry);
      }
      const material = new THREE.MeshStandardMaterial({
        map: this.atlas,
        roughness: 0.76,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      finishes.push(material);
      const print = new THREE.Mesh(geometry, material);
      print.name = 'painted-service-panels';
      print.receiveShadow = true;
      root.add(print);
    }
  }

  // Reuse each car's matching road silhouette under frame pressure. Keep
  // wheel animation, paint and service details on the nearby cars.
  fitDistance(camera: THREE.Vector3, quality: GraphicsQuality, boost: number): void {
    if (!this.root.visible || boost >= 1) return;
    const reach = (quality === 'low' ? 17 : quality === 'medium' ? 28 : 39) * this.traffic.scale * boost;
    for (const {root,near,far,car} of this.rigs) {
      if (!root.visible || near === far || !near.visible) continue;
      const d = Math.hypot(camera.x-root.position.x,camera.y-root.position.y-car.height*.5,camera.z-root.position.z);
      if (d > Math.max(17*this.traffic.scale,reach)) {
        near.visible = false;
        far.visible = true;
      }
    }
  }

  update(time: number, alpha: number, camera: THREE.Vector3, quality: GraphicsQuality, night: boolean): void {
    this.root.visible = this.traffic.enabled;
    if (!this.root.visible) return;
    for (const lamp of this.headlamps) lamp.intensity = 0;
    const distanceSq = ({ car: { pose } }: Rig) =>
      (camera.x - pose.x) ** 2 + (camera.y - pose.y) ** 2 + (camera.z - pose.z) ** 2;
    const closest =
      night && quality !== 'low'
        ? this.rigs
            .filter((rig) => rig.car.active && rig.car.available && distanceSq(rig) < (33 * this.traffic.scale) ** 2)
            .sort((a, b) => distanceSq(a) - distanceSq(b))
            .slice(0, 2)
        : [];
    for (const [i, rig] of closest.entries()) {
      const lamp = this.headlamps[i]!,
        p = rig.car.pose,
        dx = Math.sin(p.yaw),
        dz = Math.cos(p.yaw);
      const front = rig.car.length * 0.44,
        beam = 10 * this.traffic.scale;
      lamp.position.set(p.x + dx * front, p.y + 0.77 * rig.car.scale, p.z + dz * front);
      lamp.target.position.set(
        lamp.position.x + dx * beam,
        p.y - Math.tan(p.pitch) * beam - 0.18 * this.traffic.scale,
        lamp.position.z + dz * beam
      );
      lamp.intensity = 29 * this.traffic.scale ** 2;
    }
    const unit = this.traffic.scale,
      cutoff = (quality === 'low' ? 80 : quality === 'medium' ? 126 : 164) * unit;
    for (const rig of this.rigs) {
      const { car, root, near, far } = rig,
        p = car.pose,
        a = car.previous;
      const x = a.x + (p.x - a.x) * alpha,
        y = a.y + (p.y - a.y) * alpha,
        z = a.z + (p.z - a.z) * alpha;
      const distance = Math.hypot(camera.x - x, camera.y - y - car.height * 0.5, camera.z - z);
      root.visible = car.active && car.available && distance < cutoff;
      if (!root.visible) continue;
      root.position.set(x, y, z);
      root.rotation.set(
        a.pitch + (p.pitch - a.pitch) * alpha,
        a.yaw + angleDelta(p.yaw - a.yaw) * alpha,
        a.roll + (p.roll - a.roll) * alpha,
        'YXZ'
      );
      const detailed = distance < (quality === 'low' ? 17 : quality === 'medium' ? 28 : 39) * unit;
      if (near !== far) {
        near.visible = detailed;
        far.visible = !detailed;
      }
      // Each custom keeps its moving silhouette in both LODs. No extra lights
      // or particle emitters: the existing fleet budget remains bounded.
      const throttle = Math.min(1, car.speed / (car.service.cruise * unit));
      const acknowledgement = time - car.answeredAt;
      for (const motion of rig.motions) {
        if (motion.kind === 'equalizer') {
          const level = .3 + .7 * (.5 + .5 * Math.sin(time * 4.2 * motion.rate + motion.phase));
          motion.node.scale.y = motion.scale.y * level;
        } else if (motion.kind === 'exhaust') {
          motion.node.scale[motion.axis] = motion.scale[motion.axis] *
            (.55 + throttle * .45 + .08 * Math.sin(time * 19 + motion.phase));
        } else {
          // Distance-driven revs stay continuous when the car accelerates or
          // brakes; multiplying elapsed time by current throttle would jump.
          motion.node.rotation[motion.axis] = motion.rotation + motion.rate *
            (motion.kind === 'turbine' ? time * 3 + car.odometer / car.scale : time);
        }
      }
      for (const glow of rig.glow) {
        glow.material.emissiveIntensity = glow.intensity * (night ? 1 : .65) *
          (acknowledgement >= 0 && acknowledgement < .65 ? 1.4 : 1);
      }
      if (detailed || near === far) {
        const travelled = car.odometer - car.lastStep * (1 - alpha);
        for (const wheel of rig.wheels) {
          const foot = this.contact.copy(wheel.hub);
          foot.y -= wheel.radius / car.scale;
          foot.multiplyScalar(car.scale).applyQuaternion(root.quaternion).add(root.position);
          wheel.node.position.y = wheel.hub.y + THREE.MathUtils.clamp(
            (car.lane.ground(foot.x, foot.z) - foot.y) / (car.scale * Math.cos(root.rotation.x) * Math.cos(root.rotation.z)),
            -.14, .14);
          const steer = wheel.front
            ? Math.max(-0.43, Math.min(0.43, Math.atan(p.curvature * car.length * 0.62)))
            : 0;
          wheel.node.rotation.set(travelled / wheel.radius, steer, 0, 'YXZ');
        }
        const delivery = car.dwell > 0 ? Math.min(1, car.dwell * 2, (3.5 - car.dwell) * 2) : 0;
        // The driver's hands follow the same turn: see PersonMotion.sit.
        if (rig.steering) rig.steering.rotation.z = -companionSteer(p.curvature * unit);
        if (rig.hatch) rig.hatch.rotation.x = Math.max(0, delivery) * 1.18;
        if (rig.arm) rig.arm.rotation.x = car.dwell > 0 ? -0.54 * Math.sin((Math.PI * car.dwell) / 5) ** 2 : 0;
      }
      rig.shadow.visible = distance < 54 * unit;
      if (rig.caster) rig.caster.visible = quality !== 'low' && distance < 24 * unit;
      const blink = Math.floor(time * 2.6) % 2 === 0,
        since = time - car.answeredAt;
      const flash = since >= 0 && (since < 0.14 || (since > 0.28 && since < 0.43));
      const curve = car.pose.curvature;
      for (const [name, lamp] of rig.lamps) {
        const front = name.startsWith('front'),
          left = name.endsWith('left');
        const signal = blink && (car.dwell > 0 || (Math.abs(curve) > 0.066 / unit && curve > 0 === left));
        lamp.emissive.setHex(signal ? AMBER : front ? HEADLAMP : BRAKE);
        lamp.emissiveIntensity = signal
          ? 1.1
          : front
            ? night || flash
              ? 1.35
              : 0
            : car.braking
              ? 1.25
              : night
                ? 0.38
                : 0;
      }
      const dx = camera.x - x,
        dz = camera.z - z,
        cs = Math.cos(p.yaw),
        sn = Math.sin(p.yaw);
      const clearance = Math.hypot(
        Math.max(0, Math.abs(dx * cs - dz * sn) - car.width * 0.5),
        Math.max(0, Math.abs(dx * sn + dz * cs) - car.length * 0.5),
        Math.max(0, Math.abs(camera.y - y - car.height * 0.5) - car.height * 0.5)
      );
      // Restore normal depth writes inside the cabin. Fading the entire rig
      // from a passenger's viewpoint also erases the driver and dashboard.
      const inside = Math.min(car.width / 2 - Math.abs(dx * cs - dz * sn),
        car.length / 2 - Math.abs(dx * sn + dz * cs), camera.y - y, y + car.height - camera.y);
      const opacity =
        Math.max(THREE.MathUtils.smoothstep(inside, 0, .12 * unit),
          THREE.MathUtils.smoothstep(clearance, 0.08 * unit, 1.1 * unit)) *
        THREE.MathUtils.smoothstep(cutoff - distance, 0, 13 * unit);
      // Real companion figures share this fade, so an open cabin never
      // dissolves beneath two fully opaque, apparently floating passengers.
      root.userData.trafficOpacity = opacity;
      for (const m of rig.finishes) {
        const value = opacity * (m.userData.trafficOpacity ?? 1);
        if (m.transparent !== value < 0.999) {
          m.transparent = value < 0.999;
          m.depthWrite = !m.transparent;
          m.needsUpdate = true;
        }
        m.opacity = value;
      }
    }
  }
  dispose(): void {
    this.disposed = true;
    for (const rig of this.rigs) {
      rig.car.available = false;
      for (const m of rig.finishes) m.dispose();
    }
    for (const mesh of this.fittings.values()) mesh.geometry.dispose();
    this.fittings.clear();
    for (const rim of this.rims.values()) rim.dispose();
    this.rims.clear();
    for (const shell of this.shells) shell.dispose();
    this.shells.clear();
    for (const p of this.panels.values()) p.dispose();
    this.atlas?.dispose();
    for (const plate of this.plates) plate.dispose();
    this.taxiSign?.geometry.dispose();
    this.taxiSign?.map.dispose();
    this.shadowShape.dispose();
    for (const shade of this.shadows.values()) {
      shade.map?.dispose();
      shade.dispose();
    }
    for (const asset of this.assets) releaseScene(asset);
    this.rigs.length = 0;
    this.root.clear();
  }
}
