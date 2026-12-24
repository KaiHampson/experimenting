"""Every feature is a thing, not a drawing: mouths that open with lips, teeth and tongue, noses with nostrils, two eyelids, whiskers,
toes with claws, cloven and round hooves, bird feet, beaks, layered wings, fins with rays, jointed insect legs, veins, pincers and suckers.
The recipes import this instead of solid.py; it keeps the same names and builds more."""
from solid import *
import solid, plush
S_ = lambda t: set(t.split())
# what each creature has in its mouth, on its feet and on its cheeks
FANG = S_('fox wolf bear badger otter raccoon redpanda skunk meerkat lion tiger borealynx gloamcat hedgeling umbrabat dibbler snowpuff')
FLAT = S_('deer stag moose pony cow pig capybara tapir kangaroo panda koala gorilla giraffe zebra hippo oasis reedneck cloudlamb glasshorn trumpalo mudhorn stiltwick charhog prickler bogling mammoo myceliphant walrus dunepip sporeling')
INCI = S_('rabbit beaver caplet')
SHARP = S_('salamandrake sunscale duneworm pufflet peeper')
CLOVEN = S_('deer stag moose cow pig giraffe trumpalo cloudlamb glasshorn charhog stiltwick oasis')
SOLIDH = S_('pony zebra')
NOTOE = S_('reedneck hippo mudhorn mammoo myceliphant walrus kettletoise') # big nails or none
CLAWLESS = S_('frillaxo newtlet croakus gorilla koala')
WHISK = S_('fox wolf otter rabbit beaver badger raccoon redpanda skunk meerkat lion tiger borealynx gloamcat hedgeling dibbler caplet capybara walrus dunepip kangaroo koala')
dark = lambda c, k: np.clip(hx(c) * k, 0, 1)
# ---------------------------------------------------------------- mouths
class Gap(Prim): # the space between the jaws
    def __init__(s, m): s.m = m; r = m.R * 3.4; s.lo = m.c - r; s.hi = m.c + r
    def d(s, P): m = s.m; x, f, u = m.loc(P); return np.maximum(np.abs(u - m.lift(x, f)) - m.open(x, f), m.wall(x, f)) * m.R * .85, None
    def flip(s): return s
