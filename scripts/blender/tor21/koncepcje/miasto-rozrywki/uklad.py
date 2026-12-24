# MIASTO ROZRYWKI „PALMA NOVA” · układ: jedno źródło kształtów dla planu, przekroju, podglądu i bryły. Czysty numpy, bez bpy.
# Obok, też bez bpy: kolejka.py (wielka kolejka), park.py (park rozrywki), swiatla.py (podłogi świetlne i hologramy).
# Umowa dla modelarzy i kodu gry: docs/nowa-gra/KONTRAKT-miasto-rozrywki.md. Liczby zmieniaj tutaj, potem w kontrakcie (tabele wypisuje `python plan.py tabele`).
# Osie jak w `przyroda`: x — metry po łuku od Korony zespołu 13 (koniec rampy), g — metry od krawędzi tarasu przy kanale (y = −2160 − g),
# h — metry nad płaską częścią tarasu (z = −419 + h).
import math
import numpy as np

H_WODY = 14.0                                        # lustro laguny
H_BULWARU = 22.0                                     # promenady i korona zapory (zero modeli ze STYL-miasto-rozrywki: bulwar)
H_DNA = -2175.0                                      # dno Zapadliska = dno kanału
OS = 34.0                                            # oś miasta: Przystań Zero → Koło → pień palmy → Grot i Fok, stopnie od kierunku lotu
D = np.array([math.cos(math.radians(OS)), math.sin(math.radians(OS))])
V = np.array([-D[1], D[0]])                          # w poprzek osi, ku ścianie
KOLO = dict(s=np.array([10300., 1400.]), h=480.0, r=1800.0)
PALMA = KOLO['s'] + 6900 * D
DH, N_LISCI = 80.0, 8                                # palma: wysokość jednego progu wody i liczba par liści
PRZYSTAN = KOLO['s'] + (-150 - KOLO['s'][1]) / D[1] * D
ZAPAD = dict(x=9900.0, g=-620.0, a=3300.0, b=3850.0)
ZAPORA = 270.0                                       # korona zapory między morzem a Zapadliskiem
# Trzy piętra Zapadliska: (promień względny początku ściany, wysokość półki pod nią). Ściana ma cztery rzędy modułów „Podszewka” po 132 m.
PIETRA = [(1.0, -560.0), (.83, -1100.0), (.67, -1640.0), (.505, H_DNA)]
SZYBA = (math.radians(24), math.radians(112), -30.0, -500.0)          # Zapora ze szkła: zakres kąta i wysokości; za nią morze od spodu
KURTYNA = (math.radians(37), 230.0)                  # wodospad z laguny do Zapadliska: kąt, pół szerokości
X_POCZ, X_KONC = -900.0, 37700.0                     # zasięg miasta rozrywki przy kanale (brzegi w głębi są nieregularne)
G_KONC = 11300.0


def gladko(a, b, x):
    q = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return q * q * (3 - 2 * q)


def szum(x, y, ziarno=0):
    """Gładki szum 0…1 na siatce całkowitej."""
    xi, yi = np.floor(x), np.floor(y); fx, fy = x - xi, y - yi; fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    def h(i, j): q = np.sin(i * 127.1 + j * 311.7 + ziarno * 74.7) * 43758.5453; return q - np.floor(q)
    return (h(xi, yi) * (1 - fx) + h(xi + 1, yi) * fx) * (1 - fy) + (h(xi, yi + 1) * (1 - fx) + h(xi + 1, yi + 1) * fx) * fy


def fbm(x, y, okt=4, ziarno=0):
    w, a, s = 0.0, .5, 0.0
    for i in range(okt): w = w + a * szum(x * 2 ** i, y * 2 ** i, ziarno + i * 13); s += a; a *= .52
    return w / s


def osiowo(u, v, s=None):
    """Układ osi miasta: u wzdłuż osi od środka palmy, v w poprzek → (x, g)."""
    s = PALMA if s is None else s; u, v = np.asarray(u, float), np.asarray(v, float); return s[0] + u * D[0] + v * V[0], s[1] + u * D[1] + v * V[1]


def w_osi(x, g, s=None):
    s = PALMA if s is None else s; return (x - s[0]) * D[0] + (g - s[1]) * D[1], (x - s[0]) * V[0] + (g - s[1]) * V[1]


