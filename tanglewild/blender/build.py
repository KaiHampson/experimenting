"""Tanglewild's models, built in Blender by script. Nothing is downloaded or painted by hand.
   python -m pip install bpy numpy ;  python blender/build.py
   Writes js/models.js (what the game loads) and blender/tanglewild.glb (every model, to open in Blender or any engine).
   Every model is authored facing -Y, Z up. A part whose name ends in _t is tinted in the game (keeper colours, leaves by season)."""
import bpy, bmesh, math, os, sys, json, base64, random
import numpy as np
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'js', 'models.js')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
def hx(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) / 255 for i in (0, 2, 4))
def mix(a, b, t): return tuple(x + (y - x) * t for x, y in zip(a, b))
MODELS = {}
class Part:
    def __init__(s, name, pivot=(0, 0, 0)): s.name, s.pivot, s.src, s.hard = name, Vector(pivot), [], []
    def _add(s, col, under=None, M=Matrix(), smooth=True):
        o = bpy.context.active_object; o.data.transform(M @ o.matrix_world if False else Matrix()); s.src.append([o, hx(col), hx(under) if under else None, smooth]); return s
    def ball(s, p, r, col, under=None, rot=(0, 0, 0), seg=16):
        r = (r, r, r) if not isinstance(r, tuple) else r
        bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(6, seg * 3 // 4), location=p, rotation=rot); bpy.context.active_object.scale = r; ap(); return s._add(col, under)
    def limb(s, a, b, ra, rb, col, under=None, seg=10):
        a, b = Vector(a), Vector(b); d = b - a
        bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=ra, radius2=rb, depth=d.length, location=(a + b) / 2, rotation=d.to_track_quat('Z', 'Y').to_euler()); ap(); s._add(col, under)
        for p, r in ((a, ra), (b, rb)):
            if r > .02: s.ball(tuple(p), r, col, under, seg=seg)
        return s
    def cone(s, p, r1, r2, h, col, rot=(0, 0, 0), seg=10, under=None, smooth=True):
        bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r1, radius2=r2, depth=h, location=p, rotation=rot); ap(); return s._add(col, under, smooth=smooth)
    def box(s, p, d, col, rot=(0, 0, 0), bev=.03, under=None):
        bpy.ops.mesh.primitive_cube_add(size=1, location=p, rotation=rot); o = bpy.context.active_object; o.scale = d; ap()
        if bev: m = o.modifiers.new('b', 'BEVEL'); m.width = bev; m.segments = 2; bpy.ops.object.modifier_apply(modifier='b')
        return s._add(col, under, smooth=False)
    def tor(s, p, R, r, col, rot=(0, 0, 0), seg=20):
        bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=seg, minor_segments=6, location=p, rotation=rot); ap(); return s._add(col)
    def lathe(s, prof, col, under=None, seg=20, wob=0, p=(0, 0, 0), n=5, smooth=True):
        me = bpy.data.meshes.new('l'); vs, fs = [], []
        for (r, z) in prof:
            for i in range(seg): a = i / seg * math.tau; w = 1 + wob * math.sin(a * n) * max(0, 1 - z / max(.01, prof[-1][1])); vs.append((p[0] + math.cos(a) * r * w, p[1] + math.sin(a) * r * w, p[2] + z))
        for j in range(len(prof) - 1):
            for i in range(seg): q = (i + 1) % seg; fs.append((j * seg + i, j * seg + q, j * seg + seg + q, j * seg + seg + i))
        fs.append(tuple(range((len(prof) - 1) * seg, len(prof) * seg))); fs.append(tuple(reversed(range(seg))))
        me.from_pydata(vs, [], fs); o = bpy.data.objects.new('l', me); sc.collection.objects.link(o); act(o); return s._add(col, under, smooth=smooth)
    def rock(s, p, r, col, seed=0, sub=2, flat=.35, under=None):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1); o = bpy.context.active_object
        for v in o.data.vertices:
            n = noise.noise(v.co * 1.1 + Vector((seed * 7.3, seed, 0))); v.co *= 1 + n * .42; v.co.z = v.co.z * (.85) ; v.co.z = max(v.co.z, -flat)
        rr = (r, r, r) if not isinstance(r, tuple) else r; o.scale = rr; o.location = p; ap()
        m = o.modifiers.new('d', 'DECIMATE'); m.decimate_type = 'DISSOLVE'; m.angle_limit = .22; bpy.ops.object.modifier_apply(modifier='d')
        m = o.modifiers.new('b', 'BEVEL'); m.width = min(rr) * .07; m.segments = 1; m.limit_method = 'ANGLE'; m.angle_limit = .4; bpy.ops.object.modifier_apply(modifier='b')
        return s._add(col, under, smooth=False)
    def blob(s, p, r, col, seed=0, amp=.25, freq=1.6, under=None, sub=3, sq=.85):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1); o = bpy.context.active_object
        for v in o.data.vertices: n = noise.noise(v.co * freq + Vector((seed * 3.7, 0, seed))); v.co *= 1 + n * amp; v.co.z *= sq
        o.scale = (r, r, r) if not isinstance(r, tuple) else r; o.location = p; ap(); return s._add(col, under)
