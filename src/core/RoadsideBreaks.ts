import { MathUtils } from 'three';
import { islandDays, type IslandWeather } from '../world/island-weather';
import { roadsideBreakSites } from '../world/roadside-stops';
import type { IslandData, Vec3 } from '../world/types';

export class RoadsideBreaks {
  readonly stops;
  constructor(island: IslandData) {
    this.stops = roadsideBreakSites(island).map(site => ({
      ...site, open: 0, served: false, eatenOn: -Infinity, eatenAt: -Infinity,
    }));
  }

  update(weather: IslandWeather, seaLevel: number): void {
    const day = Math.floor(islandDays(weather.time));
    for (const stop of this.stops) {
      const meadow = stop.id === 'meadow-picnic';
      const start = meadow ? .46 : .255, end = meadow ? .69 : .46;
      const hours = MathUtils.smoothstep(weather.phase, start, start + .008) *
        (1 - MathUtils.smoothstep(weather.phase, end - .008, end));
      const damp = meadow ? Math.max(weather.rain, weather.wet * .72) : weather.rain;
      stop.open = seaLevel >= stop.position.y || weather.snow ? 0 :
        hours * (1 - MathUtils.smoothstep(damp, .12, .48));
      stop.served = stop.open > .96 && stop.eatenOn !== day;
    }
  }

  private near(at: Vec3, radius: number) {
    return this.stops.find(s => Math.abs(at.y - s.position.y) < 1.1 * s.scale &&
      Math.hypot(at.x - s.position.x, at.z - s.position.z) < radius * s.scale);
  }

  eat(at: Vec3, time: number): boolean {
    const stop = this.near(at, 1.65);
    if (!stop?.served) return false;
    stop.eatenOn = Math.floor(islandDays(time));
    stop.eatenAt = time;
    stop.served = false;
    return true;
  }

  message(at: Vec3, time: number) {
    const stop = this.near(at, 3.8);
    if (!stop) return;
    const meadow = stop.id === 'meadow-picnic';
    const title = meadow ? 'Meadow Picnic' : 'Coast Turnout';
    if (time - stop.eatenAt < 3) return { title, task: 'One honey roll, gone.', detail: 'EAP’S BAKERY' };
    if (stop.served) return { title, task: meadow ? 'EAP’s left a roll to share.' : 'A spare roll in the tackle tin.',
      detail: this.near(at, 1.65) ? 'G / X · EAT HONEY ROLL' : 'APPROACH THE HONEY ROLL' };
    return { title, task: stop.open > .96 ? 'Only crumbs left today.' :
      meadow ? 'Picnics on dry afternoons.' : 'The fishers unpack on clear mornings.', detail: '' };
  }
}
