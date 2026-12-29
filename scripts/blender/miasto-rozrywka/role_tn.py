# -*- coding: utf-8 -*-
"""ROZRYWKA MIASTA: materiały ponad umowę paczki (`.tmp/paczka-budynki-tn/CZYTAJ-NAJPIERW.md`) i ich role w materiale tn-1.

`ROLE_ROZRYWKI` dokłada się do `MAPA` konwertera `scripts/blender/budowle_osobne_tn.py`; ten sam układ pól:
materiał → (rola, barwa liniowo, krok szprosów tafli | None = bez tafli, par stały | None = (W, H, N) tafli).
`PODGLAD` to barwy do renderów w Blenderze (dzień i noc), dobrane do obrazu w grze; na grę nie wpływa.
"""
import math
from liscie import MATERIALY as LISCIE, ROLE as ROLE_LISCI

J = (1.0, 1.0, 1.0)
P1 = (1.0, 1.0, 1.0)

ROLE_ROZRYWKI = {
    # boisko: zieleń w dwóch odcieniach (pasy koszenia) i linie; wersje `-sw` świecą nocą światłem masztów (rola swiatlo: moc × 5)
    'murawa-1':     ('zielen', (0.115, 0.235, 0.060), None, P1),
    'murawa-2':     ('zielen', (0.085, 0.185, 0.048), None, P1),
    'linia':        ('zielen', (0.80, 0.82, 0.78), None, P1),
    'murawa-1-sw':  ('swiatlo', (0.115, 0.235, 0.060), None, (0.26, 0.0, 1.0)),
    'murawa-2-sw':  ('swiatlo', (0.085, 0.185, 0.048), None, (0.26, 0.0, 1.0)),
    'linia-sw':     ('swiatlo', (0.80, 0.82, 0.78), None, (0.115, 0.0, 1.0)),
    'zywoplot':     ('zielen', (0.060, 0.125, 0.040), None, P1), 'zywoplot-2':   ('zielen', (0.095, 0.165, 0.050), None, P1),
    # powierzchnie barwne bez wzoru
    'drewno':       ('meble', (0.42, 0.26, 0.15), None, P1),
    'dywan':        ('meble', (0.42, 0.045, 0.050), None, P1),
    'czern':        ('meble', (0.030, 0.032, 0.036), None, P1),
    'turkus':       ('meble', (0.08, 0.42, 0.46), None, P1),
    'mosiadz':      ('meble', (0.62, 0.42, 0.13), None, P1),
    'skora':        ('meble', (0.42, 0.28, 0.20), None, P1),
    # te same barwy w świetle imprezy (zawodnicy, wykonawcy, ławki): nocą świecą połową swojej barwy
    **{n + '-sw': ('swiatlo', b, None, (0.11, 0.0, 1.0)) for n, b in (('turkus', (0.08, 0.42, 0.46)), ('koral', (0.72, 0.20, 0.07)), ('biel', (0.82, 0.79, 0.72)), ('czern', (0.045, 0.048, 0.055)), ('mosiadz', (0.62, 0.42, 0.13)), ('skora', (0.42, 0.28, 0.20)), ('drewno', (0.42, 0.26, 0.15)), ('dywan', (0.36, 0.026, 0.032)))},
    # ściany oświetlonych wnęk (paszcza kasyna, portale): ciepłe światło lamp sufitu, nocą pełne
    'wnetrze-cieple': ('wneka', (0.36, 0.26, 0.17), None, (2.0, 0.0, 0.0)), 'wnetrze-cieple-2': ('wneka', (0.22, 0.155, 0.10), None, (2.0, 0.0, 0.0)), 'wnetrze-cieple-3': ('wneka', (0.12, 0.085, 0.055), None, (2.0, 0.0, 0.0)),
    'schody-cieple': ('swiatlo', (0.62, 0.53, 0.42), None, (0.055, 0.0, 1.0)),
    # kasyna: karmin i złoto nad wejściem, kopuły, fasada podświetlona od dołu (trzy jasności), strumienie fontanny
    'karmin-ciche': ('swiatlo', (0.50, 0.022, 0.026), None, (0.075, 0.0, 1.0)),
    'karmin':       ('swiatlo', (0.62, 0.030, 0.034), None, (0.115, 0.0, 1.0)), 'karmin-2':     ('swiatlo', (0.30, 0.012, 0.018), None, (0.10, 0.0, 1.0)),
    'szafir':       ('swiatlo', (0.045, 0.11, 0.42), None, (0.20, 0.0, 1.0)), 'fiolet':       ('swiatlo', (0.17, 0.045, 0.36), None, (0.20, 0.0, 1.0)), 'lazur':        ('swiatlo', (0.05, 0.40, 0.46), None, (0.17, 0.0, 1.0)),
    'szafir-2':     ('swiatlo', (0.028, 0.070, 0.30), None, (0.13, 0.0, 1.0)), 'fiolet-2':     ('swiatlo', (0.110, 0.030, 0.25), None, (0.13, 0.0, 1.0)), 'lazur-2':      ('swiatlo', (0.032, 0.29, 0.36), None, (0.12, 0.0, 1.0)),      # ciemniejsze szybki witraża
    'patyna':       ('swiatlo', (0.10, 0.33, 0.29), None, (0.050, 0.0, 1.0)),
    'fasada-1':     ('swiatlo', (0.86, 0.68, 0.44), None, (0.125, 0.0, 1.0)), 'fasada-2':     ('swiatlo', (0.86, 0.70, 0.48), None, (0.075, 0.0, 1.0)), 'fasada-3':     ('swiatlo', (0.86, 0.71, 0.50), None, (0.042, 0.0, 1.0)),
    'strumien':     ('swiatlo', (0.60, 0.82, 0.92), None, (0.07, 0.0, 1.0)), 'zloto-sw':     ('swiatlo', (0.80, 0.46, 0.10), None, (0.17, 0.0, 1.0)),
    'zeton-3s':     ('swiatlo', (0.02, 0.36, 0.13), None, (0.11, 0.0, 1.0)),
    'dywan-gali':   ('swiatlo', (0.30, 0.020, 0.036), None, (0.075, 0.0, 1.0)),
    'deski-sceny':  ('swiatlo', (0.20, 0.10, 0.24), None, (0.16, 0.0, 1.0)),
    # światła: lampy boiska, linie świetlne, woda basenu
    'jupiter':      ('swiatlo', (0.90, 0.95, 1.0), None, (0.62, 0.08, 0.0)),
    'reflektor':    ('swiatlo', (1.0, 0.72, 0.42), None, (3.8, 0.0, 0.0)),       # soczewka reflektora fasady: mocna, ale odwrócona od ulicy
    'listwa-boiska': ('swiatlo', (0.90, 0.95, 1.0), None, (0.17, 0.10, 0.0)),
    'listwa-sceny': ('swiatlo', (1.0, 0.10, 0.55), None, (0.13, 0.05, 0.3)),
    'obrys':        ('swiatlo', (1.0, 0.66, 0.30), None, (0.17, 0.0, 0.5)),
    'linia-ciepla': ('swiatlo', (1.0, 0.70, 0.36), None, (0.50, 0.25, 0.4)),
    'linia-turkus': ('swiatlo', (0.30, 0.85, 1.0), None, (0.42, 0.25, 0.4)),
    'obrys-turkus': ('swiatlo', (0.30, 0.85, 1.0), None, (0.15, 0.0, 0.5)),
    'linia-koral':  ('swiatlo', (1.0, 0.26, 0.13), None, (0.42, 0.25, 0.4)),
    'woda':         ('swiatlo', (0.08, 0.52, 0.64), None, (0.045, 0.10, 1.0)),
    # okno pokoju: nocą świeci część pokoi (hasz tafli i egzemplarza), z zasłonami jak w mieszkaniach
    'okno-pokoj':   ('okno', (0.071, 0.074, 0.085), 1.6, None),
    # reklamy i ekrany strefy handlu
    'ekran':        ('ekran', J, 1e9, 'pasmo'),
    'ekran-plakat': ('ekran', J, 1e9, 'plakat'),
    'neon-cyjan':   ('neon-cyjan', J, 1e9, 'neon'),
    'neon-magenta': ('neon-magenta', J, 1e9, 'neon'),
    'neon-koral':   ('neon-koral', J, 1e9, 'neon'),
    'neon-zloto':   ('neon-zloto', J, 1e9, 'neon'),
    'witryna':      ('witryna', (0.07, 0.08, 0.08), 1e9, 'witryna'),
}

