"""Motor de render dos heróis (Sakura e José) em pixel art cel-shaded.

Cada personagem é um boneco articulado feito de elipsoides (cabeça, tronco, membros, roupas).
O motor desenha o boneco numa direção qualquer, com sombreamento em 4 tons, contorno escuro e
redução para o tamanho final (1 px do atlas = 1 px do canvas 1536x864 do jogo).

É o que permite ter TODAS as animações em TODAS as direções com o mesmo traço
(o estilo do zip sprites-personagens: cabeção chibi, contorno preto, boina/kimono).

Usado por tools/build_hero_atlas.py. Não roda sozinho.
"""
import math
import numpy as np

SS = 3                      # supersampling
FW, FH = 176, 184           # quadro de trabalho (px finais)
GROUND = 160                # linha do chão no quadro
CAM_PITCH = math.radians(13)
LIGHT = np.array([-0.46, 0.62, 0.64]); LIGHT /= np.linalg.norm(LIGHT)
OUTLINE = (16, 9, 12)


# ----------------------------------------------------------------- matemática
def rx(a):
    a = math.radians(a); c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], float)


def ry(a):
    a = math.radians(a); c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], float)


def rz(a):
    a = math.radians(a); c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], float)


def swing(a):   # + = para frente (um membro pendurado vai para +z)
    return rx(-a)


I3 = np.eye(3)


class T:
    """Transformação afim (R pode ter escala)."""
    def __init__(self, R=None, t=None):
        self.R = I3.copy() if R is None else R
        self.t = np.zeros(3) if t is None else np.asarray(t, float)

    def at(self, off, rot=None):
        return T(self.R @ (I3 if rot is None else rot), self.R @ np.asarray(off, float) + self.t)

    def pt(self, p):
        return self.R @ np.asarray(p, float) + self.t


# ----------------------------------------------------------------- materiais
MATS = []       # (rampa 4x3, flat)
MAT_IDX = {}


def _h(c):
    return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)


def mat(name, base, ramp=None, flat=False):
    if name in MAT_IDX:
        return MAT_IDX[name]
    b = _h(base)
    tint = np.array([58, 38, 112], float)
    def sh(f, mix):
        c = b * f
        return np.clip((1 - mix) * c + mix * tint * min(1.0, f + .2), 0, 255)
    if ramp is None:
        ramp = [sh(0.40, .16), sh(0.68, .12), b, np.clip(b * 1.14 + np.array([14, 10, 2]), 0, 255)]
    else:
        ramp = [_h(r) for r in ramp]
    MATS.append((np.array(ramp), flat))
    MAT_IDX[name] = len(MATS) - 1
    return MAT_IDX[name]


# ----------------------------------------------------------------- primitivas
class Prim:
    def __init__(self, c, M, tex, group, cut=None, foot=False, flat=False):
        self.c = np.asarray(c, float); self.M = M; self.tex = tex
        self.group = group; self.cut = cut; self.foot = foot


def ell(T0, off, radii, tex, group, rot=None, cut=None, foot=False):
    Tn = T0.at(off, rot)
    return Prim(Tn.t, Tn.R @ np.diag(radii), tex, group, cut, foot)


def limb_seg(T0, joint_off, rot, length, radii, tex, group, foot=False):
    """Segmento pendurado: junta em joint_off (no quadro T0), gira por rot, elipsoide até length para baixo."""
    Tj = T0.at(joint_off, rot)
    return Tj, ell(Tj, (0, -length / 2, 0), radii, tex, group, foot=foot)


def solid(m):
    def f(q):
        return np.full(len(q), m, int)
    return f


