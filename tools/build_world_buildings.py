"""Camada 2 do mapa: casas REPRESENTATIVAS dos quarteirões (js/world-buildings.js).

Fonte: assets/src/buildings.json (7.652 pegadas reais do shapefile, em METROS no sistema girado do jogo) convertidas para tiles com a
MESMA projeção do mapa (AX_U / AX_V = WORLD_SCALE_AXES). Uma casa real (12 m) viraria 1 tile a 10 m/tile, então o jogo mostra casas
representativas: pegadas vizinhas fundidas em frentes de ~3 x 3 tiles, SEMPRE com a frente voltada para a rua, e a densidade de cada
quarteirão é proporcional à real (mesma razão RHO em todo o mapa; ver relatório).

Formato de saída (const WORLD_BUILDINGS): [tx, ty_base, w, d, tipo, seed, frente]
  tx        coluna ESQUERDA da pegada;  ty_base  linha SUL da pegada (a pegada ocupa x = tx..tx+w-1, y = ty_base-d+1..ty_base)
  w, d      largura (leste-oeste) e profundidade (norte-sul) em tiles (w 2..5, d 2..4)
  tipo      0 residência | 1 comércio (colado à Av. Rio de Janeiro e à praça) | 2 galpão | 3 decoração/edícula (sem porta)
  seed      inteiro determinístico (< 2^31):  modelo = seed & 15 (0..11)   paleta = (seed >> 4) & 3 (0..2)   resto = bits livres
            vizinhos (folga <= 2 tiles) nunca têm o mesmo modelo; vizinhos de folga 1 tentam paletas diferentes
  frente    0 = S, 1 = N, 2 = E, 3 = W: lado da porta, voltado para a rua mais próxima
  porta     tile da porta = o tile logo À FRENTE do centro da frente (sempre CALÇADA livre):
              S: (tx + (w>>1), ty_base + 1)   N: (tx + (w>>1), ty_base - d)
              E: (tx + w, ty_base - d + 1 + (d>>1))   W: (tx - 1, ty_base - d + 1 + (d>>1))
            (tipo 3 não tem porta)
Regras: nunca sobre rua, calçada, água, córrego, lote de marco (+1 de folga), praça, parque, campo, cemitério ou escarpa; 1 tile de folga
entre vizinhas (inclusive nos fundos); toda frente (largura inteira) dá em calçada; 0 bolsões (todo vazio entre casas liga a uma rua).
"""
import json
import os
import sys

import numpy as np
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_world_map as B  # noqa: E402

T = B.T
MW, MH = B.MW, B.MH
OUT = os.path.join(B.ROOT, 'js', 'world-buildings.js')
FRONT_VEC = {0: (0, 1), 1: (0, -1), 2: (1, 0), 3: (-1, 0)}
W_CHOICE = ([2, 3, 4, 5], [0.12, 0.45, 0.30, 0.13])
D_CHOICE = ([2, 3, 4], [0.20, 0.55, 0.25])
RHO_PCT = 50                  # percentil do número real por quarteirão que enche a capacidade típica (calibra RHO)
COMMERCE_PRACA_R = 5          # raio (tiles) em volta da praça onde a frente vira comércio
SEED_BASE = 1932


# ------------------------------------------------------------------------------------------------ helpers
def door_tile(b):
    tx, ty, w, d, _tp, _sd, fr = b
    if fr == 0:
        return tx + (w >> 1), ty + 1
    if fr == 1:
        return tx + (w >> 1), ty - d
    if fr == 2:
        return tx + w, ty - d + 1 + (d >> 1)
    return tx - 1, ty - d + 1 + (d >> 1)


def door_fronts(buildings):
    return [door_tile(b) for b in buildings if b[4] != 3]


def real_buildings():
    a = np.array(json.load(open(B.BUILDINGS))['b'], float)      # u, v, w, h, ang, area
    x = B.AX_U.fwd_arr(a[:, 0])
    y = B.AX_V.fwd_arr(a[:, 1])
    return a, x, y


