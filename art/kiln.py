"""A front-loading gas kiln, brick by brick: chamber, sprung arch, door on a hinge, three shelves for 42 pots,
burner ports, a spy hole and pyrometric cones 9, 10, 11 that bend (shape key `bend`).
Metres, Z up. blender -b -P kiln.py -- [look] [hot] [export]"""
import bpy, math, os, random, sys, time
from mathutils import Vector, Matrix, Euler, noise
HERE = os.path.dirname(os.path.abspath(__file__)); A = sys.argv[sys.argv.index('--') + 1:]; T0 = time.time(); R = random.Random(10)
C = lambda h: tuple((lambda x: x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5))
BL, BH, BD, J = .230, .114, .064, .003        # brick length, header, thickness, joint
W, D, S = 1.66, .92, 1.16                     # chamber: clear width, depth, spring line
RISE = .30; RA = (W * W / 4 + RISE * RISE) / (2 * RISE); AC = S + RISE - RA; AN = math.asin(W / 2 / RA)
bpy.ops.wm.read_factory_settings(use_empty=True); SC = bpy.context.scene; COL = bpy.context.collection
MATS = {}


def mat(n, col, rough=.85, metal=0.):
    if n in MATS: return MATS[n]
    m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'tone'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[6].default_value = (*C(col), 1); t.links.new(v.outputs[0], x.inputs[7]); t.links.new(x.outputs[2], b.inputs['Base Color']); MATS[n] = m; return m
