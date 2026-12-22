"""Planeta w tle ujęć: kula z map gry z własnym terminatorem, poświatą i (Saturn) pierścieniami. Należy do studia, nie do modelu.

Mapy tylko czyta (public/assets/planety/solar), zmniejszone kopie leżą w .tmp/blender/supercapital-tn-sport/jacht/tlo.
Światło liczą same materiały z kierunku słońca ujęcia, więc lampy studia planety nie dotyczą."""
from math import cos, pi, radians, sin, sqrt, tan
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

import materialy

nd, M, mix = materialy.wezel, materialy.mat, materialy.mieszaj
KAT = Path(__file__).resolve().parents[4]
MAPY = KAT / 'public' / 'assets' / 'planety' / 'solar'
TLO = KAT / '.tmp' / 'blender' / 'supercapital-tn-sport' / 'jacht' / 'tlo'
ODL = 6000.0                                # odległość środka od kamery; rozmiar na ekranie daje promień kątowy
OTOCZKA = 1.016
PIERSCIEN = (1.236, 2.326)                  # wewnętrzny i zewnętrzny promień pierścieni w promieniach planety
CIALA = {
    'saturn': dict(barwa='saturn/saturn_hf_color.jpg', pierscien='saturn/rings_alpha.png', splaszcz=.90, mgla=(1.0, .86, .62), sila_mgly=.40, otoczka=(1.0, .80, .52), sila_otoczki=.22, moc=1.9),
    'ziemia': dict(barwa='earth/earth_hf_color.jpg', chmury='earth/earth_clouds.jpg', noc='earth/earth_hf_night.jpg', splaszcz=1.0, mgla=(.34, .60, 1.0), sila_mgly=.85, otoczka=(.16, .42, 1.0),
                   sila_otoczki=.95, moc=2.3),
    'jowisz': dict(barwa='jupiter/jupiter_cassini_color.jpg', splaszcz=.935, mgla=(.95, .86, .74), sila_mgly=.35, otoczka=(.9, .78, .62), sila_otoczki=.18, moc=2.0),
}
_c = {}


def _mapa(plik, barwa, roz=(4096, 2048)):
    TLO.mkdir(parents=True, exist_ok=True)
    cel = TLO / Path(plik).name
    if not cel.exists():
        im = bpy.data.images.load(str(MAPY / plik))
        im.scale(*roz)
        im.filepath_raw, im.file_format = str(cel), 'PNG' if cel.suffix == '.png' else 'JPEG'
        im.save()
        bpy.data.images.remove(im)
    im = bpy.data.images.load(str(cel))
    im.colorspace_settings.name = 'sRGB' if barwa else 'Non-Color'
    return im


def _obiekt(nazwa, V, F, ma, kol):
    me = bpy.data.meshes.new(nazwa)
    me.from_pydata(np.asarray(V).tolist(), [], F)
    me.polygons.foreach_set('use_smooth', [True] * len(F))
    me.materials.append(ma)
    ob = bpy.data.objects.new(nazwa, me)
    ob.visible_shadow = ob.visible_diffuse = False
    ob.hide_render = True
    kol.objects.link(ob)
    return ob


def _siatka_kuli(n=160):
    m = n // 2
    a, b = np.linspace(0, 2 * pi, n, endpoint=False), np.linspace(-pi / 2, pi / 2, m + 1)[1:-1]
    V = np.stack([np.outer(np.cos(b), np.cos(a)).ravel(), np.outer(np.cos(b), np.sin(a)).ravel(), np.repeat(np.sin(b), n)], 1)
    V = np.concatenate([V, [(0, 0, -1), (0, 0, 1)]])
    F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 2) for j in range(n)]
    return V, F + [((j + 1) % n, j, len(V) - 2) for j in range(n)] + [((m - 2) * n + j, (m - 2) * n + (j + 1) % n, len(V) - 1) for j in range(n)]


def _material(nazwa):
    ma = bpy.data.materials.new('Studio • ' + nazwa)
    ma.use_nodes = True
    ma.node_tree.nodes.clear()
    return ma, ma.node_tree


def _vm(nt, op, a, b=None, wyj=0):
    return nd(nt, 'VectorMath', {0: a, **({} if b is None else {1: b})}, operation=op).outputs[wyj]


def _pol(nt, x, a, b, c=0.0, d=1.0):
    return nd(nt, 'MapRange', {0: x, 1: a, 2: b, 3: c, 4: d}).outputs[0]


