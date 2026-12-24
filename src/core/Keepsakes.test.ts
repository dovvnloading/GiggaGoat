import { expect, it } from 'vitest';
import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { GoatCharacter } from '../character/GoatCharacter';
import { KeepsakeVisuals } from './KeepsakeVisuals';
import { TOYS } from './Toybox';
import { Game } from './Game';
import { GameMenu } from './GameMenu';
import { ARTIFACTS, KEEPSAKES, Keepsakes, type KeepsakeSave, type RewardEvidence } from './Keepsakes';
import { PRIZES } from './PrizeSites';
import { DEFAULT_SETTINGS, loadSave, saveGame } from './Persistence';
import { craft, isCrafted, scrap } from '../missions/crafted';
import { makeKeepsakeGeometry } from './KeepsakeModels';

const fresh: RewardEvidence = { bakery:false, encore:false, postal:false, plane:false, boat:false };

it('saves every costume independently of what is worn and restores all five for free play', async () => {
  const game = await Game.create();
  const ids = [...PRIZES.map(p=>p.id), 'land-shark'] as const;
  let data = '';
  try {
    const book=game.keepsakes;
    for (const id of ids) {
      expect(book.toggle(id)).toBe(false);
      book.trackCostume(id);
      expect(game.happeningMessage?.target).toBeDefined();
      expect(new Keepsakes([],book.snapshot(),fresh).tracked).toBe(id);
      book.winPrize(id,game.physics.time);
      expect(book.tracked).toBeUndefined();
      expect(book.equipped.back).toBe(id);
      expect(book.toggle(id)).toBe(true);
      expect(book.equipped.back).toBeUndefined();
    }
    expect(saveGame(game,{...DEFAULT_SETTINGS},{setItem:(_,v)=>{data=v;}})).toBe(true);
  } finally { game.dispose(); }
  const saved=loadSave({getItem:()=>data});
  expect(saved).not.toBeNull();
  const restored=await Game.create({progress:saved!.progress});
  try {
    // Exercise the real wardrobe choices and wear action without a renderer.
    const menu = Object.assign(Object.create(GameMenu.prototype), {
      game:restored, screen:'playing', render:()=>{}, save:()=>{},
      setScreen(next:string){ this.screen=next; },
      resume(){ this.screen='playing'; },
    });
    for (const id of ids) {
      menu.action('keepsakes');
      const page = menu.keepsakesBody();
      expect(page).toContain('5 / 5 owned');
      expect(page).toContain('data-action="browse-'+id+'"');
      menu.action('browse-'+id);
      expect(menu.keepsakesBody()).toContain('Wear it!');
      menu.action('use-keepsake');
      expect(menu.screen).toBe('playing');
      restored.step();
      expect(restored.keepsakes.equipped.back).toBe(id);
      expect(restored.costumeTrial).toBeUndefined();
      expect(restored.landShark.loan).toBe(false);
      expect(restored.prizes.active).toBe(id==='land-shark' ? undefined : id);
    }
  } finally { restored.dispose(); }
},60000);

it('restores only valid finds and earned gear, with one independent choice per slot', () => {
  const damaged={found:['moon-side','moon-side','missing'],equipped:{neck:'lamp-charm',head:'harbour-cap'},tracked:'moon-side'};
  const book=new Keepsakes([],damaged as unknown as KeepsakeSave,{...fresh,boat:true});
  expect([...book.found]).toEqual(['moon-side']);
  expect(book.equipped).toEqual({head:'harbour-cap'});
  expect(book.tracked).toBeUndefined();
  expect(book.toggle('surveyor-roll')).toBe(false);
  book.award({...fresh,postal:true,plane:true},1);
  book.toggle('dispatch-satchel');book.toggle('saltwind-goggles');
  expect(book.equipped).toEqual({head:'saltwind-goggles',back:'dispatch-satchel'});
  book.toggle('saltwind-goggles');book.toggle('starseed-cone');
  expect(book.snapshot()).toEqual({found:['moon-side'],equipped:{back:'dispatch-satchel'},tracked:'starseed-cone'});
});

