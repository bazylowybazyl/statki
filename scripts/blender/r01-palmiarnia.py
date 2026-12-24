"""Pasaż Terra Novy. Wywołać zestaw_ogrodow_tn() po załadowaniu warsztatu.

Wymiary w metrach, +X zgodnie z kierunkiem jazdy, +Y ku kanałowi.
Obie budowle mają wspólną płytę, aleję spacerową i krawędzie torowiska.
Za początek składu przyjmujemy środek na płaszczyźnie styku z szyną.
"""

ogt_dl = 472.95
ogt_tor = -82
ogt_szyna = 49


witryna_hali = witryna_tn('hala peronu', 11.3, 11.3, 1.35)


def ogt_pasmowy(rzedy, m):
    """Przeciągnięcie jednego profilu, bez wewnętrznych zaślepek na łukach."""
    n = len(rzedy[0])
    k = (len(rzedy)-1)*n
    f = [tuple(reversed(range(n))), tuple(range(k, k+n))]
    for j in range(0, k, n):
        for i in range(n):
            a, b = j+i, j+(i+1)%n
            f.append((a, b, b+n, a+n))
    emit([v for rzad in rzedy for v in rzad], f, m)


def ogt_wstega(x1, x2, przekroj, m):
    """Listwa wzdłuż X, otwarta od strony ściany, do której przylega."""
    n = len(przekroj)
    emit([(x, y, z) for x in (x1, x2) for y, z in przekroj],
         [(i, i+1, i+1+n, i+n) for i in range(n-1)], m)


def ogt_witryna(x, y, z, w, h, m, strona=1):
    a, b = x-strona*w/2, x+strona*w/2
    ogt_wstega(a, b, [(y,z), (y,z+h)], m)


def ogt_powloka(x, y, z, w, r, h, n, zamknij):
    # Zamknięte szklane łuski na osobnym materiale. Blisko przezroczyste,
    # w dalekim LOD zastępuje je wspólna powierzchnia ze światłem wnętrza.
    a,b=x-w/2,x+w/2
    profil=[(y+r*cos(i*pi/n),z+h*sin(i*pi/n)) for i in range(n+1)]
    ogt_wstega(a,b,profil,szklo_ogrodu)
    if zamknij:
        for v in (a,b):
            emit([(v,*p) for p in profil],
                 [tuple(range(n+1)) if v==b else tuple(reversed(range(n+1)))], szklo_ogrodu)


def ogt_loggia():
    # Ławki, szklane drzwi obrotowe i dwie wysokości podcienia.
    L=ogt_dl
    for i in range(18):
        x=L*((i+.5)/18-.5)
        strona=1 if i%2 else -1
        u=x+strona*8.46
        block(u,84.6,1.35,5.6,2.1,4.7,graphite,1.)
        block(u,85.6,1.41,4.2,.36,4.17,witryna_hali)
        for k in (-1,1):
            block(u+2.32*k,85.8,1.41,.2,.39,4.28,brass)
        block(u,85.85,5.32,6.51,2.43,.44,champagne,.41)
        ogt_witryna(u,87.12,5.29,5.61,.238,strip)
        block(x,89.3,1.57,2.12,1.22,1.13,brass,.3)
        block(x,89.3,2.7,1.86,.97,1.08,foliage,.33)
        if i%3==0:
            block(x+3.3,95.35,1.57,4.42,1.28,.45,titan,.23)
            block(x+3.3,95.37,2.02,4.42,1.37,.19,champagne,.27)
        # Polerowana szyba balustrady z dwiema cienkimi listwami.
        block(x,107.5,1.39,.26,.48,1.35,brass)
    block(0,107.43,1.68,L,.14,.12,titan)
    block(0,107.43,2.11,L,.14,.1,champagne)
    block(0,108.31,1.16,L,1.16,.22,graphite)
    ogt_witryna(0,108.93,1.23,L,.11,soft)


def ogt_zaplecze():
    # Głębokość ogrodu podkreśla drugi poziom restauracji widoczny przez drzewa.
    block(0,6.31,24,419,7,.64,champagne)
    block(0,6.41,31.42,415,8.7,1.34,brass)
    block(0,10.72,31.29,415,.3,.49,soft)
    for i in range(23):
        x=(i-11)*18.46
        block(x,9.34,16,1.4,1.57,15.46,brass)
        block(x,10.17,19,.32,.38,11.46,strip)
    for i in range(11):
        x=(i-5)*40.45
        block(x,48.91,16,7.88,2.45,.31,graphite,.78)
        block(x,48.91,16.3,7.15,2.18,1.14,foliage,.95)
        for k in (-1,1):
            block(x+k*4,50.02,16,.47,.47,1.12,strip)


