# PLATFORMY-PŁASZCZKI TRASY: jedno ciało bez ramy. Szerokie skrzydła płyną nad szczelinami cewek, grzbiet wznosi się w siodło pod
# kadłubem, a z wysuwnych gniazd w skrzydłach wyrastają trójczłonowe palce, które obejmują burty. Strona kosmosu dostaje
# podwiniętą krawędź („dłoń”) i grubsze palce, bo tam pcha 15 g. Ten sam kształt służy Atlasowi i statkom od 64 do 634 m,
# zmienia się tylko miara `g` (1 = Atlas) i proporcje policzone z kadłuba.
#
# Poszycie to jedna siatka przekrój × podłużnice. Wszystko, co na nim leży (mosiężny pas, szczeliny chłodnic, pasy okien, ramy
# gniazd, arkusze innego tonu, szwy), jest PASEM ŚCIAN tej siatki, więc nic nie leży na niczym i nic nie migocze. Gniazda palców
# to prawdziwe wgłębienia wycięte po krawędziach siatki. Ponad poszycie wystają tylko bryły: daszki, okna (1 m), poręcze, litery.
import math
import numpy as np
import warsztat as w
import statki
import siatki as R
from siatki import K, V3
from barwy import *

# miara g, przód i tył [m], półszerokość, dno, szerokość siodła (część szerokości kadłuba), palce: x jako część długości, wysokość wargi
MIARY = {
    'atlas': dict(g=1.0, przod=905, tyl=-945, pol=436, dno=-448, siodlo=.40, palce=(.55, .29, .03, -.23, -.49), lekkie=(.50, .16, -.16, -.49), warga=150),
    'jacht': dict(g=.34, przod=272, tyl=-292, pol=168, dno=-249, siodlo=.42, palce=(.44, .10, -.28, -.68), lekkie=(.30, -.10, -.62), warga=50),
    'liniowiec': dict(g=.36, przod=316, tyl=-318, pol=172, dno=-249, siodlo=.62, palce=(.72, .38, .02, -.36, -.74), lekkie=(.56, 0, -.60), warga=54),
    'niszczyciel': dict(g=.30, przod=196, tyl=-204, pol=158, dno=-249, siodlo=.34, palce=(.62, .22, -.24, -.70), lekkie=(.46, -.16, -.66), warga=44),
    'fregata': dict(g=.24, przod=150, tyl=-156, pol=132, dno=-249, siodlo=.40, palce=(.54, .04, -.56), lekkie=(.34, -.50), warga=32),
    'kurier': dict(g=.15, przod=104, tyl=-108, pol=112, dno=-249, siodlo=.60, palce=(.46, -.50), lekkie=(.0,), warga=18),
}
# Wielki pas powrotny: ta sama szyna co pod Atlasem, więc to samo dno. Jadą tylko pod prąd.
MIARY.update({
    'frachtowiec': dict(g=.62, przod=505, tyl=-520, pol=300, dno=-448, siodlo=.66, palce=(.66, .36, .04, -.30, -.64), lekkie=(.52, .12, -.24, -.60), warga=95),
    'pancernik': dict(g=.60, przod=385, tyl=-400, pol=330, dno=-448, siodlo=.42, palce=(.56, .20, -.20, -.58), lekkie=(.42, 0, -.44), warga=95),
    'aquila': dict(g=1.0, przod=905, tyl=-985, pol=440, dno=-448, siodlo=.34, palce=(.50, .24, -.02, -.28, -.54), lekkie=(.42, .10, -.22, -.52), warga=150),
})
DUZE = ('atlas', 'frachtowiec', 'pancernik', 'aquila')
UCHWYT = dict(frachtowiec=-330.0, pancernik=-330.0, aquila=-205.0, jacht=-168.0, liniowiec=-176.0, niszczyciel=-184.0, fregata=-196.0, kurier=-214.0)
SILA_LEKKA = .78                                     # palce od planety są cieńsze

# Podłużnice grzbietu od krawędzi skrzydła do siodła, na każdej stronie te same. Odległości [w miarach g] od krawędzi skrzydła:
GN_RAMA0, GN_0, GN_1, GN_RAMA1 = 3.0, 6.5, 78.0, 81.5             # gniazdo palca: rama, kieszeń, rama
PAS = (88.0, 93.0, 99.0)                             # mosiężna linia i rowek obok niej: równolegle do krawędzi, tuż za gniazdami
RZEDY = (.30, .52, .72, .90)                         # środki rzędów chłodnic i okien w pozostałym pasie aż do siodła
SKRZELA = ((.33, .60, 9.0), (.31, .63, 11.0), (.32, .60, 9.0))    # od, do (wzdłuż ciała), pół wysokości; rzędy 0–2
OKNA_ATLAS = ((.825, .880), (.815, .872), (.635, .855), (.44, .845))
OKNA_MALE = (None, (.66, .86), None, (.46, .84))


def uchwyt_z(nazwa): return UCHWYT[nazwa]


