# Billy Isle Reserve · Art review record

**Scope:** 120 distinct static props, reviewed as a reserve collection for future
use. No game placements, interactions or character changes are included.

## Method and evidence

The builders were guided by the repository's district paintings and
[art direction](../ART_DIRECTION.md). Review used actual Blender renders,
family contact sheets, individual close views, source geometry and measured
asset costs. Implementation agents reviewed their own work; other AI agents
also challenged assemblies and silhouettes they had not authored. This is an
agent review record, not a claim of independent human art approval.

The first export was treated as a draft. Weak forms and physical contradictions
were revised, exported again and visually rechecked. The [before directory](before/)
retains 36 pre-revision images. Each filename is its stable asset ID; the current
comparison is `../previews/<family>/<same-id>.jpg`. Contact sheets show final models:
[Hoofington](hoofington.jpg), [Downtown](downtown.jpg), [Baa-ardwalk](boardwalk.jpg),
[harbour](harbor.jpg), [works](works.jpg) and [wilds](wilds.jpg).

## Farm and town corrections

| Asset ID(s) | Observed problem | Implemented correction |
|---|---|---|
| `farm-wheelbarrow` | Independent tray panels left visible open corner seams. | Replaced them with one continuous thick pressed tray and a genuine open interior. |
| `farm-cold-frame` | Glazing floated above the timber sides; hinge/support geometry did not agree. | Built sloping side walls and fitted the closed lid, frame and rear hinges to them. |
| `farm-hen-house` | Flat box left a dark gable void; ramp cleats were buried. | Added a closed gable, fascia and vent; placed cleats on the actual ramp slope. |
| `town-roof-turbine` | Straight radial blocks read as a crown, rather than a ventilator. | Authored bowed, swept louvres and a domed crown. |
| `farm-potting-bench`, `farm-garden-cloche`, `town-florist-trolley` | Capped cone/rim geometry hid the soil and made flowerpots look sealed. | Added hollow wall/lip profiles and exposed soil; planted the trolley's front parking feet. |
| `farm-seed-spreader` | A solid pale cap closed the hopper. | Built an open funnel, recessed seed surface, rim and connected feed outlet. |
| `farm-watering-can` | Fill recess was below the lid surface and disappeared. | Raised the dark opening into the visible rim. |
| `farm-feed-trough` | Reversed side taper left the top rails disconnected. | Corrected the outward flare so the walls meet the floor and rails. |
| `town-arcade-cabinet` | Coin panel was embedded in the sloping cabinet shell. | Moved the panel and slot onto the exterior surface. |

## Boardwalk and harbour corrections

| Asset ID | Observed problem | Implemented correction |
|---|---|---|
| `fair-duck-pond` | Water stood above the rim and read as a countertop. | Raised perimeter rails around recessed water; seated the ducks at the surface. |
| `fair-claw-cabinet` | Blank lower cabinet omitted the prize retrieval function. | Added a framed dark retrieval hatch with a projecting sill. |
| `fair-skeeball` | Lane obscured the lowest cup; balls intersected a simple return lip. | Lowered the lane, arranged three readable targets, joined the backboard and built a return trough. |
| `fair-coconut-shy` | Middle target was largely hidden by the canopy in the review view. | Lowered that target and raised the supported canopy. |
| `harbor-lobster-pot` | Open barrel cage lacked a readable trap entrance. | Added inward-tapering funnels at both ends and cross lashings; retained negative space. |
| `harbor-net-frame` | Thin pale grid disappeared at thumbnail size. | Thickened/darkened the cords and tied the corners to the frame. |

The trap and net received a further geometry-cost pass. Removing imperceptible
bevel rings from narrow cords reduced the revised lobster pot from 11,120 to
3,440 triangles and the net frame from 6,828 to 3,228, without removing their
reviewed functional details.

## Yard, dam and outdoor corrections

| Asset ID(s) | Observed problem | Implemented correction |
|---|---|---|
| `works-air-compressor` | Front feet appeared detached. | Added connecting stanchions. |
| `works-survey-tripod` | Spreaders overshot the legs. | Computed attachments along the actual leg segments. |
| `works-lifting-spreader` | Lifting beam floated above an unrelated wood block. | Replaced it with a grounded two-post maintenance cradle. |
| `works-wheel-chocks` | Treads were buried in their slopes. | Corrected tread height and slope placement. |
| `works-pipe-valve` | Pipe ends were solid discs. | Built hollow annular body and flanges. |
| `works-pump-skid` | Inlet appeared painted onto the body. | Added a true hollow inlet and collar. |
| `works-hose-cart` | Seven thin coils added density and cost without useful readability. | Used five chunkier coils; reduced 5,800 triangles to 4,960. |
| `wilds-trail-backpack`, `wilds-storm-lantern`, `wilds-camp-stove` | Portable objects were too large beside the approximately 1.2 m goat reference. | Rescaled them uniformly; final heights are about 0.803 m, 0.453 m and 0.639 m respectively. Backpack straps were also fitted to the pocket. |
| `wilds-bird-feeder`, `wilds-ranger-cabinet`, `wilds-trail-camera` | Posts or supports poked through roofs/covers. | Shortened supports to end within their intended structures. |
| `wilds-rope-rack` | Rope loops were stretched on the wrong local axis and hung unattached. | Elongated loops vertically and raised them into the rail. |
| `wilds-ridge-weather-mast` | Anemometer cups were pancake shapes. | Built hollow hemispherical cups with tangential orientation. |
| `wilds-rain-collector` | Funnel was a dark flat cap. | Replaced it with a hollow frustum. |
| `wilds-gnawed-stump` | Symmetric form and repeated stripes resembled an hourglass trophy. | Rebuilt it as an asymmetric pointed stump with chipped facets. |
| `wilds-boot-brush` | Long regular slats resembled a tiny bed. | Added short, blunt, clearly visible bristle tufts. |
| `wilds-hiking-poles` | Basket rings were unattached to the poles. | Connected solid plastic baskets to the shafts. |

