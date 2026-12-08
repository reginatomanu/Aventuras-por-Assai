"""Gera os novos sprites em pixel art 2D detalhada para Sakura e José,
adaptados para plataforma (lado) e mundo aberto (4 direções: frente, costas, lado).

Inspiração visual: estilo chibi pixel art 2D nítido com contornos coloridos
(sem preto puro), olhos grandes expressivos com brilho branco, sombreamento em
blocos limpos (cel-shading pixelado) e alta densidade de pixels (~54-58 px nativos
exportados em escala inteira 2x -> 108-116 px no atlas, 1:1 com o canvas 1536x864).

Saídas:
  - assets/char-sheet.png  (idle, walk, run, down, walkDown, hurt)
  - assets/char-jump.png   (jump, fall, land)
  - assets/char-back.png   (up, walkUp)
  - docs/arte/pixel-heroes-preview.png (prancha ampliada 4x para inspeção)

Uso: python tools/build_pixel_heroes.py
"""
import json
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_MAIN = os.path.join(ROOT, 'assets', 'char-sheet.png')
OUT_JUMP = os.path.join(ROOT, 'assets', 'char-jump.png')
OUT_BACK = os.path.join(ROOT, 'assets', 'char-back.png')
OUT_PREVIEW = os.path.join(ROOT, 'docs', 'arte', 'pixel-heroes-preview.png')

SCALE = 2  # Cada pixel da arte vira 2x2 px no atlas (0.5 px lógico do mundo 384x216)
CW, CH = 64, 66  # Canvas nativo de trabalho por quadro
CX = 32
BY = 62          # Linha dos pés


def hex_rgb(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


# Região -> cor de contorno colorido (nunca #000000 puro)
OUTLINE_COLORS = {
    'skin':   hex_rgb('#9c5646'),
    'jskin':  hex_rgb('#8a4a37'),
    'shair':  hex_rgb('#2b1422'),
    'jhair':  hex_rgb('#2d1812'),
    'kimono': hex_rgb('#53425c'),
    'obi':    hex_rgb('#691024'),
    'flower': hex_rgb('#852652'),
    'gold':   hex_rgb('#8f540d'),
    'zori':   hex_rgb('#45221c'),
    'hat':    hex_rgb('#451810'),
    'tassel': hex_rgb('#3b1c12'),
    'scarf':  hex_rgb('#691020'),
    'shirt':  hex_rgb('#6e5548'),
    'strap':  hex_rgb('#3b1e12'),
    'pants':  hex_rgb('#301c15'),
    'boot':   hex_rgb('#26120c'),
}

PAL = {
    # Sakura pele
    'sk0': hex_rgb('#edb39f'), 'sk1': hex_rgb('#ffd8c9'), 'sk2': hex_rgb('#fff0e8'), 'blush': hex_rgb('#f794a4'),
    'mouth': hex_rgb('#c9616d'), 'mouth_o': hex_rgb('#9e3748'),
    # José pele
    'jk0': hex_rgb('#dfa082'), 'jk1': hex_rgb('#f6c4a4'), 'jk2': hex_rgb('#ffe1cc'), 'jblush': hex_rgb('#ee827e'),
    'jnose': hex_rgb('#df796c'),
    # Olhos
    'lash': hex_rgb('#2b1420'), 'eye_w': hex_rgb('#fff9fc'),
    'se_d': hex_rgb('#4a1220'), 'se_m': hex_rgb('#8c2034'), 'se_l': hex_rgb('#cc495c'),
    'je_d': hex_rgb('#331810'), 'je_m': hex_rgb('#6b3622'), 'je_l': hex_rgb('#a85d3b'),
    'brow_s': hex_rgb('#3d1f2e'), 'brow_j': hex_rgb('#361b12'),
    # Cabelo Sakura
    'sh0': hex_rgb('#381e2d'), 'sh1': hex_rgb('#522e40'), 'sh2': hex_rgb('#73465c'), 'sh3': hex_rgb('#a36b84'),
    # Flor sakura
    'fl0': hex_rgb('#e36295'), 'fl1': hex_rgb('#ff9ec4'), 'fl2': hex_rgb('#ffd9ea'), 'flc': hex_rgb('#ffd94a'),
    # Quimono & Obi
    'km0': hex_rgb('#c5b8d1'), 'km1': hex_rgb('#eae4f0'), 'km2': hex_rgb('#ffffff'),
    'ob0': hex_rgb('#a61932'), 'ob1': hex_rgb('#de334a'), 'ob2': hex_rgb('#ff6b78'),
    'gd0': hex_rgb('#b87814'), 'gd1': hex_rgb('#f7bc28'), 'gd2': hex_rgb('#fff08a'),
    # Tabi & Zori
    'zr0': hex_rgb('#5c3329'), 'zr1': hex_rgb('#7d493b'),
    # Chapéu José
    'ht0': hex_rgb('#7d2b1a'), 'ht1': hex_rgb('#b34326'), 'ht2': hex_rgb('#db6942'), 'ht3': hex_rgb('#f09d71'),
    'ts0': hex_rgb('#522618'), 'ts1': hex_rgb('#783c27'), 'ts2': hex_rgb('#9e573c'),
    # Cabelo José
    'jh0': hex_rgb('#45261b'), 'jh1': hex_rgb('#633929'), 'jh2': hex_rgb('#87533f'),
    # Lenço, Camisa, Suspensório, Calça, Bota
    'sc0': hex_rgb('#a31829'), 'sc1': hex_rgb('#de303f'), 'sc2': hex_rgb('#ff6b6e'),
    'sr0': hex_rgb('#ccbdb0'), 'sr1': hex_rgb('#ede3d8'), 'sr2': hex_rgb('#fffaf2'),
    'st0': hex_rgb('#592e1b'), 'st1': hex_rgb('#82482c'), 'st2': hex_rgb('#ab6743'),
    'pt0': hex_rgb('#4a2d22'), 'pt1': hex_rgb('#694334'), 'pt2': hex_rgb('#855847'),
    'bt0': hex_rgb('#3d1d13'), 'bt1': hex_rgb('#5e2f20'), 'bt2': hex_rgb('#824632'),
}


class PixelCanvas:
    """Canvas nativo com rastreamento de região para contorno colorido automático."""
    def __init__(self, w=CW, h=CH):
        self.w = w
        self.h = h
        self.rgb = [[None] * w for _ in range(h)]
        self.reg = [[None] * w for _ in range(h)]

    def set(self, x, y, color_key, region):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.rgb[y][x] = PAL[color_key] if isinstance(color_key, str) else color_key
            self.reg[y][x] = region

    def rect(self, x0, y0, w, h, color_key, region):
        for y in range(int(round(y0)), int(round(y0 + h))):
            for x in range(int(round(x0)), int(round(x0 + w))):
                self.set(x, y, color_key, region)

    def ellipse(self, cx, cy, rx, ry, color_key, region, flat_bottom=0):
        x0, x1 = int(cx - rx - 1), int(cx + rx + 1)
        y0, y1 = int(cy - ry - 1), int(cy + ry + 1 - flat_bottom)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                dx = (x - cx) / max(0.5, rx)
                dy = (y - cy) / max(0.5, ry)
                if dx * dx + dy * dy <= 1.0:
                    self.set(x, y, color_key, region)

    def rounded_box(self, x0, y0, x1, y1, color_key, region, cut_corners=True):
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                if cut_corners and (x in (int(x0), int(x1)) and y in (int(y0), int(y1))):
                    continue
                self.set(x, y, color_key, region)

    def line(self, x0, y0, x1, y1, color_key, region, thick=1):
        x0, y0, x1, y1 = int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1))
        steps = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(steps + 1):
            t = i / steps
            px = int(round(x0 + (x1 - x0) * t))
            py = int(round(y0 + (y1 - y0) * t))
            self.set(px, py, color_key, region)
            if thick > 1:
                self.set(px + 1, py, color_key, region)

    def limb(self, x0, y0, x1, y1, width, color_mid, color_light, color_dark, region):
        """Desenha um membro inclinado com largura inteira e luz superior-esquerda."""
        steps = max(abs(x1 - x0), abs(y1 - y0), 1)
        half = width // 2
        for i in range(steps + 1):
            t = i / steps
            px = int(round(x0 + (x1 - x0) * t))
            py = int(round(y0 + (y1 - y0) * t))
            for ox in range(-half, -half + width):
                col = color_light if ox == -half else (color_dark if ox == -half + width - 1 else color_mid)
                self.set(px + ox, py, col, region)

    def stamp(self, x0, y0, rows, cmap, region, flip=False):
        h = len(rows)
        w = len(rows[0]) if h else 0
        for r, row in enumerate(rows):
            for c, ch in enumerate(row):
                if ch == '.':
                    continue
                col = cmap.get(ch)
                if not col:
                    continue
                reg = region[ch] if isinstance(region, dict) else region
                px = x0 + (w - 1 - c if flip else c)
                self.set(px, y0 + r, col, reg)

    def auto_shade_light(self, region_filter, c_dark, c_mid, c_light):
        pts = [(x, y) for y in range(self.h) for x in range(self.w) if self.reg[y][x] == region_filter]
        if not pts:
            return
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        min_x, max_x = min(xs), max(xs)
        min_y, max_y = min(ys), max(ys)
        w = max(1, max_x - min_x)
        h = max(1, max_y - min_y)
        for x, y in pts:
            nx = (x - min_x) / w
            ny = (y - min_y) / h
            score = nx * 0.45 + ny * 0.65
            if score < 0.30:
                self.rgb[y][x] = PAL[c_light]
            elif score > 0.72:
                self.rgb[y][x] = PAL[c_dark]
            else:
                self.rgb[y][x] = PAL[c_mid]

    def apply_outline(self):
        out_rgb = [[self.rgb[y][x] for x in range(self.w)] for y in range(self.h)]
        for y in range(self.h):
            for x in range(self.w):
                if self.rgb[y][x] is not None:
                    continue
                neigh = None
                for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < self.w and 0 <= ny < self.h and self.rgb[ny][nx] is not None:
                        neigh = self.reg[ny][nx]
                        break
                if neigh is not None:
                    out_rgb[y][x] = OUTLINE_COLORS.get(neigh, (45, 25, 35))
        self.rgb = out_rgb

    def to_image(self, scale=SCALE, trim=True):
        self.apply_outline()
        im = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        px = im.load()
        ys, xs = [], []
        for y in range(self.h):
            for x in range(self.w):
                c = self.rgb[y][x]
                if c is not None:
                    px[x, y] = c + (255,)
                    xs.append(x)
                    ys.append(y)
        if not xs:
            return im, 0
        if trim:
            x0, x1 = min(xs), max(xs)
            y0, y1 = min(ys), max(ys)
            im = im.crop((x0, y0, x1 + 1, y1 + 1))
            ax = (CX - x0) * scale
        else:
            ax = CX * scale
        if scale > 1:
            im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
        return im, ax


