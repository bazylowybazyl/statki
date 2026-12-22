"""Pasażerowie i załoga jachtu z modeli Microsoft Rocketbox (licencja MIT, © 2020 Microsoft).

blender --background --factory-startup --python-exit-code 1 -P ludzie_modele.py -- buduj     16 postaci, dwa poziomy → `ludzie/ludzie-modele.blend`
Źródło: `.tmp/blender/supercapital-tn-sport/jacht/ludzie/zrodlo-rocketbox/` (16 plików FBX i LICENSE.md, tylko do odczytu).

Z oryginału zostaje kształt i podział na części ubrania (wyspy UV); tekstur nie ma, barwy są płaskie, a wybiera je lista
miejsc (`ludzie.json`), więc ten sam model wygląda na wielu osobach inaczej. Szkielet ma 22 kości zamiast 80 (palce i twarz
jadą z dłonią i głową), a pozy i krok to kąty kości w funkcji `poza`. Dalej niż poziom 1 rysują się proste figurki z `ludzie.py`.
Układ postaci: metry, stopy w zerze, twarz ku −Y (jak w źródle)."""
import math
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

TU = Path(__file__).resolve().parent
DANE = TU.parents[3] / '.tmp' / 'blender' / 'supercapital-tn-sport' / 'jacht' / 'ludzie'
ZRODLO, BIBLIOTEKA = DANE / 'zrodlo-rocketbox', DANE / 'ludzie-modele.blend'
TROJKATY = ((430, 85, 950), (84, 16, 250))   # poziom 0 i 1: głowa z włosami, jedna dłoń, reszta ciała
SLOTY = ('skora', 'gora', 'dol', 'wlosy', 'buty', 'akcent')         # akcent: koszula, kołnierz, mankiety, czapka
KOSCI = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {k}' for s in 'LR' for k in ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0')]

# wyjątki od reguły „część ubrania wynika z kości”: numer wyspy (od największej) → slot
SKORA, GORA, DOL, WLOSY, BUTY, AKCENT = SLOTY
WYSPY = {
    'Business_Male_02': {**dict.fromkeys((15, 16, 18, 19), AKCENT), 21: DOL, 26: DOL},
    'Chef_Female_01': {4: AKCENT, 5: AKCENT, 8: AKCENT, 14: GORA, 15: GORA},
    'Female_Adult_01': {6: AKCENT, 7: SKORA, 8: SKORA, 9: WLOSY, 10: WLOSY},
    'Female_Adult_05': {8: AKCENT, 19: AKCENT, 20: AKCENT, 16: BUTY, 17: BUTY},
    'Female_Adult_09': {**dict.fromkeys((10, 15, 16, 19, 20), AKCENT)},
    'Female_Adult_14': {16: AKCENT, 19: BUTY, 20: BUTY},
    'Female_Child_01': {6: SKORA, 7: SKORA, 11: WLOSY, 12: WLOSY},
    'Female_Party_01': {13: SKORA, 14: SKORA, 18: BUTY, 19: BUTY, 23: SKORA, **dict.fromkeys((4, 6, 9, 15, 20, 21, 30), WLOSY)},
    'Male_Adult_01': {9: SKORA, 10: SKORA},
    'Male_Adult_10': {14: AKCENT, 15: AKCENT},
    'Male_Adult_17': {4: AKCENT, 17: AKCENT},
    'Pilot_Female_01': {6: AKCENT, **dict.fromkeys((10, 14, 15, 16), DOL)},
    'Pilot_Male_01': {**dict.fromkeys((18, 21, 22, 23, 24), AKCENT), **dict.fromkeys((8, 9, 17, 19), DOL)},
    'Sports_Female_01': {1: SKORA, 10: SKORA},
}
LYSI = {'Chef_Female_01', 'Pilot_Female_01', 'Pilot_Male_01'}       # pod nakryciem głowy włosy tylko z tyłu i po bokach


# ------------------------------------------------------------------ z pliku do lekkiej siatki
def krotka(n):
    if n.startswith('Bip'):
        n = n.split(' ', 1)[-1]
    if n in KOSCI:
        return n
    if 'Finger' in n:
        return n[0] + ' Hand'
    return 'Head'


