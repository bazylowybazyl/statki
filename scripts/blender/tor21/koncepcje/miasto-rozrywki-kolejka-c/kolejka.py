# WIELKA KOLEJKA „WIELKI PRĄD” (Palma Nova, wariant C: park „Wielka Rafa” jest sercem trasy). Czysty numpy, bez bpy: kod gry przepisze to 1:1.
# Osie jak w uklad.py: x wzdłuż lotu, g od kanału w głąb, h nad tarasem [m]. Jedna zamknięta pętla ze stacją w parku:
#   stacja → przylądek „Wiru” → skok przy Kurtynie → misa Zapadliska pod Kołem → laguna zachodnia → półpętla „Bałwan” →
#   tył Zapadliska → wyciąg po wieńcu palmy → szczyt przy „Grocie i Foku” → zjazd wieńcem → grzbiet → Wielka Pętla w parku →
#   garby nad plażą i mariną → wieniec wokół „Wachlarza” → ślizg po morzu → stacja.
#   tor()        oś co 10 m: P (x, g, h), s, styczna, prędkość, czas, rama (góra składu), przeciążenia, napęd
#   podpory()    miejsca i rodzaje podpór          stacje()   perony          sklady(t)   położenie składów w czasie
import math
import sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'miasto-rozrywki'))
import uklad as U                                                            # noqa: E402

G0 = 9.81
KROK = 10.0                                          # odstęp punktów osi [m]
SZER_BELKI, WYS_BELKI = 32.0, 14.0                   # belka: skrzynia z linią światła po obu kantach; z 6 km to 6 px, z 3 km 13 px
DL_SKLADU, N_WAGONOW, SZER_SKLADU, WYS_SKLADU = 288.0, 12, 37.0, 13.0      # 12 wagonów po 24 m; skład siedzi okrakiem na belce, więc jest od niej szerszy
MASA = 420e3                                         # kg, skład z ludźmi (1200 miejsc)
OPOR_TOCZENIA = 0.004                                # zawieszenie magnetyczne: prawie samo powietrze
OPOR_POWIETRZA = .5 * 1.2 * 26.0 / MASA              # ½ρ·CxA / m  [1/m]; CxA 26 m² dla 288 m składu
A_NAPEDU, A_HAMULCA = 8.5, 7.0                       # silnik liniowy [m/s²]
POSTOJ = 45.0                                        # s na stacji
GRANICE = dict(gz=(-1.2, 5.0), gy=1.5)
PARK = np.array([18850., 1500.])                     # środek parku „Wielka Rafa” (park.py)
SZYB = dict(x=(8400., 11400.), g=(-1000., 1380.), h=-1900.)                # wolny szyb okrętów w Zapadlisku
N_SKLADOW = 14


def _palma(kat, r=None, dh=0.0):
    """Punkt na koronie falochronu palmy: kat [°] od osi palmy (0 = szczyt, dodatni ku ścianie miasta)."""
    r = U.R_FALOCHRONU + 55 if r is None else r; a = math.radians(U.OS + kat); pz = float(np.interp(abs(kat), U.KAT_LISCIA[::-1], [q + .5 for q in range(U.N_LISCI)][::-1], left=U.N_LISCI, right=0))
    return (U.PALMA[0] + r * math.cos(a), U.PALMA[1] + r * math.sin(a), U.H_WODY + U.DH * pz - 6 + dh)


def _zapad(q, kat, h):
    x, g = U.punkt_zapadu(q, math.radians(kat)); return (float(x), float(g), h)


