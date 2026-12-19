/** Explicit review controls only. This entrypoint never reads or writes game saves. */
import * as THREE from 'three';
import { AudioEngine } from '../../audio';
import { BILLY_ISLE_RECORDINGS } from '../../audio/soundtrack-assets';
import { WINTERLIGHT_ITEMS, WINTERLIGHT_STATIONS } from '../../gameplay/winterlight';
import { CRITTERS, CRITTER_ORDER, jamboreeGame } from '../../gameplay/jamboree';
import { PARCELS } from '../../gameplay/snow-pals';
import { COOKIE_SCENES } from '../../world/jamboree-layout';
import { islandWeather, weatherCaption } from '../../world/island-weather';
import { winterlightGround } from '../../world/winterlight-layout';
import type { PoiId, Vec3 } from '../../world/types';
import { Game } from '../Game';
import { GameView } from '../GameView';
import { GameAudio } from '../GameAudio';
import { createGameRenderer } from '../game-renderer';
import type { FramePerformance } from '../GameHud';
import { DEFAULT_SETTINGS, type GameSettings } from '../Persistence';
import { placeReviewGoat } from '../specialty-lab/place-review-goat';
import { WinterlightUI } from '../winterlight-ui';

interface ReviewView {
  updateCamera(alpha: number, dt: number): void;
  updateCameraFraming(dt: number): void;
  cameraTarget: THREE.Vector3;
  nextPausedRender: number;
  sightActive: boolean;
  perfStats: FramePerformance;
}
interface ReviewSite { id: string; title: string; district: PoiId; position: Vec3; radius: number; height: number; distance?: number }

const element = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error('Missing Winterlight review control: ' + id);
  return node as T;
};
const host = element<HTMLDivElement>('app');
const sceneInput = element<HTMLSelectElement>('scene'), angleInput = element<HTMLSelectElement>('angle');
const lightInput = element<HTMLSelectElement>('light'), stageInput = element<HTMLSelectElement>('stage');
const qualityInput = element<HTMLSelectElement>('quality'), snowInput = element<HTMLSelectElement>('snow');
const motionInput = element<HTMLInputElement>('motion'), hudInput = element<HTMLInputElement>('hud');
const jamInput = element<HTMLSelectElement>('jam');
const query = new URL(location.href).searchParams;
const initialStage = Math.max(0, Math.min(6, Math.floor(Number(query.get('stage')) || 0)));
for (const [control, name] of [[angleInput, 'angle'], [lightInput, 'light'], [qualityInput, 'quality'], [snowInput, 'snow'], [jamInput, 'jam']] as const) {
  const value = query.get(name);
  if (value && Array.from(control.options).some(option => option.value === value)) control.value = value;
}
const status = (id: string, text: string, state?: 'pass' | 'fail'): void => {
  const node = element(id); node.textContent = text;
  if (state) node.dataset.state = state; else delete node.dataset.state;
};
const faults: string[] = [];
window.addEventListener('error', event => faults.push(event.message || 'Resource load failure'));
window.addEventListener('unhandledrejection', event => faults.push(String(event.reason)));
const originalError = console.error;
console.error = (...args: unknown[]) => { faults.push(args.map(String).join(' ')); originalError.apply(console, args); };

