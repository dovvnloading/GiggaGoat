import { describe, expect, it } from 'vitest';
import type { Game } from '../core/Game';
import { marksFor } from './MapMarks';

const at = (x: number, z: number) => ({ x, y: 0, z });
const spot = (p: { x: number; z: number }) => ({ x: 140 + p.x, y: 140 + p.z });
const thing = (x: number, z: number, state = 'idle') => ({ position: at(x, z), state });
const game = (missions: object, helping = false): Game => ({
  home: { position: at(-40, -40) }, directions: { helping },
  missions: { scale: 1, pins: [], target: () => undefined, ...missions },
}) as unknown as Game;
const kinds = (g: Game) => marksFor(g, at(0, 0), spot).map(m => m.kind);

describe('mission map marks', () => {
  it('shows who has work, but only the ones on this part of the map', () => {
    expect(kinds(game({ pins: [{ position: at(30, 0), kind: 'offer' }, { position: at(400, 0), kind: 'offer' }] }))).toEqual(['home', 'offer']);
  });
  it('points at a target past the rim and rings one that already has a mark', () => {
    const far = marksFor(game({ target: () => at(500, 0) }), at(0, 0), spot).at(-1)!;
    expect(far).toMatchObject({ kind: 'rim', x: 246, y: 140 });
    expect(far.turn).toBeCloseTo(90);
    expect(kinds(game({ pins: [{ position: at(30, 0), kind: 'offer' }], target: () => at(30, 0) })).at(-1)).toBe('ring');
  });
  it('keeps far items back until the player asks for help', () => {
    const missions = { active: {}, step: { gates: [], things: [thing(10, 0), thing(80, 0), thing(5, 5, 'done')], done: 0 } };
    expect(kinds(game(missions)).filter(k => k === 'item')).toHaveLength(1);
    expect(kinds(game(missions, true)).filter(k => k === 'item')).toHaveLength(2);
  });
  it('marks the next gate over the one after it', () => {
    const step = { gates: [at(0, 10), at(0, 20), at(0, 30), at(0, 40)].map(position => ({ position })), things: [], done: 1 };
    expect(kinds(game({ active: {}, step }))).toEqual(['home', 'after', 'gate']);
  });
});
