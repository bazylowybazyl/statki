"""Loggie przy zewnętrznej krawędzi tarasu. Wczytać po r01-bulwar.py.
Pokład pieszy na Z=10,5 m. Wolny pas od Y=225 do Y=237 m jest wspólny
dla trzech przekrojów bulwaru. Współrzędne w metrach, +Y ku kanałowi.
"""

log21_Z = 3*PIETRO_TN


def log21_sekcja(i, kod, nazwa, rodzaj='nosne'):
    section(f'TN  /  Loggia {i}  /  {nazwa}', f'l{i}-{kod}', rodzaj)


def log21_aleja(i, wyjscia, lod):
    L, h = bul21_L, log21_Z
    # Podstawowy profil ma taki sam wymiar i materiał po obu stronach szwu.
    block(0,245.5,h-5.87,L,2,1.64,strip)
    if lod:
        block(0,232.5,h-6.65,L,25.5,6.65,champagne)
        block(0,214,h-4.25,L,15,3.38,foliage)
        block(0,241,h-.14,L,1.3,1.75,brass)
        for k in range(4):
            block(L*((k+.5)/4-.5),231,-6,39,20,13,champagne)
    else:
        block(0,231,h-3.7,L,23,3.7,porcelain)
        block(0,234,h-6.65,L,23,3.1,graphite)
        # Boczne prowadnice, kasetony, okap i poręcz. Żaden słup nie przecina
        # dwunastometrowego pasa ani wyjść z pochylni po stronie ogrodu.
        for s in (-1, 1):
            block(0,231+s*6.7,h-.11,L,.81,.2,brass)
        block(0,241,h+1.24,L,1.15,.42,brass)
        block(0,241.5,h+1.11,L,.52,.33,soft)
        for k in range(24):
            if k % 3 == 1:
                continue
            x = L*((k+.5)/24-.5)
            block(x,241,h-.14,1.13,1.15,1.6,patina)
        for k in range(8):
            x = L*((k+.5)/8-.5)
            block(x,231,-7,16,19,14,champagne)
            for s in (-1,1):
                beam((x+4*s,211,-4), (x+24*s,241,5), 4.5, bone, 5)
            block(x,241.25,-1,3.5,2.1,6.65,soft)
            block(x,241.08,7,3.5,2.1,5.51,champagne)
        a = -L/2
        for nr, b in enumerate((*wyjscia, L/2+9)):
            w = b-a-9
            x = a+w*.5
            block(x,221.6,h+1.18,w,1.25,.58,brass)
            block(x,221.6,h-.25,w,.55,1.54,szklo_ogrodu)
            # Pojemniki z drzewami podwieszone poniżej wewnętrznej poręczy.
            n = max(1, round(w/171))
            for j in range(n):
                u = a+(j+.5)*w/n
                szer = min(127,w/n-18)
                roundbox(u,214,h-5.1,szer+5,18,4,champagne,8,1)
                roundbox(u,214,h-1.3,szer,15,1.5,foliage,6.8,1)
                for k in range(int(szer/15)):
                    X = u+(k-(int(szer/15)-1)/2)*15
                    seed = 41*i+17*nr+7*j+k
                    nasadzenie(X,214+sin(seed),h+.16,6+seed%4,8+seed%7,seed)
            a = b+9
    log21_sekcja(i,'aleja','Widokowy ciąg pieszy')


