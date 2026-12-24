# NABRZEŻE: wspólne drobiazgi pięciu budynków zespołu. To nie jest budynek (nie ma OPIS).
# Statki gry (wspolne/statki.py) stają przy budynkach jako dekoracja studia: nie są częścią budynku i nie wchodzą do pomiaru.
import math
import sys
import numpy as np
import bpy
import elementy as E
from elementy import N, R, K, plat, czworokaty, pion

ARG = getattr(sys.modules.get('__main__'), 'ARG', {})
PRZES = [0.0, 0.0]                                   # przesunięcie budynku w zestawie (ustawia grupa_nabrzeza.py)
pi = math.pi


def statek(nazwa, x, y, kier=-90.0, nad=8.0, z=None):
    """Statek gry: jacht (437 m), liniowiec (634 m), kurier (63 m), fregata. (x, y) — środek modelu, `kier` — kąt dziobu od +X [°],
    `nad` — prześwit nad lustrem wody (statki wiszą nad laguną). statki=0 w poleceniu studia je wyłącza."""
    if ARG.get('pomiar') == '1' or ARG.get('sylwetki') == '1' or ARG.get('statki') == '0': return None
    import statki
    import baza
    wz = statki.wczytaj(nazwa, True); lo, hi = statki.wymiary(nazwa); o = bpy.data.objects.new('Statek ' + nazwa, wz.data)
    o.location = (x + PRZES[0], y + PRZES[1], E.Z_WODY + nad - lo[2] if z is None else z); o.rotation_euler = (0, 0, math.radians(kier)); baza._kolekcja('Studio').objects.link(o); return o


def tlum(plan, ile, z, ziarno=1, zapas=1.0):
    """Ludzie rozsypani w obrysie `plan` na wysokości z."""
    p = E.punkty_w(plan, ile, ziarno, zapas)
    if len(p): E.ludzie(np.column_stack([p, np.full(len(p), z)]), ziarno)


def prostokat(x0, x1, y0, y1): return np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], float)


def luk(rx, ry, a0, a1, n, x=0.0, y=0.0, p=2.0): return E.elipsa(rx, ry, n, x, y, p, 0.0, a0, a1)


def pirs(x, y0, y1, szer=22.0, z=0.0, linia=None, drewno=True, n=6):
    """Pirs na pełnym murze: biały kant, linia światła pod kantem, pokład. Biegnie wzdłuż Y od y0 do y1, koniec zaokrąglony. → plan."""
    r = szer / 2; a = np.linspace(0, pi, n + 1); p = np.concatenate([[(x + r, y0)], np.stack([x + r * np.cos(a), y1 - r + r * np.sin(a)], 1), [(x - r, y0)]])
    E.profil(p, [(0, E.Z_WODY - 8, E.KAMIEN), (0, z - 2.3, linia or E.CICHA), (0, z - 1.6, E.BIEL), (.8, z - 1.2, E.BIEL), (.8, z + .9, E.BIEL), (-.3, z + .9, E.BIEL), (-.3, z, None)], False)
    E.pokrywa(p, z, E.POSADZKA)
    if drewno: E.pokrywa(np.array([(x - r * .45, y0), (x + r * .45, y0), (x + r * .45, y1 - r), (x - r * .45, y1 - r)]), z + .06, E.DREWNO)
    return p


def rekaw(x, y0, y1, z=20.0, szer=7.0, wys=5.5, krok=40.0):
    """Szklany rękaw dla pasażerów nad pirsem: ciemne szkło, biały dach i spód, słupki, pod spodem linia światła."""
    a, b = x - szer / 2, x + szer / 2; N.pudla([(a, b, y0, y1, z, z + wys)], E.SZKLO_C, 'dg'); N.pudla([(a - .6, b + .6, y0, y1, z + wys, z + wys + .7), (a - .4, b + .4, y0, y1, z - .8, z)], E.BIEL)
    czworokaty([[(a, y0, z + wys * .25), (a, y1, z + wys * .25), (a, y1, z + wys * .8), (a, y0, z + wys * .8)], [(b, y0, z + wys * .25), (b, y1, z + wys * .25), (b, y1, z + wys * .8), (b, y0, z + wys * .8)]], E.SALA2, [(-1, 0, 0), (1, 0, 0)])
    N.pudla([(x - .7, x + .7, y - .7, y + .7, 0, z - .8) for y in np.arange(y0 + krok / 2, y1, krok)], E.BIEL, 'dg')


