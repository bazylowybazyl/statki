# KRAJOBRAZ „DOLINA” (tor 21): jedna ciągła dolina pod ścianą miasta. Moduł jednego okresu planu (36,86 km) styka się sam ze sobą:
# dwa pasma gór ze śniegiem, przełęcze między nimi, łańcuch siedmiu jezior na dwóch rzekach, sześć klinów zieleni od doliny do kanału
# (jeden z odnogą jeziora) i pas miasta, który rośnie schodami od wody ku kanałowi. Rzeźba: modul.py, miasto i nabrzeża: miasto.py,
# ulice cofnięte do skrzyżowań, ronda i szpalery: ulice.py.
import os
import sys
from pathlib import Path

if str(Path(__file__).parent) not in sys.path: sys.path.insert(0, str(Path(__file__).parent))
X_GRY = (3000.0, 3000.0 + 12287.0, 3000.0 + 24574.0)                    # trzy chwile lotu co jedną trzecią okresu


# ── Kadry ──
def _gra(x):
    import trasa
    return dict(miejsce='centrum', **trasa.kamera_gry('centrum', x, ciasno=0.0, kadr=trasa.KADR_KANALU))


def kadr_gra_1(): return _gra(X_GRY[0])
def kadr_gra_2(): return _gra(X_GRY[1])
def kadr_gra_3(): return _gra(X_GRY[2])


def kadr_okres():
    """Cały moduł z góry i z ukosa."""
    import przyroda
    return przyroda.kadr((26300, -12300, 22500), (28500, 6500, 0), 50)


def kadr_okres_odmiany(): return kadr_okres()                           # to samo ujęcie, w sąsiednich okresach stoi odmiana B


def kadr_brzeg():
    """Aleja na granicy miasta i doliny, 380 m nad ziemią: zabudowa schodzi ku jezioru."""
    import przyroda
    return przyroda.kadr((16650, 4080, 440), (20300, 3960, 20), 50)


def kadr_wnetrze():
    """Z lasu pod górami przez odnogę jeziora ku kanałowi."""
    import przyroda
    return przyroda.kadr((32800, 6950, 235), (32100, 1500, 20), 50)


def kadr_rondo():
    """Dodatkowy: aleja graniczna kończy się rondem przy klinie zieleni, dalej w miejscu jezdni biegnie deptak."""
    import przyroda
    return przyroda.kadr((21050, 4330, 210), (21470, 3560, 0), 50)


def kadr_wodospad_doliny():
    """Dodatkowy: amfiteatr z wodospadem nad drugim jeziorem."""
    import przyroda
    return przyroda.kadr((20900, 5750, 150), (22500, 8300, 560), 50)


def _zakres(baza):
    """Odcinek krajobrazu dla kadru: od 6 km za okiem do końca danych miasta; kadr ogólny i kontrola dostają cały okres z zapasem."""
    k = baza.S.kadr
    if k is None or k[1].startswith('okres'): return -10240.0, 61440.0
    import przyroda
    x = float(przyroda.ze_sceny(k[0]['oko'])[0]); a = round((x - 6000) / 512) * 512.0; return a, min(68096.0, a + 122 * 512.0)


def krajobraz(baza):
    import modul
    obie = os.environ.get('DOLINA_ODMIANY') == '1' or (baza.S.kadr and baza.S.kadr[1] == 'okres_odmiany')      # domyślnie jeden moduł styka się sam ze sobą
    k = modul.Dolina(*_zakres(baza), [modul.rzezba(), modul.rzezba_b()] if obie else [modul.rzezba()], (0, 1) if obie else (0,))
    k.policz(); k.nabrzeza = []
    for j in k.o['jeziora']:
        x = j['x']
        if j.get('odnoga'): k.nabrzeza.append(((x - 1300, x + 1300, 500, 4000), lambda x_, g: g < 3750, j['poziom']))          # odnoga w klinie: oba brzegi
        elif j.get('bulwar'): k.nabrzeza.append(((x - j['a'] * .85, x + j['a'] * .85, j['g'] - 1100, j['g'] + 100), lambda x_, g, j=j: (g < j['g'] + .12 * j['b']) & (abs(x_ - j['x']) < .80 * j['a']), j['poziom']))
    return k


def zbuduj(miejsce, baza):
    if miejsce != 'centrum': return
    import przyroda as P, modul, miasto, ulice
    ulice.zapamietaj(); baza.wytnij_rampe(); k = krajobraz(baza); M = P._swieze(); k.siec = ulice.Siec(k)
    surowe = baza._zbierz(baza.S.plik, baza.S.opis['partie']); przed = miasto.mieszkania(surowe); miasto.wypelnij_puste(k, surowe)
    M.po.append(lambda w: (k.siec.po_wiezach(), miasto.przytnij_wieze(k, w), miasto.zasypane(k, w)))
    M.po.append(lambda w: miasto.zapisz_bilans(k, przed, w, surowe))
    sadz = P._sadz_las if not hasattr(P, '_sadz_las0') else P._sadz_las0; P._sadz_las0 = sadz
    P._sadz_las = lambda k_, oko, zb, los, **q: (sadz(k_, oko, zb, los, **q), k.siec.szpalery(oko, zb, los), k.siec.deptaki(oko, zb, baza._kolekcja('Przyroda'), los), k.siec.zbuduj_ronda(zb, baza._kolekcja('Przyroda'), los))
    P._wstaw_bulwary = miasto.nabrzeza
    kam = P._kamera(); k.oko = P._Oko(kam) if kam else None; M.po.append(lambda w: miasto.podworka(k, w))
    woda = P.material_wody if not hasattr(P, '_woda0') else P._woda0; P._woda0 = woda; P.material_wody = lambda: miasto.woda_lodowcowa(woda())
    P.usun_zabudowe(lambda s, t: k.siec.odl_ronda(s, t) < 7)             # domy, na które wchodzi rondo
    k.postaw(baza, ogrody=.5); ulice.podlacz(k.siec); miasto.zagesc(k)
