"""One unbroken skin on real bones: the proportions of real animals, melted together, with a face that is built, not drawn:
a jaw that opens, lips, gums, tongue and teeth, a nose with nostrils, and eyeballs between two lids.  Models face -Y, Z up, metres."""
from plush import patch, below, tint, spots, back, lock, horn, tail as tail_, ear as ear_
from facet import *
class Slab(Prim): # the gap between two jaws: everything ahead of the corner, between two curved lips
    def __init__(s, at, line, gap, fc, R, lo, hi): s.g = at, line, gap, fc, R; s.lo, s.hi = lo, hi
    def local(s, P): c, F, U = s.g[0]; q = (P - c) / s.g[4]; return q[:, 0], q @ F, q @ U
    def d(s, P):
        _, line, gap, fc, R = s.g; x, f, u = s.local(P); t = gap * np.sqrt(np.clip((f - fc) / .45, 0, 1)); return np.maximum(np.abs(u - line(x, f)) - t, (fc - f)) * R * .85, None
    def flip(s): return s
def lump(b, bone, make, res=40, tris=420, mat='wet', both=False): # a small part sculpted by itself, finely
    m = Beast('part', '#888888', None, mat, .01); make(m); m.meta['keep'] = 1.; m.meta['sym'] = False; m.skin(tris, res); q = m.M[0]; b.mesh(q['v'], q['f'], bone, q['c'], mat, both=both); return b
