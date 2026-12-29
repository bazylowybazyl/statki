# -*- coding: utf-8 -*-
"""Scena budowli miasta Terra Nova: materiały z umowy, punkty M_*, części ruch_*, poziomy szczegółu, zapis GLB + JSON dla
`scripts/blender/budowle_osobne_tn.py` (układ folderu jak w `.tmp/oddanie-budynki-tn/oddanie/<nr>-<nazwa>/`).

RUCH (pole `ruch` części w JSON; czyta go `dema/budowa-miasta/ruchTn.js`):
  typ     'obrot' — ciągły, 'wahadlo' — obrót tam i z powrotem o `zakres` [°], 'przesuw' — tam i z powrotem o `zakres` [m],
          'wiatr' — front głowicy (−Y) staje do wiatru, 'slonce' — pochylenie wokół osi ku Słońcu do `zakres` [°],
          'slonecznik' — wierzch części (+Z) patrzy wprost w Słońce, pochylony najwyżej o `zakres` [°]
  os      kierunek osi albo przesuwu, `okres` [s czasu miasta] na obrót albo na drogę tam i z powrotem
  postoj  część okresu, którą część stoi na każdym końcu; `cien` — czy część rzuca cień (szybki wirnik nie rzuca)
  STAN    'stan-przesuw' i 'stan-obrot' jadą z położenia, które podaje gra (1 — miejsce z modelu, 0 — o `zakres` dalej), nie z zegara;
          `maska` — bity stanów (0–7), w których część w ogóle widać, 0 — zawsze; 'stoi' nie rusza się, służy samej masce
"""
import bpy, json, math, os
from mathutils import Vector
import tn_ksztalt
import tn_zielen

MAT = {
    'okladzina': (0.80, 0.74, 0.63), 'okladzina-2': (0.69, 0.64, 0.55), 'blacha-zebra': (0.69, 0.64, 0.55), 'okladzina-3': (0.58, 0.53, 0.46), 'lakier': (0.86, 0.83, 0.76),
    'lakier-2': (0.70, 0.67, 0.61), 'rama': (0.082, 0.088, 0.096), 'metal': (0.42, 0.43, 0.45), 'szklo': (0.05, 0.08, 0.09), 'zloto': (0.80, 0.52, 0.12),
    'dach': (0.58, 0.55, 0.50), 'nawierzchnia': (0.42, 0.38, 0.32), 'nawierzchnia-2': (0.20, 0.19, 0.18), 'beton': (0.55, 0.52, 0.47), 'okno': (0.36, 0.60, 0.64),
    'drzwi': (0.30, 0.28, 0.25), 'lampa': (1.0, 0.72, 0.42), 'lampa-cicha': (1.0, 0.80, 0.55), 'lampa-energii': (0.26, 0.92, 0.95), 'lampa-czerwona': (1.0, 0.075, 0.04), 'izolator': (0.10, 0.34, 0.36), 'sciek': (0.20, 0.24, 0.24), 'solar': (0.03, 0.05, 0.10), 'szklo-hali': (0.45, 0.70, 0.74),
    'zar': (1.0, 0.45, 0.08), 'pasy': (0.78, 0.50, 0.06), 'plama': (0.42, 0.38, 0.32), 'woda-filtra': (0.05, 0.30, 0.36), 'woda-osad': (0.16, 0.17, 0.085),
    'woda-napowietrzana': (0.075, 0.22, 0.17), 'woda-filtra-brzeg': (0.075, 0.36, 0.37), 'woda-osad-brzeg': (0.17, 0.175, 0.075), 'woda-napowietrzana-brzeg': (0.10, 0.30, 0.21), 'woda-piana': (0.42, 0.52, 0.44), 'woda-struga': (0.045, 0.27, 0.30), 'szyba': (0.4, 0.6, 0.65), 'lampa-zielona': (0.14, 0.92, 0.42), 'lampa-niebieska': (0.10, 0.30, 1.0), 'lampa-biala': (0.80, 0.86, 0.95), 'struga': (0.45, 0.75, 1.0), 'zloto-karb': (0.80, 0.52, 0.12), 'zloto-ciche': (0.80, 0.50, 0.11), 'kwiat-czerwony': (0.60, 0.045, 0.040), 'kwiat-zolty': (0.80, 0.46, 0.04), 'flaga': (0.03, 0.15, 0.40), 'taxi': (0.56, 0.40, 0.20), 'drewno': (0.42, 0.26, 0.15), 'dywan-granat': (0.04, 0.10, 0.205), 'ladunek': (0.10, 0.70, 0.78), 'ladunek-niski': (1.0, 0.42, 0.07), 'boisko-1': (0.115, 0.235, 0.060), 'boisko-2': (0.085, 0.185, 0.048), 'boisko-linia': (0.80, 0.82, 0.78), 'tartan': (0.46, 0.15, 0.085), 'piasek': (0.62, 0.50, 0.32), 'guma-1': (0.06, 0.36, 0.40), 'guma-2': (0.72, 0.40, 0.08),
    'guma-3': (0.16, 0.17, 0.42), 'murawa-2': (0.085, 0.185, 0.048), 'linia': (0.80, 0.82, 0.78), 'skora': (0.55, 0.34, 0.23), 'ubranie-1': (0.10, 0.17, 0.30), 'ubranie-2': (0.52, 0.20, 0.09),
    'ubranie-3': (0.15, 0.29, 0.21), 'ubranie-4': (0.60, 0.53, 0.40), 'murawa-1': (0.115, 0.235, 0.06), 'zywoplot': (0.06, 0.125, 0.04), 'zywoplot-2': (0.095, 0.165, 0.05)
}

