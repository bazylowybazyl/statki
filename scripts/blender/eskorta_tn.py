"""Rodzina Aquili. python scripts/blender/eskorta_tn.py pancernik-tn [etap…]

Pozostałe modele: niszczyciel-tn i fregata-tn. Etapy jak w supercapital_tn/eksport_gry.py.
Każdy okręt ma własną kopię warsztatu. Dawne katalogi bez przyrostka -aquila należą do Złomiarzy.
"""
import importlib
import os
import sys
from pathlib import Path

sys.dont_write_bytecode = True
TU = Path(__file__).resolve().parent
sys.path.insert(0, str(TU / 'supercapital_tn'))
import eksport_gry as E

BLENDER = 'bpy' in sys.modules
MODEL = os.environ['HULLFALL_ESKORTA'] if BLENDER else sys.argv[1]
os.environ['HULLFALL_ESKORTA'] = MODEL

# Promienie wieńców kul = 1,34 × promień kuli. Działka i komory są kopiami osprzętu Aquili.
if MODEL == 'pancernik-tn':
    MODUL, E.CEL, E.KROK, OCZKO, PLYTA = 'pn', 40., 16., 36., (60., 48., 6.)
    E.RODZAJE = [('Wieża główna', 'tnglowna', 1.34 * 16.5), ('Bateria', 'tnbateria', 1.34 * 8.5), ('Działko', 'tndzialko', 6.4 * .86)]
    E.RUFOWE = ('Wieża główna C',)
    E.WYRZUTNIE = [('Wyrzutnia rakiet', 'tnvls', .82)]
elif MODEL == 'niszczyciel-tn':
    MODUL, E.CEL, E.KROK, OCZKO, PLYTA = 'ns', 22., 8., 16., (36., 28., 5.)
    E.PRZEKROJE = dict(glowna=2.38, drugorzedna=1.54, trzeciorzedna=.98)
    E.RODZAJE = [('Bateria', 'tnbateria', 1.34 * 5.2), ('Działko 1', 'tndzialko', 6.4 * .60), ('Działko', 'tndzialko', 6.4 * .64)]
    E.WYRZUTNIE = [('Wyrzutnia rakiet', 'tnvls', .365)]
elif MODEL == 'fregata-tn':
    MODUL, E.CEL, E.KROK, OCZKO, PLYTA = 'fg', 14., 6., 14., (24., 18., 4.)
    E.PRZEKROJE = dict(glowna=1.7, drugorzedna=1.1, trzeciorzedna=.7)
    E.RODZAJE = [('Wieża', 'tnbateria', 16.08 * .37), ('Działko', 'tndzialko', 6.4 * .33)]
    E.RUFOWE = ('Wieża X',)
    E.WYRZUTNIE = [('Wyrzutnia rakiet', 'tnvls', .32), ('Wyrzutnia torped', 'tntorpeda', 2.15 / 1.5)]
else:
    raise ValueError(MODEL)

E.MODEL, E.SKRYPT = MODEL + '-aquila', str(Path(__file__).resolve())
E.KATALOGI = [TU / MODEL.replace('-', '_'), TU / 'supercapital_tn']
E.ROBOCZY = E.REPO / '.tmp/blender' / (MODEL + '-gra')
E.NARZEDZIA, E.EKS, E.FIZ = E.ROBOCZY / 'fizyka-wspolne', E.ROBOCZY / E.MODEL / 'eksport', E.ROBOCZY / E.MODEL / 'fizyka'
E.WYNIK, E.SKLAD = E.REPO / 'assets/statki-szkielet' / E.MODEL, E.ROBOCZY / 'sklad' / E.MODEL
E.SZYJA = (0, 0, 0, 0)
E.SCAL = []
_nazwa, _przygotuj = E.nazwa_gry, E.przygotuj


def nazwa_gry(dzial, n):
    if MODUL == 'fg' and n.startswith('Napis'):  # same litery na pancerzu, bez osobnej tablicy
        return 'emisja__' + E.slug(n)
    return _nazwa('Kadłub' if dzial == 'Pokład' else dzial, n)


def generator(poziom):
    sys.path[:0] = list(map(str, E.KATALOGI))
    import materialy
    import warsztat as W
    W.POZIOM = poziom
    materialy.zbuduj(W.PALETA, prosto=True)
    if MODUL == 'fg':
        import fg_skala
        fg_skala.ustaw()
        fg_skala.farby(W.PALETA)
    importlib.import_module(MODUL + '_okret').zbuduj()
    return W


def przygotuj():
    _przygotuj()
    # Każda dysza ma własny obiekt, a napisy są już w siatce. Oczko dotyczy tylko rozstawu wręg.
    with (E.NARZEDZIA / 'modele.py').open('a', encoding='utf8') as f:
        f.write(f'L_PLYTA, L_KAWAL, MALA = {PLYTA!r}\n')
    E.zmien('rzadki.py', "OCZKO = CFG.get('oczko', 42.0)", f"OCZKO = CFG['oczko'] = {OCZKO}")


E.nazwa_gry, E.generator, E.przygotuj = nazwa_gry, generator, przygotuj
if __name__ == '__main__':
    if BLENDER:
        E.scena_lod() if sys.argv[-1] == 'lod' else E.scena_plyt()
    else:
        E.main(sys.argv[2:] or ['plyty', 'konstrukcja', 'pelny', 'rzadki', 'dopisz', 'lod', 'gra'], klucz=MODEL)
