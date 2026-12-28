"""Cuts every icon size from art/icon-1024.png: python tools/art/icon.py"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src = Image.open('art/icon-1024.png').convert('RGB'); face = src.crop((52, 52, 972, 972)); os.makedirs('public/icon', exist_ok=True)
# Android shows only the middle two thirds of an adaptive icon, so the river bed is carried on outwards around the picture.
pad = 148; wide = Image.fromarray(np.pad(np.asarray(src), ((pad, pad), (pad, pad), (0, 0)), mode='reflect')); soft = wide.filter(ImageFilter.GaussianBlur(9)).point(lambda v: int(v * .86)); m = Image.new('L', wide.size, 255); ImageDraw.Draw(m).rectangle((pad + 26, pad + 26, wide.width - pad - 26, wide.height - pad - 26), fill=0); wide.paste(soft, (0, 0), m.filter(ImageFilter.GaussianBlur(16)))
for n in (512, 192, 180): face.resize((n, n), Image.LANCZOS).save(f'public/icon/icon-{n}.png', optimize=True)
wide.resize((512, 512), Image.LANCZOS).save('public/icon/maskable-512.png', optimize=True); face.resize((48, 48), Image.LANCZOS).save('public/icon/favicon.png', optimize=True)
res = 'android/app/src/main/res'
for d, s in (('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)):
    os.makedirs(f'{res}/mipmap-{d}', exist_ok=True); n = round(108 * s); wide.resize((n, n), Image.LANCZOS).save(f'{res}/mipmap-{d}/ic_launcher_background.png', optimize=True)
    m = round(48 * s); sq = face.resize((m, m), Image.LANCZOS)
    for name, shape in (('ic_launcher', 'rounded_rectangle'), ('ic_launcher_round', 'ellipse')):
        q = Image.new('L', (m * 4, m * 4)); a = ImageDraw.Draw(q); a.rounded_rectangle((0, 0, m * 4 - 1, m * 4 - 1), m * .8, fill=255) if shape != 'ellipse' else a.ellipse((0, 0, m * 4 - 1, m * 4 - 1), fill=255); o = Image.new('RGBA', (m, m)); o.paste(sq, (0, 0), q.resize((m, m), Image.LANCZOS)); o.save(f'{res}/mipmap-{d}/{name}.png', optimize=True)
