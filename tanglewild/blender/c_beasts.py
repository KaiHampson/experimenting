"""Four-legged creatures of water, sand, frost, ember, gloam and high ground."""
from c_wood2 import *
C = {}
def beast(f): C[f.__name__.rstrip('_')] = f; return f
def gem(b, bone, p, e, r, col, tip='#ffffff', n=6, both=False, glow=.0, mat='wet'):
    p, e = A(*p), A(*e); d = e - p; L = np.linalg.norm(d); d /= L; u = unit(np.cross(d, (0, 1, .02))); w = np.cross(d, u); ring = lambda z, q, o=0: [p + d * L * z + (u * math.cos(j / n * math.tau + o) + w * math.sin(j / n * math.tau + o)) * r * q for j in range(n)]; V = ring(-.05, .7) + ring(.62, 1, .1) + [e]; F = [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)] + [(n + j, n + (j + 1) % n, 2 * n) for j in range(n)]; C_ = [mix(hx(col), hx(tip), q) for q in [.0] * n + [.45] * n + [.95]]; b.mesh(V, F, bone, np.array(C_), mat, glow, None, both, None, False)
def onback(b, n, cond, seed=1, gap=.05):
    g = b.G0; r = random.Random(seed); ok = np.where(cond(g['v'], g['n']))[0]; out = []
    for q in r.sample(list(ok), len(ok)):
        if all(np.linalg.norm(g['v'][q] - o[0]) > gap for o in out): p = g['v'][q]; out.append((p, g['n'][q], 'hips' if p[1] > b.hy * .55 else 'spine' if p[1] > b.sy * .15 else 'chest'))
        if len(out) >= n: break
    return out
def ground_plants(b, pts, r, blades=('#4d6b2a', '#a5c25a'), h=.1):
    for p, n, bn in pts: b.card(bn, p - n * .01, p + n * r.uniform(.6, 1.2) * h + A(r.uniform(-.3, .3) * h, r.uniform(0, .5) * h, 0), h * .22, blades[0], blades[1], up=(r.uniform(-1, 1), 1, 0), shape='blade', nu=3, nv=1, curl=.2)
def cracks(col='#ffa23a', f=9, th=.07, seed=0, where=None, base='#2c2426'):
    def g(P, N, C_):
        d1, d2 = cells(P + .03 * noise3(P, 12)[:, None], f, seed); k = ss(th + .09, th, d2 - d1) * (1 if where is None else where(P, N)); w = 1 if where is None else where(P, N); C_ = mix(C_, hx(base), .8 * w); return mix(C_, hx(col), k), k * .95
    return g
@beast
def beaver():
    b = quad('beaver', '#6a4226', '#a27a52', H=.3, L=.33, depth=.235, width=.15, tuck=-.15, rump=1.15, bone=1.0, meat=1.0, neck=(.09, .35, .12, .1), k=.06, Hs=.27, plant=.9, legcol='#3f2a1c', toes=1.25, stance=.72)
    at = skull(b, R=.105, muz=.062, mw=.05, mh=.05, drop=.25, stop=.3, er=.0165, eye=(.68, .38, .55), iris='#3a2214', cheek=1.2, wide=.95, munder='#a07850', look=(1, -.6, .1)); b.bone('earL', 'head', at(.075, -.04, .07), 1); b.ell('earL', at(.08, -.04, .085), (.028, .014, .03), k=.015, both=True)
    N_ = b.nose; U, F_ = b.U, b.F; [b.mesh([N_ + A(s * .003, 0, 0) - U * .03 - F_ * .008, N_ + A(s * .024, 0, 0) - U * .03 - F_ * .012, N_ + A(s * .022, 0, 0) - U * .078 - F_ * .02, N_ + A(s * .004, 0, 0) - U * .08 - F_ * .018], [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], 'head', '#e88a2c', 'bone') for s in (-1, 1)]
    T = [(0, .27, .17), (0, .42, .12), (0, .6, .1), (0, .74, .1)]; c = curve(T, 4); [b.bone('tail%d' % (i + 1), 'tail%d' % i if i else 'hips', c[i]) for i in range(3)]; b.limb(['tail1', 'tail2', 'tail3'], T, [(.07, .055), (.11, .03), (.135, .022), (.08, .016)], k=.03, col='#8a6442', under='#7a5638', mat='rock', n=14)
    def plank(P, N, C_): t = ss(.4, .46, P[:, 1]); g = np.abs((P[:, 0] * 22) % 1 - .5); return mix(C_, hx('#4a301c'), t * (.7 * ss(.42, .5, g) + .25 * (noise3(P * (40, 6, 1), 1) > .1)))
    speck(b, .16, 11); b.paint(plank); b.skin(2500, 130); b.meta.update(gait='heavy', nod=.03, tail=.8); return b
