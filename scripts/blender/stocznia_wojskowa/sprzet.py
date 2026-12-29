# SPRZĘT DOKU Z GRY w scenie: wózki, wysięgniki, uchwyty, ramiona i złącza z `assets/terra-nova/dok21/dok21.glb`, złożone tą samą kinematyką co `src/3d/dok/ruchDoku.js`,
# tylko w skali małego okrętu. Do tego drobiazgi skali: ludzie, wózki transportowe, pojemniki z rakietami.
import numpy as np
import bpy
import warsztat                                                     # noqa: F401
import modele
import tworzywa as R
from bryly import Bufor, krzywa, norm, PI
from scena import belka, walec, superelipsa, wyciag, barierka
from tworzywa_w import *

SPRZET = dict(dluga=.86 / .55, R1=250, R2=230, koncowka=126)
_czesci, _mat = {}, []


def material():
    """Barwy zestawu doku z kodem w alfie: .44 stal, .46 tytan, .48 grafit, .50 granat, .52 szampan, .17 mosiądz, od .55 świeci."""
    if _mat: return _mat[0]
    m, g = R._nowy('sprzęt doku'); rgb, kod = g.barwa('Color'); sw = g.step(.55, kod); met = g.max(g.max(g.rowne(kod, .44, .009), g.rowne(kod, .46, .009)), g.max(g.rowne(kod, .17, .02), g.rowne(kod, .52, .009))); gr = g.max(g.rowne(kod, .48, .009), g.rowne(kod, .50, .009)); moc = g.mix(.5, 1.7, g.step(.77, kod))
    _mat.append(R._bsdf(m, g, g.mix(rgb * 1.05, (0, 0, 0), sw), g.mix(g.mix(.40, .30, met), .42, gr), g.mix(met * .8, .45, gr), .45, rgb * moc * sw * g.mix(1.0, .13, g.step(.97, kod)), 1.0, lakier=.15)); return m


def czesc(n):
    if not _czesci:
        q, P, N, C, I, _ = modele.surowe('dok21')
        for nazwa, a, k in q['obiekty']: t = I[a:a + k]; uz, od = np.unique(t, return_inverse=True); _czesci[nazwa] = modele.siatka('dok21 ' + nazwa, P[uz], N[uz], C[uz], od.reshape(-1, 3), np.zeros(k, int), [material()])
    return _czesci[n]


def kosc(sc, n, p, X, Y, Z, sx, sy=None, sz=None):
    M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = np.asarray(X) * sx * .001, np.asarray(Y) * (sy or sx) * .001, np.asarray(Z) * (sz or sx) * .001, p; sc.siatka(czesc(n), M)


def osie(ku):
    """X ku okrętowi, Y wzdłuż ściany, Z w górę (układ prawoskrętny)."""
    X = norm(np.asarray(ku, float)); Z = np.array([0, 0, 1.0]); return X, np.cross(Z, X), Z


def wysiegnik(sc, p, ku, dl, K):
    """Wózek na szynie w `p` i cztery człony o wysuwie `dl` [m] na człon. Zwraca koniec."""
    X, Y, Z = osie(ku); kosc(sc, 'wozek', p, X, Y, Z, K); x = 120 * K
    for i in range(4): kosc(sc, f'tuba{i}', np.asarray(p) + X * (x - 300 * K * SPRZET['dluga'] + dl) * .001, X, Y, Z, K * SPRZET['dluga'], K, K); x += dl
    return np.asarray(p) + X * x * .001


