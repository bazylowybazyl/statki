# -*- coding: utf-8 -*-
"""TARASY I PLACE KASYN: parasole, stoliki z krzesłami, girlandy żarówek, posadzki w dwóch kamieniach i pasy bruku. `dok` jak w `klasyka.py`."""
import math
import numpy as np
import klasyka as X
import postacie as L
from siatka import A, PI, jedn, odsun, owal, z_wys, zaokr


def parasol(S, x, y, z, r=1.45, h=2.55, m1='karmin-ciche', m2='ub-krem', dok=2, kat=0.0):
    """Parasol z ośmiu klinów w dwóch barwach, z falbaną; słup z kulą na czubku. Spód klinów jest osobną warstwą, bo widać go ze stolika."""
    a = kat + np.arange(8) * PI / 4; K = lambda q, zz: np.stack([x + q * np.cos(a), y + q * np.sin(a), np.full(8, z + zz)], 1); g = lambda i, j: m1 if j % 2 else m2
    if not dok: S.plat([K(r, h - .52), K(.02, h)], g, od=(x, y, z), zj=True, gl=False); return
    S.plat([K(r, h - .70), K(r, h - .52), K(r * .5, h - .20), K(.03, h)], g, od=(x, y, z), zj=True, gl=False); S.plat([K(r * .99, h - .55), K(.04, h - .05)], m2, kier=(0, 0, -1), zj=True, gl=False); S.plat([K(r * .985, h - .70), K(r * .985, h - .54)], m2, do=(x, y, z + h - .62), zj=True, gl=False)
    X.tocz(S, x, y, [(.30, 0, 'stal-ciemna'), (.28, .07, 'stal-ciemna'), (.035, .09, 'zloto-okucia'), (.030, h - .02, 'zloto-okucia'), (.07, h + .04, 'zloto-okucia'), (0, h + .12)], 8 if dok > 1 else 4, z=z)
    if dok > 1: [S.rura([(x + .05 * math.cos(q), y + .05 * math.sin(q), z + h - .62), (x + r * .55 * math.cos(q), y + r * .55 * math.sin(q), z + h - .27)], .012, 'zloto-okucia', 3) for q in a]


