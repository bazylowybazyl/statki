"""Mars • fregata. Niski mostek z łamaną osłoną i pochylonymi szybami."""

from stocznia import (belka, box, cyl, grupa, kratka, luk, panel, plyta,
                      szczelina, wyciagnij)


DZIAL = '03 • Mostek'
PODSTAWA = [(348,29),(386,65),(470,65),(550,52),(610,23),(618,9)]
PROG = [(366,26),(392,59),(474,59),(543,47),(598,21),(607,9)]
SZYBY = [(374,23),(394,53),(474,55),(538,42),(591,19),(603,7)]
# Odpowiadające sobie odcinki są równoległe. Nawet szeroka przednia
# tafla łapie dzięki temu jeden płaski refleks na całej powierzchni.
KORONA = [(388+.616*(x-374), .616*y) for x,y in SZYBY]


def _obrys(bok):
    return [(x,-y) for x,y in bok] + list(reversed(bok))


def _licowanie(dol, gora, z0, z1, i, s):
    """Nakładka na wybranym skosie. Grubość po normalnej do jego płaszczyzny."""
    dx,dy = (dol[i+1][j]-dol[i][j] for j in (0,1))
    a,b = gora[i][0]-dol[i][0],gora[i][1]-dol[i][1]
    nx,ny,nz = -dy*(z1-z0),dx*(z1-z0),dy*a-dx*b
    r = (nx*nx+ny*ny+nz*nz)**.5

    def punkt(u,v,h):
        x,y = ((1-v)*((1-u)*dol[i][j]+u*dol[i+1][j])
               + v*((1-u)*gora[i][j]+u*gora[i+1][j]) for j in (0,1))
        return x+h*nx/r,s*(y+h*ny/r),z0+(z1-z0)*v+h*nz/r

    def blacha(u0,u1,v0,v1,h,mat,faza=.21):
        obrys = ((u0,v0),(u1,v0),(u1,v1),(u0,v1))
        wyciagnij([punkt(u,v,-.71) for u,v in obrys],
                  [punkt(u,v,h) for u,v in obrys],mat,faza)
    return blacha


def _grodz():
    grupa(DZIAL,'Mostek • dolny klin',(462,0,110))
    stopa = [PODSTAWA[0],(386,67),(470,67),*PODSTAWA[3:]]
    plyta(_obrys(stopa),104,114,'grafit',1.14)
    plyta(_obrys(PODSTAWA),113,129,'szary',.84,_obrys(PROG))
    plyta(_obrys(PROG),128.2,132,'tytan',.46)
    for s in (-1,1):
        # Trzy rygle na skosie za bocznymi oknami.
        p = _licowanie(PODSTAWA,PROG,113,129,0,s)
        p(.072,.93,.068,.88,1.9,'grafit')
        for u in (.19,.42,.65):
            p(u,u+.134,.14,.78,3.8,'pancerz')
        for i in (1,2,3):
            p = _licowanie(PODSTAWA,PROG,113,129,i,s)
            p(.022,.974,.03,.87,1.26,'ciemny')
            p(.04,.64,.086,.81,2.65,'pancerz' if i==2 else 'szary')
            p(.66,.955,.086,.81,2.54,'szary')
            p(.72,.86,.27,.54,3.46,'tytan')
            if i==1:
                p(.12,.49,.34,.49,3.25,'czerwien',.13)
            elif i==3:
                p(.14,.46,.34,.57,3.29,'grafit',.14)
                for u in (.17,.23,.29,.35):
                    p(u,u+.034,.402,.505,3.88,'lod',.06)
    # Regulacja przepływu nad dolnym uskokiem.
    for z in (116,120,124):
        x = 350.3+(z-113)*18/16
        box(x,0,z,9,47,2.35,'stal',.47,1.1)
        box(x-4.25,0,z,2.58,42,1.3,'tytan',.17)
    box(615,0,114.7,5,13,5,'pancerz',.57,1.75)
    box(617,0,114.8,1.77,9,1.71,'wnetrze',.16)


