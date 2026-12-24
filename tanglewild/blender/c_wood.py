"""Meadow and woodland."""
from plush import *
C = {}
def beast(f): C[f.__name__.rstrip('_')] = f; return f
CREAM = '#fbf0e2'
@beast
def fox():
    b = plump('fox', '#d9702c', L=.66, D=.3, W=.145, leg=.17, lr=.05, rump=.95, chest=1.06, sock=('#3a2320', .15)); neck(b, (-.4, .56), .12, .1); noggin(b, .165, drop=.2, muz=.62, mw=.36, mh=.3, tip=.72, mcol=CREAM, nw=.32, nh=.26, wide=1.02, iris='#d98a1e', er=.25, eye=(.6, .7, .3), lidup=.62)
    ear(b, (.55, -.1, .85), (.42, 0, 1), .95, .42, '#f3d3bd', 'point', tip=('#3a2320', .72)); tail(b, [(0, .27, .36), (0, .42, .36), (0, .6, .4), (0, .78, .52), (0, .84, .66)], [.05, .085, .125, .11, .015], n=4)
    patch(b, CREAM, (0, -.33, .34), (.1, .13, .16)); patch(b, CREAM, b.at(.62, .55, -.45), (.085, .1, .085)); tint(b, CREAM, lambda P, N: ss(.74, .76, P[:, 1] + (P[:, 2] - .4) * .5)); return finish(b)
@beast
def deer():
    b = plump('deer', '#b87a48', L=.82, D=.36, W=.165, leg=.36, lr=.055, slope=.04, rump=.98, hoof='#3a2a24', belly='#f4e4cc', stance=.66); neck(b, (-.48, .95), .14, .1, bend=.03); noggin(b, .165, drop=.35, muz=.62, mw=.4, mh=.36, tip=.85, mcol='#f0dcc0', wide=.95, er=.27, eye=(.8, .5, .3), iris='#5a321c')
    ear(b, (.8, -.2, .55), (1.3, -.2, .55), .95, .36, '#f6d8c4', 'leaf', face=(.2, 1, .2)); tail(b, [(0, .38, .68), (0, .48, .72), (0, .52, .68)], [.05, .06, .02], n=2); patch(b, '#fff6e6', (0, .43, .62), (.09, .08, .1))
    spots(b, '#fff2dc', 8.5, .24, 3, lambda P, N: ss(.55, .58, P[:, 2]) * (P[:, 1] > -.27) * (P[:, 1] < .33)); finish(b); o = b.hit(b.at(0, 0, 0), b.dr(.32, -.05, 1))[0]; horn(b, [o - A(0, 0, .02), o + A(.05, .05, .13), o + A(.15, .06, .24), o + A(.17, -.02, .36)], [.028, .026, .022, .01], '#a98258', '#ecd9b4'); horn(b, [o + A(.05, .05, .13), o + A(.08, -.05, .2), o + A(.08, -.08, .27)], [.02, .018, .009], '#a98258', '#ecd9b4'); return b
