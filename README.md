# Veyra (working title)

An original top-down 3D crime game about a thief who uses magic in a sprawling fantasy city.

**Status:** early build. Steps 1 to 4 of the [plan](docs/PLAN.md) are in: walking around Brassmarket, all three spells (Blink, Echo, Thread), a patrolling watchman and a sentry. The city is real-time 3D with lighting, shadows, rain and glow, all generated in code with three.js.

The current goal: get into the bank's gated service yard. Lure the sentry away with Echo, then Thread the gate lever through the bars.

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

The three spells share three lumen charges, which refill one every four seconds. Things Thread can pull have a small teal diamond floating over them: the gate lever, and a barrel beside each market stall (yank one to trip a guard standing next to it).

## Where the code lives

| File | What it holds |
|---|---|
| `index.html` | The page, the interface layout, and the three.js import |
| `src/main.js` | Starts everything and runs the frame loop |
| `src/config.js` | Tile size and palette |
| `src/game.js` | The game state and rules, including Echo and Thread, with no drawing |
| `src/map.js` | The Brassmarket grid, buildings, named places, line of sight, pathfinding |
| `src/player.js` | Movement, sneaking, Blink and its charges |
| `src/guard.js` | Guards: sight, hearing, detection meter, and their states |
| `src/input.js` | Keyboard and mouse |
| `src/hud.js` | The on-screen interface |
| `src/render/view.js` | Camera, lights, glow and colour passes, building fade |
| `src/render/city.js` | Builds the 3D district from the map |
| `src/render/textures.js` | Paints every surface texture in code |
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
