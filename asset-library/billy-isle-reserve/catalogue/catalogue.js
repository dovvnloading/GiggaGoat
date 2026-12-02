/* Local, inspection-only catalogue. No game imports, runtime registration or CDN. */
const $ = (id) => document.getElementById(id);
const families = {
  hoofington: 'Hoofington', downtown: 'Downtown', boardwalk: 'Baa-ardwalk',
  harbor: 'Harbour & keeper', works: 'Yard & dam', wilds: 'Pines & mountain',
};
const number = new Intl.NumberFormat('en');
const formatBytes = (bytes) => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MiB` : `${Math.round(bytes / 1024)} KiB`;
const localPath = (path) => `/${String(path).split('/').map(encodeURIComponent).join('/')}`;
const icon3D = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m3 6 7-4 7 4v8l-7 4-7-4V6Z"/><path d="m3 6 7 4 7-4M10 10v8"/></svg>';
let assets = [], filtered = [], selectedFamily = 'all', current = null;
let lastFocus = null, requestSerial = 0;
let renderer, scene, camera, controls, loader, THREE, model, ground, raf;
let viewerReady = false, viewerFailed = false, spinning = false, wireframe = false;
let center, radius = 1, previousTime = 0;
const modal = $('inspector');

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
function assetButton(asset, featured = false) {
  const button = element('button', featured ? 'hero-pick' : 'card');
  button.type = 'button';
  button.setAttribute('aria-label', `Inspect ${asset.name}, ${families[asset.family] || asset.family}, ${number.format(asset.triangles)} triangles`);
  const img = element('img');
  img.src = localPath(asset.thumbnail);
  img.alt = asset.name;
  img.loading = featured ? 'eager' : 'lazy';
  img.decoding = 'async';
  img.addEventListener('error', () => {
    img.removeAttribute('src');
    img.alt = `Preview not available for ${asset.name}`;
  }, { once: true });
  if (featured) {
    button.append(img, element('span', '', asset.name));
  } else {
    const image = element('div', 'card-image');
    const inspect = element('span', 'inspect');
    inspect.innerHTML = `${icon3D} Inspect mesh`;
    image.append(img, inspect);
    const info = element('div', 'card-info');
    const meta = element('div', 'card-meta');
    meta.append(element('span', '', `${number.format(asset.triangles)} tris · ${formatBytes(asset.bytes)}`), element('span', 'format', 'GLB'));
    info.append(element('div', 'card-family', families[asset.family] || asset.family), element('h3', '', asset.name), meta);
    button.append(image, info);
  }
  button.addEventListener('click', () => openAsset(asset));
  return button;
}
function updateFilters() {
  const container = $('filters');
  container.replaceChildren();
  for (const [key, title] of [['all', 'All meshes'], ...Object.entries(families)]) {
    const count = key === 'all' ? assets.length : assets.filter((a) => a.family === key).length;
    if (!count) continue;
    const button = element('button', 'family');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(key === selectedFamily));
    button.append(document.createTextNode(title), element('b', '', count));
    button.addEventListener('click', () => {
      selectedFamily = key;
      updateFilters();
      updateGrid();
      // Preserve keyboard focus when the filter controls are rebuilt.
      [...container.querySelectorAll('button')].find((b) => b.getAttribute('aria-pressed') === 'true')?.focus({ preventScroll: true });
    });
    container.append(button);
  }
  container.append(element('span', 'view-note', 'Click a mesh to take a closer look ↗'));
}
function updateGrid() {
  const query = $('search').value.toLocaleLowerCase().trim();
  const tokens = query.split(/\s+/).filter(Boolean);
  filtered = assets.filter((a) => {
    const haystack = [a.id, a.name, a.description, families[a.family], ...(a.tags || [])].join(' ').toLocaleLowerCase();
    return (selectedFamily === 'all' || a.family === selectedFamily) && tokens.every((q) => haystack.includes(q));
  });
  const sort = $('sort').value;
  filtered.sort((a, b) => sort === 'detail' ? b.triangles - a.triangles : sort === 'light' ? a.triangles - b.triangles : sort === 'size' ? Math.max(...b.dimensions_m) - Math.max(...a.dimensions_m) : a.name.localeCompare(b.name));
  $('result-count').textContent = `${filtered.length} of ${assets.length}`;
  const grid = $('grid');
  grid.replaceChildren();
  if (!filtered.length) {
    const empty = element('div', 'empty');
    const reset = element('button', 'pill-button', 'Clear filters');
    reset.addEventListener('click', () => { $('search').value = ''; selectedFamily = 'all'; updateFilters(); updateGrid(); $('search').focus(); });
    empty.append(element('h3', '', 'Nothing on this shelf yet.'), element('p', '', 'Try a broader search or another district.'), reset);
    grid.append(empty);
  } else {
    const fragment = document.createDocumentFragment();
    filtered.forEach((a) => fragment.append(assetButton(a)));
    grid.append(fragment);
  }
}
function populateDetails(asset) {
  $('asset-title').textContent = asset.name;
  $('asset-family').textContent = `${families[asset.family] || asset.family} · Billy Isle Reserve`;
  $('asset-description').textContent = asset.description;
  $('metric-tris').textContent = number.format(asset.triangles);
  $('metric-mats').textContent = number.format(asset.materials);
  $('metric-bytes').textContent = formatBytes(asset.bytes);
  $('metric-verts').textContent = number.format(asset.vertices);
  $('metric-dims').textContent = asset.dimensions_m.map((d) => `${Number(d).toFixed(2)}`).join(' × ') + ' m';
  $('asset-tags').replaceChildren(...(asset.tags || []).map((tag) => element('span', 'tag', tag)));
  $('download').href = localPath(asset.path);
  $('download').download = `${asset.id}.glb`;
  $('source-link').href = localPath(asset.source);
  $('blend-link').href = `/editable/${encodeURIComponent(asset.family)}.blend`;
  $('blend-link').download = `${asset.family}.blend`;
  $('asset-id').textContent = asset.id;
  const index = filtered.findIndex((a) => a.id === asset.id);
  $('asset-position').textContent = index >= 0 ? `${index + 1} / ${filtered.length}` : 'Featured asset';
  $('previous').disabled = index < 1;
  $('next').disabled = index < 0 || index >= filtered.length - 1;
  $('fallback').src = localPath(asset.thumbnail);
  $('fallback').alt = `Rendered studio preview of ${asset.name}`;
  $('fallback').hidden = false;
}
function setStatus(text) { $('viewer-status').textContent = text; }
function setViewerButtons(enabled) {
  document.querySelectorAll('.viewer-toolbar button').forEach((b) => { b.disabled = !enabled; });
}
async function openAsset(asset) {
  const serial = ++requestSerial;
  current = asset;
  if (!modal.open) {
    lastFocus = document.activeElement;
    modal.showModal();
    document.body.style.overflow = 'hidden';
  }
  spinning = false;
  wireframe = false;
  $('turntable').setAttribute('aria-pressed', 'false');
  $('wireframe').setAttribute('aria-pressed', 'false');
  populateDetails(asset);
  setViewerButtons(false);
  setStatus('Loading 3D mesh…');
  if (model) { scene.remove(model); dispose(model); model = null; }
  if (ground) { scene.remove(ground); dispose(ground); ground = null; }
  try {
    await initializeViewer();
    if (serial !== requestSerial || !modal.open) return;
    const gltf = await loader.loadAsync(localPath(asset.path));
    if (serial !== requestSerial || !modal.open) { dispose(gltf.scene); return; }
    model = gltf.scene;
    model.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true; node.receiveShadow = true;
        for (const mat of Array.isArray(node.material) ? node.material : [node.material]) mat.wireframe = false;
      }
    });
    scene.add(model);
    const bounds = new THREE.Box3().setFromObject(model);
    center = bounds.getCenter(new THREE.Vector3());
    radius = Math.max(bounds.getBoundingSphere(new THREE.Sphere()).radius, 0.05);
    const groundMaterial = new THREE.ShadowMaterial({ opacity: .17 });
    ground = new THREE.Mesh(new THREE.PlaneGeometry(radius * 12, radius * 12), groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(center.x, bounds.min.y - .006, center.z);
    ground.receiveShadow = true;
    scene.add(ground);
    const key = scene.getObjectByName('key');
    key.position.set(center.x + radius * 3, center.y + radius * 6, center.z + radius * 4);
    key.target.position.copy(center);
    key.shadow.camera.left = key.shadow.camera.bottom = -radius * 2;
    key.shadow.camera.right = key.shadow.camera.top = radius * 2;
    key.shadow.camera.near = .01; key.shadow.camera.far = radius * 20;
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = radius * .004;
    camera.near = Math.max(radius / 500, .001);
    camera.far = radius * 200;
    controls.minDistance = radius * .35;
    controls.maxDistance = radius * 12;
    resize();
    setView('perspective');
    $('fallback').hidden = true;
    $('viewport').classList.remove('photo-only');
    setViewerButtons(true);
    setStatus('Interactive mesh · Drag to orbit');
    startLoop();
  } catch (error) {
    if (serial !== requestSerial || !modal.open) return;
    $('fallback').hidden = false;
    $('viewport').classList.add('photo-only');
    setViewerButtons(false);
    setStatus(viewerFailed ? '3D unavailable here · Studio preview shown' : 'Mesh could not load · Studio preview shown');
    console.warn('Reserve viewer:', error.message);
  }
}
let initialization;
async function initializeViewer() {
  if (viewerReady) return;
  if (viewerFailed) throw new Error('WebGL renderer unavailable');
  if (initialization) return initialization;
  initialization = (async () => {
    try {
      const [three, orbit, gltf] = await Promise.all([
        import('three'), import('three/addons/controls/OrbitControls.js'), import('three/addons/loaders/GLTFLoader.js'),
      ]);
      THREE = three;
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.setAttribute('aria-label', 'Interactive 3D mesh. Drag to orbit, scroll to zoom. Camera view buttons are below.');
      renderer.domElement.setAttribute('role', 'img');
      renderer.domElement.tabIndex = 0;
      $('viewport').prepend(renderer.domElement);
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(37, 1, .01, 1000);
      controls = new orbit.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true; controls.dampingFactor = .09;
      controls.rotateSpeed = .7;
      scene.add(new THREE.HemisphereLight(0xe3efff, 0xc2b793, 2.6));
      const key = new THREE.DirectionalLight(0xffeed4, 3.4);
      key.name = 'key'; key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      scene.add(key, key.target);
      const rim = new THREE.DirectionalLight(0xd3e8ff, 1.4);
      rim.position.set(-4, 3, -4); scene.add(rim);
      loader = new gltf.GLTFLoader();
      new ResizeObserver(resize).observe($('viewport'));
      renderer.domElement.addEventListener('webglcontextlost', (event) => {
        event.preventDefault(); viewerFailed = true; viewerReady = false;
        cancelAnimationFrame(raf); raf = null;
        $('fallback').hidden = false; $('viewport').classList.add('photo-only');
        setViewerButtons(false); setStatus('3D context lost · Studio preview shown');
      });
      viewerReady = true;
    } catch (error) {
      viewerFailed = true;
      renderer?.domElement?.remove();
      throw error;
    }
  })();
  return initialization;
}
function fitDistance(aspect = camera.aspect) {
  const angle = THREE.MathUtils.degToRad(camera.fov / 2);
  const horizontalAngle = Math.atan(Math.tan(angle) * aspect);
  return radius / Math.sin(Math.min(angle, horizontalAngle)) * 1.13;
}
function flushDamping() {
  // OrbitControls consumes and clears pending rotation/pan deltas when damping
  // is disabled. Flush before positioning so a preset cannot inherit drift.
  const damping = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = damping;
}
function resize() {
  if (!renderer || !camera) return;
  const { width, height } = $('viewport').getBoundingClientRect();
  if (width <= 0 || height <= 0) return;
  const nextAspect = width / height;
  const previousAspect = camera.aspect;
  renderer.setSize(width, height, false);
  if (model && controls && Math.abs(previousAspect - nextAspect) > .0001) {
    // Preserve the user's viewing direction, pan and relative zoom while the
    // limiting frustum dimension changes, e.g. rotating a phone in the dialog.
    flushDamping();
    const ratio = fitDistance(nextAspect) / fitDistance(previousAspect);
    camera.position.sub(controls.target).multiplyScalar(ratio).add(controls.target);
    controls.update();
  }
  camera.aspect = nextAspect;
  camera.updateProjectionMatrix();
}
function setView(view) {
  if (!model || !viewerReady) return;
  flushDamping();
  const distance = fitDistance();
  const directions = {
    perspective: [1.35, .95, 1.7], front: [0, .02, 1], side: [1, .02, 0], back: [0, .02, -1], top: [0, 1, .0001],
  };
  // Keep the Y-up axis used when OrbitControls cached its orbit quaternion.
  // The top direction's tiny Z offset avoids a singular look-at orientation.
  camera.up.set(0, 1, 0);
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(...directions[view]).normalize().multiplyScalar(distance));
  camera.updateProjectionMatrix(); controls.update();
  document.querySelectorAll('[data-view]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
}
function startLoop() {
  if (raf) return;
  previousTime = performance.now();
  function frame(time) {
    if (!modal.open || viewerFailed) { raf = null; return; }
    const dt = Math.min((time - previousTime) / 1000, .05);
    previousTime = time;
    if (spinning && model) {
      // Orbit the camera instead of changing the authored mesh transform.
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), dt * .30);
      camera.position.copy(controls.target).add(offset);
    }
    controls.update(); renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
}
function dispose(object) {
  const geometries = new Set(), materials = new Set();
  object.traverse((node) => {
    if (node.geometry) geometries.add(node.geometry);
    if (node.material) (Array.isArray(node.material) ? node.material : [node.material]).forEach((m) => materials.add(m));
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => { for (const value of Object.values(m)) if (value?.isTexture) value.dispose(); m.dispose(); });
}
function stepAsset(direction) {
  const i = filtered.findIndex((a) => a.id === current?.id);
  if (i >= 0 && filtered[i + direction]) openAsset(filtered[i + direction]);
}
$('search').addEventListener('input', updateGrid);
$('sort').addEventListener('change', updateGrid);
$('close').addEventListener('click', () => modal.close());
$('previous').addEventListener('click', () => stepAsset(-1));
$('next').addEventListener('click', () => stepAsset(1));
modal.addEventListener('click', (event) => {
  if (event.target !== modal) return;
  const r = modal.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) modal.close();
});
modal.addEventListener('close', () => {
  requestSerial++;
  document.body.style.overflow = '';
  cancelAnimationFrame(raf); raf = null;
  if (model) { scene.remove(model); dispose(model); model = null; }
  if (ground) { scene.remove(ground); dispose(ground); ground = null; }
  lastFocus?.focus({ preventScroll: true });
});
document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
$('wireframe').addEventListener('click', () => {
  if (!model) return;
  wireframe = !wireframe;
  model.traverse((node) => {
    if (node.isMesh) for (const mat of Array.isArray(node.material) ? node.material : [node.material]) mat.wireframe = wireframe;
  });
  $('wireframe').setAttribute('aria-pressed', String(wireframe));
});
$('turntable').addEventListener('click', () => {
  spinning = !spinning;
  $('turntable').setAttribute('aria-pressed', String(spinning));
});
document.addEventListener('keydown', (event) => {
  if (modal.open) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); stepAsset(event.key === 'ArrowLeft' ? -1 : 1); }
  } else if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
    event.preventDefault(); $('search').focus();
  }
});

async function start() {
  try {
    const response = await fetch('/manifest.json');
    if (!response.ok) throw new Error(`Inventory request returned ${response.status}`);
    const manifest = await response.json();
    assets = manifest.assets;
    if (!Array.isArray(assets) || !assets.length) throw new Error('The inventory has no assets. Run the build and manifest step first.');
    $('total-assets').textContent = number.format(assets.length);
    $('total-families').textContent = new Set(assets.map((a) => a.family)).size;
    $('total-size').textContent = formatBytes(assets.reduce((s, a) => s + a.bytes, 0));
    $('featured-range').textContent = `001 — ${String(assets.length).padStart(3, '0')}`;
    const featured = ['fair-claw-cabinet', 'harbor-diving-helmet', 'farm-apple-press'];
    const picks = featured.map((id) => assets.find((a) => a.id === id)).filter(Boolean);
    for (const candidate of assets) if (picks.length < 3 && !picks.includes(candidate)) picks.push(candidate);
    $('hero-picks').replaceChildren(...picks.map((a) => assetButton(a, true)));
    updateFilters(); updateGrid();
    // Deep links can point directly to a specific stable asset ID.
    const initial = new URLSearchParams(location.search).get('asset');
    if (initial) { const match = assets.find((a) => a.id === initial); if (match) openAsset(match); }
  } catch (error) {
    $('grid').replaceChildren();
    $('error').hidden = false;
    $('error').textContent = `The catalogue could not load. ${error.message} Start it with python3 asset-library/billy-isle-reserve/source/serve.py from the repository.`;
  }
}
setViewerButtons(false);
start();
