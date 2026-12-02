import * as T from 'three';
import { makeWearableAtlas, WEARABLE_MARKS, type WearableMark } from './WearableParticleAtlas';
import { COSTUME_MARKS, makeCostumeAtlas, type CostumeMark } from './CostumeParticleAtlas';

type Socket = 'head' | 'back' | 'neck';
type Mark = WearableMark | CostumeMark;
const limits: Record<Mark, number> = {
  steam: 6, wind: 6, cinder: 12, fizz: 14, soap: 9, post: 9, glint: 12, pop: 4,
  splat: 4, spritz: 8, strand: 14, gel: 26, wisp: 12, spirit: 7,
};
class Particle {
  owner?: Socket;
  born = 0; life = 0; size = 0; growth = 0; opacity = 1;
  gravity = 0; sway = 0; angle = 0; spin = 0;
  aspect = 1;
  readonly origin = new T.Vector3();
  readonly velocity = new T.Vector3();
  readonly right = new T.Vector3();
  readonly up = new T.Vector3();
  constructor(readonly mark: Mark, readonly firstVertex: number) {}
}

/** Fixed atlas cells keep the textured, depth-tested batch identical in both game renderers. */
export class WearableParticleBatch {
  active = 0;
  private readonly slots: Particle[] = [];
  private readonly rings = new Map<Mark, { start: number; next: number; count: number }>();
  private readonly geometry = new T.BufferGeometry();
  private readonly cameraRight = new T.Vector3();
  private readonly cameraUp = new T.Vector3();
  private readonly facing = new T.Vector3();
  private readonly point = new T.Vector3();
  private readonly across = new T.Vector3();
  private readonly along = new T.Vector3();
  private readonly position: T.BufferAttribute;
  private readonly color: T.BufferAttribute;
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;

