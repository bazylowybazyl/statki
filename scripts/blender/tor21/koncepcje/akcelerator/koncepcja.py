# KONCEPCJA „AKCELERATOR”: tor jako akcelerator cząstek powiększony do rozmiarów kontynentu. Jarzma magnesów w kształcie C, zamknięte od kosmosu
# i otwarte na planetę, uzwojenia nadprzewodzące, kriostat, szyny prądowe i rozdzielnie; fala pola biegnie z okrętem przez kolejne jarzma.
# Pliki: bryly.py (narzędzia), tor.py (przęsła), platformy.py, tunel.py.
import sys
from pathlib import Path
_KAT = str(Path(__file__).resolve().parent)
if _KAT not in sys.path: sys.path.insert(0, _KAT)
for _q in ('powloka', 'bryly', 'tor', 'platformy', 'tunel'): sys.modules.pop(_q, None)      # kontrola buduje cztery miejsca w jednym procesie, a barwy należą do sceny
import statki
import tor
import platformy
import tunel

ODCINKI = {'koniec_a': (60000, 122000), 'odkryty': (-70000, 160000), 'czolo_b': (-160000, 0), 'centrum': None}


def nr_przesla(x, baza): return round((baza.trasa.MIEJSCA[baza.S.miejsce] * 1000 + x) / baza.KROK - .5)


def parzyste(x, baza):
    """Czy w przęśle o środku x stoi jarzmo: co drugie przęsło ringu (3784 m), tak żeby litery C stały osobno na tle nieba."""
    return nr_przesla(x, baza) % 2 == 1


def poziom(dx, polowa, progi):
    """Poziom pola 0…3 w odległości dx od środka platformy albo None. Przed platformą fala sięga dalej niż za nią."""
    d = max(0.0, abs(dx) - polowa) * (1.0 if dx > 0 else 1.35)
    return next((i for i, p in enumerate(progi) if d <= p), None)


def fala(miejsce, baza, srodki, glowny=True):
    """Cewki zapalone wokół Atlasa i wokół każdej platformy bocznej; jarzma przy Atlasie świecą całe."""
    okrety = [] if statki.okret(miejsce) is None else [statki.okret(miejsce)]
    if statki._bez_statkow(): okrety = list(statki.OKRETY[miejsce])
    if glowny:
        cew, jar = [[] for _ in range(4)], [[] for _ in range(4)]
        for s in srodki:
            for i in range(12):
                x = s - 946 + (i + .5) * tor.PODZIALKA; p = [q for q in (poziom(x - o, 850, (900, 2300, 4600, 8200)) for o in okrety) if q is not None]
                if p: cew[min(p)].append((x, 0, 0))
            p = [q for q in (poziom(s - o, 900, (1200, 4900, 8700, 14000)) for o in okrety) if q is not None]
            if p and parzyste(s, baza): jar[min(p)].append((s, 0, 0))
        for czesci, gdzie in ((tor.pole_czesc(tor.stojan_pole, 'fala stojana', 'tunel' if miejsce == 'centrum' else 'przeslo'), cew), (tor.pole_czesc(tor.jarzmo_pole, 'fala jarzma', 'przeslo') if miejsce != 'centrum' else [], jar)):
            for o, g in zip(czesci, gdzie):
                if g: baza.postaw(o, g)
    bok = [[] for _ in range(4)]; ruch = statki.rozklad(miejsce)
    for s in srodki:
        for y, pas in ((-1550, 'wewnetrzny'), (1550, 'zewnetrzny')):
            for i in range(16):
                x = s - 946 + (i + .5) * tor.PODZ_BOK
                p = [q for q in (poziom((x - xs) * k, 260, (260, 620, 1200, 2200)) for _, xs, ps, k in ruch if ps == pas and abs(x - xs) < 3000) if q is not None]
                if p: bok[min(p)].append((x, y, 0))
    for o, g in zip(tor.pole_czesc(tor.pas_boczny_pole, 'fala pasa bocznego', 'tunel' if miejsce == 'centrum' else 'przeslo'), bok):
        if g: baza.postaw(o, g, z_pasa=baza.Z_TUNELU)