def _slonce(nt, c):
    """Kierunek słońca w układzie planety; wartość wpisuje `ustaw`."""
    v = nd(nt, 'CombineXYZ')
    c['slonce'].append(v)
    return v.outputs[0]


def _pierscien_u(nt, r):
    k = nd(nt, 'CombineXYZ', {0: _pol(nt, r, PIERSCIEN[0], PIERSCIEN[1]), 1: .5})
    return k.outputs[0]


def zbuduj(cialo, kol):
    o = CIALA[cialo]
    c = _c[cialo] = {'slonce': [], 'splaszcz': o['splaszcz']}
    V, F = _siatka_kuli()
    # powierzchnia
    ma, nt = _material(cialo)
    p = nd(nt, 'TexCoord').outputs['Object']
    s = _slonce(nt, c)
    k = _vm(nt, 'MULTIPLY', p, (1, -1, 1))                      # mapa otoczenia patrzy od środka, stąd odbicie w y

    def mapa(plik, barwa):
        return nd(nt, 'TexEnvironment', {'Vector': k}, image=_mapa(plik, barwa), interpolation='Cubic').outputs[0]
    l = _vm(nt, 'DOT_PRODUCT', p, s, 'Value')
    dzien = M(nt, 'POWER', _pol(nt, l, -.03, 1.0), .85)
    pow_ = mapa(o['barwa'], True)
    if 'chmury' in o:
        ch = _pol(nt, mapa(o['chmury'], False), .10, .80, 0.0, .96)
        pow_ = mix(nt, ch, pow_, (.86, .90, .96))
    if 'pierscien' in o:                                        # cień pierścieni: promień ku słońcu przecina płaszczyznę równika
        xyz, sx = nd(nt, 'SeparateXYZ', {0: p}), nd(nt, 'SeparateXYZ', {0: s})
        t = M(nt, 'DIVIDE', M(nt, 'MULTIPLY', xyz.outputs[2], -1.0), sx.outputs[2])
        q = _vm(nt, 'LENGTH', _vm(nt, 'ADD', p, nd(nt, 'VectorMath', {0: s, 'Scale': t}, operation='SCALE').outputs[0]), None, 'Value')
        a = nd(nt, 'TexImage', {'Vector': _pierscien_u(nt, q)}, image=_mapa(o['pierscien'], True, (2048, 4)), extension='CLIP').outputs['Alpha']
        dzien = M(nt, 'MULTIPLY', dzien, M(nt, 'SUBTRACT', 1.0, M(nt, 'MULTIPLY', M(nt, 'MULTIPLY', a, M(nt, 'GREATER_THAN', t, 0.0)), .78)))
    kraw = nd(nt, 'LayerWeight', {'Blend': .5}).outputs['Facing']
    pow_ = mix(nt, M(nt, 'MULTIPLY', M(nt, 'POWER', kraw, 3.2), o['sila_mgly']), pow_, o['mgla'])
    sw = nd(nt, 'Emission', {'Color': pow_, 'Strength': M(nt, 'MULTIPLY', dzien, o['moc'])}).outputs[0]
    if 'noc' in o:
        moc = M(nt, 'MULTIPLY', M(nt, 'MULTIPLY', _pol(nt, l, .06, -.12), M(nt, 'SUBTRACT', 1.0, M(nt, 'MULTIPLY', ch, .8))), 2.2)
        sw = nd(nt, 'AddShader', {0: sw, 1: nd(nt, 'Emission', {'Color': mapa(o['noc'], True), 'Strength': moc}).outputs[0]}).outputs[0]
    nt.links.new(sw, nd(nt, 'OutputMaterial').inputs[0])
    c['kula'] = _obiekt('Planeta', V, F, ma, kol)
    # poświata nad krawędzią
    ma, nt = _material(cialo + ' poświata')
    co = M(nt, 'SUBTRACT', 1.0, nd(nt, 'LayerWeight', {'Blend': .5}).outputs['Facing'])
    gr = sqrt(1 - 1 / OTOCZKA ** 2)
    pr = M(nt, 'MULTIPLY', M(nt, 'POWER', _pol(nt, co, 0.0, gr), 2.0), M(nt, 'POWER', _pol(nt, co, gr, .62, 1.0, 0.0), 3.0))
    sl = M(nt, 'POWER', _pol(nt, _vm(nt, 'DOT_PRODUCT', nd(nt, 'TexCoord').outputs['Object'], _slonce(nt, c), 'Value'), -.18, .55), 1.2)
    em = nd(nt, 'Emission', {'Color': (*o['otoczka'], 1), 'Strength': M(nt, 'MULTIPLY', M(nt, 'MULTIPLY', pr, sl), o['sila_otoczki'])})
    nt.links.new(nd(nt, 'AddShader', {0: em.outputs[0], 1: nd(nt, 'BsdfTransparent').outputs[0]}).outputs[0], nd(nt, 'OutputMaterial').inputs[0])
    c['otoczka'] = _obiekt('Poświata planety', V, F, ma, kol)
    if 'pierscien' not in o:
        return
    ma, nt = _material(cialo + ' pierścienie')
    p, s = nd(nt, 'TexCoord').outputs['Object'], _slonce(nt, c)
    im = nd(nt, 'TexImage', {'Vector': _pierscien_u(nt, _vm(nt, 'LENGTH', p, None, 'Value'))}, image=_mapa(o['pierscien'], True, (2048, 4)), extension='CLIP')
    t = _vm(nt, 'DOT_PRODUCT', p, s, 'Value')
    d = _vm(nt, 'LENGTH', _vm(nt, 'SUBTRACT', p, nd(nt, 'VectorMath', {0: s, 'Scale': t}, operation='SCALE').outputs[0]), None, 'Value')
    cien = M(nt, 'MULTIPLY', M(nt, 'LESS_THAN', t, 0.0), _pol(nt, d, 1.0, .965))
    em = nd(nt, 'Emission', {'Color': mix(nt, .35, im.outputs['Color'], (1.0, .90, .74)), 'Strength': M(nt, 'MULTIPLY', M(nt, 'SUBTRACT', 1.0, M(nt, 'MULTIPLY', cien, .97)), o['moc'] * .62)})
    nt.links.new(nd(nt, 'MixShader', {0: im.outputs['Alpha'], 1: nd(nt, 'BsdfTransparent').outputs[0], 2: em.outputs[0]}).outputs[0], nd(nt, 'OutputMaterial').inputs[0])
    n = 256
    a = np.linspace(0, 2 * pi, n, endpoint=False)
    P = np.concatenate([np.c_[r * np.cos(a), r * np.sin(a), 0 * a] for r in PIERSCIEN])
    c['pierscien'] = _obiekt('Pierścienie planety', P, [(j, n + j, n + (j + 1) % n, (j + 1) % n) for j in range(n)], ma, kol)