MAT.update(tn_zielen.MATERIALY)


class Budowla:
    def __init__(self, nr, nazwa, opis, dzialka, limit_wys, budzet, podstawa=None):
        self.nr, self.nazwa, self.opis, self.dzialka, self.limit_wys, self.budzet = nr, nazwa, opis, dzialka, limit_wys, budzet
        self.podstawa = podstawa        # False — model ma własny fundament w gruncie, bez cokołu strony; [x0, x1, y0, y1] — mniejszy cokół
        self.punkty, self.ruchy, self.czesci, self.lampy, self.rozciagane, self.roboty = [], {}, {0: [], 1: []}, [], {}, []

    def punkt(self, nazwa, poz, os_z=(0, 0, 1), **wl):
        """Punkt modelu; zajęta nazwa dostaje następny wolny numer: `M_wjazd_1` → `M_wjazd_2`, `M_wejscie` → `M_wejscie_2`."""
        zajete = {p[0] for p in self.punkty}
        if nazwa in zajete:
            poczatek, koniec = nazwa.rsplit('_', 1)
            rdzen = poczatek if koniec.isdigit() else nazwa
            nazwa = next('%s_%d' % (rdzen, k) for k in range(2, 99) if '%s_%d' % (rdzen, k) not in zajete)
        self.punkty.append((nazwa, Vector(poz), Vector(os_z).normalized(), wl))

    def lampa(self, x, y, z, moc=1.0, r2=1.0):
        """Lampa wnętrza za szybą: oświetla ściany zbudowane przy `S.wn = True`. Moc jest względna, eksport dobiera całość."""
        self.lampy.append([round(v, 3) for v in (x, y, z, moc, r2)])

    def robot(self, M, nr, ruch, element=None, cien=None):
        """Miejsce robota: stopy w początku `M`, przód −Y. Rysuje go `robotyBudowli.js`, w siatce modelu go nie ma. `nr` z tabeli `ROBOTY` (15 Pierścień, 16 Kapsuła,
        17 Nosiciel, 18 Smukły), `ruch`: 0 stoi, 1 idzie, 2 niesie, 3 pracuje, 4 ładuje się. `element` — część `ruch_…`, z którą jedzie. `cien` — ile metrów od stóp
        sięga jego cień (bez podania 1,3, w sam raz na półkę). Robota widocznego tylko w wybranym stanie przypnij do części `stoi` z maską, może nie mieć siatki."""
        p, k = M.to_translation(), M.to_3x3() @ Vector((0, -1, 0))
        q = [round(p.x, 3), round(p.y, 3), round(p.z, 3), round(math.atan2(k.y, k.x), 4), nr, ruch] + ([element] if element or cien else []) + ([cien] if cien else [])
        if q not in self.roboty:
            self.roboty.append(q)

    def modul(self, nazwa, x, y, szer, gleb, wys, opis, z=0.3):
        """Miejsce na dokupiony moduł (`M_modul_<nazwa>`): środek, wymiar w metrach, co daje. Moduł to osobny model w układzie TEJ budowli
        (ten sam początek), więc strona rysuje go z tym samym przekształceniem; to, co leży na miejscu bez modułu, ma się pod nim zmieścić."""
        self.punkt('M_modul_' + nazwa, (x, y, z), szerokosc=szer, glebokosc=gleb, wysokosc=wys, opis=opis)

    def ruch(self, nazwa, typ, srodek, os_, okres=0.0, zakres=0.0, postoj=0.0, rodzic=None, cien=True, opis='', maska=0, **stan):
        """`stan`: pola części jadących ze stanu budowli (`tylko`, `nasycenie`, `krok`, `cofniecie`, `schody`, `nachylenie`), jak w `ruchTn.js`."""
        self.ruchy[nazwa] = dict(typ=typ, srodek=Vector(srodek), os=Vector(os_).normalized(), okres=okres, zakres=zakres, postoj=postoj, rodzic=rodzic, cien=cien, opis=opis, maska=maska, stan=stan)

    def rozciaga(self, nazwa, progi):
        """Część między dwiema ruchomymi (maszt między stopą a głowicą): `progi` — [(z, nazwa ruchu albo None)], wierzchołek do wysokości `z`
        jedzie z podaną częścią, więc ściana sama się wydłuża."""
        self.rozciagane[nazwa] = [[z, r] for z, r in progi]

    def dodaj(self, lod, nazwa, siatka):
        """Siatka w układzie budowli; `ruch_*` dostaje początek w osi ruchu."""
        self.czesci[lod].append((nazwa, siatka))


