# WIEŻA „PERŁA” na styku pól ściany (co 1892 m): jeden smukły płatek od dna wyrwy po czubek, a w jego kielichu wielka perła z dwiema tarczami
# zegara pod kątem 45° do kanału. Pod perłą płatek jest trzonem z przejazdami torów na trzech poziomach (`wieza.przejazdy`, `wieza.bok`),
# za perłą otwiera się jak pół muszli. Dwie linie światła biegną krawędziami od stóp do czubka. Początek x = 0 na styku pól.
import numpy as np
import wieza as WI
from siatka import A, PI, Bufor, _norm
from barwy import *
from drobne import tarcza_zegara
from perla_bryly import fala, palma, sekcja, zebro
from wymiary import PER, W

K = W.kondygnacje; T = W.tyl
ZP = float(W.wieza.zegarZ)                                     # wysokość środka perły
PERLA = dict(g=1340.0, r=118.0)                                # środek i promień perły
R = 70.0                                                       # tarcza; obręcz zegara sięga 1,19 r i leży dokładnie na kole ścięcia perły
ODL = np.sqrt(PERLA['r'] ** 2 - (1.19 * R) ** 2)               # odległość tarczy od środka perły
ZEGARY = [dict(x=s * ODL * np.sin(PI / 4), g=PERLA['g'] - ODL * np.cos(PI / 4), z=ZP, r=R, kat=s * PI / 4) for s in (-1, 1)]
Z_KIELICH, Z_CZUB = -978.0, -428.0
_Z = [-2698, -2500, -2260, -2000, -1800, -1560, -1370, -1200, -1080, -1010, Z_KIELICH]
HW = lambda z: np.interp(z, _Z, [84, 82, 82, 84, 87, 91, 95, 99, 105, 113, 121])                                  # pół szerokości trzonu
G0 = lambda z: np.interp(z, _Z, [1106, 1110, 1112, 1146, 1181, 1224, 1254, 1262, 1246, 1220, 1196])               # najdalej wysunięty punkt lica
C = lambda z: np.interp(z, _Z, [46, 48, 50, 60, 70, 84, 92, 100, 118, 138, 150])                                  # głębokość zaokrąglenia lica
SZCZ = lambda z: np.interp(z, [-2580, -2500, -2300, -1900, -1500, -1200, -1060, -1020], [0, 9, 15, 18.5, 17.5, 13, 6, 0])       # pół szerokości szczeliny w licu


def lico(x, z):
    """Lico trzonu: x od −HW do HW → g; w środku czubek łuku, przy krawędziach przechodzi stycznie w ścianę boczną."""
    s = np.clip(np.asarray(x, float) / HW(z), -1, 1); return G0(z) + C(z) * (1 - np.sqrt(np.maximum(1 - np.abs(s) ** 2.2, 0)) ** .95)


def plat(z, u, prawy=True):
    """Punkty półlica: u 0…1 od szczeliny do krawędzi, zagęszczone przy krawędzi."""
    a = SZCZ(z); x = a + (HW(z) - a) * np.sin(u * PI / 2) ** 1.15; return x, lico(x, z)


