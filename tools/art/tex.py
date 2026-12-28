"""Paints every surface texture of the game from numbers: river stones, moss, rock, and clumps of leaves and blossom.  python tools/art/tex.py [name...]"""
import sys, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
OUT = Path(__file__).resolve().parents[2] / 'public/tex'
want = set(sys.argv[1:])

def noise(n, cells, seed, oct=5, gain=.5):
    """Tileable smooth noise in 0..1."""
    r = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); amp = 1; tot = 0
    for o in range(oct):
        c = cells * 2 ** o
        if c > n: break
        g = r.random((c, c), np.float32); p = np.arange(n) / n * c; i = p.astype(int); f = p - i; f = f * f * (3 - 2 * f); a, b = i % c, (i + 1) % c
        x0 = g[a][:, a] * (1 - f)[None] + g[a][:, b] * f[None]; x1 = g[b][:, a] * (1 - f)[None] + g[b][:, b] * f[None]
        out += amp * (x0 * (1 - f)[:, None] + x1 * f[:, None]); tot += amp; amp *= gain
    return out / tot
def cells(n, count, seed, warp=None, stretch=1.):
    """Nearest and second-nearest cell on a torus: ids and distances in units of the mean spacing."""
    r = np.random.default_rng(seed); k = int(np.sqrt(count)); gx, gy = np.meshgrid(np.arange(k), np.arange(k)); p = (np.stack([gx, gy], -1).reshape(-1, 2) + r.random((k * k, 2)) * .92) / k
    q = np.concatenate([p + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]); y, x = np.mgrid[0:n, 0:n] / n; g = np.stack([x, y], -1)
    if warp is not None: g = g + warp
    d, i = cKDTree(q).query(g.reshape(-1, 2), k=2, workers=1); return i[:, 0].reshape(n, n) % (k * k), d[:, 0].reshape(n, n) * k, d[:, 1].reshape(n, n) * k, k * k
