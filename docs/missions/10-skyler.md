# 10 · Skyler: Hang Time

**Where:** outside Noni's · **Prize:** Comet Tail trail · **Coins:** 45

## What the player does
1. Talks to Skyler.
2. Stays in the air for a second and a half, four times.
3. Goes back for the prize.

## What is there now
- The rules count airtime, but the player **can't see it counting**.
- In an earlier scripted run Skyler could not be talked to. That may have been the script standing in the wrong place.
- Nothing draws the comet trail.

## Build
- [x] Find out why Skyler could not be talked to, and fix it if it is real
- [x] A ring round the goat that fills while in the air and flashes gold at a second and a half
- [x] Music notes drift and the sound softens while floating, then the drums kick in on landing
- [x] Skyler holds up a score card after each good one
- [x] A bouncy awning or crate stack close by, so there is always somewhere to jump from **Plain jumps last 1.0 s, so the striped awning throws the player higher on each bounce: finished on it alone in 11 s, as the goat and as Roman.**

## Prize: Comet Tail
- [x] A blue-white streak that tapers and curls behind the body, bright at the head and wispy at the end
- [x] Ice sparks fall out of it and twinkle
- [x] It grows with speed and fades to nothing at a walk

### Behind the goat and behind Roman
- [x] Comes from the goat's four hooves
- [x] Comes from Roman's two feet
- [x] Follows a car, from its wheels, when Roman drives
- [x] Looks right standing, walking, sprinting, jumping and in water
- [x] Never hides the player or the way ahead
- [x] Can be switched on and off in the job book

## Look at it on screen
- [x] Everything in this mission laid out on its own small page beside the goat, Roman and the person giving the job
- [x] Every model looked at up close from the front, both sides, the back and above: no flat facets, gaps, floating parts or bits poking through
- [x] Looked at again from playing distance, moving, in sun and in shade
- [x] Put next to the wig and Roman's face. If it looks cheaper, it gets rebuilt

## Play it
- [ ] Start to finish as the goat with real key presses: talk, accept, every step, walk back, prize
- [x] Start to finish as Roman
- [x] Walked off halfway, came back and talked again: the job is still running and the reminder line shows
- [x] No errors, and the frame time written down here **Small page: 0.1 ms of work per frame (0.3 at worst), 4.7 ms to draw, 12 draw calls, 65k triangles, no errors.**
- [x] Finished with plain jumps and flips only, no jetpack **Plain jumps last 1.0 s, so the striped awning throws the player higher on each bounce: finished on it alone in 11 s, as the goat and as Roman.**

## Add it to the game
- [x] Files put into the game and read through for mistakes
- [x] Prize picture made from the finished model
- [x] Map mark and helper hints right at every step
- [x] Tests that mention it updated
- [ ] Ticked off in [the main list](README.md)
