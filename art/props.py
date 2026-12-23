"""Things seen from a hand's distance: the kiln door around the spyhole, the brick that closes it,
the throwing sponge and the needle. Photographed flat for the menu and the language switch.
Metres. blender -b -P props.py -- out_dir [draft] [wall|brick|sponge|needle ...]"""
import bpy, math, os, random, sys
from mathutils import Vector, noise
A = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.abspath(A[0]); DRAFT = 'draft' in A; ONLY = [a for a in A[1:] if a != 'draft'] or ['wall', 'brick', 'sponge', 'needle']
C = lambda h: (*(tuple((lambda x: x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5))), 1)
BL, BH, J = .230, .076, .004


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    s.cycles.device = 'GPU'; s.cycles.samples = 24 if DRAFT else 64; s.cycles.use_denoising = True; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .70, .72, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .28; return s
def sun(rot, power, col=(1, .95, .88), soft=1.5):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = power; l.angle = math.radians(soft); l.color = col; o = bpy.data.objects.new('sun', l); o.rotation_euler = [math.radians(a) for a in rot]; bpy.context.collection.objects.link(o)
def shoot(s, name, w, h, width, clear=True, z=2.):
    """Straight down the Z axis, like a copy stand."""
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(width, width * h / w); o = bpy.data.objects.new('c', c); o.location = (0, 0, z); bpy.context.collection.objects.link(o); s.camera = o
    s.render.film_transparent = clear; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA' if clear else 'RGB'; k = .4 if DRAFT else 1
    s.render.resolution_x, s.render.resolution_y = int(w * k), int(h * k); s.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)


