# MIASTO ROZRYWKI · park „WIELKA RAFA”: pierścień czterech wysp, w środku pętla wielkiej kolejki. Czysty numpy, bez grafiki.
#   python park.py            raport: wymiary, prędkości, przeciążenia, odstępy
# Każda atrakcja to jedna rzecz z morza, każda kolejka ma inną budowę, sylwetkę i barwę:
#   „Sztorm”  wysoka, na kratownicy jak z jasnego drewna      „Latająca Ryba”  podwieszana, przelatuje przez środek wielkiej pętli
#   „Harpun”  katapulta z pionową iglicą                      „Bystrze”        wodna, rynna schodzi zwojami po muszli i spada do laguny
# Wyspy, brzeg i most wejściowy: uklad.py (blok „Park”). Osie x, g, h jak w uklad.py.
import math
import sys
from functools import lru_cache
from pathlib import Path
import numpy as np
sys.dont_write_bytecode = True
if str(Path(__file__).resolve().parent) not in sys.path: sys.path.insert(0, str(Path(__file__).resolve().parent))
import uklad as U                                                            # noqa: E402
from tor_kolejki import Tor, gladko, G                                       # noqa: E402

S, R0, H_PLACU = U.PARK['s'], U.PARK['r'], U.PARK['h']
X_BRAMY, G_BRAMY = float(S[0]), 560.0
B_ = U.biegun_parku


def ramka_toru(T, s):
    a = np.asarray(s, float) / T.krok; i = np.floor(a).astype(int); f = (a - i)[..., None]; n = len(T.P); W = []
    for q in (T.P, T.T, T.R, T.U): v = q[i % n] * (1 - f) + q[(i + 1) % n] * f; W.append(v if q is T.P else v / np.linalg.norm(v, axis=-1, keepdims=True))
    return tuple(W)


R_SZTORMU, KAT_SZTORMU = 1005.0, (-30.0, 88.0)       # łuk na palach za wyspami od strony morza: z kanału widać go bokiem, w całej długości
@lru_cache(None)
def sztorm():
    """„Sztorm”: wysoka kolejka na gęstej kratownicy z jasnych żeber. Tam i z powrotem po łuku za parkiem, same wzniesienia i chwile nieważkości."""
    k0, k1 = KAT_SZTORMU; L = math.radians(k1 - k0) * R_SZTORMU
    def p(u, bok, h, sg=16, zn=None): x, g = B_(R_SZTORMU + bok, k0 + math.degrees(u / R_SZTORMU)); return (float(x), float(g), h, sg, zn)
    W = [p(300, 60, 50, 5, 'st0'), p(430, 58, 50, 5, 'st1'), p(570, 50, 62, 8, 'wc'), p(860, 34, 215, 15), p(1090, 32, 322, 15, 'szczyt'), p(1190, 32, 326, 15), p(1370, 32, 172, 20), p(1500, 34, 54, 10, 'dol1'), p(1650, 46, 140, 20), p(1780, 70, 214, 15), p(1880, 86, 240, 12), p(1975, 70, 248, 10), p(2030, 0, 248, 10), p(1975, -70, 244, 10), p(1880, -86, 222, 12)]
    W += [p(1770, -72, 140, 16), p(1640, -40, 58, 12), p(1440, -34, 172, 20), p(1240, -34, 57, 12), p(1050, -34, 146, 20), p(865, -36, 57, 12), p(720, -44, 96, 16), p(590, -52, 58, 12, 'ham'), p(390, -62, 56, 14), p(210, -64, 56, 10), p(110, -46, 54, 8), p(70, 0, 52, 8), p(110, 46, 50, 8), p(195, 60, 50, 6)]
    return Tor(W, [('ham', 'st0', 12, 6), ('st0', 'wc', 10, 3), ('wc', 'szczyt', 24, 6)], 130., opor=1.6e-5, tarcie=.10, zryw=7.0, dt=.3, n_iter=30, v_pocz=12, ds=3.0, v_geo=30., wygladz=7.0)


