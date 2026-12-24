# R01 • oś wlotu −Y, dwie pochylnie ±3110, tor dla statku szerokości 2100.
station('R01','Terra Nova   /   Stocznia orbitalna')
# Podłużnice biegną do habitatu poniżej dna drogi, wierzch na -3000.
for x in (-4900,0,4900):
    reach=7820+43752-math.sqrt(43752**2-max(0,abs(x)-720)**2)
    block(x,(2900-reach)/2,-3740,1440,reach+2900,740,graphite,40,90)
    for s in (-1,1):
        block(x+s*485,(1200-reach)/2,-3080,180,reach+1200,80,steel)
    block(x,1900,-3200,1870,2300,1600,void,310)
for z,w,d,h,k,m in [(-3360,13680,9390,810,void,1620),(-2650,14860,9760,520,titan,1450),
    (-2200,15220,10050,230,brass,1360),(-1990,15480,10190,675,graphite,1320),
    (-1450,15660,10490,465,bone,1190),(-1000,15520,10470,249,graphite,1160)]:
    block(0,5230,z,w,d,h,k,m,55)
for s in (-1,1):
    for i in range(10):
        y=950+i*930
        x=s*(7380 if i in (0,9) else 7730)
        block(x,y,-2120,490,810,1110,graphite,145,67)
        block(x+s*158,y,-1890,330,614,806,champagne,90,66)
        beam((s*6290,y,-3180),(x+s*95,y,-1700),275,steel,480)
        block(x+s*329,y,-1660,24,390,21,strip)
    # Rozcięty pas czołowy. Pod pomostem widać przewody i zwijadła.
    for i in range(5):
        cx=s*(803+1280*i)
        block(cx,10457,-2488,1240,188,1538,void,50)
        block(cx,10658,-1911,1277,487,75,titan,36,19)
        block(cx,10580,-2042,1277,230,124,graphite)
        for j in range(6):
            block(cx+(j-2.5)*181,10705,-2002,137,43,32,soft if j%4 else brass)
        for z,r,hue in ((-1415,153,signal),(-1646,35,patina),(-1710,22,bone),(-2190,64,steel)):
            beam((cx-625,10742,z),(cx+625,10742,z),r*2,hue,n=12)
        for j in (-1,1):
            for d,w,r,m in [(492,93,185,titan),(402,57,166,brass),(313,30,166,graphite)]:
                beam((cx+j*d,10742,-1415),(cx+j*(d+w),10742,-1415),2*r,m,n=12)
            block(cx+j*404,10693,-1102,100,340,209,titan,26)
            block(cx+j*404,10865,-1059,55,18,28,strip)
        if i%2==1:
            for j in range(9): beam((cx+58*j-259,10742,-1415),(cx+58*j-207,10742,-1415),382,graphite,n=12)
        # Złote relingi na tle zabudowy wnęk.
        for z in (-1811,-1748,-861,-816):
            block(cx,10916,z,1280,10,9,brass)
        for j in range(5):
            for z in (-1854,-893): block(cx+j*253-505,10916,z,9,9,108,brass)
        bx=cx-631*s
        block(bx,10712,-2510,233,609,1543,titan,66,21)
        beam((bx,10740,-2400),(bx,10961,-1090),188,bone,187)
        block(bx,10968,-1557,158,156,254,porcelain,18)
        for j in (-1,1): block(bx+j*31,11056,-1480,20,26,81,strip)
    block(s*3443,10669,-985,6400,546,93,champagne,21,21)
    for i in range(37):
        block(s*(334+i*172),10949,-963,158,23,39,bone)
    block(s*3443,10766,-857,6400,303,79,graphite)
    block(s*3443,10919,-822,6281,15,12,soft)
