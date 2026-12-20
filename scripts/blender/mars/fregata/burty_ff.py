"""Fregata Marsa. Galerie pomiędzy pochyłym pokładem i dolnymi płytami."""

from kadlub_ff import BURTY, W, dach, dno
from stocznia import box, cyl, grupa, sekcje, wyciagnij


DZIAL = '07 • Galerie'


def _swiatla(x, z, ile, kolor='bialy', krok=4.8):
    box(x, .05, z, ile*krok+3, 3.2, 5.3, 'szew', .33, .85)
    for i in range(ile):
        box(x+krok*(i-(ile-1)/2), 1.65, z, 2.8, 1.7, 2.25, kolor, .15)


def _podpora(x, h=28):
    box(x, -2.6, 0, 6, 12, h, 'stal', .42, 1)
    box(x, 2.6, 0, 3.7, 2.8, h*.61, 'tytan', .31, .55)
    for s in (-1, 1):
        box(x, 0, s*h*.38, 7.5, 6.3, h*.2, 'pancerz', .41, 1)


def _przewody(a, b, odstep, r):
    """Odsłonięte przewody przytrzymują opaski na obu końcach przęsła."""
    for z, m in ((odstep,'tytan'), (0,'rdza'), (-odstep,'stal')):
        gr = r*.61 if not z else r
        cyl((a+b)/2, -1.6, z, gr, b-a, m, 10, 'X', .16)
        for x in (a+5, b-5):
            cyl(x, -1.6, z, gr+.86, 2.8, 'grafit', 10, 'X', .23)
    for x in (a+2, b-2):
        box(x, -3, 0, 4.6, 10, 2*odstep+4*r, 'ciemny', .39, .8)


def _zaluzja(x, dx, h, n):
    box(x,-3,0,dx,7.5,h,'stal',.5,1.3)
    box(x,-.4,0,dx-3,3.8,h-3,'szew',.34,1)
    for i in range(n):
        z = (h-6)*((i+.5)/n-.5)
        box(x,1.97,z,dx-6,2.7,(h-6)*.52/n,'tytan' if i%2 else 'ciemny',.26,.55)


def _klapa(x, dx, h):
    box(x,-2.5,0,dx,7,h,'grafit',.55,1.5)
    box(x,.65,0,dx-3,3.5,h-3,'pancerz',.48,.93)
    box(x,2.21,0,dx-9,1.4,h-8,'ciemny',.37,.52)
    box(x,2.97,h*.16,dx*.36,.88,1.4,'tytan',.15)
    for s in (-1, 1):
        box(x+s*(dx/2-4.1),2.88,0,2.5,1.65,h*.5,'tytan',.25)


def _srodokrecie(i):
    # W strefie pod kasetami widać głównie skrajne rygle, żaluzje i kanały.
    if i == 3:
        _zaluzja(464,29,25,4)
        _podpora(484)
        _przewody(489,537,6.8,2.5)
    elif i == 4:
        _klapa(570,34,32)
        _podpora(594)
        _zaluzja(610,20,29,4)
    elif i == 5:
        _przewody(637,676,8,2.6)
    elif i == 6:
        _zaluzja(710,35,27,4)
        _podpora(735)
        _przewody(740,776,6.4,2.7)
        _podpora(782)
        box(807,-2.7,0,34,7,32,'ciemny',.63,1)
        _swiatla(805,6,4)
        _swiatla(808,-5,5)


def _bark():
    _przewody(841,877,6.6,2.4)
    _podpora(883,30)
    # Okrągły dekiel ze stopniowanym kołnierzem oraz para szczelin obok.
    box(905,-3,0,29,7,25,'ciemny',.58,2)
    for y,r,h,m in ((-.4,11,4,'tytan'),(1,8.7,3,'grafit'),
                    (2.35,6.45,2,'stal'),(3.28,3.5,1.15,'tytan')):
        cyl(905,y,0,r,h,m,16,'Y',.24)
    for dx in (-6.6,6.6):
        for z in (-6.6,6.6):
            cyl(905+dx,1.8,z,1.1,1.6,'nikiel',6,'Y',.12)
    for z in (-5,5):
        box(924,-1.7,z,6,9,7,'grafit',.42,.85)
        box(924,3,z,3.1,1.2,4.7,'led' if z>0 else 'stal',.2)


