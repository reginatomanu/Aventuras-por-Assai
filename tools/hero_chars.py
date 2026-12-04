"""Sakura e José: bonecos articulados para tools/hero_render.py.

Unidades em px finais (o personagem tem ~115 px de altura). Eixos: +y cima, +z frente do personagem,
+x o lado ESQUERDO do personagem (fica à direita de quem olha quando ele está de frente).
Origem do esqueleto: o quadril.
"""
import math
import numpy as np
from hero_render import (T, I3, ell, limb_seg, solid, mat, rx, ry, rz, swing, Prim)

# ------------------------------------------------------------------ materiais
M = {}
def _m(*a, **k):
    M[a[0]] = mat(*a, **k)

# José
_m('j_skin', '#dc9058', ['#7a3a22', '#b3623a', '#dc9058', '#f4b476'])
_m('j_hair', '#3b2016', ['#150a08', '#25130d', '#3b2016', '#5b3322'])
_m('j_beret', '#a63c22', ['#4a160e', '#7c2a18', '#a63c22', '#c85a34'])
_m('j_beret2', '#7c2a18', ['#3a110a', '#5d1f12', '#7c2a18', '#a63c22'])
_m('j_sun', '#ffd02a', ['#c9891a', '#eeaa22', '#ffd02a', '#fff08a'])
_m('j_shirt', '#eadcc0', ['#8e7c78', '#bfab9a', '#eadcc0', '#fff6dc'])
_m('j_scarf', '#c8262c', ['#580c18', '#8a1422', '#c8262c', '#ee4a42'])
_m('j_strap', '#704629', ['#2c190e', '#4a2c19', '#704629', '#92603a'])
_m('j_belt', '#4d2c1a', ['#1c0f09', '#33190f', '#4d2c1a', '#6a4028'])
_m('j_buckle', '#f0b82a', ['#8a5a12', '#c98a1c', '#f0b82a', '#fff08a'])
_m('j_pants', '#704629', ['#2c190e', '#4a2c19', '#704629', '#92603a'])
_m('j_boot', '#5a331f', ['#22110a', '#3b2014', '#5a331f', '#7e4d2f'])
_m('j_sole', '#2a160d', ['#120905', '#1c0e08', '#2a160d', '#3e2415'])
# Sakura
_m('s_skin', '#f7d0b4', ['#a8688a', '#dc9c88', '#f7d0b4', '#ffeadc'])
_m('s_hair', '#241a1e', ['#08060a', '#140e12', '#241a1e', '#4a3440'])
_m('s_hair_hi', '#4d3642', ['#241a1e', '#38272f', '#4d3642', '#7a5868'])
_m('s_kimono', '#f4f1f4', ['#8f90b4', '#bcbcd6', '#f4f1f4', '#ffffff'])
_m('s_obi', '#d4262e', ['#560c18', '#8c1522', '#d4262e', '#f04c4a'])
_m('s_obi2', '#f4c22a', ['#a86e14', '#d49a1e', '#f4c22a', '#fff08a'])
_m('s_collar', '#e8c8d4', ['#8c6c92', '#b894ac', '#e8c8d4', '#fff0f4'])
_m('s_tabi', '#f2eef2', ['#8688ac', '#b4b4d0', '#f2eef2', '#ffffff'])
_m('s_zori', '#6e5e58', ['#241a1c', '#44343a', '#6e5e58', '#94827a'])
_m('s_strap', '#d4262e', ['#560c18', '#8c1522', '#d4262e', '#f04c4a'])
_m('petal', '#f6a8c8', ['#a85a86', '#d880a8', '#f6a8c8', '#ffe0ec'])
_m('petal_c', '#ffd44a', ['#c88a1a', '#eeb02a', '#ffd44a', '#fff08a'])
# rosto
_m('eye_w', '#ffffff', flat=True)
_m('eye_dark', '#1c0e12', flat=True)
_m('iris_s', '#d02a34', flat=True)
_m('iris_s2', '#8c1428', flat=True)
_m('iris_j', '#3a2218', flat=True)
_m('iris_j2', '#6a4630', flat=True)
_m('mouth', '#7a1e22', flat=True)
_m('tongue', '#e0606a', flat=True)
_m('teeth', '#fff6ec', flat=True)
_m('blush', '#f08a92', ['#c06a82', '#e48896', '#f4a0a0', '#ffc0b8'])
_m('blush_j', '#cc7048', ['#7a3a22', '#a8583a', '#cc7048', '#e49058'])


