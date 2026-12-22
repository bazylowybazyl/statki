"""Przedziały z powietrzem: które tafle szkła i blachy zamykają które pomieszczenie jachtu.

Gra liczy ciśnienie osobno w każdym przedziale. Stłuczona szyba opróżnia tylko swój, bo grodzie awaryjne odcinają resztę,
a w próżnię lecą ludzie z tego jednego pomieszczenia. Długie galerie i pokłady dzielą grodzie co 35-60 j.
Wiersz: nazwa, rodzaj wnętrza, tafle (wzór nazwy części modelu), ludzie (wzór miejsca), początek i koniec wzdłuż okrętu [j.]."""
import math
import re

import numpy as np

GLEBOKOSC = dict(ogrod=14, basen=14, restauracja=14, scena=14, hotel=12, salon=8, teatr=7, galeria=6, kabina=9, mostek=8, lodzie=10)  # [j.] za szkłem
PROMENADA = 'Szkło (boczne|promenady)'


def grodzie(nazwa, rodzaj, szklo, ludzie, *x):
    return [(f'{nazwa} {i + 1}' if len(x) > 2 else nazwa, rodzaj, szklo, ludzie, a, b) for i, (a, b) in enumerate(zip(x, x[1:]))]


SRODEK = [
    ('Promenada: restauracja', 'restauracja', PROMENADA, 'Wyposażenie (atrium|restauracja)', 20, 64),
    ('Promenada: scena i kawiarnia', 'scena', PROMENADA, 'Wyposażenie (scena|kawiarnia)', 64, 100),
    ('Promenada: ogrody', 'ogrod', PROMENADA, 'Wyposażenie ogród', 100, 131),
    ('Promenada: baseny', 'basen', PROMENADA, 'Wyposażenie (basen|jacuzzi)', 131, 165),
    ('Promenada: salon dziobowy', 'salon', PROMENADA, 'Wyposażenie (bar|salon dziobowy)', 165, 200),
    ('Hotel', 'hotel', PROMENADA, 'Hotel piętro|Antresola', -47, 20),
    ('Restauracja panoramiczna', 'restauracja', 'Szkło restauracji', 'Restauracja panoramiczna', -47, 54),
    ('Salon widokowy i mostek', 'mostek', 'Szkło salonu', 'Salon widokowy|Mostek kapitański', -47, 17),
    ('Teatr gwiazd', 'teatr', 'Teatr gwiazd szkło', 'Teatr gwiazd', -162, -140),
    ('Salon pod gwiazdami', 'salon', 'Szklane dno', 'Salon pod gwiazdami', 38, 87),
]
BURTA = [
    *grodzie('Galeria biodra', 'galeria', 'Galeria biodra szkło', 'Galeria biodra', -184, -131, -79, -25),
    *grodzie('Galeria dziobowa', 'galeria', 'Galeria dziobowa szkło', 'Galeria dziobowa', 5, 57, 108, 160),
    *[(f'Apartament {n}', 'kabina', f'Apartament {n} szkło', f'Apartament {n} ', -180, -115) for n in (1, 2, 3, 4)],
    *grodzie('Most widokowy', 'galeria', 'Most widokowy szkło', 'Most widokowy', -96, -48, 0),
    *[(f'Pomost {n}', 'galeria', f'Pomost {n}', f'Pomost {n}', 30, 116) for n in (1, 2, 3)],
    *[w for n in (1, 2, 3, 4) for w in grodzie(f'Kabiny biodra {n}, część', 'kabina', f'Balkony biodra {n}', f'Kabiny biodra {n}', -181, -121, -65, 0)],
    *grodzie('Kabiny błotnika', 'kabina', 'Balkony błotnika', 'Kabiny błotnika', 15, 61, 102, 146),
    *grodzie('Salon burtowy', 'salon', 'Salon burtowy', 'Salon burtowy', 15, 73, 130),
    ('Lobby burtowe', 'salon', 'Lobby burtowe', 'Lobby burtowe', 70, 96),
    ('Atrium', 'hotel', 'Atrium', 'Atrium', -40, -8),
    ('Salon rufowy', 'salon', 'Salon rufowy szkło', 'Salon rufowy', -200, -150),
    *grodzie('Kabiny od kanału, biodro', 'kabina', 'Okna biodra od kanału', 'Okna biodra od kanału', -188, -150, -115, -80, -40),
    *grodzie('Kabiny od kanału, błotnik', 'kabina', 'Okna błotnika od kanału', 'Okna błotnika od kanału', -18, 30, 75, 118, 164),
    *grodzie('Kabiny od kanału, kadłub', 'kabina', 'Okna kadłuba od kanału', 'Okna kadłuba od kanału', -188, -142, -98, -54, -10, 34, 78, 122, 164),
    ('Szalupy rufowe', 'lodzie', '-', 'Szalupy rufowe', -165, -12),
    ('Przystań', 'lodzie', '-', 'Pasażerowie przystani', -12, 27),
    ('Szalupy dziobowe', 'lodzie', '-', 'Szalupy dziobowe', 27, 135),
]
TABELA = [(n, r, s, l, a, b, '') for n, r, s, l, a, b in SRODEK] + [(f'{n} {q}', r, s, l, a, b, q) for q in 'LP' for n, r, s, l, a, b in BURTA]


