# Roman and the magic hiccups

The videos and interactive viewer are generated locally. Use the reproduction steps below to create them alongside these stills and coverage tables.

[Back gear lineup](roman-back-gear.png) | 1080p motion (back-gear.mp4) | [Outfit views](workwear.jpg) | [Nine strap details](instruments.jpg)

Roman has eight full outfits and nine variations on the flight jacket. From left to right the lineup shows the Pop Rocket racing suit, Laundry Monster pajamas, Meteor Mail uniform and Sneeze Reserve coveralls. These four retain their working packs, hats and neck accessories. The remaining gear uses the original jacket with a pressure gauge, chalk holder, hook, record, keyboard, bee, envelope, compass or saucer on the strap. The contact sheets include moving poses, rear views and close-ups. The 14-second clip shows Laundry Monster, Sneeze Reserve, Meteor Mail and Pop Rocket in that order. The simulation checks that the sneeze, mailbag impact and airborne jet actually triggered and that each switch preserved the equipped pack.

[Three prize costumes](roman-prizes.png) · Gameplay motion at 1080p (prize-gameplay.mp4) · [Movement sheet](prize-motion.jpg) · [Pose coverage](costumes.csv)

The prize lineup shows Wreck-a-Rex running, Ghost Sheet at rest and Slime Slingshot walking away. It uses the same in-game geometry and studio setup as Land Shark. The motion sheet compares the front, rear, stride, jump, climb and glider poses. The gameplay clip cycles through each prize and switches from goat to Roman and back while the item remains equipped. The hooded suits cover saved hats. Slime leaves the head slot open. Each of the three prizes has 36 saved head and neck combinations.

[Land Shark portrait](roman-shark-portrait.png) · [Full costume from both sides](roman-shark-pair.png)

The studio stills show the full-body Land Shark suit with the neck slot empty. The face retains Roman’s original skin and jaw weights. The jumpsuit, gloves, flukes and boots share his live skeleton. The portrait freezes Roman’s idle animation. The full-length views use a walking frame and an idle frame. The capture preserves the game meshes, skinning, UVs, tint colors and embedded 2048 × 2048 maps. Blender Cycles supplies the studio lighting, background, fabric relief and material response. The gameplay frames below show the in-engine appearance.

Dive and breach in the game simulation (shark-gameplay.mp4) · [Costume motion samples](shark-motion.jpg) · [Land Shark test coverage](shark-motion.csv)

The test fits the suit through each clip and checks for triangle crossings between the sleeves, mittens, legs, flukes, hood, dorsal fin, sail and neck accessories. It checks the forearms against the torso outside the sewn armholes. Intentional joins include the face lining at the throat, the collar, the fin base, and neck pins entering the bib. The glider anchors directly to the back plate during flight so the straps do not cut through the sleeves as the sail unfolds. The 36 saved Land Shark selections differ by hat and neck slot. Four neck choices remain visible because the hood takes priority over every hat.

Compare Roman and the goat in motion (outfits.html) · Watch the six-second gameplay check (preview.mp4) · [Inspect the repaired areas](review.jpg)

Open the local HTML file in a desktop browser with gzip stream support. Select gear or step through the numbered outfits. Pause and drag the frame slider to compare front, side and rear views. Selecting the UFO adds the Pilot action. The viewer is self-contained and stays outside the game bundle.

| Review | Evidence |
| --- | --- |
| All 648 loadouts per form | [Pose counts and wearable crossings](loadouts.csv) · [Visible frames by item](visibility.csv) |
| Running, jumping, gliding and piloting | [Paired views](turns.jpg) · [Gameplay frames](sequence.jpg) |
| Goat → Roman → goat with the same three equipped items | [1280 × 720 game camera frames](switch.jpg) |
| Wearable fit, one item at a time | [Roman](wardrobe.jpg) · [Side views](profile.jpg) · [Hero goat](goat-wardrobe.jpg) |
| UFO Claw Machine | [Both pilots](cockpit.jpg) |
| Flight jacket, bone poses and animation clips | [Clip samples](clips.jpg) |
| Sprint, leap, landing and switch | [Motion](motion.jpg) · [Sole clearance by frame](gait.jpg) |
| Default chase framing on a flat floor | [Goat at 720p](goat-720.jpg) · [Roman at 1080p](roman-1080.jpg) |

