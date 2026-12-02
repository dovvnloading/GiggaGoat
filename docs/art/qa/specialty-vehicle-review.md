# Specialty fleet: review procedure and evidence

The specialty fleet is reviewed in the **production Game and GameView**, with the animated `goat_hero.glb` in the scene. The visible review page is `/src/core/specialty-lab/`; Vite includes it alongside the existing game labs. It has no effect on the ordinary entrypoint.

## Reproduce the review

Run `npm run dev -- --host 0.0.0.0`, open the specialty lab in the visible Codex Browser and reuse that tab. For a built preview, run `npm run build` and serve `dist`. The review controls select the actual vehicle, place it on its home road, and position the real goat beside it. The page states that this is a forced QA appearance. **Resume natural appearances** exits the override and restores the ordinary schedule.

Review each of Starfall GT, Lawnmageddon, Sundae Afterburner, The Royal Baa and Bass Cathedral at front/rear three-quarter and both profile angles. Compare **Close detail**, **Street view** and **Distant LOD**, then daylight, golden hour and night. Repeat the important views on Low and High quality. Enable traffic to inspect wheel motion and turns; use **Play beside it** for the ordinary follow camera and controls, and **Stand in its lane** to observe yielding and resumption after moving aside. **Home road** resets an inspection to the production home route.

The Player diagnostic must read `goat_hero.glb · animated`. A legacy fallback is a failed visual check. Inspect silhouette, mounting points, tire contact, glass, emissive materials, paint, rear detail, cast/contact shadows and accessory animation. Review the vehicle at normal gameplay distance as well as close up.

**Save game frame** captures the production game canvas immediately after a fresh render. **Export review** downloads the selected pose, active specialty state, readiness, errors, warnings, canvas/render counters and written critique. This evidence identifies forced appearance and presentation overrides. Browser/CPU render statistics do not establish physical-GPU or presented-frame performance.

**Check tyre contact** is enabled only after the complete fleet and authored goat load. It measures the installed near-LOD wheel vertices in world space against the production road surface at each car's current pose and its lane's greatest pitch, roll and curvature. Three rolling phases are measured at each pose, so a tread or incorrectly centred wheel cannot pass merely by resting at a favourable angle. Every vehicle must have the expected four wheels (six for Lawnmageddon), finite geometry and less than 25 mm maximum support error. Temporary poses, active flags, wheel travel and pause state are restored before returning to the normal frame loop. Expand **Tyre measurement details** for the per-vehicle result; the JSON export contains the same measurements.

## Review record

The implementation was inspected and revised in three visible-browser builds before its first commit. The accepted build uses production WebGL, `Game`/`GameView`, actual traffic assets and the approved animated `goat_hero.glb`. All five final inspections report `stand · grounded` for the goat. The browser tyre check reports **PASS, 21/21 vehicles, 10.1 mm maximum error**, and the browser error log is empty. An independent second visual review accepted all five final designs and their distant LODs without further source changes.

The working tree was based on `186ce50844df011ec779abbdef7c7057e71937f7`. The reviewed specialty-model SHA-256 is `34059c04ab24107be6437385014eced6d4e01390fae9b7b32951d8c60d5c80c6`; traffic visualization is `a97738a33648f0684785901d4854c31456ea1b8cd9d83c5219d8fc48bc01e306`. Artwork acceptance used `assets/boot-DVTMVFY5.js` and `assets/core-specialty-lab-BwdyvNgP.js`. A fourth build for the narrow curb correction uses `assets/boot-D2VdycAX.js`, `assets/physics-Cvx950Mw.js` and `assets/core-specialty-lab-CwlKcycx.js`; the vehicle artwork and installation hashes are unchanged.

