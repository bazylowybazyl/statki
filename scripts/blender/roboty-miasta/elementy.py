# ROBOTY MIASTA — ELEMENTY CIĘŻKICH MASZYN: płyty pancerza, przeguby, siłowniki z osobnym tłoczyskiem, kratki, klapy, lampy, stopnie, węże.
# Układ kości jak w `czlony.py` (początek w stawie, kończyna w −Z, +X przód, +Y na zewnątrz). Maszyna ma 4,5–7 m, więc szczelina, zaokrąglenie i oczko
# siatki są kilka razy większe niż u robota wzrostu człowieka, a stopnie, poręcze i klapy na miarę ludzkiej ręki pokazują jej skalę.
import numpy as np
from siatka import A, PI, norm
from sdf import (blisko, czesc, elipsoida, gdzie, kapsula, kula, loft, miekko, napis, obrot, odsun, polprzestrzen, prostokat, pudelko, roz, suma, symetria, szereg, toczenie, walec, wielokat, wkolo, wyciagniecie)
from kosci import Kosc, rama, _licz
import czlony as C

SM, RM, HM, GM = .015, .009, .0095, .026                                # szczelina, zaokrąglenie krawędzi, oczko siatki, grubość płyt
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
PRZOD, TYL, P3, ZP = 'x+', 'x-', 'pancerzSzary', 'zlotoPol'
SX, SY = (lambda f: symetria(f, 0)), (lambda f: symetria(f, 1))           # powtórzenie z tyłu i po prawej
OS = {'x': (1, 2), 'y': (0, 2), 'z': (0, 1)}                            # ściana → jej dwie współrzędne


def _sc(kier): return 'xyz'.index(kier[0]), 1 if kier[1] == '+' else -1, OS[kier[0]]


# ── kształty ──

def tarcza(pkt, r1, r2=None, gr=.07, y=0.0, f=.006):
    """Płaska łapa przegubu (kapsuła w płaszczyźnie XZ) o grubości `gr` w miejscu `y`; `pkt`: [(x, z), (x, z)]."""
    (x0, z0), (x1, z1) = pkt; return wyciagniecie(lambda a, b: kapsula((z0, x0, 0), (z1, x1, 0), r1, r1 if r2 is None else r2)([a, b, np.zeros_like(a)]), gr, f, (0, y, 0), 'y')


def bok(P, gr, y=0.0, r=.01, f=.006):
    """Płyta o kształcie z boku: punkty (x, z), grubość wzdłuż Y."""
    return wyciagniecie(wielokat([(z, x) for x, z in P], r), gr, f, (0, y, 0), 'y')


# ── wycięcia (ujemne w środku) ──

def pole(kier, u, v, a, b, r=.03, m=0.0):
    """Zaokrąglony prostokąt na ścianie `kier` ('x+' … 'z-'), środek (u, v), `m` > 0 zmniejsza."""
    i, zn, (j, k) = _sc(kier); q = prostokat(a - 2 * m, b - 2 * m, max(r - m, .001), (u, v)); return lambda p: np.maximum(q(p[j], p[k]), -zn * p[i])


def ramka(kier, u, v, a, b, r=.03, w=SM):
    """Szczelina po obrysie prostokąta na ścianie."""
    i, zn, (j, k) = _sc(kier); q = prostokat(a, b, r, (u, v)); return lambda p: np.maximum(np.abs(q(p[j], p[k])) - w / 2, -zn * p[i])


def kratka(kier, u, v, a, b, krok=.055, szer=.028, pion=False):
    """Szczeliny wentylacji w prostokącie, poziome co `krok` (`pion`: pionowe), ułożone symetrycznie."""
    P = pole(kier, u, v, a, b, .015); _, _, (j, k) = _sc(kier); o, s = (j, u) if pion else (k, v); n = int((a if pion else b) / krok); sh = 100 * krok + (krok / 2 if n % 2 else 0) - s
    return lambda p: np.maximum(P(p), np.abs((p[o] + sh) % krok - krok / 2) - szer / 2)


def pion(kier, u, v0=-9.0, v1=9.0, w=SM):
    """Pionowa szczelina na ścianie `kier` w miejscu `u`."""
    i, zn, (j, k) = _sc(kier); return lambda p: np.maximum(np.maximum(np.abs(p[j] - u) - w / 2, -zn * p[i]), np.maximum(v0 - p[k], p[k] - v1))


def plaska(n, d, w=SM):
    """Szczelina wzdłuż płaszczyzny n·p = d."""
    n = norm(A(*n)); return lambda p: np.abs(p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d) - w / 2