# ── Odległości ze znakiem: dodatnie w środku figury [m] ──
def kapsula(x, g, P, r, zasieg=1300.0):
    """Łamana P (n × 2) o zmiennej połowie szerokości r. Dalej niż `zasieg` od obrysu zwraca −1e4 (szybciej na dużych rastrach)."""
    P = np.asarray(P, float); r = np.broadcast_to(np.asarray(r, float), (len(P),)); m = zasieg + r.max(); lo, hi = P.min(0) - m, P.max(0) + m; x, g = np.asarray(x, float), np.asarray(g, float); w = np.full(np.shape(x), -1e4); bl = (x > lo[0]) & (x < hi[0]) & (g > lo[1]) & (g < hi[1])
    if not bl.any(): return w
    X, G, q = x[bl], g[bl], np.full(int(bl.sum()), -1e4)
    for a, b, ra, rb in zip(P, P[1:], r, r[1:]):
        d = b - a; t = np.clip(((X - a[0]) * d[0] + (G - a[1]) * d[1]) / max(1e-9, d @ d), 0, 1); q = np.maximum(q, ra + (rb - ra) * t - np.sqrt((X - a[0] - d[0] * t) ** 2 + (G - a[1] - d[1] * t) ** 2))
    w[bl] = q; return w


def elipsa(x, g, s, a, b, kat=0.0):
    c, q = math.cos(kat), math.sin(kat); u, v = (x - s[0]) * c + (g - s[1]) * q, -(x - s[0]) * q + (g - s[1]) * c
    k = np.sqrt((u / a) ** 2 + (v / b) ** 2) + 1e-9; n = np.sqrt((u / a ** 2) ** 2 + (v / b ** 2) ** 2) + 1e-12; return k * (1 - k) / n


def pudlo(x, g, s, a, b, kat=0.0, r=0.0):
    c, q = math.cos(kat), math.sin(kat); u, v = np.abs((x - s[0]) * c + (g - s[1]) * q) - a + r, np.abs(-(x - s[0]) * q + (g - s[1]) * c) - b + r
    return r - np.hypot(np.maximum(u, 0), np.maximum(v, 0)) - np.minimum(np.maximum(u, v), 0)


def miekko_max(a, b, k):
    """Suma dwóch lądów z zaokrąglonym kątem (promień ok. k)."""
    h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return b * (1 - h) + a * h + k * h * (1 - h)


def miekko_min(a, b, k): return -miekko_max(-a, -b, k)


# ═══ Palma: osobne liście, morze między czubkami ═══════════════════════════════════════════════════════════════════════
# Liście i woda między nimi opadają razem, jak prawdziwe liście palmy. Zatoka nr j leży między liściem j − 1 a j: przy pniu jej lustro jest j · 80 m
# nad laguną, a ku końcom liści schodzi do morza progami po 80 m. Próg to łukowy wodospad od liścia do liścia. Ostatnia ćwiartka liścia to niska
# wyspa z plażą. Pień to Wodne Schody, osiem progów na wprost gracza. Falochron: cztery osobne wyspy na łuku.
U_SZCZYT = 2480.0                                    # wyspa hotelu „Grot i Fok” na osi, bez zmian
U_PNIA = [-1960., -1530., -1110., -700., -300., 90., 470., 840.]            # gdzie liść wychodzi z pnia (u na osi palmy)
KAT_LISCIA = [135., 117.5, 100.5, 84., 68., 52.5, 37.5, 22.5]                # kierunek czubka od osi [°]
R_CZUBKA = [2400., 2480., 2530., 2550., 2550., 2530., 2490., 2430.]         # promień czubka od środka palmy
H_PLAZY = H_WODY + 9.0                             # wierzch niskiej części liścia
PLAZA = 34.0                                         # plaża albo stopa tarasów dookoła liścia: brzeg wody leży tyle za krawędzią liścia
SPAD, WYGIECIE = .78, 2.0                            # do którego miejsca liścia sięgają progi i jak bardzo liść jest wygięty (1 — równo pochylony)
LUK_PROGU = .24                                      # wygięcie wodospadu ku morzu (udział szerokości zatoki)
POLOWA_PNIA = [(-4760., 156.), (-4300., 100.), (-2300., 104.), (900., 104.), (2050., 104.)]         # pień: (u, pół szerokości wierzchu)
R_FALOCHRONU, SZER_FALOCHRONU = 2980.0, 125.0        # oś i największe pół szerokości: średnica 6,2 km jak dotąd
WYSPY_FALOCHRONU = [(-121., -71.), (-62., -13.), (13., 62.), (71., 121.)]    # kąty wysp łuku od osi; przerwy 9° = 470 m, za szczytem 26°
R_ZATOKI = 3380.0                                    # morze wokół palmy, wcięte we wzgórza
DNO_STROME = 5.0                                     # między liśćmi brzeg opada stromo: `lad` rośnie w głąb tyle razy szybciej, więc woda jest ciemna
LISCIE = [(i, s) for i in range(N_LISCI) for s in (-1, 1)]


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
    return -np.maximum(pol_pnia(u) - np.hypot(a, np.maximum(u - U_SZCZYT, 0)), elipsa(u, a, (U_SZCZYT, 0.), SZCZYT_A, SZCZYT_B))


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
    r = np.hypot(u - U_SZCZYT, a) + 1; zas = 440 - 120 * gladko(.05, .85, (u - U_SZCZYT) / r); gz = np.maximum(g, 0); x = gz / np.minimum(np.maximum(da + gz, 1) * .92, zas) * (1 + .75 * (fbm(u / 210 + 5, a / 210, 2, 31) - .5) * gladko(0, 60, gz)); gr = 9.9 * np.clip(1 - x, 0, 1) ** 1.45; pole = np.where(j == 8, np.maximum(pole, np.where(u > 700, gr, -9)), pole); woda = np.clip(np.floor(pole), 0, 8).astype(int)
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


