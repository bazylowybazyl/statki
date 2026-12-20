"""ORC / wymienniki obiegu zamkniętego. Kanał biegnie wzdłuż X po stronie −Y.
Masywny kołnierz osłania głęboki kielich każdej z trzech kolumn. Kanały
wymienników są nieruchome. Zawiesia i obiegi mają własne zakresy montażu.
"""


def orc21_czesc(kod, nazwa, rodzaj='nosne'):
    section('TN  /  ORC  /  ' + nazwa, 'orc-'+kod, rodzaj)


def orc21_splot(wiersze, m):
    """Przekroje po torze rury lub spirali, współdzielone na załamaniach."""
    n = len(wiersze[0])
    v = [p for rzad in wiersze for p in rzad]
    f = [tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))]
    for j in range(0,len(v)-n,n):
        for i in range(n):
            a, b = j+i, j+(i+1) % n
            f.append((a,b,b+n,a+n))
    emit(v, f, m)


def orc21_rura(punkty, r, m, n=7):
    os = [Vector(v) for v in punkty]
    wiersze = []
    u = None
    for j, p in enumerate(os):
        t = ((os[min(j+1,len(os)-1)]-p).normalized()+(p-os[max(0,j-1)]).normalized()).normalized()
        if u is None:
            u = t.cross(Vector((0,0,1)) if abs(t.z) < .9 else Vector((1,0,0)))
        u = (u-t*t.dot(u)).normalized()
        v = t.cross(u)
        wiersze.append([p+u*(r*cos(i*2*pi/n))+v*(r*sin(i*2*pi/n)) for i in range(n)])
    orc21_splot(wiersze, m)


def orc21_obraczka(x, y, z, r, profil, m, n):
    # Zamknięty profil obrotowy z otwartym środkiem. Także w dalekiej
    # geometrii przez środek pierścienia widać tarczę na dnie wymiennika.
    w = len(profil)
    v = [(x+r*d*cos(i*2*pi/n), y+r*d*sin(i*2*pi/n), z+r*h)
         for i in range(n) for d,h in profil]
    f = []
    for i in range(n):
        a,b = i*w,(i+1) % n*w
        for j in range(w):
            k = (j+1) % w
            f.append((a+j,b+j,b+k,a+k))
    emit(v, f, m)


def orc21_kielich(x, y, h, r, lod, tarcza=False):
    # Oznakowana oprawa na obwodzie. Czarne wnętrze oddziela oświetlony
    # pierścień inspekcyjny od właściwej tarczy w głębi urządzenia.
    n = 8 if lod else (20 if tarcza else 16)
    def obrecz(kr, m):
        orc21_obraczka(x, y, h, r, kr, m, n)
    if lod:
        obrecz([(.53,-.63),(.89,-.39),(1,.006),(.72,.006)], champagne)
        drum(x,y,h-.66*r,.66*r,.21*r,soft,n)
        return
    obrecz([(.52,-.65),(.84,-.45),(.951,-.12),(.697,-.047)], graphite)
    obrecz([(.69,-.12),(.94,-.198),(1,-.105),(1,-.015),(.756,.006)], porcelain)
    obrecz([(.774,-.24),(.943,-.217),(.956,-.174),(.831,-.16)], strip)
    obrecz([(.667,-.124),(.745,-.094),(.804,.017),(.712,.017)], brass)
    drum(x,y,h-.78*r,.65*r,.237*r,void,n)
    drum(x,y,h-.553*r,.503*r,.064*r,polar if tarcza else strip,16)
    drum(x,y,h-.499*r,.371*r,.064*r,titan,14,.32*r)
    drum(x,y,h-.439*r,.196*r,.064*r,strip if tarcza else soft,12,.145*r)
    for k in range(8):
        a = (k+.5)*pi/4
        c,s = cos(a),sin(a)
        beam((x+r*.227*c,y+r*.227*s,h-.45*r),
             (x+r*.632*c,y+r*.632*s,h-.402*r),.058*r,patina,.092*r)
        beam((x+r*.762*c,y+r*.762*s,h),
             (x+r*.976*c,y+r*.976*s,h),.103*r,steel,.052*r)


def orc21_zwoj(x, y, r, dol, gora, alfa, kat, n, promien, grubosc, szerokosc, m):
    # Stały przekrój kanału obraca się wraz z wieżą. W talii promień miękko
    # maleje, dzięki czemu pomiędzy miedzianymi ceownikami widać rury rdzenia.
    wiersze = []
    for i in range(n+1):
        t = i/n
        a = alfa+kat*t
        c,s = cos(a),sin(a)
        q = promien-.241*sin(pi*t)
        z = dol+(gora-dol)*t
        wiersze.append([(x+r*((q+u*grubosc)*c-v*szerokosc*s),
                         y+r*((q+u*grubosc)*s+v*szerokosc*c),z)
                        for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))])
    orc21_splot(wiersze, m)