def trzon(b, detal):
    zz = np.array({2: [-2698, -2600, -2560, -2500, -2400, -2300, -2200, -2100, -2000, -1900, -1800, -1700, -1600, -1500, -1400, -1300, -1200, -1130, -1080, -1040, -1010, -992, Z_KIELICH], 1: [-2698, -2500, -2260, -2000, -1700, -1400, -1200, -1080, -1010, Z_KIELICH], 0: [-2698, -2260, -1800, -1370, -1080, Z_KIELICH]}[detal], float)
    # pasy porcelany i wąskie pionowe szczeliny szkła między nimi; zbiegają się razem z płatkiem
    u = np.array({2: [0, .17, .32, .35, .50, .63, .66, .80, .92, 1.0], 1: [0, .32, .36, .63, .67, 1.0], 0: [0, .5, 1.0]}[detal]); szkla = {2: (2, 5), 1: (1, 3), 0: ()}[detal]
    for s in (-1, 1):
        P = np.stack([np.stack([np.stack([s * plat(z, q)[0], plat(z, q)[1], z]) for z in zz]) for q in u]); m = np.full((len(u) - 1, len(zz) - 1), MUSZLA)
        for k in szkla: m[k] = np.where((zz[1:] <= -1130) & (zz[:-1] >= -2500), SZKLO_M, MUSZLA)
        if detal == 0: fala(b, P if s > 0 else P[::-1], m, ()); continue
        fala(b, P if s > 0 else P[::-1], m if s > 0 else m[::-1], tuple(range(1, len(zz) - 1)))
        if detal > 1:                                                          # żebra po obu stronach szczelin szkła, w górze zbiegają się do kielicha
            for q in (.335 - .03, .335 + .03, .645 - .03, .645 + .03):
                w = zz[(zz >= -2560) & (zz <= -1010)]; x, g = plat(w, q); d = 1e-2; x2, g2 = plat(w, q + d); t = np.stack([x2 - x, g2 - g], 1); n = np.column_stack([s * t[:, 1], -t[:, 0], 0 * w]); f = np.clip(np.minimum((w + 2570) / 160, (-1000 - w) / 160), .12, 1); zebro(b, np.column_stack([s * x, g + .2, w]), 1.8, 3.4 * f, n, MUSZLA, MOSIADZ)
            for q0, q1 in ((.32, .35), (.63, .66)):                            # piętra w szczelinach szkła: białe półki co 32 m
                w = np.arange(-2490, -1140, 32.0); (xa, ga), (xc, gc) = plat(w, q0), plat(w, q1); F = lambda x, g, d, h: np.stack([s * x, g - d, w + h], 1); L_ = [F(xa, ga, .1, 0), F(xc, gc, .1, 0), F(xc, gc, 2.6, .4), F(xa, ga, 2.6, .4)]; H_ = [F(xa, ga, 2.6, 2.2), F(xc, gc, 2.6, 2.2), F(xc, gc, .1, 2.2), F(xa, ga, .1, 2.2)]
                for f, m in (((L_[3], L_[2], L_[1], L_[0])[::-1], LAMPA), ((L_[3], L_[2], H_[1], H_[0]), MUSZLA), ((H_[0], H_[1], H_[2], H_[3]), MUSZLA)): f = np.stack(f, 1); b.kw(f if s > 0 else f[:, ::-1], m)
        # krawędź płatka: biały kant, linia światła, mosiądz
        xk = np.array([HW(z) for z in zz]); gk = np.array([lico(HW(z), z) for z in zz]); w = np.interp(zz, [-2698, -2300, -1100, Z_KIELICH], [3.0, 4.5, 6.5, 8.0]); O = lambda dx, dg: np.column_stack([s * (xk + dx), gk + dg, zz])
        if detal > 1: q = [O(-2.5, -w * 1.9), O(2.4, -w * 1.9 - .5), O(2.6, -w * 1.15), O(1.8, -w * 1.15 + .3), O(1.8, -w * .1), O(2.6, .2), O(2.6, 2.6), O(-.5, 3.0)]; m = [MUSZLA, MUSZLA, MOSIADZ, LAMPA, MOSIADZ, MOSIADZ, MOSIADZ]
        else: q = [O(-2.5, -w * 1.9), O(2.2, -w * 1.5), O(2.2, .2), O(-.5, 1.0)]; m = [MUSZLA, LAMPA, MOSIADZ]
        q = np.stack(q); q = q if s > 0 else q[::-1]; m = np.array(m if s > 0 else m[::-1])[:, None]; fala(b, q, np.broadcast_to(m, (len(q) - 1, len(zz) - 1)), tuple(range(1, len(zz) - 1)) if detal > 1 else ())
    if detal: szczelina(b, detal)
    else: b.siec(np.stack([np.stack([s * SZCZ(zz) * 1.1 + s * 2, [G0(z) - 1.5 for z in zz], zz], 1) for s in (-1, 1)]), np.where((zz[1:] < -1020), CIEPLE, MUSZLA)[None, :])
    boki(b, zz, detal)


