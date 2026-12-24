"""Tanglewild sculpting kit.
A creature is sculpted as one continuous skin: many soft shapes (muscle, rib, bone) melted together as a distance field,
turned into a dense surface, then cut down to a few hundred flat facets, each with one plain colour.
Every shape belongs to a bone, so the skin knows how to bend.  Models face -Y, Z up, metres."""
import os
for _k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS"): os.environ.setdefault(_k, "1")
import bpy, math, base64, json, os, random
import numpy as np
from skimage import measure
HERE = os.path.dirname(os.path.abspath(__file__)); JS = os.path.join(HERE, '..', 'js')
A = lambda *v: np.array(v, float)
def hx(c):
    if not isinstance(c, str): return np.array(c, float)
    c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def mix(a, b, t): t = np.asarray(t)[..., None] if np.ndim(t) else t; return a + (b - a) * t
def ss(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def noise3(P, f=1, seed=0): # smooth value noise, -1..1
    P = np.asarray(P) * f + seed * 17.3; i = np.floor(P).astype(np.int64); u = P - i; u = u * u * (3 - 2 * u); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                h = (i[:, 0] + a) * 374761393 + (i[:, 1] + b) * 668265263 + (i[:, 2] + c) * 1274126177; h = (h ^ (h >> 13)) * 1103515245; h = (h ^ (h >> 16)) & 0xffff
                r = r + (h / 32767.5 - 1) * (u[:, 0] if a else 1 - u[:, 0]) * (u[:, 1] if b else 1 - u[:, 1]) * (u[:, 2] if c else 1 - u[:, 2])
    return r
def fbm(P, f=1, seed=0): return noise3(P, f, seed) * .6 + noise3(P, f * 2.1, seed + 3) * .3 + noise3(P, f * 4.3, seed + 7) * .15
def cells(P, f=1, seed=0): # distance to nearest and to second nearest random point
    P = np.asarray(P) * f + seed * 9.7; i = np.floor(P).astype(np.int64); d1 = np.full(len(P), 9.); d2 = d1.copy()
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                q = i + (a, b, c); h = q[:, 0] * 73856093 ^ q[:, 1] * 19349663 ^ q[:, 2] * 83492791; o = np.stack([((h * m) >> 7 & 1023) / 1023 for m in (1, 7919, 104729)], 1); d = np.linalg.norm(q + o * .8 + .1 - P, axis=1); n = d < d1; d2 = np.where(n, d1, np.minimum(d2, d)); d1 = np.where(n, d, d1)
    return d1, d2
def curve(pts, n): # smooth curve through points (any number of columns)
    p = np.array(pts, float); m = len(p)
    if m < 3: return p[0] + (p[-1] - p[0]) * np.linspace(0, 1, n)[:, None]
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); T = np.linspace(0, m - 1, n); i = np.minimum(T.astype(int), m - 2); t = (T - i)[:, None]; a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
def rotm(ax, ay, az):
    cx, sx, cy, sy, cz, sz = math.cos(ax), math.sin(ax), math.cos(ay), math.sin(ay), math.cos(az), math.sin(az)
    return np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]).T @ np.eye(3) if False else np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])

def snap(C, w, k): # gather colours into a few plain tones, so that patterns have clean edges
    C = np.asarray(C, float); w = np.ones(len(C)) if w is None else w; m = [C[np.argmax(w)]]
    for _ in range(k - 1): d = np.min([((C - q) ** 2).sum(1) for q in m], 0); m.append(C[np.argmax(d * np.sqrt(w))])
    m = np.array(m)
    for _ in range(8): i = np.argmin(((C[:, None] - m[None]) ** 2).sum(2), 1); m = np.array([np.average(C[i == j], 0, w[i == j]) if (i == j).any() else m[j] for j in range(k)])
    keep = [0]; [keep.append(j) for j in range(1, k) if min(np.abs(m[j] - m[q]).max() for q in keep) > .045]; m = m[keep]; return m[np.argmin(((C[:, None] - m[None]) ** 2).sum(2), 1)]
# ---------------------------------------------------------------- shapes
class Prim:
    k = .05; sub = False; col = None; under = None; mat = 1; glow = 0; bones = None; tint = 1
