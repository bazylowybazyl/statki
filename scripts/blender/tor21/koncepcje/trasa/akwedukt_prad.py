# AKWEDUKT · prąd: gdy okręt przejeżdża, energia z obręczy schodzi wnękami łęków do belki i zapala oczy zasobników w żebrach
# oporowych. Pełny blask przy okręcie, krótkie narastanie przed dziobem i dłuższe wygasanie za rufą. To nie są cewki toru (te
# świecą w szynach rdzenia), tylko osobne, nieruchome powierzchnie w kamieniu, więc w pędzie rozmywają się razem z łękami.
from akwedukt_bryly import *
from akwedukt_tor import LEK_G, Q_OKA, X_ZEBER, Z_OKA

N = 9
STOPNIE = [w.nowy_kolor(f'AW • prąd {i}', tuple(a + (b - a) * (i / (N - 1)) ** 2.0 for a, b in zip((.002, .028, .040), (.30, .92, 1.08))), 1.0) for i in range(N)]


def moc(dx, pol, przod, tyl):
    """1 przy okręcie (połowa długości `pol`), dalej wygaszanie; dx dodatnie = przed dziobem."""
    d = abs(dx) - pol; return 1.0 if d <= 0 else math.exp(-d / (przod if dx > 0 else tyl))


def _barwa(m): i = round(m * (N - 1)); return STOPNIE[i] if i > 0 else None


def postaw(baza, przesla, okret, rodzaj, oczy=True):
    if okret is None: return
    for n, c in przesla:
        if abs(c - okret) > 7000: continue
        for s in (-1, 1):
            k = _barwa(moc(c + s * STYK - okret, 500, 900, 1500) * .85)
            if k:
                with lustro_x(s): przemiec([((STYK - 52, o[1], o[2]), e, f) for o, e, f in tor_yz(LEK_G)], [(-9, 0), (0, -9), (9, 0)], k, zam=False)
                _wstaw(baza, gotowe(f'Akwedukt · prąd w łęku {n} {s}', rodzaj), c)
        for x in X_ZEBER if oczy else ():
            k = _barwa(moc(c + x - okret, 700, 500, 1300) * .55)
            if k: wielokat([(x + 19 * Q_OKA * cos(j * pi / 8), Z_OKA[0] + 19 * Q_OKA * sin(j * pi / 8), Z_OKA[1] + 26 * Q_OKA + 1) for j in range(16)], k); _wstaw(baza, gotowe(f'Akwedukt · oko zasobnika {n} {x:.0f}', rodzaj), c)


def _wstaw(baza, o, c): o['otoczenie'] = 'akwedukt'; baza.postaw(o, [(c, 0, 0)], z_pasa=baza.Z_TUNELU)
