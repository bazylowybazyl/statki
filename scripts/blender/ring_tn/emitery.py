# ŹRÓDŁO TARCZY. Klamry są pałąkami tarczy: prąd idzie z rury wirnika przez generator w stopie klamry (`maszyneria.generator`), dalej przewodem po wewnętrznej
# stronie łuku do głowic, które trzymają błonę. Brzeg tarczy trzyma złota szyna na grzbiecie dolnej ściany, między wieżami stoją na niej małe głowice.
# AGENT, przy przenoszeniu do gry (uwagi zlecającego do renderu tarcza-2, 2026-12-28): głowice wyglądają jak rząd lampionów. Mają być smuklejsze i bardziej techniczne:
# mniej sztuk (co 6–8 km), duży płaski talerz zwrócony w stronę tarczy, cewka częściowo schowana w łuku, wokół najwyżej kilka lamp roboczych.
import numpy as np
from bryly import Bufor, krzywa, norm, PI
from tworzywa import *
from maszyneria import belka, walec, przewod
import klamra


def glowica(B, P, os, ku, r, det=2, impuls=False):
    """Głowica emitera: siodło, izolator z trzema cewkami, czasza z soczewką i cztery porcelanowe palce. `os` — kierunek, w którym patrzy; `ku` — wzdłuż pasa; r [km] — skala."""
    P, n = np.asarray(P, float), norm(os); u = norm(np.asarray(ku, float) - n * (np.asarray(ku, float) @ n)); v = np.cross(n, u); m = 48 if det == 2 else 20; K = lambda a: u * np.cos(a) + v * np.sin(a); t = lambda prof, mat, k=m: B.toczenie(P, n, [(q * r, h * r) for q, h in prof], mat, k)
    belka(B, P - n * .10 * r, P + n * .30 * r, 2.5 * r, 1.7 * r, PORC, u, 1.9 * r, 1.45 * r); belka(B, P + n * .22 * r, P + n * .30 * r, 2.12 * r, 1.62 * r, ZLOTO, u)
    t([(.86, .30), (.86, .42), (.70, .50), (.52, .54), (.52, .66)], [GRAFIT, ZLOTO, METAL, GRAFIT])
    for i, (R, h) in enumerate(((.74, .66), (.64, 1.02), (.54, 1.36))):
        t([(.36, h), (R, h), (R + .05, h + .05), (R + .05, h + .07), (R, h + .12), (R + .05, h + .15), (R + .05, h + .17), (R, h + .22), (.36, h + .22), (.36, h)], [METAL, MIEDZ, MIEDZ, MIEDZ, MIEDZ, MIEDZ, MIEDZ, METAL, GRAFIT]); t([(.30, h + .22), (.50 - .05 * i, h + .27), (.34, h + .30), (.46 - .05 * i, h + .35), (.30, h + .38)], PORC, m // 2)
    t([(.30, 1.70), (.40, 1.74), (.84, 2.02), (.90, 2.12), (.84, 2.14), (.40, 1.88), (.24, 1.84)], [METAL, METAL, ZLOTO, ZLOTO, METAL, GRAFIT]); t([(.24, 1.84), (.18, 1.92), (0, 1.95)], IMPULS if impuls else STRUMIEN, m // 2)
    for k in range(4):
        a = PI / 4 + k * PI / 2; d = K(a); C = krzywa(np.array([P + (d * q + n * h) * r for q, h in ((.80, .34), (1.16, .82), (1.24, 1.45), (1.02, 2.10), (.74, 2.48))]), 16 if det == 2 else 8); T = norm(np.gradient(C, axis=0)); S = np.cross(n, d); W = np.linspace(1, .30, len(C)) * r; V = np.cross(T, S)
        B.ksztalt(C, np.repeat(S[None], len(C), 0), V, np.stack([np.stack([W * q, W * h], -1) for q, h in ((-.15, -.05), (-.09, .10), (.09, .10), (.15, -.05), (.08, -.11), (-.08, -.11))], 1), [PORC, PORC, PORC, ZLOTO, GRAFIT, ZLOTO], (PORC, PORC))
    if det < 2: return
    # miara wielkości: obejście z barierką i drobne światła
    t([(.98, .36), (1.12, .36), (1.12, .375), (.98, .375), (.98, .36)], GRAFIT); t([(1.115, .43), (1.122, .43), (1.122, .437), (1.115, .437), (1.115, .43)], ZLOTO)
    for k in range(36): d = K(2 * PI * k / 36); belka(B, P + (d * 1.118 + n * .375) * r, P + (d * 1.118 + n * .435) * r, .006 * r, .006 * r, ZLOTO, d)
    for k in range(16): d = K(2 * PI * (k + .5) / 16); q = P + (d * 1.05 + n * .39) * r; B.pudlo(q - .010 * r, q + .010 * r, DROBNA)
    for k in range(4): d = K(k * PI / 2); q = P + (d * 1.12 + n * .56) * r; belka(B, q - n * .16 * r, q, .05 * r, .05 * r, GRAFIT, d); B.pudlo(q - .055 * r, q + .055 * r, ROBOCZA)      # reflektory na obejściu oświetlają cewki


def miejsca(n=1400, odstep=4.9):
    """Miejsca głowic wzdłuż jednego pasa nad lądem i ciąg przewodu: (indeksy głowic, z, b, odsunięcie, szerokość, grubość)."""
    z, b, off, w, h = klamra.os_pasa(n + 1); d = np.concatenate([[0], np.cumsum(np.hypot(np.diff(z), np.diff(b)))]); nad = np.where(b < -7.5)[0]; a, e = d[nad[0]], d[nad[-1]]; ile = int(round((e - a) / odstep)); cel = a + (np.arange(ile) + .5) * (e - a) / ile
    return np.searchsorted(d, cel), nad, z, b, off, w, h, d


def na_klamrze(det=2):
    B = Bufor(); idx, nad, z, b, off, w, h, d = miejsca()
    for zn in (-1, 1):
        C, T, U, V = klamra.ramki(z, b, off, zn)
        for j, i in enumerate(idx): glowica(B, C[i] + V[i] * .02, -V[i], T[i], .40 + .10 * w[i], det, impuls=False)
        k = nad[:: 7 if det == 2 else 20]
        for q, r, mt in ((-.27, .085, MIEDZ), (.27, .085, MIEDZ), (.40, .05, GRAFIT), (-.40, .05, GRAFIT)): B.rura(C[k] + U[k] * (q * w[k] / 2)[:, None] - V[k] * .06, r, mt, 10 if det == 2 else 6)
        if det == 2:
            for i in np.searchsorted(d, np.arange(d[nad[0]] + .6, d[nad[-1]], 1.2)): belka(B, C[i] - U[i] * w[i] * .24 - V[i] * .08, C[i] + U[i] * w[i] * .24 - V[i] * .08, .10, .20, ZLOTO, T[i])
            for i in np.searchsorted(d, np.arange(d[nad[0]] + .3, d[nad[-1]], 1.2)):
                for s in (-1, 1): q = C[i] + U[i] * s * w[i] * .31 - V[i] * .03; B.pudlo(q - .008, q + .008, DROBNA)
    return B


def na_grzbiecie(B, xs, c, det):
    """Małe głowice przy szynie, która trzyma brzeg tarczy na grzbiecie dolnej ściany."""
    for x, cc in zip(xs, c): glowica(B, (x, cc + .55, -148.95), (0, -.80, .60), (1, 0, 0), .24, 1 if det else 0)
