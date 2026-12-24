# NARZĘDZIA PÓŁŚWIATKA: ciemne odmiany barw miasta i drobne klocki wspólne dla pięciu budynków dołu (styl: docs/nowa-gra/STYL-miasto-rozrywki.md, § 9).
# Te same zasady co na górze (warstwa, okap, linia), tylko materiał zużyty: mokry beton, blacha, rdza, gołe światło.
import math
import numpy as np
import elementy as E
from elementy import N, R, K

pi = math.pi
OBSYDIAN = E._k('obsydian', (.022, .023, .028))              # ściany „Cienia”
GRAFIT = E._k('grafit okapów', (.085, .082, .078))           # okapy i żebra „Cienia”: w dzień rysują warstwy
ZACIEK = E._k('zaciek', (.050, .047, .040))                  # brudny pas pod okapem
PLOTNO = E._k('stare płótno', (.36, .31, .22))               # płachty targu
SIATKA = E._k('sieć', (.060, .075, .070), .23)
ZAPLECZE = E._k('światło zaplecza', (.95, .60, .16), .81)    # żółta świetlówka
ZARNIK = E._k('żarnik', (1.0, .50, .16), .85)
BRAMA = E._k('brama', (.105, .095, .080), .23)
WODA_C = E._k('czarna woda', (.004, .020, .028))                # kanały i doki dołu: nie świeci, tylko odbija
PAS_Z = E._k('pas ostrzegawczy', (.42, .30, .035))


def los(*a): return E.los(*a)


def wstazka(P, T, szer, m, ku=None, kat=20.0):
    """Wstęga o stałej szerokości wzdłuż punktów P[n, 3], rozpięta w kierunku T[n, 3] (jednostkowe)."""
    P, T = np.asarray(P, float), np.asarray(T, float); S = np.stack([P - T * szer / 2, P + T * szer / 2], 1)
    E.plat(S, m, ku if ku is not None else (0, 1, 0), kat)


def okna_luzem(P, n, t, m=None, szer=4.2, wys=2.4, ziarno=1, udzial=1.0):
    """Pojedyncze zapalone okna: środki P[k, 3], normalne n[k, 3], kierunek poziomy t[k, 3]."""
    P, n, t = (np.asarray(q, float) for q in (P, n, t)); g = los(ziarno, len(P)); ok = g.random(len(P)) < udzial; P, n, t = P[ok], n[ok], t[ok]
    if not len(P): return
    a = t * szer / 2 * g.uniform(.6, 1.2, (len(P), 1)); h = np.array((0, 0, wys / 2)); c = P + n * .35; Q = np.stack([c - a - h, c + a - h, c + a + h, c - a + h], 1)
    kol = np.array([K(q) for q in ((m,) if m is not None else (E.SALA, E.SALA2, E.SALA2))])[g.integers(0, 1 if m is not None else 3, len(P))]; E.czworokaty(Q, kol, n)


def kaluze(x0, x1, y0, y1, z, ile=14, ziarno=1, r=(3, 9)):
    """Kałuże: płaskie plamy ciemnego szkła na posadzce (odbijają neony)."""
    g = los(ziarno, ile)
    for _ in range(ile): x, y = g.uniform(x0, x1), g.uniform(y0, y1); E.pokrywa(E.faluj(E.elipsa(g.uniform(*r), g.uniform(*r) * .6, 9, x, y, 2, g.uniform(0, 3)), .8, 3, g.uniform(0, 6)), z + .06, E.SZKLO_C)


def kabel(a, b, zwis=.08, r=.18, m=None, n=6, lampki=0, barwa=None, ziarno=1):
    """Kabel zwisający między punktami a i b; `lampki` — ile żarówek na nim wisi."""
    a, b = np.asarray(a, float), np.asarray(b, float); t = np.linspace(0, 1, n + 1)[:, None]; P = a + (b - a) * t; P[:, 2] -= zwis * np.linalg.norm(b - a) * 4 * t[:, 0] * (1 - t[:, 0]); R.rura(P, r, m or E.CIEMNE, 3, (False, False))
    if lampki:
        tt = (np.arange(lampki) + .5) / lampki; Q = a + (b - a) * tt[:, None]; Q[:, 2] -= zwis * np.linalg.norm(b - a) * 4 * tt * (1 - tt) + .55
        E.skrzynki(Q - (0, 0, .35), [(.7, .7, .7)], barwa or ZARNIK, 0.0, True)


