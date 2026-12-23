"""Firebrick, worked out as a height field in millimetres and lit by hand: eight faces with their own
chipped arrises for the kiln, and the bonded wall and loose plug for the menu. No renderer needed:
numpy and OpenImageIO, both inside Blender's own python.
python3 brick.py out_dir [faces] [wall] [plug]"""
import os, sys
import numpy as np
import OpenImageIO as oiio
OUT = sys.argv[1]; WHAT = sys.argv[2:] or ['faces', 'wall', 'plug']
HERE = os.path.dirname(os.path.abspath(__file__)); os.makedirs(OUT, exist_ok=True)
lin = lambda h: np.array([(lambda x: x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)])
srgb = lambda x: np.where(x < .0031308, x * 12.92, 1.055 * np.clip(x, 1e-9, None) ** (1 / 2.4) - .055)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def save(name, a, q=82):
    a = np.clip(a, 0, 1); a = a[..., None] if a.ndim == 2 else a; h, w, c = a.shape
    if c == 1: a = np.repeat(a, 3, 2); c = 3
    s = oiio.ImageSpec(w, h, c, 'uint8'); s.attribute('compression', f'webp:{q}'); o = oiio.ImageOutput.create(name)
    assert o and o.open(name, s), oiio.geterror(); o.write_image((a * 255 + .5).astype(np.uint8)); o.close(); print(os.path.basename(name), w, h, os.path.getsize(name) // 1024, 'kB')


class Field:
    """Random fields on a grid of `px` pixels to the millimetre."""
    def __init__(s, w, h, px, seed): s.w, s.h, s.px = w, h, px; s.r = np.random.default_rng(seed); s.X, s.Y = np.meshgrid((np.arange(w) + .5) / px, (np.arange(h) + .5) / px)
    def noise(s, lo, hi, slope=1., stretch=(1, 1)):
        """Noise with features between lo and hi millimetres, unit deviation."""
        H, W = s.h * 2, s.w * 2; fy = np.fft.fftfreq(H)[:, None] * s.px * stretch[1]; fx = np.fft.rfftfreq(W)[None] * s.px * stretch[0]; f = np.hypot(fx, fy) + 1e-9
        a = f ** -slope * np.exp(-(f * lo) ** 2) * (1 - np.exp(-(f * hi) ** 2)); n = np.fft.irfft2(np.fft.rfft2(s.r.standard_normal((H, W))) * a, (H, W))[:s.h, :s.w]; return (n - n.mean()) / (n.std() + 1e-9)
    def stamp(s, out, n, size, shape, mode=np.minimum, where=None):
        """n small features. size() gives a radius in mm, shape(d, u, v, r) the value inside it."""
        for _ in range(n):
            x, y = (s.r.uniform(0, s.w / s.px), s.r.uniform(0, s.h / s.px)) if where is None else where()
            r = size(); q = s.r.uniform(.55, 1.); a = s.r.uniform(0, np.pi); m = r * 1.7
            x0, x1, y0, y1 = max(0, int((x - m) * s.px)), min(s.w, int((x + m) * s.px) + 1), max(0, int((y - m) * s.px)), min(s.h, int((y + m) * s.px) + 1)
            if x1 <= x0 or y1 <= y0: continue
            dx, dy = s.X[y0:y1, x0:x1] - x, s.Y[y0:y1, x0:x1] - y; u, v = dx * np.cos(a) + dy * np.sin(a), (dy * np.cos(a) - dx * np.sin(a)) / q
            ang = np.arctan2(v, u); d = np.hypot(u, v) / (r * (1 + .16 * np.sin(ang * 3 + a * 9) + .10 * np.sin(ang * 5 + a * 4) + .06 * np.sin(ang * 9 + a)))
            out[y0:y1, x0:x1] = mode(out[y0:y1, x0:x1], shape(d, u, v, r))


def face(w, h, px, seed, wide, high, cracked=.3):
    """One face: height in mm (0 is the plane it was pressed flat to), linear colour, and how fresh the clay is."""
    f = Field(w, h, px, seed); r = f.r; X, Y = f.X, f.Y; z = f.noise(14, 90) * .16 + f.noise(2., 12) * .055
    # arrises: worn round, never by the same amount twice
    R_ = np.clip(1.7 + .8 * f.noise(6, 40), .7, 4.2); wob = f.noise(1.5, 12) * .28
    edge = np.minimum(np.minimum(X, wide - X), np.minimum(Y, high - Y)) + wob; t = np.clip(1 - edge / R_, 0, 1.6); z -= R_ * (1 - np.sqrt(np.clip(1 - np.minimum(t, .999) ** 2, 0, 1)))
    flat = z.copy()
    # knocks: a chip is a scoop with a hackly floor and a sharp upper lip
    rough = f.noise(.6, 7, 1.15); hack = f.noise(2.2, 14, 1.4); cut = np.full_like(z, 9.)
    def rim():
        k = r.integers(4); return (r.uniform(0, wide), r.uniform(-.6, 1.2)) if k == 0 else (r.uniform(0, wide), high + r.uniform(-1.2, .6)) if k == 1 else (r.uniform(-.6, 1.2), r.uniform(0, high)) if k == 2 else (wide + r.uniform(-1.2, .6), r.uniform(0, high))
    bowl = lambda deep: (lambda d, u, v, q: np.where(d < 1, -deep * q * np.clip(1 - d * d, 0, 1) ** .8 - .02, 9.))
    f.stamp(cut, int(r.integers(18, 34) * wide / 230), lambda: 1.1 + r.exponential(1.5), bowl(.55), where=rim)
    f.stamp(cut, int(r.integers(1, 5)), lambda: r.uniform(4, 9), bowl(.34), where=rim)
    if r.random() < .55: f.stamp(cut, 1, lambda: r.uniform(7, 13), bowl(.42), where=lambda: (r.choice([0, wide]), r.choice([0, high])))
    f.stamp(cut, int(r.integers(2, 6)), lambda: r.uniform(.8, 2.2), bowl(.4))
    cut = np.where(cut < 5, cut + (.07 * rough + .30 * hack) * np.clip(-cut * 1.2, 0, 1), cut); fresh = smooth(.02, .18, flat - np.minimum(cut, flat)); z = np.minimum(z, cut)
    # pressed grain: sand, burnt-out sawdust, grog standing a little proud
    grain = f.noise(.16, .9, .4); sand = f.noise(.35, 2.4, .8); z += .030 * grain + .036 * sand * (1 + 2.4 * fresh)
    pit = np.zeros_like(z); hole = lambda k: (lambda d, u, v, q: np.where(d < 1, -k * q * (1 - d ** 3), 0.)); area = wide * high / 15180
    f.stamp(pit, int(900 * area), lambda: .15 + r.exponential(.08), hole(.9)); f.stamp(pit, int(34 * area), lambda: .4 + r.exponential(.26), hole(.8)); z += pit
    grog = np.zeros_like(z); shade = np.zeros_like(z)
    def lump(d, u, v, q): k = r.uniform(-1, 1); return np.where(d < 1, k + 2 * np.sign(k + 1e-6), 0.)
    f.stamp(shade, int(420 * area), lambda: .3 + r.exponential(.42), lump, mode=lambda a, b: np.where(b != 0, b, a)); grog = np.where(shade > 0, shade - 2, np.where(shade < 0, shade + 2, 0)); on = (shade != 0) * smooth(-1.5, .5, f.noise(3, 30))
    z += .05 * on * np.sign(shade)
    crack = np.zeros_like(z)
    if r.random() < cracked:                                                    # a firing crack wandering in from one edge
        x, y = r.uniform(.2, .8) * wide, r.choice([0., high]); a = np.pi / 2 if y == 0 else -np.pi / 2; n = int(r.uniform(.35, .8) * high * px)
        for i in range(n):
            a += r.normal(0, .09) + (np.sign(np.sin(a)) * np.pi / 2 - a) * .012; x += np.cos(a) / px; y += np.sin(a) / px; i0, j0 = int(y * px), int(x * px); k = (1 - i / n) ** .6
            for di, dj, g in ((0, 0, 1), (0, 1, .7), (0, -1, .35), (1, 0, .5)):
                if 0 <= i0 + di < h and 0 <= j0 + dj < w: crack[i0 + di, j0 + dj] = max(crack[i0 + di, j0 + dj], k * g)
        z -= crack * .5
    # colour, linear: buff body, toasted in clouds, paler where it broke
    body = lin('#bb9870'); warm = lin('#a4744a'); pale = lin('#d2b892'); grey = lin('#ab9a7f'); iron = lin('#4a2a1c'); c = np.ones((h, w, 3)) * body
    mix = lambda c, k, to: c + (to - c) * np.clip(k, 0, 1)[..., None]
    c = mix(c, .62 * smooth(-.3, 1.9, f.noise(16, 80)), warm); c = mix(c, .5 * smooth(.4, 2.4, f.noise(12, 60)), grey); c = mix(c, .35 * smooth(0, 2, f.noise(3, 16)), pale)
    c *= (1 + .075 * sand + .055 * grain + .05 * f.noise(1, 6))[..., None]
    c = mix(c, on * (shade > 0) * .62, pale * 1.05); c = mix(c, on * (shade < 0) * (.30 + .25 * grog), warm * .72)
    c = mix(c, fresh * .55, lin('#d9b98c')); c *= (1 - .10 * fresh * hack.clip(-1, 1))[..., None]
    spot = np.zeros_like(z); f.stamp(spot, int(r.integers(9, 26) * area) + 2, lambda: .5 + r.exponential(.75), lambda d, u, v, q: np.clip(1.35 - 1.1 * d, 0, 1), mode=np.maximum); c = mix(c, spot * .85, iron)
    halo = np.zeros_like(z); f.stamp(halo, int(6 * area), lambda: r.uniform(2, 5), lambda d, u, v, q: np.clip(1 - d, 0, 1) ** 1.5, mode=np.maximum); c = mix(c, halo * .35, iron * 1.6)
    # dust and soot lie in the pits; mortar dried onto the arrises; hands and boards rubbed the high places
    c *= (1 - .42 * smooth(.05, .5, -pit))[..., None]; c = mix(c, crack * .9, lin('#2a1c14')); lime = smooth(.2, 1.4, f.noise(2.2, 18)) * smooth(7., 1., edge) * (1 - fresh); c = mix(c, .55 * lime, lin('#b9ab97')); z += .10 * lime
    c = mix(c, .16 * smooth(5, 0, edge) * (1 - fresh), lin('#6b5238')); return z, np.clip(c, .004, 1), fresh


def cavity(z, px):
    """How much of the sky a point loses to what stands round it, from differences of blurs."""
    H, W = z.shape; fy = np.fft.fftfreq(H)[:, None] * px; fx = np.fft.rfftfreq(W)[None] * px; f2 = fx * fx + fy * fy; F = np.fft.rfft2(z); o = 1.
    for s, k in ((.45, .9), (1.4, .42), (4., .16), (11., .055)): o = o * np.exp(-k * np.clip(np.fft.irfft2(F * np.exp(-2 * (np.pi * s) ** 2 * f2), (H, W)) - z, 0, 9))
    return o


def lit(z, c, px, sun=(-.55, .62, .56), power=1.75, sky=(.30, .34, .37), bounce=(.10, .07, .045), reach=60, expose=1.):
    """Raking light with real cast shadows, a cool sky, a warm floor. Film curve at the end."""
    gy, gx = np.gradient(z, 1 / px); n = np.stack([-gx, gy, np.ones_like(z)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); s = np.array(sun) / np.linalg.norm(sun); seen = np.ones_like(z); step = 1.
    H, W = z.shape; I, J = np.mgrid[0:H, 0:W]; top = np.hypot(s[0], s[1]); d = 1.
    while d < reach:                                                       # walk towards the light and see what is higher
        i, j = np.clip((I - s[1] / top * d).round().astype(int), 0, H - 1), np.clip((J + s[0] / top * d).round().astype(int), 0, W - 1); over = z[i, j] - (z + d / px * s[2] / top); seen = np.minimum(seen, 1 - smooth(-.02, .05 + .05 * d / px, over)); d *= 1.12; d += .5
    a = cavity(z, px); L = np.clip(n @ s, 0, None) * seen * power; warm = np.array([1.06, 1., .90]); e = L[..., None] * warm + a[..., None] * (np.array(sky) * (.75 + .25 * n[..., 1:2]) + np.array(bounce) * (.5 - .5 * n[..., 1:2])) * 1.5
    x = c * e * expose; x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); return srgb(np.clip(x, 0, 1))


half = lambda a: (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4   # for phones
FULL = (230., 66.); HALF = (114., 66.)
if 'faces' in WHAT:
    px = 1024 / 230; n = 6; fh = 294; W, H = 1024, 2048; zs = np.zeros((H, W)); cs = np.ones((H, W, 3)) * lin('#c4a57b')
    for k in range(n): z, c, _ = face(W, fh, px, 40 + k, 230., fh / px); zs[k * fh:(k + 1) * fh] = z; cs[k * fh:(k + 1) * fh] = c * cavity(z, px)[..., None] ** .8
    for k in range(2): z, c, _ = face(512, 284, 512 / 114, 60 + k, 114., 284 * 114 / 512); zs[n * fh:, k * 512:(k + 1) * 512] = z; cs[n * fh:, k * 512:(k + 1) * 512] = c * cavity(z, 512 / 114)[..., None] ** .8
    save(OUT + '/brick-skin.webp', srgb(cs), 80); save(OUT + '/brick-high.webp', np.clip(1 + zs / 5., 0, 1), 86)   # 1 is the pressed face, 0 is 5 mm down
    save(OUT + '/brick-skin-s.webp', srgb(half(cs)), 80); save(OUT + '/brick-high-s.webp', np.clip(1 + half(zs) / 5., 0, 1), 86)
    save(OUT + '/proof.webp', lit(zs, cs, px), 88)


def wall(w, h, px, seed, hole=None):
    """Running bond laid by hand, thin joints struck with the brick's own edge."""
    f = Field(w, h, px, seed); r = f.r; J = 3.6; z = -3.4 + .22 * f.noise(.7, 6, .9) + .5 * f.noise(6, 40); c = np.ones((h, w, 3)) * lin('#a3927c') * (1 + .10 * f.noise(.3, 2.2, .5) + .10 * f.noise(6, 50))[..., None]
    row = 0; y = -r.uniform(10, 50); shift = (0., .47, .18, .63, .34, .79, .12, .55, .27, .7)   # a mason's eye, not a ruler: no joint over a joint, no two rows alike
    broken = [(.12, .27), (.87, .20), (.90, .74), (.17, .82)]
    while y < h / px:
        x = -FULL[0] * shift[row % 10] - r.uniform(5, 14) - 60; row += 1
        while x < w / px:
            L = HALF[0] if r.random() < .045 else FULL[0] + r.uniform(-1.5, 1.5); bw, bh = int(L * px), int(FULL[1] * px); a, b, _ = face(bw, bh, px, int(r.integers(1 << 30)), bw / px, bh / px, .07)
            tint = np.array([1, 1, 1]) * r.uniform(.78, 1.08); t = r.random(); tint = tint * (np.array([1., .80, .62]) if t > .84 else np.array([.86, .88, .92]) if t < .12 else np.array([1, r.uniform(.95, 1.02), r.uniform(.88, 1.02)]))
            hit = [q for q in broken if x < q[0] * w / px < x + L and y < q[1] * h / px < y + FULL[1]]
            if hit:                                                                                     # frost and a careless trolley: a corner gone, or the whole end
                g = Field(bw, bh, px, int(r.integers(1 << 30))); end, up = r.random() < .5, r.random() < .5; u = g.X if end else bw / px - g.X; v = g.Y if up else bh / px - g.Y
                line = (r.uniform(48, 84) - u) if len(broken) % 2 else (r.uniform(52, 70) - u * .62 - v * 1.15); line = line + 3.4 * g.noise(9, 60) + 1.1 * g.noise(2, 9); k = smooth(-.4, 1.2, line)
                deep = 2.2 + 3.2 * smooth(0, 26, line) + .9 * g.noise(3, 20) + .34 * g.noise(.8, 5); a = a - k * deep.clip(.8, 9); b = b * (1 - k)[..., None] + (lin('#c9a578') * (1 + .10 * g.noise(1, 7) + .10 * g.noise(8, 40))[..., None]) * k[..., None]; broken.remove(hit[0])
            tilt = r.normal(0, .0035), r.normal(0, .006); yy, xx = np.mgrid[0:bh, 0:bw] / px; a = a + r.normal(0, .55) + tilt[0] * (xx - L / 2) + tilt[1] * (yy - 33); i0, j0 = int((y + r.normal(0, .5)) * px), int((x + r.normal(0, .5)) * px)
            i1, j1 = max(0, i0), max(0, j0); i2, j2 = min(h, i0 + bh), min(w, j0 + bw)
            if i2 > i1 and j2 > j1:
                A = a[i1 - i0:i2 - i0, j1 - j0:j2 - j0]; Z = z[i1:i2, j1:j2]; m = A > Z; z[i1:i2, j1:j2] = np.where(m, A, Z); c[i1:i2, j1:j2] = np.where(m[..., None], b[i1 - i0:i2 - i0, j1 - j0:j2 - j0] * tint, c[i1:i2, j1:j2])
            x += L + J
        y += FULL[1] + J
    return z, c


if 'wall' in WHAT:
    w, h, px = 1920, 1200, 1.6; z, c = wall(w, h, px, 7); v = lit(z, c, px, reach=26, expose=.62); save(OUT + '/wall.webp', v, 72); save(OUT + '/wall-s.webp', half(v), 72)
if 'plug' in WHAT:
    w, h = 1080, 560; px = 1080 / 230; z, c, _ = face(w, h, px, 71, 230., h / px); f = Field(w, h, px, 5)
    # "10" pressed in with wooden blocks while the clay was soft: slab letters like the ones on the page
    def slab(q, x0, x1, y0, y1): return np.maximum(np.maximum(x0 - q[0], q[0] - x1), np.maximum(y0 - q[1], q[1] - y1))
    X, Y = f.X - 115, f.Y - h / px / 2; q = (X, Y); one = np.minimum(np.minimum(slab(q, -25, -14, -20, 20), slab(q, -32, -7, 14.5, 20)), slab(q, -32, -20, -20, -14.5)); ox, oy = X - 15, Y; ring = np.maximum(np.hypot(ox / 17.5, oy / 20.5) - 1, 1 - np.hypot(ox / 6.8, oy / 14.)) * 12; d = np.minimum(one, ring) + .13 * f.noise(1.5, 10)
    z -= 2.6 * smooth(.5, -1.1, d) - .35 * np.exp(-((d - 1.2) / .9) ** 2); c *= (1 - .22 * smooth(0, -2, d))[..., None]; save(OUT + '/brick.webp', lit(z, c, px, expose=.8), 80)