def log21_rampa(i, nr, x0, x1, luk, lod):
    # Wejście styka się z zaokrągleniem istniejącego balkonu poza ławką
    # i ogrodem. Profil zwalnia na obu końcach, u dołu wtapia się w alejkę.
    h, g = 6*PIETRO_TN+(1.98 if lod else 2.45), log21_Z
    n = 3 if lod else 6
    os = [(x0,22.7,h)]
    for j in range(n+1):
        t = j/n
        f = t*t*(3-2*t)
        os.append((x0+(x1-x0)*f+luk*sin(pi*t)**2, 34+174*t, h+(g-h)*f))
    os.append((x1,221.2,g-.04))
    bul21_pas(os, 6.7, -2.91, 0, bone)
    if not lod:
        for s in (-1,1):
            bul21_pas(os, .84, -3.72, .03, brass, 6.11*s)
            bul21_pas(os, .48, 1.02, 1.38, soft, 6.11*s)
        for j, (x, y, z) in enumerate(os):
            if j % 2:
                continue
            a = os[max(0,j-1)]
            b = os[min(n,j+1)]
            r = 6.11/math.hypot(b[0]-a[0], b[1]-a[1])
            for s in (-1,1):
                block(x+s*(a[1]-b[1])*r,y+s*(b[0]-a[0])*r,z-.2,.88,.88,1.37,patina)
            if j in (2, 4, 6):
                # Dolna krawędź smukłych podpór zagłębia się w pochyły dach.
                drum(x,y,-4.2,5.5,z+1.8,champagne,5,3.9)
                block(x,y,z-5.12,9.5,9.5,2.3,graphite)
                block(x,y+4.4,1,1.47,1.6,z-5.7,strip)
            if j == 4:
                # Wiszący ogród na zakręcie nad szklanym dachem.
                u = (-1 if nr == 0 and i != 2 else 1)*r*3
                X, Y = x+(b[1]-a[1])*u, y+(a[0]-b[0])*u
                drum(X,Y,z-5,14,4.1,champagne,8)
                drum(X,Y,z-1.1,12,1.24,foliage,8)
                for s in (-1, 1):
                    nasadzenie(X,Y+4.8*s,z+.05,6.25,9.4+s,31*i+5*nr+s+3)
    log21_sekcja(i,'pochylnia-'+str(nr),'Pochylnia '+str(nr),'lacznik')


def log21_swietlik(i, nr, x, y, w, d, h, kat, lod):
    # Świetlik soczewkowy. Równoleżniki formują krzywiznę podwójnie giętego
    # szkła. Patynowane żebra spływają od latarni na dachu do złotej opaski.
    pocz = len(V)
    r, t = w/2, d/2
    n = 8 if lod else 20
    p = [(cos(2*pi*j/n), sin(2*pi*j/n)) for j in range(n)]
    def poziom(z, k):
        return (z, r*k, t*k, 0, 0)
    if lod:
        hull(p, [poziom(-4.5,1.07), poziom(h*.6,.86), poziom(h,.31)], szklo_ogrodu)
    else:
        hull(p, [poziom(-4.5,1.03),poziom(2,1.07)], graphite)
        hull(p, [poziom(1.81,1.04),poziom(3.21,1.04)], strip)
        hull(p, [poziom(3,1.053),poziom(5.5,1.035)], champagne)
        warstwy = [(4.8,1), (h*.59,.87), (h*.88,.58), (h-.92,.28)]
        hull(p, [poziom(z,k) for z,k in warstwy], szklo_ogrodu)
        hull(p, [poziom(h-1.25,.31),poziom(h+.5,.28)], brass)
        # Trzy pasma przekrywają ogród pomiędzy kolejnymi kratownicami.
        for j in range(10):
            a = j*pi/5
            os = [(r*k*cos(a),t*k*sin(a),z) for z,k in warstwy]
            line(os, 1.91 if j % 3 else 3.2, brass if j % 3 else champagne)
        for s in (-1, 1):
            block(s*.11*r,0,h+.25,.13*r,.31*t,1.13,szklo_ogrodu,1.9)
    c, s = cos(kat), sin(kat)
    for j in range(pocz, len(V)):
        u,v,z = V[j]
        V[j] = (x+c*u-s*v,y+s*u+c*v,z)
    log21_sekcja(i,'swietlik-'+str(nr),'Oko ogrodu '+str(nr),'ogrod')



