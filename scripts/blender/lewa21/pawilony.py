# PAWILONY STACJI (420 m, bok 3500…4150, do z −700): poczekalnia między halą a miejscem wsiadania. Porcelanowa muszla dachu z mosiężną krawędzią, szklana
# ściana ku kanałowi, w środku drzewa, kawiarnie i kasy; z tyłu oszklony łącznik do portalu hali, z przodu plac: lejek światła od szyny, tarasy pod membranami,
# płytki basen i zejście do dworca.
import numpy as np
from klocki import *
from siatka import _norm
import drobne as D

ZP = Z0 + 1.5                                  # posadzka pawilonu
gl = lambda t: t * t * (3 - 2 * t)


class Muszla:
    """Dach-fala nad rzutem x0…x1, g0…g1. `ogon` — który koniec schodzi na pokład (−1 / +1 / 0), `szczyt` — miejsce kalenicy 0…1, `h` jej wysokość."""
    def __init__(s, x0, x1, g0, g1, h, szczyt=.62, ogon=-1, luk=26.0, czolo=58.0, tyl=24.0): s.x0, s.x1, s.g0, s.g1, s.h, s.szczyt, s.ogon, s.luk, s.czolo, s.tyl = x0, x1, g0, g1, h, szczyt, ogon, luk, czolo, tyl

    def profil(s, u):
        """Wysokość kalenicy, okapu przedniego i tylnego nad posadzką w miejscu u (0…1)."""
        a = np.where(u < s.szczyt, u / s.szczyt, (1 - u) / (1 - s.szczyt)); k = np.sin(np.clip(a, 0, 1) * PI / 2) ** 1.15; lewy, prawy = (4 if s.ogon < 0 else 34), (4 if s.ogon > 0 else 34); dno = np.where(u < s.szczyt, lewy, prawy)
        f = np.where(u < s.szczyt, 1.0 if s.ogon < 0 else .0, 1.0 if s.ogon > 0 else .0); e = np.where(f > 0, 0, .45) + (1 - np.where(f > 0, 0, .45)) * k
        return dno + (s.h - dno) * k, np.where(f > 0, 1.5, 22.0) * (1 - k) + s.czolo * k, np.where(f > 0, 1.5, 16.0) * (1 - k) + s.tyl * k

    def pkt(s, u, v, e=0.0):
        """Punkt dachu: u wzdłuż, v −1 okap przedni … +1 tylny; e — odsunięcie w dół (grubość)."""
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); k, f, t = s.profil(u); sz = np.clip(np.sin(np.clip(u, .012, .988) * PI), 0, 1) ** .42; m, w = (s.g0 + s.g1) / 2, (s.g1 - s.g0) / 2
        g = m + v * w * sz - s.luk * np.sin(u * PI) * np.where(v < 0, -v, 0) ** 1.5; o = np.where(v < 0, f, t); z = o + (k - o) * (1 - np.abs(v) ** 2.3); return np.stack([s.x0 + (s.x1 - s.x0) * u, g, ZP + z - e], -1)


