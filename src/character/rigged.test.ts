import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { forward } from '../physics/math';
import { GOAT_SIZES } from '../physics/GoatRagdoll';
import { collisionGroups, GoatRagdoll, PhysicsWorld, RAPIER } from '../physics';
import { climbStep } from '../physics/climb-gait';
import { Game } from '../core/Game';
import { heightAt } from '../world';
import { GoatCharacter } from './GoatCharacter';
import { LegacyGoatCharacter } from './LegacyGoatCharacter';
import {
  GOAT_CLIPS, GOAT_GLB_FILES, GOAT_VARIANTS, clipForAction,
  locomotionBlend, selectGoatVariant, type GoatVariant,
} from './rigged';

async function attachCheckedInRig(art: GoatCharacter): Promise<void> {
  const bytes = readFileSync(resolve(process.cwd(), 'public/assets/characters/goat',
    GOAT_GLB_FILES[art.variant]));
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  (art as unknown as { attachRig(gltf: GLTF): void }).attachRig(gltf);
}

it.each(GOAT_VARIANTS)('keeps the pack and collar on the moving %s skin before the next render', async variant => {
  vi.stubGlobal('self',globalThis);
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  const art=new GoatCharacter(undefined,{variant});
  try{
    await attachCheckedInRig(art);
    const skin=art.root.getObjectByProperty('isSkinnedMesh',true) as THREE.SkinnedMesh;
    const pack=new THREE.Group(), badge=new THREE.Group();
    badge.name='backstage-rosette';badge.scale.setScalar(.85);
    art.mounts.back.add(pack);art.mounts.neck.add(badge);
    const [dorsal,pin]={hero:[6668,6436],bandana:[10457,5509],bell:[3061,3091]}[variant] as [number,number];
    art.setPreview('sprint');
    for(const time of [.13,.35,.59]){
      art.seek(time);
      art.root.position.set(13*time,2,-5*time);
      art.root.rotation.y=.7+time;
      art.root.updateWorldMatrix(true,false);
      art.fitWearables(pack,badge);
      const contact=pack.position.clone().add(new THREE.Vector3(0,-.026,.145).applyQuaternion(pack.quaternion));
      expect(art.mounts.back.localToWorld(contact).distanceTo(skin.localToWorld(skin.getVertexPosition(dorsal,new THREE.Vector3())))).toBeLessThan(.0001);
      const tack=badge.localToWorld(new THREE.Vector3(0,-.075,-.145));
      expect(tack.distanceTo(skin.localToWorld(skin.getVertexPosition(pin,new THREE.Vector3())))).toBeLessThan(.0001);
      expect(pack.quaternion.length()).toBeCloseTo(1,5);
      expect(badge.quaternion.length()).toBeCloseTo(1,5);
    }
  }finally{art.dispose();vi.unstubAllGlobals();}
});

