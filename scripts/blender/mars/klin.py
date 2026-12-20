"""Klin na wzór frachtowca TN. Światła w pasie burtowym, lufy we wnęce."""
from stocznia import NOS, grupa, wyciagnij, box, panel, luk, kratka, sekcje
from kadlub import PRZOD, boki

# Punkty na połowie przekroju (|Y|, Z), od grzbietu do kilu. Środkowa
# szczelina ma stałą wysokość. Cała reszta obudowy zbiega się ku wylotowi.
START = 2386
TYL = [(0,55),(65,55),(103,48),(167,12),(188,-5),(188,-43),
       (188,-68),(188,-99),(147,-124),(94,-143),(44,-155),(0,-155)]
CZUBEK = [(0,-24),(49,-24),(69,-25),(82,-32),(89,-39),(89,-46),
          (89,-67),(89,-73),(76,-85),(69,-89),(34,-91),(0,-91)]


def yz(x,i):
    a = (x-START)/(NOS-START)
    return tuple(p+(q-p)*a for p,q in zip(TYL[i],CZUBEK[i]))


def przekroj(x):
    pol = [yz(x,i) for i in range(len(TYL))]
    return [(x,y,z) for y,z in pol]+[(x,-y,z) for y,z in pol[-2:0:-1]]


def punkt(x,s,i,u,h):
    y,z = yz(x,i)
    yy,zz = yz(x,i+1)
    dy,dz = yy-y,zz-z
    r = (dy*dy+dz*dz)**.5
    return x,s*(y+dy*u-dz*h/r),z+dz*u+dy*h/r


def pas(s,i,a,b,u,v,d,h,m,f=.42):
    # Płaty w układzie rzeczywistej powierzchni. Na ściętych narożach ich
    # zewnętrzna krawędź skraca się w kierunku niskiego wylotu.
    def obrys(t):
        return [punkt(x,s,i,k,t) for x,k in ((a,u),(b,u),(b,v),(a,v))]
    wyciagnij(obrys(d),obrys(h),m,f)


def _polowa(s,k):
    grupa(PRZOD,'Klin • pancerz '+k)
    # Przedłużenie skorupy nad wnęką. Gruba krawędź wchodzi w kołnierz.
    for i in range(len(TYL)-1):
        pas(s,i,2595,NOS,0,1,-7,.45,'grafit',.54)
    podzial = [(2390,2441,2504,2542,2604,2658),(2390,2450,2542,2604,2658),
               (2390,2431,2512,2561,2658),(2390,2454,2525,2588,2657),
               (2390,2411,2478,2587,2655),(),(2390,2411,2502,2655),
               (2390,2478,2563,2658),(2390,2484,2610,2656),
               (2390,2417,2546,2657),(2390,2489,2557,2658)]
    for i,xs in enumerate(podzial):
        for j,(a,b) in enumerate(zip(xs,xs[1:])):
            kolor = ('szary','pancerz','szary','szary','jasny')[(i+2*j)%5]
            pas(s,i,a+.25,b-.25,.005,.995,-.9,1.3,'stal',.24)
            pas(s,i,a+1,b-1,.018,.98,.89,3.8 if i!=3 else 4.85,kolor,.64)
            if b-a>61 and i in (0,2,4,8):
                for x in (a+6,b-6):
                    pas(s,i,x-1.6,x+1.6,.15,.25,3.35,4.27,'tytan',.15)
    # Listwy na kantach i wąskie czerwone oznaczenia na obu policzkach.
    for i in (2,7):
        pas(s,i,2394,2650,.9,.985,3.25,5.25,'tytan',.31)
    for x,w in ((2423,24),(2452,5)):
        pas(s,2,x,x+w,.025,.885,3.62,4.18,'czerwien',.08)
        pas(s,3,x,x+w,.01,.95,4.65,5.21,'czerwien',.08)
    for u in (.31,.71):
        pas(s,1,2462,2487,u,u+.055,3.45,4.39,'tytan',.12)
    pas(s,2,2594,2624,.25,.68,3.35,5.73,'grafit',.38)
    pas(s,2,2597,2622,.28,.65,5.18,6.42,'pancerz',.28)
    pas(s,2,2605,2614,.39,.54,6.01,7.3,'led',.1)
    pas(s,4,2400,2656,.87,.98,2.1,4.9,'tytan',.27)
    # Lampy leżą w cofniętym, ciągłym pasie bocznym, jak we frachtowcu.
    pas(s,5,2389,2657,.00,1,-2,1.65,'szew')
    pas(s,5,2395,2654,.05,.95,1.1,1.91,'szklo',.2)
    for x in (2403,2452,2512,2572,2632,2651):
        pas(s,5,x-1.3,x+1.3,.01,.99,1.38,2.6,'grafit',.16)
    for x,m in ((2482,'bialy'),(2542,'led'),(2602,'bialy')):
        pas(s,5,x-13,x+13,.268,.732,1.4,2.98,'stal',.39)
        pas(s,5,x-10,x+10,.34,.66,2.6,3.91,'tytan',.21)
        pas(s,5,x-8,x+8,.414,.586,3.4,4.42,m,.16)
    pas(s,8,2488,2588,.11,.82,3.3,5,'grafit',.3)
    for x in range(2494,2584,9):
        pas(s,8,x,x+5,.17,.77,4.25,7,'tytan',.4)


