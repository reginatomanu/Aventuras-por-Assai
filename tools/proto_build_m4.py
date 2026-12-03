"""PROTOTIPO (Ciclo 4, tarefa 1): gera um mapa de teste com escala diferente SEM tocar em js/world-map.js.

Reaproveita tools/build_world_map.py sem editá-lo: lê o código, troca a escala M e o arquivo de saída e executa
em memória. A cobertura do solo (landcover.png) está na grade antiga (6 m); é reamostrada por vizinho mais próximo
para a grade nova, só para o teste de desempenho ter terreno plausível. O resultado NÃO serve para o jogo final
(o world-designer refaz o mapa de verdade na tarefa 3).

Uso: python tools/proto_build_m4.py [M]        (padrão 4)  ->  js/proto-map-m<M>.js
"""
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(HERE, 'build_world_map.py')
Mnew = float(sys.argv[1]) if len(sys.argv) > 1 else 4.0
out = os.path.join(ROOT, 'js', 'proto-map-m%g.js' % Mnew)


def load(patch):
    code = open(SRC, encoding='utf8').read()
    if patch:
        assert 'M = 6.0 ' in code
        code = code.replace('M = 6.0 ', 'M = %r ' % Mnew, 1)
        code = code.replace("OUT = os.path.join(ROOT, 'js', 'world-map.js')", 'OUT = %r' % out, 1)
    ns = {'__name__': 'proto', '__file__': SRC}
    exec(compile(code, SRC, 'exec'), ns)
    return ns


old, new = load(False), load(True)
lc_old = (np.asarray(Image.open(old['LANDCOVER'])) // 40).astype(np.uint8)
MW, MH = new['MW'], new['MH']
lc = np.zeros((MH, MW), np.uint8)
ax_u, ax_v, ox_u, ox_v = new['AX_U'], new['AX_V'], old['AX_U'], old['AX_V']
cols = np.array([min(old['MW'] - 1, max(0, int(ox_u.fwd(ax_u.inv(x + 0.5))))) for x in range(MW)])
rows = np.array([min(old['MH'] - 1, max(0, int(ox_v.fwd(ax_v.inv(y + 0.5))))) for y in range(MH)])
lc = lc_old[rows][:, cols]
print('grade antiga %dx%d (%d tiles) -> nova %dx%d (%d tiles), x%.2f' % (
    old['MW'], old['MH'], old['MW'] * old['MH'], MW, MH, MW * MH, MW * MH / (old['MW'] * old['MH'])))
new['build'](lc)
