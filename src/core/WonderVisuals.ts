import * as THREE from 'three';
import {
  MERRY_BULBS, PALETTE, WARM_BULBS, bowParts, candyCane, gift, hash01, kit, lantern, lightString, mix,
  paintedMaterial, signBoard, signLabel, snowDrift, starGeometry, wreathGeometry, type Kit,
} from '../world/winterlight-visuals';
import {
  WONDER_PALETTE as W, beaconGeometry, bellFrame, bellGeometry, bigStarGeometry, carouselParts, cottageGeometry,
  gateGeometry, giftPedestalGeometry, gingerbreadGeometry, glowLanternGeometry, heartPlinth, hedge, iceReindeerGeometry,
  iceRock, lanternArchGeometry, mirrorParts, nutcrackerParts, oracleGeometry, parachuteGeometry, pillarGeometry, podium,
  reindeerParts, sleighGeometry, snowGlobeParts, snowflakeGeometry, startHut,
} from './wonder-models';
import { ReindeerRig, WonderEffects, nightAmount, type PlayerFrame, type WonderSoundHook } from './wonder-effects';
import {
  BELL_PADS, DECOR_SPOTS, LIGHT_PADS, ORACLE_PILLARS, ORACLE_SPOT, PEN_CENTRE,
  type BellsGame, type CatchGame, type ChaseGame, type DockGame, type HerdGame, type LightsGame, type MazeGame,
  type MirrorsGame, type RiddleGame, type SlalomGame, type WinterlightWonders, type WonderCue, type WonderGame,
} from './WinterlightWonders';
import {
  BEAM_MIRRORS, BEAM_ROCKS, BEAM_SIZE, CATCH, DOCK_SIZE, HERD, ORACLE_RIDDLES, WONDER_REWARDS, lightsSolution,
  type DecorId, type WonderId,
} from '../gameplay/winterlight-wonders';
import { wonderBlockers, wonderLocalToWorld, wonderOpenGround, wonderWorldToLocal, type WonderSite } from '../world/wonder-layout';
import type { IslandData } from '../world/types';
import type { Vec3 } from '../physics';

export interface WonderFrame {
  time: number;
  /** Day phase from the island weather (0.25 sunrise, 0.75 sunset). */
  phase: number;
  view: Vec3;
  player: Vec3;
  heading: number; size: number; grounded: boolean;
  active: boolean;
  reducedMotion: boolean;
}
export interface WonderVisuals {
  group: THREE.Group;
  update(frame: WonderFrame): void;
  /** Fit the sets to the frame's scenery allowance (1 = full reach, .5 = the tightest step). */
  updateCulling(view: Vec3, detailScale?: number): void;
  cue(cue: WonderCue): void;
  bleat(): void;
  dispose(): void;
}

/** The carol bells' pad colours, low C to G: the same order the HUD and sounds use. */
export const BELL_COLOURS = [0xe8505b, 0xf4a23c, 0xf4d35e, 0x5fcf8a, 0x6fa8ff] as const;
const KIND_WRAP: Record<'treat' | 'aura' | 'decor', number> = { treat: 0xc8243a, aura: 0x6a4fc4, decor: 0x1f7a52 };

interface Rig {
  site: WonderSite;
  root: THREE.Group;
  /** How far away the set still shows, beyond its own footprint. */
  reach: number;
  tick(time: number, dt: number, frame: WonderFrame): void;
  cue?(cue: WonderCue, local: THREE.Vector3): void;
}

/** A soft column of light, brightest at its foot. */
function shaftTexture(): THREE.DataTexture {
  const h = 64, data = new Uint8Array(4 * h);
  for (let i = 0; i < h; i++) {
    const t = i / (h - 1), a = Math.pow(1 - t, 1.7) * Math.min(1, t / .05 + .2);
    data.set([255, 255, 255, Math.round(a * 255)], i * 4);
  }
  const texture = new THREE.DataTexture(data, 1, h);
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearFilter; texture.needsUpdate = true;
  return texture;
}

/** The Winterlight Wonders' scenery: ten puzzle sets, gift pedestals, keepsake decor
 * and every sparkle, in one group that only exists while the festival runs. */
