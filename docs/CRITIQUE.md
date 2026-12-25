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

## Round 12: the whole strip, twenty frames down and up

- Type designer: 16 px on every screen and 12 px on the shelf plan were small on a 1440 screen. Body 19 px there, names of forms and glazes and captions the same size as the text, the plan 15 px. Sizes from 320 to 1920 measured again, nothing cut.
- Art director: between the loading and 573° a dark empty kiln with no word. The burners are lit now, their light runs over the brick and the pots, one line says what the night is for.
- Shader lead: the prop in front of the lens went away as a sieve of black dots. It is drawn a second time as glass and fades evenly.
- Glaze: three tenmoku pots were three black pots. First try painted a wasp: even orange stripes. Second try: only the crest breaks, and not all the way round.
- Oil spots, first try: a starry sky, dots in vertical rows. Second try: two sizes in a tilted lattice, crowded, close to the black in tone.
- Fingers that hold a pot by the foot left the same three marks at the same place under every glaze. They move with the glaze now.
- QA: words that had burnt off were still there for a machine to read over the fire. They are now not there at all once the wipe is over, and still in the tab order.
- Sponge on the cooling screen stopped in the middle of the brick. It leaves over the top.

## Round 13: speed without giving anything up

- Performance engineer: the kiln with its new bricks took 27 ms of the graphics chip a frame at white heat, against 18 before. Everything here is made of one noise, and each read of it was eight hashes. It is now one read of a 64 × 64 × 64 block filled with the same numbers.
- Shader lead: at white heat there is no daylight, and the paint of every brick was still being worked out and multiplied by nothing. It is skipped while only the glow is left.
- The wall behind the pots was painted first and then covered. What stands in front is drawn first now.
- The clock that saves pixels learnt one number for the whole page, so a heavy kiln made the light workshop soft as well. It learns one for each scene, against the beat of the display, and a picture at rest is still drawn in full.
- Art director: on a phone the burners were outside the frame. The lens steps back while they are lit.

## Round 14: one pot, and the door

- Creative director: the pot the visitor pulls disappeared between scenes and came back somewhere else. Both worlds share a frame now at every change; the pot stands still and the place around it changes.
- Phone: the way to the shelves was a crumpled picture on black. It is steam now, with half the bending of the air. Frame.
- The door swung open like a cupboard. It comes down brick by brick, and the shelves behind it fill with colour from the top. Frames.
- From the cones the lens used to go through a closed door. It leaves by the spy hole.
- Molten pots were flat orange shapes. The glaze moves on them in strings and waits in the rings. Frame at 1212 degrees.
- Phone, last scene: the headline slid under the header. The scene stays, the footer comes up over it.
- QA: whoever jumped ahead during the first throw never got a kiln: it waited for the throw to end, and the throw only ran while the wheel was on screen.

## Round 15: the morning the kiln is opened

- Director of photography: the first brick left in a wide shot and nobody saw it. The lens is now at the crown of the arch; one brick goes, and for a moment there is only the gap.
- Set builder: bare mortar where the arch meets the shoulders of the kiln. Cut bricks fill it, course by course, with a joint along the arch.
- Light: noon came through the first gap. The sun is low and yellow now and turns to plain day while the wall goes. The window on the pots was a hard star of light; it is softer.
- A prop in front of the visitor's pot faded when it did not have to. It goes only for the places it really hides.

## Round 16: the visitor's own pot comes first

- Creative director: with half the wall down there were six pots on show and none was yours. The potters now take a notch straight down from the crown to your shelf, and the first thing behind the bricks is your piece, in the middle of the frame. Then the rest of the wall goes.
- Suggested place: the middle of the top shelf, right behind the spy hole, so the pot can be seen through it while the kiln is still shut. The places behind are kept free, or another rim looks like a lid on your pot.
- At white heat the frame was full of shelves or full of nothing. Between the glazes and the cones, and again on the way out, the pot glows in the middle.
- Type designer: headlines slid under the header before they were gone. Every scene is a fifth of a screen longer than its words need, so they burn off where they stand.
- The footer cut the last paragraph in half while it was coming up. What it is about to cover fades first.
- Phone, first seconds: a small lump at the bottom and nothing above it. The lens is down at the wheel, the lump is half the width of the screen, and a finger on it makes it rise faster instead of ending the scene.
- Desktop text is a pixel larger, the plan of the shelves 17 px at 1440.
- The kiln opened on twenty pots and yours was one of them. The first sun is for your piece, the others wait in half shade until the wall is down, and a small label says which one is yours.
- QA: in the middle of the way out the lens stood in the wall, on a phone in the brick itself. It stays inside now and opens up instead of stepping back.
- Performance engineer: the first frame was drawn before the driver had finished its programs, and the page stood still for it. Nobody asks for a frame until they are built. Pictures of the brick are unpacked off the main thread.

