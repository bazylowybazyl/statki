# CZOŁO „KLIF” · podgląd wnętrza: kilka pierwszych segmentów szybkiego tunelu za portalem. Miejsce „czolo_b” kończy tor na krawędzi
# miasta (ZAKRES w koncepcja.py), a w głębi portali musi być widać to, co naprawdę tam stoi. Segmenty i szyny pochodzą z modułów
# trasy, nic tu nie jest rysowane od nowa. Gdy koncepcja sama zacznie stawiać tunel w tym miejscu, ten plik nic nie dokłada.
import importlib
import bpy
import odcinki
import szyny
from czolo_klif_bryly import R

ILE = odcinki.RAMPA - 858                            # wszystkie segmenty do rampy (263 km): krócej w środku gardła zostaje czarna plama pustki


def zbuduj(baza, okret):
    if baza.S.kadr is None: return                                           # kontrola liczy tunel w jego własnych miejscach
    if any(o.get('rodzaj') == 'tunel' for o in bpy.data.collections['Wzory'].objects) if 'Wzory' in bpy.data.collections else False: return
    n0 = int(round(baza.MIEJSCA[baza.S.miejsce] * 1000 / baza.KROK)); przesla = [(n0 + i, x) for i, x in enumerate(baza.przesla_od_do(0, ILE * baza.KROK + 10))]; wg = {}
    baza.postaw(szyny.tunel(), [(x, 0, 0) for _, x in przesla], z_pasa=baza.Z_TUNELU)
    for n, x in przesla:
        m = odcinki.modul(n)
        if not m: continue
        mod = importlib.import_module(m); wg.setdefault((m, mod.odmiana(n)), []).append((n, x))
    for (m, k), gdzie in wg.items():
        mod = importlib.import_module(m); czesci = mod.ODMIANY[k]()
        for o in czesci if isinstance(czesci, (list, tuple)) else [czesci]: o['otoczenie'] = odcinki.otoczenie(gdzie[0][0]); baza.postaw(o, [(x, 0, 0) for _, x in gdzie], z_pasa=baza.Z_TUNELU)
        if hasattr(mod, 'lampy') and gdzie[0][1] < 20000: mod.lampy(baza, gdzie, 0.0 if okret is None else max(okret, -4000.0))
