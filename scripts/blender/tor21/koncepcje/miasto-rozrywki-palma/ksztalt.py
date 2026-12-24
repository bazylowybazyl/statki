# MIASTO ROZRYWKI · PALMA, nowy kształt (2026-12-23). Czysty numpy, bez bpy. Zastępuje w uklad.py blok „Palma: wachlarz basenów” i zależne
# (morze, nasyp, lad, wzgorza, wysokosc, piasek); wstaw() podmienia je w miejscu, więc reszta miasta działa bez zmian.
#
# Pomysł: liście i woda między nimi opadają razem, jak prawdziwe liście palmy. Zatoka nr j leży między liściem j − 1 a j. Przy pniu jej lustro jest
# j · 80 m nad laguną (jak dotąd), a ku końcom liści schodzi do morza progami po 80 m: każdy próg to łukowy wodospad od liścia do liścia.
# Liść niesie wodę zatoki za sobą, więc od strony kanału dalej jest tarasowym murem. Ostatnia ćwiartka każdego liścia to niska wyspa w głębokim
# morzu. Pień to Wodne Schody: osiem progów na wprost gracza. Falochron: cztery osobne wyspy na łuku.
import math
import numpy as np
import uklad as U

U_SZCZYT = 2480.0                                    # wyspa hotelu „Grot i Fok” na osi, bez zmian
N_LISCI, DH = 8, 80.0                                # pary liści i wysokość progu, bez zmian
U_PNIA = [-1960., -1530., -1110., -700., -300., 90., 470., 840.]            # gdzie liść wychodzi z pnia (u na osi palmy)
KAT_LISCIA = [135., 117.5, 100.5, 84., 68., 52.5, 37.5, 22.5]                # kierunek czubka od osi [°]
R_CZUBKA = [2400., 2480., 2530., 2550., 2550., 2530., 2490., 2430.]         # promień czubka od środka palmy
H_PLAZY = U.H_WODY + 9.0                             # wierzch niskiej części liścia
PLAZA = 34.0                                         # plaża albo stopa tarasów dookoła liścia: brzeg wody leży tyle za krawędzią liścia
SPAD, WYGIECIE = .78, 2.0                            # do którego miejsca liścia sięgają progi i jak bardzo liść jest wygięty (1 — równo pochylony)
LUK_PROGU = .24                                      # wygięcie wodospadu ku morzu (udział szerokości zatoki)
POLOWA_PNIA = [(-4760., 156.), (-4300., 100.), (-2300., 104.), (900., 104.), (2050., 104.)]         # pień: (u, pół szerokości wierzchu)
R_FALOCHRONU, SZER_FALOCHRONU = 2980.0, 125.0        # oś i największe pół szerokości: średnica 6,2 km jak dotąd
WYSPY_FALOCHRONU = [(-121., -71.), (-62., -13.), (13., 62.), (71., 121.)]    # kąty wysp łuku od osi; przerwy 9° = 470 m, za szczytem 26°
R_ZATOKI = 3380.0                                    # morze wokół palmy, wcięte we wzgórza
DNO_STROME = 5.0                                     # między liśćmi brzeg opada stromo: `lad` rośnie w głąb tyle razy szybciej, więc woda jest ciemna
LISCIE = [(i, s) for i in range(N_LISCI) for s in (-1, 1)]


def gladko(a, b, x): q = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return q * q * (3 - 2 * q)


