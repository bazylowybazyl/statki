# H02 — nabrzeże rudy Terra Novy: stanowisko przy frachtowcu M03, wywrotnica, kontener rudowy K03-R.
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/h02-ruda.py -- assets/terra-nova/h02-ruda/h02-ruda.glb
#
# Ramka jak w dema/huta-tn/uklad.js: metry, x wzdłuż statku (dziób +x) od środka ładowni, y w poprzek (stanowisko prawej
# burty leży po stronie −y; v = −y), z w górę, 0 na osi statku. Lewa burta to ta sama siatka obrócona o 180° wokół z.
# Paleta i narzędzia siatki wspólne z R01 (r01-warsztat.py, r01-terra-nova.py).
#
# COLOR_0.rgb — barwa liniowa × okluzja (promień ZASIEG_AO), alfa — kod powierzchni (KODY; czyta dema/huta-tn/materialH02.js).
from pathlib import Path
import sys, math

def r01_script(name):
    script = Path(__file__).with_name('r01-' + name + '.py')
    exec(compile(script.read_text(encoding='utf-8'), str(script), 'exec'), globals())

r01_script('warsztat')
r01_script('terra-nova')
import bmesh
from mathutils.bvhtree import BVHTree

# --- wymiary z uklad.js (test tests/hutaTnRuda.test.mjs porównuje pudła części)
M03 = .556632
BAY = [210*M03, 70*M03, -70*M03, -210*M03]
PARA = 28.333333*M03
K = (54*M03, 33*M03, 28*M03)          # kontener
DECK, KEEL = -24., -66.
EDGE = 33.4                           # lico nabrzeża
OS_V, OS_POD, TACA_V = 56., 1., 45.
PIT = dict(x=156.6, v0=58.2, v1=112.2, rim=-22.8, brzeg=-42., dol=-54.6, os=85.2, half=5.4)
GATES = [round((b+s*PARA)/1.8)*1.8 for b in BAY for s in (1,-1)]
BELT = [(-143.4,-59.4),(169.8,-59.4),(346.0,-13.5)]   # x, z powierzchni taśmy (ostatni punkt z argumentu --tasma)
if '--tasma' in sys.argv: BELT[2] = (float(sys.argv[sys.argv.index('--tasma')+1]), BELT[2][1])
XK = BELT[2][0]
PYL = [2*BAY[0]-BAY[1]*0-BAY[0]+BAY[1], BAY[0]-BAY[1], 0, -(BAY[0]-BAY[1]), -(BAY[0]+BAY[1])]   # 155,9 · 77,9 · 0 · −77,9 · −155,9

lakier = mat('H02 • lakier kontenera', (.55,.55,.55), .2, .45)
ruda_pas = mat('H02 • pas rudy', (.6,.6,.6), .1, .5)
zar = mat('H02 • żar wlotu', (1,.23,.035), 0, .3, 6)
okladzina = mat('H02 • okładzina zasieku', (.105,.098,.092), .7, .5)
podklad = mat('H02 • podkład', (.03,.036,.045), .5, .6)

KODY = {slab:.06, signal:.11, brass:.17, vent:.23, lakier:.27, ruda_pas:.31, glazing:.35, okladzina:.42, soft:.61, alert:.70, strip:.81, polar:.85, enamel:.89, zar:.93, aqua:1.}

glyph.update({
 'H':[[[0,0],[0,10]],[[6,0],[6,10]],[[0,5],[6,5]]],
 'U':[[[0,10],[0,1],[1,0],[5,0],[6,1],[6,10]]],
 'P':[[[0,0],[0,10],[5,10],[6,9],[6,6],[5,5],[0,5]]],
 'I':[[[3,0],[3,10]]],
 'C':[[[6,9],[5,10],[1,10],[0,9],[0,1],[1,0],[5,0],[6,1]]],
 '3':[[[0,10],[5,10],[6,9],[6,6],[5,5],[2,5]],[[5,5],[6,4],[6,1],[5,0],[0,0]]],
 '4':[[[5,0],[5,10],[0,3],[6.4,3]]],
 '5':[[[6,10],[0,10],[0,6],[5,6],[6,5],[6,1],[5,0],[0,0]]]})

def Y(v): return -v
def b3(x, v, z, w, d, h, m, cut=0, bevel=0): block(x, Y(v), z, w, d, h, m, cut, bevel)
def bm(a, b, w, m, d=None, n=4): beam((a[0],Y(a[1]),a[2]), (b[0],Y(b[1]),b[2]), w, m, d, n)
def ln(pts, w, m, d=None, n=4):
    for a, b in zip(pts, pts[1:]): bm(a, b, w, m, d, n)

def plat(pts, z0, z1, m):
    """Graniastosłup o obrysie (x, v)."""
    p = [(x, Y(v)) for x, v in pts]
    area = sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(p, p[1:]+p[:1]))
    if area < 0: p = p[::-1]
    hull(p, [(z0,1,1,0,0),(z1,1,1,0,0)], m)

def lico(v, f, m, ku):
    """Arkusz bez grubości: ściany zwrócone ku wektorowi `ku`."""
    out = []
    for q in f:
        a, b, c = (Vector(v[i]) for i in q[:3])
        out.append(q if (b-a).cross(c-a).dot(Vector(ku)) > 0 else tuple(reversed(q)))
    emit(v, out, m)