def act(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def ap(): bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
def paint(src):
    for (o, c, u, sm) in src:
        for f in o.data.polygons: f.use_smooth = sm
        zs = [v.co.z for v in o.data.vertices]; lo, hi = min(zs), max(zs); at = o.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
        for v in o.data.vertices: t = (v.co.z - lo) / max(1e-5, hi - lo); k = c if not u else mix(u, c, min(1, t * 1.35)); at.data[v.index].color = (*k, 1)
def finish(part, voxel, tris, smooth=2):
    objs = [q[0] for q in part.src]; trees = []
    for o, c, u, sm in part.src: bm = bmesh.new(); bm.from_mesh(o.data); trees.append((BVHTree.FromBMesh(bm), c, u, sm)); bm.free()
    if voxel is None: paint(part.src)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.active_object; o.name = part.name
    if voxel is not None:
        m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; bpy.ops.object.modifier_apply(modifier='r')
        m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = smooth * 2; bpy.ops.object.modifier_apply(modifier='s')
        n = sum(len(f.vertices) - 2 for f in o.data.polygons)
        if n > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; bpy.ops.object.modifier_apply(modifier='d')
        for f in o.data.polygons: f.use_smooth = True
        while o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes[0])
        at = o.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
        for v in o.data.vertices:
            ds = []
            for (T, c, u, sm) in trees:
                h = T.find_nearest(v.co); d = h[3] if h[0] else 9; k = c if not u else mix(u, c, max(0, min(1, (v.normal.z + .55) / .7))); ds.append((d, k))
            ds.sort(key=lambda q: q[0]); d0 = ds[0][0]; W = 0; C = [0, 0, 0]
            for d, k in ds[:3]: w = math.exp(-(d - d0) / (voxel * .55)); W += w; C = [a + b * w for a, b in zip(C, k)]
            at.data[v.index].color = (*[a / W for a in C], 1)
    if part.hard: # eyes, noses, teeth: added after the smoothing so they stay crisp
        paint(part.hard); act(o)
        for q in part.hard: q[0].select_set(True)
        bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
    return o
