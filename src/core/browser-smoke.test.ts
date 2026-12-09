import { execFileSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { KEEPSAKES } from './Keepsakes';
import { rideIds } from './IslandTravel';
import { launchChromeDevTools } from '../test-utils/chrome';

const webglError = /GL_INVALID_|CONTEXT_LOST_WEBGL|WebGL.*(?:error|invalid|failed)|WebGLRenderer.*error|using legacy sculpt/i;
const mime: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
};

async function until<T>(read: () => Promise<T | null>, timeoutMs: number,
  what: string): Promise<T> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const result = await read();
      if (result !== null) return result;
    } catch { /* The browser may be navigating between execution contexts. */ }
    await sleep(120);
  }
  throw new Error('Timed out waiting for ' + what);
}

async function serveDist(): Promise<{ server: Server; url: string }> {
  const dist = resolve(process.cwd(), 'dist');
  const server = createServer(async (request, response) => {
    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    const file = resolve(dist, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(dist + sep)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const bytes = await readFile(file);
      response.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
      response.end(bytes);
    } catch {
      // Intentionally return a real 404. The network monitor must catch missing assets.
      response.writeHead(404).end('Not found: ' + pathname);
    }
  });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', fail);
      done();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No HTTP port');
  return { server, url: 'http://127.0.0.1:' + address.port + '/' };
}

interface DevtoolsPacket {
  id?: number;
  method?: string;
  error?: { message: string };
  result?: Record<string, any>;
  params?: Record<string, any>;
}

class ChromePage {
  readonly faults: string[] = [];
  phase = 'boot';
  private nextId = 0;
  private readonly pending = new Map<number, {
    resolve: (value: Record<string, any>) => void;
    reject: (error: Error) => void;
  }>();

  constructor(readonly socket: WebSocket) {
    socket.addEventListener('message', event => {
      const packet = JSON.parse(String(event.data)) as DevtoolsPacket;
      if (packet.id !== undefined) {
        const request = this.pending.get(packet.id);
        if (!request) return;
        this.pending.delete(packet.id);
        if (packet.error) request.reject(new Error(packet.error.message));
        else request.resolve(packet.result ?? {});
        return;
      }
      const params = packet.params ?? {};
      if (packet.method === 'Runtime.consoleAPICalled') {
        const message = (params.args as Array<{
          value?: unknown; description?: string; type?: string;
        }> ?? []).map(arg => arg.value === undefined ?
          (arg.description ?? arg.type ?? '') : String(arg.value)).join(' ');
        if (params.type === 'error' || webglError.test(message)) {
          this.record('console.' + String(params.type) + ': ' + message);
        }
      } else if (packet.method === 'Runtime.exceptionThrown') {
        const details = params.exceptionDetails ?? {};
        this.record('uncaught exception: ' + String(details.text ?? '') + ' ' +
          String(details.exception?.description ?? '') + ' ' +
          JSON.stringify(details.stackTrace?.callFrames ?? []));
      } else if (packet.method === 'Log.entryAdded') {
        const entry = params.entry ?? {};
        const message = String(entry.text ?? '');
        if ((entry.source === 'rendering' && entry.level === 'error') ||
          webglError.test(message)) {
          this.record('WebGL/' + String(entry.source) + ': ' + message);
        }
      } else if (packet.method === 'Network.responseReceived') {
        const response = params.response ?? {};
        if (typeof response.status === 'number' && response.status >= 400) {
          this.record('HTTP ' + response.status + ': ' + String(response.url));
        }
      } else if (packet.method === 'Network.loadingFailed' && !params.canceled) {
        this.record('network failure: ' + String(params.errorText) +
          ' (' + String(params.requestId) + ')');
      }
    });
    socket.addEventListener('close', () => {
      for (const request of this.pending.values()) request.reject(new Error('DevTools disconnected'));
      this.pending.clear();
    });
  }