def scieta(n, q):
    """Półprzestrzeń do ścięcia bryły: płaszczyzna o normalnej `n` przez punkt `q`."""
    n = norm(A(*n)); return polprzestrzen(n, float(n @ A(*q)))


def strona(n, d):
    """Obszar po stronie przeciwnej do `n` (do tonów płyt)."""
    n = norm(A(*n)); return lambda p: p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d


def szczyt(K, S, x, y, z0=4.0):
    """(punkt, normalna) na wierzchu bryły `S` nad miejscem (x, y)."""
    return K.na(S, (x, y, z0), (0, 0, -1))


def zebra(kier, u, v, a, b, sz=.07, skos=1.0):
    """Ukośne pasy ostrzegawcze w prostokącie: co drugi pas."""
    P = pole(kier, u, v, a, b, .01); _, _, (j, k) = _sc(kier); return lambda p: np.maximum(P(p), np.abs((p[j] + skos * p[k] + 100 * sz) % (2 * sz) - sz) * .7071 - sz * .3535)


# ── śruby, klapy, napisy ──

def trafienie(K, S, p, d):
    """(punkt, normalna) na powierzchni `S` albo None, gdy prosta ją mija."""
    q, n = K.na(S, p, d); return (q, n) if abs(float(_licz(S, q[None])[0])) < .003 and np.linalg.norm(n) > .5 else None


def sr(K, p, n, r=.019, mat='stal'):
    """Śruba z łbem sześciokątnym i podkładką."""
    if K.lod: return
    K.sk.naklejka = True                                                 # śruba nie rzuca cienia na płytę: róg wielkiej blachy schowany pod łbem ciągnąłby smugę
    with K.sk.wstaw(p, rama(n)): K.sk.obrotowa([(r * 1.5, -r * .25), (r * 1.5, r * .12), (r * 1.36, r * .22), (r * 1.02, r * .22)], 14, mat, kat=25); K.sk.obrotowa([(r, r * .18), (r, r * .70), (r * .86, r * .84), (0, r * .84)], 6, mat, kat=20)
    K.sk.naklejka = False


def rogi(kier, u, v, a, b, dal=2.5):
    """Cztery punkty przed ścianą `kier` w rogach prostokąta i kierunek do niej."""
    i, zn, (j, k) = _sc(kier); W = []
    for s in (-1, 1):
        for t in (-1, 1): p, d = [0, 0, 0], [0, 0, 0]; p[i] = zn * dal; d[i] = -zn; p[j] = u + s * a / 2; p[k] = v + t * b / 2; W.append((tuple(p), tuple(d)))
    return W


def rzad(kier, u0, v0, u1, v1, n, dal=2.5):
    """`n` punktów na odcinku ściany."""
    i, zn, (j, k) = _sc(kier); W = []
    for t in np.linspace(0, 1, n): p, d = [0, 0, 0], [0, 0, 0]; p[i] = zn * dal; d[i] = -zn; p[j] = u0 + (u1 - u0) * t; p[k] = v0 + (v1 - v0) * t; W.append((tuple(p), tuple(d)))
    return W


def sruby(K, S, punkty, r=.019, mat='stal'):
    """Śruby na powierzchni `S`; punkt, z którego prosta nie trafia w bryłę (ścięty róg), odpada."""
    if K.lod: return
    for p, d in punkty:
        t = trafienie(K, S, p, d)
        if t: sr(K, *t, r, mat)


def farbaM(K, S, tekst, wys, kier, u, v, obr=0.0, mat='farba'):
    """Napis na płycie."""
    if K.lod == 0: C.farba(K, S, tekst, wys, kier, u, v, obr, mat=mat, h=max(.0026, wys / 26), gr=max(.0032, wys / 22))      # warstwa farby musi mieć co najmniej dwa oczka, inaczej litery się rwą


def nalepka(K, S, kier, u, v, w=(.17, .125)):
    """Żółta tabliczka ostrzegawcza z trójkątem na płycie."""
    if K.lod: return
    i, zn, (j, k) = _sc(kier); p, d = [0, 0, 0], [0, 0, 0]; p[i] = zn * 2.5; d[i] = -zn; p[j] = u; p[k] = v; t = trafienie(K, S, tuple(p), tuple(d))
    if not t: return
    a, b = w; g = b * .70; K.sk.naklejka = True
    with K.sk.wstaw(t[0], rama(t[1], Z if kier[0] != 'z' else X)):
        K.sk.pudlo((0, 0, .0010), (a, b, .0064), 'czern', .0015); K.sk.pudlo((0, 0, .0020), (a * .94, b * .91, .0060), 'odblask', .0012)
        for s, z, m in ((1.0, .0056, 'czern'), (.66, .0062, 'odblask')): K.sk.tr([[(-g * .60 * s, -g * .42 * s - g * .08, z), (g * .60 * s, -g * .42 * s - g * .08, z), (0, g * .60 * s - g * .08, z)]], m)
        K.sk.pudlo((0, -g * .06, .0064), (g * .09, g * .30, .0012), 'czern'); K.sk.pudlo((0, -g * .30, .0064), (g * .09, g * .08, .0012), 'czern')
    K.sk.naklejka = False