@lru_cache(None)
def ryba():
    """„Latająca Ryba”: wagony wiszą pod szyną. Przystań na wyspie zachodniej, wjazd nad lagunę, spadek przez środek wielkiej pętli i ślizg nad wodą wokół leja."""
    W = []
    def p(a, b, h, sg=14, zn=None): W.append((float(S[0]) + a, float(S[1]) + b, h, sg, zn))
    p(-622, 120, 60, 5, 'st0'); p(-630, -20, 60, 5, 'st1'); p(-606, -160, 74, 8, 'wc'); p(-560, -290, 150, 14); p(-468, -352, 232, 12, 'szczyt'); p(-345, -272, 270, 14, 'gora'); p(-200, -150, 262, 14); p(11, -17, 236, 7, 'przez petle'); p(222, 115, 214, 12); p(392, 236, 172, 14); p(452, 372, 150, 14); p(372, 452, 118, 14); p(226, 462, 80, 12, 'dol'); p(60, 408, 68, 12); p(-110, 366, 86, 14); p(-290, 336, 122, 14); p(-450, 330, 100, 12, 'ham'); p(-556, 270, 74, 12)
    return Tor(W, [('ham', 'st0', 11, 9), ('st0', 'wc', 9, 3), ('wc', 'gora', 24, 6)], 90., opor=2.0e-5, tarcie=.10, zryw=8.0, dt=.25, n_iter=30, v_pocz=12, ds=2.5, v_geo=26., wygladz=6.0)


IGLICA, ROZPED, R_LUKU = 660.0, 400.0, 340.0
@lru_cache(None)
def harpun(n=700):
    """„Harpun”: silnik na prostej wyspy zachodniej, łuk i pionowa iglica nad wodą. Skład zawisa u góry i spada tyłem. → dict jak tor oraz ruch (t, droga, v)."""
    a, b = np.array(B_(R0 + 132, 203.0)), np.array(B_(R0 + 132, 163.0)); d = (b - a) / np.linalg.norm(b - a); L = float(np.linalg.norm(b - a)); h0 = 38.0; seg = np.cumsum([0, L, math.pi / 2 * R_LUKU, IGLICA - h0 - R_LUKU]); s = np.linspace(0, seg[-1], n); f = np.clip((s - seg[1]) / R_LUKU, 0, math.pi / 2); wz = np.minimum(s, seg[1]) + R_LUKU * np.sin(f); h = h0 + R_LUKU * (1 - np.cos(f)) + np.maximum(s - seg[2], 0); P = np.column_stack([a[0] + d[0] * wz, a[1] + d[1] * wz, h]); T = np.column_stack([d[0] * np.cos(f), d[1] * np.cos(f), np.sin(f)]); U_ = np.column_stack([-d[0] * np.sin(f), -d[1] * np.sin(f), np.cos(f)])
    t, q, v = 0.0, 60.0, .1; W = [(0.0, q, 0.0)]; faza = 0
    while t < 120 and faza < 3:                                                        # strzał, swobodny lot w górę i z powrotem, hamowanie magnetyczne na prostej
        i = min(n - 1, int(q / seg[-1] * (n - 1))); ac = -G * T[i, 2] - .00004 * v * abs(v)
        if q < seg[1]: ac += (19.0 if v < 113 else 0.0) if faza == 0 else (-np.sign(v) * 21.0 if v < -1.2 else 0.0)
        v1 = v + ac * .05
        if faza == 0 and v1 < 0: faza = 1
        if faza == 1 and q < seg[1] and v1 > -1.5: faza = 3
        v = v1; q = float(np.clip(q + v * .05, 60, seg[-1] - 30)); t += .05; W.append((t, q, v))
    W = np.array(W); return dict(s=s, P=P, T=T, U=U_, R=np.cross(T, U_), t=W[:, 0], droga=W[:, 1], v=W[:, 2], prosta=(0.0, float(seg[1])), kier=np.array([d[0], d[1], 0.]))


