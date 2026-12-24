"""Terra Nova • wyposażenie budowli technicznych: bramy, żaluzje, zbiorniki, wentylatory, pomosty, żurawie, kabiny.
Ładować po r01-terra-nova.py. Metry, Z w górę. `f` = zwrot lica: +1 patrzy ku +Y, -1 ku -Y. `y` = płaszczyzna ściany,
detale wystają przed nią. `lod=True` daje tę samą sylwetę i barwę z kilku brył.

Ściany z materiałem `technika` dostają podział na płyty, żaluzje, rury i włazy z arkusza gry (src/3d/ringStocznia/technikaTN.js),
więc gładka bryła nie potrzebuje osobnych spoin. Okna mieszkań (`glazing`) nie należą do tych budowli: tam, gdzie ktoś pracuje,
jest jeden pas `sterownia`, a sklepy i przystanki miasta mają `witryna_*`.
"""

technika = mat('TN • ściana techniczna', (.60,.545,.45),.3,.45)
technika_c = mat('TN • ściana techniczna, ciemna', (.235,.265,.30),.5,.45)
sterownia = mat('TN • pas sterowni', (.09,.12,.13),.5,.2)
wnetrze = mat('TN • wnętrze hali', (.62,.34,.135),.1,.5,.6)
wnetrze_c = mat('TN • wnętrze hali, cień', (.21,.115,.05),.1,.5,.3)
wnetrze_m = mat('TN • maszyna w hali', (.92,.66,.38),.3,.4,.7)
granat = mat('TN • lakier granatowy', (.034,.078,.165),.4,.36)
bruk = mat('TN • bruk nabrzeża', (.205,.20,.19),.2,.6)
KODY_TECHNIKI = {technika:.41, technika_c:.41, sterownia:.26, wnetrze:.61, wnetrze_c:.61, wnetrze_m:.61}


def witryna_tn(nazwa, pole, pietro, dol):
    """Szkło sklepów: szerokość pola i wysokość kondygnacji w metrach, `dol` = poziom podłogi. Liczby jadą w barwie (kod .44)."""
    m = mat('TN • witryna ' + nazwa, (pole/200, pietro/200, dol/pietro % 1), .5, .2)
    KODY_TECHNIKI[m] = .44
    return m


def tek_lico(x, y, z, w, h, m, f=1):
    a = w/2
    p = [(x-a,y,z),(x-a,y,z+h),(x+a,y,z+h),(x+a,y,z)]
    emit(p if f > 0 else p[::-1], [(0,1,2,3)], m)


def tek_plat(x, y, z, w, d, m):
    a, b = w/2, d/2
    emit([(x-a,y-b,z),(x+a,y-b,z),(x+a,y+b,z),(x-a,y+b,z)], [(0,1,2,3)], m)


def tek_przed(x, y, z, w, d, h, m, f, cut=0, bevel=0):
    """Bryła przyklejona tyłem do ściany `y`, wystaje o `d`."""
    block(x, y+f*d/2, z, w, d, h, m, cut, bevel)


def tek_pas(a, b, m):
    n = len(a)
    emit(a+b, [(i,(i+1) % n,(i+1) % n+n,i+n) for i in range(n)], m)


