# WESOŁE MIASTECZKO 208 × 208 m — modele `tn-bo-lunapark-*`. Zasady jak w `czesci.py`. Tor z `tor.py`.
# CZĘŚCI RUCHOME siedzą w tym samym pliku co budowla i niosą numer ruchu (`Siatka.czesc`, opis w JSON-ie modelu), więc całe urządzenie
# to jeden rysunek. Podgląd w Blenderze stawia je osobno, w pozycji z wybranej chwili (`RUCHOME = False`, słownik `RUCH`).
import math
import numpy as np
from siatka import A, PI, Siatka, krzywa, norm, obrot
from czesci import T2, kr, los, odsun, zaokr, lawa
import tor as TO

RUCHOME = True
_tor = None
def tor():
    global _tor
    if _tor is None: _tor = TO.zbuduj()
    return _tor

KOLO = dict(x=58.0, y=-40.0, h=39.0, r=34.6, gondol=28, szprych=14, okres=150.0)
KARUZELA = dict(x=0.0, y=-38.0, r=10.5, dach=7.7, okres=18.0)
AUTODROM = dict(r=9.0, okres=(19.0, 13.0))
LANCUCH = dict(x=33.0, y=52.0, h=27.0, r=6.4, dl=9.0, kat=math.radians(38), miejsc=24, okres=8.6)


def pasiasty(s, prof, ile, mat, n=3):
    """Dach w pasy: profil [(promień, wysokość)…] od brzegu do szczytu, `ile` klinów na przemian w materiałach `mat`."""
    for i in range(ile): s.toczona([(r, z, mat[i % len(mat)]) for r, z in prof], n, od=T2 * i / ile, do=T2 * (i + 1) / ile, prog=60)


def lambrekin(s, r, z, ile, mat, h=.42):
    """Falbana pod brzegiem dachu: półkoliste języki w pasach dachu."""
    for i in range(ile):
        a = T2 * (i + .5) / ile; w = T2 * r / ile / 2; c, q = math.cos(a), math.sin(a); t = A(-q, c, 0); m = A(r * c, r * q, z); P = [m - t * w, m - t * w * .72 - (0, 0, h * .72), m - (0, 0, h), m + t * w * .72 - (0, 0, h * .72), m + t * w]
        for k in range(1, 4): s.tr([(P[0], P[k], P[k + 1])], mat[i % len(mat)], (c, q, 0)); s.tr([(P[0], P[k + 1], P[k])], mat[i % len(mat)], (-c, -q, 0))


def choragiewka(s, x, y, z, h=1.6, kolor='koral'):
    s.rura([(x, y, z), (x, y, z + h)], .05, 'zloto', 4 if s.lod == 0 else 3); a = [(x, y, z + h), (x, y, z + h - .62), (x + 1.25, y + .12, z + h - .34)]; s.tr([a, a[::-1]], kolor)


def zarowki(s, r, z, ile, moc='lampa'):
    """Wianek żarówek na okręgu."""
    for i in range(ile): a = T2 * i / ile; s.pudlo(r * math.cos(a), r * math.sin(a), z, .17, .17, .17, moc, kat=a)


# ── tor ────────────────────────────────────────────────────────────────────────────────────────────────────────────
def ramy_toru(krok):
    T = tor(); n = max(8, int(round(T.L / krok))); s = np.arange(n) * T.L / n; P, K, R, U = TO.rama(T, s); return T, s, P - U * TO.NIZEJ, K, R, U


def podpory(T, s, S, U):
    """Słupy: [(stopa, głowica, promień)]. Omijają niższe odcinki toru: gdy pion przecina inny tor, stopa odsuwa się w bok."""
    L = []; H = S - U * 1.15; droga = 0.0; ost = -99.0
    def czysto(a, b, i):
        d = b - a; t = np.clip(((S - a) @ d) / (d @ d), 0, 1); q = np.linalg.norm(S - (a + t[:, None] * d), axis=1); ds = np.abs(s - s[i]); ds = np.minimum(ds, T.L - ds); return (q[(ds > 9) | (t < .55)] > 2.3).all()
    for i in range(len(s)):
        h = H[i, 2]
        if U[i, 2] < .30 or h < 1.6: continue
        odst = 11.0 if h < 12 else 13.0
        if s[i] - ost < odst: continue
        w = np.array([-U[i, 0], -U[i, 1], 0]); bok = norm(np.cross(A(0, 0, 1), T.T[int(s[i] / T.krok) % len(T.P)])); naj = None
        for o in (0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6.5, -6.5):
            f = A(H[i, 0], H[i, 1], 0) + bok * o + w * min(2.0, h * .12)
            if abs(f[0]) < 101.5 and abs(f[1]) < 101.5 and czysto(f, H[i], i): naj = f; break
        if naj is None: continue
        ost = s[i]; g = .20 + .011 * h; L.append((naj, H[i], g))
        if h > 17:                              # wysokie dostają drugą nogę
            for zn in (1, -1):
                f = naj + bok * zn * h * .22
                if abs(f[0]) < 101.5 and abs(f[1]) < 101.5 and czysto(f, H[i], i): L.append((f, H[i], g * .85)); break
    # pętla: dwie nogi z boków spotykają się nad szczytem, dwie krótsze trzymają boki w połowie wysokości
    i0 = T.i('petla'); a, b = int(T.sw[T.zn['pet0']] / T.L * len(s)), int(T.sw[T.zn['pet1']] / T.L * len(s)); j = np.arange(a, b); k = j[np.argmax(S[j, 2])]; g = H[k]
    for zn in (-1, 1): L.append((A(g[0], g[1] + zn * 10.5, 0), g, .42))
    return L


