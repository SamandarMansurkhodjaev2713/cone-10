# Motion

**The law is heat.** Heat is slow to take and slow to let go. Nothing starts or stops at once, nothing overshoots, nothing bounces.

| What                  | Curve or number                                                                                      | Where it comes from                                    |
| --------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Everything in CSS     | `cubic-bezier(.3, 0, .1, 1)`                                                                         | Short climb, long soak                                 |
| Scroll between scenes | `t²(3−2t)`                                                                                           | Same curve, reversible                                 |
| Clay under a hand     | half the distance per frame, at most 0.32 m/s, times wall softness                                   | Wet clay yields in proportion to its thickness         |
| Softness              | `(wall − 2.6 mm) / 3.2 mm`, 0.06…1                                                                   | Thin walls slip instead of moving                      |
| Sway of a thin rim    | from 3.6 mm, grows in 0.45 s, dies in 0.7 s                                                          | Two-lobed wobble of a thrown rim                       |
| Groove                | hollow 1.1 mm, ridge 0.35 mm, climbs 5.5 mm per turn                                                 | One finger, one spiral                                 |
| Wheel                 | 6.6 rad/s under a hand, 2.1 idle, stops after 14 s                                                   | Foot off the pedal                                     |
| Lump, first visit     | falls 0.3 s, flattens by a third, centred at 1.05 s, whole at 2.3 s                                  | Two kilos of clay, thrown and coned                    |
| Slip                  | 110 drops leave at 0.6 to 2 m/s and fall at 9.8 m/s²                                                 | The slap; the wheel drinks what lands on it            |
| Glow                  | nothing below 470 °C, dull red 580, cherry 740, orange 920, straw 1290                               | Hue of a black body, brightness compressed             |
| Burners               | light up in a fifth of a screen, each with its own three-beat flicker                                | Gas on a low flame, four ports                         |
| Raw glaze             | runs down the pot in 1.1 s, darker for as long as it is wet                                          | A dip in the bucket; dust a minute later               |
| Melting               | islands from 1070 to 1210 °C                                                                         | Glaze melts where it is thickest first                 |
| A look ahead          | heat up in 0.2 s, down in 1.4 s, swapped at its brightest                                            | Nobody sees glaze change under the glow                |
| Cones                 | 9: 1222–1262°, 10: 1256–1306°, 11: starts at 1280°                                                   | They fall past one another and never get up            |
| Air                   | climbs at 0.9 frame heights per second, refracts up to 4 % at the front, steam in it when clay dries | Hot air rises, so scenes always change from the bottom |
| Button                | drips run in 1.15 and 1.5 s, the tile gives under a thumb in 0.09 s                                  | Viscous going down                                     |
| A brick of the door   | eased out 15 cm with a wriggle, turned, carried to the pile                                          | Two hands, 4 kg, no mortar worth the name              |
| The wall              | one brick alone, then up to a score on the way at once; 1.8 screens                                  | Slow to begin, quicker as the gap grows                |
| A finished pot        | follows the finger, runs on for about two seconds                                                    | A banding wheel                                        |

## The intro

One thought: a lump of clay is slapped on the wheel, runs off centre, is pressed true and grows into the pot you are about to touch. 2.3 seconds, once per visit; on a return within the visit the camera only settles, in under half a second. The words are there from the first paint and feel the slap for a third of a second. The wheel is compiled and drawn once out of sight before anything moves; the kiln is unpacked, one object a frame, only when the throw is over.

## The button

A tile of bare clay under a coat of glaze, in the glaze the visitor has chosen. Rest: one bead has got past the edge. Pointed at or reached by keyboard: two rows of drips run down at different speeds and the iron comes through at the edges. Pressed: the tile sinks 2 px at once and the drips are drawn back. Sending: the tile is fired, the glow crosses it from left to right in 1.3 s and the drips glow with it. Done: the glow dies in 0.6 s and the words change. Wrong answer: the glaze crazes, and heals when a field is corrected. Not available: bare clay, not glazed yet.

## The menu

The button is a loose brick with fire in its seam. Pressing it walks us up to the kiln door, evenly in log scale the way walking does; the brick is drawn out, turned and let go; eyes get used to the fire, and the pages are pots on the shelves. 0.72 s in, 0.45 s out. One set of animations plays in both directions, so turning back halfway starts from where it is. Each pot answers in its own way: cones slump, the vase is pulled taller, glaze runs, the kiln door opens, the jug is lifted out, the empty place fills. While the door covers the screen nothing behind it is drawn.

## The other language

A sponge wipes the words off in two strokes, from below upwards, and leaves a wet smear; a needle scores the new ones from left to right, the headline first. When the words stand on the right the sponge leaves over the top of the screen. The headline is the last to go and the first to come back. 0.33 s and 0.47 s. The page is not reloaded: the other page is fetched ahead, its words are laid into this one, and the scene, the scroll, the form and the focus stay. Inside the menu, where a wet sponge would be absurd, the fire flares and the shelves have other names.

## Smoothing

The camera follows the scroll by `1 − exp(−dt / 75 ms)`, the finger's groove by 70 ms, the wheel by 0.3 s up and 1.1 s down. The scroll itself is never touched. `dt` is capped at 50 ms.

Interruptions: any input makes the first pot rise 2.2 times faster, it never jumps; a hand on the clay keeps it when it is whole. Jumping to a later scene takes a finished pot along. Reduced motion: same order, same words, cuts instead of travel, the wheel stands still and can still be shaped.

The clock sleeps in cold scenes 14 s after the last touch, and whenever the tab is hidden. Above 300° the air moves, so it runs.