  private record(message: string): void {
    this.faults.push('[' + this.phase + '] ' + message);
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, any>> {
    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate<T>(expression: string): Promise<T> {
    const answer = await this.send('Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true });
    if (answer.exceptionDetails) throw new Error('Page evaluation: ' +
      JSON.stringify(answer.exceptionDetails));
    return answer.result?.value as T;
  }

  async waitFor(expression: string, what: string, timeoutMs = 10000): Promise<void> {
    try {
      await until(async () => (await this.evaluate<boolean>(expression)) ? true : null,
        timeoutMs, what);
    } catch (error) {
      let state = 'unavailable';
      try {
        state = await this.evaluate<string>('JSON.stringify({' +
          'menu: document.querySelector(".gg-shell-panel")?.textContent?.slice(0, 200),' +
          'hidden: document.querySelector(".gg-shell")?.hidden,' +
          'screen: document.querySelector(".gg-shell")?.dataset.screen,' +
          'focus: document.activeElement?.id || document.activeElement?.getAttribute("data-action"),' +
          'characterStatus: document.querySelector("[data-character-status]")?.textContent,' +
          'characterNameInvalid: document.querySelector("#gg-character-name")?.getAttribute("aria-invalid"),' +
          'objectiveHeader: document.querySelector("[data-gig-header]")?.textContent,' +
          'objectiveTask: document.querySelector("[data-gig-task]")?.textContent,' +
          'objectiveDetail: document.querySelector("[data-gig-detail]")?.textContent,' +
          'interaction: document.querySelector("[data-board-copy]")?.textContent,' +
          'visibility: document.visibilityState,' +
          'partyPhase: document.querySelector("[data-party-clock-label]")?.textContent,' +
          'partyClock: document.querySelector("[data-party-clock]")?.textContent,' +
          'locked: !!document.pointerLockElement, url: location.href})');
      } catch { /* A browser crash may also remove the execution context. */ }
      throw new Error('Waiting for ' + what + ' failed: ' + String(error) +
        ' (browser state ' + state + ')');
    }
  }

  async restoreViewport(viewport: { width: number; height: number }): Promise<void> {
    await this.send('Emulation.clearDeviceMetricsOverride');
    await this.waitFor('innerWidth === ' + viewport.width + ' && innerHeight === ' + viewport.height,
      'original viewport before clicking');
  }

  async click(selector: string): Promise<void> {
    const point = await this.evaluate<{ x: number; y: number }>(
      '(() => { const el = document.querySelector(' + JSON.stringify(selector) + ');' +
      'if (!el || !el.getClientRects().length) throw new Error(' +
      JSON.stringify('Missing visible button: ' + selector) +
      '); const center = () => { const r = el.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; };' +
      'let p = center();' +
      'if (!el.contains(document.elementFromPoint(p.x, p.y))) {' +
      '  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" }); p = center();' +
      '}' +
      'if (!el.contains(document.elementFromPoint(p.x, p.y))) throw new Error(' +
      JSON.stringify('Click target is clipped or covered: ' + selector) + ' + " at " + JSON.stringify(p));' +
      'return p; })()');
    for (const type of ['mousePressed', 'mouseReleased']) {
      await this.send('Input.dispatchMouseEvent',
        { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
    }
  }

  async key(code: string, type: 'keyDown' | 'keyUp'): Promise<void> {
    const keys: Record<string, [string, number]> = {
      KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68],
      KeyB: ['b', 66], Digit3: ['3', 51],
      KeyI: ['i', 73], KeyK: ['k', 75],
      KeyE: ['e', 69], KeyP: ['p', 80], KeyM: ['m', 77], Space: [' ', 32], Escape: ['Escape', 27], Tab: ['Tab', 9], Enter: ['Enter', 13],
    };
    const [key, virtualKey] = keys[code] ?? [code, 0];
    await this.send('Input.dispatchKeyEvent', {
      type, key, code, windowsVirtualKeyCode: virtualKey,
      nativeVirtualKeyCode: virtualKey,
    });
  }

  async tap(code: string): Promise<void> {
    await this.key(code, 'keyDown');
    await sleep(70);
    await this.key(code, 'keyUp');
  }

  async hold(code: string, milliseconds: number): Promise<void> {
    await this.key(code, 'keyDown');
    try { await sleep(milliseconds); } finally { await this.key(code, 'keyUp'); }
  }

  async scanWebgl(): Promise<void> {
    const errors = await this.evaluate<string[]>(
      '(() => (window.__browserSmokeContexts || []).flatMap((gl, i) => {' +
      'const errors = []; for (let n = 0; n < 16; n++) {' +
      'const code = gl.getError(); if (code === gl.NO_ERROR) break;' +
      'errors.push("context " + i + " error 0x" + code.toString(16));' +
      '} return errors; }))()');
    for (const error of errors) this.record('WebGL gl.getError(): ' + error);
  }
}

const initScript = [
  '(function () {',
  '  window.__browserSmokeFaults = [];',
  '  window.__browserSmokeContexts = [];',
  '  addEventListener("error", function (event) {',
  '    window.__browserSmokeFaults.push("window.error: " + event.message + " " + (event.error?.stack || ""));',
  '  });',
  '  addEventListener("unhandledrejection", function (event) {',
  '    window.__browserSmokeFaults.push("unhandledrejection: " + (event.reason?.stack || String(event.reason)));',
  '  });',
  '  const getContext = HTMLCanvasElement.prototype.getContext;',
  '  HTMLCanvasElement.prototype.getContext = function (kind) {',
  '    const context = getContext.apply(this, arguments);',
  '    if (["webgl", "webgl2", "experimental-webgl"].includes(kind) && context &&',
  '        !window.__browserSmokeContexts.includes(context)) {',
  '      window.__browserSmokeContexts.push(context);',
  '      this.addEventListener("webglcontextlost", () => window.__browserSmokeFaults.push("WebGL context lost"));',
  '    }',
  '    return context;',
  '  };',
  '})();',
].join('\n');

// CI calls this file in a separate step. Running another Chrome alongside the
// World Lab and HUD layout Chrome tests overwhelms the shared runner.
describe.skipIf(!process.env['BROWSER_SMOKE'])('production game Chrome runtime smoke', () => {
  it('builds, loads, plays, opens menus, and runs every party mode without browser errors', async () => {
    // Use the exact production Vite output, not Vite's forgiving development server.
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
      cwd: process.cwd(), stdio: 'pipe', timeout: 120000, maxBuffer: 16 * 1024 * 1024,
    });
    const directory = mkdtempSync(join(tmpdir(), 'gigga-smoke-chrome-'));
    let browser: ChildProcess | undefined;
    let server: Server | undefined;
    let page: ChromePage | undefined;
    let failure: unknown;
    const faults: string[] = [];

    try {
      const served = await serveDist();
      server = served.server;
      const launched = await launchChromeDevTools('about:blank', directory, {
        timeoutMs: 40000,
        extraFlags: ['--force-device-scale-factor=1'],
        softwareWebgl: true,
      });
      browser = launched.browser;
      const port = launched.port;
      const target = await until(async () => {
        const response = await fetch('http://127.0.0.1:' + port + '/json/list');
        const tabs = await response.json() as Array<{
          type: string; webSocketDebuggerUrl?: string;
        }>;
        return tabs.find(tab => tab.type === 'page')?.webSocketDebuggerUrl ?? null;
      }, 15000, 'Chrome page target');
      const socket = new WebSocket(target);
      await new Promise<void>((done, fail) => {
        socket.addEventListener('open', () => done(), { once: true });
        socket.addEventListener('error', () => fail(new Error('DevTools WebSocket failed')),
          { once: true });
      });
      page = new ChromePage(socket);
      await Promise.all([
        page.send('Page.enable'), page.send('Runtime.enable'),
        page.send('Network.enable'), page.send('Log.enable'),
      ]);
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: initScript });
      await page.send('Page.navigate', { url: served.url });
      await page.waitFor('!!document.querySelector(".gg-shell [data-action=play]")',
        'loaded PLAY · FREE ROAM menu', 90000);
      await sleep(500);

      const desktopViewports = [[1280, 720], [1440, 900], [1920, 1080]] as const;
      page.phase = 'title artwork';
      const viewport = await page.evaluate<{ width: number; height: number }>(
        '({width: innerWidth, height: innerHeight})');
      const wordmarkFits = () => {
        const art = document.querySelector<HTMLImageElement>('.gg-title-art img')!;
        const box = art.getBoundingClientRect();
        const [x, y] = getComputedStyle(art).objectPosition.split(' ').map(value => parseFloat(value) / 100);
        const scale = Math.max(box.width / 1672, box.height / 941);
        const left = box.left + (box.width - 1672 * scale) * x!;
        const top = box.top + (box.height - 941 * scale) * y!;
        // Bounds of the painted lettering on the original cover.
        return art.naturalWidth > 0 && left + 356 * scale >= box.left + 2 &&
          left + 1188 * scale <= box.right - 2 && top + 123 * scale >= box.top + 2 &&
          top + 225 * scale < document.querySelector('.gg-title-options')!.getBoundingClientRect().top;
      };
      for (const [width, height] of desktopViewports) {
        await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await page.waitFor('innerWidth === ' + width + ' && (' + wordmarkFits.toString() + ')()', 'complete title at ' + width);
      }
      await page.restoreViewport(viewport);

      // Exercise the real creator, production asset path, reload and independent
      // persistence before the rest of the playthrough returns to the hero.
      page.phase = 'character creation and save isolation';
      const saveKey = 'gigga-goat/save/v1';
      const rosterKey = 'gigga-goat/characters/v1';
      await page.click('[data-action="characters"]');
      await page.click('[data-action="new-character"]');
      for (const [width, height] of desktopViewports) {
        await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await page.waitFor(`innerWidth === ${width} && (() => {
          const panel = document.querySelector('.gg-character-panel');
          const image = document.querySelector('.gg-character-lineup');
          const create = document.querySelector('[data-action="create-character"]');
          if (!panel || !image?.naturalWidth || !create) return false;
          const p = panel.getBoundingClientRect();
          const controls = [document.querySelector('#gg-character-name'), document.querySelector('#gg-character-look'), create];
          return p.top >= 0 && p.bottom <= innerHeight + 1 && controls.every(control => {
            if (!control) return false;
            const c = control.getBoundingClientRect();
            return c.top >= p.top && c.bottom <= p.bottom &&
              control.contains(document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2));
          });
        })()`, 'complete character creator at ' + width);
        if (process.env['WORLD_DETAIL_PREVIEWS']) {
          const capture = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, fromSurface: true });
          const folder = resolve(process.cwd(), '.world-detail-previews');
          await mkdir(folder, { recursive: true });
          await writeFile(join(folder, 'character-creator-' + width + 'x' + height + '.jpg'), Buffer.from(capture.data, 'base64'));
        }
      }
      await page.restoreViewport(viewport);
      await page.evaluate(`document.querySelector('#gg-character-name').value = 'Billy'`);
      await page.click('[data-action="create-character"]');
      const nameRejected = (message: string) => '(() => { const status = document.querySelector("[data-character-status]"); ' +
        'return status && !status.hidden && status.textContent.includes(' + JSON.stringify(message) + ') && ' +
        'document.activeElement?.id === "gg-character-name" && ' +
        'document.activeElement.getAttribute("aria-invalid") === "true"; })()';
      await page.waitFor(nameRejected('already has'), 'duplicate name validation after mouse click');
      expect(await page.evaluate('localStorage.getItem(' + JSON.stringify(rosterKey) + ')')).toBeNull();
      // Enter on the focused name must reject an empty name with a new error.
      await page.evaluate(`document.querySelector('#gg-character-name').value = ''`);
      await page.tap('Enter');
      await page.waitFor(nameRejected('Choose a name'), 'empty name validation after Enter');
      expect(await page.evaluate('localStorage.getItem(' + JSON.stringify(rosterKey) + ')')).toBeNull();
      await page.evaluate(`document.querySelector('#gg-character-name').value = 'Clover';
        document.querySelector('#gg-character-look').value = 'bell'`);
      await page.click('[data-action="create-character"]');
      await page.waitFor('document.querySelector(".gg-shell")?.dataset.characterId?.startsWith("goat-") && document.querySelector("[data-action=play]")?.textContent.includes("Clover")', 'new character title after reload', 90000);
      const slot = await page.evaluate<string>('document.querySelector(".gg-shell").dataset.characterId');
      const originalBytes = await page.evaluate<string>('localStorage.getItem(' + JSON.stringify(saveKey) + ')');
      expect(JSON.parse(originalBytes).version).toBe(1);
      const newKey = saveKey + '/' + slot;
      await page.click('[data-action="play"]');
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true', 'new goat free roam');
      // GameView only publishes the animated rig diagnostic while F3 is enabled.
      await page.tap('F3');
      await page.waitFor('document.querySelector("[data-debug]")?.textContent.includes("goat_alt_bell.glb")', 'selected animated charcoal goat', 30000);
      await page.tap('F3');
      await page.tap('Escape');
      await page.waitFor('document.querySelector(".gg-shell")?.dataset.screen === "pause"', 'new goat pause');
      await page.click('[data-action="title"]');
      await page.waitFor('document.querySelector(".gg-shell")?.dataset.screen === "title"', 'new goat title');
      await page.click('[data-action="characters"]');
      await page.waitFor('document.querySelector("[aria-current=true]")?.textContent.includes("Clover")', 'active character marker');
      expect(await page.evaluate('localStorage.getItem(' + JSON.stringify(saveKey) + ')')).toBe(originalBytes);
      await page.click('[data-action="character:billy"]');
      await page.waitFor('document.querySelector(".gg-shell")?.dataset.characterId === "billy" && !!document.querySelector("[data-action=play]")', 'original Billy restored after switching', 90000);
      expect(await page.evaluate('JSON.parse(localStorage.getItem(' + JSON.stringify(saveKey) + ')).progress.gameplay.wallet.coins')).toBe(JSON.parse(originalBytes).progress.gameplay.wallet.coins);
      expect(await page.evaluate('JSON.parse(localStorage.getItem(' + JSON.stringify(newKey) + ')).version')).toBe(1);
      expect(await page.evaluate('JSON.parse(localStorage.getItem(' + JSON.stringify(rosterKey) + ')).characters.length')).toBe(2);
      await page.scanWebgl();

      page.phase = 'desktop menu navigation';
      await page.click('.gg-quick-start summary');
      await page.waitFor('!!document.querySelector(".gg-quick-start[open]")', 'quick start to open');
      await page.tap('Escape');
      await page.waitFor('!document.querySelector(".gg-quick-start[open]") && document.activeElement?.tagName === "SUMMARY"', 'close quick start and keep focus');
      await page.click('[data-action="travel"]');
      const departureIds = () => page!.evaluate<string[]>('Array.from(document.querySelectorAll(".gg-departures button"), b => b.dataset.action.slice(5))');
      const departures = await departureIds();
      expect(departures).toHaveLength(4);
      await page.waitFor('getComputedStyle(document.querySelector(".gg-ride-portrait")).backgroundImage.includes("ride-portraits")', 'illustrated ride atlas in use');
      await page.tap('ArrowRight');
      await page.waitFor('document.activeElement?.dataset.tab === "Midway rides"', 'arrow to the midway tab');
      departures.push(...await departureIds());
      await page.click('[data-action="rides-next"]');
      departures.push(...await departureIds());
      expect(departures.sort()).toEqual([...rideIds].sort());
      await page.click('[data-action="post"]');
      expect(await page.evaluate('document.querySelectorAll("#gg-dispatch option").length')).toBe(8);
      expect(await page.evaluate('document.querySelectorAll(".gg-post-card").length')).toBe(1);
      await page.tap('Escape');
      await page.waitFor('document.activeElement?.dataset.action === "post"', 'dispatch returns to the same travel page');
      await page.tap('Escape');
      await page.waitFor('document.activeElement?.dataset.action === "travel"', 'travel returns to title');

      page.phase = 'free roam';
      await page.click('[data-action="play"]');
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true', 'free roam to start');
      await page.tap('KeyT');
      await page.waitFor('!!document.querySelector(".gg-toy-card[aria-pressed=true]")', 'current toy selected');
      await page.tap('Escape');
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true', 'toy shortcut returns to play');
      await page.tap('Escape');
      await page.waitFor(`(() => {
        const panel = document.querySelector('.gg-pause-panel');
        const billy = panel?.querySelector('.gg-pause-billy');
        return billy?.complete && billy.naturalWidth > 0 &&
          getComputedStyle(panel).borderImageSource === 'none' &&
          getComputedStyle(panel).backgroundImage.includes('panel_tall') &&
          getComputedStyle(panel.querySelector('[data-action="resume"]')).backgroundImage.includes('button_yellow') &&
          getComputedStyle(panel.querySelector('[aria-selected="true"]')).backgroundImage.includes('tab_gold') &&
          getComputedStyle(panel.querySelector('.gg-choice-sticker')).backgroundImage.includes('pause-objects');
      })()`, 'Billy and the painted panel, gold resume, hoof tab and illustrated actions');
      await page.tap('ArrowRight');
      await page.waitFor('document.activeElement?.dataset.tab === "Island"', 'Resume moves right to the section tabs');
      await page.tap('ArrowRight');
      await page.tap('ArrowDown');
      await page.waitFor('document.activeElement?.dataset.action === "keepsakes"', 'enter the Gear choices');
      await page.tap('ArrowRight');
      await page.waitFor('document.activeElement?.dataset.action === "toybox"', 'right moves to the second illustrated choice');
      await page.click('[data-action="toybox"]');
      await page.tap('Escape');
      await page.waitFor('document.activeElement?.dataset.action === "toybox"', 'toy box returns to its pause launcher');
      await page.tap('Escape');
      page.phase = 'field guide';
      await page.tap('KeyM');
      await page.waitFor('document.querySelectorAll("[data-guide-pin]").length === 8', 'eight mapped districts');
      await page.click('[data-guide-pin="old-lighthouse"]');
      await page.waitFor('document.querySelector("#gg-guide-district")?.value === "old-lighthouse"', 'district selection');
      const guideControlsFit = () => {
        const body = document.querySelector<HTMLElement>('.gg-guide-body')!;
        const actions = [...document.querySelectorAll<HTMLElement>('.gg-guide-bar button,.gg-guide-back')];
        body.scrollTop = body.scrollHeight;
        const fits = actions.length === 3 && actions.every(button => {
          const box = button.getBoundingClientRect();
          return box.height >= 44 && box.left >= 0 && box.right <= innerWidth && box.top >= 0 &&
            box.bottom <= innerHeight && button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
        }) && body.scrollWidth <= body.clientWidth + 1;
        body.scrollTop = 0;
        return fits;
      };
      for (const [width, height] of desktopViewports) {
        await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await page.waitFor('innerWidth === ' + width + ' && (' + guideControlsFit.toString() + ')()', 'visible field-guide actions at ' + width);
      }
      await page.restoreViewport(viewport);
      await page.click('[data-action="track-district"]');
      await page.waitFor('document.querySelector("[data-gig-task]")?.textContent === "Old Lighthouse"', 'waypoint HUD', 20000);
      await page.tap('KeyM');
      await page.waitFor('document.querySelector(".gg-shell")?.dataset.screen === "guide"', 'in-game field guide');
      await page.click('[data-action="untrack"]');
      await page.click('[data-action="back"]');

      page.phase = 'free roam / gig board';
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true',
        'free roam to start');
      await page.waitFor('!document.querySelector("[data-gig-card]")?.hasAttribute("data-guide-face")',
        'contract HUD to return after clearing the waypoint');
      await page.waitFor('document.querySelector("[data-gig-card]")?.hidden === true', 'idle HUD clears the objective card');
      await page.tap('F3');
      await page.waitFor('document.querySelector("[data-debug]")?.textContent.includes("goat_hero.glb")', 'animated player rig');
      await page.tap('F3');
      page.phase = 'HUD geometry';
      const meterAndFooterIssues = () => {
        const growth = document.querySelector<HTMLElement>('[data-meter]')!;
        const track = document.querySelector('.gg-meter-track')!.getBoundingClientRect();
        const stamina = document.querySelector<HTMLElement>('[data-stamina]')!;
        const label = stamina.querySelector('.gg-stamina-label')!;
        const value = stamina.querySelector<HTMLElement>('[data-stamina-number]')!;
        const progress = stamina.querySelector('.gg-stamina-progress')!;
        const wallet = document.querySelector<HTMLElement>('[data-wallet]')!;
        const mode = document.querySelector<HTMLElement>('[data-mode]')!;
        const objectiveCard = document.querySelector<HTMLElement>('[data-gig-card]')!;
        const wasHidden = objectiveCard.hidden;
        const original = { growth: growth.textContent, value: value.textContent,
          low: stamina.dataset.low, wallet: wallet.textContent, mode: mode.textContent };
        const issues: string[] = [];
        const range = document.createRange();
        const ink = (element: Element) => {
          range.selectNodeContents(element);
          return range.getBoundingClientRect();
        };
        const inside = (rect: DOMRect, bounds: DOMRect) => rect.width > 0 && rect.height > 0 &&
          rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 &&
          rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
        const wide = innerWidth > 1100;
        const title = document.querySelector('.gg-meter-label')!.getBoundingClientRect();
        const portraits = document.querySelectorAll('.gg-meter-stage img');
        const names = document.querySelectorAll('.gg-meter-stage-labels span');
        portraits.forEach((portrait, i) => {
          const art = portrait.getBoundingClientRect(), name = names[i]!.getBoundingClientRect();
          if (art.top < title.bottom || art.bottom > track.top || track.bottom > name.top + 1 ||
              Math.abs((art.left + art.right - name.left - name.right) / 2) > 1) {
            issues.push('growth portrait, track or name misaligned in column ' + i);
          }
        });
        try {
          growth.textContent = '100 / 100';
          if (!inside(ink(growth), track) ||
            Number.parseFloat(getComputedStyle(growth).fontSize) < (wide ? 13 : 9)) {
            issues.push('growth value does not fit its track');
          }
          const staminaBounds = stamina.getBoundingClientRect();
          for (const low of [false, true]) {
            stamina.dataset.low = String(low);
            value.textContent = low ? '7 / 100' : '100 / 100';
            if (!inside(ink(value), staminaBounds) ||
              Number.parseFloat(getComputedStyle(value).fontSize) < (wide ? 13 : 8)) {
              issues.push('stamina reading is small or clipped');
            }
            const hoof = stamina.querySelector('.gg-hoof')!.getBoundingClientRect();
            const labelBox = label.getBoundingClientRect(), numberBox = value.getBoundingClientRect();
            if (hoof.width && (hoof.bottom > labelBox.top + 1 || labelBox.bottom > numberBox.top + 1 ||
                Math.abs((hoof.left + hoof.right - numberBox.left - numberBox.right) / 2) > 1)) {
              issues.push('stamina icon and readings overlap or are off centre');
            }
            const warning = getComputedStyle(label, '::after').content.includes('LOW');
            const warningColor = getComputedStyle(progress).filter.includes('hue-rotate');
            if (warning !== low || warningColor !== low || !inside(label.getBoundingClientRect(), staminaBounds)) {
              issues.push('stamina warning is misplaced or does not follow the low state');
            }
          }
          if (wide) {
            objectiveCard.hidden = false;
            wallet.textContent = '123,456 CUD COINS';
            mode.textContent = 'KING OF THE PEAK';
            const card = document.querySelector('[data-gig-card]')!.getBoundingClientRect();
            const footer = document.querySelector('.gg-gig-footer')!.getBoundingClientRect();
            const paper = document.querySelector('.gg-gig-paper')!.getBoundingClientRect();
            const walletInk = ink(wallet.parentElement!);
            const modeInk = ink(mode);
            const creamBottom = card.top + card.height * .875;
            if (paper.bottom >= footer.top || !inside(walletInk, footer) || !inside(modeInk, footer) ||
              walletInk.right + 4 > modeInk.left || Math.max(walletInk.bottom, modeInk.bottom) > creamBottom - 2) {
              issues.push('desktop gig footer exceeds its inset or the labels overlap ' + JSON.stringify({
                paperBottom: paper.bottom, footer: footer.toJSON(), wallet: walletInk.toJSON(),
                mode: modeInk.toJSON(), creamBottom,
              }));
            }
          }
          return issues;
        } finally {
          objectiveCard.hidden = wasHidden;
          growth.textContent = original.growth;
          value.textContent = original.value;
          wallet.textContent = original.wallet;
          mode.textContent = original.mode;
          if (original.low === undefined) delete stamina.dataset.low;
          else stamina.dataset.low = original.low;
        }
      };
      const hudPanelIssues = () => {
        const selectors = {
          meter: '.gg-meter', score: '.gg-combo', map: '.gg-map-panel',
          gig: '.gg-gig-card', stamina: '.gg-stamina',
          tray: '.gg-hotbar', look: '.gg-hint', board: '.gg-board-hint',
          ...(document.querySelector('.gg-hotbar[data-active="true"]')
            ? { buildControls: '.gg-build-controls' } : {}),
        };
        const look = document.querySelector<HTMLElement>(selectors.look)!;
        const board = document.querySelector<HTMLElement>(selectors.board)!;
        const objectiveCard = document.querySelector<HTMLElement>(selectors.gig)!;
        const wasHidden = objectiveCard.hidden;
        const name = document.querySelector<HTMLElement>('[data-place]')!;
        const original = { look: look.hidden, board: board.hidden, name: name.textContent, longLabel: name.dataset.longLabel };
        const inside = (a: DOMRect, b: DOMRect) => a.left >= b.left - 1 &&
          a.top >= b.top - 1 && a.right <= b.right + 1 && a.bottom <= b.bottom + 1;
        try {
          look.hidden = board.hidden = false;
          objectiveCard.hidden = false;
          name.textContent = 'DOWNTOWN BLEATSVILLE';
          name.dataset.longLabel = 'true';
          const boxes = Object.entries(selectors).map(([id, selector]) =>
            [id, document.querySelector(selector)!.getBoundingClientRect()] as const);
          const issues: string[] = [];
          const viewport = new DOMRect(0, 0, innerWidth, innerHeight);
          for (const [i, [id, rect]] of boxes.entries()) {
            if (!inside(rect, viewport) || rect.width <= 0 || rect.height <= 0) {
              issues.push(id + ' outside viewport');
            }
            for (const [other, b] of boxes.slice(i + 1)) {
              if (Math.min(rect.right, b.right) - Math.max(rect.left, b.left) > 1 &&
                  Math.min(rect.bottom, b.bottom) - Math.max(rect.top, b.top) > 1) {
                issues.push(id + ' overlaps ' + other);
              }
            }
          }
          const text = document.createRange();
          text.selectNodeContents(name);
          if (!inside(text.getBoundingClientRect(), name.parentElement!.getBoundingClientRect())) {
            issues.push('district name exceeds minimap plaque');
          }
          const tray = document.querySelector<HTMLElement>(selectors.tray)!;
          if (tray.dataset.active === 'true') {
            const supplies = tray.querySelector('.gg-supply')!;
            if (tray.querySelectorAll('.gg-slot-key').length !== 4 ||
                supplies.querySelector('.gg-slot-key')) issues.push('incorrect build shortcut tags');
            if (getComputedStyle(tray, '::after').clipPath === 'none') {
              issues.push('tray end buttons still visible');
            }
            const bounds = supplies.getBoundingClientRect();
            for (const node of supplies.querySelectorAll('strong, span, b')) {
              text.selectNodeContents(node);
              if (!inside(text.getBoundingClientRect(), bounds)) issues.push('Supplies text clipped');
            }
          }
          const card = document.querySelector(selectors.gig)!.getBoundingClientRect();
          const footer = document.querySelector('.gg-gig-footer')!;
          text.selectNodeContents(footer);
          if (text.getBoundingClientRect().bottom > card.top + card.height * .88) {
            // The cream portion of the illustration stops above the bottom rim.
            issues.push('gig footer touches frame art');
          }
          const scorePanel = document.querySelector<HTMLElement>(selectors.score)!;
          const measurePanels = () => JSON.stringify(Object.values(selectors).map(selector =>
            document.querySelector(selector)!.getBoundingClientRect().toJSON()));
          const hadCombo = scorePanel.hasAttribute('data-combo-active');
          try {
            scorePanel.removeAttribute('data-combo-active');
            const idleBounds = measurePanels();
            const scoreBounds = scorePanel.getBoundingClientRect();
            const pill = scorePanel.querySelector('.gg-current-score')!.getBoundingClientRect();
            if (getComputedStyle(scorePanel).backgroundImage !== 'none' ||
              pill.width <= 0 || pill.height <= 0 || !inside(pill, scoreBounds) ||
              pill.width >= scoreBounds.width * .75 || pill.height >= scoreBounds.height * .5) {
              issues.push('idle score does not clear the combo artwork area');
            }
            scorePanel.setAttribute('data-combo-active', '');
            if (getComputedStyle(scorePanel).backgroundImage === 'none') issues.push('combo art missing');
            if (measurePanels() !== idleBounds) issues.push('combo shifts other HUD controls');
          } finally {
            scorePanel.toggleAttribute('data-combo-active', hadCombo);
          }
          return issues;
        } finally {
          look.hidden = original.look;
          objectiveCard.hidden = wasHidden;
          board.hidden = original.board;
          name.textContent = original.name;
          if (original.longLabel === undefined) delete name.dataset.longLabel;
          else name.dataset.longLabel = original.longLabel;
        }
      };
      try {
        for (const [width, height] of [[1280, 720], [1863, 883]] as const) {
          await page.send('Emulation.setDeviceMetricsOverride',
            { width, height, deviceScaleFactor: 1, mobile: false });
          await page.waitFor('innerWidth === ' + width + ' && innerHeight === ' + height, 'wide HUD viewport');
          const issues = await page.evaluate<string[]>('(' + meterAndFooterIssues.toString() + ')()');
          if (issues.length) throw Error(width + '×' + height + ': ' + issues.join(', '));
        }
        for (const [width, height] of desktopViewports) {
          await page.send('Emulation.setDeviceMetricsOverride',
            { width, height, deviceScaleFactor: 1, mobile: false });
          await page.waitFor(`innerWidth === ${width} && innerHeight === ${height}`,
            `${width}×${height} viewport`);
          const issues = await page.evaluate<string[]>('(' + hudPanelIssues.toString() + ')()');
          if (issues.length) throw Error(`${width}×${height}: ${issues.join(', ')}`);
          const meterIssues = await page.evaluate<string[]>('(' + meterAndFooterIssues.toString() + ')()');
          if (meterIssues.length) throw Error(width + '×' + height + ': ' + meterIssues.join(', '));
          await page.tap('KeyB');
          await page.waitFor(`document.querySelector('.gg-hotbar')?.dataset.active === 'true' &&
            document.querySelector('[data-build-status]')?.textContent?.includes('LMB PLACE')`,
            'build controls to become visible');
          await page.tap('Digit3');
          await page.waitFor('!!document.querySelector(\'[data-slot="ramp"].is-selected\')',
            'keyboard ramp selection');
          const buildIssues = await page.evaluate<string[]>('(' + hudPanelIssues.toString() + ')()');
          if (buildIssues.length) throw Error(`Build mode at ${width}×${height}: ${buildIssues.join(', ')}`);
          await page.tap('KeyB');
          await page.waitFor(`document.querySelector('.gg-hotbar')?.dataset.active === 'false'`,
            'build controls to collapse');
        }
      } finally {
        await page.restoreViewport(viewport);
      }
      page.phase = 'free roam / gig board';
      const readHudVisibility = '[".gg-hotbar",".gg-hint",".gg-meter",".gg-combo",".gg-map-panel",' +
        '".gg-gig-card",".gg-stamina"].map(s => getComputedStyle(document.querySelector(s)).visibility)';
      await page.evaluate('(() => {' +
        'const read = () => JSON.stringify(' + readHudVisibility + ');' +
        'const start = read(); window.__ggHudChanges = [];' +
        'const observer = new MutationObserver(() => {' +
        'const frame = read(); if (frame !== start) window.__ggHudChanges.push(frame); });' +
        'observer.observe(document.querySelector(".gg-ui"),' +
        '{attributes:true,subtree:true,attributeFilter:["style","hidden"]});' +
        'window.__ggHudDisconnect = () => observer.disconnect(); })()');
      await page.hold('KeyI', 600);
      await page.hold('KeyK', 1000);
      const hudChanges = await page.evaluate<string[]>('(() => {' +
        'window.__ggHudDisconnect(); return window.__ggHudChanges; })()');
      expect(hudChanges).toEqual([]);
      expect(await page.evaluate('getComputedStyle(document.querySelector(".gg-hotbar")).visibility'))
        .toBe('visible');
      // Spawn is close to Hoofington's board; E must open the real board UI.
      await page.tap('KeyE');
      await page.waitFor('document.querySelector(".gg-shell h2")?.textContent === "Goat gigs"',
        'gig board to open');
      await page.tap('Escape');
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true',
        'gig board to close');

