import { copperClawColliders } from './copper-claw';
import { vergeLampColliders } from './verge-lamps';
import { mountainShelfRoots } from './mountain-bedrock';
import RAPIER from '@dimforge/rapier3d-compat';
import type {
  ColliderBuild, ColliderDescriptor, HeightfieldColliderDescriptor, IslandData, PropColliderDescriptor, PropDescriptor,
} from './types';
import { makeDamColliderDescriptors } from './the-dam';
import { makeGradedBridgeColliders, makeLocalStreets } from './roads';
import { neighborhoodPaving } from './visual-neighborhoods';
import { surfaceTrailBanks } from './route-terrain';
import { roadRibbonData } from './road-ribbons';
import { downtownVergeData, downtownFrontageData } from './downtown-verge';
import { hoofingtonVergeData } from './hoofington-verge';
import { hoofingtonFieldStacks } from './hoofington-entrances';
import { accessSlabs } from './access-path';
import { BOARDWALK_BERTH_ID, BOARDWALK_SHORE_GUARD_ID, BOARDWALK_SHORE_ID, boardwalkBerths, boardwalkShoreEntry,
  boardwalkWheelSupports } from './boardwalk';
import { pinesLogEntryColliders } from './pines-log-access';
import { LIGHTHOUSE_ACCESS_GUARD_ID, LIGHTHOUSE_ACCESS_ID, LIGHTHOUSE_DOCK_LANDING, keeperCottagePierColliders, lighthouseAccess, lighthouseDockGuard, lighthouseDockLanding,
  lighthouseFoundationDepth, lighthouseGuards, lighthouseModelY, lighthouseUpperColliders } from './lighthouse-access';
import { gridSample } from './terrain';
import siloMesh from './silo-collision.json';
import mountainCave from './mountain-cave-collision.json';
import lookoutMesh from './lookout-collision.json';
import { lookoutFootings } from './lookout-footings';
import { seaCaveRim } from './sea-cave-rim';
import { LANTERN_HEIGHT } from './lantern';

function siloCollider(prop: PropDescriptor): PropColliderDescriptor {
  // Same centred fit as the sourced district mesh. Preserve the wall facets,
  // raised bands, pipe, ladder and roof as a single continuous contact surface.
  const { size } = prop;
  const scale = [size.x * .96, size.y * .98, size.z * .96];
  const vertices = Float32Array.from(siloMesh.positions, (n, i) => n / siloMesh.units * scale[i % 3]!);
  return { id: prop.id, shape: 'trimesh', transform: prop.transform, size, body: prop.body,
    vertices, indices: Uint32Array.from(siloMesh.triangles) };
}

function lookoutCollider(prop: PropDescriptor): PropColliderDescriptor {
  // Baked from the same 98%-fitted GLB used by the renderer. The original
  // solid box filled the tower interior and made its deck inaccessible.
  const scale = [prop.size.x, prop.size.y, prop.size.z];
  const vertices = Float32Array.from(lookoutMesh.positions, (n, i) => n / lookoutMesh.units * scale[i % 3]!);
  return { id: prop.id, shape: 'trimesh', transform: prop.transform, size: prop.size, body: prop.body,
    vertices, indices: Uint32Array.from(lookoutMesh.triangles) };
}

function lookoutLadder(prop: PropDescriptor): PropColliderDescriptor {
  const { position, rotationY } = prop.transform;
  // Extend below the base so uneven ground cannot leave a gap under the ladder.
  const belowBase = prop.size.y * 4 / 24;
  const height = prop.size.y * 17.25 / 24 + belowBase;
  // Keep the goat clear of the projecting floor lip while it crests the deck.
  const offset = prop.size.z * 4.6 / 9;
  return {
    id: prop.id + '-ladder', shape: 'cuboid', body: prop.body, climbEffortScale: .2,
    transform: { position: { x: position.x + Math.sin(rotationY) * offset,
      y: position.y - prop.size.y / 2 - belowBase + height / 2,
      z: position.z + Math.cos(rotationY) * offset }, rotationY },
    size: { x: prop.size.x * 2.2 / 9, y: height, z: prop.size.z * .15 / 9 },
  };
}

