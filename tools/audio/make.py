"""Every sound in the game, made from nothing: python tools/audio/make.py [name ...]  ->  public/snd/*.m4a"""
import sys, os, subprocess, io, wave
import numpy as np
from scipy import signal as sg
SR = 44100; OUT = 'public/snd'; R = np.random.default_rng(11)
t_ = lambda d: np.arange(int(d*SR))/SR
def noise(d): return R.standard_normal(int(d*SR))
def bp(x, lo, hi, o=2): return sg.sosfilt(sg.butter(o, [lo/(SR/2), min(hi, SR*.49)/(SR/2)], 'band', output='sos'), x)
def lp(x, f, o=2): return sg.sosfilt(sg.butter(o, min(f, SR*.49)/(SR/2), 'low', output='sos'), x)
def hp(x, f, o=2): return sg.sosfilt(sg.butter(o, f/(SR/2), 'high', output='sos'), x)
def exp(d, k, a=.002): t = t_(d); return np.exp(-t*k)*np.minimum(1, t/a)
def bell(d, up=.35, p=1.5): t = np.linspace(0, 1, int(d*SR)); return np.where(t < up, (t/up)**p, (1 - (t-up)/(1-up))**p)
def sweep(d, f0, f1, k=1., wav=np.sin):
    q = np.linspace(0, 1, int(d*SR))**k; f = f0*(f1/f0)**q; return wav(2*np.pi*np.cumsum(f)/SR)
def swept(x, f0, f1, q=1.2, n=24):
    """Noise whose colour slides from f0 to f1."""
    out = np.zeros(len(x)); L = len(x)//n + 1; win = np.hanning(2*L)
    for i in range(n+1):
        a, b = max(0, (i-1)*L), min(len(x), (i+1)*L)
        if a >= b: continue
        f = f0*(f1/f0)**(i/n); s = bp(x[a:b], f/q, f*q); w = win[(a-(i-1)*L):(a-(i-1)*L)+b-a]; out[a:b] += s*w
    return out
def add(buf, x, at=0., g=1.):
    i = int(at*SR); n = min(len(x), len(buf)-i)
    if n > 0 and i >= 0: buf[i:i+n] += x[:n]*g
    return buf
def mixd(d, *parts):
    b = np.zeros(int(d*SR))
    for p in parts: add(b, *p)
    return b
def modal(d, fs, ks, amps): t = t_(d); return sum(a*np.sin(2*np.pi*f*t + i)*np.exp(-k*t) for i, (f, k, a) in enumerate(zip(fs, ks, amps)))
def pluck(f, d, bright=.5, g=.996, bend=0., seed=0):
    N = SR/f; n = int(N); r = np.random.default_rng(seed); x = np.zeros(int(d*SR)); b = r.uniform(-1, 1, n); b = lp(b, 900 + 7000*bright, 1); x[:n] = b - b.mean()
    a = np.zeros(n+2); a[0] = 1; fr = N - n; a[n] = -g*(1-fr*.5 - .25); a[n+1] = -g*(fr*.5 + .25); y = sg.lfilter([1], a, x)
    if bend: t = t_(d); w = np.cumsum(1 + bend*(np.sin(2*np.pi*5.2*t)*np.clip((t-.18)*4, 0, 1))*np.exp(-t*1.1)); y = np.interp(w, np.arange(len(y)), y)
    return y*np.minimum(1, t_(d)/.001)
IRS = {}
def verb(x, d=1.8, wet=.3, dark=3500, pre=.012):
    k = (d, dark)
    if k not in IRS:
        r = np.random.default_rng(5); n = int(d*SR); e = np.exp(-6.2*np.arange(n)/n); IRS[k] = [lp(r.standard_normal(n)*e, dark, 1)*.03 for _ in (0, 1)]
    st = x if x.ndim == 2 else np.stack([x, x]); out = []
    for c, ir in zip(st, IRS[k]): w = sg.fftconvolve(c, ir)[:len(c) + int(d*SR*.8)]; y = np.zeros(len(w)); y[:len(c)] = c; w = np.concatenate([np.zeros(int(pre*SR)), w])[:len(y)]; out.append(y*(1-wet*.4) + w*wet*3)
    return np.stack(out)
