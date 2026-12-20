import { describe, expect, it } from 'vitest';
import { Game } from './Game';
import { FLIGHTS, SleighMail } from './SleighMail';
import { SleighVisuals } from './SleighVisuals';
import { generateIsland } from '../world/island';
import { IslandAtmosphere } from './IslandAtmosphere';
import { islandWeather } from '../world/island-weather';
import { Vector3, Points } from 'three';

describe('Winterlight wave 3', () => {
  it('flies every route using just the controls, including both ice hits and a replay', () => {
    const island = generateIsland({seed:'billy-isle',resolution:193});
    const mail = new SleighMail(island);
    const visuals = new SleighVisuals();
    const sounds:string[] = [];
    mail.sound = cue => sounds.push(cue);
    for (const route of [0,1,2,0]) {
      expect(mail.route).toBe(route);
      mail.board(1);
      const start = mail.revision;
      let prize;
      for (let frame=0;frame<60*240;frame++) {
        const turn = mail.turn;
        prize = mail.tick(1/60,{
          moveX: Math.max(-1,Math.min(1,turn*12)), moveZ:Math.abs(turn)<.4 ? 1 : 0,
          sprint:true, chargeHeadbutt:mail.locked,
        });
        if (prize!==undefined) break;
        if (frame%10===0) visuals.update(mail,frame/60,false,1);
      }
      expect(mail.revision-start).toBe(FLIGHTS[route]!.stops.length);
      expect(prize).toBe(start>0 && route===0 ? 0 : FLIGHTS[route]!.prize);
      mail.park();
    }
    expect(sounds.filter(cue=>cue==='wonder-ice-crack')).toHaveLength(8);
    expect(mail.toJSON().medals).toEqual([0,1,2]);
    visuals.dispose();
    const bad = new SleighMail(island,{route:99,stop:-1,medals:[1,1,43]});
    expect(bad.toJSON()).toEqual({route:0,stop:0,medals:[1]});
  });

  it('checks the summit, seats the actual goat, rejects misses, checkpoints and restores physics', async () => {
    const game = await Game.create();
    try {
      const mail = game.sleigh;
      game.teleport(mail.landing,.78);
      game.step({interact:true});
      expect(mail.flying).toBe(false);
      game.winterlight.active=true;
      expect(game.wonderPrompt).toBe('DRIVE SLEIGH');
      game.step({interact:true});
      expect(game.goat.seated).toBe(true);
      expect(game.goat.torso.isEnabled()).toBe(false);
      const air = new IslandAtmosphere(game);
      const sky = new Vector3(0,150,0);
      const flakes = air.group.getObjectByName('island-flurries') as Points;
      const weather = islandWeather(5,'winter');
      air.update(weather,sky,sky,false,1,1);
      expect(flakes.visible).toBe(true);
      expect(flakes.geometry.drawRange.count).toBeGreaterThan(9000);
      air.update(weather,sky,sky,false,0,0);
      expect(flakes.visible).toBe(false);
      air.update(weather,sky,sky,false);
      expect(flakes.geometry.drawRange.count).toBeLessThan(500);
      air.dispose();
      for (let i=0;i<105;i++) game.step({jump:true,toggleBuild:true});
      expect(mail.shot?.hit).toBe(false);
      expect(game.buildMode).toBe(false);
      for (let i=0;i<520 && !mail.stop;i++) game.step({moveZ:1,sprint:true,jump:mail.locked});
      expect(mail.stop).toBe(1);
      const save = game.exportProgress().sleigh;
      expect(new SleighMail(game.island,save).stop).toBe(1);
      game.step({interact:true});
      expect(game.goat.torso.isEnabled()).toBe(true);
      expect(game.wonderPrompt).toBe('RESUME SLEIGH');
      game.step({interact:true});
      game.winterlight.active=false;
      game.step();
      expect(game.goat.seated).toBe(false);
      expect(game.goat.torso.isEnabled()).toBe(true);
      game.winterlight.active=true;
      const before = game.rules.wallet.coins;
      mail.stop = mail.flight.stops.length-1;
      game.step({interact:true});
      for (let i=0;i<150 && mail.flying;i++) game.step({chargeHeadbutt:true});
      expect(mail.flying).toBe(false);
      expect(game.goat.torso.isEnabled()).toBe(true);
      expect(game.rules.wallet.coins).toBe(before+FLIGHTS[0]!.prize);
      expect(game.exportProgress().sleigh).toEqual({route:1,stop:0,medals:[0]});
    } finally { game.dispose(); }
  },60000);
});
