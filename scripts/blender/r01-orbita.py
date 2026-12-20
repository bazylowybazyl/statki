"""Blender 5.2. Zestaw przęseł Terra Novy dla orbity 21, w metrach.
blender -b --factory-startup --python scripts/blender/r01-orbita.py -- assets/terra-nova/orbita-21.glb [plik.blend]
+X bieg kanału, +Y kosmos, +Z góra. Dekoracje przednie mają początek na osi,
kwartały tylne na środku fundamentu. Kodowanie materiału jak na R01.
"""
from pathlib import Path

for biblioteka in ('warsztat', 'terra-nova', 'kwartaly', 'przyczolek'):
    plik = Path(__file__).with_name('r01-' + biblioteka + '.py')
    exec(compile(plik.read_text(encoding='utf-8'), str(plik), 'exec'), globals())


def tarcza_xz(points, y, d, m, faza=0):
    """Przekrój profilowany wokół krawędzi. Lico w +Y."""
    if sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(points, points[1:]+points[:1])) < 0:
        points = list(reversed(points))
    n = len(points)
    x0 = sum(x for x,z in points)/n
    z0 = sum(z for x,z in points)/n
    plan = [(y-d,1), (y-faza,1)]
    if faza:
        plan.append((y, .93))
    v = [(x0+(x-x0)*s,t,z0+(z-z0)*s) for t,s in plan for x,z in points]
    f = [tuple(range(n)), tuple(reversed(range(len(v)-n,len(v))))]
    for j in range(len(plan)-1):
        for i in range(n):
            a = j*n+i
            b = j*n+(i+1)%n
            f.append((a,a+n,b+n,b))
    emit(v,f,m)


def widelec(szczegol, blisko=False):
    # Żebro w przekroju Y z okładziną ceramiczną, świetlnym klinem
    # i krótką konsolą biegnącą pod koronę. Jedna sztuka na pół przęsła.
    profil = [(-83,-2396),(-106,-1540),(-147,-1400),(-455,-858),
              (-455,-744),(-279,-744),(-250,-866),(-54,-1201),
              (0,-1229),(54,-1201),(250,-866),(279,-744),(455,-744),
              (455,-858),(147,-1400),(106,-1540),(83,-2396)]
    if not szczegol:
        # Na dalszym planie pozostawiamy rozwidlenie i tę samą
        # skrajnię. Wnętrza sal w tym LOD widzi się tylko od kanału.
        profil=[profil[j] for j in (0,2,3,4,5,7,9,11,12,13,14,16)]
        tarcza_xz(profil,-1244,253,bone)
        block(0,-1476,-835,946,326,144,porcelain)
        block(0,-1469,-709,944,358,37,graphite)
        block(0,-1291,-902,88,147,229,steel)
        block(0,-1211,-881,39,19,191,aqua)
        block(0,-1233,-1525,34,32,115,strip)
        for z,h,w,y,m in ((-702,8,916,-1278,soft),(-1920,475,943,-1423,glazing),(-1132,105,455,-1427,glazing)):
            emit([(-w/2,y,z),(w/2,y,z),(w/2,y,z+h),(-w/2,y,z+h)],[(0,3,2,1)],m)
        pas_dna(False)
        return
    tarcza_xz(profil,-1244,253,bone,12)
    block(0,-1476,-835,946,326,144,porcelain,18)
    block(0,-1469,-709,944,358,37,graphite)
    block(0,-1284,-702,916,11,8,soft)
    if not blisko:
        block(0,-1291,-902,88,147,229,steel,15)
        block(0,-1211,-881,39,19,191,aqua,7)
    tarcza_xz([(-53,-1510),(-88,-1389),(0,-1297),(88,-1389),(53,-1510)],-1220,42,champagne,7)
    pion(0,-1217,-1411,44,37,146,brass,13)
    pion(0,-1196,-1411,23,11,108,strip,9)
    for s in (-1,1):
        beam((s*57,-1239,-1330),(s*361,-1239,-813),21,champagne,41)
        beam((s*61,-1223,-1329),(s*336,-1223,-867),9,strip,10)
        beam((s*73,-1237,-2231),(s*86,-1237,-1542),18,titan,11)
        # Instalacje w pionowych wnękach. Zaokrąglone obejmy rur.
        for h in range(2):
            x=s*(303+91*h)
            line([(x,-1530,-1190),(x,-1430,-1270),(x,-1430,-1700),(x,-1336,-1830),
                  (x,-1336,-2072),(x,-1420,-2226)],63,patina if h else titan,n=6)
            for z in (-1327,-1652):
                drum(x,-1430,z,37,22,brass if h else steel,6)
        for z in (-1901,-1957):
            block(s*219,-1316,z,146,18,8,soft)
        block(s*235,-1448,-1680,239,153,276,graphite,16)
        block(s*226,-1361,-1520,174,44,65,glazing)
        for z in (-1510,-1470):
            block(s*226,-1336,z,183,8,5,brass)
    block(0,-1469,-1098,524,65,208,glazing,12)
    block(0,-1416,-1100,537,143,29,graphite)
    for x in range(-2,3):
        block(x*91,-1433,-1076,5,18,173,brass)
    block(0,-1378,-1059,361,12,7,strip)
    block(0,-1260,-2341,207,265,233,titan,48,20)
    block(0,-1126,-2240,136,18,18,strip)
    for z in (-2136,-2054):
        beam((-473,-1329,z),(473,-1329,z),60,titan,n=8)
    pas_dna()
    if blisko:
        przyczolek_tn()


