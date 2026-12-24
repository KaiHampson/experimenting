"""Dry land, marsh and the frost: middle-sized four-legged creatures."""
from plush import *
C = {}
def beast(f): C[f.__name__.rstrip('_')] = f; return f
@beast
def stiltwick():
    b = plump('stiltwick', '#d4713a', L=.74, D=.32, W=.15, leg=.44, lr=.052, rump=.94, chest=1.06, slope=.03, sock=('#2e2228', .36)); neck(b, (-.46, 1.0), .14, .105, bend=.03); noggin(b, .165, drop=.25, muz=.68, mw=.35, mh=.29, tip=.72, mcol='#f7e8d4', iris='#c8862a', er=.24, eye=(.62, .68, .3), nw=.32, nh=.26)
    ear(b, (.52, -.15, .85), (.38, -.05, 1), 1.3, .44, '#f3d3bd', 'point'); [lock(b, 'neck1' if i < 4 else 'chest', (0, -.38 + i * .055, 1.02 - i * .05), (0, .75, .75), .13, .055, '#2e2228', curl=.12) for i in range(7)]
    tail(b, [(0, .3, .66), (0, .42, .6), (0, .52, .46), (0, .56, .34)], [.05, .075, .085, .02], '#f7e8d4', n=3); patch(b, '#f7e8d4', (0, -.44, .84), (.08, .08, .1)); return finish(b)
@beast
def snowpuff():
    b = plump('snowpuff', '#b8c0d4', L=.36, D=.27, W=.145, leg=.035, lr=.038, rump=1.1, chest=.95, belly='#ffffff', thigh=1.2); neck(b, (-.17, .29), .11, .11); noggin(b, .13, drop=.1, muz=.22, mw=.42, mh=.36, mcol='#ffffff', nose='#e890a0', nw=.24, nh=.2, er=.28, eye=(.76, .62, .28), iris='#3a2c40', cheek=1.2)
    ear(b, (.62, -.15, .78), (.62, -.15, 1), 1.0, .62, '#f4b8c4', 'round', thick=.2); tail(b, [(0, .14, .16), (0, .26, .19), (0, .33, .32), (0, .31, .44), (0, .35, .5)], [.05, .075, .1, .085, .03], '#e8ecf6', n=4); b.meta.update(gait='hop', flex=.18, tail=.7); return finish(b)
@beast
def sporeling():
    b = plump('sporeling', '#e0b496', L=.44, D=.27, W=.15, leg=.045, lr=.042, mat='skin'); neck(b, (-.23, .18), .09, .08); noggin(b, .1, drop=.18, muz=.85, mw=.4, mh=.36, tip=.68, er=.22, eye=(.68, .62, .38), iris='#4a2a20', nose='#c87a78', nw=.36, nh=.3)
    ear(b, (.45, -.35, .85), (.4, -.2, 1), .8, .34, '#f0b8ac', 'leaf'); tail(b, [(0, .17, .15), (0, .3, .1), (0, .42, .08)], [.055, .034, .016], n=2)
    b.ell('spine', (0, .015, .185), (.168, .25, .155), k=.012, col='#a86a54', mat='scale'); b.floor = .4; tint(b, '#c98c70', lambda P, N: ss(.2, .45, np.sin(P[:, 1] * 62)) * ss(.02, -.02, np.linalg.norm((P - A(0, .015, .185)) / (.168, .25, .155), axis=1) - 1.03) * (np.abs(P[:, 1] - .01) < .135) * (np.linalg.norm((P - A(0, .015, .185)) / (.168, .25, .155), axis=1) > .96) * ss(.11, .12, P[:, 2])); return finish(b, 7000, 170)
@beast
def bogling():
    b = plump('bogling', '#7a5638', L=.56, D=.24, W=.155, leg=.035, lr=.046, belly='#d8b48a', splay=.02, sock=('#f0a04a', .06)); neck(b, (-.27, .2), .12, .11); noggin(b, .12, drop=.05, muz=.1, mw=.5, mh=.4, mcol='#7a5638', er=.21, eye=(.72, .6, .42), iris='#3a2214', nose=None, smile=0)
    b.limb(['head', 'head'], [b.at(0, .75, -.25), b.at(0, 1.3, -.35), b.at(0, 1.85, -.3)], [(.075, .034), (.09, .028), (.082, .022)], k=.02, col='#5a7a94', mat='skin'); T = [(0, .23, .13), (0, .36, .1), (0, .54, .08), (0, .62, .08)]; tail(b, T, [(.075, .06), (.095, .042), (.085, .034), (.03, .025)], '#5e3f28', n=3); patch(b, '#fff0d0', b.at(.7, .72, .62), (.024, .024, .018)); finish(b)
    b.ball('head', b.hit(b.at(.12, 1.5, -.32), (0, -.2, 1))[0], (.008, .012, .006), '#33485a', 'skin', 12, both=True); b.meta.update(gait='heavy', tail=1.1, sprawl=.4); return b