class Ell(Prim):
    def __init__(s, c, r, rot=(0, 0, 0)): s.c = A(*c); s.r = A(*((r,) * 3 if np.isscalar(r) else r)); s.R = rotm(*rot); m = s.r.max(); s.lo = s.c - m; s.hi = s.c + m
    def d(s, P): q = (P - s.c) @ s.R; a = np.linalg.norm(q / s.r, axis=1); b = np.linalg.norm(q / s.r ** 2, axis=1); return np.where(a < 1e-6, -s.r.min(), a * (a - 1) / (b + 1e-9)), None
    def flip(s): o = Ell(s.c * (-1, 1, 1), s.r); F = np.diag([-1., 1, 1]); o.R = F @ s.R @ F; return o
class Limb(Prim):
    """a smooth curve with a width and a height at every point; side = which way the width runs"""
    def __init__(s, pts, rad, n=0, side=(1, 0, 0)):
        rad = [(r, r) if np.isscalar(r) else r for r in rad]
        if len(rad) != len(pts): R = np.array(rad, float); T = np.linspace(0, len(rad) - 1, len(pts)); rad = np.stack([np.interp(T, range(len(rad)), R[:, j]) for j in (0, 1)], 1)
        n = n or max(2, (len(pts) - 1) * 6 + 1) if len(pts) > 2 else 2; c = curve(np.hstack([np.array(pts, float), np.array(rad, float)]), n); s.p = c[:, :3]; s.w = np.maximum(c[:, 3:], .002); s.side = A(*side); m = s.w.max(); s.lo = s.p.min(0) - m; s.hi = s.p.max(0) + m
    def d(s, P):
        n = len(s.p); best = np.full(len(P), 1e9); bt = np.zeros(len(P))
        for i in range(n - 1):
            a, b = s.p[i], s.p[i + 1]; ba = b - a; L = ba @ ba + 1e-12; t = np.clip((P - a) @ ba / L, 0, 1); q = P - a - t[:, None] * ba; w = s.w[i] + (s.w[i + 1] - s.w[i]) * t[:, None]
            f = ba / math.sqrt(L); u = s.side - f * (s.side @ f); nu = np.linalg.norm(u); u = u / nu if nu > .1 else unit(np.cross(f, (0, 0, 1.0001))); v = np.cross(f, u); qu, qv, qf = q @ u, q @ v, q @ f; rf = w.min(1)
            aa = np.sqrt((qu / w[:, 0]) ** 2 + (qv / w[:, 1]) ** 2 + (qf / rf) ** 2); bb = np.sqrt((qu / w[:, 0] ** 2) ** 2 + (qv / w[:, 1] ** 2) ** 2 + (qf / rf ** 2) ** 2); d = np.where(aa < 1e-6, -rf, aa * (aa - 1) / (bb + 1e-9)); m = d < best; best = np.where(m, d, best); bt = np.where(m, (i + t) / (n - 1), bt)
        return best, bt
    def flip(s): o = Limb.__new__(Limb); o.p = s.p * (-1, 1, 1); o.w = s.w; o.side = s.side * (-1, 1, 1); m = s.w.max(); o.lo = o.p.min(0) - m; o.hi = o.p.max(0) + m; return o
MATS = dict(skin=0, fur=1, scale=2, feather=3, bone=4, wet=5, eye=6, leaf=7, rock=8)
swap = lambda b: b[:-1] + ('R' if b[-1] == 'L' else 'L') if b[-1] in 'LR' and len(b) > 1 else b