def _hash(*v):
    h = 2166136261
    for n in v:
        h = ((h ^ (int(n) & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
        h ^= h >> 13
    return h


class Rng:
    """Gerador determinístico simples (LCG) por quarteirão: o resultado não depende da ordem dos quarteirões."""

    def __init__(self, *seed):
        self.s = _hash(SEED_BASE, *seed) or 1

    def next(self):
        self.s = (self.s * 1664525 + 1013904223) & 0xFFFFFFFF
        return self.s / 4294967296.0

    def pick(self, vals, weights):
        r, acc = self.next() * sum(weights), 0.0
        for v, w in zip(vals, weights):
            acc += w
            if r <= acc:
                return v
        return vals[-1]


# ------------------------------------------------------------------------------------------------ candidatos
def build_masks(tiles, aux, slots, escarps):
    urban, special = aux['urban'], aux['special']
    street = tiles == T['SIDEWALK']
    ok = np.isin(tiles, [T['GRASS'], T['MEADOW']]) & ~special & ~aux['median'] & ~aux['park']
    ok &= ndi.binary_dilation(urban, iterations=2)
    # praça, lotes dos marcos (+1 de folga), escarpas manuais
    lots = np.zeros((MH, MW), bool)
    for v in slots.values():
        x0, y0, x1, y1 = v['lot']
        lots[y0 - 1:y1 + 2, x0 - 1:x1 + 2] = True
    esc = np.zeros((MH, MW), bool)
    for (x0, y0, x1, y1, _k) in escarps:
        esc[y0 - 1:y1 + 2, x0 - 1:x1 + 2] = True
    xa, ya, xb, yb = aux['praca_rect']
    praca = np.zeros((MH, MW), bool)
    praca[ya - 1:yb + 2, xa - 2:xb + 2] = True
    ok &= ~lots & ~esc & ~praca
    # só bordas "limpas": nada colado em água/córrego/mata (1 tile) para a casa nunca encostar em terreno sólido
    solid = np.isin(tiles, [T['WATER'], T['RIVER'], T['FOREST'], T['CLIFF']])
    ok &= ~ndi.binary_dilation(solid, iterations=1)
    avenue = (aux['asph'] & aux['urban'] & ndi.binary_dilation(aux['median'], iterations=3)) | aux['median']
    return ok, street, avenue, dict(lots=lots, esc=esc, praca=praca, special=special)


def runs_for_face(ok, street, F):
    """Trechos de fachada: tiles ok cuja vizinha na direção F é calçada. Devolve [(fixo, a, b)] (fixo = linha para N/S, coluna para E/W)."""
    dx, dy = FRONT_VEC[F]
    sh = np.zeros_like(street)
    ys, xs = np.nonzero(street)
    ny, nx = ys - dy, xs - dx          # o tile ok que tem a calçada na frente
    sel = (ny >= 0) & (ny < MH) & (nx >= 0) & (nx < MW)
    sh[ny[sel], nx[sel]] = True
    cond = ok & sh
    out = []
    if F in (0, 1):
        for y in range(MH):
            xs_ = np.nonzero(cond[y])[0]
            if not len(xs_):
                continue
            start = prev = xs_[0]
            for x in list(xs_[1:]) + [None]:
                if x is None or x != prev + 1:
                    out.append((y, int(start), int(prev)))
                    start = x
                prev = x if x is not None else prev
    else:
        for x in range(MW):
            ys_ = np.nonzero(cond[:, x])[0]
            if not len(ys_):
                continue
            start = prev = ys_[0]
            for y in list(ys_[1:]) + [None]:
                if y is None or y != prev + 1:
                    out.append((x, int(start), int(prev)))
                    start = y
                prev = y if y is not None else prev
    return out


def depth_extent(ok, street, F, line, a, b):
    """Para cada posição do trecho, quantos tiles ok seguidos há do tile da frente para dentro do quarteirão; e se a outra ponta é rua."""
    ext = []
    far_street = []
    for p in range(a, b + 1):
        x, y = (p, line) if F in (0, 1) else (line, p)
        dx, dy = -FRONT_VEC[F][0], -FRONT_VEC[F][1]      # para dentro (costas da casa)
        n = 0
        while 0 <= x < MW and 0 <= y < MH and ok[y, x]:
            n += 1
            x += dx
            y += dy
        ext.append(n)
        far_street.append(bool(0 <= x < MW and 0 <= y < MH and street[y, x]))
    return ext, far_street


def rect_of(F, line, p0, w, d):
    """(x0, y0, x1, y1) da pegada para uma casa de frente F cujo trecho de fachada está em `line` e começa em p0 com largura de fachada w e fundo d.
    Para E/W a 'largura' da fachada vai no eixo y (o tipo guarda w = leste-oeste, d = norte-sul, convertido depois)."""
    if F == 0:     # S: linha line é a base
        return p0, line - d + 1, p0 + w - 1, line
    if F == 1:     # N: linha line é o topo
        return p0, line, p0 + w - 1, line + d - 1
    if F == 2:     # E: coluna line é a direita
        return line - d + 1, p0, line, p0 + w - 1
    return line, p0, line + d - 1, p0 + w - 1    # W: coluna line é a esquerda


def gen_candidates(ok, street, labels, avenue_near, praca_near, rng_seed_of):
    """Gera os lotes candidatos de cada quarteirão por empacotamento ao longo das fachadas. Devolve {rótulo: [cand,...]}."""
    occ = np.zeros((MH, MW), bool)           # ocupado + folga de 1 tile
    cands = {}
    faces = {F: runs_for_face(ok, street, F) for F in (0, 1, 2, 3)}
    # agrupa os trechos por quarteirão
    per_block = {}
    for F, lst in faces.items():
        for (line, a, b) in lst:
            x, y = (a, line) if F in (0, 1) else (line, a)
            per_block.setdefault(int(labels[y, x]), []).append((F, line, a, b))
    for lab in sorted(per_block):
        rng = Rng(lab, 7)
        # eixo principal do quarteirão sorteado: N/S primeiro ou E/W primeiro (varia a cara da cidade)
        order = (0, 1, 2, 3) if rng.next() < 0.5 else (2, 3, 0, 1)
        if rng.next() < 0.5:
            order = (order[1], order[0], order[3], order[2])
        runs = sorted(per_block[lab], key=lambda r: (order.index(r[0]), r[1], r[2]))
        out = []
        for (F, line, a, b) in runs:
            ext, far = depth_extent(ok, street, F, line, a, b)
            p = a
            while p <= b - 1:
                w = rng.pick(*W_CHOICE)
                rem = b - p + 1
                if w > rem:
                    w = rem
                if rem - w - 1 == 1 and w < 5:            # sobra 1 tile no fim: engole
                    w += 1
                elif 0 < rem - w - 1 < 2:
                    w = rem
                if w < 2:
                    break
                # fundo: limitado pela profundidade do quarteirão (casas de lados opostos não se tocam) e ocupação
                i0 = p - a
                dmax = min(ext[i0:i0 + w])
                dcap = min(4, (dmax - 1) // 2 if far[i0] else dmax)
                dcap = max(dcap, min(dmax, 2))
                d = min(rng.pick(*D_CHOICE), dcap)
                placed = False
                while d >= 2:
                    x0, y0, x1, y1 = rect_of(F, line, p, w, d)
                    if x0 >= 0 and y0 >= 0 and x1 < MW and y1 < MH and ok[y0:y1 + 1, x0:x1 + 1].all() and not occ[y0:y1 + 1, x0:x1 + 1].any():
                        placed = True
                        break
                    d -= 1
                if placed:
                    occ[max(0, y0 - 1):y1 + 2, max(0, x0 - 1):x1 + 2] = True
                    # largura/profundidade em tiles (w = leste-oeste, d = norte-sul)
                    ww, dd = (w, d) if F in (0, 1) else (d, w)
                    cx, cy = (x0 + x1 + 1) / 2.0, (y0 + y1 + 1) / 2.0
                    fy = y1 + 1 if F == 0 else (y0 - 1 if F == 1 else None)
                    out.append(dict(x0=x0, y0=y0, x1=x1, y1=y1, w=ww, d=dd, F=F, cx=cx, cy=cy, lab=lab, support=0, area=0.0,
                                    big=0.0, small=0, commerce=False))
                    p += w + 1
                else:
                    p += 1
        cands[lab] = out
    return cands, occ


def flag_commerce(c, street, avenue_near, praca_near):
    F = c['F']
    dx, dy = FRONT_VEC[F]
    # tile da frente (centro)
    if F == 0:
        fx, fy = (c['x0'] + c['x1']) // 2, c['y1'] + 1
    elif F == 1:
        fx, fy = (c['x0'] + c['x1']) // 2, c['y0'] - 1
    elif F == 2:
        fx, fy = c['x1'] + 1, (c['y0'] + c['y1']) // 2
    else:
        fx, fy = c['x0'] - 1, (c['y0'] + c['y1']) // 2
    return bool(avenue_near[fy, fx] or praca_near[fy, fx])


# ------------------------------------------------------------------------------------------------ principal
def place_buildings(tiles, aux, slots, P, escarps):
    ok, street, avenue, masks = build_masks(tiles, aux, slots, escarps)
    labels, nlab = ndi.label(ok)
    # a avenida: a calçada da frente a <= 1 tile da pista; a praça: a frente a <= COMMERCE_PRACA_R do retângulo da praça
    avenue_near = ndi.binary_dilation(avenue, iterations=2) & street
    xa, ya, xb, yb = aux['praca_rect']
    pm = np.zeros((MH, MW), bool)
    pm[ya:yb + 1, xa:xb + 1] = True
    praca_near = ndi.binary_dilation(pm, iterations=COMMERCE_PRACA_R) & street
    cands, occ = gen_candidates(ok, street, labels, avenue_near, praca_near, None)

    # ---- pegadas reais -> quarteirão (por proximidade). Relatório de descartes.
    a, rx, ry = real_buildings()
    n_total = len(a)
    rep = {'real_total': n_total, 'real_fora_mapa': 0, 'real_fora_urbano': 0, 'real_sem_quarteirao': 0, 'real_usadas': 0,
           'real_em_marco_praca_parque': 0}
    inb = (rx >= 0) & (rx < MW) & (ry >= 0) & (ry < MH)
    rep['real_fora_mapa'] = int((~inb).sum())
    dist, (iy, ix) = ndi.distance_transform_edt(~ok, return_indices=True)
    urban = aux['urban']
    special = masks['special'] | masks['lots'] | masks['praca']
    cand_by_lab = cands
    # estrutura de busca: candidatos por quarteirão
    for i in range(n_total):
        if not inb[i]:
            continue
        x, y = int(rx[i]), int(ry[i])
        if not urban[y, x] and not ndi.binary_dilation(urban[max(0, y - 3):y + 4, max(0, x - 3):x + 4]).any():
            rep['real_fora_urbano'] += 1
            continue
        if special[y, x]:
            rep['real_em_marco_praca_parque'] += 1
            continue
        if dist[y, x] > 4.5:
            rep['real_sem_quarteirao'] += 1
            continue
        lab = int(labels[iy[y, x], ix[y, x]])
        cl = cand_by_lab.get(lab)
        rep['real_usadas'] += 1
        if not cl:
            cand_by_lab.setdefault(lab, [])
            continue
        best, bd = None, 1e9
        for c in cl:
            dd = (c['cx'] - rx[i]) ** 2 + (c['cy'] - ry[i]) ** 2
            if dd < bd:
                best, bd = c, dd
        best['support'] += 1
        best['area'] += a[i, 5]
        best['big'] = max(best['big'], a[i, 5])
        if a[i, 5] < 40:
            best['small'] += 1
    # contagem real por quarteirão (inclui os que ficaram sem candidato)
    real_b = {}
    for lab, cl in cands.items():
        real_b[lab] = sum(c['support'] for c in cl)
    # ---- razão RHO global: o quarteirão denso típico (percentil 85 de real) enche a capacidade típica
    caps = np.array([len(cl) for cl in cands.values() if len(cl) >= 3], float)
    reals = np.array([real_b[l] for l, cl in cands.items() if len(cl) >= 3], float)
    rho = float(np.median(caps) / max(1.0, np.percentile(reals, RHO_PCT)))
    rep['rho'] = round(rho, 4)
    rep['cap_mediana'] = float(np.median(caps))
    rep['real_pct_ref'] = float(np.percentile(reals, RHO_PCT))

    chosen = []
    drop_vazio = 0
    for lab, cl in sorted(cands.items()):
        if not cl:
            continue
        for c in cl:
            c['commerce'] = flag_commerce(c, street, avenue_near, praca_near)
        nb = int(round(rho * real_b[lab]))
        if real_b[lab] >= 3:
            nb = max(nb, 1)
        nb = min(nb, len(cl))
        ranked = sorted(cl, key=lambda c: (-c['support'], -c['area'], c['y0'], c['x0']))
        pick = set(id(c) for c in ranked[:nb])
        for c in cl:
            if c['commerce'] and c['support'] >= 1:      # fachada comercial é contínua: preenche todo trecho com construção real
                pick.add(id(c))
        for c in cl:
            if id(c) in pick:
                chosen.append(c)
            else:
                drop_vazio += 1
    rep['cand_total'] = sum(len(cl) for cl in cands.values())
    rep['cand_descartados_densidade'] = drop_vazio

    # ---- tipo
    out = []
    for c in sorted(chosen, key=lambda c: (c['y1'], c['x0'])):
        if c['commerce']:
            tp = 1
        elif c['big'] >= 400 and c['w'] * c['d'] >= 12:
            tp = 2
        else:
            tp = 0
        out.append(dict(c, tipo=tp))
    # ---- edículas (tipo 3): atrás das casas, proporcional às construções reais < 40 m2 do quarteirão
    occ2 = np.zeros((MH, MW), bool)
    for c in out:
        occ2[max(0, c['y0'] - 1):c['y1'] + 2, max(0, c['x0'] - 1):c['x1'] + 2] = True
    n_ed = 0
    by_lab = {}
    for c in out:
        by_lab.setdefault(c['lab'], []).append(c)
    for lab, lst in sorted(by_lab.items()):
        small = sum(c['small'] for c in cands[lab])
        want = int(round(rho * small))
        rng = Rng(lab, 3)
        for c in lst:
            if want <= 0:
                break
            if c['tipo'] != 0 or rng.next() > 0.7:
                continue
            F = c['F']
            bx, by = -FRONT_VEC[F][0], -FRONT_VEC[F][1]      # para os fundos
            # edícula 2x2 atrás da casa, com 1 tile de folga
            if F == 0:
                ex0, ey0 = c['x0'] + (c['w'] - 2) // 2, c['y0'] - 1 - 2
            elif F == 1:
                ex0, ey0 = c['x0'] + (c['w'] - 2) // 2, c['y1'] + 2
            elif F == 2:
                ex0, ey0 = c['x0'] - 1 - 2, c['y0'] + (c['d'] - 2) // 2
            else:
                ex0, ey0 = c['x1'] + 2, c['y0'] + (c['d'] - 2) // 2
            ex1, ey1 = ex0 + 1, ey0 + 1
            if ex0 < 1 or ey0 < 1 or ex1 >= MW - 1 or ey1 >= MH - 1:
                continue
            if not ok[ey0:ey1 + 1, ex0:ex1 + 1].all() or occ2[ey0:ey1 + 1, ex0:ex1 + 1].any():
                continue
            occ2[ey0 - 1:ey1 + 2, ex0 - 1:ex1 + 2] = True
            out.append(dict(x0=ex0, y0=ey0, x1=ex1, y1=ey1, w=2, d=2, F=F, lab=lab, tipo=3, support=0, area=0, big=0, small=0, commerce=False, cx=ex0 + 1, cy=ey0 + 1))
            want -= 1
            n_ed += 1
    rep['edículas'] = n_ed

    # ---- 0 bolsões: todo tile livre (nem pegada, nem rua sólida) ligado à calçada. Remove casas que fecham vazios.
    out = repair_pockets(out, tiles, ok, street)
    # ---- seeds (modelo/paleta sem repetição entre vizinhos)
    seeds = assign_seeds(out)
    res = []
    for c, sd in zip(out, seeds):
        res.append([c['x0'], c['y1'], c['w'], c['d'], c['tipo'], sd, c['F']])
    res.sort(key=lambda b: (b[1], b[0]))
    rep['por_tipo'] = {int(t): sum(1 for b in res if b[4] == t) for t in range(4)}
    rep['por_frente'] = {int(f): sum(1 for b in res if b[6] == f) for f in range(4)}
    rep['total'] = len(res)
    return res, rep


def repair_pockets(out, tiles, ok, street):
    solid_t = np.isin(tiles, [T['WATER'], T['RIVER'], T['FOREST'], T['CLIFF']])
    for _ in range(8):
        occ = np.zeros((MH, MW), bool)
        for c in out:
            occ[c['y0']:c['y1'] + 1, c['x0']:c['x1'] + 1] = True
        free = ~solid_t & ~occ
        lab, n = ndi.label(free)
        # componentes ligadas a rua (asfalto) são as boas
        road = np.isin(tiles, [T['ROAD'], T['CROSS_H'], T['CROSS_V']])
        good = set(np.unique(lab[road & free]).tolist())
        bad = [i for i in range(1, n + 1) if i not in good]
        if not bad:
            break
        sizes = ndi.sum(free, lab, bad)
        bad = [i for i, s in zip(bad, sizes) if s >= 1]
        # remove as casas (começando pelas edículas) que encostam nos bolsões pequenos da cidade
        rm = set()
        for i in bad:
            ys, xs = np.nonzero(lab == i)
            if len(xs) > 400:
                continue
            for k, c in enumerate(out):
                if c['x0'] - 1 <= xs.max() and c['x1'] + 1 >= xs.min() and c['y0'] - 1 <= ys.max() and c['y1'] + 1 >= ys.min():
                    near = ((xs >= c['x0'] - 1) & (xs <= c['x1'] + 1) & (ys >= c['y0'] - 1) & (ys <= c['y1'] + 1)).any()
                    if near:
                        rm.add(k)
            # prioridade: edículas primeiro
            ed = [k for k in rm if out[k]['tipo'] == 3]
            if ed:
                rm = set(ed)
        if not rm:
            break
        out = [c for k, c in enumerate(out) if k not in rm]
    return out


def assign_seeds(out):
    n = len(out)
    base = [_hash(c['x0'], c['y1'], c['tipo'], c['F']) for c in out]
    # vizinhança: folga (distância entre retângulos) <= 2 tiles
    cell = {}
    for i, c in enumerate(out):
        for gy in range(c['y0'] // 8, c['y1'] // 8 + 1):
            for gx in range(c['x0'] // 8, c['x1'] // 8 + 1):
                cell.setdefault((gx, gy), []).append(i)
    nb = [set() for _ in range(n)]
    for lst in cell.values():
        for i in lst:
            for j in lst:
                if j >= i:
                    continue
                a, b = out[i], out[j]
                gx = max(a['x0'] - b['x1'], b['x0'] - a['x1']) - 1
                gy = max(a['y0'] - b['y1'], b['y0'] - a['y1']) - 1
                if max(gx, gy) <= 2:
                    nb[i].add(j)
                    nb[j].add(i)
    model = [0] * n
    pal = [0] * n
    order = sorted(range(n), key=lambda i: (out[i]['y1'], out[i]['x0']))
    done = set()
    for i in order:
        used = {model[j] for j in nb[i] if j in done}
        cand = [m for m in range(12) if m not in used]
        m0 = base[i] % 12
        model[i] = min(cand, key=lambda m: (m - m0) % 12) if cand else m0
        near1 = [j for j in nb[i] if j in done and max(max(out[i]['x0'] - out[j]['x1'], out[j]['x0'] - out[i]['x1']) - 1,
                                                     max(out[i]['y0'] - out[j]['y1'], out[j]['y0'] - out[i]['y1']) - 1) <= 1]
        usedp = {pal[j] for j in near1}
        p0 = (base[i] >> 8) % 3
        candp = [p for p in range(3) if p not in usedp]
        pal[i] = min(candp, key=lambda p: (p - p0) % 3) if candp else p0
        done.add(i)
    seeds = []
    for i in range(n):
        free = (base[i] >> 12) & 0x1FFFFF            # 21 bits livres
        seeds.append((free << 6) | (pal[i] << 4) | model[i])
    return seeds


def write_js(buildings, rep):
    rows = []
    for k in range(0, len(buildings), 6):
        rows.append(','.join('[%d,%d,%d,%d,%d,%d,%d]' % tuple(b) for b in buildings[k:k + 6]))
    with open(OUT, 'w', encoding='utf8') as f:
        f.write("'use strict';\n")
        f.write('// GERADO por tools/build_world_buildings.py (chamado por tools/build_world_map.py) a partir de assets/src/buildings.json (não edite à mão).\n')
        f.write('// Casas REPRESENTATIVAS dos quarteirões (pegadas reais vizinhas fundidas em frentes de ~3x3 tiles, sempre de frente para a calçada).\n')
        f.write('// [tx, ty_base, w, d, tipo, seed, frente]   tx = coluna ESQUERDA; ty_base = linha SUL da pegada; w, d em tiles (w 2..5, d 2..4)\n')
        f.write('// tipo: 0 residência | 1 comércio (Av. Rio de Janeiro e praça) | 2 galpão | 3 edícula/decoração (< 40 m2, sem porta)\n')
        f.write('// seed: modelo = seed & 15 (0..11), paleta = (seed >> 4) & 3 (0..2); vizinhos (folga <= 2) nunca repetem o modelo\n')
        f.write('// frente: 0 = S, 1 = N, 2 = E, 3 = W. Porta = tile à frente do centro da frente (calçada livre):\n')
        f.write('//   S (tx + (w>>1), ty_base + 1) | N (tx + (w>>1), ty_base - d) | E (tx + w, ty_base - d + 1 + (d>>1)) | W (tx - 1, ty_base - d + 1 + (d>>1))\n')
        f.write('// Contagem: %s\n' % json.dumps({k: rep[k] for k in ('total', 'por_tipo', 'por_frente')}))
        f.write('const WORLD_BUILDINGS = [\n' + ',\n'.join(rows) + '\n];\n')
    print('%s: %d construções %s' % (OUT, len(buildings), rep['por_tipo']))
