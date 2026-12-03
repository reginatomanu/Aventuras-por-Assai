"""Gera o mapa do mundo aberto (js/world-map.js) a partir da geografia REAL de Assaí  (versão "mapa reduzido", Ciclo 4).

Fontes:
  - Ruas, praças, lagos, córregos e lotes (escolas, ginásio, estádios...): OpenStreetMap (assets/src/osm-assai.json, ODbL).
  - Cobertura do solo (mata, pasto, lavoura, terra roxa): satélite classificado, guardada em assets/src/landcover.png
    na grade ANTIGA (6 m no miolo / 13 m na zona rural, constantes LEGACY_*). É reamostrada para a grade nova aqui.
        python tools/build_world_map.py --satellite mosaico.jpg --sat-origin 47017 74286 --sat-zoom 17   (refaz o landcover na grade antiga)
  - Densidade de construções (para saber onde é cidade): assets/src/buildings.json (shapefile de pegadas, em metros).
  - Pontos turísticos: Google Maps / OpenStreetMap / fichas de docs/pesquisa/.

ESCALA (decisão da usuária: mapa reduzido e proporcional)
  - Cidade inteira: M = 10 m por tile, nos dois eixos (miolo uniforme).
  - Fora da cidade o mapa é COMPRIMIDO por faixas (classe Axis; ver AX_U / AX_V): >= 20 m/tile na zona rural.
    Perto da Lagoa Kato a faixa é de 12 m/tile para a lagoa não ficar esticada.
  - Mapa girado ROT graus para a grade de ruas ficar reta (a grade real é ~66°).
  - Por que 10 m e não 8 ou 9: a cidade urbanizada tem ~2,6 km x 2,8 km (bairros do sudoeste incluídos). A 8 m seriam
    ~330 x 350 tiles e a 9 m ~290 x 310 + faixas rurais; só 10 m cabe em ~300 x 300 mantendo o miolo uniforme.
    Quarteirão real = ~120 m = 12 tiles; rua local = 2 de asfalto + 1 de calçada de cada lado = 4 tiles, então sobram
    ~8 tiles livres por quarteirão (80 m): todo prédio de marco (maior pegada real: 67 x 64 m) cabe.

Uso: python tools/build_world_map.py        (MAP_PREVIEW=arquivo.png para salvar uma imagem de conferência)
"""
import base64
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OSM = os.path.join(ROOT, 'assets', 'src', 'osm-assai.json')
BUILDINGS = os.path.join(ROOT, 'assets', 'src', 'buildings.json')
LANDCOVER = os.path.join(ROOT, 'assets', 'src', 'landcover.png')
OUT = os.path.join(ROOT, 'js', 'world-map.js')

LAT0, LON0 = -23.3765, -50.8440      # centro de referência (Praça da Matriz)
M = 10.0                              # metros por tile no miolo (cidade inteira)
ROT = 24.0                            # graus: a grade real (66°) vira vertical/horizontal
KM = 111320.0
COSL = math.cos(math.radians(-LAT0))

# Tiles (mesmos números de WT em js/world-art.js)
T = dict(GRASS=0, MEADOW=1, HILL=2, CLIFF=3, STAIRS=4, ROAD=5, CROSS_H=6, CROSS_V=7, SIDEWALK=8, PLAZA=9,
         DIRT=10, PATH=11, SAND=12, WATER=13, RIVER=14, SOY=15, COTTON=16, COFFEE=17, PLOWED=18, FOREST=19,
         GARDEN=20, COURT=21, PITCH=22, HORTA=23, SUCC=24)
SOLID = (T['CLIFF'], T['WATER'], T['RIVER'], T['FOREST'])
ROADS = (T['ROAD'], T['CROSS_H'], T['CROSS_V'])

# Classes de cobertura do solo (landcover.png)
LC = dict(GRASS=0, FOREST=1, CROP=2, SOIL=3, DRY=4, URBAN=5)

# Pontos reais (lat, lon). Fontes: Google Maps (Memorial, Shoshinji, Tenrikyo, Lagoa Kato, Parque Ikeda,
# Vale do Sol, Estância Félix, Nitirem, Sítio Kobo) e OpenStreetMap (os demais).
POIS = {
    'memorial': (-23.37317, -50.84328),
    'matriz': (-23.37600, -50.84324),
    'praca': (-23.37587, -50.84348),
    'shoshinji': (-23.37691, -50.84129),
    'ikeda': (-23.37636, -50.84782),
    'lagoikeda': (-23.37589, -50.84835),
    'rodoviaria': (-23.37555, -50.84731),
    'estadio_ikeda': (-23.37770, -50.84754),
    'estadio_municipal': (-23.37096, -50.84135),
    'valedosol': (-23.38428, -50.84458),
    'ginasio': (-23.38287, -50.84413),
    'eldorado': (-23.38121, -50.84638),
    'hospital': (-23.37908, -50.84101),
    'cemiterio': (-23.37564, -50.83463),
    'forum': (-23.37266, -50.84691),
    'nitirem': (-23.36633, -50.85045),
    'tenrikyo': (-23.39061, -50.84644),
    'kato': (-23.37451, -50.81583),
    'integrada': (-23.39753, -50.82076),
}


def to_m(lat, lon):
    return (lon - LON0) * COSL * KM, (LAT0 - lat) * KM


def rot(x, y):
    a = math.radians(ROT)
    return x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)


def unrot(u, v):
    a = math.radians(-ROT)
    return u * math.cos(a) - v * math.sin(a), u * math.sin(a) + v * math.cos(a)


def from_m(x, y):
    return LAT0 - y / KM, LON0 + x / (COSL * KM)


def uv_of(lat, lon):
    return rot(*to_m(lat, lon))


# Recorte do mapa no sistema girado (metros). extract_buildings.py usa U0..V1 para recortar o shapefile.
U0, U1, V0, V1 = -1380.0, 2910.0, -2150.0, 1750.0
# Posição relativa da cidade no recorte
CITY_U = (-1340.0, 1250.0)           # miolo uniforme (cidade urbanizada)
CITY_V = (-1420.0, 1420.0)
KATO_U = (2520.0, 2890.0)            # faixa mais fina em volta da Lagoa Kato (lagoa não esticada)


class Axis:
    """Escala por faixas: edges = limites em metros; scales = metros por tile em cada faixa. O número total de
    tiles é inteiro: a ÚLTIMA faixa é ajustada. Dentro do miolo (10 m/tile) a escala é igual nos dois eixos, então
    ruas retas continuam retas e a posição relativa dos lugares se mantém."""

    def __init__(self, edges, scales, exact=True):
        self.e = list(edges)
        self.s = list(scales)
        t = [0.0]
        for i in range(len(self.s)):
            t.append(t[-1] + (self.e[i + 1] - self.e[i]) / self.s[i])
        if exact:
            n = int(round(t[-1]))
            self.s[-1] = (self.e[-1] - self.e[-2]) / (n - t[-2])
            t[-1] = float(n)
        self.t = t
        self.n = int(t[-1])

    def fwd(self, m):
        e, t, s = self.e, self.t, self.s
        if m <= e[0]:
            return t[0] + (m - e[0]) / s[0]
        for i in range(len(s)):
            if m <= e[i + 1]:
                return t[i] + (m - e[i]) / s[i]
        return t[-1] + (m - e[-1]) / s[-1]

    def inv(self, tt):
        e, t, s = self.e, self.t, self.s
        if tt <= t[0]:
            return e[0] + (tt - t[0]) * s[0]
        for i in range(len(s)):
            if tt <= t[i + 1]:
                return e[i] + (tt - t[i]) * s[i]
        return e[-1] + (tt - t[-1]) * s[-1]

    def fwd_arr(self, m):
        m = np.asarray(m, float)
        out = np.interp(m, self.e, self.t)
        lo, hi = m < self.e[0], m > self.e[-1]
        out = np.where(lo, self.t[0] + (m - self.e[0]) / self.s[0], out)
        out = np.where(hi, self.t[-1] + (m - self.e[-1]) / self.s[-1], out)
        return out

    def scale_at(self, tt):
        for i in range(len(self.s)):
            if tt <= self.t[i + 1]:
                return self.s[i]
        return self.s[-1]

    def bands(self):
        return [[round(self.t[i], 2), round(self.t[i + 1], 2), round(self.s[i], 2)] for i in range(len(self.s))]


# Eixo leste-oeste (u): margem | cidade (10 m) | zona rural comprimida | faixa da Lagoa Kato (12 m) | resto
AX_U = Axis([U0, CITY_U[0], CITY_U[1], KATO_U[0], KATO_U[1], U1], [40.0, M, 140.0, 12.0, 70.0])
# Eixo norte-sul (v): rural norte comprimida | cidade (10 m) | rural sul
AX_V = Axis([V0, CITY_V[0], CITY_V[1], V1], [100.0, M, 70.0])
MW = AX_U.n
MH = AX_V.n

# Grade ANTIGA do landcover.png (6 m no miolo, 13 m na zona rural)
LEGACY_U = Axis([-1500.0, -700.0, 700.0, 2900.0], [13.0, 6.0, 13.0], exact=False)
LEGACY_V = Axis([-2150.0, -1100.0, 900.0, 1750.0], [13.0, 6.0, 13.0], exact=False)