function hull(prop: PropDescriptor): Float32Array {
  const { x, y, z } = prop.size;
  if (prop.kind === 'ramp') {
    // A genuine sloping, climbable six-vertex wedge (low end at local -Z).
    return new Float32Array([
      -x / 2, -y / 2, -z / 2,  x / 2, -y / 2, -z / 2,
      -x / 2, -y / 2, z / 2,   x / 2, -y / 2, z / 2,
      -x / 2, y / 2, z / 2,    x / 2, y / 2, z / 2,
    ]);
  }
  // Rock: irregular faceted boulder, never a deceptively huge axis-aligned cube.
  return new Float32Array([
    -x * 0.5, -y * 0.4, -z * 0.35,
     x * 0.45, -y * 0.48, -z * 0.42,
    -x * 0.46, -y * 0.45, z * 0.39,
     x * 0.45, -y * 0.38, z * 0.43,
    -x * 0.25, y * 0.39, -z * 0.29,
     x * 0.27, y * 0.47, -z * 0.2,
    -x * 0.31, y * 0.31, z * 0.27,
     x * 0.19, y * 0.49, z * 0.23,
  ]);
}

type CavePoint = readonly [x: number, y: number, z: number];
type CaveBlock = readonly [part: string, min: CavePoint, max: CavePoint];

// The sea cave's straight interior passage under its irregular rock shell.
// Y is measured from the descriptor centre (the renderer starts at its floor).
const SEA_CAVE_BLOCKS: readonly CaveBlock[] = [
  ['floor', [-.51, -.64, -.55], [.51, -.50, .54]],
  ['left-liner', [-.335, -.47, -.43], [-.265, .15, .07]],
  ['right-liner', [.265, -.47, -.43], [.335, .15, .07]],
];

function mountainCaveColliders(prop: PropDescriptor): PropColliderDescriptor[] {
  const scale = [prop.size.x, prop.size.y, prop.size.z];
  return (['arch', 'rear'] as const).map(part => {
    const mesh = mountainCave[part];
    return {
      id: part === 'rear' ? prop.id : prop.id + '-arch',
      shape: 'trimesh', size: prop.size, body: prop.body, transform: prop.transform,
      vertices: Float32Array.from(mesh.positions, (n, i) => n * scale[i % 3]! / mountainCave.units),
      indices: Uint32Array.from(mesh.triangles),
    };
  });
}

function seaCaveColliders(prop: PropDescriptor): PropColliderDescriptor[] {
  const { position, rotationY } = prop.transform;
  const { size } = prop;
  const cos = Math.cos(rotationY), sin = Math.sin(rotationY);
  const passage = SEA_CAVE_BLOCKS.map(([part, min, max]): PropColliderDescriptor => {
    const x = (min[0] + max[0]) * size.x / 2;
    const y = (min[1] + max[1]) * size.y / 2;
    const z = (min[2] + max[2]) * size.z / 2;
    return {
      id: prop.id + '-' + part, shape: 'cuboid', body: prop.body,
      transform: {
        position: { x: position.x + cos * x + sin * z, y: position.y + y,
          z: position.z - sin * x + cos * z },
        rotationY,
      },
      size: { x: (max[0] - min[0]) * size.x, y: (max[1] - min[1]) * size.y,
        z: (max[2] - min[2]) * size.z },
    };
  });
  const rim = seaCaveRim(size);
  rim.translate(0, -size.y / 2, 0);
  const positions = rim.getAttribute('position');
  const shell: PropColliderDescriptor = { id: prop.id + '-rock-rim', shape: 'trimesh', body: prop.body,
    transform: prop.transform, size,
    vertices: new Float32Array(positions.array), indices: Uint32Array.from({ length: positions.count }, (_, i) => i) };
  rim.dispose();
  return [...passage, shell];
}

