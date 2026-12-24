import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Game } from '../core/Game';
import { NpcCapsules } from '../core/NpcCapsules';
import { guestPhase, islandGuests, stroll } from '../world/island-guests';
import { CHATTY, chat } from './chatter';
import { CAR_IDS, JOB_TOTAL, MISSIONS, TRAIL_IDS, YARD_IDS, missionFor, type GiverId } from './catalogue';
import { Missions, type MissionSave } from './Missions';
import { Springboard } from './Springboard';

let game: Game;
beforeAll(async () => { game = await Game.create(); }, 60_000);
afterAll(() => game.dispose());

const start = (giver: GiverId): Missions => { game.missions.abandon(); game.missions.accept(game.missions.job(missionFor(giver)!)); return game.missions; };

describe('the job list', () => {
  it('gives every person one job and every prize one owner', () => {
    expect(JOB_TOTAL).toBe(36);
    expect(new Set(MISSIONS.map(m => m.giver)).size).toBe(MISSIONS.length);
    const prizes = MISSIONS.map(m => `${m.reward.kind}:${'id' in m.reward ? m.reward.id : ''}`);
    expect(new Set(prizes).size).toBe(prizes.length);
  });
  it('can hand out every car, and only real trails and garden pieces', () => {
    const ids = (kind: string): string[] => MISSIONS.flatMap(m => m.reward.kind === kind && 'id' in m.reward ? [m.reward.id] : []);
    expect(ids('car').sort()).toEqual([...CAR_IDS].sort());
    for (const id of ids('trail')) expect(TRAIL_IDS).toContain(id);
    for (const id of ids('yard')) expect(YARD_IDS).toContain(id);
  });
  it('gives people something different to say on the next visit', () => {
    for (const giver of CHATTY) expect(chat(giver, 0, ''), giver).not.toBe(chat(giver, 1, ''));
  });
});

describe('where things are put', () => {
  it('lays every job out on the ground, not on the heads of the people standing there', () => {
    // Islanders are only solid once the game is on screen, so they are made solid by hand here.
    const { missions, physics } = game, people = new NpcCapsules(physics), flat = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
    for (const { giver } of MISSIONS) { const at = missions.where(giver); if (at && giver !== 'king-clawd') people.sync(giver, at, 1.7, .4); }
    for (const member of game.crew.members) member.ready = true;
    try {
      for (const mission of MISSIONS) {
        // The crew turn solid when the player comes near.
        const near = missions.where(mission.giver);
        if (near) { game.teleport({ x: near.x + 5, y: near.y + .5, z: near.z }); for (let i = 0; i < 4; i++) game.advance(1 / 60, { cameraYaw: 0 }); }
        const { kind } = mission.steps[0]!, at = missions.where(mission.giver);
        if (!at || kind === 'home' || kind === 'drive' || kind === 'deliver') continue;
        const { step, ground } = start(mission.giver) as unknown as { step: NonNullable<Missions['step']>; ground: { surface(x: number, z: number, from: number): number | undefined } };
        for (const { position: p } of step.gates.length ? step.gates : step.things) {
          expect(Math.abs((ground.surface(p.x, p.z, p.y) ?? Infinity) - p.y), mission.giver + ' leaves something in the air').toBeLessThan(.2);
          expect(flat(p, at), mission.giver + ' has something at their feet').toBeGreaterThan(2);
        }
      }
    } finally { people.dispose(); missions.abandon(); }
  });
});

describe('people who stroll about', () => {
  it('knows where they are, so the mark and the chat are never beside an empty spot', () => {
    const { missions, physics } = game, cast = islandGuests(game.island);
    for (const id of ['trail-scout', 'boardwalk-skater', 'seafront-jogger'] as const) {
      const i = cast.findIndex(guest => guest.id === id), guest = cast[i]!, end = guest.walkTo!, home = missions.where(id)!;
      const along = Array.from({ length: 120 }, (_, t) => stroll(guest, guestPhase(i), t / 2)!.along);
      expect(Math.min(...along), id).toBeLessThan(.01);
      expect(Math.max(...along), id).toBeGreaterThan(.99);
      const at = missions.whereabouts(id)!, now = stroll(guest, guestPhase(i), physics.time)!.along;
      expect(at.x).toBeCloseTo(home.x + (end.x - home.x) * now, 5);
      expect(at.z).toBeCloseTo(home.z + (end.z - home.z) * now, 5);
      expect(missions.speaker(id)!.position).toEqual(at);
    }
    expect(missions.whereabouts('gingham-mouse')).toEqual(missions.where('gingham-mouse'));
  });
});

describe('the objective card', () => {
  it('keeps the job beside a parked sleigh', () => {
    const { missions, season, winterlight } = game, { active } = winterlight;
    missions.abandon();
    game.season = 'winter'; winterlight.active = true;
    try {
      game.teleport(game.sleigh.landing, .78);
      // It can take a moment to get up after landing.
      for (let i = 0; i < 240 && (i < 30 || game.goat.isRagdoll); i++) game.advance(1 / 60, { cameraYaw: 0 });
      expect(game.happeningMessage?.source).toBe('winterlight');
      start('trail-scout');
      expect(game.happeningMessage?.source).toBe('mission');
    } finally { missions.abandon(); game.season = season; winterlight.active = active; }
  });
});

