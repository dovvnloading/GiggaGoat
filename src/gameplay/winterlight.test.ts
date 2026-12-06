import { describe, expect, it } from 'vitest';
import {
  isWinterlightActive, readWinterlightSave, WinterlightEvent, WINTERLIGHT_ITEMS, WINTERLIGHT_STATIONS,
  type WinterlightChange, type WinterlightQuestId, type WinterlightStationId,
} from './winterlight';

describe('Winterlight calendar', () => {
  it('includes all of December through January 6 using local calendar dates, with explicit overrides', () => {
    for (const day of [new Date(2026, 11, 1, 0), new Date(2026, 11, 31, 23, 59), new Date(2027, 0, 6, 23, 59)]) {
      expect(isWinterlightActive(day), day.toString()).toBe(true);
      expect(isWinterlightActive(day, 'off')).toBe(false);
    }
    for (const day of [new Date(2026, 10, 30, 23, 59), new Date(2027, 0, 7, 0), new Date(2026, 6, 1)]) {
      expect(isWinterlightActive(day), day.toString()).toBe(false);
      expect(isWinterlightActive(day, 'on')).toBe(true);
    }
    expect(isWinterlightActive(new Date(Number.NaN))).toBe(false);
  });
});

describe('Winterlight content and progression', () => {
  it('has permanent unique item identities, valid destinations, and finds throughout all eight districts', () => {
    expect(new Set(WINTERLIGHT_ITEMS.map(item => item.id)).size).toBe(27);
    expect(new Set(WINTERLIGHT_ITEMS.map(item => item.district)).size).toBe(8);
    expect(WINTERLIGHT_ITEMS.filter(item => item.kind === 'snowball')).toHaveLength(12);
    expect(WINTERLIGHT_ITEMS.filter(item => item.kind === 'ornament')).toHaveLength(9);
    expect(WINTERLIGHT_ITEMS.filter(item => item.kind === 'present')).toHaveLength(6);
    for (const station of WINTERLIGHT_STATIONS) {
      const count = WINTERLIGHT_ITEMS.filter(item => item.destination === station.id).length;
      expect(count, station.id).toBe(station.kind === 'snowman' ? 12 : station.kind === 'decorations' ? 3 : station.kind === 'delivery' ? 2 : 0);
    }
    for (const item of WINTERLIGHT_ITEMS) expect(WINTERLIGHT_STATIONS.some(station => station.id === item.destination)).toBe(true);
  });

  it('requires four unique snowballs per construction stage and tells the player when to return', () => {
    const festival = new WinterlightEvent();
    const snowballs = WINTERLIGHT_ITEMS.filter(item => item.kind === 'snowball');
    expect(festival.interact('snowman')).toBeNull();
    expect(festival.revision).toBe(0);
    for (const item of snowballs.slice(0, 3)) festival.collect(item.id);
    expect(festival.interact('snowman')).toBeNull();
    expect(festival.stationHint('snowman')).toContain('1 more snowball');
    expect(festival.collect(snowballs[0]!.id)).toBeNull();
    festival.collect(snowballs[3]!.id);
    expect(festival.targets()).toEqual([{ kind: 'station', id: 'snowman' }]);
    expect(festival.interact('snowman')).toMatchObject({ kind: 'snowman', reward: 20 });
    expect(festival.snowmanStage).toBe(1);
    expect(festival.interact('snowman')).toBeNull();
    expect(festival.targets()).toHaveLength(8);
    for (const item of snowballs.slice(4, 8)) festival.collect(item.id);
    expect(festival.interact('snowman')).toMatchObject({ reward: 30 });
    expect(festival.snowmanStage).toBe(2);
    for (const item of snowballs.slice(8)) festival.collect(item.id);
    expect(festival.snapshot().quests[0]!.complete).toBe(false);
    expect(festival.interact('snowman')).toMatchObject({ reward: 50, title: 'Meet Sir Snow-a-Lot' });
    expect(festival.snowmanStage).toBe(3);
    expect(festival.hasCompletedStation('snowman')).toBe(true);
    expect(festival.snapshot().quests[0]!.complete).toBe(true);
    expect(festival.selectedQuest).toBe('decorations');
    expect(festival.targets('snowman')).toEqual([]);
    expect(festival.interact('snowman')).toBeNull();
  });

  it('delivers the correct lost decorations and parcels to each town, without consuming another town’s bundle', () => {
    const festival = new WinterlightEvent();
    festival.track('decorations');
    for (const item of WINTERLIGHT_ITEMS.filter(item => item.destination === 'hoofington-lights')) festival.collect(item.id);
    expect(festival.targets()).toEqual([{ kind: 'station', id: 'hoofington-lights' }]);
    expect(festival.interact('downtown-lights')).toBeNull();
    expect(festival.interact('hoofington-lights')).toMatchObject({ reward: 25, kind: 'decorations' });
    expect(festival.snapshot().restoredTowns).toEqual(['hoofington']);
    expect(festival.targets()).toHaveLength(6);
    expect(festival.interact('hoofington-lights')).toBeNull();
    for (const item of WINTERLIGHT_ITEMS.filter(item => item.destination === 'boardwalk-gifts')) festival.collect(item.id);
    expect(festival.interact('hoofington-gifts')).toBeNull();
    expect(festival.interact('boardwalk-gifts')).toMatchObject({ reward: 25, kind: 'delivery' });
    expect(festival.snapshot().deliveredTowns).toEqual(['baa-ardwalk']);
    expect(festival.selectedQuest).toBe('decorations');
    expect(festival.count('present')).toBe(2);
  });

  it('completes the full event once, preserves it across every reload and emits exactly 456 coins', () => {
    let festival = new WinterlightEvent();
    let coins = 0;
    const apply = (result: WinterlightChange | null) => {
      coins += result?.reward ?? 0;
      festival = new WinterlightEvent(JSON.parse(JSON.stringify(festival.toJSON())));
    };
    expect(festival.track('finale')).toBe(false);
    expect(festival.interact('winterlight-tree')).toBeNull();
    for (const item of [...WINTERLIGHT_ITEMS].reverse()) {
      apply(festival.collect(item.id));
      expect(festival.collect(item.id)).toBeNull();
    }
    expect(coins).toBe(81);
    expect(festival.snapshot().quests.every(quest => !quest.complete)).toBe(true);
    expect(festival.interact('winterlight-tree')).toBeNull();
    for (let i = 0; i < 3; i++) apply(festival.interact('snowman'));
    for (const station of WINTERLIGHT_STATIONS.filter(station => station.kind === 'decorations' || station.kind === 'delivery')) {
      apply(festival.interact(station.id));
      expect(festival.interact(station.id)).toBeNull();
    }
    expect(festival.finaleReady).toBe(true);
    expect(festival.selectedQuest).toBe('finale');
    expect(festival.target()).toEqual({ kind: 'station', id: 'winterlight-tree' });
    expect(festival.snapshot().quests[3]!.available).toBe(true);
    apply(festival.interact('winterlight-tree'));
    expect(coins).toBe(456);
    expect(festival.snapshot().quests.every(quest => quest.complete)).toBe(true);
    expect(festival.complete).toBe(true);
    expect(festival.targets()).toEqual([]);
    for (const station of WINTERLIGHT_STATIONS) expect(festival.interact(station.id)).toBeNull();
    for (const item of WINTERLIGHT_ITEMS) expect(festival.collect(item.id)).toBeNull();
  });

  it('makes targets explicit and does not steal a chosen mission when unrelated items are found', () => {
    const festival = new WinterlightEvent();
    expect(festival.track('presents')).toBe(true);
    const revision = festival.revision;
    expect(festival.track('presents')).toBe(true);
    expect(festival.revision).toBe(revision);
    festival.collect(WINTERLIGHT_ITEMS[0]!.id);
    expect(festival.selectedQuest).toBe('presents');
    expect(festival.targets()).toHaveLength(6);
    expect(festival.target('finale')).toBeNull();
    expect(festival.track('made-up' as WinterlightQuestId)).toBe(false);
    expect(festival.collect('made-up')).toBeNull();
    expect(festival.interact('made-up' as WinterlightStationId)).toBeNull();
    expect(festival.targets('made-up' as WinterlightQuestId)).toEqual([]);
  });

  it('restores compatible older saves, filters corrupt data and rejects unearned completion', () => {
    const first = WINTERLIGHT_ITEMS[0]!.id;
    const clean = readWinterlightSave({ collected: [first, first, 'unknown', 4, null], snowmanStage: 900,
      completedStations: ['hoofington-lights', 'winterlight-tree', 'unknown'], selectedQuest: 'finale' });
    expect(clean).toEqual({ version: 1, collected: [first], snowmanStage: 0, completedStations: [], selectedQuest: 'snowman' });
    for (const raw of [undefined, null, false, [], 77, 'saved', { collected: {} }, { version: 999, collected: [first], selectedQuest: 'presents' }]) {
      expect(new WinterlightEvent(raw).toJSON()).toEqual(new WinterlightEvent().toJSON());
    }
    const stageOneIds = WINTERLIGHT_ITEMS.filter(item => item.kind === 'snowball').slice(0, 4).map(item => item.id);
    const repaired = new WinterlightEvent({ collected: stageOneIds, snowmanStage: 3, completedStations: ['snowman', 'winterlight-tree'] });
    expect(repaired.snowmanStage).toBe(1);
    expect(repaired.complete).toBe(false);
    expect(repaired.revision).toBe(0);
    expect(repaired.interact('snowman')).toBeNull();
  });

  it('returns independent snapshots, so menus cannot mutate game progress through saved arrays', () => {
    const festival = new WinterlightEvent();
    festival.collect(WINTERLIGHT_ITEMS[0]!.id);
    const save = festival.toJSON(), snapshot = festival.snapshot();
    save.collected.length = 0;
    snapshot.collectedIds.length = 0;
    snapshot.quests[0]!.complete = true;
    expect(festival.count('snowball')).toBe(1);
    expect(festival.snapshot().quests[0]!.complete).toBe(false);
  });
});
