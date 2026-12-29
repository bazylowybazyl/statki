# Budowle OSOBNE city buildera (usługi i media: stacja mediów, magazyn, elektrownia, komisariat, straż, szpital…) z paczki
# modelarza (`oddanie/<nr>-<nazwa>/<nazwa>.glb` + `<nazwa>-lod1.glb` + `<nazwa>.json`, materiały Principled o nazwach ról —
# zlecenie `.tmp/paczka-budynki-tn/CZYTAJ-NAJPIERW.md`) → UMOWA tn-1 strony budowy (`dema/budowa-miasta/budowleTn.js`):
# węzły `lod0` / `lod1`, atrybuty uv (metry), uv1 (moduł 0..1 tafli), COLOR_0 (barwa × 0,5 | AO), `_rola` (rola, id), `_par`.
#
#   blender --factory-startup -b --python scripts/blender/budowle_osobne_tn.py -- <folder oddania> <katalog wyjścia>
#           [ao=1] [probki=32] [tylko=magazyn,szpital] [poziom=blisko]
#
# Wynik: `<katalog>/tn-bo-<nazwa>.glb` + `.json` i spis `spis-osobne.json` (dopisywany — przebieg z `tylko=` zostawia resztę).
# RUCH (2026-12-27): części z polem `ruch` w JSON źródła (`scripts/blender/budowle-miasta/tn_budowla.py`) dostają atrybut `_ruch`
# (numer od 1 z listy `ruch` w JSON wyniku, 0 — stoi). Obraca i przesuwa je materiał z zegara miasta (`dema/budowa-miasta/ruchTn.js`),
# strona bez tego modułu pokazuje je nieruchome. Druga warstwa UV źródła („metry”) zastępuje rzut płyt na oś (łuki, tarcze).
# Pole `podstawa` JSON-a: false — model ma własny fundament i nie dostaje cokołu, [x0, x1, y0, y1] — cokół mniejszy niż model.
# POZIOM „BLISKO” (2026-12-28): `poziom=blisko` bierze `<nazwa>-blisko.glb` ze źródła i robi z niego osobny plik `tn-bo-<nazwa>-blisko.glb`
# z jedną siatką `blisko`; do JSON-a modelu dopisuje pole `blisko`. Plików lod0 / lod1 nie dotyka. Zacienienie liczy `przelicz_ao.py`.
# Barwy ról jak w fabrykach i blokach tn-1 (pomiar COLOR_0 w `tn2/`), nie z materiałów paczki — te są dobrane pod render
# EEVEE i w grze odstawałyby od zabudowy stref; odcienie `okladzina-2` / `-3` zostają jako stosunek do `okladzina`.
import bpy, sys, os, re, json, glob, math, time, hashlib
import numpy as np
from mathutils import Vector

A = sys.argv[sys.argv.index('--') + 1:]
ZRODLO = os.path.abspath(A[0]); OUT = os.path.abspath(A[1]); P = dict(a.split('=', 1) for a in A[2:])
AO = int(P.get('ao', 1)); PROBKI = int(P.get('probki', 32)); AO_DYST = float(P.get('aodyst', 2.5))
TYLKO = set(P['tylko'].split(',')) if P.get('tylko') else None
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
def log(*a): print('BO %6.1f s |' % (time.time() - T0), *a, flush=True)

# paleta umowy tn-1 (`PALETA_TN` w `materialTn.js`, kolejność = numer roli)
PALETA = ('okladzina', 'wneka', 'grafit', 'zloto', 'okno', 'okno-klatka', 'dach', 'nawierzchnia', 'urzadzenia', 'meble', 'panel-pv', 'swiatlo',
          'szklo', 'drzwi', 'swietlik', 'zielen', 'ekran', 'szyld', 'neon-cyjan', 'neon-magenta', 'neon-koral', 'neon-zloto', 'witryna',
          'okno-biuro', 'zar', 'para', 'lampa-ostrz', 'tasma', 'szklo-hali', 'plama', 'pasy', 'szyba')
R = {n: i for i, n in enumerate(PALETA)}

