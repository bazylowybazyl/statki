# OBIEKT PRÓBNY SZKŁA: wycinek promenady jachtu „Stella Nova” (szklany dach nad kawiarnią, ogrodami, basenami i barem)
# jako mały okręt na szkielecie — GLB płyt, szkielet-fizyka.json i plyty.json w formacie `assets/statki-szkielet/<model>/`.
#   "C:/Program Files/Blender Foundation/Blender 5.0/blender.exe" -b --factory-startup <jacht-tn.blend> --python-exit-code 1 \
#       --python scripts/blender/proba_szkla.py -- assets/statki-szkielet/proba-szkla .tmp/hullfall-lod
#   potem: node scripts/hullfall-lod.mjs proba-szkla; node scripts/hullfall-lod-posredni.mjs proba-szkla
# Sceny jachtu skrypt NIE zapisuje (sama tylko do odczytu). Kontrakt szyby (reguła `szklo`): materiał „… • szyba…”, JEDEN
# arkusz z normalną na zewnątrz, osobny obiekt na taflę; żadnego domykania szyb w skrzynki.
import bpy, bmesh, sys, os, json, math
import numpy as np
from mathutils import Vector

ARG = sys.argv[sys.argv.index('--') + 1:]; WY = os.path.abspath(ARG[0]); os.makedirs(WY, exist_ok=True)
LOD = os.path.abspath(ARG[1]) if len(ARG) > 1 else None   # katalog GLB uproszczonych (np. .tmp/hullfall-lod)
X0, X1, SRODEK = 78.0, 183.0, Vector((130.5, 0.0, 4.0))      # wycinek sceny jachtu i jego środek (nowe zero)
WNETRZE = ['kawiarnia', 'ogród wodny', 'ogród', 'basen', 'jacuzzi', 'bar']
ZRODLA = {'poklad': ['Promenada ' + n for n in WNETRZE] + ['Promenada scena'], 'wyposazenie': ['Wyposażenie ' + n for n in WNETRZE],
          'sciany': ['Promenada ściany'], 'burta': ['Bark maski L', 'Bark maski P'], 'zrebnica': ['Zrębnica dachu L', 'Zrębnica dachu P'],
          'grzbiet': ['Grzbiet dachu'], 'zebro': ['Żebra dachu L', 'Żebra dachu P']}
# emisja świateł wnętrza w skali gry (scena Cycles ma własną ekspozycję)
EMISJA = {'cieplo': 2.2, 'pokoj': 1.1, 'pokoj_c': 0.9, 'pokoj_s': 0.9, 'woda': 0.28, 'swiatlo': 3.0, 'okno': 1.6}

for m in list(bpy.data.materials):                             # nazwy wolne dla kopii w eksporcie (bez końcówek „.001”)
    if '•' in m.name: m.name = 'źródło ' + m.name
dg = bpy.context.evaluated_depsgraph_get()
def krotka(m): return m.name.split('•')[-1].strip()
MAT = {}
def material(m):
    """Płaska kopia materiału (barwa z diffuse_color, metal i szorstkość z węzła) — to, co przenosi GLB."""
    k = krotka(m)
    if k in MAT: return MAT[k][0]
    n = bpy.data.materials.new(('TN • ' + k) if k.startswith('szyba') else k); n.use_nodes = True
    b = n.node_tree.nodes['Principled BSDF']; s = next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)
    def w(nazwa, dom): return dom if s is None or s.inputs[nazwa].is_linked else s.inputs[nazwa].default_value
    b.inputs['Base Color'].default_value = tuple(m.diffuse_color)
    b.inputs['Metallic'].default_value = w('Metallic', 0.0); b.inputs['Roughness'].default_value = max(0.12, w('Roughness', 0.45))
    if k in EMISJA:
        b.inputs['Emission Color'].default_value = tuple(m.diffuse_color); b.inputs['Emission Strength'].default_value = EMISJA[k]
    MAT[k] = (n, len(MAT)); return n
def nr(m): material(m); return MAT[krotka(m)][1]

def siatka(nazwa):
    o = bpy.data.objects[nazwa]; e = o.evaluated_get(dg); me = e.to_mesh()
    bm = bmesh.new(); bm.from_mesh(me); bm.transform(o.matrix_world)
    mapa = [nr(s.material) for s in e.material_slots] or [0]
    for f in bm.faces: f.material_index = mapa[min(f.material_index, len(mapa) - 1)]
    e.to_mesh_clear(); return bm