it.each(GOAT_SIZES)('articulates the rendered feet through a complete jump at size %s', async size => {
  const world = await PhysicsWorld.create();
  world.createGround();
  const goat = new GoatRagdoll(world, { size });
  const art = GOAT_VARIANTS.map(variant => new GoatCharacter(goat, { variant }));
  try {
    vi.stubGlobal('self', globalThis);
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
    const fits = await Promise.all(art.map(async character => {
      await attachCheckedInRig(character);
      const model = character.root.getObjectByName('rigged goat | ' + character.variant)!;
      const skin = model.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh;
      const positions = skin.geometry.getAttribute('position');
      const feet = [[], [], [], []] as number[][];
      for (let i = 0; i < positions.count; i++) {
        if (positions.getY(i) < .022 && Math.abs(positions.getZ(i)) > .12 && Math.abs(positions.getX(i)) > .08)
          feet[Number(positions.getX(i) > 0) + 2 * Number(positions.getZ(i) > 0)]!.push(i);
      }
      const point = new THREE.Vector3();
      const soles = () => feet.map(vertices => {
        const centre = new THREE.Vector3();
        for (const index of vertices) centre.add(skin.getVertexPosition(index, point).applyMatrix4(skin.matrixWorld));
        return centre.divideScalar(vertices.length);
      });
      const heights = () => soles().map(p => model.worldToLocal(p).y);
      return { character, heights, soles, apex: [] as number[], reached: [] as number[] };
    }));
    for (let i = 0; i < 90; i++) world.step(1 / 60);
    goat.locomotion.requestJump();
    let airborne = false;
    for (let i = 0; i < 240; i++) {
      world.step(1 / 60);
      const vy = goat.torso.linvel().y / Math.sqrt(size);
      for (const fit of fits) {
        fit.character.update(1 / 60, 1);
        fit.character.root.updateMatrixWorld(true);
        if (!goat.locomotion.grounded && Math.abs(vy) < .24 && !fit.apex.length) fit.apex = fit.heights();
        if (!goat.locomotion.grounded && vy < -.3 && fit.apex.length) fit.reached = fit.heights();
      }
      if (goat.locomotion.grounded && airborne) break;
      airborne ||= !goat.locomotion.grounded;
    }
    expect(goat.locomotion.grounded).toBe(true);
    for (const fit of fits) {
      expect(fit.apex.length).toBe(4);
      expect(fit.reached.length).toBe(4);
      for (const [i, y] of fit.apex.entries()) {
        expect(y, fit.character.variant + ' tucked hoof ' + i).toBeGreaterThan(.27);
        expect(y - fit.reached[i]!, 'descent reach ' + i).toBeGreaterThan(.12);
      }
    }
    for (const sprint of [false, true]) {
      goat.locomotion.setInput({ z: 1, cameraYaw: 0, sprint });
      const contacts = fits.map(() => [0, 0, 0, 0]);
      const previous = fits.map(fit => fit.soles());
      for (let i = 0; i < 96; i++) {
        world.step(1 / 60);
        for (const [j, fit] of fits.entries()) {
          fit.character.update(1 / 60, 1);
          fit.character.root.updateMatrixWorld(true);
          const feet = fit.soles();
          for (const [k, foot] of feet.entries()) {
            if (i > 20 && Math.abs(foot.y) < .07 * size &&
                foot.distanceTo(previous[j]![k]!) < .018 * size) contacts[j]![k]!++;
          }
          previous[j] = feet;
        }
      }
      for (const [j, counts] of contacts.entries())
        expect(Math.min(...counts), fits[j]!.character.variant + ' planted ' + (sprint ? 'gallop' : 'walk') + ' ' + counts)
          .toBeGreaterThan(4);
    }
    // Accelerate from rest, then turn through two right angles. Check the
    // rendered soles, including the first frames before full running speed.
    goat.locomotion.setInput({ x: 0, z: 0, sprint: false, cameraYaw: 0 });
    for (let i = 0; i < 90; i++) {
      world.step(1 / 60);
      for (const fit of fits) fit.character.update(1 / 60, 1);
    }
    const lowest = fits.map(() => Infinity);
    const steps = fits.map(() => [] as number[]);
    const previous = fits.map(fit => fit.soles());
    const anchors = fits.map(() => Array.from({ length: 4 }, () => new THREE.Vector3(NaN, NaN, NaN)));
    for (const [x, z] of [[0, 1], [-1, 0], [0, -1]] as const) {
      goat.locomotion.setInput({ x, z, sprint: true, cameraYaw: 0 });
      for (let tick = 0; tick < 40; tick++) {
        world.step(1 / 60);
        for (const [j, fit] of fits.entries()) {
          fit.character.update(1 / 60, 1);
          fit.character.root.updateMatrixWorld(true);
          if (goat.locomotion.grounded && goat.pose === 'gallop') {
            const { rig } = fit.character as unknown as {
              rig: { legs: { legs: { planted: boolean; foothold: THREE.Vector3 }[] } };
            };
            for (const [k, foot] of fit.soles().entries()) {
              lowest[j] = Math.min(lowest[j]!, foot.y / size);
              const leg = rig.legs.legs[k]!, anchor = anchors[j]![k]!;
              if (leg.planted && anchor.equals(leg.foothold)) {
                steps[j]!.push(foot.distanceTo(previous[j]![k]!) / size);
              }
              if (leg.planted) anchor.copy(leg.foothold);
              else anchor.set(NaN, NaN, NaN);
              previous[j]![k]!.copy(foot);
            }
          } else {
            for (const anchor of anchors[j]!) anchor.set(NaN, NaN, NaN);
          }
        }
      }
    }
    for (const [j, fit] of fits.entries()) {
      expect(Number.isFinite(lowest[j])).toBe(true);
      expect(lowest[j], fit.character.variant + ' turning clearance').toBeGreaterThan(-.018);
      const drift = steps[j]!.sort((a, b) => a - b);
      expect(drift.length).toBeGreaterThan(40);
      expect(drift[Math.floor(drift.length * .95)], fit.character.variant + ' stance drift').toBeLessThan(.025);
    }
  } finally {
    for (const c of art) c.dispose();
    world.dispose();
    vi.unstubAllGlobals();
  }
});

