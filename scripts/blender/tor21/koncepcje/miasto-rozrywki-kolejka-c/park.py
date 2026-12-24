# PARK ROZRYWKI „WIELKA RAFA” (Palma Nova, wariant C). Czysty numpy. Pierścień pięciu wysp wokół własnej laguny, 2,5 km od osi kanału,
# między plażą kanałową, palmą i mariną. W środku laguny stoi Wielka Pętla kolejki „Wielki Prąd”; stacja kolejki jest na wyspie południowej.
#   lad(x, g)       odległość w głąb wysp parku (dodatnia na lądzie)        WYSPY       nazwy, zakresy kąta, co na nich stoi
#   kolejki()       cztery kolejki parku: oś (n × 3), rodzaj, wymiary        atrakcje()  wieża, karuzela, kołyska, perły, brama: miejsce, obrys, wysokość
import math
import sys
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'miasto-rozrywki'))
import uklad as U                                                            # noqa: E402

S = np.array([18850., 1500.])                        # środek laguny parku
R_SR, POL_SZER = 740.0, 128.0                        # promień osi pierścienia wysp i połowa ich szerokości
H_PARKU = 24.0                                       # poziom alei (bulwar miasta ma 22)
# Wyspy: (nazwa, kąt od, kąt do [°; 0 = kierunek lotu, 90 = ku planecie], dodatkowa szerokość, co tu jest)
WYSPY = [('Brama', -113., -69., 30., 'wejście z plaży, aleja, karuzela „Ukwiał”'),
         ('Sztorm', -37., 27., 20., 'kopiec wodnej kolejki „Spław”, kołyska „Kotwica”; na palach od strony morza kratownica „Sztorm”'),
         ('Prąd', 59., 121., 28., 'stacja wielkiej kolejki pod muszlą'),
         ('Głębia', 153., 215., 14., 'wieża spadku „Głębia”, katapulta „Harpun”, przystań „Latającej Ryby”, pomost „Sznura Pereł”')]
MOST = ((S[0], 318.0), (S[0], S[1] - R_SR - POL_SZER + 20))                   # most Bramy z plaży kanałowej na wyspę północną


def biegun(r, kat, h=None):
    a = np.radians(kat); x, g = S[0] + r * np.cos(a), S[1] + r * np.sin(a); return (x, g) if h is None else (x, g, h)


def lad(x, g):
    """Dodatnie na wyspach parku [m od brzegu]. Wyspy to wycinki pierścienia z zaokrąglonymi końcami i lekko falującym brzegiem."""
    x, g = np.asarray(x, float), np.asarray(g, float); dx, dg = x - S[0], g - S[1]; r = np.hypot(dx, dg); k = np.degrees(np.arctan2(dg, dx)); w = np.full(np.shape(x), -1e4)
    for _, a0, a1, d, _ in WYSPY:
        kk = (k - a0) % 360 + a0; kk = np.where(kk > (a0 + a1) / 2 + 180, kk - 360, kk); wz = np.radians(np.clip(kk, a0, a1)); px, pg = R_SR * np.cos(wz), R_SR * np.sin(wz)
        t = np.clip((kk - a0) / (a1 - a0), 0, 1); sz = POL_SZER + d * np.sin(math.pi * t) ** .6 + 14 * np.sin(kk * .19 + a0); w = np.maximum(w, sz - np.hypot(dx - px, dg - pg))
    return w


def piasek(x, g):
    """Szerokość plaży na brzegu wysp: od strony laguny parku szeroka, od morza kamienne nabrzeże."""
    r = np.hypot(np.asarray(x, float) - S[0], np.asarray(g, float) - S[1]); return np.where(r < R_SR, 34.0, 8.0)


# ═══ Kolejki parku ═════════════════════════════════════════════════════════════════════════════════════════════════════
def _krzywa(W, krok=6.0, zamknieta=True, gladz=6):
    from kolejka import _catmull, _wygladz
    Q, _ = _catmull(np.asarray(W, float), 20); d = np.linalg.norm(np.roll(Q, -1, 0) - Q, axis=1); sd = np.concatenate([[0], np.cumsum(d)]); n = int(sd[-1] / krok); s = np.arange(n) * sd[-1] / n
    return _wygladz(np.stack([np.interp(s, sd, np.append(Q[:, k], Q[0, k])) for k in range(3)], 1), gladz)


