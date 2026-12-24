"""Krawędzie kanału orbitalnego i wnęki między żebrami. Ładować po r01-technika.py i r01-przyczolek.py.
Układ żebra (r01-orbita.py, `widelec`): lico ku +Y na y = -1244, pokład nabrzeża na z = -638, szerokość 946.
Nabrzeze-0..5 stoją od strony kosmosu (doki): chłodnie, zbiorniki, suwnica, hala napraw, sterownia, wymienniki. Taras-0..3 od
strony miasta: pawilony, zbiornik z pompownią, przystanek, zajezdnia. Wneka-0..2 wypełnia pola po obu stronach nogi Y. Odmianę wybiera gra z numeru żebra (przesla21.js: odmiana21),
każda ma tę samą sylwetę w modelu dalekim.
"""

witryna_arkad = witryna_tn('arkady', 34.97, 43.5, -690.5)
witryna_pawilonu = witryna_tn('pawilon', 31, 41, -629)
FARBY_TN = (ochre, steel, porcelain, granat, champagne, patina)


def skr_poklad(lod, technika_pod):
    """Wspólny pomost nad wnękami: korytarz rur albo arkady, płyta, poręcz, tor wózków i turkusowe znaki prowadzące."""
    block(0,-1477,-647,945.6,298,9,champagne)
    # Pas roboczy pod budowlami jest ciemny: jasne urządzenia odcinają się od niego także z kamery gry.
    block(0,-1519,-638,945.6,206,1.6,titan if technika_pod else bruk)
    tek_lico(0,-1327,-645.21,945.6 if lod else 928,1.82,soft)
    if lod:
        block(0,-1510,-690.5,945.6,234,43.5,graphite if technika_pod else witryna_arkad)
        for x in (-355,-118,118,355):
            tek_lico(x,-1326,-640,34,6,aqua)
        return
    if technika_pod:
        block(0,-1520,-690.5,945.6,214,43.5,graphite)
        for y,z,r,m in ((-1378,-673,17,brass),(-1349,-664,10,steel),(-1356,-683,9,titan),(-1392,-658,8,steel)):
            beam((-472.8,y,z),(472.8,y,z),r,m,n=6)
        for j in range(-4,5):
            x = j*104.91
            block(x,-1370,-691,8,86,45,titan)
            if j < 4:
                block(x+52,-1378,-684,15,22,22,steel,3)
            if j % 2 == 0:
                tek_lico(x+26,-1346,-652,26,3.4,strip)
    else:
        skr_arkady()
    for h in (7,14):
        beam((-472.8,-1331,-638+h),(472.8,-1331,-638+h),1.5,brass)
    for i in range(16):
        block(-443.4+59.1*i,-1331,-638,1.7,1.7,15,brass)
    for y in (-1372,-1396):
        block(0,y,-638,945.6,2.6,2.2,steel)
    block(0,-1409,-638,945.6,1.6,.5,signal)
    for i in range(8):
        # Rytm lamp jest zapisany także w materiale (przesla21.js: `pomost`), tam powstaje plama światła.
        x = (i-3.5)*118.25
        tek_latarnia(x,-1421,-638)
        if not technika_pod:
            block(x,-1519,-636.4,9,206,.4,champagne)
        elif i < 7:
            for k in range(3):
                emit([(x+30+k*20+u,y,-636.2) for u,y in ((0,-1430),(8,-1430),(18,-1418),(10,-1418))],[(0,1,2,3)],signal)
    for x in (-355,-118,118,355):
        block(x,-1330,-639,34,7,7,aqua,2)


def skr_arkady():
    # Ciąg sklepów pod tarasem. Każde podcienie ma osobny, łukowy glif, za nim wielkie tafle na całą wysokość.
    block(0,-1510,-690.5,945.6,234,43.5,witryna_arkad)
    for j in range(-4,5):
        x = j*104.91
        a = [(x+u,-1356,z) for u,z in ((-50,-690),(-50,-662),(-42,-648),(-29,-647),(29,-647),(42,-648),(50,-662),(50,-690))]
        b = [(x+u,-1356,z) for u,z in ((-44,-690),(-44,-666),(-37,-657),(-27,-654),(27,-654),(37,-657),(44,-666),(44,-690))]
        emit(a+b, [(i,i+1,i+9,i+8) for i in range(7)], porcelain)
        c = [(u,-1393,z) for u,y,z in b]
        emit(b+c, [(i,i+1,i+9,i+8) for i in range(7)], titan)
        tek_lico(x+46,-1355.3,-683,2,17,brass if j % 2 else soft)


