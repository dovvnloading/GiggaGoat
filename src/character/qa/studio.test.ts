// Opt-in studio capture. Freeze the actual game skin and mounts in world space.
// Preserve the source textures at their original resolution for the offline renderer.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { it, expect, vi } from 'vitest';
import {costumes,type CostumeId} from '../RomanCostumes';
import { GoatCharacter } from '../GoatCharacter';
import { RomanRig } from '../RomanRig';
import { Keepsakes } from '../../core/Keepsakes';
import { KeepsakeVisuals } from '../../core/KeepsakeVisuals';

const dir='.vite/roman-studio/';
function capture(root:T.Object3D,tag:string,id:CostumeId='land-shark'){
  const meshes=[];
  const chunks:Buffer[]=[];
  const write=(array:Float32Array|Uint32Array)=>chunks.push(Buffer.from(array.buffer,array.byteOffset,array.byteLength));
  const p=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();
  root.updateMatrixWorld(true);
  for(const o of root.getObjectsByProperty('isMesh',true)){
    if(!(o instanceof T.Mesh))continue;
    let shown=true;
    o.traverseAncestors(a=>{if(!a.visible)shown=false;});
    if(!shown || !o.visible)continue;
    const g=o.geometry,skin=o instanceof T.SkinnedMesh;
    const face=skin && o.name==='Roman face';
    const size=g.attributes.position.count;
    const positions=new Float32Array(size*3), normals=new Float32Array(size*3);
    const uvs=new Float32Array(size*2),colors=new Float32Array(size*3).fill(1);
    nm.getNormalMatrix(o.matrixWorld);
    for(let i=0;i<size;i++){
      p.fromBufferAttribute(g.attributes.position,i);
      n.fromBufferAttribute(g.attributes.normal,i);
      if(skin){
        n.add(p);
        o.applyBoneTransform(i,p);
        o.applyBoneTransform(i,n);
        n.sub(p);
      }
      p.applyMatrix4(o.matrixWorld);
      n.applyNormalMatrix(nm);
      positions.set([-p.x,p.z,p.y],i*3);
      normals.set([-n.x,n.z,n.y],i*3);
      const uv=g.attributes.uv;
      uvs.set([uv.getX(i),face?1-uv.getY(i):uv.getY(i)],i*2);
      const color=g.attributes.color;
      if(color)colors.set([color.getX(i),color.getY(i),color.getZ(i)],i*3);
    }
    const indices=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:size},(_,i)=>i);
    meshes.push({name:o.name,skin:face,size,indices:indices.length});
    write(positions);write(normals);write(uvs);write(colors);write(indices);
  }
  expect(meshes.some(m=>m.skin && m.name==='Roman face')).toBe(true);
  expect(meshes.some(m=>m.name===costumes[id].name)).toBe(true);
  expect(meshes.some(m=>m.name===id+'-hood')).toBe(costumes[id].hood);
  expect(meshes.some(m=>m.name===id)).toBe(true);
  writeFileSync(dir+tag+'.bin',Buffer.concat(chunks));
  writeFileSync(dir+tag+'.json',JSON.stringify(meshes));
}

it.runIf(process.env.ROMAN_STUDIO==='1')('exports Roman in the equipped costumes',async()=>{
  mkdirSync(dir,{recursive:true});
  vi.stubGlobal('self',globalThis);
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  const art=new GoatCharacter(undefined,{variant:'hero'});
  const book=new Keepsakes([],undefined,{bakery:false,encore:false,postal:false,boat:false,plane:false});
  const wardrobe=new KeepsakeVisuals(book,art,1);
  try{
    const loader=new GLTFLoader();
    const base='public/assets/characters/';
    const model=readFileSync(base+'roman/roman.glb');
    const end=20+model.readUInt32LE(12);
    const meta=JSON.parse(model.toString('utf8',20,end));
    const material=meta.materials[0],pbr=material.pbrMetallicRoughness;
    for(const [name,entry] of Object.entries({albedo:pbr.baseColorTexture,finish:pbr.metallicRoughnessTexture,normal:material.normalTexture})){
      const img=meta.images[meta.textures[entry.index].source];
      const view=meta.bufferViews[img.bufferView],start=end+8+(view.byteOffset??0);
      writeFileSync(dir+name+(img.mimeType==='image/png'?'.png':'.jpg'),model.subarray(start,start+view.byteLength));
    }
    const internal=art as unknown as {attachRig(g:GLTF):void,roman:RomanRig};
    internal.attachRig(await loader.parseAsync(Uint8Array.from(readFileSync(base+'goat/goat_hero.glb')).buffer,''));
    internal.roman=new RomanRig(await loader.parseAsync(Uint8Array.from(model).buffer,''));
    art.setRoman(true);
    book.equipped.back='land-shark';
    delete book.equipped.neck;
    book.revision++;
    const {actions,mixer}=internal.roman as unknown as {actions:Record<string,T.AnimationAction>,mixer:T.AnimationMixer};
    const poses:[string,number,string,CostumeId?][]=[
      ['Idle',.67,'portrait'],['Run',.47,'sprint'],['Walk',.07,'stride'],['Idle',.10,'rest'],
      ['Run',.16,'rex','wreck-a-rex'],['Idle',.67,'ghost','ghost-sheet'],['Walk',.78,'slime','slime-sling'],
      ['Run',.14,'rocket','soda-jumper'],['Idle',.67,'laundry','laundry-monster'],
      ['Walk',.06,'courier','meteor-mail'],['Idle',.12,'reserve','sneeze-tank']
    ];
    for(const [name,phase,tag,id='land-shark'] of poses){
      book.equipped.back=id;
      book.revision++;
      mixer.stopAllAction();
      const action=actions[name]!.reset().setEffectiveWeight(1).play();
      action.paused=true;
      action.time=phase*action.getClip().duration;
      mixer.update(0);
      wardrobe.update(new T.Vector3(0,1,-4),true);
      capture(internal.roman.model,tag,id);
    }
  }finally{wardrobe.dispose();art.dispose();vi.unstubAllGlobals();}
},60000);
