# Billy Isle Reserve — art direction

Billy Isle is a friendly, present-day coastal island with theatrical physics
and a goat's-eye view. Objects should look useful before they look decorative:
someone winds this hose, oils this machine, tends this garden, or closes this
stall at night. Humour comes from proportions and assembly, with occasional
split-hoof emblems rather than a joke printed on every surface.

## Sources and purpose

The visual sources are the repository's [art rules](../../docs/art/README.md),
[key art](../../docs/art/hifi/07_key_art.png), and district paintings 08–15.
The [lived-in world brief](../../docs/art/LIVED_IN_WORLD.md) asks for evidence of
construction, maintenance and use while preserving the island's silhouettes.

The shipped library already covers thousands of generic crates, cones, benches,
trees, buildings and vehicles. This collection concentrates on working-life
assemblies and distinctive equipment that suggest new local stories. It
expands that vocabulary without replacing the approved goat or district art.

## Shape rules

1. **Recognisable silhouette.** Give every object a main body, support and
   working part. An apple press needs a screw and press bed; a foghorn needs a
   trumpet mouth and compressor; a hose reel needs a drum and hose path.
2. **Detail hierarchy.** Primary volumes establish the object. Secondary forms
   explain function. Small hardware should explain an attachment or improve a
   close view, rather than cover a weak form.
3. **Soft edges.** Broad bevels and modest cylinder segment counts match the
   paintings better than razor edges or tiny subdivisions.
4. **Real thickness.** Rails, rims and handles use solid geometry. No invisible
   sizing triangles, billboards or negative-scale tricks.
5. **Purposeful asymmetry.** A crank, off-centre tray, folded map or hanging tool
   provides a front and a story. Random noise does not provide craftsmanship.
6. **Native scale.** Dimensions are metres. Small objects are allowed to be
   small; important levers and handles are thickened for readability. Do not
   stretch models into arbitrary collider boxes.

## Families and colour

| Family | Shape and material language | Main colours |
|---|---|---|
| Hoofington | Garden metal, timber, pottery, cream enamel, open containers | Barn red, leaf green, hay, cream, wood |
| Downtown | Service carts, civic fixtures, retail displays, dark frames | Mint, coral, butter, lavender, cream, navy |
| Baa-ardwalk | Oversized targets, scallops and geometry stripes | Coral, aqua, candy pink, hay, cream |
| Keeper & harbour | Sturdy frames, rope, dark fittings, brass instruments | Navy, teal, wood, brass, cream, red |
| Yard & dam | Protective cages, valves, lifting points and wide feet | Safety yellow, blue, concrete, rubber, steel |
| Pines & peaks | Packable equipment, shelters, trail furniture | Pine green, moss, ochre, wood, cream, red |

[palette.json](palette.json) records the shared palette. Opaque, untextured PBR
colour blocks carry the style. Most colour area belongs to a few dominant tones,
with hardware as accents. The preview studio is a review environment; it does
not predict exactly how the game's renderer will shade these models.

## Acceptance and deliberate limits

- Count distinct designs, not recolours, alternate formats or renders.
- Judge contact sheets at thumbnail size, then inspect questionable forms from
  other angles. A passing exporter is not an art review.
- Prefer under 5,000 triangles for ordinary props. More elaborate assemblies
  may use up to 12,000; expose actual costs in the catalogue.
- Consolidate each GLB to one mesh with one primitive per used material.
  Keep materials below 12, and aim lower for repeated scenery.
- Editable source scenes retain modelling parts. Exported props are static.
  Animations, colliders, LODs, UV atlases and integration are future work.
- Keep everything outside `public/`, `src/` and the Vite entry points. The
  playable island must not import or load this reserve collection.
