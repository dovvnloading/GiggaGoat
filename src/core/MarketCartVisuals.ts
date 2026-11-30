import * as T from 'three';
import type { RigidBody } from '@dimforge/rapier3d-compat';
import type { PhysicsWorld } from '../physics';
import { CART_YAW, RAMP, type MarketCart } from './MarketCart';
import { ToyPaint } from './PrizeArt';

const chrome = 0xaec7ca,
  shadow = 0x4b6269,
  red = 0xe44637,
  cream = 0xffdfa2,
  rubber = 0x293544;
function basket(material: T.Material) {
  const a = new ToyPaint();
  a.box(shadow, [0, 0.36, -0.12], [1.39, 0.085, 1.74]);
  a.box(red, [0, 0.1, 1.17], [1.34, 0.12, 1.04]);
  for (let n = 0; n < 6; n++) a.box(rubber, [0, 0.165, 0.79 + n * 0.145], [1.16, 0.014, 0.035]);
  for (const s of [-1, 1]) {
    const x = s * 0.7;
    a.rod(chrome, [s * 0.54, 0.04, -0.82], [s * 0.54, 0.04, 0.92], 0.055);
    a.rod(chrome, [s * 0.54, 0.04, -0.76], [x, 0.37, 0.59], 0.05);
    a.rod(chrome, [s * 0.54, 0.04, 0.81], [x, 1.16, 0.88], 0.054);
    a.rod(chrome, [x, 1.16, 0.88], [x, 1.17, 1.05], 0.055);
    for (const z of [-0.98, 0.74]) a.rod(chrome, [x, 0.38, z], [s * 0.78, 1.02, z - 0.035], 0.036);
    for (let i = 0; i < 8; i++) {
      const z = -0.86 + i * 0.21;
      a.rod(chrome, [x, 0.4, z], [s * 0.78, 1.02, z - 0.035], 0.019);
    }
    for (const [y, w] of [
      [0.55, 0.72],
      [0.78, 0.75],
      [1.02, 0.78],
    ] as const)
      a.rod(y === 1.02 ? red : chrome, [s * w, y, -1.02], [s * w, y, 0.75], y === 1.02 ? 0.042 : 0.022);
    for (const z of [-0.81, 0.81]) {
      a.box(chrome, [s * 0.55, -0.012, z], [0.2, 0.18, 0.14]);
      a.add(
        new T.CylinderGeometry(0.169, 0.169, 0.12, 16),
        rubber,
        [s * 0.55, -0.08, z],
        [1, 1, 1],
        [0, 0, Math.PI / 2],
      );
      a.add(
        new T.CylinderGeometry(0.068, 0.068, 0.137, 12),
        chrome,
        [s * 0.55, -0.08, z],
        [1, 1, 1],
        [0, 0, Math.PI / 2],
      );
    }
  }
  for (const z of [-1, 0.75]) {
    for (let i = -3; i <= 3; i++) a.rod(chrome, [i * 0.176, 0.39, z], [i * 0.194, 1.02, z], 0.023);
    for (const y of [0.56, 0.79, 1.02])
      a.rod(y === 1.02 ? red : chrome, [-0.76, y, z], [0.76, y, z], y === 1.02 ? 0.041 : 0.023);
  }
  a.rod(red, [-0.76, 1.17, 1.05], [0.76, 1.17, 1.05], 0.07);
  a.box(red, [0, 0.76, -1.03], [0.69, 0.33, 0.048]);
  for (const s of [-1, 1]) a.rod(cream, [s * 0.19, 0.75, -1.061], [0, 0.86, -1.061], 0.032);
  return a.mesh(material);
}