def wyspy(me):
    """Części ubrania: ściany sklejone w układzie UV, od największej (ta sama kolejność co w tabeli WYSPY)."""
    uv = me.uv_layers[0].data
    r = list(range(len(me.polygons)))

    def f(i):
        while r[i] != i:
            r[i] = r[r[i]]
            i = r[i]
        return i
    kl = {}
    for p in me.polygons:
        for li in p.loop_indices:
            k = (me.loops[li].vertex_index, p.material_index, round(uv[li].uv[0], 4), round(uv[li].uv[1], 4))
            if k in kl:
                r[f(p.index)] = f(kl[k])
            else:
                kl[k] = p.index
    gr = defaultdict(list)
    for p in me.polygons:
        gr[f(p.index)].append(p.index)
    return sorted(gr.values(), key=lambda q: -len(q))


def wczytaj(plik):
    """(V, ściany, slot ściany, waga kości n x 22, położenia kości) jednej postaci; bez wnętrza ust i rzęs."""
    import bpy
    przed = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(plik), use_image_search=False)
    nowe = [o for o in bpy.data.objects if o not in przed]
    o, ar = next(o for o in nowe if o.type == 'MESH'), next(o for o in nowe if o.type == 'ARMATURE')
    me, nazwa = o.data, plik.stem
    V = np.array([(o.matrix_world @ v.co)[:] for v in me.vertices])
    kosci = {krotka(b.name): np.array((ar.matrix_world @ b.head_local)[:]) for b in ar.data.bones if b.name.split(' ', 1)[-1] in KOSCI}
    oczy = np.mean([(ar.matrix_world @ b.head_local)[:] for b in ar.data.bones if b.name.endswith(('REye', 'LEye'))], axis=0)
    pelna = {g.index: g.name.split(' ', 1)[-1] for g in o.vertex_groups}
    wagi, glowna = np.zeros((len(V), len(KOSCI))), []
    for v in me.vertices:
        naj = max(v.groups, key=lambda q: q.weight, default=None)
        glowna.append(pelna[naj.group] if naj else 'Head')
        for g in v.groups:
            wagi[v.index, KOSCI.index(krotka(pelna[g.group]))] += g.weight
    wagi /= np.maximum(wagi.sum(1, keepdims=True), 1e-9)
    F, S = [], []
    for nr, sc in enumerate(wyspy(me)):
        mat = me.materials[me.polygons[sc[0]].material_index].name.rsplit('_', 1)[-1]
        w = sorted({i for p in sc for i in me.polygons[p].vertices})
        P = V[w]
        licz = defaultdict(int)
        for i in w:
            licz[glowna[i]] += 1
        k = max(licz, key=licz.get)
        slot = WYSPY.get(nazwa, {}).get(nr)
        if mat == 'opacity':
            if P[:, 2].max() - P[:, 2].min() < .035 and P[:, 1].min() < oczy[1]:
                continue                    # rzęsy
            slot = WLOSY
        elif slot is None and mat == 'head':
            if nr == 0:
                slot = 'twarz'
            elif k in ('REye', 'LEye'):
                slot = 'oko'
            else:
                continue                    # zęby, język, wnętrze ust
        elif slot is None:
            # nogawka sięga od kostki za kolano, choć najwięcej punktów ma przy stopie albo miednicy
            nogawka = P[:, 2].min() < .3 and P[:, 2].max() > .6 and P[:, 2].max() < 1.15
            slot = (SKORA if ('Hand' in k or 'Finger' in k) and len(sc) > 200 else DOL if nogawka else BUTY if 'Foot' in k or 'Toe' in k
                    else DOL if 'Calf' in k or 'Thigh' in k else GORA)
        for p in sc:
            f = tuple(me.polygons[p].vertices)
            s = slot
            if s == 'twarz':                # skóra głowy porośnięta włosami: nad czołem, za uszami, z tyłu
                c = V[list(f)].mean(0) - oczy
                czapka = nazwa in LYSI or nazwa == 'Male_Adult_17'
                glowy = np.mean(wagi[list(f), KOSCI.index('Head')]) > .5
                s = WLOSY if glowy and ((c[2] > (.10 if czapka else .062)) or (c[1] > .062 and c[2] > .0) or (c[1] > .10 and c[2] > -.085)) else SKORA
            elif s == 'oko':
                s = WLOSY
            F.append(f)
            S.append(s)
    for x in nowe:
        bpy.data.objects.remove(x)
    return V, F, S, wagi, kosci