def drive(x, g=2.): return np.tanh(x*g)/np.tanh(g)
def norm(x, peak=.9): return x/(np.abs(x).max() + 1e-9)*peak
def fade(x, a=.002, b=.02): n = x.shape[-1]; e = np.ones(n); ia, ib = int(a*SR), int(b*SR); e[:ia] = np.linspace(0, 1, ia); e[-ib:] *= np.linspace(1, 0, ib); return x*e
def thud(d=.5, f0=140, f1=38, k=7., click=.4): return sweep(d, f0, f1, .35)*exp(d, k) + click*lp(noise(d), 1800)*exp(d, 60)
def bubble(f, d=.07): return sweep(d, f, f*1.9, 1.6)*bell(d, .15, 1)
def bubbles(d, n, lo=350, hi=1600, seed=1):
    r = np.random.default_rng(seed); b = np.zeros(int(d*SR))
    for _ in range(n): f = lo*(hi/lo)**r.random(); add(b, bubble(f, .035 + 25/f), r.random()**1.4*(d-.12), .15 + .5*r.random())
    return b
def water(d, lo=300, hi=5200, up=.08): return bp(noise(d), lo, hi, 1)*bell(d, up, 1.8)

S = {}
def snd(f): S[f.__name__] = f; return f
D4 = 293.665 # every note sits on D E G A B, so whatever chimes fits whatever plays
def gaya(f, d, v=1., seed=0, bright=.62): return (pluck(f, d, bright, .9962, .01, seed) + .16*pluck(f*2, d, .9, .99, 0, seed+7) + .1*lp(noise(d), 1400)*exp(d, 70))*v
def glass(f, d, k=5.): return modal(d, [f, f*2.756, f*5.404], [k, k*1.9, k*3.2], [1, .26, .09])
def flute(f, d, v=1., seed=0, scoop=.06):
    """A bamboo flute: a little breath, a scoop into the note and a slow shake at its end."""
    t = t_(d); r = np.random.default_rng(seed); p = f*(1 - scoop*np.exp(-t*14) + .011*np.sin(2*np.pi*5.1*t + r.random()*6)*np.clip((t - .25*d)*2.4, 0, 1)); w = 2*np.pi*np.cumsum(p)/SR
    e = np.minimum(1, t/.09)*np.minimum(1, (d - t)/.14); x = np.sin(w) + .32*np.sin(2*w + .6) + .16*np.sin(3*w) + .05*np.sin(5*w); air = bp(r.standard_normal(len(t)), f*.9, f*3.2, 1)*.16; buzz_ = np.tanh(np.sin(w)*3)*.05; return (x*.62 + air + buzz_)*e*v
