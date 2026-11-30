"""Gera assets/char-sheet.png (atlas limpo) a partir da sheet original em alta resolucao.

O que faz para cada quadro:
  1. apaga as etiquetas (IDLE, WALK...);
  2. separa quadros encostados "crescendo" a partir do corpo de cada um (nao corta a aba do chapeu);
  2b. mantem so o corpo principal (descarta etiquetas e pedacos de outros quadros);
  3. remove o halo semitransparente e tapa furinhos no alfa;
  4. reduz UMA vez (Lanczos, alfa pre-multiplicado) para o tamanho exato que aparece na tela;
  5. alfa binario (0/255) + contorno escuro de 1px -> borda nitida, sem franja.

Uso:  python tools/build_char_atlas.py
Saida: assets/char-sheet.png, assets/char-jump.png e o bloco CHAR_ANIMS impresso (colar em js/sprites.js).
"""
import json
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'src', 'char-sheet-original.png')
OUTS = {
    'main': os.path.join(ROOT, 'assets', 'char-sheet.png'),  # parado, andando, dano
    'jump': os.path.join(ROOT, 'assets', 'char-jump.png'),   # conjunto separado do pulo
}

# Altura (em pixels do canvas 1536x864) do quadro idle de cada personagem.
TARGET_IDLE_H = {'male': 118, 'female': 110}

# Faixas da sheet original: (y0, y1, x0, x1, nº de quadros nesse trecho)
ROWS = {
    'female': {
        'idle': (100, 270, 29, 290, 3),
        'walk': (100, 270, 317, 586, 3),
        'run':  (100, 270, 613, 871, 3),
        'jump': (100, 270, 914, 1023, 1),
        'fall': (100, 270, 1064, 1262, 2),
        'hurt': (300, 485, 37, 274, 2),
    },
    'male': {
        'idle': (560, 785, 22, 297, 3),
        'walk': (560, 785, 313, 593, 3),
        'run':  (560, 785, 608, 877, 3),
        'jump': (560, 785, 910, 1035, 1),
        'fall': (560, 785, 1056, 1267, 2),
        'hurt': (785, 1005, 22, 280, 2),
    },
}

# Quais quadros cada animacao usa no jogo (indice dentro do trecho) + metadados de caminhada.
WALK_META = [
    dict(dur=1.25, bob=0, step=True),
    dict(dur=0.80, bob=-1, step=False),
    dict(dur=1.25, bob=0, step=True),
    dict(dur=0.80, bob=-1, step=False),
]
# Regra: so usar quadros que NAO encostam em nenhum vizinho na sheet original.
# (Os idle 1 e 2 do José se sobrepoem na aba do chapeu: a parte de baixo nao existe na imagem.)
# José alterna só dois quadros de passada: ritmo igual nos dois, senão parece mancar
WALK_META_TWO = [
    dict(dur=1.0, bob=0, step=True),
    dict(dur=1.0, bob=-1, step=True),
    dict(dur=1.0, bob=0, step=True),
    dict(dur=1.0, bob=-1, step=True),
]
USE = {
    # anim: (arquivo, trecho da sheet original, quadros)
    'male': {
        'idle': ('main', 'idle', [0]),
        'walk': ('main', 'walk', [1, 2, 1, 2]),  # só os quadros de lado (o 1º está de frente e fazia ele "rebolar")
        'hurt': ('main', 'hurt', [0]),
        'jump': ('jump', 'jump', [0]),   # subindo
        'fall': ('jump', 'fall', [0]),   # descendo
        'land': ('jump', 'fall', [1]),   # aterrissagem (agachado)
    },
    'female': {
        'idle': ('main', 'idle', [1, 2]),
        'walk': ('main', 'walk', [0, 1, 2, 1]),
        'hurt': ('main', 'hurt', [0]),
        'jump': ('jump', 'jump', [0]),
        'fall': ('jump', 'fall', [0]),
        'land': ('jump', 'fall', [1]),
    },
}
PAD = 8  # espaco entre quadros no atlas: cada um fica isolado na propria celula