def _oszklenie():
    grupa(DZIAL,'Mostek • panoramiczna osłona',(467,0,130))
    plyta(_obrys(SZYBY),130,174,'szklo',.47,_obrys(KORONA))
    # Długie szyby czołowe przechodzą w krótkie trapezy na burtach.
    # Żebra zabierają tylko wąski pas na załamaniu dwóch tafli.
    for s in (-1,1):
        for i in range(1,5):
            p = _licowanie(SZYBY,KORONA,130,174,i,s)
            p(.01,.99,.048,.125,1.36,'grafit')
            p(.01,.99,.895,.992,1.58,'stal')
            if i<4:
                p(.02,.98,.14,.164,.88,'tytan',.12)
                p(.04,.965,.833,.855,.57,'stal',.11)
                for u in (.18,.76):
                    p(u,u+.057,.178,.208,1.07,'lod',.09)
                p(.095,.317,.781,.796,.71,'tytan',.07)
            # Szkło boczne ma dwa dodatkowe słupki. Przed kierującym
            # zostaje nieprzerwana szeroka tafla do samej osi statku.
            if i==1:
                for u in (.319,.67):
                    p(u,u+.036,.074,.967,1.94,'grafit')
                    p(u+.01,u+.026,.06,.979,2.13,'tytan',.12)
                p(.379,.626,.194,.218,1.18,'led',.07)
            elif i==2:
                p(.474,.506,.102,.946,1.61,'tytan')
                p(.61,.908,.745,.767,.88,'lod',.12)
            elif i==3:
                p(.088,.457,.172,.209,1.16,'lod',.14)
                p(.565,.605,.075,.119,1.77,'nikiel')
        for i in range(1,6):
            x,y = SZYBY[i]
            u,v = KORONA[i]
            szczelina((x,s*y,130),(u,s*v,174),3.1 if i<4 else 2.45,'tytan')
            if i in (1,3):
                belka((x,s*y,130),(x+.22*(u-x),s*(y+.22*(v-y)),139.7),
                      2.62,'pancerz',8,2.01)
    # Płetwa rozdzielająca szyby czołowe kończy się z przodu okuciem.
    x = KORONA[-1][0]
    szczelina((603,0,130),(x,0,174.2),3.6,'grafit')
    szczelina((604,0,131),(x+.8,0,175),1.93,'szary')
    plyta([(597,-6),(605,-6),(605,6),(597,6)],128.5,135,'pancerz',.67,
          [(591,-5),(597,-5),(597,5),(591,5)])


def _boki():
    grupa(DZIAL,'Mostek • osłony zamków',(397,0,139))
    # Pełna tylna owiewka z dwoma ukośnymi ramionami, na których opiera się
    # wąska korona kokpitu. Podcięcie z przodu ukazuje wstęgę szkła.
    stopa = [(358,22),(391,56),(411,56),(393,24)]
    czub = [(381,16),(399,36),(414,36),(393,12)]
    plyta(_obrys(stopa),128.4,175,'pancerz',1,_obrys(czub))
    for s in (-1,1):
        p = _licowanie(stopa,czub,128.4,175,0,s)
        p(.065,.934,.052,.931,1.81,'grafit')
        p(.093,.907,.064,.293,3.64,'tytan')
        p(.093,.907,.316,.894,3.95,'szary')
        p(.32,.68,.504,.586,4.87,'czerwien',.13)
        p = _licowanie(stopa,czub,128.4,175,1,s)
        p(.072,.892,.088,.977,2.65,'tytan')
        p(.225,.624,.213,.677,3.74,'stal')
        # Cienkie kierownice pod oknami podkreślają wyciągniętą linię dziobu.
        xy = [(406,s*47),(469,s*47),(539,s*35),(494,s*54),(456,s*62),(404,s*61)]
        gora = [(411,s*45),(465,s*45),(510,s*37),(486,s*52),(455,s*59),(409,s*58)]
        plyta(xy,127,141,'ciemny',.75,gora)
        plyta(gora,140.5,143.5,'szary',.55)
        box(433,s*60.1,135,40,4.4,6.1,'grafit',.52,1.4)
        box(433,s*62,135,32,1.6,2.8,'szew',.27)
        box(429,s*62.82,135,20,1.04,1.35,'led',.13)
        for x in (412,451):
            box(x,60*s,135,5,6.6,12.5,'tytan',.43,1.6)
            cyl(x,63*s,135,1.95,2,'nikiel',8,'Y',.16)
    for j in range(5):
        x = 361+3.1*j
        box(x,0,138+6.2*j,8,36,4.45,'grafit',.61,1.7)
        box(x-3.8,0,138+6.2*j,3,33,2.64,'tytan',.39,1)