def uprosc(nazwa, V, F, S, wagi, cel):
    """Siatka Blendera z grupami kości i materiałami slotów. Głowa, dłonie i reszta mają osobne budżety: w źródle same palce
    to jedna czwarta trójkątów."""
    import bmesh
    import bpy
    dl = [wagi[:, KOSCI.index(k)] for k in ('L Hand', 'R Hand')]
    gl = wagi[:, KOSCI.index('Head')] + .6 * wagi[:, KOSCI.index('Neck')]
    czesc = [1 if np.mean(dl[0][list(f)]) > .5 else 2 if np.mean(dl[1][list(f)]) > .5 else 0 if np.mean(gl[list(f)]) > .5 or s == WLOSY else 3 for f, s in zip(F, S)]
    gotowe = []
    for c, ile in enumerate((cel[0], cel[1], cel[1], cel[2])):
        nr = [k for k, q in enumerate(czesc) if q == c]
        uz = sorted({i for k in nr for i in F[k]})
        mapa = {i: k for k, i in enumerate(uz)}
        me = bpy.data.meshes.new(nazwa)
        me.from_pydata(V[uz].tolist(), [], [tuple(mapa[i] for i in F[k]) for k in nr])
        for q in SLOTY:
            me.materials.append(material(q))
        me.polygons.foreach_set('material_index', [SLOTY.index(S[k]) for k in nr])
        ob = bpy.data.objects.new(nazwa, me)
        bpy.context.scene.collection.objects.link(ob)
        gr = [ob.vertex_groups.new(name=k) for k in KOSCI]
        for k, i in enumerate(uz):
            for g in np.flatnonzero(wagi[i] > .02):
                gr[g].add([k], float(wagi[i, g]), 'REPLACE')
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.0004)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.to_mesh(me)
        bm.free()
        for _ in range(5):
            n = len(me.polygons)
            if n <= ile * 1.04:
                break
            m = ob.modifiers.new('d', 'DECIMATE')
            m.ratio = max(ile / n, .35)
            m.use_collapse_triangulate = True
            with bpy.context.temp_override(object=ob, active_object=ob):
                bpy.ops.object.modifier_apply(modifier='d')
        gotowe.append(ob)
    ob = gotowe[-1]
    with bpy.context.temp_override(active_object=ob, object=ob, selected_objects=gotowe, selected_editable_objects=gotowe):
        bpy.ops.object.join()
    ob.name = nazwa
    ob.data.polygons.foreach_set('use_smooth', [True] * len(ob.data.polygons))
    ob.data.set_sharp_from_angle(angle=math.radians(62))
    return ob


BARWY = {'skora': (.56, .33, .22), 'gora': (.56, .09, .05), 'dol': (.03, .06, .14), 'wlosy': (.05, .032, .02), 'buty': (.03, .026, .024), 'akcent': (.74, .72, .68)}


def material(slot):
    import bpy
    m = bpy.data.materials.get('człowiek ' + slot)
    if not m:
        m = bpy.data.materials.new('człowiek ' + slot)
        m.use_nodes = True
        bs = m.node_tree.nodes['Principled BSDF']
        bs.inputs['Base Color'].default_value = (*BARWY[slot], 1)
        bs.inputs['Roughness'].default_value = .8
        m.diffuse_color = (*BARWY[slot], 1)
    return m


RODZIC = {'Pelvis': None, 'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck'}
for _s in 'LR':
    RODZIC.update({f'{_s} Clavicle': 'Neck', f'{_s} UpperArm': f'{_s} Clavicle', f'{_s} Forearm': f'{_s} UpperArm', f'{_s} Hand': f'{_s} Forearm',
                   f'{_s} Thigh': 'Pelvis', f'{_s} Calf': f'{_s} Thigh', f'{_s} Foot': f'{_s} Calf', f'{_s} Toe0': f'{_s} Foot'})


# ------------------------------------------------------------------ pozy: obroty świata w stawach [stopnie]
# oś: 'x' — do przodu (dodatnie: górny koniec leci ku twarzy … kończyna do przodu), 'y' — na bok, 'z' — skręt; twarz patrzy ku −Y
def _obrot(os, kat):
    a = math.radians(kat)
    c, s = math.cos(a), math.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[os])


def macierze(kosci, poza):
    """Położenie każdej kości po ustawieniu pozy: {kość: (R 3x3, przesunięcie)} względem spoczynku. poza: {kość: [(oś, kąt), …]} od lewej do prawej."""
    M = {}
    for k in KOSCI:
        R = np.eye(3)
        for os, kat in poza.get(k, ()):
            R = _obrot(os, kat) @ R
        r = RODZIC[k]
        Rr, tr = M[r] if r else (np.eye(3), np.zeros(3))
        # obrót R zapisany w osiach spoczynku kości, potem porusza nią rodzic
        h = kosci[k]
        M[k] = (Rr @ R, tr + Rr @ (h - R @ h))
    return M