# ------------------------------------------------------------------ utilidades de textura
def inside(x, y, cx, cy, rxx, ryy):
    return ((x - cx) / rxx) ** 2 + ((y - cy) / ryy) ** 2 < 1.0


def layered(base, *layers):
    """base: id de material. layers: (func(q)->bool, id | func(q)->ids). Aplica na ordem."""
    def tex(q):
        out = np.full(len(q), base, int)
        for cond, m in layers:
            sel = cond(q)
            if sel.any():
                out[sel] = m(q)[sel] if callable(m) else m
        return out
    return tex


def face_layers(kind, expr):
    """Camadas de rosto (olhos, boca, bochechas) em coordenadas unitárias da cabeça."""
    L = []
    big = kind == 's'
    iris = M['iris_s'] if big else M['iris_j']
    iris2 = M['iris_s2'] if big else M['iris_j2']
    ex, ey = (0.37, -0.08) if big else (0.38, -0.05)
    rxE, ryE = (0.165, 0.255) if big else (0.155, 0.225)
    dark = M['eye_dark']
    for sg in (-1, 1):
        cx = sg * ex
        if expr in ('happy',):
            def arc(q, cx=cx):
                x, y, z = q[:, 0], q[:, 1], q[:, 2]
                return (z > 0.1) & (np.abs(y - (ey + 0.07 - 1.7 * (x - cx) ** 2)) < 0.032) & (np.abs(x - cx) < 0.15)
            L.append((arc, dark))
        elif expr == 'blink':
            def line(q, cx=cx):
                x, y, z = q[:, 0], q[:, 1], q[:, 2]
                return (z > 0.1) & (np.abs(y - (ey - 0.03 + 1.2 * (x - cx) ** 2)) < 0.03) & (np.abs(x - cx) < 0.14)
            L.append((line, dark))
        elif expr == 'hurt':
            def xx(q, cx=cx):
                x, y, z = q[:, 0], q[:, 1], q[:, 2]
                dx, dy = np.abs(x - cx), np.abs(y - ey)
                return (z > 0.1) & (dx < 0.13) & (dy < 0.13) & (np.abs(dx - dy) < 0.035)
            L.append((xx, dark))
        else:
            ry_ = ryE * (1.0 if expr != 'open' else 1.06)
            L.append((lambda q, cx=cx, ry_=ry_: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], cx, ey, rxE, ry_), iris))
            # íris mais clara embaixo
            L.append((lambda q, cx=cx, ry_=ry_: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], cx, ey, rxE, ry_) & (q[:, 1] < ey - ry_ * 0.15), iris2))
            # pálpebra/cílio em cima
            L.append((lambda q, cx=cx, ry_=ry_: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], cx, ey, rxE * 1.08, ry_ * 1.06) & (q[:, 1] > ey + ry_ * 0.42), dark))
            # pupila
            L.append((lambda q, cx=cx, ry_=ry_: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], cx, ey - ry_ * 0.05, rxE * 0.5, ry_ * 0.52), dark))
            # brilhos
            L.append((lambda q, cx=cx, ry_=ry_: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], cx - 0.04, ey + ry_ * 0.34, 0.05, 0.05), M['eye_w']))
            L.append((lambda q, cx=cx, ry_=ry_: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], cx + 0.04, ey - ry_ * 0.45, 0.028, 0.028), M['eye_w']))
        if not big:   # sobrancelha do José
            L.append((lambda q, cx=cx, sg=sg: (q[:, 2] > 0.1) & (np.abs(q[:, 1] - (ey + 0.32 - 1.3 * (q[:, 0] - cx) ** 2)) < 0.034) & (np.abs(q[:, 0] - cx) < 0.15), M['j_hair']))
        # bochechas
        bm = M['blush'] if big else M['blush_j']
        L.append((lambda q, sg=sg, big=big: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], sg * 0.58, -0.3, 0.14, 0.075 if big else 0.06), bm))
    # boca
    my = -0.47
    if expr in ('open', 'talk', 'hurt'):
        rx_, ry_ = (0.11, 0.1) if expr != 'hurt' else (0.07, 0.085)
        L.append((lambda q: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], 0, my - 0.02, rx_, ry_), M['mouth']))
        L.append((lambda q: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], 0, my - 0.02, rx_, ry_) & (q[:, 1] < my - 0.04), M['tongue']))
        if expr == 'open' and not big:
            L.append((lambda q: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], 0, my - 0.02, rx_, ry_) & (q[:, 1] > my + 0.03), M['teeth']))
    elif expr == 'happy':
        L.append((lambda q: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], 0, my - 0.01, 0.15, 0.115) & (q[:, 1] < my + 0.02) , M['mouth']))
        L.append((lambda q: (q[:, 2] > 0.1) & inside(q[:, 0], q[:, 1], 0, my - 0.01, 0.15, 0.115) & (q[:, 1] < my - 0.045), M['tongue']))
    else:
        sm = 1.4 if expr == 'smile' else 0.7
        L.append((lambda q: (q[:, 2] > 0.1) & (np.abs(q[:, 1] - (my + sm * q[:, 0] ** 2)) < 0.026) & (np.abs(q[:, 0]) < (0.15 if expr == 'smile' else 0.08)), M['mouth']))
    return L


