"""Mars. Lekkie dopalacze zespolone i podwójne ciężkie silniki bombowca."""

from math import cos, sin, tau

from stocznia import (
    belka, box, bryla, cyl, grupa, sekcje, wyciagnij,
)


DZIAL = '05 • Napęd'


def _obrot(y, profil, mat, b, kat=0, luk=tau, n=48):
    """Pełny pierścień lub zamknięta łopatka wokół osi X, profil (x, r)."""
    m = len(profil)
    vs, fs = [], []
    for i in range(n if luk == tau else n+1):
        a = kat + (i/n - .5)*luk
        vs.extend((x, y+r*cos(a), r*sin(a)) for x,r in profil)
    for i in range(n):
        u, v = i*m, ((i+1)*m) % len(vs)
        for j in range(m):
            k = (j+1) % m
            fs.append((u+j, u+k, v+k, v+j))
    if luk != tau:
        fs.extend((tuple(reversed(range(m))),tuple(range(n*m, (n+1)*m))))
    bryla(vs,fs,mat,b)


def _dysza(y, r, nazwa, ciezka=False):
    """Kielich otwarty od X=0. Przesłony osłaniają dwa zagłębione pierścienie."""
    grupa(DZIAL,'Dysza • '+nazwa,(0,y,0))

    def obrecz(profil, mat, a=0, luk=tau, n=48, faza=.16):
        _obrot(y, [(x*r,d*r) for x,d in profil], mat, faza, a, luk, n)

    def os(x0,x1,d,m,d1=None):
        cyl((x0+x1)*r/2,y,0,d*r,(x1-x0)*r,m,36,'X',.31,
            d1*r if d1 is not None else None)

    os(.87,1.84,.93,'grafit',.83)
    os(.73,.92,.89,'stal')
    os(.64,.77,.78,'wnetrze')
    os(.58,.68,.67,'szew')
    os(.39,.61,.22,'tytan',.28)
    os(.35,.41,.19,'stal')
    os(.32,.37,.14,'dysza')
    obrecz([(.03,.81),(.59,.62),(.78,.68),(.78,.88),(.16,.97)],'wnetrze')
    obrecz([(.017,.79),(.08,.76),(.105,.95),(.036,.96),(.017,.93)],'tytan')
    obrecz([(.025,.81),(.51,.605),(.57,.63),(.05,.84)],'stal')
    obrecz([(.48,.35),(.64,.35),(.64,.4),(.48,.4)],'tytan')
    obrecz([(.52,.61),(.61,.61),(.61,.65),(.52,.65)],'lod')
    # Na ciężkiej jednostce widać sześć szerokich sekcji i dwanaście
    # listew. W lekkiej dwanaście węższych segmentów otacza rdzeń.
    ile = 6 if ciezka else 12
    for i in range(ile):
        a = tau*i/ile
        obrecz([(.49,.413),(.61,.413),(.61,.584),(.49,.584)],
               'dysza',a,.907*tau/ile,6 if ciezka else 3,.07)
        obrecz([(.47,.253),(.61,.253),(.61,.329),(.47,.329)],
               'lod',a+tau/(2*ile),.88*tau/ile,6 if ciezka else 3,.07)
        t = a+tau/(2*ile)
        belka((.455*r,y+.38*r*cos(t),.38*r*sin(t)),
              (.54*r,y+.66*r*cos(t),.66*r*sin(t)),.017*r,'tytan',6)
    for i in range(12):
        a = tau*i/12
        obrecz([(.02,.84),(.11,.83),(.66,.8),(.65,.94),(.13,1),(.02,.96)],
               'ciemny' if i%3==0 else 'stal',a,.494,4,.19)
        obrecz([(.065,.94),(.44,.9),(.41,.999),(.095,1.012)],
               'grafit',a,.393,3,.14)
        obrecz([(.07,.754),(.51,.59),(.57,.63),(.11,.796)],
               'tytan' if i%3==0 else 'grafit',a,.45,3,.12)
        cyl(.69, y+.869*r*cos(a),.869*r*sin(a),.023*r,1.38,'nikiel',6,'X',.075)
    if not ciezka:
        obrecz([(.56,.86),(.64,.85),(.69,1),(.6,1.03)],'nikiel')
        os(.79,.88,1.046,'tytan')
        os(.94,1.08,1.11,'stal')
        os(1.02,1.07,1.15,'tytan')
        os(1.12,1.26,1.03,'wnetrze')
        os(1.23,1.29,1.075,'grafit')