def tile_f(u, v):
    return AX_U.fwd(u), AX_V.fwd(v)


def tile_of(lat, lon):
    x, y = tile_f(*uv_of(lat, lon))
    return int(x), int(y)


def tile_center_latlon(tx, ty):
    u, v = AX_U.inv(tx + 0.5), AX_V.inv(ty + 0.5)
    return from_m(*unrot(u, v))


# ---------------------------------------------------------------- landcover (grade antiga -> grade nova)
def classify_satellite(path, ox, oy, z):
    """Refaz assets/src/landcover.png na grade ANTIGA (LEGACY_*) a partir de um mosaico de satélite."""
    lw, lh = LEGACY_U.n, LEGACY_V.n
    sat = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    n = 2 ** z
    lc = np.zeros((lh, lw), np.uint8)
    feats = np.zeros((lh, lw, 4), np.float32)
    for ty in range(lh):
        for tx in range(lw):
            u, v = LEGACY_U.inv(tx + 0.5), LEGACY_V.inv(ty + 0.5)
            lat, lon = from_m(*unrot(u, v))
            px = ((lon + 180) / 360 * n - ox) * 256
            py = ((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n - oy) * 256
            x0, y0 = int(px) - 6, int(py) - 6
            if x0 < 0 or y0 < 0 or x0 + 12 >= sat.shape[1] or y0 + 12 >= sat.shape[0]:
                feats[ty, tx] = (45, 58, 33, 8)
                continue
            p = sat[y0:y0 + 12, x0:x0 + 12].reshape(-1, 3)
            r, g, b = p.mean(0)
            feats[ty, tx] = (r, g, b, p.std(0).mean())
    r, g, b, sd = (feats[..., i] for i in range(4))
    br = (r + g + b) / 3
    gr = g - r
    tex = ndi.uniform_filter(sd, 3)
    lc[:] = LC['GRASS']
    lc[(gr > 25) & (br < 60) & (tex < 9)] = LC['CROP']
    lc[((br < 34) | ((br < 58) & (tex > 11.5))) & (gr > 4)] = LC['FOREST']
    lc[(gr < -8) & (br < 108)] = LC['SOIL']
    lc[(gr < -6) & (br >= 108)] = LC['DRY']
    lc[(sd > 30) & (gr < 12)] = LC['URBAN']
    pad = np.pad(lc, 1, mode='edge')
    stack = np.stack([pad[dy:dy + lh, dx:dx + lw] for dy in range(3) for dx in range(3)])
    best, bestc = None, None
    for c in range(6):
        cnt = (stack == c).sum(0)
        if c == 0:
            best, bestc = cnt, np.zeros_like(lc)
        else:
            m = cnt > best
            best = np.where(m, cnt, best)
            bestc = np.where(m, c, bestc)
    Image.fromarray(bestc.astype(np.uint8) * 40).save(LANDCOVER)
    print('landcover salvo (grade antiga):', LANDCOVER, bestc.shape)


def load_landcover():
    """Lê landcover.png (grade antiga) e reamostra para a grade nova: moda de 4x4 amostras dentro de cada tile."""
    old = (np.asarray(Image.open(LANDCOVER)) // 40).astype(np.uint8)
    assert old.shape == (LEGACY_V.n, LEGACY_U.n), (old.shape, (LEGACY_V.n, LEGACY_U.n))
    offs = (0.125, 0.375, 0.625, 0.875)
    cols, rows = [], []
    for o in offs:
        us = np.array([AX_U.inv(x + o) for x in range(MW)])
        vs = np.array([AX_V.inv(y + o) for y in range(MH)])
        cols.append(np.clip(LEGACY_U.fwd_arr(us).astype(int), 0, old.shape[1] - 1))
        rows.append(np.clip(LEGACY_V.fwd_arr(vs).astype(int), 0, old.shape[0] - 1))
    counts = np.zeros((6, MH, MW), np.uint8)
    for r in rows:
        for c in cols:
            samp = old[r][:, c]
            for k in range(6):
                counts[k] += (samp == k)
    return counts.argmax(0).astype(np.uint8)


# ---------------------------------------------------------------- dados OSM / shapefile
def load_osm():
    d = json.load(open(OSM, encoding='utf8'))
    ways, nodes = {}, []
    for e in d['elements']:
        if e['type'] == 'way' and e.get('geometry'):
            ways[e['id']] = (e.get('tags', {}), [(p['lat'], p['lon']) for p in e['geometry']])
        elif e['type'] == 'node':
            nodes.append(e)
    return ways, nodes


WAYS, NODES = load_osm()


def way_tile_pts(wid):
    return [tile_f(*uv_of(la, lo)) for la, lo in WAYS[wid][1]]


def way_uv(wid):
    return [uv_of(la, lo) for la, lo in WAYS[wid][1]]


def poly_mask(pts):
    """Máscara dos tiles cujo CENTRO fica dentro do polígono (pontos em coordenadas de tile)."""
    im = Image.new('L', (MW, MH), 0)
    ImageDraw.Draw(im).polygon([(x - 0.5, y - 0.5) for x, y in pts], fill=1, outline=1)
    return np.asarray(im).astype(bool)


def stamp_line(mask, pts, w, step=0.25):
    """Pincel w x w ao longo da polilinha (coordenadas de tile): linhas retas ficam com exatamente w tiles de
    largura e as inclinadas viram degraus conectados (nunca só pelo canto)."""
    h, wd = mask.shape
    xs, ys = [], []
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        n = max(1, int(math.hypot(bx - ax, by - ay) / step))
        t = np.arange(n + 1) / n
        xs.append(ax + (bx - ax) * t)
        ys.append(ay + (by - ay) * t)
    if not xs:
        return
    xs, ys = np.concatenate(xs), np.concatenate(ys)
    x0 = np.floor(xs - w / 2 + 0.5).astype(int)
    y0 = np.floor(ys - w / 2 + 0.5).astype(int)
    for dy in range(w):
        for dx in range(w):
            yy, xx = y0 + dy, x0 + dx
            ok = (yy >= 0) & (yy < h) & (xx >= 0) & (xx < wd)
            mask[yy[ok], xx[ok]] = True


def connect4(mask):
    """Garante conexão por lado (4 vizinhos) em linhas finas: preenche o canto onde só havia diagonal."""
    out = mask.copy()
    for dy, dx in ((1, 1), (1, -1)):
        a = mask
        b = np.roll(np.roll(mask, -dy, 0), -dx, 1)
        pairs = a & b
        ys, xs = np.nonzero(pairs)
        for y, x in zip(ys, xs):
            y2, x2 = (y + dy) % MH, (x + dx) % MW
            if not (mask[y, x2] or mask[y2, x]):
                out[y, x2] = True
    return out


# ---------------------------------------------------------------- ruas
ROAD_W = {'residential': 2, 'living_street': 2, 'unclassified': 2, 'tertiary': 2, 'secondary': 3, 'primary': 3,
          'track': 1}
# vias coletoras que ficam com 3 tiles de asfalto (o resto das vias de bairro tem 2). Os nomes do OSM vêm sem acento.
WIDE_NAMES = ()   # ruas encaixadas nas pegadas reais: o vão entre fachadas é ~16 m, então toda via de bairro tem 2 tiles
PAVED_HW = {'residential', 'living_street', 'tertiary', 'secondary', 'primary'}
AVENIDA = 'Avenida Rio de Janeiro'
AVE_W = 3   # pista + canteiro + pista: o vão real entre as fachadas da avenida é ~16 m (shapefile)
IPE_STREET = 'Rua Manoel Ribas'


def footprint_frac():
    """Fração (0..1) de cada tile coberta por prédios REAIS do shapefile (raster a 1/4 de tile)."""
    k = 4
    im = Image.new('L', (MW * k, MH * k), 0)
    d = ImageDraw.Draw(im)
    for u, v, w, h, ang, _ar in json.load(open(BUILDINGS))['b']:
        c, s_ = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        pts = []
        for dx, dy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)):
            tx, ty = tile_f(u + dx * c - dy * s_, v + dx * s_ + dy * c)
            pts.append(((tx + 0.5) * k, (ty + 0.5) * k))
        d.polygon(pts, fill=1)
    return np.asarray(im, np.float32).reshape(MH, k, MW, k).mean(axis=(1, 3))


def fit_to_gap(pts, w, frac):
    """Desloca a polilinha (perpendicular a cada trecho) em até 1 tile para a pista de w tiles cair no vão entre os prédios reais."""
    best, best_cost = pts, None
    for off in (0.0, -0.5, 0.5, -1.0, 1.0):
        q = []
        for i, (x, y) in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]
            n = math.hypot(dx, dy) or 1.0
            q.append((x - dy / n * off, y + dx / n * off))
        m = np.zeros((MH, MW), bool)
        stamp_line(m, q, w)
        cost = frac[m].sum() + 0.05 * abs(off) * m.sum()   # leve preferência pelo traçado original
        if best_cost is None or cost < best_cost:
            best, best_cost = q, cost
    return best