def lisc(i, strona, n=26):
    """Oś liścia od pnia po czubek → (punkty (x, g), pół szerokości wierzchu, udział długości)."""
    Q, s = os_uv(i, n); return np.stack(osiowo(Q[:, 0], strona * Q[:, 1]), 1), szer(i, s), s / s[-1]


def _w(u, v): u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); return u, v, (np.hypot(u, v) < 3200) & (u > -2400)
def poziom(u, v):
    """Numer lustra wody w punkcie osi palmy: 0 — morze, 1 … 8 — zatoki między liśćmi."""
    u, v, m = _w(u, v); k = np.zeros(u.shape, int)
    if m.any(): k[m] = opisz(u[m], v[m])['woda']
    return k


def h_basenu(k): return H_WODY + DH * np.asarray(k, float)
def h_pietra(k): k = np.asarray(k, float); return np.where(k > 0, h_basenu(k) + 8, H_PLAZY)
def h_grzbietu(u): k = poziom_pnia(u); return np.where(k > 0, h_pietra(k), H_BULWARU + 6)


def w_palmie(x, g):
    """Metry w głąb zatoki palmy (dodatnie w środku, także na liściach); wysokość lustra daje `wysokosc` albo `poziom`."""
    u, v = w_osi(x, g); return R_ZATOKI - np.hypot(u, v)


def palma_lad(x, g):
    w = np.full(np.shape(x), -1e9); u, v = w_osi(x, g); m = np.hypot(u, v) < 6300
    if m.any():
        a, b = u[m], v[m]; q = np.maximum(pol_pnia(a) + PLAZA - np.hypot(b, np.maximum(-4760 - a, 0) + np.maximum(a - 2480, 0)), falochron(a, b)); z = (np.hypot(a, b) < 3400) & (a > -2700)
        if z.any(): q[z] = np.maximum(q[z], opisz(a[z], b[z])['brzeg'])
        w[m] = q
    return w


SZCZYT = np.array(osiowo(2480., 0.))                 # wyspa hotelu „Grot i Fok” w najwyższym basenie
CZOLO_PNIA = np.array(osiowo(-4560., 0.))            # początek pnia za zaporą


# ═══ Wyspy laguny ═══════════════════════════════════════════════════════════════════════════════════════════════════════
PERLA = (6100., 3350.)                               # hotel „Perła” na własnej wyspie
LODZIK = (4700., 1500.)                              # kasyno „Łodzik” stoi w wodzie
WIR, MEDUZA = (13930., 520.), (15180., 700.)         # przylądek za Zapadliskiem: woda dochodzi do nabrzeża 400 m przed licem „Wiru”, reszta przylądka to podłoga świetlna
ATOLE = [((2300., 5200.), 440., 78.), ((5000., 6000.), 380., 70.), ((8100., 5700.), 460., 78.), ((10300., 6500.), 360., 66.), ((26200., 3300.), 480., 80.), ((30600., 2300.), 400., 72.)]
MARINA = dict(x=(20700., 23700.), g=(520., 2500.))
POMOSTY = (21300., 22250., 23200.)
WACHLARZ = (25050., 1080.)
REDY = [((1500., 2700.), 1450., 1250.), ((28400., 3400.), 1500., 1400.)]                      # wolna woda do lądowania: środek, półosie


