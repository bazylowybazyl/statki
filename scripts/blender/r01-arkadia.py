"""Trzy ogrodowe pałace Arkadii. Jednostki wejściowe w metrach, +Y ku kanałowi.
Wczytać po r01-warsztat.py i r01-terra-nova.py. Każdy pałac ma własny obrys,
strefy uszkodzeń zachowują kody przy zmianie szczegółowości.
"""


class ark_Plan:
    """Przekrój skrzydła wzdłuż krzywej ulicy, z wyokrąglonymi końcami."""

    def __init__(self, typ, x0, x1, d, y, r, n):
        self.typ, self.x0, self.x1 = typ, x0, x1
        self.d, self.y, self.r, self.n = d, y, r, n

    def os(self, x):
        if self.typ == 0:
            return self.y+105-.00038*(x+61)**2+15*sin(x/330)
        if self.typ == 1:
            return self.y-165+.00047*(x-13)**2+12*sin(x/161)
        return self.y-72+.00046*x*x+57*sin(x/320)

    def glebokosc(self, x):
        if self.typ == 0:
            return self.d*(1+.07*cos(x/471))
        if self.typ == 1:
            return self.d*(1-.067*cos(x/293))
        return self.d*(1.042-.387*(x/805)**2)

    def lico(self, x):
        return self.os(x)+self.glebokosc(x)

    def obrys(self, brzeg, daleko):
        # Obie długie krawędzie wyznacza ten sam podział co wstęgi balkonów.
        k = 1 if daleko else 3
        n = max(3, self.n//4) if daleko else self.n
        r = self.r
        p = []
        for s in (-1, 1):
            a, b = self.x0+r, self.x1-r
            if s > 0:
                a, b = b, a
            for j in range(-k, n+k+1):
                t = max(0, min(1, j/n))
                kat = min(k, max(0, -j, j-n))*pi/(2*k)
                x = a+(b-a)*t + (s if j < 0 else -s)*(r+brzeg)*sin(kat)
                y = self.os(x)+s*(self.glebokosc(x)-r+(r+brzeg)*cos(kat))
                p.append((x, y))
        return p

    def pietro(self, z, h, m, ods=0, daleko=False):
        hull(self.obrys(ods, daleko), [(z,1,1,0,0), (z+h,1,1,0,0)], m)

    def taras(self, z, daleko, okap=19):
        # Ciemny kaseton, oprawa od spodu, szeroka ceramiczna attyka i dach.
        if daleko:
            # W oddaleniu ten sam ciemny dach i jasna krawędź. Łączymy obie
            # powłoki w bryłę. Wypiek kolorów wierzchołków bierze lico końcowe,
            # obie farby mają identyczny kod, więc przejście obejmuje tylko RGB.
            p = self.obrys(okap, True)
            n = len(p)
            v = [(x,y,h) for h in (z-8,z+3) for x,y in p]
            f = [tuple(reversed(range(n)))]
            for i in range(n):
                j = (i+1)%n
                f.append((i,j,n+j,n+i))
            f.append(tuple(range(n,n*2)))
            emit(v,f,porcelain)
            M[-1] = titan
            return
        self.pietro(z-12, 4, graphite, okap-6)
        self.pietro(z-8, 1.8, strip, okap-4)
        self.pietro(z-6.2, 8.2, porcelain, okap)
        self.pietro(z+2, 1.2, brass, okap-3)
        self.pietro(z+3.2, .8, slab, okap-8)

    def ciag(self, skracaj=0, n=None):
        a = self.x0+self.r+skracaj
        b = self.x1-self.r-skracaj
        kroki = n or self.n
        return [a+(b-a)*j/kroki for j in range(kroki+1)]


def ark_wstega(linia, przekroj, m):
    """Pełny profil YZ wyciągnięty wzdłuż elewacji od lewej ku prawej."""
    n = len(przekroj)
    v = [(x,y+a,z+b) for x,y,z in linia for a,b in przekroj]
    f = [tuple(reversed(range(n))),tuple(range(len(v)-n, len(v)))]
    for j in range(0,len(v)-n,n):
        for i in range(n):
            a, b = j+i, j+(i+1)%n
            f.append((a,b,b+n,a+n))
    emit(v,f,m)


def ark_listwa(linia, y0, y1, z0, z1, m):
    ark_wstega(linia, [(y0,z0), (y1,z0), (y1,z1), (y0,z1)], m)


def ark_drzewo(x, y, z, i):
    # Wielkość i rozkład koron w metrach ze wspólnej skali miejskiej.
    k = (37*i+9)%29
    h = skala_tn['drzewoMin']+(skala_tn['drzewoMax']-skala_tn['drzewoMin'])*k/28
    nasadzenie(x,y,z,h*(.68+.061*(i%4)),h,i)


def ark_balkon(plan, z, nr, zielen=False, szer=22, uskok=0):
    # Łagodne przejście między piętrami po obu stronach szybów wind.
    prog = .23+.125*((nr+plan.typ)%5)
    ds = 1 if nr%2 == 0 else -1
    def punkt(t):
        x = plan.x0+plan.r + (plan.x1-plan.x0-2*plan.r)*t
        u = max(0, min(1, (t-prog)*12+.5))
        stopien = ds*(u*u*(3-2*u)-.5)
        return x, plan.lico(x), z+uskok*PIETRO_TN*stopien
    ts = sorted(set([j/plan.n for j in range(plan.n+1)]+
                     [round(prog+j/48,6) for j in (-2,-1,1,2)]))
    linia = [punkt(t) for i,t in enumerate(ts) if not i or t-ts[i-1] > .004]
    b = szer
    ark_listwa(linia,-6,b,-6,0,porcelain)
    ark_listwa(linia,b-3,b+.4,-5.7,-4.2,strip if nr%3 else soft)
    if zielen:
        ark_listwa(linia,-4,b-3,0,1.9,foliage)
        for j in range(plan.n):
            t = (j+.42+.29*sin(j))/plan.n
            # Pień na rzeczywistym odcinku siatki, również przy zmianie piętra.
            x = punkt(t)[0]
            lewy,prawy = next((a,b) for a,b in zip(linia,linia[1:]) if b[0] >= x)
            k = (x-lewy[0])/(prawy[0]-lewy[0])
            y,h = [lewy[i]+k*(prawy[i]-lewy[i]) for i in (1,2)]
            ark_drzewo(x,y+b*.61,h+1.6,nr*19+j)


def ark_swiatlo_dachu(plan, a, b, odsun, z, r, n, daleko=False):
    # Dach ogrodu jest wycinkiem walca wygiętego wzdłuż planu.
    # Górne pasy szprych biegną w poprzek przeszklenia.
    def sklepienie(promien):
        return [(promien*cos(j*pi/8), promien*.74*sin(j*pi/8)) for j in range(9)]
    linia = [(a+(b-a)*j/n, plan.os(a+(b-a)*j/n)+odsun, z) for j in range(n+1)]
    if daleko:
        ark_wstega([(x,y,h-2) for x,y,h in linia],
                   [(r,0),(.72*r,.54*r+10),(0,.74*r+10),(-.72*r,.54*r+10),(-r,0)],
                   szklo_ogrodu)
        return
    ark_listwa(linia,-r-6,r+6,-1,8,bone)
    luk = [(x,y,h+7.5) for x,y,h in linia]
    ark_wstega(luk,sklepienie(r),szklo_ogrodu)
    for i,(x,y,h) in enumerate(luk):
        ark_wstega([(x-2,y,h-.5), (x+2,y,h-.5)], sklepienie(r+2.6),
                    brass if i%3 else porcelain)
    for s in (-1,1):
        ark_listwa(linia,s*r-2,s*r+2.5,8,11,strip)


def ark_winda(plan, x, h, daleko, podest=0):
    """Rzut na styczną fasady. Windy w osobnej wnęce przed szkłem."""
    i0 = len(V)
    f = plan.lico
    kat = math.atan((f(x+1)-f(x-1))*.5)
    a, b = cos(kat), sin(kat)
    if daleko:
        block(0,12,podest,167,84,h,champagne,24)
        block(0,52,podest+5,118,14,h-10,glazing)
    else:
        roundbox(0,10,podest,183,83,h,porcelain,33,3)
        pion(0,47,podest+h*.5,149,20,h-6,brass,24)
        pion(0,55,podest+h*.5,142,11,h-12,graphite,23)
        pion(0,61,podest+h*.5,131,5,h-23,szklo_ogrodu,21)
        for s in (-1,1):
            block(s*81,39,podest+16,6,9,h-31,champagne)
            block(s*81,44,podest+21,2.1,3,h-49,strip)
            block(s*91,19,podest+7,7,32,h-19,brass)
        for j in range(3):
            u = (j-1)*39
            z = podest+(.43,.71,.24)[j]*h
            for s in (-1,1):
                block(u+s*13,64,podest+16,3,7,h-32,brass)
                block(u+s*11,67,podest+18,1,2,h-36,strip)
            drum(u,66,z-13,12.5,25,glazing,10)
            drum(u,66,z-14,13.5,5,champagne,10)
            drum(u,66,z+10,13.5,5,brass,10)
            drum(u,66,z+8,13.3,2,strip,10)
        roundbox(0,37,podest+12,208,112,4,champagne,43,3)
        roundbox(0,37,podest+16,196,104,1,strip,41,3)
    for i in range(i0, len(V)):
        u,v,w = V[i]
        V[i] = (x+a*u-b*v, f(x)+b*u+a*v,w)


def ark_iglica(x,y,z,h,znak_boku,daleko,szpilka=False):
    """Wieża z jedną cofniętą krawędzią i pochyloną koroną."""
    n = 8 if daleko else 16
    p = [(cos((i+.5)*2*pi/n),sin((i+.5)*2*pi/n)) for i in range(n)]
    r = 112 if szpilka else 94
    def poziom(t):
        u = max(0,(t-.48)/.52)
        w = r*(1-.45*u*u)
        return z+t*h, w, w*.78, x+znak_boku*(r-w), y
    wieze = (0,.58,1) if daleko else (0,.5,.8,1)
    hull(p,[poziom(t) for t in wieze],glazing)
    a, w, d, x1, y1 = poziom(1)
    drum(x1,y1,a-2,w+8,27.5 if daleko else 11,porcelain,n,sy=.78)
    if not daleko:
        for i in range(1, int(h/(PIETRO_TN*10))+1):
            u, g, j, v, t = poziom(i*PIETRO_TN*10/h)
            drum(v,t,u-2,g+4,3.8,champagne,14,sy=.78)
        for s in (-1,1):
            sciezka=[]
            for t in (0,.5,.8,1):
                q,b,c,k,l = poziom(t)
                sciezka.append((k+s*b,l,q))
            line(sciezka,18,porcelain,33)
            line([(u,v+8,j) for u,v,j in sciezka],5,strip,21)
            block(x+znak_boku*r*.17,y+s*r*.77,z,8,8,h*.51,brass)
        drum(x1,y1,a+9,w+1,2,brass,14,sy=.78)
        drum(x1,y1,a+11,w*.82,9,glazing,14,sy=.78)
        drum(x1,y1,a+20,w*.87,4,champagne,14,sy=.78)
        drum(x1,y1,a+24,w*.69,1.5,vent,14,sy=.78)
    if szpilka:
        drum(x1,y1,a+9,17,92 if daleko else 89,titan,6,3)
        if not daleko:
            drum(x1,y1,a+24,18,17,brass,8,11)
            drum(x1,y1,a+96,3.8,5,alert,6)
            for s in (-1,1):
                beam((x1+s*35,y1,a+22),(x1+s*12,y1,a+56),4,porcelain)


def ark_strop(plan, z0, z1, daleko, okap):
    plan.pietro(z0, z1-z0-7, glazing, 0, daleko)
    plan.taras(z1,daleko,okap)


def ark_park(plan, a, b, przesuniecie, z, n, nr, woda=False):
    """Przestrzeń ponad zabudową. Linie trawników podążają za łukiem dachu."""
    linia = []
    for i in range(n+1):
        x = a+(b-a)*i/n
        y = plan.os(x)+przesuniecie
        linia.append((x,y,z))
    ark_listwa(linia,-26,26,-1,1.3,champagne)
    ark_listwa(linia,-24,24,1.3,2,water if woda else lawn)
    if woda:
        ark_listwa(linia,23,26,1.7,3,soft)
    else:
        for i,(x,y,_) in enumerate(linia[1:-1]):
            ark_drzewo(x,y+9*sin(i),z+1.9,11*nr+i)
            if i%3:
                ark_drzewo(x+13,y-12,z+1.9,nr+2*i)


def ark_parter(plan, z, daleko):
    # Podcienie przy głównym trakcie i głębokie słupy w parterze.
    if daleko:
        return
    xs = plan.ciag()
    for j,x in enumerate(xs):
        y = plan.lico(x)
        block(x,y+3,0,9,20,z-9,champagne)
        if j%3 == 0:
            block(x,y+14,11,3,4,z-27,strip)
    plan.pietro(0,5,graphite,14)
    plan.pietro(5,1.3,brass,13)


def ark_helios(daleko):
    p = PIETRO_TN
    dol = ark_Plan(0,-828,828,236,4,125,20)
    gora = ark_Plan(0,-810,805,218,2,122,20)
    taras, korona = 14*p, 110*p
    ark_strop(dol,0,taras,daleko,18)
    ark_parter(dol,taras,daleko)
    section('Arkadia  /  Helios  •  Hol publiczny','hol','nosne')
    ark_strop(gora,taras,korona,daleko,41)
    if daleko:
        for j in (38,81):
            gora.pietro(j*p,7,champagne,20,True)
    else:
        for i,j in enumerate((25,39,53,67,81,95)):
            ark_balkon(gora,j*p,i,i in (0,1,3),31 if i<2 else 21,6)
        for j,x in enumerate(gora.ciag(n=36)):
            # Żebra pionowe po obu stronach wielkich tafli.
            y = gora.lico(x)
            block(x,y,taras+4,5 if j%4 else 9,7,korona-taras-15,
                  patina if j%4 else brass)
        for i in (-1,1):
            x = i*804
            y = gora.os(x)
            for s in (-1,1):
                block(x,y+s*54,taras,18,14,korona-taras-11,champagne)
                block(x+i*10,y+s*54,taras+28,3,5,korona-taras-56,strip)
        # Obszerny, podświetlony okap z kasetonami od spodu.
        for j,x in enumerate(gora.ciag(n=24)):
            y = gora.lico(x)+19
            block(x,y,korona-13.6,22,18,2,brass)
            block(x,y,korona-14.6,14,11,1.2,strip if j%4 else soft)
        for j in (25,53,81):
            linia = [(x,gora.os(x)-gora.glebokosc(x),j*p) for x in gora.ciag()]
            ark_listwa(linia,-15,6,-5,0,bone)
    section('Arkadia  /  Helios  •  Apartamenty kaskadowe','skrzydlo','zabudowa')
    for nr,x in enumerate((-462,422)):
        ark_winda(gora,x,korona-12,daleko)
        section('Arkadia  /  Helios  •  Atrium %d' % (nr+1),'atrium-%d' % nr,'galeria')
    if daleko:
        ark_swiatlo_dachu(gora,-391,392,-4,korona+4,64,5,True)
        for y,m in ((142,lawn),(-146,water)):
            linia = [(x,gora.os(x)+y,korona+2) for x in gora.ciag(41,n=5)]
            ark_listwa(linia,-26,26,0,4,m)
        for i in (-1,1):
            x = i*550
            roundbox(x,gora.os(x),korona+2,222,159,24,bone,55,1)
    else:
        z = korona+4
        ark_swiatlo_dachu(gora,-391,392,-4,z,64,10)
        ark_park(gora,-665,648,142,z,24,1)
        ark_park(gora,-619,591,-146,z,16,2,True)
        for i in (-1,1):
            x = i*550
            y = gora.os(x)
            roundbox(x,y,z,241,175,9,bone,55,3)
            roundbox(x,y,z+9,216,157,8,glazing,54,3)
            roundbox(x,y,z+17,224,164,3,champagne,57,3)
            for j in (-1,0,1):
                block(x+j*51, y, z+20, 42, 105, 2, vent, 8)
    section('Arkadia  /  Helios  •  Ogrody termalne','ogrody','taras')


def ark_most(x0,y0,x1,y1,z,daleko):
    # Przeszklona przeprawa pomiędzy wieżami, łuk otwarty nad widownią.
    n = 3 if daleko else 12
    linia = []
    for i in range(n+1):
        t = i/n
        linia.append((x0+(x1-x0)*t,y0+(y1-y0)*t-122*sin(pi*t),z))
    ark_listwa(linia,-29,29,0,27,glazing)
    if daleko:
        ark_listwa(linia,-34,34,27,33,porcelain)
    else:
        ark_listwa(linia,-35,35,-8,0,graphite)
        ark_listwa(linia,-34,34,27,31,porcelain)
        ark_listwa(linia,31,35,26,28,strip)
        ark_listwa(linia,31,35,-6,-2,brass)
        ark_listwa(linia,-22,22,31,33,lawn)
        for i,((x,y,h),(a,b,c)) in enumerate(zip(linia,linia[1:])):
            u, v = (0,27) if i%2 else (27,0)
            for s in (-1,1):
                beam((x,y+30*s,h+u),(a,b+30*s,c+v),3,champagne)
            block(x,y+30,z,4,4,27,brass)


def ark_forum(daleko):
    p = PIETRO_TN
    dol = ark_Plan(1,-835,830,220,9,112,20)
    srodek = ark_Plan(1,-818,819,177,-15,98,20)
    z1, z2, z3 = 28*p, 52*p, 89*p
    ark_strop(dol,0,z1,daleko,19)
    ark_parter(dol,z1,daleko)
    if not daleko:
        ark_balkon(dol,14*p,2,True,23,4)
        ark_park(dol,-671,675,197,z1+4,25,11)
    section('Arkadia  /  Forum  •  Ogrody widowni','hol','nosne')
    ark_strop(srodek,z1,z2,daleko,23)
    if daleko:
        ark_swiatlo_dachu(srodek,-219,219,0,z2+4,52,3,True)
    else:
        ark_balkon(srodek,39*p,1,True,28,4)
        ark_swiatlo_dachu(srodek,-219,219,0,z2+4,52,7)
        ark_park(srodek,-239,239,112,z2+4,12,4)
        ark_park(srodek,-239,239,-119,z2+4,11,7,True)
    section('Arkadia  /  Forum  •  Foyer oraz teatr','foyer','zabudowa')
    ark_winda(dol,0,z1-10,daleko)
    section('Arkadia  /  Forum  •  Szyby centralne','atrium','galeria')
    punkty = []
    for nr,s in enumerate((-1,1)):
        a,b = (-798,-293) if s<0 else (293,798)
        plan = ark_Plan(1,a,b,145,-18,96,7)
        x = s*557
        y = plan.os(x)
        punkty.append((x,y))
        ark_strop(plan,z2,z3,daleko,19)
        if not daleko:
            ark_balkon(plan,63*p,nr,True,25,5)
            ark_balkon(plan,75*p,nr+1,False,14,5)
            ark_park(plan,a+71,b-71,116,z3+4,9,6+nr)
            for i in range(7):
                u = a+104+(b-a-208)*i/6
                block(u,plan.lico(u),z2,5,10,z3-z2-11,brass)
        section('Arkadia  /  Forum  •  Skrzydło %d' % nr,'skrzydlo-%d' % nr,'zabudowa')
        ark_iglica(x,y,z3, (62 if s<0 else 56)*p,s,daleko)
        section('Arkadia  /  Forum  •  Wieża %d' % nr,'wieza-%d' % nr,'wieza')
    ark_most(*punkty[0],*punkty[1],101*p,daleko)
    section('Arkadia  /  Forum  •  Kładka widokowa','most','galeria')


def ark_selene(daleko):
    p = PIETRO_TN
    poziomy = [
        (ark_Plan(2,-827,827,213,0,92,20),0,31*p,21),
        (ark_Plan(2,-656,614,172,-17,84,17),31*p,66*p,25),
        (ark_Plan(2,-328,305,147,-35,95,11),66*p,111*p,36)]
    for i,(plan,z0,z1,b) in enumerate(poziomy):
        ark_strop(plan,z0,z1,daleko,b)
        if not i:
            ark_parter(plan,z1,daleko)
        if not daleko:
            ark_balkon(plan,z0+10*p,i,True,26,5)
            ark_balkon(plan,z0+21*p,i+1,i==2,22,5)
            for j,x in enumerate(plan.ciag()):
                y = plan.lico(x)
                block(x,y,z0,6,9,z1-z0-10,brass if j%3 else champagne)
        if i<2:
            bok = ((-791,-699),(686,793)) if i==0 else ((-591,-368),(342,556))
            for s,(a,b) in zip((-1,1),bok):
                ark_swiatlo_dachu(plan,a,b,0,z1+4,49 if i else 34,1 if daleko else 4,daleko)
                if not daleko:
                    ark_park(plan,a,b,88,z1+4,8,i*4+s)
                    ark_park(plan,a,b,-87,z1+4,5,i*6+s,True)
        elif not daleko:
            ark_park(plan,-226,192,103,z1+4,11,9)
            ark_park(plan,-187,193,-114,z1+4,11,5,True)
        section('Arkadia  /  Selene  •  Półksiężyc %d' % (i+1),'luk-%d' % i,
                'zabudowa' if i else 'nosne')
    ark_winda(poziomy[0][0],0,111*p-12,daleko)
    if daleko:
        block(0,71,31*p,124,111,80*p-14,glazing,32)
        roundbox(0,76,111*p-16,201,158,20,porcelain,72,1)
    else:
        roundbox(0,76,31*p,172,137,80*p-12,glazing,63,3)
        for j in range(2,7):
            roundbox(0,76,31*p+j*11*p,177,142,3,brass,66,2)
        roundbox(0,76,111*p-12,201,158,13,porcelain,72,3)
        roundbox(0,76,111*p+1,172,147,3,brass,65,3)
    section('Arkadia  /  Selene  •  Belweder i windy','atrium','galeria')
    ark_iglica(0,-109,111*p,56*p,-1,daleko,True)
    section('Arkadia  /  Selene  •  Obserwatorium','wieza','wieza')


def zestaw_arkadii_tn():
    for nr,(nazwa,model) in enumerate((('Helios',ark_helios),
                                      ('Forum',ark_forum),
                                      ('Selene',ark_selene))):
        for daleko in (False,True):
            station('Arkadia-%d%s' % (nr, '-LOD' if daleko else ''),
                    'Arkadia / '+nazwa+(' z daleka' if daleko else ''))
            model(daleko)
