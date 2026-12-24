"""Stacje obok turbiny ORC, przy samej krawędzi kanału. Ładować po r01-technika.py, przed r01-chlodnia.py.
Lico ku -Y na y = 1923, miejsce szerokości 516 m wokół `x`, podstawa na z = -733, `h` = poziom dachu. Pięć budowli:
hala z oświetlonym wnętrzem, park zbiorników kulistych, magazyn z żurawiem na dachu, wymienniki żebrowe i chłodnie z wieżą kontroli.
"""

ORC_Y, ORC_Z = 1923, -733


def orc21_cokol(x, w, lod):
    # Kamienny próg z rampą, mosiężna listwa i lampy przy ziemi.
    block(x,2113,ORC_Z,w+16,396,20,bone,0 if lod else 52)
    if lod:
        return
    tek_lico(x,1914.4,ORC_Z+15,w-120,2.6,brass,-1)
    for k in (-1,1):
        tek_przed(x+k*(w/2-34),1915,ORC_Z+2,30,4,7,soft,-1)


def orc21_obrys(x, y, z, w, d, m, faza, lod):
    """Ciemny cokół pod ścianami albo ciemne pole dachu: cała stacja w jednym kamieniu zlewała się z betonem ORC."""
    block(x,y,z,w,d,54 if m is graphite else 2.4,m,0 if lod else faza)


def orc21_hala(x, h, lod):
    """Remontownia pomp: otwarta brama z lewej, mała z prawej, wielka żaluzja w cofniętym piętrze."""
    orc21_cokol(x,516,lod)
    y = ORC_Y
    block(x,2113,ORC_Z+20,516,380,h-300-ORC_Z,technika,0 if lod else 46)
    orc21_obrys(x,2111,ORC_Z+20,520,384,graphite,46,lod)
    g = h-280
    block(x,2109,g,540,402,20,porcelain,0 if lod else 54,0 if lod else 7)
    block(x,2134,g+20,440,326,h-g-20,technika_c,0 if lod else 58)
    block(x,2134,h,472,356,24,porcelain,0 if lod else 66,0 if lod else 9)
    orc21_obrys(x,2134,h+24,436,320,granat,52,lod)
    tek_brama(x-92,y,ORC_Z+20,196,148,-1,True,lod,34)
    tek_brama(x+158,y,ORC_Z+20,82,78,-1,False,lod,22,1)
    tek_zaluzja(x,1971,g+58,328,132,-1,9,lod)
    tek_kabina(x+168,1972,h+24,128,104,62,lod)
    for k in (-1,1):
        tek_wentylator(x-70+k*88,2168,h+24,80,lod)
    if lod:
        return
    tek_lico(x,1970,g+34,300,4,soft,-1)
    tek_pomost(x+158,y,ORC_Z+160,150,40,-1,False,4)
    tek_drabina(x+226,y,ORC_Z+20,ORC_Z+158,-1)
    tek_drabina(x-196,1971,g+20,h,-1)
    tek_przed(x+158,y,ORC_Z+166,34,5,62,porcelain,-1,6)
    tek_przed(x+158,y-5,ORC_Z+170,24,3,50,granat,-1,4)
    for k in (-1,1):
        tek_rura([(x+k*232,2010,g+140),(x+k*232,1950,g+140),(x+k*232,1940,g+120),(x+k*232,1940,g+20)],12,brass,(2,))
    tek_przed(x-92,y-39,ORC_Z+20,150,26,2,signal,-1)
    for k in (-1,1):
        tek_poz(x+k*214,1982,h+24,6,34)


