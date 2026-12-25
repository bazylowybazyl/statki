# WIEŻA NADZORU (90 × 90 m, bok 8300, do z −580) na końcu każdego parkingu: prowadzi nalot i kołowanie. Trzon jak trzy splecione porcelanowe wstęgi, u góry
# krążek kontroli z jednym pasem szkła sterowni, nad nim radar w obręczy i latarnia, pod nim reflektory nalotu. Szkło sterowni zajmuje poniżej 3% ścian.
import numpy as np
from klocki import *
from siatka import _norm

G, SZCZYT = 8300.0, -580.0


def wieza(detal=2, odmiana=0):
    if detal == 0:
        import daleko; return daleko.wieza()
    b = Bufor(); n = 24 if detal > 1 else 10; r = lambda p, m, k=n, **o: b.toczenie((0, G, 0), p, m, k, gladko=False, **o)
    r([(43, Z0), (43, Z0 + 4), (38, Z0 + 6), (36, Z0 + 26), (39, Z0 + 28), (39, Z0 + 31), (30, Z0 + 34), (9, Z0 + 34)], [KAMIEN, KAMIEN_J, TECH, KAMIEN_J, MOSIADZ, KAMIEN_J, PLYTA_S]); r([(38.4, Z0 + 20), (37.9, Z0 + 23)], LAMPA)
    z = np.linspace(Z0 + 32, Z0 + 176, 15 if detal > 1 else 6); k = (z - z[0]) / (z[-1] - z[0]); ro = 25 - 14 * np.sin(k * PI * .62) + 5 * k ** 4; r(np.column_stack([ro * .62, z]), KAMIEN_C, 10 if detal > 1 else 6)
    for j in range(3):                                                         # wstęgi: skręt o 150° na całej wysokości
        a = j * 2 * PI / 3 + k * PI * .83; C = np.column_stack([ro * np.cos(a), G + ro * np.sin(a), z]); U = np.column_stack([np.cos(a), np.sin(a), 0 * a]); V = np.column_stack([-np.sin(a), np.cos(a), 0 * a]); w = (8.5 - 3.4 * np.sin(k * PI))[:, None]; o = np.ones_like(w)
        powloka(b, C, U, V, np.stack([np.hstack([v * w, u * o]) for v, u in ((-1, -2.6), (-1, 1.0), (-.35, 2.6), (.35, 2.6), (1, 1.0), (1, -2.6))], 1), [KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J, KAMIEN_J, KAMIEN_C], 'wzdluz')
        if detal > 1: powloka(b, C[1:-1], U[1:-1], V[1:-1], [(-.9, 2.65), (.9, 2.65), (.9, 3.3), (-.9, 3.3)], TURKUS_L, 'wzdluz')
    h = Z0 + 172; r([(14, h), (24, h + 8), (37, h + 15), (41, h + 18), (41, h + 21.5), (38.5, h + 22.5), (39.3, h + 26.8), (40.2, h + 31.4), (40.5, h + 33), (42, h + 34), (42, h + 38), (34, h + 43), (19, h + 47), (19, h + 53), (15, h + 55), (1, h + 55)],
      [KAMIEN_J, KAMIEN_J, KAMIEN_J, MOSIADZ, KAMIEN_J, KAMIEN_J, STEROWNIA, KAMIEN_J, KAMIEN_J, KAMIEN_J, KAMIEN_J, GRANAT, MOSIADZ, KAMIEN_J, TECH_C]); r([(25.5, h + 8.8), (35, h + 13.6)], LAMPA); r([(42.3, h + 34.4), (42.3, h + 37.4)], BURSZTYN)      # podświetlony spód krążka i bursztynowa obręcz: barwa nalotu
    if detal > 1:
        a = np.arange(24) * PI / 12; b.prety(np.column_stack([39.3 * np.cos(a), G + 39.3 * np.sin(a), 0 * a + h + 22]), np.column_stack([41.3 * np.cos(a), G + 41.3 * np.sin(a), 0 * a + h + 34]), 1.0, 1.0, MOSIADZ_C); a = a[::3]; b.skrzynie(np.column_stack([33 * np.cos(a), G + 33 * np.sin(a), 0 * a + h + 43]), (5, 5, 3), TECH_C, 'z-')
        t = np.linspace(0, 2 * PI, 33)[:-1]; b.lamana(np.column_stack([42.4 * np.cos(t), G + 42.4 * np.sin(t), 0 * t + h + 39.5]), .5, 2.4, MOSIADZ, zamknij=True)
        u = np.linspace(-.72, .72, 9); w = np.linspace(-1, 1, 3); P = np.stack([np.stack([27 * np.sin(u), G + 9 - 27 * (np.cos(u) - .75) * 1.0, h + 66 + v * 7 * np.sqrt(np.clip(1 - (u / .8) ** 2, 0, 1))], 1) for v in w], 1); plaszcz(b, P, STAL, A(0, G + 60, h + 66), False); b.siec(na_zewnatrz(P + A(0, .8, 0), A(0, G + 60, h + 66))[::-1], KAMIEN_J)        # antena nalotu
        b.prety(A(0, G + 3, h + 54), A(0, G + 3, h + 66), 3, 3, MOSIADZ); b.prety(A(0, G + 2, h + 66), A(0, G - 13, h + 66), 1.4, 1.4, MOSIADZ)
    r([(3.4, h + 53), (2.4, h + 68), (7.4, h + 70)], [KAMIEN_J, MOSIADZ], 6); r([(6.4, h + 70), (6.4, h + 83)], BURSZTYN, 8 if detal > 1 else 5); r([(8.2, h + 83), (8.2, h + 84.4), (3, h + 87.5), (.4, SZCZYT)], [MOSIADZ, KAMIEN_J, MOSIADZ], 8 if detal > 1 else 5)      # latarnia
    if detal > 1:                                                              # cztery reflektory nalotu pod krążkiem, zwrócone ku drodze z kosmosu
        for u in (-24, -8, 8, 24): b.pudlo(u - 4, u + 4, G + 31, G + 37.5, h + 1, h + 8, KAMIEN_J, 'g+ z+', 1); b.kw([[(u + 3.2, G + 37.7, h + 1.8), (u - 3.2, G + 37.7, h + 1.8), (u - 3.2, G + 37.7, h + 7.2), (u + 3.2, G + 37.7, h + 7.2)]], LITERY); b.prety(A(u, G + 33, h + 8), A(u, G + 33, h + 15), 1.6, 1.6, MOSIADZ)
    b.pudlo(-9, 9, G - 47 + 2.5, G - 36, Z0, Z0 + 14, KAMIEN_J, 'z-', 1); b.kw([[(-6.5, G - 44.8, Z0 + .5), (6.5, G - 44.8, Z0 + .5), (6.5, G - 44.8, Z0 + 10.5), (-6.5, G - 44.8, Z0 + 10.5)]], CIEPLE)
    return b
