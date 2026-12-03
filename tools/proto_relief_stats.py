"""PROTOTIPO (Ciclo 4, tarefa 1): estatisticas do relevo REAL (assets/src/height.npy) no miolo e nas ruas.
Uso: python tools/proto_relief_stats.py   (so le; nao grava nada)"""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_world_map as B

h = np.load(os.path.join(B.ROOT, 'assets', 'src', 'height.npy'))     # grade de 6 m (MH x MW), metros
MH, MW = h.shape
assert (MH, MW) == (B.MH, B.MW)
# miolo em tiles (grade de 6 m)
x0, x1 = int(B.AX_U.fwd(B.UC0)), int(B.AX_U.fwd(B.UC1)); y0, y1 = int(B.AX_V.fwd(B.VC0)), int(B.AX_V.fwd(B.VC1))
core = h[y0:y1, x0:x1]
print('miolo tiles x', x0, x1, 'y', y0, y1, 'altura min/max/med', core.min().round(1), core.max().round(1), np.median(core).round(1))
for step in (4.0, 3.0):
    lv = np.round((h - 480) / step).astype(int)
    c = lv[y0:y1, x0:x1]
    chg = np.zeros(c.shape, bool)
    chg[:, :-1] |= c[:, :-1] != c[:, 1:]; chg[:, 1:] |= c[:, :-1] != c[:, 1:]
    chg[:-1, :] |= c[:-1, :] != c[1:, :]; chg[1:, :] |= c[:-1, :] != c[1:, :]
    print(f'nivel de {step:g} m: {c.max()-c.min()+1} niveis no miolo; tiles com vizinho de outro nivel: {chg.sum()} de {c.size} ({100*chg.mean():.0f}%)')
# inclinacao (% = subida/distancia), grade de 6 m
gy, gx = np.gradient(h, 6.0)
slope = np.hypot(gx, gy) * 100
s = slope[y0:y1, x0:x1]
print('inclinacao miolo (%): mediana', np.median(s).round(1), 'p90', np.percentile(s, 90).round(1), 'max', s.max().round(1))
# ruas nomeadas: inclinacao ao longo de cada via (amostra a cada ~12 m), agrupada por nome
def hsamp(x, y):
    xi, yi = min(MW - 1, max(0, int(x))), min(MH - 1, max(0, int(y)))
    return h[yi, xi]
agg = {}
for tg, pts in B.osm_ways():
    hw = tg.get('highway')
    if hw not in ('residential', 'tertiary', 'secondary', 'primary', 'living_street', 'unclassified'):
        continue
    name = tg.get('name') or '(sem nome)'
    for a, b in zip(pts, pts[1:]):
        L = math.hypot((b[0] - a[0]) * 6, (b[1] - a[1]) * 6)
        if L < 12:
            continue
        # so o miolo
        if not (x0 <= a[0] < x1 and y0 <= a[1] < y1):
            continue
        dh = hsamp(*b) - hsamp(*a)
        e = agg.setdefault(name, [0.0, 0.0, [], (a[0], a[1])])
        e[0] += L; e[1] += abs(dh); e[2].append((abs(dh) / L * 100, int(a[0]), int(a[1])))
rows = []
for name, (L, dh, segs, first) in agg.items():
    if L < 100:
        continue
    worst = max(segs)
    rows.append((dh / L * 100, name, L, worst[0], worst[1], worst[2]))
rows.sort(reverse=True)
print('ruas mais ingremes do miolo (inclinacao media | maior trecho | tile da grade 6 m):')
for m, name, L, w, x, y in rows[:12]:
    print(f'  {name[:34]:34s} {L:5.0f} m  media {m:4.1f}%  pior trecho {w:4.1f}% em tile ({x},{y})')
allsl = [sg[0] for v in agg.values() for sg in v[2]]
print('trechos de rua com mais de 15%:', sum(1 for v in allsl if v > 15), 'de', len(allsl), '| mais de 20%:', sum(1 for v in allsl if v > 20))
print('declive total na Av. Rio de Janeiro:', {k: (round(v[1]), round(v[0])) for k, v in agg.items() if 'Rio de Janeiro' in k})