def quad(a, b, c, d, m, ku=(0,0,1)):
    lico([(p[0],Y(p[1]),p[2]) for p in (a,b,c,d)], [(0,1,2,3)], m, ku)

def profil_x(pts, x0, x1, m, ku=(0,0,1)):
    """Pas ścian wzdłuż x o przekroju łamanej (v, z)."""
    v = [(x0,Y(q[0]),q[1]) for q in pts]+[(x1,Y(q[0]),q[1]) for q in pts]
    n = len(pts)
    lico(v, [(i,i+1,n+i+1,n+i) for i in range(n-1)], m, ku)

def tekst(text, x, v, z, h, m, ku=-1, gr=.18):
    """Napis szablonowy na ścianie: ku = −1 czytany od strony zasieku, +1 od strony statku. Wystaje `gr` m."""
    st = len(V); napis(text, 0, 0, 0, h, m)
    d = max(q[1] for q in V[st:])-min(q[1] for q in V[st:])
    for i in range(st, len(V)):
        a, b, c = V[i]; b = b/d*gr+gr*.5
        V[i] = (x+ku*a, Y(v)+ku*b, z+c)

def porecz(a, b, z, krok=6.):
    """Balustrada TN: pochwyt z ciepłą listwą pod spodem i mosiężne słupki."""
    L = math.hypot(b[0]-a[0], b[1]-a[1]); n = max(1, round(L/krok))
    bm((a[0],a[1],z+1.2), (b[0],b[1],z+1.2), .16, champagne, .2)
    bm((a[0],a[1],z+.62), (b[0],b[1],z+.62), .07, steel)
    for i in range(n+1):
        t = i/n; x = a[0]+(b[0]-a[0])*t; v = a[1]+(b[1]-a[1])*t
        b3(x, v, z, .16, .16, 1.2, brass)

def latarnia(x, v, z, h=9., ku=(0,1)):
    drum(x, Y(v), z, .55, .7, graphite, 10)
    drum(x, Y(v), z+.7, .22, h-1.2, champagne, 8, .16)
    k = (x+ku[0]*2.6, v+ku[1]*2.6)
    ln([(x,v,z+h-.6),(x+ku[0]*.7,v+ku[1]*.7,z+h),(k[0],k[1],z+h)], .2, champagne, n=6)
    b3((x+k[0])/2+ku[0]*.6, (v+k[1])/2+ku[1]*.6, z+h-.24, .5+abs(ku[0])*2.2, .5+abs(ku[1])*2.2, .16, graphite)
    b3((x+k[0])/2+ku[0]*.6, (v+k[1])/2+ku[1]*.6, z+h-.3, .3+abs(ku[0])*2., .3+abs(ku[1])*2., .07, strip)

# ===================================================================================================== NABRZEŻE
station('Nabrzeze', 'stanowisko rudy')
X0, X1 = -186., XK+58
# pokład przy statku: płyty z dylatacją, krawędź w porcelanie, pas ostrzegawczy
plat([(X0,EDGE),(X1-6,EDGE),(X1-6,57),(X0,57)], DECK-2.4, DECK, slab)
b3((X0+X1-6)/2, EDGE+.7, DECK-.6, X1-6-X0, 1.5, .95, porcelain, 0, .2)
b3((X0+X1-6)/2, EDGE+1.75, DECK, X1-6-X0, .34, .06, strip)
for i in range(int((X1-X0-12)/7.8)):
    b3(X0+6+i*7.8, EDGE+3.6, DECK, 5.6, .8, .04, signal)
section('pokład przy statku')

