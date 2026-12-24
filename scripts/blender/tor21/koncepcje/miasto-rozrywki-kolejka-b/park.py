# PARK „RAFA”: wyspy przed plażą kanałową, brama, aleja, cztery kolejki innych rodzajów i duże atrakcje. Czysty numpy, bez grafiki.
#   python park.py            raport: wymiary, prędkości, przeciążenia
# Każda atrakcja to jedna rzecz z morza: żebra, płaszczka, ryba-miecz, koncha, liliowiec, ukwiał, łódka-łupina. Osie x, g, h jak w uklad.py.
import math
import sys
from functools import lru_cache
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parent / 'miasto-rozrywki')]
import uklad as U                                                            # noqa: E402
from tor import Tor, gladko, G                                               # noqa: E402

H_PLACU = 22.0
X_BRAMY = 18485.0                                    # między hotelami „Wydma” przy bulwarze
SRODEK = (X_BRAMY, 1400.0)                           # plac z wieżą „Liliowiec”
# Wyspy: płaty rafy (x, g, półoś wzdłuż, półoś w głąb, obrót °). Między płatami kanały 50–80 m z mostkami.
PLATY = dict(plac=(X_BRAMY, 1400., 300., 285., 0.), zachod=(17420., 1440., 470., 330., 12.), bystrze=(17990., 1040., 235., 200., 0.), ukwial=(19010., 1030., 235., 195., 0.), wschod=(19760., 1500., 470., 330., 10.), kolyska=(18075., 1650., 175., 150., 0.))
GRZBIET = [(16960., 1770.), (17500., 1960.), (18200., 2080.), (18900., 2160.), (19600., 2190.), (20120., 2120.)]      # tylna rafa: tu stoi „Fiszbin”
MOSTKI = [((X_BRAMY, 300.), (X_BRAMY, 1125.), 34.), ((18215., 1330.), (17870., 1390.), 20.), ((18330., 1170.), (18150., 1105.), 18.), ((18640., 1170.), (18830., 1100.), 18.), ((18760., 1490.), (19330., 1500.), 20.), ((X_BRAMY, 1660.), (X_BRAMY, 1990.), 22.), ((18300., 1530.), (18210., 1590.), 16.), ((17560., 1740.), (17590., 1880.), 18.), ((19700., 1810.), (19690., 2080.), 18.)]


def lad(x, g):
    """Metry od brzegu wysp parku: dodatnie na lądzie."""
    x, g = np.asarray(x, float), np.asarray(g, float); w = np.full(np.shape(x), -1e4)
    for a, b, p, q, k in PLATY.values(): f = np.arctan2(g - b, x - a); r = 1 + .05 * np.sin(3 * f + a) + .035 * np.sin(5 * f + b); w = np.maximum(w, U.elipsa(x, g, (a, b), p, q, math.radians(k)) * r)
    fal = 16 * np.sin(x / 95) + 9 * np.sin(x / 41 + 1); return np.maximum(w, U.kapsula(x, g, GRZBIET, [80, 118, 128, 128, 122, 84]) + np.where(np.abs(g - 2000) < 500, fal, 0))


class Proba:
    """Zmierzony przejazd kolejki: skrót do raportu i rysowania."""


def ramka_toru(T, s):
    a = np.asarray(s, float) / T.krok; i = np.floor(a).astype(int); f = (a - i)[..., None]; n = len(T.P); W = []
    for q in (T.P, T.T, T.R, T.U): v = q[i % n] * (1 - f) + q[(i + 1) % n] * f; W.append(v if q is T.P else v / np.linalg.norm(v, axis=-1, keepdims=True))
    return tuple(W)


