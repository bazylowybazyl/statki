# CZOŁO „KLIF” · narzędzia: barwy, zarysy pięter, płaty ze zwrotem ustawianym wprost, zieleń, wieże, statki. Buduje na `siatki` (bufor
# i normalne) i `struna_bryly` (ściany z ramami). Zasada zwrotu: każdy płat dostaje kierunek, w który ma patrzeć, bo gra rysuje tylko
# przód ściany, a Blender obie strony.
import math
import numpy as np
import warsztat as w
import siatki as R
import struna_bryly as B
import zielen
import czolo_klif_wymiary as W
from siatki import K, V3
from barwy import KOSC, PORC, TYT, GRA, MOS, SAT

# ── Barwy ──
SZKLO_C = w.nowy_kolor('Klif • szkło promenad', (.020, .036, .047))            # ciemny, spokojny pas co trzeciego poziomu
BIEL = w.nowy_kolor('Klif • biel czoła', (.74, .70, .62))                    # czoła półek: najjaśniejsze, rysują bryłę z daleka
BIEL2 = w.nowy_kolor('Klif • biel tarasów', (.625, .585, .505))             # zwykłe tarasy: o ton ciemniejsze od gzymsów
KAMIEN = w.nowy_kolor('Klif • kamień', (.43, .40, .345))
CHODNIK = w.nowy_kolor('Klif • promenada', (.36, .335, .29))
JEZDNIA = w.nowy_kolor('Klif • jezdnia', (.085, .095, .11))
SPOD = w.nowy_kolor('Klif • spód półki', (.235, .235, .225))
LAS = tuple(w.nowy_kolor(f'Klif • las {i}', c) for i, c in enumerate(((.036, .086, .030), (.054, .112, .035), (.080, .132, .042), (.032, .072, .036), (.098, .134, .040))))
TRAWA = w.nowy_kolor('Klif • trawa', (.092, .172, .050))
TRAWA2 = w.nowy_kolor('Klif • łąka', (.140, .195, .062))
WODA = w.nowy_kolor('Klif • woda', (.012, .085, .11))
PIANA = w.nowy_kolor('Klif • kaskada', (.150, .205, .240), .85)              # świeci słabo: kaskadę ma być widać także w cieniu półki
PIANA2 = w.nowy_kolor('Klif • kaskada w głębi', (.068, .104, .128), .85)
CIEPLA = w.nowy_kolor('Klif • linia ciepła', (1.0, .60, .25), .81)
CICHA = w.nowy_kolor('Klif • linia cicha', (.42, .235, .092), .81)
DZIEN = w.nowy_kolor('Klif • linia dzienna', (.62, .80, 1.0), .85)
CYJAN = w.nowy_kolor('Klif • prowadzenie', (.08, .62, .80), 1.0)
WNETRZE = w.nowy_kolor('Klif • wnętrze', (.98, .60, .29), .61)
WNETRZE2 = w.nowy_kolor('Klif • wnętrze ciche', (.52, .305, .145), .61)
BLASK = w.nowy_kolor('Klif • blask sali', (1.0, .56, .21), .81)                # sklepienia sal: jaśniejsze od ściany w Słońcu, więc widać je z daleka
BLASK_Z = w.nowy_kolor('Klif • blask przystani', (.50, .74, 1.0), .85)
GARDLO = w.nowy_kolor('Klif • ceramika w świetle gardła', (1.0, .93, .82), .81)
WNETRZE3 = w.nowy_kolor('Klif • posadzka w świetle sal', (.34, .225, .125), .61)
CZERW = w.nowy_kolor('Klif • pozycyjne', (1.0, .05, .02), .81)
EKRAN = w.nowy_kolor('Klif • ekran w czuwaniu', (.018, .060, .086), .85)     # tablica świateł w spoczynku; obraz daje moduł propagandy
WNEKA = w.nowy_kolor('Klif • wnęka ekranu', (.016, .020, .026))


