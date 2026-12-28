# DOLNA ŚCIANA: brzeg muszli. Dwie porcelanowe wargi i świecąca arkada między nimi, co 29,3 km kolumna-wieża z kulami w obie strony (ku Ziemi i ku kosmosowi).
# Górna warga trzyma się kolumn i opada między nimi, więc brzeg jest falą, a nie murem. Moduł sięga od osi jednej kolumny (x = 0) do osi następnej (x = 29,3).
import numpy as np
from bryly import Bufor, krzywa, rowno, norm, styczne, gladko, PI
from miara import ZEBRO, ODNOGA_R, ODNOGA_Z, ODNOGA_LAD
from tworzywa import *

POL = ZEBRO / 2
OS_WIEZY = -152.45                                 # z osi kolumny
KORONA, STOPA = -11.6, 6.3                         # b obu koron
ZERO_WARGI = .4


def ksztalt(x, brama=False):
    """Krawędź arkady e(x) i grzbiet c(x), oba jako b. x od osi kolumny."""
    q = np.clip(np.abs(x) / POL, 0, 1); luk = 1 - (1 - q) ** 2.4; e = -3.0 - 2.7 * luk; c = -10.7 + 2.0 * luk
    if brama: s = POL - np.abs(x); k = 1 - gladko(1.2, 8.5, s); e = e + 1.35 * k; c = c + 1.35 * k
    return e, c