section('01 • Kile i komory wymienników')
# Pokłady serwisowe. Linie wodzące, odboje, płyty włazów i oznakowanie progów.
def slip(cx,side):
    num='01' if side>0 else '02'
    block(cx,5320,-787,3760,10600,74,void,120)
    for i in range(19):
        y=352+i*553
        block(cx,y,-735,2890,545,66,titan,45,11)
        block(cx,y,-671,1670,525,15,slab,22,6)
        for t in (-1,1):
            block(cx+t*538,y-267,-670,400,21,17,void)
            block(cx+t*538,y-267,-652,221,11,4,titan)
            for k in (-1,1):
                block(cx+t*(538+167*k),y-267,-653,16,12,4,brass)
            block(cx+t*811,y+203,-659,26,66,11,vent)
            if i%3==0:
                block(cx+t*889,y+192,-658,58,98,12,void,10)
                block(cx+t*889,y+192,-645,29,71,7,aqua)
        if i not in (2,3,14,15,16,17):
            block(cx,y,-658,16,330,9,champagne)
            block(cx,y,-646,7,90,4,polar)
        for s in (-1,1):
            x=cx+s*985
            block(x,y,-668,191,525,9,void,16)
            for k in range(5):
                block(x,y+(k-2)*98,-661,154,73,12,titan)
            if i%3==1:
                block(x,y,-647,55,113,11,strip)
            block(cx+s*784,y,-656,20,529,7,signal)
            block(cx+s*1160,y,-661,30,518,12,porcelain)
            if i%3==0:
                for j in (-1,0,1):
                    beam((cx+s*415,y+j*136-41,-647),(cx+s*665,y+j*136+37,-647),38,brass,8)
    for s in (-1,1):
        x=cx+s*1325
        block(x,5220,-726,205,10340,150,void,55)
        block(x,5220,-578,120,10318,23,steel)
        block(x,5220,-555,23,10312,9,brass)
        for i in range(40):
            y=250+i*255
            block(x-s*108,y,-645,85,191,129,graphite,16,12)
            block(x-s*108,y,-517,42,93 if i%5==0 else 30,7,strip if i%5==0 else steel)
    for y in (1670,):
        block(cx,y,-653,1350,844,15,void,110)
        napis(num,cx,y,-634,511,bone,True,1.43)
    for y in (9900,10135,10370):
        for s in (-1,1): beam((cx,y-90,-641),(cx+s*403,y+60,-641),56,aqua,7)
    for j in range(8):
        y=710+j*1270
        for s in (-1,1):
            for i in range(2):
                block(cx+s*(1478+100*i),y,-622,60,1175,177,steel,20)
    section('02 • Pochylnia '+num+'   /   wózki i światła podejścia')

# Rygiel bramowy jako szereg zamkniętych, fazowanych łuków w płaszczyźnie XZ.
# Skrajne punkty każdego łuku leżą poza obwiednią toru.
def arch(cx,y,depth,r,t,h,m,left=0,right=1,steps=16):
    pts=[]
    def profile(u,k):
        # Łuk supereliptyczny z prostymi bokami.
        a=pi*(1-u)
        return (cx+(r+k)*math.copysign(abs(cos(a))**.61,cos(a)),345+(h+k)*max(0,sin(a))**.63)
    for j in range(steps+1):
        u=left+(right-left)*j/steps
        for d,k in [(-1,0),(1,0),(1,t),(-1,t)]:
            x,z=profile(u,k)
            pts.append((x,y+depth*d*.5,z))
    # Kolejność przekroju: od strony kanału, ku wlotowi, następnie na zewnątrz.
    fs=[(3,2,1,0),(4*steps,4*steps+1,4*steps+2,4*steps+3)]
    for j in range(steps):
        for i in range(4):
            a=4*j+i;b=4*j+(i+1)%4
            fs.append((a,b,b+4,a+4))
    emit(pts,fs,m)