def los(*a):
    """Generator z ziarna: ta sama rzecz w tym samym miejscu przy każdej budowie."""
    return np.random.default_rng([abs(int(q)) + (7919 if q < 0 else 0) for q in a])


# ── Płaty ze zwrotem ──
def plat(P, m, ku, kat=30.0, zu=False, zv=False):
    """Siatka punktów P[u, v, 3], licem w stronę `ku`: wektor (dx, dy, dz) albo ('do', punkt) / ('od', punkt)."""
    P = np.asarray(P, float); a = P[1:, :-1] - P[:-1, :-1]; b = P[:-1, 1:] - P[:-1, :-1]; c = P[:-1, 1:] - P[1:, 1:]; d = P[1:, :-1] - P[1:, 1:]; n = np.cross(a, b) + np.cross(c, d)
    if isinstance(ku, tuple) and isinstance(ku[0], str): q = np.asarray(ku[1], float) - (P[:-1, :-1] + P[1:, 1:]) / 2; q = q if ku[0] == 'do' else -q
    else: q = np.broadcast_to(np.asarray(ku, float), n.shape)
    R.siec(P, m if callable(m) or isinstance(m, (np.ndarray, tuple)) else K(m), zu=zu, zv=zv, kat=kat, odwroc=float((n * q).sum()) < 0)


def czworokaty(Q, m, ku):
    """Luźne czworokąty Q[n, 4, 3], każdy osobno zwrócony ku `ku` (wektor albo tablica n × 3). m — barwa albo tablica n × 4."""
    Q = np.asarray(Q, float).reshape(-1, 4, 3)
    if not len(Q): return
    n = np.cross(Q[:, 1] - Q[:, 0], Q[:, 3] - Q[:, 0]) + np.cross(Q[:, 3] - Q[:, 2], Q[:, 1] - Q[:, 2]); zle = (n * np.broadcast_to(np.asarray(ku, float), n.shape)).sum(1) < 0; Q = Q.copy(); Q[zle] = Q[zle][:, ::-1]
    R.dodaj(Q.reshape(-1, 3), np.arange(4 * len(Q)).reshape(-1, 4), m if isinstance(m, np.ndarray) else K(m), None, 1)


def plat_barw(P, V, ku):
    """Płat z barwą zapisaną w punktach V[u, v, 4]: przejścia są gładkie, więc woda nie dzieli się na kafle."""
    P, V = np.asarray(P, float), np.asarray(V, float); nu, nv = P.shape[:2]; i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij'); i, j = i.ravel(), j.ravel(); f = np.stack([i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1], 1); p = P.reshape(-1, 3)
    n = np.cross(p[f[:, 2]] - p[f[:, 0]], p[f[:, 3]] - p[f[:, 1]]).sum(0)
    if n @ np.asarray(ku, float) < 0: f = f[:, ::-1]
    R.dodaj(p, f, V.reshape(-1, 4)[f], None, 60)


def skrzynki(P, D, m, faza=0.0, dol=False):
    """Wiele pudełek naraz: P[n, 3] środek spodu, D[n, 3] wymiary, opcjonalnie P[n, 4] z obrotem w czwartej kolumnie; `faza` — zwężenie wierzchu."""
    P, D = np.atleast_2d(np.asarray(P, float)), np.atleast_2d(np.asarray(D, float)); n = len(P)
    if not n: return
    if len(D) == 1: D = np.repeat(D, n, 0)
    a = P[:, 3] if P.shape[1] > 3 else np.zeros(n); c, s = np.cos(a), np.sin(a); v = []
    for h, f in ((0, 0), (1, faza)):
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            x, y = sx * (D[:, 0] / 2 - f), sy * (D[:, 1] / 2 - f); v.append(np.stack([P[:, 0] + x * c - y * s, P[:, 1] + x * s + y * c, P[:, 2] + h * D[:, 2]], 1))
    v = np.stack(v, 1); f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)] + ([(3, 2, 1, 0)] if dol else []); F = np.concatenate([np.array(f) + 8 * i for i in range(n)])
    b = K(m) if not isinstance(m, np.ndarray) else np.repeat(m, len(f), 0); R.dodaj(v.reshape(-1, 3), F, b, None, 1)