def pas_dna(detal=True):
    # Ten sam przekrój jak przed wejściem pod R01. Dwie połówki
    # zamykają się dokładnie na osi, również w pustej wnęce masztu M03.
    block(0,-592.5,-2705,946.22,1185,74,void)

    def plyta(x, y, z, w, d, m):
        emit([(x+a*w, -y+b*d, z) for a,b in
              ((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))],[(0,1,2,3)],m)

    if not detal:
        plyta(0,592.5,-2619,944,1184,graphite)
        plyta(236.5,892,-2617,465,431,titan)
        plyta(-236.5,659,-2618,178,11,soft)
        return
    for i,x in enumerate((-236.5,236.5)):
        for j,(y,w) in enumerate(((192,362),(528,212),(892,431))):
            plyta(x,y,-2619,465,w,titan if j==2 and i else graphite)
            if detal and i+j==1:
                plyta(x-88,y,-2615,208,15,void)
        for y in (393,652,1117):
            plyta(x,y,-2625,468,9,titan)
    plyta(-236.5,659,-2618,178,11,soft)
    if detal:
        for j in range(3):
            plyta(-122.5+j*30,659,-2618,13,11,strip if not j else brass)
        for j in range(7):
            plyta(j*43-372.5,393,-2621,24,30,steel)


station('Pylon', 'Węzeł nośny i magistrale')
widelec(True,True)
section('01 / Głowica i rozwidlenia','widelec','nosne')
station('Pylon-M', 'Instalacje i kolektor')
widelec(True)
section('01 / Głowica i rozwidlenia','widelec','nosne')
station('Pylon-LOD', 'Węzeł nośny z daleka')
widelec(False)
section('01 / Sylweta','widelec','nosne')
station('PasDna', 'Światła podejścia w hali')
pas_dna()
section('01 / Dno pod bramą', 'pas-dna', 'nosne')


# Pas zieleni jest częścią danego tarasu. Do gry przekazujemy jedynie
# montaż, a drzewa o kilku poziomach szczegółowości dostarcza Terra Nova.
def nasadzenie(x, y, z, w, h, k):
    sad.extend((x, y, z, w, h, k))


def podglad_ogrodow():
    # Każda kolekcja macierzysta zachowuje taki sam porządek ścian co
    # manifest. Rośliny dla oblotu w Blenderze należą do kolekcji podrzędnej.
    global col
    macierz=col
    for kod,rodzic in ports.items():
        tab=[o['tn_sad'] for o in rodzic.objects if 'tn_sad' in o]
        if not tab:
            continue
        col=bpy.data.collections.new('Korony drzew  /  '+kod)
        rodzic.children.link(col)
        for liczby in tab:
            for i in range(0,len(liczby),6):
                x,y,z,w,h,k=liczby[i:i+6]
                ogt_podglad(x,y,z,h,round(k),w)
        section('TN  /  Zieleń  /  '+kod)
    col=macierz


# Oddzielna biblioteka brył. Ziemia pod każdą pochodzi z planu ulic.
for modul in ('wiezowce','arkadia','palmiarnia','pierzeje','skwer','konsola','brama','przystanek','korona','bulwar',
              'witryny','loggia','pasaz-miejski','pochylnia','chlodnia','aleja','weranda','gora','auta','przelot','portal','odprawa'):
    plik = Path(__file__).with_name('r01-' + modul + '.py')
    exec(compile(plik.read_text(encoding='utf-8'),str(plik),'exec'),globals())

