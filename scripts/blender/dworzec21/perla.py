# DWORZEC PALMA NOVA: odmiana ściany dworca dla miasta rozrywki, „rzeczy z morza” (docs/nowa-gra/STYL-miasto-rozrywki.md). Stoi tylko po stronie
# miasta. Tory, perony, przejazdy i schody leżą tam, gdzie w wersji klasycznej (`sciana.py`, `wieza.py`, `taras.py`), inne jest wszystko dookoła:
#   sciana(odmiana, detal)  jedna fala białych okapów nad wielkimi szybami jak muszle; 'ekran' — pas ekranu, 'loggia' — taras z basenami,
#   wieza(detal, tarcze)    płatek z perłą, dwie tarcze zegara pod 45° do kanału; miejsca tarcz: ZEGARY,
#   taras(odmiana, detal)   poziomice tarasów z kaskadami; 'rotunda' — szklana muszla nad zejściem na perony, 'ogrody' — schody w osi,
#   koniec(detal)           ćwierćkole za ostatnią wieżą, meble(ziarno) — wyposażenie peronów, taras_koniec(detal) — mur boczny tarasów.
#   python scripts/blender/dworzec21/perla.py        liczby trójkątów i kontrola siatek wszystkich części
import numpy as np
import koniec as KO
import perla_sciana as PS
import sciana as S
from perla_bryly import do_szkicu, garb, lampa_perla, lezaki, palma, sekcja, zarosla          # noqa: F401
from perla_sciana import sciana                                                              # noqa: F401
from perla_taras import taras, taras_koniec                                                  # noqa: F401
from perla_wieza import ZEGARY, wieza                                                        # noqa: F401
from siatka import A, PI, Bufor
from barwy import *
from drobne import bufor, kiosk, lawka, schody_ruchome, zegar_peronowy
from perla_taras import rozjasnij
from wymiary import AR, L, OSIE, PER, W

P2 = L / 2
K = W.kondygnacje


@bufor
def donica_z_palma(b, i=0):
    """Okrągła misa z palmą i ławą dookoła."""
    b.toczenie((0, 0, 0), [(2.1, 0), (2.9, .75), (2.9, .95), (2.3, .95), (2.3, 1.15), (0, 1.05)], [MUSZLA, DREWNO, DREWNO, MUSZLA, ZIELEN], 10, gladko=False); palma(b, 0, 0, 1.0, (9.0, 11.5, 10.0)[i % 3], i)


def meble(ziarno=1):
    """Wyposażenie peronów w tych samych miejscach co `sciana.meble` (dwa środkowe kioski odsunięte od nóg fali): perłowe latarnie, ławki, palmy, kioski, schody na galerię, zegary."""
    b = Bufor(); q = Bufor()
    for i in range(3):
        k = K[i]; h = k.z + PER; m = k.lico + 50; g = k.slupy; u = -P2 + (np.arange(24) + .5) * AR / 6
        b.wstaw(lampa_perla(13.0), [(x, m, h, PI / 2 * (-1) ** j) for j, x in enumerate(u)]); b.wstaw(lawka(9), [(x + d, m + 6, h) for x in u for d in (-13, 13)])
        for j in range(16): b.wstaw(donica_z_palma((j + i) % 3), [(-P2 + (j + .5) * AR / 4 + 9, m - 8, h)])
        for j, c in enumerate(OSIE):
            b.wstaw(_kiosk(), [(c + (14 * np.sign(c) if abs(c) < AR else 30 if j % 2 else -30), g + 9, h)]); s = 1 if (i + j) % 2 else -1; e = Bufor(); schody_ruchome(e, c - s * 52, c + s * 43, g - 18, h, k.z + PS.BALKON + .5); a, d = sorted((c + s * 43, c + s * 54)); e.pudlo(a, d, g - 24, g - 11, k.z + PS.BALKON - .6, k.z + PS.BALKON + .5, KAMIEN_J); b.wstaw(rozjasnij(e), [(0, 0, 0)])
        b.wstaw(zegar_peronowy(2.4, 10), [(-AR, m, h), (AR, m, h)])
        for x in (-AR, AR): b.wstaw(lezaki(), [(x + d, g - 16 + abs(d) * .12, k.z + PS.BALKON + .5, .3 * np.sin(d)) for d in (-24, -16, -8, 0, 8, 16, 24)])      # taras na wykuszu galerii
    return b


@bufor
def _kiosk(b): q = Bufor(); q.wstaw(kiosk(16, 6), [(0, 0, 0)]); b.wstaw(rozjasnij(q), [(0, 0, 0)])


# ── koniec dworca ──
def ogrod_poziomu(b, i, xs, g, h):
    """Na zawiniętym pokładzie zamiast torów: soczewki ogrodów i basenów wzdłuż brzegu. → [(środek x, czy woda)…]."""
    n = 6; ro = L / n; f = np.clip(np.abs(np.sin(PI * (xs + P2) / ro)) ** .6, .05, 1); s = g + 27; w = 14.5 * f; c = (xs[1:] + xs[:-1]) / 2; woda = np.floor((c + P2) / ro) % 2 == i % 2
    sekcja(b, xs, [(s - w - 1, h), (s - w - 1, h + 1.1), (s - w, h + 1.1), (s - w + .6, h + .8), (s + w - .6, h + .8), (s + w, h + 1.1), (s + w + 1, h + 1.1), (s + w + 1, h)], [MUSZLA, MUSZLA, np.where(woda, CYJAN, MUSZLA), np.where(woda, WODA, ZIELEN_J), np.where(woda, CYJAN, MUSZLA), MUSZLA, MUSZLA])
    return [(-P2 + (j + .5) * ro, j % 2 == i % 2) for j in range(n)]