def szczelina(b, detal):
    """Wysoka szczelina w osi lica: szkło z ciepłymi piętrami, białe balkoniki, na krawędziach dwie linie światła (wahadło zegara)."""
    z = np.linspace(-2580, -1020, 27 if detal > 1 else 9); a = SZCZ(z); g = np.array([lico(q, w) for q, w in zip(a, z)]); gl = 11.0 * np.clip(a / 9, 0, 1); P = lambda x, d: np.column_stack([x, g + d, z])
    pas = [P(-a - 3.0, -.3), P(-a - 3.0, -2.2), P(-a - .2, -2.2), P(-a, 0 * a), P(-a, gl), P(a, gl), P(a, 0 * a), P(a + .2, -2.2), P(a + 3.0, -2.2), P(a + 3.0, -.3)]; m = [MUSZLA, LAMPA, MOSIADZ, MUSZLA, SZKLO_M, MUSZLA, MOSIADZ, LAMPA, MUSZLA]
    fala(b, np.stack(pas), np.broadcast_to(np.array(m)[:, None], (len(m), len(z) - 1)), tuple(range(1, len(z) - 1)) if detal > 1 else ())
    for q in np.arange(-2540, -1050, 26.0 if detal > 1 else 78.0):
        w = float(SZCZ(q)); h = float(lico(w, q)) + 11.0 * min(1, w / 9)
        if w < 3: continue
        b.kw([[(-w, h - .4, q - 7), (w, h - .4, q - 7), (w, h - .4, q - .2), (-w, h - .4, q - .2)]], CIEPLE)
        if detal > 1: t = np.linspace(-1, 1, 5); e = 6.5 + 5.0 * (1 - t * t); sekcja(b, w * t, [(h, q), (h - e + 1, q), (h - e, q + .8), (h - e, q + 3.0), (h - e + .7, q + 3.0), (h - e + .7, q + 1.9), (h, q + 1.9)], [MACICA, MUSZLA, MUSZLA, MOSIADZ, MUSZLA, POSADZKA])


def boki(b, zz, detal):
    """Ściany boczne z przejazdami torów i przejściami peronów; łączą się z krawędzią lica."""
    for s in (-1, 1):
        G = np.array([lico(HW(z), z) for z in zz])
        def pasek(z0, z1, gd):                                                 # ściana od krawędzi lica do głębokości gd
            w = np.unique(np.concatenate([[z0, z1], zz[(zz > z0) & (zz < z1)]])); f = np.interp(w, zz, G); x = s * np.array([HW(q) for q in w]); Q = np.stack([np.column_stack([x, f, w]), np.column_stack([x, 0 * w + gd, w])]); fala(b, Q if s > 0 else Q[::-1], [MUSZLA] * (len(w) - 1), tuple(range(1, len(w) - 1)))
        if detal == 0:
            pasek(zz[0], zz[-1], T)
            for i in range(3):
                for gc, w, zd, zs, h in WI.przejazdy(i)[:2]: x = s * (HW(zd) + 1.5); P = [(x, gc - w, zd), (x, gc + w, zd), (x, gc + w * .6, zs + h), (x, gc - w * .6, zs + h)]; b.kw([P if s > 0 else P[::-1]], GRAFIT)
            continue
        z_od = zz[0]
        for i in range(3):
            za, zb = K[i].z - 6.0, K[i].z + 62.0; gd = K[i].lico + 5.5; pasek(z_od, za, T); pasek(za, zb, gd); q = Bufor(); WI.bok(q, s, float(HW(za)), gd, T, za, zb, WI.przejazdy(i), MUSZLA, detal)
            dx = (HW(zb) - HW(za)) / (zb - za)                                 # ściana idzie za pochyleniem krawędzi płatka
            for P, m in zip(q.p, q.m): P[..., 0] += s * dx * (P[..., 2] - za); m[(m == KAMIEN) | (m == KAMIEN_J)] = MUSZLA
            b.p += q.p; b.n += q.n; b.m += q.m; z_od = zb
            if detal > 1:                                                      # okap nad przejazdami: muszla osłaniająca wloty
                g = np.linspace(gd - 2, T - 40, 13); x = float(HW(zb - 8)); e = 5 + 7 * np.sin(np.linspace(0, PI, 13)); q = lambda d, z: np.stack([s * (x + d), g, 0 * g + zb - z], 1); Q = np.stack([q(0 * e - 1, 10), q(e - 1.4, 9.4), q(e - .2, 8.6), q(e, 6), q(0 * e - 1, 3)]); m = [MACICA, LAMPA, MUSZLA, MUSZLA]; fala(b, (Q if s > 0 else Q[:, ::-1]).transpose(1, 0, 2), m)
        pasek(z_od, zz[-1], T)


