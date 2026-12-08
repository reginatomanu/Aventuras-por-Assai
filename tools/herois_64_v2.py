"""Redução dos heróis, versão 2 (mais firme na animação).

Diferenças para preview_herois_64.py:
- alinhamento horizontal pelo centro da cabeça (topo do boneco), não pela caixa inteira: braço e perna
  balançando não empurram mais o corpo para os lados;
- célula 80x80 (em vez de 64): nada precisa ser encolhido para caber, então pulo e vitória ficam
  no mesmo tamanho do resto;
- borda clara (sobra do fundo) removida;
- uma paleta só por personagem.
Uso: from herois_64_v2 import load
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageEnhance
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
R = ROOT / 'assets/src/herois_recortes'
N = 80
H = 58          # altura do boneco parado
ANIMS = ['parado_a', 'andar_frente', 'andar_tras', 'andar_esquerda', 'andar_direita', 'corrida', 'pulo',
         'ataque', 'dano', 'vitoria', 'item']
REF = {'parado_a': 'parado_a', 'andar_frente': 'andar_frente', 'andar_tras': 'andar_frente',
       'andar_esquerda': 'andar_frente', 'andar_direita': 'andar_frente', 'corrida': 'corrida', 'pulo': 'corrida',
       'ataque': 'ataque', 'dano': 'ataque', 'vitoria': 'vitoria', 'item': 'vitoria'}


def head_cx(alpha):
    """centro x da cabeça: média das colunas ocupadas no terço de cima do boneco"""
    ys, xs = np.where(alpha > 128)
    top = ys.min(); h = ys.max() - top
    sel = ys < top + h * 0.33
    return xs[sel].mean()


def load(who):
    fr = {a: sorted(R.glob(f'{who}/{a}_*.png'), key=lambda p: int(p.stem.split('_')[-1])) for a in ANIMS}
    big = {}
    for a, ps in fr.items():
        L = []
        for p in ps:
            im = Image.open(p).convert('RGBA'); al = im.split()[3]
            im = ImageEnhance.Color(im.convert('RGB')).enhance(1.35); im.putalpha(al)
            L.append(im)
        big[a] = L
    # escala única por personagem, medida pela largura da cabeça (igual em todas as poses)
    def headw(im, frac=0.15):
        m = np.array(im)[:, :, 3] > 128
        ys = np.where(m.any(1))[0]; t = ys[0]; h = ys[-1] - t
        xs = np.where(m[t:t + int(h * frac) + 1].any(0))[0]
        return xs[-1] - xs[0]
    hw = lambda a: np.percentile([headw(i) for i in big[a]], 25)
    base = H / np.median([i.height for i in big['parado_a']])
    target = hw('parado_a') * base                  # largura da cabeça de frente, em pixels finais
    sc = {a: target / hw(a) for a in ('parado_a', 'andar_frente', 'pulo', 'ataque', 'vitoria')}
    for a in ('andar_tras', 'andar_esquerda', 'andar_direita'): sc[a] = sc['andar_frente']
    side = np.median([headw(i) for i in big['andar_direita']]) * sc['andar_frente']
    sc['corrida'] = side / np.median([headw(i) for i in big['corrida']])
    sc['dano'] = sc['ataque']; sc['item'] = sc['vitoria']
    small = {}
    for a, ims in big.items():
        k = min(sc[a], (N - 2) / max(i.height for i in ims), (N - 2) / max(i.width for i in ims))
        small[a] = [i.resize((max(1, round(i.width * k)), max(1, round(i.height * k))), Image.BOX) for i in ims]
    px = np.concatenate([np.array(s)[np.array(s)[:, :, 3] > 128][:, :3] for v in small.values() for s in v])
    pal = Image.fromarray(px.reshape(1, -1, 3).astype(np.uint8)).quantize(24, method=Image.MEDIANCUT)
    res = {}
    for a, v in small.items():
        L = []
        for s in v:
            al = np.array(s)[:, :, 3]
            q = np.array(s.convert('RGB').quantize(palette=pal, dither=Image.NONE).convert('RGB')).astype(int)
            m = al > 128
            for _ in range(1):          # franja clara na borda
                bord = m & ~ndi.binary_erosion(m)
                m &= ~(bord & (q.min(2) > 200) & (q.max(2) - q.min(2) < 30))
            rgba = np.dstack([q, np.where(m, 255, 0)]).astype(np.uint8)
            c = Image.new('RGBA', (N, N))
            x0 = int(round(N / 2 - head_cx(rgba[:, :, 3])))
            c.alpha_composite(Image.fromarray(rgba), (x0, N - 1 - rgba.shape[0]))
            L.append(c)
        res[a] = L
    return res