def pret(a, b, r, m, n=5): R.rura([a, b], r, m, n, (False, False))


# ── Zarysy pięter ──
def uprosc(P, tol, maks):
    """Łamana bez punktów, które odstają mniej niż `tol`; odcinki nie dłuższe niż `maks`."""
    P = np.asarray(P, float); zost = np.zeros(len(P), bool); zost[[0, -1]] = True; stos = [(0, len(P) - 1)]
    while stos:
        i, j = stos.pop()
        if j - i < 2: continue
        d = P[j] - P[i]; dl = np.hypot(*d); q = P[i + 1:j] - P[i]; o = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / dl if dl > 1e-6 else np.hypot(q[:, 0], q[:, 1]); k = int(o.argmax())
        if o[k] > tol or dl > maks: k = k if o[k] > tol else (j - i) // 2 - 1; zost[i + 1 + k] = True; stos += [(i, i + 1 + k), (i + 1 + k, j)]
    return np.nonzero(zost)[0]


def probki_y(a, b, ra=420.0, rb=420.0, krok=24.0):
    """Punkty y gęste przy zaokrąglonych końcach."""
    k = 1 - np.cos(np.linspace(0, math.pi / 2, 10)); ra, rb = min(ra, (b - a) / 2), min(rb, (b - a) / 2); s = np.linspace(a + ra, b - rb, max(2, int((b - a - ra - rb) / krok) + 2)); return np.unique(np.concatenate([a + ra * k, s, b - rb * k[::-1]]))


def normalne(P):
    """Normalne na zewnątrz zarysu (x, y) klifu: ku −x; skrócone na załamaniach, żeby odsunięcie nie strzelało."""
    P = np.asarray(P, float); d = np.diff(P, axis=0); d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-9)[:, None]; n = np.stack([-d[:, 1], d[:, 0]], 1); a = np.concatenate([n[:1], n]); b = np.concatenate([n, n[-1:]]); s = a + b
    return s / np.maximum((s * s).sum(1), .8)[:, None] * 2


def pion(P, z): return np.concatenate([np.asarray(P, float), np.broadcast_to(np.asarray(z, float).reshape(-1, 1), (len(P), 1))], 1)


# ── Zieleń ──
def kepy(P, r, ziarno=1, wys=.62, barwy=LAS, gesto=False):
    """Kępy koron: nierówne kopuły po 15 trójkątów (`gesto` — po 25, do kadrów z bliska). P[n, 3] środki przy ziemi, r — promienie.
    Jedna kępa to grupa kilkunastu drzew."""
    P = np.asarray(P, float).reshape(-1, 3); ile = len(P)
    if not ile: return
    r = np.broadcast_to(np.asarray(r, float), (ile,)); g = los(ziarno, ile); n = 5; a0 = g.random(ile) * 6.28; v = []; war = ((-.2, .94), (.28, 1.0), (.72, .62)) if gesto else ((-.2, .96), (.48, .90))
    for k, (h, q) in enumerate(war):
        for i in range(n): a = a0 + 2 * math.pi * (i + .5 * (k % 2)) / n; q_ = r * q * (.76 + .48 * g.random(ile)); v.append(np.stack([P[:, 0] + np.cos(a) * q_, P[:, 1] + np.sin(a) * q_, P[:, 2] + r * wys * h * (.8 + .4 * g.random(ile))], 1))
    v.append(np.stack([P[:, 0], P[:, 1], P[:, 2] + r * wys * (.85 + .3 * g.random(ile))], 1)); v = np.stack(v, 1); f, ton = [], []; L = len(war)
    for i in range(n):
        j = (i + 1) % n
        for k in range(L - 1): f.append((k * n + i, k * n + j, k * n + n + j, k * n + n + i)); ton.append((.74, 1.0)[k])
        f.append(((L - 1) * n + i, (L - 1) * n + j, L * n, -1)); ton.append(1.24)
    f = np.array(f); m = L * n + 1; F = np.concatenate([np.where(f >= 0, f + m * i, -1) for i in range(ile)]); b = np.array([K(barwy[i], j) for i, j in zip(g.integers(0, len(barwy), ile), .75 + .6 * g.random(ile))])
    c = np.repeat(b, len(f), 0); c[:, :3] *= np.tile(ton, ile)[:, None]
    with zielen.bryly(): R.dodaj(v.reshape(-1, 3), F, c, None, 50)
    k = np.repeat(np.arange(ile), np.clip(np.round((r / 11.0) ** 1.2), 1, 4).astype(int)); m_ = len(k); a = g.uniform(0, 6.283, m_); d = r[k] * .75 * np.sqrt(g.random(m_)); rr = np.clip(r[k] * g.uniform(.32, .5, m_), 5.5, 13)
    zielen.drzewa(P[k, 0] + d * np.cos(a), P[k, 1] + d * np.sin(a), P[k, 2], rr, np.clip(rr * g.uniform(1.8, 2.8, m_), 12, 32), 'taras')