def atole(x, g):
    w = np.full(np.shape(x), -1e9)
    for (a, b), r, gr in ATOLE:
        d = np.hypot(x - a, g - b); bl = d < r + 1400
        if not bl.any(): continue
        q = np.full(np.shape(x), -1e9); k = np.arctan2(g[bl] - b, x[bl] - a); r2 = r * (1 + .10 * np.sin(3 * k + a) + .05 * np.sin(5 * k + b)); q[bl] = np.minimum(gr + 18 * np.sin(4 * k + b) - np.abs(d[bl] - r2), (np.abs(k + 2.2) - .34) * r); w = np.maximum(w, q)
    return w


# ═══ Park rozrywki „Wielka Rafa” ═══════════════════════════════════════════════════════════════════════════════════════
# Pierścień czterech wysp wokół własnej laguny, na wodzie między plażą kanałową a falochronem palmy. W środku laguny jest lej, z którego
# wielka kolejka wylatuje w pętlę. Co stoi na wyspach: park.py. Trasa kolejki: kolejka.py.
PARK = dict(s=np.array([17650., 1400.]), r=740.0, pol=128.0, h=24.0)         # środek laguny parku, promień osi wysp, połowa ich szerokości, poziom alei
WYSPY_PARKU = [('Brama', -121., -78., 34.), ('Wschód', -24., 42., 58.), ('Południe', 74., 122., 66.), ('Zachód', 150., 207., 26.)]      # kąty [°]: 0 — kierunek lotu, 90 — ku planecie; poszerzenie
MOST_PARKU = ((17650., 250.), (17650., 545.), 34.)     # od bulwaru plaży kanałowej pod Bramę Fal: początek, koniec, szerokość
LEJ = dict(s=(17650., 1400.), r=196.0)               # lej w lagunie parku: morze spływa po ścianach, ze środka wylatuje tor


def biegun_parku(r, kat, h=None):
    a = np.radians(kat); x, g = PARK['s'][0] + r * np.cos(a), PARK['s'][1] + r * np.sin(a); return (x, g) if h is None else (x, g, h)


def park_lad(x, g):
    """Metry od brzegu wysp parku, dodatnie na lądzie: wycinki pierścienia z zaokrąglonymi końcami i falującym brzegiem."""
    x, g = np.asarray(x, float), np.asarray(g, float); w = np.full(np.shape(x), -1e4); R, P_ = PARK['r'], PARK['pol']; dx, dg = x - PARK['s'][0], g - PARK['s'][1]; m = np.hypot(dx, dg) < 2200
    if not np.any(m): return w
    dx, dg = dx[m], dg[m]; k = np.degrees(np.arctan2(dg, dx)); q = np.full(dx.shape, -1e4)
    for _, a0, a1, d in WYSPY_PARKU:
        sr = (a0 + a1) / 2; kk = (k - sr + 180) % 360 - 180 + sr; wz = np.radians(np.clip(kk, a0, a1)); t = np.clip((kk - a0) / (a1 - a0), 0, 1); sz = P_ + d * np.sin(math.pi * t) ** .6 + 9 * np.sin(kk * .31 + a0) + 5 * np.sin(kk * .83); q = np.maximum(q, sz - np.hypot(dx - R * np.cos(wz), dg - R * np.sin(wz)))
    w[m] = q; return w


