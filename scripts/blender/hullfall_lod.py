"""Blender -b --factory-startup --disable-autoexec HULLFALL_LOD.blend --python-exit-code 1 -P scripts/blender/hullfall_lod.py
Eksport w skali oryginałów do .tmp/hullfall-lod/. Następny krok: node scripts/hullfall-lod.mjs.
"""
from pathlib import Path
import bpy
import re

out = Path(__file__).resolve().parents[2] / '.tmp' / 'hullfall-lod'
out.mkdir(parents=True, exist_ok=True)
# Scena podglądu ma inny początek i skalę każdego egzemplarza. Kopiujemy wyłącznie
# obiekty scen źródłowych, także domyślnie ukrytą kolekcję LOD2 i osobny ładunek.
modele = {}
for obj in bpy.data.objects:
    match = re.fullmatch(r'(?:pancerz__|detal__kontener-)([a-z0-9-]+)-lod([12])', obj.name)
    if match:
        modele.setdefault(match.groups(), []).append(obj)
if not modele or any((k, l) not in modele for k, _ in modele for l in ('1', '2')):
    raise ValueError('Brak par LOD1 i LOD2')
scene = bpy.data.scenes.new('Eksport gry')
bpy.context.window.scene = scene
for (nazwa, poziom), obiekty in sorted(modele.items()):
    for obj in obiekty:
        if not obj.matrix_local.is_identity:
            raise ValueError('Oczekiwano siatki w układzie modelu: ' + obj.name)
        kopia = bpy.data.objects.new(obj.name, obj.data)
        scene.collection.objects.link(kopia)
    bpy.ops.export_scene.gltf(filepath=str(out / f'{nazwa}-lod{poziom}.glb'),
                              export_format='GLB', use_active_scene=True,
                              export_yup=True, export_animations=False,
                              export_cameras=False, export_lights=False)
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
print('Wyeksportowano', len(modele), 'poziomów LOD do', out)

