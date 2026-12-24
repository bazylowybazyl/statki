# MIASTO ROZRYWKI „DRUGIE DNO” (tor 21, miasto B przy Koronie zespołu 13). Jeden pomysł: morze z palmą ma drugie dno. Przy kanale taras
# jest rozcięty do samego dna (Zapadlisko), a w rozcięciu kręci się Koło Fortuny o średnicy 4 km: górą sunie nad plażami, dołem przez port
# przemytników. Opis, wymiary i misje: .tmp/miasto-rozrywki/polswiatek/PROJEKT.md; plan i przekrój: plan.py; kształty: uklad.py.
#   teren.py    grunt, morze, stopnie Zapadliska      budowle.py  Koło, most, hotele, kasyna, wille
#   spod.py     osady, port, Klatka, gardło            zycie.py    rozstawienie, marina, ruch, zieleń, Welon
import sys
import time
from pathlib import Path

if str(Path(__file__).parent) not in sys.path: sys.path.insert(0, str(Path(__file__).parent))
MIEJSCA = ('centrum',)
X_GRY = (1500.0, 7500.0, 15200.0)                    # tuż po wyjeździe z rampy, 6 km dalej, przy plaży i marinie


def _gra(x):
    import trasa
    return dict(miejsce='centrum', **trasa.kamera_gry('centrum', x, ciasno=0.0, kadr=trasa.KADR_KANALU))


def kadr_wyjazd_z_rampy(): return _gra(X_GRY[0])
def kadr_szesc_km_dalej(): return _gra(X_GRY[1])
def kadr_plaza_i_marina(): return _gra(X_GRY[2])


def kadr_laguna_z_gory():
    import przyroda
    return dict(przyroda.kadr((8300, -4300, 9800), (12350, 3650, 0), 50), okret=None)


def kadr_promenada():
    """Lot promem wzdłuż osi miasta: Przystań Zero, Most Złudzeń, przez Koło na palmę, pod spodem Zapadlisko."""
    import przyroda, uklad as U
    a, b = U.osiowo(-3350, -330, U.KOLO['s']), U.osiowo(1500, 60, U.KOLO['s']); return dict(przyroda.kadr((float(a[0]), float(a[1]), 900), (float(b[0]), float(b[1]), 30), 62), okret=None)


def kadr_korona_zapory():
    """Dodatkowy: korona zapory z kasynami, po jednej stronie morze, po drugiej przepaść."""
    import przyroda
    return dict(przyroda.kadr((13900, 2050, 760), (10300, 2350, -260), 58), okret=None)


def kadr_dno_portu():
    """Dodatkowy: z portu przemytników w górę, ku słońcu i Kołu."""
    import przyroda
    return dict(przyroda.kadr((8900, -500, -1870), (10500, 1900, -900), 60), okret=None)


def zbuduj(miejsce, baza):
    if miejsce != 'centrum': return
    import os
    import przyroda as P, teren, budowle, spod, zycie
    t0 = time.time(); log = lambda s: print(f'  MR {time.time() - t0:5.1f} s  {s}', flush=True); bez = os.environ.get('MR_BEZ', '').split(',')
    baza.wytnij_rampe(); teren.wytnij_zapadlisko(); zas = teren.Zasieg(); P.usun_zabudowe(zas.maska); log('zasięg')
    teren.postaw(zas, float(os.environ.get('MR_KROK', 14))); log('grunt')
    for nazwa, f in (('koło', budowle.kolo), ('most', budowle.most), ('przystań', budowle.przystan), ('osady', spod.osady), ('liny', spod.liny), ('port', spod.port), ('windy', spod.windy), ('mur', spod.nabrzeze), ('przelewy', spod.przelewy),
                     ('palma', zycie.palma), ('brzegi', zycie.brzegi), ('mila', zycie.mila), ('ściana', zycie.sciana), ('welon', zycie.welon), ('ruch', zycie.ruch), ('zieleń', zycie.zielen)):
        if nazwa not in bez: f(); log(nazwa)