def model(name, parts, voxel=None, tris=900, ao=.55, reach=.6, ground=True, smooth=2):
    objs = [(p, finish(p, voxel[p.name] if isinstance(voxel, dict) and p.name in voxel else (voxel.get('*') if isinstance(voxel, dict) else voxel), tris[p.name] if isinstance(tris, dict) and p.name in tris else (tris.get('*', 500) if isinstance(tris, dict) else tris), smooth)) for p in parts]
    # soft shading baked from the whole assembled model
    vs, fs = [], []
    for _, o in objs:
        b = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [tuple(i + b for i in f.vertices) for f in o.data.polygons]
    T = BVHTree.FromPolygons(vs, fs); rnd = random.Random(4); dirs = []
    while len(dirs) < 26:
        d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(); dirs.append(d)
    out = []
    for p, o in objs:
        me = o.data; me.calc_loop_triangles(); col = [me.color_attributes['col'].data[i].color for i in range(len(me.vertices))]; aov = []
        for v in me.vertices:
            hit = 0; q = v.co + v.normal * .012; N = 0
            for d in dirs:
                if d.dot(v.normal) < .1: continue
                N += 1; h = T.ray_cast(q, d, reach)
                if h[0]: hit += 1 - h[3] / reach * .6
                elif ground and d.z < -.15 and q.z + d.z * reach < 0: hit += .6
            aov.append(1 - ao * hit / max(1, N))
        pos, nor, cc, idx, key = [], [], [], [], {}
        cn = me.corner_normals
        for t in me.loop_triangles:
            for li, vi in zip(t.loops, t.vertices):
                n = cn[li].vector; k = (vi, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                if k not in key:
                    key[k] = len(pos) // 3; c = me.vertices[vi].co - p.pivot; pos += [c.x, c.z, -c.y]; nor += [n.x, n.z, -n.y]; a = aov[vi]; cc += [max(0, min(1, x * a)) for x in col[vi][:3]]
                idx.append(key[k])
        P = np.array(pos, np.float32); mx = float(np.abs(P).max()) or 1; pv = p.pivot
        b64 = lambda A: base64.b64encode(A.tobytes()).decode()
        out.append({'n': p.name, 'o': [round(pv.x, 4), round(pv.z, 4), round(-pv.y, 4)], 's': round(mx, 5), 'p': b64((P / mx * 32767).astype(np.int16)), 'q': b64((np.array(nor) * 127).astype(np.int8)), 'c': b64((np.array(cc) * 255).astype(np.uint8)), 'i': b64(np.array(idx, np.uint16))})
        o.name = name + '.' + p.name; o['model'] = name
        mat = bpy.data.materials.get('vcol')
        if not mat:
            mat = bpy.data.materials.new('vcol'); nt = mat.node_tree; b = nt.nodes.get('Principled BSDF'); a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'col'
            if b: nt.links.new(a.outputs[0], b.inputs[0])
        me.materials.clear(); me.materials.append(mat)
    MODELS[name] = out; print(f"{name:12s} {sum(len(base64.b64decode(q['i'])) // 6 for q in out):5d} tris", len(out), 'parts')
P = Part
def crisp(h, fn): n = len(h.src); fn(h); h.hard += h.src[n:]; del h.src[n:]
def eyes(h, x, y, z, r=.03, c='#1c1418'):
    r *= 1.45
    crisp(h, lambda h: [(h.ball((s * x, y, z), r, c, seg=8), h.ball((s * (x + r * .3), y - r * .62, z + r * .5), r * .34, '#ffffff', seg=6)) for s in (-1, 1)])
def nose(h, p, r, c='#22150f'): crisp(h, lambda h: h.ball(p, r, c, seg=8)); return h
def legs(xs, yf, yb, top, r1, r2, col, foot, fw=1.25):
    out = []
    for nm, x, y in (('l1', -xs, yf), ('l2', xs, yf), ('l3', -xs, yb), ('l4', xs, yb)):
        out.append(P(nm, (x, y, top)).limb((x, y, top), (x, y, r2), r1, r2, col).ball((x, y - r2 * .5, r2 * .7), (r2 * fw, r2 * fw * 1.4, r2 * .75), foot, seg=8))
    return out
# ---------------------------------------------------------------- animals
def keeper(hat):
    W = '#ffffff'; dark = '#3a2b33'
    c = P('cloak_t').lathe([(.46, .1), (.47, .16), (.4, .5), (.3, .86), (.22, 1.08), (.15, 1.16)], W, '#c9c1cc', seg=26, wob=.09, n=7).ball((0, 0, 1.38), (.27, .27, .28), W, '#ddd6df').ball((0, .12, 1.32), (.25, .26, .26), W)
    if hat == 0: c.cone((0, .2, 1.72), .17, .02, .34, W, rot=(-.7, 0, 0), seg=14)
    if hat == 1:
        for s in (-1, 1): c.cone((s * .17, .02, 1.7), .1, .02, .24, W, rot=(0, s * .3, 0), seg=12)
    if hat == 3: c.cone((0, .03, 1.63), .44, .02, .34, W, seg=22)
    b = P('body').ball((0, -.115, 1.37), (.2, .17, .2), '#2b1f2b').ball((-.075, -.265, 1.4), (.028, .02, .044), '#ffe9a8', seg=8).ball((.075, -.265, 1.4), (.028, .02, .044), '#ffe9a8', seg=8).tor((0, 0, 1.13), .19, .045, '#e9d9b8').ball((0, -.2, 1.1), .05, '#f3c45a', seg=10)
    if hat == 2:
        for s in (-1, 1): b.limb((s * .13, 0, 1.6), (s * .3, .02, 1.86), .03, .022, '#8b6a48', seg=7).limb((s * .3, .02, 1.86), (s * .26, -.03, 2.08), .022, .01, '#8b6a48', seg=7).limb((s * .3, .02, 1.86), (s * .44, .05, 2.0), .022, .01, '#8b6a48', seg=7)
    if hat == 1: b.ball((0, .02, 1.66), (.06, .1, .03), '#f4a3b1', seg=8)
    if hat == 3: b.tor((0, .03, 1.49), .3, .03, '#5a3d2b', seg=22)
    if hat == 0: b.ball((0, .34, 1.86), .055, '#f3c45a', seg=10)
    L = [P(n, (s * .12, 0, .34)).limb((s * .12, 0, .34), (s * .12, 0, .1), .075, .07, dark).ball((s * .12, -.05, .075), (.09, .15, .075), '#5a3d2b', seg=10) for n, s in (('l1', -1), ('l2', 1))]
    A = P('arm', (.24, -.02, 1.02)).limb((.24, -.02, 1.02), (.36, -.3, .98), .075, .06, '#4a3a48').ball((.37, -.34, .98), .065, '#e8b48c', seg=8)
    A.limb((.37, -.36, .3), (.37, -.36, 1.7), .024, .02, '#7c5638', seg=7).limb((.37, -.36, 1.7), (.37, -.6, 1.78), .02, .016, '#7c5638', seg=7).tor((.37, -.6, 1.7), .035, .009, '#4a3a2a', rot=(0, math.pi / 2, 0), seg=10).cone((.37, -.6, 1.64), .09, .03, .06, '#4a3a2a', seg=8).cone((.37, -.6, 1.41), .075, .085, .035, '#4a3a2a', seg=8)
    for i in range(4): a = i * math.pi / 2 + .78; A.limb((.37 + math.cos(a) * .075, -.6 + math.sin(a) * .075, 1.42), (.37 + math.cos(a) * .075, -.6 + math.sin(a) * .075, 1.62), .009, .009, '#4a3a2a', seg=5)
    G = P('glow', (.24, -.02, 1.02)).ball((.37, -.6, 1.515), (.06, .06, .08), W, seg=10)
    return [c, b, A, G] + L
for i in range(4): model(f'keeper{i}', keeper(i), None, ao=.5, reach=.45)
# ---------------------------------------------------------------- things you plant
rn = random.Random(11)
def flowers(n, R, seed, cols):
    r = random.Random(seed); s = P('leaf_t'); b = P('bloom')
    for i in range(n):
        a = r.random() * math.tau; d = R * math.sqrt(r.random()); x, y = math.cos(a) * d, math.sin(a) * d; h = .3 + r.random() * .34; lx, ly = (r.random() - .5) * .2, (r.random() - .5) * .2
        s.cone((x + lx / 2, y + ly / 2, h / 2), .025, .012, h, '#8fc25a', rot=(-ly, lx, 0), seg=4); c = cols[int(r.random() * len(cols))]; k = .15 + r.random() * .08
        b.lathe([(k * .3, 0), (k * 1.15, k * .75), (k * .9, k * .8)], c, seg=6, p=(x + lx, y + ly, h - .02)); b.ball((x + lx, y + ly, h + k * .55), k * .42, '#ffe27a' if c != '#ffd84d' else '#e0873a', seg=6)
    for i in range(int(n * 2.4)):
        a = r.random() * math.tau; d = R * math.sqrt(r.random()); s.cone((math.cos(a) * d, math.sin(a) * d, .14), .06, .0, .34 + r.random() * .26, '#7fb84e', rot=((r.random() - .5) * .7, (r.random() - .5) * .7, 0), seg=3, smooth=False)
    return [s, b]
model('meadow', flowers(20, 2.7, 3, ['#ff7aa8', '#ffffff', '#ffd84d', '#b98cff', '#ff9d5c']), None, ao=.3, reach=.3)
def thicket():
    l, b = P('leaf_t'), P('berry'); r = random.Random(5)
    for i, (x, y, k) in enumerate(((-1.1, .5, .95), (.9, .8, 1.05), (.1, -.9, 1.0), (1.6, -.8, .7), (-1.5, -1.1, .65))):
        l.blob((x, y, k * .5), k, '#5f9a48', seed=i, amp=.5, freq=2.1, under='#33633a', sub=2, sq=.72)
        for j in range(10): a = r.random() * math.tau; e = r.random() * 1.1 + .15; d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e) * .72)); b.ball((x + d.x * k * 1.02, y + d.y * k * 1.02, k * .5 + d.z * k * 1.04), .095, '#e23b53' if j % 3 else '#7a3fd1', seg=6)
    return [l, b]
