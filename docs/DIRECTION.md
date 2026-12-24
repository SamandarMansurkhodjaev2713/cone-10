# Direction

**Feeling.** You made something with your hands, gave it to a fire you do not control, and now you want it back.

**Law.** Nothing is finished until it is fired. One object, the visitor's own, goes through the whole site: wet on the wheel, dry and dusty with raw glaze, on its shelf among 41 others, red, white-hot, shut in for 48 hours, out in cold daylight. Scrolling only changes the temperature.

**The scene people will send to a friend.** A pot on a turning wheel that gives way under the hand. The section is 96 rows of clay, each with its own fixed mass: pull up and the wall gets thinner, thin it below 3.6 mm and the rim starts to sway and sink. The same rows then decide where the glaze pools and where it breaks.

**The event.** You pull a pot with your finger, and at the end of the page a kiln is taken down brick by brick, and that pot is inside. The whole face of the kiln in morning light; the bars are drawn out; one brick leaves, and for a moment there is only that gap; then a hundred and sixty more, from the top down, and daylight goes down the shelves after them. Forty-two glazes appear, each the way the fire left it. Yours is last.

**Around it.** Loading (42 places in a brick kiln), quartz at 573° (a number as tall as the pot, behind the pot), cone 10 (three pyramids bow one after another).

**One pot, never cut away from.** At every change between the workshop and the kiln both worlds share one frame: the visitor's pot stands still to the pixel, and the place around it changes in steam or in heat.

**Why the glaze comes before the fire.** An earlier version fired the pot twice, the way most potters do, and showed it glazed and cold between two firings. True, and it broke the story: a finished pot at 20°, then the kiln again. Raw glazing on dry clay and one firing is just as real, and now the number only climbs until the gas is shut. The glaze goes on as coloured dust, melts in the kiln in front of you, and is seen as glass for the first time when the door comes down. Whoever cannot wait presses one of three photographs, and a breath of heat shows their own pot the way that firing would leave it.

## Shots, desktop

| #   | Scene         | Frame                                                                                                                                |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | 20° Clay      | Lump lands on the wheel right of centre, rises into a jar in two seconds. Headline left, wheel pan cuts the bottom edge              |
| 2   | Hands         | Same wheel, closer, pot left. A pale board on the right holds eight forms                                                            |
| 2¼  | A week        | The wheel goes in steam, the pot stays. Seven suns go over it, its shadow turns like a sundial, the clay goes pale from the lip down |
| 2½  | Glaze         | The lens leans in, raw glaze is poured over the lip while the pot turns; three photographs of what it may turn into                  |
| 3   | Into the kiln | The lens settles on the pot, and the table has become a shelf. Then back, until all 42 are there                                     |
| 4   | Loading       | Whole chamber, daylight from the open door. Free places carry a green tile                                                           |
| 4½  | Low fire      | The four burners are lit: blue at the port, orange above, light runs over the brick while the daylight goes                          |
| 5   | 573°          | Lens goes in to the visitor's pot. Daylight dies, dull red begins                                                                    |
| 6   | Melting       | The dust on your pot melts in islands past 1070°, the islands run together                                                           |
| 7   | 1285°         | The cones at 6 cm; behind them the glaze has let go and comes down in runs that mirror the flames                                    |
| 9   | Shut          | From the cones to your pot, then backwards out of the spy hole; the hole glows                                                       |
| 9½  | Unbricking    | Third morning. First brick at the crown, a notch down to your pot, then the whole wall onto two piles                                |
| 10  | Open          | Through the gap to the visitor's piece; it turns under a finger, days left beside it                                                 |

## Shots, phone

One thought per screen, and the pot is four fifths of the width wherever it is the subject. 1: headline above, pot below. 2: the pot fills the upper half; a finger that rests on it pulls, a finger that is passing scrolls. 3: the pot under raw glaze, three pictures and five buckets under the thumb. 4: shelves above, plan under the thumb. 5: number and pot. 6: cones, full frame. 7: spyhole above, prices below. 7½: the unbricking, shot upright: the strip of the door your place is behind, floor to arch, and six words. 8: the pot and the days; the footer is a colophon a few lines high, and the days, the button and the pot move up to make room for it, so the page ends on something to press.