def gate(cx,side):
    for i,y in enumerate((9850,8420,1820,595)):
        front=i==0
        r=1410 if front else 1450
        h=1400 if front else 1475
        d=624 if front else 275
        arch(cx,y,d,r,367,h,graphite)
        for s in (-1,1):
            x=cx+s*(r+180)
            block(x,y,-646,360,d,1030,graphite,28)
            block(x,y+d/2,-480,237,50,835,champagne,18)
            block(x-s*116,y+d/2+28,-390,33,23,744,aqua)
            for z in range(-353,340,143):
                block(x+23*s,y+d/2+24,z,160,29,53,void,5)
                block(x+23*s,y+d/2+44,z+9,141,12,30,strip)
        arch(cx,y+d/2,80,r+20,50,h+20,brass)
        arch(cx,y+d/2+14,60,r,14,h,aqua if front else brass)
        arch(cx,y-d/2+4,30,r+23,25,h+23,strip)
        arch(cx,y,33,r-12,16,h-12,strip)
        for j in range(16):
            u=(j+.028)/16;v=(j+.972)/16
            arch(cx,y+20,d+103,r+105,312 if front else 219,h+105,porcelain if j%5!=1 else champagne,u,v,3)
            if front:
                arch(cx,y+87,d+36,r+309,59,h+309,brass,u,v,3)
                arch(cx,y+99,d+25,r+215,33,h+215,steel,u,v,3)
                arch(cx,y+104,d+28,r+220,20,h+220,strip,u+.009,v-.009,3)
            # Żebra, włazy rewizyjne i oprawy w łuku.
            if front:
                arch(cx,y+364,63,r+369,22,h+369,champagne,u,v,3)
                for q in (u+.005,v-.005):
                    arch(cx,y+365,76,r+132,45,h+132,graphite,q,q+.0024,1)
                arch(cx,y-90,68,r-10,42,h-10,steel,u,v,3)
                arch(cx,y-102,41,r-16,16,h-16,strip,u+.004,v-.004,3)
        if front:
            for j in range(28):
                arch(cx,y-576,488,r+90,155,h+90,titan,j/28+.002,(j+1)/28-.002,2)
            pion(cx,y+490,2006,1580,290,543,graphite,105)
            pion(cx,y+636,2006,1436,22,428,void,73)
            napis('D0'+('1' if side>0 else '2'),cx,y+661,2006,278,enamel,False,.91)
            for s in (-1,1):
                for j in range(3): block(cx+s*(537+j*60),y+661,1900,36,13,214,brass)
    section('03 • Ribs   /   brama, oświetlenie i żebra')

def crown(x,y,z,w,d,h,levels,acc):
    # Nadbudowa na szkielecie. Ściany techniczne między gzymsami, na ostatnim poziomie jeden pas szyb kapitanatu.
    roundbox(x,y,z,w*.88,d*.9,h,graphite,w*.15)
    for i in range(levels):
        v=z+i*h/levels
        a=w*(1-.025*(i%3));b=d*(1-.018*(i%3));r=min(a,b)*.24
        roundbox(x,y,v,a,b,h/levels*.18,porcelain,r)
        roundbox(x,y,v+h/levels*.18,a-54,b-54,h/levels*.82,technika,r*.94)
        if i==levels-1:
            roundbox(x,y,v+h/levels*.5,a-44,b-44,h/levels*.34,sterownia,r*.95)
        for s in (-1,1):
            block(x,y+s*(b/2-24),v+.44*h/levels,a*.65,24,6,brass)
            block(x+s*(a/2-24),y,v+.44*h/levels,24,b*.62,6,brass)
            for k in range(9):
                block(x+s*(a/2-25),y+(k-4)*d*.063,v+h/levels*.16,45,11,h/levels*.88,champagne)
                block(x+(k-4)*w*.061,y+s*(b/2-25),v+h/levels*.16,11,45,h/levels*.88,champagne)
        roundbox(x,y,v+h/levels*.92,a+11,b+11,h/levels*.07,brass,r)
        roundbox(x,y,v+h/levels*.86,a-26,b-26,h/levels*.036,soft,r)
    roundbox(x,y,z+h,w+94,d+70,101,porcelain,min(w,d)*.23)
    roundbox(x,y,z+h+60,w+103,d+78,17,champagne,min(w,d)*.23)
    roundbox(x,y,z+h+98,w*.8,d*.77,21,brass,min(w,d)*.16)
    roundbox(x,y,z+h+119,w*.77,d*.74,19,titan,min(w,d)*.16)
    for i in range(6):
        u=x+(i-2.5)*w*.097
        block(u,y,z+h+136,w*.072,d*.51,23,void)
        for j in (-1,1): block(u+j*w*.032,y,z+h+159,w*.009,d*.51,13,steel)
    for s in (-1,1):
        for k in range(8):
            block(x+s*w*.356,y+d*(k-3.5)*.069,z+h+136,62,81,28,graphite)
            block(x+s*w*.356,y+d*(k-3.5)*.069,z+h+164,44,28,6,soft if k%3==1 else bone)

