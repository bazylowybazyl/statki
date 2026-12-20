"""Arkadia. Widłowy wspornik tarasu na ścianie miasta, w metrach.
Z = 0 na styku osiedli ze stropem, Y rośnie od ściany w stronę kanału.
Wczytać po warsztacie R01 i bibliotece materiałów Terra Novy.
"""

# Kolejne przekroje prawego dźwigara. X, Y, Z osi, półszerokość i półwysokość.
# Z tyłu żebra splatają się z trzonem, na końcach są osadzone w łożyskach.
kst_os = (
    (28,114,10,64,88), (48,221,17,75,95), (93,331,60,78,99),
    (154,456,111,76,96), (237,605,151,72,92), (317,780,180,69,87),
    (386,982,199,66,80), (438,1204,211,61,72), (477,1450,218,58,66),
    (500,1713,228,56,60), (512,1947,248,53,55), (515,2151,274,53,51),
    (515,2325,307,56,47), (515,2440,319,56,45)
)
kst_skosy = ((-.63,-1),(.63,-1),(1,-.38),(1,.71),(.68,1),
             (-.68,1),(-1,.71),(-1,-.38))


def kst_profil(os, profil, m):
    """Pełna belka ze zmiennym przekrojem poprzecznym w płaszczyznach XZ."""
    n = len(profil)
    if sum(x*v-z*u for (x,z),(u,v) in zip(profil,profil[1:]+profil[:1])) > 0:
        profil = profil[::-1]
    v = [(x+u*w,y,z+t*h) for x,y,z,w,h in os for u,t in profil]
    f = [tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))]
    for j in range(0,len(v)-n,n):
        for i in range(n):
            a,b = j+i,j+(i+1)%n
            f.append((a,b,b+n,a+n))
    emit(v,f,m)


def kst_przekroj(s,y):
    for a,b in zip(kst_os,kst_os[1:]):
        if a[1] <= y <= b[1]:
            t = (y-a[1])/(b[1]-a[1])
            x,_,z,w,h = [u+(v-u)*t for u,v in zip(a,b)]
            return (s*x,y,z,w,h)
    raise ValueError('Przekrój poza zakresem konsoli')


def kst_hydraulika(a,b,r):
    """Osłona ciśnieniowa, gładź tłoczyska i pierścienie w różnych stopach."""
    a,b = Vector(a),Vector(b)
    def punkt(t):
        return a.lerp(b,t)
    beam(a,b,r*1.17,steel,n=6)
    for i,j,w,m in ((0,.074,2.4,graphite), (.07,.61,2,titan), (.09,.132,2.15,brass),
                     (.45,.465,2.16,champagne), (.56,.64,2.3,brass),
                     (.63,.666,1.72,graphite), (.84,.875,1.7,brass), (.87,1,1.9,steel)):
        beam(punkt(i),punkt(j),r*w,m,n=6)


def kst_kotwa(daleko):
    # Pionowa kotwa wpuszczona 25 metrów pod powierzchnię zabudowy.
    block(0,40,-650,186,130,778,graphite,0 if daleko else 18)
    obrys = ((-.72,-1),(.72,-1),(1,-.64),(1,.64),(.68,1),(-.68,1),(-1,.64),(-1,-.64))
    if daleko:
        obrys = ((-1,-1),(1,-1),(1,.64),(.68,1),(-.68,1),(-1,.64))
    hull(obrys,[(-633,58,65,0,85),(-551,84,86,0,96),
                 (-189,84,86,0,96),(-71,99,105,0,103),(101,111,106,0,103)],bone)
    if daleko:
        block(0,187,-469,31,37,335,strip)
        return
    block(0,99,-617,75,113,508,titan,13)
    # Kasety wychodzą spod bocznych osłon. Pomiędzy nimi prowadzone są
    # rurociągi, zasilanie wind i pion świetlny.
    for j,z in enumerate((-610,-508,-391,-274,-156)):
        block(0,112,z,104,144,74 if j==0 else 106,graphite,17)
        block(0,178,z+12,69,26,52 if j==0 else 81,brass,9)
        block(0,192,z+15,59,12,46 if j==0 else 75,vent)
        for i in range(3 if j==0 else 2):
            block(0,198,z+21+(14 if j==0 else 48)*i,95,11,4,steel)
    for s in (-1,1):
        block(s*90,41,-570,17,106,531,champagne,7)
        block(s*95,39,-533,9,68,419,titan)
        block(s*96,32,-512,6,9,388,soft)
        line([(s*58,111,-598),(s*58,185,-530),(s*58,194,-501),
              (s*58,194,-186),(s*58,172,-99),(s*58,170,21)],21,patina,n=6)
        line([(s*81,102,-582),(s*82,142,-516),(s*82,142,-177),
              (s*80,168,-74)],16,steel,n=6)
        for z in (-513,-423,-231):
            drum(s*58,194,z,15,12,brass,6)
            drum(s*82,142,z,11,12,graphite,6)
    pion(0,198,-308,64,18,363,champagne,22)
    pion(0,207,-308,48,13,351,graphite,20)
    pion(0,214,-308,23,6,327,strip,11)
    for z in (-542,-130):
        block(0,119,z,146,172,26,porcelain,18)
        block(0,146,z-7,124,111,8,brass,16)
    block(0,153,-612,64,35,16,soft,5)


