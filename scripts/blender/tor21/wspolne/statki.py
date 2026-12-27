# RUCH NA TORZE 21: statki innych na platformach magnetycznych i miejsce platformy Atlasa. Cztery koncepcje toru pokazują
# TEN SAM rozkład ruchu, różnią się tylko platformami, które podają.
#
#   import statki
#   UCHWYT_Z = -150                                         # najniższy punkt statku nad osią pasa bocznego
#
#   def platforma_mala(nazwa, kierunek):                    # osobna dla każdego typu statku i kierunku
#       k = statki.kadlub(nazwa, UCHWYT_Z, kierunek)        # kadłub W UKŁADZIE PLATFORMY
#       …k.lo, k.hi, k.spod(…), k.szczeka(…)…
#       return w.czesc('Platforma ' + nazwa + ' ' + str(kierunek))
#
#   def zbuduj(miejsce, baza):                              # raz na miejsce
#       statki.ruch(miejsce, platforma_mala, UCHWYT_Z)      # statki i platformy na pasach bocznych
#       statki.platforma_okretu(miejsce, platforma_duza())  # duża platforma dokładnie pod Atlasem renderowanego widoku
#
# UKŁAD PLATFORMY = układ osi pasa: dziób toru +X, kosmos +Y, góra +Z, zero na osi pasa; mieści się w |Y| ≤ 300, Z −250…+300.
# Dla Atlasa oś statku jest osią lotu: `kadlub('atlas')` nie potrzebuje wysokości, platforma duża mieści się w Z −450…+120.
#   kadlub(nazwa, uchwyt_z, kierunek)   → lo, hi (narożniki) i trzy funkcje, wszystkie w układzie platformy:
#     .spod(x, y, dx, dy)               najniższe z kadłuba nad prostokątem ±dx × ±dy (połowy poduszki), None poza kadłubem;
#     .burta(x, z, strona, dx, dz)      najdalsze y burty w prostokącie ±dx × ±dz; strona 1 = kosmos, −1 = planeta;
#     .szczeka(x, z, strona, dx, dz, szukaj)  → (x, y, nachylenie, luz): płaska szczęka przyłożona do burty bez wejścia w kadłub.
#                                       `szukaj` pozwala jej przesunąć się o tyle metrów w x tam, gdzie burta jest najrówniejsza.
#   ZASADA: dx, dy, dz to PEŁNE połowy wymiarów poduszki albo szczęki. Mniejsze wartości wpuszczają jej końce w zwężającą się burtę.
#   kierunek −1 (pas zewnętrzny): statek jest obrócony o 180°, platforma odbita w X, żeby ciężka strona została od kosmosu.
#     Do uchwytów trafia więc druga burta (fregata: −38,7 z jednej strony, +28,1 z drugiej) i `kadlub` to uwzględnia.
#   Kurier ma 63 m przy 437 m jachtu: potrzebuje własnej platformy z kołyską pod kadłubem, nie przeskalowanej z jachtu.
#   uchwyt_z i platforma_mala mogą być wartością / obiektem albo funkcją: uchwyt_z(nazwa), platforma_mala(nazwa[, kierunek]).
#
#   spod, burta, wymiary                te same powierzchnie w układzie STATKU (zero modelu), bez wysokości i kierunku.
#   okret(miejsce)                      x Atlasa w renderowanym widoku (None, gdy go nie ma); OKRETY — wszystkie jego miejsca.
#   postaw(nazwa, x, pas, kierunek)     pojedynczy statek, BEZ platformy; pod prąd z rozmyciem i smugami świateł.
#   wczytaj(nazwa, daleko)              sam obiekt-wzór.
#   kadr_platforma(), kadr_ruch()       dodatkowe widoki: render.py … widok=platforma, widok=ruch.
#
# W kontrola.py statki nie są wczytywane, a platforma Atlasa staje we wszystkich jego miejscach. Czy platformy nie wchodzą
# w kadłuby, sprawdza osobne polecenie (bez karty, ok. pół minuty, kod wyjścia 1 przy błędzie):
#   blender -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/wspolne/statki.py -- kontrola koncepcja=<nazwa>
# Modele (raz, bez karty):  … statki.py -- [nazwa …]   → .tmp/blender/tor21/baza/statki/<nazwa>.blend i <nazwa>.npz (mapy
# spodu i burt); same mapy z gotowych modeli:  … statki.py -- mapy
import inspect
import math
import random
import sys
from pathlib import Path
import numpy as np
import bpy
from mathutils import Matrix, Vector

TU = Path(__file__).resolve().parent
if str(TU) not in sys.path: sys.path.insert(0, str(TU))
sys.dont_write_bytecode = True
import baza
import materialy as M
import trasa

KAT = baza.DANE / 'statki'
SZKIELET = 'assets/statki-szkielet/{0}/{0}-plyty.glb'
# Źródło, wymiary do sprawdzenia [m] i przyciemnienie świateł. Pliki gry i scena jachtu mają okna dobrane do innej
# ekspozycji niż tutaj (biel w Słońcu = 0,8), bez tego okna są białymi plamami.
MODELE = {
    'jacht': dict(plik='.tmp/blender/supercapital-tn-sport/jacht/jacht-tn.blend', wym=(437, 175, 112)),
    'fregata': dict(plik=SZKIELET.format('fregata-tn-aquila'), wym=(167, 51, 43)),
    'niszczyciel': dict(plik=SZKIELET.format('niszczyciel-tn-aquila'), wym=(325, 134, 81)),
    'frachtowiec': dict(plik=SZKIELET.format('frachtowiec-tn'), wym=(914, 108, 213)),
    'liniowiec': dict(plik='assets/ships3d/frachtowiec-tn-s_pelny.glb', wym=(634, 107, 201)),
    'kurier': dict(plik='assets/ships3d/prom-tn_pelny.glb', wym=(63.5, 24.4, 17.8)),
    # wielki pas powrotny (`trasa/powrot.py`): frachtowiec wyżej i dwa okręty liniowe na platformach wielkości Atlasa
    'pancernik': dict(plik=SZKIELET.format('pancernik-tn-aquila'), wym=(711, 312, 240)),
    'aquila': dict(plik=SZKIELET.format('supercapital-tn'), wym=None),
}
MOC = {'okno': 2.6, 'lampaBiala': 3.5, 'lampaCzerwona': 4.0, 'lampaZielona': 3.0, 'rdzenNiebieski': 2.6, 'zar': 1.6}
MOC_JACHTU = .36


# ══ Budowa modeli ══
def _wym(o):
    v = np.empty(3 * len(o.data.vertices), np.float32); o.data.vertices.foreach_get('co', v)
    return v.reshape(-1, 3)


def _polacz(ob, nazwa):
    for o in bpy.data.objects: o.select_set(False)
    for o in ob: o.select_set(True)
    bpy.context.view_layer.objects.active = ob[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(ob) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = nazwa
    return o


def _bez_dubli(o):
    """Usuwa ściany leżące drugi raz w tym samym miejscu (pliki gry mają je w burtach, zwykle o przeciwnym zwrocie). W Cycles
    dwie takie ściany migoczą na przemian i kadłub dostaje jasne trójkąty. → liczba usuniętych."""
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); znane, zle = set(), []
    for f in b.faces:
        k = tuple(sorted(tuple(round(c * 100) for c in v.co) for v in f.verts))
        if k in znane: zle.append(f)
        else: znane.add(k)
    bmesh.ops.delete(b, geom=zle, context='FACES_ONLY'); b.to_mesh(o.data); b.free()
    return len(zle)