# ═══ Trasy statków z kontraktu ══════════════════════════════════════════════════════════════════════════════════════════
def _luk(A, C, lu, n=300): t = np.linspace(0, 1, n)[:, None]; A, C = np.array(A, float), np.array(C, float); Q = A + (C - A) * t; Q[:, 2] += (4 * t * (1 - t) * lu)[:, 0]; return Q
def _lamana(L, n=300): L = np.array(L, float); d = np.concatenate([[0], np.linalg.norm(np.diff(L, axis=0), axis=1).cumsum()]); q = np.linspace(0, d[-1], n); return np.stack([np.interp(q, d, L[:, i]) for i in range(3)], 1)
def trasy():
    """[(nazwa, punkty (n × 3: x, g, h), pół szerokości, pół wysokości korytarza)]. Tą samą drogą jadą sznury promów w zycie.py."""
    px, pg = PRZYSTAN; mx, mg = 3350., 160.; P_, J = (45., 40.), (90., 95.); st = lambda i: (px + 344 * math.cos(math.tau * i / 10 + .3), pg + 344 * math.sin(math.tau * i / 10 + .3))      # promy ruszają z płatka tarczy, nie ze środka kopuły
    return [('prom Przystań Zero – Manta', _luk((*st(4), 120), (mx + 500, mg - 200, 140), 210), *P_), ('prom Manta – Perła', _lamana([(3350, 640, 118), (3760, 690, 170), (4060, 960, 262), (4300, 1500, 330), (5100, 2560, 370), (5800, 3115, 120)]), *P_), ('prom Perła – pień', _luk((6520, 3340, 160), (*osiowo(-3620, 0), 190), 380), *P_),
            ('prom Przystań Zero – Grot i Fok', _luk((*st(1), 230), (*osiowo(2300, 0), 900), 260), *P_), ('prom Przystań Zero – Marina Zero', _luk((px + 300, pg - 500, 220), (22250, 500, 140), 620), *P_),
            ('jachty kanał – marina', _lamana([(14200, -1300, 265), (20000, -1100, 265), (21500, -300, 265), (21800, 700, 240)]), *J), ('jachty marina – palma', _lamana([(21900, 2650, 250), (20300, 3250, 265), (18540, 3660, 265), (17500, 4300, 240)]), *J), ('jachty marina – Reda Wschodnia', _lamana([(23200, 2650, 250), (26000, 2500, 265), (28400, 3400, 200)]), *J),
            ('liniowce kanał – Manta', _lamana([(30600, -1700, 470), (9000, -1250, 470), (4600, -900, 400), (3550, -330, 200)]), 70., 110.)]


# ═══ Morze, Zapadlisko, wzgórza ════════════════════════════════════════════════════════════════════════════════════════
def zapad_q(x, g): return np.sqrt(((x - ZAPAD['x']) / ZAPAD['a']) ** 2 + (np.maximum(g - ZAPAD['g'], 0) / ZAPAD['b']) ** 2)
def zapad(x, g):
    """Odległość w głąb Zapadliska (dodatnia w środku) od górnej krawędzi."""
    return elipsa(x, np.maximum(g, ZAPAD['g']), (ZAPAD['x'], ZAPAD['g']), ZAPAD['a'], ZAPAD['b'])


def punkt_zapadu(q, kat): return ZAPAD['x'] + ZAPAD['a'] * q * np.cos(kat), ZAPAD['g'] + ZAPAD['b'] * q * np.sin(kat)


G_GROBLI = -440.0                                    # przed Zapadliskiem morze zajmuje także pas pasażu: krawędź wody tuż za nabrzeżem kanału
X_GROBLI = (-560.0, 6170.0)
SKOK_BRZEGU = 1200.0                                 # tabela linii brzegowej w kontrakcie co tyle metrów
def brzeg_kanalu(x):
    """g brzegu od strony kanału: do Zapadliska woda dochodzi do grobli (62 m) tuż za nabrzeżem, za nim jest plaża kanałowa."""
    x = np.asarray(x, float); pl = 330 + 95 * np.sin(x / 1130 + .7) + 45 * np.sin(x / 470); return np.where(x < 10000, G_GROBLI + 62.0, pl)


def brzeg_gor(x):
    """g brzegu w głębi: zatoki i przylądki pod wzgórzami, za mariną Złoty Brzeg bliżej kanału."""
    x = np.asarray(x, float); zach = 6950 + 420 * np.sin(x / 1750 + 1.9) + 260 * np.sin(x / 690 + .4) + 120 * np.sin(x / 310); wsch = 4750 + 900 * np.sin(x / 2350 + 2.6) + 380 * np.sin(x / 880 + 1.0) + 150 * np.sin(x / 370); t = gladko(18300, 21500, x); return zach * (1 - t) + wsch * t


