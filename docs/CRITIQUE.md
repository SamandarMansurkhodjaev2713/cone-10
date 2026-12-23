# Critique log

Each line: where, what was wrong, what changed, how it was checked. Frames were looked at as contact sheets, at 1440 × 900 unless a size is given.

## Round 1: clay, wheel, kiln

- Wheel and splash pan, first scene: surfaces were inside out, so light came from the wrong side. Profiles reversed, pan lowered. Frame.
- Splashes on the pan: large blots read as camouflage. Replaced by fine spatter. Frame.
- Silhouettes of all pots: dark jagged outline from tone mapping premultiplied edges. Colour is divided by coverage before the film curve. Frame.
- Numbers in the kiln: invisible, faces wound backwards. Index order fixed. Frame.
- First look into the kiln: long stall while shaders compiled. Compiled before the page says it is ready. Frame, by eye.

## Round 2: heat

- Cone scene: flat pale yellow, the cones could not be told from the wall. Cones and stand lag further behind the air, faces turned to the viewer are cooler, bloom goes down as heat goes up. Frame at 1237, 1271 and 1286 degrees.
- Cones at the end of the scene: bent shapes hung below the shelf. The model stores the bend as an offset, the code read it as a position. Frame.
- Cone scene: the number was cut by the text plate. Raised, plate narrowed. Frame.
- Door shut: the spyhole did not glow and the kiln was already at 530 degrees. The curve now leaves the hold near 900, the hole lights the bricks round it. Frame.
- Kiln shelf: spots too large for the scale of the shelf. Finer and weaker. Frame.

## Round 3: the visitor's piece

- Loading scene: nothing on the shelf said which pot is yours. A label follows it to whichever place is picked. Frame before and after picking a place.
- First screen: the hint lay across the pot and its line stopped in the air. It now sits above the rim and points down, and goes away with the first touch. Frame.
- Glaze scene: the three outcomes had no words. Captions stand under each pot, on a phone one pot and three buttons. Frame, 390 × 844.
- Door shut: two bricks beside the spyhole hung half a course too high. See round 5.

## Round 4: page not found

- Vase: the break was cut into stairs, shards balanced on one point, the vase had no floor. Finer cut, shards lie outside up on their broken edge, floor added. Frame.

## Round 5: everything not looked at before

- Door shut: the first repair moved corners of the neighbouring bricks too, and the spyhole became a wedge. Bricks are now told apart by connected faces, not by position. Frame, scenes 6 and 5.8.
- Before the cones: the whole kiln at white heat was only seen through haze. The haze now clears before the camera moves, at 1142 degrees. Frame, 1440 × 900 and 390 × 844.
- Page of glazes, 390 × 844: the row of pictures pushed the page to twice the width of the screen. The row scrolls inside itself. Frame.
- Page not found: headline cut at the fold, button below it. Two columns on a computer, a lower picture on a phone. Frame, 1440 × 900, 1200 × 550, 390 × 844.
- Page of forms: last row held one jug. Rows are now 2, 3, 3, and the link follows the text. Frame.
- Page of the kiln: the main picture was caught in the middle of a change of scene. Retaken. Frame.
- Last scene: thin black gaps between the bricks of the back wall. Mortar added behind them. Frame.

## Round 6: phones and tablets

- Loading and opening the kiln, 320 × 640: the text sheet covered the visitor's own pot. The camera measures the sheet and frames the piece in what is left. Frame in Russian.
- Glazes, 768 × 1024: names of the glazes ran into each other. Wider column, 12 px. Frame.
- Cones, 768 × 1024: the third cone was cut off by the edge. The camera steps back on narrow screens. Frame.
- Header, 320 and 360 px: the spyhole button drifted to the middle. Back at the right edge. Frame.
- Links of the temperature scale had no names for a screen reader, the skip link stood outside every landmark. Fixed. Playwright with axe.

## Round 7: the kiln in daylight

- Kiln, Blender lead: the back wall read as poured concrete. It was: two thirds of the wall bricks and most of the front had been exported inside out, were never drawn, and the mortar behind stood in for them. The packing script now measures the volume of every brick and turns the wrong ones. Real courses appeared for the first time. Ray test over the wall, frame.
- Bricks, art director: one tiled picture of clay on every face, flat joints. Eight computed faces with height; each brick takes its own, turned by chance, toasted or grey by chance. Chips, pits, cracks and mortar set back in the joints. Frame, scenes 4, 6, 8.
- Shelves, photographer: knife-sharp slabs with a wood grain. Rims rounded 4 mm and worn unevenly, posts rounded and seated on three wads of alumina, kaolin wash with rings of old pots and glassy drips. Frame.
- Shelf edge: the first wash ended in even scallops, like lace. Finer, softer and lower. Frame.
- Floor: at white heat two black slits showed where the kiln was open to nothing. Mortar under the floor's edges. Frame at 1126 degrees.

## Round 8: the wheel

- Pan, art director: blots like camouflage. Splashes are now drops with a belly, heavy ones have run and end in a bead; the pool ends in a lip. Frame.
- Wheel head: radial scratches across it. The splashes of the side wall were being drawn on the top as well. They hang on walls only. Frame.
- Side of the head: black. The shadow of the pot was applied to everything below the top. Steel and slip came back. Frame.

## Round 9: glaze

- Pot, shader lead: the highlight went in steps. The mesh had no normals of its own and the renderer fell back to flat triangles. Frame.
- Highlight again: a second, blurred window with a grid in it beside the sharp one. Glass has one surface; the lower reflection is off. Frame.
- White heat: thin dark outlines round the pots. The clear coat was mirroring an unlit room. It fades out as the kiln starts to glow. Frame at 1237 degrees.
- Cones: the tenth went through the eleventh. Turned on the pad. Frame at 1287 degrees.

## Round 10: buttons and test tiles

- Main button, product designer: a flat rectangle with a wavy strip. It is a tile now, with foot, coat, thick roll and drips lit by the same window as the pots; all eight states drawn. Frames of each state.
- First tile: an even white line round the whole edge, the look of a button from 2006. The reflection is a window now and sits in one place. Frame.
- Crazing: straight lines like a wiring plan. Redrawn as curves, thinner, behind the words. Frame.
- Sending: black drips under a glowing tile. They glow too, and the tile keeps its width when the words change. Frame.
- Glazes: gradients in rounded boxes. Five test tiles, grooved, dipped, with bare feet. Frame.

## Round 11: menu and language

- Wall of the menu, art director: every second row started in the same place and the wall read as a pattern. Ten different offsets, no joint over a joint; four bricks have lost a corner or an end. Picture.
- Change of language: the headline was wiped first and written last but one, so for nearly half a second it was not there. The sponge now goes from below upwards, the headline is the last to go and the first to come back. Frames every 80 ms.