def _trojkaty(me):
    me.calc_loop_triangles()
    t = np.empty(3 * len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('vertices', t)
    m = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('material_index', m)
    return t.reshape(-1, 3), m


KROK_MAPY = 2.0                                      # bok komórki mapy spodu i burt [m]
KROK_PROBEK = 1.0


def _punkty(v, t, krok):
    """Punkty na trójkątach nie rzadziej niż co `krok` (wierzchołki zawsze), porcjami."""
    p = v[t]; n = np.maximum(1, np.ceil(np.linalg.norm(p - np.roll(p, 1, 1), axis=2).max(1) / krok)).astype(int)
    for k in np.unique(n):
        i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1), indexing='ij'); w = i + j <= k
        b = np.stack([k - i[w] - j[w], i[w], j[w]], 1) / k; nr = np.nonzero(n == k)[0]; por = max(1, 4_000_000 // len(b))
        for a in range(0, len(nr), por): yield np.einsum('kj,njc->nkc', b, p[nr[a:a + por]]).reshape(-1, 3), np.repeat(nr[a:a + por], len(b))


def _mapy(o, plik):
    """Mapa spodu z(x, y) i burt y(x, z) w komórkach 2 m: skrajna wartość ze wszystkiego, co w komórce jest, także z anten
    i dysz cieńszych od komórki. Po niej koncepcja ustawia uchwyty platformy."""
    v = _wym(o); t, _ = _trojkaty(o.data); lo, hi = v.min(0), v.max(0); p0 = np.floor(lo); K = KROK_MAPY
    nx, ny, nz = (np.floor((hi - p0) / K).astype(int) + 1).tolist()
    sp = np.full((nx, ny), np.inf, np.float32); bu = np.full((2, nx, nz), -np.inf, np.float32)
    for p, _ in _punkty(v, t, KROK_PROBEK):
        i, j, k = np.minimum(np.floor((p - p0) / K).astype(int), (nx - 1, ny - 1, nz - 1)).T
        np.minimum.at(sp, (i, j), p[:, 2]); np.maximum.at(bu[0], (i, k), -p[:, 1]); np.maximum.at(bu[1], (i, k), p[:, 1])
    sp[~np.isfinite(sp)] = np.nan; bu[~np.isfinite(bu)] = np.nan; bu[0] *= -1
    np.savez_compressed(plik, p0=p0, spod=sp, burta=bu, lo=lo, hi=hi)


def _materialy_glb(o):
    """Barwy plików gry: `Color` niesie ton panelu (0,5 = bez zmian), nie barwę, więc zwykłe mnożenie z importu glTF
    przyciemnia pancerz dwa razy, a po złączeniu części daje czerń (warstwa bez nazwy). Wzór jak w scenach Blendera tych
    okrętów: barwa × (1 + ton · 0,17)."""
    for m in o.data.materials:
        t = m.node_tree; m.cycles.emission_sampling = 'NONE'
        b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
        if b.inputs['Emission Strength'].default_value > 0: b.inputs['Emission Strength'].default_value = MOC.get(m.name.split('.')[0], 2.6)
        for n in t.nodes:
            if n.type == 'VERTEX_COLOR': n.layer_name = 'Color'
        we = b.inputs['Base Color']
        if not we.is_linked or m.name.startswith('naklejka'): continue
        kol = next(tuple(i.default_value) for i in we.links[0].from_node.inputs if i.enabled and i.name == 'B')
        g = M.Graf(t); ton = g.atrybut('Color').x * 2 - 1
        sila = .17
        if o.name == 'Statek liniowiec':                                     # kość jachtu; plik S ma ton rozlany po trójkątach (plamy), więc bez niego
            sila = 0
            if m.name.startswith('pancerz') and 'Ciemny' not in m.name: kol = KOSC
        g.wloz(we, (ton * sila + 1) * kol[:3])


def _material_jachtu(m):
    """Wygląd bez zmian: szumy lakieru i drewna brane ze współrzędnych okrętu, nie sceny (inaczej pływałyby po kadłubie
    w ruchu i ziarniły 100 km od początku układu), a światła przyciemnione do ekspozycji gry."""
    t = m.node_tree
    for n in list(t.nodes):
        if n.type == 'NEW_GEOMETRY' and n.outputs['Position'].is_linked:
            tc = t.nodes.new('ShaderNodeTexCoord')
            for l in list(n.outputs['Position'].links): t.links.new(tc.outputs['Object'], l.to_socket)
    b = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    m.cycles.emission_sampling = 'NONE'
    if not b: return
    s = b.inputs['Emission Strength']
    if s.is_linked:
        zr = s.links[0].from_socket; q = t.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = MOC_JACHTU
        t.links.new(zr, q.inputs[0]); t.links.new(q.outputs[0], s)
    else: s.default_value *= MOC_JACHTU


# Liniowiec pasażerski: gra wozi załogi i kolonistów na podwoziu frachtowca S (`crew_liner` w trafficHullModels.js).
# Podwozie, mostek i napęd zostają; w dwóch przęsłach zamiast kontenerów stoją moduły pasażerskie z wykończeniem jachtu.
PRZESLA_LINIOWCA = ((-121.5, -10.5), (24.5, 128.5))
KOSC = (.74, .70, .62)


def _moduly_pasazerskie(o):
    v = _wym(o); me = o.data
    lt = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', lt)
    li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
    p = np.zeros((len(lt), 3)); nr = np.repeat(np.arange(len(lt)), lt); np.add.at(p, nr, v[li]); p /= lt[:, None]
    mi = np.empty(len(lt), np.int32); me.polygons.foreach_get('material_index', mi)
    lad = np.isin(mi, [i for i, m in enumerate(me.materials) if '~ladunek' in m.name])
    usun = lad.copy()
    for a, b in PRZESLA_LINIOWCA: usun |= (p[:, 0] > a) & (p[:, 0] < b) & (p[:, 2] > -33) & (p[:, 2] < 75)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.nonzero(usun)[0]], context='FACES'); bm.to_mesh(me); bm.free()

    with bpy.data.libraries.load(str(KAT / 'jacht.blend'), link=False) as (z, do):
        do.materials = ['TN • ' + n for n in ('kosc_j', 'popiel', 'szyba_b', 'szyba', 'pokoj', 'pokoj_s', 'pokoj_c', 'antracyt', 'cieplo', 'miedz_p', 'trawa', 'woda', 'drewno_j', 'zielen', 'zielen_j', 'chrom')]
    mat = {m.name.split('• ')[1].split('.')[0]: i for i, m in enumerate(do.materials)}
    V, F, G = [], [], []
    def pudlo(x0, x1, y0, y1, z0, z1, m):
        k = len(V); V.extend((x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1))
        F.extend(tuple(k + i for i in f) for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))); G.extend([mat[m]] * 6)
    def pas(a, b, m):                                                        # powierzchnia między dwiema łamanymi
        k = len(V); V.extend(a); V.extend(b); n = len(a)
        F.extend((k + i, k + i + 1, k + n + i + 1, k + n + i) for i in range(n - 1)); G.extend([mat[m]] * (n - 1))
    los = random.Random(21)
    H, D0, N = 4.7, -30.0, 17
    def szer(i):                                                             # półszerokość pokładu: tarasy u góry, lekkie zwężenie u dołu
        return (45.0, 48.0, 49.5)[i] if i < 3 else 50.5 if i < 11 else (50.0, 49.0, 47.0, 43.0, 38.0, 32.0)[i - 11]
    def cofniecie(i): return max(0, i - 11) * 3.2                             # górne pokłady schodzą tarasami ku wręgom
    for X0, X1 in PRZESLA_LINIOWCA:
        sr = (X0 + X1) / 2
        for i in range(N):
            x0, x1 = X0 + cofniecie(i), X1 - cofniecie(i)
            z, w = D0 + i * H, szer(i); wn = max(w, szer(i - 1) if i else w)
            pudlo(x0, x1, -wn, wn, z - .55, z + .55, 'kosc_j')
            if i in (3, 11): pudlo(x0, x1, -wn - .25, wn + .25, z - .28, z + .28, 'miedz_p')
            for s in (-1, 1):
                y = lambda a: s * (w - a)
                pudlo(x0 + .6, x1 - .6, *sorted((y(2.2), y(2.45))), z + .55, z + H - .55, 'szyba_b')
                pudlo(x0 + .6, x1 - .6, *sorted((y(.25), y(.40))), z + .55, z + 1.7, 'szyba')               # balustrada
                pudlo(x0 + .6, x1 - .6, *sorted((y(.18), y(.46))), z + 1.7, z + 1.85, 'chrom')
                pudlo(x0 + .6, x1 - .6, *sorted((y(1.3), y(1.7))), z + H - .75, z + H - .55, 'cieplo')
                for a, b in ((X0 + cofniecie(i - 1) + .8, x0 - .4), (x1 + .4, X1 - cofniecie(i - 1) - .8)) if i > 11 else ():      # zieleń na tarasie
                    pudlo(a, b, *sorted((y(3), y(w * .55))), z - .1, z + .9, 'zielen')
                n = round((x1 - x0) / 6.0); dx = (x1 - x0) / n
                for j in range(n + 1):
                    x = x0 + j * dx
                    pudlo(x - .16, x + .16, *sorted((y(1.0), y(8))), z + .55, z + H - .55, 'kosc_j')
                    if j < n: pudlo(x + .2, x + dx - .2, *sorted((y(7.4), y(7.7))), z + .55, z + H - .55, los.choices(('pokoj', 'pokoj_s', 'pokoj_c', 'antracyt'), (50, 26, 8, 16))[0])
        # przeszklone atrium przez dziesięć pokładów w środku burty i łodzie ratunkowe pod nawisem
        for s in (-1, 1):
            za, zb = D0 + 1.4 * H, D0 + 12 * H; y = lambda a: s * a
            pudlo(sr - 7, sr + 7, *sorted((y(44), y(51.4))), za, zb, 'szyba_b')
            for x in (sr - 7.4, sr, sr + 7.4): pudlo(x - .5, x + .5, *sorted((y(43), y(52.2))), za - .6, zb + .6, 'miedz_p')
            for q in np.linspace(za, zb, 6): pudlo(sr - 7.8, sr + 7.8, *sorted((y(43), y(52.0))), q - .35, q + .35, 'miedz_p')
            for k in range(4): pudlo(sr - 6, sr + 6, *sorted((y(43.6), y(43.9))), za + 1 + k * (zb - za) / 4, za + (k + 1) * (zb - za) / 4 - 1, 'cieplo')
            for x in np.arange(X0 + 9, X1 - 8, 12.5):
                if abs(x - sr) < 13: continue
                q = D0 + 1.55 * H; o_ = len(V); r0 = [(-1.5, .2), (-1.1, 1.3), (0, 1.7), (1.1, 1.3), (1.5, .2), (1.0, -1.2), (0, -1.6), (-1.0, -1.2)]
                for dx_, sk in ((-4.8, .35), (-3.4, .92), (3.4, .92), (4.8, .35)): V.extend((x + dx_, s * (50.9 + a * sk), q + b * sk) for a, b in r0)
                for w_ in range(3): F.extend((o_ + w_ * 8 + i, o_ + w_ * 8 + (i + 1) % 8, o_ + w_ * 8 + 8 + (i + 1) % 8, o_ + w_ * 8 + 8 + i) for i in range(8))
                F.extend((tuple(range(o_, o_ + 8)), tuple(range(o_ + 24, o_ + 32)))); G.extend([mat['miedz_p']] * 26)
                pudlo(x - 3, x + 3, *sorted((y(49), y(52.45))), q + .25, q + .75, 'antracyt')
        # czoła modułu przy wręgach
        for zn in (0, 1):
            for i in range(N): x = (X1 - cofniecie(i)) if zn else (X0 + cofniecie(i)); pudlo(x - .5, x + .5, -szer(i) + 1, szer(i) - 1, D0 + i * H, D0 + (i + 1) * H, 'kosc_j')
        # ogród pod szklanym sklepieniem
        z = D0 + N * H; r, h = 30.0, 12.0
        pudlo(x0, x1, -34, 34, z - .6, z + .6, 'kosc_j'); pudlo(x0 + 2, x1 - 2, -r + 1.5, r - 1.5, z + .6, z + .8, 'drewno_j')
        for a, b, m in ((x0 + 6, sr - 17, 'trawa'), (sr + 17, x1 - 6, 'trawa'), (sr - 13, sr + 13, 'woda')): pudlo(a, b, -13, 13, z + .8, z + 1.1, m)
        luk = [(r * math.cos(math.pi * k / 14), z + .6 + h * math.sin(math.pi * k / 14)) for k in range(15)]
        for d in (0, .3): pas([(x0 + .5, y * (1 - d / r), q - d) for y, q in luk], [(x1 - .5, y * (1 - d / r), q - d) for y, q in luk], 'szyba')
        n = round((x1 - x0) / 9)
        for j in range(n + 1):
            x = x0 + .5 + (x1 - x0 - 1) * j / n
            for (ya, za), (yb, zb) in zip(luk, luk[1:]):
                k = len(V)
                for y, q in ((ya, za), (yb, zb)):
                    e = 1 + .55 / r
                    V.extend(((x - .35, y, q), (x + .35, y, q), (x + .35, y * e, q + .55), (x - .35, y * e, q + .55)))
                F.extend(((k, k + 4, k + 5, k + 1), (k + 1, k + 5, k + 6, k + 2), (k + 2, k + 6, k + 7, k + 3), (k + 3, k + 7, k + 4, k))); G.extend([mat['kosc_j']] * 4)
        for _ in range(26):
            x, y = los.choice(((x0 + 7, sr - 18), (sr + 18, x1 - 7))), los.uniform(-12, 12); x = los.uniform(*x); q = los.uniform(1.6, 3.0); m = los.choice(('zielen', 'zielen_j'))
            k = len(V); z1 = z + 1.1 + q * 1.5
            pr = [(math.cos(t) * q * (.82 + .3 * los.random()), math.sin(t) * q * (.82 + .3 * los.random())) for t in np.arange(7) * math.tau / 7]
            for skala, dz in ((.55, -.75), (1, -.1), (.72, .65)): V.extend((x + a * skala, y + b * skala, z1 + dz * q) for a, b in pr)
            V.append((x, y, z1 + 1.05 * q))
            for w_ in (0, 1): F.extend((k + w_ * 7 + i, k + w_ * 7 + (i + 1) % 7, k + w_ * 7 + 7 + (i + 1) % 7, k + w_ * 7 + 7 + i) for i in range(7))
            F.extend((k + 14 + i, k + 14 + (i + 1) % 7, k + 21) for i in range(7)); G.extend([mat[m]] * 21)
            pudlo(x - .2, x + .2, y - .2, y + .2, z + 1, z1 - .5 * q, 'antracyt')
    nm = bpy.data.meshes.new('Moduły'); nm.from_pydata(V, [], F)
    for m in do.materials: nm.materials.append(m)
    nm.polygons.foreach_set('material_index', G); nm.shade_flat()
    q = bpy.data.objects.new('Moduły', nm); bpy.context.scene.collection.objects.link(q)
    return _polacz([o, q], o.name)


