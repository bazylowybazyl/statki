"""Blender 5.2 -b --factory-startup --python-exit-code 1 -P scripts/blender/grodzie_bellator/eksport.py"""
import sys
import json
import shutil
import struct
from pathlib import Path
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blachy import MIEDZ, CIEN
from osprzet import przebuduj, popraw_dane
from maszyny import EMISJE, MOSIADZ, Maszyna, maszyny

MATERIAL = {MIEDZ:1, CIEN:2, MOSIADZ:3, **{c:i for i,(_,c) in enumerate(EMISJE.values(),4)}}
from uklad import KAT, PRACA, CEL, ZRODLO, uklad, czytaj, glb


def dodaj_siatke(panel, model, binarne, materialy):
    """Blender trianguluje blachy. Dopisujemy do GLB wyłącznie nowe siatki, bez ponownego eksportu starego pancerza."""
    mesh = bpy.data.meshes.new(panel.nazwa)
    mesh.from_pydata(panel.punkty.tolist(), [], panel.sciany)
    for i in panel.gladkie:
        mesh.polygons[i].use_smooth = True
    mesh.update()
    mesh.calc_loop_triangles()
    ob = bpy.data.objects.new(panel.nazwa, mesh)
    bpy.context.collection.objects.link(ob)
    for mat in materialy:
        mesh.materials.append(mat)
    kolory = mesh.color_attributes.new(name='COLOR_0', type='FLOAT_COLOR', domain='CORNER')
    for f, rgb in zip(mesh.polygons, panel.barwy):
        f.material_index = MATERIAL.get(rgb,0)
        for i in f.loop_indices:
            kolory.data[i].color = (*rgb,1.)
    pos = np.array([mesh.vertices[l.vertex_index].co[:] for l in mesh.loops])
    nor = np.array([l.vector[:] for l in mesh.corner_normals])
    col = np.array([k.color[:] for k in kolory.data])
    tri = np.array([t.loops[:] for t in mesh.loop_triangles],'<u2')
    assert len(tri) == sum(len(f)-2 for f in panel.sciany)
    assert np.min(np.linalg.norm(nor,axis=1)) > .99
    a,b,c = pos[tri].transpose((1,0,2))
    pole = np.linalg.norm(np.cross(b-a,c-a),axis=1).sum()/2
    objetosc = (np.cross(a,b)*c).sum()/6
    assert objetosc > 0

    def akcesor(dane, typ, kod, **extra):
        i = len(model['bufferViews'])
        model['bufferViews'].append(dict(buffer=0, byteLength=dane.nbytes, byteOffset=len(binarne),
                                         target=34963 if typ=='SCALAR' else 34962))
        binarne.extend(dane.tobytes())
        binarne.extend(bytes(-len(binarne)%4))
        model['accessors'].append(dict(bufferView=i, componentType=kod, count=len(dane), type=typ, **extra))
        return len(model['accessors'])-1

    def osie(p):
        return (p[:,[0,2,1]]*[1,1,-1]).astype('<f4')

    # Rozdziel wyłącznie wierzchołki. Osprzęt pozostaje w tym samym obiekcie
    # i korzysta z jego mocowań, także po oderwaniu.
    prymitywy = []
    tagi = np.array([f.material_index for f in mesh.polygons])
    tagi_tri = tagi[[t.polygon_index for t in mesh.loop_triangles]]
    for i,mat in enumerate(materialy):
        indeksy = tri[tagi_tri==i]
        if not len(indeksy):
            continue
        v,ind = np.unique(indeksy,return_inverse=True)
        # Na zaokrągleniach można współdzielić rogi o tej samej normalnej.
        # Zachowaj kolejność pierwszych wystąpień (dwa obrysy czytane przez LOD).
        _,pierwsze,odwrotne = np.unique(np.column_stack((pos[v],nor[v],col[v])),axis=0,
                                        return_index=True,return_inverse=True)
        porzadek = pierwsze.argsort()
        v = v[pierwsze[porzadek]]
        ind = porzadek.argsort()[odwrotne.ravel()[ind]]
        p = osie(pos[v])
        atrybuty = dict(POSITION=akcesor(p,'VEC3',5126,min=p.min(0).tolist(),max=p.max(0).tolist()),
                        NORMAL=akcesor(osie(nor[v]),'VEC3',5126))
        if i==0:
            atrybuty['COLOR_0'] = akcesor(np.rint(col[v]*255).astype('u1'),'VEC4',5121,normalized=True)
        nr = next(j for j,m in enumerate(model['materials']) if m['name']==mat.name)
        prymitywy.append(dict(attributes=atrybuty,indices=akcesor(ind.astype('<u2').ravel(),'SCALAR',5123),material=nr))
    model['scenes'][model['scene']]['nodes'].append(len(model['nodes']))
    model['nodes'].append(dict(name=panel.nazwa,mesh=len(model['meshes'])))
    model['meshes'].append(dict(name=panel.nazwa,primitives=prymitywy))
    return dict(nazwa=panel.nazwa, typ='czesc', klasa='modul' if isinstance(panel,Maszyna) else 'grodz', obiektSceny=panel.nazwa,
                pole=round(float(pole)/2,2), poleSiatki=round(float(pole),2), objetosc=round(float(objetosc),2),
                srodek=panel.poczatek.round(3).tolist(), pudlo=dict(min=pos.min(0).round(3).tolist(),max=pos.max(0).round(3).tolist()),
                trojkaty=len(tri), zamknieta=True, skladoweOtwarte=0)