def ustaw_poze(V, wagi, kosci, poza):
    """Wierzchołki siatki po ustawieniu pozy (zwykłe ważenie kości)."""
    M = macierze(kosci, poza)
    W = np.zeros_like(V)
    for i, k in enumerate(KOSCI):
        g = wagi[:, i]
        z = g > 0
        if z.any():
            R, t = M[k]
            W[z] += g[z, None] * (V[z] @ R.T + t)
    return W


def _rece(lu, ru, lf=12, rf=12, lb=0, rb=0):
    """Ręce: ze spoczynku (45° od pionu) opuszczone, z przodu o lu / ru stopni, łokcie zgięte o lf / rf; lb / rb — odwiedzenie."""
    return {'L UpperArm': [('y', 41 - lb), ('x', -lu)], 'R UpperArm': [('y', -41 + rb), ('x', -ru)], 'L Forearm': [('x', -lf)], 'R Forearm': [('x', -rf)]}


def poza(nazwa, t=0.0, nr=0):
    """Kąty kości. nazwa: stoi, idzie, siedzi, lezy, prozni; t — faza ruchu 0…1; nr — odmiana."""
    s = math.sin(math.tau * t)
    if nazwa == 'stoi':
        p = _rece(*((2, -3, 10, 14), (26, 4, 62, 12), (30, 32, 58, 62), (2, 14, 14, 96))[nr % 4], *((0, 0), (14, 0), (4, 4), (0, 2))[nr % 4])
        p.update({'Spine1': [('z', (0, 6, 0, -5)[nr % 4])], 'Head': [('z', (8, -14, 0, 10)[nr % 4]), ('x', (0, 3, 8, 4)[nr % 4])],
                  'L Thigh': [('y', -3)], 'R Thigh': [('y', 4 if nr % 2 else 2)], 'L Calf': [('x', 2)]})
    elif nazwa == 'idzie':
        c = math.cos(math.tau * t)
        p = _rece(-20 * s, 20 * s, 16 + 10 * max(0, -s), 16 + 10 * max(0, s))
        p.update({'L Thigh': [('x', -(4 + 24 * s))], 'R Thigh': [('x', -(4 - 24 * s))], 'L Calf': [('x', 6 + 34 * max(0, c) ** 1.5)], 'R Calf': [('x', 6 + 34 * max(0, -c) ** 1.5)],
                  'L Foot': [('x', 10 * -s)], 'R Foot': [('x', 10 * s)], 'Spine': [('x', 3), ('z', 4 * s)], 'Spine2': [('z', -7 * s)], 'Head': [('z', 3 * s)]})
    elif nazwa == 'siedzi':
        p = _rece(*((22, 20, 52, 54), (30, 12, 66, 40), (44, 40, 74, 78))[nr % 3], *((2, 2), (4, 8), (0, 0))[nr % 3])
        p.update({'L Thigh': [('x', -86), ('z', 5)], 'R Thigh': [('x', -86), ('z', -5)], 'L Calf': [('x', (84, 70, 88)[nr % 3])], 'R Calf': [('x', (86, 92, 82)[nr % 3])],
                  'Spine': [('x', (-4, -10, 6)[nr % 3])], 'Head': [('x', (4, 10, 6)[nr % 3]), ('z', (6, -12, 0)[nr % 3])]})
    elif nazwa == 'lezy':                   # na leżaku: plecy podparte, nogi wyprostowane; całe ciało odchyla dopiero `postac`
        p = {**_rece(*((-6, 2, 8, 30), (-4, 150, 10, 118))[nr % 2], 8, (8, 24)[nr % 2]), 'L Thigh': [('x', -20), ('y', -2)], 'R Thigh': [('x', -20 - 22 * (nr % 2)), ('y', 2)],
             'L Calf': [('x', 2)], 'R Calf': [('x', 44 if nr % 2 else 3)], 'L Foot': [('x', 24)], 'R Foot': [('x', 20)], 'Head': [('x', 14), ('z', 14 if nr % 2 else -8)]}
    else:                                   # w próżni: bezwładne ciało, ręce i nogi w różne strony
        a = ((70, 150, 30, 20, 40, 60, -30, 46, 24, 60), (120, 40, 50, 24, 70, 34, 20, -36, 70, 20), (160, 130, 12, 26, 26, 50, -14, 16, 40, 36))[nr % 3]
        p = _rece(a[0] + 14 * s, a[1] - 12 * s, a[2], a[3], a[4], a[5])
        p.update({'L Thigh': [('x', a[6] - 8 * s), ('y', -12)], 'R Thigh': [('x', -a[7] + 8 * s), ('y', 14)], 'L Calf': [('x', a[8] + 10 * s)], 'R Calf': [('x', a[9] - 10 * s)],
                  'Spine': [('x', (-10, 14, -18)[nr % 3])], 'Spine2': [('y', (8, -10, 4)[nr % 3])], 'Head': [('x', (-16, 14, -22)[nr % 3]), ('z', 18 * (1 - nr % 3))]})
    return p


