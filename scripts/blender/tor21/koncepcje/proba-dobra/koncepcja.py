# PRÓBA (nie koncepcja): najprostsze części, które mieszczą się w kontrakcie. Wzór wywołań i test kontroli.
import warsztat as w


def _szyny(dl):
    """Tor pasa głównego pod skrajnią i dwa pasy boczne pod swoimi: przekrój stały na całej długości."""
    for s in (-1, 1):
        w.block(0, s * 760, -640, dl, 210, 120, w.graphite)
        w.block(0, s * 760, -520, dl, 90, 34, w.strip)


def _szyny_boczne(dl):
    for s in (-1, 1):
        w.block(0, s * 1550, -420, dl, 260, 100, w.graphite)
        w.block(0, s * 1550, -320, dl, 60, 24, w.polar)


def przeslo(wyroznione=False):
    _szyny(1892); _szyny_boczne(1892)
    for x in (-630, 0, 630):
        w.block(x, 0, -740, 90, 3900, 80, w.steel, 12)
        for s in (-1, 1): w.block(x, s * 1120, -740, 120, 150, 1230, w.porcelain, 26, 12)
    if wyroznione:
        for s in (-1, 1): w.block(0, s * 2300, -740, 700, 500, 900, w.porcelain, 60, 20)
        w.napis('TOR 21 PLANETA', 0, 2560, -300, 90, w.enamel)
    o = w.czesc('Próba · przęsło wyróżnione' if wyroznione else 'Próba · przęsło'); o['rodzaj'] = 'wyroznione' if wyroznione else 'przeslo'
    return o


def segment(dzielony=False):
    """Segment tunelu: dwie ściany i żebra ze stałym przekrojem; lampy stawia `zbuduj`. Wariant dzielony ma tę samą ścianę
    z dwóch brył: przekrój jest ten sam, więc kontrola nie widzi różnicy."""
    for s in (-1, 1):
        for z0, z1 in ((-640, 10), (10, 660)) if dzielony else ((-640, 660),): w.block(0, s * 2600, z0, 1892, 120, z1 - z0, w.porcelain)
        w.block(0, s * 2520, -200, 1892, 40, 60, w.polar)
        w.block(0, s * 2520, 260, 1892, 40, 60, w.strip)
    w.block(0, 0, -690, 1892, 5320, 50, w.slab)
    o = w.czesc('Próba · segment tunelu' + (' z dzieloną ścianą' if dzielony else '')); o['rodzaj'] = 'tunel'
    return o


def odcinek_rampy():
    """Ćwierć przęsła: na rampie oś jest zakrzywiona (do 50 m strzałki na 1892 m), więc prosta część musi być krótsza."""
    _szyny(473); w.block(0, 0, -720, 90, 2300, 80, w.steel, 12)
    o = w.czesc('Próba · odcinek rampy'); o['rodzaj'] = 'rampa'
    return o


def odcinek_boczny(rodzaj):
    """Pasy boczne tam, gdzie pas główny jest wyżej: biegną prosto na Z = −3600. Na zejściu to zwykłe przęsło toru
    (`przeslo`), pod rampą liczą się do jej budżetu (`rampa`). Nazwa jest celowo ta sama co pełnego przęsła z innych miejsc:
    kontrola rozróżnia siatki po zawartości, więc różne nazwy nie są potrzebne."""
    _szyny_boczne(1892)
    for s in (-1, 1): w.block(0, s * 1550, -480, 200, 420, 60, w.steel, 12)
    o = w.czesc('Próba · przęsło'); o['rodzaj'] = rodzaj
    return o


def platforma_z_czesci():
    """Platforma duża z dwóch części: kontrola składa je w jedną i liczy razem wymiary oraz trójkąty."""
    w.block(0, 0, -430, 1700, 760, 190, w.titan, 60, 14); rama = w.czesc('Próba · rama platformy')
    for x in (-520, 520):
        for s in (-1, 1): w.block(x, s * 400, -260, 160, 60, 300, w.porcelain, 16, 6)
    uchwyty = w.czesc('Próba · uchwyty platformy')
    for o in (rama, uchwyty): o['rodzaj'] = 'platforma'; o['rozmiar'] = 'duza'
    return rama, uchwyty


def platforma(rozmiar):
    dl, sz, dol, wys = dict(duza=(1700, 760, -430, 190), mala=(520, 300, -240, 90))[rozmiar]
    w.block(0, 0, dol, dl, sz, wys, w.titan, 60, 14)
    w.block(0, 0, dol - 4, dl * .8, sz * .5, 4, w.aqua)
    o = w.czesc('Próba · platforma ' + rozmiar); o['rodzaj'] = 'platforma'; o['rozmiar'] = rozmiar
    return o


def zbuduj(miejsce, baza):
    przesla = {'koniec_a': (60000, 100000), 'odkryty': (-60000, 160000), 'czolo_b': (-160000, 0), 'centrum': (-26000, -13800)}[miejsce]
    r, b = odcinek_rampy(), odcinek_boczny('przeslo' if miejsce == 'koniec_a' else 'rampa') if miejsce in ('koniec_a', 'centrum') else None
    srodki = baza.przesla_od_do(*przesla); p, wyr = przeslo(), przeslo(True)
    co = [x for i, x in enumerate(srodki) if i % 5 != 2] if miejsce != 'centrum' else srodki
    baza.postaw(p, [(x, 0, 0) for x in co])
    if miejsce != 'centrum': baza.postaw(wyr, [(x, 0, 0) for x in srodki if x not in co])
    if miejsce == 'koniec_a':
        baza.postaw(r, [(x, 0, 0) for x in range(1200, 60000, 473)])
        baza.postaw(b, [(x, 0, 0) for x in baza.przesla_od_do(0, 60000)], z_pasa=baza.Z_TUNELU)
        baza.postaw(platforma('duza'), [(baza.trasa.OKRET_START, 0, 0)])
    if miejsce == 'odkryty':
        for o in platforma_z_czesci(): baza.postaw(o, [(0, 0, 0)])
        baza.postaw(platforma('mala'), [(x, y, 0) for y in (-1550, 1550) for x in (-9000, 700, 11000)])
    if miejsce == 'czolo_b':
        srodki = baza.przesla_od_do(0, 40000)
        for o, co in (segment(), srodki[::2]), (segment(True), srodki[1::2]): baza.postaw(o, [(x, 0, -3600) for x in co], na_osi=False)
    if miejsce == 'centrum':
        baza.postaw(segment(), [(x, 0, 0) for x in baza.przesla_od_do(-26000, -13800)])
        baza.postaw(r, [(x, 0, 0) for x in range(-13500, -900, 473)])
        baza.postaw(b, [(x, 0, 0) for x in baza.przesla_od_do(-13900, 4000)], z_pasa=baza.Z_TUNELU)
        baza.wytnij_rampe()
        baza.postaw(platforma('duza'), [(2500, 0, -3000)])['schowana'] = True   # po wypuszczeniu okrętu, pod dnem kanału
        for x in range(-26000, 4000, 2000):
            for y in (-1250, 1250):
                baza.swiatlo(x, y, -2960, 7.0, (1500, 120), (.76, .87, 1.0), na_osi=False)
                baza.swiatlo(x, y, -4120, 7.0, (1500, 120), (1.0, .86, .68), (0, 0, 1), na_osi=False)
