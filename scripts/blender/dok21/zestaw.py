# ZESTAW DOKU OKRĘTU (R01, Terra Nova): części ruchome i stałe, każda osobną siatką z punktem obrotu w zerze.
# Układ części: +X od ściany doku ku okrętowi, +Y wzdłuż ściany, +Z w górę, metry. Barwy i kody powierzchni jak w porcie R01 (`r01-terra-nova.py`), więc sprzęt
# wygląda na wyposażenie tego samego doku. Nic nie stoi na posadzce: wózki wiszą na szynie wzdłuż ściany, a okręt trzymają wysięgniki.
#   blender -b --factory-startup --threads 2 --python-exit-code 1 --python scripts/blender/dok21/zestaw.py -- assets/terra-nova/dok21/dok21.glb [--podglad .tmp/dok21/podglad]
import sys, os, math, json
from pathlib import Path
KAT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(KAT / 'tor21/wspolne'))
import bpy
from mathutils import Vector, Matrix
from blokada import LekkaPraca

def r01_script(name):
    script = KAT / ('r01-' + name + '.py')
    q = globals(); stary = q['__file__']; q['__file__'] = str(script)
    exec(compile(script.read_text(encoding='utf-8'), str(script), 'exec'), q); q['__file__'] = stary
r01_script('warsztat'); r01_script('terra-nova')
S = 1.0                                            # części w metrach, bez kilometrowej skali portu
granat = mat('TN • granat', (.030, .062, .165), .55, .33)
# metale i lakiery mają własne kody (.44–.52, w porcie nieużywane), żeby stal, mosiądz i farba odbijały światło różnie (`materialDoku.js`)
KODY = {steel: .44, titan: .46, graphite: .48, granat: .50, champagne: .52, slab: .06, signal: .11, brass: .17, vent: .23, glazing: .35, soft: .61, alert: .70, strip: .81, polar: .85, enamel: .89, scuk: .925, aqua: 1.}
CZESCI = {}

def czesc(nazwa):
    """Wszystko od ostatniego wywołania staje się częścią o tej nazwie."""
    if not V: raise ValueError('Pusta część ' + nazwa)
    CZESCI[nazwa] = (list(V), list(F), list(M)); V.clear(); F.clear(); M.clear()

def os_x(f):
    """Bryła zbudowana wzdłuż Z kładzie się wzdłuż +X (jej +X idzie w −Z)."""
    od = len(V); f()
    for i in range(od, len(V)): a, b, c = V[i]; V[i] = (c, b, -a)
def os_y(f):
    od = len(V); f()
    for i in range(od, len(V)): a, b, c = V[i]; V[i] = (a, c, -b)
    # odbicie zmienia zwrot ścian
def przesun(od, x=0, y=0, z=0):
    for i in range(od, len(V)): a, b, c = V[i]; V[i] = (a + x, b + y, c + z)
def odbij_z(od, fod):
    for i in range(od, len(V)): a, b, c = V[i]; V[i] = (a, b, -c)
    for i in range(fod, len(F)): F[i] = tuple(reversed(F[i]))
def odbij_y(od, fod):
    for i in range(od, len(V)): a, b, c = V[i]; V[i] = (a, -b, c)
    for i in range(fod, len(F)): F[i] = tuple(reversed(F[i]))

def osmiokat(b, h, c): return [(-b + c, -h), (b - c, -h), (b, -h + c), (b, h - c), (b - c, h), (-b + c, h), (-b, h - c), (-b, -h + c)]
def rura8(x0, x1, b, h, c, m, faza=0, tyl=True):
    """Skrzynka ośmiokątna wzdłuż X: półszerokość b (Y), półwysokość h (Z), ścięcie c, sfazowane końce."""
    p = osmiokat(1, 1, 0); n = 8
    P = lambda k: osmiokat(b - k, h - k, max(.1, c - k * .4))
    w = [(x0, faza if tyl else 0), (x0 + (faza if tyl else 0), 0), (x1 - faza, 0), (x1, faza)] if faza else [(x0, 0), (x1, 0)]
    v = [(x, y, z) for x, k in w for y, z in P(k)]
    f = [tuple(range(n - 1, -1, -1)), tuple(range(len(v) - n, len(v)))]
    for j in range(len(w) - 1):
        for i in range(n): a = j * n + i; q = j * n + (i + 1) % n; f.append((a, q, q + n, a + n))
    emit(v, f, m)
def boki(r, n): return max(min(n, 24), 30 if r > 24 else 24 if r > 15 else 14 if r > 8 else 8)
def walec_x(x0, x1, y, z, r, m, n=16, r1=None):
    r1 = r if r1 is None else r1; n = boki(max(r, r1), n)
    v = [(x, y + q * cos((i + .5) * 2 * pi / n), z + q * sin((i + .5) * 2 * pi / n)) for x, q in ((x0, r), (x1, r1)) for i in range(n)]
    emit(v, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m)