  constructor(theme: 'stunts' | 'costumes' = 'stunts') {
    const uv: number[] = [], index: number[] = [];
    const marks=theme==='costumes' ? COSTUME_MARKS : WEARABLE_MARKS;
    marks.forEach((mark, tile) => {
      this.rings.set(mark, { start: this.slots.length, next: 0, count: limits[mark] });
      const left = (tile % 4) / 4, top = 1 - Math.floor(tile / 4) / 2;
      for (let i = 0; i < limits[mark]; i++) {
        const j = this.slots.length * 4;
        uv.push(left, top - .5, left + .25, top - .5, left + .25, top, left, top);
        index.push(j, j+1, j+2, j, j+2, j+3);
        this.slots.push(new Particle(mark, j));
      }
    });
    const vertices = this.slots.length * 4;
    this.position = new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(T.DynamicDrawUsage);
    this.color = new T.BufferAttribute(new Float32Array(vertices * 4).fill(1), 4).setUsage(T.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('color', this.color);
    this.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    this.geometry.setIndex(index);
    this.geometry.boundingSphere = new T.Sphere();
    const material = new T.MeshBasicMaterial({ map: theme==='costumes' ? makeCostumeAtlas() : makeWearableAtlas(), vertexColors: true,
      transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, toneMapped: false });
    this.mesh = new T.Mesh(this.geometry, material);
    this.mesh.name = theme==='costumes' ? 'costume-droplets-and-wisps' : 'wearable-particles';
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
  }

  emit(mark: Mark, owner: Socket, time: number, size: number, life: number): Particle {
    const ring = this.rings.get(mark)!;
    const p = this.slots[ring.start + ring.next]!;
    ring.next = (ring.next + 1) % ring.count;
    if (!p.owner) this.active++;
    p.owner = owner; p.born = time; p.size = size; p.life = life;
    p.angle = p.spin = p.gravity = p.sway = p.growth = 0;
    p.opacity = p.aspect = 1; p.velocity.set(0, 0, 0);
    return p;
  }

  private hide(p: Particle): void {
    p.owner = undefined;
    this.active--;
    // Collapse the quad. The complete fixed index is also usable by the software geometry cache.
    for (let i = p.firstVertex; i < p.firstVertex + 4; i++) this.position.setXYZ(i, 0, 0, 0);
    this.position.needsUpdate = true;
  }

  clear(owner?: Socket): void {
    for (const p of this.slots) if (p.owner && (!owner || owner === p.owner)) this.hide(p);
    if (!this.active) this.mesh.visible = false;
  }

  private sample(p: Particle, age: number): T.Vector3 {
    const drift = Math.sin(age * 6 + p.angle) - Math.sin(p.angle);
    this.point.copy(p.origin).addScaledVector(p.velocity, age);
    this.point.x += p.sway * drift;
    this.point.z += p.sway * (Math.cos(age * 4 + p.angle) - Math.cos(p.angle)) * .65;
    this.point.y += .5 * p.gravity * age * age;
    return this.point;
  }

  draw(time: number, camera: T.Vector3, anchor: T.Vector3): void {
    this.mesh.position.copy(anchor);
    this.facing.subVectors(camera, anchor).normalize();
    this.cameraRight.set(this.facing.z, 0, -this.facing.x);
    if (this.cameraRight.lengthSq() < .0001) this.cameraRight.set(1, 0, 0);
    this.cameraRight.normalize();
    this.cameraUp.crossVectors(this.facing, this.cameraRight).normalize();
    let extent = 0;
    for (const p of this.slots) {
      if (!p.owner) continue;
      const age = time - p.born;
      if (age >= p.life) {
        if (p.mark === 'soap' && age < p.life + .15) {
          const ring = this.emit('pop', p.owner, p.born + p.life, p.size * (1 + p.growth), .17);
          ring.origin.copy(this.sample(p, p.life)); ring.velocity.copy(p.velocity).multiplyScalar(.28);
          ring.angle = p.angle; ring.growth = .52;
        }
        this.hide(p); continue;
      }
      const t = Math.max(0, age / p.life);
      const center = this.sample(p, age).sub(anchor);
      const size = p.size * (1 + p.growth * t);
      const alpha = p.opacity * Math.min(1, .35 + t * 8) *
        (p.mark === 'soap' ? 1 : Math.min(1, (1-t) * 3.8));
      let angle = p.angle + p.spin * age;
      if (p.mark === 'strand' || p.mark === 'gel') {
        angle += Math.atan2(-p.velocity.dot(this.cameraRight),
          p.velocity.dot(this.cameraUp) + p.gravity * age * this.cameraUp.y);
      }
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const onPlane = p.mark === 'wind' || p.mark === 'splat';
      const right = onPlane ? p.right : this.cameraRight;
      const up = onPlane ? p.up : this.cameraUp;
      const width = p.mark === 'post' ? .4 + .6 * Math.abs(Math.cos(age * 4 + p.angle)) : p.aspect;
      this.across.copy(right).multiplyScalar(cos).addScaledVector(up, sin).multiplyScalar(.5 * size * width);
      this.along.copy(up).multiplyScalar(cos).addScaledVector(right, -sin).multiplyScalar(.5 * size);
      for (let corner = 0; corner < 4; corner++) {
        const x = corner === 1 || corner === 2 ? 1 : -1, y = corner >= 2 ? 1 : -1;
        this.position.setXYZ(p.firstVertex + corner, center.x + x*this.across.x + y*this.along.x,
          center.y + x*this.across.y + y*this.along.y, center.z + x*this.across.z + y*this.along.z);
        this.color.setW(p.firstVertex + corner, alpha);
      }
      extent = Math.max(extent, center.length() + size);
    }
    this.mesh.visible = extent > 0;
    if (this.mesh.visible) {
      this.geometry.boundingSphere!.radius = extent;
      this.position.needsUpdate = this.color.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose(); this.mesh.material.map?.dispose(); this.mesh.material.dispose();
  }
}
