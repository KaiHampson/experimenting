from anatomy import *
C = {}
def beast(f): C[f.__name__.rstrip('_')] = f; return f
near = lambda P, c, r: np.exp(-(np.linalg.norm(P - A(*c), axis=1) / r) ** 4)
speck = lambda b, s=.12, f=9: None
def blossom(b, bone, t, f, r, c1, c2, mid, n=5, up=.5, seed=0, glow=0):
    f = unit(A(*f)); u = unit(np.cross(f, (0, 1, .1))); w = np.cross(f, u)
    for j in range(n): a_ = j / n * math.tau + seed; d = u * math.cos(a_) + w * math.sin(a_); b.card(bone, t, t + (d + f * up) * r, r * 4.4 / n, c1, c2, up=f, cup=.3, curl=.12, shape='petal', nu=3, nv=1, glow=glow)
    b.ball(bone, t + f * r * .14, r * .2, mid, 'leaf', 6)
def shroom(b, bone, p, h, r, cap, stem='#e8dcc6', up=(0, 0, 1), dots='#fff4e0', glow=0, gill=None):
    p, up = A(*p), unit(A(*up)); u = unit(np.cross(up, (0, 1, .01))); w = np.cross(up, u); b.tube(bone, [p - up * h * .2, p + up * h * .5 + u * h * .05, p + up * h], [r * .24, r * .17, r * .2], stem, n=4, seg=7, mat='skin'); prof = [(1.0, -.1), (1.04, .0), (.9, .3), (.6, .56), (.25, .7), (0.01, .74)]; seg = 12; V, C, N = [], [], []
    for i, (a, z) in enumerate(prof):
        for j in range(seg): t = j / seg * math.tau; d = u * math.cos(t) + w * math.sin(t); V.append(p + up * (h + z * r) + d * a * r); C.append(hx(cap) * (.62 + .45 * min(1, i / 2.5)))
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(5) for j in range(seg)]; k = len(V); V.append(p + up * (h + r * .08)); C.append(hx(gill or stem)); F += [(k, (j + 1) % seg, j) for j in range(seg)]; b.mesh(V, F, bone, np.array(C), 'skin', glow)
    if dots:
        for i in range(5): t = i * 2.4; q = .3 + .13 * i; d = u * math.cos(t) + w * math.sin(t); z = np.interp(q, [0, .25, .6, .9, 1.04], [.74, .7, .56, .3, 0]); b.ball(bone, p + up * (h + (z - .01) * r) + d * q * r, (r * .13, r * .13, r * .06), dots, 'skin', 6, glow=glow)
@beast
def rabbit():
    b = quad('rabbit', '#a98256', '#f0e4d0', H=.31, L=.25, depth=.175, width=.092, tuck=.0, rump=1.18, bone=1.05, meat=1.15, neck=(.085, .75, .07, .062), k=.045, Hs=.27, plant=.6, toes=.95, sag=-.02)
    at = skull(b, R=.078, muz=.048, mw=.032, mh=.032, drop=.42, stop=.35, er=.0225, eye=(.8, .26, .32), iris='#5a3420', cheek=1.15, wide=.82, nose='#c47a72', look=(1, -.35, .05), munder='#f4ead8')
    ear(b, at, .078, .03, -.03, .055, .22, .2, .07, '#a07a50', '#e8b8a8', lean=.28, tip='#5a4028'); b.ell('hips', (0, .2, .25), .042, k=.02, col='#fbf4e8', under='#ffffff'); b.bone('tail1', 'hips', (0, .19, .25))
    speck(b); b.paint(lambda P, N, C: mix(C, hx('#6f5232'), .5 * ss(.5, 1, N[:, 2] + .4 * fbm(P, 12)))); b.meta.update(gait='hop', flex=.34, tail=1, lieneck=.1)
    b.skin(2300, 130); return b
@beast
def bear():
    b = quad('bear', '#5b4030', '#6e5240', H=.84, L=.86, depth=.56, width=.255, tuck=-.1, rump=1.05, bone=1.75, meat=1.08, neck=(.24, .3, .21, .17), k=.08, Hs=.88, plant=.95, hump=.07, toes=1.0, stance=.72)
    at = skull(b, R=.185, muz=.16, mw=.072, mh=.075, drop=.3, stop=.42, er=.026, eye=(.5, .3, .72), iris='#6a4020', cheek=1.1, wide=.96, mcol='#9a7556', munder='#a8866a', look=(.6, -.8, .1))
    b.bone('earL', 'head', at(.125, -.05, .12), 1); b.ell('earL', at(.135, -.05, .155), (.058, .032, .062), k=.03, both=True); b.ell('earL', at(.135, -.018, .16), (.034, .02, .038), k=.015, sub=True, both=True); tail(b, [(0, .56, .74), (0, .62, .68)], [.05, .035], n=1)
    speck(b, .16, 6); b.meta.update(gait='heavy', sway=.07, nod=.03, lieneck=.2)
    b.skin(3000, 150); fluff(b, 'chest', [((0, -.5, .7), .16)], 14, None, None, .1, .05, (0, .1, -1))
    return b
