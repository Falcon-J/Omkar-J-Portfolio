# stella.riv: Stella and her patio, in Rive

One Rive file, six artboards. The markup (`*.rml`) is the source; edit it by hand or in the
Rive Editor and bring the changes back with `rive pull`. One unit is one pixel of the site's
pixel art; the page scales it 2x or 3x and the images sample nearest, so it stays crisp.

| Artboard | Size | View model | What it does |
|---|---|---|---|
| `Stella` | 36x34 | `pose` enum, `faceLeft` bool, `pet` trigger | 14 poses: sit (with a blink), look, happy, groom, walk, run, crouch, stand, eat, bat, jump, stretch, sleep, loaf. `faceLeft` mirrors her. `pet` floats a heart. The top 8 rows are headroom for the heart. |
| `PawTap` | 10x400 | `tap` trigger | The arm reaches up, the pad squashes on the press, and it pulls back (0.5 s). The pad lands at the top; the page rotates the canvas toward the tap. |
| `StringLights` | 1008x11 | `party` trigger (also on click) | Twelve swags of warm bulbs. Party mode chases five colours along the string for 3.6 s, then goes back to warm. Each swag is the `Swag` component. |
| `TreatJar` | 15x24 | `toss`, `wiggle` triggers (also hover and click) | Hover wiggles the jar. A toss makes the jar hop, pops and tips the lid, and flips a fish treat out. |
| `Chair` | 9x12 | `occupied`, `hovered` bools (hover is also built in) | The empty chair. Hover lifts the cushion colour; `occupied` sinks the cushion a pixel. |
| `CatHouse` | 24x20 | `knock` trigger (also on click) | The doorway breathes a warm glow; a knock squashes and stretches the house. |

## Art

Stella's frames, the paw, the fish and the heart are PNGs converted from the site's own
sprite code (`redesign/v2/index.html`), so they match it pixel for pixel. The wire and the
arm stripes are PNGs too. The bulbs, glows, chair and house are plain rectangles drawn in
the markup.

## Commands

```bash
rive .                                   # preview window, rebuilds on save
rive . --verify                          # compile check
rive . --artboard=TreatJar --screenshot=jar.png --pointer=click@7,20 --advance=10
rive . --data=pose=walk --data=faceLeft=true --screenshot=walk.png --advance=10
rive login                               # once, then:
rive . --publish                         # writes build/stella.riv
rive push                                # sends it to the Rive Editor
```

## On the web

`redesign/v2-rive/index.html` loads `stella.riv` once with `@rive-app/canvas` and makes one
instance per artboard (three pooled `PawTap` instances for fast taps). It sets `pose` and
`faceLeft` from the existing walk/leap code, and fires the triggers from the existing click
handlers. Add `?norive` to the URL to see the old canvas sprites, which are also the fallback
if the file fails to load.