class Maw:
    def __init__(m, b, c, F, U, R, lift, open_, wall, ahead, amax, o0, gap, hb='head', jb='jaw', L=1.): m.b, m.c, m.F, m.U, m.R, m.lift, m.open, m.wall, m.ahead, m.amax, m.o0, m.gap, m.hb, m.jb, m.L = b, A(*c), unit(A(*F)), unit(A(*U)), R, lift, open_, wall, ahead, amax, o0, gap, hb, jb, L; m.X = A(1, 0, 0)
    def loc(m, P): q = (P - m.c) / m.R; return q[:, 0], q @ m.F, q @ m.U
    def full(m, P): q = m.b.prims; m.b.prims = [p for p in q if not isinstance(p, Gap)]; d = m.b.field(P); m.b.prims = q; return d
    def edge(m, a, dz=0., ins=0.):
        T = np.linspace(.0, 3.2, 300); x, f = T * math.sin(a), m.o0 + T * math.cos(a); u = m.lift(x, f) + dz; P = m.c + m.R * (x[:, None] * m.X + f[:, None] * m.F + u[:, None] * m.U); d = m.full(P); i = np.where((d[:-1] < -ins * m.R) & (d[1:] >= -ins * m.R))[0]; i = i[0] if len(i) else 1; return P[i], x[i], f[i]
    def cut(m, P, N, K): d = Gap(m).d(P)[0]; w = m.full(P); r = m.R * m.L; return mix(K, hx('#8a2a38'), ss(.03 * r, .015 * r, np.abs(d)) * ss(-.04 * r, -.07 * r, w))
    def weights(m):
        M = m.b.M[0]; bn = [q[0] for q in m.b.bones]; W = np.pad(M['w'], ((0, 0), (0, len(bn) - M['w'].shape[1]))); W = W / W.sum(1, keepdims=True); x, f, u = m.loc(M['v']); j, h = bn.index(m.jb), bn.index(m.hb); low = u < m.lift(x, f); t = W[:, j] + W[:, h]; near = np.linalg.norm(M['v'] - m.c, axis=1) < m.R * 3.6; g = np.where(low, m.ahead(x, f), 0.); W[:, j], W[:, h] = np.where(near, t * g, W[:, j]), np.where(near, t * (1 - g), W[:, h]); M['w'] = W
    def lips(m, r, col, n=29):
        for sg, bn in ((1, m.hb), (-1, m.jb)):
            P = []; g_ = []
            for a in np.linspace(-m.amax, m.amax, n): _, x, f = m.edge(a, 0, .02); p, x, f = m.edge(a, sg * (float(m.open(np.array([x]), np.array([f]))[0]) + r * .3), .02); P.append(p); g_.append(float(m.ahead(np.array([x]), np.array([f]))[0]))
            for _ in range(2): P = [P[0]] + [(P[i - 1] + P[i] * 2 + P[i + 1]) / 4 for i in range(1, n - 1)] + [P[-1]]
            P = np.array(P); T = unit(np.gradient(P, axis=0)); V, N, W = [], [], []; k = 6
            for i in range(n):
                o = unit(np.cross(T[i], m.U)); q = m.R * r * (.35 + .65 * min(1, min(i, n - 1 - i) / 4)); w = g_[i] if sg < 0 else 0
                for j in range(k): a = j / k * math.tau; d = o * math.cos(a) + m.U * math.sin(a); V.append(P[i] + d * q); N.append(d); W.append((1 - w, w))
            F = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(n - 1) for j in range(k)]; q = F[len(F) // 2]; nr = np.cross(np.array(V[q[1]]) - V[q[0]], np.array(V[q[2]]) - V[q[0]]); F = F if nr @ (N[q[0]] + N[q[1]]) > 0 else [t[::-1] for t in F]; m.b.mesh(V, F, [m.hb, m.jb], col, 'wet', n=np.array(N), w=np.array(W))
    def tooth(m, bone, p, tan, h, w, kind, col='#fffaf0'):
        o = unit(np.cross(tan, m.U)); up = m.U * np.sign(h); H = abs(h); prof = {'flat': ((-.35, .92), (.0, 1), (.7, .98), (1, .62)), 'sharp': ((-.35, 1), (0, 1), (.45, .7), (1, .06))}[kind]; n = 6; G = [[p + up * H * t + tan * w * .5 * r * math.cos(a) * 1.1 + o * w * .34 * r * math.sin(a) for a in np.linspace(.52, .52 + math.tau, n, endpoint=False)] for t, r in prof]
        V = [q for g in G for q in g]; F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(G) - 1) for j in range(n)] + [tuple((len(G) - 1) * n + j for j in (0, k, k + 1)) for k in range(1, n - 1)]; c = np.mean(V, 0); q = F[0]; nr = np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]); F = F if nr @ (V[q[0]] + V[q[2]] - 2 * c) > 0 else [f[::-1] for f in F]; m.b.mesh(V, F, bone, col, 'eye')
    def teeth(m, kind, n=(12, 12), h=.085, fang=None, a1=None, ins=.055, col='#fffaf0'):
        a1 = a1 or m.amax * .8
        for up in (1, 0):
            k = n[0] if up else n[1]
            if not k: continue
            v = np.array([m.edge(a, m.gap * (.9 if up else -.9), (ins + (0 if up else .03)) * m.L)[0] for a in np.linspace(-a1, a1, 41)]); s = np.append(0, np.cumsum(np.linalg.norm(np.diff(v, axis=0), axis=1))); t = np.linspace(0, s[-1], k) if k > 2 else s[-1] / 2 + np.array([-.5, .5]) * m.R * h * .72; w = (s[-1] / max(1, k - 1) if k > 2 else m.R * h * .72) * .97; q = np.stack([np.interp(t, s, v[:, i]) for i in range(3)], 1); tan = unit(np.stack([np.interp(t + 1e-3, s, v[:, i]) - np.interp(t - 1e-3, s, v[:, i]) for i in range(3)], 1))
            for i in range(k): j = abs(i - (k - 1) / 2); big = fang and k > 6 and abs(j - fang[0] + (0 if up else -0)) < .3; m.tooth(m.hb if up else m.jb, q[i], tan[i], (-1 if up else 1) * m.R * (fang[1] * (1 if up else .8) if big else h * (1 - .4 * (j / (k / 2)) ** 3)), min(w, m.R * h * 1.5) * (1.2 if big else 1), 'sharp' if big else kind, col)
    def tongue(m, f0, f1, w, col='#e0707c'): f = (f0 + f1) / 2; p = m.c + m.R * (f * m.F + (float(m.lift(np.array([0.]), np.array([f]))[0]) - m.gap * .8) * m.U); m.b.ball(m.jb, p, (m.R * w, m.R * (f1 - f0) * .5, m.R * m.gap * 1.1), col, 'wet', 12, rot=(math.atan2(-m.F[2], -m.F[1]), 0, 0))
def longmaw(b, corner, sz, gap=.075, curl=.14, line=.02): # runs along a muzzle, back towards the cheek
    E = b.end_; lift = lambda x, f: sz + curl * np.clip((corner + .75 - f) / .75, 0, 1.4) ** 2 + line * np.sin((f - corner) * 5); m = Maw(b, b.nk, b.F, b.U, b.R, lift, lambda x, f: gap * np.sqrt(np.clip((f - corner) / .4, 0, 1)), lambda x, f: corner - f, lambda x, f: ss(corner - .45, corner + .25, f), 1.5, corner + .03, gap); m.f = corner - .02, E - .3, .55 * b.mw_; b.maw = m; return m
def mouth(b, o, w=.6, drop=-.35, up=.5, th=.006, col=None, bone='head', F=(0, -1, 0), far=2., gap=.15, jaw=None, depth=.45, U=None): # curves round a blunt face, w = half its angle
    F = unit(A(*F)); U = unit(np.cross(F, (1, 0, 0))) if U is None else U; U = U if U[2] > 0 else -U; o = A(*o); p, _ = b.hit(o, F + U * drop, far); R = np.linalg.norm(p - o); w = w * 1.05; g = min(gap, .05 + w * .17); an = lambda x, f: np.abs(np.arctan2(x, f)); lift = lambda x, f: np.hypot(x, f) * drop * (1 - up * np.clip(an(x, f) / w, 0, 1.3) ** 2)
    jb = jaw or 'jaw'; any(q[0] == jb for q in b.bones) or b.bone(jb, bone, o - U * R * .15); m = Maw(b, o, F, U, R, lift, lambda x, f: g * np.sqrt(np.clip((w - an(x, f)) / (w * .55), 0, 1)), lambda x, f: np.maximum(depth - np.hypot(x, f), (an(x, f) - w) * .6), lambda x, f: ss(-.15, .5, f), w, .0, g, bone, jb, L=1.8); m.round = 1; m.f = depth, .84, min(.42, .6 * math.sin(min(w, 1.5))); b.maw = m; return m