@beast
def stag():
    b = quad('stag', '#e6e4ea', '#ffffff', H=1.12, L=.84, depth=.42, width=.165, tuck=.4, bone=.62, meat=.92, foot='hoof', neck=(.56, 1.0, .155, .085), k=.055, Hs=1.12, footcol='#5a5f80', legcol='#d4d4e2')
    at = skull(b, R=.105, muz=.21, mw=.042, mh=.05, drop=.55, stop=.16, er=.03, eye=(.78, .3, .5), iris='#7fb8e8', cheek=.92, wide=.8, look=(1, -.28, .05), nose='#4a5070')
    ear(b, at, .105, .066, -.05, .045, 1.35, .21, .1, '#d8d6e4', '#f2d8de', lean=.25, face=(.45, -1, -.15), shape='leaf'); tail(b, [(0, .56, 1.05), (0, .66, .95), (0, .72, .7), (0, .76, .5)], [.035, .05, .05, .01], '#ffffff', n=3)
    b.paint(lambda P, N, C: mix(C, hx('#b4b8d8'), .45 * ss(.1, .7, fbm(P, 5) + .25))); b.paint(lambda P, N, C: mix(C, hx('#aab4e0'), .6 * ss(.4, .2, P[:, 2]))); b.skin(3000, 170)
    fluff(b, 'chest', [((0, -.55, .82), .16), ((0, -.6, .95), .14)], 20, '#ffffff', '#ffffff', .15, .06, (0, -.1, -1)); fluff(b, 'neck1', [((0, -.7, 1.12), .15)], 16, '#ffffff', '#ffffff', .15, .06, (0, -.05, -1)); o = at(.042, -.03, .085); P_ = [o, o + A(.07, .1, .16), o + A(.24, .17, .34), o + A(.36, .06, .56), o + A(.3, -.1, .76)]; hc, ht = '#cbb98f', '#fff6d2'; b.tube('head', P_, [.024, .021, .017, .012, .004], hc, ht, n=18, both=True); c = curve(P_, 18)
    for i, d in ((2, (.01, -.2, .1)), (5, (.03, -.2, .15)), (8, (.16, .06, .13)), (11, (.02, -.17, .13)), (13, (.13, .08, .14)), (15, (-.05, .1, .12))): e = c[i] + A(*d); b.tube('head', [c[i], c[i] + A(*d) * .55 - A(0, 0, .015), e + A(0, 0, .04)], [.015, .011, .003], hc, ht, n=7, seg=6, both=True)
    return b
@beast
def trumpalo():
    b = quad('trumpalo', '#6e4a2e', '#51351f', H=.92, L=.92, depth=.62, width=.24, tuck=.25, rump=.86, bone=1.05, meat=.9, foot='hoof', neck=(.3, .06, .24, .17), k=.09, Hs=1.02, hump=.17, chest=1.12, legcol='#3a2718', sag=.0)
    at = skull(b, R=.16, muz=.2, mw=.082, mh=.075, drop=.85, stop=.2, er=.028, eye=(.86, .22, .5), iris='#3a2416', cheek=.85, wide=.92, look=(1, -.35, .1)); ear(b, at, .16, .13, -.03, .02, 2.6, .17, .1, '#5a3a24', '#b08a70', lean=.1, face=(.1, -1, .2), shape='leaf'); tail(b, [(0, .54, .86), (0, .62, .62), (0, .62, .42)], [.022, .014, .03], '#3a2718', n=3)
    speck(b, .16, 7); b.paint(lambda P, N, C: mix(C, hx('#2f1f14'), .7 * ss(-.15, -.45, P[:, 1] + .1 * fbm(P, 6)) * ss(.95, .6, P[:, 2]))); b.skin(2800, 150)
    fluff(b, 'chest', [((.12, -.42, .8), .26), ((.1, -.55, .62), .2)], 26, None, None, .2, .08, (0, .1, -1), both=True, spread=.6); fluff(b, 'neck1', [((.05, -.66, .72), .2)], 16, None, None, .2, .07, (0, .1, -1), both=True); fluff(b, 'head', [(at(0, 0, .14), .11)], 16, '#3a2718', '#8a6038', .13, .06, (0, -.6, -.5), spread=1.2)
    o = at(.1, -.02, .1); b.tube('head', [o, o + A(.16, .0, -.03), o + A(.32, -.02, .02), o + A(.38, -.05, .2), o + A(.3, -.08, .33)], [.062, .058, .044, .026, .004], '#4a4038', '#cfc0a4', n=18, seg=10, both=True)
    b.meta.update(gait='heavy', nod=.05); return b