class Plaszczka:
    """Kształt ciała: przekrój w każdym x z tych samych punktów, więc gniazda palców, skrzela i światła siedzą na powierzchni."""

    def __init__(s, nazwa, kierunek=1):
        q = MIARY[nazwa]; s.k = statki.kadlub(nazwa, None if nazwa == 'atlas' else UCHWYT[nazwa], kierunek); s.g = q['g']; s.q = q; s.nazwa = nazwa; s.duza = nazwa in DUZE
        s.x1, s.x0, s.zb = q['przod'], q['tyl'], q['dno']; s.kx0, s.kx1 = s.k.lo[0], s.k.hi[0]; g = s.g
        s.szer = max(-s.k.lo[1], s.k.hi[1]); s.S = s.szer * q['siodlo']
        # wysokość siodła: wygładzona dolna obwiednia spodu kadłuba, ku końcom opada w dziób i ogon płaszczki
        xs = np.linspace(s.kx0, s.kx1, 90); h = np.array([v if (v := s.k.spod(x, 0, 7 * g + 4, s.S)) is not None else np.nan for x in xs]); h = np.where(np.isfinite(h), h, np.nanmax(h))
        ok = max(2, int(48 * g / (xs[1] - xs[0])) + 1); h = np.array([h[max(0, i - ok):i + ok + 1].min() for i in range(len(h))]); r = np.ones(2 * ok + 1) / (2 * ok + 1)
        s.hx, s.hz = xs, np.convolve(np.pad(h, ok, 'edge'), r, 'valid') - 9 * g - 1.0
        s.T = 60 * g; s.okna_ = OKNA_ATLAS if s.duza else () if nazwa == 'kurier' else OKNA_MALE; s.wys_okna = 2.1 if s.duza else 1.4
        s._pam = {}

    def warunek(s, x):
        """Udział wzdłuż ciała: 1 na dziobie, 0 na ogonie."""
        return (x - s.x0) / (s.x1 - s.x0)

    def x(s, t): return s.x0 + (s.x1 - s.x0) * t

    def pol(s, x, strona=1):
        t = s.warunek(x); p = R.wart((0, .06, .14, .24, .36, .50, .60, .72, .84, .93, .98, 1), (.03, .09, .19, .42, .76, .98, 1.0, .93, .70, .42, .20, .04), t)
        return float(p) * s.q['pol'] * (1 if strona > 0 else .90)

    def siodlo(s, x):
        t = s.warunek(x); e = float(R.wart((0, .10, .22, .37, .74, .90, 1), (0, .06, .42, 1, 1, .30, 0), t)); z0 = s.zb + s.T * float(R.wart((0, .1, .9, 1), (.36, .70, .70, .40), t))
        z = float(np.interp(x, s.hx, s.hz)); return z0 + (z - z0) * e, max(s.S * (.09 + .91 * e ** .8), 4 * s.g)

    def warga(s, x):
        t = s.warunek(x); return s.q['warga'] * float(R.wart((0, .16, .34, .52, .72, .88, 1), (0, .02, .62, 1, .74, .06, 0), t))

    def _bok(s, x, zn):
        """Stałe punkty jednej strony: krawędź z wargą i brzeg siodła. → (dno i krawędź, (ya, za), (yb, zb), siodło)."""
        klucz = (round(x, 4), zn)
        if klucz in s._pam: return s._pam[klucz]
        g, zb, T = s.g, s.zb, s.T; H, S = s.siodlo(x); W = s.pol(x, zn); warga = s.warga(x) if zn > 0 else 0.0
        cien = float(R.wart((0, .06, .2, .8, .94, 1), (.25, .5, 1, 1, .5, .2), s.warunek(x))); S = min(S, s.pol(x, -1) * .55)
        sk = min(1.0, W / (90 * g)); e = zb + T * .34 * cien; r0, r1 = zb + T * .235 * cien, zb + T * .305 * cien
        dno = [(W * .80, zb, 'dno'), (W * .87, zb, 'szczelina'), (W * .93, zb + 2.5 * g, 'spod')]
        if warga > 3 * g:
            kr = [(W - 1 * g, zb + T * .15 * cien, 'kant'), (W, zb + T * .15 * cien + 3 * g, 'lico'), (W, r0, 'reflektor'), (W, r1, 'lico'), (W, e, 'lico'), (W - 2.2 * g, e + warga * .50, 'okna'), (W - 2.4 * g, e + warga * .50 + 7.4 * g, 'pasek'), (W - 2.5 * g, e + warga * .50 + 9 * g, 'lico2'), (W - 11 * g, e + warga, 'szczyt'), (W - 21 * g, e + warga - 2 * g, 'wargaw'), (W - 30 * g, e + warga * .40, 'wargaw'), (W - 48 * g, e + 3 * g, 'nitka'), (W - 54 * g, e + 2 * g, 'skora')]
        else:
            m = max(0.0, warga); a = zb + T * .15 * cien + min(3 * g, T * .06); b = max(a + .2, e - 5 * g * sk); r0, r1 = a + (b - a) * .3, a + (b - a) * .75
            kr = [(W - 1 * g * sk, zb + T * .15 * cien, 'kant'), (W, a, 'lico'), (W, r0, 'reflektor'), (W, r1, 'lico'), (W, b, 'lico'), (W - 1.3 * g * sk, e - 3 * g * sk + m * .5, 'lico'), (W - 1.4 * g * sk, e - 2.5 * g * sk + m * .52, 'lico'), (W - 1.5 * g * sk, e - 2 * g * sk + m * .54, 'lico2'), (W - 5 * g * sk, e + m, 'szczyt'), (W - 16 * g * sk, e + m, 'wargaw'), (W - 26 * g * sk, e + m * .4 + 1 * g, 'wargaw'), (W - 40 * g * sk, e + 3 * g, 'nitka'), (W - 46 * g * sk, e + 3 * g, 'skora')]
        yb, zc = S + 9 * g * sk, max(H - 12 * g, kr[-1][1] + 1); s._pam[klucz] = wyn = (dno + kr, kr[-1][:2], (yb, zc), (H, S, sk)); return wyn

    def podluznice(s, x, zn):
        """Odległości linii poszycia od osi (y dodatnie), od krawędzi skrzydła do siodła, i nazwy pól między nimi."""
        _, (ya, _), (yb, _), _ = s._bok(x, zn); D = max(ya - yb, .5 * s.g); f = s.g * (1.0 if zn > 0 else SILA_LEKKA); t = s.warunek(x)
        nach = lambda y: abs(s.wys(x, zn, y, 1.5 * s.g + .5) - s.wys(x, zn, y, -1.5 * s.g - .5)) / (3 * s.g + 1)      # pochyłość poszycia: szerokości pasów liczą się po nim, nie w rzucie z góry
        lin = [d * f for d in (GN_RAMA0, GN_0, (GN_0 + GN_1) / 2, GN_1, GN_RAMA1)]; c = lambda q: q / (1 + (q / (.78 * D)) ** 5) ** .2      # przy wąskim skrzydle wszystko zbliża się do krawędzi, płynnie
        lin = [q * c(lin[-1]) / lin[-1] for q in lin]; p0 = c(PAS[0] * f); w_ = s.g / math.hypot(1, nach(max(yb, ya - p0))); lin += [p0, p0 + (PAS[1] - PAS[0]) * w_, p0 + (PAS[2] - PAS[0]) * w_]
        naz = ['brzeg', 'rama0', 'gniazdo0', 'gniazdo1', 'rama1', 'skora', 'pas', 'rowek']; r0 = lin[-1]; resz = D - r0
        ndl = math.hypot(1, nach(ya - (r0 + resz * .5)))
        for i, sr in enumerate(RZEDY):                                       # rząd: chłodnica albo okna; pozostawiony pusty jest zwykłym poszyciem
            hh = s.wys_okna * 1.4 / ndl
            if i < 3:
                a, b, h = SKRZELA[i]; k = min(max((t - a) / (b - a), 0), 1); hh = max(hh, h * s.g * math.sin(math.pi * min(max(k, .015), .985)) ** .55 / ndl if a < t < b else 0)
            hh = min(hh, resz * (.085 if i < 3 else .055)); c_ = r0 + resz * sr
            if i < 3: lin += [c_ - hh, c_ - hh * .28, c_ + hh * .42, c_ + hh]; naz += ['skora', f'rzad{i}a', f'rzad{i}b', f'rzad{i}c']
            else: lin += [c_ - hh, c_ + hh]; naz += ['skora', f'rzad{i}b']
        naz.append('skora'); return [ya - d for d in [0.0] + lin] + [yb], naz

    def wys(s, x, zn, y, dy=0.0):
        """Wysokość grzbietu w odległości y (+ dy) od osi po stronie `zn`: gładka krzywa od skrzydła do siodła."""
        _, (ya, za), (yb, zc), _ = s._bok(x, zn); u = min(1.0, max(0.0, (ya - y - dy) / max(ya - yb, 1e-6))); return za + (zc - za) * (.16 * u + .84 * u ** 2.9)

    def punkt(s, x, zn, y, o=0.0):
        """Punkt grzbietu (y ze znakiem strony) odsunięty o `o` metrów po normalnej na zewnątrz."""
        p = V3(x, zn * y, s.wys(x, zn, y))
        if not o: return p
        h = .8 * s.g + .3; x_ = min(max(x, s.x0 + 2 * h), s.x1 - 2 * h); a = V3(2 * h, 0, s.wys(x_ + h, zn, y) - s.wys(x_ - h, zn, y)); b = V3(0, 2 * h, s.wys(x, zn, y, h) - s.wys(x, zn, y, -h)); n = np.cross(a, b)
        n = V3(n[0], zn * n[1], n[2]); return p + n / np.linalg.norm(n) * o

    def przekroj(s, x):
        """→ punkty (y, z) i nazwy pasów między nimi; obieg w lewo (patrząc od dziobu ku rufie wnętrze po lewej)."""
        strony = []
        for zn in (1, -1):
            kr, _, (yb, zc), (H, S, sk) = s._bok(x, zn); ys, naz = s.podluznice(x, zn); g = s.g
            pk = kr[:-1] + [(y, s.wys(x, zn, y), n) for y, n in zip(ys, naz + ['kolnierz2'])] + [(S + 3.2 * g * sk, H - 4 * g * (1 if H - zc > 5 * g else .3), 'kolnierz'), (S, H, 'poduszka')]
            strony.append([(zn * y, z, n) for y, z, n in pk])
        a, b = strony; pk = a + [(b[i][0], b[i][1], b[i - 1][2] if i else 'dno') for i in range(len(b) - 1, -1, -1)]
        return np.array([p[:2] for p in pk]), [p[2] for p in pk]