def ogt_podest(blisko):
    # Wspólny ciąg sklepów za kolumnadą i dwa deptaki na różnych wysokościach.
    L = ogt_dl
    block(0,0,0,L,218,1.35,bone)
    block(0,-8,1.35,L,183,8.85,witryna_hali)
    block(0,-3,10.2,L,201,1.8,porcelain)
    ogt_witryna(0,97.6,10.55,L,.69,soft)
    if blisko:
        ogt_loggia()
        block(0,89,1.35,L,11.1,.22,graphite)
        block(0,95,1.35,L,1.1,.22,brass)
        block(0,107.6,2.52,L,.33,.32,brass)
        block(0,83.8,5.75,L,1.1,.47,champagne)
        block(0,84.2,9.3,L,1.8,.61,graphite)
        block(0,86,9.57,L,3,.54,brass)
        for i in range(18):
            u = L*((i+.5)/18-.5)
            block(u,107.6,1.35,.49,.59,1.24,steel)
            block(u,85.3,1.35,1.8,5.2,8.85,champagne)
            # Szyldy i witryny cofnięte pod okap.
            ogt_witryna(u,88.02,6.1,.62,3.8,strip if i%3==0 else brass)
            ogt_witryna(u-7.5,83.7,2.2,9.5,2.43,soft if i%4 else witryna_hali)
            ogt_witryna(u+6,83.7,6.17,7.3,.96,polar if i%5==1 else strip)
            block(u,96,12,.54,.7,1.45,brass)
        block(0,96,13.4,L,.7,.5,champagne)
        # Zgrupowane sylwetki przy barierce wyznaczają skalę między przęsłami.
        for j in range(15):
            for i in range(2+(j%3)):
                x = -217+j*30.4+sin(7*j)*5+i*1.36
                y = 101+3*cos(j+i*1.7)
                h = 1.73+.16*sin(j*9-i)
                z = 1.35
                emit([(x+a,y,z+b*h) for a,b in (
                    (-.25,0),(-.28,.75),(-.09,.85),(-.13,1),(.12,1),
                    (.12,.85),(.3,.72),(.18,0))], [(0,1,2,3,4,5,6,7)], navy if i%2 else void)
    section('TN  /  Aleja spacerowa i witryny', 'aleja', 'nosne')


def ogt_wiadukt(blisko):
    # Szlak magistrali. Tylna krawędź pokrywa się w obu typach przęsła.
    L, y, z = ogt_dl, ogt_tor, ogt_szyna
    block(0,y,z-4.1,L,16.3,1.73,titan)
    block(0,y,z-2.37,L,17.1,.74,porcelain)
    block(0,y,z-1.63,L,15.7,.52,graphite)
    block(0,y,z-1.11,L,13.8,.49,steel)
    for k in (-1,1):
        block(0,y+k*2.85,z-.62,L,1.25,.62,brass)
    ogt_witryna(0,y+8.66,z-2.2,L,.4,strip)
    if blisko:
        for i in range(6):
            x = L*((i+.5)/6-.5)
            block(x,y,12,8.6,13.5,33.2,champagne,2.4)
            for s in (-1,1):
                beam((x,y,27),(x+18*s,y,44.9),12,porcelain,4)
            block(x,y+6.6,14,3,1.1,14,brass)
            ogt_witryna(x,y+7.26,16,.91,9,soft)
            block(x,y,z-5.8,46,16.8,1.7,bone,1)
    else:
        for i in (-1,0,1):
            block(i*L/3,y,12,17,14,33,champagne)
    section('TN  /  Magistrala nad ogrodem', 'wiadukt', 'nosne')


def ogt_drzewo(x,y,z,h,k):
    nasadzenie(x,y,z,h*(.731+.131*cos(k*8.6)),h,k)