def nad_kanalem(detale):
    # Górą biegnie ekspres, parter należy do pieszych. Za oranżeriami
    # jest dwukierunkowa ulica na wysokości -418.3. Zachowuje wspólny
    # przekrój na obu końcach każdego przęsła, łącznie z uproszczeniem.
    block(0,-2096,-419.2,1892.1,29,.9,navy)
    for y in (-2108,-2084):
        block(0,y,-418.3,1892.1,.7,.08,champagne)
    block(0,-2096,-418.3,1892.1,.36,.1,brass)
    block(0,-1711,-419.3,1892.1,23,.71,titan)
    block(0,-1695,-419.4,1892.1,2.1,1.22,brass)
    block(0,-1695,-418.18,1892.1,.75,.22,soft)
    block(0,-1695,-416.9,1892.1,.4,.31,graphite)
    block(0,-1746,-419.25,1892.1,90,.52,steel)
    block(0,-1805,-419.25,1892.1,16,.47,steel)
    if not detale:
        return
    # Płynna ścieżka rozdziela się na wejściach do hal. Złoty brzeg
    # prowadzi wzdłuż wody i linii cienia pod konarami.
    def os(x):
        return -1754+18*cos(pi*x/236.5)+6*sin(3*pi*x/473)
    p=[(x,os(x),-418.37) for x in (-946+1892*i/88 for i in range(89))]
    sw21_trakt(p,18,slab)
    for d in (-8.7,8.7):
        sw21_trakt(sw21_rzad(p,d,.07),.63,brass)
    for i in range(8):
        x=-827.75+236.5*i
        strona=1 if i%2==0 else -1
        # Co druga grupa po drugiej stronie pasażu. Pozostawione
        # prześwity biegną prosto na peron i do podcieni pod ogrodem.
        a=x+36*sin(i*7.9)
        b=os(a)+strona*32
        kat=.115*sin(i*2.9)
        rx=60+21*cos(4.2*i)
        sw21_owal(a,b,rx,16,14,[(-419,1,None),(-417.81,1,champagne),
                    (-417.59,.98,soft),(-417.32,.93,brass)],foliage,kat)
        for j in range(8):
            dx=rx*(-.81+j*.23)
            ogt_drzewo(a+dx,b+kat*dx+5*sin(6.99*(i+j)),-417.32,
                      13.5+5*cos(8.42*j+i*.88),17*i+j)
        # Groble przecinające deptak prowadzą na szersze belwedery.
        c=-940+236.5*i
        sw21_trakt([(c,-1808,-418.24),(c+12,-1753,-418.24),(c+5,-1699,-418.24)],12,champagne)
        for j in range(4):
            k=i*4+j
            xm=c+59.125*j+20
            ym=os(xm)-8.5
            block(xm,ym,-418.67,1.04,1.04,.81,steel)
            block(xm,ym,-417.86,.42,.42,5.34,brass)
            block(xm,ym,-412.7,1.16,1.16,.41,graphite)
            block(xm,ym,-412.29,.94,.94,1.78,strip)
            block(xm,ym,-410.57,1.76,1.68,.37,graphite)
            # Pary ławek przy ścieżce i niskie lampy na balustradzie.
            if j%2==0:
                block(xm,-1705,-418.69,8.1,1.26,.52,graphite)
                block(xm,-1705,-418.17,8.61,1.63,.19,champagne)
                block(xm,-1705.72,-418,8.47,.31,.48,brass)
                block(xm,-1705.92,-418.39,7.44,.09,.13,soft)
            block(xm,-1695,-416.58,.57,.53,.26,strip)
            block(xm,-1695,-418.7,.45,.45,1.92,steel)
            # Sylwetki na skraju alei, małe grupy z przerwami.
            for j2 in range(2+k%4):
                xx=xm-7+j2*1.17
                yy=-1714+3.1*sin(1.63*j2+k)
                h=1.69+.14*cos(j2*4.3+k*5)
                emit([(xx+d,yy,-418.56+f*h) for d,f in ((-.24,0),(.16,0),(.27,.75),(.1,.86),
                    (.14,1),(-.13,1),(-.08,.83),(-.26,.68))], [tuple(range(8))],
                    void if j2%3 else navy)
    # Osłonięty skwer przy ulicy oraz cieniste szpalery za torami.
    for i in range(10):
        x=(i-4.5)*189.2
        y=-2136 if i%3 else -2056
        sw21_owal(x,y,78,15.3,12,[(-419,1,None),(-418.1,.98,patina)],foliage)
        for j in range(8):
            ogt_roslina(x-62+17.4*j,y+6.2*sin(2.1*j+i),-418.2,81*i+j)
        for z in (-1,1):
            block(x+42*z,y,-418.09,1.2,2.6,4.7,soft)


