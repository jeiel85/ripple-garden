"""Cuts the typefaces down to the characters the game really shows: python tools/font/subset.py"""
import glob, os
from fontTools import subset
from fontTools.ttLib import TTFont
text = ''.join(open(f, encoding='utf-8').read() for f in glob.glob('src/**/*.ts', recursive=True) + ['index.html'])
chars = {c for c in text if ord(c) > 126} | {chr(i) for i in range(32, 127)} | set('·×→←↑↓…–—％₩')
def cut(src, dst):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'tnum', 'calt', 'ccmp']; f = TTFont(src); s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in chars]); s.subset(f); f.flavor = 'woff2'; f.save(dst); return os.path.getsize(dst)//1024
print('pretendard', cut('tools/font/PretendardVariable.woff2', 'public/font/pretendard.woff2'), 'KB')
print('hahmlet', cut('tools/font/hahmlet-korean-800-normal.woff2', 'public/font/hahmlet.woff2'), 'KB', cut('tools/font/hahmlet-latin-800-normal.woff2', 'public/font/hahmlet-latin.woff2'), 'KB', len(chars), 'characters')
