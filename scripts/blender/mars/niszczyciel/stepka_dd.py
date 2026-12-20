"""Stępka niszczyciela. Głębokość rośnie w dół od osi okrętu."""

from math import cos, sin, tau

from stocznia import belka, box, bryla, cyl, grupa, plyta, prostokat, wyciagnij


DZIAL = '06 • Dno'
SLUZA = 712


def _lozysko():
    grupa(DZIAL, 'Stępka • łoże i kliny', (642, 0, -80))
    # Przekroje końcowe są wpuszczone w dno. Górna para załamań biegnie
    # tuż pod poszyciem, dolna utrzymuje linię galerii przez całą maszynownię.
    # X, szerokość ramienia, głębokość dolnej krawędzi.
    wregi = ((293, 15, 72), (368, 35, 91), (454, 51, 112),
             (830, 51, 112), (982, 34, 86), (1080, 10, 64))

    def obrys(x, w, d):
        bark = min(14-d, -56)
        return [(x,y,z) for y,z in ((-w,-52), (-w,bark), (7-w,-d), (w-7,-d),
                                    (w,bark), (w,-52))]

    for a,b in zip(wregi,wregi[1:]):
        wyciagnij(obrys(*a), obrys(*b), 'wnetrze' if a[0]==454 else 'ciemny', .58)
        if a[0] == 454:
            continue
        x,w,d = a
        u,v,h = b
        for s in (-1,1):
            # Dwa rozdzielone panele w planie i wąska listwa w osi.
            dol = [(x,s*1.6,-d-2), (u,s*1.6,-h-2),
                   (u,s*(v-7),-h-2), (x,s*(w-7),-d-2)]
            wyciagnij(dol,[(i,j,k+4) for i,j,k in dol], 'pancerz', .5)
        belka((x+1,0,-d),(u-1,0,-h),2.3,'tytan',8)


def _maszynownia():
    grupa(DZIAL, 'Stępka • galeria maszynowni', (642, 0, -98))
    plyta(prostokat(642,0,374,83,12), -115, -105, 'grafit', .9,
          prostokat(642,0,385,98,15))
    for s in (-1,1):
        # Ciągłe szyny i przewody na całej długości płaskiego odcinka.
        box(642, s*49, -81, 376, 10, 7, 'pancerz', .74, 2)
        box(642, s*48, -104, 376, 10, 6, 'tytan', .63, 2)
        for z, m in ((-89,'stal'), (-96,'tytan')):
            belka((454,s*51,z), (830,s*51,z), 2.45, m, 10)
        for x in (459, 509, 583, 657, 712, 767, 825):
            box(x, s*49, -92, 9, 10, 26, 'pancerz', .61, 1)
            box(x, s*54, -92, 5, 1.8, 18, 'tytan', .28)
        for x in (546, 621, 795):
            box(x, s*50, -92, 42, 8, 14, 'grafit', .5, 2)
            for i in range(-2,3):
                box(x+7*i, s*54, -91, 4, 1.5, 3,
                    'led' if abs(i)==2 else 'bialy', .19)
        for x,dx in ((496,65), (574,84), (644,50), (786,68)):
            box(x,s*20,-114.6,dx,38,4,'pancerz',.56,4)
            box(x,s*20,-116.7,dx-3,34,2.4,'szary',.41,3)
            if x == 574:
                box(x,s*20,-118,68,25,2.3,'szew',.44,2)
                for i in range(8):
                    box(x+(i-3.5)*7.6,s*20,-119,4.6,21,3.8,'ciemny',.53,1)
            else:
                for t in (-1,1):
                    box(x+t*(dx/2-9),s*20,-118,4.3,17,1.9,'tytan',.35,1)
                box(x,s*20,-118,dx*.32,3,1.4,'ciemny',.2)
        # Gniazda kontrolne po obu stronach śluzy.
        for x in (676, 748):
            cyl(x,s*31,-115,6,5,'stal',12)
            cyl(x,s*31,-117,4,3,'tytan',10)
            cyl(x,s*31,-118.5,2.4,1.5,'grafit',8,b=.2)


def _sluza():
    grupa(DZIAL, 'Śluza dokująca • dolna', (SLUZA, 0, -124))
    cyl(SLUZA,0,-115,35,6,'tytan',40,b=.55,r2=38)
    cyl(SLUZA,0,-118,30,4,'wnetrze',40)

    def pierscien(profil, mat):
        n = len(profil)
        vs, fs = [], []
        for i in range(40):
            a = tau*i/40
            vs.extend((SLUZA + r*cos(a), r*sin(a), -d) for r,d in profil)
            p,q = i*n,((i+1)%40)*n
            for j in range(n):
                k = (j+1)%n
                fs.append((p+j,p+k,q+k,q+j))
        bryla(vs,fs,mat,.19)

    # Przylgnia, uszczelka i dwie odsuwane połówki grodzi.
    pierscien(((16,117),(30,117),(28,123),(25,125),(17,125),(16,123)), 'stal')
    pierscien(((17,124),(21,124),(21,126),(18,126)), 'nikiel')
    pierscien(((21,124),(24,124),(24,126),(22,126)), 'grafit')
    for s in (-1,1):
        obrys = [(-15,.6), (15,.6), (15,4), (9,12), (4,15),
                 (-4,15), (-9,12), (-15,4)]
        plyta([(SLUZA+x,s*y) for x,y in obrys], -122,-119, 'pancerz', .39)
        box(SLUZA,s*7,-122,19,6,1.9,'szary',.38,1.8)
        box(SLUZA,s*7,-123,7,1.7,.9,'tytan',.12)
    for i in range(8):
        a = i*tau/8
        x,y = SLUZA+30*cos(a),30*sin(a)
        box(x,y,-120,9,10,8,'ciemny',.44,1,a)
        box(x,y,-124,9,8,2.5,'czerwien' if i%2 else 'pancerz',.34,1,a)
        cyl(x,y,-125.2,1.35,1.1,'nikiel',6,b=.16)
        t = a+tau/16
        u,v = SLUZA+29*cos(t),29*sin(t)
        box(u,v,-119.4,5,7,4.4,'stal',.37,.7,t)
        box(u,v,-121.8,2.5,4.5,1.2,'bialy' if i in (0,7) else 'led',.13,.3,t)


def _sonar():
    """Wydłużona, półeliptyczna owiewka przetwornika pod klinem dziobowym."""
    grupa(DZIAL, 'Stępka • owiewka sonaru', (944, 0, -95))

    def luk(x, w, d, h):
        return [(x,w*cos(tau*i/32),-d-h*sin(tau*i/32)) for i in range(17)]

    # Górne cięciwy zachodzą na dolny pancerz. Zewnętrzny pierścień
    # poszerza się przy podstawie i zwęża ku nosowi, bez pionowej ściany.
    przekroje = [(853,8,102,8), (882,20,97,17), (923,25,90,25),
                 (950,24,85,27), (983,19,78,27), (1010,10,72,22),
                 (1026,3,70,13)]
    for i,(a,b) in enumerate(zip(przekroje,przekroje[1:])):
        wyciagnij(luk(*a),luk(*b),'grafit' if i in (0,5) else 'ciemny',.42)
    for x,w,d,h in (przekroje[1],przekroje[4]):
        wyciagnij(luk(x-2,w+1,d,h+1.4),luk(x+2,w+1,d,h+1.4),'tytan',.27)


def zbuduj():
    _lozysko()
    _maszynownia()
    _sluza()
    _sonar()
