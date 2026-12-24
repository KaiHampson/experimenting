"""Fleshy bodies. Every land creature is a barrel of a body on thick column legs that end in a clean flat stump, a big head,
solid ears and eyes that sit exactly on the skin.  Nothing thinner than the mesh can hold: no toes, no wiry shanks."""
from sculpt import *
import sculpt
C = {}
def beast(f): C[f.__name__.rstrip('_')] = f; return f
V = lambda *a: A(*a)
# ---------------------------------------------------------------- painting: every patch has one clean edge
def patch(b, col, c, r, e=.05, amt=1, rot=0, one=False): # an egg-shaped area of colour, the same on both sides
    c, r, R = A(*c), A(*r), rotm(rot, 0, 0)
    def f(P, N, K): q = (P if one else np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)) - c; return mix(K, hx(col), amt * ss(1 + e, 1 - e, np.linalg.norm((q @ R) / r, axis=1)))
    return b.paint(f)
def below(b, col, z, e=.012, y=None): return b.paint(lambda P, N, K: mix(K, hx(col), ss(z + e, z - e, P[:, 2]) * (1 if y is None else (P[:, 1] > y[0]) & (P[:, 1] < y[1]))))
def tint(b, col, f, amt=1): return b.paint(lambda P, N, K: mix(K, hx(col), amt * np.clip(f(P, N), 0, 1)))
def spots(b, col, f, size=.25, seed=1, where=None, amt=1, sq=(1, 1, 1)): return tint(b, col, lambda P, N: ss(size + .04, size - .04, cells(P * sq, f, seed)[0]) * (1 if where is None else where(P, N)), amt)
def back(z, e=.04): return lambda P, N: ss(z - e, z + e, P[:, 2])
# ---------------------------------------------------------------- body
def plump(name, col, L=.7, D=.4, W=.2, leg=.15, lr=.075, rump=1., mid=1., chest=1., arch=0., slope=0., mat='fur', hoof=None, sock=None, stance=.62, foot=1.18, top=1.5, belly=None, k=.5, splay=0, lf=1., hfoot=1., hy=None, fy=None, thigh=1.):
    """L length, D depth, W half width, leg = daylight under the belly, lr = leg radius, slope = shoulders higher than hips"""
    b = Beast(name, col, col, mat, D * .1); b.uz = (-3, -2); b.floor = lr * 9; zc = leg + D * .5; r = min(W, D * .5) * .92; e = L * .5 - r * .8; hz, fz = zc - D * .12 - slope * .5, zc - D * .12 + slope * .5
    hy = e + r * .25 - lr * .3 if hy is None else hy; fy = -e - r * .12 if fy is None else fy; X = W * stance + splay; b.D, b.W, b.L, b.leg, b.lr, b.zc, b.K = D, W, L, leg, lr, zc, k; b.hy, b.sy = hy, fy; b.footy = {}
    b.bone('hips', 'root', (0, e, zc - slope * .4)).bone('spine', 'hips', (0, e * .3, zc)).bone('chest', 'spine', (0, -e * .55, zc + slope * .4))
    S = lambda y, q, dz: ((0, y, zc + dz), (W * q, D * .5 * q)); st = [S(e, rump * .96, -slope * .5), S(e * .45, (rump + mid) * .5, -slope * .2 + arch * .7), S(-e * .1, mid, arch), S(-e * .55, (mid + chest) * .51, slope * .2 + arch * .7), S(-e, chest * .98, slope * .5)]
    b.limb(['hips', 'hips', 'spine', 'chest', 'chest'], [s[0] for s in st], [s[1] for s in st], n=21, k=.02)
    J = {}
    for c, y, z, g in (('HL', hy, hz, 1), ('FL', fy, fz, -1)):
        h = z; q_ = min(1, max(0, (leg / b.lr - 3.) / 2.2)) * (1 if c == 'HL' else .35); p = [A(X, y, z), A(X * 1.03, y - g * (.05 + .05 * q_) * h, z * .64), A(X * 1.02, y + g * (.045 + .085 * q_) * h, z * (.36 + .02 * q_)), A(X * 1.02, y + g * .03 * q_ * h, z * .12)]; J[c] = p
        if c == 'FL': b.bone('FL0L', 'chest', (X * .7, y, z * 1.12), 1)
        for i in range(4): b.bone('%s%dL' % (c, i + 1), '%s%dL' % (c, i) if i else ('hips' if c == 'HL' else 'FL0L'), p[i], 1)
        b.footy[c] = y + g * .03 * q_ * h; lr = b.lr * (lf if c == 'FL' else 1); T = lr * top * (1.08 if c == 'HL' else 1) * thigh; kk = max(lr * k * 3.2, D * .16)
        b.limb([c + '1L', c + '1L', c + '2L', c + '3L', c + '4L'], [A(X * .72, y, z + T * .7), A(X * .9, y, z), A(X * .98, y - g * (lr * .12 + .075 * q_ * h), z * .62), A(X, y + g * (lr * .1 + .105 * q_ * h), z * (.32 + .05 * q_)), A(X, y - lr * .12 + g * .03 * q_ * h, lr * .7)], [(T * .62, T * .8), (T, T * 1.22), (lr * (1 + (top - 1) * .5), lr * (1.05 + (top - 1) * .7)), (lr * (.96 - .14 * q_), lr * (1 - .08 * q_)), (lr * foot * .96, lr * foot * 1.08)], n=19, k=kk, both=True); q = hfoot if c == 'HL' else 1; b.ell(c + '4L', A(X, y + g * .03 * q_ * h - lr * (.14 + (q - 1) * .8), lr * .6), (lr * foot * .99, lr * foot * 1.12 * q, lr * .72), k=lr * .3, both=True)
    lr = b.lr
    if hoof: below(b, hoof if isinstance(hoof, str) else hoof[0], lr * (.95 if isinstance(hoof, str) else hoof[1]), lr * .05)
    if sock: (lambda c_, z_: b.paint(lambda P, N, K: mix(K, hx(c_), ss(z_ + lr * .12, z_ - lr * .12, P[:, 2]) * (np.abs(P[:, 0]) < X + lr * 2) * (np.abs(P[:, 1]) < e + r * 1.3))))(*sock)
    if belly: patch(b, belly, (0, -e * .05, leg + D * .1), (W * .8, L * .5, D * .2))
    H = (hz + fz) / 2; b.meta.update(k='quad', H=round(H, 3), lieY=round(min(.8, leg * .93 / H), 3), foot='paw', plant=1, L=round(e * 2, 3), short=1 if leg < lr * 4 else 0, bow=.2, eatmax=.5 if leg < lr * 4 else 1.15, foldH=[[.45, -.42, .75], [.1, -.35, -.9], [.05, -.3, .9]], foldF=[[.3, -.6, -.55], [.05, -.35, .9], [0, -.2, .9]], sway=.045); leg >= lr * 4 and [b.meta.pop(q) for q in ('foldH', 'foldF', 'bow')]; b.H = H; b.e, b.r = e, r; return b