@beast
def otter():
    b = quad('otter', '#6a4a34', '#dcc8a8', H=.25, L=.48, depth=.165, width=.098, tuck=-.05, rump=1.0, bone=1.0, meat=1.05, neck=(.15, .55, .088, .075), k=.05, Hs=.25, plant=.8, legcol='#4a3426', toes=1.35)
    at = skull(b, R=.08, muz=.055, mw=.04, mh=.038, drop=.3, stop=.35, er=.0165, eye=(.66, .34, .55), iris='#3a2414', cheek=1.12, wide=.95, munder='#eee0c8', nose='#20282c', look=(.95, -.6, .12)); b.bone('earL', 'head', at(.06, -.035, .045), 1); b.ell('earL', at(.06, -.035, .05), (.02, .01, .02), k=.012, both=True)
    nm = tail(b, [(0, .3, .22), (0, .5, .15), (0, .72, .12), (0, .92, .13)], [.075, .052, .034, .014], n=4); b.uz = (-.5, .1)
    for s in (-1, 1):
        for j in range(3): p = b.nose + A(s * .025, .015, -.012); b.tube('head', [p, p + A(s * .06, -.015, .005 - j * .012), p + A(s * .11, .01, .01 - j * .03)], [.0016, .0008], '#ffffff', n=4, seg=3)
    b.paint(lambda P, N, C_: mix(C_, hx('#4a3020'), .5 * ss(.1, .6, fbm(P * (1, 2.2, 1), 6)) * ss(-.2, .4, N[:, 2]))); b.skin(2300, 140); b.meta.update(k='quad', gait='hop', flex=.36, lieneck=.1, swim='undulate'); return b
@beast
def mudhorn():
    b = quad('mudhorn', '#6f6257', '#8d7f70', H=.98, L=1.08, depth=.7, width=.32, tuck=-.08, rump=1.05, bone=1.6, meat=1.0, foot='pillar', neck=(.34, -.05, .27, .22), k=.09, Hs=1.0, plant=1, mat='skin', hump=.06, stance=.74, sag=.03, footcol='#c8b89c')
    at = skull(b, R=.2, muz=.32, mw=.115, mh=.11, drop=.62, stop=.12, er=.026, eye=(.82, .22, .62), iris='#5a3a1c', cheek=.85, wide=.86, nose=None, look=(1, -.35, .15)); ear(b, at, .2, .12, -.08, .12, .5, .2, .12, '#6a5a4c', '#b89888', lean=.2, shape='leaf')
    for y, z, r_ in ((-.2, .62, .02), (.18, .62, .02)): pass
    tail(b, [(0, .68, .86), (0, .78, .62), (0, .78, .45)], [.035, .02, .012], n=3); fold = lambda P, c, w: np.exp(-((P - c) / w) ** 2)
    b.paint(lambda P, N, C_: C_ * (1 + .22 * fbm(P, 5) - .4 * fold(P[:, 1] + .12 * P[:, 2], -.3, .018) - .4 * fold(P[:, 1] - .1 * P[:, 2], .3, .018))[:, None]); b.paint(lambda P, N, C_: mix(C_, hx('#4a3a2c'), .8 * ss(.42, .2, P[:, 2] + .1 * fbm(P, 6)))); b.skin(2900, 150)
    o = at(0, .43, .04); U, F_ = b.U, b.F; b.tube('head', [o - U * .06, o + F_ * .06 + U * .13, o + F_ * .1 + U * .32, o + F_ * .02 + U * .54], [.105, .08, .045, .005], '#8a7a66', '#e4d8c0', n=18, seg=12, mat='bone'); o2 = at(0, .2, .1); b.tube('head', [o2 - U * .05, o2 + F_ * .03 + U * .09, o2 + F_ * .02 + U * .2], [.075, .05, .005], '#8a7a66', '#d8ccb4', n=9, seg=12, mat='bone'); b.meta.update(gait='heavy', nod=.025, sway=.03); return b
@beast
def reedneck():
    b = quad('reedneck', '#4d7a6c', '#d8d6a4', H=1.12, L=1.12, depth=.74, width=.33, tuck=-.1, rump=1.05, bone=1.55, meat=.95, foot='pillar', neck=(1.25, 1.12, .24, .115), k=.1, Hs=1.05, plant=1, mat='skin', stance=.74, footcol='#e0dab8')
    at = skull(b, R=.135, muz=.16, mw=.075, mh=.058, drop=.32, stop=.25, er=.027, eye=(.74, .36, .5), iris='#d89030', cheek=.85, wide=.86, nose=None, look=(1, -.45, .1)); T = [(0, .66, .92), (0, 1.0, .74), (.05, 1.4, .5), (.0, 1.8, .4), (0, 2.1, .46)]; tail(b, T, [.22, .16, .1, .05, .012], n=5, k=.08)
    b.uz = (-.5, .15); b.paint(lambda P, N, C_: mix(C_, hx('#2f5650'), .75 * ss(.02, .28, fbm(P, 3.2)) * ss(-.3, .3, N[:, 2]))); b.skin(3000, 170)
    b.meta.update(gait='heavy', nod=.03, sway=.025, tail=.7, flex=.05); return b
