# STATKI PALMA NOVA: jacht 437 m w trzech malowaniach, liniowiec 634 m, prom 95 m, taksówka powietrzna i pływająca przystań promowa. Czysty numpy.
# Jacht, liniowiec i prom to modele gry (`assets/terra-nova/tor21-statki`, trzy poziomy): bierze je stamtąd `scripts/miastoB-statki.mjs`, tutaj dostają
# tylko barwy kurortu. Taksówkę i przystań buduje ten plik. Rozkład i miejsca liczy `src/game/miastoB/ruchPlan.js`, a miejsca rzeczy nieruchomych
# (przystanie, jachty zawsze stojące w marinie) podaje `node scripts/miastoB-ruch.mjs --miejsca 1`.
import importlib.util
import json
import math
import subprocess
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
REPO = TU.parents[4]
spec = importlib.util.spec_from_file_location('lodzie_zestaw', TU.parent / 'lodzie/zestaw.py'); _l = importlib.util.module_from_spec(spec); spec.loader.exec_module(_l)
Bryla, PI = _l.Bryla, math.pi
PORC, KREM, GRAFIT, SPOD = (.74, .71, .64, 0.), (.55, .50, .42, 0.), (.075, .080, .090, 0.), (.035, .040, .048, 0.)
KORAL, GRANAT, MORSKA, ZLOTO, DREWNO = (.66, .115, .055, 0.), (.022, .050, .115, 0.), (.030, .30, .33, 0.), (.52, .335, .13, .17), (.300, .175, .085, 0.)
SZYBA, OKNA, CIEPLA, LAMPA, CYJAN, ZIELEN = (.016, .034, .046, .50), (.60, .50, .36, .35), (1.0, .60, .26, .81), (1.0, .78, .52, .85), (.16, .85, 1.0, .85), (.055, .135, .030, 0.)


# ═══ Modele gry w barwach kurortu ═══
def surowe(nazwa):
    """Trzy poziomy modelu gry: [(poz, nor, kol)], osie zestawu (+Y w głąb, czyli prawa burta)."""
    kat = REPO / '.tmp/miasto-b/statki'; wy = []
    for i in range(3):
        a = np.fromfile(kat / f'{nazwa}-{i}.bin', '<f4').reshape(-1, 10).astype(float); wy.append((a[:, :3] * (1, -1, 1), a[:, 3:6] * (1, -1, 1), a[:, 6:].copy()))
    return wy


def probki(s, gestosc, ziarno=5):
    """Punkty rozsypane po siatce: położenie, normalna, barwa z kodem."""
    p, n, k = s['poz'].reshape(-1, 3, 3).astype(float), s['nor'].reshape(-1, 3, 3).astype(float), s['kol'].reshape(-1, 3, 4).astype(float); pole = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2; L = np.random.default_rng(ziarno)
    t = L.choice(len(p), int(pole.sum() * gestosc), p=pole / pole.sum()); a, b = L.random((2, len(t))); m = a + b > 1; a[m], b[m] = 1 - a[m], 1 - b[m]; W = np.stack([1 - a - b, a, b], 1)[..., None]; return (p[t] * W).sum(1), (n[t] * W).sum(1), k[t, 0]