def nail(b, col='#e6d8c0', n=3, r=.3): # big nails, only for big feet
    lr = b.lr
    for c, y in (('HL4L', b.hy), ('FL4L', b.sy)):
        X = next(q[2][0] for q in b.bones if q[0] == c)
        for i in range(n): a = (i - (n - 1) / 2) * .66; p, m = b.hit((X, y - lr * .1, lr * .34), (math.sin(a), -math.cos(a), 0)); b.ball(c, p - m * lr * .1, (lr * r, lr * .17, lr * r * 1.05), col, 'bone', 12, both=True, rot=(0, 0, a))
def neck(b, to, r0, r1, y=None, z=None, bend=0., k=.1, col=None): # from the chest to the middle of the head
    a = A(0, b.sy * .82 if y is None else y, b.zc + b.D * .12 if z is None else z); t = A(0, *to); m = (a + t) / 2 + A(0, bend, -bend * .3); b.bone('neck1', 'chest', a * .75 + t * .25).bone('neck2', 'neck1', m * .6 + t * .4).bone('head', 'neck2', t); b.limb(['chest', 'neck1', 'neck2', 'head'], [a, a * .5 + m * .5, m * .5 + t * .5, t], [r0, r0 * .75 + r1 * .25, r0 * .3 + r1 * .7, r1], k=k, n=13, col=col); b.nk = t; return b
