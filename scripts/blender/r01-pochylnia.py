"""Pochylnia remontowa TN-L. +X wzdłuż kanału, +Y w głąb stoczni.
Wysokości i odległości w metrach. Kadłub ze sceny gry jest niezależny od doku.
Oś statku (0,2890,-331), dziób zwrócony do kanału. Podparcie pod stępką
kończy się na Z=-468. Hak wisi nad wolnym polem manewrowym.
"""


def poch21_luk(y,n):
    # Proste nogi, łuki ćwiartkowe i krótki klucz na zwieńczeniu.
    p = [(74,y,-633,1,0)]
    for i in range(n+1):
        a = i*pi/(2*n)
        p.append((74,y,32,cos(a),sin(a)))
    return p+[(-x,y,z,-u,v) for x,y,z,u,v in reversed(p)]


def poch21_obrecz(os,profil,m):
    """Przekrój radialny po torze wręgi, od prawej stopy ku lewej."""
    n = len(profil)
    if sum(a*d-c*b for (a,b),(c,d) in zip(profil,profil[1:]+profil[:1]))<0:
        profil = profil[::-1]
    # Przy posadzce krótsze żebra wejściowe otwierają widok na burtę
    # frachtowca podczas przelotu wzdłuż kanału.
    v = [(x+u*r,y+t*(1-.48*u**6 if t>0 and y<3000 else 1),z+w*r)
         for x,y,z,u,w in os for r,t in profil]
    f = [tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))]
    for j in range(0,len(v)-n,n):
        for i in range(n):
            a,b = j+i,j+(i+1)%n
            f.append((a,b,b+n,a+n))
    emit(v,f,m)


def poch21_pas(os,r0,r1,y0,y1,m):
    poch21_obrecz(os,[(r0,y0),(r1,y0),(r1,y1),(r0,y1)],m)


def poch21_portal(y,przod,daleko):
    n = (5 if przod else 4) if daleko else (9 if przod else 7)
    os = poch21_luk(y,n)
    g = 326 if przod else 254
    if daleko:
        poch21_pas(os,548,741,-21,g,porcelain)
        poch21_pas(os,511,601,-42,66,brass)
        poch21_pas(os,514,545,-56,121,strip)
        if przod:
            poch21_pas(os,521,703,g-10,g+135,titan)
            poch21_pas(os,508,535,g+18,g+78,soft)
            block(0,y+94,750,186,218,49,steel)
            block(0,y-18,743,101,21,17,strip)
        return
    # Obramowanie w kilku planach. Wewnętrzny rowek ze świetlnym łukiem,
    # ceramiczne płyty licowe i drugie żebro z przesłoniętą listwą opraw.
    poch21_pas(os,544,718,0,g,titan)
    poch21_obrecz(os,[(590,-18),(699,-18),(736,7),(743,g-31),
                      (698,g+11),(600,g+11)],champagne)
    poch21_pas(os,507,635,-35,71,graphite)
    poch21_pas(os,499,568,-47,59,brass)
    poch21_pas(os,508,537,-58,78,strip)
    poch21_pas(os,494,552,123,184,graphite)
    poch21_pas(os,488,508,142,171,soft)
    poch21_pas(os,523,697,g-19,g+118,titan)
    poch21_pas(os,514,627,g+89,g+140,bone)
    poch21_pas(os,503,547,g+15,g+69,strip if przod else brass)
    if not przod:
        return
    # Osobne klińce i nawiasy metalowych okuć oddzielone przy zwornikach.
    for a,b in zip(os[1:-2],os[2:-1]):
        def punkt(t):
            return tuple(k+(l-k)*t for k,l in zip(a,b))
        poch21_obrecz([punkt(.016),punkt(.984)],
                      [(590,-16),(604,-43),(695,-43),(724,-8),(720,39),(590,39)],porcelain)
        # Odbłyśnik i oprawa na wewnętrznej powierzchni łuku.
        poch21_pas([punkt(.12),punkt(.88)],522,572,224,310,graphite)
        poch21_pas([punkt(.23),punkt(.77)],517,527,236,295,strip)
    for s in (-1,1):
        for j in range(4):
            z = -628+j*165
            k = [(s*74,y,h,s,0) for h in (z,z+161)]
            poch21_pas(k if s>0 else k[::-1],591,715,-41,39,porcelain)
    block(0,y+94,750,186,218,49,steel,28)
    block(0,y-23,736,148,37,38,brass,11)
    block(0,y-43,744,96,11,22,strip)