def ogt_podglad(x,y,z,h,k,w):
    """Korona z kilkoma przesuniętymi kępami. Baldachim przepuszcza
    światło z wnętrza hali. Każda kępa dostaje nieco inny odcień."""
    m=(sw21_korony,foliage,sw21_listki,lawn)
    a=k*2.39
    r=w*.46
    # Trójkątny pień i cień bez dodatkowej tekstury.
    emit([(x+dx,y+dy,z+b*h) for dx,dy,b in [
        (-.34,-.24,0),(.38,-.24,0),(.04,.31,0),(.14,.08,.56)]],
        [(0,1,3),(1,2,3),(2,0,3)],patina)
    cien=sw21_kolo(x,y,z+.08,r*.42,r*.27,6,a)
    emit(cien,[tuple(range(6))],foliage)
    for j in range(4):
        q=a+2.39*j
        u=x+(0 if not j else r*.57*cos(q))
        v=y+(0 if not j else r*.62*sin(q))
        t=z+h*(.686 if not j else .51+.092*cos(q))
        d=r*(1.09 if not j else .82+.19*cos(q))
        n=6 if not j else 5
        p=[(u,v,t-d*.81)]
        p+=[(u+d*(1+.17*sin(a+i))*cos(b),v+d*sin(b),t+.29*d*cos(a+i))
            for i,b in enumerate(q+2*pi*i/n for i in range(n))]
        p+=[(u+d*.29*cos(q),v+d*.27*sin(q),t+.99*d)]
        emit(p,[(0,1+(i+1)%n,1+i) for i in range(n)]
             +[(n+1,i+1,1+(i+1)%n) for i in range(n)],m[(k+3*j)%4])


def ogt_roslina(x, y, z, k):
    """Nieregularne, wielopłaszczyznowe korony od 8 do 20 metrów."""
    h = skala_tn['drzewoMin']+(skala_tn['drzewoMax']-skala_tn['drzewoMin'])*(.46+.39*sin(k*9.1))
    nasadzenie(x,y,z,h*(.714+.125*cos(k)),h,k)


def ogt_kolebka(x, y, z, w, r, h, przesla, blisko):
    """Szklany dach nad alejką. Dolne pola otwarte optycznie pokazują ogród."""
    n = 14 if blisko else 8
    a, b = x-w/2, x+w/2

    def luk(i, e=0):
        t = i*pi/n
        return y+(r+e)*cos(t), z+(h+e)*sin(t)

    if not blisko:
        ogt_powloka(x,y,z,w,r,h,n,True)
    ile = przesla if blisko else 1
    for j in range(ile+1):
        u = a+w*j/ile
        glowny = j==0 or j==ile
        d = 1.46 if glowny else .89 if j%4==0 else .42
        e = 1.39 if glowny else .89
        # Wąskie żebra pośrednie. Głębszy, ceramiczny łuk zamyka oba portale.
        ogt_pasmowy([[(u+du,*luk(i,od)) for du,od in
                      ((-d,-.86),(d,-.86),(d,e),(-d,e))] for i in range(n+1)],
                    porcelain if glowny else brass if j%4 else champagne)
        if blisko:
            # Podświetlenie ściśle przylega do pierwszych pól łuku.
            q = .41 if glowny else .18
            ogt_wstega(u-q,u+q,[luk(i,e+.08) for i in (0,1)],strip)
            if glowny:
                for s in (1,3,5,7,9,11,13):
                    beam((u,y,z), (u,*luk(s)),.74,brass,4.2)
                block(u,y,z-1.7,4.6,r*2,2.4,brass)
                block(u,y,z-1.1,5.4,r*1.8,.91,strip)
                if r>35:
                    # Lampy w glifach szczytowych widoczne od strony bocznych alei.
                    s = 1 if u==b else -1
                    emit([(u+s*(d+.1),*luk(i,e)) for i in range(n+1) for e in (-.48,.13)],
                         [(j,j+1,j+3,j+2)[::s] for j in range(0,n*2,2)], strip)
    if blisko:
        for i in (3,5,7,9,11):
            v, t = luk(i,.31)
            block(x,v,t-.48,w,1.03 if i!=7 else 2.82,.96,champagne)
        v, t = luk(3,.94)
        block(x,v,t-.25,w,.55,.44,soft)
    block(x,y+r,z-1,w,1.6,1.4,brass)
    ogt_witryna(x,y+r+.92,z-.74,w,.62,strip)