def log21_lukarna(i, nr, x, y, w, d, h, lod):
    # Okno od strony kanału wznosi się wyżej niż przeszklenie od bulwaru.
    g = 5*PIETRO_TN
    r = .5*w
    if lod:
        block(x, y, -5, w+1, d+2, g+5.25, glazing)
        block(x, y, g-2.6, w+9, d+8, 4.8, champagne)
    else:
        roundbox(x,y,-5,w+5,d+4,g+5,glazing,17,2)
        roundbox(x,y,g-2.6,w+9,d+8,1.8,strip,19,2)
        roundbox(x,y,g-1,w+11,d+10,3.3,porcelain,19,2)
        for s in (-1, 1):
            block(x+s*(r+2),y,0,5,d*.52,g,patina,2)
            block(x+s*(r+4.4),y,1,1.44,d*.3,g-3,soft)
    n = 4 if lod else 9
    p = [(cos(j*pi/n),sin(j*pi/n)) for j in range(n+1)]
    def dach(osi, m, szer=0, wz=0):
        v = []
        for t in osi:
            a = (r-4)*(1-.19*t*t)+szer
            b = (h-g)*(1-.36*(.5-t*.5))+wz
            v.extend((x-a*u,y+d*.46*t,g+b*e) for u, e in p)
        k = n+1
        f = [tuple(reversed(range(k))), tuple(range(len(v)-k, len(v)))]
        for j in range(0,len(v)-k,k):
            for l in range(k):
                a, b = l+j, j+(l+1) % k
                f.append((a,b,b+k,a+k))
        emit(v, f, m)
    dach([-1,0,1] if lod else [-1,-.5,0,.5,1], szklo_ogrodu)
    if not lod:
        for t in (-1,-.5,0,.5,1):
            u = 1.37/(.46*d)
            dach([t-u,t+u], brass if abs(t)<.8 else champagne, 1.3, 1.2)
        for s in (-1,1):
            # Kołnierz lukarny przechodzi w podświetlone police po obu stronach.
            pts = [(x+s*(r-5)*(1-.19*t*t), y+d*.46*t, g+3) for t in (-1,-.5,0,.5,1)]
            line(pts,1.83,brass)
        # Złoty maswerk i okrągłe okno zamykają łuk od strony kanału.
        yf, z = y+d*.46+1.5, g+.41*(h-g)
        cyl_y(x,yf,z,(h-g)*.27,2.4,patina,12)
        cyl_y(x,yf+1.17,z,(h-g)*.21,1.02,glazing,12)
        for s in (-1,1):
            for j in (0,1):
                X = x+s*(h-g)*.25
                beam((X,yf,z-4*j), (x+s*(r*.54-j*5),yf,z+2-4*j),
                     1.89, strip if not j else brass, 2.32)
    log21_sekcja(i,'lukarna-'+str(nr),'Lukarna '+str(nr),'ogrod')


def zestaw_loggii_tn():
    # Wyjścia od strony podniesionych balkonów omijają nasadzenia i barierkę.
    # Od lewej podajemy X wejścia, X wyjścia i strzałkę łuku w metrach.
    dojscia = (((-220,-177,10), (236,178,-9)),
               ((-164,-235,-8), (58,202,9)),
               ((-265,-317,-5), (102,65,21)))
    # X, Y, szerokość, głębokość i wysokość. Ostatni parametr świetlika
    # wyznacza skos jego osi względem linii ścieżki.
    swietliki = (((0,112,300,129,36,.063),),
                 ((-358,107,171,126,31,-.23), (323,117,233,100,24,.131)),
                 ((-100,116,246,126,42,-.129),))
    lukarny = (((-352,112,156,126,57), (346,111,176,103,46)),
               ((-49.5,126,205,120,67),),
               ((-386,107,102,107,39), (290,107,246,126,68)))
    for i, rampy in enumerate(dojscia):
        for lod in (False, True):
            station(f'Loggia-{i}' + ('-LOD' if lod else ''), 'Aleja widokowa')
            log21_aleja(i, [r[1] for r in rampy], lod)
            for nr, dane in enumerate(rampy):
                log21_rampa(i, nr, *dane, lod)
            for nr, dane in enumerate(swietliki[i]):
                log21_swietlik(i, nr, *dane, lod)
            for nr, dane in enumerate(lukarny[i]):
                log21_lukarna(i, nr, *dane, lod)