def nab_chlodnie(lod):
    """Długa chłodnia wentylatorowa, obok wymiennik z żebrami na tym samym kolektorze i budka rozdzielni z bramą."""
    x, w = -262, 330
    block(x,-1546,-638,w,118,20,graphite,0 if lod else 8)
    block(x,-1546,-618,w-10,106,46,technika)
    block(x,-1546,-572,w+4,120,8,granat,0 if lod else 10)
    if not lod:
        tek_zaluzja(x,-1493,-612,w-40,34,1,5)
        for s in (-1,1):
            tek_rura([(x+s*(w/2-26),-1490,-604),(x+s*(w/2-26),-1452,-604),(x+s*(w/2-26),-1440,-618),(x+s*(w/2-26),-1440,-638)],9,brass)
    for i in range(3):
        tek_wentylator(x+(i-1)*110,-1546,-564,43,lod)
    x = 206
    block(x,-1552,-638,232,122,14,graphite,0 if lod else 8)
    block(x,-1580,-624,222,58,84,technika_c)
    tek_zebra(x,-1551,-622,214,78,54,15,1,lod)
    tek_dach(x,-1580,-540,226,64,slab,lod,1)
    if not lod:
        for s in (-1,1):
            tek_rura([(x+s*96,-1500,-612),(x+s*96,-1454,-612),(x+s*96,-1440,-626)],8,brass)
    x = 402
    block(x,-1548,-638,112,122,78,technika,0 if lod else 10)
    block(x,-1548,-560,120,130,9,porcelain,0 if lod else 12)
    if lod:
        block(x,-1548,-551,104,112,2.6,slab)
    tek_brama(x,-1487,-638,58,46,1,False,lod,9)
    if lod:
        beam((-440,-1440,-628),(340,-1440,-628),18,brass)
        return
    tek_rura([(-452,-1440,-626),(-60,-1440,-626),(330,-1440,-626)],10,brass,(0,1))
    tek_rura([(-452,-1462,-629),(330,-1462,-629)],7,steel)
    tek_dach(x,-1548,-551,104,112,slab,False,3)
    tek_poz(x+34,-1590,-549,3.4,44)
    tek_drabina(x+44,-1487,-637,-556,1,9)


def nab_zbiorniki(lod):
    """Park zbiorników: trzy leżące kapsuły na siodłach, kula z obręczą i kolektor z zaworami."""
    block(-150,-1550,-638,600,132,9,graphite,0 if lod else 12)
    for i,x in enumerate((-352,-150,52)):
        tek_kapsula(x,-1552,-585,34,186,champagne if i == 1 else porcelain,lod)
    tek_kula(278,-1540,-560,52,1,lod)
    block(278,-1540,-638,150,140,8,graphite,0 if lod else 12)
    block(424,-1552,-638,70,104,58,technika_c,0 if lod else 8)
    if lod:
        block(-150,-1476,-629,560,16,14,brass)
        return
    tek_rura([(-446,-1470,-620),(-150,-1470,-620),(196,-1470,-620),(226,-1500,-620)],8.5,brass,(0,1))
    tek_rura([(-446,-1486,-612),(110,-1486,-612)],5.5,steel)
    for i,x in enumerate((-352,-150,52)):
        tek_rura([(x+18,-1470,-620),(x+18,-1492,-606),(x+18,-1516,-600)],6,steel)
        cyl_y(x-20,-1458,-620,9,5,granat,8)
        block(x-20,-1470,-638,8,12,14,steel)
    tek_pomost(-150,-1518,-556,520,24,1,False,9,False)
    for x in (-404,104):
        tek_drabina(x,-1494,-629,-552,1,9)
    tek_zaluzja(424,-1500,-626,50,30,1,4)
    block(424,-1552,-580,76,110,6,porcelain,10)
    tek_dach(424,-1552,-574,66,96,granat,False,2)
    tek_lico(424,-1499,-586,40,3,strip)


