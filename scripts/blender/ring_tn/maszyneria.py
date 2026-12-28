# CO TRZYMA RING: maszynownia za filarami dolnej ściany. Przez wszystkie arkady biegnie rura wirnika, w której pędzi masa szybsza niż orbita; magnesy w obręczach
# przenoszą na nią ciężar ringu. Między nimi koła zamachowe w widełkach, naciągi z siłownikami do podstaw wież albo reaktory z wymiennikami, w każdej arkadzie co innego.
# AGENT, przy przenoszeniu do gry (uwagi zlecającego do renderów sciana-1 i sciana-2, 2026-12-27): koło ma 3 km, a wygląda na kilka metrów, bo brakuje drobnicy.
# Dodać punkty odniesienia: rzędy małych lamp na pomostach, barierki i drabiny, suwnice i pojazdy serwisowe, gęstszy podział płyt na piastach, siłownikach
# i rurze. Zamiast kilku dużych białych plam dużo małych świateł. Lampy pod gzymsem ściszyć, bo odciągają wzrok od maszyn.
# Układ modułu jak w `brzeg.py`: x od osi kolumny do osi następnej, b (ku Ziemi ujemne, tam jest dół), z. Kilometry.
import numpy as np
from bryly import Bufor, krzywa, norm, zaokr, PI
from miara import ZEBRO
from tworzywa import *

TYL, SPOD, WIERZCH = -147.0, -5.6, 1.9                 # ściana tylna, dno (ku Ziemi) i strop komory
OS = np.array([-2.15, -148.75]); RW = .66              # oś (b, z) i promień rury wirnika
FILAR = ZEBRO / 7                                      # filary stoją w (i + ½)·FILAR, więc światła między nimi mają środek w całkowitych wielokrotnościach
# Na dwudziestu przęsłach od klamry do klamry: K generator tarczy w stopie klamry, A cewki i zasilanie, B koła, C naciągi, D reaktory. Sąsiednie arkady zawsze się różnią.
ODMIANY = 'KCADBACBDACBDCBACDBK'
odmiana = lambda i: ODMIANY[i % 20]
X, Bk, Zt = np.eye(3)
L3 = lambda a, b, t: np.asarray(a, float) + (np.asarray(b, float) - np.asarray(a, float)) * t


def belka(B, P0, P1, w, g, mat, ku=None, w1=None, g1=None):
    """Belka skrzynkowa od P0 do P1; `ku` — kierunek szerokości `w`."""
    P0, P1 = np.asarray(P0, float), np.asarray(P1, float); T = norm(P1 - P0); k = X if ku is None else np.asarray(ku, float); U = norm(k - T * (k @ T)); V = np.cross(T, U); f = .16; S = lambda a, c: [(-a / 2, -c * (.5 - f)), (-a * (.5 - f), -c / 2), (a * (.5 - f), -c / 2), (a / 2, -c * (.5 - f)), (a / 2, c * (.5 - f)), (a * (.5 - f), c / 2), (-a * (.5 - f), c / 2), (-a / 2, c * (.5 - f))]
    B.ksztalt([P0, P1], [U, U], [V, V], np.array([S(w, g), S(w1 or w, g1 or g)]), mat, (mat, mat))


def walec(B, P0, P1, r, mat, m=20, kolnierz=0.0):
    P0, P1 = np.asarray(P0, float), np.asarray(P1, float); d = np.linalg.norm(P1 - P0); prof = [(0, 0), (r, 0), (r, d), (0, d)] if not kolnierz else [(0, 0), (r + kolnierz, 0), (r + kolnierz, .07), (r, .07), (r, d - .07), (r + kolnierz, d - .07), (r + kolnierz, d), (0, d)]
    B.toczenie(P0, P1 - P0, prof, mat if not kolnierz else [ZLOTO, ZLOTO, ZLOTO, mat, ZLOTO, ZLOTO, ZLOTO], m)


def przewod(B, P, r, mat, m=10, n=14): B.rura(krzywa(np.asarray(P, float), n), r, mat, m)


def kratownica(B, P0, P1, bok, r, mat, ku, oczko=None):
    """Dźwigar kratowy o kwadratowym przekroju: cztery pasy i ukośne pręty na ścianach."""
    P0, P1 = np.asarray(P0, float), np.asarray(P1, float); T = norm(P1 - P0); U = norm(np.asarray(ku, float) - T * (np.asarray(ku, float) @ T)); V = np.cross(T, U); d = np.linalg.norm(P1 - P0); n = max(2, int(round(d / (oczko or bok)))); R = [U + V, U - V, -U - V, -U + V]
    for q in R: belka(B, P0 + q * bok / 2, P1 + q * bok / 2, r * 2.2, r * 2.2, mat, U)
    for k in range(n):
        a, c = L3(P0, P1, k / n), L3(P0, P1, (k + 1) / n)
        for j in range(4): p, q = (R[j], R[(j + 1) % 4]) if k % 2 else (R[(j + 1) % 4], R[j]); belka(B, a + p * bok / 2, c + q * bok / 2, r * 1.3, r * 1.3, mat, U)