| Vehicle | Views reviewed | Specific critique | Remediation and recheck |
| --- | --- | --- | --- |
| Starfall GT | Front/rear three-quarter, both profiles, daylight/night, street distance, Low distant LOD | Initial horns were too blunt; broad trim needed to fit the real road envelope. Trees obscured an initial distant profile, so that view was rejected as evidence. | Tapered the brass horns, constrained the full silhouette to 1.80 m before fleet scaling, and repeated distant review from above. Violet paint, brass horns, cyan strips, turbines and supported wing remain distinct in the [final front](specialty/starfall-front-day.jpg) and [distant Low view](specialty/starfall-far-low.jpg). |
| Lawnmageddon | Front/rear three-quarter, both profiles, daylight/night, moving wheels, Low distant LOD; final front and profile repeated after repair | Initial tyres overlapped and tread rotation caused a 33.1 mm support failure. A later profile exposed a floating blower. The distant mesh used too many draws. | Corrected tyre radius, tread orientation and axle spacing, moved the mower forward, and added a gasket, bolted flange and ribbed blower housing. Reduced distant draws from 30 to 7. Final [profile](specialty/lawn-left-day.jpg), [front](specialty/lawn-front-day.jpg) and [distant view](specialty/lawn-far-low.jpg) show grounded separate tyres and connected machinery. |
| Sundae Afterburner | Front/rear three-quarter, both profiles, daylight/night, Low distant LOD | Cone and mint scoop needed clearer material separation; badge needed contrast. A paused-lab placement bug left the goat partly below the road. | Separated waffle, cream, raspberry and mint finishes, improved the badge and fixed stale lab locomotion support. Repeated the front after ordinary traffic cleared. The [final front](specialty/sundae-front-day.jpg) shows the complete grounded hero, awning, three-scoop cone and turbines; the [distant silhouette](specialty/sundae-far-low.jpg) remains recognizable. |
| The Royal Baa | Front/rear three-quarter, both profiles, daylight/dusk/night, Low distant LOD; final profile and rear repeated after repair | White taxi sign distracted from the crown; the crown looked cantilevered; chandelier floated; spa lacked credible supports. Water needed a turquoise finish. | Added a centered teal/gold plinth, three chain links and a spoke hub, plus spa cradle, crossrails, legs and braces. Accepted final [profile](specialty/royal-left-day.jpg), [rear](specialty/royal-rear-day.jpg), [dusk front](specialty/royal-front-dusk.jpg) and [distant view](specialty/royal-far-low.jpg). |
| Bass Cathedral | Front/rear three-quarter, both profiles, daylight/night, animated turns, ordinary play camera, Low distant LOD | Pink visor floated ahead of the windshield. Speaker hardware had to stay attached when the donor hatch would animate; equalizer bars needed a stable baseline. | Seated visor on the roof header with pads and braces, kept the speaker-bearing hatch fixed and anchored bars at their lower edge. Accepted final [profile](specialty/bass-left-day.jpg), [front](specialty/bass-front-day.jpg), [night rear](specialty/bass-rear-night.jpg) and [distant night](specialty/bass-far-low-night.jpg). Driver visibility is preserved. |

The fleet was accepted after these corrections. Each vehicle has a distinct silhouette and coherent material hierarchy within the game's stylized world. The ordinary fleet was also revisited as a [comparison](specialty/standard-front-day.jpg). This is visual acceptance, not a claim that screenshots establish a particular production budget or hardware frame rate.

### Recorded defects and corrections

Rejected versions are retained so the critique is reviewable:

| Rejected evidence | Correction confirmed in final evidence |
| --- | --- |
| [Overlapping tyres](specialty/before-lawn.jpg) | [Separate tyres and mower clearance](specialty/lawn-front-day.jpg) |
| [Floating blower](specialty/before-lawn-mount.jpg) | [Continuous blower mounting](specialty/lawn-left-day.jpg) |
| [Unsupported royal accessories](specialty/before-royal-mounts.jpg) | [Plinth, chandelier chain and spa cradle](specialty/royal-left-day.jpg) |
| [Floating truck visor](specialty/before-bass-visor.jpg) | [Visor attached to cab header](specialty/bass-left-day.jpg) |
| [Paused goat below road](specialty/before-paused-goat.jpg) | [Approved hero standing on road](specialty/sundae-front-day.jpg) |

The goat correction is confined to the review lab. It preserves the existing ragdoll bodies, resets stale movement/ground support after teleporting and refreshes the same authored hero. A placement regression exercised 14 switches, including queued jump/flop state, with all seven body identities preserved. Normal game teleport behavior was not changed.

### Motion and encounter checks

In the production follow camera, the goat was placed in Bass Cathedral's lane. The truck braked to **0.0 km/h**, remained stopped while blocked, then resumed to **31.6 km/h** after the goat walked off the road. The saved [resumption frame](specialty/resume-street.jpg) reads 30.3 km/h. The [yield frame](specialty/yield-play.jpg) includes the ordinary gameplay HUD and driver prompt. The bleat control was exercised; the traffic test asserts the existing record-playback response. Audible output was not independently recorded.

The mirrorball and equalizer were observed as the truck moved through a bend at night. The bars change height from a fixed lower edge and the mirrorball turns without detached geometry. Rolling tyres, contact shadows and road attitude were inspected in motion and at rest.

After leaving the QA override, the ordinary appearance clock produced **one active natural specialty**. The [natural-traffic capture](specialty/natural-traffic.jpg) records `1 active · natural`; the specialty is off camera, consistent with appearances being introduced outside the player's viewing distance. This verifies that the natural schedule ran, rather than treating a forced inspection as a random encounter.

The scheduler keeps the original 16 vehicles, pools five specialties and permits at most two specialties at once. The first eligible opportunity is after 45–75 seconds of enabled simulation; subsequent opportunities are 180–255 seconds apart. Occupied, flooded or observed spawn areas defer the opportunity. A minimum 150–205 second visit continues while the player follows the car. Disabled traffic modes and the review override pause the rarity clock. Spawn and retirement positions must be at least 190 island-scaled metres from the goat.

### Mechanical and rendering checks

