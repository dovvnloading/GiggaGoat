# 23 · The Harbour Pilot: Flight Test Dummy

**Where:** the Copper Claw · **Prize:** Bunch of Balloons toy · **Coins:** 45

## What the player does
1. Talks to the Harbour Pilot.
2. Makes three flights of nearly two seconds each.
3. Wins the balloons.

## What is there now
- Same invisible counting as Skyler's job.
- The balloons really do lift the player, but **nobody can see them**. The toy picture is the foam cannon's.

## Build
- [x] The airtime ring from Skyler's plan, styled as a cockpit dial
- [x] A painted runway mat with flags, laid by a spot high enough to jump from
- [x] The Pilot waves landing bats and marks each landing on a clipboard
- [x] A wind streak and flapping ears while in the air

## Prize: the balloons
- [x] Nine rubber balloons with see-through edges, highlights, tied knots and curled ribbons. One is shaped like a goat
- [x] They bunch, bump and trail behind the movement
- [x] The goat holds the ribbons in its mouth. Roman holds them in one fist with his arm up
- [x] They pop one by one as the eight seconds run out, so the player knows when they will drop

### Used by the goat and by Roman
- [x] Held properly in the goat's mouth or on its back
- [x] Held properly in Roman's hand
- [x] Every use looked at from the front and from behind, standing and running
- [x] Its own icon in the toy box

## Look at it on screen
- [x] Everything in this mission laid out on its own small page beside the goat, Roman and the person giving the job
- [x] Every model looked at up close from the front, both sides, the back and above: no flat facets, gaps, floating parts or bits poking through
- [x] Looked at again from playing distance, moving, in sun and in shade
- [x] Put next to the wig and Roman's face. If it looks cheaper, it gets rebuilt

## Play it
- [x] Start to finish as the goat with real key presses: talk, accept, every step, walk back, prize
- [x] Start to finish as Roman
- [x] Walked off halfway, came back and talked again: the job is still running and the reminder line shows
- [x] No errors, and the frame time written down here **Small page: 0.3 ms of work per frame (0.5 at worst), 4.2 ms to draw, 28 draw calls, 101k triangles, no errors.**
- [x] Finished without the jetpack, from a roof near the restaurant **Changed: from the same bouncy awning, in 11 s, as the goat and as Roman.**

## Add it to the game
- [x] Files put into the game and read through for mistakes
- [x] Prize picture made from the finished model
- [x] Map mark and helper hints right at every step
- [x] Tests that mention it updated
- [x] Ticked off in [the main list](README.md)