def nab_suwnica(lod):
    """Plac części: suwnica bramowa na torze, stosy zasobników i ciągnik z platformą."""
    x = -190
    for u in (-1,1):
        for y in (-1458,-1602):
            if lod:
                beam((x+u*46,y,-638),(x+u*38,y,-544),13,signal)
            else:
                beam((x+u*52,y,-630),(x+u*38,y,-548),10,signal)
                block(x+u*52,y,-638,30,13,9,graphite,3)
        block(x+u*38,-1530,-550,12,166,14,signal)
    block(x,-1530,-540,98,30 if not lod else 40,15,signal)
    block(x+4,-1500,-526,42,34,20,granat,0 if lod else 6)
    block(x+4,-1500,-588,40,20,8,brass)
    if not lod:
        for u in (-12,12):
            beam((x+4+u,-1500,-540),(x+4+u,-1500,-580),1.6,steel)
        tek_kabina(x+38,-1476,-572,30,28,24)
        for u in (-1,1):
            tek_lico(x+u*26,-1445.6,-546,20,4,strip)
        for y in (-1458,-1602):
            block(-60,y,-638,760,4,3,steel)
    k = 1.0
    if lod:
        block(120,-1548,-638,190,62,40,ochre)
        block(306,-1548,-638,142,62,56,granat)
        block(-392,-1548,-638,96,62,38,steel)
    else:
        for u,w in ((120,204),(306,156)):
            for y in (-1577,-1503):
                block(u,y,-637,w,2.4,1,signal)
            for t in (-1,1):
                block(u+t*w/2,-1540,-637,2.4,74,1,signal)
        for y in (-1458,-1602):
            for u in (-448,328):
                block(u,y,-638,8,16,13,signal,2)
        for u in (-1,1):
            tek_poz(x+u*38,-1602,-536,4.4,16)
        for y,s in ((-1564,0),(-1540,3),(-1516,5)):
            tek_kontenery(120,y,-637.5,4,2,FARBY_TN,s,k)
            tek_kontenery(306,y,-637.5,3,3,FARBY_TN,s+2,k)
        tek_kontenery(-392,-1556,-637.5,2,2,FARBY_TN,1,k)
        # Ciągnik na torze i platforma z dwiema rurami.
        block(-20,-1384,-634,30,15,9,signal,3)
        block(-12,-1384,-625,12,13,8,sterownia,2)
        block(-12,-1384,-617,14,15,2,signal,2)
        for u in (0,1):
            block(-66-58*u,-1384,-632,50,15,4,graphite)
            cyl_x(-66-58*u,-1384,-621,6.6,44,steel if u else brass,10)
    block(430,-1550,-638,64,96,66,technika,0 if lod else 8)
    tek_brama(430,-1502,-638,40,40,1,True,lod,8,1)
    block(430,-1550,-572,72,104,7,porcelain,0 if lod else 10)
    tek_dach(430,-1550,-565,62,90,granat,lod,1)


def nab_hala(lod):
    """Hala napraw: granatowy dach kolebkowy na mosiężnych żebrach, trzy bramy i para wysokich zbiorników."""
    x, y, z = -146, -1550, -638
    block(x,y,z,584,128,16,graphite,0 if lod else 10)
    block(x,y,z+16,568,118,64,technika,0 if lod else 6)
    block(x,y,z+80,584,130,7,porcelain,0 if lod else 8)
    tek_sklepienie(x,y,z+87,566,118,44,granat,5 if lod else 9)
    block(x,y,z+127,470,22,11,titan)
    for i,(otw,wz) in enumerate(((True,1),(False,1),(True,2))):
        tek_brama(x-184+184*i,y+59,z+3,92,56,1,otw,lod,12,wz)
    tek_pion(238,-1552,z,36,142,porcelain,lod)
    tek_pion(330,-1546,z,30,112,champagne,lod)
    block(420,-1552,z,84,104,46,technika_c,0 if lod else 8)
    block(420,-1552,z+46,92,112,6,porcelain,0 if lod else 10)
    tek_dach(420,-1552,z+52,80,98,slab,lod,2)
    if lod:
        block(x,y+58,z+88,540,8,5,strip)
        return
    for i in range(7):
        tek_sklepienie(x+(i-3)*92,y,z+87,9,122,47,brass if i % 3 == 0 else champagne,9)
    for i in range(6):
        block(x+(i-2.5)*92,y+59.6,z+82,54,3,3,strip)
        block(x+(i-2.5)*78,y,z+138,44,15,5,vent)
    for i in range(2):
        tek_drabina(x-92+184*i,y+59,z+2,z+82,1,9)
        tek_zaluzja(x-92+184*i,y+59,z+24,44,40,1,5)
    tek_szafa(420,y+50,z+6,64,34,1,3)
    tek_rura([(238,-1480,z+18),(330,-1480,z+18),(372,-1480,z+18),(386,-1500,z+18)],8,brass,(0,))
    tek_rura([(238,-1552,z+138),(238,-1552,z+152),(284,-1550,z+152),(330,-1546,z+126),(330,-1546,z+108)],7,steel,(1,))
    tek_poz(238,-1552,z+148,4.4,20)
    tek_poz(x-260,y,z+128,4.4,18)
    tek_kontenery(-10,-1452,z+1.6,3,1,FARBY_TN,4)


