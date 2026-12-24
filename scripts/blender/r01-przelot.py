"""Pas wlotowy między portalami G. Widok od kosmosu w kierunku -Y.
Oś Atlasów x=0, tor przyjęć x<0 i odlotów x>0. Całość w metrach.
Zewnętrzny próg wysuwa się nad burtę. W środku odkryty plac manewrowy
z widokiem na wieże odprawy. Górna konstrukcja nie przegradza kanału.
"""


def prz_blok(x,y,z,w,d,h,m,cut=0):
    # Projekty wręgi i stropu wymiarujemy do osi elementu.
    block(x,y,z-h/2,w,d,h,m,cut)


def prz_profil(r,n,caly=True):
    # To samo ognisko promienia po obu stronach co lica r01-portal.
    alfa=pi/2 if caly else .74
    p=[(-1180-r*sin(alfa*k/n),770+r*cos(alfa*k/n)) for k in range(n,-1,-1)]
    if caly:
        p.insert(0,(-1180-r,-760))
    return p+[(-x,z) for x,z in reversed(p)]


def prz_luk(y,d,r,szer,m,n=8,caly=True):
    a=prz_profil(r,n,caly)
    b=prz_profil(r+szer,n,caly)
    v=[]; f=[]
    for (x,z),(u,h) in zip(a,b):
        j=len(v)
        v.extend([(x,y-d/2,z),(x,y+d/2,z),(u,y+d/2,h),(u,y-d/2,h)])
        if j==0:
            f.append((0,3,2,1))
        else:
            for i in range(4):
                t=(i+1)%4
                f.append((j-4+i,j-4+t,j+t,j+i))
    f.append((j,j+1,j+2,j+3))
    emit(v,f,m)


def prz_wrega(y,nr,blisko):
    if blisko:
        # Profil z podwójnym podświetleniem po obu krawędziach.
        prz_luk(y,173,863,221,bone,12)
        prz_luk(y,79,848,18,graphite,12)
        prz_luk(y,23,843,8,soft,12)
        for k in (-1,1):
            prz_luk(y+k*87,22,875,86,brass,12)
            prz_luk(y+k*74,23,849,22,strip,12)
            prz_luk(y+k*65,21,1066,62,titan,12)
            for x in (-1020,-510,0,510,1020):
                prz_blok(x,y+k*39,1610,231,51,17,porcelain,6)
                prz_blok(x,y+k*39,1595,178,38,19,polar)
            for s in (-1,1):
                prz_blok(s*2153,y+k*39,-374,304,129,751,titan,28)
                prz_blok(s*2003,y+k*31,-143,32,55,297,aqua if s<0 else strip)
                prz_blok(s*2001,y+k*24,127,33,66,110,brass)
        beam((-1075,y,1870),(1075,y,1870),55,champagne,43)
    else:
        prz_luk(y,192,857,222,bone,4)
        prz_luk(y,112,844,15,strip,4)
    section('G  /  Wręga %02d' % nr,'wrega-%02d' % nr,'nosne')


def prz_kopula(y,nr,blisko):
    # Segmenty dachu o trzech warstwach nad korytarzem. Zewnętrzną
    # i wewnętrzną blachę spina rząd świetlików i przewiertów serwisowych.
    if blisko:
        prz_luk(y,2090,1051,130,graphite,7,False)
        for i in range(-2,3):
            a=y+410*i
            prz_luk(a,318,1032,29,steel if i%2 else titan,6,False)
            prz_luk(a+189,84,1041,11,brass,5,False)
            for k in (-1,1):
                x=k*960
                prz_blok(x,a,1800,232,355,36,void,14)
                prz_blok(k*1083,a,1781,14,300,17,brass)
                for j in range(3):
                    prz_blok(x,a+(j-1)*95,1775,169,68,31,strip)
                prz_blok(k*445,a,1951,452,325,60,porcelain,28)
                prz_blok(k*474,a,1986,320,214,21,vent,14)
                for t in range(4):
                    prz_blok(k*474,a+64-42*t,1999,324,9,16,steel)
        for k in (-1,1):
            prz_blok(k*749,y,1778,65,2150,70,titan)
            prz_blok(k*749,y,1740,23,2100,11,soft)
            for j in (0,1):
                beam((k*(1460+133*j),y-1090,1925-j*50),(k*(1460+133*j),y+1090,1925-j*50),
                     99,champagne if j else titan,n=6)
        prz_blok(0,y,1964,404,2170,158,bone,60)
        prz_blok(0,y,2045,273,2080,15,vent)
        prz_blok(0,y,1786,160,1974,44,void,38)
        for i in (-1,1):
            prz_blok(i*65,y,1759,15,1844,23,polar)
    else:
        prz_luk(y,2220,1032,176,steel,3,False)
        for k in (-1,1):
            prz_blok(k*944,y,1780,126,1850,36,strip)
    section('G  /  Zadaszenie %02d' % nr,'dach-%02d' % nr,'nosne')