def _maska():
    grupa(PRZOD,'Klin • opadająca maska')
    # Złożenie pokryw i krat na płaszczyźnie przed obrotem razem z maską.
    p = sekcje[-1][-1]
    panel(2460,0,3.8,142,87,'tytan',3.3,7)
    panel(2424,0,7,67,81,'pancerz',2.1,5)
    kratka(2414,0,9,29,60,6)
    for s,k in boki:
        luk(2493,s*20,7.1,59,38,'szary')
        panel(2567,s*22,3.72,53,36,'pancerz',1.8,3)
        kratka(2566,s*22,5.5,33,23,5)
        box(2620,s*2.7,4.02,62,3.2,2.6,'tytan',.27,1.25)
        for y in (18,29,40):
            box(2641,s*y,3.94,9,2,1.2,'jasny',.2)
    for j,(vs,fs,m,f) in enumerate(p):
        p[j] = [(x,y,z+yz(x,0)[1]) for x,y,z in vs],fs,m,f


def _wlot():
    grupa(PRZOD,'Klin • kołnierz i przesłona')
    # Ośmioboczny kanał z cofniętą grodzią i otwartą przestrzenią na lufy.
    def obwod(x,w,h,c):
        return [(x,y,z-57) for y,z in [(-w+c,h),(w-c,h),(w,h-c),(w,c-h),
                                        (w-c,-h),(c-w,-h),(-w,c-h),(-w,h-c)]]
    def rant(a,b,w,h,c,g,m):
        def obrys(x):
            return obwod(x,w,h,c),obwod(x,w-g,h-g,c-.5*g)
        p,q=obrys(a)
        r,t=obrys(b)
        for i in range(8):
            j = (i+1)%8
            wyciagnij([p[i],p[j],q[j],q[i]],[r[i],r[j],t[j],t[i]],m,.52)
    wyciagnij(obwod(2597,98,35,12),obwod(2604,94,34,11),'szew',.9)
    rant(2602,2657,86,32,14,9,'grafit')
    rant(2642,2659,86,32,15,4,'tytan')
    rant(2636,2654,78,25,11,3,'stal')
    for s,k in boki:
        for u in (11,30,48,68):
            box(2610,s*u,-57,16,2.7,46,'tytan',.46)
            box(2618,s*u,-57,3,2.4,39,'stal',.24)
        for z in (-36,-78):
            box(2625,41*s,z,41,49,4,'stal',.38,1.4)
        box(2657,s*81,-57,6,9,16,'pancerz',.77,1.4)
    box(2621,0,-57,46,22,47,'grafit',1.25,4)
    box(2644,0,-57,4,19,32,'stal',.64)
    for d in (-8,0,8):
        box(2646,0,-57+d,3.8,14,2.25,'led' if not d else 'bialy',.22)


def zbuduj():
    grupa(PRZOD,'Klin • gródź')
    wyciagnij(przekroj(START),przekroj(2602),'grafit',1.05)
    for s,k in boki:
        _polowa(s,k)
    _maska()
    _wlot()
