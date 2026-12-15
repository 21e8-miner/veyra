# Plan for the first playable version

## First decision: engine

| Engine | Good | Less good |
|---|---|---|
| **Godot 4** (suggested) | Free and open. Strong 2D: tilemaps, 2D lights and shadows, navigation, clean pixel scaling. Exports to desktop and web. | A new editor and scripting language to learn if you have not used it. |
| **Phaser 3 or plain HTML canvas** | Runs in a browser, shareable by link, plain text files that are easy to edit and review. | No built-in editor. Lighting, pathfinding and level tools are yours to build or bolt on. |
| **Unity 2D** | Large asset store and many tutorials. | Heavier than this game needs, more setup for crisp pixel art. |
| **GameMaker** | Quick for 2D, friendly room editor. | Paid for export, smaller ecosystem for AI and lighting. |

The steps below are written without engine detail. Once the engine is chosen, each step gets code, file locations and run instructions.

## Steps

Each step ends with something you can play and judge.

1. **Walking in a grey box.** Player moves in eight directions in a blocked-out Brassmarket, camera follows, pixel scaling is clean. *Check: moving around feels good with no art at all.*
2. **Blink.** Dash through open space, stopped by walls, with a charge counter. *Check: crossing a gap is satisfying.*
3. **One guard.** Patrol route, sight cone, detection meter, and the five states. *Check: you can sneak past, get spotted, and lose him.*
4. **Echo and Thread.** Sound lure and linked objects. *Check: you can pull the guard off a door and trip a lever from across the room.*
5. **The bank, fixed layout.** Rooms, three entries, key, vault, cameras, alarm, loot. *Check: one full robbery works start to finish with nothing random.*
6. **The escape.** Alarm triggers pursuit into the streets, hiding places, rooftop route, reaching the hideout ends the job. *Check: the getaway is the most exciting minute.*
7. **Variation.** Draw guard routes, cameras, key, code, loot and one complication each attempt. *Check: three attempts in a row feel different and fair.*
8. **Heat.** District meter, three response levels, cooling. *Check: a loud job makes the next walk through the market tenser.*
9. **Contacts and shop.** Three contacts, short dialogue, gadgets for sale, the street job. *Check: there is a reason to roam before the bank.*
10. **Reward and upgrade.** Result screen, loot sold, one choice of two upgrades, state saved. *Check: you want to go again with the new option.*
11. **Art pass.** Replace grey boxes with tiles, sprites and lighting from [ART.md](ART.md).
12. **Sound pass.** Ambience, footsteps, spell cues, whistles, each with a visual signal.

Steps 1 to 6 prove whether the game is fun. If it is not fun there, fix it before going further.

## Not in this version

Other districts, vehicles and trams, the crew, faction choices, Gloom and Jinx, disguises, more than one heist target, a story beyond the first job.
