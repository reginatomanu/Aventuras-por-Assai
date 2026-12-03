"""PROTOTIPO (Ciclo 4, tarefa 1): exporta assets/src/height.npy (grade de 6 m) para a grade de teste de M m/tile
como bytes em px de tela (1,5 px por metro = 6 px por nivel de 4 m, limitado a 255) -> js/proto-height-m<M>.js.
Nao toca em js/world-map.js. Uso: python tools/proto_export_height.py [M]   (padrao 4)"""
import base64, os, sys
import numpy as np
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); SRC = os.path.join(HERE, 'build_world_map.py')
Mn = float(sys.argv[1]) if len(sys.argv) > 1 else 4.0


def load(patch):
    code = open(SRC, encoding='utf8').read()
    if patch:
        code = code.replace('M = 6.0 ', 'M = %r ' % Mn, 1)
    ns = {'__name__': 'proto', '__file__': SRC}
    exec(compile(code, SRC, 'exec'), ns)
    return ns

old, new = load(False), load(True)
h = np.load(os.path.join(ROOT, 'assets', 'src', 'height.npy'))
MW, MH = new['MW'], new['MH']
xs = np.array([old['AX_U'].fwd(new['AX_U'].inv(x + 0.5)) - 0.5 for x in range(MW)])
ys = np.array([old['AX_V'].fwd(new['AX_V'].inv(y + 0.5)) - 0.5 for y in range(MH)])
yy, xx = np.meshgrid(ys, xs, indexing='ij')
hn = ndi.map_coordinates(h, [yy, xx], order=1, mode='nearest')           # bilinear: continua suave na grade nova
BASE, PXM = 487.5, 1.5
px = np.clip(np.round((hn - BASE) * PXM), 0, 255).astype(np.uint8)
out = os.path.join(ROOT, 'js', 'proto-height-m%g.js' % Mn)
with open(out, 'w', encoding='utf8') as f:
    f.write("'use strict';\n// PROTOTIPO: altura real (height.npy) em px de tela (1,5 px/m; 6 px = nivel de 4 m), grade %dx%d (M=%g). Nao e do jogo.\n" % (MW, MH, Mn))
    f.write("const PROTO_HEIGHT = {w: %d, h: %d, base: %r, pxPerM: %r, b64: '%s'};\n" % (MW, MH, BASE, PXM, base64.b64encode(px.tobytes()).decode()))
print(out, px.shape, 'px max', px.max(), 'KB', os.path.getsize(out) // 1024)