def drum(v=1., f=1., d=.7): return (thud(d, 150*f, 58*f, 8, .35) + modal(d, [118*f, 187*f, 262*f], [11, 15, 20], [.5, .3, .16]))*v
def stick(v=1.): return (modal(.12, [720, 1480, 2330], [48, 66, 90], [1, .6, .35]) + bp(noise(.12), 1600, 6500)*exp(.12, 90)*.5)*v
def jing(d, v=1., f=1.): return modal(d, [98*f, 196.8*f, 247*f, 331*f, 419*f, 588*f], [.9, 1.1, 1.5, 1.9, 2.6, 3.6], [1, .8, .42, .36, .22, .14])*(1 + .22*np.sin(2*np.pi*3.1*t_(d)))*np.minimum(1, t_(d)/.012)*v
@snd
def tap(): return verb(mixd(.2, (bubble(620, .06), 0, .8), (stick(.5), 0, .4)), .4, .12)
@snd
def back(): return verb(mixd(.2, (bubble(380, .07), 0, .9), (stick(.4), 0, .3)), .4, .12)
@snd
def drop(): return verb(mixd(.7, (bubble(520, .09), 0, 1), (bubble(880, .06), .07, .5), (bubble(700, .05), .15, .3), (water(.2, 1200, 7000, .05), 0, .16)), 1.3, .34, 5200)
@snd
def join(): return verb(mixd(.9, (gaya(D4, .85, 1, 3, .8), 0, 1), (glass(D4*2, .6, 9), 0, .22), (bubble(D4*2.6, .06), 0, .3)), 1., .22, 5200)
@snd
def go(): return verb(mixd(1.6, (swept(noise(1.2), 350, 2600)*bell(1.2, .5, 1.8)*1.1, 0, .8), (gaya(D4/2, 1.4, 1, 1), 0, .9), (gaya(D4*.75, 1.3, 1, 2), .09, .8), (gaya(D4, 1.2, 1, 3), .18, .8), (drum(1, .9), 0, .7)), 1.8, .3)
@snd
def named(): return verb(mixd(2.2, *[(gaya(D4*r, 1.6, 1, i, .9) + glass(D4*r*2, 1.6, 4)*.5, i*.075, .6) for i, r in enumerate((1, 4/3, 1.5, 2, 8/3, 3))]), 2.2, .34, 6500)
@snd
def ring(): return verb(mixd(1.3, (swept(noise(.6), 500, 3200, 1.3)*bell(.6, .35, 1.6)*1.3, 0, .75), (glass(D4, 1.2, 5), .02, .5), (thud(.4, 170, 62, 12, .1), 0, .75), (bubbles(.8, 22, 500, 1900), .08, .5)), 1.6, .3, 4800)
@snd
def swish(): return verb(mixd(.6, (swept(noise(.45), 700, 2200, 1.3)*bell(.45, .4, 1.6), 0, 1), (bubbles(.4, 7), .05, .35)), .7, .16)
@snd
def chime(): return verb(glass(D4*2, 1.6, 3.6) + gaya(D4, 1.6, .5, 4), 2., .34, 6500)
@snd
def bloom(): return verb(mixd(1.4, (glass(D4*2, 1.2, 4.4), 0, .6), (glass(D4*3, 1.1, 5), .05, .32), (swept(noise(.5), 1800, 6000)*bell(.5, .4), 0, .22)), 1.8, .36, 7000)
def coin1(f): return modal(.35, [f, f*1.505, f*2.31, f*3.4], [13, 16, 22, 30], [1, .7, .45, .25])
@snd
def coin(): return verb(coin1(2380), .5, .14, 7000)
@snd
def coins(): r = np.random.default_rng(4); b = np.zeros(int(1.4*SR)); [add(b, coin1(1900 + 1500*r.random()), r.random()**1.5*1., .2 + .5*r.random()) for _ in range(34)]; return verb(b, 1.1, .2, 7000)
@snd
def hurt(): return verb(drive(mixd(1., (thud(.8, 150, 32, 6, .9), 0, 1.2), (gaya(D4/2*2**(1/12), .9, 1.1, 5, .9), .01, .8), (water(.6, 500, 5200, .05), 0, .8)), 1.8), 1., .2, 2800)
@snd
def ward(): return verb(mixd(1., (modal(.9, [392, 783, 1180, 2090], [5, 7, 9, 14], [1, .6, .4, .2]), 0, .8), (stick(1), 0, .8), (thud(.5, 180, 60, 12, .3), 0, .6)), 1.4, .3)
@snd
def warn(): # a heron opens its throat
    d = .55; t = t_(d); f = 410*(1 - .28*(t/d))*(1 + .05*np.sin(2*np.pi*31*t)); return verb(drive(bp(sg.sawtooth(2*np.pi*np.cumsum(f)/SR) + .5*noise(d), 500, 2600, 1)*bell(d, .12, 1.2), 2.4), 1.3, .3, 3000)