def poch21_posadzka(daleko):
    # Kanał zasila stępki od dołu. Po bokach są pełnowymiarowe tory
    # transportowe, z progiem cofniętym pod wejście do doku.
    block(0,4895,-861,1868,6080,227,titan,165)
    block(0,4066,-643,1350,4407,57,slab)
    block(0,4014,-598,423,4244,24,graphite)
    for s in (-1,1):
        block(s*732,3878,-652,375,3926,153,steel,58 if not daleko else 0)
        block(s*745,3951,-514,353,3408,46,champagne)
        block(s*487,3784,-588,11,3734,8,soft)
        if daleko:
            continue
        block(s*733,3872,-495,330,3721,17,slab)
        block(s*253,3884,-588,66,3950,8,steel)
        block(s*281,3860,-582,6,3867,5,brass)
        block(s*879,3883,-650,63,3652,143,graphite)
        for i in range(10):
            y = 2166+i*360
            block(s*390,y,-587,156,325,8,titan)
            block(s*494,y,-585,22,141,7,strip if i%2 else soft)
            block(s*644,y,-483,174,42,12,graphite)
            block(s*643,y,-471,105,19,5,signal)
            block(s*899,y,-521,54,170,41,vent)
        for j in range(5):
            beam((s*319,1925+j*35,-582),(s*397,1925+j*35+15,-582),9,signal,11)
        block(s*407,1868,-734,548,32,63,graphite,12)
        block(s*407,1855,-721,307,9,21,strip)
        for j in range(3):
            block(s*(287+112*j),1870,-642,78,31,16,aqua)


def poch21_loze(daleko):
    block(0,2884,-595,298,1814,81,graphite,41 if not daleko else 0)
    for s in (-1,1):
        block(s*76,2894,-518,56,1560,50,steel)
        block(s*108,2894,-509,14,1505,26,strip)
        if daleko:
            continue
        block(s*132,2907,-551,59,1761,34,patina,11)
        for j in range(5):
            y = 2230+j*331
            block(s*142,y,-549,78,132,52,graphite,19)
            block(s*142,y,-505,73,125,20,signal)
            block(s*141,y,-490,47,63,15,steel)
            block(s*174,y-17,-505,15,31,12,strip)


def poch21_kabina(s,daleko):
    # Śluzy strzegą kładki pomiędzy dolnym pomostem a sterownią.
    x = s*772
    block(x,2077,-654,312,365,656,graphite,48)
    if daleko:
        block(x,2066,-350,285,372,252,technika)
        block(x,2066,-98,292,378,60,sterownia)
        block(x,2081,-38,312,394,66,porcelain)
        block(x,2053,-350,308,388,42,champagne)
        for t in (-1,1):
            block(x+t*91,1886,-550,34,32,183,aqua)
        block(x,1874,-98,156,32,17,soft)
        return
    roundbox(x,2093,-591,315,416,239,titan,75,3)
    roundbox(x,2081,-357,307,428,60,champagne,90,3)
    # Trzon śluzy z okładziną i jeden pas szyb operatora pod okapem.
    roundbox(x,2073,-300,272,407,192,technika,89,3)
    roundbox(x,2071,-108,284,419,52,sterownia,91,3)
    for z in (-254,-124):
        roundbox(x,2079,z,293,432,18,brass if z==-124 else bone,91,2)
    roundbox(x,2090,-57,314,451,68,porcelain,95,3)
    roundbox(x,2108,8,294,436,31,steel,94,2)
    block(x,1899,33,151,73,22,vent,14)
    block(x,1887,-469,134,40,83,graphite,14)
    block(x,1869,-448,78,32,25,soft)
    for j in (-1,1):
        block(x+j*92,1874,-554,38,41,183,brass,9)
        block(x+j*92,1860,-540,21,18,156,aqua)
        block(x+j*78,1883,-291,11,29,165,champagne)
    # Sąsiednie filary różnią się osprzętem, więc rząd doków nie powtarza jednej kratki.
    if s < 0:
        tek_zaluzja(x,1869,-236,120,84,-1,5)
    else:
        tek_szafa(x,1870,-240,124,94,-1,3)
        for k in (-1,1):
            tek_rura([(x+k*50,1864,-240),(x+k*50,1850,-262),(x+k*50,1850,-330),(x+k*50,1872,-352)],7,brass if k < 0 else steel,(1,),6)
    block(x,1874,-91,117,41,13,soft)
    for i in (-1,1):
        beam((x+i*72,1904,-353),(x+i*72,1982,-550),23,champagne)
    # Pion przesiadkowy i oświetlenie skierowane na burty.
    x = s*616
    block(x,2124,-534,86,207,398,graphite,27)
    block(x-s*46,2124,-511,14,184,327,vent)
    block(x-s*55,2124,-362,11,197,20,champagne)
    for z in (-448,-275):
        block(x-s*73,2119,z,56,171,24,steel)
        block(x-s*98,2119,z+5,23,133,11,strip)


