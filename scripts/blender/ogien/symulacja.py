"""Płomień do gry: symulacja płynu policzona raz (Mantaflow w Blenderze), zapis klatek do tablic. Dym słupa liczy osobno dym.py.

  blender -b -t 2 --factory-startup --python scripts/blender/ogien/symulacja.py -- [siatka] [klatek] [nazwa=liczba …]
    siatka: komórek w pionie (gra ma 128), klatek: ile zapisać po rozbiegu (62), nazwa=liczba: strojenie z tabeli `STR`

Wynik: .tmp/pozary/sym/plomien/klatki.npz (dym, ogien, zar, pion — float16, osie x, y, z) i opis.json.
Atlas dla gry składa z nich scripts/blender/ogien/atlas.py. Ten plik niczego nie rysuje.
"""
import json, math, os, random, shutil, sys, time
import bpy
import numpy as np
try:
    import openvdb as vdb
except ImportError:
    import pyopenvdb as vdb

ARG = sys.argv[sys.argv.index('--') + 1:]
SIATKA = int(ARG[0]) if len(ARG) > 0 else 128
KLATEK = int(ARG[1]) if len(ARG) > 1 else 62
# Strojenie z prób 2026-12-28. Więcej wirów (`wirPl`, `wir`) albo mocniejszy puls robi z płomienia puchatą kulę, a mały wylot (`pred`) go rozlewa.
STR = dict(spalanie=0.14, ciag=6.5, dymu=0.6, wirPl=0.45, wir=0.14, paliwo=1.4, pred=5.0, tmaks=2.8, gasnie=30, okres=0.62, puls=0.6)
STR.update({k: float(v) for k, v in (a.split('=') for a in ARG[2:])})
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
WYJ = os.path.join(REPO, '.tmp', 'pozary', 'sym', 'plomien')
CACHE = os.path.join(WYJ, 'cache')

# bok i wysokość bryły [m], klatek rozbiegu, klatek na sekundę
OPIS = dict(bok=(7.0, 7.0), wys=14.0, rozbieg=64, fps=30)
LOS = random.Random(21)


def ustaw(o, **pola):
    """Nazwy pól bywają inne między wersjami Blendera, więc brakujące są wypisywane, a nie zatrzymują pracy."""
    for k, v in pola.items():
        if hasattr(o, k):
            setattr(o, k, v)
        else:
            print('brak pola', type(o).__name__, k)


def tekstura(skala):
    t = bpy.data.textures.new('szum', 'CLOUDS')
    t.noise_scale = skala
    t.noise_depth = 2
    t.contrast = 2.4
    return t


def zrodlo(nazwa, x, y, z, r, klatki, ogien, dym, temp, paliwo, pred, spl=0.5):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=(x, y, z))
    o = bpy.context.object
    o.name = nazwa
    o.scale.z = spl
    m = o.modifiers.new('Fluid', 'FLUID')
    m.fluid_type = 'FLOW'
    f = m.flow_settings
    ustaw(f, flow_type='BOTH' if ogien and dym else 'FIRE' if ogien else 'SMOKE', flow_behavior='INFLOW', density=dym, temperature=temp,
          fuel_amount=paliwo, surface_distance=0.6, volume_density=1.0, subframes=1, use_initial_velocity=True, velocity_coord=(0, 0, pred))
    t = tekstura(r * 0.9)
    ustaw(f, use_texture=True, noise_texture=t, texture_size=1.0)
    # Źródło przygasa i odżywa: dzięki temu z ogniska odrywają się języki, zamiast stać jedna świeca.
    faza, okres = LOS.random() * 6.28, LOS.uniform(0.7, 1.7) * STR['okres']
    for k in range(1, klatki + 1, 2):
        s = k / OPIS['fps']
        fala = 0.58 + 0.42 * math.sin(s * 6.28 / okres + faza) + 0.25 * math.sin(s * 6.28 / (okres * 0.43) + faza * 2.1)
        fala = 1 + STR['puls'] * (fala - 0.72)
        if ogien:
            f.fuel_amount = max(0.0, paliwo * fala)
            f.keyframe_insert('fuel_amount', frame=k)
        f.temperature = temp * max(0.2, fala)
        f.keyframe_insert('temperature', frame=k)
        f.texture_offset = s * 1.9 + faza
        f.keyframe_insert('texture_offset', frame=k)
    return o


