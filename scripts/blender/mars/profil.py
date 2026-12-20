"""Mars. Wypukły pokład z wąskim grzbietem i dwiema połaciami na każdej burcie."""
import bmesh

from stocznia import sekcje, grupa, plyta, prostokat, box, cyl
from kadlub import SRODEK, PRZOD, LINIA, KIL

# Przekroje w jednostkach konstrukcyjnych przed skalowaniem. Pod mostkiem
# jest najwyższa część grzbietu. Na grodzi i pod działem osiowym są poziome
# fragmenty pod obrotnice. Skrajne sekcje napędu mają własne przekroje.
SPAD_BURTY = .56
SPAD_GRZBIETU = .18
MOSTEK = 96
WZNIESIENIE = [(560,86), (665,MOSTEK), (1000,MOSTEK), (1140,86),
               (1640,76), (1930,76), (2080,63), (2220,63), (2390,55)]
POLOWA_GRZBIETU = [(560,65), (665,86), (1000,86), (1140,114),
                    (1640,100), (1780,82), (1930,82), (2080,104),
                    (2220,104), (2390,65)]


def wartosc(x, punkty):
    for (a,v),(b,w) in zip(punkty,punkty[1:]):
        if a <= x <= b:
            return v+(w-v)*(x-a)/(b-a)
    raise ValueError(f'Poza obrysem pokładu przy X={x}')


def linie(x):
    szer = wartosc(x, LINIA)
    h = wartosc(x, WZNIESIENIE)
    grzbiet = wartosc(x, POLOWA_GRZBIETU)
    # Przecięcie połaci o ustalonych kątach. Załamanie biegnie po odcinku
    # prostym także w miejscu, gdzie zmienia się szerokość i wysokość.
    ramie = (szer*SPAD_BURTY-h-grzbiet*SPAD_GRZBIETU)/(SPAD_BURTY-SPAD_GRZBIETU)
    assert grzbiet <= ramie <= szer
    return grzbiet, ramie, szer


def wysokosc(x,y):
    x = max(LINIA[0][0],min(LINIA[-1][0],x))
    h = wartosc(x, WZNIESIENIE)
    a,b,w = linie(x)
    u = abs(y)
    if u <= a:
        return h
    if u <= b:
        return h-(u-a)*SPAD_GRZBIETU
    return max(0,(w-u)*SPAD_BURTY)


# Jedna wysokość pod całą maszynownią. Do kołnierza śluzy poszycie
# schodzi dopiero pod poprzecznym ryglem za końcem galerii.
GLEBOKOSC = [(560,0), (730,54), (1386,54), (1396,80), (1640,80),
             (1780,54), (1930,54), (2120,42), (2208,42), (2390,20)]


def linie_dna(x):
    szer = wartosc(x, LINIA)-39
    h = wartosc(x, GLEBOKOSC)
    return szer-2.4*h, szer-1.4*h, szer


def dno(x,y):
    x = max(LINIA[0][0],min(LINIA[-1][0],x))
    a,b,w = linie_dna(x)
    u = abs(y)
    if u <= a:
        return -wartosc(x,GLEBOKOSC)
    if u <= b:
        return -wartosc(x,GLEBOKOSC)+.30*(u-a)
    return min(0,(u-w)*.5)


def przelamania(stacje, przekroj):
    xs = sorted({x for x,_ in stacje+LINIA})
    for x in xs:
        yield (x,0,0),(1,0,0),x,x
    for a,b in zip(xs,xs[1:]):
        for ya,yb in set(zip(przekroj(a),przekroj(b))):
            for s in (-1,1):
                yield (a,s*ya,0),((ya-yb)/(b-a),s,0),a,b


CIECIA = list(przelamania(WZNIESIENIE+POLOWA_GRZBIETU,linie))
CIECIA_DNA = list(przelamania(GLEBOKOSC,linie_dna))