def _petla(p, kier, r_dol, r_gora, bok, od=0.0, do=360.0, n=37, wykl=1.5):
    """Pętla o zmiennym promieniu (duży na dole, mały u góry) w pionowej płaszczyźnie kierunku `kier` [°]; `bok` — rozsunięcie nóg [m]."""
    th = np.radians(np.linspace(od, do, n)); t = np.radians(np.linspace(0, do, 721)); r = r_gora + (r_dol - r_gora) * np.abs(np.cos(t / 2)) ** (2 * wykl)
    f, w = np.cumsum(r * np.cos(t)) * (t[1] - t[0]), np.cumsum(r * np.sin(t)) * (t[1] - t[0]); f, w = np.interp(th, t, f), np.interp(th, t, w); q = th / math.radians(360); b = bok * q * q * (3 - 2 * q)
    k = math.radians(kier); d, l = np.array([math.cos(k), math.sin(k)]), np.array([-math.sin(k), math.cos(k)])
    return [(p[0] + f_ * d[0] + b_ * l[0], p[1] + f_ * d[1] + b_ * l[1], p[2] + w_) for f_, w_, b_ in zip(f, w, b)]


def _okrag(s, r, od, do, h, n):
    """Łuk w planie wokół s: kąty [°] (0 = +x, 90 = +g), wysokości h interpolowane po kącie."""
    a = np.linspace(od, do, n); hh = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(h)), h); return [(s[0] + r * math.cos(math.radians(q)), s[1] + r * math.sin(math.radians(q)), float(w)) for q, w in zip(a, hh)]


def punkty():
    """Punkty kontrolne osi: (x, g, h) albo (x, g, h, v) — v [m/s] włącza od tego punktu silnik liniowy trzymający tę prędkość; v = 0 wyłącza (sam spadek)."""
    cx, cg = PARK; W = []
    # ── stacja „Prąd” na południowej wyspie parku, odjazd na zachód ──
    W += [(cx + 150, cg + 742, 46, 66), (cx - 150, cg + 742, 46), (cx - 420, cg + 700, 50), (cx - 900, cg + 480, 74), (cx - 1500, cg + 80, 120, 0)]
    # ── nad morzem do przylądka „Wiru” i „Meduzy” (omija je od strony wody), garb przed skokiem ──
    W += [(16500, 1340, 150), (15700, 1400, 70), (14900, 1470, 46, 84), (14200, 1520, 60), (13700, 1580, 170), (13250, 1640, 400), (12850, 1668, 560, 62)]
    # ── SKOK z 600 m razem z Kurtyną: jedna prosta pod 36° nad dachami półek, łuk 1300 m, przejazd przez Koło Fortuny na h −780 (160 m do środka od gondol, 200 m pod kratownicą Mostu Złudzeń),
    #    dalej po ścianie nad „Środkiem” i drugą prostą w górę. Najniżej tor ma h −780: 140 m nad dachami „Środka”; szyb okrętów zostaje z boku.
    A, B = np.array(_zapad(.99, 37, 0)[:2]), np.array(_zapad(.62, 88, 0)[:2]); L = float(np.linalg.norm(B - A)); d = np.array([0, 235, 640, 1040, 1440, L - 736, L - 490, L - 245, L]); h = np.array([600, 524, 247, -27, -301, -551, -690, -760, -780.])
    W += [(*(A + (B - A) * q / L), w) + ((0,) if q == 0 else ()) for q, w in zip(d, h)] + [_zapad(.62, 96, -780), _zapad(.625, 104, -777), _zapad(.635, 112, -758), _zapad(.652, 118.5, -700)]
    A, B = np.array(_zapad(.67, 124, 0)[:2]), np.array(_zapad(1.09, 158, 0)[:2]); W += [(*(A + (B - A) * q), w) for q, w in ((0, -610), (.25, -385), (.5, -170), (.72, -5), (.88, 66), (1.0, 84))]
    # ── laguna zachodnia: rozbieg po wodzie między „Mantą” a „Łodzikiem”, półpętla „Bałwan” i powrót górą ──
    W += [(6000, 900, 52, 0), (5300, 1040, 40, 134), (4500, 1100, 38), (3900, 1100, 38, 0)]
    pol = _petla((3500, 1100, 38), 180, 560, 210, 0, 0, 180, 19); W += pol; t = pol[-1]
    W += [(t[0] + 420, 1110, t[2] - 10), (t[0] + 900, 1200, t[2] - 30, 70), (4500, 1780, 660, 0), (5300, 2360, 570), (6100, 2600, 400), (6900, 2930, 190), (7700, 3420, 78), (8700, 3900, 46, 112), (10000, 4130, 46), (11200, 4100, 50), (12100, 4700, 60), (12800, 5750, 90)]
    # ── WYCIĄG po wieńcu palmy od strony miasta, szczyt za „Grotem i Fokiem”, zjazd wieńcem od strony kanału ──
    W += [_palma(a, dh=62) + ((104,) if a == 118 else (0,) if a == -2 else ()) for a in range(118, -41, -8)]
    # ── WIELKI GRZBIET 900 m nad korytarzem jachtów, SPADEK do laguny parku i WIELKA PĘTLA; wyjście nad Bramą ──
    W += [(cx + 150, cg + 3050, 700, 62), (cx + 40, cg + 2420, 880), (cx, cg + 2050, 900, 0), (cx, cg + 1640, 770), (cx, cg + 1180, 450), (cx, cg + 760, 150), (cx, cg + 560, 60)]
    W += _petla((cx, cg + 400, 36), -90, 670, 220, 110, 0, 360, 37, 2.2); p = W[-1]
    W += [(p[0] + 3, p[1] - 310, 40), (p[0] + 10, p[1] - 540, 48), (p[0] + 80, p[1] - 800, 62), (p[0] + 275, p[1] - 995, 104), (p[0] + 540, p[1] - 1066, 200)]
    # ── GARBY nad brzegiem: nad klubem „Bukszpryt”, między nimi nisko (korytarze jachtów do mariny) ──
    W += [(20020, 240, 420), (20520, 248, 236), (21000, 250, 48), (21500, 250, 174), (22000, 250, 300), (22500, 250, 174), (23000, 250, 48, 112), (23600, 244, 52, 0), (24300, 238, 60)]
    # ── WIENIEC wokół „Wachlarza”: pochylona obręcz, najwyżej od strony morza ──
    W += _okrag((U.WACHLARZ[0] + 40, U.WACHLARZ[1] + 20), 860, -90, 90, [70, 190, 340, 440, 460, 380, 240, 110, 60], 11)
    # ── ŚLIZG po morzu za mariną i hamowanie do stacji ──
    W += [(24300, 2100, 46, 118), (23600, 2500, 38), (22900, 2800, 36), (22000, 2880, 36), (21000, 2860, 36, 0), (20300, 2740, 40), (19800, 2470, 46), (19450, 2290, 46)]
    return W