def lampa(B, x0, x1, b, z, w=.07): B.pudlo((x0, b - w / 2, z - w / 2), (x1, b + w / 2, z + w / 2), LAMPA)


# ── Kręgosłup ──
def wirnik(B, det):
    m = {2: 56, 1: 28, 0: 12}[det]; n = 20; kr = ZEBRO / n; P, M = [], []
    if det == 0: B.toczenie((0, *OS), X, [(RW, 0), (RW, ZEBRO)], WIRNIK, m); return
    for i in range(n):
        x = i * kr; P += [(RW, x), (RW, x + kr - .30), (RW + .09, x + kr - .27), (RW + .09, x + kr - .17), (RW, x + kr - .14)]; M += [WIRNIK, ZLOTO, ZLOTO, ZLOTO, WIRNIK]
    P += [(RW, ZEBRO)]; B.toczenie((0, *OS), X, P, M, m)
    for a in (-.62, .62):                               # szczelina podglądu: przez nią widać światło strumienia
        c = np.array([0, OS[0] + np.sin(a) * (RW + .012), OS[1] - np.cos(a) * (RW + .012)]); B.pudlo((0, c[1] - .010, c[2] - .012), (ZEBRO, c[1] + .010, c[2] + .012), STRUMIEN)
    if det == 2:
        for a in np.linspace(0, 2 * PI, 10, endpoint=False):  # kable po powłoce rury
            if abs(np.cos(a)) < .35: B.rura([[0, OS[0] + np.sin(a) * (RW + .05), OS[1] - np.cos(a) * (RW + .05)], [ZEBRO, OS[0] + np.sin(a) * (RW + .05), OS[1] - np.cos(a) * (RW + .05)]], .035, MIEDZ, 8)


def obrecz(B, x, det, r0=.84, R=1.30, w=.62, jarzma=10, nogi=True, impuls=False):
    """Magnes: miedziane uzwojenie w stalowych jarzmach, od środka szczelina, w której widać impuls."""
    m = {2: 64, 1: 32, 0: 12}[det]; C = np.array([x, *OS]); h = w / 2
    if det == 0: B.toczenie(C, X, [(r0, -h), (R, -h), (R, h), (r0, h), (r0, -h)], MIEDZ, m); return
    zw = 7; prof = [(r0, -h), (R - .08, -h)] + [(R - .08 + (.05 if k % 2 else 0), -h + w * (k + q) / zw) for k in range(zw) for q in (.12, .88)] + [(R - .08, h), (r0, h), (r0, -h)]; B.toczenie(C, X, prof, [METAL] + [MIEDZ] * (len(prof) - 4) + [METAL, GRAFIT], m)
    B.toczenie(C, X, [(r0 - .012, -.09), (r0 - .012, .09)], IMPULS if impuls else STRUMIEN, m)
    for a in np.linspace(0, 2 * PI, jarzma, endpoint=False) + PI / jarzma:
        d = np.array([0, np.sin(a), -np.cos(a)]); belka(B, C + d * (r0 - .05), C + d * (R + .10), w + .20, .26, METAL, X)
        if det == 2:
            for zn in (-1, 1):
                for q in (.28, .55, .82): walec(B, C + d * (r0 + (R - r0) * q) + X * zn * (h + .10), C + d * (r0 + (R - r0) * q) + X * zn * (h + .135), .038, ZLOTO, 8)
    if not nogi: return
    for kb, kz, ab, az in ((-1, 1, SPOD + .1, TYL - .1), (1, 1, WIERZCH - .1, TYL - .1), (-1, -1, SPOD + .1, -150.25), (1, -1, WIERZCH - .1, -150.25)):
        d = norm([0, ab - OS[0], az - OS[1]]); P0, P1 = C + d * (R - .02), np.array([x, ab, az])
        for zn in (-1, 1): belka(B, P0 + X * zn * .20, P1 + X * zn * .42, .13, .34, METAL, X, .16, .56)
        belka(B, L3(P0, P1, .5) - X * .34, L3(P0, P1, .5) + X * .34, .12, .16, GRAFIT, d); walec(B, P0 - X * .36, P0 + X * .36, .10, ZLOTO, 14); B.pudlo(P1 - [.66, .10, .34], P1 + [.66, .10, .34], GRAFIT)
    if det == 2:
        for k, q in enumerate((-.18, 0, .18)): p = C + np.array([q, .92, -.92]) * 1.0; przewod(B, [p, p + [.05, .45, -.42], [x + q * 1.8 + .4, 1.25, -150.02], [x + q * 1.8 + .9, 1.42, -149.75]], .062, MIEDZ if k == 1 else GRAFIT)