def _jazda(P, v0=4.0, wyciag=None, opor=2.2e-4, tarcie=.012):
    """Prędkość po osi z energii ze stratami; `wyciag` = (od, do, v): odcinek łańcucha albo silnika trzymający prędkość (indeksy ułamkowe 0…1)."""
    n = len(P); ds = float(np.linalg.norm(np.diff(P, axis=0), axis=1).mean()); v = np.zeros(n); v[0] = v0
    for i in range(n - 1):
        u = i / n; a = -9.81 * (P[i + 1, 2] - P[i, 2]) / ds - tarcie * 9.81 - opor * v[i] ** 2; v[i + 1] = math.sqrt(max(v[i] ** 2 + 2 * a * ds, 1.0))
        for od, do, vw in (wyciag or []):
            if od <= u < do: v[i + 1] = v[i] + np.clip(vw - v[i], -9.0 * ds / max(v[i], 3), 14.0 * ds / max(v[i], 3))
    return v


def _przeciazenia(P, v):
    ds = np.linalg.norm(np.roll(P, -1, 0) - P, axis=1).mean(); T = np.roll(P, -1, 0) - np.roll(P, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True); kr = (np.roll(T, -1, 0) - np.roll(T, 1, 0)) / (2 * ds); f = v[:, None] ** 2 * kr + np.array([0, 0, 9.81]); fp = f - (f * T).sum(1, keepdims=True) * T
    pion = np.where(fp[:, 2] >= -2.0, 1, -1) * np.linalg.norm(fp, axis=1) / 9.81; return pion[3:-3]      # tor przechylony tak, że siła idzie w siedzenie


def _luki(W, x):
    """Profil z łuków i prostych stycznych: W = [(x środka, h wierzchołka albo dna, promień), …] na przemian grzbiet / dolina (pierwszy to grzbiet, gdy jest wyżej od drugiego) → h(x)."""
    x = np.asarray(x, float); h = np.full(len(x), np.nan); gora = W[0][1] > W[1][1]
    for i, (xa, ha, ra) in enumerate(W):
        g = gora ^ (i % 2 == 1); c = ha - ra if g else ha + ra; lo, hi = xa, xa
        for j, zn in ((i - 1, -1), (i + 1, 1)):
            if not 0 <= j < len(W): (lo, hi) = (min(lo, x.min()), hi) if zn < 0 else (lo, max(hi, x.max())); continue
            xb, hb, rb = W[j]; cb = hb + rb if g else hb - rb; dx, dy = abs(xb - xa), (cb - c) * (1 if g else -1); th = math.asin(min((ra + rb) / math.hypot(dx, dy), 1)) - math.atan2(dy, dx); t = xa + zn * ra * math.sin(th); lo, hi = min(lo, t), max(hi, t)
            # prosta styczna od tego łuku do połowy drogi (drugą połowę rysuje sąsiad tym samym wzorem)
            tb = xb - zn * rb * math.sin(th); m = (x - t) * zn >= 0; m &= (x - tb) * zn <= 0; ht = c + (ra * math.cos(th) if g else -ra * math.cos(th)); h[m] = ht + (-1 if g else 1) * math.tan(th) * np.abs(x[m] - t)
        m = (x >= lo) & (x <= hi); h[m] = c + (1 if g else -1) * np.sqrt(np.maximum(ra ** 2 - (x[m] - xa) ** 2, 0))
    return h