def orc21_kolumna(nr, x, y, r, h, s, lod):
    n = 8 if lod else 16
    dol, gora = -505, h-.32*r
    d = gora-dol
    p = [(cos(i*2*pi/n), sin(i*2*pi/n)) for i in range(n)]
    profil = [(-740, .98), (dol+49,.861), (dol+d*.452,.374), (h-.57*r,.636)]
    if not lod:
        profil[2:3] = [(dol+d*.28,.451), (dol+d*.38,.396), (dol+d*.68,.396)]
    hull(p, [(z,r*b,r*b,x,y) for z,b in profil], titan)
    drum(x,y,dol-71,r*.973,75,bone,n,.885*r)
    z = dol+.47*d
    drum(x,y,dol-28,r*.951,14,strip,n)
    drum(x,y,z,.431*r,42,soft,n)
    if not lod:
        drum(x,y,dol-111,r*.95,43,brass,n)
        drum(x,y,z+41,.448*r,51,graphite,n)
        drum(x,y,z+91,.433*r,18,strip,n)
        drum(x,y,h-.728*r,.642*r,.108*r,brass,n,.685*r)
    zwoje = 4 if nr == 2 else 3
    for k in range(zwoje):
        a = 2*pi*k/zwoje+nr*.71
        kat = s*pi*(1.12 if nr == 2 else 1.36)
        orc21_zwoj(x,y,r,dol-23,gora,a,kat,5 if lod else 12,.846,.085,.118,
                    brass if k % 2 == 0 else champagne)
        if not lod:
            orc21_zwoj(x,y,r,dol-23,gora,a,kat,12,.932,.012,.018,soft if k % 2 else strip)
    orc21_kielich(x, y, h, r, lod)
    orc21_czesc('kolumna-'+str(nr), 'Wymiennik spiralny '+str(nr), 'wieza')


def orc21_tablica():
    # Litery ORC czytane od kanału, w osi −Y.
    litery = [glyph['O'], glyph['R'], [[(6,8),(6,9),(5,10),(1,10),(0,9),
                                              (0,1),(1,0),(5,0),(6,1),(6,2)]]]
    for j, litera in enumerate(litery):
        for p in litera:
            line([((j-1)*100+(u-3)*10,1899,46+v*10) for u,v in p],10,enamel)
    for s in (-1,1):
        block(s*201,1899,90,81,12,12,strip)
    # Skrzydlate słońce Terra Novy na jarzmie poniżej wlotu.
    block(0,2007,-726,515,184,130,graphite,27)
    cyl_y(0,1911,-662,34,16,enamel,12)
    for s in (-1,1):
        for i in range(3):
            z = -682+i*19
            beam((s*45,1911,z),(s*(106+i*30),1911,z+17),13,enamel)
        for i in range(2):
            a = .68+i*.46
            beam((s*41*cos(a),1911,-662+41*sin(a)),
                 (s*54*cos(a),1911,-662+54*sin(a)),10,enamel)


def orc21_wirnik(lod):
    # Gniazdo turbiny zagłębione w podporach węzła kontrolnego.
    block(0,2190,-726,592,254,716,graphite,42)
    start = len(V)
    orc21_kielich(0,0,0,285,lod,True)
    for i in range(start,len(V)):
        a,b,c = V[i]
        V[i] = (a,1886-c,-310+b)
    for s in (-1,1):
        block(s*314,2011,-730,109,265,851,steel,0 if lod else 38)
        if lod: continue
        block(s*314,1879,-490,55,18,341,graphite)
        block(s*314,1869,-461,12,6,283,aqua)
        beam((s*325,1990,-566),(s*142,1935,-443),51,brass)
        beam((s*325,1990,-43),(s*142,1935,-176),51,brass)
    block(0,2034,8,710,266,163,graphite,0 if lod else 48)
    if lod:
        block(0,1899,78,302,17,29,enamel)
    else:
        block(0,2034,162,730,281,29,champagne,64)
        block(0,2031,155,608,266,9,brass)
        block(0,2031,17,608,266,9,brass)
        orc21_tablica()
    orc21_czesc('wirnik', 'Turbina od strony kanału', 'techniczne')


def orc21_nastawnia(s, lod):
    # Nastawnie z panoramicznymi nadwieszeniami. Pas przy kanale jest
    # podzielony pionami konstrukcji, na dachu są żaluzje chłodzenia.
    x = s*621
    h = -68 if s == -1 else -199
    block(x,2113,-733,516,380,h+642,titan,0 if lod else 61)
    block(x,2099,h-139,552,409,139,glazing,64)
    block(x,2103,h-5,574,425,42,champagne,0 if lod else 71)
    if lod: return
    block(x,2111,h-173,561,430,42,porcelain,72)
    block(x,2097,h-100,557,417,12,brass,65)
    block(x,2093,h-40,556,414,7,soft,62)
    block(x,2113,h+34,434,322,37,vent,47)
    for k in range(-2,3):
        block(x+71*k,2113,h+67,25,224,20,steel)
    for k in (-1,0,1):
        dx = x+124*k
        block(dx,1922,-669,91,46,h+548,graphite)
        block(dx,1898,-664,57,12,h+453,glazing)
        block(dx,1889,h-263,55,12,9,strip)
    block(x+s*164,2117,h+35,23,26,125,brass)
    block(x+s*164,2117,h+157,24,27,13,alert)