@beast
def hedgeling():
    b = quad('hedgeling', '#a88a68', '#e0ccae', H=.175, L=.22, depth=.135, width=.108, tuck=-.1, bone=1.15, meat=1.0, neck=(.05, .1, .07, .055), k=.04, Hs=.17, plant=.8, stance=.62)
    at = skull(b, R=.062, muz=.085, mw=.018, mh=.018, drop=.25, stop=.3, er=.0145, eye=(.72, .3, .5), iris='#2a1a12', cheek=.9, wide=.9, munder='#e8d8bc', look=(1, -.5, .1)); b.bone('earL', 'head', at(.043, -.02, .04), 1); b.ell('earL', at(.048, -.02, .05), (.02, .009, .022), k=.01, both=True)
    speck(b); b.ell(['spine'], (0, .02, .17), (.12, .185, .1), k=.05, col='#6a5038'); b.skin(1900, 120); g = b.G0; r = random.Random(4); V, N = g['v'], g['n']; ok = np.where((V[:, 2] > .1) & (V[:, 1] > -.12) & (N[:, 2] > -.35))[0]; pts = []
    for q in r.sample(list(ok), len(ok)):
        if all(np.linalg.norm(V[q] - V[o]) > .0205 for o in pts): pts.append(q)
        if len(pts) > 170: break
    for q in pts:
        p, n = V[q], N[q]; d = unit(n * .9 + A(0, .75, .12) + A(r.uniform(-.25, .25), r.uniform(-.1, .1), r.uniform(-.1, .2))); bn = 'hips' if p[1] > .09 else 'chest' if p[1] < -.06 else 'spine'; [b.tube(bn, [p, p + unit(d + A(*[r.uniform(-.3, .3) for _ in 'xyz'])) * r.uniform(.05, .07)], [.0042, .0008], '#5a4230', '#f0e0c4', n=3, seg=4) for _ in range(2)]
    b.meta.update(nod=.02, lieY=.3); return b
@beast
def dibbler(): # sees with the star on its nose
    b = quad('dibbler', '#3a3438', '#4e464a', H=.19, L=.3, depth=.17, width=.105, tuck=-.1, bone=1.0, meat=1.0, neck=(.05, .0, .1, .085), k=.05, Hs=.18, plant=.9, legcol='#c98a82', stance=.75)
    at = skull(b, R=.082, muz=.1, mw=.026, mh=.026, drop=.18, stop=.2, er=.011, eye=(.62, .34, .7), iris='#241a1a', cheek=.8, wide=.92, nose='#e08a86', look=(1, -.6, .3)); N0 = b.nose; F, U = b.F, b.U
    for i in range(18): # the star
        a = i / 18 * math.tau; d = A(math.cos(a), 0, 0) + U * math.sin(a); L_ = .052 + .014 * abs(math.sin(a)); p = N0 + d * .014; b.bone('ten%d_1' % (i + 1), 'head', p).tube('ten%d_1' % (i + 1), [p, p + d * L_ * .6 + F * .012, p + d * L_ + F * .026], [.0085, .0075, .005], '#e8908c', '#ffc4bc', n=5, seg=6, mat='wet')
    for s in (1,): # digging hands
        p = A(.15, -.17, .035); b.ell('FL4L', p, (.05, .055, .02), (0, 0, -.35), k=.02, col='#d89690', mat='skin', both=True)
        for i in range(5): a = -.75 + i * .36; q = p + A(math.sin(a + .35) * .05, -math.cos(a + .35) * .05, 0); b.tube('FL4L', [q, q + A(math.sin(a + .35) * .05, -math.cos(a + .35) * .05, -.012)], [.0095, .003], '#e8d4c0', '#fff4e4', n=4, seg=6, both=True)
    tail(b, [(0, .23, .13), (0, .33, .1), (0, .44, .1)], [.02, .016, .006], '#c98a82', n=3, mat='skin'); speck(b, .2, 12); b.skin(2100, 130); b.meta.update(k='quad', gait='heavy', nod=.09, lieY=.35); return b
@beast
def caplet():
    b = quad('caplet', '#b0592a', '#f6e6d0', H=.24, L=.24, depth=.135, width=.066, tuck=.25, rump=1.15, bone=1.0, meat=1.15, neck=(.08, .85, .05, .045), k=.03, Hs=.22, plant=.7, toes=1.0)
    at = skull(b, R=.06, muz=.05, mw=.021, mh=.022, drop=.42, stop=.35, er=.018, eye=(.76, .28, .42), iris='#3a2214', cheek=1.1, wide=.85, look=(1, -.42, .08), munder='#f6e8d4'); ear(b, at, .06, .036, -.025, .03, .3, .055, .035, '#8a4220', '#e8c8b0', lean=.1)
    T = [(0, .15, .2), (0, .25, .2), (0, .33, .32), (0, .3, .48), (0, .36, .58), (0, .45, .54)]; tail(b, T, [.02, .05, .068, .072, .06, .012], '#a8501f', n=4, k=.02); b.paint(lambda P, N, C: mix(C, hx('#f2cf9a'), .55 * ss(.4, .75, fbm(P, 16) + .35) * (P[:, 1] > .2))); speck(b); b.meta.update(gait='hop', flex=.3, tail=1.1, lieneck=.15); b.skin(2300, 150)
    fluff(b, 'chest', [((0, -.13, .17), .05)], 8, '#f6e6d0', '#ffffff', .04, .02, (0, -.1, -1)); [b.card('earL', at(.03, -.03, .07), at(.045, -.035, .125 + j * .012), .014, '#8a4220', '#5a2a14', up=(0, -1, 0), shape='blade', both=True) for j in range(2)]; return b
