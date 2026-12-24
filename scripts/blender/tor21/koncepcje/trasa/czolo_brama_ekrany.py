# CZOŁO „BRAMA” · powierzchnie na ekrany propagandy (kontrakt, „Powierzchnie na ekrany”). Każda to osobna część „Ekran …”: jeden arkusz bez grubości,
# licem ku nadlatującemu graczowi, 3 m za krawędzią ramy. U w metrach w stronę czytania (na czole: ku planecie, −Y), 0 w środku modułu, na łuku
# mierzone po łuku; V w Blenderze zapisane jako 1 − v. Obraz daje moduł gry, w siatce ekran jest zgaszony. Do podglądu w renderze można położyć na
# nim plansze (czolo_brama_podglad.py): bez nich zostaje czarna tafla.
import math
import numpy as np
import bpy
import baza
from czolo_brama_bryly import *
from czolo_brama_wymiary import *


def _podglad(nazwa, skala_u, moc=.62):
    """Materiał podglądowy z planszą albo None, gdy plansz nie ma. `skala_u` — ile metrów ma szerokość obrazu."""
    for kat in (baza.WYNIKI / 'ekrany', baza.REPO / '.tmp/blender/tor21/czolo-brama/ekrany'):
        if (kat / f'{nazwa}.png').exists(): plik = kat / f'{nazwa}.png'; break
    else: return None
    m = bpy.data.materials.new(f'Brama • podgląd ekranu {nazwa} {skala_u:.0f}'); t = m.node_tree if m.node_tree else (setattr(m, 'use_nodes', True) or m.node_tree); t.nodes.clear(); n = t.nodes.new
    uv, mp, im, em, wy = n('ShaderNodeUVMap'), n('ShaderNodeMapping'), n('ShaderNodeTexImage'), n('ShaderNodeEmission'), n('ShaderNodeOutputMaterial')
    mp.inputs['Scale'].default_value = (1 / skala_u, -1, 1); mp.inputs['Location'].default_value = (.5, 1, 0); im.image = bpy.data.images.load(str(plik), check_existing=True); im.extension = 'REPEAT'; em.inputs['Strength'].default_value = moc
    for a, b in ((uv.outputs[0], mp.inputs[0]), (mp.outputs[0], im.inputs[0]), (im.outputs[0], em.inputs[0]), (em.outputs[0], wy.inputs[0])): t.links.new(a, b)
    return m


def _czesc(nazwa, uv_fn, podglad=None):
    o = R.czesc(nazwa, 'czolo', ekran=True); me = o.data; uv = me.uv_layers.new(name='UVMap').uv
    for q in me.loops: uv[q.index].vector = uv_fn(*me.vertices[q.vertex_index].co)
    if podglad is not None: me.materials.clear(); me.materials.append(podglad)
    return o


def prostokatny(nazwa, x, y0, y1, z0, z1, plansza=None, na_calosc=False):
    """Pas albo okno na płaszczyźnie x: |Y| rośnie od lewej (kosmos) ku prawej (planeta), więc U = środek − y."""
    ym = (y0 + y1) / 2; przod(x).prostokat(y0, y1, z0, z1, 0, EKRAN); return _czesc(nazwa, lambda x_, y, z: (ym - y, 1 - (z - z0) / (z1 - z0)), plansza and _podglad(plansza, (y1 - y0) if na_calosc else (z1 - z0) * 16))


def lukowy(nazwa, x, r0, r1, kat0, plansza=None, n=60):
    """Pas haseł po wielkim łuku: U po łuku środkowym, w kluczu 0."""
    rm = (r0 + r1) / 2; t = np.radians(np.linspace(kat0, 180 - kat0, n + 1)); siec_ku([[(x, r * math.cos(a), ZS + r * math.sin(a)) for r in (r0, r1)] for a in t], EKRAN, (-1, 0, 0), kat=1)
    return _czesc(nazwa, lambda x_, y, z: (rm * (math.atan2(z - ZS, y) - math.pi / 2), 1 - (math.hypot(y, z - ZS) - r0) / (r1 - r0)), plansza and _podglad(plansza, (r1 - r0) * 16))


def wszystkie():
    import czolo_brama_luk as LK, czolo_brama_portal as P, czolo_brama_sciany as S
    e = P.EKRAN_NADPROZA; a, b = EKRAN_SCIANY; o = S.OKNO_PANORAMY; j = EKRAN_LUKU; r0, r1 = pas_uskoku(j); dz = -Y_NAROZA_P - Y_SCIANY
    return [prostokatny('Ekran · nadproże portali', X_PORTALU - 59, -e['y'], e['y'], e['dol'], e['gora'], 'powitanie'),
            prostokatny('Ekran · ściana od kosmosu', -433, Y_SCIANY, Y_NAROZA_K, a, b, 'praca'), prostokatny('Ekran · ściana od planety', -433, Y_NAROZA_P, -Y_SCIANY, a, b, 'dom'),
            prostokatny('Ekran · okno panoramy', o['x'] - 3, o['y0'], o['y1'], o['z0'], o['z1'], 'panorama', True), lukowy('Ekran · wielki łuk', LICA[j] + 34, r0 + 6, r1 - 6, LK.KAT_EKRANU, 'niebo')]