def ogt_palmiarnia(blisko):
    # Ogród ponad pasażem. Ponad koroną dachu widać przejeżdżający skład.
    block(0,39,12,454,104,2.5,witryna_hali)
    block(0,5,14.5,423,5,20,witryna_hali)
    block(0,7.8,17,421,.96,6.6,soft)
    block(0,46,14.5,424,50,1.49,lawn)
    if blisko:
        ogt_zaplecze()
        ogt_witryna(0,8.51,25.9,406,1.6,strip)
        block(0,71.2,14.5,424,1.5,1.1,brass)
        ogt_witryna(0,72.1,15.1,415,.38,strip)
        for i in range(27):
            x = -199+i*15.3+2.8*sin(1.7*i)
            ogt_drzewo(x,34+14*sin(i*.36),15.99,13.4+5.1*sin(4.62*i),13+i)
            ogt_drzewo(x+5.9,60+4*cos(i*1.7),15.99,11.36+3.1*cos(i*4.28),i)
            # Pnie na tle wyższej kondygnacji restauracji.
            ogt_witryna(x,8.48,24.3,11.2,5.3,soft if i%4 else strip)
        for i in range(34):
            x=-204+i*12.3
            # Grupy pieszych pod szkłem i małe kioski na osi opraw.
            for j in range(i%4+1):
                u=x+1.07*j
                v=78+2.3*sin(7.23*i+j)
                h=1.77+.12*sin(2.94*i+j)
                emit([(u+dx,v,14.6+b*h) for dx,b in
                      ((-.21,0),(.21,0),(.28,.71),(.13,.82),(.11,1),(-.11,1),(-.25,.78))],
                      [tuple(range(7))],void if i%3 else navy)
            if i%4==0:
                block(x,69.1,15.93,6,3.8,2.1,patina)
                block(x,69.1,18.03,7,4.7,.67,soft)
        for j in range(18):
            u = -202+j*23.65
            block(u,79,14.5,.51,.51,5.1,brass)
            drum(u,79,19.5,.35,1.3,strip,5,.88)
    ogt_kolebka(0,39,14.5,445,49,28.5,22,blisko)
    section('TN  /  Ogród zimowy i szklana kolebka', 'kolebka', 'ogrod')


def ogt_hala_peronu(blisko):
    # Dwustronna strefa wymiany. Środek przejścia pozostaje wolny na całej
    # długości, łącznie z czołami wiaty i portalami na końcach peronu.
    y = ogt_tor
    for s in (-1,1):
        block(0,y+s*14.75,45.8,369,20,5.7,bone)
        if blisko:
            block(0,y+s*6.51,51.5,364,.71,.12,brass)
            block(0,y+s*11.41,51.5,364,.53,.14,soft)
            for x in (-142,-70,0,70,142):
                block(x,y+s*17.42,51.5,22,3.8,1.31,graphite,1.66)
                block(x,y+s*17.42,52.81,20.1,2.77,.94,foliage)
    n = 12 if blisko else 6
    m = 16 if blisko else 1

    def luk(i, e=0):
        a = i*pi/n
        return y+(23.6+e)*cos(a), 51.5+(21+e)*sin(a)

    if not blisko:
        ogt_powloka(0,y,51.5,346,23.6,21,n,False)
    for j in range(m+1):
        x = 346*(j/m-.5)
        d = 1.53 if j%4==0 else .52
        ogt_pasmowy([[(x+dx,*luk(i,e)) for dx,e in
                      ((-d,-.97),(d,-.97),(d,1.1),(-d,1.1))] for i in range(n+1)],
                    porcelain if j%4==0 else brass)
    if blisko:
        for i in (3,6,9):
            v,z = luk(i,.4)
            block(0,v,z-.6,347,2.1,1.07,brass)
            v,z = luk(i,-.41)
            block(0,v,z-.41,347,.61,.72,strip)
        # Zawieszenie czoła peronu na rozgałęzieniach tej samej estakady.
        for j in range(5):
            x = (j-2)*81
            for s in (-1,1):
                beam((x,y+s*7,33.2),(x,y+s*21,45.8),6,champagne,5)
                block(x,y+s*21,43.9,41,7.5,1.9,titan,2.6)
            block(x,y,45.05,19,44,1.2,steel,4.2)
            ogt_witryna(x,y+24.84,47.26,58,.93,soft)
    section('TN  /  Hala nad torami', 'przystanek', 'peron')