# ── Oś liścia w układzie palmy (u, v), strona +1 ──
_OS = {}
def os_uv(i, n=44):
    """Punkty (u, v) osi od pnia po czubek co stały odcinek i droga."""
    if (i, n) not in _OS:
        k = math.radians(KAT_LISCIA[i]); a, c = np.array([U_PNIA[i], 0.]), R_CZUBKA[i] * np.array([math.cos(k), math.sin(k)]); L = np.linalg.norm(c - a); m = math.atan2(c[1], c[0] - a[0]) - math.radians(30 - 1.2 * i); b = a + .52 * L * np.array([math.cos(m), math.sin(m)])
        t = np.linspace(0, 1, 400)[:, None]; q = (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c; d = np.concatenate([[0], np.linalg.norm(np.diff(q, axis=0), axis=1).cumsum()]); s = np.linspace(0, d[-1], n); _OS[i, n] = np.stack([np.interp(s, d, q[:, j]) for j in (0, 1)], 1), s
    return _OS[i, n]


def dlugosc(i): return float(os_uv(i)[1][-1])
def szer(i, s):
    """Pół szerokości wierzchu liścia: wąski ogonek, najszerszy za połową, węższy koniec."""
    t = np.asarray(s, float) / dlugosc(i); w = 1 - .05 * max(0, i - 4); return w * (74 + 54 * gladko(0, .62, t) - 24 * gladko(.72, 1, t))


def progi(j):
    """Gdzie zatoka j (a z nią liść j − 1) schodzi z poziomu k na k − 1, dla k = 1 … j: udział długości liścia, malejąco."""
    k = np.arange(1, j + 1); return SPAD * (1 - (k - .5) / j) ** (1 / WYGIECIE)


def poziom_zatoki(j, t):
    """Numer lustra zatoki j w miejscu t (udział długości liścia)."""
    j = np.asarray(j); return np.clip(np.floor(j * (1 - np.clip(np.asarray(t, float) / SPAD, 0, 1) ** WYGIECIE) + .5), 0, j).astype(int)


def na_lisciu(u, v, i):
    """Współrzędne liścia: droga wzdłuż osi (za czubkiem i przed pniem liczona dalej po stycznej) i bok (dodatni ku podstawie palmy)."""
    Q, s = os_uv(i); ost = len(Q) - 2; b2, S, W = np.full(u.shape, 1e18), np.zeros(u.shape), np.zeros(u.shape)
    for j in range(ost + 1):
        p, q = Q[j], Q[j + 1]; e = q - p; l = math.hypot(*e); e = e / l; x, y = u - p[0], v - p[1]; t = x * e[0] + y * e[1]; w = y * e[0] - x * e[1]; tk = np.clip(t, 0 if j else -1e9, l if j < ost else 1e9); d = (t - tk) ** 2 + w * w; n = d < b2; b2 = np.where(n, d, b2); S = np.where(n, s[j] + tk, S); W = np.where(n, np.copysign(np.sqrt(d), w), W)
    return S, W


def poczatek_pnia(k): return U_PNIA[k - 1] - 190.0    # czoło progu k na pniu, tuż przed liściem k − 1
def poziom_pnia(u): return sum((np.asarray(u, float) > poczatek_pnia(k)).astype(int) for k in range(1, N_LISCI + 1))
def pol_pnia(u): return np.interp(u, [p[0] for p in POLOWA_PNIA], [p[1] for p in POLOWA_PNIA])


SZCZYT_A, SZCZYT_B = 236., 214.                      # wierzch wyspy hotelu: półosie wzdłuż i w poprzek osi
def od_grani(u, a):
    """Metry na zewnątrz wierzchu pnia i wyspy szczytu (a = |v|); ujemne na nich."""
    return -np.maximum(pol_pnia(u) - np.hypot(a, np.maximum(u - U_SZCZYT, 0)), U.elipsa(u, a, (U_SZCZYT, 0.), SZCZYT_A, SZCZYT_B))


def opisz(u, v):
    """Wszystko o punktach palmy w jednym przebiegu. u, v — tablice o tym samym kształcie. Zwraca słownik:
    brzeg    metry od linii wody: dodatnie na lądzie (liść z plażą, pień, szczyt), bez falochronu
    lisc     numer liścia albo −1 (pień, szczyt, woda);  bok, droga — współrzędne najbliższego liścia;  t — udział długości
    j, pole  numer zatoki i jej gładkie pole wysokości: lustro ma numer floor(pole), próg biegnie po pole = 1, 2 …
    woda     numer lustra wody w tym miejscu, gdyby lądu nie było;  wierzch — numer poziomu lądu
    plaza    prawda na pasie między krawędzią lądu a wodą"""
    u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); a = np.abs(v); n = u.shape; S, W, R = (np.empty((N_LISCI, *n)) for _ in range(3)); L = np.array([dlugosc(i) for i in range(N_LISCI)]).reshape(-1, *[1] * len(n))
    for i in range(N_LISCI): S[i], W[i] = na_lisciu(u, a, i); R[i] = szer(i, np.clip(S[i], 0, L[i]))
    T = S / L; kon = L - R; D = R - np.hypot(np.maximum(S - kon, 0), W); D = np.where(S < 0, np.minimum(D, S + R * .5), D); ii = D.argmax(0); wez = lambda q, k: np.take_along_axis(q, k[None], 0)[0]; d_l, t, bok, dr = (wez(q, ii) for q in (D, T, W, S))
    # Zatoka: między którymi liśćmi; f — położenie w poprzek od krawędzi do krawędzi; progi wyginają się ku morzu.
    j = (W < 0).sum(0); p, q = np.clip(j - 1, 0, 7), np.clip(j, 0, 7); ta, tb = wez(T, p), wez(T, q); da = np.maximum(np.abs(wez(W, p)) - wez(R, p) - 8, 0); g = od_grani(u, a); db = np.where(j < 8, np.maximum(np.abs(wez(W, q)) - wez(R, q) - 8, 0), np.maximum(g, 0)); f = da / np.maximum(da + db, 1)
    tz = np.where(j < 8, ta * (1 - f) + tb * f, ta) - LUK_PROGU * (da + db) / 2400 * 4 * f * (1 - f) * (j < 8); pole = np.where(j > 0, j * (1 - np.clip(tz / SPAD, 0, 1) ** WYGIECIE) + .5, .5)
    # Za ostatnią parą liści woda schodzi progami także od grani ku bokom: turkusowe tarasy wokół szczytu.
    r = np.hypot(u - U_SZCZYT, a) + 1; zas = 440 - 120 * gladko(.05, .85, (u - U_SZCZYT) / r); gz = np.maximum(g, 0); x = gz / np.minimum(np.maximum(da + gz, 1) * .92, zas) * (1 + .75 * (U.fbm(u / 210 + 5, a / 210, 2, 31) - .5) * gladko(0, 60, gz)); gr = 8.9 * np.clip(1 - x, 0, 1) ** 1.45; pole = np.where(j == 8, np.maximum(pole, np.where(u > 700, gr, -9)), pole); woda = np.clip(np.floor(pole), 0, 8).astype(int)
    na, na_p = d_l > 0, g < 0; tl = poziom_zatoki(ii + 1, t); tp = poziom_pnia(u); wie = np.where(na, np.maximum(tl, np.where(na_p, tp, 0)), np.where(na_p, np.maximum(tp, woda), woda))
    return dict(brzeg=np.maximum(d_l, -g) + PLAZA, lisc=np.where(na & ~(na_p & (tp >= tl)), ii, -1), krawedz=d_l, bok=bok, droga=dr, t=t, pole=pole, woda=woda, j=j, wierzch=wie, plaza=~na & ~na_p, grani=-g)


