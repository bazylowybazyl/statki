# -*- coding: utf-8 -*-
"""WNĘTRZA KASYN za szybą: automaty do gry, ruletka, stoły do kart, kasa, bar, żyrandole i ludzie przy nich. Wszystko buduje się przy `S.wn = True`
(eksport wypieka światło lamp), własne światło mają tylko ekrany, bębny i klosze. Pozycje: (x, y, z) na podłodze, `kat` obraca przeciwnie do zegara.
"""
import math
import numpy as np
import klasyka as X
import postacie as L
from siatka import A, PI, owal, z_wys, zaokr


def zyrandol(B, S, x, y, z, r=1.1, dok=2, ramion=10, linka=1.0, lampa=True):
    """Żyrandol na łańcuchu: dwa wieńce złotych ramion ze świecami, w środku kryształowa kula i sople."""
    if dok < 2:
        S.rura([(x, y, z + linka), (x, y, z)], .03, 'zloto-okucia', 3); X.tocz(S, x, y, [(.05, -.9, 'krysztal'), (.18, -.5, 'zloto-okucia'), (.05, 0)], 5, z=z); X.tocz(S, x, y, [(r * .96, -.62, 'zloto-okucia'), (r, -.52, 'zloto-okucia'), (r * .92, -.50)], 10, z=z); [S.obrotowa(x + r * .96 * math.cos(a), y + r * .96 * math.sin(a), [(.06, z - .5, 'lampa-cicha'), (0, z - .15)], 3) for a in np.arange(8) * PI / 4]; (B.lampa(x, y, z - .4, 1.0, 2.5) if lampa else None); return
    S.rura([(x, y, z + linka), (x, y, z)], .025, 'zloto-okucia', 4)
    X.tocz(S, x, y, [(0, -.95, 'krysztal'), (.12, -.86, 'krysztal'), (.05, -.74, 'zloto-okucia'), (.16, -.62, 'zloto-okucia'), (.20, -.46, 'zloto-okucia'), (.07, -.30, 'zloto-okucia'), (.10, -.12, 'zloto-okucia'), (.04, 0, 'zloto-okucia'), (0, .02)], 12 if dok > 1 else 6, z=z)
    for w, (rr, zz, ile) in enumerate(((r, -.55, ramion), (r * .58, -.18, ramion // 2 + 1))):
        for i in range(ile):
            a = 2 * PI * (i + .5 * w) / ile; c, s = math.cos(a), math.sin(a); X.tocz(S, x + rr * c, y + rr * s, [(.09, -.05, 'zloto-okucia'), (.10, .0, 'zloto-okucia'), (.03, .02, 'karta'), (.03, .16, 'lampa-cicha'), (.055, .24, 'lampa-cicha'), (0, .40)], 5, z=z + zz)
            if dok < 1: continue
            t = np.linspace(0, 1, 5 if dok > 1 else 3); S.rura([(x + (.12 + (rr - .12) * q) * c, y + (.12 + (rr - .12) * q) * s, z + zz - .10 - .20 * math.sin(PI * q)) for q in t], .022, 'zloto-okucia', 3)
            if dok > 1: q = (i + .5) * 2 * PI / ile + PI * w / ile; X.tocz(S, x + rr * .80 * math.cos(q), y + rr * .80 * math.sin(q), [(0, -.42, 'krysztal'), (.035, -.28, 'krysztal'), (0, -.12)], 4, z=z + zz)
    if lampa: B.lampa(x, y, z - .4, 1.0, 2.5)


def automat(S, x, y, z, kat, nr=0, dok=2, gosc=None):
    """Automat do gry: obła szafka z profilu, pochyły ekran z bębnami, łukowy szyld z żarówek, pulpit z guzikami, stołek; gosc — numer postaci."""
    with S.wstaw((x, y, z), kat):
        b = .40; m = ('ub-czern', 'mahon', 'ub-bordo')[nr % 3]; P = np.array([(.36, 0), (.36, 1.98), (.20, 2.05), (-.16, 2.05), (-.24, 1.92), (-.10, 1.18), (-.34, .98), (-.36, .86), (-.30, .80), (-.30, 0)])      # (głębokość, wysokość), przód w −y
        for e in (-1, 1): S.grupa(); S.lico([(e * b, d, h) for d, h in P], m, kier=(e, 0, 0))
        S.plat([[(-b, d, h) for d, h in P], [(b, d, h) for d, h in P]], lambda i, j: None if j == 4 else 'zloto-okucia' if j in (3, 6) else m, od=(0, 0, 1), gl=False)
        g = lambda t, d: (P[4][0] + (P[5][0] - P[4][0]) * t - d * .98, P[4][1] + (P[5][1] - P[4][1]) * t + d * .19); a0, a1 = g(.90, .012), g(.12, .012); S.lico([(-b + .05, *a0), (b - .05, *a0), (b - .05, *a1), (-b + .05, *a1)], 'bebny', kier=(0, -1, .2), uv=True); q0, q1 = g(1, 0), g(0, 0); S.lico([(-b, *q0), (b, *q0), (b, *q1), (-b, *q1)], 'zloto-okucia', kier=(0, -1, .2))
        if dok > 1:
            t = np.linspace(0, PI, 11); O = np.stack([.44 * np.cos(t), 2.05 + .34 * np.sin(t)], 1); I = np.stack([.30 * np.cos(t), 2.05 + .22 * np.sin(t)], 1); S.plat([[(u, -.17, w) for u, w in I], [(u, -.17, w) for u, w in O]], 'zarowki', kier=(0, -1, 0), uv='pas'); S.lico([(u, -.165, w) for u, w in I], ('zeton-1', 'zeton-2', 'zeton-3')[nr % 3], kier=(0, -1, 0)); S.plat([[(u, -.17, w) for u, w in O], [(u, .02, w) for u, w in O]], 'zloto-okucia', od=(0, 0, 2.05)); S.lico([(u, .02, w) for u, w in O], m, kier=(0, 1, 0))
            for i in range(0, 5, 2): X.tocz(S, -.24 + .12 * i, -.24, [(.035, 0, 'lampa-cicha' if i == 4 else 'karta'), (.032, .025, 'lampa-cicha' if i == 4 else 'karta'), (0, .032)], 5, z=1.07)
            S.rura([(b + .01, .05, 1.0), (b + .10, .05, 1.0), (b + .10, .02, 1.42)], .018, 'stal-ciemna', 5); X.kula(S, (b + .10, .02, 1.46), .045, 'zeton-1', 8, 5)
        stolek(S, 0, -.86, 0, dok)
        if gosc is not None: L.osoba(S, 0, -.80, .23, 90, gosc, 'siedzi', gosc % 3, gosc, poziom=1)


def stolek(S, x, y, z, dok=2, h=.72, m='aksamit'):
    """Stołek barowy: talerz, słupek, podnóżek i miękkie siedzisko."""
    n = 8 if dok > 1 else 6; X.tocz(S, x, y, [(.24, 0, 'zloto-okucia'), (.24, .02, 'zloto-okucia'), (.05, .06, 'zloto-okucia'), (.035, .10, 'zloto-okucia'), (.035, h - .10, 'zloto-okucia'), (.10, h - .08, 'zloto-okucia'), (.17, h - .07, m), (.21, h - .02, m), (.19, h + .03, m), (.08, h + .05, m), (0, h + .05)] if dok else [(.2, h - .1, m), (.2, h, m), (0, h)], n, z=z)


def zetony(S, x, y, z, los, dok=2, ile=4):
    """Kilka słupków żetonów na suknie."""
    if dok < 2: return
    for i in range(ile): a = los.uniform(0, 6.28); r = los.uniform(.02, .16); h = .012 * los.integers(2, 9); X.tocz(S, x + r * math.cos(a), y + r * math.sin(a), [(.022, 0, 'zeton-%d' % (1 + i % 3)), (.022, h, 'karta' if i % 2 else 'zloto-okucia'), (0, h)], 7, z=z)


def ruletka(B, S, x, y, z, kat, dok=2, ludzie=(), nr0=0):
    """Stół do ruletki: mahoniowa rama z miękkim brzegiem, zielone sukno z polami, koło z przegródkami, krupier i gracze."""
    los = np.random.default_rng(nr0 + 3); n = 10 if dok > 1 else 4
    with S.wstaw((x, y, z), kat):
        P = np.vstack([[(1.75, -.72)], zaokr(-1.75, 1.75, -.72, .72, .42, n)[n + 1:-n - 1] if False else zaokr(-1.75, 1.75, -.72, .72, .42, n)]); P = zaokr(-1.75, 1.75, -.72, .72, .42, n); f = lambda d: X.PLAN
        X.wyciag(S, P, [(-.16, .56, 'mahon'), (-.10, .62, 'mahon'), (-.02, .66, 'mahon'), (0, .78, 'mahon'), (.03, .80, 'aksamit'), (.045, .86, 'aksamit'), (.01, .90, 'aksamit'), (-.05, .895, 'mahon'), (-.09, .86, 'mahon'), (-.09, .82)], zamk=True, kat=60); from siatka import odsun; S.lico(z_wys(odsun(P, -.09), .825), 'sukno', kier=(0, 0, 1))
        for sx in (-1.0, 1.0): X.blok(S, sx - .30, sx + .30, -.34, .34, 0, .10, .02, 'mahon', dok=dok); X.tocz(S, sx, 0, [(.24, .10, 'mahon'), (.15, .20, 'mahon'), (.21, .38, 'mahon'), (.13, .52, 'mahon'), (.30, .60)], 14 if dok > 1 else 6)
        k = 36 if dok > 1 else 12; cx = 1.12; X.tocz(S, cx, 0, [(.44, .825, 'orzech'), (.44, .93, 'orzech'), (.41, .95, 'orzech'), (.36, .90, 'orzech'), (.30, .87, 'zloto-okucia'), (.29, .875)], 28 if dok > 1 else 10); a = np.arange(k) * 2 * PI / k; K = lambda r, h: np.stack([cx + r * np.cos(a), r * np.sin(a), np.full(k, h)], 1); S.plat([K(.29, .875), K(.19, .865)], lambda i, j: 'zeton-3' if j == 0 else 'zeton-1' if j % 2 else 'ub-czern', kier=(0, 0, 1), zj=True, gl=False); X.tocz(S, cx, 0, [(.19, .865, 'orzech'), (.08, .90, 'zloto-okucia'), (.03, .92, 'zloto-okucia'), (.03, .99, 'zloto-okucia'), (.05, 1.0, 'zloto-okucia'), (0, 1.03)], 14 if dok > 1 else 6)
        if dok > 1:
            for i in range(12):
                for j in range(3): u, w = -1.40 + i * .155, -.34 + j * .20; S.lico([(u, w, .8285), (u + .14, w, .8285), (u + .14, w + .18, .8285), (u, w + .18, .8285)], 'zeton-1' if (i + j) % 2 else 'ub-czern', kier=(0, 0, 1))
            for i in range(9): zetony(S, los.uniform(-1.45, .5), los.uniform(-.45, .45), .829, los, dok, 3)
        for i, (px, py, kk, poza) in enumerate(((.2, 1.12, -90, 'rozmowa'), (-1.3, -1.12, 84, 'rozmowa'), (-.5, -1.16, 100, 'rozmowa'), (.35, -1.14, 78, 'rozmowa'), (-1.1, 1.14, -80, 'rozmowa'), (-2.25, .1, 0, 'rozmowa'))[:len(ludzie)]): L.osoba(S, px, py, 0, kk, ludzie[i], poza, ludzie[i] % 4, 0 if i == 0 else ludzie[i], poziom=0 if dok > 1 and i == 1 else 1)
    B.lampa(x, y, z + 2.6, .55, 1.2)


def stolik(B, S, x, y, z, kat, dok=2, ludzie=(), nr0=0):
    """Półokrągły stolik do kart: krupier po prostej stronie, gracze na stołkach po łuku."""
    los = np.random.default_rng(nr0 + 11); n = 18 if dok > 1 else 7; t = np.linspace(PI, 2 * PI, n); P = np.stack([1.12 * np.cos(t), .92 * np.sin(t)], 1)
    with S.wstaw((x, y, z), kat):
        from siatka import odsun
        X.wyciag(S, P, [(-.10, .62, 'mahon'), (-.02, .68, 'mahon'), (0, .74, 'aksamit'), (.03, .80, 'aksamit'), (-.02, .845, 'aksamit'), (-.09, .83)], zamk=True, kat=60); S.lico(z_wys(odsun(P, -.09), .822), 'sukno', kier=(0, 0, 1)); X.tocz(S, 0, -.36, [(.38, 0, 'mahon'), (.36, .06, 'mahon'), (.14, .14, 'mahon'), (.18, .36, 'mahon'), (.12, .56, 'mahon'), (.40, .64)], 14 if dok > 1 else 6)
        for i in range(5):
            a = PI * (1.12 + .19 * i); c, s = math.cos(a), math.sin(a)
            if dok > 1: [S.lico([(c * .72 + (u * .5 + j * .05 - .02) * -s + w * c, s * .60 + (u * .5 + j * .05 - .02) * c + w * s, .826 + .002 * j) for u, w in ((-.075, -.05), (.075, -.05), (.075, .05), (-.075, .05))], 'karta', kier=(0, 0, 1)) for j in (0, 1)]; zetony(S, c * .92, s * .76, .824, los, dok, 2)
            stolek(S, 1.42 * c, 1.22 * s, 0, dok, .62)
            if i < len(ludzie) - 1: L.osoba(S, 1.38 * c, 1.18 * s, .13, math.degrees(a) + 180, ludzie[i + 1], 'siedzi', ludzie[i + 1] % 3, ludzie[i + 1], poziom=1)
        if ludzie: L.osoba(S, 0, .42, 0, -90, ludzie[0], 'rozmowa', 1, 0, poziom=1)
    B.lampa(x, y, z + 2.4, .45, 1.2)


def lada(B, S, x, y, z, kat, dl=5.0, dok=2, ludzie=(), bar=True):
    """Bar z butelkami na podświetlonych półkach albo kasa z kratą; za ladą obsługa, przed nią goście."""
    with S.wstaw((x, y, z), kat):
        X.blok(S, -dl / 2, dl / 2, -.32, .32, 0, 1.02, .02, 'mahon', dok=dok); X.wyciag(S, zaokr(-dl / 2 - .06, dl / 2 + .06, -.40, .38, .06, 3 if dok > 1 else 1), [(-.04, 1.02, 'zloto-okucia'), (0, 1.04, 'posadzka-2'), (.01, 1.08, 'posadzka-2'), (0, 1.11, 'posadzka-2'), (-.03, 1.12)], zamk=True); S.lico(z_wys(zaokr(-dl / 2 - .03, dl / 2 + .03, -.37, .35, .06, 3 if dok > 1 else 1), 1.12), 'posadzka-2', kier=(0, 0, 1))
        ile = max(2, int(dl / .9))
        for i in range(ile): u = -dl / 2 + dl * (i + .5) / ile; S.lico([(u - .34, -.326, .16), (u + .34, -.326, .16), (u + .34, -.326, .90), (u - .34, -.326, .90)], 'orzech', kier=(0, -1, 0))
        S.lico([(-dl / 2, -.33, .03), (dl / 2, -.33, .03), (dl / 2, -.33, .07), (-dl / 2, -.33, .07)], 'linia-ciepla', kier=(0, -1, 0))
        if bar:
            S.skrzynka(-dl / 2, dl / 2, 1.30, 1.62, 0, 2.9, 'mahon'); kol = ('zeton-1', 'zeton-3', 'orzech', 'krysztal', 'zeton-2', 'ub-zloty'); los = np.random.default_rng(int(dl * 10))
            for j in range(3):
                h = 1.15 + .52 * j; S.lico([(-dl / 2 + .1, 1.296, h - .04), (dl / 2 - .1, 1.296, h - .04), (dl / 2 - .1, 1.296, h + .40), (-dl / 2 + .1, 1.296, h + .40)], 'schody-cieple', kier=(0, -1, 0)); S.skrzynka(-dl / 2 + .06, dl / 2 - .06, 1.12, 1.30, h - .05, h - .02, 'zloto-okucia', dol='zloto-okucia')
                for i in range(int(dl / (.30 if dok > 1 else .5))): u = -dl / 2 + .2 + i * (.30 if dok > 1 else .5); q = los.uniform(.85, 1.15); X.tocz(S, u, 1.21, [(.036, 0, kol[int(los.integers(6))]), (.038, .16 * q, kol[int(los.integers(6))]), (.013, .23 * q, 'ub-czern'), (.013, .30 * q)], 5 if dok > 1 else 4, z=h - .02)
            for i in range(int(dl / 1.0)): stolek(S, -dl / 2 + .6 + i * 1.0, -.78, 0, dok)
        else:
            for i in range(int(dl / .11) if dok > 1 else 0): S.rura([(-dl / 2 + .06 + i * .11, 0, 1.12), (-dl / 2 + .06 + i * .11, 0, 2.05)], .010, 'zloto-okucia', 3)
            S.belka((-dl / 2, 0, 2.08), (dl / 2, 0, 2.08), .10, .08, 'zloto-okucia')
        for i, nr in enumerate(ludzie): za = i % 2 == 0; L.osoba(S, -dl / 2 + dl * (i + .5) / max(len(ludzie), 1), .82 if za else -.72, 0, -90 if za else 90, nr, 'rozmowa', nr % 4, 0 if za else nr, poziom=1)
    B.lampa(x, y, z + 2.6, .4, 1.5)


def poslupki(S, P, z, dok=2, m='zloto-okucia', lina='aksamit'):
    """Słupki z aksamitną liną po łamanej."""
    P = np.asarray(P, float)
    for i, (x, y) in enumerate(P):
        X.tocz(S, x, y, [(.16, 0, m), (.15, .03, m), (.04, .06, m), (.026, .10, m), (.026, .88, m), (.05, .92, m), (.05, .96, m), (.02, .98, m), (0, 1.04)], 7 if dok > 1 else 5, z=z)
        if i and dok: a, b = P[i - 1], P[i]; t = np.linspace(0, 1, 6 if dok > 1 else 4); S.rura([(*(a + (b - a) * q), z + .92 - .22 * 4 * q * (1 - q)) for q in t], .028, lina, 4 if dok > 1 else 3)
