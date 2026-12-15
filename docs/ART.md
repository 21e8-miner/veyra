# Art direction

## Camera

Top-down with a three-quarter tilt: you see the floor plan and the front faces of walls, doors and stalls. The camera follows the player with a slight lead in the direction of movement.

## Sizes

| Thing | Size |
|---|---|
| Internal resolution | 480 × 270, scaled by whole numbers (×4 gives 1920 × 1080) |
| Tile | 16 × 16 |
| Player and people | 16 wide × 24 tall |
| Visible area | 30 × 17 tiles |

Whole-number scaling only, nearest-neighbor filtering, no sub-pixel camera movement.

## Palette

| Role | Name | Hex |
|---|---|---|
| Night and shadow | Ink navy | `#111827` |
| Night and shadow | Blue-black | `#18243A` |
| Stone and metal | Slate | `#394451` |
| Stone and metal | Worn iron | `#65717A` |
| Warm light | Brass | `#D9A441` |
| Warm light | Candle gold | `#F2CC77` |
| Magic | Vivid teal | `#37D6C0` |
| Magic | Pale cyan | `#A0FFF0` |
| Danger | Rust red | `#C94F4F` |
| Danger | Hot pink | `#E16B8C` |
| Lower city | Oxidized green | `#527B68` |
| Lower city | Brick | `#985D4D` |

Rules:

- Most of the screen sits in the navy, slate and iron range.
- Warm colors mean shelter, commerce and people.
- Teal and cyan mean lumen and the player's magic, and nothing else.
- Red and pink mean threat and alarm, and nothing else.
- Color never carries meaning alone. Interactables also get a shape (a small diamond mark), threats get an icon and motion, alarms get a sound and a flashing lantern shape.

## Pixel rules

- Build forms from clusters of at least 2 × 2. Avoid lone pixels except for highlights.
- One light source direction for sprites: upper left, warm.
- Three tones per material in most cases: shadow, base, light.
- Dark outline on characters, none on floor tiles.
- Texture is controlled: cobbles read as a pattern at a distance, not as noise.

## Player silhouette

A long asymmetric coat with one high collar, a satchel on the left hip, and a thread of teal light at the right hand when a spell is ready. The silhouette should read at 16 × 24 from the coat shape alone.

Animations for the first version: idle (2 frames), walk (4 frames × 4 directions), Blink (3 frames plus trail), cast (2 frames), crouch or hide (1 frame), stunned (2 frames).

## Guard silhouettes

- **Watchman:** broad cap, lantern held out front, long coat. The lantern is the readable part.
- **Warden:** tall narrow helmet, lumen baton with a teal tip, squared shoulders.

## Street screen

```
        HIGH DISTRICT: brass bridges and lit towers
     ┌───────────┐               ┌─────────────┐
     │ tenements │────bridge─────│ bank        │
     └─────┬─────┘               └──────┬──────┘
           │ tram wires / pipes          │
  awnings  │             teal lumen glow │
  ─────────┴──────────────┬──────────────┴────
   [market]   [player]    │ canal     [watch]
      crates   walking    │      patrol lantern
  wet cobbles and puddles ┴───── tram tracks ──
      dark alleys lead to doors, stairs, and roofs
```

## Chase screen

```
      rooftops ─────── jump gap ─────── fire escape
         ↑                                 ↓
 [watch patrol] →→→  [PLAYER] →→→  narrow alley
                           ✦ Blink
  market crowd       knocked fruit crates
 ───────────── tram crossing ────────────────
       watch whistles; lanterns turn red
```

During a chase: blocked routes show a barred-gate shape, hiding places show a small hood icon when close, climbable edges have a pale edge highlight, and pursuers off screen show as arrows at the screen edge.

## Tile and object list (first version)

**Ground:** wet cobble (3 variants), dry cobble, puddle (animated, reflects warm light), tram track, canal water (animated), quay stone, roof slate, roof plank walkway, interior wood, bank marble.

**Walls and structure:** old stone, brick, bank facade, iron bridge rail, pipe run (straight, corner, valve), balcony, awning (3 colors), ladder, fire escape, vent grate, door (wood, service, bank), window (dark, lit).

**Street objects:** market stall (3 kinds), crate, barrel, fruit cart, lamp post (lit, dimmed), tram wire pole, painted sign (shop, arcade, bank), bench, hiding barrel, laundry line.

**Lumen objects:** conduit with teal glow, lumen lamp, vault lock, beam emitter, camera eye, alarm bell.

**Interactable marks:** thread mark (small diamond), lock icon, loot glint.

**Effects:** Blink trail, Echo ring, Thread line, smoke, detection eye (3 stages), alarm flash, rain.
