import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOUND_IDS } from '../audio';
import { TREAT_IDS, WONDER_IDS, WONDER_REWARDS, WonderLedger, WONDERS, type WonderRewardId } from '../gameplay/winterlight-wonders';
import { wonderSounds } from './wonder-audio';
import { chipMarkup, escapeHtml, giftMarkup, pouchMarkup, riddleMarkup } from './wonder-ui-markup';
import type { WonderCueType } from './WinterlightWonders';

interface SpriteEntry { file: string; w: number; h: number }
const manifest = JSON.parse(readFileSync(
  new URL('../../public/assets/ui/sprites/sprites.json', import.meta.url), 'utf8',
)) as Record<string, SpriteEntry>;

const CUE_TYPES = ['start', 'note', 'demo', 'turn-ready', 'wrong', 'round', 'solve', 'replay', 'gift', 'catch', 'giggle',
  'release', 'land', 'push', 'bump', 'flip', 'turn', 'gate', 'count', 'go', 'fail', 'treat', 'settle', 'bell', 'answer',
  'reset', 'hint-bell', 'snort'] as const satisfies readonly WonderCueType[];
// Compile-time guard: a new cue type must be added to this list (and so to the test below).
const everyCue: Exclude<WonderCueType, (typeof CUE_TYPES)[number]> extends never ? true : false = true;

describe('Winterlight Wonders art', () => {
  it('has a painted 256 px icon for every gift, the gift box and the pouch', () => {
    expect(everyCue).toBe(true);
    for (const id of [...Object.keys(WONDER_REWARDS), 'gift-box', 'wonder-pouch']) {
      const entry = manifest['wonders/' + id];
      expect(entry, id).toMatchObject({ file: `assets/ui/sprites/wonders/${id}.png`, w: 256, h: 256 });
      expect(existsSync(new URL('../../public/' + entry!.file, import.meta.url)), id).toBe(true);
    }
  });
});

describe('Winterlight Wonders sound design', () => {
  it('voices every cue, every wonder and every treat with sounds the synth knows', () => {
    const position = { x: 1, y: 2, z: 3 };
    for (const type of CUE_TYPES) for (const id of WONDER_IDS) {
      const treats = type === 'treat' ? TREAT_IDS : [undefined];
      for (const treat of treats) for (const note of [undefined, 0, 1, 3, 12]) {
        const cues = wonderSounds({ type, id, position, time: 0, note, treat });
        expect(cues.length, `${type}:${id}:${treat}`).toBeGreaterThan(0);
        for (const cue of cues) {
          expect(SOUND_IDS, cue.sound).toContain(cue.sound);
          expect(cue.intensity).toBeGreaterThan(0);
          expect(cue.intensity).toBeLessThanOrEqual(1);
          expect(cue.delay ?? 0).toBeGreaterThanOrEqual(0);
          expect(cue.position).toEqual(position);
        }
      }
    }
  });
});

describe('the gift choice', () => {
  it('shows both gifts and says only one can be kept, with Keep locked until one is picked', () => {
    for (const wonder of WONDERS) {
      const html = giftMarkup({ wonder: wonder.id });
      for (const reward of wonder.rewards) {
        expect(html).toContain(`data-wd-reward="${reward}"`);
        expect(html).toContain(escapeHtml(WONDER_REWARDS[reward].name));
      }
      expect(html.match(/role="radio"/g)).toHaveLength(2);
      expect(html).toContain('only one');
      expect(html).toMatch(/data-wd-action="keep"[^>]*disabled/);
      expect(html).toContain('data-wd-action="later"');
    }
  });

  it('warns which gift will be lost before the choice, and shows the selected prize afterwards', () => {
    const [cookie, halo] = WONDERS[0]!.rewards as readonly [WonderRewardId, WonderRewardId];
    const choosing = giftMarkup({ wonder: 'holly-maze', selected: cookie });
    expect(choosing).toMatch(new RegExp(`data-wd-reward="${cookie}"[^>]*data-state="chosen"`));
    expect(choosing).toMatch(new RegExp(`data-wd-reward="${halo}"[^>]*data-state="other"`));
    expect(choosing).toContain(`instead of the ${WONDER_REWARDS[halo].name}? You can’t swap later`);
    expect(choosing).not.toMatch(/data-wd-action="keep"[^>]*disabled/);

    const kept = giftMarkup({ wonder: 'holly-maze', selected: cookie, kept: cookie });
    expect(kept).toMatch(new RegExp(`data-wd-reward="${cookie}"[^>]*data-state="kept"`));
    expect(kept).toMatch(new RegExp(`data-wd-reward="${halo}"[^>]*data-state="melted"`));
    expect(kept).toContain('is yours');
  });

  it('escapes text before it reaches the page', () => {
    expect(escapeHtml('<b a="1">&\'</b>')).toBe('&lt;b a=&quot;1&quot;&gt;&amp;&#39;&lt;/b&gt;');
  });
});