def tek_brama(x, y, z, w, h, f, otwarta=False, lod=False, g=30, wzor=0):
    """Portal z kamienną ramą, mosiężnym okuciem i lampą pod daszkiem. Zamknięty ma segmenty, otwarty oświetlone wnętrze.
    `wzor` otwartej: 0 walec na łożu, 1 kasety na regale, 2 dwie pionowe pompy. Zamkniętej: 0 segmenty, 1 dwa skrzydła z ryglami."""
    r = .11*w+4
    if lod:
        tek_przed(x, y, z, w+2*r, g, h+r, porcelain, f)
        tek_lico(x, y+f*(g+1), z, w, h, wnetrze if otwarta else granat, f)
        tek_lico(x, y+f*(g+2), z+h+r*.3, w*.66, max(4,r*.3), strip, f)
        return
    for s in (-1,1):
        tek_przed(x+s*(w+r)/2, y, z, r, g, h, porcelain, f, min(7,g*.3))
        tek_lico(x+s*(w/2-1.6), y+f*(g-3), z, 3.2, h, brass, f)
        tek_lico(x+s*(w+r)/2, y+f*(g+.6), z+h*.2, r*.24, h*.34, aqua if s < 0 else soft, f)
    tek_przed(x, y, z+h, w+2*r, g+5, r*1.05, porcelain, f, 7, 4)
    tek_przed(x, y+f*(g+5), z+h+r*.5, w*.74, 13, 5, graphite, f)
    tek_przed(x, y+f*(g+6), z+h+r*.5-5, w*.66, 9, 5, strip, f)
    tek_lico(x, y+f*(g-2.6), z+h-3.4, w, 3.4, brass, f)
    if otwarta:
        # Wnętrze: tylna ściana, dwa boki, podłoga i strop z oprawami, w środku walec na łożu i belka suwnicy.
        a, b = y+f*.8, y+f*(g-4)
        tek_lico(x, a, z, w, h, wnetrze, f)
        for s in (-1,1):
            q = [(x+s*w/2,a,z),(x+s*w/2,b,z),(x+s*w/2,b,z+h),(x+s*w/2,a,z+h)]
            emit(q if s*f > 0 else q[::-1], [(0,1,2,3)], wnetrze_c)
        for k in range(1,4):
            tek_przed(x+w*(k/4-.5), y, z, w*.022, 4, h*.86, wnetrze_c, f)
        tek_przed(x, y, z+h*.74, w*.96, 9, h*.055, signal, f)
        tek_przed(x+w*.18, y, z+h*.6, w*.12, 14, h*.15, signal, f)
        if wzor == 1:
            for i in range(4):
                for j in range(2+(i*5) % 2):
                    tek_przed(x+(i-1.5)*w*.215, y, z+h*(.05+.2*j), w*.19, g*.62, h*.175, (ochre,wnetrze_m,granat)[(i+2*j) % 3], f)
        elif wzor == 2:
            for k in (-1,1):
                drum(x+k*w*.2, y+f*g*.5, z+h*.06, min(g*.42,w*.12), h*.42, wnetrze_m, 10)
                drum(x+k*w*.2, y+f*g*.5, z+h*.48, min(g*.3,w*.08), h*.08, brass, 8)
                drum(x+k*w*.2, y+f*g*.5, z, min(g*.48,w*.15), h*.06, graphite, 10)
            tek_przed(x, y, z+h*.16, w*.3, g*.4, h*.07, steel, f)
        else:
            cyl_x(x-w*.06, y+f*g*.5, z+h*.3, h*.155, w*.56, wnetrze_m, 10)
            for k in (-1,0,1):
                cyl_x(x-w*.06+k*w*.2, y+f*g*.5, z+h*.3, h*.175, w*.035, brass, 10)
            tek_przed(x-w*.06, y, z, w*.62, g*.82, h*.13, graphite, f)
        for k in (-1,0,1):
            tek_przed(x+k*w*.3, y, z+h*.93, w*.2, g*.6, h*.03, strip, f)
    else:
        tek_lico(x, y+f*g*.4, z, w, h, graphite if wzor else granat, f)
        if wzor:
            for k in (-1,1):
                tek_przed(x+k*w*.25, y+f*g*.4, z+h*.05, w*.43, 4, h*.86, steel, f, w*.05)
                tek_przed(x+k*w*.25, y+f*(g*.4+4), z+h*.38, w*.36, 3, h*.08, signal, f)
                tek_przed(x+k*w*.07, y+f*(g*.4+4), z+h*.3, w*.03, 5, h*.3, brass, f)
        else:
            for k in range(1,6):
                tek_przed(x, y+f*g*.4, z+h*k/6-1.3, w, 2.4, 2.6, steel, f)
            for k in (-1,1):
                tek_przed(x+k*w*.25, y+f*g*.4, z, 3, 3.2, h, brass, f)
    tek_przed(x, y, z-1, w, g+3, 3.4, signal, f)


