# SKRAJ POKŁADU (946 m, bok 10 200…10 600, do z −780): koniec drogi z kosmosu. Niska burta z czerwonymi lampami krawędzi, emitery pola, które trzyma powietrze
# nad pokładem, i malowane kreski progu, nad którymi przelatuje statek schodzący do lądowania. Jedna barwa na funkcję: czerwień to krawędź pokładu, żółtych
# i turkusowych lamp tu nie ma. Odmiany 0 i 1 różnią się wyposażeniem burty.
import numpy as np
from klocki import *

G0, G1 = 10200.0, 10600.0
X = (np.arange(8) - 3.5) * ZEBRO


def lampa_krawedzi(b, u, detal):
    """Lampa ostrzegawcza: fazowany cokół z mosiężnym kołnierzem, świecący pierścień pod osłoną, czapka."""
    k = 8 if detal > 1 else 4; b.toczenie((u, 10572, Z0 + 23), [(10, 0), (10, 3), (7.6, 6), (5.6, 17), (7.8, 20)] if detal > 1 else [(9, 0), (6, 20)], [MOSIADZ, KAMIEN_J, KAMIEN_J, MOSIADZ] if detal > 1 else KAMIEN_J, k, gladko=False)
    b.toczenie((u, 10572, Z0 + 43), [(6.6, 0), (6.6, 9)], CZERWIEN, k, gladko=False); b.toczenie((u, 10572, Z0 + 52), [(9.4, -1), (9.4, 1.6), (4, 6), (.2, 6)] if detal > 1 else [(9, 0), (.2, 5)], [KAMIEN_J, KAMIEN_J, KAMIEN_J] if detal > 1 else KAMIEN_J, k, gladko=False)
    if detal > 1: a = np.arange(4) * PI / 2; b.skrzynie(np.column_stack([u + 7.4 * np.cos(a), 10572 + 7.4 * np.sin(a), 0 * a + Z0 + 42]), (1.4, 1.4, 10), MOSIADZ, 'z- z+')


def skraj(detal=2, odmiana=0):
    b = Bufor()
    if detal == 0:
        lico(b, [(10548, Z0), (10556, Z0 + 22), (10590, Z0 + 22), (10600, Z0)], -POL, POL, KAMIEN_J, (10572, Z0 - 60)); pas(b, -POL, POL, 10540, 10546, Z0 + 1, LAMPA); x = X[::2] + ZEBRO / 2; pas(b, x - 10, x + 10, 10250, 10420, Z0 + 1, PLYTA_S); b.skrzynie(np.column_stack([x, 0 * x + 10573, 0 * x + Z0 + 22]), (14, 12, 16), CZERWIEN, 'z- g+'); return b
    if detal > 1: p = [(10536, Z0, KAMIEN), (10536, Z0 + 5, KAMIEN_J), (10546, Z0 + 5, LAMPA), (10548, Z0 + 5, KAMIEN_J), (10554, Z0 + 20, MOSIADZ), (10556, Z0 + 24, KAMIEN_J), (10588, Z0 + 24, KAMIEN_J), (10594, Z0 + 18, TECH), (10600, Z0, None)]
    else: p = [(10546, Z0, KAMIEN_J), (10555, Z0 + 23, KAMIEN_J), (10589, Z0 + 23, TECH), (10600, Z0, None)]
    lico(b, [(g, z) for g, z, _ in p], -POL, POL, [m for _, _, m in p[:-1]], (10572, Z0 - 60))
    for x, s in ((-POL, -1), (POL, 1)): F = [(x, g, z) for g, z in ((10547, Z0), (10600, Z0), (10589, Z0 + 23), (10555, Z0 + 23))]; b.kw([F if s > 0 else F[::-1]], KAMIEN_J)
    for i, x in enumerate(X):                                                  # kreski progu, na przemian z nimi lampa krawędzi albo emiter pola
        pas(b, x - 13, x + 13, 10236, 10420, Z0 + .3, PLYTA_S); [pas(b, x + u - 2.2, x + u + 2.2, 10248, 10408, Z0 + .6, PLYTA) for u in ((-6, 6) if detal > 1 else (0,))]
        u = x + ZEBRO / 2
        if u > POL - 5: continue
        if (i + odmiana) % 2: lampa_krawedzi(b, u, detal); continue
        b.toczenie((u, 10572, 0), [(17, Z0 + 23), (17, Z0 + 28), (11, Z0 + 31), (8, Z0 + 46), (13, Z0 + 50), (13, Z0 + 53), (4, Z0 + 57)], [KAMIEN_J, MOSIADZ, KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J], 10 if detal > 1 else 6, gladko=False)
        if detal > 1: [b.lamana([(u + s * 15, 10572, Z0 + 26), (u + s * 19, 10572, Z0 + 42), (u + s * 13, 10572, Z0 + 58)], 3, 2.4, MOSIADZ, gora=(0, 1, 0)) for s in (-1, 1)]
    if detal > 1:
        x = np.linspace(-POL + 30, POL - 30, 16); b.skrzynie(np.column_stack([x, 0 * x + 10572, 0 * x + Z0 + 24]), (22, 14, 2.5), PLYTA_S, 'z-')      # pokrywy kabli emiterów
        c = X[2 + 3 * odmiana]; b.pudlo(c - 40, c + 40, 10470, 10512, Z0, Z0 + 24, TECH, 'z-', 2); b.pudlo(c - 44, c + 44, 10466, 10516, Z0 + 24, Z0 + 29, KAMIEN_J, faza=1.5); b.pudlo(c - 13, c + 13, 10468, 10471, Z0, Z0 + 19, MOSIADZ, 'z- g+'); b.kw([[(c - 10, 10467.6, Z0 + 1), (c + 10, 10467.6, Z0 + 1), (c + 10, 10467.6, Z0 + 17), (c - 10, 10467.6, Z0 + 17)]], ROLETA); b.pudlo(c - 11, c + 11, 10464, 10468, Z0 + 20, Z0 + 21.6, LAMPA, 'g+'); b.pudlo(c + 16, c + 34, 10480, 10502, Z0 + 29, Z0 + 38, TECH_C, 'z-', 2)      # zasilanie pola
    return b
