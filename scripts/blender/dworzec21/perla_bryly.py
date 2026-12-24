# WSPÓLNE BRYŁY DWORCA PALMA NOVA („rzeczy z morza”): falujące powłoki, żebra wachlarza, palmy, baseny. Sam numpy, układ jak w `siatka.py`.
# Jedna fala biegnie przez cały dworzec: rysują ją białe okapy, a pod okapem idzie ciągła ciepła linia. Tu są tylko narzędzia kształtu.
import numpy as np
from siatka import A, PI, Bufor, _norm
from barwy import *
from drobne import bufor, drzewo, kula


def gladki(a, b, x):
    """Łagodne przejście 0 → 1 między a i b."""
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def garb(x, s, w):
    """Łagodne wzniesienie o środku s i połowie szerokości w (1 w środku, 0 poza)."""
    t = np.clip(np.abs((np.asarray(x, float) - s) / w), 0, 1); return np.cos(t * PI / 2) ** 2


def platy(u, ile):
    """Szerokość rabaty jako ułamek tarasu: ciąg soczewek zwężających się na końcach."""
    return .06 + ile * np.abs(np.sin(PI * np.asarray(u, float))) ** .55


def los_plata(u, j, szansa):
    """Czy soczewka numer floor(u) na warstwie j jest zagospodarowana (powtarzalnie, bez losowania)."""
    k = np.floor(np.asarray(u, float)); return (np.sin(k * 12.9898 + j * 78.233) * 43758.5453) % 1 < szansa


def probki(x0, x1, f, n, skret=.62):
    """n + 1 punktów na [x0, x1] zagęszczonych tam, gdzie krzywe f(x) → (…, x) skręcają (`skret` — udział zakrętów); oba końce zostają dokładne."""
    x = np.linspace(x0, x1, 2400); y = np.atleast_2d(f(x)); kat = np.abs(np.diff(np.arctan(np.gradient(y, x, axis=1)), axis=1)).sum(0); q = np.convolve(np.pad(kat, 30, 'edge'), np.ones(61) / 61, 'valid'); d = skret * q / max(q.sum(), 1e-9) + (1 - skret) * np.diff(x) / (x1 - x0)
    s = np.concatenate([[0], np.cumsum(d)]); r = np.interp(np.linspace(0, s[-1], n + 1), s, x); r[0], r[-1] = x0, x1; return r


def fala(b, P, m, miekkie=(), ciagle=False, zwin=False):
    """Powłoka z siatki punktów (u, v, 3), normalna d/du × d/dv: gładka wzdłuż u, a między pasami v ostra, oprócz punktów v z `miekkie`.
    m — materiał na pas v albo tablica (u, v). `ciagle`: u to całe pole i sąsiednie pole przedłuża kształt; `zwin`: u się zamyka."""
    P = np.asarray(P, float)
    if zwin: P = np.concatenate([P, P[:1]])
    T = np.zeros_like(P); e = np.diff(P, axis=0); T[1:-1] = _norm(e[1:]) + _norm(e[:-1]); T[0], T[-1] = e[0], e[-1]
    if ciagle or zwin: T[0] = T[-1] = _norm(e[0]) + _norm(e[-1])
    D = np.diff(P, axis=1); N0, N1 = _norm(np.cross(T[:, :-1], D)), _norm(np.cross(T[:, 1:], D))      # (u, pas v, 3) na dolnym i górnym brzegu pasa
    zle = np.linalg.norm(N0, axis=2) < .5; N0[zle] = N1[zle]; zle = np.linalg.norm(N1, axis=2) < .5; N1[zle] = N0[zle]
    for k in miekkie: s = _norm(N1[:, k - 1] + N0[:, k]); N1[:, k - 1] = s; N0[:, k] = s
    Q = np.stack([P[:-1, :-1], P[1:, :-1], P[1:, 1:], P[:-1, 1:]], 2); N = np.stack([N0[:-1], N0[1:], N1[1:], N1[:-1]], 2)
    M = np.broadcast_to(np.asarray(m, int), Q.shape[:2]); pole = np.linalg.norm(np.cross(Q[:, :, 2] - Q[:, :, 0], Q[:, :, 3] - Q[:, :, 1]), axis=2); w = (pole > 1e-4) & (M >= 0)
    b.kw(Q[w], M[w], N[w])


