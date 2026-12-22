"""Ludzie jachtu jako osobne postacie, nie część kadłuba: lista miejsc (`ludzie.json`) i proste figurki w pięciu pozach.

Każde miejsce ma pozycję, kurs, górę, pozę, wzrost i cztery barwy (skóra, góra ubrania, dół, włosy), więc postać da się
podmienić na dokładniejszy model, ożywić albo wyrzucić w przestrzeń razem z rozerwanym kawałkiem kadłuba.
Figurki: 7,2 jednostki roboczej wzrostu, początek pod stopami, twarz ku +X. Poziom 0 to ok. 70 trójkątów, poziom 1 ok. 26.
Poza `prozni` jest dla ludzi wyrzuconych z kadłuba: początek w środku ciała."""
import json
import math

import numpy as np

SLOTY = ('skora', 'ubior_a', 'ubior_b', 'wlosy')
POZY = ('stoi', 'idzie', 'siedzi', 'lezy', 'prozni')


class _Siatka:
    def __init__(self):
        self.V, self.F, self.S = [], [], []

    def bryla(self, przekroje, slot):
        """Zamknięta bryła z przekrojów o tej samej liczbie punktów (kolejność przeciwna do zegara, patrząc z końca)."""
        n, k = len(przekroje[0]), len(self.V)
        for p in przekroje:
            self.V += [tuple(map(float, q)) for q in p]
        F = [(k + i * n + j, k + i * n + (j + 1) % n, k + (i + 1) * n + (j + 1) % n, k + (i + 1) * n + j) for i in range(len(przekroje) - 1) for j in range(n)]
        F += [tuple(k + j for j in range(n - 1, -1, -1)), tuple(k + (len(przekroje) - 1) * n + j for j in range(n))]
        self.F += F
        self.S += [slot] * len(F)

    def pal(self, a, b, r0, r1, slot, n=3):
        """Kończyna: ścięty graniastosłup między punktami."""
        a, b = np.array(a, float), np.array(b, float)
        t = (b - a) / np.linalg.norm(b - a)
        p = np.cross(t, (0, 1, 0) if abs(t[1]) < .8 else (1, 0, 0))
        p /= np.linalg.norm(p)
        q = np.cross(t, p)
        kr = lambda o, r: [o + (p * math.cos(w) + q * math.sin(w)) * r for w in np.linspace(0, math.tau, n, endpoint=False)]
        self.bryla([kr(a, r0), kr(b, r1)], slot)

    def kula(self, o, r, slot, h=1.0):
        """Ośmiościan (głowa)."""
        k = len(self.V)
        x, y, z = o
        self.V += [(x + r, y, z), (x, y + r, z), (x - r, y, z), (x, y - r, z), (x, y, z + r * h), (x, y, z - r * h)]
        F = [(j, (j + 1) % 4, 4) for j in range(4)] + [((j + 1) % 4, j, 5) for j in range(4)]
        self.F += [tuple(k + i for i in f) for f in F]
        self.S += [slot] * 8


def _tulow(s, dol, gora, slot='ubior_a', w=(.72, .86, .50), d=(.50, .50, .36)):
    """Tułów od bioder do szyi wzdłuż odcinka dol → gora: trzy przekroje po cztery punkty, szerzej w barkach."""
    a, b = np.array(dol, float), np.array(gora, float)
    t = (b - a) / np.linalg.norm(b - a)
    y = np.array([0, 1.0, 0])
    x = np.cross(y, t)
    pr = lambda q, ww, dd: [q + x * dd - y * ww, q + x * dd + y * ww, q - x * dd + y * ww, q - x * dd - y * ww]
    s.bryla([pr(a + (b - a) * k, ww, dd) for k, ww, dd in zip((0, .80, 1.0), w, d)], slot)


def _glowa(s, o, tyl=(-.16, 0, .12)):
    s.kula(o, .50, 'skora', 1.18)
    s.kula((o[0] + tyl[0], o[1] + tyl[1], o[2] + tyl[2]), .50, 'wlosy', 1.02)


def _blisko(poza):
    s = _Siatka()
    if poza in ('stoi', 'idzie'):
        k = .95 if poza == 'idzie' else .10
        for z in (-1, 1):
            s.pal((k * z, .42 * z, 0), (0, .40 * z, 3.7), .30, .46, 'ubior_b')
            s.pal((-k * z * .8 + .15, 1.22 * z, 3.5), (0, .98 * z, 5.8), .20, .28, 'ubior_a')
        _tulow(s, (0, 0, 3.5), (.03, 0, 6.15))
        _glowa(s, (.06, 0, 6.66))
    elif poza == 'siedzi':
        for z in (-1, 1):
            s.pal((-.2, .42 * z, 2.15), (1.85, .50 * z, 2.15), .46, .38, 'ubior_b')
            s.pal((1.80, .50 * z, 0), (1.75, .50 * z, 2.3), .28, .36, 'ubior_b')
            s.pal((1.2, .82 * z, 2.85), (0, .98 * z, 4.2), .20, .28, 'ubior_a')
        _tulow(s, (0, 0, 1.9), (.02, 0, 4.55))
        _glowa(s, (.10, 0, 5.08))
    elif poza == 'lezy':
        for z in (-1, 1):
            s.pal((3.3, .42 * z, 1.75), (-.4, .38 * z, 1.80), .28, .42, 'skora')
            s.pal((-.7, 1.05 * z, 1.95), (-2.6, .92 * z, 2.75), .20, .26, 'skora')
        _tulow(s, (-.2, 0, 1.90), (-2.95, 0, 2.90))
        _glowa(s, (-3.45, 0, 3.22), (-.10, 0, .14))
    else:                                   # bezwładnie w próżni: ręce i nogi odrzucone, środek ciała w początku
        for z, (kx, kz, rx, rz) in ((-1, (1.35, -2.4, 1.55, .75)), (1, (-.75, -3.1, -1.05, 1.95))):
            s.pal((kx, .95 * z, kz), (0, .40 * z, -.55), .28, .46, 'ubior_b')
            s.pal((rx, 1.95 * z, rz), (0, .95 * z, 1.55), .20, .28, 'ubior_a')
        _tulow(s, (0, 0, -.75), (.10, 0, 1.90))
        _glowa(s, (.20, 0, 2.42))
    return s


