# Art direction

The game is real-time 3D, viewed from above. An earlier version of this document described pixel art; that direction was dropped.

## The look

A rain-soaked night city where warm light means people and shelter, and cool light means moon, stone and magic. Wet cobbles and puddles pick up every lantern. Light does the storytelling: a guard's lantern beam is literally what the guard can see, and it turns red when the chase starts.

## Camera

A perspective camera high to the south, looking down at about 58 degrees. It follows the player and leads slightly in the direction they face. About 21 tiles of street fit across a widescreen view.

Any building that comes between the camera and the player fades to see-through, so the player is never hidden.

## Scale

| Thing | Size in world units |
|---|---|
| One map tile | 1 |
| A person | about 1.9 tall |
| Ordinary buildings | 3 to 6.5 tall, plus the roof |
| Clock tower | 13.5 |

## Palette

The same palette as before, now used as light and material colours.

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

- Warm light is lanterns, windows and stalls.
- Teal is lumen and the player's magic, and nothing else: the bank's dome and conduits, the canal's faint glow, the spark at the player's hand, Blink.
- Red is threat and alarm, and nothing else.
- Colour never carries meaning alone. The guard's awareness icon changes shape (hollow eye, filled eye, diamond), and the interface repeats the state in words.

## How it is made

There are no image or model files. Everything is generated in code when the page loads.

- **Surfaces:** cobbles, brick, stone, plaster, roof slates and wood are painted onto canvases, each with a matching height picture that becomes a normal map so flat surfaces catch light.
- **Buildings:** boxes with hipped roofs, ridge caps, chimneys, dormers, doors, painted signs and rows of framed windows, about half of them lit. Each building has its own tint and roof colour.
- **Landmarks:** the clock tower with glowing faces, the Bank of the Veil with a lumen band, a sign and a glowing glass dome, and a lumen-powered tram parked at the stop.
- **Market:** striped stalls with goods, a vendor and barrel beside each, and strings of small lanterns overhead.
- **Figures:** the thief, the watchman and the vendors share one body (coat, legs with boots, arms with hands, head) with different clothes, and are animated in code: walking legs, swinging arms, a bobbing body, a trailing scarf and coat tail.

## Lighting and effects

| Technique | Where it shows | Code |
|---|---|---|
| Procedural noise | Stains and grit on every surface, the shape of puddles, drifting mist | `shading.js` |
| Normal maps | Bumps on cobbles, brick, stone, slates and wood | `textures.js` |
| Roughness maps | Worn faces shine, joints stay dull | `textures.js` |
| Ambient occlusion | Creases where walls meet the street | `view.js` |
| Soft directional shadows | Moonlight | `view.js` |
| Subsurface scattering | Awnings lit from beneath, fruit, skin, the desk lamp's shade | `shading.js` |
| Planar reflections | Puddles, damp cobbles, the canal, the bank's marble floor | `mirror.js` |
| Caustics | The canal bed, its walls, and faintly on the warehouses beside it | `shading.js` |
| Fresnel rim light | A cool outline on every figure | `shading.js` |
| Volumetric fog | Ground mist, lantern halos, guards' lamp beams with real shadows cut in them | `haze.js` |
| Emissive bloom | Windows, lanterns, lumen | `view.js` |
| ACES filmic tone mapping | The whole picture | `view.js` |

`enhance(material, options)` in `shading.js` adds the surface effects to any standard material.

Also: rain with rings where drops land, lumen motes, street grates, distant towers, and a final colour pass with a little film grain.

### Keeping it fast

- Eight lanterns and two guard lamps are real lights at a time, lent to whichever are nearest. Every extra shadow-casting light is paid for by every pixel on screen, so do not give each guard their own.
- Reflections, mist, glow and ambient occlusion are drawn at reduced resolution.
- Measure with a forced GPU read-back in a visible browser. Timings from a hidden tab are not reliable.

## Slow computers

The game watches its own frame rate. If it stays below about 45 frames a second, it turns things off one step at a time: ambient occlusion, then reflections and mist, then screen sharpness, then shadow detail and rain.

## Player silhouette

A long flared coat with a high collar, a rust scarf with a trailing end, a satchel on the left hip, and a teal spark at the right hand when a Blink charge is ready.

## Guard silhouettes

- **Watchman:** broad red coat, brass belt, flat cap, lantern held out in front.
- **Warden (later):** tall narrow helmet, lumen baton with a teal tip, squared shoulders.

## Still to do

- Characters are still built from simple shapes; proper sculpted models would be the next big jump.
- People walking the streets (the vendors stand at their stalls).
- Sound.
- Checking the look on phones.