# ------------------------------------------------------------------ cabeça
def head_tex(kind, expr):
    skin = M['s_skin'] if kind == 's' else M['j_skin']
    return layered(skin, *face_layers(kind, expr))


def hair_cap_cut(kind):
    def cut(q):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]
        if kind == 's':
            fringe = 0.40 - 0.10 * np.cos(x * 6.5) - 0.05 * np.abs(x)
            back = (z < 0.12) & (y > -0.86)
            front = (z >= 0.12) & ((y > fringe) | ((np.abs(x) > 0.70) & (y > -0.78)))
        else:
            fringe = 0.50 - 0.06 * np.cos(x * 7)
            back = (z < 0.0) & (y > -0.55)
            front = (z >= 0.0) & ((y > fringe) | ((np.abs(x) > 0.86) & (y > -0.18)))
        return back | front
    return cut


def hair_tex(kind):
    hair = M['s_hair'] if kind == 's' else M['j_hair']
    if kind != 's':
        return solid(hair)
    hi = M['s_hair_hi']
    def tex(q):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]
        out = np.full(len(q), hair, int)
        band = (y > 0.52) & (y < 0.7) & (np.abs(x) < 0.7) & (z > -0.3)   # brilho do cabelo
        out[band] = hi
        return out
    return tex


def sun_tex(q):
    # emblema do sol na frente-topo da boina (coordenadas unitárias do elipsoide)
    e0 = np.array([-0.04, 0.80, 0.60]); e0 /= np.linalg.norm(e0)
    t1 = np.cross(e0, [0, 1, 0]); t1 /= np.linalg.norm(t1)
    t2 = np.cross(e0, t1)
    u = q @ t1; v = q @ t2; r = np.hypot(u, v); th = np.arctan2(v, u)
    cosang = q @ e0
    out = np.full(len(q), M['j_beret'], int)
    out[q[:, 1] < -0.55] = M['j_beret2']
    sun = cosang > 0
    out[sun & (r < 0.33) & (np.cos(8 * th) > 0.35) & (r > 0.2)] = M['j_sun']
    out[sun & (r < 0.2)] = M['j_sun']
    return out


def flower_tex(q):
    r = np.hypot(q[:, 0], q[:, 1]); th = np.arctan2(q[:, 1], q[:, 0])
    out = np.full(len(q), M['petal'], int)
    out[(r < 0.25)] = M['petal_c']
    out[(r > 0.62 + 0.38 * np.cos(5 * th)) & (r > 0.45)] = -1
    return out