## Round 17: one firing, one line

- Creative director: 575°, then a finished pot at 20°, then the kiln again. The story ran backwards in the middle. The glaze goes on raw, before the kiln, and the temperature only climbs.
- The three finished pots were the best selling point of the old order. They are photographs beside the raw pot now, and pressing one shows the visitor's own pot after that firing.
- Two orange frames in a row had no words. The melting says what is melting; after the cones the gas is shut, and the page says so.
- Phone: the cones stood in front of 1266°. The number hangs above them.
- Phone: names of the glazes and of the outcomes were small. 15 and 17 px.
- Product designer: the page ended on the visitor's pot with nothing to press. The footer used to cover the days and the button; it is a colophon now, and they move up with the pot to make room for it.
- Between the first two scenes the pot stood alone on an empty wall. The tag that says it can be pulled stays with it, a finger's groove climbs the clay to show how, and the way is a quarter shorter.
- A brick wall without a word at the start of the third morning. The words come with the light, and the first brick moves sooner.
- QA: a class name of the last scene was also the name of a block on the order page, and the scene moved 26 px when the footer came up.

## Round 18: nobody is flown anywhere

- UX architect: a link in the scale rode through the whole firing, six scenes in a second. A far scene is opened by hot air now: the words burn off, the front climbs over a frozen last frame, the page moves once under it. The same for a fling through half the page.
- The address kept `#cone` after a reload and threw the reader back to it. An address is obeyed on the first visit only; heights of the scenes are in the page itself, so nothing shifts while it loads.
- Interaction designer: the main button had no answer to a thumb that stays. It takes warmth from the point that is held. The brick of the menu gives way under a press, a line is scored deeper.
- On a phone the menu could only be closed by its small brick. A pull down with the thumb does it as well.
- Sound designer: a hiss at one loudness from 60 to 1285 degrees, and a switch hidden in the menu. The switch is a pot in the header; the burners grow from a flutter to one breath and stop with the gas; every answer is a struck or a rubbed thing, never twice at the same pitch.
- Motion: pages used to blink white one into another. The front that changes scenes crosses the window with an ember in it, and the cards along the top stay.
- Interface designer: inside the menu, behind a wall of real brick, stood six flat signs with a gradient. They are the site's own pots now, at 1212 degrees on the site's own shelf, and the one that is pointed at cools into its glaze.
- "Hear it ring" switched the sound off when it was already on. It rings. On the page of finished work every pot can be knocked on.
- Returning on another day: the throw takes 1.3 seconds instead of 2.3.

## Round 19: something has to happen in a week

- Executive creative director: "It dries for a week" stood over four frames that did not differ. A week happens now: the sun goes over seven times, the shadow turns round the pot, the clay goes pale from the lip down, and the words count the days. Then a jug is emptied over it.
- Shader lead: at white heat the stripes on the pots read as a lens out of focus. The stripes are gone. The glaze has a surface: runs with beads, and in them the brick, the door and the flames with hard edges.
- The haze in front of the kiln was a slow swell. It is thin sheets now, climbing, and only the light bends; the edges of the brick stay sharp.
- Product strategist: somebody who had just paid for a place came back to "Reserve a place". The first screen gives them their shelf card, every button opens it, and the page remembers after a reload, in both languages.
- UX architect: tablets upright had the board of a desktop beside a pot with no room. They have the staging of a phone and the type of a desktop. A phone on its side has its own.
- "Hear it ring" stood on the edge of the footer. There is a hand's width between them at every size.
- A wrong address inside /ru/ was lost in English. It is lost in Russian.
- Interaction designer: on a phone a thumb on its way down stuck to the clay and the page stood still. A quick finger passes over it now, a resting one takes hold. The clay answers only where it is, not in a box around it.
- The wheel stopped after fourteen seconds and the first screen died. It turns for a minute, and again as soon as anybody moves.