def klapaS(K, S, kier, u, v, a, b, r=.03, uchwyt=True, zaw=True, napis_=None):
    """Klapa serwisowa: szczelina, cztery śruby, zawiasy i uchwyt na dłoń. Zwraca wycięcie do płyt."""
    if K.lod == 0:
        sruby(K, S, rogi(kier, u, v, a - .075, b - .075), .0125); i, zn, (j, k) = _sc(kier); up = Z if kier[0] != 'z' else X
        if uchwyt:
            p, d = [0, 0, 0], [0, 0, 0]; p[i] = zn * 2.5; d[i] = -zn; p[j] = u + a * .24; p[k] = v; t = trafienie(K, S, tuple(p), tuple(d))
            if t:
                with K.sk.wstaw(t[0], rama(t[1], up)): K.rura([(0, -.055, -.006), (0, -.055, .022), (0, -.042, .034), (0, .042, .034), (0, .055, .022), (0, .055, -.006)], .0085, 'szczotka', 10)
        if zaw:
            for t in (-.28, .28):
                p, d = [0, 0, 0], [0, 0, 0]; p[i] = zn * 2.5; d[i] = -zn; p[j] = u - a / 2; p[k] = v + t * b; h = trafienie(K, S, tuple(p), tuple(d))
                if h:
                    with K.sk.wstaw(h[0], rama(h[1], up)): K.sk.walec((0, -.030, .004), .013, .060, 12, 'szczotka', 'y')
        if napis_: farbaM(K, S, napis_, min(.05, b * .16), kier, u, v - b * .30)
    return ramka(kier, u, v, a, b, r)


# ── płyty ──

def plytyM(K, S, rdzen, ciecia, h=HM, hr=.018, r=RM, R=1.3, c=(0, 0, 0), szare=None, barwne=None, mat='pancerz', strefy=()):
    """Skorupa `S` pocięta szczelinami, pod nią ciemny rdzeń. `szare`, `barwne`: obszary w drugim tonie i w barwie zadania (ujemne w środku), `strefy`: [(materiał, obszar)] przed nimi."""
    f = roz(S, *ciecia, r=r if K.lod == 0 else 0) if ciecia else S; O = [(m, g) for m, g in (*strefy, ('barwny', barwne), ('pancerzSzary', szare)) if g is not None]
    if not O: K.bryla(f, mat, h, R=R, c=c)
    else:
        for i, (m, g) in enumerate(O):
            wcz = [q for _, q in O[:i]]; K.bryla(lambda p, g=g, wcz=wcz: np.maximum.reduce([f(p), g(p)] + [-q(p) for q in wcz]), m, h, R=R, c=c, chowa=False, kraw=f)
        K.bryla(lambda p: np.maximum.reduce([f(p)] + [-q(p) for _, q in O]), mat, h, R=R, c=c, chowa=False, kraw=f); K.oslona(f, R, c)
    if rdzen is not None: K.bryla(rdzen, 'kompozyt', hr, R=R, c=c)
    return f


def wstawka(K, fun, c=(0, 0, 0), q=1.0, Rm=None):
    """Gotowa część innej skali (obręcz, mieszek Pierścienia) jako kawałek tej kości."""
    Rm = np.eye(3) if Rm is None else np.asarray(Rm, float); T = Kosc(K.nazwa, K.lod); T.sk = K.sk; c = A(*c)
    with K.sk.wstaw(c, Rm * q): fun(T)
    for b in T.bryly:
        f = b['f']; b['f'] = (lambda p, f=f: q * f([(Rm[0, i] * (p[0] - c[0]) + Rm[1, i] * (p[1] - c[1]) + Rm[2, i] * (p[2] - c[2])) / q for i in range(3)])); b['h'] *= q; b['R'] *= q; b['c'] = tuple(c + Rm @ (A(*b['c']) * q)); K.bryly.append(b)


# ── przeguby i siłowniki ──

