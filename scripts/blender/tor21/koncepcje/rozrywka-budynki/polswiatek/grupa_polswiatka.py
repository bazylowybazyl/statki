# GRUPA PÓŁŚWIATKA — wszystkie pięć budynków w jednym kadrze studia (teren „dol”: skraj bulwaru i otwarte dolne miasto). To tylko zestaw do obrazów:
# położenie budynków w mieście ustala osobny projekt układu. Arkusze odmian: budynek=dolne_podszewka|magazyn_skrytka|targ_siec z p.odmiana=-1.
import numpy as np
from mathutils import Matrix
import elementy as E
from elementy import N
import wieza_cien, klub_stepka, dolne_podszewka, magazyn_skrytka, targ_siec

OPIS = dict(nazwa='Półświatek · grupa', zespol='polswiatek', rola='dominanta', teren='dol', przod=0.0, promien=1300.0, budzet=200000)
DNO = -132.0
# (moduł, parametry, x, y, z). „dol”: skraj bulwaru w y = 0 (przod=0), dno −132. „brzeg”: woda od y = 150 (przod=150), bez Podszewki, bo ta leży pod bulwarem.
DOL = ((wieza_cien, dict(teren='dol'), -480, -78, 0), (klub_stepka, dict(teren='dol'), 330, -165, 0), (targ_siec, dict(odmiana=0), -150, -150, 0),
       (dolne_podszewka, dict(odmiana=0, konce=False), -236.5, 20, 0), (dolne_podszewka, dict(odmiana=3, konce=False), 0, 20, 0), (dolne_podszewka, dict(odmiana=1, konce=False), 236.5, 20, 0),
       (magazyn_skrytka, dict(odmiana=1), 500, 62, DNO), (magazyn_skrytka, dict(odmiana=0), 762, 62, DNO), (targ_siec, dict(odmiana=1, poziom=DNO), -520, 150, 0))
BRZEG = ((wieza_cien, dict(teren='brzeg'), -560, -90, 0), (targ_siec, dict(odmiana=1), -270, -30, 0), (klub_stepka, dict(teren='brzeg'), 150, 0, 0),
         (magazyn_skrytka, dict(odmiana=1), 512, 110, 0), (magazyn_skrytka, dict(odmiana=2), 790, 110, 0), (targ_siec, dict(odmiana=2), 560, -170, 0))


def zbuduj(teren='dol', **_):
    wyn = []
    for i, (mod, par, x, y, z) in enumerate(DOL if teren == 'dol' else BRZEG):
        n0 = len(E.LAMPY)
        with N.obrot_z(x, y, z, 0.0):
            if mod in (dolne_podszewka,): mod.modul(par['odmiana'], par['konce'])
            elif mod is magazyn_skrytka: mod.magazyn(par['odmiana'])
            elif mod is targ_siec: mod.targ(par['odmiana'], par.get('poziom', 0.0))
            else: cz = None
            if mod in (wieza_cien, klub_stepka): pass
        if mod in (wieza_cien, klub_stepka):                                  # dominanty zamykają własne części: przesuwamy gotowe obiekty
            for o in mod.zbuduj(**par): o.data.transform(Matrix.Translation((x, y, z))); wyn.append(o)      # studio czyta wierzchołki siatki, nie położenie obiektu
        else: wyn.append(E.czesc(f'Grupa · {mod.__name__} {i}'))
        for k in range(n0, len(E.LAMPY)): E.LAMPY[k] = (tuple(np.add(E.LAMPY[k][0], (x, y, z))),) + E.LAMPY[k][1:]
    return wyn + E.zamknij_ekrany()
