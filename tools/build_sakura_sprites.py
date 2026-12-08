"""Converte as pranchas de animação da Sakura (assets/src/sakura/pranchas/*.webp) em sprites de pixel art.

As pranchas são imagens grandes e não seguem uma grade de pixel exata. Para cada uma:
  1. separa os quadros (peças opacas; molduras semitransparentes e rótulos ficam de fora)
  2. junta a cada personagem os efeitos soltos perto dele (!, estrelas, arco do golpe, slime)
  3. reduz tudo na MESMA escala (a altura da Sakura em pé vira ALTURA px) por média de área
  4. reduz as cores a uma paleta única das duas pranchas (sem pontilhado) e corta a transparência em 50%
  5. põe cada quadro numa célula CELL x CELL, centralizado no corpo e com o ponto mais baixo na linha FEET

Saídas:
  assets/sakura-sprites.png         uma linha por animação (nomes e ordem em ANIMS abaixo)
  assets/sakura-sheet.png           a mesma folha ampliada 2x, usada pelo jogo (CHAR_ANIMS.female em js/sprites.js)
  assets/sakura-sprites.json        para cada animação, a lista de células [coluna, linha] e o tamanho da célula
  docs/arte/sakura-sprites-preview.png  folha ampliada 3x com os nomes, para conferir

Uso: python tools/build_sakura_sprites.py [--indices]   (--indices: só gera a prévia numerada dos quadros achados)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "src" / "sakura" / "pranchas"
CELL, FEET, ALTURA = 80, 77, 60
CORES = 40

# altura (px na prancha) da Sakura em pé em cada prancha: define a escala
EM_PE = {"prancha1": 88, "prancha2": 218, "prancha3": 218}   # prancha3: a prancha2 olhando para a esquerda


def quadros(nome):
    a = np.asarray(Image.open(SRC / f"{nome}.webp").convert("RGBA")).astype(int)
    fg = (a[:, :, 3] > 200) & (np.abs(a[:, :, :3] - 255).sum(2) > 45)
    lab, _ = ndimage.label(ndimage.binary_dilation(fg, iterations=2))
    pecas = []
    for i, s in enumerate(ndimage.find_objects(lab), 1):
        x0, y0, x1, y1 = s[1].start, s[0].start, s[1].stop, s[0].stop
        w, h = x1 - x0, y1 - y0
        if w <= 9 or h <= 9:            # linhas de moldura
            continue
        if 24 <= h <= 40 and w >= 90:   # rótulos dos painéis (prancha 1)
            continue
        if w * h < 120:
            continue
        pecas.append({"box": [x0, y0, x1, y1], "lab": i})
    corpo_min = 0.6 * EM_PE[nome]
    corpos = [p for p in pecas if p["box"][3] - p["box"][1] >= corpo_min * 0.55 and p["box"][2] - p["box"][0] >= corpo_min * 0.55]
    efeitos = [p for p in pecas if p not in corpos]
    for c in corpos:
        c["ef"] = []
    raio = 0.75 * EM_PE[nome]
    for e in efeitos:
        ex, ey = (e["box"][0] + e["box"][2]) / 2, (e["box"][1] + e["box"][3]) / 2
        def dist(c):
            b = c["box"]
            dx = max(b[0] - ex, 0, ex - b[2])
            dy = max(b[1] - ey, 0, ey - b[3])
            return (dx * dx + dy * dy) ** 0.5
        perto = min(corpos, key=dist)
        if dist(perto) <= raio:
            perto["ef"].append(e)
    # ordem de leitura: faixas de linha, depois x
    faixa = EM_PE[nome] * 1.3
    corpos.sort(key=lambda c: (round(c["box"][3] / faixa), c["box"][0]))
    for de, para in JUNTAR.get(nome, []):   # efeito grande que virou "corpo" sozinho: volta para o quadro dele
        corpos[para]["ef"].append(corpos[de])
    corpos = [c for k, c in enumerate(corpos) if k not in {de for de, _ in JUNTAR.get(nome, [])}]
    return a, lab, fg, corpos


def recorte(a, lab, fg, c, escala):
    labs = [c["lab"]] + [e["lab"] for e in c["ef"]]
    boxes = [c["box"]] + [e["box"] for e in c["ef"]]
    x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
    x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    m = np.isin(lab[y0:y1, x0:x1], labs) & fg[y0:y1, x0:x1]
    m = ndimage.binary_fill_holes(m) | m
    rgba = a[y0:y1, x0:x1].copy()
    rgba[:, :, 3] = np.where(m, 255, 0)
    corpo = np.isin(lab[y0:y1, x0:x1], [c["lab"]]) & fg[y0:y1, x0:x1]
    cx = (np.where(corpo.any(0))[0].mean())   # centro do corpo (sem efeitos)
    w, h = max(1, round((x1 - x0) * escala)), max(1, round((y1 - y0) * escala))
    # média de área ponderada pela opacidade (o fundo não puxa as bordas para o branco)
    pre = rgba.astype(float)
    pre[:, :, :3] *= pre[:, :, 3:4] / 255
    img = Image.fromarray(pre.clip(0, 255).astype(np.uint8), "RGBA").resize((w, h), Image.BOX)
    out = np.asarray(img).astype(float)
    al = out[:, :, 3:4]
    out[:, :, :3] = np.where(al > 0, out[:, :, :3] * 255 / np.maximum(al, 1), 0)
    out[:, :, 3] = np.where(out[:, :, 3] >= 128, 255, 0)
    return out.clip(0, 255).astype(np.uint8), cx * escala


def main():
    so_indices = "--indices" in sys.argv
    todos = []
    for nome in EM_PE:
        a, lab, fg, corpos = quadros(nome)
        escala = ALTURA / EM_PE[nome]
        for i, c in enumerate(corpos):
            img, cx = recorte(a, lab, fg, c, escala * ESCALA_EXTRA.get((nome, i), 1))
            todos.append({"nome": nome, "i": i, "img": img, "cx": cx})

    # paleta única: corte mediano das cores opacas de todos os quadros
    px = np.concatenate([q["img"][q["img"][:, :, 3] > 0][:, :3] for q in todos])
    amostra = Image.fromarray(px.reshape(1, -1, 3))
    pal_img = amostra.quantize(colors=CORES, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    for q in todos:
        rgb = Image.fromarray(q["img"][:, :, :3])
        qq = np.asarray(rgb.quantize(palette=pal_img, dither=Image.Dither.NONE).convert("RGB"))
        img = np.dstack([qq, q["img"][:, :, 3]])
        img[img[:, :, 3] == 0] = 0
        q["img"] = img

    def celula(q):
        cel = np.zeros((CELL, CELL, 4), np.uint8)
        img = q["img"]
        h, w = img.shape[:2]
        ys = np.where(img[:, :, 3].any(1))[0]
        base = ys.max() if len(ys) else h - 1
        ox, oy = round(CELL / 2 - q["cx"]), FEET - base
        for y in range(h):
            for x in range(w):
                if img[y, x, 3] and 0 <= y + oy < CELL and 0 <= x + ox < CELL:
                    cel[y + oy, x + ox] = img[y, x]
        return cel

    if so_indices:
        S, por = 2, 12
        linhas = (len(todos) + por - 1) // por
        prev = Image.new("RGBA", (por * CELL * S, linhas * (CELL + 10) * S), (30, 60, 120, 255))
        d = ImageDraw.Draw(prev)
        for k, q in enumerate(todos):
            x, y = (k % por) * CELL * S, (k // por) * (CELL + 10) * S
            prev.alpha_composite(Image.fromarray(celula(q)).resize((CELL * S, CELL * S), Image.NEAREST), (x, y))
            d.text((x + 3, y + CELL * S + 2), f"{q['nome'][-1]}:{q['i']}", fill="yellow")
        prev.save(ROOT / "docs" / "arte" / "sakura-quadros-indices.png")
        print(len(todos), "quadros:", {n: sum(q["nome"] == n for q in todos) for n in EM_PE})
        return

    por = {(q["nome"], q["i"]): q for q in todos}
    linhas = [(nome, [por[k] for k in ks if k in por]) for nome, ks in ANIMS]
    cols = max(len(fs) for _, fs in linhas)
    folha = np.zeros((CELL * len(linhas), CELL * cols, 4), np.uint8)
    mapa = {"cell": CELL, "feet": FEET, "anims": {}}
    for r, (nome, fs) in enumerate(linhas):
        mapa["anims"][nome] = []
        for c, q in enumerate(fs):
            folha[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = celula(q)
            mapa["anims"][nome].append([c, r])
    Image.fromarray(folha).save(ROOT / "assets" / "sakura-sprites.png")
    # versão do jogo: 2x (cada pixel da arte = 2x2 px no atlas, como a char-sheet; o jogo desenha o atlas a 1/4)
    Image.fromarray(folha).resize((folha.shape[1] * 2, folha.shape[0] * 2), Image.NEAREST).save(ROOT / "assets" / "sakura-sheet.png")
    (ROOT / "assets" / "sakura-sprites.json").write_text(json.dumps(mapa, ensure_ascii=False, indent=1), encoding="utf-8")

    S, rot = 3, 110
    prev = Image.new("RGBA", (rot + cols * CELL * S, len(linhas) * CELL * S), (30, 60, 120, 255))
    d = ImageDraw.Draw(prev)
    for r, (nome, fs) in enumerate(linhas):
        d.text((6, r * CELL * S + CELL * S // 2), nome, fill="yellow")
        for c, q in enumerate(fs):
            prev.alpha_composite(Image.fromarray(celula(q)).resize((CELL * S, CELL * S), Image.NEAREST), (rot + c * CELL * S, r * CELL * S))
    prev.save(ROOT / "docs" / "arte" / "sakura-sprites-preview.png")
    print("ok:", ", ".join(f"{n} {len(fs)}" for n, fs in linhas))


# O arco do primeiro ataque (prancha 1) é grande e vira um "corpo" sozinho: junta ao quadro da Sakura (índices antes
# da junção, na ordem de leitura)
JUNTAR = {"prancha1": [(36, 35)]}
# A corrida de lado da prancha 2 foi desenhada maior que o resto: reduz para a Sakura ficar do mesmo tamanho
ESCALA_EXTRA = {(n, i): 0.84 for n in ("prancha2", "prancha3") for i in range(4)}


def p1(*ks):
    return [("prancha1", k) for k in ks]


def p2(*ks):
    return [("prancha2", k) for k in ks]


def p3(*ks):
    return [("prancha3", k) for k in ks]


# Animações: (nome, quadros). Índices conferidos na prévia --indices (docs/arte/sakura-quadros-indices.png), já com
# a junção acima (na prancha 1, do 36 em diante o índice cai 1). De lado (prancha 2, olhando para a direita; prancha 3,
# a mesma olhando para a esquerda, nas linhas "_esq") quando existe; o resto da prancha 1.
ANIMS = [
    ("parada", p1(0, 1, 2, 3)),
    ("andar", p1(4, 5, 6, 7)),
    ("correr", p2(0, 1, 2, 3)),
    ("correr_esq", p3(0, 1, 2, 3)),
    ("correr_frente", p1(8, 9, 10, 11, 12, 13)),
    ("pular", p2(4, 5, 6, 7)),
    ("pular_esq", p3(4, 5, 6, 7)),
    ("pular_frente", p1(14, 15, 16, 17)),
    ("cair", p1(18, 19, 20, 21)),
    ("pousar", p1(22, 23, 24, 25)),
    ("conversar", p2(8, 9, 10, 11)),
    ("conversar_esq", p3(8, 9, 10, 11)),
    ("conversar_frente", p1(26, 27, 28, 29, 30)),
    ("empurrar", p1(31, 32, 33, 34)),
    ("atacar", p2(12, 13, 14, 15)),
    ("atacar_esq", p3(12, 13, 14, 15)),
    ("atacar_frente", p1(35, 36, 37, 38)),
    ("acertar_inimigo", p1(39, 40, 41, 42)),
    ("dano", p2(16, 17, 18)),
    ("dano_esq", p3(16, 17, 18)),
    ("dano_frente", p1(43, 44, 45, 46)),
    ("tropecar", p2(19, 20, 21, 22)),
    ("tropecar_esq", p3(19, 20, 21, 22)),
    ("sentar", p1(47, 48, 49, 50)),
    ("levantar", p1(51, 52, 53, 54)),
    ("sentada_lado", p2(23, 24)),
    ("sentada_lado_esq", p3(23, 24)),
    ("emocoes", p1(55, 56, 57, 58, 59, 60)),
]

if __name__ == "__main__":
    main()