def runo(A, B_, wys, ziarno, komorka=70.0, rzedy=(0, .03, .34, .68, .97), jest=None, barwy=LAS):
    """Zwarty las jako pofalowany baldachim między liniami A i B_ (n × 3, od krawędzi tarasu w głąb): na brzegu ściana zieleni, dalej
    nierówne korony. `jest`(y) → maska komórek; przerwy to polany. Dużo gęstszy od kęp przy tej samej liczbie trójkątów. Wierzchołki co
    drugi wysokie i jasne albo niskie i ciemne, z gładkim przejściem: czyta się jak korony drzew i cień między nimi, a nie jak pognieciona płachta."""
    A, B_ = np.asarray(A, float), np.asarray(B_, float); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff((A + B_) / 2, axis=0), axis=1))]); n = max(2, int(d[-1] / komorka)); t = np.linspace(0, d[-1], n + 1); g = los(ziarno, n); I = lambda q: np.stack([np.interp(t, d, q[:, k]) for k in range(3)], 1); a, b = I(A), I(B_); r = np.asarray(rzedy, float); m = len(r)
    u = r[None] + np.where((r > .1) & (r < .9), g.uniform(-.09, .09, (n + 1, m)), 0); szach = (np.add.outer(np.arange(n + 1), np.arange(m)) % 2).astype(float); kor = np.clip(szach * .62 + g.uniform(0, .5, (n + 1, m)), 0, 1.1); h = wys * (.42 + 1.05 * kor); h[:, 0] = 0; h[:, -1] *= .55; P = a[:, None] * (1 - u[..., None]) + b[:, None] * u[..., None]; P[..., 2] += h; P[:, 1:, 1] += g.uniform(-.22, .22, (n + 1, m - 1)) * min(komorka, 60)
    ok = np.ones(n, bool) if jest is None else np.asarray(jest((a[1:, 1] + a[:-1, 1]) / 2), bool)
    # Runo zostaje w grze jako zwarty podszyt, a korony ponad nim stawiają prawdziwe drzewa: rzadko na tarasach daleko od toru.
    i = np.nonzero(ok)[0]; i = np.repeat(i, 3 if wys < 21 else 1 if komorka > 100 else 2); q = g.random(len(i))[:, None]; e = g.uniform(.14, .86, len(i))[:, None]; S = (a[i] * (1 - q) + a[i + 1] * q) * (1 - e) + (b[i] * (1 - q) + b[i + 1] * q) * e; hh = wys * g.uniform(1.15, 1.9, len(i))
    zielen.drzewa(S[:, 0], S[:, 1], S[:, 2], hh * g.uniform(.34, .50, len(i)), hh, 'taras', None, 0)
    kt = np.array([K(q) for q in barwy])[g.integers(0, len(barwy), (n + 1, m))]; kt = (kt + np.roll(kt, 1, 0)) / 2; ton = .52 + .78 * kor; ton[:, 0] = .46; kt[..., :3] *= ton[..., None]
    for i0, i1 in odcinki_prawdy(ok):
        Q = P[i0:i1 + 1].copy(); Q[0, :, 2] = Q[-1, :, 2] = np.minimum(Q[0, :, 2], a[0, 2] + wys * .3); plat_barw(Q, kt[i0:i1 + 1], (-.4, 0, 1))
        for e, ku in ((0, -1), (-1, 1)): q = Q[e]; dol = q.copy(); dol[:, 2] = a[0, 2]; plat(np.stack([q, dol], 1), barwy[0], (0, ku, 0), 60)


