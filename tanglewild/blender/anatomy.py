"""Bodies that many creatures share: how a four-legged animal is put together, from hoof to skull."""
from sculpt import *
def quad(name, col, under, H=.62, L=.62, depth=.3, width=.13, tuck=.35, rump=1., bone=1., meat=1., foot='paw', neck=(.3, .85, .095, .07), head=None, hind=None, chest=1., k=.05, mat='fur', legcol=None, sock=None, Hs=None, plant=0, hump=0, sag=0, footcol=None, stance=.8, toes=1):
    """H hip height, L hip to shoulder, neck = (length, angle up, radius low, radius high)"""
    b = Beast(name, col, under, mat, k); Hs = Hs or H; hy, sy = L * .5, -L * .5; w, D = width, depth; X = w * stance; q = H; B_ = bone * H * .1; Mt = meat
    # skeleton
    b.bone('hips', 'root', (0, hy, H * .97)).bone('spine', 'hips', (0, hy - L * .34, H * .98 - D * .3)).bone('chest', 'spine', (0, sy + L * .3, Hs * .98 - D * .3))
    hp = plant; hip, sti, hok, fet = A(X * .95, hy + .02 * q, .9 * q), A(X * 1.12, hy - (.13 - .06 * hp) * q, (.55 - .03 * hp) * q), A(X * .98, hy + (.13 - .06 * hp) * q, (.29 - .13 * hp) * q), A(X * 1., hy + (.055 - .02 * hp) * q, .075 * q)
    p = Hs; sh, elb, wri, ff = A(X * .85, sy - .07 * p, .74 * p), A(X * .98, sy + .055 * p, .54 * p), A(X * .94, sy + .0 * p, (.28 - .1 * hp) * p), A(X * .95, sy + .005 * p, .07 * p)
    b.bone('HL1L', 'hips', hip, 1).bone('HL2L', 'HL1L', sti, 1).bone('HL3L', 'HL2L', hok, 1).bone('HL4L', 'HL3L', fet, 1); b.bone('FL0L', 'chest', (X * .55, sy + .06 * p, .92 * p), 1).bone('FL1L', 'FL0L', sh, 1).bone('FL2L', 'FL1L', elb, 1).bone('FL3L', 'FL2L', wri, 1).bone('FL4L', 'FL3L', ff, 1)
    # trunk: rump, loin, ribs, breast as one flowing form
    T = lambda y, top, wd, h: ((0, y, top - h), (wd, h)); r = rump
    st = [T(hy + .17 * L, H * .97 - .03 * D, w * .4 * r, D * .2), T(hy + .04 * L, H * 1.0, w * .86 * r, D * .39), T(hy - .26 * L, H * .985 - sag * .5, w * (.86 - .22 * tuck), D * (.42 - .13 * tuck)), T(0, H * .5 + Hs * .485 - sag, w * .96, D * (.48 - .07 * tuck)), T(sy + .22 * L, Hs * .985 - sag * .4 + hump * .7, w * 1.02 * chest, D * .515 + hump * .3), T(sy, Hs * 1.0 + hump, w * .9 * chest, D * .5 + hump * .3), T(sy - .15 * L, Hs * .93 + hump * .4, w * .62 * chest, D * .36)]
    b.limb(['hips', 'hips', 'spine', 'spine', 'chest', 'chest', 'chest'], [s[0] for s in st], [s[1] for s in st], n=25, k=.02)
    leg = dict(both=True); lc = legcol; m = Mt
    # hindquarters
    b.ell('HL1L', hip + A(-.0 * X, -.01 * q, -.15 * q), (w * .47 * m, .13 * q * m, .17 * q * m), (.25, 0, 0), k=.08, **leg); b.limb('HL1L', [hip + A(0, -.01 * q, -.06 * q), hip * .4 + sti * .6 + A(w * .06, .035 * q, 0), sti], [(w * .4 * m, .12 * q * m), (.1 * q * m, .125 * q * m), B_ * .78], k=.05, **leg)
    b.limb('HL2L', [sti, sti * .55 + hok * .45 + A(0, .03 * q, 0), hok], [B_ * .8, (B_ * .62 * m, B_ * .86 * m), (B_ * .33, B_ * .44)], k=.03, **leg); b.ell('HL3L', hok + A(0, .012 * q, .008 * q), (B_ * .33, B_ * .42, B_ * .5), k=.02, col=lc, **leg)
    # forequarters
    b.ell('FL0L', (X * .72, sy + .03 * p, .76 * p + hump * .3), (w * .36 * m, .1 * p * m, .2 * p * m), (-.32, 0, 0), k=.08, **leg); b.limb('FL1L', [sh, elb], [(w * .38 * m, .095 * p * m), B_ * .9 * m], k=.06, **leg); b.limb('FL2L', [elb, elb * .6 + wri * .4 + A(0, -.008 * p, 0), wri], [(B_ * .8, B_ * .95 * m), (B_ * .6 * m, B_ * .68 * m), (B_ * .42, B_ * .42)], k=.03, **leg)
    for ch, a, f, top in (('HL', hok, fet, .4), ('FL', wri, ff, .4)):
        b.limb(ch + '3L', [a, a * .5 + f * .5, f], [B_ * top, B_ * (.31 if foot == 'hoof' else .4), B_ * (.4 if foot == 'hoof' else .46)], k=.02, col=lc, **leg); y = -1; g = f[2]
        if foot == 'hoof':
            b.limb(ch + '4L', [f, f + A(0, -.035 * q, -g * .5)], [B_ * .4, B_ * .36], k=.02, col=lc, **leg)
            for s_ in (-1, 1): b.limb(ch + '4L', [f + A(s_ * B_ * .19, -.03 * q, -g * .42), f + A(s_ * B_ * .23, -.075 * q, -g + B_ * .16)], [(B_ * .2, B_ * .3), (B_ * .22, B_ * .34)], k=.006, col=footcol or '#2c2420', mat='bone', **leg)
        elif foot == 'paw':
            w_ = B_ * toes * 1.12; b.limb(ch + '4L', [f + A(0, .01 * q, -g * .35), f + A(0, -.06 * q, -g + w_ * .42)], [(w_ * .5, w_ * .42), (w_ * .62, w_ * .36)], k=.025, col=lc, **leg)
            for i in range(3): x = (i - 1) * w_ * .42; e = f + A(x, -.075 * q - w_ * (.42 if i == 1 else .3), -g + w_ * .22); b.ell(ch + '4L', e, (w_ * .24, w_ * .36, w_ * .25), k=.006, col=lc, **leg)
        else: # a pillar with nails
            w_ = B_; b.limb(ch + '4L', [f + A(0, 0, .02), f + A(0, -.02 * q, -g + w_ * .3)], [w_ * .56, (w_ * .72, w_ * .72)], k=.03, col=lc, **leg)
            for i in range(3): a_ = (i - 1) * .62; b.ball(ch + '4L', f + A(math.sin(a_) * w_ * .7, -.02 * q - math.cos(a_) * w_ * .7, -g + w_ * .22), (w_ * .23, w_ * .12, w_ * .25), footcol or '#d8ccb8', 'bone', 7, both=True, rot=(0, 0, a_))
    b.meta.update(k='quad', H=round(H, 3), lieY=round((min(H, Hs) - D * (1 - .1 * tuck) - .01) / H, 3), foot=foot, plant=plant, L=round(L, 3)); b.J = dict(hip=hip, sti=sti, hok=hok, fet=fet, sh=sh, elb=elb, wri=wri, ff=ff); b.sy, b.hy, b.Hs, b.D, b.wd = sy, hy, Hs, D, w
    # neck
    ln, an, r0, r1 = neck; n0 = A(0, sy - .04 * L, Hs * .9 - r0 * .5 + hump * .4); d = A(0, -math.cos(an), math.sin(an)); n2 = n0 + d * ln; n1 = n0 + d * ln * .5 + A(0, -ln * .05, -ln * .02); b.bone('neck1', 'chest', n0).bone('neck2', 'neck1', n1).bone('head', 'neck2', n2)
    b.limb(['chest', 'neck1', 'neck2', 'head'], [n0 + A(0, .12 * L, -.02), n0, n1, n2], [(r0 * .95, r0 * 1.35), (r0 * .9, r0 * 1.25), ((r0 + r1) * .46, (r0 + r1) * .56), (r1 * .92, r1)], k=.07); b.nk = n2; return b