/** Shared primitive for ordinary scenery, including outer-street lots. */
export function sceneryCollider(prop: PropDescriptor): PropColliderDescriptor {
  const size = { ...prop.size };
  let transform = prop.transform;
  if (prop.kind === 'tree-pine' || prop.kind === 'tree-oak') {
    size.z = size.x = Math.min(1.8, prop.size.x * .4);
  } else if (prop.kind === 'lamp') {
    size.z = size.x = Math.min(.76, prop.size.x);
    size.y = LANTERN_HEIGHT;
    const base = transform.position.y - prop.size.y / 2;
    transform = { ...transform, position: { ...transform.position, y: base + size.y / 2 } };
  }
  const shape = prop.kind === 'ramp' ? 'convex' : prop.shape;
  return { id: prop.id, shape, transform, size, body: prop.body,
    ...(prop.restitution === undefined ? {} : { restitution: prop.restitution }),
    ...(shape === 'convex' ? { vertices: hull(prop) } : {}) };
}

/** Plain geometry for the Rapier adapter and for debugging/integration. */
export function makeColliderDescriptors(island: IslandData): ColliderDescriptor[] {
  return [makeHeightfieldCollider(island), ...makePropColliderDescriptors(island), ...mountainShelfRoots(island), ...vergeLampColliders(island), ...copperClawColliders(island), ...fieldStackColliders(island)];
}

export function makeHeightfieldCollider(island: IslandData): HeightfieldColliderDescriptor {
  const n = island.resolution;
  // Rapier's heightfield buffer is column-major; the public height grid is row-major.
  const rapierHeights = new Float32Array(n * n);
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    rapierHeights[x * n + z] = island.heights[z * n + x]!;
  }
  return {
    shape: 'heightfield', rows: n - 1, cols: n - 1, heights: rapierHeights,
    scale: { x: island.size, y: 1, z: island.size },
    position: { x: 0, y: 0, z: 0 },
  };
}

export function fieldStackColliders(island: IslandData): PropColliderDescriptor[] {
  return hoofingtonFieldStacks(island).map(({position, size, yaw}, i) => ({
    id: 'hoofington-field-stack-' + i, shape: 'cylinder', surface: 'soft',
    transform: {position, rotationY: yaw}, body: {type: 'static'},
    size: {x: size.x * .96, y: size.y * .98, z: size.z * .96},
  }));
}