# ================= Carimbos de rosto & detalhes =================
EYE_SAKURA = [
    '.LLLLL',
    'LWDDDL',
    'LWDMML',
    '.IDBBL',
    '.IBBB.',
    '..ll..',
]
EYE_JOSE = [
    '.LLLL.',
    'LWDDDL',
    'LWDMML',
    '.IDBBL',
    '.IBBB.',
]
EYE_BLINK = [
    '......',
    '......',
    '.LLLL.',
    'L....L',
]
EYE_HURT_L = [
    'L....',
    '.LL..',
    '...LL',
    '.LL..',
    'L....',
]
EYE_HURT_R = [
    '....L',
    '..LL.',
    'LL...',
    '..LL.',
    '....L',
]
FLOWER_STAMP = [
    '..PP..',
    '.PLLP.',
    'PPLCPP',
    'PPCCPP',
    '.PLLP.',
    '..PP..',
]
SUN_EMBLEM = [
    '...G...',
    '.G.L.G.',
    '..LYL..',
    'GLYWYLG',
    '..LYL..',
    '.G.L.G.',
    '...G...',
]
SUN_SMALL = [
    '.G.',
    'GYG',
    '.G.',
]


def draw_face_details(cv, cx, face_y, expr='normal', side=False, is_jose=False):
    eye_cmap = {
        'L': 'lash', 'l': 'brow_j' if is_jose else 'brow_s', 'W': 'eye_w',
        'D': 'je_d' if is_jose else 'se_d',
        'M': 'je_m' if is_jose else 'se_m',
        'I': 'je_m' if is_jose else 'se_m',
        'B': 'je_l' if is_jose else 'se_l',
    }
    reg = 'jskin' if is_jose else 'skin'
    blush_k = 'jblush' if is_jose else 'blush'
    eye_tpl = EYE_JOSE if is_jose else EYE_SAKURA

    if not side:
        lx = cx - 7
        rx = cx + 2
        if expr == 'blink':
            cv.stamp(lx, face_y + 1, EYE_BLINK, {'L': 'lash'}, reg)
            cv.stamp(rx, face_y + 1, EYE_BLINK, {'L': 'lash'}, reg, flip=True)
        elif expr == 'hurt':
            cv.stamp(lx + 1, face_y, EYE_HURT_L, {'L': 'lash'}, reg)
            cv.stamp(rx, face_y, EYE_HURT_R, {'L': 'lash'}, reg)
        elif expr == 'land':
            cv.rect(lx + 1, face_y + 2, 4, 1, 'lash', reg)
            cv.rect(lx + 1, face_y + 3, 4, 1, 'se_d' if not is_jose else 'je_d', reg)
            cv.rect(rx, face_y + 2, 4, 1, 'lash', reg)
            cv.rect(rx, face_y + 3, 4, 1, 'se_d' if not is_jose else 'je_d', reg)
        else:
            cv.stamp(lx, face_y, eye_tpl, eye_cmap, reg, flip=False)
            cv.stamp(rx, face_y, eye_tpl, eye_cmap, reg, flip=True)
            cv.set(rx + 1, face_y + 1, 'eye_w', reg)
            cv.set(rx + 1, face_y + 2, 'eye_w', reg)
            if not is_jose:
                cv.set(rx + 4, face_y + 1, 'se_d', reg)
                cv.set(rx + 4, face_y + 2, 'se_m', reg)
            else:
                cv.set(rx + 3, face_y + 1, 'je_d', reg)
                cv.set(rx + 3, face_y + 2, 'je_m', reg)

        brow_k = 'brow_j' if is_jose else 'brow_s'
        by = face_y - 2
        cv.line(lx + 1, by, lx + 4, by, brow_k, reg)
        cv.line(rx + 1, by, rx + 4, by, brow_k, reg)
        cv.rect(lx - 1, face_y + 6, 3, 2, blush_k, reg)
        cv.rect(rx + 3, face_y + 6, 3, 2, blush_k, reg)

        if is_jose:
            cv.rect(cx - 1, face_y + 4, 2, 1, 'jnose', reg)
        if expr in ('hurt', 'jump'):
            cv.rect(cx - 1, face_y + 6, 2, 2, 'mouth_o', reg)
            if expr == 'jump':
                cv.set(cx - 1, face_y + 6, 'mouth', reg)
        else:
            cv.line(cx - 1, face_y + 6, cx, face_y + 6, 'mouth', reg)
            if is_jose:
                cv.set(cx - 2, face_y + 5, 'mouth', reg)
                cv.set(cx + 1, face_y + 5, 'mouth', reg)
    else:
        lx = cx - 3
        rx = cx + 5
        if expr == 'blink':
            cv.stamp(lx, face_y + 1, EYE_BLINK, {'L': 'lash'}, reg)
            cv.rect(rx, face_y + 3, 3, 1, 'lash', reg)
        elif expr == 'hurt':
            cv.stamp(lx, face_y, EYE_HURT_L, {'L': 'lash'}, reg)
            cv.stamp(rx - 1, face_y, EYE_HURT_R, {'L': 'lash'}, reg)
        elif expr == 'land':
            cv.rect(lx + 1, face_y + 2, 4, 1, 'lash', reg)
            cv.rect(lx + 1, face_y + 3, 4, 1, 'se_d' if not is_jose else 'je_d', reg)
            cv.rect(rx, face_y + 2, 3, 1, 'lash', reg)
            cv.rect(rx, face_y + 3, 3, 1, 'se_d' if not is_jose else 'je_d', reg)
        else:
            cv.stamp(lx, face_y, eye_tpl, eye_cmap, reg, flip=False)
            far_tpl = [r[:-1] for r in eye_tpl]
            cv.stamp(rx, face_y, far_tpl, eye_cmap, reg, flip=False)
        brow_k = 'brow_j' if is_jose else 'brow_s'
        by = face_y - 2
        cv.line(lx + 1, by, lx + 4, by, brow_k, reg)
        cv.line(rx, by, rx + 2, by, brow_k, reg)
        cv.rect(lx - 1, face_y + 6, 3, 2, blush_k, reg)
        cv.rect(rx + 2, face_y + 6, 2, 2, blush_k, reg)
        if is_jose:
            cv.rect(cx + 3, face_y + 4, 2, 1, 'jnose', reg)
        if expr in ('hurt', 'jump'):
            cv.rect(cx + 2, face_y + 6, 2, 2, 'mouth_o', reg)
        else:
            cv.line(cx + 2, face_y + 6, cx + 3, face_y + 6, 'mouth', reg)