def skull(b, R=.1, muz=.16, mw=.045, mh=.05, drop=.5, stop=.35, nose='#1c1716', cheek=1., eye=(.62, .28, .55), er=.024, iris='#c98a2a', lid=None, slit=0, jaw=1., nw=1., mcol=None, munder=None, wide=.86, ears=None, brow=1., nostril=1, look=(.9, -.5, .06), nmat='wet', lidup=.8, big=1.22):
    """a skull on the end of the neck. drop = how far the face points down. returns a function from head space (side, forward, up) to the model"""
    R, muz, mw, mh, er = R * big, muz * big, mw * big, mh * big, er * big * 1.12; b.big = big; c = b.nk + A(0, -R * .3, R * .22); cs, sn = math.cos(drop), math.sin(drop); F, U = A(0, -cs, -sn), A(0, -sn, cs); at = lambda x, f, u: c + A(x, 0, 0) + F * f + U * u; rot = (drop, 0, 0); b.R, b.hat, b.hrot = R, at, rot; b.F, b.U = F, U
    b.bone('jaw', 'head', at(0, R * .35, -R * .45)); b.ell('head', at(0, 0, 0), (R * wide, R * 1.05, R * .92), rot, k=.05); b.ell('head', at(R * .42 * cheek, R * .35, -R * .32), (R * .4 * cheek, R * .55, R * .48), rot, k=.05, both=True)
    tip = R * .7 + muz; b.limb('head', [at(0, R * .35, R * .06), at(0, R * .75 + muz * .3, -R * .1 * (1 + stop)), at(0, tip, -R * (.12 + stop * .4))], [(R * .62, R * .6), (mw * 1.15, mh * 1.1), (mw * nw, mh * .8)], k=.045, col=mcol, under=munder)
    b.limb('jaw', [at(0, R * .2, -R * .62), at(0, R * .7 + muz * .3, -R * .3 - mh * .95 * jaw), at(0, tip - muz * .12, -R * (.12 + stop * .4) - mh * .78 * jaw)], [(R * .42, R * .2), (mw * .85, mh * .42 * jaw), (mw * .62, mh * .32 * jaw)], k=.012, col=munder if munder else None)
    b.ell('head', at(R * eye[0] * .85, R * eye[2] * 1.02, R * (eye[1] + .27)), (R * .26, R * .3, R * .16 * brow), rot, k=.03, both=True)
    N = at(0, tip + mw * .55, -R * (.1 + stop * .4) + mh * .3); b.nose = N; b.meta['nose'] = [round(float(q), 3) for q in (N[0], N[2], -N[1])]
    if nose: b.ell('head', N, (mw * .62 * nw, mw * .42, mh * .42), rot, k=.012, col=nose, mat=nmat)
    if nostril: b.ell('head', N + A(mw * .34 * nw, 0, 0) + F * mw * .3, (mw * .16, mw * .22, mh * .14), rot, k=.008, sub=True, both=True)
    e = at(R * eye[0], R * eye[2], R * eye[1]); lk = unit(A(look[0], 0, 0) + F * -look[1] + U * look[2]); b.ell('head', e + lk * er * .7, er * 1.05, k=.012, sub=True, both=True); b.eye('head', e, er * 1.08, lk, iris, b.col * .55 if lid is None else lid, slit, lidup=lidup)
    return lambda x, f, u: at(x * big, f * big, u * big)
