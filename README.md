# Cone 10

A demo site for a two-person stoneware workshop. You pull a pot on a wheel, it goes into a kiln with 41 others, and you watch what the fire does to it.

![Cone 10](docs/media/cover.jpg)

English at the root, Russian in `/ru/`. The workshop, its people and its calendar are invented; the order form is a demo and says so.

## Run

```sh
npm ci
npm run dev      # http://localhost:5103
npm run build && npm run preview   # http://localhost:5203
npm run check    # types, lint, formatting, build, Playwright
```

## How it is made

| Part                                                      | Where                                      |
| --------------------------------------------------------- | ------------------------------------------ |
| The clay: 96 rows with fixed mass, pull, sag, wobble      | `src/gl/clay.ts`                           |
| Section to textures: hollows, ridges, how the glaze runs  | `src/gl/path.ts`                           |
| One shader for wet clay, bisque, five glazes and red heat | `src/gl/ceramic.ts`                        |
| Kiln, 42 places, cones, door                              | `src/gl/kiln.ts`, model from `art/kiln.py` |
| Shot list, temperature curve, what is on screen when      | `src/gl/journey.ts`                        |
| One render target, haze, tone mapping                     | `src/gl/stage.ts`                          |
| Calendar in Berlin days, bookings                         | `src/state/calendar.ts`                    |
| Texts                                                     | `src/content/en.ts`, `src/content/ru.ts`   |
| Pages, written to real HTML at build time                 | `src/pages`, `vite.config.ts`              |

The 3D code is asked for after the first paint. Without WebGL the same scenes are still pictures (`npm run stills` takes them from the site itself, with the dev server running). Without JavaScript every word, price and date is still there. `npm run pack` rebuilds `public/models/kiln.bin` from `art/kiln.glb` (needs ffmpeg).

More: [direction](docs/DIRECTION.md), [motion](docs/MOTION.md), [critique](docs/CRITIQUE.md), [credits](CREDITS.md).

## Measured

Sizes from the production build, gzip: start script 17 KB, 3D code 170 KB. The kiln model is 305 KB gzip.

Loading time, frame rate, memory, accessibility and the test suite have not been measured yet.

## Licence of the fonts

Coustard and Bitter, SIL Open Font License, texts in `licences/`.
