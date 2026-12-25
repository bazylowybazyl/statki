# MASZT WEZWANIA (420 m, bok 3560): przy szynie co 946 m. Mówi, czy platformę można wezwać (turkus), czy jedzie albo jest zajęta (bursztyn), czy odcinek nie
# jeździ (zgaszony): barwę daje gra, bo wszystko, co ją niesie, jest osobną siatką `lampa`. Trzon to dwie porcelanowe klingi „Struny”, między nimi szczelina
# światła; w dwóch trzecich wysokości pierścień 36 m, na czubku pionowa klinga lampy między mosiężnymi sierpami, na pokładzie krąg. Stan widać z kanału bez szukania czubka.
import numpy as np
from klocki import *

G, SZCZYT = 3560.0, -420.0
KRAG, PIERSCIEN = 46.0, 18.0                                                    # promień kręgu na pokładzie i pierścienia na trzonie


def krag(b, n, szer=5.0):
    t = np.arange(n) * 2 * PI / n; tasma(b, np.column_stack([KRAG * np.cos(t), G + KRAG * np.sin(t)]), szer, Z0 + .9, LAMPA_ST, zamknij=True)


def klinga_lampy(b, z0, z1, detal):
    """Lampa: soczewkowa klinga, szersza w środku; z każdej strony ma co najmniej 9 m szerokości."""
    n = 5 if detal > 1 else 3 if detal else 2; k = np.linspace(0, 1, n); s = .55 + .45 * np.sin(k * PI); o = lambda q: np.array([(-4.6 * q, G), (0, G - 7.2 * q), (4.6 * q, G), (0, G + 7.2 * q)])
    b.slup([(o(v), z0 + (z1 - z0) * u) for u, v in zip(k, s)], LAMPA_ST, dol=False)