def miejsca_palcow(s):
    """Palce: (x, strona, siła, y szczęki, z szczęki, nachylenie) — policzone przed poszyciem, bo ono dostaje w tych miejscach gniazda."""
    dl, sr, wyn = s.kx1 - s.kx0, (s.kx0 + s.kx1) / 2, []; k = s.k
    for lista, zn, sila in ((s.q['palce'], 1, 1.0), (s.q['lekkie'], -1, SILA_LEKKA)):
        for f in lista:
            x, g = sr + f * dl / 2, s.g * sila; dx, dz = 44 * g, 21 * g; naj = None
            for z in np.arange(k.lo[2] + (k.hi[2] - k.lo[2]) * .10, k.lo[2] + (k.hi[2] - k.lo[2]) * (.40 if s.nazwa != 'jacht' else .55), 3 * s.g + 1):
                y = k.burta(x, z, zn, dx, dz)
                if y is not None and (naj is None or abs(y) > abs(naj[0]) + .8): naj = (y, z)
            if naj is None: continue
            q = k.szczeka(x, naj[1], zn, dx, dz, 26 * s.g)
            if q is not None: wyn.append((q[0], zn, sila, abs(q[1]) + .5, naj[1], q[2]))
    return wyn


POL_GN = 50.0                                        # pół długości kieszeni gniazda wzdłuż toru [miary g palca]
def stacje(s, n, palce):
    """Wręgi poszycia: gęściej na dziobie i ogonie, podwójne na szwach, a przy gniazdach dokładnie na brzegach ram i kieszeni."""
    u = (1 - np.cos(np.linspace(0, math.pi, n + 1))) / 2 * .55 + np.linspace(0, 1, n + 1) * .45; xs = s.x0 + u * (s.x1 - s.x0); xs[0] += .01
    gn = np.array([x + e * (POL_GN + r) * s.g * sila for x, _, sila, *_ in palce for e in (-1, 1) for r in (0, 3.5)]); szwy = s.x(np.array((.12, .20, .28, .36, .44, .52, .60, .68, .76, .84, .91)))
    w_gn = lambda q: any(abs(q - x) < (POL_GN + 9) * s.g * sila for x, _, sila, *_ in palce); szwy = np.array([q for q in szwy if not w_gn(q)])
    pewne = np.concatenate([gn, szwy - .9 * s.g - .2, szwy + .9 * s.g + .2]); pewne = np.sort(pewne); pewne = pewne[np.concatenate([[True], np.diff(pewne) > .05])]
    xs = xs[np.abs(xs[:, None] - pewne).min(1) > (4.5 if s.duza else 6) * s.g]; return np.sort(np.concatenate([xs, pewne])), szwy