def namiot(S, x, y, z, r=4.0, h=2.3, dok=2, m1='karmin-ciche', m2='ub-krem', klinow=16, zl='zloto-okucia'):
    """Pasiasty namiot nad okrągłym barem: wklęsły dach, falbana, złota kula na szczycie; z — wysokość falbany."""
    k = klinow; g = 2 if dok > 1 else 1; a = np.arange(k * g) * 2 * PI / (k * g); K = lambda q, zz: np.stack([x + q * np.cos(a), y + q * np.sin(a), np.full(k * g, z + zz)], 1); t = np.linspace(0, 1, 6 if dok > 1 else 4 if dok else 2)
    S.plat([K(r, 0), K(r, .30), *[K(r * (1 - q) ** 1.0 + .05, .30 + h * q ** 1.55) for q in t[1:]]], lambda i, j: m1 if (j // g) % 2 else m2, od=(x, y, z - 2), zj=True, gl=False); S.plat([K(r * .985 * (1 - q) + .05, .24 + h * .95 * q ** 1.55) for q in t], m2, kier=(0, 0, -1), zj=True, gl=False); S.plat([K(r * .98, .0), K(r * .98, .27)], m2, do=(x, y, z + .13), zj=True, gl=False) if dok else None
    X.tocz(S, x, y, [(.10, h + .2, zl), (.22, h + .42, zl), (.10, h + .62, zl), (0, h + 1.1)], 10 if dok > 1 else 5, z=z)
    for i in range(k if dok else 0): q = 2 * PI * i / k; S.rura([(x + r * .97 * math.cos(q), y + r * .97 * math.sin(q), z - 2.6), (x + r * .97 * math.cos(q), y + r * .97 * math.sin(q), z + .1)], .035, zl, 6 if dok > 1 else 3) if i % 2 == 0 else None


def krzeslo(S, x, y, z, kat, dok=2, m='zloto-okucia', sied='ub-krem'):
    """Lekkie krzesło kawiarniane, przód w +x."""
    with S.wstaw((x, y, z), kat):
        if dok < 2: S.skrzynka(-.20, .20, -.20, .20, .40, .46, sied); S.skrzynka(-.22, -.18, -.18, .18, .46, .88, m); return
        X.tocz(S, 0, 0, [(.21, .43, sied), (.19, .475, sied), (0, .48)], 6)
        for u, w in ((.15, .14), (.15, -.14), (-.15, .14), (-.15, -.14)): S.rura([(u, w, .43), (u * 1.25, w * 1.25, 0)], .013, m, 3)
        t = np.linspace(-1, 1, 5); S.rura([(-.17 - .05 * (1 - q * q), .19 * q, .46 + .42 * math.sqrt(max(1 - q ** 4, 0))) for q in t], .014, m, 3)


def stolik_kawiarniany(S, x, y, z, dok=2, nr=0, parasol_=True, ludzie=2, kat=0.0, m1='karmin-ciche', krzesel=3):
    """Okrągły stolik z krzesłami; `ludzie` — ile osób siedzi. Przy świetle wieczoru dół oświetla lampka na blacie."""
    k = kat + nr * .7
    if dok: X.tocz(S, x, y, [(.24, 0, 'stal-ciemna'), (.22, .03, 'stal-ciemna'), (.03, .06, 'zloto-okucia'), (.03, .70, 'zloto-okucia'), (.40, .71, 'posadzka'), (.42, .73, 'posadzka'), (.41, .755, 'posadzka'), (0, .76)] if dok > 1 else [(.05, 0, 'stal-ciemna'), (.05, .70, 'posadzka'), (.42, .73, 'posadzka'), (0, .76)], 12 if dok > 1 else 7, z=z)
    if dok > 1: X.kula(S, (x + .12, y + .10, z + .83), .06, 'lampa-cicha', 6, 3); [X.tocz(S, x + .22 * math.cos(q), y + .22 * math.sin(q), [(.03, 0, 'krysztal'), (.008, .03, 'krysztal'), (.035, .13, m_), (.030, .20)], 4, z=z + .76) for q, m_ in ((k + 2.0, 'ub-zloty'), (k + 4.4, 'zeton-1'))]
    for i in range(krzesel):
        q = k + 2 * PI * i / krzesel; cx, cy = x + .82 * math.cos(q), y + .82 * math.sin(q)
        if dok: krzeslo(S, cx, cy, z, math.degrees(q) + 180, dok)
        if i < ludzie and dok: L.osoba(S, cx, cy, z - .03, math.degrees(q) + 180, nr * 3 + i, 'siedzi', i, nr + i * 2, 0 if dok > 2 else 1)
    if parasol_: parasol(S, x, y, z, dok=dok, m1=m1, kat=k)


def girlanda(S, p0, p1, zwis=.5, odstep=.6, r=.07, dok=2, faza=0):
    """Przewód z żarówkami między dwoma słupami."""
    p0, p1 = A(*p0), A(*p1); t = np.linspace(0, 1, 9 if dok > 1 else 5); L_ = np.array([p0 + (p1 - p0) * q - np.array((0, 0, 4 * zwis * q * (1 - q))) for q in t])
    if dok: S.rura(L_, .012, 'stal-ciemna', 3)
    return X.rzad_zarowek(S, L_ - (0, 0, .03), (0, 0, -1), odstep if dok > 1 else odstep * 2, r if dok > 1 else r * 1.3, faza, dok=min(dok, 2), q=6) if dok else faza


def szachownica(S, x0, x1, y0, y1, z, bok, m1, m2, rama=.35, m3=None, wzor='kwadrat', poza=None):
    """Posadzka w dwóch kamieniach z obramieniem; `poza(x, y)` pomija płytki pod ścianą."""
    if rama: g = lambda a, b, c, d: S.lico([(a, c, z), (b, c, z), (b, d, z), (a, d, z)], m3 or m2, kier=(0, 0, 1)); g(x0, x1, y0, y0 + rama); g(x0, x1, y1 - rama, y1); g(x0, x0 + rama, y0 + rama, y1 - rama); g(x1 - rama, x1, y0 + rama, y1 - rama); x0, x1, y0, y1 = x0 + rama, x1 - rama, y0 + rama, y1 - rama
    nx, ny = max(1, round((x1 - x0) / bok)), max(1, round((y1 - y0) / bok)); X_, Y_ = np.linspace(x0, x1, nx + 1), np.linspace(y0, y1, ny + 1)
    for i in range(nx):
        for j in range(ny):
            if poza and poza((X_[i] + X_[i + 1]) / 2, (Y_[j] + Y_[j + 1]) / 2): continue
            S.lico([(X_[i], Y_[j], z), (X_[i + 1], Y_[j], z), (X_[i + 1], Y_[j + 1], z), (X_[i], Y_[j + 1], z)], m1 if (i + j) % 2 else m2, kier=(0, 0, 1))


def pas(S, P, d0, d1, z, m='kamien-3', zamk=True, dok=2):
    """Pas bruku wzdłuż obrysu między odsunięciami d0 i d1."""
    I, O = odsun(P, d0, zamk), odsun(P, d1, zamk); S.plat([z_wys(I, z), z_wys(O, z)], m, kier=(0, 0, 1), zj=zamk, gl=False)


def lezak(S, x, y, z, kat, dok=2, m='ub-krem', rama='orzech'):
    """Leżak przy basenie, nogi w +x: rama, materac złamany pod plecami, zagłówek."""
    with S.wstaw((x, y, z), kat):
        P = [(-.95, .74), (-.30, .34), (.95, .32)]; g = lambda e, d: [(u, e * .30, w + d) for u, w in P]; S.plat([g(1, .08), g(-1, .08)], m, kier=(0, 0, 1)); [S.plat([g(e, .08), g(e, -.02)], m, kier=(0, e, 0)) for e in (-1, 1)]; S.lico([(P[0][0], e * .30, P[0][1] + d) for e, d in ((-1, -.02), (1, -.02), (1, .08), (-1, .08))], m, kier=(-1, 0, 0)); S.lico([(.95, e * .30, .32 + d) for e, d in ((-1, -.02), (1, -.02), (1, .08), (-1, .08))], m, kier=(1, 0, 0))
        if dok > 1: S.skrzynka(-.34, .97, -.33, .33, .24, .30, rama, dol=rama); [S.skrzynka(u - .03, u + .03, w - .03, w + .03, 0, .26, rama) for u in (-.28, .90) for w in (-.29, .29)]; S.rura([(-.90, -.22, .84), (-.90, .22, .84)], .055, 'karmin-ciche', 6, (True, True)); S.plat([[(-.92, -.31, .70), (-.55, -.31, .26)], [(-.92, .31, .70), (-.55, .31, .26)]], rama, kier=(-.6, 0, -.8))


def basen(S, x0, x1, y0, y1, z, dok=2, szer=1.2, r=.8, deska='drewno'):
    """Basen na dachu: podwyższony kamienny brzeg, woda świecąca nocą, drewniany pomost dookoła, drabinka."""
    n = 6 if dok > 1 else 3 if dok else 1; P = zaokr(x0, x1, y0, y1, r, n); Q = zaokr(x0 - szer, x1 + szer, y0 - szer, y1 + szer, r + szer * .5, n); S.plat([z_wys(P, z + .16), z_wys(Q, z + .16)], deska, kier=(0, 0, 1), zj=True, gl=False); X.wyciag(S, Q, [(0, z, 'kamien-4'), (0, z + .16, 'kamien-4'), (-.05, z + .165)], zamk=True); X.wyciag(S, P, [(.10, z + .165, 'kamien-4'), (.08, z + .24, 'kamien-4'), (-.16, z + .24, 'kamien-4'), (-.20, z + .20, 'kamien-4'), (-.20, z + .10)], zamk=True); S.lico(z_wys(odsun(P, -.19), z + .15), 'woda', kier=(0, 0, 1))
    if dok > 1: [S.rura([(x1 - .1, (y0 + y1) / 2 + e * .25, z + .05), (x1 - .1, (y0 + y1) / 2 + e * .25, z + .95), (x1 + .28, (y0 + y1) / 2 + e * .25, z + .95), (x1 + .34, (y0 + y1) / 2 + e * .25, z + .24)], .022, 'stal-ciemna', 6) for e in (-1, 1)]


def szklany_dach(S, x0, x1, y0, y1, z, h=1.9, dok=2, m='kamien-4', szklo='szklo-hali', pol=1.6, scieta=True):
    """Świetlik w dachu: kamienny próg, szklany namiot ze złotymi szczeblinami i kalenicą. Nocą świeci miękko od środka."""
    X.wyciag(S, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], [(.22, z, m), (.22, z + .42, m), (.26, z + .46, m), (.26, z + .54, m), (0, z + .60)], zamk=True); wx, wy = x1 - x0, y1 - y0; dl = wy > wx; k = min(wx, wy) / 2; e = k if scieta else 0; z0, z1 = z + .58, z + .58 + h
    if dl: A0, B0 = ((x0 + x1) / 2, y0 + e, z1), ((x0 + x1) / 2, y1 - e, z1)
    else: A0, B0 = (x0 + e, (y0 + y1) / 2, z1), (x1 - e, (y0 + y1) / 2, z1)
    N = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)]; pola = [([N[0], N[1], A0], (0, -1, .5)), ([N[1], N[2], B0, A0], (1, 0, .5)), ([N[2], N[3], B0], (0, 1, .5)), ([N[3], N[0], A0, B0], (-1, 0, .5))] if dl else [([N[0], N[1], B0, A0], (0, -1, .5)), ([N[1], N[2], B0], (1, 0, .5)), ([N[2], N[3], A0, B0], (0, 1, .5)), ([N[3], N[0], A0], (-1, 0, .5))]
    for P, kier in pola: S.grupa(); S.lico(P, szklo, kier=kier)
    if not dok: return
    b = .10 if dok > 1 else .14; zl = 'zloto-okucia'; g = lambda a, c, q=b: S.belka(tuple(a), tuple(c), q, q * .8, zl); g(A0, B0, b * 1.5); [g(n_, A0 if (np.hypot(n_[0] - A0[0], n_[1] - A0[1]) < np.hypot(n_[0] - B0[0], n_[1] - B0[1])) else B0, b * 1.2) for n_ in N]; ile = max(2, int(round((wy if dl else wx) / (pol if dok > 1 else pol * 2))))
    for i in range(1, ile):
        t = i / ile
        for s in (-1, 1):
            if dl: y = y0 + wy * t; q = min((y - y0) / max(e, 1e-6), (y1 - y) / max(e, 1e-6), 1.0); x = x0 if s < 0 else x1; g((x, y, z0 + .02), (x + ((x0 + x1) / 2 - x) * q, y, z0 + h * q + .02), b * .7)
            else: x = x0 + wx * t; q = min((x - x0) / max(e, 1e-6), (x1 - x) / max(e, 1e-6), 1.0); y = y0 if s < 0 else y1; g((x, y, z0 + .02), (x, y + ((y0 + y1) / 2 - y) * q, z0 + h * q + .02), b * .7)


