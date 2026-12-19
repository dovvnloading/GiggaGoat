import * as THREE from 'three';
import { seededRandom, type Vec3Like } from './dustMath';
import {
  RESPAWN_POOF_SECONDS, RESPAWN_SMOKE_COUNT, RESPAWN_SPARKLE_COUNT,
  makeRespawnPoofBurst, sampleRespawnFlash, sampleRespawnSmoke, sampleRespawnSparkle, sampleRespawnStreak,
  type RespawnPoofBurst, type RespawnPoofKind,
} from './respawnPoofMath';

export interface RespawnPoofOptions {
  /** Maximum simultaneous poofs. A full pool replaces its oldest. One respawn uses two. */
  capacity?: number;
  /** Fixed seed makes repeated lab runs and screenshots comparable. */
  seed?: number;
}

interface PoofSlot {
  readonly smoke: THREE.Sprite[];
  readonly sparkles: THREE.Sprite[];
  readonly streak: THREE.Sprite;
  readonly flash: THREE.Sprite;
  burst: RespawnPoofBurst | null;
  age: number;
}

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
const smoothstep = (a: number, b: number, n: number): number => {
  const t = clamp01((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function dataTexture(bytes: Uint8Array, width: number, height: number, name: string): THREE.DataTexture {
  const texture = new THREE.DataTexture(bytes, width, height, THREE.RGBAFormat);
  texture.name = name;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** A full round lobe of lilac smoke: pale lavender on top, deep violet underneath. */
function makeSmokeTexture(): THREE.DataTexture {
  const side = 96, bytes = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const u = (x + .5) * 2 / side - 1, v = (y + .5) * 2 / side - 1;
      const radius = Math.hypot(u, v * .98);
      const edge = 1 - smoothstep(.62, 1.01, radius);
      const top = clamp01(.52 + v * .4 - u * .16);
      const sheen = Math.exp(-((u + .26) ** 2 / .22 + (v - .34) ** 2 / .24));
      const light = clamp01(top * .8 + sheen * .34);
      const i = (y * side + x) * 4;
      bytes[i] = Math.round(134 + 114 * light);
      bytes[i + 1] = Math.round(102 + 138 * light);
      bytes[i + 2] = Math.round(198 + 57 * light);
      bytes[i + 3] = Math.round(255 * edge * .95);
    }
  }
  return dataTexture(bytes, side, side, 'respawn lilac smoke lobe');
}

/** A four-point gold sparkle with a white-hot centre and a warm orange rim. */
function makeSparkleTexture(): THREE.DataTexture {
  const side = 96, bytes = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const u = (x + .5) * 2 / side - 1, v = (y + .5) * 2 / side - 1;
      const radius = Math.hypot(u, v), angle = Math.atan2(v, u);
      const outline = .17 + .78 * Math.pow(Math.abs(Math.cos(2 * angle)), 9);
      const inside = smoothstep(-.03, .03, outline - radius);
      const glow = Math.exp(-((radius / .34) ** 2)) * .45;
      const core = 1 - smoothstep(.04, .3, radius);
      const i = (y * side + x) * 4;
      bytes[i] = 255;
      bytes[i + 1] = Math.round(196 + 59 * core);
      bytes[i + 2] = Math.round(72 + 170 * core);
      bytes[i + 3] = Math.round(255 * clamp01(inside + glow));
    }
  }
  return dataTexture(bytes, side, side, 'respawn gold sparkle');
}

/** The zip streak: a white core in a gold sheath with a violet fringe, tapered at both ends. */
function makeStreakTexture(): THREE.DataTexture {
  const width = 32, height = 128, bytes = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = Math.abs((x + .5) * 2 / width - 1), v = (y + .5) / height;
      const taper = Math.sin(Math.PI * v) ** .6;
      const across = u / Math.max(.05, taper);
      const body = Math.exp(-((across / .42) ** 2));
      const core = Math.exp(-((across / .16) ** 2));
      const i = (y * width + x) * 4;
      bytes[i] = Math.round(196 + 59 * clamp01(body * 1.4));
      bytes[i + 1] = Math.round(150 + 78 * body + 27 * core);
      bytes[i + 2] = Math.round(255 - 150 * body + 150 * core);
      bytes[i + 3] = Math.round(255 * clamp01(body * 1.15) * smoothstep(0, .06, taper));
    }
  }
  return dataTexture(bytes, width, height, 'respawn zip streak');
}

/** A soft round glow, cream at the centre and gold at the edge. */
function makeFlashTexture(): THREE.DataTexture {
  const side = 64, bytes = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const radius = Math.hypot((x + .5) * 2 / side - 1, (y + .5) * 2 / side - 1);
      const core = Math.exp(-((radius / .3) ** 2));
      const i = (y * side + x) * 4;
      bytes[i] = 255;
      bytes[i + 1] = Math.round(214 + 38 * core);
      bytes[i + 2] = Math.round(120 + 120 * core);
      bytes[i + 3] = Math.round(255 * Math.exp(-((radius / .52) ** 2)) * (1 - smoothstep(.8, 1, radius)));
    }
  }
  return dataTexture(bytes, side, side, 'respawn gold flash');
}

/**
 * Reusable Three.js RESPAWN POOF effect.
 *
 *   const poof = new RespawnPoof();
 *   scene.add(poof.group);
 *   poof.emit(whereTheGoatWas, goatSize, 'vanish');
 *   poof.emit(whereTheGoatLands, goatSize, 'arrive');
 *   poof.update(dt);     // each render frame
 *   poof.dispose();      // on scene teardown
 *
 * Positions are ground points with +Y up. No renderer, scene, tick or physics is owned,
 * and every sprite, material and texture is allocated once, up front.
 */