def prz_strzalka(x,y,k,m,w=1):
    q=[(x+a*w,y+b*w*k,-604) for a,b in
       ((-117,-39),(0,56),(117,-39),(117,13),(0,112),(-117,13))]
    emit(q if k>0 else list(reversed(q)),[(0,1,4,5),(1,2,3,4)],m)


def prz_pas(x,y,z,w,d,m):
    emit([(x+i*w,y+j*d,z) for i,j in
          ((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))],[(0,1,2,3)],m)


def prz_poklad(blisko):
    # Wspornik wystaje ponad stary kadłub, który kończy się na y=11800.
    prz_blok(0,8290,-729,4068,13620,212,graphite,81)
    prz_blok(0,8290,-624,4040,13595,24,slab,66)
    for k in (-1,1):
        prz_blok(k*1610,13220,-963,622,3792,433,titan,105)
        beam((k*1690,11438,-2327),(k*1690,14477,-1001),318,bone,340)
        prz_blok(k*1976,14059,-602,110,1984,195,porcelain,36)
        prz_blok(k*1976,15048,-584,83,27,73,aqua if k<0 else strip)
        if blisko:
            prz_blok(k*1554,14051,-1182,535,1704,33,steel,47)
            prz_blok(k*1978,14063,-501,72,1774,19,titan)
            for x in (860,1500):
                prz_blok(k*x,15087,-708,461,35,142,vent)
                for j in range(4):
                    prz_blok(k*(x+(j-1.5)*104),15109,-677,66,11,12,soft)
            for i in range(9):
                prz_blok(k*1952,13216+i*215,-492,31,89,28,aqua if k<0 else strip)
    section('G  /  Molo nad kilem','molo','nosne')
    for k in (-1,1):
        ton=aqua if k<0 else strip
        # Dwa rozstawy strzałek. Większe dla transportowców, mniejsze
        # dla promów. Pośrodku oś dla statków klasy Atlas.
        for x in (636,1352,1820):
            prz_pas(k*x,8270,-608,10,13504,brass if x==1352 else steel)
        for i in range(5 if not blisko else 17):
            y=2050+i*(3080 if not blisko else 776)
            for x in (636,1820):
                prz_pas(k*x,y,-604,14,136,ton)
            if i%2==0:
                prz_strzalka(k*1010,y,k,ton)
                if blisko:
                    prz_strzalka(k*1010,y-k*132,k,ton,.79)
                    prz_strzalka(k*1600,y,k,ton,.64)
            if not blisko: continue
            prz_pas(k*329,y,-604,21,183,polar)
            for z in range(5):
                x=k*(120+391*z)
                d=titan if (z+i)%4 else graphite
                prz_pas(x,y+156,-610,375,401,d)
                prz_pas(x,y-236,-610,375,314,graphite if (z+i)%3 else slab)
        if blisko:
            # Zatoki terminala – oświetlenie kończy się przed osią wlotu.
            for y in (4280,6310,7210,9240):
                prz_blok(k*1746,y,-608,471,445,8,steel,47)
                prz_blok(k*1746,y,-601,431,417,8,titan,39)
                for j in (-1,1):
                    prz_blok(k*1770,y+j*163,-598,339,13,5,signal)
                    prz_blok(k*1622,y+j*140,-598,24,58,5,strip)
    section('G  /  Linie podejścia','sygnaly','oznaczenia')


