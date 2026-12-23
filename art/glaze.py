"""Glaze for the interface: the tile every main button is, the drips that run off it, five test tiles.

python art/glaze.py <out_dir>      numpy and OpenImageIO, both inside Blender's own python.

Everything is a height field in pixels lit by one window up on the left. The button is drawn in layers
so that it can take any glaze: bare clay, a mask of where the glaze lies, light and shade over it, and a
second mask of where it is thin enough for the iron to break through.
"""
import os
import sys

import numpy as np
import OpenImageIO as oiio

OUT = sys.argv[1]
S = 2  # supersampling


def save(name, a, q=86):
    a = np.clip(a, 0, 1)
    a = a[..., None] if a.ndim == 2 else a
    h, w, c = a.shape
    s = oiio.ImageSpec(w, h, c, 'uint8')
    s.attribute('compression', f'webp:{q}')
    if c == 4:
        s.alpha_channel = 3
        s.attribute('oiio:UnassociatedAlpha', 1)
    path = f'{OUT}/{name}.webp'
    o = oiio.ImageOutput.create(path)
    assert o and o.open(path, s), oiio.geterror()
    o.write_image((a * 255 + 0.5).astype(np.uint8))
    o.close()
    print(name, w, h, os.path.getsize(path), 'B')


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(rng, h, w, cx, cy):
    """Band of soft noise, about -1..1, with cells cx by cy pixels."""
    f = np.fft.rfft2(rng.standard_normal((h, w)))
    ky, kx = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None]
    a = np.fft.irfft2(f * np.exp(-((kx * cx) ** 2 + (ky * cy) ** 2) * 4), s=(h, w))
    return a / (a.std() * 2 + 1e-9)


def down(a):
    h, w = a.shape[0] // S, a.shape[1] // S
    return a[: h * S, : w * S].reshape(h, S, w, S, *a.shape[2:]).mean((1, 3))