class Mesh:
    def __init__(s): s.v, s.f, s.c = [], [], []
    def add(s, v, f, c): n = len(s.v); s.v += [tuple(p) for p in v]; s.f += [tuple(n + i for i in q) for q in f]; s.c += [c] * len(v)
    def obj(s, n, m, origin=(0, 0, 0), smooth=False):
        me = bpy.data.meshes.new(n); o_ = Vector(origin); me.from_pydata([tuple(Vector(p) - o_) for p in s.v], [], s.f); a = me.color_attributes.new('tone', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', [q for c in s.c for q in (*c, 1)]); me.materials.append(m); me.update(); me.validate()
        if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        o = bpy.data.objects.new(n, me); o.location = origin; COL.objects.link(o); return o


def tone(spread=.13, soot=0.): k = 1 - R.random() * spread - soot; w = R.uniform(-.03, .03); return (k + w, k, k - w * 1.4)
def block(M, mw, size, bev=.004, taper=0., c=None, wear=.0016):
    """One brick, worn: chamfered, corners a little uneven. taper narrows the bottom for arch bricks."""
    x, y, z = (q / 2 for q in size); V = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                k = 1 - (taper if sz < 0 else 0); chip = bev * (1 + R.random() * .8 + (2.2 if R.random() < .05 else 0)); p = Vector((sx * x * k, sy * y, sz * z)); j = lambda: R.uniform(-wear, wear)
                V += [mw @ (p + Vector((-sx * chip + j(), 0, 0))), mw @ (p + Vector((0, -sy * chip + j(), 0))), mw @ (p + Vector((0, 0, -sz * chip + j())))]
    I = lambda a, b, d, k: ((a * 4 + b * 2 + d) * 3 + k); F = []
    # faces x (uses points pulled along y and z), and so on: octagons made of 8 points
    for s in (0, 1):
        q = [I(s, 0, 0, 1), I(s, 1, 0, 1), I(s, 1, 0, 2), I(s, 1, 1, 2), I(s, 1, 1, 1), I(s, 0, 1, 1), I(s, 0, 1, 2), I(s, 0, 0, 2)]; F.append(q if s else q[::-1])
        q = [I(0, s, 0, 0), I(1, s, 0, 0), I(1, s, 0, 2), I(1, s, 1, 2), I(1, s, 1, 0), I(0, s, 1, 0), I(0, s, 1, 2), I(0, s, 0, 2)]; F.append(q[::-1] if s else q)
        q = [I(0, 0, s, 0), I(1, 0, s, 0), I(1, 0, s, 1), I(1, 1, s, 1), I(1, 1, s, 0), I(0, 1, s, 0), I(0, 1, s, 1), I(0, 0, s, 1)]; F.append(q if s else q[::-1])
    for a in (0, 1):
        for b in (0, 1):
            for d in (0, 1): t = [I(a, b, d, 0), I(a, b, d, 1), I(a, b, d, 2)]; F.append(t if (a + b + d) % 2 else t[::-1])
    M.add(V, F, c or tone())
def bond(M, o, u, n, width, height, soot=lambda p: 0., keep=lambda s, z: True, off=0):
    """Running bond on a wall. o origin, u along, n towards the room."""
    o, u, n = Vector(o), Vector(u), Vector(n); rows = round(height / (BD + J)); h = height / rows
    for r in range(rows):
        s = -(BL + J) * (.5 if (r + off) % 2 else 0)
        while s < width - .002:
            a, b = max(0, s), min(width, s + BL)
            if b - a > .02 and keep((a + b) / 2, (r + .5) * h):
                p = o + u * (a + b) / 2 + Vector((0, 0, (r + .5) * h)) + n * (-BH / 2 + R.uniform(-.0022, .0022)); m = Matrix((u, n, Vector((0, 0, 1)))).transposed().to_4x4(); m.translation = p; block(M, m @ Euler([R.uniform(-.004, .004) for _ in '123']).to_matrix().to_4x4(), (b - a, BH, h - J), c=tone(.13, soot(p)))
            s += BL + J


soot = lambda p: max(0, .30 * (1 - p.z / .5)) * (.4 + .6 * noise.noise(p * 5) ** 2) + .10 * max(0, noise.noise(p * 3.1))
port = [(-W / 2 + .13, .22), (-W / 2 + .13, .70), (W / 2 - .13, .22), (W / 2 - .13, .70)]
B = Mesh(); bond(B, (-W / 2, D, 0), (1, 0, 0), (0, -1, 0), W, S + .003, soot)                                          # back
bond(B, (-W / 2, 0, 0), (0, 1, 0), (1, 0, 0), D, S, soot, off=1); bond(B, (W / 2, 0, 0), (0, 1, 0), (-1, 0, 0), D, S, soot, off=1)      # sides
x_ = -W / 2
for r in range(8):                                                                                                    # tympanum over the back wall
    z = S + r * (BD + J); hw = math.sqrt(max(0, RA * RA - (z + BD * .4 - AC) ** 2))
    if z + BD * .4 < AC + RA and hw > .06:
        n = max(1, round(2 * hw / (BL + J))); w = 2 * (hw + .05) / n
        for i in range(n): m = Matrix.Translation((-hw - .05 + (i + .5) * w, D + BH / 2, z + BD / 2)); block(B, m, (w - J, BH, BD), c=tone(.12))
walls = B.obj('walls', mat('brick', '#d9c3a1'))
B = Mesh(); n = 26; dv = 2 * AN / n                                                                                   # sprung arch: wedge bricks
for r in range(4):
    for i in range(n):
        a = -AN + (i + .5) * dv; ln = D / 4; m = Matrix.Translation((math.sin(a) * (RA + BH / 2), (r + .5) * ln + (0 if i % 2 else 0), AC + math.cos(a) * (RA + BH / 2))) @ Matrix.Rotation(a, 4, 'Y'); w = 2 * (RA + BH) * math.sin(dv / 2) - J; block(B, m, (w, ln - J, BH), taper=1 - RA / (RA + BH), c=tone(.16, .05 * R.random()))
arch = B.obj('arch', mat('brick', ''))
B = Mesh()                                                                                                            # floor with four burner ports, bag walls in front of the flame
for iy in range(8):
    for ix in range(-4, 5):
        x = ix * (BL + J) + (.5 * BL if iy % 2 else 0); y = (iy + .5) * (BH + J); a, b = max(-W / 2, x - BL / 2), min(W / 2, x + BL / 2)
        cut = [(a, b)]
        for px, py in port:
            if abs(y - py) < BH / 2 + .045: cut = [q for c0, c1 in cut for q in ((c0, min(c1, px - .05)), (max(c0, px + .05), c1)) if q[1] - q[0] > .012]
        for c0, c1 in cut: block(B, Matrix.Translation(((c0 + c1) / 2, y, -BD / 2 + R.uniform(-.001, .001))), (c1 - c0, BH, BD), c=tone(.15, .12 * R.random()))
for sx in (-1, 1):
    for k in range(4):
        for r in range(2): block(B, Matrix.Translation((sx * (W / 2 - .235), .10 + k * .238 + (.06 if r else 0), BH / 2 + r * (BH + J))) @ Matrix.Rotation(math.pi / 2, 4, 'Z'), (BL * .92, BD, BH), c=tone(.15, .22 * R.random()))
floor = B.obj('floor', mat('brick', ''))
B = Mesh()                                                                                                            # face of the kiln: jambs and arch ring, slightly proud
for sx in (-1, 1): bond(B, (W / 2 if sx > 0 else -W / 2 - .30, -BH, -.20), (1, 0, 0), (0, -1, 0), .30, S + .20, lambda p: .05)
for i in range(n): a = -AN + (i + .5) * dv; m = Matrix.Translation((math.sin(a) * (RA + BL / 2), -BH / 2, AC + math.cos(a) * (RA + BL / 2))) @ Matrix.Rotation(a, 4, 'Y'); block(B, m, (2 * RA * math.sin(dv / 2) - J, BH, BL), taper=1 - RA / (RA + BL), c=tone(.12, .04))
for r in range(3): bond(B, (-W / 2, -BH, -.20), (1, 0, 0), (0, -1, 0), W, .2, lambda p: .1) if r == 0 else None
ring = RA + BL + .012
bond(B, (-W / 2 - .30, -BH, S), (1, 0, 0), (0, -1, 0), W + .60, .92, lambda p: .05, lambda q, z: math.hypot(q - W / 2 - .30, z + S - AC) > ring + .03 or math.atan2(abs(q - W / 2 - .30), z + S - AC) > AN + .055)
face = B.obj('face', mat('brick', ''))
B = Mesh(); g = BH - .012; fine = lambda c, z: block(B, Matrix.Translation(c), z, bev=.001, c=(1, 1, 1), wear=0)
fine((0, D + g / 2 + .008, (S + RISE) / 2), (W + .3, g - .02, S + RISE + .24)); [fine((sx * (W / 2 + g / 2 + .008), D / 2, S / 2), (g - .02, D + .1, S + .02)) for sx in (-1, 1)]
V, F = [], []; K = 40
for r_, y_ in ((RA + .012, -.02), (RA + .012, D + .05), (RA + BH + .02, D + .05), (RA + BH + .02, -.02)): V += [(math.sin(-AN * 1.06 + 2.12 * AN * k / K) * r_, y_, AC + math.cos(-AN * 1.06 + 2.12 * AN * k / K) * r_) for k in range(K + 1)]
for j in range(4): F += [((j) * (K + 1) + k, (j) * (K + 1) + k + 1, ((j + 1) % 4) * (K + 1) + k + 1, ((j + 1) % 4) * (K + 1) + k) for k in range(K)]
B.add(V, F, (1, 1, 1)); V, F = [], []
for r_, y_ in ((RA + .012, -BH + .016), (ring + .005, -BH + .016)): V += [(math.sin(-AN + 2 * AN * k / K) * r_, y_, AC + math.cos(-AN + 2 * AN * k / K) * r_) for k in range(K + 1)]
F = [(k, k + 1, K + 2 + k, K + 1 + k) for k in range(K)]; B.add(V, F, (1, 1, 1)); top = S + .92; V = [(math.sin(-AN + 2 * AN * k / K) * (ring - .02), -BH + .018, AC + math.cos(-AN + 2 * AN * k / K) * (ring - .02)) for k in range(K + 1)]; V += [(x if 0 < k < K else math.copysign(W / 2 + .29, x), -BH + .018, top) for k, (x, _, _) in enumerate(V)]
B.add(V, [(k, k + 1, K + 2 + k, K + 1 + k) for k in range(K)], (1, 1, 1)); [fine((sx * (W / 2 + .15), -BH / 2 + .004, S / 2 - .1), (.29, BH - .014, S + .19)) for sx in (-1, 1)]
[fine((sx * (W / 2 + .19), -BH / 2 + .004, S + .22), (.21, BH - .014, .46)) for sx in (-1, 1)]; fine((0, D / 2, -.20), (W + .3, D + .1, .02)); fine((0, -BH / 2 + .004, -.1), (W, BH - .014, .19))
n_ = 9
for ix in range(n_):                                                      # bedding under the floor bricks, open only at the ports
    for iy in range(12):
        x, y = -W / 2 + (ix + .5) * W / n_, (iy + .5) * D / 12
        if not any(abs(x - px) < W / n_ / 2 + .05 and abs(y - py) < D / 24 + .045 for px, py in port): fine((x, y, -BD - .004), (W / n_ + .002, D / 12 + .002, .02))
B.obj('mortar', mat('mortar', '#8d7c66'))


def tube(M, P, r, c=(1, 1, 1), seg=8):
    P = [Vector(p) for p in P]; V, F = [], []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(0, i - 1)]).normalized(); a = t.orthogonal().normalized(); b = t.cross(a); V += [p + (a * math.cos(q * 6.283 / seg) + b * math.sin(q * 6.283 / seg)) * r for q in range(seg)]
    for i in range(len(P) - 1): F += [(i * seg + q, i * seg + (q + 1) % seg, (i + 1) * seg + (q + 1) % seg, (i + 1) * seg + q) for q in range(seg)]
    M.add(V, F, c)
