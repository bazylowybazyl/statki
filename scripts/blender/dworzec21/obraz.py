# ZŁOŻENIE DWORCA W SCENIE RINGU do obrazów: pola ściany po obu stronach, wieże, hala, tarasy, molo, pociągi, ludzie, statki, napisy ekranów.
import math
import os
import numpy as np
import bpy
import barwy
import boki
import hala
import koniec
import molo
import plyta
import pociag
import scena
import sciana
import taras
import wieza
from siatka import Bufor
from wymiary import AR, L, PER, W

K = W.kondygnacje
SCENA = dict(koniec_a=(-32, -16), centrum=(-27, -14))             # pola dworca: numery połówek przęsła względem początku miejsca (na siatce ringu)
SZYBKO = os.environ.get('DWORZEC_SZYBKO') == '1'
_wz = {}


def wzor(nazwa, robi, strona):
    k = f'{nazwa} {"K" if strona > 0 else "M"}'
    if k not in _wz: _wz[k] = scena.obiekt(k, robi(), strona)
    return _wz[k]


def poziom(x, oko): d = abs(x - oko); return 2 if d < 5200 else 1


def instancje(baza, nazwa, o, poz, kat=None, skala=None):
    """Instancje w układzie miejsca: poz (n, 3) = x po łuku, y, z; kat — obrót wokół pionu."""
    P = np.array([baza.punkt(*p) for p in poz]); a = -np.asarray(poz)[:, 0] / baza.trasa.R_RINGU + (0 if kat is None else np.asarray(kat))
    q = np.column_stack([np.cos(a / 2), 0 * a, 0 * a, np.sin(a / 2)])
    if o.name not in baza._kolekcja('Wzory').objects: baza._kolekcja('Wzory').objects.link(o)
    return baza.instancje(nazwa, o, P, q, skala, None, baza.kolekcja_koncepcji())


def zbuduj(miejsce, baza):
    a, c = SCENA[miejsce]; k = baza.S.kadr[0] if getattr(baza.S, 'kadr', None) else None; oko = float(k['oko'][0]) if k else -6000.0
    s0 = baza.MIEJSCA[miejsce] * 1000; pol = baza.KROK / 2; przes = round(s0 / baza.KROK) * baza.KROK - s0
    pola = [(i, przes + (i + .5) * pol) for i in range(a, c)]; x0, x1 = pola[0][1] - pol / 2, pola[-1][1] + pol / 2
    for y0, y1, z0, z1 in ((1100, 1660, -2600, -480), (1536, 8300, -838, 1600), (-1660, -1100, -2600, -480), (-2190, -1536, -838, -120)): baza.wytnij(x0 - (940 if abs(y0) < 1200 or abs(y1) < 1200 else 0), x1 + (940 if abs(y0) < 1200 or abs(y1) < 1200 else 0), y0, y1, z0, z1, 'dworzec')
    st = lambda o, xs: baza.postaw(o, [(x, 0, 0) for x in xs], na_osi=False)
    grupy = {}
    for i, x in pola:
        d = poziom(x, oko); odm = 'loggia' if i % 3 == 1 else 'ekran'; tar = 'rotunda' if i % 2 == 0 else 'ogrody'
        for s in (1, -1): dopisz(grupy, f'Ściana {odm} {d}', lambda odm=odm, d=d: sciana.sciana(odm, d), s, x)
        dopisz(grupy, f'Hala {d}{" k" if i % 3 == 0 else ""}', lambda d=d, i=i: hala.hala(d, i % 3 == 0), 1, x); dopisz(grupy, f'Molo {d}', lambda d=d: molo.molo(d), 1, x); dopisz(grupy, f'Płyta {d}', lambda d=d: plyta.plyta(d), 1, x); dopisz(grupy, f'Taras {tar} {d}', lambda tar=tar, d=d: taras.taras(tar, d), -1, x)
        if abs(x - oko) < 3400 and not SZYBKO:
            for s in (1, -1): dopisz(grupy, 'Meble', sciana.meble, s, x)
        if i % 2 == 0:
            for s in (1, -1): dopisz(grupy, f'Wieża {d}', lambda d=d: wieza.wieza(d), s, x - pol / 2)
    for (n, s), (f, xs) in grupy.items(): st(wzor(n, f, s), xs)
    for n, f, s, x in (('Koniec hali l', lambda: boki.hala_koniec(2).lustro(), 1, x0), ('Koniec hali', lambda: boki.hala_koniec(2), 1, x1), ('Koniec tarasu', lambda: boki.taras_koniec(2), -1, x1), ('Koniec tarasu l', lambda: boki.taras_koniec(2).lustro(), -1, x0),
                       ('Koniec', lambda: koniec.koniec(1), 1, x1), ('Koniec', lambda: koniec.koniec(1), -1, x1), ('Koniec l', lambda: koniec.koniec(1).lustro(), 1, x0), ('Koniec l', lambda: koniec.koniec(1).lustro(), -1, x0)): st(wzor(n, f, s), [x])
    pociagi(baza, x0, x1, oko); statki_pasazerskie(baza, pola, pol)
    if not SZYBKO: ludzie(baza, x0, x1, oko)
    ekrany(baza, pola, oko)


def dopisz(g, n, f, s, x): g.setdefault((n, s), (f, []))[1].append(x)


