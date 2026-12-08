"""Recorta o andar de 4 quadros do José da prancha 6_mundo_plataforma.jpg (tem linhas de tabela, que são apagadas).
Saída: assets/src/herois_recortes/jose_v2/andar_{frente,tras,esquerda,direita}_N.png
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0, str(Path(__file__).parent))
from cut_hero_sheets import clean, frames, rows, lbl_id

ROOT = Path(__file__).resolve().parent.parent
im = Image.open(ROOT / 'assets/src/pranchas/6_mundo_plataforma.jpg')
rgb = np.asarray(im.convert('RGB'))
a = rgb.astype(int); mn, mx = a.min(2), a.max(2)
# fundo e linhas da tabela: cinza claro; as células são fechadas pelas linhas, então vale qualquer área grande
bgish = (mn > 140) & (mx - mn < 10)   # fundo é cinza neutro; a camisa creme tem um pouco de cor
lab, n = ndi.label(bgish)
sz = ndi.sum(bgish, lab, range(1, n + 1))
bg = np.isin(lab, 1 + np.where(sz > 2500)[0])
fg = ndi.binary_opening(~bg, iterations=1)
fg[:, :215] = False; fg[:, 690:] = False
# grade fixa da prancha (linhas da tabela): faixas de cada linha e centro de cada coluna
ROWS = {'andar_frente': (104, 196), 'andar_tras': (197, 279), 'andar_esquerda': (279, 352), 'andar_direita': (352, 428)}
COLS = [278, 374, 469, 566]
out = ROOT / 'assets/src/herois_recortes/jose_v2'; out.mkdir(parents=True, exist_ok=True)
for n, (y0, y1) in ROWS.items():
    for k, cx in enumerate(COLS, 1):
        cell = fg[y0:y1, cx - 47:cx + 47].copy()
        lab, nn = ndi.label(cell)
        sz = ndi.sum(cell, lab, range(1, nn + 1))
        m = np.isin(lab, 1 + np.where(sz > 25)[0])
        # franja clara na borda e restos de linha da tabela saem
        c = rgb[y0:y1, cx - 47:cx + 47].astype(int)
        for _ in range(2):
            bord = m & ~ndi.binary_erosion(m)
            m &= ~(bord & (c.min(2) > 175) & (c.max(2) - c.min(2) < 12))
        rgba = np.dstack([rgb[y0:y1, cx - 47:cx + 47], np.where(m, 255, 0).astype(np.uint8)])
        ys, xs = np.where(m)
        Image.fromarray(rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]).save(out / f'{n}_{k}.png')
    print(n)
