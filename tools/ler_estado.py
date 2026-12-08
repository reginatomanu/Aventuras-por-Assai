"""Mostra o estado do jogo gravado num PNG de save state (F8 com ?dev=1).

Uso: python tools/ler_estado.py arquivo.png [--tudo]
Sem --tudo, omite o localStorage bruto (repetido dentro de "save").
"""
import json
import struct
import sys

KEY = b"assai-state"


def ler(caminho):
    data = open(caminho, "rb").read()
    p = 8
    while p + 12 <= len(data):
        n, tipo = struct.unpack(">I4s", data[p:p + 8])
        d = data[p + 8:p + 8 + n]
        if tipo in (b"iTXt", b"tEXt"):
            kw, _, resto = d.partition(b"\0")
            if kw == KEY:
                if tipo == b"tEXt":
                    return resto.decode("latin-1")
                resto = resto[2:]                      # flag e método de compressão
                _, _, resto = resto.partition(b"\0")   # idioma
                _, _, resto = resto.partition(b"\0")   # tradução
                return resto.decode("utf-8")
        p += 12 + n
    return None


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    texto = ler(sys.argv[1])
    if texto is None:
        sys.exit("PNG sem estado do jogo.")
    meta = json.loads(texto)
    if "--tudo" not in sys.argv:
        meta.pop("localStorage", None)
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(meta, ensure_ascii=False, indent=1))