def tek_zaluzja(x, y, z, w, h, f, n=7, lod=False, rama=brass):
    if lod:
        tek_lico(x, y+f*4, z, w, h, rama, f)
        tek_lico(x, y+f*5, z+h*.06, w*.94, h*.88, vent, f)
        return
    r = max(3, h*.05)
    tek_lico(x, y+f*1.2, z, w, h, void, f)
    for s in (-1,1):
        tek_przed(x+s*(w+r)/2, y, z-r, r, 13, h+2*r, rama, f)
        tek_przed(x, y, z+(h if s > 0 else -r), w, 13, r, rama, f)
    for i in range(n):
        c = z+h*(i+.5)/n
        t = h/n*.34
        a = [(x-w/2,y+f*2,c+t),(x-w/2,y+f*11,c-t*.7),(x-w/2,y+f*11,c-t*1.05),(x-w/2,y+f*2,c+t*.6)]
        b = [(x+w/2,v,u) for _,v,u in a]
        if f > 0:
            a, b = b, a
        tek_pas(a, b, steel)
    for s in (-1,1):
        tek_przed(x+s*w/6, y, z, 3, 12, h, titan, f)


def tek_zebra(x, y, z, w, h, d, n, f, lod=False):
    """Wymiennik ciepła: pionowe żebra między dwoma mosiężnymi kolektorami. `y` = ściana, wystaje o `d`."""
    if lod:
        tek_przed(x, y, z, w, d*.8, h, steel, f)
        tek_przed(x, y, z+h*.94, w*1.03, d*1.1, h*.1, brass, f)
        return
    tek_przed(x, y, z, w, d*.35, h, void, f)
    for i in range(n):
        tek_przed(x+w*((i+.5)/n-.5), y+f*d*.2, z+h*.05, w/n*.36, d*.7, h*.9, steel if i % 4 else titan, f)
    for t in (.04,.96):
        cyl_x(x, y+f*d*.55, z+h*t, d*.3, w*1.05, brass, 8)
    for s in (-1,1):
        cyl_x(x+s*w*.525, y+f*d*.55, z+h*.96, d*.38, d*.3, titan, 8)


def tek_szafa(x, y, z, w, h, f, n=3, lod=False):
    """Rozdzielnia: granatowe drzwi w ramie, nad nimi wiązka przewodów."""
    if lod:
        tek_lico(x, y+f*4, z, w, h, brass, f)
        tek_lico(x, y+f*5, z+h*.06, w*.94, h*.88, granat, f)
        return
    tek_przed(x, y, z-3, w+7, 7, h+6, brass, f, 4)
    for i in range(n):
        u = x+w*((i+.5)/n-.5)
        tek_przed(u, y+f*7, z+2, w/n*.86, 5, h*.72, granat, f, 2)
        tek_przed(u, y+f*12, z+h*.52, w/n*.5, 1.5, h*.1, steel, f)
        tek_przed(u+w/n*.3, y+f*12, z+h*.28, w/n*.07, 3, h*.13, brass, f)
    for i in range(2*n+1):
        tek_przed(x+w*((i+.5)/(2*n+1)-.5), y+f*7, z+h*.76, w/n*.14, 5, h*.24, ochre if i % 3 == 1 else titan, f)
    tek_lico(x, y+f*13, z+h*.7, w*.8, h*.025, strip, f)


def tek_sklepienie(x, y, z, w, gleb, h, m, n=8):
    """Dach kolebkowy wzdłuż X, od spodu otwarty."""
    p = [(-gleb/2*cos(pi*i/n), h*sin(pi*i/n)) for i in range(n+1)]
    k = n+1
    emit([(x+u,y+a,z+b) for u in (-w/2,w/2) for a,b in p],
         [(i,k+i,k+i+1,i+1) for i in range(n)]+[tuple(range(k)),tuple(reversed(range(k,2*k)))], m)