def przegub(K, r, w, c=(0, 0, 0), os=Y, kapsel='pancerz', ile=10, strony=(1, 1), pierscien=ZP, bok='kompozyt'):
    """Ciężki przegub: ciemny bęben z rowkami, stalowy kołnierz, złoty pierścień, wklęsła pokrywa ze śrubami i piastą."""
    n = [64, 24, 10][K.lod]; h = w / 2
    with K.sk.wstaw(c, rama(os, X)):
        if K.lod == 2: K.sk.walec((0, 0, -h), r, w, n, bok); return
        g = min(h * .5, r * .5); b = [(r * .965, 0), (r * .965, h - g * 1.5), (r * .91, h - g * 1.44), (r * .91, h - g * 1.24), (r * .965, h - g * 1.18), (r * .965, h - g * .92), (r * .91, h - g * .86), (r * .91, h - g * .66), (r * .965, h - g * .60), (r, h - g * .54), (r, h - r * .075), (r * .972, h - r * .045), (r * .90, h - r * .045)]
        k = [(r * .895, h - r * .072), (r * .800, h - r * .060), (r * .794, h - r * .045)]
        d = [(r * .780, h - r * .045), (r * .776, h - r * .008), (r * .750, h + r * .022), (r * .60, h + r * .045), (r * .515, h + r * .048), (r * .500, h + r * .030), (r * .490, h - r * .060), (r * .365, h - r * .075), (r * .350, h - r * .050), (r * .240, h - r * .045), (r * .230, h + r * .006), (r * .195, h + r * .028), (0, h + r * .028)]
        for zn, jest in zip((1, -1), strony):
            p = b + k + (d if jest else [(r * .785, h - r * .06), (0, h - r * .06)]); mt = [bok] * 8 + ['szczotka'] * 4 + ['czern', 'czern', pierscien, 'czern'] + (['czern'] + [kapsel] * 5 + ['szczotka', 'czern', 'szczotka', 'szczotka', 'czern', 'chrom', 'chrom'] if jest else ['kompozyt'] * 2)
            q = [(x, zn * y) for x, y in p]; K.sk.obrotowa(q if zn > 0 else q[::-1], n, mt if zn > 0 else mt[::-1], kat=30)
            if jest and K.lod == 0 and ile:
                for i in range(ile): t = 2 * PI * (i + .5) / ile; sr(K, (r * .665 * np.cos(t), r * .665 * np.sin(t), zn * (h + r * .036)), (0, 0, zn), r * .052)


def zaslepka(K, x, z, y, r=.10, strony=(1, -1)):
    """Pokrywa osi na zewnętrznej stronie łapy przegubu: kołnierz, śruby i piasta."""
    if K.lod == 2: return
    n = [40, 16][K.lod]
    for s in strony:
        with K.sk.wstaw((x, s * y, z), rama((0, s, 0), X)):
            K.sk.obrotowa([(r, -.012), (r, r * .10), (r * .93, r * .19), (r * .60, r * .22), (r * .56, r * .13), (r * .38, r * .13), (r * .34, r * .26), (0, r * .28)], n, ['szczotka', 'szczotka', 'pancerz', 'czern', 'kompozyt', ZP, 'chrom'], kat=30)
            if K.lod == 0: [sr(K, (r * .765 * np.cos(t), r * .765 * np.sin(t), r * .205), Z, r * .085) for t in np.linspace(0, 2 * PI, 8, endpoint=False)]


def zebatka(K, r, gr, y, zebow=28, mat='szczotka', h=.0095, otw=8):
    """Koło zębate przekładni w płaszczyźnie XZ, oś w zerze; na dalszych poziomach gładkie."""
    def f(a, b):
        ro = np.sqrt(a * a + b * b); fi = np.arctan2(b, a); d = ro - r - (r * .034 * np.clip(2.4 * np.cos(zebow * fi), -1, 1) if K.lod == 0 else 0)
        if K.lod < 2 and otw: g = (fi + PI) % (2 * PI / otw) - PI / otw; d = np.maximum(d, r * .10 - np.sqrt(np.maximum(ro * ro + (r * .86) ** 2 - 2 * ro * r * .86 * np.cos(g), 0)))
        return d
    K.bryla(wyciagniecie(f, gr, .007, (0, y, 0), 'y'), mat, h, R=r * 1.25, c=(0, y, 0))


def kogut(K, p, n=Z, r=.060):
    """Ostrzegawcza lampa w barwie zadania; miga razem ze światłami awaryjnymi (oba kierunkowskazy)."""
    if K.lod == 2: return
    m = [28, 12][K.lod]
    with K.sk.wstaw(p, rama(n)):
        K.sk.obrotowa([(r * 1.25, -.02), (r * 1.25, r * .35), (r * 1.05, r * .45), (r * .9, r * .45)], m, ['kompozyt', 'szczotka', 'kompozyt'], kat=30); K.sk.obrotowa([(r * .92, r * .44), (r * .92, r * 1.35), (r * .72, r * 1.75), (r * .36, r * 1.95), (0, r * 2.0)], m, 'barwny', sw='kierL', ton=1.0, kat=50)