@snd
def growl(): d = 1.; t = t_(d); return verb(drive(mixd(d, (lp(sg.sawtooth(2*np.pi*np.cumsum(46 + 9*np.sin(2*np.pi*13*t))/SR), 420)*bell(d, .6, 1.4), 0, 1), (bubbles(d, 18, 160, 520), 0, .7)), 1.8), 1.2, .22, 1400)
@snd
def bear(): d = 1.1; t = t_(d); f = 88*(1 + .24*np.sin(np.pi*t/d))*(1 + .06*np.sin(2*np.pi*24*t)); s = sg.sawtooth(2*np.pi*np.cumsum(f)/SR); return verb(drive((bp(s, 180, 760, 1) + .6*bp(s, 900, 1700, 1) + .24*bp(noise(d), 400, 1800))*bell(d, .3, 1.2), 2.6), 1.8, .34, 1900)
@snd
def chatter():
    b = np.zeros(int(.6*SR))
    for i in range(6): d = .075; t = t_(d); add(b, np.sin(2*np.pi*np.cumsum(1250 + 900*np.sin(np.pi*t/d) - 90*i)/SR)*bell(d, .3) + .3*bp(noise(d), 1500, 5000)*bell(d, .3), i*.092, .8 - .06*i)
    return verb(b, .9, .22, 4600)