def orc21_kule(x, h, lod):
    """Dwa zbiorniki kuliste na wspólnej płycie, za nimi ściana z żaluzją, przed nimi kolektor z zaworami."""
    orc21_cokol(x,516,lod)
    r = 118
    os = ORC_Z+20+r*1.42
    block(x,2246,ORC_Z+20,500,118,h-ORC_Z-20,technika,0 if lod else 30)
    block(x,2240,h,524,140,22,porcelain,0 if lod else 40,0 if lod else 8)
    tek_dach(x,2240,h+22,484,104,slab,lod,2)
    tek_zaluzja(x,2187,h-122,420,92,-1,6,lod)
    for k in (-1,1):
        tek_kula(x+k*128,2060,os,r,-1,lod)
    if lod:
        block(x,1932,ORC_Z+46,440,26,22,brass)
        tek_lico(x,1918,ORC_Z+70,440,5,soft,-1)
        return
    # Kładka nad obręczami i drabina z tyłu, na bocznych wspornikach.
    z = os+r*1.1
    block(x,2072,z,470,34,6,titan)
    for d in (-15,15):
        for t in (9,18):
            beam((x-235,2072+d,z+6+t),(x+235,2072+d,z+6+t),1.7,brass)
        for i in range(9):
            block(x-232+58*i,2072+d,z+6,1.9,1.9,18,brass)
    for k in (-1,0,1):
        beam((x+k*226,2072,z),(x+k*226,2190,z-70),7,steel)
        block(x+k*200,2060,z+3,18,8,4,strip)
    tek_drabina(x+246,2062,ORC_Z+20,z,-1)
    q = ORC_Z+50
    tek_rura([(x-238,1938,q),(x-80,1938,q),(x+80,1938,q),(x+238,1938,q)],14,brass,(0,1,2))
    tek_rura([(x-238,1966,q+22),(x+238,1966,q+22)],8,steel,(0,))
    for k in (-1,1):
        tek_rura([(x+k*128,1938,q),(x+k*128,1980,q+4),(x+k*128,2040,q-8),(x+k*128,2060,q)],13,steel)
        cyl_y(x+k*60,1920,q,16,7,granat,10)
        cyl_y(x+k*60,1914,q,6,8,brass,8)
        block(x+k*60,1936,ORC_Z+20,10,16,18,steel)
        block(x+k*190,1936,ORC_Z+20,12,18,18,steel)
    block(x,1950,ORC_Z+20,70,46,62,granat,8)
    tek_lico(x,1926.4,ORC_Z+64,46,5,strip,-1)
    tek_lico(x,1926.4,ORC_Z+24,30,34,steel,-1)


def orc21_zuraw(x, h, lod):
    """Magazyn części: szeroka granatowa brama, dwa rzędy żaluzji, na dachu żuraw i zasobniki."""
    orc21_cokol(x,516,lod)
    y = ORC_Y
    block(x,2113,ORC_Z+20,516,380,h-ORC_Z-20,technika,0 if lod else 44)
    orc21_obrys(x,2111,ORC_Z+20,520,384,graphite,44,lod)
    block(x,2109,h,544,406,26,porcelain,0 if lod else 56,0 if lod else 9)
    orc21_obrys(x,2109,h+26,506,368,slab,44,lod)
    tek_brama(x-60,y,ORC_Z+20,262,176,-1,False,lod,36)
    z = ORC_Z+280
    for k in (-1,1):
        tek_zaluzja(x+k*118,y,z,196,max(60,h-z-60),-1,6,lod)
    tek_zuraw(x+92,2060,h+26,330,170,-1,lod,-.42)
    if lod:
        block(x-150,2120,h+26,190,120,62,ochre)
        return
    for j in range(3):
        tek_kontenery(x-150,2070+j*52,h+26,4,3-j % 2,FARBY_TN,j*2,1.)
    tek_lico(x,y-.6,z-26,420,4,soft,-1)
    for u in (176,206,232):
        tek_rura([(x+u,1980,h-24),(x+u,1908,h-24),(x+u,1904,h-44),(x+u,1904,ORC_Z+24)],9 if u != 206 else 13,brass if u == 206 else steel,(2,),7)
    for t in (.3,.6):
        block(x+206,1912,ORC_Z+20+(h-ORC_Z)*t,86,18,7,titan)
    for i in range(6):
        block(x-150+30*(i-2.5),1884,ORC_Z+20,14,10,2,signal)
    for k in (-1,1):
        tek_poz(x+k*236,1936,h+27,6,34)