export class RespawnPoof {
  readonly group = new THREE.Group();
  private readonly smokeTexture = makeSmokeTexture();
  private readonly sparkleTexture = makeSparkleTexture();
  private readonly streakTexture = makeStreakTexture();
  private readonly flashTexture = makeFlashTexture();
  private readonly slots: PoofSlot[] = [];
  private readonly random: () => number;
  private nextSlot = 0;
  private disposed = false;

  constructor(options: RespawnPoofOptions = {}) {
    const capacity = options.capacity ?? 4;
    if (!Number.isInteger(capacity) || capacity <= 0 || capacity > 32) {
      throw new RangeError('Respawn poof capacity must be an integer in 1..32');
    }
    this.random = seededRandom(options.seed);
    this.group.name = 'respawn poofs';
    const sprite = (map: THREE.Texture, name: string, order: number, glow = false): THREE.Sprite => {
      const made = new THREE.Sprite(new THREE.SpriteMaterial({
        map, color: 0xffffff, transparent: true, opacity: 0, depthTest: true, depthWrite: false, toneMapped: false,
        blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
      made.name = name;
      made.visible = false;
      made.renderOrder = order;
      this.group.add(made);
      return made;
    };
    for (let i = 0; i < capacity; i++) {
      this.slots.push({
        smoke: Array.from({ length: RESPAWN_SMOKE_COUNT }, (_, n) => sprite(this.smokeTexture, `respawn smoke ${i}.${n}`, 4)),
        sparkles: Array.from({ length: RESPAWN_SPARKLE_COUNT }, (_, n) => sprite(this.sparkleTexture, `respawn sparkle ${i}.${n}`, 6)),
        streak: sprite(this.streakTexture, 'respawn streak ' + i, 5),
        flash: sprite(this.flashTexture, 'respawn flash ' + i, 5, true),
        burst: null, age: 0,
      });
    }
  }

  /** Start one poof on the ground at `position`, sized to the goat. */
  emit(position: Vec3Like, size = 1, kind: RespawnPoofKind = 'arrive'): void {
    if (this.disposed) throw new Error('RespawnPoof is disposed');
    const burst = makeRespawnPoofBurst(position, size, kind, this.random);
    const slot = this.slots[this.nextSlot]!;
    this.nextSlot = (this.nextSlot + 1) % this.slots.length;
    slot.burst = burst;
    slot.age = 0;
    burst.smoke.forEach((lobe, i) => {
      // Shade each lobe between deep violet and pale lavender so the cloud has depth.
      const light = .74 + .26 * lobe.tint;
      slot.smoke[i]!.material.color.setRGB(light, light * (.94 + .06 * lobe.tint), 1);
    });
    this.paint(slot);
  }

  /** Advance every live poof. Sampling depends on age alone, never on how frames split. */
  update(dt: number): void {
    if (this.disposed) throw new Error('RespawnPoof is disposed');
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Respawn poof dt must be non-negative and finite');
    for (const slot of this.slots) {
      if (!slot.burst) continue;
      slot.age += dt;
      this.paint(slot);
    }
  }

  private paint(slot: PoofSlot): void {
    const burst = slot.burst;
    if (!burst) return;
    if (slot.age >= RESPAWN_POOF_SECONDS) { this.hide(slot); return; }
    const place = (sprite: THREE.Sprite, frame: ReturnType<typeof sampleRespawnSmoke>): void => {
      if (!frame || frame.opacity <= .002) { sprite.visible = false; return; }
      sprite.position.set(frame.position.x, frame.position.y, frame.position.z);
      sprite.scale.set(frame.diameter, frame.diameter, 1);
      sprite.material.opacity = frame.opacity;
      sprite.material.rotation = frame.rotation;
      sprite.visible = true;
    };
    slot.smoke.forEach((sprite, i) => place(sprite, sampleRespawnSmoke(burst, i, slot.age)));
    slot.sparkles.forEach((sprite, i) => place(sprite, sampleRespawnSparkle(burst, i, slot.age)));
    place(slot.flash, sampleRespawnFlash(burst, slot.age));
    const streak = sampleRespawnStreak(burst, slot.age);
    if (!streak || streak.opacity <= .002) slot.streak.visible = false;
    else {
      slot.streak.position.set(streak.position.x, streak.position.y, streak.position.z);
      slot.streak.scale.set(streak.width, streak.height, 1);
      slot.streak.material.opacity = streak.opacity;
      slot.streak.visible = true;
    }
  }

  private hide(slot: PoofSlot): void {
    slot.burst = null;
    slot.age = 0;
    for (const sprite of [...slot.smoke, ...slot.sparkles, slot.streak, slot.flash]) sprite.visible = false;
  }

  /** Number of poofs still playing, never above capacity. */
  get activeCount(): number { return this.slots.reduce((count, slot) => count + Number(!!slot.burst), 0); }

  /** Reuse the pool without disposing GPU objects (e.g. reset a lab preview). */
  clear(): void {
    if (this.disposed) return;
    for (const slot of this.slots) this.hide(slot);
  }

  /** Idempotent; does not dispose a caller-owned renderer, scene or camera. */
  dispose(): void {
    if (this.disposed) return;
    this.clear();
    for (const slot of this.slots) {
      for (const sprite of [...slot.smoke, ...slot.sparkles, slot.streak, slot.flash]) {
        sprite.material.dispose();
        sprite.removeFromParent();
      }
    }
    for (const texture of [this.smokeTexture, this.sparkleTexture, this.streakTexture, this.flashTexture]) texture.dispose();
    this.group.removeFromParent();
    this.disposed = true;
  }
}

/** Named convenience factory for callers that prefer functions to constructors. */
export const createRespawnPoof = (options?: RespawnPoofOptions): RespawnPoof => new RespawnPoof(options);
