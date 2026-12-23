# Direction

**Feeling.** You made something with your hands, gave it to a fire you do not control, and now you want it back.

**Law.** Nothing is finished until it is fired. One object, the visitor's own, goes through the whole site: wet on the wheel, on its shelf among 42 others, red, glazed, white-hot, shut in for 48 hours, out in cold daylight. Scrolling only changes the temperature.

**The scene people will send to a friend.** A pot on a turning wheel that gives way under the hand. The section is 96 rows of clay, each with its own fixed mass: pull up and the wall gets thinner, thin it below 3.6 mm and the rim starts to sway and sink. The same rows then decide where the glaze pools and where it breaks.

**Four strong ones around it.** Loading (42 places in a brick kiln), quartz at 573° (a number as tall as the pot, behind the pot), cone 10 (three pyramids bow one after another), and the door.

**Why the temperature falls in the middle.** Stoneware is fired twice. After 1060° the pot comes out, cools, and is glazed cold. Real, and it means the glazes are judged in daylight instead of being lost on orange.

## Shots, desktop

| #   | Scene    | Frame                                                                                                                   |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | 20° Clay | Lump lands on the wheel right of centre, rises into a jar in two seconds. Headline left, wheel pan cuts the bottom edge |
| 2   | Hands    | Same wheel, closer, pot left. A pale board on the right holds eight forms                                               |
| 3   | Haze     | A front of hot air climbs the frame, the kiln shows through                                                             |
| 4   | Loading  | Whole chamber, daylight from the open door. Free places carry a green tile                                              |
| 5   | 573°     | Lens goes in to the visitor's pot. Daylight dies, dull red begins                                                       |
| 6   | 1060°    | The number turns from straw to soot as the wall outshines it                                                            |
| 7   | Glaze    | Cold table, three outcomes of one bucket, glaze climbs down from the lip                                                |
| 8   | 1285°    | White-orange chamber, then the cones at 6 cm                                                                            |
| 9   | Shut     | Lens backs out, the door swings to, the plug is out and the spyhole glows                                               |
| 10  | Open     | Door, cold light, colours nobody has seen yet. The visitor's piece in front, days left beside it                        |

## Shots, phone

One thought per screen. 1: headline above, pot below. 2: the pot fills the upper half and is pulled with a finger; the page scrolls everywhere else. 3: shelves above, plan under the thumb. 4: number and pot. 5: one pot, three buttons "fire it again" in place of three pots. 6: cones, full frame. 7: spyhole above, prices below. 8: the pot and the days.

## Look

Pale celadon at 20°, black-body colour above 500°, soot and cream for type. Coustard Black; Bitter Black for Cyrillic, chosen for the same slab and weight. Words over fire always stand on a solid board and never fade: half-transparent type on a glowing wall cannot be read. Menu: the spyhole in the door. Main button: a strip of glaze that melts and gathers at the lower edge, in the glaze the visitor has chosen.

## Models

`art/kiln.py` builds the kiln brick by brick in metres. `scripts/pack-kiln.mjs` packs it (3.3 MB to 0.47 MB) and moves baked occlusion into the vertices. Pots, wheel, pan and sponge are generated at run time.

## Decisions

- **WebGL 2 through `WebGLRenderer`.** The heavy work is three fragment shaders; WebGPU would add a second code path and no picture.
- **Pots larger than a place are scaled to fit the shelf.** A 26 cm plate does not fit a 15 cm place in one row of seven; the alternative was fewer than 42 places.
- **Brick from numbers, not from a photograph.** Eight faces with their own chips, pits and fire cracks are computed as height in millimetres (`art/brick.py`). The same height lights the kiln in every state from daylight to white heat, which a photograph with its own light baked in cannot do.
- **Cones stand askew on their pad**, 38 degrees off the line, so that each falls past its neighbour. In a straight row the bent ones went through each other.
- **A glazed surface has one reflection.** The second, blurred one under the glass was switched off: real glaze has a single surface, and the blur showed the triangles of the mesh.
- **The front middle prop dissolves** when the lens goes past it to the visitor's pot. The kiln keeps it in every wide shot.