def _ucho(K, r, w, mat='grafit'):
    """Ucho siłownika w zerze, sworzeń wzdłuż Y."""
    n = [24, 10, 6][K.lod]; h = w / 2
    with K.sk.wstaw((0, 0, 0), rama(Y)): K.sk.obrotowa([(0, -h * 1.22), (r * .50, -h * 1.22), (r * .56, -h * 1.02), (r * .60, -h), (r * .94, -h), (r, -h * .86), (r, h * .86), (r * .94, h), (r * .60, h), (r * .56, h * 1.02), (r * .50, h * 1.22), (0, h * 1.22)], n, ['chrom', 'chrom', 'czern', mat, mat, mat, mat, mat, 'czern', 'chrom', 'chrom'], kat=28)


def korpusS(K, r, L, y=(0.0,), mat='grafit', opaska='barwny'):
    """Korpusy siłowników: ucho w zerze, lufa wzdłuż +Z o długości `L`, przewód wzdłuż lufy. `y`: ile i gdzie w poprzek."""
    n = [32, 14, 7][K.lod]
    for q in y:
        with K.sk.wstaw((0, q, 0)):
            if K.lod == 2: K.sk.walec((0, 0, 0), r, L, n, mat); continue
            _ucho(K, r * .98, r * 1.5, mat); a = min(r * 2.2, L * .3)
            K.sk.obrotowa([(0, r * .3), (r * .7, r * .3), (r * .97, r * .8), (r * 1.06, r * .95), (r * 1.06, r * 1.55), (r * .97, r * 1.68), (r * .90, r * 1.7), (r * .90, a + r * .6), (r * .935, a + r * .62), (r * .935, a + r * 1.3), (r * .90, a + r * 1.32), (r * .90, L - r * 1.7), (r * 1.0, L - r * 1.6), (r * 1.10, L - r * 1.35), (r * 1.10, L - r * .28), (r * 1.02, L - r * .16), (r * .80, L - r * .10), (r * .74, L), (r * .52, L)], n, [mat] * 3 + ['szczotka'] + [mat] * 4 + [opaska] + [mat] * 3 + ['szczotka'] * 3 + ['kompozyt'] * 3, kat=28)
            if K.lod == 0:
                K.sk.pudlo((r * 1.12, 0, r * 1.25), (r * .5, r * .6, r * .6), 'szczotka', r * .06); K.sk.pudlo((r * 1.18, 0, L - r * .8), (r * .42, r * .6, r * .6), 'szczotka', r * .06); K.rura([(r * 1.3, 0, r * 1.4), (r * 1.34, 0, r * 2.4), (r * 1.18, 0, r * 3.2), (r * 1.18, 0, L - r * 2.0), (r * 1.26, 0, L - r * 1.0)], r * .17, 'szczotka', 8)
                for i in range(6): t = 2 * PI * (i + .5) / 6; sr(K, (r * .92 * np.cos(t), r * .92 * np.sin(t), L - r * .14), Z, r * .085)


def tloczyskoS(K, r, L, y=(0.0,)):
    """Tłoczyska: ucho w zerze, chromowany pręt w stronę korpusu (−Z)."""
    n = [28, 12, 6][K.lod]
    for q in y:
        with K.sk.wstaw((0, q, 0)):
            K.sk.walec((0, 0, -L), r * .52, L - r * .5, n, 'chrom', denka=False)
            if K.lod < 2: _ucho(K, r * .86, r * 1.5, 'szczotka'); K.sk.obrotowa([(r * .52, -r * 1.75), (r * .72, -r * 1.68), (r * .72, -r * 1.05), (r * .80, -r * .95), (r * .80, -r * .3), (0, -r * .3)], n, ['szczotka', 'szczotka', 'szczotka', 'grafit', 'grafit'], kat=28)


def uchaS(K, p, r, w, dl=.12, kier=(-1, 0, 0), y=(0.0,), mat='pancerzSzary'):
    """Widelec na sworzeń siłownika: po dwie płytki z każdej strony ucha, wyrastające z kończyny przeciwnie do `kier`."""
    k = norm(A(*kier)); p = A(*p); os = norm(np.cross(k, A(*Y))); B = []
    for q in y:
        for s in (-1, 1): c = p + A(0, q + s * (w / 2 + r * .24), 0); B.append(wyciagniecie(lambda u, v, a=float(c @ k), b=float(c @ os): kapsula((a, b, 0), (a - dl, b, 0), r * 1.02, r * 1.5)([u, v, np.zeros_like(u)]), r * .34, .004)); B[-1] = (lambda p_, f=B[-1], c=c: f([p_[0] * k[0] + p_[2] * k[2], p_[0] * os[0] + p_[2] * os[2], p_[1] - c[1]]))
    K.bryla(suma(*B), mat, .008, R=max(.3, dl * 2.5 + r * 3 + max(map(abs, y))), c=tuple(p))


