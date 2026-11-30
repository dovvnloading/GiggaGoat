import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { IslandData, Vec3 } from '../world';
import type { IslandExploration } from './IslandExploration';

/** One vertex-coloured casting, shared by every field-guide statuette. */
function goatStatuette(): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = [];
  const gold = 0xffcc53, light = 0xffe6a0, bronze = 0xb36926, enamel = 0x187b7c;
  function piece(shape: THREE.BufferGeometry, colour: number, x: number, y: number, z: number,
    sx = 1, sy = 1, sz = 1, tilt = 0): void {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (geometry !== shape) shape.dispose();
    geometry.scale(sx, sy, sz).rotateZ(tilt).translate(x, y, z);
    const tint = new THREE.Color(colour);
    const count = geometry.getAttribute('position').count;
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) tint.toArray(colours, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    pieces.push(geometry);
  }
  piece(new THREE.CylinderGeometry(.43, .36, .10, 10), bronze, 0, -.39, 0);
  piece(new THREE.CylinderGeometry(.39, .43, .08, 10), enamel, 0, -.31, 0);
  for (const x of [-.22, .20]) for (const z of [-.12, .12]) {
    piece(new THREE.CylinderGeometry(.075, .052, .34, 5), gold, x, -.10, z);
  }
  piece(new THREE.IcosahedronGeometry(1, 0), gold, -.03, .13, 0, .45, .24, .24);
  piece(new THREE.IcosahedronGeometry(1, 0), light, .27, .32, 0, .16, .25, .17, .25);
  piece(new THREE.DodecahedronGeometry(1), gold, .39, .46, 0, .19, .15, .14, -.23);
  piece(new THREE.ConeGeometry(.09, .16, 5), bronze, .42, .30, 0, 1, 1, 1, Math.PI);
  piece(new THREE.ConeGeometry(.10, .2, 5), light, -.37, .26, 0, 1, 1, 1, .6);
  for (const z of [-.13, .13]) {
    piece(new THREE.TorusGeometry(.12, .038, 5, 9, Math.PI * 1.55), light, .28, .56, z);
  }
  const result = mergeGeometries(pieces)!;
  for (const geometry of pieces) geometry.dispose();
  return result;
}

export class RelicDisplay {
  readonly root = new THREE.Group();
  private readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly beacon = new THREE.Mesh(new THREE.RingGeometry(.19, .32, 4),
    new THREE.MeshBasicMaterial({ color: 0xffdf78, side: THREE.DoubleSide, toneMapped: false }));
  private readonly transform = new THREE.Object3D();
  private readonly authored = new Map<string, THREE.Object3D[]>();

  constructor(private readonly island: IslandData, world: THREE.Object3D) {
    world.traverse(object => {
      const id = object.userData.collectibleId;
      if (typeof id !== 'string') return;
      const parts = this.authored.get(id) ?? [];
      parts.push(object);
      this.authored.set(id, parts);
    });
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .46, metalness: .16 });
    this.mesh = new THREE.InstancedMesh(goatStatuette(), material, island.relics.length);
    this.mesh.name = 'Goat relics';
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.beacon.name = 'Field guide waypoint';
    this.beacon.visible = false;
    this.root.add(this.mesh, this.beacon);
  }

  update(guide: IslandExploration, origin: Vec3, time: number, exploring: boolean, range: number): void {
    let count = 0;
    const distance = Math.min(85, range);
    for (const [index, relic] of this.island.relics.entries()) {
      const visible = exploring && !guide.collected.has(relic.id);
      const parts = this.authored.get(relic.id);
      if (parts) {
        for (const part of parts) part.visible = visible;
        continue;
      }
      const { x, y, z } = relic.position;
      if (!visible || (x - origin.x) ** 2 + (z - origin.z) ** 2 > distance ** 2) continue;
      const phase = time * 1.8 + index * 2.4;
      this.transform.position.set(x, y + Math.sin(phase) * .09, z);
      this.transform.rotation.y = time * .85 + index;
      this.transform.updateMatrix();
      this.mesh.setMatrixAt(count++, this.transform.matrix);
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (count) this.mesh.instanceMatrix.needsUpdate = true;

    const target = exploring ? guide.destination?.position : undefined;
    const metres = target ? Math.hypot(target.x - origin.x, target.z - origin.z) : Infinity;
    this.beacon.visible = metres < Math.min(140, range);
    if (target && this.beacon.visible) {
      const size = Math.max(1, metres / 21);
      this.beacon.scale.set(size, size * 1.35, size);
      this.beacon.position.set(target.x, target.y + 1.55 + size * .4 + .09 * Math.sin(3 * time), target.z);
      this.beacon.rotation.y = Math.atan2(origin.x - target.x, origin.z - target.z);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
    this.beacon.geometry.dispose();
    this.beacon.material.dispose();
  }
}