def muszla(b, M, detal=2, nu=22, nv=12, sciana=(-.84, .80), kol=KAMIEN_J, u_sz=(.10, .93)):
    n, m = (nu, nv) if detal > 1 else (10, 6); u = np.linspace(0, 1, n + 1); v = np.linspace(-1, 1, m + 1); U, V = np.meshgrid(u, v, indexing='ij'); sr = A((M.x0 + M.x1) / 2, (M.g0 + M.g1) / 2, ZP - 400)
    plaszcz(b, M.pkt(U, V), kol, sr); b.siec(na_zewnatrz(M.pkt(U * .996 + .002, V * .975, 4.2 if detal > 1 else 3), sr)[::-1], KAMIEN_C, True)
    for s in (-1, 1):                                                          # krawędź okapu: mosiężna taśma, pod nią lampa
        a, c = M.pkt(u, s), M.pkt(u * .996 + .002, s * .975, 4.2 if detal > 1 else 3); plaszcz(b, np.stack([a, c], 1), MOSIADZ, np.column_stack([a[:, 0], np.full(n + 1, (M.g0 + M.g1) / 2), a[:, 2] - 30]), False)
        if detal > 1: q0, q1 = M.pkt(u[1:-1], s * .955, 4.6), M.pkt(u[1:-1], s * .925, 4.9); b.siec(na_zewnatrz(np.stack([q0, q1], 1), sr)[::-1], LAMPA)
    if detal > 1:
        for f, w in ((0, 2.2), (-.52, 1.3), (.5, 1.3)): c = M.pkt(u, f, -.4); b.lamana(c, w * 2, 1.6, MOSIADZ, gora=(0, 0, 1))                 # żebra dachu
        c = M.pkt(u[2:-2], 0, -1.9); b.lamana(c, 1.2, .9, KLOSZ, gora=(0, 0, 1))   # światło w kalenicy: nocą widać z niego kształt dachu
        for s in (-1, 1): q0, q1 = M.pkt(u[1:-1], s * .995, -.7), M.pkt(u[1:-1], s * .955, -.7); plaszcz(b, np.stack([q0, q1], 1), KLOSZ, sr, False)      # i na samym okapie
    # ściana szklana z przodu, kamienna z przejściami z tyłu
    k = 22 if detal > 1 else 9; uu = np.linspace(*u_sz, k + 1); F, T = M.pkt(uu, sciana[0], 5), M.pkt(uu, sciana[1], 5); pod = lambda P: np.column_stack([P[:, :2], np.full(len(P), ZP)])
    plaszcz(b, np.stack([pod(F), F], 1), GALERIA if detal > 1 else CIEPLO_P, np.column_stack([F[:, 0], F[:, 1] + 300, F[:, 2]]), False)
    ok = T[:, 2] > ZP + 3; plaszcz(b, np.stack([pod(T), T], 1), KAMIEN_J, np.column_stack([T[:, 0], T[:, 1] - 300, T[:, 2]]), False)
    plaszcz(b, np.stack([pod(T) - A(0, 3, 0), T - A(0, 3, 0)], 1)[::-1], KAMIEN, np.column_stack([T[:, 0], T[:, 1] + 300, T[:, 2]]), False)
    if detal == 1:                                                             # to samo światło okapu i kalenicy co z bliska, płaskim pasem
        for v0, v1, m_ in ((-.03, .03, KLOSZ), (-.995, -.93, KLOSZ), (.93, .995, KLOSZ)): plaszcz(b, np.stack([M.pkt(u[1:-1], v0, -1.2), M.pkt(u[1:-1], v1, -1.2)], 1), m_, sr, False)
    if detal == 1: b.prety(pod(F)[1:-1], F[1:-1], 3.4, 3, MOSIADZ, gora=(1, 0, 0)); [b.lamana(M.pkt(u, f_, -.4), w_, 1.6, m_, gora=(0, 0, 1)) for f_, w_, m_ in ((-.52, 2.6, MOSIADZ), (.5, 2.6, MOSIADZ))]
    I = T - A(0, 4, 0); g_ = np.column_stack([I[:, :2], np.maximum(np.minimum(I[:, 2] - 5, ZP + 15), ZP + .5)]); plaszcz(b, np.stack([pod(I), g_], 1), CIEPLE, np.column_stack([T[:, 0], T[:, 1] + 300, T[:, 2]]), False)          # kasy i kawiarnie pod tylną ścianą
    if detal > 1:
        i = np.arange(2, k - 1); b.prety(pod(I)[i] - A(0, 1.2, 0), g_[i] - A(0, 1.2, 0), 2.2, 1.6, MOSIADZ, gora=(1, 0, 0)); h = np.column_stack([I[:, :2] - A(0, 1.5), np.minimum(I[:, 2] - 3, ZP + 17)]); b.lamana(h[1:-1], 2.4, 3.0, KAMIEN_J)
        for f0, f1 in ((-.62, -.50), (-.20, -.06), (.22, .36)): q = np.linspace(.22, .90, 15); b.siec(na_zewnatrz(np.stack([M.pkt(q, f0, 5.2), M.pkt(q, f1, 5.2)], 1), sr)[::-1], LAMPA)      # świetlne płaszczyzny pod dachem
    P = np.r_[pod(F), pod(T)[::-1]]; c = P.mean(0); b.tr(np.stack([np.repeat(c[None], len(P), 0), P, np.roll(P, -1, 0)], 1), POSADZKA) if np.cross(P[1] - P[0], c - P[0])[2] > 0 else b.tr(np.stack([np.repeat(c[None], len(P), 0), np.roll(P, -1, 0), P], 1), POSADZKA)
    if detal > 1:
        d = _norm(np.gradient(F, axis=0)); b.prety(pod(F), F, np.where(np.arange(k + 1) % 4, 1.3, 2.6), np.where(np.arange(k + 1) % 4, 1.6, 4.0), MOSIADZ, gora=(1, 0, 0)); h = np.minimum(F[:, 2] - 2, ZP + 19); i = h > ZP + 8
        b.lamana(np.column_stack([F[i, :2], h[i]]), 1.5, 1.8, MOSIADZ); b.lamana(pod(F) + A(0, -1, .6), 4, 1.2, KAMIEN_J)
        for s in (0, -1): E = np.array([F[s], T[s]]); plaszcz(b, np.stack([pod(E), E], 1), KAMIEN_J, A((M.x0 + M.x1) / 2, (M.g0 + M.g1) / 2, ZP + 10), False)
    return F, T