def tek_krzew(x, y, z, r, h, m, obrot=0.):
    """Zaokrąglona korona: trzy pierścienie i czubek. Ostrosłupy w rzędzie wyglądały sztucznie."""
    q = [(x+r*k*cos(obrot+a*pi/3),y+r*k*.85*sin(obrot+a*pi/3),z+h*t) for k,t in ((.62,0),(1,.4),(.66,.82)) for a in range(6)]+[(x,y,z+h)]
    fs = [(b*6+a,b*6+(a+1) % 6,b*6+6+(a+1) % 6,b*6+6+a) for b in range(2) for a in range(6)]
    emit(q, fs+[(12+a,12+(a+1) % 6,18) for a in range(6)], m)


def tek_poz(x, y, z, r=4., h=26):
    """Czerwona lampa pozycyjna na maszcie."""
    drum(x, y, z, r*.34, h, steel, 5)
    drum(x, y, z+h, r, r*1.5, alert, 6, r*.7)


def tek_dach(x, y, z, w, gleb, m, lod=False, nr=0):
    """Ciemne pole dachu z osprzętem: klapa, kanał, dwie skrzynie, czasem lampa pozycyjna. Bez niego dach jest pustą kremową płytą."""
    block(x, y, z, w, gleb, 2.6, m, 0 if lod else min(w,gleb)*.14)
    if lod:
        block(x+w*.06, y+gleb*.2, z+2.6, w*.5, gleb*.16, 9, titan)
        return
    s = -1 if nr % 2 else 1
    block(x-s*w*.3, y-gleb*.12, z+2.6, w*.15, gleb*.36, 6, steel, 3)
    block(x-s*w*.3, y-gleb*.12, z+8.6, w*.11, gleb*.28, 1.6, signal if nr % 3 == 0 else brass, 2)
    block(x+s*w*.08, y+gleb*.25, z+2.6, w*.5, gleb*.13, 10, titan, 2)
    for i in range(4):
        block(x+s*w*(.08+(i-1.5)*.13), y+gleb*.25, z+2.6, w*.018, gleb*.17, 12, brass)
    for i in range(2):
        block(x+s*w*(.02+.2*i), y-gleb*.17, z+2.6, w*.13, gleb*.26, 9+5*i, vent if i else bone, 3)
    if nr % 2 == 0:
        tek_poz(x+s*w*.42, y-gleb*.36, z+2)


def tek_latarnia(x, y, z, f=1, h=30):
    """Lampa robocza nabrzeża. Plamę światła pod nią liczy materiał przęseł w tym samym rytmie (`pomost` w przesla21.js)."""
    block(x, y, z, 6, 6, 2.4, graphite)
    drum(x, y, z+2, 1.3, h, brass, 5, .9)
    block(x, y-f*6, z+h, 4, 17, 2.4, graphite)
    block(x, y-f*9, z+h-1.7, 3.4, 10, 1.7, strip)


def cyl_x(x, y, z, r, length, m, n=12, r2=None):
    start = len(V)
    drum(0, 0, -length/2, r, length, m, n, r2)
    for i in range(start, len(V)):
        a,b,c = V[i]
        V[i] = (x+c, y+a, z+b)


def tek_obrot(x, y, z, profil, m, n, os='z'):
    """Bryła obrotowa z profilu [(promień, wzdłuż osi)], bieguny jako punkty o promieniu zero."""
    def punkt(r, h, i):
        a = 2*pi*i/n
        u, v = r*cos(a), r*sin(a)
        return (x+u,y+v,z+h) if os == 'z' else (x+h,y+u,z+v)
    v, f, w = [], [], []
    for r,h in profil:
        w.append([len(v)] if r < 1e-6 else list(range(len(v),len(v)+n)))
        v.extend([punkt(0,h,0)] if r < 1e-6 else [punkt(r,h,i) for i in range(n)])
    for a,b in zip(w,w[1:]):
        for i in range(n):
            j = (i+1) % n
            p = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            f.append(tuple(dict.fromkeys(p)))
    emit(v, f, m)


