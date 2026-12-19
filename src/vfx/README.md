# VFX lane · Approved effects 01–10 (dust, landing, headbutt, water, crate, trampoline, launch pad, combo text, growth aura)

The top-left **RUNNING DUST PUFFS** and adjacent **LANDING IMPACT RING** panels
of the approved [`23_vfx_sheet.png`](../../docs/art/hifi/23_vfx_sheet.png)
are the first two effects implemented here. Dust uses soft, overlapping warm apricot /
cream lobes and trailing chips. Landing creates a cream-to-gold expanding
ground ellipse, jagged golden impact spikes, and small airborne sandstone
chips. The third **HEADBUTT IMPACT STARS** panel is implemented as a bright collision flash that expands into a sharp golden burst, then three orange-rimmed yellow stars and tiny trailing glints. The fourth **WATER SPLASH** panel adds a blue surface ripple, rising cyan crown jets and ejected teardrop droplets. All five effects stay inside this VFX lane and never drive physics or the main game loop.

## Running dust · call from gameplay

```ts
import { createRunningDustPuffs } from '../vfx';

const dust = createRunningDustPuffs({ seed: 42, capacity: 128 });
scene.add(dust.group);

// When a running hoof touches down (ground point in world coordinates):
dust.emit(hoofContactPosition, goatForwardWorldDirection);

// Once per render frame; pass elapsed **seconds**:
dust.update(dt);

// When unloading the owning scene:
dust.dispose();
```

`position` and `direction` accept `THREE.Vector3` or plain `{x,y,z}`
objects. The direction is **where the goat travels** (dust trails opposite),
projected onto XZ; Y is up. Zero heading uses +X. Supply actual ground
contact, not torso height. Emit on footfalls (about 7–9 per second while
sprinting) rather than calling on *every* rendered frame. One call generates
eight soft puffs and six flying flecks. `update` expands, lifts and fades
them within ~0.9s; `clear()` resets without allocating; `dispose()` frees
all pool materials and the two procedurally generated textures.

The bounded pool has no per-frame GPU allocations. The implementation uses
Three's existing `Sprite`, `SpriteMaterial` and `DataTexture`, with
no image downloads, DOM canvas, extra packages, WebGL renderer ownership,
physics impulses or global listeners. The separate pure `dustMath.ts` is
deterministically tested in Node/Vitest; `runningDust.test.ts` also checks
the real Three scene-graph lifecycle without WebGL.

## Landing impact ring · call from gameplay

```ts
import { createLandingImpactRing } from '../vfx';

const landing = createLandingImpactRing({ capacity: 12 });
scene.add(landing.group);

// When the goat lands: a world-space ground contact and a non-negative impact strength.
landing.emit(landingContactPosition, 1.5);
landing.update(dt);  // call every frame with elapsed seconds
landing.clear();     // optional: reset without releasing GPU resources
landing.dispose();   // on scene teardown
```

`position` accepts `THREE.Vector3` or a plain `{x,y,z}` object and is a
ground contact with +Y up. `strength=0` intentionally does nothing; finite
positive strengths increase ring radius, debris lift and lifetime, capped at
4 for visual safety. Negative/non-finite strengths or coordinates are rejected.
The three-phase animation lasts roughly 0.4–0.6 seconds: narrow ivory ellipse,
widening golden halo with jagged spikes, then quick fade. Eight deterministic
pebble chips move outward/up on a short arc. Multiple impacts overlap within
the fixed capacity; the oldest is recycled when full.

The procedural glow texture, meshes, geometry and materials are allocated
once, without canvas, image downloads, physics, or per-frame GPU allocations.
`landingRingMath.ts` is pure, absolute-age sampled motion logic; the Vitest
suite also exercises the actual Three.js scene-graph lifecycle without WebGL.

## Headbutt impact stars · call from gameplay

```ts
import { createHeadbuttImpactStars } from '../vfx';

const headbutt = createHeadbuttImpactStars({ capacity: 12 });
scene.add(headbutt.group);

// At a goat-head / obstacle contact (world position, travel direction, power):
headbutt.emit(headContactPosition, goatForwardWorldDirection, 1.5);
headbutt.update(dt);  // elapsed seconds; call once per frame
headbutt.clear();     // optional reuse without deallocating
headbutt.dispose();   // on owning scene teardown
```