@beast
def stag():
    b = plump('stag', '#eae6ee', L=1.0, D=.46, W=.21, leg=.46, lr=.07, slope=.06, rump=.95, chest=1.06, hoof='#8a7a9a', stance=.66); neck(b, (-.6, 1.22), .19, .12, bend=.04); noggin(b, .19, drop=.4, muz=.68, mw=.4, mh=.36, tip=.85, mcol='#d6cfe0', wide=.92, er=.24, eye=(.8, .5, .3), iris='#6a8ad0', nose='#5a5068')
    ear(b, (.8, -.2, .5), (1.3, -.2, .5), .95, .34, '#f0ccd4', 'leaf', face=(.2, 1, .2)); tail(b, [(0, .46, .86), (0, .57, .9), (0, .62, .84)], [.055, .065, .02], n=2)
    for i, (y, z) in enumerate(((-.5, .86), (-.55, .97), (-.6, 1.06))): [lock(b, 'chest' if i < 1 else 'neck1', (x, y - (.0 if x else .03), z), (x * 1.5, -.35, -1), .17, .06, '#ffffff', curl=.05) for x in (-.09, 0, .09)]
    finish(b)
    o = b.hit(b.at(0, 0, 0), b.dr(.3, -.1, 1))[0]; M = [o - A(0, 0, .03), o + A(.12, .1, .14), o + A(.28, .12, .32), o + A(.32, .02, .54), o + A(.27, -.06, .68)]; horn(b, M, [.04, .036, .034, .026, .01], '#c0a878', '#fff6dc', n=24)
    for p, q, r_ in ((M[1], (.04, -.2, .16), .026), (M[2], (.12, -.1, .2), .024), (M[3], (.13, .02, .13), .02)): horn(b, [p - A(*q) * .06, p + A(*q) * .5 + A(.02, -.01, -.01), p + A(*q)], [r_, r_ * .9, r_ * .38], '#c8b080', '#fff6dc', n=10)
    return b
@beast
def wolf():
    b = plump('wolf', '#7a8090', L=.86, D=.4, W=.19, leg=.26, lr=.068, rump=.92, chest=1.08, slope=.03, sock=('#d8dae0', .11)); neck(b, (-.54, .78), .19, .15); noggin(b, .2, drop=.22, muz=.66, mw=.4, mh=.34, tip=.76, mcol='#e6e6ea', iris='#e8b030', er=.22, eye=(.6, .7, .3), lidup=.5, brow=.3)
    ear(b, (.5, -.15, .85), (.32, -.05, 1), .85, .38, '#d8c0bc', 'point', tip=('#4a4e5c', .66)); tail(b, [(0, .36, .5), (0, .5, .46), (0, .7, .42), (0, .9, .5), (0, .98, .58)], [.06, .085, .115, .09, .015], n=4)
    ruff(b, 'neck1', (0, -.42, .66), (.17, .18), 11, .2, .075, '#666b7a', d=(0, .75, -.35), tilt=.5); patch(b, '#e6e6ea', (0, -.42, .42), (.13, .14, .17)); patch(b, '#e6e6ea', b.at(.62, .55, -.42), (.1, .12, .1)); tint(b, '#565b69', lambda P, N: ss(.62, .66, P[:, 2]) * (P[:, 1] > -.25)); return finish(b)
@beast
def rabbit():
    b = plump('rabbit', '#c99a66', L=.44, D=.27, W=.135, leg=.05, lr=.045, rump=1.1, chest=.86, belly='#fdf3e2', thigh=1.2); neck(b, (-.2, .37), .1, .1); noggin(b, .135, drop=.15, muz=.2, mw=.42, mh=.38, mcol='#fdf3e2', nose='#e58a8a', nw=.24, nh=.2, er=.29, eye=(.78, .6, .25), iris='#6a3a20', cheek=1.12)
    ear(b, (.4, -.2, .9), (.28, -.25, 1), 1.75, .36, '#f4bfae', 'long', face=(.3, 1, 0)); tail(b, [(0, .2, .2), (0, .27, .23)], [.05, .062], '#fdf3e2', n=1, k=.02); b.meta.update(gait='hop', flex=.18); return finish(b)
@beast
def bear():
    b = plump('bear', '#7a4a2c', L=1.15, D=.68, W=.33, leg=.2, lr=.125, rump=1.05, chest=1., arch=.03); neck(b, (-.66, .82), .27, .22); noggin(b, .27, muz=.36, mw=.45, mh=.4, mcol='#c99a6c', wide=1.06, er=.17, eye=(.5, .8, .28), nw=.42)
    ear(b, (.75, -.05, .75), (.6, -.05, 1), .5, .34, '#c99a6c', 'round'); tail(b, [(0, .52, .66), (0, .62, .7)], [.08, .07], n=1); patch(b, '#e6c79a', (0, -.6, .5), (.17, .12, .1)); b.meta.update(gait='heavy'); return finish(b)
