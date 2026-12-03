import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { generateIsland } from './island';
import { HAUL_SECONDS, TownActivities, WATER_SECONDS } from './town-activities';
import { buildTownActivity } from './visual-town-activities';
import { siteGround } from './town-details';
import { frontagePaving } from './frontage-paving';
import { frontagePlantClearance } from './frontage-layout';
import { segmentProjection } from './terrain';

const island=generateIsland({seed:'billy-isle',resolution:193});
const material=new THREE.MeshLambertMaterial({vertexColors:true});

describe('neighborhood activity stops',()=>{
  it('paves a continuous, planted-edge-free route from every working face onto its sidewalk',()=>{
    const down=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
    const small=generateIsland({seed:'garden-gate',size:400,resolution:97});
    for(const map of [island,small]){
      const scale=map.size/600, planted=frontagePlantClearance(map);
      for(const p of map.props.filter(p=>p.kind==='flower'||p.kind==='grass-tuft')){
        expect(planted(p.transform.position.x,p.transform.position.z,Math.hypot(p.size.x,p.size.z)/2),p.id).toBe(false);
      }
      for(const site of new TownActivities(map).sites){
        const geometry=frontagePaving(map,site)!;
        const mesh=new THREE.Mesh(geometry,material);
        const street=map.streets!.find(st=>st.id===site.street)!;
        const c=Math.cos(site.yaw),s=Math.sin(site.yaw);
        for(const x of [-.68,0,.68]){
          let reached=false;
          for(let z=.55;z<8;z+=.057){
            const wx=site.x+(c*x+s*z)*scale,wz=site.z+(-s*x+c*z)*scale;
            const distance=Math.min(...street.points.slice(1).map((b,i)=>
              segmentProjection({x:wx,z:wz},street.points[i]!,b).distance));
            down.ray.origin.set(x,4,z);
            const hit=down.intersectObject(mesh,false)[0];
            expect(hit,site.id).toBeDefined();
            const lift=hit!.point.y-siteGround(map,site,x,z);
            expect(lift).toBeGreaterThan(.020);
            expect(lift).toBeLessThan(.063);
            expect(planted(wx,wz,0)).toBe(true);
            if(distance<street.width/2+street.sidewalk){reached=true;break;}
          }
          expect(reached,site.id).toBe(true);
        }
        geometry.dispose();
      }
    }
  });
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