# ── Wspólne wyposażenie komory ──
def komora(B, det, bez_lamp=()):
    """Wręgi, rury na tylnej ścianie, szyny zasilania, pomosty, lampy robocze."""
    n = 14; kr = ZEBRO / n; dr = np.array([(-150.45, WIERZCH - .18), *[q for q in zaokr([(-150.45, WIERZCH - .18), (TYL - .22, WIERZCH - .18), (TYL - .22, SPOD + .18), (-150.45, SPOD + .18)], .55, 4)[0][5:15]], (-150.45, SPOD + .18)])
    for i in range(n):
        x = (i + .5) * kr; C = np.array([[x, b, z] for z, b in dr]); T = norm(np.gradient(C, axis=0)); V = np.cross(T, X); B.ksztalt(C, np.repeat(X[None], len(C), 0), V, [(-.17, -.20), (.17, -.20), (.17, -.12), (.06, -.10), (.06, .12), (.17, .14), (.17, .22), (-.17, .22), (-.17, .14), (-.06, .12), (-.06, -.10), (-.17, -.12)], GRAFIT)
        for b, z in ((WIERZCH - .10, -149.0), (SPOD + .10, -149.0)): B.pudlo((x - kr * .36, b - .05, z - .07), (x + kr * .36, b + .05, z + .07), ROBOCZA) if i % 2 else None      # światła w głębi komory, za maszynami
        if det and i not in bez_lamp: [B.pudlo((x + kr * q - .045, b - .02, z - .03), (x + kr * q + .045, b + .02, z + .03), LAMPA) for q in (.2, .35, .5, .65, .8) for b, z in ((WIERZCH - .42, -150.20), (SPOD + .40, -150.05))]
        if det == 2:
            for q, r, mt in ((.26, .10, RURA), (.40, .06, MIEDZ), (.52, .13, RURA), (.70, .06, MIEDZ)): xx = x + kr * q; przewod(B, [[xx, SPOD + .5, TYL - .16], [xx, -4.0, TYL - .16], [xx + (.12 if i % 2 else 0), -2.4, TYL - .16], [xx, .2, TYL - .16], [xx, WIERZCH - .5, TYL - .16]], r, mt, 8, 9)
    for b, z, r in ((-4.75, -147.42, .20), (.95, -147.42, .20), (-4.25, -147.36, .11)): B.rura([[0, b, z], [ZEBRO, b, z]], r, RURA, 14 if det else 6)
    if not det: return
    for z in (-149.55, -149.95): B.pudlo((0, 1.38, z - .055), (ZEBRO, 1.70, z + .055), MIEDZ)
    for i in range(28): B.toczenie(((i + .5) * ZEBRO / 28, 1.70, -149.75), Bk, [(.20, 0), (.12, .05), (.17, .09), (.11, .13), (.16, .18)], PORC, 12)
    if det == 2:
        for b, z in ((-4.55, -149.95), (.62, -150.15)): kratownica(B, (0, b, z), (ZEBRO, b, z), .15, .011, METAL, Bk, .21); B.pudlo((0, b + .082, z - .12), (ZEBRO, b + .094, z + .12), GRAFIT)
        for i in range(4): x = (i + .5) * ZEBRO / 4 + 1.05; kratownica(B, (x, -4.5, -150.05), (x, .6, -150.12), .12, .009, METAL, X, .17)


def drobnica(B, det):
    """Miara wielkości: drobne światła wzdłuż pomostów, drabiny na wręgach, wózki serwisowe."""
    if det < 2: return
    for b, z in ((-4.55 + .115, -150.075), (.62 + .115, -150.275)):
        for i in range(84): x = (i + .5) * ZEBRO / 84; B.pudlo((x - .012, b - .012, z - .012), (x + .012, b + .012, z + .012), DROBNA)
        for i in range(168): x = (i + .5) * ZEBRO / 168; belka(B, (x, b - .02, z + .005), (x, b + .055, z + .005), .006, .006, ZLOTO, X)
        for h in (.030, .055): B.rura([[0, b + h, z + .005], [ZEBRO, b + h, z + .005]], .0035, ZLOTO, 4)
    for i in range(7):
        x = (i + .5) * FILAR + .34
        for q in (-.028, .028): B.rura([[x + q, SPOD + .3, -150.36], [x + q, WIERZCH - .3, -150.36]], .005, METAL, 4)
        for k in range(110): y = SPOD + .35 + k * .062; belka(B, (x - .028, y, -150.36), (x + .028, y, -150.36), .005, .005, METAL, Bk)
        for k in range(9): y = SPOD + .7 + k * .78; B.pudlo((x + .055, y, -150.375), (x + .077, y + .022, -150.353), DROBNA)
    for x, b, z in ((3.1, -4.42, -149.95), (9.6, .75, -150.15), (17.9, -4.42, -149.95), (24.4, .75, -150.15), (13.2, 1.74, -149.75)):
        B.pudlo((x - .13, b, z - .045), (x + .13, b + .035, z + .045), GRAFIT); B.pudlo((x - .11, b + .035, z - .04), (x + .02, b + .10, z + .04), ZLOTO); B.pudlo((x + .03, b + .035, z - .035), (x + .115, b + .085, z + .035), PORC)
        for q in (-.135, .135): B.pudlo((x + q - .008, b + .04, z - .03), (x + q + .008, b + .055, z + .03), DROBNA)


