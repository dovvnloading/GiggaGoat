# GiggaGoat

A wobbly-physics goat sandbox for the browser: lick, headbutt, climb and build your way across
Billy Isle, and grow GIGGA by causing stylish chaos. See [docs/DESIGN.md](docs/DESIGN.md).

## Christmas on Billy Isle — the Winterlight Festival

December brings snow, garlands, wreaths, candy canes, wrapped presents, glowing street lights,
and a Christmas adventure across all eight districts. The festival opens automatically from
**December 1 through January 6**. Choose **Christmas free roam**, then press **N** for the
Winterlight journal (or **Pause → Island → Winterlight Festival** with a gamepad).

- **Snowman of Gigga Proportions:** find 12 hidden snowballs and bring them to the Hoofington
  workshop in bundles of four. Each festive bleat builds another part of Sir Snow-a-Lot.
- **The Great Tinsel Tangle:** recover nine lost decorations and return them to the three
  town light stations. The restored stars and Christmas displays stay in the world.
- **Special Baa-livery:** find six misplaced parcels and deliver each pair to its town's giving tree.
- **One Glorious Christmas Baa:** finish the three adventures, then light the great Winterlight
  Tree in Downtown with **E / gamepad X** for the finale.

Touch the floating snowflake-marked collectibles to pick them up. Track a chapter in the journal
and follow its snowflake marker on the minimap; the tracker names your nearest objective and its
distance. There is no timer. Every find and hand-in saves immediately, and the complete festival
awards **456 Cud Coins** without repeat payouts. Gigs, party rounds, vehicle rides and build mode
pause festival collection.

The journal's **Seasonal / Always on / Off** controls let you visit Christmas outside the season or return to
your usual island. **Full / Gentle / Off** snowfall controls only the falling particles; progress
and snowy scenery are preserved. The event respects reduced-motion preferences and the normal
audio settings. The original winter hoofprints and snow-goat sculpting still work too.

Implementation and validation notes: [Winterlight Festival review](docs/art/qa/winterlight-festival.md).

### Wave 3 · Summit sleigh

Find the candy-cane arch beside the dish on Mt. Gigga, or press **N → Visit summit sleigh**
in Christmas free roam. Press **E / gamepad X** to board or park. Drive with **WASD / left stick**,
boost with **Shift / RB**, and fire the Box-O-Blaster with **Space, left mouse or RT**.
The sleigh handles altitude. Turn until the arrow points up and the distance starts falling.

- **Midnight Mail** has nine deliveries. When the star turns green, fire a present into the chimney.
- **Wreath Rally** sends you through fourteen wreaths across Billy Isle.
- **The Big Thaw** alternates eight wreaths with eight frozen chimneys. Fire twice to crack the
  ice and deliver the gift.

The blizzard builds and eases during flight. Use **Snow settings → Snowfall → Gentle** for
better visibility. Each stop saves, misses cost nothing, and there’s no timer. Board again
after each finish to fly the next route. First clears award 90, 120 and 160 Cud Coins.

## Local discoveries

Look for animated roadside vignettes around Billy Isle, from the Hoofington breakfast bell to the keeper's signal lantern. Get close and bleat (E / gamepad X) to trigger a little scene and earn Cud Coins on your first discovery. You can revisit for another reaction after a short cooldown; discoveries persist with your normal save. They are optional and stay out of active gigs and party modes.

## Free-roam playgrounds (FR-001 first slice)

Look for the Rhino Rescue and Toybox Stunts signs near Crane Yard and the Boardwalk. At the Crane Yard, little rhinos are stuck in six crates: headbutt or charge into each crate to bust it open and a little rhino hops out. There is no timer and nothing to fail. Free all six and the big rhino foreman trumpets, then hands over the Rhino-Burp Foam-zooka at the loader: it hoses rainbow foam that swells into bouncy blobs and floats loose props. See [the feature request report](docs/feature-requests/FR-001.md).

## Living Downtown

