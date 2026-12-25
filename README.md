# Veyra (working title)

An original top-down 3D crime game about a thief who uses magic in a sprawling fantasy city.

**Status:** early build. Steps 1 to 6 of the [plan](docs/PLAN.md) are in: Brassmarket in real-time 3D, all three spells (Blink, Echo, Thread), one full robbery of the Bank of the Veil, and the getaway: rooftops, hiding places, and a city watch that hunts you.

## The job

Steal the Veil core from the bank's vault and bring it back to the hideout. A checklist on screen tracks what you have.

- **Three ways in:** the front door on Ledger Street (a camera sweeps the hall); the service door in the gated yard (lure the sentry with Echo, Thread the lever); or the vent in the alley west of the bank (Thread the grate off; guards cannot follow you through).
- **The vault** needs a code, written in a ledger in the records room.
- **Beams** guard the corridor in front of the vault. Breaking one raises the alarm; Blink carries you across without touching them.
- **The security key** is in the side office. It opens the security room, whose console turns off the cameras and the beams.
- **The warden** patrols the back corridor and the hall with a lumen lamp. He notices you faster than a watchman but never leaves the bank.
- **The alarm** goes off if a camera watches you too long, you break a beam, or the warden gives chase. The lamps turn red, the warden comes for you, and the street watch heads for the bank's front door. You can still get away.
- **Caught** means the haul is lost and the bank is set back as it was. Your spells and charges are not affected.

You can walk up to things to take them, or pull them to you with Thread from across a room.

## The getaway

If the alarm goes off, getting the core home becomes a chase.

- **The hunt:** for the first twelve seconds the watch is told where you are every few seconds, and every guard notices you faster for the rest of the job. Two watchmen come out of the City Watch post.
- **Checkpoints:** two more watchmen come in from the side streets and hold the crossings between the bank and the hideout: where the street west of the market meets the road south of the shops, and the west end of Coil Lane. A straight run home gets you spotted.
- **Whistles:** a guard chasing you whistles every couple of seconds, and others nearby come running.
- **Rooftops:** ladders in the alley behind the bank, on the clock arcade's south side and on the tenement's south side lead up to plank catwalks. The route runs west over the clock arcade and the tenements, then south over the shops, and comes down a fire escape near the hideout. Two gaps can only be crossed with Blink, and Blinking off the end of a catwalk drops you to the street. Guards can't climb: they see you on the roofs only from closer, and they gather at the foot of the nearest ladder.
- **Rain barrels:** stand still in one while nobody is watching you and you're hidden. A hood icon marks them as you get close.
- **Home:** you can't finish the job with a guard on your heels. Lose them first.


**Play it:** https://21e8-miner.github.io/veyra/

## Run it locally

The game is plain files with no build step. It needs a local web server because browsers block module scripts opened straight from disk.

```bash
python3 -m http.server 8123
```

Then open http://localhost:8123 in a browser. three.js loads from a CDN, so the first load needs an internet connection.

## Controls

| Action | Keys |
|---|---|
| Move | WASD or arrow keys |
| Sneak (slower, harder to notice) | hold Shift |
| Blink in the direction you face | Space |
| Echo: make a sound where the mouse points, to lure guards | Left click, or E |
| Thread: pull the marked object under the mouse | Right click, or Q |
| Climb a ladder up or down | F |
| Run the job again, from the end screen | R |

The three spells share three lumen charges, which refill one every four seconds. Things Thread can pull have a small teal diamond floating over them: the gate lever, the alley vent grate, everything worth taking in the bank, and a barrel beside each market stall (yank one to trip a guard standing next to it).

## Where the code lives