def nab_wymiennik(lod):
    """Bateria wymienników z żebrami, trzy kominy z opaskami i pompownia z rozdzielnią."""
    z = -638
    x = -236
    block(x,-1550,z,436,130,12,graphite,0 if lod else 10)
    block(x,-1586,z+12,420,56,96,technika_c)
    tek_zebra(x,-1558,z+14,404,88,58,26,1,lod)
    tek_dach(x,-1586,z+108,424,62,granat,lod,1)
    for i in range(3):
        u = 38+58*i
        h = 156-22*i
        drum(u,-1566,z,24,h,champagne if i != 1 else porcelain,8 if lod else 14,20)
        drum(u,-1566,z+h,22,7,brass,8 if lod else 14)
        if not lod:
            drum(u,-1566,z+h+7,17,1.5,void,12)
            for t in (.3,.62):
                drum(u,-1566,z+h*t,25-3*t,6,brass if t < .5 else granat,14)
    x = 340
    block(x,-1550,z,220,122,14,graphite,0 if lod else 10)
    block(x,-1550,z+14,208,112,54,technika,0 if lod else 8)
    block(x,-1550,z+68,224,126,8,porcelain,0 if lod else 12)
    tek_dach(x,-1550,z+76,204,106,slab,lod,4)
    tek_brama(x-48,-1494,z+2,66,48,1,False,lod,10,1)
    tek_szafa(x+52,-1493,z+16,76,40,1,4,lod)
    if lod:
        beam((-440,-1456,z+14),(240,-1456,z+14),20,brass)
        return
    for s in (-1,0,1):
        tek_rura([(-236+s*170,-1504,z+20),(-236+s*170,-1470,z+20),(-236+s*170,-1456,z+14)],8,brass)
    tek_rura([(-452,-1456,z+14),(-120,-1456,z+14),(180,-1456,z+14),(210,-1472,z+14),(232,-1500,z+20)],10,brass,(0,1))
    tek_rura([(-452,-1474,z+10),(150,-1474,z+10),(166,-1490,z+10),(166,-1540,z+10)],6.5,steel,(0,))
    tek_poz(38,-1566,z+164,4.4,16)
    tek_drabina(38,-1543,z+3,z+150,1,9)
    tek_pomost(-236,-1500,z+100,380,24,1,False,8,False)


def nab_sterownia(lod):
    """Kabina kierowania nabrzeżem na trzonie, szafy rozdzielni i rząd pochylonych chłodnic."""
    x = 150
    block(x,-1546,-638,150,120,30,bone,0 if lod else 14)
    tek_wieza(x,-1546,-608,40,96,lod)
    block(-250,-1562,-638,390,76,50,technika_c,0 if lod else 8)
    block(-250,-1562,-588,398,84,6,granat,0 if lod else 10)
    tek_panele(-250,-1530,-582,360,70,34,1,1,lod)
    block(372,-1548,-638,152,104,54,technika,0 if lod else 10)
    block(372,-1548,-584,160,112,7,porcelain,0 if lod else 12)
    tek_dach(372,-1548,-577,144,96,slab,lod,0)
    if lod:
        tek_lico(-250,-1522,-608,330,5,soft)
        tek_brama(372,-1496,-638,54,38,1,False,True,8)
        return
    for i in range(7):
        u = -400+50*i
        tek_przed(u,-1524,-634,42,5,40,steel,1,2)
        tek_lico(u,-1518.6,-606,30,8,void)
        tek_lico(u-13,-1518.4,-600,3,3,strip if i % 3 else aqua)
        tek_lico(u+15,-1518.4,-624,2,10,brass)
    tek_brama(372,-1496,-638,54,38,1,False,False,8)
    tek_pomost(x,-1486,-608,140,30,1,False,4)
    tek_drabina(x+52,-1456,-638,-604,1,9)
    tek_rura([(-446,-1476,-630),(-60,-1476,-630),(40,-1476,-630),(76,-1500,-630)],6.5,brass,(0,))
    for u in (-1,1):
        block(u*30-30,-1460,-638,9,9,22,signal,2)