@beast
def dunepip():
    b = quad('dunepip', '#d2a262', '#fbf0da', H=.24, L=.15, depth=.13, width=.062, tuck=.1, rump=1.25, bone=.72, meat=1.0, neck=(.03, .9, .05, .045), k=.03, Hs=.25, toes=1.1, plant=0)
    at = skull(b, R=.062, muz=.05, mw=.021, mh=.021, drop=.35, stop=.35, er=.0215, eye=(.78, .24, .36), iris='#2c1a10', cheek=1.05, wide=.88, nose='#c87a74', look=(1, -.4, .12), munder='#fff6e6'); ear(b, at, .062, .034, -.03, .035, .55, .2, .1, '#c8945a', '#f2c4b0', lean=.3, shape='ear')
    T = [(0, .1, .17), (0, .26, .1), (0, .44, .16), (0, .58, .3)]; nm = tail(b, T, [.014, .009, .007, .006], n=5, mat='skin'); [b.card(nm[-1], (0, .57, .29), A(0, .6, .33) + A(math.cos(a) * .035, .05, .07 + math.sin(a) * .035), .03, '#3a261a', '#fff4e2', up=(math.cos(a), 0, math.sin(a)), shape='leaf', nu=3, nv=1, mat='fur') for a in np.linspace(0, 5.5, 7)]
    speck(b); b.meta.update(gait='hop', flex=.16, biped=1, tail=1.2, lieneck=.1); b.skin(2000, 130); return b
@beast
def prickler():
    b = quad('prickler', '#6a4e3a', '#a88a68', H=.24, L=.29, depth=.175, width=.13, tuck=-.1, bone=1.2, meat=1., neck=(.07, .3, .08, .07), k=.05, Hs=.23, plant=.85, stance=.66)
    at = skull(b, R=.078, muz=.085, mw=.027, mh=.028, drop=.3, stop=.35, er=.017, eye=(.7, .3, .5), iris='#4a2a18', cheek=.95, wide=.9, look=(1, -.5, .1), munder='#b89a78'); ear(b, at, .078, .045, -.02, .04, .5, .07, .055, '#a07a50', '#e8b8a4'); tail(b, [(0, .22, .19), (0, .34, .15)], [.035, .012], n=2)
    b.skin(2300, 130); r = random.Random(2)
    for p, n, bn in onback(b, 150, lambda V, N: (V[:, 2] > .13) & (V[:, 1] > -.2) & (N[:, 2] > -.2), 2, .024):
        for _ in range(2): d = unit(n * .6 + A(0, 1, .25) + A(*[r.uniform(-.25, .25) for _ in 'xyz'])); L_ = r.uniform(.11, .2) * (.6 + .5 * ss(-.2, .1, p[1])); m = p + d * L_ * .55; b.tube(bn, [p, m], [.0045, .005], '#4a3628', '#3a2a22', n=2, seg=4); b.tube(bn, [m, p + d * L_], [.005, .0007], '#f4ead4', '#fffaf0', n=2, seg=4)
    b.meta.update(gait='heavy', nod=.02, lieY=.35); return b
@beast
def oasis():
    b = quad('oasis', '#c39258', '#e8cfa0', H=1.3, L=.86, depth=.5, width=.19, tuck=.55, rump=.92, bone=.72, meat=.86, neck=(.72, .72, .15, .1), k=.07, Hs=1.32, foot='paw', toes=1.5, legcol='#a87c4c', hump=.0)
    b.limb('spine', [(0, .2, 1.2), (0, .21, 1.42), (0, .22, 1.55)], [(.15, .24), (.12, .17), (.075, .1)], k=.12); b.limb('chest', [(0, -.2, 1.22), (0, -.2, 1.45), (0, -.19, 1.57)], [(.15, .24), (.12, .17), (.075, .1)], k=.12); at = skull(b, R=.12, muz=.2, mw=.05, mh=.055, drop=.28, stop=.4, er=.028, eye=(.74, .36, .5), iris='#4a2c18', cheek=.85, wide=.8, nose='#8a6242', look=(1, -.4, .05), munder='#e0c498', nw=1.1); ear(b, at, .12, .06, -.07, .07, .5, .1, .06, '#b08050', '#e8c4a8', shape='leaf')
    tail(b, [(0, .5, 1.2), (0, .6, .95), (0, .58, .74)], [.03, .018, .03], n=3); speck(b, .13, 6); b.skin(2900, 170); fluff(b, 'chest', [((0, -.22, 1.62), .12)], 14, '#8a5c30', '#c39a62', .12, .06, (0, .3, 1), lift=.8); fluff(b, 'head', [(at(0, -.06, .1), .08)], 10, '#8a5c30', '#c39a62', .09, .045, (0, -.4, .8), lift=.9)
    b.meta.update(gait='heavy', nod=.05, sway=.03, lieneck=.05); return b
