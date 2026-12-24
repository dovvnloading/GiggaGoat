/**
 * Plays the island missions from start to finish in the built game, in headless Chrome, with real key and
 * mouse presses. It runs on GitHub only: Actions > Full game tests > "Play every mission".
 *
 * The game's own clock is stepped by hand, and pictures are only drawn when one is wanted, because a
 * runner has no graphics card. Long walks between places are skipped; the last few metres, every talk and
 * every action are played. Looking around is set directly instead of by moving the mouse.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { launchChromeDevTools } from '../src/test-utils/chrome.ts';

if (!process.env.CI) throw new Error('This plays the whole game. Run it on GitHub, not on a desktop.');
const option = (name, otherwise) => process.argv.find(a => a.startsWith('--' + name + '='))?.split('=')[1] ?? otherwise;
const form = option('form', 'goat'), [part, parts] = option('part', '1/1').split('/').map(Number), only = option('only', '');
const OUT = resolve('mission-playthrough', form); mkdirSync(OUT, { recursive: true });
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };

/** Runs before the game: a clock that only moves when told to, and a list of everything that goes wrong. */
const before = () => {
  let now = 1000, id = 0, queue = new Map();
  const real = performance.now.bind(performance), QA = window.QA = { errors: [], sounds: new Set(), draw: false, spent: 0, frames: 0 };
  performance.now = () => now;
  window.requestAnimationFrame = f => { queue.set(++id, f); return id; };
  window.cancelAnimationFrame = i => { queue.delete(i); };
  const wrong = text => { if (QA.errors.length < 40) QA.errors.push(String(text).slice(0, 700)); };
  addEventListener('error', e => wrong(e.message + ' ' + (e.error?.stack ?? '')));
  addEventListener('unhandledrejection', e => wrong('rejection: ' + (e.reason?.stack ?? e.reason)));
  for (const level of ['error', 'warn']) { const say = console[level]; console[level] = (...a) => { const text = a.map(x => x?.stack ?? String(x)).join(' '); if (level === 'error' || /legacy sculpt/i.test(text)) wrong('console: ' + text); say(...a); }; }
  QA.pump = n => { const from = real(); for (let i = 0; i < n; i++) { now += 1000 / 60; const run = queue; queue = new Map(); for (const f of run.values()) { try { f(now); } catch (e) { wrong('frame: ' + (e.stack ?? e)); } } } if (!QA.draw) { QA.spent += real() - from; QA.frames += n; } QA.shake = Math.max(QA.shake ?? 0, window.__gg?.view.missionScene?.tremor ?? 0); };
};
/** Runs once the game is up. */
const after = () => {
  const { game, view, audio } = window.__gg, { QA } = window, { missions } = game, R = view.renderer, paint = R.render;
  R.render = function (scene, camera) {
    if (QA.draw && QA.look && camera.isPerspectiveCamera) { const { eye, at, fov } = QA.look, was = [camera.position.clone(), camera.quaternion.clone(), camera.fov]; camera.position.set(eye.x, eye.y, eye.z); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(at.x, at.y, at.z); camera.updateMatrixWorld(); try { return paint.call(R, scene, camera); } finally { camera.position.copy(was[0]); camera.quaternion.copy(was[1]); camera.fov = was[2]; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); } }
    if (QA.draw) return paint.call(R, scene, camera); scene.updateMatrixWorld(); camera.updateMatrixWorld(); };
  // The game dissolves whatever stands between its own camera and the player. A borrowed camera needs everybody whole.
  let sight = view.sightActive; Object.defineProperty(view, 'sightActive', { get: () => sight && !QA.look, set: on => { sight = on; } });
  const play = audio.play; audio.play = function (sound, ...rest) { if (typeof sound === 'string') QA.sounds.add(sound); return play.call(audio, sound, ...rest); };
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), xyz = p => p && { x: p.x, y: p.y, z: p.z };
  QA.state = () => {
    const feet = game.feet, { active, step } = missions, box = document.querySelector('.ms-backdrop'), riding = game.travel.active, craft = riding && game.travel.craft[riding], nearest = missions.nearest(feet);
    return { t: game.physics.time, feet: xyz(feet), form: game.form, down: game.goat.isRagdoll, grounded: game.goat.locomotion.grounded, size: game.goat.size, k: missions.scale,
      ui: box && !box.hidden ? box.dataset.mode : '', shell: !document.querySelector('.gg-shell')?.hidden, active: active?.giver, title: active?.title, ready: missions.ready, step: missions.stepIndex, kind: step?.objective.kind, task: step?.objective.task,
      done: step?.done, goal: step?.goal, misses: step?.misses, left: step?.left, move: missions.currentMove, target: xyz(missions.target(feet)), idle: nearest && nearest.id, parcel: step?.things[0]?.state, strayed: missions.strayed,
      talk: missions.talkable(feet)?.giver, riding, craft: craft && { ...xyz(craft.position), heading: craft.heading }, card: game.happeningMessage?.task, errors: QA.errors.length };
  };
  /** What the picture just drawn is made of, counted the way the game counts it: thousands of triangles, shadows included. */
  QA.heavy = () => {
    const count = view.frameTriangleBudget, sun = view.world.sun, all = Math.round(count.measure(view.scene, view.camera, sun.castShadow && R.shadowMap.enabled ? sun : undefined).total), sums = new Map(); let jobs = 0;
    view.scene.traverseVisible(o => {
      const was = count.estimate.colour + count.estimate.shadow; count.visit(o); const n = count.estimate.colour + count.estimate.shadow - was; if (!n) return;
      const names = []; for (let p = o; p && p !== view.scene; p = p.parent) if (p.name) names.unshift(p.name); const mine = names[0] === 'Missions'; if (mine) jobs += n;
      const key = (mine ? names.slice(0, 4) : names.slice(0, 2)).join(' > ') || o.type; sums.set(key, (sums.get(key) ?? 0) + n);
    });
    return { all, jobs: Math.round(jobs), top: [...sums].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([name, n]) => Math.round(n / 1000) + 'k ' + name) };
  };
  /** A clear spot `far` metres from a place, with nothing in between. */
  QA.hop = (at, far) => {
    const { ground } = missions, k = missions.scale; let best;
    for (const d of [far, far * .75, far * 1.4, far * .5]) for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8 + .2, x = at.x + Math.sin(a) * d * k, z = at.z - Math.cos(a) * d * k, y = ground.surface(x, z, at.y);
      if (y === undefined || Math.abs(y - at.y) > 1.6 * k) continue; const spot = { x, y, z };
      if (!ground.open(spot, .8)) continue; best ??= spot; if (ground.blocked(spot, at, .5)) continue;
      game.teleport(spot, 0); return true;
    }
    game.teleport(best ?? { x: at.x + 2, y: at.y + .4, z: at.z }, 0); return !!best;
  };
  /** How many of this step's things and gates are not on the ground. */
  QA.floating = () => { const { step, ground } = missions; return step ? [...step.things.filter(t => t.state !== 'held'), ...step.gates].filter(t => { const p = t.position, y = ground.surface(p.x, p.z, p.y); return y === undefined || Math.abs(y - p.y) > .4; }).length : 0; };
  QA.where = id => xyz(id === 'port-foreman' ? game.foreman.position : missions.where(id));
  QA.rescue = () => { const { rescue } = game, feet = game.feet, left = [...rescue.standing.values()].map(i => xyz(rescue.slots[i])).sort((a, b) => flat(a, feet) - flat(b, feet)); return { next: left[0], left: left.length, freed: rescue.freed, open: rescue.open, complete: rescue.complete, centre: xyz(rescue.centre), won: game.toys.unlocked.has('foam') }; };
};

