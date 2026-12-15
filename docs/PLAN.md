# Plan for the first playable version

## Engine

three.js in the browser, written as plain JavaScript modules with no build step, so the game can be shared by link. The first grey box was built in Phaser as pixel art; the visuals then moved to real-time 3D. The game rules are kept separate from the drawing code, so they carried over unchanged.

## Steps

Each step ends with something you can play and judge.

1. **Walking in a grey box.** (done) Player moves in eight directions in a blocked-out Brassmarket, camera follows. *Check: moving around feels good with no art at all.*
2. **Blink.** (done) Dash through open space, stopped by walls, with a charge counter. *Check: crossing a gap is satisfying.*
3. **One guard.** (done) Patrol route, sight cone, detection meter, and the five states. *Check: you can sneak past, get spotted, and lose him.*
4. **Echo and Thread.** (done) Sound lure and linked objects. *Check: you can pull the guard off a door and trip a lever from across the room.*
5. **The bank, fixed layout.** (done) Rooms, three entries, key, vault, cameras, alarm, loot. *Check: one full robbery works start to finish with nothing random.*
6. **The escape.** (done) Alarm triggers pursuit into the streets, hiding places, rooftop route, reaching the hideout ends the job. *Check: the getaway is the most exciting minute.*
7. **Variation.** Draw guard routes, cameras, key, code, loot and one complication each attempt. *Check: three attempts in a row feel different and fair.*
8. **Heat.** District meter, three response levels, cooling. *Check: a loud job makes the next walk through the market tenser.*
9. **Contacts and shop.** Three contacts, short dialogue, gadgets for sale, the street job. *Check: there is a reason to roam before the bank.*
10. **Reward and upgrade.** Result screen, loot sold, one choice of two upgrades, state saved. *Check: you want to go again with the new option.*
11. **Art pass.** (started early: the district, lighting, rain and figures are in 3D) Detailed character models, market crowds, a tram, shop signs. See [ART.md](ART.md).
12. **Sound pass.** Ambience, footsteps, spell cues, whistles, each with a visual signal.

Not yet done from the first six steps:

- Guards noticing the Blink trail, and light affecting detection.
- Thread links you to one marked object. The design's fuller version, linking two objects to each other, is not built.
- Echo has no audible sound yet, only its rings of light.
- The rooftops do not reach the bank's own roof; the vent stands in for the design's rooftop entry.
- No crowds to blend into, and no moving tram to ride.
- No gadgets yet (lock tools, smoke, decoy), so the key and the code have no gadget alternative.
- Civilians and the second street guard type are not in; the warden is the bank's guard.
- Being caught resets the whole bank. The design's lasting consequences (higher security, district heat) come with step 8.

Steps 1 to 6 prove whether the game is fun. If it is not fun there, fix it before going further.

## Not in this version

Other districts, vehicles and trams, the crew, faction choices, Gloom and Jinx, disguises, more than one heist target, a story beyond the first job.