`position` and `direction` accept `THREE.Vector3` or plain `{x,y,z}`
values. Supply the actual **head collision contact point**, not the goat's
feet: +Y is up, travel direction is projected onto XZ, and a zero-length
horizontal direction defaults to +X. Non-finite coordinates/direction and
negative/non-finite `power` are rejected; `power=0` does nothing; positive
power is capped at 4 to protect readability. Stronger impacts enlarge the
burst, widen the star scatter and slightly extend the lifetime (~0.48–0.61s).

The no-per-frame-GPU-allocation Three.js effect reuses a bounded sprite pool
(oldest burst recycled when full), shares two procedurally generated
`DataTexture` images, and owns no WebGL renderer, canvas, downloaded art,
physics or global listeners. `headbuttMath.ts` provides deterministic,
absolute-time flash and star sampling, with Vitest tests for validation,
directionality, phase progression and real scene-graph lifecycle.

## Water splash · call from gameplay

```ts
import { createWaterSplash } from '../vfx';

const water = createWaterSplash({ capacity: 12 });
scene.add(water.group);

// When the goat breaks a water surface (+Y up, XZ horizontal):
water.emit(waterSurfaceContactPosition, entrySpeed, relativeMass);
water.update(dt); // elapsed seconds per render frame
water.clear();    // optional: reuse all pooled resources
water.dispose();  // when the scene unloads
```

`position` is a water **surface contact**, not the goat's torso, and accepts
`THREE.Vector3` or plain `{x,y,z}`. `speed` is entry speed in world units
per second (not a direction); `mass` is a relative visual scale (1 ≈ a
goat-sized body). Both must be finite and non-negative. Zero speed or zero mass
intentionally emits nothing. Speed is capped at 16 and mass at 8 for readable,
bounded effects; larger speed lifts jets and droplets higher, larger mass spreads
the crown and ripple wider. Non-finite coordinates or inputs are rejected.

Three absolute-age stages (~0.6–0.8s) follow the approved fourth panel:
a thin blue/white concentric ellipse, a smaller low icy-blue crown, then a
broad curl of 12 tapered cyan jets with pale centers and dark azure edges,
12 glossy airborne teardrops, a foamy inner pool and quick fade. The rings
lie on XZ so they appear elliptical from a gameplay camera. The whole effect
uses bounded, reusable scene-graph slots (oldest recycled when full), shares
procedural `DataTexture` art, and allocates no GPU objects per update.
No renderer, canvas, downloads, physics, global listeners or new dependencies
are owned by the VFX. `waterSplashMath.ts` is pure and deterministically tested;
the Vitest suite also covers the actual Three.js scene graph without WebGL.

## Crate break debris · call from gameplay

```ts
import { createCrateBreakDebris } from '../vfx';

const crates = createCrateBreakDebris({ capacity: 10 });
scene.add(crates.group);

// When a crate is destroyed: bottom-center ground position, direction of the
// incoming impact, and the crate's side length in world units.
crates.emit(crateBottomCenter, incomingImpactDirection, crateSize);
crates.update(dt); // elapsed seconds per render frame
crates.clear();    // optional reset without reallocating
crates.dispose();  // owning scene teardown
```

`position` and `direction` accept `THREE.Vector3` or plain `{x,y,z}` values;
+Y is up, XZ is the ground plane. Provide the crate **base center** (not its
midpoint). The incoming impact direction is projected onto XZ; a vertical or
zero heading falls back to +X. `crateSize` is a side length in world units,
not an impact strength. It must be finite and non-negative; zero emits nothing
and values above 3 are capped to protect visual readability. All coordinates
and direction components must be finite.

The approved fifth-panel progression is an orange/amber wooden crate with
distinct vertical slats and four grey riveted corners, dark Y-shaped cracks,
an ivory-centered gold collision star, seven long wooden boards tumbling
outward, eleven smaller angular wood chips and five warm apricot dust lobes.
The impact direction biases the fragment fan, while crate size uniformly
scales the visible dimensions and scattering distance. Pieces follow
deterministic, gravity-like arcs with a ground clamp, fade, and clear by
~0.9–1.1 seconds; no physics impulses are applied. Oldest bursts are recycled
when the fixed pool is full.

