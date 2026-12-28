# -*- coding: utf-8 -*-
"""ROZRYWKA MIASTA: budowa, podgląd i oddanie modelu.

  blender -t 2 -b --factory-startup --python-exit-code 1 --python scripts/blender/miasto-rozrywka/buduj.py -- <rodzaj> [podglad=kadr,…]
      [sceny=pusty,boisko] [pora=dzien,noc] [dach=0] [lod=0] [wy=<katalog>] [oddaj=<katalog oddania>] [rx=1280]
Kadry: gra, przod, tyl, blisko, gora, srodek, wejscie albo własny `x,y,z:el,az:odległość:fov`.
Oddanie: `<katalog>/<nr>-<nazwa>/` w układzie konwertera `scripts/blender/budowle_osobne_tn.py`.
"""
import bpy, importlib, json, math, os, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import podglad as V, czesci as C
from siatka import obrot, A
from mathutils import Matrix, Vector
ARG = sys.argv[sys.argv.index('--') + 1:]; RODZAJ = ARG[0]; P = dict(a.split('=', 1) for a in ARG[1:]); LOD = int(P.get('lod', 0)); T0 = time.time()
BLISKO = RODZAJ.endswith('-blisko'); MODUL = importlib.import_module(RODZAJ.removesuffix('-blisko').replace('-', '_'))       # `<rodzaj>-blisko` oddaje sam trzeci poziom, dopisany do katalogu modelu (konwerter: `poziom=blisko`)
KADRY = {'gra': ('0,0,8', 45, -118, 3.0, 30), 'przod': ('0,0,8', 24, -90, 2.5, 30), 'bok': ('0,0,8', 30, -160, 2.7, 30), 'tyl': ('0,0,8', 40, 60, 2.8, 30), 'gora': ('0,0,0', 89.9, -90, 3.2, 28), 'srodek': ('0,8,4', 52, -90, 1.5, 36), 'wejscie': ('0,-50,5', 14, -108, .62, 40), 'blisko': ('-20,-30,6', 26, -125, .95, 36), 'naroze': ('40,-45,6', 18, -60, .7, 42), 'niska': ('0,0,10', 11, -112, 2.2, 32)}


def obiekty(B, lod):
    out = {}
    for nz, S in B.siatki[lod].items():
        if not S.F: continue
        d = B.dane.get(nz); o = S.obiekt(nz if lod == 0 else nz + '.lod1', V.material, os=d['srodek'] if d and d['ruch'] else None); bpy.context.scene.collection.objects.link(o); V.losy(o); out[nz] = o
    if B.zielen[lod].trojkaty():                                                # krzewy i drzewka mają własne normalne, więc osobny obiekt
        o = B.zielen[lod].gotowa('zielen' if lod == 0 else 'zielen.lod1', V.material); bpy.context.scene.collection.objects.link(o); out['zielen'] = o
    return out


def poza(B, OB, scena, dach):
    """Widoczność części i stan dachu."""
    bit = C.BIT[scena]
    for nz, o in OB.items():
        d = B.dane.get(nz); o.hide_render = bool(d and d['maska'] and not d['maska'] & bit)
        if d and d['ruch'] and d['ruch']['typ'].startswith('stan-'):
            r = d['ruch']; s = dach
            if r['typ'] == 'stan-obrot': o.rotation_euler = Matrix.Rotation(math.radians(r['zakres'] * s), 3, Vector(r['os'])).to_euler()
            else: o.location = Vector(d['srodek']) + Vector(r['os']) * r['zakres'] * s


def podglad(B):
    wy = P.get('wy', '.tmp/modele-rozrywka/podglad'); os.makedirs(wy, exist_ok=True); m = max(*B.dzialka, 60); rx = int(P.get('rx', 1280))
    for pora in P.get('pora', 'dzien').split(','):
        V.czysto(); V.scena(pora == 'noc'); OB = obiekty(B, LOD)
        if pora == 'noc':
            for i, (x, y, z, moc) in enumerate(B.swiatla[:40]):
                l = bpy.data.lights.new('l%d' % i, 'POINT'); l.energy = 700 * moc; l.color = (1, .78, .5); l.shadow_soft_size = .5; l.use_shadow = False; o = bpy.data.objects.new('l%d' % i, l); o.location = (x, y, z); bpy.context.scene.collection.objects.link(o)
        for sc in P.get('sceny', 'pusty').split(','):
            poza(B, OB, sc, float(P.get('dach', B.dodatki.get('dach', {}).get('wydarzenia', {}).get(sc, 0))))
            for k in P['podglad'].split('+'):
                if k in KADRY: c, el, az, od, fov = KADRY[k]; od *= m
                else: q = k.split(':'); c, (el, az), od, fov = q[0], map(float, q[1].split(',')), float(q[2]), float(q[3])
                V.kamera(tuple(map(float, c.split(','))), el, az, od, fov=fov, rx=rx, ry=int(rx * .625), plik=os.path.abspath(os.path.join(wy, '%s-%s-%s-%s%s.png' % (RODZAJ, k if k in KADRY else 'kadr%d' % P['podglad'].split('+').index(k), sc, pora, '-lod1' if LOD else ''))))


