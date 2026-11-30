"""Gera assets/npc-sheet.png e js/npc-anims.js a partir de assets/src/npcs-original.webp.

A sheet original tem 8 moradores (linhas), cada um com 13 quadros (colunas):
  0 retrato, 1 frente, 2 lado (esquerda), 3 costas,
  4-5 andando de costas, 6-7 andando de frente/lado, 8 frente, 9 lado, 10 costas, 11 lado, 12 acenando.
Usamos: frente (1, 8), costas (3, 10), lado (2, 9, 11), andar de frente (6, 7), andar de costas (4, 5) e aceno (12).
Cada quadro é recortado, limpo (alfa binário, sem halo) e reduzido para ~30 px de altura (o tamanho do José/Sakura
no mundo aberto), com contorno escuro de 1 px. O retrato (quadro 0) vira assets/portrait-npc-<id>.png.

Uso: python tools/build_npc_atlas.py
"""
import json
import os

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'src', 'npcs-original.webp')
OUT_PNG = os.path.join(ROOT, 'assets', 'npc-sheet.png')
OUT_JS = os.path.join(ROOT, 'js', 'npc-anims.js')

# Linhas (y0, y1) e cortes de coluna da sheet original
ROWS = [(4, 140), (148, 276), (280, 406), (409, 534), (534, 650), (648, 765), (764, 873), (873, 985)]
COLS = [0, 168, 270, 375, 486, 610, 709, 812, 917, 1026, 1123, 1230, 1341, 1500]
IDS = ['yumi', 'davi', 'tonho', 'cida', 'kenji', 'severino', 'kiyoko', 'mari']
TARGET_H = 120   # px no atlas (o jogo desenha a 1/4: ~30 px na tela, igual ao José e à Sakura)
PAD = 6


def cut(src, y0, y1, x0, x1):
    cell = src[y0:y1, x0:x1].copy()
    m = cell[..., 3] >= 128
    lab, n = ndi.label(m)
    if n == 0:
        return None
    sizes = ndi.sum(m, lab, range(1, n + 1))
    keep = lab == (int(np.argmax(sizes)) + 1)
    near = ndi.binary_dilation(keep, iterations=4)
    for i, s in enumerate(sizes, start=1):
        if s > 20 and ((lab == i) & near).any():
            keep |= lab == i
    keep = ndi.binary_fill_holes(keep)
    ys, xs = np.where(keep)
    out = cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
    k = keep[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    out[..., 3] = np.where(k, 255, 0)
    out[~k] = 0
    return out


def shrink(rgba, s):
    im = Image.fromarray(rgba, 'RGBA')
    w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
    arr = np.array(im.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA'))
    mask = np.array(Image.fromarray(rgba[..., 3]).resize((w, h), Image.BOX)) >= 128
    arr[..., 3] = np.where(mask, 255, 0)
    edge = mask & ~ndi.binary_erosion(mask)
    dark = np.array([34, 22, 20], float)
    arr[edge, :3] = (arr[edge, :3] * 0.35 + dark * 0.65).astype(np.uint8)
    arr[~mask] = 0
    return arr


def main():
    src = np.array(Image.open(SRC).convert('RGBA'))
    frames, meta = [], {}
    for r, cid in enumerate(IDS):
        y0, y1 = ROWS[r]
        cells = [cut(src, y0, y1, COLS[c], COLS[c + 1]) for c in range(13)]
        # retrato
        if cells[0] is not None:
            p = Image.fromarray(cells[0], 'RGBA')
            side = max(p.size)
            sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
            sq.paste(p, ((side - p.width) // 2, side - p.height))
            sq.resize((128, 128), Image.LANCZOS).save(os.path.join(ROOT, 'assets', f'portrait-npc-{cid}.png'), optimize=True)
        ref = cells[1].shape[0]
        s = TARGET_H / ref
        want = {'down': [1, 8], 'up': [3, 10], 'side': [2, 9, 11], 'walkDown': [6, 7], 'walkUp': [4, 5], 'wave': [12]}
        meta[cid] = {}
        for name, idxs in want.items():
            meta[cid][name] = []
            for i in idxs:
                if cells[i] is None:
                    continue
                arr = shrink(cells[i], s)
                top = arr[:max(1, int(arr.shape[0] * 0.4)), :, 3] > 0
                ax = int(round(np.nonzero(top)[1].mean())) if top.any() else arr.shape[1] // 2
                meta[cid][name].append(len(frames))
                frames.append((arr, ax))
    # empacota
    x = y = PAD
    row_h = 0
    rects = []
    for arr, ax in frames:
        h, w = arr.shape[:2]
        if x + w + PAD > 1024:
            x, y = PAD, y + row_h + PAD
            row_h = 0
        rects.append((x, y, w, h, ax))
        x += w + PAD
        row_h = max(row_h, h)
    H = y + row_h + PAD
    atlas = np.zeros((H, 1024, 4), np.uint8)
    for (x, y, w, h, ax), (arr, _) in zip(rects, frames):
        atlas[y:y + h, x:x + w] = arr
    Image.fromarray(atlas, 'RGBA').save(OUT_PNG, optimize=True)
    out = {cid: {name: [dict(zip('xywh', rects[i][:4]), ax=rects[i][4]) for i in idxs] for name, idxs in d.items()}
           for cid, d in meta.items()}
    with open(OUT_JS, 'w', encoding='utf8') as f:
        f.write("'use strict';\n// GERADO por tools/build_npc_atlas.py (não edite à mão). Quadros dos moradores em assets/npc-sheet.png\n")
        f.write('const NPC_ANIMS = ' + json.dumps(out, separators=(',', ':')) + ';\n')
    print(f'{OUT_PNG}: 1024x{H}, {len(frames)} quadros')


if __name__ == '__main__':
    main()