def przedzial(miejsce, x, kolumna):
    """Numer przedziału dla nazwy części albo miejsca; kolumna 2 to tafle, 3 to ludzie."""
    m = re.fullmatch(r'(.*?)(?: ([LP]))?', miejsce)
    # szkło nad osią okrętu ma połówki L i P, a przedział pod nim jest wspólny
    w = [i for i, t in enumerate(TABELA) if t[4] <= x < t[5] and t[6] in ('', m[2]) and re.match(t[kolumna], m[1])]
    if len(w) != 1:
        raise ValueError(f'{miejsce} (x {x}): przedziały {[TABELA[i][0] for i in w]}')
    return w[0]


def policz(obiekty, siatki, zrodla, ludzie):
    """→ przedziały, przydział obiektów {nazwa: (numer, normalna na zewnątrz)}, przydział ludzi (lista numerów).
    obiekty: wpisy `plyty.json`; siatki: {nazwa: dict(P, T)}; zrodla: {obiekt sceny: część modelu}; ludzie: rekordy `ludzie.json`."""
    pudla = [[np.full(3, 1e9), np.full(3, -1e9)] for _ in TABELA]
    pole = np.zeros(len(TABELA))
    nr = {}

    def dopisz(i, lo, hi):
        pudla[i] = [np.minimum(pudla[i][0], lo), np.maximum(pudla[i][1], hi)]
    for o in obiekty:
        if o['klasa'] == 'szyba':
            i = przedzial(zrodla[o['obiektSceny']]['z'], o['srodek'][0], 2)
            nr[o['nazwa']] = i
            pole[i] += o['poleSiatki']
            dopisz(i, o['pudlo']['min'], o['pudlo']['max'])
    kto = []
    for q in ludzie:
        p = np.array(q['p'])
        i = przedzial(q['miejsce'], p[0], 3)
        kto.append(i)
        dopisz(i, p - (.5, .5, .1), p + (.5, .5, 2))
    wy = []
    for (n, r, *_), (lo, hi), a in zip(TABELA, pudla, pole):
        if hi[0] < lo[0]:
            raise ValueError(f'{n}: pusty przedział')
        # za szkłem kabin nie zawsze ktoś stoi, więc głębokość bierze się z rodzaju wnętrza (ku osi okrętu)
        if lo[1] * hi[1] > 0 and hi[1] - lo[1] < GLEBOKOSC[r]:
            if lo[1] > 0:
                lo = np.array([lo[0], max(0, hi[1] - GLEBOKOSC[r]), lo[2]])
            else:
                hi = np.array([hi[0], min(0, lo[1] + GLEBOKOSC[r]), hi[2]])
        obj = max(400, a * GLEBOKOSC[r]) if a else 5000
        wy.append(dict(nazwa=n, rodzaj=r, objetosc=round(float(obj)), min=[round(float(v), 1) for v in lo], max=[round(float(v), 1) for v in hi]))
    zakres = [(np.array(w['min']), np.array(w['max'])) for w in wy]
    dane = {}
    for o in obiekty:
        s = siatki[o['nazwa']]
        n = np.cross(s['P'][s['T'][:, 1]] - s['P'][s['T'][:, 0]], s['P'][s['T'][:, 2]] - s['P'][s['T'][:, 0]]).sum(0)
        c = np.array(o['srodek'])
        if o['nazwa'] in nr:
            i = nr[o['nazwa']]
            n = n / max(np.linalg.norm(n), 1e-9)
            dane[o['nazwa']] = (i, [round(float(v), 3) for v in n])
        elif o['typ'] == 'plyta':           # blacha zamyka pomieszczenie, przy którym leży; podłogi i ściany wnętrza nie dzielą od próżni
            odl = [float(np.linalg.norm(np.maximum(0, np.maximum(lo - c, c - hi)))) for lo, hi in zakres]
            i = int(np.argmin(odl))
            if odl[i] <= 5:
                dane[o['nazwa']] = (i, None)
    return wy, dane, kto


def raport(wy, dane, kto, obiekty):
    ile = [[0, 0, 0] for _ in wy]
    for o in obiekty:
        if o['nazwa'] in dane:
            ile[dane[o['nazwa']][0]][0 if o['klasa'] == 'szyba' else 1] += 1
    for i in kto:
        ile[i][2] += 1
    for w, (s, b, l) in zip(wy, ile):
        print(f"  {w['nazwa']:36s} {w['objetosc']:6d} j3, tafle {s:2d}, blachy {b:3d}, ludzie {l:3d}")
    zle = [o['nazwa'] for o in obiekty if o['nazwa'] in dane and o['klasa'] == 'szyba'
           and np.dot(dane[o['nazwa']][1], np.array(o['srodek']) - (np.array(wy[dane[o['nazwa']][0]]['min']) + wy[dane[o['nazwa']][0]]['max']) / 2) < 0]
    print(f'przedziały {len(wy)}, tafle zwrócone do środka: {len(zle)}', zle[:8])
    return math.fsum(w['objetosc'] for w in wy)
