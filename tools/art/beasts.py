"""Models the river's animals out of blended lumps and writes them as small meshes.

    python tools/art/beasts.py            -> public/mesh/{heron,heronhead,bear,bearhead,beararm,otter,dragon}.bin
File: uint32 verts, uint32 indices, float32 xyz*v, int8 normal+pad*v, uint8 rgb+gloss*v, uint16 index*i. +x is forward, y up.
"""
import sys, pathlib
import numpy as np
OUT = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'mesh'
V = lambda *a: np.array(a, np.float32)

class Lump:
    def __init__(s, kind, col, k, gloss, **a): s.kind, s.col, s.k, s.gloss, s.a = kind, V(*col), k, gloss, a
    def d(s, p):
        a = s.a
        if s.kind == 'cap':
            ab = a['b'] - a['a']; t = np.clip(((p - a['a']) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - (a['a'] + t[..., None] * ab), axis=-1) - (a['ra'] + (a['rb'] - a['ra']) * t)
        q = p - a['c']
        if a['rot'] is not None: q = q @ a['rot']
        k0 = np.linalg.norm(q / a['r'], axis=-1); k1 = np.linalg.norm(q / (a['r'] * a['r']), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def cap(a, b, ra, rb, col, k=.06, gloss=.1): return Lump('cap', col, k, gloss, a=V(*a), b=V(*b), ra=ra, rb=rb)
def egg(c, r, col, k=.06, gloss=.1, tilt=0., yaw=0.):
    rot = None
    if tilt or yaw:
        ct, st, cy, sy = np.cos(tilt), np.sin(tilt), np.cos(yaw), np.sin(yaw); rot = (np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[ct, -st, 0], [st, ct, 0], [0, 0, 1]])).astype(np.float32)
    return Lump('egg', col, k, gloss, c=V(*c), r=V(*r), rot=rot)
def both(f): return [f(1), f(-1)]
def field(l, p):
    d = None
    for q in l:
        e = q.d(p)
        if d is None: d = e
        else: h = np.clip(.5 + .5 * (d - e) / q.k, 0, 1); d = d * (1 - h) + e * h - q.k * h * (1 - h)
    return d
def paint(l, p):
    w = 0; c = 0
    for q in l: k = np.exp(-np.maximum(q.d(p), -.02) * (2.2 / max(q.k, .01)))[..., None] + 1e-9; w = w + k; c = c + k * np.append(q.col, q.gloss)
    return c / w
def mesh(l, lo, hi, step):
    lo, hi = V(*lo), V(*hi); n = np.ceil((hi - lo) / step).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]
    D = np.empty(n, np.float32)
    for i, x in enumerate(ax[0]): g = np.stack(np.meshgrid([x], ax[1], ax[2], indexing='ij'), -1).astype(np.float32); D[i] = field(l, g)[0]
    S = D < 0; c = S[:-1, :-1, :-1].astype(np.int8); tot = sum(S[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k].astype(np.int8) for i in (0, 1) for j in (0, 1) for k in (0, 1)); act = (tot > 0) & (tot < 8); idx = -np.ones(act.shape, np.int64); cells = np.argwhere(act); idx[act] = np.arange(len(cells))
    acc = np.zeros((len(cells), 3)); cnt = np.zeros(len(cells)); corner = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for a in corner:
        for ax_ in range(3):
            if a[ax_]: continue
            b = list(a); b[ax_] = 1; A = cells + a; B = cells + b; da = D[tuple(A.T)]; db = D[tuple(B.T)]; m = (da < 0) != (db < 0); t = np.where(m, da / np.where(m, da - db, 1), 0); acc[m] += (A + (B - A) * t[:, None])[m]; cnt[m] += 1
    P = (lo + acc / cnt[:, None] * step).astype(np.float32); quads = []
    for ax_ in range(3):
        o = [i for i in range(3) if i != ax_]; sl = [slice(None)] * 3; s0 = [slice(1, n[i] - 1) for i in range(3)]; s1 = list(s0); s0[ax_] = slice(0, n[ax_] - 1); s1[ax_] = slice(1, n[ax_]); a = S[tuple(s0)]; b = S[tuple(s1)]
        for flip in (0, 1):
            e = np.argwhere(a & ~b if not flip else ~a & b)
            if not len(e): continue
            e = e + [0 if i == ax_ else 1 for i in range(3)]; u, v = np.zeros(3, int), np.zeros(3, int); u[o[0]] = 1; v[o[1]] = 1
            q = [idx[tuple((e - s).T)] for s in (np.zeros(3, int), u, u + v, v)]; q = q if (flip ^ (ax_ == 1)) else q[::-1]; quads += [np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)]
    I = np.concatenate(quads); h = step * .5; N = np.stack([field(l, P + np.eye(3, dtype=np.float32)[i] * h) - field(l, P - np.eye(3, dtype=np.float32)[i] * h) for i in range(3)], 1); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    t = P[I]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); bad = (fn * N[I[:, 0]]).sum(1) < 0; I[bad] = I[bad][:, ::-1]; return P, N, paint(l, P), I