@beast
def glasshorn():
    b = quad('glasshorn', '#e2e6ee', '#ffffff', H=.86, L=.66, depth=.44, width=.18, tuck=.1, rump=1.0, bone=.88, meat=1.0, foot='hoof', neck=(.36, .82, .16, .1), k=.06, Hs=.88, footcol='#4a566e', legcol='#ccd4e2')
    at = skull(b, R=.105, muz=.16, mw=.042, mh=.05, drop=.62, stop=.15, er=.024, eye=(.8, .3, .5), iris='#8fd0f0', cheek=.92, wide=.82, slit=1, look=(1, -.3, .05), nose='#5a6480'); ear(b, at, .105, .07, -.04, .03, 1.8, .15, .075, '#d4dae6', '#f0c8d0', shape='leaf'); tail(b, [(0, .4, .84), (0, .47, .9), (0, .52, .86)], [.03, .035, .01], n=1)
    speck(b, .07, 8); b.paint(lambda P, N, C_: mix(C_, hx('#9fb2d4'), .5 * ss(.62, .4, P[:, 2]))); b.skin(2700, 160); fluff(b, 'spine', [((.17, -.05, .62), .15), ((.16, .2, .64), .15)], 22, '#dce2ee', '#ffffff', .17, .065, (.1, .2, -1), both=True); fluff(b, 'chest', [((.12, -.35, .6), .18), ((0, -.45, .65), .13)], 22, '#dce2ee', '#ffffff', .17, .065, (0, -.05, -1), both=True); fluff(b, 'neck1', [((0, -.5, .85), .16)], 16, '#e2e8f2', '#ffffff', .15, .06, (0, 0, -1), both=True); p = b.nose + b.F * -.05 - b.U * .07; [b.card('jaw', p + A(x, y, 0), p + A(x * 2.2, y + .03, -.17), .035, '#dce2ee', '#ffffff', up=(0, -1, 0), shape='fur', nu=3, nv=1, mat='fur') for x, y in ((-.015, 0), (0, .01), (.015, 0), (0, -.01))]
    o = at(.045, -.03, .09); P_ = [o, o + A(.03, .08, .15), o + A(.1, .24, .22), o + A(.18, .38, .14), o + A(.22, .42, .0)]; b.tube('head', P_, [.036, .034, .027, .018, .004], '#6a5a4a', '#b8a68c', n=30, seg=9, ridge=.12, both=True)
    b.meta.update(lieneck=.1); return b
@beast
def mammoo():
    b = quad('mammoo', '#6b4a3a', '#53382c', H=1.12, L=1.0, depth=.78, width=.33, tuck=-.1, rump=.92, bone=1.75, meat=.95, foot='pillar', neck=(.2, .25, .3, .27), k=.1, Hs=1.24, plant=1, hump=.1, stance=.7, footcol='#d0c0a8')
    b.bone('trunk1', 'head', (0, 0, 0)); b.bones.pop(); at = skull(b, R=.26, muz=.08, mw=.15, mh=.16, drop=.55, stop=.3, er=.028, eye=(.88, .12, .52), iris='#6a4422', cheek=.75, wide=.88, nose=None, nostril=0, look=(1, -.45, .05)); b.ell('head', at(0, -.02, .2), (.18, .2, .2), k=.08); o = at(0, .24, -.12); T = [o, o + A(0, -.14, -.2), o + A(0, -.16, -.48), o + A(0, -.2, -.74), o + A(0, -.32, -.86), o + A(0, -.42, -.8)]; c = curve(T, 7); [b.bone('trunk%d' % (i + 1), 'trunk%d' % i if i else 'head', c[i]) for i in range(6)]; b.limb(['trunk%d' % i for i in range(1, 7)], T, [.14, .11, .085, .068, .058, .05], n=30, k=.05, mat='skin', col='#6e5146')
    b.bone('earL', 'head', at(.2, -.06, .06), 1); b.card('earL', at(.19, -.02, .1), at(.36, -.2, -.16), .3, '#5e4236', '#8a6656', up=(.5, -1, 0), shape='round', nu=6, nv=3, cup=.12, mat='fur', both=True); tail(b, [(0, .62, 1.0), (0, .72, .76), (0, .7, .6)], [.045, .025, .03], n=2); speck(b, .2, 6); b.skin(2900, 160)
    for y, x, z, bn in ((-.38, .3, .82, 'chest'), (-.1, .34, .74, 'spine'), (.2, .33, .74, 'spine'), (.45, .3, .8, 'hips')): fluff(b, bn, [((x, y, z), .22), ((x, y, z + .2), .2)], 15, None, None, .34, .12, (0, .1, -1), both=True, lift=.2, seed=int(y * 100) + 50)
    fluff(b, 'head', [(at(0, 0, .36), .16)], 26, '#5a3c2e', '#9a705a', .24, .09, (0, -.5, -.7), spread=1.2); w0 = at(.1, .24, -.17); b.tube('head', [w0, w0 + A(.06, -.22, -.26), w0 + A(.12, -.56, -.3), w0 + A(.02, -.8, -.04), w0 + A(-.06, -.78, .16)], [.05, .048, .04, .026, .006], '#e8dcc0', '#fffaf0', n=22, seg=9, both=True)
    b.meta.update(gait='heavy', nod=.03, sway=.035, lieneck=.0, neckdown=1); b.meta.pop('nose'); return b
