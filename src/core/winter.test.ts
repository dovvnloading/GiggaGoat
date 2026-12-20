import { expect, it } from 'vitest';
import { Game } from './Game';
import { happeningGround } from './IslandHappenings';
import { validateSettings } from './Persistence';
import { islandWeather } from '../world/island-weather';
import { WinterVisuals } from './WinterVisuals';
import { InstancedMesh, Vector3 } from 'three';
import { SnowGoats } from './SnowGoats';
import { terrainFaceHeight } from '../world/terrain';
import { generateIsland } from '../world';
import { BIOMES } from '../world/types';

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

it('rejects overlapping snow-goat footprints without consuming packed snow', () => {
  // Isolate the placement contract on flat, clear meadow with real terrain
  // sampling. Exposure deliberately accepts both candidates: a single ray
  // can miss an overlapping statue.
  const island = {
    ...generateIsland({ seed: 'billy-isle', resolution: 65 }),
    resolution: 3, seaLevel: 0, heights: new Float32Array(9).fill(8),
    biomeMap: new Uint8Array(9).fill(BIOMES.indexOf('meadow')), zoneMap: new Uint8Array(9),
    roads: [], props: [], colliders: [], relics: [],
  };
  const snow = new SnowGoats(island);
  const exposed = () => true;
  snow.packed = 16;
  expect(snow.bleat({x:0, y:8, z:-2.25}, Math.PI, 1, 1, exposed)).toBe(25);
  expect(snow.sculptures).toHaveLength(1);
  expect(snow.sculptures[0]!.x).toBeCloseTo(0);
  expect(snow.sculptures[0]!.z).toBeCloseTo(0);
  expect(snow.sculptures[0]!.yaw).toBe(0);
  expect(snow.packed).toBe(0);

  // Repeat the reported geometry, including after restoring the statue
  // from a save. The player's 3.2 m distance is outside greeting range;
  // the proposed centre is only .95 m from the existing sculpture.
  for (const activity of [snow, new SnowGoats(island, snow.sculptures)]) {
    activity.packed = 16;
    expect(happeningGround(island, {x:.95, z:0})).toBe(8);
    expect(activity.bleat({x:3.2, y:8, z:0}, -Math.PI/2, 1, 10, exposed)).toBe(0);
    expect(activity.sculptures).toHaveLength(1);
    expect(activity.packed).toBe(16);
    expect(activity.message(10)?.task).toContain('clear, level patch');

    // Greeting remains separate from placement and keeps the snow.
    activity.bleat({x:2, y:8, z:0}, -Math.PI/2, 1, 11, exposed);
    expect(activity.message(11)?.task).toContain('bow');
    expect(activity.packed).toBe(16);
    expect(activity.sculptures).toHaveLength(1);

    // A nearby but non-overlapping candidate is still accepted.
    activity.bleat({x:4.5, y:8, z:0}, -Math.PI/2, 1, 12, exposed);
    expect(activity.sculptures).toHaveLength(2);
    expect(activity.sculptures[1]!.x).toBeCloseTo(2.25);
    expect(activity.packed).toBe(0);
    expect(activity.message(12)?.task).toBe('Snow goat sculpted');
  }
});

it('converts fronts to snow and keeps existing saves in their original season',()=>{
  expect(islandWeather(65,'winter')).toMatchObject({rain:0,wet:0,snow:1});
  expect(islandWeather(0,'winter').snow).toBeLessThan(.3);
  expect(validateSettings({}).season).toBe('summer');
  expect(validateSettings({season:'autumn'}).season).toBe('summer');
});