def mocowania(panel, wezly, prog, odstep=6):
    """Rozstawione uchwyty na narożach lub żebrach. Preferujemy różne węzły po obu stronach arkusza."""
    p = panel.punkty.round(3)
    blisko = np.flatnonzero(np.linalg.norm(wezly-panel.poczatek,axis=1)<prog+np.linalg.norm(p-panel.poczatek,axis=1).max())
    odleglosci = np.linalg.norm(p[:,None]-wezly[blisko],axis=2)
    do_uchwytow = np.linalg.norm(p-panel.poczatek,axis=1)
    moc = []
    for _ in range(5):
        jakosc = do_uchwytow[:,None] - .67*odleglosci
        jakosc[odleglosci>prog-.01] = -np.inf
        jakosc[do_uchwytow<odstep] = -np.inf
        i,j = np.unravel_index(jakosc.argmax(), jakosc.shape)
        if not np.isfinite(jakosc[i,j]):
            break
        moc.append(dict(punkt=p[i].tolist(), wezel=int(blisko[j]), odleglosc=round(float(odleglosci[i,j]),3)))
        odleglosci[:,j] = np.inf
        do_uchwytow = np.minimum(do_uchwytow, np.linalg.norm(p-p[i],axis=1))
    if len(moc)<3:
        raise ValueError(f'{panel.nazwa} ma tylko {len(moc)} węzły w zasięgu {prog}')
    return moc


def profil(kat, docelowy, panele, rekordy, cfg, zmiany):
    sz = kat/'szkielet-fizyka.json'
    wezly = np.array(czytaj(sz)['wezly'])
    d = czytaj(kat/'plyty.json')
    popraw_dane(d,zmiany,wezly,mocowania)
    d['plik'] = CEL.name+'-plyty.glb'
    d['oprawy'] = [dict(obiekt=p.nazwa, punkt=p.lampa['punkt'], kierunek=p.lampa['kierunek'])
                   for p in panele if p.lampa]
    assert len(d['oprawy']) <= 110
    d['rodzajeCzesci']['grodz'] = dict(opis='Cienka grodź z instalacjami', mocowanie=cfg['mocowanie'],gestosc=cfg['gestosc'])
    liczby = d['liczby']
    nt = sum(r['trojkaty'] for r in rekordy)
    d['moduly'] = [p.dane for p in panele if isinstance(p,Maszyna)]
    d['rdzen'] = dict(zip('xyz',next(m['srodek'] for m in d['moduly'] if m['rodzaj']=='reaktor')))
    d['rodzajeCzesci']['modul'] = dict(opis='Maszyna lub segment tunelu', **cfg['modul'])
    for klasa in ('grodz','modul'):
        grupa = [r for r in rekordy if r['klasa']==klasa]
        liczby['wgKlas']['czesc:'+klasa] = dict(obiekty=len(grupa),trojkaty=sum(r['trojkaty'] for r in grupa))
    liczby['czesci']['obiekty'] += len(rekordy)
    liczby['czesci']['trojkaty'] += nt
    liczby['razemTrojkaty'] += nt
    liczby['krotnoscModeluGlownego'] = round(liczby['razemTrojkaty']/liczby['modelGlownyTrojkaty'],3)
    for panel,r in zip(panele, rekordy):
        m = mocowania(panel,wezly,d['progMocowania'])
        rodzaj = d['rodzajeCzesci'][r['klasa']]
        d['obiekty'].append(dict(r, mocowania=m, mocowaniaWazne=len(m), wezlyRozne=len(m),
                                 wytrzymaloscMocowania=rodzaj['mocowanie'], masa=round(r['objetosc']*rodzaj['gestosc'],2),
                                 stezenia=[]))
        liczby['mocowania'] += len(m)
        liczby['mocowaniaWazne'] += len(m)
    odl = [m['odleglosc'] for o in d['obiekty'] for m in o['mocowania']]
    liczby['odlegloscMocowan'] = dict(zip(['mediana','percentyl90','max'],np.percentile(odl,[50,90,100]).round(2).tolist()))
    docelowy.mkdir(exist_ok=True,parents=True)
    shutil.copyfile(sz,docelowy/sz.name)
    (docelowy/'plyty.json').write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    return d