def tar_pawilon(x, y, w, d, poziomy, n, ogrod=False):
    """Pawilon o obrysie superelipsy: wielkie witryny, okapy z porcelany, na dachu ogniwa albo ogród."""
    def luk(t):
        return math.copysign(abs(t)**.52,t)
    p = [(w*.5*luk(cos(i*pi*2/n)),d*.5*luk(sin(i*pi*2/n))) for i in range(n)]
    a = None
    for z,k,cof,m in poziomy:
        b = [(x+k*u,y+k*v+cof,z) for u,v in p]
        if a:
            tek_pas(a, b, m)
        a = b
    emit(a, [tuple(range(n))], bone)
    # Na dachu dwa rzędy ogniw i skrzynie z zielenią przy okapie od strony kanału.
    z, w, d = a[0][2], w*k, d*k
    if ogrod:
        q = [(x+.86*k*u,y+.82*k*v+cof,z+3) for u,v in p]
        tek_pas([(u,v,z) for u,v,_ in q], q, champagne)
        emit(q, [tuple(range(n))], foliage)
        if n > 10:
            tar_rosliny(x,y+cof+d*.2,z-1,w*.5,5,False)
            tar_rosliny(x-w*.06,y+cof-d*.16,z-1,w*.56,6,False)
            block(x+w*.3,y+cof-d*.1,z+3,w*.09,d*.26,8,bone,3)
        return
    for i in range(2 if w < 230 else 4):
        u = x+(i-(1.5 if w >= 230 else .5))*w*.185
        block(u, y+cof-d*.1, z, w*.16, d*.42, 3.4, granat, 0 if n <= 10 else 4)
    if n > 10:
        tar_rosliny(x, y+cof+d*.27, z, w*.62, round(w/26))
        block(x+w*.36, y+cof-d*.08, z, w*.07, d*.2, 9, vent, 2)
        block(x-w*.37, y+cof-d*.08, z, w*.06, d*.16, 7, steel, 2)
    else:
        block(x, y+cof+d*.27, z, w*.62, 14, 12, foliage)


def tar_rosliny(x, y, z, w, n, donica=True):
    """Zaokrąglone krzewy różnej wielkości w nierównych odstępach, w donicy albo na trawniku."""
    if donica:
        block(x,y,z,w,17,5,champagne,0,1.5)
        block(x,y,z+5,w-3,13,1.4,foliage)
    for i in range(n):
        if i % 6 == 4:
            continue
        u = x-w/2+w*(i+.5+.3*sin(i*4.1+x))/n
        tek_krzew(u, y, z+5, 6+(i*7) % 6, 11+(i*11) % 13, lawn if i % 3 else foliage, i*.7)


def tar_a(lod):
    """Dwa pawilony handlowe różnej wielkości ze wspólnym wejściem."""
    n = 10 if lod else 20
    tar_pawilon(-190,-1524,400,168,(
        (-638,1,0,None),(-630,1.03,0,graphite),(-588,1,0,witryna_pawilonu),(-584,1.06,2,champagne),(-579,1.06,2,porcelain),
        (-578,.80,-6,bone),(-546,.78,-6,witryna_pawilonu),(-541,.86,-6,porcelain),(-539,.80,-6,bone)),n)
    tar_pawilon(262,-1530,300,146,(
        (-638,.97,0,None),(-630,1.03,0,titan),(-588,.97,0,witryna_pawilonu),(-583,1.07,2,brass),(-578,1.07,2,porcelain),(-576,.96,1,bone)),n,True)
    if lod:
        return
    block(56,-1530,-638,80,96,30,witryna_pawilonu,9)
    block(56,-1528,-608,96,110,5,champagne,12)
    for x in (-330,-240,-140,-50,190,330):
        block(x,-1441,-638,4,14,50,brass)
        block(x,-1433,-592,30,16,3,porcelain,4)
        tek_lico(x,-1424.6,-592,24,2.4,soft)
    tar_rosliny(-190,-1424,-638,300,14)
    tar_rosliny(262,-1430,-638,210,10)


def tar_b(lod):
    """Rotunda przystanku nad kanałem, długie zadaszenie peronu i kiosk."""
    n = 10 if lod else 20
    tar_pawilon(292,-1534,214,166,(
        (-638,1,0,None),(-630,1.04,0,graphite),(-588,.98,0,witryna_pawilonu),(-583,1.1,0,champagne),(-577,1.1,0,porcelain),
        (-576,.74,0,bone),(-546,.72,0,witryna_pawilonu),(-540,.86,0,porcelain),(-538,.80,0,bone)),n)
    x = -168
    block(x,-1520,-638,560,96,5,slab,0 if lod else 14)
    block(x,-1520,-590,596,118,6,porcelain,0 if lod else 26)
    tek_lico(x,-1460.6,-588.5,560,3,strip)
    if lod:
        block(x,-1548,-633,470,24,43,witryna_pawilonu)
        return
    block(x,-1520,-584,548,84,2.4,bone,22)
    block(x,-1520,-581.6,470,44,1.2,granat,10)
    block(x,-1550,-633,470,22,43,witryna_pawilonu,4)
    for i in range(-3,4):
        u = x+i*82
        block(u,-1500,-633,7,7,43,champagne,2)
        beam((u,-1500,-606),(u,-1466,-591),5,brass)
        block(u+36,-1482,-633,28,8,5,graphite,1)
    tar_rosliny(x,-1438,-638,420,18)
    tar_rosliny(292,-1430,-638,150,7)


