import { describe, expect, it } from 'vitest';
import { PARCELS, SNOW_PALS, isExtraordinary } from '../gameplay/snow-pals';
import { WinterlightEvent } from '../gameplay/winterlight';
import { WONDER_IDS } from '../gameplay/winterlight-wonders';
import { GOAT_SIZES } from '../physics/GoatRagdoll';
import { generateIsland } from '../world/island';
import { terrainFaceHeight } from '../world/terrain';
import { POI_IDS, type IslandData } from '../world/types';
import { placeWinterlightSites, winterlightGround } from '../world/winterlight-layout';
import { placeWonderSites } from '../world/wonder-layout';
import { placeSnowParcels } from '../world/snow-parcels';
import { WinterlightFestival } from './WinterlightFestival';
import { gigBoardPosition } from '../world/gig-board-sites';
import { placeIslandHappenings } from './IslandHappenings';
import { placeTownSecrets } from './TownSites';
import { prizeSites } from './PrizeSites';
import { IslandTravel } from './IslandTravel';
import { placePlaygrounds } from './FreeRoamPlaygrounds';
import { SnowParcelVisuals } from './SnowParcelVisuals';

describe('One-time Christmas presents', () => {
  it('keeps quests clear and lets every goat size open all 50 presents once on island terrain', () => {
    const island = generateIsland();
    const boards = island.pois.map(p => gigBoardPosition(island, p));
    const shops = placeIslandHappenings(island, boards), counters = shops.map(p => p.position);
    const prizes = prizeSites(island, shops, boards.map(position => ({ position }))).map(p => p.at);
    const secrets = placeTownSecrets(island, shops, [...boards, ...counters, ...prizes]);
    const craft = Object.values(new IslandTravel(island).craft).flatMap(c => [c.home,c.stop]);
    const games = placePlaygrounds(island, [...boards,...counters,...island.spawns.map(s => s.position),...craft]);
    const excluded = [...counters, ...secrets.map(s => s.at), ...prizes, ...craft,
      ...games.flatMap(p => [p.position,...p.gates,...p.targets])];
    const festival = placeWinterlightSites(island, excluded), wonders = placeWonderSites(island, festival, excluded);
    const sites = placeSnowParcels(island, festival, wonders, excluded);
    expect(wonders.sites.map(s => s.id)).toEqual(WONDER_IDS);
    expect(sites.map(p => p.id)).toEqual(PARCELS.map(p => p.id));
    expect(new Set(sites.map(p => p.district))).toEqual(new Set(POI_IDS));
    for (const site of sites) {
      expect(winterlightGround(island, site.position, 1.65), site.id).toBe(site.position.y);
      const distance = (other: typeof site.position) => Math.hypot(other.x - site.position.x, other.z - site.position.z);
      expect(sites.every(p => p === site || distance(p.position) >= 4)).toBe(true);
      expect(festival.items.every(p => distance(p.position) >= 5)).toBe(true);
      expect(excluded.every(p => distance(p) >= 4)).toBe(true);
      expect(wonders.sites.every(p => distance(p.position) >= p.radius + 2)).toBe(true);
    }
    class IslandBoxes extends WinterlightFestival {
      override get parcelSites() { return sites; }
    }
    for (const size of GOAT_SIZES) {
      const coins: number[] = [], opened: string[] = [];
      const boxes = new IslandBoxes(island, undefined, n => coins.push(n));
      boxes.active = true;
      boxes.parcelListeners.add(cue => opened.push(cue.site.id));
      for (const [i, site] of sites.entries()) {
        const x = site.position.x, z = site.position.z + 1.55;
        const feet = { x, z, y: terrainFaceHeight(island, x, z) };
        expect(boxes.headbutt(feet, { x: 0, z: -1 }, size, 1.95 * size, i, () => true), site.id).toBe(true);
        expect(opened[i]).toBe(site.id);
      }
      expect(coins).toHaveLength(40);
      const restored = new WinterlightEvent(boxes.event.toJSON());
      expect(new Set(restored.snapshot().parcels!.pals)).toEqual(new Set(Object.keys(SNOW_PALS)));
      for (const site of sites) expect(restored.openParcel(site.id)).toBeUndefined();
    }
  });
  it('retires the opened mesh across seasonal switches and keeps the chosen pal after loading', () => {
    const parcel = PARCELS.find(p => p.odds)!;
    class Fixture extends WinterlightFestival {
      override get parcelSites() { return [{ ...parcel, yaw: 0, position: { x: 0, y: 0, z: -2 } }]; }
    }
    const fresh = (save?: unknown) => new Fixture({ size: 600 } as IslandData, save, () => { throw Error('Unexpected coin payout'); });
    const festival = fresh(), pos = { x: 0, y: 0, z: 0 };
    const name = 'hidden-present-' + parcel.id;
    festival.active = true;
    const visuals = new SnowParcelVisuals(festival, 1);
    visuals.update(0,pos,pos,0,1,true,true,false);
    expect(visuals.root.getObjectByName(name)?.visible).toBe(true);
    festival.headbutt(pos, { x: 0, z: -1 }, 1, 2, 0, () => true);
    visuals.update(.44,pos,pos,0,1,true,true,false);
    expect(visuals.root.getObjectByName(name)?.children[0]?.scale.x).toBe(0);
    visuals.update(3,pos,pos,0,1,false,true,false);
    visuals.update(4,pos,pos,0,1,true,true,false);
    expect(visuals.root.getObjectByName(name)).toBeUndefined();
    visuals.dispose();
    expect(festival.parcelListeners.size).toBe(0);
    const restored = new SnowParcelVisuals(fresh(festival.event.toJSON()), 1);
    restored.update(0,pos,pos,0,1,true,true,true);
    expect(restored.root.getObjectByName(name)).toBeUndefined();
    restored.update(1,pos,pos,0,1,false,true,true);
    expect(restored.root.getObjectByName('snow-pal-' + festival.event.equippedPal)?.visible).toBe(true);
    restored.dispose();
  });
  it('gives each embroidered parcel a different roll and always awards all ten unique pals, even across reloads', () => {
    const specials = PARCELS.filter(p => p.odds);
    expect(PARCELS).toHaveLength(50);
    expect(specials).toHaveLength(10);
    expect(new Set(specials.map(p => p.odds)).size).toBe(10);
    for (const p of specials) {
      for (const rare of [true, false]) {
        const drop = new WinterlightEvent().openParcel(p.id, () => p.odds + (rare ? -.001 : .001));
        expect(isExtraordinary(drop!.pal!)).toBe(rare);
      }
    }
    for (const chance of [0, .999]) {
      let state = new WinterlightEvent();
      for (const p of PARCELS) {
        const prize = state.openParcel(p.id, () => chance)!;
        if (p.odds) expect(state.equippedPal).toBe(prize.pal);
        else expect(prize.coins).toBeGreaterThan(0);
        state = new WinterlightEvent(JSON.parse(JSON.stringify(state)));
        expect(state.openParcel(p.id)).toBeUndefined();
      }
      const pals = state.snapshot().parcels!.pals;
      expect(new Set(pals)).toEqual(new Set(Object.keys(SNOW_PALS)));
      expect(pals.filter(isExtraordinary)).toHaveLength(2);
      expect(state.equipPal(undefined)).toBe(true);
      expect(new WinterlightEvent(state.toJSON()).equippedPal).toBeUndefined();
      expect(state.equipPal('sol')).toBe(true);
      expect(new WinterlightEvent(state.toJSON()).equippedPal).toBe('sol');
      expect(state.collectedIds.size).toBe(0);
    }
  });
  it('only pays for a clear forward headbutt, once, even after toggling the festival', () => {
    const parcel = PARCELS.find(p => !p.odds)!;
    class Fixture extends WinterlightFestival {
      override get parcelSites() { return [{ ...parcel, yaw: 0, position: { x: 0, y: 0, z: -2 } }]; }
    }
    const credits: number[] = [];
    const festival = new Fixture({ size: 600 } as IslandData, undefined, n => credits.push(n));
    const strike = (z = -1, visible = true, y = 0, x = 0) =>
      festival.headbutt({ x, y, z: 0 }, { x: 0, z }, 1, 1.95, 0, () => visible);
    expect(strike()).toBe(false);
    festival.active = true;
    expect(strike(1)).toBe(false);
    expect(strike(-1, false)).toBe(false);
    expect(strike(-1, true, 4)).toBe(false);
    expect(strike(-1, true, 0, 2)).toBe(false);
    expect(festival.event.equipPal('sol')).toBe(false);
    expect(strike()).toBe(true);
    festival.active = false; festival.active = true;
    expect(strike()).toBe(false);
    expect(credits).toHaveLength(1);
    expect(festival.snapshot.parcels!.opened).toEqual([parcel.id]);
  });
});
