import { describe, expect, it } from 'vitest';
import { Game } from './Game';
import { islandWeather } from '../world/island-weather';

describe('Billy Isle everyday routines', () => {
  it('serves each stop at its own hour and keeps an eaten roll gone through rain and a return visit', async () => {
    const game = await Game.create();
    try {
      const breaks = game.roadsideBreaks;
      expect(breaks.stops.map(s => s.id)).toEqual(['meadow-picnic','coast-turnout']);
      const [meadow,coast] = breaks.stops;
      const weather = islandWeather(5);
      breaks.update(weather,game.water.seaLevel);
      expect(coast!.served).toBe(true);
      expect(meadow!.served).toBe(false);
      expect(breaks.eat({...coast!.position,y:coast!.position.y+4},5)).toBe(false);
      game.teleport(coast!.position);
      for (let i=0;i<40;i++) game.step();
      expect(game.happeningMessage?.detail).toContain('EAT HONEY ROLL');
      const heard: string[] = [];
      game.onMaterialAudio(contact => heard.push(contact.type));
      game.advance(.003,{graze:true});
      game.advance(1/60,{});
      expect(coast!.served).toBe(false);
      expect(heard).toContain('eat-roll');
      expect(breaks.eat(coast!.position,6)).toBe(false);
      breaks.update({...weather,rain:1},game.water.seaLevel);
      breaks.update(weather,game.water.seaLevel);
      expect(coast!.served).toBe(false);
      const afternoon = {...weather,phase:.54};
      breaks.update(afternoon,game.water.seaLevel);
      expect(meadow!.served).toBe(true);
      expect(coast!.served).toBe(false);
      breaks.update({...afternoon,wet:1},game.water.seaLevel);
      expect(meadow!.open).toBe(0);
      breaks.update({...afternoon,snow:.3},game.water.seaLevel);
      expect(meadow!.open).toBe(0);
      breaks.update({...weather,time:485},game.water.seaLevel);
      expect(coast!.served).toBe(true);
      breaks.update(weather,coast!.position.y+.1);
      expect(coast!.served).toBe(false);
    } finally { game.dispose(); }
  });

  it('receives a scheduled bakery van and lets a resident walk over and collect its cartons', async () => {
    const game = await Game.create();
    try {
      const {life,traffic} = game, delivery = life.bakeryDelivery!;
      expect(delivery).toBeDefined();
      const player = {position:{x:-220,y:30,z:-220},radius:1,height:1.8};
      let sawCartons=false, sawPickup=false;
      for (let i=1;i<=2400 && !delivery.collected;i++) {
        traffic.step(.1,{enabled:true,player,residents:[],obstacles:[],seaLevel:game.island.seaLevel,wet:0});
        life.step(.1,{enabled:true,player,time:i*.1,phase:.5,rain:0,tideLevel:game.island.seaLevel,
          bakeryArrivals:traffic.bakeryArrivals});
        if (delivery.waiting) { expect(traffic.bakeryArrivals).toBeGreaterThan(0); sawCartons=true; }
        const actor=life.residents.find(r=>r.activity==='collect');
        if (actor) {
          sawPickup=true; expect(['vendor','delivery']).toContain(actor.role);
          expect(Math.hypot(actor.position.x-delivery.position.x,actor.position.z-delivery.position.z)).toBeLessThan(.66);
        }
      }
      expect({sawCartons,sawPickup,collected:delivery.collected,waiting:delivery.waiting})
        .toEqual({sawCartons:true,sawPickup:true,collected:1,waiting:false});
    } finally { game.dispose(); }
  });
});