def build_head(kind, TH, P, hair_sw, hair_fw):
    prims = []
    pose_expr = P.get('expr', 'neutral')
    # cabeça
    prims.append(ell(TH, (0, 19, 0.5), (24, 22, 22), head_tex(kind, pose_expr), 'head'))
    # cabelo (capa)
    cap_c = (0, 19.5, -1.2) if kind == 's' else (0, 20.5, -1.5)
    cap_r = (25.6, 24.2, 24.2) if kind == 's' else (24.8, 23.2, 23.4)
    prims.append(ell(TH, cap_c, cap_r, hair_tex(kind), 'hair', cut=hair_cap_cut(kind)))
    if kind == 's':
        # cabelo de trás (bob), balança
        pivot = np.array([0, 24.0, -4.0])
        Tb = TH.at(pivot, rz(hair_sw) @ rx(hair_fw))
        prims.append(ell(Tb, (0, -13.0, -4.0), (27.2, 21.5, 18.5), hair_tex('s'), 'hairback'))
        # franjas laterais (mechas na frente das orelhas) balançam menos
        Ts = TH.at(pivot, rz(hair_sw * 0.5) @ rx(hair_fw * 0.4))
        for sg in (-1, 1):
            prims.append(ell(Ts, (sg * 21.5, -12.0, 1.0), (5.3, 15.5, 9.5), hair_tex('s'), 'hairside', rot=rz(-sg * 5)))
        # flor
        prims.append(ell(TH, (17.5, 28, 11), (6.6, 6.6, 2.6), flower_tex, 'flower', rot=ry(48) @ rz(-14)))
    else:
        # orelhas
        for sg in (-1, 1):
            prims.append(ell(TH, (sg * 23, 17, 0), (3.2, 5.2, 4.2), solid(M['j_skin']), 'ear'))
        # cabelo de trás da nuca
        prims.append(ell(TH, (0, 10, -9), (21, 16, 14), solid(M['j_hair']), 'hairback'))
        # boina
        Tb = TH.at((0, 0, 0), rz(-5) @ rx(7))
        prims.append(ell(Tb, (1.5, 39.5, 1.0), (34.0, 11.5, 30.5), sun_tex, 'beret'))
        prims.append(ell(Tb, (1.5, 50.5, -1.0), (2.6, 2.4, 2.6), solid(M['j_beret2']), 'beret'))
        # cordões e borlas laterais característicos da boina da referência
        for sg in (-1, 1):
            prims.append(ell(Tb, (1.5 + sg * 29.0, 28.0, -1.0), (1.5, 8.0, 1.5), solid(M['j_hair']), 'tassel'))
            prims.append(ell(Tb, (1.5 + sg * 29.0, 19.0, -1.0), (3.0, 4.2, 2.8), solid(M['j_hair']), 'tassel'))
    return prims


# ------------------------------------------------------------------ corpo
def torso_tex(kind):
    if kind == 's':
        def tex(q):
            x, y, z = q[:, 0], q[:, 1], q[:, 2]
            out = np.full(len(q), M['s_kimono'], int)
            obi = (y > -0.52) & (y < 0.02)
            out[obi] = M['s_obi']
            # sol dourado na frente do obi, como no emblema da referência
            ex, ey = x / 0.68, (y + 0.25) / 0.34
            er, et = np.hypot(ex, ey), np.arctan2(ey, ex)
            emb = (z > 0.35) & ((er < 0.30) | ((er < 0.68) & (np.cos(8 * et) > 0.45)))
            out[emb] = M['s_obi2']
            # gola em V (frente)
            v = (z > 0.1) & (y > 0.42) & (np.abs(x) < (y - 0.38) * 1.15)
            out[v & (y > 0.42)] = M['s_collar']
            vline = (z > 0.1) & (y > 0.30) & (np.abs(np.abs(x) - (y - 0.30) * 1.0) < 0.07) & (y < 0.9)
            out[vline & ~v] = M['s_obi']
            return out
        return tex
    def tex(q):
        x, y, z = q[:, 0], q[:, 1], q[:, 2]
        out = np.full(len(q), M['j_shirt'], int)
        out[y < -0.92] = M['j_pants']
        return out
    return tex