def tar_c(lod):
    """Granatowy zbiornik wody z mosiężnymi żebrami i kamienną pokrywą, obok otwarta pompownia."""
    n = 10 if lod else 24
    x, y, w, d = -196, -1530, 424, 172
    def luk(t):
        return math.copysign(abs(t)**.62,t)
    p = [(w*.5*luk(cos(i*pi*2/n)),d*.5*luk(sin(i*pi*2/n))) for i in range(n)]
    a = None
    profil = ((-638,1.03,None),(-624,1.03,graphite),(-624,1,bone),(-582,1,granat),(-576,1.012,brass),(-534,1,granat),
              (-530,1.05,champagne),(-520,1.05,porcelain),(-512,.86,bone),(-506,.84,steel),(-497,.5,porcelain))
    for z,k,m in [profil[i] for i in ((0,3,4,5,7,10) if lod else range(11))]:
        b = [(x+k*u,y+k*v,z) for u,v in p]
        if a:
            tek_pas(a, b, m)
        a = b
    emit(a, [tuple(range(n))], titan)
    z = -638
    block(262,-1548,z,300,112,10,graphite,0 if lod else 8)
    for i,(h,m) in enumerate(((104,porcelain),(104,porcelain),(78,champagne))):
        tek_pion(166+76*i,-1552,z+10,31,h,m,lod)
    block(382,-1550,z+10,72,92,52,technika_c,0 if lod else 6)
    block(382,-1550,z+62,80,100,6,porcelain,0 if lod else 8)
    if lod:
        tek_przed(x,y+d*.5-2,z,46,14,122,brass,1)
        beam((130,-1474,z+20),(400,-1474,z+20),16,brass)
        return
    for i in range(n):
        u, v = p[i]
        if v > -d*.1:
            beam((x+u*1.02,y+v*1.02,-624),(x+u*1.02,y+v*1.02,-532),4.4,brass)
            beam((x+u*.98,y+v*.98,-517),(x+u*.5,y+v*.5,-494),4,champagne)
    # Rampa zasuw na osi zbiornika.
    y1 = y+d*.5
    for s in (-1,1):
        tek_przed(x+s*17,y1-3,z,11,16,124,brass,1,4)
        beam((x+s*17,y1+4,z+124),(x+s*17,y1-54,z+136),9,brass)
    tek_szafa(x,y1+1,z+16,22,40,1,1)
    tek_przed(x,y1-2,z+72,26,12,30,void,1)
    tek_lico(x,y1+10.4,z+98,22,3,strip)
    tek_rura([(136,-1474,z+20),(290,-1474,z+20),(352,-1474,z+20),(368,-1496,z+20)],8,brass,(0,1))
    for i in range(3):
        tek_rura([(166+76*i,-1474,z+20),(166+76*i,-1500,z+20),(166+76*i,-1524,z+20)],6,steel)
        cyl_y(166+76*i,-1462,z+20,9,5,granat,8)
    tek_szafa(382,-1504,z+14,54,38,1,3)
    tek_dach(382,-1550,z+68,70,88,slab,False,1)
    tek_poz(242,-1552,z+110,4.2,18)
    tar_rosliny(-196,-1428,-638,330,12)
    tar_rosliny(250,-1428,-638,180,7)