def koniec(detal=2):
    """Zawinięcie ściany za ostatnią wieżą: x od 0 (wieża) ku +x, ćwiartka elipsy jak w `koniec.py`."""
    b = Bufor(); dz = S.DZIEL[0]; S.DZIEL[0] = {2: 24, 1: 12, 0: 6}[detal]; n = {2: 48, 1: 20, 0: 8}[detal]; xs = np.linspace(-P2, P2, n + 1)
    try:
        PS.cokol(b, detal); KO.zegnij(b, 0, KO.DL[0] + 14, 1130.0)
        for i in range(3):
            g, h = K[i].lico, K[i].z + PER; od = len(b.p); PS.pokladowe_lico(b, i, xs, detal); S.prof(b, [(g + 2.2, h), (g + 156, h)], POSADZKA); PS.pietro(b, i, i % 2 == 1, detal); grzadki = ogrod_poziomu(b, i, xs, g, h) if detal else []
            if detal > 1: PS.wnetrze(b, i, detal, tyl=K[i].slupy + 60.0)
            elif detal: S.prof(b, [(K[i].slupy + 40, h), (K[i].slupy + 40, h + 46)], CIEPLE)
            S.prof(b, [(K[i].slupy - 4, K[i].strop - .12), (K[i].slupy + 150, K[i].strop - .12)], POSADZKA); KO.zegnij(b, od, KO.DL[i], g)      # taras stropu sięga pod następną płytę, choć każda gnie się po swojej elipsie
            r = np.random.default_rng(i + 4)                                    # palmy i latarnie po zgięciu, żeby zostały proste
            for x, woda in grzadki:
                for k in range(9 if detal > 1 else 4):
                    d = r.uniform(18, 36) if not woda else r.choice((9.5, 45.0)); u = x + (k - (4 if detal > 1 else 1.5)) * (13 if detal > 1 else 30) + r.uniform(-4, 4); KO.miejsce(b, u, d, KO.DL[i], g, h + (0 if woda else .8), lambda q, k=k: palma(b, *map(float, q), 8.5 + (k * 5 % 6), k))
                if detal > 1:
                    KO.miejsce(b, x + L / 12, 27, KO.DL[i], g, h, lambda q: b.wstaw(lampa_perla(13.0), [tuple(q)]))
                    if woda: [KO.miejsce(b, x + d, 48, KO.DL[i], g, h, lambda q: b.wstaw(lezaki(), [(*q, x / P2)])) for d in (-20, -10, 0, 10, 20)]
        od = len(b.p); PS.korona(b, 'loggia', detal); S.prof(b, [(W.gzyms.lico, W.gzyms.z1), (1610, W.gzyms.z1)], POSADZKA); g, h = W.gzyms.lico - 24, W.gzyms.z1; grzadki = ogrod_poziomu(b, 1, xs, g + 12, h) if detal else []; KO.zegnij(b, od, KO.DL[3], g)
        for x, woda in grzadki:
            for k in range(7 if detal > 1 else 3): KO.miejsce(b, x + (k - (3 if detal > 1 else 1)) * (17 if detal > 1 else 34), 60 if woda else 34 + 9 * (k % 2), KO.DL[3], g, h + (0 if woda else .8), lambda q, k=k: palma(b, *map(float, q), 9 + (k * 5 % 6), k))
    finally: S.DZIEL[0] = dz
    S.dno(b, 0, L, detal); return b


def czesci():
    """Części do eksportu, jak `eksport.czesci`: nazwa → [detal 2, 1, 0]."""
    r = {f'perla-sciana-{o}': lambda o=o: [sciana(o, d) for d in (2, 1, 0)] for o in ('ekran', 'loggia')}
    r |= {f'perla-taras-{o}': lambda o=o: [taras(o, d) for d in (2, 1, 0)] for o in ('rotunda', 'ogrody')}
    r |= {'perla-wieza': lambda: [wieza(d, False) for d in (2, 1, 0)], 'perla-meble': lambda: [meble()]}
    for n, f in {'perla-koniec': koniec, 'perla-taras-koniec': taras_koniec}.items(): r[n] = lambda f=f: [f(d) for d in (2, 1, 0)]; r[n + '-l'] = lambda f=f: [f(d).lustro() for d in (2, 1, 0)]
    return r


def zegary():
    """Miejsca wskazówek dla gry: tafla tarczy leży 1,4 m przed punktem `ZEGARY`."""
    d = 1.7; return {'perla-wieza': [dict(q, x=q['x'] + np.sin(q['kat']) * d, g=q['g'] - np.cos(q['kat']) * d) for q in ZEGARY]}


if __name__ == '__main__':
    from sprawdz import raport
    for o in ('ekran', 'loggia'): [raport(f'ściana {o} {d}', sciana(o, d)) for d in (2, 1, 0)]
    for o in ('rotunda', 'ogrody'): [raport(f'taras {o} {d}', taras(o, d)) for d in (2, 1, 0)]
    for n, f in dict(wieza=wieza, koniec=koniec, taras_koniec=taras_koniec).items(): [raport(f'{n} {d}', f(d)) for d in (2, 1, 0)]
    raport('meble', meble()); print('zegary', [{k: round(float(v), 3) for k, v in q.items()} for q in ZEGARY])