MUSZLA_B = B_(R0 - 4, 97.0)                          # „Bystrze”: środek muszli na wyspie południowej
@lru_cache(None)
def bystrze(n=800):
    """„Bystrze”: rynna z wodą schodzi trzema zwojami po tarasach muszli, a na końcu spada z 92 m do laguny parku, w stronę leja. → s, P, T, v."""
    a, b = MUSZLA_B; f = np.linspace(0, 2 * math.pi * 3.05, 520); u = f / f[-1]; r = 66 + 96 * u ** .9; h = 222 - 130 * u; f0 = math.radians(160) - f[-1]; P = np.stack([a + r * np.cos(f + f0), b + r * np.sin(f + f0), h], 1); T = P[-1] - P[-2]; T = T / np.linalg.norm(T); m = np.linspace(0, 1, 160)[1:]; dl = 300.0; Q = P[-1] + np.outer(m * dl, T * (1, 1, 0) / np.linalg.norm(T[:2])); Q[:, 2] = P[-1, 2] - (P[-1, 2] - 16) * gladko(.12, .60, m); P = np.concatenate([P, Q])
    d = np.concatenate([[0], np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]); s = np.linspace(0, d[-1], n); P = np.stack([np.interp(s, d, P[:, i]) for i in range(3)], 1); T = np.gradient(P, s, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); v = np.zeros(n); e = 6.0 ** 2
    for i in range(n): v[i] = math.sqrt(max(e, 9)); e = max(e - 2 * G * ((P[i, 2] - P[i - 1, 2]) if i else 0) - 2 * (s[1] - s[0]) * (.0011 * e + .35), 9.0) if P[i, 2] > 17 else max(e - 2 * (s[1] - s[0]) * 6.0, 4.0)
    return dict(s=s, P=P, T=T, v=v, zjazd=dl)


# ── Pozostałe atrakcje: miejsce, wymiary i ruch jako funkcja czasu ──
_l, _u, _k = B_(R0 - 8, 7.0), B_(R0 + 2, -113.0), B_(R0 - 8, 184.0)
LILIOWIEC = dict(x=float(_l[0]), g=float(_l[1]), h=900.0, korona=120.0, pierscien=48.0, start=812.0, hamulec=250.0, miejsc=140, plac=132.0)
UKWIAL = dict(x=float(_u[0]), g=float(_u[1]), h=270.0, promien=66.0, lancuch=160.0, miejsc=72, omega=.26)
KOLYSKA = dict(x=float(_k[0]), g=float(_k[1]), os=300.0, promien=232.0, wychyl=78.0, dl=220.0, miejsc=360, kurs=90.0 + 184.0)
PERLY = [(*map(float, B_(R0 + 6, -17.0)), 44.0), (*map(float, B_(R0 - 6, 76.0)), 46.0), (*map(float, B_(R0 - 30, 155.0)), 36.0)]                     # talerze z wirującymi muszlami, dla dzieci
SZNUR = dict(x=float(B_(1000, -71.0)[0]), g=float(B_(1000, -71.0)[1]), h=760.0, kul=7, wygiecie=58.0)            # „Sznur Pereł”: siedem szklanych kul wspina się po wygiętym maszcie
MOSTKI = [(a, c) for a, c in ((-144.0, -120.0), (49.0, 68.0), (128.0, 146.0))]                                 # mostki nad kanałami między wyspami, po łuku alei [°]; w przerwie −70…−30° przelatuje wielka kolejka


def liliowiec_h(t):
    """Wysokość pierścienia wieży: 40 s w górę, 6 s ciszy, swobodny spadek, hamowanie, postój. Okres 75 s."""
    L = LILIOWIEC; t = np.asarray(t, float) % 75; hs, hb, h0 = L['start'], L['hamulec'], 44.0; ts = math.sqrt(2 * (hs - hb) / G); v = G * ts; a = v * v / (2 * (hb - h0)); th = v / a; q = t - 46; return np.where(t < 40, h0 + (hs - h0) * gladko(0, 40, t), np.where(q < 0, hs, np.where(q < ts, hs - .5 * G * q ** 2, np.where(q < ts + th, h0 + .5 * a * np.maximum(ts + th - q, 0) ** 2, h0))))


def ukwial_kat():
    """Kąt odchylenia łańcuchów w pełnym biegu [rad] z równowagi: tg a = w² r / g."""
    a = .5
    for _ in range(60): a = math.atan(UKWIAL['omega'] ** 2 * (UKWIAL['promien'] + UKWIAL['lancuch'] * math.sin(a)) / G)
    return a


def kolyska_kat(t):
    """Wychylenie kołyski: wahadło o promieniu 232 m. → (kąt [rad], okres [s])"""
    A = math.radians(KOLYSKA['wychyl']); T = 2 * math.pi * math.sqrt(KOLYSKA['promien'] / G) * (1 + A * A / 16 + 11 * A ** 4 / 3072); return A * np.sin(2 * math.pi * np.asarray(t, float) / T), T