def tar_d(lod):
    """Zajezdnia ekspresu: ciemna hala z czterema bramami pod kolebkowym dachem i mała rotunda kas."""
    x, y, z = -96, -1540, -638
    block(x,y,z,600,132,10,graphite,0 if lod else 10)
    block(x,y,z+10,588,124,54,technika_c,0 if lod else 8)
    block(x,y,z+64,612,140,8,champagne,0 if lod else 14)
    tek_sklepienie(x,y,z+72,590,124,34,graphite,5 if lod else 9)
    for i,(otw,wz) in enumerate(((False,1),(True,1),(False,0),(True,0))):
        tek_brama(x-210+140*i,y+62,z+2,84,46,1,otw,lod,10,wz)
    n = 10 if lod else 20
    tar_pawilon(340,-1532,176,160,(
        (-638,1,0,None),(-630,1.04,0,graphite),(-588,.98,0,witryna_pawilonu),(-583,1.09,1,brass),(-577,1.09,1,porcelain),(-575,.98,0,bone)),n,True)
    if lod:
        for i in (1,4,7):
            block(x+(i-3.5)*72,y,z+105,50,24,3,strip)
        return
    for i in range(9):
        tek_sklepienie(x+(i-4)*72,y,z+72,7,128,37,champagne if i % 4 else brass,9)
    for i in range(8):
        block(x+(i-3.5)*72,y,z+105,50,24,3,strip if i % 3 == 1 else granat)
    for i in range(3):
        tek_zaluzja(x-140+140*i,y+62,z+18,34,34,1,4)
        tek_drabina(x-160+140*i,y+62,z+2,z+66,1,8)
    # Skład przed bramą i szyny wprowadzające.
    for t in (-1,1):
        for u in (-70,210):
            block(x+u+t*13,-1452,z,2.4,50,2.6,steel)
    block(x+70,-1453,z+4,210,15,16,porcelain,4)
    block(x+70,-1453,z+10,196,15.8,5,sterownia)
    block(x+70,-1453,z+20,180,9,2.4,granat)
    tar_rosliny(340,-1430,-638,150,6)
    tek_poz(x-280,y,z+104,4.2,18)


def wne_tlo(lod):
    # Ściana wnęki po obu stronach nogi. Lampy i osprzęt daje arkusz elewacji.
    for s in (-1,1):
        block(s*292,-1530,-2090,362,30,986,technika_c)
        if not lod:
            for z in (-1236,-1662):
                block(s*292,-1510,z,362,22,16,titan)
        tek_lico(s*292,-1498.6,-1655,320,8 if lod else 2.6,strip if lod else soft)


def wne_rury(lod):
    """Pionowe magistrale z obejmami i szafa zaworów."""
    for s in (-1,1):
        for h in range(2):
            x = s*(303+91*h)
            os = [(x,-1530,-1190),(x,-1430,-1270),(x,-1430,-1700),(x,-1336,-1830),(x,-1336,-2072),(x,-1420,-2226)]
            line(os[:1]+os[2:5] if lod else os,63,patina if h else titan,n=4 if lod else 6)
            if lod:
                continue
            for z in (-1327,-1652):
                drum(x,-1430,z,37,22,brass if h else steel,6)
        block(s*235,-1448,-1680,239,153,276,graphite,0 if lod else 16)
        if lod:
            continue
        for i in range(2):
            x, y = s*(416-62*i), -1346+18*i
            r, m = (23,brass) if not i else (16,steel)
            h = -1560+54*i
            u, v = x-s*112, y+119
            tek_rura([(x,y,-818),(x,y,h),(x-s*12,y+16,h-49),(u+s*17,v-17,h-131),(u,v,h-184),(u,v,-1926),(u,v-14,-1966),(u,-1329,-2054)],r,m,(0,4),6)
            block(x,y-38,-1249,61,72,29,graphite)
        for z in (-1901,-1957):
            block(s*219,-1316,z,146,18,8,soft)
        tek_zaluzja(s*226,-1371,-1660,150,76,1,6)
        tek_przed(s*226,-1371,-1556,170,7,110,steel,1,8)
        tek_przed(s*226,-1364,-1546,54,5,84,porcelain,1,6)
        tek_przed(s*(226+58),-1364,-1530,22,6,34,granat,1,3)
        tek_lico(s*226,-1356,-1436,120,5,strip)


