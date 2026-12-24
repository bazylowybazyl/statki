"""Blender 5.2. Zewnętrzna magistrala energetyczna ringu, w metrach.

Model pracuje w układzie r01-orbita.py. Płaszczyzny zewnętrzne biegną
wzdłuż X aż do granicy przęsła. Każdy łuk ma dwa osobne mocowania
(kil i rozdzielnia). Pod bramami G zostaje tylko kil.
"""


def pas_burty(y1, z1, y2, z2, m, x=0, w=1896):
    # Pas wzdłuż osi ringu. Przekrój śledzimy od środka ku kosmosowi
    # i w dół burty. Awers pozostaje na zewnątrz.
    a,b=x-w*.5,x+w*.5
    emit([(a,y1,z1),(b,y1,z1),(b,y2,z2),(a,y2,z2)],[(0,1,2,3)],m)


def przekroj_burty(y, z, pasy):
    for Y,Z,m in pasy:
        pas_burty(y,z,Y,Z,m)
        y,z=Y,Z


def kil_oddalony():
    # Jeden profil zamiast nakładających się brył. Zostawiamy gzyms,
    # ścianę techniczną, ciepły pas techniczny i metalowy uskok pod oknami.
    przekroj_burty(11120,-1090,[
        (11322,-1019,steel), (11958,-1019,steel),
        (11958,-1060,titan), (11958,-1085,brass),
        (11958,-1116,titan), (11915,-1116,graphite),
        (11915,-1380,vent), (12003,-1392,titan),
        (12003,-1454,titan), (12003,-1478,brass),
        (12003,-1509,titan), (11961,-1530,graphite),
        (11961,-1625,graphite), (11961,-1672,technika_c),
        (11961,-1688,soft), (11961,-1861,technika_c),
        (11900,-1880,steel), (11898,-2048,graphite),
        (12000,-2050,titan), (12000,-2114,vent),
        (11898,-2120,graphite), (11898,-2288,graphite),
        (12003,-2294,titan), (12003,-2357,titan),
        (12003,-2378,brass), (12003,-2411,titan),
        (11732,-2453,graphite)])
    for k in (-1,1):
        pas_burty(11966,-1090,11966,-1415,champagne,k*826,139)
        pas_burty(11970,-1115,11970,-1278,soft,k*826,57)
    pas_burty(12177,-2052,12177,-2320,brass,0,78)
    pas_burty(12182,-2093,12182,-2209,strip,0,37)


def bateria_oddalona(x):
    # Osiem boków i cztery współśrodkowe wieńce. Współdzielą pionowe
    # obrysy. Ciemny wlot, jasna obręcz i dekiel mają rozmiary jak z bliska.
    def kolo(r,z):
        return [(x+cos((j+.5)*pi/4)*r,9723+sin((j+.5)*pi/4)*r*1.41,z) for j in range(8)]
    def wieniec(a,b,m):
        emit(a+b,[(j,(j+1)%8,(j+1)%8+8,j+8) for j in range(8)],m)
    bok=kolo(394,-431)
    wieniec(kolo(394,-763),bok,graphite)
    rant=kolo(306,-361)
    wieniec(bok,rant,porcelain)
    czolo=kolo(191,-275)
    wieniec(rant,czolo,vent)
    emit(czolo,[tuple(range(8))],steel)
    pas_burty(9646,-227,9798,-227,brass,x,137)
    for i in range(-2,3):
        y=8603+i*136
        pas_burty(y-46,-563,y+38,-563,steel,x,536)
    pas_burty(9217,-408,10256,-408,brass,x+(332 if x>0 else -332),53)