@beast
def borealynx():
    b = quad('borealynx', '#b89a78', '#f6efe2', H=.72, L=.6, depth=.29, width=.125, tuck=.32, rump=1.08, bone=1.05, meat=1.05, neck=(.17, .72, .11, .09), k=.045, Hs=.68, toes=1.15, legcol='#c8ae8c')
    at = skull(b, R=.115, muz=.068, mw=.045, mh=.045, drop=.28, stop=.45, er=.0245, eye=(.56, .28, .66), iris='#d8b040', cheek=1.15, wide=.98, slit=1, look=(.55, -.8, .1), nose='#8a5a50', munder='#ffffff'); ear(b, at, .115, .066, -.02, .07, .38, .13, .09, '#9a7c5c', '#ecd8c4', tip='#241c1c')
    tail(b, [(0, .34, .66), (0, .44, .68), (0, .52, .64)], [.035, .042, .03], n=2); b.paint(lambda P, N, C_: mix(C_, hx('#2a2430'), ss(.47, .5, P[:, 1])))
    b.paint(lambda P, N, C_: mix(C_, hx('#6a4c34'), .8 * ss(.34, .2, cells(P * (1, .8, 1), 13, 4)[0]) * ss(-.3, .2, N[:, 2]) * ss(-.5, -.35, P[:, 1]))); speck(b, .08); b.skin(2700, 160); fluff(b, 'chest', [((0, -.38, .54), .1)], 14, '#f2f5fb', '#ffffff', .11, .05, (0, 0, -1)); return b
@beast
def charhog():
    b = quad('charhog', '#8a6a54', '#a88a70', H=.56, L=.62, depth=.4, width=.16, tuck=.2, rump=.88, bone=.95, meat=.95, foot='hoof', neck=(.2, .1, .17, .135), k=.06, Hs=.62, hump=.06, legcol='#5a4438')
    at = skull(b, R=.13, muz=.22, mw=.052, mh=.056, drop=.45, stop=.1, er=.018, eye=(.7, .34, .5), iris='#e87a2a', cheek=.95, wide=.85, nose='#a8665a', nw=1.25, look=(.9, -.55, .1)); ear(b, at, .13, .07, -.07, .09, .5, .13, .09, '#7a5a46', '#b88a78', shape='leaf'); tail(b, [(0, .38, .54), (0, .46, .42), (0, .46, .32)], [.018, .012, .014], n=3)
    speck(b, .15); b.skin(2700, 150); r = random.Random(5); g = b.G0
    for i in range(26): y = -.46 + i * .03; bn = 'neck1' if y < -.34 else 'chest' if y < -.05 else 'spine' if y < .15 else 'hips'; ix = np.where((np.abs(g['v'][:, 1] - y) < .04) & (np.abs(g['v'][:, 0]) < .05))[0]; p = g['v'][ix[g['v'][ix][:, 2].argmax()]]; [b.card(bn, p - A(0, 0, .015) + A(x, 0, 0), p + A(x * 2.5 + r.uniform(-.02, .02), .09 + r.uniform(0, .04), .15 + r.uniform(-.03, .05)), .05, '#3a2a22', '#8a6a4a', up=(1, r.uniform(-.4, .4), 0), shape='blade', nu=4, nv=1, curl=-.15, mat='fur') for x in (-.018, .018)]
    for s in (1,): p = b.nose + A(.04, .07, -.03); b.tube('head', [p, p + A(.045, -.02, .0), p + A(.05, -.03, .07), p + A(.02, -.01, .12)], [.015, .013, .009, .002], '#e8d8b8', '#fff6e0', n=9, seg=7, both=True)
    b.meta.update(gait='heavy', nod=.04); return b
@beast
def gloamcat():
    b = quad('gloamcat', '#262038', '#3a3058', H=.56, L=.56, depth=.215, width=.09, tuck=.4, rump=1.05, bone=.88, meat=1.0, neck=(.17, .75, .078, .066), k=.04, Hs=.54, toes=1.0)
    at = skull(b, R=.09, muz=.042, mw=.032, mh=.032, drop=.28, stop=.45, er=.0225, eye=(.58, .27, .68), iris='#f0d040', cheek=1.12, wide=.95, slit=1, look=(.6, -.78, .1), nose='#c87a9a'); ear(b, at, .09, .05, -.01, .055, .42, .12, .08, '#1e1a30', '#8a5a98')
    tail(b, [(0, .3, .5), (0, .46, .4), (0, .66, .3), (0, .84, .34), (0, .94, .48)], [.026, .024, .022, .021, .016], n=5, k=.02)
    st = lambda P: ss(.17, .08, cells(P, 16, 3)[0]); b.paint(lambda P, N, C_: mix(C_, hx('#4a4066'), .8 * st(P))); speck(b, .12); b.skin(2700, 170); return b