# ── osprzęt ──

def waz(K, P, r=.022, mat='guma', konce=True):
    """Wąż hydrauliczny z zakutymi końcówkami."""
    if K.lod == 2: return
    K.rura(P, r, mat, 12, 9); P = np.asarray(P, float)
    if K.lod == 0 and konce:
        for q, d in ((P[0], P[1] - P[0]), (P[-1], P[-2] - P[-1])):
            with K.sk.wstaw(q, rama(d)): K.sk.obrotowa([(r * 1.45, -r), (r * 1.45, r * 1.2), (r * 1.20, r * 1.5), (r * 1.20, r * 3.2), (r * 1.02, r * 3.4)], 12, 'szczotka', kat=28)


def wiazka(K, P, ile=3, odst=.052, r=.020, os=Y, klamry=()):
    """Równoległe węże i stalowe klamry w podanych miejscach drogi (0…1)."""
    P = np.asarray(P, float); o = A(*os)
    for i in range(ile): waz(K, P + o * odst * (i - (ile - 1) / 2), r)
    if K.lod == 0:
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        for t in klamry:
            g = t * d[-1]; i = min(int(np.searchsorted(d, g, 'right')) - 1, len(P) - 2); q = P[i] + (P[i + 1] - P[i]) * (g - d[i]) / (d[i + 1] - d[i]); Rm = rama(P[i + 1] - P[i], os); w = odst * ile + r * .8; u = np.abs(Rm.T @ o)
            with K.sk.wstaw(q, Rm): K.sk.pudlo((0, 0, 0), (w, r * 2.9, .034) if u[0] > u[1] else (r * 2.9, w, .034), 'szczotka', .005)


def reflektor(K, p, n, w=.26, h=.11, up=Z, ile=1):
    """Lampa robocza: żebrowana obudowa i jasny klosz."""
    with K.sk.wstaw(p, rama(n, up)):
        K.sk.pudlo((0, 0, -.030), (w, h, .075), 'kompozyt', .012 if K.lod < 2 else 0); K.sk.pudlo((0, 0, .008), (w * .92, h * .80, .014), 'klosz', .004 if K.lod < 2 else 0)
        for i in range(ile): x = (i - (ile - 1) / 2) * w * .9 / ile; K.sk.pudlo((x, 0, .0165), (w * .80 / ile, h * .60, .004), 'klosz', .0015, 'glowne', 1.0)
        if K.lod == 0:
            for i in range(5): K.sk.pudlo(((i - 2) * w * .19, 0, -.078), (.012, h * .86, .030), 'kompozyt', .003)


def szczeble(K, c, n, ile, krok=.28, szer=.34, odst=.085, r=.0125, up=Z, mat='zloto'):
    """Klamry do wchodzenia, jedna nad drugą, na ścianie o normalnej `n`."""
    if K.lod == 2: return
    Rm = rama(n, up)
    for i in range(ile):
        with K.sk.wstaw(A(*c) + A(*up) * krok * (i - (ile - 1) / 2), Rm): K.rura([(-szer / 2, 0, -.012), (-szer / 2, 0, odst * .62), (-szer / 2 + odst * .38, 0, odst), (szer / 2 - odst * .38, 0, odst), (szer / 2, 0, odst * .62), (szer / 2, 0, -.012)], r, mat, 10)


def porecz(K, P, wys=.95, slupki=(), r=.018, mat='zloto', srodek=True):
    """Poręcz pomostu: górna i środkowa rura po punktach podłogi, słupki w podanych punktach."""
    if K.lod == 2: return
    P = np.asarray(P, float); K.sk.rura(P + A(0, 0, wys), r, [10, 6, 4][K.lod], mat)
    if srodek: K.sk.rura(P + A(0, 0, wys * .52), r * .8, [8, 5, 4][K.lod], mat)
    for q in slupki: K.sk.walec(tuple(q), r, wys + P[:, 2].max() - q[2], [10, 6, 4][K.lod], mat)


def ucho(K, p, n, r=.055, up=Z):
    """Ucho do podnoszenia maszyny."""
    if K.lod: return
    t = np.linspace(-20, 200, 13) * PI / 180
    with K.sk.wstaw(p, rama(n, up)): K.sk.rura(np.stack([r * np.cos(t), np.zeros_like(t), r * .8 + r * np.sin(t)], 1), r * .26, 10, 'szczotka'); K.sk.obrotowa([(r * 1.5, -.004), (r * 1.5, r * .14), (r * 1.3, r * .24), (0, r * .24)], 18, 'szczotka', kat=28)