export function makePropColliderDescriptors(island: IslandData): PropColliderDescriptor[] {
  const colliders: PropColliderDescriptor[] = [];
  const bridgeDecks = makeGradedBridgeColliders(island);
  for (const deck of roadRibbonData(island, 'road').pavedBridgeDecks) bridgeDecks.set(deck.id, deck);
  for (const prop of island.props) {
    if (prop.kind === 'ferris-wheel' && prop.poiId === 'baa-ardwalk') {
      colliders.push(...boardwalkWheelSupports(prop));
      continue;
    }
    if (!prop.collidable) continue;
    if (prop.kind === 'silo' && prop.poiId === 'hoofington') {
      colliders.push(siloCollider(prop));
      continue;
    }
    if (prop.kind === 'lookout' && prop.poiId === 'whispering-pines') {
      colliders.push(lookoutCollider(prop), lookoutLadder(prop), ...lookoutFootings(island, prop).filter(piece => piece.footing));
      continue;
    }
    const bridgeDeck = bridgeDecks.get(prop.id);
    if (bridgeDeck) {
      colliders.push(bridgeDeck);
      continue;
    }
    const collider = sceneryCollider(prop);
    const { size } = collider;
    let transform = collider.transform;
    if (prop.kind === 'lighthouse') {
      const depth = lighthouseFoundationDepth(island, prop);
      const floor = transform.position.y - size.y / 2 - depth;
      const top = lighthouseModelY(prop, 1.08);
      size.y = top - floor;
      transform = {
        ...transform,
        position: { ...transform.position, y: (floor + top) / 2 },
      };
      const path = lighthouseAccess(prop, (x, z) => gridSample(island, x, z));
      const scale = island.size / 600;
      colliders.push(...lighthouseUpperColliders(prop), ...accessSlabs(LIGHTHOUSE_ACCESS_ID, path, .27 * scale),
        ...lighthouseGuards(path, scale).flatMap((guard, index) =>
          accessSlabs(LIGHTHOUSE_ACCESS_GUARD_ID + index + '-', guard, 1.22 * scale)));
    }
    if ((prop.kind === 'cottage' || prop.kind === 'house') && prop.poiId === 'old-lighthouse') {
      colliders.push(...keeperCottagePierColliders(island, prop));
    }
    if (prop.kind === 'cave-mouth') {
      // The jambs and lintel leave the centre open all the way to the existing back wall.
      if (prop.poiId === 'mt-gigga') {
        colliders.push(...mountainCaveColliders(prop));
        continue;
      }
      colliders.push(...seaCaveColliders(prop));
      size.x = prop.size.x * 0.65;
      size.y = prop.size.y * 0.72;
      size.z = prop.size.z * 0.12;
      const offset = -prop.size.z * 0.40;
      transform = {
        position: {
          x: prop.transform.position.x + Math.sin(prop.transform.rotationY) * offset,
          y: prop.transform.position.y - prop.size.y * 0.06,
          z: prop.transform.position.z + Math.cos(prop.transform.rotationY) * offset,
        },
        rotationY: prop.transform.rotationY,
      };
    }
    if (prop.kind === 'log-bridge' && prop.poiId === 'whispering-pines') {
      colliders.push(...pinesLogEntryColliders(island, prop));
    }
    collider.transform = transform;
    colliders.push(collider);
  }
  const capeLanding = lighthouseDockLanding(island);
  if (capeLanding.length > 1) {
    const scale = island.size / 600;
    colliders.push(...accessSlabs(LIGHTHOUSE_DOCK_LANDING, capeLanding, .27 * scale),
      ...accessSlabs(LIGHTHOUSE_DOCK_LANDING + 'guard-', lighthouseDockGuard(capeLanding, scale), 1.22 * scale));
  }
  const boardwalkEntry = boardwalkShoreEntry(island);
  for (const berth of boardwalkBerths(island)) {
    const scale = island.size / 600, prefix = BOARDWALK_BERTH_ID + berth.side + '-';
    colliders.push(...berth.piles, ...accessSlabs(prefix + 'deck-', berth.sections, .32 * scale),
      ...berth.guards.flatMap((guard, index) => accessSlabs(BOARDWALK_SHORE_GUARD_ID + prefix + index + '-', guard, 1.22 * scale)));
  }
  if (boardwalkEntry) {
    const { sections, guards, thickness, piles, scale } = boardwalkEntry;
    colliders.push(...accessSlabs(BOARDWALK_SHORE_ID + 'deck-', sections, thickness),
      ...guards.flatMap((guard, index) => accessSlabs(BOARDWALK_SHORE_GUARD_ID + index + '-', guard, 1.22 * scale)),
      ...piles);
  }
  colliders.push(...makeDamColliderDescriptors(island));
  return colliders;
}

export function addRapierPropCollider(world: RAPIER.World,
  { props, bodies }: Pick<ColliderBuild, 'props' | 'bodies'>, collider: PropColliderDescriptor): void {
  let desc: RAPIER.ColliderDesc;
  if (collider.shape === 'cuboid') {
    desc = RAPIER.ColliderDesc.cuboid(
      collider.size.x / 2, collider.size.y / 2, collider.size.z / 2);
  } else if (collider.shape === 'cylinder') {
    desc = RAPIER.ColliderDesc.cylinder(
      collider.size.y / 2, Math.max(collider.size.x, collider.size.z) / 2);
  } else if (collider.shape === 'trimesh') {
    desc = RAPIER.ColliderDesc.trimesh(collider.vertices!, collider.indices!, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES);
  } else {
    const hullDesc = RAPIER.ColliderDesc.convexHull(collider.vertices!);
    if (!hullDesc) throw new Error('Invalid convex collider for ' + collider.id);
    desc = hullDesc;
  }
  const { position, rotationY, rotationX = 0, rotationZ = 0 } = collider.transform;
  const sinYaw = Math.sin(rotationY / 2), cosYaw = Math.cos(rotationY / 2);
  const sinPitch = Math.sin(rotationX / 2), cosPitch = Math.cos(rotationX / 2);
  const sr = Math.sin(rotationZ / 2), cr = Math.cos(rotationZ / 2);
  const rotation = rotationX === 0 && rotationZ === 0 ? { x: 0, y: sinYaw, z: 0, w: cosYaw } : {
    x: cosYaw * sinPitch * cr + sinYaw * cosPitch * sr, y: sinYaw * cosPitch * cr - cosYaw * sinPitch * sr,
    z: cosYaw * cosPitch * sr - sinYaw * sinPitch * cr, w: cosYaw * cosPitch * cr + sinYaw * sinPitch * sr,
  };
  desc.setFriction(0.78).setRestitution(collider.restitution ?? 0.12);
  if (collider.restitution !== undefined) desc.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
  let result: RAPIER.Collider;
  if (collider.body.type === 'dynamic') {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(position.x, position.y, position.z)
        .setRotation(rotation).setLinearDamping(0.2).setAngularDamping(0.32),
    );
    desc.setMass(collider.body.mass);
    result = world.createCollider(desc, body);
    bodies.set(collider.id, body);
  } else {
    desc.setTranslation(position.x, position.y, position.z).setRotation(rotation);
    result = world.createCollider(desc);
  }
  props.set(collider.id, result);
}

