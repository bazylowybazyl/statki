# MIASTO ROZRYWKI „PALMA NOVA” (tor 21, miasto B przy Koronie zespołu 13). Jedna woda schodzi z dachu miasta na samo dno: Welon → wzgórza → osiem
# basenów palmy → laguna → Kurtyna → Zapadlisko. Im niżej, tym ciemniej i taniej. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki.md.
#   uklad.py       kształty i miejsca (jedno źródło, czysty numpy)     mapy.py       ich rastry w pamięci na dysku
#   podglad.py     kadry gry i mapa bez Blendera, 15 s                 plan.py       plan z góry, przekroje, tabele do kontraktu
#   wzory_styl.py  odlewy budynków ze wspólnego stylu (raz, 1 min)     wzory.py      wstawianie odlewów i drzew-obrazków
#   teren.py  palma.py  zapadlisko.py  budowle.py  zycie.py            bryła;        zdjecia.py    kilka kadrów z jednej sceny
#   kolejka.py  park.py  swiatla.py     wielka kolejka, park rozrywki, podłogi świetlne i hologramy (czysty numpy); tor_kolejki.py — fizyka toru
#   bryly_kolejki.py  bryly_parku.py  bryly_swiatel.py  bryly_toru.py  pasazerowie.py  atrakcje.py    ich bryły i ruch w scenie
#   miasto_numpy.py  rysunek.py          miasto bez Blendera: punkty do kontroli kolizji i szybkie kadry;  kontrola_ukladu.py  skrajnie i prześwity
# Pojedynczy kadr da się też policzyć wspólnym render.py: koncepcja=miasto-rozrywki widok=mr_po_rampie.
import os
import sys
import time
from pathlib import Path

if str(Path(__file__).parent) not in sys.path: sys.path.insert(0, str(Path(__file__).parent))
MIEJSCA = ('centrum',)


def _gra(x, skret=0.0, **k):
    """Kadr gry za okrętem; `skret` — obrót kamery przez gracza [°], dodatni ku planecie."""
    import math
    import numpy as np
    import trasa
    q = trasa.kamera_gry('centrum', x, ciasno=0.0, kadr=trasa.KADR_KANALU, **k)
    if skret: a = -math.radians(skret); R = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1.0]]); q['przod'] = R @ q['przod']; q['oko'] = q['cel'] - q['przod'] * np.linalg.norm(q['cel'] - q['oko'])
    return dict(miejsce='centrum', **q)


def _z(oko, cel, fov):
    import przyroda
    return dict(przyroda.kadr(oko, cel, fov), okret=None)


def _promenada():
    """Oko 27 m nad bulwarem plaży kanałowej, spojrzenie wzdłuż brzegu ku palmie."""
    import numpy as np
    import uklad as U
    x = 15760.0; g = np.arange(70, 700, 2.0); d = U.lad(np.full(len(g), x), g) - U.piasek(np.full(len(g), x), g) - 13; q = float(g[np.argmax(d < 0)]); return _z((x, q - 24, float(U.wysokosc(np.array([x]), np.array([q]))[0]) + 25), (x + 2600, q + 1780, 215), 56)


def _s(znak, d=0.0):
    import kolejka
    return kolejka.s_zn(znak) + d