`crateDebrisMath.ts` has pure, absolute-age sampling and Vitest coverage for
validation, stage order, direction, scale, fragment bounds and reproducibility.
`CrateBreakDebris.ts` has no renderer, DOM/canvas, downloaded art, global
listeners, extra packages or per-frame GPU allocation. It owns and disposes
only its preallocated meshes, shared geometries and procedural DataTextures.

## Trampoline boing · call from gameplay (panel 06)

```ts
import { createTrampolineBoing } from '../vfx';

const boing = createTrampolineBoing({ capacity: 6 });
scene.add(boing.group);

// When the goat contacts a trampoline, trigger the cosmetic animation:
// position = ground center; scale = platform visual size; strength = rebound power.
boing.emit(trampolineGroundCenter, 1, 1.5);
boing.update(dt); // elapsed seconds, once per render frame
boing.clear();    // optionally reuse all the pooled slots
boing.dispose();  // on scene teardown
```

The ground-center position accepts THREE.Vector3 or plain {x,y,z}; +Y is up.
Scale and strength must be finite and non-negative; zero is a no-op; positive
values are capped at 4. The visual timeline (roughly 1.4–1.7s) depicts a
stationary red/coral-and-cream concentric bullseye mat, visibly depressed
under the goat with a short yellow downward cue, followed by a slight rebound
overshoot, fanning golden speed-line rays from the purple/blue rim and four
rising violet/lilac arc ribbons behind the launched goat. Purple trim, gold
rim clamps, and four splayed wooden legs keep the reference silhouette.

`sampleTrampolineBoing` accepts a caller-owned mutable frame, so the renderer
does not allocate any object per update. Each pooled slot owns one prebuilt,
dynamic vertex buffer for its deforming mat; the torus/cylinder/box/leg/arrow/
ray/arc geometries and opaque toon materials are shared by all slots.
Only the translucent ray/arc/arrow opacity materials are per-slot. No GPU
resources, arrays, or temporary vectors are constructed by `update`.
The oldest live bounce is recycled when at capacity, inactive slots are used
first, and `clear` leaves every object ready for re-emission.

`makeTrampolineBoingBurst` validates input; `sampleTrampolineBoing` samples
absolute elapsed age deterministically; `makeTrampolineBoingFrame` creates
a reusable output frame. The pure math includes a `goatLift` preview
offset used only in the lab. Gameplay must apply its own physical vertical
impulse and move its own goat; the effect never owns or modifies a collider,
game character, simulation, renderer, canvas or event listener.


## Launch pad burst · call from gameplay (panel 07)

```ts
import { createLaunchPadBurst } from '../vfx';

const launch = createLaunchPadBurst({ capacity: 6 });
scene.add(launch.group);

// The pad's ground center, horizontal travel direction and visual power:
launch.emit(padGroundCenter, goatLaunchDirection, 1.5);
launch.update(dt); // seconds per render frame
launch.clear();    // optional: reset without reallocating
launch.dispose();  // owning scene teardown
```

`position` and `direction` accept `THREE.Vector3` or plain
`{x,y,z}` values. +Y is up; supply the **ground center** of the pad,
not the goat's torso. The launch direction is projected onto XZ,
normalized and used to rotate the whole visual; zero horizontal heading
uses +X. Non-finite coordinates, directions, negative/non-finite strengths
are rejected. Zero strength does nothing; positive strength is capped at
4, increasing flight distance/height and a roughly 1.5–1.6 second lifespan.

The cue follows the seventh approved panel: a low grey beveled steel
plinth with four riveted corner plates, amber/gold inset and three bright
directional chevrons; a lemon/yellow/orange jagged spike fountain; then
four long tapered golden flight ribbons and small gold glints rising
toward the implied airborne goat. The pad is visible through its active
burst and disappears when that burst ends; gameplay owns any persistent
launch-pad prop and collision geometry.

`makeLaunchPadBurstCue`, `makeLaunchPadBurstFrame` and
`sampleLaunchPadBurst` are deterministic, absolute-age sampled math.
The caller owns the reusable output frame, including local +X
`goatX/goatY/goatPitch` **lab-only** flight pose. Gameplay must launch
and move its actual goat with its own physics: this effect is a
directional visual path, **not** a live tether to the body.