ROLE_ROZRYWKI.update(ROLE_LISCI)                      # liście, kwiaty i kora krzewów i drzewek z parków
# pałac: kamień w trzech odcieniach, marmur kolumn, blacha dachu; ludzie: skóra, włosy, ubrania wieczorowe
KAMIEN = {'kamien': (.80, .69, .52), 'kamien-2': (.70, .59, .43), 'kamien-3': (.60, .50, .37), 'kamien-4': (.87, .80, .67), 'marmur': (.86, .82, .75), 'blacha': (.115, .36, .315), 'blacha-2': (.085, .28, .25)}
LUDZIE = {'skora-1': (.60, .36, .25), 'skora-2': (.42, .24, .16), 'skora-3': (.70, .46, .34), 'skora-4': (.17, .09, .06), 'wlosy-1': (.035, .024, .018), 'wlosy-2': (.12, .065, .03), 'wlosy-3': (.36, .23, .10), 'wlosy-4': (.33, .32, .31),
          'ub-czern': (.022, .022, .026), 'ub-biel': (.78, .76, .72), 'ub-bordo': (.32, .015, .035), 'ub-zloty': (.62, .40, .11), 'ub-granat': (.03, .05, .16), 'ub-grafit': (.09, .095, .11), 'ub-krem': (.72, .60, .42), 'ub-szmaragd': (.015, .21, .13)}