def pasaz(detale):
    # Podpory, restauracje i nabrzeże. Ogrody oraz pociąg nad nimi
    # to osobne ruchome lub odłączalne obiekty na długiej, wspólnej belce.
    block(0,-1957,-863,1893,484,252,graphite)
    block(0,-1938,-623,1893,486,160,glazing)
    block(0,-1931,-463,1893,486,44,porcelain)
    block(0,-1686,-427,1893,9,5,soft)
    nad_kanalem(detale)
    if detale:
        for i in range(-4,5):
            x=i*210
            pion(x,-1700,-630,22,44,171,bone,5)
            block(x,-1677,-601,4,4,112,soft)
        for h in (-571,-512):
            block(0,-1690,h,1893,38,7,champagne)
            block(0,-1669,h+1,1893,7,3,strip)
        for k in (-1,1):
            x=k*472
            roundbox(x,-1723,-682,131,176,207,glazing,54,4)
            roundbox(x,-1723,-477,137,182,14,champagne,56,4)
            for h in (-613,-544):
                roundbox(x,-1723,h,138,184,8,porcelain,55,4)


zestaw_skwerow_tn()
for nazwa,det in [('Pasaz',True), ('Pasaz-LOD',False)]:
    station(nazwa,'Nabrzeże przed ogrodami')
    pasaz(det)
    section('02 / Aleja','promenada','nosne')

zestaw_wiez_tn()
zestaw_alei_tn()
zestaw_werand_tn()
zestaw_gor_tn()
zestaw_aut_tn()
zestaw_przelotow_tn()
zestaw_portali_tn()
zestaw_odprawy_tn()
zestaw_arkadii_tn()
zestaw_ogrodow_tn()
zestaw_pierzei_tn()
zestaw_konsoli_tn()
zestaw_przystanku_tn()
zestaw_bramy_tn()
zestaw_korony_tn()
zestaw_bulwaru_tn()
zestaw_loggii_tn()
zestaw_pawilonow_tn()

# Dopełnienie prześwitu w trzech odmianach bulwaru Korony. Skrajne
# przęsła prowadzą do pętli nawrotnej na powierzchni tej samej płyty.
station('Bulwar-Jezdnia','Korona, aleja widokowa')
block(0,-426.5,-39,945.58,53.35,52.92,titan)
block(0,-426.5,13.92,945.58,53,.18,navy)
block(0,-426.5,14.1,865,1.52,.23,champagne,.17)
for strona in (-1,1):
    y=-426.5+strona*23
    block(0,y,14.1,945.58,.65,.14,soft)
    block(0,y+strona*2,14.12,945.58,.64,.59,brass)
    for k in range(34):
        block((k-16.5)*25.66,-426.5+strona*11.41,14.11,9.7,.32,.11,porcelain)
    for k in range(15):
        x=(k-7)*63.04
        block(x,y+strona*2,14.71,.66,.68,9.62,graphite)
        block(x,y,24.33,.68,4.62,.49,champagne)
        block(x,y-1.6*strona,24.11,.61,1.47,.36,strip)
section('TN  /  Aleja widokowa', 'jezdnia', 'nosne')
station('Bulwar-Jezdnia-LOD','Korona, aleja z daleka')
block(0,-426.5,-39,945.58,53.35,53.1,navy)
for s in (-1,1):
    block(0,-426.5+s*23,14.1,945.58,1.1,.7,soft)
section('TN  /  Aleja widokowa', 'jezdnia', 'nosne')



zestaw_pochylni_tn()
zestaw_chlodni_tn()

# M03. Początek w zerze frachtowca. Tył ujemne Y, krawędź nabrzeża
# dodatnie Y. Wysokości i punkty podparcia odpowiadają skali TN M.
station('Zatoka', 'M03 / Magazyn przeładunkowy')
glyph.update({'M': [[[0,0],[0,10],[3,5],[6,10],[6,0]]],
              '3': [[[0,10],[5,10],[6,9],[6,6],[5,5],[6,4],[6,1],[5,0],[0,0]],[[2,5],[5,5]]]})
gniazda = json.loads((Path(__file__).resolve().parents[2] /
                      'assets/terra-nova/frachtowiec-m03/gniazda.json').read_text(encoding='utf-8'))
KX, KY, KZ = [d*gniazda['skala'] for d in gniazda['ladownia']['kontener']]