class Page {
  /** What every picture was made of. */
  static heavy = {};
  next = 0; waiting = new Map(); held = new Set();
  constructor(socket) {
    this.socket = socket;
    socket.addEventListener('message', e => { const m = JSON.parse(String(e.data)), w = this.waiting.get(m.id); if (!w) return; this.waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.yes(m.result ?? {}); });
    socket.addEventListener('close', () => { for (const w of this.waiting.values()) w.no(new Error('Chrome closed')); });
  }
  send(method, params = {}) { return new Promise((yes, no) => { const id = ++this.next; this.waiting.set(id, { yes, no }); this.socket.send(JSON.stringify({ id, method, params })); }); }
  async run(code) { const r = await this.send('Runtime.evaluate', { expression: code, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('In the page: ' + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text) + ' | ' + code.slice(0, 120)); return r.result?.value; }
  static KEYS = { KeyW: ['w', 87], KeyA: ['a', 65], KeyD: ['d', 68], KeyS: ['s', 83], KeyE: ['e', 69], KeyH: ['h', 72], KeyQ: ['q', 81], KeyY: ['y', 89], Space: [' ', 32], ShiftLeft: ['Shift', 16], Enter: ['Enter', 13], Escape: ['Escape', 27], Tab: ['Tab', 9] };
  async key(code, down) { if (this.held.has(code) === down) return; down ? this.held.add(code) : this.held.delete(code); const [key, vk] = Page.KEYS[code]; await this.send('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, ...(down && code === 'Enter' ? { text: '\r' } : {}) }); }
  async hold(...codes) { for (const c of [...this.held]) if (!codes.includes(c)) await this.key(c, false); for (const c of codes) await this.key(c, true); }
  async tap(code, frames = 4) { await this.key(code, true); await this.pump(frames); await this.key(code, false); }
  async mouse(button, frames = 4) { const at = { x: 640, y: 300, button, clickCount: 1 }, buttons = button === 'right' ? 2 : 1; await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', buttons, ...at }); await this.pump(frames); await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', buttons: 0, ...at }); }
  async click(selector) { const p = await this.run(`(()=>{const r=document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();return r&&r.width?{x:r.left+r.width/2,y:r.top+r.height/2}:null})()`); if (!p) return false; for (const type of ['mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, ...p, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); return true; }
  pump(n) { return this.run(`QA.pump(${n})`); }
  tick(n, yaw) { return this.run(`${yaw === undefined ? '' : `__gg.view.input.yaw=${yaw};`}QA.pump(${n});QA.state()`); }
  async shot(name) {
    const info = await this.run('__gg.view.nextPausedRender=0;QA.draw=true;QA.pump(1);__gg.view.nextPausedRender=0;QA.pump(1);QA.draw=false;({calls:__gg.view.renderer.info?.render.calls,triangles:__gg.view.renderer.info?.render.triangles})'); Page.heavy[name] = await this.run('QA.heavy()').catch(e => String(e));
    const { data } = await this.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); writeFileSync(join(OUT, name + '.jpg'), Buffer.from(data, 'base64')); return info;
  }
}

const dist = resolve('dist'); let hooked = false;
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname), file = resolve(dist, '.' + (path === '/' ? '/index.html' : path));
  if (!file.startsWith(dist + sep)) { response.writeHead(403).end(); return; }
  try {
    let bytes = await readFile(file);
    if (/^boot-.*\.js$/.test(basename(file))) { const text = bytes.toString('utf8').replace(/return\s*\{game:([\w$]+),view:([\w$]+),menu:([\w$]+),audio:([\w$]+),dispose/, (all, g, v, m, a) => { hooked = true; return `globalThis.__gg={game:${g},view:${v},menu:${m},audio:${a}};${all}`; }); bytes = Buffer.from(text); }
    response.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' }).end(bytes);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const profile = mkdtempSync(join(tmpdir(), 'gigga-play-'));
const { browser, port } = await launchChromeDevTools('about:blank', profile, { extraFlags: ['--force-device-scale-factor=1', '--autoplay-policy=no-user-gesture-required'], softwareWebgl: true });
const results = [];
let page;
const angle = (from, to) => Math.atan2(to.x - from.x, -(to.z - from.z)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Walk one short stretch towards a place. Says how far away it is. Hops round anything it stays stuck on. */
const legs = { best: Infinity, since: 0, still: 0, last: 0, spot: undefined, stuck: 0, hops: 0, for: '' };
async function walk(s, to, near, { run = false, hop = 9, far = 26, frames = 5 } = {}) {
  const d = flat(s.feet, to), id = to.x.toFixed(0) + ',' + to.z.toFixed(0);
  if (legs.for !== id) Object.assign(legs, { for: id, best: Infinity, since: s.t, stuck: 0 });
  if (d < near) { await page.hold(); return d; }
  if (hop && d > far * s.k) { await page.hold(); await page.run(`QA.hop(${JSON.stringify(to)},${hop})`); await page.pump(20); legs.best = Infinity; return d; }
  if (d < legs.best - .25) { legs.best = d; legs.since = s.t; }
  // Something that runs away keeps changing the goal, so also notice when the feet themselves stay put.
  if (!legs.spot || flat(s.feet, legs.spot) > .6 || s.t - legs.last > .6) { legs.spot = s.feet; legs.still = s.t; } legs.last = s.t;
  const late = Math.max(s.t - legs.since, s.t - legs.still); let yaw = angle(s.feet, to); const keys = ['KeyW']; if (run) keys.push('ShiftLeft');
  if (late > 1.2) { yaw += (Math.floor(late * 1.3) % 2 ? 1 : -1) * 1; if (s.grounded) keys.push('Space'); }
  if (late > 7) { legs.since = legs.still = s.t; legs.best = Infinity; legs.stuck++; if (hop) { legs.hops++; await page.hold(); await page.run(`QA.hop(${JSON.stringify(to)},${3 + legs.stuck % 3 * 2})`); await page.pump(20); return d; } }
  await page.hold(...keys); await page.tick(frames, yaw); if (keys.includes('Space')) await page.key('Space', false);
  return d;
}
async function talkTo(giver, name) {
  for (let i = 0; i < 260; i++) {
    let s = await page.tick(1); const at = await page.run(`QA.where(${JSON.stringify(giver)})`);
    if (!at) { await page.pump(60); continue; }
    if (s.ui) return s;
    if (s.talk === giver && flat(s.feet, at) < 30) { await page.hold(); await page.tick(8, angle(s.feet, at)); await page.run('QA.draw=true;QA.pump(1);QA.draw=false'); await page.tap('KeyE'); s = await page.tick(12); for (let n = 0; n < 12 && !s.ui && !s.grounded; n++) s = await page.tick(6); if (s.ui) { if (!s.grounded && s.feet.y > at.y + .5 * s.k) throw new Error('the player hangs in the air while talking to ' + name); return s; } await walk(s, at, .5); continue; }
    await walk(s, at, .4, { hop: 5, far: 14 });
  }
  throw new Error('could not start a talk with ' + name);
}
async function wakeKing() {
  for (let i = 0; i < 160; i++) {
    const s = await page.tick(1), { tree, up } = await page.run('({tree:{x:__gg.game.cove.site.tree.x,y:__gg.game.cove.site.tree.y,z:__gg.game.cove.site.tree.z},up:__gg.game.cove.up})'); if (up) return;
    const awake = await page.run('__gg.game.cove.awake'); if (awake) { await page.hold(); await page.tick(20); if (i % 9 === 3) await page.shot('king-clawd-0-rising'); continue; }
    if (await walk(s, tree, 1.9 * s.k, { hop: 6, far: 14 }) < 2.2 * s.k) { await face(s.feet, tree); await page.mouse('left', 10); await page.pump(30); }
  }
  throw new Error('King Clawd did not wake up');
}
async function drive(s) {
  if (!s.riding) {
    const ride = await page.run('(()=>{const c=__gg.game.travel.nearestDrivable(__gg.game.feet);return c&&{x:c.position.x,y:c.position.y,z:c.position.z}})()'); if (!ride) throw new Error('nothing to drive');
    const d = await walk(s, ride, 1.2, { hop: 4, far: 9 }); if (d < 4.5 * s.k) { await page.hold(); await page.pump(6); await page.tap('KeyE'); await page.pump(10); } return;
  }
  const a = wrap(angle(s.craft, s.target) - s.craft.heading), d = flat(s.craft, s.target), id = s.target.x.toFixed(0) + s.target.z.toFixed(0);
  if (legs.for !== id) Object.assign(legs, { for: id, best: Infinity, since: s.t, stuck: 0 }); if (d < legs.best - .5) { legs.best = d; legs.since = s.t; }
  if (s.t - legs.since > 4) { const turn = legs.stuck++ % 2 ? 'KeyA' : 'KeyD'; await page.hold('KeyS', turn); await page.pump(70); await page.hold('KeyW'); await page.pump(50); legs.since = s.t + 2; legs.best = Infinity; return; }
  const keys = ['KeyW']; if (Math.abs(a) > .08) keys.push(a > 0 ? 'KeyD' : 'KeyA'); await page.hold(...keys); await page.pump(Math.abs(a) > .3 ? 6 : 3);
}
/** Turn the player itself, the way a person does: a step towards the thing. */
async function face(from, to) { const yaw = angle(from, to); await page.hold('KeyW'); await page.tick(5, yaw); await page.hold(); await page.tick(4, yaw); }
const MOVES = { jump: () => page.tap('Space', 6), bleat: () => page.tap('KeyE', 6), headbutt: () => page.mouse('left', 8), lick: () => page.mouse('right', 6), flop: () => page.tap('KeyQ', 6) };

async function playJob(giver, name, label) {
  const note = { giver, name, form, ok: false, steps: [], retries: 0, hops: 0 }; legs.hops = 0; results.push(note);
  const picture = async what => { const info = await page.shot(label + '-' + what); note.draw = { calls: Math.max(note.draw?.calls ?? 0, info.calls ?? 0), triangles: Math.max(note.draw?.triangles ?? 0, info.triangles ?? 0) }; };
  await page.run('QA.sounds.clear();QA.shake=QA.spent=QA.frames=0;__gg.game.missions.abandon()'); const wrongBefore = await page.run('QA.errors.length'), began = (await page.tick(1)).t;
  try {
    if (giver === 'king-clawd') await wakeKing();
    let s = await talkTo(giver, name); await page.pump(50); await picture('1-talk');
    for (let i = 0; i < 6 && s.active !== giver; i++) { if (!await page.click('.ms-panel [data-ms="accept"]')) throw new Error('no button to take the job'); s = await page.tick(10); }
    if (s.active !== giver) throw new Error('the job did not start');
    let step = -1, moved, movedAt = -9, acted = -9, asked = 0, half = false, caught = -1, caughtAt = 0;
    while (!await page.run(`__gg.game.missions.done.has(${JSON.stringify(giver)})`)) {
      s = await page.tick(1); if (s.t - began > 420) throw new Error(`ran out of time on "${s.ready ? 'collecting the prize' : s.task}" at ${s.done}/${s.goal}`);
      if (s.ui) { if (s.ui === 'reward') break; await page.tap('Escape'); await page.pump(6); continue; }
      if (s.shell) throw new Error('a menu opened in the middle of the job');
      if (s.active !== giver) throw new Error('the job stopped by itself');
      note.retries = Math.max(note.retries, s.misses ?? 0);
      if (s.ready) { if (asked++ > 3) throw new Error('the prize could not be collected'); if (s.riding) { await page.hold('ShiftLeft'); await page.pump(60); await page.hold(); await page.tap('KeyE'); await page.pump(30); } const was = await talkTo(giver, name); if (was.ui !== 'reward') { await page.tap('Escape'); await page.pump(6); } continue; }
      if (s.step !== step) { step = s.step; half = false; note.steps.push(s.task); await page.hold(); const floating = await page.run('QA.floating()'); if (floating) throw new Error(`${floating} things floating at the start of "${s.task}"`); await page.tick(24, s.target ? angle(s.feet, s.target) : undefined); await picture('2-step' + (step + 1)); continue; }
      if (!half && s.goal > 1 && s.done >= s.goal / 2) { half = true; await picture('2-step' + (step + 1) + '-halfway'); if (s.kind === 'drive' && s.riding && await page.run("getComputedStyle(document.querySelector('.gg-gig-card')).display==='none'")) throw new Error('the job card is hidden while driving'); }
      if (s.down) { await page.hold(); await page.pump(12); continue; }
      const { target } = s, ready = s.t - acted > .75;
      switch (s.kind) {
        case 'home': await walk(s, target, .6); break;
        case 'gather': await walk(s, target, .15, { hop: 6, far: 20 }); break;
        case 'smash': if (await walk(s, target, 1.5 * s.k, { hop: 6, far: 20 }) < 1.9 * s.k && ready) { await face(s.feet, target); await page.mouse('left', 10); acted = s.t; await page.pump(24); } break;
        case 'bleat': if (await walk(s, target, 2 * s.k, { hop: 6, far: 20 }) < 2.4 * s.k && ready) { await page.pump(4); await page.tap('KeyE'); acted = s.t; await page.pump(16); } break;
        case 'lick': if (await walk(s, target, 2 * s.k, { hop: 6, far: 20 }) < 2.4 * s.k && ready) { await face(s.feet, target); await page.mouse('right', 6); acted = s.t; await page.pump(24); } break;
        case 'chase':
          // This player cannot find its way round furniture, so after half a minute without a catch it starts again beside the runaway.
          if (s.done !== caught) { caught = s.done; caughtAt = s.t; } if (s.t - caughtAt > 30) { caughtAt = s.t; await page.hold(); await page.run(`QA.hop(${JSON.stringify(target)},4)`); await page.pump(20); break; }
          await walk(s, target, .1, { run: true, hop: 7, far: 40, frames: 3 }); break;
        case 'deliver': await walk(s, target ?? s.feet, .6, { hop: 7, far: 22 }); break;
        case 'race': await walk(s, target, .2, { run: true, hop: legs.stuck > 1 ? 4 : 0, frames: 3 }); break;
        case 'drive': await drive(s); break;
        case 'pose': if (await walk(s, target, .3, { hop: 5, far: 18, frames: 2 }) < .3) await page.pump(6); break;
        case 'airtime': await walk(s, target, .25, { hop: 5, far: 14, frames: 2 }); if (flat(s.feet, target) < .25) await page.pump(2); break;
        case 'flips': await page.hold(); if (s.grounded) { await page.pump(12); await page.tap('Space', 5); await page.pump(7); await page.tap('Space', 5); } await page.pump(6); break;
        case 'dance': await page.hold(); if (s.strayed) { await talkTo(giver, name); await page.tap('Escape'); await page.pump(6); break; } if (s.move && (s.move + s.done !== moved || s.t - movedAt > 2)) { await page.pump(10); if (s.done && s.done === Math.floor(s.goal / 2)) await picture('2-dancing'); moved = s.move + s.done; movedAt = s.t; await MOVES[s.move](); } await page.pump(5); break;
        default: throw new Error('no way to play a "' + s.kind + '" step');
      }
    }
    await page.hold(); for (let i = 0; i < 12 && (await page.tick(20)).ui !== 'reward'; i++); s = await page.tick(30); if (s.ui !== 'reward') throw new Error('no prize screen'); await picture('3-prize');
    for (let i = 0; i < 6 && s.ui; i++) { await page.tap('Enter'); s = await page.tick(10); } if (s.ui) throw new Error('the prize screen would not close');
    if (s.riding) { await page.hold('ShiftLeft'); await page.pump(60); await page.hold(); await page.tap('KeyE'); await page.pump(30); s = await page.tick(1); }
    const from = s.feet; await page.hold('KeyW'); for (let i = 0; i < 8; i++) s = await page.tick(12, i * .8); await page.hold(); note.stillMoves = flat(from, s.feet) > .5 || (await page.tick(1)).t > s.t; note.ok = note.stillMoves; if (!note.ok) note.why = 'the player was frozen afterwards';
    note.seconds = Math.round(s.t - began);
  } catch (error) { note.why = String(error.message ?? error); await page.hold().catch(() => {}); try { await picture('failed'); note.state = await page.run('JSON.stringify(QA.state())'); for (let i = 0; i < 4 && (await page.tick(6)).ui; i++) await page.tap('Escape'); if ((await page.tick(1)).riding) await page.run('__gg.game.leaveRide(true)'); } catch (worse) { note.why += ' | ' + worse.message; } }
  note.hops = legs.hops; note.shake = await page.run('+QA.shake.toFixed(2)'); note.sounds = await page.run('[...QA.sounds]'); note.frameMs = await page.run('+(QA.spent/Math.max(1,QA.frames)).toFixed(2)'); const wrong = await page.run(`QA.errors.slice(${wrongBefore})`); if (wrong.length) { note.ok = false; note.errors = wrong; }
  console.log((note.ok ? 'DONE   ' : 'FAILED ') + form + ' · ' + name + ' · ' + (note.seconds ?? '-') + ' s · retries ' + note.retries + ' · hops ' + note.hops + ' · ' + note.frameMs + ' ms a frame' + (note.why ? ' · ' + note.why : '') + (note.errors ? '\n   ' + note.errors.join('\n   ') : '') + (note.state ? '\n   ' + note.state : ''));
}

/** The Big Rhino is paid by the crates in his yard, not by a job of his own. */
async function playRescue(name, label) {
  const note = { giver: 'port-foreman', name, form, ok: false, steps: ['Free the little rhinos'], retries: 0, hops: 0 }; legs.hops = 0; results.push(note);
  const wrongBefore = await page.run('QA.errors.length'); await page.run('QA.sounds.clear();QA.spent=QA.frames=0;__gg.game.missions.abandon()'); const began = (await page.tick(1)).t; let acted = -9, pictured = false;
  try {
    for (;;) {
      const s = await page.tick(1), r = await page.run('QA.rescue()'); if (s.t - began > 300) throw new Error(`ran out of time with ${r.left} crates left, prize ${r.won}`);
      if (r.won) break; if (s.ui) { await page.tap('Escape'); await page.pump(6); continue; } if (s.down) { await page.hold(); await page.pump(12); continue; }
      if (r.freed && !r.left) { if (!pictured) { pictured = true; await page.shot(label + '-2-all-free'); } await walk(s, await page.run("QA.where('port-foreman')"), 1.8 * s.k, { hop: 6, far: 16 }); await page.pump(8); continue; }
      if (!r.next) { await walk(s, r.centre, 3, { hop: 8, far: 18 }); await page.pump(6); continue; }
      const near = await walk(s, r.next, 1.7 * s.k, { hop: 6, far: 40 }); if (near < 2.1 * s.k && s.t - acted > .8) { await face(s.feet, r.next); await page.mouse('left', 10); acted = s.t; await page.pump(30); if (r.left === 4) await page.shot(label + '-1-halfway'); }
    }
    await page.hold(); await page.pump(30); await page.shot(label + '-3-prize'); let s = await page.tick(1); const from = s.feet; await page.hold('KeyW'); for (let i = 0; i < 8; i++) s = await page.tick(12, i * .8); await page.hold(); note.stillMoves = note.ok = flat(from, s.feet) > .5; note.seconds = Math.round(s.t - began); if (!note.ok) note.why = 'the player was frozen afterwards';
  } catch (error) { note.why = String(error.message ?? error); await page.hold().catch(() => {}); await page.shot(label + '-failed').catch(() => {}); }
  note.hops = legs.hops; note.sounds = await page.run('[...QA.sounds]'); const wrong = await page.run(`QA.errors.slice(${wrongBefore})`); if (wrong.length) { note.ok = false; note.errors = wrong; }
  console.log((note.ok ? 'DONE   ' : 'FAILED ') + form + ' · ' + name + ' · ' + (note.seconds ?? '-') + ' s' + (note.why ? ' · ' + note.why : '') + (note.errors ? '\n   ' + note.errors.join('\n   ') : ''));
}

const wait = async () => { for (let i = 0; !await page.run('!!globalThis.__gg && !!document.querySelector(".gg-shell [data-action=play]")').catch(() => false); i++) { if (i > 600) throw new Error('the game never loaded (hook ' + hooked + '): ' + JSON.stringify(await page.run('window.QA?.errors'))); await page.run('window.QA&&QA.pump(1)').catch(() => {}); await sleep(200); } await page.run(`(${after})()`); };
/** Wait for the title screen, press play and become the right character. */
async function enter() {
  await wait(); await page.click('[data-action="play"]');
  // The models arrive while the game runs.
  for (let i = 0; i < 60; i++) { await page.pump(3); await sleep(250); }
  if (form === 'roman') { await page.tap('KeyH'); for (let i = 0; i < 240 && (await page.tick(3)).form !== 'roman'; i++) { await sleep(150); if (i % 40 === 39) await page.tap('KeyH'); } if ((await page.tick(1)).form !== 'roman') throw new Error('Roman never appeared'); for (let i = 0; i < 20; i++) { await page.pump(3); await sleep(150); } }
}
/** Everything around the jobs: the pointer, the job book, a hard headbutt, driving, saving, the house by morning light and what a frame costs. */
async function playExtras(label) {
  // This part is about a brand new player, so whatever the jobs before it saved is cleared.
  await page.run('Storage.prototype.setItem=()=>{};localStorage.clear();delete globalThis.__gg'); await page.send('Page.reload'); await sleep(1500); await enter();
  const check = async (name, work) => {
    const note = { giver: 'extra', name, form, ok: false, steps: [], retries: 0, hops: 0 }, wrongBefore = await page.run('QA.errors.length'); results.push(note);
    try { note.found = await work(); note.ok = true; } catch (error) { note.why = String(error.message ?? error); await page.hold().catch(() => {}); await page.shot(label + '-' + name.replace(/\W+/g, '-') + '-failed').catch(() => {}); }
    const wrong = await page.run(`QA.errors.slice(${wrongBefore})`).catch(e => [String(e)]); if (wrong.length) { note.ok = false; note.errors = wrong; }
    console.log((note.ok ? 'DONE   ' : 'FAILED ') + form + ' · ' + name + ' · ' + (note.why ?? JSON.stringify(note.found)) + (note.errors ? '\n   ' + note.errors.join('\n   ') : ''));
  };
  const must = (yes, what) => { if (!yes) throw new Error(what); };
  const moves = async () => { const from = (await page.tick(150)).feet; await page.hold('KeyW'); let far = 0; for (let i = 0; i < 10; i++) far = Math.max(far, flat(from, (await page.tick(12, i * .7)).feet)); await page.hold(); return +far.toFixed(1); };
  const home = '(()=>{const h=__gg.game.home;return{x:h.position.x,y:h.position.y,z:h.position.z}})()';
  await check('the helper', async () => {
    const at = await page.run("QA.where('marnie')"); await page.run(`QA.hop(${JSON.stringify(at)},12)`); await page.tick(30, 0); await page.tap('Tab'); await page.pump(6);
    const text = await page.run("(e=>e&&!e.hidden?e.textContent:'')(document.querySelector('.ms-way'))"); await page.shot(label + '-helper'); must(/Marnie/.test(text), 'the help key said "' + text + '"'); const card = (await page.tick(1)).card; must(card, 'nothing on the objective card'); return { text, card };
  });
  await check('the job book', async () => {
    await page.tap('KeyY'); await page.pump(30); const pages = await page.run("[...document.querySelectorAll('.ms-panel [data-ms^=page-]')].map(b=>b.dataset.ms)"); must(pages.length > 1, 'the job book did not open');
    for (const p of pages) { await page.click(`.ms-panel [data-ms="${p}"]`); await page.pump(10); await page.shot(label + '-book-' + p); } await page.tap('Escape'); await page.pump(10); must(!(await page.tick(1)).ui, 'the job book would not close'); return pages;
  });
  await check('full-speed headbutts', async () => {
    const found = {}; for (const [name, where] of [['Marnie', "QA.where('marnie')"], ['a tree', '(t=>({x:t.x,y:t.y,z:t.z}))(__gg.game.cove.site.tree)'], ['the house', home]]) {
      const at = await page.run(where); await page.run(`QA.hop(${JSON.stringify(at)},11)`); await page.pump(30); let s = await page.tick(1); await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 300, button: 'left', buttons: 1, clickCount: 1 });
      for (let i = 0; i < 26 && flat(s.feet, at) > 3.2; i++) { await page.hold('KeyW', 'ShiftLeft'); s = await page.tick(4, angle(s.feet, at)); } await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 300, button: 'left', buttons: 0, clickCount: 1 }); await page.pump(14); if (name === 'Marnie') await page.shot(label + '-headbutt'); await page.hold();
      found[name] = await moves(); must(found[name] > .8, 'stuck after hitting ' + name);
    } return found;
  });
  await check('the house in the morning', async () => {
    const at = await page.run(home), info = {}; for (const [stage, count] of [['first', 0], ['palace', 99]]) {
      if (count) { await page.run("for(const id of " + JSON.stringify(ids) + ")__gg.game.missions.done.add(id);__gg.game.missions.openGarage()"); await page.pump(400); }
      const phase = await page.run('__gg.game.physics.time'); for (const [view, far] of [['drive', 13], ['far', 26]]) { await page.run(`QA.hop(${JSON.stringify(at)},${far})`); await page.pump(40); const s = await page.tick(1); await page.tick(20, angle(s.feet, at)); const draw = await page.shot(`${label}-house-${stage}-${view}`);
        // Shadows are only redrawn every few frames, so the dearest frame of several is the honest cost.
        for (let i = 0; i < 8; i++) { const more = await page.run('QA.draw=true;__gg.view.nextPausedRender=0;QA.pump(1);QA.draw=false;(i=>({calls:i.calls,triangles:i.triangles}))(__gg.view.renderer.info.render)'); draw.calls = Math.max(draw.calls, more.calls); draw.triangles = Math.max(draw.triangles, more.triangles); }
        info[stage + ' ' + view] = { ...draw, seconds: Math.round(phase), ...await page.run('({sun:+__gg.view.world.sun.intensity.toFixed(2),shadows:__gg.view.world.sun.castShadow&&__gg.view.renderer.shadowMap.enabled,cars:__gg.game.missions.cars.filter(id=>!__gg.game.travel.locked.has(id)).length})') }; }
      if (count) must(info['palace drive'].cars === 6, 'only ' + info['palace drive'].cars + ' of the 6 cars are parked outside');
    } await page.run('QA.spent=QA.frames=0'); await page.pump(240); info.frameMs = await page.run('+(QA.spent/QA.frames).toFixed(2)'); await page.run("for(const id of __gg.game.missions.cars)__gg.game.travel.locked.add(id);__gg.game.missions.done.clear()"); await page.pump(20); return info;
  });
  await playJob('marnie', 'Marnie', label + '-marnie');
  await check('driving the hot rod', async () => {
    const car = await page.run("(c=>({x:c.position.x,y:c.position.y,z:c.position.z}))(__gg.game.travel.craft.hotrod)"); await page.run(`QA.hop(${JSON.stringify(car)},4)`); await page.pump(20);
    for (let i = 0; i < 60; i++) { const s = await page.tick(1); if (s.riding) break; if (await walk(s, car, 1.2, { hop: 3, far: 12 }) < 4 * s.k) { await page.hold(); await page.pump(4); await page.tap('KeyE'); await page.pump(12); } }
    let s = await page.tick(1); must(s.riding, 'could not get in'); const from = s.craft, which = s.riding; let far = 0; await page.shot(label + '-car-parked'); await page.hold('KeyW'); await page.pump(110); await page.shot(label + '-car-driving'); far = flat(from, (await page.tick(1)).craft); await page.hold('KeyW', 'KeyD'); await page.pump(60); const turned = Math.abs(wrap((await page.tick(1)).craft.heading - from.heading));
    await page.hold('ShiftLeft'); await page.pump(80); await page.hold(); await page.tap('KeyE'); await page.pump(40); s = await page.tick(1); must(!s.riding, 'could not get out'); must(far > 2 || turned > .3, 'the car did not move'); const walked = await moves(); must(walked > .8, 'stuck after getting out'); return { which, far: +far.toFixed(1), turned: +turned.toFixed(2), walked };
  });
  await check('saving and loading', async () => {
    const look = '(m=>({done:[...m.done],level:m.level,cars:m.cars,coins:__gg.game.rules.wallet.coins}))(__gg.game.missions)', was = await page.run(look); await page.pump(60); must(was.done.includes('marnie'), 'the job was not finished');
    await page.run('dispatchEvent(new Event("pagehide"));document.dispatchEvent(new Event("visibilitychange"))'); await page.run('delete globalThis.__gg'); await page.send('Page.reload'); await sleep(1500); await wait(); const now = await page.run(look); await page.shot(label + '-after-loading'); must(JSON.stringify(was) === JSON.stringify(now), 'before ' + JSON.stringify(was) + ' after ' + JSON.stringify(now)); return now;
  });
}

/** The seven real people from the front, the side and the face, while they talk, in the real game's light. */
async function playPeople() {
  for (const id of ['skyler', 'sailor', 'noni', 'matt', 'max', 'erin', 'beth']) {
    const note = { giver: 'people', name: id + ' up close', form, ok: false, steps: [], retries: 0, hops: 0 }, wrongBefore = await page.run('QA.errors.length'); results.push(note);
    try {
      await page.run('__gg.game.missions.abandon()'); const s = await talkTo(id, id), p = await page.run(`QA.where(${JSON.stringify(id)})`), k = s.k, to = angle(p, s.feet), hide = on => page.run(`document.querySelectorAll('.gg-shell,.ms-backdrop').forEach(e=>e.style.opacity=${on ? "'0'" : "''"});document.querySelectorAll('.gg-ui').forEach(e=>e.style.opacity=${on ? "'0'" : "''"})`); await hide(true); note.found = {};
      for (const [view, round, away, high, look, fov, wait] of [['front', .7, 3.1, 1.25, .95, 42, 30], ['side', 1.57, 3.1, 1.15, .95, 42, 50], ['other-side', -1.57, 3.1, 1.15, .95, 42, 50], ['face', .55, 1.5, 1.7, 1.58, 32, 40]]) {
        await page.pump(wait); const a = to + round, eye = { x: p.x + Math.sin(a) * away * k, y: p.y + high * k, z: p.z - Math.cos(a) * away * k };
        await page.run(`QA.look=${JSON.stringify({ eye, at: { x: p.x, y: p.y + look * k, z: p.z }, fov })}`); note.found[view] = await page.shot('people-' + id + '-' + view); await page.run('QA.look=undefined');
      }
      await hide(false); for (let i = 0; i < 6 && (await page.tick(6)).ui; i++) await page.tap('Escape'); note.ok = true;
    } catch (error) { note.why = String(error.message ?? error); await page.run('QA.look=undefined').catch(() => {}); await page.shot('people-' + id + '-failed').catch(() => {}); }
    const wrong = await page.run(`QA.errors.slice(${wrongBefore})`); if (wrong.length) { note.ok = false; note.errors = wrong; }
    console.log((note.ok ? 'DONE   ' : 'FAILED ') + form + ' · ' + note.name + ' · ' + (note.why ?? JSON.stringify(note.found)) + (note.errors ? '\n   ' + note.errors.join('\n   ') : ''));
  }
}

let broken, ids = [];
try {
  const target = await (async () => { for (let i = 0; i < 80; i++) { try { const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page')?.webSocketDebuggerUrl; if (t) return t; } catch { /* Chrome is still starting. */ } await sleep(200); } throw new Error('no Chrome page'); })();
  const socket = new WebSocket(target); await new Promise((yes, no) => { socket.addEventListener('open', yes, { once: true }); socket.addEventListener('error', () => no(new Error('no connection to Chrome')), { once: true }); });
  page = new Page(socket); await page.send('Page.enable'); await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${before})()` }); await page.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
  await enter();
  await page.shot('00-start-' + part);
  const jobs = await page.run('(()=>{const {missions}=__gg.game,seen=[];const names={};for(const id of ' + JSON.stringify((await readFile(resolve('src/missions/catalogue.ts'), 'utf8')).match(/\{ giver: '([a-z-]+)', name: ("[^"]+"|'[^']+')/g).map(m => m.match(/'([a-z-]+)', name: ['"](.+)['"]/).slice(1, 3))) + ')seen.push({giver:id[0],name:id[1]});return seen})()');
  ids = jobs.map(j => j.giver).filter(id => id !== 'port-foreman'); jobs.push({ giver: 'extras', name: 'Everything else' }, { giver: 'people', name: 'The real people up close' });
  const mine = jobs.map((job, i) => ({ ...job, label: String(i + 1).padStart(2, '0') + '-' + job.giver })).filter(job => !only || only.split(',').includes(job.giver)).filter((job, i) => i % parts === part - 1);
  console.log(`${mine.length} of ${jobs.length} jobs to play as ${form}`);
  for (const job of mine) await (job.giver === 'extras' ? playExtras(job.label) : job.giver === 'people' ? playPeople() : job.giver === 'port-foreman' ? playRescue(job.name, job.label) : playJob(job.giver, job.name, job.label));
} catch (error) { broken = error; console.error(error); try { await page?.shot('broken-' + part); } catch { /* Chrome is gone. */ } }
finally { browser.kill(); server.close(); await sleep(500); rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }

writeFileSync(join(OUT, `results-${part}.json`), JSON.stringify(results, null, 1)); writeFileSync(join(OUT, `heavy-${part}.json`), JSON.stringify(Page.heavy, null, 1));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### As ${form}, part ${part}\n| Job | Finished | Time | Retries | Note |\n| --- | --- | --- | --- | --- |\n` + results.map(r => `| ${r.name} | ${r.ok ? 'yes' : '**no**'} | ${r.seconds ?? ''} | ${r.retries} | ${(r.why ?? r.errors?.[0] ?? '').replace(/[|\n]/g, ' ').slice(0, 200)} |`).join('\n') + '\n');
process.exitCode = broken || (!only && !results.length) || results.some(r => !r.ok) ? 1 : 0;