def _profil(x0,x1,przekroj,mat,b=.65,koniec=None):
    if koniec is None:
        koniec = przekroj
    wyciagnij([(x0,y,z) for y,z in przekroj],[(x1,y,z) for y,z in koniec],mat,b)


def _odbicie(poczatek):
    """Odbicie wszystkich części danej gondoli, z zachowaniem zwrotu ścian."""
    for nr in range(poczatek,len(sekcje)):
        dzial,nazwa,(x,y,z),czesci = sekcje[nr]
        for j,(vs,fs,m,b) in enumerate(czesci):
            czesci[j] = ([(u,-v,h) for u,v,h in vs],
                         [tuple(reversed(f)) for f in fs],m,b)
        sekcje[nr] = dzial,nazwa,(x,-y,z),czesci


def _dopalacz(k):
    _dysza(50,33,k)
    grupa(DZIAL,'Obejma dopalacza • '+k,(71,50,0))
    # Obie połowy osłony schodzą po skosie ku burcie, zostawiając
    # odsłonięty rowek i tłoczysko w zewnętrznym policzku.
    przekroj = [(14,-25),(26,-37),(66,-37),(86,-18),(86,18),
                (66,37),(26,37),(14,25)]
    _profil(51,120,przekroj,'wnetrze',1.18)
    for s in (-1,1):
        p = [(15,19),(30,26),(63,26),(82,11),(88,14),
             (88,22),(68,41),(28,41),(15,30)]
        _profil(44,100,[(y,s*z) for y,z in p],'pancerz',.86)
        # Klapa z podwójnym przetłoczeniem. Końce żeber chowają się
        # w pancerzu kadłuba zaraz za wręgą.
        box(67,49,41*s,39,33,2.1,'grafit',.37,3)
        box(67,49,42*s,36,30,2.3,'szary',.41,2)
        for x in (54,59,64):
            box(x,50,43.25*s,2.4,22,1.2,'tytan',.18)
        box(77,49,43.2*s,5.5,26,1.3,'ciemny',.16,1)
        box(77,49,43.82*s,3.8,20,.78,'czerwien',.11)
        # Wsporniki wyrastają z płaszcza na skosie, profil w przekroju YZ.
        for x,w in ((49,5),(75,6)):
            _profil(x,x+w,[(y,s*z) for y,z in ((66,39),(69,42),(88,24),(85,20))],
                    'tytan',.41)
        for y in (22,78):
            belka((32,y,s*20),(56,y,s*20),3.2,'tytan',10)
            cyl(43,y,s*20,4.2,5,'grafit',10,'X')
            cyl(38,y,s*20,3.7,3,'nikiel',10,'X')
    box(66,86,0,45,6,24,'grafit',.55,3)
    for z in (-6,6):
        belka((40,89,z),(86,89,z),2.29,'tytan',10)
        for x in (47,73):
            cyl(x,89,z,3.13,3.8,'stal',10,'X')
    for x in (44,81):
        box(x,87,0,6,9,23,'pancerz',.64,1.3)
    box(61,89,0,23,3,4,'wnetrze',.34)
    for x in (55,60,65):
        box(x,90.71,0,2.8,1.27,1.85,'led',.16)


def mysliwiec():
    grupa(DZIAL,'Most dopalaczy',(74,0,0))
    _profil(41,118,[(-24,-19),(-14,-30),(14,-30),(24,-19),
                     (24,19),(14,30),(-14,30),(-24,19)],'grafit',1)
    box(41,0,0,5,21,51,'stal',.66,1)
    box(39,0,0,4,16,43,'szew',.42,1)
    for i in range(-3,4):
        box(36.8,0,i*5.4,3.1,14,2.7,'tytan',.23)
    for s in (-1,1):
        box(70,0,s*31,45,28,5,'pancerz',.62,4)
        for y in (-7,0,7):
            box(69,y,s*34,34,4,2.5,'tytan',.41,1)
    for k in ('L','P'):
        start = len(sekcje)
        _dopalacz(k)
        if k == 'P':
            _odbicie(start)