def _buduj(nazwa):
    if nazwa == 'atlas': return _mapy(baza._atlas_wzor(), KAT / 'atlas.npz')          # sam kształt spodu i burt dla platformy dużej
    q = MODELE[nazwa]; plik = str(baza.REPO / q['plik'])
    if plik.endswith('.blend'):
        bpy.ops.wm.open_mainfile(filepath=plik)
        st = {o.name for o in bpy.data.collections['Studio'].all_objects}
        ob = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in st]
        o = _polacz(ob, 'Statek ' + nazwa)
        for m in o.data.materials: _material_jachtu(m)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=plik)
        o = _polacz([o for o in bpy.data.objects if o.type == 'MESH'], 'Statek ' + nazwa)
        print(nazwa, 'zdublowane ściany:', _bez_dubli(o), flush=True)
        _materialy_glb(o)
        if nazwa == 'liniowiec': o = _moduly_pasazerskie(o)
    v = _wym(o); d = v.max(0) - v.min(0); t, _ = _trojkaty(o.data)
    print(nazwa, 'wymiary', d.round(1), 'od', v.min(0).round(1), 'do', v.max(0).round(1), 'trójkąty', len(t), flush=True)
    assert q['wym'] is None or abs(d - np.array(q['wym'])).max() < 2, f'{nazwa}: złe wymiary {d}'
    KAT.mkdir(parents=True, exist_ok=True)
    _mapy(o, KAT / f'{nazwa}.npz')
    bpy.data.libraries.write(str(KAT / f'{nazwa}.blend'), {o}, fake_user=True, compress=True)


# ── Daleka postać jachtu: zewnętrzna skorupa i wypalony obraz tego, co widać (także przez szkło) ──
TROJKATY_DALEKO, MAPA = 58000, 2048


def _widoczne(v, t, bvh, n_kier=72, krok=1.1):
    """Trójkąty trafiane z zewnątrz równoległymi wiązkami z `n_kier` stron (szkło liczy się jako ściana)."""
    wid = np.zeros(len(t), bool); lo, hi = v.min(0), v.max(0); sr = (lo + hi) / 2; r = float(np.linalg.norm(hi - lo) / 2)
    for i in range(n_kier):
        z = 1 - (2 * i + 1) / n_kier; a = i * 2.399963; k = np.array([math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z])
        u = np.cross(k, (0, 0, 1.0) if abs(z) < .9 else (1.0, 0, 0)); u /= np.linalg.norm(u); w = np.cross(k, u)
        nar = np.array([[(hi if q >> j & 1 else lo)[j] for j in range(3)] for q in range(8)]) - sr
        (a0, a1), (b0, b1) = ((nar @ q).min() for q in (u, -u)), ((nar @ q).min() for q in (w, -w))
        for a_ in np.arange(a0, -a1, krok):
            for b_ in np.arange(b0, -b1, krok):
                h = bvh.ray_cast(Vector(sr + k * r + u * a_ + w * b_), Vector(-k))
                if h[2] is not None: wid[h[2]] = True
    return wid