All static steel/arrow/fountain/glint geometry and opaque materials are
shared across slots. Per-slot transparency materials and a single
preallocated dynamic flight-ribbon vertex buffer allow overlapping
launches without *any* per-frame mesh, material, vector, array or GPU
allocation. The oldest burst is recycled when the pool is full.
`launchPadBurst.test.ts` covers stages, validation, heading, strength,
frame rate independence, recycling and headless Three.js lifecycle.

## Combo pop text · call from gameplay (panel 08)

```ts
import { createComboPopText } from '../vfx';

const combo = createComboPopText({ capacity: 10 });
scene.add(combo.group);

// World point above the goat / trick; count is the actual combo multiplier:
combo.emit({ x: goatX, y: goatY + 1.7, z: goatZ }, comboCount);
combo.update(dt); // seconds per render frame
combo.clear();     // optional reset, pool and cached textures retained
combo.dispose();   // frees owned sprites/materials/textures and detaches group
```

The input is a world-space position (+Y up), as a Three Vector3 or plain
`{x,y,z}`. Counts must be non-negative safe integers; 0 and 1 are
no-ops, 2 selects electric-blue COMBO and yellow x2 on a lemon burst, 3
selects orange-red COMBO and golden x3 on a gold burst with five stars,
and **4+** selects the yellow lettering on a spiky purple-magenta burst
with eight extra gold stars. The **actual count** is written on the badge
(e.g. x17!), even though the palette peaks at tier four. Coordinates and
counts are validated before any slot is acquired.

The animation is a fast non-uniform squash/stretch spring with visible
overshoot, a short settled beat, then upward float and fade. It samples
absolute elapsed age (~1.10–1.36s), so one long update yields the same pose
as multiple short ones. No emitter frame, object, geometry or texture is
allocated during `update(dt)`. The effect has **one camera-facing Three
Sprite per slot** with a per-slot opacity material. It pre-renders the three
reference counts to three shared 512px CanvasTextures, then creates any
other count only on its first trigger. Its LRU cache retains 16 counts plus
any still active, and never disposes active or base-tier textures.
Full pools recycle the oldest popup; clear is allocation-free and disposal
is idempotent. It does not own a renderer, camera, game loop, physics,
listener or runtime dependency.

## GIGGA growth purple aura · call from gameplay (panel 09)

```ts
import { createGiggaGrowthPurpleAura } from '../vfx';

const aura = createGiggaGrowthPurpleAura({ capacity: 3 });
aura.attach(goat.root); // unscaled Object3D, local origin at hoof level
aura.setTier(0);         // Kid 0, Billy 1, Big 2, GIGGA 3
aura.triggerGrow(1);     // set Billy and play its violet hoof halo
aura.triggerGrow(2);     // Big: taller violet pillars and upward spiral ribbons
aura.triggerGrow(3);     // GIGGA: bright pink-purple flare and sparkles
aura.update(dt);         // elapsed seconds, once per rendered frame

// Remaining at GIGGA keeps a quiet, looping purple aura after the flare ends.
aura.setTier(2);         // leaving GIGGA immediately removes the hold aura
aura.clear();            // resets tier and pulses while retaining preallocated art
aura.detach();           // optional: unparent without disposing
aura.dispose();          // owning scene teardown
```

The effect operates **only** on its own child group, never on the goat's
physics scale or transforms. Anchor its group under a locally unscaled
Three Object3D placed at hoof level (+Y up); hoofOffsetY adjusts that
local ground contact. Use one instance per goat. Calling triggerGrow()
without arguments flashes the current setTier value; supplying a tier
combines the two calls. Tier values must be integers 0–3. Calling
setTier alone never fires a growth pulse, though GIGGA tier 3
immediately shows a soft persistent aura. Dropping to a lower tier
clears obsolete pulses. clear resets to Kid; all three methods
and update validate inputs and throw after disposal.