@beast
def myceliphant():
    b = quad('myceliphant', '#7a7284', '#9a90a0', H=1.2, L=1.0, depth=.76, width=.32, tuck=-.05, rump=.96, bone=1.7, meat=.95, foot='pillar', neck=(.2, .25, .28, .24), k=.1, Hs=1.24, plant=1, mat='skin', stance=.7, footcol='#d4c8dc')
    at = skull(b, R=.25, muz=.08, mw=.14, mh=.15, drop=.55, stop=.3, er=.028, eye=(.88, .12, .52), iris='#6a4422', cheek=.75, wide=.88, nose=None, nostril=0, look=(1, -.45, .05)); b.ell('head', at(0, -.02, .14), (.17, .19, .16), k=.08); o = at(0, .24, -.12); T = [o, o + A(0, -.13, -.2), o + A(0, -.13, -.44), o + A(0, -.18, -.66), o + A(0, -.3, -.74), o + A(0, -.4, -.64)]; c = curve(T, 7); [b.bone('trunk%d' % (i + 1), 'trunk%d' % i if i else 'head', c[i]) for i in range(6)]; b.limb(['trunk%d' % i for i in range(1, 7)], T, [.13, .1, .08, .064, .055, .046], n=30, k=.05); tail(b, [(0, .6, 1.06), (0, .72, .8), (0, .7, .6)], [.045, .025, .012], n=3)
    b.bone('earL', 'head', at(.18, -.08, .08), 1); b.card('earL', at(.17, -.03, .1), at(.5, -.2, -.1), .52, '#6a6078', '#8a7a90', up=(.3, -1, 0), shape='round', nu=8, nv=3, cup=.1, mat='skin', both=True); b.card('earL', at(.175, -.022, .09), at(.48, -.185, -.09), .44, '#b896a4', '#a48a9c', up=(.3, -1, 0), shape='round', nu=8, nv=3, cup=.1, mat='skin', both=True); b.skin(3000, 160)
    w0 = at(.09, .22, -.16); b.tube('head', [w0, w0 + A(.05, -.17, -.13), w0 + A(.07, -.38, -.1), w0 + A(.05, -.5, .04)], [.035, .032, .022, .004], '#e8dcc4', '#fffaf0', n=14, seg=10, both=True); b.meta.update(gait='heavy', nod=.03, sway=.035, lieneck=.0); b.meta.pop('nose'); return b
@beast
def cloudlamb():
    b = quad('cloudlamb', '#4a4244', '#6a5e5c', H=.56, L=.46, depth=.3, width=.12, tuck=.1, bone=.8, meat=.8, foot='hoof', neck=(.2, .85, .09, .07), k=.05, Hs=.56, footcol='#2c3450')
    at = skull(b, R=.088, muz=.1, mw=.034, mh=.036, drop=.5, stop=.2, er=.022, eye=(.8, .28, .48), iris='#f0c860', cheek=.95, wide=.84, slit=1, look=(1, -.35, .05), nose='#2c3450'); ear(b, at, .088, .06, -.04, .02, 2.2, .12, .062, '#4a4244', '#b89a94', shape='leaf'); r = random.Random(8)
    for i in range(30): # fleece
        a = i * 2.4; z = 1 - (i + .5) / 15; q = math.sqrt(max(0, 1 - z * z)); d = A(math.cos(a) * q, math.sin(a) * q, z); c = A(d[0] * .17, .02 + d[1] * .27, .5 + d[2] * .13); b.ell('hips' if c[1] > .13 else 'chest' if c[1] < -.09 else 'spine', c, r.uniform(.085, .115), k=.022, col='#fbf5e8', under='#d8ccb8', mat='fur')
    b.ell('spine', (0, .02, .5), (.17, .27, .15), k=.02, col='#fbf5e8', under='#d8ccb8'); [b.ell('neck1' if i < 3 else 'head', c, r_, k=.02, col='#fbf5e8', under='#ddd2c0', both=x > 0) for i, (x, c, r_) in enumerate(((0, (0, -.27, .62), .1), (.05, (.05, -.3, .68), .07), (0, (0, -.33, .72), .07), (0, at(0, -.04, .09), .055), (.04, at(.04, -.03, .075), .042)))]
    tail(b, [(0, .27, .55), (0, .36, .6), (0, .44, .57)], [.05, .06, .03], '#fbf5e8', n=2, under='#ddd2c0', k=.02); b.skin(2900, 150); o = at(.05, -.03, .05); b.tube('head', [o, o + A(.06, .05, .04), o + A(.12, .06, -.03), o + A(.12, -.02, -.1), o + A(.1, -.09, -.06), o + A(.12, -.07, .0)], [.026, .025, .021, .016, .01, .003], '#d8b878', '#f8ecc8', n=22, seg=8, ridge=.12, both=True); b.meta.update(tail=.8); return b
@beast
def salamandrake():
    b = quad('salamandrake', '#8a3a34', '#e0b080', H=.5, L=.8, depth=.3, width=.17, tuck=.05, rump=.95, bone=1.25, meat=1.05, neck=(.42, .72, .15, .1), k=.06, Hs=.5, mat='scale', stance=1.35, toes=1.25, legcol='#5a1622', footcol='#f0d8a8', plant=.5)
    at = skull(b, R=.12, muz=.19, mw=.05, mh=.045, drop=.18, stop=.3, er=.024, eye=(.68, .4, .5), iris='#ffc83a', cheek=1.0, wide=.95, slit=1, look=(.85, -.6, .15), nose=None, brow=1.5, munder='#e8b070'); T = [(0, .52, .4), (.05, .86, .24), (-.05, 1.2, .12), (.02, 1.5, .1), (0, 1.8, .14)]; nm = tail(b, T, [.12, .085, .055, .03, .008], n=5, k=.06)
    b.uz = (-.55, -.1); b.paint(lambda P, N, C_: mix(C_, hx('#3a0f1c'), .7 * ss(.3, 1, N[:, 2] + .4 * fbm(P, 6)))); b.skin(3000, 180); g = b.G0; r = random.Random(2)
    for i in range(24): y = -.62 + i * .062; ix = np.where((np.abs(g['v'][:, 1] - y) < .05) & (np.abs(g['v'][:, 0]) < .1))[0]; p = g['v'][ix[g['v'][ix][:, 2].argmax()]]; h = .16 * math.sin(math.pi * min(1, .2 + i / 26)) + .03; bn = 'neck2' if y < -.6 else 'neck1' if y < -.44 else 'chest' if y < -.12 else 'spine' if y < .22 else 'hips' if y < .5 else 'tail1'; b.card(bn, p - A(0, .01, .02), p + A(0, .07, h), .075, '#6a2a2a', '#d89a5a', up=(1, 0, 0), shape='blade', nu=3, nv=1, curl=.15, mat='scale')
    [b.tube('head', [b.nose + A(x, .02 + y, -.02), b.nose + A(x, .02 + y, -.05)], [.007, .001], '#ffffff', n=2, seg=5, both=True) for x, y in ((.03, .01), (.038, .06))]
    b.meta.update(sprawl=1, gait='heavy', tail=1.6, nod=.02, sway=.02); return b