def sztorm():
    """Kolejka-kratownica „Sztorm”: tam i z powrotem po palach przy zewnętrznym brzegu wyspy wschodniej. Biała kratownica pod całym torem, grzbiety jak fale przyboju."""
    k = math.pi / 180; ra, rb = 1045.0, 895.0; n = 420
    # tam: droga po łuku od −52° do 38,5° [m]; wyciąg linowy, grzbiet 372 m, trzy fale, wspinający się nawrót
    L1 = (38.5 + 52) * k * ra; x = np.linspace(0, L1, n); X = lambda kat: (kat + 52) * k * ra; h1 = _luki([(X(-49.4), 30, 60), (X(-35), 372, 70), (X(-17.5), 44, 215), (X(1), 228, 140), (X(17), 56, 165), (X(33.5), 216, 160)], x); h1[x > X(33.5)] = 216; h1[x < X(-49.4)] = 30
    L2 = (38.5 + 52) * k * rb; y = np.linspace(0, L2, n); Y = lambda kat: (38.5 - kat) * k * rb; h2 = _luki([(Y(36), 216, 70), (Y(21), 52, 150), (Y(9), 124, 95), (Y(-2.5), 50, 115), (Y(-14), 104, 95), (Y(-25.5), 46, 110), (Y(-36), 74, 90), (Y(-46.5), 30, 110)], y); h2[y > Y(-46.5)] = 30; h2[y < Y(36)] = 216
    W = [biegun(ra, -52 + q / (k * ra), w) for q, w in zip(x, h1)] + [biegun(1030, 41.2, 216), biegun(1000, 43.6, 216), biegun(970, 44.4, 216), biegun(940, 43.6, 216), biegun(910, 41.2, 216)] + [biegun(rb, 38.5 - q / (k * rb), w) for q, w in zip(y, h2)] + [biegun(925, -56, 30), biegun(970, -57.5, 30), biegun(1016, -56, 30)]
    W = np.array(W); d = np.linalg.norm(np.roll(W, -1, 0) - W, axis=1); sd = np.concatenate([[0], np.cumsum(d)]); m = int(sd[-1] / 6); s_ = np.arange(m) * sd[-1] / m; from kolejka import _wygladz
    P = _wygladz(np.stack([np.interp(s_, sd, np.append(W[:, i], W[0, i])) for i in range(3)], 1), 5); v = _jazda(P, 5, [(0.0, .085, 16.0), (.925, 1.0, 6.0)]); return dict(nazwa='Sztorm', rodzaj='kratownica', P=P, v=v, belka=14.0, sklad=(84.0, 7, 9.0), skladow=3, opis='wyciąg linowy na 372 m, pierwszy spadek 328 m pod 55°, sześć fal z chwilą nieważkości, nawrót na 216 m; biała kratownica jak ości')


def ryba():
    """Podwieszana „Latająca Ryba”: wagony wiszą pod belką na łukowatych masztach i kołyszą się nad laguną parku; trasa przechodzi przez środek Wielkiej Pętli."""
    f = np.linspace(0, 2 * math.pi, 96, endpoint=False); r = 285 + 80 * np.cos(3 * f + .5) + 300 * np.exp(-((np.angle(np.exp(1j * (f - math.radians(182)))) / .30) ** 2)); h = 150 + 62 * np.sin(2 * f + 2.2) + 26 * np.sin(5 * f) - 92 * np.exp(-((np.angle(np.exp(1j * (f - math.radians(182)))) / .34) ** 2))
    P = _krzywa(np.stack([S[0] - 50 + r * np.cos(f), S[1] + 10 + r * np.sin(f), h], 1), gladz=10); v = np.full(len(P), 24.0) + 1.1 * (h.max() - P[:, 2]) ** .5
    return dict(nazwa='Latająca Ryba', rodzaj='podwieszana', P=P, v=v, belka=10.0, sklad=(72.0, 6, 8.0), skladow=4, opis='napęd w belce, 24–38 m/s; wagony pod torem wychylają się w łukach do 70°; przystań na wyspie zachodniej')


def harpun():
    """Katapulta „Harpun”: wahadłowy strzał po prostej na wyspie zachodniej i pionowa, skręcona iglica 660 m; skład zawisa i wraca tyłem."""
    a, b = np.array(biegun(R_SR + 78, 160)), np.array(biegun(R_SR + 78, 203)); d = (b - a) / np.linalg.norm(b - a); L = float(np.linalg.norm(b - a)); r = 340.0
    W = [(*(a + d * t), 34.0) for t in np.linspace(0, L, 12)]; th = np.radians(np.linspace(6, 90, 15)); W += [(*(b + d * r * np.sin(q)), 34 + r * (1 - np.cos(q))) for q in th]; c = b + d * r; W += [(*c, 34 + r + z) for z in np.linspace(40, 660 - 34 - r, 9)]
    W = np.array(W); d_ = np.linalg.norm(np.diff(W, axis=0), axis=1); sd = np.concatenate([[0], np.cumsum(d_)]); n = int(sd[-1] / 6); P = np.stack([np.interp(np.linspace(0, sd[-1], n), sd, W[:, k]) for k in range(3)], 1)
    s = np.linspace(0, sd[-1], n); v = np.sqrt(np.maximum(2 * 19.0 * np.minimum(s, 330), 1.0)); v = np.sqrt(np.maximum(v.max() ** 2 - 2 * 9.81 * (P[:, 2] - 34) - 2 * .06 * 9.81 * np.maximum(s - 330, 0), 0))
    return dict(nazwa='Harpun', rodzaj='katapulta', P=P, v=v, belka=14.0, sklad=(60.0, 5, 9.0), skladow=1, zamknieta=False, opis=f'silnik liniowy 1,9 g na 330 m do {v.max():.0f} m/s, łuk r = 340 m, iglica 660 m; skład staje {P[np.argmax(v < 1), 2] if (v < 1).any() else P[-1, 2]:.0f} m nad wodą i spada tyłem')


