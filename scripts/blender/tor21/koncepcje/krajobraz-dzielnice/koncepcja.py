import os


def krajobraz():
    import kd_rzezba, kd_uklad as U
    k = kd_rzezba.Parki(-6912, 49408, (0, 1, 2), x_gor=-2304, krok=int(os.environ.get('KD_KROK', 16)))
    # Parki miejskie w środku dzielnic: aleje ze szpalerami, gaje i rabaty z zestawu; obrys i staw daje układ.
    for n in (-1, 0, 1): k.parki.append(dict(x=U.srodek_dzielnicy(n), g=U.OGROD['g'], dl=2350, szer=1560, kat=0.0, staw=False))
    k.o['parki_miejskie'] = k.parki
    # Nabrzeża: „jeziora” opisują tylko, gdzie bulwar szuka brzegu; wodę liczy `kd_rzezba`.
    k.o['jeziora'] = [dict(x=0, g=sum(U.BASEN) / 2, a=1, b=(U.BASEN[1] - U.BASEN[0]) / 2, poziom=U.WODA, kat=0, gl=26, l=0)]
    k.bulwar(k.o['x0'] + 60, k.o['x1'] - 60, 0, -1)
    for n in (-1, 0, 1, 2): k.bulwar(max(k.o['x0'] + 60, U.srodek(n) + U.POL + 60), min(k.o['x1'] - 60, U.srodek(n + 1) - U.POL - 60), 0, 1)
    return k


def zbuduj(miejsce, baza):
    if miejsce != 'centrum': return
    import numpy as np, przyroda, kd_miasto, kd_most
    baza.wytnij_rampe()
    k = krajobraz(); k.postaw(baza); k.nizszy_snieg(baza)
    kam = przyroda._kamera(); oko = przyroda._Oko(kam) if kam else None
    if os.environ.get('KD_BEZ_MIASTA'): return
    t = kd_most.Trasa(k); kd_miasto.Miasto(k, baza, (0,) if os.environ.get('KD_SZYBKO') else (-1, 0, 1, 2), t).postaw(oko); t.postaw(baza, np.random.default_rng(5))


# ═══ Kadry ═══
def _gra(x):
    """Kamera gry z otwartego kanału: oko 3654 m za celem, 22° w dół."""
    import trasa
    return dict(miejsce='centrum', **trasa.kamera_gry('centrum', x, ciasno=0.0, kadr=trasa.KADR_KANALU))


def kadr_gra_1(): return _gra(3000.0)               # nad fiordem: zatoka, masyw z wodospadem, za nim dzielnica i następny park
def kadr_gra_2(): return _gra(12000.0)              # 9 km dalej: środek gęstej dzielnicy, przyroda tylko przy kanale i na horyzoncie
def kadr_gra_3(): return _gra(21000.0)              # znów 9 km dalej: miasto kończy się na alei, otwiera się równina z rzeką
def kadr_gra_wyzyna(): return _gra(39500.0)         # trzecia odmiana parku, w następnym okresie


def _kadr(oko, cel, fov):
    import przyroda
    return przyroda.kadr(oko, cel, fov, miejsce='centrum')


def kadr_okres():
    import trasa
    return dict(miejsce='centrum', **trasa.z_punktu(trasa.punkt(8500, 15500, 33500), trasa.punkt(17000, -7000, 800), 33, okret=trasa.rama('centrum', 3000.0)))


def kadr_brzeg(): return _kadr((28700, 1500, 330), (30050, 2500, 120), 54)      # najwyższy front dzielnicy nad przystanią i lasem równiny, 330 m nad tarasem
def kadr_wnetrze(): return _kadr((23330, 1500, 215), (28600, 3750, 160), 50)    # zakole rzeki na równinie, w tle miasto i planeta
# Dodatkowe
def kadr_aleja(): return _kadr((3040, 470, 430), (3930, 3400, 30), 54)          # wzdłuż alei granicznej: nabrzeże i fiord po lewej, domy po prawej
def kadr_most(): return _kadr((2620, 480, 480), (5000, 2700, 0), 54)            # zatoka fiordu, most i wodospad znad dachów
