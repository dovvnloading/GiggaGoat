# Desktop UI visual QA · December 2, 2026

The visible Codex Browser ran the production game at High graphics and the default 67° field of view. The original pause menu put Settings and Quit below the initial 1280×720 view. The replacement keeps Resume, the active section, Settings and Quit together. At 1920×1080 the pause panel used 400 pixels of content height with no vertical overflow. [Pause screenshot](desktop-pause-1080p.jpg)

| Surface | In-game observation |
| --- | --- |
| Settings | The supplied screenshot showed one-pixel joins across the painted panel and the selected Video button. Each frame now draws as one image. Inspected the panel and tab interiors at 75%, 100% and 125% UI scale, including the pressed gold tab. [Close-up](desktop-settings-detail.png) · [Full screen](desktop-settings-720p.jpg) |
| Travel and gear | Checked the 12 named ride illustrations across Transport and Midway. Replaced the original car depiction with a motorboat for the Runabout. The wardrobe opens on owned items, four per shelf page. Returning from a toy or dispatch restores the launching control. |
| Gig board and HUD | Accepted Mow-Down on the Hoofington board. The contract choice has a checkmark, and the active HUD shows the objective, patch count and clock. Canceling abandonment returns to pause and preserves the contract. [Active gig](desktop-gig-720p.jpg) |
| Party play | Launched Rising Tide with three Normal bots and inspected the countdown, four-goat count, sea level, goal and exit confirmation. The scoreboard uses the painted stat-card art. [Party HUD](desktop-party-720p.jpg) |
| Player | The visible game reported `goat_hero.glb / jump-flip` during a jump. |

The production Chrome playthrough exercised all three party modes, travel trials, the eight postal jobs, collection paging, settings, and keyboard focus across 1280×720, 1440×900 and 1920×1080. The gamepad checks used simulated input. The build and typecheck passed.

The full unit run on the working gameplay branch recorded 1,641 passes, 31 failures and 8 skips. Four failures reproduced in isolation with a longer timeout: Lux’s work route intersects scenery, scenery clearance reports overlaps, the location-Foley fixture cannot find a chicken coop, and the Hay Heist carry test finishes without a score.