def tek_kula(x, y, z, r, f, lod=False, m=porcelain):
    """Zbiornik kulisty: mosiężna obręcz od strony kanału, dwie podpory w kształcie A, zawór na szczycie. `z` = środek."""
    n, k = (8,4) if lod else (16,8)
    tek_obrot(x, y, z, [(r*sin(pi*i/k),-r*cos(pi*i/k)) for i in range(k+1)], m, n)
    if lod:
        cyl_y(x, y, z, r*1.05, r*.16, brass, 10)
        block(x, y, z-r*1.34, r*1.2, r*.9, r*.5, graphite)
        return
    w = 20
    prof = [(r*1.005,-.075*r),(r*1.085,-.075*r),(r*1.085,.075*r),(r*1.005,.075*r)]
    v = [(x+q*cos(2*pi*i/w), y+u, z+q*sin(2*pi*i/w)) for i in range(w) for q,u in prof]
    fs = []
    for i in range(w):
        a, b = i*4, (i+1) % w*4
        for j in range(3):
            fs.append((a+j,a+(j+1),b+(j+1),b+j))
    emit(v, fs, brass)
    for s in (-1,1):
        for d in (-.42,.42):
            beam((x+s*r*.98,y,z-r*.18),(x+s*r*1.16,y+d*r,z-r*1.36), r*.12, brass)
        block(x+s*r*1.16, y, z-r*1.4, r*.24, r*1.1, r*.12, bone, 3)
        block(x+s*r*1.075, y, z-r*.13, r*.13, r*.3, r*.26, brass, 3)
        beam((x+s*r*1.02,y,z-r*.1),(x-s*r*.1,y+f*r*.9,z-r*.52), r*.035, brass, n=4)
    drum(x, y, z+r*.985, r*.17, r*.09, brass, 8)
    drum(x, y, z+r*1.07, r*.09, r*.1, titan, 8)
    drum(x, y, z-r*1.38, r*.3, r*.46, titan, 10, r*.42)


def tek_kapsula(x, y, z, r, dl, m=porcelain, lod=False):
    """Zbiornik leżący wzdłuż X na dwóch siodłach. `z` = oś."""
    e = dl/2
    tek_obrot(x, y, z, [(0,-e),(r*.62,-e+r*.16),(r,-e+r*.62),(r,e-r*.62),(r*.62,e-r*.16),(0,e)], m, 7 if lod else 12, 'x')
    if lod:
        block(x, y, z-r*1.3, dl*.7, r, r*.6, graphite)
        return
    for s in (-1,1):
        cyl_x(x+s*dl*.27, y, z, r*1.05, r*.22, brass, 12)
        block(x+s*dl*.27, y, z-r*1.32, r*.42, r*1.7, r*.78, bone, 2)
    drum(x, y, z+r*.95, r*.2, r*.26, steel, 8)


def tek_pion(x, y, z, r, h, m=porcelain, lod=False, f=1):
    """Zbiornik stojący z kopułą, opaskami i drabiną od strony lica."""
    n = 8 if lod else 12
    tek_obrot(x, y, z, [(0,0),(r,0),(r,h-r*.42),(r*.66,h-r*.1),(0,h)], m, n)
    if lod:
        drum(x, y, z+h*.55, r*1.03, h*.05, brass, 8)
        return
    for k in (.16,.5,.82):
        drum(x, y, z+(h-r*.42)*k, r*1.035, max(3,r*.12), brass, 12)
    drum(x, y, z+h-r*.05, r*.18, r*.2, steel, 8)
    tek_drabina(x, y+f*r*1.06, z+3, z+h-r*.4, f)