@beast
def tapir():
    b = plump('tapir', '#3a363e', L=.92, D=.5, W=.24, leg=.17, lr=.07, rump=1.06, chest=.98); neck(b, (-.5, .62), .19, .16); noggin(b, .18, drop=.3, muz=.55, mw=.4, mh=.36, tip=.8, er=.2, eye=(.72, .6, .3), iris='#6a4428', nose=None, smile=.5, sz=-.55)
    ear(b, (.6, -.3, .75), (.45, -.15, 1), .5, .3, '#f4f0ea', 'round', tip=('#f4f0ea', .8)); o = b.at(0, 1.1, -.2); b.limb('head', [o, o + b.F * .1 - b.U * .02, o + b.F * .17 - b.U * .08], [.07, .058, .045], k=.05); tint(b, '#f4f0ea', lambda P, N: ss(-.17, -.15, P[:, 1] + .02 * np.sin(P[:, 2] * 9)) * ss(.36, .34, P[:, 1]) * ss(.2, .22, P[:, 2])); tail(b, [(0, .42, .5), (0, .5, .46)], [.05, .035], '#f4f0ea', n=1); b.meta.update(gait='heavy'); return finish(b)
@beast
def anteater():
    b = plump('anteater', '#8a7a74', L=.86, D=.4, W=.18, leg=.15, lr=.066, rump=1.02, chest=.98, sock=('#e8ded0', .2)); neck(b, (-.5, .46), .15, .1); noggin(b, .12, drop=.42, muz=2.2, mw=.5, mh=.46, tip=.56, er=.2, eye=(.7, .62, .35), iris='#3a2418', cheek=.8, nw=.36, nh=.3, smile=.35)
    ear(b, (.75, -.35, .6), (.8, -.2, .9), .42, .3, '#c8a498', 'round'); tint(b, '#2c2628', lambda P, N: ss(0, .02, .105 - np.abs(P[:, 2] - .42 - (P[:, 1] + .42) * .42) * 1.15 - .14 * ss(-.4, .3, P[:, 1])) * (P[:, 1] < .28) * (P[:, 1] > -.52)); tint(b, '#fbf6ec', lambda P, N: ss(.016, .008, np.abs(P[:, 2] - .53 - (P[:, 1] + .42) * .32)) * (P[:, 1] < .2) * (P[:, 1] > -.44))
    T = [(0, .34, .42), (0, .54, .44), (0, .82, .36), (0, 1.08, .24), (0, 1.18, .18)]; tail(b, T, [(.07, .1), (.08, .17), (.085, .2), (.06, .13), (.015, .02)], '#6a5c58', n=4, k=.06); [lock(b, 'tail%d' % (1 + min(3, int(i / 2.2))), (0, .46 + i * .085, .3 - i * .012), (0, .5, -1), .16, .05, '#6a5c58', curl=.0, k=.5) for i in range(7)]; b.meta.update(tail=.7, eatmax=.3); return finish(b)
@beast
def pangolin():
    b = plump('pangolin', '#e8c8a4', L=.52, D=.28, W=.145, leg=.06, lr=.046, arch=.03, mat='skin'); neck(b, (-.29, .2), .09, .08); noggin(b, .1, drop=.25, muz=.95, mw=.42, mh=.38, tip=.62, er=.23, eye=(.68, .62, .35), iris='#4a2c1a', nw=.36, nh=.3, smile=.45); T = [(0, .19, .2), (0, .36, .13), (0, .56, .08), (0, .74, .08), (0, .82, .1)]; tail(b, T, [(.11, .09), (.105, .06), (.08, .045), (.05, .035), (.02, .015)], '#a87448', n=4, k=.04)
    H = []
    for r in range(8):
        y = .24 - r * .068; m = 7 if r % 2 else 6
        for i in range(m): a = (i - (m - 1) / 2) * .42; p, n_ = b.hit((0, y, .2), (math.sin(a), 0, math.cos(a))); H.append((p, n_, a, 'hips' if y > .1 else 'spine' if y > -.1 else 'chest', (r + i) % 3))
    for p, n_, a, bn, c in H: lock(b, bn, p - n_ * .004, n_ * .28 + A(0, 1, -.05), .092, .046, ['#b88250', '#9a6638', '#c8955e'][c], k=.1, flat=.4, side=np.cross(n_, (0, 1, 0)))
    for i in range(6):
        for s in (-1, 0, 1): t = i / 6; p = curve(T, 13)[1 + i * 2]; lock(b, 'tail%d' % (1 + min(3, int(t * 4))), p + A(s * .075 * (1 - t * .6), 0, .055 * (1 - .5 * t) - abs(s) * .03), (s * .2, 1, .06), .07, .036 * (1 - .4 * t), '#b88250' if (i + s) % 2 else '#9a6638', k=.12, flat=.45)
    b.meta.update(tail=.8, eatmax=.4); return finish(b, 11000, 190)