def skorupa(s, stacji, kolumn, gestosc, w_glab=0.0, od=None):
    """Zamknięta bryła o obrysie statku: przekrój co 1 / `stacji` długości, wierzch i dno z najwyższych i najniższych blach, burty z najszerszych. Barwa ściany to średnia
    tego, co w niej widać z zewnątrz, a tam, gdzie są rzędy okien, elewacja z daleka. Poziom 2 sam, a w poziomie 1 ciemniejszy podkład `w_glab` metrów pod przerzedzonym poszyciem:
    bez niego między płytami prześwituje pustka. `od` — skąd się zaczyna (gondole silników zostają bez podkładu)."""
    P, N, K = probki(s, gestosc); x0, x1 = np.percentile(P[:, 0], (.15, 99.85)); x0 = x0 if od is None else od; X = np.linspace(x0, x1, stacji); dx = (x1 - x0) / (stacji - 1); F = np.sin(np.linspace(-1, 1, kolumn) * PI / 2 * .94) / math.sin(PI / 2 * .94); prz = []
    for i, x in enumerate(X):
        q = P[np.abs(P[:, 0] - x) < dx * .62]; q = q if len(q) > 40 else P[np.argsort(np.abs(P[:, 0] - x))[:200]]; yl, yp = np.percentile(q[:, 1], (.4, 99.6)); sr, pol = (yl + yp) / 2, max((yp - yl) / 2, .3); g, d = [], []
        for f in F:
            w = q[np.abs(q[:, 1] - sr - f * pol) < max(pol * 1.1 / (kolumn - 1), .8)]; w = w if len(w) > 12 else q; g.append(np.percentile(w[:, 2], 97.5)); d.append(np.percentile(w[:, 2], 2.5))
        g, d = np.array(g), np.array(d); m = np.abs(g - d) < .4; g[m] += .3; y = sr + F * pol; hp, hl = [np.linspace(a, b, 4)[1:-1] for a, b in ((g[-1], d[-1]), (d[0], g[0]))]
        prz.append(np.concatenate([np.stack([0 * y + x, y, g], 1), np.stack([0 * hp + x, 0 * hp + y[-1], hp], 1), np.stack([0 * y + x, y, d], 1)[::-1], np.stack([0 * hl + x, 0 * hl + y[0], hl], 1)]))
    S = np.stack(prz); osie = S.mean(1, keepdims=True)
    A = S[:-1]; B = S[1:]; C = np.roll(B, -1, 1); D = np.roll(A, -1, 1); q = np.stack([A, B, C, D], 2); nr = np.cross(q[:, :, 2] - q[:, :, 0], q[:, :, 1] - q[:, :, 3]); sr = q.mean(2); zew = np.zeros_like(sr); zew[:, :kolumn - 1, 2] = 1; zew[:, kolumn - 1:kolumn + 2, 1] = 1; zew[:, kolumn + 2:2 * kolumn + 1, 2] = -1; zew[:, 2 * kolumn + 1:, 1] = -1; zn = np.sign((nr * zew).sum(-1, keepdims=True)); nr *= np.where(zn == 0, 1, zn); dl = np.linalg.norm(nr, axis=-1, keepdims=True); nr /= np.maximum(dl, 1e-9)
    kol = np.zeros((*sr.shape[:2], 4)); zas = np.linalg.norm(q[:, :, 0] - q[:, :, 2], axis=-1) * .6
    for i in range(sr.shape[0]):
        blisko = np.abs(P[:, 0] - sr[i, 0, 0]) < dx * .75; p, n, k = P[blisko], N[blisko], K[blisko]
        for j in range(sr.shape[1]):
            d = p - sr[i, j]; w = d @ nr[i, j]; m = (n @ nr[i, j] > .25) & (w > -max(3.0, dx * .2)) & (np.linalg.norm(d - np.outer(w, nr[i, j]), axis=1) < zas[i, j]); m = m if m.sum() > 6 else np.linalg.norm(d, axis=1) < zas[i, j] * 1.6; q_ = k[m] if m.any() else k
            okna = np.abs(q_[:, 3] - .35) < .03; swieci = q_[:, 3] > .6; c = q_[:, :3].copy(); c[okna] = (.10, .075, .05); c[swieci] *= 1.4; kol[i, j, :3] = np.clip(c.mean(0), 0, 1); kol[i, j, 3] = .290 if okna.mean() > .16 and abs(nr[i, j, 2]) < .6 else 0
    if w_glab:                                                               # do środka: punkt cofa się wzdłuż średniej normalnej ścian, które go trzymają
        m = np.zeros_like(S); [np.add.at(m, (slice(a, a + len(nr)),), np.roll(nr, b, 1)) for a in (0, 1) for b in (0, 1)]; m /= np.maximum(np.linalg.norm(m, axis=-1, keepdims=True), 1e-9); S = S - m * w_glab; A, B = S[:-1], S[1:]; q = np.stack([A, B, np.roll(B, -1, 1), np.roll(A, -1, 1)], 2); kol[..., :3] *= .62
    def trojkaty(Q, n_, k_): return np.concatenate([Q[:, :, [0, 1, 2]], Q[:, :, [0, 2, 3]]], 2).reshape(-1, 3), np.repeat(n_[:, :, None], 6, 2).reshape(-1, 3), np.repeat(k_[:, :, None], 6, 2).reshape(-1, 4)
    p, n, k = trojkaty(q, nr, kol); w = [[p], [n], [k]]
    for i, z in ((0, -1), (-1, 1)):                                          # rufa i dziób
        R = S[i]; c = R.mean(0); T = np.stack([np.broadcast_to(c, R.shape), R, np.roll(R, -1, 0)], 1).reshape(-1, 3); w[0].append(T); w[1].append(np.broadcast_to((z, 0, 0), T.shape)); w[2].append(np.broadcast_to([*kol[i, :, :3].mean(0) * (.45 if z < 0 else 1), 0], (len(T), 4)))
    p, n, k = map(np.concatenate, w); d = np.linalg.norm(np.cross(p[1::3] - p[::3], p[2::3] - p[::3]), axis=1) > .02; d = np.repeat(d, 3); return dict(poz=p[d].astype(np.float32), nor=n[d].astype(np.float32), kol=k[d].astype(np.float32), uv=None)