@beast
def hedgeling():
    b = plump('hedgeling', '#d8b48c', L=.4, D=.28, W=.16, leg=.045, lr=.04, rump=.95, chest=.95); neck(b, (-.17, .19), .11, .1); noggin(b, .115, drop=.1, muz=.75, mw=.34, mh=.3, tip=.6, mcol='#e8cba6', er=.23, eye=(.62, .72, .35), iris='#3a2418', nw=.34, nh=.3)
    ear(b, (.7, -.1, .7), (.9, 0, .8), .4, .3, '#e8a898', 'round'); r = random.Random(3); n = 58
    b.ell('spine', (0, .035, .205), (.168, .19, .148), k=.012, col='#6a4a34')
    for i in range(n): # fat soft quills, laid like fir-cone scales
        z = 1 - (i + .5) / n * 1.05; q = math.sqrt(max(0, 1 - z * z)); a = i * 2.39996; d = A(math.sin(a) * q, math.cos(a) * q, z)
        if d[1] < -.62 or d[2] < -.02: continue
        p = A(0, .035, .205) + d * A(.158, .18, .138); lock(b, 'hips' if d[1] > .4 else 'chest' if d[1] < -.3 else 'spine', p, d * .8 + A(0, .75, .25), .085, .027, '#7a5438' if i % 3 else '#a8845c', k=.2, flat=1)
    return finish(b, 11000, 170)
@beast
def dibbler():
    b = plump('dibbler', '#4a4552', L=.56, D=.29, W=.165, leg=.045, lr=.055, stance=.72); neck(b, (-.24, .2), .13, .12); noggin(b, .14, drop=.12, muz=.75, mw=.4, mh=.36, tip=.7, nose=None, er=.17, eye=(.5, .75, .45), mcol='#5c5666')
    tail(b, [(0, .24, .17), (0, .34, .17), (0, .42, .21)], [.045, .034, .022], '#f0a0a0', n=2, mat='skin'); below(b, '#f2a4a0', .07, .006); finish(b)
    for i in range(9): a = i / 9 * math.tau; d = b.dr(math.cos(a), .35, math.sin(a)); b.tube('head', [b.nose - b.F * .01, b.nose + d * .035, b.nose + d * .062 + b.F * .012], [.014, .016, .011], '#f08c94', '#ffb8b4', n=6, seg=10, mat='skin')
    return b
@beast
def caplet():
    b = plump('caplet', '#c8542c', L=.36, D=.23, W=.115, leg=.055, lr=.038, rump=1.08, chest=.9, slope=.02, belly=CREAM, thigh=1.15); neck(b, (-.19, .33), .09, .09); noggin(b, .118, drop=.12, muz=.3, mw=.4, mh=.36, tip=.85, mcol=CREAM, er=.29, eye=(.76, .62, .28), iris='#4a2818', cheek=1.12, nw=.26, nh=.2)
    ear(b, (.5, -.15, .85), (.3, -.1, 1), .75, .3, '#f0c0a4', 'point'); patch(b, CREAM, (0, -.2, .2), (.07, .1, .1))
    tail(b, [(0, .13, .14), (0, .25, .16), (0, .32, .3), (0, .27, .46), (0, .33, .56), (0, .39, .5)], [.04, .07, .095, .1, .07, .025], n=5); b.meta.update(gait='hop', flex=.18, tail=.6); return finish(b)