The pulse timeline progresses through a saturated violet hoof ring and
purple ground disc, tall violet pillars with pale white-hot inner shafts,
three lilac/magenta helix ribbons with thin near-white cores, floating
orbital hoops and 24 rising twinkling purple motes, then a strong
GIGGA-only purple flare with a bright star highlight. After ~1.2–2.0 s the burst
dies without leaving stray particles. Remaining GIGGA keeps a gentle,
breathing hoof ring, dim pillars and continually swirling/rising motes
until the tier changes. This is not a gameplay growth controller.

The bounded pool (default 3, max 8 overlapping tier-up pulses) reuses its
oldest live slot when full; activeCount excludes the persistent GIGGA
hold. All pulses, motes, cylinders, rings and dual-width helical strip meshes are
precreated; ring, pillar and outer/core ribbon geometries and the two radial
DataTextures are shared across the entire instance. **Normal-blended** purple
toon silhouettes and soft **additive** glow are separate per-slot materials,
so the ring, beams and spiral cores stay richly purple on white/lilac
backgrounds as well as on the game island. Opacities are reused and sampled
per pulse so overlapping bursts fade independently.
No update-time arrays, vectors, meshes, geometries, textures, materials,
canvas, downloads, event listeners, renderer, or physics objects are created.
growthAuraMath.ts samples a mutable output frame at absolute ages for
frame-rate independence; growthAura.test.ts covers the timeline,
purple-only hues and minimum visible normal-blend opacity at every active
tier's peak, pooling, resource sharing, GIGGA hold, headless scene lifecycle
and split-vs-single update equivalence.

## Production art-review lab

`/src/vfx/lab/index.html` works under `npm run dev` and in the **production
Vite build / GitHub Pages**. The repo's existing lab-page discovery in
`vite.config.ts` includes it automatically. The lab includes a running
Three.js goat, a studio floor, dust, landing, headbutt, water, crate, trampoline, launch pad and growth-aura triggers, a small
faceted decorative target rock, pause/direction/speed controls, landing
strength, headbutt power, water speed and relative mass sliders, and crops of the earlier approved
panels from the *existing* reference sheet (bundled by Vite from
`docs/art/hifi`). Headbutt hits replay every 2.75 seconds, and paused
single-hit triggering freezes a representative gold-star frame.

The live preview is held in a **16:9 wrapper** instead of allowing the canvas
or the taller reference column to dictate its height. The pure
`lab/viewport.ts` helper derives the drawing-buffer's logical dimensions from
the wrapper width alone; a ResizeObserver, window resize handler and per-frame
device-pixel-ratio check keep the camera projection and retina resolution in
sync without a height feedback loop. The selectable **09 GIGGA GROWTH PURPLE AURA** loops Kid → Billy → Big → GIGGA on the existing goat by default, with a reduced WebP copy of the supplied panel displayed beside the 16:9 Three.js viewport. A pure `lab/growthCamera.ts` helper fits the whole goat, ground ring, rising pillars, ribbons and flare inside the camera at **each size tier** (including during orbit/zoom). The stage gives GIGGA several seconds to show the flare settling into its persistent quiet aura. Tier replay and next-tier buttons allow paused art QA. The **08 COMBO POP TEXT** preview remains selectable with its supplied reference, looping x2 → x3 → x4!. The **07 launch pad burst** is still selectable: lit
chevrons, spiky gold fountain, an airborne in-repo goat and sweeping
gold flight trails. Its reference is cropped from the **lower-right
panel of the existing sheet**, with no new image asset required.
The **06 trampoline preview** remains selectable with its red/cream
mat, violet arcs, scale and rebound strength controls. The **01–05
showcase** remains selectable with original triggers and cadence.
Effect 07 retains its launch-strength slider and retrigger button. Effect 08 retains its replay/next-tier controls and can be paused at a developed squash/stretch pose.
The viewport sizing helper still has headless Vitest coverage in
`lab/viewport.test.ts`.

## Art-direction self-review

### Running Dust Puffs

- **Matches:** rounded overlapping cream-and-peach lobes, shaded golden
  undersides, a small dust footfall building into a taller clustered cloud,
  irregular trailing golden specks and a very short airy lifetime.
- **Intentional approximation:** the reference is a hand-painted 2D
  illustration. A camera-facing sprite approximation preserves the rounded
  silhouette and warm color range in a moving 3D game but does not recreate
  illustrated brushwork, exact lobe outlines or the sheet's 2D ground smear.