def cialo(s, n, palce):
    """Skorupa płaszczki z gniazdami, pasami, szczelinami chłodnic i oknami w tej samej siatce."""
    g = s.g; xs, szwy = stacje(s, n, palce); n = len(xs) - 1; pk = [s.przekroj(x) for x in xs]; P = np.array([np.concatenate([np.full((len(p), 1), x), p], 1) for x, (p, _) in zip(xs, pk)]); naz = pk[0][1]; m = len(naz)
    rnd = np.random.default_rng(3); ton = 1 + .035 * (rnd.random(n) * 2 - 1); srodek = m // 2 - 1; sx = (xs[:-1] + xs[1:]) / 2; tt = (sx - s.x0) / (s.x1 - s.x0)
    mat = dict(dno=GRA, szczelina=SZCZELINA, spod=TYT, kant=MOS, lico=PORC, lico2=PORC, reflektor=PORC, okna=w.glazing, pasek=MOS, szczyt=PORC, wargaw=KOSC, nitka=GRA, kolnierz=MOS, kolnierz2=PORC, poduszka=w.glazing)
    ark = np.ones((n, m)); los = np.random.default_rng(8)                    # arkusze innego tonu: prostokąty pól poszycia, a nie nakładki
    for _ in range(120 if s.duza else 46):
        a, b = los.integers(0, n - 2), los.integers(0, m - 2); d, h = los.integers(1, 4 if s.duza else 3), los.integers(1, 5); ark[a:a + d, b:b + h] = los.choice((.86, .91, .95, 1.05))
    na_szwie = np.array([len(szwy) and np.abs(szwy - q).min() < .1 for q in sx]); luk = lambda i, a, b: a < tt[i] < b
    def w_gniezdzie(i, zn, rama):
        for x, z_, sila, *_ in palce:
            if z_ == zn and abs(sx[i] - x) < (POL_GN + (3.5 if rama else 0)) * g * sila: return True
        return False
    def barwa(i, j):
        nz = naz[j]; zn = 1 if j <= srodek else -1
        if j == srodek: return K(w.glazing)
        if nz in ('rama0', 'rama1', 'gniazdo0', 'gniazdo1'):
            if w_gniezdzie(i, zn, True): return K(MOS)
            nz = 'skora'
        if nz == 'pas' and .20 < tt[i] < .84: return K(MOS)
        if nz == 'rowek' and .20 < tt[i] < .84: return K(GRA)
        if nz.startswith('rzad'):
            r, cz = int(nz[4]), nz[5]
            if r < 3 and luk(i, *SKRZELA[r][:2]): return K(ZAR, .55) if cz == 'b' else K(CIEMNY)
            if s.okna_ and s.okna_[r] and luk(i, *s.okna_[r]): return K(CIEMNY)
        if na_szwie[i] and nz in ('skora', 'brzeg', 'pas', 'rowek', 'lico', 'reflektor', 'lico2', 'szczyt', 'wargaw', 'kolnierz2') or na_szwie[i] and nz.startswith('rzad'): return K(GRA)
        if nz == 'szczelina' and not .07 < tt[i] < .93: return K(GRA)
        if nz == 'nitka' and .05 < tt[i] < .96: return K(OBRYS if not s.duza or tt[i] < .9 else GRA)
        if nz == 'reflektor' and .885 < tt[i] < .962: return K(w.polar)
        if nz == 'wargaw': return K(KOSC, .92)
        if nz in mat and nz not in ('lico', 'lico2', 'szczyt', 'reflektor'): return K(mat[nz])
        return K(PORC, ton[i] * ark[i, j])
    # poszycie bez pól, w które wchodzą kieszenie palców
    i, j = np.meshgrid(np.arange(n), np.arange(m), indexing='ij'); i, j = i.ravel(), j.ravel()
    gn = np.array([naz[b].startswith('gniazdo') and w_gniezdzie(a, 1 if b <= srodek else -1, False) for a, b in zip(i, j)]); q = lambda a, b: a * m + b % m
    f = np.stack([q(i, j + 1), q(i + 1, j + 1), q(i + 1, j), q(i, j)], 1)[~gn]; c = np.array([barwa(a, b) for a, b in zip(i[~gn], j[~gn])]); R.dodaj(P.reshape(-1, 3), f, c, None, 30)
    kieszenie(s, xs, P, naz, srodek, i[gn], j[gn])
    R.wachlarz(P[0], K(GRA), True); R.wachlarz(P[-1], K(PORC))                # wachlarz, a nie wielokąt: na samym czubku obrys sam się przecina i wielokąt zostawiał w denku dziurę
    return xs