def arm_chain(kind, TT, side, a, P):
    """side=+1 esquerda (x>0). a = (swing, abduct, elbow)."""
    prims = []
    sw, ab, el = a
    sh = (side * (17.0 if kind == 'j' else 15.2), 23.0, 0.0)
    if kind == 'j':
        Tu, p1 = limb_seg(TT, sh, swing(sw) @ rz(side * ab), 9.5, (5.4, 7.6, 5.4), solid(M['j_shirt']), 'arm' + str(side))
        Tf, p2 = limb_seg(Tu, (0, -8.6, 0), swing(el), 8.4, (4.6, 6.6, 4.6), solid(M['j_skin']), 'arm' + str(side))
        hand = ell(Tf, (0, -8.4, 0.5), (5.0, 5.2, 5.0), solid(M['j_skin']), 'hand' + str(side))
        prims += [p1, p2, hand]
        return prims
    # Sakura: manga larga que acompanha o braço mas cai com a gravidade
    Tu = TT.at(sh, swing(sw) @ rz(side * ab))
    Tf = Tu.at((0, -8.0, 0), swing(el))
    wrist = Tf.pt((0, -8.0, 0))
    prims.append(ell(Tu, (0, -4.5, 0), (5.2, 7.5, 5.2), solid(M['s_kimono']), 'arm' + str(side)))
    prims.append(ell(Tf, (0, -4.2, 0), (4.4, 6.2, 4.4), solid(M['s_skin']), 'arm' + str(side)))
    prims.append(ell(Tf, (0, -9.0, 0.5), (4.2, 4.4, 4.2), solid(M['s_skin']), 'hand' + str(side)))
    # manga larga: sai do ombro e cai com a gravidade (acompanha só metade da rotação do braço)
    Rs = TT.R @ (rz(side * ab * 0.55) @ swing(sw * 0.45 + el * 0.25))
    centre = Tu.t + Rs @ np.array([0, -9.5, 0.0])
    prims.append(Prim(centre, Rs @ np.diag((9.0, 13.0, 6.8)), solid(M['s_kimono']), 'sleeve' + str(side)))
    return prims


def leg_chain(kind, TR, side, l):
    prims = []
    sw, kn, an = l
    hip = (side * 7.2, -4.0, 0.0)
    if kind == 'j':
        Tt, p1 = limb_seg(TR, hip, swing(sw), 14.5, (7.2, 9.0, 7.2), solid(M['j_pants']), 'leg' + str(side))
        def shin_tex(q):
            out = np.full(len(q), M['j_pants'], int)
            out[q[:, 1] < -0.18] = M['j_boot']
            return out
        Ts, p2 = limb_seg(Tt, (0, -13.0, 0), swing(-kn), 14.0, (6.6, 8.6, 6.6), shin_tex, 'leg' + str(side))
        Tfoot = Ts.at((0, -13.0, 0), swing(an))
        def foot_tex(q):
            out = np.full(len(q), M['j_boot'], int)
            out[q[:, 1] < -0.55] = M['j_sole']
            return out
        foot = ell(Tfoot, (0, 3.0, 3.2), (7.4, 5.8, 10.8), foot_tex, 'foot' + str(side), foot=True)
        return [p1, p2, foot]
    Tt, p1 = limb_seg(TR, hip, swing(sw), 14.5, (6.0, 8.5, 6.0), solid(M['s_tabi']), 'leg' + str(side))
    Ts, p2 = limb_seg(Tt, (0, -13.0, 0), swing(-kn), 14.0, (4.3, 8.0, 4.3), solid(M['s_tabi']), 'leg' + str(side))
    Tfoot = Ts.at((0, -13.0, 0), swing(an))
    def foot_tex(q):
        out = np.full(len(q), M['s_tabi'], int)
        out[q[:, 1] < -0.2] = M['s_zori']
        out[(q[:, 1] > -0.1) & (q[:, 1] < 0.45) & (q[:, 2] > 0.1) & (np.abs(q[:, 0]) < 0.5) & (q[:, 2] < 0.62)] = M['s_strap']
        return out
    foot = ell(Tfoot, (0, 2.4, 3.0), (6.4, 5.0, 10.0), foot_tex, 'foot' + str(side), foot=True)
    return [p1, p2, foot]


DEFAULT = dict(dx=0, dy=0, dz=0, lean=0, roll=0, yaw=0, sx=1, sy=1, sz=1, air=0,
               tw=0, tl=0, tr=0, hn=0, ht=0, hr=0,
               aL=(0, 4, 0), aR=(0, 4, 0), lL=(0, 0, 0), lR=(0, 0, 0),
               hair_sw=0, hair_fw=0, skirt=0, expr='neutral')


