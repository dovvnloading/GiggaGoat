import { expect, it } from 'vitest';
import { Game } from './Game';
import { clearsBreachRing } from './LandShark';

it('scores an upward crossing inside the hoop, including between adjacent samples',()=>{
  const ring={x:0,y:3,z:0,radius:2};
  expect(clearsBreachRing({x:-3,y:2,z:0},{x:3,y:4,z:0},ring)).toBe(true);
  expect(clearsBreachRing({x:0,y:4,z:0},{x:0,y:2,z:0},ring)).toBe(false);
  expect(clearsBreachRing({x:2,y:2,z:0},{x:2,y:4,z:0},ring)).toBe(false);
  expect(clearsBreachRing({x:0,y:2,z:0},{x:0,y:2,z:0},ring)).toBe(false);
});

it('loans locally, swims the whole course on player input and restores the earned suit',async()=>{
  const g=await Game.create({seed:'billy-isle'});
  try{
    const s=g.landShark, station={...s.station!,z:s.station!.z-2};
    expect(g.tryLandShark()).toBe(false);
    g.keepsakes.toggle('soda-jumper');
    g.teleport(station);
    for(let i=0;i<30;i++)g.step();
    expect(g.tryLandShark()).toBe(true);
    expect(g.exportProgress().keepsakes?.equipped.back).toBe('soda-jumper');
    expect(g.exportProgress().keepsakes?.landSharkWon).toBeUndefined();
    g.teleport({...station,x:station.x+40});
    expect(s.loan).toBe(false);
    expect(g.keepsakes.equipped.back).toBe('soda-jumper');
    g.teleport(station);
    expect(g.tryLandShark()).toBe(true);
    for (let i=0;i<s.rings.length;i++){
      const ring=s.rings[i]!;
      let release=false;
      for(let t=0;t<600 && s.cleared===i;t++){
        const p=g.goat.torso.translation(),dx=ring.x-p.x,dz=ring.z-p.z;
        const dist=Math.hypot(dx,dz),amount=Math.min(.85,dist/2);
        if(s.diving && dist<.9)release=true;
        g.step({jump:!release,moveX:amount*dx/Math.max(.01,dist),moveZ:-amount*dz/Math.max(.01,dist),cameraYaw:0});
      }
      expect(s.cleared,'ring '+(i+1)+' · '+JSON.stringify({position:g.goat.torso.translation(),ring,release,ground:g.goat.locomotion.grounded,loan:s.loan})).toBe(i+1);
    }
    expect(s.loan).toBe(false);
    expect(g.keepsakes.equipped.back).toBe('land-shark');
    const progress=g.exportProgress();
    expect(progress.keepsakes?.landSharkWon).toBe(true);
    const loaded=await Game.create({seed:'billy-isle',progress});
    try{
      expect(loaded.keepsakes.equipped.back).toBe('land-shark');
      expect(loaded.landShark.loan).toBe(false);
    }finally{loaded.dispose();}
  }finally{g.dispose();}
},60000);

it('lets kids take their time to earn the suit and keeps a timed replay for owners',async()=>{
  const g=await Game.create({seed:'billy-isle'});
  try{
    const s=g.landShark, first=s.rings[0]!, at={...first,y:first.y-2};
    s.start(false);
    const tick=(y:number,time:number,held:boolean,support?:number)=>
      s.update({...at,y},time,true,!s.loan,held,support,()=>{},()=>{throw Error('early award');});
    tick(at.y,1,true,at.y);tick(at.y,1.1,false,at.y);tick(first.y+.1,1.4,false);
    expect(s.cleared).toBe(1);
    tick(at.y,31.5,true,at.y);
    expect(s.cleared).toBe(1);expect(s.loan).toBe(true);
    s.start(true);
    tick(at.y,32,true,at.y);tick(at.y,32.1,false,at.y);tick(first.y+.1,32.4,false);
    expect(s.cleared).toBe(1);
    tick(at.y,63,true,at.y);
    expect(s.cleared).toBe(0);
    s.update({...at,x:at.x+80},64,true,true,true,at.y,()=>{},()=>{});
    expect(s.loan).toBe(false);expect(s.trial).toBe(false);
  }finally{g.dispose();}
},30000);
