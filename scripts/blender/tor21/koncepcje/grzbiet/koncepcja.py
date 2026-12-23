# KONCEPCJA „ŻYWY GRZBIET”: tor, przy którym się mieszka. Po stronie kosmosu ciągnie się nad szyną oporową liniowe miasto z ogrodami
# pod szkłem, tor jest jego ulicą, tunel podziemną aleją. Części: narz.py (narzędzia), tor.py (przyspieszacz i fala), grzbiet.py
# (podstawa i odmiany przęsła), platformy.py, tunel.py. Kolejność odmian daje `odmiana(nr)`: stała dla numeru przęsła ringu.
import math
import random
import sys
for _n in ('narz', 'tor', 'grzbiet', 'platformy', 'tunel'): sys.modules.pop(_n, None)
import warsztat as w
import statki
import narz
import tor
import grzbiet
import platformy
import tunel

# Kolejność na ringu: nieregularna, bez dwóch takich samych obok siebie i bez powtórki krótszej niż 29 przęseł. Przesunięcie dobrane
# tak, żeby przy km 1000 obok okrętu stały tarasy, dalej pierścień, a za rufą niska przystań i oranżerie.
KOLEJNOSC = 'BSADCBACASBACBACDABCASBCABDCA'
NR_1000 = 528                                        # przęsło, w którego obrębie leży km 1000


def odmiana(nr): return KOLEJNOSC[(nr - NR_1000) % len(KOLEJNOSC)]


def zbuduj_przeslo(k):
    nazwa, bud, rodzaj = grzbiet.ODMIANY[k]; los = random.Random('grzbiet ' + k)
    tor.tor(); grzbiet.podstawa(los); bud(los)
    return narz.scal(nazwa, rodzaj=rodzaj)


def postaw_tor(baza, x0, x1):
    s0 = baza.MIEJSCA[baza.S.miejsce] * 1000; grupy = {}
    for x in baza.przesla_od_do(x0, x1): grupy.setdefault(odmiana(math.floor((s0 + x) / baza.KROK)), []).append((x, 0, 0))
    for k, poz in sorted(grupy.items()): baza.postaw(zbuduj_przeslo(k), poz)


def postaw_tunel(baza, x0, x1):
    """Pasaż, co czwarty segment studnia; od początku rampy same pasy boczne, a gdzie rampa jest już nad stropem — park w środku."""
    s0 = baza.MIEJSCA['centrum'] * 1000; grupy = {}
    def rodz(x): return 'P' if x > -7500 else 'B' if x > baza.X_RAMPY else 'W' if math.floor((s0 + x) / baza.KROK) % 4 == 2 else 'T'
    xs = baza.przesla_od_do(x0, x1)
    for x in xs: grupy.setdefault(rodz(x), []).append((x, 0, 0))
    for k, poz in sorted(grupy.items()):
        tunel.segment(k, random.Random('tunel ' + k)); nazwa = dict(T='Tunel pasaż', W='Tunel studnia', B='Tunel pod rampą', P='Tunel park')[k]
        baza.postaw(narz.scal(nazwa, rodzaj='rampa' if k in 'BP' else 'tunel'), poz, z_pasa=baza.Z_TUNELU)
    ok = statki.okret('centrum') or -18800; blisko = [x for x in xs if ok - 6500 < x < ok + 14500]; dalej = [x for x in xs if x > ok + 14500]
    tunel.lampy(baza, [(x, 1) for x in blisko] + [(q[len(q) // 2], len(q)) for q in (dalej[i:i + 5] for i in range(0, len(dalej), 5))], rodz)
    tunel.kres(); baza.postaw(narz.scal('Kres tunelu', rodzaj='rampa'), [(xs[-1] + 940, 0, 0)], z_pasa=baza.Z_TUNELU)
    tunel.brama_rampy(); baza.postaw(narz.scal('Brama rampy', rodzaj='rampa'), [(baza.X_RAMPY + 380, 0, 0)], z_pasa=baza.Z_TUNELU)


def siatka_cewek(baza, x, krok):
    """Najbliższe uzwojenie w siatce przęseł: fala świeci na prawdziwych cewkach."""
    s0 = baza.MIEJSCA[baza.S.miejsce] * 1000; sr = (math.floor((s0 + x) / baza.KROK) + .5) * baza.KROK - s0
    return sr + (round((x - sr) / krok - .5) + .5) * krok


def fale(baza, miejsce):
    """Fala jedzie z platformą (`z_okretem`), ale świeci tylko na cewkach, które naprawdę są w torze."""
    rodz = 'tunel' if miejsce == 'centrum' else 'przeslo'; x = statki.okret(miejsce)
    if x is None and statki._bez_statkow(): x = statki.OKRETY[miejsce][0]
    if x is not None and miejsce != 'koniec_a' and not (miejsce == 'centrum' and x > baza.X_RAMPY):
        xc = siatka_cewek(baza, x, tor.KROK_CEWKI)
        for i, (a, b) in enumerate(((-1500, -400), (-400, 700), (700, 1700), (1700, 2420))):
            sr = tor.fala_glowna(a, b); baza.postaw(narz.scal(f'Fala cewek {i + 1}', rodzaj=rodz), [(xc + sr, 0, 0)], z_pasa=baza.Z_TUNELU)['z_okretem'] = True
    grupy = {}
    for nazwa, xs, pas, kier in statki.rozklad(miejsce):
        if abs(xs - (x or 0.0)) < 26000 and not (miejsce == 'koniec_a' and xs < 61000) and not (miejsce == 'czolo_b' and xs > -800):
            grupy.setdefault((pas, 'rampa' if miejsce == 'centrum' and xs > baza.X_RAMPY - 800 else rodz), []).append((siatka_cewek(baza, xs, 1892.0 / 40), 0, 0))
    for (pas, r), poz in grupy.items():
        tor.fala_boczna(-780, 780, statki._y(pas)); baza.postaw(narz.scal('Fala cewek, pas ' + pas + (' pod rampą' if r == 'rampa' else ''), rodzaj=r), poz, z_pasa=baza.Z_TUNELU)['z_okretem'] = True


def podglad(baza):
    """Oględziny: GRZBIET_OKO=\"x,y,z;x,y,z;fov\" (z od osi pasów) podmienia kamerę renderowanego widoku. Do obrazów końcowych nieużywane."""
    import os
    q = os.environ.get('GRZBIET_OKO')
    if not q: return
    a, b, f = q.split(';'); (x, y, z), (u, v, h) = ([float(t) for t in r.split(',')] for r in (a, b)); stara = baza.ustaw_kamere
    k = baza.trasa.z_punktu(baza.trasa.punkt(x, y, z - 3600), baza.trasa.punkt(u, v, h - 3600), float(f)); baza.ustaw_kamere = lambda _, sz, wy: stara(k, sz, wy)


def zbuduj(miejsce, baza):
    podglad(baza)
    ZAKRES = {'koniec_a': (60000, 118000), 'odkryty': (-70000, 160000), 'czolo_b': (-125000, -1), 'centrum': (-1, 0)}
    if miejsce != 'centrum': postaw_tor(baza, *ZAKRES[miejsce]); fale(baza, miejsce)
    if miejsce == 'centrum': baza.wytnij_rampe(); postaw_tunel(baza, -75000, 110000); fale(baza, miejsce)
    statki.ruch(miejsce, platformy.platforma_mala, platformy.UCHWYT_Z)
    statki.platforma_okretu(miejsce, platformy.platforma_duza())