WNETRZE = {'sukno': (.012, .20, .10), 'mahon': (.20, .065, .030), 'orzech': (.30, .15, .070), 'aksamit': (.36, .018, .030), 'posadzka': (.74, .68, .56), 'posadzka-2': (.10, .075, .055), 'posadzka-3': (.42, .30, .20), 'krysztal': (.80, .84, .86), 'auto-czern': (.018, .018, .022), 'auto-biel': (.80, .78, .73), 'auto-bordo': (.22, .012, .022), 'stal-ciemna': (.30, .31, .33), 'zeton-1': (.62, .03, .03), 'zeton-2': (.03, .08, .42), 'zeton-3': (.02, .30, .12), 'karta': (.86, .84, .80)}
# role pod fakturę budynków (`dema/budowa-miasta/fakturaTn.js`): ściana dostaje płyty z fugami, gładki kamień gzymsów i kolumn fakturę bez fug, dach to malowana blacha, a złocenia to szczotkowany metal, który nocą nie świeci
ROLA_KAMIENIA = {'kamien': 'okladzina', 'blacha': 'urzadzenia', 'blacha-2': 'urzadzenia'}
ROLE_ROZRYWKI.update({n: (ROLA_KAMIENIA.get(n, 'wneka'), b, None, (0.0, 0.0, 0.0)) for n, b in KAMIEN.items()}); ROLE_ROZRYWKI['lazur-cichy'] = ('swiatlo', (0.045, 0.37, 0.43), None, (0.045, 0.0, 1.0)); ROLE_ROZRYWKI['okno-zgaszone'] = ('szklo', (0.045, 0.070, 0.080), None, (1.0, 1.0, 1.0)); ROLE_ROZRYWKI['dywan-czerwony'] = ('zielen', (0.42, 0.026, 0.034), None, P1); ROLE_ROZRYWKI['zloto-okucia'] = ('grafit', (0.83, 0.52, 0.13), None, (0.0, 0.0, 0.0)); ROLE_ROZRYWKI.update({n: ('meble', b, None, P1) for n, b in WNETRZE.items()}); ROLE_ROZRYWKI['tyl-auta'] = ('swiatlo', (.75, .03, .02), None, (.10, .15, 1.0)); ROLE_ROZRYWKI.update({n: ('meble', b, None, P1) for n, b in LUDZIE.items()})
# materiał → (barwa dnia liniowo, metal, szorstkość, barwa emisji, moc nocą, moc za dnia)
PODGLAD = {
    'karmin': ((.62, .03, .034), 0, .5, (.62, .03, .034), .6, 0), 'karmin-2': ((.30, .012, .018), 0, .5, (.30, .012, .018), .5, 0), 'szafir': ((.045, .11, .42), 0, .3, (.045, .11, .42), 1.0, 0), 'fiolet': ((.17, .045, .36), 0, .3, (.17, .045, .36), 1.0, 0), 'lazur': ((.05, .40, .46), 0, .3, (.05, .40, .46), .9, 0),
    'patyna': ((.10, .33, .29), 0, .5, (.10, .33, .29), .25, 0), 'fasada-1': ((.80, .64, .42), 0, .6, (.86, .62, .36), .6, 0), 'fasada-2': ((.80, .66, .45), 0, .6, (.86, .64, .38), .36, 0), 'fasada-3': ((.80, .67, .47), 0, .6, (.86, .65, .40), .2, 0), 'strumien': ((.60, .82, .92), 0, .2, (.60, .82, .92), .7, .1), 'zloto-sw': ((.80, .46, .10), .3, .35, (.80, .46, .10), .8, 0),
    'zarowki': ((.10, .05, .03), 0, .4, (1, .62, .24), 1.6, .5), 'bebny': ((.05, .02, .03), 0, .2, (1, .25, .15), 1.0, .5),
    'lakier': ((.74, .69, .60), 0, .4, None, 0, 0), 'lakier-2': ((.62, .575, .50), 0, .45, None, 0, 0),
    'okladzina': ((.74, .69, .60), 0, .45, None, 0, 0), 'okladzina-2': ((.62, .575, .50), 0, .5, None, 0, 0), 'okladzina-3': ((.50, .465, .41), 0, .55, None, 0, 0),
    'rama': ((.060, .064, .072), .3, .5, None, 0, 0), 'metal': ((.42, .43, .45), .5, .42, None, 0, 0), 'szklo': ((.030, .055, .062), 0, .08, None, 0, 0),
    'zloto': ((.74, .44, .08), .5, .34, (1, .66, .26), .9, 0), 'dach': ((.53, .50, .44), 0, .7, None, 0, 0), 'nawierzchnia': ((.36, .335, .29), 0, .8, None, 0, 0),
    'beton': ((.47, .44, .39), 0, .8, None, 0, 0), 'okno': ((.055, .17, .185), 0, .08, (1, .70, .40), 1.1, .0), 'drzwi': ((.10, .10, .10), 0, .3, (1, .78, .50), 1.3, .05),
    'lampa': ((.92, .75, .5), 0, .4, (1, .74, .44), 3.0, .3), 'solar': ((.03, .05, .11), .3, .2, None, 0, 0), 'szklo-hali': ((.30, .50, .55), 0, .12, (1, .62, .30), 1.0, 0),
    'zar': ((1, .3, .06), 0, .4, (1, .30, .06), 2.2, 1.0), 'pasy': ((.6, .4, .05), 0, .6, None, 0, 0),
    'murawa-1': ((.115, .235, .060), 0, .9, None, 0, 0), 'murawa-2': ((.085, .185, .048), 0, .9, None, 0, 0), 'linia': ((.80, .82, .78), 0, .8, None, 0, 0),
    'murawa-1-sw': ((.115, .235, .060), 0, .9, (.115, .235, .060), 2.1, 0), 'murawa-2-sw': ((.085, .185, .048), 0, .9, (.085, .185, .048), 2.1, 0), 'linia-sw': ((.80, .82, .78), 0, .8, (.8, .82, .78), .85, 0),
    'drewno': ((.30, .185, .105), 0, .6, None, 0, 0), 'dywan': ((.30, .03, .035), 0, .8, None, 0, 0), 'czern': ((.02, .022, .025), 0, .6, None, 0, 0), 'turkus': ((.06, .34, .38), 0, .5, None, 0, 0),
    'jupiter': ((.85, .88, .92), 0, .3, (.90, .95, 1), 5.5, .3), 'linia-ciepla': ((.92, .78, .55), 0, .4, (1, .70, .36), 2.4, .35), 'linia-turkus': ((.55, .82, .88), 0, .4, (.30, .85, 1), 2.0, .35),
    'obrys-turkus': ((.60, .84, .90), 0, .4, (.30, .85, 1), .7, 0),
    'linia-koral': ((.92, .45, .32), 0, .4, (1, .26, .13), 2.0, .35),
    'dywan-gali': ((.30, .02, .036), 0, .8, (.30, .02, .036), .4, 0),
    'zywoplot': ((.060, .125, .040), 0, .95, None, 0, 0), 'zywoplot-2': ((.095, .165, .050), 0, .95, None, 0, 0),
    'okno-pokoj': ((.055, .17, .185), 0, .08, (1, .70, .40), 1.1, 0),
    'mosiadz': ((.55, .36, .10), .4, .4, None, 0, 0), 'skora': ((.42, .28, .20), 0, .7, None, 0, 0), 'koral-sw': ((.72, .20, .07), 0, .7, (.72, .20, .07), .5, 0), 'biel-sw': ((.82, .79, .72), 0, .7, (.82, .79, .72), .5, 0), 'turkus-sw': ((.08, .42, .46), 0, .7, (.08, .42, .46), .5, 0), 'czern-sw': ((.045, .048, .055), 0, .7, (.045, .048, .055), .5, 0),
    'mosiadz-sw': ((.62, .42, .13), 0, .7, (.62, .42, .13), .5, 0), 'skora-sw': ((.42, .28, .20), 0, .7, (.42, .28, .20), .5, 0), 'drewno-sw': ((.42, .26, .15), 0, .7, (.42, .26, .15), .5, 0), 'dywan-sw': ((.46, .04, .045), 0, .8, (.46, .04, .045), .5, 0), 'wnetrze-cieple': ((.40, .29, .19), 0, .7, (1, .55, .25), .5, .1), 'wnetrze-cieple-2': ((.34, .25, .17), 0, .7, (1, .55, .25), .3, .06), 'wnetrze-cieple-3': ((.30, .22, .15), 0, .7, (1, .55, .25), .15, .03), 'schody-cieple': ((.62, .53, .42), 0, .7, (.62, .53, .42), .28, 0), 'deski-sceny': ((.20, .10, .24), 0, .5, (.20, .10, .24), .8, 0),
    'reflektor': ((.85, .78, .62), 0, .3, (1, .72, .42), 4.0, 0), 'listwa-boiska': ((.85, .88, .92), 0, .3, (.90, .95, 1), 1.0, .2), 'listwa-sceny': ((.8, .5, .65), 0, .3, (1, .1, .55), .7, .1), 'obrys': ((.90, .75, .50), 0, .4, (1, .66, .30), .85, 0),
    'woda': ((.08, .45, .55), 0, .06, (.10, .60, .72), .8, .08),
    'ekran': ((.03, .04, .06), 0, .15, (.12, .55, 1), 1.3, .8), 'ekran-plakat': ((.03, .04, .06), 0, .15, (.9, .12, .5), 1.3, .8),
    'neon-cyjan': ((.4, .8, .9), 0, .3, (.02, .62, 1), 3, .5), 'neon-magenta': ((.9, .4, .6), 0, .3, (1, .04, .45), 3, .5), 'neon-koral': ((.9, .5, .4), 0, .3, (1, .18, .07), 3, .5), 'neon-zloto': ((.95, .75, .4), 0, .3, (1, .44, .05), 3, .5),
    'witryna': ((.10, .13, .13), 0, .1, (1, .66, .36), 1.2, .5), 'plama': ((.36, .335, .29), 0, .8, (1, .76, .46), .25, 0),
    'lampa-cicha': ((.92, .75, .5), 0, .4, (1, .74, .44), 1.0, .15), 'ekran-banda': ((.03, .05, .07), 0, .2, (.10, .55, .75), 1.0, .45), 'ekran-boisko': ((.03, .04, .06), 0, .15, (.12, .55, 1), 1.3, .7), 'ekran-front': ((.03, .04, .06), 0, .15, (.10, .62, .85), 1.2, .6), 'ekran-scena': ((.03, .04, .06), 0, .15, (.95, .10, .55), 1.5, .8),
    'tlum-plyty': ((.09, .08, .10), 0, .8, (.35, .10, .30), .25, 0),
    'trybuna': ((.10, .30, .34), 0, .7, (.10, .30, .34), .25, 0), 'szyba': ((.05, .12, .13), 0, .05, (1, .72, .42), .8, 0),
}