def falochron(u, v):
    """Cztery wyspy łuku: najszersze pośrodku, końce zaokrąglone, przerwy z głęboką wodą."""
    u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); r, k = np.hypot(u, v), np.degrees(np.arctan2(v, u)); w = np.full(u.shape, -1e4); m = np.abs(r - R_FALOCHRONU) < 1500
    if not m.any(): return w
    q = np.full(int(m.sum()), -1e4); r, k = r[m], k[m]
    for a, b in WYSPY_FALOCHRONU: c = np.clip(k, a + 2, b - 2); s = SZER_FALOCHRONU * (.70 + .30 * np.sin(np.pi * np.clip((c - a) / (b - a), 0, 1))); q = np.maximum(q, s - np.hypot(r - R_FALOCHRONU, np.radians(k - c) * R_FALOCHRONU))
    w[m] = q; return w


NERW, ODSTEP = 21.0, 34.0                            # pół szerokości basenu na liściu; odstęp basenu od progów
def nerw(o):
    """Metry w głąb basenu, który biegnie środkiem liścia (dodatnie w wodzie); basen ma na każdym poziomie jedno lustro."""
    i = np.maximum(o['lisc'], 0); L = np.array([dlugosc(q) for q in range(N_LISCI)])[i]; d = np.full(o['t'].shape, 1e4)
    for q in range(N_LISCI):
        m = o['lisc'] == q
        if m.any(): d[m] = np.abs(o['t'][m][:, None] - np.concatenate([progi(q + 1), [0.0, .985]])[None]).min(1) * dlugosc(q)
    return np.where((o['lisc'] >= 0) & (o['grani'] < -30), np.minimum(NERW - np.abs(o['bok']), d - ODSTEP), -1e4)