def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.displacement_method = 'BOTH'; t = m.node_tree; n = t.nodes; L = t.links.new; return m, n, L, n['Principled BSDF'], n['Material Output']
def firebrick(name='brick', out_=None):
    """Dense firebrick: pale and dry, close grain, burnt-out pores, specks of iron, toasted towards the joints.
    Vertex colour `wear`: red near an edge, green where a corner has broken off and fresh clay shows."""
    m, n, L, b, out = nodes(name); co = n.new('ShaderNodeNewGeometry'); info = n.new('ShaderNodeObjectInfo'); w = n.new('ShaderNodeVertexColor'); w.layer_name = 'wear'; sw = n.new('ShaderNodeSeparateColor'); L(w.outputs[0], sw.inputs[0])
    def tex(kind, scale, detail=4., stretch=None):
        x = n.new(kind); x.inputs['Scale'].default_value = scale
        if 'Detail' in x.inputs: x.inputs['Detail'].default_value = detail
        add = n.new('ShaderNodeVectorMath'); add.operation = 'MULTIPLY_ADD'; L(co.outputs['Position'], add.inputs[0]); add.inputs[1].default_value = stretch or (1, 1, 1); sc = n.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; sc.inputs[0].default_value = (3.1, 7.7, 1.3); L(info.outputs['Random'], sc.inputs['Scale']); L(sc.outputs[0], add.inputs[2]); L(add.outputs[0], x.inputs['Vector']); return x
    def ramp(src, *stops):
        r = n.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for i, (at, c) in enumerate(stops): e[i].position = at; e[i].color = c if isinstance(c, tuple) else (c, c, c, 1)
        L(src, r.inputs[0]); return r.outputs[0]
    def mix(kind, fac, a, z):
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = kind
        for k, v in ((0, fac), (6, a), (7, z)):
            if isinstance(v, (int, float, tuple)): x.inputs[k].default_value = v
            else: L(v, x.inputs[k])
        return x.outputs[2]
    def op(kind, a, z):
        x = n.new('ShaderNodeMath'); x.operation = kind
        for k, v in enumerate((a, z)):
            if isinstance(v, (int, float)): x.inputs[k].default_value = v
            else: L(v, x.inputs[k])
        return x.outputs[0]
    grain = tex('ShaderNodeTexNoise', 900, 2).outputs['Fac']; sand = tex('ShaderNodeTexNoise', 260, 5).outputs['Fac']; cloud = tex('ShaderNodeTexNoise', 11, 3).outputs['Fac']; dirt = tex('ShaderNodeTexNoise', 5, 8).outputs['Fac']
    v1 = tex('ShaderNodeTexVoronoi', 420); v2 = tex('ShaderNodeTexVoronoi', 130); cut = tex('ShaderNodeTexNoise', 1, 3, (40, 900, 40)).outputs['Fac']
    pick = lambda v, lo: (lambda q: (L(v.outputs['Color'], q.inputs[0]), ramp(q.outputs[0], (lo, 0.), (lo + .02, 1.)))[1])(n.new('ShaderNodeSeparateColor'))
    small = op('MULTIPLY', ramp(v1.outputs['Distance'], (.16, 1.), (.34, 0.)), pick(v1, .55)); large = op('MULTIPLY', ramp(v2.outputs['Distance'], (.10, 1.), (.26, 0.)), pick(v2, .80))
    iron = op('MULTIPLY', ramp(v2.outputs['Distance'], (.05, 1.), (.15, 0.)), op('SUBTRACT', 1., pick(v2, .085)))
    each = ramp(info.outputs['Random'], (0., C('#c9b18a')), (.22, C('#d6c3a0')), (.42, C('#c2a27a')), (.6, C('#ccb795')), (.78, C('#b99a78')), (1., C('#cfb48f')))
    col = mix('MULTIPLY', 1., each, ramp(sand, (.3, (.88, .86, .84, 1)), (.7, (1.05, 1.05, 1.05, 1))))
    col = mix('MULTIPLY', op('MULTIPLY', sw.outputs[0], .75), col, (.78, .60, .44, 1)); col = mix('MULTIPLY', ramp(cloud, (.52, 0.), (.74, .5)), col, (.86, .70, .55, 1))
    col = mix('MULTIPLY', ramp(dirt, (.50, 0.), (.72, .55)), col, (.52, .47, .43, 1)); col = mix('MIX', op('MULTIPLY', sw.outputs[1], .8), col, C('#dccbab'))
    col = mix('MULTIPLY', op('MULTIPLY', op('MAXIMUM', small, large), .8), col, (.42, .34, .27, 1)); col = mix('MIX', op('MULTIPLY', iron, .85), col, C('#3b2417')); L(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .95; b.inputs['Specular IOR Level'].default_value = .2
    h = op('ADD', op('MULTIPLY', op('MAXIMUM', small, large), -1.), op('ADD', op('MULTIPLY', sand, .7), op('ADD', op('MULTIPLY', grain, .22), op('MULTIPLY', cut, .34))))
    if out_:                                                                   # what the real-time kiln needs: plain colour, or plain height
        e = n.new('ShaderNodeEmission'); L(col if out_ == 'colour' else ramp(op('ADD', h, .35), (0., 0.), (1., 1.)), e.inputs[0]); L(e.outputs[0], out.inputs['Surface']); return m
    d = n.new('ShaderNodeBump'); d.inputs['Distance'].default_value = .0008; d.inputs['Strength'].default_value = 1.; L(h, d.inputs['Height']); L(d.outputs[0], b.inputs['Normal']); return m


def slab(name, x, y, w, h, mat, seed, depth=.114, z=0.):
    """A brick face up, its edges worn away unevenly and here and there a corner gone."""
    R = random.Random(seed); nx, ny = max(8, int(w / .0022)), max(8, int(h / .0022)); V, F, K = [], [], []; chips = [(R.choice((-1, 1)) * w / 2, R.uniform(-1, 1) * h / 2, R.uniform(.004, .013)) for _ in range(3)] + [(R.uniform(-1, 1) * w / 2, R.choice((-1, 1)) * h / 2, R.uniform(.003, .011)) for _ in range(4)]
    tilt = (R.uniform(-.006, .006), R.uniform(-.012, .012)); up = R.uniform(-.0022, .0022)
    for j in range(ny + 1):
        for i in range(nx + 1):
            px, py = (i / nx - .5) * w, (j / ny - .5) * h; edge = min(w / 2 - abs(px), h / 2 - abs(py)); q = Vector((px + x, py + y, seed * .37)); r = .0034 + .0022 * noise.noise(q * 60); k = max(0, 1 - edge / r); drop = r * k * k; gone = 0
            for cx, cy, cr in chips:
                dist = math.hypot(px - cx, py - cy) + .003 * noise.noise(q * 170); q_ = max(0, 1 - dist / cr) ** .7 if dist < cr else 0; drop += q_ * cr * .55; gone = max(gone, min(1, q_ * 1.6))
            K.append((max(0, 1 - edge / .012) ** 1.6, gone, 0, 1)); V.append((px, py, up + px * tilt[0] + py * tilt[1] - drop + .0009 * noise.noise(q * 22)))
    row = nx + 1
    for j in range(ny):
        for i in range(nx): a = j * row + i; F.append((a, a + 1, a + row + 1, a + row))
    ring = [i for i in range(row)] + [j * row + nx for j in range(1, ny + 1)] + [ny * row + i for i in range(nx - 1, -1, -1)] + [j * row for j in range(ny - 1, 0, -1)]; base = len(V); V += [(V[i][0], V[i][1], -depth) for i in ring]; K += [(1, 0, 0, 1)] * len(ring); m_ = len(ring)
    for i in range(m_): F.append((ring[(i + 1) % m_], ring[i], base + i, base + (i + 1) % m_))
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); at = me.color_attributes.new('wear', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', [q for c in K for q in c]); me.materials.append(mat); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new(name, me); o.location = (x, y, z); bpy.context.collection.objects.link(o); return o


def wall():
    s = fresh(); m = firebrick(); W, H = 1.62, 1.02; row = BH + J; n = 0; r0 = -int(H / 2 / row) - 1
    for r in range(r0, -r0 + 1):
        x = -W / 2 - BL + (BL + J) / 2 * (r % 2)
        while x < W / 2 + BL: slab(f'b{n}', x, r * row, BL, BH, m, n + 11, .03); n += 1; x += BL + J
    # laid in a thin, grey, crumbly mortar that never quite fills the joint
    g, nn, L, bb, _ = nodes('clay'); bb.inputs['Base Color'].default_value = C('#8d8069'); bb.inputs['Roughness'].default_value = 1; k = 420; V = [((i / k - .5) * 1.8, (j / k - .5) * 1.2, -.0052 + .0016 * noise.noise(Vector((i * .9, j * .6, 3))) + .0022 * noise.noise(Vector((i * .06, j * .05, 9)))) for j in range(k + 1) for i in range(k + 1)]
    me = bpy.data.meshes.new('bed'); me.from_pydata(V, [], [(j * (k + 1) + i, j * (k + 1) + i + 1, (j + 1) * (k + 1) + i + 1, (j + 1) * (k + 1) + i) for j in range(k) for i in range(k)]); me.materials.append(g); bpy.context.collection.objects.link(bpy.data.objects.new('bed', me))
    s.world.node_tree.nodes['Background'].inputs[1].default_value = .42; sun((60, 0, 38), 4.6); shoot(s, 'wall', 1920, 1200, W, clear=False)
def brick():
    s = fresh(); o = slab('plug', 0, 0, BL, BH, firebrick(), 5)
    f = bpy.data.curves.new('ten', 'FONT'); f.body = '10'; f.size = .05; f.extrude = .004; f.align_x = 'CENTER'; f.align_y = 'CENTER'; f.offset = 0
    t = bpy.data.objects.new('ten', f); t.location = (0, 0, .0005); bpy.context.collection.objects.link(t); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(t); t = bpy.data.objects.new('ten', me); t.location = (0, 0, .001); bpy.context.collection.objects.link(t); t.hide_render = True
    b = o.modifiers.new('stamp', 'BOOLEAN'); b.operation = 'DIFFERENCE'; b.object = t; b.solver = 'EXACT'
    s.world.node_tree.nodes['Background'].inputs[1].default_value = .42; sun((58, 0, 38), 4.6); shoot(s, 'brick', 720, 250, BL * 1.04)
def sponge():
    s = fresh(); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=9 if not DRAFT else 7, radius=1); o = bpy.context.object; me = o.data; P = Vector((3.1, 1.7, 9.2)); deep = []
    for v in me.vertices:
        d = v.co.normalized(); k = 1 + .13 * noise.noise(d * 1.6 + P) + .06 * noise.noise(d * 4.2); sharp = (abs(d.x) ** 2.7 + abs(d.y) ** 2.7 + abs(d.z) ** 2.7) ** (-1 / 2.7); q = d * sharp; p = Vector((q.x * .075, q.y * .047, q.z * .032)) * k
        def pores(scale, lo, hi):
            a = noise.voronoi(p * scale + P)[0]; return max(0, 1 - a[0] / (lo + hi * abs(noise.noise(p * scale * .35))))
        depth = .0105 * pores(62, .22, .34) ** .75 + .0058 * pores(150, .30, .30) ** .8 + .0022 * pores(380, .35, .2)
        deep += [min(1, depth / .0085)] * 3 + [1]; v.co = p - d * depth + d * .0012 * noise.noise(p * 420)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); m, n, L, b, _ = nodes('sponge'); me.materials.append(m); at = me.color_attributes.new('deep', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', deep); vc = n.new('ShaderNodeVertexColor'); vc.layer_name = 'deep'; g = n.new('ShaderNodeNewGeometry'); r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .0; r.color_ramp.elements[1].position = .62; r.color_ramp.elements[0].color = C('#dcb163'); r.color_ramp.elements[1].color = C('#3d220c'); L(vc.outputs[0], r.inputs[0])
    x = n.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = 26; L(g.outputs['Position'], x.inputs['Vector']); mud = n.new('ShaderNodeMix'); mud.data_type = 'RGBA'; k = n.new('ShaderNodeValToRGB'); k.color_ramp.elements[0].position = .56; k.color_ramp.elements[1].position = .74; k.color_ramp.elements[1].color = (.7, .7, .7, 1); L(x.outputs['Fac'], k.inputs[0]); L(k.outputs[0], mud.inputs[0]); L(r.outputs[0], mud.inputs[6]); mud.inputs[7].default_value = C('#85705a'); L(mud.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .62; b.inputs['Subsurface Weight'].default_value = .25; b.inputs['Subsurface Radius'].default_value = (.006, .003, .001); b.inputs['Subsurface Scale'].default_value = 1.
    o.rotation_euler = (0, 0, math.radians(-14)); sun((46, 0, 38), 3.6); shoot(s, 'sponge', 640, 460, .172)
def needle():
    s = fresh()
    def lathe(name, prof, mat, seg=64):
        V, F = [], []
        if len(prof) > 7:                                                      # turned by hand: one flowing line
            q = lambda i: prof[max(0, min(len(prof) - 1, i))]
            prof = [tuple(.5 * (2 * q(i)[k] + (q(i + 1)[k] - q(i - 1)[k]) * t + (2 * q(i - 1)[k] - 5 * q(i)[k] + 4 * q(i + 1)[k] - q(i + 2)[k]) * t * t + (3 * q(i)[k] - q(i - 1)[k] - 3 * q(i + 1)[k] + q(i + 2)[k]) * t ** 3) for k in (0, 1)) for i in range(len(prof) - 1) for t in (0, .125, .25, .375, .5, .625, .75, .875)] + [prof[-1]]
        for x, r in prof:
            for i in range(seg): a = i / seg * math.tau; V.append((x, r * math.cos(a), r * math.sin(a)))
        for j in range(len(prof) - 1):
            for i in range(seg): a, z = j * seg + i, j * seg + (i + 1) % seg; F.append((a, z, z + seg, a + seg))
        me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.materials.append(mat); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    wood, n, L, b, _ = nodes('box'); g = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (9, 260, 260); w = n.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value = 1; w.inputs['Detail'].default_value = 8; r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .33; r.color_ramp.elements[1].position = .68; r.color_ramp.elements[0].color = C('#7a4a20'); r.color_ramp.elements[1].color = C('#c99656'); L(g.outputs['Object'], mp.inputs[0]); L(mp.outputs[0], w.inputs['Vector']); L(w.outputs['Fac'], r.inputs[0]); L(r.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .42
    brass, _, _, b, _ = nodes('brass'); b.inputs['Base Color'].default_value = C('#c9a04a'); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = .3
    steel, _, _, b, _ = nodes('steel'); b.inputs['Base Color'].default_value = C('#b9b9b9'); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = .24
    lathe('handle', [(.150, .0001), (.1495, .0024), (.147, .0042), (.138, .0056), (.115, .0062), (.085, .0053), (.062, .0044), (.050, .0043)], wood); lathe('ferrule', [(.0505, .0043), (.050, .0047), (.047, .0047), (.0465, .0044), (.0385, .0040), (.038, .0043), (.035, .0041), (.0335, .0018), (.0335, .0001)], brass); lathe('pin', [(.034, .00085), (.012, .00080), (.004, .00045), (0, .00004)], steel, 24)
    for o in list(bpy.context.collection.objects): o.location.x -= .075
    sun((46, 0, 38), 3.2); sun((30, 0, 200), .8, (.8, .9, 1), 20); shoot(s, 'needle', 900, 90, .156)
def skin():
    """Colour and height of 0.36 m of brick, flat, for the bricks drawn in real time."""
    for kind in ('colour', 'height'):
        s = fresh(); s.view_settings.view_transform = 'Standard' if kind == 'colour' else 'Raw'; s.view_settings.look = 'None'; s.cycles.samples = 16
        bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.object; at = o.data.color_attributes.new('wear', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', [0, 0, 0, 1] * 4); o.data.materials.append(firebrick('b', kind)); shoot(s, 'skin-' + kind, 1024, 1024, .36, clear=False)


for k in ONLY: globals()[k]()