describe('GLB variant selection', () => {
  it('reserves the hero for the player, with an explicit override when requested', () => {
    expect(selectGoatVariant()).toBe('hero');
    expect(selectGoatVariant({ id: 'player' })).toBe('hero');
    expect(selectGoatVariant('player', { seed: 'level-12' })).toBe('hero');
    expect(selectGoatVariant('player', { variant: 'bell' })).toBe('bell');
    expect(selectGoatVariant(undefined, { variant: 'bandana' })).toBe('bandana');
    expect(() => selectGoatVariant(null, { variant: 'bad' as never })).toThrow(RangeError);
    expect(GOAT_VARIANTS).toEqual(['hero', 'bandana', 'bell']);
    expect(Object.values(GOAT_GLB_FILES)).toEqual([
      'goat_hero.glb', 'goat_alt_bandana.glb', 'goat_alt_bell.glb',
    ]);
  });

  it('uses a deterministic, varied hash for bots or a supplied seed', () => {
    for (const id of ['bot-1', 'bot-9', 'any-bot']) {
      const selected = selectGoatVariant(id);
      expect(GOAT_VARIANTS).toContain(selected);
      expect(selectGoatVariant({ id })).toBe(selected);
      expect(selectGoatVariant(id)).toBe(selected);
    }
    const options = { seed: 'seeded-island' };
    expect(selectGoatVariant('bot-42', options))
      .toBe(selectGoatVariant('bot-12', options));
    const variants = new Set(Array.from({ length: 90 }, (_, n) =>
      selectGoatVariant('bot-' + n)));
    expect(variants.size).toBe(3);
  });
});