# ═══ Te same nazwy co w uklad.py ═══════════════════════════════════════════════════════════════════════════════════════
def lisc(i, strona, n=26):
    """Oś liścia od pnia po czubek → (punkty (x, g), pół szerokości wierzchu, udział długości)."""
    Q, s = os_uv(i, n); return np.stack(U.osiowo(Q[:, 0], strona * Q[:, 1]), 1), szer(i, s), s / s[-1]


def _w(u, v): u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); return u, v, (np.hypot(u, v) < 3200) & (u > -2400)
def poziom(u, v):
    """Numer lustra wody w punkcie osi palmy: 0 — morze, 1 … 8 — zatoki między liśćmi."""
    u, v, m = _w(u, v); k = np.zeros(u.shape, int)
    if m.any(): k[m] = opisz(u[m], v[m])['woda']
    return k


def h_basenu(k): return U.H_WODY + DH * np.asarray(k, float)
def h_pietra(k): k = np.asarray(k, float); return np.where(k > 0, h_basenu(k) + 8, H_PLAZY)
def h_grzbietu(u): k = poziom_pnia(u); return np.where(k > 0, h_pietra(k), U.H_BULWARU + 6)


def w_palmie(x, g):
    """Metry w głąb zatoki palmy (dodatnie w środku, także na liściach); wysokość lustra daje `wysokosc` albo `poziom`."""
    u, v = U.w_osi(x, g); return R_ZATOKI - np.hypot(u, v)


def palma_lad(x, g):
    w = np.full(np.shape(x), -1e9); u, v = U.w_osi(x, g); m = np.hypot(u, v) < 6300
    if m.any():
        a, b = u[m], v[m]; q = np.maximum(pol_pnia(a) + PLAZA - np.hypot(b, np.maximum(-4760 - a, 0) + np.maximum(a - 2480, 0)), falochron(a, b)); z = (np.hypot(a, b) < 3400) & (a > -2700)
        if z.any(): q[z] = np.maximum(q[z], opisz(a[z], b[z])['brzeg'])
        w[m] = q
    return w


def nasyp(x, g): return np.zeros(np.shape(x))         # skarpy pod falochronem już nie ma: łuk leży nisko na wodzie


_morze = U.morze
def morze(x, g):
    """Jak dotąd, a wokół palmy zatoka wcięta we wzgórza."""
    q = _morze(x, g); w = w_palmie(x, g); u, _ = U.w_osi(x, g); fal = 460 * (U.fbm(x / 900 + 2.1, g / 900, 3, 21) - .5); z = np.where((w > -900) & (u > -2600), np.minimum(w + fal, -U.zapad(x, g) - U.ZAPORA), -1e4); return np.where(z > -900, U.miekko_max(q, z, 220.0), q)


def lad(x, g):
    """Metry od linii brzegu: dodatnie na lądzie. Między liśćmi dno opada DNO_STROME razy szybciej, więc woda jest tam głęboka i ciemna."""
    m = np.maximum(np.maximum(-morze(x, g), palma_lad(x, g)), np.maximum(U.atole(x, g), U.elipsa(x, g, U.PERLA, 390, 330, .4))); q = gladko(-60, 300, w_palmie(x, g)); return np.where(m < 0, m * (1 - q) + q * np.minimum(m, np.maximum(m * DNO_STROME, -480)), m)


