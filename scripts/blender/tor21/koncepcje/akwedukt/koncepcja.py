# KONCEPCJA „AKWEDUKT”: tor jako największa budowla cywilizacji. Moduły: ak_bryly (warsztat), ak_przeslo (tor odkryty),
# ak_platformy (pojazdy), ak_fala (cewki pod prądem), ak_tunel (nawa pod miastem).
import sys
for _n in [k for k in sys.modules if k.startswith('ak_')]: del sys.modules[_n]     # kontrola czyści scenę między miejscami, więc barwy trzeba założyć od nowa
import statki
import ak_przeslo, ak_platformy, ak_fala, ak_tunel


def zbuduj(miejsce, baza):
    odc = {'koniec_a': (60000, 100000), 'odkryty': (-70000, 160000), 'czolo_b': (-160000, 0)}.get(miejsce)
    if odc:
        srodki = baza.przesla_od_do(*odc); s0 = baza.MIEJSCA[miejsce] * 1000
        nr = lambda x: round((x + s0) / baza.KROK - .5)
        zw = [x for x in srodki if nr(x) % 4 != 1]; wy = [x for x in srodki if nr(x) % 4 == 1]
        a, b = ak_przeslo.przeslo(), ak_przeslo.przeslo(True); print('trójkąty: przęsło', len(a.data.polygons), 'wyróżnione', len(b.data.polygons), flush=True)
        baza.postaw(a, [(x, 0, 0) for x in zw]); baza.postaw(b, [(x, 0, 0) for x in wy])
        ak_fala.postaw(miejsce, baza, zasieg=26000 if miejsce != 'koniec_a' else 90000, od=odc[0] + 3400)
    if miejsce == 'centrum':
        srodki = baza.przesla_od_do(-75000, baza.X_RAMPY + 1); a, b = ak_tunel.segment(), ak_tunel.segment(True); n = ak_tunel.nawy_boczne()
        print('trójkąty: nawa', len(a.data.polygons), 'ze studnią', len(b.data.polygons), 'nawy boczne', len(n.data.polygons), flush=True)
        st = [x for i, x in enumerate(srodki[::-1]) if i % 3 == 0]; zw = [x for x in srodki if x not in st]
        baza.postaw(a, [(x, 0, 0) for x in zw]); baza.postaw(b, [(x, 0, 0) for x in st])
        baza.postaw(n, [(x, 0, 0) for x in baza.przesla_od_do(baza.X_RAMPY - 1, 22000)], z_pasa=baza.Z_TUNELU)
        for x in st: baza.wytnij(x - 770, x + 770, -770, 770, -2800, -2350, 'studnia')
        baza.wytnij_rampe(); ak_fala.postaw(miejsce, baza, 'tunel')
        baza.postaw(ak_przeslo.odcinek_rampy(), [(baza.X_RAMPY + 236.5 + i * 473, 0, 0) for i in range(28)])
        for x in baza.przesla_od_do(baza.X_RAMPY - 1, 6000):
            for s in (-1, 1): baza.swiatlo(x, s * 1900, -2900, 1.4, (1700, 260), (1.0, .86, .69), (0, s * .35, -1), na_osi=False)
            if x < -11000: baza.swiatlo(x, 0, -2860, 1.2, (1500, 1300), (1.0, .84, .66), (0, 0, -1), na_osi=False)
        for x in srodki:
            if -26000 < x: ak_tunel.swiatla(baza, x, x in st)
    statki.ruch(miejsce, ak_platformy.platforma_mala, ak_platformy.UCHWYT_Z)
    p = ak_platformy.platforma_duza(); print('trójkąty: platforma duża', len(p.data.polygons), flush=True); statki.platforma_okretu(miejsce, p)
