import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { MeshoptSimplifier } from 'meshoptimizer';
import { removeCoincidentDistrictFaces } from './district-faces';
import { skylineGeometry } from './district-lod';
import { buildNoniShop } from './nonis-shop';
import { DOWNTOWN_BUILDING_SIZES, DOWNTOWN_MODELS, SHOP_FRONTS, type DowntownModel } from './visual-downtown';
import { HOOFINGTON_MODELS, bakeLibraryGeometry } from './visual-hoofington';
import { PROP_LIBRARY_MODELS } from './library-props';
import districtModels from './district-kit-models.json';

// Sample the *frontmost* painted surfaces. Shared edges, buried joints and equally
// painted fragments cannot change the displayed colour when submission order changes.
function competingPaint(geometry: THREE.BufferGeometry, doubleSided = true): number {
  const pos = geometry.getAttribute('position'), colour = geometry.getAttribute('color');
  const resolution = 96;
  let ties = 0;
  for (const yaw of [.11, 1.08, 2.72, 4.44, 5.41]) {
    const eye = new THREE.Vector3(Math.sin(yaw), .27, Math.cos(yaw)).normalize();
    const right = new THREE.Vector3(eye.z, 0, -eye.x).normalize();
    const up = new THREE.Vector3().crossVectors(eye, right);
    const projected: THREE.Vector3[] = [];
    const bounds = new THREE.Box3();
    for (let i = 0; i < pos.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(pos, i);
      const vertex = new THREE.Vector3(point.dot(right), point.dot(up), point.dot(eye));
      bounds.expandByPoint(vertex);
      projected.push(vertex);
    }
    const extent = bounds.getSize(new THREE.Vector3());
    const scale = (resolution - 2) / Math.max(extent.x, extent.y);
    const epsilon = extent.z * 2e-7;
    for (const v of projected) {
      v.sub(bounds.min).multiplyScalar(scale);
      v.x += .31;
      v.y += .53;
    }
    const depths = new Float64Array(resolution ** 2).fill(-Infinity);
    const owners = new Int32Array(depths.length);
    const ownerU = new Float32Array(depths.length), ownerV = new Float32Array(depths.length);
    const conflicts = new Uint8Array(depths.length);
    const normals: THREE.Vector3[] = [];
    for (let i = 0; i < projected.length; i += 3) {
      const a = projected[i]!, b = projected[i + 1]!, c = projected[i + 2]!;
      const dx = b.x - a.x, dy = b.y - a.y, ex = c.x - a.x, ey = c.y - a.y;
      const det = dx * ey - dy * ex;
      if (Math.abs(det) < 1e-9 || (!doubleSided && det < 0)) continue;
      const normal = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      normals[i] = normal;
      for (let y = Math.ceil(Math.min(a.y,b.y,c.y)); y <= Math.max(a.y,b.y,c.y); y++) {
        for (let x = Math.ceil(Math.min(a.x,b.x,c.x)); x <= Math.max(a.x,b.x,c.x); x++) {
          const u = ((x-a.x)*ey - (y-a.y)*ex) / det, v = (dx*(y-a.y) - dy*(x-a.x)) / det;
          if (Math.min(u, v, 1-u-v) < .0001) continue;
          const depth = a.z + u*(b.z-a.z) + v*(c.z-a.z), pixel = y*resolution+x;
          if (depth > depths[pixel]! + epsilon * scale) {
            depths[pixel] = depth;
            owners[pixel] = i;
            ownerU[pixel] = u;
            ownerV[pixel] = v;
            conflicts[pixel] = 0;
          } else if (Math.abs(depth-depths[pixel]!) <= epsilon * scale) {
            const other = owners[pixel]!;
            if (Math.abs(normal.dot(normals[other]!)) < .999999) continue;
            for (let channel = 0; channel < 3; channel++) {
              const sample = (start: number, s: number, t: number) =>
                (1-s-t) * colour.getComponent(start, channel) + s * colour.getComponent(start+1, channel) +
                t * colour.getComponent(start+2, channel);
              if (Math.abs(sample(i,u,v) - sample(other,ownerU[pixel]!,ownerV[pixel]!)) > .045) conflicts[pixel] = 1;
            }
          }
        }
      }
    }
    ties += conflicts.reduce((a,b) => a+b, 0);
  }
  return ties;
}

it('separates the record-shop plinth, jambs and flip-bin rims at street and maximum cabinet widths', () => {
  for (const width of [7.76, 12]) {
    const shop = buildNoniShop(width);
    try {
      const shell = shop.group.children[0] as THREE.Mesh;
      expect(competingPaint(shell.geometry, false)).toBe(0);
    } finally { shop.dispose(); }
  }
});