def oddaj(B):
    """GLB obu poziomów i JSON: części z ruchem i z maską wydarzeń jako osobne węzły."""
    wy = os.path.join(os.path.abspath(P['oddaj']), '%s-%s' % (B.nr, B.nazwa)); os.makedirs(wy, exist_ok=True); licz = {}; suma = {}; mn, mx = np.full(3, 1e9), np.full(3, -1e9)
    for lod, plik in ((-1, B.nazwa + '-blisko.glb'),) if BLISKO else ((0, B.nazwa + '.glb'), (1, B.nazwa + '-lod1.glb')):
        V.czysto(); V.NOC = False; OB = obiekty(B, lod); bpy.context.view_layer.update(); t = w = 0
        for nz, o in OB.items():
            o.name = nz; q = sum(len(p.vertices) - 2 for p in o.data.polygons); t += q; w += len(o.data.vertices)
            if lod == 0: licz[nz] = q
            v = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3) + np.array(o.location); mn, mx = (np.minimum(mn, v.min(0)), np.maximum(mx, v.max(0))) if lod == 0 else (mn, mx)
            a = o.data.attributes.get('los'); o.data.attributes.remove(a) if a else None
        suma[lod] = dict(trojkaty=t, wierzcholki=w); bpy.ops.object.select_all(action='SELECT')
        bpy.ops.export_scene.gltf(filepath=os.path.join(wy, plik), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_cameras=False, export_lights=False, export_animations=False)
    if BLISKO: print('ODDANE', wy, suma, flush=True); return                    # opis, punkty i ruch są w JSON-ie modelu z tego samego skryptu
    r2 = lambda v: [round(float(x), 2) for x in v]
    opis = dict(umowa='tn-1', nr=B.nr, nazwa=B.nazwa, budowla=B.opis, plik=B.nazwa + '.glb', plik_lod1=B.nazwa + '-lod1.glb', uklad='Blender: +Z gora, 1 j. = 1 m, poczatek = srodek dzialki na gruncie, front = -Y; plik glTF: +Y gora', dzialka=list(B.dzialka), rzut=r2(mx[:2] - mn[:2]), zakres=dict(min=r2(mn), max=r2(mx)),
                wysokosc=round(float(mx[2]), 2), limit_wysokosci=B.limit, lod0=suma[0], lod1=suma[1], budzet=dict(lod0=B.budzet[0], lod1=B.budzet[1]), trojkaty_wg_czesci=licz, punkty=B.punkty,
                ruchome=[dict(nazwa=n, poczatek=d['srodek'], rodzic=d['rodzic'], opis=d['opis'], ruch={**(d['ruch'] or dict(typ='stoi', os=[0, 0, 1], okres=0, zakres=0, postoj=0, cien=True)), 'maska': d['maska'] or 0}) for n, d in B.dane.items() if any(q[n].F for q in B.siatki.values() if n in q)], uv1_v='w-gore'); opis.update(B.dodatki)
    if any(d['maska'] for d in B.dane.values()): opis['wydarzenia'] = list(C.WYDARZENIA)
    json.dump(opis, open(os.path.join(wy, B.nazwa + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print('ODDANE', wy, suma, flush=True)


B = MODUL.zbuduj()
for lod in ((-1,) if BLISKO else (0, 1)): print('LOD%d' % lod, sum(s.trojkaty() for s in B.siatki[lod].values()) + B.zielen[lod].trojkaty(), '/', B.budzet[lod] if lod >= 0 else '-', {'zielen': B.zielen[lod].trojkaty(), **{k: v.trojkaty() for k, v in B.siatki[lod].items()}}, flush=True)
print('DODATKI', B.dodatki, '%.1f s' % (time.time() - T0), flush=True)
if 'podglad' in P: podglad(B)
if 'oddaj' in P: oddaj(B)
