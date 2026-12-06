/** Desktop art review. Every scene/clock override is confined to this entrypoint. */
import * as THREE from 'three';
import { bootGame } from '../boot';
import { CREW } from '../IslandCrew';
import { placeReviewGoat } from '../specialty-lab/place-review-goat';
import { publicAssetUrl } from '../../world/public-assets';
import type { CompanionOutings } from '../companion-outings';
import type { FramePerformance } from '../GameHud';
import type { GameSettings } from '../Persistence';
import type { GraphicsQuality } from '../GraphicsQuality';
import type { IslandCrewVisual } from '../../world/visual-island-crew';
import type { TrafficVisuals } from '../../world/visual-traffic';
import type { IslandWeather } from '../../world/island-weather';
import type { Vec3 } from '../../physics';

type Scene = 'pair' | 'shop' | 'car';
interface ReviewView {
  updateCamera(alpha: number, dt: number): void;
  updateCameraFraming(dt: number): void;
  cameraTarget: THREE.Vector3;
  currentSettings: GameSettings;
  perfStats: FramePerformance;
  nextPausedRender: number;
  sightActive: boolean;
  traffic: TrafficVisuals;
  crew: IslandCrewVisual;
  atmosphere: { update(weather: IslandWeather, camera: THREE.Vector3, player: Vec3, low: boolean): void };
}
const element = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error('Missing companion review control: ' + id);
  return node as T;
};
const host = element<HTMLDivElement>('app'), sceneInput = element<HTMLSelectElement>('scene');
const angleInput = element<HTMLSelectElement>('angle'), qualityInput = element<HTMLSelectElement>('quality');
const lightInput = element<HTMLSelectElement>('light'), motionInput = element<HTMLInputElement>('motion');
const hudInput = element<HTMLInputElement>('hud');
const status = (id: string, text: string, state?: 'pass' | 'fail') => {
  const node = element(id); node.textContent = text;
  if (state) node.dataset.state = state; else delete node.dataset.state;
};
document.documentElement.style.setProperty('--review-button',
  `url("${publicAssetUrl('assets/ui/sprites/menu/button_purple_normal.png')}")`);
const faults: string[] = [];
window.addEventListener('error', event => faults.push(event.message || 'Resource load failure'));
window.addEventListener('unhandledrejection', event => faults.push(String(event.reason)));
const originalError = console.error;
console.error = (...args: unknown[]) => { faults.push(args.map(String).join(' ')); originalError.apply(console, args); };