def poch21_estakada(s,daleko):
    # Wózki pracują na torach w osiach +/-620 m. Ażurowe boki odsłaniają
    # statek z sąsiedniego pasa ruchu i z kamer dochodzących pod kątem.
    x = s*620
    block(x,4040,58,139,4070,70,titan)
    block(x,4050,123,72,3930,22,champagne)
    block(s*698,4846,-645,308,628,713,graphite,65 if not daleko else 0)
    if daleko:
        block(s*881,4840,-406,70,72,318,aqua)
        block(s*546,4100,66,39,3810,25,soft)
        for y in (2195,4420,5260):
            beam((s*824,y+98,-485),(s*680,y,81),67,titan,101)
        return
    block(s*540,4087,66,33,3902,45,brass)
    block(s*523,4099,68,14,3868,17,soft)
    block(s*717,4846,32,347,541,69,champagne,35)
    block(s*844,4843,-470,69,315,470,steel,28)
    block(s*878,4868,-419,21,192,343,technika_c)
    block(s*886,4898,-376,18,24,226,aqua)
    for y in (2195,4420,5260):
        beam((s*824,y+98,-485),(s*680,y,81),67,titan,101)
        beam((s*797,y+93,-433),(s*661,y,69),26,brass,77)
    for y in (2770,3330,3890,5390):
        block(s*634,y,41,151,87,32,graphite)
        block(s*584,y,33,63,59,12,strip)
    # Balustrady i stopki oświetlenia górnego chodnika.
    for z in (-454,-442):
        block(s*858,3544,z,6,1882,5,signal)
    for j in range(10):
        y = 2625+j*204
        block(s*858,y,-483,8,7,51,steel)
        if j%3==0:
            block(s*858,y,-434,17,19,17,soft)
    for i in range(4):
        y = 2622+i*488
        block(s*616,y,-485,87,239,29,graphite)
        block(s*581,y,-464,37,177,23,signal)
        block(s*564,y,-460,15,139,8,strip)