model('thicket', thicket(), None, ao=.6, reach=.8)
def tree(l, t, x, y, h, k, seed, col='#77b04c', und='#3f7a3e', bark='#7a553b', n=5):
    r = random.Random(seed); t.limb((x, y, 0), (x + r.uniform(-.15, .15), y + r.uniform(-.15, .15), h * .6), .17 * k, .09 * k, bark, seg=7); t.cone((x, y, .08), .3 * k, .15 * k, .2, bark, seg=7)
    for i in range(n): a = i / n * math.tau + r.random(); d = .62 * k * (0 if i == 0 else 1); l.blob((x + math.cos(a) * d, y + math.sin(a) * d, h * .78 + (.5 * k if i == 0 else r.uniform(-.25, .25) * k)), (.85 if i == 0 else .68) * k, col, seed=seed * 9 + i, amp=.4, freq=1.9, under=und, sub=2)
def grove():
    l, t = P('leaf_t'), P('trunk'); tree(l, t, -1.1, .7, 3.4, 1.15, 1); tree(l, t, 1.2, .3, 2.9, 1.0, 2); tree(l, t, -.1, -1.4, 2.5, .85, 3); return [l, t]
model('grove', grove(), None, ao=.65, reach=1.2)
def willow():
    l, t = P('leaf_t'), P('trunk'); r = random.Random(8)
    for (x, y, h, k) in ((-.7, .4, 2.7, 1), (1.1, -.6, 2.1, .78)):
        t.limb((x, y, 0), (x + .15, y, h * .72), .2 * k, .12 * k, '#86694a', seg=7); l.blob((x + .1, y, h), (1.05 * k, 1.05 * k, .62 * k), '#a9c95e', seed=int(h * 9), amp=.35, under='#6f9a48', sub=2)
        for i in range(17): a = i / 17 * math.tau; d = (.8 + r.random() * .32) * k; q = .9 + r.random() * .75; px, py = x + .1 + math.cos(a) * d, y + math.sin(a) * d; l.limb((px, py, h - .05), (px + math.cos(a) * .22, py + math.sin(a) * .22, h - q * k), .12 * k, .035, '#b7d56b' if i % 2 else '#98bd55', '#6f9a48', seg=5)
    return [l, t]
model('willow', willow(), None, ao=.55, reach=1)
def den():
    s = P('rock'); g = ['#8d8a94', '#a19da6', '#7b7885']
    s.rock((-1.25, .1, .55), (.85, 1.0, 1.15), g[0], 1).rock((1.2, .15, .5), (.9, 1.0, 1.1), g[1], 2).rock((0, .35, 1.55), (1.75, 1.15, .62), g[2], 3).rock((0, 1.35, .6), (1.4, .7, 1.1), g[0], 4).rock((1.9, -.7, .15), .42, g[1], 5).rock((-1.8, -.9, .12), .34, g[2], 6)
    s.ball((0, .55, .35), (.78, .45, .82), '#1d1820'); m = P('moss_t'); m.blob((-.3, .3, 2.0), (1.1, .8, .14), '#7fae55', 2, .4, 1.5, sub=2).blob((1.35, .1, 1.3), (.5, .55, .12), '#7fae55', 3, .4, 1.5, sub=2); return [s, m]
model('den', den(), None, ao=.75, reach=1.4)
# ---------------------------------------------------------------- wilder plants, one for every kind of ground
def bells():
    l, h = P('leaf_t'), P('head'); r = random.Random(5)
    for i in range(9):
        a = i * 2.4; R = 2.0 * math.sqrt((i + .4) / 9); x, y = math.cos(a) * R, math.sin(a) * R; H = r.uniform(.9, 1.7); c = ['#ff7ab8', '#ffb23c', '#b98cff'][i % 3]; dx, dy = math.cos(a + 1) * .4, math.sin(a + 1) * .4
        l.limb((x, y, 0), (x + dx * .3, y + dy * .3, H), .045, .03, '#5f9a4a', seg=5).limb((x + dx * .3, y + dy * .3, H), (x + dx, y + dy, H - .06), .03, .025, '#5f9a4a', seg=5)
        h.lathe([(.05, .02), (.13, -.06), (.16, -.24), (.27, -.4), (.2, -.36), (.02, -.12)], c, c, seg=6, p=(x + dx, y + dy, H - .02), smooth=False).ball((x + dx, y + dy, H - .42), .05, '#fff0a0', seg=5)
        [l.cone((x + math.cos(b) * .2, y + math.sin(b) * .2, .22), .09, 0, .5, '#6fae4c', rot=(-math.sin(b) * .6, math.cos(b) * .6, 0), seg=4, smooth=False) for b in (a, a + 2.1, a + 4.2)]
    return [l, h]