describe('the Big Rhino', () => {
  it('is on the map and can be pointed at until his rescue is paid', () => {
    const { missions, directions, toys } = game, marked = (): boolean => missions.pins.some(pin => pin.name === 'The Big Rhino'), feet = missions.where('marnie')!;
    missions.abandon();
    expect(marked()).toBe(true);
    missions.tracked = 'port-foreman';
    expect(missions.target(feet)).toEqual(missions.where('port-foreman'));
    expect(directions.hint(feet, 0)).toContain('The Big Rhino');
    toys.unlocked.add('foam');
    expect(marked()).toBe(false);
    expect(missions.target(feet)).toBeUndefined();
    expect(missions.tracked).toBeUndefined();
    toys.unlocked.delete('foam');
  });
});

describe('doing a job', () => {
  it('lets a dancer be spoken to again after wandering off, until the next right move', () => {
    const missions = start('boardwalk-listener'), stage = missions.where('boardwalk-listener')!, away = { ...stage, x: stage.x + 12 * missions.scale };
    expect(missions.step?.objective.kind).toBe('dance');
    missions.tick(stage, 1 / 60, true);
    expect(missions.strayed).toBe(false);
    missions.tick(away, 1 / 60, true);
    expect(missions.strayed).toBe(true);
    missions.noteJump();
    expect(missions.strayed).toBe(false);
    missions.abandon();
  });
  it('puts up a bouncy awning for the people who want to see somebody stay in the air', () => {
    for (const giver of ['skyler', 'harbor-pilot'] as const) {
      const missions = start(giver), { goat, physics } = game, step = missions.step!, bed = missions.spring!, k = missions.scale;
      expect(step.objective.kind).toBe('airtime');
      expect(missions.target(bed.position)).toEqual(bed.position);
      game.teleport({ x: bed.position.x, y: bed.position.y + (Springboard.BED + 1.3) * k, z: bed.position.z });
      const from = physics.time;
      // No jetpack and no keys but steering back to the middle: the awning alone has to be enough.
      while (step.done < 1 && physics.time - from < 25) {
        const at = goat.torso.translation(), dx = bed.position.x - at.x, dz = bed.position.z - at.z;
        game.step(Math.hypot(dx, dz) > .3 * k ? { cameraYaw: Math.atan2(dx, -dz), moveZ: 1 } : { cameraYaw: 0 });
      }
      expect(step.done, giver).toBe(1);
      missions.abandon();
      expect(missions.spring).toBeUndefined();
    }
  }, 60_000);
  it('serves everyone once, even when somebody leaves halfway round', () => {
    const missions = start('courier-tabby'), step = missions.step!, objective = step.objective, real = missions.where.bind(missions);
    if (objective.kind !== 'deliver') throw new Error('expected a delivery');
    const [first, second, third] = objective.to, away = new Set<GiverId>();
    missions.where = id => away.has(id) ? undefined : real(id);
    try {
      expect(missions.recipient()).toBe(first);
      step.served = [first!]; step.done = 1;
      away.add(first!);
      expect(missions.recipient()).toBe(second);
      away.add(second!); away.delete(first!);
      expect(missions.recipient()).toBe(third);
    } finally { missions.where = real; missions.abandon(); }
  });
  it('remembers that only the prize is left to collect', () => {
    const giver = MISSIONS.find(m => !m.payOnSpot && m.giver !== 'king-clawd')!.giver, step = missionFor(giver)!.steps.length - 1;
    const missions = new Missions(game, { done: [], active: { giver, step, ready: true } });
    expect(missions.ready).toBe(true);
    expect(missions.snapshot().active).toEqual({ giver, step, ready: true });
    expect(missions.claim()?.giver).toBe(giver);
  });
  it('lets the local who gave an odd job be spoken to again', () => {
    const { missions } = game, local = missions.helpWanted[0]!;
    missions.abandon();
    missions.accept(missions.oddJob(local.resident!));
    expect(missions.helpWanted.some(p => p.resident === missions.active!.resident)).toBe(true);
    missions.abandon();
  });
  it('only suggests the first job when nothing else is going on, and follows whoever was picked last', () => {
    const { missions, keepsakes } = game;
    missions.abandon();
    keepsakes.tracked = undefined;
    missions.tracked = 'marnie'; missions.suggested = true;
    expect(missions.message(game.goat.torso.translation())).toBeUndefined();
    expect(missions.invitation()?.title).toBe(missionFor('marnie')!.name);
    keepsakes.trackCostume('land-shark');
    expect(game.happeningMessage?.source).toBe('costume');
    keepsakes.tracked = undefined;
    missions.suggested = false;
    expect(game.happeningMessage?.title).toBe(missionFor('marnie')!.name);
    missions.tracked = undefined;
  });
  it('keeps finished jobs, cars and the house through a save', () => {
    const done = MISSIONS.slice(0, 14).map(m => m.giver), first = new Missions(game, { done });
    const again = new Missions(game, structuredClone(first.snapshot()));
    expect([...again.done].sort()).toEqual([...first.done].sort());
    expect(again.cars).toEqual(first.cars);
    expect(again.level).toBe(first.level);
  });
  it('starts afresh from an empty or unknown save', () => {
    expect(new Missions(game, undefined).done.size).toBe(0);
    expect(new Missions(game, { done: ['nobody'] } as unknown as MissionSave).done.size).toBe(0);
  });
});