LIPS = {}
def skn(b, tris, res, ws=.05, lip=None, teeth=None, tongue='#e0707c'):
    m = getattr(b, 'maw', None)
    if m: b.add(Gap(m), m.hb, k=.02 * m.R, sub=True); b.paint(m.cut)
    b.skin(tris, res, ws)
    if not m: return b
    m.weights(); r = getattr(m, 'round', 0); p = m.edge(0, .1)[0]; c = lip or b.lipcol if hasattr(b, 'lipcol') else lip; c = c if c is not None else mix(b.tones(p[None], A(0, 0, 1)[None])[0][0] * .42, hx('#4a2028'), .45); m.lips(min(.06, .05 * m.amax, .0085 / m.R) if r else .026, c); m.f[1] > m.f[0] and tongue and m.tongue(m.f[0], m.f[1], m.f[2], tongue); n = getattr(b, 'name', '')
    if teeth is False: return b
    if teeth: m.teeth(**teeth); return b
    k = 1.8 if r else 1.
    if n in FANG: m.teeth('flat', (12, 12), .085 * k, (3.5, .19 * k), ins=.055)
    elif n in FLAT: m.teeth('flat', (9, 9), .11 * k, a1=m.amax * .72, ins=.06)
    elif n in INCI: m.teeth('flat', (2, 0), .3 * k, ins=.02)
    elif n in SHARP: m.teeth('sharp', (14, 14), .09 * k, ins=.05)
    return b
# ---------------------------------------------------------------- face
def lowlid(b, bone, c, r, lk, col, low=.55, both=True):
    f = unit(A(*lk)); u = unit(np.cross(A(0, 0, 1), f)); w = np.cross(f, u); V, N = [], []; m = 13; Q = r * 1.13
    for i in range(5):
        el = -low - i / 4 * 1.7
        for j in range(m): az = (j / (m - 1) - .5) * math.pi; o = u * math.sin(az) + math.cos(az) * (f * math.cos(el) + w * math.sin(el)); V.append(c + o * Q); N.append(o)
    b.mesh(V, [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(4) for j in range(m - 1)], bone, col, 'skin', 0, N, both)
def put(b, e): solid.put(b, e); lowlid(b, e[0], A(*e[1]), e[2], e[3], hx(e[5]))
def lump(b, bone, make, res=40, tris=420, mat='wet', both=False): m = Beast('part', '#888888', None, mat, .01); make(m); m.meta['keep'] = 1.; m.meta['sym'] = False; m.skin(tris, res); q = m.M[0]; b.mesh(q['v'], q['f'], bone, q['c'], mat, both=both); return b
def nosepad(b, p, R, F, U, w, h, col, bone='head'): # leather with two comma nostrils and the groove below
    rot = (math.atan2(-F[2], -F[1]) - .2, 0, 0); q = lambda x, f, z: p + A(x * R, 0, 0) + F * f * R + U * z * R; L = (w + h) * .4
    def make(m):
        m.ell('root', q(w * .24, -L * .1, h * .1), (w * .3 * R, L * .62 * R, h * .42 * R), rot, k=.25 * w * R, both=True); m.ell('root', q(0, L * .1, h * .02), (w * .28 * R, L * .52 * R, h * .46 * R), rot, k=.23 * w * R); m.ell('root', q(0, 0, -h * .38), (w * .13 * R, L * .4 * R, h * .32 * R), rot, k=.2 * w * R); m.ell('root', q(w * .23, L * .5, h * .02), (w * .1 * R, L * .3 * R, h * .16 * R), rot, k=.05 * w * R, both=True, sub=True); m.ell('root', q(w * .42, L * .22, -h * .06), (w * .16 * R, L * .2 * R, h * .06 * R), rot, k=.05 * w * R, both=True, sub=True); m.col = hx(col); m.under = hx(col)
        def f(P, N, K): s = m.prims; m.prims = [x for x in s if not x.sub]; d = m.field(P); m.prims = s; return mix(K, K * .28, ss(0, .05 * w * R, -d - .03 * w * R))
        m.paint(f)
    lump(b, bone, make, 44, 420)
def noggin(b, R, **k):
    k = {**dict(mw=.5, muz=.5, mz=-.28, mh=.42, tip=1., smile=.62, sz=-.42, nose='#2a2022', nw=.42, nh=.3), **k}; b.nosecol, b.nsz = k['nose'], (k['nw'], k['nh']); sm = k['smile']; plush.noggin(b, R, **{**k, 'nose': None}); b.end_ = 1 + k['muz'] - k['mw'] * .7 * k['tip'] + k['mw'] * k['tip']; b.mw_ = k['mw']; b.smile_ = sm; b.mz_ = k['mz'] - k['mh'] * k['tip'] * .3; b.szz, b.muz_ = k['sz'], k['muz']; q = list(b.mouthat); b.mo = q[0]; b.mouthat = None; return b
def face(b, R, **k): return noggin(b, R, **{**dict(drop=.1, muz=.0, mw=.4, mh=.4, nose=None, smile=0, cheek=.75, er=.27, iris='#5a3418'), **k})
def whiskers(b, n=3, L=.8, col='#fffaf0', r=.011):
    for i in range(n):
        q = (i - (n - 1) / 2) / max(1, (n - 1) / 2); p, m = b.hit(b.at(0, b.end_ - .32, b.mz_ + .16 + q * .05), b.dr(1, .12 - .12 * i, .0)); d = unit(b.dr(1, .12, .16 - q * .3)); b.tube('head', [p - d * .01, p + d * L * .5 * b.R, p + d * L * b.R - b.U * L * .16 * b.R], [r * b.R, r * b.R * .8, r * b.R * .25], col, n=6, seg=4, mat='skin', both=True)
