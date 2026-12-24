# TARASY PALMA NOVA od korony ściany do poziomu miasta (281 m w górę, pole 946 m): dwadzieścia białych warstw po 14 m układa się jak poziomice
# plaży, w zatokach spada woda, w środku odmiany 'rotunda' stoi szklana muszla nad zejściem na perony. Schody leżą tam, gdzie w `taras.py`
# (te same biegi i spoczniki), więc tłum chodzi po tych samych miejscach. Na stykach pól wszystkie poziomice wracają do linii schodów.
import numpy as np
import taras as TA
from siatka import A, PI, Bufor, _norm
from barwy import *
from drobne import bufor, kiosk, schody_ruchome
from perla_bryly import fala, garb, lampa_perla, lezaki, los_plata, palma, platy, probki, zarosla, zebro
from wymiary import L, PER, W

P2 = L / 2
T = W.taras
Z0, Z1 = TA.Z0, TA.Z1
WARSTW = {2: 20, 1: 10, 0: 5}
MUR = 5.0                                    # gruby policzek między schodami a tarasami
JASNE = {KAMIEN: MUSZLA, KAMIEN_J: MUSZLA, KAMIEN_C: MACICA, GRANAT: MACICA, COKOL: MUSZLA}


def rozjasnij(q):
    """Moduł wersji klasycznej w porcelanie: granat i kamień zmienia na biel i macicę."""
    for m in q.m:
        for a, c in JASNE.items(): m[m == a] = c
    return q


def odcinki(odmiana):
    """→ (schody [(x0, x1)…], tarasy [(x0, x1)…])."""
    e = 7.0 + MUR
    if odmiana == 'rotunda': return [(-272, -148), (148, 272)], [(-P2, -272 - e + 1), (-148 + e - 1, 148 - e + 1), (272 + e - 1, P2)]
    return [(-90, 90)], [(-P2, -90 - e + 1), (90 + e - 1, P2)]


def cofniecie(x, odmiana):
    """Δ(x): o ile najniższa poziomica cofa się w głąb (zatoka) albo wysuwa ku kanałowi (cypel, ujemne). Na schodach i na stykach pól 0."""
    x = np.abs(np.asarray(x, float))
    if odmiana == 'rotunda': return np.where(x < 142, 205 * (1 - np.clip(x / 137, 0, 1) ** 6), -20 * garb(x, 322, 40) + 88 * garb(x, 398, 66))
    return -22 * garb(x, 140, 44) + 150 * garb(x, 276, 104) - 24 * garb(x, 412, 52)


def poziomica(x, z, odmiana):
    """Lico warstwy o spodzie na wysokości z: g(x)."""
    t = (np.asarray(z, float) - Z0) / (Z1 - Z0); q = np.clip(t * TA.N, 0, TA.N - 1e-6); i = np.floor(q); g = TA.G0 + i * (TA.BIEG + TA.SPOCZNIK) + TA.BIEG * np.minimum(q - i + .09, 1); ax = np.abs(x)
    env = garb(ax, 372, 100) if odmiana == 'rotunda' else garb(ax, 285, 187); return g + cofniecie(x, odmiana) * (1 - t) ** 1.15 + 9.0 * env * np.sin(ax / 21.0 + t * 9.0)


ZATOKI = {'rotunda': ((0.0, 24.0), (-398.0, 11.0), (398.0, 11.0)), 'ogrody': ((-276.0, 19.0), (276.0, 19.0))}         # kaskady: (x, połowa szerokości)