def sekcja(b, xs, pts, m, miekkie=(), ciagle=False):
    """Falująca listwa: pts [(g, z)…] od lica z dołu do góry, każda współrzędna liczbą albo tablicą po xs; m na odcinek: liczba albo tablica po odcinkach
    xs (−1 pomija ścianę)."""
    n = len(xs); P = np.stack([np.column_stack([xs, np.broadcast_to(np.asarray(g, float), n), np.broadcast_to(np.asarray(z, float), n)]) for g, z in pts], 1)
    M = np.stack([np.broadcast_to(np.asarray(q, int), n - 1) for q in m], 1); fala(b, P, M, miekkie, ciagle)


def zebro(b, P, W, D, os, m=MUSZLA, m_czolo=None, tyl=False):
    """Żebro (płetwa) wzdłuż krzywej P (n, 3) leżącej na powłoce: W — szerokość, D — wysunięcie wzdłuż kierunku `os` (n, 3) od powłoki."""
    P = np.asarray(P, float); n = len(P); t = _norm(np.gradient(P, axis=0)); os = _norm(np.broadcast_to(np.asarray(os, float), P.shape)); u = _norm(np.cross(t, os))
    W, D = np.broadcast_to(np.asarray(W, float), n)[:, None] / 2, np.broadcast_to(np.asarray(D, float), n)[:, None]; a, c, d, e = P - u * W, P - u * W + os * D, P + u * W + os * D, P + u * W
    mc = m if m_czolo is None else m_czolo; Q = np.stack([a, c, d, e, a] if tyl else [a, c, d, e], 1); fala(b, Q[:, ::-1], [m, mc, m, m][::-1] if tyl else [m, mc, m])


def pas_wzdluz(b, P, a, m, dz=0.0):
    """Płaski pas między krzywymi P i a (n, 3) z normalną d/du × (a − P)."""
    fala(b, np.stack([np.asarray(P, float) + A(0, 0, dz), np.asarray(a, float) + A(0, 0, dz)], 1), [m])


# ── zieleń i drobiazgi ──
@bufor
def _palma(b, odm=0):
    """Palma królewska wysokości 1 (wstawiana ze skalą 8–14 m): smukły, lekko wygięty pień i pióropusz liści."""
    r = np.random.default_rng(odm); k = r.uniform(0, 2 * PI); wy = .10 * (1 + odm % 2); c, s = np.cos(k), np.sin(k)
    t = np.linspace(0, 1, 4); P = np.column_stack([wy * c * t ** 2, wy * s * t ** 2, .86 * t]); b.rura(P, [.030, .019, .016, .020], DREWNO, 5); o = P[-1]; kula(b, *o, .034, ZIELEN_J, 5, 2)
    n = 11
    for i in range(n):
        q = i * 2 * PI / n + r.uniform(-.12, .12); a = A(np.cos(q), np.sin(q), 0); u = A(-a[1], a[0], 0); w = (.05, .085, .060, .0); l = r.uniform(.38, .47); pod = r.uniform(.05, .17)
        S = [o + a * l * f + A(0, 0, h + pod * g) for f, h, g in ((0, .0, 0), (.36, .085, .55), (.74, .055, .5), (1.0, -.10, .1))]                       # grzbiet liścia
        for j in range(3):
            for z in (-1, 1): e0, e1 = S[j] + u * z * w[j] - A(0, 0, w[j] * .55), S[j + 1] + u * z * w[j + 1] - A(0, 0, w[j + 1] * .55); f = [S[j], e0, e1, S[j + 1]]; f = f if z > 0 else f[::-1]; b.kw([f[::-1]], (ZIELEN_J, ZIELEN)[(i + (z > 0)) % 2]); b.kw([f], ZIELEN)