# burner tips under the ports
B = Mesh()
for x, y in port:
    V, F = [], []; pr = [(.030, -.12), (.044, -.12), (.044, -.05), (.038, -.045), (.030, -.05), (.026, -.12)]
    for r, z in pr: V += [(x + r * math.cos(q * 6.283 / 28), y + r * math.sin(q * 6.283 / 28), z) for q in range(28)]
    for i in range(len(pr) - 1): F += [(i * 28 + q, i * 28 + (q + 1) % 28, (i + 1) * 28 + (q + 1) % 28, (i + 1) * 28 + q) for q in range(28)]
    B.add(V, F, tone(.1))
B.obj('burners', mat('steel', '#4a4745', .45, 1.), smooth=False)
# door: brick slab in a steel frame, spy hole at eye height, hinge on the left edge
DW, DH = W + .10, S + RISE + .04; HX = -W / 2 - .05; hole = (DW * .5, 1.02); B = Mesh(); yd = -BH - .014
inarch = lambda s, z: z < S + .02 or abs(s - DW / 2) < math.sqrt(max(0, (RA + .03) ** 2 - (z - AC) ** 2))
bond(B, (HX, yd, 0), (1, 0, 0), (0, 1, 0), DW, DH, lambda p: .06 + .14 * max(0, noise.noise(p * 4)), lambda s, z: inarch(s, z) and not (abs(s - hole[0]) < .10 and abs(z - hole[1]) < .035))
for sx in (-1, 1): block(B, Matrix.Translation((HX + hole[0] + sx * .078, yd - BH / 2, hole[1])), (.075, BH, BD), c=tone(.1))
org = (HX, yd - .06, 0); door = B.obj('door', mat('brick', ''), org)
B = Mesh(); fr = [(HX, yd - .07, 0), (HX, yd - .07, S)] + [(math.sin(a) * (RA + .04), yd - .07, AC + math.cos(a) * (RA + .04)) for a in [-AN + 2 * AN * k / 16 for k in range(17)]] + [(HX + DW, yd - .07, S), (HX + DW, yd - .07, 0), (HX, yd - .07, 0)]; tube(B, fr, .022, tone(.1))
for z in (.32, .82): tube(B, [(HX, yd - .13, z), (HX + DW, yd - .13, z)], .018, tone(.1))
for z in (.22, .98): tube(B, [(HX, yd - .06, z - .07), (HX, yd - .06, z + .07)], .032, tone(.1))
tube(B, [(HX + DW - .1, yd - .13, .5), (HX + DW - .1, yd - .20, .5), (HX + DW - .1, yd - .20, .72), (HX + DW - .1, yd - .13, .72)], .012, tone(.1)); B.obj('door_frame', mat('steel', ''), org).parent = door; bpy.data.objects['door_frame'].location = (0, 0, 0)
B = Mesh(); block(B, Matrix.Translation((HX + hole[0], yd - BH / 2 - .02, hole[1])), (.066, BH + .03, .052), bev=.006, taper=.0, c=tone(.05)); o = B.obj('plug', mat('brick', ''), org); o.parent = door; o.location = (0, 0, 0)
# shelves: silicon carbide, washed white with drips; props of the same clay
SW, SD, GAP, Z0 = 1.10, .60, .40, .13; props = []
for k in range(3):
    B = Mesh(); z = Z0 + k * GAP
    for h in range(2): m = Matrix.Translation(((h - .5) * (SW / 2 + .001) , D / 2, z - .009)); block(B, m, (SW / 2 - .003, SD, .018), bev=.003, c=tone(.08))
    B.obj('shelf_%d' % k, mat('shelf', '#b7aa98', .8))
