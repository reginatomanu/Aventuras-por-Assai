"""Gera o mapa do mundo aberto (js/world-map.js) a partir da geografia REAL de Assaí.

Fontes:
  - Ruas, praças, lagos e córregos: OpenStreetMap (assets/src/osm-assai.json, © colaboradores do OpenStreetMap, ODbL).
  - Cobertura do solo (mata, pasto, lavoura, terra roxa): classificada a partir de imagem de satélite e guardada
    em assets/src/landcover.png (só as classes, não a foto). Para refazer a partir de um mosaico de satélite:
        python tools/build_world_map.py --satellite mosaico.jpg --sat-origin 47017 74286 --sat-zoom 17
  - Pontos turísticos: coordenadas do Google Maps / OpenStreetMap (POIS abaixo).

O mapa é girado ROT graus para a grade de ruas (inclinada ~66° no mundo real) ficar reta na tela, como num jogo
16-bit; o norte fica ~24° inclinado. Escala: 1 tile (16 px) = M metros.

Uso: python tools/build_world_map.py
"""
import base64
import json
import math
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OSM = os.path.join(ROOT, 'assets', 'src', 'osm-assai.json')
LANDCOVER = os.path.join(ROOT, 'assets', 'src', 'landcover.png')
OUT = os.path.join(ROOT, 'js', 'world-map.js')

LAT0, LON0 = -23.3765, -50.8440      # centro de referência (Praça da Matriz)
M = 6.0                               # metros por tile no miolo da cidade
M_RURAL = 13.0                        # metros por tile fora dele (zona rural mais compacta)
ROT = 24.0                            # graus: a grade real (66°) vira vertical/horizontal
KM = 111320.0
COSL = math.cos(math.radians(-LAT0))

# Tiles (mesmos números de WT em js/world-art.js)
T = dict(GRASS=0, MEADOW=1, HILL=2, CLIFF=3, STAIRS=4, ROAD=5, CROSS_H=6, CROSS_V=7, SIDEWALK=8, PLAZA=9,
         DIRT=10, PATH=11, SAND=12, WATER=13, RIVER=14, SOY=15, COTTON=16, COFFEE=17, PLOWED=18, FOREST=19,
         GARDEN=20, COURT=21, PITCH=22, HORTA=23, SUCC=24)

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
    'felix': (-23.39388, -50.85335),
    'kobo': (-23.42789, -50.86458),   # fica a ~6 km: vai para a borda sul, na estrada rural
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


# Recorte do mapa no sistema girado (metros): cidade, Lagoa Kato, Tenrikyo, Estância Félix e lavouras em volta
U0, U1, V0, V1 = -2350.0, 2900.0, -2150.0, 2350.0
# Miolo da cidade (Memorial, Praça, Shoshinji, Parque Ikeda, Vale do Sol...) em escala maior. A escala é separada
# no eixo horizontal e no vertical, então ruas retas continuam retas e a posição relativa dos lugares se mantém.
UC0, UC1, VC0, VC1 = -700.0, 700.0, -1100.0, 900.0


class Axis:
    def __init__(self, a0, c0, c1, a1):
        self.k = [a0, c0, c1, a1]
        self.s = [M_RURAL, M, M_RURAL]
        self.t = [0.0]
        for i in range(3):
            self.t.append(self.t[-1] + (self.k[i + 1] - self.k[i]) / self.s[i])
        self.n = int(self.t[-1])

    def fwd(self, m):
        for i in range(3):
            if m <= self.k[i + 1] or i == 2:
                return self.t[i] + (m - self.k[i]) / self.s[i]

    def inv(self, t):
        for i in range(3):
            if t <= self.t[i + 1] or i == 2:
                return self.k[i] + (t - self.t[i]) * self.s[i]


AX_U = Axis(U0, UC0, UC1, U1)
AX_V = Axis(V0, VC0, VC1, V1)
MW = AX_U.n
MH = AX_V.n


def tile_f(u, v):
    return AX_U.fwd(u), AX_V.fwd(v)


def tile_of(lat, lon):
    x, y = tile_f(*rot(*to_m(lat, lon)))
    return int(x), int(y)


def tile_center_latlon(tx, ty):
    u, v = AX_U.inv(tx + 0.5), AX_V.inv(ty + 0.5)
    return from_m(*unrot(u, v))