def zasilanie_oddalone():
    station('Zasilanie-LOD','Magistrala energetyczna nad kilem z orbity')
    przekroj_burty(8030,-856,[
        (8093,-747,titan), (8210,-634,graphite), (9054,-634,vent),
        (9140,-742,titan), (10440,-742,titan), (10580,-566,graphite),
        (10631,-534,brass), (10703,-535,brass), (10727,-501,titan),
        (10753,-501,soft), (10891,-615,steel),
        (10948,-789,titan), (11120,-832,graphite), (11483,-1010,steel)])
    for k in (-1,1):
        x=446*k
        bateria_oddalona(x)
        pas_burty(11005,-621,11346,-621,porcelain,x,727)
        pas_burty(11346,-621,11346,-657,porcelain,x,727)
        pas_burty(11345,-657,11345,-802,technika_c,x,674)
        pas_burty(11351,-635,11351,-652,soft,x,492)
        pas_burty(10657,-509,10827,-509,soft,k*753,71)
    block(0,9403,-761,176,2263,449,titan)
    pas_burty(8781,-306,10232,-306,graphite,0,132)
    pas_burty(9489,-302,10081,-302,soft,0,21)
    section('14 / Baterie radiatorów','14-baterie-radiatorow','techniczne')


def usztywnienie(det):
    # Górą biegną przewody i pomost dokowy. Dwie przewiązki przenoszą
    # obciążenie do stopy pod kilem. Wnętrza nie wchodzą w obrys bramy C03.
    profil=[(-110,-2786),(-137,-2122),(-745,-1222),(-746,-1120),(-563,-1120),
            (0,-1784),(563,-1120),(746,-1120),(745,-1222),(137,-2122),(110,-2786)]
    tarcza_xz(profil,12161,748,porcelain,19 if det else 0)
    beam((0,11773,-2582),(0,10420,-4021),224,bone,244)
    if not det:
        kil_oddalony()
        return
    block(0,11647,-2453,1896,481,1029,graphite,83)
    for z in (-2411,-1509):
        block(0,11865,z,1896,274,117,titan,34)
        block(0,12006,z+34,1896,19,21,brass)
    block(0,11908,-1861,1896,114,236,technika_c)
    beam((-949,11986,-1652),(949,11986,-1652),46,brass,n=8)
    block(0,11968,-1688,1896,12,16,soft)
    block(0,11944,-2114,1896,106,65,vent)
    block(0,12160,-2320,78,27,268,brass)
    block(0,12183,-2209,37,29,116,strip)
    # Osłona górnej krawędzi kilu. Pod nią biegną magistrale, taśma
    # dojścia i szyby zasilające chłodnie oraz zamknięte stanowiska.
    block(0,11438,-1395,1898,957,281,graphite)
    block(0,11563,-1115,1898,789,96,steel)
    block(0,11948,-1086,1798,35,32,brass)
    for i in (-1,1):
        x=i*826
        block(x,11682,-1428,163,761,429,titan,47)
        block(x,12070,-1312,117,127,245,champagne,21)
        block(x,12137,-1277,54,14,163,soft)
    for j in range(-2,3):
        x=j*272
        block(x,11973,-1305,231,141,154,vent)
        block(x,12046,-1214,196,23,19,brass)
        block(x,12053,-1152,116,18,19,soft)
    for z in (-2280,-2168,-1973):
        beam((-949,11939,z),(949,11939,z),71,brass if z==-2280 else steel,n=8)
    for s in (-1,1):
        block(s*797,11839,-2369,167,409,1032,titan,34)
        block(s*787,12028,-2303,88,133,318,vent,16)
        block(s*797,12042,-1725,112,117,131,technika_c,12)
        for z in (-2421,-1920,-1535):
            block(s*801,12082,z,118,25,24,soft if z==-1535 else brass)
        beam((s*61,12167,-1852),(s*583,12167,-1233),26,brass,28)
        beam((s*147,12181,-1750),(s*374,12181,-1480),15,strip,17)
    for i in range(-4,5):
        block(i*209,11995,-1855,18,98,204,steel)
    for i in (-1,1):
        block(i*461,11604,-2774,421,301,106,titan,33)
        beam((i*563,11603,-2768),(i*711,10592,-3977),100,brass,76)
    block(0,10202,-4017,1896,608,152,titan,69)
    block(0,9920,-4102,732,271,99,graphite,51)


