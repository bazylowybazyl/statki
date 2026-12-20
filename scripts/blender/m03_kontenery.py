"""Kontener frachtowca TN M do zatoki M03. Początek w środku, drzwi po +X."""

from math import cos, sin, tau

import bpy


_LAKIERY = {
    # Lakier, cień przetłoczenia, oznaczenie partii.
    'cegla':  ('D65729', '97351C', '03'),
    'miod':   ('ECA021', 'B46A13', '17'),
    'kreda':  ('E2DDC9', 'ADAB9F', '42'),
    'petrol': ('237585', '16414C', '26'),
}


def _material(nazwa, kolor, metal=0.28, szorstkosc=0.43):
    ident = 'K03_' + nazwa
    mat = bpy.data.materials.get(ident)
    if mat is None:
        mat = bpy.data.materials.new(ident)
        mat.use_nodes = True
        rgb = tuple(((c / 255 + 0.055) / 1.055) ** 2.4 for c in bytes.fromhex(kolor))
        mat.diffuse_color = (*rgb, 1)
        mat.metallic = metal
        mat.roughness = szorstkosc
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = mat.diffuse_color
        bsdf.inputs['Metallic'].default_value = metal
        bsdf.inputs['Roughness'].default_value = szorstkosc
    return mat


def _prostokat(x, y, f):
    if not f:
        return [(-x, -y), (x, -y), (x, y), (-x, y)]
    return [(-x+f, -y), (x-f, -y), (x, -y+f), (x, y-f),
            (x-f, y), (-x+f, y), (-x, y-f), (-x, -y+f)]


class _Siatka:
    def __init__(self):
        self.v, self.f, self.indeksy, self.materialy = [], [], [], []

    def sciana(self, punkty, mat):
        if mat not in self.materialy:
            self.materialy.append(mat)
        self.f.append(tuple(punkty))
        self.indeksy.append(self.materialy.index(mat))

    def warstwa(self, sr, os, obrys, h):
        # Osie cykliczne XY→Z, YZ→X, ZX→Y zachowują zwrot normalnych.
        n = len(self.v)
        for u, v in obrys:
            p = [(u, v, h), (h, u, v), (v, h, u)][(os+1) % 3]
            self.v.append(tuple(a+b for a, b in zip(sr, p)))
        return list(range(n, len(self.v)))

    def pas(self, a, b, mat):
        for i in range(len(a)):
            self.sciana((a[i-1], a[i], b[i], b[i-1]), mat)

    def profil(self, sr, os, warstwy, mat):
        poprzednia = None
        for h, obrys in warstwy:
            r = self.warstwa(sr, os, obrys, h)
            if poprzednia is None:
                self.sciana(r[::-1], mat)
            else:
                self.pas(poprzednia, r, mat)
            poprzednia = r
        self.sciana(r, mat)

    def belka(self, sr, rozmiar, mat, faza=0, os=2):
        x, y, h = (rozmiar[(os+i) % 3]/2 for i in (1, 2, 3))
        r = _prostokat(x, y, faza)
        if faza:
            d = min(0.47*faza, h*0.52)
            koniec = _prostokat(x-d, y-d, faza*0.64)
            self.profil(sr, os, [(-h, koniec), (-h+d, r), (h-d, r), (h, koniec)], mat)
        else:
            self.profil(sr, os, [(-h, r), (h, r)], mat)

    def walec(self, sr, promien, dl, mat, os=2, n=8):
        r = [(promien*cos(i*tau/n), promien*sin(i*tau/n)) for i in range(n)]
        self.profil(sr, os, [(-dl/2, r), (dl/2, r)], mat)

    def zakoncz(self, nazwa):
        me = bpy.data.meshes.new(nazwa)
        me.from_pydata(self.v, [], self.f)
        for mat in self.materialy:
            me.materials.append(mat)
        me.polygons.foreach_set('material_index', self.indeksy)
        me.update()
        return me


def _naroznik(s, x, y, znak, stal, cien):
    # Płytka 3 × 3 z frezowaną szczeliną. Lico z=±14 pod trawersę.
    sr = (x, y, 14*znak)
    poprzednia = None
    for z, a, b, faza in [(-0.80, 1.50, 1.50, .26), (-.12, 1.50, 1.50, .26),
                           (0, 1.38, 1.38, .20), (0, 1.02, .62, .29),
                           (-.13, .89, .49, .24), (-.66, .89, .49, .24)]:
        obrys = _prostokat(a, b, faza)
        r = s.warstwa(sr, 2, obrys if znak > 0 else obrys[::-1], z*znak)
        if poprzednia is None:
            s.sciana(r[::-1], stal)
        else:
            s.pas(poprzednia, r, cien if z < -.5 else stal)
        poprzednia = r
    s.sciana(r, cien)