# barwy ról (liniowo) — średnie COLOR_0 × 2 fabryk `tn-f*` i bloków `tn-pz` (2026-12-12)
OKL = (0.99, 0.84, 0.66)
GRAFIT = (0.082, 0.088, 0.096)
RAMA_OKNA = (0.071, 0.074, 0.085)
NAW = (0.42, 0.38, 0.32)
J = (1.0, 1.0, 1.0)
# materiał paczki → (rola, barwa, tafla: (krok szprosów [m] albo None) | None, par stały)
# TAFLA: wyspa trójkątów materiału = jedna tafla — uv1 0..1 i (W, H) z rzutu wyspy na jej płaszczyznę (umowa paczki:
# tafla = czworokąt z UV 0..1; rzut daje to samo i nie zależy od UV modelarza), N = W / krok
MAPA = {
    'okladzina':    ('okladzina', OKL, None, (1.0, 1.0, 1.0)),
    'okladzina-2':  ('okladzina', tuple(c * 0.86 for c in OKL), None, (1.0, 1.0, 1.0)),
    'blacha-zebra': ('urzadzenia', tuple(c * 0.86 for c in OKL), None, (1.0, 0.0, 0.0)),      # żebrowana elewacja: bez spoin kamiennych bloków
    'okladzina-3':  ('okladzina', tuple(c * 0.72 for c in OKL), None, (1.0, 1.0, 1.0)),
    'rama':         ('grafit', GRAFIT, None, (1.0, 1.0, 1.0)),
    'metal':        ('urzadzenia', (0.62, 0.65, 0.68), None, (1.0, 0.0, 0.0)),
    'szklo':        ('szklo', (0.04, 0.055, 0.065), None, (1.0, 1.0, 1.0)),
    'zloto':        ('zloto', (0.857, 0.558, 0.13), None, (1.0, 1.0, 1.0)),
    'dach':         ('dach', (0.62, 0.58, 0.51), None, (1.0, 1.0, 1.0)),
    'nawierzchnia': ('nawierzchnia', NAW, None, (1.0, 1.0, 1.0)),
    'beton':        ('wneka', (0.55, 0.52, 0.47), None, (0.0, 0.0, 0.0)),
    # okna budowli usług: światło biura (pomieszczenia pracy, bez zasłon mieszkań)
    'okno':         ('okno-biuro', RAMA_OKNA, 1.1, None),
    'drzwi':        ('drzwi', RAMA_OKNA, 1.2, None),
    'lampa':        ('swiatlo', (0.92, 0.70, 0.42), None, (0.85, 0.32, 0.68)),
    'solar':        ('panel-pv', J, 1e9, None),
    'szklo-hali':   ('szklo-hali', RAMA_OKNA, 1.6, None),
    # przezroczysta szyba, za którą jest wnętrze (`dema/budowa-miasta/szkloMiasta.js`): jeden arkusz normalną na zewnątrz, każda tafla osobną wyspą
    'szyba':        ('szyba', RAMA_OKNA, 1.6, None),
    'zar':          ('zar', J, 1e9, None),
    'pasy':         ('pasy', NAW, 1e9, None),
    # gładki lakier bez siatki płyt (maszt, łopaty, obłe osłony) i światło przygaszone: znaczniki, końce łopat, oprawy na murku
    'lakier':       ('meble', (0.90, 0.80, 0.665), None, (0.0, 0.0, 0.0)),
    'lakier-2':     ('meble', (0.70, 0.63, 0.53), None, (0.0, 0.0, 0.0)),
    'lampa-cicha':  ('swiatlo', (0.95, 0.72, 0.44), None, (0.30, 0.15, 0.55)),
    # turkusowe światło urządzeń z energią (wskaźniki ogniw, lądowiska): widać je także w dzień
    # (barwa o połowę ciemniejsza, moc dwa razy większa: nocą to samo, a w słońcu jasna powierzchnia nie przekracza progu poświaty)
    'lampa-energii': ('swiatlo', (0.13, 0.46, 0.475), None, (0.68, 0.22, 1.0)),
    # taksówka powietrzna: kadłub jak w `dema/pojazdy-miasta` (`aerotaxi`), dach `zloto-ciche`
    'taxi':         ('meble', (0.56, 0.40, 0.20), None, (0.0, 0.0, 0.0)),
    # rabaty i flagi ratusza
    'kwiat-czerwony': ('meble', (0.60, 0.045, 0.040), None, (0.0, 0.0, 0.0)), 'kwiat-zolty': ('meble', (0.80, 0.46, 0.04), None, (0.0, 0.0, 0.0)),
    'flaga':        ('meble', (0.030, 0.150, 0.400), None, (0.0, 0.0, 0.0)), 'dywan-granat': ('meble', (0.040, 0.100, 0.205), None, (0.0, 0.0, 0.0)),
    # duże złote powierzchnie (bieguny baterii): rola `zloto` świeciłaby nocą całą płaszczyzną
    'zloto-ciche':  ('urzadzenia', (0.80, 0.50, 0.11), None, (1.0, 0.0, 0.0)),
    # pole paska naładowania: duża powierzchnia, więc świeci słabiej niż linie; ostatnie pole bursztynowe
    'ladunek':      ('swiatlo', (0.10, 0.70, 0.78), None, (0.15, 0.22, 1.0)), 'ladunek-niski': ('swiatlo', (1.0, 0.42, 0.07), None, (0.20, 0.25, 1.0)),
    'zloto-karb':   ('zloto', (0.857, 0.558, 0.13), None, (1.0, 1.0, 1.0)),      # złote płytki brzegu monety (osobne wyspy, bez ramy tafli)
    # zieleń medyczna: krzyż przychodni na dachu i przy wejściu
    'lampa-zielona': ('swiatlo', (0.14, 0.92, 0.42), None, (0.36, 0.40, 0.85)),
    'lampa-czerwona': ('swiatlo', (1.0, 0.075, 0.04), None, (0.44, 0.45, 0.85)),      # awaria: urwana linia albo rura
    'izolator':     ('urzadzenia', (0.10, 0.34, 0.36), None, (1.0, 0.0, 0.0)),      # szklane izolatory linii energetycznej
    'sciek':        ('urzadzenia', (0.20, 0.24, 0.24), None, (1.0, 0.0, 0.0)),      # rura ze ściekami, obok jasnej z wodą
    'lampa-niebieska': ('swiatlo', (0.10, 0.30, 1.0), None, (0.46, 0.40, 0.85)),      # policja: obrys posterunku, gwiazda, kogut
    'lampa-biala':  ('swiatlo', (0.80, 0.86, 0.95), None, (0.17, 0.10, 1.0)),      # znaki na dachach: za dnia biała farba, nocą świecą
    'struga':       ('swiatlo', (0.42, 0.72, 1.0), None, (1.1, 1.0, 1.0)),      # płomień silników lądowania
    # nawierzchnie szkolne i placu zabaw
    # boisko: zwykła trawa, bo świecąca murawa zostawiała ludzi i bramki czarne; nocą oświetlają ją lampy masztów (światło miasta)
    'boisko-1':     ('zielen', (0.115, 0.235, 0.060), None, (1.0, 1.0, 1.0)), 'boisko-2': ('zielen', (0.085, 0.185, 0.048), None, (1.0, 1.0, 1.0)),
    'boisko-linia': ('zielen', (0.80, 0.82, 0.78), None, (1.0, 1.0, 1.0)),
    'tartan':       ('meble', (0.46, 0.15, 0.085), None, (0.0, 0.0, 0.0)), 'piasek': ('meble', (0.62, 0.50, 0.32), None, (0.0, 0.0, 0.0)),
    'guma-1':       ('meble', (0.06, 0.36, 0.40), None, (0.0, 0.0, 0.0)), 'guma-2': ('meble', (0.72, 0.40, 0.08), None, (0.0, 0.0, 0.0)),
    'guma-3':       ('meble', (0.16, 0.17, 0.42), None, (0.0, 0.0, 0.0)),
    # ludzie: skóra i ubrania, matowe
    'skora':        ('meble', (0.55, 0.34, 0.23), None, (0.0, 0.0, 0.0)), 'ubranie-1': ('meble', (0.10, 0.17, 0.30), None, (0.0, 0.0, 0.0)),
    'ubranie-2':    ('meble', (0.52, 0.20, 0.09), None, (0.0, 0.0, 0.0)), 'ubranie-3': ('meble', (0.15, 0.29, 0.21), None, (0.0, 0.0, 0.0)),
    'ubranie-4':    ('meble', (0.60, 0.53, 0.40), None, (0.0, 0.0, 0.0)),
    # lustro wody w zbiornikach budowli: rola szkła (gładkie, odbija niebo), barwa przy brzegu; w głąb przechodzi w `GLEBIA`.
    # Czysta, nieoczyszczona i mieszana z powietrzem, z pianą. `woda` bez dopisku to jasny basen rozrywki z `role_tn.py`
    'woda-filtra':  ('szklo', (0.075, 0.36, 0.37), None, (1.0, 1.0, 1.0)),
    'woda-osad':    ('szklo', (0.17, 0.175, 0.075), None, (1.0, 1.0, 1.0)),
    'woda-napowietrzana': ('szklo', (0.10, 0.30, 0.21), None, (1.0, 1.0, 1.0)),
    # pas przy brzegu podświetlony spod wody: blask (`_par.x`) gaśnie w głąb razem z barwą
    'woda-filtra-brzeg':  ('swiatlo', (0.075, 0.36, 0.37), None, (0.30, 0.06, 1.0)),
    'woda-osad-brzeg':    ('swiatlo', (0.17, 0.175, 0.075), None, (0.16, 0.06, 1.0)),
    'woda-napowietrzana-brzeg': ('swiatlo', (0.10, 0.30, 0.21), None, (0.26, 0.06, 1.0)),
    'woda-struga':  ('swiatlo', (0.045, 0.27, 0.30), None, (0.12, 0.12, 1.0)),      # wąskie koryta i kaskady, bez przejścia barwy
    'woda-piana':   ('swiatlo', (0.36, 0.50, 0.42), None, (0.05, 0.10, 1.0)),
    # posadzka z plamą światła lampy: za dnia zwykłe płyty, UV źródła (pierwsza warstwa) = położenie w kwadracie plamy
    'plama':        ('plama', NAW, None, (0.0, 1.0, 0.0)),
}
# barwa wody w głębi; położenie między brzegiem (0) a głębią (1) niesie U pierwszej warstwy UV źródła (`tn_elementy.lustro`)
GLEBIA = {'woda-filtra': (0.011, 0.115, 0.14), 'woda-osad': (0.060, 0.066, 0.030), 'woda-napowietrzana': (0.022, 0.115, 0.095)}
GLEBIA.update({k + '-brzeg': v for k, v in GLEBIA.items()})
# rozrywka (stadiony, kasyna, hotele): murawa, trybuny z widownią, ekrany, neony — `miasto-rozrywka/role_tn.py`
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'miasto-rozrywka'))
import role_tn
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'budowle-miasta'))
import zloto_wymiar
MAPA.update(role_tn.ROLE_ROZRYWKI)
LAMPA_OSTRZ = dict(barwa=(1.0, 0.6, 0.14), r=0.32, h=0.6)

