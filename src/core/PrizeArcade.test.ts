import {expect,it} from 'vitest';
import {Game,FIXED_DT,type PlayerIntent} from './Game';
import {local,type PrizeId} from './PrizeSites';
import {planar} from './PrizeCargo';
import type {Vec3} from '../world/types';
import {reuseIslandLayouts} from '../../scripts/tests/island-fixture';

reuseIslandLayouts();

const tick=(g:Game,n:number,input:PlayerIntent={})=>{for(let i=0;i<n;i++)g.step(input);};
function arrive(g:Game,p:Vec3,r=.55,extra:PlayerIntent={}){
  for(let i=0;i<480;i++){
    const at=g.goat.torso.translation(),v=g.goat.torso.linvel(),dx=p.x-at.x,dz=p.z-at.z;
    if(Math.hypot(dx,dz)<r && Math.hypot(v.x,v.z)<1.8)return;
    const x=dx-v.x*.16,z=dz-v.z*.16,f=Math.max(1.5,Math.hypot(x,z));
    g.step({cameraYaw:0,moveX:x/f,moveZ:-z/f,...extra});
  }
  throw Error('could not steer to '+JSON.stringify(p)+' from '+JSON.stringify(g.goat.torso.translation()));
}
function trial(g:Game,id:PrizeId){
  const s=g.prizes.sites.find(s=>s.id===id)!;g.teleport(s.at);tick(g,24);
  expect(g.prizes.booth?.id).toBe(id);
  if (g.keepsakes.tracked!==id) g.keepsakes.trackCostume(id);
  expect(g.happeningMessage).toMatchObject({source:'costume',target:s.at,detail:'READY TO PLAY'});
  g.prizes.start(s);
  expect(g.happeningMessage).toMatchObject({source:'costume'});
  return s;
}
const action=(g:Game)=>{g.step({tongue:true});g.step();};

it('rescues the plush with flight controls and then carries and drops a real pier prop with the earned UFO',async()=>{
  const g=await Game.create({seed:'billy-isle'}),q=g.prizes;
  try{
    const s=trial(g,'ufo-claw');expect(g.exportProgress().keepsakes?.prizes).toBeUndefined();
    tick(g,70);
    // Fly around the kiosk end rather than through its roof, and cross the open railing.
    arrive(g,local(s,-.5,0,5));arrive(g,local(s,-11.2,0,5));
    arrive(g,q.prize!.body.translation());
    action(g);expect(q.lowering).toBeDefined();tick(g,52);expect(q.cargo.held?.name,JSON.stringify({goat:g.goat.torso.translation(),plush:q.prize?.body.translation(),size:g.goat.size,msg:q.message})).toBe('plush sea monster');
    action(g);tick(g,40);
    expect(q.target).toEqual(q.prize!.body.translation());
    expect(g.keepsakes.earned.has('ufo-claw')).toBe(false);
    arrive(g,q.target!);action(g);tick(g,60);
    expect(q.cargo.held?.name).toBe('plush sea monster');
    tick(g,50);arrive(g,local(s,-11.2,0,5));arrive(g,q.goal!);tick(g,94);
    action(g);tick(g,120);
    expect(g.keepsakes.equipped.back,'plush drop '+JSON.stringify(q.prize?.body.translation())+' goal '+JSON.stringify(q.goal)).toBe('ufo-claw');
    expect(q.trial).toBeUndefined();
    const crate=[...g.propByBody].filter(([,p])=>p.poiId==='baa-ardwalk' && p.kind==='crate')
      .map(([h])=>g.physics.raw.getRigidBody(h)!).filter(b=>b.isValid()).sort((a,b)=>planar(a.translation(),s.at)-planar(b.translation(),s.at))[0]!;
    const before={...crate.translation()};arrive(g,before);tick(g,18);action(g);tick(g,52);
    const held=q.cargo.held!;
    expect(held.name).toBe('crate');
    const original={...held.body.translation()},drop=local(s,2,0,12);
    tick(g,65,{jump:true});arrive(g,drop);tick(g,100);
    expect(planar(held.body.translation(),original)).toBeGreaterThan(4);
    const high=held.body.translation().y;action(g);tick(g,12);
    expect(q.cargo.held).toBeUndefined();expect(held.body.translation().y).toBeLessThan(high-.08);
    tick(g,80);
    const saved=g.exportProgress(),loaded=await Game.create({progress:saved,seed:'billy-isle'});
    try{expect(loaded.keepsakes.equipped.back).toBe('ufo-claw');expect(loaded.prizes.cargo.held).toBeUndefined();}finally{loaded.dispose();}
  }finally{g.dispose();}
},90000);

it('returns a loan on departure and cancels an extended claw on a mode change',async()=>{
  const g=await Game.create({seed:'billy-isle'}),q=g.prizes;
  try{
    g.keepsakes.toggle('soda-jumper');
    const s=trial(g,'ufo-claw');
    expect(g.keepsakes.snapshot().equipped.back).toBe('soda-jumper');
    g.teleport(local(s,0,0,70));g.step();
    expect(q.trial).toBeUndefined();expect(q.prize).toBeUndefined();
    expect(g.keepsakes.earned.has('ufo-claw')).toBe(false);
    trial(g,'ufo-claw');tick(g,65);
    arrive(g,local(s,-.5,0,5));arrive(g,local(s,-11.2,0,5));arrive(g,q.prize!.body.translation());action(g);
    expect(q.lowering).toBeDefined();
    g.buildMode=true;g.step();
    expect(q.lowering).toBeUndefined();expect(q.cargo.held).toBeUndefined();expect(q.trial).toBeUndefined();
  }finally{g.dispose();}
},60000);