def wne_magistrala(lod):
    """Dwie poziome rury z kołnierzami, pomost obsługi z wózkiem, drabina i właz."""
    for s in (-1,1):
        for y,z,r,m in ((-1406,-1338,44,steel),(-1432,-1452,29,brass)):
            if lod:
                cyl_x(s*300,y,z,r,330,m,7)
                continue
            a, b = s*128, s*(470-r)
            tek_rura([(a,-1518,z),(a+s*8,y-24,z),(a+s*34,y,z),(b-s*34,y,z),(b-s*8,y-24,z),(b,-1518,z)],r,m,(),10)
            for u in (210,292,374):
                cyl_x(s*u,y,z,r*1.22,17,brass if m == steel else titan,12)
        block(s*300,-1420,-1590,322,170,12,titan)
        if lod:
            tek_lico(s*300,-1334,-1588,300,6,soft)
            block(s*250,-1392,-1578,60,34,30,signal)
            continue
        tek_pomost(s*300,-1505,-1590,326,176,1,False,7)
        for u in (170,430):
            beam((s*u,-1510,-1752),(s*u,-1340,-1592),15,porcelain,20)
        if s < 0:
            block(s*252,-1388,-1578,44,26,12,signal,4)
            block(s*264,-1388,-1566,17,22,13,sterownia,3)
            block(s*264,-1388,-1553,20,25,3,signal,3)
            for u in (238,268):
                cyl_y(s*u,-1374,-1577,6,6,void,8)
        tek_drabina(s*414,-1500,-1580,-1250,1,15)
        tek_drabina(s*176,-1500,-1980,-1590,1,15)
        if s > 0:
            # Po drugiej stronie nogi zamiast wózka warsztat zaworów z oświetlonym wnętrzem.
            tek_brama(s*262,-1515,-1578,96,86,1,True,False,26,1)
            tek_przed(s*262,-1480,-1470,118,34,6,graphite,1,6)
        # Właz i szafka z lampą nad pomostem.
        tek_przed(s*352,-1515,-1574,66,9,88,porcelain,1,9)
        tek_przed(s*352,-1506,-1566,48,5,72,steel,1,12)
        tek_przed(s*370,-1501,-1534,5,6,12,brass,1)
        tek_przed(s*352,-1515,-1476,52,16,5,graphite,1)
        tek_przed(s*352,-1514,-1480,44,12,4,strip,1)
        for u in (208,300,392):
            tek_rura([(s*u,-1512,-1700),(s*u,-1470,-1716),(s*u,-1470,-2010),(s*u,-1512,-2030)],17 if u != 300 else 25,champagne if u == 300 else steel,(1,),7)


def wne_wymiennik(lod):
    """Dwa pionowe wymienniki z opaskami, bateria żaluzji i oświetlone wejście techniczne."""
    for s in (-1,1):
        for u,h,m in ((204,470,porcelain),(318,392,champagne)):
            tek_pion(s*u,-1424,-1880,48,h,m,lod)
            if not lod:
                tek_rura([(s*u,-1424,-1880+h-8),(s*u,-1424,-1880+h+44),(s*(u+16),-1440,-1880+h+66),(s*(u+16),-1520,-1880+h+66)],12,brass,(0,),7)
                drum(s*u,-1424,-1922,56,42,graphite,10)
        block(s*292,-1424,-1936,330,150,18,titan)
        tek_brama(s*414,-1515,-1700,64,84,1,True,lod,22)
        if lod:
            tek_lico(s*262,-1512,-1390,260,108,steel)
            continue
        tek_pomost(s*392,-1505,-1708,146,120,1,False,4)
        tek_zaluzja(s*300,-1515,-1398,290,118,1,8)
        tek_drabina(s*452,-1500,-1918,-1702,1,14)
        for z in (-2010,-2056):
            beam((s*118,-1452,z),(s*470,-1452,z),30 if z == -2010 else 20,steel if z == -2010 else brass,n=8)
        tek_przed(s*146,-1515,-1560,42,20,90,granat,1,5)
        tek_lico(s*146,-1494,-1486,26,5,aqua)


def zestaw_krawedzi_tn():
    for i,(f,nazwa) in enumerate(((nab_chlodnie,'Chłodnie nabrzeża'),(nab_zbiorniki,'Park zbiorników'),
                                  (nab_suwnica,'Plac części'),(nab_hala,'Hala napraw'),
                                  (nab_sterownia,'Kierowanie nabrzeżem'),(nab_wymiennik,'Wymienniki nabrzeża'))):
        for lod in (False,True):
            station(f'Nabrzeze-{i}'+('-LOD' if lod else ''), nazwa)
            skr_poklad(lod, True)
            section('01 / Pomost i korytarz rur','pomost','pomost',ao=.5)
            f(lod)
            section('01 / '+nazwa,'wyposazenie','techniczne',ao=.5)
    for i,(f,nazwa) in enumerate(((tar_a,'Pawilony handlowe'),(tar_c,'Zbiornik i pompownia'),
                                  (tar_b,'Przystanek nad kanałem'),(tar_d,'Zajezdnia ekspresu'))):
        for lod in (False,True):
            station(f'Taras-{i}'+('-LOD' if lod else ''), nazwa)
            skr_poklad(lod, False)
            section('01 / Pomost i arkady','pomost','pomost',ao=.5)
            f(lod)
            section('01 / '+nazwa,'pawilony','zabudowa',ao=.5)
    for i,(f,nazwa) in enumerate(((wne_rury,'Magistrale pionowe'),(wne_magistrala,'Rurociąg i pomost obsługi'),
                                  (wne_wymiennik,'Wymienniki'))):
        for lod in (False,True):
            station(f'Wneka-{i}'+('-LOD' if lod else ''), nazwa)
            wne_tlo(lod)
            f(lod)
            section('01 / '+nazwa,'wneka','techniczne',ao=.5)