# ------------------------------------------------------------------------------------------------ dane z siatek paczki

def trojkaty_obiektu(o, dg):
    """Trójkąty obiektu w układzie świata: dict tablic na narożnik (pozycja, normalna, uv) i na trójkąt (materiał, wierzchołki źródła)."""
    ev = o.evaluated_get(dg); me = ev.to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if n == 0: ev.to_mesh_clear(); return None
    lo = np.empty(n * 3, np.int64); me.loop_triangles.foreach_get('loops', lo)
    vi = np.empty(n * 3, np.int64); me.loop_triangles.foreach_get('vertices', vi)
    mi = np.empty(n, np.int64); me.loop_triangles.foreach_get('material_index', mi)
    co = np.empty(len(me.vertices) * 3, np.float64); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    cn = np.empty(len(me.loops) * 3, np.float64); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    M = np.array(o.matrix_world, np.float64); Rm = M[:3, :3]; Nm = np.linalg.inv(Rm).T
    pos = co[vi] @ Rm.T + M[:3, 3]
    nor = cn[lo] @ Nm.T; nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-12)
    # drugi plik (LOD1) w tej samej scenie dostaje nazwy materiałów z przyrostkiem `.001`
    nazwy = [re.sub(r'\.\d{3}$', '', s.material.name) if s.material else '' for s in o.material_slots]
    mat = [nazwy[k] if k < len(nazwy) else '' for k in mi]
    warstwa = lambda k: (lambda w: (me.uv_layers[k].data.foreach_get('uv', w), w.reshape(-1, 2)[lo])[1])(np.empty(len(me.loops) * 2, np.float64))
    metry = warstwa(1) if len(me.uv_layers) > 1 else None
    uvz = warstwa(0) if any(n == 'plama' or n in GLEBIA or isinstance(MAPA.get(n, (0,) * 4)[3], str) for n in nazwy) else None
    ev.to_mesh_clear()
    return dict(pos=pos, nor=nor, mat=mat, vi=vi.reshape(-1, 3), obiekt=o.name, metry=metry, uvz=uvz)

def wyspy(vi_tr):
    """Spójne składowe trójkątów (wspólne wierzchołki źródła) — union-find; zwraca etykietę na trójkąt."""
    n = len(vi_tr); rodz = list(range(n)); pierwszy = {}
    def f(a):
        while rodz[a] != a: rodz[a] = rodz[rodz[a]]; a = rodz[a]
        return a
    for t in range(n):
        for v in vi_tr[t]:
            v = int(v)
            if v in pierwszy:
                a, b = f(t), f(pierwszy[v])
                if a != b: rodz[a] = b
            else: pierwszy[v] = t
    return np.array([f(t) for t in range(n)])

def id_z(*liczby):
    h = hashlib.blake2s(('|'.join('%.2f' % x for x in liczby)).encode(), digest_size=4).digest()
    return 1 + int.from_bytes(h, 'little') % ((1 << 20) - 1)