def _oznaczenie(s, kod, tusz, znak):
    # Szablon TN i numer partii. Górna tablica jest czytelna znad prawej burty.
    def kreska(x, y, w, h):
        if znak:
            s.belka((-x*znak, 16.28*znak, y+1.65), (w, .066, h), tusz)
        else:
            s.belka((x, y, 13.45), (w, h, .066), tusz)

    kreska(-7.7, 1.96, 4.2, 1.04)
    kreska(-7.7, -.52, 1.26, 3.92)
    for x in (-4.2, -1.05):
        kreska(x, 0, 1.08, 4.96)
    # Pochyły element N, w tej samej płaszczyźnie co piony liter.
    obrys = [(-3.66, .53), (-1.59, -2.48), (-1.59, -.53), (-3.66, 2.48)]
    if znak:
        obrys = [(y+1.65, -x*znak) for x, y in obrys][::znak]
        sr = (0, 16.28*znak, 0)
    else:
        sr = (0, 0, 13.45)
    s.profil(sr, 1 if znak else 2, [(-.033, obrys), (.033, obrys)], tusz)
    cyfry = {'0':'abcdef', '2':'abdeg', '3':'abcdg',
             '4':'bcfg', '6':'acdefg', '7':'abc'}
    segmenty = {'a':(0, 2), 'b':(1.34, 1), 'c':(1.34, -1), 'd':(0, -2),
                'e':(-1.34, -1), 'f':(-1.34, 1), 'g':(0, 0)}
    for x, cyfra in zip((3.45, 7.98), kod):
        if cyfra == '1':
            kreska(x+.43, 0, 1, 4.86)
            kreska(x-.55, 1.99, .96, .88)
            kreska(x-.55, -1.99, .96, .88)
            kreska(x+1.41, -1.99, .96, .88)
            continue
        for segment in cyfry[cyfra]:
            dx, dy = segmenty[segment]
            if dx:
                # Końce pionowej kreski sięgają sąsiedniej poprzeczki lub krawędzi cyfry.
                dol, gora = ('g', 'a') if dy > 0 else ('d', 'g')
                y0 = dy-1 + (.43 if dol in cyfry[cyfra] else (-.43 if dy < 0 else .015))
                y1 = dy+1 - (.43 if gora in cyfry[cyfra] else (-.43 if dy > 0 else .015))
                kreska(x+dx, (y0+y1)/2, .86, y1-y0)
            else:
                kreska(x, dy, 3.54, .83)


