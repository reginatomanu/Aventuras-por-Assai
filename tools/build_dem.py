"""Lê os tiles de elevação (AWS Terrain Tiles / Terrarium, z14, ~9 m/pixel; fonte SRTM e outras, dado aberto) e
amostra a altitude (m) em cada tile do mapa do jogo (grade NOVA: 10 m/tile no miolo, faixas rurais comprimidas; ver
WORLD_SCALE_AXES). Cada tile recebe a MÉDIA de SUB x SUB amostras dentro da sua área real (nas faixas rurais de 100-200 m/tile
uma amostra só daria ruído/aliasing). Depois, suavização gaussiana de ~25 m (o DEM tem ruído de ~30 m), em METROS: sigma por
eixo = 25 m / metros-por-tile local, então as faixas rurais anisotrópicas (tile alto x estreito) não ficam borradas só num eixo.
Saída: assets/src/height.npy (float32, shape MH x MW, metros acima do nível do mar).
Uso: python tools/build_dem.py [--preview]"""
import math, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_world_map as B
from scipy import ndimage as ndi

ROOT = B.ROOT
DEM = os.path.join(ROOT, 'assets', 'src', 'dem')
Z, X0, Y0, NX, NY = 14, 5877, 9285, 3, 3


def load():
    big = np.zeros((NY * 256, NX * 256), np.float32)
    for i in range(NX):
        for j in range(NY):
            a = np.asarray(Image.open(os.path.join(DEM, 't14_%d_%d.png' % (X0 + i, Y0 + j))).convert('RGB')).astype(np.float32)
            big[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return big


SUB = 3          # amostras por eixo dentro de cada tile
SIGMA_M = 25.0   # suavização do DEM (m)


def sample(big):
    n = 2 ** Z
    us = np.array([B.AX_U.inv(x + (i + 0.5) / SUB) for x in range(B.MW) for i in range(SUB)])
    vs = np.array([B.AX_V.inv(y + (j + 0.5) / SUB) for y in range(B.MH) for j in range(SUB)])
    UU, VV = np.meshgrid(us, vs)
    ux, uy = UU, VV
    a = math.radians(-B.ROT)           # desfaz a rotação do mapa (mesma conta de B.unrot, vetorizada)
    x = ux * math.cos(a) - uy * math.sin(a)
    y = ux * math.sin(a) + uy * math.cos(a)
    lat = B.LAT0 - y / B.KM
    lon = B.LON0 + x / (B.COSL * B.KM)
    px = ((lon + 180) / 360 * n - X0) * 256
    py = ((1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - Y0) * 256
    h = ndi.map_coordinates(big, [py, px], order=1, mode='nearest').reshape(B.MH, SUB, B.MW, SUB)
    return h.mean(axis=(1, 3)).astype(np.float32)


def smooth(h):
    """Gaussiana em metros: sigma (em tiles) = SIGMA_M / metros-por-tile de cada eixo, por faixa (varia de 0,1 a 2,5 tiles)."""
    out = np.empty_like(h)
    # faixa a faixa em v (linhas) e u (colunas): filtra separável com sigma local, aplicando por blocos de escala constante
    su = np.array([B.AX_U.scale_at(x + 0.5) for x in range(B.MW)])
    sv = np.array([B.AX_V.scale_at(y + 0.5) for y in range(B.MH)])
    t = h.copy()
    # eixo u (colunas): uma passada por escala distinta
    res = np.zeros_like(t)
    wgt = np.zeros_like(t)
    for s in sorted(set(np.round(su, 3))):
        sig = SIGMA_M / s
        f = ndi.gaussian_filter1d(t, sig, axis=1, mode='nearest') if sig > 0.05 else t
        cols = np.isclose(su, s, atol=1e-3)
        res[:, cols] = f[:, cols]
    t = res
    res = np.zeros_like(t)
    for s in sorted(set(np.round(sv, 3))):
        sig = SIGMA_M / s
        f = ndi.gaussian_filter1d(t, sig, axis=0, mode='nearest') if sig > 0.05 else t
        rows = np.isclose(sv, s, atol=1e-3)
        res[rows, :] = f[rows, :]
    return res.astype(np.float32)


if __name__ == '__main__':
    big = load()
    h = smooth(sample(big))
    np.save(os.path.join(ROOT, 'assets', 'src', 'height.npy'), h)
    print('grade', h.shape, 'altitude min/max (m):', float(h.min()), float(h.max()))
    if '--preview' in sys.argv:
        gy, gx = np.gradient(h)
        shade = np.clip(0.5 + (gx * 0.7 - gy * 0.7) * 0.9, 0, 1)
        hn = (h - h.min()) / (h.max() - h.min())
        rgb = np.stack([hn * 200 + 40, shade * 180 + 40, (1 - hn) * 150 + 60], -1).astype(np.uint8)
        im = Image.fromarray(rgb).resize((B.MW * 2, B.MH * 2), Image.BILINEAR)
        im.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'dem-preview.png'))