def dno_gniazda(s, z): return max(s.zb + 4.5 * s.g, z - 15 * s.g)


def kieszenie(s, xs, P, naz, srodek, gi, gj):
    """Gniazda: dno i ściany kieszeni rozpięte na tych samych węzłach, z których wyjęto pola poszycia."""
    m = len(naz); pola = set(zip(gi.tolist(), gj.tolist())); gora, dol = lambda a, b: P[a, b % m], lambda a, b: V3(P[a, b % m][0], P[a, b % m][1], dno_gniazda(s, P[a, b % m][2])); v, f, c = [], [], []
    def czw(p, kol, ku=None):
        n = np.cross(p[1] - p[0], p[3] - p[0]); p = p[::-1] if ku is not None and n @ (ku - p[0]) < 0 else p; o = len(v); v.extend(p); f.append((o, o + 1, o + 2, o + 3)); c.append(K(kol))
    for a, b in pola:
        czw([dol(a, b + 1), dol(a + 1, b + 1), dol(a + 1, b), dol(a, b)], CIEMNY)
        for sasiad, (p, q) in (((a - 1, b), ((a, b), (a, b + 1))), ((a + 1, b), ((a + 1, b + 1), (a + 1, b))), ((a, b - 1), ((a + 1, b), (a, b))), ((a, b + 1), ((a, b + 1), (a + 1, b + 1)))):
            if sasiad not in pola: czw([gora(*p), gora(*q), dol(*q), dol(*p)], GRA, (gora(a, b) + gora(a + 1, b + 1)) / 2)
    R.dodaj(v, f, c, None, 20)


def daszki(s, n=18):
    """Nad każdą szczeliną chłodnicy wysunięty daszek: bryła nad poszyciem, brzegiem wpuszczona w nie."""
    g = s.g
    for zn in (-1, 1):
        for r, (a, b, _) in enumerate(SKRZELA):
            u = np.linspace(.01, .99, n + 1); P = []
            for t, k in zip(a + (b - a) * u, u):
                x = s.x(t); ys, _ = s.podluznice(x, zn); i = 9 + r * 4; y0, y1 = ys[i], ys[i + 3]; h = y0 - y1; q = math.sin(math.pi * k) ** .5
                P.append([s.punkt(x, zn, y0 + h * .16, -.8 * g), s.punkt(x, zn, y0 + h * .05, 5.0 * g * q + .3), s.punkt(x, zn, y0 - h * .42, 6.5 * g * q + .6), s.punkt(x, zn, y0 - h * .40, 4.6 * g * q + .3)])
            R.siec(np.array(P), lambda i, j: K((PORC, PORC, MOS, GRA)[j]), zv=True, kat=30, odwroc=zn > 0)      # ze spodem: widać go pod brzegiem daszka