PODGLAD.update({n: (b, 0, .9, None, 0, 0) for n, b in (*LISCIE.items(), *KAMIEN.items(), *LUDZIE.items(), *WNETRZE.items())}); PODGLAD.update({n: (ROLE_ROZRYWKI[n][1], 0, .3, ROLE_ROZRYWKI[n][1], .6, 0) for n in ('szafir-2', 'fiolet-2', 'lazur-2')}); PODGLAD['zloto-okucia'] = ((.74, .46, .11), .6, .4, None, 0, 0); PODGLAD['zeton-3s'] = ((.02, .36, .13), 0, .4, (.02, .36, .13), .5, 0); PODGLAD['dywan-czerwony'] = ((.42, .026, .034), 0, .9, None, 0, 0); PODGLAD['lazur-cichy'] = ((.045, .37, .43), 0, .3, (.045, .37, .43), .25, 0); PODGLAD['okno-zgaszone'] = ((.045, .07, .08), 0, .08, None, 0, 0); PODGLAD['zarowka'] = ((1, .8, .5), 0, .4, (1, .7, .36), 2.0, .6)


# ------------------------------------------------------------------------------------------------ pola z własnym UV (konwerter)

POLA = {'pasmo': 0, 'plakat': 1, 'trybuna': 4, 'plyta': 5, 'banda': 6, 'tablica': 7, 'front': 8, 'pierscien': 9, 'zarowki': 10, 'zarowka': 10, 'bebny': 11}      # rodzaj pola roli `ekran` (`dema/budowa-miasta/stadionTn.js`)
SEKTOR = 24
ROLE_ROZRYWKI.update({
    'ekran-banda':  ('ekran', J, 1e9, 'banda'), 'ekran-boisko': ('ekran', J, 1e9, 'tablica'), 'ekran-front': ('ekran', J, 1e9, 'front'), 'ekran-scena': ('ekran', J, 1e9, 'pierscien'),
    'zarowki': ('ekran', J, 1e9, 'zarowki'), 'zarowka': ('ekran', J, 1e9, 'zarowka'), 'bebny': ('ekran', J, 1e9, 'bebny'),       # kasyna: biegnące żarówki (u wzdłuż biegu), bębny automatu z kolorami kart
    'trybuna':      ('ekran', J, 1e9, 'trybuna'), 'tlum-plyty': ('ekran', J, 1e9, 'plyta'), 'witryna': ('witryna', (0.07, 0.08, 0.08), 1e9, None),
})