def osie_tafli(n):
    """(t, b) tafli o normalnej n: ściana — t poziomo w prawo patrząc z zewnątrz, b w górę; poziom — t = +x."""
    Z = np.array([0.0, 0.0, 1.0])
    if abs(n[2]) < 0.7:
        t = np.cross(Z, n); t /= np.linalg.norm(t); b = np.cross(n, t); b /= np.linalg.norm(b)
    else:
        t = np.array([1.0, 0.0, 0.0]); t = t - n * np.dot(t, n); t /= np.linalg.norm(t); b = np.cross(n, t)
    return t, b

def uv_metry(pos, nf):
    """UV w metrach: rzut na płaszczyznę osi dominującej normalnej ściany (jak generator) — ściana: (wzdłuż, z)."""
    ax = np.argmax(np.abs(nf), axis=1)
    u = np.where(ax == 0, pos[:, 1], pos[:, 0])
    v = np.where(ax == 2, pos[:, 1], pos[:, 2])
    return np.stack([u, v], 1)

class Zbior:
    """Narożniki trójkątów z danymi umowy (przed scaleniem wierzchołków)."""
    def __init__(self): self.cz = []; self.ruch = 0; self.progi = []      # listy tablic: pos3 nor3 uv0 2 uv1 2 barwa3 rola id par3 ruch (19)
    def dodaj(self, pos, nor, uv0, uv1, barwa, rola, ident, par):
        k = len(pos)
        a = np.zeros((k, 19), np.float64)
        a[:, 0:3] = pos; a[:, 3:6] = nor; a[:, 6:8] = uv0; a[:, 8:10] = uv1; a[:, 10:13] = barwa
        a[:, 13] = rola; a[:, 14] = ident; a[:, 15:18] = par; a[:, 18] = self.ruch
        if self.progi: a[:, 18] = np.select([a[:, 2] <= z for z, _ in self.progi], [r for _, r in self.progi], self.progi[-1][1])      # część rozciągana: każdy pierścień jedzie ze swoją częścią
        self.cz.append(a)
    def tablica(self): return np.concatenate(self.cz, 0) if self.cz else np.zeros((0, 19))

def doswietl(D, lampy, tlo=0.09, oplyw=0.35, cel=0.22, sufit=0.36):
    """Wnętrza za szybą: moc światła (`par.x`) powierzchni oznaczonych `-1` z listy lamp [x, y, z, moc, r²]. Jasna dziesiąta część ma `cel`."""
    s = D[:, 14] == -1
    if not s.any(): return
    P, N, E = D[s, 0:3], D[s, 3:6], np.zeros(int(s.sum()))
    for x, y, z, moc, r2 in lampy:
        d = np.array((x, y, z)) - P; q = (d * d).sum(1)
        E += moc * np.clip(((d * N).sum(1) / np.sqrt(np.maximum(q, 1e-6)) + oplyw) / (1 + oplyw), 0, 1) / (q + r2)
    E = np.minimum(tlo * cel + E * cel / max(float(np.percentile(E, 90)), 1e-9), sufit)
    D[s, 15] = E; D[s, 14] = 0
    log('światło wnętrz: %d lamp, %d narożników, połowa %.3f, 90%% %.3f' % (len(lampy), len(E), float(np.median(E)), float(np.percentile(E, 90))))

def wymiar_zlota(D):
    """Szerokie złoto (`zloto`): UV modułu niosą szerokość całej płaszczyzny, bo strona przygasza je nocą do 0,35 m / wymiar; przy zerach
    świeci pełną mocą. Wąskie linie zostają bez zmian. Wzór i kontrola plików gry: `budowle-miasta/zloto_wymiar.py`. Włącza pole
    `zloto: 'wymiar'` w JSON-ie budowli."""
    s = np.flatnonzero(np.round(D[:, 13]) == R['zloto'])
    if not len(s): return
    T = D[s].reshape(-1, 3, D.shape[1]); uv, szer = zloto_wymiar.uv_zlota(T[:, :, 0:3], T[:, 0, 18])
    T[szer, :, 8:10] = uv[szer]; D[s] = T.reshape(-1, D.shape[1])
    log('szerokie złoto: %d z %d trójkątów' % (szer.sum(), len(T)))