- **Scope boundary:** no integration into `src/core/` and no other eight VFX
  panels; the owning gameplay system will call `emit` on real footfalls.

### Landing Impact Ring

- **Matches:** narrow pale-yellow/ivory first ellipse; rapidly expanding,
  luminous warm-gold outline; an irregular crown of yellow/cream pointed
  tongues rising off its rim; low, outward-flung peach sandstone chips; a
  short peak and fade. The ring lies on the XZ ground plane, so it reads as
  an ellipse from the lab camera, like the reference's three progression poses.
- **Intentional approximation:** the painted panel includes hand-drawn
  perspective flares and loose rubble strokes. Procedural 3D triangles,
  anti-aliased DataTexture glow and tiny tetrahedral chips cannot reproduce
  those brushstroke shapes exactly; their silhouette and color hierarchy
  are preserved. The lab uses the existing sprinting goat as a scale/context
  stand-in rather than editing the character's animations.
- **Scope boundary:** ring is callable via `emit(position, strength)` but is
  deliberately not wired into gameplay physics or any other VFX panel.

### Headbutt Impact Stars

- **Matches:** first a small bright ivory-centered orange/yellow eight-point
  spark; then a much larger sharp many-ray golden impact flare; then three
  separate five-point, bright-yellow stars with thick orange-red rims,
  scattered forwards/up with smaller golden glints and a fast fade.
- **Intentional approximation:** the approved third-panel starbursts and gold
  stars have irregular hand-painted outlines and glowing 2D shading. Soft
  procedural DataTextures plus camera-facing sprites preserve their strong
  silhouettes, warm hue hierarchy and three-stage timing, not the exact
  brushstroke details. The lab's low-poly grey target rock is only a scale
  and collision-context stand-in, not a new gameplay collider.
- **Scope boundary:** effect is triggered at arbitrary contact with
  `emit(position, direction, power)`; no gameplay, character source,
  other VFX panels, or repository files outside `src/vfx/` are modified.

### Water Splash

- **Matches:** thin oval bright-blue water rings, a soft blue water surface,
  a small early splash growing into a broad upright cyan crown with darker
  azure borders and pale icy highlights, outward-curving jets and detached
  shiny blue teardrops that rise/fall before a quick fade.
- **Intentional approximation:** the reference paints sweeping 2D fluid arcs,
  white foam strokes and distorted reflections. Staggered, double-sided
  colored triangle ribbons, ring geometry and anti-aliased procedural sprite
  textures capture the three-stage silhouette and color hierarchy from a
  moving 3D camera, not the individual brushstrokes or fluid simulation.
- **Scope boundary:** `emit(position, speed, mass)` is a standalone visual
  hook. The lab is a cosmetic preview only; no water collision, buoyancy,
  gameplay or other VFX panels were changed.

### Crate Break Debris

- **Matches:** wooden orange-gold planks with darker seams; the squared crate
  silhouette and grey riveted metal corner plates; a bold branching black
  crack before an ivory/yellow burst; several *large* rotating plank pieces,
  much smaller angular splinters and a low, warm dust cloud that disperses
  rapidly. Directional wood spray and size controls are previewable in the lab.
- **Intentional approximation:** the approved panel uses painted irregular
  fracture surfaces, stylized brushstroke sparks and a 2D storyboard. Reused
  shaded cuboids, small tetrahedral chips and procedurally soft sprites retain
  the silhouettes, orange/brown/grey hierarchy and intact→cracked→burst→chips
  timing, not exact hand-painted grain or bespoke broken-end profiles.
- **Scope boundary:** this is cosmetic feedback at
  `emit(crateBottomCenter, impactDirection, crateSize)`, not a persistent
  crate entity. The gameplay caller remains responsible for deleting its
  actual crate and for collisions, loot or physics. No files outside
  `src/vfx/` or other VFX cues were changed.


### Trampoline Boing

- **Matches:** strong red/cream target rings, deep visibly lowered center
  during the down-arrow compression beat, violet/blue padded hoop, gold clamps,
  four angled amber wooden legs, upward golden speed streaks from the rim,
  purple/lilac curved motion trails and a rising orange-scarfed in-repo goat.
