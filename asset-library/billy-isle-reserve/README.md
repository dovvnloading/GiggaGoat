# Billy Isle Reserve · Volume 01

**120 original static mesh assets for future GiggaGoat work.** Six coordinated
families contain 20 distinct designs each. Colour variants, preview images and
alternate file formats do not inflate the count.

Everything is staged under `asset-library/billy-isle-reserve/`. There are no game
imports, spawn entries, collider registrations or Vite entry points. This reserve
is not added to the playable island or copied into its production build.

![Selected original mesh renders](review/overview.jpg)

## Browse the collection

- [Complete asset index](INDEX.md): direct model links and measured costs.
- [Machine-readable manifest](manifest.json): stable IDs, dimensions, paths,
  materials, triangles and staged status for every delivered GLB.
- [Art direction](ART_DIRECTION.md): source paintings, family language and budgets.
- [Art review and limitations](review/ART_REVIEW.md): observed defects and revisions.
- [Technical report](review/technical-report.json) and
  [Three.js loader report](review/three-loader-report.json): reproducible checks of
  the delivered files, including any warnings or failures.
- [Native-scene report](review/editable-report.json): all six Blender files
  reopened successfully, with all 120 named asset collections present.
- [Before/after comparison](review/critique-before-after.jpg): six representative
  corrections from the 36 retained pre-revision renders.
- [Critique pass 2](review/critique-pass-2.jpg): six further rebuilds from a
  true-scale lineup and rear-view review of all 120 meshes.

The delivered GLBs total **13.35 MB** (decimal), **340,080 triangles** across the
whole collection. Median complexity is **2,620 triangles**, with a **480–6,864**
range. All 120 passed the byte-level validator and the installed Three.js loader.

| Family | Models | Examples | Contact sheet | Editable scene |
|---|---:|---|---|---|
| Hoofington | 20 | Cider press, wheelbarrow, beehive, cold frame | [Garden & farm](review/hoofington.jpg) | [hoofington.blend](editable/hoofington.blend) |
| Downtown | 20 | Espresso cart, parcel lockers, bus shelter, roof turbine | [Daily life](review/downtown.jpg) | [downtown.blend](editable/downtown.blend) |
| Baa-ardwalk | 20 | High striker, claw cabinet, coconut shy, duck pond | [Amusements](review/boardwalk.jpg) | [boardwalk.blend](editable/boardwalk.blend) |
| Old Lighthouse & harbour | 20 | Lobster pot, net frame, lens stand, diving helmet | [Working harbour](review/harbor.jpg) | [harbor.blend](editable/harbor.blend) |
| Crane Yard & Dam | 20 | Maintenance machinery, lifting gear, valves, survey equipment | [Maintenance](review/works.jpg) | [works.blend](editable/works.blend) |
| Whispering Pines & Mt. Gigga | 20 | Trail equipment, campsite supplies, ranger furniture | [Outdoor life](review/wilds.jpg) | [wilds.blend](editable/wilds.blend) |

Each model has an individual image under `previews/<family>/`. These are actual
mesh renders. Contact sheets combine them with names, dimensions and triangle
counts for fast visual comparison.

## Local catalogue and 3D viewer

From the repository root, install the existing project dependencies and start
the separate catalogue server:

```bash
npm ci
python3 asset-library/billy-isle-reserve/source/serve.py
```

Open **http://127.0.0.1:4187**. The catalogue provides search, family filtering,
asset details, downloads and an interactive inspection viewport. It uses the
repository's installed Three.js package, with no CDN dependency or change to the
game's dependency declarations. Stop the server with **Ctrl+C**.

Thumbnails and the static catalogue remain useful without WebGL. JavaScript
syntax and HTTP routes were checked. A complete browser UI walkthrough was not
completed because the available browser could not reach the local server; see
the [review record](review/ART_REVIEW.md).

## Delivered files