class Sk(Fauna):
    hoofcol = None
    def __init__(s, name, col, k=.05, mat='fur'): Fauna.__init__(s, name); Beast.__init__(s, name, col, col, mat, k); s.uz = (-3, -2); s.posts = []
    def trunk(s, st, w, k=.02, **_): # (y, z, half width, half height, tilt)
        s.D = max(q[3] for q in st) * 2; s.limb([max(d, key=d.get) if isinstance(d, dict) else d for d in w], [(0, q[0], q[1]) for q in st], [(q[2], q[3]) for q in st], n=len(st) * 4 - 3, k=k); o = sorted((q[0], q[1]) for q in st); s.axis = [q[0] for q in o], [q[1] for q in o]; return s
    def limbs(s, st, w, col=None, both=True, k=None, **_): # (point, half width, ahead, behind)
        P = [A(*p) + A(0, (rb - rf) * .5, 0) for p, rx, rf, rb in st]; R = [(rx * 1.04, (rf + rb) * .52) for p, rx, rf, rb in st]; s.limb([max(d, key=d.get) if isinstance(d, dict) else d for d in w], P, R, n=len(P) * 4 - 3, k=k or s.D * .13, both=both, col=None); return s
    def paw(s, bone, p, w, L, h, col=None, claw=None, n=0, both=True): p = A(*p); s.ell(bone, (p[0], p[1] - L * .3, h * .95), (w * 1.12, L * .78, h * 1.35), k=h * 1.1, both=both); s.floor = max(s.floor, h * 4); return s
    def hoof(s, bone, p, w, L, h, col, both=True): p = A(*p); s.limb(bone, [p, (p[0], p[1] - L * .16, h * .35)], [(w * .95, L * .55), (w * 1.18, L * .74)], k=h * .5, both=both); s.floor = h * 2; s.hoofcol = col, h * 1.3; return s
    def tail(s, pts, rad, k=.04, m=4, bone='hips', col=None): return tail_(s, [(0, *p) if len(p) == 2 else p for p in pts], rad, col=col, n=m, k=k, bone=bone)
    # ------------------------------------------------ the head, in units of the skull's radius
    def skull(s, c, R, drop=.2, wide=.95, tall=.95, muz=1., base=(.62, .6), tip=(.36, .34), sz=-.22, jaw=.85, chin=(.3, .2), under=.12, line=.02, curl=.16, gap=.07, corner=.55, cheek=1., puff=0., bridge=.0, mcol=None, jcol=None, lip='#4a2a2c', inside='#7c2430', k=.3):
        """muz = how far the face reaches past the skull; base, tip = half width and height of the muzzle at the eyes and at the nose; corner = where the mouth ends; curl = how far it turns up there; gap = how open it rests"""
        c = A(*c); cs, sn = math.cos(drop), math.sin(drop); F, U = A(0, -cs, -sn), A(0, -sn, cs); at = lambda x, f, u: c + A(x * R, 0, 0) + F * f * R + U * u * R; s.at = at; s.dr = lambda x, f, u: A(x, 0, 0) + F * f + U * u; s.F, s.U, s.R, s.hc, s.nk = F, U, R, c, c; rot = (drop, 0, 0); end = 1 + muz; s.end = end; s.b_at = at
        s.bone('jaw', 'head', at(0, corner - .35, sz - .1)); s.ell('head', c, (R * wide, R, R * tall), rot, k=R * .35)
        s.ce = 0; cheek and s.ell('head', at(.4 * wide * cheek, .3, -.22), (R * .5 * cheek, R * .6, R * .5), rot, k=R * .3, both=True)
        ut = sz + tip[1] * .75 # the top half: skull to nose
        s.limb(['head'] * 4, [at(0, .2, .05), at(0, .75, ut * .5 + bridge * .6), at(0, 1 + muz * .45, ut + bridge * .5), at(0, end - tip[0] * .7, ut)], [(R * base[0] * 1.1, R * base[1] * 1.15), (R * base[0], R * base[1]), (R * (base[0] * .4 + tip[0] * .6), R * (base[1] * .4 + tip[1] * .6)), (R * tip[0], R * tip[1])], k=R * k, col=mcol)
        puff and s.ell('head', at(tip[0] * .55, end - tip[0] * .8, sz + tip[1] * .42), (R * puff, R * puff * 1.1, R * puff * .8), rot, k=R * .1, both=True, col=mcol)
        je = end - under; s.limb(['head', 'jaw', 'jaw'], [at(0, .1, sz - .25), at(0, .2 + (je - .2) * .5, sz - chin[1] * .95), at(0, je - chin[0] * .8, sz - chin[1] * .7)], [(R * base[0] * .95 * jaw, R * chin[1] * 1.4), (R * (base[0] * .55 + chin[0] * .5) * jaw, R * chin[1] * 1.15), (R * chin[0], R * chin[1])], k=R * .16, col=jcol)
        lift = lambda x, f: sz + curl * np.clip((corner + .75 - f) / .75, 0, 1.4) ** 2 + line * np.sin((f - corner) * 5); s.lift = lift; s.sz, s.corner, s.gap = sz, corner, gap
        S = Slab((c, F, U), lift, gap, corner, R, at(-3, corner - .2, -3) * 0 - 9, A(9, 9, 9)); s.slab = S; s.solid = None
        def cut(P, N, K): # skin stops at the lips: inside is gum
            d = S.d(P)[0]; w = s.whole(P); return mix(mix(K, hx(lip), 0 * w), hx(inside), ss(.03 * R, .015 * R, np.abs(d)) * ss(-.045 * R, -.075 * R, w))
        s.cut = cut; s.addslab = lambda: s.add(S, 'head', k=.03 * R, sub=True); return s
    def whole(s, P): # how deep a point lies in the head before the mouth was cut
        q = s.prims; s.prims = [p for p in q if not isinstance(p, Slab)]; d = s.field(P); s.prims = q; return d
    def edge(s, a, dz=0, inset=0.): # a point on the lips, a = angle round the mouth from the front; measured on the uncut head
        q = s.prims; s.prims = [p for p in q if not isinstance(p, Slab)]; o = s.corner + .03
        x = math.sin(a) * 1.; k = math.cos(a); T = np.linspace(0, s.end + .4 - o, 260); ln = np.stack([s.at(t * x, o + t * k, 0) + s.U * s.R * (s.lift(0, o + t * k) + dz) for t in T]); d = s.field(ln); i = np.where((d[:-1] < -inset * s.R) & (d[1:] >= -inset * s.R))[0]; i = i[-1] if len(i) else 1; s.prims = q; return ln[i], unit(s.dr(x, k, 0)), T[i] * k + o
    def sweep(s, n, a1, dz, inset): # evenly spaced places round the arch
        P = [s.edge(a, dz, inset) for a in np.linspace(-a1, a1, 61)]; p = np.array([q[0] for q in P]); L = np.append(0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))); t = np.linspace(0, L[-1], n); v = np.stack([np.interp(t, L, p[:, i]) for i in range(3)], 1); tan = unit(np.gradient(v, axis=0)); return v, tan, L[-1]
    def tooth(s, bone, p, tan, h, w, kind, col='#fffaf0', th=.6): # h along the skull's up; negative hangs down
        o = unit(np.cross(tan, s.U)); up = s.U * np.sign(h); H = abs(h); prof = {'flat': ((-.35, .92), (0, 1), (.55, 1), (.88, .9), (1, .6)), 'sharp': ((-.35, 1), (0, 1), (.35, .8), (.7, .44), (1, .06))}[kind]; n = 8; G = []
        for t, r in prof: G.append([p + up * H * t + tan * w * .5 * r * np.sign(math.cos(a)) * abs(math.cos(a)) ** .6 + o * w * .5 * th * r * np.sign(math.sin(a)) * abs(math.sin(a)) ** .6 for a in np.linspace(0, math.tau, n, endpoint=False)])
        V = [q for g in G for q in g]; F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(G) - 1) for j in range(n)] + [tuple((len(G) - 1) * n + j for j in (0, k, k + 1)) for k in range(1, n - 1)]; c = np.mean(V, 0); q = F[0]; nr = np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]); F = F if nr @ (V[q[0]] + V[q[2]] - 2 * c) > 0 else [f[::-1] for f in F]; s.mesh(V, F, bone, col, 'eye')
    def teeth(s, n=(12, 10), kind='flat', a1=1.25, h=(.17, .15), fang=None, col='#fffaf0', inset=.09, tongue='#e0707c'):
        """fang = (place counted from the middle, length) for top and bottom"""
        for up, m, H in ((1, n[0], h[0]), (0, n[1], h[1])):
            if not m: continue
            v, tan, L = s.sweep(m, a1 * (1 if up else .96), s.gap * (.9 if up else -.9), inset + (0 if up else .035)); w = L / max(1, m - 1) * .97
            for i in range(m):
                j = abs(i - (m - 1) / 2); big = fang and abs(j - fang[0][0] - (0 if up else -1)) < .3 and (up or fang[1][1]); e = 1 - .45 * (j / (m / 2)) ** 3; s.tooth('head' if up else 'jaw', v[i], tan[i], (-1 if up else 1) * s.R * ((fang[0][1] if up else fang[1][1]) if big else H * e), w * (1.25 if big else 1), 'sharp' if big else kind, col)
        f0, f1 = s.corner - .05, s.end - .32; m = (f0 + f1) / 2; tongue and s.ball('jaw', s.at(0, m, s.sz - s.gap * .9), (s.R * .26, s.R * (f1 - f0) * .5, s.R * s.gap * 1.2), tongue, 'wet', 14, rot=(math.atan2(-s.F[2], -s.F[1]), 0, 0)); return s
    def nosepad(s, w=.34, h=.26, L=.24, u=.1, col='#241a1e', out=.3, f=None): # a triangle of leather with two comma nostrils and the groove below
        R = s.R; p, n = s.edge2(u if f is None else f); rot = (math.atan2(-s.F[2], -s.F[1]) - .2, 0, 0); q = lambda x, f, z: p + A(x * R, 0, 0) + s.F * f * R + s.U * z * R
        def make(m):
            m.ell('root', q(w * .24, -L * .1, h * .1), (w * .3 * R, L * .62 * R, h * .42 * R), rot, k=.09 * R, both=True); m.ell('root', q(0, L * .1, h * .02), (w * .28 * R, L * .52 * R, h * .46 * R), rot, k=.08 * R); m.ell('root', q(0, L * .0, -h * .38), (w * .13 * R, L * .4 * R, h * .32 * R), rot, k=.07 * R)
            m.ell('root', q(w * .23, L * .5, h * .02), (w * .1 * R, L * .3 * R, h * .16 * R), rot, k=.02 * R, both=True, sub=True); m.ell('root', q(w * .42, L * .22, -h * .06), (w * .16 * R, L * .2 * R, h * .06 * R), rot, k=.02 * R, both=True, sub=True); m.col = hx(col); m.under = hx(col); m.paint(lambda P, N, K: mix(K, K * .25, ss(0, .02 * R, -m_whole(m, P) - .01 * R)))
        lump(s, 'head', make, 46, 520); return s
    def edge2(s, u): # the front of the face at height u
        o = s.at(0, s.end - .9, u); return s.hit(o, s.F, 3 * s.R)
    def nostril(s, x, u, r, col='#3a2226', f=.9): # an open hole, for soft noses
        p, n = s.hit(s.at(x * .6, s.end - .5, u), s.dr(x * f, 1, .25), 3 * s.R); s.ball('head', p - n * r * s.R * .1, (r * s.R * .62, r * s.R * .3, r * s.R), col, 'wet', 12, both=True, rot=(.3, 0, -.5)); return s
    def lips(s, r=.021, col='#4a2a2c', a1=1.55, n=33): # a soft rim along both lips, so that the edge of the mouth is clean
        for sg, bn in ((1, 'head'), (-1, 'jaw')):
            P, f_ = [], []
            for a in np.linspace(-a1, a1, n):
                p, _, f = s.edge(a, 0, .02); t = s.gap * math.sqrt(min(1, max(0, (f - s.corner) / .45))); p, _, f = s.edge(a, sg * (t + r * .3), .02); P.append(p); f_.append(f)
            for m_ in range(2): P = [P[0]] + [(P[i - 1] + P[i] * 2 + P[i + 1]) / 4 for i in range(1, n - 1)] + [P[-1]]
            P = np.array(P); T = unit(np.gradient(P, axis=0)); V, N, W = [], [], []; m = 6
            for i in range(n):
                o = unit(np.cross(T[i], s.U)); q = s.R * r * (.45 + .55 * min(1, min(i, n - 1 - i) / 4)); w = float(ss(s.corner - .45, s.corner + .25, f_[i])) if bn == 'jaw' else 0
                for j in range(m): a = j / m * math.tau; d = o * math.cos(a) + s.U * math.sin(a); V.append(P[i] + d * q); N.append(d); W.append((1 - w, w))
            F = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)]; q = F[0]; nr = np.cross(np.array(V[q[1]]) - V[q[0]], np.array(V[q[2]]) - V[q[0]]); F = F if nr @ (N[q[0]] + N[q[1]]) > 0 else [x[::-1] for x in F]; s.mesh(V, F, ['head', 'jaw'], col, 'wet', n=np.array(N), w=np.array(W))
        return s
    def loft(s, rings, w, col, both=False, **_): # smooth panels: points are shared wherever the colour is the same
        m, n = len(rings), len(rings[0]); v = np.concatenate([P2(r) for r in rings]); F = [((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j), col(i, j)) for i in range(m - 1) for j in range(n)] + [(tuple((m - 1) * n + j for j in (0, k, k + 1)), col(m - 2, 0)) for k in range(1, n - 1)]
        c = v.mean(0); vol = sum(np.dot(v[q[0]] - c, np.cross(v[q[i]] - c, v[q[i + 1]] - c)) for q, _ in F for i in range(1, len(q) - 1)); F = F if vol > 0 else [(q[::-1], k) for q, k in F]; N = np.zeros_like(v)
        for q, _ in F:
            for i in range(1, len(q) - 1): t = [q[0], q[i], q[i + 1]]; N[t] += np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]])
        for k in dict.fromkeys(k for _, k in F): G = [q for q, x in F if x == k]; ix = sorted({i for q in G for i in q}); at = {i: j for j, i in enumerate(ix)}; s.mesh(v[ix], [tuple(at[i] for i in q) for q in G], w[0], k, 'fur', n=unit(N[ix]), both=both)
        return s
    def band(s, P, w, col, off=.004, both=True, taper=(.25, 0.), m=22, o=None, bone=None): # a marking with a clean edge: P = directions (y, angle from the top) on the body, or free points to be laid on the skin
        zc = lambda y: np.interp(y, *s.axis); L = curve([(*p, 0) if len(p) == 2 else p for p in P], m); X, N = [], []
        for y, a, _ in L: p, n = s.hit((0, y, zc(y)), (math.sin(a), 0, math.cos(a)), .8); X.append(p); N.append(n)
        X, N = np.array(X), np.array(N); return s.lay(X, N, w, col, off, both, taper)
    def lay(s, X, N, w, col, off=.004, both=True, taper=(.25, 0.), flat=False):
        m = len(X); T = unit(np.gradient(X, axis=0)); V, Q = [], []
        for i in range(m):
            u = i / (m - 1); k = min(1, taper[0] + (1 - taper[0]) * u * 4) * min(1, taper[1] + (1 - taper[1]) * ((1 - u) * 1.7) ** .8); sd = unit(np.cross(N[i], T[i]))
            for e in (-1, -.5, 0, .5, 1): V.append(X[i] + sd * e * w * .5 * max(k, .03) + N[i] * .02)
        V = np.array(V); g = s.grad(V, .01); V = V - g * (s.field(V) - off)[:, None]; g = s.grad(V, .01); F = [(i * 5 + j, i * 5 + j + 1, (i + 1) * 5 + j + 1, (i + 1) * 5 + j) for i in range(m - 1) for j in range(4)]; q = F[0]; F = F if np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]) @ g[0] > 0 else [x[::-1] for x in F]
        M = s.M[0]; near = np.array([np.linalg.norm(M['v'] - p, axis=1).argmin() for p in V]); W = np.pad(M['w'], ((0, 0), (0, len(s.bones) - M['w'].shape[1])))[near]; bn = [b[0] for b in s.bones]; s.mesh(V, F, bn, col, 'fur', n=g, both=both, w=W); return s
    def mark(s, P, w, col, off=.004, taper=(.3, 0.), m=14, both=True): # a marking on the head: P = directions (x, f, u) from the middle of the skull
        L = curve(P, m); H = [s.hit(s.at(0, 0, 0), s.dr(*d), 3 * s.R) for d in L]; return s.lay(np.array([h[0] for h in H]), np.array([h[1] for h in H]), w * s.R, col, off, both, taper)
    def ears2(s, p, d, h, w, col, inner, **k): # cupped ears rooted in the skull; p = direction
        q, n = s.hit(s.at(0, 0, 0), s.dr(*p), 3 * s.R); q = q - n * s.R * .12 - s.hc; return s.ear((q[0] / s.R, q @ s.F / s.R, q @ s.U / s.R), d, h, w, col, inner, **k)
    def eyes2(s, e=(.62, .62, .32), r=.24, iris='#5a9a3a', lid=None, white='#fdfaf2', lidup=.62, low=.55, pupil=.5, slit=0, look=(.42, .9, .04), sink=.62, lowcol=None, brow=None):
        R = s.R; p, n = s.hit(s.at(0, .05, 0), s.dr(*e), 4 * R); lk = unit(n * .55 + unit(s.dr(*look)) * .6); lid = lid if lid is not None else s.tones(p[None] + s.U * R * .3, n[None])[0][0] * .9; c = p - n * r * R * sink; s.eye('head', c, r * R, lk, iris, lid, slit, white=white, lidup=lidup, pupil=pupil)
        f = lk; u = unit(np.cross(A(0, 0, 1), f)); w = np.cross(f, u); V, N = [], []; m = 15; Q = r * R * 1.13 # the lower lid stays put
        for i in range(6):
            el = -low - i / 5 * 1.7
            for j in range(m): az = (j / (m - 1) - .5) * math.pi; o = u * math.sin(az) + math.cos(az) * (f * math.cos(el) + w * math.sin(el)); V.append(c + o * Q); N.append(o)
        s.mesh(V, [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(5) for j in range(m - 1)], 'head', hx(lowcol) if lowcol else lid, 'skin', 0, N, True); return s
    def ears(s, p, d, h, w, inner, **k): s.b = s; return ear_(s, p, d, h, w, inner, **k)
    # ------------------------------------------------ skin it
    def finish(s, tris=6500, res=210):
        s.hoofcol and below(s, s.hoofcol[0], s.hoofcol[1], s.hoofcol[1] * .05); s.addslab(); s.paint(s.cut); s.meta['keep'] = 1.; s.meta.setdefault('tones', 24); s.skin(tris, res, s.D * .06); m = s.M[0]; bn = [b[0] for b in s.bones]; x, f, u = s.slab.local(m['v']); j, h = bn.index('jaw'), bn.index('head'); W = m['w'] / m['w'].sum(1, keepdims=True); low = u < s.lift(x, f); ahead = ss(s.corner - .45, s.corner + .25, f); t = W[:, j] + W[:, h]
        W[:, j], W[:, h] = np.where(low, t * ahead, 0), np.where(low, t * (1 - ahead), t); m['w'] = W; n = s.at(0, s.end, s.sz); s.meta['nose'] = [round(float(q), 3) for q in (0, n[2], -n[1])]; return s
    def done(s): return Beast.done(s)
def m_whole(m, P): q = m.prims; m.prims = [p for p in q if not p.sub]; d = m.field(P); m.prims = q; return d