def latarnia(x, y, z=0.0, h=16.0, m=None):
    """Światło końca pirsu: smukły słupek i kula."""
    R.rura([(x, y, z), (x, y, z + h)], .5, E.BIEL, 5, (False, False)); E.lampion((x, y, z + h + 1.2), 1.6, m or E.TURKUS, 6)


def lawki(P, kat=0.0, m=None, dl=5.0):
    """Sofy poczekalni i nabrzeża: niskie skrzynki z tkaniny (10 trójkątów)."""
    P = np.asarray(P, float).reshape(-1, 3)
    if len(P): E.skrzynki(np.column_stack([P, np.full(len(P), kat)]), [(dl, 1.6, .9)], m or E.TKANINA[2])


# ── Studio: otoczenie omija obrys budynku z kół, a nie jedno wielkie koło z OPIS['promien'] ──
ZAJETE = []


def otoczenie(kola):
    """Budynek zgłasza swój obrys kołami (x, y, r) razem z wodą, którą zajmuje. Sąsiedzi z prostych brył, drzewa bulwaru i jachty studia
    omijają te koła, więc miasto dochodzi do samych ścian także przy budynku długim na 1,4 km. Poza studiem nic nie robi."""
    S = sys.modules.get('__main__'); ZAJETE.extend((x + PRZES[0], y + PRZES[1], r) for x, y, r in kola)
    if not hasattr(S, 'sasiedzi_proste') or getattr(S, '_nabrzeze', False): return
    S._nabrzeze = True; sp, oz = S.sasiedzi_proste, S.otoczenie_zywe
    wolne = lambda x, y, zapas=0.0: np.all([np.hypot(np.asarray(x, float) - a, np.asarray(y, float) - b) > r + zapas for a, b, r in ZAJETE], 0)

    def sasiedzi(t, promien=430.0, ziarno=3, zajete=None):
        z = np.array(ZAJETE, float); return sp(t, 90.0 if zajete is None else promien, ziarno, z if zajete is None else np.vstack([np.asarray(zajete, float).reshape(-1, 3), z]))

    def zywe(t, promien=330.0, ziarno=5):
        dz, ja = N.drzewa, E.jacht
        def drzewa(x, y, z, r, h, rng, *a, **k):
            x, y, z, r, h = (np.atleast_1d(q) for q in np.broadcast_arrays(x, y, z, r, h)); m = wolne(x, y)
            if m.any(): dz(x[m], y[m], z[m], r[m], h[m], rng, *a, **k)
        def jacht(x, y, dl=60.0, *a, **k):
            if wolne(x, y, dl * .6): ja(x, y, dl, *a, **k)
        N.drzewa, E.jacht = drzewa, jacht
        try: return oz(t, 0.0, ziarno)
        finally: N.drzewa, E.jacht = dz, ja
    S.sasiedzi_proste, S.otoczenie_zywe = sasiedzi, zywe


# ── Łodzie przystani: cztery sylwetki zamiast jednej (kadłub, szczelina wody przy pomoście, światło pod kadłubem) ──
GRANAT = E._k('nabrzeże · granat burty', (.016, .034, .075))
TEAK = E._k('nabrzeże · jasny teak', (.43, .30, .17))


