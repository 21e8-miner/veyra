# Design

## Assumptions

These are guesses made to get started. Change any of them.

- Solo developer, part-time, with the first playable as the only goal for now.
- PC first, keyboard and mouse, with gamepad as a later addition.
- Single player.
- On foot only in the first version.
- Combat is a last resort: a short stun or shove, never a kill-focused system.
- Night setting only at first, which suits the palette and halves the lighting work.
- All names, characters and places are original.

## World

Veyra is a city built in layers. Wealth and lumen flow upward into the Crown and the Spires. The people who make and move things live below in Brassmarket and the Sump. Lumen is refined magic piped through the city like gas: it lights the lamps, drives the trams, powers vault locks and arms the private wardens. It is unstable, and the people who control it would rather nobody noticed.

### Districts

| District | Identity | Landmark | Risk | In first version |
|---|---|---|---|---|
| Brassmarket | Stalls, repair yards, street contacts | Clock arcade and the Bank of the Veil branch | Medium | Yes |
| The Sump | Canals, factories, tunnels, smugglers | The pump house | Low watch, high gangs | Later |
| The Crown | Banks, ministries, bright lamps | The Lumen Exchange | High | Later |
| The Spires | Rooftops, tram bridges, estates | The tram viaduct | High, vertical | Later |

### Brassmarket layout (first version)

```
            north gate (locked: later leads to The Crown)
   ┌────────────┬──────────────────┬───────────────┐
   │ tenements  │   CLOCK ARCADE   │ BANK OF THE   │
   │ (roof path)│   informant      │ VEIL          │
   ├──ladder────┤                  ├──service alley┤
   │ Coil Lane  │  MARKET SQUARE   │ Ledger Street │
   │ fence/shop │  stalls, crowd   │ watch post    │
   ├────────────┼────────┬─────────┼───────────────┤
   │ repair yard│ canal  │ bridge  │ tram stop     │
   │ HIDEOUT    │ steps  │         │ job-giver     │
   └────────────┴────────┴─────────┴───────────────┘
            south quay (later leads to The Sump)
```

About 3 by 3 screens. Every block has at least two ways through it. The rooftop path runs from the tenements to the bank roof and is the scouting route for the vent entry.

## Player loop

1. Roam the district and find contacts, shortcuts and shops.
2. Take a lead from a person or a note.
3. Prepare: buy gadgets, pick an approach.
4. Scout the target from the street and the roofs.
5. Execute the job.
6. Escape to the hideout or a hiding place.
7. Recover: sell the haul, pick an upgrade, see the city react.

## Magic

Spells use charges that refill slowly, or instantly at the hideout. Three charges shared between all spells in the first version.

| Spell | What it does | Limits | Typical use |
|---|---|---|---|
| Blink | Dash about four tiles through open space | Blocked by walls and closed doors. Leaves a brief teal trail that guards can notice. | Cross a watched gap, clear a rooftop jump, dodge a grab |
| Echo | Make a sound at a spot within sight | Guards investigate once, then grow wary of repeats for a while | Pull a patrol off a door, turn a crowd's heads |
| Thread | Link two eligible objects for a moment | Only objects with a thread mark. Short range. | Pull a lever from afar, drag a key off a hook, trip a pursuer with a crate |

As built so far:

- **Echo** reaches 10 tiles and needs a clear line of sight to the spot. Guards within 9 tiles walk over, search for four seconds and go back. A guard who fell for one ignores more for 18 seconds and only glances that way.
- **Thread** reaches 7 tiles and needs a clear line of sight, which gate bars do not block. A lever works its gate. A barrel trips any guard within about two tiles of it, stunning them for three seconds.

Later: Gloom (darken nearby lights), Jinx (disrupt a lumen device with a random side effect).

## Gadgets

| Gadget | Use | Tradeoff |
|---|---|---|
| Lock tools | Open ordinary locks | Takes time, makes a little noise |
| Smoke charge | Break line of sight | Loud, limited supply, raises heat if seen |
| Decoy | Holds a guard's attention longer than Echo | Costly, one per job |

Later: wire cutter, disguise.

## The heist: Bank of the Veil

Rooms and routes are fixed. Details are drawn fresh each attempt.

```
┌────────────── BANK OF THE VEIL ──────────────┐
│ ENTRY       PUBLIC HALL        SIDE OFFICE   │
│   ↓       [civilians]       ┌──────┐         │
│ ┌─────┐      ○ camera ──────│ key  │         │
│ │door │                      └──┬───┘         │
│ └──┬──┘   GUARD PATROL  →       │             │
│    │                ┌───────────┴────┐        │
│   vents             │ SECURITY ROOM  │        │
│    ↓                └──────┬────────┘        │
│ ┌───────────┐          BEAM HALL              │
│ │ VAULT     │←───────○───────○───────────────│
│ └─────┬─────┘       beam grid                 │
│       ↓          SERVICE EXIT                  │
└───────┴───────────────────────────────────────┘
```

### As built (step 5)