# ═══ Krzywa ════════════════════════════════════════════════════════════════════════════════════════════════════════════
def _catmull(P, na_odc=24):
    """Zamknięta krzywa Catmulla–Roma (dośrodkowa) przez P → (punkty, numer punktu kontrolnego jako liczba rzeczywista)."""
    P = np.asarray(P, float); n = len(P); W, K = [], []; u = np.linspace(0, 1, na_odc, endpoint=False)
    for i in range(n):
        p0, p1, p2, p3 = P[i - 1], P[i], P[(i + 1) % n], P[(i + 2) % n]; t0 = 0.0; t1 = t0 + max(np.linalg.norm(p1 - p0), 1e-6) ** .5; t2 = t1 + max(np.linalg.norm(p2 - p1), 1e-6) ** .5; t3 = t2 + max(np.linalg.norm(p3 - p2), 1e-6) ** .5; t = (t1 + (t2 - t1) * u)[:, None]
        a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1; a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2; a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
        b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2; b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3; W.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2); K.append(i + u)
    return np.concatenate(W), np.concatenate(K)


def _wygladz(A, razy):
    for _ in range(razy): A = .25 * np.roll(A, 1, 0) + .5 * A + .25 * np.roll(A, -1, 0)
    return A


def _okno(A, n):
    """Średnia ruchoma zamknięta, okno 2n + 1."""
    c = np.cumsum(np.concatenate([A[-n:], A, A[:n + 1]]), 0); return (c[2 * n + 1:] - c[:-2 * n - 1]) / (2 * n + 1)