def komin(S, x, y, z, a=1.5, b=.9, h=2.6, dok=2, m='kamien', nasad=3):
    """Kamienny komin z gzymsem i ceramicznymi nasadami."""
    P = [(x - a / 2, y - b / 2), (x + a / 2, y - b / 2), (x + a / 2, y + b / 2), (x - a / 2, y + b / 2)]; X.wyciag(S, P, [(.10, z, 'kamien-2'), (.10, z + .30, 'kamien-2'), (0, z + .40, m), (0, z + h - .55, 'kamien-4'), (.06, z + h - .50, 'kamien-4'), (.06, z + h - .40, 'kamien-4'), (.20, z + h - .22, 'kamien-4'), (.20, z + h - .08, 'kamien-4'), (-.2, z + h)], zamk=True); S.lico(z_wys(np.array(P) * .999 + np.array((x, y)) * .001, z + h), 'kamien-3', kier=(0, 0, 1))
    for i in range(nasad if dok else 0): X.tocz(S, x - a / 2 + a * (i + .5) / nasad, y, [(.17, 0, 'blacha-2'), (.13, .30, 'blacha-2'), (.17, .40, 'blacha-2'), (.17, .48, 'blacha-2'), (.10, .50, 'ub-czern'), (0, .46)], 10 if dok > 1 else 5, z=z + h - .02)