def razem(*S): return {k: (np.concatenate([s[k] for s in S]) if S[0][k] is not None else None) for k in S[0]}


def z_poziomami(P, stacji, kolumn, gestosc, w_glab, od):
    """Poziom 0 bez zmian, poziom 1 dostaje podkład, poziom 2 to sama skorupa."""
    return [P[0], razem(P[1], skorupa(P[0], stacji - 6, kolumn, gestosc, w_glab, od)), skorupa(P[0], stacji, kolumn, gestosc)]


def maluj(nazwa, przepis, skala=1.0):
    p = []
    for poz, nor, kol in surowe(nazwa):
        k = kol.copy(); szklo = np.abs(k[:, 3] - .47) < .012; k[szklo] = SZYBA; okna = (np.abs(kol[:, 3] - .35) < .02) | (szklo & (np.abs(nor[:, 2]) < .55)); k[okna] = OKNA      # szyby w burtach to pokoje: nocą świecą, dach zostaje ciemną taflą
        blacha = kol[:, 3] < .1; k[blacha, :3] = przepis(poz[blacha], nor[blacha], kol[blacha, :3])
        p.append(dict(poz=(poz * skala).astype(np.float32), nor=nor.astype(np.float32), kol=np.clip(k, 0, 1).astype(np.float32), uv=None))
    return p


def _zamien(barwy, skad, na, ile=1.0, promien=.055):
    """Barwy bliskie `skad` przechodzą w `na`; odcień płyt (jaśniej, ciemniej) zostaje."""
    skad = np.array(skad); d = np.linalg.norm(barwy - skad, axis=1); m = d < promien; ton = (barwy[m].mean(1) / max(skad.mean(), .02))[:, None]; barwy[m] = barwy[m] * (1 - ile) + np.clip(np.array(na[:3]) * np.clip(ton, .7, 1.35), 0, 1) * ile


def jacht(nr):
    """0 — perła i piasek jak w grze, 1 — granatowe pasy i drewniane pokłady, 2 — chłodna biel z brązem."""
    def przepis(p, n, c):
        c = c.copy()
        if nr == 1: _zamien(c, (.28, .28, .27), GRANAT); _zamien(c, (.55, .49, .40), DREWNO, .85, .09); _zamien(c, (.18, .18, .18), (.030, .055, .105))
        if nr == 2: jasne = c.mean(1) > .5; c[jasne] = c[jasne] * (1.02, 1.05, 1.12); _zamien(c, (.55 * 1.02, .49 * 1.05, .40 * 1.12), (.36, .235, .13), .9, .10); _zamien(c, (.28, .28, .27), (.17, .115, .075))
        return c
    return z_poziomami(maluj('jacht', przepis), 27, 9, 4.0, 5.5, -165)


