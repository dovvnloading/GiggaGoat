import {costumeIds,costumes,isCostume,type CostumeId} from './RomanCostumes';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {GoatCharacter} from './GoatCharacter';
import {RomanRig} from './RomanRig';
import {updateSail} from './mesh';
import {Keepsakes,WEARABLES,type Slot} from '../core/Keepsakes';
import {KeepsakeVisuals} from '../core/KeepsakeVisuals';
import {makeKeepsakeGeometry} from '../core/KeepsakeModels';
import {SoftwareGameRenderer} from '../core/SoftwareGameRenderer';
import {Sheet,load,texture,output} from './qa/render-fixture';
import {OutfitReel} from './qa/outfit-reel';
import {Surface} from './qa/contacts';

const hoodIds:string[]=costumeIds.filter(id=>costumes[id].hood);
const choices=(slot:Slot)=>[undefined,...WEARABLES.filter(item=>item.slot===slot).map(item=>item.id)];
const outfits:Keepsakes['equipped'][]=[];
for(const back of choices('back'))for(const head of choices('head'))for(const neck of choices('neck'))
  outfits.push({head,neck,back} as Keepsakes['equipped']);
type Mixer={actions:Record<string,T.AnimationAction>,model:T.Group,mixer:T.AnimationMixer};
type Internals={attachRig(data:GLTF):void,rig:Mixer,roman:RomanRig,actionValue:string};
const plain=(v:T.Vector3)=>v.toArray().map(x=>Math.round(x*1000));
const pos=new T.Vector3();
type Contact={count:number,frame:string,box:T.Box3,region:Record<string,number>};
const keys=(slot:Slot)=>WEARABLES.filter(w=>w.slot===slot).map(w=>w.id);
const sailName='optional hang-glider cosmetic';
const outputDir='.vite/outfits';
const samples=Number(process.env.WARDROBE_HZ??30);
const sweep=process.env.WARDROBE_SWEEP==='1';
const selected=process.env.WARDROBE_FOCUS?.split(',')??[];
function regionFor(skin:T.SkinnedMesh){
  const p=skin.geometry.getAttribute('skinIndex'),j=skin.geometry.index!;
  const names=skin.skeleton.bones.map(b=>b.name.replace('joint_',''));
  return (face:number)=>names[p.getX(j.getX(face*3))]!;
}

