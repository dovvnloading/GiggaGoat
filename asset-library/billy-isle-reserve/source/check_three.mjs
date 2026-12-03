/** Parse every delivered GLB using the game's actual installed Three.js.
 * No browser, GPU, game scene or external resource is needed.
 * node asset-library/billy-isle-reserve/source/check_three.mjs
 */
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import {Box3, FrontSide, Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const manifest=JSON.parse(await readFile(path.join(root,'manifest.json'),'utf8'));
const failures=[];
let checked=0;
for(const asset of manifest.assets){
  try{
    const raw=await readFile(path.join(root,asset.path));
    const buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
    const gltf=await new GLTFLoader().parseAsync(buffer,'');
    gltf.scene.updateMatrixWorld(true);
    const bounds=new Box3().setFromObject(gltf.scene);
    const size=bounds.getSize(new Vector3());
    assert.ok(Math.abs(bounds.min.y)<.002,`${asset.id}: floor pivot`);
    for(const [i,v] of size.toArray().entries())
      assert.ok(Math.abs(v-asset.dimensions_m[i])<.001,`${asset.id}: dimensions`);
    let triangles=0, primitives=0;
    gltf.scene.traverse(object=>{
      assert.ok(!object.isLight && !object.isCamera,'Exported review camera/light');
      if(!object.isMesh)return;
      primitives++;
      assert.ok(object.geometry.attributes.position.count>0,'Empty geometry');
      assert.ok(object.geometry.attributes.normal,'Missing normals');
      triangles+=object.geometry.index.count/3;
      for(const material of [].concat(object.material)){
        assert.equal(material.side,FrontSide,'Unreviewed double-sided material');
        assert.equal(material.transparent,false,'Unreviewed transparent material');
        material.dispose();
      }
      object.geometry.dispose();
    });
    assert.equal(triangles,asset.triangles,`${asset.id}: triangle count`);
    assert.equal(primitives,asset.primitives,`${asset.id}: primitive count`);
    checked++;
  }catch(error){failures.push({id:asset.id,error:error.message});}
}
const report={loader:'three/addons/loaders/GLTFLoader.js',
  version:JSON.parse(await readFile(path.join(root,'../../node_modules/three/package.json'),'utf8')).version,
  assetsChecked:manifest.assets.length,assetsPassed:checked,failures,
  checks:['Parse actual delivered GLBs','Native Y-up floor pivots and manifest dimensions',
          'Triangle and primitive counts','Opaque front-face materials','No camera or light nodes'],
  limitation:'Loader and geometry verification only; this does not exercise a GPU or the catalogue UI.'};
await writeFile(path.join(root,'review/three-loader-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(failures.length)process.exitCode=1;