def walec_y(x, y0, y1, z, r, m, n=20, r1=None, faza=0):
    """Walec wzdłuż Y; `faza` ścina obie krawędzie."""
    r1 = r if r1 is None else r1; n = boki(max(r, r1), n)
    w = [(y0, r - faza), (y0 + faza, r), (y1 - faza, r1), (y1, r1 - faza)] if faza else [(y0, r), (y1, r1)]; k = len(w)
    v = [(x + q * cos((i + .5) * 2 * pi / n), y, z + q * sin((i + .5) * 2 * pi / n)) for y, q in w for i in range(n)]
    emit(v, [tuple(range(n)), tuple(range(k * n - 1, (k - 1) * n - 1, -1))] + [((j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n, j * n + i) for j in range(k - 1) for i in range(n)], m)
def pudlo(x0, x1, y0, y1, z0, z1, m, c=0, f=0): block((x0 + x1) / 2, (y0 + y1) / 2, z0, x1 - x0, y1 - y0, z1 - z0, m, c, f)
def obrecz(x0, x1, b, h, c, gr, m):
    """Kołnierz: pierścień ośmiokątny wokół skrzynki, wystaje o `gr`."""
    n = 8; A = osmiokat(b, h, c); B = osmiokat(b + gr, h + gr, c + gr * .45)
    v = [(x, y, z) for x in (x0, x1) for P in (A, B) for y, z in P]; f = []
    for i in range(n):
        j = (i + 1) % n
        f += [(n + i, n + j, 3 * n + j, 3 * n + i), (n + j, n + i, i, j), (3 * n + i, 3 * n + j, 2 * n + j, 2 * n + i)]
    emit(v, f, m)
def plycina(x0, x1, z0, z1, y, s, rama, srodek, g=1.8, r=4.5, sruby=True):
    """Płycina na boku części: rama z czterech listew, wgłębione pole i śruby w narożach. `s` — strona (−1 / 1), `y` — lico."""
    q = lambda a, b, c, d, u, w, m: pudlo(a, b, min(s * u, s * w), max(s * u, s * w), c, d, m)
    q(x0, x1, z0, z1, y - 1, y + g * .35, srodek)
    for c, d in ((z0, z0 + r), (z1 - r, z1)): q(x0, x1, c, d, y - 1, y + g, rama)
    for a, b in ((x0, x0 + r), (x1 - r, x1)): q(a, b, z0 + r, z1 - r, y - 1, y + g, rama)
    if sruby:
        for a in (x0 + r / 2, x1 - r / 2):
            for c in (z0 + r / 2, z1 - r / 2): walec_y(a, min(s * (y + g), s * (y + g + .9)), max(s * (y + g), s * (y + g + .9)), c, r * .28, brass, 8)
def nity(punkty, r, h, m):
    for x, y, z in punkty: drum(x, y, z, r, h, m, 8)
def pasy(x0, x1, y0, y1, z, n, m1, m2):
    """Skośne pasy ostrzegawcze na wierzchu."""
    k = (y1 - y0) / n
    for i in range(n):
        a = y0 + i * k; m = m1 if i % 2 else m2
        emit([(x0, a, z), (x1, min(y1, a + k * .8), z), (x1, min(y1, a + k * 1.8), z), (x0, a + k, z)], [(0, 1, 2, 3)], m)

# ------------------------------------------------------------------------------------------------- szyna i wózek
def szyna(L=585):
    y0, y1 = -L / 2, L / 2
    pudlo(-54, -6, y0, y1, -62, 62, graphite)
    for z in (-74, 46):
        pudlo(-46, 4, y0, y1, z, z + 28, steel); pudlo(-40, 10, y0, y1, z + 8, z + 20, titan)
    pudlo(-7, -2, y0, y1, -9, 9, void); pudlo(-7, -.5, y0, y1, -26, -21, brass); pudlo(-7, -.5, y0, y1, 21, 26, brass)
    for i in range(5):
        y = y0 + L * (i + .5) / 5
        pudlo(-96, -40, y - 26, y + 26, -92, 92, titan, 10); pudlo(-14, -1, y - 34, y + 34, -46, 46, steel, 8); pudlo(-3, 1.5, y - 20, y + 20, -5, 5, aqua)
        nity([(-20, y + t * 18, 92) for t in (-1, 1)], 4, 3, brass)
    czesc('szyna')
def wozek():
    # korpus obejmuje szynę od góry i od dołu, przód to kołnierz, z którego wychodzi wysięgnik
    rura8(-34, 108, 128, 98, 30, porcelain, 10)
    rura8(-50, -30, 116, 88, 26, graphite)
    obrecz(16, 34, 128, 98, 30, 5, brass); obrecz(84, 96, 126, 96, 30, 6, champagne)
    rura8(104, 132, 88, 74, 24, graphite, 5); obrecz(118, 134, 82, 68, 22, 13, brass); obrecz(131, 140, 82, 68, 22, 6, titan)
    for s in (-1, 1):
        # napęd jezdny z boku: silnik, przekładnia, kratka chłodzenia
        rura = len(V); pudlo(-26, 74, 128, 158, -62, 62, titan, 0, 5); pudlo(-14, 60, 156, 166, -46, 46, vent)
        for i in range(6): pudlo(-10 + i * 12, -5 + i * 12, 165, 169, -42, 42, graphite)
        walec_y(24, 158, 178, 0, 26, steel, 18); walec_y(24, 176, 183, 0, 17, brass, 14)
        if s < 0:
            for i in range(rura, len(V)): a, b, c = V[i]; V[i] = (a, -b, c)
            # dwie bryły odbite: naprawa zwrotu ścian niżej, razem z sąsiadami
            popraw.append((rura, len(V)))
        pudlo(38, 78, s * 60 - 34, s * 60 + 34, 97, 101, signal); pudlo(-20, 26, s * 62 - 30, s * 62 + 30, 97, 103, graphite, 4)
        pudlo(98, 111, s * 107 - 7, s * 107 + 7, -46, 46, aqua)
        for z in (-1, 1): pudlo(100, 110, s * 58 - 34, s * 58 + 34, z * 87 - 4, z * 87 + 4, strip)
    for i in range(4): pudlo(-24 + i * 9, -19 + i * 9, -52, 52, 97, 102, vent)
    drum(60, 0, 97, 17, 9, graphite, 14); drum(60, 0, 106, 10, 8, alert, 10)
    czesc('wozek')
popraw = []

# ------------------------------------------------------------------------------------------------- wysięgnik teleskopowy
SEG = 300
def tuba(nr, b, h, c, m, m2, m3):
    rura8(0, SEG - 16, b, h, c, m); rura8(-14, 0, b + 1.5, h + 1.5, c, graphite)
    obrecz(SEG - 40, SEG - 6, b, h, c, 7, m2); obrecz(SEG - 8, SEG, b - 5, h - 5, c, 7, titan)
    obrecz(SEG - 62, SEG - 55, b, h, c, 2.4, m3)
    for s in (-1, 1):
        # prowadnice, siłownik i przewody wzdłuż boku
        pudlo(6, SEG - 44, s * b - 2.2, s * b + 2.2, -h * .5, -h * .32, steel); pudlo(6, SEG - 44, s * b - 2.2, s * b + 2.2, h * .32, h * .5, steel)
        for i in range(5):
            x = 26 + i * 47; pudlo(x, x + 30, s * b - 1.2, s * b + 1.8, -h * .2, h * .2, m3 if i % 2 else titan)
        walec_x(4, SEG - 48, s * b * .52, h + 5.5, 5, steel if nr % 2 else brass, 10); walec_x(4, SEG - 48, s * b * .52, -h - 5.5, 4, void, 8)
        for i in range(4): x = 30 + i * 66; pudlo(x, x + 9, s * b * .52 - 9, s * b * .52 + 9, h - 1, h + 13, graphite)
        pudlo(SEG - 34, SEG - 12, s * (b + 7) - 1.4, s * (b + 7) + 1.4, -9, 9, aqua)
    pudlo(40, 150, -b * .3, b * .3, h - .5, h + 3, m3, 6); pudlo(166, 214, -b * .3, b * .3, h - .5, h + 2, vent)
    czesc(f'tuba{nr}')
def tuby():
    tuba(0, 74, 60, 20, porcelain, brass, champagne)
    tuba(1, 60, 48, 16, granat, brass, porcelain)
    tuba(2, 48, 37, 13, steel, champagne, granat)
    tuba(3, 37, 28, 10, graphite, brass, steel)

# ------------------------------------------------------------------------------------------------- uchwyt
def glowica():
    # przegub na końcu wysięgnika i pionowa prowadnica, po której zjeżdżają się łapy
    rura8(-6, 30, 40, 32, 11, titan, 3); walec_x(26, 44, 0, 0, 34, brass, 24); walec_x(42, 62, 0, 0, 27, graphite, 20)
    pudlo(56, 96, -58, 58, -150, 150, porcelain, 0, 0); pudlo(52, 60, -64, 64, -156, 156, graphite, 0, 0)
    for s in (-1, 1):
        pudlo(94, 101, s * 40 - 9, s * 40 + 9, -142, 142, steel); pudlo(100, 105, s * 40 - 5, s * 40 + 5, -140, 140, brass)
        pudlo(62, 92, s * 58 - 2, s * 58 + 3, -120, 120, granat); pudlo(70, 84, s * 61 - 1.5, s * 61 + 1.5, -64, 64, aqua)
        pudlo(56, 99, -60, 60, s * 153 - 8, s * 153 + 8, champagne)
        for i in range(4): pudlo(94, 98, -26, 26, s * (30 + i * 26) - 4, s * (30 + i * 26) + 4, vent)
        walec_x(48, 58, s * 46, 112, 9, steel, 10); walec_x(48, 58, s * 46, -112, 9, steel, 10)
        pudlo(92, 97, -20, 20, s * 14 - 4, s * 14 + 4, strip)
        # tył płyty: siłowniki łap, żebra, kratki i przewody od przegubu
        for y in (-1, 1):
            pudlo(41, 53, y * 47 - 8, y * 47 + 8, min(s * 58, s * 112), max(s * 58, s * 112), titan, 3); pudlo(43, 53, y * 47 - 4, y * 47 + 4, min(s * 110, s * 146), max(s * 110, s * 146), steel); pudlo(39, 53, y * 47 - 10, y * 47 + 10, min(s * 60, s * 67), max(s * 60, s * 67), brass)
            beam((34, y * 22, s * 24), (45, y * 30, s * 62), 5, void, 5, 8); beam((45, y * 30, s * 62), (48, y * 40, s * 86), 5, void, 5, 8)
        pudlo(47, 53, -30, 30, min(s * 66, s * 128), max(s * 66, s * 128), porcelain, 5); 
        for i in range(5): pudlo(45.5, 48, -21, 21, s * (76 + i * 10) - 2.6, s * (76 + i * 10) + 2.6, void)
        pudlo(44, 53, -60, 60, s * 137 - 4, s * 137 + 4, champagne); pudlo(44, 53, -60, 60, s * 52 - 4, s * 52 + 4, champagne); pudlo(46, 53, -12, 12, s * 146 - 4, s * 146 + 4, alert if s > 0 else aqua)
        for i in range(11): pudlo(104, 107.5, s * 40 - 5, s * 40 + 5, -130 + i * 26 - 5, -130 + i * 26 + 5, steel)
        for i in (-1, 0, 1): pudlo(68, 86, s * 62 - .8, s * 62 + 1.6, i * 92 - 7, i * 92 + 7, champagne)
    czesc('glowica')
def lapa():
    # łapa górna, punkt obrotu na prowadnicy; dolna jest tą samą częścią obróconą o 180° wokół X. Poduszka patrzy w dół.
    pudlo(-14, 34, -56, 56, -4, 44, titan, 0, 5); pudlo(24, 128, -48, 48, 8, 42, porcelain, 0, 7); pudlo(112, 168, -40, 40, 4, 34, porcelain, 12, 6)
    pudlo(30, 160, -34, 34, -2, 9, graphite, 8); pudlo(36, 156, -30, 30, -11, -1, void, 9)
    for i in range(5): pudlo(44 + i * 23, 54 + i * 23, -28, 28, -14, -10, void)
    for s in (-1, 1):
        beam((-2, s * 38, 46), (96, s * 30, 48), 13, steel, 13, 8); beam((-6, s * 38, 46), (34, s * 36, 47), 19, granat, 19, 8)
        pudlo(40, 120, s * 48 - 1.4, s * 48 + 1.8, 17, 33, granat); pudlo(128, 158, s * 38 - 1.6, s * 40 + 1.6, 10, 26, brass)
        nity([(44 + i * 24, s * 40, 42) for i in range(4)], 3.4, 2.4, brass)
        for i in range(3): pudlo(46 + i * 26, 64 + i * 26, s * 49 - .8, s * 49 + .9, 11, 15, brass)
        pudlo(-8, 26, min(s * 56, s * 59), max(s * 56, s * 59), 4, 36, granat); walec_y(8, min(s * 58, s * 63), max(s * 58, s * 63), 20, 11, brass, 18, faza=1); walec_y(8, min(s * 62, s * 65), max(s * 62, s * 65), 20, 5, aqua, 12)
    pudlo(100, 152, -26, 26, 33, 36.5, titan, 5); pudlo(106, 146, -20, 20, 36, 37.6, vent)
    pudlo(164, 171, -24, 24, 10, 26, aqua); pudlo(60, 92, -14, 14, 41, 46, signal); pudlo(-14, -8, -44, 44, 6, 34, brass)
    czesc('lapa')

# ------------------------------------------------------------------------------------------------- ramię robocze
R1, R2 = 250, 230
def bark():
    rura8(-6, 26, 40, 32, 11, titan, 3); drum(62, 0, -58, 52, 22, graphite, 24); drum(62, 0, -36, 47, 9, brass, 24); drum(62, 0, -27, 45, 46, porcelain, 24, 40); drum(62, 0, 19, 41, 6, champagne, 24); drum(62, 0, 25, 38, 5, aqua, 24)
    pudlo(14, 60, -38, 38, -44, 24, porcelain, 0, 7); drum(62, 0, 30, 34, 10, graphite, 20)
    for i in range(12):
        a = i * pi / 6 + .13; c, s = cos(a), sin(a); beam((62 + 47 * c, 47 * s, -24), (62 + 43 * c, 43 * s, 16), 5, granat if i % 3 else brass, 3)
    czesc('bark')
def przegub(x, y, r, m=graphite):
    walec_y(x, -y, y, 0, r, m, 22, faza=r * .06)
    for s in (-1, 1):
        t = lambda a, b, q, k, f=0: walec_y(x, min(s * a, s * b), max(s * a, s * b), 0, q, k, 20, faza=f)
        t(y - 1, y + 3, r * .9, titan, 1); t(y + 2, y + 7, r * .78, brass, 1.2); t(y + 6, y + 9, r * .60, graphite); t(y + 8, y + 12, r * .5, steel, 1); t(y + 11, y + 13, r * .22, aqua)
        for i in range(10):
            a = i * pi / 5; walec_y(x + r * .69 * cos(a), min(s * (y + 6), s * (y + 8.6)), max(s * (y + 6), s * (y + 8.6)), r * .69 * sin(a), r * .055, steel, 8)
    # żebra chłodzenia na bębnie, między policzkami
    for i in range(-3, 4): walec_y(x, i * y * .2 - y * .035, i * y * .2 + y * .035, 0, r * 1.035, titan, 22)
def czlon(L, b, h, nazwa, h1):
    # obudowa z dwóch policzków, siłownik w środku, przewody na grzbiecie
    przegub(0, b + 7, h * 1.22)
    for s in (-1, 1):
        n = 6; P = [(6, -h * .82), (L * .34, -h), (L - 26, -h1), (L - 10, h1 * .8), (L * .62, h * .92), (8, h * .95)]
        v = [(x, s * (b - 9) + d, z) for d in (-8, 8) for x, z in P]
        emit(v, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(n + i, n + (i + 1) % n, (i + 1) % n, i) for i in range(n)], porcelain)
        pudlo(L * .30, L * .66, min(s * (b - 1), s * (b + 1.5)), max(s * (b - 1), s * (b + 1.5)), -h * .42, h * .42, granat, 0); pudlo(L * .34, L * .58, min(s * (b + 1), s * (b + 2.6)), max(s * (b + 1), s * (b + 2.6)), -4, 4, aqua)
        plycina(L * .165, L * .285, -h * .66, h * .60, b - 1, s, champagne, titan); plycina(L * .685, L * .80, -h1 * .72, h1 * .72, b - 1, s, champagne, titan)
        for i in range(4): x = L * .70 + i * L * .024; pudlo(x, x + L * .012, min(s * (b - 1), s * (b + 1)), max(s * (b - 1), s * (b + 1)), -h1 * .5, h1 * .5, void)
        for i in range(3): x = L * .185 + i * L * .03; pudlo(x, x + L * .016, min(s * (b - 1), s * (b + .8)), max(s * (b - 1), s * (b + .8)), -h * .46, h * .4, void)
        # listwy wzdłuż krawędzi policzka i rząd śrub nad nimi
        for (xa, za), (xb, zb), m in (((L * .13, -h * .84), (L * .35, -h * .93), brass), ((L * .35, -h * .93), (L * .86, -h1 * 1.02), brass), ((L * .13, h * .86), (L * .62, h * .84), granat), ((L * .62, h * .84), (L * .90, h1 * .82), granat)):
            beam((xa, s * (b - .6), za), (xb, s * (b - .6), zb), 3.4, m, 3.4)
        for i in range(9): x = L * (.15 + i * .085); walec_y(x, min(s * (b - 1), s * (b + .9)), max(s * (b - 1), s * (b + .9)), h * .70 if x < L * .62 else h1 * .80, 1.5, steel, 8)
        pudlo(L * .30, L * .315, min(s * (b - 1), s * (b + 2.2)), max(s * (b - 1), s * (b + 2.2)), -h * .5, h * .5, steel); pudlo(L * .645, L * .66, min(s * (b - 1), s * (b + 2.2)), max(s * (b - 1), s * (b + 2.2)), -h * .5, h * .5, steel)
        # sprężarka i przewód siłownika pod grzbietem
        pudlo(L * .36, L * .46, min(s * (b - 1), s * (b + 4.5)), max(s * (b - 1), s * (b + 4.5)), h * .5, h * .78, graphite, 0, 1.2); beam((L * .46, s * (b + 2), h * .64), (L * .74, s * (b + 1), h1 * 1.02), 2.2, brass, 2.2, 8)
    pudlo(18, L - 24, -b + 16, b - 16, -h * .55, h * .42, titan); beam((14, 0, -h * .2), (L * .56, 0, -h * .75), 17, graphite, 17, 10); beam((L * .5, 0, -h * .72), (L - 22, 0, -h1 * .5), 10, steel, 10, 10)
    for s in (-1, 1): line([(4, s * 9, h * 1.05), (L * .2, s * 12, h * 1.42), (L * .6, s * 11, h * 1.25), (L - 14, s * 8, h1 * 1.3)], 7, void, 7, 8)
    for x in (L * .2, L * .5, L * .8): pudlo(x - 4, x + 4, -19, 19, h * .7, h * 1.32, champagne, 0)
    pudlo(L * .1, L * .22, -b + 14, b - 14, h * .84, h * 1.0, signal)
    czesc(nazwa)