def tarasy(b, x0, x1, odmiana, detal, r):
    """Warstwy jednego odcinka: szkło w cieniu, spód z macicy, wypukły biały okap, na wierzchu ogród, basen albo kaskada."""
    n = WARSTW[detal]; dz = (Z1 - Z0) / n; f = lambda x: np.stack([poziomica(x, Z0, odmiana), poziomica(x, Z0 + 140, odmiana)]); m = {2: 22, 1: 9, 0: 4}[detal] if x1 - x0 < 300 else {2: 36, 1: 14, 0: 6}[detal]; xs = probki(x0, x1, f, m); kon = np.clip(np.minimum(xs - x0, x1 - xs) / 7, 0, 1); kon[0 if x0 < -P2 + 1 else slice(0, 0)] = 0; c = (xs[1:] + xs[:-1]) / 2
    zat = [(q, w) for q, w in ZATOKI[odmiana] if x0 < q < x1]; woda = np.zeros(len(c), bool)
    for q, w in zat: xs = np.unique(np.round(np.concatenate([xs[(np.abs(xs - q) > w + 5)], [q - w, q, q + w]]), 3))
    kon = np.clip(np.minimum(xs - x0, x1 - xs) / 7, 0, 1); c = (xs[1:] + xs[:-1]) / 2; woda = np.zeros(len(c), bool)
    for q, w in zat: woda |= np.abs(c - q) < w
    pts, mat, mk = [], [], []; brzegi_wody = np.array([e for q, w in zat for e in np.round([q - w, q, q + w], 3)])

    def krzywa(z):
        g = poziomica(xs, z, odmiana); s = np.gradient(g, xs) * kon; N = np.stack([s, -np.ones(len(xs))], 1); N /= np.linalg.norm(N, axis=1, keepdims=True); return g, N
    G = [krzywa(Z0 + j * dz) for j in range(n)]; P = lambda j, d, z: np.column_stack([np.clip(xs + G[j][1][:, 0] * d, x0, x1), G[j][0] + G[j][1][:, 1] * d, np.full(len(xs), float(z))])
    for j in range(n):
        z, zt = Z0 + j * dz, Z0 + (j + 1) * dz; pol = np.bool_((j + 1) % (n // 5) == 0); o = (5.5 if not pol else 8.5) if detal > 1 else 10.0; sz = .54 if detal > 1 else .38; k = len(pts); ost = np.bool_(j == n - 1)
        if detal == 0: pts += [P(j, 0, z), P(j, 0, z + .5 * dz), P(j, 14.0, z + .52 * dz), P(j, 14.0, zt)]; mat += [SZKLO_M, OKNO_D, MUSZLA, POSADZKA if ost else np.where(woda, WODA, KORONA if j % 2 else POSADZKA)]; continue
        pts += [P(j, 0, z)] + ([P(j, 0, z + 3.4)] if detal > 1 else []) + [P(j, 0, z + sz * dz), P(j, o - 1.5, z + sz * dz), P(j, o - .3, z + (sz + .06) * dz), P(j, o, z + (sz + .26) * dz), P(j, o - .5, zt + 1.15), P(j, o - 1.2, zt)]; spad = woda
        mat += ([np.where(woda, WODA, CIEPLE), np.where(woda, WODA, SZKLO_M)] if detal > 1 else [np.where(woda, WODA, OKNO_D)]) + [MACICA, np.where(woda, MACICA, LAMPA if pol or detal < 2 else MUSZLA), np.where(woda, WODA, MUSZLA), np.where(woda, WODA, MUSZLA)]
        cyp = cofniecie(c, odmiana) * (1 - j / n) < 14; bas = pol & cyp & los_plata(c / 96.0 + j * .29, j, .62) & ~ost; ziel = ~bas & los_plata(c / 58.0 + j * .37, j, (.34 if pol else .0 if (j + 1) % 4 == 1 else .46) if detal > 1 else .30); mat += [np.where(woda | bas, CYJAN, MOSIADZ)]; mk += [len(pts) - 3]
        if ost: mat += [np.where(woda, WODA, POSADZKA)]; pts += [np.column_stack([xs, np.full(len(xs), TA.GP + 34.0), np.full(len(xs), Z1)])]; mat += [POSADZKA]; continue
        nast = P(j + 1, 0, zt); f = platy(xs / 96.0 + j * .29, .72) if pol else platy(xs / 58.0 + j * .37, .58); f = np.where(np.isin(xs, brzegi_wody), .62, f); w = pts[-1] + (nast - pts[-1]) * f[:, None]; pts += [w]; mat += [np.where(woda | bas, WODA, np.where(ziel, np.where(np.floor(c / 58.0 + j * .37) % 2 == 0, ZIELEN, ZIELEN_J), POSADZKA)), np.where(woda, WODA, DREWNO if pol else POSADZKA)]
    if detal == 0: pts += [np.column_stack([xs, np.full(len(xs), TA.GP + 34.0), np.full(len(xs), Z1)])]
    else: mat = mat[:-1]
    M = np.stack([np.broadcast_to(q, len(c)) for q in mat], 1); fala(b, np.stack(pts, 1), M, mk)
    if detal < 2: return
    for j in range(n - 1):                                                     # palmy, zarośla i leżaki na tarasach; w pasie wody nic nie rośnie
        zt = Z0 + (j + 1) * dz; pol = (j + 1) % 4 == 0; ile = max(1, int((x1 - x0) / (30 if pol else 52)))
        for k in range(ile):
            x = x0 + 8 + (x1 - x0 - 16) * ((k + r.uniform(.2, .8)) / ile)
            if any(abs(x - q) < w + 5 for q, w in ZATOKI[odmiana]): continue
            ga, gb = poziomica(x, zt - dz, odmiana), poziomica(x, zt, odmiana)
            if gb - ga < 9: continue
            if pol and k % 3 == 1: b.wstaw(lezaki(), [(x + d, gb - 6, zt, r.uniform(-.3, .3)) for d in (0, 6, 12)])
            elif r.random() < (.75 if pol else .5): palma(b, x, ga + 2 + .35 * (gb - ga), zt, r.uniform(8.5, 14), k + j)
            else: zarosla(b, x, ga + 1 + .3 * (gb - ga), zt, r.uniform(2.5, 4.5), k + j)
    for q, w in zat:                                                           # smugi piany na progach kaskady
        for j in range(n):
            z = Z0 + j * dz; g, N = [float(np.interp(q, xs, v)) for v in (G[j][0],)][0], 8.9 if (j + 1) % 4 == 0 else 5.9; u = q + np.linspace(-.86, .86, 7) * w; od = .287 * w
            for i, x in enumerate(u): h = od * (.26 + .20 * ((i * 7 + j * 3) % 5) / 4); ga = float(np.interp(x, xs, G[j][0])); b.kw([[(x - h, ga - N, z + .3), (x + h, ga - N, z + .3), (x + h, ga - N, z + dz + 1.0), (x - h, ga - N, z + dz + 1.0)]], BIEL if (i + j) % 2 else MACICA)


def policzek(b, x0, x1, detal):
    """Wysoki, gładki policzek wzdłuż schodów: domyka warstwy tarasów, na grzbiecie mosiądz i linia światła."""
    g, d = [TA.G0 - 14], [Z0]
    for i in range(TA.N): u, z = TA.uskok(i); g += [u, u + TA.BIEG]; d += [z, z + TA.STOPIEN]
    g += [TA.GP + 30]; d += [Z1]; g, d = np.array(g, float), np.array(d, float); s = np.linspace(g[0], g[-1], 41 if detal > 1 else 14 if detal else 6); lin = np.interp(s, g, d); w = np.convolve(np.pad(lin, 3, 'edge'), np.ones(7) / 7, 'valid') if detal > 1 else lin
    gora = np.maximum(w, lin) + 11.0 * np.clip((s - s[0]) / 26, .12, 1) * np.clip((s[-1] - s) / 30, .12, 1); dol = np.minimum(lin, w) - 13; dol = np.maximum(dol, Z0 - 1); dol[lin >= Z1 - 1] = Z1 - 14; F = lambda x, z: np.column_stack([np.full(len(s), x), s, z])
    q = [F(x0, dol), F(x0, gora - .8), F(x0 + .8, gora), F(x0 + 1.7, gora), F(x1 - 1.7, gora), F(x1 - .8, gora), F(x1, gora - .8), F(x1, dol)]; fala(b, np.stack(q).transpose(1, 0, 2)[::-1], [MUSZLA, MUSZLA, MOSIADZ, LAMPA, MOSIADZ, MUSZLA, MUSZLA])
    e = [(x0, s[0], Z0 - 1), (x1, s[0], Z0 - 1), (x1, s[0], gora[0]), (x0, s[0], gora[0])]; b.kw([e], MUSZLA)


def schody(b, odmiana, detal):
    for x0, x1 in odcinki(odmiana)[0]:
        q = Bufor()
        if detal: TA.schody(q, x0, x1, detal); b.wstaw(rozjasnij(q), [(0, 0, 0)])
        else:
            for i in range(TA.N): g, z = TA.uskok(i); q.profil([(g, z), (g + TA.BIEG, z + TA.STOPIEN), (g + TA.BIEG + TA.SPOCZNIK, z + TA.STOPIEN)], x0 - 7, x1 + 7, [POSADZKA, MUSZLA], zamkniety=False)
            b.wstaw(q, [(0, 0, 0)])
        if detal > 1:                                                          # na spocznikach okrągłe donice z palmami i ławą dookoła
            for i in range(TA.N):
                g, zz = TA.uskok(i); g += TA.BIEG + 8.5; zz += TA.STOPIEN; m = 4 if x1 - x0 > 150 else 3
                for k in range(m): x = x0 + (x1 - x0) * (k + .5) / m; b.toczenie((x, g, zz), [(4.2, 0), (4.2, .5), (3.1, .55), (3.1, 1.2), (2.7, 1.2), (0, 1.1)], [MUSZLA, DREWNO, MUSZLA, MOSIADZ, ZIELEN], 10, gladko=False); palma(b, x, g, zz + 1.1, 9 + (i * 3 + k * 5) % 4, i + k)
        policzek(b, x0 - 7 - MUR, x0 - 7, detal); policzek(b, x1 + 7, x1 + 7 + MUR, detal)


def promenada(b, odmiana, detal):
    """Korona ściany: falujący wzór posadzki jak na bulwarze miasta, perłowe latarnie, palmy; w zatokach plac sięga stopy kaskady."""
    g0 = W.taras.g0; n = {2: 60, 1: 24, 0: 8}[detal]; xs = np.linspace(-P2, P2, n + 1); g1 = np.maximum.reduce([np.minimum(poziomica(xs, Z0, odmiana) + 1.5, 1760)]); sch = odcinki(odmiana)[0]
    for a, c in sch: g1 = np.where((xs > a - 16) & (xs < c + 16), TA.G0 + 26, g1)
    F = lambda g, z: np.column_stack([xs, np.broadcast_to(g, len(xs)), np.full(len(xs), z)]); fala(b, np.stack([F(g0, Z0), F(1500.0, Z0), F(np.maximum(g1, 1512), Z0)], 1), [POSADZKA, POSADZKA], ciagle=True)
    if detal == 0: return
    if detal > 1: xs = np.linspace(-P2, P2, 121)
    for q in (np.arange(1441, 1496, 9.0) if detal > 1 else (1450.0, 1480.0)): h = 4.6 * np.cos(2 * PI * xs / (L / 20)); fala(b, np.stack([F(q + h, Z0 + .05), F(q + h + 4.2, Z0 + .05)], 1), [POSADZKA_C], ciagle=True)
    if detal > 1:
        m = 16; x = -P2 + (np.arange(m) + .5) * L / m; b.wstaw(lampa_perla(22.0), [(u, 1436, Z0, PI / 2) for u in x])
        for i, u in enumerate(x):
            if abs(u) > 60: palma(b, u + 18, 1468, Z0, 11 + i % 3, i); palma(b, u + 26, 1473, Z0, 9 + i % 2, i + 1)


def gorny_plac(b, odmiana, detal):
    """Plac na poziomie miasta z wiaduktem ekspresu; po bokach płytkie lustra wody i gaje palm."""
    q = lambda x0, x1, g0, g1, z, m: b.kw([[(x0, g0, z), (x1, g0, z), (x1, g1, z), (x0, g1, z)]], m); q(-P2, P2, TA.GP + 33, T.g1 + 6, Z1, POSADZKA); w = Bufor()
    if detal: TA.wiadukt(w, detal=detal)
    else: g, z = T.ekspresG, T.ekspresZ - 1.2; w.profil([(g - 7, z - 6), (g + 7, z - 6), (g + 7, z), (g - 7, z)], -P2, P2, KAMIEN_J, czapki=False)
    b.wstaw(rozjasnij(w), [(0, 0, 0)])
    if detal == 0: return
    n = 24 if detal > 1 else 10; t = np.arange(n) * 2 * PI / n
    for i, (x, g, a, c) in enumerate(((-330, 2088, 92, 34), (0, 2092, 118, 30), (330, 2088, 92, 34))):            # soczewki wody i wyspy zieleni, jak krople
        P = lambda k, z, s=0.0: np.column_stack([x + s + (a + k) * np.cos(t), g + (c + k) * np.sin(t) * (1 + .22 * np.cos(t + i)), np.full(n, z)])
        fala(b, np.stack([P(3, Z1), P(3, Z1 + .9), P(.6, Z1 + .9), P(.6, Z1 + .5)], 1), [MUSZLA, MUSZLA, CYJAN if i % 2 == 0 else MOSIADZ], zwin=True); b.wielokat(P(.6, Z1 + .5), WODA if i % 2 == 0 else ZIELEN_J)
        if detal > 1:
            for k in range(14):
                v = k * 2.399; s = np.sqrt((k + .5) / 14)
                if i % 2: palma(b, x + a * .85 * s * np.cos(v), g + c * .85 * s * np.sin(v), Z1 + .5, 9 + k % 5, k)
                else: palma(b, x + (a + 11) * np.cos(v), g + (c + 9) * np.sin(v), Z1, 9 + k % 5, k)
    if detal > 1:
        for x in (-185, 185): b.wstaw(kiosk(16, 6), [(x, 2092, Z1)])
        for x in np.arange(-P2 + 24, P2, 47.3): q(x - .8, x + .8, TA.GP + 36, T.g1 + 4, Z1 + .05, POSADZKA_C)


def szklana_muszla(b, detal, x=0.0, g=1668.0, z=Z0, sx=101.0, sz=108.0, gl=146.0):
    """Szklana muszla nad zejściem na perony: żebra wachlarzem z jednego zawiasu z tyłu, fałdowane szkło i falisty brzeg otwarty ku kanałowi."""
    n, m = {2: (11, 4), 1: (7, 2), 0: (4, 1)}[detal]; f = np.linspace(0, PI, n * m + 1); s = np.linspace(0, 1, {2: 9, 1: 5, 0: 3}[detal]) ** .85; H = A(x, g + 22, z + 2.0); pl = .925 + .075 * np.abs(np.sin(f * n)) ** .8 if detal else np.ones(len(f))
    B = np.column_stack([x - sx * pl * np.cos(f), g + 22 - gl * (.78 + .22 * np.sin(f)) * (.45 + .55 * pl), z + 1 + sz * pl * np.sin(f)]); S = H + (B - H) * .42 + np.column_stack([-34 * np.cos(f), 0 * f, 46 * np.sin(f) + 3])
    P = (1 - s[None, :, None]) ** 2 * H + 2 * (s * (1 - s))[None, :, None] * S[:, None] + (s * s)[None, :, None] * B[:, None]; k = len(s) - 1; mk = tuple(range(1, k)); N = _norm(P - (A(x, g - 40, z + 10)))
    if detal == 0: fala(b, P[::-1], np.where((np.arange(n) % 2)[:, None], SZKLO_M, MUSZLA) * np.ones((1, k), int)); fala(b, P, OKNO_D); return
    fala(b, P[::-1], np.where(s[:-1] < .33, MUSZLA, SZYBA if detal > 1 else SZKLO_M), mk); fala(b, P[:, :4 if detal > 1 else None], MACICA)      # nasada muszli z porcelany, dalej szkło
    for i in range(n): q = i * m + m // 2; zebro(b, P[q], 1.6 + 3.4 * s, 2.0 + 2.6 * s, N[q], MUSZLA, tyl=detal > 1)
    if detal > 1:
        for i in range(1, n): zebro(b, P[i * m, 2:], .8, .8, N[i * m, 2:], MOSIADZ, tyl=True)
        for j in (4, 6): R, u = P[:, j], N[:, j]; b.kw([[p0, p1, p1 + v1 * .8, p0 + v0 * .8] for p0, p1, v0, v1 in zip(R[:-1], R[1:], u[:-1], u[1:])], MOSIADZ); b.kw([[p1, p0, p0 + v0 * .8, p1 + v1 * .8] for p0, p1, v0, v1 in zip(R[:-1], R[1:], u[:-1], u[1:])], MOSIADZ)
    kr = A(0, -1, 0); E = P[:, -1] + 0.0; w = _norm(np.column_stack([E[:, 0] - x, 0 * f, E[:, 2] - z + 8]))                                 # brzeg: biały kant z linią światła
    fala(b, np.stack([E - w * 1.4, E - w * 1.4 + kr * 3.4, E + w * .3 + kr * 3.8, E + w * .4 + kr * 3.3, E + w * 1.9 + kr * 3.3, E + w * 2.0 + kr * 3.8, E + w * 3.4 + kr * 3.2, E + w * 3.4 - kr * 2.5, E - kr * 3.0])[::-1], np.array([MUSZLA, MUSZLA, MUSZLA, MOSIADZ, LAMPA, MOSIADZ, MUSZLA, MACICA])[:, None] * np.ones((1, len(f) - 1), int))
    t = np.linspace(-1.85, 1.85, 27 if detal > 1 else 11); R = lambda d, h: np.column_stack([x + (111 + d) * np.sin(t), g - 34 + (66 + d) * np.cos(t), np.full(len(t), z + h)])      # sierp wody od stóp kaskady wzdłuż boków muszli
    d = 6.0 * np.clip((1.85 - np.abs(t)) * 1.6, .05, 1); fala(b, np.stack([R(-d - 1.6, 0), R(-d - 1.6, 1.0), R(-d, 1.0), R(-d + .8, .6), R(d - .8, .6), R(d, 1.0), R(d + 1.6, 1.0), R(d + 1.6, 0)], 1), [MUSZLA, MUSZLA, CYJAN, WODA, CYJAN, MUSZLA, MUSZLA])
    if detal > 1:                                                              # studnia zejścia: ciepły dół, cztery biegi schodów, dookoła niski basen
        for u, v, m in ((-58, 58, 0),): b.pudlo(x + u - 2, x + v + 2, g - 62, g - 59, z, z + 1.1, MUSZLA, 'z-'); b.pudlo(x + u - 2, x + v + 2, g - 17, g - 14, z, z + 1.1, MUSZLA, 'z-')
        for a in (-1, 1): schody_ruchome(b, x + a * 6, x + a * 50, g - 38, z - 17.5, z + .4, 5.2, 4, False)
        D = z - 18; b.kw([[(x - 56, g - 59, D), (x + 56, g - 59, D), (x + 56, g - 17, D), (x - 56, g - 17, D)]], POSADZKA); b.kw([[(x + 56, g - 59, D), (x - 56, g - 59, D), (x - 56, g - 59, z), (x + 56, g - 59, z)], [(x - 56, g - 17, D), (x + 56, g - 17, D), (x + 56, g - 17, z), (x - 56, g - 17, z)], [(x + 56, g - 17, D), (x + 56, g - 59, D), (x + 56, g - 59, z), (x + 56, g - 17, z)], [(x - 56, g - 59, D), (x - 56, g - 17, D), (x - 56, g - 17, z), (x - 56, g - 59, z)]], CIEPLE)
    b.kw([[(x - 70, g - 100, z + .08), (x + 70, g - 100, z + .08), (x + 70, g - 62, z + .08), (x - 70, g - 62, z + .08)]], POSADZKA_C)


def taras(odmiana='rotunda', detal=2):
    b = Bufor(); r = np.random.default_rng(3 if odmiana == 'rotunda' else 8); promenada(b, odmiana, detal); schody(b, odmiana, detal); gorny_plac(b, odmiana, detal)
    for x0, x1 in odcinki(odmiana)[1]: tarasy(b, x0, x1, odmiana, detal, r)
    if odmiana == 'rotunda': szklana_muszla(b, detal)
    return b


def taras_koniec(detal=2):
    """Mur boczny tarasów na końcu dworca, lico ku +x w x = 0: białe warstwy tarasów wychodzą na mur i zbiegają się w wachlarz muszli."""
    b = Bufor(); n = WARSTW[max(detal, 1)]; dz = (Z1 - Z0) / n; zd = -846.0; x = 5.0; g = [float(poziomica(P2, Z0 + j * dz, 'ogrody')) for j in range(n)] + [T.g1 + 6.0]; q = lambda a, c, z0, z1, xx, m: b.kw([[(xx, a, z0), (xx, c, z0), (xx, c, z1), (xx, a, z1)]], m)
    q(W.taras.g0 - 24, g[0], zd, Z0, x, MUSZLA); b.kw([[(-1, a, z0), (x, a, z0), (x, a, z1), (-1, a, z1)] for a, z0, z1 in [(W.taras.g0 - 24, zd, Z0), *((g[j], Z0 + j * dz - .5, Z0 + (j + 1) * dz) for j in range(n))]], MUSZLA); b.kw([[(-1, W.taras.g0 - 24, Z0), (x, W.taras.g0 - 24, Z0), (x, g[0], Z0), (-1, g[0], Z0)]], POSADZKA)
    for j in range(n):                                                         # ściana pod warstwą j i czoło jej okapu
        zt = Z0 + (j + 1) * dz; q(g[j], g[j + 1], zd, zt, x, MUSZLA)
        if detal: b.pudlo(-4, x + 4, g[j] - 8.5, g[j + 1] + 2, zt - .46 * dz, zt + 1.1, MUSZLA, 'x-'); q(g[j], g[j + 1], zt - .46 * dz - 2.4, zt - .46 * dz, x + .3, LAMPA if (j + 1) % 4 == 0 else OKNO_D)
    if detal == 0: return b
    H = A(x, 2150.0, zd + 12); f = np.linspace(.03, 1.25, 15 if detal > 1 else 7)                                 # wachlarz żeber z dolnego rogu ku krawędzi stopni
    for i, k in enumerate(f):
        d = A(0, -np.cos(k), np.sin(k)); s = np.linspace(20, 900, 300); C = H + d * s[:, None]; top = np.interp(C[:, 1], np.array([W.taras.g0 - 24, *g[:-1], T.g1]), np.array([Z0, *(Z0 + np.arange(n) * dz), Z1])) - .5 * dz; w = (C[:, 2] < top) & (C[:, 1] > W.taras.g0 - 20)
        if w.sum() < 10: continue
        e = C[w][-1]; t = np.linspace(0, 1, 6 if detal > 1 else 3)[:, None]; zebro(b, C[0] + (e - C[0]) * t, 3.0 + 3.5 * t[:, 0], 3.0 + 5.0 * t[:, 0], (1, 0, 0), MUSZLA, tyl=True)
        if detal > 1 and i < len(f) - 1 and i % 2 == 0: m = (k + f[i + 1]) / 2; dm = A(0, -np.cos(m), np.sin(m)); r = np.linalg.norm(e - H); a = (f[1] - f[0]) * .30; u = np.linspace(.35, .86, 7) * r; h = np.sin(np.linspace(0, PI, 7)) * a; P = np.stack([H + np.stack([0 * u + .4, -np.cos(m + v * h) * u, np.sin(m + v * h) * u], 1) for v in (-1, 1)]); fala(b, P, OKNO_D)
    return b


if __name__ == '__main__':
    import sprawdz
    for o in ('rotunda', 'ogrody'):
        for d in (2, 1, 0): sprawdz.raport(f'perla taras {o} {d}', taras(o, d))