def wentylator(K, c, n, r=.24, lopat=9, up=Z):
    """Wentylator chłodnicy w okrągłej osłonie."""
    if K.lod == 2: return
    m = [44, 18][K.lod]; K.sk.naklejka = True
    with K.sk.wstaw(c, rama(n, up)):
        K.sk.obrotowa([(r * .90, -.05), (r * .90, .012), (r * .94, .020), (r * 1.05, .020), (r * 1.10, .008), (r * 1.10, -.05)], m, ['kompozyt', 'szczotka', 'szczotka', 'szczotka', 'kompozyt'], kat=30); K.sk.obrotowa([(0, -.05), (r * .90, -.05)], m, 'czern', odwroc=True); K.sk.obrotowa([(r * .26, -.045), (r * .26, .006), (r * .20, .016), (0, .016)], m, ['kompozyt', 'kompozyt', 'zloto'], kat=30)
        for i in range(lopat):
            t = 2 * PI * i / lopat
            with K.sk.wstaw((0, 0, -.016), obrot(Z, np.degrees(t)) @ obrot(X, 32)): K.sk.pudlo((r * .57, 0, 0), (r * .62, r * .30, .008), 'grafit', .002)
        if K.lod == 0:
            for q in (.42, .66): t = np.linspace(0, 2 * PI, 37); K.sk.rura(np.stack([r * q * np.cos(t), r * q * np.sin(t), np.full_like(t, .020)], 1), .006, 6, 'szczotka', zamknij=True)
            for i in range(4): t = PI / 4 + PI / 2 * i; K.sk.rura(np.array([(r * .22 * np.cos(t), r * .22 * np.sin(t), .022), (r * .98 * np.cos(t), r * .98 * np.sin(t), .020)]), .007, 6, 'szczotka')
    K.sk.naklejka = False


def zbiornik(K, a, b, r, mat='szczotka', opaski=(.22, .78)):
    """Zbiornik ciśnieniowy od `a` do `b` ze złotymi opaskami i zaworem."""
    a, b = A(*a), A(*b); L = np.linalg.norm(b - a); n = [40, 16, 8][K.lod]
    with K.sk.wstaw(a, rama(b - a)):
        t = np.linspace(0, PI / 2, [9, 4, 2][K.lod]); prof = [(r * np.sin(q), r * .55 * (1 - np.cos(q))) for q in t] + [(r * np.cos(q), L - r * .55 + r * .55 * np.sin(q)) for q in t]; K.sk.obrotowa(prof, n, mat, kat=40)
        if K.lod < 2:
            for q in opaski: K.sk.obrotowa([(r * .99, L * q - .026), (r * 1.045, L * q - .024), (r * 1.045, L * q + .024), (r * .99, L * q + .026)], n, ZP, kat=30)
        if K.lod == 0: K.sk.obrotowa([(r * .20, L - .01), (r * .20, L + .035), (r * .30, L + .036), (r * .30, L + .058), (r * .16, L + .062), (r * .16, L + .09), (0, L + .09)], 16, 'grafit', kat=30)


def obreczM(K, rx, ry, c, q=2.5, poch=10.0, sek=4):
    """Świecąca obręcz Pierścienia o półosiach `rx`, `ry` i `q` razy grubszym przekroju: wspólny znak rodziny."""
    O = dict(rx=rx / q, ry=ry / q, z=0.0, poch=poch); wstawka(K, lambda T: C.obrecz(T, sek, O), c, q)


def misa(K, c, rx, ry, q=2.5):
    """Ciemny stopniowany krąg pod głową, w środku obręczy."""
    n = [56, 22, 10][K.lod]
    with K.sk.wstaw(c, np.diag([rx / .15, ry / .15, q])): K.sk.obrotowa([(.150, -.004), (.146, .012), (.128, .020), (.124, .028), (.102, .032), (.098, .042), (.074, .046), (.070, .060), (.052, .064), (0, .064)] if K.lod < 2 else [(.150, -.004), (.070, .060), (0, .064)], n, 'kompozyt', kat=28)


def mieszekM(K, H, rx, ry, fald=5):
    """Gumowy mieszek pasa: owalny, z fałdami."""
    n = [72, 26, 10][K.lod]; m = [fald * 10, fald * 4, 3][K.lod]; t = np.linspace(0, 1, m + 1); pr = 1 - .085 * np.cos(2 * PI * fald * t) * (K.lod < 2)
    with K.sk.wstaw((0, 0, 0), np.diag([rx, ry, 1.0])): K.sk.obrotowa(list(zip(pr, H * t)), n, 'mieszek', kat=70)