def poch21_most(y,daleko):
    # Bramy jezdne. Koła mają wspólną szynę, a odbojnik zabiera skok
    # tłumienia przed dojazdem pod rozszerzone okucie przedniego łuku.
    for s in (-1,1):
        block(s*607,y,141,136,438,83,signal,19 if not daleko else 0)
        block(s*553,y,212,136,266,153,signal,23 if not daleko else 0)
        if daleko:
            continue
        block(s*544,y,350,144,272,33,graphite,26)
        for t in (-1,1):
            q = y+t*142
            block(s*616,q,133,145,131,49,steel,12)
            beam((s*534,q,166),(s*699,q,166),71,graphite,n=8)
            beam((s*522,q,166),(s*708,q,166),38,brass,n=6)
            beam((s*625,q,190),(s*547,y+t*91,329),31,graphite,46)
            beam((s*625,q+t*22,207),(s*557,y+t*132,298),18,signal)
            block(s*558,y+t*132,256,86,20,78,titan,9)
            block(s*558,y+t*144,270,61,7,22,strip)
        block(s*546,y,382,82,141,28,signal)
        block(s*546,y,410,21,31,34,alert)
    # Most dwudźwigarowy z kratownicą Warrena i ciemnym torem wyciągarki.
    for t in (-1,1):
        q = y+t*81
        for z in (204,327):
            block(0,q,z,1128,71,38,signal)
        for i in range(-5,5):
            a,b = (223,342) if i%2 else (342,223)
            beam((i*102,q,a),((i+1)*102,q,b),22,signal,19)
        if daleko:
            continue
        block(0,q,193,1015,58,14,graphite)
        block(0,q,364,1067,44,13,steel)
        block(0,q+t*43,351,1006,25,11,graphite)
        block(0,q+t*46,392,1018,5,5,signal)
        for i in range(-4,5):
            x = i*108
            block(x,q+t*44,356,6,6,39,signal)
            if i%2==0:
                block(x,q,186,68,36,11,strip)
                block(x,q+t*36,212,58,7,11,graphite)
    # Wysięgnik z przeszkloną kabiną operatora od strony wejścia.
    x = 357
    block(x,y-148,150,151,127,81,sterownia,24 if not daleko else 0)
    if not daleko:
        block(x,y-142,135,174,157,24,graphite,24)
        block(x,y-157,222,188,144,25,signal,22)
        block(x,y-220,154,144,18,11,brass)
        block(x,y-219,213,122,16,13,porcelain)
        for s in (-1,1):
            block(x+s*37,y-210,160,6,12,58,champagne)
            beam((x+s*53,y-110,268),(x+s*46,y-184,235),15,signal)
            block(x+s*51,y-188,129,31,23,13,polar)


def poch21_wciagarka(y,daleko):
    x = -65
    block(x,y,348,257,253,86,signal,27 if not daleko else 0)
    block(x,y,311,135,138,67,graphite)
    if not daleko:
        block(x,y,430,197,186,31,steel,23)
        block(x,y,454,156,132,27,signal,14)
        block(x,y-126,366,187,13,39,graphite)
        for i in range(-3,4):
            beam((x+22*i-6,y-135,367),(x+22*i+6,y-135,403),9,brass)
        for s in (-1,1):
            beam((x+s*72,y-97,384),(x+s*72,y+97,384),92,titan,n=8)
            beam((x+s*72,y-109,384),(x+s*72,y+106,384),58,brass,n=8)
    for s in (-1,1):
        for t in ((0,) if daleko else (-1,1)):
            beam((x+s*56,y+t*31,327),(x+s*41,y+t*25,101),8 if daleko else 5,steel)
    # Zblocze z kołami widocznymi w rzucie na kanał, odkuwany hak i zapadka.
    block(x,y,65,136,79,61,signal,11 if not daleko else 0)
    profil = [(-19,78),(19,78),(18,43),(-8,23),(-11,6),(-2,-6),
              (15,-4),(26,16),(40,30),(44,12),(37,-12),
              (18,-30),(-7,-33),(-30,-18),(-39,8),(-34,28),(-16,49)]
    tarcza_xz([(x+u,z) for u,z in profil],y+19,38,signal)
    if not daleko:
        block(x,y,55,63,63,23,graphite,9)
        for s in (-1,1):
            cyl_y(x+s*40,y,99,23,83,titan,10)
            cyl_y(x+s*40,y,99,14,91,brass,8)
            cyl_y(x+s*40,y,99,7,95,soft,6)
        beam((x+11,y,54),(x+34,y,17),9,steel)
        block(x,y-40,74,22,12,11,soft)