def tnij(bm, co, no, usun=None):
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-4, plane_co=co, plane_no=no,
                           clear_outer=usun == 'za', clear_inner=usun == 'przed')
def skladowe(bm):
    znane = set(); out = []
    for f0 in bm.faces:
        if f0 in znane: continue
        st = [f0]; znane.add(f0); c = []
        while st:
            f = st.pop(); c.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in znane: znane.add(g); st.append(g)
        out.append(c)
    return out
def kopiuj(sciany):
    out = bmesh.new(); vm = {}
    for f in sciany:
        vs = []
        for v in f.verts:
            if v not in vm: vm[v] = out.verts.new(v.co)
            vs.append(vm[v])
        try: g = out.faces.new(vs)
        except ValueError: continue
        g.material_index = f.material_index; g.smooth = f.smooth
    return out
SZYBY = lambda: {i for _, (m, i) in MAT.items() if '• szyba' in m.name}

GRUPY = {}                                               # nazwa grupy → lista bmeshy
def dodaj(klucz, sciany):
    if sciany: GRUPY.setdefault(klucz, []).append(kopiuj(sciany))

# --- żebra dachu: linia środkowa każdego łuku (węzły szkieletu) i podział dachu na pola
luki = {}
for n in ZRODLA['zebro']:
    bm = siatka(n)
    for c in skladowe(bm):
        P = np.array([v.co[:] for f in c for v in f.verts])
        if P[:, 0].max() - P[:, 0].min() > 30: continue
        luki.setdefault(round(float(P[:, 0].min()), 0), []).append(P)
    bm.free()
def linia(P2):
    P = np.concatenate(P2); y = float(np.abs(P[:, 1]).max()); out = []
    for t in np.linspace(-1, 1, 9):
        yy = t * (y - 0.35); m = np.abs(P[:, 1] - yy) < max(0.5, y * 0.06); out.append(P[m].mean(0))
    return np.array(out)
LUKI = [linia(luki[k]) for k in sorted(luki)]
LUKI = [L for L in LUKI if L[:, 0].min() > X0 + 0.5 and L[:, 0].max() < X1 + 2.5]
STACJE = [float((L[0, 0] + L[4, 0]) / 2) for L in LUKI]
print('łuki', len(LUKI), [round(s, 1) for s in STACJE])
def pole(x):
    return int(np.searchsorted(STACJE, x))
def plaszczyzna(L):
    """Pionowa płaszczyzna przez pół łuku: od osi do burty (łuki są skośne — lustrzane po obu stronach osi)."""
    d = L[8] - L[4]; return Vector(L[4]), Vector((-d[1], d[0], 0)).normalized()

# --- dach: zewnętrzny arkusz szkła pocięty na tafle (pole × strona × nad / pod podłużnicą)
rail = {}
for n in ('Szkło promenady L', 'Szkło promenady P'):
    bm = siatka(n); st = 1 if n.endswith('L') else -1
    tnij(bm, (X0, 0, 0), (1, 0, 0), 'przed'); tnij(bm, (X1, 0, 0), (1, 0, 0), 'za')
    zle = [f for f in bm.faces if f.normal.dot(Vector((0, f.calc_center_median().y, 6.0))) <= 0 or abs(f.normal.x) > 0.9]
    bmesh.ops.delete(bm, geom=zle, context='FACES')
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-3], context='FACES')
    for L in LUKI:
        co, no = plaszczyzna(L)
        if st < 0: no = Vector((no.x, -no.y, 0))
        tnij(bm, co, no)
    def ktore(p, st=st):                                  # numer pola dla punktu na skośnych łukach
        k = 0
        for L in LUKI:
            co, no = plaszczyzna(L); q = Vector((p.x, abs(p.y), 0)) - Vector((co.x, 0, 0)); no2 = Vector((no.x, no.y, 0))
            if no2.x < 0: no2 = -no2
            if q.dot(no2) > 0: k += 1
        return k
    for f in bm.faces: f.smooth = True
    pola = {}
    for f in bm.faces:
        c = f.calc_center_median(); k = ktore(c); La, Lb = LUKI[max(0, k - 1)], LUKI[min(len(LUKI) - 1, k)]
        granica = 0.5 * (abs(La[6, 1]) + abs(Lb[6, 1])) * 1.02
        pola.setdefault((k, abs(c.y) > granica), []).append(f)
    for (k, dol), fs in pola.items(): dodaj(('szyba', f'{k:02d}{"L" if st > 0 else "P"}{"d" if dol else "g"}'), fs)
    bm.free()

