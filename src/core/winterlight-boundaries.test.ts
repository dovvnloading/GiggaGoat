import { describe, expect, it, vi } from 'vitest';
import { GameSimulation } from '../gameplay';
import { PARCELS } from '../gameplay/snow-pals';
import { PhysicsWorld, RAPIER } from '../physics';
import type { IslandData } from '../world/types';
import { Game } from './Game';
import { GameMenu } from './GameMenu';
import { DEFAULT_SETTINGS } from './Persistence';
import { WinterlightFestival } from './WinterlightFestival';
import { WinterlightWonders } from './WinterlightWonders';
import { wonderDefinition } from '../gameplay/winterlight-wonders';

const island = { size:600 } as IslandData;
const parcel = PARCELS.find(p => !p.odds)!;
class OneGift extends WinterlightFestival {
  override get parcelSites() {
    return [{...parcel, position:{x:0,y:0,z:-2}, yaw:0}];
  }
}

describe('Christmas interactions at the game boundary', () => {
  it('checks the actual headbutt command against a wall, a sensor and free roam restrictions', async () => {
    const physics = await PhysicsWorld.create();
    try {
      const credit = vi.fn(), festival = new OneGift(island,undefined,credit);
      const goat = { id:'billy', size:1, isRagdoll:false, locomotion:{heading:0,grounded:true},
        torso:{translation:()=>({x:0,y:.92*goat.size,z:0})},
        head:{translation:()=>({x:0,y:1,z:-.6}),rotation:()=>({x:0,y:0,z:0,w:1})},
        ownsBody:()=>false, interactions:{tuning:{headbuttRange:1.95},headbutt:()=>null,setReel:vi.fn()} };
      // Only the command handler and real physics queries are needed here.
      const game = Object.assign(Object.create(Game.prototype), {
        island, physics, goat, winterlight:festival, cart:{ridden:false}, travel:{active:false},
        party:{noteHeadbutt:vi.fn()}, gigs:{noteAbility:vi.fn(),director:{status:'idle'}}, prizes:{}, landShark:{},
        life:{react:vi.fn()}, buildBodies:new Map(), materialAudioListeners:new Set(),
        sendVfxCue:vi.fn(), sendVisualCue:vi.fn(),
      });
      const strike = (player=true) => game.executeCommands({headbutt:{charge:0,impulse:1}},goat,player);
      strike();
      festival.active=true;
      strike(false);
      goat.isRagdoll=true; strike(); goat.isRagdoll=false;
      game.party.match={}; strike(); game.party.match=undefined;
      game.gigs.active={status:'running'}; strike(); game.gigs.active=undefined;
      game.buildMode=true; strike(); game.buildMode=false;
      game.cart.ridden=true; strike(); game.cart.ridden=false;
      game.travel.active=true; strike(); game.travel.active=false;
      game.prizes.trial={}; strike(); game.prizes.trial=undefined;
      const wall = physics.raw.createCollider(RAPIER.ColliderDesc.cuboid(2,2,.1).setTranslation(0,1,-1.15));
      physics.step(1/60);
      strike();
      expect(credit).not.toHaveBeenCalled();
      wall.setSensor(true);
      physics.step(1/60);
      strike(); strike();
      expect(credit).toHaveBeenCalledTimes(1);
      expect(festival.event.hasOpened(parcel.id)).toBe(true);
    } finally { physics.dispose(); }
  });

  it('keeps a failed save pending and retries the same award without paying again', () => {
    const rules = new GameSimulation(), credit = vi.fn((n:number) => { rules.wallet.credit(n,'winterlight'); });
    const festival = new OneGift(island,undefined,credit);
    const game = { winterlight:festival, exploration:{revision:0},
      exportProgress:()=>({winterlight:festival.event.toJSON(),gameplay:rules.toJSON()}) };
    const warning = vi.fn(), setItem = vi.fn().mockImplementationOnce(()=>{ throw new Error('Storage full'); });
    const menu = Object.assign(Object.create(GameMenu.prototype), { game, settings:DEFAULT_SETTINGS,
      nextWinterlightUpdate:Infinity, observedWinterlightRevision:0, observedWonderRevision:0,
      winterlightUI:{isOpen:true,setSaveWarning:warning} });
    vi.stubGlobal('localStorage',{setItem});
    try {
      const before = rules.wallet.coins;
      festival.active = true;
      festival.parcelListeners.add(() => menu.save());
      festival.headbutt({x:0,y:0,z:0},{x:0,z:-1},1,2,1,()=>true);
      expect(warning).toHaveBeenCalledWith(true);
      menu.frame();
      expect(setItem).toHaveBeenCalledTimes(1);
      menu.festivalRetryAt=0;
      menu.frame();
      expect(setItem).toHaveBeenCalledTimes(2);
      expect(warning).toHaveBeenLastCalledWith(false);
      const progress = JSON.parse(setItem.mock.calls[1]![1]).progress;
      const restored = new OneGift(island,progress.winterlight,credit);
      restored.active=true;
      expect(restored.headbutt({x:0,y:0,z:0},{x:0,z:-1},1,2,1,()=>true)).toBe(false);
      expect(credit).toHaveBeenCalledTimes(1);
      expect(GameSimulation.fromJSON(progress.gameplay).wallet.coins).toBe(before + credit.mock.calls[0]![0]);
    } finally { vi.unstubAllGlobals(); }
  });

  it('does not interrupt a job or party with a queued gift and offers it once when playable', () => {
    const wonders = new WinterlightWonders(island,undefined,()=>undefined);
    const id='carol-bells', p={x:0,y:0,z:0};
    wonders.solved({id,site:wonderDefinition(id)} as Parameters<typeof wonders.solved>[0],0,p);
    const offerGift=vi.fn();
    const menu = Object.assign(Object.create(GameMenu.prototype), {
      game:{wonders,party:{},goat:{isRagdoll:false},physics:{time:4},winterlightAvailable:false},
      wonderUI:{setHud:vi.fn(),offerGift,isOpen:false}, view:{input:{}}, screen:'playing',
      wonderCounts:{waiting:1,treats:0},updateWonderUI:vi.fn(),observedWonderRevision:wonders.revision,
    });
    menu.wonderFrame();
    menu.game.party.match={}; menu.game.winterlightAvailable=true; menu.wonderFrame();
    menu.game.party.match=undefined; menu.game.goat.isRagdoll=true; menu.wonderFrame();
    expect(offerGift).not.toHaveBeenCalled();
    menu.game.goat.isRagdoll=false; menu.wonderFrame(); menu.wonderFrame();
    expect(offerGift).toHaveBeenCalledExactlyOnceWith(id);
    expect(wonders.ledger.waiting).toEqual([id]);
  });
});
