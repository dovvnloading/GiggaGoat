import { expect, it } from 'vitest';
import { Game } from './Game';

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