## Round 20: before anybody else sees it

- Shader lead: one term, zero times the exponent of a large number, wrote impossible numbers under the rim, and half of the pot went black on the way to the screen. The term has a limit now, no surface may write such a number at all, and the whole page is read back point by point before a release.
- The stream of raw glaze lay on the shoulder like the blade of a spatula. It opens from the width of the stream, thins out and ends inside the coat; its colour is the colour of the coat, wet.
- Frontend architect: a computer without a graphics chip was made to draw the kiln with its processor and could not even scroll. It gets the stills, which were always there for browsers without WebGL.
- Art director: on a wide low window the number behind the row ran under the header. Height decides its size there.
- Editor: "Shelf 3, place 4, top shelf. Top shelf, so the glaze will travel." The place is named once. In Russian the two links of the last screen are short enough to stand side by side.
- The pot on the shelf card was a grey ghost: a shorthand in the styles threw its glaze away.

## Round 21: an impatient guest, on somebody else's screen

- The guest: "For two seconds there is nothing under the headline, and a tag points at the air." The wheel with the pot on it is in the first paint now, a picture cut out of its wall and laid exactly where the camera will look. The scene takes over at the same spot. The tag waits for the clay.
- Motion designer: with a pot already standing there, a lump falling from above made no sense. The pot is slapped down and drawn up again. It says the headline better than the old throw did. A wheel, a key or a finger ends it within 0.4 seconds.
- The guest: "I press Back and land in the middle of the page." The page returns to the pixel from every link, in both languages, and there is a test for each way. A press on the last button no longer moves the page by the height of the footer first: only the keyboard needs that.
- The guest: "833 degrees, and not a word. What am I looking at?" There is a line of words on every stretch between two scenes now: loading day, the red heat, the hour nobody touches anything. A test walks the page in a hundred steps and counts the silent ones.
- Art director: at 1,227 degrees, the very moment the glaze turns to glass, the camera was looking at an empty wall. The glaze melts in front of the lens; then one step back, two shelves glowing, and in to the cones.
- The number 1285 stood half behind the words when the lens moved on. It is gone before the lens leaves.
- Shader lead: hot air never stops, so a page at rest was drawn with the few pixels meant for scrolling. At rest it is sharp within a fifth of a second.
- Red heat was one dark red. The eye opens up to it, and the edges can be seen.
- The menu took 0.72 seconds. It takes 0.44, and its links answer from the first frame.
- After a change of language in place the browser looked for the icon in a folder that does not exist. Paths are made whole before the address changes.
- Until the canvas is ready, and wherever it never comes, every scene has its still, with one of its own for upright screens: on a phone they used to be cut through the pot.

## Round 22: every press, at once

- The guest: "A finished pot, then a lump, then the pot again. Did something break?" The first paint holds the lump now, and the lump becomes the pot. Somebody who comes back finds the pot in both.
- Interaction designer: the other language answered after a second, the ring after two thirds of one. What is seen no longer waits for what is loaded: the sponge sets out in the frame of the press, a struck pot shivers and sends rings, the pressed link glows until the page changes. A test holds the line back and asks for the sign in the same breath as the press.
- UX architect: on a phone the plan of the kiln moved under the finger when the answer above it grew by a line, and the press landed on a neighbour. The answer keeps the room of its longest line. A taken place says so instead of being silent.
- In Safari every Back led to the last scene, whatever the reader had left from: the address still named a place pressed long ago, and Safari believes the address. The entry in the history keeps the place itself now, written once on the way out. A test leaves from the top, the middle and the end after two hundred steps of scrolling, in both languages and three browsers.
- The tag "yours" hung in the air before the kiln had come. It waits for the pot.
- A page asked for while the language was changing could be looked for in `/ru/ru/`. Every address is made whole when a page arrives, and a test compares all of them before, during and after.
- Shader lead: at white heat the pots looked like an enlarged photograph. The light stays; the rims, the rings of the fingers and the joints of the brick have edges. The prop of the shelf no longer hangs half transparent over the picture.
- Frontend architect: 1.7 megabytes for one screen. The kiln, the bricks and the wall of the menu are asked for when the first screen is done, and asked for again if they do not come.
- Typographer: until the letters arrived the headline stood in three lines, then in two. The stand-in is set to the same width and the same baseline.

