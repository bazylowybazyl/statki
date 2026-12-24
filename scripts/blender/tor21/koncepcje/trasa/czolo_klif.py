# CZOŁO MIASTA „KLIF”: miasto pokazuje swój przekrój. Zamieszkany klif wysoki na 14 km domyka całą krawędź miasta; półki wyrastają z
# niego jak huby na pniu, w ich cieniu świecą otwarte sale, a u podnóża są trzy gardła portali. Kształt i liczby: czolo_klif_wymiary.
#   czolo_klif_pietra    stropy, ściany, tarasy, huby z ogrodami
#   czolo_klif_portal    gardła portali, belka haseł, zakończenie Akweduktu, obramienie wylotu kanału
#   czolo_klif_sale      sale pod hubami i przystanie
#   czolo_klif_podglad   pierwsze segmenty tunelu za portalem, tylko w miejscu „czolo_b”
#   czolo_klif_zycie     wieże, kaskady, kolejki, windy, statki, ekrany, ogród krawędzi, światła
# Czoło stoi po stronie x < 0 krawędzi (x = 0) i nie wie, w którym jest mieście. `strona=-1` odbija je dla wyjścia z miasta A.
import importlib
import sys
import time
import numpy as np
import czolo_klif_bryly as C
import czolo_klif_wymiary as W

ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)


def zaslony():
    """Tylko do gry, do uproszczonych poziomów: jasne tło w głębi każdej sali. Uproszczenie gubi kawałki sklepień i z daleka widać by było przez
    nie na wylot. Eksport dokłada je do poziomów 1 i 2."""
    import siatki as R
    C.STRONA = 1
    for s in [q for q in W.sale() if q['rodzaj'] != 'forum']:
        P = W.usta_sali(s, 14, 50); x = -float(W.lico(np.array([s['y']]), s['z'] + s['h'] * .5)[0]) + s['gl'] * .92; v = np.array([(x, y, z) for y, z in P] + [(x, s['y'], s['z'] + s['h'] * .4)]); n = len(P)
        f = np.array([(n, i + 1, i, -1) for i in range(n - 1)]); a, b, c = v[f[0, :3]]
        if np.cross(b - a, c - a)[0] > 0: f = f[:, [0, 2, 1, 3]]
        R.dodaj(v, f, (.27, .17, .065, .81), None, 1)
    return R.czesc('Klif · zasłony sal', 'czolo')


def zbuduj(baza, strona=1):
    """Stawia całe czoło w krawędzi bieżącego miejsca. klif=pietra,portal w poleceniu ogranicza próbę do wybranych modułów."""
    C.STRONA = strona; tylko = ARG.get('klif', 'pietra,portal,sale,zycie,podglad').split(','); stan, czesci = {}, []; t = time.time()
    if 'pietra' in tylko: import czolo_klif_pietra as P; q, stan['huby'] = P.zbuduj(); czesci += q
    for n in ('portal', 'sale', 'zycie'):
        if n in tylko: czesci += importlib.import_module('czolo_klif_' + n).zbuduj(baza, stan)
    ile = 0
    for o in czesci: baza.postaw(o, o.get('gdzie_') or [(0, 0, 0)], na_osi=False); o.data.calc_loop_triangles(); ile += len(o.data.loop_triangles)
    if baza.S.miejsce == 'czolo_b' and 'podglad' in tylko: import statki, czolo_klif_podglad as D; D.zbuduj(baza, statki.okret(baza.S.miejsce))
    print(f'  KLIF: {ile} trójkątów w {len(czesci)} częściach, {time.time() - t:.1f} s', flush=True)