def render(prims, yaw_deg, scale=1.0, shade_bias=0.0):
    """Renderiza as primitivas; devolve RGBA final (FH,FW,4) e mapas de profundidade/grupo."""
    H, W = FH * SS, FW * SS
    Cam = rx(0)
    p = CAM_PITCH
    Cam = np.array([[1, 0, 0], [0, math.cos(p), -math.sin(p)], [0, math.sin(p), math.cos(p)]]) @ ry(yaw_deg) * scale
    zbuf = np.full((H, W), -1e9, np.float32)
    idb = np.full((H, W), -1, np.int32)
    qb = np.zeros((H, W, 3), np.float32)
    nb = np.zeros((H, W, 3), np.float32)
    for k, pr in enumerate(prims):
        c = Cam @ pr.c
        M = Cam @ pr.M
        A = np.linalg.inv(M @ M.T)
        Mi = np.linalg.inv(M)
        hx = math.sqrt((M[0] ** 2).sum()); hy = math.sqrt((M[1] ** 2).sum())
        u0 = c[0] - hx; u1 = c[0] + hx
        v0 = c[1] - hy; v1 = c[1] + hy
        j0 = int(math.floor((u0 + FW / 2) * SS)); j1 = int(math.ceil((u1 + FW / 2) * SS)) + 1
        i0 = int(math.floor((GROUND - v1) * SS)); i1 = int(math.ceil((GROUND - v0) * SS)) + 1
        j0 = max(j0, 0); i0 = max(i0, 0); j1 = min(j1, W); i1 = min(i1, H)
        if j1 <= j0 or i1 <= i0:
            continue
        jj = np.arange(j0, j1); ii = np.arange(i0, i1)
        U = ((jj + 0.5) / SS - FW / 2)[None, :] - c[0]
        V = (GROUND - (ii + 0.5) / SS)[:, None] - c[1]
        U, V = np.broadcast_arrays(U, V)
        a = A[2, 2]
        b = A[2, 0] * U + A[2, 1] * V
        c0 = U * (A[0, 0] * U + A[0, 1] * V) + V * (A[1, 0] * U + A[1, 1] * V) - 1
        disc = b * b - a * c0
        ok = disc >= 0
        t = np.where(ok, (-b + np.sqrt(np.maximum(disc, 0))) / a, 0)
        d = np.stack([U, V, t], -1)
        q = d @ Mi.T
        z = (c[2] + t).astype(np.float32)
        ok &= z > zbuf[i0:i1, j0:j1]
        if pr.cut is not None:
            ok &= pr.cut(q.reshape(-1, 3)).reshape(ok.shape)
        n = d @ A.T
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
        sl = (slice(i0, i1), slice(j0, j1))
        zbuf[sl] = np.where(ok, z, zbuf[sl])
        idb[sl] = np.where(ok, k, idb[sl])
        qb[sl] = np.where(ok[..., None], q, qb[sl])
        nb[sl] = np.where(ok[..., None], n, nb[sl])
    # sombreamento por primitiva
    col = np.zeros((H, W, 3), np.float32)
    for k, pr in enumerate(prims):
        m = idb == k
        if not m.any():
            continue
        mi = pr.tex(qb[m])
        d = nb[m] @ LIGHT + shade_bias
        band = np.where(d < -0.12, 0, np.where(d < 0.30, 1, np.where(d < 0.76, 2, 3)))
        out = np.zeros((m.sum(), 3), np.float32)
        for mm in np.unique(mi):
            sel = mi == mm
            ramp, flat = MATS[mm]
            out[sel] = ramp[2] if flat else ramp[band[sel]]
        col[m] = out
    opaque = idb >= 0
    # reduz
    cw = opaque.reshape(FH, SS, FW, SS).sum((1, 3)).astype(np.float32)
    cs = (col * opaque[..., None]).reshape(FH, SS, FW, SS, 3).sum((1, 3))
    alpha = cw >= (SS * SS) * 0.5
    rgb = np.where(cw[..., None] > 0, cs / np.maximum(cw[..., None], 1), 0)
    c0 = SS // 2
    gid = idb[c0::SS, c0::SS]
    gz = zbuf[c0::SS, c0::SS]
    groups = np.array([-1] + [hash(pr.group) % 997 for pr in prims])
    grp = groups[gid + 1]
    # contorno interno: onde um grupo fica por cima de outro bem mais ao fundo
    inner = np.zeros((FH, FW), bool)
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        nbg = np.roll(grp, (dy, dx), (0, 1)); nbz = np.roll(gz, (dy, dx), (0, 1))
        inner |= alpha & (nbg != grp) & (nbg >= 0) & (nbz > gz + 3.2)
    inner &= alpha
    rgb = np.where(inner[..., None], rgb * 0.34, rgb)
    # contorno externo (4-vizinhos)
    dil = np.zeros_like(alpha)
    dil[1:] |= alpha[:-1]; dil[:-1] |= alpha[1:]; dil[:, 1:] |= alpha[:, :-1]; dil[:, :-1] |= alpha[:, 1:]
    outline = dil & ~alpha
    img = np.zeros((FH, FW, 4), np.uint8)
    img[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    img[alpha, 3] = 255
    img[outline, :3] = OUTLINE
    img[outline, 3] = 255
    return img