def _kadlub(k, bm, m, pas=None):
    """Kadłub o długości k i połowie szerokości bm·k: burta w dwóch pasach, pokład z jasnego teaku, pawęż. → (t, b, dk) stacji."""
    t = np.array([-.5, -.455, -.22, .08, .30, .43, .5]); b = bm * np.array([.80, .93, 1.0, .94, .62, .27, .0]); dk = np.array([.052, .051, .050, .053, .061, .070, .078])
    for s in (1, -1):
        wl, sr, gd = (np.stack([t * f, s * b * g, h], 1) * k for f, g, h in ((.965, .74, 0 * t - .012), (.99, .93, dk * .42), (1.0, 1.0, dk)))
        plat(np.stack([wl, sr, gd, gd + (0, 0, .006 * k)], 1), lambda i, j: K((pas or m, m, E.BIEL)[j]), (0, s, .2), 40)
    lw, pr = (np.stack([t, s * b, dk + .006], 1) * k for s in (1, -1)); plat(np.stack([lw, pr], 1), TEAK, (0, 0, 1), 40); w0 = np.array((t[0] * .965, b[0] * .74, -.012)) * k; czworokaty([[w0, w0 * (1, -1, 1), pr[0], lw[0]]], m, (-1, 0, 0))
    return t, b, dk


def _pietro(k, a, e, q, z0, z1, okna=None, dach=E.BIEL, okap=.012):
    """Piętro nadbudowy: szkło z zaokrąglonym czołem, nad nim biała płyta z okapem."""
    p = np.array([(a, -q), (e - q * .9, -q), (e - q * .25, -q * .62), (e, 0), (e - q * .25, q * .62), (e - q * .9, q), (a, q)]) * k; zs = z0 + (z1 - z0) * .78
    N.tasma(p, z0 * k, p, zs * k, okna or E.SZKLO_C, True, 1.0); o = E.odsun(p, okap * k, True); N.tasma(o, zs * k, o, z1 * k, dach, True, 20); E.pokrywa(o, z1 * k, dach); E.pokrywa(o, zs * k, E.SPOD, True)


