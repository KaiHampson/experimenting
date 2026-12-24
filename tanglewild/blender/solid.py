"""Parts for things with wings, shells and fins.  Every part has real thickness."""
from plush import *
def plume(b, bone, p, d, L, w, col, tip=None, flat=.2, both=True, mat='feather', prof=(.45, .95, 1, .8, .28), bend=0., n=9): # one fat feather
    p, d = A(*p), unit(A(*d)); c0, c1 = hx(col), hx(col if tip is None else tip); pts = [p + d * L * t - A(0, 0, 1) * bend * L * t * t for t in (0, .33, .66, 1)]
    k = len(b.M); b.tube(bone, pts, [q * w * .5 for q in prof], c0, c1, n=n, seg=14, mat=mat, both=both, flat=flat)
    for m in b.M[k:]: t = np.repeat(np.linspace(0, 1, n), len(m['v']) // n); t = np.append(t, [1] * (len(m['v']) - len(t))); m['c'] = mix(np.tile(c0, (len(t), 1)), c1, ss(.62, .7, t))
def wing(b, sh, span, chord, col, mid, tip, arm=.03, n=(2, 3, 4), th=.17, mat='feather'):
    """opened flat to the side; each joint carries its own feathers, so the wing folds like a fan"""
    s = A(*sh); el = s + A(span * .22, .1 * span, .01); wr = el + A(span * .24, -.13 * span, .0); hd = wr + A(span * .16, .02 * span, 0); b.bone('W1L', 'chest', s, 1).bone('W2L', 'W1L', el, 1).bone('W3L', 'W2L', wr, 1)
    for bn, p, q, r0, r1 in (('W1L', s - A(.02, 0, 0), el, arm * 1.5, arm * 1.25), ('W2L', el, wr, arm * 1.25, arm), ('W3L', wr, hd, arm, arm * .6)): b.tube(bn, [p, q], [r0, r1], col, n=5, seg=12, mat=mat, both=True, flat=.8)
    def row(bn, p0, p1, k, d0, d1, L0, L1, w, c0, c1, z):
        for i in range(k): t = i / max(1, k - 1); a = d0 + (d1 - d0) * t; plume(b, bn, p0 + (p1 - p0) * t + A(0, 0, z - .002 * i), (math.sin(a), math.cos(a), 0), L0 + (L1 - L0) * t, w, c0, c1, th, mat=mat)
    row('W1L', s + A(.01, 0, 0), el, n[0], .02, .1, chord * .8, chord * .9, chord * .62, mid, tip, 0); row('W2L', el, wr, n[1], .08, .3, chord * .92, chord, chord * .5, mid, tip, .004); row('W3L', wr, hd, n[2], .4, 1.36, chord * 1.05, span * .42, chord * .38, mid, tip, .008)
    q = arm * .55; row('W1L', s, el, 2, .05, .1, chord * .5, chord * .5, chord * .55, col, None, q); row('W2L', el, wr, 2, .12, .28, chord * .52, chord * .5, chord * .5, col, None, q); row('W3L', wr, hd, 3, .45, 1.3, chord * .5, span * .22, chord * .32, col, None, q)
def birdie(name, col, st, leg, nk, legr=.02, foot=.05, stance=.055, legcol='#e09a3a', thigh=1., belly=None, mat='feather'):
    """st = body stations tail to breast (y, z, half width, half height); leg = (hip y, hip height); nk = neck points (y, z, r)"""
    b = Beast(name, col, col, mat, .03); b.uz = (-3, -2); b.floor = legr * 5; hy, hz = leg; m = st[len(st) // 2]; b.D = st[2][3] * 2; b.bone('hips', 'root', (0, hy, hz)).bone('spine', 'hips', (0, m[0] + .01, m[1])).bone('chest', 'spine', (0, st[-2][0], st[-2][1])); b.limb(['hips', 'hips', 'spine', 'chest', 'chest'], [(0, s[0], s[1]) for s in st], [(s[2], s[3]) for s in st], n=26, k=.02)
    x = stance; P = [A(x, hy, hz), A(x * 1.05, hy - .22 * hz, hz * .7), A(x * 1.02, hy + .08 * hz, hz * .4), A(x * 1.05, hy - .04 * hz, legr * .9)]; [b.bone('HL%dL' % (i + 1), 'HL%dL' % i if i else 'hips', p, 1) for i, p in enumerate(P)]
    b.limb(['HL1L', 'HL1L', 'HL2L'], [P[0] + A(0, 0, hz * .1), (P[0] + P[1]) / 2, P[1] * .7 + P[2] * .3], [legr * 3 * thigh, legr * 2.5 * thigh, legr * 1.35], k=.04, both=True); b.limb(['HL2L', 'HL3L', 'HL4L'], [P[1] * .8 + P[2] * .2, P[2], P[3]], [legr * 1.15, legr, legr], k=legr * .6, both=True, col=legcol, mat='skin'); b.ell('HL4L', P[3] + A(0, -foot * .38, -legr * .1), (foot * .62, foot, legr * .95), k=legr * .8, both=True, col=legcol, mat='skin'); b.feet = P[3]
    n = [A(0, *q[:2]) for q in nk]; c = curve([list(p) + [q[2]] for p, q in zip(n, nk)], 9); b.bone('neck1', 'chest', c[1][:3]).bone('neck2', 'neck1', c[4][:3]).bone('head', 'neck2', n[-1]); b.limb(['chest', 'neck1', 'neck2', 'head'], n, [q[2] for q in nk], n=14, k=.05); b.nk = n[-1]; b.meta.update(k='bird', H=round(hz, 3)); belly and patch(b, belly, (0, st[-2][0], st[-2][1] - st[-2][3] * .55), (st[-2][2] * .95, st[2][2] * 1.5, st[2][3] * .8)); return b
def face(b, R, eye=(.62, .62, .3), er=.27, iris='#5a3418', **k): return noggin(b, R, **{**dict(drop=.1, muz=.0, mw=.4, mh=.4, nose=None, smile=0, cheek=.75, eye=eye, er=er, iris=iris), **k})
def beak(b, L, w, h, col, tip=None, hook=0., low=.8, dz=-.12, flat=None): # two solid halves
    o, n = b.hit(b.at(0, 0, dz), b.dr(0, 1, 0)); F, U = b.F, b.U; o = o - F * w * .5; b.tube('head', [o + U * h * .3, o + F * L * .5 + U * h * .28, o + F * (L * .9 + w * .5) + U * h * (.1 - hook)], [w * .55, w * .46, w * .1], col, tip, n=11, seg=14, flat=h / w * .95, mat='bone'); b.tube('jaw', [o - U * h * .22, o + F * L * .45 - U * h * .25, o + F * (L * low + w * .3) - U * h * .16], [w * .46, w * .36, w * .08], hx(col) * .82, None, n=9, seg=12, flat=h / w * .6, mat='bone'); b.nose = o + F * L; b.meta['nose'] = [round(float(q), 3) for q in (b.nose[0], b.nose[2], -b.nose[1])]
def fan(b, p, n, L, spread, w, col, tip, up=0.): b.bone('tail1', 'hips', p); [plume(b, 'tail1', A(*p) + A(0, 0, .004 * i), (math.sin(a), math.cos(a), up), L * (1 - .1 * abs(a)), w, col, tip, .22, both=False) for i in range(n) for a in [((i / max(1, n - 1)) - .5) * spread]]
def see(b, bone, o, d, r, iris='#5a3418', white='#fbf7f0', look=(.6, -.75, .05), sink=.45, lid=None, lidup=.75, pupil=.6, slit=0): # an eye that sits on the skin
    p, n = b.hit(o, d); lk = unit(n * .6 + unit(A(*look)) * .6); lid = b.tones(p[None], n[None])[0][0] * .85 if lid is None else lid; return (bone, p - n * r * sink, r, lk, iris, lid, slit, white, lidup, pupil)
def put(b, e): b.eye(e[0], e[1], e[2], e[3], e[4], e[5], e[6], white=e[7], lidup=e[8], pupil=e[9])
def grin(b, o, w=.6, drop=-.35, up=.5, th=.006, col='#3a2526', bone='head', F=(0, -1, 0), far=2.): # a smile drawn on the skin
    F = unit(A(*F)); U = unit(np.cross(F, (1, 0, 0))); T = [b.hit(o, A(math.sin(a), 0, 0) + F * math.cos(a) + U * drop * (1 - up * abs(a / w) ** 2), far)[0] for a in np.linspace(-w, w, 11)]; b.tube(bone, T, [th * .5, th, th, th * .5], col, n=20, seg=6, mat='skin')
def limbleg(b, k, pts, r, col, foot=None, parent='chest', mat='wet'): # a jointed leg as thick as a finger, with a round end
    P = [A(*p) for p in pts]; [b.bone('N%d%dL' % (k, i + 1), 'N%d%dL' % (k, i) if i else parent, P[i], 1) for i in range(4)]
    b.limb(['N%d1L' % k, 'N%d2L' % k, 'N%d3L' % k, 'N%d3L' % k], P, [r, r * 1.05, r * .95, r * .85], both=True, k=r * .8, col=col, mat=mat, n=13); b.ell('N%d4L' % k, P[3] * (1, 1, 0) + A(0, 0, r * .75), (r * 1.15, r * 1.25, r * .9), k=r * .6, both=True, col=foot or col, mat=mat)
def feel(b, at0, pts, r, col, tip, ball=0, key=1, both=True):
    P = [A(*p) for p in pts]; c = curve(P, 4); ns = ['fee%d%sL' % (key, x) for x in 'abc']; [b.bone(q, ns[i - 1] if i else at0, c[i], both) for i, q in enumerate(ns)]; b.tube(ns, P, [r, r * .8], col, n=12, seg=10, mat='wet', both=both); ball and b.ball(ns[-1], P[-1], ball, tip, 'skin', 14, both=both)
def fin(b, bones, pts, rad, side, col=None, tip=None, both=False, k=.03, mat='wet', n=15): # rad = (wide, thick)
    b.limb(bones, pts, rad, side=side, col=col, both=both, k=k, mat=mat, n=n)
def pane(b, bn, pts, c0, c1, th=.006, rim=.82, z=0, both=True, mat='leaf', dots=None): # a wing cut from a sheet with two sides and a round edge
    P = np.array([A(*p) for p in pts]) + A(0, 0, z); o = P[0]; n = 25; R = curve(P[1:], n); lay = lambda s: [o + (R - o) * k + A(0, 0, s * th * h) for k, h in ((.35, 1), (rim - .02, .9), (rim + .02, .9), (.97, .7), (1, 0))]; h0, h1 = hx(c0), hx(c1)
    for s in (1, -1):
        L = lay(s); V = [o + A(0, 0, s * th)] + [q for r in L for q in r]; F = [(0, i + 1, i + 2) for i in range(n - 1)] + [(1 + k * n + i, 1 + k * n + n + i, 2 + k * n + n + i, 2 + k * n + i) for k in range(4) for i in range(n - 1)]; cs = [h0] * (1 + 2 * n) + [h1] * (3 * n); nz = np.cross(R[8] - o, R[4] - o)[2]; F = F if (nz > 0) != (s > 0) else [f[::-1] for f in F]; b.mesh(V, F, bn, np.array(cs), mat, both=both)
    if dots: [b.ball(bn, o + (R[i] - o) * .9 + A(0, 0, th * .6), (.012, .012, .004), dots, mat, 12, both=both) for i in range(3, n - 2, 3)]
