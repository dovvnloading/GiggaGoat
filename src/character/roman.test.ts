import { Tailor } from './CostumeTailor';
import {costumes,isCostume} from './RomanCostumes';
import { readFileSync } from 'node:fs';
import { describe,expect,it,vi } from 'vitest';
import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { GoatCharacter } from './GoatCharacter';
import { RomanRig } from './RomanRig';
import { GoatRagdoll, PhysicsWorld } from '../physics';
import { Keepsakes, WEARABLES } from '../core/Keepsakes';
import { KeepsakeVisuals } from '../core/KeepsakeVisuals';
import { makeKeepsakeGeometry } from '../core/KeepsakeModels';
import { romanCuts } from '../core/RomanWardrobe';
import { isCrafted } from '../missions/crafted';

const parse=(path:string)=>new GLTFLoader().parseAsync(Uint8Array.from(
  readFileSync('public/assets/characters/'+path)).buffer,'');

describe('Roman and his goat form',()=>{
  it('wraps the weave across the join on closed outfit panels',()=>{
    for(const n of [12,24,32,40,48]){
      const cloth=new Tailor();
      cloth.grid(n,2,0xffffff,(a,y)=>[Math.sin(a),y,Math.cos(a)]);
      for(let j=0;j<=2;j++){
        const i=j*(n+1);
        expect(cloth.uv.slice(2*i,2*i+2)).toEqual(cloth.uv.slice(2*(i+n),2*(i+n)+2));
      }
    }
  });
  it('uses weighted hands and shoes, swaps the complete wardrobe and restores the goat sockets',async()=>{
    vi.stubGlobal('self',globalThis);
    vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
    const world=await PhysicsWorld.create();
    world.createGround();
    const goat=new GoatRagdoll(world,{id:'player'});
    const art=new GoatCharacter(goat);
    const book=new Keepsakes([],undefined,{bakery:false,encore:false,postal:false,boat:false,plane:false});
    const wardrobe=new KeepsakeVisuals(book,art,1);
    try {
      const rig=art as unknown as {attachRig(gltf:GLTF):void;roman:RomanRig};
      rig.attachRig(await parse('goat/goat_hero.glb'));
      const source=await parse('roman/roman.glb');
      // Simulate a delayed first request. The hero stays active throughout
      // decoding, and additional presses must share the same download.
      const load=vi.spyOn(RomanRig,'load').mockImplementation(async()=>new RomanRig(source));
      try{
        vi.stubGlobal('window',{});
        vi.stubGlobal('document',{});
        art.prepareRoman();
        art.prepareRoman();
        expect(art.preparingRoman).toBe(true);
        expect(art.isRoman).toBe(false);
        expect(art.canSwitch).toBe(false);
        expect(art.root.getObjectByName('rigged goat | hero')).toBeDefined();
        await vi.waitFor(()=>expect(art.preparingRoman).toBe(false),{interval:5});
        expect(art.canSwitch).toBe(true);
        art.prepareRoman();
        expect(load).toHaveBeenCalledTimes(1);
      }finally{
        load.mockRestore();
        vi.unstubAllGlobals();
      }
      const skin=source.scene.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh;
      for(const joint of ['Jaw','ThumbL','IndexTipR','AnkleR','ToeL','ElbowR']){
        expect(skin.skeleton.getBoneByName(joint),joint).toBeTruthy();
      }
      const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
      (skin.material as T.Material).onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
      expect(shader.vertexShader).toContain('romanRest=position;');
      expect(shader.fragmentShader).toContain('romanFabric(sampledDiffuseColor.rgb)');
      expect(shader.fragmentShader).toContain('romanFabric(emissiveColor.rgb)');
      for(const map of ['map','emissiveMap','normalMap','metalnessMap','roughnessMap']){
        expect(shader.fragmentShader).toContain('romanAtlas( '+map+',');
      }
      const weights=skin.geometry.getAttribute('skinWeight');
      let error=0;
      for(let i=0;i<weights.count;i++){
        error=Math.max(error,Math.abs(1-weights.getX(i)-weights.getY(i)-weights.getZ(i)-weights.getW(i)));
      }
      expect(error).toBeLessThan(.00001);
      const homes=Object.values(art.mounts).map(m=>m.parent);
      for(let i=0;i<70;i++)world.step(1/60);
      const camera=new T.Vector3(1,2,3);
      const bareHarness=makeKeepsakeGeometry('roman-harness');
      const strapVertices=bareHarness.getAttribute('position').count;
      bareHarness.dispose();
      const instruments=new Map<string,T.BufferGeometry>();
      const harness=()=>art.mounts.back.children.find(o=>o.name.endsWith('flight harness')) as T.Mesh;
      for(const item of WEARABLES){
        delete book.equipped.head;
        delete book.equipped.neck;
        delete book.equipped.back;
        book.equipped[item.slot]=item.id;
        book.revision++;
        art.setRoman(true);
        art.update(.05,1);
        wardrobe.update(camera,true);
        const mesh=art.mounts[item.slot].getObjectByName(item.id) as T.Mesh;
        expect(mesh,item.id).toBeDefined();
        expect(mesh.position.toArray()).toEqual(romanCuts[item.id].slice(0,3));
        expect(mesh.getWorldPosition(new T.Vector3()).toArray().every(Number.isFinite)).toBe(true);
        expect(mesh.geometry.boundingBox?.isEmpty()).toBe(false);
        expect(art.root.getObjectByName('rigged goat | hero')).toBeUndefined();
        if(isCostume(item.id)){
          const suit=art.root.getObjectByName(costumes[item.id].name) as T.SkinnedMesh;
          expect(suit.skeleton===skin.skeleton).toBe(true);
          expect(skin.visible).toBe(false);
          expect(art.root.getObjectByName('Roman face')?.visible).toBe(true);
          const sw=suit.geometry.getAttribute('skinWeight');
          let maxError=0;
          for(let i=0;i<sw.count;i++)maxError=Math.max(maxError,Math.abs(1-sw.getX(i)-sw.getY(i)));
          expect(maxError).toBeLessThan(.00001);
        }else {
          expect(skin.visible).toBe(true);
          if(item.slot==='back'){
            const straps=harness();
            // Crafted prizes are built with their own fastenings.
            expect(straps.visible,item.id).toBe(!isCrafted(item.id));
            if(isCrafted(item.id))expect(mesh.children,item.id).toHaveLength(1);
            else {
              expect(straps.geometry.getAttribute('position').count,item.id).toBeGreaterThan(strapVertices);
              expect(straps.geometry.groups,item.id).toHaveLength(0);
              instruments.set(item.id,straps.geometry);
            }
          }
        }
        art.setRoman(false);
        art.update(.05,1);
        wardrobe.update(camera,true);
        expect(art.root.getObjectByName('rigged goat | hero')).toBeDefined();
        Object.values(art.mounts).forEach((m,i)=>expect(m.parent===homes[i]).toBe(true));
        expect(art.root.getObjectByName(item.id)===mesh).toBe(true);
        expect(skin.visible).toBe(true);
        expect(rig.roman.model.getObjectByName('Roman face')).toBeUndefined();
      }
      art.setRoman(true);
      expect(new Set(instruments.values()).size).toBe(instruments.size);
      Object.assign(book.equipped,{head:'harbour-cap',neck:'lamp-charm',back:'dispatch-satchel'});
      book.revision++;
      const saved={...book.equipped};
      for(const loan of ['ghost-sheet','wreck-a-rex','slime-sling','land-shark','ghost-sheet',false] as const){
        wardrobe.update(camera,true,undefined,0,loan);
        expect(book.equipped).toEqual(saved);
        expect(art.mounts.head.getObjectByName('harbour-cap')!==undefined).toBe(!loan || !costumes[loan].hood);
        expect(skin.visible).toBe(!loan);
        if(!loan)expect(harness().geometry===instruments.get('dispatch-satchel')).toBe(true);
        const visible=Object.values(costumes).filter(c=>art.root.getObjectByName(c.name));
        expect(visible.map(c=>c.name)).toEqual(loan?[costumes[loan].name]:[]);
      }
      for(const size of [.6,1,1.6,3] as const){
        goat.resize(size);
        art.update(.05,1);
        expect(rig.roman.model.scale.x).toBe(size);
        expect(art.mountWorldPosition('head').y).toBeGreaterThan(goat.torso.translation().y);
      }
    } finally {
      wardrobe.dispose();art.dispose();world.dispose();vi.unstubAllGlobals();
    }
  });

  it('gives Roman a running leap and steering, and the goat a longer rush',async()=>{
    async function measure(aviator:boolean) {
      const world=await PhysicsWorld.create();
      world.createGround();
      const g=new GoatRagdoll(world);
      try{
        for(let i=0;i<80;i++)world.step(1/60);
        g.locomotion.setInput({aviator,sprint:true,canSprint:true,z:1});
        const start=g.torso.linvel().z;
        g.interactions.headbutt(.65,!aviator);
        const rush=start-g.torso.linvel().z;
        for(let i=0;i<40;i++)world.step(1/60);
        g.locomotion.requestJump();
        world.step(1/60);
        const rise=g.torso.linvel().y;
        g.locomotion.setInput({z:0,x:1});
        for(let i=0;i<16;i++)world.step(1/60);
        return {rise,rush,steer:g.torso.linvel().x};
      } finally {world.dispose();}
    }
    const roman=await measure(true), goat=await measure(false);
    expect(roman.rise).toBeGreaterThan(goat.rise+1);
    expect(roman.steer).toBeGreaterThan(goat.steer+.25);
    expect(goat.rush).toBeGreaterThan(roman.rush+1);
  });
});