# ---------------------------------------------------------------- cobertura do solo a partir do satélite
def classify_satellite(path, ox, oy, z):
    sat = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    n = 2 ** z
    lc = np.zeros((MH, MW), np.uint8)
    feats = np.zeros((MH, MW, 4), np.float32)
    for ty in range(MH):
        for tx in range(MW):
            lat, lon = tile_center_latlon(tx, ty)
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
    # textura numa janela maior (mata = copas irregulares; pasto = liso)
    tex = ndi.uniform_filter(sd, 3)
    lc[:] = LC['GRASS']
    lc[(gr > 25) & (br < 60) & (tex < 9)] = LC['CROP']                 # lavoura verde, uniforme
    lc[((br < 34) | ((br < 58) & (tex > 11.5))) & (gr > 4)] = LC['FOREST']
    lc[(gr < -8) & (br < 108)] = LC['SOIL']                             # terra roxa
    lc[(gr < -6) & (br >= 108)] = LC['DRY']                             # palha / lavoura seca
    lc[(sd > 30) & (gr < 12)] = LC['URBAN']                             # telhados e asfalto
    # suaviza (moda 3x3) para os talhões virarem manchas limpas
    out = lc.copy()
    pad = np.pad(lc, 1, mode='edge')
    stack = np.stack([pad[dy:dy + MH, dx:dx + MW] for dy in range(3) for dx in range(3)])
    for c in range(6):
        cnt = (stack == c).sum(0)
        if c == 0:
            best, bestc = cnt, np.zeros_like(lc)
        else:
            m = cnt > best
            best = np.where(m, cnt, best)
            bestc = np.where(m, c, bestc)
    out = bestc.astype(np.uint8)
    Image.fromarray(out * 40).save(LANDCOVER)
    print('landcover salvo:', LANDCOVER, out.shape)
    return out


# ---------------------------------------------------------------- desenho
URBAN_ROADS = {'residential', 'living_street', 'tertiary', 'tertiary_link', 'secondary', 'secondary_link',
               'primary', 'primary_link', 'unclassified'}
PAVED = {'residential', 'living_street', 'tertiary', 'tertiary_link', 'secondary', 'secondary_link', 'primary',
         'primary_link'}


def osm_ways():
    d = json.load(open(OSM, encoding='utf8'))
    for e in d['elements']:
        if e['type'] == 'way' and e.get('geometry'):
            pts = []
            for p in e['geometry']:
                pts.append(tile_f(*rot(*to_m(p['lat'], p['lon']))))
            yield e.get('tags', {}), pts