def palma(b, x, g, z, h=11.0, i=0):
    """Miejsce palmy w grze (obrazek z atlasu toru) z bryłą zastępczą; liście z `_palma` widać tylko w szkicach."""
    drzewo(b, x, g, z, h, ('palma', 'daktylowiec', 'palma')[int(i) % 3])


def zarosla(b, x, g, z, h=3.0, i=0): drzewo(b, x, g, z, h, ('bananowiec', 'paproc', 'krzew', 'kwitnace')[int(i) % 4])


def do_szkicu(b):
    """Kopia bufora z palmami z liści zamiast ośmiościanów: tylko do oceny obrazu w szkicowniku."""
    w = Bufor(); P, N, M = b.tablice(); q = ~np.isin(M, KORONY); w.p, w.n, w.m = [P[q]], [N[q]], [M[q]]
    for i, (x, g, z, h, r, gat) in enumerate(b.drzewa):
        if gat in ('palma', 'daktylowiec'): w.wstaw(_palma(i % 5), [(x, g, z, i * 1.7, h)])
        else: w.wstaw(krzew(i % 3), [(x, g, z + h * .3, i * 1.3, (r * .8, r * .8, h * .5))])
    return w


@bufor
def krzew(b, i=0):
    r = np.random.default_rng(i)
    for j in range(3): kula(b, r.uniform(-.5, .5), r.uniform(-.5, .5), r.uniform(.1, .5), r.uniform(.6, .9), (ZIELEN, ZIELEN_J, KORONA_K)[(i + j) % (3 if i == 2 else 2)], 6, 4)


@bufor
def lezaki(b):
    """Dwa leżaki pod jasnym parasolem."""
    for s in (-1, 1): b.pudlo(s * 1.5 - .35, s * 1.5 + .35, -.95, .55, .28, .40, BIEL); b.kw([[(s * 1.5 - .35, .55, .40), (s * 1.5 + .35, .55, .40), (s * 1.5 + .35, 1.05, .95), (s * 1.5 - .35, 1.05, .95)]], BIEL); b.kw([[(s * 1.5 + .35, .55, .40), (s * 1.5 - .35, .55, .40), (s * 1.5 - .35, 1.05, .95), (s * 1.5 + .35, 1.05, .95)]], DREWNO)
    b.toczenie((0, .3, 0), [(.05, 0), (.05, 2.5)], MOSIADZ, 4); b.toczenie((0, .3, 0), [(1.9, 2.25), (1.0, 2.62), (0, 2.8)], SKORA, 8, gladko=False); b.toczenie((0, .3, 0), [(0, 2.6), (1.9, 2.25)], MUSZLA, 8, gladko=False)


@bufor
def lampa_perla(b, h=11.0):
    """Latarnia: wygięta łodyga i jedna duża perła w muszelce."""
    t = np.linspace(0, 1, 5); b.toczenie((0, 0, 0), [(1.1, 0), (.9, .7), (.4, 1.2)], MUSZLA, 8); b.rura(np.column_stack([1.5 * t ** 2, 0 * t, 1 + (h - 1) * np.sin(t * PI / 2)]), [.30, .24, .20, .17, .15], MOSIADZ, 6)
    kula(b, 2.3, 0, h - .9, 1.15, LAMPA, 10, 6); b.toczenie((2.3, 0, h - .9), [(1.5, .55), (1.25, 1.0), (.6, 1.45), (0, 1.55)], MUSZLA, 10); b.toczenie((2.3, 0, h - .9), [(0, 1.45), (1.2, .92), (1.5, .55)], MACICA, 10)