def nadgarstek():
    przegub(0, 22, 21); pudlo(6, 34, -17, 17, -17, 17, porcelain, 5, 4); walec_x(32, 46, 0, 0, 19, granat, 20); walec_x(45, 51, 0, 0, 22, brass, 20)
    pudlo(12, 28, -18.5, 18.5, -5, 5, aqua)
    for s in (-1, 1): plycina(10, 31, -14, 14, 16.4, s, champagne, titan, 1.4, 3); beam((2, s * 9, 20), (40, s * 9, 21), 3.4, void, 3.4, 8)
    czesc('nadgarstek')
def palnik():
    walec_x(0, 16, 0, 0, 17, graphite, 18); pudlo(12, 42, -20, 20, -13, 13, porcelain, 6, 4)
    for s in (-1, 1): walec_x(40, 62, s * 10, 0, 6.5, brass, 12, 5); walec_x(61, 73, s * 10, 0, 4, steel, 10, 2.6); walec_x(72, 75, s * 10, 0, 2.4, polar, 8); beam((16, s * 21, 6), (44, s * 14, 10), 4, void, 4, 6)
    pudlo(24, 48, -26, 26, 12, 15, titan, 6); pudlo(47, 50, -14, 14, 6, 11, aqua)
    czesc('palnik')
