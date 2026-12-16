import { expect, it } from 'vitest';
import { Game } from './Game';
import { happeningGround } from './IslandHappenings';
import { validateSettings } from './Persistence';
import { islandWeather } from '../world/island-weather';
import { WinterVisuals } from './WinterVisuals';
import { InstancedMesh, Vector3 } from 'three';
import { SnowGoats } from './SnowGoats';
import { terrainFaceHeight } from '../world/terrain';

it('walks a real winter meadow, packs split prints, sculpts once, and greets the saved snow goat', async () => {
  const g = await Game.create();
  try {
    g.season = 'winter';
    let patch: {x:number; z:number; y:number} | undefined;
    for (let x = 65; x < 210 && !patch; x += 4) for (let z = 115; z < 230; z += 4) {
      const y = happeningGround(g.island,{x,z});
      if (y !== undefined && [4,8,12,16,20,24,28].every(d => happeningGround(g.island,{x,z:z-d}) !== undefined)) {
        patch = {x,y,z}; break;
      }
    }
    expect(patch).toBeDefined();
    g.teleport(patch!,0);
    for (let i=0;i<45;i++) g.step();
    expect(g.snowGoats.packed).toBeLessThan(.5);
    for (let i=0;i<720 && g.snowGoats.packed<16;i++) g.step({moveZ:1,cameraYaw:0});
    expect(g.snowGoats.packed,JSON.stringify({patch,at:g.goat.torso.translation(),prints:g.snowGoats.serial})).toBe(16);
    expect(g.snowGoats.prints.length).toBeGreaterThan(16);
    const coins=g.rules.wallet.coins;
    g.step({bleat:true});
    expect(g.snowGoats.sculptures,JSON.stringify({patch,at:g.goat.torso.translation(),note:g.snowGoats.message(g.physics.time)})).toHaveLength(1);
    expect(g.rules.wallet.coins-coins).toBe(25);
    expect(new SnowGoats(g.island,g.exportProgress().snowGoats).sculptures).toEqual(g.snowGoats.sculptures);
    for (let i=0;i<180;i++) g.step();
    g.step({bleat:true});
    expect(g.snowGoats.message(g.physics.time)?.task).toContain('bow');
    expect(g.snowGoats.sculptures).toHaveLength(1);
    expect(g.rules.wallet.coins-coins).toBe(25);
    const statue=g.snowGoats.sculptures[0]!, ground=terrainFaceHeight(g.island,statue.x,statue.z);
    const crown=()=>g.physics.raycast({x:statue.x,y:ground+3,z:statue.z},{x:0,y:-1,z:0},4)?.point.y ?? ground;
    expect(crown()).toBeGreaterThan(ground+.8);
    g.season='summer'; g.step();
    expect(crown()).toBeLessThan(ground+.3);
    const a=new SnowGoats(g.island);
    const at=(x:number,z:number)=>({x,z,y:terrainFaceHeight(g.island,x,z)});
    a.walk(patch!,0,1,0,()=>true);
    a.walk(at(patch!.x,patch!.z-14),0,1,0,()=>true);
    a.walk(at(patch!.x,patch!.z-15),0,1,0,()=>false);
    expect(a.packed).toBe(0);
    // A form change must never recolor or reshape prints already in the snow.
    const tracks=new SnowGoats(g.island);
    for(let i=0;i<10;i++)tracks.walk(at(patch!.x,patch!.z-i),0,1,i,()=>true,i>=5);
    const display=new WinterVisuals(g.island,tracks);
    try{
      const count=(name:string)=>(display.root.getObjectByName(name) as InstancedMesh).count;
      display.update(true,10,new Vector3());
      expect(count('split-hoof-trail')).toBeGreaterThan(0);
      expect(count('sneaker-trail')).toBeGreaterThan(0);
      expect(count('sneaker-trail')+count('split-hoof-trail')).toBe(tracks.prints.length);
      display.update(true,81,new Vector3());
      expect(count('sneaker-trail')+count('split-hoof-trail')).toBe(0);
    }finally{display.dispose();}
  } finally { g.dispose(); }
},60000);

it('converts fronts to snow and keeps existing saves in their original season',()=>{
  expect(islandWeather(65,'winter')).toMatchObject({rain:0,wet:0,snow:1});
  expect(islandWeather(0,'winter').snow).toBeLessThan(.3);
  expect(validateSettings({}).season).toBe('summer');
  expect(validateSettings({season:'autumn'}).season).toBe('summer');
});