def kst_trzon(daleko):
    # Górna półka nad rozwidleniem. Trzy przekroje biegną równolegle
    # do skośnego stropu. Za skosem oś dochodzi do poziomej podsufitki.
    os = [(0,28,107,131,84),(0,217,186,146,81),(0,475,290,126,78),
          (0,767,304,97,68),(0,1270,319,67,54),(0,1750,331,47,45)]
    if daleko:
        kst_profil(os[::2]+[os[-1]],((-1,-1),(1,-1),(1,1),(-1,1)),steel)
        return
    kst_profil(os,kst_skosy,graphite)
    for s in (-1,1):
        p = [(s*u,w) for u,w in ((.8,-.81),(1.05,-.38),(1.07,.62),(.7,.74),(.63,-.52))]
        kst_profil(os,p,champagne)
        kst_profil(os,[(s*u,w) for u,w in ((.46,-1.03),(.6,-1.03),(.6,-.87),(.46,-.87))],soft)
    for y in (614,856,1098,1340,1582):
        z = 238+(y-614)*.046
        block(0,y,z,84,197,47,titan,14)
        block(0,y,z-4,56,176,6,brass,12)
        block(0,y,z-5,41,151,3,vent)
        for i in (-1,1):
            block(0,y+i*49,z-7,29,25,4,soft)
    # Czoło jarzma oświetlające rozchodzące się cięgna.
    roundbox(0,164,-92,242,160,119,graphite,42,3)
    roundbox(0,164,-97,214,124,6,brass,34,2)
    roundbox(0,167,-99,144,84,3,strip,29,2)