@beast
def beaver():
    b = plump('beaver', '#7c4e2e', L=.58, D=.33, W=.19, leg=.05, lr=.055, rump=1.08, chest=.92, sock=('#4a2e1e', .06)); neck(b, (-.26, .34), .14, .13); noggin(b, .16, drop=.18, muz=.36, mw=.55, mh=.44, mcol='#b08458', er=.2, eye=(.68, .68, .36), iris='#4a2a16', cheek=1.15, nw=.42, nh=.32)
    ear(b, (.75, -.25, .62), (.8, -.1, 1), .32, .24, '#a87a58', 'round'); T = [(0, .24, .16), (0, .38, .1), (0, .56, .09), (0, .74, .1), (0, .8, .1)]; tail(b, T, [(.07, .055), (.11, .04), (.145, .034), (.12, .03), (.05, .024)], '#4e382c', n=3, k=.03, mat='scale'); finish(b)
    p, n = b.hit(b.mouthat[0], b.dr(0, 1, -.42)); [b.ball('head', p + A(s * .021, .004, -.026), (.019, .012, .036), '#fff0c8', 'bone', 14) for s in (-1, 1)]; b.meta.update(gait='heavy', nod=.03, tail=.8); return b
@beast
def otter():
    b = plump('otter', '#6e4a34', L=.7, D=.24, W=.125, leg=.055, lr=.046, rump=1.02, belly='#e8d2ae'); neck(b, (-.38, .33), .11, .105); noggin(b, .13, drop=.18, muz=.28, mw=.55, mh=.42, mcol='#ecd8b8', er=.23, eye=(.66, .7, .3), iris='#3a2414', cheek=1.15, wide=1.08, nw=.44, nh=.34)
    ear(b, (.85, -.2, .45), (1, -.2, .7), .28, .22, '#a87a5c', 'round'); tail(b, [(0, .3, .17), (0, .48, .12), (0, .68, .08), (0, .88, .1), (0, .95, .11)], [.09, .075, .055, .034, .02], n=4); patch(b, '#ecd8b8', (0, -.37, .2), (.085, .13, .13)); b.meta.update(gait='hop', flex=.3, swim='undulate'); return finish(b)
@beast
def badger():
    b = plump('badger', '#8a8c94', L=.68, D=.34, W=.2, leg=.07, lr=.06, rump=1.02, sock=('#26242a', .13)); neck(b, (-.36, .33), .15, .12); noggin(b, .15, drop=.18, muz=.72, mw=.4, mh=.33, tip=.7, mcol='#f6f4ee', er=.19, eye=(.52, .78, .34), iris='#8a5a30', nw=.4, nh=.32)
    ear(b, (.8, -.15, .6), (.9, -.1, .9), .36, .26, '#f6f4ee', 'round'); tint(b, '#f6f4ee', lambda P, N: (np.linalg.norm(P - b.nk, axis=1) < .2) * (P[:, 1] < -.27)); tint(b, '#26242a', lambda P, N: ss(.022, .016, np.abs(np.abs(P[:, 0]) - .062 - .12 * np.clip(-.42 - P[:, 1], -.2, .1) * -1)) * (P[:, 1] < -.2) * (P[:, 2] > .3 - .0 * P[:, 1])); tint(b, '#26242a', lambda P, N: ss(.16, .13, P[:, 2]) * (np.abs(P[:, 1]) < .4))
    tail(b, [(0, .3, .27), (0, .42, .24), (0, .5, .2)], [.05, .06, .02], '#e4e4e4', n=2); b.meta.update(gait='heavy'); return finish(b)
@beast
def raccoon():
    b = plump('raccoon', '#8e8a8c', L=.52, D=.32, W=.165, leg=.09, lr=.05, rump=1.1, chest=.9, arch=.02, sock=('#3a3438', .11)); neck(b, (-.29, .43), .13, .12); noggin(b, .165, drop=.2, muz=.5, mw=.34, mh=.28, tip=.75, mcol='#f4efe8', er=.22, eye=(.55, .75, .26), iris='#6a4222', cheek=1.15, wide=1.1, nw=.36, nh=.3)
    ear(b, (.65, -.1, .78), (.5, -.05, 1), .52, .34, '#e8e0d8', 'round'); patch(b, '#f4efe8', b.at(.5, .8, .22), (.13, .14, .1)); patch(b, '#2e282c', b.at(.56, .72, .1), (.095, .15, .062), rot=.2)
    T = [(0, .2, .3), (0, .34, .28), (0, .5, .3), (0, .64, .4), (0, .68, .5)]; tail(b, T, [.055, .08, .092, .085, .03], n=4); tint(b, '#3a3438', lambda P, N: (P[:, 1] > .3) * ss(-.1, .1, np.sin((P[:, 1] + np.maximum(0, P[:, 2] - .32)) * 46))); return finish(b)
