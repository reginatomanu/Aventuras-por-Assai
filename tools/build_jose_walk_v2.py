"""Andar de 4 quadros do José (recortes de cut_jose_walk_v2.py) repintado pixel a pixel na arte 64x64.

1. Reduz cada quadro para 64x64 (mesma altura do José atual).
2. Troca cada pixel pela cor mais próxima da paleta do José atual (heroes-v3), para as cores baterem.
3. Corrige a roupa que a prancha troca entre quadros: camisa esverdeada ou vermelha vira a camisa creme
   (mantendo o tom claro/escuro do pixel); o lenço vermelho fica só na altura do pescoço.
Saída: assets/src/herois_recortes/jose_v2_64/<anim>_N.png e docs/arte/jose-andar-comparacao.gif
"""
from pathlib import Path
import glob
import numpy as np
from PIL import Image, ImageEnhance, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets/src/herois_recortes/jose_v2'
OUT = ROOT / 'assets/src/herois_recortes/jose_v2_64'
N, Z = 64, 4
NAMES = ['andar_frente', 'andar_tras', 'andar_direita']

sheet = Image.open(ROOT / 'assets/heroes-v3.png').convert('RGBA')
jose = np.array(sheet.crop((0, 128, 16 * 128, 256)))[::2, ::2]           # José atual em 64 px
pal = np.unique(jose[jose[:, :, 3] > 0][:, :3], axis=0).astype(int)
lum = lambda c: c @ np.array([.3, .59, .11])
# tons da camisa creme do José atual (claros e pouco saturados)
creme = pal[(lum(pal) > 150) & (pal.max(1) - pal.min(1) < 70) & (pal[:, 0] >= pal[:, 2])]
creme = creme[np.argsort(lum(creme))]


def nearest(px, P):
    d = ((px[:, None, :] - P[None, :, :]) * np.array([3, 4, 2])) ** 2
    return P[d.sum(2).argmin(1)]


def reduce(name, k):
    hs = np.median([Image.open(f).height for f in glob.glob(str(SRC / f'{name}_*.png'))])
    im = Image.open(SRC / f'{name}_{k}.png').convert('RGBA')
    a = im.split()[3]; im = ImageEnhance.Color(im.convert('RGB')).enhance(1.35); im.putalpha(a)
    sc = 58 / hs
    s = np.array(im.resize((round(im.width * sc), round(im.height * sc)), Image.BOX)).astype(int)
    c = np.zeros((N, N, 4), int)
    h, w = s.shape[:2]; x0, y0 = (N - w) // 2, N - 1 - h
    c[y0:y0 + h, x0:x0 + w] = s
    c[:, :, 3] = np.where(c[:, :, 3] > 128, 255, 0)
    return c


def repaint(c):
    m = c[:, :, 3] > 0
    px = c[m][:, :3]
    r, g, b = px.T
    ys = np.where(m)[0]
    top = ys.min(); hgt = ys.max() - top
    rel = (ys - top) / hgt                                     # 0 = topo do chapéu, 1 = pés
    green = (g > r - 5) & (g > b + 15) & (lum(px) > 110)     # camisa esverdeada
    red = (r > g + 70) & (r > 150) & (rel > 0.52) & (rel < 0.75)   # vermelho abaixo do pescoço = camisa trocada
    fix = green | red
    out = nearest(px, pal)
    if fix.any():
        L = lum(px[fix]).clip(0, 255)
        L = np.interp(L, [L.min(), L.max() + 1e-6], [0, len(creme) - 1]) if L.max() > L.min() else np.full(len(L), len(creme) - 1)
        out[fix] = creme[np.round(L).astype(int)]
    c = c.copy(); c[m, :3] = out
    # borda clara (franja do fundo) sai
    from scipy import ndimage as ndi
    m = c[:, :, 3] > 0
    bord = m & ~ndi.binary_erosion(m)
    light = np.zeros_like(m); light[m] = lum(c[m][:, :3]) > 175
    c[bord & light, 3] = 0
    return c.astype(np.uint8)


def add_scarf(frames):
    """o lenço só aparece direito no quadro 4: copia o nó do pescoço dele para os outros, alinhando pelo topo"""
    ref = frames[3]
    m = ref[:, :, 3] > 0
    top = np.where(m.any(1))[0][0]
    r, g, b = ref[:, :, 0].astype(int), ref[:, :, 1].astype(int), ref[:, :, 2].astype(int)
    scarf = m & (r > g + 60) & (r > 140)
    ys, xs = np.where(scarf)
    keep = (ys - top >= 24) & (ys - top <= 30)    # só o nó do pescoço (acima é o chapéu)
    ys, xs = ys[keep], xs[keep]
    for f in frames[:2]:                        # o quadro 3 já tem o lenço dele
        t = np.where((f[:, :, 3] > 0).any(1))[0][0]
        dy = t - top
        for y, x in zip(ys + dy, xs):
            if 0 <= y < N and f[y, x, 3] > 0:
                f[y, x] = ref[y - dy, x]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    frames = {n: [repaint(reduce(n, k)) for k in range(1, 5)] for n in NAMES}
    add_scarf(frames['andar_direita'])
    for n, L in frames.items():
        for k, c in enumerate(L, 1):
            Image.fromarray(c).save(OUT / f'{n}_{k}.png')
    big = lambda c: Image.fromarray(c).resize((N * Z, N * Z), Image.NEAREST)
    cur = lambda col: sheet.crop((col * 128, 128, (col + 1) * 128, 256)).resize((N * Z, N * Z), Image.NEAREST)
    gif = []
    for t in range(8):
        f = Image.new('RGBA', (3 * N * Z + 150, 2 * N * Z), (95, 140, 90, 255))
        d = ImageDraw.Draw(f)
        d.text((10, N * Z // 2), 'ATUAL\n(3 quadros)', fill='white'); d.text((10, N * Z * 3 // 2), 'NOVO\n(4 quadros)', fill='white')
        for i, (col, n) in enumerate([(4, 'andar_frente'), (8, 'andar_tras'), (12, 'andar_direita')]):
            f.alpha_composite(cur(col + t % 4), (150 + i * N * Z, 0))
            f.alpha_composite(big(frames[n][t % 4]), (150 + i * N * Z, N * Z))
        gif.append(f.convert('RGB'))
    gif[0].save(ROOT / 'docs/arte/jose-andar-comparacao.gif', save_all=True, append_images=gif[1:], duration=180, loop=0)
    strip = Image.new('RGB', (4 * N * Z, N * Z), (95, 140, 90))
    for k in range(4):
        strip.paste(big(frames['andar_direita'][k]), (k * N * Z, 0), big(frames['andar_direita'][k]))
    strip.save(ROOT / 'docs/arte/jose-andar-lado-repintado.png')
    print(len(pal), 'cores na paleta;', len(creme), 'tons de creme')


if __name__ == '__main__':
    main()