- **Intentional approximation:** this is a 3D low-poly / toon preview, not the
  illustration's brushwork or exact facial pose. The fan uses prebuilt flat
  triangular rays and the upward purple curls use prebuilt translucent ribbon
  strips. The mat's vertical deformation is a light CPU vertex update rather
  than a physically simulated fabric sheet.
- **Scope boundary:** `emit(position, scale, strength)` is purely cosmetic;
  the lab applies the sampled goat offset for comparison only. Real goat
  velocity, collisions and trampoline gameplay remain in their owning lanes.
  All edits for effect 06 are within `src/vfx/`.

### Launch Pad Burst

- **Matches:** a low grey bolted pad with orange/amber inset and
  glowing gold arrow heads, a sharp upward fan of jagged lemon-yellow
  spikes, and sweeping yellow/amber motion lines following the airborne
  goat. Early charging, strong eruption, full trailing flight and
  shrinking fade are readable as distinct stages.
- **Intentional approximation:** the reference's painterly glow,
  metallic highlights and stretched flying pose are simplified into
  reusable toon beveled solids, flat gold triangles, curved ribbons,
  and the existing low-poly sprinting goat.
- **Scope boundary:** visual-only, transient at each trigger. The
  game's collider, launch impulse and physical goat are untouched.
  All changes for 07 are in `src/vfx/`.


### Combo Pop Text

- **Matches:** chunky italic COMBO lettering with a near-black comic outline,
  colored inner keyline, narrow ivory highlight and glossy gradient; a much
  larger outlined x2, x3 or x4! beneath it; asymmetric long pointed
  starburst rays; the step-up from cool-blue over lemon, to orange-red over
  warm gold with floating gold stars, to brilliant yellow over magenta-purple
  with **more** outlined gold stars.
- **Motion:** each tier slams in on a visibly non-uniform squash/stretch,
  overshoots its resting size, settles briefly, then lifts and fades.
  The lab shows tiers sequentially at the center and preserves previews 01–07.
- **Intentional approximation:** the panel is illustrated ink art; reused
  camera-facing CanvasTexture billboards reproduce its color hierarchy,
  silhouette, weight, glossy letter faces and comic timing rather than
  individual brushstrokes. The included reference is a reduced-size WebP
  copy of the supplied panel solely for side-by-side lab comparison.
- **Scope boundary:** `emit(position, comboCount)` is cosmetic;
  the existing gameplay owns combo timing/scoring and the rendered goat.
  No production game or other lane files were changed.


### GIGGA Growth Purple Aura (09)

- **Matches:** the in-repo goat steps from Kid to Billy to Big to GIGGA;
  the first growth adds a luminous violet/pink ring directly beneath the
  hooves, taller tiers gain sharp translucent purple pillars, lilac spiral
  ribbons, airborne pink sparkles, and floating hoops. GIGGA peaks in a
  much brighter pink-purple flare, then settles into a faint continuing
  orbit and breathing ground glow as long as GIGGA is active.
- **Intentional approximation:** the approved reference has hand-painted
  glowing, irregular strokes, layered particle bloom and soft illustrated
  goat fur. This budgeted Three.js approximation uses normal-blended saturated
  violet beams/rings, white-lilac thin cores, prebuilt helix strips and subtle
  additive radial glow behind the vivid purple, plus the existing procedural
  goat; it preserves the purple-pink hierarchy, silhouette and tier progression
  rather than reproducing each painted brushstroke.
- **Scope boundary:** only the independent VFX module, its pure math/tests,
  VFX barrel and production lab were changed. No other game lane, goat
  character source, physics size/timing or main scene wiring was altered.


## Coin Pickup Sparkle · call from gameplay (panel 10)

```ts
import { createCoinPickupSparkle } from '../vfx';

const pickups = createCoinPickupSparkle({ capacity: 6 });
scene.add(pickups.group);

// The pickup's world position (+Y up). Optional target is a Three
// Object3D whose *world origin* is at the goat's chest/head pickup anchor.
pickups.emit(coinWorldPosition, goatChestAnchor);
pickups.emit(coinWorldPosition); // also works without a target
pickups.update(dt); // elapsed seconds once per frame
pickups.clear();    // optional pooled reuse
pickups.dispose();  // scene teardown
```