def _dach():
    grupa(DZIAL,'Mostek • dach strzałowy',(446,0,177))
    okap = [(377,20),(398,39),(451,40),(492,30),(526,14),(537,6)]
    strop = [(385,17),(402,34),(450,36),(490,26),(519,12),(524,5)]
    plyta(_obrys(okap),172,176,'grafit',.79)
    plyta(_obrys(okap),175.4,182.5,'szary',.61,_obrys(strop))
    plyta(_obrys(strop),181.8,184,'tytan',.41)
    # Świetlik na osi. Z góry dwie krawędzie stropu zbiegają się
    # wzdłuż jego ramy, utrzymując ostre zakończenie nad szybą czołową.
    plyta(_obrys([(448,10),(475,10),(513,3)]),183.5,185.37,'grafit',.35)
    plyta(_obrys([(451,8),(475,8),(509,2)]),185,186.1,'szklo',.21)
    box(477,0,186,1.64,16,1.12,'tytan',.14)
    box(457,0,186,1.5,17,1.14,'tytan',.15)
    for s in (-1,1):
        for bok,m in (
            ([(387,1),(387,16),(405,32),(422,32),(422,1)],'pancerz'),
            ([(424,1),(424,32),(447,33),(447,1)],'szary'),
            ([(449,12),(449,33),(486,24),(515,10),(517,5),(476,12)],'jasny')
        ):
            plyta([(x,y*s) for x,y in bok],183.61,185.65,m,.44)
        for y,w in ((21,5),(29,1.74)):
            plyta([(451,y*s),(480,(y-6.1)*s),(480,(y+w-6.1)*s),(451,(y+w)*s)],
                  185.24,186.1,'czerwien',.08)
        for x,y in ((438,27),(489,17),(502,11)):
            cyl(x,y*s,185.72,1.34,1.12,'tytan',8,b=.15)
        box(414,s*36.7,178,19,4.3,4.9,'tytan',.47,1.1)
        box(414,s*38.65,178,15,2.33,2.3,'stal',.19)
        for x in (409,415):
            box(x,39.77*s,178,3.8,.85,1.07,'lod',.1)
    luk(435,6,185.58,18,24,'szary')
    kratka(435,-16,185.58,17,13,5)
    panel(409,19,185.58,19,17,'pancerz',1.8,2.5)
    for x in (405,412):
        box(x,19,187.57,3.1,10,1.42,'tytan',.27)


def _maszt():
    grupa(DZIAL,'Mostek • maszt i łączność',(408,-8,184))
    podstawa = [(395,-16),(399,-20),(419,-20),(421,-17),(421,2),(395,2)]
    szczyt = [(394,-13),(398,-16),(410,-16),(412,-13),(412,-2),(394,-2)]
    plyta(podstawa,183.8,193,'pancerz',.63,szczyt)
    box(404,-9,193.5,15,13,3.61,'tytan',.31,1.45)
    cyl(403,-9,196.6,5.25,4.85,'grafit',14,r2=4.2)
    belka((403,-9,198),(392,-9,223),3.7,'tytan',12,2.3)
    belka((416,-9,188),(397,-9,213),1.85,'stal',10,1.1)
    belka((399,-9,207),(397,-9,212),3.65,'szary',12,3.4)
    cyl(392,-9,223,3.34,4.24,'pancerz',12)
    belka((392,-9,224),(382,-9,246),1.58,'stal',10,.76)
    cyl(382,-9,246.6,1.07,2.58,'led',8,b=.1)
    # Krótsza para odciągów i anten pomocniczych, przesunięta na lewą stronę.
    for x,y,h in ((392,10,216),(404,27,207)):
        box(x,y,186.2,9,7,4.22,'tytan',.48,1.2)
        cyl(x,y,190.4,2.8,6.7,'stal',10,b=.27,r2=2.1)
        belka((x,y,193),(x-7,y,h),1.07,'tytan',10,.65)
        cyl(x-7,y,h+.12,.8,1.86,'nikiel',8,b=.1)
    box(390,-6,183.2,5.6,16,10.6,'grafit',.51,1.1)
    for y in (-10,-6,-2):
        box(387.5,y,187.2,2.5,1.95,1.83,'tytan',.17)


def zbuduj():
    _grodz()
    _oszklenie()
    _boki()
    _dach()
    _maszt()
