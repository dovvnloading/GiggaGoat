import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { generateIsland } from './island';
import { HAUL_SECONDS, TownActivities, WATER_SECONDS } from './town-activities';
import { buildTownActivity } from './visual-town-activities';
import { siteGround } from './town-details';

const island=generateIsland({seed:'billy-isle',resolution:193});
const material=new THREE.MeshLambertMaterial({vertexColors:true});

describe('neighborhood activity stops',()=>{
  it('makes each working edge reachable from the street and rejects the far side and the floor above',()=>{
    const town=new TownActivities(island);
    expect(town.sites.length).toBeGreaterThan(10);
    for(const site of town.sites){
      const feet=(z:number)=>({x:site.x+Math.sin(site.yaw)*z,y:site.y+siteGround(island,site,0,z),z:site.z+Math.cos(site.yaw)*z});
      expect(town.nearby(feet(2.55))?.id).toBe(site.id);
      expect(town.nearby(feet(-1.7))).toBeUndefined();
      expect(town.nearby({...feet(2.55),y:site.y+5})).toBeUndefined();
    }
  });

  it('preserves the identity, color and order of every copy across a saved journey',()=>{
    let town=new TownActivities(island);
    const [a,b]=town.sites.filter(s=>s.kind==='books');
    const starting=town.volumes.size;
    town.use(a!,1);
    town=new TownActivities(island,town.snapshot());
    expect(town.shelves.get(a!.id)).toHaveLength(0);
    expect(town.carrying).toBe(a!.id);
    town.use(b!,8);
    town=new TownActivities(island,town.snapshot());
    expect(town.shelves.get(b!.id)).toEqual([b!.id,a!.id]);
    expect(town.use(b!,9)).toBe(true);
    expect(town.carrying).toBe(a!.id);
    const broken=town.snapshot();
    broken.shelves.push([a!.id,b!.id],['unknown',null]);
    expect(new Set(new TownActivities(island,broken).snapshot().shelves.map(r=>r[0])).size).toBe(starting);
  });

  it('keeps the can tethered, blooms watered plants and restores the finished garden',()=>{
    const town=new TownActivities(island),s=town.sites.find(s=>s.kind==='seedlings')!;
    const visual=buildTownActivity(island,s,town,material)!;
    const can=visual.group.getObjectByName('garden-watering-can')!, tether=visual.group.getObjectByName('watering-can-tether')!;
    const spray=visual.group.getObjectByName('watering-spray')!, blooms=visual.group.getObjectByName('bench-in-bloom')!;
    visual.update(0);expect(blooms.visible).toBe(false);
    town.use(s,3);expect(town.use(s,3.2)).toBe(false);
    for(const age of [0,.5,1.4,2.7,3.7,WATER_SECONDS]){
      visual.update(3+age); const pin=new THREE.Vector3(-.20,.44,0).applyMatrix4(can.matrix);
      expect(tether.position.distanceTo(pin)).toBeLessThan(.00001);
      expect(tether.position.y+tether.scale.y).toBeCloseTo(2.365);
      expect(tether.scale.y).toBeGreaterThan(0);
      expect(spray.visible).toBe(age===1.4 || age===2.7);
    }
    expect(blooms.visible).toBe(true);expect(blooms.scale.y).toBe(1);
    const restored=new TownActivities(island,town.snapshot());
    expect(restored.gardens.has(s.id)).toBe(true);
    town.use(s,12);visual.update(12.1);expect(blooms.scale.y).toBe(1);
  });

  it('winds the working line onto the drum and settles the trap on its original footing',()=>{
    const town=new TownActivities(island),s=town.sites.find(s=>s.kind==='nets')!;
    const visual=buildTownActivity(island,s,town,material)!;
    const trap=visual.group.getObjectByName('crab-basket')!,rope=visual.group.getObjectByName('basket-rope')!;
    visual.update(0);const floor=trap.position.y;
    town.use(s,10);expect(town.use(s,11)).toBe(false); visual.update(12.3);
    expect(trap.position.y-floor).toBeCloseTo(.88);
    expect(rope.position.y).toBeCloseTo(trap.position.y+.61);
    expect(rope.position.y+rope.scale.y).toBeCloseTo(2.08);
    visual.update(10+HAUL_SECONDS);expect(trap.position.y).toBeCloseTo(floor);
    expect(town.use(s,17)).toBe(true);
  });
});