def kielich(b, detal):
    """Brzeg kielicha pod perłą: taras z turkusowym basenem po łuku i palmami, od spodu macica perłowa."""
    z = Z_KIELICH; n = {2: 33, 1: 15, 0: 9}[detal]; x = HW(z) * np.sin(np.linspace(-1, 1, n) * PI / 2); g = lico(x, z); t = np.linspace(-1, 1, n)
    nx, ng = -np.gradient(g, x + 1e-9 * np.arange(n)), np.ones(n); q = np.sqrt(nx ** 2 + 1); N = np.stack([nx / q, ng / q], 1); N[0], N[-1] = (1, 0), (-1, 0)                                # do środka tarasu
    P = lambda d, zz: np.column_stack([x + N[:, 0] * d, g + N[:, 1] * d, np.full(n, zz)])
    if detal == 0: fala(b, np.stack([P(0, z), P(-4, z + 6), P(16, z + 6)], 1), [LAMPA, WODA])
    else: fala(b, np.stack([P(0, z - 1), P(-4.5, z + .5), P(-6, z + 4), P(-5.6, z + 9.6), P(-4.6, z + 9.6), P(-4.4, z + 9.2), P(12, z + 9.2), P(12.2, z + 9.7), P(13.4, z + 9.7), P(13.4, z + 8.5)], 1), [MACICA, LAMPA, MUSZLA, MUSZLA, CYJAN, WODA, MOSIADZ, MUSZLA, MUSZLA], (3,))
    b.wielokat(np.concatenate([P(13 if detal else 15, z + (8.5 if detal else 6)), [(HW(z) - 2, T, z + 8.5), (-HW(z) + 2, T, z + 8.5)]]), POSADZKA)
    for s in (-1, 1): q = [(s * HW(z), g[0], z - .5), (s * HW(z), T, z - .5), (s * (HW(z) - 2), T, z + 8.5), (s * (HW(z) - 2), g[0], z + 8.5)]; b.kw([q if s > 0 else q[::-1]], MUSZLA)
    if detal > 1:
        for i, k in enumerate(np.linspace(-.93, .93, 12)): j = int(round((k + 1) / 2 * (n - 1))); p = P(19 + 5 * (i % 2), z + 8.5)[j]; palma(b, *p, 10 + 3 * (i % 3) / 2, i)


def perla(b, detal, tarcze):
    """Perła: kula z macicy perłowej ścięta dwiema tarczami zegara; w ich obręczach mosiądz, w styku z kielichem pierścień światła."""
    c = A(0, PERLA['g'], ZP); r = PERLA['r']; n, k = {2: (48, 22), 1: (24, 11), 0: (12, 6)}[detal]; f = np.linspace(-PI / 2, PI / 2, k + 1); a = np.arange(n) * 2 * PI / n + PI / n
    Q = np.stack([np.outer(np.cos(a), np.cos(f)), np.outer(np.sin(a), np.cos(f)), np.broadcast_to(np.sin(f), (n, k + 1))], -1); N = Q.copy(); Q = Q * r
    for s in (-1, 1):
        o = A(np.sin(s * PI / 4), -np.cos(s * PI / 4), 0); d = Q @ o; w = d > ODL - 1.0; Q[w] -= (d[w] - ODL + 1.0)[:, None] * o; N[w] = o
    Q = np.concatenate([Q, Q[:1]]); N = np.concatenate([N, N[:1]]); idx = lambda X: np.stack([X[:-1, :-1], X[1:, :-1], X[1:, 1:], X[:-1, 1:]], 2).reshape(-1, 4, 3); b.kw(idx(Q) + c, MACICA, idx(N))
    for q in ZEGARY:
        t = Bufor()
        if detal: tarcza_zegara(t, 0, 0, 0, R, wskazowki=tarcze, obwod=48 if detal > 1 else 24); t.toczenie((0, 0, 0), [(R * 1.19, -4), (R * 1.235, -2), (R * 1.235, 1.5), (R * 1.19, 3)], [MUSZLA, MUSZLA, MUSZLA], 48 if detal > 1 else 24, 'g')
        else: i = np.arange(14) * PI / 7; t.toczenie((0, 0, 0), [(R * 1.22, -4), (R * 1.22, 2), (R, 2)], MOSIADZ, 14, 'g'); t.wielokat(np.column_stack([R * np.cos(i), 0 * i - 2.2, R * np.sin(i)]), TARCZA)
        b.wstaw(t, [(q['x'], q['g'], q['z'], q['kat'])])
    if detal:
        m = 40 if detal > 1 else 20; h = -r + 7.0; ro = np.sqrt(r * r - h * h); b.toczenie(tuple(c), [(ro + 16, -r + 6.5 - 4), (ro + 13, h + 1), (ro + 4, h + 3), (ro + 1.5, h + 2)], [MUSZLA, MOSIADZ, KORAL], m)      # koralowy pierścień schowany między perłą a kielichem