B = Mesh()
for k in range(3):
    z0, z1 = (0 if k == 0 else Z0 + (k - 1) * GAP), Z0 + k * GAP - .018
    for x, y in ((-SW / 2 + .03, -SD / 2 + .03), (SW / 2 - .03, -SD / 2 + .03), (-SW / 2 + .03, SD / 2 - .03), (SW / 2 - .03, SD / 2 - .03), (0, SD / 2 - .02), (0, -SD / 2 + .02)): block(B, Matrix.Translation((x, D / 2 + y, (z0 + z1) / 2)) @ Matrix.Rotation(R.uniform(-.1, .1), 4, 'Z'), (.042, .042, z1 - z0), bev=.005, c=tone(.12))
B.obj('props', mat('prop', '#c9b79a'))
# cones 9, 10, 11 in a clay pad: slim tetrahedral pyramids, 8 degrees from upright; the key bends the tip to the pad
B = Mesh(); V, F = [], []; seg = 20
for i, (rx, ry, z) in enumerate(((.062, .021, 0), (.062, .022, .008), (.057, .018, .0135), (0, 0, .0145))): V += [(rx * math.copysign(abs(math.cos(q * 6.283 / seg)) ** .55, math.cos(q * 6.283 / seg)) + .001 * noise.noise(Vector((q, i, 1)) * .7), ry * math.sin(q * 6.283 / seg) + .001 * noise.noise(Vector((q, i, 5)) * .7), z) for q in range(seg)]
for i in range(3): F += [(i * seg + q, i * seg + (q + 1) % seg, (i + 1) * seg + (q + 1) % seg, (i + 1) * seg + q) for q in range(seg)]
CP = (.30, D / 2 - SD / 2 + .05, Z0 + GAP); B.add([Vector(p) + Vector(CP) for p in V], F, (1, 1, 1)); B.obj('cone_pad', mat('pad', '#b99f7e'), CP, True)
for ci, nm in enumerate((9, 10, 11)):
    N = 26; H = .064; V, K, F = [], [], []; th0 = math.radians(8)
    for i in range(N + 1):
        t = i / N; r = .0085 * (1 - t) + .0018; s = t * H; tri = [(math.cos(math.radians(a)) * q, math.sin(math.radians(a)) * q) for a in [c + d for c in (60, 180, 300) for d in (-60, -11, 0, 11)] for q in [r * min(.70 / math.cos(math.radians((a + 60) % 120 - 60)), 1.24)]]   # pressed in a mould: three flat faces, narrow edges
        V += [(x + math.sin(th0) * s, y, math.cos(th0) * s) for x, y in tri]
        px = pz = 0; ph = th0
        for j in range(i): u = (j + .5) / N; ph = th0 + math.radians(162) * min(1, max(0, (u - .10) / .62)) ** 1.25; px += math.sin(ph) * H / N; pz += math.cos(ph) * H / N
        K += [(px + x * math.cos(ph), y, pz - x * math.sin(ph)) for x, y in tri]
    for i in range(N): F += [(i * 12 + q, i * 12 + (q + 1) % 12, (i + 1) * 12 + (q + 1) % 12, (i + 1) * 12 + q) for q in range(12)]
    F.append(tuple(N * 12 + q for q in range(12))); lo = min(p[2] for p in K[-13:]); B = Mesh(); B.add(V, F, (1, 1, 1)); o = B.obj('cone_%d' % nm, mat('cone', '#e6dcc6'), (0, 0, 0), True); o.location = (CP[0] - .040 + ci * .034, CP[1], CP[2] + .012); o.shape_key_add(name='Basis'); k = o.shape_key_add(name='bend'); k.value = 0; [setattr(k.data[i], 'co', p) for i, p in enumerate(K)]