def pole(np, rodzaj, pos, uvz, lab):
    """UV modułu 0..1 i `_par` pól z własnym UV: trybuny i płyty (miejsca × rzędy), ekrany i neony (metry). Tablice na narożnik.
    `lab` — numer wyspy na trójkąt; każda wyspa to jedno pole."""
    n = len(pos); uv1, par = np.zeros((n, 2)), np.zeros((n, 3)); L3 = np.repeat(lab, 3)
    for L in np.unique(lab):
        s = L3 == L; q, u = pos[s], uvz[s]; t = q.reshape(-1, 3, 3); pole_ = float(np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1).sum()) / 2; mn, mx = u.min(0), u.max(0)
        if rodzaj == 'trybuna': W, H = max(SEKTOR, round(mx[0] / SEKTOR) * SEKTOR), max(1.0, round(mx[1] - mn[1])); uv1[s] = np.stack([u[:, 0] / W, (u[:, 1] - mn[1]) / H], 1)
        elif rodzaj == 'plyta': W, H = mx - mn; uv1[s] = (u - mn) / (mx - mn)
        elif rodzaj == 'zarowka': W, H = 37.2, .62; uv1[s] = u            # jedna bańka: cała w środku swojego pola (60 pól w biegu), numer niesie u
        else:
            uv1[s] = u - (0.0, math.floor(mn[1] + 1e-6)); H = float(q[:, 2].max() - q[:, 2].min())
            if rodzaj in ('neon', 'zarowki') or H < 0.05:                      # wstęga: długość z pola i szerokości mierzonej przy końcu v
                k = t[0]; w = u.reshape(-1, 3, 2)[0]; e = [(np.linalg.norm(k[i] - k[j]), abs(w[i][1] - w[j][1]), abs(w[i][0] - w[j][0])) for i, j in ((0, 1), (1, 2), (2, 0))]; H = max(0.05, min([d for d, dv, du in e if dv > .5 and du < 1e-3] or [max(H, .2)]))
            W = max(pole_ / H, 0.1)
            if rodzaj == 'zarowki':                                            # ile metrów ma całe u i całe v: listwa dookoła budynku dzieli się na ścianach i sama powierzchnia ściany dawała żarówki rozciągnięte cztery razy
                e1, e2, d1, d2 = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0], *(u.reshape(-1, 3, 2)[:, i] - u.reshape(-1, 3, 2)[:, 0] for i in (1, 2)); det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]; ok = np.abs(det) > 1e-9
                if ok.any(): W, H = (max(float(np.median(np.linalg.norm(g / det[ok, None], axis=1))), 0.05) for g in (e1[ok] * d2[ok, 1:2] - e2[ok] * d1[ok, 1:2], e2[ok] * d1[ok, 0:1] - e1[ok] * d2[ok, 0:1]))
        par[s] = (W, 1.0, 0.0) if rodzaj == 'neon' else (W, H, float(POLA[rodzaj]))
    uv1 = np.clip(uv1, 0.0, 1.0); uv1[:, 1] = 1.0 - uv1[:, 1]            # eksport glTF odwraca v; po nim v znów rośnie w górę
    return uv1, par