def zbierz(obiekty, dg, punkty, daleka, ruchy={}, rozciaga={}, spod_z=-0.65):
    Z = Zbior(); nieznane = set(); spody = 0
    for o in obiekty:
        T = trojkaty_obiektu(o, dg)
        if T is None: continue
        pos, nor, vi = T['pos'], T['nor'], T['vi']
        nazwa_ = re.sub(r'\.\d{3}$', '', o.name); Z.ruch = ruchy.get(nazwa_, 0); Z.progi = [(z, ruchy.get(n, 0)) for z, n in rozciaga.get(nazwa_, ())]
        nt = len(vi)
        p3 = pos.reshape(nt, 3, 3)
        fn = np.cross(p3[:, 1] - p3[:, 0], p3[:, 2] - p3[:, 0]); pole = np.linalg.norm(fn, axis=1); fn /= np.maximum(pole[:, None], 1e-12)
        # spody przy gruncie (płyta placu, cokoły) — nie do zobaczenia z kamery nad gruntem
        spod = (fn[:, 2] < spod_z) & (p3[:, :, 2].max(1) < 2.5)      # z bliska tylko płaskie: spód rury widać z niskiej kamery
        spody += int(spod.sum())
        mats = np.array(T['mat'])
        for nm in sorted(set(mats.tolist())):
            wn = nm[2:] if nm.startswith('w-') else None      # powierzchnia wnętrza za szybą: `swiatlo` z mocą od lamp budowli (`doswietl`)
            if (wn or nm) not in MAPA: nieznane.add(nm); continue
            rola, barwa, krok, par0 = MAPA[wn or nm]
            if wn: rola, krok, par0, barwa = 'swiatlo', None, (0.0, 0.55, 1.0), tuple(c * q for c, q in zip(barwa, (1.0, 0.93, 0.82)))
            sel = np.where((mats == nm) & ~spod & (pole > 1e-10))[0]
            if not len(sel): continue
            c_pos = p3[sel].reshape(-1, 3); c_nor = nor.reshape(nt, 3, 3)[sel].reshape(-1, 3)
            c_fn = np.repeat(fn[sel], 3, 0)
            uv0 = uv_metry(c_pos, c_fn)
            if T['metry'] is not None:                       # własne metry tam, gdzie źródło je podało (pole z samymi zerami — rzut)
                m = T['metry'].reshape(nt, 3, 2)[sel]; jest = np.abs(m).max((1, 2)) > 1e-9
                uv0[np.repeat(jest, 3)] = m[jest].reshape(-1, 2)
            if isinstance(par0, str):                        # pole z własnym UV (trybuna, ekran, neon): każda wyspa osobno
                lab = wyspy(vi[sel]); uv1, par = role_tn.pole(np, par0, c_pos, T['uvz'].reshape(nt, 3, 2)[sel].reshape(-1, 2), lab)
                for L in np.unique(lab):
                    s_ = np.repeat(lab == L, 3); c = c_pos[s_].mean(0); k = int(s_.sum())
                    Z.dodaj(c_pos[s_], c_nor[s_], uv0[s_], uv1[s_], np.tile(barwa, (k, 1)), R[rola], id_z(c[0], c[1], c[2]), par[s_])
                continue
            if krok is None:
                k = len(c_pos)
                uv1 = T['uvz'].reshape(nt, 3, 2)[sel].reshape(-1, 2) if nm == 'plama' else np.zeros((k, 2))
                barwy = np.tile(barwa, (k, 1))
                pary = np.tile(np.array(par0, float), (k, 1))
                if nm in GLEBIA:
                    gl_ = np.clip(T['uvz'].reshape(nt, 3, 2)[sel].reshape(-1, 2)[:, :1], 0.0, 1.0); barwy = barwy * (1 - gl_) + np.array(GLEBIA[nm]) * gl_
                    if rola == 'swiatlo': pary[:, 0] *= (1 - gl_[:, 0]) ** 1.5
                Z.dodaj(c_pos, c_nor, uv0, uv1, barwy, R[rola], -1 if wn else 0, pary)
                continue
            lab = wyspy(vi[sel])
            for L in np.unique(lab):
                tr = sel[lab == L]
                q = p3[tr].reshape(-1, 3); qn = nor.reshape(nt, 3, 3)[tr].reshape(-1, 3)
                w = pole[tr]; n_ = (fn[tr] * w[:, None]).sum(0); n_ /= max(np.linalg.norm(n_), 1e-12)
                t, b = osie_tafli(n_)
                s = q @ t; r = q @ b
                W = max(s.max() - s.min(), 0.05); H = max(r.max() - r.min(), 0.05)
                uv1 = np.stack([(s - s.min()) / W, (r - r.min()) / H], 1)
                c = q.mean(0)
                if rola == 'pasy': par = (W, H, 0.0 if abs(n_[2]) > 0.7 else 2.0)            # pole na placu: rama + kreskowanie; ściana: pasy
                elif rola == 'zar': par = (1.0, 0.0, 0.0)
                elif rola == 'panel-pv': par = (W, H, 1.0)
                else: par = (W, H, float(max(1, round(W / krok))))
                ident = id_z(c[0], c[1], c[2]) if rola in ('okno', 'okno-biuro', 'szklo-hali', 'zar', 'drzwi', 'szyba') else 0
                k = len(q)
                Z.dodaj(q, qn, uv_metry(q, np.repeat(fn[tr], 3, 0)), uv1, np.tile(barwa, (k, 1)), R[rola], ident, np.tile(par, (k, 1)))
    Z.progi = []
    # punkty: lampy ostrzegawcze (słupek 6-kąt z czapką) i para nad wylotami (otwarty stożek z czaszą, jak `para` generatora)
    for nr, p in enumerate(pt for pt in punkty if pt['nazwa'].startswith('M_lampa_ostrz')):
        x, y, z = p['pozycja']; q_ = float(p.get('wlasciwosci', {}).get('skala', 1.0)); L = dict(LAMPA_OSTRZ, r=LAMPA_OSTRZ['r'] * q_, h=LAMPA_OSTRZ['h'] * q_); n = 6
        Z.ruch = ruchy.get(p.get('wlasciwosci', {}).get('czesc'), 0)
        ident = id_z(x, y, z, 7.0)
        par = (1.0, 0.0, 2.2 + 0.4 * (nr % 3))
        tri = []
        for i in range(n):
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            A0 = (x + L['r'] * math.cos(a0), y + L['r'] * math.sin(a0)); A1 = (x + L['r'] * math.cos(a1), y + L['r'] * math.sin(a1))
            tri += [((A0[0], A0[1], z), (A1[0], A1[1], z), (A1[0], A1[1], z + L['h'])), ((A0[0], A0[1], z), (A1[0], A1[1], z + L['h']), (A0[0], A0[1], z + L['h']))]
            tri += [((A0[0], A0[1], z + L['h']), (A1[0], A1[1], z + L['h']), (x, y, z + L['h'] + 0.15))]
        dodaj_trojkaty(Z, tri, L['barwa'], R['lampa-ostrz'], ident, par, plaskie=True)
    for p in (pt for pt in punkty if pt['nazwa'].startswith('M_para')):
        x, y, z = p['pozycja']; wl = p.get('wlasciwosci', {}); Z.ruch = 0
        rw = float(wl.get('promien', 1.0)); h = float(wl.get('wysokosc', 9.0))
        duza = rw > 3.0
        r0, r1 = (rw * 0.9, rw * 1.3) if duza else (rw * 0.6, rw * 1.8)
        n = (6 if daleka else (10 if duza else 8))
        K = [(0.0, r0), (0.7, r1), (1.0, 0.0)] if daleka else [(0.0, r0), (0.25, r0 + (r1 - r0) * 0.42), (0.5, r0 + (r1 - r0) * 0.78), (0.72, r1), (0.88, r1 * 0.74), (1.0, 0.0)]
        ident = id_z(x, y, z, 25.0); par = (h, r0, 0.9 if duza else 1.0)
        for (va, ra), (vb, rb) in zip(K, K[1:]):
            za = z + h * va; zb = z + h * vb
            for i in range(n):
                a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
                q = lambda a, rr, zz: (x + rr * math.cos(a), y + rr * math.sin(a), zz)
                um = lambda uu, vv: (uu, vv)
                if rb < 1e-4:
                    tri = [(q(a0, ra, za), q(a1, ra, za), (x, y, zb))]; uvs = [(um(i / n, va), um((i + 1) / n, va), um((i + 0.5) / n, vb))]
                else:
                    tri = [(q(a0, ra, za), q(a1, ra, za), q(a1, rb, zb)), (q(a0, ra, za), q(a1, rb, zb), q(a0, rb, zb))]
                    uvs = [(um(i / n, va), um((i + 1) / n, va), um((i + 1) / n, vb)), (um(i / n, va), um((i + 1) / n, vb), um(i / n, vb))]
                dodaj_trojkaty(Z, tri, J, R['para'], ident, par, uv1=uvs, gladka=(x, y))
    if nieznane: raise SystemExit('BO BLAD: materiały spoza umowy paczki: %s' % sorted(nieznane))
    return Z.tablica(), spody