class Beast:
    def __init__(s, name, col, under=None, mat='fur', k=.05): s.name = name; s.col = hx(col); s.under = hx(under if under is not None else col); s.mat = mat; s.k = k; s.prims = []; s.bones = [('root', None, (0, 0, 0))]; s.paints = []; s.M = []; s.meta = {}; s.uz = (-.75, .05)
    # -- skeleton
    def bone(s, n, parent, p, both=False):
        s.bones.append((n, parent, tuple(float(v) for v in p)))
        if both: s.bones.append((swap(n), swap(parent), (-float(p[0]), float(p[1]), float(p[2]))))
        return s
    def at(s, n): return A(*next(b[2] for b in s.bones if b[0] == n))
    # -- flesh
    def add(s, p, bone, k=None, col=None, under=None, mat=None, both=False, sub=False, glow=0):
        p.bones = [bone] if isinstance(bone, str) else list(bone); p.k = s.k if k is None else k; p.sub = sub; p.col = None if col is None else hx(col); p.under = p.col if under is None else hx(under); p.mat = mat or s.mat; p.glow = glow; s.prims.append(p)
        if both: q = p.flip(); q.bones = [swap(b) for b in p.bones]; q.k, q.sub, q.col, q.under, q.mat, q.glow = p.k, p.sub, p.col, p.under, p.mat, p.glow; s.prims.append(q)
        return s
    def ell(s, bone, c, r, rot=(0, 0, 0), **k): return s.add(Ell(c, r, rot), bone, **k)
    def limb(s, bone, pts, rad, side=(1, 0, 0), n=0, **k): return s.add(Limb(pts, rad, n, side), bone, **k)
    def paint(s, f): s.paints.append(f); return s   # f(P, N, C) -> C over the skin
    # -- field
    def field(s, P, full=False, eps=0):
        d = np.full(len(P), 1e3); D = []
        for p in s.prims:
            m = ((P > p.lo - .2) & (P < p.hi + .2)).all(1); di = np.full(len(P), 1e2); t = None if isinstance(p, Ell) else np.zeros(len(P))
            if m.any():
                a, b = p.d(P[m]); di[m] = a
                if b is not None: t[m] = b
            if p.sub: h = np.clip(.5 - .5 * (d + di) / p.k, 0, 1); d = d + (-di - d) * h + p.k * h * (1 - h)
            else: h = np.clip(.5 + .5 * (d - di) / p.k, 0, 1); d = d + (di - d) * h - p.k * h * (1 - h)
            if full: D.append((di, t))
        if s.floor: u = -P[:, 2]; k = .03 * s.floor; h = np.clip(.5 - .5 * (d - u) / k, 0, 1); d = d + (u - d) * h + k * h * (1 - h) # flat soles
        return (d, D) if full else d
    floor = 0
    def hit(s, o, d, far=2.): # where a ray from inside leaves the skin, and which way the skin faces there
        o, d = A(*o), unit(A(*d)); t = np.linspace(0, far, 900); f = s.field(o + d * t[:, None]); i = np.where((f[:-1] < 0) & (f[1:] >= 0))[0]; i = i[-1] if len(i) else 0; p = o + d * (t[i] + (t[1] - t[0]) * (-f[i] / (f[i + 1] - f[i] + 1e-9))); return p, s.grad(p[None], .008)[0]
    def grad(s, P, e=.006):
        g = np.zeros((len(P), 3))
        for a in range(3): o = np.zeros(3); o[a] = e; g[:, a] = s.field(P + o) - s.field(P - o)
        return unit(g)
    def skin(s, tris=3000, res=110, ws=.05):
        P0 = [p for p in s.prims if not p.sub]; lo = np.min([p.lo for p in P0], 0) - .06; hi = np.max([p.hi for p in P0], 0) + .06; h = max((hi - lo).max() / res, .006); n = np.ceil((hi - lo) / h).astype(int) + 1; ax = [lo[i] + h * np.arange(n[i]) for i in range(3)]
        # coarse pass first, then only the cells near the surface
        st = 4; cx = [a[::st] for a in ax]; G = np.stack(np.meshgrid(*cx, indexing='ij'), -1).reshape(-1, 3); cd = s.field(G).reshape([len(c) for c in cx]); V = np.repeat(np.repeat(np.repeat(cd, st, 0), st, 1), st, 2)[:n[0], :n[1], :n[2]]; near = np.abs(V) < h * st * 2.6; idx = np.argwhere(near); Q = np.stack([ax[i][idx[:, i]] for i in range(3)], 1); out = np.concatenate([s.field(Q[i:i + 200000]) for i in range(0, len(Q), 200000)]); V = V.copy(); V[near] = out
        v, f, _, _ = measure.marching_cubes(V, 0, spacing=(h, h, h)); v = v + lo; dn_ = v; tris = int(tris * s.meta.pop('keep', .9))
        me = bpy.data.meshes.new('t'); me.from_pydata(v.tolist(), [], f[:, ::-1].tolist()); ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob)
        sm = ob.modifiers.new('s', 'SMOOTH'); sm.factor = .5; sm.iterations = 3; de = ob.modifiers.new('d', 'DECIMATE'); de.ratio = min(1, tris / max(1, len(f))); de.use_symmetry = s.meta.get('sym', True); de.symmetry_axis = 'X'; tr = ob.modifiers.new('t', 'TRIANGULATE')
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.array([q.co[:] for q in ev.vertices]); f = np.array([q.vertices[:] for q in ev.polygons]); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
        dense = np.array(dn_)
        for _ in range(3): v = v - s.grad(v) * np.clip(s.field(v), -h, h)[:, None] * .9
        fc = lambda: np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); fn = fc(); N = s.grad(v, .012)
        if (fn * N[f].mean(1)).sum() < 0: f = f[:, ::-1]; fn = -fn
        if s.meta.pop('crisp', 1): # more triangles only where two colours meet, so that borders are clean lines
            cc = s.tones(v, N)[0]
            for _ in range(2):
                E = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, iv = np.unique(E, axis=0, return_inverse=True); iv = iv.reshape(-1).reshape(3, -1).T; cut = (np.abs(cc[u[:, 0]] - cc[u[:, 1]]).max(1) > .09) & (np.linalg.norm(v[u[:, 0]] - v[u[:, 1]], axis=1) > h * 1.2)
                if not cut.any(): break
                nid = np.full(len(u), -1); nid[cut] = len(v) + np.arange(cut.sum()); nv = (v[u[cut, 0]] + v[u[cut, 1]]) / 2; nv = nv - s.grad(nv) * np.clip(s.field(nv), -h, h)[:, None]; nn = s.grad(nv, .012); cc = np.vstack([cc, s.tones(nv, nn)[0]]); v = np.vstack([v, nv]); N = np.vstack([N, nn]); out = []
                for t, e in zip(f.tolist(), nid[iv].tolist()):
                    q = [t[0], e[0], t[1], e[1], t[2], e[2]]; m = (e[0] >= 0) + (e[1] >= 0) + (e[2] >= 0)
                    if m == 0: out.append(t)
                    elif m == 3: out += [[t[0], e[0], e[2]], [e[0], t[1], e[1]], [e[2], e[1], t[2]], [e[0], e[1], e[2]]]
                    else:
                        q = [x for x in q if x >= 0]
                        if m == 1: i = next(i for i, x in enumerate(q) if x in e); out += [[q[i], q[(i + 1) % 4], q[(i + 2) % 4]], [q[i], q[(i + 2) % 4], q[(i + 3) % 4]]]
                        else: i = next(i for i in range(5) if q[i] in e and q[(i + 2) % 5] in e and q[(i + 1) % 5] in t); out += [[q[i], q[(i + 1) % 5], q[(i + 2) % 5]], [q[i], q[(i + 2) % 5], q[(i + 3) % 5]], [q[i], q[(i + 3) % 5], q[(i + 4) % 5]]]
                f = np.array(out); fn = fc()
        ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-9; f, fn, ar = f[ok], fn[ok], ar[ok]; fn = unit(fn); bn = [b[0] for b in s.bones]; d, D = s.field(v, True); W = np.zeros((len(v), len(bn))); dm = np.min([x[0] for x, p in zip(D, s.prims) if not p.sub], 0)
        for (di, t), p in zip(D, s.prims):
            if p.sub: continue
            w = np.exp(-(di - dm) / ws); m = len(p.bones)
            if m == 1: W[:, bn.index(p.bones[0])] += w
            else:
                u = t * (m - 1); i = np.minimum(u.astype(int), m - 2); fr = ss(0, 1, u - i)
                for j, b in enumerate(p.bones): W[:, bn.index(b)] += w * (np.where(i == j, 1 - fr, 0) + np.where(i + 1 == j, fr, 0))
        C, G = s.tones(v, N); C = snap(C, None, s.meta.pop('tones', 12)); s.M.insert(0, dict(v=v, f=f, c=C, w=W, g=G * 0, m=s.matter(D, dm)))
        q = dense[random.Random(1).sample(range(len(dense)), min(3500, len(dense)))]
        for _ in range(2): q = q - s.grad(q) * np.clip(s.field(q), -h, h)[:, None]
        n = s.grad(q, .012); s.G0 = dict(v=q, n=n, c=snap(s.tones(q, n)[0], None, 12)); return s
    def matter(s, D, dm): P = [p for p in s.prims]; d = np.stack([np.where(p.sub, 1e3, x[0]) if p.sub else x[0] for x, p in zip(D, P)], 1); return np.array([MATS[p.mat] for p in P])[d.argmin(1)]
    def tones(s, P, N):
        d, D = s.field(P, True); dm = np.min([x[0] for x, p in zip(D, s.prims) if not p.sub], 0); C = np.zeros((len(P), 3)); CW = np.zeros(len(P)); G = np.zeros(len(P)); m = (s.uz[0] + s.uz[1]) / 2; up = ss(m - .06, m + .06, N[:, 2])
        for (di, t), p in zip(D, s.prims):
            if p.sub: continue
            cw = np.exp(-(di - dm) / .004); a = p.col if p.col is not None else s.col; b = p.under if p.col is not None else s.under; C += cw[:, None] * mix(b, a, up); CW += cw; G += cw * p.glow
        C /= CW[:, None]; G /= CW
        for fnp in s.paints:
            C = fnp(P, N, C)
            if isinstance(C, tuple): C, g2 = C; G = np.maximum(G, g2)
        return np.clip(C, 0, 1), G
    # -- everything that is not skin
    def mesh(s, v, f, bone, col, mat='skin', glow=0, n=None, both=False, w=None, smooth=True):
        v = np.array(v, float); f = np.array([t for q in f for t in ([q] if len(q) == 3 else [(q[0], q[1], q[2]), (q[0], q[2], q[3])])], int)
        if not smooth: v = v[f.reshape(-1)]; col = np.array(col)[f.reshape(-1)] if np.ndim(col) == 2 else col; w = None if w is None else w[f.reshape(-1)]; glow = np.asarray(glow)[f.reshape(-1)] if np.ndim(glow) else glow; f = np.arange(len(v)).reshape(-1, 3); n = None
        if n is None:
            fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v); [np.add.at(n, f[:, i], fn) for i in range(3)]; n = unit(n)
        C = np.array([hx(c) for c in col]) if isinstance(col, list) else np.tile(hx(col), (len(v), 1)) if isinstance(col, str) or np.ndim(col) == 1 else np.array(col); bn = [b[0] for b in s.bones]; W = np.zeros((len(v), len(bn)))
        if w is None: W[:, bn.index(bone)] = 1
        else:
            for j, b in enumerate(bone): W[:, bn.index(b)] += w[:, j]
        g = np.full(len(v), glow, float) if np.isscalar(glow) else np.array(glow, float); s.M.append(dict(v=v, f=f, c=C, w=W, g=g * (mat == 'eye'), m=np.full(len(v), MATS[mat])))
        if both:
            b2 = swap(bone) if isinstance(bone, str) else [swap(b) for b in bone]; s.mesh(v * (-1, 1, 1), f[:, ::-1], b2, C, mat, glow, np.array(n) * (-1, 1, 1), False, w)
        return s
    def tube(s, bone, pts, rad, col, tip=None, seg=8, n=10, mat='bone', glow=0, both=False, flat=1, ridge=0, shape=None):
        rm = max(rad); seg = min(seg, 5 if rm < .005 else 7 if rm < .012 else 10 if rm < .03 else 14)
        c = curve(np.hstack([np.array(pts, float), np.interp(np.linspace(0, 1, len(pts)), np.linspace(0, 1, len(rad)), rad)[:, None]]), n); p, r = c[:, :3], np.maximum(c[:, 3], .0015); T = unit(np.gradient(p, axis=0)); u = unit(np.cross(T[0], (0, 0, 1) if abs(T[0][2]) < .9 else (0, 1, 0))); V, C, Nn, tt = [], [], [], []; a_, b_ = hx(col), hx(col if tip is None else tip)
        for i in range(n):
            u = unit(u - T[i] * (u @ T[i])); w = np.cross(T[i], u); rr = r[i] * (1 + ridge * math.sin(i * 2.6))
            for j in range(seg): a = j / seg * math.tau; o = u * math.cos(a) + w * math.sin(a) * flat; V.append(p[i] + o * rr); Nn.append(unit(u * math.cos(a) * flat + w * math.sin(a))); C.append(mix(a_, b_, i / (n - 1))); tt.append(i / (n - 1))
        F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]; k = len(V); V.append(p[-1] + T[-1] * r[-1] * .8); Nn.append(T[-1]); C.append(b_); tt.append(1); F += [((n - 1) * seg + j, (n - 1) * seg + (j + 1) % seg, k) for j in range(seg)]
        w = s._along(bone, np.array(tt)); g = glow if np.isscalar(glow) else np.interp(tt, np.linspace(0, 1, len(glow)), glow); return s.mesh(V, F, bone, np.array(C), mat, g, Nn, both, w)
    def _along(s, bone, t):
        if isinstance(bone, str): return None
        m = len(bone); u = np.clip(t, 0, 1) * (m - 1); i = np.minimum(u.astype(int), m - 2); fr = u - i; w = np.zeros((len(t), m)); r = np.arange(len(t)); w[r, i] += 1 - fr; w[r, i + 1] += fr; return w
    SH = {'leaf': lambda u: np.sin(math.pi * np.minimum(1, u * .94 + .04)) ** .8, 'blade': lambda u: (1 - u) ** .8 * ss(-.3, .25, u), 'feather': lambda u: np.sqrt(np.clip(np.sin(math.pi * (u * .86 + .13)), 0, 1)) * ss(1.04, .82, u) * ss(-.1, .2, u) + .02, 'petal': lambda u: np.sin(math.pi * np.minimum(1, u * .72 + .06)) ** .75 * np.sqrt(np.clip(1 - u ** 8, 0, 1)), 'fan': lambda u: .1 + .9 * ss(0, 1, u) ** .7, 'round': lambda u: np.sqrt(np.clip(1 - (2 * u - 1) ** 2, 0, 1)) * .95 + .02, 'ear': lambda u: np.sin(math.pi * np.minimum(1, u * .68 + .3)) ** .9 * np.sqrt(np.clip(1 - u ** 4, 0, 1)), 'fur': lambda u: (1 - u ** 1.6) * .9 + .02}
    def card(s, bone, a, b, w, col, tip=None, up=(0, 0, 1), curl=.0, cup=.15, shape='leaf', nu=6, nv=2, mid=None, mat='leaf', glow=0, both=False, nrm=None, wav=0, fray=0, thick=0, rays=0, bend=None):
        nu = min(nu, 6); nv = min(nv, 3)
        """a leaf, feather, fin, petal, ear or tuft: from a to b, w wide, facing up"""
        a, b = A(*a), A(*b); d = b - a; L = np.linalg.norm(d); d /= L; sd = np.cross(d, A(*up)); sd = unit(sd) if np.linalg.norm(sd) > 1e-4 else A(1, 0, 0); nn = np.cross(sd, d); U = np.linspace(0, 1, nu + 1); X = np.linspace(-1, 1, 2 * nv + 1); W = Beast.SH[shape](U) * w * .5; V, C, tt = [], [], []; c0, c1 = hx(col), hx(col if tip is None else tip); cm = None if mid is None else hx(mid)
        for i, u in enumerate(U):
            base = a + d * L * u + nn * curl * L * u * u if bend is None else curve([a, bend, b], nu + 1)[i]
            for j, x in enumerate(X):
                fr_ = (1 - fray * abs(x) * (i % 2)) if fray else 1; e = u ** 2 * L * (-.22 * x * x) if shape == 'fan' else 0; V.append(base + sd * W[i] * x * fr_ + nn * (cup * W[i] * x * x * 2 + wav * w * math.sin(u * 8 + x * 2) * abs(x)) + d * e); c = mix(c0, c1, u); c = c if cm is None else mix(cm, c, min(1, abs(x) * 1.6 + u * .3)); c = c * (1 - .16 * (j % 2)) if rays else c; C.append(c); tt.append(u)
        m = len(X); F = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(nu) for j in range(m - 1)]; tt = np.array(tt); g = glow if np.isscalar(glow) else np.interp(tt, np.linspace(0, 1, len(glow)), glow); N = None if nrm is None else np.tile(unit(A(*nrm)), (len(V), 1)) * .75
        if nrm is not None:
            v = np.array(V); f = np.array([(q[0], q[1], q[2]) for q in F] + [(q[0], q[2], q[3]) for q in F]); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v); [np.add.at(n, f[:, i], fn) for i in range(3)]; n = unit(n); n = n * np.sign((n * N).sum(1) + 1e-9)[:, None]; N = unit(N + n * .35)
        return s.mesh(V, F, bone, np.array(C), mat, g, N, both, s._along(bone, tt))
    def ball(s, bone, c, r, col, mat='skin', seg=10, glow=0, both=False, rot=(0, 0, 0), cap=1., col2=None, axis=2):
        seg = min(max(seg, 6), 8 if np.max(r) < .008 else 16)
        r = A(*((r,) * 3 if np.isscalar(r) else r)); rg = max(3, int(seg * .55)); R = rotm(*rot); V, F, N, C = [], [], [], []
        for i in range(rg + 1):
            a = i / rg * math.pi * cap
            for j in range(seg): b = j / seg * math.tau; o = A(math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a)); V.append(A(*c) + R @ (o * r)); N.append(unit(R @ (o / r))); C.append(mix(hx(col if col2 is None else col2), hx(col), ss(-.6, .3, N[-1][2])))
        for i in range(rg):
            for j in range(seg): q = (i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg); F.append(q)
        return s.mesh(V, F, bone, np.array(C), mat, glow, N, both)
    def eye(s, bone, c, r, look, iris='#d08a2a', lid=None, slit=0, both=True, white=None, seg=14, pupil=.5, lidup=.5):
        seg = 20; r = r * 1.05
        """an eyeball that knows where it looks: rings of pupil, iris and dark rim, with a lid that can blink"""
        c = A(*c); f = unit(A(*look)); u = unit(np.cross(A(0, 0, 1), f)); w = np.cross(f, u); V, F, N, C = [], [], [], []; ir = hx(iris); dk = hx('#120d10')
        rings = [(0, dk), (.18 + pupil * .36, dk), (.2 + pupil * .36, ir * .8), (.62, ir), (.8, ir * 1.12), (.82, dk), (.88, dk), (.9, hx(white)), (1.75, hx(white))] if white else [(0, dk), (.22 + pupil * .42, dk), (.24 + pupil * .42, ir), (1.0, ir), (1.02, dk), (1.75, dk)]
        for a, cc in rings:
            for j in range(seg): b = j / seg * math.tau; sx = (.42 if slit and 0 < a < .5 else 1); o = f * math.cos(a) + (u * math.cos(b) * sx + w * math.sin(b)) * math.sin(a); V.append(c + o * r); N.append(o); C.append(np.clip(cc, 0, 1))
        for i in range(len(rings) - 1):
            for j in range(seg): F.append((i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg))
        s.mesh(V, F, bone, np.array(C), 'eye', 0, N, both); g = f * .8 + w * .5 + u * -.22; g = unit(g); gu = unit(np.cross(g, w)); gw = np.cross(g, gu); s.mesh([c + (g * 1.04 + (gu * math.cos(t) + gw * math.sin(t)) * .2) * r for t in np.linspace(0, 5.5, 8)], [(0, i, i + 1) for i in range(1, 7)], bone, '#ffffff', 'eye', 1, None, both)
        if lid is not None: # half a shell, resting back over the eye
            lb = 'lid' + ('L' if c[0] >= 0 else 'R') if both else 'lid'
            if not any(b[0] == lb for b in s.bones): s.bone(lb, bone, c, both)
            V, F, N = [], [], []; R = r * 1.1; m = 15; e0 = lidup
            for i in range(7):
                el = e0 + (i / 6) * (2.5 - e0)
                for j in range(m): az = (j / (m - 1) - .5) * math.pi; o = u * math.sin(az) + math.cos(az) * (f * math.cos(el) + w * math.sin(el)); V.append(c + o * R); N.append(o)
            F = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(6) for j in range(m - 1)]; s.mesh(V, F, lb, hx(lid), 'skin', 0, N, both); s.meta['lidax'] = [round(float(q), 3) for q in (u[0], u[2], -u[1])]
        return s
    def spots(s, ids): # where an element can grow later: points along the back, head and tail, each with its bone
        if hasattr(s, 'G0'): P, N = s.G0['v'], s.G0['n']
        else: P = s.M[0]['v']; c = P.mean(0); N = unit(P - c)
        ok = np.where(N[:, 2] > .45)[0]; ok = ok if len(ok) > 30 else np.arange(len(P)); sz = np.ptp(P[ok], 0).max(); L = []; score = P[ok, 2] / (np.ptp(P[ok, 2]) + 1e-6) * .35 - np.abs(P[ok, 0]) / sz * 1.2; o = ok[np.argsort(-score)]
        for q in o:
            if all(np.linalg.norm(P[q] - P[x]) > sz * .085 for x in L): L.append(q)
            if len(L) >= 22: break
        V, W = s.M[0]['v'], s.M[0]['w']; out = []
        for q in L: b = int(W[np.linalg.norm(V - P[q], axis=1).argmin()].argmax()); out += [round(float(x), 4) for x in (P[q][0], P[q][2], -P[q][1], N[q][0], N[q][2], -N[q][1])] + [b]
        return out
    # -- out: x, z, -y (y up, facing +z)
    def done(s):
        F = []; b = 0
        for m in s.M: m['w'] = np.pad(m['w'], ((0, 0), (0, len(s.bones) - m['w'].shape[1]))); F.append(m['f'] + b); b += len(m['v'])
        v, W, c, g, mt = (np.concatenate([m[k] for m in s.M]) for k in 'vwcgm'); f = np.concatenate(F); s.v, s.f = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1), f
        l = c.mean(1, keepdims=True); c = np.clip(l + (c - l) * 1.16, 0, 1); q = np.round(c * 42).astype(int); pal, k = np.unique(q, axis=0, return_inverse=True); k = k.reshape(-1)
        if len(pal) > 255: q = np.round(c * 14).astype(int); pal, k = np.unique(q, axis=0, return_inverse=True); k = k.reshape(-1); pal = pal * 3
        assert len(pal) <= 256, (s.name, len(pal))
        i4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, i4, 1); w4 /= w4.sum(1, keepdims=True); w8 = np.round(w4 * 255); w8[:, 0] += 255 - w8.sum(1)
        sc = float(np.abs(s.v).max()); b64 = lambda a, t: base64.b64encode(np.asarray(a).astype(t).tobytes()).decode(); ids = {q[0]: i for i, q in enumerate(s.bones)}
        s.data = dict(s=round(sc, 5), p=b64(np.round(s.v / sc * 32767), '<i2'), b=b64(i4, 'u1'), w=b64(w8, 'u1'), i=b64(f.reshape(-1), '<u2'), k=b64(k, 'u1'), q=''.join('%02x%02x%02x' % tuple(int(round(z * 255 / 42)) for z in r) for r in pal), g=b64(np.round(np.clip(g, 0, 1) * 255), 'u1'), m=b64(mt, 'u1'), a=s.spots(ids), j=[[q[0], ids[q[1]] if q[1] else -1, round(q[2][0], 4), round(q[2][2], 4), round(-q[2][1], 4)] for q in s.bones], r=s.meta)
        me = bpy.data.meshes.new('l'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('l', me); bpy.context.collection.objects.link(ob); wd = ob.modifiers.new('w', 'WELD'); wd.merge_threshold = sc * .012; de = ob.modifiers.new('d', 'DECIMATE'); de.ratio = min(1, 1900 / len(f)); ob.modifiers.new('t', 'TRIANGULATE'); ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); lv = np.array([q.co[:] for q in ev.vertices]); lf = np.array([q.vertices[:] for q in ev.polygons]); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me) # a light copy for far away
        nr = np.concatenate([((lv[i:i + 400, None] - v[None]) ** 2).sum(2).argmin(1) for i in range(0, len(lv), 400)]); s.data['l'] = dict(p=b64(np.round(np.stack([lv[:, 0], lv[:, 2], -lv[:, 1]], 1) / sc * 32767), '<i2'), b=b64(i4[nr], 'u1'), w=b64(w8[nr], 'u1'), i=b64(lf.reshape(-1), '<u2'), k=b64(k[nr], 'u1'), g=b64(np.round(np.clip(g[nr], 0, 1) * 255), 'u1'), m=b64(mt[nr], 'u1'))
        print('%-13s %5d tris %5d verts %2d bones %3d tones' % (s.name, len(f), len(v), len(s.bones), len(pal)), flush=True); return s
def write(fn, L):
    p = os.path.join(JS, fn); open(p, 'w').write('window.TWBEASTS=Object.assign(window.TWBEASTS||{},' + json.dumps({b.name: b.data for b in L}, separators=(',', ':')) + ');\n'); print(fn, os.path.getsize(p) // 1024, 'KB')