# ------------------------------------------------------------------ budowa biblioteki
def buduj():
    import json
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    spis = {}
    for plik in sorted(ZRODLO.glob('*.fbx')):
        V, F, S, wagi, kosci = wczytaj(plik)
        n = plik.stem
        ile = []
        for poziom, cel in enumerate(TROJKATY):
            ob = uprosc(f'{n} {poziom}', V, F, S, wagi, cel)
            ob['kosci'] = json.dumps({k: [round(float(q), 5) for q in kosci[k]] for k in KOSCI})
            ob['postac'], ob['poziom'] = n, poziom
            ile.append(len(ob.data.polygons))
        spis[n] = ile
        print(f'  {n}: źródło {sum(len(f) - 2 for f in F)} → {ile}')
    bpy.data.batch_remove([a for a in bpy.data.armatures if not a.users] + [i for i in bpy.data.images])
    bpy.ops.wm.save_as_mainfile(filepath=str(BIBLIOTEKA), compress=True)
    print('BIBLIOTEKA', BIBLIOTEKA.name, len(spis), 'postaci, trójkąty razem', [sum(q[i] for q in spis.values()) for i in (0, 1)])


def biblioteka():
    """{postać: [(V, F, slot ściany, wagi, kości, gładkość), poziom 1 …]} z gotowego pliku."""
    import json
    import bpy
    with bpy.data.libraries.load(str(BIBLIOTEKA)) as (a, b):
        b.objects = a.objects
    B = defaultdict(dict)
    for ob in b.objects:
        me = ob.data
        V = np.array([v.co[:] for v in me.vertices])
        wagi = np.zeros((len(V), len(KOSCI)))
        nr = {g.index: KOSCI.index(g.name) for g in ob.vertex_groups}
        for v in me.vertices:
            for g in v.groups:
                wagi[v.index, nr[g.group]] = g.weight
        wagi /= np.maximum(wagi.sum(1, keepdims=True), 1e-9)
        kosci = {k: np.array(q) for k, q in json.loads(ob['kosci']).items()}
        sl = [me.materials[p.material_index].name.split(' ')[1].split('.')[0] for p in me.polygons]
        B[ob['postac']][ob['poziom']] = (V, [tuple(p.vertices) for p in me.polygons], sl, wagi, kosci)
        bpy.data.objects.remove(ob)
    return {n: [q[i] for i in sorted(q)] for n, q in B.items()}


# ------------------------------------------------------------------ na jacht
METR = 4.0                                  # jednostki robocze na metr
ODMIANY = {'stoi': 4, 'idzie': 4, 'siedzi': 3, 'lezy': 2, 'prozni': 3}
DOROSLI = ['Female_Adult_01', 'Female_Adult_05', 'Female_Adult_09', 'Female_Adult_14', 'Female_Party_01', 'Male_Adult_01', 'Male_Adult_06', 'Male_Adult_10', 'Male_Adult_17', 'Business_Male_02']
LEKKO = ['Male_Adult_01', 'Female_Adult_01', 'Sports_Female_01']                   # przy basenach nikt nie chodzi w garniturze
DZIECI = ['Female_Child_01', 'Male_Child_01']
MUNDUR = {'gora': 'ubior_b', 'dol': 'ubior_f', 'akcent': 'ubior_a'}