def finish(b, tris=5600, res=150, wmul=1., teeth=None, tongue='#e0707c'):
    b.meta['keep'] = 1.; b.meta.setdefault('tones', 14); hd = hasattr(b, 'eyeat')
    if hd and b.smile_ and not hasattr(b, 'maw'):
        if b.muz_ >= .5: longmaw(b, .46 + b.muz_ * .42, b.mz_)
        else: mouth(b, b.mo, min(1.35, b.smile_ * 1.5), b.szz, .55, F=b.F, U=b.U)
    skn(b, tris, res, b.D * .085 * wmul if hasattr(b, 'D') else .03, teeth=teeth, tongue=tongue)
    if hd:
        p, r, lk, iris, lid, white, lidup, slit, pupil = b.eyeat
        if lid is None: lid = b.tones(np.array([b.hit(b.at(0, 0, 0), b.dr(.3, .5, .9))[0]]), np.array([[0, 0, 1.]]))[0][0] * .88
        eb = b.meta.pop('eyebone', 'head'); b.eye(eb, p, r, lk, iris, lid, slit, white=white, lidup=lidup, pupil=pupil); lowlid(b, eb, A(*p), r, lk, b.tones(A(*p)[None] - b.U * r, A(0, -1, 0)[None])[0][0] * .94)
        if b.nosecol: nosepad(b, b.nose - b.F * b.R * .02, b.R, b.F, b.U, b.nsz[0] * 1.05, b.nsz[1] * 1.1, b.nosecol)
        b.name in WHISK and b.smile_ and whiskers(b, L=1.0 if b.R < .2 else .75)
    hasattr(b, "hy") and hasattr(b, "sy") and feet(b); return b
# ---------------------------------------------------------------- feet
def hoofs(b, bone, p, w, L, h, col, cloven=True, both=True): # horn: wider at the ground, longer to the front, split in two
    p = A(*p); H = ((1.02, .84, .06), (.55, .96, -.02), (.12, 1.1, -.1), (0, 1.08, -.1)); c = hx(col)
    for sd in ((1, -1) if cloven else (0,)):
        n = 14 if cloven else 18; V = []
        for z, k, dy in H:
            for j in range(n):
                a = j / n * math.tau; x, y = math.cos(a) * w * k, math.sin(a) * L * k
                if sd: x = sd * max(w * .07, w * .5 * k + math.cos(a) * w * .54 * k); y = math.sin(a) * L * k * (1 if math.sin(a) > 0 else 1.08) - (abs(x) < w * .3) * (y < 0) * L * .06
                V.append(p * (1, 1, 0) + A(x, y + dy * L, z * h))
        F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(3) for j in range(n)] + [(3 * n, 3 * n + k, 3 * n + k + 1) for k in range(1, n - 1)] + [(0, k + 1, k) for k in range(1, n - 1)]; q = F[0]; V = np.array(V); o = V.mean(0); F = F if np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]) @ (V[q[0]] - o) > 0 else [f[::-1] for f in F]; b.mesh(V, F, bone, np.concatenate([np.tile(c * k, (n, 1)) for k in (1.25, 1.05, .9, .8)]), 'bone', both=both)
    cloven and b.ball(bone, p * (1, 1, 0) + A(0, L * 1.0, h * 1.35), (w * .5, L * .22, h * .28), c, 'bone', 8, both=both)
def toes(b, bone, c, rx, ry, h, n=4, claw='#3a2c2c', both=True, col=None, spread=.52, size=1.): # rounded toes across the front of a paw, each with its claw
    c = A(*c)
    for i in range(n):
        a = (i - (n - 1) / 2) * spread * 4 / (n + 1); t = c * (1, 1, 0) + A(math.sin(a) * rx * .74, -math.cos(a) * ry * .72, h * .62); r = rx * .34 * size * (1 if abs(a) < .5 else .92); q, _ = b.hit(c * (1, 1, 0) + A(0, 0, h * .8), A(math.sin(a), -math.cos(a), .25), rx * 3); k = b.tones(q[None], A(0, -1, .3)[None])[0][0] if col is None else hx(col); d = A(math.sin(a) * .7, -math.cos(a), 0); d = unit(d); b.ball(bone, t, (r, r * 1.5, min(h * .62, r * 1.15)), k, 'fur' if b.mat == 'fur' else 'skin', 10, both=both, rot=(0, 0, math.atan2(d[0], -d[1])))
        if claw: p = t + d * r * 1.25 + A(0, 0, r * .12); b.tube(bone, [p - d * r * .4, p + d * r * .45 + A(0, 0, r * .05), A(*(p + d * r * .95)[:2], max(.004, p[2] - r * .55))], [r * .34, r * .28, r * .05], claw, n=5, seg=6, both=both)
def feet(b):
    n = b.name; lr0 = b.lr
    for bn, y, q in (('HL4L', b.hy, 1), ('FL4L', b.sy, 1)):
        if not any(z[0] == bn for z in b.bones): continue
        y = getattr(b, 'footy', {}).get(bn[:2], y)
        X = next(z[2][0] for z in b.bones if z[0] == bn); p = A(X, y - lr0 * .14, 0); c, _ = b.hit((X, y - lr0 * .14, lr0 * .5), (1, 0, 0), lr0 * 3); rx = min(lr0 * 1.6, abs(c[0] - X)); f, _ = b.hit((X, y - lr0 * .14, lr0 * .5), (0, -1, 0), lr0 * 3); ry = min(lr0 * 2.6, abs(f[1] - p[1])); g = b.tones(f[None], A(0, -1, 0)[None])[0][0]
        if n in CLOVEN or n in SOLIDH: hoofs(b, bn, p, rx * 1.08, ry * 1.06, lr0 * .95, np.maximum(g, .12) if g.mean() < .5 else '#4a3a34', n in CLOVEN)
        elif n not in NOTOE: toes(b, bn, p, rx * 1.06, ry * 1.06, lr0 * .72, 3 if n in ('croakus', 'peeper', 'capybara', 'tapir') else 4, None if n in CLAWLESS else '#efe0c4' if g.mean() < .34 else '#4a3834')