def wnetrze(b, M, detal, drzewa=7, szkl=(-.84, .80)):
    """Antresola na słupach, wyspy kawiarni, drzewa i kule światła, które widać przez szkło."""
    if detal < 2: return
    u = np.linspace(.26, .90, 13); a, c = M.pkt(u, .28), M.pkt(u, .74); z = ZP + 21; P = np.stack([np.column_stack([a[:, :2], 0 * u + z]), np.column_stack([c[:, :2], 0 * u + z])], 1); plaszcz(b, P, POSADZKA, A(0, 4000, ZP - 200), False); P[..., 2] -= 2.4; b.siec(na_zewnatrz(P, A(0, 4000, ZP - 200))[::-1], KAMIEN_C)
    b.siec(np.stack([np.column_stack([a[:, :2], 0 * u + z - 2.4]), np.column_stack([a[:, :2], 0 * u + z])], 1)[::1], MOSIADZ); b.siec(np.stack([np.column_stack([a[:, 0], a[:, 1] - .4, 0 * u + z - 2.0]), np.column_stack([a[:, 0], a[:, 1] - .4, 0 * u + z - .9])], 1), LAMPA)
    b.skrzynie(np.column_stack([a[1::2, :2] + A(0, 4), 0 * u[1::2] + ZP]), (2.4, 2.4, 19), KAMIEN_J, 'z- z+')
    for i in range(drzewa):
        q = M.pkt(.30 + .56 * (i + .5) / drzewa, -.36 + .22 * (i % 2)); h = min(q[2] - ZP - 14, 26 + 5 * (i % 3)); b.toczenie((q[0], q[1], ZP), [(6, 0), (6.4, 2.6), (5, 2.6), (5, 2)], [KAMIEN_J, MOSIADZ, KAMIEN_J], 10, gladko=False); b.wielokat(np.column_stack([q[0] + 5 * np.cos(np.arange(8) * PI / 4), q[1] + 5 * np.sin(np.arange(8) * PI / 4), np.full(8, ZP + 2)]), OLIWKA)
        if h > 9: D.drzewo(b, q[0], q[1], ZP + 2, h, ('palma', 'platan', 'daktylowiec', 'lipa')[i % 4])
    for i in range(5):
        q = M.pkt(.32 + .13 * i, -.05); o = oblo(9, 4, 3, 2) + q[:2]; b.slup([(o, ZP), (o, ZP + 1.3)], DREWNO, dol=False); D.kula(b, q[0], q[1], min(q[2] - 14, ZP + 44), 2.6, KLOSZ, 7, 4); b.prety(A(q[0], q[1], min(q[2] - 14, ZP + 44) + 2.4), A(q[0], q[1], q[2] - 5), .5, .5, MOSIADZ)


def przejscie_do_hali(b, x, g0, g1, detal):
    """Oszklony łącznik do pasażu hali."""
    n = 10 if detal > 1 else 4; t = np.linspace(0, PI, n + 1); w = 15; P = np.stack([np.stack([x - w * np.cos(t), 0 * t + g, ZP + 5 + 16 * np.sin(t)], 1) for g in np.linspace(g0, g1, 5)], 1); plaszcz(b, P, SZYBA if detal > 1 else SZKLO_M, A(x, (g0 + g1) / 2, ZP)); [b.pudlo(x + s * w - 1.5, x + s * w + 1.5, g0, g1, Z0, ZP + 5, KAMIEN_J, 'z-') for s in (-1, 1)]; pas(b, x - w, x + w, g0, g1, ZP, POSADZKA)
    if detal > 1: [b.lamana(np.column_stack([x - (w + .5) * np.cos(t), 0 * t + g, ZP + 5 + 16.6 * np.sin(t)]), 1.6, 1.4, MOSIADZ, gora=(0, 1, 0)) for g in np.linspace(g0 + 2, g1 - 2, 4)]


