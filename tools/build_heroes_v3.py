"""Folha dos heróis a partir dos recortes das pranchas (tools/cut_hero_sheets.py + tools/preview_herois_64.py).

Cada quadro é a arte 80x80 (tools/herois_64_v2.py: alinhada pela cabeça, escala única) ampliada 2x: célula 160x160, pés na base.
Animações de 3 quadros entram em vaivém (1-2-3-2).
Linhas: 0 Sakura, 1 José. Colunas definidas em LAYOUT (mesma ordem usada em js/sprites.js -> heroAnims).
Uso: python tools/build_heroes_v3.py
"""
import sys
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
import herois_64_v2 as P

C = 160   # arte 80x80 em 2x
# (animação, quadro) por coluna — ver heroAnims em js/sprites.js
LAYOUT = (
    [('parado_a', i) for i in range(4)] + [('andar_frente', i) for i in range(4)] +
    [('andar_tras', i) for i in range(4)] + [('andar_direita', i) for i in range(4)] +
    [('corrida', i) for i in range(6)] + [('pulo', i) for i in range(5)] +
    [('dano', i) for i in range(4)] + [('ataque', i) for i in range(4)] +
    [('vitoria', i) for i in range(4)] + [('item', i) for i in range(4)]
)

def main():
    rows = [P.load('sakura'), P.load('jose')]
    sheet = Image.new('RGBA', (C * len(LAYOUT), C * 2))
    for r, ch in enumerate(rows):
        for c, (a, i) in enumerate(LAYOUT):
            L = ch[a]
            if len(L) == 3: L = [L[0], L[1], L[2], L[1]]   # vaivém
            sheet.alpha_composite(L[i % len(L)].resize((C, C), Image.NEAREST), (c * C, r * C))
    sheet.save(Path(__file__).resolve().parent.parent / 'assets' / 'heroes-v3.png')
    print({k: len(v) for k, v in rows[1].items()})

if __name__ == '__main__':
    main()