def _dziob():
    # Wąskie okna przesunięte względem osi sąsiedniej wnęki rurowej.
    box(959,-2.8,0,34,8,22,'ciemny',.75,2)
    _swiatla(956,4.3,4)
    _swiatla(961,-4,5)
    _podpora(981,23)
    _przewody(986,1023,5.6,1.96)
    box(1002,.52,0,4,5.1,16.3,'tytan',.38,1)
    _podpora(1027,23)
    _klapa(1045,25,19)
    _zaluzja(1069,17,18,3)


def _czubek():
    # Ostatnia wręga zwęża się do zaledwie dziewięciu jednostek.
    # Pionowe wymiary maleją, pozostawiając wolną krawędź czujników.
    box(1100,-2.5,0,22,8,17,'stal',.55,1.5)
    box(1100,.9,0,18,3.5,12,'grafit',.47,1)
    for x in (1095,1105):
        cyl(x,2.23,0,3.55,2.6,'tytan',10,'Y',.22)
        cyl(x,3.48,0,1.91,.86,'szklo',10,'Y',.12)
    _podpora(1116,16)
    _przewody(1122,1150,3.35,1.14)
    _podpora(1155,11)
    box(1169,-3,0,18,7,8,'ciemny',.45,1.5)
    _swiatla(1169,0,3,'lod',4)


def _przeslo(s, k, i):
    a,w = W[i][:2]
    b,v = W[i+1][:2]
    dol0, dol1 = dno(a,w)+14, dno(b,v)+14
    gora0, gora1 = dach(a,w)-14, dach(b,v)-14
    grupa(DZIAL, f'Galeria • {k} {i+1:02}', ((a+b)/2,s*(w+v)/2,0))
    czesci = sekcje[-1][-1]

    def pas(y0,y1,lo0,lo1,hi0,hi1,mat,faza):
        def obrys(x,lo,hi):
            return [(x,y0,lo),(x,y1,lo),(x,y1,hi),(x,y0,hi)]
        wyciagnij(obrys(a,lo0,hi0),obrys(b,lo1,hi1),mat,faza)

    # Wręga kończy się dziesięć jednostek pod obrysem. Tylna ścianka
    # wchodzi w jej bok i zachodzi na obie warstwy podkładu poszycia.
    pas(-14,-4,dol0-3,dol1-3,gora0+3,gora1+3,'wnetrze',.52)
    pas(-8,.45,dol0-2,dol1-2,dol0+2.6,dol1+2.6,'tytan',.36)
    pas(-8,.75,gora0-2.7,gora1-2.7,gora0+2,gora1+2,'stal',.39)
    # Osprzęt ma poziome osie, prowadnice obok niego podążają za skosami.
    poczatek = len(czesci)
    if i < 3:
        box((a+b)/2,-2.5,0,b-a-5,6,31,'grafit',.48,1.5)
    else:
        _podpora(a+3.8, min(32,gora0-dol0-4))
        if i < 7:
            _srodokrecie(i)
        elif i == 7:
            _bark()
        elif i == 8:
            _dziob()
        else:
            _czubek()

    def osadz(x,y,z,detal):
        t = (x-a)/(b-a)
        if detal:
            z += .5*((1-t)*(dol0+gora0)+t*(dol1+gora1))
        return x, s*(w+(v-w)*t+y), z

    for j,(vs,fs,m,f) in enumerate(czesci):
        if s < 0:
            fs = [tuple(reversed(f)) for f in fs]
        czesci[j] = [osadz(*p,j>=poczatek) for p in vs],fs,m,f


def zbuduj():
    for s,k in BURTY:
        for i in range(len(W)-1):
            _przeslo(s,k,i)