def zlacze():
    # złączka paliwa: kołnierz z ryglami, za nią początek przewodu w górę
    walec_x(0, 14, 0, 0, 20, graphite, 20); walec_x(12, 44, 0, 0, 24, porcelain, 24); walec_x(18, 26, 0, 0, 26.5, brass, 24); walec_x(42, 56, 0, 0, 28, granat, 24, 25); walec_x(55, 64, 0, 0, 21, steel, 20); walec_x(63, 68, 0, 0, 17, aqua, 20)
    for i in range(6):
        a = i * pi / 3; y, z = 27 * cos(a), 27 * sin(a); beam((40, y, z), (66, y * .93, z * .93), 8, brass, 6)
    # kołnierz, który obejmuje wlew na burcie: z daleka ma być widać, że przewód jest podpięty
    walec_x(48, 64, 0, 0, 29, porcelain, 24, 45); walec_x(63, 72, 0, 0, 47, graphite, 24); walec_x(66, 69, 0, 0, 49, aqua, 24); walec_x(71, 75, 0, 0, 40, void, 24)
    for i in range(8):
        a = (i + .5) * pi / 4; y, z = cos(a), sin(a); beam((52, 38 * y, 38 * z), (78, 52 * y, 52 * z), 11, granat, 8); beam((74, 51 * y, 51 * z), (82, 46 * y, 46 * z), 8, brass, 6)
    beam((28, 0, 18), (18, 0, 52), 21, steel, 21, 14); beam((20, 0, 46), (16, 0, 58), 26, brass, 26, 14)
    czesc('zlacze')

