"""Sakura e José em pixel art no estilo de jogos como Stardew Valley: 16x32 pixels por quadro, 1 pixel da arte =
1 pixel do mundo (384x216), exportado em 4x para o canvas 1536x864.

Linguagem visual: proporção quase realista (cabeça ~1/3 da altura), olhos de 1 pixel escuro + 1 branco,
contorno escuro e uniforme (marrom quase preto, levemente tingido pela cor vizinha), braços finos junto ao corpo,
andar em 4 tempos (passada / passagem / passada / passagem) com o corpo subindo 1 px na passagem.

Tudo é desenhado à mão em grades de texto (cada letra = uma cor de PAL). Frente e costas: desenha-se a metade
esquerda e espelha. Partes: "corpo de cima" (cabeça + tronco), pernas por pose e braço por pose.

Saída: assets/heroes-v2.png  (quadro 64x128; linha 0 Sakura lado, 1 Sakura frente+costas, 2 José lado, 3 José f+c)
       docs/arte/heroes-v2-preview.png
Uso: python tools/build_heroes_px.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
W, H, S = 16, 32, 4


def hx(h):
    return (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16))


PAL = {
    's': hx('#fcd3a9'), 'S': hx('#e2a074'), 'e': hx('#2b1a2a'), 'w': hx('#ffffff'), 'b': hx('#f39a8c'),
    'm': hx('#c45e5a'),
    'r': hx('#d83a3a'), 'R': hx('#9c1f2c'), 'y': hx('#ffd34a'), 'Y': hx('#cf9a22'),
    # Sakura
    'h': hx('#4b2739'), 'H': hx('#2f1523'), 'l': hx('#7d4864'),
    'K': hx('#fbf7f3'), 'Q': hx('#d9cdd5'), 'q': hx('#ada0b2'),
    'z': hx('#b5794a'), 'Z': hx('#7c4d2d'), 'p': hx('#ffa3c9'), 'P': hx('#e2609c'),
    # José
    'a': hx('#c26a33'), 'A': hx('#8b4420'), 'i': hx('#e38c4a'), 'n': hx('#5c2e14'),
    'c': hx('#5b3420'), 'C': hx('#3a1e10'), 'g': hx('#7d4c2c'),
    't': hx('#f5ebd5'), 'T': hx('#d1bc96'), 'u': hx('#7a4626'),
    'j': hx('#8a5a34'), 'J': hx('#63401f'), 'o': hx('#5c3519'), 'O': hx('#3f2310'), 'x': hx('#28150a'),
}
DARK = hx('#22130c')


def outline_col(c):
    return tuple(int(v * 0.22 + d * 0.78) for v, d in zip(c, DARK))


def check(name, g, w=W):
    for i, r in enumerate(g):
        assert len(r) == w, f'{name}: linha {i} tem {len(r)} (esperado {w}): {r!r}'
    return g


def mirror(name, half):
    check(name, half, 8)
    return [r + r[::-1] for r in half]


# ============================================================ SAKURA
SAK_FRONT = mirror('sak frente', [
    '........',
    '........',
    '.....hhh',
    '....hhll',
    '...hhllh',
    '...hhhhh',
    '..hhhhhh',
    '..hhhhhh',
    '..hhSSSS',
    '..hhssss',
    '..hhswes',
    '..hhsses',
    '..hhbsss',
    '..hhSssm',
    '..hhhSSS',
    '..hhKKrs',
    '..KKKKKr',
    '..KqKKKK',
    '..Kqrrrr',
    '..Kqyyyy',
    '..KqRRRR',
    '..KqKKKK',
    '..QQKKKK',
    '..ssKKKK',
    '..SSKKKK',
    '...KKKKK',
    '...KKKKK',
    '...QQQQQ',
])
SAK_BACK = mirror('sak costas', [
    '........',
    '........',
    '.....hhh',
    '....hhll',
    '...hhllh',
    '...hhhhh',
    '..hhhhhh',
    '..hhhhhh',
    '..hhhhhh',
    '..hhhhhh',
    '..Hhhhhh',
    '..Hhhhhh',
    '..HHhhhh',
    '..HHhhhh',
    '..HHhhhh',
    '..HHHhhh',
    '..KKHHHH',
    '..KqKKKK',
    '..Kqrrrr',
    '..KqyRrr',
    '..KqRrrr',
    '..KqKRrr',
    '..QQKRrr',
    '..ssKKRR',
    '..SSKKKK',
    '...KKKKK',
    '...KKKKK',
    '...QQQQQ',
])
SAK_SIDE = check('sak lado', [
    '................',
    '................',
    '.....hhhhh......',
    '....hhllllhh....',
    '...hhlllhhhhh...',
    '...hhhhhhhhhhh..',
    '..hhhhhhhhhhhh..',
    '..hhhhhhhhhhhh..',
    '..hhhhhhhhSSSS..',
    '..hhhhhhhsssss..',
    '..hhhhhhhssses..',
    '..hhhhhhhssses..',
    '..hhhhhhhssbss..',
    '..hhhhhhhSssms..',
    '..hhhhhhhhSSS...',
    '...hhhhhKKsr....',
    '....hhKKKKKr....',
    '....KKKKKKKK....',
    '..RrrrrrrrrR....',
    '..RrYyyyyyyY....',
    '..RrRRRRRRRR....',
    '...RKKKKKKKQ....',
    '....KKKKKKKQ....',
    '....KKKKKKKQ....',
    '....KKKKKKKQ....',
    '...KKKKKKKKQ....',
    '...KKKKKKKKQ....',
    '...QQQQQQQQQ....',
])
# pernas da Sakura (linhas 28-30) — S/Q/Z = perna de trás (mais escura)
SAK_LEGS_SIDE = {
    'stand': ['.....SS.ss......', '.....QQ.KK......', '.....ZZzzzz.....'],
    'contA': ['....SS...ss.....', '...QQ.....KK....', '..ZZZ.....zzzz..'],
    'contB': ['....ss...SS.....', '...KK.....QQ....', '..zzz.....ZZZZ..'],
    'passA': ['....SS.ss.......', '...ZZ..KK.......', '.......zzzz.....'],
    'passB': ['....ss.SS.......', '...zz..QQ.......', '.......ZZZZ.....'],
    'tuck': ['....SS.ss.......', '....ZZ.zz.......', '................'],
    'dangle': ['....SS..ss......', '....QQ..KK......', '...ZZZ..zzz.....'],
    'crouch': ['..ZZZ....zzzz...'],
}
SAK_LEGS_FRONT = {
    'stand': ['.....sS..Ss.....', '.....KQ..QK.....', '....zzz..zzz....'],
    'stepL': ['.....sS..Ss.....', '....zzz..QK.....', '.........zzz....'],
    'stepR': ['.....sS..Ss.....', '.....KQ..zzz....', '....zzz.........'],
}
SAK_ARMS = {  # (grade, dx, dy) a partir do ombro (6, 16)
    'down': (['KK', 'KK', 'KQ', 'KQ', 'QQ', '.s', '.S'], 0, 0),
    'fwd': (['KK..', 'KKK.', '.KKQ', '.KQQ', '..rs', '...S'], 0, 0),
    'back': (['.KK', 'KKK', 'KKQ', 'QQ.', 'sr.', 'S..'], -1, 0),
    'up': (['..ss', '..KK', '.KKQ', 'KKQ.'], 0, -3),
    'out': (['KKKQrs', 'QQQ...'], 0, 0),
}

# ============================================================ JOSÉ
JOS_FRONT = mirror('jos frente', [
    '........',
    '.....aai',
    '.a..aaiy',
    '.aa.aiyy',
    '.aaaaaiy',
    '.AAaaaaa',
    '..nnnnnn',
    '..cccccc',
    '..ccscss',
    '..cSssss',
    '..cswess',
    '..cssess',
    '..cSbsss',
    '...Ssssm',
    '....SSSS',
    '..ttrrrs',
    '.tTtuRrr',
    '.tTtutRr',
    '.tTtuttR',
    '.tTtuttt',
    '.tTtuttt',
    '.TTuuuuy',
    '.ssjjjjj',
    '.SSjjjjj',
    '...jjjjj',
    '...jjjjJ',
])
JOS_BACK = mirror('jos costas', [
    '........',
    '.....aaa',
    '.a..aaaa',
    '.aa.aaai',
    '.aaaaaai',
    '.AAaaaaa',
    '..nnnnnn',
    '..cccccc',
    '..ccgggg',
    '..cccccc',
    '..Cccccc',
    '..Cccccc',
    '..CCcccc',
    '...CCccc',
    '....SSSS',
    '..ttrrrr',
    '.tTtuRrr',
    '.tTttuRr',
    '.tTtttuR',
    '.tTttttu',
    '.tTttttt',
    '.TTuuuuu',
    '.ssjjjjj',
    '.SSjjjjj',
    '...jjjjj',
    '...jjjjJ',
])
JOS_SIDE = check('jos lado', [
    '................',
    '......aaa.......',
    '.a...aaiia...a..',
    '.aa.aaiiiiya.aa.',
    '.aaaaaiiiyyyaaa.',
    '..AAaaaaaayaaA..',
    '...nnnnnnnnnn...',
    '...ccccccccscs..',
    '...cccccSsssss..',
    '...cccSsssssss..',
    '...cccSSsssess..',
    '...cccSssssess..',
    '....ccSsssbsss..',
    '.....cSsssssm...',
    '......SSSSSS....',
    '.....ttrrrt.....',
    '....tttRrrR.....',
    '....ttuttRr.....',
    '....ttuttRT.....',
    '....ttutttT.....',
    '....ttutttT.....',
    '....uuuuuyu.....',
    '....jjjjjjJ.....',
])
# pernas do José (terminam na linha 30); J/O = perna de trás
JOS_LEGS_SIDE = {
    'stand': ['....jjjjjjJ.....', '.....Jjjjjj.....', '.....Jjjjjj.....', '.....JJjjjj.....',
              '.....JJjjjj.....', '.....JJjjjJ.....', '.....Oooooo.....', '.....xxxxxxx....'],
    'contA': ['....jjjjjjJ.....', '....JJjjjjj.....', '...JJJ.jjjj.....', '...JJ...jjjj....',
              '..JJJ....jjj....', '..JJ.....jjjJ...', '.OOo......oooo..', '.xxx......xxxx..'],
    'contB': ['....jjjjjjJ.....', '....jjjjJJJ.....', '...jjjj.JJJ.....', '...jjj...JJJ....',
              '..jjj....JJJ....', '..jjJ.....JJJ...', '.oooo.....OOOo..', '.xxxx.....xxxx..'],
    'passA': ['....jjjjjjJ.....', '....JJjjjjJ.....', '...JJJjjjj......', '...JJ.jjjj......',
              '..OOx.jjjj......', '..xx..jjjJ......', '......ooooo.....', '......xxxxx.....'],
    'passB': ['....jjjjjjJ.....', '....jjjjJJJ.....', '...jjjJJJJ......', '...jj.JJJJ......',
              '..oox.JJJJ......', '..xx..JJJJ......', '......OOOOo.....', '......xxxxx.....'],
    'tuck': ['....jjjjjjJ.....', '....JJjjjjjjj...', '...JJJ...jjjj...', '...OOo...oooo...',
             '...xx....xxxx...', '................', '................', '................'],
    'dangle': ['....jjjjjjJ.....', '....JJjjjjj.....', '...JJJ.jjjj.....', '...JJ...jjj.....',
               '..JJ.....jjj....', '..OOo....oooo...', '..xx.....xxxx...', '................'],
    'crouch': ['....jjjjjjJ.....', '...JJjjjjjjjJ...', '..JJJ.....jjjJ..', '..JJ.......jjj..',
               '.OOo.......oooo.', '.xxx.......xxxx.'],
}
JOS_LEGS_FRONT = {
    'stand': ['...jjjj..jjjj...', '...jjjj..jjjj...', '...jjjJ..Jjjj...', '...oooo..oooo...',
              '...xxxx..xxxx...'],
    'stepL': ['...jjjj..jjjj...', '...jjjJ..jjjj...', '...oooo..Jjjj...', '...xxxx..oooo...',
              '.........xxxx...'],
    'stepR': ['...jjjj..jjjj...', '...jjjj..Jjjj...', '...jjjJ..oooo...', '...oooo..xxxx...',
              '...xxxx.........'],
}
JOS_ARMS = {  # a partir do ombro (7, 16)
    'down': (['tt', 'tT', 'tT', 'tT', 'TT', 'ss', 'SS'], 0, 0),
    'fwd': (['tt..', 'ttT.', '.tT.', '.tTT', '..ss', '..SS'], 0, 0),
    'back': (['.tt', 'tTt', 'tT.', 'TT.', 'ss.', 'SS.'], -1, 0),
    'up': (['..ss', '..tt', '.tT.', 'tT..'], 0, -3),
    'out': (['ttTTss', '....SS'], 0, 0),
}

for nm, d in (('sls', SAK_LEGS_SIDE), ('slf', SAK_LEGS_FRONT), ('jls', JOS_LEGS_SIDE), ('jlf', JOS_LEGS_FRONT)):
    for k, g in d.items():
        check(f'{nm}/{k}', g)

CHARS = {
    'sakura': dict(side=SAK_SIDE, front=SAK_FRONT, back=SAK_BACK, legs_side=SAK_LEGS_SIDE,
                   legs_front=SAK_LEGS_FRONT, arms=SAK_ARMS, shoulder=(6, 16),
                   eyes_side=[(12, 10), (12, 11)], eyes_front=[(6, 10), (6, 11), (9, 10), (9, 11), (5, 10), (10, 10)],
                   far={'K': 'Q', 'Q': 'q', 's': 'S', 'r': 'R'}),
    'jose': dict(side=JOS_SIDE, front=JOS_FRONT, back=JOS_BACK, legs_side=JOS_LEGS_SIDE,
                 legs_front=JOS_LEGS_FRONT, arms=JOS_ARMS, shoulder=(7, 16),
                 eyes_side=[(11, 10), (11, 11)], eyes_front=[(5, 10), (5, 11), (10, 10), (10, 11), (4, 10), (11, 10)],
                 far={'t': 'T', 'T': 'u', 's': 'S'}),
}


# ============================================================ desenho
class Canvas:
    def __init__(self):
        self.px = {}

    def grid(self, g, x0, y0, recolor=None, outline=False):
        pts = {}
        for j, row in enumerate(g):
            for i, ch in enumerate(row):
                if ch == '.':
                    continue
                if recolor:
                    ch = recolor.get(ch, ch)
                pts[(x0 + i, y0 + j)] = PAL[ch]
        if outline:
            for (x, y), col in pts.items():
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    q = (x + dx, y + dy)
                    if q not in pts and 0 <= q[0] < W and 0 <= q[1] < H:
                        self.px[q] = outline_col(col)
        for (x, y), col in pts.items():
            if 0 <= x < W and 0 <= y < H:
                self.px[(x, y)] = col

    def set(self, x, y, ch):
        self.px[(x, y)] = PAL[ch]

    def image(self):
        img = np.zeros((H, W, 4), np.uint8)
        for (x, y), c in self.px.items():
            img[y, x] = (*c, 255)
        filled = img[..., 3] > 0
        out = img.copy()
        for y in range(H):
            for x in range(W):
                if filled[y, x]:
                    continue
                for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                    xx, yy = x + dx, y + dy
                    if 0 <= xx < W and 0 <= yy < H and filled[yy, xx]:
                        out[y, x] = (*outline_col(tuple(int(v) for v in img[yy, xx, :3])), 255)
                        break
        return out


def eyes(cv, pts, state, dy, side):
    if state == 'open':
        return
    for x, y in pts:
        cv.set(x, y + dy, 's')
    if side:
        x, y = pts[1]
        cv.set(x, y + dy, 'e'); cv.set(x - 1, y + dy, 'e')
    else:
        for (x, y) in pts[1:4:2]:
            cv.set(x, y + dy, 'e')
        for x, y in pts[4:]:
            cv.set(x, y + 1 + dy, 'e')


def upper_with_gap(cv, g, dy, legs_top):
    """Desenha o corpo de cima deslocado em dy e repete a última linha até encostar nas pernas."""
    cv.grid(g, 0, dy)
    last = len(g) - 1 + dy
    for y in range(last + 1, legs_top):
        cv.grid([g[-1]], 0, y)


def side_frame(who, pose):
    C = CHARS[who]
    cv = Canvas()
    dy = pose.get('body', 0)
    legs = C['legs_side'][pose['legs']]
    legs_top = H - 1 - len(legs)
    sx, sy = C['shoulder']
    # braço de trás (cores de sombra, sem contorno próprio; o corpo cobre o que estiver atrás)
    g, ax, ay = C['arms'][pose['arms'][0]]
    cv.grid(g, sx + ax - 1, sy + ay + dy, recolor=C['far'])
    cv.grid(legs, 0, legs_top)
    upper_with_gap(cv, C['side'], dy, legs_top)
    eyes(cv, C['eyes_side'], pose.get('eyes', 'open'), dy, True)
    if who == 'sakura':
        cv.grid(['.p.', 'pyp', '.P.'], 5, 1 + dy)
    if pose.get('eyes') == 'hurt':
        x, y = C['eyes_side'][1]
        cv.set(x, y + 2 + dy, 'm')
    g, ax, ay = C['arms'][pose['arms'][1]]
    cv.grid(g, sx + ax, sy + ay + dy, outline=True)
    return cv.image()


def fb_frame(who, view, pose):
    C = CHARS[who]
    cv = Canvas()
    dy = pose.get('body', 0)
    legs = C['legs_front'][pose['legs']]
    legs_top = H - 1 - len(legs)
    cv.grid(legs, 0, legs_top)
    g = C[view]
    upper_with_gap(cv, g, dy, legs_top)
    if view == 'front':
        eyes(cv, C['eyes_front'], pose.get('eyes', 'open'), dy, False)
        if who == 'sakura':   # gola cruzada e lado direito na sombra
            for y in range(21, 27):
                cv.set(8, y + dy, 'Q')
            for y in range(17, 23):
                cv.set(13, y + dy, 'Q')
    if who == 'sakura':
        cv.grid(['.p.', 'pyp', '.P.'], 11 if view == 'front' else 2, 2 + dy)
    # balanço das mãos ao andar: uma mão sobe 1 px
    sw = pose.get('swing', 0)
    if sw:
        hand_rows = (23, 24) if who == 'sakura' else (22, 23)
        xs = (2, 3) if sw < 0 else (12, 13)
        if who == 'jose':
            xs = (1, 2) if sw < 0 else (13, 14)
        for x in xs:
            top = cv.px.get((x, hand_rows[0] + dy)); bot = cv.px.get((x, hand_rows[1] + dy))
            if top and bot:
                cv.px[(x, hand_rows[0] - 1 + dy)] = top
                cv.px[(x, hand_rows[0] + dy)] = bot
                cv.px[(x, hand_rows[1] + dy)] = PAL['K' if who == 'sakura' else 'j']
    return cv.image()


# poses de lado (olhando para a direita): braços (trás, frente), pernas, corpo
SIDE_POSES = [
    dict(arms=('down', 'down'), legs='stand'),
    dict(arms=('down', 'down'), legs='stand', body=1),
    dict(arms=('fwd', 'back'), legs='contA'),
    dict(arms=('down', 'down'), legs='passA', body=-1),
    dict(arms=('back', 'fwd'), legs='contB'),
    dict(arms=('down', 'down'), legs='passB', body=-1),
    dict(arms=('fwd', 'back'), legs='contA', body=0),
    dict(arms=('back', 'fwd'), legs='passA', body=-1),
    dict(arms=('back', 'fwd'), legs='contB', body=0),
    dict(arms=('fwd', 'back'), legs='passB', body=-1),
    dict(arms=('up', 'up'), legs='tuck'),
    dict(arms=('out', 'out'), legs='dangle'),
    dict(arms=('fwd', 'fwd'), legs='crouch', body=2),
    dict(arms=('back', 'back'), legs='contA', eyes='hurt'),
]
FB_POSES = [
    dict(legs='stand'),
    dict(legs='stand', body=1, eyes='closed'),
    dict(legs='stepL', swing=1),
    dict(legs='stand', body=-1),
    dict(legs='stepR', swing=-1),
    dict(legs='stand', body=-1),
]


def build():
    rows = []
    for who in ('sakura', 'jose'):
        rows.append([side_frame(who, p) for p in SIDE_POSES])
        rows.append([fb_frame(who, 'front', p) for p in FB_POSES] + [fb_frame(who, 'back', p) for p in FB_POSES])
    cols = max(map(len, rows))
    sheet = Image.new('RGBA', (cols * W * S, len(rows) * H * S))
    for r, row in enumerate(rows):
        for c, px in enumerate(row):
            sheet.paste(Image.fromarray(px, 'RGBA').resize((W * S, H * S), Image.NEAREST), (c * W * S, r * H * S))
    sheet.save(ROOT / 'assets' / 'heroes-v2.png')
    bg = Image.new('RGBA', sheet.size, (118, 168, 96, 255))
    bg.alpha_composite(sheet)
    bg.save(ROOT / 'docs' / 'arte' / 'heroes-v2-preview.png')
    print('ok', sheet.size)


if __name__ == '__main__':
    build()