def lodz(x, y, dl=60.0, kier=0.0, ziarno=1, typ=None, z=None, poswiata=True):
    """Łódź przystani, 150–330 trójkątów. typ: 0 jacht motorowy z trzema pokładami, 1 otwarta łódź sportowa, 2 slup z grotem i fokiem,
    3 katamaran. `kier` — kąt dziobu od +X [rad]. Pod kadłubem turkusowa poświata podwodnych lamp (świeci także nocą)."""
    g = E.los(ziarno, dl, 7); typ = int(g.integers(0, 4)) if typ is None else int(typ); z = E.Z_WODY if z is None else z; k = float(dl); c, s = math.cos(kier), math.sin(kier); M = np.array([(c, s, 0), (-s, c, 0), (0, 0, 1)])
    m = (E.BIEL, E.MUSZLA, GRANAT, E.BIEL, E.BIEL)[int(g.integers(0, 5))]; pas = (None, E.ZLOTO, None, E.TKANINA[1], E.TKANINA[2])[int(g.integers(0, 5))]; bm = (.105, .12, .085, .045)[typ]
    with N.zmien(lambda P: P @ M + (x, y, z)):
        if poswiata: E.pokrywa(E.elipsa(k * .56, k * (.195 if typ == 3 else bm + .035), 24, 0, 0, 1.6), .12, E.BASEN_C); E.pokrywa(E.elipsa(k * .525, k * (.175 if typ == 3 else bm + .016), 24, 0, 0, 1.6), .14, E.BASEN)
        if typ == 3:                                                         # katamaran: dwa wąskie kadłuby i pomost z salonem
            for sy in (1, -1):
                with N.zmien(lambda P, sy=sy: P + (0, sy * .14 * k, 0)): _kadlub(k, bm, m, pas)
            N.pudla([(-.36 * k, .22 * k, -.14 * k, .14 * k, .040 * k, .058 * k)], E.BIEL, 'd'); E.pokrywa(prostokat(-.36 * k, .22 * k, -.14 * k, .14 * k), .0585 * k, TEAK)
            _pietro(k, -.24, .16, .115, .058, .102, E.SALA2 if g.random() < .5 else E.SZKLO_C); N.pudla([(-.34 * k, -.26 * k, -.10 * k, .10 * k, .059 * k, .066 * k)], E.TKANINA[int(g.integers(0, 5))], 'd')
            czworokaty([[(.23 * k, -.13 * k, .05 * k), (.42 * k, -.13 * k, .05 * k), (.42 * k, .13 * k, .05 * k), (.23 * k, .13 * k, .05 * k)]], E.SZKLO_C, (0, 0, 1))                    # siatka dziobowa
            if k > 70: _pietro(k, -.18, .06, .085, .108, .140, E.SALA2); N.pudla([(-.33 * k, -.20 * k, -.11 * k, .11 * k, .102 * k, .106 * k)], E.BIEL, 'd'); E.pokrywa(E.elipsa(.03 * k, .024 * k, 8, -.30 * k, 0), .0590 * k, E.BASEN)      # duży: motorowy z górnym pokładem
            else: R.rura([(.0, 0, .10 * k), (.0, 0, 1.05 * k)], k * .007, E.BIEL, 4, (False, False)); _zagiel(k, 0.0, .11, 1.02, -.40, .035)
            return
        t, b, dk = _kadlub(k, bm, m, pas)
        if typ == 0:                                                         # jacht motorowy: trzy cofające się pokłady, łuk radaru, jacuzzi na rufie
            _pietro(k, -.30, .20, bm * .78, .056, .094, E.SALA2 if g.random() < .6 else E.SZKLO_C); _pietro(k, -.24, .10, bm * .62, .100, .134); _pietro(k, -.17, -.02, bm * .44, .140, .166, E.SALA2)
            N.pudla([(-.13 * k, -.11 * k, sy * bm * .42 * k - .004 * k, sy * bm * .42 * k + .004 * k, .166 * k, .196 * k) for sy in (1, -1)] + [(-.135 * k, -.105 * k, -bm * .46 * k, bm * .46 * k, .196 * k, .203 * k)], E.BIEL, 'd'); E.lampion((-.12 * k, 0, .212 * k), .008 * k, E.LAMPA, 4)
            if k > 70: E.pokrywa(E.elipsa(.035 * k, .028 * k, 8, -.385 * k, 0), .0575 * k, E.BASEN)
            E.lezaki([(-.42 * k, yy * k, .058 * k) for yy in (-.04, 0, .04)], 0.0) if k > 50 else None
            for sy in (1, -1): czworokaty([[(-.44 * k, sy * bm * .955 * k, .052 * k), (.08 * k, sy * bm * .96 * k, .054 * k), (.08 * k, sy * bm * .96 * k, .048 * k), (-.44 * k, sy * bm * .955 * k, .046 * k)]], E.CIEPLA, (0, sy, 0))
        elif typ == 1:                                                       # łódź sportowa: długi dziób, pochylona szyba, daszek na czterech słupkach
            q = bm * .72; czworokaty([[(.10 * k, -q * k, .056 * k), (.10 * k, q * k, .056 * k), (.03 * k, q * k, .096 * k), (.03 * k, -q * k, .096 * k)]], E.SZKLO_C, (1, 0, .5))
            for sy in (1, -1): czworokaty([[(.10 * k, sy * q * k, .056 * k), (.03 * k, sy * q * k, .096 * k), (-.10 * k, sy * q * k, .090 * k), (-.10 * k, sy * q * k, .056 * k)]], E.SZKLO_C, (0, sy, 0))
            N.pudla([(-.20 * k, .05 * k, -q * k, q * k, .122 * k, .130 * k)], E.BIEL, ''); N.pudla([(xx * k - .003 * k, xx * k + .003 * k, sy * q * .92 * k - .003 * k, sy * q * .92 * k + .003 * k, .056 * k, .122 * k) for xx in (-.19, .02) for sy in (1, -1)], E.BIEL, 'dg')
            N.pudla([(-.44 * k, -.30 * k, -q * k, q * k, .056 * k, .066 * k)], E.TKANINA[int(g.integers(0, 5))], 'd'); N.pudla([(-.26 * k, -.12 * k, -q * .8 * k, q * .8 * k, .056 * k, .070 * k)], E.BIEL, 'd')
            for sy in (1, -1): czworokaty([[(-.44 * k, sy * bm * .955 * k, .052 * k), (.20 * k, sy * bm * .86 * k, .056 * k), (.20 * k, sy * bm * .86 * k, .050 * k), (-.44 * k, sy * bm * .955 * k, .046 * k)]], E.CIEPLA, (0, sy, 0))
        else:                                                                # slup: niska kabina, maszt, wybrzuszony grot i fok
            _pietro(k, -.20, .12, bm * .55, .056, .082, E.SZKLO_C, okap=.004); R.rura([(.08 * k, 0, .06 * k), (.08 * k, 0, 1.10 * k)], k * .007, E.BIEL, 4, (False, False)); R.rura([(.08 * k, 0, .125 * k), (-.40 * k, 0, .118 * k)], k * .006, E.BIEL, 4, (False, False))
            _zagiel(k, .075, .13, 1.07, -.40, .04); _zagiel(k, .49, .075, .96, .10, -.03, fok=True); E.lampion((.08 * k, 0, 1.12 * k), .008 * k, E.LAMPA, 4)