| File | What it holds |
|---|---|
| `index.html` | The page, the interface layout, and the three.js import |
| `src/main.js` | Starts everything and runs the frame loop |
| `src/config.js` | Tile size and palette |
| `src/game.js` | The game state and rules: spells, the bank job, the alarm and the haul, with no drawing |
| `src/map.js` | The Brassmarket grid, buildings, the bank's rooms, doors, items, cameras and beams, line of sight, pathfinding |
| `src/player.js` | Movement, sneaking, Blink, climbing, hiding, and which level you are on |
| `src/guard.js` | Guards: sight, hearing, detection meter, their states, and the warden's leash |
| `src/camera.js` | Security cameras: sweep, sight and detection |
| `src/input.js` | Keyboard and mouse |
| `src/hud.js` | The on-screen interface |
| `src/render/view.js` | Camera, lights, glow and colour passes, building fade |
| `src/render/city.js` | Builds the 3D district from the map |
| `src/render/bank.js` | The bank's interior cutaway: rooms, furniture, vault, beams, cameras, loot |
| `src/render/roofs.js` | Rooftop catwalks, bridges, ladders, the fire escape and rain barrels |
| `src/render/textures.js` | Paints every surface texture in code |
| `src/render/shading.js` | Surface effects added to materials: noise, puddles, reflections, caustics, translucency, rim light |
| `src/render/mirror.js` | Planar reflections |
| `src/render/haze.js` | Volumetric fog and light beams |
| `src/render/actors.js` | The thief and watchman figures and the lantern beam |
| `src/render/effects.js` | Rain, splashes, lumen motes, and the Blink, Echo and Thread effects |

The rules (`game`, `map`, `player`, `guard`) know nothing about how they are drawn, so the look can change without touching how the game plays.

## Pitch

You are a rising thief in Veyra, a city whose banks, trams and private security all run on an unstable magical energy called lumen. By day and night you roam a dense, hand-built district on foot: meeting contacts, casing targets, buying gear and stirring up trouble. Then you pull heists whose guards, keys, loot and complications shift on every attempt. Three small spells (Blink, Echo, Thread) let you improvise when the plan unravels, and it will: a quiet break-in turns into a chase over wet cobbles, across rooftops and through a market crowd while watch lanterns turn red. What you steal, who saw you and how loudly you left all change how the city treats you next time.

## Candidate titles

1. **Lumen & Larceny**
2. **The Veil Job**
3. **Thieves of Veyra**

## How the city and the heists fit together

The city is the persistent layer and the heist is the run.

- **The city remembers.** Contacts, safehouses, shortcuts, gear, reputation and district heat carry over between runs.
- **The heist reshuffles.** Each target has hand-built rooms and routes. Each attempt redraws the guard routes, camera positions, key and code locations, optional loot and one complication.
- **Scouting connects them.** Time spent in the streets before a job reveals part of that run's draw: which entrance is watched, where the key is, which exit the watch can seal.
- **The escape spills back out.** A getaway runs through the same streets you already know, so learning the district pays off under pressure.
- **Results change the city.** A loud job raises heat and patrols. A clean one opens new leads. Failing loses unsecured loot and raises security, but never wipes the campaign.

## First playable version

- One compact district, Brassmarket, with a few connected streets, alleys, a rooftop path and interiors
- One hideout
- Three contacts: a fence and shopkeeper, an informant, a job-giver
- One main robbery, the Bank of the Veil, with three entry routes: public door, vent or service route, locked side passage
- One optional street job
- Three spells: Blink, Echo, Thread
- Three gadgets: lock tools, smoke charge, decoy
- Two guard types (patrol watchman, lumen-armed warden), cameras and one alarm
- Guard states: patrol, investigate, search, pursue, return
- District heat with three levels
- One getaway through streets or rooftops
- A reward screen with one upgrade choice out of two

Saved for later: the other three districts, vehicles and trams, the four-person crew, faction choices, Gloom and Jinx, a long story.

## Documents

- [docs/DESIGN.md](docs/DESIGN.md): world, systems, heist variation, heat and guard behavior
- [docs/ART.md](docs/ART.md): the look, camera, palette, lighting and how the visuals are made
- [docs/PLAN.md](docs/PLAN.md): step-by-step plan for the first playable version

## Engine

three.js in the browser, so the game can be shared by link. It began as a Phaser pixel-art grey box and moved to 3D for the visuals.
