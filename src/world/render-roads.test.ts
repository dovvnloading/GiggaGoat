import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { buildRapierColliders, createWorldScene, generateIsland } from './index';
import { DAM_EAST_ROAD, DAM_MOUNTAIN_TRAIL, DAM_PINES_BRIDGE_PREFIX, DAM_PINES_ROAD,
  damMountainTrailDirt, MOUNTAIN_BRIDGE_PREFIXES } from './roads';
import { roadRibbonData, roadRibbonRuns, SUMMIT_ASCENT_TRAIL, SUMMIT_JOIN_SEGMENTS } from './road-ribbons';
import { damChannelAt, isDamHeadwater } from './dam-landscape';
import { getDamPlacement } from './the-dam';
import { meshSurfaceHeight } from './visual-tide-routes';
import type { IslandData, RoadPoint } from './types';
import { TOON_RAMP } from './visual-props';

type Surface = 'road' | 'trail';

function pavedBridgeSpans(island: IslandData) {
  const road = island.roads.find(item => item.id === DAM_PINES_ROAD);
  if (!road) return [];
  return road.points.slice(0, -1).flatMap((p, i) => {
    const q = road.points[i + 1]!;
    return (p.bridge || q.bridge) && Math.hypot(q.x - p.x, q.z - p.z) >= .05 ? [{ p, q, i }] : [];
  });
}

