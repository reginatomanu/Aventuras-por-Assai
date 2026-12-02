"""Gera assets/char-back.png: Sakura e José DE COSTAS, derivados dos proprios quadros de frente da char-sheet.

Por que derivar da frente: a silhueta, o tamanho da cabeca, a largura das mangas e os pes ficam
identicos aos da vista frontal/lateral (antes as costas eram pintadas por vetor e destoavam).

Para cada quadro de idle e walk (mesmas posicoes x/y/w/h da char-sheet, CHAR_ANIMS vale para as duas):
  - parte do idle frontal, espelhado (o lado esquerdo do personagem continua a esquerda da tela);
  - repinta cabeca (cabelo/nuca/orelhas), gola e peito com a paleta da propria sheet;
  - quadros de caminhada: levanta um pe 1 px de mundo (4 px da sheet), pes na mesma base;
  - mantem o contorno escuro de 1 px e alfa binario.
Uso: python tools/build_back_atlas.py
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHEET = os.path.join(ROOT, 'assets', 'char-sheet.png')
OUT = os.path.join(ROOT, 'assets', 'char-back.png')
SAKURA_BACK = os.path.join(ROOT, 'assets', 'src', 'sakura-back-reference.png')

# (x, y, w, h, ax) - copiados de CHAR_ANIMS em js/sprites.js
FRAMES = {
    'female': {
        'idle': [(8, 8, 61, 109, 31), (77, 8, 61, 110, 31)],
        'walk': [(146, 8, 63, 110, 32), (217, 8, 64, 111, 33), (289, 8, 65, 109, 34)],
    },
    'male': {
        'idle': [(448, 8, 70, 118, 36)],
        'walk': [(526, 8, 65, 119, 33), (599, 8, 65, 117, 34)],
    },
}
# perna levantada em cada quadro de caminhada (-1 esquerda da tela, 1 direita, 0 nenhuma)
WALK_LIFT = {'female': [-1, 0, 1], 'male': [-1, 1]}
LIFT = 4


def lum(c):
    return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]


def is_skin(c):
    r, g, b = c[:3]
    return r > 170 and g > 100 and r > g > b and r - b > 45 and r - g > 35 and g - b > 15


def is_edge(px, w, h, x, y):
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nx, ny = x + dx, y + dy
        if nx < 0 or ny < 0 or nx >= w or ny >= h or px[nx, ny][3] == 0:
            return True
    return False


def rows(px, w, h):
    out = {}
    for y in range(h):
        xs = [x for x in range(w) if px[x, y][3]]
        if xs:
            out[y] = (xs[0], xs[-1])
    return out


def shade3(x, y, x0, x1, top, pal, ky=1.0):
    """3 tons com luz superior-esquerda, bandas arredondadas (pal = escuro, medio, claro)."""
    d = (((x - x0) - 0.32 * (x1 - x0)) ** 2 / max(40, (x1 - x0) ** 2 / 6) + ((y - top) * ky) ** 2 / 300) ** 0.5
    return pal[2] if d < 1.0 else pal[1] if d < 2.1 else pal[0]


# ---------------- Sakura ----------------
S_HAIR = [(26, 16, 24), (44, 28, 36), (70, 50, 62)]
S_KIMONO = [(206, 196, 196), (236, 230, 226), (252, 250, 246)]
S_OBI = [(120, 10, 16), (170, 24, 26), (214, 56, 48)]
S_OUT = (38, 24, 42, 255)


def sakura_back(fr):
    w, h = fr.size
    px = fr.load()
    R = rows(px, w, h)
    cx = w // 2
    for y, (x0, x1) in R.items():
        for x in range(x0, x1 + 1):
            c = px[x, y]
            if not c[3] or is_edge(px, w, h, x, y):
                continue
            pink = c[0] > 200 and c[2] > 120 and c[0] - c[1] > 60
            if y <= 50:
                if pink and y < 30:
                    continue                                    # presilha de flor
                col = shade3(x, y, x0, x1, 4, S_HAIR)
                if 18 <= y <= 50 and (x - cx) % 7 == 2:
                    col = S_HAIR[0]                             # mechas verticais
                px[x, y] = col + (255,)
            elif y <= 60 and abs(x - cx) <= 24 and (y <= 56 or not is_skin(c)):
                # cabelo caindo ate os ombros com pontas
                tip = 56 + (2 if (x // 4) % 2 else 0)
                if y <= tip:
                    col = S_HAIR[0] if y >= tip - 1 else S_HAIR[1]
                    px[x, y] = col + (255,)
                else:
                    px[x, y] = S_KIMONO[1] + (255,)
            elif y <= 76 and abs(x - cx) <= 14 and not is_skin(c):
                # costas do quimono + obi + laco taiko
                if 62 <= y <= 73:
                    col = S_OBI[2] if y == 62 else S_OBI[0] if y >= 72 else S_OBI[1]
                    if y == 67 and abs(x - cx) <= 13:
                        col = (233, 180, 58)                     # cordao dourado (obijime)
                    px[x, y] = col + (255,)
                else:
                    px[x, y] = (S_KIMONO[2] if x < cx - 4 else S_KIMONO[1] if x < cx + 6 else S_KIMONO[0]) + (255,)
    # laco taiko: bloco sobre o obi, com contorno escuro
    bx0, bx1, by0, by1 = cx - 8, cx + 8, 59, 76
    for y in range(by0, by1 + 1):
        for x in range(bx0, bx1 + 1):
            if not px[x, y][3]:
                continue
            if x in (bx0, bx1) or y in (by0, by1):
                px[x, y] = S_OUT
            else:
                col = S_OBI[2] if (y == by0 + 1 or x == bx0 + 1) else S_OBI[0] if (y == by1 - 1 or x == bx1 - 1) else S_OBI[1]
                if y == 67:
                    col = (233, 180, 58)
                px[x, y] = col + (255,)
    return fr


# ---------------- José ----------------
J_HAT = [(110, 34, 20), (156, 56, 32), (190, 82, 50)]
J_HAIR = [(30, 18, 16), (48, 32, 28), (74, 52, 44)]
J_SKIN, J_SKIN_D = (236, 164, 120), (196, 124, 88)
J_SHIRT = [(206, 194, 176), (232, 222, 206), (248, 242, 232)]
J_RED = [(120, 14, 14), (178, 28, 26), (222, 70, 56)]
J_BELT = (70, 40, 24)


def jose_back(fr):
    w, h = fr.size
    px = fr.load()
    R = rows(px, w, h)
    cx = w // 2
    for y, (x0, x1) in R.items():
        for x in range(x0, x1 + 1):
            c = px[x, y]
            if not c[3] or is_edge(px, w, h, x, y):
                continue
            hatlike = c[0] > 90 and c[0] > c[1] * 1.8 and c[1] < 110 and not is_skin(c)
            if y < 24:
                px[x, y] = shade3(x, y, 0, w, 2, J_HAT, 1.2) + (255,)   # copa sem o sol (que fica na frente)
            elif y <= 46 and hatlike:
                px[x, y] = (J_HAT[1] if y < 32 else J_HAT[0]) + (255,)  # aba
            elif y <= 59 and abs(x - cx) <= 22:
                side = abs(x - cx)
                if 44 <= y <= 55 and side >= 19 and is_skin(c):
                    px[x, y] = (J_SKIN if side < 21 else J_SKIN_D) + (255,)          # orelhas
                elif y >= 55 and side <= 8:
                    px[x, y] = (J_SKIN_D if y == 55 else J_SKIN) + (255,)          # nuca
                else:
                    col = shade3(x, y, cx - 22, cx + 22, 32, J_HAIR)
                    if 36 <= y <= 52 and (x - cx) % 6 == 3:
                        col = J_HAIR[0]                                            # mechas
                    if y >= 53 and (x // 3) % 2 and side > 8:
                        col = J_HAIR[0]
                    px[x, y] = col + (255,)
            elif y <= 64 and abs(x - cx) <= 11:
                px[x, y] = (J_RED[2] if y == 60 else J_RED[0] if y == 64 else J_RED[1]) + (255,)   # lenco (faixa)
            elif y <= 79 and abs(x - cx) <= 18 and not is_skin(c):
                t = (x - (cx - 18)) / 36
                px[x, y] = (J_SHIRT[2] if t < 0.3 else J_SHIRT[0] if t > 0.75 else J_SHIRT[1]) + (255,)
                if x == cx and 64 < y < 79:
                    px[x, y] = J_SHIRT[0] + (255,)                                 # costura central
            elif 80 <= y <= 86 and abs(x - cx) <= 18 and (c[0] > 150 and c[1] > 110 and c[2] < 90):
                px[x, y] = J_BELT + (255,)                                         # fivela fica na frente
    return fr


def lift(fr, side):
    if side == 0:
        return fr
    fr = fr.copy()
    w, h = fr.size
    px = fr.load()
    top = int(h * 0.80)
    best = None
    for x in range(w // 2 - 10, w // 2 + 10):
        n = sum(1 for y in range(top, h) if px[x, y][3])
        if best is None or n < best[0]:
            best = (n, x)
    sp = best[1]
    xa, xb = (0, sp) if side < 0 else (sp, w)
    src = fr.copy().load()
    for x in range(xa, xb):
        for y in range(top, h):
            px[x, y] = (0, 0, 0, 0)
        for y in range(top, h):
            if src[x, y][3]:
                px[x, y - LIFT] = src[x, y]
    return fr


def main():
    sheet = Image.open(SHEET).convert('RGBA')
    out = Image.new('RGBA', sheet.size, (0, 0, 0, 0))
    # Use Sakura's real rear-view poses from the supplied character sheet. The
    # three poses are cropped to a compact reference atlas and fitted with
    # nearest-neighbor scaling so their pixels stay crisp at the game scale.
    ref = Image.open(SAKURA_BACK).convert('RGBA')
    female_cells = [
        (FRAMES['female']['idle'][0], 0),
        (FRAMES['female']['idle'][1], 1),
        (FRAMES['female']['walk'][0], 0),
        (FRAMES['female']['walk'][1], 1),
        (FRAMES['female']['walk'][2], 2),
    ]
    for (x, y, w, h, ax), pose in female_cells:
        source = ref.crop((pose * 130, 0, pose * 130 + 130, 220))
        source = source.resize((w, h), Image.Resampling.NEAREST)
        out.alpha_composite(source, (x, y + FRAMES['female']['idle'][0][3] - h))

    for key, painter in (('male', jose_back),):
        ix, iy, iw, ih, iax = FRAMES[key]['idle'][0]
        base = painter(sheet.crop((ix, iy, ix + iw, iy + ih)).transpose(Image.FLIP_LEFT_RIGHT))
        bax = iw - 1 - iax                                         # ancora apos espelhar
        cells = [(f, 0) for f in FRAMES[key]['idle']] + list(zip(FRAMES[key]['walk'], WALK_LIFT[key]))
        # Cada quadro de costas tem o tamanho do idle (iw x ih), base alinhada a base do quadro de frente
        # e ancora alinhada: x = f.x + f.ax - bax, y = f.y + f.h - ih  (mesma conta em js/world-art.js).
        for (x, y, w, h, ax), side in cells:
            out.alpha_composite(lift(base, side), (x + ax - bax, y + h - ih))
        print(key, 'back frame: w=%d h=%d ax=%d' % (iw, ih, bax))
    a = out.getchannel('A').point(lambda v: 255 if v >= 128 else 0)
    out.putalpha(a)
    out.save(OUT)
    print('ok', OUT, out.size)


if __name__ == '__main__':
    main()