## Wardrobe checks

The catalog contains eight head pieces, three neck pieces and seventeen back items. Including an empty choice for each slot gives 9 × 4 × 18 = 648 selections per form. Ghost Sheet, Wreck-a-Rex and Land Shark temporarily replace the selected hat. That accounts for 96 redundant hat choices. The test also removes each hood and checks that the original hat returns.

| Form | Pose samples per selection | Outfit and pose checks | Rendered outfit frames |
| --- | ---: | ---: | ---: |
| Roman | 503 | 325,944 | 57,312 |
| Animated hero goat | 338 | 219,024 | 36,576 |
| Total | | 544,968 | 93,888 |

The geometry pass equips each selection through the game wardrobe at every sampled pose. It compares visible meshes and world transforms with the corresponding individual items. Identical parts share triangle crossing tests against the skinned body and other layers. Each outfit also makes a goat → Roman → goat round trip with its selection intact.

The 11 Roman clips and six goat clips use at least 30 samples per second. Additional samples cover the goat’s airborne jump pose with the glider, bleating and headbutting under the sail, Roman’s tether reach and both gliders deploying and retracting at 60 Hz. The final pass found zero unintended crossings between tested gear layers. The lantern attaches at the hook. The test rejects contact between the lower lantern and a suit, even when the hook intersects the fabric. The regression checks also cover Roman’s elbows and hands, the goat’s muzzle against neck items, horn and ear contact with packs, and the sail against both bodies. Body zones are estimated from the leading joint on a triangle vertex. Pins meeting straps, caps sitting in hair and saddles seated in fleece have intentional contact.

The separate visibility pass renders textured body and equipment layers from eight angles over each action. It depth-composites every selection and checks for missing items and clipped frame edges. The visibility table counts frames in which each layer contributed pixels. A hidden hat is represented by its hood. The glider replaces packs in flight. The goat’s UFO appears when piloted. The active vehicle also has a separate in-game camera check. Selected full-scene renders and close-ups were inspected visually.

## Gameplay checks

The spawn sequence runs the game simulation at 60 Hz with the game character, clothing and effect systems. It uses the animated hero goat, the exported Roman rig, nearby island props and a simple mesh sampled from the island heightfield. The silent 30 fps movie uses a closer moving camera. The UFO is a separate vehicle during flight. Its stowed appearance in the isolated wardrobe views differs from the active cockpit.

The flat-floor tests use the same rig, camera math and physics. They check gear fit, bone transforms and the skinned shoes. With the revised run, the head moved 98 mm vertically during the sampled sprint. The largest measured dip through the floor was about 2 mm. The pilot check compares both hands with the grips at rest and during a turn.

These are headless software renders. The full island dressing, browser HUD, canvas combo stickers, GPU lighting and normal-map shading are outside this capture. The offline comparison uses sampled views with simplified transparent surfaces. The checks do not establish clearance between samples, in every possible physics blend or ragdoll collision, or on every terrain slope. Frame times on target hardware remain unverified.

## Reproduce

From the repository root with project dependencies, Python and Pillow installed, run the following in PowerShell. The movie also requires an H.264-capable FFmpeg on PATH or in FFMPEG_PATH. Omit ROMAN_VIDEO for stills only. Set ROMAN_SHARK to 1 alongside ROMAN_VIDEO for the full HD Land Shark video. Set ROMAN_PRIZES to 1 instead of ROMAN_SHARK for the prize sequence. Set ROMAN_WORKWEAR to 1 by itself alongside ROMAN_VIDEO for the four new outfits. With all three costume flags unset the capture uses standard aviator gear. The workwear and prize captures use the game's Canvas2D particle atlases. Install the headless canvas adapter locally under the ignored QA directory with `npm.cmd install --prefix .vite/qa-canvas --no-save --ignore-scripts --no-fund --no-audit @napi-rs/canvas@0.1.80`.