# ---------------------------------------------------------------- head: everything in units of the skull's radius
def noggin(b, R, drop=.25, wide=1., tall=.95, muz=.5, mw=.5, mh=.42, mz=-.28, tip=1., cheek=1., mcol=None, chin=None, nose='#2a2022', nw=.42, nh=.3, nz=.35, nmat='wet', eye=(.62, .62, .28), er=.27, iris='#7a4a22', white='#fbf7f0', lid=None, lidup=.72, look=None, slit=0, pupil=.55, smile=.62, sz=-.42, brow=0., jawk=1., scol='#3a2526'):
    """drop = how far the face points down; muz = how far the muzzle reaches past the skull; eye = direction from the middle of the skull"""
    c = b.nk; cs, sn = math.cos(drop), math.sin(drop); F, U = A(0, -cs, -sn), A(0, -sn, cs); at = lambda x, f, u: c + A(x * R, 0, 0) + F * f * R + U * u * R; dr = lambda x, f, u: A(x, 0, 0) + F * f + U * u; rot = (drop, 0, 0); b.R, b.at, b.dr, b.F, b.U, b.hr, b.hat, b.big = R, at, dr, F, U, rot, at, 1
    b.bone('jaw', 'head', at(0, .3, mz - mh * .4)); b.ell('head', c, (R * wide, R, R * tall), rot, k=R * .35)
    if cheek: b.ell('head', at(.42 * wide * cheek, .34, -.3), (R * .52 * cheek, R * .55, R * .5), rot, k=R * .3, both=True)
    if brow: b.ell('head', at(eye[0] * .95, eye[1] * .8, eye[2] + .3), (R * .32, R * .3, R * .16 * (1 + brow)), rot, k=R * .16, both=True)
    end = 1 + muz - mw * .7 * tip
    b.limb(['head', 'head', 'head'], [at(0, .25, mz * .6), at(0, .55 + muz * .35, mz * .9), at(0, end, mz)], [(R * mw * 1.35, R * mh * 1.4), (R * mw * 1.08, R * mh * 1.1), (R * mw * tip, R * mh * tip)], k=R * .28, col=mcol)
    b.ell('jaw', at(0, (.6 + end) * .5, mz - mh * .38 * jawk), (R * mw * .8, R * (.35 + muz * .5), R * mh * .66 * jawk), rot, k=R * .16, col=chin or mcol)
    np_, nn = b.hit(at(0, end, mz), dr(0, 1, nz * 1.6)); b.nose = np_; b.meta['nose'] = [round(float(q), 3) for q in (np_[0], np_[2], -np_[1])]
    if nose: b.ball('head', np_ - nn * R * nh * .3, (R * nw * .5, R * nh * .52, R * nh * .5), nose, nmat, 14, rot=(drop - .25, 0, 0))
    b.er = R * er; E = []
    p, n = b.hit(at(0, .05, 0), dr(*eye)); lk = unit(n * .8 + dr(.25, .75, .02)) if look is None else unit(A(look[0], 0, 0) + F * look[1] + U * look[2]); b.eyeat = (p - n * R * er * .5, R * er, lk, iris, lid, white, lidup, slit, pupil)
    b.mouthat = (at(0, end - mw * .1, mz), smile, sz, scol, R * .028, nz)
    return b
