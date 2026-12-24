// node scripts/build-roman.mjs <original Young Aviator GLB>   (Python + Pillow, NumPy and SciPy for texture encoding)
// Joint landmarks are in metres from the source model pivot. Bake the 180 degree
// heading change into the mesh so all equipment uses the game's -Z forward.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { MeshoptSimplifier as opt } from 'meshoptimizer';
import { Euler, Quaternion, MathUtils } from 'three';
import { performanceClips } from './roman-motion.mjs';

const file = readFileSync(process.argv[2]);
const end = 20 + file.readUInt32LE(12);
const src = JSON.parse(file.subarray(20, end));
function read(index, Type) {
  const { byteOffset = 0, byteLength } = src.bufferViews[index];
  return new Type(file.buffer, file.byteOffset + end + 8 + byteOffset, byteLength / Type.BYTES_PER_ELEMENT);
}
const pos = read(1,Float32Array), uv = read(2,Float32Array), normal = read(3,Float32Array);
if (pos.length !== 481643*3) throw Error('Expected the Young Aviator Pose source mesh');
await opt.ready;
const features = new Float32Array(pos.length/3*5);
for (let i=0; i<pos.length/3; i++) {
  features.set(normal.subarray(i*3,i*3+3),i*5);
  features.set(uv.subarray(i*2,i*2+2),i*5+3);
}
const [indices,error] = opt.simplifyWithAttributes(read(0,Uint32Array),pos,3,features,5,
  [.011,.011,.011,.17,.17],null, 50000*3,.004,['Regularize']);
const [remap,count] = opt.compactMesh(indices);
console.log(count,'vertices',indices.length/3,'triangles, error',error);
const nodes=[], views=[], accessors=[], chunks=[], animations=[];
let length=0;
function pack(data, type, size, bounds=false) {
  const b=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
  const view=views.push({buffer:0,byteOffset:length,byteLength:b.length})-1;
  const padding=(-b.length)&3;
  chunks.push(b,Buffer.alloc(padding));
  length+=b.length+padding;
  if (!type) return view;
  const componentType=data instanceof Uint8Array?5121:data instanceof Uint32Array?5125:5126;
  const a={bufferView:view,componentType,type,count:data.length/size};
  if(bounds){
    a.min=Array(size).fill(Infinity);a.max=Array(size).fill(-Infinity);
    data.forEach((v,i)=>{let d=i%size;a.min[d]=Math.min(a.min[d],v);a.max[d]=Math.max(a.max[d],v);});
  }
  return accessors.push(a)-1;
}
const joints={}, bind=[], origin={};
const floor=.951382;
function bone(name,parent,x,y,z){
  const p=origin[parent]??[0,0,0];
  const xyz=origin[name]=[x,y+floor,z];
  const node={name,translation:xyz.map((v,i)=>v-p[i])};
  joints[name]=nodes.push(node)-1;
  if(parent)(nodes[joints[parent]].children??=[]).push(joints[name]);
  bind.push(1,0,0,0, 0,1,0,0, 0,0,1,0, -x,-xyz[1],-z,1);
}
bone('Hips',null,0,-.082,0);
bone('Spine','Hips',0,.055,.005);
bone('Chest','Spine',0,.274,.006);
bone('Neck','Chest',0,.54,.005);
bone('Head','Neck',0,.653,.003);
bone('Jaw','Head',0,.716,-.022);
const digits=['Thumb','Index','Middle','Ring','Little'];
const zs=[-.033,-.013,.01,.032,.054];
for(const s of [-1,1]){
  const side=s>0?'R':'L';
  bone('Collar'+side,'Chest',s*.064,.49,.018);
  bone('Arm'+side,'Collar'+side,s*.213,.495,.026);
  bone('Elbow'+side,'Arm'+side,s*.405,.486,.027);
  bone('Wrist'+side,'Elbow'+side,s*.602,.485,.019);
  digits.forEach((d,i)=>{
    const x=i?.676:.628;
    bone(d+side,'Wrist'+side,s*x,.485,zs[i]);
    bone(d+'Tip'+side,d+side,s*(x+(i===4?.021:.035)),.482,zs[i]-(i?0:.015));
  });
  bone('Thigh'+side,'Hips',s*.111,-.083,0);
  bone('Knee'+side,'Thigh'+side,s*.134,-.466,.002);
  bone('Ankle'+side,'Knee'+side,s*.164,-.835,.045);
  bone('Toe'+side,'Ankle'+side,s*.171,-.915,-.085);
}
const P=new Float32Array(count*3), N=new Float32Array(count*3), U=new Float32Array(count*2);
const J=new Uint8Array(count*4), W=new Float32Array(count*4);
const ramp=(a,b,v)=>MathUtils.smootherstep((v-a)/(b-a),0,1);
function skin(i,X,y,z){
  const s=X>0?'R':'L',x=Math.abs(X);
  const w={};
  const add=(key,m)=>{if(m>0)w[key]=(w[key]||0)+m};
  const leg=ramp(.019,-.155,y), knee=ramp(-.367,-.558,y);
  const ankle=ramp(-.773,-.879,y),toe=ramp(.045,.133,-z);
  const split=ramp(-.065,.065,X);
  for(const [side,k] of [['R',split],['L',1-split]]){
    add('Thigh'+side,leg*k*(1-knee)); add('Knee'+side,leg*k*(knee-ankle));
    add('Ankle'+side,leg*k*ankle*(1-toe));add('Toe'+side,leg*k*ankle*toe);
  }
  // The sides and back of the hair must move with the skull, even
  // outside the narrower neck mask. Otherwise the moving brow slips
  // under a helmet when Roman looks over his shoulder.
  const head=Math.max(ramp(.614,.663,y),ramp(.580,.666,y)*ramp(.21,.097,x)*ramp(.172,.056,z));
  const jaw=ramp(.719,.668,y)*ramp(.04,.105,-z)*ramp(.075,.03,x);
  const neck=(1-head)*ramp(.49,.604,y)*ramp(.158,.068,x)*ramp(.16,.06,z);
  add('Head',head*(1-jaw));add('Jaw',head*jaw);add('Neck',neck);
  // Keep the low armpit on the jacket, sharing the shoulder cap with the clavicle.
  const torso=1-leg-head-neck;
  const reach=ramp(.109,.25,x)*ramp(.353,.436,y);
  const upper=ramp(.152+.06*ramp(.48,.385,y),.29,x);
  const elbow=ramp(.329,.482,x),hand=ramp(.567,.638,x);
  add('Collar'+s,torso*reach*(1-upper));
  add('Arm'+s,torso*reach*(upper-elbow));add('Elbow'+s,torso*reach*(elbow-hand));
  if(hand){
    const d=z<-.027?0:z<-.001?1:z<.021?2:z<.043?3:4;
    const base=d?.676:.628,tip=base+(d===4?.021:.035);
    const digit=ramp(base-.018,base+.018,x),bend=ramp(tip-.014,tip+.015,x);
    add('Wrist'+s,hand*(1-digit));add(digits[d]+s,hand*digit*(1-bend));add(digits[d]+'Tip'+s,hand*digit*bend);
  }
  const mid=torso*(1-reach), spine=ramp(-.075,.133,y),chest=ramp(.127,.33,y);
  add('Hips',mid*(1-spine));add('Spine',mid*(spine-chest));add('Chest',mid*chest);
  const set=Object.entries(w).sort((a,b)=>b[1]-a[1]).slice(0,4);
  const sum=set.reduce((v,[,k])=>v+k,0);
  if(!sum)throw Error('Unbound vertex');
  set.forEach(([name,k],slot)=>{J[4*i+slot]=joints[name];W[4*i+slot]=k/sum});
}
remap.forEach((i,k)=>{
  if(i>=count)return;
  P.set([-pos[3*k],pos[3*k+1]+floor,-pos[3*k+2]],i*3);
  N.set([-normal[3*k],normal[3*k+1],-normal[3*k+2]],i*3);
  U.set(uv.subarray(k*2,k*2+2),i*2);
  skin(i,-pos[k*3],pos[k*3+1],-pos[k*3+2]);
});
const attributes={POSITION:pack(P,'VEC3',3,true),NORMAL:pack(N,'VEC3',3),TEXCOORD_0:pack(U,'VEC2',2),
  JOINTS_0:pack(J,'VEC4',4),WEIGHTS_0:pack(W,'VEC4',4)};
