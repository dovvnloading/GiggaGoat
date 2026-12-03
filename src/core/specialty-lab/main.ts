/** Visible, UI-driven review of the real game. Overrides never leave this entrypoint. */
import * as THREE from 'three';
import { bootGame } from '../boot';
import { placeReviewGoat } from './place-review-goat';
import type { FramePerformance } from '../GameHud';
import type { TrafficVehicle } from '../IslandTraffic';
import type { GraphicsQuality } from '../GraphicsQuality';
import type { GameSettings } from '../Persistence';
import type { SpecialtyVehicleId } from '../specialty-vehicles';
import type { TrafficVisuals } from '../../world/visual-traffic';
import type { IslandWeather } from '../../world/island-weather';
import type { Vec3 } from '../../physics';

type Selection = SpecialtyVehicleId | 'standard';
interface ReviewRig {
  car: TrafficVehicle;
  root: THREE.Group;
  near: THREE.Object3D;
  wheels: { node: THREE.Object3D; radius: number }[];
}
interface TyreMeasurement {
  vehicle: string;
  specialty: SpecialtyVehicleId | null;
  wheels: number;
  mountedWheels: number;
  expectedWheels: number;
  samples: number;
  maxErrorMetres: number | null;
  worstSample: string;
  passed: boolean;
}
/** Narrow access to production presentation hooks, confined to this review entrypoint. */
interface ReviewView {
  updateCamera(alpha: number, dt: number): void;
  updateCameraFraming(dt: number): void;
  cameraTarget: THREE.Vector3;
  currentSettings: GameSettings;
  perfStats: FramePerformance;
  nextPausedRender: number;
  traffic: TrafficVisuals;
  atmosphere: { update(weather: IslandWeather, camera: THREE.Vector3, player: Vec3, low: boolean): void };
}
const element = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error('Missing review control: ' + id);
  return found as T;
};
const host = element<HTMLDivElement>('app');
const vehicleInput = element<HTMLSelectElement>('vehicle');
const angleInput = element<HTMLSelectElement>('angle');
const distanceInput = element<HTMLSelectElement>('distance');
const lightingInput = element<HTMLSelectElement>('lighting');
const qualityInput = element<HTMLSelectElement>('quality');
const motionInput = element<HTMLInputElement>('motion');
const hudInput = element<HTMLInputElement>('hud');
const status = (id: string, text: string, state?: 'pass' | 'fail'): void => {
  const node = element(id);
  node.textContent = text;
  if (state) node.dataset.state = state;
  else delete node.dataset.state;
};
const faults: string[] = [];
const warnings: string[] = [];
window.addEventListener('error', event => { faults.push(event.message || 'Resource load failure'); });
window.addEventListener('unhandledrejection', event => { faults.push(String(event.reason)); });
for (const [name, entries] of [['error', faults], ['warn', warnings]] as const) {
  const original = console[name];
  console[name] = (...values: unknown[]) => {
    if (entries.length < 1000) entries.push(values.map(String).join(' '));
    original.apply(console, values);
  };
}