def suwnica(B, x, det):
    """Suwnica serwisowa: most od dna do stropu na dwóch szynach, wózek z zapasowym segmentem cewki."""
    for b in (SPOD + .28, WIERZCH - .25): belka(B, (0, b, -150.42), (ZEBRO, b, -150.42), .16, .12, ZLOTO, Bk)
    if not det: return
    for q in (-.22, .22): kratownica(B, (x + q, SPOD + .3, -150.28), (x + q, WIERZCH - .3, -150.28), .20, .018, ZLOTO, X, .26)
    for b in (SPOD + .30, WIERZCH - .28): B.pudlo((x - .55, b - .10, -150.46), (x + .55, b + .10, -150.14), METAL)
    B.pudlo((x - .42, -.62, -150.55), (x + .42, -.02, -150.12), METAL); B.pudlo((x - .30, -.52, -150.62), (x + .30, -.14, -150.55), ZLOTO); lampa(B, x - .25, x + .25, -.70, -150.50, .06)
    for q in (-.2, .2): B.rura([[x + q, -.62, -150.35], [x + q, -1.32, -150.35]], .016, METAL, 6)
    B.pudlo((x - .5, -1.60, -150.47), (x + .5, -1.32, -150.23), MIEDZ)


def sterownia(B, lustro=False):
    """Jedyne okna w ścianie: sterownia przy podstawie wieży, mały zwarty blok na stropowej wardze."""
    x0, x1 = 2.45, 4.35; B.pudlo((x0, -.42, -150.95), (x1, 1.85, -149.7), PORC_C); B.pudlo((x0 - .05, -.50, -151.02), (x1 + .05, -.42, -149.65), ZLOTO); B.siec([[(x0 + .15, -.32, -150.955), (x0 + .15, .36, -150.955)], [(x1 - .15, -.32, -150.955), (x1 - .15, .36, -150.955)]], GALERIA)