def normals(z, k=1.0):
    gy, gx = np.gradient(z)
    n = np.stack([-gx * k, gy * k, np.ones_like(z)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def light(n):
    """Diffuse relative to a flat surface, and the reflection of a window with one bar across it."""
    key = np.array([-0.46, 0.62, 0.64])
    diff = 0.42 + 0.58 * np.clip(n @ key, 0, None) / key[2] + 0.10 * n[..., 1]
    rx, ry = 2 * n[..., 2] * n[..., 0], 2 * n[..., 2] * n[..., 1]
    win = smooth(-0.92, -0.78, rx) * smooth(0.10, -0.04, rx) * smooth(0.34, 0.46, ry) * smooth(0.985, 0.90, ry)
    win *= 1 - 0.75 * np.exp(-(((rx + 0.42) / 0.035) ** 2))
    rim = (1 - n[..., 2]) ** 3 * smooth(-0.2, 0.7, n[..., 1]) * 0.5
    return diff, np.clip(win + rim, 0, 1)


def panes(w, h, at, wide):
    """The window is near, so a long edge carries its reflection in one place and hardly anywhere else."""
    x = (np.arange(w) + 0.5)[None] - np.linspace(0, 10 * S, h)[:, None]
    u = (x - at) / wide
    lit = smooth(-0.04, 0.03, u) * smooth(1.05, 0.93, u)
    for bar in (0.34, 0.67):
        lit *= 1 - 0.85 * np.exp(-(((u - bar) / 0.016) ** 2))
    second = smooth(1.5, 1.6, u) * smooth(2.0, 1.85, u) * 0.35
    return 0.05 + 0.95 * lit + second


def over(diff, spec, white=0.86):
    """Light and shade as one picture to lay over any flat colour."""
    dark = np.clip(1 - diff, 0, 1) * 0.92
    pale = np.clip(np.clip(diff - 1, 0, 1) * 0.35 + spec * white, 0, 1)
    a = 1 - (1 - dark) * (1 - pale)
    c = pale / np.maximum(a, 1e-4)
    return np.dstack([c, c * 0.985, c * 0.95, a])


def slab(w, h, r, inset=0.0):
    x, y = np.meshgrid(np.arange(w) + 0.5, np.arange(h) + 0.5)
    qx, qy = np.abs(x - w / 2) - w / 2 + r + inset, np.abs(y - h / 2) - h / 2 + r + inset
    return x, y, -(np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r)


def clay(rng, h, w, d, dark=1.0):
    body = np.array([0.66, 0.41, 0.255]) * dark
    grain = noise(rng, h, w, 3, 3) * 0.05 + noise(rng, h, w, 40, 8) * 0.06
    speck = smooth(1.25, 1.6, noise(rng, h, w, 5, 5)) * 0.45
    z = 9 * (1 - np.exp(-np.clip(d, 0, None) / 6)) + noise(rng, h, w, 4, 4) * 0.22
    diff, _ = light(normals(z))
    return np.clip(body * (1 + grain)[..., None] * (1 - speck)[..., None] * np.clip(diff, 0.25, 1.35)[..., None], 0, 1)


def button():
    rng = np.random.default_rng(10)
    w, h = 720 * S, 132 * S
    x, y, d = slab(w, h, 9 * S)
    d = d - (1.1 + noise(rng, h, w, 170, 120) * 1.1) * S  # cut by hand
    c = clay(rng, h, w, d)
    save('clay', down(np.dstack([c, smooth(-S * 0.6, S * 0.6, d)])), 84)
    # The glaze stops short of the foot in a thick uneven roll.
    line = h - 17 * S + (noise(rng, 1, w, 300, 1)[0] * 3.2 + noise(rng, 1, w, 90, 1)[0] * 1.6) * S
    dg = np.minimum(d, (line[None] - y) * 0.94)
    lay = smooth(0, 1.6 * S, dg)
    low = np.clip((line[None] - y) / S, 0, None)
    z = S * (7.5 * (1 - np.exp(-np.clip(d, 0, None) / (6.5 * S))) + 3.4 * (1 - np.exp(-np.clip(dg, 0, None) / (3.6 * S))) + 2.1 * np.exp(-(((low - 9) / 6.5) ** 2)))
    z += S * (noise(rng, h, w, 130, 60) * 0.42 + noise(rng, h, w, 34, 26) * 0.045)
    diff, spec = light(normals(z))
    spec *= panes(w, h, 0.045 * w, 0.30 * w)
    save('coat', down(over(np.clip(diff, 0.55, 1.6), spec) * np.dstack([np.ones((h, w, 3)), lay])), 90)
    save('coat-on', down(np.dstack([np.ones((h, w, 3)), lay])), 90)
    thin = np.exp(-(np.clip(d, 0, None) / (5.2 * S)) ** 1.5) * smooth(-0.8, 0.7, noise(rng, h, w, 60, 60)) * (1 - 0.75 * smooth(20, 4, low)) * lay
    save('break', down(np.dstack([np.ones((h, w, 3)), np.clip(thin * 1.05, 0, 1)])), 88)


def drips(name, seed, places):
    """Runs of glaze, each a rounded cord with a bead at its end."""
    w, h = 720 * S, 120 * S
    x, y = np.meshgrid(np.arange(w) + 0.5, np.arange(h) + 0.5)
    rng = np.random.default_rng(seed)
    z = np.zeros((h, w))
    for px, half, long in places:
        px, half, long = px * S, half * S, (long + 34) * S
        wander = px + noise(rng, h, 1, 1, 60 * S) * 1.5 * S
        t = np.clip(y / long, 0, 1)
        # Wide where it leaves the roll, a waist, and the bead that pulls it down.
        r = half * (1 + 0.8 * np.exp(-((y - 30 * S).clip(0)) / (6 * S)) - 0.16 * np.sin(t * 2.6)) * np.where(y < long, 1, 0)
        cord = np.sqrt(np.clip(r**2 - (x - wander) ** 2, 0, None))
        bead = np.sqrt(np.clip((half * 1.22) ** 2 - (x - wander) ** 2 - ((y - long) * 0.86) ** 2, 0, None))
        z = np.maximum(z, np.maximum(cord, bead * 1.05))
    on = smooth(0.2 * S, 1.9 * S, z)
    soft = z.copy()
    for _ in range(3 * S):
        soft = (soft + np.roll(soft, 1, 0) + np.roll(soft, -1, 0) + np.roll(soft, 1, 1) + np.roll(soft, -1, 1)) / 5
    diff, spec = light(normals(np.where(on > 0, soft, 0), 0.9))
    save(name, down(over(np.clip(diff, 0.45, 1.4), spec) * np.dstack([np.ones((h, w, 3)), on])), 90)
    save(name + '-on', down(np.dstack([np.ones((h, w, 3)), on])), 90)


TILES = {  # where it is thin, where it lies, where it pools, how much it runs, gloss
    'celadon': ((0.80, 0.77, 0.66), (0.56, 0.72, 0.60), (0.24, 0.46, 0.37), 0.1, 0.9),
    'tenmoku': ((0.62, 0.27, 0.085), (0.105, 0.052, 0.040), (0.035, 0.020, 0.020), 0.18, 1.0),
    'ash': ((0.60, 0.42, 0.20), (0.62, 0.55, 0.25), (0.25, 0.36, 0.12), 1.5, 0.45),
    'shino': ((0.78, 0.35, 0.13), (0.92, 0.88, 0.82), (0.97, 0.95, 0.91), 0.1, 0.6),
    'iron': ((0.62, 0.27, 0.09), (0.44, 0.105, 0.05), (0.17, 0.040, 0.030), 0.12, 0.95),
}


def tiles():
    """A test tile of each: a strip cut from a thrown ring, so that it has the grooves of a pot."""
    w, h = 300 * S, 176 * S
    for i, (name, (thin, mid, deep, runs, gloss)) in enumerate(TILES.items()):
        rng = np.random.default_rng(100 + i)
        x, y, d = slab(w, h, 8 * S)
        body = clay(rng, h, w, d, 0.92)
        yy = y / S + noise(rng, h, w, 500, 40) * 1.6
        pace = 30 + 14 * rng.random()
        groove = np.sin(yy / pace * 6.283 + noise(rng, h, w, 900, 46) * 2.2) * (0.35 + 0.65 * smooth(-0.6, 0.8, noise(rng, h, w, 300, 44)))
        groove = groove * (1 - 0.55 * min(1, runs)) + noise(rng, h, w, 900, 7) * 0.30 * (1 - 0.8 * min(1, runs))
        line = h - (24 + 5 * rng.random()) * S + (noise(rng, 1, w, 240, 1)[0] * 5 + noise(rng, 1, w, 60, 1)[0] * 2.2) * S
        dg = np.minimum(d, line[None] - y)
        lay = smooth(0, 1.6 * S, dg)
        low = np.clip((line[None] - y) / S, 0, None)
        streak = noise(rng, h, w, 14, 420) * 0.5 + noise(rng, h, w, 40, 520) * 0.8
        t = 0.62 - 0.22 * groove + runs * 0.20 * streak + 0.30 * np.exp(-low / 16) - 0.75 * np.exp(-np.clip(d, 0, None) / (6 * S)) - 0.22 * smooth(60, 10, y / S)
        t += noise(rng, h, w, 40, 30) * 0.05
        col = np.array(thin) * np.ones((h, w, 3))
        col += (np.array(mid) - col) * smooth(0.22, 0.52, t)[..., None]
        col += (np.array(deep) - col) * smooth(0.66, 1.02, t)[..., None]
        if name in ('shino', 'celadon'):
            col *= 1 - 0.5 * smooth(1.35, 1.65, noise(rng, h, w, 6, 6))[..., None]
        z = S * (8 * (1 - np.exp(-np.clip(d, 0, None) / (6 * S))) + 1.9 * groove * (1 - 0.45 * lay) + 2.6 * (1 - np.exp(-np.clip(dg, 0, None) / (3 * S))) + 1.6 * np.exp(-(((low - 8) / 6) ** 2)))
        z += S * noise(rng, h, w, 90, 70) * 0.5
        diff, spec = light(normals(z, 0.9))
        spec *= panes(w, h, 0.10 * w, 0.42 * w)
        lit = col * np.clip(diff, 0.35, 1.5)[..., None]
        lit += (spec * gloss * 0.8)[..., None] * (1 - lit)
        out = body + (lit - body) * lay[..., None]
        save(f'tile-{name}', down(np.dstack([out, smooth(-S * 0.6, S * 0.6, d)])), 84)


os.makedirs(OUT, exist_ok=True)
button()
drips('run-a', 3, [(64, 7.5, 34), (236, 5, 20), (402, 9, 58), (566, 6, 28)])
drips('run-b', 5, [(140, 5.5, 26), (318, 6.5, 46), (486, 4.5, 18), (650, 7, 38)])
tiles()