# ------------------------------------------------------------------------------------------------- drony, barka, podajnik
def dron(lod):
    if lod:
        pudlo(-15, 17, -10, 10, -4, 8, porcelain, 5); pudlo(-10, 10, -4, 4, 8, 11, signal); pudlo(17, 18.5, -6, 6, 0, 3, aqua)
        for x in (-1, 1):
            for y in (-1, 1): pudlo(x * 13 - 4, x * 13 + 4, y * 16 - 4, y * 16 + 4, -3, 5, graphite); pudlo(x * 13 - 2, x * 13 + 2, y * 16 - 2, y * 16 + 2, -4, -3, aqua)
        czesc('dron-1'); return
    pudlo(-16, 18, -9.5, 9.5, -5, 6, porcelain, 6, 3); pudlo(-13, 12, -7, 7, 5, 9.5, titan, 4, 2); pudlo(-9, 5, -4, 4, 9, 11.4, signal, 2, 1); pudlo(16, 21, -6, 6, -2, 4, graphite, 1.5); pudlo(20.4, 21.6, -4.6, 4.6, 0, 2.4, aqua)
    pudlo(-19, -15, -7, 7, -3, 5, graphite); pudlo(-19.8, -18.6, -5, 5, 0, 2, alert)
    for x in (-1, 1):
        for y in (-1, 1):
            beam((x * 9, y * 8, 1), (x * 13, y * 16, 1), 4.4, granat, 4.4); drum(x * 13, y * 17, -4, 5.4, 9, porcelain, 12, 4.6); drum(x * 13, y * 17, -5.4, 4.2, 1.6, graphite, 12); drum(x * 13, y * 17, -6, 3, .8, aqua, 10); drum(x * 13, y * 17, 5, 3.8, 1.4, brass, 12)
            # palce chwytaka pod kadłubem
            beam((x * 7, y * 5, -4), (x * 10, y * 7, -11), 2.4, steel, 2.4); beam((x * 10, y * 7, -11), (x * 7.5, y * 5.4, -16), 2, brass, 2); pudlo(x * 7.5 - 2, x * 7.5 + 2, y * 5.4 - 2, y * 5.4 + 2, -18, -16, void)
    line([(-14, 0, 9), (-20, 0, 13), (-17, 0, 17)], 1, steel); czesc('dron')