@beast
def sunscale():
    b = quad('sunscale', '#c8762c', '#f0d8a0', H=.22, L=.4, depth=.14, width=.085, tuck=.1, bone=1.0, meat=.9, neck=(.13, .62, .07, .055), k=.035, Hs=.24, mat='scale', stance=1.7, toes=1.2, plant=.5)
    at = skull(b, R=.068, muz=.075, mw=.032, mh=.028, drop=.12, stop=.35, er=.0165, eye=(.74, .4, .45), iris='#3fc8b8', cheek=1.05, wide=1.0, slit=1, look=(1, -.4, .12), nose=None); T = [(0, .25, .18), (.06, .46, .09), (-.05, .72, .05), (.05, .96, .06), (.02, 1.12, .1)]; tail(b, T, [.06, .036, .022, .012, .004], n=5, k=.03); b.uz = (-.5, 0)
    b.paint(lambda P, N, C_: mix(C_, hx('#6e2c18'), .7 * ss(.1, .5, np.sin(P[:, 1] * 38 + 3 * fbm(P, 7))) * ss(-.2, .4, N[:, 2]))); b.paint(lambda P, N, C_: mix(C_, hx('#ffd45a'), ss(.24, .14, cells(P, 20, 2)[0]) * ss(0, .5, N[:, 2]))); b.skin(2500, 170); b.bone('earL', 'head', at(.03, -.05, .0), 1)
    n0 = at(0, -.045, .0); F_, U = b.F, b.U
    for i in range(9): a = i / 8 * 2.7 + .1; d = A(math.sin(a), 0, 0) + U * math.cos(a) - F_ * .28; b.card('earL', n0, n0 + d * .3, .125, '#d84a24' if i % 2 else '#f08a2a', '#ffe06a', up=F_, shape='fan', nu=6, nv=2, cup=.12, both=True, rays=1, mat='skin', glow=[0, .1, .5]); b.tube('earL', [n0, n0 + d * .31], [.006, .002], '#7a2a16', '#fff0a0', n=5, seg=4, both=True)
    g = b.G0; [b.card('chest' if y < -.05 else 'spine', p - A(0, 0, .01), p + A(0, .03, .04), .03, '#b0381c', '#ffd45a', up=(1, 0, 0), shape='blade', nu=2, nv=1) for y in np.linspace(-.18, .2, 13) for ix in [np.where((np.abs(g['v'][:, 1] - y) < .04) & (np.abs(g['v'][:, 0]) < .05))[0]] for p in [g['v'][ix[g['v'][ix][:, 2].argmax()]]]]; b.meta.update(sprawl=1, gait='heavy', tail=1.8, nod=.02, sway=.02, frill=1); return b
@beast
def newtlet():
    b = quad('newtlet', '#262c38', '#ee8a3a', H=.15, L=.42, depth=.125, width=.08, tuck=0, bone=1.2, meat=.9, neck=(.07, .15, .065, .058), k=.035, Hs=.15, mat='wet', stance=1.7, toes=1.3, plant=.6, legcol='#2c3444')
    at = skull(b, R=.072, muz=.045, mw=.045, mh=.03, drop=.1, stop=.3, er=.018, eye=(.76, .42, .42), iris='#ffc83a', cheek=1.05, wide=1.08, look=(1, -.35, .2), nose=None); T = [(0, .25, .11), (.05, .44, .08), (-.05, .66, .07), (.03, .88, .09)]; tail(b, T, [(.05, .055), (.03, .05), (.018, .04), (.004, .012)], n=5, k=.03); b.uz = (-.55, -.25)
    sp = lambda P: ss(.3, .2, cells(P, 14, 6)[0]); b.paint(lambda P, N, C_: mix(C_, hx('#f0b83a'), sp(P) * ss(-.1, .3, N[:, 2]))); b.skin(2500, 170)
    for i in range(15): y = -.16 + i * .06; bn = 'chest' if y < -.05 else 'spine' if y < .1 else 'hips' if y < .25 else 'tail%d' % min(5, 1 + int((y - .25) / .13)); z = .15 if y < .22 else .15 - (y - .22) * .06; b.card(bn, (0, y, z - .01), (0, y + .045, z + .05 + .035 * math.sin(i / 14 * math.pi)), .07, '#e0602a', '#ffd24a', up=(1, 0, 0), shape='fan', nu=3, nv=2, rays=1, mat='wet', glow=[0, .3])
    b.meta.update(sprawl=1, gait='heavy', tail=1.6, nod=.0, sway=.02, lieY=.3); return b