# --- reszta: duże składowe cięte w poprzek na pola, drobne do pola swojego środka
def rozloz(klasa, nazwy, strony=True, prog=12.0):
    for n in nazwy:
        bm = siatka(n); tnij(bm, (X0, 0, 0), (1, 0, 0), 'przed'); tnij(bm, (X1, 0, 0), (1, 0, 0), 'za')
        duze, male = [], []
        for c in skladowe(bm):
            xs = [v.co.x for f in c for v in f.verts]; (duze if max(xs) - min(xs) > prog else male).append(c)
        for c in male:
            if any(f.material_index in SZYBY() for f in c):                      # balustrady: z cienkiej skorupy zostaje jeden arkusz
                g = max(c, key=lambda f: f.calc_area()).normal.copy(); c = [f for f in c if f.normal.dot(g) > 0.5]
            p = sum((f.calc_center_median() for f in c), Vector()) / max(1, len(c))
            dodaj((klasa, f'{pole(p.x):02d}{("L" if p.y > 0 else "P") if strony else ""}'), c)
        if duze:
            b2 = kopiuj([f for c in duze for f in c])
            for s in STACJE: tnij(b2, (s, 0, 0), (1, 0, 0))
            if strony: tnij(b2, (0, 0, 0), (0, 1, 0))
            cz = {}
            for f in b2.faces:
                p = f.calc_center_median(); cz.setdefault((pole(p.x), ('L' if p.y > 0 else 'P') if strony else ''), []).append(f)
            for (k, s), fs in cz.items(): dodaj((klasa, f'{k:02d}{s}'), fs)
            b2.free()
        bm.free()
rozloz('poklad', ZRODLA['poklad']); rozloz('wyposazenie', ZRODLA['wyposazenie']); rozloz('sciany', ZRODLA['sciany'])
rozloz('burta', ZRODLA['burta']); rozloz('zrebnica', ZRODLA['zrebnica']); rozloz('grzbiet', ZRODLA['grzbiet'], False)
for n in ZRODLA['zebro']:                                # każdy łuk to jedna część na stronę, podłużnica cięta w polach
    bm = siatka(n); tnij(bm, (X0, 0, 0), (1, 0, 0), 'przed'); tnij(bm, (X1, 0, 0), (1, 0, 0), 'za'); st = n[-1]
    for c in skladowe(bm):
        xs = [v.co.x for f in c for v in f.verts]
        if max(xs) - min(xs) < 12: dodaj(('zebro', f'{pole(sum(xs) / len(xs)):02d}{st}'), c)
        else:
            b2 = kopiuj(c)
            for s in STACJE: tnij(b2, (s, 0, 0), (1, 0, 0))
            cz = {}
            for f in b2.faces: cz.setdefault(pole(f.calc_center_median().x), []).append(f)
            for k, fs in cz.items(): dodaj(('podluznica', f'{k:02d}{st}'), fs)
            b2.free()
    bm.free()

# --- własne dno i ściany czołowe (wycinek nie ma kadłuba): zamknięte płyty
KOSC, GRAFIT = nr(bpy.data.materials['źródło TN • kosc']), nr(bpy.data.materials['źródło TN • antracyt_j'])
b = siatka('Bark maski L'); PB = np.array([v.co[:] for v in b.verts]); b.free()
gl = np.concatenate([np.array([v.co[:] for v in q.verts]) for (kl, _), l in GRUPY.items() if kl == 'szyba' for q in l])
def burta(x):
    m = PB[np.abs(PB[:, 0] - x) < 4.0]; i = int(m[:, 1].argmax()); return float(m[i, 1]), float(m[i, 2])
def podloga(x): return 11.3 - (x - 78.0) * (11.3 + 1.6) / 105.0        # tarasy schodzą ku dziobowi
KR = [X0] + [s for s in STACJE if X0 + 3 < s < X1 - 3] + [X1]
def plyta(klasa, nazwa, rog, mat, gr=0.7):
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new(r) for r in rog]); f.material_index = mat
    bmesh.ops.solidify(bm, geom=[f], thickness=gr); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for q in bm.faces: q.material_index = mat; q.smooth = False
    GRUPY[(klasa, nazwa)] = [bm]
def przekroj(x):
    y, z = burta(x); zp = podloga(x); return dict(y=y, z=z, d=min(z, zp) - 5.5, yd=y * 0.62)
