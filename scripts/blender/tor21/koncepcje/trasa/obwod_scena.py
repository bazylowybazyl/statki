# OBWÓD W SCENIE: pasy od planety na odkrytym torze (`powrot.py`), szyna obwodu z konstrukcją (`wiraz_bryly.py`, gnie ją `wiraz.py`) i ruch na nowych
# pasach. Woła to `koncepcja.py`, gdy polecenie ma `obwod=1`. W ujęciu `widok=wiraz` Atlas stoi `u=` km od rozjazdu.
import math
import sys
import numpy as np
from mathutils import Matrix
import statki
import baza
import siatki as R
import szyny
import platformy
import fala
import obwod
import powrot
import wiraz
import wiraz_bryly
import lacznice

ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)
DUZE = ('atlas',)


def _duzy(m, kier, pl, pod_prad):
    """Atlas na wielkiej platformie w ramie `m` (4 × 4)."""
    import bpy
    kol = baza.kolekcja_ruchu(); q = Matrix(m.tolist()) @ (Matrix.Diagonal((-1, -1, 1, 1)) if kier < 0 else Matrix.Identity(4))
    a = bpy.data.objects.new('Ruch duży', baza._atlas_wzor().data if 'Ruch atlas' not in bpy.data.objects else bpy.data.objects['Ruch atlas'].data); kol.objects.link(a); a.matrix_world = q
    p = bpy.data.objects.new('Ruch duża platforma', pl.data); kol.objects.link(p); p.matrix_world = q


def zbuduj(miejsce, baza_, przesla):
    kam = baza.S.kadr[0]['oko'] if baza.S.kadr else np.zeros(3); s0 = baza.MIEJSCA[miejsce] * 1000
    blisko = [(n, x) for n, x in przesla if n < 858 and -14000 < x - kam[0] < 170000]
    pelne_ = [x for n, x in blisko if powrot.zasieg_szyn(n) and n not in (161, 856)]
    if pelne_: baza.postaw(powrot.szyny_powrotu(), [(x, 0, 0) for x in pelne_])
    for n, x in blisko:
        if n in (161, 856): baza.postaw(powrot.szyny_do_kurtyny(n), [(x, 0, 0)])
    znaki = {}
    for n, x in blisko:
        if n in wiraz_bryly.BRAMOWNICE: znaki.setdefault(wiraz_bryly.BRAMOWNICE[n], []).append(x)
    for z, xs in znaki.items(): baza.postaw(wiraz_bryly.bramownica(z == 'ostatnia'), [(x, 0, 0) for x in xs])
    wg = {}
    for n, x in blisko:
        if (k := powrot.odmiana(n)) is not None: wg.setdefault(k, []).append(x)
    for k, xs in wg.items():
        czesci = powrot.ODMIANY[k]()
        for o in czesci if isinstance(czesci, (list, tuple)) else [czesci]: baza.postaw(o, [(x, 0, 0) for x in xs])
    d = wiraz.Droga(); us = [(i + .5) * d.krok for i in range(d.ile)]; P = np.array([d.macierz(u)[:3, 3] for u in us]); od = np.linalg.norm(P - kam, axis=1)
    pelne = [u for u, q in zip(us, od) if q < float(ARG.get('dal', 130)) * 1000]; print(f'  obwód: {len(pelne)} przęseł w zasięgu', flush=True)
    wiraz.postaw(wiraz_bryly.szyna(), d, pelne); wg = {}
    for u in pelne:
        if (k := wiraz_bryly.odmiana(int(u / d.krok), d.ile)) is not None: wg.setdefault(k, []).append(u)
    for k, xs in wg.items():
        czesci = wiraz_bryly.ODMIANY[k]()
        for o in czesci if isinstance(czesci, (list, tuple)) else [czesci]: wiraz.postaw(o, d, xs)
    try: import lacznice_bryly as LB
    except ModuleNotFoundError: LB = None
    for c in lacznice.LACZNICE:
        q = lacznice.Droga(c); wg = {}
        for k in range(-lacznice.RAMIE_PRZESEL, lacznice.RAMIE_PRZESEL + 1):
            u = (c + k + .5) * baza.KROK
            if np.linalg.norm(q.macierz(u)[:3, 3] - kam) > float(ARG.get('dal', 130)) * 1000: continue
            wg.setdefault(None, []).append(u); kl = LB.odmiana(c, k) if LB else None
            if kl is not None: wg.setdefault(kl, []).append(u)
        for kl, us in wg.items():
            czesci = lacznice.szyna() if kl is None else LB.ODMIANY[kl]()
            for o in czesci if isinstance(czesci, (list, tuple)) else [czesci]: wiraz.postaw(o, q, us)
    # ruch: małe pasy sznurami, wielkie okręty na pasie powrotnym
    los = np.random.default_rng(7); pl = platformy.platforma('atlas'); gotowe = {}
    xo = statki.okret(miejsce); luk = xo is None; xo = 0.0 if luk else xo
    u_ = float(ARG.get('u', 150)) * 1000
    if luk: wiraz.postaw(pl, d, [u_]); postaw_fale(d, u_); xo = (math.atan2(kam[0], baza.R_RINGU + kam[1])) * baza.R_RINGU
    for y, kier, lista in ((obwod.Y_MALY, -1, [2600, 5200, 7600, 10200, 24000, 27000, 30000, 33000, 52000, 56000, 60000]), (-1550.0, 1, [1500, 6200, 11800, 16000, 27000, 41000])):
        for i, dx in enumerate(lista):
            n = ('jacht', 'liniowiec', 'jacht', 'niszczyciel', 'kurier', 'jacht', 'liniowiec', 'fregata')[i % 8]; x = xo + dx
            if (n, kier) not in gotowe: gotowe[n, kier] = platformy.platforma(n, kier)
            q = gotowe[n, kier]; statki.postaw(n, x, y, kier, platformy.uchwyt_z(n), daleko=dx > 12000, rozmycie=False, platforma=q)
            import bpy; o = bpy.data.objects.new('Ruch platforma', q.data); baza.kolekcja_ruchu().objects.link(o); o.matrix_world = statki._rama(x, y)
    for dx in (6500, 15500, 41000, 47500, 88000): _duzy(baza.rama(miejsce, xo + dx, obwod.Y_POWROTU, baza.Z_TUNELU, 0.0), -1, pl, True)


def postaw_fale(d, u):
    o = fala.swiatlo('LP', 1700, 'Wiraż · fala, Atlas', 'atlas', szyny.CEWKI_ODKRYTE, baza.S.ped); a = wiraz.wygnij(o, d, u, 'Wiraż · fala'); a.matrix_world = Matrix(d.macierz(u).tolist()); baza.kolekcja_ruchu().objects.link(a)