def uchwyt(sc, p, ku, burta, lo, hi, K, Kh):
    """Uchwyt trzyma brzeg burty: p miejsce na szynie, burta odległość brzegu od osi szyny [km], lo i hi wysokość brzegu."""
    X, Y, Z = osie(ku); d = burta * 1000 - 143 * Kh; dl = max(8.0, (d - 120 * K) / 4); q = wysiegnik(sc, p, ku, dl, K); os = np.clip((lo + hi) / 2 - p[2], -100 * Kh * .001, 100 * Kh * .001); g = q + Z * os; kosc(sc, 'glowica', g, X, Y, Z, Kh); s = g + X * 100 * Kh * .001
    for h, zn in ((min(hi - g[2] + .014 * Kh, .146 * Kh), 1), (max(lo - g[2] - .014 * Kh, -.146 * Kh), -1)): kosc(sc, 'lapa', s + Z * h, X, Y * zn, Z * zn, Kh)


def ramie(sc, p, ku, cel, N, K, Ka, dl=12.0, koniec='palnik'):
    """Ramię o trzech przegubach: czubek w `cel`, N od powierzchni. Zwraca (początek końcówki, oś wylotu)."""
    X, Y, Z = osie(ku); b = wysiegnik(sc, p, ku, dl, K); kosc(sc, 'bark', b, X, Y, Z, Ka); k = Ka * .001; s = b + X * 62 * k + Z * 62 * k; L1, L2, kl = SPRZET['R1'] * k, SPRZET['R2'] * k, SPRZET['koncowka'] * k; N = norm(np.asarray(N, float)); w = np.asarray(cel, float) + N * kl - s; h = np.hypot(w[0], w[1]); D0 = np.hypot(h, w[2]); D = np.clip(D0, abs(L1 - L2) + 12 * k, L1 + L2 - 3 * k); e = np.arctan2(w[2], h); al = np.arccos(np.clip((L1 ** 2 + D ** 2 - L2 ** 2) / (2 * L1 * D), -1, 1)); c1 = min(e + al, 1.62); kx, kz = D * np.cos(e) - L1 * np.cos(c1), D * np.sin(e) - L1 * np.sin(c1); c2 = np.arctan2(kz, kx); f = np.arctan2(w[1], w[0]); H = np.array([np.cos(f), np.sin(f), 0])
    B1, C1 = H * np.cos(c1) + Z * np.sin(c1), -H * np.sin(c1) + Z * np.cos(c1); kosc(sc, 'ramie1', s, B1, np.cross(C1, B1), C1, Ka); q = s + B1 * L1; B2, C2 = H * np.cos(c2) + Z * np.sin(c2), -H * np.sin(c2) + Z * np.cos(c2); kosc(sc, 'ramie2', q, B2, np.cross(C2, B2), C2, Ka); q = q + B2 * L2; B3 = -N; w3 = np.cross(C2, B3); w3 = np.cross(Z, B3) if np.linalg.norm(w3) < .1 else w3; w3 = norm(w3); C3 = np.cross(B3, w3); kosc(sc, 'nadgarstek', q, B3, w3, C3, Ka); q = q + B3 * 51 * k; kosc(sc, koniec, q, B3, w3, C3, Ka); return q, B3, C3


def waz(B, P, r, mat=GUMA, obejmy=0, m=12, n=40):
    """Przewód karbowany: krzywa przez punkty P; co kawałek mosiężna obejma."""
    C = krzywa(np.asarray(P, float), n); B.rura(C, r, mat, m)
    for t in np.linspace(.08, .92, obejmy) if obejmy else (): i = int(t * (n - 2)); walec(B, C[i], C[i] + norm(C[i + 1] - C[i]) * r * 1.3, r * 1.28, ZLOTO_S, m)