const mesh={name:'Roman',primitives:[{attributes,indices:pack(indices,'SCALAR',1),material:0}]};
const skinData={skeleton:0,joints:Object.values(joints),inverseBindMatrices:pack(new Float32Array(bind),'MAT4',16)};
nodes.push({mesh:0,skin:0,name:'Aviator'});
for(const [name,duration,pose] of performanceClips){
  const frames=Math.ceil(duration*30);
  const times=Array.from({length:frames+1},(_,i)=>i/frames);
  const samples=times.map(pose);
  const anim={name,samplers:[],channels:[]};
  const input=pack(new Float32Array(times.map(t=>t*duration)),'SCALAR',1,true);
  for(const key of Object.keys(samples[0])){
    const shift=key==='offset',node=joints[shift?'Hips':key];
    if(node===undefined)throw Error(key);
    const values=samples.flatMap(sample=>{
      const [x,y,z]=sample[key];
      if(shift)return nodes[node].translation.map((v,i)=>v+sample[key][i]);
      return new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ')).toArray();
    });
    const output=pack(new Float32Array(values),shift?'VEC3':'VEC4',shift?3:4);
    anim.channels.push({sampler:anim.samplers.push({input,output})-1,target:{node,path:shift?'translation':'rotation'}});
  }
  animations.push(anim);
}
// Join the final UV coastlines after simplification, before embedding the maps.
const buffers=[P,U,indices,...src.images.map(({bufferView})=>read(bufferView,Uint8Array))];
const bake=execFileSync('python',['scripts/roman-seams.py'],{
  input:Buffer.concat(buffers.flatMap(a=>[Buffer.from(Uint32Array.of(a.byteLength).buffer),
    Buffer.from(a.buffer,a.byteOffset,a.byteLength)])),
  maxBuffer:32*1024*1024,env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
let cursor=0;
const images=src.images.map((_,i)=>{
  const png=i===1;
  const size=bake.readUInt32LE(cursor);cursor+=4;
  const data=bake.subarray(cursor,cursor+size);cursor+=size;
  return {bufferView:pack(data),mimeType:png?'image/png':'image/jpeg'};
});
const doc={asset:{version:'2.0',generator:'Gigga-Goat / Young Aviator'},scene:0,scenes:[{nodes:[0,nodes.length-1]}],
  nodes,meshes:[mesh],animations,skins:[skinData],images,textures:src.textures,samplers:src.samplers,
  materials:src.materials,accessors,bufferViews:views,buffers:[{byteLength:length}]};
doc.materials[0].name='Roman • flight jacket, canvas and suede';
doc.materials[0].doubleSided=false;
const json=Buffer.from(JSON.stringify(doc));
const padded=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)]);
const words=(...values)=>Buffer.from(Uint32Array.from(values).buffer);
mkdirSync('public/assets/characters/roman',{recursive:true});
writeFileSync('public/assets/characters/roman/roman.glb',Buffer.concat([
  words(0x46546c67,2,28+padded.length+length,padded.length,0x4e4f534a),padded,words(length,0x004e4942),...chunks]));