nail = plush.nail
# ---------------------------------------------------------------- birds
def birdie(name, col, st, leg, nk, legr=.02, foot=.05, stance=.055, legcol='#e09a3a', **k):
    b = solid.birdie(name, col, st, leg, nk, legr, foot * .3, stance, legcol, **k); b.name = name; p = b.feet; web = name in ('floatle', 'waddlecap'); c = hx(legcol); n = 2 if name == 'ostrich' else 3; b.claw_ = '#3a2c28'
    for i in range(n): # long toes forward, one behind
        a = (i - (n - 1) / 2) * (.62 if n == 3 else .5); L = foot * (1.55 if i == (n - 1) / 2 or n == 2 else 1.3); d = A(math.sin(a), -math.cos(a), 0); o = A(p[0], p[1], legr * .75); r = legr * .72; b.tube('HL4L', [o, o + d * L * .5 + A(0, 0, legr * .22), o + d * L * .92 - A(0, 0, legr * .15)], [r * 1.05, r, r * .8], c, n=8, seg=9, both=True, mat='skin'); q = o + d * L * .92; z = (.55 if web else 1) * min(1, .012 / legr + .45); b.tube('HL4L', [q, q + d * legr * .8 * z + A(0, 0, legr * .1), q + d * legr * 1.5 * z - A(0, 0, legr * .6)], [r * .66 * z, r * .5 * z, r * .08], '#4a3830', n=5, seg=7, both=True)
        if web and i: a0 = a - .62; V = [o] + [o + A(math.sin(a0 + .62 * t), -math.cos(a0 + .62 * t), 0) * foot * (1.3 - .28 * math.sin(math.pi * t)) - A(0, 0, legr * .1) for t in np.linspace(0, 1, 7)]; [b.mesh([v + A(0, 0, s * .003) for v in V], [(0, j, j + 1) if s < 0 else (0, j + 1, j) for j in range(1, 7)], 'HL4L', c * .92, 'skin', both=True) for s in (1, -1)]
    if not web: o = A(p[0], p[1], legr * .75); b.tube('HL4L', [o, o + A(-.1, .9, .1) * foot * .5, o + A(-.12, 1, -.05) * foot * .75], [legr * .7, legr * .55, legr * .08], c, n=6, seg=8, both=True, mat='skin')
    return b
def beak(b, L, w, h, col, tip=None, hook=0., low=.8, dz=-.12, flat=None): # two horn halves with a gap, nostrils, a tongue and a soft rim at the root
    o, n = b.hit(b.at(0, 0, dz), b.dr(0, 1, 0)); F, U = b.F, b.U; o = o - F * w * .55; c = hx(col); t = hx(tip if tip is not None else col); X = A(1, 0, 0); any(q[0] == 'jaw' for q in b.bones) or b.bone('jaw', 'head', o - F * w * .3)
    def half(bone, up, L_, h_, hk, col0, col1, w0): # rings across the beak: a dome above, a shallow trough where the halves meet
        m, k = 10, 12; V, C_ = [], []
        for i in range(m):
            u = i / (m - 1); ww = w0 * (1 - u) ** .62 * (1 - .12 * u) + w * .03; hh = h_ * (1 - u ** 1.7) ** .8 + h * .04; ctr = o + F * L_ * u + U * (up * h * .07 + .06 * h * up * u - hk * h * u ** 2.4 * 1.1)
            for j in range(k): a = j / (k - 1) * math.pi; V.append(ctr + X * math.cos(a) * ww + U * up * math.sin(a) * hh); C_.append(mix(col0, col1, ss(.62, .78, u)))
        F_ = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(m - 1) for j in range(k - 1)]; q = F_[5]; V = np.array(V); nr = np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]); F_ = F_ if nr @ U * up > 0 else [f[::-1] for f in F_]; b.mesh(V, F_, bone, np.array(C_), 'bone')
        V2 = np.array([V[i * k + j] for i in range(m) for j in (0, k - 1)]); G = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(m - 1)]; q = G[2]; nr = np.cross(V2[q[1]] - V2[q[0]], V2[q[2]] - V2[q[0]]); G = G if nr @ U * up < 0 else [f[::-1] for f in G]; b.mesh(V2, G, bone, '#a84a50', 'wet')
    half('head', 1, L + w * .55, h * .72, hook, c, t, w * .56); half('jaw', -1, (L + w * .55) * low, h * .46, hook * .55 if hook else -.02, c * .88, t * .9, w * .5); b.ball('jaw', o + F * L * .42 - U * h * .06, (w * .26, L * .36, h * .1), '#e0707c', 'wet', 10, rot=(b.hr[0], 0, 0))
    b.ball('head', o + F * (w * .55 + L * .16) + U * h * .5 + X * w * .27, (w * .05, L * .07, h * .07), c * .3, 'skin', 8, both=True, rot=(b.hr[0], 0, 0)); b.nose = o + F * L; b.meta['nose'] = [round(float(q), 3) for q in (b.nose[0], b.nose[2], -b.nose[1])]
    if hasattr(b, 'eyeat'): p, r, lk, iris, lid, white, lidup, slit, pupil = b.eyeat; lowlid(b, 'head', A(*p), r, lk, b.tones(A(*p)[None] - b.U * r, A(0, -1, 0)[None])[0][0] * .94) if False else None