def plac(b, detal, os=0.0, zejscie_x=120.0, napis_=True):
    """Plac od peronu do drzwi: jasny dywan z lampami, barierka przy szynie z bramkami, donice i zejście pod kanał pod muszlą z tablicą (treść daje gra)."""
    z = Z0 + .4; pas(b, os - 34, os + 34, 3502, 3925, z, POSADZKA); [pas(b, os + s * 36 - 2, os + s * 36 + 2, 3502, 3925, z + .1, LAMPA) for s in (-1, 1)]; pas(b, -208, 208, 3502, 3507, z + .2, TURKUS_L); pas(b, -208, 208, 3512, 3560, z, PLYTA_S)
    # lejek światła: od całej krawędzi szyny zbiega się do drzwi pawilonu, dalej prowadzi łącznik i portal hali
    for s in (-1, 1):
        for w0, w1, m in ((198, 42, LAMPA), (132, 40, LAMPA)): S = np.array([(s * w0, 3514), (s * (w0 * .62 + w1 * .38) + os * .38, 3660), (os + s * w1, 3890)], float); tasma(b, S, 3.0, z + .12, m)
    if detal > 1:
        g = np.arange(3530, 3920, 48.0); [pas(b, os - 30, os + 30, q - 1.5, q + 1.5, z + .15, MOSIADZ) for q in g]
        for s in (-1, 1):
            for q in g[::2]: lampa_slup(b, os + s * 46, q, Z0, 24, KLOSZ, 1.4)
            for q in (3650, 3770): c = os + s * 78; b.pudlo(c - 12, c + 12, q - 40, q + 40, Z0, Z0 + 5, KAMIEN_J, 'z-', 1.5); pas(b, c - 10, c + 10, q - 38, q + 38, Z0 + 5.1, OLIWKA); [D.drzewo(b, c, q + d, Z0 + 5, 17 + (d % 5), 'lipa' if d % 2 else 'platan') for d in (-27, 0, 27)]
        for x in np.linspace(-194, 194, 11):                                   # bramki na peron: niskie porcelanowe czoła z turkusową kreską
            b.pudlo(x - 14, x + 14, 3508, 3511, Z0, Z0 + 7, KAMIEN_J, 'z-'); b.pudlo(x - 14, x + 14, 3506.6, 3508, Z0 + 5, Z0 + 6.4, TURKUS_L, 'g+')
    # portal wejścia na końcu dywanu: mosiężny łuk z lampą w szklanej ścianie
    tt = np.linspace(0, PI, 13 if detal > 1 else 5); [powloka(b, np.column_stack([os - 30 * np.cos(tt), 0 * tt + g, ZP + 6 + 25 * np.sin(tt)]), np.column_stack([-np.cos(tt), 0 * tt, np.sin(tt)]), A(0, 1, 0), [(-d, -w), (-d, w), (d, w), (d, -w)], [m, m, m, LAMPA], 'wzdluz', czapki=True) for g, d, w, m in ((3926, 9, 3.2, MOSIADZ), (3917, 2, 5, KAMIEN_J))[:2 if detal > 1 else 1]]
    x, g = zejscie_x, 3660.0; n = 12 if detal > 1 else 5; t = np.linspace(0, PI, n + 1); st = [(-38, 30, 27), (0, 30, 29), (30, 26, 18), (48, 18, 4)]
    plaszcz(b, np.stack([np.stack([x - w * np.cos(t), 0 * t + g + d, Z0 + 6 + h * np.sin(t)], 1) for d, w, h in st], 1), KAMIEN_J, A(x, g, Z0 - 60)); q = np.stack([np.stack([x - (w - 2) * np.cos(t), 0 * t + g + d, Z0 + 6 + (h - 2) * np.sin(t)], 1) for d, w, h in st], 1); b.siec(na_zewnatrz(q, A(x, g, Z0 - 60))[::-1], CIEPLE)
    b.lamana(np.column_stack([x - 29.5 * np.cos(t), 0 * t + g - 38.6, Z0 + 6 + 26.6 * np.sin(t)]), 3.4, 3.0, MOSIADZ, gora=(0, 1, 0)); pas(b, x - 28, x + 28, g - 38, g + 40, Z0 + .8, GRAFIT); [b.pudlo(x + s * 29 - 2, x + s * 29 + 2, g - 39, g + 34, Z0, Z0 + 6.5, KAMIEN_J, 'z-') for s in (-1, 1)]
    if napis_:
        b.pudlo(x - 36, x + 36, g - 45, g - 41, Z0 + 34, Z0 + 47, KAMIEN_J, faza=1); q = Bufor(); spoczynek(q, 0, -34, 34, 0, 10, 1, -1, 1, True); b.wstaw(q, [(x, g - 45.3, Z0 + 35.5, -PI / 2)])
        for zz in (Z0 + 34, Z0 + 45.6): b.pudlo(x - 36, x + 36, g - 48.4, g - 45, zz, zz + 1.4, KAMIEN_J, 'g+')
        if detal > 1: b.kw([[(x - 34, g - 47.8, Z0 + 35.5), (x + 34, g - 47.8, Z0 + 35.5), (x + 34, g - 47.8, Z0 + 45.5), (x - 34, g - 47.8, Z0 + 45.5)]], TABLICA)
    [b.pudlo(x + s * 33 - 1.2, x + s * 33 + 1.2, g - 44, g - 42, Z0, Z0 + 34, MOSIADZ, 'z-') for s in (-1, 1)]