@snd
def stab(): return verb(mixd(1.1, (swept(noise(.12), 900, 5200)*bell(.12, .8), 0, .9), (water(.8, 420, 7600, .03), .07, 1.2), (thud(.4, 260, 60, 11, .5), .08, 1), (bubbles(.7, 18), .16, .6)), 1.2, .24, 4600)
@snd
def lunge(): return verb(drive(mixd(1.5, (thud(1., 110, 28, 4, .3), 0, 1.2), (water(1.3, 200, 5200, .06), 0, 1.2), (stick(1), .02, .7), (bubbles(1.1, 30, 200, 900), .15, .7)), 1.5), 1.6, .26, 3000)
@snd
def swipe(): return verb(mixd(1.3, (swept(noise(.3), 300, 1900)*bell(.3, .7, 1.6)*1.4, 0, 1), (water(1., 260, 6500, .05), .16, 1.2), (thud(.7, 130, 34, 6, .4), .17, 1.1)), 1.4, .26, 3600)
@snd
def knock(): return verb(mixd(.7, (modal(.5, [148, 262, 431, 690], [12, 17, 22, 34], [1, .7, .45, .3]), 0, 1), (water(.5, 400, 4200, .05), .01, .5)), .9, .2, 2600)
@snd
def beaten(): return verb(mixd(1.4, (drum(1, 1.2), 0, 1), (stick(1), .0, .7), (gaya(D4, 1.1, 1, 8), .05, .6), (gaya(D4*4/3, 1.1, 1, 9), .13, .6), (gaya(D4*2, 1.1, 1, 10), .21, .7), (water(.5, 700, 6000, .06), 0, .5)), 1.4, .26, 4600)
@snd
def gong(): return verb(jing(3.4) + .3*lp(noise(3.4), 700)*exp(3.4, 9), 3., .34, 2600)
@snd
def charge(): return verb(mixd(1.4, (drum(1.1, .8), 0, 1.1), (gaya(D4, 1.2, 1, 11, .9), 0, .8), (glass(D4*2, 1.2, 4), 0, .4), (swept(noise(.7), 300, 3400)*bell(.7, .6), 0, .6)), 1.6, .28, 4600)
@snd
def leap(): return verb(drive(mixd(2.2, (thud(1.4, 120, 27, 3, .5), 0, 1.3), (water(1.8, 260, 7200, .1), 0, 1.2), (swept(noise(1.3), 260, 4600)*bell(1.3, .7, 1.6), .05, .9), *[(gaya(D4*r, 1.4, 1, 20+i, .9), .06 + i*.06, .5) for i, r in enumerate((.5, 2/3, .75, 1, 4/3, 1.5, 2))]), 1.4), 2.2, .28, 4600)
@snd
def over(): return verb(mixd(.8, (gaya(D4, .7, 1, 14, .95), 0, .8), (glass(D4*3, .6, 7), 0, .24), (water(.25, 1500, 8000, .1), 0, .25)), 1.1, .24, 6000)
@snd
def splash(): return verb(mixd(.8, (water(.6, 500, 7000, .04), 0, 1), (thud(.25, 220, 80, 15, .1), 0, .6), (bubbles(.6, 14), .08, .6)), 1., .24, 4400)
@snd
def allclear(): return verb(mixd(3., *[(gaya(D4*r, 2., 1, 30+i, .9) + glass(D4*r*2, 2., 3.4)*.4, i*.095, .55) for i, r in enumerate((1, 9/8, 4/3, 1.5, 27/16, 2, 8/3, 3))], (drum(1.2, .8), 0, .9), (drum(1, 1.1), .57, .8), (jing(2.6, .4), .57, .6)), 2.6, .34, 6000)
@snd
def card(): return verb(mixd(.4, (swept(noise(.2), 1400, 4200)*bell(.2, .3)*1.4, 0, 1), (stick(.6), .12, 1)), .5, .12)
@snd
def choose(): return verb(mixd(1.2, (drum(.9, 1.2), 0, .9), (gaya(D4, 1, 1, 15), 0, .7), (gaya(D4*1.5, 1, 1, 16), .06, .6), (gaya(D4*2, 1, 1, 17), .12, .6)), 1.5, .28)
@snd
def place(): return verb(mixd(1.5, (thud(.5, 120, 46, 9, .7), 0, 1.1), (modal(.5, [310, 540, 890], [16, 21, 30], [1, .6, .4]), 0, .6), (water(.7, 500, 5600, .06), .03, .6), (glass(D4*2, 1.2, 4), .14, .4), (glass(D4*3, 1.2, 4.6), .24, .35)), 1.6, .3, 5200)
@snd
def deny(): return verb(mixd(.3, (thud(.18, 170, 110, 22, .3), 0, .8), (thud(.18, 150, 95, 22, .3), .09, .8)), .4, .1)
@snd
def dragon():
    d = 2.6; t = t_(d); f = 62*(1 + .7*np.sin(np.pi*np.minimum(1, t/1.8))**2)*(1 + .03*np.sin(2*np.pi*19*t)); s = sg.sawtooth(2*np.pi*np.cumsum(f)/SR); roar = (bp(s, 120, 640, 1) + .7*bp(s, 700, 1900, 1) + .3*bp(noise(d), 300, 3000))*bell(d, .25, 1.1)
    return verb(drive(mixd(4., (roar, .1, 1), (jing(3.8, .8, .75), 0, 1), (drum(1.4, .7, .9), 0, 1), (swept(noise(1.8), 300, 6000)*bell(1.8, .4), 0, .7), *[(gaya(D4*r, 2., 1, 40+i, .9), .5 + i*.07, .35) for i, r in enumerate((1, 4/3, 1.5, 2, 8/3, 3, 4))]), 1.5), 3., .36, 4200)
@snd
def lost(): return verb(mixd(2.4, (flute(D4*1.5, .7, .6, 1), 0, 1), (flute(D4*4/3, .7, .6, 2), .5, 1), (flute(D4, 1.3, .7, 3, .1), 1., 1), (gaya(D4/2, 2., 1, 19), 1., .6), (water(1., 200, 1800, .2), 0, .3)), 2.6, .4, 3200)

LOOP = {}
def fold(st, L): n = int(L*SR); out = st[:, :n].copy(); tail = st[:, n:n*2]; out[:, :tail.shape[1]] += tail; return out
def place_(st, x, at, g=1., pan=0.):
    x = np.atleast_2d(x); x = x if x.shape[0] == 2 else np.stack([x[0]*min(1, 1-pan), x[0]*min(1, 1+pan)]); i = int(at*SR); n = min(x.shape[1], st.shape[1]-i); st[:, i:i+n] += x[:, :n]*g
