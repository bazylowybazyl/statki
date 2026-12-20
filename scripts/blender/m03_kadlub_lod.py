"""Baza frachtowca TN M do sceny przeładunku w M03.

Wejście to eksport rodziny frachtowców z fr_eksport.py i gra/lod_bryly.py.
Zachowuje klin do podziału na szczęki i zostawia miejsce na prowadnice. Współrzędne
w układzie źródła (+X dziób, +Y lewa burta, +Z góra), przed skalą gry.
"""
import json
import struct
from pathlib import Path

import bpy
import numpy as np


_KAT = Path(__file__).resolve().parents[2] / '.tmp/blender/frachtowiec-tn'
_PLIKI = ('frachtowiec-tn.glb', 'frachtowiec-tn-m-lod1.glb', 'frachtowiec-tn-m-lod2.glb')
_BUDZET = (24000, 4550, 1300)


def _bryly(poziom):
    """Czytaj trójkąty wybranych obiektów bez importu całej sceny i jej materiałów."""
    data = (_KAT / 'eksport' / _PLIKI[poziom]).read_bytes()
    rozmiar, = struct.unpack_from('<I', data, 12)
    glb = json.loads(data[20:20 + rozmiar])

    def odczytaj(n):
        a = glb['accessors'][n]
        v = glb['bufferViews'][a['bufferView']]
        typ = {5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        szer = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        if 'byteStride' in v:
            raise ValueError('Oczekiwano osobnego bufora atrybutu')
        offset = 28 + rozmiar + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        t = np.frombuffer(data, typ, a['count'] * szer, offset).reshape(-1, szer)
        return t / 65535 if a.get('normalized') else t

    for ob in glb['nodes']:
        nazwa = ob['name']
        if nazwa.startswith(('detal__kontener-', 'detal__pokrywa-', 'detal__bron-', 'szkielet__lod-szyny')):
            continue
        if not poziom and not nazwa.startswith((
                'pancerz__', 'detal__naklejka-', 'detal__tabliczki', 'detal__osprzet', 'detal__gniazda-pd',
                'detal__klapy', 'detal__zaluzje', 'detal__dziob', 'systemy__dziob', 'emisja__okna', 'emisja__dysza-main')):
            continue
        if any(k in ob for k in ('rotation', 'matrix', 'scale')):
            raise ValueError('Zmiana układu źródła ' + nazwa)
        for p in glb['meshes'][ob['mesh']]['primitives']:
            a = p['attributes']
            v = odczytaj(a['POSITION']) + ob.get('translation', (0., 0., 0.))
            v = v[:, [0, 2, 1]] * (1., -1., 1.)
            t = odczytaj(p['indices']).reshape(-1, 3)
            uv = odczytaj(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else None
            ton = odczytaj(a['COLOR_0'])[:, 0] if 'COLOR_0' in a else None
            yield nazwa, v, t, glb['materials'][p['material']], uv, ton


def _material(spec, ton):
    """Barwy liniowe i parametry PBR z eksportu, napisy spakowane w pliku blend."""
    nazwa = spec['name']
    mat = bpy.data.materials.new('TN_M__' + nazwa + ('_cien' if ton < 0 else '_jasny' if ton else ''))
    mat.use_nodes = True
    graf = mat.node_tree
    bs = next(n for n in graf.nodes if n.type == 'BSDF_PRINCIPLED').inputs
    pbr = spec['pbrMetallicRoughness']
    rgb = pbr.get('baseColorFactor', [1., 1., 1., 1.])[:3]
    mat.diffuse_color = tuple(c * (1. + ton * 0.09) for c in rgb) + (1.,)
    bs['Base Color'].default_value = mat.diffuse_color
    bs['Roughness'].default_value = pbr['roughnessFactor']
    bs['Metallic'].default_value = pbr['metallicFactor']
    if 'emissiveFactor' in spec:
        bs['Emission Color'].default_value = (*spec['emissiveFactor'], 1.)
        bs['Emission Strength'].default_value = spec.get('extensions', {}).get(
            'KHR_materials_emissive_strength', {}).get('emissiveStrength', 1.)
    if 'baseColorTexture' in pbr:
        plik = {'naklejkaOrzel': 'n_orzel_f.png', 'naklejkaTerraNova': 'n_terra_nova_f.png'}[nazwa]
        tex = graf.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(_KAT / 'tex' / plik))
        tex.image.pack()
        tex.location = (-600, 340)
        graf.links.new(tex.outputs['Color'], bs['Base Color'])
        graf.links.new(tex.outputs['Alpha'], bs['Alpha'])
        mat.surface_render_method = 'BLENDED'
    return mat


def kadlub(lod):
    """Tworzy i podpina do aktywnej sceny jedną siatkę. Nie usuwa innych obiektów."""
    if lod not in (0, 1, 2):
        raise ValueError('Poziom kadłuba TN M: 0, 1 lub 2')
    verts, faces, indeks, mat_id, materialy, uv_map = [], [], {}, [], {}, {}
    widziane = set()

    def zapisz(tri, m, uv=None):
        f = []
        for p in tri:
            klucz = tuple(p)
            if klucz not in indeks:
                indeks[klucz] = len(verts)
                verts.append(klucz)
            f.append(indeks[klucz])
        # Sąsiadujące bryły ram LOD mają wspólne denka w przeciwnych kierunkach.
        klucz = tuple(sorted(f))
        if len(set(f)) != 3 or klucz in widziane:
            return
        widziane.add(klucz)
        if uv is not None:
            uv_map[len(faces)] = uv
        faces.append(f)
        mat_id.append(m)

    # LOD0 korzysta z brył LOD1 pod oryginalnymi płytami. Między płytami
    # zostaje ciemna konstrukcja, bez nakładania się współpłaszczyznowych ścian.
    for zrodlo in ((1, 0) if lod == 0 else (lod,)):
        for nazwa, v, t, spec, uv, ton in _bryly(zrodlo):
            if lod == 1 and nazwa == 'emisja__lod-lampy':
                continue
            # Z oryginalnej sekcji systemów zachowaj wlot od tylnej ścianki
            # x=444 po wargę x=453,8. Trzy listwy i lampy są w emisja__okna.
            if nazwa in ('systemy__dziob', 'detal__dziob'):
                t = t[v[t, 0].min(1) >= 444.]
            if lod == 0 and zrodlo == 1 and nazwa.startswith('pancerz__'):
                # W LOD1 wlot zastępuje ciemna płaszczyzna na czole klina.
                # Tylko pod oryginalnym wlotem LOD0 pomiń tę zaślepkę.
                if nazwa.startswith('pancerz__lod-dziob-kadlub-') and spec['name'] == 'maszynownia':
                    t = t[v[t, 0].min(1) < 451.99]
                c = (v.max(0) + v.min(0)) / 2
                # Szyby są cofnięte o 0,78 j. względem ścian mostka.
                v = c + (0.8 if '-mostek-' in nazwa else 0.97) * (v - c)
                spec = dict(name='maszynownia', pbrMetallicRoughness=dict(
                    baseColorFactor=[0.07, 0.066, 0.06, 1], metallicFactor=0.6, roughnessFactor=0.58))
            # Na ramach i rufie wystarczają płaszczyzny licowe paneli.
            if nazwa.startswith(('pancerz__plyta-rama-', 'pancerz__plyta-naped-')):
                a, b, c = v[t].transpose(1, 0, 2)
                t = t[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 40.]
            # Lampki na licach wręg wpadałyby w drogę suwnicy i prowadnic.
            if nazwa == 'emisja__lod-lampy':
                t = t[(v[t, 0].mean(1) > 276.) | (v[t, 0].mean(1) < -284.) | (v[t, 2].max(1) < -31.)]
            for f in t:
                tri = v[f]
                odcien = 0
                if ton is not None and spec['name'] in ('pancerz', 'pancerzNadbudowka'):
                    q = ton[f[0]]
                    odcien = -1 if q < 0.36 else 1 if q > 0.64 else 0
                klucz = spec['name'], odcien
                if klucz not in materialy:
                    materialy[klucz] = len(materialy), _material(spec, odcien)
                m = materialy[klucz][0]
                zapisz(tri, m, uv[f] if uv is not None else None)

    # Uproszczone bryły z gra/lod_bryly.py nie zawierają masztów.
    # Odtwórz je do punktów oryginalnych lamp pozycyjnych (fr_dziob.py).
    if lod:
        m = materialy['stalCiemna', 0][0]
        for x, y, h, r in ((326., -4., 130.9, 1.1), (320., 5., 120.9, 0.9), (314., -7., 113.9, 0.8)):
            dol = [(x - r, y - r, 82.), (x + r, y - r, 82.), (x + r, y + r, 82.), (x - r, y + r, 82.)]
            gora = [(x + (u - x) * 0.45, y + (v - y) * 0.45, h) for u, v, _ in dol]
            for i in range(4):
                zapisz((dol[i - 1], dol[i], gora[i]), m)
                zapisz((dol[i - 1], gora[i], gora[i - 1]), m)
            zapisz((gora[0], gora[1], gora[2]), m)
            zapisz((gora[0], gora[2], gora[3]), m)
    if len(faces) > _BUDZET[lod]:
        raise ValueError(f'Kadłub TN M LOD{lod}, {len(faces)} trójkątów przekracza budżet {_BUDZET[lod]}')
    me = bpy.data.meshes.new(f'TN_M_Kadlub_LOD{lod}')
    me.from_pydata(verts, [], faces)
    for _, mat in materialy.values():
        me.materials.append(mat)
    me.polygons.foreach_set('material_index', np.asarray(mat_id, dtype=np.int32))
    if uv_map:
        uv_layer = me.uv_layers.new(name='UVMap')
        for i, uv in uv_map.items():
            for k, (u, v) in zip(me.polygons[i].loop_indices, uv):
                uv_layer.uv[k].vector = (u, 1 - v)
    me.update()
    ob = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(ob)
    return [ob]