def ao_wydarzen(np, bake, me, kol, ruch, ruchy, szyby):
    """AO części zależnych od wydarzenia: przebieg na każde wydarzenie z przezroczystymi częściami pozostałych. Reszta budowli bierze
    światło z budowli pustej (bit 1). `bake()` zwraca AO wierzchołków przy bieżących materiałach ścian (0 — zasłania, 1 — przepuszcza).
    Części jadące ze stanem (dach) leżą w wypieku złożone jedna na drugiej, a w grze się rozsuwają, więc ich AO zostaje jasne."""
    nr = np.round(ruch).astype(int); m = np.array([0] + [r.get('maska', 0) for r in ruchy], int)[nr]; jadace = np.array([False] + [r['typ'].startswith('stan-') for r in ruchy])[nr]; pv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', pv); ps = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', ps); mp = m[pv[ps]]
    gotowe = np.zeros(len(m), bool); bit = 1
    while bit <= max(int(m.max()), 1):
        nowe = ((m == 0) | ((m & 1) > 0)) if bit == 1 else ((m & bit) > 0) & ~gotowe
        if nowe.any():
            me.polygons.foreach_set('material_index', np.where((mp > 0) & ((mp & bit) == 0), 1, szyby).astype(np.int32)); a = bake(); kol[nowe, 3] = a[nowe]; gotowe |= nowe
        bit <<= 1
    kol[jadace, 3] = np.maximum(kol[jadace, 3], 0.94)


