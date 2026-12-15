# Veyra (working title)

An original top-down pixel-art crime game about a thief who uses magic in a sprawling fantasy city.

**Status:** design stage. No engine chosen yet, so there is no game code in this repo.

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
- [docs/ART.md](docs/ART.md): camera, sprite sizes, palette, tile and object lists
- [docs/PLAN.md](docs/PLAN.md): step-by-step plan for the first playable version

## Open question

Which engine? See the options in [docs/PLAN.md](docs/PLAN.md). Nothing engine-specific gets written until that is settled.