@beast
def dunepip():
    b = plump('dunepip', '#dcae72', L=.25, D=.19, W=.095, leg=.05, lr=.026, rump=1.1, chest=.9, lf=.75, hfoot=1.7, belly='#fdf3e2', thigh=1.25); neck(b, (-.12, .26), .075, .07); noggin(b, .1, drop=.2, muz=.32, mw=.36, mh=.32, tip=.8, mcol='#fdf3e2', nose='#e08a88', nw=.26, nh=.22, er=.32, eye=(.76, .62, .22), iris='#3a2214', cheek=1.1)
    ear(b, (.5, -.25, .82), (.42, -.2, 1), 1.55, .5, '#f6c4b0', 'point', thick=.2); T = [(0, .09, .12), (0, .22, .1), (0, .36, .16), (0, .44, .3)]; nm = tail(b, T, [.024, .016, .014, .013], n=5, k=.02); b.limb(nm[-1], [(0, .43, .28), (0, .455, .35), (0, .46, .42)], [.016, .036, .008], k=.02, col='#fff8ec'); tint(b, '#4a3226', lambda P, N: ss(.265, .27, P[:, 2]) * ss(.325, .32, P[:, 2]) * (P[:, 1] > .38)); b.meta.update(gait='hop', flex=.16, biped=1, tail=1.2, lieneck=.1); return finish(b)
@beast
def kangaroo():
    b = plump('kangaroo', '#c08a5e', L=.72, D=.46, W=.2, leg=.24, lr=.066, rump=1.12, chest=.78, lf=.68, hfoot=1.75, belly='#f3dfc2', thigh=1.3); neck(b, (-.42, .74), .13, .1, bend=.02); noggin(b, .15, drop=.3, muz=.72, mw=.4, mh=.36, tip=.78, mcol='#f3dfc2', er=.25, eye=(.76, .56, .3), iris='#4a2a18', nw=.4, nh=.3)
    ear(b, (.42, -.25, .85), (.35, -.15, 1), 1.35, .4, '#f6cdb8', 'leaf'); tail(b, [(0, .28, .42), (0, .5, .3), (0, .78, .2), (0, 1.02, .2), (0, 1.14, .24)], [.14, .11, .08, .055, .02], n=4, k=.1); b.ell('spine', (0, .06, .27), (.12, .14, .07), k=.03, col='#e6caa4'); b.meta.update(gait='hop', flex=.14, biped=1, tail=.5, lieneck=.1); return finish(b)
@beast
def meerkat():
    b = plump('meerkat', '#d0a878', L=.44, D=.19, W=.1, leg=.09, lr=.034, rump=1.08, belly='#fbeeda', lf=.85, hfoot=1.35); neck(b, (-.23, .37), .075, .07); noggin(b, .105, drop=.22, muz=.55, mw=.36, mh=.3, tip=.7, mcol='#fbeeda', er=.23, eye=(.56, .76, .28), iris='#5a3418', nw=.4, nh=.3); ear(b, (.9, -.25, .3), (1, -.2, .5), .3, .26, '#4a3024', 'round'); patch(b, '#4a3024', b.at(.52, .72, .22), (.036, .045, .032))
    tint(b, '#a8784c', lambda P, N: ss(.3, .55, np.sin(P[:, 1] * 62)) * ss(.2, .22, P[:, 2]) * (P[:, 1] > -.05) * (P[:, 1] < .22)); tail(b, [(0, .19, .2), (0, .32, .14), (0, .46, .12), (0, .56, .16)], [.034, .026, .02, .014], n=3); tint(b, '#4a3024', lambda P, N: ss(.5, .51, P[:, 1])); b.meta.update(gait='hop', flex=.1, biped=1, tail=.6, lieneck=.1); return finish(b)
