"""Lê os tiles de elevação (AWS Terrain Tiles / Terrarium, z14, ~9 m/pixel; fonte SRTM e outras, dado aberto) e
amostra a altitude (m) em cada tile do mapa do jogo. Saída: assets/src/height.npy (float32, shape MH x MW).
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


def sample(big):
    n = 2 ** Z
    h = np.zeros((B.MH, B.MW), np.float32)
    ys, xs = np.mgrid[0:B.MH, 0:B.MW]
    lat = np.zeros_like(h); lon = np.zeros_like(h)
    for ty in range(B.MH):
        for tx in range(B.MW):
            lat[ty, tx], lon[ty, tx] = B.tile_center_latlon(tx, ty)
    px = ((lon + 180) / 360 * n - X0) * 256
    py = ((1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - Y0) * 256
    h = ndi.map_coordinates(big, [py, px], order=1, mode='nearest')
    return h.astype(np.float32)


if __name__ == '__main__':
    big = load()
    h = ndi.gaussian_filter(sample(big), 1.0)
    np.save(os.path.join(ROOT, 'assets', 'src', 'height.npy'), h)
    print('altitude min/max (m):', h.min(), h.max())
    if '--preview' in sys.argv:
        gy, gx = np.gradient(h)
        shade = np.clip(0.5 + (gx * 0.7 - gy * 0.7) * 0.9, 0, 1)
        hn = (h - h.min()) / (h.max() - h.min())
        rgb = np.stack([hn * 200 + 40, shade * 180 + 40, (1 - hn) * 150 + 60], -1).astype(np.uint8)
        im = Image.fromarray(rgb).resize((B.MW * 2, B.MH * 2), Image.BILINEAR)
        im.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'dem-preview.png'))