_TOR = None
def tor():
    """Oś toru i jazda. Zwraca dict: P (n × 3: x, g, h), s, T (styczna), v, t, a (wzdłuż), naped (−1 hamulec, 0 spadek, 1 silnik), gora (n × 3), gz, gy, gx, przechyl [rad], dl, czas."""
    global _TOR
    if _TOR is not None: return _TOR
    W = punkty(); C = np.array([q[:3] for q in W], float); Q, K = _catmull(C); d = np.linalg.norm(np.roll(Q, -1, 0) - Q, axis=1); sd = np.concatenate([[0], np.cumsum(d)]); L = sd[-1]; n = int(round(L / KROK)); s = np.arange(n) * (L / n)
    P = np.stack([np.interp(s, sd, np.append(Q[:, k], Q[0, k])) for k in range(3)], 1); kp = np.interp(s, sd[:-1], K); P = _wygladz(P, 12)               # łuki wchodzą stopniowo: wygładzenie ok. 70 m
    d = np.linalg.norm(np.roll(P, -1, 0) - P, axis=1); ds = d.mean(); T = np.roll(P, -1, 0) - np.roll(P, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True); kr = (np.roll(T, -1, 0) - np.roll(T, 1, 0)) / (2 * ds)
    # ── napęd: cel prędkości od punktu kontrolnego z v do następnego z v ──
    cel = np.zeros(n); stan = 0.0; zn = sorted((i, q[3]) for i, q in enumerate(W) if len(q) > 3); cel[:] = zn[-1][1]
    for (i, v_), (j, _) in zip(zn, zn[1:] + [(len(W), 0)]): cel[(kp >= i) & (kp < j)] = v_
    # ── jazda: energia ze stratami; silnik dociąga do celu, hamulec magnetyczny zbija nadmiar ──
    v = np.zeros(n); a = np.zeros(n); nap = np.zeros(n, int); v[0] = 3.0; dh = np.roll(P[:, 2], -1) - P[:, 2]; dh[-1] = P[0, 2] - P[-1, 2]
    for i in range(n - 1):
        w = -G0 * dh[i] / ds - OPOR_TOCZENIA * G0 - OPOR_POWIETRZA * v[i] ** 2; e = 0.0
        if cel[i] > 0:
            chce = (cel[i] ** 2 - v[i] ** 2) / (2 * ds) - w; e = float(np.clip(chce, -A_HAMULCA, A_NAPEDU)); nap[i] = 1 if e > .05 else -1 if e < -.05 else 0
        a[i] = w + e; v[i + 1] = math.sqrt(max(v[i] ** 2 + 2 * a[i] * ds, 1.0))
    # hamowanie do peronu: ostatnie metry przed końcem pętli, stałe opóźnienie do 3 m/s
    vh = np.sqrt(3.0 ** 2 + 2 * 4.0 * (L - s)); ham = v > vh; a[ham] = -4.0; nap[ham] = -1; v = np.minimum(v, vh)
    t = np.concatenate([[0], np.cumsum(ds / ((v + np.roll(v, -1)) / 2))])[:-1]; czas = float(t[-1] + ds / v[-1])
    # ── siła odczuwana i rama składu ──
    acc = v[:, None] ** 2 * kr + a[:, None] * T; f = acc + np.array([0, 0, G0]); fp = f - (f * T).sum(1, keepdims=True) * T; pion = np.array([0, 0, 1.]) - T[:, 2:3] * T; fp = fp + .28 * G0 * pion; m = np.linalg.norm(fp, axis=1)      # lekki ciąg ku pionowi: przy prawie zerowym nacisku skład nie kręci się bez powodu
    # rama bez skrętu (przeniesienie równoległe), kąt przechyłu od niej
    R = np.zeros((n, 3)); r = np.cross(T[0], [0, 0, 1.]); r = np.cross(r / np.linalg.norm(r), T[0]); R[0] = r
    for i in range(1, n): r = r - (r @ T[i]) * T[i]; r /= np.linalg.norm(r); R[i] = r
    B = np.cross(T, R); fi = np.arctan2((fp * B).sum(1), (fp * R).sum(1)); ok = m > .35 * G0; idx = np.maximum.accumulate(np.where(ok, np.arange(n), 0)); fi = np.unwrap(fi[idx])
    # obrót ramy po całej pętli nie wraca do zera: stacja stoi pionowo na obu końcach, więc różnicę rozkładamy liniowo
    k0 = math.atan2(B[0] @ [0, 0, 1.], R[0] @ [0, 0, 1.]); k1 = math.atan2(B[-1] @ [0, 0, 1.], R[-1] @ [0, 0, 1.]); fi[:60] = k0; fi[-60:] = k1 + 2 * math.pi * round((fi[-61] - k1) / (2 * math.pi))
    wg = np.clip(m / G0, .05, 3.0); okna = np.clip((v * 1.1 / ds).astype(int), 6, 22)                         # przechył narasta ok. 1,1 s jazdy
    fs = fi.copy()
    for _ in range(3):
        c1, c0 = np.cumsum(np.concatenate([[0], fs * wg])), np.cumsum(np.concatenate([[0], wg])); lo, hi = np.clip(np.arange(n) - okna, 0, n), np.clip(np.arange(n) + okna + 1, 0, n); fs = (c1[hi] - c1[lo]) / (c0[hi] - c0[lo])
    gora = np.cos(fs)[:, None] * R + np.sin(fs)[:, None] * B; bok = np.cross(T, gora)
    gz, gy, gx = (f * gora).sum(1) / G0, (f * bok).sum(1) / G0, (f * T).sum(1) / G0
    obr = np.gradient(fs, ds) * v                                                # prędkość przechylania względem ramy [rad/s]
    _TOR = dict(P=P, s=s, T=T, v=v, t=t, a=a, naped=nap, gora=gora, gz=gz, gy=gy, gx=gx, obrot=obr, dl=float(L), czas=czas, ds=float(ds), kp=kp, cel=cel, krzywizna=np.linalg.norm(kr, axis=1))
    return _TOR