@beast
def redpanda():
    b = plump('redpanda', '#b8502a', L=.52, D=.3, W=.155, leg=.09, lr=.052, rump=1.04, sock=('#35201e', .16)); neck(b, (-.29, .44), .13, .13); noggin(b, .17, drop=.15, muz=.3, mw=.42, mh=.36, mcol='#fff4e4', er=.21, eye=(.52, .8, .2), iris='#3a2016', cheek=1.2, wide=1.12, nw=.34, nh=.28)
    ear(b, (.72, -.08, .72), (.75, 0, .9), .72, .4, '#fff4e4', 'point'); patch(b, '#fff4e4', b.at(.42, .9, .5), (.045, .07, .035)); patch(b, '#fff4e4', b.at(.88, .4, -.12), (.07, .085, .07)); tint(b, '#35201e', lambda P, N: ss(.12, .1, P[:, 2]) * 1.); patch(b, '#35201e', (0, -.05, .1), (.12, .22, .06))
    tail(b, [(0, .2, .28), (0, .36, .24), (0, .56, .24), (0, .74, .34), (0, .8, .44)], [.05, .09, .105, .09, .03], n=4); tint(b, '#f0a868', lambda P, N: (P[:, 1] > .3) * ss(.2, .4, np.sin((P[:, 1] + np.maximum(0, P[:, 2] - .3) * .8) * 44))); return finish(b)
@beast
def skunk():
    b = plump('skunk', '#2c2a34', L=.44, D=.26, W=.13, leg=.065, lr=.042, rump=1.1, chest=.9); neck(b, (-.24, .31), .1, .095); noggin(b, .12, drop=.22, muz=.5, mw=.36, mh=.3, tip=.75, er=.22, eye=(.62, .7, .3), iris='#5a3420', nose='#e08a98', nw=.32, nh=.26)
    ear(b, (.8, -.15, .6), (.8, -.1, .9), .36, .26, '#6a6474', 'round'); T = [(0, .17, .26), (0, .27, .32), (0, .34, .46), (0, .3, .62), (0, .36, .74), (0, .44, .7)]; tail(b, T, [.05, .085, .11, .115, .085, .03], n=5)
    tint(b, '#f8f6f2', lambda P, N: ss(.052, .044, np.abs(np.abs(P[:, 0]) - .04 * ss(-.25, .0, P[:, 1]) * ss(.3, .15, P[:, 1]))) * ss(.0, .25, N[:, 2] + (P[:, 2] > .5) * 1. + (P[:, 1] > .2) * N[:, 1]) * (P[:, 2] > .2) * ((P[:, 1] > -.3) | (P[:, 2] > .37))); b.meta.update(tail=.6); return finish(b)