def kontener(x,y,z,m):
    """Kaseta magazynu jest tej samej wielkości co ruchomy ładunek TN-M."""
    block(x,y,z+.45,KX-1,KY-1,KZ-.9,m,1)
    for s in (-1,1):
        block(x+s*(KX/2-.64),y,z,1.28,KY,KZ,titan)
        block(x,y,z+KZ/2+s*(KZ/2-.6),KX-1,KY,1.2,m)
    for i in range(-4,5):
        block(x+i*2.88,y+KY/2-.46,z+1,.78,.85,KZ-2,m)
    block(x-9,y+KY/2,z+KZ-5,5,.3,2.1,porcelain)


# Pokład z podcięciem, odbojnicami i światłami prowadzącymi do windy.
block(0,-29,-308,1800,410,142,titan,80,24)
block(0,-34,-239,1720,464,67,graphite,39,16)
block(0,-28,-175,1664,443,31,slab,34)
block(0,193,-161,1594,14,24,porcelain,3)
for j in (-1,1):
    for i in range(14):
        x=j*(i+.5)*55
        block(x,201,-156,37,4,9,strip if i%4==0 else brass)
        block(x,156,-144,43,3,1,signal)
        if i%2==0:
            block(x,181,-144,4,4,11,titan)
            block(x,181,-133,5,5,2,polar)
    for i in range(4):
        beam((j*(130+i*179),141,-194),(j*(183+i*171),-104,-672),55,bone,39)
        beam((j*(165+i*175),141,-235),(j*(165+i*175),-104,-660),16,brass,29)
    for a,b,n in ((370,4,3),(517,4,2),(96,4,1),(245,2,2)):
        block(j*(a+16*(b-1)),12,-144,32*b,28,5,titan,2)
        for i in range(b):
            for h in range(n-(i%3==2)):
                lakier=(ochre,steel,porcelain,signal,ochre,patina)[(i+j*h+3*a//50)%6]
                kontener(j*(a+32*i),12,-139+h*KZ,lakier)
    for h in (178,185):
        block(420*j,h,-137,799,1.2,1.2,brass)
    for i in range(19):
        block(j*(36+i*43),178,-144,1.6,1.6,8,brass)
    for i in range(9):
        x=j*(63+i*75)
        block(x,121,-144,68,.9,.4,bone)
        block(x,130,-144,64,.6,.4,signal)
        block(x,90,-144,31,16,.6,titan,2)
        for s in (-1,1):
            block(x+s*9,90,-143.3,1,16,.5,champagne)
for i in range(-4,5):
    block(i*93,66,-144,73,4,1,champagne)
section('06 / Podbudowa i galeria pod statkiem','poklad','nosne')

# Kieszeń magazynu. Zostawiamy wolną pełną obwiednię suwnicy i sprzęgu.
block(0,-224,-229,1590,113,615,graphite,38)
for j in range(-4,5):
    x=j*121
    pion(x,-164,0,116,21,257,void,11)
    block(x,-149,68,101,9,28,glazing)
    block(x,-145,63,105,14,4,champagne)
    block(x,-140,89,87,6,4,soft)
    for h in (-83,-42):
        block(x,-152,h,96,9,32,vent)
        for k in range(5):
            block(x,-144,h+2+6*k,91,6,2,titan)
    for s in (-1,1):
        block(x+s*54,-148,-139,6,26,287,steel)
    for h in (112,-131):
        block(x,-132,h,99,42,13,graphite)
        block(x,-106,h,72,11,5,soft)
    for h in (-18,48):
        block(x,-128,h,119,51,5,titan)
        block(x,-101,h,114,2,2,brass)
        block(x,-104,h+13,119,2,1.4,signal)
        for k in range(-2,3):
            block(x+k*24,-104,h+4,1.6,1.6,10,signal)
    for side in (-1,1):
        block(x+side*47,-130,12,8,12,28,patina)
        block(x+side*47,-123,15,2,4,18,strip)
        for k in range(4):
            block(x+side*(4+9*k),-155,4,3,7,30,steel)
    block(x,-147,-5,57,12,6,brass,2)
for j in (-1,1):
    for i in range(4):
        v=j*(407+19*i)
        line([(v,-87,-140),(v,-87,-92),(v,-119,-61),(v,-119,130),(v,-78,157)],
             13,brass if i%3==0 else steel,n=8)
        for z in (-65,82):
            drum(v,-119,z,9,6,graphite,8)
    for z in (-55,47):
        roundbox(j*609,-47,z,206,233,41,glazing,49,3)
        roundbox(j*609,-47,z+41,222,247,12,bone,45,3)
        block(j*609,73,z+37,111,3,4,strip)
    for h in (0,99):
        for i in (-1,1):
            block(j*609+i*58,42,h,14,28,52,steel)
section('07 / Kieszeń magazynu','magazyn','nosne')
# Lewy maszt trzyma uchwyt na dziobie (model jest obrócony o pół obrotu).
block(-350,-11,-149,75,94,303,titan,22)
pion(-320,12,-7,42,58,136,graphite,12)
for z in (-133,78):
    block(-350,-9,z,89,108,52,graphite,15,5)
    block(-350,44,z+7,53,4,37,vent,1)
    for h in range(4):
        block(-350,48,z+12+h*7,48,4,2,steel)
for s in (-1,1):
    x=-353+s*15
    drum(x,42,-79,6,153,brass,10)
    for z in (-77,45):
        drum(x,42,z,9,29,titan,10)
        drum(x,42,z+5,9.5,2,signal,10)
    for z in (-48,33):
        block(-338,56,z-13,68,9,27,graphite,4)
        beam((-363,65,z),(-307,65,z),7,signal)
for z in (-48,33):
    cyl_y(-325,68,z,13,19,titan,12)
    cyl_y(-325,79,z,9,5,brass,12)
    cyl_y(-325,82,z,5,4,steel,10)
    for k in range(4):
        beam((-357+k*5,65,z-8),(-361+k*5,65,z+7),2.6,signal)
for z in (-14,-2):
    block(-350,54,z,5,4,8,aqua)
for h in (-49,24):
    beam((-304,-22,h),(-335,-106,h+33),21,signal,21)
    block(-300,48,h,11,33,11,soft,3)
for i in range(3):
    beam((-384,-99,103+i*11),(-325,-35,103+i*11),8,brass,n=6)
section('07 / Maszt sprzęgający','maszt','sprzeg')
# Podparcia ramy przeładunku, w rzeczywistych punktach krańcowych toru.
for x in (-51,-72):
    block(x,96,-146,11,19,188,graphite,4)
    block(x,96,39,14,24,3,signal,1)
    for y in (-22,113):
        beam((x,y,108),(x,y,146),8,signal,9)
for x in (-17,-41):
    block(x,86,-146,8,11,124,titan,2)
    beam((x,88,-43),(x,58,-26),6,brass)
for x in (-7,-115):
    beam((x,-108,137),(x,128,137),12,signal,14)
    for y in (-46,114):
        beam((x,y,137),(-61,y,148),7,signal,8)
for x in (-51,-72):
    beam((x,-70,147),(x,119,147),8,signal,9)
    for y in (-22,113):
        block(x,y,112,12,15,5,titan,2)
        block(x,y,120,12,15,5,signal,2)
        block(x,y,137,12,15,5,titan,2)
# Portyk dźwignicowy nad animowanym wysięgnikiem. Dolne podłużnice
# są za strefą ruchu wózka. Przed nią zostaje wolny widok na liny.
for y in (-62,48):
    for z in (119,146):
        block(0,y,z,853,9,5,signal)
        block(0,y+5,z+1.5,853,1.4,1.7,patina)
    for k in range(-17,17):
        beam((k*25,y,121 if k%2 else 148),((k+1)*25,y,148 if k%2 else 121),3,signal,4)
    for x in (-401,-115,-7,195,401):
        block(x,y,112,31,22,44,signal,3,2)
        block(x,y+11,127,23,3,19,graphite)
        for s in (-1,1):
            cyl_y(x+5*s,y+14,136,4.2,4,steel,10)
        block(x,y+12,117,16,2,3,polar)
for x in (-397,-282,-173,123,238,394):
    block(x,-15,146,7,127,8,titan)
    for y in (-39,17):
        beam((x,y,154),(x,y-50,172),9,brass,11)
    block(x,51,117,42,3,3,strip)
section('07 / Złącza, windy, instalacje','suwnica','dzwig')

block(0,-111,169,1577,260,32,graphite,54,8)
block(0,-123,198,1545,241,138,titan,35)
pion(0,2,258,734,32,144,void,28)
pion(0,19,257,686,12,129,graphite,24)
napis('M03',0,31,242,56,enamel,gr=1.41)
znak(0,31,291,38,brass)
for j in (-1,1):
    for i in range(3):
        block(j*(153+i*39),29,239,32,9,7,strip)
    for i in range(5):
        x=j*(54+i*113)
        block(x,-84,155,81,151,16,steel,9)
        for k in range(3):
            for l in (-1,1):
                block(x+17*l,-109+k*39,152,29,21,6,polar)
        block(x,19,181,61,10,4,strip)
        block(x,29,160,79,8,5,titan)
        beam((x,-91,171),(x,54,166),14,titan,8)
        block(x,49,164,45,25,5,graphite)
        block(x,63,164,37,4,2,soft)
    for k in range(2):
        u=j*(706+k*112)
        beam((u,83,-603),(j*729,52,90),91,porcelain,123)
    tarcza_xz([(j*x,z) for x,z in [(660,-54),(620,71),(426,298),(432,436),
               (574,436),(766,221),(830,440),(945,440),(945,319),(803,50),(759,-80)]],
               159,216,porcelain,13)
    beam((j*527,157,285),(j*729,157,54),14,brass,23)
    beam((j*531,166,283),(j*719,166,68),9,strip,11)
    block(j*736,161,0,25,14,84,strip,6)
    block(j*706,111,239,34,41,196,aqua)
    # Pionowe rygle i poręcz na górnym pomoście.
    block(j*301,42,168,602,54,6,steel)
    for x in range(16,606,29):
        block(x*j,68,174,2,3,13,signal)
    for z in (180,187):
        block(j*301,68,z,602,2,2,signal)
section('08 / Węzeł M03, oprawy robocze i oznakowanie','dach','strop')

station('Hala-LOD','Zakłady z oddali')
block(0,4680,-860,1849,5678,492,graphite,197)
block(0,5820,-368,1572,2737,655,titan,255)
block(0,4420,187,1151,86,44,soft)
for x in (-1,1):
    block(x*718,2930,-432,245,705,941,bone,73)
block(0,2930,482,1566,708,201,porcelain,151)
section('10 / Sylweta przemysłu')

def usztywnienie(det):
    # Górą biegną przewody i pomost dokowy. Dwie przewiązki przenoszą
    # obciążenie do stopy pod kilem. Wnętrza nie wchodzą w obrys bramy C03.
    block(0,11647,-2453,1896,481,1029,graphite,83)
    for z in (-2411,-1509):
        block(0,11865,z,1896,274,117,titan,34)
        block(0,12006,z+34,1896,19,21,brass)
    block(0,11908,-1861,1896,114,236,glazing)
    block(0,11968,-1688,1896,12,16,soft)
    block(0,11944,-2114,1896,106,65,vent)
    profil=[(-110,-2786),(-137,-2122),(-745,-1222),(-746,-1120),(-563,-1120),
            (0,-1784),(563,-1120),(746,-1120),(745,-1222),(137,-2122),(110,-2786)]
    tarcza_xz(profil,12161,748,porcelain,19 if det else 0)
    beam((0,11773,-2582),(0,10420,-4021),224,bone,244)
    block(0,12160,-2320,78,27,268,brass)
    block(0,12183,-2209,37,29,116,strip)
    # Osłona górnej krawędzi kilu. Pod nią biegną magistrale, taśma
    # dojścia i szyby zasilające chłodnie oraz zamknięte stanowiska.
    block(0,11438,-1395,1898,957,281,graphite)
    block(0,11563,-1115,1898,789,96,steel)
    block(0,11948,-1086,1798,35,32,brass)
    if not det:
        return
    for i in (-1,1):
        x=i*826
        block(x,11682,-1428,163,761,429,titan,47)
        block(x,12070,-1312,117,127,245,champagne,21)
        block(x,12137,-1277,54,14,163,soft)
    for j in range(-2,3):
        x=j*272
        block(x,11973,-1305,231,141,154,vent)
        block(x,12046,-1214,196,23,19,brass)
        block(x,12053,-1152,116,18,19,soft)
    for z in (-2280,-2168,-1973):
        beam((-949,11939,z),(949,11939,z),71,brass if z==-2280 else steel,n=8)
    for s in (-1,1):
        block(s*797,11839,-2369,167,409,1032,titan,34)
        block(s*787,12028,-2303,88,133,318,vent,16)
        block(s*797,12042,-1725,112,117,131,glazing,12)
        for z in (-2421,-1920,-1535):
            block(s*801,12082,z,118,25,24,soft if z==-1535 else brass)
        beam((s*61,12167,-1852),(s*583,12167,-1233),26,brass,28)
        beam((s*147,12181,-1750),(s*374,12181,-1480),15,strip,17)
    for i in range(-4,5):
        block(i*209,11995,-1855,18,98,204,steel)
    for i in (-1,1):
        block(i*461,11604,-2774,421,301,106,titan,33)
        beam((i*563,11603,-2768),(i*711,10592,-3977),100,brass,76)
    block(0,10202,-4017,1896,608,152,titan,69)
    block(0,9920,-4102,732,271,99,graphite,51)


for model,det in (('Kil',True),('Kil-LOD',False)):
    station(model,'Wręgi zewnętrzne i magistrale')
    usztywnienie(det)
    section('13 / Ława i żebra','zebro','nosne')

station('Zasilanie','Przemysł / rozdzielnia i radiatory')
block(0,9540,-854,1897,2894,105,titan,84)
block(0,10740,-754,1897,318,154,graphite)
for y in (10674,10821):
    beam((-949,y,-566),(949,y,-566),71,brass,n=6)
    for x in (-753,753):
        block(x,y,-605,86,109,91,steel,23)
        block(x,y,-510,47,51,7,soft)
for j in (-1,1):
    x=446*j
    block(x,8591,-757,721,917,131,graphite,59)
    for k in range(5):
        block(x,8331+136*k,-632,546,93,78,vent)
        block(x,8331+136*k,-555,531,71,7,steel)
    block(x,9723,-775,776,1228,345,graphite,131,36)
    drum(x,9723,-441,351,81,porcelain,12,sy=1.38)
    drum(x,9723,-361,314,63,vent,12,sy=1.41)
    drum(x,9723,-297,209,59,steel,12,sy=1.4)
    drum(x,9723,-238,83,12,brass,12,sy=1.4)
    for k in (-1,1):
        line([(x+309*k,9104,-686),(x+334*k,9244,-426),(x+334*k,10140,-426),
              (x+298*k,10341,-598)],51,brass if j==k else steel,n=6)
        block(x+k*274,10292,-579,134,115,41,soft)
# Wspólny pion zasilający między dwiema bateriami radiatorów.
block(0,9403,-761,176,2263,449,titan,68,31)
block(0,9332,-326,126,1809,39,graphite,36)
block(0,9787,-287,13,592,8,soft)
block(0,11174,-1084,1898,372,238,steel)
block(0,11481,-1256,1896,492,126,graphite)
block(0,11290,-962,1898,62,27,brass)
# Osłony od strony obserwatora nadlatującego z kosmosu. Anteny
# podejścia należą do bramy. Światła zasilania są krótkie i białe.
for k in (-1,1):
    x=454*k
    block(x,11125,-881,794,355,197,graphite,42)
    block(x,11242,-757,676,178,109,glazing,19)
    block(x,11224,-655,729,237,38,porcelain,22)
    block(x,11346,-639,492,11,11,soft)
    for j in range(3):
        X=x+255*(j-1)
        block(X,11341,-936,44,114,269,steel)
        beam((X,11379,-806),(X,11725,-1070),47,champagne,62)
block(0,11238,-819,121,488,315,brass,24)
block(0,11261,-512,64,332,21,soft)
section('14 / Baterie radiatorów')

# Łącznik między zakrytym odcinkiem i wejściem do portu przeładunkowego.
station('Warsztat','Zaplecze dworca R01')
block(0,6395,-861,1889,3262,193,graphite,184)
block(0,6399,-669,1652,2971,196,steel,191)
for j in (-1,1):
    x=j*395
    for i in range(3):
        y=5391+i*1027
        block(x,y,-494,719,963,257,graphite,99,28)
        block(x,y,-249,663,911,44,bone,82)
        block(x,y,-207,563,767,37,vent,61)
        for k in range(7):
            block(x,y+(k-3)*94,-175,479,54,22,titan)
        for k in (-1,1):
            block(x+k*332,y,-451,56,399,341,brass,9)
            block(x+k*332,y,-109,24,288,11,soft)
    block(j*787,6645,-642,135,2389,537,titan,37)
    block(j*782,6419,-111,89,1804,63,signal,33)
    block(j*650,6582,-219,275,428,177,signal,43)
    block(j*656,6619,-42,279,319,69,glazing,24)
    block(j*656,6616,27,305,344,31,champagne,24)
    block(j*705,6585,56,55,179,73,steel,11)
for z in (89,244):
    beam((-744,6568,z),(744,6568,z),38,signal)
for j in range(-6,6):
    beam((j*121,6568,89 if j%2 else 244),((j+1)*121,6568,244 if j%2 else 89),28,signal)
block(164,6577,262,267,329,72,signal,24)
for x in (93,227):
    block(x,6438,-86,8,8,353,steel)
block(164,6416,-99,288,146,34,signal,17)
section('15 / Remiza i dźwig techniczny')

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:]
    sc = bpy.context.scene
    sc.unit_settings.system='METRIC'
    sc.unit_settings.scale_length=1000
    if len(args)>1 and not args[1].startswith('--'):
        podglad_ogrodow()
        bpy.context.preferences.filepaths.save_version=0
        bpy.context.preferences.filepaths.file_preview_type='NONE'
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args[1]),compress=True)
    export(os.path.abspath(args[0]),terra_nova=True)