# ── Drobiazgi skali ──
def ludzik(kolor):
    """Człowiek w skafandrze, 1,85 m (osie: x przód, z góra)."""
    B = Bufor(); k = .001
    for y in (-.12, .12): B.toczenie((0, y * k, 0), (0, 0, 1), np.array([(0, 0), (.10, 0), (.085, .10), (.095, .50), (.11, .88), (0, .92)]) * k, [GUMA, GUMA, kolor, kolor, kolor], 8)
    B.toczenie((0, 0, .85 * k), (0, 0, 1), np.array([(0, 0), (.19, .02), (.18, .22), (.24, .55), (.15, .66), (0, .68)]) * k, kolor, 10)
    for y in (-1, 1): B.rura(np.array([[0, y * .25, 1.42], [.03, y * .33, 1.15], [.16, y * .28, .92]]) * k, .065 * k, kolor, 6)
    B.toczenie((0, 0, 1.52 * k), (0, 0, 1), np.array([(0, 0), (.12, .02), (.155, .15), (.12, .29), (0, .33)]) * k, PANC_M, 10); B.pudlo(np.array((.09, -.09, 1.61)) * k, np.array((.16, .09, 1.74)) * k, SZKLO); B.pudlo(np.array((-.30, -.17, .98)) * k, np.array((-.14, .17, 1.46)) * k, GRAFIT_M); return B


def wozek_transportowy(typ=0):
    """Ciągnik z platformą, 9 m; na platformie pojemniki z rakietami, skrzynie albo cysterna."""
    B = Bufor(); k = .001; q = lambda a, b, m: B.pudlo(np.array(a) * k, np.array(b) * k, m)
    q((-4.6, -1.25, .45), (4.4, 1.25, .85), GRAFIT_M); q((2.5, -1.2, .85), (4.5, 1.2, 1.55), ZOLTY); q((2.6, -1.1, 1.55), (3.9, 1.1, 2.45), SZKLO); q((2.5, -1.2, 2.45), (4.0, 1.2, 2.58), PANC_M); q((4.42, -1.0, 1.0), (4.52, 1.0, 1.18), ROBOCZA); q((-4.68, -1.0, .95), (-4.58, 1.0, 1.08), CZERWONA)
    for x in (-3.4, -2.2, 3.4):
        for y in (-1.15, 1.15): walec(B, np.array((x, y - .18, .45)) * k, np.array((x, y + .18, .45)) * k, .45 * k, GUMA, 14)
    if typ == 0:
        for y in (-.72, 0, .72):
            for z in (1.18, 1.86) if y else (1.18,): walec(B, np.array((-4.4, y, z)) * k, np.array((2.1, y, z)) * k, .31 * k, PANC_M, 14, .03 * k, .25 * k, GRANAT_M)
    elif typ == 1:
        for x, h, m in ((-3.4, 1.5, GRANAT_M), (-1.3, 1.1, PANC_M), (.8, 1.7, GRANAT_M)): q((x - .9, -1.0, .87), (x + .9, 1.0, .87 + h), m); q((x - .92, -1.02, .87 + h * .45), (x + .92, 1.02, .87 + h * .55), ZLOTO_S)
    else: walec(B, np.array((-4.4, 0, 1.75)) * k, np.array((2.1, 0, 1.75)) * k, .88 * k, PANC_M, 24, .04 * k, .3 * k, GRANAT_M); walec(B, np.array((-1.2, 0, 2.6)) * k, np.array((-1.2, 0, 2.9)) * k, .25 * k, ZLOTO_S, 12)
    return B


def ludzie(sc, miejsca):
    for i, (x, b, z, kurs) in enumerate(miejsca): M = np.eye(4); c, s = np.cos(kurs), np.sin(kurs); M[:3, :3] = [[c, -s, 0], [s, c, 0], [0, 0, 1]]; M[:3, 3] = (x, b, z); kol = (ZOLTY, GRANAT_M, PANC_M)[i % 3]; sc.postaw(f'ludzik {i % 3}', lambda: ludzik(kol), M)


def pojazdy(sc, miejsca):
    for i, (x, b, z, kurs, typ) in enumerate(miejsca): M = np.eye(4); c, s = np.cos(kurs), np.sin(kurs); M[:3, :3] = [[c, -s, 0], [s, c, 0], [0, 0, 1]]; M[:3, 3] = (x, b, z); sc.postaw(f'wózek {typ}', lambda: wozek_transportowy(typ), M)