it.each([false, true])('keeps a single two-sided district face across paint seams (indexed %s)', async indexed => {
  if (MeshoptSimplifier.supported) await MeshoptSimplifier.ready;
  const geometry = new THREE.BufferGeometry();
  // An exact reverse face, a neighbour sharing one edge, and a very close
  // parallel panel. Only the second triangle competes with the first.
  const positions = [
    0,0,0, 1,0,0, 0,1,0,
    0,1,0, 1,0,0, 0,0,0,
    0,1,0, 1,0,0, 1,1,0,
    0,0,.00001, 1,0,.00001, 0,1,.00001,
  ];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const paint = new THREE.Float32BufferAttribute(positions.map((_,i) => i / positions.length), 3);
  geometry.setAttribute('color', paint);
  if (indexed) geometry.setIndex([0,1,2, 4,5,3, 6,7,8, 9,10,11]);
  removeCoincidentDistrictFaces(geometry);
  expect(Array.from(geometry.index!.array)).toEqual([0,1,2,6,7,8,9,10,11]);
  expect(geometry.getAttribute('color')).toBe(paint);
  const index = geometry.index;
  removeCoincidentDistrictFaces(geometry);
  expect(geometry.index).toBe(index);
  geometry.dispose();
});

const buildings = new Map<string, { storefront?: string; doubleSided: boolean }[]>();
function include(path: string, storefront?: string, doubleSided = true) {
  const variants = buildings.get(path) ?? [];
  if (!variants.some(v => v.storefront === storefront && v.doubleSided === doubleSided)) {
    variants.push({ storefront, doubleSided });
  }
  buildings.set(path, variants);
}
for (const key of Object.keys(DOWNTOWN_BUILDING_SIZES) as DowntownModel[]) include(DOWNTOWN_MODELS[key]);
for (const key of ['clothes', 'bread', 'produce'] as const) include(DOWNTOWN_MODELS[key]);
for (const front of SHOP_FRONTS.flat()) include(DOWNTOWN_MODELS[front.model], front.title);
for (const key of ['pinkHome','creamHome','yellowHome','farmhouse','cottage','barn','silo','windmill'] as const) {
  include(HOOFINGTON_MODELS[key]);
}
for (const key of ['house','cottage','control-house','barn','shop','booth','silo','windmill','tower','lookout','lighthouse',
  'kiosk-candy','kiosk-games','kiosk-icecream','kiosk-popcorn','kiosk-prizes','kiosk-sign-candy','kiosk-sign-games',
  'kiosk-sign-icecream','kiosk-sign-popcorn','kiosk-sign-prizes'] as const) include(PROP_LIBRARY_MODELS[key], undefined, false);
for (const key of ['market','produceStall','chickenCoop','drinks','snack','expedition','mill','shoreOffice',
  'sandShelter','openTent'] as const) include('assets/library/' + districtModels[key]);

it.each([...buildings])('has a single visible paint layer on %s', async (path, variants) => {
  const loader = new GLTFLoader().register(() => ({ name: 'fixture-atlas',
    loadTexture: () => Promise.resolve(new THREE.DataTexture(new Uint8Array([255,255,255,255]), 1, 1)),
  }));
  const bytes = Uint8Array.from(readFileSync('public/' + path));
  const { scene } = await loader.parseAsync(bytes.buffer, '');
  const size = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3());
  for (const { storefront, doubleSided } of variants) {
    const placement = { model: 'asset', position: { x: 0, y: 0, z: 0 }, size, yaw: .29, storefront };
    const geometry = bakeLibraryGeometry([placement], new Map([['asset',scene]]), undefined, { asset: path })!;
    try {
      expect(competingPaint(geometry, doubleSided), storefront ?? path).toBe(0);
      if (path === DOWNTOWN_MODELS.townhouse) {
        await MeshoptSimplifier.ready;
        const near=geometry.clone().scale(8,8,8);
        const street=skylineGeometry(near,.09,.14,false,true);
        const horizon=skylineGeometry(street,.18,.34,true,true);
        try {
          for(const lod of [street,horizon]){
            const index=lod.getIndex()!,position=lod.getAttribute('position'),normal=lod.getAttribute('normal');
            const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),n=new THREE.Vector3();
            let worst=1;
            for(let i=0;i<index.count;i+=3){
              a.fromBufferAttribute(position,index.getX(i));b.fromBufferAttribute(position,index.getX(i+1));c.fromBufferAttribute(position,index.getX(i+2));
              b.sub(a).cross(c.sub(a));
              if(b.lengthSq()<1e-10)continue;
              b.normalize();
              for(let j=0;j<3;j++)worst=Math.min(worst,b.dot(n.fromBufferAttribute(normal,index.getX(i+j))));
            }
            expect(worst).toBeGreaterThan(.99);
          }
        } finally {near.dispose();street.dispose();horizon.dispose();}
      }
    } finally { geometry.dispose(); }
  }
  scene.traverse(node => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      for (const material of [node.material].flat()) {
        material.map?.dispose();
        material.dispose();
      }
    }
  });
});