def maszt(detal=2, odmiana=0):
    b = Bufor(); h = SZCZYT - Z0; z = lambda f: Z0 + h * f
    if detal == 0:
        o = lambda r: np.array([(-r, G - r), (r, G - r), (r, G + r), (-r, G + r)]); b.slup([(o(8), Z0), (o(3.4), z(.82))], KAMIEN_J, dol=False, gora=False); klinga_lampy(b, z(.80), SZCZYT, 0)
        b.toczenie((0, G, z(.64)), [(PIERSCIEN, -5), (PIERSCIEN, 5)], LAMPA_ST, 5, gladko=False); krag(b, 5, 7); return b
    n = 8 if detal > 1 else 5
    # stopa: cokół, mosiężny but i cztery sierpowe przypory
    b.toczenie((0, G, 0), [(18, Z0), (18, Z0 + 4), (13, Z0 + 7), (11, Z0 + 30), (6.4, Z0 + 42)] if detal > 1 else [(18, Z0), (13, Z0 + 7), (6.4, Z0 + 42)], [KAMIEN, KAMIEN_J, MOSIADZ, MOSIADZ_C] if detal > 1 else [KAMIEN_J, MOSIADZ], n, gladko=False)
    if detal > 1:
        t = np.linspace(0, 1, 5)
        for a in np.arange(4) * PI / 2 + PI / 4: r = 16.5 - 12.4 * t ** .55; C = np.column_stack([r * np.cos(a), G + r * np.sin(a), Z0 + 6 + 86 * t ** 1.35]); U = np.column_stack([0 * t + np.cos(a), 0 * t + np.sin(a), .35 + 0 * t]); powloka(b, C, U, A(-np.sin(a), np.cos(a), 0), np.stack([np.column_stack([v * (1.7 - 1.0 * t), u * (2.6 - 1.6 * t)]) for v, u in ((-1, -1), (-1, 1), (1, 1), (1, -1))], 1), [KAMIEN_J, MOSIADZ, KAMIEN_J, KAMIEN_J], 'wzdluz')
    # trzon: dwie klingi i szczelina światła między nimi
    f = np.array([.085, .30, .63, .82]) if detal > 1 else np.array([.085, .82]); w = np.interp(f, [.085, .82], [5.4, 3.4]); d = np.interp(f, [.085, .82], [5.8, 3.8])
    for s in (-1, 1):
        o = lambda w_, d_: np.array([(-w_ * .55, G + s * 1.5), (w_ * .55, G + s * 1.5), (w_, G + s * d_ * .72), (0, G + s * d_ * 1.25), (-w_, G + s * d_ * .72)])[:: 1 if s > 0 else -1]; b.slup([(o(a, c), z(q)) for a, c, q in zip(w, d, f)], KAMIEN_J, dol=False)
    for e in (-1, 1): F = [(e * 2.0, G - 1.6, z(.10)), (e * 2.0, G + 1.6, z(.10)), (e * 1.5, G + 1.6, z(.80)), (e * 1.5, G - 1.6, z(.80))]; b.kw([F[:: e]], LAMPA_ST)
    # pierścień stanu na czterech mosiężnych ramionach
    r = PIERSCIEN; k = 20 if detal > 1 else 9; b.toczenie((0, G, z(.64)), [(r - 2.4, -4.6), (r - .4, -4.6), (r - .4, -3.6)], [KAMIEN_J, KAMIEN_J], k, gladko=False) if detal > 1 else None
    b.toczenie((0, G, z(.64)), [(r, -3.6), (r, 3.6)], LAMPA_ST, k); b.toczenie((0, G, z(.64)), [(r - .4, 3.6), (r - .4, 4.8), (r - 2.8, 4.8), (r - 2.8, -4.6)], [KAMIEN_J, KAMIEN_J, KAMIEN_J], k, gladko=False) if detal > 1 else b.toczenie((0, G, z(.64)), [(r, 3.6), (r - 3, 3.6), (r - 3, -3.6)], KAMIEN_J, k, gladko=False)
    if detal > 1: a = np.arange(4) * PI / 2 + PI / 4; c, s = np.cos(a), np.sin(a); b.prety(np.column_stack([3 * c, G + 3 * s, 0 * a + z(.625)]), np.column_stack([(r - 2) * c, G + (r - 2) * s, 0 * a + z(.64)]), 1.5, 2.6, MOSIADZ)
    # głowica: kołnierz, klinga lampy i dwa sierpy
    b.toczenie((0, G, 0), [(4.4, z(.812)), (6.6, z(.822)), (6.6, z(.832)), (3.6, z(.842))], [MOSIADZ, KAMIEN_J, MOSIADZ], n, gladko=False); klinga_lampy(b, z(.842), SZCZYT - 6 if detal > 1 else SZCZYT, detal); b.toczenie((0, G, 0), [(2.8, SZCZYT - 6.2), (2.8, SZCZYT - 4.4), (.2, SZCZYT)], MOSIADZ, 4, gladko=False) if detal > 1 else None
    if detal > 1:
        t = np.linspace(-.46 * PI, .40 * PI, 9)
        for s in (-1, 1): C = np.column_stack([0 * t, G + s * (2.6 + 9.6 * np.cos(t) ** .7), z(.912) + 34 * np.sin(t)]); U = np.column_stack([0 * t, s * np.cos(t), np.sin(t)]); v_ = .6 + 1.9 * np.cos(t)[:, None] ** .8; powloka(b, C, U, A(1, 0, 0), np.stack([np.hstack([v * v_, u * v_ * .6]) for v, u in ((-1, -1), (-1, 1), (1, 1), (1, -1))], 1), [MOSIADZ, KAMIEN_J, MOSIADZ, MOSIADZ_C], 'wzdluz')
        b.toczenie((0, G, 0), [(18.3, Z0 + 1), (18.3, Z0 + 3)], LAMPA, n, gladko=False)
    krag(b, 28 if detal > 1 else 14)
    return b