def save(name, m):
    P, N, C, I = m; assert len(P) < 65536, (name, len(P)); n8 = np.zeros((len(P), 4), np.int8); n8[:, :3] = np.round(N * 127); c8 = np.clip(np.round(np.sqrt(np.clip(C, 0, 1)) * 255), 0, 255).astype(np.uint8)
    OUT.mkdir(parents=True, exist_ok=True); (OUT / f'{name}.bin').write_bytes(np.array([len(P), I.size], np.uint32).tobytes() + P.astype(np.float32).tobytes() + n8.tobytes() + c8.tobytes() + I.astype(np.uint16).tobytes()); print(name, len(P), 'verts', I.size // 3, 'tris')

WH, GR, SL, BK, OR = (.42, .43, .43), (.17, .20, .235), (.07, .09, .115), (.012, .013, .016), (.80, .36, .05)
def heron():
    b = [egg((0, 0, 0), (.46, .22, .23), GR, .1, tilt=.32), egg((.26, .1, 0), (.2, .2, .17), WH, .1), cap((-.3, -.12, 0), (-.72, -.28, 0), .12, .035, SL, .1)] + both(lambda s: egg((-.1, .03, s * .16), (.42, .15, .08), (.27, .32, .38), .05, tilt=.32)) + both(lambda s: cap((-.36, -.1, s * .12), (-.66, -.24, s * .07), .06, .02, BK, .05)) + both(lambda s: cap((-.05, -.18, s * .09), (-.1, -.34, s * .1), .07, .03, GR, .05))
    save('heron', mesh(b, (-.85, -.45, -.35), (.55, .4, .35), .024))
    h = [egg((0, 0, 0), (.12, .078, .064), WH, .03), cap((.08, -.004, 0), (.54, -.03, 0), .036, .006, OR, .02, .5), cap((.04, .045, 0), (-.1, .07, 0), .03, .03, BK, .02), cap((-.1, .065, 0), (-.42, .0, 0), .02, .004, BK, .03)] + both(lambda s: egg((.05, .026, s * .054), (.017, .017, .012), (.95, .75, .08), .004, 1.)) + both(lambda s: egg((.053, .027, s * .064), (.009, .009, .006), BK, .002, 1.))
    save('heronhead', mesh(h, (-.46, -.11, -.1), (.58, .13, .1), .0105))
BR, BD, TAN = (.048, .026, .015), (.022, .013, .009), (.17, .105, .058)
def bear():
    b = [egg((-.1, .1, 0), (.86, .56, .56), BR, .25), egg((.35, .34, 0), (.5, .42, .5), BR, .25), egg((-.72, .02, 0), (.5, .52, .54), BD, .25), egg((.62, .05, 0), (.42, .4, .4), BR, .2)] + both(lambda s: cap((-.7, -.1, s * .4), (-.62, -.72, s * .46), .26, .17, BD, .15)) + both(lambda s: egg((-.5, -.8, s * .47), (.25, .1, .16), BD, .1)) + [egg((-1.2, .2, 0), (.1, .1, .1), BD, .08)]
    save('bear', mesh(b, (-1.45, -1., -.85), (1.2, .95, .85), .062))
    h = [egg((0, 0, 0), (.36, .31, .34), BR, .12), egg((.02, .13, 0), (.28, .22, .25), BR, .12), cap((.2, -.07, 0), (.46, -.11, 0), .19, .13, TAN, .1), egg((.555, -.045, 0), (.06, .05, .075), BK, .02, .9), cap((.18, -.21, 0), (.42, -.24, 0), .1, .07, TAN, .05), egg((.36, -.185, 0), (.2, .025, .1), (.10, .015, .012), .02)] + both(lambda s: egg((-.1, .27, s * .26), (.07, .12, .1), BD, .06)) + both(lambda s: egg((-.06, .28, s * .27), (.035, .075, .06), TAN, .03)) + both(lambda s: egg((.27, .09, s * .15), (.034, .036, .03), BK, .012, 1.)) + both(lambda s: cap((-.15, -.1, s * .22), (-.2, -.25, s * .2), .16, .1, BR, .1))
    save('bearhead', mesh(h, (-.5, -.42, -.46), (.68, .48, .46), .031))
    a = [cap((0, 0, 0), (.5, -.12, 0), .24, .18, BR, .15), cap((.5, -.12, 0), (.95, .0, 0), .18, .16, BD, .1), egg((1.06, .02, 0), (.21, .13, .21), BD, .08)] + [cap((1.18, .05, z), (1.42, -.04, z * 1.25), .034, .007, (.62, .55, .42), .015, .7) for z in (-.15, -.075, 0, .075, .15)]
    save('beararm', mesh(a, (-.3, -.42, -.32), (1.5, .32, .32), .033))
OT, OL = (.10, .056, .032), (.36, .25, .16)
def otter():
    b = [cap((-.5, 0, 0), (.42, .01, 0), .135, .115, OT, .1, .5), egg((.0, -.05, 0), (.5, .1, .1), OL, .06, .3), cap((-.5, -.005, 0), (-1.12, -.02, 0), .1, .018, OT, .1, .5), egg((.6, .045, 0), (.17, .115, .125), OT, .08, .5), egg((.735, .015, 0), (.08, .062, .085), OL, .04, .4), egg((.805, .038, 0), (.026, .02, .03), BK, .008, .9)] + both(lambda s: egg((.52, .115, s * .1), (.03, .035, .026), OT, .02)) + both(lambda s: egg((.7, .085, s * .068), (.018, .018, .015), BK, .004, 1.)) + both(lambda s: cap((.25, -.07, s * .09), (.36, -.11, s * .2), .05, .035, OT, .04)) + both(lambda s: cap((-.42, -.07, s * .1), (-.56, -.1, s * .22), .06, .04, OT, .04))
    save('otter', mesh(b, (-1.2, -.22, -.32), (.9, .22, .32), .021))
AZ, GD, CR, VM, IV = (.008, .105, .115), (.40, .21, .03), (.42, .34, .21), (.40, .026, .008), (.46, .41, .31)
def dragon():
    l = [egg((-.25, .0, 0), (.62, .4, .42), AZ, .2, .25), egg((.12, .1, 0), (.42, .3, .36), AZ, .18, .25), cap((.3, .0, 0), (.95, -.05, 0), .25, .19, AZ, .16, .25), egg((1.06, .04, 0), (.17, .15, .23), GD, .08, .8), cap((.1, -.27, 0), (.86, -.33, 0), .2, .12, CR, .1, .4), egg((.62, -.18, 0), (.46, .05, .16), (.30, .015, .012), .03)]
    l += both(lambda s: egg((1.16, .13, s * .11), (.06, .05, .05), GD, .03, .8)) + both(lambda s: egg((1.2, .12, s * .115), (.03, .03, .026), BK, .015)) + both(lambda s: cap((.1, .32, s * .2), (.52, .24, s * .23), .09, .05, GD, .05, .8)) + both(lambda s: egg((.32, .15, s * .27), (.1, .085, .07), IV, .02, 1.)) + both(lambda s: egg((.36, .165, s * .322), (.045, .05, .03), BK, .006, 1.))
    l += both(lambda s: cap((-.12, .32, s * .17), (-.5, .72, s * .32), .075, .055, IV, .05, .5)) + both(lambda s: cap((-.5, .72, s * .32), (-1.05, .9, s * .4), .055, .018, IV, .03, .5)) + both(lambda s: cap((-.46, .68, s * .31), (-.42, 1.02, s * .5), .045, .014, IV, .03, .5)) + both(lambda s: cap((-.74, .8, s * .355), (-.82, 1.06, s * .52), .036, .012, IV, .03, .5))
    l += both(lambda s: cap((-.2, .12, s * .36), (-.5, .2, s * .66), .1, .02, AZ, .06, .6)) + both(lambda s: cap((.86, -.1, s * .15), (.9, -.24, s * .165), .035, .006, IV, .01, .8)) + both(lambda s: cap((.62, -.1, s * .17), (.65, -.2, s * .18), .026, .006, IV, .01, .8))
    for i, (y, z, L) in enumerate([(.34, 0, .75), (.3, .16, .8), (.3, -.16, .8), (.12, .34, .85), (.12, -.34, .85), (-.1, .38, .8), (-.1, -.38, .8), (-.28, .26, .7), (-.28, -.26, .7)]): l.append(cap((-.38, y, z), (-.55 - L, y * 1.45 + .02, z * 1.75), .15, .012, VM, .07, .25))
    l.append(cap((.16, -.38, 0), (-.1, -.6, 0), .09, .012, VM, .05))
    save('dragon', mesh(l, (-1.5, -.7, -.8), (1.32, 1.2, .8), .036))
CA, CB, CP = (.045, .048, .030), (.115, .105, .062), (.42, .36, .25)
def cat():
    b = [egg((.42, 0, 0), (.36, .15, .29), CA, .12, .7), egg((.66, -.02, 0), (.16, .085, .24), CB, .08, .7), cap((.2, .01, 0), (-.95, .03, 0), .2, .05, CA, .14, .7), egg((.1, -.1, 0), (.6, .09, .16), CP, .08, .4), egg((-.55, -.05, 0), (.5, .1, .02), CB, .04, .5), egg((-1.12, .03, 0), (.24, .15, .022), CB, .05, .5), egg((-.02, .23, 0), (.12, .1, .02), CB, .03, .5)] + both(lambda s: egg((.3, -.05, s * .36), (.17, .025, .15), CB, .05, .5, 0., s * .5)) + both(lambda s: egg((.6, .1, s * .15), (.028, .024, .024), (.7, .6, .2), .008, 1.))
    save('cat', mesh(b, (-1.45, -.3, -.6), (.95, .4, .6), .027))
if __name__ == '__main__':
    for n in (sys.argv[1:] or ['heron', 'bear', 'otter', 'cat', 'dragon']): globals()[n]()