KOPIEC = np.array(biegun(R_SR - 6, -8))              # kopiec „Spławu” na wyspie wschodniej: spiralna muszla 170 m
def splaw():
    """Wodna „Spław”: łodzie wyjeżdżają windą w kopcu, zjeżdżają rynną po spirali muszli i spadają 150 m do laguny parku; wracają kanałem."""
    f = np.linspace(0, 1, 60); k = math.radians(200) - f * math.radians(690); r = 30 + 112 * f ** 1.15; h = 172 - 96 * f ** 1.25; W = [(KOPIEC[0] + r_ * math.cos(a), KOPIEC[1] + r_ * math.sin(a), h_) for r_, a, h_ in zip(r, k, h)]
    p = np.array(W[-1]); t = np.array(W[-1]) - np.array(W[-2]); t = t[:2] / np.linalg.norm(t[:2]); cel = np.array(biegun(430, 4)); W += [(*(p[:2] + t * 60), 74), (*(.62 * p[:2] + .38 * cel + t * 50), 56), (*(.36 * p[:2] + .64 * cel + t * 20), 34), (*(.14 * p[:2] + .86 * cel), 21), (*cel, 17.0), (*(cel + (cel - p[:2]) / np.linalg.norm(cel - p[:2]) * 60), 16.5), biegun(455, -12, 16.5), biegun(535, -21, 16.5), biegun(612, -17, 16.5), (KOPIEC[0] - 70, KOPIEC[1] - 46, 34), (KOPIEC[0], KOPIEC[1] + 10, 110)]
    P = _krzywa(W, gladz=4); v = _jazda(P, 6, [(.61, 1.0, 5.0), (0.0, .05, 7.0)], opor=4e-4, tarcie=.035); return dict(nazwa='Spław', rodzaj='wodna', P=P, v=v, belka=16.0, sklad=(22.0, 1, 10.0), skladow=9, opis='rynna z wodą szeroka na 16 m, 690° spirali po kopcu-muszli, końcowy spadek 55 m pod 42° z pióropuszem wody')


_K = None
def kolejki():
    global _K
    if _K is None:
        _K = [sztorm(), ryba(), harpun(), splaw()]
        for q in _K: q['dl'] = float(np.linalg.norm(np.diff(q['P'], axis=0), axis=1).sum()); q['wys'] = float(q['P'][:, 2].max()); q['v_max'] = float(q['v'].max()); q['g'] = _przeciazenia(q['P'], q['v']) if q['rodzaj'] != 'katapulta' else np.array([0., 1 + q['v'].max() ** 2 / 340 / 9.81])
    return _K


def sklady_parku(t):
    """Położenia czoła składów kolejek parku w chwili t: {nazwa: (n × 3)}. „Harpun” jeździ tam i z powrotem."""
    W = {}
    for q in kolejki():
        P, v = q['P'], np.maximum(q['v'], 3.0); ds = q['dl'] / len(P); tt = np.concatenate([[0], np.cumsum(ds / v)]); T = tt[-1]
        if q['rodzaj'] == 'katapulta': i = np.argmax(q['v'] < 1) or len(P) - 1; tt = tt[:i + 1]; T = 2 * tt[-1] + 30; u = t % T; u = np.where(u < tt[-1], u, np.where(u < 2 * tt[-1], 2 * tt[-1] - u, 0)); W[q['nazwa']] = np.stack([np.interp(u, tt, P[:i + 1, k]) for k in range(3)], -1)[None]; continue
        u = (t + np.arange(q['skladow']) * T / q['skladow']) % T; W[q['nazwa']] = np.stack([np.interp(u, tt[:-1], P[:, k]) for k in range(3)], -1)
    return W