ROZSTAW, SKLADY = 8.0, ('koral', 'miod')
def tablica_przejazdu(T, M=256, N=384):
    """Dwie tablice ruchu: droga składu [m] w M równych chwilach okrążenia oraz oś szyn i góra toru w N równych odcinkach."""
    J = TO.przejazd(T); t = np.arange(M) / M * J['N']; i = t.astype(int); s = J['s'].copy(); d = np.diff(s); s = np.concatenate([[s[0]], s[0] + np.cumsum(np.where(d < -T.L / 2, d + T.L, d))]); q = np.append(s, s[0] + T.L); f = t - i; dr = q[i] * (1 - f) + q[np.minimum(i + 1, len(q) - 1)] * f
    P, K, R, U = TO.rama(T, np.arange(N) * T.L / N); S = P - U * TO.NIZEJ
    return dict(srodek=(0, 0, 0), os=(0, 0, 1), okres=round(J['obieg'], 2), dlugosc=round(float(T.L), 3), skladow=2, wagonow=TO.SKLAD['wagonow'], co=TO.SKLAD['wagon'] + TO.SKLAD['przerwa'], rozstaw=ROZSTAW, droga=[round(float(v), 2) for v in dr], tor=[round(float(v), 3) for v in S.ravel()], gora=[round(float(v), 4) for v in U.ravel()])