def ear(b, p, d, h, w, inner=None, shape='point', face=(.45, 1, .1), thick=.26, tip=None, flop=0., k=.18, col=None, base=None): # solid ears, in skull radii; p = direction on the skull
    R = b.R; o, n = b.hit(b.at(0, 0, 0), b.dr(*p)); d = unit(b.dr(*d)); fw = unit(b.dr(*face)); fw = unit(fw - d * (fw @ d)); sd = unit(np.cross(d, fw)); b.bone('earL', 'head', o - n * R * .05, 1)
    W_ = {'point': [.62, .95, .74, .3], 'round': [.62, 1, 1, .62], 'leaf': [.42, .9, .92, .34], 'long': [.6, .82, .95, .82, .42], 'wide': [.5, .95, 1.1, .8]}[shape]; m = len(W_); cur = lambda t: o - d * R * w * .3 + d * h * R * t + fw * flop * R * t * t - (A(0, 0, 1) * abs(flop) * R * .55 * t ** 3 if flop else 0); pts = [cur(i / (m - 1) * (1 - W_[-1] * w * .5 / h)) for i in range(m)]; L_ = Limb(pts, [(q * w * R, max(.3, q) * w * R * thick + .1 * w * R * (i == 0)) for i, q in enumerate(W_)], 13, sd); b.add(L_, ['earL'], k=R * k * .8, col=col, both=True)
    if inner or tip:
        I = Limb([q + fw * w * R * thick * .6 for q in pts], [(q * w * R * .66, w * R * thick * .75) for q in W_], 13, sd)
        def f(P, N, K):
            s_ = np.where(P[:, 0] < 0, -1, 1); Q = P * np.stack([s_, s_ * 0 + 1, s_ * 0 + 1], 1); M = N * np.stack([s_, s_ * 0 + 1, s_ * 0 + 1], 1); e_, _ = L_.d(Q); on = e_ < R * .03; far = (Q - o) @ d > R * .06
            if inner: K = mix(K, hx(inner), on * far * ss(.15, .35, M @ fw) * (I.d(Q)[0] < 0))
            if tip: K = mix(K, hx(tip[0]), on * ss(tip[1] - .04, tip[1] + .04, ((Q - o) @ d) / (h * R)))
            return K
        b.paint(f)
    return b
def tail(b, pts, rad, col=None, n=3, k=.05, bone='hips', mat=None):
    p = curve(pts, n + 1); N = []
    for i in range(n): b.bone('tail%d' % (i + 1), N[-1] if N else bone, p[i]); N.append('tail%d' % (i + 1))
    b.limb(N + [N[-1]], pts, rad, k=k, col=col, mat=mat, n=max(11, len(pts) * 5)); return N
def lock(b, bone, p, d, L, w, col=None, k=.45, both=False, curl=.0, mat=None, flat=.7, side=(1, 0, 0)): # one fat lock of hair, melted into the coat at its root
    p, d = A(*p), unit(A(*d)); g = A(0, 0, -1) * curl * L; b.limb(bone, [p - d * w * .4, p + d * L * .45 + g * .25, p + d * L + g], [(w, w * flat), (w * .86, w * .8 * flat), (w * .1, w * .1)], k=w * k, col=col, both=both, n=9, mat=mat, side=side)
def ruff(b, bone, c, r, n, L, w, col, d=(0, .4, -1), a0=0., a1=math.tau, curl=.1, k=.4, tilt=0., jit=.0, seed=1): # a ring of locks round a neck
    q = random.Random(seed); n_ = n
    for i in range(n_): a = a0 + (a1 - a0) * (i + .5) / n_; o = A(math.sin(a) * r[0], math.sin(tilt) * -math.cos(a) * r[1], math.cos(a) * r[1]); u = unit(o); lock(b, bone, A(*c) + o, u * .55 + A(*d) * .8, L * (1 + q.uniform(-jit, jit)), w, col, k, curl=curl)
def horn(b, pts, rad, col='#cbb48a', tip='#f3e6c8', ridge=0., n=18, both=True, seg=12, bone='head'): b.tube(bone, pts, rad, col, tip, n=n, seg=seg, both=both, ridge=ridge)
def finish(b, tris=5600, res=150, wmul=1.):
    b.meta['keep'] = 1.; b.meta.setdefault('tones', 14); b.skin(tris, res, b.D * .085 * wmul if hasattr(b, 'D') else .03)
    if hasattr(b, 'eyeat'):
        p, r, lk, iris, lid, white, lidup, slit, pupil = b.eyeat
        if lid is None: q = b.at(0, .2, .9); lid = b.tones(np.array([b.hit(b.at(0, 0, 0), b.dr(.3, .5, .9))[0]]), np.array([[0, 0, 1.]]))[0][0] * .88
        b.eye(b.meta.pop('eyebone', 'head'), p, r, lk, iris, lid, slit, white=white, lidup=lidup, pupil=pupil)
        o, w, sz, col, th, nz = b.mouthat
        if w:
            T = [b.hit(o, b.dr(math.sin(a) * 1.1, math.cos(a), sz * (1 - .55 * abs(a / w) ** 2.2)))[0] for a in np.linspace(-w * 1.5, w * 1.5, 11)]; b.tube('head', T, [th * .4, th, th, th, th * .4], col, n=22, seg=6, mat='skin')
    return b