def footprint_mask(min_frac=0.4):
    """Tiles ocupados por prédios REAIS do shapefile (assets/src/buildings.json): um tile conta quando a pegada cobre ao menos
    min_frac da sua área (raster a 1/4 de tile). Usado para encaixar as calçadas no vão real entre as fachadas."""
    k = 4
    im = Image.new('L', (MW * k, MH * k), 0)
    d = ImageDraw.Draw(im)
    for u, v, w, h, ang, _ar in json.load(open(BUILDINGS))['b']:
        c, s_ = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        pts = []
        for dx, dy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)):
            tx, ty = tile_f(u + dx * c - dy * s_, v + dx * s_ + dy * c)
            pts.append(((tx + 0.5) * k, (ty + 0.5) * k))
        d.polygon(pts, fill=1)
    a = np.asarray(im, np.float32).reshape(MH, k, MW, k).mean(axis=(1, 3))
    return a >= min_frac


def road_ways():
    """Ruas do OSM em coordenadas de tile, sem alças (_link), serviço e caminhos; remove tocos curtos (pontas soltas)."""
    items = []
    for wid, (tg, pts) in WAYS.items():
        hw = tg.get('highway')
        if hw not in ROAD_W:
            continue
        items.append({'id': wid, 'hw': hw, 'name': tg.get('name', ''), 'surface': tg.get('surface', ''),
                      'll': pts, 'len': sum(math.hypot(*(np.array(uv_of(*a)) - np.array(uv_of(*b)))) for a, b in zip(pts, pts[1:]))})
    # remove tocos: via com uma ponta sem encontro com outra via e comprimento curto (iterativo)
    def occurrences():
        occ = {}
        for it in items:
            for p in it['ll']:
                occ.setdefault(p, set()).add(it['id'])
        return occ
    removed = []
    for _ in range(4):
        occ = occurrences()
        keep = []
        for it in items:
            a, b = it['ll'][0], it['ll'][-1]
            fa, fb = len(occ[a]) == 1, len(occ[b]) == 1
            near_rural = it['hw'] in ('unclassified', 'track') or it['hw'] in ('primary',)
            if not near_rural and it['len'] < 70 and (fa or fb):
                removed.append((it['id'], it['name'], round(it['len'])))
                continue
            keep.append(it)
        if len(keep) == len(items):
            break
        items = keep
    for it in items:
        it['pts'] = [tile_f(*uv_of(*p)) for p in it['ll']]
    return items, removed


# ---------------------------------------------------------------- slots (lotes dos marcos)
# Cada marco ocupa um LOTE reservado no tamanho real da sua pegada (convertida em tiles). Campos:
#   uv      posição real (m, sistema girado) do centro do marco; ou ('way', id) = centro do polígono do OSM
#   fp      pegada real do prédio em metros (largura leste-oeste, profundidade norte-sul)
#   art     (largura, profundidade) em tiles da arte JÁ existente, se for mantida; senão None = bloco provisório
#   lot     lote real em metros (opcional): o lote reservado é o maior retângulo que cabe no quarteirão, até esse tamanho
#   apron   fileiras de calçada/pátio na frente (porta voltada para o SUL, como todas as artes atuais; a Matriz abre para o OESTE)
#   unc     True = posição provisória, a revisar com a Sec. de Cultura e Turismo
#   front   rua de frente esperada (conferida no relatório)
#   src     de onde vem a posição
SLOTS = {
    # ---- identidade da cidade (arte própria mantida onde cabe no quarteirão) ----
    'memorial': dict(name='Memorial da Imigração Japonesa', uv=uv_of(*POIS['memorial']), fp=(30, 30), art=(7, 3), lot=(110, 90),
                     apron=3, kind='castle', src='Google Maps (-23.37317, -50.84328); quarteirão do Morro do Castelo'),
    'matriz': dict(name='Igreja Matriz São José', uv=('way', 237461134), fp=(57, 33), art=(8, 4), lot=(100, 50), apron=0,
                   kind='church_w', side='w', allow_special=True, duv=(0.0, -45.0), src='OSM way 237461134 (Paróquia São José); fachada para o oeste. DESVIO de jogabilidade: 45 m ao norte do ponto real, para sobrar praça ao sul (fonte, quadro, totem)'),
    'shoshinji': dict(name='Templo Budista Shoshinji', uv=uv_of(*POIS['shoshinji']), fp=(45, 30), art=None, lot=(80, 60),
                      apron=2, kind='block', roof='#7c5a32', front='Rua Petrópolis',
                      src='Google Maps (-23.37691, -50.84129), R. Petrópolis 224; arte antiga (12,8 tiles) não cabe no quarteirão'),
    # ---- equipamentos públicos ----
    'hospital': dict(name='Hospital Municipal', uv=(178.0, 362.0), fp=(67, 64), art=None, lot=(110, 110), apron=2, kind='block',
                     roof='#e5e7eb', front='Rua Paraná', src='OSM node 2453506112 + pegada do shapefile (67 x 64 m)'),
    'ginasio': dict(name='Ginásio Municipal de Esportes 1º de Maio', uv=('way', 237461132), fp=(43, 63), art=None, lot=(80, 100),
                    apron=2, kind='block', roof='#1d4ed8', front='Rua Paraguai', src='OSM way 237461132 (42 x 63 m)'),
    'rodoviaria': dict(name='Rodoviária de Assaí', uv=uv_of(*POIS['rodoviaria']), fp=(60, 30), art=None, lot=(90, 70), apron=3,
                       kind='block', roof='#0b4ea2', front='Avenida Paul Harris', src='OSM node 7787467674; pegada 43 x 23 m + plataformas'),
    'valedosol': dict(name='Colégio Estadual de Educação Profissional / Agência Vale do Sol', uv=('way', 1562413644), fp=(62, 66),
                      art=None, lot=(130, 170), apron=4, kind='block', roof='#0055a4', front='R. Edgard Alberto Bardal',
                      src='OSM way 1562413644 (lote 131 x 174 m); pegada do shapefile 62 x 66 m'),
    'colegio_barao': dict(name='Colégio Estadual Barão do Rio Branco', uv=('way', 1562414161), fp=(50, 112), art=None, lot=(145, 132),
                          apron=3, kind='block', roof='#f5b301', front='Rua Brasil', src='OSM way 1562414161 (lote 145 x 132 m); pegada 50 x 112 m'),
    'colegio_carrao': dict(name='Colégio Cívico-Militar Conselheiro Carrão', uv=('way', 1562413424), fp=(48, 79), art=None, lot=(105, 131),
                           apron=3, kind='block', roof='#7f1d1d', front='Rua Richi Tatewaki', src='OSM way 1562413424 (lote 104 x 131 m); pegada 48 x 79 m'),
    'forum': dict(name='Fórum de Assaí', uv=(-98.0, -511.0), fp=(40, 30), art=None, lot=(80, 70), apron=3, kind='block', roof='#6b7280',
                  unc=True, front='Rua Getúlio Vargas',
                  src='INCERTO – revisar Sec. Cultura e Turismo: prédio não está no OSM; junto à Praça do Fórum (OSM way 237461153)'),
    'prefeitura': dict(name='Prefeitura Municipal', uv=(-75.0, -120.0), fp=(40, 25), art=None, lot=(80, 70), apron=3, kind='block', roof='#facc15',
                       unc=True, front='Avenida Rio de Janeiro',
                       src='INCERTO – revisar Sec. Cultura e Turismo: Av. Rio de Janeiro, 720 (diretório); quadra e fachada não confirmadas'),
    'centro_eventos': dict(name='Centro de Eventos', uv=(273.0, 163.0), fp=(45, 45), art=None, lot=(90, 90), apron=3, kind='block', roof='#7c3aed',
                           unc=True, front='Rua Bolívia',
                           src='INCERTO – revisar Sec. Cultura e Turismo: candidato "HSBC Hall" (OSM node 7576049489, R. Bolívia 1253)'),
    'centro_idosos': dict(name='Centro de Convivência da Pessoa Idosa', uv=(-150.0, 150.0), fp=(30, 25), art=None, lot=(60, 60), apron=2,
                          kind='block', roof='#f472b6', unc=True,
                          src='INCERTO – revisar Sec. Cultura e Turismo: endereço da Casa Aberta/Centro de Convivência não informado'),
    # ---- religiosos fora do centro ----
    'tenrikyo': dict(name='Igreja Tenrikyo Três Barras', uv=uv_of(*POIS['tenrikyo']), fp=(46, 25), art=(9, 3), lot=(110, 80), apron=3,
                     kind='tenrikyo', free_front=True, src='Google Maps (-23.39061, -50.84644); pegadas do shapefile 46 x 25 e 35 x 32 m'),
    'nitirem': dict(name='Templo Budista Nitirem Chu Jionim', uv=uv_of(*POIS['nitirem']), fp=(45, 25), art=(7, 3), lot=(110, 80), apron=3,
                    kind='nitirem', unc=True, free_front=True,
                    src='Google Maps (-23.36633, -50.85045); INCERTO – revisar Sec. Cultura e Turismo (CNPJ diz R. Manoel Ribas)'),
    # ---- casa da família do jogador (apenas o ponto de partida; as casas do bairro vêm na próxima camada) ----
    'casa': dict(name='Casa da família', uv=(-40.0, 130.0), fp=(40, 30), art=None, lot=(60, 60), apron=1, kind='home', roof='#0055a4',
                 src='ponto de partida: quarteirão a sudoeste da Praça da Matriz'),
}
# terrenos grandes que já vêm do polígono do OSM (não são "slots": viram terreno)
AREA_WAYS = dict(lago=198065039, parque=237461137, praca=237461145, estadio_ikeda=237461129, estadio_municipal=237461126,
                 cemiterio=237457109, kato=237457254, praca_forum=237461153)


