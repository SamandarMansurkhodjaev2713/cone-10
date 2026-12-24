# Performance

## GPU memory, by calculation

Colour targets are half float, 8 bytes a pixel; depth is counted as 4 bytes a sample. The pixel budget is fixed, so the numbers do not grow with the monitor.

|                                              | Desktop, 2.8 Mpx | Phone, 1.15 Mpx |
| -------------------------------------------- | ---------------- | --------------- |
| Scene target with mips                       | 30 MB            | 12 MB           |
| Second scene, during a change of place       | 30 MB            | 12 MB           |
| Shadow maps, workshop and kiln               | 25 MB            | 6 MB            |
| Brick, eight faces: colour and height        | 22 MB            | 6 MB            |
| Light of the workshop, digits, clay sections | about 8 MB       | about 8 MB      |
| Noise, 64 × 64 × 64, one byte                | 0.3 MB           | 0.3 MB          |
| **Textures, at most**                        | **about 115 MB** | **about 44 MB** |
| Multisampled colour and depth, not textures  | 134 MB           | 28 MB           |

The pots, the shelves and the wheel use no image textures: occlusion is stored in vertices, surfaces are computed.

## What keeps the frame short

- Every surface here is made of one noise. It is read from a small block of numbers instead of eight hashes a sample; the numbers are the same, so the picture is too. White heat went from 27 to 22 ms of the graphics chip a frame at 2.8 million pixels, the glazes from 19 at 1.9 million to 15.6 at 2.8.
- Paint that only daylight could show is not worked out while the kiln glows, and what stands in front is drawn before the wall behind it.
- A hundred and sixty bricks move without the processor: each corner knows its home, its place in the pile and its turn, and the vertex shader does the carrying. One draw call, one number a frame.
- Shadows are drawn again only when something that casts them has moved.
- Each scene learns how many pixels it can afford while something moves, against the beat of the display, and a smaller part of the same target is drawn. The change takes a third of a second, the canvas never changes size, and the last frame before the picture comes to rest is always at full sharpness.
- Programs, buffers and shadow maps of the kiln are made while the first pot still turns, one object a frame, the door once standing and once half taken down.

## Measured on 24 December 2026

Production build served from the same computer, an Apple laptop with a 120 Hz display, Chromium window in front. Phone means a 390 × 844 window at three pixels per point, 4G speed (1.6 Mbit/s, 150 ms) and a processor slowed four times. The graphics chip is not slowed, so the frame rate of a real phone is not known from this.

|                                               | Desktop, 1440 × 900 at 2x        | Phone, emulated                  |
| --------------------------------------------- | -------------------------------- | -------------------------------- |
| Largest paint                                 | 0.12 s                           | 1.07 s                           |
| Layout shift                                  | 0.005                            | 0.003                            |
| Longest answer to a key                       | 48 ms                            | 32 ms                            |
| Before the page is loaded                     | 285 KB                           | 370 KB                           |
| Everything, 3D included                       | 2.45 MB                          | 1.73 MB                          |
| Frames while scrolling the whole page in 12 s | 115 a second, 95 % within 9.3 ms | 120 a second, 95 % within 9.2 ms |
| Longest frame while scrolling                 | 32 ms                            | 9.4 ms                           |
| Graphics chip, a frame, by scene              | 7 to 10 ms at 2.8 Mpx            | 6 to 7.5 ms at 1.15 Mpx          |

Not measured: real phones, Safari's frame rate, video memory by a profiler.