def _barwy_materialow(mats):
    """Barwa, świecenie i gładkość materiału w jednej wartości (środek szumów)."""
    alb, em, gl = np.zeros((len(mats), 3)), np.zeros((len(mats), 3)), np.full(len(mats), .5)
    for i, m in enumerate(mats):
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not b: continue
        alb[i] = b.inputs['Base Color'].default_value[:3]; s = b.inputs['Emission Strength']
        nazwa = m.name.split('• ')[-1]
        moc = dict(pokoj=1.9, pokoj_s=.75, pokoj_c=1.3).get(nazwa, 0) * .82 * MOC_JACHTU if s.is_linked else s.default_value
        em[i] = np.array(b.inputs['Emission Color'].default_value[:3]) * moc; gl[i] = b.inputs['Roughness'].default_value
        if b.inputs['Metallic'].default_value > .8: alb[i] *= .75
    return alb, em, gl


def _jacht_daleki():
    """→ `jacht-daleki.blend`: do 60 tys. trójkątów. Kształt z tego, co trafiają promienie z zewnątrz; barwa, światła i normalne
    wypalone promieniami w głąb pełnego modelu, więc szwy, okna, litery i wnętrza za szkłem zostają w teksturze."""
    from mathutils.bvhtree import BVHTree
    bpy.ops.wm.read_factory_settings(use_empty=True)
    src = wczytaj('jacht'); me = src.data; v = _wym(src).astype(np.float64); t, mi = _trojkaty(me); mats = list(me.materials)
    szk = np.isin(mi, [i for i, m in enumerate(mats) if 'szyba' in m.name])
    pelny = BVHTree.FromPolygons(v.tolist(), t.tolist())
    print('wiązki…', flush=True); wid = _widoczne(v, t, pelny); print('widoczne', wid.sum(), 'z', len(t), flush=True)
    # skorupa: widoczne trójkąty bez drobiazgów (spójne kawałki poniżej 3 m i poniżej 12 m²)
    tt = t[wid]; uz, ix = np.unique(np.round(v[tt].reshape(-1, 3), 2), axis=0, return_inverse=True); f = ix.reshape(-1, 3)
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    et = np.arange(len(uz))
    while True:                                                             # spójne składowe: najmniejsza etykieta po krawędziach
        m = et[f].min(1); n = et.copy()
        for k in range(3): np.minimum.at(n, f[:, k], m)
        n = n[n]
        if (n == et).all(): break
        et = n
    kl = et[f[:, 0]]; lo, hi = np.full((len(uz), 3), 1e9), np.full((len(uz), 3), -1e9); pole = np.zeros(len(uz))
    p = uz[f]; np.minimum.at(lo, kl, p.min(1)); np.maximum.at(hi, kl, p.max(1))
    np.add.at(pole, kl, np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2)
    f = f[((hi - lo).max(1) > 3.0)[kl] & (pole > 6.0)[kl]]
    nm = bpy.data.meshes.new('skorupa'); nm.from_pydata(uz.tolist(), [], f.tolist()); nm.validate()
    o = bpy.data.objects.new('Statek jacht-daleki', nm); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.delete_loose()
    bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.05); bpy.ops.object.mode_set(mode='OBJECT')
    print('skorupa', len(nm.polygons), flush=True)
    md = o.modifiers.new('mniej', 'DECIMATE'); md.ratio = min(1, TROJKATY_DALEKO / len(nm.polygons)); md.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='mniej'); nm.shade_flat()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0006, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    print('daleki', len(nm.polygons), flush=True)
    # wypalenie: z każdego teksela promień z 1,6 m nad powierzchnią w głąb pełnego modelu, przez szkło do wnętrza
    dv = _wym(o).astype(np.float64); dt, _ = _trojkaty(nm)
    lp = np.empty(3 * len(nm.loop_triangles), np.int32); nm.loop_triangles.foreach_get('loops', lp)
    uv = np.empty(2 * len(nm.loops), np.float32); nm.uv_layers.active.uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2)[lp.reshape(-1, 3)] * MAPA
    alb, em, gl = _barwy_materialow(mats); nor = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
    ln = np.empty(3 * len(me.loops), np.float32); me.corner_normals.foreach_get('vector', ln)
    lt = np.empty(3 * len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('loops', lt); gladka = ln.reshape(-1, 3)[lt.reshape(-1, 3)].mean(1); gladka /= np.maximum(np.linalg.norm(gladka, axis=1, keepdims=True), 1e-9)
    A, E, N = np.zeros((MAPA, MAPA, 4), np.float32), np.zeros((MAPA, MAPA, 4), np.float32), np.zeros((MAPA, MAPA, 4), np.float32); N[...] = (.5, .5, 1, 0)
    ile = 0
    for i in range(len(dt)):
        q = uv[i]; x0, y0 = np.maximum(np.floor(q.min(0) - 1), 0).astype(int); x1, y1 = np.minimum(np.ceil(q.max(0) + 1), MAPA).astype(int)
        d = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
        if abs(d) < 1e-9: continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        b = ((gx - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (gy - q[0, 1])) / d; c = ((q[1, 0] - q[0, 0]) * (gy - q[0, 1]) - (gx - q[0, 0]) * (q[1, 1] - q[0, 1])) / d
        zap = 1.0 / max(math.sqrt(abs(d)), .5)                               # margines ok. 1 teksela
        w = (b > -zap) & (c > -zap) & (b + c < 1 + zap)
        P = dv[dt[i]]; n = np.cross(P[1] - P[0], P[2] - P[0]); dl = np.linalg.norm(n)
        if dl < 1e-9: continue
        n /= dl; vn = Vector(-n)
        for yy, xx in zip(*np.nonzero(w)):
            Y, X = y0 + yy, x0 + xx
            wsr = min(b[yy, xx], c[yy, xx], 1 - b[yy, xx] - c[yy, xx]) > -1e-4
            if A[Y, X, 3] > (.9 if not wsr else 1.5): continue
            pkt = P[0] + (P[1] - P[0]) * b[yy, xx] + (P[2] - P[0]) * c[yy, xx]; z = Vector(pkt + n * 1.6); szyb = 0
            h = pelny.ray_cast(z, vn, 40)
            while h[2] is not None and szk[h[2]] and szyb < 6: szyb += 1; h = pelny.ray_cast(h[0] + vn * .02, vn, 40)
            if h[2] is None: k = None; a_, e_, g_, r_ = np.array((.02, .02, .025)), np.zeros(3), n, .4
            else:
                k = h[2]; a_, e_, r_ = alb[mi[k]], em[mi[k]], gl[mi[k]]; g_ = gladka[k] if gladka[k] @ n > 0 else -gladka[k]
                if h[2] is not None and szyb: a_, e_, g_, r_ = a_ * .52, e_ * .62 + alb[mi[k]] * (.030, .023, .015), n, .12          # wnętrze: cień stropu, ciepłe lampy, połysk szyby
            A[Y, X] = (*a_, 1.0 if wsr else .5); E[Y, X] = (*e_, 1); N[Y, X] = (*(g_ * .5 + .5), r_); ile += 1
        if i % 15000 == 0: print('  wypalanie', i, ile, flush=True)
    def obraz(n, tab, pl):
        im = bpy.data.images.new(n, MAPA, MAPA, alpha=False, float_buffer=pl); im.colorspace_settings.name = 'Non-Color'
        q = tab.copy(); q[..., 3] = 1; im.pixels.foreach_set(q.ravel()); im.file_format = 'OPEN_EXR' if pl else 'PNG'; im.pack(); return im
    A[A[..., 3] == 0, :3] = KOSC; R = np.repeat(N[..., 3:], 4, 2)
    m = bpy.data.materials.new('TN • jacht daleki'); m.cycles.emission_sampling = 'NONE'; m.node_tree.nodes.clear(); g = M.Graf(m.node_tree); T = m.node_tree
    uvw = M.W(g, g.wezel('ShaderNodeUVMap').outputs[0], 'v'); tx = lambda n, a, pl=False: g.tekstura(obraz(n, a, pl), uvw)[0]
    bs = T.nodes.new('ShaderNodeBsdfPrincipled'); g.wloz(bs.inputs['Base Color'], g.pow(tx('jacht-barwa', np.sqrt(np.clip(A, 0, 1))), (2.0, 2.0, 2.0)))
    g.wloz(bs.inputs['Emission Color'], tx('jacht-swiatla', E, True)); bs.inputs['Emission Strength'].default_value = 1
    g.wloz(bs.inputs['Roughness'], tx('jacht-szorstkosc', R).x)
    nz = T.nodes.new('ShaderNodeNormalMap'); nz.space = 'OBJECT'; g.wloz(nz.inputs['Color'], tx('jacht-normalne', N)); T.links.new(nz.outputs[0], bs.inputs['Normal'])
    T.links.new(bs.outputs[0], T.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    nm.materials.clear(); nm.materials.append(m)
    bpy.data.libraries.write(str(KAT / 'jacht-daleki.blend'), {o}, fake_user=True, compress=True)

# ══ Wczytanie i ustawienie ══
PASY = {'wewnetrzny': -1550.0, 'zewnetrzny': 1550.0, 'wewnetrzny2': -2350.0, 'zewnetrzny2': 2350.0}
MIGAWKA = 1 / 120                                    # s
WZGLEDNA_POD_PRAD = 58000.0                          # m/s: 30 km/s Atlasa + 28 km/s ruchu z przeciwka
MIGAWKA_KADLUBA = 1 / 400                            # sam kadłub krócej niż światła: przy 480 m rozmycia statek ginął na jasnym torze
PROSTO = Matrix.Diagonal((1, 1, 1, 1))
WSTECZ = Matrix.Diagonal((-1, -1, 1, 1))             # statek obrócony o 180°
_MAPY = {}


def wczytaj(nazwa, daleko=False):
    """Obiekt-wzór statku (poza sceną): dziób +X, góra +Z, metry, zero w środku układu modelu. `daleko` — jacht do
    ok. 60 tys. trójkątów z wypalonym obrazem (od 2 km wygląda tak samo); pozostałe modele są lekkie i mają jedną postać."""
    if nazwa not in MODELE: raise ValueError('Statki: ' + ', '.join(MODELE))
    plik = nazwa + ('-daleki' if daleko and nazwa == 'jacht' else '')
    ob = 'Statek ' + plik
    if ob not in bpy.data.objects:
        p = KAT / f'{plik}.blend'
        if not p.exists(): raise RuntimeError(f'Brak {p} — zbuduj modele: polecenie na początku wspolne/statki.py')
        with bpy.data.libraries.load(str(p), link=False) as (_, do): do.objects = [ob]
    return bpy.data.objects[ob]


def _mapa(nazwa):
    if nazwa not in _MAPY:
        m = dict(np.load(KAT / f'{nazwa}.npz'))
        if 'p0' not in m: raise RuntimeError('Stare mapy kadłubów — uruchom: statki.py -- mapy (polecenie na początku wspolne/statki.py)')
        _MAPY[nazwa] = m
    return _MAPY[nazwa]


def _okno(os, a, d, n, p0):
    """Komórki mapy, których dotyka odcinek a ± d na osi `os`."""
    i, j = (math.floor((a + q - p0[os]) / KROK_MAPY) for q in (-d, d))
    return slice(max(0, i), max(0, min(n, j + 1)))


def _para(p): return tuple(p) if isinstance(p, (tuple, list)) else (p, p)


def wymiary(nazwa):
    """(najmniejsze x, y, z), (największe x, y, z) w układzie statku."""
    m = _mapa(nazwa); return m['lo'].tolist(), m['hi'].tolist()


def spod(nazwa, x, y, promien=6.0):
    """Najniższe z kadłuba nad prostokątem wokół (x, y) w układzie STATKU albo None, gdy nad tym miejscem nie ma kadłuba.
    `promien` — połowa boku poduszki albo para (dx, dy). W układzie platformy: `kadlub(…).spod`."""
    m = _mapa(nazwa); q = m['spod']; dx, dy = _para(promien)
    w = q[_okno(0, x, dx, q.shape[0], m['p0']), _okno(1, y, dy, q.shape[1], m['p0'])]
    return float(np.nanmin(w)) if np.isfinite(w).any() else None


def burta(nazwa, x, z, strona=1, promien=6.0):
    """Najdalsze y burty wokół (x, z) w układzie STATKU, strona 1 = +Y, −1 = −Y; None poza kadłubem. `promien` — połowa
    boku szczęki albo para (dx, dz). W układzie platformy: `kadlub(…).burta` i `.szczeka`."""
    m = _mapa(nazwa); q = m['burta'][int(strona > 0)]; dx, dz = _para(promien)
    w = q[_okno(0, x, dx, q.shape[0], m['p0']), _okno(2, z, dz, q.shape[1], m['p0'])]
    if not np.isfinite(w).any(): return None
    return float(np.nanmax(w) if strona > 0 else np.nanmin(w))


def wysokosc_osi(nazwa, uchwyt_z=None):
    """O ile podnieść statek nad oś pasa, żeby jego najniższy punkt leżał na `uchwyt_z` (None = środek bryły na osi).
    Atlas: zawsze 0, bo oś jego modelu jest osią lotu."""
    if nazwa == 'atlas': return 0.0
    if callable(uchwyt_z): uchwyt_z = uchwyt_z(nazwa)
    lo, hi = wymiary(nazwa)
    return -(lo[2] + hi[2]) / 2 if uchwyt_z is None else uchwyt_z - lo[2]


class kadlub:
    """Kadłub widziany z platformy: wszystkie współrzędne względem osi pasa, z wysokością ustawienia i kierunkiem jazdy.
    Pod prąd statek jest obrócony o 180°, a platforma odbita w X, więc w układzie platformy statek ma zamienione burty."""

    def __init__(self, nazwa, uchwyt_z=None, kierunek=1):
        self.nazwa, self.dz, self.znak = nazwa, wysokosc_osi(nazwa, uchwyt_z), 1 if kierunek > 0 else -1
        lo, hi = wymiary(nazwa); y = sorted((lo[1] * self.znak, hi[1] * self.znak))
        self.lo, self.hi = [lo[0], y[0], lo[2] + self.dz], [hi[0], y[1], hi[2] + self.dz]

    def spod(self, x, y, dx=6.0, dy=6.0):
        q = spod(self.nazwa, x, y * self.znak, (dx, dy)); return None if q is None else q + self.dz

    def burta(self, x, z, strona=1, dx=6.0, dz=6.0):
        q = burta(self.nazwa, x, z - self.dz, strona * self.znak, (dx, dz)); return None if q is None else q * self.znak

    def szczeka(self, x, z, strona, dx, dz, szukaj=0.0, skret=.30):
        """Lico płaskiej szczęki (połowa długości dx, połowa wysokości dz) przyłożone do burty: → (x, y, nachylenie dy/dx,
        największy luz między licem a burtą [m]) albo None. Lico to prosta y + nachylenie · (X − x); nigdzie nie wchodzi
        w kadłub, najwyżej go dotyka, więc odsuń ją o swój zapas. `skret` — największe nachylenie."""
        m = _mapa(self.nazwa); zn = strona * self.znak; q = m['burta'][int(zn > 0)] * zn; x0 = float(m['p0'][0]); K = KROK_MAPY
        prof = q[:, _okno(2, z - self.dz, dz, q.shape[1], m['p0'])]
        prof = np.nanmax(np.where(np.isfinite(prof), prof, -np.inf), 1) if prof.shape[1] else np.full(len(q), -np.inf)
        naj = None
        for d in np.arange(-szukaj, szukaj + .1, K) if szukaj else (0.0,):
            xs = x + d; o = _okno(0, xs, dx, len(prof), m['p0']); y = prof[o]; w = np.isfinite(y)
            if not w.any() or szukaj and w.mean() < .98: continue
            lewy = x0 + np.arange(o.start, o.stop)[w] * K - xs; y = y[w]; X = np.concatenate([lewy, lewy + K]); Y = np.concatenate([y, y])
            for n in np.linspace(-skret, skret, 25):
                a = float((Y - n * X).max()); luzy = a + n * (lewy + K / 2) - y
                e = (float(np.mean(luzy)) + abs(d) * .02, xs, a * strona, float(n) * strona, float(luzy.max()))
                if naj is None or e[0] < naj[0]: naj = e
        return naj and tuple(map(float, naj[1:]))


def _y(pas): return PASY[pas] if isinstance(pas, str) else float(pas)


def _rama(x, pas, z=0.0):
    """Pasy boczne biegną prosto na Z = −3600 przez cały ring, także tam, gdzie pas główny wspina się rampą."""
    return Matrix(trasa.rama(baza.S.miejsce, x, _y(pas), trasa.Z_TUNELU + z, 0.0).tolist())


def _ruch_pod_prad(o, macierz):
    """Rozmycie ruchu kadłuba i platformy wobec kamery lecącej z Atlasem; pełną drogę z migawki 1/120 s rysują smugi świateł.
    Klucze stoją klatkę przed i klatkę po, a migawka trwa jedną klatkę, więc d to droga w czasie migawki."""
    s = macierz.to_3x3() @ Vector((1, 0, 0)); d = s * (WZGLEDNA_POD_PRAD * MIGAWKA_KADLUBA)
    pr = bpy.context.preferences.edit; stare = pr.keyframe_new_interpolation_type; pr.keyframe_new_interpolation_type = 'LINEAR'
    p0 = o.location.copy()
    for klatka, k in ((0, -1), (2, 1)):
        o.location = p0 + d * k; o.keyframe_insert('location', frame=klatka)
    pr.keyframe_new_interpolation_type = stare; o.location = p0
    sc = bpy.context.scene; sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = 1.0; sc.render.motion_blur_position = 'CENTER'
    if sc.frame_current != 1: sc.frame_set(1)


def postaw(nazwa, x, pas='wewnetrzny', kierunek=1, uchwyt_z=None, daleko=False, rozmycie=None, platforma=None):
    """Statek w punkcie x (droga po łuku w miejscu) na pasie (nazwa z PASY albo Y), do kolekcji „Ruch”. kierunek −1 = pod prąd,
    wtedy z rozmyciem ruchu i smugami świateł (rozmycie=False wyłącza jedno i drugie). Platformy NIE stawia: robi to `ruch`,
    a tutaj `platforma` (jej wzór) dokłada tylko smugi szczeliny lewitacji i świateł czołowych."""
    o = bpy.data.objects.new(f'Ruch {nazwa} {x:.0f}', wczytaj(nazwa, daleko).data)
    baza.kolekcja_ruchu().objects.link(o)
    dz = wysokosc_osi(nazwa, uchwyt_z); m = _rama(x, pas, dz) @ (PROSTO if kierunek > 0 else WSTECZ)
    o.matrix_world = m
    if kierunek < 0 if rozmycie is None else rozmycie:
        _ruch_pod_prad(o, m)
        s = bpy.data.objects.new(f'Smugi {nazwa} {x:.0f}', _smugi(nazwa, dz, platforma))
        baza.kolekcja_ruchu().objects.link(s); s.matrix_world = _rama(x, pas) @ (WSTECZ if kierunek > 0 else PROSTO)
        s.visible_shadow = s.visible_diffuse = False
    return o


# ── Smugi świateł statku z przeciwka ──
def _material_smugi():
    m, g = M.material('Ruch · smuga')
    if g is None: return m
    b, t = g.barwa('barwa')                                                  # alfa: 0 … 1 wzdłuż smugi
    lw = g.wezel('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5
    srod = g.pow(1 - M.W(g, lw.outputs['Facing'], 'f'), 1.6)
    konce = g.smooth(0, .16, t) * (1 - g.smooth(.84, 1, t))
    d = m.node_tree
    e, tr, ad = d.nodes.new('ShaderNodeEmission'), d.nodes.new('ShaderNodeBsdfTransparent'), d.nodes.new('ShaderNodeAddShader')
    g.wloz(e.inputs[0], b * (srod * konce))
    d.links.new(e.outputs[0], ad.inputs[0]); d.links.new(tr.outputs[0], ad.inputs[1])
    d.links.new(ad.outputs[0], d.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return m


def _smugi(nazwa, z_osi, platforma):
    """Smugi w układzie pasa: każde światło rozciągnięte na drogę przebytą w czasie migawki (ok. 480 m)."""
    klucz = f'Smugi {nazwa} {platforma.name if platforma else "bez platformy"}'
    if klucz in bpy.data.meshes: return bpy.data.meshes[klucz]
    lo, hi = wymiary(nazwa); dl = WZGLEDNA_POD_PRAD * MIGAWKA; h = hi[2] - lo[2]; g = min(1.0, .45 + (hi[0] - lo[0]) / 700)
    k = kadlub(nazwa, z_osi + lo[2], -1)                                     # w układzie platformy, x statku bez zmian; w pasie dziób w −X
    y = lambda x, z, s: k.burta(x, z, s) or (k.hi if s > 0 else k.lo)[1] * .5
    zs = z_osi + lo[2] + h * .45
    zr = []                                                                  # (x środka, y, z, promień, barwa)
    for s in (-1, 1):
        zr.append((-hi[0] * .80, y(hi[0] * .80, zs, s) * .8, zs, 5.5, (13.0, 15.0, 17.5)))                   # reflektory dziobowe
        zr.append((-lo[0] * .78, y(lo[0] * .78, zs, s), zs + 6, 6.0, (15.0, .75, .26)))                      # pozycyjne przy rufie
        for a, b, r, m in ((.42, .58, 7.0, 1.0), (.10, .40, 9.0, .8), (-.25, .62, 7.0, .9), (-.50, .46, 6.0, .7)):       # rzędy okien
            x = (hi[0] if a > 0 else -lo[0]) * a; q = z_osi + lo[2] + h * b
            zr.append((-x, y(x, q, s) * 1.02, q, r, (6.6 * m, 3.7 * m, 1.55 * m)))
    if platforma:
        q = np.array(platforma.bound_box); px, py, pz = np.abs(q[:, 0]).max(), np.abs(q[:, 1]).max(), q[:, 2].min()
        for s in (-1, 1):
            zr.append((0, s * py * .86, pz + 10, 9.0, (.9, 6.5, 8.5)))                                      # szczelina lewitacji
            zr.append((-px * .9, s * py * .86, pz + 34, 4.5, (10.0, 11.5, 13.5)))                            # światła czołowe platformy
    zr = [(x, yy, z, r * g, b) for x, yy, z, r, b in zr]
    v, f, a = [], [], []; N, P = 10, 14
    for x, yy, z, r, b in zr:
        o = len(v)
        for i in range(P + 1):
            t = i / P; rr = r * min(1, .35 + 5 * min(t, 1 - t))
            for j in range(N):
                w = 2 * math.pi * j / N; v.append((x + (t - .5) * dl, yy + rr * math.cos(w), z + rr * math.sin(w))); a.append((*b, t))
        f += [q for i in range(P) for j in range(N) for A, B in [(o + i * N + j, o + i * N + (j + 1) % N)] for q in ((A, B, B + N), (A, B + N, A + N))]
    me = baza.siatka(klucz, np.array(v), np.array(f).ravel(), [('barwa', 'FLOAT_COLOR', np.array(a))], _material_smugi(), plaskie=False)
    me.shade_smooth()
    return me


# ══ Miejsce Atlasa ══
def _x_okretu(k):
    """x (droga po łuku) Atlasa z opisu widoku albo None."""
    if k.get('okret') is None: return None
    p = np.array(k['okret'], float)[:3, 3]
    if abs(math.hypot(p[0], trasa.R_RINGU + p[1]) - trasa.R_RINGU) > 30: return None      # okręt na obwodzie, poza osią ringu: jego platformę stawia `wiraz.py`
    return round(trasa.R_RINGU * math.atan2(p[0], trasa.R_RINGU + p[1]), 3)


def _miejsca_okretu():
    wyn = {m: [] for m in trasa.MIEJSCA}
    for n in trasa.WIDOKI + trasa.WIDOKI_DODATKOWE:
        k = trasa.widok(n); x = _x_okretu(k)
        if x is not None and x not in wyn[k['miejsce']]: wyn[k['miejsce']].append(x)
    return {m: tuple(q) for m, q in wyn.items()}


OKRETY = _miejsca_okretu()                           # wszystkie położenia Atlasa w widokach z trasa.py, wprost z nich


def _bez_statkow():
    """kontrola.py albo własne polecenie `kontrola`: liczą się same platformy, we wszystkich miejscach Atlasa."""
    return any(a.endswith('kontrola.py') or a == 'kontrola' for a in sys.argv)


def _widok():
    """Opis renderowanego widoku (trasa.py albo kadr_<nazwa> z modułu) i jego nazwa; poza renderem (None, None)."""
    if baza.S.kadr: return baza.S.kadr
    n = next((a[6:] for a in sys.argv if a.startswith('widok=')), None) or baza.S.zywe
    if not n: return None, None
    if n in trasa.WIDOKI + trasa.WIDOKI_DODATKOWE: return trasa.widok(n), n
    for m in ('statki', 'przyroda'):
        f = getattr(sys.modules.get(m), 'kadr_' + n, None)
        if f: return f(), n
    return None, None


def okret(miejsce):
    """x Atlasa w renderowanym widoku; None, gdy widok jest z innego miejsca albo nie ma w nim okrętu."""
    k, _ = _widok()
    return _x_okretu(k) if k and k['miejsce'] == miejsce else None


def platforma_okretu(miejsce, platforma_duza):
    """Platforma duża (obiekt z `warsztat.czesc` w układzie osi lotu) pod Atlasem renderowanego widoku, z pochyleniem rampy.
    Pustych nie zostawia; w kontroli staje we wszystkich miejscach Atlasa. → lista x, w których stoi."""
    platforma_duza['rodzaj'] = 'platforma'; platforma_duza['rozmiar'] = 'duza'
    if _bez_statkow(): xs = list(OKRETY[miejsce])
    else: x = okret(miejsce); xs = [] if x is None else [x]
    _zanotuj(platforma_duza, 'atlas', None, 1)
    if xs: baza.postaw(platforma_duza, [(x, 0, 0) for x in xs])
    if xs and _widok()[1] == 'platforma': _swiatlo_kadru_platforma()
    return xs


# ══ Rozkład ruchu ══
# Przy każdym z tych miejsc Atlasa stoi ten sam układ sąsiadów, resztę daje stałe ziarno.
_xk = lambda *n: tuple(trasa.KADRY_TRASY[q][1] for q in n)
SASIEDZTWO = {'przedmiescie': _xk('tor_grzbiet', 'przejscie_miasto'), 'fabryka': _xk('tor_fabryka', 'przejscie_fabryka', 'przejscie_pustka'), 'podejscie': _xk('tor_akwedukt', 'przejscie_akwedukt'), 'tunel_b': _xk('tunel_szybki'),
              'koniec_a': (trasa.OKRET_START,), 'odkryty': (0.0,), 'czolo_b': (trasa.OKRET_CZOLO, -9000.0), 'centrum': (trasa.OKRET_TUNEL, trasa.OKRET_WYLOT)}
ZASIEG = {'przedmiescie': (-38000, 160000), 'fabryka': (-135000, 160000), 'podejscie': (-135000, 102000), 'tunel_b': (-12000, 51000), 'koniec_a': (-24000, 120000), 'odkryty': (-70000, 160000), 'czolo_b': (-125000, 45000), 'centrum': (-75000, 45000)}
# Wewnętrzny (z lotem): Atlas mija jacht, drugi ma przed sobą, dalej liniowiec i kurier. Zewnętrzny: jeden statek w błysku obok, okręt dalej.
BLISKO_WEWN = ((350, 'jacht'), (3900, 'jacht'), (9400, 'liniowiec'), (14200, 'kurier'), (19500, 'jacht'))
BLISKO_ZEWN = ((2600, 'jacht'), (15500, 'okręt'))
# W koniec_a pasy wychodzą z portali dopiero za krawędzią miasta, 2,9 km przed okrętem.
PRZESUNIECIE = {'koniec_a': 3700}
OKRET_WOJENNY = {'przedmiescie': 'niszczyciel', 'fabryka': 'fregata', 'podejscie': 'niszczyciel', 'tunel_b': 'fregata', 'koniec_a': 'fregata', 'odkryty': 'niszczyciel', 'czolo_b': 'fregata', 'centrum': 'niszczyciel'}      # jeden na miejsce
NAJWYZEJ_POD_RZAD = dict(jacht=2, liniowiec=1, kurier=1)


def _nastepny(los, sklad, poprzednie):
    """Typ kolejnego statku; `poprzednie` — nazwy od najbliższego. Dwa liniowce ani trzy jachty nie jadą jeden za drugim."""
    dobre = [n for n in sklad if poprzednie[:NAJWYZEJ_POD_RZAD[n]] != [n] * NAJWYZEJ_POD_RZAD[n]]
    return los.choice(dobre)


def rozklad(miejsce):
    """Stały rozkład miejsca: lista (nazwa, x, pas, kierunek). Średnio co ok. 15 km z lotem i co ok. 30 km pod prąd; przy okręcie
    gęściej (od 3,5 km), dalej rzadziej."""
    x0, x1 = ZASIEG[miejsce]; los = random.Random('tor21 ' + miejsce); wyn = []
    for pas, kier, blisko, odstep, sklad in (('wewnetrzny', 1, BLISKO_WEWN, (15000, 26000), ('jacht',) * 6 + ('liniowiec',) * 3 + ('kurier',)),
                                             ('zewnetrzny', -1, BLISKO_ZEWN, (26000, 42000), ('jacht',) * 5 + ('liniowiec',) * 3)):
        zajete = []
        for x in SASIEDZTWO[miejsce][:1]: zajete += [(x + PRZESUNIECIE.get(miejsce, 0) + dx, n) for dx, n in blisko]
        for x in SASIEDZTWO[miejsce][1:]:                                    # drugi okręt miejsca: tylko sąsiedzi, którzy się mieszczą
            zajete += [(x + dx, n) for dx, n in blisko[:2] if n != 'okręt' and all(abs(x + dx - z) > 2400 for z, _ in zajete)]
        zajete.sort(); x = zajete[0][0]
        while (x := x - los.uniform(*odstep)) > x0: zajete.insert(0, (x, _nastepny(los, sklad, [n for _, n in zajete[:2]])))
        x = zajete[-1][0]
        while (x := x + los.uniform(*odstep)) < x1: zajete.append((x, _nastepny(los, sklad, [n for _, n in zajete[:-3:-1]])))
        wyn += [(OKRET_WOJENNY[miejsce] if n == 'okręt' else n, float(z), pas, kier) for z, n in zajete]
    return wyn


def _w_skrajni(nazwa, uchwyt_z, kierunek):
    """Statek poza skrajnią pasa bocznego to błąd koncepcji (złe uchwyt_z), a kontrola.py statków nie wczytuje."""
    k = kadlub(nazwa, uchwyt_z, kierunek); q = trasa.SKRAJNIA_PASA; y = max(-k.lo[1], k.hi[1])
    if y > q['y'] or k.lo[2] < q['dol'] or k.hi[2] > q['gora']:
        raise ValueError(f"{nazwa}: przy uchwyt_z = {uchwyt_z} zajmuje Z {k.lo[2]:.0f}…{k.hi[2]:.0f} i |Y| do {y:.0f}, skrajnia pasa to Z {q['dol']:.0f}…{q['gora']:.0f}, |Y| ≤ {q['y']:.0f}")


def ruch(miejsce, platforma_mala, uchwyt_z, tylko_platformy=None):
    """Cały ruch miejsca: statki do kolekcji „Ruch”, platformy koncepcji do „Koncepcja” (liczy je kontrola skrajni).
    W kontroli statki nie są wczytywane (`tylko_platformy`)."""
    if tylko_platformy is None: tylko_platformy = _bez_statkow()
    dwa = callable(platforma_mala) and len(inspect.signature(platforma_mala).parameters) > 1
    pod, gotowe = {}, {}                                                     # (platforma, kierunek) → ramy: jeden obiekt z punktami na rodzaj
    for nazwa, x, pas, kier in rozklad(miejsce):
        uz = uchwyt_z(nazwa) if callable(uchwyt_z) else uchwyt_z
        if (nazwa, kier) not in gotowe:
            pl = (platforma_mala(nazwa, kier) if dwa else platforma_mala(nazwa)) if callable(platforma_mala) else platforma_mala
            _w_skrajni(nazwa, uz, kier); gotowe[nazwa, kier] = pl
            if pl: pl['rodzaj'] = 'platforma'; pl['rozmiar'] = 'mala'; _zanotuj(pl, nazwa, uz, kier)       # kontrola: wymiary i budżet małej platformy
        pl = gotowe[nazwa, kier]
        if pl: pod.setdefault((pl.name, kier), (pl, []))[1].append(_rama(x, pas))
        if tylko_platformy: continue
        bliski = min(abs(x - q) for q in OKRETY[miejsce]) < 12000
        postaw(nazwa, x, pas, kier, uz, daleko=not bliski, platforma=pl)
    wz = baza._kolekcja('Wzory')
    for (n, kier), (pl, ramy) in pod.items():
        if n not in wz.objects: wz.objects.link(pl)
        o = baza.instancje(f'{n} · ruch' + (' pod prąd' if kier < 0 else ''), pl, np.array([m.translation[:] for m in ramy]), np.array([tuple(m.to_quaternion()) for m in ramy]),
                           np.array([(kier, 1, 1)] * len(ramy)), None, baza.kolekcja_koncepcji())
        if kier < 0: _ruch_pod_prad(o, Matrix.Diagonal((-1, 1, 1, 1)))


# ══ Czy platforma nie wchodzi w kadłub ══
LUZ_UCHWYTU = .3                                     # m: płyciej = dotyk poduszki
_UZYTE, _DRZEWA, _SPRAWDZONE = {}, {}, {}


def _zanotuj(platforma, nazwa, uchwyt_z, kierunek):
    if _UZYTE.get('miejsce') != baza.S.miejsce: _UZYTE.clear(); _UZYTE.update(miejsce=baza.S.miejsce, pary={})
    _UZYTE['pary'][platforma.name, nazwa, kierunek] = (platforma, uchwyt_z)


def przenikanie(platforma, nazwa, uchwyt_z=None, kierunek=1):
    """Jak głęboko platforma wchodzi w pełny kadłub: (głębokość [m], punkt w układzie platformy) albo (0, None).
    Głębokość = droga od najbliższej strony (z boków i z dołu) do punktu platformy leżącego pod poszyciem."""
    from mathutils.bvhtree import BVHTree
    if nazwa not in _DRZEWA:
        jest = {o.name for o in bpy.data.objects}; o = baza._atlas_wzor() if nazwa == 'atlas' else wczytaj(nazwa)
        v = _wym(o); _DRZEWA[nazwa] = (BVHTree.FromPolygons(v.tolist(), _trojkaty(o.data)[0].tolist()), v.min(0), v.max(0))
        if o.name not in jest: bpy.data.objects.remove(o)
    b, lo, hi = _DRZEWA[nazwa]; k = kadlub(nazwa, uchwyt_z, kierunek)
    p = _wym(platforma) * (1, k.znak, 1) - (0, 0, k.dz); t, _ = _trojkaty(platforma.data)       # platforma w układzie statku
    if not b.overlap(BVHTree.FromPolygons(p.tolist(), t.tolist())): return 0.0, None
    naj, gdzie = 0.0, None; q = np.concatenate([np.unique(w[((w > lo) & (w < hi)).all(1)].round(1), axis=0) for w, _ in _punkty(p, t, 1.0)] or [np.zeros((0, 3))])
    for w in q:
        g = 1e9
        for d in ((0, 1, 0), (0, -1, 0), (0, 0, -1)):
            h = b.ray_cast(Vector(w) + Vector(d) * 900, -Vector(d), 900)
            if h[0] is None: g = 0; break
            g = min(g, 900 - h[3])
            if g <= naj: break
        if g > naj: naj, gdzie = g, w
    return naj, None if gdzie is None else (np.array(gdzie) * (1, k.znak, 1) + (0, 0, k.dz)).round(1).tolist()


def sprawdz_uchwyty(wypisz=False):
    """Platformy postawione w tym miejscu przez `ruch` i `platforma_okretu` wobec ich kadłubów → lista błędów (tekst)."""
    bledy = []
    for (pl, nazwa, kier), (o, uz) in _UZYTE.get('pary', {}).items():
        klucz = (nazwa, uz, kier, _wym(o).tobytes())
        if klucz not in _SPRAWDZONE:
            _SPRAWDZONE[klucz] = g, p = przenikanie(o, nazwa, uz, kier)
            if wypisz: print(f"  {pl:44} {nazwa:12} {'z lotem ' if kier > 0 else 'pod prąd'}  " + (f'w kadłubie do {g:.1f} m w {p}' if g else 'nie dotyka kadłuba'), flush=True)
            if g > LUZ_UCHWYTU: bledy.append(f"„{pl}” wchodzi w kadłub ({nazwa}, {'z lotem' if kier > 0 else 'pod prąd'}) na {g:.1f} m w x {p[0]:.0f}, y {p[1]:.0f}, z {p[2]:.0f} układu platformy")
    return bledy


def kontrola(koncepcja):
    """Polecenie `kontrola koncepcja=…`: platformy wobec kadłubów we wszystkich miejscach. → liczba błędów."""
    import importlib.util
    p = TU.parent / 'koncepcje' / koncepcja / 'koncepcja.py'; sys.path.insert(0, str(p.parent)); bledy = []
    for miejsce in trasa.MIEJSCA:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for q in ('warsztat', 'koncepcja'): sys.modules.pop(q, None)
        baza.przygotuj(miejsce); _UZYTE.clear()
        spec = importlib.util.spec_from_file_location('koncepcja', p); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
        if miejsce not in getattr(m, 'MIEJSCA', trasa.MIEJSCA_BAZOWE): continue
        m.zbuduj(miejsce, baza); print(miejsce, flush=True); bledy += sprawdz_uchwyty(True)
        if not any(n == 'atlas' for _, n, _ in _UZYTE.get('pary', {})): bledy.append(f'{miejsce}: platforma Atlasa nie stoi przez statki.platforma_okretu, więc nie jest sprawdzona')
    print(f'══ UCHWYTY „{koncepcja}”: ' + (f'{len(bledy)} BŁĘDÓW' if bledy else 'PRZESZŁY'))
    for q in bledy: print('  BŁĄD', q)
    return len(bledy)


# ══ Dodatkowe kadry ══
def kadr_platforma():
    """Trzy czwarte od przodu, z wysokości platformy pod kadłubem, od strony kosmosu; za dziobem jacht na sąsiednim pasie,
    planeta w tle. Oko stoi w pustej skrajni pasa głównego, więc konstrukcja żadnej koncepcji go nie zasłoni. Światło
    zdjęciowe tego kadru zapala `platforma_okretu`."""
    z = trasa.Z_TUNELU
    return dict(miejsce='odkryty', okret=trasa.rama('odkryty', 0.0),
                **trasa.z_punktu(trasa.punkt(1720, 940, z - 330), trasa.punkt(235, -390, z - 60), 33))


def _swiatlo_kadru_platforma():
    """Słońce stoi za rufą i nad okrętem, więc dziób, burta i spód od strony oka są w cieniu, a pancerz Atlasa jest w grze
    ciemny (barwa × „Color”, średnio 0,5 — tak samo liczy `partia.js`). Barwy zostają: duże, miękkie lampy świecą tylko na
    okręt, mocniej niż na jasną platformę, i odbijają się w płytach."""
    kol = baza._kolekcja('Światło zdjęciowe'); z = trasa.Z_TUNELU
    for (x, y, h), (cx, cy, ch), rozm, jasn, barwa in (((2600, 900, 900), (450, 60, 20), (1800, 700), 16.0, (1.0, .95, .88)),
                                                      ((500, 2300, 250), (0, 100, -10), (2600, 500), 13.0, (1.0, .96, .90)),
                                                      ((900, 900, -1300), (0, 0, -110), (2400, 900), 7.0, (.80, .90, 1.0))):
        l = bpy.data.lights.new('Kadr platformy', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = rozm; l.color = barwa
        l.energy = math.pi * rozm[0] * rozm[1] * jasn
        o = bpy.data.objects.new('Kadr platformy', l); kol.objects.link(o); p, c = (Vector(trasa.punkt(*q)) for q in ((x, y, z + h), (cx, cy, z + ch)))
        o.location = p; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (c - p).to_track_quat('-Z', 'Y')
        o.visible_camera = False; o.light_linking.receiver_collection = baza._kolekcja('Atlas')


def kadr_ruch():
    """Wysokość burty Atlasa, jego bok z lewej, jacht w połowie wyprzedzania z prawej, planeta za nim."""
    z = trasa.Z_TUNELU
    return dict(miejsce='odkryty', okret=trasa.rama('odkryty', 0.0),
                **trasa.z_punktu(trasa.punkt(-1050, -800, z + 105), trasa.punkt(150, -845, z - 25), 48))


KADRY = {'platforma': kadr_platforma, 'ruch': kadr_ruch}


if __name__ == '__main__':
    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if arg[:1] == ['kontrola']:
        import statki                                                        # ten sam moduł, który importuje koncepcja
        if statki.kontrola(next(a[10:] for a in arg if a.startswith('koncepcja='))): sys.exit(1)
    elif arg == ['mapy']:
        for n in [*MODELE, 'atlas']: bpy.ops.wm.read_factory_settings(use_empty=True); _mapy(baza._atlas_wzor() if n == 'atlas' else wczytaj(n), KAT / f'{n}.npz'); print('mapa', n, flush=True)
    else:
        from blokada import MiejsceBudowy
        with MiejsceBudowy():
            for n in arg or [*MODELE, 'atlas', 'jacht-daleki']: _jacht_daleki() if n == 'jacht-daleki' else _buduj(n)