def barka():
    L, B = 172, 72
    rura = [(-L, -B + 26), (-L + 30, -B), (L - 44, -B), (L, -B + 34), (L, B - 34), (L - 44, B), (-L + 30, B), (-L, B - 26)]
    hull(rura, [(-40, .84, .66, 0, 0), (-30, .95, .86, 0, 0), (-10, 1, 1, 0, 0), (-3, 1, 1, 0, 0), (0, .985, .97, 0, 0)], porcelain)
    hull(rura, [(-19, 1.006, 1.012, 0, 0), (-13, 1.006, 1.012, 0, 0)], brass); hull(rura, [(-30, .962, .88, 0, 0), (-24, .985, .95, 0, 0)], granat)
    pudlo(-L + 40, L - 56, -B + 12, B - 12, -1, 1.4, slab); pasy(-L + 34, -L + 44, -B + 16, B - 16, 1.5, 10, signal, void); pasy(L - 62, L - 52, -B + 18, B - 18, 1.5, 10, signal, void)
    pudlo(-L + 48, L - 64, -2, 2, 1, 2.6, strip)
    for s in (-1, 1):
        pudlo(-L + 46, L - 62, s * (B - 9) - 2.4, s * (B - 9) + 2.4, 0, 9, steel); pudlo(-L + 50, L - 66, s * (B - 9) - 1, s * (B - 9) + 1, 9, 11, aqua)
        for x in (-L + 34, L - 58):
            y0, y1 = min(s * (B - 4), s * (B + 24)), max(s * (B - 4), s * (B + 24)); yc = s * (B + 10)
            pudlo(x - 24, x + 24, y0, y1, -28, -2, titan, 8, 4); pudlo(x - 18, x + 20, y0 + 5, y1 - 5, -3, .6, granat, 4, 1.5)
            for i in range(4): pudlo(x - 12 + i * 7, x - 9 + i * 7, y0 + 8, y1 - 8, .5, 1.4, vent)
            for i in range(3): pudlo(x - 14 + i * 11, x - 8 + i * 11, yc + s * 13.6 - .8, yc + s * 13.6 + .8, -21, -9, graphite)
            # dysza: kołnierz, stożek, ciemne gardło i pierścień żarowy zamiast równej tarczy
            walec_x(x - 28, x - 22, yc, -15, 13, brass, 24, 13); walec_x(x - 38, x - 26, yc, -15, 9.4, graphite, 24, 12); walec_x(x - 38.5, x - 37.6, yc, -15, 8, aqua, 24); walec_x(x - 39, x - 38.3, yc, -15, 6.3, void, 24); walec_x(x - 39.5, x - 38.8, yc, -15, 2.4, aqua, 14)
            for i in range(6): q = i * pi / 3 + .2; beam((x - 25, yc + 12.6 * cos(q), -15 + 12.6 * sin(q)), (x - 37, yc + 9.2 * cos(q), -15 + 9.2 * sin(q)), 1.5, steel, 1.5)
            drum(x, yc, -32, 11, 4, brass, 24); drum(x, yc, -36, 9, 5, graphite, 24); drum(x, yc, -36.6, 7, .8, aqua, 24); drum(x, yc, -37.2, 5.2, .8, void, 24)
            # wysięgnik gondoli
            beam((x - 14, s * (B - 20), -16), (x - 14, s * (B - 2), -12), 5, steel, 5); beam((x + 14, s * (B - 20), -16), (x + 14, s * (B - 2), -12), 5, steel, 5)
        # burta: wręgi i klapy obsługowe
        for i in range(9):
            x = -L + 66 + i * 23; pudlo(x - 1.4, x + 1.4, min(s * (B - 3), s * (B + 1.2)), max(s * (B - 3), s * (B + 1.2)), -11, -3.4, titan)
            if i % 3 == 1: pudlo(x + 5, x + 18, min(s * (B - 2), s * (B + .7)), max(s * (B - 2), s * (B + .7)), -10, -4.6, granat, 0, .5)
    # pokład: szyny mocowania w poprzek i gniazda zaczepów
    for i in range(11):
        x = -L + 60 + i * 19.4; pudlo(x - .9, x + .9, -B + 15, B - 15, 1.2, 2.1, steel)
        for y in (-44, -22, 22, 44): pudlo(x - 2.2, x + 2.2, y - 2.2, y + 2.2, 1.2, 2.6, graphite)
    # rufa: skrzynia automatyki bez załogi, z żaluzjami, chłodnicą i zaczepem
    pudlo(-L + 3, -L + 33, -36, 36, -2, 7, titan, 8, 3); pudlo(-L + 5, -L + 31, -33, 33, 6, 23, porcelain, 7, 4); pudlo(-L + 7, -L + 29, -29, 29, 22, 26, granat, 6, 2)
    for i in range(7):
        y = -24 + i * 8; pudlo(-L + 30.6, -L + 32, y - 3, y + 3, 9.5, 19, graphite); pudlo(-L + 31.6, -L + 32.6, y - 2, y + 2, 11, 12.4, aqua)
        for z in (14, 16.4): pudlo(-L + 31.6, -L + 32.4, y - 2.4, y + 2.4, z, z + 1, vent)
    for s in (-1, 1):
        for i in range(4): pudlo(-L + 8 + i * 5.4, -L + 11 + i * 5.4, min(s * 32.4, s * 34), max(s * 32.4, s * 34), 9, 20, vent)
        pudlo(-L + 9, -L + 27, min(s * 8, s * 25), max(s * 8, s * 25), 25.6, 29, graphite, 2)
        for i in range(6): pudlo(-L + 10 + i * 2.8, -L + 11.2 + i * 2.8, min(s * 9.5, s * 23.5), max(s * 9.5, s * 23.5), 28.6, 31, steel)
    drum(-L + 18, 0, 25.6, 5, 3, titan, 16); drum(-L + 18, 0, 28.6, 2.6, 3.4, alert, 14); drum(-L + 18, 0, 32, 3.2, 1, graphite, 14)
    line([(-L + 9, 0, 25), (-L + 9, 0, 40), (-L + 6, 0, 44)], .8, steel); pudlo(-L + 3.5, -L + 9, -3, 3, 40, 41, steel)
    czesc('barka')