def tek_wentylator(x, y, z, r, lod=False):
    """Chłodnia wentylatorowa na dachu: obudowa, kosz, ciemny wlot i skrzydła."""
    if lod:
        drum(x, y, z, r, r*.42, bone, 8, r*.94)
        drum(x, y, z+r*.42, r*.78, r*.02, void, 8)
        return
    drum(x, y, z, r, r*.36, bone, 14, r*.95)
    drum(x, y, z+r*.36, r*.98, r*.08, brass, 14)
    drum(x, y, z+r*.44, r*.83, r*.02, void, 14)
    for i in range(5):
        a = i*2*pi/5+.3
        beam((x+r*.1*cos(a),y+r*.1*sin(a),z+r*.5),(x+r*.8*cos(a),y+r*.8*sin(a),z+r*.5), r*.24, titan, r*.05)
    drum(x, y, z+r*.45, r*.17, r*.13, steel, 8)


def tek_drabina(x, y, z0, z1, f, w=11):
    n = max(2, min(9, round((z1-z0)/16)))
    for s in (-1,1):
        beam((x+s*w/2,y+f*4,z0),(x+s*w/2,y+f*4,z1), 1.8, brass)
    for i in range(n):
        z = z0+(z1-z0)*(i+.6)/n
        tek_przed(x, y, z, w, 5, 1.7, brass, f)


def tek_pomost(x, y, z, w, d, f, lod=False, slupki=0, lampy=True):
    """Pomost przy ścianie z poręczą, wspornikami i pasem światła pod krawędzią."""
    tek_przed(x, y, z, w, d, 6, titan, f)
    if lod:
        return
    k = y+f*(d-1.5)
    n = slupki or max(2, round(w/46))
    for h in (9,17):
        beam((x-w/2,k,z+6+h),(x+w/2,k,z+6+h), 1.7, brass)
    for i in range(n+1):
        u = x-w/2+w*i/n
        block(u, k, z+6, 1.9, 1.9, 17, brass)
        if i % 2 == 0:
            beam((u,y,z-d*.7),(u,k,z), 4.2, steel)
    if lampy:
        tek_lico(x, y+f*(d+.4), z+1.4, w*.94, 2.6, soft, f)


def tek_kabina(x, y, z, w, d, h, lod=False):
    """Sterownia: jeden pochylony pas szyb pod szerokim okapem, podstawa i dach z porcelany."""
    c = min(w,d)*.24
    if lod:
        block(x, y, z, w*.9, d*.9, h*.3, bone, c)
        block(x, y, z+h*.3, w*.96, d*.96, h*.42, sterownia, c)
        block(x, y, z+h*.72, w*1.1, d*1.1, h*.2, porcelain, c)
        return
    a, b = w/2, d/2
    p = [(-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c),(a-c,b),(-a+c,b),(-a,b-c),(-a,-b+c)]
    hull(p, [(z,.82,.82,x,y),(z+h*.3,.9,.9,x,y)], bone)
    hull(p, [(z+h*.3,.95,.95,x,y),(z+h*.34,.95,.95,x,y)], brass)
    hull(p, [(z+h*.34,.88,.88,x,y),(z+h*.72,1,1,x,y)], sterownia)
    hull(p, [(z+h*.72,1.07,1.07,x,y),(z+h*.86,1.1,1.1,x,y),(z+h*.92,.9,.9,x,y)], porcelain)
    hull(p, [(z+h*.70,1.04,1.04,x,y),(z+h*.72,1.04,1.04,x,y)], soft)
    block(x+w*.2, y, z+h*.92, w*.2, d*.26, h*.14, vent)
    drum(x-w*.2, y, z+h*.92, max(1.6,h*.03), h*.6, steel, 6)
    drum(x-w*.2, y, z+h*1.52, max(2,h*.045), h*.06, alert, 6)