describe('the Wonder Pouch', () => {
  const ledger = new WonderLedger({ chosen: { 'holly-maze': 'gingerbread-cookie', 'sleigh-drop': 'starlight-wake', 'carol-bells': 'music-box-carousel' },
    waiting: ['dock-shuffle'], treats: { 'gingerbread-cookie': 2 }, aura: 'starlight-wake', best: {} });

  it('keeps the optional shelf for earned gifts and uses a single nearby invitation', () => {
    const view = { snapshot: ledger.snapshot(), distances: { 'reindeer-roundup': 6, 'frost-oracle': 120.4 }, canUse: true };
    const html = pouchMarkup(view, 0, true);
    expect(html).toContain('data-wd-unwrap="gingerbread-cookie"');
    expect(html).toContain('×2');
    expect(html).toContain('data-wd-wear="none"');
    expect(html).toContain('Take off');
    expect(html).toContain(WONDER_REWARDS['music-box-carousel'].name);
    expect(html).toContain('data-wd-open="dock-shuffle"');
    expect(html).not.toContain('wonders solved');
    expect(html.match(/class="wd-item"/g)).toHaveLength(4);
    expect(pouchMarkup(view)).toContain('You are here');
    expect(pouchMarkup(view)).toContain('data-wd-guide="reindeer-roundup"');
    expect(pouchMarkup(view, 1)).toContain('data-wd-guide="frost-oracle"');
    expect(pouchMarkup({ ...view, canUse: false })).not.toContain('data-wd-guide');
    expect(pouchMarkup(view)).not.toContain('120 m away');
    expect(pouchMarkup(view, 1)).toContain('120 m away');
    expect(pouchMarkup(view, 6)).toEqual(pouchMarkup(view));
    expect(html).not.toMatch(/data-wd-unwrap="[^"]+"[^>]*disabled/);
  });

  it('keeps everything safe but untouchable away from free roam', () => {
    const html = pouchMarkup({ snapshot: ledger.snapshot(), distances: {}, canUse: false, resting: 'Back on the island soon.' }, 0, true);
    expect(html).toMatch(/data-wd-unwrap="gingerbread-cookie"[^>]*disabled/);
    expect(html).toMatch(/data-wd-open="dock-shuffle"[^>]*disabled/);
    expect(html).toContain('Back on the island soon.');
  });
});

describe('HUD pieces', () => {
  it('names the pouch key and waiting gifts on the chip', () => {
    expect(chipMarkup(3, 0, 'Z')).toContain('3 treats');
    expect(chipMarkup(3, 2, 'Z')).toContain('2 gifts waiting');
    expect(chipMarkup(0, 0, 'Pause')).toContain('<kbd>Pause</kbd>');
  });

  it('shows the whole riddle with the three answers, marking where the goat stands', () => {
    const html = riddleMarkup({ question: 'What has <no> door?', options: ['A', 'B', 'C'], index: 1, total: 3, standing: 2, wrong: false });
    expect(html).toContain('Riddle 2 of 3');
    expect(html).toContain('What has &lt;no&gt; door?');
    expect(html.match(/data-standing="true"/g)).toHaveLength(1);
    expect(html).toContain('Bleat to give this answer.');
    expect(riddleMarkup({ question: 'Q', options: ['A', 'B', 'C'], index: 0, total: 3, standing: -1, wrong: true, hint: 'Look up.' }))
      .toContain('Hint: Look up.');
  });
});