# ================= SAKURA =================
def draw_sakura_head(cv, cx, hy, view='front', expr='normal', hair_sway=0):
    if view != 'back':
        fx = cx + (2 if view == 'side' else 0)
        cv.ellipse(fx, hy + 13, 10.5, 9.5, 'sk1', 'skin', flat_bottom=1)
        cv.ellipse(fx, hy + 8, 9, 4, 'sk0', 'skin')
        cv.ellipse(fx, hy + 14, 9.5, 8, 'sk1', 'skin', flat_bottom=1)
        cv.rect(fx - 5, hy + 12, 3, 2, 'sk2', 'skin')
        if view == 'side':
            cv.rect(cx - 10, hy + 13, 2, 4, 'sk0', 'skin')
            cv.set(cx - 9, hy + 14, 'sk1', 'skin')

    if view == 'back':
        # Cabelo de costas com caimento natural (pontas suaves em V/curva e mais leve nos ombros)
        cv.ellipse(cx, hy + 10, 12.5, 10.0, 'sh1', 'shair')
        cv.ellipse(cx, hy + 15, 11.5, 6.5, 'sh1', 'shair')
        # Mechas caídas nos ombros com pontas em camadas
        for ox, tip_h in ((-9, 2), (-6, 3), (-3, 4), (0, 4), (3, 4), (6, 3), (9, 2)):
            cv.rect(cx + ox - 1 + hair_sway, hy + 18, 3, tip_h, 'sh0', 'shair')
        cv.auto_shade_light('shair', 'sh0', 'sh1', 'sh2')
        cv.line(cx - 7, hy + 5, cx + 5, hy + 5, 'sh3', 'shair')
        cv.line(cx - 8, hy + 6, cx + 3, hy + 6, 'sh2', 'shair')
        for mx in (-6, -2, 2, 6):
            cv.line(cx + mx, hy + 9, cx + mx + hair_sway, hy + 20, 'sh0', 'shair')
        cv.stamp(cx - 10, hy + 4, FLOWER_STAMP, {'P': 'fl0', 'L': 'fl1', 'C': 'flc'}, 'flower')
        return

    hx = cx - 1 if view == 'side' else cx
    if view == 'front':
        cv.ellipse(hx, hy + 17, 12.5, 8.5, 'sh0', 'shair')
    else:
        cv.ellipse(hx - 2 + hair_sway, hy + 17, 12.0, 9.0, 'sh0', 'shair')
        cv.ellipse(hx - 4 + hair_sway, hy + 21, 8.0, 5.0, 'sh0', 'shair')
        cv.line(hx - 10 + hair_sway, hy + 15, hx - 10 + hair_sway, hy + 24, 'sh1', 'shair')

    cv.ellipse(hx, hy + 7, 13.0, 8.5, 'sh1', 'shair')
    fx = cx + (2 if view == 'side' else 0)
    cv.ellipse(fx, hy + 14, 9.5, 8.2, 'sk1', 'skin', flat_bottom=1)
    cv.rect(fx - 5, hy + 10, 10, 3, 'sk0', 'skin')
    cv.rect(fx - 6, hy + 12, 12, 8, 'sk1', 'skin')

    if view == 'front':
        cv.rect(cx - 12, hy + 9, 4, 14, 'sh1', 'shair')
        cv.rect(cx - 11, hy + 21, 2, 3, 'sh0', 'shair')
        cv.rect(cx + 9, hy + 9, 4, 14, 'sh1', 'shair')
        cv.rect(cx + 10, hy + 21, 2, 3, 'sh0', 'shair')
    else:
        cv.rect(cx - 12, hy + 9, 5, 15, 'sh1', 'shair')
        cv.rect(cx - 11, hy + 22, 3, 4, 'sh0', 'shair')
        cv.rect(cx + 10, hy + 9, 3, 10, 'sh1', 'shair')
        cv.rect(cx + 10, hy + 18, 2, 3, 'sh0', 'shair')

    bangs_cx = fx
    cv.rect(bangs_cx - 9, hy + 6, 18, 4, 'sh1', 'shair')
    for bx, bh in ((-8, 4), (-5, 3), (-2, 4), (1, 3), (4, 4), (7, 4)):
        cv.rect(bangs_cx + bx, hy + 9, 2, bh, 'sh1', 'shair')
        cv.set(bangs_cx + bx, hy + 9 + bh, 'sh0', 'shair')

    cv.line(hx - 8, hy + 4, hx + 4, hy + 4, 'sh2', 'shair')
    cv.line(hx - 6, hy + 3, hx + 2, hy + 3, 'sh3', 'shair')
    cv.line(hx - 9, hy + 5, hx - 5, hy + 5, 'sh3', 'shair')
    cv.line(hx + 2, hy + 5, hx + 6, hy + 5, 'sh2', 'shair')
    cv.set(hx, hy - 1, 'sh1', 'shair')
    cv.set(hx + 1, hy - 2, 'sh2', 'shair')

    draw_face_details(cv, cx, hy + 13, expr=expr, side=(view == 'side'), is_jose=False)

    fl_x = cx + (7 if view == 'front' else 5)
    cv.stamp(fl_x, hy + 4, FLOWER_STAMP, {'P': 'fl0', 'L': 'fl1', 'C': 'flc'}, 'flower')