function grocery(name: string, material: T.Material) {
  const a = new ToyPaint();
  if (name === 'rubber duck') {
    a.ball(0xf4c130, [0, -0.07, 0], [0.32, 0.23, 0.37]);
    a.ball(0xffd853, [0, 0.16, -0.14], [0.23, 0.23, 0.23]);
    a.ball(0xf47b33, [0, 0.12, -0.34], [0.15, 0.055, 0.12]);
    for (const s of [-1, 1]) {
      a.ball(rubber, [s * 0.16, 0.215, -0.282], [0.035, 0.045, 0.03]);
      a.ball(0xeeb035, [s * 0.236, -0.048, 0.025], [0.095, 0.128, 0.215], [0.2, 0, 0]);
    }
    a.ball(0xffdc57, [0, 0.01, 0.269], [0.14, 0.17, 0.1], [-0.5, 0, 0]);
  } else if (name === 'melon') {
    a.ball(0x588045, [0, 0, 0], [0.34, 0.34, 0.34]);
    for (let i = 0; i < 7; i++) {
      const angle = (i * 2 * Math.PI) / 7;
      const stripe = new T.CatmullRomCurve3(
        Array.from({ length: 8 }, (_, j) => {
          const t = 0.13 + (j * (Math.PI - 0.26)) / 7,
            lon = angle + Math.sin(t * 4) * 0.052;
          return new T.Vector3(
            0.337 * Math.sin(t) * Math.cos(lon),
            0.338 * Math.cos(t),
            0.337 * Math.sin(t) * Math.sin(lon),
          );
        }),
      );
      a.add(new T.TubeGeometry(stripe, 12, 0.016, 5, false), 0x98aa56);
    }
    a.rod(0x725c40, [0, 0.31, 0], [0.035, 0.38, 0], 0.02);
  } else {
    a.ball(0x664686, [0, 0, 0], [0.3, 0.3, 0.3]);
    for (const [x, y] of [
      [-0.07, 0.075],
      [0.06, 0.08],
      [-0.006, -0.04],
    ] as const)
      a.ball(0x221c31, [x, y, -Math.sqrt(0.3 ** 2 - x * x - y * y)], [0.037, 0.037, 0.011]);
    a.ring(0xc0a1cf, [0, -0.11, 0], 0.277, 0.008);
  }
  return a.mesh(material);
}

export class MarketCartVisuals {
  readonly root = new T.Group();
  private material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.64 });
  private mobile: Array<{ mesh: T.Mesh; body: RigidBody }> = [];
  constructor(private cart: MarketCart) {
    const rig = basket(this.material);
    this.mobile.push({ mesh: rig, body: cart.body });
    for (const item of cart.goods)
      this.mobile.push({ mesh: grocery(item.name, this.material), body: item.body });
    this.root.add(...this.mobile.map((m) => m.mesh));
    const a = new ToyPaint(),
      { halfWidth: w, halfLength: l, height: h } = RAMP;
    const pitch = Math.atan2(h, 2 * l);
    for (const s of [-1, 1]) {
      const x = s * (w - 0.1);
      a.rod(shadow, [x, 0.04, l - 0.12], [x, 0.04, -l], 0.065);
      a.rod(shadow, [x, 0.04, -l], [x, h - 0.1, -l], 0.07);
      a.rod(shadow, [x, 0.04, l - 0.12], [x, h - 0.1, -l], 0.065);
      a.rod(shadow, [x, 0.04, -l], [x, h * 0.47, 0], 0.05);
    }
    for (let i = 0; i < 14; i++) {
      const z = l - ((i + 0.5) * 2 * l) / 14;
      a.box(
        i % 3 === 0 ? 0xac784a : 0xc59158,
        [0, ((l - z) * h) / (2 * l) - 0.056, z],
        [w * 2, 0.11, Math.hypot(l * 2, h) / 14 - 0.009],
        [pitch, 0, 0],
      );
    }
    for (const s of [-1, 1])
      for (const z of [-0.83, 0.28]) {
        const y = ((l - z) * h) / (2 * l) + 0.015;
        a.rod(cream, [s * 0.63, y - 0.1, z + 0.29], [0, y + 0.1, z - 0.29], 0.057);
      }
    const ramp = a.mesh(this.material);
    ramp.position.copy(cart.ramp);
    ramp.rotation.y = -CART_YAW;
    this.root.add(ramp);
    const rail = new ToyPaint();
    for (const z of [-0.85, 0.85]) {
      rail.rod(chrome, [0, 0, z], [0, 0.87, z], 0.056);
      rail.ball(red, [0, 0.87, z], [0.07, 0.07, 0.07]);
    }
    rail.rod(red, [0, 0.87, -0.85], [0, 0.87, 0.85], 0.06);
    const corral = rail.mesh(this.material);
    corral.position.set(cart.home.x, cart.home.y, cart.home.z - 1.55);
    corral.rotation.y = Math.PI / 2;
    this.root.add(corral);
  }
  update(physics: PhysicsWorld, alpha: number, camera: T.Vector3): void {
    this.root.visible = this.cart.available;
    if (!this.root.visible) return;
    for (const { mesh, body } of this.mobile) {
      const pose = physics.getInterpolatedTransform(body, alpha);
      mesh.position.copy(pose.translation);
      mesh.quaternion.copy(pose.rotation);
    }
    for (const mesh of this.root.children) mesh.visible = camera.distanceToSquared(mesh.position) < 112 ** 2;
  }
  dispose(): void {
    this.root.traverse((obj) => {
      if (obj instanceof T.Mesh) obj.geometry.dispose();
    });
    this.root.removeFromParent();
    this.material.dispose();
  }
}