def kontener(wariant, lod):
    """Zwraca jedną siatkę do współdzielenia między gniazdami. LOD −1 jest do zbliżeń."""
    lakier, wglebienie, kod = _LAKIERY[wariant]
    if lod not in (-1, 0, 1, 2):
        raise ValueError(f'Nieznany LOD kontenera {lod}')
    s = _Siatka()
    b = s.belka
    farba = _material(wariant, lakier)
    nazwa = f'TN_M03_{wariant}_' + ('detal' if lod == -1 else f'LOD{lod}')
    if lod >= 1:
        b((0, 0, 0), (54, 33, 28), farba)
        return s.zakoncz(nazwa)

    grafit = _material('odlew', '32383B', .65, .35)
    ton = _material(wariant+'_cien', wglebienie)
    znaki = (-1, 1)
    if lod == 0:
        b((0, 0, 0), (53.5, 32.5, 27.5), farba)
        for i in znaki:
            for j in znaki:
                # Słupek łączy oba odlewy, zostawiając budżet na ruchome panele burt.
                b((i*25, j*14.5, 0), (4, 4, 28), grafit)
            b((26.8, i*7, 0), (.4, 13.5, 23), ton)
            b((i*21, 0, 13.8), (2, 29, .4), ton)
        return s.zakoncz(nazwa)

    stal = _material('stal', 'B1B6B7', .79, .29)
    guma = _material('uszczelka', '12171B', .08, .68)
    biel = _material('szablon', 'F3E9CE', .08)
    sygnal = _material('odblask', 'F5BA35', .15)
    tlo, tusz = (grafit, biel) if wariant in ('miod', 'kreda') else (biel, grafit)
    b((-.4, 0, 0), (50.2, 30.6, 24.9), ton, .4)

    # Wytłoczenia trapezowe na ścianach i dachu, z załamaniem przy szwach.
    for q in range(-8, 9):
        x = q*2.7
        for j in znaki:
            r = [(-1.16, -.56*j), (1.16, -.56*j), (.68, .56*j), (-.68, .56*j)][::j]
            s.profil((x, j*15.65, 0), 2, [(-11.8, r), (11.8, r)], farba)
        r = [(-.3, -1.09), (.53, -.68), (.53, .68), (-.3, 1.09)]
        s.profil((x, 0, 12.62), 1, [(-15, r), (15, r)], farba)
    for i in znaki:
        for j in znaki:
            b((i*25.33, j*14.84, 0), (2.94, 2.96, 23), farba, .34)
            b((0, j*15.08, i*12.36), (46.6, 2.6, 2.56), farba, .27)
            b((i*25.35, 0, j*12.36), (2.62, 25.8, 2.56), farba, .27)
            for k in znaki:
                b((i*25, j*14.5, k*12.12), (4, 4, 2.36), grafit, .36)
                _naroznik(s, i*25, j*14.5, k, stal, guma)
                s.walec((i*25, j*16.46, k*12.16), .69, .08, guma, 1)
                s.walec((i*26.94, j*14.5, k*12.16), .7, .12, guma, 0)
            for z in (-8.6, 8.6):
                b((i*25.35, j*16.33, z), (1.6, .13, 1.36), sygnal)
            b((i*15.6, j*16.39, -12.38), (5, .12, .68), grafit)
            b((i*20.8, j*16.39, 12.38), (3.4, .12, .68), biel)
            b((i*18.5, j*12, -12.65), (2.76, 8, 1.66), grafit, .21)
        b((0, i*16.19, 1.65), (22, .17, 7.18), tlo, .49, 1)
        _oznaczenie(s, kod, tusz, i)
        # Kod odczytywany przy podjeździe pojemnika pod suwnicę.
        b((i*18.5, i*16.19, -7.91), (6.64, .17, 2.86), biel, .22, 1)
        for x, w in ((-2.6,.33), (-2,.25), (-1.6,.14), (-.93,.7), (-.16,.22),
                     (.31,.24), (1.09,.66), (1.73,.19), (2.36,.41), (2.77,.16)):
            b((i*(18.5+x), i*16.28, -7.91), (w, .066, 1.78), guma)

    b((0, 0, 13.25), (22, 7.18, .35), tlo, .49)
    _oznaczenie(s, kod, tusz, 0)
    for i in znaki:
        b((20.22*i, 0, 13.24), (1.43, 26, .24), tusz)
        b((18.65*i, 0, 13.24), (.49, 26, .24), tusz)
        b((0, i*11.87, 13.24), (10.4, 1.58, .24), grafit)
        for x in (-4, -2, 0, 2, 4):
            b((x, i*11.87, 13.38), (.81, 1.28, .09), sygnal)
    for q in range(-4, 5):
        b((-25.95, 2.84*q, 0), (1.14, 1.49, 22.8), farba, .17)

    # Podwójne drzwi od +X. Uszczelka, zawiasy, pionowe rygle i dźwignie.
    b((24.4, 0, 0), (.55, 27, 22.5), guma)
    for j in znaki:
        b((24.93, j*6.75, 0), (.94, 13, 21.76), farba, .29, 0)
        for z in (-8.15, -.4, 8.15):
            b((25.83, j*13.15, z), (.97, 3.02, 1.04), grafit, .14)
            s.walec((26.21, j*13.75, z), .44, 1.92, stal)
        for y in (3.14, 10.37):
            s.walec((26.02, j*y, 0), .28, 22.8, stal)
            for z in (-10.19, -4.6, 5.85, 10.19):
                b((25.98, j*y, z), (1.24, 1.63, 1.06), grafit, .16)
                s.walec((26.64, j*y, z), .19, .15, stal, 0, 6)
            b((26.44, j*(y-1.11), -3.08), (.6, 3.25, .48), stal)
            b((26.64, j*(y-1.64), -3.08), (.42, 1.32, .78), sygnal)
        b((25.47, j*6.75, 4), (.2, 4.31, 3.74), grafit)
        for z, w in ((5.09, 3.23), (4, 2.79), (3.35, 1.55)):
            b((25.58, j*(5.14+w/2), z), (.1, w, .29), biel)
    return s.zakoncz(nazwa)