def swietlik(b, M, u0, detal, a=34.0, c=15.0):
    """Soczewka w kalenicy: szklany owal w mosiężnej obręczy, oświetlony od środka."""
    n = 20 if detal > 1 else 8; t = np.arange(n) * 2 * PI / n; L_ = M.x1 - M.x0; W_ = (M.g1 - M.g0) / 2; q = lambda k, e: M.pkt(u0 + a * k * np.cos(t) / L_, c * k * np.sin(t) / W_, e)
    for (k0, e0), (k1, e1), m in (((1.18, .3), (1.10, -3.0), KAMIEN_J), ((1.10, -3.0), (1.0, -3.0), MOSIADZ), ((1.0, -3.0), (.55, -6.5), SZYBA if detal > 1 else SZKLO_M), ((.55, -6.5), (.02, -8.0), SZYBA if detal > 1 else SZKLO_M)):
        A_, B_ = q(k0, e0), q(k1, e1); P = np.stack([A_, B_], 1); sr = A_.mean(0) - A(0, 0, 400); Q = P if np.sum(np.cross(P[1:, 0] - P[:-1, 1], P[1:, 1] - P[:-1, 0]) * (P[1:, 0] - sr)) > 0 else P[::-1]; b.siec(Q, m, True, zwin_u=True)
    if detal > 1: w = q(.97, .1); b.wielokat(w if np.cross(w[1] - w[0], w[2] - w[1])[2] > 0 else w[::-1], CIEPLE)


def ogrod(b, x, g, detal, a=52.0, c=24.0):
    """Płytki basen: trzy stopnie do siadania, woda równo z brzegiem, przy jednym boku pas drzew. Chłodzi i nawilża powietrze placu."""
    n = 22 if detal > 1 else 10; o = lambda d: elipsa(a + d, c + d, n, wyk=2.6) + A(x, g); z = Z0
    b.slup([(o(10), z), (o(10), z + 1.2), (o(5.5), z + 1.2), (o(5.5), z + 2.4), (o(1), z + 2.4), (o(1), z + 3.6), (o(-1.6), z + 3.6), (o(-1.6), z + 2.9)] if detal > 1 else [(o(10), z), (o(1), z + 3.6), (o(-1.6), z + 2.9)], [KAMIEN_J, PLYTA_S, KAMIEN_J, PLYTA_S, KAMIEN_J, MOSIADZ, KAMIEN] if detal > 1 else [KAMIEN_J, KAMIEN_J], dol=False, gora=False); b.wielokat(np.column_stack([o(-1.6), np.full(n, z + 2.9)]), WODA_C)
    k = elipsa(a * .74, 5.5, 14 if detal > 1 else 6, wyk=3) + A(x, g + c * .52); b.slup([(k, z + 2.9), (k, z + 5.2)], KAMIEN_J, dol=False, gora=False); b.wielokat(np.column_stack([k, np.full(len(k), z + 5.2)]), OLIWKA)
    for j in range(5 if detal > 1 else 2): D.drzewo(b, x + a * (-.6 + 1.2 * j / (4 if detal > 1 else 1)), g + c * .52, z + 5.2, 16 + 3 * (j * 2 % 3), ('wisnia', 'lipa', 'platan', 'lipa', 'wisnia')[j])
    if detal > 1: tasma(b, o(11.4), 1.4, z + .8, LAMPA, zamknij=True)