model('bells', bells(), None, ao=.4, reach=.4)
def lily():
    l, h = P('leaf_t'), P('head'); r = random.Random(8)
    for i, (x, y, q) in enumerate([(0, 0, .72), (1.0, .35, .55), (-.75, .8, .6), (.25, -1.05, .6), (-.95, -.45, .5), (1.1, -.75, .4)]):
        l.lathe([(.02, .0), (q * .7, .0), (q, .07), (q * .96, .02), (.02, -.05)], ['#4f9a4a', '#66ae50', '#3f8a52'][i % 3], '#2f6a44', seg=9, p=(x, y, .04), smooth=False)
        if i in (0, 2, 3):
            for k, (n, R, up) in enumerate(((7, .3, .16), (5, .18, .26))): [h.cone((x + math.cos(b) * R * .6, y + math.sin(b) * R * .6, .12 + up * .5), .085, 0, .34, ['#ffd0e4', '#fff4fa'][k], rot=(-math.sin(b) * (1.0 - k * .5), math.cos(b) * (1.0 - k * .5), 0), seg=4, smooth=False) for b in [j / n * math.tau for j in range(n)]]
            h.ball((x, y, .22), .07, '#ffd23c', seg=6)
    return [l, h]
model('lily', lily(), None, ao=.15, ground=False)
def coral():
    h = P('head'); r = random.Random(4)
    def branch(p, d, L, w, c, k):
        q = tuple(p[i] + d[i] * L for i in range(3)); h.limb(p, q, w, w * .75, c, seg=5)
        if k: [branch(q, (d[0] * .5 + r.uniform(-.7, .7), d[1] * .5 + r.uniform(-.7, .7), .75), L * .72, w * .72, c, k - 1) for _ in range(2)]
        else: h.ball(q, w * 1.25, '#fff0e4', seg=5)
    for x, y, c in ((0, 0, '#ff6f91'), (.95, .5, '#ff9d4a'), (-.85, .6, '#b06cff'), (.3, -1.0, '#ff6f91'), (-.8, -.7, '#ffcf4a')): branch((x, y, 0), (0, 0, 1), r.uniform(.35, .55), .13, c, 2)
    [h.lathe([(.3, 0), (.42, .16), (.34, .3), (.1, .36)], '#5ad0c0', '#2f8a8a', seg=7, p=(x, y, 0), smooth=False) for x, y in ((.6, -.35), (-.2, .95), (-1.3, .0))]; return [h]
model('coral', coral(), None, ao=.4, reach=.5)
def spike():
    l, h = P('body'), P('head'); r = random.Random(2)
    def col(x, y, H, R, arms):
        l.lathe([(R * .8, 0), (R, H * .3), (R * .95, H * .75), (R * .6, H * .95), (.02, H)], '#4f9a5a', '#2f7048', seg=8, p=(x, y, 0), smooth=False)
        for i in range(8): a = i / 8 * math.tau; [h.cone((x + math.cos(a) * R * 1.02, y + math.sin(a) * R * 1.02, H * z), .02, 0, .13, '#fff0c8', rot=(-math.sin(a) * 1.5, math.cos(a) * 1.5, 0), seg=3, smooth=False) for z in (.3, .52, .74)]
        for s_, z in arms: l.limb((x, y, z), (x + s_ * R * 2.3, y, z + .06), R * .5, R * .5, '#4f9a5a', '#2f7048', seg=7).limb((x + s_ * R * 2.3, y, z), (x + s_ * R * 2.5, y, z + .75), R * .52, R * .4, '#4f9a5a', '#2f7048', seg=7).ball((x + s_ * R * 2.5, y, z + .8), (R * .4,) * 3, '#ff6fa8', seg=6)
        [h.cone((x + math.cos(b) * .1, y + math.sin(b) * .1, H + .05), .07, 0, .26, '#ff6fa8', rot=(-math.sin(b) * .8, math.cos(b) * .8, 0), seg=4, smooth=False) for b in [j / 6 * math.tau for j in range(6)]]
    col(0, 0, 2.3, .34, ((1, .9), (-1, 1.25))); col(1.25, .7, 1.05, .27, ()); col(-1.15, -.75, .8, .33, ()); col(.7, -1.15, .6, .28, ()); return [l, h]
model('spike', spike(), None, ao=.5, reach=.6)
def caps():
    s, h, g = P('stem'), P('cap'), P('glow'); r = random.Random(6)
    for i, (x, y, H, R) in enumerate([(0, 0, 1.9, .85), (1.05, .5, 1.2, .55), (-.95, .65, 1.45, .6), (.35, -1.15, .95, .5), (-.9, -.7, .7, .38), (1.3, -.55, .6, .32)]):
        dx = r.uniform(-.15, .15); s.limb((x, y, 0), (x + dx, y, H), .13 * R + .04, .08 * R + .03, '#cfc0ee', '#8a78c0', seg=6); c = ['#7a4ae0', '#4a6ae8', '#b04ad8'][i % 3]
        h.lathe([(R, 0), (R * .94, R * .22), (R * .6, R * .52), (R * .2, R * .68), (.02, R * .7)], c, c, seg=8, p=(x + dx, y, H - .04), smooth=False); g.lathe([(R * .93, 0), (R * .4, .05), (.05, .04)], '#8fffe8', '#8fffe8', seg=8, p=(x + dx, y, H - .06), smooth=False)
        [g.ball((x + dx + math.cos(b) * R * .62, y + math.sin(b) * R * .62, H + R * .42), (.09 * R + .02,) * 3, '#b8fff4', seg=5) for b in (i, i + 2.1, i + 4.2)]
    return [s, h, g]