## Critique pass 2

The original renders frame every prop alone from the front. This pass also
rendered each family at true scale beside the hero goat (`goat_hero.glb`) and
viewed all 120 meshes from the rear three-quarter angle. No unfinished back
faces, missing undersides or scale outliers were found. Six designs still read
wrongly at thumbnail size and were rebuilt in source. The previous renders are
kept in [before-pass-2](before-pass-2/), and the
[comparison sheet](critique-pass-2.jpg) shows both versions.

| Asset ID | Observed problem | Implemented correction |
|---|---|---|
| `town-bike-rack` | Five-segment pointed loops read as little house outlines, not bent tube. | Rounded inverted-U hoops with foot collars. 428 → 764 triangles. |
| `town-post-box` | Red box, cream cap and navy plinth almost cloned `town-newspaper-stand`. | Rebuilt as the Downtown painting's kerbside mailbox: round-topped red box, envelope badge, slot hood and lock on a timber post. |
| `farm-harvest-basket` | 22 cm apples read as melons or pumpkins beside the goat. | Eight 15 cm apples, heaped two deep. |
| `harbor-mooring-bollards` | The mooring lead was one stiff straight rod ending in mid-air. | The lead now sags off the foot onto the dock and ends in a flat coil. |
| `harbor-keeper-workbench` | The large blank cream backboard read as a wall panel. | Teal-framed pegboard with peg holes, hammer, screwdriver and a hung rope coil. 6,024 triangles: hero tier, inside the existing 7k ceiling. |
| `wilds-gnawed-stump` | The whole body was one cone, and its pale tip read as a snow-capped peak. | Straight bark trunk with root flares and a cut lip, an off-centre pale pencil-point gnaw, and the felled log lying behind it. |

Kept on purpose: the Kid Arcade's saturated purple matches the Downtown
painting's arcade frontage. The wheelbarrow (2.03 m with grips) and hen house
(2.12 m) are generous but read correctly next to the goat.

## Verification boundaries

### Final export corrections

The binary inspection found ten small pivot inaccuracies caused by measuring
rotated object bounding boxes. The exporter now measures evaluated mesh vertices,
including bevels, to centre the real geometry and put its lowest point on the
ground. A zero-length rope segment on the buoy rack was replaced with a correctly
connected hanger. Materials explicitly export as single-sided. These were export
and geometry corrections, in addition to the 36 illustrated art revisions.

Final checks: 120 registered designs, 120 passing GLBs, 120 successful Three.js
loads and 120 nonempty asset collections reopened across six Blender files.
No zero-area triangles, missing previews, duplicate geometry or external texture
dependencies were found. Six detailed props exceed the ordinary 5k target but
remain below 7k; the report exposes them for placement budgeting.

The pipeline review also added a registry-completeness gate and fixed targeted
native builds so exporting one model cannot truncate its family scene. Catalogue
camera source was corrected for a stable Y-up top view, aspect-dependent framing
and residual orbit damping; those source fixes still need a real browser walkthrough.

See the [comparison sheet](critique-before-after.jpg) for selected before/after
images and the [native-scene report](editable-report.json) for collection counts.

The repository typecheck and production build passed, and the built `dist/`
excludes this reserve. Catalogue HTTP routes and JavaScript syntax were checked.
**A full browser UI walkthrough was not completed:** the available browser could
not reach the runtime's local catalogue server. Do not interpret HTTP or syntax
checks as proof of camera controls, filtering, keyboard behaviour or GPU rendering.

The [technical report](technical-report.json) records binary-geometry checks; the
[Three.js report](three-loader-report.json) records the actual installed
`GLTFLoader` parse results. Their explicit counts, failures and warnings are the
technical acceptance evidence. Neither report exercises the game or measures FPS.

The renders establish inspectable static geometry under a studio setup. They do
not establish in-game lighting match, collision, animation, route safety, device
performance or interaction quality. Future integration needs those reviews, along
with any required rigs, colliders, UV work and LODs. No human sign-off or production
gameplay approval is implied by this collection's staged status.