MID = lambda m: 440*2**((m-69)/12)
def saw(f, d, det=.004, n=5, seed=0): t = t_(d); r = np.random.default_rng(seed); return sum(sg.sawtooth(2*np.pi*(f*(1 + det*(i-(n-1)/2))*t + r.random())) for i in range(n))/n
def pad(ch, d, cut, a=1.2, seed=0): x = sum(saw(MID(m), d, .0035, 5, seed+m) for m in ch)/len(ch); t = np.linspace(0, 1, len(x)); e = np.minimum(1, t*d/a)*np.minimum(1, (1-t)*d/a); return lp(x, cut, 2)*e
def shake(v=1.): return hp(noise(.07), 6000)*bell(.07, .35, 1.4)*v
def loop(f): LOOP[f.__name__] = f; return f
P = [62, 64, 67, 69, 71, 74, 76, 79, 81, 83, 86, 88] # D E G A B
@loop
def m_garden():
    B = 60/66; L = 32*B; st = np.zeros((2, int(L*2*SR)))
    for i, ch in enumerate(([43, 50, 59, 62], [40, 47, 55, 62], [45, 52, 57, 64], [38, 50, 57, 62])): place_(st, pad(ch, 8*B + 3, 560, 2.8, i), i*8*B, .42, -.2); place_(st, pad([c+12 for c in ch[2:]], 8*B + 3, 820, 3, i+9), i*8*B, .16, .35)
    line = [(0, 5, 1), (1, 4, .5), (1.5, 3, .7), (3, 2, .8), (4, 3, .9), (6, 1, .7), (8, 2, 1), (9.5, 3, .7), (10, 4, .8), (12, 3, .8), (13, 1, .6), (14, 2, .8), (16, 6, 1), (17, 5, .6), (17.5, 4, .8), (19, 3, .7), (20, 5, .9), (22, 4, .7), (24, 3, 1), (25.5, 2, .7), (26, 1, .8), (28, 0, .9), (30, 2, .5)]
    for i, (b, k, v) in enumerate(line): place_(st, gaya(MID(P[k]), 4., v, i, .42), b*B, .5, (-.3, .1, .3)[i % 3])
    for b, k, v in line[::4]: place_(st, gaya(MID(P[k]-24), 4.4, v, 60, .3), b*B, .42, .1)
    for b, k, d, v in ((8, 8, 1.6, .5), (9.7, 7, .5, .4), (10.4, 5, 2.4, .5), (24, 6, 1.4, .5), (25.5, 5, .6, .4), (26.2, 3, 3., .5)): place_(st, flute(MID(P[k]), d*B, v, int(b)), b*B, .2, .35)
    return fold(verb(st, 3.4, .42, 3600)[:, :int(L*2*SR)], L), L