def ukryj():
    for c in _c.values():
        for n in ('kula', 'otoczka', 'pierscien'):
            if n in c:
                c[n].hide_render = True


def ustaw(kol, kam, slonce, cialo, prawo, gora, promien, dl=14.0, szer=20.0, obrot=0.0):
    """Środek kuli `prawo` i `gora` stopni od osi kamery, promień w stopniach; dl, szer: miejsce na planecie pod kamerą
    (szer to zarazem rozwarcie pierścieni); obrot: przechył bieguna."""
    if cialo not in _c:
        zbuduj(cialo, kol)
    ukryj()
    c = _c[cialo]
    R = kam.rotation_euler.to_matrix()
    kier = (R @ Vector((tan(radians(prawo)), tan(radians(gora)), -1))).normalized()
    n1 = -kier
    up = Matrix.Rotation(radians(obrot), 3, kier) @ (R @ Vector((0, 1, 0)))
    t1 = (up - n1 * up.dot(n1)).normalized()
    a, b = radians(dl), radians(szer)
    n0 = Vector((cos(b) * cos(a), cos(b) * sin(a), sin(b)))
    t0 = Vector((-sin(b) * cos(a), -sin(b) * sin(a), cos(b)))
    O = Matrix((t1.cross(n1), t1, n1)).transposed() @ Matrix((t0.cross(n0), t0, n0))
    r = ODL * sin(radians(promien))
    X = Matrix.Translation(kam.location + kier * ODL) @ O.to_4x4()
    for n, s, z in (('kula', 1.0, c['splaszcz']), ('otoczka', OTOCZKA, c['splaszcz']), ('pierscien', 1.0, 1.0)):
        if n in c:
            c[n].matrix_world = X @ Matrix.Diagonal((r * s, r * s, r * s * z, 1))
            c[n].hide_render = False
    w = O.transposed() @ Vector(slonce).normalized()
    if abs(w.z) < .02:
        w.z = .02
    for v in c['slonce']:
        for i in range(3):
            v.inputs[i].default_value = w[i]