places = [((c - 3) * .152, D / 2 + (.14 if b else -.14), Z0 + s * GAP) for s in range(3) for b in (0, 1) for c in range(7)]
for i, p in enumerate(places): e = bpy.data.objects.new('place_%02d' % i, None); e.location = p; e.empty_display_size = .02; COL.objects.link(e)
print('tris', sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons))

W_ = bpy.data.worlds.new('w'); SC.world = W_; W_.use_nodes = True; bg = W_.node_tree.nodes['Background']
P = bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type = 'METAL'; P.get_devices()
for d in P.devices: d.use = d.type == 'METAL'
SC.render.engine = 'CYCLES'; SC.cycles.device = 'GPU'; SC.cycles.use_denoising = True; SC.view_settings.view_transform = 'AgX'; SC.render.image_settings.file_format = 'JPEG'
if 'export' in A:
    big = [bpy.data.objects[n] for n in ('walls', 'arch', 'floor', 'face')]; W_.light_settings.distance = .35; SC.cycles.samples = 64; door.location.z += 6
    for name, os_ in (('chamber', big), ('door', [door])):
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=.0008); bpy.ops.object.mode_set(mode='OBJECT')
        im = bpy.data.images.new(name, 2048 if name == 'chamber' else 1024, 2048 if name == 'chamber' else 1024); im.colorspace_settings.name = 'Non-Color'; t = MATS['brick'].node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; MATS['brick'].node_tree.nodes.active = t; bpy.ops.object.bake(type='AO', margin=4); im.filepath_raw = HERE + '/%s-ao.png' % name; im.file_format = 'PNG'; im.save(); MATS['brick'].node_tree.nodes.remove(t)
    door.location.z -= 6; bpy.ops.export_scene.gltf(filepath=HERE + '/kiln.glb', export_morph=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True); print('GLB', os.path.getsize(HERE + '/kiln.glb') // 1024, 'kB')


def lathe(k, p, h, col, rough):
    pr = {'bowl': [(.0, .004), (.030, .004), (.030, 0), (.036, 0), (.055, .02), (.068, .055), (.0665, .057), (.052, .024), (0, .01)], 'bottle': [(0, .003), (.036, .003), (.036, 0), (.042, 0), (.060, .05), (.058, .11), (.030, .16), (.017, .19), (.022, .215), (.019, .215), (.013, .19), (0, .16)], 'cup': [(0, .003), (.026, .003), (.026, 0), (.031, 0), (.043, .03), (.042, .088), (.040, .09), (.038, .03), (0, .01)], 'vase': [(0, .004), (.032, .004), (.032, 0), (.037, 0), (.048, .06), (.040, .16), (.056, .235), (.053, .237), (.036, .16), (0, .05)]}[k]
    c = bpy.data.curves.new('p', 'CURVE'); V, F = [], []; seg = 64; B = Mesh(); fine = []
    for a, b in zip(pr, pr[1:]): fine += [(a[0] + (b[0] - a[0]) * q / 6, a[1] + (b[1] - a[1]) * q / 6) for q in range(6)]
    fine.append(pr[-1])
    for _ in range(2): fine = [fine[0]] + [tuple((fine[i - 1][j] + 2 * fine[i][j] + fine[i + 1][j]) / 4 for j in (0, 1)) for i in range(1, len(fine) - 1)] + [fine[-1]]
    for r, z in fine: r2 = r * (1 + .008 * math.sin(z * 900)); V += [(p[0] + r2 * h * math.cos(q * 6.283 / seg), p[1] + r2 * h * math.sin(q * 6.283 / seg), p[2] + z * h) for q in range(seg)]
    for i in range(len(fine) - 1): F += [(i * seg + q, i * seg + (q + 1) % seg, (i + 1) * seg + (q + 1) % seg, (i + 1) * seg + q) for q in range(seg)]
    B.add(V, F, (1, 1, 1)); return B.obj('pot', mat('g' + col, col, rough), smooth=True)
def light(loc, to, size, e, col): l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = e; l.color = C(col); o = bpy.data.objects.new('a', l); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); COL.objects.link(o); return o
if 'look' in A or 'hot' in A:
    for i, p in enumerate(places): lathe(('bowl', 'bottle', 'cup', 'vase')[(i * 5 + i // 7) % 4], p, R.uniform(.92, 1.08), R.choice(('#8fae98', '#2a1814', '#a08a56', '#e6d8c4', '#6b2413')), R.choice((.12, .2, .4)))
    door.rotation_euler = (0, 0, math.radians(-112)); c = bpy.data.cameras.new('c'); c.lens = 36; co = bpy.data.objects.new('c', c); COL.objects.link(co); SC.camera = co; co.location = (.32, -2.6, 1.02); co.rotation_euler = (Vector((0, .4, .70)) - co.location).to_track_quat('-Z', 'Y').to_euler(); SC.render.resolution_x, SC.render.resolution_y = 1200, 900; SC.cycles.samples = 64
    if 'look' in A: bg.inputs[0].default_value = (.75, .85, 1, 1); bg.inputs[1].default_value = .25; L = light((1.6, -2.6, 2.4), (0, .3, .6), 1.4, 130, '#fff1dc'); SC.render.filepath = HERE + '/look.jpg'; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(L)
    if 'hot' in A:
        # everything in the chamber radiates; hollows are brightest, edges and shelf rims a shade darker
        bg.inputs[1].default_value = .004
        for n, m in MATS.items():
            if n == 'steel': continue
            b = m.node_tree.nodes['Principled BSDF']; g = m.node_tree.nodes.new('ShaderNodeNewGeometry'); s = m.node_tree.nodes.new('ShaderNodeSeparateXYZ'); m.node_tree.links.new(g.outputs[0], s.inputs[0]); r = m.node_tree.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = -.12; r.inputs[2].default_value = .25; r.inputs[3].default_value = 0; r.inputs[4].default_value = {'brick': .62, 'mortar': .8, 'shelf': .42, 'prop': .42}.get(n, .85); m.node_tree.links.new(s.outputs[1], r.inputs[0]); m.node_tree.links.new(r.outputs[0], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = (1, .21, .022, 1)
        for n, v in ((9, 1), (10, .62), (11, .08)): bpy.data.objects['cone_%d' % n].data.shape_keys.key_blocks['bend'].value = v
        SC.view_settings.exposure = 0; SC.view_settings.look = 'AgX - High Contrast'; SC.render.filepath = HERE + '/look-hot.jpg'; bpy.ops.render.render(write_still=True)
        co.location = (CP[0] + .02, CP[1] - .36, CP[2] + .06); co.rotation_euler = (Vector((CP[0], CP[1], CP[2] + .03)) - co.location).to_track_quat('-Z', 'Y').to_euler(); c.lens = 60; c.clip_start = .01; SC.render.resolution_x, SC.render.resolution_y = 900, 600; SC.render.filepath = HERE + '/look-cones.jpg'; bpy.ops.render.render(write_still=True)
print('DONE', round(time.time() - T0, 1))