def dodaj_trojkaty(Z, tri, barwa, rola, ident, par, uv1=None, plaskie=False, gladka=None):
    pos = np.array([p for t in tri for p in t], np.float64)
    nor = np.zeros_like(pos)
    for k, t in enumerate(tri):
        a, b, c = (np.array(v) for v in t)
        n = np.cross(b - a, c - a); n /= max(np.linalg.norm(n), 1e-12)
        for j in range(3):
            if gladka is not None:
                d = np.array([t[j][0] - gladka[0], t[j][1] - gladka[1], 0.0]); L = np.linalg.norm(d)
                nn = n if L < 1e-6 else np.array([d[0] / L * 0.8, d[1] / L * 0.8, n[2]]); nor[k * 3 + j] = nn / np.linalg.norm(nn)
            else: nor[k * 3 + j] = n
    fn = np.repeat(np.array([nor[k * 3] for k in range(len(tri))]), 3, 0)
    u1 = np.array([u for t in uv1 for u in t], np.float64) if uv1 else np.zeros((len(pos), 2))
    k = len(pos)
    Z.dodaj(pos, nor, uv_metry(pos, fn), u1, np.tile(barwa, (k, 1)), rola, ident, np.tile(par, (k, 1)))

# ------------------------------------------------------------------------------------------------ siatka wyjściowa