KADRY = {
    'po_rampie': lambda: _gra(1500.0),
    '6_km_dalej': lambda: _gra(7500.0),
    'laguna': lambda: _z((7600, 4300, 1250), (15800, 4950, 230), 50),
    'z_gory': lambda: _z((6700, -5300, 11200), (11900, 3000, 0), 50),
    'promenada': lambda: _promenada(),
    'zapadlisko': lambda: _z((7500, -2150, -250), (10700, 1300, -820), 56),
    'wybrzeze': lambda: _gra(20500.0),
    'pocztowka': lambda: _z((3300, 1750, 800), (12800, 3300, 120), 50),
    **{f'przelot_{x:02d}': (lambda x=x: _gra(x * 1000.0)) for x in (0, 3, 6, 9, 12, 16, 21, 27)},
    # Kolejka, park, światła
    'przy_parku': lambda: _gra(14600.0),
    'hologram': lambda: _gra(13300.0, 22.0),
    'hologram_kolo': lambda: _gra(8000.0, 17.0),
    'park': lambda: _z((15560, 330, 600), (17850, 1470, 470), 60),
    'lej': lambda: _z((17030, 560, 330), (17760, 1560, 420), 74),
    'sklad': lambda: _obok(_s('pien', 60), kat=190, odl=108, wyzej=20, cel=82, opad=6, fov=61),
    'sklad_woda': lambda: _obok(_s('plusk', 330), kat=215, odl=170, wyzej=26, cel=60),
    'sklad_petla': lambda: _obok(_s('lej', 330), kat=200, odl=230, wyzej=-10, cel=20, opad=-10),
    'fotel': lambda: _fotel(_s('grzbiet', 420), 2.0),
    'fotel_spadek': lambda: _fotel(_s('szczyt', 420), 2.0),
    'fotel_wachlarz': lambda: _fotel(_s('wachlarz', -420), 4.0),
    'fotel_petla': lambda: _fotel(_s('lej', 40), 12.0),
    'wir': lambda: _z((12800, 1800, 700), (14010, 480, 440), 52),
    'wir_blisko': lambda: _z((14560, 1640, 600), (13905, 520, 165), 42),
    'wachlarz': lambda: _z((23000, 1650, 900), (25050, 980, 930), 66),
    'podkowa': lambda: _gra(27000.0),
    'korona': lambda: _z((19350, 5000, 1000), (16700, 5750, 260), 52),
    'czubki': lambda: _z((17700, 2650, 330), (16950, 4300, 90), 54),
    'dworzec': lambda: _z((2650, 2150, 210), (3700, 1600, 160), 58),
    'marina': lambda: _z((20350, 1900, 420), (22600, 900, 300), 58),
    'wszystko_noc': lambda: _z((4200, 2900, 1500), (14500, 1200, 120), 58),
    'plan_z_gory': lambda: _z((17600, 2300, 26500), (17600, 4100, 0), 50),
}
# Chwila ruchu dla kadru: (skąd jest skład nr 0 — znacznik i przesunięcie, chwila parku, chwila świateł). Bez wpisu: DOMYSLNA.
DOMYSLNA = (('grzbiet', -150), 12.0, 3.0)
CHWILE = {'sklad': (('pien', 60), 12.0, 3.0), 'sklad_woda': (('plusk', 330), 12.0, 3.0), 'sklad_petla': (('lej', 330), 12.0, 3.0), 'fotel_spadek': (('szczyt', 420), 12.0, 3.0), 'fotel_wachlarz': (('wachlarz', -420), 12.0, 3.0), 'fotel': (('grzbiet', 420), 12.0, 3.0), 'fotel_petla': (('lej', 40), 12.0, 3.0), 'lej': (('lej', 260), 12.0, 3.0), 'park': (('petla', 60), 12.0, 7.4), 'hologram': (('petla', 60), 12.0, 4.4), 'przy_parku': (('petla', 60), 12.0, 7.4), 'wachlarz': (('wachlarz', 120), 12.0, 3.0), 'podkowa': (('podkowa', -500), 12.0, 3.0), 'wybrzeze': (('tecza', 100), 12.0, 7.4), '6_km_dalej': (('kolo', -300), 12.0, 3.0), 'zapadlisko': (('kolo', -420), 12.0, 3.0)}


def _obok(s, **k):
    import atrakcje
    return atrakcje.przy_skladzie(s, **k)


def _fotel(s, pochyl):
    import atrakcje
    return atrakcje.fotel(s, pochyl)


def ustaw_ruch(nazwa, log=print):
    """Składy, atrakcje, podłogi i hologramy w chwili dobranej do kadru."""
    import atrakcje as A, uklad as U, math
    (zn, d), tp, ts = CHWILE.get(nazwa, DOMYSLNA); klucz = (zn, d, tp, ts, nazwa.startswith('fotel'))
    if getattr(ustaw_ruch, 'klucz', None) == klucz: return
    A.ruch(A.czas_dla(_s(zn, d)), tp, ts, fotel=nazwa.startswith('fotel')); ustaw_ruch.klucz = klucz; log(f'ruch do kadru {nazwa}')


def kadr_mr_po_rampie(): return KADRY['po_rampie']()                          # `przyroda` szuka w pliku słów „def kadr_”; resztę dodaje pętla niżej
for _n, _f in KADRY.items(): globals()['kadr_mr_' + _n] = _f                  # te same kadry dla wspólnego render.py


def zbuduj(miejsce, baza, oko=None):
    if miejsce != 'centrum': return
    import przyroda as P, teren, palma, zapadlisko, budowle, wzory, zycie, atrakcje
    t0 = time.time(); log = lambda s: print(f'  PN {time.time() - t0:5.1f} s  {s}', flush=True); bez = os.environ.get('MR_BEZ', '').split(',')
    baza.wytnij_rampe(); teren.wytnij(); atrakcje.wytnij(); P.usun_zabudowe(teren.Zasieg().maska); log('zasięg'); teren.postaw(float(os.environ.get('MR_KROK', 14))); log('grunt')
    for n, f in (('mury', palma.mury), ('pień', palma.pien), ('ściany', zapadlisko.sciany), ('szyba', zapadlisko.szyba), ('kurtyna', zapadlisko.kurtyna), ('półki', zapadlisko.polki), ('port', zapadlisko.port), ('mur', zapadlisko.mur_ujscia), ('koło', budowle.kolo), ('most', budowle.most), ('przystań', budowle.przystan),
                 ('jedyne', zycie.jedyne), ('na palmie', zycie.na_palmie), ('wybrzeża', zycie.wybrzeza), ('plaże', zycie.plaze), ('marina', zycie.marina), ('ruch', zycie.ruch), ('wodospady', zycie.wodospady), ('ściana', zycie.sciana), ('zieleń', zycie.zielen), ('kolejka', atrakcje.kolejka_stala), ('park', atrakcje.park_stale)):
        if n not in bez: f(); log(n)
    if oko is None and getattr(baza.S, 'kadr', None): oko = baza.S.kadr[0].get('oko')
    if 'ruch' not in bez: ustaw_ruch('po_rampie', log)
    if oko is not None: wzory.obrazki(oko); log('drzewa kadru')