def ogt_dworzec(blisko):
    # Owalna hala odpraw za mniejszą oranżerią. Dwa mostki poprzeczne
    # i szyby po bokach otwierają się na przednią krawędź peronu.
    if blisko:
        roundbox(0,-6,12,339,94,34,witryna_hali,41,5)
        roundbox(0,-7,44,344,99,5.2,porcelain,43,5)
        roundbox(0,-5,49.2,327,90,2.3,brass,40,4)
        roundbox(0,-7,51.5,272,73,3.3,foliage,32,3)
        block(0,42,37,220,4.2,1.86,brass)
        ogt_witryna(0,44.22,37.46,207,.74,strip)
        for i in range(-4,5):
            ogt_roslina(24*i,-4+sin(i)*10,54.8,i+8)
        block(0,60,12,201,58,2.5,witryna_hali)
        block(0,46,16,193,2,7.5,soft)
        for i in range(-9,10):
            ogt_roslina(i*10.4,65+2*cos(i),14.5,18+i)
        ogt_kolebka(0,60,14.5,197,28,22.4,10,True)
        # Emblemat nad wejściem jest powtórzeniem znaku z wieży stoczni.
        block(0,42,38.9,34,7,9.5,graphite,1.1)
        znak(0,45.72,43.3,11,enamel)
        for s in (-1,1):
            u = s*135
            h = 91 if s==-1 else 77
            block(u,-51,45.1,32,20,6.4,champagne,3)
            block(u,-46,51.5,29,25,9.2,witryna_hali,2.3)
            block(u,-44,60.7,31,26,2,porcelain,3)
            roundbox(u,4,12,47,94,h-12,witryna_hali,21,4)
            roundbox(u,2,h,53,97,4.7,porcelain,24,4)
            roundbox(u,-6,h+4.7,37,66,2.72,titan,18,3)
            roundbox(u,-2,h+7.42,30,51,2,vent,14,2)
            # Zaokrąglone windy z przeszkloną szczeliną między dwoma piórami.
            roundbox(u,45,12,32,40,h-14,titan,14,3)
            roundbox(u,56,12,22,25,h-10,witryna_hali,10,3)
            for k in (-1,1):
                block(u+k*15,52,12,7,29,h-8,porcelain,3)
                ogt_witryna(u+k*15,66.63,16,1.32,h-17,soft)
                block(u+k*7,65,13,1.22,8,h-12,brass)
                kabina = h*.54+s*k*13
                block(u+k*4,69,kabina,6,5.9,5.7,soft,1.86)
                block(u+k*4,69,kabina+5.7,6.5,6.24,2.2,champagne,2.21)
            roundbox(u,49,h+1.88,41,53,5.4,porcelain,19,3)
            ogt_witryna(u,75.61,h+3.2,12,1.25,strip)
            drum(u,-17,h+9.42,.77,11,brass,6)
            drum(u,-17,h+20.42,.94,1.57,alert,6)
    else:
        block(0,-7,12,339,94,34,witryna_hali,29)
        block(0,-7,46,341,98,5.5,porcelain,31)
        block(0,62,12,197,51,18,szklo_ogrodu)
        ogt_witryna(0,87.6,14,190,8,soft)
        for s in (-1,1):
            h = 91 if s==-1 else 77
            block(135*s,4,12,47,105,h-12,witryna_hali,16)
            block(135*s,4,h,53,110,7,porcelain,18)
    section('TN  /  Hala przesiadkowa z windami', 'dworzec', 'dworzec')


def ogt_pudlo(x, szer, wysokosc, blisko):
    """Przekrój pięcioczłonowego ekspresu, w tym zwężające się czoła."""
    if blisko:
        obrys = ((-.72,0),(.72,0),(1,.19),(1,.73),(.91,.89),(.59,1),
                 (-.59,1),(-.91,.89),(-1,.73),(-1,.19))
    else:
        obrys = ((-1,0),(1,0),(1,.82),(.61,1),(-.61,1),(-1,.82))
    return [(x,szer*y,1.13+(wysokosc-1.13)*z) for y,z in obrys]