@lru_cache(None)
def fiszbin():
    """„Fiszbin”: wysoka kolejka na gęstej kratownicy z jasnych żeber, jak grzbiet wieloryba. Tam i z powrotem wzdłuż tylnej rafy, same wzniesienia i chwile nieważkości."""
    os_ = np.array(GRZBIET); d = np.concatenate([[0], np.linalg.norm(np.diff(os_, axis=0), axis=1).cumsum()]); L = d[-1]
    def p(u, bok, h, sg=16, zn=None): q = np.clip(u, 60, L - 60); x, g = np.interp(q, d, os_[:, 0]), np.interp(q, d, os_[:, 1]); a, b = np.interp(q + 40, d, os_[:, 0]) - np.interp(q - 40, d, os_[:, 0]), np.interp(q + 40, d, os_[:, 1]) - np.interp(q - 40, d, os_[:, 1]); n = math.hypot(a, b); return (x - b / n * bok, g + a / n * bok, h, sg, zn)
    W = [p(330, 62, 50, 5, 'st0'), p(470, 60, 50, 5, 'st1'), p(620, 52, 62, 8, 'wc'), p(940, 34, 215, 15), p(1180, 32, 318, 15, 'szczyt'), p(1290, 32, 322, 15), p(1480, 32, 170, 20), p(1620, 32, 54, 10, 'dol1'), p(1850, 32, 236, 20), p(2080, 32, 56, 12), p(2290, 34, 190, 20), p(2480, 40, 58, 12), p(2640, 48, 128, 20), p(2790, 62, 190, 15), p(2910, 68, 214, 12), p(3010, 48, 220, 10), p(3052, 0, 220, 10), p(3010, -48, 216, 10), p(2910, -68, 196, 12)]
    W += [p(2770, -58, 118, 16), p(2620, -42, 58, 12), p(2410, -34, 172, 20), p(2200, -34, 57, 12), p(2000, -34, 152, 20), p(1805, -34, 57, 12), p(1625, -34, 130, 18), p(1445, -34, 57, 12), p(1285, -34, 106, 16), p(1120, -36, 56, 12), p(960, -42, 84, 14), p(800, -50, 56, 12), p(680, -56, 58, 12, 'ham'), p(420, -64, 56, 14), p(240, -66, 56, 10), p(150, -46, 54, 8), p(112, 0, 52, 8), p(150, 46, 50, 8), p(230, 62, 50, 6)]
    return Tor(W, [('ham', 'st0', 12, 6), ('st0', 'st1', 10, 3), ('wc', 'szczyt', 24, 6)], 130., opor=1.6e-5, tarcie=.10, zryw=7.0, dt=.3, n_iter=30, v_pocz=12, ds=3.0, v_geo=30., wygladz=7.0)


@lru_cache(None)
def plaszczka():
    """„Płaszczka”: kolejka podwieszana. Wagony wiszą pod szyną jak stado płaszczek, tor przeplata się między hakami podpór i schodzi tuż nad wodę zatoki."""
    x0, g0 = 17420., 1440.; W = []
    def p(a, b, h, sg=14, zn=None): W.append((x0 + a, g0 + b, h, sg, zn))
    p(-30, 215, 62, 5, 'st0'); p(110, 200, 62, 5, 'st1'); p(230, 150, 74, 8, 'wc'); p(345, 10, 150, 14); p(330, -150, 226, 14); p(190, -240, 274, 14, 'szczyt'); p(20, -250, 282, 14); p(-140, -210, 226, 16); p(-300, -110, 96, 14); p(-390, 60, 52, 10, 'dol'); p(-340, 230, 118, 14); p(-180, 280, 168, 14); p(-30, 190, 120, 14); p(40, 40, 60, 12); p(150, -90, 74, 14); p(300, -110, 132, 14); p(390, 20, 120, 14); p(330, 170, 66, 14); p(160, 90, 58, 12); p(20, -70, 98, 14); p(-130, -120, 112, 14); p(-255, -40, 80, 14, 'ham'); p(-300, 70, 66, 12); p(-262, 168, 60, 10); p(-160, 212, 60, 8)
    return Tor(W, [('ham', 'st0', 11, 9), ('st0', 'st1', 9, 3), ('wc', 'szczyt', 22, 5)], 90., opor=2.0e-5, tarcie=.10, zryw=8.0, dt=.25, n_iter=30, v_pocz=12, ds=2.5, v_geo=26., wygladz=6.0)