def profiluj(czesc, rdzen=False, profil=wysokosc, ciecia=CIECIA):
    vs,fs,mat,faza = czesc
    x0 = min(p[0] for p in vs)
    x1 = max(p[0] for p in vs)
    # Podział ścian wzdłuż rzeczywistych załamań. Bez niego szeroka blacha
    # przechodząca z burty na burtę miałaby oba końce na starej wysokości.
    bm = None
    for p,n,a,b in ciecia:
        if b<=x0 or a>=x1:
            continue
        d = [(x-p[0])*n[0]+(y-p[1])*n[1] for x,y,z in vs]
        if min(d)>=-.001 or max(d)<=.001:
            continue
        if bm is None:
            bm = bmesh.new()
            w = [bm.verts.new(v) for v in vs]
            for f in fs:
                bm.faces.new([w[i] for i in f])
        if a==b:
            geom = [*bm.verts,*bm.edges,*bm.faces]
        else:
            # Przekroje X już przecięte. Ogranicz szew do odcinka między nimi.
            geom = [v for v in bm.verts if a-.001<=v.co.x<=b+.001]
            geom.extend(e for e in bm.edges if 2*a-.002<=e.verts[0].co.x+e.verts[1].co.x<=2*b+.002)
            geom.extend(f for f in bm.faces if a<f.calc_center_median().x<b)
        if geom:
            bmesh.ops.bisect_plane(bm,geom=geom,plane_co=p,plane_no=n,dist=.001)
    if bm:
        bm.verts.index_update()
        vs = [tuple(v.co) for v in bm.verts]
        fs = [tuple(v.index for v in f.verts) for f in bm.faces]
        bm.free()
    # Każda z płyt nośnych cytadeli zachowuje jedną powierzchnię styku
    # wewnątrz kadłuba. Druga podpiera odpowiednio pokład lub dno.
    def zmiana(x,y,z):
        if rdzen and (z > -100 if profil is dno else z < -8):
            return 0
        return profil(x,y)
    return ([(x,y,z+zmiana(x,y,z)) for x,y,z in vs],
            fs,mat,faza)


def przenies(nr,h):
    dzial,nazwa,(x,y,z),czesci = sekcje[nr]
    for i,(vs,fs,m,b) in enumerate(czesci):
        czesci[i] = [(u,v,w+h) for u,v,w in vs],fs,m,b
    sekcje[nr] = dzial,nazwa,(x,y,z+h),czesci


def fundamenty():
    # Kliny pod barbetami. Górna powierzchnia pozioma, szeroka stopa wchodzi
    # pod pokład, a odkryta część od strony burty jest osłonięta pancerzem.
    for s,k in ((-1,'P'),(1,'L')):
        for x,y,d,c,z,typ in [(1725,149,101,28,88,'główna'),(2320,151,43,11,45,'obrony')]:
            grupa('Artyleria','Stopa '+typ+' '+k,(x,s*y,z))
            dol = prostokat(x,s*y,d+12,d+12,c+4)
            gora = prostokat(x,s*y,d,d,c)
            plyta(dol,8,z-3,'grafit',1.1,gora)
            plyta(gora,z-4,z-1,'pancerz',.6)
            plyta(prostokat(x,s*y,d-3,d-3,c-1),z-1.6,z,'tytan',.35)
            if x == 1725:
                box(x,s*201,z-15,44,4,21,'ciemny',.6,2)
                for u in (-17,17):
                    box(x+u,s*203,z-15,5,4,19,'tytan',.45)
                for h in (9,14,19):
                    box(x,s*203,z-h,27,3,2.4,'stal',.24)
            else:
                cyl(x,s*y,z-.2,19,1,'stal',32)


def podnies_poklad():
    for nr,(dzial,nazwa,pivot,czesci) in enumerate(sekcje):
        if dzial=='Mostek':
            przenies(nr,MOSTEK)
            continue
        if dzial=='Artyleria':
            x,y,z = pivot
            # Lufy czołowe i wieże mocowane do pionowych ścian pozostają
            # na swych gniazdach. Całe górne stanowisko ma jeden przyrost Z.
            if z>=0:
                przenies(nr,44 if x==2320 else wysokosc(x,0))
            continue
        rdzen = nazwa=='Cytadela ciśnieniowa'
        if nazwa in ('Stępka • dolna śluza', 'Stępka • maszynownia i galerie'):
            przenies(nr,dno(*pivot[:2]))
            continue
        if dzial==KIL or (dzial==PRZOD and nazwa.startswith(('Pas dolny','Pokrywa przewodów','Stępka'))):
            for i,czesc in enumerate(czesci):
                czesci[i] = profiluj(czesc,False,dno,CIECIA_DNA)
            continue
        poklad = ('Pokład baterii','Magistrala ogniowa','Grodź poprzeczna','Falochron dziobowy')
        if rdzen or dzial==SRODEK or (dzial==PRZOD and nazwa.startswith(poklad)):
            for i,czesc in enumerate(czesci):
                if rdzen and min(p[2] for p in czesc[0]) < -110:
                    czesci[i] = profiluj(czesc,True,dno,CIECIA_DNA)
                    continue
                # Między innymi dolne rygle, czoło kasemat i pancerz denny.
                if max(p[2] for p in czesc[0]) < -4:
                    continue
                czesci[i] = profiluj(czesc,rdzen)
    fundamenty()