def zbuduj(det=2, brama=False):
    B = Bufor(); nx = {2: 97, 1: 41, 0: 13}[det]; ile = {2: 1, 1: 2, 0: 4}[det]; X = np.linspace(0, 2 * POL, nx); wx = np.where(X <= POL, X, X - 2 * POL); e, c = ksztalt(wx, brama); kol = np.exp(-(wx / 1.9) ** 2) * .42

    def pas(f, m, mat, n):
        P = []
        for i, x in enumerate(X): q = krzywa(f(e[i], c[i], kol[i]), n) if n else np.asarray(f(e[i], c[i], kol[i]), float); P.append(np.column_stack([np.full(len(q), x), q]))
        P = np.array(P); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[nx // 4], axis=0), axis=1))]); B.siec(P, mat, np.stack(np.meshgrid(X, d, indexing='ij'), -1))
    g = {2: 26, 1: 12, 0: 6}[det]
    # dolna warga: od pleców miękkim łukiem do krawędzi arkady
    pas(lambda e, c, k: [(4.0, -140.9), (4.7, -141.5)], 0, STAL, 0)
    pas(lambda e, c, k: [(4.7, -141.5), (5.15, -144.4), (4.95, -147.4), (4.0, -149.9 - k * .4), (2.6, -151.5 - k), (1.35, -152.25 - k), (.75, -152.3 - k)], 0, PORC, g)
    pas(lambda e, c, k: [(.75, -152.3 - k), (.52, -152.2 - k)], 0, ZLOTO, 0); pas(lambda e, c, k: [(.52, -152.2 - k), (ZERO_WARGI, -151.9), (ZERO_WARGI, -151.3)], 0, PORC_C, 0)
    # wnętrze arkady: pokład, ściana sterowni, strop z listwą i ukrytą lampą, która myje ścianę
    pas(lambda e, c, k: [(ZERO_WARGI, -151.3), (ZERO_WARGI, -149.2)], 0, POKLAD, 0); pas(lambda e, c, k: [(ZERO_WARGI, -149.2), ((e + ZERO_WARGI) / 2, -149.0), (e, -149.2)], 0, GALERIA, 0)
    pas(lambda e, c, k: [(e, -149.2), (e, -150.75)], 0, PORC_C, 0); pas(lambda e, c, k: [(e, -150.75), (e, -151.0)], 0, LAMPA, 0); pas(lambda e, c, k: [(e, -151.0), (e, -151.35), (e + .10, -151.75), (e + .02, -152.15 - k)], 0, PORC_C, 0)
    # górna warga: brzuch, szyja, grzbiet zagięty ku lądowi
    pas(lambda e, c, k: [(e + .02, -152.15 - k), (e - .20, -152.32 - k)], 0, ZLOTO, 0)
    pas(lambda e, c, k: [(e - .20, -152.32 - k), (e + .24 * (c - e), -152.62 - k), (e + .50 * (c - e), -152.42 - k), (e + .74 * (c - e), -151.75 - k * .7), (e + .885 * (c - e), -151.0 - k * .4)], 0, PORC, g)
    a = lambda e, c, k, t: (e + t * (c - e), -151.0 - k * .4 + (t - .885) * 9.0)
    pas(lambda e, c, k: [a(e, c, k, .885), (a(e, c, k, .885)[0] - .02, a(e, c, k, .885)[1] + .14)], 0, GRAFIT, 0); pas(lambda e, c, k: [(a(e, c, k, .885)[0] - .02, a(e, c, k, .885)[1] + .14), (a(e, c, k, .885)[0] - .11, a(e, c, k, .885)[1] + .17)], 0, CIEPLA, 0)
    pas(lambda e, c, k: [(a(e, c, k, .885)[0] - .11, a(e, c, k, .885)[1] + .17), (c + .22, -150.25), (c + .02, -149.75), (c - .02, -149.35), (c + .22, -149.0)], 0, PORC, max(5, g // 2))
    pas(lambda e, c, k: [(c + .22, -149.0), (c + .34, -148.95)], 0, ZLOTO, 0)                    # rowek kotwy tarczy
    pas(lambda e, c, k: [(c + .34, -148.95), (c + 1.6, -148.6), (-7.35, -147.9), (-6.55, -146.6), (-6.35, -144.6)], 0, PORC_C, g)
    # żebra arkady: rozszerzają się ku obu wargom, otwory mają miękkie łuki
    kr = ZEBRO / 20 * ile; n0 = 20 // ile
    for i in range(n0):
        x = (i + .5) * kr; xw = x if x <= POL else x - 2 * POL
        if abs(xw) < 1.7: continue
        e1, _ = ksztalt(np.array([xw]), brama); e1 = float(e1[0]); m = {2: 25, 1: 11, 0: 5}[det]; b = np.linspace(ZERO_WARGI, e1, m); q = np.abs(np.linspace(-1, 1, m)); gr = (.085 + (kr * .43 - .085) * q ** 7) if det else np.full(m, .2)
        z1 = -151.3; ps = [(-1, .0), (-1, .80), (-.55, 1.0), (.55, 1.0), (1, .80), (1, .0)]; P = np.array([[(x + u * t, y, -149.2 + v * (z1 + 149.2)) for u, v in ps] for y, t in zip(b, gr)]); B.siec(P, [PORC, PORC, PORC_G, PORC, PORC])
    return B


def trzon(det=2):
    """Żłobkowany trzon kolumny między dwoma końcami wieży z gry (te same korony i kule na obu końcach)."""
    B = Bufor(); r = 1.085; m = {2: 168, 1: 56, 0: 16}[det]; a = np.linspace(0, 2 * PI, m + 1); zl = 1 - .045 * (np.maximum(0, np.cos(a * 28)) ** .7 if det == 2 else 0); h0, h1 = KORONA + 2.73, STOPA - 2.73; H = [h0]
    for t in (.10, .5, .90): H += [h0 + t * (h1 - h0) - .32, h0 + t * (h1 - h0) - .30, h0 + t * (h1 - h0) + .30, h0 + t * (h1 - h0) + .32]
    H += [h1]; P = np.array([[(np.cos(q) * r * (1.055 if 0 < j < len(H) - 1 and (j - 1) % 4 in (1, 2) else z), y, OS_WIEZY + np.sin(q) * r * (1.055 if 0 < j < len(H) - 1 and (j - 1) % 4 in (1, 2) else z)) for j, y in enumerate(H)] for q, z in zip(a, np.broadcast_to(zl, a.shape))]); mat = [PORC_G if (j - 1) % 4 != 1 else ZLOTO for j in range(len(H) - 1)]; mat = [PORC_G] + [(ZLOTO, PORC, ZLOTO, PORC_G)[(j - 1) % 4] for j in range(1, len(H) - 1)]
    B.siec(P, mat, np.stack(np.meshgrid(a * r, np.array(H) - h0, indexing='ij'), -1))
    for t in (.10, .90): y = h0 + t * (h1 - h0); B.toczenie((0, y, OS_WIEZY), (0, 1, 0), [(r * 1.075, -.055), (r * 1.075, .055)], CIEPLA, 48 if det else 12)
    return B


def wachlarz(det=2):
    """Brama odnogi. Z piasty na dolnej wardze wyrasta jedenaście smukłych prętów; pod szyną każdy rozchyla się w dwa ramiona, które spotykają sąsiadów
    w okrągłych łukach. Dołem spina je porcelanowa muszla. Niesie łuk o promieniu 13,5 km, z daleka czyta się jako jeden rozłożony wachlarz."""
    B = Bufor(); O = np.array([0, ODNOGA_LAD + ODNOGA_R, ODNOGA_Z]); KR = np.radians(14.0); F0 = np.radians(20.0); RS, RK = 7.6, ODNOGA_R - 1.02; m = 30 if det else 10
    kier = lambda f: np.stack([0 * f, -np.cos(f), -np.sin(f)], -1); bok = lambda f: np.stack([0 * f, np.sin(f), -np.cos(f)], -1); przekroj = [(-1, -.09), (-1, .09), (-.62, .70), (0, 1), (.62, .70), (1, .09), (1, -.09), (.62, -.70), (0, -1), (-.62, -.70)]
    barwy = [ZLOTO, PORC_G, PORC_G, PORC_G, PORC_G, ZLOTO, PORC_G, PORC_G, PORC_G, PORC_G]

    def pret(C, w, g):
        T = styczne(C); X = np.repeat([[1.0, 0, 0]], len(C), 0); U = norm(np.cross(X, T)); B.ksztalt(C, U, X, np.stack([np.stack([u * w, v * g], -1) for u, v in przekroj], 1), barwy, (PORC_G, PORC_G))
    for i in range(11):
        f = F0 + KR * i; q = np.linspace(0, 1, m); r = 1.4 + (RS - 1.4) * q; pret(O + kier(np.full(m, f)) * r[:, None], .16 + .17 * np.sin(PI * np.clip(q * .9, 0, 1)) ** 1.1, .24 + .18 * np.sin(PI * q * .8))
        if det: B.toczenie(O + kier(np.array([f]))[0] * (RS - .3), kier(np.array([f]))[0], [(.30, -.22), (.44, -.12), (.44, .12), (.30, .22)], ZLOTO, 20)
        for zn in (-1, 1):
            th = q * PI / 2; ff = f + zn * KR / 2 * (1 - np.cos(th)); rr = RS - .25 + (RK - RS + .25) * np.sin(th); pret(O + kier(ff) * rr[:, None], .20 - .08 * q, .30 - .10 * q)
    # muszla: między prętami opada łukiem, przy prętach sięga wyżej
    n = 11 * (14 if det else 6); f = np.linspace(F0 - KR * .62, F0 + KR * 10.62, n); fala = np.abs(np.cos(PI * (f - F0) / KR)); kr = 3.5 + 1.9 * fala ** 3; gr = .12 + .13 * fala ** 2
    for x in (-1, 1):
        P = np.stack([O + kier(f) * (1.3 + (kr - 1.3) * k)[:, None] + np.array([x, 0, 0]) * (gr * (1 - .75 * k ** 3))[:, None] for k in (0, .3, .6, .85, 1.0)], 1); B.siec(P, PORC_G)
    B.siec(np.stack([O + kier(f) * kr[:, None] + np.array([x, 0, 0]) * (gr * .25)[:, None] for x in (-1, 1)], 1), ZLOTO)
    for x in (-1, 1): B.toczenie(O, (x, 0, 0), [(2.5, .0), (2.5, .42), (2.3, .60), (2.18, .60), (2.12, .50), (1.5, .50), (1.42, .62), (.8, .82), (.0, .88)], [PORC, PORC_G, ZLOTO, ZLOTO, CIEPLA, PORC, PORC_G, PORC_G], 72 if det else 24, ref=(0, 1, 0))
    return B
