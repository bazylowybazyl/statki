"""Ujęcia eskadry i fregaty z zachowaniem skali z trzech scen źródłowych."""
import sys
from pathlib import Path
from math import radians
import bpy
import numpy as np
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import scena as studio

OUT = studio.OUT
MARS = studio.ROOT/'assets/mars'
sc = studio.sc
sc.name = 'Mars  /  Szyk'
sc.frame_set(1)
proba = 'proba' in studio.opcje
kadry = [n for n in studio.opcje if n!='proba'] or ['eskadra','patrol','szyk']
szablony = {}


def dodaj(typ,nazwa,x,y,z,pochyl=0,kurs=0):
    if typ not in szablony:
        plik = MARS/typ/(typ+'-mars.blend')
        if not plik.is_file():
            plik = OUT/plik.name
        with bpy.data.libraries.load(str(plik),link=False) as (src,dst):
            dst.objects = [n for n in src.objects if not n[:2].isdigit()]
        szablony[typ] = [o for o in dst.objects if o.type=='MESH']
        # Lokalne kopie nie zapisują ścieżki źródła w library_weak_reference.
        # Wszystkie egzemplarze danej maszyny współdzielą jej siatki i materiały.
        materialy = {}
        for ob in szablony[typ]:
            ob.data = ob.data.copy()
            for slot in ob.material_slots:
                mat = slot.material
                if mat not in materialy:
                    materialy[mat] = mat.copy()
                slot.material = materialy[mat]
    kol = bpy.data.collections.new(nazwa)
    sc.collection.children.link(kol)
    o = bpy.data.objects.new(nazwa,None)
    kol.objects.link(o)
    o.location = (x,y,z)
    o.rotation_euler = (radians(pochyl),0,radians(kurs))
    for czesc in szablony[typ]:
        ob = czesc.copy()
        ob.animation_data_clear()
        kol.objects.link(ob)
        ob.parent = o
    return kol


def kadruj(nazwa,kierunek,odleglosc,format_xy):
    # Dopasowanie do skrajnych wierzchołków w rzucie kamery. Każdy egzemplarz
    # zachowuje skalę z pliku źródłowego również przy zmianie kąta obserwacji.
    bpy.context.view_layer.update()
    w,h = format_xy
    r = Vector(kierunek).normalized().to_track_quat('Z','Y')
    p = []
    for ob in sc.objects:
        if ob.type=='MESH':
            v = np.empty(3*len(ob.data.vertices),dtype=np.float32)
            ob.data.vertices.foreach_get('co',v)
            m = np.array(r.inverted().to_matrix().to_4x4() @ ob.matrix_world)
            p.append(v.reshape((-1,3))@m[:3,:3].T+m[:3,3])
    p = np.concatenate(p)
    cel = np.zeros(3)
    for _ in range(4):
        xy = p[:,:2]-cel[:2]
        if odleglosc:
            xy *= odleglosc / (odleglosc-p[:,2:3])
        a,b = xy.min(axis=0),xy.max(axis=0)
        cel[:2] += (a+b)/2
    szer = max((b-a)[0],(b-a)[1]*w/h)*1.12
    v = r@Vector(cel)
    kam = studio.kamera(nazwa,kierunek,szer/studio.SKALA,
                        studio.SRODEK+v/studio.SKALA,odleglosc/studio.SKALA)
    studio.kamery[nazwa] = kam
    sc.camera = kam
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.render.filepath = '//out/'+nazwa+'.png'
    if not proba and nazwa=='szyk':
        for area in bpy.context.screen.areas:
            if area.type == 'VIEW_3D':
                widok = area.spaces.active
                widok.region_3d.view_distance = szer*.7
                widok.region_3d.view_rotation = r
                widok.region_3d.view_location = v
                widok.region_3d.view_perspective = 'ORTHO'
                widok.overlay.show_overlays = False
                widok.shading.color_type = 'MATERIAL'
                widok.shading.show_cavity = True
                widok.shading.cavity_type = 'WORLD'
        szablony.clear()
        bpy.data.orphans_purge(do_recursive=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'szyk-mars.blend'),compress=True)
    studio.rysuj(nazwa,*((w//2,h//2,5) if proba else (w,h,24)))


def zgrupowanie():
    if 'eskadra' in kadry or 'patrol' in kadry:
        lot = [dodaj('bombowiec','B-06',0,0,0),
               dodaj('mysliwiec','F-21 | 1',-11,-33,-2,-12,4),
               dodaj('mysliwiec','F-21 | 2',6,32,2,12,-2)]
        if 'eskadra' in kadry:
            kadruj('eskadra',(.55,-.89,.71),151,(2560,1920))
        if 'patrol' in kadry:
            kadruj('patrol',(1,-.28,.45),98,(2880,1320))
        for kol in lot:
            sc.collection.children.unlink(kol)
        for kam in studio.kamery.values():
            studio.studio.objects.unlink(kam)
    if 'szyk' in kadry:
        dodaj('fregata','Fregata M-14',0,0,0)
        dodaj('bombowiec','Bombowiec | 1',-22,-68,-1,-5)
        dodaj('bombowiec','Bombowiec | 2',33,-73,-1,6)
        dodaj('mysliwiec','Eskorta | 1',78,42,1,7)
        dodaj('mysliwiec','Eskorta | 2',47,57,1,11)
        dodaj('mysliwiec','Eskorta | 3',16,72,1,14)
        kadruj('szyk',(.43,-.86,.88),0,(2880,1920))


if __name__ == '__main__':
    studio.barwy()
    studio.gpu()
    zgrupowanie()