def plume(b, bone, p, d, L, w, col, tip=None, flat=.2, both=True, mat='feather', prof=(.45, .95, 1, .8, .28), bend=0., n=8): # a vane with a rounded tip, a raised quill and a clean band of colour
    p, d = A(*p), unit(A(*d)); c0, c1 = hx(col), hx(col if tip is None else tip); sd = np.cross(d, (0, 0, 1)); sd = unit(sd) if np.linalg.norm(sd) > .05 else A(1, 0, 0); up = np.cross(sd, d); T = np.linspace(0, 1, n); R = np.interp(T, np.linspace(0, 1, len(prof)), prof) * w * .5; R[-1] = w * .06; R[-2] = min(R[-2], w * .36); T = np.where(T > .8, T * .5 + .5 * (1 - (1 - T) ** 1.6), T); X = (-1, -.55, -.1, .1, .55, 1); th = w * flat * .5; m = len(X)
    for s in (1, -1):
        V, C_ = [], []
        for i, t in enumerate(T):
            o = p + d * L * t - A(0, 0, 1) * bend * L * t * t
            for x in X: V.append(o + sd * x * R[i] - d * abs(x) ** 2 * R[i] * .35 * t + up * s * (th * (1 - abs(x) ** 2) + (th * .5 if abs(x) < .2 else 0)) * (1 - .6 * t)); C_.append(mix(c0, c1, ss(.6, .7, t)) * (.86 if abs(x) < .2 and s > 0 else 1))
        F = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)]; q = F[2]; V = np.array(V); F = F if np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]) @ up * s > 0 else [f[::-1] for f in F]; b.mesh(V, F, bone, np.array(C_), mat, both=both)
    if mat == 'wet': [b.tube(bone, [p + d * L * .04, p + d * L * .5 + sd * q * w * .2 + up * th, p + d * L * .92 + sd * q * w * .22 + up * th * .3], [w * .03, w * .022, w * .01], c0 * .55, n=6, seg=5, both=both, mat='skin') for q in (-1, 0, 1)]
def wing(b, sh, span, chord, col, mid, tip, arm=.03, n=(2, 3, 4), th=.17, mat='feather'):
    s = A(*sh); el = s + A(span * .22, .1 * span, .01); wr = el + A(span * .24, -.13 * span, .0); hd = wr + A(span * .16, .02 * span, 0); b.bone('W1L', 'chest', s, 1).bone('W2L', 'W1L', el, 1).bone('W3L', 'W2L', wr, 1)
    def row(bn, p0, p1, k, d0, d1, L0, L1, w, c0, c1, z):
        for i in range(k): t = i / max(1, k - 1); a = d0 + (d1 - d0) * t; plume(b, bn, p0 + (p1 - p0) * t + A(0, 0, z - .0016 * i), (math.sin(a), math.cos(a), 0), L0 + (L1 - L0) * t, w, c0, c1, th, mat=mat)
    q = arm * .42; row('W1L', s - A(.01, 0, 0), el, 3, .0, .1, chord * .8, chord * .95, chord * .5, mid, tip, 0); row('W2L', el, wr, 4, .08, .32, chord * .98, chord * 1.05, chord * .4, mid, tip, .003); row('W3L', wr, hd, 6, .42, 1.42, chord * 1.1, span * .44, chord * .3, mid, tip, .006)
    row('W1L', s, el, 3, .0, .1, chord * .56, chord * .6, chord * .42, col, None, q); row('W2L', el, wr, 4, .1, .3, chord * .6, chord * .58, chord * .36, col, None, q); row('W3L', wr, hd, 5, .42, 1.35, chord * .56, span * .24, chord * .27, col, None, q)
    for bn, p, z, r0, r1 in (('W1L', s - A(.025, 0, 0), el, 1.7, 1.45), ('W2L', el, wr, 1.45, 1.2), ('W3L', wr, hd + A(span * .03, 0, 0), 1.2, .55)): b.tube(bn, [p + A(0, arm * .5, q * .6), (p + z) / 2 + A(0, arm * .7, q * .8), z + A(0, arm * .5, q * .6)], [arm * r0, arm * (r0 + r1) * .52, arm * r1], col, n=6, seg=10, mat=mat, both=True, flat=.5) # a rounded leading edge that hides the quills