model('caps', caps(), None, ao=.45, reach=.7)
def crystal():
    h, g = P('head'), P('glow'); r = random.Random(3)
    for i, (x, y, H, R) in enumerate([(0, 0, 2.5, .36), (.6, .35, 1.6, .26), (-.6, .3, 1.9, .28), (.15, -.65, 1.4, .26), (-.55, -.5, 1.0, .22), (1.05, -.3, .9, .2), (-1.2, .1, .8, .2), (.2, 1.0, .9, .2)]):
        t = (y * -.35, x * .35, i); h.cone((x, y, H * .42), R * .8, R, H * .84, ['#8fd0f4', '#b4e4ff', '#a8b8ff'][i % 3], rot=t, seg=6, smooth=False); h.cone((x + math.sin(t[1]) * H * .5, y - math.sin(t[0]) * H * .5, H * .42 + H * .42 + R * .55), R, 0, R * 1.5, '#e8fbff', rot=t, seg=6, smooth=False)
    return [h]
model('crystal', crystal(), None, ao=.35, reach=.6)
def vent():
    s, g = P('rock'), P('glow'); r = random.Random(7)
    s.lathe([(2.0, 0), (1.5, .35), (1.05, .95), (.7, 1.35), (.5, 1.4), (.42, 1.0)], '#4a3a3c', '#2c2428', seg=9, wob=.14, smooth=False, n=5); g.lathe([(.5, 1.12), (.02, 1.16)], '#ffb03a', '#ffb03a', seg=8, smooth=False)
    for i in range(5):
        a = i / 5 * math.tau + .3; g.limb((math.cos(a) * .72, math.sin(a) * .72, 1.3), (math.cos(a + .15) * 1.2, math.sin(a + .15) * 1.2, .8), .06, .08, '#ff7a1c', seg=4).limb((math.cos(a + .15) * 1.2, math.sin(a + .15) * 1.2, .8), (math.cos(a) * 1.85, math.sin(a) * 1.85, .2), .08, .03, '#ff9a2c', seg=4)
    [s.rock((math.cos(a) * 2.0, math.sin(a) * 2.0, .15), .34, '#3a2e32', i, 1) for i, a in enumerate((.9, 2.6, 4.4))]; return [s, g]
