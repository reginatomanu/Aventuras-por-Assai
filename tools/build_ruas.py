# Gera o chão das ruas reais (OSM) como imagens de 512 px (assets/ruas/) + a grade de tiles e posições (js/ruas-map.js).
# Uso: python tools/build_ruas.py   (na raiz do projeto)
import sys, math, json, os
sys.path.insert(0, 'tools')
import numpy as np
from scipy import ndimage as ndi
from PIL import Image, ImageDraw
import build_world_map as B
URB = {'residential', 'living_street', 'tertiary', 'secondary', 'primary', 'unclassified', 'service', 'pedestrian'}
W_ = {'residential': 2, 'living_street': 2, 'unclassified': 2, 'tertiary': 2, 'secondary': 2, 'primary': 3, 'service': 1, 'pedestrian': 2}
ways = []
for wid, (tg, pts) in B.WAYS.items():
    hw = tg.get('highway')
    if hw in URB and not (hw == 'service'):
        ways.append((hw, tg.get('name', ''), [B.uv_of(*p) for p in pts]))
# recorte: área urbana = caixa das vias de bairro + 150 m
# mancha urbana: onde há edificações reais (shapefile) em densidade de cidade (grade de 50 m, vizinhança de 150 m)
bl = np.array(json.load(open(B.BUILDINGS))['b'], float)
G = 50.0
gu0, gv0 = bl[:, 0].min(), bl[:, 1].min()
gi = ((bl[:, 0] - gu0) // G).astype(int); gj = ((bl[:, 1] - gv0) // G).astype(int)
cnt = np.zeros((gj.max() + 1, gi.max() + 1)); np.add.at(cnt, (gj, gi), 1)
dens = ndi.uniform_filter(cnt, 3)
urb = ndi.binary_closing(dens > 1.5, iterations=2)
lab, n = ndi.label(urb); sizes = ndi.sum(urb, lab, range(1, n + 1)); urb = lab == (np.argmax(sizes) + 1)   # só a cidade (maior mancha)
urb = ndi.binary_fill_holes(urb)
jj, ii = np.nonzero(urb)
U0, U1 = gu0 + ii.min() * G - 100, gu0 + (ii.max() + 1) * G + 100
V0, V1 = gv0 + jj.min() * G - 100, gv0 + (jj.max() + 1) * G + 100
inurb = lambda u, v: (lambda i, j: 0 <= j < urb.shape[0] and 0 <= i < urb.shape[1] and ndi.binary_dilation(urb, iterations=2)[j, i])(int((u - gu0) // G), int((v - gv0) // G))
M = float(os.environ.get('M', 8))
# girado 90° no sentido anti-horário: o que era leste (Manoel Ribas) fica em cima e a avenida passa a ser horizontal
MW, MH = int((V1 - V0) / M) + 1, int((U1 - U0) / M) + 1
tf = lambda u, v: ((v - V0) / M, (U1 - u) / M)
asph = np.zeros((MH, MW), bool); med = np.zeros((MH, MW), bool); ave = np.zeros((MH, MW), bool)
URBD = ndi.binary_dilation(urb, iterations=2)
ok = lambda u, v: (lambda i, j: 0 <= j < URBD.shape[0] and 0 <= i < URBD.shape[1] and URBD[j, i])(int((u - gu0) // G), int((v - gv0) // G))
def clip(uv):
    segs, cur = [], []
    for p in uv:
        if ok(*p): cur.append(p)
        else:
            if len(cur) > 1: segs.append(cur)
            cur = []
    if len(cur) > 1: segs.append(cur)
    return segs
ways = [(hw, n, seg) for hw, n, uv in ways for seg in clip(uv)]
# ---- desenho vetorial: ruas no traçado real (só giradas 90°), linhas suaves, escala maior
MPX = 4.5 / 16                       # 4,5 m por tile de 16 px
P = lambda u, v: ((v - V0) / MPX, (U1 - u) / MPX)
RW = {'primary': 12, 'secondary': 9, 'tertiary': 8}   # largura de pista (m)
names = {}
for hw, nm, seg in ways:
    if nm: names.setdefault(nm, []).extend(seg)
mr = names.get('Rua Manoel Ribas'); av = names.get('Avenida Rio de Janeiro')
# centro: entre a Manoel Ribas e a avenida, perto da R. Brasil
cu = (np.mean([p[0] for p in mr]) + np.mean([p[0] for p in av])) / 2; cv = np.mean([p[1] for p in names['Rua Brasil']])
cx, cy = P(cu, cv)
allp = [P(*q) for _, _, sg in ways for q in sg]
ox = min(a for a, b in allp) - 60; oy = min(b for a, b in allp) - 60
Wd = int(max(a for a, b in allp) - ox + 60); Ht = int(max(b for a, b in allp) - oy + 60)
TILE, CHP = 16, 512
ox, oy = math.floor(ox), math.floor(oy)
MWt, MHt = -(-Wd // TILE), -(-Ht // TILE)
Wd, Ht = MWt * TILE, MHt * TILE
# classes por pixel: 1 meio-fio de fora, 2 calçada, 3 guia, 4 asfalto, 5 faixa amarela
cl = Image.new('L', (Wd, Ht), 0)
d = ImageDraw.Draw(cl)
def poly(seg): return [(P(*p)[0] - ox, P(*p)[1] - oy) for p in seg]
def stroke(seg, w, c):
    pts = poly(seg); d.line(pts, fill=c, width=int(w), joint='curve')
    for x, y in (pts[0], pts[-1]): d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=c)
AVE = 'Avenida Rio de Janeiro'
segs = [(RW.get(hw, 7) / MPX * (1.6 if nm == AVE else 1), seg) for hw, nm, seg in ways]
SW = 4.0 / MPX
for w, s in segs: stroke(s, w + 2 * SW + 4, 1)
for w, s in segs: stroke(s, w + 2 * SW, 2)
for w, s in segs: stroke(s, w + 4, 3)
for w, s in segs: stroke(s, w, 4)
for hw, nm, seg in ways:
    if hw in ('primary', 'secondary') or nm == AVE:
        pts = poly(seg)
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            L = math.hypot(x1 - x0, y1 - y0); k = 0
            while k < L:
                a, b = k / L, min(k + 24, L) / L
                d.line([(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a), (x0 + (x1 - x0) * b, y0 + (y1 - y0) * b)], fill=5, width=3)
                k += 48
A = np.asarray(cl)
# grade de tiles: 1 asfalto, 2 calçada, 0 resto (pelo que ocupa a maior parte do tile)
blk = A.reshape(MHt, TILE, MWt, TILE).swapaxes(1, 2).reshape(MHt, MWt, TILE * TILE)
nas = ((blk >= 4)).sum(2); nwk = ((blk >= 1) & (blk <= 3)).sum(2)
grid = np.where(nas >= 128, 1, np.where(nas + nwk >= 128, 2, 0)).astype(np.uint8)
# imagens por pedaço de 512 px (32 tiles), com transparência fora das ruas
PAL = [(0, 0, 0, 0), (168, 160, 146, 255), (212, 204, 189, 255), (226, 221, 212, 255), (85, 91, 101, 255), (242, 194, 48, 255)]
pal = np.array(PAL, np.uint8)
out = 'assets/ruas'; os.makedirs(out, exist_ok=True)
for f in os.listdir(out): os.remove(os.path.join(out, f))
have = []
for cy in range(-(-Ht // CHP)):
    for cx in range(-(-Wd // CHP)):
        sub = A[cy * CHP:(cy + 1) * CHP, cx * CHP:(cx + 1) * CHP]
        if not sub.any(): continue
        im = Image.fromarray(sub, 'P'); im.putpalette([c for rgba in PAL for c in rgba[:3]] + [0] * (768 - 18))
        im.info['transparency'] = 0
        im.save(f'{out}/{cx}_{cy}.png', optimize=True, transparency=0); have.append(f'{cx},{cy}')
# posições reais (em tiles) da Igreja Matriz e da praça, e caixas das ruas com nome
def way_tiles(wid): return [((P(*B.uv_of(*q))[0] - ox) / TILE, (P(*B.uv_of(*q))[1] - oy) / TILE) for q in B.WAYS[wid][1]]
church = way_tiles(237461134); park = way_tiles(237461145)
def bbox(pts): xs, ys = [p[0] for p in pts], [p[1] for p in pts]; return [round(min(xs), 2), round(min(ys), 2), round(max(xs), 2), round(max(ys), 2)]
streets = {}
for hw, nm, seg in ways:
    if nm:
        b = bbox([((P(*q)[0] - ox) / TILE, (P(*q)[1] - oy) / TILE) for q in seg])
        o = streets.get(nm); streets[nm] = b if not o else [min(o[0], b[0]), min(o[1], b[1]), max(o[2], b[2]), max(o[3], b[3])]
# RLE da grade
flat = grid.ravel(); runs = []; i = 0
while i < len(flat):
    j = i
    while j < len(flat) and flat[j] == flat[i] and j - i < 4000: j += 1
    runs.append(f'{flat[i]}{j - i}'); i = j
js = ("'use strict';\n// GERADO por tools/build_ruas.py — não editar à mão. Ruas reais de Assaí (OpenStreetMap), giradas 90° (avenida na horizontal).\n"
      f"const RUAS = {json.dumps({'mw': MWt, 'mh': MHt, 'scale': 4.5, 'chunks': have, 'church': [round(x, 2) for p in church for x in p], 'park': [round(x, 2) for p in park for x in p], 'streets': streets}, ensure_ascii=False)};\n"
      f"RUAS.grid = '{','.join(runs)}';\n")
open('js/ruas-map.js', 'w', encoding='utf-8').write(js)
print('mapa', MWt, 'x', MHt, 'tiles;', len(have), 'pedaços;', 'js', len(js) // 1024, 'KiB; igreja', bbox(church), 'praça', bbox(park))