def fan(b, p, n, L, spread, w, col, tip, up=0.): n = n + 2; b.bone('tail1', 'hips', p); [plume(b, 'tail1', A(*p) + A(0, 0, .003 * (n - abs(2 * i - n + 1))), (math.sin(a), math.cos(a), up), L * (1 - .1 * abs(a)), w * .8, col, tip, .22, both=False) for i in range(n) for a in [((i / max(1, n - 1)) - .5) * spread * 1.3]]
# ---------------------------------------------------------------- fins, legs, claws, wings of glass
def fin(b, bones, pts, rad, side, col=None, tip=None, both=False, k=.03, mat='wet', n=15, rays=5):
    if col is None: return solid.fin(b, bones, pts, rad, side, col, tip, both, k, mat, n) # fleshy flippers stay part of the body
    c = curve(np.hstack([np.array(pts, float), np.array(rad, float)]), 11); P, W, H = c[:, :3], c[:, 3], c[:, 4]; T = unit(np.gradient(P, axis=0)); sd = np.array([unit(A(*side) - t * (A(*side) @ t)) for t in T]); up = np.cross(sd, T); m = rays * 4 + 1; X = np.linspace(-1, 1, m); c0 = hx(col); n_ = len(P); W[-1] = max(W[-1], W[-2] * .72)
    ns = [bones] if isinstance(bones, str) else bones; tt = np.repeat(np.linspace(0, 1, n_), m); w = None if isinstance(bones, str) else b._along(bones, tt)
    for s in (1, -1):
        V, C_ = [], []
        for i in range(n_):
            t = i / (n_ - 1)
            for j, x in enumerate(X): r = .5 + .5 * math.cos(x * rays * math.pi); e = (1 - x * x) ** .5 if abs(x) < 1 else 0; V.append(P[i] + sd[i] * x * W[i] + T[i] * t ** 4 * (r * .16 + e * .35 - .2) * W[i] + up[i] * s * H[i] * (.12 + .5 * r) * (1 - .75 * t) * min(1, (1 - abs(x)) * 6 + .0)); C_.append(mix(c0 * (.78 + .3 * r), np.minimum(1, c0 * 1.25 + .08), ss(.75, 1, t) * .6))
        F = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n_ - 1) for j in range(m - 1)]; q = F[m // 2]; V = np.array(V); F = F if np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]) @ up[0] * s > 0 else [f[::-1] for f in F]; b.mesh(V, F, bones, np.clip(np.array(C_), 0, 1), 'skin', both=both, w=w)
def gills(b, bone, o, r, n=1, col='#000000', F=(0, -1, 0), tilt=.0, a=(-.9, .9), y=0.): # the edge of a gill cover, both sides
    for i in range(n): L = [b.hit(A(*o) + A(0, y + i * r * .28, 0) + A(0, .35 * r * math.cos(t), 0), (1, 0, math.tan(t) * .9))[0] for t in np.linspace(a[0], a[1], 9)]; b.tube(bone, L, [r * .02, r * .05, r * .055, r * .05, r * .02], col, n=12, seg=6, mat='skin', both=True)
def limbleg(b, k, pts, r, col, foot=None, parent='chest', mat='wet'): # thigh, shin and foot, each a hard case, with a knob at every joint and two hooks
    P = [A(*p) for p in pts]; P[3] = P[3] * (1, 1, 0) + A(0, 0, r * .55); [b.bone('N%d%dL' % (k, i + 1), 'N%d%dL' % (k, i) if i else parent, A(*pts[i]), 1) for i in range(4)]; c = hx(col); f = hx(foot or col); b.ell(parent, P[0], r * 1.35, k=r, both=True, col=col)
    for i, (a, d, rr, cc) in enumerate(((P[0], P[1], (.8, 1.3, .8), c), (P[1], P[2], (.75, 1.05, .6), c), (P[2], P[3], (.62, .72, .42), f))): bn = 'N%d%dL' % (k, i + 1); m = (a + d) / 2 + A(0, 0, r * .25); b.tube(bn, [a, m, d], [r * q for q in rr], cc, n=8, seg=10, mat='wet', both=True); b.ball(bn, a, r * (.95 if i else 1.05), cc * .86, 'wet', 10, both=True)
    d = unit((P[3] - P[2]) * (1, 1, 0) + A(1e-6, 0, 0)); s = A(-d[1], d[0], 0); b.ball('N%d4L' % k, P[3], r * .58, f, 'wet', 8, both=True); [b.tube('N%d4L' % k, [P[3], P[3] + d * r * .9 + s * q * r * .6 + A(0, 0, r * .15), P[3] + d * r * 1.7 + s * q * r * .8 - A(0, 0, r * .35)], [r * .36, r * .28, r * .06], f * .7, n=5, seg=6, both=True) for q in (-1, 1)]
def pane(b, bn, pts, c0, c1, th=.006, rim=.82, z=0, both=True, mat='leaf', dots=None):
    solid.pane(b, bn, pts, c0, c1, th, rim, z, both, mat, dots); P = np.array([A(*p) for p in pts]) + A(0, 0, z); o = P[0]; R = curve(P[1:], 25)
    for i in (4, 8, 12, 16, 20): m = o + (R[i] - o) * .5 + (R[min(24, i + 2)] - R[i]) * .18; b.tube(bn, [o + (R[i] - o) * .08 + A(0, 0, th), m + A(0, 0, th), o + (R[i] - o) * rim + A(0, 0, th * .9)], [.0042, .0034, .0022], hx(c1) * (.8 if hx(c1).mean() < .5 else .55), n=7, seg=5, both=both, mat='skin')
def suckers(b, ns, pts, rr, n=7, col='#ffe2cc', sign=1): # cups along the inside of an arm
    c = curve(np.array(pts), 40); T = unit(np.gradient(c, axis=0))
    for i in range(n): t = .3 + .66 * i / (n - 1); p = c[int(t * 39)]; d = T[int(t * 39)]; s = unit(np.cross(d, (0, 0, 1))) * (1 if i % 2 else -1); o = unit(s * .95 - A(0, 0, .5) + A(0, 0, .5 * (t > .85))); r = rr(t); b.tube(ns[min(len(ns) - 1, int(t * len(ns)))], [p + o * r * .78, p + o * r * 1.12], [r * .42, r * .34], col, dark(col, .72), n=3, seg=8, mat='skin')
# ---------------------------------------------------------------- ears: a cup of skin with a rim, a lined hollow and a coloured tip
from kit import Sk as _Sk
EARS = {'leaf': ((-.12, .6), (.06, .82), (.22, .98), (.4, .98), (.58, .8), (.76, .52), (.9, .24), (1, .03)), 'point': ((-.12, .72), (.06, .94), (.2, 1.), (.38, .92), (.56, .72), (.74, .46), (.9, .2), (1, .03)), 'round': ((-.15, .62), (.1, .86), (.3, 1.), (.52, 1.), (.72, .86), (.87, .6), (.96, .32), (1, .05)), 'long': ((-.1, .55), (.06, .68), (.25, .84), (.5, .98), (.7, .92), (.85, .68), (.95, .36), (1, .05))}
def ear(b, p, d, h, w, inner=None, shape='point', face=(.45, 1, .1), thick=.26, tip=None, flop=0., k=.18, col=None, base=None):
    R = b.R; o, n = b.hit(b.at(0, 0, 0), b.dr(*p)); o = o - n * R * .1; b.bone('earL', 'head', o, 1); b.ears_ = getattr(b, 'ears_', []) + [(o, n, d, h, w, inner, shape, face, tip, flop, col)]; return b
def ears_(b):
    for o, n, d, h, w, inner, shape, face, tip, flop, col in getattr(b, 'ears_', []):
        R = b.R; h, w = h * 1.12, w * 1.95; d = unit(b.dr(*d)); fw = unit(b.dr(*face)); fw = unit(fw - d * (fw @ d)); sd = unit(np.cross(d, fw)); sd = sd if sd[0] > 0 else -sd; c = hx(col) if col is not None else b.tones((o + n * R * .1)[None], n[None])[0][0]; S = EARS[shape]; G = []; rim, deep = .78, .5
        for t, k in S:
            u = max(0, t); q = lambda x, y: o + sd * x * w * .5 * R * k + d * t * h * R + fw * R * w * .5 * (y * k + deep * .35 - .12 * t * t) + fw * flop * R * u * u * 1.1 - A(0, 0, 1) * flop * R * .7 * u ** 3; a = np.linspace(0, math.pi, 8); z_ = np.linspace(math.pi, 0, 7); e = min(1, max(.35, (t + .2) * 2.2)) if t < .3 else 1; G.append([q(math.cos(z), -math.sin(z) * deep) for z in a] + [q(math.cos(z) * rim, -math.sin(z) * deep * .6 * e - .03) for z in z_])
        ci = tuple(hx(inner)) if inner else tuple(c * .82); ct = tuple(hx(tip[0])) if tip else None; co = tuple(c); tl = [t for t, _ in S]; _Sk.loft(b, G, ['earL'], lambda i, j: ci if 8 <= j <= 13 and i < len(S) - 2 else ct if ct and tl[i] > tip[1] - .06 else co, both=True)
_fin = finish
def finish(b, *a, **k): _fin(b, *a, **k); ears_(b); return b
def claw(b, sh, L, r, col, tip, under=None): # an arm of two hard cases, a fat palm, and a pincer that stands open with teeth along both edges
    s = A(*sh); p = [s, s + A(.12, -.03, .035) * L, s + A(.13, -.15, .03) * L]; ns = ['clawa%dL' % i for i in (1, 2, 3, 4)]; c = hx(col); b.ell('chest', s, r * .8, k=r * .5, both=True, col=col)
    for i, n in enumerate(ns[:3]): b.bone(n, ns[i - 1] if i else 'chest', p[i], 1)
    for i in (0, 1): b.tube(ns[i], [p[i], (p[i] + p[i + 1]) / 2 + A(0, 0, r * .12), p[i + 1]], [r * .5, r * .66, r * .46], c, n=8, seg=12, mat='wet', both=True); b.ball(ns[i + 1], p[i + 1], r * .54, c * .84, 'wet', 12, both=True)
    q = p[2]; f = unit(A(-.22, -1, .06)); x = unit(np.cross(f, (0, 0, 1))); x = x if x[0] > 0 else -x; b.ball(ns[2], q + f * r * 1.25, (r * 1.12, r * 1.45, r * .9), c, 'wet', 16, both=True, rot=(0, 0, math.atan2(f[0], -f[1]))); k = q + f * r * 2.2
    fixed = [k + x * r * .5 - f * r * .5, k + x * r * .85 + f * r * .7, k + x * r * .62 + f * r * 1.7, k + x * r * .05 + f * r * 2.35]; b.tube(ns[2], fixed, [r * .62, r * .5, r * .34, r * .07], c, tip, n=11, seg=12, mat='wet', both=True); h = k - x * r * .5 - f * r * .3; b.bone(ns[3], ns[2], h, 1); move = [h, k - x * r * .95 + f * r * .55, k - x * r * .9 + f * r * 1.4, k - x * r * .3 + f * r * 2.1]; b.ball(ns[3], h, r * .46, c * .84, 'wet', 12, both=True); b.tube(ns[3], move, [r * .42, r * .4, r * .27, r * .06], c, tip, n=11, seg=12, mat='wet', both=True)
    for i in range(3): u = .38 + .17 * i; a, m = curve(fixed, 20)[int(u * 19)], curve(move, 20)[int(u * 19)]; rr = r * (.5 - .16 * i); b.tube(ns[2], [a - x * rr * .7, a - x * (rr + r * .2)], [r * .17, r * .05], tip, n=3, seg=7, both=True); b.tube(ns[3], [m + x * rr * .6, m + x * (rr * .85 + r * .18)], [r * .15, r * .05], tip, n=3, seg=7, both=True)

def bands(b, L, col, axis, off=.004): # clean tapering stripes laid on the coat: (y, angle it starts, angle it ends, width, how far it leans)
    b.axis = axis
    for y, a0, a1, w, by in L: _Sk.band(b, [(y, a0), (y + by * .35 + .012, a0 + (a1 - a0) * .4), (y + by * .6 - .012, a0 + (a1 - a0) * .72), (y + by, a1)], w, col, off, taper=(.75 if a0 == 0 else .0, 0))
_Sk_lay = _Sk.lay; Beast.lay = _Sk.lay