it('wears a real disguise, freezes through the watch and reaches all three safe lanterns',async()=>{
  const g=await Game.create({seed:'billy-isle'}),q=g.prizes;
  try{
    const s=trial(g,'ghost-sheet');
    g.advance(FIXED_DT/2,{tongue:true});
    g.advance(FIXED_DT/2,{tongue:false});
    expect(q.cargo.held).toBeDefined();
    const shell=q.cargo.held!,origin={...shell.body.translation()};
    for(let i=0;i<3200 && q.trial;i++){
      const p=g.goat.torso.translation(),safe=q.stage?q.ground(s,0,[4,8.5][q.stage-1]!):s.at;
      const to=q.retreat?safe:q.goal!,dx=to.x-p.x,dz=to.z-p.z,len=Math.max(1.2,Math.hypot(dx,dz));
      g.step(q.watched?{}:{moveX:dx/len,moveZ:-dz/len,cameraYaw:0});
    }
    expect(g.keepsakes.equipped.back).toBe('ghost-sheet');expect(planar(origin,shell.body.translation())).toBeGreaterThan(7);
    expect(shell.body.collider(0).isSensor()).toBe(false);
  }finally{g.dispose();}
},90000);

it('sweeps the skyline, recovers a missed tower and delivers it to the toy fire crew',async()=>{
  const g=await Game.create({seed:'billy-isle'}),q=g.prizes;
  try{
    const s=trial(g,'wreck-a-rex');
    for(let i=0;i<3;i++){arrive(g,q.block(s,i),1.1);g.step({bleat:true});tick(g,36);}
    expect(q.flattened.size).toBe(3);
    const tower=q.prize!;
    expect(g.happeningMessage?.detail).toMatch(/^3 \/ 5/);
    tick(g,340); // Miss the falling tower. It must still be grabbable on the ground.
    expect(tower.body.translation().y).toBeLessThan(q.ground(s,.6,10).y+1);
    arrive(g,tower.body.translation(),1.1);
    action(g);
    expect(q.cargo.held?.name).toBe('water tower');
    expect(g.happeningMessage?.detail).toMatch(/^4 \/ 5/);
    const goal=q.goal!;arrive(g,goal,1);tick(g,40);
    g.step();action(g);tick(g,120);
    expect(g.keepsakes.equipped.back,'tower '+JSON.stringify(tower.body.isValid()?tower.body.translation():{})+' goal '+JSON.stringify(goal)).toBe('wreck-a-rex');
    expect(g.costumeTrial).toBeUndefined();
    expect(g.keepsakes.tracked).toBeUndefined();
  }finally{g.dispose();}
},90000);

it('stretches from the bakery and wins only when the launched goat crosses the doughnut opening',async()=>{
  const g=await Game.create({seed:'billy-isle'}),q=g.prizes;
  try{
    const s=trial(g,'slime-sling'),pad=local(s,-3.4,0,.65);
    arrive(g,pad,.65);const towardWall=-s.yaw;
    tick(g,50,{tongue:true,cameraYaw:towardWall+Math.PI});
    expect(q.latch?.bakery).toBe(true);
    g.step({cameraYaw:towardWall+Math.PI}); // No camera reversal needed to hit the ring.
    tick(g,115);
    expect(g.keepsakes.equipped.back,'landed at '+JSON.stringify(g.goat.torso.translation())+' goal '+JSON.stringify(q.goal)).toBe('slime-sling');
    expect(g.costumeTrial).toBeUndefined();
    expect(g.keepsakes.tracked).toBeUndefined();
  }finally{g.dispose();}
},60000);

it.each([['Kid',1],['Kid',12],['Kid',50],['GIGGA',50]] as const)('wins the bakery suit as %s after holding for %i ticks', async(tier,held)=>{
  const g=await Game.create();
  try {
    const s=g.prizes.sites.find(s=>s.id==='slime-sling')!;
    g.season='winter';
    g.winterlight.active=true;
    if (tier==='GIGGA') for (let i=0;i<12;i++) g.rules.style.ingest({type:'custom',id:'grow-'+i,basePoints:20});
    g.step();
    expect(g.rules.style.tier).toBe(tier);
    g.teleport(local(s,-2.85,0,.65),-s.yaw);
    tick(g,25);
    expect(g.prizes.booth?.id).toBe(s.id);
    g.prizes.start(s);
    tick(g,held,{tongue:true,cameraYaw:-s.yaw});
    expect(g.prizes.latch?.bakery).toBe(true);
    tick(g,115,{cameraYaw:-s.yaw});
    expect(g.costumeTrial).toBeUndefined();
    expect(g.keepsakes.equipped.back,JSON.stringify({size:g.goat.size,at:g.goat.torso.translation(),goal:g.prizes.goal})).toBe('slime-sling');
  } finally { g.dispose(); }
},30000);
