"""Limpa as pranchas de animação (assets/src/pranchas/*.jpg) e separa José e Sakura quadro a quadro.

- Fundo quadriculado claro removido por preenchimento a partir das bordas (o branco do kimono,
  cercado de contorno escuro, fica).
- Textos (títulos, "FRAME n") descartados pelo tamanho.
- Brilhos/pétalas próximos ao boneco ficam junto do quadro.

Saída: assets/src/herois_recortes/{jose,sakura}/<animacao>_<n>.png  (+ contact sheet em docs/arte/)
Uso: python tools/cut_hero_sheets.py
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "src" / "pranchas"
OUT = ROOT / "assets" / "src" / "herois_recortes"

SHEETS = {
    "1_parado.jpg": ["parado_a", "parado_b"],
    "2_vitoria_item.jpg": ["vitoria", "item"],
    "3_ataque_dano.jpg": ["ataque", "dano"],
    "4_pulo_corrida.jpg": ["pulo", "corrida"],
    "5_andar.jpg": ["andar_frente", "andar_tras", "andar_esquerda", "andar_direita"],
}

# quadros com defeito na prancha (José comemorando com chapéu duplicado)
SKIP = {("jose", "vitoria", 4)}


def clean(img):
    a = np.asarray(img.convert("RGB")).astype(int)
    mn, mx = a.min(2), a.max(2)
    bgish = (mn > 188) & (mx - mn < 22)
    lab, _ = ndi.label(bgish)
    edge = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])) - {0}
    bg = np.isin(lab, list(edge))
    fg = ~bg
    fg = ndi.binary_opening(fg, iterations=1)          # tira ruído de JPEG
    return a.astype(np.uint8), fg


def frames(fg, y0, rgb=None):
    fg = fg.copy()
    fg[:y0] = False
    lab, n = ndi.label(ndi.binary_dilation(fg, iterations=2))
    sls = ndi.find_objects(lab)
    big = [i for i, s in enumerate(sls, 1)
           if s[0].stop - s[0].start >= 55 and s[1].stop - s[1].start >= 25]
    groups = np.zeros_like(lab)
    for i in big:
        groups[lab == i] = i
    # pedaços soltos (brilhos, pétalas) vão para o quadro mais próximo, se perto
    dist, (iy, ix) = ndi.distance_transform_edt(groups == 0, return_indices=True)
    for i, s in enumerate(sls, 1):
        if i in big:
            continue
        m = lab[s] == i
        d = dist[s][m].min()
        if d < 28:
            ys, xs = np.where(m)
            k = np.argmin(dist[s][m])
            tgt = groups[iy[s][ys[k], xs[k]], ix[s][ys[k], xs[k]]]
            t = sls[tgt - 1]
            cy = s[0].start + ys.mean()
            # rótulos ficam abaixo/acima do boneco; brilhos ficam ao lado
            px = rgb[s][m & fg[s]].astype(int)
            gray = len(px) and (px.max(1) - px.min(1)).mean() < 25 and px.mean() < 120
            if t[0].start <= cy <= t[0].stop - 10 and not gray:
                groups[s][m] = tgt
    sls = ndi.find_objects(groups)
    return groups, [sls[i - 1] for i in big]


def lbl_id(lbl):
    v, c = np.unique(lbl[lbl > 0], return_counts=True)
    return v[c.argmax()]


def rows(slices):
    """Agrupa quadros em linhas pela sobreposição vertical (o pulo sobe e desce)."""
    slices = sorted(slices, key=lambda s: s[0].start)
    res = []
    for s in slices:
        if res and s[0].start < res[-1][0] - 20:
            res[-1][1].append(s)
            res[-1][0] = max(res[-1][0], s[0].stop)
        else:
            res.append([s[0].stop, [s]])
    return [sorted(r[1], key=lambda s: s[1].start) for r in res]


def main():
    all_cuts = []
    for name, anims in SHEETS.items():
        img = Image.open(SRC / name)
        rgb, fg = clean(img)
        W = rgb.shape[1]
        groups, sls = frames(fg, int(rgb.shape[0] * 0.17), rgb)
        for who, side in (("jose", lambda s: s[1].stop < W / 2), ("sakura", lambda s: s[1].start > W / 2)):
            rs = rows([s for s in sls if side(s)])
            if len(rs) != len(anims):
                print(f"!! {name} {who}: {len(rs)} linhas, esperado {len(anims)}")
            for anim, row in zip(anims, rs):
                row = [s for k, s in enumerate(row, 1) if (who, anim, k) not in SKIP]
                for k, s in enumerate(row, 1):
                    lbl = groups[s]
                    mask = (lbl == lbl_id(lbl)) & fg[s]
                    rgba = np.dstack([rgb[s], np.where(mask, 255, 0).astype(np.uint8)])
                    ys, xs = np.where(mask)
                    rgba = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
                    d = OUT / who
                    d.mkdir(parents=True, exist_ok=True)
                    p = d / f"{anim}_{k}.png"
                    Image.fromarray(rgba, "RGBA").save(p)
                    all_cuts.append((who, anim, p))
                print(f"{name:22} {who:6} {anim:15} {len(row)} quadros")
    # contact sheet
    cell = 150
    keys = []
    for who, anim, _ in all_cuts:
        if (who, anim) not in keys:
            keys.append((who, anim))
    sheet = Image.new("RGBA", (cell * 6, cell * len(keys)), (60, 70, 110, 255))
    for r, key in enumerate(keys):
        for c, (_, _, p) in enumerate([x for x in all_cuts if (x[0], x[1]) == key]):
            im = Image.open(p)
            im.thumbnail((cell - 6, cell - 6))
            sheet.alpha_composite(im, (c * cell + (cell - im.width) // 2, r * cell + (cell - im.height) // 2))
    sheet.save(ROOT / "docs" / "arte" / "herois-recortes-preview.png")


if __name__ == "__main__":
    main()
