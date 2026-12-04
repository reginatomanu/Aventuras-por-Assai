"""Clipes de animação (poses por quadro) de Sakura e José. Cada clipe devolve uma lista de poses
para tools/hero_chars.build. Ângulos em graus.  (swing, abduct, elbow) para braços; (swing, knee, ankle) para pernas.
"""
import math

TAU = 2 * math.pi


def S(x):
    return math.sin(x)


def C(x):
    return math.cos(x)


def pos(x):
    return max(0.0, x)


def cycle(n, fn):
    return [fn(i / n * TAU, i, n) for i in range(n)]


def idle(kind):
    def f(t, i, n):
        return dict(sy=1 + 0.014 * S(t), sx=1 - 0.006 * S(t), tl=1.2 * S(t), hn=1.5 * S(t - 0.7), hr=1.2 * S(t * 0.5),
                    aL=(2 * S(t + 1), 5 + 1.5 * S(t), 6), aR=(-2 * S(t + 1), 5 + 1.5 * S(t), 6),
                    hair_sw=2.2 * S(t - 0.9), hair_fw=1.5 * S(t - 0.4), tr=1.0 * S(t * 0.5),
                    expr='blink' if i == n - 2 else 'smile')
    return cycle(6, f)


def look(kind):
    """parado olhando em volta."""
    def f(t, i, n):
        k = S(t)
        return dict(sy=1 + 0.01 * S(t * 2), ht=34 * k, hn=3 + 2 * abs(k), hr=-4 * k, tw=-9 * k, tr=1.5 * k,
                    aL=(2, 5, 6), aR=(2, 5, 6), hair_sw=-5 * k, expr='smile' if abs(k) > 0.4 else 'neutral')
    return cycle(8, f)


def walk(kind):
    A = 30; K = 42
    def f(t, i, n):
        s = S(t)
        kl = pos(C(t)) ** 1.2 * K
        kr = pos(C(t + math.pi)) ** 1.2 * K
        return dict(lean=3.5, tw=5.5 * s, hr=-1.8 * s, hn=1.2 + 1.2 * C(2 * t), tl=1.5,
                    lL=(A * s, kl, 0.38 * A * s), lR=(-A * s, kr, -0.38 * A * s),
                    aL=(-24 * s, 6, 14 + 10 * pos(-s)), aR=(24 * s, 6, 14 + 10 * pos(s)),
                    hair_sw=5 * C(t + 0.5), hair_fw=5 + 4 * C(2 * t), skirt=-4 * C(2 * t),
                    tr=2.2 * C(t), sy=1 + 0.012 * C(2 * t), expr='smile')
    return cycle(8, f)


def run(kind):
    A = 46; K = 92
    def f(t, i, n):
        s = S(t)
        kl = pos(C(t)) ** 1.1 * K + 12
        kr = pos(C(t + math.pi)) ** 1.1 * K + 12
        return dict(lean=13, tw=9 * s, hr=-2.5 * s, hn=-3, tl=3, air=3.2 * pos(C(2 * t)),
                    lL=(A * s, kl, 0.3 * A * s), lR=(-A * s, kr, -0.3 * A * s),
                    aL=(-50 * s, 8, 88 + 6 * s), aR=(50 * s, 8, 88 - 6 * s),
                    hair_sw=6 * C(t + 0.5), hair_fw=22 + 5 * C(2 * t), skirt=-9 + 4 * C(2 * t), tr=3 * C(t),
                    sy=1 + 0.016 * C(2 * t), expr='open')
    return cycle(8, f)


def jump(kind):
    return [
        dict(sy=1.07, sx=0.95, lean=4, air=1, lL=(34, 78, 12), lR=(-14, 30, -20),
             aL=(-20, 62, 20), aR=(-20, 62, 20), hn=-4, hair_fw=-10, hair_sw=0, skirt=10, expr='happy' if False else 'open'),
        dict(sy=1.0, sx=1.0, lean=2, air=1, lL=(52, 88, 14), lR=(30, 66, 6),
             aL=(10, 78, 24), aR=(10, 78, 24), hn=-2, hair_fw=-5, skirt=14, expr='smile'),
    ]


def fall(kind):
    return [
        dict(sy=1.05, sx=0.97, lean=1, air=1, lL=(14, 22, 20), lR=(-10, 14, 14),
             aL=(-8, 84, 10), aR=(-8, 84, 10), hn=2, hair_fw=-26, hair_sw=3, skirt=-12, expr='open'),
        dict(sy=1.08, sx=0.95, lean=-1, air=1, lL=(8, 12, 24), lR=(-6, 8, 18),
             aL=(-14, 102, 8), aR=(-14, 102, 8), hn=3, hair_fw=-38, hair_sw=-3, skirt=-18, expr='open'),
    ]


