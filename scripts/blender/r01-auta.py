"""Ruch uliczny Terra Novy. Metry od środka rzutu auta, przód +X, nawierzchnia Z=0.
Kody COLOR_0.a z r01-warsztat.py: lakier .11, szyby .35, tył .70,
przód .81, tablice i informacja pasażerska .89. Koła mieszczą się w 2,46 m.
"""


def zestaw_aut_tn():
    def aut_poszycie(m, *poziomy):
        # Przekroje o niezależnie profilowanym zwisie nosa i rufy.
        v = []
        for z, tyl, przod, b, ct, cp, cy in poziomy:
            v.extend([(tyl+ct,-b,z), (przod-cp,-b,z), (przod,-b+cy,z),
                      (przod,b-cy,z), (przod-cp,b,z), (tyl+ct,b,z),
                      (tyl,b-cy,z), (tyl,-b+cy,z)])
        f = [tuple(reversed(range(8))), tuple(range(len(v)-8,len(v)))]
        for j in range(0,len(v)-8,8):
            for i in range(8):
                a, b = j+i, j+(i+1)%8
                f.append((a,b,b+8,a+8))
        emit(v,f,m)

    def aut_podwozie(d, h, osie, r, swiatla, grubosc):
        aut_poszycie(signal,
            (.26,-d+.33,d-.39,1.027,.32,.49,.33),
            (.64,-d+.044,d-.049,1.131,.27,.30,.34),
            (h,-d+.063,d-.082,1.157,.28,.31,.32))
        for s in (-1,1):
            # Płaszczyzna styku ośmiobocznej opony jest na Z=0.
            for x in osie:
                beam((x,s*.91,r),(x,s*1.186,r),2*r,void,n=8)
                obrecz = [(x+s*.63*r*cos(i*pi/4),s*1.176,r-.63*r*sin(i*pi/4))
                          for i in range(8)]
                obrecz.append((x,1.23*s,r))
                emit(obrecz,[tuple(reversed(range(8)))]+
                     [(i,(i+1)%8,8) for i in range(8)],champagne)
            # Klosze zawijają się na bok i pozostają czytelne na zakręcie.
            for k, m in ((1,strip),(-1,alert)):
                p = [(k*x,s*y) for x,y in ((d-.132,.267),(d,.361),(d,.886),
                                            (d-.28,1.147),(d-.35,1.008))]
                if k*s < 0:
                    p.reverse()
                hull(p,[(swiatla,1,1,0,0),(swiatla+grubosc,1,1,0,0)],m)

    station('Taksowka','Taksówka panoramiczna')
    aut_podwozie(3,1.09,(-1.921,1.916),.433,.816,.169)
    # Długa maska przechodzi w panoramiczną kabinę ze zwężonym dachem.
    aut_poszycie(porcelain,
        (1.055,-2.945,2.935,1.176,.287,.322,.34),
        (1.151,-2.85,2.819,1.146,.295,.393,.29))
    aut_poszycie(glazing,
        (1.127,-2.646,2.602,1.102,.555,.471,.304),
        (1.642,-2.113,1.718,1.094,.413,.466,.342),
        (1.895,-1.653,1.181,.946,.468,.321,.333))
    aut_poszycie(porcelain,
        (1.862,-1.758,1.306,.997,.478,.318,.35),
        (1.963,-1.598,1.191,.894,.363,.408,.34))
    for s in (-1,1):
        beam((-.405,s*1.101,1.13),(-.239,s*.967,1.882),.119,champagne,.124)
    block(2.917,0,.574,.091,1.213,.162,graphite)
    block(-.163,0,1.948,.536,.993,.062,brass)
    hull([(-1,-1),(1,-1),(1,1),(-1,1)],
         [(1.996,.229,.464,-.163,0),(2.13,.141,.405,-.213,0)],enamel)
    section('TN  /  Taksówka','pojazd','pojazd')

    station('Kurier','Kurier miejski')
    aut_podwozie(4.56,1.154,(-3.018,3.114),.495,.781,.236)
    # Chłodnia ma wysoki tył, grzbiet z białej ceramiki i dwuskrzydłowy właz.
    aut_poszycie(signal,
        (1.121,-4.485,1.113,1.143,.211,.326,.22),
        (2.585,-4.443,.917,1.123,.186,.648,.24))
    aut_poszycie(porcelain,
        (2.545,-4.471,.957,1.164,.242,.646,.257),
        (2.75,-4.309,.621,.984,.257,.494,.277))
    for s in (-1,1):
        block(-1.759,s*1.143,1.239,4.935,.069,.118,porcelain)
    beam((-4.48,0,1.11),(-4.443,0,2.559),.058,graphite,.099)
    aut_poszycie(glazing,
        (1.13,.734,4.366,1.129,.228,.494,.396),
        (1.838,.798,3.847,1.107,.344,.447,.331),
        (2.181,.814,3.364,.983,.306,.474,.302))
    aut_poszycie(porcelain,
        (2.143,.788,3.481,1.037,.31,.477,.317),
        (2.299,.784,3.244,.95,.314,.53,.299))
    section('TN  /  Kurier','pojazd','pojazd')

    station('Omnibus','Omnibus linii miejskiej')
    aut_podwozie(5.61,1.193,(-3.614,3.366),.529,.816,.262)
    aut_poszycie(glazing,
        (1.167,-5.491,5.504,1.122,.318,.345,.33),
        (2.402,-5.487,5.342,1.133,.399,.342,.342),
        (2.941,-5.269,5.011,1.055,.474,.341,.323))
    aut_poszycie(porcelain,
        (1.141,-5.564,5.547,1.176,.336,.347,.34),
        (1.233,-5.529,5.52,1.159,.328,.36,.34))
    aut_poszycie(porcelain,
        (2.895,-5.371,5.132,1.126,.454,.486,.396),
        (3.085,-5.146,4.967,1.045,.476,.547,.426))
    # Górne świetliki rozdziela żebro w osi ładowania indukcyjnego.
    aut_poszycie(glazing,
        (3.066,-4.634,4.356,.785,.438,.413,.336),
        (3.157,-4.464,4.133,.694,.443,.419,.319))
    block(-.108,0,3.076,.221,1.591,.104,champagne)
    # Przystanki przy prawym poboczu. Dwa portale, próg i sygnalizacja wejścia.
    for x,w in ((-.62,1.553),(4.554,1.054)):
        block(x,-1.128,.311,w,.133,2.344,glazing)
        block(x,-1.187,.319,.066,.059,2.353,champagne)
        block(x,-1.151,2.624,w,.114,.111,enamel)
        block(x,-1.166,.259,w,.112,.082,porcelain)
    for x in (-3.287,-.62,2.636):
        block(x,1.104,1.205,.108,.103,1.715,champagne)
    for x in (-3.287,2.636):
        block(x,-1.104,1.205,.108,.103,1.715,champagne)
    # Tablica nad szybą kierowcy, z odrębnym polem numeru linii.
    block(5.235,0,2.463,.222,1.505,.294,void)
    block(5.344,-.197,2.538,.042,.882,.135,enamel)
    block(5.344,.491,2.524,.044,.238,.166,enamel)
    block(5.533,0,.542,.116,1.357,.179,graphite)
    section('TN  /  Omnibus','pojazd','pojazd')

    # Sygnały stoją na chodniku prawostronnego pasa. Dwie kasety wiszą
    # nad jezdnią. Szkła mają trzy osobne kody do fazy świateł w grze.
    station('Sygnal','Sygnalizacja arterii')
    block(0,0,0,1.08,1.18,.37,titan,.23)
    block(0,0,.37,.87,.96,.16,brass,.16)
    block(0,0,.53,.69,.78,1.09,graphite,.14)
    block(0,0,1.62,.49,.58,5.63,porcelain,.088)
    for k in (-1,1):
        block(k*.25,0,1.65,.042,.26,4.71,titan)
        block(k*.277,0,1.82,.031,.067,3.8,brass)
    beam((0,0,4.77),(0,1.2,6.37),.42,porcelain,.48)
    beam((0,1.2,6.37),(0,3.28,7.16),.42,porcelain,.48)
    beam((0,1.38,6.6),(0,2.4,7.05),.195,brass,.455)
    block(0,7.894,7.066,.56,16.9,.352,porcelain,.106)
    block(0,7.894,7.416,.409,16.78,.09,champagne,.071)
    block(0,7.894,7.503,.393,16.69,.035,brass)
    for y in (6.42,14.25):
        for k in (-1,1):
            block(0,y+.87*k,6.635,.19,.199,.465,titan)
        block(0,y,5.949,.576,2.581,.862,brass,.126)
        for k in (-1,1):
            block(k*.273,y,5.97,.106,2.49,.773,void,.046)
            block(k*.358,y,6.69,.399,2.56,.087,steel,.033)
            for i,typ in enumerate((alert,strip,aqua)):
                yc=y+k*(i-1)*.774
                beam((k*.318,yc,6.33),(k*.411,yc,6.33),.625,graphite,None,10)
                beam((k*.399,yc,6.33),(k*.451,yc,6.33),.471,typ,None,10)
    # Powtórzenie przy słupie dla pierwszych pojazdów w kolejce.
    block(-.31,-.02,2.586,.329,.692,1.416,graphite,.075)
    for i,typ in enumerate((alert,strip,aqua)):
        beam((-.48,-.02,3.762-i*.453),(-.56,-.02,3.762-i*.453),.322,typ,None,8)
    section('TN  /  Sygnalizacja arterii','sygnal','ulica')