def orc21_obieg(s, lod):
    x = 840*s
    # Wielki obieg miedziany na burtach. Przy przejściu przez kratownicę
    # rury unoszą się ponad magistralę poprzeczną.
    punkty = [(697*s,2196,-352),(x,2470,-352),(x,3610,-352),
              (x,4010,-103),(x,5740,-103),(x,6200,-377),(396*s,6530,-377)]
    orc21_rura(punkty,68,brass,4 if lod else 9)
    if lod: return
    orc21_rura([(a*.962,b,c-129) for a,b,c in punkty],45,patina,6)
    for y,z in ((2630,-352),(3460,-352),(4940,-103),(5610,-103)):
        cyl_y(x,y,z,82,83,titan,8)
        cyl_y(x,y+24,z,87,11,strip,8)
        block(s*811,y,-739,121,99,z+732,steel)
    for y,z in ((2820,-352),(3390,-352),(5300,-103)):
        beam((x,y,z),(0,y,z),81,patina,n=6)


def orc21_most(lod):
    # Kratownica Warren nad kolektorem łączącym wysoki i niski stopień.
    block(0,4260,-740,1260,311,885,vent,0 if lod else 108)
    for s in (-1,1):
        block(s*695,4260,-731,256,496,1095,graphite,0 if lod else 77)
    block(0,4260,139,1740,496,213,brass if lod else titan)
    if not lod:
        for i in range(-5,6):
            block(i*108,4260,-642,39,511,836,steel)
            block(i*108,4003,-489,12,16,543,soft)
        for s in (-1,1):
            y = 4260+s*251
            for z in (139,327):
                block(0,y,z,1720,67,34,signal)
            for i in range(-5,5):
                beam((171*i,y,154 if i%2 else 341),(171*(i+1),y,341 if i%2 else 154),33,brass)
    orc21_czesc('kolektor', 'Estakada wspólnego kolektora')


def orc21_radiator(s, lod):
    x = s*427
    a = Vector((x,6150,-561))
    b = Vector((x,7810,532 if s == -1 else 787))
    n = Vector((0,a.z-b.z,b.y-a.y)).normalized()
    beam(a,b,744,vent,154)
    for t in (-1,1):
        k = Vector((t*359,0,0))
        beam(a+k,b+k,71,brass,226)
    block(x,6340,-740,543,305,427,steel)
    block(x,7561,-732,413,357,b.z+574,graphite)
    if lod: return
    for t in (-1,1):
        dx = x+t*266
        line([(dx,6450,-691),(dx,7255,-369),
              (dx,7542,b.z-215)],73,champagne)
    for j in range(10):
        p = a.lerp(b,(j+.5)/10)+n*89
        k = Vector((361,0,0))
        beam(p-k,p+k,52,steel,118)
    for j in (0,1):
        p = a.lerp(b,j)
        k = Vector((386,0,0))
        beam(p-k,p+k,119,porcelain,214)
        p += n*90
        beam(p-k,p+k,34,strip,57)


def zestaw_chlodni_tn():
    for lod in (False,True):
        station('Chlodnia-LOD' if lod else 'Chlodnia', 'ORC / Elektrownia odzysku ciepła')
        block(0,4925,-856,1856,6100,135,titan,150)
        orc21_czesc('fundament', 'Płyta nośna')
        orc21_wirnik(lod)
        orc21_most(lod)
        orc21_kolumna(1,-360,2820,425,916,1,lod)
        orc21_kolumna(2,396,3430,356,628,-1,lod)
        orc21_kolumna(3,-133,5360,602,804,1,lod)
        # Osobne moduły burtowe po obu stronach instalacji pozwalają
        # usunąć uszkodzoną sekcję bez wygaszania przeciwległego skrzydła.
        for s, bok in ((-1,'l'),(1,'p')):
            orc21_nastawnia(s,lod)
            orc21_czesc('dyspozytornia-'+bok, 'Nastawnia '+bok.upper(), 'wieza')
            orc21_obieg(s,lod)
            orc21_czesc('obieg-'+bok, 'Magistrala burtowa '+bok.upper(), 'techniczne')
            orc21_radiator(s,lod)
            orc21_czesc('radiator-'+bok, 'Żebrowane skrzydło '+bok.upper(), 'techniczne')