def build_sakura_frame(pose='idle', fidx=0):
    cv = PixelCanvas()
    bob = 0
    hy = 9
    body_y = 35
    lean = 0
    hair_sway = 0
    expr = 'normal'

    if pose in ('idle', 'down'):
        if fidx == 1:
            expr = 'blink'
            bob = 1
    elif pose == 'up':
        if fidx == 1:
            bob = 1
    elif pose in ('walkDown', 'walkUp'):
        bob = -1 if fidx in (1, 3) else 0
    elif pose == 'walk':
        bob = -1 if fidx in (1, 3) else 0
        hair_sway = -1 if fidx in (0, 2) else 0
    elif pose == 'run':
        bob = -1 if fidx in (1, 3) else 0
        lean = 1
        hair_sway = -2
    elif pose == 'jump':
        bob = -2
        hair_sway = -1
        expr = 'jump'
    elif pose == 'fall':
        bob = -1
        hair_sway = -1
    elif pose == 'land':
        bob = 4
        expr = 'land'
    elif pose == 'hurt':
        lean = -1
        bob = 1
        expr = 'hurt'

    view = 'front' if pose in ('down', 'walkDown') else 'back' if pose in ('up', 'walkUp') else 'side'
    ty = body_y + bob
    tcx = CX + lean

    def draw_foot(fx, fy, lift=0, show_sole=False):
        fy = fy - lift
        cv.rect(fx - 2, fy - 5, 4, 3, 'km2', 'kimono')
        cv.rect(fx - 2, fy - 5, 1, 3, 'km1', 'kimono')
        cv.rect(fx - 2, fy - 2, 5, 2, 'zr1', 'zori')
        cv.rect(fx - 2, fy - 1, 5, 1, 'zr0', 'zori')
        if show_sole:
            cv.rect(fx - 2, fy - 2, 5, 2, 'zr0', 'zori')
        else:
            cv.set(fx, fy - 3, 'ob1', 'obi')
            cv.set(fx + 1, fy - 2, 'ob1', 'obi')

    if pose in ('down', 'up'):
        draw_foot(tcx - 4, BY, 0)
        draw_foot(tcx + 3, BY, 0)
    elif pose in ('walkDown', 'walkUp'):
        l_up = 2 if fidx == 0 else 0
        r_up = 2 if fidx == 2 else 0
        draw_foot(tcx - 4, BY, l_up, show_sole=(view == 'back' and l_up > 0))
        draw_foot(tcx + 3, BY, r_up, show_sole=(view == 'back' and r_up > 0))
    elif pose == 'idle':
        draw_foot(tcx - 3, BY, 0)
        draw_foot(tcx + 2, BY, 0)
    elif pose in ('walk', 'run'):
        spread = 4 if pose == 'walk' else 6
        if fidx == 0:
            draw_foot(tcx - spread, BY, 1)
            draw_foot(tcx + spread - 1, BY, 0)
        elif fidx == 1:
            draw_foot(tcx - 1, BY, 0)
            draw_foot(tcx + 2, BY, 2)
        elif fidx == 2:
            draw_foot(tcx + spread - 1, BY, 1)
            draw_foot(tcx - spread, BY, 0)
        else:
            draw_foot(tcx + 1, BY, 0)
            draw_foot(tcx - 2, BY, 2)
    elif pose == 'jump':
        draw_foot(tcx - 4, BY - 2, 2)
        draw_foot(tcx + 4, BY - 4, 3)
    elif pose == 'fall':
        draw_foot(tcx - 4, BY - 1, 0)
        draw_foot(tcx + 3, BY - 2, 1)
    elif pose == 'land':
        draw_foot(tcx - 5, BY, 0)
        draw_foot(tcx + 4, BY, 0)
    elif pose == 'hurt':
        draw_foot(tcx - 4, BY, 1)
        draw_foot(tcx + 3, BY, 0)

    # Manga de trás no perfil antes do tronco
    def draw_sleeve(sx, sy, swing=0, shade_back=False):
        sy = sy + swing
        c_main = 'km0' if shade_back else 'km1'
        c_hi = 'km1' if shade_back else 'km2'
        cv.rounded_box(sx - 2, sy, sx + 3, sy + 11, c_main, 'kimono')
        cv.rect(sx - 2, sy + 7, 5, 4, 'km0', 'kimono')
        cv.rect(sx - 1, sy + 1, 2, 6, c_hi, 'kimono')
        cv.rect(sx - 1, sy + 10, 3, 1, 'ob0', 'obi')
        cv.rect(sx - 1, sy + 11, 3, 3, 'sk0' if shade_back else 'sk1', 'skin')
        if not shade_back:
            cv.set(sx, sy + 11, 'sk2', 'skin')

    if view == 'side' and pose in ('idle', 'walk', 'run', 'land'):
        sw_back = -2 if (pose in ('walk', 'run') and fidx == 0) else (2 if (pose in ('walk', 'run') and fidx == 2) else 0)
        draw_sleeve(tcx + 6, ty + 1, swing=sw_back, shade_back=True)

    # Saia do Quimono
    skirt_top = ty + 10
    skirt_bot = BY - 4 - (2 if pose in ('jump', 'fall') else 0)
    flare = 3 if pose == 'land' else (1 if pose in ('walk', 'run') else 0)
    for y in range(skirt_top, skirt_bot + 1):
        t = (y - skirt_top) / max(1, skirt_bot - skirt_top)
        half_w = int(round(7 + t * (3 + flare)))
        for x in range(tcx - half_w, tcx + half_w + 1):
            col = 'km2' if x < tcx - 2 else ('km0' if x > tcx + half_w - 3 else 'km1')
            if y >= skirt_bot - 1:
                col = 'km0'
            cv.set(x, y, col, 'kimono')
    if view != 'back':
        cv.line(tcx + 1, skirt_top + 1, tcx + 3, skirt_bot - 1, 'km0', 'kimono')
    else:
        cv.line(tcx, skirt_top + 2, tcx, skirt_bot - 1, 'km0', 'kimono')

    # Tronco + Gola
    cv.rounded_box(tcx - 7, ty, tcx + 7, ty + 10, 'km1', 'kimono')
    cv.rect(tcx - 6, ty + 1, 4, 6, 'km2', 'kimono')
    cv.rect(tcx + 4, ty + 1, 3, 7, 'km0', 'kimono')
    if view != 'back':
        gx = tcx + (1 if view == 'side' else 0)
        cv.rect(gx - 2, ty - 2, 4, 3, 'sk1', 'skin')
        cv.line(gx - 3, ty, gx + 1, ty + 4, 'ob1', 'obi')
        cv.line(gx + 3, ty, gx, ty + 3, 'ob1', 'obi')
        cv.line(gx - 4, ty + 1, gx, ty + 5, 'km2', 'kimono')
        cv.line(gx + 4, ty + 1, gx + 1, ty + 4, 'km2', 'kimono')
    else:
        cv.rect(tcx - 2, ty - 2, 4, 2, 'sk1', 'skin')
        cv.rect(tcx - 3, ty, 6, 2, 'ob1', 'obi')

    # Obi + Laço Taiko
    obi_y = ty + 6
    cv.rect(tcx - 7, obi_y, 15, 5, 'ob1', 'obi')
    cv.rect(tcx - 7, obi_y, 15, 1, 'ob2', 'obi')
    cv.rect(tcx - 7, obi_y + 4, 15, 1, 'ob0', 'obi')
    cv.rect(tcx - 7, obi_y + 2, 15, 1, 'gd1', 'gold')
    if view != 'back':
        bx = tcx + (1 if view == 'side' else 0)
        cv.stamp(bx - 1, obi_y + 1, SUN_SMALL, {'G': 'gd0', 'Y': 'gd2'}, 'gold')
    else:
        cv.rounded_box(tcx - 5, obi_y - 2, tcx + 5, obi_y + 6, 'ob1', 'obi')
        cv.rect(tcx - 4, obi_y - 1, 8, 1, 'ob2', 'obi')
        cv.rect(tcx - 4, obi_y + 5, 8, 1, 'ob0', 'obi')
        cv.rect(tcx - 5, obi_y + 2, 11, 1, 'gd1', 'gold')
        cv.rect(tcx - 1, obi_y + 1, 3, 3, 'gd2', 'gold')

    # Mangas frontais/laterais (sem cobrir o centro do quimono/obi no jump/fall/hurt!)
    def draw_draped_wing_sleeve(sx, sy, dir_s, lift_y):
        # Braço erguido diagonalmente para fora + dobra pendente da manga de quimono
        for k in range(5):
            px = sx + dir_s * k
            py = sy - (k * lift_y) // 4
            hang = 5 - k // 2
            cv.rect(px - 1, py, 3, hang, 'km1', 'kimono')
            cv.set(px, py, 'km2', 'kimono')
            cv.set(px, py + hang - 1, 'km0', 'kimono')
        cv.rect(sx + dir_s * 5 - 1, sy - lift_y - 1, 3, 3, 'sk1', 'skin')

    if pose == 'jump':
        draw_draped_wing_sleeve(tcx - 8, ty + 1, -1, 4)
        draw_draped_wing_sleeve(tcx + 8, ty + 1, 1, 5)
    elif pose == 'fall':
        draw_draped_wing_sleeve(tcx - 8, ty + 1, -1, 3)
        draw_draped_wing_sleeve(tcx + 8, ty + 1, 1, 3)
    elif pose == 'hurt':
        # Braços recolhidos lateralmente em susto, mantendo o obi livre
        draw_sleeve(tcx - 9, ty, swing=-2)
        draw_sleeve(tcx + 8, ty, swing=-1)
    elif pose == 'land':
        draw_sleeve(tcx - 8, ty + 1, swing=0)
        draw_sleeve(tcx - 5, ty + 1, swing=1)
    elif view == 'side':
        sw = 2 if (pose in ('walk', 'run') and fidx == 0) else (-2 if (pose in ('walk', 'run') and fidx == 2) else 0)
        # Manga próxima no ombro esquerdo/central balançando com o passo
        draw_sleeve(tcx - 5 + (1 if sw > 0 else -1 if sw < 0 else 0), ty + 1, swing=sw)
    else:
        sw_l = 1 if (pose in ('walkDown', 'walkUp') and fidx == 0) else (-1 if (pose in ('walkDown', 'walkUp') and fidx == 2) else 0)
        draw_sleeve(tcx - 9, ty + 1, swing=sw_l)
        draw_sleeve(tcx + 8, ty + 1, swing=-sw_l)

    draw_sakura_head(cv, tcx, hy + bob, view=view, expr=expr, hair_sway=hair_sway)
    return cv


