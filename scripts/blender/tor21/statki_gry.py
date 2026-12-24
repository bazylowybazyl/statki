# STATKI NA PASACH BOCZNYCH TORU, krok 1 z 2: te same kadłuby, które w scenie trasy stoją na platformach (`wspolne/statki.py`), jako surowe
# siatki dla gry: sam kształt widoczny z zewnątrz, barwa materiału i kod powierzchni toru w alfie. Krok 2: node scripts/tor21-statki.mjs.
#   "$B" -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/statki_gry.py [-- jacht,kurier]
# Bez karty, ok. pół minuty na statek. Modele źródłowe: .tmp/blender/tor21/baza/statki/<nazwa>.blend (robi je `statki.py`).
# Wynik: .tmp/blender/tor21/statki-surowe/<nazwa>.bin + .json. Osie statku: +X dziób, +Y lewa burta, +Z góra; zero modelu jak w `statki.kadlub`.
import json
import sys
from pathlib import Path
import numpy as np
import bpy
TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(TU / 'wspolne'))
bpy.ops.wm.read_factory_settings(use_empty=True)
import baza                                                                  # noqa: E402
import statki                                                                # noqa: E402
from mathutils.bvhtree import BVHTree                                        # noqa: E402

NAZWY = ('jacht', 'liniowiec', 'kurier', 'fregata', 'niszczyciel', 'atlas', 'frachtowiec', 'pancernik', 'aquila')      # cztery ostatnie: wielki pas powrotny
WY = baza.REPO / '.tmp/blender/tor21/statki-surowe'
KIERUNKI, KROK = 96, dict(jacht=1.3, liniowiec=1.5, kurier=.25, fregata=.5, niszczyciel=.8, atlas=3.2, frachtowiec=2.0, pancernik=1.5, aquila=3.4)
ARG = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def okno(m): return 'szyba' in m.name or m.name.split('.')[0].endswith('szklo')


def zgaszony(m):
    """Żar dyszy: na platformie silniki są wyłączone."""
    n = m.name.split('• ')[-1].split('.')[0].lower(); return n.startswith(('zar', 'atlaszar', 'silnik', 'plazma', 'dysza'))


def barwa_podpieta(m):
    """Barwa pancerza z plików gry: `_materialy_glb` podpina (1 + ton) · barwa, więc wartość domyślna gniazda nic nie mówi."""
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None); we = b and b.inputs['Base Color']
    if not we or not we.is_linked: return None
    f = we.links[0].from_node; return next((np.array(i.default_value[:3]) for i in f.inputs if i.enabled and not i.is_linked and i.type == 'VECTOR'), None) if f.type == 'VECT_MATH' else None


def surowe(nazwa):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    o = baza._atlas_wzor() if nazwa == 'atlas' else statki.wczytaj(nazwa); me = o.data; v = statki._wym(o).astype(np.float64); t, mi = statki._trojkaty(me); mats = list(me.materials)
    wid = statki._widoczne(v, t, BVHTree.FromPolygons(v.tolist(), t.tolist()), KIERUNKI, KROK[nazwa])
    alb, em, _ = statki._barwy_materialow(mats); kol = np.zeros((len(mats), 4)); szkla = np.array([okno(m) for m in mats])
    for i, m in enumerate(mats):
        if (q := barwa_podpieta(m)) is not None: alb[i] = q
        if szkla[i]: kol[i] = (.02, .035, .045, .47 if m.name.split('• ')[-1].split('.')[0] == 'szyba' else .35)      # szklany dach: ciepłe wnętrze, okno w burcie: pokoje
        elif zgaszony(m): kol[i] = (.035, .036, .040, 0)                            # statek jedzie na mocy platformy (użytkownik 2026-12-23: „nie uzywamy silnikow statku”)
        elif em[i].max() > .05: kol[i] = (*np.minimum(em[i] / 2.94, 1), 1.0)       # kod 1,0 świeci barwą × 2,94
        else: kol[i] = (*np.clip(alb[i], 0, 1), 0)
    ln = np.empty(3 * len(me.loops), np.float32); me.corner_normals.foreach_get('vector', ln); lt = np.empty(3 * len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('loops', lt)
    p, n, c = v[t[wid]].reshape(-1, 3).astype('<f4'), ln.reshape(-1, 3)[lt.reshape(-1, 3)[wid]].reshape(-1, 3).astype('<f4'), np.repeat(kol[mi[wid]], 3, 0)
    # fregata, niszczyciel i jacht mają w dyszach ten sam świecący rdzeń co na grzbiecie: gaśnie tylko ten na rufie
    rdz = np.array([m.name.split('• ')[-1].lower().startswith('rdzen') for m in mats])[mi[wid]]; xs = p[:, 0].reshape(-1, 3).mean(1); c[np.repeat(rdz & (xs < v[:, 0].min() + .25 * np.ptp(v[:, 0])), 3)] = (.035, .036, .040, 0)
    if 'Color' in me.color_attributes and nazwa in ('fregata', 'niszczyciel', 'kurier', 'frachtowiec', 'pancernik', 'aquila'):      # ton panelu z plików gry, siła jak w `_materialy_glb`
        a = me.color_attributes['Color']; q = np.empty(4 * len(a.data), np.float32); a.data.foreach_get('color', q); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li)
        ton = q.reshape(-1, 4)[(li if a.domain == 'POINT' else np.arange(len(li)))[lt.reshape(-1, 3)[wid].ravel()], 0] * 2 - 1; zw = c[:, 3] == 0; c[zw, :3] *= (1 + ton[zw, None] * .17)
    p[:, 2] += 0; c = np.clip(c, 0, 1).astype('<f4'); WY.mkdir(parents=True, exist_ok=True); pola, od = {}, 0
    with open(WY / f'{nazwa}.bin', 'wb') as f:
        for k, tab, sz in (('p', p, 3), ('n', n, 3), ('c', c, 4)): b = tab.tobytes(); f.write(b); pola[k] = [od, sz]; od += len(b)
    (WY / f'{nazwa}.json').write_text(json.dumps(dict(id=nazwa, warstwy=dict(bryla=dict(narozniki=len(p), pola=pola)), modul='statki', odmiana=nazwa, rodzaj='statek', dlugosc=float(np.ptp(v[:, 0])),
        materialy=sorted({m.name for i, m in enumerate(mats) if (mi[wid] == i).any()})), ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'→ {nazwa}: {int(wid.sum())} z {len(t)} trójkątów, od {v.min(0).round(1)} do {v.max(0).round(1)}', flush=True)


from blokada import LekkaPraca                                            # noqa: E402
with LekkaPraca():
    for n in ARG[0].split(',') if ARG else NAZWY: surowe(n)
