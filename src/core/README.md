# Gigga-Goat — core game loop

Run `npm run dev` and open the Vite root URL. Choose **Free roam** to explore Billy Isle, **Party** to start a bot round, or **Field guide** to choose a district or relic before setting out. **Settings** opens the control, graphics and sound options.

## Free roam and Goat Gigs

Open the field guide with **M** or the gamepad **View / Select** button. Choose a district to see its painting, clue and collection progress. Track a relic to place a gold diamond on the minimap and in the world. The HUD shows its bearing, distance and elevation. Touch a golden goat to claim 5 Cud Coins. Collecting every relic in a district pays a 20-coin bonus. The 50 relics span all eight districts.

Eight bright yellow **E · GIGS** boards mark the island POIs. Walk within 9 metres of a board (same height) and press **E** (gamepad **X**) to inspect the currently posted contracts; offers refresh every three minutes of free-roam simulation. Choose an offer with mouse/keyboard/gamepad. The director only accepts the real posted offer ID after the in-world proximity check, not developer practice runs.

The HUD gives the active contract, next objective, progress, time left, and live medal **pace** (skill conditions still determine the final medal). Gold rings, floating direction arrows and signs mark contract checkpoints, targets and destinations. Temporary parcels, gnomes, towers and crates are spawned as real dynamic Rapier bodies and removed after the attempt; permanent island props remain untouched. A new **G** key (or gamepad **X** during a grazing gig) makes a ground-level grazing bite for Mow-down. Other contracts use existing physical lick, headbutt, climb, flop, bleat, water-splash and prop-moving verbs.

`GigSession` steps `GigDirector` exactly once after every completed Rapier tick in free roam. It samples the actual goat position/scale/grounding, a subset of relevant island and temporary prop bodies (including velocity, tilt, tether ownership and measured contact impulse), real executed ability edges, gameplay-awarded style events and measured upward climb progress. `GigGameplayBridge.settle()` pays pending awards into `GameSimulation.wallet` and acknowledges exactly once. Results show rating, coins, time and the personal best for that gig/difficulty. Press **Esc** for pause/abandon or return to free roam.

## Party rounds

Choose **Rising Tide**, **King of the Peak**, or **Hay Heist**, 3–7 bots and **Easy / Normal / Hard** from the title **Party** menu, or use **P** during free roam. Party matches have countdown, rules, overtime and results from `src/modes`. `PartySession` creates each opponent as a real seven-body, six-joint `GoatRagdoll` in the same `PhysicsWorld`. A seedable `BotBrain` chooses game inputs once per fixed physics tick; `Game.driveGoat()` drives bot and human intents through the same gameplay abilities, movement controller, motor and interaction path. The core reports real torso/head positions and physical contact events to `PartyMatch.step()`. It does not replace physical opponents with animated proxies.

Rising Tide's scheduled levels set both `WaterSystem.setSeaLevel` (after stepping, with stale prop handles removed) and `WorldScene.setTideLevel`; the HUD displays the waterline, survivors, time and warning before each rise. King of the Peak shows the scoring goal and capture status. Hay Heist shows two-team scores, simulated bales and carrier status; bales are rendered at the authoritative match positions. Placements appear after a finished round. Returning to free roam disposes bot ragdolls, restores the original sea level and restores the human goat to its pre-party position.

## Menu controls and settings

- **Keyboard/mouse:** WASD / arrows move; Shift sprint; Space jump or flip; hold LMB charged headbutt; hold RMB tongue; R reel; F fling; E bleat or open a nearby gig board; G graze; Q flop; B Hay-Build; 1–4 pieces; P party; Esc pause/back; F3 debug. Move the mouse to look; click the game view to reacquire pointer lock.
- **Gamepad:** left stick move, right stick camera, A jump; RB sprint; RT headbutt (place in build mode); LT/LB tongue; X bleat / nearby board / graze; B flop; Y toggle build; stick clicks fling/reel; D-pad picks build pieces. In menus: D-pad/left stick up/down focuses controls, D-pad/left stick left/right changes sliders and choices, A selects or cycles choices, B goes back and Start pauses/back. Native keyboard Tab, Enter and arrow controls work on every menu.
- **Settings:** mouse sensitivity, invert camera Y, FOV and low/medium/high graphics (shadows/pixel ratio) apply immediately. Master/music/effects volumes are saved and applied through core's `GameAudio` bridge to the audio lane.
- The title and pause menus both open the field guide. Back returns to the screen that opened it. Tracking a destination enters free roam. Menus pause simulation ticks, and the opaque title screen also suspends world rendering after its first frame.

## Persistence and boundaries

`Persistence.ts` saves gameplay, the gig director, temporary gig bodies, exploration and settings in one `localStorage` record (`gigga-goat/save/v1`). Changes to visits, pickups and waypoints save alongside the wallet. The game also saves every 10 seconds of simulation, at gig payout, in menus and on page hide. Older saves begin with an empty field guide and keep existing wallet, unlocks, gig bests and cosmetics. A pending gig award settles once on restore. Invalid saves and unavailable storage fall back to defaults. `GameAudio` bridges gameplay events and settings to `src/audio`.

`Game` is still headless (no Three, DOM, storage or browser global). `GameView`, `GameInput`, `GameHud`, `GameMenu` and `boot.ts` own the browser shell. Physics and gameplay retain the shared fixed 1/60-second clock; do not advance modes/gigs per render frame. The only imports from other lanes use their public indexes. `npm run ci` typechecks, runs all Vitest suites (including `game-loop.test.ts`) and builds the Vite bundle. Boundary caveats and workarounds are in `LANE_ISSUES.md`.