The focused regression run passed **50 tests across five suites**, covering specialty scheduling and interaction, ordinary traffic, both model donors, roadside scenery and the Dam. TypeScript checking, the production build and all three living-world evidence-tool tests passed. Both final installed-wheel audit paths also passed, as detailed below.

All **204 unit-test files** were exercised in bounded worker runs. The initial result was 1,665 passes and one failure in the unchanged district-walking test. Baseline comparisons and fixed-tick traces showed the new cars shifted an ordinary truck's arrival at the beach hire hut by about 0.84 m. That expected change in traffic timing exposed a later pavement-lip bounce at the Market service court: the goat's upward speed exceeded 3 m/s, switching off the existing passive curb damping and causing an unintended hop.

The correction removes only that redundant speed cutoff from passive stride-bounce damping. It retains the gates for fast walking, no deliberate jump, recent support within 0.1 seconds, near ride height and a nearly flat surface. Jump and grounded thresholds, rarity timing and the district test's assertions are unchanged. The original district traversal and seven related physics/locomotion suites then passed **90/90 tests**, including deliberate jumps, flips, air momentum, ragdolls, ledge falls and climbing/gliding. This resolved the sole failure in the 1,666-test unit coverage. Temporary baseline/trace modules were removed from the repository.

An additional **7/7** regression suite, `src/physics/curb-support.test.ts`, uses the real Market pavement and terrain. It checks four gait phases, a deliberate jump, a completed flip and a strong ragdoll impact. At the previously failing gait phase, the original guard permits 0.600 seconds of passive airtime; the correction reduces it to 0.400 seconds, below the existing 0.48-second airtime-trick threshold. The added test brings the inventory to **205 files / 1,673 tests**, with zero failures or skips after the targeted reruns. A final combined curb/specialty/model/traffic/scenery/Dam run passed **57/57** tests.

The fourth built preview was checked again in the visible browser before commit. Walking across the Downtown road/sidewalk edge reported `walk · grounded`; an actual Space input reported `jumpTuck · airborne`, followed by `stand · grounded` on landing. The approved hero, all 21 installed wheel checks, the specialty appearance and a final nighttime Bass Cathedral view remained correct. Browser errors remained zero. The full corrected tree still requires the repository's GitHub CI gate before merge.

Tests check the full decorated envelopes through both physical road circuits with pitch, roll and yaw applied. The review exposed one generic shoulder lamp intruding into the final pavement envelope; a deterministic local setback now moves generic scenery lamps only when necessary and is tested for repeatability. Authored district lamps remain in place.

Near models are bounded below 45,000 triangles and 60 draw submissions each. Distant models are below 45% of their near triangle count and at most 20 draws. Distant LODs preserve the identifying horn/wing, six-wheel mower, cone, crown/spa and speaker silhouettes. All five were viewed at Low quality and distant range. The fleet adds no point lights or particle systems. Whole-scene counters vary with district, camera and quality and are not a GPU benchmark. Dynamic resolution can soften a frame; this review does not establish a hardware-specific frame-rate guarantee.

The local headless Chrome runner could not start because its `/usr/bin/chromium` wrapper references the missing `/usr/lib/chromium/chromium` executable. That environment failure is not counted as a pass. The repository's required GitHub `ci` gate must run the Chrome suite before merge. The visible production-browser review above was completed before committing.

## Reproducible installed-wheel audit

Run these from the repository root:

```bash
node scripts/tests/specialty-wheel-contact.mjs
node scripts/tests/specialty-wheel-contact.mjs --fallback
```

Both use the production `TrafficVisuals` installation and suspension code, the `billy-isle` seed at resolution 193, and actual shipped donor GLBs. A minimal canvas context substitutes only for plate printing; textures and WebGL rendering are not evaluated by this headless geometry test. The output includes source SHA-256 hashes, expected/installed wheel counts, all five results and the worst pose/rolling phase. A missing model, non-finite support value or failed 25 mm threshold produces a nonzero exit status.

The reviewed geometry passed with both optimized and fallback donors:

| Vehicle | Maximum support error | Worst road pose |
| --- | ---: | --- |
| Starfall GT | 3.2603 mm | Pitch |
| Lawnmageddon | 10.0549 mm | Roll |
| Sundae Afterburner | 3.0584 mm | Pitch |
| The Royal Baa | 2.1434 mm | Pitch |
| Bass Cathedral | 1.9781 mm | Curvature |

An earlier Lawnmageddon revision failed at 33.1247 mm. Correcting tread rotation order, tyre spacing and tyre radius reduced the error without relaxing the threshold or adding runtime support complexity. The accepted measurements were repeated after all mount repairs using model-source SHA-256 `34059c04ab24107be6437385014eced6d4e01390fae9b7b32951d8c60d5c80c6` and visual-source SHA-256 `a97738a33648f0684785901d4854c31456ea1b8cd9d83c5219d8fc48bc01e306`. Optimized and original-model fallback runs both installed the expected 4/6/4/4/4 wheels and measured 12 pose/rolling samples per specialty. Re-run after geometry or installation changes.