def _daleko(poza):
    """Dwa klocki i głowa: z odległości, w której człowiek ma kilka pikseli."""
    s = _Siatka()
    pr = lambda x, z, w, d: [(x + d, -w, z), (x + d, w, z), (x - d, w, z), (x - d, -w, z)]
    lez = lambda x, z, w, d: [(x, -w, z - d), (x, w, z - d), (x, w, z + d), (x, -w, z + d)]
    if poza in ('stoi', 'idzie'):
        k = .5 if poza == 'idzie' else .12
        s.bryla([pr(0, 0, .5, .3 + k), pr(0, 3.7, .75, .5)], 'ubior_b')
        s.bryla([pr(0, 3.7, 1.0, .5), pr(0, 6.1, 1.15, .45)], 'ubior_a')
        g = (0, 0, 6.72)
    elif poza == 'siedzi':
        s.bryla([lez(2.1, 1.35, .75, 1.2), lez(-.5, 2.1, .85, .45)][::-1], 'ubior_b')
        s.bryla([pr(0, 2.2, 1.0, .5), pr(0, 4.5, 1.15, .45)], 'ubior_a')
        g = (.1, 0, 5.12)
    elif poza == 'lezy':
        s.bryla([lez(-.4, 1.85, .80, .42), lez(3.3, 1.75, .62, .30)], 'skora')
        s.bryla([lez(-2.9, 2.75, 1.10, .46), lez(-.4, 1.90, .85, .50)], 'ubior_a')
        g = (-3.45, 0, 3.22)
    else:
        s.bryla([pr(-.5, -3.0, .9, .9), pr(0, -.6, .8, .5)], 'ubior_b')
        s.bryla([pr(0, -.6, .8, .5), pr(.1, 1.9, 1.5, .5)], 'ubior_a')
        g = (.2, 0, 2.45)
    k = len(s.V)                            # głowa: czworościan jasny z przodu
    s.V += [(g[0] + .52, g[1], g[2] - .3), (g[0] - .36, g[1] + .5, g[2] - .3), (g[0] - .36, g[1] - .5, g[2] - .3), (g[0], g[1], g[2] + .62)]
    s.F += [(k, k + 2, k + 1), (k, k + 1, k + 3), (k + 1, k + 2, k + 3), (k + 2, k, k + 3)]
    s.S += ['skora', 'skora', 'wlosy', 'skora']
    return s


def figurka(poza, poziom=0):
    """Wierzchołki (n x 3), ściany (krotki) i slot barwy każdej ściany."""
    s = (_daleko if poziom else _blisko)(poza)
    return np.array(s.V), s.F, s.S


def trojkaty(poza, poziom=0):
    return sum(len(f) - 2 for f in figurka(poza, poziom)[1])


def lista(miejsca, skala):
    """Miejsca w jednostkach gry, w układzie okrętu (+X dziób, +Y lewa burta, +Z góra)."""
    return [{**c, 'p': [round(q * skala, 4) for q in c['p']]} for c in miejsca]


def zapisz(plik, miejsca, skala):
    d = {'opis': 'Miejsca ludzi na jachcie: p [j. gry], kurs [rad] od +X ku +Y, gora, poza, skala wzrostu, barwy ubrań (nazwy materiałów).',
         'wzrost': 7.2 * skala, 'pozy': {p: [trojkaty(p, 0), trojkaty(p, 1)] for p in POZY}, 'ludzie': lista(miejsca, skala)}
    plik.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    return len(miejsca)


def ustaw(miejsca, skala, kolekcja, paleta, poziom=0):
    """Figurki w scenie Blendera: wspólna siatka na pozę, barwy w obiekcie."""
    import bpy
    from mathutils import Matrix
    siatki = {}
    for p in POZY:
        V, F, S = figurka(p, poziom)
        me = bpy.data.meshes.new(f'Postać {p}')
        me.from_pydata((V * skala).tolist(), [], F)
        for n in SLOTY:
            me.materials.append(None)
        me.polygons.foreach_set('material_index', [SLOTY.index(q) for q in S])
        me.update()
        siatki[p] = me
    for i, c in enumerate(miejsca):
        o = bpy.data.objects.new(f'Człowiek {i + 1:04d}', siatki[c['poza']])
        for q, n in zip(o.material_slots, SLOTY):
            q.link = 'OBJECT'
            q.material = paleta[c[n]]
        g = np.array(c['gora'], float)
        x = np.array([math.cos(c['kurs']), math.sin(c['kurs']), 0.0])
        x -= g * (x @ g)
        x /= np.linalg.norm(x)
        y = np.cross(g, x)
        M = np.eye(4)
        M[:3, :3] = np.stack([x, y, g], 1) * c['skala']
        M[:3, 3] = np.array(c['p']) * skala
        o.matrix_world = Matrix(M.tolist())
        kolekcja.objects.link(o)
    return len(miejsca)
