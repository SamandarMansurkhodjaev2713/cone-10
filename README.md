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

| Part                                                     | Where                                                |
| -------------------------------------------------------- | ---------------------------------------------------- |
| The clay: 96 rows with fixed mass, pull, sag, wobble     | `src/gl/clay.ts`                                     |
| Section to textures: hollows, ridges, how the glaze runs | `src/gl/path.ts`                                     |
| One shader for wet clay, raw and melted glaze, red heat  | `src/gl/ceramic.ts`                                  |
| Raw glaze from a jug, the seven days of drying           | `src/gl/pour.ts`, `src/state/week.ts`                |
| Kiln, 42 places, cones, door                             | `src/gl/kiln.ts`, model from `art/kiln.py`           |
| Shot list, temperature curve, what is on screen when     | `src/gl/journey.ts`                                  |
| One render target, haze, tone mapping                    | `src/gl/stage.ts`                                    |
| Sound: noise, filters, struck bodies, one limiter        | `src/audio/sound.ts`, check with `scripts/sound.mjs` |
| Calendar in Berlin days, bookings                        | `src/state/calendar.ts`                              |
| Texts                                                    | `src/content/en.ts`, `src/content/ru.ts`             |
| Pages, written to real HTML at build time                | `src/pages`, `vite.config.ts`                        |

The 3D code is asked for after the first paint. Without WebGL, or without a graphics chip to run it, the same scenes are still pictures (`npm run stills` takes them from the site itself, with the dev server running). Without JavaScript every word, price and date is still there. `npm run pack` rebuilds `public/models/kiln.bin` from `art/kiln.glb` (needs ffmpeg).

More: [direction](docs/DIRECTION.md), [motion](docs/MOTION.md), [critique](docs/CRITIQUE.md), [credits](CREDITS.md).

## Measured

|                          | Desktop             | Phone, emulated: 4G, processor slowed 4 times |
| ------------------------ | ------------------- | --------------------------------------------- |
| Largest paint            | 0.12 s              | 1.07 s                                        |
| Layout shift             | 0.005               | 0.003                                         |
| Weight, 3D included      | 2.45 MB             | 1.73 MB                                       |
| Scrolling the whole page | 115 frames a second | 120 frames a second                           |

The start script is 20 KB gzip. Real phones have not been tested, and the emulated one has the graphics chip of a laptop. Conditions and the memory budget are in [performance](docs/PERFORMANCE.md).

![The whole firing on a computer](docs/media/desktop.jpg)

![The same on a phone](docs/media/phone.jpg)

## Licence of the fonts

Coustard and Bitter, SIL Open Font License, texts in `licences/`.
