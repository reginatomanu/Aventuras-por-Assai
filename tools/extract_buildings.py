"""Extrai as edificações reais de Assaí (shapefile de pegadas, SIRGAS 2000 / UTM 22S) para JSON no
sistema GIRADO do jogo (o mesmo de tools/build_world_map.py: eixo u/v em METROS, ruas retas).

Entrada : assets/src/edificacoes_assai.shp
Saída   : assets/src/buildings.json  -> {"origin":..., "b":[[u, v, w, h, ang, area], ...]}
          u, v   centro do retângulo mínimo, em metros no sistema girado (independe da escala M do mapa)
          w, h   largura (eixo u/leste-oeste) e altura (eixo v/norte-sul) em metros, já na orientação da grade
          ang    desvio em graus do retângulo em relação à grade (0 quando < 12°: prédio alinhado à rua)
          area   área real da pegada em m²
Uso: python tools/extract_buildings.py
"""
import json
import math
import os
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_world_map as B  # noqa: E402

SHP = os.path.join(ROOT, 'assets', 'src', 'edificacoes_assai.shp')
OUT = os.path.join(ROOT, 'assets', 'src', 'buildings.json')


def read_shp(path):
    f = open(path, 'rb').read()
    pos, out = 100, []
    while pos < len(f):
        _, cl = struct.unpack('>ii', f[pos:pos + 8])
        pos += 8
        d = f[pos:pos + cl * 2]
        pos += cl * 2
        if struct.unpack('<i', d[:4])[0] == 0:
            continue
        nparts, npts = struct.unpack('<ii', d[36:44])
        parts = list(struct.unpack('<%di' % nparts, d[44:44 + 4 * nparts])) + [npts]
        pts = struct.unpack('<%dd' % (2 * npts), d[44 + 4 * nparts:44 + 4 * nparts + 16 * npts])
        out.append([(pts[2 * i], pts[2 * i + 1]) for i in range(parts[1])])  # só o anel externo
    return out


def utm22s_to_latlon(E, N):
    a, f, k0 = 6378137.0, 1 / 298.257222101, 0.9996
    n = f / (2 - f)
    A = a / (1 + n) * (1 + n ** 2 / 4 + n ** 4 / 64)
    x, y = E - 500000.0, N - 10000000.0
    b1 = n / 2 - 2 * n ** 2 / 3 + 37 * n ** 3 / 96
    b2 = n ** 2 / 48 + n ** 3 / 15
    b3 = 17 * n ** 3 / 480
    xi, eta = y / (k0 * A), x / (k0 * A)
    xi_ = xi - sum(b * math.sin(2 * j * xi) * math.cosh(2 * j * eta) for j, b in ((1, b1), (2, b2), (3, b3)))
    eta_ = eta - sum(b * math.cos(2 * j * xi) * math.sinh(2 * j * eta) for j, b in ((1, b1), (2, b2), (3, b3)))
    chi = math.asin(math.sin(xi_) / math.cosh(eta_))
    d1, d2, d3 = 2 * n - 2 * n ** 2 / 3 - 2 * n ** 3, 7 * n ** 2 / 3 - 8 * n ** 3 / 5, 56 * n ** 3 / 15
    lat = chi + d1 * math.sin(2 * chi) + d2 * math.sin(4 * chi) + d3 * math.sin(6 * chi)
    lon = math.radians(-51.0) + math.atan2(math.sinh(eta_), math.cos(xi_))
    return math.degrees(lat), math.degrees(lon)


def hull(pts):
    pts = sorted(set(pts))
    if len(pts) < 3:
        return pts
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


def min_rect(pts):
    """Retângulo de menor área: (cu, cv, w, h, ang) com ang em graus em (-45, 45]."""
    h = hull(pts)
    best = None
    for i in range(len(h)):
        dx, dy = h[(i + 1) % len(h)][0] - h[i][0], h[(i + 1) % len(h)][1] - h[i][1]
        L = math.hypot(dx, dy)
        if L < 1e-9:
            continue
        c, s = dx / L, dy / L
        us = [p[0] * c + p[1] * s for p in h]
        vs = [-p[0] * s + p[1] * c for p in h]
        w, hh = max(us) - min(us), max(vs) - min(vs)
        if best is None or w * hh < best[0]:
            cu, cv = (max(us) + min(us)) / 2, (max(vs) + min(vs)) / 2
            best = (w * hh, w, hh, math.atan2(s, c), c * cu - s * cv, s * cu + c * cv)
    _, w, hh, a, cx, cy = best
    a = math.degrees(a)
    while a > 45:
        a -= 90
        w, hh = hh, w
    while a <= -45:
        a += 90
        w, hh = hh, w
    return cx, cy, w, hh, a


def poly_area(p):
    return abs(sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))) / 2


def main():
    out = []
    for ring in read_shp(SHP):
        pts = [B.rot(*B.to_m(*utm22s_to_latlon(x, y))) for x, y in ring]
        cx, cy, w, h, ang = min_rect(pts)
        if not (B.U0 <= cx <= B.U1 and B.V0 <= cy <= B.V1):
            continue
        if abs(ang) < 12:
            ang = 0
        out.append([round(cx, 1), round(cy, 1), round(w, 1), round(h, 1), round(ang), round(poly_area(pts))])
    out.sort(key=lambda b: (round(b[1] / 120), b[0]))
    json.dump({'frame': 'rotated-m (u east, v south), ROT=%s, origin=Praca da Matriz' % B.ROT, 'n': len(out), 'b': out},
              open(OUT, 'w'), separators=(',', ':'))
    print('edificações no recorte do mapa:', len(out), '->', OUT)


if __name__ == '__main__':
    main()
