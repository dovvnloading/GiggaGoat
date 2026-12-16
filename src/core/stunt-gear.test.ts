import { expect, it } from 'vitest';
import { Game } from './Game';
import { RAPIER } from '../physics';

it('boosts once per jump, brakes a fall, and lifts and releases a real prop in Free Roam', async () => {
  const game = await Game.create({seed:'billy-isle'});
  try {
    const { goat, keepsakes:book, stuntGear:gear } = game;
    const origin=game.island.spawns[0]!.position;
    const cues:string[]=[];
    game.onMaterialAudio(cue=>cues.push(cue.type));
    expect(book.toggle('soda-jumper')).toBe(true);
    for(let i=0;i<80;i++)game.step();
    game.step({jump:true});
    for(let i=0;i<13;i++)game.step();
    game.step({jump:true});
    expect(cues.filter(c=>c==='jet-burst')).toHaveLength(1);
    expect(goat.torso.linvel().y).toBeGreaterThan(6);
    for(let i=0;i<15;i++)game.step({jump:i%2===0});
    expect(cues.filter(c=>c==='jet-burst')).toHaveLength(1);
    const site=book.sites.find(s=>s.id==='bottled-midway')!;
    game.teleport(site.position);
    game.step();
    expect(book.toggle('pinwheel-cap')).toBe(true);
    expect(book.toggle('bubble-organ')).toBe(true);
    expect(book.equipped.back).toBe('bubble-organ');
    game.teleport({...origin,y:origin.y+14},0);
    for(let i=0;i<75;i++)game.step({jump:true});
    expect(gear.windmilling).toBe(true);
    expect(goat.torso.linvel().y).toBeGreaterThan(-3);
    for(let i=0;i<20;i++)game.step();
    expect(goat.torso.linvel().y).toBeLessThan(-3);
    game.teleport(origin,0);
    for(let i=0;i<70;i++)game.step();
    const handle=[...game.propByBody].find(([id,p])=>p.kind==='crate' &&
      Math.hypot(p.size.x,p.size.y,p.size.z)<4.8 && game.physics.raw.getRigidBody(id)?.isDynamic())![0];
    const prop=game.physics.raw.getRigidBody(handle)!;
    const p=goat.head.translation();
    prop.setTranslation({x:p.x,y:p.y+.2,z:p.z-3.8},true);
    prop.setLinvel({x:0,y:0,z:0},true);
    game.step({bleat:true});
    expect(gear.bubble?.handle).toBe(handle);
    for(let i=0;i<72;i++)game.step();
    expect(prop.translation().y).toBeGreaterThan(p.y+1);
    for(let i=0;i<78;i++)game.step();
    expect(gear.bubble).toBeUndefined();
    expect(cues).toContain('bubble-pop');
    game.buildMode=true;
    game.step({bleat:true});
    expect(gear.bubble).toBeUndefined();
  } finally { game.dispose(); }
}, 45000);

it('paints the ground, guides to a tracked find, spins cargo, lands a dive and zips to fixed scenery', async()=>{
  const g=await Game.create({seed:'billy-isle'});
  try{
    const {goat,keepsakes:book,stuntGear:gear}=g, spawn=g.island.spawns[0]!.position;
    const cues:string[]=[];
    g.onMaterialAudio(c=>cues.push(c.type));
    for(const id of ['crooked-bob','moon-side','pocket-fresnel'] as const){
      g.teleport(book.sites.find(s=>s.id===id)!.position);g.step();
    }
    book.award({postal:true,bakery:false,boat:false,plane:false,encore:false});
    book.toggle('tomorrow-bell');book.toggle('beacon-crown');book.toggle('chalk-saddle');
    g.teleport(spawn,0);
    for(let i=0;i<100;i++)g.step({moveZ:1,bleat:i===48,switchForm:i===36});
      const soles=gear.prints.filter(p=>p.shoe);
      expect(soles.length).toBeGreaterThan(1);
      expect(soles.length).toBeLessThan(gear.prints.length);
      expect(soles[0]!.side).toBe(-soles[1]!.side);
      g.step({switchForm:true});
    expect(gear.prints.length).toBeGreaterThan(3);
    expect(gear.prints.some(p=>p.colour>=3)).toBe(true);
    const b=gear.beacon!,target=book.sites.find(s=>s.id==='tomorrow-bell')!.position;
    expect(b.direction.x).toBeCloseTo((target.x-b.from.x)/Math.hypot(target.x-b.from.x,target.z-b.from.z));
    book.toggle('scratch-deck');
    const cargo=[...g.propByBody].find(([,p])=>p.id==='hoofington-verge-north-crate')![0];
    const crate=g.physics.raw.getRigidBody(cargo)!;
    const p=crate.translation();
    g.teleport({x:p.x,y:p.y,z:p.z+3.9},0);
    for(let i=0;i<130;i++)g.step();
    g.step({bleat:true});
    expect(gear.scratch?.handle).toBe(cargo);
    expect(Math.abs(crate.angvel().y)).toBeGreaterThan(5);
    book.toggle('meteor-mail');
    g.teleport(spawn,0);
    for(let i=0;i<130;i++)g.step();
    g.step({jump:true});for(let i=0;i<14;i++)g.step();
    g.step({bleat:true});expect(gear.diving).toBe(true);
    for(let i=0;i<70;i++)g.step();
    expect(cues).toContain('meteor-land');
    book.toggle('crane-winch');g.teleport(spawn,0);
    for(let i=0;i<130;i++)g.step();
    const head=goat.interactions.tongueOrigin;
    g.physics.raw.createCollider(RAPIER.ColliderDesc.cuboid(1.2,2,.25).setTranslation(head.x,head.y,head.z-4));
    g.step();g.step({tongue:true});
    expect(goat.interactions.tongueAnchorPoint).toBeDefined();
    g.step({tongue:true,bleat:true});
    expect(cues).toContain('winch-zip');
    expect(goat.torso.linvel().z).toBeLessThan(-2);
  }finally{g.dispose();}
},60000);