def studnia(x, baza):
    """Dwa kolejne segmenty co sześć mają studnię z widokiem na poziomy miasta."""
    return nr_przesla(x, baza) % 6 in (4, 5)


def pod_miastem(baza):
    srodki = baza.przesla_od_do(-75700, baza.X_RAMPY)
    for st in (False, True): baza.postaw(tunel.segment(st), [(x, 0, 0) for x in srodki if studnia(x, baza) == st])
    fala('centrum', baza, srodki)
    okrety = [statki.okret('centrum')] if statki.okret('centrum') is not None else list(statki.OKRETY['centrum']) if statki._bez_statkow() else []
    for st in (False, True):
        g = [[] for _ in range(4)]
        for s in srodki:
            for x in tunel.XP:
                p = [q for q in (poziom(s + x - o, 900, (250, 1250, 2700, 5200)) for o in okrety) if q is not None]
                if p and studnia(s, baza) == st: g[min(p)].append((s + x, 0, 0))
        for o, q in zip(tor.pole_czesc(lambda i: tunel.pierscien_pole(i, st), 'fala pierścienia' + (' w studni' if st else ''), 'tunel'), g):
            if q: baza.postaw(o, q)
    for x in range(-13000, 1000, 2000):                                              # hala za końcem tunelu: tam w następnym kroku stanie rampa
        for y in (-2400, 2400): baza.swiatlo(x, y, -2950, 40.0, (1700, 300), (1.0, .93, .82), na_osi=False)
        for y in (-900, 900): baza.swiatlo(x, y, -4150, 30.0, (1700, 300), (.80, .90, 1.0), (0, 0, 1), na_osi=False)
    for s in srodki:                                                                # prawdziwe lampy pod ciągłymi oprawami; daleko od okrętu wystarcza sama emisja
        if okrety and min(abs(s - o) for o in okrety) > 16000: continue
        for y in (-470, 470): baza.swiatlo(s, y, 744, 1.7, (1800, 90), (1.0, .97, .92))
        for y in (-1550, 1550): baza.swiatlo(s, y, 690, 1.3, (1800, 80), (1.0, .84, .62))
        if studnia(s, baza): baza.swiatlo(s, -1900, 770, 1.6, (1700, 700), (1.0, .95, .86))


def zbuduj(miejsce, baza):
    if ODCINKI[miejsce]:
        srodki = baza.przesla_od_do(*ODCINKI[miejsce])
        rodzaj = lambda x: 'jarzmo' if parzyste(x, baza) else 'wezel' if nr_przesla(x, baza) % 6 == 2 else 'zasilanie'
        for co, o in (('jarzmo', tor.przeslo(True)), ('zasilanie', tor.przeslo(False)), ('wezel', tor.wyroznione())): baza.postaw(o, [(x, 0, 0) for x in srodki if rodzaj(x) == co])
        fala(miejsce, baza, srodki)
    if miejsce == 'centrum':
        baza.wytnij_rampe(); pod_miastem(baza)
        dalej = baza.przesla_od_do(baza.X_RAMPY, 45000)
        for strona in (-1, 1): baza.postaw(tunel.boczny(strona), [(x, 0, 0) for x in dalej], z_pasa=baza.Z_TUNELU)
        for x in dalej:
            if x < 8000:
                for y in (-1550, 1550): baza.swiatlo(x, y, baza.Z_TUNELU + 690, 1.3, (1800, 80), (1.0, .84, .62), na_osi=False)
    statki.ruch(miejsce, platformy.platforma_mala, platformy.UCHWYT_Z)
    statki.platforma_okretu(miejsce, platformy.platforma_duza())
