/** Headless geometry regression; visual acceptance still uses the visible game lab.
 * Run from the repository root:
 *   node scripts/tests/specialty-wheel-contact.mjs
 *   node scripts/tests/specialty-wheel-contact.mjs --fallback
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createServer } from 'vite';

const fallback = process.argv.includes('--fallback');
const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom' });
const previousDocument = globalThis.document;
let visuals;
try {
  const { TrafficVisuals } = await server.ssrLoadModule('/src/world/visual-traffic.ts');
  const { IslandTraffic } = await server.ssrLoadModule('/src/core/IslandTraffic.ts');
  const { generateIsland } = await server.ssrLoadModule('/src/world/island.ts');
  const traffic = new IslandTraffic(generateIsland({ seed: 'billy-isle', resolution: 193 }), []);
  // Construct without a DOM, preventing asynchronous browser asset loads. The
  // install path below is the production one. Canvas drawing does not affect
  // any wheel geometry, so a minimal context is sufficient for printed plates.
  visuals = new TrafficVisuals(traffic);
  const context = new Proxy({ createRadialGradient: () => ({ addColorStop() {} }) }, {
    get: (target, key) => target[key] ?? (() => {}),
  });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  const loader = new GLTFLoader().register(() => ({
    name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(new THREE.Texture()),
  }));
  const load = async path => {
    const bytes = readFileSync(path);
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  };
  const fleet = fallback ? undefined : await load('public/assets/island-traffic/fleet.glb');
  const donors = new Map();
  for (const car of traffic.vehicles) {
    let donor = fleet?.scene.children.find(node => node.userData.fleetModel === car.service.model);
    if (fallback) {
      if (!donors.has(car.service.model)) donors.set(car.service.model,
        (await load('public/assets/library/kenney/car-kit/' + car.service.model + '.glb')).scene);
      donor = donors.get(car.service.model);
    }
    if (!donor) throw new Error('Missing donor: ' + car.service.model);
    visuals.install(car, donor);
  }
  const point = new THREE.Vector3(), eye = new THREE.Vector3();
  const results = [];
  for (const rig of visuals.rigs) {
    if (!rig.car.service.specialty) continue;
    const car = rig.car;
    const saved = { pose: { ...car.pose }, previous: { ...car.previous }, active: car.active,
      odometer: car.odometer, lastStep: car.lastStep };
    const samples = [{ label: 'current', pose: saved.pose }, ...['pitch', 'roll', 'curvature'].map(key => ({
      label: key, pose: car.lane.poses.reduce((a, b) => Math.abs(a[key]) > Math.abs(b[key]) ? a : b),
    }))];
    const wheels = rig.wheels.filter(wheel => {
      let node = wheel.node;
      while (node) { if (node === rig.near) return true; node = node.parent; }
      return false;
    });
    let maximum = 0, worstSample;
    try {
      car.active = true;
      for (const sample of samples) for (const travel of [0, .37, 1.13]) {
        Object.assign(car.pose, sample.pose);
        Object.assign(car.previous, sample.pose);
        car.odometer = travel * car.scale;
        car.lastStep = 0;
        eye.set(car.pose.x + 5, car.pose.y + 2, car.pose.z);
        visuals.update(1, 1, eye, 'high', false);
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
          if (!Number.isFinite(error) || error > maximum) {
            maximum = Number.isFinite(error) ? error : Infinity;
            worstSample = { pose: sample.label, wheel: index + 1, travel, signedErrorMetres: lowest };
          }
        }
      }
    } finally {
      Object.assign(car.pose, saved.pose);
      Object.assign(car.previous, saved.previous);
      car.active = saved.active;
      car.odometer = saved.odometer;
      car.lastStep = saved.lastStep;
    }
    const expectedWheels = car.service.specialty === 'lawnmageddon' ? 6 : 4;
    results.push({ id: car.service.specialty, wheels: wheels.length, mountedWheels: rig.wheels.length,
      expectedWheels, samples: samples.length * 3, maxErrorMetres: Number.isFinite(maximum) ? maximum : null,
      worstSample, passed: wheels.length === expectedWheels && Number.isFinite(maximum) && maximum < .025 });
  }
  const sourceHashes = Object.fromEntries([
    'src/world/visual-traffic.ts', 'src/world/specialty-vehicle-models.ts', 'src/core/specialty-vehicles.ts',
  ].map(path => [path, createHash('sha256').update(readFileSync(path)).digest('hex')]));
  const passed = results.length === 5 && results.every(result => result.passed);
  console.log(JSON.stringify({ donor: fallback ? 'original Car Kit fallback' : 'optimized fleet.glb',
    seed: 'billy-isle', resolution: 193, limitMetres: .025, sourceHashes, passed, results }, null, 2));
  if (!passed) process.exitCode = 1;
} finally {
  visuals?.dispose();
  if (previousDocument === undefined) delete globalThis.document;
  else globalThis.document = previousDocument;
  await server.close();
}
