# NABRZEŻE W KOMPLECIE — pięć budynków zespołu przy jednym brzegu, do kadru z 6 km i do zbliżeń z jednego uruchomienia studia.
# To zestaw pokazowy, nie układ miasta: kolejność i odstępy są tylko po to, żeby budynki było widać obok siebie. Brzeg studia wygina się
# łagodnie, a przy każdym budynku jest prosty i ma nabrzeże zamiast plaży.
#   … wspolne_studio.py -- budynek=grupa_nabrzeza pomiar=1        wypisuje gotowe kadry (moj=…) dla wszystkich budynków i zbliżeń (BLISKO)
#   … wspolne_studio.py -- budynek=grupa_nabrzeza "moj=<kadry z pomiaru>" pora=dzien,noc kadr=       obrazy 1920 × 1080 do .tmp/blender/tor21/rozrywka-budynki/grupa_nabrzeza/
# Zbliżenia (manta_bramy, oko_stacja, meduza_plaza…) są zapisane w BLISKO, więc te same ujęcia da się powtórzyć po każdej zmianie.
# Nocą nie patrz kamerą nisko w stronę +X: studio ma tam tarczę Słońca. p.tylko=oko,meduza buduje wybrane budynki.
import importlib
import math
import sys
import numpy as np
from mathutils import Matrix
import elementy as E
import nab

OPIS = dict(nazwa='Nabrzeże · zestaw pięciu budynków', zespol='nabrzeze', rola='dominanta', teren='taras', przod=0.0, promien=60.0, budzet=300000)
# moduł, x, pół szerokości prostego brzegu, kadr z ok. 1 km: (oko, cel względem środka budynku, kąt)
ZESTAW = (('bukszpryt', -2200.0, 450.0, ((-560, 314, 150), (0, 64, 70), 50)), ('meduza', -1330.0, 270.0, ((-470, 720, 290), (0, 10, 150), 50)), ('grzywacz', -560.0, 310.0, ((-600, 760, 250), (30, 0, 150), 50)),
          ('oko', 330.0, 130.0, ((-560, 900, 300), (0, 30, 300), 56)), ('terminal_manta', 1750.0, 770.0, ((-1150, 1500, 560), (0, 60, 150), 46)))
# zbliżenia: nazwa kadru → (moduł, oko, cel, kąt), oko i cel względem środka budynku
BLISKO = dict(manta_bramy=('terminal_manta', (30, 540, 40), (20, 0, 130), 65), manta_hala=('terminal_manta', (-80, 200, 70), (140, -165, 55), 62), manta_tyl=('terminal_manta', (500, -800, 380), (0, -150, 170), 55),
              manta_gora=('terminal_manta', (-300, 900, 900), (0, 0, 150), 50), grzywacz_tyl=('grzywacz', (430, -560, 300), (60, 0, 130), 50), grzywacz_scena=('grzywacz', (-130, 70, 85), (140, 0, 35), 55),
              meduza_plaza=('meduza', (-60, 400, 320), (0, 0, 235), 50), meduza_macki=('meduza', (-260, 330, 60), (0, 0, 120), 55), oko_stacja=('oko', (-140, 150, 60), (20, 0, 50), 60),
              bukszpryt_b=('bukszpryt', (-420, 560, 170), (60, 50, 40), 55), buk_koniec=('bukszpryt', (150, 380, 60), (0, 200, 105), 50), buk_wejscie=('bukszpryt', (60, 120, 30), (0, -45, 16), 60))
gl = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
krzywa = lambda x: 150 * np.sin(np.asarray(x, float) / 1300 + .4)


def wagi(x): return [1 - gl(w, w + 260, np.abs(np.asarray(x, float) - x0)) for _, x0, w, _ in ZESTAW]


def linia(x):
    x = np.asarray(x, float); c = krzywa(x); k = wagi(x); s = np.maximum(sum(k), 1.0); return c + sum(q * (krzywa(x0) - c) for q, (_, x0, _, _) in zip(k, ZESTAW)) / s


def miejsca():
    """→ [(moduł, x, y środka budynku)]: lustro wody budynku trafia na linię brzegu."""
    return [(n, x0, float(linia(x0)) - importlib.import_module(n).OPIS['przod']) for n, x0, _, _ in ZESTAW]


def kadry():
    f = lambda p: ','.join(f'{q:.0f}' for q in p); wyn = ['grupa6km:-300,5500,1900:-150,-100,60:40', 'grupa3km:-2400,2900,950:100,-50,150:62']
    for (n, x, y), (_, _, _, (oko, cel, fov)) in zip(miejsca(), ZESTAW): wyn.append(f'{n.replace("terminal_", "")}:{f(np.add(oko, (x, y, 0)))}:{f(np.add(cel, (x, y, 0)))}:{fov}')
    M = {n: (x, y, 0) for n, x, y in miejsca()}
    for k, (n, oko, cel, fov) in BLISKO.items(): wyn.append(f'{k}:{f(np.add(oko, M[n]))}:{f(np.add(cel, M[n]))}:{fov}')
    return 'moj=' + ';'.join(wyn)


def zbuduj(teren='taras', tylko=''):
    S = sys.modules.get('__main__')
    if hasattr(S, 'Teren'):                                                  # brzeg zestawu zamiast zatoki studia
        S.Teren.linia = lambda self, x: linia(x); S.Teren.plaza = lambda self, x: 62 * np.prod([1 - q for q in wagi(x)], 0) * (np.abs(np.asarray(x, float)) < 5200)
    wyn = []; wybrane = [q for q in str(tylko).split(',') if q]
    for n, x, y in miejsca():
        if wybrane and n not in wybrane: continue
        nab.PRZES[:] = [x, y]; l0 = len(E.LAMPY); M = Matrix.Translation((x, y, 0))
        for o in importlib.import_module(n).zbuduj(teren): o.data.transform(M); wyn.append(o)
        E.LAMPY[l0:] = [((p[0] + x, p[1] + y, p[2]), *r) for p, *r in E.LAMPY[l0:]]
    nab.PRZES[:] = [0.0, 0.0]; print('KADRY', kadry(), flush=True); return wyn
