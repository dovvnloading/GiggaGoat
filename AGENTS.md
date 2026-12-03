# Working on Gigga-Goat

Gigga-Goat is a PC desktop game. Design, implement, and test the game UI for desktop play with a keyboard and mouse or a gamepad. Use desktop gameplay resolutions such as 1280×720 and 1920×1080. Never spend project time on mobile layouts, touch controls, phone or tablet breakpoints, or mobile QA.

Extend the game's existing illustrated purple-and-gold UI. Use the painted panels, hoof tabs, buttons, and character art in `public/assets/ui/sprites`. Follow the palette and silhouettes in `docs/art/README.md` and the in-game HUD when designing a new screen.

Work directly in the existing Gigga-Goat repository opened by the user. Separate clones, linked worktrees, Codex-managed folders and `codex/*` working branches are prohibited for this project. Keep all edits, builds and release work in the existing checkout.

Before editing or starting a game preview, verify the repository root and branch, fetch `origin/main`, and check how the checkout relates to it. Preserve in-progress local changes when integrating with current main. If GitHub requires a pull request, publish it from this same checkout.

For game visual QA, use the visible Codex Browser and reuse the open game tab. Check the playable game, including that the player is using the approved animated `goat_hero.glb`. Treat a legacy-sculpt fallback as a failed visual check.

For a live release, follow GitHub Pages through deployment and verify the public game in that tab.