def muszla(b, detal, zc=0.0, skala=1.0, dg=0.0, odchyl=1.0, n_zeb=9):
    """Pół muszli za perłą: wnętrze z macicy ku kanałowi, na plecach żebra zbiegające się ku czubkowi, na krawędziach linia światła."""
    n, k = {2: (16, 20), 1: (8, 9), 0: (4, 4)}[detal]; t = 1 - (1 - np.linspace(0, 1, k + 1)) ** 1.35; z0 = Z_KIELICH + 6; H = (Z_CZUB - z0) * skala; z = z0 + H * t; u = np.linspace(-1, 1, n + 1)
    w = np.interp(z - z0, np.array([0, .16, .30, .46, .60, .74, .86, .95, 1.0]) * H, np.array([120, 134, 138, 128, 107, 76, 44, 17, 1.2]) * (.72 + .28 * skala)); gs = np.interp(t, [0, .3, .6, 1.0], [1384, 1386, 1386, 1388]) + dg; wg = np.interp(t, [0, .25, .5, .8, 1.0], [70, 56, 46, 22, 0]); xc = zc * t ** .7 + odchyl * 30 * np.clip((t - .35) / .65, 0, 1) ** 1.7
    gr = 9.0 * np.clip((1 - t) * 4, .25, 1); mk = tuple(range(1, k))

    def F(q, d=0.0, o=0.0):                                                    # punkt przekroju q: d — w głąb grubości (na plecy), o — wzdłuż powłoki ku krawędzi
        tx, tg = w * PI / 2 * np.cos(q * PI / 2) + 1e-3, -wg * 2.2 * np.abs(q) ** 1.2 * np.sign(q); e = np.hypot(tx, tg); return np.stack([xc + w * np.sin(q * PI / 2) + (-tg * d + tx * o) / e, gs - wg * np.abs(q) ** 2.2 + (tx * d + tg * o) / e, z], 1)
    P, Q = np.stack([F(q) for q in u]), np.stack([F(q, gr) for q in u])
    if detal: fala(b, P, MACICA, mk); fala(b, Q[::-1], MUSZLA, mk)
    else: fala(b, P, MACICA); fala(b, Q[::-1], MUSZLA)
    for e, s in ((0, -1), (-1, 1)):                                            # krawędź: biały kant, szczelina światła, mosiądz
        f = lambda q, d=0.0: F(float(s), gr * q, s * d); r = [f(-.06, -.8), f(-.06, 2.2), f(.12, 2.4), f(.12, 1.6), f(.74, 1.6), f(.74, 2.2), f(1.05, 2.0), f(1.05, -.8)] if detal > 1 else [f(0, -.5), f(.1, 1.2), f(1.0, 1.0)]; m = [MUSZLA, MUSZLA, MOSIADZ, LAMPA, MOSIADZ, MOSIADZ, MUSZLA] if detal > 1 else [LAMPA, LAMPA]
        r = np.stack(r); r = r if s > 0 else r[::-1]; m = np.array(m if s > 0 else m[::-1])[:, None]; fala(b, r, np.broadcast_to(m, (len(r) - 1, k)), mk if detal > 1 else ())
    if detal == 0: return
    v = slice(1, k - 1)
    for q in np.linspace(-1, 1, n_zeb + 2)[1:-1]:                              # plisy muszli od środka i żebra na plecach
        c = np.stack([xc + w * np.sin(q * PI / 2), gs - wg * np.abs(q) ** 2.2, z], 1); f = np.clip((1 - t) * 3, .15, 1); zebro(b, c[v] - A(0, .2, 0), 2.4 * f[v], 3.6 * f[v], (q * .5, -1, 0), MUSZLA)
        if detal > 1: zebro(b, c[v] + A(0, 1, 0) * gr[v, None], 3.0 * f[v], 4.0 * f[v], (-q * .3, 1, 0), MUSZLA)
    if detal > 1:                                                              # szczeliny okien na plecach, co drugie pole
        for q in np.linspace(-1, 1, n_zeb + 2)[1:-2:2]: q0, q1 = q + .05, q + 2 / (n_zeb + 1) - .05; e = slice(3, k - 5); S = np.stack([F(p, gr + .5)[e] for p in (q1, q0)]); fala(b, S, SZKLO_M)


def wieza(detal=2, tarcze=True):
    b = Bufor(); trzon(b, detal); kielich(b, detal); perla(b, detal, tarcze); muszla(b, detal, n_zeb=9 if detal > 1 else 3)
    muszla(b, detal, zc=-46.0, skala=.74, dg=13.0, odchyl=-1.0, n_zeb=5 if detal > 1 else 1); return b


if __name__ == '__main__':
    import sprawdz
    for d in (2, 1, 0): sprawdz.raport(f'perla wieża {d}', wieza(d))
    print(ZEGARY)