def loze():
    # łoże wieży: promień pierścienia 1, skala w grze
    n = 24
    for r0, r1, z0, z1, m in ((.86, 1.22, 0, .16, graphite), (.9, 1.12, .16, .24, brass)):
        v = [(r * cos(i * 2 * pi / n), r * sin(i * 2 * pi / n), z) for z in (z0, z1) for r in (r0, r1) for i in range(n)]; f = []
        for i in range(n):
            j = (i + 1) % n; f += [(2 * n + i, 3 * n + i, 3 * n + j, 2 * n + j), (n + i, n + j, 3 * n + j, 3 * n + i), (j, i, 2 * n + i, 2 * n + j)]
        emit(v, f, m)
    for i in range(6):
        a = i * pi / 3 + .26; c, s = cos(a), sin(a); beam((1.12 * c, 1.12 * s, .1), (1.3 * c, 1.3 * s, .42), .2, signal, .16); beam((1.3 * c, 1.3 * s, .4), (1.12 * c, 1.12 * s, .56), .13, steel, .13)
    czesc('loze')
def kaseta():
    # kaseta wyrzutni pionowej: 1 × 1 × 1 (w grze skala gniazda), otwór u góry
    pudlo(-.5, .5, -.5, .5, -1, 0, titan, 0, .03); pudlo(-.44, .44, -.42, .42, -.02, .035, porcelain, 0, .01)
    for i in range(3): pudlo(-.38 + i * .28, -.18 + i * .28, -.32, .32, .03, .05, void); pudlo(-.36 + i * .28, -.2 + i * .28, -.05, .05, .045, .06, brass)
    for z in (-.86, -.55, -.24): pudlo(-.52, .52, -.52, .52, z, z + .07, granat if z > -.6 else brass)
    for s in (-1, 1): pudlo(-.2, .2, s * .51 - .012, s * .51 + .012, -.42, -.36, aqua)
    czesc('kaseta')