for i in range(len(KR) - 1):
    a, c = przekroj(KR[i]), przekroj(KR[i + 1]); xa, xc = KR[i], KR[i + 1]
    for s, st in ((1, 'L'), (-1, 'P')):
        plyta('polac', f'{i:02d}{st}', [(xa, s * a['y'], a['z']), (xc, s * c['y'], c['z']), (xc, s * c['yd'], c['d']), (xa, s * a['yd'], a['d'])], KOSC)
        plyta('dno', f'{i:02d}{st}', [(xa, s * a['yd'], a['d']), (xc, s * c['yd'], c['d']), (xc, 0, c['d']), (xa, 0, a['d'])], GRAFIT)
for nazwa, x in (('rufa', X0), ('dziob', X1)):
    p = przekroj(x); g = gl[np.abs(gl[:, 0] - x) < 0.6]; g = g[np.argsort(g[:, 1])]
    luk = [(x, float(q[1]), float(q[2])) for q in g[::max(1, len(g) // 24)]]
    plyta('sciana', nazwa, [(x, -p['yd'], p['d']), (x, -p['y'], p['z'])] + luk + [(x, p['y'], p['z']), (x, p['yd'], p['d'])], KOSC, 0.6)

# --- szkielet: łuki pod żebrami, dolna rama, ściągi; stężenia niesione przez tafle i żebra
W, B = [], []
def wezel(p):
    for i, q in enumerate(W):
        if (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2 < 0.05: return i
    W.append([float(v) for v in p]); return len(W) - 1
def belka(a, b, kl, w, ob=None):
    if a == b or any({e['a'], e['b']} == {a, b} for e in B): return
    e = dict(a=a, b=b, klasa=kl, przekroj=dict(rodzaj='dwuteownik', w=w, h=w), masa=None, zrodlo=[], dodana=True, rola='rama')
    if ob: e['obiekt'] = ob; e['rola'] = 'niesione'
    B.append(e)
def lukXY(x):                                             # łuk na płaskim przekroju (ściany czołowe)
    g = gl[np.abs(gl[:, 0] - x) < 0.6]; y = float(np.abs(g[:, 1]).max()); out = []
    for t in np.linspace(-1, 1, 9):
        q = g[int(np.abs(g[:, 1] - t * y).argmin())]; out.append([x, t * (y - 0.4), float(q[2]) - 0.5])
    return np.array(out)
RAMY = [lukXY(X0 + 0.6)] + LUKI + [lukXY(X1 - 0.6)]; N = []
for k, L in enumerate(RAMY):
    xs = float(L[0, 0]); xc = float(L[4, 0]); p = przekroj(min(X1, max(X0, xs))); q = przekroj(min(X1, max(X0, xc)))
    ar = [wezel(v) for v in L]
    bk = [wezel((xs, s * (p['y'] - 0.8), p['z'] - 0.6)) for s in (-1, 1)]
    dn = [wezel((xs, s * (p['yd'] - 0.5), p['d'] + 0.9)) for s in (-1, 1)]; sr = wezel((xc, 0, q['d'] + 0.9)); pk = wezel((xc, 0, podloga(xc) - 2.2))
    N.append(dict(ar=ar, bk=bk, dn=dn, sr=sr, pk=pk))
def nazwaCz(kl, k): return f'czesc__{kl}-{k}'
for k, n in enumerate(N):
    for i in range(8): belka(n['ar'][i], n['ar'][i + 1], 'glowna', 0.42)
    for s in (0, 1):
        belka(n['ar'][0 if s == 0 else 8], n['bk'][s], 'glowna', 0.7); belka(n['bk'][s], n['dn'][s], 'glowna', 0.8); belka(n['dn'][s], n['sr'], 'glowna', 0.8)
        belka(n['bk'][s], n['pk'], 'drugorzedna', 0.6); belka(n['dn'][s], n['pk'], 'drugorzedna', 0.6); belka(n['ar'][0 if s == 0 else 8], n['pk'], 'drugorzedna', 0.5)
        belka(n['ar'][0 if s == 0 else 8], n['dn'][s], 'trzeciorzedna', 0.5)
    belka(n['sr'], n['pk'], 'drugorzedna', 0.6)
    if k:
        m = N[k - 1]
        for i in (0, 2, 4, 6, 8): belka(m['ar'][i], n['ar'][i], 'drugorzedna', 0.4)
        for s in (0, 1):
            belka(m['bk'][s], n['bk'][s], 'glowna', 0.7); belka(m['dn'][s], n['dn'][s], 'glowna', 0.8)
            belka(m['bk'][s], n['dn'][s], 'trzeciorzedna', 0.5); belka(m['dn'][s], n['sr'], 'trzeciorzedna', 0.5); belka(m['bk'][s], n['pk'], 'trzeciorzedna', 0.5)
            belka(m['ar'][0 if s == 0 else 8], n['bk'][s], 'trzeciorzedna', 0.5)
        belka(m['sr'], n['sr'], 'glowna', 0.8); belka(m['pk'], n['pk'], 'drugorzedna', 0.6); belka(m['pk'], n['sr'], 'trzeciorzedna', 0.5)
MODELU = len(B)

# --- obiekty wyjściowe
KLASY = {'polac': 1.3, 'dno': 1.1, 'sciana': 0.9}
RODZ = {'szyba': (0.45, 0.6, 'tafla szkła (jeden arkusz, materiał „… • szyba”)'), 'zebro': (1.2, 1.0, 'łuk dachu'), 'podluznica': (0.7, 0.8, 'podłużnica dachu'),
        'grzbiet': (0.9, 0.9, 'grzbiet dachu'), 'zrebnica': (1.0, 0.9, 'zrębnica dachu'), 'burta': (1.0, 0.8, 'poszycie barku'),
        'poklad': (1.0, 0.7, 'taras wnętrza'), 'wyposazenie': (0.6, 0.4, 'wyposażenie wnętrza'), 'sciany': (0.8, 0.6, 'ściany wnętrza')}
MW = np.array(W); kol = bpy.data.collections.new('eksport'); bpy.context.scene.collection.children.link(kol)
for o in bpy.context.scene.objects: o.select_set(False)
lista = sorted({id(m[0]): m for m in MAT.values()}.values(), key=lambda m: m[1])
def fps(P, n):
    i = [int(((P - P.mean(0)) ** 2).sum(1).argmax())]; d = ((P - P[i[0]]) ** 2).sum(1)
    while len(i) < n and d.max() > 1e-3: j = int(d.argmax()); i.append(j); d = np.minimum(d, ((P - P[j]) ** 2).sum(1))
    return P[i]
OBIEKTY = []; trr = 0
for (kl, nz), lb in sorted(GRUPY.items()):
    bm = bmesh.new()
    for q in lb: me = bpy.data.meshes.new('t'); q.to_mesh(me); bm.from_mesh(me); bpy.data.meshes.remove(me)
    if kl == 'szyba': bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.002)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    if len(bm.faces) < 2: continue
    P = np.array([v.co[:] for v in bm.verts]); pole2 = sum(f.calc_area() for f in bm.faces); lo, hi = P.min(0), P.max(0)
    typ = 'plyta' if kl in KLASY else 'czesc'; nazwa = f'{typ}__{kl}-{nz}'
    bm.transform(__import__('mathutils').Matrix.Translation(-SRODEK)); me = bpy.data.meshes.new(nazwa); bm.to_mesh(me); trr += len(bm.faces)
    uz = sorted({f.material_index for f in bm.faces}); bm.free()
    for i in uz: me.materials.append(lista[i][0])
    ix = {i: k for k, i in enumerate(uz)}; mi = np.empty(len(me.polygons), dtype=np.int32); me.polygons.foreach_get('material_index', mi)
    me.polygons.foreach_set('material_index', np.array([ix[int(v)] for v in mi], dtype=np.int32))
    o = bpy.data.objects.new(nazwa, me); kol.objects.link(o); o.select_set(True)
    moc = []
    for p in fps(P, 8):
        d = np.sqrt(((MW - p) ** 2).sum(1)); j = int(d.argmin()); moc.append(dict(punkt=[round(float(v), 3) for v in p - np.array(SRODEK)], wezel=j, odleglosc=round(float(d[j]), 2)))
    if len({m['wezel'] for m in moc}) < 3:                # drobna część: trzy najbliższe węzły pod jej środkiem
        c = (lo + hi) / 2; d = np.sqrt(((MW - c) ** 2).sum(1))
        for j in np.argsort(d)[:3]: moc.insert(0, dict(punkt=[round(float(v), 3) for v in c - np.array(SRODEK)], wezel=int(j), odleglosc=round(float(d[j]), 2)))
    moc = moc[:8]
    wy, ge = (KLASY[kl], 1.0) if typ == 'plyta' else RODZ[kl][:2]
    OBIEKTY.append(dict(nazwa=nazwa, typ=typ, klasa=kl, pole=round(pole2 / 2, 1), poleSiatki=round(pole2, 1), objetosc=round(pole2 * 0.3, 1), masa=round(pole2 * 0.3 * ge, 1),
        srodek=[round(float(v), 3) for v in (lo + hi) / 2 - np.array(SRODEK)], pudlo=dict(min=[round(float(v), 3) for v in lo - np.array(SRODEK)], max=[round(float(v), 3) for v in hi - np.array(SRODEK)]),
        trojkaty=len(me.polygons), zamknieta=typ == 'plyta', wytrzymaloscMocowania=wy, mocowania=moc, mocowaniaWazne=len(moc), wezlyRozne=len({m['wezel'] for m in moc}), obiektSceny=kl))
# stężenia: przekątne pól niosą tafle, burty, dno i tarasy; płaskość łuków — ich żebra
def niesie(a, b, ob): belka(a, b, 'stezenie', 2.4, ob)
for o in OBIEKTY:
    w = list(dict.fromkeys(m['wezel'] for m in o['mocowania']))
    if o['klasa'] in ('szyba', 'polac', 'dno', 'poklad', 'burta', 'sciana', 'zrebnica'):
        for i in range(len(w)):
            for j in range(i + 1, len(w)): niesie(w[i], w[j], o['nazwa'])
zeb = {o['nazwa'] for o in OBIEKTY if o['klasa'] == 'zebro'}
for k, n in enumerate(N):
    a = n['ar']; xm = float(np.mean([W[i][0] for i in a]))
    for s, st, ii in ((0, 'P', (0, 1, 2, 3, 4)), (1, 'L', (8, 7, 6, 5, 4))):
        ob = min((o for o in OBIEKTY if o['klasa'] in ('zebro', 'sciana') and (o['klasa'] == 'sciana' or o['nazwa'].endswith(st))),
                 key=lambda o: abs(o['srodek'][0] + SRODEK.x - xm))['nazwa']
        for i, j in ((0, 2), (0, 3), (0, 4), (1, 3), (1, 4), (2, 4)): niesie(a[ii[i]], a[ii[j]], ob)
        niesie(a[ii[2]], n['pk'], ob); niesie(a[4], n['pk'], ob)
UKLAD = '+X dziób, +Y lewa burta, +Z góra, j. gry (układ Blendera; glTF: x = x, y = z, z = −y)'
Wz = [[round(p[i] - SRODEK[i], 3) for i in range(3)] for p in W]
json.dump(dict(uklad=UKLAD, model='proba-szkla', opis='Obiekt próbny szkła: wycinek promenady jachtu Stella Nova (scripts/blender/proba_szkla.py).',
    wezly=Wz, belki=B, liczbaBelekModelu=MODELU, przekroje={}, liczby=dict(wezly=len(W))), open(os.path.join(WY, 'szkielet-fizyka.json'), 'w', encoding='utf-8'), ensure_ascii=False)
json.dump(dict(plik='proba-szkla-plyty.glb', model='proba-szkla', uklad=UKLAD, progMocowania=14.0, regulaMocowan='mocowanie = najbliższy węzeł',
    klasyPancerza={k: dict(opis=k, grubosc='jak w modelu', wytrzymaloscMocowania=v, gestosc=1.0) for k, v in KLASY.items()},
    rodzajeCzesci={k: dict(opis=v[2], mocowanie=v[0], gestosc=v[1]) for k, v in RODZ.items()}, bezMocowania=[], obiekty=OBIEKTY),
    open(os.path.join(WY, 'plyty.json'), 'w', encoding='utf-8'), ensure_ascii=False)
def eksport(plik):
    bpy.ops.export_scene.gltf(filepath=plik, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_texcoords=False,
        export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False)
eksport(os.path.join(WY, 'proba-szkla-plyty.glb'))
if LOD:                                                  # siatki dla scripts/hullfall-lod.mjs (przypisanie trójkątów do płyt)
    os.makedirs(LOD, exist_ok=True); md = [o.modifiers.new('d', 'DECIMATE') for o in kol.objects]
    for l, r in ((1, 0.16), (2, 0.04)):
        for m in md: m.ratio = 1.0 if len(m.id_data.data.polygons) < 24 else r
        eksport(os.path.join(LOD, f'proba-szkla-lod{l}.glb'))
dl = [m['odleglosc'] for o in OBIEKTY for m in o['mocowania']]
print('PROBA obiektów', len(OBIEKTY), 'szyb', sum(o['klasa'] == 'szyba' for o in OBIEKTY), 'trójkątów', trr, 'węzłów', len(W), 'belek', MODELU, 'stężeń', len(B) - MODELU, 'mocowania max', max(dl))