def split_columns(alpha_band, k):
    """Divide um trecho com k quadros encostados, cortando nos vales de menor ocupacao."""
    w = alpha_band.shape[1]
    if k == 1:
        return [(0, w)]
    col = alpha_band.sum(0).astype(float)
    cuts = [0]
    for i in range(1, k):
        guess = int(w * i / k)
        lo, hi = max(guess - w // (3 * k), 1), min(guess + w // (3 * k), w - 1)
        cuts.append(lo + int(np.argmin(col[lo:hi])))
    cuts.append(w)
    return list(zip(cuts[:-1], cuts[1:]))


def clean_mask(rgba):
    a = rgba[..., 3]
    m = a >= 128
    lab, n = ndi.label(m)
    if n == 0:
        return m
    sizes = ndi.sum(m, lab, range(1, n + 1))
    main = lab == (int(np.argmax(sizes)) + 1)
    near = ndi.binary_dilation(main, iterations=5)
    keep = main.copy()
    for i, s in enumerate(sizes):
        comp = lab == i + 1
        if s >= 12 and (comp & near).any():
            keep |= comp
    # tapa furinhos internos pequenos (sobras do recorte), preserva vaos grandes (entre bracos/pernas)
    holes = ndi.binary_fill_holes(keep) & ~keep
    hl, hn = ndi.label(holes)
    if hn:
        hs = ndi.sum(holes, hl, range(1, hn + 1))
        for i, s in enumerate(hs):
            if s <= 40:
                keep |= hl == i + 1
    return keep


def geodesic_assign(mask, seeds):
    """Cada pixel opaco vai para a semente mais proxima *andando por dentro do desenho*.
    Assim a aba do chapeu que encosta no quadro vizinho continua com o proprio dono,
    em vez de ser fatiada por um corte reto de coluna."""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    q = deque()
    for sid, sm in seeds:
        ys, xs = np.where(sm & mask)
        for y, x in zip(ys, xs):
            if lab[y, x] == 0:
                lab[y, x] = sid
                q.append((y, x))
    while q:
        y, x = q.popleft()
        sid = lab[y, x]
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and lab[ny, nx] == 0:
                lab[ny, nx] = sid
                q.append((ny, nx))
    return lab


def repair_top(cell, m, pan):
    """Reconstroi o topo do personagem onde a etiqueta foi desenhada POR CIMA dele na sheet.

    Nesses pontos o chapeu termina numa linha reta logo abaixo da etiqueta. O topo e
    refeito seguindo a curva das laterais (parabola ajustada ao contorno vizinho),
    pintado com a cor do proprio chapeu e fechado com o contorno escuro.
    Altera cell e m no lugar; devolve quantas colunas foram reconstruidas."""
    h, w = m.shape
    cols = np.where(m.any(0))[0]
    if not len(cols):
        return 0
    top = np.full(w, -1)
    top[cols] = m[:, cols].argmax(0)
    occl = [x for x in cols if top[x] > 0 and pan[max(0, top[x] - 4):top[x], x].any()]
    if len(occl) < 5:
        return 0
    occl = np.array(occl)
    flat = int(np.median(top[occl]))
    lo, hi = occl.min(), occl.max()
    side = [x for x in cols if (lo - 30 <= x < lo or hi < x <= hi + 30) and flat < top[x] < flat + 30]
    if len(side) < 6:
        return 0
    a, b, c = np.polyfit(side, top[side], 2)
    if a <= 0:
        return 0
    dark = cell[m & (cell[..., :3].max(-1) < 70)]
    outline = np.median(dark[:, :3], 0).astype(np.uint8) if len(dark) else np.array([30, 20, 18], np.uint8)
    new = np.zeros_like(m)
    for x in range(lo, hi + 1):
        ynew = int(round(a * x * x + b * x + c))
        ynew = max(ynew, flat - 16, 0)
        for y in range(ynew, flat + 1):
            if m[y, x]:
                continue
            d = flat - y
            sy = min(h - 1, flat + 3 + d % 4)
            if m[sy, x]:
                cell[y, x, :3] = cell[sy, x, :3]
                cell[y, x, 3] = 255
                new[y, x] = True
    m |= new
    ring = new & ~ndi.binary_erosion(m, iterations=2)
    cell[ring, :3] = outline
    return int(hi - lo + 1)


def extract_row(src, y0, y1, runs, panel=None):
    """runs: lista de (nome, x0, x1, k) que dividem a mesma faixa horizontal."""
    band = src[y0:y1]
    mask = band[..., 3] >= 128
    hgt = y1 - y0
    seeds, owners = [], []
    for name, x0, x1, k in runs:
        for j, (a, b) in enumerate(split_columns(mask[:, x0:x1], k)):
            cx = x0 + (a + b) // 2
            sm = np.zeros_like(mask)
            # semente no tronco/pernas (longe da aba do chapeu, que e o que encosta nos vizinhos)
            sm[int(hgt * 0.50):int(hgt * 0.88), cx - 6:cx + 7] = True
            seeds.append((len(seeds) + 1, sm))
            owners.append((name, j))
    lab = geodesic_assign(mask, seeds)
    out = {name: [] for name, *_ in runs}
    touches = {name: [] for name, *_ in runs}
    for sid, (name, j) in enumerate(owners, start=1):
        own = lab == sid
        ring = ndi.binary_dilation(own, iterations=2) & ~own
        touches[name].append(bool((ring & (lab > 0)).any()))
        cell = band.copy()
        cell[~own] = 0
        m = clean_mask(cell)
        if panel is not None:
            repaired = repair_top(cell, m, panel[y0:y1])
            if repaired:
                print(f'// topo reconstruido: {name}[{j}] ({repaired} colunas tampadas pela etiqueta)', file=sys.stderr)
        ys, xs = np.where(m)
        cy0, cy1, cx0, cx1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        fr = cell[cy0:cy1, cx0:cx1].copy()
        fr[..., 3] = np.where(m[cy0:cy1, cx0:cx1], 255, 0)
        out[name].append(fr)
    return out, touches


def downscale(rgba, s):
    im = Image.fromarray(rgba, 'RGBA')
    w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
    pm = im.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
    arr = np.array(pm)
    # alfa a partir da mascara reduzida (sem franja)
    mask = np.array(Image.fromarray(rgba[..., 3]).resize((w, h), Image.BOX)) >= 128
    arr[..., 3] = np.where(mask, 255, 0)
    rgb = Image.fromarray(arr[..., :3]).filter(ImageFilter.UnsharpMask(radius=0.8, percent=60, threshold=2))
    arr[..., :3] = np.array(rgb)
    # contorno: anel externo de 1px puxado para a cor escura do proprio traco
    edge = mask & ~ndi.binary_erosion(mask)
    dark = np.array([38, 24, 22], float)
    arr[edge, :3] = (arr[edge, :3] * 0.35 + dark * 0.65).astype(np.uint8)
    arr[~mask] = 0
    return arr


def remove_labels(src):
    """Apaga as etiquetas azul-marinho (IDLE, WALK...) sem encostar no personagem.

    So remove os pixels do proprio painel (e o texto dentro dele). A borda clarinha
    do painel e apagada crescendo apenas sobre pixels "frios" (azulados/cinza):
    pixels quentes (chapeu, pele, lenco) nunca sao apagados."""
    r, g, b = (src[..., i].astype(int) for i in range(3))
    opaque = src[..., 3] >= 128
    navy = opaque & (b > r + 25) & (b > g + 12) & (r < 110)
    lab, n = ndi.label(navy)
    panel = np.zeros_like(navy)
    for i, sl in enumerate(ndi.find_objects(lab)):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if w >= 40 and h >= 12:  # painel retangular, nao um detalhe azul do personagem
            panel[sl] |= ndi.binary_fill_holes(lab[sl] == i + 1)
    cold = ~((r > b + 15) & (r > g + 5))
    for _ in range(4):
        panel |= ndi.binary_dilation(panel) & cold
    src = src.copy()
    src[panel] = 0
    return src, panel


def pack(arrs):
    """Empacota em linhas de ate 1024px, cada quadro isolado com PAD de folga."""
    x = y = PAD
    row_h = 0
    rects = []
    for arr in arrs:
        h, w = arr.shape[:2]
        if x + w + PAD > 1024:
            x, y = PAD, y + row_h + PAD
            row_h = 0
        rects.append((x, y, w, h))
        x += w + PAD
        row_h = max(row_h, h)
    H = y + row_h + PAD
    atlas = np.zeros((H, 1024, 4), np.uint8)
    for (x, y, w, h), arr in zip(rects, arrs):
        atlas[y:y + h, x:x + w] = arr
    return atlas, rects


def main():
    src, panel = remove_labels(np.array(Image.open(SRC).convert('RGBA')))
    packed = {k: [] for k in OUTS}
    anims = {}
    for ch, rows in ROWS.items():
        bands = {}
        for name, (y0, y1, x0, x1, k) in rows.items():
            bands.setdefault((y0, y1), []).append((name, x0, x1, k))
        raw, touch = {}, {}
        for (y0, y1), runs in bands.items():
            fr, t = extract_row(src, y0, y1, runs, panel)
            raw.update(fr)
            touch.update(t)
        bad = [f'{ch}.{run}[{i}]' for _, run, ids in USE[ch].values() for i in set(ids) if touch[run][i]]
        if bad:
            sys.exit('Quadros encostados em vizinhos (seriam cortados): ' + ', '.join(bad))
        s = TARGET_IDLE_H[ch] / raw['idle'][0].shape[0]
        anims[ch] = {}
        for name, (sheet, run, idxs) in USE[ch].items():
            cache = {}
            anims[ch][name] = []
            for i in idxs:
                if i not in cache:
                    cache[i] = len(packed[sheet])
                    packed[sheet].append(downscale(raw[run][i], s))
                anims[ch][name].append((sheet, cache[i]))
    rects = {}
    for sheet, arrs in packed.items():
        atlas, rects[sheet] = pack(arrs)
        Image.fromarray(atlas, 'RGBA').save(OUTS[sheet], optimize=True)
        print(f'// {os.path.basename(OUTS[sheet])}: 1024x{atlas.shape[0]}', file=sys.stderr)

    lines = ['const CHAR_ANIMS = {']
    for ch, label in (('male', 'José'), ('female', 'Sakura')):
        lines.append(f'  // {label}')
        lines.append(f'  {ch}: {{')
        for name, ids in anims[ch].items():
            items = []
            for j, (sheet, pid) in enumerate(ids):
                x, y, w, h = rects[sheet][pid]
                # âncora horizontal = centro da cabeça (40% de cima). Centralizar pela cabeça, e não pela caixa
                # do quadro, evita que o personagem "rebole" quando braços e pernas mudam a largura do quadro.
                arr = packed[sheet][pid]
                top = arr[:max(1, int(h * 0.4)), :, 3] > 0
                ax = int(round(np.nonzero(top)[1].mean())) if top.any() else w // 2
                extra = f", ax: {ax}"
                extra += f", img: '{sheet}'" if sheet != 'main' else ''
                if name == 'walk':
                    m = (WALK_META_TWO if ch == 'male' else WALK_META)[j]
                    extra += f", dur: {m['dur']:.2f}, bob: {m['bob']}, step: {json.dumps(m['step'])}"
                items.append(f'{{ x: {x}, y: {y}, w: {w}, h: {h}{extra} }}')
            lines.append(f'    {name}: [' + ', '.join(items) + '],')
        lines.append('  },')
    lines.append('};')
    sys.stdout.reconfigure(encoding='utf-8')
    print('\n'.join(lines))


if __name__ == '__main__':
    main()