# ── ładunek ──

def skrzyniaM(K, w, c=(0, 0, 0), mat='skora', znak='TN', kurs=0.0, h=.0100):
    """Skrzynia przemysłowa o wymiarach `w`: przetłoczone ściany, grafitowe naroża i ramy, żebrowane wieko, zapięcia i napis."""
    a, b, d = w; l = K.lod; c = A(*c); Rm = obrot(Z, kurs); S = pudelko(w, .024); wst = lambda f: gdzie(f, c, Rm); Rk = max(w) * .75; mr = min(.20, min(a, b, d) * .24)
    scx = prostokat(b - mr, d - mr, .03); scy = prostokat(a - mr, d - mr, .03); prz = lambda p: np.minimum(np.maximum(scx(p[1], p[2]), .02 - np.abs(p[0])), np.maximum(scy(p[0], p[2]), .02 - np.abs(p[1]))); f = S
    if l == 0:
        tab = lambda p: (np.abs(p[1]) < b * .19) & (np.abs(p[2]) < d * .17) & (np.abs(p[0]) > a / 2 - .06); fal = lambda p: np.where(np.abs(p[0]) > a / 2 - .06, p[1], p[0]); zeb = lambda p: np.maximum(prz(p), -(S(p) + np.where(tab(p), .006, .017 - .008 * np.cos(fal(p) * 2 * PI / .105)))); f = roz(S, zeb, r=.006)
    elif l == 1: f = roz(S, lambda p: np.maximum(prz(p), -(S(p) + .013)), r=0)
    if l < 2: wie = prostokat(a - mr, b - mr, .04); f = roz(f, (lambda p: np.maximum(np.maximum(wie(p[0], p[1]), d / 2 - .017 - p[2]), .028 - np.abs((p[1] + b) % (b / 3) - b / 6))) if l == 0 else (lambda p: np.maximum(wie(p[0], p[1]), d / 2 - .02 - p[2])), r=.007 if l == 0 else 0)
    K.bryla(wst(f), mat, h, R=Rk, c=tuple(c))
    q = mr * .62; nar = symetria(symetria(symetria(pudelko((q, q, q), .018, (a / 2 - q * .42, b / 2 - q * .42, d / 2 - q * .42)), 0), 1), 2); ramy = symetria(symetria(suma(pudelko((.045, .045, d), .012, (a / 2 - .014, b / 2 - .014, 0)), symetria(suma(pudelko((a, .045, .045), .012, (0, b / 2 - .014, d / 2 - .014)), pudelko((.045, b, .045), .012, (a / 2 - .014, 0, d / 2 - .014))), 2)), 0), 1)
    K.bryla(wst(suma(nar, ramy, r=.004)), 'kompozyt' if mat != 'grafit' else 'szczotka', h, R=Rk, c=tuple(c))
    if l < 2 and znak:
        g, sz = napis(znak, min(b, a) * .20); dn = [.017, .02][l]; K.bryla(wst(lambda p: np.maximum(g(p[1], -p[0]), np.abs(p[2] - d / 2 + dn) - .006)), 'farba', h * .62, R=min(a, b) * .3, c=tuple(c + A(0, 0, d / 2)), chowa=False)
    if l == 0:
        g, sz = napis(znak or 'TN', d * .20)
        for zn in (-1, 1): K.bryla(wst(lambda p, zn=zn: np.maximum(g(p[1] * zn, p[2]), np.abs(p[0] - zn * (a / 2 - .0085)) - .005)), 'farba', h * .5, R=d * .35, c=tuple(c + Rm @ A(zn * a / 2, 0, 0)), chowa=False)
        with K.sk.wstaw(c, Rm):
            for x in (-1, 1):
                for y in (-.30, .30): K.zatrzask((x * (a / 2 + .008), y * b, d / 2 - .07), (x, 0, 0), (.080, .052, .014))


def tasma(K, w, c, x, szer=.055):
    """Taśma spinająca stos w poprzek (w płaszczyźnie YZ), z naciągiem na wierzchu."""
    b, d = w; K.bryla(gdzie(roz(pudelko((szer, b + .016, d + .016), .010), pudelko((szer * 2, b - .004, d - .004), .008), r=.002), (x, c[1], c[2])), 'barwny', .0075, R=max(b, d) * .75, c=(x, c[1], c[2]))
    if K.lod == 0: K.sk.pudlo((x, c[1] + b * .5 + .02, c[2] + d * .18), (szer * 1.5, .035, .13), 'szczotka', .006)