describe('physics speed to rig locomotion', () => {
  it('keeps the same walk up to full ground speed and crossfades into a genuine gallop', () => {
    expect(locomotionBlend(0, false)).toEqual({ Idle: 1, Walk: 0, Run: 0 });
    expect(locomotionBlend(.6, false)).toEqual({ Idle: .5, Walk: .5, Run: 0 });
    expect(locomotionBlend(4.4, false)).toEqual({ Idle: 0, Walk: 1, Run: 0 });
    expect(locomotionBlend(4.4, true)).toEqual({ Idle: 0, Walk: 1, Run: 0 });
    expect(locomotionBlend(5.45, true).Run).toBeCloseTo(.5, 8);
    expect(locomotionBlend(7.6, true)).toEqual({ Idle: 0, Walk: 0, Run: 1 });
    expect(locomotionBlend(7.6, false).Run).toBe(0);
    for (const speed of [0, .2, 1, 1.2, 1.8, 4.4, 5.45, 6.5, 12, -3, NaN]) {
      for (const galloping of [false, true]) {
        const weights = Object.values(locomotionBlend(speed, galloping));
        expect(weights.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 8);
        for (const weight of weights) expect(weight).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('animation clip routing and compatible fallback', () => {
  it('routes public action aliases to all six clip names', () => {
    expect(GOAT_CLIPS).toEqual(['Idle', 'Walk', 'Run', 'Jump', 'Headbutt', 'Bleat']);
    expect(clipForAction('stand')).toBe('Idle');
    expect(clipForAction('sprint')).toBe('Run');
    expect(clipForAction('jump')).toBe('Jump');
    expect(clipForAction('jump-flip')).toBe('Jump');
    expect(clipForAction('headbutt')).toBe('Headbutt');
    expect(clipForAction('bleat')).toBe('Bleat');
    expect(clipForAction('flop')).toBe('Idle');
    expect(clipForAction('tongue-grab')).toBe('Idle');
  });

  it('preserves a live seven-part legacy goat and its mount API without a browser', () => {
    const art = new GoatCharacter(undefined, { variant: 'bell' });
    try {
      expect(art.variant).toBe('bell');
      expect(art.isReady).toBe(false);
      expect(art.root.children).toHaveLength(7);
      expect(art.root.getObjectByName('ragdoll torso')).toBeDefined();
      expect(art.mounts.head.parent).toBeDefined();
      expect(art.mountWorldPosition('head').y)
        .toBeGreaterThan(art.mountWorldPosition('back').y);
      art.setPreviewClip('Walk', 'KID');
      expect(art.tier).toBe('KID');
      expect(art.update(1 / 30).bodyBob).toBeGreaterThanOrEqual(0);
      art.play('jump', .4);
      art.update(.01);
      expect(art.action).toBe('jump-flip');
      expect(() => art.play('not-an-action' as never)).toThrow(RangeError);
      expect(() => art.setPreviewClip('Bad' as never)).toThrow(RangeError);
      expect(() => art.update(-1)).toThrow(RangeError);
      art.bind(null);
      expect(art.physics).toBeNull();
    } finally {
      art.dispose();
    }
    expect(art.root.parent).toBeNull();
    expect(() => art.update(.02)).toThrow('disposed');
    expect(LegacyGoatCharacter).toBeDefined();
  });
});

describe('checked-in GLB animation contract', () => {
  it.each(GOAT_VARIANTS)('%s contains a skin and all six named baked clips', variant => {
    // GLB 2.0 stores JSON in the first chunk. This checks the actual public
    // assets without WebGL, a browser, or duplicating the binary in this lane.
    const file = resolve(process.cwd(), 'public/assets/characters/goat',
      GOAT_GLB_FILES[variant]);
    const bytes = readFileSync(file);
    expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
    expect(bytes.readUInt32LE(4)).toBe(2);
    expect(bytes.readUInt32LE(8)).toBe(bytes.byteLength);
    expect(bytes.toString('ascii', 16, 20)).toBe('JSON');
    const length = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + length)) as {
      nodes?: unknown[];
      skins?: { joints?: number[] }[];
      animations?: { name?: string }[];
    };
    expect(gltf.nodes?.length).toBeGreaterThan(0);
    expect(gltf.skins?.some(skin => (skin.joints?.length ?? 0) > 0)).toBe(true);
    expect(new Set(gltf.animations?.map(animation => animation.name)))
      .toEqual(new Set(GOAT_CLIPS));
  });
});

const FACING_BONES: Record<GoatVariant, { muzzle: string; tail: string }> = {
  hero: { muzzle: 'joint_39', tail: 'joint_03' },
  bandana: { muzzle: 'jaw', tail: 'tail4' },
  bell: { muzzle: 'head_13', tail: 'tail4' },
};

it.each(GOAT_SIZES)('plants alternating skinned hooves on a real wall at size %s, then releases', async size => {
  const world = await PhysicsWorld.create();
  world.createGround();
  const faceZ = -2.2 * size;
  world.raw.createCollider(RAPIER.ColliderDesc.cuboid(4 * size, 8 * size, .2 * size)
    .setTranslation(0, 7.9 * size, faceZ - .2 * size)
    .setCollisionGroups(collisionGroups('terrain')));
  const goat = new GoatRagdoll(world, { size });
  const characters = GOAT_VARIANTS.map(variant => new GoatCharacter(goat, { variant }));
  try {
    vi.stubGlobal('self', globalThis);
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
    const rigs = await Promise.all(characters.map(async character => {
      await attachCheckedInRig(character);
      let skin: THREE.SkinnedMesh | undefined;
      character.root.traverse(node => { if (node instanceof THREE.SkinnedMesh) skin = node; });
      if (!skin) throw new Error('Missing skinned goat');
      const positions = skin.geometry.getAttribute('position');
      const feet: number[][] = [[], [], [], []];
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i), z = positions.getZ(i);
        if (positions.getY(i) < .022 && Math.abs(x) > .08 && Math.abs(z) > .12) {
          feet[Number(x > 0) + 2 * Number(z > 0)]!.push(i);
        }
      }
      return { character, skin, feet, planted: [0, 0, 0, 0], lifted: [0, 0, 0, 0],
        held: [0, 0, 0, 0], previous: [NaN, NaN, NaN, NaN] };
    }));
    for (let i = 0; i < 60; i++) world.step(1 / 60);
    goat.locomotion.setInput({ z: 1, cameraYaw: 0 });
    const vertex = new THREE.Vector3(), sole = new THREE.Vector3();
    // A full stride is proportional to size, while climb speed scales with its square root.
    for (let tick = 0; tick < 160 * Math.max(1, Math.sqrt(size)); tick++) {
      world.step(1 / 60);
      const torso = goat.torso.translation();
      for (const rig of rigs) {
        rig.character.update(1 / 60, 1);
        if (!goat.locomotion.isClinging || torso.y < 2.1 * size) continue;
        rig.character.root.updateMatrixWorld(true);
        const model = rig.character.root.getObjectByName('rigged goat | ' + rig.character.variant)!;
        expect(new THREE.Vector3(0, 0, -1).applyQuaternion(model.quaternion).y).toBeGreaterThan(.94);
        const phase = goat.locomotion.climbPhaseAt(torso);
        for (const [i, indices] of rig.feet.entries()) {
          sole.set(0, 0, 0);
          for (const index of indices) sole.add(rig.skin.getVertexPosition(index, vertex).applyMatrix4(rig.skin.matrixWorld));
          sole.multiplyScalar(1 / indices.length);
          const gap = (sole.z - faceZ) / size;
          const { lift } = climbStep(phase, i === 1 || i === 2);
          if (!lift && Math.abs(gap) < .11) {
            rig.planted[i]!++;
            if (Math.abs(rig.previous[i]! - sole.y) < .025 * size) rig.held[i]!++;
            rig.previous[i] = sole.y;
          } else {
            rig.previous[i] = NaN;
            if (lift > .13 && gap > .10) rig.lifted[i]!++;
          }
        }
      }
    }
    expect(goat.torso.translation().y).toBeGreaterThan(3.5 * size);
    for (const rig of rigs) {
      expect(Math.min(...rig.planted), rig.character.variant + ' contacts').toBeGreaterThan(15);
      expect(Math.min(...rig.held), rig.character.variant + ' stationary footholds').toBeGreaterThan(12);
      expect(Math.min(...rig.lifted), rig.character.variant + ' clear swings').toBeGreaterThan(8);
    }
    goat.locomotion.kickOffWall();
    goat.locomotion.setInput({ z: -1 });
    for (let i = 0; i < 22; i++) {
      world.step(1 / 60);
      for (const character of characters) character.update(1 / 60, 1);
    }
    expect(goat.locomotion.climbSurface).toBeNull();
    expect(characters.every(character => character.action !== 'wall-climb')).toBe(true);
  } finally {
    vi.unstubAllGlobals();
    for (const character of characters) character.dispose();
    goat.dispose();
    world.dispose();
  }
});

describe('rigged GLB heading matches physical forward', () => {
  it.each(GOAT_VARIANTS)('%s faces forward with its actual animated muzzle and tail',
    async variant => {
      const art = new GoatCharacter(undefined, { variant });
      try {
        // Parse the real skin and clips in Node. Only embedded texture decoding is stubbed.
        vi.stubGlobal('self', globalThis);
        vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
        await attachCheckedInRig(art);
        expect(art.isReady).toBe(true);

        const muzzle = art.root.getObjectByName(FACING_BONES[variant].muzzle);
        const tail = art.root.getObjectByName(FACING_BONES[variant].tail);
        expect(muzzle).toBeInstanceOf(THREE.Bone);
        expect(tail).toBeInstanceOf(THREE.Bone);
        const nose = new THREE.Vector3(), back = new THREE.Vector3();
        const expected = new THREE.Vector3();
        for (const clip of ['Idle', 'Walk', 'Run'] as const) {
          art.setPreviewClip(clip);
          art.seek(.2);
          for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            // Rapier's torso quaternion for a travel heading uses the opposite Y sign.
            art.root.rotation.y = -yaw;
            const wanted = forward(yaw);
            expected.set(wanted.x, 0, wanted.z);
            muzzle!.getWorldPosition(nose).sub(tail!.getWorldPosition(back));
            nose.y = 0;
            expect(nose.normalize().dot(expected), variant + ' ' + clip + ' yaw=' + yaw)
              .toBeGreaterThan(.98);
          }
        }
      } finally {
        vi.unstubAllGlobals();
        art.dispose();
      }
    });
});


it('seats all four rendered idle soles and their marks on the live asphalt at every size', async () => {
  const game = await Game.create();
  const art = GOAT_VARIANTS.map(variant => new GoatCharacter(game.goat, { variant }));
  try {
    vi.stubGlobal('self', globalThis);
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
    const rigs = await Promise.all(art.map(async character => {
      await attachCheckedInRig(character);
      let skin: THREE.SkinnedMesh | undefined;
      character.root.traverse(object => {
        if (object instanceof THREE.SkinnedMesh) skin = object;
      });
      expect(skin).toBeDefined();
      return { character, skin: skin! };
    }));

    const x = -148.79, z = 127.10;
    const point = new THREE.Vector3(), mark = new THREE.Vector3();
    for (const size of GOAT_SIZES) {
      const goat = game.goat;
      if (goat.size !== size) {
        game.water.untrack(goat.torso);
        goat.resize(size);
        game.water.track(goat.torso, { buoyancyScale: .7, paddleSpeed: 2.6 });
      }
      game.teleport({ x, y: heightAt(game.island, x, z), z }, 0);
      for (let tick = 0; tick < 140; tick++) game.step();
      expect(goat.locomotion.grounded).toBe(true);
      const { point: base, normal } = goat.locomotion.groundHit!;
      const elevation = (x: number, z: number): number =>
        base.y - ((x - base.x) * normal.x + (z - base.z) * normal.z) / normal.y;
      for (const { character, skin } of rigs) {
        const vertices = skin.geometry.getAttribute('position');
        for (const frame of [0, .25, .5, 1]) {
          character.seek(frame);
          character.root.updateMatrixWorld(true);
          const soles = Array.from({ length: 4 }, () => ({ y: Infinity, x: 0, z: 0, count: 0 }));
          for (let i = 0; i < vertices.count; i++) {
            const x = vertices.getX(i), z = vertices.getZ(i);
            if (vertices.getY(i) > .022 || Math.abs(x) < .08 || Math.abs(z) < .12) continue;
            skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld);
            const foot = soles[Number(x > 0) + 2 * Number(z > 0)]!;
            foot.y = Math.min(foot.y, point.y - elevation(point.x, point.z));
            foot.x += point.x;
            foot.z += point.z;
            foot.count++;
          }
          for (const [index, sole] of soles.entries()) {
            const context = character.variant + ' / size ' + size + ' / foot ' + index;
            expect(sole.count, context).toBeGreaterThan(10);
            expect(sole.y, context).toBeGreaterThan(-.003 * size);
            expect(sole.y, context).toBeLessThan(.018 * size);
            expect(character.idleSolePosition(index, mark), context).toBe(true);
            expect(Math.hypot(mark.x - sole.x / sole.count, mark.z - sole.z / sole.count), context)
              .toBeLessThan(.034 * size);
          }
        }
      }
    }

    game.step({ jump: true });
    for (let tick = 0; tick < 8; tick++) game.step();
    expect(game.goat.locomotion.grounded).toBe(false);
    const pose = game.physics.getInterpolatedTransform(game.goat.torso, game.physics.alpha);
    const rotation = new THREE.Quaternion(pose.rotation.x, pose.rotation.y,
      pose.rotation.z, pose.rotation.w);
    const expected = new THREE.Vector3().copy(pose.translation);
    for (const character of art) {
      character.update(1 / 60, game.physics.alpha);
      expect(character.idleSolePosition(0, mark)).toBe(false);
      const model = character.root.getObjectByName('rigged goat | ' + character.variant)!;
      expect(model.localToWorld(new THREE.Vector3(0, .92, 0)).distanceTo(expected)).toBeLessThan(1e-6);
      // Pitch around the physical torso as the forelegs lift.
      const localLean = rotation.clone().invert().multiply(model.quaternion);
      expect(localLean.x).toBeGreaterThan(0);
      expect(Math.abs(localLean.y) + Math.abs(localLean.z)).toBeLessThan(.001);
      expect(model.quaternion.angleTo(rotation)).toBeLessThanOrEqual(.241);
    }
  } finally {
    for (const character of art) character.dispose();
    game.dispose();
    vi.unstubAllGlobals();
  }
});