ROOT = [43, 40, 45, 38, 43, 47, 45, 38]; TOP = [[59, 62, 67], [59, 62, 67], [57, 64, 69], [57, 62, 69], [59, 62, 67], [59, 62, 67], [57, 64, 69], [57, 62, 67]]
@loop
def m_river(): # twelve-eight, the walk of a farmers' band, on strings
    B = .6; L = 64*B; q = B/3; st = np.zeros((2, int(L*2*SR)))
    for h in range(8): place_(st, pad(TOP[h], 8*B + 1.2, 700 + 260*(h % 2), 1.3, h), h*8*B, .32, .2 if h % 2 else -.2)
    fig = [[0, 2, 3, 5, 6, 8, 9, 11], [0, 3, 4, 6, 8, 9, 10], [0, 2, 3, 6, 7, 9, 11], [0, 3, 5, 6, 8, 9]]; up = [0, 2, 4, 3, 5, 4, 2, 3]
    for bar in range(16):
        h = bar//2; o = bar*4*B; ro = ROOT[h]
        for k, v in ((0, 1), (3, .55), (6, .85), (9, .55)): x = gaya(MID(ro), 1.1, v, bar*5 + k, .25); add(x, sweep(.5, MID(ro)*1.02, MID(ro))*exp(.5, 6), 0, .8*v); place_(st, x, o + k*q, .52)
        for j, k in enumerate(fig[bar % 4]): m = P[(up[(j + bar) % 8] + [0, 0, 1, 1][bar % 4]) % 9]; place_(st, gaya(MID(m), 1., .8 + .2*(k % 3 == 0), bar*17 + j, .6), o + k*q, .3, -.4 if j % 2 else .4)
    tune = [(16, 5, 2.6), (19, 6, .9), (20, 7, 2.6), (23, 6, .9), (24, 5, 1.6), (26, 4, 1.6), (28, 3, 3.4), (32, 5, 2.6), (35, 7, .9), (36, 8, 3.2), (40, 7, 1.6), (42, 6, 1.6), (44, 5, 3.4), (48, 8, 2.6), (51, 9, .9), (52, 8, 1.6), (54, 7, 1.6), (56, 6, 2.6), (59, 5, .9), (60, 5, 3.)]
    for b, k, d in tune: place_(st, flute(MID(P[k]), d*B, .9, b), b*B, .26, .15)
    return fold(verb(st, 2., .28, 4000)[:, :int(L*2*SR)], L), L
@loop
def m_drums(): # hourglass drum: deong . . deong . . deong . deok kung deok .
    B = .6; L = 64*B; q = B/3; st = np.zeros((2, int(L*2*SR)))
    for bar in range(16):
        o = bar*12*q
        for k, lo, hi in ((0, 1, .8), (3, .8, .5), (6, .9, .6), (8, 0, .55), (9, .7, 0), (10, 0, .6)):
            if lo: place_(st, drum(lo, 1), o + k*q, .7, -.25)
            if hi: place_(st, stick(hi), o + k*q, .5, .3)
        if bar % 4 == 3: [place_(st, stick(.3 + .07*i), o + (6 + i*.5)*q, .5, .3) for i in range(12)]
        if bar % 4 == 0: place_(st, jing(3.6, .5), o, .3, 0)
        for k in range(12): place_(st, shake(.5 if k % 3 == 0 else .22), o + k*q, .2, .5)
    return fold(verb(st, 1.2, .2, 3000)[:, :int(L*2*SR)], L), L