/** Call after await RAPIER.init(). No WebGL, DOM, or renderer is required. */
export function buildRapierColliders(world: RAPIER.World, island: IslandData): ColliderBuild {
  const first = island.colliders[0];
  if (!first || first.shape !== 'heightfield') throw new Error('Island has no terrain collider');
  const terrain = world.createCollider(
    RAPIER.ColliderDesc.heightfield(first.rows, first.cols, first.heights, first.scale)
      .setTranslation(first.position.x, first.position.y, first.position.z)
      .setFriction(0.92),
  );
  let high = -Infinity, low = Infinity;
  for (const height of first.heights) {
    high = Math.max(high, height);
    low = Math.min(low, height);
  }
  const ray = new RAPIER.Ray({ x: 0, y: first.position.y + high * first.scale.y + 1, z: 0 },
    { x: 0, y: -1, z: 0 });
  const rayLength = (high - low) * first.scale.y + 2;
  function ground(x: number, z: number): number {
    // The shape itself is queryable before the world's broad phase is populated.
    ray.origin.x = x;
    ray.origin.z = z;
    const distance = terrain.castRay(ray, rayLength, false);
    return distance >= 0 ? ray.origin.y - distance : -Infinity;
  }

  const paths: RAPIER.Collider[] = [];
  function addPath(positions: number[], indices: number[]): void {
    if (indices.length === 0) return;
    paths.push(world.createCollider(RAPIER.ColliderDesc.trimesh(
      new Float32Array(positions), new Uint32Array(indices),
      RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES | RAPIER.TriMeshFlags.DELETE_DEGENERATE_TRIANGLES,
    ).setFriction(0.92)));
  }
  let summitBanks: ReturnType<typeof roadRibbonData>['earthWalls'];
  for (const type of ['road', 'trail'] as const) {
    const ribbon = roadRibbonData(island, type, undefined, false, type === 'trail' ? ground : undefined);
    if (type === 'trail') surfaceTrailBanks(island, ribbon);
    addPath(ribbon.positions, ribbon.supportIndices);
    if (ribbon.earthWalls) summitBanks = ribbon.earthWalls;
  }
  const streets = makeLocalStreets(island);
  const street = streets.find(road => road.from === 'hoofington')!;
  const verge = hoofingtonVergeData(island, street);
  addPath(verge.positions, verge.supportIndices);
  const downtown = streets.find(road => road.from === 'downtown-bleatsville')!;
  const { walk, kerb } = downtownVergeData(island, downtown);
  const frontages = downtownFrontageData(island, downtown);
  addPath(walk.positions, walk.supportIndices);
  addPath(kerb.positions, kerb.supportIndices);
  addPath(frontages.positions, frontages.indices);
  const { ramps } = neighborhoodPaving(island);
  if (ramps.supportIndices.length) addPath(ramps.positions,ramps.supportIndices);
  const props = new Map<string, RAPIER.Collider>();
  const bodies = new Map<string, RAPIER.RigidBody>();
  for (const collider of island.colliders) {
    if (collider.shape !== 'heightfield') addRapierPropCollider(world, { props, bodies }, collider);
  }
  if (summitBanks) addPath(summitBanks.positions, summitBanks.indices);
  return { terrain, paths, props, bodies };
}