~~~powershell
$env:ROMAN_PROOF='1'
$env:ROMAN_VIDEO='1'
$env:RAYON_NUM_THREADS='1'
$env:UV_THREADPOOL_SIZE='1'
node --v8-pool-size=1 node_modules/vitest/vitest.mjs run --project unit --maxWorkers=1 --no-file-parallelism src/character/roman-proof.test.ts
~~~


For the geometry pass, interactive viewer and detail sheet, use one worker. Each invocation below runs one pass.

~~~powershell
$env:WARDROBE_QA='1'
$env:WARDROBE_HZ='30'
$env:RAYON_NUM_THREADS='1'
$env:UV_THREADPOOL_SIZE='1'
function Invoke-RomanWardrobeQA {
  node --v8-pool-size=1 node_modules/vitest/vitest.mjs run --project unit --maxWorkers=1 --no-file-parallelism src/character/wardrobe-motion.test.ts
  if ($LASTEXITCODE -ne 0) { throw "Wardrobe QA failed" }
}
$env:WARDROBE_SWEEP='1'
Invoke-RomanWardrobeQA
Remove-Item Env:WARDROBE_SWEEP
$env:WARDROBE_REEL='1'
Invoke-RomanWardrobeQA
Remove-Item Env:WARDROBE_REEL
$env:WARDROBE_INSPECT='review'
Invoke-RomanWardrobeQA
$env:WARDROBE_INSPECT='shark'
Invoke-RomanWardrobeQA
$env:WARDROBE_INSPECT='prizes'
Invoke-RomanWardrobeQA
$env:WARDROBE_FORM='roman'
$env:WARDROBE_INSPECT='workwear'
Invoke-RomanWardrobeQA
$env:WARDROBE_INSPECT='instruments'
Invoke-RomanWardrobeQA
Remove-Item Env:WARDROBE_FORM
Remove-Item Env:WARDROBE_INSPECT
~~~

For quick costume revisions, use the same function with a restricted set of clips. For example, to retest the Land Shark glider plate, run the following after clearing the sweep, reel and inspection settings. This checks the moving triangles and takes no screenshots. The full sweep still covers all saved choices before sign-off.

~~~powershell
$env:SHARK_CHECK='1'
$env:WARDROBE_FORM='roman'
$env:WARDROBE_FOCUS='land-shark,lamp-charm,pants-medal,backstage-rosette'
$env:WARDROBE_CLIP='Glide,Deploy,Retract'
Invoke-RomanWardrobeQA
Remove-Item Env:SHARK_CHECK,Env:WARDROBE_FORM,Env:WARDROBE_FOCUS,Env:WARDROBE_CLIP
~~~

## Reproduce the studio stills

Run the opt-in pose export from the repository root, then render the selected shots with Blender 5.2 in background mode. Each Blender job uses a single CPU rendering thread. These files are for character review and stay outside the playable build.

~~~powershell
$env:ROMAN_STUDIO='1'
$env:RAYON_NUM_THREADS='1'
$env:UV_THREADPOOL_SIZE='1'
node --v8-pool-size=1 node_modules/vitest/vitest.mjs run --project unit --maxWorkers=1 --no-file-parallelism src/character/qa/studio.test.ts
if ($LASTEXITCODE -ne 0) { throw 'Costume export failed' }
Remove-Item Env:ROMAN_STUDIO
$blender='C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
foreach ($shot in 'portrait 1600 12','pair 1920 12','prizes 2400 9','back-gear 2560 9') {
  $arguments="--background --factory-startup --disable-autoexec -t 1 --python-exit-code 1 -P src/character/qa/roman-studio.py -- $shot"
  $process=Start-Process -FilePath $blender -ArgumentList $arguments -WorkingDirectory (Get-Location).Path -PassThru -WindowStyle Hidden
  $process.PriorityClass='Idle'
  $process.ProcessorAffinity=[IntPtr]1
  $process.WaitForExit()
  if ($process.ExitCode -ne 0) { throw "Studio render failed for $shot" }
}
~~~