@beast
def frillaxo():
    b = quad('frillaxo', '#f0b8c4', '#fbe4e4', H=.13, L=.34, depth=.13, width=.085, tuck=-.1, bone=1.0, meat=.8, neck=(.05, .1, .075, .075), k=.04, Hs=.13, mat='wet', stance=1.6, toes=1.2, plant=.6)
    at = skull(b, R=.1, muz=.02, mw=.075, mh=.035, drop=.05, stop=.15, er=.0125, eye=(.86, .3, .4), iris='#3a2a44', cheek=1.0, wide=1.2, nose=None, nostril=0, look=(1, -.3, .25)); T = [(0, .2, .1), (0, .4, .09), (0, .62, .1), (0, .8, .12)]; tail(b, T, [(.045, .055), (.026, .055), (.014, .05), (.004, .012)], n=4, k=.03)
    b.paint(lambda P, N, C_: mix(C_, hx('#e07a98'), .6 * ss(.22, .1, cells(P, 24, 1)[0]) * ss(0, .5, N[:, 2]))); b.skin(2300, 140); m = b.nose; b.tube('jaw', [m + A(-.07, .055, -.01), m + A(-.03, .018, -.022), m + A(.03, .018, -.022), m + A(.07, .055, -.01)], [.004, .004], '#b85a78', n=8, seg=5)
    for i, (u, a) in enumerate(((.05, .75), (.02, .3), (-.015, -.1))):
        o = at(.095, -.05, u); d = unit(A(math.cos(a), .55, math.sin(a))); q = ['ten%d_%d' % (i * 2 + s, k) for s in (1,) for k in (1, 2, 3)]; pts = [o, o + d * .08, o + d * .16 + A(0, .0, .015), o + d * .23 + A(0, 0, .035)]; e = 'gill%d' % (i + 1); b.bone(e + 'aL', 'head', pts[0], 1).bone(e + 'bL', e + 'aL', pts[1], 1).bone(e + 'cL', e + 'bL', pts[2], 1); ns = [e + 'aL', e + 'bL', e + 'cL']; b.tube(ns, pts, [.012, .009, .003], '#d84a74', '#f07a98', n=8, seg=6, mat='wet', both=True)
        for j in range(8): t = .22 + j * .1; p = o + d * .23 * t + A(0, 0, .035 * t * t); [b.card(ns[min(2, int(t * 3))], p, p + d * .02 + A(-.008, s_ * .038, .012 + .0 * j), .012, '#d43a68', '#ffb4c8', up=d, shape='blade', nu=2, nv=1, both=True, mat='wet') for s_ in (-1, 1)]
    [b.card('tail%d' % (1 + min(3, int(i / 2.2))) if i > 1 else 'hips', (0, .08 + i * .075, .125), (0, .11 + i * .078, .19 - abs(i - 4) * .004), .1, '#f0a8b8', '#ffe8ee', up=(1, 0, 0), shape='fan', nu=3, nv=2, rays=1, mat='wet') for i in range(9)]; b.meta.update(sprawl=1, gait='heavy', tail=1.5, nod=.0, sway=.02, lieY=.25, swim='eel'); return b
@beast
def kettletoise():
    b = quad('kettletoise', '#7a5a50', '#c89a7c', H=.4, L=.6, depth=.2, width=.2, tuck=0, bone=1.9, meat=1.1, foot='pillar', neck=(.26, .45, .1, .085), k=.06, Hs=.4, plant=1, mat='scale', stance=1.25, footcol='#e8d4b0')
    at = skull(b, R=.105, muz=.05, mw=.05, mh=.05, drop=.25, stop=.2, er=.0195, eye=(.72, .3, .5), iris='#e88a2a', cheek=.95, wide=.9, nose=None, look=(1, -.5, .1)); tail(b, [(0, .4, .3), (0, .56, .2)], [.05, .012], n=2)
    b.ell('spine', (0, .02, .42), (.37, .45, .3), k=.03, col='#8a6a3c', under='#d8bc84', mat='rock'); b.ell('spine', (0, .02, .32), (.41, .49, .07), k=.03, col='#6a4e2c', under='#d8bc84', mat='rock')
    def scute(P, N, C_): d1, d2 = cells(P * (1, 1, .8), 4.6, 4); w = (P[:, 2] > .33) & (np.sqrt((P[:, 0] / .44) ** 2 + (P[:, 1] / .52) ** 2) < 1) & (N[:, 2] > -.1) & (P[:, 1] > -.5); return mix(mix(C_, hx('#d8a850'), w * ss(.34, .12, d1)), hx('#3a2a1c'), w * ss(.12, .05, d2 - d1))
    b.meta['keep'] = 1.9; b.paint(scute); b.skin(3300, 170); b.meta.update(gait='heavy', sprawl=.5, nod=.02, sway=.03, lieY=.3); return b