def poly_mask(pts):
    im = Image.new('L', (MW, MH), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(im).polygon([(x, y) for x, y in pts], fill=1, outline=1)
    return np.asarray(im).astype(bool)


def line_mask(pts, w):
    im = Image.new('L', (MW, MH), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(im).line([(x, y) for x, y in pts], fill=1, width=max(1, int(w)))
    return np.asarray(im).astype(bool)


def stair_mask(a, b, w):
    """Rua diagonal como escadinha limpa: pincel w x w seguindo a linha (cada passo encosta no anterior)."""
    m = np.zeros((MH, MW), bool)
    x0, y0, x1, y1 = a[0], a[1], b[0], b[1]
    n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
    off = w // 2
    for i in range(n + 1):
        t = i / n
        x = int(round(x0 + (x1 - x0) * t)) - off
        y = int(round(y0 + (y1 - y0) * t)) - off
        m[max(0, y):max(0, y + w), max(0, x):max(0, x + w)] = True
    return m


def cluster(vals, tol=1.6):
    """Agrupa coordenadas próximas (pedaços da mesma rua) num valor só: a grade fica reta."""
    if not vals:
        return {}
    vals = sorted(vals)
    groups, cur = [], [vals[0]]
    for v in vals[1:]:
        if v[0] - cur[-1][0] <= tol:
            cur.append(v)
        else:
            groups.append(cur)
            cur = [v]
    groups.append(cur)
    out = {}
    for gr in groups:
        c = sum(a * w for a, w in gr) / max(1e-6, sum(w for _, w in gr))
        for a, _ in gr:
            out[a] = c
    return out


def build(lc):
    tiles = np.full((MH, MW), T['GRASS'], np.uint8)
    rng = np.random.default_rng(1932)

    # 1) terreno real (satélite)
    tiles[lc == LC['FOREST']] = T['FOREST']
    tiles[lc == LC['CROP']] = T['SOY']
    tiles[lc == LC['SOIL']] = T['PLOWED']
    tiles[lc == LC['DRY']] = T['COTTON']
    pasture = (lc == LC['GRASS']) | (lc == LC['URBAN'])
    var = ndi.uniform_filter(rng.random((MH, MW)), 9) > 0.5
    tiles[pasture & var] = T['MEADOW']

    ways = list(osm_ways())

    # 2) área urbana = onde há muitas ruas de bairro
    road_thin = np.zeros((MH, MW), bool)
    for tg, pts in ways:
        if tg.get('highway') in ('residential', 'living_street', 'tertiary'):
            road_thin |= line_mask(pts, 1)
    dens = ndi.uniform_filter(road_thin.astype(float), 25)
    urban = ndi.binary_fill_holes(ndi.binary_closing(dens > 0.045, iterations=4))
    urban = ndi.binary_opening(urban, iterations=3)
    tiles[urban] = T['GRASS']

    # cafezais históricos: pastos grandes a noroeste da cidade
    ys, xs = np.where(urban)
    cx, cy = xs.mean(), ys.mean()
    yy, xx = np.mgrid[0:MH, 0:MW]
    nw = (xx < cx - 40) & (yy < cy - 30) & ~urban
    big = ndi.binary_opening(pasture & nw, iterations=4)
    tiles[big] = T['COFFEE']

    # 3) áreas do OpenStreetMap, em camadas: parques -> campos -> água (a água fica sempre por cima)
    polys = [(tg, pts) for tg, pts in ways if len(pts) >= 3 and pts[0] == pts[-1]]

    def layer(tg):
        if tg.get('natural') == 'water' or tg.get('landuse') == 'reservoir' or tg.get('leisure') == 'swimming_pool':
            return 3
        if tg.get('leisure') in ('pitch', 'stadium', 'sports_centre'):
            return 2
        return 1
    for tg, pts in sorted(polys, key=lambda p: layer(p[0])):
        m = poly_mask(pts)
        L = layer(tg)
        if L == 3:
            tiles[ndi.binary_dilation(m) & ~m & (tiles != T['WATER'])] = T['SAND']
            tiles[m] = T['WATER']
        elif L == 2:
            if tg.get('leisure') == 'sports_centre':
                tiles[m] = T['PLAZA']
            else:
                tiles[m] = T['PITCH'] if m.sum() >= 40 else T['COURT']
        elif tg.get('leisure') == 'park':
            tiles[m] = T['MEADOW']
        elif tg.get('landuse') == 'cemetery':
            tiles[m] = T['GARDEN']
        elif tg.get('landuse') == 'industrial':
            tiles[m] = T['PLAZA']

    # córregos (Ribeirão Peroba e afluentes), com mata ciliar
    for tg, pts in ways:
        if tg.get('waterway') in ('stream', 'river'):
            lm = line_mask(pts, 1)
            ciliar = ndi.binary_dilation(lm, iterations=2) & ~urban
            tiles[ciliar & (tiles != T['WATER'])] = T['FOREST']
            tiles[lm] = T['RIVER']

    # 4) ruas: segmentos quase retos viram linhas da grade; os outros (rodovia em curva) ficam inclinados
    segs = []
    hy, vx = [], []
    for tg, pts in ways:
        hw = tg.get('highway')
        if hw not in URBAN_ROADS and hw not in ('track', 'footway', 'path', 'pedestrian'):
            continue
        if hw.endswith('_link'):
            continue   # alças de acesso duplicadas viravam manchas de asfalto
        for a, b in zip(pts, pts[1:]):
            dx, dy = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dy)
            if L < 0.2:
                continue
            ang = abs(math.degrees(math.atan2(dy, dx))) % 180
            kind = 'H' if (ang < 14 or ang > 166) else ('V' if 76 < ang < 104 else 'D')
            segs.append((hw, tg.get('name', ''), kind, a, b))
            if kind == 'H':
                hy.append((round((a[1] + b[1]) / 2, 2), L))
            elif kind == 'V':
                vx.append((round((a[0] + b[0]) / 2, 2), L))
    hmap, vmap = cluster(hy), cluster(vx)

    def width(hw, a):
        if hw in ('footway', 'path', 'pedestrian'):
            return 1
        return 2

    road = np.zeros((MH, MW), np.uint8)   # 0 nada, 1 asfalto, 2 terra, 3 caminho
    avenida = np.zeros((MH, MW), bool)    # Avenida Rio de Janeiro (comercial)
    ipe_rua = np.zeros((MH, MW), bool)    # Rua Manoel Ribas (a "rua de cima" da avenida, cheia de ipês brancos)
    IPE_STREET = 'Rua Manoel Ribas'
    for hw, name, kind, a, b in segs:
        w = width(hw, a)
        before = road.copy() if name in ('Avenida Rio de Janeiro', IPE_STREET) else None
        target = avenida if name == 'Avenida Rio de Janeiro' else ipe_rua
        inside = urban[min(MH - 1, max(0, int(a[1]))), min(MW - 1, max(0, int(a[0])))]
        val = 3 if w == 1 else (1 if (hw in PAVED or inside) else 2)
        if kind == 'H':
            yc = hmap[round((a[1] + b[1]) / 2, 2)]
            x0, x1 = sorted((a[0], b[0]))
            r0 = int(round(yc - w / 2))
            xs0, xs1 = int(math.floor(x0 - w / 2)), int(math.ceil(x1 + w / 2))
            sl = road[max(0, r0):max(0, r0 + w), max(0, xs0):max(0, xs1)]
        elif kind == 'V':
            xc = vmap[round((a[0] + b[0]) / 2, 2)]
            y0, y1 = sorted((a[1], b[1]))
            c0 = int(round(xc - w / 2))
            ys0, ys1 = int(math.floor(y0 - w / 2)), int(math.ceil(y1 + w / 2))
            sl = road[max(0, ys0):max(0, ys1), max(0, c0):max(0, c0 + w)]
        else:
            lm = stair_mask(a, b, w)
            sel = lm & ((road == 0) | (road > val))
            road[sel] = val
            if before is not None:
                target |= lm
            continue
        np.copyto(sl, np.where((sl == 0) | (sl > val), val, sl))
        if before is not None:
            target |= road != before
    # limpeza: buraquinhos entre ruas viram rua; pontas soltas e pedacinhos isolados somem
    for val in (1, 2):
        r = road == val
        nb = sum(np.roll(np.roll(r, dy, 0), dx, 1).astype(int) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        road[(road == 0) & (nb >= 3)] = val
        for _ in range(2):
            r = road == val
            nb = sum(np.roll(np.roll(r, dy, 0), dx, 1).astype(int) for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            road[r & (nb <= 1)] = 0
        lab, n = ndi.label(road == val)
        if n:
            sizes = ndi.sum(road == val, lab, range(1, n + 1))
            for i, sz in enumerate(sizes, start=1):
                if sz < 8:
                    road[lab == i] = 0
    tiles[road == 1] = T['ROAD']
    tiles[road == 2] = T['DIRT']
    tiles[(road == 3) & ~np.isin(tiles, [T['WATER'], T['RIVER']])] = T['PATH']

    # 5) calçadas: grama da cidade encostada no asfalto
    isroad = tiles == T['ROAD']
    near = ndi.binary_dilation(isroad, structure=np.ones((3, 3)))
    side = near & ~isroad & urban & np.isin(tiles, [T['GRASS'], T['MEADOW']])
    tiles[side] = T['SIDEWALK']
    sw = tiles == T['SIDEWALK']
    lab, n = ndi.label(sw)
    if n:
        sizes = ndi.sum(sw, lab, range(1, n + 1))
        for i, sz in enumerate(sizes, start=1):
            if sz <= 4:
                tiles[lab == i] = T['ROAD']

    P = {k: tile_of(*v) for k, v in POIS.items()}

    def block_at(x, y):
        free = np.isin(tiles, [T['GRASS'], T['MEADOW'], T['SIDEWALK'], T['PLAZA'], T['GARDEN']]) & ~np.isin(tiles, [T['ROAD']])
        lab, _ = ndi.label(free & (tiles != T['SIDEWALK']))
        i = lab[y, x]
        return lab == i if i else None

    def clip_rect(x0, y0, x1, y1):
        return max(0, x0), max(0, y0), min(MW - 1, x1), min(MH - 1, y1)

    landmark = np.zeros((MH, MW), bool)

    def stamp(x0, y0, x1, y1, t, only=None):
        x0, y0, x1, y1 = clip_rect(x0, y0, x1, y1)
        sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        keep = ~np.isin(tiles[sl], [T['ROAD'], T['WATER'], T['RIVER']]) if only is None else only[sl]
        tiles[sl][keep] = t
        landmark[sl] |= True

    # Memorial: o quarteirão vira o Morro do Castelo (barranco, escada ao sul, pátio no alto)
    mx, my = P['memorial']
    blk = block_at(mx, my)
    if blk is not None and blk.sum() < 600:
        ring = blk & ~ndi.binary_erosion(blk)
        tiles[blk] = T['HILL']
        tiles[ring] = T['CLIFF']
        landmark |= ndi.binary_dilation(blk)
    stamp(mx - 6, my - 3, mx + 6, my + 3, T['PLAZA'], only=np.isin(tiles, [T['HILL'], T['GRASS'], T['MEADOW']]))
    # escada saindo do pátio para o sul até a calçada
    for y in range(my + 4, my + 20):
        if tiles[y, mx] in (T['SIDEWALK'], T['ROAD']):
            break
        tiles[y, mx - 1:mx + 2] = T['STAIRS']

    # Praça da Matriz (contornos reais do OSM): a igreja no polígono da Paróquia São José, com o adro;
    # o resto vira gramado com caminhos, fileira de palmeiras e a fonte (como na foto de drone)
    praca = igreja = None
    for tg, pts in ways:
        if tg.get('name') == 'Praça da Igreja Matriz' and len(pts) > 2:
            praca = poly_mask(pts)
        if tg.get('name') == 'Paróquia São José' and len(pts) > 2:
            igreja = poly_mask(pts)
    if praca is not None:
        area = praca | (igreja if igreja is not None else False)
        area &= ~np.isin(tiles, [T['ROAD']])
        tiles[area] = T['MEADOW']
        edge = area & ~ndi.binary_erosion(area)
        tiles[edge] = T['PLAZA']
        if igreja is not None:
            tiles[ndi.binary_dilation(igreja) & area] = T['PLAZA']
            iys, ixs = np.where(igreja)
            P['matriz'] = (int(round(ixs.mean())), int(iys.max()) - 1)
        lawn = area & (tiles == T['MEADOW'])
        ys_, xs_ = np.where(lawn)
        pcx, pcy = int(round(xs_.mean())), int(round(ys_.mean()))
        tiles[lawn & (yy == pcy)] = T['PLAZA']
        tiles[lawn & (xx == pcx)] = T['PLAZA']
        landmark |= ndi.binary_dilation(area)
        P['praca'] = (pcx, pcy)
        ays, axs = np.where(area)
        P['praca_box'] = (int(axs.min()), int(ays.min()), int(axs.max()), int(ays.max()))

    # Lago do Parque Ikeda: passarela atravessando o meio (foto de drone) e o torii dentro d'água
    lix, liy = P['lagoikeda']
    lab_w, _ = ndi.label(tiles == T['WATER'])
    wid = lab_w[liy, lix] or lab_w[max(0, liy - 3):liy + 4, max(0, lix - 3):lix + 4].max()
    if wid:
        wys, wxs = np.where(lab_w == wid)
        midy = int(round(wys.mean()))
        row = wxs[wys == midy]
        for x in range(int(row.min()) - 1, int(row.max()) + 2):
            if tiles[midy, x] in (T['WATER'], T['SAND']):
                tiles[midy, x] = T['PATH']
        upper = wys < midy - 1
        P['torii'] = (int(round(wxs[upper].mean())), int(round(wys[upper].mean()))) if upper.any() else (lix, liy)
        landmark |= ndi.binary_dilation(lab_w == wid, iterations=2)
        lake = lab_w == wid
        P['lake_box'] = (int(wxs.min()), int(wys.min()), int(wxs.max()), int(wys.max()))
        P['bridge_y'] = (midy, midy)
        # calçadão em volta do lago (no lugar da areia), como nas fotos 24 e 27
        ring = ndi.binary_dilation(lake, iterations=1) & ~lake & (tiles == T['SAND'])
        tiles[ring] = T['PATH']
    # área do parque (contorno do OSM, sem ruas e sem o lago): o norte do lago recebe os equipamentos
    for tg, pts in ways:
        if tg.get('name') == 'Parque Ikeda' and len(pts) > 2:
            pk = poly_mask(pts) & ~np.isin(tiles, [T['ROAD'], T['WATER'], T['RIVER']])
            pys, pxs = np.where(pk)
            if len(pxs):
                top = P.get('lake_box', (0, MH, 0, MH))[1]
                north = pk & (yy < top - 2)
                nys, nxs = np.where(north)
                if len(nxs):
                    P['park_north'] = (int(nxs.min()), int(nys.min()), int(nxs.max()), int(nys.max()))
                    tiles[north] = T['MEADOW']
                landmark |= pk

    def fit(key, hw, depth, r=14):
        """Move o ponto para o lugar mais próximo onde o prédio (2*hw+1 tiles de largura, depth de fundo
        e 3 de frente) cabe sem pisar em rua, água ou mata: o prédio fica dentro do quarteirão real."""
        x0, y0 = P[key]
        bad = np.isin(tiles, [T['ROAD'], T['CROSS_H'], T['CROSS_V'], T['WATER'], T['RIVER'], T['FOREST'], T['CLIFF']])
        best = None
        for d in range(r + 1):
            for dy in range(-d, d + 1):
                for dx in range(-d, d + 1):
                    if max(abs(dx), abs(dy)) != d:
                        continue
                    x, y = x0 + dx, y0 + dy
                    if x - hw < 0 or x + hw >= MW or y - depth < 0 or y + 3 >= MH:
                        continue
                    if not bad[y - depth:y + 4, x - hw:x + hw + 1].any():
                        best = (x, y)
                        break
                if best:
                    break
            if best:
                break
        if best:
            P[key] = best
        return P[key]

    # Shoshinji: jardim de templo com caminho
    fit('shoshinji', 6, 5)
    sx, sy = P['shoshinji']
    stamp(sx - 5, sy - 3, sx + 5, sy + 4, T['GARDEN'])
    # caminho de entrada até a calçada, sem casas na frente do templo
    y = sy + 1
    while y < MH and tiles[y, sx] not in (T['SIDEWALK'], T['ROAD']):
        tiles[y, sx - 1:sx + 2] = T['PATH']
        landmark[y, sx - 3:sx + 4] = True
        y += 1

    # Vale do Sol (Colégio Estadual de Educação Profissional): gramado, pátio e estacionamento
    fit('valedosol', 14, 5)
    vx_, vy_ = P['valedosol']
    stamp(vx_ - 9, vy_ - 4, vx_ + 9, vy_ + 2, T['MEADOW'])
    stamp(vx_ - 9, vy_ + 1, vx_ + 9, vy_ + 3, T['PLAZA'])

    # Templos e igrejas fora do centro
    for k in ('tenrikyo', 'nitirem'):
        fit(k, 7, 5)
        x, y = P[k]
        stamp(x - 6, y - 3, x + 6, y + 3, T['GARDEN'])
        stamp(x - 6, y + 2, x + 6, y + 3, T['PLAZA'])

    # Lagoa Kato: se o OSM não tiver o contorno, uma lagoa oval no ponto real
    kx, ky = P['kato']
    if tiles[ky, kx] != T['WATER']:
        e = ((xx - kx) / 9.5) ** 2 + ((yy - ky) / 6.5) ** 2
        tiles[(e <= 1.35) & (e > 1)] = T['SAND']
        tiles[e <= 1] = T['WATER']
    landmark[ky - 9:ky + 10, kx - 13:kx + 14] = True

    # Estância Félix (pesqueiro): clareira com tanque
    fx, fy = P['felix']
    stamp(fx - 8, fy - 6, fx + 8, fy + 6, T['MEADOW'], only=~np.isin(tiles, [T['ROAD'], T['DIRT']]))
    e = ((xx - (fx + 4)) / 4.5) ** 2 + ((yy - (fy - 2)) / 3) ** 2
    tiles[e <= 1] = T['WATER']

    # Sítio Kobo fica a ~6 km: vai para a borda sul do mapa, no fim da estrada rural
    kbx, kby = P['kobo']
    kbx, kby = min(MW - 20, max(20, kbx)), min(MH - 14, max(14, kby))
    P['kobo'] = (kbx, kby)
    stamp(kbx - 9, kby - 7, kbx + 9, kby + 6, T['MEADOW'], only=~np.isin(tiles, [T['ROAD'], T['DIRT']]))
    stamp(kbx - 8, kby + 2, kbx + 7, kby + 5, T['HORTA'])

    # Sítios do roteiro rural (posição aproximada: zona rural a oeste)
    P['ballarini'] = (P['nitirem'][0] - 70, P['nitirem'][1] + 30)
    P['suculentas'] = (P['ikeda'][0] - 75, P['ikeda'][1] + 40)
    for k, w_, h_ in (('ballarini', 9, 6), ('suculentas', 9, 6)):
        x, y = P[k]
        stamp(x - w_, y - h_, x + w_, y + h_, T['MEADOW'], only=~np.isin(tiles, [T['ROAD'], T['DIRT']]))
    sx2, sy2 = P['suculentas']
    stamp(sx2 - 7, sy2 + 2, sx2 + 7, sy2 + 5, T['SUCC'])

    # Mata do Tibagi: trilha da estrada mais próxima até um mirante na mata a nordeste
    forest = tiles == T['FOREST']
    lab, n = ndi.label(forest)
    sizes = ndi.sum(forest, lab, range(1, n + 1))
    big_id = int(np.argmax(sizes)) + 1
    fys, fxs = np.where(lab == big_id)
    i = np.argmax(fxs - fys * 0.6)                 # ponto mais a nordeste da maior mata
    mirx, miry = int(fxs[i]) - 6, int(fys[i]) + 6
    mirx, miry = min(MW - 10, mirx), max(8, miry)
    roads_xy = np.argwhere(np.isin(tiles, [T['ROAD'], T['DIRT']]))
    roads_xy = roads_xy[(roads_xy[:, 0] > 4) & (roads_xy[:, 0] < MH - 5) & (roads_xy[:, 1] > 4) & (roads_xy[:, 1] < MW - 5)]
    dd = (roads_xy[:, 0] - miry) ** 2 + (roads_xy[:, 1] - mirx) ** 2
    ry, rx = roads_xy[int(np.argmin(dd))]
    # trilha em L
    for x in range(min(rx, mirx), max(rx, mirx) + 1):
        if tiles[ry, x] not in (T['ROAD'], T['DIRT']):
            tiles[ry, x] = T['PATH']
    for y in range(min(ry, miry), max(ry, miry) + 1):
        if tiles[y, mirx] not in (T['ROAD'], T['DIRT']):
            tiles[y, mirx] = T['PATH']
    e = ((xx - mirx) / 6) ** 2 + ((yy - miry) / 4.5) ** 2
    tiles[(e <= 1) & (tiles != T['PATH'])] = T['MEADOW']
    P['mirante'] = (mirx, miry)
    # portão (tronco caído) na entrada da mata, em cima da trilha
    on_trail = [(x, ry) for x in range(min(rx, mirx), max(rx, mirx) + 1) if forest[ry, x]] + \
               [(mirx, y) for y in range(min(ry, miry), max(ry, miry) + 1) if forest[y, mirx]]
    P['gate'] = on_trail[0] if on_trail else (mirx, miry + 5)
    P['mata'] = P['gate']

    # 6) borda do mapa: mata fechada
    tiles[:2, :] = T['FOREST']; tiles[-2:, :] = T['FOREST']; tiles[:, :2] = T['FOREST']; tiles[:, -2:] = T['FOREST']

    # 5b) todo lugar importante precisa ser alcançável a pé a partir da praça: se não for, abre uma trilha
    solid = [T['FOREST'], T['WATER'], T['RIVER'], T['CLIFF']]

    def reach_from(x, y):
        free = ~np.isin(tiles, solid)
        lab, _ = ndi.label(free)
        return lab == lab[y, x]
    must = ['memorial', 'praca', 'shoshinji', 'ikeda', 'valedosol', 'eldorado', 'tenrikyo', 'nitirem', 'kato', 'felix',
            'kobo', 'ballarini', 'suculentas', 'gate', 'mirante']
    for key in must:
        if key not in P:
            continue
        ok = reach_from(*P['praca'])
        x, y = P[key]
        cand = [(x, y), (x, y + 2), (x, y + 3), (x + 2, y), (x - 2, y)]
        if any(0 <= cy < MH and 0 <= cx < MW and ok[cy, cx] for cx, cy in cand):
            continue
        pts = np.argwhere(ok)
        d = (pts[:, 0] - y) ** 2 + (pts[:, 1] - x) ** 2
        ty_, tx_ = pts[int(np.argmin(d))]
        # trilha em L até lá (cruza rio com uma pinguela)
        for xx_ in range(min(x, tx_), max(x, tx_) + 1):
            if tiles[y, xx_] in solid:
                tiles[y, xx_] = T['PATH']
        for yy_ in range(min(y, ty_), max(y, ty_) + 1):
            if tiles[yy_, tx_] in solid:
                tiles[yy_, tx_] = T['PATH']
        print(f'  trilha aberta até {key}: {abs(x - tx_) + abs(y - ty_)} tiles')


    # 7) faixas de pedestre em volta da praça (missão "Travessia segura")
    cross = []
    if 'praca_box' in P:
        x0, y0, x1, y1 = P['praca_box']
        midx, midy = (x0 + x1) // 2, (y0 + y1) // 2
        for (x, y, dx, dy) in ((x1 + 1, midy, 1, 0), (x0 - 1, midy, -1, 0), (midx, y1 + 1, 0, 1), (midx, y0 - 1, 0, -1)):
            run = []
            while 0 <= x < MW and 0 <= y < MH and tiles[y, x] in (T['SIDEWALK'],):
                x += dx; y += dy
            while 0 <= x < MW and 0 <= y < MH and tiles[y, x] == T['ROAD']:
                run.append((x, y)); x += dx; y += dy
            for (a, b) in run:
                tiles[b, a] = T['CROSS_V'] if dx else T['CROSS_H']
                if dx:
                    if tiles[b + 1, a] == T['ROAD']: tiles[b + 1, a] = T['CROSS_V']
                else:
                    if tiles[b, a + 1] == T['ROAD']: tiles[b, a + 1] = T['CROSS_H']
            cross += run

    # 8) quarteirões para as casas (só grama da cidade, fora dos pontos turísticos)
    yard = (tiles == T['GRASS']) & urban & ~landmark
    lab, n = ndi.label(yard)
    blocks = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        if sl is None:
            continue
        area = int((lab[sl] == i).sum())
        if area < 12:
            continue
        y0, y1, x0, x1 = sl[0].start, sl[0].stop - 1, sl[1].start, sl[1].stop - 1
        blocks.append([int(x0), int(y0), int(x1), int(y1)])

    # casa da família: quarteirão mais perto da praça, a sudoeste
    hx, hy = P['praca'][0] - 14, P['praca'][1] + 12
    home = min(blocks, key=lambda b: ((b[0] + b[2]) / 2 - hx) ** 2 + ((b[1] + b[3]) / 2 - hy) ** 2)

    # postes ao longo das calçadas
    lamps = []
    side = tiles == T['SIDEWALK']
    for y, x in np.argwhere(side):
        if (x * 3 + y * 5) % 23 == 0:
            lamps.append([int(x), int(y)])

    # sítios e galpões rurais (manchas de telhado no satélite fora da cidade)
    farms = []
    rural_roof = (lc == LC['URBAN']) & ~ndi.binary_dilation(urban, iterations=6) & np.isin(tiles, [T['GRASS'], T['MEADOW']])
    lab, n = ndi.label(rural_roof)
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        area = int((lab[sl] == i).sum())
        if 4 <= area <= 60:
            cyy, cxx = ndi.center_of_mass(lab[sl] == i)
            farms.append([int(sl[1].start + cxx), int(sl[0].start + cyy)])

    # ipês brancos nas calçadas da Rua Manoel Ribas (fotos: rua toda branca na florada)
    ipe_side = ndi.binary_dilation(ipe_rua & (tiles == T['ROAD']), structure=np.ones((3, 3))) & (tiles == T['SIDEWALK'])
    ipes = [[int(x), int(y)] for y, x in np.argwhere(ipe_side) if y % 2 == 0]
    # faixa da avenida, linha a linha, para as lojas
    av_rows = []
    avr = avenida & (tiles == T['ROAD']) & urban
    for y in range(MH):
        xs_ = np.nonzero(avr[y])[0]
        if len(xs_):
            av_rows.append([int(y), int(xs_.min()), int(xs_.max())])
    ays, axs = np.where(avenida & urban)
    av_box = [int(axs.min()), int(ays.min()), int(axs.max()), int(ays.max())] if len(axs) else None
    # entrada da cidade: ponta sul da avenida
    if len(axs):
        k = int(np.argmax(ays))
        P['entrada'] = (int(axs[k]) + 3, int(ays[k]) - 2)

    # lavouras mais perto da cidade (para moradores, fardos e zonas)
    fields = {}
    ccx, ccy = P['praca']
    for name, t in (('algodao', T['COTTON']), ('cafe', T['COFFEE']), ('soja', T['SOY']), ('terra', T['PLOWED'])):
        lab, n = ndi.label(tiles == t)
        best = None
        for i, sl in enumerate(ndi.find_objects(lab), start=1):
            area = int((lab[sl] == i).sum())
            if area < 120:
                continue
            cyy, cxx = ndi.center_of_mass(lab[sl] == i)
            fx_, fy_ = sl[1].start + cxx, sl[0].start + cyy
            dist = (fx_ - ccx) ** 2 + (fy_ - ccy) ** 2
            if best is None or dist < best[0]:
                best = (dist, [int(fx_), int(fy_)], [sl[1].start, sl[0].start, sl[1].stop - 1, sl[0].stop - 1])
        if best:
            fields[name] = {'at': best[1], 'box': [int(v) for v in best[2]]}

    write_js(tiles, P, blocks, home, lamps, farms, urban, ipes, av_box, fields, av_rows)
    preview(tiles, P)


def write_js(tiles, P, blocks, home, lamps, farms, urban, ipes, av_box, fields, av_rows):
    flat = tiles.ravel()
    rle = bytearray()
    i = 0
    while i < len(flat):
        j = i
        while j < len(flat) and flat[j] == flat[i] and j - i < 255:
            j += 1
        rle += bytes((j - i, int(flat[i])))
        i = j
    b64 = base64.b64encode(bytes(rle)).decode()
    ys, xs = np.where(urban)
    poi = {k: [int(c) for c in v] for k, v in P.items() if k != 'praca_box'}
    with open(OUT, 'w', encoding='utf8') as f:
        f.write("'use strict';\n")
        f.write('// GERADO por tools/build_world_map.py a partir da geografia real de Assaí (não edite à mão).\n')
        f.write('// Ruas, praças, lagos e córregos: © colaboradores do OpenStreetMap (ODbL). Cobertura do solo: satélite.\n')
        f.write(f'// 1 tile = {M:g} m; mapa girado {ROT:g}° para a grade de ruas ficar reta.\n')
        f.write(f'const WORLD_MW = {MW}, WORLD_MH = {MH};\n')
        f.write(f'const WORLD_SCALE_M = {M:g};\n')
        f.write(f'const WORLD_POI = {json.dumps(poi)};\n')
        f.write(f'const WORLD_CITY = {json.dumps([int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())])};\n')
        f.write(f'const WORLD_HOME_BLOCK = {json.dumps(home)};\n')
        f.write(f'const WORLD_BLOCKS = {json.dumps(blocks)};\n')
        f.write(f'const WORLD_LAMPS = {json.dumps(lamps)};\n')
        f.write(f'const WORLD_FARMS = {json.dumps(farms)};\n')
        f.write(f'const WORLD_IPES = {json.dumps(ipes)}; // ipês brancos da Rua Manoel Ribas\n')
        f.write(f'const WORLD_AV_ROWS = {json.dumps(av_rows)}; // [y, x0, x1] do asfalto da Av. Rio de Janeiro\n')
        f.write(f'const WORLD_AVENIDA = {json.dumps(av_box)};\n')
        f.write(f'const WORLD_FIELDS = {json.dumps(fields)};\n')
        f.write(f"const WORLD_MAP_RLE = '{b64}';\n")
    print(f'{OUT}: {MW}x{MH}, {len(blocks)} quarteirões, {len(lamps)} postes, {len(farms)} sítios, {len(b64) // 1024} KB')


def preview(tiles, P):
    cols = {0: '#5aab4c', 1: '#6dbb55', 2: '#62b552', 3: '#8a5a34', 4: '#a8a29e', 5: '#565e6b', 6: '#f1f5f9', 7: '#f1f5f9',
            8: '#c9c3b8', 9: '#e2cfa5', 10: '#9c4a2c', 11: '#cbb994', 12: '#e3cf98', 13: '#3b82c4', 14: '#4b8a9a',
            15: '#4a9a3a', 16: '#e8e4dc', 17: '#3a6b2e', 18: '#8f3a1f', 19: '#1f4d2b', 20: '#4f8f3f', 21: '#2f6fb3',
            22: '#43a048', 23: '#6a8f3a', 24: '#c9b07a'}
    pal = np.zeros((256, 3), np.uint8)
    for k, v in cols.items():
        pal[k] = [int(v[i:i + 2], 16) for i in (1, 3, 5)]
    im = Image.fromarray(pal[tiles]).resize((MW * 2, MH * 2), Image.NEAREST)
    from PIL import ImageDraw
    d = ImageDraw.Draw(im)
    for k, v in P.items():
        if len(v) != 2:
            continue
        x, y = v
        d.rectangle([x * 2 - 3, y * 2 - 3, x * 2 + 3, y * 2 + 3], outline='#ff00ff')
        d.text((x * 2 + 5, y * 2 - 6), k, fill='#ffffff')
    out = os.environ.get('MAP_PREVIEW')
    if out:
        im.save(out)


def main():
    if '--satellite' in sys.argv:
        i = sys.argv.index('--satellite')
        oi = sys.argv.index('--sat-origin')
        zi = sys.argv.index('--sat-zoom')
        classify_satellite(sys.argv[i + 1], int(sys.argv[oi + 1]), int(sys.argv[oi + 2]), int(sys.argv[zi + 1]))
    lc = (np.asarray(Image.open(LANDCOVER)) // 40).astype(np.uint8)
    assert lc.shape == (MH, MW), (lc.shape, (MH, MW))
    build(lc)


if __name__ == '__main__':
    main()