it.runIf(process.env.WARDROBE_QA==='1')('audits every player loadout through the authored clips',async()=>{
  vi.stubGlobal('self',globalThis);
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  mkdirSync(outputDir,{recursive:true});
  mkdirSync(output,{recursive:true});
  const reel=process.env.WARDROBE_REEL==='1'?new OutfitReel():undefined;
  if(reel && (sweep || selected.length))throw Error('Capture reels separately from focused or contact checks');
  const art=new GoatCharacter(undefined,{variant:'hero'});
  const book=new Keepsakes([],undefined,{bakery:false,encore:false,postal:false,boat:false,plane:false});
  const wardrobe=new KeepsakeVisuals(book,art,1);
  wardrobe.material.map=texture(readFileSync('public/assets/generated/keepsake-materials.webp'),true);
  const internals=art as unknown as Internals;
  const camera=new T.Vector3(1,2,-3);
  const scene=new T.Scene();
  scene.add(art.root);
  scene.background=new T.Color(0xaac1e1);
  let pixels!:ImageData;
  const renderer=new SoftwareGameRenderer({} as HTMLCanvasElement,{
    createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}) as ImageData,
    putImageData:image=>{pixels=image;},
  });
  renderer.setClearColor(new T.Color(0xebe1ff));
  const review=process.env.WARDROBE_INSPECT;
  const preset=review==='workwear'||review==='instruments'?review:review==='review'?'closeups':review==='shark'?'shark-motion':review==='prizes'?'prize-motion':undefined;
  const inspect:string[][]=JSON.parse(preset?readFileSync('src/character/qa/'+preset+'.json','utf8'):review||'[]');
  const tile=review==='workwear'?608:review==='instruments'?480:review==='prizes'?704:392;
  const sheet=new Sheet(review==='workwear'?4:3);
  const eye=new T.PerspectiveCamera(32,1,.01,100);
  const sail=art.mounts.back.getObjectByName(sailName)!;
  const cache=new Map<T.BufferGeometry,Surface>();
  const pinCache=new Map<T.BufferGeometry,Surface>();
  const surface=(mesh:T.Mesh,store=cache)=>{
    if(!store.has(mesh.geometry))store.set(mesh.geometry,new Surface(mesh.geometry));
    return store.get(mesh.geometry)!.update(mesh);
  };
  function equip(outfit:Keepsakes['equipped'],time:number){
    delete book.equipped.head;delete book.equipped.neck;delete book.equipped.back;
    Object.assign(book.equipped,outfit);
    book.revision++;
    wardrobe.update(camera,true);
    const rotor=art.mounts.head.getObjectByName('whirlybird-rotor');
    if(rotor)rotor.rotation.y=time*28;
    for(const mount of Object.values(art.mounts))mount.updateMatrixWorld(true);
  }
  const basicHarness=makeKeepsakeGeometry('roman-harness');
  const strapTriangles=basicHarness.getAttribute('position').count/3;
  basicHarness.dispose();
  const ship=new T.Mesh(makeKeepsakeGeometry('ufo-claw','coat'),wardrobe.material);
  const controls=new T.Mesh(makeKeepsakeGeometry('flight-deck'),wardrobe.material);
  ship.add(controls);
  try{
    internals.attachRig(await load('goat/goat_hero.glb'));
    internals.roman=new RomanRig(await load('roman/roman.glb'));
    expect(art.canSwitch).toBe(true);
    const rows=outfits.map(({head,neck,back},i)=>[i+1,head??'',neck??'',back??'',
      head && back && hoodIds.includes(back)?'hood':'']);
    for(const roman of [true,false]){
      const form=roman?'roman':'goat';
      if(process.env.WARDROBE_FORM && process.env.WARDROBE_FORM!==form)continue;
      art.setRoman(roman);
      const rig=roman ? internals.roman as unknown as Mixer : internals.rig;
      const skin=rig.model.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh;
      const bodyRegion=regionFor(skin);
      if(!roman)expect(rig.model.name).toBe('rigged goat | hero');
      if(sweep)for(const back of hoodIds)for(const head of keys('head')){
        equip({head,back} as Keepsakes['equipped'],0);
        delete book.equipped.back;
        book.revision++;
        wardrobe.update(camera,true);
        expect(art.mounts.head.children.filter(o=>o instanceof T.Mesh).map(o=>o.name)).toEqual([head]);
      }
      const stats=new Map<string,{poses:number,peak:Contact}>();
      const regions:Record<string,Record<string,{n:number,code:string}>>={};
      const log:Record<string,Record<string,number>>={};
      const report=()=>{
        const data=Object.fromEntries([...stats].map(([id,{peak,poses}])=>[id,
          {poses,count:peak.count,frame:peak.frame,box:[...plain(peak.box.min),...plain(peak.box.max)],region:peak.region}]));
        writeFileSync(outputDir+'/'+form+'.json',JSON.stringify({data,log,regions}));
      };
      let frameCount=0;
      const sharkCheck=process.env.SHARK_CHECK==='1' && roman;
      const cuts=new Map<CostumeId,Map<string,T.SkinnedMesh>>();
      const coverage=outfits.map(({head,neck,back})=>({head,neck,back,poses:0,hidden:0,gearContacts:0}));
      const crossings=new Set<string>();
      const clips:Record<string,T.AnimationAction>={...rig.actions};
      if(!roman)clips.Glide=rig.actions.Jump!;
      if(reel)clips.Pilot=roman?rig.actions.Ride!:rig.actions.Idle!;
      else{
        clips.Deploy=clips.Glide!;
        clips.Retract=clips.Glide!;
        if(roman)clips.Tether=clips.Run!;
        else {clips.AirBleat=clips.Bleat!;clips.AirHeadbutt=clips.Headbutt!;}
      }
      for(const [name,action] of Object.entries(clips)){
        if(process.env.WARDROBE_CLIP && !process.env.WARDROBE_CLIP.split(',').includes(name))continue;
        rig.mixer.stopAllAction();
        action.reset().setEffectiveWeight(1).play();
        action.paused=true;
        const duration=action.getClip().duration;
        const folding=name==='Deploy'||name==='Retract';
        const opening=name==='Deploy';
        if(folding)updateSail(sail,!opening,0);
        if(folding && roman){
          const jump=rig.actions.Jump!.reset().play();
          jump.paused=true;
        }
        const count=folding?(opening?18:10):reel?8:samples>0?Math.ceil(duration*samples):5;
        for(let frame=0;frame<count;frame++){
          const t=reel||samples?frame/count:(frame+.25)/count;
          const code=name+'-'+frame;
          log[code]={};
          action.time=t*duration;
          if(folding && roman){
            const weight=T.MathUtils.damp(Number(!opening),Number(opening),22,(frame+1)/60);
            action.setEffectiveWeight(weight);
            rig.actions.Jump!.time=.52;
            rig.actions.Jump!.setEffectiveWeight(1-weight);
          }
          rig.mixer.update(0);
          if(name==='Tether'){
            const {reach}=rig as unknown as {reach:T.Quaternion};
            rig.model.getObjectByName('ArmR')!.quaternion.slerp(reach,.88);
          }
          const flying=name==='Glide'||name.startsWith('Air')||opening;
          internals.actionValue=flying?'glide':'stand';
          updateSail(sail,flying,folding?1/60:0);
          art.root.updateMatrixWorld(true);
          if(inspect.length){
            for(const [who,pose,head,neck,back,angle,height,y,z,label] of inspect){
              if(form!==who||pose!==code)continue;
              equip({head:head||undefined,neck:neck||undefined,back:back||undefined} as Keepsakes['equipped'],action.time);
              const target=new T.Vector3(0,Number(y),Number(z));
              eye.position.set(Math.sin(Number(angle)),.19,Math.cos(Number(angle)))
                .multiplyScalar(Number(height)/.57349).add(target);
              eye.lookAt(target);
              renderer.setSize(tile,tile,false);
              renderer.render(scene,eye);
              sheet.add(pixels,form+'  /  '+code+'  /  '+label);
            }
            frameCount++;
            continue;
          }
          const body=surface(skin);
          const items=new Map<string,T.Mesh[]>();
          const parts=new Map<string,Surface[]>();
          function record(key:string,root:T.Object3D){
            const list:Surface[]=[];
            root.traverseVisible(o=>{
              if(!(o instanceof T.Mesh))return;
              if(!reel){list.push(surface(o,key.startsWith('fitted-')?pinCache:cache));return;}
              const clone=new T.Mesh(o.geometry,o.material);
              clone.matrixAutoUpdate=false;
              clone.matrix.copy(o.matrixWorld);
              if(!items.has(key))items.set(key,[]);
              items.get(key)!.push(clone);
            });
            if(list.length)parts.set(key,list);
          }
          const active=(id:string)=>!selected.length||selected.includes(id);
          for(const item of WEARABLES){
            if(!active(item.id))continue;
            equip({[item.slot]:item.id},action.time);
            const mesh=art.mounts[item.slot].getObjectByName(item.id) as T.Mesh;
            if(!mesh)throw new Error(code+' missing '+item.id);
            record(item.id,mesh);
            if(hoodIds.includes(item.id)){
              const hood=art.mounts.head.children.find(o=>o instanceof T.Mesh)!;
              record(item.id+'-hood',hood);
            }
            const harness=art.mounts.back.getObjectByName('Roman • flight harness');
            const supportKey=isCostume(item.id)?'fitted-harness':sail.visible?'harness':'harness-'+item.id;
            if(harness?.visible && !parts.has(supportKey) && !items.has(supportKey))record(supportKey,harness);
          }
          equip({},action.time);
          const patch=art.mounts.back.getObjectByName('Roman • aviator patch');
          if(patch)record('patch',patch);
          if(sail.visible){
            record('sail',sail);
            const saddle=art.mounts.back.getObjectByName('flight-saddle');
            if(saddle?.visible)record('saddle',saddle);
          }
          if(name==='Pilot'||(roman && name==='Ride')||(!roman && name==='Idle')){
            ship.position.set(0,roman?.83:.64,0);
            controls.visible=roman;
            ship.updateMatrixWorld(true);
            record('cockpit',ship);
          }
          if(reel){
            if(roman && name!=='Pilot'){
              for(const neck of keys('neck')){
                equip({back:costumeIds.find(active)!,neck},action.time);
                record('fitted-'+neck,art.mounts.neck.getObjectByName(neck)!);
              }
              equip({},action.time);
            }
            const mounts=Object.values(art.mounts);
            const visibility=mounts.map(m=>m.visible);
            for(const m of mounts)m.visible=false;
            const angle=2.92-2.58*(1-Math.cos(Math.PI*t))*.5;
            reel.capture(form,name,t,angle,scene,items,outfits,back=>{
              equip({back},action.time);
            });
            equip({},action.time);
            mounts.forEach((m,i)=>m.visible=visibility[i]!);
            frameCount++;
            continue;
          }
          let checking:CostumeId|undefined;
          const test=(a:string,b:string)=>{
            if(!parts.has(a))return;
            const key=(checking?checking+': ':'')+a+' / '+b;
            const hits:Contact={count:0,frame:code,box:new T.Box3(),region:{}};
            for(const x of parts.get(a)!)for(const y of b==='skin'?[body]:parts.get(b)??[]){
              x.contacts(y,(i,j,p)=>{
                if(a.startsWith('arm') && b==='body'){
                  const geo=x.geometry;
                  const reach=Math.abs(geo.getAttribute('position').getX(geo.index!.getX(i*3)));
                  if(reach<.395)return; // shoulders join the torso at the armhole
                }
                if(b.startsWith('harness-') && (a==='pants-medal'||a==='backstage-rosette') && j<strapTriangles)
                  return; // The pin itself attaches to the leather, clear of the mounted tool.
                if(a==='fitted-lamp-charm' && b==='body' && pos.copy(p).applyMatrix4(x.inverse).y<0)
                  crossings.add(code+' '+checking+' lantern intersects clothing below hook');
                hits.count++;
                hits.box.expandByPoint(pos.copy(p).applyMatrix4(x.inverse));
                if(b==='skin'){
                  const region=bodyRegion(j);
                  hits.region[region]=(hits.region[region]??0)+1;
                }
              });
            }
            if(!hits.count)return;
            const row=regions[a]??={};
            for(const [joint,n] of Object.entries(hits.region))if(n>(row[joint]?.n??0))row[joint]={n,code};
            log[code]![key]=hits.count;
            const stat=stats.get(key)??{poses:0,peak:hits};
            stat.poses++;
            if(stat.peak.count<hits.count)stat.peak=hits;
            stats.set(key,stat);
          };
          if(roman && (sweep||sharkCheck)){
            for(const neck of keys('neck')){
              equip({back:costumeIds.find(active)!,neck},action.time);
              record('fitted-'+neck,art.mounts.neck.getObjectByName(neck)!);
            }
            for(const back of costumeIds.filter(active)){
              checking=back;
              const segments=cuts.get(back)??new Map<string,T.SkinnedMesh>();
              cuts.set(back,segments);
              const hood=back+'-hood';
              equip({back},action.time);
              rig.model.updateMatrixWorld(true);
              const suit=rig.model.getObjectByName(costumes[back].name) as T.SkinnedMesh;
              const face=rig.model.getObjectByName('Roman face') as T.SkinnedMesh;
              if(!suit || !face || skin.visible)throw Error('Costume body swap failed');
              const g=suit.geometry;
              if(!segments.size){
                const zones=g.userData.sections as Record<string,[number,number]>;
                for(const [id,[start,end]] of Object.entries(zones)){
                  const geo=new T.BufferGeometry();
                  for(const key of Object.keys(g.attributes))geo.setAttribute(key,g.getAttribute(key));
                  geo.setIndex(Array.from(g.index!.array.slice(start,end)));
                  const m=new T.SkinnedMesh(geo);
                  m.bind(suit.skeleton,suit.bindMatrix);
                  segments.set(id,m);
                }
              }
              parts.set('face',[surface(face)]);
              for(const [id,m] of segments){
                m.matrixWorld.copy(suit.matrixWorld);
                m.bindMatrixInverse.copy(suit.bindMatrixInverse);
                parts.set(id,[surface(m)]);
              }
              const zones=[...segments.keys()];
              const pins=keys('neck').map(n=>'fitted-'+n);
              for(const pin of pins){
                test(hood,pin);
                test(pin,'sail');
                if(sail.visible)test(pin,'fitted-harness');
              }
              test(hood,'fitted-harness');
              test(back,'face');
              for(const pin of pins)test(pin,back);
              if(!costumes[back].hood)for(const hat of keys('head')){
                for(const zone of zones)test(hat,zone);
                for(const pin of pins)test(hat,pin);
                test(hat,'fitted-harness');
              }
              for(const item of [...pins,hood,back,'sail',...(sail.visible?['fitted-harness']:[])]){
                for(const id of zones)test(item,id);
              }
              for(const pair of [['armR','body'],['armL','body'],['armR','armL'],['legR','legL'],['armR','legR'],['armL','legL'],
                ['armL','legR'],['armR','legL'],['tail','legR'],['tail','legL'],['face','body'],
                ['armL','tail'],['armR','tail'],['armR','face'],['armL','face']] as const)test(pair[0],pair[1]);
              // The suit is sewn at the collar and dorsal seam. Pins enter
              // the bib and the face mask overlaps the lining at the throat.
              const seams=['fitted-harness / body',hood+' / body',back+' / body','face / body',
                ...pins.map(pin=>pin+' / body')];
              const collisions=Object.keys(log[code]!).filter(key=>key.startsWith(back+': ') && !seams.includes(key.slice(back.length+2)));
              if(collisions.length)crossings.add(code+' suit collision '+collisions.join(', '));
              for(const id of [...zones,'face'])parts.delete(id);
            }
            checking=undefined;
            equip({},action.time);
            if(sharkCheck){frameCount++;continue;}
          }
          const heads=[...keys('head'),...hoodIds.map(id=>id+'-hood')];
          const collars=keys('neck');
          for(const id of parts.keys())if(id!=='cockpit' && !(roman && (id.startsWith('fitted-') || isCostume(id)||hoodIds.some(h=>id===h+'-hood'))))test(id,'skin');
          for(const h of heads)for(const n of collars)if(!roman||!h.endsWith('-hood'))test(h,n);
          for(const b of [...keys('back'),'sail','patch','harness','saddle','cockpit']){
            for(const h of heads)if(!h.endsWith('-hood')||b===h.slice(0,-5)||b==='harness'||b==='sail')test(h,b);
            if(!roman||!isCostume(b))for(const n of collars)test(n,b);
          }
          if(roman && !sail.visible)for(const b of keys('back')){
            if(isCostume(b))continue;
            for(const piece of [...keys('head'),...collars])test(piece,'harness-'+b);
          }
          if(sweep){
            const visible=(id:string,root:T.Object3D)=>{
              const ref=parts.get(id);
              if(!ref)throw Error(form+' '+code+' missing layer '+id);
              let i=0;
              root.traverseVisible(o=>{
                if(!(o instanceof T.Mesh))return;
                const part=ref[i++];
                if(!part||part.geometry!==o.geometry||!part.matrix.equals(o.matrixWorld))
                  throw Error(form+' '+code+' changed geometry or transform '+id);
              });
              if(i!==ref.length)throw Error('Incomplete layer '+id);
            };
            for(const row of coverage){
              const {head,neck,back}=row;
              equip({head,neck,back},action.time);
              const hood=back && hoodIds.includes(back);
              const h=hood ? back+'-hood' : head;
              const hat=art.mounts.head.children.find(o=>o instanceof T.Mesh);
              if(art.mounts.head.children.filter(o=>o instanceof T.Mesh && o.visible).length!==Number(!!h))
                throw Error('Duplicate or missing head layer '+h);
              if(h && hat)visible(h,hat);
              else if(h || hat)throw Error('Wrong head slot '+h);
              const badge=art.mounts.neck.children.find(o=>o instanceof T.Mesh);
              if(neck && badge)visible(roman && isCostume(back)?'fitted-'+neck:neck,badge);
              else if(neck || badge)throw Error('Wrong neck slot '+neck);
              const pack=back && art.mounts.back.getObjectByName(back);
              const show=back && !sail.visible && (roman||back!=='ufo-claw');
              if(show && pack?.visible)visible(back,pack);
              else if(show || pack?.visible)throw Error('Wrong pack '+back);
              if(roman){
                const suited=isCostume(back);
                if(skin.visible===suited || !!rig.model.getObjectByName('Roman face')!==suited ||
                  (suited && !rig.model.getObjectByName(costumes[back].name)))
                  throw Error('Costume not restored at '+code);
              }
              if(sail.visible)visible('sail',sail);
              const patch=art.mounts.back.getObjectByName('Roman • aviator patch');
              if(!back && !sail.visible && roman){
                if(!patch?.visible)throw Error('Missing aviator patch');
                visible('patch',patch);
              }else if(patch?.visible)throw Error('Stray patch');
              const support=art.mounts.back.getObjectByName(roman?'Roman • flight harness':'flight-saddle');
              if((!!show && roman && !isCostume(back))||sail.visible){
                if(!support?.visible)throw Error('Missing flight mount');
                visible(roman?(isCostume(back)?'fitted-harness':sail.visible?'harness':'harness-'+back):'saddle',support);
              }else if(support?.visible)throw Error('Stray flight mount');
              if(hood && head)row.hidden++;
              if(book.equipped.head!==head)throw Error('Lost hat under hood');
              const here=log[code]!;
              for(const contact of [h+' / '+neck,h+' / '+back,neck+' / '+back,
                h+' / sail',neck+' / sail',...(support?.visible?[h+(roman && isCostume(back)?' / fitted-harness':' / harness'),h+' / saddle',neck+' / saddle']:[]),
                ...(patch?.visible?[h+' / patch',neck+' / patch']:[]),
                ...(support?.visible && roman && !isCostume(back) && !sail.visible?
                  [h+' / harness-'+back,neck+' / harness-'+back]:[]),
                ...(support?.visible && neck==='lamp-charm' && sail.visible && !isCostume(back)?['lamp-charm / harness']:[]),
                ...(back==='ufo-claw'?[h+' / cockpit',neck+' / cockpit']:[])]){
                if(here[contact]){row.gearContacts++;crossings.add(code+' '+contact);}
              }
              row.poses++;
            }
          }
          frameCount++;
        }
        if(!inspect.length && !reel){
          if(sharkCheck)writeFileSync(outputDir+'/shark.json',JSON.stringify({log,peak:[...stats].map(([k,v])=>[k,v.peak.box,v.peak.frame])}));
          else report();
        }
      }
      expect(frameCount).toBeGreaterThan(0);
      if(sharkCheck && crossings.size)throw Error([...crossings].slice(0,8).join('\n'));
      if(sweep){
        writeFileSync(outputDir+'/'+form+'-coverage.json',JSON.stringify({coverage,crossings:[...crossings]}));
        expect([...crossings]).toEqual([]);
        for(const [item,hits] of Object.entries(regions)){
          const invalid=Object.keys(hits).filter(joint=>{
            if(item==='sail')return true;
            if(roman)return /Elbow|Hand|Wrist/.test(joint);
            if(keys('neck').some(k=>k===item))return joint==='41';
            return keys('back').some(k=>k===item) && /^(30|3[3-8])$/.test(joint);
          });
          expect(invalid,form+' '+item+' intersections').toEqual([]);
        }
        expect(coverage.every(row=>row.poses===frameCount)).toBe(true);
        coverage.forEach((row,i)=>rows[i]!.push(row.poses,row.gearContacts));
        if(roman && !process.env.WARDROBE_CLIP){
          const picks=coverage.filter(row=>row.back==='land-shark');
          const rowsByClip=Object.keys(log).reduce<Record<string,number>>((acc,key)=>{
            const name=key.split('-')[0]!;
            acc[name]=(acc[name]??0)+1;
            return acc;
          },{});
          writeFileSync(output+'/costumes.csv',['Suit,Action,Pose samples,Outfit selections,Outfit poses',
            ...costumeIds.flatMap(id=>Object.entries(rowsByClip).map(([name,n])=>[id,name,n,picks.length,n*picks.length].join(',')))].join('\n')+'\n');
          writeFileSync(output+'/shark-motion.csv',['Action,Pose samples,Outfit selections,Outfit poses',
            ...Object.entries(rowsByClip).map(([name,n])=>[name,n,picks.length,n*picks.length].join(','))].join('\n')+'\n');
        }
      }
    }
    if(sweep && !process.env.WARDROBE_FORM && !process.env.WARDROBE_CLIP && !inspect.length){
      updateSail(sail,false,0);
      internals.actionValue='stand';
      for(const outfit of outfits){
        equip(outfit,0);
        const before=new Map<T.Mesh,T.BufferGeometry>();
        for(const mount of Object.values(art.mounts)){
          mount.traverseVisible(m=>{if(m instanceof T.Mesh)before.set(m,m.geometry);});
        }
        for(const on of [true,false]){
          art.setRoman(on);
          wardrobe.update(camera,true);
          const rig=on?internals.roman:internals.rig;
          expect(rig.model.parent).toBe(art.root);
          for(const mount of Object.values(art.mounts)){
            expect(rig.model.getObjectById(mount.id)).toBe(mount);
          }
          expect({...book.equipped}).toEqual(outfit);
        }
        const restored=new Map<T.Mesh,T.BufferGeometry>();
        for(const mount of Object.values(art.mounts)){
          mount.traverseVisible(m=>{if(m instanceof T.Mesh)restored.set(m,m.geometry);});
        }
        if(before.size!==restored.size||[...before].some(([m,g])=>restored.get(m)!==g))
          throw Error('Form switch changed wardrobe '+JSON.stringify(outfit));
      }
      const header='Outfit,Head,Neck,Back,Hat hidden by,Roman poses,Roman gear crossings,Goat poses,Goat gear crossings';
      writeFileSync(output+'/loadouts.csv',[header,...rows.map(r=>r.join(','))].join('\n')+'\n');
    }
    reel?.save();
  }finally{
    if(inspect.length)sheet.save(preset && preset!=='closeups'?preset:'review',tile,tile);
    renderer.dispose();
    ship.geometry.dispose();controls.geometry.dispose();
    wardrobe.dispose();art.dispose();vi.unstubAllGlobals();
  }
},1800000);