      page.phase = 'active gig pause geometry';
      const postedOffer = '.gg-shell:not([hidden]) [data-action^="offer:"]';
      await page.tap('KeyE');
      await page.waitFor(`!!document.querySelector(${JSON.stringify(postedOffer)})?.getClientRects().length`,
        'visible Hoofington offer');
      await page.click(postedOffer);
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true', 'contract to start');
      await page.tap('Escape');
      await page.waitFor(`!!document.querySelector('.gg-pause-panel [data-action="abandon-gig"]')`,
        'pause during the contract');
      const pauseGeometry = () => {
        const panel = document.querySelector<HTMLElement>('.gg-pause-panel')!;
        const buttons = [...panel.querySelectorAll<HTMLButtonElement>('button')];
        const bounds = panel.getBoundingClientRect();
        const rectangles = buttons.map(button => button.getBoundingClientRect());
        const inside = (rect: DOMRect, frame: DOMRect) => rect.left >= frame.left - 1 &&
          rect.top >= frame.top - 1 && rect.right <= frame.right + 1 && rect.bottom <= frame.bottom + 1;
        const labelsAndTargetsFit = buttons.every((button, index) => {
          const rect = rectangles[index]!;
          const label = document.createRange();
          label.selectNodeContents(button);
          const text = label.getBoundingClientRect();
          const otherButtons = rectangles.slice(index + 1);
          return rect.width >= 44 && rect.height >= 44 && inside(rect, bounds) &&
            text.width > 0 && text.height > 0 && inside(text, rect) &&
            otherButtons.every(other => rect.right <= other.left || other.right <= rect.left ||
              rect.bottom <= other.top || other.bottom <= rect.top);
        });
        return {
          actions: buttons.map(button => button.dataset.action ?? button.dataset.tab),
          labelsAndTargetsFit,
          panelFits: inside(bounds, new DOMRect(0, 0, innerWidth, innerHeight)) &&
            panel.scrollHeight <= panel.clientHeight && panel.scrollWidth <= panel.clientWidth,
        };
      };
      const pauseActions = ['resume', 'Island', 'Gear', 'Modes', 'guide', 'abandon-gig', 'settings', 'title'];
      try {
        for (const [width, height] of desktopViewports) {
          await page.send('Emulation.setDeviceMetricsOverride',
            { width, height, deviceScaleFactor: 1, mobile: false });
          await page.waitFor(`innerWidth === ${width} && innerHeight === ${height}`, 'pause viewport');
          expect(await page.evaluate('(' + pauseGeometry.toString() + ')()'), `${width}×${height} pause`).toEqual({
            actions: pauseActions, labelsAndTargetsFit: true, panelFits: true,
          });
          for (const action of ['Island', 'guide', 'abandon-gig', 'settings', 'title', 'resume']) {
            await page.tap('Tab');
            await page.waitFor(`(document.activeElement?.dataset.action ?? document.activeElement?.dataset.tab) === '${action}'`, `focus on ${action}`);
          }
        }
      } finally {
        await page.restoreViewport(viewport);
      }
      await page.click('[data-tab="Gear"]');
      await page.click('[data-action="keepsakes"]');
      const seenItems = new Set<string>();
      for (const shelf of ['artifacts','back','neck','head']) {
        await page.evaluate(`(() => { const control = document.querySelector('#gg-shelf');
          control.value = '${shelf}'; control.dispatchEvent(new Event('change',{bubbles:true})); })()`);
        for (;;) {
          const items = await page.evaluate<string[]>('Array.from(document.querySelectorAll(".gg-keepsake-list button"), b => b.dataset.action)');
          expect(items.length).toBeGreaterThan(0);
          expect(items.length).toBeLessThanOrEqual(6);
          for (const id of items) seenItems.add(id);
          if (!await page.evaluate('!!document.querySelector(\'[data-action="shelf-next"]:not(:disabled)\')')) break;
          await page.click('[data-action="shelf-next"]');
        }
      }
      expect([...seenItems].sort()).toEqual(KEEPSAKES.map(item => 'browse-' + item.id).sort());
      while (!await page.evaluate('!!document.querySelector(\'[data-action="browse-saltwind-goggles"]\')')) {
        expect(await page.evaluate('!!document.querySelector(\'[data-action="shelf-prev"]:not(:disabled)\')')).toBe(true);
        await page.click('[data-action="shelf-prev"]');
      }
      await page.click('[data-action="browse-saltwind-goggles"]');
      await page.waitFor('document.querySelector(".gg-keepsake-exhibit h3")?.textContent === "Saltwind Goggles"', 'wearable preview');
      await page.click('[data-action="town-book"]');
      await page.waitFor('document.querySelectorAll("[data-action^=rumour-]").length === 20','twenty town rumours');
      await page.evaluate(`document.querySelector('[data-action="rumour-pedals"]').scrollIntoView({block:'nearest'})`);
      await page.click('[data-action="rumour-pedals"]');
      await page.waitFor('document.querySelector(".gg-keepsake-exhibit h3")?.textContent === "Noni’s Floor Solo"','read a street rumour');
      await page.tap('Escape');
      await page.waitFor('document.activeElement?.dataset.action === "town-book"','return to the rumour book button');
      await page.tap('Escape');
      await page.waitFor('document.activeElement?.dataset.action === "keepsakes"', 'return focus to the wardrobe button');
      await page.click('[data-tab="Island"]');
      await page.click('[data-action="abandon-gig"]');
      await page.tap('Escape');
      await page.waitFor('document.activeElement?.dataset.action === "abandon-gig"', 'cancel preserves gig and focus');
      await page.click('[data-action="abandon-gig"]');
      await page.click('[data-action="confirm-exit"]');
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true', 'return from pause');
      page.phase = 'free roam';