def postac(model, poza_, nr=0, t=0.0):
    """Wierzchołki w układzie prostych figurek: jednostki robocze, twarz ku +X, początek pod stopami (w próżni: w środku ciała)."""
    V, F, S, wagi, kosci = model
    W = ustaw_poze(V, wagi, kosci, poza(poza_, t, nr))
    biodra = (kosci['L Thigh'] + kosci['R Thigh']) / 2
    if poza_ == 'siedzi':
        W = W - biodra + (0, 0, .53)
    elif poza_ == 'lezy':
        W = (W - biodra) @ _obrot('x', -68).T + (0, .05, .50)
    elif poza_ == 'prozni':
        W = W - W.mean(0)
    else:
        W = W - (0, 0, W[:, 2].min())
    return np.stack([-W[:, 1], W[:, 0], W[:, 2]], 1) * METR


def dobierz(c, los):
    """Kto stoi w danym miejscu: (postać, zmiany barw)."""
    m, r = c['miejsce'], los.random()
    if c['poza'] == 'prozni':               # w próżnię lecą tylko dorośli
        return los.choice(DOROSLI), {}
    if 'Mostek' in m:
        return ('Pilot_Male_01', 'Pilot_Female_01')[r < .5], MUNDUR
    if any(q in m for q in ('estaurac', 'kawiarnia', 'bar')) and c['poza'] in ('stoi', 'idzie') and r < .22:
        return 'Chef_Female_01', {'gora': 'ubior_a', 'dol': 'ubior_f', 'akcent': 'ubior_a'}
    if any(q in m for q in ('basen', 'jacuzzi', 'Apartament', 'ogród wodny')) or c['poza'] == 'lezy':
        return los.choice(LEKKO + (['Female_Child_01'] if 'Apartament' not in m and c['poza'] != 'lezy' else [])), {}
    if any(q in m for q in ('ogród', 'Galeria', 'trium', 'Teatr', 'Most widokowy')) and r > .90:
        return los.choice(DZIECI), {}
    return los.choice(DOROSLI), {}


def ustaw(miejsca, skala, kolekcja, paleta, poziom=0):
    """Ta sama lista miejsc co dla prostych figurek, postacie z biblioteki. Każda odmiana pozy to jedna wspólna siatka."""
    import random
    import bpy
    from mathutils import Matrix
    B, siatki = biblioteka(), {}
    for i, c in enumerate(miejsca):
        los = random.Random(i * 7919 + 13)
        kto, zmiany = dobierz(c, los)
        nr = los.randrange(ODMIANY[c['poza']])
        k = (kto, c['poza'], nr)
        if k not in siatki:
            _, F, S, _, _ = B[kto][poziom]
            me = bpy.data.meshes.new(f'{kto} {c["poza"]} {nr}')
            me.from_pydata((postac(B[kto][poziom], c['poza'], nr, nr / 4 if c['poza'] == 'idzie' else 0) * skala).tolist(), [], F)
            for _ in SLOTY:
                me.materials.append(None)
            me.polygons.foreach_set('material_index', [SLOTY.index(q) for q in S])
            me.polygons.foreach_set('use_smooth', [True] * len(F))
            me.set_sharp_from_angle(angle=math.radians(62))
            siatki[k] = me
        o = bpy.data.objects.new(f'Człowiek {i + 1:04d}', siatki[k])
        ub = {'skora': c['skora'], 'gora': c['ubior_a'], 'dol': c['ubior_b'], 'wlosy': c['wlosy'], 'buty': los.choice(('ubior_f', 'ubior_f', 'pien', 'ubior_a')),
              'akcent': 'ubior_a' if c['ubior_a'] != 'ubior_a' else 'ubior_e', **zmiany}
        for q, n in zip(o.material_slots, SLOTY):
            q.link = 'OBJECT'
            q.material = paleta[ub[n]]
        g = np.array(c['gora'], float)
        x = np.array([math.cos(c['kurs']), math.sin(c['kurs']), 0.0])
        x -= g * (x @ g)
        x /= np.linalg.norm(x)
        M = np.eye(4)
        M[:3, :3] = np.stack([x, np.cross(g, x), g], 1) * c['skala']
        M[:3, 3] = np.array(c['p']) * skala
        o.matrix_world = Matrix(M.tolist())
        kolekcja.objects.link(o)
    return len(miejsca), len(siatki), sum(len(m.polygons) for m in siatki.values())


if __name__ == '__main__' and '--' in sys.argv:
    sys.dont_write_bytecode = True
    co = sys.argv[sys.argv.index('--') + 1]
    if co == 'buduj':
        buduj()