def okienka(s, xs, r, xa, xb, zn, los):
    """Pojedyncze okna załogi 1 m nad ciemnym pasem poszycia, część zgaszona."""
    t = (xs - s.x0) / (s.x1 - s.x0); w_ = np.nonzero(((t[:-1] + t[1:]) / 2 > xa) & ((t[:-1] + t[1:]) / 2 < xb))[0]; xa, xb = t[w_[0]] + .002, t[w_[-1] + 1] - .002      # dokładnie ciemne pola
    ile = int((xb - xa) * (s.x1 - s.x0) / 7.2); xs = s.x(np.linspace(xa, xb, ile * 2 + 1)); wys, v, f, c = s.wys_okna, [], [], []; o_ = 1.0 if s.duza else .6
    for i in range(1, len(xs) - 1, 2):
        if los.random() < .22: continue
        P = []
        for x in (xs[i], xs[i] + (xs[i + 1] - xs[i]) * .62):
            ys, _ = s.podluznice(x, zn); k = 9 + r * 4; y = (ys[k] + ys[k + (3 if r < 3 else 1)]) / 2; h = max(ys[k] - ys[k + (3 if r < 3 else 1)], .2); P.append((s.punkt(x, zn, y + h * .22, o_), s.punkt(x, zn, y - h * .22, o_)))
        o = len(v); v += [P[0][0], P[1][0], P[1][1], P[0][1]] if zn < 0 else [P[0][1], P[1][1], P[1][0], P[0][0]]; f.append((o, o + 1, o + 2, o + 3)); c.append(K(OKNO, los.choice((.45, .8, 1.0))))
    R.dodaj(v, f, c)


def czlon(a, b, ca, cb, ga, gb, m_zew, zn, wyg=0.0, n=6, m_wew=GRA):
    """Człon palca od przegubu do przegubu: porcelanowa łupina z zewnątrz, ciemny spód, ścięte krawędzie, lekko wygięty."""
    t = np.linspace(.075, .925, n - 1)[1:-1]; t = np.sort(np.concatenate([[0, .05, .075], t[np.abs(t - .5) > .03], [.4945, .5055] if n > 4 else [], [.925, .95, 1]]))[:, None]; n = len(t) - 1; a, b = V3(*a), V3(*b); d = (b - a) / np.linalg.norm(b - a); bok = np.cross(V3(1, 0, 0), d) * zn; bok = bok if bok[1] * zn > 0 or abs(bok[1]) < 1e-3 else -bok
    C = a + (b - a) * t + bok * wyg * np.sin(t * math.pi); T, U, N = R.osie(C); N = np.where((N @ bok)[:, None] < 0, -N, N); s = t[:, 0]; c, g = ca + (cb - ca) * s, ga + (gb - ga) * s
    u = np.array((-.40, -.5, -.5, -.41, -.385, -.33, -.045, -.022, .022, .045, .33, .385, .41, .5, .5, .40)); v = np.array((-.5, -.28, .10, .26, .26, .5, .5, .44, .44, .5, .5, .26, .26, .10, -.28, -.5))
    def barwa(i, j):
        if j in (4, 5, 9, 10) and abs((s[i] + s[i + 1]) / 2 - .5) < .001 and s[i + 1] - s[i] < .03: return K(GRA)      # szew łupiny
        if j == 7: return K(ZACISK) if wyg > 0 and 1 < i < n - 2 else K(GRA)
        if i in (1, n - 2) and j in (4, 5, 9, 10): return K(MOS, .85)
        if j in (4, 5, 9, 10): return K(m_zew)                               # płyta pancerza i jej fazy
        return K(GRA) if j in (3, 6, 8, 11, 15) else K(STAL) if j in (1, 2, 12, 13) else K(m_wew)
    R.loft(C, U, N, lambda i: np.stack([u * c[i], v * g[i]], 1), barwa, kat=25)
    return C


def przegub(p, r, dl):
    """Przegub w osi X: ciemny, żebrowany bęben między dwoma porcelanowymi policzkami, w środku mosiężny sworzeń."""
    n = 20 if r > 8 else 12; x = V3(*p) - V3(dl / 2, 0, 0); po = dl * .15
    R.toczenie(x, (1, 0, 0), [(r * .04, 0, GRA), (r * .04, r * .24, MOS), (r * .04, r * .29, GRA), (r * .04, r * .70, MOS), (r * .04, r * .76, GRA), (0, r * .80, STAL), (0, r * .97, PORC), (r * .08, r * 1.04, PORC),
                              (po - r * .05, r * 1.04, PORC), (po, r * .98, GRA), (po, r * .82, TYT), (dl * .30, r * .82, GRA), (dl * .32, r * .74, GRA), (dl * .37, r * .74, TYT), (dl * .39, r * .82, TYT), (dl * .61, r * .82, GRA), (dl * .63, r * .74, GRA), (dl * .68, r * .74, TYT), (dl * .70, r * .82, TYT),
                              (dl - po, r * .82, GRA), (dl - po, r * .98, PORC), (dl - po + r * .05, r * 1.04, PORC), (dl - r * .08, r * 1.04, PORC), (dl, r * .97, STAL), (dl, r * .80, GRA), (dl - r * .04, r * .76, MOS), (dl - r * .04, r * .70, GRA), (dl - r * .04, r * .29, MOS), (dl - r * .04, r * .24, GRA), (dl - r * .04, 0, GRA)], TYT, n, 28)


