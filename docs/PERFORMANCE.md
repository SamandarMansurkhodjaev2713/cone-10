# Performance

## GPU memory, by calculation

Colour targets are half float, 8 bytes a pixel; depth is counted as 4 bytes a sample. The pixel budget is fixed, so the numbers do not grow with the monitor.

|                                              | Desktop, 1.9 Mpx | Phone, 1.15 Mpx |
| -------------------------------------------- | ---------------- | --------------- |
| Scene target with mips                       | 19 MB            | 12 MB           |
| Second scene, only during a change of place  | 19 MB            | 12 MB           |
| Shadow maps, workshop and kiln               | 25 MB            | 6 MB            |
| Light of the workshop, digits, clay sections | about 8 MB       | about 8 MB      |
| **Textures, at most**                        | **about 71 MB**  | **about 38 MB** |
| Multisampled colour and depth, not textures  | 87 MB            | 26 MB           |

The kiln, the pots and the wheel use no image textures: occlusion is stored in vertices, surfaces are computed. The bricks share one baked picture, 768 × 768. When frames take longer than 21 ms, a smaller part of the same target is drawn, at most one step in two seconds and eased over a third of a second; the canvas itself never changes size, and the last frame before the picture comes to rest is always at full sharpness.

## Measured on 23 December 2026

Production build served from the same computer, an Apple laptop, Chromium window in front. Phone means a 390 × 844 window at three pixels per point, 4G speed (1.6 Mbit/s, 150 ms) and a processor slowed four times. The graphics chip is not slowed, so the frame rate of a real phone is not known from this.

|                                               | Desktop, 1440 × 900 at 2x         | Phone, emulated                  |
| --------------------------------------------- | --------------------------------- | -------------------------------- |
| Largest paint                                 | 0.52 s                            | 0.74 s                           |
| Layout shift                                  | 0.0001                            | 0                                |
| Longest answer to a key                       | 48 ms                             | 48 ms                            |
| Before the page is loaded                     | 69 KB                             | 94 KB                            |
| Everything, 3D included                       | 729 KB                            | 751 KB                           |
| Frames while scrolling the whole page in 12 s | 106 a second, 95 % within 16.7 ms | 121 a second, 95 % within 9.2 ms |

Not measured: real phones, Safari's frame rate, video memory by a profiler.