def _material(nazwa):
    m = bpy.data.materials.get(nazwa)
    if not m:
        m = bpy.data.materials.new(nazwa)
        b = m.node_tree.nodes.get('Principled BSDF')
        b.inputs['Base Color'].default_value = (*MAT[nazwa.removeprefix('w-')], 1.0)
        b.inputs['Roughness'].default_value = 0.5
    return m


def _tr(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def zapisz_blisko(B, wy):
    """Poziom „blisko”: `<nazwa>-blisko.glb` obok modelu. Punkty, ruch i lampy opisuje JSON modelu, bo pochodzą z tego samego skryptu."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if tn_zielen.ZBIOR[0].trojkaty():
        B.dodaj(0, 'zielen', tn_zielen.ZBIOR[0])
    licz = {}
    for nazwa, S in B.czesci[0]:
        o = S.gotowa(nazwa, _material)
        bpy.context.scene.collection.objects.link(o)
        if nazwa in B.ruchy:
            c = B.ruchy[nazwa]['srodek']
            for v in o.data.vertices:
                v.co -= c
            o.location = c
        licz[nazwa] = _tr(o)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(wy, B.nazwa + '-blisko.glb'), export_format='GLB', use_selection=True, export_apply=True, export_extras=True, export_yup=True,
                              export_cameras=False, export_lights=False, export_animations=False)
    print('BLISKO %s: %d trójkątów, w tym zieleń %d' % (B.nazwa, sum(licz.values()), licz.get('zielen', 0)), {k: v for k, v in licz.items() if v > 300})
    return licz


def zapisz(B, katalog):
    """Obiekty w scenie, <katalog>/<nr>-<nazwa>/: GLB modelu i LOD1, JSON, .blend."""
    wy = os.path.join(katalog, '%s-%s' % (B.nr, B.nazwa))
    os.makedirs(wy, exist_ok=True)
    if tn_ksztalt.POZIOM < 0:
        return zapisz_blisko(B, wy)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    obiekty, licz = {0: [], 1: []}, {}
    for lod in (0, 1):
        if tn_zielen.ZBIOR[lod].trojkaty():
            B.dodaj(lod, 'zielen', tn_zielen.ZBIOR[lod])
    for lod in (0, 1):
        for nazwa, S in B.czesci[lod]:
            o = S.gotowa(nazwa if lod == 0 else nazwa + '.lod1', _material)
            sc.collection.objects.link(o)
            if nazwa in B.ruchy:
                c = B.ruchy[nazwa]['srodek']
                for v in o.data.vertices:
                    v.co -= c
                o.location = c
            obiekty[lod].append((nazwa, o))
            if lod == 0:
                licz[nazwa] = _tr(o)
    puste = []
    for nazwa, poz, os_z, wl in B.punkty:
        e = bpy.data.objects.new(nazwa, None)
        e.location, e.rotation_euler = poz, os_z.to_track_quat('Z', 'Y').to_euler()
        for k, v in wl.items():
            e[k] = v
        sc.collection.objects.link(e)
        puste.append(e)
    bpy.context.view_layer.update()
    mn, mx = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for _, o in obiekty[0]:
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            for i in range(3):
                mn[i], mx[i] = min(mn[i], w[i]), max(mx[i], w[i])
    suma = {lod: dict(trojkaty=sum(_tr(o) for _, o in obiekty[lod]), wierzcholki=sum(len(o.data.vertices) for _, o in obiekty[lod])) for lod in (0, 1)}
    ziel = {lod: sum(_tr(o) for n, o in obiekty[lod] if n == 'zielen') for lod in (0, 1)}
    pliki = {0: B.nazwa + '.glb', 1: B.nazwa + '-lod1.glb'}
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(wy, B.nazwa + '.blend'))
    for lod in (0, 1):
        inne = [(n, o) for n, o in obiekty[1 - lod]]
        for n, o in inne:
            o.name = 'x-' + o.name
        for n, o in obiekty[lod]:
            o.name = n
        bpy.ops.object.select_all(action='DESELECT')
        for _, o in obiekty[lod]:
            o.select_set(True)
        for e in puste:
            e.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(wy, pliki[lod]), export_format='GLB', use_selection=True, export_apply=True, export_extras=True, export_yup=True,
                                  export_cameras=False, export_lights=False, export_animations=False)
    okr = lambda v, n=4: [round(c, n) for c in v]
    opis = dict(umowa='tn-1', uv1_v='w-gore', zloto='wymiar', nr=B.nr, nazwa=B.nazwa, budowla=B.opis, plik=pliki[0], plik_lod1=pliki[1],
                uklad='Blender: +Z gora, 1 j. = 1 m, poczatek = srodek dzialki na gruncie, front = -Y; plik glTF: +Y gora',
                dzialka=list(B.dzialka), rzut=[round(mx.x - mn.x, 2), round(mx.y - mn.y, 2)], zakres=dict(min=okr(mn, 2), max=okr(mx, 2)), wysokosc=round(mx.z, 2),
                limit_wysokosci=B.limit_wys, lod0=suma[0], lod1=suma[1], budzet=dict(lod0=B.budzet[0], lod1=B.budzet[1], **({'blisko': B.budzet[2]} if len(B.budzet) > 2 else {})), zielen=dict(lod0=ziel[0], lod1=ziel[1], limit=tn_zielen.limit(*B.dzialka)), trojkaty_wg_czesci=licz,
                punkty=[dict(nazwa=n, pozycja=okr(p, 3), os_z=okr(z, 3), wlasciwosci=wl) for n, p, z, wl in B.punkty],
                ruchome=[dict(nazwa=n, poczatek=okr(r['srodek']), rodzic=r['rodzic'], opis=r['opis'],
                              ruch=dict(typ=r['typ'], os=okr(r['os'], 5), okres=r['okres'], zakres=r['zakres'], postoj=r['postoj'], cien=r['cien'], **({'maska': r['maska']} if r['maska'] else {}), **{k: round(v, 5) for k, v in r['stan'].items()})) for n, r in B.ruchy.items()])
    if B.lampy:
        opis['lampy'] = B.lampy
    if B.roboty:
        opis['roboty'] = B.roboty
    if B.podstawa is not None:
        opis['podstawa'] = B.podstawa
    if B.rozciagane:
        opis['rozciaga'] = B.rozciagane
    json.dump(opis, open(os.path.join(wy, B.nazwa + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('BUDOWLA %s: LOD0 %d / %d, LOD1 %d / %d, zakres %s … %s' % (B.nazwa, suma[0]['trojkaty'], B.budzet[0], suma[1]['trojkaty'], B.budzet[1], okr(mn, 1), okr(mx, 1)))
    print('CZĘŚCI', licz)
    for lod in (0, 1):
        razem = B.budzet[lod] + (tn_zielen.limit(*B.dzialka)[lod] if ziel[lod] else 0)
        if suma[lod]['trojkaty'] > razem:
            print('!! LOD%d ponad budżet: %d / %d (z zielenią)' % (lod, suma[lod]['trojkaty'], razem))
    if mx.z > B.limit_wys:
        print('!! wyżej niż limit')
    return opis