@beast
def moose():
    b = plump('moose', '#6a4a38', L=1.2, D=.68, W=.3, leg=.5, lr=.09, slope=.14, rump=.88, chest=1.08, arch=.02, sock=('#c8b49c', .34), hoof='#2a201c'); neck(b, (-.82, 1.28), .26, .19); noggin(b, .25, drop=.5, muz=1.05, mw=.52, mh=.46, tip=1.05, mcol='#8a6a52', er=.17, eye=(.8, .5, .3), iris='#4a2a18', wide=.88, nose=None, lidup=.45)
    ear(b, (.8, -.3, .5), (1.4, -.3, .5), .75, .26, '#c8a08a', 'leaf', face=(.0, 1, .5)); lock(b, 'jaw', b.at(0, .5, -.75), (0, .05, -1), .24, .08, '#4a3226'); tail(b, [(0, .54, .98), (0, .64, .92)], [.07, .045], n=1); finish(b)
    [b.ball('head', b.hit(b.at(.3, 1.35, -.28), b.dr(.35, 1, .25))[0], (.026, .02, .03), '#2e201a', 'skin', 14, both=True)]
    o = b.hit(b.at(0, 0, 0), b.dr(.4, -.2, 1))[0]; a = Beast('x', '#c8a87a', '#c8a87a', 'bone', .04); w = lambda x, y, z: o + A(x, y, z) # broad scooped antlers
    a.limb('root', [w(-.04, .0, -.04), w(.12, .03, .06), w(.26, .04, .12)], [.045, .042, .05], k=.03); a.limb('root', [w(.22, .1, .12), w(.42, .1, .22), w(.62, .06, .36)], [(.09, .035), (.2, .035), (.13, .03)], side=(0, 1, .1), k=.05)
    for y0, z0, dx, dy, dz in ((-.06, .2, .02, -.2, .14), (-.08, .3, .1, -.16, .2), (.02, .4, .12, -.04, .24), (.12, .38, .1, .1, .22), (.2, .28, .04, .16, .18)): x0 = .36 + (z0 - .2) * 1.2; a.limb('root', [w(x0, y0, z0 - .02), w(x0 + dx * .6, y0 + dy * .6, z0 + dz * .5), w(x0 + dx, y0 + dy, z0 + dz)], [.042, .034, .014], k=.04)
    a.meta['keep'] = 1.; a.meta['sym'] = False; a.skin(2200, 90); m = a.M[0]; b.mesh(m['v'], m['f'].tolist(), 'head', mix(hx('#a07a50'), hx('#ecd8b0'), ss(.1, .55, np.linalg.norm(m['v'] - o, axis=1))), 'bone', both=True); return b
@beast
def pony():
    b = plump('pony', '#a8683e', L=.95, D=.5, W=.24, leg=.3, lr=.075, rump=1.04, chest=1.02, sock=('#f6ead6', .17), hoof='#5a4438'); neck(b, (-.6, 1.02), .2, .14, bend=.05); noggin(b, .2, drop=.55, muz=.85, mw=.46, mh=.42, tip=.92, mcol='#c08a60', er=.23, eye=(.84, .45, .3), iris='#4a2a18', wide=.86, nose=None)
    ear(b, (.42, -.3, .85), (.25, -.05, 1), .55, .22, '#e8c0a0', 'leaf'); patch(b, '#f6ead6', b.at(0, 1.2, .3), (.045, .2, .16), one=True); mc = '#f0d8a0'
    for i in range(7): t = i / 6; p = A(0, -.56 + t * .36, 1.2 - t * .32); lock(b, 'head' if i < 2 else 'neck2' if i < 4 else 'neck1', p + A(.0, 0, .0), (.75, .25 + .1 * t, -.55), .2, .07, mc, curl=.35, k=.35)
    [lock(b, 'head', b.at(x, .1, .92), (x * 1.2, -.9, .1), .16, .055, mc, curl=.45) for x in (-.12, .16)]; [lock(b, 'neck1', (0, -.36 + i * .07, .98 - i * .06), (-.35, .5, .4), .12, .07, mc, curl=.2) for i in range(3)]
    tail(b, [(0, .44, .72), (0, .57, .7), (0, .66, .52), (0, .7, .32), (0, .74, .22)], [.05, .085, .11, .09, .02], mc, n=4); finish(b); b.ball('head', b.hit(b.at(.25, 1.1, -.28), b.dr(.4, 1, .25))[0], (.017, .014, .02), '#5a3626', 'skin', 14, both=True); return b