def liniowiec():
    """Biały kadłub, turkusowy pas nad stępką i koralowe osłony napędu: barwy linii rejsowej „Palma Nova”."""
    def przepis(p, n, c):
        c = c.copy(); jasne = c.mean(1) > .5; c[jasne] = np.clip(c[jasne] * (1.0, 1.02, 1.06), 0, .84); ciemne = c.mean(1) < .13; pas = ciemne & (np.abs(p[:, 1]) > 30) & (p[:, 2] < -18); c[pas] = c[pas] * .3 + np.array(MORSKA[:3]) * .55
        _zamien(c, (.57, .30, .18), KORAL, 1.0, .12); _zamien(c, (.40, .38, .35), (.56, .53, .47), .8); return c
    return z_poziomami(maluj('liniowiec', przepis), 30, 7, 3.0, 7.0, -170)


def prom():
    """Prom TN powiększony jak w projekcie (95 m): porcelanowe poszycie, koralowy dziób i rufa, wzdłuż burt pas okien pasażerskich."""
    S = 1.5
    def przepis(p, n, c):
        c = c.copy(); srodek = (np.abs(p[:, 0]) < 20) & (c.mean(1) < .16) & (np.abs(p[:, 1]) > 5.2); c[srodek] = np.array(PORC[:3]) * (.86 + .9 * np.clip(c[srodek].mean(1, keepdims=True) - .06, 0, .15))
        rufa = (p[:, 0] < -21.5) & (c.mean(1) > .3); c[rufa] = np.array(KORAL[:3]) * (c[rufa].mean(1, keepdims=True) / .75); return c
    P = maluj('kurier', przepis, S); wy = []
    for i, s in enumerate(P):
        if i < 2:
            b = Bryla()
            for z in (1, -1):
                for y0, y1, k in ((-6.4, -5.6, PORC), (-5.6, -2.2, OKNA), (-2.2, -1.5, PORC)) if i == 0 else ((-6.0, -1.8, OKNA),): b.plat(np.array([[(x * S, z * 9.35 * S, y0 * S / 1.5), (x * S, z * 9.35 * S, y1 * S / 1.5)] for x in np.linspace(-15.5, 14.5, 9 if i == 0 else 2)]), k, (0, 0, 0))
                b.plat(np.array([[(x * S, z * 9.38 * S, -1.62), (x * S, z * 9.38 * S, -1.30)] for x in (-15.5, 14.5)]), CIEPLA, (0, 0, -1.4))
            s = razem(s, b.siatka())
        wy.append(s)
    return z_poziomami(wy, 17, 7, 40.0, 1.7, -29)


# ═══ Taksówka powietrzna ═══
def _przekroj(n, x, w, g, d, c=0.0, pot=.72):
    """Owal: pół szerokości w, góra g, dół d wokół osi c. Od prawej burty przez górę, zamknięty."""
    f = np.linspace(0, 2 * PI, n + 1); y, z = np.cos(f), np.sin(f); y, z = np.sign(y) * np.abs(y) ** pot, np.sign(z) * np.abs(z) ** pot; return np.column_stack([0 * f + x, w * y, c + np.where(z > 0, g, d) * z])