function download(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function start(): Promise<void> {
  const session = await bootGame(host);
  const { game, view } = session;
  const traffic = game.traffic;
  const internals = view as unknown as ReviewView;
  const originalCamera = internals.updateCamera.bind(view);
  const originalFraming = internals.updateCameraFraming.bind(view);
  const originalLighting = view.world.setDayNight.bind(view.world);
  const originalTrafficUpdate = internals.traffic.update.bind(internals.traffic);
  const originalAtmosphere = internals.atmosphere.update.bind(internals.atmosphere);
  const originalFrame = view.onFrame;
  let inspecting = true;
  let selected: TrafficVehicle | undefined;
  let pendingSelection: Selection | undefined = 'starfall';
  let captureFrame = false;
  let lastDiagnostics = -Infinity;
  let lastSelectionTry = -Infinity;
  const target = new THREE.Vector3();
  const cameraOffset = new THREE.Vector3();
  const observations: object[] = [];
  let tyreMeasurements: TyreMeasurement[] | undefined;
  let tyreAttempted = false;
  let measuringTyres = false;
  const tyreButton = element<HTMLButtonElement>('tyres');
  const rigs = (internals.traffic as unknown as { rigs: ReviewRig[] }).rigs;
  const fleetReady = () => internals.traffic.root.userData.ready === true &&
    view.characters.player.isReady && view.characters.player.variant === 'hero' &&
    traffic.vehicles.every(car => car.available) && rigs.length === traffic.vehicles.length;
  const fixedWeather = (weather: IslandWeather): IslandWeather => lightingInput.value === 'natural' ? weather : {
    ...weather, phase: lightingInput.value === 'night' ? .87 : lightingInput.value === 'dusk' ? .72 : .48,
    cloud: .23, rain: 0, wet: 0, mist: 0, snow: 0,
  };
  view.world.setDayNight = (phase, weather) => {
    if (!weather || lightingInput.value === 'natural') originalLighting(phase, weather);
    else { const chosen = fixedWeather(weather); originalLighting(chosen.phase, chosen); }
  };
  internals.atmosphere.update = (weather, camera, player, low) => originalAtmosphere(fixedWeather(weather), camera, player, low);
  internals.traffic.update = (time, alpha, camera, quality, night) => originalTrafficUpdate(time, alpha, camera, quality,
    lightingInput.value === 'natural' ? night : lightingInput.value === 'night');
  internals.updateCamera = (alpha, dt) => {
    if (!inspecting || !selected) { originalCamera(alpha, dt); return; }
    const p = selected.pose, previous = selected.previous;
    const x = THREE.MathUtils.lerp(previous.x, p.x, alpha);
    const y = THREE.MathUtils.lerp(previous.y, p.y, alpha);
    const z = THREE.MathUtils.lerp(previous.z, p.z, alpha);
    const yaw = previous.yaw + Math.atan2(Math.sin(p.yaw - previous.yaw), Math.cos(p.yaw - previous.yaw)) * alpha;
    const directions: Record<string, readonly [number, number, number]> = {
      front: [.74, .30, .92], rear: [-.78, .32, -.96],
      left: [-1.2, .18, .025], right: [1.2, .18, .025], top: [.73, 1.15, .86],
    };
    const direction = directions[angleInput.value] ?? directions.front!;
    const baseDistance = Math.max(5.5 * traffic.scale, selected.length * 1.48, selected.height * 2.5);
    const distance = distanceInput.value === 'far' ? Math.max(47 * traffic.scale, baseDistance * 5.2)
      : distanceInput.value === 'street' ? baseDistance * 1.8 : baseDistance;
    target.set(x, y + selected.height * .48, z);
    cameraOffset.set(...direction).normalize().multiplyScalar(distance);
    cameraOffset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
    view.camera.position.copy(target).add(cameraOffset);
    view.camera.lookAt(target);
    view.camera.clearViewOffset();
    view.camera.fov = 55;
    view.camera.updateProjectionMatrix();
    internals.cameraTarget.copy(target);
  };
  internals.updateCameraFraming = dt => { if (!inspecting) originalFraming(dt); };

  const updateCaption = (): void => {
    status('title', selected?.service.name ?? 'Billy Isle · natural traffic');
    status('subtitle', inspecting
      ? `${selected?.service.origin ?? 'island'} road · ${angleInput.selectedOptions[0]?.textContent} · ${lightingInput.selectedOptions[0]?.textContent} · ${qualityInput.value}`
      : 'Free roam · WASD move · mouse look · E bleat · Space jump');
    status('mode', inspecting ? 'Inspection' : 'Free roam');
  };
  const placeGoat = (crossing = false): void => {
    if (!selected) return;
    const p = selected.pose;
    if (crossing) {
      const ahead = selected.lane.sample(selected.distance + Math.max(13 * traffic.scale, selected.length * 2.2), { ...p });
      placeReviewGoat(game, { x: ahead.x, y: ahead.y, z: ahead.z }, -p.yaw);
    } else {
      const across = selected.width * .5 + 1.25 * traffic.scale;
      const along = -selected.length * .25;
      const x = p.x + Math.cos(p.yaw) * across + Math.sin(p.yaw) * along;
      const z = p.z - Math.sin(p.yaw) * across + Math.cos(p.yaw) * along;
      placeReviewGoat(game, { x, y: selected.lane.ground(x, z), z }, -p.yaw + Math.PI * .6);
    }
    // Keep the loaded hero and physical bodies, but clear a previous jump,
    // one-shot or ragdoll blend before taking an immediately paused frame.
    view.characters.player.bind(game.goat);
    view.characters.update(0, 1);
    internals.nextPausedRender = 0;
  };
  const choose = (id: Selection): void => {
    if (id === 'standard') {
      traffic.previewSpecialty(undefined);
      selected = traffic.vehicles.find(car => !car.service.specialty && car.service.model === 'sedan-sports' && car.available);
    } else selected = traffic.previewSpecialty(id);
    if (!selected) { pendingSelection = id; return; }
    pendingSelection = undefined;
    inspecting = true;
    placeGoat();
    view.paused = !motionInput.checked;
    view.input.setActive(false);
    view.menuCoversScene = false;
    updateCaption();
    observations.push({ action: 'select', vehicle: id, time: game.physics.time, pose: { ...selected.pose } });
  };
  const play = (crossing = false): void => {
    if (!selected) return;
    placeGoat(crossing);
    inspecting = false;
    view.camera.fov = internals.currentSettings.fov;
    view.alignCameraForPlay();
    view.input.setActive(true);
    view.paused = false;
    motionInput.checked = true;
    hudInput.checked = true;
    view.hud.setVisible(true);
    updateCaption();
  };

  tyreButton.addEventListener('click', () => {
    if (measuringTyres) return;
    if (!fleetReady()) { status('tyre-result', 'WAIT · fleet and hero must finish loading', 'fail'); return; }
    const wasPaused = view.paused;
    tyreAttempted = true;
    measuringTyres = true;
    tyreButton.disabled = true;
    view.paused = true;
    status('tyre-result', 'Measuring actual tyre vertices…');
    // Let the visible progress message paint before this bounded, synchronous
    // geometry probe. No simulation tick runs while poses are borrowed.
    requestAnimationFrame(() => {
      const point = new THREE.Vector3(), eye = new THREE.Vector3();
      const results: TyreMeasurement[] = [];
      try {
        for (const rig of rigs) {
          const car = rig.car;
          const saved = { pose: { ...car.pose }, previous: { ...car.previous }, active: car.active,
            odometer: car.odometer, lastStep: car.lastStep };
          const wheels = rig.wheels.filter(wheel => {
            let node: THREE.Object3D | null = wheel.node;
            while (node) { if (node === rig.near) return true; node = node.parent; }
            return false;
          });
          const expectedWheels = car.service.specialty === 'lawnmageddon' ? 6 : 4;
          const samples = [{ name: 'current', pose: saved.pose },
            ...(['pitch', 'roll', 'curvature'] as const).map(key => ({ name: key,
              pose: car.lane.poses.reduce((a, b) => Math.abs(a[key]) > Math.abs(b[key]) ? a : b) }))];
          let maxError = 0, worstSample = '', measured = 0;
          try {
            car.active = true;
            for (const sample of samples) for (const travel of [0, .37, 1.13]) {
              Object.assign(car.pose, sample.pose);
              Object.assign(car.previous, sample.pose);
              car.odometer = saved.odometer + travel * car.scale;
              car.lastStep = 0;
              eye.set(sample.pose.x + 5 * traffic.scale, sample.pose.y + 2 * traffic.scale, sample.pose.z);
              originalTrafficUpdate(game.physics.time, 1, eye, 'high', false);
              rig.root.updateWorldMatrix(true, true);
              for (const [index, wheel] of wheels.entries()) {
                let lowest = Infinity;
                wheel.node.traverse(part => {
                  if (!(part instanceof THREE.Mesh)) return;
                  const positions = part.geometry.getAttribute('position');
                  for (let vertex = 0; vertex < positions.count; vertex++) {
                    point.fromBufferAttribute(positions, vertex).applyMatrix4(part.matrixWorld);
                    const gap = point.y - car.lane.ground(point.x, point.z);
                    if (!Number.isFinite(gap)) { lowest = Number.NaN; break; }
                    lowest = Math.min(lowest, gap);
                  }
                });
                const error = Math.abs(lowest);
                if (!Number.isFinite(error) || error > maxError) {
                  maxError = Number.isFinite(error) ? error : Infinity;
                  worstSample = `${sample.name}, wheel ${index + 1}, travel +${travel}m`;
                }
              }
              measured++;
            }
          } finally {
            Object.assign(car.pose, saved.pose);
            Object.assign(car.previous, saved.previous);
            car.active = saved.active;
            car.odometer = saved.odometer;
            car.lastStep = saved.lastStep;
          }
          results.push({ vehicle: car.service.name, specialty: car.service.specialty ?? null,
            wheels: wheels.length, mountedWheels: rig.wheels.length, expectedWheels, samples: measured,
            maxErrorMetres: Number.isFinite(maxError) ? maxError : null, worstSample,
            passed: wheels.length === expectedWheels && Number.isFinite(maxError) && maxError < .025 });
        }
        tyreMeasurements = results;
        const passed = results.every(result => result.passed);
        const maximum = Math.max(...results.map(result => result.maxErrorMetres ?? Infinity));
        status('tyre-result', `${passed ? 'PASS' : 'FAIL'} · ${results.filter(result => result.passed).length}/${results.length} · ${Number.isFinite(maximum) ? (maximum * 1000).toFixed(1) + ' mm' : 'invalid geometry'}`,
          passed ? 'pass' : 'fail');
        element('tyre-details').textContent = JSON.stringify({
          limitMetres: .025,
          method: 'Actual near-LOD wheel vertices against production lane ground; current and worst pitch/roll/curvature, at three rolling phases.',
          vehicles: results,
        }, null, 2);
      } catch (error) {
        status('tyre-result', 'FAIL · ' + String(error), 'fail');
        element('tyre-details').textContent = String(error);
      } finally {
        originalTrafficUpdate(game.physics.time, game.physics.alpha, view.camera.position,
          qualityInput.value as GraphicsQuality, lightingInput.value === 'night');
        view.paused = wasPaused;
        internals.nextPausedRender = 0;
        measuringTyres = false;
        tyreButton.disabled = !fleetReady();
      }
    });
  });

  vehicleInput.addEventListener('change', () => choose(vehicleInput.value as Selection));
  for (const input of [angleInput, distanceInput, lightingInput]) input.addEventListener('change', updateCaption);
  qualityInput.addEventListener('change', () => {
    view.applySettings({ ...internals.currentSettings, graphics: qualityInput.value as GraphicsQuality });
    updateCaption();
  });
  motionInput.addEventListener('change', () => { view.paused = !motionInput.checked; });
  hudInput.addEventListener('change', () => { view.hud.setVisible(hudInput.checked); });
  element('home').addEventListener('click', () => choose(vehicleInput.value as Selection));
  element('inspect').addEventListener('click', () => {
    if (!selected) { choose(vehicleInput.value as Selection); return; }
    inspecting = true;
    view.input.setActive(false);
    view.paused = !motionInput.checked;
    updateCaption();
  });
  element('play').addEventListener('click', () => play());
  element('crossing').addEventListener('click', () => play(true));
  element('natural').addEventListener('click', () => {
    traffic.previewSpecialty(undefined);
    pendingSelection = undefined;
    selected = undefined;
    inspecting = false;
    view.alignCameraForPlay();
    view.input.setActive(true);
    view.paused = false;
    motionInput.checked = true;
    hudInput.checked = true;
    view.hud.setVisible(true);
    updateCaption();
  });
  element('capture').addEventListener('click', () => {
    captureFrame = true;
    // A paused view also calls onFrame on throttled ticks; force an actual draw
    // before reading a WebGL canvas with preserveDrawingBuffer disabled.
    internals.nextPausedRender = 0;
  });

  const snapshot = () => ({
    source: 'Production Game and GameView; explicit lab camera, lighting and specialty selection',
    seed: game.island.seed,
    simulationTime: game.physics.time,
    authoredGoat: { ready: view.characters.player.isReady, variant: view.characters.player.variant, root: view.characters.player.root.name },
    goatSupport: { grounded: game.goat.locomotion.grounded, pose: game.goat.pose,
      torso: { ...game.goat.torso.translation() }, ground: game.goat.locomotion.groundHit ? {
        point: { ...game.goat.locomotion.groundHit.point }, normal: { ...game.goat.locomotion.groundHit.normal },
        distance: game.goat.locomotion.groundHit.distance,
      } : null },
    specialtyState: traffic.specialtyState,
    tyreMeasurements,
    selected: selected ? { name: selected.service.name, id: selected.service.specialty ?? 'standard',
      available: selected.available, active: selected.active, speed: selected.speed,
      dimensions: [selected.width, selected.height, selected.length], pose: { ...selected.pose },
      colliderEnabled: selected.body?.isEnabled() ?? false } : null,
    review: { inspecting, angle: angleInput.value, distance: distanceInput.value, lighting: lightingInput.value,
      running: motionInput.checked, quality: qualityInput.value },
    render: { ...internals.perfStats, canvas: [view.renderer.domElement.width, view.renderer.domElement.height],
      software: 'isSoftwareRenderer' in view.renderer },
    errors: [...faults], warnings: [...warnings], observations: [...observations], notes: element<HTMLTextAreaElement>('notes').value,
    caution: 'Frame timing is diagnostic CPU/browser data, not proof of hardware-GPU or presented-frame performance.',
  });
  element('report').addEventListener('click', () => download('specialty-vehicle-review.json',
    new Blob([JSON.stringify(snapshot(), null, 2) + '\n'], { type: 'application/json' })));

  view.onFrame = () => {
    originalFrame?.();
    const now = performance.now();
    if (pendingSelection && now - lastSelectionTry > 700) {
      lastSelectionTry = now;
      choose(pendingSelection);
    }
    if (captureFrame) {
      captureFrame = false;
      const filename = `specialty-${selected?.service.specialty ?? 'standard'}-${angleInput.value}-${lightingInput.value}-${qualityInput.value}.png`;
      view.renderer.domElement.toBlob(blob => { if (blob) download(filename, blob); }, 'image/png');
    }
    if (now - lastDiagnostics < 500) return;
    lastDiagnostics = now;
    const hero = view.characters.player;
    const ready = hero.isReady && hero.variant === 'hero' && hero.root.name === 'Gigga-Goat | rigged hero';
    status('hero', ready ? 'goat_hero.glb · animated' : 'WAIT · legacy fallback', ready ? 'pass' : 'fail');
    const support = game.goat.locomotion;
    status('ground', support.grounded ? `${game.goat.pose} · grounded` : `${game.goat.pose} · airborne`,
      inspecting && view.paused ? support.grounded && game.goat.pose === 'stand' ? 'pass' : 'fail' : undefined);
    status('model', selected ? `${selected.available ? 'Loaded' : 'Loading'} · ${selected.active ? 'active' : 'dormant'}` : 'Natural schedule',
      selected ? selected.available ? 'pass' : 'fail' : undefined);
    status('speed', selected ? `${(selected.speed * 3.6).toFixed(1)} km/h` : '—');
    const scheduled = traffic.specialtyState;
    status('active', `${scheduled.active.length} active · ${scheduled.preview ? 'QA override' : 'natural'}`);
    const perf = internals.perfStats;
    status('triangles', `${perf.triangles.toLocaleString()} / ${perf.triangleBudget.toLocaleString()}`,
      perf.triangles <= perf.triangleBudget ? 'pass' : 'fail');
    status('calls', String(perf.drawCalls));
    status('renderer', 'isSoftwareRenderer' in view.renderer ? 'Software fallback' : 'WebGL · production');
    status('errors', String(faults.length), faults.length ? 'fail' : 'pass');
    tyreButton.disabled = measuringTyres || !fleetReady();
    if (!tyreAttempted && !measuringTyres) status('tyre-result', fleetReady() ? 'Ready · not measured' : 'Waiting for all assets');
  };

  // Enter ordinary Free Roam once, then let the visible lab controls own review framing.
  host.querySelector<HTMLButtonElement>('[data-action="play"]')?.click();
  view.input.setActive(false);
  // Rapier builds its spatial query index on the first ordinary fixed tick.
  // Warm it once before pausing; later inspection teleports advance no time.
  if (game.physics.stepCount === 0) game.step();
  view.paused = true;
  view.menuCoversScene = false;
  view.hud.setVisible(false);
  view.applySettings({ ...internals.currentSettings, graphics: 'high' });
  view.renderer.domElement.addEventListener('webglcontextlost', () => faults.push('WebGL context lost'));
  element<HTMLFieldSetElement>('controls').disabled = false;
  choose('starfall');
  window.addEventListener('pagehide', () => session.dispose(), { once: true });
}

void start().catch(error => {
  console.error('Specialty vehicle review could not start', error);
  faults.push(String(error));
  status('title', 'Review could not start');
  status('subtitle', String(error));
  status('errors', String(faults.length), 'fail');
});