def w_punkcie(s):
    """Położenie, styczna i góra składu dla drogi s [m] (dowolnej, zawija się)."""
    Tt = tor(); i = (np.asarray(s, float) % Tt['dl']) / Tt['ds']; i0 = np.floor(i).astype(int) % len(Tt['s']); i1 = (i0 + 1) % len(Tt['s']); u = (i - np.floor(i))[..., None]
    w = lambda A: A[i0] * (1 - u) + A[i1] * u; g = w(Tt['gora']); return w(Tt['P']), w(Tt['T']), g / np.linalg.norm(g, axis=-1, keepdims=True)


def droga_w_czasie(t):
    """Droga czoła składu po czasie t od odjazdu ze stacji [s]; okres = czas okrążenia + postój."""
    Tt = tor(); okres = Tt['czas'] + POSTOJ; t = np.asarray(t, float) % okres; return np.where(t < POSTOJ, 0.0, np.interp(t - POSTOJ, Tt['t'], Tt['s'], right=Tt['dl']))


def sklady(t, n=N_SKLADOW):
    """Składy w chwili t [s]: → (droga czoła [n], położenia wagonów [n × N_WAGONOW × 3], styczne, góry). Składy idą w równych odstępach czasu."""
    okres = tor()['czas'] + POSTOJ; s0 = droga_w_czasie(t + np.arange(n) * okres / n); dl = DL_SKLADU / N_WAGONOW; s = s0[:, None] - (np.arange(N_WAGONOW) + .5) * dl; P, T, Gr = w_punkcie(s); return s0, P, T, Gr


def stacje():
    """Perony: (nazwa, droga początku, długość, opis)."""
    return [('Prąd · park „Wielka Rafa”', -330.0, 330.0, 'jedyna stacja: muszla 520 × 150 m na południowej wyspie parku, dwa perony po obu stronach belki')]