def ear(b, at, R, x, f, u, out, h, w, col, inner, lean=.1, face=(.35, -1, 0), thick=1, tip=None, shape='ear', fold=0):
    """a real ear: a curved shell with a lighter inside"""
    h, w = h * b.big * 1.08, w * b.big * 1.08; a = at(x, f, u); d = unit(A(out, lean, 1)); e = a + d * h; b.bone('earL', 'head', a, 1); fw = unit(A(*face)); kw = dict(shape=shape, nu=7, nv=3, both=True); b.card('earL', a - d * h * .08, e, w * 1.06, col, tip or col, up=fw, cup=-.62, curl=-.05 + fold, mat='fur', **kw); b.card('earL', a + fw * .004, a + d * h * .93, w * .9, inner, tip or col, up=fw, cup=-.5, curl=-.05 + fold, mat='skin', **kw); b.limb('head', [a - d * h * .16, a + d * h * .1], [w * .34, w * .24], k=.03, both=True)
def tail(b, pts, rad, col=None, tip=None, n=3, mat=None, k=.04, bone='hips', under=None):
    p = curve(pts, n + 1); names = []
    for i in range(n): b.bone('tail%d' % (i + 1), names[-1] if names else bone, p[i]); names.append('tail%d' % (i + 1))
    b.limb(['hips'] * 0 + names + [names[-1]], pts, rad, k=k, col=col, under=under, mat=mat, n=max(9, len(pts) * 5)); return names
def fluff(b, bone, spots, n, col, tip, L=.08, w=.035, dirn=(0, .6, -.6), seed=1, mat='fur', both=False, spread=.5, lift=.35, taper=1):
    """long locks of hair lying on the finished skin: solid, tapered and curved. Short coats need none; their fur is in the texture"""
    if L < .11: return
    r = random.Random(seed); pts, nor = b.G0['v'], b.G0['n']; d0 = unit(A(*dirn)); used = []
    for c, R_ in spots:
        c = A(*c); i = np.where(np.linalg.norm(pts - c, axis=1) < R_ * 1.15)[0]; k = 0
        if not len(i): continue
        for q in r.sample(list(i), len(i)):
            p, m = pts[q], nor[q]
            if any(np.linalg.norm(p - u) < w * .62 for u in used): continue
            used.append(p); k += 1; g = d0 + A(r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1)) * spread * .22; g = unit(g - m * (g @ m)); l = L * r.uniform(.85, 1.2); C0 = b.G0['c'][q]; c0 = C0 if col is None else hx(col); c1 = np.clip(C0 * 1.12, 0, 1) if tip is None else hx(tip)
            b.tube(bone, [p - g * l * .15 - m * w * .25, p + g * l * .4 + m * l * lift * .3, p + g * l + m * l * lift * .22 - A(0, 0, l * .08)], [w * .3, w * .5, w * .02], c0, c1, n=5, seg=5, mat=mat, both=both)
            if k >= n: break
