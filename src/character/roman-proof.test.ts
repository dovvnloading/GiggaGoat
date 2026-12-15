// Opt-in offline character inspection. The game's rasterizer, rigs and physics run
// without a browser, GPU, dev server or full scene build. Pillow handles file codecs.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {isWorkwear} from './StuntOutfits';
import {makeWearableAtlas} from '../vfx/WearableParticleAtlas';
import {makeCostumeAtlas} from '../vfx/CostumeParticleAtlas';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { it, expect, vi } from 'vitest';
import * as T from 'three';
import { type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { GoatCharacter } from './GoatCharacter';
import {costumes} from './RomanCostumes';
import { RomanRig } from './RomanRig';
import { GoatRagdoll, PhysicsWorld } from '../physics';
import { Keepsakes, WEARABLES } from '../core/Keepsakes';
import { KeepsakeVisuals } from '../core/KeepsakeVisuals';
import { SoftwareGameRenderer } from '../core/SoftwareGameRenderer';
import { DEFAULT_FIELD_OF_VIEW } from '../core/GraphicsQuality';
import { CAMERA_TARGET_HEIGHT, PLAY_CAMERA_PITCH, goatOrbitOffset, goatViewDirection,
  goatCameraVerticalOffset } from '../core/GoatCamera';

import { output, texture, load, Sheet } from './qa/render-fixture';

it.runIf(process.env.ROMAN_PROOF==='1')('renders player, wardrobe and motion with real game assets',async()=>{
  mkdirSync(output,{recursive:true});
  mkdirSync('.vite',{recursive:true});
  vi.stubGlobal('self',globalThis);
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  const world=await PhysicsWorld.create();
  world.createGround();
  const goat=new GoatRagdoll(world,{id:'player'});
  const art=new GoatCharacter(goat);
  const book=new Keepsakes([],undefined,{bakery:false,encore:false,postal:false,boat:false,plane:false});
  const wardrobe=new KeepsakeVisuals(book,art,1);
  wardrobe.material.map=texture(readFileSync('public/assets/generated/keepsake-materials.webp'),true);
  const scene=new T.Scene();
  let frame!:ImageData;
  const renderer=new SoftwareGameRenderer({} as HTMLCanvasElement,{
    createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}) as ImageData,
    putImageData:image=>{frame=image;},
  });
  const camera=new T.PerspectiveCamera(29,1,.01,100);
  renderer.setClearColor(new T.Color(0xd7cbea));
  scene.background=new T.Color(0x89bddb);
  const floor=new T.Mesh(new T.PlaneGeometry(80,80,20,20),new T.MeshBasicMaterial({color:0xa5ceb7}));
  floor.rotation.x=-Math.PI/2;
  scene.add(art.root,wardrobe.root,floor);
  function tick(count:number){
    for(let i=0;i<count;i++){
      world.step(1/60);
      art.update(1/60,1);
    }
  }
  function equip(items:typeof book.equipped){
    delete book.equipped.head;
    delete book.equipped.neck;
    delete book.equipped.back;
    Object.assign(book.equipped,items);
    book.revision++;
  }
  function capture(sheet:Sheet,w:number,h:number,label:string,theta:number,height:number,up:number,z=0){
    camera.aspect=w/h;
    camera.clearViewOffset();
    const target=new T.Vector3().copy(goat.torso.translation());
    if(!height){
      const pitch=PLAY_CAMERA_PITCH;
      camera.fov=DEFAULT_FIELD_OF_VIEW;
      camera.position.copy(target).add(goatOrbitOffset(1,theta,pitch));
      camera.position.y+=CAMERA_TARGET_HEIGHT;
      camera.lookAt(camera.position.clone().add(goatViewDirection(theta,pitch)));
      camera.setViewOffset(w,h,0,goatCameraVerticalOffset(1,pitch,camera.fov,h,false),w,h);
    }else{
      camera.fov=29;
      target.y+=up;
      target.z+=z;
      const distance=height/(2*Math.tan(camera.fov*Math.PI/360));
      camera.position.set(Math.sin(theta),.105,Math.cos(theta)).multiplyScalar(distance).add(target);
      camera.lookAt(target);
    }
    camera.updateProjectionMatrix();
    wardrobe.update(camera.position,true);
    renderer.setSize(w,h,false);
    renderer.render(scene,camera);
    expect(renderer.info.render.triangles).toBeGreaterThan(5000);
    sheet.add(frame,label);
  }
  try {
    const rig=art as unknown as {attachRig(gltf:GLTF):void;roman:RomanRig};
    rig.attachRig(await load('goat/goat_hero.glb'));
    const source=await load('roman/roman.glb');
    rig.roman=new RomanRig(source);
    tick(90);
    expect(art.root.getObjectByName('rigged goat | hero')).toBeDefined();
    const motion=new Sheet(4);
    const pose=(name:string,theta=2.45)=>capture(motion,300,300,name,theta,2.7,.13);
    const chase=(name:string,w:number,h:number)=>{
      const view=new Sheet(1);
      capture(view,w,h,'',0,0,0);
      view.save(name,w,h);
    };
    const kit={head:'pinwheel-cap',neck:'lamp-charm',back:'soda-jumper'} as const;
    equip(kit);
    pose('Goat  /  hero');
    chase('goat-720',1280,720);
    art.setRoman(true);
    tick(12);pose('Roman  /  hiccup');
    tick(64);pose('Idle');
    chase('roman-1080',1920,1080);
    if(!process.env.ROMAN_MOTION_ONLY){
      for(const side of [false,true]){
        const sheet=new Sheet(4);
        for(const item of WEARABLES){
          equip({[item.slot]:item.id});
          const hood=isWorkwear(item.id) || ['land-shark','ghost-sheet','wreck-a-rex','slime-sling'].includes(item.id);
          const back=item.slot==='back',head=item.slot==='head';
          capture(sheet,288,250,item.name,side?(back?1.33:1.83):back&&!hood?.54:2.91,
            hood?2.47:back?1.78:head?1.17:1.34,hood?.18:back?.27:head?.93:.45,back?.16:0);
        }
        sheet.save(side?'profile':'wardrobe',288,250);
      }
    }
    equip({});
    const studio=new Sheet(4);
    const animation=rig.roman as unknown as {actions:Record<string,T.AnimationAction>;mixer:T.AnimationMixer};
    const state=Object.values(animation.actions).map(a=>[a,a.time,a.weight] as const);
    capture(studio,310,320,'Flight jacket',.18,1.43,.3);
    for(const [name,action] of Object.entries(animation.actions)){
      for(const [clip] of state)clip.weight=Number(clip===action);
      action.time=action.getClip().duration*(name==='Run'?.78:name==='Land'?.30:name==='Walk'?.03:.44);
      animation.mixer.update(0);
      capture(studio,310,320,name,['Walk','Ride','Run'].includes(name)?1.83:name==='Climb'?.88:2.59,2.45,.14);
    }
    studio.save('clips',310,320);
    for(const [clip,t,w] of state){clip.time=t;clip.weight=w;}
    animation.mixer.update(0);
    equip(kit);
    const skin=source.scene.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh;
    const positions=skin.geometry.getAttribute('position');
    const soles=Array.from({length:positions.count},(_,i)=>i).filter(i=>positions.getY(i)<.02);
    expect(soles.length).toBeGreaterThan(0);
    const v=new T.Vector3(),heights:number[]=[],headPath:number[]=[],hips:number[]=[];
    const gait=new Sheet(5);
    function clearance(){
      scene.updateMatrixWorld(true);
      let low=Infinity;
      for(const i of soles)low=Math.min(low,skin.getVertexPosition(i,v).applyMatrix4(skin.matrixWorld).y);
      heights.push(low);
      headPath.push(skin.skeleton.getBoneByName('Head')!.getWorldPosition(v).y);
      hips.push(skin.skeleton.getBoneByName('Hips')!.getWorldPosition(v).y);
    }
    clearance();
    goat.locomotion.setInput({aviator:true,z:1,canSprint:true,sprint:true});
    for(let i=0;i<45;i++){
      tick(1);clearance();
      if(i>=20)capture(gait,206,206,'Sole   '+Math.round(1000*heights.at(-1)!)+' mm',1.52,2.7,.12);
      if(i===18)pose('Sprint  /  extension',1.67);
      if(i===33)pose('Sprint  /  recovery',1.57);
    }
    gait.save('gait',206,206);
    goat.locomotion.requestJump();
    tick(7);pose('Runway Leap  /  ascent',1.77);
    let ticks=0;
    while(goat.torso.linvel().y>0 && ticks++<120)tick(1);
    expect(ticks).toBeLessThan(120);
    pose('Apex',2.8);
    tick(12);pose('Descent',1.7);
    while(!goat.locomotion.grounded && ticks++<180)tick(1);
    expect(goat.locomotion.grounded).toBe(true);
    goat.locomotion.setInput({z:0,sprint:false});
    for(let i=0;i<5;i++){tick(1);clearance();}pose('Touchdown',2);
    for(let i=0;i<48;i++){tick(1);clearance();}pose('Idle  /  rear',.6);
    clearance();
    expect(Math.min(...heights)).toBeGreaterThan(-.008);
    expect(Math.abs(heights[0]!)).toBeLessThan(.005);
    expect(Math.abs(heights.at(-1)!)).toBeLessThan(.005);
    const running=heights.slice(21,46);
    expect(Math.min(...running)).toBeLessThan(.005);
    expect(Math.max(...running)).toBeGreaterThan(.08);
    const head=headPath.slice(21,46);
    expect(Math.max(...head)-Math.min(...head)).toBeLessThan(.13);
    writeFileSync('.vite/roman-feet.json',JSON.stringify({heights,headPath,hips}));
    art.setRoman(false);
    tick(9);pose('Switch back',2.73);
    tick(55);pose('Goat  /  restored',.75);
    motion.save('motion',300,300);
    if(!process.env.ROMAN_MOTION_ONLY){
      const sheet=new Sheet(4);
      for(const item of WEARABLES){
        equip({[item.slot]:item.id});
        const back=item.slot==='back';
        capture(sheet,288,250,item.id==='ufo-claw'?'UFO  /  stowed on goat':item.name,
          back?.94:2.65,back?2.71:1.92,back?.11:item.slot==='head'?.69:.53,back?0:-.46);
      }
      sheet.save('goat-wardrobe',288,250);
    }
    expect(art.root.getObjectByName('rigged goat | hero')).toBeDefined();
  } finally {
    wardrobe.dispose();art.dispose();world.dispose();renderer.dispose();vi.unstubAllGlobals();
  }
},120000);