## Shots, tablet upright, and a phone on its side

A tablet held upright takes the phone's composition with the desktop's text: words across the top, the pot under them, boards from below. A phone on its side and a window cut down to a strip share the height between a board and the pot, and lose the second paragraph, not the first.

## After the place is paid for

The page stops selling. A shelf card with the visitor's initials, the silhouette of the very pot from the wheel and its glaze hangs on the first screen where the price talk was, on the last one, and on the order page. It is kept in the browser, reads in either language, and follows the piece: shape, glaze and place can change until the kiln is lit. A second piece is an order of its own, and the first one stays among the 42.

## Look

Pale celadon at 20°, black-body colour above 500°, soot and cream for type. Coustard Black; Bitter Black for Cyrillic, chosen for the same slab and weight. Words over fire always stand on a solid board and never fade: half-transparent type on a glowing wall cannot be read. Menu: the spyhole in the door. Main button: a test tile, bare clay under a coat of the glaze the visitor has chosen, with the runs stopped at its lower edge.

## Models

`art/kiln.py` builds the kiln brick by brick in metres. `scripts/pack-kiln.mjs` packs it (3.3 MB to 0.94 MB) and moves baked occlusion into the vertices. Pots, wheel, pan and sponge are generated at run time.

## Decisions

- **WebGL 2 through `WebGLRenderer`.** The heavy work is three fragment shaders; WebGPU would add a second code path and no picture.
- **Pots larger than a place are scaled to fit the shelf.** A 26 cm plate does not fit a 15 cm place in one row of seven; the alternative was fewer than 42 places.
- **Brick from numbers, not from a photograph.** Eight faces with their own chips, pits and fire cracks are computed as height in millimetres (`art/brick.py`). The same height lights the kiln in every state from daylight to white heat, which a photograph with its own light baked in cannot do.
- **Cones stand askew on their pad**, 38 degrees off the line, so that each falls past its neighbour. In a straight row the bent ones went through each other.
- **A glazed surface has one reflection.** The second, blurred one under the glass was switched off: real glaze has a single surface, and the blur showed the triangles of the mesh.
- **Poured, not dipped.** A dip needs a bucket, a hand and a cut. A pour is one stroke from above, the pot stays where the frame wants it, and the front of the glaze has a reason to run.
- **Molten glaze mirrors, it does not flicker.** At 1285° everything glows alike, and noise on that glow looked like a lens out of focus. What the eye reads as liquid is a sharp reflection on a moving bead: brick courses, the cooler door, four flames.
- **One file answers every wrong address** and carries both languages, because that is all the host allows. Inside /ru/ the Russian half takes over before the first script.
- **A night on a low flame between the loading and 573°.** The way there used to be an empty dark shot. Potters do leave the kiln on a low flame overnight so the clay gives up its last water, so that is what the shot shows and says.
- **The door is a wall, not a door on hinges.** It used to swing. Many potters brick the doorway up for every firing and take it down by hand, and that is both truer to a small studio and the only moment here with suspense in it. A brick never leaves from under another; the order is a widening notch, so the middle of the shelves is seen first.
- **It opens cold.** The wall comes down after the glow is gone, because the page says two scenes earlier that glaze cracks if you hurry.
- **Three outcomes of tenmoku are three mechanisms**, not three amounts of rust: rust on the crest of every ring, a rusty shoulder that runs into black, oil spots. Each is what its caption says.
- **Text starts at 17 px on a phone and 19 px at 1440**, Bitter in medium: over a picture the regular weight was thin.
- **The front middle prop fades** when the lens goes past it to the visitor's pot. The kiln keeps it in every wide shot.