`position` accepts `THREE.Vector3` or plain `{x,y,z}`; all coordinates must
be finite. The optional target must be an `Object3D` (e.g. a goat-local
chest anchor) and is read with `getWorldPosition` each update, so it can
move while the coin flies. The effect **never** reparents, scales, or otherwise
mutates the target or the goat. Without a target, the coin hops slightly
forward and upward before bursting in place. Invalid time deltas (negative or
non-finite) are rejected, and update units are always **seconds**.

At trigger, a thick beveled orange/gold Cud Coin with a paired curling
hoof/horn emblem pops to size and spins. A two-layer angled gold/ivory ring
swooshes around it during the hop toward the goat. The coin then shrinks
away into **12** asymmetrically arranged four-point white-hot gold sparkles:
large bright points, tiny glints, staggered appearances, scale twinkles and
a smooth fade. The entire sequence lasts `COIN_PICKUP_SECONDS = 1.32`
seconds, with separate readable pop, flight/orbit and starburst phases.
The lab's **10** preview now loops this in the *centered 16:9 viewport*
beside a WebP reduction of the supplied target panel, with Replay and
Show sparkle peak buttons for paused art QA. All **01–09** previews remain
selectable unchanged.

All coin geometry, dual-face hoof emblem tubes, two orbit toruses, and the
96×96 procedural `DataTexture` star art are **shared** across the fixed pool.
Per-slot orbit and sprite materials permit overlapping independent fades.
`update(dt)` only changes cached Three transforms/material opacities and
caller-owned mutable math frames, with **zero new objects, arrays, vectors,
geometries, or textures per update**. Live target positions are read into
preallocated vectors. Oldest active bursts are recycled on overflow;
`clear` retains assets, and `dispose` is idempotent. This is a standalone,
headless-testable visual effect and owns no renderer, canvas, event handlers,
physics, coin rewards, scoring or gameplay behavior.

`coinPickupMath.ts` exports `makeCoinPickupCue`,
`makeCoinPickupFrame` and `sampleCoinPickup` for deterministic absolute-age
sampling. `coinPickup.test.ts` checks stage order, validation, movement
toward a live target without mutation, split/single-frame equivalence,
resource sharing, overflow recycling, reuse and disposal.

### Coin Pickup Sparkle · art-direction self-review (10)

- **Matches:** raised orange-gold rim, thick warm copper coin edge,
  readable paired curling golden hoof/horn stamp, a looping warm yellow
  ring with a narrow ivory highlight, four cardinal points per star,
  white-hot star centers with saturated gold edges, intentionally uneven
  big/small glint placement, delayed twinkles and a clean fade.
- **Intentional approximation:** the supplied storyboard is painterly 2D
  artwork with soft brush highlights and staged separated poses; the lab
  shows those stages in time using low-poly toon meshes, smooth tube
  strokes and one procedural texture. The goat is visible as the target of
  the pickup animation even though the panel shows the coin alone.
- **Scope:** exclusively `src/vfx/` effect, math/tests, public barrel,
  reference-image reduction and art-review lab. No game/core, goat-model,
  physics or any other lane was edited.

## Respawn poof · call from gameplay

```ts
import { createRespawnPoof } from '../vfx';

const poof = createRespawnPoof({ capacity: 4 });
scene.add(poof.group);

// When the goat respawns nearby: ground points and the goat's size.
poof.emit(whereTheGoatWas, goatSize, 'vanish');
poof.emit(whereTheGoatLands, goatSize, 'arrive');
poof.update(dt);   // call every frame with elapsed seconds
poof.dispose();    // on scene teardown
```

Not on the approved sheet: it follows the game's purple-and-gold UI instead.
A `vanish` bursts into fourteen lobes of lilac smoke and ten gold sparkles
while a bright streak zips skywards. An `arrive` brings the streak down
first, then the same smoke and sparkles as it lands. Each poof lasts under
1.3 s, scales with the goat, and uses pooled sprites and four in-memory
textures. `respawnPoofMath.ts` holds the motion and is tested without a
renderer in `respawnPoof.test.ts`.