// Exercise Game.step and the production character, VFX and wearable adapters
// together at spawn. Limit scenery to near props and the island heightfield.
it.runIf(process.env.ROMAN_PROOF==='1' && !process.env.ROMAN_MOTION_ONLY)(
  'switches in the running simulation, preserving the loadout and hero rig',async()=>{
  const {Game}=await import('../core/Game');
  const {GameCharacters}=await import('../core/GameCharacters');
  const {GameVfx}=await import('../core/GameVfx');
  const {buildPropVisuals}=await import('../world/visual-props');
  const {terrainFaceHeight}=await import('../world/terrain');
  const game=await Game.create({seed:'billy-isle'});
  const scene=new T.Scene();
  const characters=new GameCharacters(scene,game);
  const art=characters.player;
  const effects=new GameVfx(scene,game,art.root,new T.Group());
  // Canvas combo lettering is a single blank placeholder in Node.
  effects.effects.combo.group.visible=false;
  const wardrobe=new KeepsakeVisuals(game.keepsakes,art,game.island.size/600,game);
  const camera=new T.PerspectiveCamera(DEFAULT_FIELD_OF_VIEW,16/9,.05,120);
  scene.add(wardrobe.root);
  const origin=game.goat.torso.translation();
  const nearby=game.island.props.filter(prop=>new T.Vector3().copy(prop.transform.position).distanceTo(origin)<45);
  const props=buildPropVisuals(nearby,32,game.island);
  scene.add(props.group);
  const ground=new T.PlaneGeometry(160,160,96,96).rotateX(-Math.PI/2).translate(origin.x,0,origin.z);
  const position=ground.getAttribute('position');
  for(let i=0;i<position.count;i++)position.setY(i,terrainFaceHeight(game.island,position.getX(i),position.getZ(i)));
  ground.computeVertexNormals();
  scene.add(new T.Mesh(ground,new T.MeshLambertMaterial({color:0x98bc62})));
  let frame!:ImageData;
  const renderer=new SoftwareGameRenderer({} as HTMLCanvasElement,{
    createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}) as ImageData,
    putImageData:image=>{frame=image;},
  });
  renderer.setClearColor(new T.Color(0xf6edd8));
  scene.background=new T.Color(0x8acffa);
  vi.stubGlobal('self',globalThis);
  vi.stubGlobal('createImageBitmap',async()=>({width:1,height:1,close(){}}));
  try{
    mkdirSync(output,{recursive:true});
    mkdirSync('.vite',{recursive:true});
    const rig=art as unknown as {attachRig(gltf:GLTF):void;roman:RomanRig};
    rig.attachRig(await load('goat/goat_hero.glb'));
    rig.roman=new RomanRig(await load('roman/roman.glb'));
    wardrobe.material.map=texture(readFileSync('public/assets/generated/keepsake-materials.webp'),true);
    const gear={head:'harbour-cap',neck:'backstage-rosette',back:'sneeze-tank'} as const;
    Object.assign(game.keepsakes.equipped,gear);
    game.keepsakes.revision++;
    const sheet=new Sheet(2);
    const width=1280,height=720;
    renderer.setSize(width,height,false);
    function advance(count:number,switchForm=false){
      for(let i=0;i<count;i++){
        game.step({switchForm:switchForm && !i});
        characters.update(1/60,1);
        effects.frame(1/60,camera,70,art);
        wardrobe.update(camera.position,true,game.stuntGear,game.physics.time,false,true);
      }
    }
    function view(label:string,yaw:number){
      const pitch=PLAY_CAMERA_PITCH,size=game.goat.size;
      camera.position.copy(game.goat.torso.translation()).add(goatOrbitOffset(size,yaw,pitch));
      camera.position.y+=CAMERA_TARGET_HEIGHT*size;
      camera.lookAt(camera.position.clone().add(goatViewDirection(yaw,pitch)));
      camera.setViewOffset(width,height,0,goatCameraVerticalOffset(size,pitch,camera.fov,height,false),width,height);
      camera.updateMatrixWorld();
      props.updateCulling(camera.position,new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)),70,()=>false);
      renderer.render(scene,camera);
      sheet.add(frame,label);
      expect(art.isReady).toBe(true);
      expect(game.keepsakes.equipped).toMatchObject(gear);
      for(const name of Object.values(gear))expect(art.root.getObjectByName(name)?.visible).toBe(true);
    }
    advance(70);
    expect(art.root.getObjectByName('rigged goat | hero')).toBeDefined();
    const yaw=game.goat.locomotion.heading;
    view('Hero goat',yaw+2.66);
    advance(10,true);
    expect(art.isRoman).toBe(true);
    expect(game.form).toBe('roman');
    view('Magic hiccup',yaw+2.66);
    advance(68);
    view('Roman',yaw+.54);
    advance(60,true);
    expect(game.form).toBe('goat');
    expect(art.root.getObjectByName('rigged goat | hero')).toBeDefined();
    expect(art.isRoman).toBe(false);
    view('Hero goat restored',yaw+.54);
    sheet.save('switch',width,height);
    if(process.env.ROMAN_VIDEO==='1'){
      const shark=process.env.ROMAN_SHARK==='1';
      const workwear=process.env.ROMAN_WORKWEAR==='1' && !shark;
      const prizes=process.env.ROMAN_PRIZES==='1' && !shark && !workwear;
      const showcase=prizes||workwear;
      // Rasterize the same Canvas2D paths used by the game for ghost wisps.
      // Only install the DOM shim during the atlas call, never during simulation.
      if(showcase){
        const {createCanvas,Path2D}=createRequire(import.meta.url)(process.cwd()+'/.vite/qa-canvas/node_modules/@napi-rs/canvas');
        const previous=globalThis.document,previousPath=globalThis.Path2D;
        try{
          vi.stubGlobal('document',{createElement:()=>createCanvas(1,1)});
          vi.stubGlobal('Path2D',Path2D);
          function spriteMap(atlas:T.CanvasTexture){
            const canvas=atlas.image as HTMLCanvasElement;
            const {width,height}=canvas;
            const pixels=canvas.getContext('2d')!.getImageData(0,0,width,height).data;
            const map=new T.DataTexture(new Uint8Array(pixels),width,height);
            map.flipY=atlas.flipY;map.colorSpace=atlas.colorSpace;map.needsUpdate=true;
            atlas.dispose();
            return map;
          }
          const marks=wardrobe.root.getObjectByName('costume-droplets-and-wisps');
          if(!(marks instanceof T.Mesh))throw Error('Missing costume sprites');
          marks.material.map=spriteMap(makeCostumeAtlas()!);
          if(workwear){
            const map=spriteMap(makeWearableAtlas()!);
            const attach=(child:T.Object3D)=>{
              if(child.name==='wearable-particles' && child instanceof T.Mesh)child.material.map=map;
            };
            wardrobe.root.children.forEach(attach);
            wardrobe.root.addEventListener('childadded',({child})=>attach(child));
          }
        }finally{
          vi.stubGlobal('document',previous);
          vi.stubGlobal('Path2D',previousPath);
        }
      }
      const suits=workwear?['laundry-monster','sneeze-tank','meteor-mail','soda-jumper'] as const:['wreck-a-rex','ghost-sheet','slime-sling'] as const;
      const movieWidth=shark||showcase?1920:640,movieHeight=shark||showcase?1080:360;
      const {LandSharkVisuals}=await import('../core/LandSharkVisuals');
      // Only the shop sign requires a canvas. The swimming fin uses the live game state.
      const fin=shark?new LandSharkVisuals(Object.create(game.landShark,{station:{value:undefined}})):undefined;
      if(fin){
        scene.add(fin.root);
        game.keepsakes.equipped.back='land-shark';
        delete game.keepsakes.equipped.neck;
        game.keepsakes.revision++;
      }
      let diveFrames=0,romanFrames=0;
      const codec=process.env.FFMPEG_PATH || 'ffmpeg';
      const movie=spawn(codec,['-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',movieWidth+'x'+movieHeight,
        '-r','30','-i','-','-an','-c:v','libx264','-threads','1','-preset','veryfast','-crf','15',
        '-pix_fmt','yuv420p','-movflags','+faststart',output+(workwear?'/back-gear.mp4':shark?'/shark-gameplay.mp4':prizes?'/prize-gameplay.mp4':'/preview.mp4')],{windowsHide:true});
      const done=once(movie,'close');
      let errors='';
      movie.stderr.on('data',b=>{errors+=b;});
      renderer.setSize(movieWidth,movieHeight,false);
      camera.clearViewOffset();
      camera.fov=42;
      camera.updateProjectionMatrix();
      const sequence=new Sheet(4);
      const trace=[];
      let peak=0;
      const resting=game.goat.torso.translation().y;
      const dust=vi.spyOn(effects.effects.dust,'emit');
      for(let i=0;i<(showcase?210*suits.length:360);i++){
        const tick=i%210;
        const outfit=suits[Math.floor(i/210)]!;
        if(showcase && !tick){
          game.keepsakes.equipped.back=outfit;
          delete game.keepsakes.equipped.head;
          delete game.keepsakes.equipped.neck;
          game.keepsakes.revision++;
        }
        const running=showcase?(tick>=60 && tick<142):(i>=100 && i<216) || (i>=278 && i<338);
        if(showcase)game.step({cameraYaw:Math.PI,moveZ:running?1:0,sprint:running,
          jump:tick===105 || (outfit==='soda-jumper' && tick===122),
          bleat:outfit==='sneeze-tank' && tick===82 || outfit==='meteor-mail' && tick===131,
          switchForm:tick===26 || tick===180});
        else game.step({cameraYaw:Math.PI,moveZ:running?1:0,sprint:running,jump:shark?i>=138 && i<159:i===138,
          switchForm:i===40 || i===244,chargeHeadbutt:i>=281 && i<313});
        characters.update(1/60,1);
        effects.frame(1/60,camera,70,art);
        wardrobe.update(camera.position,true,game.stuntGear,game.physics.time,false,true);
        if(showcase){
          if(prizes)expect(game.prizes.active).toBe(outfit);
          expect(game.keepsakes.equipped.back).toBe(outfit);
          if(art.isRoman){
            romanFrames++;
            expect(art.root.getObjectByName(costumes[outfit].name)?.visible).toBe(true);
            expect(art.root.getObjectByName('Aviator')?.visible).toBe(false);
          }else expect(art.root.getObjectByName('rigged goat | hero')?.visible).toBe(true);
        }
        if(fin){
          art.root.visible=!game.landShark.diving;
          fin.update(true,game.goat.torso.translation(),game.goat.locomotion.heading,game.goat.size,game.physics.time,camera.position);
          if(!art.root.visible)diveFrames++;
          else if(art.isRoman){
            romanFrames++;
            expect(art.root.getObjectByName('Land Shark jumpsuit')?.visible).toBe(true);
            expect(art.root.getObjectByName('Aviator')?.visible).toBe(false);
          }else expect(art.root.getObjectByName('Land Shark jumpsuit')).toBeUndefined();
        }
        peak=Math.max(peak,game.goat.torso.translation().y-resting);
        if(i%2)continue;
        const angle=showcase?(workwear?game.goat.locomotion.heading:yaw)+2.72+3.9*T.MathUtils.smootherstep(tick,48,156):shark?yaw+2.72+3.8*T.MathUtils.smootherstep(i,62,235):yaw+2.72+1.63*T.MathUtils.smootherstep(i,85,166)-.98*T.MathUtils.smootherstep(i,180,242)+1.51*T.MathUtils.smootherstep(i,250,346);
        const focus=new T.Vector3().copy(game.goat.torso.translation());
        focus.y+=shark?.1:.13;
        const range=workwear?3.35:showcase?3.74:4.2;
        camera.position.copy(focus).add(new T.Vector3(-Math.sin(angle)*range,.74,Math.cos(angle)*range));
        camera.lookAt(focus);
        camera.updateMatrixWorld();
        props.updateCulling(camera.position,new T.Frustum().setFromProjectionMatrix(
          new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)),70,()=>false);
        renderer.render(scene,camera);
        if(!movie.stdin.write(Buffer.from(frame.data)))await once(movie.stdin,'drain');
        if([0,48,86,116,136,150,180,212,234,254,316,358].includes(i)){
          if(!shark && !showcase)sequence.add(frame,(i/60).toFixed(2)+'s   '+game.form+'   '+art.action);
          trace.push([i,game.form,art.action,...focus.toArray().map(q=>q.toFixed(2)),dust.mock.calls.length]);
        }
      }
      movie.stdin.end();
      expect((await done)[0],errors).toBe(0);
      if(fin){
        fin.root.removeFromParent();fin.dispose();
        expect(diveFrames).toBeGreaterThan(0);
        expect(romanFrames).toBeGreaterThan(120);
        Object.assign(game.keepsakes.equipped,gear);game.keepsakes.revision++;
      }else if(showcase){
        expect(romanFrames).toBe(154*suits.length);
        if(workwear){
          expect(Number.isFinite(game.stuntGear.sneezeAt)).toBe(true);
          expect(game.stuntGear.impact).toBeDefined();
          expect(Number.isFinite(game.stuntGear.jetAt)).toBe(true);
        }
        Object.assign(game.keepsakes.equipped,gear);game.keepsakes.revision++;
      }else sequence.save('sequence',640,360);
      writeFileSync(workwear?'.vite/back-gear.json':shark?'.vite/shark-sequence.json':prizes?'.vite/prizes.json':'.vite/roman-sequence.json',JSON.stringify({peak,trace,diveFrames,romanFrames}));
      expect(peak).toBeGreaterThan(1.2);
      expect(trace.some(row=>row[1]==='roman' && Number(row[6])>0)).toBe(true);
      if(!showcase)expect(trace.some(row=>row[1]==='goat' && row[2]==='headbutt')).toBe(true);
      dust.mockRestore();
    }
    const {PrizeVisuals}=await import('../core/PrizeVisuals');
    // Omit distant prize stands whose signs require a DOM canvas.
    const arcade=Object.create(game.prizes,{sites:{value:[]}}) as typeof game.prizes;
    const prize=new PrizeVisuals(game,arcade,wardrobe.material);
    scene.add(prize.root);
    try{
      game.keepsakes.equipped.back='ufo-claw';
      game.keepsakes.revision++;
      const flight=new Sheet(2);
      renderer.setSize(540,480,false);
      camera.clearViewOffset();
      camera.aspect=540/480;
      camera.fov=40;
      camera.updateProjectionMatrix();
      for(const roman of [false,true]){
        advance(95,roman);
        expect(game.prizes.active).toBe('ufo-claw');
        expect(art.isRoman).toBe(roman);
        expect(art.root.getObjectByName('ufo-claw')?.visible).toBe(false);
        for(const offset of [2.91,1.52]){
          if(roman && offset<2){
            for(let i=0;i<32;i++){
              game.step({moveZ:1,cameraYaw:1.07});
              characters.update(1/60,1);
              effects.frame(1/60,camera,70,art);
              wardrobe.update(camera.position,true,game.stuntGear,game.physics.time,false,true);
            }
            expect(game.goat.torso.linvel().x).toBeGreaterThan(3);
          }
          const theta=game.goat.locomotion.heading+offset;
          const center=new T.Vector3().copy(game.goat.torso.translation());
          const range=offset<2?2.8:4.65;
          center.y+=offset<2?.09:-.33;
          camera.position.copy(center).add(new T.Vector3(-Math.sin(theta)*range,offset<2?.8:1.35,Math.cos(theta)*range));
          camera.lookAt(center);
          prize.update(camera.position,true,1);
          if(roman){
            const deck=prize.root.getObjectByName('Roman • twin flight controls')!;
            for(const side of [-1,1]){
              const hand=rig.roman.model.getObjectByName(side>0?'MiddleR':'MiddleL')!;
              const palm=deck.worldToLocal(hand.getWorldPosition(new T.Vector3()));
              expect(palm.distanceTo(new T.Vector3(side*.25,.37,-.354))).toBeLessThan(.05);
            }
          }
          renderer.render(scene,camera);
          flight.add(frame,(roman?'Roman':'Goat')+'  /  active UFO');
        }
      }
      flight.save('cockpit',540,480);
    }finally{prize.dispose();}
  }finally{
    renderer.dispose();props.dispose();ground.dispose();wardrobe.dispose();effects.dispose();
    characters.dispose();game.dispose();vi.unstubAllGlobals();
  }
},180000);