def taksowka(poziom=0):
    """16,6 m, dwanaście miejsc: kropla z ciągłym ciemnym szkłem, koralowy grzbiet, cztery wirniki w pierścieniach na wysięgnikach, na dachu listwa „wolna”."""
    b = Bryla(); n, m = ((20, 15), (10, 7), (6, 4))[poziom]; t = np.linspace(0, 1, m); x = -8.2 + 16.6 * t; w = 2.55 * np.sin(PI * np.clip(t * .88 + .085, 0, 1)) ** .62; g = 2.35 * np.sin(PI * np.clip(t * .90 + .05, 0, 1)) ** .75 * (1 - .35 * t ** 3); d = 1.75 * np.sin(PI * np.clip(t * .92 + .05, 0, 1)) ** .7
    if poziom == 2:
        P = np.stack([_przekroj(n, *q) for q in zip(x, w, g, d)]); k = np.zeros((m - 1, n, 4)); k[:, :] = PORC; k[:, 1:2] = KORAL; k[:, 0] = SZYBA; k[:, 2] = SZYBA; b.plat(P, k, (0, 0, 0))
        for sx in (-4.6, 4.3): b.pudlo(sx - 1.4, sx + 1.4, -4.2, 4.2, -.4, .5, GRAFIT, CYJAN)
        return b.siatka()
    P = np.stack([_przekroj(n, *q) for q in zip(x, w, g, d)]); f = (np.arange(n) + .5) / n * 360; k = np.zeros((m - 1, n, 4)); k[:] = PORC; k[:, (f > 200) & (f < 340)] = GRAFIT; tm = (t[:-1] + t[1:]) / 2; okno = ((f > 8) & (f < 62)) | ((f > 118) & (f < 172)); k[np.ix_((tm > .16) & (tm < .97), okno)] = SZYBA; k[np.ix_(tm > .74, (f > 8) & (f < 172))] = SZYBA; k[np.ix_(tm < .74, (f > 62) & (f < 118))] = KORAL; k[np.ix_(tm < .16, (f > 8) & (f < 172))] = KORAL
    b.plat(P, k, (0, 0, 0)); b.pudlo(-1.6, 1.3, -.34, .34, 2.25, 2.72, LAMPA)                      # świetlna listwa na dachu
    r = 1.62; ns = (18, 9)[poziom]; a = np.linspace(0, 2 * PI, ns + 1)
    for sx in (-4.7, 4.35):
        for z in (1, -1):
            c = np.array((sx, z * 4.05, .25)); K = lambda q, h: c + np.column_stack([np.cos(a) * q, np.sin(a) * q, 0 * a + h]); b.plat(np.stack([K(r * .80, -.42), K(r, -.50), K(r * 1.06, 0), K(r, .42), K(r * .80, .34)], 1), PORC, c); wn = (K(r * .80, .34), K(r * .80, -.42)); [b.sciana([wn[0][j], wn[0][j + 1], wn[1][j + 1], wn[1][j]], GRAFIT, (-math.cos(a[j]), -math.sin(a[j]), 0)) for j in range(ns if not poziom else 0)]
            for h, zw in ((.05, -1), (-.10, 1)): b.plat(np.stack([K(0 * r + .02, h), K(r * .80, h)], 1), CYJAN, c + (0, 0, zw * 90.0))
            b.rura([(sx, z * 2.1, .2), (sx, z * (4.05 - r), .25)], .30, GRAFIT, 6 if not poziom else 4)
            if not poziom: b.rura([(sx - .3, z * 4.05, -.45), (sx - .3, z * 4.05, -2.3), (sx + .5, z * 4.05, -2.35)], .10, GRAFIT, 5)
    for z in (1, -1): b.sciana([(-8.0, z * .5, 1.0), (-5.4, z * .9, 1.9), (-7.3, z * 1.7, 3.5), (-8.5, z * 1.7, 3.5)], KORAL, (0, z, .3)); b.sciana([(-8.0, z * .42, 1.0), (-5.4, z * .82, 1.9), (-7.3, z * 1.62, 3.5), (-8.5, z * 1.62, 3.5)], PORC, (0, -z, -.3))
    b.pudlo(7.1, 7.9, -1.0, -.45, -.55, -.25, LAMPA); b.pudlo(7.1, 7.9, .45, 1.0, -.55, -.25, LAMPA); b.pudlo(-8.35, -8.0, -1.3, 1.3, .55, .75, (1.0, .10, .04, .85))
    return b.siatka()