async function start(): Promise<void> {
  const renderer = await createGameRenderer();
  const game = await Game.create();
  const audio = new AudioEngine({ seed: game.island.seed, recordedAssets: BILLY_ISLE_RECORDINGS });
  const gameAudio = new GameAudio(game, audio);
  const unbindUnlock = audio.unlockOnFirstInput(window);
  const view = new GameView(host, game, renderer, gameAudio);
  const internals = view as unknown as ReviewView;
  const settings: GameSettings = { ...DEFAULT_SETTINGS, season: 'winter', winterlight: 'on',
    graphics: qualityInput.value as GameSettings['graphics'], snowfall: snowInput.value as GameSettings['snowfall'] };
  view.applySettings(settings); gameAudio.setVolumes(settings);
  host.querySelector('[data-boot]')?.remove();
  const scale = game.island.size / 600;
  const sites: ReviewSite[] = game.winterlight.layout.stations.map(station => ({
    ...station, height: (station.kind === 'snowman' ? 4 : station.kind === 'finale' ? 4.6 : 1.7) * scale,
  }));
  for (const poi of game.island.pois) {
    const point = game.winterlight.layout.items.find(item => item.district === poi.id)?.position ??
      game.island.spawns.find(spawn => spawn.poiId === poi.id)?.position;
    if (point) sites.push({ id: 'district-' + poi.id, title: poi.name + ' · local snowfall',
      district: poi.id, position: { ...point }, radius: 3 * scale, height: 2.4 * scale });
  }
  // The Jamboree's own places: its games, the critters' canes, one of each gingerbread scene and one of each sweet.
  const party = game.jamboree.layout;
  for (const site of party.games) sites.push({ id: 'jam-' + site.id, title: 'Jamboree · ' + jamboreeGame(site.id).title,
    district: site.district, position: { ...site.position }, radius: site.radius, height: 1.3 * scale });
  for (const cane of party.canes) sites.push({ id: 'jam-cane-' + cane.critter, title: 'Jamboree · ' + CRITTERS[cane.critter].cane,
    district: cane.district, position: { ...cane.position }, radius: 1.4 * scale, height: 1.7 * scale, distance: 7 });
  for (const kind of COOKIE_SCENES) {
    const scene = party.scenes.find(entry => entry.kind === kind);
    if (scene) sites.push({ id: 'jam-cookies-' + kind, title: 'Jamboree · gingerbread ' + kind, district: scene.district,
      position: { ...scene.position }, radius: scene.radius, height: .7 * scale, distance: 5.5 });
  }
  for (const kind of ['stocking', 'cane', 'candy'] as const) {
    const sweet = party.sweets.find(entry => entry.kind === kind);
    if (sweet) sites.push({ id: 'jam-sweet-' + kind, title: 'Jamboree · a hidden ' + kind, district: sweet.district,
      position: { ...sweet.position }, radius: 1.2 * scale, height: .8 * scale, distance: 4.5 });
  }
  sceneInput.replaceChildren(...sites.map(site => {
    const option = document.createElement('option'); option.value = site.id; option.textContent = site.title; return option;
  }));
  let selected = sites.find(site => site.id === query.get('scene')) ?? sites.find(site => site.id === 'snowman') ?? sites[0]!;
  sceneInput.value = selected.id;
  let inspecting = true, journalWasInspecting = true, lastDiagnostics = -Infinity;
  const cameraTarget = new THREE.Vector3();
  const baseCamera = internals.updateCamera.bind(view), baseFraming = internals.updateCameraFraming.bind(view);
  const updateUrl = (): void => {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries({ scene: selected.id, stage: stageInput.value,
      light: lightInput.value, angle: angleInput.value, quality: qualityInput.value, snow: snowInput.value, jam: jamInput.value })) url.searchParams.set(key, value);
    history.replaceState(null, '', url);
  };
  const ui = new WinterlightUI(host, {
    onOpenChange: open => {
      if (open) journalWasInspecting = inspecting;
      else inspecting = journalWasInspecting;
      syncPlayState();
      if (open && document.pointerLockElement) document.exitPointerLock();
    },
    onTrack: id => {
      game.winterlight.event.track(id); journalWasInspecting = false; ui.close();
      view.alignCameraForPlay(); refreshJournal();
    },
    onModeChange: mode => { settings.winterlight = mode; view.applySettings(settings); refreshJournal(); },
    onSnowChange: value => { settings.snowfall = value; snowInput.value = value; view.applySettings(settings); refreshJournal(); updateUrl(); },
    onPickPal: pal => { if (game.winterlight.event.equipPal(pal) && pal) game.jamboree.equip(); refreshJournal(); },
    onPickCritter: critter => { game.jamboree.equip(critter); refreshJournal(); },
    onJamboreeGuide: target => {
      if (target === 'cane') game.jamboree.guideToCane(); else game.jamboree.guideTo(target);
      journalWasInspecting = false; view.alignCameraForPlay(); refreshJournal();
    },
  });
  function syncPlayState(): void {
    view.paused = ui.isOpen || (inspecting && !motionInput.checked);
    view.menuCoversScene = false;
    view.input.setActive(!inspecting && !ui.isOpen);
    view.hud.setVisible(hudInput.checked && !ui.isOpen);
    gameAudio.setMenuOpen(ui.isOpen);
    internals.nextPausedRender = 0;
    status('mode', ui.isOpen ? 'Journal' : inspecting ? 'Inspecting' : 'Playing');
    element('caption').hidden = hudInput.checked || !inspecting || ui.isOpen;
    refreshJournal();
  }
  function refreshJournal(): void {
    ui.setHudVisible(!inspecting && !ui.isOpen && hudInput.checked);
    ui.update({ event: game.winterlight.snapshot, active: game.winterlight.active,
      mode: settings.winterlight, snow: settings.snowfall, jamboree: game.jamboree.view,
      target: game.winterlight.destination(game.goat.torso.translation()) });
  }
  internals.updateCamera = (alpha, dt) => {
    if (!inspecting) { baseCamera(alpha, dt); return; }
    const distance = (selected.distance ?? (selected.id === 'winterlight-tree' ? 17 : selected.id === 'snowman' ? 14 : 12)) * scale;
    const multiplier = angleInput.value === 'wide' ? 1.65 : 1;
    const sign = angleInput.value === 'back' ? -1 : 1;
    cameraTarget.set(selected.position.x, selected.position.y + selected.height, selected.position.z);
    internals.cameraTarget.copy(cameraTarget); internals.sightActive = false;
    view.camera.position.copy(cameraTarget).add(new THREE.Vector3(.95 * distance * sign * multiplier,
      distance * .45 * multiplier, distance * sign * multiplier));
    view.camera.lookAt(cameraTarget); view.camera.updateMatrixWorld();
  };
  internals.updateCameraFraming = dt => {
    if (inspecting) { view.camera.clearViewOffset(); view.camera.updateProjectionMatrix(); }
    else baseFraming(dt);
  };
  const place = (): void => {
    // Find a clear foot position beside the reviewed landmark, on production terrain.
    let feet: Vec3 | undefined;
    for (let ring = 0; ring < 4 && !feet; ring++) for (let i = 0; i < 16 && !feet; i++) {
      const angle = Math.PI / 4 + i * Math.PI / 8;
      const radius = selected.radius + (3 + ring * 2) * scale;
      const x = selected.position.x + Math.cos(angle) * radius, z = selected.position.z + Math.sin(angle) * radius;
      const y = winterlightGround(game.island, { x, z }, .65 * scale);
      if (y !== undefined) feet = { x, y: y + .08 * scale, z };
    }
    if (!feet) { faults.push('No safe review foot position at ' + selected.id); return; }
    placeReviewGoat(game, feet, Math.atan2(selected.position.x - feet.x, selected.position.z - feet.z));
    view.alignCameraForPlay();
  };
  const choose = (): void => {
    selected = sites.find(site => site.id === sceneInput.value) ?? selected;
    inspecting = true; place(); syncPlayState(); updateUrl();
    status('scene-title', selected.title);
    status('scene-detail', 'Production event scenery · ' + game.island.pois.find(p => p.id === selected.district)!.name + ' · fresh review session');
  };
  const setClock = (): void => {
    // PhysicsWorld.time is an explicit public clock; only this review entrypoint jumps it.
    game.physics.time = lightInput.value === 'day' ? 129.6 : lightInput.value === 'dusk' ? 295.5 : 344;
    internals.nextPausedRender = 0; updateUrl();
  };
  const rank = (): number => {
    const state = game.winterlight.snapshot;
    return state.complete ? 6 : state.deliveredTowns.length === 3 ? 5 : state.restoredTowns.length === 3 ? 4 : state.snowmanStage;
  };
  const completeStation = (id: string): void => {
    const site = game.winterlight.layout.stations.find(station => station.id === id)!;
    game.winterlight.interact(site.position, game.physics.time, true);
  };
  const prepare = (next: number): void => {
    if (next < rank()) {
      updateUrl(); location.reload(); return;
    }
    // Preparing a review stage explicitly re-enables the event if the journal
    // had switched it off. Bounded stages can never spin on a rejected turn-in.
    settings.winterlight = 'on'; view.applySettings(settings);
    const balls = WINTERLIGHT_ITEMS.filter(item => item.kind === 'snowball');
    for (const ball of balls.slice(0, Math.min(3, next) * 4)) game.winterlight.event.collect(ball.id);
    for (let stage = game.winterlight.event.snowmanStage; stage < Math.min(3, next); stage++) completeStation('snowman');
    // A review of the finished Snowgoat shows its party at once, without the wait a player gets.
    if (next >= 3) game.jamboree.ledger.open();
    if (next >= 4) {
      WINTERLIGHT_ITEMS.filter(item => item.kind === 'ornament').forEach(item => game.winterlight.event.collect(item.id));
      WINTERLIGHT_STATIONS.filter(station => station.kind === 'decorations').forEach(station => completeStation(station.id));
    }
    if (next >= 5) {
      WINTERLIGHT_ITEMS.filter(item => item.kind === 'present').forEach(item => game.winterlight.event.collect(item.id));
      WINTERLIGHT_STATIONS.filter(station => station.kind === 'delivery').forEach(station => completeStation(station.id));
    }
    if (next >= 6) completeStation('winterlight-tree');
    game.winterlight.syncColliders(game.physics, game.winterlight.active);
    stageInput.value = String(next); updateUrl(); refreshJournal(); internals.nextPausedRender = 0;
  };
  /** Jump the Jamboree to a moment worth reviewing. Review only: play never skips ahead. */
  const stageJamboree = (): void => {
    const what = jamInput.value, feet = game.goat.torso.translation(), time = game.physics.time;
    if (what === 'cane' || what === 'critters') for (const parcel of PARCELS) game.winterlight.event.openParcel(parcel.id);
    if (what === 'critters') {
      for (const critter of CRITTER_ORDER) game.jamboree.ledger.adopt(critter);
      // As in play, a critter at the goat's side sends the Snow Pal home.
      game.winterlight.event.equipPal(undefined);
    }
    else if (what) game.jamboree.stage(what as 'cane' | 'shower' | 'conga', feet, { x: 0, z: 1 }, time);
    updateUrl(); refreshJournal(); internals.nextPausedRender = 0;
  };
  jamInput.addEventListener('change', stageJamboree);
  sceneInput.addEventListener('change', choose);
  angleInput.addEventListener('change', () => { internals.nextPausedRender = 0; updateUrl(); });
  lightInput.addEventListener('change', setClock);
  stageInput.addEventListener('change', () => prepare(Number(stageInput.value)));
  qualityInput.addEventListener('change', () => { settings.graphics = qualityInput.value as GameSettings['graphics']; view.applySettings(settings); updateUrl(); });
  snowInput.addEventListener('change', () => { settings.snowfall = snowInput.value as GameSettings['snowfall']; view.applySettings(settings); refreshJournal(); updateUrl(); });
  motionInput.addEventListener('change', syncPlayState); hudInput.addEventListener('change', syncPlayState);
  element('inspect').addEventListener('click', () => { inspecting = true; syncPlayState(); if (document.pointerLockElement) document.exitPointerLock(); });
  element('play').addEventListener('click', () => { inspecting = false; view.alignCameraForPlay(); syncPlayState(); void view.input.requestPointerLock(); });
  element('journal').addEventListener('click', () => { refreshJournal(); ui.open(); });
  const toggleClean = (): void => {
    document.body.toggleAttribute('data-clean'); window.dispatchEvent(new Event('resize')); internals.nextPausedRender = 0;
  };
  element('clean').addEventListener('click', toggleClean);
  element('reset').addEventListener('click', () => {
    const url = new URL(location.href); url.searchParams.set('stage', '0'); location.assign(url);
  });
  window.addEventListener('keydown', event => {
    if (ui.isOpen || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyN') { event.preventDefault(); refreshJournal(); ui.open(); }
    if (event.code === 'F8') { event.preventDefault(); toggleClean(); }
    if (event.code === 'Escape') { event.preventDefault(); inspecting = true; syncPlayState(); }
  }, true);
  view.onFrame = () => {
    const now = performance.now(); if (now - lastDiagnostics < 250) return; lastDiagnostics = now;
    const hero = view.characters.player;
    const valid = hero.isReady && hero.variant === 'hero' && hero.root.name === 'Gigga-Goat | rigged hero';
    status('hero', valid ? 'goat_hero.glb · animated hero' : `${hero.variant} · ready=${hero.isReady} · legacy fallback`, valid ? 'pass' : 'fail');
    status('renderer', 'isSoftwareRenderer' in renderer ? 'Software fallback' : 'Production WebGL');
    const eventRoot = view.scene.getObjectByName('winterlight-festival');
    status('scenery', eventRoot?.visible ? 'Production festival visible' : 'Festival not visible', eventRoot?.visible ? 'pass' : 'fail');
    status('geometry', `${internals.perfStats.triangles.toLocaleString()} triangles · ${internals.perfStats.drawCalls} draws`);
    const state = game.winterlight.snapshot;
    status('progress', `Snowman ${state.snowmanStage}/3 · lights ${state.restoredTowns.length}/3 · gifts ${state.deliveredTowns.length}/3 · ${state.complete ? 'tree lit' : 'tree waiting'}`);
    const jam = game.jamboree.view, sweets = jam.sweets.reduce((sum, sweet) => sum + sweet.total, 0);
    status('sites', `${game.winterlight.layout.items.length} finds · ${game.winterlight.layout.stations.length} stations · ` +
      `${sweets} sweets · ${jam.placed.length} games · ${party.scenes.length} cookie scenes`);
    status('clock', weatherCaption(islandWeather(game.physics.time, game.season)));
    status('errors', String(faults.length), faults.length ? 'fail' : 'pass');
    element('error-details').textContent = faults.length ? faults.join('\n') : 'None.';
    refreshJournal();
  };
  view.renderer.domElement.addEventListener('webglcontextlost', () => faults.push('WebGL context lost'));
  if (game.physics.stepCount === 0) game.step();
  view.alignCameraForPlay(); setClock(); prepare(initialStage); choose();
  if (jamInput.value) stageJamboree();
  element<HTMLFieldSetElement>('controls').disabled = false;
  window.addEventListener('pagehide', () => {
    ui.dispose(); unbindUnlock(); view.dispose(); gameAudio.dispose(); audio.dispose(); game.dispose();
  }, { once: true });
}

void start().catch(error => {
  console.error('Winterlight review could not start', error);
  status('scene-title', 'The review could not start'); status('scene-detail', String(error));
  status('errors', String(faults.length), 'fail');
});