def zwis(P, n2, z, gest, ziarno, komorka=60.0, gl=(20, 70), od=2.5, cienki=False):
    """Wiszące ogrody: zielona firana przez krawędź tarasu. P[n, 2] zarys, n2 normalne, `gest` — funkcja(y) → 0…1, ile zieleni;
    dolny brzeg strzępi się na języki różnej długości i ciemnieje ku dołowi, środek jest wypukły. `cienki` — bez środkowego rzędu, za to przy
    tej samej liczbie trójkątów dwa razy gęściej (dla zwisów oglądanych z daleka)."""
    P = np.asarray(P, float); g = los(ziarno, len(P)); d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))]); n = max(2, int(d[-1] / komorka)); t = np.linspace(0, d[-1], n + 1); I = lambda q: np.stack([np.interp(t, d, q[:, k]) for k in (0, 1)], 1); p, m = I(P), I(n2); ile = gest(p[:, 1]); h = np.where(ile > 0, gl[0] + (gl[1] - gl[0]) * np.clip(ile, 0, 1) * (.72 + .30 * np.sin(p[:, 1] / 37.0 + z)) * g.uniform(.62, 1.1, n + 1), 0)
    ok = (h[1:] > 0) | (h[:-1] > 0); h = np.where(h > 0, h * g.uniform(.45, 1.2, n + 1), 3.0); q = lambda o, z_: pion(p + m * np.asarray(o, float).reshape(-1, 1), z_); A, S, D = q(np.full(n + 1, od - 1), np.full(n + 1, z + 4.0)), q(od + 5 + g.uniform(-2, 5, n + 1), z - h * .42), q(np.full(n + 1, od), z - h); kt = np.array([K(m) for m in LAS])[g.integers(0, len(LAS), n + 1)]; rz = [A, D] if cienki else [A, S, D]; V = np.repeat(kt[:, None], len(rz), 1); V[..., :3] *= (g.uniform(.75, 1.25, (n + 1, len(rz))) * ((1.25, .55) if cienki else (1.25, 1.0, .5)))[..., None]
    for a, b in odcinki_prawdy(ok): plat_barw(np.stack(rz, 1)[a:b + 1], V[a:b + 1], (-1, 0, .2))


def odcinki_prawdy(m):
    """Zakresy (od, do) kolejnych prawdziwych wartości."""
    m = np.concatenate([[False], np.asarray(m, bool), [False]]); d = np.nonzero(m[1:] != m[:-1])[0]; return list(zip(d[::2], d[1::2]))


