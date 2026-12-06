# Beth, Skyler and Sailor — Downtown companions

## Player experience

- Beth and Skyler share two short, parallel strolling routes outside Noni’s Metal Records. Their starting positions are two metres apart at the standard island scale. They face each other while chatting and stop together when a player approaches either one.
- Sailor’s canonical name and asset ID replace the misspelled Sailer. She stands and strolls beside Noni, reacts to the record-shop music and has sea-glass teal hair with deeper blue-green strands.
- Beth drives the pearl-white Pearl Regent GT with Skyler in its passenger seat. These are the same animated character instances used on foot; their pedestrian colliders are disabled while seated.

## Vehicle and animation

The bespoke open-top GT has a sculpted bonnet, shaped wheel openings, champagne inlay, polished trim, a detailed grille, forged wheels, a cognac and cream interior, windscreen, mirrors, dashboard and steering wheel. The existing traffic renderer supplies wheel rotation, front-wheel steering, suspension, brake lamps, indicators, night lighting, contact shadows and spatial engine/horn audio.

Detailed geometry is 18,262 triangles in 28 draws; distant geometry is 3,342 triangles in 13 draws before the two occupants. Both are bounded by the same native 1.70 × 1.30 × 3.45 m traffic envelope. Passenger transforms follow the rendered chassis interpolation, pitch and roll. Beth keeps both hands at the wheel; Skyler can acknowledge a nearby bleat.

Sailor retains her original geometry, skeleton, skin weights and both detail levels: 7,589 close and 810 street triangles. The UV-aware material rebake changes her hair pigments while preserving face, clothing, jewelry and all non-image binary data. The lossless embedded texture increases this one GLB from approximately 0.77 MB to 1.70 MB; no draw calls are added. `tools/art/recolor-sailor-hair.py` reproduces the change and is idempotent on the finished model.

## Schedule and safety

The seeded first departure opportunity occurs after 90–135 seconds of enabled play. Later hangouts last 300–420 seconds. An outing follows a complete existing paved traffic circuit and returns near the home street. Both characters and the car must have loaded before departure; the pair’s assets preload so the car can be discovered before a first visit to Downtown.

The home handoff requires the player to be at least 90 m away. A car appearance or removal requires at least 190 m, beyond the fleet’s longest visible range. A player watching the pair postpones departure, and a player following the car postpones its return. These distance checks avoid visible teleportation; this change does not add a visible door-opening or boarding sequence.

Spawns check dry ground, same-lane headway, oncoming traffic, residents, dynamic obstacles and Rapier collision shapes. Returns also check that both reserved sidewalk homes remain clear. Disabled modes pause the clock and traffic. Flood recovery waits for safe, dry and unseen homes.

## Verification

- The production and alternate island seeds retain every requested resident and clear complete routes against the real Rapier world.
- Behavioral tests cover the seeded schedule, mode pauses, unloaded assets, observed homes/roads, blocked/flooded spawns, clear home returns, full circuits, following the car, and braking for the goat.
- Game integration tests verify same-tick departure, shared car occupancy, disabled sidewalk colliders, full-lap return and reuse of the original actor objects and collider handles.
- Geometry tests cover vehicle bounds, tyre contact, open seats, lamp interfaces and detail budgets. Actual GLB skeleton tests check seat anchoring under chassis rotation and island scaling.
- Static mesh inspection found feet below the sill and a gap between Beth’s hands and the wheel; the seated poses were corrected before the final review.
- The full resident tour exposed a transient 682,783-triangle frame above High’s existing 650,000 limit. A current-frame preflight now counts visible draw ranges, instances, material passes and sun shadows before rendering, then selects simpler scenery LODs when necessary. Character and vehicle detail, draw distance and the strict test limit are preserved. Peak diagnostics retain the exact resident, camera and shadow context for future regressions.
- TypeScript and the production build are checked with the repository’s existing commands. The PR runs the full repository CI gates.

### Model inspection

These supplemental renders use the actual production geometry, skins, materials and seated poses. They are isolated asset inspections, rather than game screenshots.

![Pearl Regent GT with Beth driving and Skyler seated alongside](companions/pearl-regent-front.png)

![Seated feet contained within the cabin](companions/pearl-regent-side.png)

![Beth’s hands fitted to the steering wheel](companions/pearl-regent-cabin.png)

![Sailor’s finished teal hair from three angles](companions/sailor-teal.png)

### Visible game review

`/src/core/companions-lab/` boots the production game and offers the pair’s hangout, Sailor/Noni, and occupied car. Review front/rear/side/raised views, daylight/night, high/low graphics, frozen/running physics, and Free Roam. Diagnostics explicitly fail a legacy goat fallback and require the approved animated `goat_hero.glb`.

The connected and cloud browsers could not reach the editing workspace’s local server during implementation. The static renders are geometry/material evidence, not screenshots of a live game session. Release verification must include a visible production-WebGL playthrough and post-merge GitHub Pages check; record those outcomes with the pull request.