def wiata(b, x, g, detal, kat=0.0, wys=30.0):
    """Taras pod membraną: trzy poziomy z oświetlonymi krawędziami, nad nimi siodłowa membrana na dwóch masztach. Miejsce czekania z widokiem na szynę."""
    q = Bufor(); r = lambda a, c, d=0.0: np.array([(-a + 5, -c), (a - 5, -c), (a, -c + 5), (a, c - 5), (a - 5, c), (-a + 5, c), (-a, c - 5), (-a, -c + 5)], float) + A(d, 0)
    for (a, c, d), z0, z1 in (((31, 20, 0), 0, 4.2), ((22, 16, 6), 4.2, 8.4), ((13, 12, 12), 8.4, 12.6)):
        if detal > 1: q.slup([(r(a, c, d), z0), (r(a, c, d), z1 - 1.5)], [CIEPLE if z0 else KAMIEN], dol=False, gora=False); q.slup([(r(a + 1, c + 1, d), z1 - 1.5), (r(a + 1, c + 1, d), z1)], KAMIEN_J, dol=True)
        else: q.slup([(r(a + 1, c + 1, d), z0), (r(a + 1, c + 1, d), z1)], KAMIEN_J, dol=False)
    m = 6 if detal > 1 else 2; u, v = np.meshgrid(np.linspace(-1, 1, m + 1), np.linspace(-1, 1, m + 1), indexing='ij'); P = np.stack([36 * u * (1 - .13 * v * v), 26 * v * (1 - .16 * u * u), wys - 7 + 6.5 * u * v + 2.0 * (1 - u * u) * (1 - v * v)], -1); q.siec(P, KAMIEN_J, True)
    if detal > 1:
        q.siec((P - A(0, 0, .5))[::-1], PLYTA, True)
        for s in (-1, 1): q.prety(A(s * 40, s * 30, 0), A(s * 35.5, s * 25.6, wys + 5), 1.5, 1.5, MOSIADZ); q.prety(A(s * 35.5, s * 25.6, wys + 4), A(s * 36 * .87, s * 26 * .84, wys - .6), .5, .5, MOSIADZ_C); q.prety(A(-s * 30, s * 20, 0), A(-s * 31, s * 21.6, wys - 13.6), 1.1, 1.1, MOSIADZ)
        q.lamana([(-28, 0, wys - 6.8), (0, 0, wys - 6.0), (28, 0, wys - 6.8)], 2.2, .8, LAMPA)
    b.wstaw(q, [(x, g, Z0, kat)])


def pawilon_a(detal=2, odmiana=0):
    """Jedna długa fala: ogon dachu schodzi na pokład od strony przyjazdu, czoło podnosi się ku zjazdowi."""
    if detal == 0:
        import daleko; return daleko.pawilon('a')
    b = Bufor(); M = Muszla(-209, 209, 3905, 4128, 104, .66, -1, 34, 76, 26); muszla(b, M, detal, 28, 14); swietlik(b, M, .60, detal); wnetrze(b, M, detal); przejscie_do_hali(b, 34, 4100, 4212, detal); plac(b, detal, 52, -128); ogrod(b, -128, 3800, detal); ogrod(b, 158, 3806, detal, 32, 22)
    wiata(b, 171, 3592, detal, PI / 2); wiata(b, 171, 3690, detal, -PI / 2, 27); wiata(b, -66, 3588, detal, 0, 26)
    return b


def pawilon_b(detal=2, odmiana=0):
    """Dwie fale zachodzące na siebie: wyższa nad poczekalnią, niższa nad ogrodem i kawiarnią."""
    if detal == 0:
        import daleko; return daleko.pawilon('b')
    b = Bufor(); M = Muszla(-206, 96, 3915, 4130, 102, .40, 1, 30, 72, 26); muszla(b, M, detal, 22, 12); swietlik(b, M, .42, detal, 30, 14); wnetrze(b, M, detal, 5); K = Muszla(-6, 208, 3960, 4120, 66, .60, -1, 22, 50, 20); muszla(b, K, detal, 16, 8, u_sz=(.34, .93)); wnetrze(b, K, detal, 3); przejscie_do_hali(b, -18, 4104, 4212, detal); plac(b, detal, -78, 118); ogrod(b, 96, 3812, detal)
    wiata(b, 44, 3600, detal, PI / 2); wiata(b, 178, 3596, detal, -PI / 2, 27); wiata(b, -178, 3640, detal, PI / 2, 26)
    return b
