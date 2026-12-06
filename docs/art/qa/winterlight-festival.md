# Winterlight Festival

## Intent

Give Billy Isle a Christmas identity that reaches the towns, the daily atmosphere and the
player's exploration. The event is an additive free-roam layer: the island's existing snow
surfaces, weather, aurora, footprints and characters remain the foundation.

## Player experience

The festival runs automatically December 1–January 6 using the player's local calendar.
The title menu opens Christmas free roam. N opens the illustrated festival journal; gamepad
players use Pause → Island. The journal can explicitly enable or disable the event at any time.
Snow particle density is independent of terrain and progress.

The four chapters connect 27 pickups and eight activity stations across all eight districts:

| Chapter | Find | Return / result | Milestone coins |
| --- | --- | --- | --- |
| Snowman of Gigga Proportions | 12 hidden snowballs | Three bundles of four build Sir Snow-a-Lot in Hoofington | 100 |
| The Great Tinsel Tangle | Nine lost decorations | Restore three town light displays | 75 |
| Special Baa-livery | Six Christmas parcels | Three deliveries fill giving trees with presents | 75 |
| One Glorious Christmas Baa | Complete the first three chapters | Bleat at the Downtown tree to light it and celebrate | 125 |

Each of the 27 finds also grants three coins, for 456 total. There are no timers or repeat
payouts. Players can collect any type of item while following a different chapter. Tracking
prioritizes a ready hand-in, then the closest eligible find. A snowflake marker on the minimap
and a target name/district/distance in the tracker make each objective discoverable.

## Presentation

- Snowy branch skirts, large sculpted trees, wrapped gifts, looped ribbons, striped candy canes,
  warm lanterns, hanging stars and individually dressed building eaves.
- Wreaths, garlands, tiny icicles, street-spanning swags and wrapped lampposts around the towns.
- A giant three-stage snow-goat with horns, scarf, hat, carrot nose and coal details.
- Shared collectible meshes with contrasting ground rings, gentle bobbing and rotation.
- Restored town stars, delivered gift displays and a progressively brighter finale tree.
- A bounded pool of celebratory gold stars; reduced-motion mode removes the burst, bobbing,
  rotation and animated twinkle. Ambient and interaction bells use the existing audio engine.
- Painted purple/gold panels and hoof tabs from the shipped UI with bespoke Christmas icons.

## Runtime and save contracts

`gameplay/winterlight.ts` owns pure content, progression, target eligibility, calendar rules and
save normalization. `core/WinterlightFestival.ts` owns free-roam proximity, messages, reward
dispatch and seasonal colliders. `world/winterlight-layout.ts` provides one deterministic layout
to gameplay, guidance and rendering. `world/winterlight-visuals.ts` batches scenery into spatial
groups and shares pickup meshes. GameMenu owns modal pause/input/audio transitions and saves
immediately when the event revision changes.

Progress lives in the existing version-1 game save under the optional `winterlight` field.
Missing legacy fields produce a fresh event without touching the wallet or other progression.
Restoring event state never emits a reward. Switching seasons, changing the date or reloading
preserves earned progress. Explicitly choosing summer turns the festival off so the calendar
override cannot silently override the player's choice.

Placement avoids roads, sidewalks, water, colliders, spawns, relics, existing discoveries,
town activities, ride homes/stops and playground stations/targets/gates. Snowman collision grows
with each construction stage and disables with the event or during party rounds. Collection
and hand-ins pause during gigs, parties, build mode, rides and other active playground trials.

## Automated validation

The dedicated pure progression tests cover calendar boundaries, overrides, invalid IDs,
bundle thresholds, correct destinations, legacy/corrupt saves, tracking and a complete campaign
with save/reload after every action. They verify exactly 456 coins and no duplicate rewards.

The integrated tests use the production island and real Game physics: all 27 pickups and eight
stations exist, placement is safe/deterministic, nearby target selection works, mode/altitude
gates are enforced, real bleats construct the snowman, collision heights match its stages and
save/reload keeps the wallet consistent. A regression test specifically protects the boardwalk
ride and stunt playground from seasonal station overlap.

World tests verify site coverage at multiple terrain resolutions, staged/restored visibility,
bounded geometry and cleanup. Existing menu, HUD, audio, save-loop and winter tests cover
the surrounding integration. A Chrome journal regression checks keyboard access, focus return,
close-key consumption and desktop layout at 1280×720 and 1920×1080. CI is required before merging to main.

## Visual review

Use the playable game at desktop 1280×720 and 1920×1080, verify the approved animated
`goat_hero.glb`, inspect Hoofington, Downtown and the Baa-ardwalk in daylight and dusk, then
review all snowman stages and the completed tree. The isolated `/src/core/winterlight-lab/`
review page uses the real Game and GameView without loading or saving the player's game.
Its controls are for visual verification; they are not included in the main gameplay UI.

The release pull request records observations from the published build after deployment.