def build(kind, pose):
    P = dict(DEFAULT); P.update(pose)
    S = np.diag([P['sx'], P['sy'], P['sz']])
    R0 = rz(P['roll']) @ rx(P['lean']) @ ry(P['yaw']) @ S
    T0 = T(R0, (P['dx'], 30.0 + P['dy'], P['dz']))
    prims = []
    # pelve
    if kind == 'j':
        prims.append(ell(T0, (0, -3.0, 0), (14.8, 7.6, 11.8), solid(M['j_pants']), 'pelvis'))
    else:
        # saia do kimono: se abre com a passada
        stride = abs(P['lL'][0] - P['lR'][0]) / 60.0
        fwd = max(P['lL'][0], P['lR'][0]); bwd = min(P['lL'][0], P['lR'][0])
        zc = (fwd + bwd) / 90.0 * 2.0
        prims.append(ell(T0, (0, -2.5, zc * 0.5), (15.4, 9.5, 12.0 + stride * 3.0), solid(M['s_kimono']), 'skirt', rot=rx(P['skirt'] * 0.5)))
        # Saia longa do kimono até perto dos zori, mantendo pernas visíveis só durante a passada.
        prims.append(ell(T0, (0, -17.0, zc), (16.8 + stride, 16.5, 12.0 + stride * 3.0), solid(M['s_kimono']), 'skirt', rot=rx(P['skirt'])))
    # tronco
    TT = T0.at((0, 2, 0), rz(P['tr']) @ rx(P['tl']) @ ry(P['tw']))
    tr = (16.6, 15.5, 12.4) if kind == 'j' else (13.6, 15.6, 10.8)
    prims.append(ell(TT, (0, 14.6, 0), (tr[0], 17.0, tr[2]), torso_tex(kind), 'torso'))
    if kind == 'j':
        # lenço vermelho
        prims.append(ell(TT, (0, 28.2, 0.8), (13.4, 4.8, 11.2), solid(M['j_scarf']), 'scarf'))
        prims.append(ell(TT, (0, 21.0, 9.8), (6.6, 8.0, 2.8), solid(M['j_scarf']), 'scarf', rot=rx(-8)))
        prims.append(ell(TT, (0, 2.2, 0.0), (17.2, 3.0, 13.0), solid(M['j_belt']), 'belt'))
        prims.append(ell(TT, (0, 2.2, 12.6), (4.4, 3.0, 1.6), solid(M['j_buckle']), 'buckle'))
        # suspensórios marrons visíveis sobre a camisa clara
        for sg in (-1, 1):
            prims.append(ell(TT, (sg * 8.2, 17.2, 11.4), (2.1, 15.5, 1.45), solid(M['j_strap']), 'strap', rot=rz(-sg * 4)))
    else:
        prims.append(ell(TT, (0, 28.6, 0.6), (10.4, 4.2, 8.6), solid(M['s_collar']), 'collar'))
        # laço do obi (costas)
        prims.append(ell(TT, (0, 8.0, -11.2), (12.0, 7.0, 4.6), solid(M['s_obi']), 'obibow'))
        prims.append(ell(TT, (-7.5, 4.0, -11.4), (4.0, 7.5, 3.6), solid(M['s_obi']), 'obibow', rot=rz(18)))
        prims.append(ell(TT, (7.5, 4.0, -11.4), (4.0, 7.5, 3.6), solid(M['s_obi']), 'obibow', rot=rz(-18)))
    # braços e pernas
    prims += arm_chain(kind, TT, +1, P['aL'], P)
    prims += arm_chain(kind, TT, -1, P['aR'], P)
    prims += leg_chain(kind, T0, +1, P['lL'])
    prims += leg_chain(kind, T0, -1, P['lR'])
    # cabeça
    TH = TT.at((0, 30.0, 0.0), rz(P['hr']) @ ry(P['ht']) @ rx(P['hn']))
    prims += build_head(kind, TH, P, P['hair_sw'], P['hair_fw'])
    # grounding: o pé mais baixo encosta no chão (mais 'air')
    low = min(pr.c[1] - math.sqrt((pr.M[1] ** 2).sum()) for pr in prims if pr.foot)
    for pr in prims:
        pr.c = pr.c + np.array([0, -low + P['air'], 0])
    return prims