def wzgorza(x, g):
    """Jak dotąd, a przy zatoce palmy stok zaczyna się od jej brzegu: zielony amfiteatr za wachlarzem."""
    st = U.brzeg_gor(x) + 240; sz = 2300 + 500 * gladko(20000, 23000, x); q = gladko(0, 1, (g - st) / sz); odp = -w_palmie(x, g) - 460 * (U.fbm(x / 900 + 2.1, g / 900, 3, 21) - .5); granica = np.where(odp < 2600, np.maximum(odp - 60, 0) * .80, 1e4); obw = gladko(-900, 1500, x - .15 * (g - 7000)) * (1 - gladko(35200, 37500, x)); zeb = 1 - np.abs(2 * U.fbm(x / 1500 + 3.1, g / 2600, 4, 5) - 1)
    szcz = 560 + 800 * U.fbm(x / 2600, x * 0 + .3, 3, 9) + 330 * np.exp(-((x - U.PALMA[0] - 900) / 3600) ** 2) - 260 * gladko(20500, 24000, x); dr = 70 * (U.fbm(x / 330, g / 330, 4, 8) - .5) + 26 * (U.fbm(x / 90, g / 90, 3, 9) - .5); return np.maximum(np.minimum(obw * q * (szcz * (.50 + .66 * zeb ** 1.5) * (1 - .45 * gladko(10700, 11700, g)) + dr), granica), 0)


def wysokosc_gruntu(x, g):
    """Grunt i morze bez pięter palmy: pod osobne bryły liści."""
    L = lad(x, g); wz = wzgorza(x, g); P_ = palma_lad(x, g) > 0; h = np.where(L > 0, U.H_WODY + 1.0 + 7.0 * gladko(0, 95, L) + 5 * gladko(95, 400, L), U.H_WODY) + np.where((L > 120) & ~P_, wz * gladko(120, 420, L), 0)
    q = U.zapad_q(x, g); d = U.zapad(x, g) > 0; z = np.full(np.shape(x), U.H_BULWARU + 4)
    for (q0, h1) in U.PIETRA: z = np.where(q < q0 - .004, h1, z)
    h = np.where(d, z, h); uk, vk = U.w_osi(x, g, U.KOLO['s']); dol = U.KOLO['h'] - np.sqrt(np.maximum((U.KOLO['r'] + 240) ** 2 - vk ** 2, 0)); row = (np.abs(uk) < 190) & d & (np.abs(vk) < U.KOLO['r'] + 220); return np.where(row, np.minimum(h, np.maximum(dol, U.H_DNA)), h)


def wysokosc(x, g):
    """Wierzch wszystkiego: grunt, lustra zatok, liście, pień i szczyt."""
    h = np.array(wysokosc_gruntu(x, g)); u, v = U.w_osi(x, g); u, v, m = _w(u, v)
    if m.any(): o = opisz(u[m], v[m]); h[m] = np.where(o['brzeg'] <= 0, h_basenu(o['woda']), np.where(o['plaza'], np.where(o['woda'] > 0, h_basenu(o['woda']) + 4, h[m]), np.where(o['wierzch'] > 0, h_pietra(o['wierzch']), h[m]))) + np.where(nerw(o) > 0, .4, 0)
    return h


_piasek = U.piasek
def piasek(x, g): p = palma_lad(x, g); return np.where(p > -200, np.where(p > falochron(*U.w_osi(x, g)) + .01, PLAZA - 4, 40.0), _piasek(x, g))


NAZWY = ('N_LISCI', 'DH', 'KAT_LISCIA', 'LISCIE', 'R_FALOCHRONU', 'SZER_FALOCHRONU', 'lisc', 'poziom', 'h_basenu', 'h_grzbietu', 'w_palmie', 'palma_lad', 'nasyp', 'morze', 'lad', 'wzgorza', 'wysokosc', 'piasek')
def wstaw():
    """Podmienia palmę w module uklad. Suma kontrolna map liczy się wtedy z tego pliku."""
    for n in NAZWY: setattr(U, n, globals()[n])
    U.__file__ = __file__; return U
