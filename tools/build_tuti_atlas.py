"""Gera assets/tuti-sheet.png com as 4 direcoes do Tuti a partir de assets/src/tuti-sheet-original.png.

Linha 0 (y=8)   : quadros originais (idle x2, lado parado, passada A, passada B, aceno, microfone) - indices preservados.
Linha 1 (y=136) : COSTAS  - parado, passo esquerdo, passo direito (derivados do idle frontal, espelhado e repintado).
Linha 2 (y=264) : FRENTE  - passo esquerdo, passo direito (perna levantada 1 px de mundo).

Regras: 1 px de mundo = 4 px da sheet; alfa binario; pes ancorados na mesma linha (base do quadro);
mesmos 4 tempos de caminhada nas 4 direcoes. Uso: python tools/build_tuti_atlas.py
"""
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'src', 'tuti-sheet-original.png')
OUT = os.path.join(ROOT, 'assets', 'tuti-sheet.png')

IDLE = (8, 8, 50, 110)          # x, y, w, h do idle frontal
HEAD_END = 47                    # ultima linha (relativa) da cabeca
TORSO_END = 74                   # ate aqui a camisa e repintada nas costas
LEG_TOP = 84                     # pernas (abaixo do cinto)
LEG_SPLIT = 28                   # coluna que separa perna esquerda/direita
LIFT = 4                         # 1 px de mundo

HAIR = [(46, 32, 32), (74, 52, 50), (104, 80, 76), (146, 126, 120)]   # escuro, medio, claro, grisalho
SKIN, SKIN_D = (240, 160, 122), (196, 120, 90)
BLUE = [(20, 52, 120), (28, 76, 168), (48, 104, 204)]                 # Azul Franca: sombra, base, luz


def lum(c):
    return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]


def is_skin(c):
    r, g, b = c[:3]
    return r > 150 and g > 90 and r > g > b and r - b > 50 and r - g > 40


def crop(im, box):
    x, y, w, h = box
    return im.crop((x, y, x + w, y + h))


def edge(px, w, h, x, y):
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nx, ny = x + dx, y + dy
        if nx < 0 or ny < 0 or nx >= w or ny >= h or px[nx, ny][3] == 0:
            return True
    return False


def make_back(fr):
    fr = fr.transpose(Image.FLIP_LEFT_RIGHT)
    w, h = fr.size
    px = fr.load()
    for y in range(h):
        xs = [x for x in range(w) if px[x, y][3]]
        if not xs:
            continue
        x0, x1 = xs[0], xs[-1]
        for x in xs:
            c = px[x, y]
            if edge(px, w, h, x, y):
                continue
            if y <= HEAD_END:
                side = min(x - x0, x1 - x)
                # orelhas nas laterais
                if 28 <= y <= 42 and side <= 3 and is_skin(c):
                    px[x, y] = SKIN if side > 1 else SKIN_D
                    continue
                # nuca (pele) abaixo do cabelo, estreita e centrada
                cxh = (x0 + x1) / 2
                if y >= 42 and abs(x - cxh) <= 7 + (y - 42):
                    px[x, y] = SKIN_D if y == 42 else SKIN
                    continue
                # cabelo: luz em cima a esquerda, sombra embaixo a direita, grisalho nas temporas
                t = (x - x0) / max(1, x1 - x0)
                # luz: distancia ao ponto superior-esquerdo (bandas arredondadas, 3 tons)
                d = (((x - x0) - 0.35 * (x1 - x0)) ** 2 / 300 + (y - 10) ** 2 / 260) ** 0.5
                if 22 <= y <= 40 and side <= 4:
                    col = HAIR[3] if t < 0.5 else HAIR[2]
                elif d < 1.0:
                    col = HAIR[2]
                elif d < 2.0:
                    col = HAIR[1]
                else:
                    col = HAIR[0]
                # mechas: riscos verticais curtos e regulares
                if 16 <= y <= 36 and (x - x0) % 8 == 4 and col != HAIR[3]:
                    col = HAIR[0]
                px[x, y] = col + (255,)
            elif y <= TORSO_END:
                if is_skin(c) and min(x - x0, x1 - x) < 14 and y > HEAD_END + 8:
                    continue
                if y in (69, 70):                       # faixa Amarelo Imperial dando a volta na camisa
                    px[x, y] = ((245, 200, 40) if y == 69 else (206, 160, 24)) + (255,)
                    continue
                t = (x - x0) / max(1, x1 - x0)
                if y <= HEAD_END + 4:
                    col = BLUE[0]                       # gola da polo
                elif t < 0.3:
                    col = BLUE[2]
                elif t > 0.75:
                    col = BLUE[0]
                else:
                    col = BLUE[1]
                px[x, y] = col + (255,)
    return fr


def shift_region(fr, x0, x1, y0, y1, dy):
    """Move a regiao [x0,x1) x [y0,y1) dy pixels na vertical (negativo = sobe), limpando o que sobra."""
    src = fr.copy()
    sp, px = src.load(), fr.load()
    w, h = fr.size
    for x in range(x0, x1):
        for y in range(y0, y1):
            px[x, y] = (0, 0, 0, 0)
    for x in range(x0, x1):
        for y in range(y0, y1):
            ny = y + dy
            if 0 <= ny < h and sp[x, y][3]:
                px[x, ny] = sp[x, y]
    return fr


def leg_split(fr):
    """Coluna entre as pernas com menos pixels opacos (vale para o quadro normal e o espelhado)."""
    w, h = fr.size
    px = fr.load()
    best = None
    for x in range(16, w - 16):
        n = sum(1 for y in range(LEG_TOP + 8, h) if px[x, y][3])
        if best is None or n < best[0]:
            best = (n, x)
    return best[1]


def step(fr, side):
    """side -1: levanta a perna esquerda (da tela) (o balanco do corpo vem do campo bob do quadro)."""
    fr = fr.copy()
    w, h = fr.size
    sp = leg_split(fr)
    if side < 0:
        shift_region(fr, 0, sp, LEG_TOP, h, -LIFT)
    else:
        shift_region(fr, sp, w, LEG_TOP, h, -LIFT)
    return fr


def main():
    src = Image.open(SRC).convert('RGBA')
    out = Image.new('RGBA', (src.width, 392), (0, 0, 0, 0))
    out.paste(src.crop((0, 0, src.width, 128)), (0, 0))
    idle = crop(src, IDLE)
    back = make_back(idle)
    row1 = [back, step(back, -1), step(back, 1)]
    row2 = [step(idle, -1), step(idle, 1)]
    for i, fr in enumerate(row1):
        out.paste(fr, (8 + 96 * i, 136))
    for i, fr in enumerate(row2):
        out.paste(fr, (8 + 96 * i, 264))
    # alfa binario
    a = out.getchannel('A').point(lambda v: 255 if v >= 128 else 0)
    out.putalpha(a)
    out.save(OUT)
    print('ok', OUT, out.size)


if __name__ == '__main__':
    main()
