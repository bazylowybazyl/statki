# MIASTO B · Most Złudzeń: szklany pasaż 4,42 km między Przystanią Zero a koroną zapory, na soczewkowej kratownicy głębokiej na 300 m.
# Układ lokalny: x wzdłuż osi miasta, y w poprzek, z = h nad tarasem; zero w połowie mostu.
from kolo_narzedzia import *
import uklad as U

U0, U1 = -2360.0, 2060.0                            # końce wzdłuż osi od środka Koła
SR, L2 = (U0 + U1) / 2, (U1 - U0) / 2
PRZESEL = 48                                         # pola co 92 m


def spod(t): return 20 - 300 * (1 - t * t)


def most(S):
    n = S.p(PRZESEL, 24, 8); x = np.linspace(-L2, L2, n + 1); e = lambda y, z: np.column_stack([x, np.full(n + 1, float(y)), np.full(n + 1, float(z))]); L = los(3)
    # Skrzynia pomostu z burtami i ścianami ekranów: jeden przekrój w kształcie litery U, zamknięty.
    if S.q == 0: pr = [(0, 20, STAL), (40, 20, STAL), (52, 21, PORC2), (62, 25, PORC), (67, 32, CIEPLE), (67.6, 34, PORC), (69, 37, OKNA), (70, 47, PORC), (73, 49, PORC), (74.5, 54, ZLOTO), (75, 58, ZLOTO), (72.6, 60, GRAFIT), (84.6, 151, ZLOTO), (88, 152.5, ZLOTO), (87.5, 160, PORC), (82, 165, CIEPLE), (80, 165.2, PORC), (78, 160, PORC), (78.4, 152, GRAFIT), (66.6, 60, ZLOTO), (66, 56, PORC2), (64, 53, POSADZKA), (0, 52, None)]
    elif S.q == 1: pr = [(0, 20, STAL), (52, 21, PORC), (67, 32, CIEPLE), (68.5, 36, OKNA), (70, 47, PORC), (75, 58, GRAFIT), (87, 152, ZLOTO), (87, 161, PORC), (79, 163, GRAFIT), (66, 58, PORC2), (64, 53, POSADZKA), (0, 52, None)]
    else: pr = [(0, 20, STAL), (66, 30, CIEPLE), (67.6, 34, PORC2), (75, 58, GRAFIT), (87, 152, PORC), (79, 163, GRAFIT), (65, 55, POSADZKA), (0, 52, None)]
    pp = pr + [(-y, z, c) for y, z, c in pr[-2:0:-1]]; c = [q[2] for q in pr[:-1]]; c = c + c[::-1]; S.bryla(np.stack([e(y, z) for y, z, _ in pp], 1), np.broadcast_to(np.array(c, float), (n, len(pp), 4)), (PORC, PORC))
    # Soczewkowa kratownica: dwa pasy, słupki, krzyżulce, stężenia między pasami, pod spodem różowa linia.
    t = np.linspace(-1, 1, S.p(41, 41, 21)); m = len(t); X, D = t * L2, spod(t); r = S.p(11, 11, 13)
    for z in (-40, 40): S.rura(np.column_stack([X, 0 * X + z, D]), r, STAL, S.p(8, 4, 3))
    i = np.arange(1, m - 1); G_ = lambda i, y: np.column_stack([X[i], 0 * X[i] + y, 0 * X[i] + 21.0]); H = lambda i, y: np.column_stack([X[i], 0 * X[i] + y, D[i]]); j = np.where(i < m // 2, i - 1, i + 1)
    for z in (-40, 40): S.prety(G_(i, z), H(i, z), S.p(4, 4.4, 6), STAL, S.p(6, 3, 3)); (S.prety(G_(np.where(i < m // 2, i + 1, i - 1), z)[i != m // 2], H(i, z)[i != m // 2], S.p(3, 3.4, 6), STAL, S.p(6, 3, 3)) if S.q < 2 else None)
    S.rura(np.column_stack([X, 0 * X, D - 14]), S.p(3.6, 3.8, 5.0), ROZ, S.p(6, 4, 3))
    if S.q < 2: S.prety(H(i, -40), H(i, 40), S.p(3.2, 3.5), GRAFIT, S.p(6, 3)); 
    # Obręcze nad pasażem.
    k = S.p(49, 49, 17); q = np.linspace(-L2 + 4, L2 - 4, k); f = np.linspace(0, PI, S.p(15, 7, 4))
    for a in q: S.rura(np.column_stack([0 * f + a, 82 * np.cos(f), 160 + 56 * np.sin(f)]), S.p(2.6, 3.2, 5), PORC, S.p(6, 3, 3), konce=False)
    if S.q == 2: return
    # Bramy na obu końcach: porcelanowy łuk z ciepłym wnętrzem.
    for z in (-1, 1):
        f = np.linspace(-.10, PI + .10, S.p(25, 9)); R_ = [np.column_stack([0 * f + z * (L2 + a), (96 + b) * np.cos(f), 62 + (150 + b) * np.sin(f)]) for a, b in ((-26, 0), (-26, 16), (14, 26), (22, 20), (22, 4), (14, 0))]; S.bryla(np.stack(R_, 1), np.broadcast_to(np.array([PORC, PORC, CIEPLE, ZLOTO, KABINA, KABINA], float), (len(f) - 1, 6, 4)), (PORC, PORC))
    if S.q: return
    S.prety(H(i[:-1], -40), H(i[1:], 40), 2.0, GRAFIT, 4); S.prety(H(i[:-1], 40), H(i[1:], -40), 2.0, GRAFIT, 4)
    S.prety(H(i, 0) - (0, 0, 14), H(i, 0) + (0, 0, 1), 1.4, GRAFIT, 4)
    for z in (-40, 40): S.pudla(H(i, z) - (0, 0, 9), (22, 25, 18), GRAFIT, spod=True)                                                       # węzły
    # Podłużnice szklanego sklepienia, żebra pod pomostem i słupki ścian.
    for a in (.42, .95, PI / 2, PI - .95, PI - .42): S.rura(np.array([(-L2 + 4, 82 * math.cos(a), 160 + 56 * math.sin(a)), (L2 - 4, 82 * math.cos(a), 160 + 56 * math.sin(a))]), 1.1, ZLOTO, 4)
    q = np.arange(-L2 + 23, L2, 46.0); w = lambda y, h: np.column_stack([q, 0 * q + y, 0 * q + h])
    for z in (-1, 1):
        S.prety(w(0, 18), w(z * 60, 19), 2.6, STAL, 4, 1.6); S.prety(w(z * 60, 19), w(z * 74, 50), 1.8, PORC2, 4)
        q2 = q + 23; e2 = lambda y, h: np.column_stack([q2[:-1:2], 0 * q2[:-1:2] + y, 0 * q2[:-1:2] + h]); S.prety(e2(z * 75.4, 60), e2(z * 87.2, 151), .8, MOSIADZ, 4); S.prety(e2(z * 65.4, 60), e2(z * 77.2, 151), .8, MOSIADZ, 4)                 # listwy ekranu co 92 m
    # Wnętrze: dwa ruchome chodniki ze świetlnym brzegiem, tor kapsuł, donice z zielenią, ławki, lampy w sklepieniu.
    b = lambda y, h, sz, wy, c, g=None: S.pudla([(0, y, h)], (2 * L2 - 60, sz, wy), c, g)
    for z in (-1, 1): b(z * 21, 52, 9, .7, GRAFIT); b(z * 15.6, 52, .9, 1.9, CIEPLE); b(z * 26.4, 52, .9, 1.9, CIEPLE); b(z * 5, 52, 1.2, 1.6, ZLOTO)
    b(0, 52, 6, .8, GRAFIT); q = np.arange(-L2 + 60, L2 - 50, 92.0)
    for z in (-1, 1): S.pudla(np.column_stack([q, 0 * q + z * 47, 0 * q + 52]), (52, 11, 2.2), PORC, ZIELEN); K = np.concatenate([np.column_stack([q + d, 0 * q + z * (47 + (3 if o % 2 else -3)), 0 * q + 54]) for o, d in enumerate((-20, -7, 7, 20))]); S.kepy(K, 3.6, ZIELEN, 1.1, 7 + z); S.pudla(np.column_stack([q + 46, 0 * q + z * 52, 0 * q + 52]), (18, 2.6, 1.3), DREWNO_P); [S.toczona([(5.2, 0, PORC2), (5.2, 1.3, KABINA), (5.2, 4.6, CIEPLE), (7.4, 5.0, PORC), (7.2, 5.6, PORC), (1.2, 7.6, ZLOTO), (.2, 9.4, None)], (a + 46, z * 37, 52), 10, wiek=False) for a in q]
    q = np.linspace(-L2 + 180, L2 - 180, 14) + L.uniform(-60, 60, 14)
    for a in q: u = np.linspace(-1, 1, 7); s = np.sqrt(np.clip(1 - np.abs(u) ** 3.5, .05, 1)); g = np.arange(8) * TAU / 8; S.bryla(np.stack([np.column_stack([0 * g + a + 17 * v, 3.6 * k_ * np.cos(g), 57 + 3.6 * k_ * np.sin(g)]) for v, k_ in zip(u, s)]), np.where((np.arange(8) % 4 < 2)[None, :, None], np.array(OKNA), np.array(PORC)) * np.ones((6, 1, 1)))


def szklo(S):
    """Sklepienie pasażu: jeden arkusz normalną na zewnątrz, cięty na obręczach."""
    q = np.linspace(-L2 + 4, L2 - 4, 49); f = np.linspace(0, PI, 9); P = np.stack([np.column_stack([0 * f + a, 80.6 * np.cos(f), 160 + 54.6 * np.sin(f)]) for a in q]); a, b, c, d = P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, 1:]; S.czworokaty(np.stack([a, b, c, d], 2).reshape(-1, 4, 3), (.30, .42, .46, .474))


def ekrany():
    """Ściany ekranów 4,4 km × 91 m: po obu stronach na zewnątrz i do środka pasażu. Lekko wychylone, bez poziomych cięć."""
    W = []; x = np.linspace(-L2 + 34, L2 - 34, 49); v = np.array([0, .5, 1.0])
    for z in (-1, 1):
        for wew in (0, 1):
            y0, y1 = (75.6, 87.6) if not wew else (65.0, 76.8); u = x if (z < 0) != bool(wew) else -x                                      # plan jest lewoskrętny: patrząc ku +y (w głąb) na prawo jest −x
            u = -u; W.append((f'Ekran Most {"wnętrze " if wew else ""}{"lewy" if z < 0 else "prawy"}', arkusz(np.stack([np.column_stack([u, 0 * u + z * (y0 + (y1 - y0) * q), 0 * u + 61 + 89 * q]) for q in v], 1), np.linspace(-L2 + 34, L2 - 34, 49), v, (0, z * (-1. if wew else 1.), 0))))
    return W


def rozstaw(): x, g = U.osiowo(SR, 0.0, U.KOLO['s']); return dict(most=[(float(x), float(g), 0.0, U.OS, 1, 0)])
def czesci(): return dict(most=czesc(most, dict(nazwa='Most Złudzeń', budzet=60000, jedyny=True, progi=(4000, 13000, 90000)), szklo, ekrany()))