def scena():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    razem = OPIS['rozbieg'] + KLATEK
    sc.render.fps = OPIS['fps']
    sc.frame_start, sc.frame_end = 1, razem
    bx, by = OPIS['bok']
    wys = OPIS['wys']
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, wys / 2))
    dom = bpy.context.object
    dom.scale = (bx, by, wys)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    m = dom.modifiers.new('Fluid', 'FLUID')
    m.fluid_type = 'DOMAIN'
    d = m.domain_settings
    shutil.rmtree(CACHE, ignore_errors=True)
    os.makedirs(CACHE)
    ustaw(d, domain_type='GAS', resolution_max=SIATKA, use_adaptive_domain=False, use_adaptive_timesteps=True, cfl_condition=3.0,
          timesteps_min=1, timesteps_max=5, use_noise=False, cache_type='ALL', cache_directory=CACHE, cache_frame_start=1,
          cache_frame_end=razem, cache_data_format='OPENVDB', openvdb_data_depth='16', openvdb_cache_compress_type='BLOSC',
          use_collision_border_bottom=True, use_collision_border_top=False, use_collision_border_left=False,
          use_collision_border_right=False, use_collision_border_front=False, use_collision_border_back=False)
    ustaw(d, alpha=0.4, beta=STR['ciag'], vorticity=STR['wir'], burning_rate=STR['spalanie'], flame_smoke=STR['dymu'], flame_vorticity=STR['wirPl'],
          flame_ignition=1.3, flame_max_temp=STR['tmaks'], use_dissolve_smoke=True, dissolve_speed=int(STR['gasnie']), use_dissolve_smoke_log=True, time_scale=1.0)
    for k, (x, y, r) in enumerate([(0.0, 0.0, 0.8), (1.0, 0.3, 0.52), (-0.85, 0.7, 0.56), (0.1, -1.1, 0.5), (-0.95, -0.65, 0.44), (0.65, 1.1, 0.42)]):
        zrodlo('z%d' % k, x, y, 0.42, r, razem, True, 0.35, 1.5, STR['paliwo'], STR['pred'])
    bpy.context.view_layer.objects.active = dom
    for o in bpy.context.selected_objects:
        o.select_set(False)
    dom.select_set(True)
    return dom, razem


def czytaj(plik, ksztalt):
    """Siatki z jednej klatki na pełną tablicę domeny."""
    wynik = {}
    grids, _ = vdb.readAll(plik)
    for g in grids:
        if g.name not in ('density', 'flame', 'temperature', 'heat', 'velocity'):
            continue
        if g.name == 'velocity':
            t = np.zeros(ksztalt + (3,), np.float32)
        else:
            t = np.zeros(ksztalt, np.float32)
        g.copyToArray(t)
        wynik[g.name] = t
    return wynik


t0 = time.time()
dom, razem = scena()
bpy.ops.fluid.bake_all()
print('SYM plomien policzone', round(time.time() - t0, 1), 's')
katalog = os.path.join(CACHE, 'data')
pliki = sorted(f for f in os.listdir(katalog) if f.endswith('.vdb'))
print('SYM plikow', len(pliki), pliki[:2])
bok = max(OPIS['bok'] + (OPIS['wys'],))
rozm = tuple(int(round(SIATKA * x / bok)) for x in OPIS['bok'] + (OPIS['wys'],))
print('SYM siatka', rozm)
stos = {}
for f in pliki[OPIS['rozbieg']:OPIS['rozbieg'] + KLATEK]:
    q = czytaj(os.path.join(katalog, f), rozm)
    for k, t in q.items():
        if k == 'velocity':
            stos.setdefault('pion', []).append(t[..., 2].astype(np.float16))
        else:
            stos.setdefault({'density': 'dym', 'flame': 'ogien', 'temperature': 'zar', 'heat': 'zar'}[k], []).append(t.astype(np.float16))
wyn = {k: np.stack(v) for k, v in stos.items()}
for k, v in wyn.items():
    print('SYM', k, v.shape, 'maks', float(v.max()), 'srednia', float(v.astype(np.float32).mean()))
np.savez(os.path.join(WYJ, 'klatki.npz'), **wyn)
json.dump(dict(OPIS, siatka=rozm, klatek=KLATEK), open(os.path.join(WYJ, 'opis.json'), 'w'))
shutil.rmtree(CACHE, ignore_errors=True)
print('SYM gotowe', round(time.time() - t0, 1), 's')
