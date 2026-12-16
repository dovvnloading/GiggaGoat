import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { kitShape } from './kit-preview';
import { finishVehicleKit } from './vehicle-kit';
import { commercialProfile, formPanels } from './panel-form';
import { isPassengerCar, passengerModel } from './passenger-body';
import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { midwayModel } from '../core/MidwayModels';
import { midwayIds } from '../core/MidwayRides';
import type { FleetModel } from '../core/IslandTraffic';
import { shadeRelief } from './painted-relief';
import { bakeLibraryGeometry } from './visual-hoofington';
import { turnedWheel } from './turned-wheel';
import { cabinAndGrille } from './vehicle-finish';

describe('paint and fittings', () => {
  it('shades a recess without darkening its flat surround or moving the surface', () => {
    const g = mergeGeometries([new T.PlaneGeometry(2,2,8,8),
      new T.BoxGeometry(.5,.5,.2).translate(0,0,.1)])!;
    const position = g.getAttribute('position');
    const before = position.array.slice();
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(position.count*3).fill(1),3));
    shadeRelief(g);
    const c = g.getAttribute('color');
    expect(c.getX(40)).toBeLessThan(c.getX(0));
    expect(c.getX(0)).toBe(1);
    expect(position.array).toEqual(before);
    g.dispose();
  });

  it('keeps a rotated window continuous across both triangles and excludes the wall', () => {
    const source = new T.Group();
    const glass = new T.MeshBasicMaterial();
    glass.name = 'glass';
    source.add(new T.Mesh(new T.BoxGeometry(2,3,2),new T.MeshBasicMaterial()));
    const window = new T.Mesh(new T.PlaneGeometry(1,1),glass);
    window.position.z = 1.01;
    source.add(window);
    const g = bakeLibraryGeometry([{model:'creamHome',yaw:1.4,position:{x:34,y:8,z:22},
      size:{x:5,y:6,z:4}}],new Map([['creamHome',source]]),undefined,undefined,true)!;
    const pane = g.getAttribute('windowGlass');
    expect(pane.count).toBeGreaterThan(42);
    expect(pane.getZ(42)).toBe(0);
    expect(pane.getZ(35)).toBe(0);
    const corners = new Set<string>();
    for (let i=36;i<42;i++) {
      expect(pane.getZ(i)).toBeGreaterThanOrEqual(1);
      expect(pane.getZ(i)).toBe(pane.getZ(36));
      corners.add([pane.getX(i),pane.getY(i)].join(','));
    }
    expect(corners).toEqual(new Set(['0,0','1,0','0,1','1,1']));
    g.dispose();
  });

  it('adds a supported window box only where the upper sill is clear', () => {
    const source = new T.Group();
    const glass = new T.MeshBasicMaterial();
    glass.name = 'glass';
    const window = new T.Mesh(new T.PlaneGeometry(1,1),glass);
    window.position.set(.25, .5, 1.01);
    source.add(new T.Mesh(new T.BoxGeometry(2,4,2),new T.MeshBasicMaterial()),window);
    const bake = () => bakeLibraryGeometry([{model:'creamHome',yaw:0,position:{x:0,y:0,z:0},
      size:{x:2.1,y:6,z:2.1}}],new Map([['creamHome',source]]),undefined,undefined,true)!;
    const open=bake();
    const obstruction=new T.Mesh(new T.BoxGeometry(.5,.2,.27),new T.MeshBasicMaterial());
    obstruction.position.set(.25,.07,1.25);
    source.add(obstruction);
    const blocked=bake();
    const count=(g:T.BufferGeometry)=>g.getAttribute('position').count;
    expect(count(open)).toBeGreaterThan(count(blocked));
    for (const g of [open,blocked]) {
      for (const name of ['color','hoofingtonFacade','windowGlass','normal']) {
        expect(g.getAttribute(name).count).toBe(count(g));
        expect(g.getAttribute(name).array.every(Number.isFinite)).toBe(true);
      }
      g.dispose();
    }
  });

  const types: FleetModel[] = ['delivery','van','taxi','tractor','firetruck','garbage-truck',
    'ambulance','sedan-sports','hatchback-sports','suv','truck'];
  it.each(types)('keeps %s trim above the road and off the shadow mesh', model => {
    const mesh = cabinAndGrille({model,name:model,cruise:8,lane:0,offset:0,origin:'pier',stops:[]});
    expect(mesh.castShadow).toBe(false);
    expect(mesh.geometry.boundingBox!.min.y).toBeGreaterThan(0);
    expect(mesh.geometry.getAttribute('color').array.every(Number.isFinite)).toBe(true);
    mesh.geometry.dispose();
    (mesh.material as T.Material).dispose();
  });

  it.each([true,false])('retains the axle centre and rolling radius with sport=%s', sport => {
    const g=turnedWheel(sport);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeCloseTo(-1);
    expect(g.boundingBox!.max.y).toBeCloseTo(1);
    expect(g.boundingBox!.max.x).toBeLessThanOrEqual(.5);
    const p=g.getAttribute('position');
    let radius=0;
    for(let i=0;i<p.count;i++) radius=Math.max(radius,Math.hypot(p.getY(i),p.getZ(i)));
    expect(radius).toBeCloseTo(1,5);
    g.dispose();
  });

  it('forms both traffic LODs without changing the original axles, driver rig or lamp channels', async () => {
    const loader = new GLTFLoader().register(()=>({
      name:'EXT_texture_webp',loadTexture:()=>Promise.resolve(new T.Texture()),
    }));
    const glb = readFileSync('public/assets/island-traffic/fleet.glb');
    const {scene} = await loader.parseAsync(Uint8Array.from(glb).buffer,'');
    for (const model of types) {
      const root = scene.children.find(c=>c.userData.fleetModel===model)!;
      const service = {model,name:model,cruise:8,lane:0,offset:0,origin:'pier',stops:[]} as const;
      const original = root.children.find(c=>c.userData.detail)!;
      const hubs=(group:T.Object3D)=>group.children.filter(n=>n.userData.part?.startsWith('wheel-'))
        .map(n=>n.position.toArray());
      const sockets=hubs(original);
      expect(sockets).toHaveLength(4);
      if(isPassengerCar({...service,stops:[]})){
        const car=passengerModel(root,{...service,stops:[]});
        const detail=car.children.find(n=>n.userData.detail)!;
        expect(hubs(detail)).toEqual(sockets);
        expect(detail.children.some(n=>n.name.endsWith('-driver'))).toBe(true);
        for(const lod of car.children){
          const lamps=new Set<string>();
          lod.traverse(n=>{
            if(!(n instanceof T.Mesh))return;
            if(n.material.name==='coachwork') {
              expect(n.geometry.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
              expect(n.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
            }
            if(/^(front|rear)-/.test(n.material.name))lamps.add(n.material.name);
          });
          expect(lamps).toEqual(new Set(['front-left','front-right','rear-left','rear-right']));
          const bounds=new T.Box3().setFromObject(lod,true);
          expect(bounds.min.y).toBeCloseTo(0,3);
        }
      } else {
        const form=commercialProfile({...service,stops:[]});
        const source=original.children.find(n=>n.userData.part==='body')!;
        original.updateMatrixWorld(true);
        source.traverse(n=>{
          if(!(n instanceof T.Mesh))return;
          const panel=formPanels(n.geometry,form,.005,n.matrixWorld);
          const count=panel.getAttribute('position').count;
          for(const attr of ['position','normal','uv']){
            const a=panel.getAttribute(attr);
            if(!a && !n.geometry.hasAttribute(attr))continue;
            expect(a.count).toBe(count);
            expect(a.array.every(Number.isFinite)).toBe(true);
          }
          expect(panel.index!.array.every(i=>i<count)).toBe(true);
          panel.dispose();
        });
      }
      expect(hubs(original)).toEqual(sockets);
    }
  });

  it.each(['district-tractor','district-truck','district-loader','district-delivery',
    'district-farmWagon','district-harvestCart','district-skiff','district-canoe',
    'harborSailboat','harborFishingBoat'] as const)('keeps %s grounded in a single painted batch', name=>{
    const g=kitShape(name);
    const result=finishVehicleKit(name.replace('district-',''),g);
    expect(result.boundingBox!.isEmpty()).toBe(false);
    expect(result.boundingBox!.min.y).toBeCloseTo(0,4);
    expect(result.groups).toHaveLength(0);
    expect(result.getAttribute('color').array.every(Number.isFinite)).toBe(true);
    result.dispose();
  });

  it.each(midwayIds)('retains finite paint on the %s ride and its moving parts', id => {
    const mat = new T.MeshStandardMaterial({vertexColors:true});
    const {rig} = midwayModel(id,mat,mat);
    const body = rig.children.at(-1) as T.Mesh;
    expect(body.geometry.hasAttribute('color')).toBe(true);
    rig.traverse(obj=>{
      if (!(obj instanceof T.Mesh)) return;
      const color = obj.geometry.getAttribute('color');
      if (color) expect(color.array.every(Number.isFinite)).toBe(true);
      obj.geometry.dispose();
    });
    mat.dispose();
  });
});