def orc21_zebra(x, h, lod):
    """Wymienniki żebrowe w dwóch piętrach na niskiej hali, para kominów i kolektor schodzący do pomp."""
    orc21_cokol(x,516,lod)
    y = ORC_Y
    d = ORC_Z+172
    block(x,2113,ORC_Z+20,516,380,152,technika,0 if lod else 46)
    orc21_obrys(x,2111,ORC_Z+20,520,384,graphite,46,lod)
    block(x,2109,d,540,402,18,porcelain,0 if lod else 54,0 if lod else 7)
    orc21_obrys(x,2109,d+18,502,364,slab,44,lod)
    tek_brama(x+142,y,ORC_Z+20,150,104,-1,True,lod,28,1)
    tek_brama(x-150,y,ORC_Z+20,118,96,-1,False,lod,26,1)
    p = (h-d-40)/2
    for i in range(2):
        z = d+24+i*(p+14)
        block(x-52,2120+i*22,z,390,250-i*44,p,technika_c if i else steel,0 if lod else 20)
        tek_zebra(x-52,1995+i*44,z+4,376,p-12,46,14,-1,lod)
        block(x-52,2112+i*22,z+p,410,282-i*44,10,granat,0 if lod else 24)
    for i in range(2):
        u = x+190
        v = 2030+116*i
        drum(u,v,d+20,44,h-d+96-52*i,champagne if i else porcelain,8 if lod else 14,36)
        drum(u,v,h+116-52*i,40,13,brass,8 if lod else 14)
    if lod:
        return
    for i in range(2):
        u = x+190
        v = 2030+116*i
        drum(u,v,h+129-52*i,30,2,void,12)
        for t in (.25,.6):
            drum(u,v,d+20+(h-d+60)*t,45-6*t,11,brass,14)
    tek_drabina(x+190,1984,d+20,h+96,-1,14)
    tek_poz(x+214,2030,h+124,6,34)
    tek_poz(x-236,1950,d+20,6,40)
    for k in (-1,1):
        tek_rura([(x-52+k*210,1968,h-28),(x-52+k*210,1934,h-28),(x-52+k*210,1912,h-52),(x-52+k*210,1912,ORC_Z+150),(x-52+k*210,1926,ORC_Z+130)],13,brass if k < 0 else steel,(2,))
    tek_szafa(x+12,y,ORC_Z+84,84,72,-1,3)
    tek_lico(x,y-.6,d-14,400,4,soft,-1)
    tek_pomost(x-52,1962,d+24+p,380,34,-1,False,7)


def orc21_wieza(x, h, lod):
    """Chłodnie na niskiej hali i wieża kontroli z jednym pierścieniem szyb."""
    orc21_cokol(x,516,lod)
    y = ORC_Y
    d = h-150
    block(x,2113,ORC_Z+20,516,380,d-ORC_Z-20,technika_c,0 if lod else 46)
    block(x,2109,d,540,402,20,porcelain,0 if lod else 54,0 if lod else 7)
    orc21_obrys(x,2109,d+20,502,364,slab,44,lod)
    tek_panele(x-76,1950,d+22,330,300,104,3,-1,lod)
    tek_brama(x+136,y,ORC_Z+20,120,104,-1,False,lod,28)
    tek_brama(x-126,y,ORC_Z+20,150,104,-1,True,lod,28,2)
    tek_wieza(x+178,2010,d+20,58,h-d+250,lod)
    if lod:
        return
    tek_pomost(x,y,d-70,430,38,-1,False,8)
    tek_drabina(x+8,y,ORC_Z+20,d-70,-1)
    for k in (-1,1):
        tek_rura([(x-76+k*150,1960,d+30),(x-76+k*150,1915,d+30),(x-76+k*150,1906,d+16),(x-76+k*150,1906,d-60)],10,brass,(2,))
    tek_wentylator(x+178,2190,d+20,60)