def siatka(nazwa, D):
    """Wierzchołki scalone po komplecie danych (pozycja, normalna, uv, rola, par…), indeks trójkątów → obiekt Blendera."""
    klucz = np.round(D, 4)
    uniq, inv = np.unique(klucz, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    V = np.zeros((len(uniq), 19)); V[inv] = D          # dokładne wartości (pierwszy z równych po zaokrągleniu)
    F = inv.reshape(-1, 3)
    me = bpy.data.meshes.new(nazwa)
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V[:, 0:3].astype(np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(F), 3, np.int32))
    me.update(); me.validate(clean_customdata=False)
    if len(me.polygons) != len(F) or len(me.vertices) != len(V): raise SystemExit('BO BLAD: validate zmienił siatkę %s' % nazwa)
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    me.normals_split_custom_set_from_vertices([tuple(n) for n in V[:, 3:6]])
    lv = F.ravel()
    for nm, sl in (('UV', slice(6, 8)), ('M', slice(8, 10))):
        ul = me.uv_layers.new(name=nm); ul.data.foreach_set('uv', V[lv][:, sl].astype(np.float32).ravel())
    me.uv_layers.active = me.uv_layers['UV']
    a = me.attributes.new('_rola', 'FLOAT2', 'POINT'); a.data.foreach_set('vector', V[:, 13:15].astype(np.float32).ravel())
    a = me.attributes.new('_par', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', V[:, 15:18].astype(np.float32).ravel())
    if V[:, 18].any(): a = me.attributes.new('_ruch', 'FLOAT', 'POINT'); a.data.foreach_set('value', V[:, 18].astype(np.float32).ravel())
    kol = np.ones((len(V), 4), np.float32); kol[:, :3] = np.clip(V[:, 10:13] * 0.5, 0.0, 1.0)
    c = me.color_attributes.new('kolor', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', kol.ravel()); me.color_attributes.active_color = c
    o = bpy.data.objects.new(nazwa, me); bpy.context.scene.collection.objects.link(o)
    return o, kol, V

def wypiecz_ao(o, kol, ruchy=()):
    """Zacienienie otoczenia (`przelicz_ao.policz`): próbki idą w głąb trójkąta, nie w sam wierzchołek, bo ten bywa schowany pod listwą."""
    import przelicz_ao
    me = o.data; n, k = len(me.vertices), len(me.polygons)
    P, N = np.empty(n * 3, np.float32), np.empty(len(me.loops) * 3, np.float32); me.vertices.foreach_get('co', P); me.corner_normals.foreach_get('vector', N)
    F, rola = np.empty(len(me.loops), np.int32), np.empty(n * 2, np.float32); me.loops.foreach_get('vertex_index', F); me.attributes['_rola'].data.foreach_get('vector', rola)
    P, rola, W = P.reshape(-1, 3).astype(np.float64), np.round(rola[0::2]).astype(int) % 32, np.zeros((n, 3)); W[F] = N.reshape(-1, 3); F = F.reshape(-1, 3)
    szyby = (rola[F[:, 0]] == R['szyba']).astype(np.int32); me.polygons.foreach_set('material_index', szyby)
    def bake():                                             # ściany o numerze materiału 1 przepuszczają światło
        m = np.empty(k, np.int32); me.polygons.foreach_get('material_index', m)
        return przelicz_ao.policz(P, W, F, rola, max(16, PROBKI // 2), przezroczyste=m > 0)
    if any(r.get('maska') for r in ruchy) and '_ruch' in me.attributes:              # części zależne od wydarzenia nie zasłaniają się nawzajem
        ruch = np.empty(n, np.float32); me.attributes['_ruch'].data.foreach_get('value', ruch)
        role_tn.ao_wydarzen(np, bake, me, kol, ruch, ruchy, szyby)
    else: kol[:, 3] = bake()
    kol[rola == R['szyba'], 3] = 1.0; me.color_attributes['kolor'].data.foreach_set('color', kol.ravel().astype(np.float32)); me.color_attributes.active_color = me.color_attributes['kolor']
    me.polygons.foreach_set('material_index', np.zeros(k, np.int32))      # jeden prymityw w pliku
    return float(kol[:, 3].mean())

# ------------------------------------------------------------------------------------------------ budowle

def wczytaj_glb(plik):
    przed = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=plik)
    nowe = [o for o in bpy.data.objects if o not in przed]
    bpy.context.view_layer.update()
    return nowe

def jedna(folder):
    nazwa = os.path.basename(folder).split('-', 1)[1]
    opis = json.load(open(os.path.join(folder, nazwa + '.json'), encoding='utf-8'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new('bo_swiat')
    wyn = {}
    czesci_ruchu = [c for c in opis.get('ruchome', []) if c.get('ruch')]
    ruchy = {c['nazwa']: k + 1 for k, c in enumerate(czesci_ruchu)}
    for lod, plik in ((0, nazwa + '.glb'), (1, nazwa + '-lod1.glb')):
        nowe = wczytaj_glb(os.path.join(folder, plik))
        siatki = [o for o in nowe if o.type == 'MESH']
        punkty = opis.get('punkty', [])
        dg = bpy.context.evaluated_depsgraph_get()
        D, spody = zbierz(siatki, dg, punkty, daleka=lod == 1, ruchy=ruchy, rozciaga=opis.get('rozciaga', {}))
        doswietl(D, opis.get('lampy', []))
        if opis.get('zloto') == 'wymiar': wymiar_zlota(D)
        # eksport glTF odwraca v, a materiał liczy tafle od dołu: model ze znacznikiem `uv1_v` ma je już właściwie (bez niego jak dotąd)
        if opis.get('uv1_v') == 'w-gore': s_ = np.isin(np.round(D[:, 13]), [R[k] for k in ('okno', 'okno-biuro', 'szklo-hali', 'drzwi', 'szyba', 'witryna')]); D[s_, 9] = 1.0 - D[s_, 9]
        for o in nowe: bpy.data.objects.remove(o, do_unlink=True)
        o, kol, V = siatka('lod%d' % lod, D)
        wyn[lod] = dict(obiekt=o, kol=kol, V=V, trojkaty=len(o.data.polygons), wierzcholki=len(o.data.vertices), spody=spody)
        log('%s lod%d: %d trójkątów, %d wierzchołków (spodów %d)' % (nazwa, lod, wyn[lod]['trojkaty'], wyn[lod]['wierzcholki'], spody))
    if AO:
        sc.world.light_settings.distance = AO_DYST
        sc.render.engine = 'CYCLES'; sc.cycles.samples = PROBKI; sc.cycles.device = 'CPU'
        bpy.ops.mesh.primitive_plane_add(size=600.0, location=(0, 0, -0.01)); bpy.context.active_object.name = 'bo_grunt'
        for lod in (0, 1):
            t = time.time(); m = wypiecz_ao(wyn[lod]['obiekt'], wyn[lod]['kol'], [c['ruch'] for c in czesci_ruchu])
            if opis.get('uv1_v') == 'w-gore': role_tn.popraw_plamy(np, wyn[lod]['obiekt'].data, wyn[lod]['V'], wyn[lod]['kol'], R)      # plama lampy na placu bierze światło płyty pod sobą (reszta modeli jak dotąd)
            log('%s AO lod%d: %.1f s, średnio %.3f' % (nazwa, lod, time.time() - t, m))
        bpy.data.objects.remove(bpy.data.objects['bo_grunt'], do_unlink=True)
    wy = 'tn-bo-' + nazwa
    for x in sc.objects: x.select_set(x.name in ('lod0', 'lod1'))
    bpy.context.view_layer.objects.active = wyn[0]['obiekt']
    glb = os.path.join(OUT, wy + '.glb')
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_normals=True, export_texcoords=True,
                              export_materials='NONE', export_vertex_color='ACTIVE', export_attributes=True, export_cameras=False, export_lights=False, export_animations=False)
    V = wyn[0]['V']
    zak = {'min': [round(float(V[:, k].min()), 2) for k in range(3)], 'max': [round(float(V[:, k].max()), 2) for k in range(3)]}
    rol = {}
    for r_ in range(len(PALETA)):
        c = int((np.round(V[:, 13]) == r_).sum())
        if c: rol[PALETA[r_]] = c
    bez_pary = V[np.round(V[:, 13]) != R['para']]
    dz = opis['dzialka']
    man = dict(umowa='tn-1', nazwa=wy, typ='bo', klasa='osobna', ziarno=1, styl='terranova-osobne', plik=wy + '.glb', bajty=os.path.getsize(glb),
               budowla=opis.get('budowla'), nr=opis.get('nr'), zrodlo=dict(paczka=os.path.basename(folder), plik=opis.get('plik'), plik_lod1=opis.get('plik_lod1')),
               dzialka=dz, rzut=opis.get('rzut', dz), front=round(-dz[1] / 2, 2), xMin=round(-dz[0] / 2, 2), xMax=round(dz[0] / 2, 2), ciecie=0, luk=False,
               zakres=zak, wysokosc=zak['max'][2], wysokoscBezPary=round(float(bez_pary[:, 2].max()), 2), kondygnacje=1,
               lod0=dict(trojkaty=wyn[0]['trojkaty'], wierzcholki=wyn[0]['wierzcholki']), lod1=dict(trojkaty=wyn[1]['trojkaty'], wierzcholki=wyn[1]['wierzcholki']),
               wierzcholkiWgRoli=rol, paleta=list(PALETA), punkty=opis.get('punkty', []), ruch=[k for k in opis.get('trojkaty_wg_czesci', {}) if k.startswith('ruch_')],
               uklad='Blender: +Z gora, 1 j. = 1 m, poczatek = srodek dzialki na gruncie, front = -Y; plik glTF: +Y gora')
    if czesci_ruchu:
        man['ruch'] = [dict(nazwa=c['nazwa'], srodek=c['poczatek'], rodzic=ruchy.get(c.get('rodzic'), 0), opis=c.get('opis', ''), **c['ruch']) for c in czesci_ruchu]
    if 'podstawa' in opis: man['podstawa'] = opis['podstawa']
    for k in ('wydarzenia', 'dach', 'miejsca', 'pokoje', 'roboty', 'uv1_v'):
        if k in opis: man[k] = opis[k]
    wyst = max(-dz[0] / 2 - zak['min'][0], zak['max'][0] - dz[0] / 2, -dz[1] / 2 - zak['min'][1], zak['max'][1] - dz[1] / 2)
    man['wystaje'] = round(max(0.0, wyst), 2)
    json.dump(man, open(os.path.join(OUT, wy + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    log('%s → %s: %d B, lod0 %d / lod1 %d trójkątów, wysokość %.1f m, wystaje %.2f m, role %s' % (nazwa, glb, man['bajty'], wyn[0]['trojkaty'], wyn[1]['trojkaty'], man['wysokosc'], man['wystaje'], rol))
    return man

def blisko(folder):
    """Trzeci poziom modelu, który już jest w `OUT`: te same role, ruch i lampy, osobny plik wczytywany dopiero przy zbliżeniu."""
    import przelicz_ao, klucze_tafli
    nazwa = os.path.basename(folder).split('-', 1)[1]; wy = 'tn-bo-' + nazwa
    opis = json.load(open(os.path.join(folder, nazwa + '.json'), encoding='utf-8')); man_p = os.path.join(OUT, wy + '.json')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ruchy = {c['nazwa']: k + 1 for k, c in enumerate(c for c in opis.get('ruchome', []) if c.get('ruch'))}
    nowe = wczytaj_glb(os.path.join(folder, nazwa + '-blisko.glb'))
    for spod_z in (-0.97, -0.9, -0.8, -0.65):               # najgęstsze modele oddają najpierw spody rur, żeby zmieścić się w 240 tys. trójkątów
        D, spody = zbierz([o for o in nowe if o.type == 'MESH'], bpy.context.evaluated_depsgraph_get(), opis.get('punkty', []), daleka=False, ruchy=ruchy, rozciaga=opis.get('rozciaga', {}), spod_z=spod_z)
        if len(D) <= 3 * 240000: break
    doswietl(D, opis.get('lampy', []))
    if opis.get('zloto') == 'wymiar': wymiar_zlota(D)
    if opis.get('uv1_v') == 'w-gore': s_ = np.isin(np.round(D[:, 13]), [R[k] for k in ('okno', 'okno-biuro', 'szklo-hali', 'drzwi', 'szyba', 'witryna')]); D[s_, 9] = 1.0 - D[s_, 9]
    D[:, 3:8] = np.round(D[:, 3:8], 3)      # szum zapisu normalnych i metrów nie ma rozdzielać wspólnych wierzchołków skosu i ściany
    for o in nowe: bpy.data.objects.remove(o, do_unlink=True)
    lod0 = next((q for q in (os.path.join(OUT, wy + '.glb'), os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../dema/budynki-miasta/tn2', wy + '.glb')) if os.path.exists(q)), None)
    if lod0: log('%s blisko: numery okien z LOD0 ma %d z %d tafli' % ((nazwa,) + klucze_tafli.przepisz(D, lod0, [R[k] for k in ('okno', 'okno-biuro', 'szklo-hali', 'zar', 'drzwi', 'szyba')])))
    o, kol, V = siatka('blisko', D); n, sr = len(o.data.polygons), 1.0
    if AO:
        F = np.empty(n * 3, np.int32); o.data.loops.foreach_get('vertex_index', F); o.hide_render = True
        kol[:, 3] = przelicz_ao.policz(V[:, 0:3], V[:, 3:6], F.reshape(-1, 3), np.round(V[:, 13]).astype(int), max(16, PROBKI // 2)); sr = float(kol[:, 3].mean())
        o.data.color_attributes['kolor'].data.foreach_set('color', kol.ravel().astype(np.float32)); o.data.color_attributes.active_color = o.data.color_attributes['kolor']
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    glb = os.path.join(OUT, wy + '-blisko.glb')
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_normals=True, export_texcoords=True,
                              export_materials='NONE', export_vertex_color='ACTIVE', export_attributes=True, export_cameras=False, export_lights=False, export_animations=False)
    if os.path.exists(man_p):
        man = json.load(open(man_p, encoding='utf-8')); man['blisko'] = dict(plik=wy + '-blisko.glb', trojkaty=n, wierzcholki=len(V), bajty=os.path.getsize(glb))
        json.dump(man, open(man_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    log('%s blisko: %d trójkątów, %d wierzchołków, %.1f MB na karcie, plik %.1f MB, zacienienie średnio %.2f' % (nazwa, n, len(V), (len(V) * 60 + n * 12) / 1e6, os.path.getsize(glb) / 1e6, sr))

foldery = sorted(f for f in glob.glob(os.path.join(ZRODLO, '[0-9][0-9]-*')) if os.path.isdir(f))
if TYLKO: foldery = [f for f in foldery if os.path.basename(f).split('-', 1)[1] in TYLKO]
if P.get('poziom') == 'blisko':
    for f in foldery: blisko(f)
    raise SystemExit(0)
spis_p = os.path.join(OUT, 'spis-osobne.json')
spis = json.load(open(spis_p, encoding='utf-8')) if os.path.exists(spis_p) else dict(umowa='tn-1', strefa='osobne', modele=[], opis={})
for f in foldery:
    m = jedna(f)
    if m['nazwa'] not in spis['modele']: spis['modele'].append(m['nazwa'])
    spis['opis'][m['nazwa']] = dict(budowla=m['budowla'], dzialka=m['dzialka'], rzut=m['rzut'], wysokosc=m['wysokosc'], wysokoscBezPary=m['wysokoscBezPary'],
                                    lod0=m['lod0']['trojkaty'], lod1=m['lod1']['trojkaty'], bajty=m['bajty'])
spis['modele'].sort()
json.dump(spis, open(spis_p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
log('KONIEC: %d budowli, spis %s' % (len(foldery), spis_p))