def jacht(x, y, dl=60.0, kier=0.0, ziarno=1, zagle=False):
    """Łódź przy pomostach budynków nabrzeża: te same sylwetki co w marinie (zamiast E.jacht)."""
    lodz(x, y, dl, kier, ziarno, 2 if zagle else (0, 1, 3, 0)[int(ziarno) % 4])


def _zagiel(k, x0, z0, h, x1, brzuch, fok=False):
    """Żagiel z wybrzuszeniem, widoczny z obu stron. Grot: lik przedni na maszcie x0, róg szotowy x1. Fok: od sztagu (dziób x0) do masztu x1."""
    v = np.linspace(0, 1, 5)[:, None]; u = np.linspace(0, 1, 4)[None, :]
    if fok: top = np.array((x1 - .02, 0, h)); A = np.array((x0, 0, z0)) * (1 - v) + top * v; Bq = np.array((x1 - .06, 0, z0 + .03)) * (1 - v) + top * v
    else: top = np.array((x0 - .012, 0, h)); A = np.array((x0 - .012, 0, z0)) * (1 - v) + top * v; Bq = np.array((x1, 0, z0 + .005)) * (1 - v) ** 1.25 + top * (1 - (1 - v) ** 1.25)
    P = (A[:, None, :] * (1 - u[..., None]) + Bq[:, None, :] * u[..., None]); P[..., 1] += brzuch * np.sin(pi * u) * np.sin(pi * (.15 + .85 * (1 - v))) ** .7
    P = P * k; plat(P, E.TKANINA[0], (0, 1, 0), 50); plat(P - (0, .08, 0), E.TKANINA[0], (0, -1, 0), 50)


def slupek(P, h=1.1, m=None):
    """Słupki zasilania przy stanowiskach: biała skrzynka z ciepłą lampką (12 trójkątów)."""
    P = np.asarray(P, float).reshape(-1, 3)
    if len(P): E.skrzynki(P, [(.5, .5, h)], E.BIEL); E.skrzynki(P + (0, 0, h), [(.56, .56, .28)], m or E.LAMPA)


def pacholki(P, r=.32, h=.55):
    """Polery cumownicze: niskie ciemne walce (6 trójkątów)."""
    P = np.asarray(P, float).reshape(-1, 3)
    if len(P): E.skrzynki(P, [(r * 2, r * 2, h)], E.CIEMNE, .08)


