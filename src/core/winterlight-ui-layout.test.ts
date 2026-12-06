import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { build } from 'vite';
import { WINTERLIGHT_ITEMS, WINTERLIGHT_STATIONS, WinterlightEvent } from '../gameplay/winterlight';
import { dumpChromeDom } from '../test-utils/chrome';

let bundle = '';

/** Bundle the real component, assets and CSS without touching the production dist. */
beforeAll(async () => {
  const result = await build({
    configFile: false, root: process.cwd(), publicDir: false, logLevel: 'error',
    // IIFE output has no import.meta.url. Keep the real sprite helpers' production
    // /assets/ -> site-root resolution, using the checked-in public assets here.
    define: { 'import.meta.url': JSON.stringify(pathToFileURL(resolve('public/assets/winterlight-fixture.js')).href) },
    build: {
      target: 'es2022', write: false, minify: false, sourcemap: false,
      lib: { entry: resolve('src/core/winterlight-ui.ts'), name: 'WinterlightFixture', formats: ['iife'] },
    },
  });
  const outputs = Array.isArray(result) ? result : [result];
  bundle = outputs.flatMap(output => 'output' in output ? output.output.flatMap(part =>
    part.type === 'chunk' && part.isEntry ? [part.code] : []) : []).join('\n');
  if (!bundle) throw new Error('The actual Winterlight UI fixture did not bundle.');
});

interface BoundsCheck {
  viewport: number[];
  dialogFits: boolean;
  controlsFit: boolean;
  noHorizontalOverflow: boolean;
  controlsReachableByFocus: boolean;
}
interface JournalReport {
  fresh: BoundsCheck;
  hint: BoundsCheck;
  off: BoundsCheck;
  completed: BoundsCheck;
  insetHost: BoundsCheck;
  selectionChanged: boolean;
  trackedQuest: string;
  updatedTargetVisible: boolean;
  lockedFinaleDisabled: boolean;
  offTrackDisabled: boolean;
  completedTrackDisabled: boolean;
  tabWraps: boolean;
  shiftTabWraps: boolean;
  repeatedNStaysOpen: boolean;
  nCloses: boolean;
  escapeCloses: boolean;
  closeEventLeaked: number;
  ownerCanvasKeepsFocus: boolean;
  errors: string[];
}