def kladka(a, b, szer=3.0, m=None, porecz=True, swiatlo=None):
    """Kładka z blachy między punktami a i b (x, y, z), z poręczami i światłem od spodu."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d[:2]); u = np.array((d[0], d[1], 0)) / max(L, 1e-6); v = np.array((-u[1], u[0], 0)) * szer / 2; g = np.array((0, 0, .5)); m = m or E.BLACHA
    E.czworokaty([[a - v, a + v, b + v, b - v]], m, (0, 0, 1)); E.czworokaty([[a - v - g, a + v - g, b + v - g, b - v - g]], swiatlo or E.SPOD, (0, 0, -1))
    for s in (1, -1):
        E.czworokaty([[a + v * s - g, b + v * s - g, b + v * s, a + v * s]], m, tuple(v * s))
        if porecz: h = np.array((0, 0, 1.2)); R.rura([a + v * s + h, b + v * s + h], .09, E.RDZA, 3, (False, False))


def schodki(a, b, szer=2.4, stopni=None, m=None):
    """Proste schody z blachy od a (dół) do b (góra): bieg i policzki."""
    a, b = np.asarray(a, float), np.asarray(b, float); n = stopni or max(2, int(abs(b[2] - a[2]) / 1.4)); d = (b - a) / n; u = np.array((d[0], d[1], 0)); L = np.linalg.norm(u); v = np.array((-u[1], u[0], 0)) / max(L, 1e-6) * szer / 2; Q = []
    for i in range(n): p = a + d * i; q = p + (0, 0, d[2]); Q.append([q - v, q + v, q + u + v, q + u - v])
    E.czworokaty(Q, m or E.BLACHA, (0, 0, 1)); nn = np.cross(b - a, v); E.czworokaty([[a - v - (0, 0, .5), b - v - (0, 0, .5), b + v - (0, 0, .5), a + v - (0, 0, .5)]], E.SPOD, nn if nn[2] < 0 else -nn)      # spód biegu
    for s in (1, -1): h = np.array((0, 0, 1.2)); R.rura([a + v * s + h, b + v * s + h], .09, E.RDZA, 3, (False, False)); E.czworokaty([[a + v * s - (0, 0, .5), b + v * s - (0, 0, .5), b + v * s, a + v * s]], m or E.BLACHA, tuple(v * s))


def zbiornik(x, y, z, r=3.0, h=7.0, m=None, n=8):
    """Zbiornik na nogach: beczka z obręczą i rurą w dół."""
    m = m or E.RDZA; N.obrotowa(x, y, [(z + 1.6, 0.0, m), (z + 1.6, r, m), (z + 1.6 + h * .45, r, E.BLACHA), (z + 1.6 + h * .52, r, m), (z + 1.6 + h, r, m), (z + 2.1 + h, r * .2, None)], n)
    for a in range(3): q = a * 2.1; R.rura([(x + r * .8 * math.cos(q), y + r * .8 * math.sin(q), z), (x + r * .8 * math.cos(q), y + r * .8 * math.sin(q), z + 1.7)], .25, E.BLACHA, 3, (False, False))


def klima(P, n, ziarno=1):
    """Skrzynki wentylatorów na ścianie: P[k, 3], normalna n (wspólna)."""
    P = np.asarray(P, float).reshape(-1, 3); n = np.asarray(n, float); a = math.atan2(n[1], n[0]) - pi / 2
    if len(P): E.skrzynki(np.column_stack([P + n * .6, np.full(len(P), a)]), [(2.2, 1.2, 1.6)], E.BLACHA, 0.0, True)


def tlum(x0, x1, y0, y1, z, ile, ziarno=1):
    g = los(ziarno, ile); E.ludzie(np.column_stack([g.uniform(x0, x1, ile), g.uniform(y0, y1, ile), np.full(ile, z)]), ziarno)


# ── Dopisane po uwagach krytyków: numery malowane, barki, szyldy-kształty, pranie, sieci ażurowe ──
FARBA_W = E._k('wyblakła farba napisu', (.33, .31, .26))
ZIMNA = E._k('linia zimna', (.30, .46, .75), .81)             # cienki obrys haka „Cienia” nocą
WINO = E._k('okno w ciemnej czerwieni', (.42, .028, .035), .81)
WODA_D = E._k('woda doku podświetlona', (.005, .045, .062), .61)
_SEG = dict(a=(0, 1, .84, 1), b=(.72, 1, .5, 1), c=(.72, 1, 0, .5), d=(0, 1, 0, .16), e=(0, .28, 0, .5), f=(0, .28, .5, 1), g=(0, 1, .42, .58))
_ZNAK = {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', 'S': 'afgcd', 'K': 'fegbc', 'H': 'fegbc', 'E': 'afged', 'L': 'fed', 'A': 'efabcg', 'P': 'efabg', 'C': 'afed', 'U': 'fedcb'}


def cyfry(tekst, o, u, v, h, m=None, ku=(0, 1, 0)):
    """Numer malowany szablonem: znaki z siedmiu pasów, wysokość h; o — lewy dolny róg, u w prawo, v w górę."""
    o, u, v = (np.asarray(q, float) for q in (o, u, v)); w = h * .56; Q = []
    for i, zn in enumerate(tekst):
        p = o + u * i * w * 1.35
        for s in _ZNAK.get(zn, ''): x0, x1, y0, y1 = _SEG[s]; Q.append([p + u * x0 * w + v * y0 * h, p + u * x1 * w + v * y0 * h, p + u * x1 * w + v * y1 * h, p + u * x0 * w + v * y1 * h])
    E.czworokaty(Q, m or FARBA_W, ku)


def barka(x, y, dl=40.0, kier=0.0, ziarno=1, z=None, swiatlo=True):
    """Barka towarowa: płaski kadłub, skrzynie pod plandeką, budka sternika z jednym oknem (ok. 70 trójkątów)."""
    g = los(ziarno, dl); z = E.Z_WODY if z is None else z; b = dl * .14
    with N.obrot_z(x, y, z, kier):
        N.pudla([(-dl / 2, dl / 2, -b, b, -.6, 1.3)], (E.RDZA, E.CIEMNE, E.BLACHA)[g.integers(0, 3)], 'd'); N.pudla([(-dl / 2 + 1, dl / 2 - 1, -b + .7, b - .7, 1.3, 1.45)], E.BETON, 'd')
        P = np.column_stack([np.linspace(-dl * .34, dl * .22, 5), g.uniform(-b * .3, b * .3, 5), np.full(5, 1.45)]); E.skrzynki(P, np.column_stack([np.full(5, dl * .11), g.uniform(b * .9, b * 1.4, 5), g.uniform(1.6, 3.4, 5)]), np.array([K(q) for q in (PLOTNO, E.TKANINA[2], E.RDZA, E.BLACHA, E.TKANINA[4])])[g.integers(0, 5, 5)])
        N.pudla([(dl * .33, dl * .45, -b * .6, b * .6, 1.45, 5.2)], E.BLACHA, 'd')
        if swiatlo: E.czworokaty([[(dl * .33 - .05, -b * .45, 3.2), (dl * .33 - .05, b * .45, 3.2), (dl * .33 - .05, b * .45, 4.6), (dl * .33 - .05, -b * .45, 4.6)]], E.SALA2, (-1, 0, 0)); E.lampion((dl * .46, 0, 6.0), .45, n=4)


def szyld(p, n, barwa, ksztalt=0, wys=7.0, wysieg=3.2):
    """Szyld-kształt wystający prostopadle do ściany (widać go wzdłuż zaułka z obu stron): 0 pion z poprzeczkami, 1 romb, 2 strzała w dół, 3 koło.
    p — punkt na ścianie (środek szyldu), n — normalna ściany."""
    p, n = np.asarray(p, float), np.asarray(n, float); n = n / np.linalg.norm(n); t = np.array((-n[1], n[0], 0)); up = np.array((0, 0, 1.0)); c = p + n * (wysieg * .5 + .6); a, h = wysieg / 2, wys / 2
    if ksztalt == 0: obr = [[(-a * .35, -h), (a * .35, -h), (a * .35, h), (-a * .35, h)], [(-a, h * .5), (a, h * .5), (a, h * .72), (-a, h * .72)], [(-a, -h * .1), (a, -h * .1), (a, h * .12), (-a, h * .12)]]
    elif ksztalt == 1: obr = [[(0, -h * .7), (a, 0), (0, h * .7), (-a, 0)]]
    elif ksztalt == 2: obr = [[(-a * .4, 0), (a * .4, 0), (a * .4, h), (-a * .4, h)], [(-a, 0), (0, -h), (0, -h), (a, 0)]]
    else: k = np.linspace(0, 2 * pi, 9)[:-1]; r = min(a, h * .6); obr = [[(0, 0), (r * math.cos(k[i]), r * math.sin(k[i])), (r * math.cos(k[i + 1]), r * math.sin(k[i + 1])), (r * math.cos(k[i + 2]), r * math.sin(k[i + 2]))] for i in (0, 2, 4)] + [[(0, 0), (r * math.cos(k[6]), r * math.sin(k[6])), (r * math.cos(k[7]), r * math.sin(k[7])), (r, 0)]]
    Q = np.array([[c + n * x + up * y for x, y in o] for o in obr])
    for s in (1, -1): E.czworokaty(Q + t * .12 * s, barwa, t * s)
    R.rura([p + up * h * .8, c + up * h * .8 + n * a], .1, E.CIEMNE, 3, (False, False))


def pranie(a, b, ile=7, ziarno=1, zwis=.07):
    """Sznur z praniem między punktami a i b: cienka linka i kolorowe prostokąty tkaniny."""
    a, b = np.asarray(a, float), np.asarray(b, float); g = los(ziarno, ile); kabel(a, b, zwis, .07, n=4); t = (np.arange(ile) + g.uniform(.2, .8, ile)) / ile; L = np.linalg.norm(b - a); u = (b - a) / L; P = a + (b - a) * t[:, None]; P[:, 2] -= zwis * L * 4 * t * (1 - t)
    w_ = g.uniform(.7, 1.5, ile)[:, None]; h = g.uniform(1.1, 2.2, ile)[:, None] * np.array((0, 0, 1.0)); Q = np.stack([P - u * w_ - h, P + u * w_ - h, P + u * w_, P - u * w_], 1); kol = np.array([K(q) for q in (E.TKANINA[0], E.TKANINA[2], E.TKANINA[1], PLOTNO, E.TKANINA[0])])[g.integers(0, 5, ile)]
    n = np.array((-u[1], u[0], 0)); E.czworokaty(Q + n * .04, kol, n); E.czworokaty(Q - n * .04, kol, -n)


def siec_azurowa(rogi, oczek=7, zwis=.10, szer=.55, m=None):
    """Sieć ładunkowa: krata pasów z prześwitami (przez oczka z góry widać to, co pod spodem), widoczna z obu stron."""
    a, b, c, d = np.asarray(rogi, float); L = max(np.linalg.norm(c - a), np.linalg.norm(d - b)); m = m or SIATKA
    def pkt(u, v): P = a * ((1 - u) * (1 - v))[..., None] + b * (u * (1 - v))[..., None] + c * (u * v)[..., None] + d * ((1 - u) * v)[..., None]; P[..., 2] -= zwis * L * (16 * u * (1 - u) * v * (1 - v)) ** .8; return P
    t = np.linspace(0, 1, 7); k = (np.arange(oczek + 1)) / oczek; Q = []
    for q in k:
        for os_ in (0, 1):
            u, v = (np.full(7, q), t) if os_ == 0 else (t, np.full(7, q)); P = pkt(u, v); s = np.gradient(P, axis=0); s[:, 2] = 0; s /= np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-9); bok = np.stack([-s[:, 1], s[:, 0], 0 * s[:, 0]], 1) * szer / 2
            Q += [[P[i] - bok[i], P[i] + bok[i], P[i + 1] + bok[i + 1], P[i + 1] - bok[i + 1]] for i in range(6)]
    Q = np.array(Q); E.czworokaty(Q, m, (0, 0, 1)); E.czworokaty(Q - (0, 0, .08), m, (0, 0, -1))