def tek_wieza(x, y, z, r, h, lod=False):
    """Wieża kontroli nabrzeża: trzon, jeden pierścień szyb i galeria."""
    n = 8 if lod else 12
    tek_obrot(x, y, z, [(0,0),(r*.92,0),(r*.6,h*.3),(r*.54,h*.7),(r*.78,h*.78),(0,h*.78)], porcelain, n)
    tek_obrot(x, y, z, [(0,h*.78),(r*1.02,h*.78),(r*1.28,h*.9),(0,h*.9)], sterownia, n)
    tek_obrot(x, y, z, [(0,h*.9),(r*1.36,h*.9),(r*1.3,h*.945),(r*.6,h*.98),(0,h*.98)], porcelain, n)
    if lod:
        return
    drum(x, y, z+h*.755, r*1.12, h*.025, brass, 12)
    drum(x, y, z+h*.3, r*.64, h*.02, brass, 12)
    drum(x, y, z+h*.98, r*.12, h*.18, brass, 6, r*.03)
    drum(x, y, z+h*1.16, r*.07, r*.12, alert, 6)
    for i in range(8):
        a = (i+.5)*pi/4
        beam((x+r*cos(a),y+r*sin(a),z+h*.785),(x+r*1.27*cos(a),y+r*1.27*sin(a),z+h*.9), r*.05, champagne)


def tek_zuraw(x, y, z, zasieg, h, f, lod=False, obrot=0.):
    """Żuraw na dachu, wysięgnik ku kanałowi. `obrot` [rad] odchyla go wzdłuż nabrzeża."""
    c, s = sin(obrot), cos(obrot)*f
    def na(u, v, w):
        return (x+c*u-s*v, y+s*u+c*v, w)
    t = h*.16
    if lod:
        block(x, y, z, t*2.2, t*2.2, h, signal)
        beam(na(-zasieg*.3,0,z+h*1.02), na(zasieg,0,z+h*1.18), t, signal, t*1.3)
        return
    block(x, y, z, t*3.4, t*3.4, h*.12, graphite, t*.5)
    drum(x, y, z+h*.12, t*1.35, h*.14, brass, 12)
    for a in (-1,1):
        for b in (-1,1):
            beam((x+a*t*1.05,y+b*t*1.05,z+h*.26),(x+a*t*.62,y+b*t*.62,z+h*.92), t*.34, signal)
    for k in (.42,.62,.8):
        block(x, y, z+h*k, t*1.9, t*1.9, t*.2, signal)
    block(x, y, z+h*.9, t*2.4, t*2.4, h*.13, signal, t*.3)
    a, b = na(-zasieg*.34,0,z+h), na(zasieg,0,z+h*1.17)
    for v in (-1,1):
        beam(na(-zasieg*.34,v*t*.6,z+h*1.0), na(zasieg,v*t*.34,z+h*1.17), t*.28, signal)
    beam(na(t,0,z+h*1.27), na(zasieg*.97,0,z+h*1.21), t*.26, signal)
    n = 7
    for i in range(n):
        u, w = t+(zasieg*.95-t)*i/n, t+(zasieg*.95-t)*(i+.5)/n
        q = z+h*(1+.17*(u+zasieg*.34)/(zasieg*1.34))
        for v in (-1,1):
            beam(na(u,v*t*.5,q), na(w,0,z+h*(1.27-.06*w/zasieg)), t*.13, signal)
    beam(na(0,0,z+h*1.02), na(0,0,z+h*1.5), t*.4, signal)
    beam(na(0,0,z+h*1.5), na(zasieg*.72,0,z+h*1.24), t*.09, steel)
    beam(na(0,0,z+h*1.5), na(-zasieg*.32,0,z+h*1.05), t*.09, steel)
    p = na(-zasieg*.3,0,0)
    block(p[0], p[1], z+h*.88, t*1.7, t*1.7, h*.2, graphite, t*.2)
    p = na(zasieg*.8,0,0)
    q = z+h*1.13
    block(p[0], p[1], q-t*.3, t*.9, t*.9, t*.42, steel)
    for v in (-.3,.3):
        beam((p[0]+v*t,p[1],q), (p[0]+v*t,p[1],q-h*.46), t*.05, steel)
    block(p[0], p[1], q-h*.52, t*1.1, t*.6, h*.07, brass, t*.1)
    p = na(t*1.5,t*1.15,0)
    tek_kabina(p[0], p[1], z+h*.86, t*1.5, t*1.5, h*.2, True)


