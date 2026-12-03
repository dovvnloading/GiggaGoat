import { describe, expect, it } from 'vitest';
import { generateIsland } from '../world/island';
import { IslandHappenings, placeIslandHappenings } from './IslandHappenings';
import { LocationFoley } from './LocationFoley';

const island = generateIsland({seed:'billy-isle'});
const shops = new IslandHappenings(placeIslandHappenings(island));
const records = shops.records!.site, bakery = shops.bakery!.site;

describe('island location Foley', () => {
  it('plays a tray with an accepted batch and a lever only when the stylus drops or flips', () => {
    const session = new IslandHappenings(shops.sites);
    const effects: string[] = [];
    session.shopSounds.add(effect => effects.push(effect));
    session.bleat(bakery.position, 0);
    session.bleat(bakery.position, .2);
    session.bleat(records.position, 20);
    for (const time of [20.3,22,24,26]) session.bleat(records.position, time);
    expect(effects).toEqual(['bakery-tray','needle-lever','needle-lever']);
  });

  it('spaces the record-bin takes, yields to playback, and stays quiet outside the shop', () => {
    const field = new LocationFoley(island, shops);
    const at = records.position;
    const sample = (time:number, playing=false, x=at.x) =>
      field.sample(time,'downtown-bleatsville',{ ...at, x },true,false,0,playing);
    const times: number[] = [];
    for (let t=0; t<65; t+=.25) if (sample(t)?.recordedEffect === 'record-sleeves') times.push(t);
    expect(times.length).toBeGreaterThanOrEqual(2);
    expect(times.slice(1).every((t,i)=>t-times[i]! >= 13)).toBe(true);
    for (let t=66;t<98;t++) expect(sample(t, true)).toBeUndefined();
    for (let t=98;t<120;t++) expect(sample(t, false, at.x+80)).toBeUndefined();
  });

  it('respects night, heavier rain, disabled ambience and the source’s physical location', () => {
    const at = island.districtSets!.flatMap(set=>set.pieces).find(p=>p.model==='chickenCoop')!.bottom;
    const sample = (night:boolean, rain:number, enabled:boolean) => {
      const field = new LocationFoley(island, shops);
      return Array.from({length:28},(_,i)=>field.sample(i,'hoofington',at,enabled,night,rain,false))
        .filter(c=>c?.recordedEffect==='hen-cluck');
    };
    expect(sample(false,0,true).length).toBeGreaterThan(0);
    expect(sample(true,0,true)).toHaveLength(0);
    expect(sample(false,.9,true)).toHaveLength(0);
    expect(sample(false,0,false)).toHaveLength(0);
  });
});
