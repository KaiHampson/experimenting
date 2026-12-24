from anatomy import *
C = {}
def beast(f): C[f.__name__.rstrip('_')] = f; return f
near = lambda P, c, r: np.exp(-(np.linalg.norm(P - A(*c), axis=1) / r) ** 4)
@beast
def fox():
    b = quad('fox', '#c9551d', '#f3e6d6', H=.5, L=.5, depth=.215, width=.092, tuck=.5, bone=.92, meat=.92, neck=(.2, .72, .088, .068), legcol='#33201c', k=.04)
    at = skull(b, R=.09, muz=.12, mw=.03, mh=.034, drop=.32, stop=.3, er=.0215, eye=(.6, .24, .62), iris='#d8902a', cheek=1.12, munder='#f6ecdf', slit=1, look=(.72, -.7, .08))
    ear(b, at, .09, .05, -.02, .055, .42, .15, .088, '#8c3413', '#ead6c4', lean=.05, tip='#241513'); 
    tail(b, [(0, .32, .455), (0, .48, .4), (0, .72, .33), (0, .95, .33), (0, 1.1, .4)], [.026, .062, .1, .085, .012], None, n=4, k=.02)
    b.paint(lambda P, N, C: mix(C, hx('#f8efe4'), ss(.84, .95, P[:, 1] + .03 * noise3(P, 30)) * (P[:, 2] > .3))); b.paint(lambda P, N, C: mix(C, hx('#2b1a18'), ss(.27, .15, P[:, 2] + .03 * noise3(P, 18)) * (P[:, 1] < .5))); b.paint(lambda P, N, C: mix(C, hx('#8f3512'), .55 * ss(.82, 1, N[:, 2]) * (np.abs(P[:, 0]) < .06) * (P[:, 1] > -.4) * (P[:, 1] < .4)))
    b.skin(3000, 150); fluff(b, 'chest', [((0, -.36, .38), .09)], 16, '#f6ecdf', '#ffffff', .085, .04, (0, -.2, -1)); fluff(b, 'head', [(at(.065, .01, -.045), .035)], 7, '#f3e6d6', '#ffffff', .075, .034, (.9, .8, -.45), both=True); return b
@beast
def deer():
    b = quad('deer', '#a8693a', '#efe0c8', H=.98, L=.74, depth=.36, width=.145, tuck=.42, bone=.62, meat=.86, foot='hoof', neck=(.5, 1.02, .115, .072), legcol='#8a5530', k=.05, Hs=.96)
    at = skull(b, R=.096, muz=.185, mw=.036, mh=.044, drop=.55, stop=.18, er=.028, eye=(.78, .3, .5), iris='#4a2d1c', cheek=.9, wide=.8, look=(1, -.28, .05), munder='#e8d8c0')
    ear(b, at, .096, .064, -.05, .04, 1.35, .2, .1, '#94592f', '#f0dcc8', lean=.25, face=(.45, -1, -.15), shape='leaf')
    tail(b, [(0, .5, .92), (0, .57, .86), (0, .6, .76)], [.035, .045, .012], '#a8693a', under='#ffffff', n=2)
    spots = lambda P: ss(.36, .22, cells(P, 11, 2)[0])
    b.paint(lambda P, N, C: mix(C, hx('#f6e8d2'), .9 * spots(P) * ss(-.1, .35, N[:, 2]) * ss(-.38, -.25, P[:, 1]) * ss(.62, .72, P[:, 2]))); b.paint(lambda P, N, C: mix(C, hx('#6e3f20'), .5 * ss(.8, 1, N[:, 2]) * (np.abs(P[:, 0]) < .05) * (P[:, 1] > -.45))); b.paint(lambda P, N, C: mix(C, hx('#fff7ec'), near(P, (0, .55, .82), .085)))
    b.skin(3000, 165); bone_ = '#6b4a30'
    for s in (1,):
        o = at(.036, -.03, .075); P_ = [o, o + A(.05, .06, .13), o + A(.16, .11, .27), o + A(.2, .03, .42), o + A(.16, -.07, .55)]; b.tube('head', P_, [.019, .016, .013, .01, .004], bone_, '#a58560', n=16, both=True); c = curve(P_, 16); J = [(3, (.03, -.13, .1)), (7, (.12, .02, .12)), (10, (.12, -.05, .1)), (12, (-.03, .1, .11))]
        for i, d in J: b.tube('head', [c[i], c[i] + A(*d) * .5 + A(0, 0, .0), c[i] + A(*d) + A(0, 0, .03)], [.011, .008, .003], bone_, '#a58560', n=6, seg=6, both=True)
    return b
@beast
def wolf():
    b = quad('wolf', '#5f6268', '#c9c3b8', H=.78, L=.76, depth=.35, width=.142, tuck=.42, bone=.86, meat=1.0, neck=(.27, .5, .15, .115), legcol='#8d8a84', k=.05, Hs=.8)
    at = skull(b, R=.125, muz=.17, mw=.046, mh=.052, drop=.3, stop=.28, er=.026, eye=(.55, .26, .66), iris='#e8b63a', cheek=1.08, munder='#d8d2c6', slit=0, look=(.66, -.78, .1), brow=1.25)
    ear(b, at, .125, .075, -.03, .075, .34, .155, .11, '#3f4147', '#b8aca0', lean=.05, tip='#2b2c30')
    tail(b, [(0, .5, .7), (0, .64, .6), (0, .78, .44), (0, .84, .3)], [.045, .075, .085, .012], None, n=3)
    b.paint(lambda P, N, C: mix(C, hx('#26282d'), .85 * ss(.35, .95, N[:, 2] + .35 * fbm(P, 6)) * (P[:, 1] > -.62) * ss(.45, .6, P[:, 2]))); b.paint(lambda P, N, C: mix(C, hx('#26272b'), ss(.76, .84, P[:, 1]) * (P[:, 2] < .5)))
    b.skin(3000, 165); fluff(b, 'chest', [((0, -.5, .55), .16), ((.1, -.42, .66), .14)], 14, None, None, .13, .055, (0, .5, -1), both=True); fluff(b, 'neck1', [((0, -.42, .86), .16)], 14, '#3a3c42', '#6a6c72', .15, .055, (0, 1, .1), both=True); fluff(b, 'head', [(at(.1, -.0, -.06), .05)], 9, None, None, .1, .045, (.8, 1, -.5), both=True)
    return b