function exerciseJournal(width: number, height: number): JournalReport {
  const event = new WinterlightEvent();
  const initial = event.snapshot();
  event.track('decorations');
  const tracked = event.snapshot();
  WINTERLIGHT_ITEMS.forEach(item => event.collect(item.id));
  for (let stage = 0; stage < 3; stage++) event.interact('snowman');
  WINTERLIGHT_STATIONS.filter(station => station.kind === 'decorations' || station.kind === 'delivery')
    .forEach(station => event.interact(station.id));
  event.interact('winterlight-tree');
  const finished = event.snapshot();
  const fixture = { initial, tracked, finished };
  // Install before the component bundle so even parse/bootstrap errors are
  // returned to Vitest instead of being mistaken for a failed Chrome launch.
  const bootstrap = `
    const fixtureErrors = [];
    window.reportWinterlightFixture = report => {
      const result = parent.document.getElementById('winterlight-result');
      result.textContent = JSON.stringify({ ...report, errors: [...(report.errors || []), ...fixtureErrors] });
      result.dataset.complete = 'true';
    };
    window.addEventListener('error', event => {
      fixtureErrors.push(String(event.error?.stack || event.message || 'Unknown fixture error'));
      window.reportWinterlightFixture({});
    });
    window.addEventListener('unhandledrejection', event => {
      fixtureErrors.push(String(event.reason?.stack || event.reason));
      window.reportWinterlightFixture({});
    });
  `;
  const script = `
    try {
    const fixture = ${JSON.stringify(fixture)};
    const errors = [];
    const host = document.getElementById('host'), canvas = document.getElementById('game');
    let state = { event: fixture.initial, active: true, mode: 'auto', snow: 'full',
      target: { label: 'First flurry', district: 'Hoofington', distance: 32 } };
    let trackedQuest = '', closeEventLeaked = 0;
    const ui = new WinterlightFixture.WinterlightUI(host, {
      onOpenChange(open) { if (!open) canvas.focus(); },
      onTrack(id) {
        trackedQuest = id;
        state = { ...state, event: fixture.tracked, target: {
          label: 'Reservoir bauble', district: 'The Dam', distance: 127 } };
        ui.update(state); ui.close();
      },
      onModeChange(mode) { state = { ...state, mode, active: mode !== 'off' }; ui.update(state); },
      onSnowChange(snow) { state = { ...state, snow }; ui.update(state); },
    });
    // This represents the owner's later capture listener. Closing must consume
    // the same N/Escape before the normal game menu sees an already-closed UI.
    window.addEventListener('keydown', event => {
      if (event.code === 'KeyN' || event.code === 'Escape') closeEventLeaked++;
    }, true);
    const query = selector => ui.root.querySelector(selector);
    const press = (code, options = {}) => document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { code, key: code === 'Tab' ? 'Tab' : code === 'Escape' ? 'Escape' : 'n',
        bubbles: true, cancelable: true, ...options }));
    const controls = () => [...query('.wl-journal').querySelectorAll('button:not(:disabled), select:not(:disabled)')]
      .filter(element => !element.closest('[hidden]'));
    const fits = element => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && box.left >= -.5 && box.top >= -.5 &&
        box.right <= innerWidth + .5 && box.bottom <= innerHeight + .5;
    };
    const bounds = () => {
      const dialog = query('.wl-journal'); dialog.scrollTop = 0;
      const all = controls();
      const controlsFit = all.every(fits);
      const noHorizontalOverflow = dialog.scrollWidth <= dialog.clientWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth;
      let reachable = true;
      for (const control of all) { control.focus(); reachable = reachable && fits(control); }
      dialog.scrollTop = 0;
      return { viewport: [innerWidth, innerHeight], dialogFits: fits(dialog), controlsFit,
        noHorizontalOverflow, controlsReachableByFocus: reachable };
    };
      ui.update(state); ui.setHudVisible(true); ui.open();
      const fresh = bounds();
      query('[data-wl-quest="decorations"]').click();
      const selectionChanged = query('[data-wl-quest="decorations"]').getAttribute('aria-pressed') === 'true' &&
        query('#wl-quest-title').textContent === fixture.tracked.quests[1].title;
      query('[data-wl-action="track"]').click();
      const updatedTargetVisible = !query('.wl-tracker').hidden &&
        query('[data-wl-title]').textContent === fixture.tracked.quests[1].title &&
        query('[data-wl-destination]').textContent.includes('Reservoir bauble') &&
        query('[data-wl-destination]').textContent.includes('127 m');
      const ownerCanvasKeepsFocus = document.activeElement === canvas;
      ui.open();
      const all = controls();
      all.at(-1).focus(); press('Tab');
      const tabWraps = document.activeElement === all[0];
      press('Tab', { shiftKey: true });
      const shiftTabWraps = document.activeElement === all.at(-1);
      query('[data-wl-action="hint"]').click();
      const hint = bounds();
      query('[data-wl-quest="finale"]').click();
      const lockedFinaleDisabled = query('[data-wl-action="track"]').disabled;
      press('KeyN', { repeat: true }); const repeatedNStaysOpen = ui.isOpen;
      press('KeyN'); const nCloses = !ui.isOpen;
      ui.open(); press('Escape'); const escapeCloses = !ui.isOpen;
      ui.open(); query('[data-wl-mode="off"]').click();
      const offTrackDisabled = query('[data-wl-action="track"]').disabled;
      const off = bounds();
      ui.close(); state = { ...state, active: true, mode: 'on', event: fixture.finished }; ui.update(state); ui.open();
      const completedTrackDisabled = query('[data-wl-action="track"]').disabled;
      const completed = bounds();
      ui.close(); host.style.left = '280px';
      state = { ...state, event: fixture.initial }; ui.update(state); ui.open();
      const insetHost = bounds();
      const report = { fresh, hint, off, completed, insetHost, selectionChanged, trackedQuest, updatedTargetVisible,
        lockedFinaleDisabled, offTrackDisabled, completedTrackDisabled, tabWraps, shiftTabWraps,
        repeatedNStaysOpen, nCloses, escapeCloses, closeEventLeaked, ownerCanvasKeepsFocus, errors };
      ui.dispose();
      window.reportWinterlightFixture(report);
    } catch (error) {
      window.reportWinterlightFixture({ errors: [String(error), error.stack] });
    }
  `;
  const inner = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}' +
    '#host{position:fixed;inset:0}#game{position:absolute;inset:0;width:100%;height:100%}</style>' +
    '<div id="host"><canvas id="game" tabindex="-1"></canvas></div>' +
    '<script>' + bootstrap + '</script><script>' + bundle.replaceAll('</script', '<\\/script') +
    '</script><script>' + script + '</script>';
  const escaped = inner.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  const html = '<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}</style>' +
    '<pre id="winterlight-result"></pre><iframe style="position:absolute;inset:0;border:0;width:' + width +
    'px;height:' + height + 'px" srcdoc="' + escaped + '"></iframe>';
  const directory = mkdtempSync(join(tmpdir(), 'gigga-winterlight-ui-'));
  try {
    const file = join(directory, 'journal.html'); writeFileSync(file, html);
    const output = dumpChromeDom(pathToFileURL(file).href, {
      width, height, expectedOutput: '<pre id="winterlight-result" data-complete="true">',
    });
    const encoded = output.match(/<pre id="winterlight-result" data-complete="true">([\s\S]*?)<\/pre>/)?.[1];
    if (!encoded) throw new Error('The real journal fixture returned no result: ' + output.slice(-1800));
    return JSON.parse(encoded.replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>')) as JournalReport;
  } finally { rmSync(directory, { recursive: true, force: true }); }
}

describe('Winterlight journal desktop layout and input', () => {
  it.each([[1280, 720], [1920, 1080]])('keeps the actual journal usable at %i × %i', (width, height) => {
    const result = exerciseJournal(width!, height!);
    expect(result.errors).toEqual([]);
    for (const name of ['fresh', 'hint', 'off', 'completed', 'insetHost'] as const) {
      const state = result[name];
      expect(state.viewport, name).toEqual([width, height]);
      expect(state.dialogFits, name + ' dialog bounds').toBe(true);
      expect(state.noHorizontalOverflow, name + ' horizontal content').toBe(true);
      expect(state.controlsReachableByFocus, name + ' keyboard access').toBe(true);
    }
    expect(result.fresh.controlsFit, 'initial controls need no scrolling').toBe(true);
    expect(result.selectionChanged).toBe(true);
    expect(result.trackedQuest).toBe('decorations');
    expect(result.updatedTargetVisible).toBe(true);
    expect(result.lockedFinaleDisabled).toBe(true);
    expect(result.offTrackDisabled).toBe(true);
    expect(result.completedTrackDisabled).toBe(true);
    expect(result.tabWraps).toBe(true);
    expect(result.shiftTabWraps).toBe(true);
    expect(result.repeatedNStaysOpen).toBe(true);
    expect(result.nCloses).toBe(true);
    expect(result.escapeCloses).toBe(true);
    expect(result.closeEventLeaked).toBe(0);
    expect(result.ownerCanvasKeepsFocus).toBe(true);
  });
});