def prz_swiatla_progu(blisko):
    # Punkt orientacyjny dla dużych jednostek. Dwie belki świetlne z przerwą
    # w osi i powtórzenie sygnału na wewnętrznych ościeżach dla niskiej kamery.
    # Odczyt prędkości i odległości steruje kloszami w grze (alert).
    for k in (-1,1):
        for i in range(2):
            y=1555+i*113
            prz_pas(k*679,y,-606,1212,78,void)
            for j in range(7):
                x=k*(161+j*172)
                prz_pas(x,y,-601,146,49,alert)
                if blisko:
                    prz_pas(x,y+31,-600,122,6,brass)
        if blisko:
            # Na ścianie lampy na cokole pod strzałkami. Wszystkie okładziny
            # mieszczą się poza prześwitem portalu x = ±1920.
            prz_blok(2020*k,2200,-423,157,1290,223,titan,27)
            prz_blok(1943*k,2200,-425,28,1224,172,void,11)
            for j in range(6):
                prz_blok(1934*k,1702+j*200,-425,17,141,104,alert,6)
            for i in (-1,1):
                prz_blok(1941*k,2200,-425+81*i,29,1194,9,brass)
    section('G  /  Sygnalizacja hamowania','hamulec','oznaczenia')


def prz_konsola(blisko):
    # Nośna gródź na styku trzech kilów. Podwójne zastrzały podpierają
    # zewnętrzne pasy podejścia. Pośrodku zostaje zagłębione stanowisko
    # obsługi urządzeń nabrzeża, zakończone kabiną kontroli i pomostem.
    block(0,12247,-2122,3010,866,1085,graphite,107)
    for x in (-960,0,960):
        block(x,12672,-1993,911,144,661,titan,63)
        block(x,12730,-1868,856,89,335,technika,29)
    for z in (-2022,-1527):
        block(0,12642,z,2981,474,86,steel,38)
        block(0,12884,z+50,2792,26,12,soft)
    for k in (-1,1):
        m=aqua if k<0 else strip
        # Wiązar przestrzenny. Dwie ukośne odnogi z galeriami sprzęgają
        # nasadę z belkami pod skrajnymi pasami i dziobem pomostu.
        beam((k*154,11946,-2524),(k*1520,14661,-1038),242,porcelain,279)
        beam((k*1564,11960,-2597),(k*707,14245,-888),169,titan,182)
        block(k*420,14154,-1002,568,1715,214,steel,73)
        block(k*449,14528,-981,414,1091,131,graphite,48)
        block(k*457,15082,-946,359,51,59,vent)
        block(k*463,15108,-908,269,14,15,soft)
        block(k*2140,12797,-1581,504,2327,608,graphite,154)
        block(k*2320,12752,-1258,537,2273,389,steel,88)
        beam((k*1994,11950,-2482),(k*2222,13779,-1172),310,bone,366)
        block(k*2230,13881,-1184,475,241,197,titan,59)
        block(k*2229,14006,-1129,294,18,53,m)
        block(k*2046,13855,-962,355,1825,313,graphite,96)
        block(k*2213,13869,-842,473,1651,165,champagne,73)
        if not blisko: continue
        for z in (-1935,-1418):
            beam((k*36,12789,z),(k*1442,12789,z),51,brass,n=8)
        for t in range(6):
            x=k*(97+t*236)
            block(x,12753,-1908,22,148,540,brass,5)
            block(x,12888,-1456,42,37,90,titan)
            block(x,12908,-1430,14,11,45,soft)
        for t in range(5):
            beam((k*(689+211*t),12101+548*t,-863),
                 (k*(102+266*t),12101+548*t,-2360+298*t),68,champagne,67)
        for dx in (-183,183):
            line([(k*(1250+dx),11796,-2210),(k*(1437+dx),12953,-1751),
                  (k*(1437+dx),14570,-1089),(k*(1437+dx),14871,-1089)],68,brass,n=6)
        for j in range(4):
            block(k*1675,14320+j*188,-1234,528,50,73,steel,13)
            block(k*2230,14004,-1053+j*43,367,24,17,brass)
        for j in range(10):
            block(k*2092,13173+j*146,-690,52,79,37,steel)
            block(k*2092,13183+j*146,-651,25,48,9,m)
    section('G  /  Dźwigary molo i sterownia','dzwigary','nosne')


