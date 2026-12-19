import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOUND_IDS } from '../audio';
import { CRITTERS, CRITTER_ORDER, JAMBOREE_GAMES, JamboreeLedger, SWEETS, SWEET_KINDS, type Critter, type JamboreeGameId } from '../gameplay/jamboree';
import type { GameCueType } from '../gameplay/jamboree-games';
import { critterPortrait, critterShadow, gameIcon, jamboreeEmblem, sweetIcon } from './jamboree-art';
import { jamboreeSounds } from './jamboree-audio';
import { JamboreePages, jamboreeHeadline } from './jamboree-ui';
import type { JamboreeCueType, JamboreeView } from './WinterlightJamboree';

const CUE_TYPES = ['open', 'sweet', 'stocking', 'set', 'shower', 'shower-catch', 'conga', 'conga-boop', 'conga-clear', 'cane-sprout',
  'cane-shake', 'critter', 'game', 'round', 'stamp', 'gold', 'champion', 'host'] as const satisfies readonly JamboreeCueType[];
const GAME_CUES = ['start', 'roll', 'pin', 'strike', 'gutter', 'pop', 'boop', 'duck', 'hop', 'bonk', 'turn', 'bop', 'burst', 'gobble',
  'dot', 'doodle', 'finish'] as const satisfies readonly GameCueType[];
// Compile-time guards: a new cue must be added to these lists, and so to the checks below.
const everyCue: Exclude<JamboreeCueType, (typeof CUE_TYPES)[number]> extends never ? true : false = true;
const everyGameCue: Exclude<GameCueType, (typeof GAME_CUES)[number]> extends never ? true : false = true;

const COUNTS = { candy: 48, cane: 16, stocking: 16 };
const view = (ledger: JamboreeLedger, extra: Partial<JamboreeView> = {}): JamboreeView => ({ ...ledger.snapshot(COUNTS), open: true,
  crittersAwake: true, pals: 10, palsNeeded: 10, placed: JAMBOREE_GAMES.map(game => game.id), ...extra });
const count = (html: string, needle: string): number => html.split(needle).length - 1;
const press = (data: Record<string, string>): HTMLElement => ({ dataset: data }) as unknown as HTMLElement;

describe('Jamboree sound design', () => {
  it('voices every moment with sounds the synth knows, in tune and at a sensible level', () => {
    expect(everyCue && everyGameCue).toBe(true);
    const position = { x: 4, y: 5, z: 6 };
    for (const type of CUE_TYPES) for (const cue of type === 'game' ? GAME_CUES : [undefined]) {
      for (const note of [undefined, 0, 1, 2, 3, 7, 20, 31]) for (const kind of [undefined, ...SWEET_KINDS]) {
        const sounds = jamboreeSounds({ type, position, time: 9, cue, note, kind, critter: 'plum', game: 'cookie-bowl' });
        const label = `${type}:${cue}:${note}:${kind}`;
        // A finished round is voiced by its 'round' cue, not twice.
        if (cue === 'finish') expect(sounds, label).toEqual([]);
        else expect(sounds.length, label).toBeGreaterThan(0);
        for (const sound of sounds) {
          expect(SOUND_IDS, label).toContain(sound.sound);
          expect(sound.position, label).toBe(position);
          expect(sound.size, label).toBe(1);
          expect(sound.intensity, label).toBeGreaterThan(0);
          expect(sound.intensity, label).toBeLessThanOrEqual(1);
          expect(Number.isFinite(sound.delay ?? 0) && (sound.delay ?? 0) >= 0 && (sound.delay ?? 0) < 2, label).toBe(true);
          expect(Number.isFinite(sound.combo ?? 0) && (sound.combo ?? 0) >= 0, label).toBe(true);
        }
      }
    }
  });

  it('climbs the scale as a tally grows', () => {
    const position = { x: 0, y: 0, z: 0 };
    const pitch = (note: number): number => jamboreeSounds({ type: 'game', game: 'jingle-jump', cue: 'hop', position, time: 0, note })[0]!.combo!;
    expect(pitch(2)).toBeGreaterThan(pitch(1));
    expect(pitch(5)).toBeGreaterThan(pitch(4));
    const shakes = [1, 2, 3].map(note => jamboreeSounds({ type: 'cane-shake', position, time: 0, note, critter: 'comet' }).at(-1)!.combo!);
    expect(shakes).toEqual([0, 4, 7]);
  });
});