def zywoplot(S, P, z, h=.55, w=.7, m='zywoplot', g='zywoplot-2', zamk=False):
    """Przycięty żywopłot po łamanej."""
    X.wyciag(S, P, [(w / 2, z, m), (w / 2, z + h, g), (-w / 2, z + h, m), (-w / 2, z)], zamk=zamk, konce=(not zamk, not zamk), kat=30)


def parter(S, x0, x1, y0, y1, z, dok=2):
    """Francuski parter w trawniku: żywopłot z przejściami po czterech stronach, w środku okrągły klomb, w rogach wycięte ćwiartki."""
    cx, cy, a, b = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2; d = 1.0; r = min(a, b) * .30
    for sx in (-1, 1):
        for sy in (-1, 1): c = (cx + sx * a, cy + sy * b); t = np.linspace(0, PI / 2, 5 if dok else 2); L = [(cx + sx * d, c[1])] + [(c[0] - sx * r * math.cos(q), c[1] - sy * r * math.sin(q)) for q in t] + [(c[0], cy + sy * d)]; zywoplot(S, L, z)
    k = np.arange(20 if dok > 1 else 10 if dok else 6) * 2 * PI / (20 if dok > 1 else 10 if dok else 6); R = lambda q: np.stack([cx + q * np.cos(k), cy + q * np.sin(k)], 1); zywoplot(S, R(1.75), z, .45, .5, zamk=True); S.lico(z_wys(R(1.5), z + .10), 'posadzka-2', kier=(0, 0, 1))