Downtown Bleatsville now has a resident cast with market, shopping, café, delivery and walking routines. Follow the main street into the square, watch the fountain and shop windows as the day changes, or bleat near a resident to get a local response. Rain sends residents toward shelter; ordinary activity resumes when it clears. Headbutt the produce crate at the market to scatter a small, physical display of apples and oranges. Residents and the market respect active gigs, party matches and build mode.

Trees, grass, fabric, café steam and harbor motion share a seeded wind field. Residents use the shipped animated character models; nearby footsteps, reactions and fountain water use the existing spatial audio engine and sound settings.

Implementation scope, reproducible captures and remaining acceptance work are documented in
[the Downtown pilot review](docs/art/qa/living-world-pilot.md).

## Extraordinary traffic

Five rare local customs now join Billy Isle's ordinary traffic: the horned, twin-turbine **Starfall GT** near the Dam; the six-wheel **Lawnmageddon** around Hoofington; **Sundae Afterburner**, a rocket ice cream van from the boardwalk; **The Royal Baa**, a crown-topped limousine with a rear spa in Downtown; and **Bass Cathedral**, a rolling speaker stack from the record shop district. Bleat near Bass Cathedral for a brief musical acknowledgement.

Their first appearance opportunity occurs after roughly a minute of free roam, with further opportunities about every three to four minutes. At most two are active, and a sighting stays around while you follow it. Appearances wait for a clear home road outside your view; active gigs, party modes and other traffic-disabled modes pause the schedule.

The [specialty vehicle review](docs/art/qa/specialty-vehicle-review.md) records the visual critiques, corrections and mechanical checks. For a closer look during development, open `/src/core/specialty-lab/` after starting the game server.

## Friends around Noni’s

Beth and Skyler now spend their time together outside Noni’s Metal Records in Downtown. They chat, stroll a short stretch of the frontage, and react to the music. **Sailor** hangs out beside Noni with sea-glass teal hair.

Occasionally Beth takes Skyler around the island in their pearl-white **Pearl Regent GT** convertible. Both real characters sit in the open cabin, with Beth at the wheel. The first departure opportunity comes after 90–135 seconds of free roam; later visits at the shop last five to seven minutes between drives. They wait for a clear road and an unseen moment to leave or return, and stay in the car if you follow them. Gigs, party modes and build mode pause the routine.

For a close look during development, open `/src/core/companions-lab/`. Its desktop controls inspect the shared hangout, Sailor and Noni, and the occupied car in the production game. See [the companion review](docs/art/qa/companion-outings.md) for implementation and verification notes.

## Living Billy Isle roadmap

Track the living-world work, district backlog, milestone acceptance criteria and adversarial quality gates in
[docs/art/LIVING_WORLD_ROADMAP.md](docs/art/LIVING_WORLD_ROADMAP.md). Its acceptance boxes remain open until the implementation, evidence and independent reviews meet the stated gates.

Choose **Free roam** to play. Open the **Field guide** with **M** or the gamepad **View / Select**
button. Pick a district on the map to pin it or track a Goat Relic. Follow the minimap diamond
and the HUD bearing, then touch the golden goat to collect it. The guide remembers your visits
and all 50 finds. Each relic earns 5 Cud Coins, with 20 extra for finishing a district.
## Develop

```bash
npm install
npm run dev      # local dev server
npm run ci       # typecheck + tests + production build (what CI runs)
```

## Layout

| Path | Lane |
|---|---|
| `src/physics/` | Physics core (Rapier): stepping, goat active ragdoll, tongue, headbutt, impulses |
| `src/world/` | Billy Isle: terrain, water, POIs, roads, dressing, stylised renderer, colliders, viewer |
| `src/gameplay/` | Engine-agnostic rules: abilities, style/combo/GIGGA, Hay-Build, Cud Coins, unlocks |
| `src/chaos/` | Water and buoyancy, breakables, chain reactions, surfaces, trampolines, launch pads |
| `src/modes/` | Party-mode rules (Rising Tide, King of the Peak, Hay Heist) and bot goats |
| `src/gigs/` | Goat Gigs free-roam jobs |
| `src/core/`, `src/main.ts` | The playable game: wiring, camera, input, HUD, menus (integration tasks only) |
| `docs/art/hifi/` | Reference art (see `docs/art/README.md`) |