def pociagi(baza, x0, x1, oko):
    r = np.random.default_rng(7); wag, cz, czl = wzor('Wagon', lambda: pociag.wagon(2), 1), wzor('Człon', lambda: pociag.czlo(2), 1), wzor('Człon lustro', lambda: pociag.czlo(2).lustro(), 1); M = {'w': [], 'p': [], 't': []}
    tory = []
    for s in (1, -1):
        for i in range(3):
            for j, d in enumerate((21, 108, 174) if i < 2 else (21, 108)): tory.append((s * (K[i].lico + d), K[i].z, j))
    tory += [(g, W.hala.z, 0) for g in W.hala.tory]
    for n, (y, z, j) in enumerate(tory):
        x = x0 + r.uniform(200, 1700); blok = oko + 1500 + r.uniform(-250, 250) if j == 0 else None      # przy oku na zewnętrznym torze zawsze ktoś stoi
        while x < x1 - 700:
            if blok is not None and x > blok - 1700: x, blok = max(x if x < blok else blok, blok), None
            for rodz, dx, ob in pociag.sklad(): M['w' if rodz == 'wagon' else 'p' if ob == 0 else 't'].append((x + dx, y, z + 2.2))
            x += r.uniform(1500, 3300)
    for k, o in (('w', wag), ('p', cz), ('t', czl)): instancje(baza, 'Pociągi ' + k, o, np.array(M[k]))


def statki_pasazerskie(baza, pola, pol):
    import statki
    for i, x in pola:
        kol = [('liniowiec', x, molo.G1 + 40 + 317)] if i % 3 else []
        kol += [('jacht', x + pol / 2, molo.G1 + 60 + 219)] if i % 2 else []
        for nazwa, xx, g in kol:
            o = statki.wczytaj(nazwa, daleko=False); w = statki.wymiary(nazwa); dol = float(w[0][2]) if np.ndim(w[0]) else -w[2] / 2
            instancje(baza, f'Statek {nazwa} {i}', o, np.array([(xx, g, molo.STEPKA - dol)]), np.array([math.pi / 2]))


def ludzie(baza, x0, x1, oko):
    r = np.random.default_rng(3); wz = [scena.ludek(b, f'Pasażer {i}') for i, b in enumerate(((.05, .07, .12), (.30, .26, .22), (.22, .07, .05), (.10, .16, .20), (.42, .40, .36), (.03, .03, .035)))]
    P = []; a, c = max(x0, oko - 900), min(x1, oko + 4600)
    def pas(n, g0, g1, z, s, xx=(a, c)): P.append(np.column_stack([r.uniform(*xx, n), s * r.uniform(g0, g1, n), np.full(n, z)]))
    for s in (1, -1):
        for i in range(3): pas(9000, K[i].lico + 35, K[i].slupy - 2, K[i].z + PER, s); pas(900, K[i].slupy - 8, K[i].slupy + 5, K[i].z + sciana.BALKON + .5, s)
    for g in W.hala.perony: pas(4500, g - 34, g + 34, W.hala.z + PER, 1)
    pas(2500, 1412, 1500, W.hala.z, 1); pas(5000, 1412, 1520, W.taras.z0, -1); pas(6000, taras.GP + 5, 2155, W.taras.z1, -1)
    for i in range(taras.N):                                                    # schody: tylko na biegach przy rotundach
        g, z = taras.uskok(i); n = 9000; x = r.uniform(a, c, n); u = r.uniform(0, 1, n); P.append(np.column_stack([x, -(g + taras.BIEG * u), z + taras.STOPIEN * np.ceil(u * 26) / 26]))
        pol = baza.KROK / 2; f = (x - x0) / pol; nr = np.floor(f); lok = (f - nr - .5) * pol; ok = np.where((nr.astype(int) + SCENA[baza.S.miejsce][0]) % 2 == 0, np.abs(np.abs(lok) - 210) < 60, np.abs(lok) < 88); P[-1] = P[-1][ok]
    P = np.concatenate(P); kat = r.uniform(0, 2 * math.pi, len(P)); w = r.integers(0, len(wz), len(P)); sk = r.uniform(.92, 1.08, len(P))
    for i, o in enumerate(wz): m = w == i; instancje(baza, f'Ludzie {i}', o, P[m], kat[m], np.repeat(sk[m][:, None], 3, 1))
    print(f'ludzi: {len(P)}', flush=True)


NAPISY = ('DWORZEC CENTRALNY', 'ODJAZDY   10:12  PALMA NOVA  PERON 4     10:15  PORT R01  PERON 7     10:19  BRAMA  PERON 2', 'WITAJ W DOMU', 'JEDEN RING · JEDEN DOM')
def ekrany(baza, pola, oko):
    q = W.gzyms; wys = q.ekran1 - q.ekran0
    m = bpy.data.materials.new('Treść ekranów'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (1, .74, .40, 1); b.inputs['Emission Strength'].default_value = 1.5
    wys2 = {}
    for s in (1, -1):
        i = 0
        for nr, x in pola:
            if nr % 3 == 1: continue
            t = NAPISY[(nr // 3 + (s > 0)) % len(NAPISY)] if nr % 3 == 0 else None
            if t is None: continue
            c = bpy.data.curves.new('Napis', 'FONT'); c.body = t; c.size = wys * (.62 if len(t) < 40 else .30); c.align_x, c.align_y = 'CENTER', 'CENTER'; c.materials.append(m); o = bpy.data.objects.new('Napis', c); baza.kolekcja_koncepcji().objects.link(o)
            p = baza.trasa.punkt(x + (0 if s > 0 else 0), s * (q.lico + 2.6), (q.ekran0 + q.ekran1) / 2); o.location = p; o.rotation_euler = (math.pi / 2, 0, 0 if s > 0 else math.pi)
