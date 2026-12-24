"""Low-poly animals, built the way a modeller builds them: rings of points joined into panels, with real proportions and real joints.
The shape is simple, the light on it is smooth. Colours fade into one another, except where a marking has a crisp edge.  Models face -Y, Z up, metres."""
from sculpt import *
P2 = lambda x: np.asarray(x, float)
class Fauna(Beast):
    def __init__(s, name): super().__init__(name, '#888888'); s.rng = random.Random(name); s.H = {}; s.fades = []
    def put(s, v, f, cols, w, mat='leaf', glow=0, both=False, vary=0, tag='', bl=None, hard=0): # panels; cols one per face, w = weights per point
        V, F, C, W, B = [], [], [], [], []; bl = [0] * len(v) if bl is None else bl; v = P2(v); bn = [b[0] for b in s.bones]; g = np.zeros((len(v), len(bn)))
        for i, d in enumerate(w):
            t = sum(d.values())
            for k, q in d.items(): g[i, bn.index(k)] += q / t
        for q, c in zip(f, cols):
            c = hx(c) * (1 + s.rng.uniform(-vary, vary)); q = list(q)
            if len(q) == 4: a, b_, c_, d = (v[i] for i in q); q = [(q[0], q[1], q[2]), (q[0], q[2], q[3])] if np.linalg.norm(a - c_) <= np.linalg.norm(b_ - d) else [(q[0], q[1], q[3]), (q[1], q[2], q[3])]
            else: q = [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
            for t in q: n = len(V); V += [v[i] for i in t]; W += [g[i] for i in t]; B += [bl[i] for i in t]; C += [c] * 3; F.append((n, n + 1, n + 2))
        V, F, C, W = np.array(V), np.array(F), np.clip(np.array(C), 0, 1), np.array(W); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); ok = np.linalg.norm(fn, axis=1) > 1e-9; F = F[ok]
        s.M.append(dict(v=V, f=F, c=C, w=W, g=np.full(len(V), float(glow)), m=np.full(len(V), MATS[mat]), tag=tag, bl=np.array(B, float), hard=hard))
        if both: ix = [bn.index(swap(b)) for b in bn]; W2 = np.zeros_like(W); W2[:, ix] = W; s.M.append(dict(v=V * (-1, 1, 1), f=F[:, ::-1], c=C, w=W2, g=np.full(len(V), float(glow)), m=np.full(len(V), MATS[mat]), tag=tag, bl=np.array(B, float), hard=hard))
        return s
    def loft(s, rings, w, col, cap=(1, 1), both=False, bl=None, **k): # rings of n points each; col(i, j) names the colour of a panel
        m, n = len(rings), len(rings[0]); v = np.concatenate([P2(r) for r in rings]); W = [d if isinstance(d, dict) else {d: 1} for d in w for _ in range(n)]; F, C = [], []
        for i in range(m - 1):
            for j in range(n): F.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)); C.append(col(i, j))
        if cap[0]: F.append(list(range(n))[::-1]); C.append(col(0, 0))
        if cap[1]: F.append([(m - 1) * n + j for j in range(n)]); C.append(col(m - 2, n // 2) if cap[1] == 1 else cap[1])
        a = v[F[0][0]], v[F[0][1]], v[F[0][2]]; vol = sum(np.dot(v[q[0]], np.cross(v[q[i]], v[q[i + 1]])) for q in F for i in range(1, len(q) - 1)); c = v.mean(0); vol = sum(np.dot(v[q[0]] - c, np.cross(v[q[i]] - c, v[q[i + 1]] - c)) for q in F for i in range(1, len(q) - 1))
        if vol < 0: F = [list(q)[::-1] for q in F]
        return s.put(v, F, C, W, both=both, bl=None if bl is None else [q for q in bl for _ in range(n)], **k)
    # ------------------------------------------------ trunk and neck
    def trunk(s, st, w, col, prof=((0, 1), (.52, .9), (.94, .42), (1, -.12), (.66, -.8), (0, -1)), jit=.0):
        """st = (y, z, half width, half height, tilt) from tail to throat; col(i, row) with rows 0 back .. 4 belly"""
        R = []
        for y, z, wd, h, t in st:
            u = A(0, math.sin(t), math.cos(t)); q = [A(0, y, z) + A(a * wd, 0, 0) + u * b * h for a, b in prof]; q = [p + A(s.rng.uniform(-jit, jit) * (p[0] > 0), s.rng.uniform(-jit, jit) * 2, s.rng.uniform(-jit, jit)) for p in q]; R.append(q + [p * (-1, 1, 1) for p in q[-2:0:-1]])
        s.TR = R; k = len(prof) - 1; row = lambda j: j if j < k else 2 * k - 1 - j; s.st = st; return s.loft(R, w, lambda i, j: col(i, row(j)), tag='trunk')
    # ------------------------------------------------ limbs
    def limbs(s, st, w, col, n=6, both=True, turn=0., cap=(1, 1), side=A(1, 0, 0), zig=None, tag='leg', bl=None):
        """st = (point, half width, ahead, behind)"""
        pts = P2([q[0] for q in st]); T = unit(np.gradient(pts, axis=0)); R = []; pf = None
        for i, ((p, rx, rf, rb), t) in enumerate(zip(st, T)):
            f = unit(np.cross(side, t)); f = (-f if f @ pf < 0 else f) if pf is not None else -f if f[1] > 0 and abs(f[1]) > .3 else f; pf = f; x = unit(np.cross(t, f)); x = -x if x @ side < 0 else x; r = []
            for j in range(n): a = (j + .5) / n * math.tau + turn; c, d = math.cos(a), math.sin(a); r.append(P2(p) + x * c * rx * 1.08 + f * d * (rf if d > 0 else rb) * 1.08 + (t * zig[1] * (1 if j % 2 else -1) if zig and zig[0] == i else 0))
            R.append(r)
        return s.loft(R, w, col, both=both, cap=cap, tag=tag, bl=bl)
    def paw(s, bone, p, w, L, h, col, claw=None, n=0, both=True): # a plain rounded foot, no toes
        p = A(*p); q = lambda x, y, z: p + A(x * w, -y * L, z * h - p[2]); R = [[q(x * k, y, z) for x, z in ((-.7, 0), (.7, 0), (1, .5), (.72, t), (-.72, t), (-1, .5))] for y, k, t in ((-.36, .62, 1.9), (-.1, .84, 2.3), (.26, .95, 1.8), (.62, .9, 1.3), (.82, .62, .85))]; return s.loft(R, [bone] * 5, lambda i, j: col, both=both, tag='foot')
    def hoof(s, bone, p, w, L, h, col, both=True):
        p = A(*p); q = lambda x, y, z: p + A(x, -y, z); lo = -p[2]
        for a, b in ((-w, -w * .06), (w * .06, w)): s.loft([[q(a, -L * .5, lo), q(b, -L * .5, lo), q(b, L * .75, lo), q(a, L * .62, lo)], [q(a * .85, -L * .4, lo + h), q(b * .85, -L * .4, lo + h), q(b * .85, L * .22, lo + h), q(a * .85, L * .18, lo + h)]], [bone, bone], lambda i, j: col, both=both)
    # ------------------------------------------------ head
    def head(s, c, R, drop, st, col, jawfrom=4, jbone=(.4, -.35), lip='#7a4a42', gap=.03, over=0, soft=.95, curl=.07):
        """st = stations from the back of the skull to the nose: (forward, top, (x, u) x 5, bottom) in units of R; rows: 0 crown, 1 temple, 2 cheek, 3 lips, 4 jaw, 5 chin"""
        m = len(st); q_ = []
        for i, q in enumerate(st):
            k = soft if i < jawfrom - 1 else 1; g = 0 if i < jawfrom else gap * (.25 if i == jawfrom else 1); u = q[4][1] + (curl if i == jawfrom else curl * .3 if i == jawfrom + 1 else 0); q_.append((q[0], q[1], q[2], q[3], (q[4][0] * k, u), (q[4][0] * k * (1 - g * .6), u - g - (.002 if not g else 0)), q[6], q[7]))
        a, z = q_[0], q_[-1]; q_[0] = (a[0], a[1], a[2], (a[3][0] * .92, a[3][1]), (a[4][0] * .74, a[4][1] + .06), (a[5][0] * .74, a[5][1] + .06), (a[6][0] * .8, a[6][1] + .16), a[7] + .16)
        if not over: y = q_[-2]; q_[-2] = (*y[:5], (y[5][0] * .97, y[5][1]), (y[6][0] * .95, y[6][1] + .02), y[7] + .02); q_[-1] = (z[0], z[1], z[2], z[3], z[4], (z[4][0] * .96, z[4][1] - gap), (z[4][0] * .62, z[4][1] - gap - .07), z[4][1] - gap - .09) # a chin tucked under the nose
        st = q_; col0 = col; col = lambda i, r: (lip if i >= jawfrom else col0(i, 2)) if r == 3 else col0(i, r); back = lambda i, j: over * (i - m + 3) / 2 if i >= m - 2 and 4 <= j <= 8 else 0
        c = A(*c); cs, sn = math.cos(drop), math.sin(drop); F, U = A(0, -cs, -sn), A(0, -sn, cs); s.F, s.U, s.hc, s.R = F, U, c, R; at = s.at = lambda x, f, u: c + A(x * R, 0, 0) + F * f * R + U * u * R; s.bone('jaw', 'head', at(0, *jbone)); G, W = [], []
        for i, q in enumerate(st): h = [(0, q[1]), *q[2:7], (0, q[7])]; h = h + [(-x, u) for x, u in h[-2:0:-1]]; G.append([at(x, q[0] - back(i, j), u) for j, (x, u) in enumerate(h)]); W += [{'jaw': 1} if i >= jawfrom and (j in (4, 5, 6, 7, 8)) else {'head': 1} for j in range(12)]
        row = lambda j: j if j < 6 else 11 - j; m, n = len(G), 12; v = np.concatenate(G); Fc, C = [], []
        for i in range(m - 1):
            for j in range(n): Fc.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)); C.append(col(i, row(j)))
        Fc += [list(range(n))[::-1], [(m - 1) * n + j for j in range(n)]]; C += [col(0, 1), col(m - 2, 4)]; ctr = v.mean(0); vol = sum(np.dot(v[q[0]] - ctr, np.cross(v[q[k]] - ctr, v[q[k + 1]] - ctr)) for q in Fc for k in range(1, len(q) - 1)); Fc = Fc if vol > 0 else [list(q)[::-1] for q in Fc]; s.hst = st; s.meta['nose'] = [round(float(q), 3) for q in (0, at(0, st[-1][0], 0)[2], -at(0, st[-1][0], 0)[1])]
        return s.put(v, Fc, C, W, tag='head', bl=[[.95, .55, .0][i] if i < 3 else 0 for i in range(m) for _ in range(12)])
    def face(s, f, row, t): # a place on the skull: how far along, which row of panels, how far down the row; and the way it faces
        S = s.hst; i = max(k for k in range(len(S) - 1) if S[k][0] <= f); k = (f - S[i][0]) / (S[i + 1][0] - S[i][0]); g = lambda q: P2([(0, q[1]), *q[2:7], (0, q[7])]); a, b = g(S[i]), g(S[i + 1]); h = a + (b - a) * k; p = h[row] + (h[row + 1] - h[row]) * t; e = .05; pt = s.at(p[0], f, p[1]); d1 = s.at(*(lambda z: (z[0], S[i + 1][0], z[1]))(b[row] + (b[row + 1] - b[row]) * t)) - s.at(*(lambda z: (z[0], S[i][0], z[1]))(a[row] + (a[row + 1] - a[row]) * t)); d2 = s.at(h[row + 1][0], f, h[row + 1][1]) - s.at(h[row][0], f, h[row][1]); n = unit(np.cross(d1, d2)); return pt, n if n[0] > 0 else -n
    def eyes(s, f, row, t, r, iris='#3f6b2a', lid='#d8601c', rim='#1d1719', slant=0., tall=1.25, pupil=.72, white=None, at=None, **k): # an upright oval: a ring of colour, a dark middle, one glint
        r *= s.R; p, n = at or s.face(f, row, t); n = unit(n + s.F * (0 if at else .1)); up_ = unit(s.U - n * (s.U @ n)); ax = unit(np.cross(n, up_)); ax = ax if ax @ s.F > 0 else -ax; ax, up_ = ax * math.cos(slant) - up_ * math.sin(slant), up_ * math.cos(slant) + ax * math.sin(slant)
        def disc(a, o, col, c=(0, 0), k=14, glow=0, dome=0): q = np.linspace(0, math.tau, k, endpoint=False); s.put([p + n * o * r + ax * r * (c[0] + a * math.cos(z)) + up_ * r * tall * (c[1] + a * math.sin(z)) for z in q] + [p + n * (o + dome) * r + ax * r * c[0] + up_ * r * tall * c[1]], [(i, (i + 1) % k, k) for i in range(k)], [col] * k, [{'head': 1}] * (k + 1), 'eye', glow, True, 0)
        k = 14; q = np.linspace(0, math.tau, k, endpoint=False); s.put([p + n * o * r + ax * r * a * math.cos(z) + up_ * r * tall * a * math.sin(z) for a, o in ((1.12, -.25), (1.0, .14)) for z in q], [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)], [white or iris] * k, [{'head': 1}] * 2 * k, 'eye', both=True)
        disc(1.0, .14, white or iris, dome=.06); white and disc(.82, .2, iris, dome=.05); disc(pupil * (.86 if white else 1), .24, rim, dome=.05); disc(.2, .32, '#ffffff', (.3, .36), 8, 1)
        b = 'lidL'; s.bone(b, 'head', p - n * r * .9 + up_ * r * .2, True); s.meta['lidax'] = [round(float(q), 3) for q in (ax[0], ax[2], -ax[1])]; s.meta['lidopen'] = 1.0
        top = [p + n * r * .3 + ax * r * x + up_ * r * y * tall for x, y in ((1.05, .55), (.55, .95), (0, 1.08), (-.55, .95), (-1.05, .55))]; bk = [p - n * r * .25 + ax * r * x + up_ * r * y * tall for x, y in ((1.15, .95), (.6, 1.6), (0, 1.75), (-.6, 1.6), (-1.15, .95))]; s.put(top + bk, [(i, i + 1, 6 + i, 5 + i) for i in range(4)] + [(i + 1, i, 5 + i, 6 + i) for i in range(4)], [lid] * 8, [{b: 1}] * 10, both=True); return p, n
    def ear(s, base, d, h, w, col, inner, shape='leaf', face=(.4, 1, .1), deep=.5, rim=.8, n=0, tip=None):
        R = s.R; o = s.at(*base); dv = lambda q: A(q[0], 0, 0) + s.F * q[1] + s.U * q[2]; d = unit(dv(d)); fw = dv(face); fw = unit(fw - d * (fw @ d)); sd = unit(np.cross(d, fw)); sd = sd if sd[0] > 0 else -sd; s.bones_ear or s.bone('earL', 'head', o, True); s.bones_ear = 1
        S = {'leaf': ((-.12, .6), (.06, .82), (.22, .98), (.4, .98), (.58, .8), (.76, .52), (.9, .24), (1, .03)), 'round': ((-.15, .62), (.1, .86), (.3, 1.), (.52, 1.), (.72, .86), (.87, .6), (.96, .32), (1, .05))}[shape]; G = []
        for t, k in S:
            q = lambda x, y: o + sd * x * w * .5 * R * k + d * t * h * R + fw * R * w * .5 * (y * k + deep * .35 - .12 * t * t); a = np.linspace(0, math.pi, 7); b = np.linspace(math.pi, 0, 5); e = min(1, max(.35, (t + .2) * 2.2)) if t < .3 else 1; G.append([q(math.cos(z), -math.sin(z) * deep) for z in a] + [q(math.cos(z) * rim, -math.sin(z) * deep * .62 * e - .03) for z in b])
        s.earo, s.eard, s.earh = o, d, h * R; return s.loft(G, ['earL'] * len(G), lambda i, j: inner if 7 <= j <= 10 and i < len(S) - 2 else tip if tip and i >= len(S) - 4 else col, both=True, tag='ear')
    bones_ear = 0
    def tuft(s, bone, p, d, L, w, col, side=(0, 1, 0), th=.35, both=True, tip=None): # one pointed lock: four long panels
        p, d = A(*p), unit(A(*d)); x = unit(P2(side) - d * (P2(side) @ d)); y = np.cross(d, x); m = p + d * L * .4; v = [p - d * w * .5 + x * w * .5, p - d * w * .5 + y * w * th, p - d * w * .5 - x * w * .5, p - d * w * .5 - y * w * th, m + x * w * .55, m + y * w * th * 1.1, m - x * w * .55, m - y * w * th * 1.1, p + d * L]; F = [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)] + [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)]; c = P2(v).mean(0); q = F[0]; n = np.cross(v[q[1]] - v[q[0]], v[q[2]] - v[q[0]]); F = F if n @ (v[q[0]] + v[q[2]] - 2 * c) > 0 else [f[::-1] for f in F]; return s.put(v, F, [col] * 4 + [tip or col] * 4, [{bone: 1}] * 9, both=both)
    def nose_(s, f, u, w, h, L, col='#241d20'): # a wedge of dark nose leather
        q = lambda x, y, z: s.at(x, f + y, u + z); s.loft([[q(-w, -L, h * .5), q(w, -L, h * .5), q(w * .9, -L * .4, -h * .5), q(-w * .9, -L * .4, -h * .5)], [q(-w, L * .1, h * .42), q(w, L * .1, h * .42), q(w * .85, L * .25, -h * .4), q(-w * .85, L * .25, -h * .4)], [q(-w * .55, L * .55, h * .2), q(w * .55, L * .55, h * .2), q(w * .4, L * .5, -h * .45), q(-w * .4, L * .5, -h * .45)]], ['head'] * 3, lambda i, j: col)
    # ------------------------------------------------ skeleton of a four-legged animal
    def rig4(s, hips, spine, chest, J): # J: hl = hip, stifle, hock, foot; fl = shoulder blade, shoulder, elbow, wrist, foot
        s.bone('hips', 'root', (0, *hips)).bone('spine', 'hips', (0, *spine)).bone('chest', 'spine', (0, *chest))
        for i, p in enumerate(J['hl']): s.bone('HL%dL' % (i + 1), 'HL%dL' % i if i else 'hips', p, True)
        for i, p in enumerate(J['fl']): s.bone('FL%dL' % i, 'FL%dL' % (i - 1) if i else 'chest', p, True)
        s.meta.update(k='quad', H=round(hips[1], 3), L=round(abs(J['hl'][0][1] - J['fl'][1][1]), 3), foot='paw'); return s
    def neckrig(s, a, b, c): s.bone('neck1', 'chest', (0, *a)).bone('neck2', 'neck1', (0, *b)).bone('head', 'neck2', (0, *c)); return s
    def tail(s, pts, rad, col, n=6, m=4, zig=None, tall=1., bone='hips'):
        pts = [A(0, *p) if len(p) == 2 else A(*p) for p in pts]; k = len(pts); N = []
        for i in range(m): s.bone('tail%d' % (i + 1), N[-1] if N else bone, curve(pts, m + 1)[i]); N.append('tail%d' % (i + 1))
        W = [];
        for i in range(k): t = i / (k - 1) * (m - 1); a = min(m - 1, int(t)); W.append({N[a]: 1 - (t - a) + 1e-6, N[min(m - 1, a + 1)]: t - a + 1e-6} if a < m - 1 else {N[a]: 1})
        tall = np.broadcast_to(tall, k); return s.limbs([(p, r, r * q, r * q) for p, r, q in zip(pts, rad, tall)], W, col, n, both=False, zig=zig, tag='tail', bl=[.9] + [0] * (k - 1))

    # ------------------------------------------------ things most four-legged animals share
    def legs4(s, hy, hz, sy, sz, Xh, Xf, th=1., m=1., col=None, foot='paw', fcol='#2e2528', claw='#2a2226', plant=0., fw=1., toes=4, low=1.):
        """hy, hz = hip joint; sy, sz = point of the shoulder blade; th = bone, m = muscle; col(part, i) with i 0..6 down the leg"""
        q, p = hz / .49, sz / .58; e = lambda a, b: a + (b - a) * plant; H = [((Xh * .7, hy + .015 * q, hz * 1.09), .05, .09, .075), ((Xh, hy - .02 * q, hz * .9), .052, .105, .1), ((Xh * 1.13, hy - .08 * q, hz * .685), .042, .06, .085), ((Xh * 1.1, hy - .035 * q, hz * .52), .03, .036, .046), ((Xh * 1.02, hy + e(.02, .0) * q, hz * e(.39, .3)), .019, .021, .027), ((Xh, hy + e(.045, .02) * q, hz * e(.327, .17)), .021, .023, .027), ((Xh, hy + e(.028, .01) * q, hz * .184), .017, .019, .019), ((Xh, hy + e(.017, 0) * q, .035 * q * low), .023, .028, .022)]
        F_ = [((Xf * .7, sy - .0 * p, sz * .985), .04, .05, .065), ((Xf, sy - .035 * p, sz * .775), .048, .075, .09), ((Xf * 1.08, sy - .005 * p, sz * .578), .038, .048, .055), ((Xf * 1.04, sy - .01 * p, sz * .414), .027, .029, .032), ((Xf, sy - .018 * p, sz * .259), .02, .021, .021), ((Xf, sy - .021 * p, sz * .207), .023, .023, .023), ((Xf, sy - .027 * p, sz * .12), .018, .018, .018), ((Xf, sy - .033 * p, .035 * p * low), .024, .028, .022)]
        for c, R, k in (('HL', H, q), ('FL', F_, p)):
            z = lambda i: (m if i < 3 else (m + th) / 2 if i == 3 else th) * k; st = [(a, x * z(i), f * z(i), r * z(i)) for i, (a, x, f, r) in enumerate(R)]; s.limbs(st, ([c + '1L', c + '1L', {c + '1L': 1, c + '2L': 1}] if c == 'HL' else ['FL0L', 'FL1L', {'FL1L': 1, 'FL2L': 1}]) + [c + '2L', {c + '2L': 2, c + '3L': 1}, c + '3L', c + '3L', c + '4L'], lambda i, j: col(c, i, j), bl=[1, .97, .5, .0, 0, 0, 0, 0]); P = st[-1][0]; T = th * k
            if foot == 'paw': s.paw(c + '4L', A(*P), .031 * T * fw, .072 * T * fw, .024 * T * min(1.3, fw), fcol, claw, toes)
            else: s.hoof(c + '4L', A(*P), .026 * T * fw, .062 * T * fw, .036 * T, fcol)
        J = lambda R, i: R[i][0]; return dict(hl=[(Xh * .95, hy, hz), J(H, 2), J(H, 5), J(H, 7)], fl=[(Xf * .6, sy + .03 * p, sz), J(F_, 1), J(F_, 2), J(F_, 5), J(F_, 7)])
    def bones4(s, hy, hz, sy, sz, Xh, Xf, plant=0., low=1.): # the same joints, needed before any skin is hung on them
        t = Fauna.__new__(Fauna); t.limbs = t.paw = t.hoof = lambda *a, **k: None; J = Fauna.legs4(t, hy, hz, sy, sz, Xh, Xf, col=None, plant=plant, low=low); s.rig4((hy, hz * 1.08), (hy * .45, hz * 1.06), (sy * .35, sz * .88), J); return s
    def on(s, t, r): # a point on the trunk: t = station (0..n-1), r = row down the side (0 back .. 5 belly), and which way it faces
        i = min(int(t), len(s.TR) - 2); k = t - i; j = min(int(r), 4); g = r - j; a = lambda u, v: s.TR[u][v]; p = lambda k, g: (a(i, j) * (1 - k) + a(i + 1, j) * k) * (1 - g) + (a(i, j + 1) * (1 - k) + a(i + 1, j + 1) * k) * g; n = unit(np.cross(p(1, g) - p(0, g), p(k, 1) - p(k, 0))); n = n if n[0] > 0 or (abs(n[0]) < .05 and n[2] > 0) else -n; return p(k, g), n
    def stripe(s, t, r0, r1, w, col, bone, bend=.15, off=.007): # a tapering stripe laid on the panels
        m = 18; R = np.linspace(r0, r1, m); V = []
        for i, r in enumerate(R):
            u = i / (m - 1); h = w * .5 * (math.sin(math.pi * min(1, .22 + u * .78)) + .02); t_ = t + bend * math.sin(u * 3); p0 = s.on(t_, r)[0]; g = np.linalg.norm(s.on(min(t_ + .1, len(s.TR) - 1.001), r)[0] - p0) / .1
            for e in (-1, 0, 1): p, n = s.on(np.clip(t_ + e * h / max(g, .02), 0, len(s.TR) - 1.001), r); V.append(p + n * off)
        F = [q for i in range(m - 1) for q in ((3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3), (3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4))]; q = np.cross(V[1] - V[0], V[4] - V[0]); F = F if q @ s.on(t, (r0 + r1) / 2)[1] > 0 else [f[::-1] for f in F]; return s.put(V, F, [col] * len(F), [{bone: 1}] * len(V), both=True)
    def antler(s, st, col, tip, r): # st = lists of points
        for pts, a, b in st: s.limbs([(p, a + (b - a) * i / (len(pts) - 1), a + (b - a) * i / (len(pts) - 1), a + (b - a) * i / (len(pts) - 1)) for i, p in enumerate(pts)], ['head'] * len(pts), lambda i, j: tip if i == len(pts) - 2 else col, n=5)

    # ------------------------------------------------ light and colour
    def fade(s, tag, col, f): s.fades.append((tag, hx(col), f)); return s # f(points, normals) -> how much of the colour
    def done(s):
        def smooth(m): # light runs smoothly over a piece, but not round its sharpest corners
            v, f = m['v'], m['f']; fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); key = np.unique(np.round(v, 5), axis=0, return_inverse=True)[1].reshape(-1); n = np.zeros((key.max() + 1, 3)); [np.add.at(n, key[f[:, i]], fn) for i in range(3)]; N = unit(n)[key]; U = np.zeros_like(v); [U.__setitem__(f[:, i], unit(fn)) for i in range(3)]; h = m.get('hard', 0); flip = (N * U).sum(1) < .15; N[flip] = U[flip]; return unit(N * (1 - h) + U * h)
        for m in s.M: m['n'] = smooth(m)
        T = next(m for m in s.M if m['tag'] == 'trunk')
        for m in s.M:
            b = m['bl']
            if b.any(): # where a limb leaves the body it borrows the body's light, so that no seam shows
                i = np.where(b > 0)[0]; d = np.linalg.norm(m['v'][i][:, None] - T['v'][None], axis=2); w = 1 / (d ** 2 + 2e-4) ** 1.5; w = w * ((T['n'][None] * m['n'][i][:, None]).sum(2) > -.2); g = unit((w[:, :, None] * T['n'][None]).sum(1)); m['n'][i] = unit(m['n'][i] * (1 - b[i])[:, None] + g * b[i][:, None])
            for tag, c, f in s.fades:
                if m['tag'] == tag or tag == '*' and m['tag'] in ('trunk', 'leg', 'head', 'tail', 'ear'): m['c'] = mix(m['c'], c, np.clip(f(m['v'], m['n']), 0, 1))
            q = np.concatenate([np.round(m['v'], 5), np.round(m['n'], 2), np.round(m['c'], 3), np.round(m['w'], 3), m['m'][:, None], m['g'][:, None]], 1); _, a, r = np.unique(q, axis=0, return_index=True, return_inverse=True); r = r.reshape(-1); m['f'] = r[m['f']]
            for k in 'vncwmg': m[k] = m[k][a]
        N = np.concatenate([m['n'] for m in s.M]); super().done(); s.data['n'] = base64.b64encode(np.round(np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1) * 127).astype('i1').tobytes()).decode(); return s

    def keel(s, bone, p, n, L, h, w, col, both=True, lean=.3): # a low ridge of hide, rising to a point towards the back
        p, n = P2(p), unit(P2(n)); a = unit(A(0, 1, 0) - n * n[1]); x = np.cross(n, a); q = p - n * .008; v = [q - a * L * .5, q + x * w * .5 + a * L * .1, q + a * L * .5, q - x * w * .5 + a * L * .1, p + n * h + a * L * lean]; F = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]; F = F if np.cross(v[1] - v[0], v[4] - v[0]) @ (v[0] + v[1] - 2 * p) > 0 else [f[::-1] for f in F]; return s.put(v, F, [col] * 4, [{bone: 1}] * 5, both=both, hard=.5)
    def ball_(s, bone, c, r, col, n=8, m=5, both=True, tag=''): # a plain rounded lump
        G = [[A(*c) + A(r[0] * math.sin(t) * math.cos(a), r[1] * math.sin(t) * math.sin(a), r[2] * math.cos(t)) for a in np.linspace(0, math.tau, n, endpoint=False)] for t in np.linspace(.12, math.pi - .12, m)]; return s.loft(G, [bone] * m, (lambda i, j: col) if isinstance(col, str) else col, both=both, tag=tag)