def local_scale(tx, ty):
    return AX_U.scale_at(tx), AX_V.scale_at(ty)


def build(lc):
    tiles = np.full((MH, MW), T['GRASS'], np.uint8)
    rng = np.random.default_rng(1932)
    yy, xx = np.mgrid[0:MH, 0:MW]
    report = {'slots': {}, 'prune': [], 'bridges': [], 'notes': []}

    # ------------------------------------------------------------ 1) terreno (satélite) e área urbana
    tiles[lc == LC['FOREST']] = T['FOREST']
    tiles[lc == LC['CROP']] = T['SOY']
    tiles[lc == LC['SOIL']] = T['PLOWED']
    tiles[lc == LC['DRY']] = T['COTTON']
    pasture = (lc == LC['GRASS']) | (lc == LC['URBAN'])
    var = ndi.uniform_filter(rng.random((MH, MW)), 5) > 0.5
    tiles[pasture & var] = T['MEADOW']

    bl = json.load(open(BUILDINGS))['b']
    bu = np.array([b[0] for b in bl])
    bv = np.array([b[1] for b in bl])
    bx = AX_U.fwd_arr(bu).astype(int)
    by = AX_V.fwd_arr(bv).astype(int)
    inb = (bx >= 0) & (bx < MW) & (by >= 0) & (by < MH)
    cnt = np.zeros((MH, MW), np.float32)
    np.add.at(cnt, (by[inb], bx[inb]), 1)
    dens = ndi.uniform_filter((cnt > 0).astype(np.float32), 5)
    urban = ndi.binary_closing(dens > 0.12, iterations=3)
    urban = ndi.binary_fill_holes(urban)
    urban = ndi.binary_opening(urban, iterations=2)
    lab, n = ndi.label(urban)
    if n:
        sizes = ndi.sum(urban, lab, range(1, n + 1))
        for i, sz in enumerate(sizes, start=1):
            if sz < 150:
                urban[lab == i] = False
    # dentro da cidade o solo é gramado (sem mata, lavoura nem terra); só os parques/córregos reintroduzem verde escuro
    tiles[urban & np.isin(tiles, [T['COTTON'], T['SOY'], T['PLOWED'], T['COFFEE'], T['FOREST']])] = T['GRASS']
    tiles[urban] = T['GRASS']
    # perto da cidade (10 tiles) lavoura/terra/algodão do satélite são só gramado de quintal, parque ou terreno baldio
    civic = ndi.binary_dilation(urban, iterations=10)
    tiles[civic & np.isin(tiles, [T['COTTON'], T['SOY'], T['PLOWED'], T['COFFEE']])] = T['MEADOW']
    # cafezais históricos: pastos grandes a noroeste da cidade
    ys_, xs_ = np.where(urban)
    cx0, cy0 = xs_.mean(), ys_.mean()
    nw = (xx < cx0 - 40) & (yy < cy0 - 30) & ~urban
    tiles[ndi.binary_opening(pasture & nw, iterations=3) & ~urban] = T['COFFEE']

    # ------------------------------------------------------------ 2) áreas do OSM (parques, campos, água)
    special = np.zeros((MH, MW), bool)      # terreno especial: nenhum lote de marco pode ocupar

    def area(wid):
        return poly_mask(way_tile_pts(wid))

    for wid, (tg, pts) in WAYS.items():
        if len(pts) < 4 or pts[0] != pts[-1] or wid in AREA_WAYS.values():
            continue
        m = poly_mask(way_tile_pts(wid))
        if not m.any():
            continue
        nm = m.sum()
        if tg.get('leisure') == 'park':
            tiles[m & np.isin(tiles, [T['GRASS'], T['MEADOW'], T['FOREST']])] = T['MEADOW']
        elif tg.get('landuse') == 'industrial' and tg.get('name') != 'Cooperativa Integrada':
            tiles[m & (tiles != T['WATER'])] = T['PLAZA']
        elif tg.get('leisure') == 'sports_centre' and nm >= 30:
            tiles[m & (tiles != T['WATER'])] = T['MEADOW']
        elif tg.get('leisure') == 'pitch' and nm >= 6:
            tiles[m & (tiles != T['WATER'])] = T['PITCH'] if nm >= 14 else T['COURT']
    for key in ('estadio_ikeda', 'estadio_municipal'):
        m = area(AREA_WAYS[key])
        tiles[m] = T['PITCH']
        special |= ndi.binary_dilation(m, iterations=1)
    m = area(AREA_WAYS['cemiterio'])
    tiles[m] = T['GARDEN']
    special |= m
    m = area(AREA_WAYS['parque'])
    park = m
    special |= m
    tiles[m & np.isin(tiles, [T['GRASS'], T['MEADOW'], T['FOREST']])] = T['MEADOW']
    lake = area(AREA_WAYS['lago'])
    tiles[ndi.binary_dilation(lake) & ~lake] = T['SAND']
    tiles[lake] = T['WATER']
    special |= ndi.binary_dilation(lake, iterations=2)
    # Lagoa Kato (água grande fora da cidade)
    kato = area(AREA_WAYS['kato'])
    tiles[ndi.binary_dilation(kato) & ~kato & (tiles != T['WATER'])] = T['SAND']
    tiles[kato] = T['WATER']
    special |= ndi.binary_dilation(kato, iterations=2)

    # Praça da Matriz: gramado com borda de calçamento (a igreja e os objetos vêm de world-data.js)
    praca_m = area(AREA_WAYS['praca'])
    special |= praca_m

    # ------------------------------------------------------------ 3) córregos (mata ciliar só fora da cidade)
    streams = []
    for wid, (tg, pts) in WAYS.items():
        if tg.get('waterway') in ('stream', 'river'):
            streams.append(wid)
    river = np.zeros((MH, MW), bool)
    for wid in streams:
        stamp_line(river, way_tile_pts(wid), 1, step=0.2)
    river = connect4(river)
    ciliar = ndi.binary_dilation(river, iterations=1) & ~urban & (xx > 0)
    tiles[ciliar & ~np.isin(tiles, [T['WATER']])] = T['FOREST']
    tiles[river] = T['RIVER']

    # ------------------------------------------------------------ 4) ruas
    items, removed = road_ways()
    report['prune'] = removed
    asph = np.zeros((MH, MW), bool)       # asfalto (inclui a avenida)
    dirt = np.zeros((MH, MW), bool)
    avenida_c = np.zeros((MH, MW), bool)  # eixo da Av. Rio de Janeiro (1 tile) para o canteiro
    ave_wide = np.zeros((MH, MW), bool)
    ipe_rua = np.zeros((MH, MW), bool)
    urban_d = ndi.binary_dilation(urban, iterations=2)
    order = {'track': 0, 'unclassified': 1, 'residential': 2, 'living_street': 2, 'tertiary': 3, 'secondary': 4, 'primary': 5}
    frac = footprint_frac()
    for it in sorted(items, key=lambda i: order[i['hw']]):
        hw = it['hw']
        w = ROAD_W[hw]
        if it['name'].startswith(WIDE_NAMES):
            w = 3
        if it['name'] != AVENIDA and hw != 'track':
            it['pts'] = fit_to_gap(it['pts'], w, frac)
        m = np.zeros((MH, MW), bool)
        stamp_line(m, it['pts'], w)
        paved = hw in PAVED_HW or it['surface'] == 'asphalt'
        if hw in ('unclassified', 'track') and it['surface'] != 'asphalt':
            paved = False
        # dentro da cidade tudo é asfaltado
        if paved:
            asph |= m
        else:
            inside = m & urban_d
            asph |= inside
            dirt |= m & ~urban_d
        if it['name'] == AVENIDA:
            c = np.zeros((MH, MW), bool)
            stamp_line(c, it['pts'], 1)
            avenida_c |= c
            wd = np.zeros((MH, MW), bool)
            stamp_line(wd, it['pts'], AVE_W)
            ave_wide |= wd
        if it['name'] == IPE_STREET:
            ipe_rua |= m
    # Avenida: 5 tiles de pista + canteiro só dentro da cidade (fora dela continua rodovia de 3)
    ave_zone = ndi.binary_dilation(urban, iterations=3)
    # pista larga só no trecho urbano, sem cobrir ruas transversais mais largas
    asph |= ave_wide & ave_zone
    # canteiro: o eixo da avenida, cortado nos cruzamentos (rua transversal que passa pelo eixo)
    cross_roads = np.zeros((MH, MW), bool)
    for it in items:
        if it['name'] == AVENIDA or it['hw'] in ('track',):
            continue
        stamp_line(cross_roads, it['pts'], 2)
    median = avenida_c & ave_zone & ~ndi.binary_dilation(cross_roads, iterations=2)
    # o canteiro só vale onde há asfalto dos dois lados (nada de canteiro solto nas pontas)
    ave_inner = ndi.binary_erosion(ave_wide & ave_zone, structure=np.ones((3, 3)))
    median &= ave_inner
    asph &= ~(median)
    # pedaços de asfalto soltos (restos de vias do OSM sem ligação): somem
    lab_a, n_a = ndi.label(asph | median)
    if n_a:
        sizes = ndi.sum(asph | median, lab_a, range(1, n_a + 1))
        for i, sz in enumerate(sizes, start=1):
            if sz < 60 and sz < max(sizes):
                report['notes'].append('asfalto solto removido: %d tiles' % sz)
                asph[lab_a == i] = False
                median[lab_a == i] = False
    # pontes: asfalto sobre córrego (o córrego passa por baixo)
    bridge_mask = asph & river
    # calçadas: 1 tile em volta do asfalto, dentro da cidade
    road_all = asph | median
    ring = ndi.binary_dilation(road_all, structure=np.ones((3, 3))) & ~road_all
    # calçada só onde não há prédio real (shapefile): a rua cabe no vão entre as fachadas
    fp_real = footprint_mask()
    walk = ring & urban_d & ~np.isin(tiles, [T['WATER'], T['RIVER']]) & ~(median) & ~fp_real
    report['notes'].append('calçada cortada por prédio real: %d tiles; asfalto sobre prédio real: %d tiles' % (
        int((ring & urban_d & fp_real).sum()), int((asph & fp_real).sum())))
    tiles[walk & ~special] = T['SIDEWALK']
    # o que está dentro de lagos/parques com água é tratado depois; o asfalto vence tudo
    tiles[dirt & ~asph] = T['DIRT']
    tiles[asph] = T['ROAD']
    tiles[median] = T['MEADOW']

    # Praça da Matriz: o asfalto da avenida e da R. Manoel Ribas (mais largos que os reais) comem a praça. Ela vira um
    # retângulo limpo entre as duas ruas (8 tiles de largura, 9,6 reais): a pista leste da avenida perde 1 tile, que vira
    # a calçada/escadaria da Matriz (fachada para o OESTE), e a calçada da Manoel Ribas some junto à parede leste da igreja.
    pys, pxs = np.nonzero(praca_m)
    pcx, pcy = int(round(pxs.mean())), int(round(pys.mean()))

    def scan(x, y, dx, dy):
        while 0 < x < MW - 1 and 0 < y < MH - 1 and tiles[y, x] != T['ROAD']:
            x += dx
            y += dy
        return x, y
    lefts = [scan(pcx, y, -1, 0)[0] for y in range(int(pys.min()), int(pys.max()) + 1)]
    rights = [scan(pcx, y, 1, 0)[0] for y in range(int(pys.min()), int(pys.max()) + 1)]
    lroad, rroad = int(np.median(lefts)), int(np.median(rights))
    xa, xb = lroad + 1, rroad - 1
    tops = [scan(x, pcy, 0, -1)[1] for x in range(xa, xb + 1)]
    bots = [scan(x, pcy, 0, 1)[1] for x in range(xa, xb + 1)]
    ya, yb = int(np.median(tops)) + 1, int(np.median(bots)) - 1
    for y in range(ya, yb + 1):
        for x in range(xa, xb + 1):
            tiles[y, x] = T['MEADOW']
        if tiles[y, lroad] == T['ROAD']:
            tiles[y, lroad] = T['SIDEWALK']
    praca_rect = (xa, ya, xb, yb)
    special[ya:yb + 1, xa - 1:xb + 1] = True

    return tiles, dict(urban=urban, river=river, asph=asph, median=median, bridge=bridge_mask, special=special,
                       park=park, lake=lake, kato=kato, praca=praca_m, ipe=ipe_rua, report=report, items=items,
                       dirt=dirt, walk=walk, praca_rect=praca_rect)