## Round 23: the first turn of the wheel in Safari

- Interface designer: in Safari the hint above the eight forms took the place of the first form. The rows shifted, the panel grew, and its title went under the header. The hint has a line of its own, and a panel that is too tall starts at the header instead of climbing over it. A test looks at three windows, two languages, two browsers.
- Interaction designer: "Hear it ring" answered with sound only, so with the sound of the computer off it answered with nothing. Waves run from the words and from the pot in the header for as long as it rings, from the first frame.
- Frontend architect: the menu lost a frame on the first step, because the whole page was put to sleep in it. That happens on the way now.
- Art director: on a phone the kiln stood in a black hole. It has a floor and side walls in front of it.
- Acceptance: a link sent to somebody came without a picture, because its address was relative. It is whole now, and the picture shows the words and the pot without buttons and dates that grow old.

## Round 24: somebody who had never seen it

A critic went through the site without knowing how it was made. What would be remembered tomorrow: the wet pot, one's own pot in the kiln, the door coming down brick by brick. What was wrong:

- The first pull made a flying saucer with a crooked lip, 27 centimetres wide and 11 high, and the page went on to sell it for 150 euros. The clay had limits, but every one of them was a limit of physics and none of taste. Now the section is the one the potter threw, times a gentle curve. The hand bends the curve; the further it goes, the less it gives, the foot least of all, and a pot that is pressed low may not be let out as far. At the end the wall trembles under the finger and goes nowhere. A test pulls all eight forms by six heights in eight directions, then has thirty strangers handle each of them, and measures the foot, the proportions and the smoothness of the wall every time.
- The way back stood at the bottom of the panel, off the screen of a laptop. It hangs over the pot now, in the place where the hint was, as soon as the hand is off.
- The firing looked like an orange filter. Brick, shelf and ware were at one temperature, and a thing that glows as bright as its background is glass. The brick is darker than the ware, the light comes from two columns of flame at the sides, and tongues of fire climb behind the pots: straw at the edge, white inside. Red, orange, straw and white are in one frame.
- "Yours" hung over a place nobody had chosen. It asks "how about here?" and the same place is outlined on the plan.
- "Press one to see yours like that" promised what the next line takes back. It says "how yours may come out".
- The glaze was poured in the shape of a pencil: too few rings at the ends of the stream. It begins with a drop and ends in a thread.
- Day seven, and the clay was still shining. The note counts the days that can be seen on the pot, and dry clay is pale and has no gloss.
- On a phone the plan had no names of shelves and no key to its colours, and the clay had no size and no price. All four are there.
- "anna@" was told that an email is needed. It is told that something is missing in the address.

## What each of us asked, and what changed

| Who                | The question                                       | What changed                                                                                           |
| ------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Art director       | Would this frame be recognised without its name?   | One pot in every frame from the lump to the finished glaze                                             |
| Product designer   | What is bought, and where is the button?           | The page ends on the visitor's own pot, the days left and the button                                   |
| Psychologist       | What makes somebody go on?                         | The three outcomes are a promise the kiln has to keep; nothing counts down in red                      |
| UX architect       | Where am I, and how do I get back?                 | The scale is a thermometer; far links open the place, back and reload keep it                          |
| Interface designer | Can it be read at arm's length?                    | 17 px and more on a phone, one size for captions and text                                              |
| Motion designer    | Does the movement say something?                   | Heat climbs from below, in scenes, pages and far links alike                                           |
| Shader lead        | What gives the picture away?                       | Shadow under the edge of the glaze, wash of the shelf in the foot ring, flames that split into tongues |
| Editor             | Could this line stand on another site?             | "It's wet. Go on, pull it."                                                                            |
| Accessibility      | Can it be done without a mouse, and without sound? | Every sound repeats something that is also seen; the focus returns to what was pressed                 |
| Frontend architect | What happens on the slowest frame?                 | The far picture is the last one drawn, not a second scene; quality is locked while the air moves       |
| Acceptance         | What did we not look at?                           | Real phones and Safari's frame rate                                                                    |