it('uses the moving neck socket to brighten the lantern, even with the character container at the origin', () => {
  const site={id:'moon-side' as const,position:{x:120,y:8,z:-60},yaw:0};
  const book=new Keepsakes([site],{found:['downhill-compass','starseed-cone','pocket-fresnel']},fresh);
  book.toggle('lamp-charm');
  const root=new Group(),neck=new Group();
  root.add(neck);neck.position.set(120,8,-60);
  const goat={root,mounts:{neck,back:new Group(),head:new Group()},isReady:true,action:'stand',fitWearables:()=>{}};
  const visuals=new KeepsakeVisuals(book,goat as unknown as GoatCharacter,1);
  try {
    const camera=new Vector3(120,8,-55);
    visuals.update(camera,true);
    const lamp=neck.getObjectByName('lamp-charm') as Mesh;
    const material=lamp.material as MeshStandardMaterial;
    expect(material.emissiveIntensity).toBeGreaterThan(2);
    neck.position.x+=30;
    visuals.update(camera,true);
    expect(material.emissiveIntensity).toBeLessThan(.5);
    book.toggle('lamp-charm');visuals.update(camera,true);
    expect(neck.children).toHaveLength(0);
  } finally { visuals.dispose(); }
});

it('builds distinct solid models with valid pigments, atlas coordinates and bounded mesh costs', () => {
  const shapes=new Set<string>();
  const benchMade=KEEPSAKES.filter(item=>!isCrafted(item.id));
  for(const item of benchMade){
    const g=makeKeepsakeGeometry(item.id);
    try {
      const p=g.getAttribute('position'), uv=g.getAttribute('uv');
      expect(p.count/3,item.id).toBeLessThan(14000);
      if(item.id==='bottled-midway' || item.id==='backflow-glass'){
        const [solid,glass]=g.groups;
        expect(solid?.start).toBe(0);
        expect(glass?.materialIndex).toBe(1);
        expect(glass?.start).toBe(solid?.count);
        expect(glass!.start+glass!.count).toBe(p.count);
      }
      expect(g.getAttribute('color').count).toBe(p.count);
      expect(g.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
      expect(uv.count).toBe(p.count);
      expect(uv.array.every(n=>Number.isFinite(n) && n>=0 && n<=1)).toBe(true);
      expect(p.array.every(Number.isFinite)).toBe(true);
      expect(g.boundingSphere!.radius).toBeGreaterThan(.1);
      shapes.add(JSON.stringify(g.boundingBox));
    }finally{g.dispose();}
  }
  expect(shapes.size).toBe(benchMade.length);
});

it('cuts every crafted prize separately for the goat and for Roman', () => {
  for(const {id} of KEEPSAKES){
    if(!isCrafted(id))continue;
    const sizes=(['goat','roman'] as const).map(wearer=>{
      const piece=craft(id,wearer);
      let triangles=0;
      piece.traverse(node=>{
        if(!(node instanceof Mesh))return;
        const {position}=node.geometry.attributes;
        expect(position.array.every(Number.isFinite),id).toBe(true);
        triangles+=(node.geometry.index?.count ?? position.count)/3;
      });
      expect(triangles,id).toBeLessThan(130000);
      const box=JSON.stringify(piece.userData['box']);
      scrap(piece);
      return box;
    });
    expect(sizes[0],id).not.toBe(sizes[1]);
  }
});

it('includes both moving pieces of each hooded suit and the Whirlybird in its exhibit', () => {
  for(const id of ['land-shark','wreck-a-rex','ghost-sheet','pinwheel-cap'] as const){
    const full=makeKeepsakeGeometry(id);
    const base=makeKeepsakeGeometry(id,id==='pinwheel-cap'?'helmet':'coat');
    const moving=makeKeepsakeGeometry(id,id==='pinwheel-cap'?'rotor':'hood');
    try{
      expect(base.getAttribute('position').count+moving.getAttribute('position').count,id)
        .toBe(full.getAttribute('position').count);
      expect(moving.boundingSphere!.radius,id).toBeGreaterThan(.15);
    }finally{full.dispose();base.dispose();moving.dispose();}
  }
});

it('collects all eight in Free Roam, unlocks both discovery milestones, and restores a real save', async () => {
  const game=await Game.create({seed:'billy-isle'});
  try{
    const book=game.keepsakes;
    expect(book.sites.map(s=>s.id)).toEqual(ARTIFACTS.map(a=>a.id));
    for(const [i,site] of book.sites.entries()){
      book.toggle(site.id);
      expect(book.lanternStrength(site.position,24)).toBe(1);
      expect(book.collect({...site.position,y:site.position.y+10},1,0)).toBe(false);
      game.teleport(site.position);
      for(let tick=0;tick<4;tick++)game.step();
      expect(book.found.has(site.id),site.id).toBe(true);
      expect(book.tracked).toBeUndefined();
      expect(book.collect(site.position,1,10)).toBe(false);
      if(i===2 || i===7){
        expect(book.earned.has(i===2?'lamp-charm':'surveyor-roll')).toBe(true);
        expect(book.notice(game.physics.time)?.detail).toContain(i===2?'Lantern':'Bedroll');
      }
    }
    expect(book.lanternStrength(book.sites[0]!.position,24)).toBe(0);
    book.toggle('surveyor-roll');book.toggle('lamp-charm');
    const progress=game.exportProgress();
    progress.happenings=['honey-rolls','needle-drop'];
    progress.trialBests={plane:82,boat:54};
    progress.post={stamped:['breakfast']};
    const loaded=await Game.create({seed:'billy-isle',progress});
    try{
      expect(loaded.keepsakes.snapshot()).toEqual(book.snapshot());
      expect(loaded.keepsakes.earned).toEqual(new Set(['chalk-saddle','crane-winch','scratch-deck','meteor-mail','beacon-crown','soda-jumper','pinwheel-cap','bubble-organ','surveyor-roll','lamp-charm','saltwind-goggles','harbour-cap','honey-panniers','backstage-rosette','dispatch-satchel']));
      expect(loaded.keepsakes.notice(0)).toBeUndefined();
    }finally{loaded.dispose();}
  }finally{game.dispose();}
},30000);

it('keeps the prank counter reachable and persists each purchase with its actual charge', async () => {
  const game=await Game.create({seed:'billy-isle', resolution:97});
  try {
    const {x,y,z,scale}=game.prankCounter!;
    game.teleport({x:x+2*scale,y:y+.8,z});
    expect(game.atPrankCounter).toBe(true);
    const wallet=game.rules.wallet, book=game.keepsakes;
    wallet.spend(wallet.coins);
    expect(book.buy('pickle-crown',wallet)).toBe(false);
    wallet.credit(100);
    expect(book.buy('pickle-crown',wallet)).toBe(true);
    expect(book.buy('pickle-crown',wallet)).toBe(false);
    expect(wallet.coins).toBe(20);
    const saved=game.exportProgress();
    expect(new Keepsakes([],saved.keepsakes,fresh).equipped.head).toBe('pickle-crown');
    expect(saved.keepsakes?.purchases).toEqual(['pickle-crown']);
    game.toys.index=4;
    game.toys.input({useToy:true});
    expect(game.toys.hops).toBe(5);
    wallet.credit(400);
    for (const [id,toy,duration] of [
      ['laundry-monster','sock',7], ['burp-helmet','brew',10], ['sneeze-tank','glob',1.9],
    ] as const) {
      expect(book.buy(id,wallet)).toBe(true);
      game.toys.index=TOYS.findIndex(item=>item.id===toy);
      game.toys.input({useToy:true});
      expect(toy==='sock'?game.toys.magnet:toy==='brew'?game.toys.brew:game.toys.glob?.life).toBe(duration);
    }
  } finally {game.dispose();}
},30000);