# ================= JOSÉ =================
def draw_jose_hat_and_head(cv, cx, hy, view='front', expr='normal', tassel_sway=0):
    if view != 'back':
        fx = cx + (2 if view == 'side' else 0)
        cv.ellipse(fx, hy + 17, 10.5, 9.0, 'jk1', 'jskin', flat_bottom=1)
        cv.ellipse(fx, hy + 11, 9.5, 4, 'jk0', 'jskin')
        cv.ellipse(fx, hy + 18, 9.5, 7.5, 'jk1', 'jskin', flat_bottom=1)
        cv.rect(fx - 5, hy + 16, 3, 2, 'jk2', 'jskin')
        if view == 'front':
            cv.rect(fx - 11, hy + 16, 2, 4, 'jk0', 'jskin')
            cv.rect(fx + 10, hy + 16, 2, 4, 'jk0', 'jskin')
        else:
            cv.rect(cx - 10, hy + 16, 2, 4, 'jk0', 'jskin')
            cv.set(cx - 9, hy + 17, 'jk1', 'jskin')

    if view == 'back':
        cv.rect(cx - 10, hy + 16, 2, 4, 'jk0', 'jskin')
        cv.rect(cx + 9, hy + 16, 2, 4, 'jk0', 'jskin')
        cv.rect(cx - 3, hy + 23, 6, 4, 'jk0', 'jskin')
        cv.rounded_box(cx - 9, hy + 11, cx + 9, hy + 24, 'jh1', 'jhair')
        cv.auto_shade_light('jhair', 'jh0', 'jh1', 'jh2')
        for mx in (-6, -2, 2, 6):
            cv.line(cx + mx, hy + 14, cx + mx, hy + 23, 'jh0', 'jhair')
    else:
        fx = cx + (2 if view == 'side' else 0)
        cv.rect(fx - 10, hy + 11, 3, 7, 'jh0', 'jhair')
        if view == 'front':
            cv.rect(fx + 8, hy + 11, 3, 7, 'jh0', 'jhair')
        else:
            cv.rect(fx + 8, hy + 11, 2, 5, 'jh0', 'jhair')
        cv.rect(fx - 9, hy + 9, 18, 3, 'jh1', 'jhair')
        for bx, bh in ((-7, 2), (-3, 3), (0, 2), (3, 3), (6, 2)):
            cv.rect(fx + bx, hy + 11, 2, bh, 'jh1', 'jhair')
            cv.set(fx + bx, hy + 11 + bh, 'jh0', 'jhair')
        cv.line(fx - 5, hy + 9, fx + 4, hy + 9, 'jh2', 'jhair')
        draw_face_details(cv, cx, hy + 16, expr=expr, side=(view == 'side'), is_jose=True)

    # Chapéu de Couro
    hcx = cx + (1 if view == 'side' else 0)
    cv.ellipse(hcx, hy + 6, 10.5, 6.5, 'ht1', 'hat')
    cv.ellipse(hcx - 2, hy + 4, 6.5, 3.5, 'ht2', 'hat')
    cv.line(hcx - 6, hy + 2, hcx + 2, hy + 2, 'ht3', 'hat')

    for dx in range(-15, 16):
        t = abs(dx) / 15.0
        brim_y = int(round(hy + 9 - (t * t) * 4))
        brim_h = 4 if abs(dx) < 10 else 3
        for dy in range(brim_h):
            col = 'ht2' if dy == 0 else ('ht0' if dy == brim_h - 1 else 'ht1')
            if abs(dx) > 11 and dy == 0:
                col = 'ht3'
            cv.set(hcx + dx, brim_y + dy, col, 'hat')

    for dx in range(-12, 13, 3):
        t = abs(dx) / 15.0
        sy = int(round(hy + 10 - (t * t) * 4))
        cv.set(hcx + dx, sy, 'ht3', 'hat')

    if view != 'back':
        sx = hcx + (2 if view == 'side' else 0)
        cv.stamp(sx - 3, hy + 2, SUN_EMBLEM, {'G': 'gd0', 'Y': 'gd1', 'L': 'gd2', 'W': 'sr2'}, 'gold')

    for side_s in (-1, 1):
        tx = hcx + side_s * 14 + tassel_sway
        ty0 = hy + 9
        cv.line(hcx + side_s * 14, ty0, tx, ty0 + 4, 'ts1', 'tassel')
        cv.rect(tx - 1, ty0 + 4, 3, 4, 'ts1', 'tassel')
        cv.rect(tx, ty0 + 4, 1, 3, 'ts2', 'tassel')
        cv.rect(tx - 1, ty0 + 7, 3, 1, 'ts0', 'tassel')