# terreno que um lote pode ocupar (mata e lavoura são limpas: a classificação por satélite erra perto das praças e parques)
ALLOWED = (T['GRASS'], T['MEADOW'], T['HILL'], T['PLAZA'], T['GARDEN'], T['FOREST'], T['SOY'], T['COTTON'], T['COFFEE'],
           T['PLOWED'], T['DIRT'], T['HORTA'], T['SUCC'], T['COURT'], T['PITCH'])


def _integral(mask):
    return np.pad(np.cumsum(np.cumsum(mask.astype(np.int32), 0), 1), ((1, 0), (1, 0)))


def _rect_sum(I, x0, y0, x1, y1):   # x1, y1 exclusivos
    return I[y1, x1] - I[y0, x1] - I[y1, x0] + I[y0, x0]


def place_slots(tiles, aux):
    """Reserva o lote de cada marco (SLOTS) e pinta o terreno dele (gramado, pátio na frente). Devolve {id: info}.
    1) acha onde cabe a PEGADA + pátio (apron) perto da posição real, com a fileira logo ao sul (a frente, onde fica a
       porta) sendo calçada/rua/pátio em >= 70% da largura; nunca em rua, calçada, água, terreno especial ou outro lote
       (1 tile de folga entre lotes);
    2) se a pegada real não cabe no quarteirão (rua do jogo é mais larga que a real), ela encolhe de 1 em 1 tile, até
       70% do tamanho real, e o encolhimento vai para o relatório;
    3) depois o lote cresce (oeste, leste, norte) até o tamanho real do lote, enquanto houver terreno livre."""
    special = aux['special']
    taken = np.zeros((MH, MW), bool)
    out = {}
    frontish = np.isin(tiles, [T['SIDEWALK'], T['ROAD'], T['PLAZA'], T['CROSS_H'], T['CROSS_V'], T['DIRT'], T['PATH']])
    base_ok = np.isin(tiles, ALLOWED)
    order = sorted(SLOTS.items(), key=lambda kv: (kv[1].get('unc', False), kv[0] == 'casa'))
    for sid, sd in order:
        uv = sd['uv']
        if uv[0] == 'way':
            pts = way_uv(uv[1])
            us, vs = [p[0] for p in pts], [p[1] for p in pts]
            uv = ((min(us) + max(us)) / 2, (min(vs) + max(vs)) / 2)
        duv = sd.get('duv', (0.0, 0.0))     # deslocamento deliberado (m) para a jogabilidade
        cxf, cyf = tile_f(uv[0] + duv[0], uv[1] + duv[1])
        sx, sy = local_scale(cxf, cyf)
        fpw = max(2, int(round(sd['fp'][0] / sx)))
        fpd = max(2, int(round(sd['fp'][1] / sy)))
        art = sd.get('art')
        if art:
            fpw, fpd = max(fpw, art[0]), max(fpd, art[1])
        apron = sd.get('apron', 2)
        west = sd.get('side') == 'w'
        allow_special = sd.get('allow_special', False)
        ok_tiles = base_ok & ~taken & (allow_special | ~special)
        I_bad = _integral(~ok_tiles)
        I_front = _integral(frontish)
        I_tk = _integral(ndi.binary_dilation(taken, iterations=1))
        # dimensões tentadas: real primeiro; arte própria (art) não encolhe
        if art:
            dims = [(fpw, fpd)]            # arte própria não encolhe
        else:
            dims = sorted({(w_, d_) for w_ in range(max(3, (fpw + 1) // 2), fpw + 1) for d_ in range(max(2, (fpd + 1) // 2), fpd + 1)},
                          key=lambda d2: (-(d2[0] * d2[1]), -d2[0]))
        best = None
        for (w, d, ap) in [(w_, d_, a_) for (w_, d_) in dims for a_ in (sorted({apron, max(1, apron - 1), 1}, reverse=True) if apron else [0])]:
            wid_, hei_ = (w + ap, d) if west else (w, d + ap)     # retângulo reservado: pegada + pátio
            lost = 1.0 - (w * d) / float(fpw * fpd) + 0.08 * (apron - ap)
            for rad in range(0, 15):
                for ddy in range(-rad, rad + 1):
                    for ddx in range(-rad, rad + 1):
                        if max(abs(ddx), abs(ddy)) != rad:
                            continue
                        x0 = int(round(cxf - wid_ / 2.0)) + ddx
                        y0 = int(round(cyf - hei_ / 2.0)) + ddy
                        x1, y1 = x0 + wid_, y0 + hei_
                        if x0 < 3 or y0 < 3 or x1 > MW - 3 or y1 > MH - 3:
                            continue
                        dist = math.hypot(ddx, ddy)
                        cost = dist + 16.0 * lost      # encolher 50% custa o mesmo que andar 8 tiles
                        if best is not None and cost >= best[0]:
                            continue
                        if _rect_sum(I_bad, x0, y0, x1, y1) or _rect_sum(I_tk, x0, y0, x1, y1):
                            continue
                        if west:
                            col = tiles[y0:y1, x0 - 1]
                            if not np.isin(col, [T['PLAZA'], T['SIDEWALK'], T['MEADOW'], T['GRASS']]).all():
                                continue
                        elif not sd.get('free_front') and _rect_sum(I_front, x0, y1, x1, y1 + 1) < 0.7 * wid_:
                            continue
                        best = (cost, w, d, wid_, hei_, x0, y0, ap)
        if best:
            _, w, d, wid_, hei_, x0, y0, apron_used = best
            best = (w, d, wid_, hei_, x0, y0, apron_used)
        if not best:
            print('  ERRO: sem lugar para o lote de', sid)
            continue
        w, d, wid_, hei_, x0, y0, apron = best
        lx0, ly0, lx1, ly1 = x0, y0, x0 + wid_ - 1, y0 + hei_ - 1
        # 3) cresce o lote até o tamanho real
        if sd.get('lot'):
            tw = max(wid_, int(round(sd['lot'][0] / sx)))
            td = max(hei_, int(round(sd['lot'][1] / sy)))
            tw, td = min(tw, 16), min(td, 16)
            I_ok = _integral(~(ok_tiles & ~ndi.binary_dilation(taken, iterations=1)))
            changed = True
            while changed:
                changed = False
                if lx1 - lx0 + 1 < tw and lx0 - 1 >= 3 and not _rect_sum(I_ok, lx0 - 1, ly0, lx0, ly1 + 1) and not west:
                    lx0 -= 1
                    changed = True
                if lx1 - lx0 + 1 < tw and lx1 + 2 < MW - 3 and not _rect_sum(I_ok, lx1 + 1, ly0, lx1 + 2, ly1 + 1) and not west:
                    lx1 += 1
                    changed = True
                if ly1 - ly0 + 1 < td and ly0 - 1 >= 3 and not _rect_sum(I_ok, lx0, ly0 - 1, lx1 + 1, ly0):
                    ly0 -= 1
                    changed = True
        taken[ly0 - 1:ly1 + 2, lx0 - 1:lx1 + 2] = True
        tiles[ly0:ly1 + 1, lx0:lx1 + 1] = T['HILL'] if sid == 'memorial' else T['MEADOW']
        if west:
            fx0 = lx1 - w + 1
            base = ly1
            door = (fx0 - 1, ly0 + max(1, d // 2))
            tiles[ly0:ly1 + 1, lx0:fx0] = T['PLAZA']
        else:
            fx0 = x0                    # a pegada fica nas colunas onde a frente (calçada) foi verificada
            base = ly1 - apron
            door = (fx0 + w // 2, base + 1)
            if apron:
                tiles[base + 1:ly1 + 1, lx0:lx1 + 1] = T['PLAZA']
        out[sid] = dict(id=sid, name=sd['name'], kind=sd['kind'], lot=[lx0, ly0, lx1, ly1],
                        fp=[fx0, base - d + 1, fx0 + w - 1, base], base=[fx0, base], door=list(door),
                        side=sd.get('side', 's'), real_fp=list(sd['fp']), art=bool(art), unc=bool(sd.get('unc')),
                        roof=sd.get('roof'), apron=apron, src=sd['src'], want=[round(cxf, 1), round(cyf, 1)],
                        fp_tiles=[w, d], fp_real_tiles=[fpw, fpd],
                        shift=round(math.hypot((lx0 + lx1 + 1) / 2 - cxf, (ly0 + ly1 + 1) / 2 - cyf), 1))
    return out


def preview(tiles, path, overlay=None):
    cols = {0: '#5aab4c', 1: '#6dbb55', 2: '#62b552', 3: '#8a5a34', 4: '#a8a29e', 5: '#565e6b', 6: '#f1f5f9', 7: '#f1f5f9',
            8: '#c9c3b8', 9: '#e2cfa5', 10: '#9c4a2c', 11: '#cbb994', 12: '#e3cf98', 13: '#3b82c4', 14: '#4b8a9a',
            15: '#4a9a3a', 16: '#e8e4dc', 17: '#3a6b2e', 18: '#8f3a1f', 19: '#1f4d2b', 20: '#4f8f3f', 21: '#2f6fb3',
            22: '#43a048', 23: '#6a8f3a', 24: '#c9b07a'}
    pal = np.zeros((256, 3), np.uint8)
    for k, v in cols.items():
        pal[k] = [int(v[i:i + 2], 16) for i in (1, 3, 5)]
    im = Image.fromarray(pal[tiles]).resize((MW * 3, MH * 3), Image.NEAREST)
    if overlay:
        overlay(ImageDraw.Draw(im), 3)
    im.save(path)


def bfs_label(free):
    lab, n = ndi.label(free)       # 4 vizinhos
    return lab, n


def ensure_reach(tiles, targets, source, blocked):
    """Todo alvo (porta de marco, praça, lago, lagoa...) precisa ser alcançável a pé a partir da origem. Se o alvo cair
    numa ilha (córrego, mata, barranco), abre uma trilha de 2 tiles pelo caminho mais barato até a parte alcançável.
    Córrego atravessado vira ponte (tile PATH sobre o RIVER; registrada). Devolve a lista de trilhas abertas."""
    import heapq
    opened = []
    solid = np.isin(tiles, SOLID)
    for name, (tx, ty) in targets.items():
        free = ~solid & ~blocked
        lab, _ = ndi.label(free)
        src = lab[source[1], source[0]]
        if lab[ty, tx] == src and src != 0:
            continue
        # Dijkstra: tile livre custa 1; mata 3; córrego 4; água 40; bloqueado por prédio: proibido
        cost = np.where(tiles == T['WATER'], 40, np.where(tiles == T['RIVER'], 4, np.where(tiles == T['FOREST'], 3, 1)))
        dist = {(tx, ty): 0}
        prev = {}
        pq = [(0, tx, ty)]
        hit = None
        while pq:
            d0, x, y = heapq.heappop(pq)
            if d0 > dist.get((x, y), 1e9):
                continue
            if lab[y, x] == src and (x, y) != (tx, ty):
                hit = (x, y)
                break
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if not (2 <= nx < MW - 2 and 2 <= ny < MH - 2) or blocked[ny, nx]:
                    continue
                nd = d0 + int(cost[ny, nx])
                if nd < dist.get((nx, ny), 1e9):
                    dist[(nx, ny)] = nd
                    prev[(nx, ny)] = (x, y)
                    heapq.heappush(pq, (nd, nx, ny))
        if not hit:
            opened.append((name, 'SEM CAMINHO'))
            continue
        path = []
        p = hit
        while p in prev:
            path.append(p)
            p = prev[p]
        for (x, y) in path:
            if tiles[y, x] in SOLID or tiles[y, x] in (T['GRASS'], T['MEADOW'], T['SOY'], T['COTTON'], T['COFFEE'], T['PLOWED']):
                was = tiles[y, x]
                tiles[y, x] = T['PATH']
                if was == T['RIVER']:
                    opened.append((name, 'ponte', x, y))
        opened.append((name, 'trilha', len(path)))
        solid = np.isin(tiles, SOLID)
    return opened


def connect_pockets(tiles, source, blocked):
    """0 bolsões: toda ilha andável (>= 8 tiles) a até 3 tiles de uma rua é ligada à parte principal por uma trilha."""
    opened = []
    for _ in range(6):
        free = ~np.isin(tiles, SOLID) & ~blocked
        lab, n = ndi.label(free)
        src = lab[source[1], source[0]]
        roadish = ndi.binary_dilation(np.isin(tiles, ROADS), structure=np.ones((3, 3)), iterations=3)
        sizes = ndi.sum(free, lab, range(1, n + 1))
        todo = {}
        for i, sz in enumerate(sizes, start=1):
            if i == src or sz < 8:
                continue
            ys, xs = np.nonzero((lab == i) & roadish)
            if len(xs):
                todo['bolsao%d' % i] = (int(xs[0]), int(ys[0]))
        if not todo:
            break
        opened += ensure_reach(tiles, todo, source, blocked)
    return opened


def finish(tiles, aux, slots, lc):
    urban, special = aux['urban'], aux['special']
    yy, xx = np.mgrid[0:MH, 0:MW]
    P = {}
    for k, v in POIS.items():
        if k == 'integrada':
            continue
        P[k] = list(tile_of(*v))
    # ---- marcos: âncora de cada um (onde world-data coloca a arte/bloco) e ponto de interesse
    anchor_dx = {'castle': 3, 'church_w': 3, 'tenrikyo': 4, 'nitirem': 3}
    for sid, v in slots.items():
        fx0, fy0, fx1, fy1 = v['fp']
        P[sid] = [fx0 + anchor_dx.get(v['kind'], 0), fy1]
    # ---- Praça: retângulo, centro
    xa, ya, xb, yb = aux['praca_rect']
    P['praca'] = [(xa + xb) // 2, (ya + yb) // 2]
    P['praca_box'] = [xa, ya, xb, yb]
    # gramado com pavimento nas bordas e uma cruz de caminhos (a igreja entra por cima)
    for y in range(ya, yb + 1):
        for x in range(xa, xb + 1):
            if tiles[y, x] == T['MEADOW']:
                if x in (xa, xb) or y in (ya, yb) or x == P['praca'][0] or y == P['praca'][1]:
                    tiles[y, x] = T['PLAZA']
    # ---- Lago Ikeda: calçadão em volta, passarela no meio, torii na metade norte
    lake = aux['lake']
    lys, lxs = np.nonzero(lake)
    lx0, ly0, lx1, ly1 = int(lxs.min()), int(lys.min()), int(lxs.max()), int(lys.max())
    P['lake_box'] = [lx0, ly0, lx1, ly1]
    P['lagoikeda'] = [int(round(lxs.mean())), int(round(lys.mean()))]
    midy = int(round(lys.mean()))
    ring = ndi.binary_dilation(lake, iterations=1) & ~lake & (tiles == T['SAND'])
    tiles[ring] = T['PATH']
    # a passarela precisa chegar em terra firme nas duas pontas
    for x in range(lx0 - 3, lx1 + 4):
        if tiles[midy, x] in (T['WATER'], T['SAND'], T['PATH']):
            tiles[midy, x] = T['PATH']
    P['bridge_y'] = [midy, midy]
    upper = lys < midy - 1
    P['torii'] = [int(round(lxs[upper].mean())), int(round(lys[upper].mean()))] if upper.any() else P['lagoikeda'][:]
    # parque: o que sobra ao norte do lago recebe os equipamentos (campinho, quadra, skate, parquinho)
    park = aux['park'] & ~np.isin(tiles, [T['WATER'], T['SAND'], T['PATH'], T['ROAD'], T['SIDEWALK'], T['RIVER']])
    north = park & (yy < ly0 - 1)
    nys, nxs = np.nonzero(north)
    if len(nxs):
        P['park_north'] = [int(nxs.min()), int(nys.min()), int(nxs.max()), int(nys.max())]
        tiles[north] = T['MEADOW']
    pys, pxs = np.nonzero(aux['park'])
    P['parque_box'] = [int(pxs.min()), int(pys.min()), int(pxs.max()), int(pys.max())]
    # ponto de entrada do parque (gramado ao sul do lago, na frente da Av. Paul Harris)
    P['ikeda'] = [P['lagoikeda'][0], ly1 + 3]
    # ---- Lagoa Kato
    kato = aux['kato']
    kys, kxs = np.nonzero(kato)
    P['kato'] = [int(round(kxs.mean())), int(round(kys.mean()))]
    P['kato_box'] = [int(kxs.min()), int(kys.min()), int(kxs.max()), int(kys.max())]
    # ---- estádios, cemitério: caixas
    for key, wid in (('estadio_ikeda', AREA_WAYS['estadio_ikeda']), ('estadio_municipal', AREA_WAYS['estadio_municipal']),
                     ('cemiterio', AREA_WAYS['cemiterio'])):
        m = poly_mask(way_tile_pts(wid))
        ys_, xs_ = np.nonzero(m)
        P[key] = [int(round(xs_.mean())), int(round(ys_.mean()))]
        P[key + '_box'] = [int(xs_.min()), int(ys_.min()), int(xs_.max()), int(ys_.max())]
    # ---- Eldorado (parque do bairro): só ponto
    # ---- borda do mapa: mata fechada
    tiles[:2, :] = T['FOREST']
    tiles[-2:, :] = T['FOREST']
    tiles[:, :2] = T['FOREST']
    tiles[:, -2:] = T['FOREST']

    # ---- faixas de pedestre: 4 lados da praça (missão "Travessia segura")
    cross = []
    px, py = P['praca']
    def zebra(x, y, dx, dy):
        run = []
        while 0 <= x < MW and 0 <= y < MH and tiles[y, x] in (T['SIDEWALK'], T['PLAZA'], T['MEADOW']) and not (tiles[y, x] == T['MEADOW'] and not aux['median'][y, x]):
            x += dx
            y += dy
        while 0 <= x < MW and 0 <= y < MH and (tiles[y, x] == T['ROAD'] or aux['median'][y, x]):
            if tiles[y, x] == T['ROAD']:
                run.append((x, y))
            x += dx
            y += dy
        for (a, b) in run:
            tiles[b, a] = T['CROSS_V'] if dx else T['CROSS_H']
        cross.extend(run)
    zebra(xb + 1, py, 1, 0)            # Rua Manoel Ribas (leste)
    zebra(xa - 2, py, -1, 0)           # Avenida (oeste)
    zebra(px, yb + 1, 0, 1)            # sul
    zebra(px, ya - 1, 0, -1)           # norte
    return P, cross


def build_lists(tiles, aux, slots, P, lc, fronts=()):
    """Listas que o world-data usa: postes, ipês, faixa da avenida, lavouras, sítios."""
    urban = aux['urban']
    lamps = []
    side = tiles == T['SIDEWALK']
    keep_free = np.zeros((MH, MW), bool)
    for v in slots.values():
        x0, y0, x1, y1 = v['lot']
        keep_free[y1 - 1:y1 + 4, x0 - 1:x1 + 2] = True
    for (fx, fy) in fronts:                      # frente das portas das casas: nenhum poste/árvore de rua
        keep_free[max(0, fy - 1):fy + 2, max(0, fx - 1):fx + 2] = True
    for y, x in np.argwhere(side):
        if (x * 3 + y * 5) % 11 == 0 and not keep_free[y, x]:
            lamps.append([int(x), int(y)])
    # ipês brancos nas calçadas da Rua Manoel Ribas
    ipe_side = ndi.binary_dilation(aux['ipe'] & (tiles == T['ROAD']), structure=np.ones((3, 3))) & (tiles == T['SIDEWALK'])
    ipes = [[int(x), int(y)] for y, x in np.argwhere(ipe_side) if y % 2 == 0 and not keep_free[y, x]]
    # faixa da avenida, linha a linha: [y, x0, x1] do asfalto (a pista larga de 5 tiles)
    av_rows = []
    avr = aux['asph'] & aux['urban'] & ndi.binary_dilation(aux['median'], iterations=3)
    avr |= aux['median']
    for y in range(MH):
        xs_ = np.nonzero(avr[y])[0]
        if len(xs_):
            av_rows.append([int(y), int(xs_.min()), int(xs_.max())])
    ays, axs = np.where(aux['median'])
    av_box = [int(axs.min()), int(ays.min()), int(axs.max()), int(ays.max())] if len(axs) else None
    # entrada da cidade: ponta sul do trecho urbano da avenida (portal da Fase 1-1)
    if av_rows:
        y, x0, x1 = av_rows[-1]
        P['entrada'] = [x1 + 3, y - 2]
    # lavouras mais perto da cidade
    fields = {}
    ccx, ccy = P['praca']
    for name, t in (('algodao', T['COTTON']), ('cafe', T['COFFEE']), ('soja', T['SOY']), ('terra', T['PLOWED'])):
        lab, n = ndi.label(tiles == t)
        best = None
        for i, sl in enumerate(ndi.find_objects(lab), start=1):
            area = int((lab[sl] == i).sum())
            if area < 60:
                continue
            cyy, cxx = ndi.center_of_mass(lab[sl] == i)
            fx_, fy_ = sl[1].start + cxx, sl[0].start + cyy
            dist = (fx_ - ccx) ** 2 + (fy_ - ccy) ** 2
            if best is None or dist < best[0]:
                best = (dist, [int(fx_), int(fy_)], [sl[1].start, sl[0].start, sl[1].stop - 1, sl[0].stop - 1])
        if best:
            fields[name] = {'at': best[1], 'box': [int(v) for v in best[2]]}
    # sítios e galpões rurais (manchas de telhado no satélite fora da cidade)
    farms = []
    rural_roof = (lc == LC['URBAN']) & ~ndi.binary_dilation(urban, iterations=3) & np.isin(tiles, [T['GRASS'], T['MEADOW']])
    lab, n = ndi.label(rural_roof)
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        area = int((lab[sl] == i).sum())
        if 3 <= area <= 40:
            cyy, cxx = ndi.center_of_mass(lab[sl] == i)
            farms.append([int(sl[1].start + cxx), int(sl[0].start + cyy)])
    return lamps, ipes, av_rows, av_box, fields, farms


def rle(arr):
    flat = np.asarray(arr).ravel().astype(np.uint8)
    out = bytearray()
    i = 0
    n = len(flat)
    while i < n:
        j = i
        while j < n and flat[j] == flat[i] and j - i < 255:
            j += 1
        out += bytes((j - i, int(flat[i])))
        i = j
    return base64.b64encode(bytes(out)).decode()


def write_js(tiles, P, slots, lamps, ipes, av_rows, av_box, fields, farms, urban, bridges, cross):
    b64 = rle(tiles)
    urb = rle(urban.astype(np.uint8))
    city = [int(AX_U.fwd(-420)), int(AX_V.fwd(-650)), int(AX_U.fwd(520)), int(AX_V.fwd(560))]
    poi = {k: [int(c) for c in v] for k, v in P.items()}
    with open(OUT, 'w', encoding='utf8') as f:
        f.write("'use strict';\n")
        f.write('// GERADO por tools/build_world_map.py a partir da geografia real de Assaí (não edite à mão).\n')
        f.write('// Ruas, praças, lagos e córregos: © colaboradores do OpenStreetMap (ODbL). Cobertura do solo: satélite.\n')
        f.write(f'// Mapa reduzido: 1 tile = {M:g} m na cidade (miolo uniforme); fora dela as faixas rurais são comprimidas\n')
        f.write(f'// (ver WORLD_SCALE_AXES). Mapa girado {ROT:g}° para a grade de ruas ficar reta.\n')
        f.write(f'const WORLD_MW = {MW}, WORLD_MH = {MH};\n')
        f.write(f'const WORLD_SCALE_M = {M:g};\n')
        f.write(f'const WORLD_SCALE_AXES = {json.dumps({"u": AX_U.bands(), "v": AX_V.bands()})}; // [tile0, tile1, metros por tile]\n')
        f.write(f'const WORLD_POI = {json.dumps(poi)};\n')
        f.write('// Lotes reservados dos marcos (tiles): lot = reserva total; fp = pegada do prédio (base = fileira da frente);\n')
        f.write('// door = tile da porta (calçada livre na frente); side = lado da entrada (s = sul, w = oeste);\n')
        f.write('// unc = posição INCERTA – revisar Sec. Cultura e Turismo; real_fp = pegada real em metros.\n')
        f.write(f'const WORLD_SLOTS = {json.dumps(slots, ensure_ascii=False)};\n')
        f.write(f'const WORLD_CITY = {json.dumps(city)};   // caixa do "Centro" (miolo comercial), não a cidade inteira\n')
        f.write('const WORLD_HOME_BLOCK = null;   // casas dos quarteirões: próxima camada (world-buildings.js)\n')
        f.write('const WORLD_BLOCKS = [];         // vazio: o mapa novo vem sem casas por quarteirão\n')
        f.write(f'const WORLD_LAMPS = {json.dumps(lamps)};\n')
        f.write(f'const WORLD_FARMS = {json.dumps(farms)};\n')
        f.write(f'const WORLD_IPES = {json.dumps(ipes)}; // ipês brancos da Rua Manoel Ribas\n')
        f.write(f'const WORLD_AV_ROWS = {json.dumps(av_rows)}; // [y, x0, x1] do asfalto da Av. Rio de Janeiro (pista dupla de 3 tiles com canteiro)\n')
        f.write(f'const WORLD_AVENIDA = {json.dumps(av_box)};\n')
        f.write(f'const WORLD_FIELDS = {json.dumps(fields)};\n')
        f.write(f'const WORLD_BRIDGES = {json.dumps(bridges)}; // [x, y]: asfalto/trilha sobre córrego (o desenho da ponte é da arte)\n')
        f.write(f'const WORLD_CROSSWALKS = {json.dumps([[x, y] for x, y in cross])};\n')
        f.write(f"const WORLD_URBAN_RLE = '{urb}'; // 1 = área urbanizada (pares: repetições, valor)\n")
        f.write(f"const WORLD_MAP_RLE = '{b64}';\n")
    print(f'{OUT}: {MW}x{MH}, {len(lamps)} postes, {len(farms)} sítios, {len(b64) // 1024} KB')


def read_escarps():
    """Escarpas MANUAIS (barrancos e escadarias) de js/world-data.js: const WORLD_ESCARPS = [[x0, y0, x1, y1, 'cliff'|'stairs'], ...].
    Fonte única: quem edita é o world-designer em world-data.js; o gerador lê para (1) não pôr casas em cima, (2) tratar como
    obstáculo na checagem de alcance e (3) deixar a camada de altura saltar nelas (CLIFF) ou rampear (STAIRS)."""
    import re
    path = os.path.join(ROOT, 'js', 'world-data.js')
    src = open(path, encoding='utf8').read()
    m = re.search(r'const WORLD_ESCARPS = \[(.*?)\r?\n\];', src, re.S)
    out = []
    if m:
        for a in re.finditer(r"\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'(cliff|stairs)'", m.group(1)):
            out.append([int(a.group(1)), int(a.group(2)), int(a.group(3)), int(a.group(4)), a.group(5)])
    return out


def generate():
    """Pipeline completo em memória: terreno -> lotes dos marcos -> casas -> alcance -> listas. Devolve um dict."""
    lc = load_landcover()
    tiles, aux = build(lc)
    slots = place_slots(tiles, aux)
    P, cross = finish(tiles, aux, slots, lc)
    escarps = read_escarps()
    # permite que os módulos da camada 2 façam "import build_world_map" mesmo quando este arquivo roda como script
    sys.modules.setdefault('build_world_map', sys.modules[__name__])
    import build_world_buildings as BB
    buildings, brep = BB.place_buildings(tiles, aux, slots, P, escarps)
    # pegadas dos prédios = obstáculos; tudo que importa precisa ser alcançável a pé
    blocked = np.zeros((MH, MW), bool)
    for v in slots.values():
        x0, y0, x1, y1 = v['fp']
        blocked[y0:y1 + 1, x0:x1 + 1] = True
    for (bx0, by0, bw, bd, *_r) in buildings:
        blocked[by0 - bd + 1:by0 + 1, bx0:bx0 + bw] = True
    for (x0, y0, x1, y1, kind) in escarps:
        if kind == 'cliff':
            blocked[y0:y1 + 1, x0:x1 + 1] = True
    targets = {}
    for sid, v in slots.items():
        targets['porta:' + sid] = tuple(v['door'])
    px, py = P['praca']
    targets['praca'] = (px, py)
    lx0, ly0, lx1, ly1 = P['lake_box']
    targets['lago_oeste'] = (lx0 - 2, P['bridge_y'][0])
    targets['lago_leste'] = (lx1 + 2, P['bridge_y'][0])
    targets['ikeda'] = tuple(P['ikeda'])
    kx0, ky0, kx1, ky1 = P['kato_box']
    targets['kato_sul'] = (P['kato'][0], ky1 + 2)
    for key in ('estadio_ikeda', 'estadio_municipal', 'cemiterio'):
        bx0, by0, bx1, by1 = P[key + '_box']
        targets[key] = ((bx0 + bx1) // 2, by1 + 2)
    fronts = BB.door_fronts(buildings)
    lamps, ipes, av_rows, av_box, fields, farms = build_lists(tiles, aux, slots, P, lc, fronts)
    targets['entrada'] = tuple(P['entrada'])
    if 'algodao' in fields:
        targets['algodao'] = tuple(fields['algodao']['at'])
    opened = ensure_reach(tiles, targets, (px, py), blocked)
    opened += connect_pockets(tiles, (px, py), blocked)
    return dict(tiles=tiles, aux=aux, slots=slots, P=P, cross=cross, escarps=escarps, buildings=buildings, brep=brep,
                blocked=blocked, lamps=lamps, ipes=ipes, av_rows=av_rows, av_box=av_box, fields=fields, farms=farms,
                opened=opened, lc=lc)


def main():
    if '--satellite' in sys.argv:
        i = sys.argv.index('--satellite')
        oi = sys.argv.index('--sat-origin')
        zi = sys.argv.index('--sat-zoom')
        classify_satellite(sys.argv[i + 1], int(sys.argv[oi + 1]), int(sys.argv[oi + 2]), int(sys.argv[zi + 1]))
    G = generate()
    tiles, aux, slots, P, cross, opened = G['tiles'], G['aux'], G['slots'], G['P'], G['cross'], G['opened']
    for o in opened:
        print('  alcance:', o)
    print('  tocos removidos (vias curtas com ponta solta):', len(aux['report']['prune']), [(n, l) for _, n, l in aux['report']['prune']][:12])
    for n in aux['report']['notes']:
        print('  nota:', n)
    br = np.argwhere(aux['bridge'])
    bridges = [[int(x), int(y)] for y, x in br] + [[o[2], o[3]] for o in opened if len(o) == 4]
    write_js(tiles, P, slots, G['lamps'], G['ipes'], G['av_rows'], G['av_box'], G['fields'], G['farms'], aux['urban'], bridges, cross)
    print('  pontes (asfalto/trilha sobre córrego): %d tiles' % len(bridges))
    ws = {}
    for _, x0, x1 in G['av_rows']:
        ws[x1 - x0 + 1] = ws.get(x1 - x0 + 1, 0) + 1
    print('  larguras da pista da avenida (tiles: fileiras):', dict(sorted(ws.items())))
    for k, v in slots.items():
        print('%-15s lote %-22s pegada %s (real %s) deslocamento %4.1f tiles  porta %s' % (
            k, v['lot'], v['fp_tiles'], v['fp_real_tiles'], v['shift'], v['door']))
    import build_world_buildings as BB
    BB.write_js(G['buildings'], G['brep'])
    try:
        import build_world_height as BH
        BH.build_and_write(G)
    except ImportError:
        print('  (sem tools/build_world_height.py: altura não regerada)')
    out = os.environ.get('MAP_PREVIEW')
    print('mapa', MW, 'x', MH)
    if out:
        def ov(d, k):
            for v in slots.values():
                x0, y0, x1, y1 = v['lot']
                d.rectangle([x0 * k, y0 * k, (x1 + 1) * k - 1, (y1 + 1) * k - 1], outline='#ff00ff')
                f = v['fp']
                d.rectangle([f[0] * k, f[1] * k, (f[2] + 1) * k - 1, (f[3] + 1) * k - 1], fill='#ffffff', outline='#000000')
                d.text((x0 * k, y0 * k - 8), v['id'], fill='#ffffff')
            cols = {0: '#d97706', 1: '#2563eb', 2: '#6b7280', 3: '#a16207'}
            for (bx, by, bw, bd, tp, sd, fr) in G['buildings']:
                d.rectangle([bx * k, (by - bd + 1) * k, (bx + bw) * k - 1, (by + 1) * k - 1], fill=cols[tp], outline='#111827')
        preview(tiles, out, ov)


if __name__ == '__main__':
    main()