model('vent', vent(), None, ao=.5, reach=.8)
# what each painted ground grows by itself
def d_clover(): l, h = P('leaf_t'), P('head'); r = random.Random(1); [[l.lathe([(.01, .05), (.11, .06), (.01, .02)], '#4fae4a', '#3a8a40', seg=5, p=(x + math.cos(b) * .1, y + math.sin(b) * .1, .1), smooth=False) for b in (0, 2.1, 4.2)] for x, y in [(r.uniform(-.5, .5), r.uniform(-.5, .5)) for _ in range(5)]]; [h.ball((x, y, .24), (.075, .075, .07), c, seg=6).limb((x, y, 0), (x, y, .2), .012, .012, '#4fae4a', seg=3) for x, y, c in ((.1, .2, '#ffffff'), (-.35, -.1, '#ffb8d8'), (.35, -.3, '#ffffff'))]; return [l, h]
model('d_clover', d_clover(), None, ao=.2)
def d_sand(): h = P('rock'); h.rock((0, 0, .07), (.22, .16, .12), '#d8b078', 3, 1).rock((.3, .15, .05), .09, '#c89860', 5, 1).lathe([(.02, .0), (.12, .02), (.1, .07), (.02, .11)], '#ffe0d0', '#f0a890', seg=7, p=(-.3, -.15, 0), smooth=False); return [h]
model('d_sand', d_sand(), None, ao=.2)
def d_moss(): h = P('body'); r = random.Random(9); [h.blob((x, y, .03), (R, R * .9, R * .62), c, i, .08, 3, sub=1) for i, (x, y, R, c) in enumerate(((0, 0, .34, '#6f9a34'), (.36, .16, .22, '#88b040'), (-.26, -.24, .2, '#5a8430')))]; [h.limb((x, y, .15), (x, y, .42), .012, .01, '#a8b850', seg=3).ball((x, y, .44), .035, '#c86a3a', seg=4) for x, y in ((.05, .05), (-.1, .1), (.35, .15))]; return [h]
model('d_moss', d_moss(), None, ao=.35)
def d_frost(): h = P('head'); [h.cone((x, y, H * .5), R, 0, H, c, rot=(-y * .9, x * .9, i), seg=5, smooth=False) for i, (x, y, H, R, c) in enumerate(((0, 0, .6, .1, '#c8ecff'), (.18, .06, .4, .08, '#a8d8fa'), (-.15, .1, .45, .08, '#e4f6ff'), (.02, -.18, .34, .07, '#a8d8fa')))]; return [h]
model('d_frost', d_frost(), None, ao=.2)
def d_ember(): s, g = P('rock'), P('glow'); s.rock((0, 0, .08), (.3, .24, .2), '#3a2c30', 4, 1).rock((.32, -.12, .05), .13, '#4a383a', 6, 1); g.box((.05, .22, .015), (.5, .05, .02), '#ff8a2c', rot=(0, 0, .5), bev=0).box((-.2, .3, .015), (.3, .045, .02), '#ffb03a', rot=(0, 0, -.7), bev=0); return [s, g]
model('d_ember', d_ember(), None, ao=.3)
def d_gloam(): s, g = P('stem'), P('glow'); [(s.limb((x, y, 0), (x, y, H), .02, .018, '#b8a8e0', seg=4), g.lathe([(R, 0), (R * .7, R * .6), (.01, R * .85)], c, c, seg=6, p=(x, y, H - .02), smooth=False)) for x, y, H, R, c in ((0, 0, .32, .1, '#8f7aff'), (.2, .1, .2, .08, '#5ae0d8'), (-.12, .18, .16, .06, '#c87aff'))]; return [s, g]
model('d_gloam', d_gloam(), None, ao=.2)
# ---------------------------------------------------------------- the lantern posts, three brightnesses
def lantern(lv):
    s, w, t, g = P('stone'), P('wood'), P('flag_t'), P('glow'); r = random.Random(lv)
    for i in range(6 + lv * 2): a = i / (6 + lv * 2) * math.tau; R = .55 + lv * .12; s.rock((math.cos(a) * R, math.sin(a) * R, .1), .2 + r.random() * .08, ['#a5a0a8', '#8d8a94', '#b8b2b6'][i % 3], i + lv * 9, 1)
    H = 2.3 + lv * .55; w.limb((0, 0, 0), (0, 0, H), .13, .09, '#7c5638', seg=9).cone((0, 0, .2), .3, .14, .4, '#6b482f', seg=9)
    arms = [(0, 1)] if lv == 1 else [(1, 1), (-1, 1)] if lv == 2 else [(1, 1), (-1, 1), (0, -1)]
    def lamp(x, y, z, k):
        w.cone((x, y, z + .3 * k), .26 * k, .04 * k, .2 * k, '#4a352a', seg=6).cone((x, y, z - .24 * k), .17 * k, .2 * k, .08 * k, '#4a352a', seg=6)
        for i in range(6): a = i / 6 * math.tau; w.limb((x + math.cos(a) * .17 * k, y + math.sin(a) * .17 * k, z - .2 * k), (x + math.cos(a) * .19 * k, y + math.sin(a) * .19 * k, z + .22 * k), .016, .016, '#4a352a', seg=4)
        g.ball((x, y, z), (.14 * k, .14 * k, .19 * k), '#ffffff', seg=12)
    lamp(0, 0, H + .3, 1.25 + lv * .12)
    if lv > 1:
        for s_ in ((-1, 1) if lv == 2 else (-1, 1)): w.limb((0, 0, H - .7), (s_ * .75, 0, H - .5), .05, .04, '#7c5638', seg=6); lamp(s_ * .75, 0, H - .95, .8)
    if lv > 2:
        for s_ in (-1, 1): w.limb((0, 0, H - .85), (0, s_ * .75, H - .65), .05, .04, '#7c5638', seg=6); lamp(0, s_ * .75, H - 1.1, .8)
    t.box((0, -.13, H - 1.25), (.42, .03, .8), '#ffffff', bev=.01); t.cone((0, -.13, H - 1.72), .21, .0, .2, '#ffffff', rot=(math.pi, 0, math.pi / 4), seg=4, smooth=False); return [s, w, t, g]
for i in (1, 2, 3): model(f'lantern{i}', lantern(i), None, ao=.55, reach=.6)
# ---------------------------------------------------------------- the wild
def pine():
    l, t = P('leaf_t'), P('trunk'); t.limb((0, 0, 0), (0, 0, 1.2), .17, .13, '#6b4a34', seg=7)
    for i, (z, r_, h) in enumerate(((1.15, 1.15, 1.2), (1.95, .92, 1.1), (2.7, .68, 1.0), (3.4, .42, .9))): l.lathe([(r_, 0), (r_ * .96, .07), (r_ * .45, h * .5), (.03, h)], '#4f8a57', '#2c5a47', seg=11, wob=.16, p=(0, 0, z - .35), n=5)
    return [l, t]
model('pine', pine(), None, ao=.6, reach=1.2)
def birch(): l, t = P('leaf_t'), P('trunk'); tree(l, t, 0, 0, 3.7, 1.0, 21, '#9cc455', '#62974a', '#e9e2d6', 5); [t.box((.1 * (-1) ** i, -.1, .5 + i * .42), (.12, .06, .05), '#3a3235', bev=0) for i in range(4)]; return [l, t]
model('birch', birch(), None, ao=.6, reach=1.1)
def oak(): l, t = P('leaf_t'), P('trunk'); tree(l, t, 0, 0, 3.5, 1.35, 33, '#6fa548', '#3c723d', '#76533a', 7); return [l, t]
model('oak', oak(), None, ao=.65, reach=1.3)
def dead():
    t = P('trunk'); c = '#9a8d84'; t.limb((0, 0, 0), (.1, 0, 2.6), .17, .07, c, seg=7).limb((.05, 0, 1.4), (.7, .1, 2.1), .07, .025, c, seg=5).limb((.05, 0, 1.8), (-.55, -.1, 2.5), .06, .02, c, seg=5).limb((.45, .05, 1.8), (.6, -.3, 2.3), .035, .015, c, seg=5); return [t]