      // Drive native Chrome input, not Game.advance() or direct game state mutations.
      await page.key('KeyW', 'keyDown');
      await sleep(650);
      await page.tap('Space');
      await sleep(750);
      await page.key('KeyW', 'keyUp');
      await page.hold('KeyD', 700);
      await page.hold('KeyS', 700);
      await page.hold('KeyA', 700);
      await page.send('Input.dispatchMouseEvent',
        { type: 'mousePressed', x: 640, y: 360, button: 'left', clickCount: 1 });
      await sleep(650);
      await page.send('Input.dispatchMouseEvent',
        { type: 'mouseReleased', x: 640, y: 360, button: 'left', clickCount: 1 });
      await page.tap('Escape');
      await page.waitFor('document.querySelector(".gg-shell:not([hidden]) h2")?.textContent === "Paused"',
        'pause menu', 20000);
      // Keep the default graphics checks above and use the shipped Low preset
      // to exercise crowded rounds on the runner's software WebGL backend.
      await page.click('[data-action="settings"]');
      await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
      const hit = (selector: string) => {
        const element = document.querySelector<HTMLElement>(selector)!;
        const box = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      };
      await page.waitFor('innerWidth === 1280 && (' + hit.toString() + ')("[data-setting-toggle]")',
        'camera switch visible at 720p');
      await page.click('[data-action="gameplay-controls"]');
      await page.waitFor('document.activeElement?.id === "gg-binding-group" && ' +
        '["[data-action=back]","#gg-binding-group"].every(' + hit.toString() + ')', 'binding group and Back remain visible');
      await page.click('[data-action="back"]');
      await page.click('[data-tab="video"]');
      await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1.25, mobile: false });
      await page.waitFor(`(() => {
        const surfaces = ['.gg-island-panel', '#gg-tab-controls', '#gg-tab-video', '#gg-tab-audio', '#gg-setting-graphics'];
        return surfaces.every(selector => {
          const style = getComputedStyle(document.querySelector(selector));
          return style.borderImageSource === 'none' && style.backgroundImage.includes('.webp') && style.backgroundOrigin === 'border-box';
        });
      })()`, 'settings panel, tabs and graphics field draw whole textures at fractional desktop scale');
      // Change only the display scale while the current graphics preset remains selected.
      await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: .5, mobile: false });
      await page.waitFor(`(() => {
        const canvas = document.querySelector('#app > canvas');
        return devicePixelRatio === .5 && canvas?.clientWidth > 0 &&
          Math.abs(canvas.width - canvas.clientWidth * .5) <= 1;
      })()`, 'backing buffer clamps to the new DPR without changing graphics preset');
      await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
      await page.waitFor(`(() => {
        const canvas = document.querySelector('#app > canvas');
        return devicePixelRatio === 1 && canvas?.clientWidth > 0 &&
          canvas.width > canvas.clientWidth * .55;
      })()`, 'backing buffer recovers the preset floor on the original display');
      const graphics = await page.evaluate<string>(`(() => {
        const select = document.querySelector('#gg-setting-graphics');
        select.value = 'low';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        return document.querySelector('#gg-setting-graphics').value;
      })()`);
      expect(graphics).toBe('low');
      await page.click('[data-action="back"]');
      await page.waitFor('document.querySelector(".gg-shell")?.dataset.screen === "pause"', 'return from settings to pause');
      await page.click('[data-action="resume"]');
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true',
        'resume from pause');
      await page.restoreViewport(viewport);

      const modes = [
        ['rising-tide', 'RISING TIDE', 'Last goat standing', ['GOATS LEFT', 'SEA LEVEL']],
        ['king-of-the-peak', 'KING OF THE PEAK', 'Hold the center · first to 90', ['YOUR POINTS', 'TOP RIVAL']],
        ['hay-heist', 'HAY HEIST', 'First to ', ['RED · YOU', 'BLUE']],
      ] as const;
      const partyHudIssues = (title: string, goal: string, metrics: readonly string[]) => {
        const issues: string[] = [];
        const board = document.querySelector<HTMLElement>('[data-party-scoreboard]')!;
        const text = document.createRange();
        const panel = board.getBoundingClientRect();
        const selectors = ['[data-party-title]', '[data-party-clock-label]', '[data-party-clock]',
          '[data-party-goal]', '[data-party-status]', '.gg-party-metric-label', '.gg-party-metric-value'];
        for (const row of board.querySelectorAll(selectors.join(','))) {
          if (row instanceof HTMLElement && row.hidden && row.hasAttribute('data-party-status')) continue;
          text.selectNodeContents(row);
          const rect = text.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0 || rect.left < panel.left - 1 ||
            rect.right > panel.right + 1 || rect.top < panel.top - 1 || rect.bottom > panel.bottom + 1) {
            issues.push('scoreboard text outside card: ' + row.textContent);
          }
        }
        if (board.hidden || board.querySelector('[data-party-title]')?.textContent !== title ||
          !board.querySelector('[data-party-goal]')?.textContent?.startsWith(goal)) {
          issues.push('mode goal or title missing');
        }
        const clock = board.querySelector('[data-party-clock]')!;
        if (!/^\d+:\d{2}$/.test(clock.textContent ?? '') ||
          Number.parseFloat(getComputedStyle(clock).fontSize) < 16) issues.push('clock not prominent');
        const labels = Array.from(board.querySelectorAll('.gg-party-metric-label'), row => row.textContent);
        if (JSON.stringify(labels) !== JSON.stringify(metrics)) issues.push('incorrect mode metrics');
        if (!document.querySelector<HTMLElement>('[data-gig-card]')?.hidden ||
          document.querySelector('[data-score]')?.getClientRects().length !== 0) {
          issues.push('free-roam HUD competes with scoreboard');
        }
        const meter = document.querySelector('.gg-meter')!.getBoundingClientRect();
        const map = document.querySelector('.gg-map-panel')!.getBoundingClientRect();
        if (panel.left < meter.right || panel.right > map.left) {
          issues.push('scoreboard overlaps the size meter or minimap');
        }
        return issues;
      };
      for (const [index, [mode, title, goal, metrics]] of modes.entries()) {
        page.phase = 'party mode: ' + mode;
        if (index === 0) await page.tap('KeyP');
        else await page.click('[data-action="party"]');
        await page.waitFor('!!document.querySelector("#gg-mode")', 'party selector');
        const selected = await page.evaluate<string>('(() => {' +
          'const select = document.querySelector("#gg-mode");' +
          'select.value = ' + JSON.stringify(mode) + ';' +
          'select.dispatchEvent(new Event("change", { bubbles: true }));' +
          'return select.value; })()');
        expect(selected).toBe(mode);
        await page.click('[data-action="start-party"]');
        await page.waitFor('document.querySelector(".gg-shell")?.hidden === true',
          mode + ' round to start');
        await page.waitFor('document.querySelector("[data-party-scoreboard]")?.hidden === false && ' +
          'document.querySelector("[data-party-title]")?.textContent === ' + JSON.stringify(title),
          mode + ' scoreboard to appear', 20000);
        await page.waitFor('document.querySelector("[data-party-clock-label]")?.textContent === "ROUND"',
          mode + ' countdown to finish', 45000);
        try {
          for (const [width, height] of desktopViewports) {
            await page.send('Emulation.setDeviceMetricsOverride',
              { width, height, deviceScaleFactor: 1, mobile: false });
            await page.waitFor('innerWidth === ' + width + ' && innerHeight === ' + height,
              mode + ' desktop viewport');
            const issues = await page.evaluate<string[]>('(' + partyHudIssues.toString() + ')(...' +
              JSON.stringify([title, goal, metrics]) + ')');
            expect(issues, mode + ' at ' + width + '×' + height + ' · ' + issues.join(', ')).toEqual([]);
          }
        } finally {
          await page.restoreViewport(viewport);
        }
        await page.tap('Escape');
        await page.waitFor('document.querySelector(".gg-shell h2")?.textContent === "Paused"',
          mode + ' pause');
        const summary = await page.evaluate<string>(
          'document.querySelector(".gg-shell-panel")?.textContent || ""');
        expect(summary).toContain(title);
        await page.click('[data-action="title"]');
        await page.click('[data-action="confirm-exit"]');
        await page.waitFor('!!document.querySelector(".gg-shell [data-action=play]")',
          'return to title from ' + mode);
      }

      page.phase = 'travel trial return';
      await page.click('[data-action="travel"]');
      await page.click('[data-action="trials"]');
      await page.click('[data-action="trial-boat"]');
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true', 'runabout trial starts');
      await page.tap('Escape');
      await page.click('[data-action="return-station"]');
      await page.waitFor('document.querySelector(".gg-shell")?.dataset.screen === "exit-confirm" && document.activeElement?.dataset.action === "back"', 'trial exit defaults to keeping the attempt');
      await page.tap('Escape');
      await page.waitFor('document.activeElement?.dataset.action === "return-station"', 'cancel trial exit and restore focus');
      await page.click('[data-action="return-station"]');
      await page.click('[data-action="confirm-exit"]');
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true', 'return to station');

      // Allow any late asset fetches, async work and WebGL driver errors to surface.
      await sleep(700);
      await page.scanWebgl();
      faults.push(...await page.evaluate<string[]>('window.__browserSmokeFaults || []'));
      expect(await page.evaluate<number>('window.__browserSmokeContexts.length')).toBeGreaterThan(0);

      page.phase = 'cold launch and play without WebGL';
      await page.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `window.__browserSmokeForcesSoftware = true;
          const originalCanvasContext = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
            if (kind.includes('webgl')) return null;
            return originalCanvasContext.call(this, kind, ...args);
          };`,
      });
      await page.send('Page.reload', { ignoreCache: true });
      await page.waitFor('window.__browserSmokeForcesSoftware && !!document.querySelector(".gg-shell [data-action=play]")',
        'software-rendered title screen', 90000);
      await page.click('[data-action="play"]');
      await page.waitFor('document.querySelector(".gg-shell")?.hidden === true',
        'software-rendered free roam');
      const renderedScene = () => {
        const canvas = document.querySelector<HTMLCanvasElement>('#app > canvas');
        const context = canvas?.getContext('2d');
        if (!canvas || !context) return false;
        const view = canvas.getBoundingClientRect();
        // The preceding settings flow saved Low (.8). No second resolution
        // multiplier may shrink the world behind the full-resolution HUD.
        const minRatio = Math.min(.8, Math.sqrt(1920 * 1080 / (view.width * view.height)));
        if (canvas.width + 1 < view.width * minRatio || canvas.height + 1 < view.height * minRatio) return false;
        // A blank canvas or a sky gradient cannot produce distinct colours across a scanline.
        const row = context.getImageData(0, Math.floor(canvas.height * .65), canvas.width, 1);
        return new Set(new Uint32Array(row.data.buffer)).size > 8;
      };
      await page.waitFor('(' + renderedScene.toString() + ')()', 'visible island geometry', 20000);
      await page.waitFor('!!document.querySelector("[data-player]")?.getAttribute("transform")',
        'live player on the minimap');
      const marker = 'document.querySelector("[data-player]").getAttribute("transform").split(" rotate")[0]';
      const before = await page.evaluate<string>(marker);
      // Software rendering may span a whole synthetic tap on a busy runner.
      await page.key('KeyW', 'keyDown');
      try {
        await page.waitFor(marker + ' !== ' + JSON.stringify(before), 'player movement without WebGL');
      } finally {
        await page.key('KeyW', 'keyUp');
      }
    } catch (error) {
      failure = error;
    } finally {
      if (page) {
        try { await page.scanWebgl(); } catch (error) {
          faults.push('WebGL inspection: ' + String(error));
        }
        try {
          const browserFaults = await page.evaluate<string[]>(
            'window.__browserSmokeFaults || []');
          faults.push(...browserFaults);
        } catch (error) {
          faults.push('Browser error inspection: ' + String(error));
        }
        const inspectedPage = page;
        faults.push(...inspectedPage.faults);
        page.socket.close();
      }
      browser?.kill();
      if (server) {
        server.closeAllConnections();
        await new Promise<void>(done => server!.close(() => done()));
      }
      if (browser && browser.exitCode === null) {
        await Promise.race([
          new Promise<void>(done => browser!.once('exit', () => done())),
          sleep(2000),
        ]);
      }
      try {
        rmSync(directory, { recursive: true, force: true, maxRetries: 12, retryDelay: 150 });
      } catch (error) {
        console.warn('Chrome profile cleanup deferred:', error);
      }
    }

    // Print EVERY error rather than filtering expected 404s or suppressing console output.
    for (const fault of faults) console.error('BROWSER SMOKE: ' + fault);
    if (failure || faults.length) throw new Error(
      (failure ? 'Scenario failed: ' + String(failure) + '\n' : '') +
      (faults.length ? faults.length + ' browser runtime error(s):\n' +
        faults.join('\n') : ''));
  }, 540000);
});