def odbojnice(P, kier, r=.45, dl=1.6):
    """Odbojnice na krawędzi pomostu: ciemne skrzynki zwisające nad wodą."""
    P = np.asarray(P, float).reshape(-1, 3)
    if len(P): E.skrzynki(np.column_stack([P - (0, 0, dl), np.full(len(P), kier)]), [(r, r * 2, dl)], E.CIEMNE)


# ── Podgląd treści ekranów nabrzeża w studiu (w grze obraz daje moduł propagandy) ──
def plansze():
    """Dokłada do studia dwie plansze: 'widowisko' (kurtyna i krąg światła, opera) i 'odloty' (tablica odlotów, terminal)."""
    S = sys.modules.get('__main__')
    if not hasattr(S, 'mat_ekranu') or getattr(S, '_plansze_nab', False): return
    S._plansze_nab = True; stare = S.mat_ekranu

    def mat(plansza, moc, wys):
        if plansza not in ('widowisko', 'odloty'): return stare(plansza, moc, wys)
        m, g = S.M.material(f'Studio · ekran {plansza} {moc} {wys:.0f}')
        if g is None: return m
        uv = S.W(g, g.wezel('ShaderNodeUVMap').outputs[0], 'v'); u, v = uv.x / wys, 1 - uv.y
        if plansza == 'widowisko':                                           # kurtyna w fałdach, krąg reflektora, kręgi dźwięku, niżej złota fala
            n = g.szum(g.vec(u * 2.0, v * .6, 1.0), 2.2, 3, .5); fald = g.sin(u * 70 + n * 5) * .5 + .5; k = g.mix((.060, .004, .012), (.36, .020, .030), fald * g.smooth(-.1, 1.0, v))
            d = g.len(g.vec(u, (v - .36) * 2.2, 0)); k = g.mix(k, (.95, .30, .07), (1 - g.smooth(.0, .55, d)) * .85)
            k = k + (1.0, .62, .26) * (g.pas(d + n * .03, .095, .010) * (1 - g.smooth(.16, .62, d)) * .9); k = g.mix(k, (1.9, 1.63, 1.18), 1 - g.smooth(.130, .142, d))
            y = .075 + g.sin(u * 9) * .012 + g.sin(u * 23 + 1.0) * .005; k = g.mix(k, (.55, .30, .07), 1 - g.smooth(y - .004, y + .004, v)); k = k + (1.0, .80, .45) * ((1 - g.smooth(.002, .008, g.abs(v - y))) * .8)
        else:                                                                # tablica odlotów: kolumny bram, trzy wiersze, znaki z bursztynu
            cu = g.fract(u / 6.0) * 6.0; kol = g.floor(u / 6.0); w3 = g.floor(v * 3); rv = g.fract(v * 3); wiersz = g.rowne(rv, .5, .27); zn = g.floor(cu * 5); pal = g.step(.34, g.hash(kol * 7 + zn, w3, 3.0)) * g.rowne(g.fract(cu * 5), .5, .37)
            tekst = pal * wiersz * g.step(1.15, cu) * (1 - g.step(5.3, cu)); brama = (1 - g.step(.85, cu)) * g.step(.15, cu) * g.rowne(v, .5, .40); stan = g.rowne(cu, 5.62, .13) * wiersz
            k = (.004, .009, .014) + (1.0, .55, .14) * tekst + (.05, .68, .78) * brama * 1.2 + g.mix((.15, 1.0, .35), (1.0, .25, .08), g.step(.7, g.hash(kol, w3, 9.0))) * stan
        e = g.wezel('ShaderNodeEmission'); g.wloz(e.inputs[0], k * moc); m.node_tree.links.new(e.outputs[0], g.wezel('ShaderNodeOutputMaterial').inputs[0]); m.cycles.emission_sampling = 'AUTO'; return m
    S.mat_ekranu = mat