def morze(x, g):
    """Dodatnie w wodzie laguny [m od brzegu], bez wysp i palmy."""
    fal = 170 * (fbm(x / 900 + 7.3, g / 900, 3, 3) - .5) * gladko(500, 1100, g); q = np.minimum(g - brzeg_kanalu(x), brzeg_gor(x) - g + fal)
    q = miekko_min(q, x + 560 - .10 * np.minimum(g, 3000) - .42 * np.maximum(g - 3000, 0) + fal, 500.0); q = miekko_min(q, 37150 - x - .22 * g + fal, 500.0)
    q = np.minimum(q, -zapad(x, g) - ZAPORA); a, b = (np.array(punkt_zapadu(r, KURTYNA[0])) for r in (.99, 1.13)); q = np.maximum(q, np.where(zapad(x, g) < 0, kapsula(x, g, [a, b], KURTYNA[1]), -1e4))      # przelew Kurtyny przez koronę zapory
    q = miekko_min(q, -kapsula(x, g, [(24550, -200), WACHLARZ, (25300, 1700)], [620, 470, 260]) + fal * .3, 160.0)                                # półwysep Wachlarza
    q = miekko_min(q, -pudlo(x, g, (3350, 590), 800, 250, 0, 160) + fal * .3, 90.0)                                                           # wyspa terminalu „Manta”
    q = miekko_min(q, -kapsula(x, g, [(13760, -300), (13940, 320)], [430, 600]) + fal * .1, 60.0); q = miekko_min(q, -kapsula(x, g, [(14700, 150), (15250, 700)], [380, 390]) + fal * .3, 120.0)                       # przylądek za Zapadliskiem: „Wir” i „Meduza” z podłogami świetlnymi
    w = w_palmie(x, g); u, _ = w_osi(x, g); z = np.where((w > -900) & (u > -2600), np.minimum(w + 460 * (fbm(x / 900 + 2.1, g / 900, 3, 21) - .5), -zapad(x, g) - ZAPORA), -1e4)              # zatoka palmy wcięta we wzgórza
    return np.where(z > -900, miekko_max(q, z, 220.0), q)


def lad(x, g):
    """Metry od linii brzegu: dodatnie na lądzie, ujemne w wodzie. Między liśćmi palmy dno opada DNO_STROME razy szybciej, więc woda jest tam ciemna."""
    m = np.maximum(np.maximum(-morze(x, g), palma_lad(x, g)), np.maximum(atole(x, g), elipsa(x, g, PERLA, 390, 330, .4))); m = np.maximum(m, park_lad(x, g)); q = gladko(-60, 300, w_palmie(x, g)); return np.where(m < 0, m * (1 - q) + q * np.minimum(m, np.maximum(m * DNO_STROME, -480)), m)


def wzgorza(x, g):
    """Zielone góry pod ścianą: żebra i kotły, w których stoją tarasowe hotele. Przy zatoce palmy stok zaczyna się od jej brzegu: amfiteatr za wachlarzem."""
    st = brzeg_gor(x) + 240; sz = 2300 + 500 * gladko(20000, 23000, x); q = gladko(0, 1, (g - st) / sz); odp = -w_palmie(x, g) - 460 * (fbm(x / 900 + 2.1, g / 900, 3, 21) - .5); granica = np.where(odp < 2600, np.maximum(odp - 60, 0) * .80, 1e4); obw = gladko(-900, 1500, x - .15 * (g - 7000)) * (1 - gladko(35200, 37500, x)); zeb = 1 - np.abs(2 * fbm(x / 1500 + 3.1, g / 2600, 4, 5) - 1)
    szcz = 560 + 800 * fbm(x / 2600, x * 0 + .3, 3, 9) + 330 * np.exp(-((x - PALMA[0] - 900) / 3600) ** 2) - 260 * gladko(20500, 24000, x); dr = 70 * (fbm(x / 330, g / 330, 4, 8) - .5) + 26 * (fbm(x / 90, g / 90, 3, 9) - .5); return np.maximum(np.minimum(obw * q * (szcz * (.50 + .66 * zeb ** 1.5) * (1 - .45 * gladko(10700, 11700, g)) + dr), granica), 0)


def wysokosc_gruntu(x, g):
    """Grunt i morze bez pięter palmy: jej liście, lustra i progi są osobnymi bryłami (palma.py)."""
    L = lad(x, g); wz = wzgorza(x, g); P_ = palma_lad(x, g) > 0; h = np.where(L > 0, H_WODY + 1.0 + 7.0 * gladko(0, 95, L) + 5 * gladko(95, 400, L), H_WODY) + np.where((L > 120) & ~P_, wz * gladko(120, 420, L), 0); pk = park_lad(x, g); h = np.where(pk > 0, H_WODY + 1 + 9 * gladko(0, 30, pk), h)
    q = zapad_q(x, g); d = zapad(x, g) > 0; z = np.full(np.shape(x), H_BULWARU + 4)
    for (q0, h1) in PIETRA: z = np.where(q < q0 - .004, h1, z)
    h = np.where(d, z, h); uk, vk = w_osi(x, g, KOLO['s']); dol = KOLO['h'] - np.sqrt(np.maximum((KOLO['r'] + 240) ** 2 - vk ** 2, 0)); row = (np.abs(uk) < 190) & d & (np.abs(vk) < KOLO['r'] + 220); return np.where(row, np.minimum(h, np.maximum(dol, H_DNA)), h)