# ── Wieże ──
def wieza(x, y, z, h, r, ziarno=1, n=8, iglica=True, m=BIEL):
    """Smukły wieżowiec: szkło między porcelanowymi żebrami, talia i korona; h ujemne — wisi pod półką."""
    g = los(ziarno, x, y); s = 1 if h > 0 else -1; h = abs(h); a0 = g.random() * 6.28; k = np.array([(0, 1.12), (.04, 1.0), (.34, .86 + .1 * g.random()), (.70, .92 + .1 * g.random()), (.94, .74), (1.0, .52)]); a = a0 + 2 * math.pi * np.arange(2 * n) / (2 * n)
    a = a + np.where(np.arange(2 * n) % 2, .5, -.5) * (math.pi / n) * .52; P = np.array([np.stack([x + r * q * np.cos(a), y + r * q * np.sin(a) * .82, np.full(2 * n, z + s * h * t)], 1) for t, q in k])
    plat(P, lambda i, j: K(m if j % 2 else w.glazing) if i else K(KAMIEN), ('od', (x, y, z + s * h / 2)), 20, zv=True); B.czapka(P[-1], CICHA if s < 0 else CHODNIK, V3(0, 0, s))
    if iglica: q = P[-1].mean(0); R.toczenie(q, (0, 0, s), [(0, r * .14, m), (h * .06, r * .07, m), (h * .20, r * .012, GRA)], m, 5); R.toczenie(q + V3(0, 0, s * h * .20), (0, 0, s), [(0, .5, CZERW), (3, 3.2, CZERW), (8, .5, CZERW)], CZERW, 5)


# ── Mały statek ──
def statek(x, y, z, dl, kier, ziarno=1):
    """Kurier albo jacht na podejściu i w doku: klin kadłuba, kabina, żar dysz. `kier` — kąt dziobu od +X [rad]."""
    g = los(ziarno, dl); c, s = math.cos(kier), math.sin(kier); T = np.array([(c, -s, 0), (s, c, 0), (0, 0, 1)]); m = (BIEL, SAT, KOSC, TYT)[g.integers(0, 4)]; P = []
    for t, b, h, u in ((-.50, .09, .055, .02), (-.42, .15, .085, .02), (-.05, .13, .080, .0), (.28, .075, .055, -.005), (.50, .012, .012, -.012)): P.append([(t, b, u), (t, b * .55, u + h * .8), (t, -b * .55, u + h * .8), (t, -b, u), (t, -b * .5, u - h * .7), (t, b * .5, u - h * .7)])
    P = np.array(P) * dl @ T.T + (x, y, z); plat(P, lambda i, j: K(w.glazing if j == 1 and i in (1, 2) else m, 1.0 if j < 3 else .6), ('od', (x, y, z)), 30, zv=True); B.czapka(P[0], DZIEN, -T[:, 0]); B.czapka(P[-1], m, T[:, 0])
    for q in (-1, 1): sk = np.array([(-.44, q * .10, .02), (-.18, q * .10, .02), (-.34, q * .30, .035), (-.46, q * .31, .035)]) * dl @ T.T + (x, y, z); czworokaty([sk, sk + V3(0, 0, -.02 * dl)], m, np.array([(0, 0, 1.0), (0, 0, -1.0)]))


def odbij_y(od, y):
    """Odbija względem płaszczyzny y wszystko, co trafiło do bufora od kawałka nr `od`: napisy na odbitym czole mają się czytać."""
    for i in range(od, len(R.B.v)):
        v, f, c, n = R.B.v[i].copy(), R.B.f[i], R.B.c[i], R.B.n[i]; v[:, 1] = 2 * y - v[:, 1]; R.B.v[i] = v; t = f[:, 3] < 0; q = np.where(t[:, None], [2, 1, 0, 3], [3, 2, 1, 0]); w_ = np.arange(len(f))[:, None]; R.B.f[i], R.B.c[i] = f[w_, q], c[w_, q]; m = n[w_, q].copy(); m[..., 1] *= -1; R.B.n[i] = m


# ── Zamknięcie części ──
STRONA = 1                                           # −1: czoło odbite (wyjście z miasta A); ustawia `czolo_klif.zbuduj`


def zamknij(nazwa, **pola):
    if STRONA < 0: B.lustro_x()
    return R.czesc(nazwa, 'czolo', **pola)