for model,det in (('Kil',True),('Kil-LOD',False)):
    station(model,'Wręgi zewnętrzne i magistrale')
    usztywnienie(det)
    section('13 / Ława i żebra','zebro','nosne')

station('Zasilanie','Przemysł / rozdzielnia i radiatory')
block(0,9540,-854,1897,2894,105,titan,84)
block(0,10740,-754,1897,318,154,graphite)
for y in (10674,10821):
    beam((-949,y,-566),(949,y,-566),71,brass,n=6)
    for x in (-753,753):
        block(x,y,-605,86,109,91,steel,23)
        block(x,y,-510,47,51,7,soft)
for j in (-1,1):
    x=446*j
    block(x,8591,-757,721,917,131,graphite,59)
    for k in range(5):
        block(x,8331+136*k,-632,546,93,78,vent)
        block(x,8331+136*k,-555,531,71,7,steel)
    block(x,9723,-775,776,1228,345,graphite,131,36)
    drum(x,9723,-441,351,81,porcelain,12,sy=1.38)
    drum(x,9723,-361,314,63,vent,12,sy=1.41)
    drum(x,9723,-297,209,59,steel,12,sy=1.4)
    drum(x,9723,-238,83,12,brass,12,sy=1.4)
    for k in (-1,1):
        line([(x+309*k,9104,-686),(x+334*k,9244,-426),(x+334*k,10140,-426),
              (x+298*k,10341,-598)],51,brass if j==k else steel,n=6)
        block(x+k*274,10292,-579,134,115,41,soft)
# Wspólny pion zasilający między dwiema bateriami radiatorów.
block(0,9403,-761,176,2263,449,titan,68,31)
block(0,9332,-326,126,1809,39,graphite,36)
block(0,9787,-287,13,592,8,soft)
block(0,11174,-1084,1898,372,238,steel)
block(0,11481,-1256,1896,492,126,graphite)
block(0,11290,-962,1898,62,27,brass)
# Osłony od strony obserwatora nadlatującego z kosmosu. Anteny
# podejścia należą do bramy. Światła zasilania są krótkie i białe.
for k in (-1,1):
    x=454*k
    block(x,11125,-881,794,355,197,graphite,42)
    block(x,11242,-757,676,178,109,technika_c,19)
    block(x,11224,-655,729,237,38,porcelain,22)
    block(x,11346,-639,492,11,11,soft)
    for j in range(3):
        X=x+255*(j-1)
        block(X,11341,-936,44,114,269,steel)
        beam((X,11379,-806),(X,11725,-1070),47,champagne,62)
block(0,11238,-819,121,488,315,brass,24)
block(0,11261,-512,64,332,21,soft)
# Szyny serwisowe i naświetla licują z granicą sąsiedniego bloku.
for i in (-1,1):
    x=446*i
    for j in range(10):
        a=j*pi/5
        u,w=cos(a),1.38*sin(a)
        # Kierownice chłodnicy spoczywają na ciemnym pierścieniu,
        # końce wchodzą pod kołnierz osłony i pod obręcz dekla.
        beam((x+202*u,9723+202*w,-284),(x+307*u,9723+307*w,-306),21,titan,34,4)
    for k in (-1,1):
        block(x+k*303,8603,-635,31,838,115,brass if k==i else steel)
        block(x+k*303,8509,-522,13,257,8,soft)
    block(x,10295,-503,394,64,92,titan,23)
    block(x,10331,-475,288,11,22,soft)
block(0,10740,-608,1896,41,98,titan)
block(0,10740,-510,1896,22,9,soft)
section('14 / Baterie radiatorów','14-baterie-radiatorow','techniczne')
zasilanie_oddalone()