def wysokosc(x, g):
    """Wierzch wszystkiego nad płaską częścią tarasu: grunt, lustra zatok, liście, pień i szczyt; bez pokładu łuku ringu."""
    h = np.array(wysokosc_gruntu(x, g)); u, v = w_osi(x, g); u, v, m = _w(u, v)
    if m.any(): o = opisz(u[m], v[m]); h[m] = np.where(o['brzeg'] <= 0, h_basenu(o['woda']), np.where(o['plaza'], np.where(o['woda'] > 0, h_basenu(o['woda']) + 4, h[m]), np.where(o['wierzch'] > 0, h_pietra(o['wierzch']), h[m]))) + np.where(nerw(o) > 0, .4, 0)
    return h


def piasek(x, g):
    """Szerokość plaży [m]; 0 — nabrzeże z kamienia."""
    m = MARINA; w = 74 + 46 * szum(x / 700, g / 700, 3) + 60 * (szum(x / 2400, g / 2400, 8) > .55); w = np.where((g < 1400) & (x > 13300), w * 1.5, w); mar = pudlo(x, g, ((m['x'][0] + m['x'][1]) / 2, 900), 1750, 800); w = np.where((mar > 0) | (g < 90) & (x < 13400), 0, w); w = np.where(np.hypot(x - WIR[0], g - WIR[1]) < 900, 0, np.where((np.hypot(x - MEDUZA[0], g - MEDUZA[1]) < 620) | (np.hypot(x - PERLA[0], g - PERLA[1]) < 700), np.minimum(w, 34), w))      # przy podłogach świetlnych nabrzeże albo wąska plaża
    p = palma_lad(x, g); w = np.where(p > -200, np.where(p > falochron(*w_osi(x, g)) + .01, PLAZA - 4, 40.0), w); k = park_lad(x, g); w = np.where(k > -60, np.where(np.hypot(x - PARK['s'][0], g - PARK['s'][1]) < PARK['r'], 26.0, 12.0), w); return np.where(zapad(x, g) > -ZAPORA - 30, 0, w)


def w_leju(x, g, zapas=0.0): return np.hypot(np.asarray(x, float) - LEJ['s'][0], np.asarray(g, float) - LEJ['s'][1]) < LEJ['r'] + 4 + zapas


def obszar(x, g):
    """Prawda tam, gdzie leży grunt miasta rozrywki. Granica z dawnym miastem jest nieregularna; budynek przecięty granicą znika cały."""
    f = 900 * (fbm(g / 2300 + 3.3, g * 0 + .7, 3, 11) - .5) * gladko(200, 1500, g); return ~w_leju(x, g) & (x > X_POCZ + f) & (x < X_KONC + f * 1.4) & (g < G_KONC) & ((g >= 0) | (zapad(x, g) > 0) | (g >= G_GROBLI) & (x > X_GROBLI[0]) & (x < X_GROBLI[1]))


# ═══ Miejsca budowli: (nazwa modelu ze STYL, x, g, obrót ° licem od kanału, skala) ═══════════════════════════════════════════════
def _na_zaporze(kat, glebiej=.5): q = 1 + ZAPORA * glebiej / 3500; x, g = punkt_zapadu(q + .012, math.radians(kat)); return float(x), float(g)
JEDYNE = [('manta', 3350., 160., 0., 1.0), ('lodzik', *LODZIK, 12., 1.0), ('perla', *PERLA, -52., 1.0), ('wir', *WIR, 180., 1.0), ('zagiel', *SZCZYT, -62., 1.0), ('cien', *_na_zaporze(80), 150., 1.0), ('meduza', *MEDUZA, 180., 1.0), ('bukszpryt', 19980., 330., 180., 1.0), ('wachlarz', *WACHLARZ, -58., 1.0), ('grzywacz', 27700., 300., -8., 1.0), ('stepka', 7900., 1250., 20., 1.0)]