export function buildWonderVisuals(island: IslandData, wonders: WinterlightWonders, onSound?: WonderSoundHook): WonderVisuals {
  const group = new THREE.Group(); group.name = 'winterlight-wonders'; group.visible = false;
  const scale = island.size / 600;
  const clock = { value: 0 }, glow = { value: .6 }, litGlow = { value: 1.6 }, dimGlow = { value: .03 };
  const paint = paintedMaterial(clock, glow), lit = paintedMaterial(clock, litGlow), dim = paintedMaterial(clock, dimGlow);
  const resources = new Set<THREE.Texture | THREE.Material>([paint, lit, dim]);
  const geometries = new Set<THREE.BufferGeometry>();
  const material = <T extends THREE.Material>(m: T): T => { resources.add(m); return m; };
  const shaft = material(new THREE.MeshBasicMaterial({ color: 0xffd36e, map: (() => { const t = shaftTexture(); resources.add(t); return t; })(),
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, opacity: .8 }));
  const iceShaft = material(shaft.clone()); iceShaft.color.setHex(0xbfeaff);
  const shadowMaterial = material(new THREE.MeshBasicMaterial({ color: 0x1b2333, transparent: true, opacity: .3, depthWrite: false }));
  const targetMaterial = material(new THREE.MeshBasicMaterial({ color: 0xffd36e, transparent: true, opacity: .75, depthWrite: false, side: THREE.DoubleSide }));
  const beamCore = material(new THREE.MeshBasicMaterial({ color: 0xf2fdff }));
  const beamGlow = material(new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending }));
  const glass = material(new THREE.MeshLambertMaterial({ color: 0xe2f5ff, emissive: 0x16283a, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide }));
  const effects = new WonderEffects(scale, wonders.ground, paint, lit);
  effects.onSound = onSound;
  const sound: WonderSoundHook = (id, position, intensity, combo) => onSound?.(id, position, intensity, combo);
  group.add(effects.group);
  const geometry = <T extends THREE.BufferGeometry>(g: T): T => { geometries.add(g); return g; };
  const mesh = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, name: string, shadow = false): THREE.Mesh => {
    const out = new THREE.Mesh(geometry(g), m); out.name = name; out.castShadow = shadow; out.receiveShadow = true; parent.add(out); return out;
  };
  const vec = new THREE.Vector3();

  /* Site frames: each set is built in its own local metres and lifted onto the real ground. */
  const groundCache = new Map<string, number>();
  const groundLocal = (site: WonderSite, lx: number, lz: number): number => {
    const key = site.id + ':' + Math.round(lx * 4) + ',' + Math.round(lz * 4);
    let y = groundCache.get(key);
    if (y === undefined) {
      const p = wonderLocalToWorld(site, Math.round(lx * 4) / 4, Math.round(lz * 4) / 4);
      y = (wonders.ground(p.x, p.z) - site.position.y) / site.scale;
      if (!Number.isFinite(y)) y = 0;
      groundCache.set(key, y);
    }
    return y;
  };
  /** Drape a ground-hugging geometry over the terrain, vertex by vertex. */
  const drape = (site: WonderSite, g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + groundLocal(site, p.getX(i), p.getZ(i)));
    p.needsUpdate = true; g.computeBoundingSphere();
    return g;
  };
  const sign = (k: Kit, root: THREE.Group, site: WonderSite, text: string, x: number, z: number, yaw: number, width = 2.2): void => {
    const board = kit(), y = groundLocal(site, x, z);
    signBoard(board, width, 1.05, 0);
    k.adopt(board.merged('wonder-sign').rotateY(yaw).translate(x, y, z));
    const label = signLabel(text, width, 1.05, 0, resources, geometries);
    if (!label) return;
    const holder = new THREE.Group(); holder.position.set(x, y, z); holder.rotation.y = yaw; holder.add(label); root.add(holder);
  };
  const toLocal = (site: WonderSite, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 => {
    const l = wonderWorldToLocal(site, x, z);
    return out.set(l.x, (y - site.position.y) / site.scale, l.z);
  };
  const toWorld = (root: THREE.Object3D, x: number, y: number, z: number): Vec3 => {
    const v = root.localToWorld(vec.set(x, y, z));
    return { x: v.x, y: v.y, z: v.z };
  };
  const ease = (t: number): number => 1 - Math.pow(1 - THREE.MathUtils.clamp(t, 0, 1), 3);

  const rigs: Rig[] = [];
  const newRoot = (site: WonderSite): THREE.Group => {
    const root = new THREE.Group(); root.name = 'wonder-' + site.id;
    root.position.set(site.position.x, site.position.y, site.position.z); root.rotation.y = site.yaw; root.scale.setScalar(site.scale);
    group.add(root); return root;
  };
  const finish = (k: Kit, root: THREE.Group, site: WonderSite, name: string, draped = false): THREE.Mesh => {
    const g = k.merged(name);
    if (draped) drape(site, g); else g.computeBoundingSphere();
    return mesh(root, g, paint, name);
  };

  for (const game of wonders.games) {
    try {
      const rig = buildRig(game);
      if (rig) rigs.push(rig);
    } catch (error) {
      // A set that cannot be dressed is simply left bare; the puzzle itself still works.
      console.warn('Winterlight wonder scenery skipped for ' + game.id, error);
    }
  }

  function buildRig(game: WonderGame): Rig | undefined {
    const site = game.site;
    switch (site.kind) {
      case 'maze': return mazeRig(game as MazeGame);
      case 'bells': return bellsRig(game as BellsGame);
      case 'chase': return chaseRig(game as ChaseGame);
      case 'herd': return herdRig(game as HerdGame);
      case 'catch': return catchRig(game as CatchGame);
      case 'sokoban': return dockRig(game as DockGame);
      case 'slalom': return slalomRig(game as SlalomGame);
      case 'lights': return lightsRig(game as LightsGame);
      case 'riddle': return riddleRig(game as RiddleGame);
      case 'mirrors': return mirrorsRig(game as MirrorsGame);
    }
  }

  /* ───────────── 1. The Holly Maze ───────────── */
  function mazeRig(game: MazeGame): Rig {
    const site = game.site, root = newRoot(site), { maze, cell } = game, half = maze.size / 2, edge = maze.size * cell / 2;
    const hedges = kit();
    maze.walls.forEach((w, i) => {
      const x0 = (w.x0 - half) * cell, z0 = (w.y0 - half) * cell, x1 = (w.x1 - half) * cell, z1 = (w.y1 - half) * cell;
      const horizontal = w.y0 === w.y1;
      hedge(hedges, (x0 + x1) / 2, -.4, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + .95, horizontal, i * 3.7 + 1);
    });
    const hedgeMesh = finish(hedges, root, site, 'holly-maze-hedges', true);
    hedgeMesh.castShadow = true;
    const k = kit();
    // The entrance: a garland arch with a wreath, two lanterns and a sign facing the town.
    const ex = (maze.entrance.x + .5 - half) * cell, ey = groundLocal(site, ex, edge);
    const arch: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; arch.push(new THREE.Vector3(ex - Math.cos(a) * cell / 2, ey + 1.75 + Math.sin(a) * 1.15, edge)); }
    k.tube(arch, .17, p => hash01(p.x * 9 + p.y * 5) > .5 ? W.holly : W.hollyLight, 6);
    lightString(k, arch.map(p => p.clone().add(new THREE.Vector3(0, .05, .2))), { spacing: .3, sag: .02, palette: WARM_BULBS });
    k.add(wreathGeometry(.42, 7), PALETTE.pine, ex, ey + 2.95, edge + .22);
    bowParts(k, ex, ey + 2.62, edge + .3, .3, PALETTE.red);
    for (const side of [-1, 1]) lantern(k, ex + side * (cell / 2 + .9), groundLocal(site, ex + side * (cell / 2 + .9), edge + 1), edge + 1, .75);
    sign(k, root, site, 'THE HOLLY MAZE', ex + cell / 2 + 2.6, edge + 1.8, 0, 2.1);
    // The heart: a stone plinth for the star.
    const heart = game.centre(maze.heart), hy = groundLocal(site, heart.x, heart.z);
    const plinth = kit(); heartPlinth(plinth);
    k.adopt(plinth.merged('maze-plinth').translate(heart.x, hy, heart.z));
    // Silver bells hang from shepherd's crooks in the three deepest dead ends.
    const bells = maze.bells.map((b, i) => {
      const c = game.centre(b), y = groundLocal(site, c.x, c.z);
      const post = kit();
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 6; j++) pts.push(new THREE.Vector3(0, j / 6 * 2.0, 0));
      for (let j = 1; j <= 8; j++) { const a = j / 8 * Math.PI; pts.push(new THREE.Vector3(.2 - Math.cos(a) * .2, 2.0 + Math.sin(a) * .2, 0)); }
      post.tube(pts, .04, W.silverDeep, 6);
      post.oval(0, .02, 0, .5, .12, .5, PALETTE.snow);
      k.adopt(post.merged('maze-crook').translate(c.x - .4, y, c.z));
      const pivot = new THREE.Group(); pivot.position.set(c.x, y + 1.98, c.z); root.add(pivot);
      const bell = mesh(pivot, bellGeometry(W.silver, .5), paint, 'maze-bell-' + i, true);
      return { pivot, bell, at: -9, hint: -9 };
    });
    finish(k, root, site, 'holly-maze-dressing');
    const star = mesh(root, bigStarGeometry(.55), dim, 'maze-heart-star', true);
    const beam = mesh(root, new THREE.CylinderGeometry(.5, .9, 16, 20, 1, true).translate(0, 8, 0), shaft, 'maze-heart-beam');
    beam.position.set(heart.x, hy + 1.2, heart.z);
    let rise = 0;
    return {
      site, root, reach: 150,
      tick(time, dt) {
        const awake = game.heartAwake || game.solved;
        rise += ((game.heartAwake && !game.solved ? 1 : game.solved ? .45 : 0) - rise) * Math.min(1, dt * 1.6);
        star.material = awake ? lit : dim;
        star.position.set(heart.x, hy + 1.7 + rise * 2.3 + Math.sin(time * 1.3) * .1, heart.z);
        star.rotation.y = time * (awake ? 1.4 : .35);
        star.scale.setScalar(1 + rise * .5 + (awake ? Math.sin(time * 4) * .05 : 0));
        beam.visible = game.heartAwake && !game.solved;
        beam.scale.set(1, .6 + rise * .4, 1);
        if (beam.visible && Math.random() < dt * 14) {
          const p = toWorld(root, heart.x + (Math.random() - .5) * .8, hy + 2 + Math.random() * 3, heart.z + (Math.random() - .5) * .8);
          effects.glints.emit({ ...p, vy: 3.2 * scale, life: 1.6, size: .14 * scale, colour: Math.random() < .5 ? 0xffd36e : 0xffffff, twinkle: 16 });
        }
        bells.forEach((b, i) => {
          const age = time - b.at, hint = time - b.hint;
          b.pivot.rotation.x = age < 3 ? Math.sin(age * 10) * .6 * Math.exp(-age * 1.8) : hint < 1.5 ? Math.sin(hint * 14) * .12 * Math.exp(-hint * 2.5) : 0;
          b.bell.material = game.rung[i] ? lit : paint;
        });
      },
      cue(cue, local) {
        if (cue.type !== 'bell' && cue.type !== 'hint-bell') return;
        const index = bells.findIndex(b => Math.hypot(b.pivot.position.x - local.x, b.pivot.position.z - local.z) < 1.2);
        const b = bells[index];
        if (!b) return;
        if (cue.type === 'bell') {
          b.at = cue.time;
          effects.musicNotes(toWorld(root, b.pivot.position.x, b.pivot.position.y + .3, b.pivot.position.z), 0xdff4ff, 4);
          effects.sparkle(toWorld(root, b.pivot.position.x, b.pivot.position.y - .2, b.pivot.position.z), [0xffffff, 0xcfeeff], 22, 3.5);
        } else {
          b.hint = cue.time;
          // A tinkle of light rises above the hedges so sharp eyes can find the bell too.
          for (let i = 0; i < 9; i++) {
            const p = toWorld(root, b.pivot.position.x + (Math.random() - .5) * .6, b.pivot.position.y + .2 + i * .25, b.pivot.position.z + (Math.random() - .5) * .6);
            effects.glints.emit({ ...p, vy: 1.6 * scale, life: 1.3, size: .12 * scale, colour: 0xdff4ff, twinkle: 20 });
          }
        }
      },
    };
  }

  /* ───────────── 2. Carol of the Bells ───────────── */
  function bellsRig(game: BellsGame): Rig {
    const site = game.site, root = newRoot(site), k = kit();
    const angles = [-56, -28, 0, 28, 56].map(d => d * Math.PI / 180);
    const ringGeometry = geometry(new THREE.RingGeometry(.52, .74, 40).rotateX(-Math.PI / 2));
    const bells = BELL_PADS.map((p, i) => {
      const y = groundLocal(site, p.x, p.z);
      bellFrame(k, p.x, y, p.z, -angles[i]!, BELL_COLOURS[i]!);
      const pivot = new THREE.Group(); pivot.position.set(p.x, y + 2.33, p.z); pivot.rotation.y = -angles[i]!; root.add(pivot);
      const bell = mesh(pivot, bellGeometry(i === 2 ? PALETTE.gold : W.bronze, .95 + (4 - i) * .04), paint, 'carol-bell-' + i, true);
      const pad = new THREE.Mesh(ringGeometry, material(new THREE.MeshBasicMaterial({ color: BELL_COLOURS[i]!, transparent: true, opacity: .3, depthWrite: false })));
      pad.position.set(p.x, y + .1, p.z); root.add(pad);
      return { pivot, bell, pad: pad.material as THREE.MeshBasicMaterial };
    });
    for (let i = 0; i < 4; i++) {
      const a = BELL_PADS[i]!, b = BELL_PADS[i + 1]!;
      lightString(k, [new THREE.Vector3(a.x, groundLocal(site, a.x, a.z) + 2.62, a.z), new THREE.Vector3(b.x, groundLocal(site, b.x, b.z) + 2.62, b.z)],
        { spacing: .34, sag: .38, palette: MERRY_BULBS, seed: i });
    }
    podium(k, 0, groundLocal(site, 0, 2.2), 2.2, 0);
    for (const side of [-1, 1]) lantern(k, side * 1.25, groundLocal(site, side * 1.25, 3.2), 3.2, .7);
    sign(k, root, site, 'CAROL OF THE BELLS', -3.4, 3.4, .35, 2.2);
    finish(k, root, site, 'carol-bells-set');
    return {
      site, root, reach: 150,
      tick(time) {
        const listening = game.status === 'running' && game.carol.phase === 'listen';
        bells.forEach((b, i) => {
          const age = time - game.rang[i]!;
          b.pivot.rotation.x = age < 3 ? Math.sin(age * 9) * .5 * Math.exp(-age * 2) : 0;
          b.bell.material = age < .55 ? lit : paint;
          b.pad.opacity = Math.max(.22 + (listening ? .2 + Math.sin(time * 4 + i) * .1 : 0), age < .8 ? 1 - age / .8 * .6 : 0);
        });
      },
      cue(cue, local) {
        if (cue.type !== 'note' && cue.type !== 'demo') return;
        const i = BELL_PADS.findIndex(p => Math.hypot(p.x - local.x, p.z - local.z) < 1);
        const colour = BELL_COLOURS[Math.max(0, i)]!;
        effects.musicNotes(cue.position, colour, cue.type === 'demo' ? 2 : 3);
        effects.sparkle(cue.position, [colour, 0xffffff], 10, 2.4);
      },
    };
  }

  /* ───────────── 3. The Gingerbread Runaways ───────────── */
  function chaseRig(game: ChaseGame): Rig {
    const site = game.site, root = newRoot(site), k = kit(), y0 = groundLocal(site, .11, 0);
    // A baker's table with a cooling rack, a rolling pin, a flour sack and a little brick oven.
    const top = y0 + .76;
    k.box(.11, top - .04, 0, 2.3, .08, .92, W.timber);
    for (const x of [-.95, 1.17]) for (const z of [-.38, .38]) k.box(x, y0 + .36, z, .08, top - y0 - .08, .08, W.timberDark);
    k.box(.11, top + .015, 0, 2.05, .03, .66, 0x3c3f48);
    for (let i = 0; i < 12; i++) k.box(-.86 + i * .177, top + .045, 0, .012, .012, .62, 0xc8ccd6);
    for (const z of [-.2, 0, .2]) k.box(.11, top + .052, z, 2.0, .01, .012, 0xc8ccd6);
    k.cylinder(-.75, top + .09, .36, .045, .045, .52, W.timber, 8);
    k.oval(-1.3, y0 + .3, .55, .55, .62, .45, 0xf1ead8);
    k.box(-1.3, y0 + .63, .55, .16, .06, .16, 0x8a6a52);
    const ox = 2.7, oz = -.9, oy = groundLocal(site, ox, oz);
    k.cylinder(ox, oy + .45, oz, .82, .9, .9, 0x9c4a36, 12);
    k.add(new THREE.SphereGeometry(.82, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xa7563f, ox, oy + .9, oz);
    k.oval(ox, oy + 1.55, oz, 1.2, .3, 1.2, PALETTE.snow);
    k.cylinder(ox + .3, oy + 1.75, oz - .25, .12, .14, .6, 0x5a3828, 8);
    k.add(new THREE.SphereGeometry(.34, 12, 8, 0, Math.PI, 0, Math.PI).rotateY(-Math.PI / 2).scale(1, 1.1, .35), 0xff9a3c, ox - .82, oy + .48, oz, 1.6);
    sign(k, root, site, 'GINGERBREAD RUNAWAYS', -2.9, 1.5, .25, 2.4);
    finish(k, root, site, 'gingerbread-bakery');
    const runners = new THREE.InstancedMesh(geometry(gingerbreadGeometry(2)), paint, game.runners.length);
    runners.name = 'gingerbread-runaways'; runners.castShadow = true; runners.frustumCulled = false;
    runners.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(runners);
    const pose = new THREE.Object3D(); pose.rotation.order = 'YXZ';
    const smoke = { at: 0 };
    return {
      site, root, reach: 140,
      tick(time, dt, frame) {
        const player = toLocal(site, frame.player.x, frame.player.y, frame.player.z, new THREE.Vector3());
        game.runners.forEach((r, i) => {
          const slot = game.traySlot(i), onTray = game.status !== 'running' || (r.state === 'caught' && time - r.since > .45);
          if (onTray) {
            // Standing on the rack, turning to watch the goat with a little sway.
            const look = Math.atan2(player.x - slot.x, player.z - slot.z);
            const happy = r.state === 'caught' ? Math.max(0, 1 - (time - r.since - .45)) : 0;
            pose.position.set(slot.x, top + .06 + Math.abs(Math.sin(time * 9 + i)) * .12 * happy, slot.z);
            pose.rotation.set(0, Math.hypot(player.x, player.z) < 9 ? look : Math.sin(time * .4 + i) * .4, Math.sin(time * 1.3 + i * 1.7) * .05 + happy * Math.sin(time * 12) * .2);
            pose.scale.setScalar(1);
          } else if (r.state === 'caught') {
            const u = (time - r.since) / .45, at = toLocal(site, r.x, r.y, r.z, new THREE.Vector3());
            pose.position.set(at.x, at.y + u * .8, at.z);
            pose.rotation.set(0, r.yaw - site.yaw + u * 9, 0);
            pose.scale.setScalar(Math.max(.01, 1 - u));
          } else {
            const at = toLocal(site, r.x, r.y, r.z, new THREE.Vector3()), speed = r.speed / site.scale;
            const leaping = r.state === 'home' ? THREE.MathUtils.clamp((time - r.since) / .45, 0, 1) : 1;
            const hop = Math.abs(Math.sin(time * (6 + speed * 1.6) + r.phase)) * Math.min(.16, speed * .03);
            const tired = r.state === 'tired';
            pose.position.set(at.x, at.y + hop + (1 - leaping) * (top - at.y) + Math.sin(leaping * Math.PI) * .5 * (leaping < 1 ? 1 : 0), at.z);
            pose.rotation.set(tired ? -.25 : Math.min(.3, speed * .05), r.yaw - site.yaw,
              tired ? Math.sin(time * 5 + r.phase) * .12 : Math.sin(time * (6 + speed * 1.6) + r.phase) * .22);
            pose.scale.setScalar(1);
            if (tired && Math.random() < dt * 3) effects.glints.emit({ ...toWorld(root, at.x, at.y + .75, at.z), vy: .4 * scale, life: .6, size: .06 * scale, colour: 0xbfe6ff });
          }
          pose.updateMatrix(); runners.setMatrixAt(i, pose.matrix);
        });
        runners.instanceMatrix.needsUpdate = true;
        if (time > smoke.at) {
          smoke.at = time + .45;
          const p = toWorld(root, ox + .3, oy + 2.1, oz - .25);
          effects.puffs.emit({ ...p, vy: .7 * scale, vx: .2 * scale, life: 2.6, size: .22 * scale, colour: 0xd6d6dc, drag: .4, grow: 2.2, spin: .5 });
        }
      },
      cue(cue) {
        if (cue.type === 'catch') {
          effects.burst(effects.puffs, cue.position, 7, { speed: 2, up: 1.6, life: .7, size: .22, colours: [0xb5652b, 0xd68a47, 0xfff7ee], gravity: 4, drag: 2 });
          effects.starBurst(cue.position, undefined, 14, 3.5);
        }
        if (cue.type === 'giggle') effects.sparkle(cue.position, [0xd68a47, 0xfff7ee], 4, 1.5);
        if (cue.type === 'start') for (let i = 0; i < game.runners.length; i++) {
          const slot = game.traySlot(i);
          effects.burst(effects.puffs, toWorld(root, slot.x, top + .3, slot.z), 3, { speed: 1.2, up: 1, life: .6, size: .2, colours: [0xd68a47, 0xfff7ee], drag: 2 });
        }
      },
    };
  }

  /* ───────────── 4. Reindeer Round-up ───────────── */
  function herdRig(game: HerdGame): Rig {
    const site = game.site, root = newRoot(site), k = kit(), pen = HERD.pen;
    const at = (a: number, r: number) => ({ x: PEN_CENTRE.x + Math.sin(a) * r, z: PEN_CENTRE.z + Math.cos(a) * r });
    // Split-rail fence round the pen, open toward the town through a lantern-lit gate.
    const posts: Array<{ x: number; y: number; z: number; a: number }> = [];
    for (let i = 0; i <= 36; i++) {
      const a = HERD.gateHalfAngle + i / 36 * (Math.PI * 2 - HERD.gateHalfAngle * 2), p = at(a, pen);
      posts.push({ ...p, y: groundLocal(site, p.x, p.z), a });
    }
    posts.forEach((p, i) => {
      if (i % 2 === 0 || i === 0 || i === posts.length - 1) {
        k.cylinder(p.x, p.y + .55, p.z, .07, .09, 1.2, W.timberDark, 6);
        k.oval(p.x, p.y + 1.17, p.z, .2, .09, .2, PALETTE.snow);
      }
      const n = posts[i + 1];
      if (!n) return;
      for (const h of [.45, .9]) k.rod([p.x, p.y + h, p.z], [n.x, n.y + h, n.z], .045, W.timber, 5);
      k.rod([p.x, p.y + .97, p.z], [n.x, n.y + .97, n.z], .05, PALETTE.snow, 4);
    });
    for (const side of [-1, 1]) {
      const a = side * HERD.gateHalfAngle, p = at(a, pen), y = groundLocal(site, p.x, p.z);
      k.cylinder(p.x, y + .85, p.z, .12, .14, 1.7, W.timberDark, 8);
      lantern(k, p.x, y + 1.7, p.z, .55);
      // The gate leaves stand swung wide open.
      const swing = a + side * 1.25, length = pen * Math.sin(HERD.gateHalfAngle) * .95;
      const end = { x: p.x + Math.sin(swing) * length, z: p.z + Math.cos(swing) * length }, ey = groundLocal(site, end.x, end.z);
      for (const h of [.35, .75, 1.1]) k.rod([p.x, y + h, p.z], [end.x, ey + h, end.z], .04, W.timber, 5);
      k.rod([p.x, y + .3, p.z], [end.x, ey + 1.1, end.z], .035, W.timber, 5);
      k.cylinder(end.x, ey + .6, end.z, .06, .06, 1.2, W.timber, 6);
    }
    const top = at(0, pen);
    const wy = groundLocal(site, top.x, top.z);
    lightString(k, [new THREE.Vector3(at(-HERD.gateHalfAngle, pen).x, wy + 1.75, at(-HERD.gateHalfAngle, pen).z),
      new THREE.Vector3(at(HERD.gateHalfAngle, pen).x, wy + 1.75, at(HERD.gateHalfAngle, pen).z)], { spacing: .28, sag: .35, palette: WARM_BULBS });
    // Inside: a snowy lean-to over the hay, a trough and a few bales.
    const back = at(Math.PI, pen - 1.1), by = groundLocal(site, back.x, back.z);
    for (const sx of [-1.2, 1.2]) for (const sz of [-.5, .6]) k.cylinder(back.x + sx, by + (sz < 0 ? .95 : .75), back.z + sz, .06, .06, sz < 0 ? 1.9 : 1.5, W.timberDark, 6);
    k.box(back.x, by + 1.82, back.z + .05, 2.8, .1, 1.6, W.timber, 0, -.22);
    k.box(back.x, by + 1.9, back.z + .05, 2.9, .12, 1.7, PALETTE.snow, 0, -.22);
    for (let i = 0; i < 3; i++) k.box(back.x - .8 + i * .8, by + .25, back.z - .3, .7, .5, .45, 0xd8b45a, (i - 1) * .2);
    k.box(back.x, by + .32, back.z + .5, 1.4, .28, .38, W.timber);
    k.box(back.x, by + .48, back.z + .5, 1.3, .08, .3, 0xd8b45a);
    const bell = game.startSpot, ky = groundLocal(site, bell.x, bell.z);
    k.cylinder(bell.x, ky + 1.25, bell.z, .08, .1, 2.5, W.timberDark, 8);
    k.box(bell.x + .3, ky + 2.42, bell.z, .7, .08, .08, W.timberDark);
    k.oval(bell.x, ky + 2.55, bell.z, .24, .12, .24, PALETTE.snow);
    sign(k, root, site, 'REINDEER ROUND-UP', bell.x - .2, bell.z + 1.6, .2, 2.2);
    finish(k, root, site, 'reindeer-pen');
    const pivot = new THREE.Group(); pivot.position.set(bell.x + .6, ky + 2.38, bell.z); root.add(pivot);
    mesh(pivot, bellGeometry(PALETTE.gold, .7), paint, 'herd-call-bell', true);
    let rang = -9;
    const ribbons = [W.scarlet, 0xf2c14e, 0x2f9e6a, 0x4a7fd6];
    const deer = game.deer.map((_, i) => {
      const parts = reindeerParts(ribbons[i % ribbons.length]);
      geometries.add(parts.body); geometries.add(parts.leg);
      const rig = new ReindeerRig(parts, paint, 'herd-reindeer-' + i); root.add(rig.root);
      return rig;
    });
    const local = new THREE.Vector3();
    return {
      site, root, reach: 150,
      tick(time, dt) {
        const age = time - rang;
        pivot.rotation.z = age < 3 ? Math.sin(age * 10) * .5 * Math.exp(-age * 1.8) : 0;
        game.deer.forEach((d, i) => {
          toLocal(site, d.x, d.y, d.z, local);
          const speed = d.speed / site.scale;
          deer[i]!.pose(local.x, local.y, local.z, d.yaw - site.yaw, 1, speed, dt, d.state === 'settled' && speed < .1 || d.state === 'graze' && speed < .1 ? 'graze' : 'walk', time, i * 1.3);
          if (d.state === 'flee' && speed > 3 && Math.random() < dt * 8) {
            effects.puffs.emit({ ...toWorld(root, local.x, local.y + .05, local.z), vy: .6 * scale, vx: (Math.random() - .5) * scale, life: .7, size: .26 * scale, colour: 0xf4fbff, grow: 1.2, drag: 2 });
          }
        });
      },
      cue(cue) {
        if (cue.type === 'reset') { rang = cue.time; effects.sparkle(toWorld(root, pivot.position.x, pivot.position.y - .4, pivot.position.z), undefined, 14, 2.6); }
        if (cue.type === 'settle') { effects.starBurst(cue.position, undefined, 18, 3.5); effects.burst(effects.puffs, cue.position, 6, { speed: 1.6, up: .8, life: .8, size: .2, colours: [0xd8b45a, 0xf0d98a], gravity: 3, drag: 2 }); }
        if (cue.type === 'snort') effects.burst(effects.puffs, cue.position, 5, { speed: 1.1, up: .3, life: .9, size: .18, colours: [0xffffff, 0xeaf6ff], drag: 2.2, grow: 1.4 });
      },
    };
  }

  /* ───────────── 5. Special Delivery ───────────── */
  function catchRig(game: CatchGame): Rig {
    const site = game.site, root = newRoot(site), k = kit();
    const post = game.startSpot, py = groundLocal(site, post.x, post.z);
    k.cylinder(post.x, py + .65, post.z, .34, .38, 1.3, W.scarlet, 16);
    k.add(new THREE.SphereGeometry(.36, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .55, 1), W.scarlet, post.x, py + 1.3, post.z);
    k.box(post.x, py + 1.05, post.z + .33, .34, .06, .05, W.black);
    k.add(new THREE.TorusGeometry(.35, .03, 5, 24).rotateX(Math.PI / 2), PALETTE.gold, post.x, py + 1.28, post.z, .3);
    k.add(starGeometry(.12, .04), PALETTE.gold, post.x, py + .78, post.z + .37, .8);
    k.oval(post.x, py + 1.46, post.z, .5, .14, .5, PALETTE.snow);
    k.adopt(bellGeometry(PALETTE.gold, .4).translate(post.x, py + 1.92, post.z));
    k.rod([post.x, py + 1.5, post.z], [post.x, py + 1.92, post.z], .02, PALETTE.iron, 4);
    sign(k, root, site, 'SPECIAL DELIVERY', -2.2, 1.8, .2, 2.1);
    // A ring of candy canes marks where the sleigh drops its parcels.
    const blockers = wonderBlockers(island, site.position, CATCH.radius * scale + 4 * scale);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, x = Math.sin(a) * (CATCH.radius + .8), z = Math.cos(a) * (CATCH.radius + .8);
      const w = wonderLocalToWorld(site, x, z);
      if (!wonderOpenGround(island, blockers, w.x, w.z, .3)) continue;
      candyCane(k, x, groundLocal(site, x, z), z, 1.1, -a + Math.PI / 2);
    }
    finish(k, root, site, 'special-delivery-post');
    const sleigh = new THREE.Group(); sleigh.name = 'delivery-sleigh'; sleigh.visible = false; root.add(sleigh);
    mesh(sleigh, sleighGeometry(), paint, 'delivery-sleigh-body', true);
    const team = [0, 1].map(i => {
      const parts = reindeerParts(i ? 0xf2c14e : W.scarlet); geometries.add(parts.body); geometries.add(parts.leg);
      const rig = new ReindeerRig(parts, paint, 'sleigh-reindeer-' + i); sleigh.add(rig.root); return rig;
    });
    const harness = kit();
    for (const side of [-1, 1]) harness.tube([new THREE.Vector3(side * .5, .9, .7), new THREE.Vector3(side * .55, 1.0, 2.2), new THREE.Vector3(side * .7, 1.0, 3.3)], .025, 0x6b3a1f, 4);
    mesh(sleigh, harness.merged('sleigh-harness'), paint, 'sleigh-harness');
    const wraps: Array<[number, number]> = [[W.scarlet, PALETTE.gold], [0x2f7a52, PALETTE.ivory], [0x6a4396, PALETTE.gold], [0x2fa3a8, 0xff8a73]];
    const chutes = wraps.map(([a, b]) => geometry(parachuteGeometry(a, b)));
    const disc = geometry(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2));
    const ring = geometry(new THREE.RingGeometry(.82, 1, 32).rotateX(-Math.PI / 2));
    const parcels = Array.from({ length: CATCH.drops }, (_, i) => {
      const parcel = new THREE.Mesh(chutes[i % chutes.length], paint); parcel.castShadow = true; parcel.visible = false; root.add(parcel);
      const shadow = new THREE.Mesh(disc, shadowMaterial); shadow.visible = false; root.add(shadow);
      const target = new THREE.Mesh(ring, targetMaterial); target.visible = false; root.add(target);
      return { parcel, shadow, target };
    });
    const local = new THREE.Vector3();
    let jingleAt = 0;
    return {
      site, root, reach: 170,
      tick(time, dt) {
        const running = game.status === 'running';
        sleigh.visible = running;
        if (running) {
          const s = game.sleighAt(time);
          toLocal(site, s.x, s.y, s.z, local);
          sleigh.position.copy(local); sleigh.rotation.order = 'YXZ'; sleigh.rotation.set(0, s.yaw - site.yaw, .22 + Math.sin(time * .9) * .05);
          sleigh.updateMatrixWorld(true);
          if (time > jingleAt) { jingleAt = time + .85; sound('wonder-sleighbells', { x: s.x, y: s.y, z: s.z }, .55); }
          team.forEach((rig, i) => rig.pose((i ? .55 : -.55), .35, 2.9 + (i ? .2 : 0), 0, .75, 6, dt, 'fly', time, i * 1.7));
          if (Math.random() < dt * 30) {
            const tail = toWorld(sleigh, (Math.random() - .5) * .9, .3, -1.3);
            effects.stars.emit({ ...tail, vy: -.4 * scale, life: 1.5, size: .16 * scale, colour: Math.random() < .6 ? 0xffd36e : 0xffffff, drag: 1, spin: 4, twinkle: 10 });
          }
        }
        game.parcels.forEach((p, i) => {
          const view = parcels[i];
          if (!view) return;
          const falling = p.state === 'falling', landed = p.state === 'landed' && time - p.resolvedAt < 2.5;
          view.parcel.visible = running && (falling || landed);
          view.shadow.visible = view.target.visible = running && falling;
          const land = toLocal(site, p.land.x, p.land.y, p.land.z, new THREE.Vector3());
          if (falling) {
            const fall = game.parcelPosition(p, time), at = toLocal(site, fall.x, fall.y, fall.z, local);
            view.parcel.position.copy(at);
            view.parcel.rotation.set(Math.sin(time * 1.7 + i) * .14, time * .6 + i, Math.cos(time * 1.3 + i) * .14);
            view.parcel.scale.setScalar(1);
            const u = THREE.MathUtils.clamp((time - p.releaseAt) / (p.landAt - p.releaseAt), 0, 1);
            view.shadow.position.set(land.x, land.y + .04, land.z); view.shadow.scale.setScalar(.35 + u * .55);
            view.target.position.set(land.x, land.y + .06, land.z); view.target.scale.setScalar(1.25 - u * .35 + Math.sin(time * 8) * .04);
          } else if (landed) {
            const u = (time - p.resolvedAt) / 2.5;
            view.parcel.position.set(land.x, land.y + .26 - u * .5, land.z);
            view.parcel.rotation.set(.35, i, .2);
            view.parcel.scale.set(1, Math.max(.05, 1 - u), 1);
          }
        });
        if (!running) parcels.forEach(v => { v.parcel.visible = v.shadow.visible = v.target.visible = false; });
      },
      cue(cue) {
        if (cue.type === 'catch') { effects.starBurst(cue.position, undefined, 22, 4.5); effects.confettiBurst(cue.position, 16, 3.5); }
        if (cue.type === 'land') effects.snowPuff(cue.position, 12, .6);
        if (cue.type === 'release') effects.sparkle(cue.position, [0xffffff, 0xffe08a], 10, 2);
      },
    };
  }

  /* ───────────── 6. The Loading Dock Shuffle ───────────── */
  function dockRig(game: DockGame): Rig {
    const site = game.site, root = newRoot(site), cell = game.cell, edge = DOCK_SIZE * cell / 2, floor = kit();
    // The dock floor: worn concrete tiles, painted lines, a hazard border and the gold marks.
    for (let y = 0; y < DOCK_SIZE; y++) for (let x = 0; x < DOCK_SIZE; x++) {
      const c = game.centre({ x, y });
      floor.box(c.x, .03, c.z, cell - .05, .1, cell - .05, mix(W.dock, 0x6b7078, ((x + y) % 2) * .35 + hash01(x * 7 + y * 13) * .15));
    }
    for (let i = 0; i <= DOCK_SIZE; i++) {
      const v = -edge + i * cell;
      floor.box(v, .085, 0, .05, .02, edge * 2, W.dockLine); floor.box(0, .085, v, edge * 2, .02, .05, W.dockLine);
    }
    for (let i = 0; i < 24; i++) {
      const t = -edge - .2 + (i + .5) / 24 * (edge * 2 + .4);
      for (const [x, z, yaw] of [[t, -edge - .25, 0], [t, edge + .25, 0], [-edge - .25, t, Math.PI / 2], [edge + .25, t, Math.PI / 2]] as const) {
        floor.box(x, .04, z, (edge * 2 + .4) / 24 - .02, .08, .38, i % 2 ? W.dockLine : W.black, yaw);
      }
    }
    for (const m of game.puzzle.marks) {
      const c = game.centre(m);
      floor.add(starGeometry(cell * .36, .02).rotateX(-Math.PI / 2), PALETTE.gold, c.x, .1, c.z, 1.1);
      floor.add(new THREE.TorusGeometry(cell * .4, .035, 4, 28).rotateX(Math.PI / 2), PALETTE.gold, c.x, .1, c.z, 1.1);
    }
    finish(floor, root, site, 'loading-dock-floor', true);
    const k = kit();
    game.puzzle.crates.forEach((cr, i) => {
      const c = game.centre(cr), y = groundLocal(site, c.x, c.z), w = cell * .92;
      k.box(c.x, y + .78, c.z, w, 1.5, w, mix(W.timber, 0x9a6a46, hash01(i * 3) * .5));
      for (const s of [-1, 1]) {
        k.box(c.x + s * (w / 2 - .06), y + .78, c.z, .1, 1.52, w + .02, W.timberDark);
        k.box(c.x, y + .78, c.z + s * (w / 2 - .06), w + .02, 1.52, .1, W.timberDark);
      }
      k.box(c.x, y + .78, c.z + w / 2 + .01, w * .7, .08, .02, W.timberDark, 0, 0, .78);
      k.box(c.x, y + .78, c.z - w / 2 - .01, w * .7, .08, .02, W.timberDark, 0, 0, -.78);
      k.oval(c.x, y + 1.56, c.z, w * .95, .14, w * .95, PALETTE.snow);
    });
    const ctl = game.startSpot, cy = groundLocal(site, ctl.x, ctl.z);
    k.box(ctl.x, cy + .55, ctl.z, .55, 1.1, .4, 0xf2c230);
    k.box(ctl.x, cy + 1.13, ctl.z, .62, .08, .46, 0x3c3f48);
    k.add(new THREE.CylinderGeometry(.09, .09, .06, 14).rotateX(Math.PI / 2), W.scarlet, ctl.x, cy + .95, ctl.z + .21, .6);
    k.add(new THREE.SphereGeometry(.09, 10, 6), 0xff5a5a, ctl.x, cy + 1.27, ctl.z, 1.4);
    for (let i = 0; i < 4; i++) k.box(ctl.x, cy + .3 + i * .1, ctl.z + .205, .45, .045, .01, i % 2 ? W.black : 0xf2c230);
    sign(k, root, site, 'LOADING DOCK SHUFFLE', -edge + 1.2, edge + 1.7, 0, 2.4);
    for (const side of [-1, 1]) lantern(k, side * (edge + .7), groundLocal(site, side * (edge + .7), -edge - .7), -edge - .7, .8);
    finish(k, root, site, 'loading-dock-crates');
    const wraps: Array<[number, number]> = [[W.scarlet, PALETTE.gold], [0x2f7a52, PALETTE.ivory], [0x6a4396, PALETTE.gold]];
    const parcels = game.parcels.map((_, i) => {
      const g = kit(), [a, b] = wraps[i % wraps.length]!;
      gift(g, 0, 0, 0, cell * .8, 1.15, cell * .8, a, b, 0);
      return mesh(root, g.merged('dock-parcel'), paint, 'dock-parcel-' + i, true);
    });
    const onMark = (i: number): boolean => { const p = game.parcels[i]; return !!p && game.puzzle.marks.some(m => m.x === p.x && m.y === p.y); };
    return {
      site, root, reach: 140,
      tick(time) {
        parcels.forEach((m, i) => {
          const to = game.parcels[i], slide = game.slides[i];
          if (!to || !slide) return;
          const a = game.centre(slide.from), b = game.centre(to), u = ease((time - slide.at) / .24);
          const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
          m.position.set(x, groundLocal(site, x, z) + .06 + Math.sin(u * Math.PI) * .05, z);
          m.rotation.z = (b.x - a.x) * Math.sin(u * Math.PI) * .04; m.rotation.x = -(b.z - a.z) * Math.sin(u * Math.PI) * .04;
          m.material = onMark(i) ? lit : paint;
        });
      },
      cue(cue, local) {
        if (cue.type === 'push') {
          effects.burst(effects.puffs, cue.position, 5, { speed: 1.4, up: .6, life: .7, size: .2, colours: [0xffffff, 0xe6eef6], drag: 2, grow: 1 });
          if (cue.note) {
            const i = game.parcels.findIndex((_, j) => onMark(j) && Math.hypot(game.centre(game.parcels[j]!).x - local.x, game.centre(game.parcels[j]!).z - local.z) < cell * 1.6);
            const at = i >= 0 ? game.centre(game.parcels[i]!) : { x: local.x, z: local.z };
            effects.burst(effects.stars, toWorld(root, at.x, groundLocal(site, at.x, at.z) + .2, at.z), 20, { speed: 3.5, life: .9, size: .22, colours: [0xffd36e, 0xfff2c4], drag: 2.5, ring: true, spin: 4 });
          }
        }
        if (cue.type === 'bump') effects.burst(effects.puffs, cue.position, 3, { speed: .8, up: .4, life: .5, size: .16, colours: [0xffffff], drag: 2 });
        if (cue.type === 'reset') game.parcels.forEach(p => { const c = game.centre(p); effects.snowPuff(toWorld(root, c.x, groundLocal(site, c.x, c.z) + .3, c.z), 6, .5); });
      },
    };
  }

  /* ───────────── 7. Sleigh-Bell Slalom ───────────── */
  function slalomRig(game: SlalomGame): Rig {
    const site = game.site, root = newRoot(site), k = kit();
    startHut(k, 0, groundLocal(site, 0, -1.3), -1.3);
    for (const side of [-1, 1]) {
      candyCane(k, side * 1.9, groundLocal(site, side * 1.9, .7), .7, 1.4, side > 0 ? Math.PI : 0);
    }
    lightString(k, [new THREE.Vector3(-1.9, groundLocal(site, -1.9, .7) + 1.25, .7), new THREE.Vector3(1.9, groundLocal(site, 1.9, .7) + 1.25, .7)], { spacing: .3, sag: .2, palette: MERRY_BULBS });
    sign(k, root, site, 'SLEIGH-BELL SLALOM', 2.9, .2, -.3, 2.3);
    finish(k, root, site, 'slalom-start');
    const course = new THREE.Group(); course.name = 'slalom-course'; group.add(course);
    const plain = geometry(gateGeometry(4.8)), last = geometry(gateGeometry(4.8, true));
    const gates = game.gates.map((g, i) => {
      const m = new THREE.Mesh(i === game.gates.length - 1 ? last : plain, paint);
      m.position.set(g.position.x, g.position.y, g.position.z); m.rotation.y = g.yaw; m.scale.setScalar(scale); m.receiveShadow = true;
      course.add(m); return m;
    });
    const marker = mesh(course, bigStarGeometry(.5), lit, 'slalom-next-gate');
    const far = Math.max(...game.gates.map(g => Math.hypot(g.position.x - site.position.x, g.position.z - site.position.z)), 0);
    return {
      site, root, reach: 150 + far / scale,
      tick(time) {
        course.visible = root.visible;
        const running = game.status === 'running';
        gates.forEach((m, i) => { m.material = running && game.passedAt[i] !== undefined ? lit : paint; });
        const next = running ? game.gates[game.next] : undefined;
        marker.visible = !!next;
        if (next) {
          marker.position.set(next.position.x, next.position.y + (3.4 + Math.sin(time * 3) * .2) * scale, next.position.z);
          marker.rotation.y = time * 2; marker.scale.setScalar(scale * (1 + Math.sin(time * 6) * .08));
        }
      },
      cue(cue) {
        if (cue.type === 'gate') { effects.starBurst(cue.position, [0xffd36e, 0xffffff, 0xe8505b], 26, 5); }
        if (cue.type === 'go') effects.snowPuff(cue.position, 14, .7);
        if (cue.type === 'count') effects.sparkle({ ...cue.position, y: cue.position.y + 3.2 * scale }, undefined, 8, 1.5);
      },
    };
  }

  /* ───────────── 8. The Lantern Glade ───────────── */
  function lightsRig(game: LightsGame): Rig {
    const site = game.site, root = newRoot(site), k = kit();
    const runeGeometry = geometry(snowflakeGeometry(.42).rotateX(-Math.PI / 2));
    const lanternGeometry = geometry(glowLanternGeometry());
    const pads = LIGHT_PADS.map((p, i) => {
      const y = groundLocal(site, p.x, p.z);
      k.add(new THREE.CylinderGeometry(.74, .8, .22, 9), (q: THREE.Vector3) => mix(W.stone, W.stoneDark, hash01(Math.floor(q.x * 4) + Math.floor(q.z * 4) * 9) * .45), p.x, y + .06, p.z);
      k.add(new THREE.TorusGeometry(.62, .03, 4, 9).rotateX(Math.PI / 2), W.moss, p.x, y + .18, p.z);
      // A tall crook leans over each stone to hold its lantern.
      const crook: THREE.Vector3[] = [], bx = p.x - .72, bz = p.z - .55;
      for (let j = 0; j <= 8; j++) crook.push(new THREE.Vector3(bx, y + j / 8 * 2.55, bz));
      for (let j = 1; j <= 9; j++) { const a = j / 9 * Math.PI; crook.push(new THREE.Vector3(bx + (.36 - Math.cos(a) * .36) * .72, y + 2.55 + Math.sin(a) * .3, bz + (.36 - Math.cos(a) * .36) * .55)); }
      k.tube(crook, .04, W.timberDark, 6);
      k.oval(bx, y + .02, bz, .4, .1, .4, PALETTE.snow);
      const tip = crook[crook.length - 1]!;
      k.rod([tip.x, tip.y, tip.z], [tip.x, tip.y - .25, tip.z], .01, W.black, 3);
      const rune = new THREE.Mesh(runeGeometry, dim); rune.position.set(p.x, y + .19, p.z); root.add(rune);
      const swing = new THREE.Group(); swing.position.set(tip.x, tip.y - .25, tip.z); root.add(swing);
      const lamp = new THREE.Mesh(lanternGeometry, dim); lamp.position.y = -.38; lamp.castShadow = true; swing.add(lamp);
      return { rune, swing, lamp, tip, lit: false, i };
    });
    const shrine = game.startSpot, sy = groundLocal(site, shrine.x, shrine.z);
    k.box(shrine.x, sy + .45, shrine.z, .9, .9, .7, W.stone);
    k.box(shrine.x, sy + 1.05, shrine.z, .62, .3, .5, W.stoneDark);
    k.box(shrine.x, sy + 1.3, shrine.z, 1.1, .12, .9, W.timberDark);
    k.box(shrine.x, sy + 1.4, shrine.z, 1.15, .12, .95, PALETTE.snow);
    k.cylinder(shrine.x, sy + 1.0, shrine.z + .26, .05, .05, .16, W.cream, 8);
    k.add(new THREE.SphereGeometry(.05, 6, 4).scale(1, 1.8, 1), 0xffd27a, shrine.x, sy + 1.13, shrine.z + .26, 2.2);
    sign(k, root, site, 'THE LANTERN GLADE', 2.1, 4.6, -.15, 2.1);
    finish(k, root, site, 'lantern-glade');
    // A snowy owl watches from a stump, and flits to the stone that will help.
    const owl = kit();
    owl.oval(0, .28, 0, .36, .5, .32, (p: THREE.Vector3) => hash01(Math.floor(p.y * 30) * 3 + Math.floor(p.x * 30)) > .82 ? 0x5a5e66 : 0xf4f6f8);
    owl.oval(0, .6, .02, .32, .28, .3, 0xf6f7f9);
    for (const side of [-1, 1]) {
      owl.add(new THREE.SphereGeometry(.06, 10, 8), 0xffc93c, side * .07, .63, .15, 1.4);
      owl.add(new THREE.SphereGeometry(.03, 6, 4), W.black, side * .07, .63, .19);
      owl.add(new THREE.ConeGeometry(.04, .1, 4).rotateZ(side * -.4), 0xf6f7f9, side * .1, .76, 0);
      owl.oval(side * .17, .3, -.02, .1, .36, .24, 0xe8eaee);
    }
    owl.add(new THREE.ConeGeometry(.03, .07, 4).rotateX(Math.PI / 2 + .6), 0x3a3a3a, 0, .57, .17);
    const owlMesh = mesh(root, owl.merged('glade-owl'), paint, 'glade-owl', true);
    owlMesh.scale.setScalar(.85);
    const stump = { x: -3.9, z: -3.7 };
    const stumpKit = kit(); const sty = groundLocal(site, stump.x, stump.z);
    stumpKit.cylinder(stump.x, sty + .4, stump.z, .32, .4, .8, W.timberDark, 9);
    stumpKit.oval(stump.x, sty + .82, stump.z, .66, .1, .66, PALETTE.snow);
    finish(stumpKit, root, site, 'glade-stump');
    let owlFrom = new THREE.Vector3(stump.x, sty + .86, stump.z), owlTo = owlFrom.clone(), owlAt = -9;
    return {
      site, root, reach: 140,
      tick(time) {
        pads.forEach(p => {
          const on = (game.state & (1 << p.i)) !== 0, age = time - game.flipped[p.i]!;
          if (on !== p.lit) {
            p.lit = on;
            if (age < .6) effects.burst(on ? effects.stars : effects.glints, toWorld(root, p.swing.position.x, p.swing.position.y - .4, p.swing.position.z), on ? 12 : 6,
              { speed: on ? 2.4 : 1, life: .8, size: on ? .18 : .1, colours: on ? [0xffd36e, 0xffb347] : [0x9aa6c2], drag: 2, spin: 4, gravity: on ? 1 : 2 });
          }
          p.lamp.material = on ? lit : dim;
          p.rune.material = on ? lit : dim;
          const swing = age < 2.2 ? Math.sin(age * 8) * .35 * Math.exp(-age * 2.2) : Math.sin(time * .9 + p.i) * .03;
          p.swing.rotation.set(swing * .6, age < .45 ? ease(age / .45) * Math.PI : Math.PI, swing);
          if (on && Math.random() < .004) effects.glints.emit({ ...toWorld(root, p.swing.position.x, p.swing.position.y - .6, p.swing.position.z), vy: .3 * scale, life: 1.1, size: .06 * scale, colour: 0xffc47a, twinkle: 10 });
        });
        // The owl hops to the hinted stone after ten flips.
        const hint = game.status !== 'won' && game.presses >= 10 ? lightsSolutionFirst(game) : undefined;
        const goal = hint !== undefined ? pads[hint]!.tip.clone().add(new THREE.Vector3(0, .04, 0)) : new THREE.Vector3(stump.x, sty + .86, stump.z);
        if (goal.distanceToSquared(owlTo) > .01) { owlFrom = owlMesh.position.clone(); owlTo = goal; owlAt = time; }
        const u = ease((time - owlAt) / .9);
        owlMesh.position.lerpVectors(owlFrom, owlTo, u); owlMesh.position.y += Math.sin(u * Math.PI) * 1.2;
        owlMesh.rotation.y = hint !== undefined ? Math.atan2(LIGHT_PADS[hint]!.x - owlMesh.position.x, LIGHT_PADS[hint]!.z - owlMesh.position.z) + Math.sin(time * 2.5) * .25
          : Math.sin(time * .7) * .9 + Math.PI * .25;
        owlMesh.rotation.z = Math.sin(time * 1.6) * .04;
      },
      cue(cue) {
        if (cue.type === 'reset') { for (const p of pads) effects.sparkle(toWorld(root, p.swing.position.x, p.swing.position.y - .4, p.swing.position.z), [0xffe6b0], 4, 1.2); }
      },
    };
  }
  /** The owl's stone: the first press of the shortest way home (the same hint the HUD gives). */
  function lightsSolutionFirst(game: LightsGame): number | undefined {
    return lightsSolution(game.state)[0];
  }

  /* ───────────── 9. The Frost Oracle ───────────── */
  function riddleRig(game: RiddleGame): Rig {
    const site = game.site, root = newRoot(site), k = kit();
    const oy = groundLocal(site, ORACLE_SPOT.x, ORACLE_SPOT.z);
    k.adopt(oracleGeometry().translate(ORACLE_SPOT.x, oy, ORACLE_SPOT.z));
    const rims = [0xffd36e, 0xf08aa6, 0x7fd8b0];
    const plaques = ORACLE_PILLARS.map((p, i) => {
      const y = groundLocal(site, p.x, p.z);
      k.adopt(pillarGeometry(rims[i]!).translate(p.x, y, p.z));
      k.box(p.x, y + 1.38, p.z + .33, .78, .5, .05, W.silverDeep);
      return plaque(root, p.x, y + 1.38, p.z + .362, rims[i]!);
    });
    snowDrift(k, 2.3, 4.2, .12, 3);
    sign(k, root, site, 'THE FROST ORACLE', 3.5, 2.8, -.3, 2.0);
    finish(k, root, site, 'frost-oracle');
    const ringGeometry = geometry(new THREE.RingGeometry(1.2, 1.45, 48).rotateX(-Math.PI / 2));
    const halo = new THREE.Mesh(ringGeometry, material(new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0, depthWrite: false })));
    halo.position.set(ORACLE_SPOT.x, oy + .06, ORACLE_SPOT.z); root.add(halo);
    let shown = '';
    let breath = 0;
    return {
      site, root, reach: 140,
      tick(time, dt) {
        const riddle = game.current, key = riddle ? 'r' + game.riddle : game.solved ? 'done' : 'sleep';
        if (key !== shown) { shown = key; plaques.forEach((pl, i) => pl.draw(riddle ? riddle.options[i]! : game.solved ? ['MERRY', 'WINTER', 'LIGHT'][i]! : '')); }
        const awake = !!riddle;
        const haloMaterial = halo.material as THREE.MeshBasicMaterial;
        haloMaterial.opacity += ((awake ? .55 + Math.sin(time * 3) * .15 : 0) - haloMaterial.opacity) * Math.min(1, dt * 3);
        halo.scale.setScalar(1 + Math.sin(time * 1.5) * .04);
        plaques.forEach((pl, i) => pl.flash(time - game.wrongAt < .6 && i === lastWrong ? 'wrong' : time - game.answeredAt < .8 && riddle && i === ORACLE_RIDDLES[game.riddle - 1]?.answer ? 'right' : undefined));
        if (awake && Math.random() < dt * 16) {
          const a = Math.random() * Math.PI * 2, r = 1.1 + Math.random() * .6;
          effects.flakes.emit({ ...toWorld(root, ORACLE_SPOT.x + Math.cos(a) * r, oy + .4 + Math.random() * 2, ORACLE_SPOT.z + Math.sin(a) * r),
            vx: -Math.sin(a) * 1.2 * scale, vy: .5 * scale, vz: Math.cos(a) * 1.2 * scale, life: 1.6, size: .2 * scale, colour: 0xeaf8ff, spin: 3, drag: .5 });
        }
        if (!awake && time > breath) {
          breath = time + 3.4;
          const muzzle = toWorld(root, ORACLE_SPOT.x, oy + 2.0, ORACLE_SPOT.z + .9);
          effects.burst(effects.puffs, muzzle, 4, { speed: .5, up: .3, life: 1.6, size: .2, colours: [0xeaf8ff], drag: 1.2, grow: 2 });
        }
      },
      cue(cue, local) {
        if (cue.type === 'answer') { effects.burst(effects.stars, cue.position, 26, { speed: 4.5, up: 2, life: 1.3, size: .26, colours: [0xbfeaff, 0xffffff, 0xffd36e], gravity: 3, drag: 1.4, spin: 4 }); effects.musicNotes(cue.position, 0xbfeaff, 3); }
        if (cue.type === 'wrong') {
          lastWrong = ORACLE_PILLARS.findIndex(p => Math.hypot(p.x - local.x, p.z - local.z) < 1);
          effects.burst(effects.glints, cue.position, 18, { speed: 3, life: .7, size: .14, colours: [0x9fd8ff, 0xffffff], gravity: 5, drag: 1 });
        }
        if (cue.type === 'start') effects.burst(effects.flakes, toWorld(root, ORACLE_SPOT.x, oy + 2.2, ORACLE_SPOT.z), 30, { speed: 4, life: 1.6, size: .22, colours: [0xeaf8ff, 0xbfeaff], drag: 1.6, spin: 3 });
      },
    };
  }
  let lastWrong = -1;
  /** A frosted silver plaque that shows one answer. Canvas lettering, so it is skipped headless. */
  function plaque(root: THREE.Group, x: number, y: number, z: number, rim: number): { draw(text: string): void; flash(state?: 'right' | 'wrong'): void } {
    if (typeof document === 'undefined') return { draw() {}, flash() {} };
    const canvas = document.createElement('canvas'); canvas.width = 384; canvas.height = 240;
    const context = canvas.getContext('2d');
    if (!context) return { draw() {}, flash() {} };
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    const face = material(new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    resources.add(texture);
    const panel = mesh(root, new THREE.PlaneGeometry(.72, .45), face, 'oracle-plaque');
    panel.position.set(x, y, z);
    const rimColour = '#' + rim.toString(16).padStart(6, '0');
    let state: 'right' | 'wrong' | undefined;
    return {
      draw(text: string) {
        const w = canvas.width, h = canvas.height;
        const gradient = context.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, '#2b3f6e'); gradient.addColorStop(1, '#1a2748');
        context.fillStyle = gradient; context.fillRect(0, 0, w, h);
        context.strokeStyle = rimColour; context.lineWidth = 10; context.strokeRect(8, 8, w - 16, h - 16);
        context.strokeStyle = 'rgba(220, 240, 255, .35)'; context.lineWidth = 2; context.strokeRect(22, 22, w - 44, h - 44);
        context.textAlign = 'center'; context.textBaseline = 'middle';
        if (!text) {
          // Asleep: a frosted six-armed snowflake.
          context.strokeStyle = 'rgba(220, 244, 255, .85)'; context.lineWidth = 6; context.lineCap = 'round';
          for (let i = 0; i < 6; i++) {
            const a = i / 6 * Math.PI * 2, cx = w / 2, cy = h / 2, r = 70;
            context.beginPath(); context.moveTo(cx, cy); context.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); context.stroke();
            for (const side of [-1, 1]) {
              context.beginPath(); context.moveTo(cx + Math.cos(a) * r * .55, cy + Math.sin(a) * r * .55);
              context.lineTo(cx + Math.cos(a) * r * .55 + Math.cos(a + side * .8) * 24, cy + Math.sin(a) * r * .55 + Math.sin(a + side * .8) * 24); context.stroke();
            }
          }
        } else {
          let size = 64;
          context.font = `bold ${size}px Georgia, serif`;
          while (context.measureText(text.toUpperCase()).width > w - 70 && size > 24) { size -= 2; context.font = `bold ${size}px Georgia, serif`; }
          context.fillStyle = '#eaf8ff'; context.shadowColor = 'rgba(120, 200, 255, .9)'; context.shadowBlur = 14;
          context.fillText(text.toUpperCase(), w / 2, h / 2 + 4);
          context.shadowBlur = 0;
        }
        texture.needsUpdate = true;
      },
      flash(next) {
        if (next === state) return;
        state = next;
        face.color.setHex(next === 'wrong' ? 0xff8a8a : next === 'right' ? 0xfff2b0 : 0xffffff);
      },
    };
  }

  /* ───────────── 10. Starlight for the Sleigh ───────────── */
  function mirrorsRig(game: MirrorsGame): Rig {
    const site = game.site, root = newRoot(site), cell = game.cell, half = BEAM_SIZE * cell / 2, floor = kit();
    for (let y = 0; y < BEAM_SIZE; y++) for (let x = 0; x < BEAM_SIZE; x++) {
      const c = game.centre({ x, y });
      floor.box(c.x, .03, c.z, cell - .07, .1, cell - .07, mix(W.iceDeep, W.frost, .45 + hash01(x * 5 + y * 11) * .35));
      floor.add(new THREE.BoxGeometry(cell * .5, .01, .03).rotateY(hash01(x + y * 7) * 3), 0xffffff, c.x + (hash01(x * 3 + y) - .5) * .5, .085, c.z + (hash01(y * 3 + x) - .5) * .5, .3);
    }
    snowDrift(floor, half + .2, half + 1.6, .2, 7);
    finish(floor, root, site, 'starlight-ice-floor', true);
    const k = kit();
    BEAM_ROCKS.forEach((r, i) => { const c = game.centre(r); iceRock(k, c.x, groundLocal(site, c.x, c.z) + .08, c.z, i * 2.3 + 1); });
    const parts = mirrorParts(); geometries.add(parts.face);
    const faces = BEAM_MIRRORS.map((m, i) => {
      const c = game.centre(m), y = groundLocal(site, c.x, c.z) + .08;
      k.adopt(parts.post.clone().translate(c.x, y, c.z));
      const face = new THREE.Mesh(parts.face, paint); face.castShadow = true; face.position.set(c.x, y + 1.0, c.z); root.add(face);
      return { face, from: 0, to: 0, at: -9, i };
    });
    parts.post.dispose();
    // The fallen star shard that gives the light, and the sleigh star that waits for it.
    const source = game.centre({ x: -1, y: 4 }), target = game.centre({ x: 4, y: -1 });
    const sy = groundLocal(site, source.x, source.z), ty = groundLocal(site, target.x, target.z);
    k.cylinder(source.x, sy + .35, source.z, .45, .55, .7, W.stone, 8);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.rod([source.x, sy + .6, source.z], [source.x + Math.sin(a) * .45, sy + 1.2, source.z + Math.cos(a) * .45], .05, W.silver, 5); }
    k.cylinder(target.x, ty + .5, target.z, .32, .45, 1.0, W.stone, 8);
    k.cylinder(target.x, ty + 1.02, target.z, .42, .38, .08, PALETTE.gold, 12, .3);
    sign(k, root, site, 'STARLIGHT FOR THE SLEIGH', -2.3, half + 1.9, 0, 2.6);
    finish(k, root, site, 'starlight-set');
    const shard = mesh(root, new THREE.OctahedronGeometry(.34, 0).scale(1, 1.5, 1), lit, 'star-shard');
    shard.position.set(source.x, sy + 1.0, source.z);
    const star = mesh(root, bigStarGeometry(.55), dim, 'sleigh-star', true);
    star.position.set(target.x, ty + 1.75, target.z);
    const column = mesh(root, new THREE.CylinderGeometry(.35, .7, 60, 20, 1, true).translate(0, 30, 0), iceShaft, 'sleigh-star-beam');
    column.position.set(target.x, ty + 1.75, target.z); column.visible = false;
    const coreGeometry = geometry(new THREE.BoxGeometry(.07, .07, 1)), glowGeometry = geometry(new THREE.BoxGeometry(.3, .3, 1));
    const segments = Array.from({ length: 12 }, () => {
      const core = new THREE.Mesh(coreGeometry, beamCore), sheath = new THREE.Mesh(glowGeometry, beamGlow);
      core.visible = sheath.visible = false; root.add(core, sheath); return { core, sheath };
    });
    let traced: typeof game.trace | undefined;
    let solvedAt = -9;
    const path: Array<{ a: THREE.Vector3; b: THREE.Vector3; length: number }> = [];
    return {
      site, root, reach: 150,
      tick(time, dt) {
        faces.forEach(f => {
          const state = game.states[f.i] ?? 0, want = state === 0 ? Math.PI * .75 : Math.PI * .25;
          if (Math.abs(want - f.to) > 1e-3) { f.from = f.face.rotation.y || want; f.to = want; f.at = time; }
          const u = ease((time - f.at) / .35);
          f.face.rotation.y = f.from + (f.to - f.from) * u;
          f.face.material = game.trace.mirrors.includes(f.i) ? lit : paint;
        });
        if (traced !== game.trace) {
          traced = game.trace; path.length = 0;
          for (let i = 1; i < traced.points.length; i++) {
            const pa = traced.points[i - 1]!, pb = traced.points[i]!;
            const a = game.centre(pa), b = game.centre(pb);
            const ya = Math.max(groundLocal(site, a.x, a.z), groundLocal(site, b.x, b.z)) + 1.0;
            path.push({ a: new THREE.Vector3(a.x, ya, a.z), b: new THREE.Vector3(b.x, ya, b.z), length: Math.hypot(b.x - a.x, b.z - a.z) });
          }
          if (traced.solved) solvedAt = time;
        }
        segments.forEach((s, i) => {
          const seg = path[i];
          s.core.visible = s.sheath.visible = !!seg;
          if (!seg) return;
          for (const m of [s.core, s.sheath]) {
            m.position.lerpVectors(seg.a, seg.b, .5);
            m.rotation.y = Math.atan2(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
          }
          s.core.scale.set(1, 1, seg.length);
          s.sheath.scale.set(1 + Math.sin(time * 9 + i) * .15, 1 + Math.sin(time * 9 + i) * .15, seg.length);
        });
        if (path.length && Math.random() < dt * 40) {
          const seg = path[Math.floor(Math.random() * path.length)]!, u = Math.random();
          effects.glints.emit({ ...toWorld(root, seg.a.x + (seg.b.x - seg.a.x) * u, seg.a.y, seg.a.z + (seg.b.z - seg.a.z) * u), vy: .3 * scale, life: .6, size: .09 * scale, colour: 0xeafcff, twinkle: 24 });
        }
        const end = path[path.length - 1];
        if (end && game.trace.end === 'rock' && Math.random() < dt * 20) {
          effects.glints.emit({ ...toWorld(root, end.b.x, end.b.y, end.b.z), vx: (Math.random() - .5) * 2 * scale, vy: Math.random() * 2 * scale, vz: (Math.random() - .5) * 2 * scale,
            life: .5, size: .1 * scale, colour: 0xbfeaff, gravity: 3 * scale });
        }
        const won = game.status === 'won';
        star.material = won || game.trace.solved ? lit : dim;
        star.rotation.y = time * (won ? 1.2 : .3);
        star.scale.setScalar(won ? 1.25 + Math.sin(time * 3) * .06 : 1);
        column.visible = won;
        column.scale.set(1, Math.min(1, (time - solvedAt) / 1.2 + (solvedAt < 0 ? 1 : 0)), 1);
        shard.rotation.y = time * .9; shard.scale.setScalar(1 + Math.sin(time * 4) * .08);
      },
      cue(cue) {
        if (cue.type === 'turn') effects.burst(effects.glints, cue.position, 16, { speed: 2.6, up: 1, life: .7, size: .12, colours: [0xeafcff, 0xbfeaff], gravity: 3, drag: 1.5 });
        if (cue.type === 'solve') {
          effects.starBurst(toWorld(root, target.x, ty + 1.8, target.z), [0xffd36e, 0xffffff, 0xbfeaff], 40, 7);
          for (let i = 0; i < 20; i++) effects.glints.emit({ ...toWorld(root, target.x, ty + 2 + i * .6, target.z), vy: 6 * scale, life: 1.6, size: .2 * scale, colour: 0xeafcff, twinkle: 12 });
        }
      },
    };
  }

  /* ───────────── Gift pedestals ───────────── */
  const pedestals = new Map<WonderId, { root: THREE.Group; left: THREE.Mesh; right: THREE.Mesh; beam: THREE.Mesh }>();
  const twinkles = new Map<WonderId, number>();
  const beamGeometry = geometry(new THREE.CylinderGeometry(.8, 1.05, 22, 24, 1, true).translate(0, 11, 0));
  const pedestal = (game: WonderGame) => {
    let p = pedestals.get(game.id);
    if (p) return p;
    const site = game.site, [a, b] = site.rewards, spot = game.giftSpot, onPlinth = site.kind === 'maze';
    const parts = giftPedestalGeometry(KIND_WRAP[WONDER_REWARDS[a].kind], KIND_WRAP[WONDER_REWARDS[b].kind]);
    const rig = rigs.find(r => r.site.id === game.id);
    const root = new THREE.Group(); root.name = 'wonder-gift-' + game.id;
    (rig?.root ?? group).add(root);
    root.position.set(spot.x, groundLocal(site, spot.x, spot.z) + (onPlinth ? .62 : 0), spot.z);
    const dais = mesh(root, parts.dais, paint, 'gift-dais'); dais.visible = !onPlinth;
    const left = mesh(root, parts.left, lit, 'gift-left', true), right = mesh(root, parts.right, lit, 'gift-right', true);
    const beam = new THREE.Mesh(beamGeometry, shaft); beam.position.y = .2; root.add(beam);
    p = { root, left, right, beam };
    pedestals.set(game.id, p);
    return p;
  };

  /* ───────────── Keepsake decor ───────────── */
  interface DecorRig { root: THREE.Group; tick(time: number, dt: number, near: number): void }
  const decor = new Map<DecorId, DecorRig>();
  const celebrate = new Set<DecorId>();
  const decorRig = (id: DecorId): DecorRig | undefined => {
    const existing = decor.get(id);
    if (existing) return existing;
    const spot = DECOR_SPOTS[id], rig = rigs.find(r => r.site.id === spot.wonder);
    if (!rig) return;
    const site = rig.site, root = new THREE.Group(); root.name = 'wonder-decor-' + id;
    root.position.set(spot.x, groundLocal(site, spot.x, spot.z), spot.z); root.rotation.y = spot.yaw; rig.root.add(root);
    let tick: DecorRig['tick'] = () => {};
    if (id === 'music-box-carousel') {
      const parts = carouselParts();
      mesh(root, parts.base, paint, 'carousel-base');
      const turning = mesh(root, parts.turning, paint, 'carousel-turning', true);
      let spin = 0, tune = 0;
      tick = (time, dt, near) => {
        spin += dt * (near < 10 ? .75 : .3);
        if (near < 10 && time > tune) { tune = time + 7.5; sound('wonder-music-box', toWorld(root, 0, 2, 0), .8); }
        turning.rotation.y = spin; turning.position.y = Math.sin(time * 1.6) * .03;
        if (near < 10 && Math.random() < dt * 1.2) effects.musicNotes(toWorld(root, Math.sin(spin) * 1.6, 3.2, Math.cos(spin) * 1.6), MERRY_BULBS[Math.floor(time) % MERRY_BULBS.length]!, 1);
      };
    } else if (id === 'gingerbread-cottage') {
      mesh(root, cottageGeometry(), paint, 'gingerbread-cottage', true);
      let puff = 0;
      tick = time => {
        if (time > puff) { puff = time + .6; effects.puffs.emit({ ...toWorld(root, .6, 3.0, -.3), vy: .6 * scale, vx: .15 * scale, life: 2.4, size: .2 * scale, colour: 0xe6e6ec, grow: 2, drag: .5 }); }
      };
    } else if (id === 'nutcracker-guards') {
      const parts = nutcrackerParts(), dock = rig as Rig, edge = DOCK_SIZE * ((wonders.game<DockGame>('dock-shuffle')?.cell) ?? 1.8) / 2;
      root.position.set(0, 0, 0); root.rotation.y = 0;
      geometries.add(parts.body); geometries.add(parts.arm);
      const guards = [-1, 1].map(side => {
        const holder = new THREE.Group(); holder.position.set(side * (edge - .4), groundLocal(dock.site, side * (edge - .4), edge + 1.2), edge + 1.2);
        holder.scale.x = side; root.add(holder);
        const body = new THREE.Mesh(parts.body, paint); body.castShadow = true; holder.add(body);
        const shoulder = new THREE.Group(); shoulder.position.copy(parts.shoulder); holder.add(shoulder);
        const arm = new THREE.Mesh(parts.arm, paint); arm.castShadow = true; shoulder.add(arm);
        return { holder, shoulder, raise: 0 };
      });
      let saluting = false;
      tick = (_time, dt, near) => {
        if ((near < 7) !== saluting) { saluting = near < 7; if (saluting) sound('wonder-knock', toWorld(root, 0, 2, edge + 1.2), .55); }
        guards.forEach(g => {
          g.raise += ((near < 7 ? 1 : 0) - g.raise) * Math.min(1, dt * 4);
          g.shoulder.rotation.x = -g.raise * 2.55; g.shoulder.rotation.z = g.raise * .35;
        });
      };
    } else if (id === 'ice-reindeer') {
      mesh(root, iceReindeerGeometry(), paint, 'ice-reindeer', true);
      tick = (_time, dt) => {
        if (Math.random() < dt * 3) effects.glints.emit({ ...toWorld(root, (Math.random() - .5) * 1.6, .7 + Math.random() * 1.8, (Math.random() - .5) * 2), life: .9, size: .09 * scale, colour: 0xffffff, twinkle: 20 });
      };
    } else if (id === 'giant-snow-globe') {
      const parts = snowGlobeParts();
      mesh(root, parts.base, paint, 'snow-globe-base', true);
      const dome = mesh(root, parts.glass, glass, 'snow-globe-glass'); dome.position.y = parts.centreY; dome.renderOrder = 2;
      const flakes = new THREE.InstancedMesh(geometry(snowflakeGeometry(.07)), material(new THREE.MeshBasicMaterial({ color: 0xffffff })), 60);
      flakes.frustumCulled = false; root.add(flakes);
      const pose = new THREE.Object3D();
      let swirl = 0;
      tick = (time, dt, near) => {
        swirl += ((near < 4 ? 1 : .15) - swirl) * Math.min(1, dt * 1.5);
        for (let i = 0; i < 60; i++) {
          const r = (.2 + hash01(i) * .95) * parts.radius * .9, a = hash01(i * 3) * Math.PI * 2 + time * (.25 + swirl * .9) * (1.3 - r / parts.radius);
          const fall = (hash01(i * 7) + time * (.05 + .1 * (1 - swirl))) % 1;
          const y = parts.centreY - .2 + (swirl > .5 ? Math.sin(time * 1.3 + i) * .9 : (1 - fall) * 1.8 - .7);
          pose.position.set(Math.cos(a) * r, Math.min(y, parts.centreY + Math.sqrt(Math.max(0, parts.radius * parts.radius * .8 - r * r))), Math.sin(a) * r);
          pose.rotation.set(time + i, a, 0); pose.scale.setScalar(.8 + hash01(i * 11) * .6); pose.updateMatrix(); flakes.setMatrixAt(i, pose.matrix);
        }
        flakes.instanceMatrix.needsUpdate = true;
      };
    } else if (id === 'lantern-arch') {
      const arch = mesh(root, lanternArchGeometry(), paint, 'lantern-arch', true);
      let under = false;
      tick = (_time, dt, near) => {
        if ((near < 3.4) !== under) { under = near < 3.4; if (under) sound('wonder-sparkle', toWorld(root, 0, 2.5, 0), .4, 2); }
        arch.material = near < 3.4 ? lit : paint;
        if (near < 3.4 && Math.random() < dt * 6) effects.glints.emit({ ...toWorld(root, (Math.random() - .5) * 3, 1.5 + Math.random() * 1.6, 0), vy: .3 * scale, life: 1, size: .08 * scale, colour: 0xffc47a, twinkle: 14 });
      };
    } else if (id === 'north-star-beacon') {
      mesh(root, beaconGeometry(), paint, 'beacon-mast', true);
      const star = mesh(root, bigStarGeometry(1.0), lit, 'beacon-star', true); star.position.y = 6.3;
      const beam = mesh(root, new THREE.CylinderGeometry(.6, 1.3, 70, 20, 1, true).translate(0, 35, 0), shaft, 'beacon-beam'); beam.position.y = 6.3;
      tick = (time, dt) => {
        star.rotation.y = time * .8; star.scale.setScalar(1 + Math.sin(time * 2) * .05);
        beam.visible = darkness > .25;
        if (Math.random() < dt * 4) effects.glints.emit({ ...toWorld(root, (Math.random() - .5) * 1.4, 6.3 + (Math.random() - .5) * 1.4, (Math.random() - .5) * 1.4), life: .8, size: .14 * scale, colour: 0xfff1b0, twinkle: 16 });
      };
    }
    root.updateMatrixWorld(true);
    if (celebrate.delete(id)) { effects.starBurst(toWorld(root, 0, 1.5, 0), undefined, 40, 6); effects.confettiBurst(toWorld(root, 0, 1.5, 0), 40, 6); }
    const out = { root, tick };
    decor.set(id, out);
    return out;
  };

  /* ───────────── The frame ───────────── */
  let lastTime = -1, darkness = 0, visibleDecor = '', allowance = 1;
  function update(frame: WonderFrame): void {
    group.visible = frame.active;
    if (!frame.active) { if (lastTime >= 0) effects.clear(); lastTime = -1; return; }
    const time = frame.time, dt = lastTime < 0 ? 0 : THREE.MathUtils.clamp(time - lastTime, 0, .1);
    lastTime = time;
    clock.value = frame.reducedMotion ? 0 : time;
    darkness = nightAmount(frame.phase);
    glow.value = .25 + .8 * darkness; litGlow.value = 1.15 + .9 * darkness;
    shaft.opacity = .35 + .5 * darkness; iceShaft.opacity = .3 + .55 * darkness;
    group.updateMatrixWorld();
    cull(frame.view);
    for (const rig of rigs) if (rig.root.visible) rig.tick(time, dt, frame);
    // Pedestals glow while a gift waits; the two parcels float and turn.
    for (const game of wonders.games) {
      const waiting = wonders.ledger.waiting.includes(game.id);
      if (!waiting && !pedestals.has(game.id)) continue;
      const p = pedestal(game);
      p.root.visible = waiting;
      if (!waiting) continue;
      p.left.position.set(-.38, .42 + Math.sin(time * 2) * .08, 0); p.left.rotation.y = time * .7;
      p.right.position.set(.38, .42 + Math.sin(time * 2 + Math.PI) * .08, 0); p.right.rotation.y = -time * .7;
      p.beam.rotation.y = time * .3;
      if (time > (twinkles.get(game.id) ?? 0)) {
        twinkles.set(game.id, time + 5.5);
        const at = p.root.getWorldPosition(vec);
        if (Math.hypot(frame.player.x - at.x, frame.player.z - at.z) < 16 * scale) sound('wonder-sparkle', { x: at.x, y: at.y, z: at.z }, .24, 5);
      }
      if (p.root.parent?.visible && Math.random() < dt * 10) {
        const at = p.root.localToWorld(vec.set((Math.random() - .5) * 1.6, Math.random() * 3, (Math.random() - .5) * 1.6));
        effects.glints.emit({ x: at.x, y: at.y, z: at.z, vy: 1.4 * scale, life: 1.4, size: .1 * scale, colour: Math.random() < .6 ? 0xffd36e : 0xffffff, twinkle: 14 });
      }
    }
    const owned = wonders.ledger.decor;
    const key = owned.join(',');
    if (key !== visibleDecor) { visibleDecor = key; for (const id of owned) decorRig(id); }
    for (const [id, rig] of decor) {
      rig.root.visible = owned.includes(id);
      if (!rig.root.visible || !rig.root.parent?.visible) continue;
      const at = rig.root.getWorldPosition(vec);
      rig.tick(time, dt, Math.hypot(frame.player.x - at.x, frame.player.z - at.z) / scale);
    }
    const playerFrame: PlayerFrame = { time, dt, player: frame.player, heading: frame.heading, size: frame.size, grounded: frame.grounded,
      reducedMotion: frame.reducedMotion, dark: darkness };
    lastPlayer = playerFrame;
    effects.update(playerFrame, wonders.effects, wonders.ledger.aura, true);
  }
  let lastPlayer: PlayerFrame | undefined;

  function cue(c: WonderCue): void {
    if (!group.visible) return;
    const rig = rigs.find(r => r.site.id === c.id);
    if (rig?.cue) rig.cue(c, toLocal(rig.site, c.position.x, c.position.y, c.position.z, new THREE.Vector3()));
    switch (c.type) {
      case 'solve': case 'replay':
        effects.starBurst(c.position, undefined, c.type === 'solve' ? 60 : 30, 7.5);
        effects.confettiBurst(c.position, c.type === 'solve' ? 70 : 30, 7);
        break;
      case 'gift': {
        if (c.reward && WONDER_REWARDS[c.reward].kind === 'decor') celebrate.add(c.reward as DecorId);
        const p = pedestals.get(c.id);
        const at = p ? p.root.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(c.position.x, c.position.y, c.position.z);
        effects.starBurst({ x: at.x, y: at.y + .8 * scale, z: at.z }, [0xffd36e, 0xffffff, 0xc9a0ff], 50, 6);
        effects.confettiBurst({ x: at.x, y: at.y + .8 * scale, z: at.z }, 60, 6);
        break;
      }
      case 'treat': {
        if (c.treat === 'christmas-crackers') { effects.confettiBurst({ ...c.position, y: c.position.y + .6 * scale }, 70, 7); effects.starBurst(c.position, undefined, 20, 5); }
        else if (c.treat === 'snow-globe-shaker') effects.burst(effects.flakes, c.position, 40, { speed: 6, up: 2, life: 1.6, size: .3, colours: [0xffffff, 0xdff4ff], drag: 1.8, spin: 4 });
        else if (c.treat === 'wishing-star') effects.starBurst({ ...c.position, y: c.position.y + 1 * scale }, [0xfff1b0, 0x9fdcff, 0xffffff], 30, 5);
        else effects.sparkle(c.position, undefined, 24, 3.5);
        break;
      }
      case 'round': effects.burst(effects.stars, c.position, 24, { speed: 4, up: 1.5, life: 1.1, size: .22, colours: [0xffd36e, 0xffffff], drag: 2, ring: true, spin: 4 }); break;
      case 'start': effects.burst(effects.flakes, c.position, 16, { speed: 3, up: 1.2, life: 1.2, size: .2, colours: [0xffffff, 0xdff4ff], drag: 1.8, spin: 3 }); break;
      case 'fail': effects.burst(effects.puffs, c.position, 8, { speed: 1.2, up: .8, life: 1.2, size: .3, colours: [0xc6ccd8, 0xa9b1c0], drag: 1.6, grow: 1.4 }); break;
      case 'wrong': if (c.id !== 'frost-oracle') effects.burst(effects.puffs, c.position, 5, { speed: 1, up: .5, life: .8, size: .2, colours: [0xb8c4d6], drag: 2 }); break;
      default: break;
    }
  }

  function bleat(): void {
    if (group.visible && lastPlayer) effects.bleat(lastPlayer, wonders.ledger.aura);
  }

  function dispose(): void {
    group.removeFromParent();
    effects.dispose();
    geometries.forEach(g => g.dispose());
    resources.forEach(r => r.dispose());
    group.clear();
  }

  /** Under budget pressure distant sets step in, as the festival decor does. A set in play
   * and everything within 30 m of the camera always stays. */
  function cull(view: Vec3): void {
    const k = allowance >= .8 ? 1 - 2.4 * (1 - allowance) : .52 - 1.2 * (.8 - allowance);
    for (const rig of rigs) {
      const d = Math.hypot(view.x - rig.site.position.x, view.z - rig.site.position.z);
      const reach = Math.max(30, rig.reach * k);
      rig.root.visible = wonders.game(rig.site.id)?.status === 'running' || d < rig.site.radius + rig.site.arena + reach * scale;
    }
  }
  function updateCulling(view: Vec3, detailScale = 1): void {
    allowance = Number.isFinite(detailScale) ? THREE.MathUtils.clamp(detailScale, .5, 1) : 1;
    if (group.visible) cull(view);
  }

  return { group, update, updateCulling, cue, bleat, dispose };
}