def podajnik():
    # wyrzutnia części we wnęce doku: rynna z rolkami, z której drony biorą płyty
    pudlo(-120, 60, -96, 96, -16, 0, titan, 0, 4); pudlo(-116, 54, -84, 84, 0, 3, slab)
    for i in range(7): walec_y(-104 + i * 25, -78, 78, 6, 5, steel, 10)
    for s in (-1, 1):
        pudlo(-120, 64, s * 92 - 8, s * 92 + 8, -20, 34, porcelain, 0, 4); pudlo(-110, 56, s * 83 - 1.6, s * 83 + 1.6, 14, 22, strip); pudlo(58, 67, s * 92 - 6, s * 92 + 6, -12, 26, aqua)
        beam((-112, s * 88, 34), (-60, s * 88, 92), 12, granat); beam((-60, s * 88, 92), (24, s * 88, 92), 10, porcelain); pudlo(10, 40, s * 70 - 16, s * 70 + 16, 78, 92, graphite, 3); pudlo(16, 34, s * 70 - 11, s * 70 + 11, 76, 78.4, polar)
    # wsporniki do tylnej ściany wnęki, żeby taca nie wisiała w powietrzu
    for s in (-1, 1):
        pudlo(-384, -112, s * 66 - 11, s * 66 + 11, -24, -2, steel, 0, 2); beam((-378, s * 66, -150), (-128, s * 66, -22), 15, graphite, 15, 8); pudlo(-392, -376, s * 66 - 34, s * 66 + 34, -176, 26, titan, 0, 3); nity([(-150 - i * 52, s * 66, -2) for i in range(5)], 5, 3, brass)
    pudlo(-66, 30, -92, 92, 88, 98, graphite, 0, 2); pasy(38, 54, -84, 84, 3.4, 12, signal, void)
    czesc('podajnik')

# ------------------------------------------------------------------------------------------------- eksport
def napraw_odbite(nazwa, zakresy):
    v, f, m = CZESCI[nazwa]
    for a, b in zakresy:
        for i, q in enumerate(f):
            if a <= q[0] < b: f[i] = tuple(reversed(q))
def siatka(nazwa, ao=True):
    v, f, m = CZESCI[nazwa]
    P, C, T = [], [], []
    me = bpy.data.meshes.new(nazwa)
    # każda ściana z własnymi narożnikami: ostre krawędzie i okluzja, która nie przecieka przez róg
    for q, k in zip(f, m):
        o = len(P); P.extend(v[i] for i in q); C.extend([(*pal[k].diffuse_color[:3], KODY.get(k, 0.))] * len(q)); T.append(tuple(range(o, o + len(q))))
    me.from_pydata(P, [], T); me.update()
    if ao: C = okluzja(me, C)
    a = me.color_attributes.new(name='Metal', type='FLOAT_COLOR', domain='POINT'); a.data.foreach_set('color', [x for c in C for x in c]); me.color_attributes.active_color = a
    ob = bpy.data.objects.new(nazwa, me); bpy.context.scene.collection.objects.link(ob)
    return ob
def okluzja(me, C):
    from mathutils.bvhtree import BVHTree
    b = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices[:] for p in me.polygons]); r = max((v.co.length for v in me.vertices)) * .22
    K = [Vector((math.sqrt(1 - z * z) * cos(i * 2.39996323), math.sqrt(1 - z * z) * sin(i * 2.39996323), z)) for i in range(40) for z in [(i + .5) * 2 / 40 - 1]]
    W = list(C)
    for p in me.polygons:
        n = p.normal; s = me.vertices[p.vertices[0]]
        for i in p.vertices:
            c = C[i]
            if c[3] > .55: continue
            q = me.vertices[i].co.lerp(p.center, .06) + n * r * .004; t = w = 0
            for d in K:
                a = d.dot(n)
                if a < .08: continue
                t += a; h = b.ray_cast(q, d, r)[3]; w += a * (1 if h is None else min(1, (h / r) ** .6))
            k = .2 + .8 * (w / max(t, 1e-3)) ** 1.2; W[i] = (c[0] * k, c[1] * k, c[2] * k, c[3])
    return W

def main():
    arg = sys.argv[sys.argv.index('--') + 1:]
    szyna(); wozek(); napraw_odbite('wozek', popraw); tuby(); glowica(); lapa(); bark(); czlon(R1, 40, 34, 'ramie1', 24); czlon(R2, 31, 25, 'ramie2', 17); nadgarstek(); palnik(); zlacze(); dron(0); dron(1); barka(); loze(); kaseta(); podajnik()
    zle = []
    for n, (v, f, m) in CZESCI.items():
        # zamknięte bryły mają dodatnią objętość: odwrócony zwrot ścian widać w sumie
        s = 0
        for q in f:
            for i in range(1, len(q) - 1): a, b, c = Vector(v[q[0]]), Vector(v[q[i]]), Vector(v[q[i + 1]]); s += a.dot(b.cross(c)) / 6
        tri = sum(len(q) - 2 for q in f); p = [[round(g(x[i] for x in v), 1) for i in range(3)] for g in (min, max)]
        print(f'{n:12s} {tri:6d} tr.  objętość {s:12.0f}  {p}')
        if s <= 0: zle.append(n)
    if zle: raise ValueError('Ściany na lewą stronę: ' + ', '.join(zle))
    obs = [siatka(n) for n in CZESCI]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    Path(arg[0]).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=arg[0], export_format='GLB', use_selection=True, export_yup=False, export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_texcoords=False)
    if '--podglad' in arg:
        sys.path.insert(0, str(Path(__file__).parent)); import podglad; podglad.render(globals(), arg[arg.index('--podglad') + 1], obs)
with LekkaPraca(): main()