# lico nabrzeża od strony statku: wręgi Y z turkusową głowicą (język kanału R01), między nimi odbojnice i okna techniczne
b3((X0+X1-6)/2, EDGE+4.5, KEEL, X1-6-X0, 7, DECK-2.4-KEEL, graphite)
n = int((X1-6-X0)//19.48)
for i in range(n+1):
    x = -9*19.48+i*19.48
    if x > X1-10: break
    hull([(-1.5,-1.3),(1.5,-1.3),(1.5,1.3),(-1.5,1.3)], [(KEEL,1.5,1.9,x,Y(EDGE-.2)),(-46,1,1,x,Y(EDGE)),(-37,1,1.15,x,Y(EDGE))], porcelain)
    for s in (-1,1):
        bm((x,EDGE,-38.5), (x+s*5.6,EDGE-.3,DECK-1.4), 2.3, porcelain, 2.2)
        b3(x+s*5.8, EDGE-.3, DECK-2.6, 3.3, 2.9, 2.6, champagne, .5, .3)
        b3(x+s*5.8, EDGE-1.85, DECK-2.1, 1.7, .18, 1.5, aqua)
    b3(x, EDGE-1.5, -45, .5, .2, 5.6, strip)
    b3(x+9.74, EDGE+.35, -40, 9.5, 1.5, 3.1, void, .6, .4)
    for j in range(3): b3(x+9.74, EDGE+.8, -61+j*5.4, 11.5, .5, 2.6, vent if j%2 else titan)
    b3(x+9.74, EDGE+.9, -49.4, 12.4, .4, .34, polar)
section('lico od statku')

# dno zatoki pod statkiem z osią świetlną (wspólne z drugą burtą po obrocie: każde stanowisko daje swoją połowę)
plat([(-(X1-6),0),(X1-6,0),(X1-6,EDGE+2),(-(X1-6),EDGE+2)], KEEL-2, KEEL, slab)
for i in range(int(2*(X1-6)/15.6)):
    x = -(X1-6)+8+i*15.6
    b3(x, 26, KEEL, 8.4, .7, .08, aqua if i%4 == 0 else strip)
    b3(x+7.8, 13, KEEL, .35, 22, .05, steel)
for x in (-210, 0, 210):
    st = len(V); napis('H02', 0, 0, KEEL+.12, 13, enamel, True)
    for i in range(st, len(V)): a, b, c = V[i]; V[i] = (x-a, Y(16.5)-b, max(c, KEEL-.5))
section('dno zatoki')

# zasiek: ściany z żebrami, spadki dna, ruszty zasuw w osi
P = PIT
xw = P['x']; zr = P['rim']
for v, s in ((P['v0'],-1),(P['v1'],1)):
    t = 2.6 if s < 0 else 4.2
    b3(0, v+s*t/2, P['brzeg']-3, 2*xw+8, t, zr-P['brzeg']+3, okladzina)
    b3(0, v+s*t/2, zr-.05, 2*xw+9, t+.3, .75, porcelain, 0, .22)
    b3(0, v-s*.18, zr-1.1, 2*xw, .2, .3, strip)
for s in (-1,1):
    b3(s*(xw+2), (P['v0']+P['v1'])/2, P['dol']-.6, 4, P['v1']-P['v0']+3, zr-P['dol']+.6, okladzina)
    b3(s*(xw+2), (P['v0']+P['v1'])/2, zr-.05, 4.3, P['v1']-P['v0']+6.8, .75, porcelain, 0, .22)
nz = 40
for i in range(nz+1):
    x = -xw+3.9+i*(2*xw-7.8)/nz
    for v, s in ((P['v0'],1),(P['v1'],-1)):
        b3(x, v+s*.3, P['brzeg']-1, .7, .7, zr-P['brzeg']-.6, steel)
o, h = P['os'], P['half']
profil_x([(P['v1'],P['brzeg']),(o+h,P['dol']),(o+h,P['dol']-2)], -xw, xw, okladzina, (0,.6,1))
profil_x([(o-h,P['dol']-2),(o-h,P['dol']),(P['v0'],P['brzeg'])], -xw, xw, okladzina, (0,-.6,1))
gx = sorted(GATES)
kr = [-xw]+[g+q for g in gx for q in (-h,h)]+[xw]
for a, b in zip(kr[::2], kr[1::2]): b3((a+b)/2, o, P['dol']-1.2, b-a, 2*h, 1.2, okladzina)
for g in gx:
    for q in (-1,1):
        b3(g+q*(h+.35), o, P['dol']-1.2, .7, 2*h+1.6, 1.25, signal)
        b3(g, o+q*(h+.35), P['dol']-1.2, 2*h, .7, 1.25, signal)
section('zasiek')

# taras za zasiekiem: chodnik, latarnie, maszynownie z radiatorami, skos burty
V2, V3 = P['v1']+4.2, 141.
plat([(X0,57),(-xw-4,57),(-xw-4,V2),(X0,V2)], DECK-2.4, DECK, slab)
plat([(X0,V2),(X1-6,V2),(X1-6,V3-6),(X1-18,V3),(X0+14,V3),(X0,V3-14)], DECK-2.4, DECK, slab)
plat([(xw+4,57),(X1-6,57),(X1-6,o-12),(xw+4,o-12)], DECK-2.4, DECK, slab)
plat([(xw+4,o+12),(X1-6,o+12),(X1-6,V2),(xw+4,V2)], DECK-2.4, DECK, slab)
obr = [(X0,EDGE+8),(X1-6,EDGE+8),(X1-6,V3-6),(X1-18,V3),(X0+14,V3),(X0,V3-14)]
hull([(x,Y(v)) for x,v in obr][::-1], [(KEEL-14,.94,.9,2,-6),(KEEL-1,1,1,0,0)], navy)
for x in (X0+3, X1-9): b3(x, 86, KEEL-1, 3, 92, DECK-2.4-KEEL+1, navy)
profil_x([(V3-3,-67),(V3+1.6,-46),(V3+1.6,-34),(V3-.6,DECK-2.2)], X0+14, X1-18, porcelain, (0,-1,.05))
b3((X0+X1)/2-2, V3+1.75, -31.2, X1-X0-34, .3, .5, strip)
for i in range(26):
    x = X0+22+i*19.6
    if x > X1-24: break
    b3(x, V3+1.2, -46, 1.5, 1.5, 21, champagne, .3, .3)
    b3(x+9.8, V3+1.75, -42.5, 12.8, .5, 6.4, glazing)
    b3(x+9.8, V3+1.95, -43.2, 13.6, .3, .4, brass); b3(x+9.8, V3+1.95, -36, 13.6, .3, .4, brass)
porecz((X0+16,V3-1.2), (X1-20,V3-1.2), DECK)
porecz((-xw,V2+.9), (xw,V2+.9), DECK)
for i in range(9): latarnia(-156+i*39, V2+2.4, DECK, 11, (0,-1))
for i in range(5):
    x = -136+i*68
    roundbox(x, Y(129.5), DECK, 34, 11.5, 6.4, porcelain, 3.2, 6)
    roundbox(x, Y(129.5), DECK+6.4, 32.6, 10.2, .8, champagne, 2.8, 6)
    for j in range(8): b3(x-13.3+j*3.8, 129.5, DECK+7.2, 2.3, 8.4, 1.5, vent, 0, .3)
    b3(x, 123.6, DECK+3.1, 22, .4, 1.9, glazing); b3(x, 123.55, DECK+5.3, 24, .4, .22, strip)
    b3(x, 123.5, DECK+2.6, 23, .5, .3, brass)
section('taras za zasiekiem')

# pylony: prowadnice tac po bokach, ciepła listwa ku zasiekowi, numer przęsła
for i, x in enumerate(PYL):
    kr = abs(x) > 150
    w = 10.4
    b3(x, 52.4, DECK, w+1.4, 21, 2.2, graphite, 2.4, .5)
    obrys = [(-w/2+2,-9.6),(w/2-2,-9.6),(w/2,-7.4),(w/2,7.4),(w/2-2,9.6),(-w/2+2,9.6),(-w/2,7.4),(-w/2,-7.4)]
    hull(obrys, [(DECK+2.2,1,1,x,Y(52.4)),(-9,1,.93,x,Y(52)),(6,1,.8,x,Y(52)),(11.5,.86,.62,x,Y(52)),(13.4,.6,.42,x,Y(52))], porcelain)
    b3(x, 52, 13.3, 4.6, 6.4, .8, brass, .8, .2)
    b3(x, 52, 14.1, 2.2, 3.4, 1.2, graphite, .5); drum(x, Y(52), 15.3, .5, 1.1, alert, 10)
    for s in (-1,1):
        if kr and s*x > 0: continue
        for q in (-2.3,2.3): b3(x+s*(w/2+.35), OS_V+q, DECK+1, .8, 1., 32, steel)
        b3(x+s*(w/2+.1), OS_V, DECK+1, .5, 3.4, 31, graphite)
        for j in range(15): b3(x+s*(w/2+.4), OS_V, DECK+3+j*2, .3, 2.6, .3, brass)
        b3(x+s*(w/2-.1), 46.6, -17, .5, .7, 22, strip)
        b3(x+s*(w/2+.02), 43.4, -14, .3, 1.8, 3, aqua)
    b3(x, 62.05, -20.5, 1.5, .5, 20, strip); b3(x, 61.9, -20.5, 3.4, .4, 20.6, brass, .3)
    b3(x, 60.2, 1.4, 6.6, 1.6, 5.6, graphite, .8, .3)
    tekst('0'+str(i+1), x, 61., 4.2, 3.6, enamel)
    # stopa pylonu schodzi żebrem po ścianie zasieku
    if not kr:
        bm((x,60.6,-21), (x,58.9,P['brzeg']+1), 3.4, porcelain, 2.6)
        b3(x, 60.4, -34, .5, .4, 10, strip)
section('pylony wywrotnic')

# wykop taśmy, mostek i wlot pieca
xz, zz = BELT[1]; xk, zk = BELT[2]
def zt(x): return zz if x <= xz else zz+(zk-zz)*(x-xz)/(xk-xz)
xd = xz+(DECK-2-zz)*(xk-xz)/(zk-zz)                      # tu taśma wychodzi na poziom pokładu
for s in (-1,1):
    b3((xw+4+xd+16)/2, o+s*12.6, KEEL+4, xd+16-xw-4, 1.4, DECK-KEEL-4, okladzina)
    b3((xw+4+xd+16)/2, o+s*12.6, DECK-.1, xd+16-xw-4, 1.8, .8, porcelain, 0, .22)
    b3((xw+4+xd+16)/2, o+s*11.8, DECK-1.2, xd+16-xw-4, .2, .3, strip)
    for i in range(int((xd-xw)/9.7)):
        x = xw+9+i*9.7
        b3(x, o+s*11.7, max(KEEL+4, zt(x)-3), 1.3, .9, DECK-max(KEEL+4, zt(x)-3)-.4, champagne)
    porecz((xw+5,o+s*13.2), (xd+15,o+s*13.2), DECK+.6)
plat([(xd+16,o-12),(X1-6,o-12),(X1-6,o+12),(xd+16,o+12)], DECK-2.4, DECK, slab)
quad((xw+4,o-12,KEEL+4),(xw+4,o+12,KEEL+4),(xd+16,o+12,KEEL+4),(xd+16,o-12,KEEL+4), podklad)
# koryto: wzdłużnice, krążniki, spód
def koryto(xa, xb, tunel=False):
    n = max(1, round((xb-xa)/5.4))
    for s in (-1,1):
        bm((xa,o+s*10.1,zt(xa)-.4), (xb,o+s*10.1,zt(xb)-.4), 1., graphite, 1.7)
        bm((xa,o+s*9.9,zt(xa)+.7), (xb,o+s*9.9,zt(xb)+.7), .3, signal, .4)
    for i in range(n+1):
        x = xa+(xb-xa)*i/n
        bm((x,o-10.,zt(x)-1.1), (x,o+10.,zt(x)-1.1), .9, steel, n=8)
    quad((xa,o-9.6,zt(xa)-.15),(xa,o+9.6,zt(xa)-.15),(xb,o+9.6,zt(xb)-.15),(xb,o-9.6,zt(xb)-.15), void)
koryto(BELT[0][0]-3, xz); koryto(xz, xk)
for x in [xd+22+i*19.5 for i in range(6)]:
    if x > xk-6: break
    for s in (-1,1):
        hull([(-1,-1.2),(1,-1.2),(1,1.2),(-1,1.2)], [(DECK,1.7,1.7,x,Y(o+s*11.4)),(zt(x)-3.2,1,1,x,Y(o+s*10.6))], porcelain)
    bm((x,o-12,zt(x)-2.8), (x,o+12,zt(x)-2.8), 1.6, champagne, 1.4)
section('taśma i wykop')

# PIEC: hala wlotowa — łuk portalu jak w R01, żar w środku, radiatory na grzbiecie
def luk(x, r, gr, z0, m, dl, n=22, odc=1.):
    """Półkolisty portal w płaszczyźnie y–z o promieniu wewnętrznym r, grubości gr, na nogach od pokładu."""
    pts = [(math.cos(math.pi*i/n), math.sin(math.pi*i/n)) for i in range(n+1)]
    wn = [(-r*c, z0+r*s) for c, s in pts]; ze = [(-(r+gr)*c, z0+(r+gr)*s) for c, s in pts]
    wn = [(-r,DECK)]+wn+[(r,DECK)]; ze = [(-(r+gr),DECK)]+ze+[(r+gr,DECK)]
    k = len(wn); v = []
    for xx in (x, x+dl):
        for a in (wn, ze): v += [(xx, Y(o)+q, z) for q, z in a]
    f = []
    for i in range(k-1):
        f += [(i,k+i,k+i+1,i+1), (2*k+i,2*k+i+1,3*k+i+1,3*k+i), (k+i,3*k+i,3*k+i+1,k+i+1), (i,i+1,2*k+i+1,2*k+i)]
    emit(v, [tuple(reversed(q)) for q in f], m)
xp = xk-7
luk(xp, 17, 5.4, -9, porcelain, 9)
luk(xp-.35, 17.7, .7, -9, strip, .4); luk(xp-.3, 21.2, .5, -9, brass, .4)
for j in range(3):
    luk(xp+9+j*13, 18.4, 3., -9, champagne if j%2 else porcelain, 12.4)
    luk(xp+20.6+j*13, 18., 4.4, -9, porcelain, 1.6)
b3(xp+44, o, DECK, 8, 46, 36, porcelain, 5, 1.5)
quad((xp+36,o+17.5,DECK),(xp+36,o-17.5,DECK),(xp+36,o-17.5,8),(xp+36,o+17.5,8), zar, (-1,0,0))
b3(xk+7, o, DECK, 17, 22, zk-DECK-4.5, graphite, 2, .5); b3(xk+7, o, zk-4.6, 13, 18, .5, zar, 1)
for j in range(9): b3(xp+13+j*3.9, o, 11.8, 2.2, 13, 3.2, vent, 0, .4)
for s in (-1,1):
    for j in range(3):
        drum(xp+16+j*12, Y(o+s*31), DECK, 5, 17, porcelain, 26); drum(xp+16+j*12, Y(o+s*31), DECK+17, 5, 2.6, champagne, 26, 3.4)
        drum(xp+16+j*12, Y(o+s*31), DECK+11, 5.12, .7, brass, 26); drum(xp+16+j*12, Y(o+s*31), DECK+4.5, 5.1, .35, strip, 26)
        ln([(xp+16+j*12,o+s*26.4,DECK+13.5),(xp+16+j*12,o+s*24.5,DECK+13.5),(xp+16+j*12,o+s*22,DECK+16)], 1.5, brass, n=10)
b3(xp+3.4, o, 13.6, 3.4, 25, 6.6, graphite, 1, .4)
st = len(V); tekst('PIEC', 0, 0, 16.9, 4.2, enamel)
for i in range(st, len(V)): a, b, c = V[i]; V[i] = (xp+1.68+b, Y(o)-a, c)
section('wlot pieca')

# sterówka nad końcem zasieku: szkło, daszek, taras
xs = -171.
hull([(-9,-13),(9,-13),(9,13),(-9,13)], [(DECK,.9,.9,xs,Y(78)),(-13,.8,.8,xs,Y(78)),(-9,1,1,xs,Y(78))], porcelain)
roundbox(xs, Y(78), -9, 19, 27, .8, champagne, 4, 6)
roundbox(xs, Y(78), -8.2, 17, 25, 4.2, glazing, 3.6, 6)
for i in range(9): b3(xs+8.6, 68+i*2.5, -8.2, .24, .24, 4.2, brass)
roundbox(xs+.6, Y(78), -4, 20, 28, 1.1, porcelain, 4.4, 6)
roundbox(xs+.6, Y(78), -4.12, 19.4, 27.4, .14, strip, 4.2, 6)
for i in range(4): b3(xs-3, 70+i*5.3, -2.9, 8, 3, 1.3, vent, 0, .3)
drum(xs-4, Y(89), -2.9, .3, 9, champagne, 8); drum(xs-4, Y(89), 6.1, .45, .8, alert, 10)
for x, v in ((-171,48),(-171,103),(200,48),(250,48),(300,48)): latarnia(x, v, DECK, 10, (0,-1))
section('sterówka')

# sworzeń cumowniczy M03 (tylko raz na nabrzeże — rysuje go jedna strona)
station('Sworzen', 'cuma dziobu')
sx, sz = (492-8)*M03, -13.75*M03
def wx(x, r, dl, m, n=24, rt=None):
    start = len(V); drum(0,0,0,r,dl,m,n,rt)
    for i in range(start,len(V)):
        a, b, c = V[i]; V[i] = (x+c, a, sz+b)
wx(sx-6*M03, 8.5*M03, 6*M03, brass); wx(sx, 4.4*M03, 9*M03, steel); wx(sx+9*M03, 5.4, 3, graphite); wx(sx+9*M03+3, 7.2, 5, porcelain, 28); wx(sx+9*M03+2.6, 7.4, .5, strip, 28)
hull([(-6,-7),(6,-7),(6,7),(-6,7)], [(KEEL,1.7,1.5,sx+17,0),(-30,1.1,1.05,sx+16,0),(-2,1,1,sx+16,0),(3,.7,.7,sx+16.6,0)], porcelain)
for s in (-1,1): block(sx+9.9, s*4.2, -40, .4, .9, 26, strip); block(sx+16, s*7.4, -26, 8, .5, 3, aqua)
drum(sx+16.6, 0, 3, 1.2, 2.2, graphite, 12); drum(sx+16.6, 0, 5.2, .6, 1, alert, 10)
section('sworzeń')

# ===================================================================================================== WYWROTNICA
# Części ruchome w ramce OSI OBROTU: x od środka przęsła, y ku statkowi (+), z nad osią. Spód kontenera na z = OS_POD.
CY = OS_V-TACA_V                                          # oś kontenera na tacy
station('Taca', 'rama przechylna z rolkami')
W = 66.6
cyl = []
start = len(V); drum(0,0,-W/2,1.5,W,steel,18)
for i in range(start,len(V)):
    a, b, c = V[i]; V[i] = (c, a, b)
for s in (-1,1):
    start = len(V); drum(0,0,-1.6,2.5,3.2,brass,24); drum(0,0,-1.9,1.7,3.8,graphite,18)
    for i in range(start,len(V)):
        a, b, c = V[i]; V[i] = (s*(W/2-2)+c, a, b)
for y in (4.2, 18.2): block(0, y, -1.9, W-3, 1.5, 2.1, signal, .2, .2)
block(0, 11.2, -1.9, W-4, 12.6, .5, graphite)
for i in range(12):
    x = -29.6+i*59.2/11
    block(x, 10.6, -2.1, 1.1, 18.6, 1.5, signal, .15)
for p in (-PARA, PARA):
    for q in (-10.5, 10.5):
        block(p+q, 11, -.3, 1.7, 18.2, .5, graphite)
        for j in range(12):
            start = len(V); drum(0,0,-.75,.42,1.5,steel,10)
            for i in range(start,len(V)):
                a, b, c = V[i]; V[i] = (p+q+c, 2.9+j*1.5+a, .55+b)
# oparcie: niski płat po stronie zasieku (ruda leci NAD nim), żebra i cztery kły trzymające parę w przechyle
block(0, .55, -.6, W-3.4, .7, 9.4, signal, 0, .2)
block(0, .1, 8.5, W-3.4, 1.2, .7, champagne, 0, .2); block(0, -.05, 1.6, W-8, .3, 4.6, graphite); block(0, -.24, 3.2, W-14, .12, .5, strip)
for i in range(9): block(-28+i*7, .05, -.4, .9, 1.3, 8.8, signal, .15)
for x in (-31.6, 0, 31.6):
    w = 1.1 if x == 0 else 1.6
    block(x, 11, -.4, w, 17.6, .9, graphite)
    for y in (3.6, 18.4):
        block(x, y, 0, w, 1.7, 16.9, signal, .2); block(x, y, 16.6, w+1.5, 2.2, .9, brass, .2, .2)
        block(x, y+(1 if y > 9 else -1)*.95, 5, .5, .2, 9, aqua)
for x in (-24,-8,8,24):
    block(x, 20.2, -1.2, 5, .5, 1.6, void); block(x, 20.5, -1, 1.2, .2, 1.1, strip)
section('taca')

station('Suwak', 'zamek tacy na pylonie')
for s in (-1,1):
    x = s*(W/2+.15)
    block(x, 0, -4.6, 2.3, 6.8, 9.2, graphite, .7, .4)
    block(x-s*.2, 0, -3.4, 2.4, 4.4, 6.8, signal, .5, .3)
    start = len(V); drum(0,0,-1.2,2.1,2.4,champagne,22); drum(0,0,-1.45,1.2,2.9,brass,18)
    for i in range(start,len(V)):
        a, b, c = V[i]; V[i] = (x-s*.6+c, a, b)
    for z in (-4.1,3.5): block(x, -3.5, z, 1.4, .3, .6, aqua)
    block(x, 3.6, -3.6, 1.2, .4, 7.2, strip)
section('suwak')

# ramiona: dwa stopnie pod kontenerem i głowica z magnesami na licu kontenera; ramka jak taca, wysuw w +y
station('Ramie1', 'pierwszy stopień')
for p in (-PARA, PARA):
    for q in (-6.4, 6.4): block(p+q, 10.6, -.05, 1.5, 18.4, .5, graphite, .1); block(p+q, 10.6, .4, .9, 18, .18, brass)
section('ramię 1')
station('Ramie2', 'drugi stopień z głowicą')
for p in (-PARA, PARA):
    for q in (-6.4, 6.4):
        block(p+q, 11, .42, 1.1, 18.8, .42, champagne, .1); block(p+q, 20.2, .3, 1.5, .8, .7, void)
    y = CY-K[1]/2-.42
    for z in (2.2, 14.2): block(p, y, OS_POD+z-1, 27.4, .62, 1.1, signal, .12, .12)
    for q in (-13.6, 13.6):
        block(p+q, y, OS_POD+.4, 1.5, .8, 14.6, signal, .2, .15)
        for z in (2.2, 14.2):
            pion(p+q, y+.2, OS_POD+z-1.1, 2.1, .5, 2.2, graphite, .5)
            block(p+q, y-.5, OS_POD+z-.4, .7, .14, .7, aqua)
section('ramię 2')

# ===================================================================================================== KONTENER K03-R
# Obrys i naroża kontenera K03, bez dachu; barwa lakieru i pas rudy z instancji. Początek: środek spodu.
station('Kontener', 'kontener rudowy K03-R')
L_, S_, H_ = K; t = .5
def scianka(cx, cy, w, d, h, m): block(cx, cy, .55, w, d, h, m)
block(0, 0, .35, L_-.5, S_-.5, .4, graphite)
for s in (-1,1):
    scianka(0, s*(S_/2-.3), L_-2, .36, H_-1.3, lakier); scianka(s*(L_/2-.3), 0, .36, S_-2, H_-1.3, lakier)
    for i in range(17):
        x = -12.0+i*1.5
        p = [(-.52,0),(.52,0),(.3,.3),(-.3,.3)] if s > 0 else [(-.3,-.3),(.3,-.3),(.52,0),(-.52,0)]
        hull(p, [(1.5,1,1,x,s*(S_/2-.3)),(H_-1.6,1,1,x,s*(S_/2-.3))], lakier)
    for i in range(9):
        y = -6.4+i*1.6
        block(s*(L_/2-.16), y, 1.5, .28, .82, H_-3.1, lakier)
    block(0, s*(S_/2-.42), 0, L_-1, .84, 1.1, lakier, 0, .1); block(s*(L_/2-.42), 0, 0, .84, S_-1, 1.1, lakier, 0, .1)
    block(0, s*(S_/2-.4), H_-1.15, L_-1, .8, 1.05, lakier, 0, .14); block(s*(L_/2-.4), 0, H_-1.15, .8, S_-1, 1.05, lakier, 0, .14)
    block(0, s*(S_/2-.06), 4.2, 13, .14, 5.2, ruda_pas)
    block(0, s*(S_/2+.0), H_-3.1, L_-4.4, .1, .8, ruda_pas)
    for q in (-1,1):
        block(s*(L_/2-.78), q*(S_/2-.78), 0, 1.5, 1.5, H_, lakier, .16)
        for z in (0, H_-1.25): block(s*(L_/2-1.08), q*(S_/2-1.08), z, 2.2, 2.2, 1.28, graphite, .2, .1)
        block(s*(L_/2-.9), q*(S_/2+.02), 3.4, .85, .1, .75, signal); block(s*(L_/2-.9), q*(S_/2+.02), 11.2, .85, .1, .75, signal)
        drum(s*(L_/2-1.08), q*(S_/2-1.08), H_, .34, .06, void, 10)
# napis RUDA na obu bokach
for s in (-1,1): tekst('RUDA', 0, -s*(S_/2+.0), 6.8, 3.1, porcelain, s, .1)
section('kontener')

# ===================================================================================================== EKSPORT
ZASIEG_AO, KROK_AO = .034, 7.                             # km promienia, m najdłuższej krawędzi przed wypiekiem
KIER = []
for i in range(40):
    z = (i+.5)*2/40-1; r = math.sqrt(1-z*z); a = i*2.39996323
    KIER.append(Vector((r*math.cos(a), r*math.sin(a), z)))

def eksport(path):
    bpy.ops.object.select_all(action='DESELECT')
    raport = {}
    for code, src in ports.items():
        drobne = code in ('Kontener','Taca','Suwak','Ramie1','Ramie2')
        bma = bmesh.new(); warstwa = None
        klucze = []
        for obj in src.objects:
            g = obj.data; baza = len(klucze); klucze += [m.name for m in g.materials]
            n0 = len(bma.faces); bma.from_mesh(g); bma.faces.ensure_lookup_table()
            nowe = bma.faces[n0:]
            for f in nowe: f.material_index += baza; f.tag = False
            # bryły zamknięte: normalne na zewnątrz (arkusze mają zwrot z budowy)
            for f in nowe:
                if f.tag: continue
                wyspa, stos, zamk = [], [f], True; f.tag = True
                while stos:
                    q = stos.pop(); wyspa.append(q)
                    for e in q.edges:
                        if len(e.link_faces) != 2: zamk = False
                        for w in e.link_faces:
                            if not w.tag: w.tag = True; stos.append(w)
                if zamk: bmesh.ops.recalc_face_normals(bma, faces=wyspa)
        bmesh.ops.triangulate(bma, faces=[f for f in bma.faces if len(f.verts) > 4])
        lim = (3. if drobne else KROK_AO)*S
        for _ in range(7):
            dl = [e for e in bma.edges if e.calc_length() > lim]
            if not dl: break
            bmesh.ops.subdivide_edges(bma, edges=dl, cuts=1, use_grid_fill=True)
            bmesh.ops.triangulate(bma, faces=[f for f in bma.faces if len(f.verts) > 4])
        bmesh.ops.triangulate(bma, faces=bma.faces[:])
        bma.normal_update()
        me = bpy.data.meshes.new(code)
        # każda ściana ma własne wierzchołki: płaskie normalne, barwa i kod bez przenikania przez krawędź
        vs, fs, kol, nor = [], [], [], []
        mapa = {}
        for f in bma.faces:
            k = klucze[f.material_index]; idx = []
            n = f.normal; nk = (round(n.x,2), round(n.y,2), round(n.z,2))
            for v in f.verts:
                kk = (v.index if v.index >= 0 else id(v), nk, k, round(v.co.x,6), round(v.co.y,6), round(v.co.z,6))
                j = mapa.get(kk)
                if j is None:
                    j = mapa[kk] = len(vs); vs.append(v.co.copy()); nor.append(n.copy()); kol.append(k)
                idx.append(j)
            fs.append(tuple(idx))
        bvh = BVHTree.FromPolygons(vs, fs)
        R = ZASIEG_AO*(.35 if drobne else 1)
        barwy = []
        for p, n, k in zip(vs, nor, kol):
            m = pal[k]; r, g, b = m.diffuse_color[:3]; kod = KODY.get(k, 0.); ao = 1.
            if kod < .55:
                wol = suma = 0.; st = p+n*.00006
                for d in KIER:
                    a = d.dot(n)
                    if a < .05: continue
                    suma += a; hit = bvh.ray_cast(st, d, R)[3]
                    wol += a*(1 if hit is None else min(1, (hit/R)**.7))
                ao = .16+.84*(wol/max(suma,.001))**1.2
            barwy += (r*ao, g*ao, b*ao, kod)
        me.from_pydata([tuple(v) for v in vs], [], fs); me.update()
        attr = me.color_attributes.new(name='Metal', type='FLOAT_COLOR', domain='POINT'); attr.data.foreach_set('color', barwy)
        me.color_attributes.active_color = attr
        me.normals_split_custom_set_from_vertices([tuple(n) for n in nor])
        ob = bpy.data.objects.new(code, me); bpy.context.scene.collection.objects.link(ob); ob.select_set(True)
        raport[code] = (len(vs), len(fs))
        bma.free()
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=False,
        export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_texcoords=False)
    print('H02-RUDA', raport)