def tek_panele(x, y, z, w, gleb, h, n, f, lod=False):
    """Rzędy pochylonych chłodnic na dachu: granatowe tafle w mosiężnych ramach, licem ku kanałowi."""
    d = gleb/n
    for i in range(n):
        a = y-f*(i*d)
        p = [(x-w/2,a,z),(x+w/2,a,z),(x+w/2,a-f*d*.62,z+h),(x-w/2,a-f*d*.62,z+h)]
        q = [(u,v-f*5,t) for u,v,t in p]
        if f < 0:
            p, q = [p[k] for k in (1,0,3,2)], [q[k] for k in (1,0,3,2)]
        emit(p+q, [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)], granat)
        if lod:
            continue
        o = f*1.4
        for k in range(5):
            u = x-w/2+w*k/4
            beam((u,a+o,z+1),(u,a-f*d*.62+o,z+h), 3.2 if k % 4 == 0 else 1.6, brass if k % 4 == 0 else steel)
        for t in (0,.5,1):
            beam((x-w/2,a-f*d*.62*t+o,z+h*t),(x+w/2,a-f*d*.62*t+o,z+h*t), 2.8 if t != .5 else 1.5, brass if t != .5 else steel)
        for s in (-1,1):
            beam((x+s*w*.4,a-f*d*.6,z+h*.96),(x+s*w*.4,a-f*d*.86,z), 4, titan)


def tek_rura(punkty, r, m, kolnierze=(), n=8):
    """Rurociąg z kolanami. `kolnierze` = numery odcinków z mosiężną obejmą w połowie."""
    os = [Vector(p) for p in punkty]
    u, wiersze = None, []
    for j,p in enumerate(os):
        t = Vector((0,0,0))
        if j:
            t = t+(p-os[j-1]).normalized()
        if j+1 < len(os):
            t = t+(os[j+1]-p).normalized()
        t = t.normalized()
        if u is None:
            u = t.cross(Vector((0,0,1)) if abs(t.z) < .9 else Vector((1,0,0)))
        u = (u-t*t.dot(u)).normalized()
        v = t.cross(u)
        wiersze.append([p+u*(r*cos(i*2*pi/n))+v*(r*sin(i*2*pi/n)) for i in range(n)])
    pkt = [p for w in wiersze for p in w]
    fs = [tuple(reversed(range(n))),tuple(range(len(pkt)-n,len(pkt)))]
    for j in range(0,len(pkt)-n,n):
        for i in range(n):
            a, b = j+i, j+(i+1) % n
            fs.append((a,b,b+n,a+n))
    emit(pkt, fs, m)
    for j in kolnierze:
        a, b = os[j], os[j+1]
        c = (a+b)*.5
        t = (b-a).normalized()*(r*.34)
        beam(c-t, c+t, r*2.5, brass, n=8)


def tek_kontenery(x, y, z, kol, rz, m, seed=0, k=1.):
    """Zasobniki części: `kol` × `rz` kaset 44 × 20 × 19 m."""
    for i in range(kol):
        for j in range(rz-((i*7+seed) % 3 == 0)):
            c = m[(i*3+j*2+seed) % len(m)]
            u = x+(i-(kol-1)/2)*48*k
            block(u, y, z+j*20.5*k, 44*k, 20*k, 19.5*k, c, 1.6)
            # Okute narożniki i zamki na licu: gładki prostopadłościan wyglądał jak klocek.
            for s in (-1,1):
                block(u+s*20.6*k, y, z+j*20.5*k, 2.8*k, 20.7*k, 20.1*k, titan)
                block(u+s*5*k, y+10.1*k, z+j*20.5*k+2, 1.2*k, .8*k, 15*k, titan)