def generuj():
    cfg = czytaj(KAT/'nastawy.json')
    panele,bledy = uklad(cfg)
    if bledy:
        raise ValueError(bledy)
    panele.extend(maszyny(cfg,czytaj(ZRODLO/'plyty.json')['obiekty']))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    model, dane = glb.czytaj(ZRODLO/'pancernik-tn-plyty.glb')
    materialy = []
    for nazwa,rgb,metal,szorstkosc in [('stal',(.4,.38,.35),.6,.5),
                                     ('miedzRur',(.76,.30,.15),.97,.34),
                                     ('izolacjaPrzewodow',(.009,.011,.014),.02,.52),
                                     ('mosiadzLusek',MOSIADZ,.89,.34),
                                     *((n,c,.08,.32) for n,c in EMISJE.values())]:
        mat = bpy.data.materials.new(nazwa)
        if mat.node_tree is None:
            mat.use_nodes = True
        drzewo = mat.node_tree
        bsdf = drzewo.nodes.get('Principled BSDF')
        bsdf.inputs['Metallic'].default_value = metal
        bsdf.inputs['Roughness'].default_value = szorstkosc
        bsdf.inputs['Base Color'].default_value = (*rgb,1)
        if nazwa=='stal':
            kolory = drzewo.nodes.new('ShaderNodeVertexColor')
            kolory.layer_name = 'COLOR_0'
            kolor = drzewo.nodes.new('ShaderNodeVectorMath')
            kolor.operation = 'MULTIPLY'
            kolor.inputs[1].default_value = rgb
            drzewo.links.new(kolory.outputs[0],kolor.inputs[0])
            drzewo.links.new(kolor.outputs[0],bsdf.inputs['Base Color'])
        else:
            model['materials'].append(dict(name=nazwa,pbrMetallicRoughness=dict(
                baseColorFactor=[*rgb,1],metallicFactor=metal,roughnessFactor=szorstkosc)))
        if len(materialy)>=4:
            model['materials'][-1].update(emissiveFactor=list(rgb),extensions={
                'KHR_materials_emissive_strength':dict(emissiveStrength=4)})
            bsdf.inputs['Emission Color'].default_value = (*rgb,1)
            bsdf.inputs['Emission Strength'].default_value = 4
        materialy.append(mat)
    binarne = bytearray(dane)
    zmiany = przebuduj(model,binarne,cfg)
    print(len(zmiany),'przebudowanych części osprzętu')
    rekordy = [dodaj_siatke(p,model,binarne,materialy) for p in panele]
    nt = sum(r['trojkaty'] for r in rekordy)
    assert len(panele)<=230 and nt <= .20*czytaj(ZRODLO/'plyty.json')['liczby']['razemTrojkaty']
    model['buffers'][0]['byteLength'] = len(binarne)
    j = json.dumps(model,ensure_ascii=False,separators=(',',':')).encode()
    j += b' '*(-len(j)%4)
    etap = PRACA/'eksport'
    for k in ['rzadki','']:
        d = profil(ZRODLO/k, etap/k, panele, rekordy, cfg, zmiany)
    with (etap/d['plik']).open('wb') as f:
        f.write(struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(binarne),len(j),b'JSON'))
        f.write(j)
        f.write(struct.pack('<I4s',len(binarne),b'BIN\0'))
        f.write(binarne)
    shutil.copyfile(ZRODLO/'pancernik-tn-lod1.glb',etap/(CEL.name+'-lod1.glb'))
    # Ponowny odczyt dopisanej geometrii przed publikacją.
    obiekty,_ = glb.obiekty(etap/d['plik'],trojkaty=True)
    assert set(obiekty) == {o['nazwa'] for o in d['obiekty']}
    for r in rekordy:
        v = obiekty[r['nazwa']]
        assert len(v['T']) == r['trojkaty']
        assert np.allclose(v['P'].min(0),r['pudlo']['min'],atol=.001)
        assert np.allclose(v['P'].max(0),r['pudlo']['max'],atol=.001)
    for k in ['rzadki','']:
        (CEL/k).mkdir(exist_ok=True,parents=True)
        for nazwa in ['plyty.json','szkielet-fizyka.json'] + ([] if k else [d['plik'],CEL.name+'-lod1.glb']):
            shutil.copyfile(etap/k/nazwa,CEL/k/nazwa)
    lampy = [p.lampa for p in panele if p.lampa]
    l = dict(uklad='Jednostki modelu, +X dziób, +Y lewa burta, +Z góra. Punkt przed oprawą, kierunek świecenia.', lampy=lampy)
    (PRACA/'lampy.json').write_text(json.dumps(l,ensure_ascii=False,indent=2),encoding='utf8')
    bpy.ops.wm.save_as_mainfile(filepath=str(PRACA/'grodzie.blend'),compress=True)
    print(len(panele),'grodzi i modułów,',nt,'trójkątów,',len(lampy),'opraw')


generuj()