def poch21_zaplecze(daleko):
    # W głębi zamknięta śluza i galeria nad komorą prób. Z góry widać
    # cofnięte piętro obsługi z rozdzielnią i parą wymienników.
    block(0,6991,-687,1730,1810,1016,graphite,204)
    block(0,6926,305,1580,1397,93,technika,171 if not daleko else 0)
    block(0,6926,398,1588,1405,36,sterownia,173 if not daleko else 0)
    block(0,6926,434,1627,1447,47,champagne,189 if not daleko else 0)
    # Ciemne pole dachu: z daleka wielka kremowa płyta wyglądała jak niedokończona.
    block(0,6926,481,1420,1240,5,slab,150 if not daleko else 0)
    for s in (-1,1):
        block(s*430,6926,486,300,900,14,titan,40 if not daleko else 0)
    block(0,6090,-527,1095,108,794,titan)
    block(0,6008,195,1148,142,88,porcelain)
    for s in (-1,1):
        block(s*574,6031,-603,137,193,882,bone)
        block(s*518,5938,-546,27,29,681,soft)
        if daleko:
            continue
        x = s*450
        block(s*255,6028,-542,479,44,718,steel,21)
        block(s*14,5996,-528,11,44,687,soft)
        for i in range(8):
            block(s*251,6004,-497+i*84,420,17,21,graphite)
        block(x,6955,476,493,863,43,titan,66)
        for j in range(-3,4):
            block(x,6955+j*101,511,394,59,21,vent)
        block(s*717,6197,-547,251,477,873,technika,51)
        for z in (-511,-193,51,279):
            block(s*722,6197,z,291,525,39,champagne,57)
        for i in range(4):
            block(s*844,6418+i*359,-585,98,179,899,steel,22)
    # Od kosmosu widać galerię obsługi rozdzielaczy i pionowe szyby
    # podwieszone między komorą prób a wymiennikami na krawędzi ringu.
    block(0,7913,-122,1288,116,295,vent)
    block(0,7941,72,1250,92,96,technika)
    block(0,7944,168,1250,92,40,sterownia)
    block(0,7968,207,1321,191,46,porcelain,19)
    block(0,8001,52,1347,197,54,steel)
    block(0,8101,71,1229,9,15,soft)
    block(0,7981,-426,1297,248,134,titan,27)
    for s in (-1,1):
        block(s*658,7826,-598,212,518,791,titan,52)
        block(s*648,7996,-138,104,132,463,champagne)
        block(s*650,8071,-33,45,28,193,strip)
        beam((s*396,8014,-516),(s*648,8035,-102),94,bone,119)
        if daleko: continue
        for j in range(3):
            x=s*(95+115*j)
            line([(x,7897,-156),(x,8047,-278),(x,8047,-505),(x,8165,-697)],
                 67,titan if j==1 else brass,n=6)
            block(x,8047,-481,97,96,39,steel,28)
        for j in range(5):
            block(s*(62+109*j),7999,91,16,63,131,brass)
        for h in range(4):
            block(s*673,8084,-521+h*80,89,52,42,vent)
        block(s*561,8149,-165,57,38,86,brass,14)
        block(s*561,8174,-143,28,17,42,soft)
    if not daleko:
        block(0,8047,-291,1186,236,37,graphite,14)
        for j in range(6):
            block(0,7979,-176+j*38,940,74,16,steel)
        for j in range(-4,5):
            block(j*124,8168,-289,47,19,15,soft)
        block(0,5964,114,986,134,58,technika_c,15)
        block(0,5963,172,992,138,37,sterownia,15)
        block(0,5894,121,904,21,14,strip)
        for j in range(-5,6):
            block(j*84,5897,134,7,22,36,brass)
        roundbox(0,6886,471,310,768,86,technika_c,133,2)
        roundbox(0,6886,554,337,787,29,porcelain,149,2)
        block(0,6825,580,164,436,8,vent)


def zestaw_pochylni_tn():
    for daleko in (False,True):
        station('Pochylnia-LOD' if daleko else 'Pochylnia','Terra Nova / Pochylnia remontowa')
        poch21_posadzka(daleko)
        section('Pochylnia / Nabrzeże i pomosty','pomost','nosne')
        poch21_loze(daleko)
        section('Pochylnia / Łoże podstępkowe','loze','nosne')
        poch21_portal(1990,True,daleko)
        section('Pochylnia / Zewnętrzna wręga i okucia','portal','nosne')
        poch21_portal(4610,False,daleko)
        section('Pochylnia / Wewnętrzna wręga','rama','nosne')
        for s in (-1,1):
            bok = 'a' if s<0 else 'b'
            poch21_kabina(s,daleko)
            section('Pochylnia / Śluza i kabina '+bok,'kabina-'+bok,'galeria')
            poch21_estakada(s,daleko)
            section('Pochylnia / Tor i kładka '+bok,'tor-'+bok,'nosne')
        poch21_most(3090,daleko)
        section('Pochylnia / Suwnica jezdna','suwnica','dzwig')
        poch21_wciagarka(3090,daleko)
        section('Pochylnia / Wciągarka i hak','hak','dzwig')
        poch21_zaplecze(daleko)
        section('Pochylnia / Śluza ciśnieniowa','sluza','zabudowa')