# ═══ Przystań promowa ═══
ODSTEP, OD = 64.0, 76.0                                                      # jak STANOWISKO w ruchPlan.js
PALMA = 9                                                                    # numer gatunku w `koncepcje/trasa/zielen.py: GATUNKI`


def przystan(poziom=0):
    """Pływający pomost 236 × 34 m z trzema stanowiskami po każdej stronie: palce ze światłem przy wodzie, hala pod falującym dachem, latarnie, donice z palmami."""
    b = Bryla(); n = (17, 9, 5)[poziom]; L, W = 118.0, 17.0; t = np.linspace(-1, 1, n * 2 - 1)
    def obrys(k, z, m=(40, 20, 10)[poziom]): f = np.linspace(0, 2 * PI, m + 1); c, s = np.cos(f), np.sin(f); return np.column_stack([np.sign(c) * np.abs(c) ** .30 * (L + k), np.sign(s) * np.abs(s) ** .42 * (W + k), 0 * f + z])
    b.plat(np.stack([obrys(-3, -3), obrys(0, .6), obrys(.4, 3.4)], 1), KREM, (0, 0, 1)); b.plat(np.stack([obrys(.5, 3.4), obrys(.5, 4.1)], 1), CYJAN, (0, 0, 3)); b.plat(np.stack([obrys(.4, 4.1), obrys(.9, 6.6), obrys(0, 7.2)], 1), PORC, (0, 0, 4)); g = obrys(0, 7.2); m_ = len(g) // 2; b.plat(np.stack([g[:m_ + 1], g[m_:][::-1]], 1), KREM, (0, 0, -900))
    # palce między stanowiskami
    for z in (1, -1):
        for i in range(4):
            x = (i - 1.5) * ODSTEP; a, c = 15.0 * z, (OD + 30) * z; lo, hi = min(a, c), max(a, c); b.pudlo(x - 3.4, x + 3.4, lo, hi, -2.5, 5.2, PORC, KREM)
            if poziom == 2: continue
            for s in (-1, 1): b.pudlo(*sorted((x + s * 3.42, x + s * 3.75)), lo + (8 if z > 0 else 0), hi - (0 if z > 0 else 8), 2.6, 3.3, CYJAN)
            f = np.linspace(0, 2 * PI, 13 if not poziom else 7); K = lambda q, h: np.column_stack([x + np.cos(f) * q, c + np.sin(f) * q, 0 * f + h]); b.plat(np.stack([K(6.2, -2.5), K(6.2, 5.6), K(5.2, 6.3), K(1.0, 6.3)], 1), PORC, (x, c, 0)); b.rura([(x, c, 6), (x, c, 15.5)], (.55, .32), GRAFIT, 6 if not poziom else 4); b.pudlo(x - .9, x + .9, c - .9, c + .9, 15.4, 17.0, (1.0, .16, .06, .85) if i % 2 else (.16, 1.0, .40, .85))
        # numer stanowiska: trzy pasy światła na nabrzeżu przed dziobem promu
        for i in range(3):
            x = (i - 1) * ODSTEP
            for q in range(i + 1 if poziom < 2 else 0): b.pudlo(x - 9 + 6 * q, x - 6 + 6 * q, *sorted((z * 13.2, z * 16.4)), 7.18, 7.42, CYJAN)
    # hala: szklane ściany i dach z trzech fal, niski na końcach
    y = np.linspace(-1, 1, (13, 7, 3)[poziom]); X = t * 92; fala = 5.6 + 6.4 * np.cos(t * PI * .5) ** .6 + 2.4 * np.cos(t * PI * 3) * np.cos(t * PI * .5); szer = 6.8 + 4.6 * np.cos(t * PI * .5) ** .5; G = lambda dz, k=1.0: np.stack([np.repeat(X[:, None], len(y), 1), y[None] * szer[:, None] * k, 7.2 + dz + fala[:, None] * (1 - .62 * np.abs(y[None]) ** 2.3)], -1)
    b.plat(G(1.0), PORC, (0, 0, -900)); b.plat(G(.35), KREM, (0, 0, 900))
    for z, j in ((1, -1), (-1, 0)): A, B = G(1.0)[:, j], G(.35)[:, j]; b.plat(np.stack([A, B], 1), ZLOTO if poziom < 2 else PORC, (0, 0, 9)); C = B * (1, .90, 1); b.plat(np.stack([np.column_stack([C[:, :2], 0 * C[:, 0] + 7.2]), C], 1), OKNA, (0, 0, 8))
    if poziom == 2: return b.siatka()
    for s in (-1, 1): b.pudlo(*sorted((s * 91, s * 91.6)), -6.2, 6.2, 7.2, 11.4, OKNA)
    for x in np.arange(-105, 106, 30.0):
        for z in (1, -1): b.rura([(x, z * 14.4, 7), (x, z * 14.4, 13.2), (x, z * 12.8, 14.0)], .22, GRAFIT, 5 if not poziom else 3); b.pudlo(x - .55, x + .55, *sorted((z * 12.0, z * 13.2)), 13.7, 14.05, LAMPA)
    for s in (-1, 1):
        for z in (1, -1): b.pudlo(s * 104 - 5.5, s * 104 + 5.5, *sorted((z * 3.4, z * 9.0)), 7.2, 8.5, PORC, ZIELEN)
    return b.siatka()