def sznur_punkt(u):
    """Maszt „Sznura Pereł” w udziale wysokości u → (x, g, h)."""
    u = np.asarray(u, float); q = SZNUR; return np.stack([q['x'] + q['wygiecie'] * np.sin(u * 2.6) * .8, q['g'] + q['wygiecie'] * .5 * np.sin(u * 3.1), U.H_WODY + (q['h'] - U.H_WODY) * u], -1)


def zajete(x, g, zapas=0.0):
    """Miejsca pod atrakcjami, alejami i placami: tam nie rosną drzewa."""
    x, g = np.asarray(x, float), np.asarray(g, float); r = np.hypot(x - S[0], g - S[1]); w = np.abs(r - R0) < 15 + zapas
    for q, pr in ((LILIOWIEC, LILIOWIEC['plac'] + 8), (UKWIAL, 92), (KOLYSKA, 66), (dict(x=MUSZLA_B[0], g=MUSZLA_B[1]), 186)): w |= np.hypot(x - q['x'], g - q['g']) < pr + zapas
    for a, c, p in PERLY: w |= np.hypot(x - a, g - c) < p + 14 + zapas
    (x0, g0), (x1, g1), s = U.MOST_PARKU; w |= (np.abs(x - x0) < s * .7 + zapas) & (g < S[1] - R0); w |= (np.abs(x - X_BRAMY) < 150 + zapas) & (np.abs(g - G_BRAMY) < 62 + zapas); H = harpun()['P']; H = H[H[:, 2] < 60]; w |= U.kapsula(x, g, [H[0, :2], H[-1, :2]], 24 + zapas) > 0; T = sztorm().P[::10]
    if x.ndim: m = r > R0 + 40; w[m] |= np.min(np.hypot(x[m][:, None] - T[None, :, 0], g[m][:, None] - T[None, :, 1]), 1) < 26 + zapas if m.any() else False
    return w


def raport():
    for n, T in (('Sztorm', sztorm()), ('Latająca Ryba', ryba())): print('■', n, end=': '); T.raport()
    M = harpun(); v = np.abs(M['v']).max(); i = np.clip((M['droga'] / M['s'][-1] * (len(M['s']) - 1)).astype(int), 0, len(M['s']) - 1); print(f'■ Harpun: tor {M["s"][-1]:.0f} m, {v:.0f} m/s, na łuku R {R_LUKU:.0f} m {v * v / R_LUKU / G + 1:.1f} g, skład staje na {M["P"][i, 2].max():.0f} m (iglica {IGLICA:.0f}), cykl {M["t"][-1]:.0f} s')
    B = bystrze(); print(f'■ Bystrze: rynna {B["s"][-1]:.0f} m, z {B["P"][0, 2]:.0f} m, najszybciej {B["v"].max():.0f} m/s, zjazd {np.trapezoid(1 / np.maximum(B["v"], 2), B["s"]):.0f} s, koniec {B["P"][-1].round()}')
    L = LILIOWIEC; ts = math.sqrt(2 * (L['start'] - L['hamulec']) / G); v = G * ts; print(f'■ Liliowiec: {L["h"]:.0f} m, swobodny spadek {L["start"] - L["hamulec"]:.0f} m w {ts:.1f} s, {v:.0f} m/s, hamowanie {v * v / 2 / (L["hamulec"] - 44) / G + 1:.1f} g'); a = ukwial_kat(); r = UKWIAL['promien'] + UKWIAL['lancuch'] * math.sin(a); print(f'■ Ukwiał: średnica w biegu {2 * r:.0f} m, wychylenie {math.degrees(a):.0f}°, {UKWIAL["omega"] * r:.0f} m/s, {1 / math.cos(a):.1f} g'); print(f'■ Kołyska: okres {kolyska_kat(0)[1]:.0f} s, u dołu {math.sqrt(2 * G * KOLYSKA["promien"] * (1 - math.cos(math.radians(KOLYSKA["wychyl"])))):.0f} m/s, {1 + 2 * (1 - math.cos(math.radians(KOLYSKA["wychyl"]))):.1f} g'); x, g = np.meshgrid(np.arange(S[0] - 1100, S[0] + 1100, 10.), np.arange(S[1] - 1100, S[1] + 1100, 10.)); print(f'■ Wyspy: {(U.park_lad(x, g) > 0).sum() * 1e-2:.0f} ha')


if __name__ == '__main__': sys.stdout.reconfigure(encoding='utf-8'); raport()
