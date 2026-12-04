"""Gera os atlas dos heróis (Sakura e José): todas as animações em 8 direções.

Uso:  python tools/build_hero_atlas.py [preview]
Saída: assets/hero-sakura.png, assets/hero-jose.png e assets/hero-anims.js (quadros e âncoras).
Motor: tools/hero_render.py (render cel-shaded), tools/hero_chars.py (bonecos), tools/hero_anims.py (poses).
Cada quadro é recortado pelo bbox; âncora (ax, ay) = ponto do chão sob o quadril, em px do atlas
(1 px do atlas = 1 px do canvas 1536x864 do jogo; o jogo desenha f.w/4 px do mundo).
"""
import json
import os
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hero_render as hr
import hero_chars as hc
import hero_anims as ha

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Escala calibrada para ~128 px de altura na pose parada (cada animação é recortada pelo próprio bbox).
SCALE = {'s': 1.17, 'j': 1.09}
NAMES = {'s': 'sakura', 'j': 'jose'}
# direção: (yaw do corpo, giro extra da cabeça para o rosto aparecer nas vistas laterais)
DIRS = {'S': (0, 0), 'SE': (38, -10), 'E': (62, -28), 'NE': (140, 0),
        'N': (180, 0), 'NW': (-140, 0), 'W': (-62, 28), 'SW': (-38, 10)}
# animações só de plataforma (lado): só E e W
SIDE_ONLY = {'skid'}


def job(args):
    kind, clip, d, i, pose = args
    yaw, head = DIRS[d]
    pose = dict(pose)
    pose['ht'] = pose.get('ht', 0) + head
    img = hr.render(hc.build(kind, pose), yaw, SCALE[kind])
    a = img[..., 3] > 0
    ys, xs = np.where(a)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    return (kind, clip, d, i, img[y0:y1, x0:x1].copy(), int(hr.FW // 2 - x0), int(hr.GROUND - y0))


def main():
    preview = len(sys.argv) > 1 and sys.argv[1] == 'preview'
    jobs = []
    for kind in 'sj':
        for clip, fn in ha.CLIPS.items():
            poses = fn(kind)
            for d in DIRS:
                if clip in SIDE_ONLY and d not in ('E', 'W'):
                    continue
                if preview and d not in ('S', 'E', 'N'):
                    continue
                for i, p in enumerate(poses):
                    jobs.append((kind, clip, d, i, p))
    print(len(jobs), 'quadros')
    with Pool() as pool:
        res = pool.map(job, jobs, chunksize=8)
    meta = {}
    for kind in 'sj':
        items = [r for r in res if r[0] == kind]
        W = 2048
        x = y = rowh = 0
        placed = []
        for (_, clip, d, i, img, ax, ay) in items:
            h, w = img.shape[:2]
            if x + w + 1 > W:
                x = 0; y += rowh + 1; rowh = 0
            placed.append((clip, d, i, x, y, w, h, ax, ay, img))
            x += w + 1; rowh = max(rowh, h)
        H = y + rowh + 1
        sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        m = {}
        for clip, d, i, x, y, w, h, ax, ay, img in placed:
            sheet.paste(Image.fromarray(img), (x, y))
            m.setdefault(clip, {}).setdefault(d, []).append([x, y, w, h, ax, ay])
        name = NAMES[kind]
        out = os.path.join(ROOT, 'assets', f'hero-{name}.png')
        # paleta (poucas cores, alfa binario) -> PNG leve
        rgb = sheet.convert('RGB')
        q = rgb.quantize(colors=192, method=Image.MEDIANCUT, dither=Image.NONE)
        alpha = np.array(sheet)[..., 3] > 0
        pal = q.getpalette()[:192 * 3] + [0, 0, 0] * 64
        q.putpalette(pal[:256 * 3])
        arr = np.array(q); arr[~alpha] = 255
        qq = Image.fromarray(arr, 'P'); qq.putpalette(pal[:255 * 3] + [0, 0, 0])
        qq.info['transparency'] = 255
        qq.save(out, optimize=True, transparency=255)
        print(name, sheet.size, os.path.getsize(out) // 1024, 'KB')
        meta[name] = m
    js = os.path.join(ROOT, 'assets', 'hero-anims.js')
    with open(js, 'w', encoding='utf8') as f:
        f.write("'use strict';\n// GERADO por tools/build_hero_atlas.py (nao edite a mao).\n// quadro = [x, y, w, h, ancoraX, ancoraY] no atlas; ancora = ponto do chao sob o quadril.\n")
        f.write('const HERO_ANIMS = ' + json.dumps(meta, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    main()