def silownik(a, b, r):
    """Siłownik od ucha w dnie gniazda do bębna przegubu; oba końce wchodzą w to, co trzymają."""
    a, b = V3(*a), V3(*b); d = np.linalg.norm(b - a)
    R.toczenie(a, b - a, [(0, r * .6, GRA), (d * .04, r, TYT), (d * .52, r, MOS), (d * .54, r * 1.18, MOS), (d * .58, r * 1.18, GRA), (d * .60, r * .56, SAT), (d, r * .56, GRA)], TYT, 10, 40)


def palec(s, x, zn, sila, yk, zk, nach):
    """Palec: podstawa w gnieździe skrzydła, dwa przeguby i szczęka przyłożona do najszerszego miejsca burty."""
    g = s.g * sila; k = s.k; dx, dz = 44 * g, 21 * g; ys, _ = s.podluznice(x, zn)
    pas = ys[2] - ys[4]; y0 = (ys[2] + ys[4]) / 2 + pas * .10; glo = min(1.0, pas / (71 * g)); z0 = s.wys(x, zn, y0); zd = dno_gniazda(s, z0)
    naj_y = max(abs(k.burta(x, z, zn, dx * 1.3, 8 * g) or 0) for z in np.arange(k.lo[2], zk + 40 * g, 6 * g)); y1 = min(naj_y + 78 * g, s.q['pol'] * 1.02 - 26 * g); y2 = min(naj_y + 52 * g, y1 - 6 * g); z2 = zk + 20 * g; z1 = z0 + (z2 - z0) * .52
    A, P1, P2 = (x, zn * y0, z0 - 9 * g), (x, zn * y1, z1), (x, zn * y2, z2)
    # prowadnice na dnie gniazda, po których palec wysuwa się spod poszycia, i podstawa z mosiężnym kołnierzem
    for e in (-1, 1): R.rura([(x + e * 47 * g, zn * y, dno_gniazda(s, s.wys(x, zn, y)) + 2.2 * g) for y in np.linspace(ys[4] + 2 * g, ys[2] - 2 * g, 5)], 2.4 * g, SAT, 6)
    zp = zd - 1.5 * g; hp = z0 + 13 * g - zp; R.pudlo(x, zn * y0, zp, 90 * g, 48 * g * glo, hp, GRA, 6 * g, False); R.pudlo(x, zn * y0, zp + hp - 1.2 * g, 82 * g, 41 * g * glo, 3.4 * g, MOS, 1 * g)
    czlon(A, P1, 80 * g, 66 * g, 46 * g * max(glo, .85), 35 * g, PORC, zn, 13 * g, 8); czlon(P1, P2, 64 * g, 52 * g, 33 * g, 26 * g, PORC, zn, 7 * g, 6)
    przegub(P1, 21.5 * g, 76 * g); przegub(P2, 17.5 * g, 62 * g)
    ys_ = ys[4] + 7.5 * g; zs = dno_gniazda(s, s.wys(x, zn, ys_)); kier = V3(0, zn * (y1 - ys_), z1 - zs); kier /= np.linalg.norm(kier); wej = V3(0, zn * y1, z1) - kier * 15 * g      # koniec siłownika 6 g w głąb bębna przegubu
    for e in (-24, 24):
        R.pudlo(x + e * g, zn * ys_, zs - .8 * g, 17 * g, 13 * g, 10.5 * g, STAL, 2 * g, False); silownik((x + e * g, zn * ys_, zs + 6.5 * g), (x + e * g, wej[1], wej[2]), 6.4 * g)
    # ostatni człon i szczęka
    c, si = math.cos(math.atan(nach)), math.sin(math.atan(nach))
    def obr(p): X, Y = p[0] - x, p[1] - zn * yk; return (x + X * c - Y * si, zn * yk + X * si + Y * c, p[2])
    czlon(P2, (x, zn * (yk + 12 * g), zk + 1 * g), 46 * g, 58 * g, 25 * g, 20 * g, PORC, zn, 0, 3)
    for y, gl, sx, sz, m in ((0, 3.6, 1.0, 1.0, GUMA), (3.5, 2.1, .97, .94, ZACISK), (5.5, 8.6, 1.0, 1.0, STAL), (14, 4.5, .74, .66, PORC)):
        v = [obr((x + ex * dx * sx, zn * (yk + (y + q * gl) * g), zk + ez * dz * sz)) for q in (0, 1) for ex, ez in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        R.dodaj(v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)] if zn > 0 else [(3, 2, 1, 0), (4, 5, 6, 7), (1, 5, 4, 0), (2, 6, 5, 1), (3, 7, 6, 2), (0, 4, 7, 3)], K(m), None, 20)