# ═══ Grunt i podpory ══════════════════════════════════════════════════════════════════════════════════════════════════
def grunt(x, g):
    """Wysokość gruntu albo lustra wody pod torem (z wyspami parku)."""
    import park
    x, g = np.asarray(x, float), np.asarray(g, float); h = U.wysokosc(x, g); return np.where(park.lad(x, g) > 0, np.maximum(h, park.H_PARKU), h)


def _zakazane(x, g):
    """Miejsca, w których nie wolno stawiać podpory: redy, szyb okrętów, rów Koła, most, kanał, marina, plaża przy samym kanale zostaje wolna."""
    z = np.zeros(np.shape(x), bool)
    for (a, b), ra, rb in U.REDY: z |= ((x - a) / (ra + 60)) ** 2 + ((g - b) / (rb + 60)) ** 2 < 1
    z |= (x > SZYB['x'][0]) & (x < SZYB['x'][1]) & (g < SZYB['g'][1]); u, v = U.w_osi(x, g, U.KOLO['s']); z |= (np.abs(u) < 260) & (np.abs(v) < U.KOLO['r'] + 260) & (U.zapad(x, g) > 0); z |= (np.abs(v) < 120) & (u > -2800) & (u < 2100)
    m = U.MARINA; z |= (x > m['x'][0] - 60) & (x < m['x'][1] + 60) & (g > m['g'][0] - 40) & (g < m['g'][1] + 40); z |= g < -300
    for n_, a, b, k, s_ in U.JEDYNE: z |= np.hypot(x - a, g - b) < BUDOWLE[n_][0] + 30
    return z


BUDOWLE = dict(manta=(760, 625), lodzik=(290, 540), perla=(350, 560), wir=(430, 910), zagiel=(400, 1830), cien=(160, 760), meduza=(340, 345), bukszpryt=(380, 185), wachlarz=(560, 1500), grzywacz=(340, 390), stepka=(240, -1356))      # promień obrysu, wysokość wierzchołka nad tarasem


def podpory(odstep=420.0):
    """Podpory: lista dict(s, glowa (x, g, h), stopa (x, g, h), rodzaj). Rodzaje: 'maszt' (smukła para żeber z wody albo lądu), 'wspornik' (ze ściany Zapadliska),
    'jarzmo' (obręcz wokół belki przy pętli i półpętli, stopa pod najniższym punktem). Rzadko: co ok. 420 m, przy ziemi gęściej nie trzeba — belka niesie 420 m."""
    Tt = tor(); P, s, gr = Tt['P'], Tt['s'], Tt['gora']; n = len(s); W = []; h0 = grunt(P[:, 0], P[:, 1]); zak = _zakazane(P[:, 0], P[:, 1]); wpit = U.zapad(P[:, 0], P[:, 1]) > 0; ost = -1e9
    for i in range(n):
        if s[i] - ost < odstep: continue
        nad = P[i, 2] - h0[i]
        if gr[i, 2] < .25 and not wpit[i]: continue                                # tor do góry nogami albo pionowo: trzyma go jarzmo sąsiedniej podpory
        if wpit[i] and nad > 40:
            q = U.zapad_q(P[i, 0], P[i, 1]); k = math.atan2((P[i, 1] - U.ZAPAD['g']) / U.ZAPAD['b'], (P[i, 0] - U.ZAPAD['x']) / U.ZAPAD['a']); q1 = min([a for a, _ in U.PIETRA if a > q + .01] or [1.0]); st = U.punkt_zapadu(q1 - .012, k)
            W.append(dict(s=float(s[i]), glowa=P[i], stopa=np.array([float(st[0]), float(st[1]), P[i, 2] - 26]), rodzaj='wspornik')); ost = s[i]; continue
        if zak[i]:
            continue
        if nad < 22: continue
        W.append(dict(s=float(s[i]), glowa=P[i], stopa=np.array([P[i, 0], P[i, 1], h0[i]]), rodzaj='maszt')); ost = s[i]
    return W