def tor_stoi(lod):
    s = Siatka(lod); T, d, S, K, R, U = ramy_toru(1.5 if lod == 0 else 5.0)
    if lod == 0:
        for zn in (-1, 1): s.przekroj(S + R * zn * .62, [(-.075, -.09), (.075, -.09), (.075, .07), (-.075, .07)], [None, 'gladka', 'gladka', 'gladka'], zamknieta=True, gora=U)
        s.rura(S - U * .82, .30, 'turkus2', 6, zamknieta=True, gora=U)
        s.przekroj(S - U * .46, [(-.12, -.02), (.12, -.02), (.12, .03), (-.12, .03)], [None, 'liniaT', 'liniaT', 'liniaT'], zamknieta=True, gora=U)
        n = len(S); i = np.arange(0, n); h = K * .10                        # poprzeczki: trójkąt od rury do szyn
        a, b, c = S - U * .60, S + R * .62 - U * .06, S - R * .62 - U * .06
        for q0, q1 in ((a, b), (c, a)): s.kw(np.stack([q0 - h, q0 + h, q1 + h, q1 - h], 1)[i], 'gladka2', -np.repeat(U[i][:, None], 4, 1)); s.kw(np.stack([q0 - h, q0 + h, q1 + h, q1 - h], 1)[i][:, ::-1], 'gladka2', np.repeat(U[i][:, None], 4, 1))
    else:
        s.przekroj(S - U * .3, [(-.7, .2), (-.12, -.7), (.12, -.7), (.7, .2)], ['turkus2', 'liniaT', 'turkus2', 'gladka'], zamknieta=True, gora=U)
        s.przekroj(S - U * .08, [(-.17, 0), (.17, 0), (.17, .04), (-.17, .04)], [None, 'liniaT', 'liniaT', 'liniaT'], zamknieta=True, gora=U)      # z daleka cieńsza rwie się w kropki
    T2_, d2, S2, K2, R2, U2 = ramy_toru(1.0)
    for f, g, r in podpory(T2_, d2, S2, U2):
        s.rura([(f[0], f[1], -1.2), f + (g - f) * .5, g], [r * 1.12, r, r * .8], 'gladka', 7 if lod == 0 else 3)
        if lod == 0: s.slup(kr(r * 2.1, 8) + f[:2], -1.2, .34, 'beton', 'gladka2')
    # wyciąg: schodki i światła wzdłuż podjazdu
    if lod == 0:
        w = T2_.i('wc'), T2_.i('szczyt'); j = np.arange(w[0] + 8, w[1] - 6); P = T2_.P[j] - T2_.U[j] * TO.NIZEJ - T2_.R[j] * 1.35; s.przekroj(P[::4], [(-.35, -.06), (.35, -.06), (.35, 0), (-.35, 0)], 'metal'); s.przekroj(P[::6] - T2_.R[j][::6] * .35 + (0, 0, 1.0), [(-.03, -.03), (.03, -.03), (.03, .03), (-.03, .03)], 'zloto')
    if RUCHOME:
        # WAGONY zapisane w układzie wagonu (x — jazda, y — lewo, z nad torem). Numer wagonu siedzi w y: co `ROZSTAW` m, od −5,5 do +5,5;
        # wagony 0–5 to pierwszy skład, 6–11 drugi, pół okrążenia za nim. Na tor stawia je shader z tablicy przejazdu.
        with s.czesc(typ='tor', **tablica_przejazdu(T)):
            for nr in range(2 * TO.SKLAD['wagonow']): s.dodaj(wagon(lod, nr % TO.SKLAD['wagonow'] == 0, SKLADY[nr // TO.SKLAD['wagonow']]), (0, (nr - (2 * TO.SKLAD['wagonow'] - 1) / 2) * ROZSTAW, 0))
    return s


def stacja(lod):
    """Stacja na filarach: na dole przejście środkiem i dwa szklane pawilony, wyżej peron, nad nim falujący dach. Tor biegnie wzdłuż x."""
    s = Siatka(lod); L = 23.0; hp = TO.STACJA['h'] - TO.NIZEJ - .25; g = .55
    for y0, y1 in ((-7.2, -1.25), (1.25, 5.4)):                    # płyty peronów po obu stronach toru
        s.pudlo(0, (y0 + y1) / 2, hp - g, 2 * L, y1 - y0, g, 'biel', gora='plyty', faza=.08, spod=True)
        if lod == 0:
            s.pudlo(0, y0 - .02 if y0 < 0 else y1 + .02, hp - .30, 2 * L, .06, .10, 'zloto')
            s.pudlo(0, y0 if y0 < 0 else y1, hp, 2 * L, .10, .12, 'gladka')
            s.przekroj([(-L, (y0 if y0 < 0 else y1), hp + 1.05), (L, (y0 if y0 < 0 else y1), hp + 1.05)], [(-.05, -.03), (.05, -.03), (.05, .03), (-.05, .03)], ['linia', 'zloto', 'zloto', 'zloto'])
            for x in np.linspace(-L, L, 19): s.pudlo(x, (y0 if y0 < 0 else y1), hp, .07, .07, 1.04, 'gladka')
    s.pudlo(0, 0, hp - g - .25, 2 * L - 1, 2.5, .35, 'grafit', spod=True)
    if lod == 0:
        for y in (-1.3, 1.3): s.pudlo(0, y, hp, 2 * L - .5, .18, .05, 'zloto')
    for zn in (-1, 1):                                             # pawilony po bokach przejścia (szerokość przejścia 15 m)
        with s.wstaw((zn * 15.6, -.9, 0)):
            o = zaokr(7.0, 5.4, 1.6, 5 if lod == 0 else 2); s.slup(o * 1.04, -.8, .3, 'biel', 'plyty'); m = len(o)
            for k in range(m):
                a, b = o[k], o[(k + 1) % m]; W = np.linalg.norm(b - a); c = max(1, round(W / 2.6))
                q = [a + (b - a) * u for u in np.linspace(0, 1, c + 1)]
                if W < 1.2: s.kw([[(*a, .3), (*b, .3), (*b, hp - g), (*a, hp - g)]], 'gladka'); continue
                for u in range(c): s.tafla([[(*q[u], .3), (*q[u + 1], .3), (*q[u + 1], hp - g - .5), (*q[u], hp - g - .5)]], 'okno', 1.3)
                s.kw([[(*a, hp - g - .5), (*b, hp - g - .5), (*b, hp - g), (*a, hp - g)]], 'grafit')
    for x in (-6.6, 6.6):
        for y in (-5.6, 3.8): s.rura([(x, y, -.8), (x, y, 2.6), (x, y, hp - g)], [.55, .38, .62], 'gladka', 9 if lod == 0 else 4)
    for zn in (-1, 1):                                             # schody od placu, na zewnątrz przejścia
        k = 14 if lod == 0 else 4; x = zn * 11.4; dl = 9.2
        for i in range(k): s.pudlo(x, -7.2 - dl * (1 - (i + .5) / k), hp * (i + 1) / k - .5, 5.6, dl / k + .02, .5, 'plyty', spod=lod == 0)
        for e in (-2.95, 2.95):
            P = [(x + e, -7.2 - dl, .1), (x + e, -7.2, hp)]; s.przekroj(P, [(-.12, -.45), (.12, -.45), (.12, .5), (-.12, .5)], 'gladka', konce=True)
            if lod == 0: s.przekroj([(x + e, -7.2 - dl, 1.15), (x + e, -7.2, hp + 1.05)], [(-.05, -.04), (.05, -.04), (.05, .04), (-.05, .04)], ['linia', 'zloto', 'zloto', 'zloto'], konce=True)
    m, q = (33, 13) if lod == 0 else (11, 5); X = np.linspace(-L - 2.0, L + 2.0, m); v = np.linspace(0, 1, q); G = np.zeros((m, q, 3)); z0 = hp + 4.4
    for i, x in enumerate(X): f = .5 + .5 * math.cos(x / L * PI * 2.0); y = -9.2 + 16.2 * v; G[i] = np.stack([np.full(q, x), y, z0 + 2.0 * f + (1.7 + 1.6 * f) * np.sin(PI * v ** .85) - .6 * v], 1)
    s.siec(G, 'gladka'); s.siec(G - A(0, 0, .24), 'gladka2', odwroc=True)
    for g_, zn in ((G[:, 0], 1), (G[:, -1], -1)): s.siec(np.stack([g_ - A(0, 0, .24), g_], 1), 'zloto', odwroc=zn < 0)
    for g_, zn in ((G[0], -1), (G[-1], 1)): s.siec(np.stack([g_ - A(0, 0, .24), g_], 1), 'zloto', odwroc=zn < 0)
    if lod == 0:
        s.przekroj(G[:, 0] + A(0, .4, -.32), [(-.07, -.05), (.07, -.05), (.07, .05), (-.07, .05)], ['linia', 'linia', None, 'linia'], gora=(0, 0, 1))
        for i in range(2, m - 1, 4): P = G[i] + A(0, 0, .03); s.przekroj(P, [(-.05, -.02), (.05, -.02), (.05, .04), (-.05, .04)], 'zloto', gora=(0, 0, 1))
    for i in range(0, m, 8 if lod == 0 else 5):
        for j, y in ((0, -6.7), (q - 1, 4.9)): p = G[i, j]; s.rura([(X[i] * .93, y, hp - .3), (X[i] * .955, y * 1.03, (hp + p[2]) / 2), (p[0] * .985, p[1] * .92, p[2] - .2)], [.26, .15, .20], 'gladka', 7 if lod == 0 else 3)
    return s


# ── koło ───────────────────────────────────────────────────────────────────────────────────────────────────────────
BARWY_KABIN = ('koral', 'gladka', 'turkus2', 'miod')
def kolo_stoi(lod):
    """Koło widokowe: dwie pary nóg trzymają piastę, a na niej obraca się smukłe koło ze szprychami; kabiny w czterech barwach."""
    s = Siatka(lod); k = KOLO; h = k['h']
    for zy in (-1, 1):                         # nogi w kształcie litery A po obu stronach koła
        for zx in (-1, 1): s.rura([(zx * 15.5, zy * 8.0, -1.2), (zx * 7.4, zy * 6.3, h * .52), (zx * .5, zy * 4.6, h)], [1.15, .82, .62], 'gladka', 9 if lod == 0 else 4)
        s.rura([(-9.2, zy * 6.65, h * .40), (9.2, zy * 6.65, h * .40)], .36, 'gladka', 6 if lod == 0 else 3)
        s.przekroj([(-1.25, zy * 4.6, h), (1.25, zy * 4.6, h)], [(-.55, -1.2), (.55, -1.2), (.55, 1.2), (-.55, 1.2)], 'gladka', konce=True)
    s.slup(zaokr(13.5, 5.6, 2.6, 4 if lod == 0 else 2), -1.0, .5, 'biel', 'plyty'); s.slup(zaokr(8.2, 3.0, 1.5, 4 if lod == 0 else 2), .5, 1.7, 'biel', 'plyty', faza=.1 if lod == 0 else 0)
    if lod == 0:
        for i in range(4): s.pudlo(0, -3.6 - .5 * i, .3, 7.5, .55, 1.12 - .27 * i, 'plyty')
        for zy in (-1, 1):
            for zx in (-1, 1): s.slup(kr(2.1, 14) + (zx * 15.6, zy * 8.0), -.6, .8, 'biel', 'gladka', faza=.08)
        s.przekroj([(-13, -5.65, .42), (13, -5.65, .42)], [(-.03, -.05), (.03, -.05), (.03, .05), (-.03, .05)], 'linia')
    if RUCHOME:
        with s.czesc(typ='obrot', srodek=(0, 0, h), os=(0, -1, 0), okres=k['okres']) as nr: s.dodaj(kolo_kreci(lod), (0, 0, h))
        with s.czesc(typ='gondola', srodek=(0, 0, h), os=(0, -1, 0), okres=k['okres'], n=k['gondol'], promien=k['r'], faza=nr):
            for i in range(k['gondol']): b = T2 * i / k['gondol']; s.dodaj(gondola(lod, BARWY_KABIN[i % 4]), (k['r'] * math.cos(b), 0, h + k['r'] * math.sin(b)))
    return s


def kolo_kreci(lod):
    """Obręcz ze szprychami i piastą, środek w osi obrotu, płaszczyzna x–z."""
    s = Siatka(lod); k = KOLO; R = k['r'] - 1.9; n = 84 if lod == 0 else 28; f = T2 * np.arange(n) / n; ra = np.stack([np.cos(f), 0 * f, np.sin(f)], 1); C = lambda r, y: ra * r + (0, y, 0)
    for y in (-1.25, 1.25):
        s.przekroj(C(R, y), [(-.24, -.30), (.24, -.30), (.24, .30), (-.24, .30)], ['gladka', 'gladka', 'zloto', 'gladka'], zamknieta=True, gora=ra)
        s.przekroj(C(R - .36, y), [(-.10, -.05), (.10, -.05), (.10, .05), (-.10, .05)], ['linia', None, None, None] if lod else 'linia', zamknieta=True, gora=ra)
        if lod == 0: s.przekroj(C(R * .55, y * 1.35), [(-.09, -.09), (.09, -.09), (.09, .09), (-.09, .09)], 'zloto', zamknieta=True, gora=ra)
    for i in range(k['gondol']): a = T2 * i / k['gondol']; d = A(math.cos(a), 0, math.sin(a)); s.rura([d * R + (0, -1.25, 0), d * R + (0, 1.25, 0)], .17, 'gladka', 4 if lod == 0 else 3); s.rura([d * R, d * (k['r'] - .1)], .13, 'zloto', 4 if lod == 0 else 3)
    for i in range(k['szprych']):              # szprychy: szersze przy piaście, z kreską światła po obu stronach
        a = T2 * i / k['szprych']; d = A(math.cos(a), 0, math.sin(a))
        for y in (-1, 1):
            p, q = d * 1.6 + (0, y * 2.5, 0), d * (R - .2) + (0, y * 1.25, 0); s.rura([p, p * .45 + q * .55, q], [.34, .22, .17], 'gladka', 4 if lod == 0 else 3)
            if lod == 0: s.przekroj([p + (0, y * .30, 0), q + (0, y * .20, 0)], [(-.06, -.03), (.06, -.03), (.06, .03), (-.06, .03)], 'linia', gora=(0, y, 0))
    if lod == 0:                               # cienkie złote szprychy pośrodku pól
        for i in range(k['szprych']): a = T2 * (i + .5) / k['szprych']; d = A(math.cos(a), 0, math.sin(a)); s.rura([d * 1.8, d * (R - .2)], .07, 'zloto', 3)
    m = obrot((1, 0, 0), PI / 2)
    with s.wstaw(M=m): s.toczona([(0, -4.3), (1.5, -4.2, 'zloto'), (1.9, -3.4, 'gladka'), (1.9, -2.7, 'zloto'), (2.5, -2.6, 'gladka'), (2.5, 2.6, 'zloto'), (1.9, 2.7, 'gladka'), (1.9, 3.4, 'zloto'), (1.5, 4.2, 'zloto'), (0, 4.3)], 20 if lod == 0 else 8)
    return s


def gondola(lod, kolor='gladka'):
    """Kabina koła: szklany pas między kolorowym dachem a kolorową misą. Początek w osi zawieszenia na obręczy."""
    s = Siatka(lod); n = 12 if lod == 0 else 6; s.toczona([(0, -1.75), (.95, -1.6, kolor), (1.5, -1.05, kolor), (1.62, -.55, None), (1.58, .50, kolor), (1.10, 1.15, kolor), (0, 1.45)], n)
    f = T2 * np.arange(n + 1) / n; p = lambda r, z, i: (r * math.cos(f[i]), r * math.sin(f[i]), z); s.tafla([[p(1.62, -.55, i), p(1.62, -.55, i + 1), p(1.58, .50, i + 1), p(1.58, .50, i)] for i in range(n)], 'okno', 2.0)
    if lod == 0: s.toczona([(1.63, -.62, 'zloto'), (1.68, -.55, 'zloto'), (1.61, -.50)], n)
    return s


# ── karuzela, łańcuchy, brama ──────────────────────────────────────────────────────────────────────────────────────
def karuzela_stoi(lod):
    s = Siatka(lod); n = 48 if lod == 0 else 16; r = KARUZELA['r']; s.toczona([(r + 2.2, -.6, 'biel'), (r + 2.2, .28, 'biel'), (r + 1.3, .28, 'plyty'), (r + 1.3, .55, 'gladka'), (r + .35, .55, 'plyty'), (r + .35, .62)], n)
    if RUCHOME:
        with s.czesc(typ='obrot', srodek=(0, 0, 0), os=(0, 0, 1), okres=KARUZELA['okres']): s.dodaj(karuzela_kreci(lod))
    return s


def konik(s, masc, czaprak, caly=True):
    """Konik karuzeli w skoku, na złotym drążku; +x to przód, kopyta nad podłogą."""
    P = A((-.74, 0, 1.18), (-.46, 0, 1.31), (0, 0, 1.25), (.42, 0, 1.30), (.66, 0, 1.50), (.84, 0, 1.82), (.98, 0, 2.05), (1.22, 0, 1.94), (1.38, 0, 1.80)); r = A(.15, .32, .30, .33, .25, .18, .17, .13, .08)
    if s.lod: s.rura(P[[0, 2, 4, 6, 8]], r[[0, 1, 4, 6, 8]] * 1.1, masc, 4); s.pudlo(-.02, 0, 1.42, .6, .62, .2, czaprak); return
    s.rura(P, r, masc, 6, czapki=True); s.pudlo(-.04, 0, 1.40, .56, .66, .20, czaprak, faza=.07); s.rura([(0, 0, .1), (0, 0, 2.95)], .05, 'zloto', 5); s.toczona([(.0, 2.92, 'zloto'), (.12, 3.02, 'zloto'), (0, 3.14)], 6)
    if not caly: return
    for y in (-.16, .16): s.rura([(.42, y, 1.16), (.74, y, .98), (.72, y, .52)], [.12, .075, .05], masc, 4); s.rura([(-.50, y, 1.16), (-.70, y, .84), (-1.02, y, .56)], [.14, .08, .05], masc, 4)
    s.rura([(-.76, 0, 1.30), (-1.06, 0, 1.20), (-1.20, 0, .74)], [.05, .11, .03], 'zloto', 4); s.przekroj([(.52, 0, 1.68), (.72, 0, 1.98), (.90, 0, 2.20)], [(-.05, -.06), (.05, -.06), (.05, .10), (-.05, .10)], 'zloto', konce=True, gora=(-.6, 0, .8))


def karuzela_kreci(lod):
    """Tarcza z pasiastym namiotem. Koniki stoją w dwóch kręgach, zewnętrzny poza dachem, żeby było je widać z góry."""
    s = Siatka(lod); n = 48 if lod == 0 else 16; r, d = KARUZELA['r'], KARUZELA['dach']; P = ('koral', 'gladka'); s.toczona([(r + .25, .5, 'zloto'), (r + .25, .74, 'drewno'), (0, .74)], n)
    s.toczona([(2.1, .74, 'gladka'), (1.7, 1.3, 'zloto'), (1.6, 1.4, 'gladka'), (1.6, 4.9, 'zloto'), (2.4, 5.7)], n // 2)
    pasiasty(s, [(d, 5.35), (d * .72, 6.35), (d * .40, 7.7), (d * .13, 9.3), (.12, 9.75)] if lod == 0 else [(d, 5.35), (d * .4, 7.7), (.12, 9.75)], 16, P, 3 if lod == 0 else 2)
    choragiewka(s, 0, 0, 9.7, 2.2, 'miod')
    if lod == 0:
        lambrekin(s, d + .02, 5.38, 32, P); zarowki(s, d + .12, 5.36, 32)
        s.przekroj(np.column_stack([kr(d - .25, n), np.full(n, 5.22)]), [(-.06, -.05), (.06, -.05), (.06, .05), (-.06, .05)], ['linia', 'linia', None, 'linia'], zamknieta=True)
        for i in range(8): a = T2 * (i + .5) / 8; s.rura([(d * .93 * math.cos(a), d * .93 * math.sin(a), .74), (d * .93 * math.cos(a), d * .93 * math.sin(a), 5.35)], .10, 'zloto', 6)
        for i in range(12): a = T2 * i / 12; p = A(1.66 * math.cos(a), 1.66 * math.sin(a), 1.6); s.przekroj([p, p + (0, 0, 3.1)], [(-.05, -.04), (.05, -.04), (.05, .04), (-.05, .04)], 'linia', gora=(math.cos(a), math.sin(a), 0))
    else: s.przekroj(np.column_stack([kr(d + .05, n), np.full(n, 5.3)]), [(-.09, -.10), (.09, -.10), (.09, .10), (-.09, .10)], ['linia', 'linia', None, None], zamknieta=True)
    M, C = ('gladka', 'granat', 'gladka2', 'skora'), ('koral', 'miod', 'turkus2')
    for i in range(14):
        a = T2 * i / 14
        with s.wstaw((9.15 * math.cos(a), 9.15 * math.sin(a), .74 + .22 * (i % 2)), a + PI / 2, skala=1.12): konik(s, M[i % 4], C[i % 3])
    for i in range(9 if lod == 0 else 0):
        a = T2 * (i + .5) / 9
        with s.wstaw((5.3 * math.cos(a), 5.3 * math.sin(a), .74 + .2 * (i % 2)), a + PI / 2): konik(s, M[(i + 1) % 4], C[(i + 1) % 3], caly=False)
    return s


def lancuch_stoi(lod):
    s = Siatka(lod); n = 24 if lod == 0 else 9; h = LANCUCH['h']; s.toczona([(6.2, -.6, 'biel'), (6.2, .5, 'plyty'), (2.4, .5, 'gladka'), (1.6, 1.8, 'gladka'), (.95, h * .55, 'gladka'), (.85, h - 1.4, 'zloto'), (.85, h - 1.1)], n)
    if lod == 0:
        for i in range(4): a = np.linspace(0, T2 * 1.2, 30) + i * PI / 2; u = np.linspace(0, 1, 30); rr = 1.66 - .72 * u ** .6; s.przekroj(np.stack([rr * np.cos(a), rr * np.sin(a), 2.2 + (h - 4.4) * u], 1), [(-.05, -.05), (.05, -.05), (.05, .05), (-.05, .05)], 'linia')
    if RUCHOME:
        with s.czesc(typ='obrot', srodek=(0, 0, 0), os=(0, 0, 1), okres=LANCUCH['okres']): s.dodaj(lancuch_kreci(lod))
    return s


def lancuch_kreci(lod):
    """Pasiasty parasol z krzesełkami w pełnym biegu: łańcuchy odchylone o kąt z równowagi sił."""
    s = Siatka(lod); L = LANCUCH; n = 48 if lod == 0 else 16; h = L['h']; r = L['r'] + .35; s.toczona([(1.0, h - 1.3, 'gladka2'), (L['r'], h - .1, 'zloto'), (r, h + .2, 'zloto'), (r, h + .3)], n)
    pasiasty(s, [(r, h + .3), (r * .62, h + 1.5), (r * .26, h + 3.0), (.12, h + 4.6)] if lod == 0 else [(r, h + .3), (r * .3, h + 2.8), (.12, h + 4.6)], 16, ('turkus2', 'gladka'), 3 if lod == 0 else 2); choragiewka(s, 0, 0, h + 4.5, 2.2, 'koral')
    E = np.column_stack([kr(r - .3, n), np.full(n, h - .10)]); s.przekroj(E, [(-.08, -.05), (.08, -.05), (.08, .05), (-.08, .05)], ['linia', 'linia', None, 'linia'], zamknieta=True)
    if lod == 0: lambrekin(s, r + .02, h + .32, 32, ('turkus2', 'gladka'), .5); zarowki(s, r + .1, h + .26, 32)
    for i in range(L['miejsc']):
        a = T2 * i / L['miejsc']; u = A(math.cos(a), math.sin(a), 0); r = L['r'] - .3 - (1.6 if i % 2 else 0); p = u * r + (0, 0, h - .1); q = p + u * L['dl'] * math.sin(L['kat']) - A(0, 0, L['dl'] * math.cos(L['kat'])); t = A(-u[1], u[0], 0)
        for zn in (-1, 1) if lod == 0 else (0,): s.rura([p + t * zn * .12, q + t * zn * .26], .02 if lod == 0 else .05, 'zloto', 3)
        if lod == 0:
            with s.wstaw(q, a + PI / 2): s.pudlo(0, 0, -.55, .55, .5, .10, ('koral', 'turkus2', 'miod')[i % 3], faza=.03); s.pudlo(-.24, 0, -.5, .08, .5, .62, ('koral', 'turkus2', 'miod')[i % 3], faza=.03)
        else: s.pudlo(q[0], q[1], q[2] - .5, .6, .6, .6, 'koral')
    return s


def wagon(lod, przod=False, kolor='koral'):
    """Wagon na dwie pary, długość 2,9 m; +x to kierunek jazdy, początek na torze (między szynami). Składy różnią się barwą."""
    s = Siatka(lod); x = A(-1.45, -1.3, -.5, .5, 1.15, 1.45) if not przod else A(-1.45, -1.3, -.4, .6, 1.4, 2.15); w = A(.55, .82, .90, .90, .72 if przod else .82, .10 if przod else .55); d = A(.22, .12, .10, .10, .12, .30); g = A(.75, 1.0, .82, .80, .86, .42 if przod else .70)
    if lod: s.pudlo(0, 0, .15, 2.85, 1.75, .9, kolor); s.pudlo(0, 0, 1.05, 1.8, 1.3, .5, 'gladka'); return s
    G = np.stack([np.stack([x, -w, g], 1), np.stack([x, -w * 1.03, (g + d) / 2], 1), np.stack([x, -w * .8, d], 1), np.stack([x, w * .8, d], 1), np.stack([x, w * 1.03, (g + d) / 2], 1), np.stack([x, w, g], 1)], 1); s.siec(G, kolor, od=(0, 0, .6)); [s.tr([(q[0], q[i], q[i + 1]) if zn < 0 else (q[0], q[i + 1], q[i]) for i in range(1, 5)], kolor) for q, zn in ((G[0], 1), (G[-1], -1))]; s.siec(np.stack([np.stack([x, -w * .97, g - .03], 1), np.stack([x, w * .97, g - .03], 1)], 1), 'granat')
    for zn in (-1, 1): s.siec(np.stack([np.stack([x, zn * w * 1.045, (g + d) / 2 - .05], 1), np.stack([x, zn * w * 1.045, (g + d) / 2 + .07], 1)], 1), 'zloto', odwroc=zn > 0)
    for rz in (-.72, .42):
        for zn in (-.42, .42):
            s.pudlo(rz - .30, zn, .62, .16, .56, .92, 'turkus2', faza=.05); s.pudlo(rz, zn, .70, .5, .5, .14, 'turkus2')
            s.pudlo(rz - .05, zn, .92, .26, .38, .52, ('koral', 'miod', 'granat', 'gladka')[int(rz > 0) * 2 + int(zn > 0)], faza=.06); s.pudlo(rz - .05, zn, 1.46, .21, .20, .25, 'skora', faza=.05)
    if przod: s.pudlo(1.75, 0, .46, .1, .5, .12, 'linia')
    return s


def brama_l(lod):
    """Brama: trzy coraz niższe obręcze jedna za drugą, każda ze złotą krawędzią i światłem od spodu; po bokach kasy."""
    s = Siatka(lod); n = 33 if lod == 0 else 11
    for k, (R, H, y, g) in enumerate(((13.0, 15.0, 0, .95), (10.6, 12.2, 2.6, .8), (8.4, 9.7, 5.0, .68))):
        t = np.linspace(0, PI, n); P = np.stack([-R * np.cos(t), np.full(n, y), H * np.sin(t) ** .85 - .8 * (np.sin(t) < 1e-6)], 1); gr = g * (.55 + .75 * np.abs(np.cos(t)) ** 1.5); T = norm(np.gradient(P, axis=0)); N = norm(np.cross(T, A(0, 1, 0))); N = np.where((N[:, 2:] < 0) & (np.abs(N[:, 2:]) > .05), -N, N)
        zew = N * np.sign((N * (P - A(0, y, 0))).sum(1) + 1e-9)[:, None]
        q = lambda a, b: P + A(0, 1, 0) * a + zew * (gr * b)[:, None]
        for (a, b), (c, d), m in (((-.8, .35), (.8, .35), 'gladka'), ((.8, .35), (.5, -.5), 'gladka2'), ((.5, -.5), (-.5, -.5), 'linia' if lod == 0 else 'gladka2'), ((-.5, -.5), (-.8, .35), 'gladka')): s.siec(np.stack([q(a * g, b), q(c * g, d)], 1), m, gladko=False, od=P[:, None])
        if lod == 0: s.przekroj(q(-.82 * g, .36), [(-.07, -.07), (.07, -.07), (.07, .07), (-.07, .07)], 'zloto', gora=(0, 1, 0))
    for zn in (-1, 1):
        with s.wstaw((zn * 18.2, 1.8, 0)):
            s.slup(zaokr(3.6, 2.2, 1.0, 4 if lod == 0 else 2), -.6, .35, 'biel', 'plyty'); s.slup(zaokr(3.1, 1.8, .9, 4 if lod == 0 else 2), .35, 3.0, 'biel', 'gladka'); s.tafla([[(-2.0, -1.83, 1.0), (2.0, -1.83, 1.0), (2.0, -1.83, 2.6), (-2.0, -1.83, 2.6)]], 'okno', 1.0); s.slup(zaokr(4.2, 2.8, 1.4, 5 if lod == 0 else 2), 3.0, 3.28, 'gladka', 'gladka', faza=.08 if lod == 0 else 0)
    return s


def stragan(kolor):
    """Kiosk alejki: okrągła lada pod pasiastym parasolem."""
    def f(lod):
        s = Siatka(lod); n = 24 if lod == 0 else 8; s.toczona([(2.1, -.4, 'biel'), (2.1, 1.05, 'zloto'), (2.3, 1.1, 'drewno'), (2.3, 1.18, 'drewno'), (1.6, 1.18, 'gladka2'), (1.6, .3, 'plyty'), (1.0, .3)], n); s.toczona([(1.0, .3, 'gladka2'), (1.0, 2.7)], n // 2); P = (kolor, 'gladka')
        pasiasty(s, [(3.05, 2.55), (1.5, 3.25), (.12, 3.95)] if lod == 0 else [(3.05, 2.55), (.12, 3.95)], 12 if lod == 0 else 8, P, 3 if lod == 0 else 2)
        if lod == 0:
            lambrekin(s, 3.06, 2.57, 24, P, .30)
            s.przekroj(np.column_stack([kr(2.7, n), np.full(n, 2.50)]), [(-.05, -.04), (.05, -.04), (.05, .04), (-.05, .04)], ['linia', 'linia', None, 'linia'], zamknieta=True); s.toczona([(.22, 3.85, 'zloto'), (.16, 4.15, 'zloto'), (0, 4.4)], 8)
            for i in range(6): a = T2 * i / 6 + .2; s.pudlo(1.95 * math.cos(a), 1.95 * math.sin(a), 1.18, .30, .30, .22 + .10 * (i % 3), ('miod', 'koral', 'turkus2')[i % 3], kat=a)
        else: s.przekroj(np.column_stack([kr(2.9, n), np.full(n, 2.48)]), [(-.08, -.06), (.08, -.06), (.08, .06), (-.08, .06)], ['linia', 'linia', None, None], zamknieta=True)
        return s
    f.__doc__ = 'Kiosk alejki pod parasolem w pasy (%s).' % kolor; return f


def balony(lod):
    """Pęk balonów na sznurkach, przywiązany do małego stojaka."""
    s = Siatka(lod); L = los(17); K = ('koral', 'miod', 'turkus2', 'gladka', 'granat'); s.toczona([(.42, .1, 'gladka'), (.36, .5, 'zloto'), (0, .55)], 8 if lod == 0 else 5)
    for i in range(11):
        a, r = i * 2.39996, .78 * math.sqrt((i + .3) / 11); p = A(r * 1.35 * math.cos(a), r * 1.35 * math.sin(a), 4.1 + 1.2 * (1 - (r / .8) ** 2) + L.uniform(-.2, .2)); R = L.uniform(.42, .52)
        with s.wstaw(p): s.toczona([(0, -R * 1.25, K[i % 5]), (R * .62, -R * .72, K[i % 5]), (R, .05, K[i % 5]), (R * .72, R * .68, K[i % 5]), (0, R * .98)] if lod == 0 else [(0, -R * 1.2, K[i % 5]), (R, 0, K[i % 5]), (0, R)], 9 if lod == 0 else 4, prog=80)
        if lod == 0: s.rura([(0, 0, .5), p - (0, 0, R * 1.2)], .015, 'gladka2', 3)
    return s


def wieza(lod):
    """Wieża ze zjeżdżalnią: biało-czerwony skręcony trzon, ślizg spiralą dookoła, na górze taras pod pasiastym daszkiem."""
    s = Siatka(lod); n, m = (24, 12) if lod == 0 else (8, 4); H = 11.0; f = T2 * np.arange(n) / n; z = np.linspace(.3, H, m + 1); r = 2.5 - .75 * (z / H); kolory = (A(.72, .17, .085), A(.90, .84, .74))
    G = np.stack([np.stack([q * np.cos(f), q * np.sin(f), np.full(n, w)], 1) for q, w in zip(r, z)], 1); i = np.arange(n); j = (i + 1) % n; N = np.stack([np.cos(f), np.sin(f), np.full(n, .07)], 1)
    for k in range(m): c = np.array([kolory[int(((v / n) * 4 + k / m * 3) * 2) % 2] for v in range(n)]); s.kw(np.stack([G[i, k], G[j, k], G[j, k + 1], G[i, k + 1]], 1), 'gladka', np.stack([N[i], N[j], N[j], N[i]], 1), barwa=np.repeat(c, 6, 0))
    s.toczona([(3.4, -.6, 'biel'), (3.4, .3, 'plyty'), (2.4, .3)], n); s.toczona([(1.75, H - .5, 'gladka'), (2.7, H, 'zloto'), (2.7, H + .15, 'drewno'), (0, H + .15)], n)
    pasiasty(s, [(2.75, H + 2.5), (1.2, H + 3.5), (.1, H + 4.9)] if lod == 0 else [(2.75, H + 2.5), (.1, H + 4.9)], 12, ('koral', 'gladka'), 3 if lod == 0 else 2); choragiewka(s, 0, 0, H + 4.8, 1.9, 'turkus2')
    t = np.linspace(0, 1, 64 if lod == 0 else 22); a = PI * .5 - T2 * 2.75 * t; R = 3.05 + 1.15 * t ** .8; P = np.stack([R * np.cos(a), R * np.sin(a), H + .1 - (H - .35) * t ** .97], 1); s.przekroj(P, [(-.62, .42), (-.44, .0), (.44, .0), (.62, .42), (.50, .42), (.34, .10), (-.34, .10), (-.50, .42)] if lod == 0 else [(-.6, .4), (-.45, 0), (.45, 0), (.6, .4)], 'miod', gora=(0, 0, 1))
    if lod == 0:
        lambrekin(s, 2.76, H + 2.52, 24, ('koral', 'gladka'), .3); zarowki(s, 2.8, H + 2.45, 20)
        for b in T2 * np.arange(6) / 6: s.rura([(2.55 * math.cos(b), 2.55 * math.sin(b), H + .1), (2.55 * math.cos(b), 2.55 * math.sin(b), H + 2.55)], .07, 'zloto', 5)
        s.przekroj(np.column_stack([kr(2.6, n), np.full(n, H + 1.05)]), [(-.04, -.04), (.04, -.04), (.04, .04), (-.04, .04)], ['linia', 'zloto', 'zloto', 'zloto'], zamknieta=True)
        for q in range(5, 60, 9): p = P[q]; s.rura([(p[0], p[1], p[2]), (p[0] * .62, p[1] * .62, max(p[2] - 1.3, .3))], .06, 'gladka', 4)
        s.tafla([[(-.6, -2.52, .3), (.6, -2.52, .3), (.6, -2.40, 2.5), (-.6, -2.40, 2.5)]], 'drzwi', .6)
    return s


def samochodzik(s, kolor):
    """Autko z gumowym zderzakiem dookoła; +x to przód."""
    if s.lod: s.pudlo(0, 0, .1, 2.1, 1.35, .75, kolor); return
    o = zaokr(1.02, .66, .42, 4); s.slup(o, .10, .34, 'grafit', 'grafit'); G = np.stack([np.column_stack([o * q + (sh, 0), np.full(len(o), z)]) for q, z, sh in ((.97, .34, 0), (.93, .62, 0), (.70, .84, .06), (0, .88, .1))], 1); s.siec(G, kolor, zu=True, od=(0, 0, .4))
    s.pudlo(-.30, 0, .66, .62, .74, .16, 'granat'); s.pudlo(-.62, 0, .66, .14, .80, .62, 'gladka', faza=.05); s.pudlo(.62, 0, .58, .52, .16, .30, 'gladka', faza=.05); s.rura([(-.72, .0, .6), (-.80, .0, 2.0)], .025, 'zloto', 3); s.pudlo(-.80, 0, 1.98, .16, .16, .16, 'lampa')
    for y in (-.36, .36): s.pudlo(1.0, y, .46, .06, .2, .12, 'lampa')


def autodrom(lod):
    """Tor samochodzików: ciemna okrągła płyta z bandą, dwa kręgi autek jadą w przeciwne strony, nad nimi ażurowa korona ze światłami."""
    s = Siatka(lod); r = AUTODROM['r']; n = 48 if lod == 0 else 16; s.toczona([(r + 1.2, -.6, 'biel'), (r + 1.2, .3, 'plyty'), (r + .25, .3, 'gladka'), (r + .25, .95, 'zloto'), (r, .95, 'koral'), (r - .02, .36)], n); s.toczona([(r, .36, 'granat'), (0, .36)], n)
    if lod == 0:
        s.przekroj(np.column_stack([kr(r - .12, n), np.full(n, .80)]), [(-.04, -.05), (.04, -.05), (.04, .05), (-.04, .05)], 'liniaT', zamknieta=True); s.toczona([(1.2, .36, 'gladka'), (1.0, 1.0, 'zloto'), (0, 1.1)], 16); s.toczona([(4.72, .375, 'zloto'), (4.62, .375)], n)
    for i in range(6 if lod == 0 else 3):      # korona: łuki od bandy do masztu, z żarówkami
        a = T2 * i / (6 if lod == 0 else 3); d = A(math.cos(a), math.sin(a), 0); t = np.linspace(0, 1, 9 if lod == 0 else 4)[:, None]; P = d * (r + .1) * (1 - t) + (0, 0, 1) * (.9 + 5.6 * np.sin(t * PI / 2)); s.przekroj(P, [(-.09, -.12), (.09, -.12), (.09, .12), (-.09, .12)], ['linia', 'gladka', 'zloto', 'gladka'], gora=(0, 0, 1))
    choragiewka(s, 0, 0, 6.4, 2.0, 'miod')
    if RUCHOME:
        for k, D in enumerate(autodrom_kreci(lod)):
            with s.czesc(typ='obrot', srodek=(0, 0, 0), os=(0, 0, 1 if k == 0 else -1), okres=AUTODROM['okres'][k]): s.dodaj(D)
    return s


def autodrom_kreci(lod):
    """Dwa kręgi autek: zewnętrzny jedzie w lewo, wewnętrzny w prawo."""
    K = ('koral', 'turkus2', 'miod', 'gladka'); W = []
    for R, ile, zn in ((7.0, 8, 1), (3.1, 3, -1)):
        s = Siatka(lod)
        for i in range(ile):
            a = T2 * i / ile + .12 * math.sin(i * 2.1)
            with s.wstaw(((R + .45 * math.sin(i * 1.7)) * math.cos(a), (R + .45 * math.sin(i * 1.7)) * math.sin(a), .36), a + zn * PI / 2 + .16 * math.sin(i * 3.1)): samochodzik(s, K[(i + (zn < 0)) % 4])
        W.append(s)
    return W


STOJA = {'tor': tor_stoi, 'stacja': stacja, 'kolo': kolo_stoi, 'karuzela': karuzela_stoi, 'lancuch': lancuch_stoi, 'brama': brama_l, 'stragan-0': stragan('koral'), 'stragan-1': stragan('turkus2'), 'balony': balony, 'wieza': wieza, 'autodrom': autodrom}
RUCH = {**{f'{n}-{i}': (lambda l, p=p, k=k: wagon(l, p, k)) for n, p in (('wagon', False), ('czolo', True)) for i, k in enumerate(SKLADY)}, 'kolo-obrecz': kolo_kreci, **{'gondola-%d' % i: (lambda l, k=k: gondola(l, k)) for i, k in enumerate(BARWY_KABIN)}, 'karuzela-tarcza': karuzela_kreci, 'lancuch-korona': lancuch_kreci, 'autka-0': lambda l: autodrom_kreci(l)[0], 'autka-1': lambda l: autodrom_kreci(l)[1]}
if __name__ == '__main__':
    for D in (STOJA, RUCH):
        for n, f in D.items(): print('%-16s' % n, f(0).ile(), f(1).ile())