@beast
def cow():
    b = plump('cow', '#f8f2ea', L=1.1, D=.62, W=.31, leg=.24, lr=.09, rump=1.02, hoof='#4a3c38'); neck(b, (-.66, .92), .24, .19); noggin(b, .24, drop=.45, muz=.6, mw=.62, mh=.5, tip=1.02, mcol='#f2b8a8', er=.21, eye=(.76, .58, .32), iris='#4a2a1c', wide=.98, nose=None, lidup=.55)
    ear(b, (.9, -.15, .4), (1.4, -.1, .1), .7, .32, '#f2b8a8', 'leaf', face=(0, 1, .3), col='#4a3630'); spots(b, '#4a3630', 2.6, .42, 11, lambda P, N: (P[:, 2] > .2) * 1.); patch(b, '#4a3630', b.at(.75, .4, .4), (.14, .16, .2)); tail(b, [(0, .5, .78), (0, .62, .66), (0, .65, .44), (0, .67, .32)], [.035, .028, .03, .06], n=3); tint(b, '#4a3630', lambda P, N: ss(.44, .42, P[:, 2]) * (P[:, 1] > .59)); b.ell('hips', (0, .2, .25), (.15, .15, .09), k=.06, col='#f2b8a8')
    finish(b); b.ball('head', b.hit(b.at(.3, .9, -.28), b.dr(.3, 1, .25))[0], (.024, .018, .02), '#9a5a54', 'skin', 14, both=True); o = b.hit(b.at(0, 0, 0), b.dr(.55, -.1, .9))[0]; horn(b, [o - A(.02, 0, .02), o + A(.08, 0, .04), o + A(.12, -.01, .13)], [.045, .038, .012], '#e8d8b8', '#6a5a4c'); b.meta.update(gait='heavy'); return b
@beast
def pig():
    b = plump('pig', '#f0a8a4', L=.78, D=.46, W=.235, leg=.1, lr=.065, rump=1.02, hoof='#a8625e', mat='skin'); neck(b, (-.4, .46), .2, .18); noggin(b, .2, drop=.12, muz=.42, mw=.46, mh=.4, tip=.95, er=.2, eye=(.58, .78, .32), iris='#4a86b0', nose=None, cheek=1.2)
    ear(b, (.6, .05, .82), (.7, .55, .8), .75, .4, '#e07e80', 'point', face=(.1, 1, -.6), flop=.25); finish(b); F = b.F; c = b.hit(b.at(0, .6, -.28), F)[0]; b.ball('head', c, (.092, .03, .076), '#e88684', 'skin', 16, rot=(.12, 0, 0)); b.ball('head', c + F * .026 + A(.032, 0, 0), (.013, .008, .021), '#a04a4c', 'skin', 14, both=True)
    t = np.linspace(0, 1, 14); tp = [(math.sin(q * 11) * .035 * min(1, q * 3), .38 + q * .11, .42 + .035 * math.cos(q * 11) * min(1, q * 3)) for q in t]; b.bone('tail1', 'hips', (0, .37, .42)); b.tube('tail1', tp, [.02, .018, .009], '#e88f8c', n=30, seg=10, mat='skin'); return b
@beast
def capybara():
    b = plump('capybara', '#a8764a', L=.82, D=.46, W=.23, leg=.09, lr=.06, rump=1.06, chest=.98, sock=('#6e4a34', .09)); neck(b, (-.42, .5), .19, .17); noggin(b, .19, drop=.12, muz=.75, mw=.68, mh=.62, tip=1.02, mz=-.2, mcol='#8e603c', er=.16, eye=(.75, .45, .62), iris='#3a2214', cheek=.9, wide=.95, nw=.5, nh=.3, smile=.45, sz=-.35, lidup=.35)
    ear(b, (.7, -.35, .75), (.6, -.2, 1), .3, .24, '#c89a78', 'round'); return finish(b)