# ═══ 277 km między Klifem a centrum: 37 odcinków po 7372 m (jedna piąta okresu planu miasta) i jeden krótszy, liczone od Klifu ═══════════════════
ODCINEK = 7372.2
KLIF_X = -276817.0                                   # przęsło 858 w układzie „centrum”
RODZAJE = dict(P='Plaża', Z='Zatoka', M='Molo', K='Kanały', N='Namorzyny', G='Zielony przylądek', F='Fiord', B='Bezkres', R='Port rybacki')
CIAG = 'MZPG' 'BNBKBBNB' 'RGFZGFPGFRG' 'BKBNBBPB' 'ZKPMRP'      # Zatoka Klifu | Morze Zachodnie | Zielona Fala | Morze Wschodnie | Podejście
STREFY = [('Zatoka Klifu', 0, 4), ('Morze Zachodnie', 4, 12), ('Zielona Fala, Korona 12', 12, 23), ('Morze Wschodnie', 23, 31), ('Podejście', 31, 37)]
ZNAKI = {0: 'Koło „Oko”', 7: 'Atol', 14: 'Fiord Siedmiu Źródeł', 17: 'Stare Kasyno', 26: 'Naszyjnik (kartel)', 29: 'Tor regat', 34: 'Ogród Koralowy'}


def odcinek(rodz, x, g, ziarno=0):
    """Schemat odcinka: (woda > 0 / ląd < 0 w metrach od brzegu, las 0…1). x — 0 … 7372 w odcinku."""
    k = 2 * math.pi / ODCINEK; s = np.sin(k * x / 2) ** 2; f = ziarno * 1.7; br = 330 + 60 * np.sin(3 * k * x + f) * s; gl = dict(P=2300, Z=3300, M=2600, K=2500, N=3600, G=2500, F=2700, B=18400, R=2200)[rodz]; dal = 2400 + (gl - 2400) * gladko(.0, .28, s) + 260 * np.sin(2 * k * x + f) * s; w = np.minimum(g - br, dal - g); las = np.zeros(np.shape(x)); c = (3686.0, 0)
    if rodz == 'P': w = np.minimum(w, -pudlo(x, g, (3686, 2150), 1900, 120, .06, 100))
    if rodz == 'Z': w = np.minimum(w, np.abs(np.hypot(x - 3686, g - 1700) - 1150) - 75 + 1e4 * ((np.abs(x - 3686) < 160) & (g < 1700)))
    if rodz == 'M':
        for a in (2000, 3700, 5400): w = np.minimum(w, -kapsula(x, g, [(a, 300), (a, 1500)], 26)); w = np.minimum(w, 1e4 - (1e4 + 210) * (np.hypot(x - a, g - 1600) < 210))
    if rodz == 'K': w = np.where(g > 1350, np.minimum(w, np.maximum(np.abs((x + 120 * np.sin(g / 500)) % 520 - 260) - 170, np.abs(g % 640 - 320) - 250)), w)
    if rodz == 'N': n = fbm(x / 520 + ziarno, g / 420, 4, 7); w = np.where(g > 1200, np.minimum(w, (np.abs(n - .5) * -2600 + 170)), w); las = (g > 1200) * 1.0
    if rodz == 'G': q = elipsa(x, g, (3686, 1200), 1750, 1900, .15); w = np.minimum(w, -q); las = gladko(0, 200, q) + (g > dal + 150)
    if rodz == 'F':
        t = -1e4
        for a in (1500, 3500, 5600): t = np.maximum(t, 230 * (1 - gladko(2500, 8200, g)) - np.abs(x - a - 260 * np.sin(g / 900 + a)))
        w = np.maximum(w, np.where((g > 1500) & (g < 8200), t, -1e4)); las = (g > 2700) * .8
    if rodz == 'B':
        for a, c_, r in ((2100, 6200, 620), (5200, 11300, 800), (3300, 14700, 380)): q = elipsa(x, g, (a, c_), r * 1.5, r, .4); w = np.minimum(w, -q); las = np.maximum(las, gladko(60, 200, q))
    if rodz == 'R':
        for a in range(700, 7000, 560): w = np.minimum(w, -kapsula(x, g, [(a, 2300), (a, 1500 + 200 * math.sin(a))], 24))
    if rodz in 'PZMKR': las = np.maximum(las, (g > dal + 500) * (g < dal + 1700) * .7 * (szum(x / 800, g / 700, 3) > .38))
    return w, las