def build_jose_frame(pose='idle', fidx=0):
    cv = PixelCanvas()
    bob = 0
    hy = 6
    body_y = 35
    lean = 0
    tassel_sway = 0
    expr = 'normal'

    if pose in ('idle', 'down'):
        if fidx == 1:
            expr = 'blink'
            bob = 1
    elif pose == 'up':
        if fidx == 1:
            bob = 1
    elif pose in ('walkDown', 'walkUp'):
        bob = -1 if fidx in (1, 3) else 0
    elif pose == 'walk':
        bob = -1 if fidx in (1, 3) else 0
        tassel_sway = -1 if fidx in (0, 2) else 0
    elif pose == 'run':
        bob = -1 if fidx in (1, 3) else 0
        lean = 1
        tassel_sway = -2
    elif pose == 'jump':
        bob = -2
        tassel_sway = -1
        expr = 'jump'
    elif pose == 'fall':
        bob = -1
        tassel_sway = -1
    elif pose == 'land':
        bob = 4
        expr = 'land'
    elif pose == 'hurt':
        lean = -1
        bob = 1
        expr = 'hurt'

    view = 'front' if pose in ('down', 'walkDown') else 'back' if pose in ('up', 'walkUp') else 'side'
    ty = body_y + bob
    tcx = CX + lean

    def draw_boot(fx, fy_bot, dir_side=False, back_shade=False):
        c0 = 'bt0'
        c1 = 'bt0' if back_shade else 'bt1'
        c2 = 'bt1' if back_shade else 'bt2'
        cv.rect(fx - 2, fy_bot - 6, 5, 6, c1, 'boot')
        cv.rect(fx - 2, fy_bot - 6, 5, 1, c2, 'boot')
        cv.rect(fx - 2, fy_bot - 2, 6 if dir_side else 5, 2, c0, 'boot')
        cv.set(fx - 1, fy_bot - 3, c2, 'boot')

    def draw_angled_leg(hip_x, hip_y, foot_x, foot_bot, back_shade=False):
        c_mid = 'pt0' if back_shade else 'pt1'
        c_hi = 'pt1' if back_shade else 'pt2'
        c_dark = 'pt0'
        cv.limb(hip_x, hip_y, foot_x, foot_bot - 5, 5, c_mid, c_hi, c_dark, 'pants')
        draw_boot(foot_x, foot_bot, dir_side=(view == 'side'), back_shade=back_shade)

    leg_top = ty + 11
    # Quadril unificado ligando cinto às duas pernas (evita pernas soltas!)
    cv.rect(tcx - 6, leg_top, 13, 4, 'pt1', 'pants')
    cv.rect(tcx - 6, leg_top, 4, 3, 'pt2', 'pants')
    cv.rect(tcx + 3, leg_top, 4, 4, 'pt0', 'pants')

    if pose in ('down', 'up'):
        draw_angled_leg(tcx - 4, leg_top + 2, tcx - 4, BY)
        draw_angled_leg(tcx + 3, leg_top + 2, tcx + 3, BY)
    elif pose in ('walkDown', 'walkUp'):
        draw_angled_leg(tcx - 4, leg_top + 2, tcx - 4, BY - (2 if fidx == 0 else 0))
        draw_angled_leg(tcx + 3, leg_top + 2, tcx + 3, BY - (2 if fidx == 2 else 0))
    elif pose == 'idle':
        draw_angled_leg(tcx + 2, leg_top + 2, tcx + 3, BY, back_shade=True)
        draw_angled_leg(tcx - 3, leg_top + 2, tcx - 3, BY, back_shade=False)
    elif pose in ('walk', 'run'):
        sp = 5 if pose == 'walk' else 7
        if fidx == 0:
            draw_angled_leg(tcx + 2, leg_top + 2, tcx + sp, BY, back_shade=True)
            draw_angled_leg(tcx - 2, leg_top + 2, tcx - sp, BY - 1, back_shade=False)
        elif fidx == 1:
            draw_angled_leg(tcx + 2, leg_top + 2, tcx + 2, BY - 2, back_shade=True)
            draw_angled_leg(tcx - 2, leg_top + 2, tcx - 1, BY, back_shade=False)
        elif fidx == 2:
            draw_angled_leg(tcx - 2, leg_top + 2, tcx - sp, BY, back_shade=True)
            draw_angled_leg(tcx + 2, leg_top + 2, tcx + sp, BY - 1, back_shade=False)
        else:
            draw_angled_leg(tcx - 2, leg_top + 2, tcx - 2, BY - 2, back_shade=True)
            draw_angled_leg(tcx + 2, leg_top + 2, tcx + 1, BY, back_shade=False)
    elif pose == 'jump':
        draw_angled_leg(tcx - 3, leg_top + 2, tcx - 5, BY - 1, back_shade=True)
        draw_angled_leg(tcx + 2, leg_top + 2, tcx + 5, BY - 5, back_shade=False)
    elif pose == 'fall':
        draw_angled_leg(tcx - 3, leg_top + 2, tcx - 5, BY - 1, back_shade=True)
        draw_angled_leg(tcx + 2, leg_top + 2, tcx + 4, BY - 3, back_shade=False)
    elif pose == 'land':
        draw_angled_leg(tcx + 2, leg_top + 2, tcx + 5, BY, back_shade=True)
        draw_angled_leg(tcx - 3, leg_top + 2, tcx - 5, BY, back_shade=False)
    elif pose == 'hurt':
        draw_angled_leg(tcx + 2, leg_top + 2, tcx + 4, BY, back_shade=True)
        draw_angled_leg(tcx - 3, leg_top + 2, tcx - 5, BY - 1, back_shade=False)

    # Braço distante (lado direito no perfil) atrás do tronco
    def draw_arm(ax, ay, swing=0, back_shade=False):
        ay = ay + swing
        cv.rect(ax - 1, ay, 4, 5, 'sr0' if back_shade else 'sr1', 'shirt')
        if not back_shade:
            cv.rect(ax - 1, ay, 2, 4, 'sr2', 'shirt')
        cv.rect(ax - 1, ay + 5, 3, 5, 'jk0' if back_shade else 'jk1', 'jskin')
        if not back_shade:
            cv.set(ax, ay + 9, 'jk2', 'jskin')

    if view == 'side' and pose in ('idle', 'walk', 'run', 'land'):
        sw_back = -2 if (pose in ('walk', 'run') and fidx == 0) else (2 if (pose in ('walk', 'run') and fidx == 2) else 0)
        draw_arm(tcx + 6, ty + 1, swing=sw_back, back_shade=True)

    # Camisa, suspensórios e cinto
    cv.rounded_box(tcx - 7, ty, tcx + 7, ty + 11, 'sr1', 'shirt')
    cv.rect(tcx - 6, ty + 1, 5, 7, 'sr2', 'shirt')
    cv.rect(tcx + 3, ty + 1, 4, 8, 'sr0', 'shirt')

    cv.rect(tcx - 4, ty + 1, 2, 9, 'st1', 'strap')
    cv.rect(tcx - 4, ty + 1, 1, 8, 'st2', 'strap')
    cv.rect(tcx + 3, ty + 1, 2, 9, 'st1', 'strap')
    cv.rect(tcx + 3, ty + 1, 1, 8, 'st2', 'strap')

    cv.rect(tcx - 7, ty + 9, 15, 3, 'st0', 'strap')
    cv.rect(tcx - 7, ty + 9, 15, 1, 'st1', 'strap')
    if view != 'back':
        bx = tcx + (1 if view == 'side' else 0)
        cv.rect(bx - 2, ty + 9, 4, 3, 'gd1', 'gold')
        cv.set(bx - 1, ty + 10, 'gd2', 'gold')
        cv.set(bx, ty + 10, 'st0', 'strap')

    if view != 'back':
        nx = tcx + (1 if view == 'side' else 0)
        cv.rect(nx - 4, ty - 1, 8, 3, 'sc1', 'scarf')
        cv.rect(nx - 3, ty - 1, 6, 1, 'sc2', 'scarf')
        cv.rect(nx - 2, ty + 2, 4, 2, 'sc0', 'scarf')
        cv.rect(nx - 3, ty + 3, 2, 3, 'sc1', 'scarf')
        cv.rect(nx + 1, ty + 3, 2, 4, 'sc1', 'scarf')
        cv.set(nx + 1, ty + 5, 'sc0', 'scarf')
    else:
        cv.rect(tcx - 5, ty - 1, 10, 3, 'sc1', 'scarf')
        cv.rect(tcx - 4, ty - 1, 8, 1, 'sc2', 'scarf')
        cv.rect(tcx - 2, ty + 2, 4, 2, 'sc0', 'scarf')

    if pose == 'jump':
        for k in range(5):
            cv.rect(tcx + 6 + k, ty + 2 - k, 3, 3, 'sr1' if k < 3 else 'jk1', 'shirt' if k < 3 else 'jskin')
            cv.rect(tcx - 8 - k, ty + 3 - k // 2, 3, 3, 'sr1' if k < 3 else 'jk1', 'shirt' if k < 3 else 'jskin')
    elif pose == 'fall':
        for s in (-1, 1):
            for k in range(5):
                px = tcx + s * (7 + k)
                py = ty + 2 - k
                cv.rect(px - 1, py, 3, 3, 'sr1' if k < 3 else 'jk1', 'shirt' if k < 3 else 'jskin')
    elif pose == 'hurt':
        draw_arm(tcx - 9, ty, swing=-2)
        draw_arm(tcx + 7, ty, swing=-1)
    elif pose == 'land':
        draw_arm(tcx - 7, ty + 1, swing=1)
    elif view == 'side':
        sw = 2 if (pose in ('walk', 'run') and fidx == 0) else (-2 if (pose in ('walk', 'run') and fidx == 2) else 0)
        draw_arm(tcx - 6 + (1 if sw > 0 else -1 if sw < 0 else 0), ty + 1, swing=sw)
    else:
        sw_l = 1 if (pose in ('walkDown', 'walkUp') and fidx == 0) else (-1 if (pose in ('walkDown', 'walkUp') and fidx == 2) else 0)
        draw_arm(tcx - 9, ty + 1, swing=sw_l)
        draw_arm(tcx + 7, ty + 1, swing=-sw_l)

    draw_jose_hat_and_head(cv, tcx, hy + bob, view=view, expr=expr, tassel_sway=tassel_sway)
    return cv


def pack_atlas(items, pad=8, max_w=1024):
    x, y = pad, pad
    row_h = 0
    placed = []
    for item in items:
        im = item['im']
        w, h = im.size
        if x + w + pad > max_w:
            x = pad
            y += row_h + pad
            row_h = 0
        placed.append((x, y, item))
        x += w + pad
        row_h = max(row_h, h)
    H = y + row_h + pad
    atlas = Image.new('RGBA', (max_w, H), (0, 0, 0, 0))
    for px, py, item in placed:
        atlas.paste(item['im'], (px, py))
        item['rect'] = (px, py, item['im'].width, item['im'].height)
    return atlas, placed


def main():
    main_items = []
    jump_items = []
    back_items = []

    walk_meta = [
        dict(dur=1.1, bob=0, step=True),
        dict(dur=0.85, bob=-1, step=False),
        dict(dur=1.1, bob=0, step=True),
        dict(dur=0.85, bob=-1, step=False),
    ]
    run_meta = [
        dict(dur=0.8, bob=0, step=True),
        dict(dur=0.65, bob=-1, step=False),
        dict(dur=0.8, bob=0, step=True),
        dict(dur=0.65, bob=-1, step=False),
    ]

    specs = [
        ('idle', 2, 'main', [{}, {}]),
        ('walk', 4, 'main', walk_meta),
        ('run', 4, 'main', run_meta),
        ('down', 2, 'main', [{}, {}]),
        ('walkDown', 4, 'main', walk_meta),
        ('hurt', 1, 'main', [{}]),
        ('jump', 1, 'jump', [{'img': 'jump'}]),
        ('fall', 1, 'jump', [{'img': 'jump'}]),
        ('land', 1, 'jump', [{'img': 'jump'}]),
        ('up', 2, 'back', [{'img': 'back'}, {'img': 'back'}]),
        ('walkUp', 4, 'back', [dict(m, img='back') for m in walk_meta]),
    ]

    anims = {'female': {}, 'male': {}}
    for char_key, builder in (('female', build_sakura_frame), ('male', build_jose_frame)):
        for anim_name, count, target, metas in specs:
            anims[char_key][anim_name] = []
            for idx in range(count):
                cv = builder(anim_name, idx)
                im, ax = cv.to_image(scale=SCALE, trim=True)
                entry = {
                    'char': char_key,
                    'anim': anim_name,
                    'idx': idx,
                    'im': im,
                    'ax': ax,
                    'meta': metas[idx],
                }
                if target == 'main':
                    main_items.append(entry)
                elif target == 'jump':
                    jump_items.append(entry)
                else:
                    back_items.append(entry)
                anims[char_key][anim_name].append(entry)

    atlas_main, _ = pack_atlas(main_items)
    atlas_jump, _ = pack_atlas(jump_items)
    atlas_back, _ = pack_atlas(back_items)

    atlas_main.save(OUT_MAIN, optimize=True)
    atlas_jump.save(OUT_JUMP, optimize=True)
    atlas_back.save(OUT_BACK, optimize=True)

    preview_cols = 8
    cell_w, cell_h = 176, 268
    all_entries = [e for ck in ('female', 'male') for an, cnt, _, _ in specs for e in anims[ck][an]]
    rows = (len(all_entries) + preview_cols - 1) // preview_cols
    prev = Image.new('RGBA', (preview_cols * cell_w + 32, rows * cell_h + 32), (249, 212, 218, 255))
    draw = ImageDraw.Draw(prev)
    for i, e in enumerate(all_entries):
        c = i % preview_cols
        r = i // preview_cols
        bx = 16 + c * cell_w
        by = 16 + r * cell_h
        im2 = e['im'].resize((e['im'].width * 2, e['im'].height * 2), Image.NEAREST)
        px = bx + (cell_w - im2.width) // 2
        py = by + cell_h - 28 - im2.height
        prev.paste(im2, (px, py), im2)
        label = f"{'S' if e['char']=='female' else 'J'}:{e['anim']}[{e['idx']}]"
        draw.text((bx + 8, by + cell_h - 20), label, fill=(90, 35, 55, 255))
    os.makedirs(os.path.dirname(OUT_PREVIEW), exist_ok=True)
    prev.save(OUT_PREVIEW, optimize=True)

    out_js = {}
    for ck in ('male', 'female'):
        out_js[ck] = {}
        for an, _, _, _ in specs:
            lst = []
            for e in anims[ck][an]:
                x, y, w, h = e['rect']
                obj = {'x': x, 'y': y, 'w': w, 'h': h, 'ax': e['ax']}
                obj.update(e['meta'])
                lst.append(obj)
            out_js[ck][an] = lst
    print('CHAR_ANIMS_HEROES =', json.dumps(out_js, separators=(',', ': ')))
    print(f'Saved: {OUT_MAIN} {atlas_main.size}, {OUT_JUMP} {atlas_jump.size}, {OUT_BACK} {atlas_back.size}')
    print(f'Preview: {OUT_PREVIEW} {prev.size}')


if __name__ == '__main__':
    main()