async function start(): Promise<void> {
  const session = await bootGame(host), { game, view } = session;
  const internals = view as unknown as ReviewView;
  const trafficReview = game.traffic as unknown as {
    companionOutings: Pick<CompanionOutings, 'depart' | 'arrive'>;
    companionHome: number;
  };
  const originalCamera = internals.updateCamera.bind(view);
  const originalFraming = internals.updateCameraFraming.bind(view);
  const originalLighting = view.world.setDayNight.bind(view.world);
  const originalAtmosphere = internals.atmosphere.update.bind(internals.atmosphere);
  const originalTraffic = internals.traffic.update.bind(internals.traffic);
  const originalCrew = internals.crew.update.bind(internals.crew);
  const originalFrame = view.onFrame;
  let selected: Scene = 'pair', inspecting = true, pendingCar = false, capture = false;
  let lastDiagnostics = -Infinity;
  const target = new THREE.Vector3(), offset = new THREE.Vector3();
  const actor = (id: 'beth' | 'skyler' | 'sailor' | 'noni') => {
    const found = game.crew.members.find(a => a.id === id);
    if (!found) throw new Error('Missing production islander: ' + id);
    return found;
  };
  const centre = (alpha = 1): { point: Vec3; yaw: number; span: number } => {
    const car = game.traffic.companionCar;
    if (selected === 'car' && car) {
      const p = car.pose, a = car.previous;
      return { point: { x: THREE.MathUtils.lerp(a.x, p.x, alpha),
        y: THREE.MathUtils.lerp(a.y, p.y, alpha) + .74 * car.scale,
        z: THREE.MathUtils.lerp(a.z, p.z, alpha) },
      yaw: a.yaw + Math.atan2(Math.sin(p.yaw - a.yaw), Math.cos(p.yaw - a.yaw)) * alpha,
      span: car.length };
    }
    const a = actor(selected === 'shop' ? 'sailor' : 'beth'), b = actor(selected === 'shop' ? 'noni' : 'skyler');
    return { point: { x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 + 1.0 * game.crew.scale,
      z: (a.position.z + b.position.z) / 2 }, yaw: a.yaw,
    span: Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) + 1.7 * game.crew.scale };
  };
  const fixedWeather = (weather: IslandWeather): IslandWeather => ({ ...weather,
    phase: lightInput.value === 'night' ? .87 : .48, cloud: .23, rain: 0, wet: 0, mist: 0, snow: 0 });
  if ('isSoftwareRenderer' in view.renderer) {
    const originalEnvironment = view.renderer.setEnvironment.bind(view.renderer);
    view.renderer.setEnvironment = (weather, key, target) => originalEnvironment(fixedWeather(weather), key, target);
  }
  view.world.setDayNight = (phase, weather) => {
    if (!weather) originalLighting(phase, weather);
    else { const chosen = fixedWeather(weather); originalLighting(chosen.phase, chosen); }
  };
  internals.atmosphere.update = (weather, camera, player, low) => originalAtmosphere(fixedWeather(weather), camera, player, low);
  internals.traffic.update = (time, alpha, camera, quality) => originalTraffic(time, alpha, camera, quality, lightInput.value === 'night');
  // Production pause hides ambient workers. Inspection freezes simulation while still showing their real models.
  internals.crew.update = (time, camera, reduced, enabled, nearBoost) => {
    if (inspecting) game.crew.step(0, time, game.goat.torso.translation(), game.water.seaLevel, true);
    originalCrew(time, camera, reduced, enabled || inspecting, nearBoost);
  };
  internals.updateCamera = (alpha, dt) => {
    if (!inspecting) { originalCamera(alpha, dt); return; }
    internals.sightActive = false;
    const at = centre(alpha), directions: Record<string, readonly [number, number, number]> = {
      front: [.86, .38, 1.1], rear: [-.86, .40, -1.1], side: [-1.2, .26, .02], high: [.65, 1.2, .86],
    };
    const distance = Math.max(5.3 * game.crew.scale, at.span * 1.5);
    target.copy(at.point); offset.set(...(directions[angleInput.value] ?? directions.front!));
    offset.normalize().multiplyScalar(distance).applyAxisAngle(THREE.Object3D.DEFAULT_UP, at.yaw);
    view.camera.position.copy(target).add(offset); view.camera.lookAt(target);
    view.camera.clearViewOffset(); view.camera.fov = 53; view.camera.updateProjectionMatrix();
    internals.cameraTarget.copy(target);
  };
  internals.updateCameraFraming = dt => { if (!inspecting) originalFraming(dt); };
  const caption = () => {
    status('title', pendingCar ? 'Preparing both passengers' : selected === 'car' ? 'Beth & Skyler · Pearl Regent GT'
      : selected === 'shop' ? 'Sailor & Noni · Metal Records' : 'Beth & Skyler · Good company');
    status('subtitle', inspecting ? `${angleInput.selectedOptions[0]?.textContent} · ${qualityInput.value} · ${lightInput.value} · ${motionInput.checked ? 'running' : 'frozen'}`
      : 'Free roam · WASD move · mouse look · E bleat · Space jump');
    status('mode', inspecting ? 'Inspection' : 'Free roam');
    internals.nextPausedRender = 0;
  };
  const placeGoat = () => {
    const at = centre(), car = game.traffic.companionCar;
    const across = selected === 'car' && car ? car.width / 2 + 1.3 * game.crew.scale : 3.4 * game.crew.scale;
    const x = at.point.x + Math.cos(at.yaw) * across, z = at.point.z - Math.sin(at.yaw) * across;
    const y = game.life.plan.navigation.surfaceAt(x, z);
    placeReviewGoat(game, { x, y, z }, -at.yaw + Math.PI * .6);
    view.characters.player.bind(game.goat); view.characters.update(0, 1);
    game.crew.step(0, game.physics.time, game.goat.torso.translation(), game.water.seaLevel, true);
  };
  const home = () => {
    const car = game.traffic.companionCar;
    if (car) { car.active = false; car.speed = car.lastStep = car.hailed = car.dwell = 0; car.body?.setEnabled(false); }
    if (game.traffic.companionState.phase === 'driving') trafficReview.companionOutings.arrive();
    game.crew.step(0, game.physics.time, game.goat.torso.translation(), game.water.seaLevel, true);
  };
  const choose = (scene: Scene) => {
    home(); pendingCar = false; selected = scene; inspecting = true;
    if (scene === 'car') {
      const car = game.traffic.companionCar;
      if (!car?.available || !game.crew.companionsReady) {
        pendingCar = true; selected = 'pair';
      } else {
        car.distance = trafficReview.companionHome;
        car.lane.sample(car.distance, car.pose); Object.assign(car.previous, car.pose);
        car.speed = car.odometer = car.lastStep = car.hailed = car.dwell = 0;
        car.braking = false; car.answeredAt = -Infinity; car.active = true;
        trafficReview.companionOutings.depart();
      }
    }
    placeGoat(); view.paused = !motionInput.checked; view.input.setActive(false);
    view.menuCoversScene = false; caption();
  };
  const play = (natural: boolean) => {
    if (natural) { home(); selected = 'pair'; sceneInput.value = 'pair'; }
    pendingCar = false; placeGoat(); inspecting = false;
    view.camera.fov = internals.currentSettings.fov; view.alignCameraForPlay();
    view.input.setActive(true); view.paused = false; motionInput.checked = hudInput.checked = true;
    view.hud.setVisible(true); caption();
  };
  sceneInput.addEventListener('change', () => choose(sceneInput.value as Scene));
  for (const input of [angleInput, lightInput]) input.addEventListener('change', caption);
  qualityInput.addEventListener('change', () => {
    view.applySettings({ ...internals.currentSettings, graphics: qualityInput.value as GraphicsQuality }); caption();
  });
  motionInput.addEventListener('change', () => { view.paused = !motionInput.checked; caption(); });
  hudInput.addEventListener('change', () => view.hud.setVisible(hudInput.checked));
  element('reset').addEventListener('click', () => choose(sceneInput.value as Scene));
  element('inspect').addEventListener('click', () => { inspecting = true; view.input.setActive(false); view.paused = !motionInput.checked; caption(); });
  element('play').addEventListener('click', () => play(false));
  element('natural').addEventListener('click', () => play(true));
  element('capture').addEventListener('click', () => { capture = true; internals.nextPausedRender = 0; });
  view.onFrame = () => {
    originalFrame?.();
    if (pendingCar && game.crew.companionsReady && game.traffic.companionCar?.available) choose('car');
    if (capture) {
      capture = false;
      view.renderer.domElement.toBlob(blob => {
        if (!blob) { faults.push('The rendered game frame could not be captured.'); return; }
        const url = URL.createObjectURL(blob), link = document.createElement('a');
        link.href = url; link.download = `companions-${selected}-${angleInput.value}-${lightInput.value}-${qualityInput.value}.png`;
        link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      }, 'image/png');
    }
    const now = performance.now(); if (now - lastDiagnostics < 400) return; lastDiagnostics = now;
    const hero = view.characters.player, valid = hero.isReady && hero.variant === 'hero' && hero.root.name === 'Gigga-Goat | rigged hero';
    status('hero', valid ? 'goat_hero.glb · ready · hero' : `${hero.variant} · ready=${hero.isReady} · legacy fallback`, valid ? 'pass' : 'fail');
    const residents = game.crew.members, ready = residents.filter(a => a.ready).length;
    status('residents', `${ready}/${residents.length} assets ready · 4 reviewed`);
    const separation = (a: 'beth' | 'sailor', b: 'skyler' | 'noni') => {
      const p = actor(a).position, q = actor(b).position;
      return (Math.hypot(p.x - q.x, p.z - q.z) / game.crew.scale).toFixed(2) + ' m apart';
    };
    status('pair-gap', actor('beth').riding ? 'Beth drives · Skyler rides' : separation('beth', 'skyler'));
    status('shop-gap', separation('sailor', 'noni'));
    const car = game.traffic.companionCar, routine = game.traffic.companionState;
    status('routine', `${routine.phase} · ${routine.outings} outings · next ${Math.ceil(routine.nextDriveIn)}s`);
    status('car-status', car ? `${car.available ? 'Loaded' : 'Loading'} · ${car.active ? 'active' : 'dormant'}` : 'Missing', car?.available ? 'pass' : 'fail');
    status('speed', car ? (car.speed / game.traffic.scale * 3.6).toFixed(1) + ' km/h' : '—');
    status('renderer', 'isSoftwareRenderer' in view.renderer ? 'Software fallback' : 'Production WebGL');
    status('geometry', `${internals.perfStats.triangles.toLocaleString()} triangles · ${internals.perfStats.drawCalls} draws`);
    element('actor-details').textContent = (['beth', 'skyler', 'sailor', 'noni'] as const).map(id => {
      const a = actor(id), visible = internals.crew.root.getObjectByName(CREW[id].name)?.visible ?? false;
      return `${CREW[id].name} [${id}]\n  ready=${a.ready} visible=${visible}\n  seated=${!!a.riding} onDuty=${a.onDuty}`;
    }).join('\n');
    status('errors', String(faults.length), faults.length ? 'fail' : 'pass');
    element('error-details').textContent = faults.length ? faults.join('\n') : 'None.';
  };
  host.querySelector<HTMLButtonElement>('[data-action="play"]')?.click();
  view.input.setActive(false);
  if (game.physics.stepCount === 0) game.step();
  view.paused = true; view.menuCoversScene = false; view.hud.setVisible(false);
  view.applySettings({ ...internals.currentSettings, graphics: 'high' });
  view.renderer.domElement.addEventListener('webglcontextlost', () => faults.push('WebGL context lost'));
  element<HTMLFieldSetElement>('controls').disabled = false;
  choose('pair');
  window.addEventListener('pagehide', () => session.dispose(), { once: true });
}

void start().catch(error => {
  console.error('Companion review could not start', error);
  status('title', 'Review could not start'); status('subtitle', String(error));
  status('errors', String(faults.length), 'fail');
});
