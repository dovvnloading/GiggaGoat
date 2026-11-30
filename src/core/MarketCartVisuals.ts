import * as T from 'three';
import type { PhysicsWorld } from '../physics';
import { CART_YAW, RAMP, type MarketCart } from './MarketCart';
import { cartDeck, cartFrame, cartGrocery, cartWheel, cheek } from './MarketCartArt';
import { ToyPaint } from './PrizeArt';

function deliveryRamp(frame: T.Material, wood: T.Material) {
  const root = new T.Group(),
    a = new ToyPaint();
  const { halfWidth: w, halfLength: l, height: h } = RAMP;
  const pitch = Math.atan2(h, 2 * l),
    length = Math.hypot(2 * l, h);
  // Delivery pallets and wedge-cut timber bearers under a continuous planked run-up.
  for (const x of [-w + 0.14, 0, w - 0.14]) {
    for (const z of [-l + 0.14, -0.39, 1.02]) {
      const height = ((l - z) * h) / (2 * l) - 0.095;
      a.box(0x9c704c, [x, height / 2, z], [0.2, height, 0.25]);
    }
    a.box(0xae835b, [x, h / 2 - 0.09, 0], [0.13, 0.12, length], [pitch, 0, 0]);
    a.box(0x86674d, [x, 0.055, 0], [0.19, 0.1, 2 * l]);
  }
  for (const z of [-l + 0.12, -0.39, 1.02]) a.box(0xb68b65, [0, 0.065, z], [2 * w, 0.115, 0.21]);
  for (const side of [-1, 1]) {
    const x = side * (w - 0.06);
    a.box(0xc4cac2, [x, h / 2 - 0.032, 0], [0.12, 0.075, length], [pitch, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const z = -l + 0.37 + i * 0.66;
      a.box(
        i % 2 ? 0xf9d482 : 0xb64934,
        [x, ((l - z) * h) / (2 * l) + 0.018, z],
        [0.124, 0.017, 0.48],
        [pitch, 0, 0],
      );
    }
  }
  a.box(0x75888a, [0, h - 0.045, -l + 0.07], [2 * w, 0.1, 0.16], [pitch, 0, 0]);
  const deck = new T.Mesh(new T.PlaneGeometry(2 * w - 0.19, length), wood);
  deck.rotation.x = -Math.PI / 2 + pitch;
  deck.position.y = h / 2;
  deck.receiveShadow = true;
  deck.castShadow = true;
  root.add(deck, a.mesh(frame));
  return root;
}

function returnRack(mat: T.Material) {
  const a = new ToyPaint();
  for (const side of [-1, 1]) {
    a.box(0x29484b, [side * 0.94, 0.033, 0], [0.24, 0.066, 0.22]);
    a.rod(0x527779, [side * 0.94, 0.05, 0], [side * 0.94, 0.54, 0], 0.044);
    a.ball(0x29766e, [side * 0.94, 0.55, 0], [0.05, 0.05, 0.05]);
  }
  a.rod(0x3e8a7c, [-0.94, 0.55, 0], [0.94, 0.55, 0], 0.05);
  for (const x of [-0.7, 0.7]) a.rod(0xffdf93, [x - 0.08, 0.55, 0], [x + 0.08, 0.55, 0], 0.051);
  return a.mesh(mat);
}

export class MarketCartVisuals {
  readonly root = new T.Group();
  private chassis = new T.Group();
  private metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.39, metalness: 0.18 });
  private cargoMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
  private wheels: T.Mesh[] = [];
  private wheelMounts: T.Group[] = [];
  private cargo: T.Mesh[] = [];
  private deck = cartDeck(this.metal);
  private previous = new T.Vector3();
  private forward = new T.Vector3();
  private travel = new T.Vector3();
  private sampled = false;
  private textures: T.Texture[] = [];
  private panel: T.MeshStandardMaterial;
  private boards: T.MeshStandardMaterial;

  constructor(private cart: MarketCart) {
    const loader = new T.TextureLoader();
    const albedo = (path: string) => {
      const t = loader.load(import.meta.env.BASE_URL + path);
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 4;
      this.textures.push(t);
      return t;
    };
    this.panel = new T.MeshStandardMaterial({
      map: albedo('assets/generated/berry-racer.webp'),
      side: T.DoubleSide,
      roughness: 0.44,
    });
    this.boards = new T.MeshStandardMaterial({
      map: albedo('assets/generated/billy-isle/surfaces/baa-ardwalk-surfaces/caramel-pier-planks.webp'),
      roughness: 0.91,
    });
    this.chassis.add(cartFrame(this.metal), cheek(-1, this.panel), cheek(1, this.panel), this.deck);
    this.deck.position.z = 0.7;
    const wheel = cartWheel(this.metal);
    for (const z of [-0.81, 0.81])
      for (const s of [-1, 1]) {
        const fork = new T.Group();
        fork.position.set(s * 0.64, 0.038, z);
        const rim = new T.Mesh(wheel, this.metal);
        rim.castShadow = rim.receiveShadow = true;
        fork.add(rim);
        this.chassis.add(fork);
        this.wheelMounts.push(fork);
        this.wheels.push(rim);
      }
    for (const item of cart.goods) this.cargo.push(cartGrocery(item.name, this.cargoMaterial));
    const ramp = deliveryRamp(this.metal, this.boards);
    ramp.position.copy(cart.ramp);
    ramp.rotation.y = -CART_YAW;
    const rack = returnRack(this.metal);
    rack.position.set(cart.home.x, cart.home.y, cart.home.z - 1.55);
    this.root.add(this.chassis, ...this.cargo, ramp, rack);
    // Near the player the software backend must retain thin spokes and basket wires.
    this.root.traverse((obj) => {
      if (obj instanceof T.Mesh) obj.geometry.userData.preserveSilhouette = true;
    });
  }

  update(physics: PhysicsWorld, alpha: number, camera: T.Vector3): void {
    this.root.visible = this.cart.available;
    if (!this.root.visible) {
      this.sampled = false;
      return;
    }
    const pose = physics.getInterpolatedTransform(this.cart.body, alpha);
    this.chassis.position.copy(pose.translation);
    this.chassis.quaternion.copy(pose.rotation);
    this.deck.scale.set(this.cart.deckWidth, 1, this.cart.deckLength);
    this.travel.subVectors(this.chassis.position, this.previous);
    const delta =
      this.sampled && this.travel.lengthSq() < 4
        ? this.travel.dot(this.forward.set(0, 0, -1).applyQuaternion(this.chassis.quaternion))
        : 0;
    this.previous.copy(this.chassis.position);
    this.sampled = true;
    for (const [i, rim] of this.wheels.entries()) {
      rim.rotation.x -= delta / 0.288;
      if (i < 2) this.wheelMounts[i]!.rotation.y = -this.cart.wheelAngle;
    }
    for (const [i, item] of this.cart.goods.entries()) {
      const itemPose = physics.getInterpolatedTransform(item.body, alpha);
      this.cargo[i]!.position.copy(itemPose.translation);
      this.cargo[i]!.quaternion.copy(itemPose.rotation);
    }
    for (const obj of this.root.children) obj.visible = camera.distanceToSquared(obj.position) < 112 ** 2;
  }

  dispose(): void {
    const geometries = new Set<T.BufferGeometry>();
    this.root.traverse((o) => {
      if (o instanceof T.Mesh) geometries.add(o.geometry);
    });
    for (const geo of geometries) geo.dispose();
    this.root.removeFromParent();
    for (const m of [this.metal, this.cargoMaterial, this.panel, this.boards]) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