model('dead', dead(), None, ao=.4)
for i in range(3): model(f'rock{i}', [P('rock').rock((0, 0, .3), (1, .8, .75), ['#97939c', '#a8a29f', '#86848f'][i], 20 + i * 3).rock((.75, -.45, .12), .4, '#a19da6', 40 + i)], None, ao=.5)
def tuft(): s = P('leaf_t'); [s.cone((math.cos(a) * .09, math.sin(a) * .09, .17 + .04 * (i % 3)), .045, 0, .4 + .1 * (i % 3), '#ffffff', rot=(-math.sin(a) * .42, math.cos(a) * .42, a), seg=3, smooth=False, under='#a9b49a') for i, a in enumerate([j / 6 * math.tau for j in range(6)])]; return [s]
model('tuft', tuft(), None, ao=.15)
def reed():
    s, h = P('leaf_t'), P('head'); r = random.Random(3)
    for i in range(9): x, y, z = r.uniform(-.4, .4), r.uniform(-.4, .4), r.uniform(.8, 1.4); s.cone((x, y, z / 2), .03, .008, z, '#9dbb5e', rot=(r.uniform(-.15, .15), r.uniform(-.15, .15), 0), seg=4); (h.ball((x, y, z - .05), (.045, .045, .15), '#7a4a2b', seg=7) if i % 2 else None)
    return [s, h]
model('reed', reed(), None, ao=.3)
def fern(): s = P('leaf_t'); [s.limb((0, 0, .05), (math.cos(a) * .38, math.sin(a) * .38, .38), .04, .1, '#6da14c', '#3f7a3e', seg=4).limb((math.cos(a) * .38, math.sin(a) * .38, .38), (math.cos(a) * .72, math.sin(a) * .72, .22), .1, .02, '#86b85a', '#3f7a3e', seg=4) for a in [j / 7 * math.tau for j in range(7)]]; return [s]
model('fern', fern(), None, ao=.4)
def mote(): s, g = P('stem'), P('glow'); s.limb((0, 0, 0), (.05, 0, .55), .028, .018, '#8fb06a', seg=5).ball((.12, .05, .1), (.14, .05, .02), '#8fb06a', seg=6); [g.ball((.05 + .13 * math.cos(a) * math.cos(e), .13 * math.sin(a) * math.cos(e), .68 + .13 * math.sin(e)), .045, '#ffffff', seg=6) for a, e in [(i * 2.4, math.asin(1 - 2 * (i + .5) / 12)) for i in range(12)]]; g.ball((.05, 0, .68), .07, '#ffffff', seg=8); return [s, g]
model('mote', mote(), None, ao=.2)
def shrine():
    s, g = P('stone'), P('glow')
    for i in range(5): a = i / 5 * math.tau + .3; s.box((math.cos(a) * 2.4, math.sin(a) * 2.4, .75 + .2 * (i % 2)), (.62, .42, 1.7 + .4 * (i % 2)), ['#9b98a6', '#8a8797', '#aaa6b0'][i % 3], rot=(.06 * (-1) ** i, .05, a), bev=.1)
    s.lathe([(1.5, 0), (1.45, .22), (1.0, .26), (.95, .45), (.55, .5), (.5, .52)], '#a19da9', '#85828f', seg=14, smooth=False).box((0, 0, 1.3), (.66, .4, 1.7), '#8a8797', bev=.12); g.tor((0, -.205, 1.55), .17, .03, '#ffffff', rot=(math.pi / 2, 0, 0)).box((0, -.2, 1.1), (.05, .03, .42), '#ffffff', bev=0).ball((0, -.2, 1.55), .05, '#ffffff', seg=8); return [s, g]
model('shrine', shrine(), None, ao=.6, reach=1)
def logs(): t = P('wood'); r = random.Random(6); [t.limb((r.uniform(-.75, -.55), r.uniform(-.35, .35), z), (r.uniform(.55, .75), r.uniform(-.35, .35), z + r.uniform(-.1, .1)), .09, .07, c, seg=6) for z, c in [(.1 + i * .13, ['#8a6242', '#6f4c33', '#a57a52'][i % 3]) for i in range(13)]]; [t.limb((r.uniform(-.6, .6), .5, 0), (r.uniform(-.6, .6), -.1, 1.8), .05, .035, '#a57a52', seg=5) for i in range(4)]; return [t]
model('damlog', logs(), None, ao=.6, reach=.5, ground=False)
def ford(): s = P('stone'); [s.rock((x, .18 * (-1) ** i, 0), (.62, .55, .34), ['#a5a0a8', '#8d8a94', '#b8b2b6'][i % 3], 60 + i, 2, .6) for i, x in enumerate([-6.6 + j * 1.45 for j in range(10)])]; return [s]
model('ford', ford(), None, ao=.3, ground=False)
def lodge(): t = P('wood'); r = random.Random(9); [t.limb((math.cos(a) * 1.15, math.sin(a) * 1.15, 0), (math.cos(a) * .15, math.sin(a) * .15, .95 + r.random() * .2), .08, .05, ['#8a6242', '#6f4c33', '#a57a52'][i % 3], seg=5) for i, a in enumerate([j / 22 * math.tau for j in range(22)])]; t.blob((0, 0, .1), (.95, .95, .85), '#5b412f', 3, .2, 1.5, sub=2); return [t]
model('lodge', lodge(), None, ao=.6)
open(OUT, 'w').write('/* Built by blender/build.py. Do not edit by hand. */\nwindow.TWMODELS=' + json.dumps(MODELS, separators=(',', ':')) + ';\n'); print('models.js', os.path.getsize(OUT) // 1024, 'KB')
# lay everything out in rows for the GLB
names = list(MODELS); W = 8
for i, n in enumerate(names):
    for o in bpy.data.objects:
        if o.get('model') == n: o.location = ((i % W) * 7, (i // W) * 7, 0)
bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'tanglewild.glb'), export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=True)