# ═══ Kontrola: skrajnie i przenikanie ═════════════════════════════════════════════════════════════════════════════════
def kontrola():
    """Słownik odległości do rzeczy, które mają zostać wolne, i do budowli. Ujemne albo za małe wartości to błąd."""
    Tt = tor(); P = Tt['P']; x, g, h = P.T; W = {}; pol = SZER_BELKI / 2 + 12
    W['pas gracza: najmniejsze g toru'] = float(g.min()); W['najniższy punkt toru h'] = float(h.min()); W['najwyższy punkt toru h'] = float(h.max())
    sz = (x > SZYB['x'][0]) & (x < SZYB['x'][1]) & (g > SZYB['g'][0]) & (g < SZYB['g'][1]) & (h > SZYB['h']); W['punkty w szybie okrętów'] = int(sz.sum())
    dz = np.maximum.reduce([SZYB['x'][0] - x, x - SZYB['x'][1], g - SZYB['g'][1]]); wp = (U.zapad(x, g) > 0) & (h < 0); W['odstęp osi od szybu okrętów'] = float(dz[wp].min()) if wp.any() else None
    u, v = U.w_osi(x, g, U.KOLO['s']); rr = np.hypot(v, h - U.KOLO['h']); d = np.hypot(rr - U.KOLO['r'], u); i = int(d.argmin()); W['Koło: odstęp osi od środka obręczy (obręcz ±108 × ±130)'] = float(d.min()); W['Koło: tam h toru / spód obręczy'] = (float(h[i]), float(U.KOLO['h'] - math.sqrt(max((U.KOLO['r'] + 130) ** 2 - v[i] ** 2, 0))))
    w_ = np.abs(u) < 140; W['Koło: promień toru w płaszczyźnie Koła (gondole zajmują 1430–1660, obręcz 1670–1930)'] = (float(rr[w_].min()), float(rr[w_].max())) if w_.any() else None
    otw = (np.abs(u) < 300) & (rr < U.KOLO['r'] - 130) & (h > 110); W['punkty w otworze Koła nad mostem'] = int(otw.sum())
    mo = (np.abs(v) < 85 + pol) & (u > -2800) & (u < 2100) & (h > -300 - 40) & (h < 230); W['punkty w bryle Mostu Złudzeń'] = int(mo.sum())
    for (a, b), ra, rb in U.REDY: q = ((x - a) / ra) ** 2 + ((g - b) / rb) ** 2; W[f'reda ({a:.0f}, {b:.0f}): punkty nad nią'] = int((q < 1).sum())
    for n_, a, b, k, s_ in U.JEDYNE:
        r_, w_ = BUDOWLE[n_]; dd = np.hypot(x - a, g - b) - r_; nadb = h - w_; q = np.where((dd < pol) , nadb, 1e9) if w_ > 0 else np.full(len(x), 1e9); W[f'{n_}: odstęp w planie od obrysu / zapas nad wierzchołkiem, gdy tor idzie nad nim'] = (float(dd.min()), None if q.min() > 1e8 else float(q.min()))
    # tor nad torem: najmniejszy odstęp między odcinkami odległymi po drodze
    kr = 6; A = P[::kr]; na = len(A); D = np.linalg.norm(A[:, None] - A[None], axis=2); ii = np.abs(np.arange(na)[:, None] - np.arange(na)[None]); ii = np.minimum(ii, na - ii); D[ii < 700 / (KROK * kr)] = 1e9; W['tor nad torem: najmniejszy odstęp osi'] = float(D.min()); j = np.unravel_index(D.argmin(), D.shape); W['… w miejscu'] = [round(float(q)) for q in A[j[0]]] + [round(float(q)) for q in A[j[1]]]
    h0 = grunt(x, g); nad = h - h0; W['najmniejszy prześwit osi nad gruntem / wodą'] = float(nad.min()); i = int(nad.argmin()); W['… w miejscu '] = [round(float(q)) for q in P[i]]
    # ruch z kontraktu: promy 120–520, jachty 200–330 (kadłub 112 m), liniowce 330–470
    W['gz min / max'] = (float(Tt['gz'].min()), float(Tt['gz'].max())); W['|gy| max'] = float(np.abs(Tt['gy']).max()); W['gx min / max'] = (float(Tt['gx'].min()), float(Tt['gx'].max())); W['v max [m/s]'] = float(Tt['v'].max()); W['długość [m]'] = Tt['dl']; W['czas okrążenia [s]'] = Tt['czas']
    return W