describe('Jamboree sticker art', () => {
  const stickers: Array<[string, string]> = [
    ...CRITTER_ORDER.map((id): [string, string] => ['critter ' + id, critterPortrait(id)]),
    ...JAMBOREE_GAMES.map((game): [string, string] => ['game ' + game.id, gameIcon(game.id)]),
    ...SWEET_KINDS.map((kind): [string, string] => ['sweet ' + kind, sweetIcon(kind)]),
    ['emblem', jamboreeEmblem()], ['shadow', critterShadow()],
  ];

  it('draws a well-formed sticker for every critter, game and sweet', () => {
    for (const [name, svg] of stickers) {
      expect(svg.startsWith('<svg'), name).toBe(true);
      expect(svg.trimEnd().endsWith('</svg>'), name).toBe(true);
      expect(count(svg, '<svg'), name).toBe(1);
      expect(svg, name).toContain('viewBox="0 0 96 96"');
      expect(svg, name).toContain('winter-icon jam-art');
      expect(svg, name).toContain('aria-hidden="true"');
      expect(/NaN|undefined|null|Infinity/.test(svg), name).toBe(false);
      // Every shape is closed, so one sticker can never swallow the markup after it.
      for (const tag of ['g', 'defs', 'clipPath', 'linearGradient', 'radialGradient']) {
        expect(count(svg, `<${tag}>`) + count(svg, `<${tag} `), `${name} <${tag}>`).toBe(count(svg, `</${tag}>`));
      }
      expect(/<(path|circle|ellipse|rect|polygon|line)\b[^>]*[^/]>/.test(svg), name + ' unclosed shape').toBe(false);
    }
  });

  it('gives each one its own picture', () => {
    expect(new Set(stickers.map(([, svg]) => svg)).size).toBe(stickers.length);
    for (const [name, svg] of stickers) expect(svg.length, name).toBeGreaterThan(300);
  });
});