def kst_ramie(s,daleko):
    if daleko:
        os = [kst_przekroj(s,y) for y in (114,331,605,982,1450,1947,2325,2440)]
        kst_profil(os,((-1.06,-.93),(1.06,-.93),(1.06,.77),(-1.06,.77)),bone)
        kst_profil(os,((-.19,-1.04),(.19,-1.04),(.19,-.89),(-.19,-.89)),strip)
        return
    os = [(x*s,y,z,w,h) for x,y,z,w,h in kst_os]
    profil = ((-.64,-.77),(.64,-.77),(.96,-.26),(.88,.7),(.56,.89),
              (-.56,.89),(-.88,.7),(-.96,-.26))
    kst_profil(os,profil,graphite)
    # Para ceramicznych policzków obejmuje kaseton światła od spodu.
    for b in (-1,1):
        p = [(.24,-.67),(.34,-.99),(.58,-1),(.95,-.75),
             (1.04,-.43),(.98,.54),(.67,.78),(.48,.43)]
        kst_profil(os,[(b*x,z) for x,z in p],porcelain)
        p = [(.26,-.77),(.32,-.98),(.37,-.98),(.39,-.75)]
        kst_profil(os,[(b*x,z) for x,z in p],brass)
        p = [(.91,-.43),(1.056,-.41),(1.033,-.25),(.93,-.21)]
        kst_profil(os,[(b*x,z) for x,z in p],champagne)
    kst_profil(os,((-.15,-.84),(.15,-.84),(.15,-.71),(-.15,-.71)),strip)
    # Podział poszycia wraz z blokadami dylatacji, węzły na zmianach łuku.
    for i,y in enumerate((346,621,1002,1436,1915,2250)):
        szer = 21 if i%2 else 13
        fragment = [kst_przekroj(s,y+d) for d in (-szer,szer)]
        kst_profil(fragment,[(x*1.09,z*1.05) for x,z in kst_skosy],titan)
        if i%2:
            fragment = [kst_przekroj(s,y+d) for d in (-6,6)]
            kst_profil(fragment,[(x*1.11,z*1.07) for x,z in kst_skosy],brass)
    # Przewody biegną w odkrytym rowku po zewnętrznej stronie widelca.
    for q in (0,.32):
        tor = [(x+s*w*1.037,y,z+q*h,7,7) for x,y,z,w,h in os[2:]]
        kst_profil(tor,[(cos(j*pi/3),sin(j*pi/3)) for j in range(6)],
                    patina if q else steel)
    kst_hydraulika((s*67,170,-66),(s*273,693,92),33)
    for t in (0,1):
        x,y,z,w,h = kst_przekroj(s,(258,693)[t])
        block(x,y,z-h-8,96,109,66,champagne,19)
        block(x,y,z-h-13,74,81,8,steel,15)
        block(x,y,z-h-15,44,58,5,soft,8)


def kst_lozyska(s,daleko):
    # Podkładki kotwiące mają 4 m zakładu w głąb stropu na wysokości 372 m.
    for i,y in enumerate((789,1450,2344)):
        x,_,z,w,h = kst_przekroj(s,y)
        d = 292 if i==2 else 167
        if daleko:
            if i==2:
                block(x,y,z+8,173,d-4,368-z,steel)
                block(x,y+127,303,95,38,19,aqua)
            else:
                block(x,y,z,173,d,376-z,steel)
            continue
        block(x,y,342,184,d,34,bone,28)
        block(x,y,330,162,d-19,13,brass,24)
        block(x,y,z+1,118,d-51,330-z,graphite)
        for t in (-1,1):
            block(x+t*69,y,z+21,27,d-61,322-z,champagne)
            block(x+t*77,y,318,13,d-83,22,steel)
            block(x+t*83,y,323,4,d-99,13,soft)
        if i==2:
            block(x,y+113,295,149,50,45,graphite,21)
            block(x,y+126,303,111,34,21,brass)
            block(x,y+127,307,91,36,13,aqua)


def kst_kratownica(daleko):
    # Dwustronne, otwarte wiązary pod płytą. Centralny świetlik pozostaje
    # odkryty od strony promenady.
    for s in (-1,1):
        for y0,y1 in ((653,1095),(1324,1057),(1300,1947)):
            x,y,z,w,h = kst_przekroj(s,y1)
            a,b = (s*42,y0,280 if y0<1000 else 313),(x,y,z+16)
            if daleko:
                beam(a,b,54,champagne)
                continue
            beam(a,b,54,titan,49)
            beam((a[0],a[1],a[2]-22),(x,y,z-6),42,champagne,18)
            beam((a[0],a[1],a[2]-31),(x,y,z-15),12,soft,5)
            drum(x,y,z+10,47,74,brass,6,33)


def zestaw_konsoli_tn():
    for daleko in (False,True):
        station('Konsola-LOD' if daleko else 'Konsola','Arkadia / Widły tarasu')
        kst_kotwa(daleko)
        section('Konsola / Kotwa i pion instalacji','kotwa','nosne')
        kst_trzon(daleko)
        section('Konsola / Trzon podsufitki','trzon','nosne')
        for s,bok in ((-1,'a'),(1,'b')):
            kst_ramie(s,daleko)
            section('Konsola / Dźwigar '+bok,'ramie-'+bok,'nosne')
            kst_lozyska(s,daleko)
            section('Konsola / Łożyska '+bok,'lozyska-'+bok,'nosne')
        kst_kratownica(daleko)
        section('Konsola / Wiązary','wiazary','nosne')