| Path | Contents |
|---|---|
| `models/<family>/*.glb` | 120 standalone glTF 2.0 binaries with embedded geometry and materials |
| `editable/*.blend` | Six editable family scenes retaining separate modelling parts |
| `source/` | Original Blender builders, shared modelling vocabulary and review utilities |
| `metadata/*.json` | Per-asset measurements, source mapping, costs and staged status |
| `manifest.json` | Combined inventory consumed by the catalogue |
| `palette.json` | Shared material colour palette |
| `previews/<family>/*.jpg` | Individual actual-mesh renders |
| `review/` | Contact sheets, technical reports and art-review evidence |
| `review/before/` | Pre-revision renders retained for documented findings |
| `review/before-pass-2/` | Renders of the six models replaced in critique pass 2 |
| `catalogue/` | Standalone local asset catalogue, separate from the game |

Each native scene places named asset collections on a **7 metre grid**. Collections
retain separate modelling parts and a description, so a crank, handle, panel or
wheel can be edited. Canonical GLBs are generated per asset. Exporting an entire
family scene would export the display grid; use the builder to reproduce the
documented origin and axis frame.

## Scale, axes and materials

| Property | Delivered GLB | Blender source |
|---|---|---|
| Units | Metres | Metres |
| Up | `+Y` | `+Z` |
| Principal front | `+Z` | `-Y` |
| Origin | Base centre; ground at `Y = 0` | Normalized before export; collections are offset on the display grid |
| Dimensions | Width × height × depth in `manifest.json` | Native authored proportions |

Each GLB consolidates its visible parts into one mesh, with one primitive per
used material. Colours are opaque PBR values; no remote image fetches, UV textures
or mandatory compressed-mesh extensions are required. Preserve the authored
proportions and material assignments when selecting assets for later work.

These are **static visual meshes**. They supply no rigs, animations, physics
colliders, UV texture layouts or LOD variants. Intersections between assembled
solid parts are intentional; these are not watertight collision hulls. Separate
source parts offer a starting point for articulation, but their presence is not
an animation or gameplay contract.

## Rebuild and inspect

Run these commands from the repository root. Model generation requires Blender
with its bundled glTF exporter. The production pass used Blender 4.3.2.

```bash
# Rebuild all models, actual-mesh previews and editable family scenes.
blender -b -t 4 --python asset-library/billy-isle-reserve/source/build.py -- --render --blend

# Rebuild one asset using its stable ID from INDEX.md or manifest.json.
blender -b -t 4 --python asset-library/billy-isle-reserve/source/build.py -- --only farm-apple-press --render

# Rebuild one family and its native scene.
blender -b -t 4 --python asset-library/billy-isle-reserve/source/build.py -- --family harbor --render --blend

# Inspect delivered geometry and refresh the inventory/report.
python3 asset-library/billy-isle-reserve/source/validate.py --write

# Parse every GLB with the game's installed Three.js GLTFLoader.
node asset-library/billy-isle-reserve/source/check_three.mjs

# Reopen and check all native family collections.
blender -b -t 4 --python asset-library/billy-isle-reserve/source/check_editable.py

# Recompose labelled sheets after renders or metadata change; requires Pillow.
python3 asset-library/billy-isle-reserve/source/contact_sheets.py
```

The standalone Python validator uses the standard library. `check_three.mjs`
requires the repository's npm dependencies. Contact-sheet composition requires
Pillow. Render and export tools write only into this reserve directory.

Validation checks delivered files against the declared registry, rejects duplicate
geometry and zero-area triangles, and verifies inventory measurements, floor
origins, materials and dependency isolation. Reports expose larger hero props
instead of treating every asset as equally cheap. Passing those checks does not
measure browser rendering performance.

## Future use

Choose an asset by stable ID, review its measured costs, then author the colliders,
animation pivots, LODs and interaction behaviour needed for its intended use.
Check its scale beside the approved goat and its appearance under the game's
lighting before registering it in a scene. The neutral preview studio is useful
for inspecting forms; it is not evidence of an in-game placement or performance
budget.

Original mesh geometry follows the repository's **CC0-1.0 custom-asset convention**.
See [LICENSE.txt](LICENSE.txt) for the collection's dedication.
The models are authored for this reserve rather than downloaded from an external
asset pack. Existing repository code and assets retain their respective licensing.