def prz_stawa(k,blisko):
    # Dwie stawy wskazują wejście z daleka i wyznaczają początek
    # czynnego nabrzeża. Zewnętrzny kant lądowiska jest na |x|=2034.
    m=aqua if k<0 else strip
    x=k*2190
    block(x,14064,-812,392,1597,163,steel,89)
    block(x,14273,-699,376,942,225,graphite,84)
    block(x,14231,-522,343,826,53,champagne,84)
    block(x,14205,-469,322,811,72,technika,72)
    block(x,14205,-397,330,819,43,sterownia,72)
    block(x,14205,-354,354,842,61,porcelain,80)
    block(x,14090,-318,261,477,116,titan,58)
    block(x,14058,-208,188,294,255,steel,48)
    block(x,14057,19,161,256,61,bone,37)
    block(x,14057,81,138,237,53,m,39)
    block(x,14057,134,115,197,38,brass,25)
    if blisko:
        for j in (-1,1):
            block(x+j*157,14205,-425,18,582,17,brass)
            block(x+j*54,14207,-176,19,28,165,m)
            block(x+j*106,14060,-182,56,248,202,bone,28)
            for i in range(-2,3):
                block(x+j*159,14205+i*115,-466,17,14,122,steel)
        for i in range(4):
            block(x,14742,-633+i*40,216,39,12,brass)
        block(x,14616,-326,246,41,23,soft)
        block(x,14607,-447,204,21,29,soft)
        for i in range(8):
            block(x,13566+i*121,-295,243,79,18,vent,14)
        drum(x,14057,166,19,204,brass,8,7)
        drum(x,14057,366,11,21,signal,8)
    section('G  /  Stawa '+('wlotowa' if k<0 else 'wylotowa'),
            'stawa-'+('we' if k<0 else 'wy'),'sygnaly')


def prz_kierunki(blisko):
    # Podwieszony nad jezdnią przed wylotem. Kody portów są w grze
    # wyznaczane z rzeczywistej kolejności węzłów na obwodzie.
    for d in (-1,1):
        x=d*575
        prz_blok(x,3426,1355,1110,184,402,steel,38)
        prz_blok(x,3509,1355,1090,68,386,champagne,21)
        prz_blok(x,3539,1355,1063,43,351,void,14)
        for t in (-1,1):
            beam((d*855,3569,1355+t*82),(d*958,3569,1355),29,aqua,26)
            if blisko:
                beam((d*956,3569,1355+t*82),(d*1059,3569,1355),24,soft,24)
                prz_blok(x,3554,1355+t*163,890,38,12,brass,4)
        for k in (-1,1):
            X=x+k*351
            prz_blok(X,3400,1583,107,134,168,titan,27)
            if blisko:
                prz_blok(X,3475,1580,42,18,89,brass)
                prz_blok(X,3486,1585,15,12,48,soft)
                prz_blok(X,3377,1151,173,113,36,champagne,17)
                prz_blok(X,3377,1132,133,77,9,soft)
    section('G  /  Drogowskaz rozjazdu','drogowskaz','oznaczenia')


def zestaw_przelotow_tn():
    for detal in (True,False):
        station('Przelot'+('' if detal else '-LOD'),'Brama  /  Węzeł promieniowy')
        prz_poklad(detal)
        prz_swiatla_progu(detal)
        prz_konsola(detal)
        prz_stawa(-1,detal)
        prz_stawa(1,detal)
        prz_kierunki(detal)
        for i,y in enumerate((3400,5620,7900,10120)):
            prz_wrega(y,i,detal)
        for i,y in enumerate((4510,9010)):
            prz_kopula(y,i,detal)
        for k in (-1,1):
            prz_blok(k*1120,6760,1844,151,2480,158,champagne,21)
            if detal:
                prz_blok(k*1120,6760,1760,94,2320,26,void)
                for i in range(12):
                    prz_blok(k*1120,5758+i*180,1744,65,125,17,soft)
                for j in (-1,1):
                    beam((k*(1120+j*46),5505,1945),(k*(1120+j*46),7950,1945),45,brass,n=6)
            else:
                prz_blok(k*1120,6760,1760,35,2120,9,soft)
        section('G  /  Belki placu odpraw','przewiazki','nosne')
