# Working on Gigga-Goat

Work directly in the existing Gigga-Goat repository opened by the user. Separate clones, linked worktrees, Codex-managed folders and `codex/*` working branches are prohibited for this project. Keep all edits, builds and release work in the existing checkout.

Before editing or starting a game preview, verify the repository root and branch, fetch `origin/main`, and check how the checkout relates to it. Preserve in-progress local changes when integrating with current main. If GitHub requires a pull request, publish it from this same checkout.

For game visual QA, use the visible Codex Browser and reuse the open game tab. Check the playable game, including that the player is using the approved animated `goat_hero.glb`. Treat a legacy-sculpt fallback as a failed visual check.

For a live release, follow GitHub Pages through deployment and verify the public game in that tab.