def marlin(n=900):
    """„Marlin”: katapulta. Dwa rogi nierównej wysokości i prosta między nimi; skład wystrzelony w 3 s wahadłowo wbiega na ogon (430 m), potem na miecz (720 m).
    → droga s, punkty osi, kierunek, góra (do środka łuku), i ruch: (chwile, droga, prędkość)."""
    x0, g0 = 19760., 1500.; kurs = math.radians(-24.); R = 400.0; pr = 520.0; ha, hb = 740.0, 470.0; h0 = 52.0; seg = [ha - h0 - R, math.pi / 2 * R, pr, math.pi / 2 * R, hb - h0 - R]; s = np.linspace(0, sum(seg), n); a = np.zeros(n); h = np.zeros(n); fi = np.zeros(n); e = np.cumsum([0] + seg)
    for i, q in enumerate(s):
        if q < e[1]: a[i], h[i], fi[i] = -pr / 2 - R, ha - q, -math.pi / 2
        elif q < e[2]: f = (q - e[1]) / R; a[i], h[i], fi[i] = -pr / 2 - R * math.cos(f), h0 + R - R * math.sin(f), -(math.pi / 2 - f)
        elif q < e[3]: a[i], h[i], fi[i] = -pr / 2 + (q - e[2]), h0, 0
        elif q < e[4]: f = (q - e[3]) / R; a[i], h[i], fi[i] = pr / 2 + R * math.sin(f), h0 + R - R * math.cos(f), f
        else: a[i], h[i], fi[i] = pr / 2 + R, h0 + R + (q - e[4]), math.pi / 2
    # rogi lekko odchylone na boki, żeby sylwetka była rogiem, nie literą U
    bok = 60 * gladko(e[4], e[5], s) - 90 * gladko(e[1], 0, s); a = a - 46 * gladko(e[1], 0, s) ** 1.0 + 34 * gladko(e[4], e[5], s); c, q = math.cos(kurs), math.sin(kurs); P = np.stack([x0 + a * c - bok * q, g0 + a * q + bok * c, h], 1); T = np.gradient(P, s, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); U_ = np.stack([-np.sin(fi) * c, -np.sin(fi) * q, np.cos(fi)], 1); U_ -= (U_ * T).sum(1, keepdims=True) * T; U_ /= np.linalg.norm(U_, axis=1, keepdims=True)
    # ruch wahadłowy: silnik na prostej dodaje w każdym przejeździe, na końcu hamuje
    t, q, v = 0.0, (e[2] + e[3]) / 2, 0.1; dt = .05; W = []; kier = 1; cele = [62., 92., 84., 113.]; nr = 0
    while t < 220 and nr < 9:
        i = min(n - 1, max(0, int(q / s[-1] * (n - 1)))); ac = -G * T[i, 2] - .00002 * v * abs(v)
        if e[2] < q < e[3]: k = cele[nr] if nr < 4 else 0.0; ac += np.sign(v) * (22.0 if abs(v) < k else -8.0 if abs(v) > k + 1.5 else 0.0) if k else -np.sign(v) * 9.5
        v1 = v + ac * dt
        if v1 * v < 0: nr += 1
        if nr >= 4 and abs(v1) < .6 and e[2] < q < e[3]: W.append((t, q, 0.0)); break
        v = v1; q = min(max(q + v * dt, 60), s[-1] - 60); W.append((t, q, v)); t += dt
    W = np.array(W); return dict(s=s, P=P, T=T, U=U_, R=np.cross(T, U_), t=W[:, 0], droga=W[:, 1], v=W[:, 2], promien=R, h=(ha, hb), prosta=(e[2], e[3]))


def bystrze(n=700):
    """„Bystrze”: kolejka wodna wokół konchy. Rynna wody schodzi trzema zwojami po tarasach muszli, ostatni odcinek spada do zatoki. → s, punkty, kierunek, prędkość łodzi, promień konchy na wysokości."""
    a, b = PLATY['bystrze'][:2]; f = np.linspace(0, 2 * math.pi * 3.05, 520); u = f / f[-1]; r = 66 + 92 * u ** .9; h = 212 - 128 * u; f0 = math.radians(206) - f[-1]; P = np.stack([a + r * np.cos(f + f0), b + r * np.sin(f + f0), h], 1); T = P[-1] - P[-2]; T = T / np.linalg.norm(T); m = np.linspace(0, 1, 140)[1:]; Q = P[-1] + np.outer(m * 330, T * (1, 1, 0) / np.linalg.norm(T[:2])); Q[:, 2] = 84 - 66 * gladko(.10, .62, m) - 3; P = np.concatenate([P, Q]); d = np.concatenate([[0], np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]); s = np.linspace(0, d[-1], n); P = np.stack([np.interp(s, d, P[:, i]) for i in range(3)], 1); T = np.gradient(P, s, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); v = np.zeros(n); e = 6.0 ** 2
    for i in range(n): v[i] = math.sqrt(max(e, 9)); e = max(e - 2 * G * ((P[i, 2] - P[i - 1, 2]) if i else 0) - 2 * (s[1] - s[0]) * (.0011 * e + .35), 9.0) if P[i, 2] > 17 else max(e - 2 * (s[1] - s[0]) * 6.0, 4.0)
    return dict(s=s, P=P, T=T, v=v)