def zapisz_json(plik):
    """Dane dla kodu gry: oś co 10 m (x, g, h, góra składu, prędkość, czas), podpory, stacja, składy, park."""
    import json, park
    Tt = tor(); z = lambda a, n=1: np.round(np.asarray(a, float), n).tolist()
    d = dict(jednostki='m, s; x wzdłuż lotu od Korony 13, g od krawędzi tarasu przy kanale, h nad tarasem', krok=Tt['ds'], dlugosc=Tt['dl'], czas=Tt['czas'], postoj=POSTOJ, skladow=N_SKLADOW, sklad=dict(dlugosc=DL_SKLADU, wagonow=N_WAGONOW, szerokosc=SZER_SKLADU, wysokosc=WYS_SKLADU), belka=dict(szerokosc=SZER_BELKI, wysokosc=WYS_BELKI),
             os=z(Tt['P']), gora=z(Tt['gora'], 3), v=z(Tt['v']), t=z(Tt['t'], 2), naped=Tt['naped'].tolist(), podpory=[dict(s=round(q['s']), glowa=z(q['glowa']), stopa=z(q['stopa']), rodzaj=q['rodzaj']) for q in podpory()], stacje=[dict(nazwa=n, od=a, dlugosc=b) for n, a, b, _ in stacje()],
             park=dict(srodek=park.S.tolist(), poziom=park.H_PARKU, promien_osi=park.R_SR, pol_szerokosci=park.POL_SZER, wyspy=[dict(nazwa=n, od=a, do=b, poszerzenie=c) for n, a, b, c, _ in park.WYSPY], most=park.MOST,
                       kolejki=[dict(nazwa=q['nazwa'], rodzaj=q['rodzaj'], zamknieta=q.get('zamknieta', True), belka=q['belka'], sklad=q['sklad'], skladow=q['skladow'], os=z(q['P']), v=z(q['v'])) for q in park.kolejki()], atrakcje=park.atrakcje()))
    Path(plik).write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8'); return d


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); Tt = tor()
    if 'json' in sys.argv: p = Path(__file__).resolve().parents[5] / '.tmp/miasto-rozrywki/atrakcje/kolejka-c/kolejka.json'; zapisz_json(p); print('zapisane', p, p.stat().st_size // 1024, 'KB')
    for k, v in kontrola().items(): print(f'{k:70} {v}')
    print('podpór', len(podpory()), {r: sum(1 for q in podpory() if q['rodzaj'] == r) for r in ('maszt', 'wspornik')})
    zle = np.where((Tt['gz'] < GRANICE['gz'][0]) | (Tt['gz'] > GRANICE['gz'][1]) | (np.abs(Tt['gy']) > GRANICE['gy']))[0]
    if len(zle):
        gr = np.split(zle, np.where(np.diff(zle) > 30)[0] + 1)
        for q in gr: i = q[np.abs(Tt['gz'][q] - 1).argmax()]; print(f'  PRZEKROCZENIE s {Tt["s"][q[0]]:7.0f}–{Tt["s"][q[-1]]:7.0f}  punkt {Tt["kp"][i]:6.1f}  x {Tt["P"][i, 0]:6.0f} g {Tt["P"][i, 1]:5.0f} h {Tt["P"][i, 2]:6.0f}  v {Tt["v"][i]:5.1f}  gz {Tt["gz"][q].min():5.2f}…{Tt["gz"][q].max():5.2f}  gy {np.abs(Tt["gy"][q]).max():4.2f}')