it('seats the real flopping skin on asphalt and a slope through Q and impact recovery', async () => {
  const game = await Game.create({ seed: 'billy-isle' });
  const goat = game.goat;
  const art = GOAT_VARIANTS.map(variant => new GoatCharacter(goat, { variant }));
  try {
    vi.stubGlobal('self', globalThis);
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1, close() {} }));
    const rigs = await Promise.all(art.map(async character => {
      await attachCheckedInRig(character);
      let skin: THREE.SkinnedMesh | undefined;
      character.root.traverse(node => { if (node instanceof THREE.SkinnedMesh) skin = node; });
      if (!skin) throw new Error('Missing goat skin: ' + character.variant);
      const positions = skin.geometry.getAttribute('position');
      const feet = Array.from({ length: 4 }, () => [] as number[]);
      const body: number[] = [];
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
        if (y <= .022 && Math.abs(x) >= .08 && Math.abs(z) >= .12) {
          feet[Number(x > 0) + 2 * Number(z > 0)]!.push(i);
        } else if (y >= .44) {
          body.push(i);
        }
      }
      expect(feet.every(group => group.length > 10)).toBe(true);
      return { character, skin, feet, body };
    }));
    const ray = new RAPIER.Ray({ x: 0, y: 65, z: 0 }, { x: 0, y: -1, z: 0 });
    const surfaces = [game.colliders.terrain, ...game.colliders.paths];
    const floor = (x: number, z: number): number => {
      ray.origin.x = x;
      ray.origin.z = z;
      const hits = surfaces.map(collider => collider.castRay(ray, 72, false)).filter(hit => hit >= 0);
      return 65 - Math.min(...hits);
    };
    const point = new THREE.Vector3();
    const trace = (size: typeof GOAT_SIZES[number], site: 'road' | 'slope', drop = 0) => {
      if (goat.size !== size) {
        game.water.untrack(goat.torso);
        goat.resize(size);
        game.water.track(goat.torso, { buoyancyScale: .7, paddleSpeed: 2.6 });
      }
      const [x, z, yaw] = site === 'road' ? [143.6, 126.26, Math.PI / 2] : [99, 219, 2.69];
      const y = floor(x, z);
      game.teleport({ x, y, z }, -yaw);
      const step = (flop = false) => {
        game.step({ cameraYaw: yaw, flop });
        for (const character of art) character.update(1 / 60, 1);
      };
      for (let tick = 0; tick < 145; tick++) step();
      expect(goat.locomotion.grounded, site + ' / ' + size).toBe(true);
      const normal = goat.locomotion.groundHit!.normal.y;
      expect(normal).toBeGreaterThan(.87);
      if (site === 'slope') expect(normal).toBeLessThan(.98);
      const causes: string[] = [];
      const stop = goat.events.on(event => {
        if (event.type === 'ragdollStart') causes.push(event.reason);
      });
      if (drop > 0) game.teleport({ x, y: y + drop, z }, -yaw);
      let fallen = 0;
      let recovered = false;
      try {
        for (let tick = 0; tick < (drop > 0 ? 250 : 116); tick++) {
          step(drop === 0 && tick === 0);
          if (goat.isRagdoll) fallen++;
          else if (fallen > 0) recovered = true;
          if (fallen < 10 || tick % 5 !== 0) continue;
          for (const { character, skin, feet, body } of rigs) {
            // Measure the skinned geometry at the actual road/terrain surface,
            // including the few recovery frames before the gait is fully back.
            character.root.updateMatrixWorld(true);
            const lowest = (indices: readonly number[]): number => {
              let clearance = Infinity;
              for (const i of indices) {
                skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld);
                clearance = Math.min(clearance, point.y - floor(point.x, point.z));
              }
              return clearance;
            };
            const context = character.variant + ' / ' + size + ' / ' + site + ' / tick ' + tick;
            expect(Math.min(...feet.map(lowest)), context).toBeGreaterThan(-.045 * size);
            if (goat.isRagdoll && fallen >= 20 && tick % 20 === 0) {
              expect(lowest(body), context + ' torso').toBeGreaterThan(-.075 * size);
            }
          }
        }
        expect(causes).toEqual([drop > 0 ? 'impact' : 'flop']);
        expect(fallen).toBeGreaterThan(65);
        expect(recovered).toBe(true);
        expect(goat.size).toBe(size);
      } finally { stop(); }
    };
    for (let tick = 0; tick < 145; tick++) game.step();
    for (const size of GOAT_SIZES) {
      trace(size, 'road');
      trace(size, 'slope');
    }
    trace(.6, 'road', 14);
    expect(game.respawns).toBe(0);
  } finally {
    for (const character of art) character.dispose();
    game.dispose();
    vi.unstubAllGlobals();
  }
}, 90_000);