@loop
def m_sky(): # the dragon's flight: the whole band at a run
    B = .4; L = 64*B; q = B/3; st = np.zeros((2, int(L*2*SR)))
    for bar in range(16):
        h = (bar//2) % 8; o = bar*4*B; ro = ROOT[h]
        for k in range(12): x = saw(MID(ro + (12 if k % 3 else 0)), .24, .006, 5, k); place_(st, lp(x, 1500)*exp(.24, 9), o + k*q, .2 if k % 3 else .34, -.3 if k % 2 else .3)
        for b in range(4): place_(st, drum(1 if b % 2 == 0 else .7, .85), o + b*B, .8, -.1)
        for k, v in ((2, .5), (5, .4), (8, .7), (10, .6)): place_(st, stick(v), o + k*q, .5, .3)
        for k in range(12): place_(st, modal(.09, [1480, 2230, 3350], [30, 40, 55], [1, .6, .4])*(.5 if k % 3 == 0 else .24), o + k*q, .2, .5)
        if bar % 2 == 0: place_(st, pad([c+12 for c in TOP[h]], 8*B + .3, 2100, .08, bar), o, .34); place_(st, jing(2.6, .5), o, .3)
        for j, k in enumerate((0, 1, 2, 3, 5, 6, 7, 8, 9, 11)): place_(st, gaya(MID(P[(j + bar*2) % 5 + 5 + (bar % 2)*2]), .7, .9, bar*13 + j, .9), o + k*q, .24, .45 if j % 2 else -.45)
    for b, k, d in ((0, 5, 3), (3, 7, 1), (4, 8, 4), (8, 9, 3), (11, 8, 1), (12, 7, 4), (16, 8, 3), (19, 9, 1), (20, 10, 4), (24, 9, 2), (26, 8, 2), (28, 7, 4), (32, 5, 3), (35, 7, 1), (36, 8, 4), (40, 10, 3), (43, 9, 1), (44, 8, 4), (48, 10, 3), (51, 11, 1), (52, 10, 4), (56, 9, 2), (58, 8, 2), (60, 5, 4)): place_(st, flute(MID(P[k]), d*B, 1, b), b*B, .4, .1); place_(st, flute(MID(P[k]-12), d*B, 1, b+90), b*B, .26, -.2)
    return fold(verb(st, 1.8, .26, 4800)[:, :int(L*2*SR)], L), L
def bed(seed, tilt, lo, hi, L=14.): n = int(L*SR); r = np.random.default_rng(seed); X = np.fft.rfft(r.standard_normal((2, n))); f = np.fft.rfftfreq(n, 1/SR); X *= 1/np.maximum(f, lo)**tilt*(f < hi)*(f > lo*.8); x = np.fft.irfft(X, n); return x/x.std(), np.arange(n)/SR, r, n, L
@loop
def a_river():
    x, t, r, n, L = bed(8, .75, 180, 7000); b = np.zeros((2, n)); [place_(b, bubble(420*3.4**r.random(), .05 + .03*r.random()), r.random()*(L-.2), .1 + .4*r.random()**2, r.random()*1.6-.8) for _ in range(230)]; return x*.13*(.8 + .2*np.sin(2*np.pi*t*3/L)) + b*.4, L
@loop
def a_fall(): x, t, r, n, L = bed(9, .5, 70, 9500); return x*.22*(.93 + .07*np.sin(2*np.pi*t*5/L)), L
@loop
def a_rain():
    x, t, r, n, L = bed(10, .15, 900, 11000); b = np.zeros((2, n)); [place_(b, bubble(900*2.6**r.random(), .025), r.random()*(L-.1), .1 + .5*r.random()**3, r.random()*1.8-.9) for _ in range(700)]; return x*.09 + b*.34, L
@loop
def a_night():
    x, t, r, n, L = bed(12, 1.1, 90, 1200); out = x*.05
    for s, (f, p, g) in enumerate(((3950, .0, .05), (4420, .31, .035))): k = (np.sin(2*np.pi*t*22) > .1)*(np.sin(2*np.pi*(t/ (L/10) + p)) > .15); c = np.sin(2*np.pi*f*t)*lp(k.astype(float), 90)*g; out = out + np.stack([c*(1-.7*s), c*(.3+.7*s)])
    return out, L

PRE = .25
def save(name, x, rate='112k'):
    x = np.atleast_2d(x); x = x if x.shape[0] == 2 else np.repeat(x, 2, 0); b = io.BytesIO(); w = wave.open(b, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x.T, -1, 1)*32767).astype('<i2').tobytes()); w.close()
    os.makedirs(OUT, exist_ok=True); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'pipe:0', '-c:a', 'aac', '-b:a', rate, '-movflags', '+faststart', f'{OUT}/{name}.m4a'], input=b.getvalue(), check=True)
def one(name):
    if name in LOOP:
        x, L = LOOP[name](); x = norm(x, .82); p = int(PRE*SR); save(name, np.concatenate([x[:, -p:], x, x[:, :p]], 1), '96k'); return f'{name} {L:.4f}'
    x = np.atleast_2d(S[name]()); e = np.abs(x).max(0); last = np.nonzero(e > e.max()*.004)[0][-1]; save(name, fade(norm(x[:, :last+1], .88))); return f'{name} {last/SR:.2f}s'
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    names = sys.argv[1:] or [*S, *LOOP]
    with ProcessPoolExecutor(3) as ex: print(*ex.map(one, names), sep=' | ')
