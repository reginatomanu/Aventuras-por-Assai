"""Animações da Sakura nova (64x64) inspiradas nas poses da Sakura atual do jogo (assets/char-sheet.png e char-jump.png).

Ponto de partida: os quadros parados desenhados (assets/src/sakura/base0..3.png). As poses seguem a Sakura do jogo:
  andando  passada (pés afastados, um à frente e outro atrás, saia abrindo) / passagem (pés juntos, corpo 1 px acima)
  correndo passada mais longa, corpo inclinado para a frente, cabelo e manga de trás jogados para trás
  pulando  impulso (agacha), subida (os dois braços para cima em "V", pés encolhidos), queda (braços abertos,
           pés soltos) e aterrissagem (agacha com a saia aberta)
Pernas e braços novos são DESENHADOS com as cores da própria arte (paleta abaixo), não só deslocados.

Saída:
  assets/sakura-anims.png            folha 64x64 por quadro; linhas: parada (4), andando (4), correndo (4), pulando (4)
  docs/arte/sakura-anims-preview.gif prévia animada ampliada 4x

Uso: python tools/build_sakura_anims.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "src" / "sakura"
N = 64


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)] + [255], np.uint8)


# Paleta da arte (as 16 cores do desenho)
HAIR, HAIR_D, INK = rgb("#704a47"), rgb("#412023"), rgb("#100b08")
WHITE, SKIN, KIMO_S = rgb("#f9f9f8"), rgb("#fcefdf"), rgb("#b59d9c")   # kimono, pele, sombra do kimono
KIMO_O = rgb("#6a5454")                                                 # contorno do kimono
RED, RED_D, SKIN_S = rgb("#a7292e"), rgb("#610916"), rgb("#eca294")
ZORI = rgb("#9d6441")
CLEAR = np.zeros(4, np.uint8)


def blank():
    return np.zeros((N, N, 4), np.uint8)


def over(dst, src, dx=0, dy=0):
    ys, xs = np.where(src[:, :, 3] > 0)
    ny, nx = ys + dy, xs + dx
    ok = (ny >= 0) & (ny < N) & (nx >= 0) & (nx < N)
    dst[ny[ok], nx[ok]] = src[ys[ok], xs[ok]]


def crop(img, y0, y1, x0=0, x1=N - 1):
    out = blank()
    out[y0:y1 + 1, x0:x1 + 1] = img[y0:y1 + 1, x0:x1 + 1]
    return out


def put(img, x, y, c):
    if 0 <= x < N and 0 <= y < N:
        img[y, x] = c


# ---------------- pernas ----------------
# Linhas 53..61 do quadro base: barra do kimono (53-56), canelas de tabi (57-58) e zori (59-61).
# Na passada a parte de baixo é dividida em perna de trás (x <= 32) e perna da frente (x >= 33), afastadas.
def legs(base, spread=0, lift_front=0, lift_back=0, flare=0):
    out = blank()
    back = crop(base, 53, 63, 0, 32)
    front = crop(base, 53, 63, 33, 63)
    over(out, back, -spread, -lift_back)
    over(out, front, spread, -lift_front)
    if spread:
        # barra do kimono aberta entre as pernas (linhas 53-56): branco com uma prega de sombra no meio
        for y in range(53, 57):
            row = [x for x in range(N) if out[y, x, 3]]
            if not row:
                continue
            for x in range(33 - spread, 33 + spread):
                if out[y, x, 3] == 0:
                    out[y, x] = WHITE
            put(out, 32, y, KIMO_S)
        # vão entre as canelas (linhas 57+): contorno de um lado e do outro, o meio fica vazio
    if flare:
        # saia abrindo (aterrissagem): alarga a barra 1 px de cada lado
        for y in range(52, 57):
            xs = [x for x in range(N) if out[y, x, 3]]
            if xs:
                for _ in range(flare):
                    put(out, min(xs) - 1, y, KIMO_O)
                    put(out, max(xs) + 1, y, INK)
                    xs = [min(xs) - 1] + xs + [max(xs) + 1]
    return out


# ---------------- braços erguidos (pulo) ----------------
def arm(img, sx, sy, ex, ey, width=4):
    """Manga de kimono do ombro (sx, sy) até o punho (ex, ey): faixa branca com contorno e a mão na ponta."""
    steps = max(abs(ex - sx), abs(ey - sy))
    pts = [(round(sx + (ex - sx) * t / steps), round(sy + (ey - sy) * t / steps)) for t in range(steps + 1)]
    # contorno primeiro, depois o miolo branco por cima
    for x, y in pts:
        for ox in range(-width // 2 - 1, width // 2 + 2):
            for oy in range(-width // 2 - 1, width // 2 + 2):
                put(img, x + ox, y + oy, KIMO_O)
    for x, y in pts:
        for ox in range(-width // 2, width // 2 + 1):
            for oy in range(-width // 2, width // 2 + 1):
                put(img, x + ox, y + oy, WHITE)
    # sombra na parte de baixo da manga
    for x, y in pts:
        put(img, x, y + width // 2, KIMO_S)
    # mão
    hx, hy = ex + (1 if ex > sx else -1) * 2, ey - 2
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            put(img, hx + ox, hy + oy, SKIN)
    put(img, hx, hy + 1, SKIN_S)
    for ox, oy in ((-2, -1), (-2, 0), (-2, 1), (2, -1), (2, 0), (2, 1), (-1, -2), (0, -2), (1, -2)):
        if not (img[hy + oy, hx + ox] == SKIN).all():
            put(img, hx + ox, hy + oy, SKIN_S if oy > 0 else INK)


def no_sleeves(base):
    """Tronco sem as mangas: apaga as mangas e a bolsinha e fecha as laterais do kimono com contorno."""
    out = base.copy()
    for y in range(39, 57):
        for x in range(N):
            if x <= 24 or x >= 41:
                out[y, x] = CLEAR
    for y in range(40, 53):
        if out[y, 25, 3]:
            out[y, 25] = KIMO_O
        if out[y, 40, 3]:
            out[y, 40] = INK
    return out


# ---------------- montagem ----------------
def pose(base, body=0, lean=0, spread=0, lift_front=0, lift_back=0, hair_back=0, sleeve_back=0, sleeve_front=0,
         arms=None, flare=0, squash=0):
    out = blank()
    over(out, legs(base, spread, lift_front, lift_back, flare))
    up = crop(no_sleeves(base) if arms else base, 0, 52)
    dy = body + squash
    if dy < 0:
        # corpo subiu: a barra do kimono acompanha (estica a linha 52 para baixo)
        for y in range(52 + dy + 1, 53):
            for x in range(N):
                if up[52, x, 3] and out[y, x, 3] == 0:
                    out[y, x] = up[52, x]
    if squash > 0:
        # agachado: some com as linhas de baixo do tronco que entrariam nas pernas
        up = crop(up, 0, 52 - squash)
    if not arms and (sleeve_back or sleeve_front):
        # mangas balançando: a de trás (esquerda) e a da frente (direita, com a bolsinha) se mexem ao contrário
        body_only = up.copy()
        body_only[39:57, :25] = CLEAR
        body_only[39:57, 41:] = CLEAR
        over(out, crop(base, 39, 56), lean, dy)   # mangas paradas por baixo: a que balança não abre fresta
        over(out, body_only, lean, dy)
        over(out, crop(base, 39, 53, 0, 24), lean + sleeve_back, dy + abs(sleeve_back) // 2)
        over(out, crop(base, 39, 56, 41, 63), lean + sleeve_front, dy - abs(sleeve_front) // 2)
    else:
        over(out, up, lean, dy)
    if hair_back:
        # cabelo jogado para trás: as pontas da esquerda (de trás) andam mais
        tips = crop(base, 30, 40, 18, 24)
        hair = np.zeros((N, N), bool)
        for c in (HAIR, HAIR_D, INK):
            hair |= (tips[:, :, :3] == c[:3]).all(2)
        tips[~hair] = CLEAR
        over(out, tips, lean - hair_back, dy)
    if arms:
        (lx, ly), (rx, ry) = arms
        arm(out, 24 + lean, 42 + dy, lx + lean, ly + dy)
        arm(out, 41 + lean, 42 + dy, rx + lean, ry + dy)
        # o rosto e o cabelo de cima ficam na frente das mangas
        over(out, crop(base, 0, 36, 18, 46), lean, dy)
    return out


def main():
    bases = [np.array(Image.open(SRC / f"base{k}.png").convert("RGBA")) for k in range(4)]
    b = bases[0]
    rows = {
        "parada": bases,
        # como a Sakura do jogo: passada, passagem, passada (outro pé), passagem
        "andando": [
            pose(b, spread=2, sleeve_back=1, sleeve_front=-1),
            pose(b, body=-1),
            pose(b, spread=2, lift_back=1, sleeve_back=-1, sleeve_front=1),
            pose(b, body=-1),
        ],
        "correndo": [
            pose(b, lean=1, spread=3, lift_back=2, hair_back=1, sleeve_back=-2, sleeve_front=1),
            pose(b, lean=1, body=-2, lift_back=1, hair_back=2),
            pose(b, lean=1, spread=3, lift_front=2, hair_back=1, sleeve_back=1, sleeve_front=-1),
            pose(b, lean=1, body=-2, lift_front=1, hair_back=2),
        ],
        # impulso, subida (braços em V), queda (braços abertos), aterrissagem
        "pulando": [
            pose(b, squash=2, spread=1),
            pose(b, body=-3, lift_front=2, lift_back=2, arms=((15, 30), (50, 30))),
            pose(b, body=-1, spread=1, arms=((14, 38), (51, 38))),
            pose(b, squash=2, flare=1),
        ],
    }
    cols = max(len(v) for v in rows.values())
    sheet = np.zeros((N * len(rows), N * cols, 4), np.uint8)
    for r, frames in enumerate(rows.values()):
        for c, f in enumerate(frames):
            sheet[r * N:(r + 1) * N, c * N:(c + 1) * N] = f
    Image.fromarray(sheet).save(ROOT / "assets" / "sakura-anims.png")

    S = 4
    gif = []
    for t in range(12):
        canvas = Image.new("RGBA", (N * S * len(rows), N * S), (30, 60, 120, 255))
        for i, frames in enumerate(rows.values()):
            canvas.alpha_composite(Image.fromarray(frames[t % len(frames)]).resize((N * S, N * S), Image.NEAREST),
                                   (i * N * S, 0))
        gif.append(canvas.convert("RGB"))
    gif[0].save(ROOT / "docs" / "arte" / "sakura-anims-preview.gif", save_all=True, append_images=gif[1:],
                duration=150, loop=0)
    print("ok:", ", ".join(f"{k} {len(v)}" for k, v in rows.items()))


if __name__ == "__main__":
    main()