function inspectRibbon(island: IslandData, group: THREE.Group, type: Surface): void {
  const found = group.children.filter(child => child.name === 'paths-' + type);
  expect(found).toHaveLength(1);
  const mesh = found[0]!;
  expect(mesh).toBeInstanceOf(THREE.Mesh);
  expect(mesh).not.toBeInstanceOf(THREE.InstancedMesh);
  const surface = mesh as THREE.Mesh;
  expect(surface.geometry).toBeInstanceOf(THREE.BufferGeometry);
  expect(surface.geometry).not.toBeInstanceOf(THREE.BoxGeometry);
  expect(surface.receiveShadow).toBe(true);
  expect(surface.material).toBeInstanceOf(THREE.MeshToonMaterial);
  const material = surface.material as THREE.MeshToonMaterial;
  expect(material.gradientMap).toBe(TOON_RAMP);
  expect(material.color.getHex()).toBe(type === 'road' ? 0x727e8a : 0xc3a06c);

  const runs = roadRibbonRuns(island, type);
  const segments = runs.reduce((sum, run) => sum + run.points.length - 1, 0);
  const pavedSpans = type === 'road' ? pavedBridgeSpans(island) : [];
  const bridgePoints = new Set(pavedSpans.flatMap(({ p, q }) => [p, q]));
  const bridgeEnds = new Map(pavedSpans.map(({ p, q }) => [p, q]));
  const positions = surface.geometry.getAttribute('position');
  const crossSections = surface.geometry.getAttribute('roadCrossSection');
  if (type === 'road') expect(crossSections.count).toBe(positions.count);
  else expect(crossSections).toBeUndefined();
  const normals = surface.geometry.getAttribute('normal');
  const indices = surface.geometry.getIndex()!;
  const fitted = roadRibbonData(island, type, undefined, type === 'trail');
  const timber = new Set(island.roads.filter(r => type === 'trail' && (MOUNTAIN_BRIDGE_PREFIXES.some(prefix => prefix === 'bridge-' + r.id + '-') ||
    r.from === 'old-lighthouse' || r.to === 'old-lighthouse')).flatMap(r =>
    r.points.slice(0, -1).filter((p, i) => p.bridge || r.points[i + 1]!.bridge)));
  const dirtOnTimber = runs.reduce((sum, r) => sum + r.points.slice(0, -1).filter(p => timber.has(p)).length, 0);
  const baseFaces = 6 * (segments - dirtOnTimber) + 2 * pavedSpans.length;
  const originalVertices = 6 * runs.reduce((sum, run) => sum + run.points.length, 0);
  const summit = island.pois.find(p => p.id === 'mt-gigga')!.center;
  const atSummit = (point: RoadPoint) => Math.hypot(point.x - summit.x, point.z - summit.z) < 1e-5;
  const joined = type === 'trail' && runs.filter(run => run.points.length > SUMMIT_JOIN_SEGMENTS + 1 &&
    (atSummit(run.points[0]!) || atSummit(run.points.at(-1)!))).length === 3;
  if (type === 'road') {
    expect(indices.count / 3).toBeGreaterThan(baseFaces - 36);
    expect(positions.count).toBeGreaterThanOrEqual(originalVertices);
  } else {
    expect(positions.count).toBeGreaterThanOrEqual(originalVertices);
    expect(surface.geometry.getAttribute('trailAcross').count).toBe(positions.count);
  }
  const gate=island.roads.find(r=>r.id==='crane-yard-gate-spur')!;
  const asphalt = type === 'trail' ? roadRibbonData(island, 'road') : undefined;
  const cell=16*island.size/600;
  const byCell=new Map<string,{x:number; z:number; dx:number; dz:number; width:number}[]>();
  const shadeReach = 2.6 * island.size / 600;
  function indexApproach(a: { x: number; z: number }, b: { x: number; z: number }, width: number): void {
    const margin = width + shadeReach, segment = { x: a.x, z: a.z, dx: b.x - a.x, dz: b.z - a.z, width: margin };
    if (Math.hypot(segment.dx, segment.dz) < 1e-5) return;
    for (let x = Math.floor((Math.min(a.x,b.x)-margin)/cell); x <= Math.floor((Math.max(a.x,b.x)+margin)/cell); x++)
      for (let z = Math.floor((Math.min(a.z,b.z)-margin)/cell); z <= Math.floor((Math.max(a.z,b.z)+margin)/cell); z++) {
        const key = x + ',' + z, at = byCell.get(key);
        if (at) at.push(segment);
        else byCell.set(key, [segment]);
      }
  }
  for(const {a,b,firstVertex} of asphalt?.segments??[]){
    const p=firstVertex*3, width=Math.hypot(asphalt!.positions[p]!-a.x,asphalt!.positions[p+2]!-a.z);
    indexApproach(a,b,width);
  }
  if (type === 'trail') for (const street of island.streets ?? []) {
    if (street.district !== 'hoofington' && street.district !== 'downtown-bleatsville') continue;
    for (let i = 1; i < street.points.length; i++)
      indexApproach(street.points[i - 1]!, street.points[i]!, street.width / 2 + street.sidewalk);
  }
  const touchesAsphalt=(x:number,z:number,radius:number)=>{
    if(!asphalt)return false;
    for(let i=Math.floor((x-radius)/cell);i<=Math.floor((x+radius)/cell);i++)
      for(let j=Math.floor((z-radius)/cell);j<=Math.floor((z+radius)/cell);j++)
        if(byCell.get(i+','+j)?.some(s=>{
          const t=THREE.MathUtils.clamp(((x-s.x)*s.dx+(z-s.z)*s.dz)/(s.dx*s.dx+s.dz*s.dz),0,1);
          return Math.hypot(x-s.x-s.dx*t,z-s.z-s.dz*t)<=s.width+radius;
        }))return true;
    return false;
  };
  const starts = new Map<number, number>();
  const fittedStarts = new Set<number>();
  const fittedQuads = new Set<number>();
  for (let i = 0; i < fitted.indices.length; i += 3) {
    const a = fitted.indices[i]!;
    if (fitted.indices[i + 1] !== a + 6 || fitted.indices[i + 2] !== a + 1) continue;
    fittedStarts.add(a);
    if (fitted.indices[i + 3] === a + 1 && fitted.indices[i + 4] === a + 6 && fitted.indices[i + 5] === a + 7)
      fittedQuads.add(a);
  }
  for (let i = 0; i < indices.count; i += 3) {
    const a = indices.getX(i);
    if (indices.getX(i+1) === a+6 && indices.getX(i+2) === a+1) starts.set(a, i);
  }
  const referenced = new Set(indices.array);
  const lift = type === 'road' ? 0.2 : 0.19;
  const damTrail = island.roads.find(road => road.id === DAM_MOUNTAIN_TRAIL);
  const damTrailEnd = damTrail ? damMountainTrailDirt(island, damTrail).at(-1) : undefined;
  const summitStart = island.roads.find(road => road.id === SUMMIT_ASCENT_TRAIL)?.points[0];
  let vertex = 0, index = 0;

  for (const run of runs) {
    const first = vertex;
    const side = joined && atSummit(run.points[0]!) ? 'start' :
      joined && atSummit(run.points.at(-1)!) ? 'end' : undefined;
    for (const [pointIndex, point] of run.points.entries()) {
      const lx = positions.getX(vertex), lz = positions.getZ(vertex);
      const rx = positions.getX(vertex + 1), rz = positions.getZ(vertex + 1);
      // Each segment connects to the identical left/right edge at a joint.
      expect((lx + rx) / 2).toBeCloseTo(point.x, 3);
      expect((lz + rz) / 2).toBeCloseTo(point.z, 3);
      const bridge = bridgePoints.has(point);
      const halfWidth = (run.widths?.[pointIndex] ?? run.width) / 2 + (bridge ? .5 : 0);
      const mitre = Math.hypot(lx - point.x, lz - point.z) / halfWidth;
      expect(mitre).toBeGreaterThanOrEqual(0.999);
      expect(mitre).toBeLessThanOrEqual(2.001);
      const damTerminal = type === 'trail' && damTrailEnd && run.points.at(-1) === damTrailEnd &&
        Math.hypot(point.x - damTrailEnd.x, point.z - damTrailEnd.z) < 9 * island.size / 600;
      for (const side of [0, 1]) {
        const top = positions.getY(vertex + side);
        expect(top).toBeCloseTo(fitted.positions[(vertex + side) * 3 + 1]!, 4);
        if (damTerminal && !touchesAsphalt(positions.getX(vertex + side), positions.getZ(vertex + side), 0))
          expect(top).toBeLessThanOrEqual(point.y + lift + .0001);
        expect(positions.getY(vertex + side + 2)).toBe(top);
        const toe = positions.getY(vertex + side + 4);
        if (run.points[0] === summitStart) expect(toe).toBeLessThanOrEqual(top - lift - .15 + .0001);
        else expect(toe).toBeCloseTo(top - (bridge ? .77 * island.size / 600 : lift + .15), 4);
      }
      // Skirt top coordinates coincide with the asphalt edge, but have
      // independent normals so no side-facing normal leaks into the top.
      expect(positions.getX(vertex + 2)).toBe(lx);
      expect(positions.getZ(vertex + 2)).toBe(lz);
      expect(positions.getX(vertex + 3)).toBe(rx);
      expect(positions.getZ(vertex + 3)).toBe(rz);
      const replaced = side === 'start' ? pointIndex < SUMMIT_JOIN_SEGMENTS :
        side === 'end' ? pointIndex > run.points.length - 1 - SUMMIT_JOIN_SEGMENTS : false;
      const hasTop = (pointIndex > 0 && !timber.has(run.points[pointIndex - 1]!)) ||
        (pointIndex < run.points.length - 1 && !timber.has(point));
      if (hasTop && !replaced) {
        if (referenced.has(vertex)) expect(normals.getY(vertex)).toBeGreaterThan(0);
        if (referenced.has(vertex + 1)) expect(normals.getY(vertex + 1)).toBeGreaterThan(0);
      }
      if (crossSections) for (let side = 0; side < 6; side++) {
        expect(crossSections.getX(vertex + side)).toBe(side % 2 ? 1 : -1);
        expect(crossSections.getY(vertex + side)).toBeCloseTo(halfWidth, 5);
      }
      vertex += 6;
    }
    let priorLeft = -1, priorRight = -1;
    for (let i = 0; i < run.points.length - 1; i++) {
      const replaced = side === 'start' ? i < SUMMIT_JOIN_SEGMENTS :
        side === 'end' ? i >= run.points.length - 1 - SUMMIT_JOIN_SEGMENTS : false;
      if (replaced) {
        priorLeft = first + (i + 1) * 6;
        priorRight = priorLeft + 1;
        continue;
      }
      if (timber.has(run.points[i]!)) { priorLeft = -1; continue; }
      {
        const a = run.points[i]!, b = run.points[i + 1]!;
        if ((gate && run.id===gate.id && Math.hypot(a.x-gate.points[0]!.x,a.z-gate.points[0]!.z)<gate.width*2) ||
          run.id === 'lighthouse-mainland-entry' || touchesAsphalt((a.x+b.x)/2, (a.z+b.z)/2, run.width + Math.hypot(a.x-b.x,a.z-b.z)/2)) {
          priorLeft = -1;
          continue;
        }
        const key = first + i * 6;
        const start = starts.get(key);
        if (start === undefined) {
          expect(fittedStarts.has(key), run.id + ' segment ' + i).toBe(false);
          priorLeft = -1;
          continue;
        }
        index = start;
      }
      const startLeft = indices.getX(index);
      const endLeft = indices.getX(index + 1);
      const startRight = indices.getX(index + 2);
      const endRight = indices.getX(index + 5);
      expect(startLeft).toBe(first + i * 6);
      expect(startRight).toBe(first + i * 6 + 1);
      expect(endLeft).toBe(first + (i + 1) * 6);
      const fullQuad = indices.getX(index + 3) === startRight && indices.getX(index + 4) === endLeft &&
        endRight === endLeft + 1;
      expect(fullQuad, run.id + ' segment ' + i).toBe(fittedQuads.has(startLeft));
      if (!fullQuad) { priorLeft = -1; continue; }
      expect(endRight).toBe(first + (i + 1) * 6 + 1);
      if (priorLeft >= 0) {
        expect(startLeft).toBe(priorLeft);
        expect(startRight).toBe(priorRight);
      }
      priorLeft = endLeft;
      priorRight = endRight;
      const bridge = bridgeEnds.get(run.points[i]!) === run.points[i + 1];
      index += bridge ? 24 : 18; // Top, skirts, and the underside on the paved bridge.
    }
  }
  if (!joined) {
    expect(vertex).toBe(originalVertices);
    expect(index).toBeLessThanOrEqual(indices.count);
  } else {
    expect(vertex).toBe(originalVertices);
    expect(index).toBeLessThan(indices.count);
  }
}