def ogt_wagon(j, blisko):
    kierunek = 1 if j>0 else -1
    kabina = abs(j)==2
    if kabina:
        s = kierunek
        w = (45.45,58.8)
        rzedy = [(45.45,4.14,8.48),(59.8,4.14,8.48),
                 (69.4,3.52,4.96),(73.22,2.01,3.13)]
        if not blisko:
            rzedy.pop(2)
        ogt_pasmowy([ogt_pudlo(s*u,d,h,blisko) for u,d,h in rzedy[::s]],porcelain)
        # Klin oszklenia czołowego i światła wskazujące kierunek jazdy.
        if blisko:
            emit([(s*x,s*y,z) for x,y,z in
                  ((60.2,-2.36,8.41),(68.7,-1.89,5.3),(68.7,1.89,5.3),(60.2,2.36,8.41))],
                 [(0,1,2,3)],glass)
            for k in (-1,1):
                p = [(s*u,s*k*y,z) for u,y,z in
                     ((59.72,4.17,6.35),(67.2,3.72,4.29),(65.8,3.83,3.45),(59.72,4.17,3.45))]
                emit(p, [(0,1,2,3) if k>0 else (3,2,1,0)], glass)
            block(s*72.76,0,1.68,1.2,3.86,1.07,graphite,.35)
        for k in (-1,1):
            lampa = polar if s>0 else alert
            if blisko:
                block(s*73.38,k,1.89,.24,1.12,.52,lampa)
            else:
                emit([(s*73.5,k+s*dy,z) for dy,z in
                      ((-.67,1.72),(.67,1.72),(.67,2.53),(-.67,2.53))],
                     [(0,1,2,3)],lampa)
        a,b = min(s*w[0],s*w[1]), max(s*w[0],s*w[1])
    else:
        x = j*30
        a, b = x-14.55,x+14.55
        ogt_pasmowy([ogt_pudlo(u,4.14,8.48,blisko) for u in (a,b)], porcelain)
        if blisko:
            block(x,0,8.46,18,4.74,.81,steel,1.09)
            block(x,0,9.27,13.3,3.71,.19,vent,1.38)
        else:
            block(x,0,8.48,18,4.74,.98,steel)

    for k in (-1,1):
        if blisko:
            ogt_witryna((a+b)/2,k*4.16,3.36,b-a,3.02,void,k)
            n = 4 if kabina else 9
            for i in range(n):
                u = a+(b-a)*((i+.5)/n)
                ogt_witryna(u,k*4.19,3.69,(b-a)/n-.52,2.25,
                            soft if (j*4+i)%6 else strip,k)
            ogt_witryna((a+b)/2,k*4.17,2.73,b-a,.31,brass,k)
            for u in (a+1.6,b-1.6):
                block(u,k*4.09,2.73,2.21,.26,3.98,champagne)
                ogt_witryna(u,k*4.25,3.97,1.4,1.82,glass,k)
        else:
            ogt_witryna((a+b)/2,k*4.25,3.5,b-a,2.73,soft,k)
    if blisko:
        for u in ((49.6*kierunek,64*kierunek) if kabina else (a+4.4,b-4.4)):
            block(u,0,0,5.6,6.63,1.84,graphite,.92)
            for k in (-1,1):
                block(u,k*3.23,.52,4.27,.64,.91,titan)
    else:
        block((a+b)/2,0,0,b-a-2,6.5,1.2,graphite)
    if j<2 and blisko:
        block((j+.5)*30,0,1.54,1.34,7.63,6.44,void,.63)
    section('TN  /  Ekspres   •   człon %d' % (j+3), 'czlon-%d' % (j+3), 'pojazd')


def zestaw_ogrodow_tn():
    for blisko in (True,False):
        lod = '' if blisko else '-LOD'
        station('Ogrod'+lod, 'Aleja oranżerii')
        ogt_podest(blisko)
        ogt_wiadukt(blisko)
        ogt_palmiarnia(blisko)
        if blisko:
            witryny_tn(False)
        station('Peron'+lod, 'Dworzec i ogrody zimowe')
        ogt_podest(blisko)
        ogt_wiadukt(blisko)
        ogt_hala_peronu(blisko)
        ogt_dworzec(blisko)
        if blisko:
            witryny_tn(True)
            station('Ogrod-Szklo','Szklarnia nad pasażem')
            ogt_powloka(0,39,14.5,445,49,28.5,14,True)
            section('TN  /  Powłoka ogrodu', 'kolebka', 'szklo')
            station('Peron-Szklo','Powłoki nad torami')
            ogt_powloka(0,ogt_tor,51.5,346,23.6,21,12,False)
            section('TN  /  Powłoka stacji', 'przystanek', 'szklo')
            ogt_powloka(0,60,14.5,197,28,22.4,14,True)
            section('TN  /  Powłoka ogrodu zimowego', 'dworzec', 'szklo')
        station('Kolej'+lod, 'Ekspres nad kanałem')
        for j in range(-2,3):
            ogt_wagon(j,blisko)