def aerial(x,y,z,h):
    drum(x,y,z,78,87,titan)
    drum(x,y,z+80,40,h-80,champagne,8,12)
    for k in (.35,.65,.89): drum(x,y,z+h*k,36,21,void,8)
    drum(x,y,z+h,22,49,alert,8)

# Pionowy pirs. Latarnia jako znak rozpoznawczy R01 na osi obu pochylni.
roundbox(0,5290,-763,2700,10380,1643,titan,492)
for s in (-1,1):
    for k in range(3): block(s*(815+146*k),5190,877,87,8410,54,champagne if k==1 else steel)
    for i in range(10):
        y=1050+890*i
        block(s*680,y,865,116,540,95,void,25)
        for j in range(5): block(s*680,y-216+j*108,955,86,33,13,soft if j%4 else brass)
for i in range(6):
    y=1520+i*1196
    roundbox(0,y,867,1120,972,160,graphite,234)
    roundbox(0,y,1024,1060,894,56,porcelain,244)
    for j in range(6):
        block((j-2.5)*132,y,1080,99,652,28,vent,17)
        block((j-2.5)*132,y,1107,14,628,7,brass)
roundbox(0,9210,745,2200,2710,2020,porcelain,648)
roundbox(0,9760,-611,2090,2460,3274,porcelain,540)
# Trzy odlewy o wspólnym obrysie. Boki przechodzą łukiem w podwieszenie wieży.
def tarcza(y,w,d,m):
    points=[(-.495,2532),(0,2566),(.495,2532),(.741,2470),(.881,2324),(.905,2119),(.852,1756),
        (.799,1418),(.784,230),(.761,78),(.691,-46),(.592,-163),(.551,-321),(.534,-681),(.492,-747),
        (0,-791),(-.492,-747),(-.534,-681),(-.551,-321),(-.592,-163),(-.691,-46),(-.761,78),(-.784,230),
        (-.799,1418),(-.852,1756),(-.905,2119),(-.881,2324),(-.741,2470)]
    pts=[(x*w,y+h,900+(z-900)*(w/1050)**.46) for h in (0,d) for x,z in points]
    n=len(points)
    emit(pts,[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+
        [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],m)
tarcza(10807,1086,225,porcelain)
tarcza(11018,1019,41,patina)
tarcza(11053,990,32,brass)
tarcza(11077,952,23,void)
for j in range(-4,5):
    block(136*j,11100,-679 if abs(j)<4 else 20,5,4,2910 if abs(j)<4 else 2211,graphite)
napis('R01',0,11128,891,558,enamel,False,.81)
napis('TERRA NOVA',0,11113,317,114,enamel,False,.95)
znak(0,11133,1760,734,brass)
for s in (-1,1):
    block(s*574,11107,316,132,11,8,brass)
    block(s*636,11054,-74,21,29,1506,brass)
    for j in range(2):
        line([(s*(812+j*72),10950,-268),(s*(812+j*72),10950,2000),
              (s*(732+j*72),10600,2720),(s*(670+j*72),9700,3320)],64,porcelain if not j else brass)
    roundbox(s*939,9410,864,354,1906,1690,champagne,163)
    block(s*1070,9410,1260,108,931,1030,vent,41)
    for k in range(9): block(s*1128,9410,1270+k*119,22,811,23,soft)
    beam((s*820,10180,1930),(s*925,8930,3580),219,bone,377)
crown(0,9230,2620,2330,2600,695,4,strip)
roundbox(0,8940,3437,1370,1450,799,bone,396)
crown(0,8950,3650,1530,1800,474,3,aqua)
for x,y,h in ((0,8750,1380),(-379,9110,835),(380,9110,580)): aerial(x,y,4261,h)
for i in range(5):
    block(0,8120-i*360,1233+i*140,820,354,88,steel,43)
    block(0,8120-i*360,898,480,263,340+i*140,graphite,43)
section('05 • Kapitanat R01   /   latarnia i elewacja dziobowa')
for side in (-1,1):
    cx=3110*side
    slip(cx,side)
    gate(cx,side)
    pier(cx,side)
    # Dwa rzędy stoczni. Żebra szampańskiej osłony przykrywają kanały ciepłownicze.
    x=side*6230
    roundbox(x,5300,-880,2720,9910,1456,graphite,769)
    for i in range(9):
        y=1050+1040*i
        block(x+side*575,y,-555,1570,926,1271,bone,126,126)
        block(x+side*1040,y,-503,827,697,1251,porcelain,143,107)
        block(x+side*1300,y,-240,380,675,330,graphite,76)
        block(x+side*1497,y,-171,20,366,25,aqua)
        if i not in (0,7,8):
            block(x-355*side,y,535,1470,870,211,titan,161,71)
            for j in range(7):
                block(x-355*side,y+95*(j-3),745,920,66,79,vent,19)
                block(x-355*side,y+95*(j-3),811,894,24,19,steel)
            for j in (-1,1):
                drum(x+460*side,y+j*230,711,195,152,graphite,12)
                drum(x+460*side,y+j*230,860,166,19,brass,12)
                drum(x+460*side,y+j*230,877,134,41,void,12)
                for k in range(-2,3): block(x+460*side+39*k,y+j*230,914,17,197,17,steel)
            for s in (-1,1):
                block(x-65*side,y+s*435,704,2010,48,100,champagne)
    for s in (-1,1):
        block(x+side*(786+146*s),5250,741,93,8900,108,brass if s<0 else steel,27)
        for j in range(23): block(x+side*(786+146*s),940+j*373,844,82,57,38,void)
    # Skrzydła dziobu i światła podejścia
    roundbox(x,9440,223,2300,2670,1610,porcelain,718)
    roundbox(x,9890,5,2050,2180,1755,porcelain,441)
    pion(x,10995,853,1550,70,1194,champagne,254)
    pion(x,11032,843,1496,32,1128,porcelain,224)
    num='01' if side>0 else '02'
    napis(num,x,11066,857,667,enamel,False,1.71)
    napis(num,x,11093,857,663,graphite,False,1.37)
    roundbox(x,9867,-521,2054,2164,568,graphite,473)
    for k in range(4):
        roundbox(x,9867,-444+k*135,2102,2196,36,patina if k==3 else titan,451)
        for t in range(6): block(x+(t-2.5)*216,10956,-404+k*135,158,28,21,soft)
    for z in (32,129,1463,1591):
        roundbox(x,9890,z,2086,2216,33,champagne,442)
    for j in (-1,1):
        block(x+j*803,10892,223,60,117,1120,brass,22)
        block(x+j*804,10962,266,21,33,911,strip)
    for s in (-1,1):
        block(x+s*867,10654,45,104,224,1457,brass,33)
        block(x+s*867,10774,130,54,21,1143,strip,8)
    crown(x,9430,1801,2390,2630,578,3,strip)
    for j in (-1,1): aerial(x+j*636,9170,2511,460+j*150)
    roundbox(x,1180,250,1950,2180,1010,porcelain,561)
    crown(x,1220,1255,1960,2120,323,2,strip)
    section('06 • Maszynownia i dworzec załóg')

# Dźwigary obrzeża, dokowanie promów i zaplecze maszynowni. Półki po obu
# stronach pochylni spoczywają na zmiennej szerokości zewnętrznego pancerza.
for s in (-1,1):
    for i in range(10):
        y=236+701*i
        x=8560*s
        block(x,y,-852,1420,694,104,titan,24)
        block(x,y,-749,1370,655,49,graphite,52)
        block(x,y,-705,1126,535,41,bone if i%4==0 else steel,45,17)
        for t in (-1,1):
            block(x+t*616,y,-704,27,655,18,brass)
            block(x+t*623,y,-681,28,150,12,soft)
        if i not in (0,1,6,9):
            block(x,y,-668,911,438,110,titan,66,33)
            for k in range(6):
                block(x+(k-2.5)*121,y,-560,90,304,33,vent,13)
        else:
            for k in range(2):
                block(x+s*(213-k*411),y,-662,362,396,230,graphite,32,28)
                block(x+s*(213-k*411),y,-432,336,359,48,signal if k==1 else champagne,24)
                block(x+s*(213-k*411),y,-384,247,264,16,steel)
    # Pionowe światła na żebrach i parowniki w wycięciach.
    for i in range(1,8):
        y=1050+1040*i
        x=s*7717
        for z in (-202,316):
            block(x,y,z,53,446,221,titan,12)
            for k in range(5): block(x+s*26,y,z+22+34*k,17,365,19,steel if k!=1 else soft)
        for j in (-1,1):
            block(x+s*25,y+299*j,-473,44,74,942,champagne,13)
            block(x+s*48,y+299*j,-213,18,29,531,brass)
    # Galeria techniczna po stronie kanału.
    for x in (0,6180*s):
        if not x and s==-1: continue
        block(x,163,-714,2050,293,899,graphite,78)
        for j in range(3):
            block(x,38,-609+j*236,1733,116,137,technika,30)
            if j==2:
                block(x,37,-609+j*236+86,1737,118,42,sterownia,30)
            else:
                for k in (-1,0,1):
                    tek_zaluzja(x+k*540,-20.5,-596+j*236,330,104,-1,5)
            block(x,-25,-613+j*236,1868,80,30,champagne,18)
        for t in (-1,1):
            block(x+t*894,-21,-710,154,167,1049,bone,37)
            block(x+t*894,-105,-492,76,15,643,void)
            block(x+t*894,-119,-409,21,21,515,strip)
        block(x,63,128,1966,211,162,porcelain,48)
        block(x,-54,166,1564,57,38,brass,11)
        # Znak odczytywany z kanału.
        start=len(V)
        pion(0,0,590,1290,184,617,graphite,166)
        pion(0,94,590,1202,28,530,void,138)
        napis('R01',0,127,590,308,enamel,False,.94)
        for j in range(start,len(V)):
            a,b,c=V[j]
            V[j]=(x-a,133-b,c)
        if x:
            for j in range(3):
                block(x+s*957,1259,343+j*262,148,1387,171,graphite,32)
                block(x+s*1035,1211,362+j*262,24,1247,104,technika)
                block(x+s*1051,1211,382+j*262,11,1015,16,soft)
    # Warsztat na lewym i prawym barku ringu
    x=s*8440
    roundbox(x,616,-711,2000,1720,464,graphite,432)
    for i in range(2):
        roundbox(x,616,-257+i*227,1900,1620,191,technika,391)
        roundbox(x,616,-96+i*227,1960,1680,64,champagne,412)
        roundbox(x,616,-106+i*227,1912,1632,10,soft,394)
        # Od strony kanału osprzęt w złotych ramach: gładki ciemny pas nie mówił, do czego służy budynek.
        for k in (-1.5,-.5,.5,1.5):
            u = x+k*296
            if (k+i) % 2 == .5:
                tek_brama(u,-194,-254+i*227,190,128,-1,k > 0,False,30,1+i)
            elif i:
                tek_szafa(u,-194,-10,200,112,-1,5)
            else:
                tek_zaluzja(u,-194,-240,210,118,-1,6)
    roundbox(x,616,180,2014,1739,111,porcelain,437)
    roundbox(x,616,286,1550,1322,30,brass,336)
    roundbox(x,616,313,1510,1276,23,graphite,340)
    for j in range(-3,4):
        block(x+j*154,616,332,105,884,39,vent,19)
    for i in range(2):
        beam((x+s*(562+i*90),1300,-313),(x+s*(548+i*90),5983,-581),63,patina if i else brass,n=8)
    for i in range(7):
        block(x+s*603,1510+i*693,-717,178,78,420-i*35,titan,21)
    # Druga kondygnacja pod najniższym zwijadłem.
    for i in range(4):
        x=s*(936+1442*i)
        block(x,9867,-3357,1428,693,990,graphite,43)
        block(x,10199,-3110,1384,110,509,void)
        for j in range(6):
            block(x+(j-2.5)*205,10284,-2945,178,71,144,technika_c)
            block(x+(j-2.5)*205,10321,-2992,126,24,15,soft)
        block(x,10225,-3145,1411,356,83,steel,38)
        block(x,10398,-3077,1381,16,15,brass)
        for k in range(7):
            block(x+(k-3)*195,10403,-3062,12,14,137,brass)
        block(x,10403,-2952,1357,12,13,brass)
        for j in (-1,1):
            beam((x+j*645,10267,-3209),(x+j*578,10571,-2334),113,titan,216)
            block(x+j*581,10611,-2612,49,77,115,strip)
    section('06 • Galerie maszynowni i pomosty zewnętrzne')