def siodlo(s, ile):
    """Poduszki pod kadłubem: żebra z gumy na mosiężnych listwach, każda dochodzi do spodu w swoim miejscu."""
    g = s.g; xa, xb = s.kx0 + (s.kx1 - s.kx0) * .16, s.kx0 + (s.kx1 - s.kx0) * .84
    for i in range(ile):
        x = xa + (xb - xa) * i / (ile - 1); H, S = s.siodlo(x); dx = 13 * g
        for y0, y1 in ((-.92, -.16), (.16, .92)):
            y, dy = S * (y0 + y1) / 2, S * (y1 - y0) / 2; q = s.k.spod(x, y, dx, dy)
            if q is None: continue
            z = q - .5; zd = min(s.siodlo(x - dx * 1.15)[0], s.siodlo(x + dx * 1.15)[0], H) - 2 * g
            if z - zd > 70 * g or z <= zd: continue
            R.pudlo(x, y, zd, dx * 2.3, dy * 2, max(1.0, (z - zd) * .45), TYT, 2 * g, False); R.pudlo(x, y, zd + (z - zd) * .42, dx * 1.9, dy * 1.9, (z - zd) * .58, GUMA, 1.6 * g, False)


def swiatla(s, wregi):
    """Oszklony grzbiet to sterownia i salony: stropy co dwie kondygnacje. Do tego okna załogi, poręcz na „dłoni” i litery."""
    g = s.g; krok = 7.0 if s.duza else max(3.5, 9 * g)
    for x0, x1, zn in ((s.x(.62), s.x1, 1), (s.x0, s.x(.36), -1)):
        xs = np.linspace(x0, x1, 260); hz = np.array([s.siodlo(x)[0] for x in xs]); hz = hz if zn < 0 else hz[::-1]; xx = xs if zn < 0 else xs[::-1]
        for z in np.arange(s.zb + 62 * g, hz.max() - 22 * g, krok if zn > 0 else krok * 2):
            k = int(np.argmax(hz > z)); x = xx[k]; S = s.siodlo(x)[1] - 1.5 * g; e = zn * (2.0 * g + .5); R.dodaj([(x - e, -S, z - .5), (x - e, S, z - .5), (x + e, S, z - .2), (x + e, -S, z - .2), (x + e, S, z + .7), (x + e, -S, z + .7), (x - e, S, z + .9), (x - e, -S, z + .9)], [(0, 1, 2, 3), (3, 2, 4, 5), (5, 4, 6, 7), (0, 3, 5, 7), (1, 6, 4, 2)] if zn > 0 else [(3, 2, 1, 0), (5, 4, 2, 3), (7, 6, 4, 5), (7, 5, 3, 0), (2, 4, 6, 1)], K(SAT, .8), None, 20)
    los = np.random.default_rng(8)
    for r, q in enumerate(s.okna_):
        for zn in (-1, 1) if q else (): okienka(s, wregi, r, *q, zn, los)
    if not s.duza: return
    xs = np.linspace(s.x(.36), s.x(.82), 111); P = np.array([(x, s.pol(x) - 16 * g, s.zb + s.T * .34 + s.warga(x) - 1.0) for x in xs])      # poręcz na szczycie „dłoni”
    R.siec(np.stack([P + V3(0, 0, 3.4), P + V3(0, 0, 4.0)], 1), K(SAT)); R.siec(np.stack([P + V3(0, 0, 2.1), P + V3(0, 0, 2.5)], 1), K(SAT))
    for p in P: R.dodaj([p - V3(.3, 0, .5), p + V3(.3, 0, -.5), p + V3(.3, 0, 4), p + V3(-.3, 0, 4)], [(0, 1, 2, 3)], K(SAT))
    R.z_warsztatu(); w.napis('TERRA NOVA', 330, 0, s.zb + s.T * .34 + 27, 25, w.brass); w.napis('21', -150, 0, s.zb + s.T * .34 + 40, 48, w.brass)
    v = w.V
    for i, (x, y, zz) in enumerate(v): v[i] = (x, s.pol(x) - 2.0 * (zz - s.zb - s.T * .34) / 75 + 1.6 + max(y, -4) * .3, zz)
    R.z_warsztatu(20)


def platforma(nazwa, kierunek=1):
    s = Plaszczka(nazwa, kierunek); palce = miejsca_palcow(s); wregi = cialo(s, 84 if s.duza else 40, palce)
    daszki(s, 18 if s.duza else 10); siodlo(s, 13 if s.duza else 9); swiatla(s, wregi)
    for p in palce: palec(s, *p)
    return R.czesc(f'Trasa · płaszczka {nazwa}' + ('' if kierunek > 0 else ' pod prąd'), 'platforma', rozmiar='duza' if s.duza else 'mala')