function isCrossingDash(island: IslandData, a: RoadPoint, b: RoadPoint): boolean {
  const farm = island.pois.find(p => p.id === 'hoofington')?.center;
  if (!farm) return false;
  const scale = island.size / 600;
  return Math.abs((a.x + b.x) / 2 - farm.x) < 3.4 * scale + 1.3 &&
    Math.abs((a.z + b.z) / 2 - (farm.z - 18 * scale)) < 3.25 * scale + 1.3;
}

describe('IS-6 joined road/trail visual ribbons', () => {
  it('exposes continuous timber across the full lighthouse crossing', () => {
    const island = generateIsland();
    const view = createWorldScene(island);
    try {
      const road = island.roads.find(r => r.to === 'old-lighthouse')!;
      const deck = view.group.getObjectByName('lighthouse-graded-timber-deck')!;
      const dirt = view.group.getObjectByName('paths-trail')!;
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
      for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i - 1]!, b = road.points[i]!;
        if (!a.bridge && !b.bridge) continue;
        const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
        for (const t of [.1, .5, .9]) for (const side of [-1.4, 0, 1.4]) {
          ray.ray.origin.set(a.x + t * dx - side * dz / length, 48, a.z + t * dz + side * dx / length);
          const wood = ray.intersectObject(deck)[0];
          expect(wood).toBeDefined();
          const earth = ray.intersectObject(dirt)[0];
          if (earth) expect(wood!.distance).toBeLessThan(earth.distance);
        }
      }
    } finally {
      view.dispose();
    }
  });

  it('keeps the Dam–Pines pavement above the forest-side approach', () => {
    const island = generateIsland({ seed: 'billy-isle', resolution: 193 });
    const road = island.roads.find(item => item.id === DAM_PINES_ROAD)!;
    const first = road.points.lastIndexOf(road.points.filter(point => point.bridge).at(-1)!);
    expect(first).toBeGreaterThan(0);
    const view = createWorldScene(island);
    const asphalt = view.group.getObjectByName('paths-road')!;
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
    try {
      view.group.updateMatrixWorld(true);
      for (let i = first + 1; i < road.points.length; i++) {
        const a = road.points[i - 1]!, b = road.points[i]!;
        const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
        expect(Math.abs(b.y - a.y) / length).toBeLessThanOrEqual(.171);
        for (const t of [.15, .5, .85]) for (const offset of [-2.7, 0, 2.7]) {
          ray.ray.origin.set(a.x + dx * t - offset * dz / length, 20, a.z + dz * t + offset * dx / length);
          const pavement = ray.intersectObject(asphalt)[0]!;
          const terrain = ray.intersectObjects(view.chunks, false)[0]!;
          expect(pavement.point.y - terrain.point.y, `approach segment ${i}, ${t}, ${offset}`).toBeGreaterThan(.025);
        }
      }
    } finally {
      view.dispose();
    }
  });

  it.each([
    { seed: 'billy-isle', size: 600, resolution: 193 },
    { seed: 'cy-12-west-approach', size: 450, resolution: 97 },
    { seed: 9137, size: 900, resolution: 97 },
  ])('matches visible and physical Dam–Pines bridge surfaces ($size m)', async options => {
    await RAPIER.init();
    const island = generateIsland(options);
    const road = island.roads.find(item => item.id === DAM_PINES_ROAD)!;
    const view = createWorldScene(island);
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    try {
      const { paths, props, terrain } = buildRapierColliders(world, island);
      const roadMesh = view.group.getObjectByName('paths-road')!;
      const down = new THREE.Vector3(0, -1, 0);
      const up = new THREE.Vector3(0, 1, 0);
      const scale = island.size / 600;
      function verify(x: number, z: number, deck: RAPIER.Collider, label: string) {
        const origin = new THREE.Vector3(x, 45, z);
        const rendered = new THREE.Raycaster(origin, down).intersectObject(roadMesh)[0]!.distance;
        const ray = new RAPIER.Ray(origin, down);
        const paved = paths[0]!.castRay(ray, 45, false);
        expect(paved, label).toBeGreaterThan(0);
        expect(paved, label).toBeCloseTo(rendered, 4);
        const slab = deck.castRay(ray, 45, false);
        expect(slab - paved, label).toBeGreaterThan(.05 * scale);
        expect(slab - paved, label).toBeLessThan(.10 * scale);
        const ground = terrain.castRay(ray, 45, false);
        if (ground >= 0) expect(paved - ground, label).toBeLessThan(.06 * scale);
      }

      const spans = pavedBridgeSpans(island);
      expect(spans).toHaveLength(6);
      for (const { p, q, i } of spans) {
        const id = DAM_PINES_BRIDGE_PREFIX + i;
        const deck = props.get(id)!;
        expect(deck.shape.type, id).toBe(RAPIER.ShapeType.ConvexPolyhedron);
        expect(deck.parent(), id).toBeNull();
        const dx = q.x - p.x, dz = q.z - p.z, length = Math.hypot(dx, dz);
        for (const progress of [.02, .2, .5, .8, .98]) {
          for (const across of [-.95, -.5, 0, .5, .95]) {
            const side = (road.width + 1) / 2 * across;
            verify(p.x + dx * progress - dz * side / length,
              p.z + dz * progress + dx * side / length, deck, id + '/' + progress + '/' + across);
          }
        }
        const origin = new THREE.Vector3((p.x + q.x) / 2, (p.y + q.y) / 2 - 1.5 * scale, (p.z + q.z) / 2);
        const underside = deck.castRay(new RAPIER.Ray(origin, up), 2 * scale, false);
        const drawnUnderside = new THREE.Raycaster(origin, up).intersectObject(roadMesh)[0]!.distance;
        expect(underside, id).toBeGreaterThan(0);
        expect(Math.abs(underside - drawnUnderside), id).toBeLessThan(.01 * scale);
      }
      if (options.seed === 'billy-isle') {
        verify(-120.9846, -176.6251, props.get(DAM_PINES_BRIDGE_PREFIX + '27')!, 'reported hoof overlap');
      }
    } finally {
      view.dispose();
      world.free();
    }
  });

  it('shows world-space asphalt wear and a narrow shoulder on the original strip', () => {
    const island = generateIsland();
    const view = createWorldScene(island);
    try {
      const path = view.group.getObjectByName('paths-road') as
        THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>;
      const toon = THREE.ShaderLib.toon!;
      const shader = {
        vertexShader: toon.vertexShader,
        fragmentShader: toon.fragmentShader,
        uniforms: {} as Record<string, { value: unknown }>,
      };
      path.material.onBeforeCompile(shader as unknown as
        Parameters<typeof path.material.onBeforeCompile>[0], null as unknown as THREE.WebGLRenderer);
      expect(shader.vertexShader).toContain('vAsphaltSection = roadCrossSection;');
      expect(shader.fragmentShader).toContain('smoothstep(0.04, 0.29, metresToRoadEdge)');
      expect(shader.fragmentShader).toContain('vAsphaltXZ * uAsphaltMapScale + 0.5');
      const map = shader.uniforms['uAsphaltWear']!.value as THREE.DataTexture;
      expect(map.format).toBe(THREE.RedFormat);
      expect(map.generateMipmaps).toBe(true);
      expect(map.minFilter).toBe(THREE.LinearMipmapLinearFilter);
      const { x, z } = island.spawns[0]!.position;
      const { width } = map.image;
      const data = map.image.data as Uint8Array;
      const cell = (world: number): number => Math.floor((world / island.size + .5) * width);
      const values = Array.from({ length: 10 }, (_, i) =>
        data[cell(z - 10 + i * 2) * width + cell(x)]!);
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(25);
    } finally {
      view.dispose();
    }
  });

  it.each([
    { seed: 'billy-isle', size: 600, resolution: 193 },
    { seed: 'billy-isle', size: 400, resolution: 97 },
    { seed: 9137, size: 900, resolution: 97 },
  ])('joins the dry mountain trail onto the existing Dam road ($size m)', async options => {
    await RAPIER.init();
    const island = generateIsland(options);
    const east = island.roads.find(road => road.id === DAM_EAST_ROAD)!;
    const west = island.roads.find(road => road.id === DAM_PINES_ROAD)!;
    const mountain = island.roads.find(road => road.id === DAM_MOUNTAIN_TRAIL)!;
    const dirtPoints = damMountainTrailDirt(island, mountain);
    const junction = dirtPoints.at(-1)!;
    const asphaltTail = east.points.slice(east.points.indexOf(junction));
    expect(asphaltTail.length).toBeGreaterThan(2);
    for (const [index, point] of asphaltTail.entries()) {
      expect(mountain.points[dirtPoints.length - 1 + index]).toBe(point);
    }
    const paved = roadRibbonRuns(island, 'road').find(run => run.id === DAM_EAST_ROAD)!;
    const drivingEast = island.damCarriageways!.find(road => road.id === east.id)!;
    const drivingWest = island.damCarriageways!.find(road => road.id === west.id)!;
    const through = paved.carriageway!.points;
    const transition = through.indexOf(drivingEast.points.at(-1)!);
    expect(transition).toBeGreaterThan(0);
    expect(through[transition + 1]).toBe(drivingWest.points[1]);
    const trailRun = roadRibbonRuns(island, 'trail').find(run => run.points.includes(junction))!;
    expect(trailRun.points.at(-1)).toBe(junction);
    expect(trailRun.points).not.toContain(east.points.at(-1));

    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    const view = createWorldScene(island);
    try {
      const { paths } = buildRapierColliders(world, island);
      const meshes = ['paths-road', 'paths-trail'].map(name => view.group.getObjectByName(name)!);
      const { position, scale } = getDamPlacement(island);
      const { reservoir } = island;
      const down = new THREE.Vector3(0, -1, 0);
      const ray = new THREE.Raycaster(new THREE.Vector3(), down);
      const label = (x: number, z: number) => x.toFixed(2) + ', ' + z.toFixed(2);
      let pavedFinish = 0;
      let openTrail = 0;
      const foothillPoint = [...dirtPoints].reverse().find(point => point.z > position.z + 71 * scale)!;
      const foothill = dirtPoints.indexOf(foothillPoint);
      expect(foothill).toBeGreaterThan(0);
      for (let i = foothill; i + 1 < dirtPoints.length; i++) {
        const a = dirtPoints[i]!, b = dirtPoints[i + 1]!;
        const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
        const steps = Math.ceil(length / (.6 * scale));
        for (let j = 0; j < steps; j++) {
          const progress = (j + .5) / steps;
          for (const across of [-1.5 * scale, 0, 1.5 * scale]) {
            const x = a.x + dx * progress - dz * across / length;
            const z = a.z + dz * progress + dx * across / length;
            const note = label(x, z);
            expect(isDamHeadwater(island, x, z), note).toBe(false);
            if (Math.abs(z - reservoir.center.z) < reservoir.radiusZ + .35 * scale) {
              expect(x, note).toBeGreaterThan(reservoir.center.x + reservoir.radiusX + .35 * scale);
            }
            const localZ = (z - position.z) / scale;
            if (localZ >= 5 && localZ <= 110) {
              const channel = damChannelAt(localZ);
              expect((x - position.x) / scale, note).toBeGreaterThan(channel.x + channel.halfWidth);
            }
            ray.ray.origin.set(x, Math.max(a.y, b.y) + 10, z);
            const rapierRay = new RAPIER.Ray(ray.ray.origin, down);
            const [asphalt, dirt] = meshes.map((mesh, index) => {
              const renderHit = ray.intersectObject(mesh)[0]?.distance;
              const solidHit = paths[index]!.castRay(rapierRay, 20, false);
              if (renderHit === undefined) expect(solidHit, note).toBeLessThan(0);
              else expect(solidHit, note).toBeCloseTo(renderHit, 4);
              return renderHit;
            });
            expect([asphalt, dirt].filter(hit => hit !== undefined), note).toHaveLength(1);
            if (asphalt === undefined) openTrail++;
            else pavedFinish++;
          }
        }
      }
      expect(openTrail).toBeGreaterThan(50);
      expect(pavedFinish).toBeGreaterThan(3);

      const board = east.points.at(-1)!;
      ray.ray.origin.set(board.x, board.y + 10, board.z);
      expect(ray.intersectObject(meshes[0]!).length).toBeGreaterThan(0);
      expect(ray.intersectObject(meshes[1]!)).toHaveLength(0);
      if (options.size === 600) {
        // The old approach ran through the wall below the entrance.
        ray.ray.origin.set(-17.56, 16, -199.05);
        expect(ray.intersectObject(meshes[1]!)).toHaveLength(0);
        expect(paths[1]!.castRay(new RAPIER.Ray(ray.ray.origin, down), 16, false)).toBeLessThan(0);
      }
    } finally {
      view.dispose();
      world.free();
    }
  });

  it('joins both Downtown approaches flush to a single surface at the north junction', () => {
    const island = generateIsland();
    const street = island.pois.find(poi => poi.id === 'downtown-bleatsville')!.center;
    const roadRuns = roadRibbonRuns(island, 'road');
    const trailRuns = roadRibbonRuns(island, 'trail');
    const approaches = [
      roadRuns.find(run => run.squareNorthStart)!,
      trailRuns.find(run => run.squareNorthStart)!,
    ];
    const cap = street.z - 43;
    const view = createWorldScene(island);
    try {
      const road = view.group.getObjectByName('paths-road')!;
      const trail = view.group.getObjectByName('paths-trail')!;
      const paving = view.group.getObjectByName('paved-village-sidewalks')!;
      const curb = view.group.getObjectByName('raised-stone-curbs')!;
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
      const sample = (surface: THREE.Object3D, x: number, z: number) => {
        ray.ray.origin.set(x, 50, z);
        return ray.intersectObject(surface).map(hit => hit.point.y);
      };
      for (const run of approaches) {
        const joint = run.points[0]!;
        expect(joint.z).toBeCloseTo(cap, 5);
        for (const x of [joint.x - run.widths![0]! * .25, joint.x, joint.x + run.widths![0]! * .25]) {
          const lane = [...sample(road, x, cap - .10), ...sample(trail, x, cap - .10)];
          expect(lane.length).toBeLessThanOrEqual(1);
          const incoming = lane[0] ?? Math.max(...sample(paving, x, cap - .10), ...sample(curb, x, cap - .10));

          const outgoing = sample(road, x, cap + .10);
          expect(Math.abs(incoming - outgoing[0]!)).toBeLessThan(.15);
          expect(outgoing).toHaveLength(1);
          expect(sample(road, x, cap + .02)).toHaveLength(1);
          expect(sample(trail, x, cap + .02)).toHaveLength(0);
        }
      }
      // Original live reproduction was more than a metre inside the painted street.
      expect(sample(trail, 145.39, 77.29)).toHaveLength(0);
      expect(sample(road, 140.67, 77.29)).toHaveLength(1);
    } finally {
      view.dispose();
    }
  });

  it('seats the Summit trail side panels in both drawn terrain LODs without changing the walk or bridge profiles', () => {
    const island = generateIsland();
    const summit = island.roads.find(road => road.id === SUMMIT_ASCENT_TRAIL)!;
    const runs = roadRibbonRuns(island, 'trail');
    const index = runs.findIndex(run => run.points[0] === summit.points[0]);
    const first = runs.slice(0, index).reduce((count, run) => count + run.points.length * 6, 0);
    const points = runs[index]!.points;
    const base = roadRibbonData(island, 'trail', undefined, true);
    const view = createWorldScene(island);
    try {
      view.group.updateMatrixWorld(true);
      const mesh = view.group.getObjectByName('paths-trail') as THREE.Mesh;
      const position = mesh.geometry.getAttribute('position');
      const previous = Float32Array.from(base.positions);
      expect(Array.from(mesh.geometry.index!.array.slice(0, base.indices.length))).toEqual(base.indices);
      const moved = [];
      const originalVertices = 6 * runs.reduce((count, run) => count + run.points.length, 0);
      for (let component = 0; component < previous.length; component++) {
        if (position.array[component] === previous[component]) continue;
        const vertex = (component - 1) / 3 - first;
        const point = Math.floor(vertex / 6);
        expect(component % 3).toBe(1);
        if ((component - 1) / 3 >= originalVertices) {
          expect(base.trailCuts!.banks.some(([v]) => v === (component - 1) / 3)).toBe(true);
          expect(position.array[component]).toBeLessThanOrEqual(previous[component]!);
          continue;
        }
        expect(point).toBeGreaterThanOrEqual(0);
        expect(point).toBeLessThan(points.length);
        expect(vertex % 6).toBeGreaterThanOrEqual(4);
        expect(points.slice(Math.max(0, point - 1), point + 2).some(p => p.bridge)).toBe(false);
        moved.push(component);
      }
      expect(moved.length).toBeGreaterThan(50);

      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
      const camera = new THREE.PerspectiveCamera(113, 1.6, .05, 2000);
      const near = view.chunks.map(chunk => chunk.geometry);
      for (const low of [false, true]) {
        if (low) {
          camera.position.set(0, 510, 0);
          camera.up.set(0, 0, -1);
          camera.lookAt(0, 55, 0);
          view.updateCulling(camera);
          expect(view.chunks.some((mesh, i) => mesh.geometry !== near[i])).toBe(true);
        }
        // Include both visible sides between Hard flags 2 and 3 and a
        // midmountain joint where the far terrain's seam fan changes grade.
        for (const span of [8, 29, 32, 37, 42, 58, 108, 163]) for (const side of [4, 5]) {
          const a = first + span * 6 + side, b = a + 6;
          for (const t of [.15, .5, .85]) {
            ray.ray.origin.set(
              THREE.MathUtils.lerp(position.getX(a), position.getX(b), t), 140,
              THREE.MathUtils.lerp(position.getZ(a), position.getZ(b), t),
            );
            const terrain = ray.intersectObjects(view.chunks, false)[0]!.point.y;
            const bottom = THREE.MathUtils.lerp(position.getY(a), position.getY(b), t);
            expect(bottom, 'side panel ' + span + '/' + side + ', coarse=' + low)
              .toBeLessThan(terrain - .04);
          }
        }
      }
    } finally {
      view.dispose();
    }
  });

  it('keeps the summit grounded from both offshore approaches at every gameplay draw distance', () => {
    const island = generateIsland();
    const view = createWorldScene(island, { chunkSegments: 24, cullingDistance: 340 });
    try {
      const camera = new THREE.PerspectiveCamera(70, 1.75, .1, 2200);
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
      const survey = island.roads.filter(road => road.from === 'mt-gigga' || road.to === 'mt-gigga')
        .flatMap(road => road.points.filter((p, i) => i % 7 === 0 && !p.bridge && Math.hypot(p.x, p.z) < 78));
      const native = new Map(view.chunks.map(chunk => [chunk, chunk.geometry]));
      view.group.updateMatrixWorld(true);
      expect(survey.length).toBeGreaterThan(30);
      const terrainAt = (chunks: THREE.Mesh[], point: RoadPoint) => {
        ray.ray.origin.set(point.x, 220, point.z);
        return ray.intersectObjects(chunks, false)[0]?.point.y;
      };
      // The previously drawn middle-distance grade already supports the switchback side panels.
      camera.position.set(0, 260, 110);
      camera.lookAt(0, 35, 0);
      view.updateCulling(camera, true, 340);
      const grade = survey.map(point => terrainAt(view.chunks, point));
      expect(grade).not.toContain(undefined);
      for (const [x, y, z] of [[405, 36, 125], [-395, 75, -145]] as const) {
        camera.position.set(x, y, z);
        camera.lookAt(0, 35, 0);
        for (const range of [160, 235, 340]) {
          view.updateCulling(camera, true, range);
          const visible = view.chunks.filter(chunk => chunk.visible);
          expect(survey.map(point => terrainAt(visible, point))).toEqual(grade);
          expect(visible.some(chunk => chunk.geometry.index!.count < native.get(chunk)!.index!.count / 5)).toBe(true);
        }
      }

      const field = view.chunks.find(chunk => chunk.position.x > 130 && chunk.position.z > 130)!;
      camera.position.copy(field.position).add(new THREE.Vector3(0, 30, 10));
      camera.lookAt(field.position);
      view.updateCulling(camera, false, 160);
      expect(field.visible).toBe(true);
      expect(field.geometry).toBe(native.get(field));
      camera.position.set(405, 36, 125);
      camera.lookAt(500, 36, 125);
      view.updateCulling(camera, true, 160);
      expect(view.chunks.some(chunk => chunk.visible)).toBe(false);
    } finally {
      view.dispose();
    }
  });

  it('joins horizon chunks along the native grid on irregular island subdivisions', () => {
    const island = generateIsland({ resolution: 65 });
    const view = createWorldScene(island, { chunkSegments: 7 });
    try {
      const camera = new THREE.OrthographicCamera(-350, 350, 350, -350, .1, 1500);
      camera.position.set(0, 550, 0);
      camera.up.set(0, 0, -1);
      camera.lookAt(0, 0, 0);
      view.updateCulling(camera, true, 160);
      for (const chunk of view.chunks) {
        expect(chunk.visible).toBe(true);
        const geo = chunk.geometry, pos = geo.getAttribute('position');
        const indices = new Set(geo.index!.array);
        for (let i = 0; i < pos.count; i++) {
          if (pos.getX(i) === pos.getX(0) || pos.getX(i) === pos.getX(pos.count - 1) ||
            pos.getZ(i) === pos.getZ(0) || pos.getZ(i) === pos.getZ(pos.count - 1)) {
            expect(indices.has(i), chunk.name + ' vertex ' + i).toBe(true);
          }
        }
      }
    } finally {
      view.dispose();
    }
  });

  it.each([
    ['billy-isle', 600], ['ribbon-curves', 400], ['ribbon-alt', 900],
  ] as const)('merges kept runs with mitred joints and a closed bridge underside on %s at %i m', (seed, size) => {
    const island = generateIsland({ seed, size, resolution: 65 });
    const scene = createWorldScene(island, { chunkSegments: 16 });
    try {
      const group = scene.group.getObjectByName('graded-ring-road-and-trails');
      expect(group).toBeInstanceOf(THREE.Group);
      const roads = group as THREE.Group;
      inspectRibbon(island, roads, 'road');
      inspectRibbon(island, roads, 'trail');
      // Two ribbons and a single batch for lane paint.
      expect(roads.children.map(child => child.name).sort()).toEqual([
        'paths-road', 'paths-trail', 'road-markings',
      ].sort());
    } finally {
      scene.dispose();
    }
  });

  it('paints centre and edge lines on the pavement planes and leaves the zebra clear', () => {
    const island = generateIsland();
    const scene = createWorldScene(island);
    try {
      const farm = island.pois.find(p => p.id === 'hoofington')!.center;
      const asphalt = scene.group.getObjectByName('paths-road') as THREE.Mesh;
      const height = meshSurfaceHeight([{ geometry: asphalt.geometry, x: 0, z: 0 }], 1);
      const paint = scene.group.getObjectByName('road-markings') as THREE.Mesh;
      const positions = paint.geometry.getAttribute('position'), colors = paint.geometry.getAttribute('color');
      const tones = new Set<number>();
      let largestGap = 0, smallestGap = Infinity;
      for (let i = 0; i < positions.count; i += 3) {
        const x = (positions.getX(i) + positions.getX(i + 1) + positions.getX(i + 2)) / 3;
        const y = (positions.getY(i) + positions.getY(i + 1) + positions.getY(i + 2)) / 3;
        const z = (positions.getZ(i) + positions.getZ(i + 1) + positions.getZ(i + 2)) / 3;
        tones.add(colors.getX(i));
        expect(Math.abs(x - farm.x) < 3.3 && Math.abs(z - farm.z + 18) < 3.25).toBe(false);
        // At intersections one carriageway can intentionally overlap another.
        const gap = y - height(x, z);
        largestGap = Math.max(largestGap, gap);
        if (Math.abs(x + 208) < 5 && z > 0 && z < 34) smallestGap = Math.min(smallestGap, gap);
      }
      expect(tones.size).toBe(2);
      expect(smallestGap).toBeCloseTo(.012, 4);
      expect(largestGap).toBeLessThan(.013);
    } finally {
      scene.dispose();
    }
  });

  it('splits one filtered polyline into separate flat-ended runs without changing roads', () => {
    const island = generateIsland({ seed: 'ribbon-split', resolution: 65 });
    const downtown = island.pois.find(p => p.id === 'downtown-bleatsville')!.center;
    island.roads = [{
      id: 'hoofington--downtown-bleatsville',
      from: 'hoofington', to: 'downtown-bleatsville', type: 'road', width: 5,
      points: [-70, -55, -20, 0, 20, 55, 70].map((z, i) => ({
        x: downtown.x + 10, y: i * 0.5, z: downtown.z + z, bridge: false,
      })),
    }];
    const originalRoad = JSON.stringify(island.roads);
    const special = roadRibbonRuns(island, 'road').filter(run => run.width === 5);
    expect(special.map(run => run.points.length)).toEqual([2, 2]);
    const scene = createWorldScene(island, { chunkSegments: 16 });
    try {
      const group = scene.group.getObjectByName('graded-ring-road-and-trails') as THREE.Group;
      inspectRibbon(island, group, 'road');
      inspectRibbon(island, group, 'trail');
      expect(JSON.stringify(island.roads)).toBe(originalRoad);
    } finally {
      scene.dispose();
    }
  });
});