eksport(str(Path(sys.argv[sys.argv.index('--')+1]).resolve()))

# --- podgląd bez gry: `--podglad <katalog>` (Workbench z barwami wierzchołków)
if '--podglad' in sys.argv:
    kat = Path(sys.argv[sys.argv.index('--podglad')+1]).resolve(); kat.mkdir(parents=True, exist_ok=True)
    sc = bpy.context.scene
    for c in list(ports.values()): c.hide_render = True
    O = {c: bpy.data.objects[c] for c in ports}
    def kopia(c, loc, rot=0, obrot=0):
        q = bpy.data.objects.new(c+'k', O[c].data); sc.collection.objects.link(q); q.location = Vector(loc)*S
        q.rotation_euler = (rot, 0, obrot); return q
    kopia('Nabrzeze', (0,0,0), 0, pi)
    for i, x in enumerate(BAY):
        z = -8 if i == 1 else 3.45; kat_ = 0 if i != 1 else math.radians(120)
        for c in ('Taca','Suwak','Ramie1','Ramie2'): kopia(c, (x,-OS_V,z), 0 if c == 'Suwak' else kat_)
        for p in (-PARA,PARA):
            q = Vector((p, CY, OS_POD)); q.rotate(__import__('mathutils').Euler((kat_,0,0)))
            kopia('Kontener', (x+q.x,-OS_V+q.y,z+q.z), kat_)
    for c in ('Taca','Suwak','Ramie1','Ramie2','Kontener'): O[c].hide_render = True
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading
    sh.light = 'STUDIO'; sh.color_type = 'VERTEX'; sh.show_shadows = True; sh.show_cavity = True; sh.cavity_type = 'BOTH'
    sc.world = sc.world or bpy.data.worlds.new('w'); sc.display.light_direction = (-.45,-.5,.74)
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = .7
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    cam = bpy.data.objects.new('kam', bpy.data.cameras.new('kam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.clip_start = .001; cam.data.clip_end = 20; cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(50)
    for nazwa, cel, odl, poch, az in (('calosc',(70,-20,-24),640,40,0),('stanowisko',(20,-70,-24),230,48,-18),('zblizenie',(58,-58,-10),88,62,-32),('piec',(300,-85,-14),150,58,-40),('zatoka',(-60,-30,-20),120,70,60)):
        e, a = math.radians(poch), math.radians(az); c = Vector(cel)
        cam.location = (c+Vector((math.sin(e)*math.sin(a),-math.sin(e)*math.cos(a),math.cos(e)))*odl)*S
        cam.rotation_euler = (e,0,a)
        sc.render.filepath = str(kat/(nazwa+'.png')); bpy.ops.render.render(write_still=True)
