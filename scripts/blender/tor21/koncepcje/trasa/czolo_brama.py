# CZOŁO MIASTA „BRAMA”: monumentalna fasada, w którą wrasta Akwedukt. W środku wielki łuk triumfalny z siedmiu uskoków (prześwit 3,9 km, z wieżami
# 7,3 km szerokości), w nim jeden nad drugim: trzy portale toru, wylot kanału miasta i rozeta średnicy 2,3 km. Po bokach dwie wieże, za łukiem korona
# jedenastu wież, na obie strony schodzą łuki oporowe. Ściany boczne domykają cały przekrój miasta: wielka arkada z ogrodami, pas haseł,
# ostrołuki; od kosmosu attyka przed dokami, od planety ściana zagiętego tarasu z oknem panoramy i archiwoltą po profilu miasta;
# ucięte półki z drogami i czubek nawisu kończą kamienne głowice z oświetloną salą.
#   wołanie: koncepcja.py z czolo=brama → zbuduj(baza) w miejscu „czolo_b”; wymiary w czolo_brama_wymiary.py, odbicie na drugie miasto: oś X.
#   części=… (parametr polecenia, np. czesci=luk,portal) buduje tylko wybrane — do szybkich prób.
import sys
import numpy as np
import siatki as R
import czolo_brama_luk as LK
import czolo_brama_portal as PO
import czolo_brama_wieze as WI
import czolo_brama_sciany as SC
import czolo_brama_ogrody as OG
import czolo_brama_ekrany as EK
from czolo_brama_bryly import odbicie
from czolo_brama_wymiary import *

ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)


def zbuduj(baza):
    tylko = ARG.get('czesci'); razem = [0]
    def krok(klucz, nazwa, buduj, gdzie=((0, 0, 0),)):
        if tylko and klucz not in tylko.split(','): return
        buduj(); o = R.czesc('Brama · ' + nazwa, 'czolo'); razem[0] += len(o.data.polygons) * len(gdzie); baza.postaw(o, list(gdzie), na_osi=False)
    def dwie_strony(f):
        def g():
            for s in (1, -1):
                with odbicie(s): f()
        return g
    def luk(): LK.oscieze().koniec(); LK.grzbiet(); LK.stopy()
    krok('luk', 'wielki łuk', luk)
    krok('wrost', 'przyczółki akweduktu i wylot kanału', lambda: (LK.policzki(), LK.kolnierz()))
    krok('rozeta', 'rozeta', lambda: (LK.rozeta(), LK.tympanon()))
    krok('portal', 'portale', PO.lico)
    krok('wieze', 'wieże bramy', dwie_strony(WI.wieza_bramy)); krok('korona', 'korona', WI.korona)
    krok('przypory', 'przypory', lambda: (WI.przypory(1), WI.przypory(-1)))
    krok('sciany', 'przęsło ściany', SC.przeslo_sciany, [(0, Y_SCIANY + (i + .5) * PRZESLO, 0) for i in range(PRZESEL_KOSMOS)] + [(0, -Y_SCIANY - (i + .5) * PRZESLO, 0) for i in range(PRZESEL_PLANETA)])
    krok('sciany', 'kil i zaplecze', lambda: (SC.zaplecze(), SC.kil_sciany(1), SC.kil_sciany(-1)))
    krok('doki', 'attyka doków', SC.attyka_dokow)
    krok('naroza', 'wieże narożne', lambda: (SC.naroze(Y_NAROZA_K, 12300, 900, 1250, -4050, 'naroże od kosmosu'), SC.naroze(-22150, Y_NAROZA_P, 8640, 480, -4060, 'naroże od planety')))
    krok('taras', 'ściana tarasu', lambda: (SC.sciana_tarasu(), SC.glowice_polek()))
    krok('ogrody', 'esplanada i park', lambda: (OG.esplanada(), OG.park()))
    if not tylko or 'ekrany' in tylko.split(','):
        for o in EK.wszystkie(): razem[0] += len(o.data.polygons); baza.postaw(o, [(0, 0, 0)], na_osi=False)
    print(f'  Czoło „Brama”: {razem[0]} trójkątów', flush=True)
    if not tylko or 'tunel' in tylko.split(','): tunel_za_portalem(baza)
    if baza.S.kadr is not None: PO.swiatla(baza)


def tunel_za_portalem(baza, ile=114):
    """Początek szybkiego tunelu (przęsła 858 i dalej) za portalami. Rdzeń trasy kończy tor w tym miejscu na krawędzi miasta, a bez muszli nie da się
    ani obejrzeć portali, ani sprawdzić, czy domykają jej przekrój. Gdy rdzeń zacznie stawiać tunel sam, ta funkcja nic nie robi."""
    if any(o.name.startswith('Struna · tunel') for o in baza.kolekcja_koncepcji().objects): return
    import odcinki, szyny, t_struna as T
    if baza.S.kadr is not None: ile = 240                                    # w obrazie muszla biegnie aż za zakręt ringu, inaczej w głębi portalu widać czarny koniec
    n0 = round(baza.MIEJSCA[baza.S.miejsce] * 1000 / baza.KROK); lista = [(n0 + i, (i + .5) * baza.KROK) for i in range(ile)]; wg = {}
    baza.postaw(szyny.tunel(), [(x, 0, 0) for _, x in lista], z_pasa=baza.Z_TUNELU)
    for n, x in lista: wg.setdefault('tunel' if T.odmiana(n) == 'brama' else T.odmiana(n), []).append(x)
    for k, xs in wg.items():
        for o in T.ODMIANY[k](): o['otoczenie'] = odcinki.otoczenie(n0); baza.postaw(o, [(x, 0, 0) for x in xs], z_pasa=baza.Z_TUNELU)
    if baza.S.kadr is not None: T.lampy(baza, lista[:5], 0.0)