# Pozostałe atrakcje: miejsce, wymiary i ruch jako funkcja czasu
LILIOWIEC = dict(x=SRODEK[0], g=SRODEK[1], h=900.0, korona=120.0, pierscien=48.0, start=812.0, hamulec=250.0, miejsc=140)
UKWIAL = dict(x=19010.0, g=1030.0, h=250.0, promien=62.0, lancuch=150.0, miejsc=72, omega=.27)
KOLYSKA = dict(x=18075.0, g=1650.0, os=300.0, promien=232.0, wychyl=78.0, dl=230.0, miejsc=360, kurs=-32.0)
PERLY = [(18690., 1590., 50.), (19900., 1700., 52.), (17770., 1240., 46.)]                     # talerze z wirującymi muszlami


def liliowiec_h(t):
    """Wysokość pierścienia wieży: 40 s w górę, 6 s ciszy, swobodny spadek, hamowanie 3 g, postój. Okres 75 s."""
    L = LILIOWIEC; t = np.asarray(t, float) % 75; hs, hb, h0 = L['start'], L['hamulec'], 44.0; ts = math.sqrt(2 * (hs - hb) / G); v = G * ts; a = v * v / (2 * (hb - h0)); th = v / a; q = t - 46; return np.where(t < 40, h0 + (hs - h0) * gladko(0, 40, t), np.where(q < 0, hs, np.where(q < ts, hs - .5 * G * q ** 2, np.where(q < ts + th, h0 + .5 * a * np.maximum(ts + th - q, 0) ** 2, h0))))


def ukwial_kat():
    """Kąt odchylenia łańcuchów w pełnym biegu [rad] z równowagi: tg a = w² r / g."""
    a = .5
    for _ in range(60): a = math.atan(UKWIAL['omega'] ** 2 * (UKWIAL['promien'] + UKWIAL['lancuch'] * math.sin(a)) / G)
    return a


def kolyska_kat(t):
    """Wychylenie kołyski: wahadło matematyczne o promieniu 232 m (okres ok. 34 s przy pełnym wychyleniu)."""
    A = math.radians(KOLYSKA['wychyl']); T = 2 * math.pi * math.sqrt(KOLYSKA['promien'] / G) * (1 + A * A / 16 + 11 * A ** 4 / 3072); return A * np.sin(2 * math.pi * np.asarray(t, float) / T), T


def raport():
    for n, T in (('Fiszbin', fiszbin()), ('Płaszczka', plaszczka())): print('■', n, end=': '); T.raport()
    M = marlin(); v = np.abs(M['v']).max(); print(f'■ Marlin: tor {M["s"][-1]:.0f} m, wysokości {M["h"]}, prędkość {v:.0f} m/s, na łuku R {M["promien"]:.0f} m: {v * v / M["promien"] / G + 1:.1f} g, cykl {M["t"][-1]:.0f} s, najwyżej na {M["P"][np.clip((M["droga"] / M["s"][-1] * (len(M["s"]) - 1)).astype(int), 0, len(M["s"]) - 1), 2].max():.0f} m')
    B = bystrze(); print(f'■ Bystrze: rynna {B["s"][-1]:.0f} m, z {B["P"][0, 2]:.0f} m, najszybciej {B["v"].max():.0f} m/s, zjazd {np.trapezoid(1 / np.maximum(B["v"], 2), B["s"]):.0f} s')
    L = LILIOWIEC; ts = math.sqrt(2 * (L['start'] - L['hamulec']) / G); v = G * ts; print(f'■ Liliowiec: {L["h"]:.0f} m, swobodny spadek {L["start"] - L["hamulec"]:.0f} m w {ts:.1f} s, {v:.0f} m/s, hamowanie {v * v / 2 / (L["hamulec"] - 44) / G + 1:.1f} g'); a = ukwial_kat(); r = UKWIAL['promien'] + UKWIAL['lancuch'] * math.sin(a); print(f'■ Ukwiał: średnica w biegu {2 * r:.0f} m, wychylenie {math.degrees(a):.0f}°, {UKWIAL["omega"] * r:.0f} m/s, {1 / math.cos(a):.1f} g'); print(f'■ Kołyska: okres {kolyska_kat(0)[1]:.0f} s, u dołu {math.sqrt(2 * G * KOLYSKA["promien"] * (1 - math.cos(math.radians(KOLYSKA["wychyl"])))):.0f} m/s, {1 + 2 * (1 - math.cos(math.radians(KOLYSKA["wychyl"]))):.1f} g')


if __name__ == '__main__': sys.stdout.reconfigure(encoding='utf-8'); raport()