def land(kind):
    return [
        dict(sy=0.80, sx=1.12, sz=1.1, lean=16, tl=6, lL=(52, 98, -10), lR=(46, 92, -8), aL=(26, 38, 38), aR=(26, 38, 38),
             hn=8, hair_fw=14, skirt=16, expr='blink'),
        dict(sy=0.9, sx=1.06, sz=1.04, lean=8, lL=(30, 56, -6), lR=(26, 50, -4), aL=(12, 22, 22), aR=(12, 22, 22),
             hn=4, hair_fw=8, skirt=8, expr='smile'),
        dict(sy=0.97, sx=1.02, lean=2, lL=(8, 14, 0), lR=(6, 12, 0), aL=(4, 10, 10), aR=(4, 10, 10), expr='smile'),
    ]


def hurt(kind):
    return [
        dict(lean=-14, tl=-6, hn=-12, hr=6, sy=1.04, sx=0.95, lL=(14, 6, 8), lR=(-12, 18, 6), air=2,
             aL=(-30, 108, 10), aR=(-36, 98, 18), hair_fw=-30, hair_sw=10, skirt=-14, expr='hurt'),
        dict(lean=-18, tl=-8, hn=-16, hr=-8, sy=0.98, sx=1.02, lL=(26, 24, 6), lR=(-8, 22, 10),
             aL=(-40, 118, 16), aR=(-24, 80, 30), hair_fw=-42, hair_sw=-10, skirt=-20, expr='hurt'),
        dict(lean=-8, tl=-4, hn=-5, hr=3, lL=(10, 12, 4), lR=(-6, 12, 4), air=0,
             aL=(-12, 60, 20), aR=(-12, 56, 20), hair_fw=-12, hair_sw=4, expr='hurt'),
    ]


def skid(kind):
    return [dict(lean=-12, tl=-4, hn=-3, lL=(40, 24, -8), lR=(24, 38, -12), aL=(30, 52, 20), aR=(40, 46, 28),
                 hair_fw=16, skirt=14, sx=1.03, sy=0.97, expr='open')]


def celebrate(kind):
    def f(t, i, n):
        h = abs(S(t / 2))                      # 0..1..0 : um pulinho por ciclo
        ph = S(t)
        return dict(air=11 * h, sy=1 + 0.03 * h - 0.05 * (1 - h), sx=1 - 0.015 * h + 0.03 * (1 - h),
                    lL=(26 * h, 56 * h + 10, 14), lR=(-12 * h + 10, 40 * h + 8, 10),
                    aL=(-165 + 20 * ph, 18 + 12 * h, 14 + 12 * ph), aR=(-165 - 20 * ph, 18 + 12 * h, 14 - 12 * ph) if kind == 's' else (-150 - 22 * ph, 28, 20 - 10 * ph),
                    hn=-8 * h, hr=5 * ph, tw=7 * ph, tr=4 * ph, hair_sw=9 * ph, hair_fw=-14 * h, skirt=-12 * h, expr='happy')
    return cycle(8, f)


def wave(kind):
    def f(t, i, n):
        w = S(t)
        return dict(sy=1 + 0.01 * S(t), hr=-6 + 3 * w, hn=-1, tr=-3, tw=-4,
                    aR=(-12, 148, 40 + 26 * w), aL=(2, 6, 8), hair_sw=3 * w, expr='smile' if i % 8 != 6 else 'happy')
    return cycle(8, f)


def talk(kind):
    exprs = ['open', 'neutral', 'open', 'smile', 'open', 'neutral']
    def f(t, i, n):
        s = S(t)
        return dict(hn=2 + 3 * pos(S(t * 2)), hr=2.5 * s, tw=-3 * s, sy=1 + 0.008 * S(t),
                    aL=(-34 - 10 * S(t * 2), 24, 92 + 14 * S(t * 2)), aR=(2, 5, 8),
                    hair_sw=2 * s, expr=exprs[i % len(exprs)])
    return cycle(6, f)


def interact(kind):
    """abaixa, pega algo e levanta: 6 quadros (não-cíclico, ida e volta)."""
    return [
        dict(lean=6, tl=2, hn=4, aL=(20, 8, 20), aR=(8, 8, 14), expr='smile'),
        dict(lean=20, tl=8, hn=6, lL=(34, 54, -6), lR=(30, 48, -4), aL=(60, 8, 24), aR=(30, 8, 20), hair_fw=10, skirt=10, expr='smile'),
        dict(lean=26, tl=10, hn=8, lL=(46, 78, -8), lR=(40, 70, -6), aL=(80, 6, 14), aR=(40, 8, 20), hair_fw=14, skirt=14, expr='smile'),
        dict(lean=18, tl=6, hn=4, lL=(34, 58, -6), lR=(30, 52, -4), aL=(66, 8, 60), aR=(34, 8, 24), hair_fw=8, skirt=8, expr='happy'),
        dict(lean=8, tl=2, hn=-1, aL=(46, 14, 110), aR=(8, 8, 14), expr='happy'),
        dict(lean=2, tl=0, hn=-3, aL=(34, 14, 118), aR=(4, 6, 10), expr='happy'),
    ]


CLIPS = dict(idle=idle, look=look, walk=walk, run=run, jump=jump, fall=fall, land=land, hurt=hurt, skid=skid,
             celebrate=celebrate, wave=wave, talk=talk, interact=interact)