@beast
def prickler():
    b = plump('prickler', '#6c5040', L=.5, D=.3, W=.165, leg=.055, lr=.046, rump=1.04); neck(b, (-.24, .26), .13, .12); noggin(b, .135, drop=.18, muz=.5, mw=.5, mh=.42, tip=.85, mcol='#a8886c', er=.22, eye=(.7, .65, .32), iris='#3a2214', nw=.46, nh=.34); ear(b, (.85, -.2, .5), (1, -.1, .7), .32, .26, '#c89a88', 'round'); r = random.Random(2)
    for i in range(6): lock(b, 'head', b.at((i % 3 - 1) * .32, -.1 - .25 * (i // 3), .88), ((i % 3 - 1) * .25, .55, 1), .085, .026, '#e8dcc4', k=.3)
    finish(b)
    for i in range(74):
        z = 1 - (i + .5) / 74 * .95; q = math.sqrt(max(0, 1 - z * z)); a = i * 2.39996; d = A(math.sin(a) * q, math.cos(a) * q, z)
        if d[1] < -.42: continue
        p, n_ = b.hit((0, .05, .2), d); u = unit(n_ * .75 + A(0, .8, .25)); L_ = .13 + .1 * ss(-.3, .8, d[1]); bn = 'hips' if p[1] > .08 else 'spine' if p[1] > -.08 else 'chest'; b.tube(bn, [p - u * .02, p + u * L_ * .55], [.0105, .0125], '#4a342a', '#4a342a', n=3, seg=8); b.tube(bn, [p + u * L_ * .54, p + u * L_], [.0125, .0025], '#fbf1da', '#ffffff', n=4, seg=8)
    b.meta.update(gait='heavy', nod=.02); return b
@beast
def glasshorn():
    b = plump('glasshorn', '#f4f3f6', L=.76, D=.46, W=.21, leg=.19, lr=.062, rump=.98, chest=1.05, hoof='#4a4a5c'); neck(b, (-.46, .82), .17, .12); noggin(b, .165, drop=.5, muz=.6, mw=.44, mh=.4, tip=.85, mcol='#e6e0e6', er=.22, eye=(.8, .52, .32), iris='#6aa8d8', wide=.9, nose='#8a7480', nw=.38, nh=.24); ear(b, (.85, -.25, .4), (1.4, -.2, .1), .7, .28, '#f2c8c8', 'leaf', face=(0, 1, .2))
    lock(b, 'jaw', b.at(0, .95, -.6), (0, -.15, -1), .15, .045, '#ffffff'); [lock(b, 'chest' if y < -.1 else 'spine' if y < .15 else 'hips', (.185, y, .36), (.12, .12, -1), .17, .062, '#ffffff', both=True, k=.5) for y in (-.27, -.15, -.03, .09, .21, .3)]; [lock(b, 'chest', (x, -.4, .5), (x * .6, -.12, -1), .17, .06, '#ffffff') for x in (-.09, 0, .09)]; tail(b, [(0, .34, .58), (0, .42, .64), (0, .45, .66)], [.05, .045, .015], n=1); finish(b)
    o = b.hit(b.at(0, 0, 0), b.dr(.3, -.15, .95))[0]; horn(b, [o - A(0, 0, .03), o + A(.03, .05, .13), o + A(.08, .19, .22), o + A(.13, .34, .18), o + A(.16, .41, .06)], [.045, .043, .036, .025, .008], '#8a7058', '#c8b090', ridge=.09, n=34); return b
@beast
def cloudlamb():
    b = plump('cloudlamb', '#4e4446', L=.6, D=.4, W=.19, leg=.13, lr=.05, hoof='#2e282c', top=1.2); neck(b, (-.4, .56), .12, .11); noggin(b, .15, drop=.4, muz=.52, mw=.42, mh=.38, tip=.85, er=.24, eye=(.8, .55, .28), iris='#e8b048', wide=.92, nose='#2a2226', nw=.36, nh=.24); ear(b, (.95, -.15, .3), (1.4, -.05, -.25), .75, .3, '#c8a098', 'leaf', face=(0, 1, .3))
    W_ = '#fbf4e8'; r = random.Random(8); b.ell('spine', (0, .02, .35), (.21, .3, .2), k=.02, col=W_)
    for i in range(46): z = 1 - (i + .5) / 46 * 1.62; q = math.sqrt(max(0, 1 - z * z)); a = i * 2.39996; d = A(math.sin(a) * q, math.cos(a) * q, z); c = A(0, .02, .355) + d * A(.185, .275, .17); b.ell('hips' if c[1] > .13 else 'chest' if c[1] < -.09 else 'spine', c, .075, k=.014, col=W_)
    [b.ell('head', b.at(x, f, u), r_, k=.012, col=W_, both=x > 0) for x, f, u, r_ in ((0, .3, .95, .05), (.33, .12, .85, .05), (0, -.15, 1.0, .055), (.5, -.3, .65, .055))]; tail(b, [(0, .29, .4), (0, .36, .38)], [.06, .05], W_, n=1, k=.015); return finish(b, 9500, 170)
@beast
def borealynx():
    b = plump('borealynx', '#cba67c', L=.76, D=.38, W=.18, leg=.23, lr=.074, rump=1.06, chest=1., foot=1.3); neck(b, (-.46, .68), .17, .15); noggin(b, .19, drop=.15, muz=.3, mw=.42, mh=.36, mcol='#fffaf0', er=.24, eye=(.58, .74, .3), iris='#9ab83a', cheek=1.12, wide=1.05, slit=1, nose='#c87a74', nw=.28, nh=.2, lidup=.55)
    ear(b, (.58, -.1, .82), (.4, -.05, 1), .82, .38, '#fff0e0', 'point', tip=('#2c2424', .72)); [lock(b, 'head', b.at(.82, .1 - i * .16, -.35 - i * .12), (.75, -.1, -1), .13, .055, '#fffaf0', both=True, k=.5) for i in range(3)]; spots(b, '#7a5230', 10, .22, 4, lambda P, N: (P[:, 1] > -.3) * (P[:, 2] > .16)); patch(b, '#fffaf0', (0, -.38, .42), (.11, .12, .15)); tail(b, [(0, .34, .54), (0, .44, .58), (0, .48, .6)], [.06, .062, .05], n=2); tint(b, '#2c2424', lambda P, N: ss(.44, .45, P[:, 1])); return finish(b)
@beast
def gloamcat():
    b = plump('gloamcat', '#3a3350', L=.62, D=.27, W=.13, leg=.18, lr=.05, rump=1., chest=1.02); neck(b, (-.37, .52), .11, .1); noggin(b, .155, drop=.12, muz=.22, mw=.4, mh=.34, er=.29, eye=(.58, .74, .26), iris='#f0cc3a', cheek=1.08, wide=1.04, slit=1, nose='#d88aa8', nw=.24, nh=.18, lidup=.6); ear(b, (.58, -.1, .82), (.42, 0, 1), .82, .42, '#b08ac0', 'point'); tail(b, [(0, .27, .4), (0, .42, .4), (0, .54, .52), (0, .54, .7), (0, .62, .82), (0, .7, .78)], [.042, .04, .04, .042, .044, .036], n=5); return finish(b)
@beast
def charhog():
    b = plump('charhog', '#8c6650', L=.88, D=.5, W=.22, leg=.17, lr=.062, slope=.05, rump=.92, chest=1.06, hoof='#33282a', arch=.02); neck(b, (-.52, .56), .22, .2); noggin(b, .2, drop=.32, muz=1.1, mw=.5, mh=.42, tip=.82, mcol='#7a5644', er=.16, eye=(.62, .62, .5), iris='#c87a2a', nose=None, cheek=1.1, lidup=.5, smile=.5); ear(b, (.65, -.3, .75), (.75, -.1, .9), .62, .32, '#c89a88', 'point')
    [lock(b, 'head' if i < 2 else 'chest' if i < 6 else 'spine', (0, -.54 + i * .085, .76 + .02 * math.sin(i) - max(0, i - 3) * .012), (0, .8, .8), .17, .06, '#3a2a26', curl=.1, k=.4) for i in range(9)]; tail(b, [(0, .41, .5), (0, .5, .44), (0, .52, .34)], [.03, .022, .035], n=2); finish(b); c = b.hit(b.at(0, .6, -.28), b.F)[0]; b.ball('head', c, (.085, .028, .068), '#a87468', 'skin', 16, rot=(.32, 0, 0)); b.ball('head', c + b.F * .024 + A(.028, 0, 0), (.013, .008, .018), '#4a2c28', 'skin', 14, both=True)
    p = b.hit(b.at(.1, 1.3, -.35), b.dr(1, 0, -.25))[0]; horn(b, [p - A(.02, 0, 0), p + A(.05, -.02, .0), p + A(.07, -.04, .07), p + A(.04, -.05, .13)], [.026, .024, .018, .006], '#f4e8cc', '#fffaf0', n=14); return b