# ── Odmiany ──
def kolo(B, x, det):
    """Żyroskop trzymający ring w osi: ciężki wieniec z odważnikami na talerzu z otworami, dwie ramy kardana pod różnym kątem i widełki od dna do stropu."""
    C = np.array([x, -2.35, -150.62]); m = 96 if det == 2 else 40
    def osie(kx, kb): n = norm(np.array([np.sin(kx), np.sin(kb), 1.0])); u = norm(np.cross(n, Bk)); return n, u, np.cross(n, u)
    n, u, v = osie(np.radians(34), np.radians(-12)); K = lambda q: u * np.cos(q) + v * np.sin(q)
    B.toczenie(C, n, [(1.02, -.20), (1.10, -.30), (1.34, -.30), (1.42, -.20), (1.42, .20), (1.34, .30), (1.10, .30), (1.02, .20), (1.02, -.20)], [METAL, METAL, METAL, MIEDZ, METAL, METAL, METAL, GRAFIT], m)
    il = 12
    for k in range(il): d = K(2 * PI * (k + .5) / il); belka(B, C + d * 1.14, C + d * 1.46, .17, .66, ZLOTO, np.cross(n, d))            # odważniki wieńca
    o = 8; rr = np.array([.40, .56, .80, 1.04])                                                                                                                   # talerz: osiem okien między grubymi żebrami, od piasty ku wieńcowi cieńszy
    for k in range(o):
        a0, a1 = 2 * PI * (k - .24) / o, 2 * PI * (k + .24) / o
        for zn in (-1, 1): B.siec([[C + K(a) * r + n * zn * g for r, g in zip(rr, (.34, .24, .17, .19))] for a in np.linspace(a0, a1, 5)], METAL)
        for a in (a0, a1): B.siec([[C + K(a) * r + n * zn * g for r, g in zip(rr, (.34, .24, .17, .19))] for zn in (-1, 1)], GRAFIT)
    B.toczenie(C, n, [(0, -.86), (.17, -.86), (.20, -.80), (.20, -.52), (.34, -.48), (.46, -.36), (.46, .36), (.34, .48), (.20, .52), (.20, .80), (.17, .86), (0, .86)], [ZLOTO, ZLOTO, METAL, GRAFIT, METAL, MIEDZ, METAL, GRAFIT, METAL, ZLOTO, ZLOTO], m // 3)
    # rama wewnętrzna trzyma oś koła, zewnętrzna rama trzyma wewnętrzną, a ją trzymają widełki
    for zn in (-1, 1):
        kon = C + n * zn * .80; belka(B, kon, C + u * 1.60 * 1.0 + n * zn * .52, .26, .22, METAL, v); belka(B, kon, C - u * 1.60 + n * zn * .52, .26, .22, METAL, v); walec(B, kon - n * zn * .10, kon + n * zn * .14, .27, ZLOTO, 24)
    B.toczenie(C, n, [(1.56, -.09), (1.56, .09), (1.70, .13), (1.70, -.13), (1.56, -.09)], [GRAFIT, METAL, ZLOTO, METAL], m)
    for zn in (-1, 1): belka(B, C + u * zn * 1.60 - n * .54, C + u * zn * 1.60 + n * .54, .22, .26, METAL, v)
    n2 = norm(np.array([0, 0, 1.0])); B.toczenie(C, n2, [(1.82, -.13), (1.98, -.13), (1.98, .13), (1.82, .13), (1.82, -.13)], [GRAFIT, PORC_C, GRAFIT, ZLOTO], m)
    for zn in (-1, 1): walec(B, C + v * zn * 1.60, C + v * zn * 1.92, .15, ZLOTO, 18)
    for zn, b in ((1, WIERZCH - .05), (-1, SPOD + .05)):
        cz = C + Bk * zn * 2.02; walec(B, cz - Zt * .34, cz + Zt * .34, .21, ZLOTO, 22)
        for s in (-1, 1): belka(B, cz + X * s * .18 + Bk * zn * .02, (x + s * 1.15, b, -150.0), .30, .34, METAL, Zt, .42, .62); B.pudlo((x + s * 1.15 - .42, min(b, b - zn * .14), -150.35), (x + s * 1.15 + .42, max(b, b - zn * .14), -149.65), GRAFIT)
        walec(B, cz + Bk * zn * .15, (x, b, -150.0), .11, RURA, 14)


def wiazka(B, P0, P1, r, det):
    """Siedem lin w wiązce z mosiężnymi zaciskami."""
    P0, P1 = np.asarray(P0, float), np.asarray(P1, float); T = norm(P1 - P0); U = norm(np.cross(T, Zt)); V = np.cross(T, U); d = np.linalg.norm(P1 - P0)
    if det < 2: B.rura([P0, P1], r * 2.4, METAL, 10)
    else:
        for k in range(7): q = U * 0 if k == 6 else (U * np.cos(k * PI / 3) + V * np.sin(k * PI / 3)) * r * 2.02; B.rura([P0 + q, P1 + q], r, METAL, 8)
    for t in np.arange(.5, d - .2, 1.9): walec(B, P0 + T * (t - .10), P0 + T * (t + .10), r * 3.5, ZLOTO, 14)


def naciagi(B, det):
    """Naciągi: od kołyski pośrodku arkady do podstaw obu wież, przy wieżach siłowniki."""
    sr = ZEBRO / 2
    for q in (-.95, .95): obrecz(B, sr + q, det, R=1.42, w=.70, jarzma=12, impuls=q > 0)
    for zn in (-1, 1):
        for b0, b1, z0, z1 in ((.95, -1.05, -150.25, -149.75), (-.35, -1.55, -149.95, -149.60), (-3.55, -2.75, -149.95, -149.60), (-4.95, -3.25, -150.25, -149.75)):
            A = np.array([sr + zn * (sr - 1.25), b0, z0]); D = np.array([sr + zn * 1.75, b1, z1]); T = norm(D - A); d = np.linalg.norm(D - A); P = lambda t: A + T * t
            walec(B, P(0), P(.5), .26, GRAFIT, 18); walec(B, P(.35), P(3.0), .30, METAL, 28, .06); walec(B, P(1.55), P(1.75), .345, ZLOTO, 28); walec(B, P(2.9), P(4.25), .17, ZLOTO, 20); walec(B, P(4.1), P(4.65), .28, GRAFIT, 18, .04); wiazka(B, P(4.6), P(d), .058, det)
            if det == 2:
                n = norm(np.cross(T, X * .2 + Zt)); przewod(B, [P(.6) + n * .30, P(1.0) + n * .52, P(2.2) + n * .52, P(2.7) + n * .30], .045, MIEDZ)
        for b in (WIERZCH - .3, SPOD + .3): belka(B, (sr + zn * 2.0, b, -149.9), (sr + zn * .95, -2.15 + (1.35 if b > 0 else -1.35), -149.5), .5, .4, METAL, Zt)


def reaktor(B, x, det):
    C = np.array([x, 0, -150.38]); m = 56 if det == 2 else 24; P = [(0, -4.75), (.45, -4.70), (.78, -4.40), (.84, -4.0), (.84, -3.55), (.92, -3.50), (.92, -3.30), (.84, -3.25), (.84, -1.55), (.92, -1.50), (.92, -1.30), (.84, -1.25), (.84, -.25), (.78, .15), (.45, .45), (.22, .52), (.22, 1.3)]
    B.toczenie(C, Bk, P, [GRAFIT, METAL, METAL, GRAFIT, ZLOTO, ZLOTO, ZLOTO, METAL, ZLOTO, ZLOTO, ZLOTO, GRAFIT, METAL, METAL, ZLOTO, RURA], m)
    for k in range(12):
        a = 2 * PI * (k + .5) / 12; d = np.array([np.cos(a), 0, np.sin(a)]); q = C + d * .98; r = .055 if k % 3 else .09
        przewod(B, [C + d * .55 + Bk * .35, q + Bk * .10, q + Bk * -.6, q + Bk * -2.6, q + Bk * -4.1, C + d * .60 + Bk * -4.55], r, MIEDZ if k % 3 else RURA, 10, 24)
    for b in (-2.85, -2.35, -1.95): B.toczenie(C + [0, b, -.845], -Zt, [(.12, 0), (.12, .06), (.08, .07)], ZLOTO, 16); B.toczenie(C + [0, b, -.845], -Zt, [(.08, .055), (0, .055)], CIEPLA, 16)
    for zn in (-1, 1): belka(B, C + [zn * .75, -4.2, .1], (x + zn * 1.35, SPOD + .1, -150.0), .34, .26, METAL, Zt)


def wymiennik(B, x, b, det):
    """Leżący wymiennik ciepła: pakiet żeber na wiązce rur, kolektory na końcach."""
    z = -150.25; L = 1.45
    for k in range(38 if det == 2 else 12): t = -L + 2 * L * (k + .5) / (38 if det == 2 else 12); B.toczenie((x + t, b, z), X, [(.10, -.012), (.46, -.012), (.46, .012), (.10, .012)], CHLODNICA, 20)
    for a in np.linspace(0, 2 * PI, 6, endpoint=False): B.rura([[x - L, b + .30 * np.cos(a), z + .30 * np.sin(a)], [x + L, b + .30 * np.cos(a), z + .30 * np.sin(a)]], .05, MIEDZ, 8)
    for zn in (-1, 1): B.toczenie((x + zn * L, b, z), X * zn, [(.50, 0), (.50, .08), (.42, .10), (.38, .30), (.14, .42), (.14, .55)], [ZLOTO, ZLOTO, METAL, METAL, RURA], 24)


def reaktory(B, det):
    for k in (2, 5): reaktor(B, k * FILAR, det)
    for k in (1, 6): wymiennik(B, k * FILAR, -3.35, det); wymiennik(B, k * FILAR, -.55, det)
    for k in (3, 4): wymiennik(B, k * FILAR, -.75, det); wymiennik(B, k * FILAR, -3.55, det)
    for b, z, r in ((1.12, -149.80, .20), (-4.95, -150.15, .16)):
        for s in range(14): walec(B, (s * ZEBRO / 14, b, z), ((s + 1) * ZEBRO / 14, b, z), r, RURA, 20, .045)
    for k in (2, 5):
        x = k * FILAR
        for zn in (-1, 1):
            przewod(B, [[x + zn * .1, 1.15, -150.38], [x + zn * .55, 1.12, -150.2], [x + zn * .9, 1.12, -149.9]], .17, RURA, 14)
            przewod(B, [[x + zn * .85, -3.4, -150.38], [x + zn * 1.35, -3.4, -150.3], [x + zn * 2.1, -3.4, -150.28]], .13, MIEDZ, 12); przewod(B, [[x + zn * .85, -.8, -150.38], [x + zn * 1.35, -.72, -150.3], [x + zn * 2.1, -.65, -150.28]], .13, RURA, 12)


GEN_B, GEN_X = -2.62, 3 * FILAR                        # oś generatora: obok stopy klamry, pośrodku najwyższego światła arkady, żeby pas klamry go nie zasłaniał


def generator(B, x, det, ku=-1):
    """GENERATOR TARCZY przy stopie klamry (`ku` — po której stronie stoi pas): stos pięciu tarcz na rurze wirnika. Trzy stoją i niosą cewki, dwie się obracają. Szyny biorą prąd
    z obręczy na wirniku, kondensatory go gromadzą, ramię mocy oddaje do pasa klamry, skąd przewód biegnie po łuku do głowic."""
    m = {2: 120, 1: 56, 0: 20}[det]; C = np.array([x, GEN_B, 0.0]); W = np.array([x, *OS]); K = lambda a: np.array([np.cos(a), np.sin(a), 0.0]); t = lambda prof, mat, k=m: B.toczenie(C, Zt, prof, mat, k)
    for q in (-1.15, 1.15): obrecz(B, x + q, det, R=1.50, w=.78, jarzma=12, impuls=q > 0)                      # odbiór mocy z wirnika
    t([(.95, -149.30), (1.35, -149.45), (1.35, -149.85), (1.05, -150.0), (.86, -150.0), (.86, -153.30), (1.16, -153.36), (1.10, -153.62), (.72, -153.86), (0, -153.92)], [GRAFIT, ZLOTO, METAL, GRAFIT, MIEDZ, ZLOTO, PORC, PORC, METAL])      # słup prądowy z głowicą
    kon = np.array([x + ku * (GEN_X - 9.62), GEN_B - .25, -155.15]); G = krzywa(np.array([C + [0, 0, -153.55], C + [ku * .15, 0, -154.35], C + [ku * 1.15, -.10, -155.0], kon]), 26 if det == 2 else 12); B.rura(G, .60, PORC, 32 if det == 2 else 14)
    for t0 in (.18, .42, .66, .90): i = int(t0 * (len(G) - 1)); walec(B, G[i], G[i] + norm(G[min(i + 1, len(G) - 1)] - G[i - 1]) * .16, .70, ZLOTO, 32 if det == 2 else 14)
    B.toczenie(kon, X * ku, [(.60, -.34), (.98, -.26), (1.06, -.12), (1.06, .10), (.60, .10)], [ZLOTO, METAL, ZLOTO, METAL], 40 if det == 2 else 16)      # kołnierz na boku pasa klamry
    for b in (-.86, .86): przewod(B, [C + [0, b * .9, -153.35], C + [ku * .25, b, -154.3], C + [ku * 1.2, b, -154.95], kon + [-ku * .1, b, 0]], .17, MIEDZ, 14, 22)
    if det: [t([(.86, z), (1.02, z - .03), (1.02, z - .07), (.86, z - .10)], PORC, m // 2) for z in np.arange(-150.55, -153.2, -.70)]
    for i, (z0, R, stoi) in enumerate(((-150.02, 2.90, True), (-150.72, 2.58, False), (-151.40, 2.90, True), (-152.10, 2.58, False), (-152.78, 2.90, True))):
        z1 = z0 - (.46 if stoi else .40); r = 1.12
        if stoi:
            t([(r, z0), (R - .10, z0), (R, z0 - .08), (R, z1 + .08), (R - .10, z1), (r, z1), (r, z0)], [METAL, ZLOTO, PORC, ZLOTO, METAL, GRAFIT]); t([(R - .34, z1 - .012), (R - .30, z1 - .012)], CICHA if det else ZLOTO)
            if not det: continue
            il = 24
            for k in range(il):                                                                                 # cewki na czole stojana
                d = K(2 * PI * k / il); P = C + d * 2.10 + [0, 0, z1]; s = np.cross(Zt, d); belka(B, P - d * .46, P + d * .30, .30, .20, MIEDZ if k % 4 else METAL, s); belka(B, P - d * .52 , P - d * .40, .38, .28, ZLOTO, s); belka(B, P + d * .28, P + d * .38, .38, .28, METAL, s)
                if det == 2: walec(B, P + d * .55 - Zt * .02, P + d * .55 - Zt * .06, .045, ZLOTO, 8)
            if det == 2:                                                                                        # obejście dookoła wieńca: barierka i światła mówią, jak to jest wielkie
                t([(R + .02, z0 - .20), (R + .16, z0 - .20), (R + .16, z0 - .215), (R + .02, z0 - .215)], GRAFIT)
                for k in range(180): d = K(2 * PI * k / 180); belka(B, C + d * (R + .155) + [0, 0, z0 - .20], C + d * (R + .155) + [0, 0, z0 - .13], .006, .006, ZLOTO, d)
                t([(R + .152, z0 - .132), (R + .160, z0 - .132), (R + .160, z0 - .124), (R + .152, z0 - .124), (R + .152, z0 - .132)], ZLOTO)
                for k in range(40): q = C + K(2 * PI * (k + .5) / 40) * (R + .03) + [0, 0, z0 - .30]; B.pudlo(q - .011, q + .011, DROBNA)
        else:
            t([(r, z0), (R - .06, z0), (R, z0 - .06), (R, z1 + .06), (R - .06, z1), (r, z1), (r, z0)], [GRAFIT, ZLOTO, WIRNIK, ZLOTO, GRAFIT, GRAFIT])
            for k in range(30 if det else 0): d = K(2 * PI * (k + .5) / 30); P = C + d * (R - .02) + [0, 0, (z0 + z1) / 2]; belka(B, P - d * .20, P + d * .07, .22, .30, ZLOTO if k % 5 == 0 else METAL, Zt)
        t([(R - .60, z0 + .06), (R - .56, z0 + .06)], IMPULS if i == 2 else STRUMIEN)
    if not det: return
    for a in (.62, PI - .62, PI + .62, -.62):                                                                   # wsporniki stojanów do warg i dna komory
        d = K(a); belka(B, C + d * 3.04 + [0, 0, -149.6], C + d * 3.04 + [0, 0, -153.3], .34, .30, PORC, d); belka(B, C + d * 3.04 + [0, 0, -149.7], (x + d[0] * 4.1, WIERZCH - .1 if d[1] > 0 else SPOD + .1, -148.6), .42, .36, METAL, Zt)
        # wysięgnik z reflektorem: oświetla czoło stosu, sam jest osłonięty od zewnątrz
        g = C + d * 3.04; belka(B, g + [0, 0, -153.2], g + [0, 0, -154.7], .16, .16, GRAFIT, d); belka(B, g + [0, 0, -154.62], C + d * 2.55 + [0, 0, -154.85], .54, .12, ZLOTO, np.cross(Zt, d)); q = C + d * 2.66 + [0, 0, -154.74]; B.pudlo(q - [.24, .24, .02], q + [.24, .24, .02], ROBOCZA)
        for z0 in (-150.25, -151.63, -153.01): belka(B, C + d * 2.76 + [0, 0, z0], C + d * 3.18 + [0, 0, z0], .44, .30, ZLOTO, Zt)
    for zx in (-1, 1):                                                                                          # szyny zasilania z obręczy na stojany, kondensatory, chłodzenie
        for j, b in enumerate((-1.30, -1.85, -2.40, -2.95)):
            przewod(B, [W + [zx * 1.55, b - OS[0], -.90], [x + zx * 2.6, b, -149.85], [x + zx * 3.20, b, -150.6], [x + zx * 3.20, b, -152.2], [x + zx * 2.86, b, -152.98]], .13, MIEDZ, 14, 26)
            if det == 2: [walec(B, np.array([x + zx * 3.20, b, z]) + Zt * .05, np.array([x + zx * 3.20, b, z]) - Zt * .05, .19, PORC, 14) for z in (-150.7, -151.3, -151.9)]
        for k in range(5):
            for b in (.95, -4.95): P = np.array([x + zx * (3.80 + k * .56), b, -150.15]); s = 1 if b > 0 else -1; B.toczenie(P, -Bk * s, [(.23, -.55), (.23, .62), (.17, .70), (.09, .72), (.13, .78), (.08, .82), (.12, .87), (.06, .92), (0, .95)], [METAL, ZLOTO, GRAFIT, PORC, PORC, PORC, PORC, ZLOTO], 20); przewod(B, [P - Bk * s * .93, P - Bk * s * 1.12 - X * zx * .28, P - Bk * s * .93 - X * zx * .56], .035, MIEDZ, 8)
        for b in (1.30, -5.15): B.rura([[x + zx * 3.1, b, -149.4], [x + zx * 7.0, b, -149.4]], .22, RURA, 18)


def zbuduj(typ, det=2, lustro=False):
    """`lustro` — węzeł klamry przy dalszym końcu przęsła (przęsło przed klamrą)."""
    B = Bufor(); wirnik(B, det); komora(B, det); drobnica(B, det)
    if det == 0:
        for k in range(1, 7): obrecz(B, k * FILAR, 0)
        return B
    if typ == 'A':
        for k in range(1, 7): obrecz(B, k * FILAR, det, impuls=k in (2, 3))
        suwnica(B, 3.5 * FILAR + .9, det)
        for k in (1, 3, 5): B.pudlo((k * FILAR + 1.35, .55, -149.6), (k * FILAR + 2.85, 1.35, -148.9), GRAFIT); [B.toczenie((k * FILAR + 1.7 + j * .4, .55, -149.25), -Bk, [(.14, 0), (.08, .06), (.12, .11), (.07, .16), (.10, .22), (0, .24)], PORC, 12) for j in range(3)]
    elif typ == 'B':
        for k in (1, 6): kolo(B, k * FILAR, det)
        for k in (3, 4): kolo(B, k * FILAR, det)
        for x in (2 * FILAR, 5 * FILAR): obrecz(B, x, det, impuls=x > 15)
        for k in (.35, 6.65): obrecz(B, k * FILAR, det)
    elif typ == 'C': naciagi(B, det); [obrecz(B, k * FILAR, det, impuls=k == 2) for k in (1, 2, 5, 6)]
    elif typ == 'D': reaktory(B, det); [obrecz(B, x * FILAR, det, impuls=x == 1.5) for x in (.4, 1.5, 3.0, 4.0, 5.5, 6.6)]
    elif typ == 'K': x0 = ZEBRO - GEN_X if lustro else GEN_X; generator(B, x0, det, 1 if lustro else -1); [obrecz(B, k * FILAR, det) for k in range(1, 7) if abs(k * FILAR - x0) > 3.4]
    if typ != 'K': sterownia(B)
    return B