def _szesciokat(y, nazwa):
    """Pojedynczy ciężki silnik w sześciu oddzielnych płytach obwodowych."""
    _dysza(y,48,nazwa,True)
    grupa(DZIAL,'Jarzmo sześciokątne • '+nazwa,(53,y,0))
    cyl(72,y,0,49,33,'wnetrze',36,'X',.58,47)
    cyl(61,y,0,52.8,5.3,'tytan',36,'X',.44)
    for i in range(6):
        a = tau*(i+.5)/6
        start = len(sekcje[-1][-1])
        # Równe boki osłony, lokalna oś Z jest normalną płyty.
        p = [(21,42),(30,49),(39,50.7),(55,50.7),(59,48),
             (74,48),(78,39),(25,39)]
        wyciagnij([(x,-.55*r,r) for x,r in p],[(x,.55*r,r) for x,r in p],
                  'pancerz' if i%3 else 'szary',.68)
        box(46,0,50.63,13,44,2.15,'grafit',.36,2)
        box(46,0,51.58,10,40,1.85,'tytan',.22,1)
        for t in (-15,15):
            cyl(46,t,52.72,1.95,1.68,'stal',8,b=.15)
        box(46,0,52.62,4,17,1.12,'ciemny',.13,1)
        # Jeden oznacznik u góry i jeden u dołu.
        if i in (0,3):
            box(35,0,50.07,3.4,31,1.7,'czerwien',.15)
        for j in range(start,len(sekcje[-1][-1])):
            vs,fs,m,b = sekcje[-1][-1][j]
            sekcje[-1][-1][j] = ([(x, y+u*cos(a)-v*sin(a), u*sin(a)+v*cos(a))
                                   for x,u,v in vs],fs,m,b)


def _para(k):
    _szesciokat(175,k+' 1')
    _szesciokat(286,k+' 2')
    grupa(DZIAL,'Gródź podwójna • '+k,(113,230,0))
    # Przekrój mocowania w skrzydle. Ukryty odlew wchodzi za X=143,5.
    _profil(77,152,[(119,-39),(135,-51),(319,-51),(342,-39),
                     (342,39),(319,51),(135,51),(119,39)],'wnetrze',1.1)
    box(67,230.5,0,38,10,83,'stal',.83,2)
    box(50,230.5,0,10,8,73,'ciemny',.58,2)
    for z in (-33,-25,0,25,33):
        box(45,230.5,z,4,6,4,'nikiel' if z else 'led',.28)
    for s in (-1,1):
        # Przednia krawędź przy skrzydle ma jedną wysokość po obu stronach
        # spoiny. Tylna odsłania więcej cylindrów na zewnątrz niż w osi.
        for y0,y1,h0,h1 in ((116,134,43,59),(134,320,59,59),(320,345,59,43)):
            def rzad(y, h):
                a = 70+(y-116)*.122
                return [(a,y,s*(h-12)),(a+12,y,s*(h-5)),
                        (137,y,s*(h-5)),(143.5,y,s*h),
                        (143.5,y,s*(h-15)),(a,y,s*(h-20))]
            wyciagnij(rzad(y0,h0),rzad(y1,h1),'szary' if s>0 else 'pancerz',.82)
        for i,y in enumerate((175,286)):
            x = 113+8*i
            box(x,y,54*s,46-16*i,68,1.98,'grafit',.4,4)
            box(x,y,55*s,43-16*i,65,2.22,'pancerz',.45,3)
            for dy in (-25,25):
                box(x,y+dy,s*56.3,29-7*i,4,1.36,'tytan',.2,1)
            for dx in (-6,0,6):
                box(x+dx,y,s*56.4,3,34,1.4,'ciemny',.25)
        box(116,230.5,53*s,41,27,6,'ciemny',.58,4)
        for x in (100,108,116,124,132):
            box(x,230.5,s*56,4.7,22,3.8,'tytan',.45,1.5)
        # Żebro pomiędzy silnikami, cofnięte pod przetłoczenia.
        _profil(60,106,[(211,s*24),(250,s*24),(242,s*48),(219,s*48)],
                'grafit',.88)
        for y in (222,239):
            belka((67,y,s*45),(104,y,s*45),4.6,'tytan',10)
    for y in (121,340):
        box(111,y,0,60,5.2,68,'ciemny',.75,2)
        for z in (-23,23):
            belka((65,y,z),(136,y,z),4.15,'tytan',12)
            for x in (78,121):
                cyl(x,y,z,4.98,5,'stal',12,'X',.34)
        for x in (89,98,107,116,125,134):
            box(x,y,0,5,10,29,'tytan',.46,1)
        box(110,y,0,54,9,5,'grafit',.41,1.2)


def bombowiec():
    for k in ('L','P'):
        start = len(sekcje)
        _para(k)
        if k == 'P':
            _odbicie(start)