def atrakcje():
    """Pozostałe duże atrakcje: dict(nazwa, rodzaj, x, g, promien obrysu, wys, opis)."""
    A = []; d = lambda nazwa, rodzaj, p, promien, wys, opis, **k: A.append(dict(nazwa=nazwa, rodzaj=rodzaj, x=float(p[0]), g=float(p[1]), promien=promien, wys=wys, opis=opis, **k))
    d('Głębia', 'wieza_spadku', biegun(R_SR - 62, 207), 46.0, 580.0, 'wieża swobodnego spadku: wygięty trzon jak maszt „Grotu”, pierścień 96 miejsc spada 470 m, hamulec magnetyczny 3,5 g', spadek=470.0, pierscien=74.0)
    d('Ukwiał', 'karuzela', biegun(R_SR + 6, -104), 215.0, 330.0, 'karuzela łańcuchowa: kielich wjeżdża po trzonie na 300 m, 48 gondol na cięgnach 150 m odchyla się o 52°; krąg świateł Ø 410 m', ramie=95.0, ciegno=150.0, gondol=48, obroty=1 / 17.0)
    d('Kotwica', 'kolyska', biegun(R_SR + 4, 19), 150.0, 400.0, 'kołyska: dwa żebra łuku 400 m, ramię 310 m z pierścieniem 120 miejsc, wychył ±112°, na dole 3,6 g', ramie=310.0, wychyl=112.0, os=float(np.radians(19 + 90)))
    d('Sznur Pereł', 'perly', biegun(R_SR + 300, 237), 60.0, 1050.0, 'siedem szklanych kul widokowych na jednej linie: wjeżdżają jedna za drugą na 1050 m; nocą pionowy sznur świateł', kul=7)
    d('Brama', 'brama', (S[0], S[1] - R_SR - POL_SZER + 30), 150.0, 190.0, 'dwie rozchylone muszle 190 m nad mostem z plaży; aleja 60 m szerokości biegnie pod nimi w głąb wyspy')
    d('Muszla stacji', 'stacja', (S[0] + 90, S[1] + R_SR + 2), 270.0, 88.0, 'hala stacji „Prąd”: jeden płat dachu 520 × 150 m nad peronami wielkiej kolejki')
    d('Kopiec', 'kopiec', KOPIEC, 240.0, 178.0, 'spiralna muszla z tarasami i ogrodami, w środku winda łodzi „Spławu”')
    return A


def kontrola():
    """Odstępy między kolejkami parku, atrakcjami i wielką kolejką [m]."""
    import kolejka
    K = kolejki(); T = kolejka.tor()['P']; T = T[(np.hypot(T[:, 0] - S[0], T[:, 1] - S[1]) < 1700)]; W = {}; osie = {q['nazwa']: q['P'][::3] for q in K}; osie['Wielki Prąd'] = T[::2]; n = list(osie)
    for i, a in enumerate(n):
        for b in n[i + 1:]: D = np.linalg.norm(osie[a][:, None] - osie[b][None], axis=2); j = np.unravel_index(D.argmin(), D.shape); W[f'{a} – {b}'] = (round(float(D.min())), [round(float(q)) for q in osie[a][j[0]]])
    for q in atrakcje():
        if q['rodzaj'] in ('stacja', 'kopiec', 'brama'): continue
        for a in n: d = np.hypot(osie[a][:, 0] - q['x'], osie[a][:, 1] - q['g']) - q['promien']; m = (osie[a][:, 2] < q['wys'] + 20); W[f'{q["nazwa"]} – {a}'] = round(float(d[m].min())) if m.any() else None
    x, g = np.meshgrid(np.arange(S[0] - 1000, S[0] + 1000, 20.), np.arange(S[1] - 1000, S[1] + 1000, 20.)); m = lad(x, g) > 0; W['wyspy parku na dawnym lądzie albo plaży [komórek]'] = int((m & (U.lad(x, g) > -25)).sum()); W['powierzchnia wysp [ha]'] = float(m.sum() * 400 / 1e4)
    return W


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    for q in kolejki(): print(f'{q["nazwa"]:15} {q["rodzaj"]:12} dł. {q["dl"]:6.0f} m  wys. {q["wys"]:4.0f} m  v max {q["v_max"]:5.1f} m/s  g {q["g"].min():5.2f}…{q["g"].max():4.2f}  {q["opis"]}')
    for k, v in kontrola().items(): print(f'{k:60} {v}')