describe('Jamboree journal pages', () => {
  it('styles every class its pages use', () => {
    const css = readFileSync(new URL('./jamboree-ui.css', import.meta.url), 'utf8');
    const pages = new JamboreePages(), ledger = new JamboreeLedger();
    ledger.open(); ledger.adopt('gumdrop'); ledger.finish('cookie-bowl', 10); ledger.finish('jingle-jump', 9);
    const state = view(ledger, { cane: { critter: 'plum', district: 'Downtown Bleatsville' } });
    const used = new Set<string>();
    for (const tab of ['games', 'sweets', 'critters'] as const) {
      pages.tab = tab;
      // The stickers bring their own classes; only the page's own markup is checked.
      const html = pages.render(state, true).replace(/<svg[\s\S]*?<\/svg>/g, '');
      for (const [, list] of html.matchAll(/class="([^"]+)"/g)) for (const name of list!.split(/\s+/)) if (name.startsWith('jam-')) used.add(name);
    }
    expect(used.size).toBeGreaterThan(10);
    for (const name of used) expect(css, name).toContain('.' + name);
    // The journal's own link to these pages, and the new-critter banner art.
    expect(css).toContain('.jam-link');
    expect(css).toContain('.wl-welcome .winter-icon');
  });

  it('opens a fresh journal on the page with the most to do', () => {
    const pages = new JamboreePages(), ledger = new JamboreeLedger();
    pages.reset(undefined, false);
    expect(pages).toMatchObject({ showing: false, tab: 'sweets', game: 'cookie-bowl' });
    pages.reset(view(ledger, { open: false }), true);
    expect(pages).toMatchObject({ showing: false, tab: 'sweets' });
    pages.reset(view(ledger), false);
    expect(pages).toMatchObject({ showing: false, tab: 'games' });
    ledger.finish('cookie-bowl', 9);
    pages.reset(view(ledger, { cane: { critter: 'gumdrop', district: 'Hoofington' } }), true);
    expect(pages).toMatchObject({ showing: true, tab: 'critters', game: 'peekaboo-presents' });
    const key = pages.key();
    pages.tab = 'games';
    expect(pages.key()).not.toBe(key);
  });

  it('keeps the games shut until the Snowgoat is built, then offers the way to each one', () => {
    const pages = new JamboreePages(), ledger = new JamboreeLedger();
    const locked = pages.render(view(ledger, { open: false, crittersAwake: false, pals: 3 }), true);
    expect(locked).toContain('Finish building the Great Snowgoat and the Jamboree begins!');
    expect(locked).toContain('data-jam-action="guide" data-wl-focus="jam-guide" disabled');
    expect(count(locked, 'data-jam-game="')).toBe(JAMBOREE_GAMES.length);
    expect(count(locked, 'data-jam-tab="')).toBe(3);
    expect(count(locked, 'aria-pressed="true"')).toBe(2);
    expect(locked).toContain('data-jam-action="back"');
    expect(locked).toContain('data-wl-action="close"');

    ledger.open(); ledger.finish('cookie-bowl', 10); ledger.finish('peekaboo-presents', 12); ledger.finish('jingle-jump', 3);
    for (const game of JAMBOREE_GAMES) {
      pages.game = game.id;
      const html = pages.render(view(ledger), true);
      expect(html, game.id).toContain(`<h3>${game.title}</h3>`);
      expect(html, game.id).toContain('Show me the way!');
      expect(html, game.id).toContain('2 of 5 stamps');
      expect(count(html, 'aria-label="Gold star"'), game.id).toBe(1);
      expect(count(html, 'aria-label="Stamp"'), game.id).toBe(1);
    }
    pages.game = 'jingle-jump';
    const played = pages.render(view(ledger), true);
    expect(played).toContain('Your best: 3 hops');
    expect(played).toContain('Stamp at 8 hops');
    pages.game = 'peekaboo-presents';
    expect(pages.render(view(ledger), true)).toContain('Gold star at 18 boops');
    pages.game = 'cookie-bowl';
    expect(pages.render(view(ledger), true)).toContain('Gold star won!');
    // A game with no room on this island, or a festival that is switched off, cannot be pinned.
    expect(pages.render(view(ledger, { placed: [] }), true)).toContain('This game is resting today.');
    const off = pages.render(view(ledger), false);
    expect(off).toContain('Turn on the festival to play in the snow!');
    expect(off).not.toContain('Show me the way!');
  });

  it('counts the sweets, and says so when every last one is found', () => {
    const pages = new JamboreePages(), ledger = new JamboreeLedger();
    pages.tab = 'sweets';
    const canes = SWEETS.filter(sweet => sweet.kind === 'cane').map(sweet => sweet.id);
    for (const id of canes.slice(0, 4)) ledger.collectSweet(id, canes);
    const some = pages.render(view(ledger), true);
    expect(some).toContain('Sweets are hiding all over Billy Isle!');
    expect(some).toContain('4 <small>of 16</small>');
    expect(some).toContain('width:25%');
    expect(count(some, 'class="jam-sweet"')).toBe(3);
    expect(count(some, 'data-complete="true"')).toBe(0);
    for (const sweet of SWEETS) ledger.collectSweet(sweet.id, SWEETS.filter(other => other.kind === sweet.kind).map(other => other.id));
    const all = pages.render(view(ledger), true);
    expect(all).toContain('You found every last sweet!');
    expect(count(all, 'data-complete="true"')).toBe(3);
    expect(count(all, 'All found! Bonus coins paid.')).toBe(3);
  });

  it('keeps unmet critters a secret, points at the cane that is out, and shows who is following', () => {
    const pages = new JamboreePages(), ledger = new JamboreeLedger();
    pages.tab = 'critters';
    const asleep = pages.render(view(ledger, { crittersAwake: false, pals: 3 }), true);
    expect(asleep).toContain('Unwrap every Snow Pal to wake the Cane Critters! (3 of 10)');
    expect(count(asleep, 'class="jam-unmet" disabled')).toBe(CRITTER_ORDER.length);
    expect(asleep).not.toContain('data-jam-critter=');
    expect(asleep).not.toContain('data-jam-action="solo"');
    for (const id of CRITTER_ORDER) expect(asleep, id).not.toContain(`<b>${CRITTERS[id].name}</b>`);
    expect(pages.render(view(ledger), true)).toContain('A giant candy cane is about to sprout');

    ledger.adopt('gumdrop'); ledger.adopt('plum');
    const out = pages.render(view(ledger, { cane: { critter: 'toffee', district: 'Whispering Pines' } }), true);
    expect(out).toContain('A Toffee Cane has sprouted in Whispering Pines!');
    expect(out).toContain('Shake the Toffee Cane!');
    expect(out).toContain('data-jam-action="cane"');
    expect(count(out, 'data-jam-critter="')).toBe(2);
    expect(out).toContain('data-jam-critter="plum" data-wl-focus="jam-critter-plum" aria-pressed="true"');
    expect(out).toContain('data-jam-action="solo"');
    expect(pages.render(view(ledger, { cane: { critter: 'toffee', district: 'Whispering Pines' } }), false)).not.toContain('data-jam-action="cane"');
    expect(pages.render(view(ledger), true)).toContain('Another candy cane is growing somewhere');

    for (const id of CRITTER_ORDER) ledger.adopt(id);
    expect(pages.render(view(ledger), true)).toContain('Comet is following you!');
    ledger.equip();
    const solo = pages.render(view(ledger), true);
    expect(solo).toContain('Pick a friend to come along!');
    expect(solo).not.toContain('data-jam-action="solo"');
    expect(count(solo, 'class="jam-unmet"')).toBe(0);
  });

  it('turns clicks into page turns, map pins and a change of company', () => {
    const pages = new JamboreePages(), ledger = new JamboreeLedger();
    ledger.open(); ledger.adopt('gumdrop'); ledger.adopt('plum');
    const state = view(ledger), guides: Array<JamboreeGameId | 'cane'> = [], picks: Array<Critter | undefined> = [];
    const callbacks = { onJamboreeGuide: (target: JamboreeGameId | 'cane') => { guides.push(target); },
      onPickCritter: (critter?: Critter) => { picks.push(critter); } };
    pages.showing = true;
    // Somebody else's button is left for the journal to handle.
    expect(pages.click(press({ wlAction: 'close' }), state, callbacks)).toBeUndefined();
    expect(pages.click(press({ jamTab: 'sweets' }), undefined, callbacks)).toBe('stay');
    expect(pages.click(press({ jamTab: 'sweets' }), state, callbacks)).toBe('render');
    expect(pages.tab).toBe('sweets');
    expect(pages.click(press({ jamGame: 'sky-doodle' }), state, callbacks)).toBe('render');
    expect(pages.game).toBe('sky-doodle');
    expect(pages.click(press({ jamAction: 'guide' }), state, callbacks)).toBe('close');
    expect(pages.click(press({ jamAction: 'cane' }), state, callbacks)).toBe('close');
    expect(guides).toEqual(['sky-doodle', 'cane']);
    // Picking the friend who is already following sends them home; an unmet critter cannot be picked.
    expect(pages.click(press({ jamCritter: 'gumdrop' }), state, callbacks)).toBe('stay');
    expect(pages.click(press({ jamCritter: 'plum' }), state, callbacks)).toBe('stay');
    expect(pages.click(press({ jamCritter: 'comet' }), state, callbacks)).toBe('stay');
    expect(pages.click(press({ jamAction: 'solo' }), state, callbacks)).toBe('stay');
    expect(picks).toEqual(['gumdrop', undefined, undefined]);
    expect(pages.click(press({ jamAction: 'back' }), state, callbacks)).toBe('render');
    expect(pages.showing).toBe(false);
    expect(pages.click(press({ jamAction: 'guide' }), state, {})).toBe('close');
  });

  it('writes a tracker line for whatever comes next', () => {
    const ledger = new JamboreeLedger();
    ledger.open();
    expect(jamboreeHeadline(view(ledger, { cane: { critter: 'bubbles', district: 'Baa-ardwalk' } })).objective)
      .toBe('A Bubblegum Cane has sprouted in Baa-ardwalk! Go and shake it!');
    expect(jamboreeHeadline(view(ledger)).objective).toBe('Have you tried Cookie Bowl? Press N to find it!');
    for (const game of JAMBOREE_GAMES) ledger.finish(game.id, game.goal);
    expect(jamboreeHeadline(view(ledger)).objective).toBe('80 sweets are still hiding. Follow the sweet trails!');
    for (const sweet of SWEETS.slice(1)) ledger.collectSweet(sweet.id, []);
    expect(jamboreeHeadline(view(ledger)).objective).toBe('1 sweet is still hiding. Follow the sweet trails!');
    ledger.collectSweet(SWEETS[0]!.id, []);
    expect(jamboreeHeadline(view(ledger))).toEqual({ title: 'The Snowgoat’s Jamboree', objective: 'You are the Jamboree Champion! Play any game again.' });
  });
});
