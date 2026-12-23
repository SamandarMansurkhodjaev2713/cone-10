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

The kiln, the pots and the wheel use no image textures: occlusion is stored in vertices, surfaces are computed. When frames take longer than 21 ms the resolution drops in steps, down to 38 % of the pixels.
