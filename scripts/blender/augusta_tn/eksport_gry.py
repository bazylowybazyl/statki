"""Superkapitał Terra Novy („Augusta”) do gry. Droga i etapy jak u Aquili (`supercapital_tn/eksport_gry.py`), tu są tylko nastawy.

    python scripts/blender/augusta_tn/eksport_gry.py [etap…]

Model w pliku gry ma skalę 1:3. Warsztat fizyki liczy wtedy okręt wielkości Aquili, z podobną liczbą płyt i węzłów, a do pełnych
5,3 km powiększa go gra (`uklad.s` w `src/okrety-szkielet/modele.js`). Doki są puste: eskorta to w grze osobne okręty.
"""
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent
sys.path.insert(0, str(TU.parent / 'supercapital_tn'))
import eksport_gry as E

MODEL = 'augusta-tn'
E.MODEL, E.SKALA, E.SKRYPT = MODEL, 1 / 3, str(Path(__file__).resolve())
E.KATALOGI = [TU, TU.parent / 'supercapital_tn']
E.ROBOCZY = E.REPO / '.tmp/blender/augusta-gra'
E.NARZEDZIA, E.EKS, E.FIZ = E.ROBOCZY / 'fizyka-wspolne', E.ROBOCZY / MODEL / 'eksport', E.ROBOCZY / MODEL / 'fizyka'
E.WYNIK, E.SKLAD = E.REPO / 'assets/statki-szkielet' / MODEL, E.ROBOCZY / 'sklad' / MODEL

# Siatka: ta sama dokładność na ekranie co u Aquili, więc strzałka łuku i najmniejszy detal są trzy razy większe [j. generatora].
TOL, DROBNE = (0.0, .7, 3.3, 13.0), (0.0, 0.0, 18.0, 78.0)
GLADKO, RZAD = .25, 22.0                                # gniazda kul i owiewki (`kula.py`)
# Stanowiska: promień wieńca kuli to 1,34 promienia kuli z `au_bron.py`, w skali pliku.
E.RODZAJE = [('Wielka kula', 'tnwielka', 1.34 * 62 / 3), ('Duża kula', 'tnglowna', 1.34 * 36 / 3), ('Mała kula', 'tnbateria', 1.34 * 17 / 3),
             ('Działko', 'tndzialko', 6.4 / 3)]
E.WYRZUTNIE = [('Wyrzutnia torped', 'tntorpeda', .01), ('Wyrzutnia rakiet', 'tnvls', .5)]
PIORO = r'((?:Ostrze|Pokrywa|Pióro ogona|Ogon)(?: [^\d]+?)? \d+)'
MALE = PIORO.replace('(?:Ostrze|Pokrywa|Pióro ogona|Ogon)', '(?i:ostrze|pokrywa|pióro ogona|ogon)')
E.SCAL = [('(?:Krawędź|Czub|Zabudowa) ' + MALE, r'\1'), ('Obrzeże ' + MALE, r'\1 rdzeń'), (PIORO + ' (?:odwrót )?podkład', r'\1 rdzeń'),
          # numery kul: kolejność list DUZE i MALE w `au_bron.py`
          ('Listwa barku|Owiewka małej kuli [1-5]', 'Bark skorupa niższa'), ('Listwa biodra|Owiewka małej kuli (?:[6-9]|10)', 'Biodro skorupa niższa'),
          ('Owiewka małej kuli 1[1-5]', 'Pokład niższa skorupa'), ('Owiewka dużej kuli [1-3]', 'Bark skorupa wyższa'),
          ('Owiewka dużej kuli [4-7]', 'Biodro skorupa wyższa'), ('Listwa burty', 'Burta lancy'), ('Obręcz dziobu', 'Czub dziobu'),
          ('Płetwa krawędź', 'Płetwa'), (r'(.+?)(?: dach)? podkład', r'\1 podkład')]
E.SZYJA = (0, 0, 0, 0)
_nazwa = E.nazwa_gry


def nazwa_gry(dzial, n):
    """Okna i rzędy świateł to same szybki, więc jadą z najbliższą płytą."""
    return 'emisja__' + E.slug(n) if re.match(r'Światła|.* okna( [LP])?$', n) else _nazwa(dzial, n)


def generator(poziom):
    sys.path[:0] = [str(TU), str(TU.parent / 'supercapital_tn')]
    import kula
    import materialy
    import warsztat as W
    W.POZIOM, W.TOL, W.DROBNE = poziom, TOL, DROBNE
    kula.GLADKO, kula.RZAD = GLADKO, RZAD
    materialy.zbuduj(W.PALETA, prosto=True)
    import au_okret
    au_okret.zbuduj()
    return W


E.nazwa_gry, E.generator = nazwa_gry, generator

if __name__ == '__main__':
    if 'bpy' in sys.modules:
        E.scena_lod() if sys.argv[-1] == 'lod' else E.scena_plyt()
    else:
        E.main(sys.argv[1:] or ['plyty', 'konstrukcja', 'pelny', 'rzadki', 'dopisz', 'lod', 'gra'])