def save(name, rgb, a=None, q=88):
    im = (np.clip(rgb, 0, 1) * 255 + .5).astype(np.uint8)
    if a is not None: im = np.dstack([im, (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)])
    Image.fromarray(im).save(OUT / f'{name}.webp', quality=q, method=6, exact=True); print(name, im.shape, (OUT / f'{name}.webp').stat().st_size // 1024, 'KB')
def normal(h, k):
    """Height to a packed normal: xy in rg, height in b."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = np.sqrt(dx * dx + dy * dy + 1); return np.dstack([-dx / l * .5 + .5, dy / l * .5 + .5, h])
def lerp(a, b, t): return a + (b - a) * t
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def stones():
    n = 1024; r = np.random.default_rng(3); H = np.zeros((n, n), np.float32); C = np.ones((n, n, 3), np.float32) * (.13, .115, .09)
    fine = noise(n, 64, 9, 4); mid_ = noise(n, 8, 10, 5); pal = np.array([(.42, .40, .36), (.30, .31, .31), (.52, .47, .38), (.36, .27, .20), (.23, .26, .27), (.58, .55, .50), (.44, .33, .24), (.27, .30, .25), (.66, .62, .55)], np.float32)
    C *= (.7 + .6 * fine[..., None]); H += fine * .06
    for count, base, top, seed in ((2500, .02, .30, 21), (800, .16, .55, 22), (196, .34, 1., 23)):
        w = np.dstack([noise(n, 10, seed + 50, 3) - .5, noise(n, 10, seed + 60, 3) - .5]) * .035; i, d1, d2, k = cells(n, count, seed, w); keep = r.random(k) < (1. if count > 2000 else .74 if count > 500 else .42); size = r.uniform(.62, 1., k); m = (d2 - d1) / (.34) ; edge = np.minimum(m, (size[i] * .62 - d1) / .2 + .15)
        dome = np.sqrt(np.clip(1 - (1 - np.clip(edge, 0, 1)) ** 2, 0, 1)) * keep[i]; col = pal[r.integers(0, len(pal), k)] * r.uniform(.72, 1.18, (k, 1)); ang = r.uniform(0, 3.14, k)
        y, x = np.mgrid[0:n, 0:n] / n; band = np.sin((x * np.cos(ang[i]) + y * np.sin(ang[i])) * 260 * r.uniform(.5, 1.4, k)[i] + mid_ * 14) * .5 + .5; vein = r.random(k)[i] < .3
        c = col[i] * (.8 + .34 * fine[..., None] + .16 * (band * vein)[..., None] + .22 * (mid_[..., None] - .5)); h = base + dome * (top - base) * size[i] + fine * .02; on = (dome > .02) & (h > H); a = smooth(.0, .22, dome)[..., None] * on[..., None]; C = lerp(C, c, a); H = np.where(on, h, H)
    ao = np.clip((H - gaussian_filter(H, 9, mode='wrap')) * 1.7 + .82, .28, 1.12); C = C * ao[..., None]
    # The light on every stone is painted in, so the river bed costs one picture instead of two: colour with its relief, and height in alpha.
    N = normal(gaussian_filter(H, .8, mode='wrap'), 26); nx, nz = (N[..., 0] - .5) * 1.7, -(N[..., 1] - .5) * 1.7; sun = np.array((-.4, .85, .2)); sun = sun / np.linalg.norm(sun)
    lit = np.clip((nx * sun[0] + sun[1] + nz * sun[2]) / np.sqrt(nx * nx + nz * nz + 1) / sun[1], .3, 1.6); save('stones', (np.clip(C, 0, 1) ** 2.2 * lit[..., None]) ** (1 / 2.2), .35 + .65 * np.clip(H, 0, 1))

def ground():
    n = 512; blades = np.zeros((n, n), np.float32); r = np.random.default_rng(5); im = Image.new('L', (n * 2, n * 2), 0); d = ImageDraw.Draw(im)
    for _ in range(26000):
        x, y = r.random(2) * n * 2; a = r.normal(-1.4, .75); l = r.uniform(10, 26); v = int(r.uniform(60, 255)); e = (x + np.cos(a) * l, y + np.sin(a) * l)
        for ox in (-n * 2, 0, n * 2):
            for oy in (-n * 2, 0, n * 2):
                if -30 < x + ox < n * 2 + 30 and -30 < y + oy < n * 2 + 30: d.line((x + ox, y + oy, e[0] + ox, e[1] + oy), fill=v, width=2)
    blades = np.asarray(im.resize((n, n), Image.LANCZOS), np.float32) / 255; big = noise(n, 5, 6, 5); tone = noise(n, 24, 7, 3)
    grass = lerp(np.array([.09, .16, .035]), np.array([.40, .47, .13]), (blades * .75 + big * .35 - .08)[..., None]) * (.75 + .5 * tone[..., None]); save('grass', grass)
    i, d1, d2, k = cells(n, 3600, 8, np.dstack([big, tone]) * .02); puff = np.sqrt(np.clip(1 - (d1 / .72) ** 2, 0, 1)); moss = lerp(np.array([.05, .085, .02]), np.array([.36, .42, .09]), (puff * (.55 + .6 * r.random(k)[i]) * (.6 + .7 * big))[..., None]); save('moss', moss)

def rock():
    n = 512; a = noise(n, 4, 31, 7, .55); w = np.dstack([a, noise(n, 4, 32, 5)]) * .16; i, d1, d2, k = cells(n, 64, 33, w); j, e1, e2, m = cells(n, 400, 34, w * .6); r = np.random.default_rng(35)
    crack = np.clip((d2 - d1) * 5, 0, 1); chip = np.clip((e2 - e1) * 3.5, 0, 1); h = a * .62 + r.random(k)[i] * .2 + r.random(m)[j] * .08; h = h * (.72 + .28 * crack) * (.88 + .12 * chip)
    c = lerp(np.array([.15, .15, .145]), np.array([.52, .49, .43]), np.clip(h * 1.25 - .12, 0, 1)[..., None]) * (.85 + .3 * noise(n, 60, 36, 3)[..., None]); lich = smooth(.62, .74, noise(n, 9, 37, 5))[..., None]; c = lerp(c, np.array([.50, .52, .40]), lich * .35); save('rock', c); save('rock_n', normal(gaussian_filter(h, .7, mode='wrap'), 13), q=90)

def leaf(draw, x, y, s, a, kind, col):
    P = {'round': [(-.5, 0), (-.25, .32), (.1, .38), (.5, 0), (.1, -.38), (-.25, -.32)], 'petal': [(-.1, 0), (.12, .3), (.42, .22), (.36, 0), (.42, -.22), (.12, -.3)], 'needle': [(-.5, .03), (.6, .02), (.6, -.02), (-.5, -.03)], 'willow': [(-.6, 0), (-.1, .12), (.7, 0), (-.1, -.12)]}
    if kind == 'maple':
        p = []
        for i in range(7): b = (i - 3) * .62; l = (.62, .85, 1, 1.08, 1, .85, .62)[i] * .62; p += [(np.cos(b) * l, np.sin(b) * l)]; p += [(np.cos(b + .31) * .2, np.sin(b + .31) * .2)] if i < 6 else []
        p.append((-.18, 0))
    elif kind == 'blossom':
        for i in range(5): leaf(draw, x + np.cos(a + i * 1.2566) * s * .3, y + np.sin(a + i * 1.2566) * s * .3, s * .72, a + i * 1.2566, 'petal', col)
        draw.ellipse((x - s * .1, y - s * .1, x + s * .1, y + s * .1), fill=(200, 90, 100, 255)); return
    else: p = P[kind]
    c, sn = np.cos(a), np.sin(a); draw.polygon([(x + (u * c - v * sn) * s, y + (u * sn + v * c) * s) for u, v in p], fill=col)
def clumps():
    """Four clumps of foliage, 2x2 in one sheet: cherry blossom, broad leaf, red maple, pine."""
    S = 1024; sheet = Image.new('RGBA', (S * 2, S * 2)); r = np.random.default_rng(41)
    for q, (kind, n, size, tones) in enumerate((('blossom', 330, 74, [(252, 214, 222), (255, 236, 238), (244, 180, 198), (255, 245, 244)]), ('round', 620, 74, [(74, 108, 34), (104, 138, 48), (52, 84, 30), (140, 164, 62)]), ('maple', 420, 104, [(196, 44, 18), (222, 82, 22), (160, 24, 16), (238, 128, 34)]), ('needle', 1500, 120, [(38, 74, 42), (62, 100, 50), (28, 56, 36), (92, 124, 62)]))):
        im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
        for i in range(n):
            k = i / n; rad = S * .42 * np.sqrt(r.random()) * (1 - .12 * k); a = r.random() * 6.283; x, y = S / 2 + np.cos(a) * rad, S / 2 + np.sin(a) * rad; t = np.array(tones[r.integers(0, 4)], float) * (.42 + .62 * k ** .8) * r.uniform(.88, 1.1); leaf(d, x, y, size * r.uniform(.7, 1.15), a + r.normal(0, .9) if kind != 'needle' else a + r.normal(0, .35), kind, tuple(int(v) for v in np.clip(t, 0, 255)) + (255,))
        sheet.paste(im, ((q % 2) * S, (q // 2) * S))
    sheet = sheet.resize((1024, 1024), Image.LANCZOS); a = np.asarray(sheet, np.float32) / 255; al = a[..., 3]; rgb = a[..., :3]; b = np.dstack([gaussian_filter(rgb[..., c] * al, 6) for c in range(3)]) / np.maximum(gaussian_filter(al, 6), 1e-3)[..., None]; rgb = lerp(b, rgb, np.clip(al * 1.0, 0, 1)[..., None]); save('leaves', rgb, al, 86)

def lut():
    """Four different smooth noises in one tile, for every shader that needs one."""
    n = 256; save('noise', np.dstack([noise(n, 4, 71, 6), noise(n, 8, 72, 5), noise(n, 16, 73, 4)]), noise(n, 32, 74, 3), 100)
for f in (stones, ground, rock, clumps, lut):
    if not want or f.__name__ in want: f()