def drzewa_przystani():
    L = np.random.default_rng([7]); w = []
    for s in (-1, 1):
        for z in (-1, 1):
            for i in range(3): w.append((s * 104 + (i - 1) * 3.4, z * 6.2 + L.uniform(-.8, .8), 8.3, L.uniform(8.5, 12.5), L.uniform(2.6, 3.4), L.uniform(0, 6.28), PALMA, *(L.uniform(.92, 1.08) * np.ones(3))))
    return np.array(w)


# ═══ Zestaw ═══
def _node(*arg): return subprocess.run(['node', *arg], cwd=REPO, capture_output=True, text=True, encoding='utf-8', check=True).stdout


def czesci():
    _node('scripts/miastoB-statki.mjs'); ruch = lambda id_: dict(rodzaj='modul', modul='src/game/miastoB/ruch.js', id=id_); w = {}
    for i in range(3): w[f'jacht_{i}'] = dict(poziomy=jacht(i), szklo=None, ekrany=[], opis=dict(nazwa=f'Jacht 437 m, malowanie {i + 1}', budzet=31000, otwarte=True, progi=(900, 4200, 60000)))
    w['liniowiec'] = dict(poziomy=liniowiec(), szklo=None, ekrany=[], opis=dict(nazwa='Liniowiec 634 m', budzet=25000, otwarte=True, progi=(1100, 6200, 26000), ruch=ruch('liniowiec')))
    w['prom'] = dict(poziomy=prom(), szklo=None, ekrany=[], opis=dict(nazwa='Prom 95 m', budzet=10000, otwarte=True, progi=(420, 1700, 18000), ruch=ruch('prom')))
    w['taksowka'] = dict(poziomy=[taksowka(i) for i in range(3)], szklo=None, ekrany=[], opis=dict(nazwa='Taksówka powietrzna 16,6 m', budzet=3000, otwarte=True, progi=(170, 620, 5200), ruch=ruch('taksowka')))
    w['przystan_promow'] = dict(poziomy=[przystan(i) for i in range(3)], szklo=None, ekrany=[], opis=dict(nazwa='Przystań promowa', budzet=9000, otwarte=True, progi=(700, 3200, 40000), drzewa=drzewa_przystani()))
    return w


def rozstaw():
    """Rzeczy nieruchome i statki z rozkładu w jednej chwili (ich miejsca co klatkę liczy strona)."""
    M = json.loads(_node('scripts/miastoB-ruch.mjs', '--miejsca', '1').strip().splitlines()[-1]); return {k: np.array(v, float) for k, v in M.items()}