def ao_plam(np, V, F, kol, plama, posadzka):
    """Plama światła leży tuż nad płytą placu, więc bierze jej światło otoczenia (z trójkąta pod spodem); inaczej widać ją za dnia jako
    jaśniejszy prostokąt. Zmienia tylko plamy, które naprawdę leżą na płycie."""
    rola = np.round(V[:, 13]).astype(int); W = np.flatnonzero(rola == plama)
    if not len(W): return
    T = F[(rola[F[:, 0]] == posadzka)]; P = V[:, :3]; a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; plaskie = (np.ptp(np.stack([a[:, 2], b[:, 2], c[:, 2]]), axis=0) < 1e-3); T, a, b, c = T[plaskie], a[plaskie], b[plaskie], c[plaskie]
    d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    for i in W:
        x, y, z = P[i]; l1 = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (y - a[:, 1]) * (c[:, 0] - a[:, 0])) / d; l2 = ((b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (b[:, 1] - a[:, 1]) * (x - a[:, 0])) / d
        k = np.flatnonzero((l1 > -1e-3) & (l2 > -1e-3) & (l1 + l2 < 1.001) & (z - a[:, 2] > 0.002) & (z - a[:, 2] < 0.06))
        if len(k): k = k[0]; kol[i, 3] = kol[T[k, 0], 3] * (1 - l1[k] - l2[k]) + kol[T[k, 1], 3] * l1[k] + kol[T[k, 2], 3] * l2[k]


def popraw_plamy(np, me, V, kol, R):
    """Po wypieku AO: `ao_plam` na siatce wynikowej i zapis barwy wierzchołków."""
    F = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', F); przed = kol[:, 3].copy(); ao_plam(np, V, F.reshape(-1, 3), kol, R['plama'], R['nawierzchnia'])
    if not np.array_equal(przed, kol[:, 3]): me.color_attributes['kolor'].data.foreach_set('color', kol.ravel())