```
 y1   ═══════════════════ north wall ═══════════════════
 y2-4  VAULT 65-70     ║ RECORDS 72-77 ║ SECURITY 79-83
       core, 3 purses  ║ ledger (code) ║ console
 y5   ══vault door(68)═╩═══doorway(75)═╩═security door(81)═
 y6-7 vent(64) ▶ BACK CORRIDOR  [beams 70-72]  camera ◀ service door(84)
 y8   ═══════════════════ staff door(77) ═══════════════
 y9-12 SIDE OFFICE 65-69 │ PUBLIC HALL 71-83: camera, two pillars, counter
       key              office door(70)
 y13  ═══════════════════ front door(74) ═══════════════
```

### Routes (original design)

- **Public door:** easy to enter, watched by a camera and civilians.
- **Roof vent:** quiet, needs the rooftop path and a Blink across a gap.
- **Service alley door:** locked. Opens with the key, lock tools, or a Thread on the inside latch seen through a window.

### What changes each run

| Slot | Options |
|---|---|
| Guard routes | 3 hand-drawn route sets |
| Camera positions | 2 of 4 mounts active |
| Key location | Side office, security room, or on a guard's belt |
| Vault code | On a ledger, a note in the office, or overheard from a clerk |
| Optional loot | 2 of 5 spots filled |
| Complication | 1 of 3 in the first version |

### Complications (first version)

1. **Sealed exit:** the watch locks the service exit once the alarm sounds.
2. **Power flicker:** beams and cameras drop for a few seconds at intervals, and so do the lights.
3. **Recognized:** a civilian in the hall knows your face and will call out if you linger in view.

Later: rival crew, moved target, misbehaving lumen device.

### Fairness rules

- Every draw must leave at least two workable routes.
- Anything random can be learned by scouting or by watching before acting.
- No guard spawns in view of the player.

## Guards and detection

Two types:

- **Watchman:** carries a lantern, slow to notice, calls for help with a whistle.
- **Warden:** lumen-armed bank guard, notices faster, can stun at short range, does not leave the bank block.

States: patrol → investigate → search → pursue → return to patrol.

Warning before detection: a meter above the guard fills while you are in their sight cone. It is drawn as a shape that changes (empty eye, half eye, open eye) as well as a color, with a rising sound. Distance, light and movement speed set the fill rate. Breaking line of sight drains it.

Ways out of a chase: break line of sight for a few seconds, enter a hiding place unseen, blend into a crowd while walking, or reach the rooftops ahead of pursuers.

## The getaway (as built, step 6)

- **Alarm:** the warden chases inside the bank. Two watchmen leave the City Watch post, and two more come in from the side streets to hold crossings on the way to the hideout.
- **Hunt:** for 12 seconds the street watch is sent to your position every 2.5 seconds. Guards notice you 1.6 times faster for the rest of the job.
- **Whistle:** a guard chasing you and seeing you calls others within 14 tiles to your position, at most every 2 seconds.
- **Rooftops:** a second layer of catwalks joined to the street by four ladders. Guards can't climb; they see you up there from 75% of their usual range, over walls, and run to the ladder nearest you.
- **Hiding:** twelve rain barrels. Hidden after 0.35 seconds standing still in one, only if no guard can see you at that moment.
- **Finishing:** reaching the hideout with the core ends the job only if no guard is chasing you.

## Heat

Tracked per district, from 0 to 100, shown as three levels.

| Level | City response |
|---|---|
| Low | Ordinary patrols |
| Medium | Extra watchmen near the last crime, faster detection there |
| High | Checkpoint on one main street, search parties, one exit sealed |

Raised by: alarms, witnessed crimes, public fights, smoke in the open.
Lowered by: time, laying low at the hideout, a bribe through the informant, changing your coat.

A single small mistake should move the meter a little, never a full level.

## Failure

If caught: you lose unsecured loot and some coin, wake at the hideout, and Brassmarket heat rises one level. Gear, upgrades, contacts and discovered shortcuts stay.

## Contacts (first version)

| Name | Role | Where | Gives |
|---|---|---|---|
| Odalys Brack | Fence and gear seller | Coil Lane shop | Buys loot, sells gadgets |
| Pim Sorrel | Informant, a lamp-lighter's apprentice | Clock arcade | Sells one fact about the current heist draw, takes bribes to cool heat |
| Tam Ferrow | Tram conductor and job-giver | Tram stop | The optional street job, later the lead into other districts |

Optional street job: lift a ledger from a courier crossing the market before he reaches the watch post. Teaches Echo and crowds, and the ledger reveals the vault code location for the next bank attempt.

## Crew (later)

Mechanic, lumen researcher, local guide, former warden. Each gives information or one limited benefit per job, and each has opinions about which jobs you take.

## Progression

Rewards unlock options, not bigger numbers: a new gadget, a spell variation, better scouting information, a new route or safehouse, a contact in another district.

First version reward choice after the bank: **Long Blink** (one extra tile, crosses the wide canal gap) or **Twin Echo** (two sounds in sequence). Each opens a different route on the next attempt.

## Interface

- Top left: current objective, one line.
- Bottom left: health pips and three spell charges.
- Top right: small district map, with security details filled in only after scouting.
- Heat: a lantern icon with one, two or three flames.

## Audio

Distant trams, rain, market calls, machinery, watch whistles, footsteps that differ on cobble, wood, metal and tile, and a distinct cue for each spell. Every important sound has a matching visual signal.
