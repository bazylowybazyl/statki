# EKSPORT TORU DO GRY: surowe siatki każdej odmiany każdego modułu wybranej trasy, każda zbudowana raz, i od razu zestaw gry
# `assets/terra-nova/tor21/` (spawanie, poziomy szczegółów, pliki: scripts/tor21-gry.mjs). Umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md.
#   B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
#   "$B" -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/eksport_gry.py                     # wszystko, ok. 2 minuty, bez karty
#   … eksport_gry.py -- tylko=szyny,o_struna,atlas                                                                    # wybrane (początek nazwy modułu albo id części)
#   … eksport_gry.py -- gra=0                                                                                         # same surowe siatki; potem: node scripts/tor21-gry.mjs
# Surowe: .tmp/blender/tor21/gra-surowe/<id>.bin + <id>.json i opis.json (rozkład przęseł, lampy, rampa, statki na platformach).
# Potrzebne z .tmp: tylko mapy kadłubów `baza/statki/*.npz` dla platform (wspolne/CZYTAJ.md, „Odtworzenie danych od zera”).
#
# Moduły trasy są tylko czytane i wczytywane świeże, więc po każdej poprawce w koncepcje/trasa/ wystarczy to samo polecenie.
# Sceny tu nie ma (ani miasta, ani planety, ani tekstur): bryły powstają na sucho, a lampy modułów są zapisywane zamiast stawiania.
# Osie części: +X kierunek jazdy, +Y kosmos, +Z góra, zero na osi pasa. Platformy „pod prąd” są już odbite w X, tak jak stawia je statki.ruch.
import json
import math
import subprocess
import sys
import time
from pathlib import Path
import numpy as np
import bpy

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
for k in (TU / 'wspolne', TU / 'koncepcje/trasa'): sys.path.insert(0, str(k))
bpy.ops.wm.read_factory_settings(use_empty=True)
import baza                                                                  # noqa: E402

# Materiały są zbędne, a `koncepcyjny` wczytuje tekstury bazy: podmiana przed wczytaniem modułów.
_MAT = bpy.data.materials.new('TN eksport')
baza.material_kodow = lambda swieci=True: _MAT
baza.S.miejsce = 'centrum'
import warsztat as w                                                         # noqa: E402
import odcinki                                                               # noqa: E402
import siatki as R                                                           # noqa: E402
import szyny                                                                 # noqa: E402
import statki                                                                # noqa: E402
import platformy                                                             # noqa: E402
import fala                                                                  # noqa: E402
import zielen                                                                # noqa: E402
import o_akcelerator_powloka                                                 # noqa: E402
o_akcelerator_powloka.powloka = lambda: _MAT

ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)
TYLKO = [q for q in ARG.get('tylko', '').split(',') if q]
WY = baza.REPO / '.tmp/blender/tor21/gra-surowe'
PIERWSZE, KONIEC = 192, odcinki.TABELA[-1][1]                                # przęsła otoczeń: od końca zejścia (192) do końca naw bocznych
WYRZUTNIA, BRAMA, KLIF = 157, 160, 858                                       # początek szyn w kanale miasta A i krawędzie obu miast
ID_MODULU = {'o_grzbiet': 'grzbiet', 'o_struna': 'struna', 'o_akcelerator': 'fabryka', 'o_akwedukt': 'akwedukt', 't_struna': 'tunel-struna', 't_akwedukt': 'tunel-akwedukt', 'kotwice': 'kotwica'}
ID_ODMIANY = {'miasto+': 'miasto-struna', 'miasto-': 'struna-miasto', 'fabryka+': 'fabryka-struna', 'fabryka-': 'struna-fabryka', 'jarzmo_b': 'jarzmo-b', 'przy_rampie': 'przy-rampie',
              'A': 'oranzerie', 'B': 'tarasy', 'C': 'przystan', 'D': 'wieze', 'S': 'pierscien'}


def ident(modul, odmiana): return f'{ID_MODULU[modul]}-{"przeslo" if odmiana == "tunel" else ID_ODMIANY.get(odmiana, odmiana)}'
def chce(*nazwy): return not TYLKO or any(n.startswith(q) for q in TYLKO for n in nazwy)


# ── Siatki ──
def narozniki(o, odbij=False):
    """Trójkąty obiektu rozpisane na narożniki: pozycja, normalna, barwa z kodem i UV (albo None)."""
    me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); lp = np.empty(3 * n, np.int32); me.loop_triangles.foreach_get('loops', lp)
    li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); vi = li[lp]
    v = np.empty(3 * len(me.vertices), np.float32); me.vertices.foreach_get('co', v)
    nl = np.empty(3 * len(me.loops), np.float32); me.corner_normals.foreach_get('vector', nl)
    a = me.color_attributes['Color']; c = np.empty(4 * len(a.data), np.float32); a.data.foreach_get('color', c); c = c.reshape(-1, 4)[vi if a.domain == 'POINT' else lp]
    uv = None
    if me.uv_layers: uv = np.empty(2 * len(me.loops), np.float32); me.uv_layers[0].uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2)[lp].copy(); uv[:, 1] = 1 - uv[:, 1]      # w Blenderze leży 1 − v
    p, q = v.reshape(-1, 3)[vi].copy(), nl.reshape(-1, 3)[lp].copy()
    if odbij:
        p[:, 0] *= -1; q[:, 0] *= -1; kol = np.arange(3 * n).reshape(-1, 3)[:, ::-1].ravel(); p, q, c = p[kol], q[kol], c[kol]; uv = None if uv is None else uv[kol]
    return p, q, c, uv


ZAPISANE = []
def zapisz(ident_, warstwy, **opis):
    """Jedna część: warstwy = {nazwa: (p, n, barwa, uv)}; surowe float32 jedna za drugą, układ bajtów w opisie."""
    WY.mkdir(parents=True, exist_ok=True); tab, od = {}, 0
    with open(WY / f'{ident_}.bin', 'wb') as f:
        for nazwa, (p, n, c, uv) in warstwy.items():
            zle = [k for k, t in (('pozycja', p), ('normalna', n), ('barwa', c)) if not np.isfinite(t).all()]
            if zle: raise ValueError(f'{ident_}/{nazwa}: NaN w {zle}')
            pola = {}
            for k, t, szer in (('p', p, 3), ('n', n, 3), ('c', c, 4), ('uv', uv, 2)):
                if t is None: continue
                b = np.asarray(t, '<f4').tobytes(); f.write(b); pola[k] = [od, szer]; od += len(b)
            tab[nazwa] = dict(narozniki=len(p), pola=pola)
    (WY / f'{ident_}.json').write_text(json.dumps(dict(id=ident_, warstwy=tab, **opis), ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'→ {ident_}: ' + ', '.join(f'{k} {q["narozniki"] // 3}' for k, q in tab.items()), flush=True); ZAPISANE.append(ident_)


def sklej(lista):
    if any(q[3] is None for q in lista): lista = [(p, n, c, None) for p, n, c, _ in lista]
    return tuple(None if lista[0][k] is None else np.concatenate([q[k] for q in lista]) for k in range(4))


def zielen_z(q):
    """Bryła części rozdzielona wg kodów z `zielen.py`: (bez zieleni, korony zastępcze, miejsca drzew). Korony idą tylko do poziomów 1 i 2,
    miejsca [x, y, z, wysokość, promień, obrót, gatunek, odcień × 3] do `drzewa.bin`."""
    p, n, c, uv = q; k = c.reshape(-1, 3, 4)[:, 0, 3]; zn = (k > zielen.KOD_DRZEWA - .0001) & (k < zielen.KOD_DRZEWA + len(zielen.GATUNKI) * zielen.SKOK_KODU); kor = np.abs(k - zielen.KOD_BRYLY) < .0005; bierz = lambda m: tuple(None if t is None else t.reshape(-1, 3, t.shape[1])[m].reshape(-1, t.shape[1]).copy() for t in q)
    kb = bierz(kor); kb[2][:, 3] = 0; t = p.reshape(-1, 3, 3)[zn].astype(float); i = np.arange(len(t)); czub = t[:, :, 2].argmax(1); a, b = t[i, (czub + 1) % 3], t[i, (czub + 2) % 3]; g = t[i, czub]
    pod = np.where((np.hypot(*(a - g)[:, :2].T) < np.hypot(*(b - g)[:, :2].T))[:, None], a, b); bok = a + b - pod - pod; m = c.reshape(-1, 3, 4)[zn, 0]
    return bierz(~(zn | kor | (np.abs(k - zielen.KOD_PODGLADU) < .0005))), kb, np.column_stack([pod, g[:, 2] - pod[:, 2], np.hypot(bok[:, 0], bok[:, 1]), np.arctan2(bok[:, 1], bok[:, 0]) % (2 * math.pi), np.round((m[:, 3] - zielen.KOD_DRZEWA) / zielen.SKOK_KODU), m[:, :3] * 2 / zielen.BARWA_ZNACZNIKA]) if len(t) else np.zeros((0, 10))


def warstwy_z(obiekty, odbij=False):
    """Zwykłe części razem, ekrany osobno: „ekran-kosmos”, „ekran-planeta” (strona, na której wiszą)."""
    zwykle, wyn = [], {}
    for o in obiekty:
        q = narozniki(o, odbij)
        if o.name.startswith('Ekran'): k = 'ekran-kosmos' if q[0][:, 1].mean() > 0 else 'ekran-planeta'; wyn[k] = q
        else: zwykle.append(q)
        me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    return {'bryla': sklej(zwykle), **wyn} if zwykle else wyn


# ── Lampy ──
LAMPY = []
def _swiatlo(x, y, z, moc_w_metrze, rozmiar=(200, 40), barwa=(1, 1, 1), kierunek=(0, 0, -1), na_osi=True):
    k = np.array(kierunek, float); k /= np.linalg.norm(k)
    LAMPY.append(dict(x=round(float(x), 1), y=round(float(y), 1), z=round(float(z if na_osi else z - baza.Z_TUNELU), 1), moc=round(float(moc_w_metrze), 3), rozmiar=[float(q) for q in rozmiar], barwa=[round(float(q), 3) for q in barwa], kierunek=[round(float(q), 3) for q in k]))
    class _Pusty: visible_glossy = True
    return _Pusty()
baza.swiatlo = _swiatlo


def lampy(mod, n):
    """Lampy modułu na jednym przęśle (okręt w jego środku), w osiach przęsła."""
    LAMPY.clear()
    if hasattr(mod, 'lampy'): mod.lampy(baza, [(n, 0.0)], 0.0)
    return list(LAMPY)


# ── Fala światła na szynach ──
def paski(szczeliny, cewek, x0, x1):
    """Świecące powierzchnie szyn z `fala.swiatlo`, ale na całej długości i z maską zamiast barwy: R = moc / 1,25, G = jaka część
    podziałki świeci (1 — ciągła szyna prądowa i brzegi, 0,592 / 0,629 — głowy i ścianki uzwojeń), B = pas (0 główny, 0,5 wewnętrzny,
    1 zewnętrzny), A = 0 (cewki toru). Cewka świeci tam, gdzie |fract(x / podziałka) − 0,5| < G / 2; w pędzie wystarczy moc × G."""
    p, c = [], []
    def pas(y0, z0, y1, z1, m0, m1, wyp, nr):
        q = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)]; m = [m0, m0, m1, m1]
        # licem w górę albo ku szynie prądowej, jak w `fala`: zwrot z iloczynu, dwa trójkąty
        n = np.cross(np.subtract(q[1], q[0]), np.subtract(q[3], q[0])); kol = (0, 1, 2, 0, 2, 3)
        if n[2] < 0 or abs(n[2]) < 1e-6 and n[1] * (szyny.CEWKI[s][0] - y0) < 0: kol = kol[::-1]
        for i in kol: p.append(q[i]); c.append((m[i] / 1.25, wyp, nr, 0.0))
    for s in szczeliny:
        y, z, sz = szyny.CEWKI[s]; h = szyny.GLOWA[s] + .9; g = sz * .155 * .7; dol = z + 1.9; nr = {'L': 0, 'P': 0, 'W': .5, 'Z': 1.0}[s]
        pas(y - sz * .10, dol, y + sz * .10, dol, 1.25, 1.25, 1, nr); pas(y - sz * .165, dol, y - sz * .10, dol, .25, .8, 1, nr); pas(y + sz * .10, dol, y + sz * .165, dol, .8, .25, 1, nr)
        for zn in (-1, 1):
            q = y + zn * sz * .325; pas(q - g, z + h, q + g, z + h, 1.15, 1.15, .592, nr); sc = lambda u: q - zn * (sz * .155 * u + .3); pas(sc(.97), z + 2, sc(.73), z + h - 2, .5, .95, .629, nr)
            v = szyny.WARGI[s]; yw, zw = (v[0], v[1]) if zn < 0 else (v[2], v[3]); w_ = 2.2 if s in 'LP' else 3.0
            pas(yw - w_, zw + 1.1, yw + w_, zw + 1.1, .9, .9, 1, nr); pas(yw - zn * w_, zw + 1.1, yw - zn * w_, zw - 5, .9, .5, 1, nr)
    p, c = np.array(p, np.float32), np.array(c, np.float32); t = p.reshape(-1, 3, 3); n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True)
    return p, np.repeat(n, 3, 0).astype(np.float32), c, None


# Poziomy 1 i 2 szyn powstają z tych samych przekrojów co pełne szyny, a nie z odchudzania: przekrój jest dokładny, znikają tylko spoiny
# arkuszy i osobne cewki (zostaje pas w ich średniej barwie). Styk z poziomem 0 nie ma więc uskoku.
def barwa_krawedzi(m):
    """Średnia barwa krawędzi przekroju: arkusze poszycia razem ze spoinami albo zwykły materiał."""
    if not isinstance(m, tuple) or m[0] != 'panele': return K4(m)
    _, mat, n, ton, spoina, sp, ziarno = m; f = float((1 + ton * (np.random.default_rng(ziarno).random(n) * 2 - 1)).mean()); u = spoina * n / szyny.L; a, b = K4(mat), K4(sp)
    return tuple(a[k] * f * (1 - u) + b[k] * u for k in range(3)) + (a[3],)


def K4(m): return tuple(float(q) for q in R.K(m))


def uprosc(P, M, ile):
    """Przekrój z `ile` krawędzi: wypadają punkty, bez których zmienia się najmniej obrys i barwa (szkoda w m² na metr toru). Linie świecące zostają."""
    P, M = [np.array(p, float) for p in P], list(M); n0 = ile
    def szkoda(i):
        a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]; l0, l1 = np.linalg.norm(b - a), np.linalg.norm(c - b); m0, m1 = M[i - 1], M[i]
        if (m0[3] > .55) != (m1[3] > .55): return 1e9
        pole = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; db = math.dist([math.sqrt(q) for q in m0[:3]], [math.sqrt(q) for q in m1[:3]]) + (.4 if abs(m0[3] - m1[3]) > .1 else 0)
        return pole * .25 + min(l0, l1) * db * 4
    while len(P) > n0:
        i = min(range(len(P)), key=szkoda); l0, l1 = np.linalg.norm(P[i] - P[i - 1]), np.linalg.norm(P[(i + 1) % len(P)] - P[i]); m0, m1 = M[i - 1], M[i]
        M[i - 1] = tuple((m0[k] * l0 + m1[k] * l1) / (l0 + l1) for k in range(3)) + ((m0 if l0 >= l1 else m1)[3],); del P[i], M[i]
    return np.array(P), M


def bez_galerii(P, M):
    """Rząd wąskich pięter galerii w obuchu (okno, wnęka, strop) jako jedna ściana z oknami: na tę odległość piętro ma ułamek piksela."""
    okna = [i for i, m in enumerate(M) if m[3] == .35 and np.linalg.norm(P[(i + 1) % len(P)] - P[i]) < 9]
    if len(okna) < 3: return P, M
    a, b = okna[0], (okna[-1] + 3) % len(P); wyn = [i for i in range(len(P)) if not a < i <= okna[-1] + 2]; return np.array([P[i] for i in wyn]), [(*K4(w.glazing)[:3], .35) if i == a else M[i] for i in wyn]


def szyny_z_przekroju(poziom, dno, pasy, x0, x1):
    ile = {1: None, 2: dict(L=24, W=9, Z=16)}[poziom]; sr = lambda a, b, u: tuple(K4(a)[k] * u + K4(b)[k] * (1 - u) for k in range(3)) + (0.0,)
    from barwy import CIEMNY, JALOWY, NITKA, GRA, TYT
    for nazwa, f in (('L', lambda: szyny.profil_glowny(dno)), ('W', szyny.profil_wewn), ('Z', szyny.profil_zewn)):
        if nazwa not in pasy: continue
        P, M = f(); M = [barwa_krawedzi(m) for m in M]; P, M = bez_galerii(np.asarray(P, float), M)
        if ile: P, M = uprosc(P, M, ile[nazwa])
        R.wyciag(P, M, x0, x1, kat=15)
    if poziom == 2: return R.czesc('szyny daleko')
    pasek = lambda y0, z0, y1, z1, m: R.dodaj([(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)], [(0, 1, 2, 3)], m)
    for s in [q for q in 'LPWZ' if (q if q in 'WZ' else 'L') in pasy]:
        y, z, sz = szyny.CEWKI[s]; h = szyny.GLOWA[s]; pasek(y - sz * .07, z + 1.2, y + sz * .07, z + 1.2, K4(JALOWY)); c = sr(w.patina, GRA, .62)
        c = tuple(min(1.0, q * 1.35) for q in c[:3]) + (0.0,); d = sr(GRA, CIEMNY, .74)
        for zn in (-1, 1): q = y + zn * sz * .325; b = sz * .155; pasek(q - b * .7, z + h, q + b * .7, z + h, c); pasek(q - b, z, q - b * .7, z + h, d); pasek(q + b * .7, z + h, q + b, z, d)
    if 'L' in pasy:
        for y in (-25, 25): R.wyciag([(y - 9, -512), (y + 9, -512), (y + 5, -502.5), (y - 5, -502.5)], [K4(TYT)] * 4, x0, x1, kat=60)
        P, M = R.obrys([(-6, -522, 0, GRA), (6, -522, 0, GRA), (3.4, -494, 0, NITKA), (-3.4, -494, 0, GRA)]); R.wyciag(P, M, x0, x1)
    return R.czesc('szyny średnio')


def dwustronne_porecze(q, dl):
    """Poręcze i krawężniki przy szczelinach (`szyny._porecz`) to pojedyncze arkusze zwrócone w jedną stronę, a w grze widać je z obu:
    długie listwy do 1,1 m wysokości dostają drugą stronę, odsuniętą o 6 cm. Po dwa trójkąty na listwę."""
    p, n, c, uv = q; t = p.reshape(-1, 3, 3); m = (np.abs(n.reshape(-1, 3, 3)[:, :, 1]).min(1) > .999) & (np.ptp(t[:, :, 0], 1) > dl * .9) & (np.ptp(t[:, :, 2], 1) < 1.1) & (np.ptp(t[:, :, 1], 1) < .01)
    if not m.any(): raise ValueError('nie ma poręczy: zmieniło się szyny._porecz')
    k = lambda a: a.reshape(-1, 3, a.shape[1])[m][:, ::-1].reshape(-1, a.shape[1]).copy(); p2, n2 = k(p), -k(n); p2 += n2 * .0625
    return np.concatenate([p, p2]), np.concatenate([n, n2]), np.concatenate([c, k(c)]), uv


def szyny_gry():
    A, B, R4 = szyny.X0, szyny.X1, szyny.DL_RAMPY / 2
    for id_, f, gl, cewek, dno, x0, x1 in (('szyny-odkryte', szyny.przeslo, 'LPWZ', szyny.CEWKI_ODKRYTE, None, A, B), ('szyny-tunel', szyny.tunel, 'LPWZ', szyny.CEWKI_TUNEL, szyny.DNO_TUNELU, A, B),
                                          ('szyny-boczne', szyny.boczne, 'WZ', szyny.CEWKI_TUNEL, None, A, B), ('szyny-rampa', szyny.rampa, 'LP', szyny.CEWKI_TUNEL, szyny.DNO_TUNELU, -R4, R4)):
        if not chce('szyny', id_): continue
        ws = {**warstwy_z([f()]), 'fala': paski(gl, cewek, x0, x1)}; ws['bryla'] = dwustronne_porecze(ws['bryla'], x1 - x0)
        for p in (1, 2): ws[f'poziom{p}'] = warstwy_z([szyny_z_przekroju(p, dno, gl, x0, x1)])['bryla']
        zapisz(id_, ws, modul='szyny', odmiana=id_[6:], rodzaj='szyny', dlugosc=x1 - x0, podzialka=szyny.L / cewek)


# ── Otoczenia ──
def fala_otoczenia(mod, nazwa, odmiana):
    """Powierzchnie otoczenia, które zapala przejazd: pole w jarzmie fabryki i prąd w łękach oraz oczach Akweduktu. RGB = pełna barwa, A = rodzaj."""
    if nazwa == 'o_akcelerator' and odmiana.startswith('jarzmo'):
        mod.T.pole(0); q = warstwy_z([mod.czesc('pole', 'przeslo')])['bryla']; q[2][:, 3] = .5; return q
    if nazwa in ('o_akwedukt', 't_akwedukt') and odmiana in ('przeslo', 'rozeta', 'nawa', 'studnia'):
        import akwedukt_prad as P
        zebrane = []; P._wstaw = lambda baza_, o, c: zebrane.append(o)       # moduł jest wczytany na nowo przy każdym eksporcie, podmiana nie wychodzi poza ten proces
        P.moc = lambda *a: 9.0; P._barwa = lambda m: P.STOPNIE[-1]
        P.postaw(baza, [(0, 0.0)], 0.0, 'przeslo', oczy=nazwa == 'o_akwedukt'); q = warstwy_z(zebrane)['bryla']; q[2][:, 3] = 1.0; return q
    return None


def para_fabryki(mod, odmiana):
    """Stożki pary przy zaworach: barwa = (droga 0…1, moc, los strugi, 0). W grze materiał addytywny (przepis: o_akcelerator_para.py)."""
    if not (lista := mod.PARA.get(odmiana)): return None
    mod.para._material = lambda: _MAT; return warstwy_z([mod.para.stozki('para', lista)])['bryla']


def otoczenia(opis):
    import importlib
    wg = {}
    for n in range(PIERWSZE, KONIEC):
        nazwa = odcinki.modul(n); mod = importlib.import_module(nazwa); odm = mod.odmiana(n)
        lista = opis['przesla'].setdefault(str(n), ['szyny-odkryte' if n < odcinki.TABELA[5][0] else 'szyny-tunel' if n < odcinki.RAMPA else 'szyny-boczne'])
        if odm is not None: lista.append(ident(nazwa, odm)); wg.setdefault((nazwa, odm), n)
    for (nazwa, odm), n in wg.items():
        id_ = ident(nazwa, odm)
        if not chce(nazwa, id_): continue
        mod = importlib.import_module(nazwa); czesci = mod.ODMIANY[odm](); czesci = list(czesci) if isinstance(czesci, (list, tuple)) else [czesci]
        for o in czesci:
            if q := szyny.wejscia(o): raise ValueError(f'{id_}: „{o.name}” wchodzi w szyny: {q}')
        rodzaj = next(o['rodzaj'] for o in czesci if not o.name.startswith('Ekran')); ws = warstwy_z(czesci)
        if (q := fala_otoczenia(mod, nazwa, odm)) is not None: ws['fala'] = q
        if nazwa == 'o_akcelerator' and (q := para_fabryki(mod, odm)) is not None: ws['para'] = q
        b, korony, miejsca = zielen_z(ws['bryla']); dr = {}
        if len(miejsca): ws['bryla'] = b; ws['korony'] = korony; dr['drzewa'] = [[round(float(v), 3) for v in w_] for w_ in miejsca]; print(f'  {id_}: {len(miejsca)} drzew i roślin, bez brył koron {len(korony[0]) // 3} trójkątów', flush=True)
        zapisz(id_, ws, modul=nazwa, odmiana=odm, rodzaj=rodzaj, dlugosc=szyny.L, **dr, **({'lampy': l} if (l := lampy(mod, n)) else {}))
    # zamknięcia przekroju przy kotwicach: osobne części, stoją razem ze zwykłą odmianą przęsła
    for n in range(PIERWSZE, KONIEC):
        strona = odcinki.sasiad_kotwicy(n); mod = importlib.import_module(odcinki.modul(n))
        if not strona or not hasattr(mod, 'zamkniecie'): continue
        for s in (('poczatek', 'koniec') if strona == 'oba' else (strona,)):
            id_ = f'{ID_MODULU[odcinki.modul(n)]}-zamkniecie-{s}'
            if ZAMKNIECIA.get(id_) is None:
                o = mod.zamkniecie(s)
                if o is None: ZAMKNIECIA[id_] = False; continue
                ZAMKNIECIA[id_] = True
                if chce(odcinki.modul(n), id_): zapisz(id_, warstwy_z([o]), modul=odcinki.modul(n), odmiana=f'zamkniecie {s}', rodzaj='tunel' if odcinki.w_tunelu(n) else 'przeslo', dlugosc=szyny.L)
            if ZAMKNIECIA[id_]: opis['przesla'][str(n)].append(id_); opis['zamkniecia'][str(n)] = [*opis['zamkniecia'].get(str(n), []), id_]


ZAMKNIECIA = {}


# ── Rampa ──
def rampa(opis):
    """Dodatki rampy z `t_akwedukt.rampa`: każda część raz, a miejsca zapisane w opisie. `rama`: 'os' — na osi rampy (gięte jak szyna, co
    ćwierć przęsła), 'pas' — prosto, Z od osi pasów bocznych. x liczy się od początku rampy; `skala` — w grze x (i długość części, gdy
    skala = 'dlugosc') mnoży się przez stosunek długości rampy na danej planecie do tej z Blendera."""
    import akwedukt_nawa as N
    baza.X_RAMPY = 0.0; baza.S.miejsce = 'centrum'; dl_r = (baza.KM_RAMPY[1] - baza.KM_RAMPY[0]) * 1000
    dane = opis['rampa'] = dict(dlugosc=dl_r, odcinek=szyny.DL_RAMPY, odcinki=len(szyny.x_rampy(baza)), elementy=[]); el = dane['elementy']; dno = -2700.0 - baza.Z_TUNELU
    def czesc(id_, o, miejsca, rama, skala=None, **k):
        if chce('t_akwedukt', 'rampa', id_): zapisz(id_, warstwy_z([o]), modul='t_akwedukt', odmiana=id_, rodzaj='rampa', dlugosc=k.pop('dlugosc', 0))
        for x, z in miejsca: el.append(dict(czesc=id_, x=round(x, 2), z=round(z, 2), rama=rama, **({'skala': skala} if skala else {}), **k))
    xs = szyny.x_rampy(baza)
    for x in xs: el.append(dict(czesc='szyny-rampa', x=round(x, 2), z=0, rama='os'))
    czesc('rampa-obudowa', N.policzki(), [(x, 0) for x in xs], 'os', dlugosc=szyny.DL_RAMPY)
    czesc('rampa-czolo-poczatek', N.czolo_obudowy(-1), [(0.0, 0)], 'os'); czesc('rampa-czolo-koniec', N.czolo_obudowy(1), [(len(xs) * szyny.DL_RAMPY, 0)], 'os')
    czesc('rampa-koniec-nawy', N.koniec_nawy(), [(0.0, 0)], 'pas')
    baza.S.miejsce = None; q = baza.trasa.X_RAMPY; baza.X_RAMPY = q; a, b = (v - q for v in baza.otwor_rampy()[:2]); baza.X_RAMPY = 0.0; baza.S.miejsce = 'centrum'; dane['otwor'] = [round(a, 2), round(b, 2)]
    dl = a - 30; czesc('rampa-strop', N.strop_przed_rampa(dl), [(dl / 2, dno)], 'pas', 'dlugosc', dlugosc=dl)
    dl = 2 * szyny.L; czesc('rampa-strop-za', N.strop_przed_rampa(dl, 'Akwedukt · strop za otworem'), [(b + 60 + dl / 2, dno)], 'pas', 'x', dlugosc=dl)
    czesc('rampa-wylot', N.rama_wylotu(a, b, 1175.0), [((a + b) / 2, dno)], 'pas', 'dlugosc', dlugosc=b - a)
    # podpory co 946 m mają różną wysokość, a na drugiej planecie jeszcze inną: część ma 1000 m i gra rozciąga jej trzon (z od 60 do 760 m)
    wys = []
    for i in range(12):
        x = 1419 + i * 946.0; z = baza.trasa.os_lotu(baza.KM_RAMPY[0] + x / 1000)[0]; h = z - 735 - (baza.Z_TUNELU - 690)
        if h < 120: continue
        if z - 735 > -2740: break
        wys.append((x, h))
    czesc('rampa-podpora', N.slup(1000.0, 'Akwedukt · podpora rampy'), [], 'pas'); el.extend(dict(czesc='rampa-podpora', x=x, z=-690, rama='pas', wysokosc=round(h, 1)) for x, h in wys)
    dane['podpora'] = dict(wysokosc=1000, trzon=[60, 740])


# ── Wyrzutnia i zejście z miasta A (przęsła 157–191) ──
def zbierz(buduj):
    """Uruchamia budowę koncepcji bez sceny: [(obiekt, [(x, y, z)…], na osi lotu, z pasa)] w kolejności `baza.postaw`."""
    lista = []; stare = baza.postaw, baza.wytnij, baza.kolekcja_koncepcji
    class _Kol: objects = []
    baza.postaw = lambda o, m, dane=None, pochylenie=None, na_osi=True, z_pasa=None, kolekcja=None: lista.append((o, [tuple(float(v) for v in q) for q in m], na_osi, z_pasa)) or o
    baza.wytnij = lambda *a, **k: None; baza.kolekcja_koncepcji = lambda: _Kol; baza.S.kadr = None
    try: buduj()
    finally: baza.postaw, baza.wytnij, baza.kolekcja_koncepcji = stare
    return lista


def nazwa_pliku(t):
    import unicodedata
    t = unicodedata.normalize('NFKD', t.replace('ł', 'l').replace('Ł', 'L')).encode('ascii', 'ignore').decode().lower(); return '-'.join(''.join(c if c.isalnum() else ' ' for c in t).split())


def wytnij_z(q, w_srodku):
    """Trójkąty, które w całości leżą w bryle bramy (`w_srodku(x, y, z)` na narożnikach), wypadają."""
    m = ~w_srodku(*q[0].T).reshape(-1, 3).all(1); return tuple(None if t is None else t.reshape(-1, 3, t.shape[1])[m].reshape(-1, t.shape[1]) for t in q)


def w_bramie(x, y, z):
    """Czy punkt przęsła 160 (x od jego środka, z od osi pasów) siedzi w kamieniu Bramy: w bloku portali razem z ich przejazdami, w przyczółku
    Grzbietu albo za uskokami łuku. Zapas 40 m zostawia w ścianie zakładkę."""
    import czolo_brama_wymiary as WB, czolo_brama_luk as LK
    s = x + baza.KROK / 2 + 40; z = z + baza.Z_TUNELU; r = np.abs(y); P = LK.PRZYCZOLEK; w_ = (r < WB.PROMIENIE[0] + 30) & (z < WB.Z_BLOKU) & (s < -WB.X_PORTALU)
    w_ |= (y > P['y0']) & (s < -P['x']) & (z < P['z'] + 2)
    for j, l in enumerate(WB.LICA): w_ |= (r > WB.PROMIENIE[j]) & (s < -l)
    return w_


def zejscie_gry(opis):
    """Przęsła 160–191: dno, cokoły, miasto na tarasach i estakada z `zejscie.py`, każda odmiana raz. Szyna główna jest prosta, a na opadającą
    oś gnie ją shader (`TRYB.rampa`), dlatego przęsło składa się z czterech ćwiartek. Wyrzutnia: jarzma stoją parami w przęsłach 158 i 159."""
    baza.S.miejsce = 'koniec_a'; baza.KRAWEDZ_CZOLA = 'A'
    import zejscie as ZJ, zejscie_plan as ZP, zejscie_wyrzutnia as WY_, zejscie_estakada as ZE
    A, B, D = szyny.X0, szyny.X1, szyny.DL_ODCINKA; wys = opis['wysokosci'] = {}
    if chce('szyny', 'szyny-zejscie'):
        q = narozniki(szyny.odcinek_glowny()); cw = [(tuple(k + (i - 1.5) * D * np.array((1, 0, 0), np.float32) if j == 0 else k for j, k in enumerate(q))) for i in range(4)]
        ws = {'bryla': dwustronne_porecze(q, D)}; ws['bryla'] = sklej([(ws['bryla'][0] + np.array(((i - 1.5) * D, 0, 0), np.float32), *ws['bryla'][1:]) for i in range(4)]); ws['fala'] = sklej([paski('LP', szyny.CEWKI_ODKRYTE, (i - 2) * D, (i - 1) * D) for i in range(4)])
        for p in (1, 2): ws[f'poziom{p}'] = sklej([warstwy_z([szyny_z_przekroju(p, None, 'LP', (i - 2) * D, (i - 1) * D)])['bryla'] for i in range(4)])
        zapisz('szyny-zejscie', ws, modul='szyny', odmiana='zejscie', rodzaj='szyny', dlugosc=B - A, podzialka=szyny.L / szyny.CEWKI_ODKRYTE)
    if chce('szyny', 'szyny-zejscie-boczne'):
        ws = {**warstwy_z([szyny.boczne_odkryte()]), 'fala': paski('WZ', szyny.CEWKI_ODKRYTE, A, B)}; ws['bryla'] = dwustronne_porecze(ws['bryla'], B - A)
        for p in (1, 2): ws[f'poziom{p}'] = warstwy_z([szyny_z_przekroju(p, None, 'WZ', A, B)])['bryla']
        zapisz('szyny-zejscie-boczne', ws, modul='szyny', odmiana='zejscie-boczne', rodzaj='szyny', dlugosc=B - A, podzialka=szyny.L / szyny.CEWKI_ODKRYTE)
    ZJ.BEZ = ['wyrzutnia']; ZJ.szyny_zejscia = lambda b: None; stoi, ekrany, siatki = {n: [] for n in range(BRAMA, PIERWSZE)}, {}, {}
    def odmiana(ident_, o_): siatki.setdefault(ident_, []).append(o_)
    for o, miejsca, _, _ in zbierz(lambda: ZJ.zbuduj(baza)):
        if o.name.startswith('Zejście · początek'): continue                 # koniec kręgosłupa siedzi teraz w przyczółku Bramy
        nr = [(round(x / baza.KROK - .5) + BRAMA, z) for x, _, z in miejsca]
        if o.name.startswith('Ekran'): ekrany.update({n: o for n, _ in nr}); continue
        id_ = nazwa_pliku(o.name.split('.')[0]).replace('sciag', 'sierpy').replace('widelki', 'sierpy') if ' · ściąg' in o.name else nazwa_pliku(o.name.split('.')[0])
        odmiana(id_, o)
        for n, z in nr:
            if id_ not in [q for q, _ in stoi[n]]: stoi[n].append((id_, z))
    dane = {id_: [(o.name, narozniki(o)) for o in lista] for id_, lista in siatki.items()}; gotowe = {}
    for n, lista in stoi.items():
        ids = opis['przesla'][str(n)] = ['szyny-zejscie-boczne', 'szyny-zejscie']; lista.sort(key=lambda q: not q[0].startswith(('zejscie-sierpy', 'zejscie-widelki')))
        # Uproszczone poziomy ma całe przęsło naraz i wozi je jego konstrukcja (sierpy albo widełki, jedyna część bez powtórzeń):
        # z daleka przęsło to jeden egzemplarz, a nie sześć.
        cale = sklej([(q[0] + np.array((0, 0, z), np.float32), *q[1:]) for id_, z in lista for _, q in dane[id_]])
        if n == BRAMA: cale = wytnij_z(cale, w_bramie)
        for id_, z in lista:
            brama = n == BRAMA; nowy = id_ + '-przy-bramie' if brama else id_
            if nowy not in gotowe:
                q = sklej([k for _, k in dane[id_]])
                if brama: przes = np.array((0, 0, z), np.float32); q = wytnij_z(q, lambda x, y, zz, dz=z: w_bramie(x, y, zz + dz))
                gotowe[nowy] = len(q[0]) > 0
                if gotowe[nowy] and chce('zejscie', nowy):
                    ws = {'bryla': q}; b, _, miejsca = zielen_z(q); dr = {}
                    if id_ == lista[0][0]: c, korony, _ = zielen_z(cale); ws['calosc'] = sklej([c, korony]) if len(korony[0]) else c
                    else: dr['sam_pelny'] = True
                    if len(miejsca): ws['bryla'] = b; dr['drzewa'] = [[round(float(v), 3) for v in w_] for w_ in miejsca]
                    if 'cokol' in nowy and n in ekrany: ws['ekran-kosmos'] = narozniki(ekrany[n])
                    zapisz(nowy, ws, modul='zejscie', odmiana=nowy[8:], rodzaj='wyroznione', dlugosc=szyny.L, **dr)
            if gotowe[nowy]:
                ids.append(nowy)
                if z: wys.setdefault(str(n), {})[nowy] = round(z, 3)
    # wyrzutnia w kanale: para jarzm z łożami i torem świateł, dziób szyny, promy obsługi, wręgi pasów bocznych w szybie pod miastem
    gora = -baza.Z_TUNELU
    def para_jarzm(f): f(); q = narozniki(R.czesc('jarzmo', 'rampa')); return [(q[0] + np.array((x, 0, 0), np.float32), *q[1:]) for x in (-473.0, 473.0)]
    if chce('wyrzutnia'):
        q = [*para_jarzm(WY_.jarzmo), *para_jarzm(WY_.loze)]; WY_.swiatla(); q = sklej([*q, narozniki(R.czesc('światła', 'rampa'))]); fale = []
        for x in (-473.0, 473.0):
            for s in (-1, 1): WY_.obwod([(x_, s * a) for x_, a in ((1338.5, 85), (1348.5, 85), (1348.5, 98.6), (1338.5, 98.6))], tuple(float(v) for v in fala.KOLOR) + (1.0,))
            f = narozniki(R.czesc('fala', 'rampa')); fale.append((f[0] + np.array((x, 0, 0), np.float32), *f[1:]))
        zapisz('wyrzutnia-jarzma', {'bryla': q, 'fala': sklej(fale)}, modul='wyrzutnia', odmiana='jarzma', rodzaj='rampa', dlugosc=szyny.L)
        o = szyny.dziob(); q = narozniki(o); zapisz('wyrzutnia-dziob', {'bryla': (q[0] + np.array((B, 0, 0), np.float32), *q[1:])}, modul='wyrzutnia', odmiana='dziob', rodzaj='rampa', dlugosc=szyny.L)
        WY_.promy(); q = narozniki(R.czesc('promy', 'rampa')); zapisz('wyrzutnia-promy', {'bryla': (q[0] + np.array((szyny.L * 1.5, 0, 0), np.float32), *q[1:])}, modul='wyrzutnia', odmiana='promy', rodzaj='rampa', dlugosc=szyny.L)
        ZE.wregi_dolne(); zapisz('wyrzutnia-wregi', {'bryla': narozniki(R.czesc('wręgi', 'przeslo'))}, modul='wyrzutnia', odmiana='wregi', rodzaj='przeslo', dlugosc=szyny.L)
    opis['przesla'].update({str(WYRZUTNIA): ['szyny-zejscie-boczne', 'wyrzutnia-dziob', 'wyrzutnia-wregi'], '158': ['szyny-zejscie-boczne', 'szyny-zejscie', 'wyrzutnia-jarzma', 'wyrzutnia-wregi', 'wyrzutnia-promy'], '159': ['szyny-zejscie-boczne', 'szyny-zejscie', 'wyrzutnia-jarzma', 'wyrzutnia-wregi']})
    for n in (157, 158, 159): wys[str(n)] = {id_: gora for id_ in opis['przesla'][str(n)] if id_ in ('wyrzutnia-dziob', 'wyrzutnia-jarzma', 'wyrzutnia-promy')}


# ── Czoła miast ──
# Czoło to kilka części w osiach krawędzi: X od krawędzi miasta w kierunku jazdy, Z od osi pasów. Podział idzie po Y, bo każda część wybiera
# poziom szczegółów według własnej odległości. Inne czoło: nowy wpis tutaj (funkcja `zbuduj` woła `baza.postaw`), reszta bez zmian.
CZOLA = {
    'brama': dict(przeslo=BRAMA, modul='czolo_brama', krawedz='A', odbij=True, podzial=((-1e6, -13000, 'wieza-planety'), (-13000, -5300, 'planeta'), (-5300, 5300, 'srodek'), (5300, 1e6, 'kosmos'))),
    'klif': dict(przeslo=KLIF, modul='czolo_klif', krawedz='B', odbij=False, podzial=((-1e6, -13000, 'wieza-planety'), (-13000, -4000, 'planeta'), (-4000, 4000, 'srodek'), (4000, 1e6, 'kosmos'))),
}
PARA_CZOLA, BEZ_CZOLA = ('Klif · mgła kaskad',), ('Klif · podgląd',)


def czola(opis):
    import importlib
    opis['czola'] = {}
    for nazwa, C in CZOLA.items():
        ids = [f'{nazwa}-{k}' for *_, k in C['podzial']]; opis['czola'][nazwa] = dict(przeslo=C['przeslo'], czesci=ids)
        if not chce(*ids, nazwa): continue
        baza.S.miejsce = 'czolo_b'; baza.KRAWEDZ_CZOLA = C['krawedz']; mod = importlib.import_module(C['modul'])
        if hasattr(mod, 'tunel_za_portalem'): mod.tunel_za_portalem = lambda *a, **k: None
        zw, para, woda, ekr = [], [], [], []
        def stoi(o, miejsca):
            q = narozniki(o, C['odbij'])
            for x, y, z in miejsca: yield (q[0] + np.array((-x if C['odbij'] else x, y, z - baza.Z_TUNELU), np.float32), *q[1:])
        for o, miejsca, _, _ in zbierz(lambda: mod.zbuduj(baza)):
            if o.name.startswith(BEZ_CZOLA): continue
            if o.name.startswith('Ekran'):
                q = next(stoi(o, miejsca)); uv = q[3]
                if C['odbij']: uv = uv.copy(); uv[:, 0] = uv[:, 0].min() + uv[:, 0].max() - uv[:, 0]      # odbite czoło czyta się w drugą stronę
                c = q[2].copy(); c[:] = (.010, .013, .017, 0)                # zgaszona tafla: obraz daje moduł propagandy
                ekr.append((nazwa_pliku(o.name[5:]), (*q[:2], c, uv))); continue
            (para if o.name.startswith(PARA_CZOLA) else zw).extend((q[0], q[1], q[2], None) for q in stoi(o, miejsca))
        zaslony = narozniki(mod.zaslony(), C['odbij']) if hasattr(mod, 'zaslony') else None      # tło sal dla uproszczonych poziomów
        if zaslony: zaslony[0][:, 2] -= baza.Z_TUNELU
        cale = sklej(zw); sr = lambda q: q[0].reshape(-1, 3, 3)[:, :, 1].mean(1); y = sr(cale)
        for a, b, k in C['podzial']:
            bierz = lambda q, m: tuple(None if t is None else t.reshape(-1, 3, t.shape[1])[m].reshape(-1, t.shape[1]) for t in q)
            ws, dr = {}, {}; q = bierz(cale, (y >= a) & (y < b)); q, korony, miejsca = zielen_z(q); ws['bryla'] = q
            if len(korony[0]): ws['korony'] = korony
            if len(miejsca): dr['drzewa'] = [[round(float(v), 3) for v in w_] for w_ in miejsca]
            if para: p = sklej(para); m = (sr(p) >= a) & (sr(p) < b); ws.update({'para': bierz(p, m)} if m.any() else {})
            if zaslony: m = (sr(zaslony) >= a) & (sr(zaslony) < b); ws.update({'zaslony': (*bierz(zaslony, m)[:3], None)} if m.any() else {})
            for e, qe in ekr:
                if a <= qe[0][:, 1].mean() < b: ws[f'ekran-{e}'] = qe
            zapisz(f'{nazwa}-{k}', ws, modul=C['modul'], odmiana=k, rodzaj='czolo', czolo=nazwa, dlugosc=0, **dr); print(f'  drzew {len(miejsca)}', flush=True)


# ── Platformy ──
def platformy_gry(opis):
    for nazwa in platformy.MIARY:
        if nazwa in platformy.DUZE[1:] and not (statki.KAT / f'{nazwa}.npz').exists(): print(f'!! brak map kadłuba {nazwa}: statki.py -- {nazwa}', flush=True); continue
        k = statki.kadlub(nazwa, None if nazwa == 'atlas' else platformy.UCHWYT[nazwa])
        opis['statki'][nazwa] = dict(nad_osia=round(float(k.dz), 3), lo=[round(float(q), 2) for q in k.lo], hi=[round(float(q), 2) for q in k.hi])
        for kier in (-1,) if nazwa in platformy.DUZE[1:] else (1, -1):      # wielkie z naprzeciwka jadą tylko pasem powrotnym
            id_ = f'platforma-{nazwa}' + ('' if kier > 0 else '-pod-prad')
            if not chce('platformy', id_, nazwa): continue
            q = platformy.MIARY[nazwa]; o = platformy.platforma(nazwa, kier); pudlo = np.array([v[:] for v in o.bound_box])
            zapisz(id_, warstwy_z([o], kier < 0), modul='platformy', odmiana=nazwa, kierunek=kier, rodzaj='platforma', dlugosc=float(np.ptp(pudlo[:, 0])), polowa=(q['przod'] - q['tyl']) / 2, **({'obwod': True} if nazwa in platformy.DUZE and kier < 0 else {}))


# ── Pasy od planety i obwód ──
def przesuniete(q, dy, dz=0.0): return (q[0] + np.array((0, dy, dz), np.float32), *q[1:])
def pas_fali(q, nr): c = q[2].copy(); c[:, 2] = nr; return (q[0], q[1], c, q[3])


def obwod_gry(opis):
    """Nowe pasy od planety na przęsłach 160–857 (`powrot.py`), przęsła obwodu (`wiraz_bryly.py`) i znaki przed zwrotnicą. Każda część ma w opisie
    `obwod`: bez rozjazdów w trasie gra jej nie wczytuje. `opis.obwod.luk` to części kolejnych przęseł łuku, `zjazd` — zjazdu do miasta A, od końca."""
    import powrot, wiraz_bryly as WB, obwod
    A, B = szyny.X0, szyny.X1; dodatek = dict(obwod=True)
    if chce('powrot', 'szyny-powrot'):
        # cała długość i dwa końce ucięte na kurtynach portali
        for ident_, n, (a, b) in (('szyny-powrot', 500, (A, B)), ('szyny-powrot-brama', 161, powrot.zasieg_szyn(161)), ('szyny-powrot-klif', 856, powrot.zasieg_szyn(856))):
            ile = max(1, round(szyny.CEWKI_ODKRYTE * (b - a) / szyny.L)); W_ = szyny.Y_WEWN; ws = warstwy_z([powrot.szyny_powrotu() if n == 500 else powrot.szyny_do_kurtyny(n)]); ws['bryla'] = dwustronne_porecze(ws['bryla'], b - a)
            ws['fala'] = sklej([pas_fali(przesuniete(paski('LP', ile, a, b), powrot.Y_DUZY), 0), pas_fali(przesuniete(paski('W', ile, a, b), powrot.Y_MALY - W_), .5), pas_fali(przesuniete(paski('W', ile, a, b), powrot.Y_DOLNY - W_, powrot.Z_DOLNY), 1)])
            for p in (1, 2):
                g = warstwy_z([szyny_z_przekroju(p, None, 'L', a, b)])['bryla']; m = warstwy_z([szyny_z_przekroju(p, None, 'W', a, b)])['bryla']
                ws[f'poziom{p}'] = sklej([przesuniete(g, powrot.Y_DUZY), przesuniete(m, powrot.Y_MALY - W_), przesuniete(m, powrot.Y_DOLNY - W_, powrot.Z_DOLNY)])
            zapisz(ident_, ws, modul='szyny', odmiana=ident_.split('-', 1)[1], rodzaj='szyny', dlugosc=b - a, podzialka=(b - a) / ile, **dodatek)
    if chce('wiraz', 'wiraz-szyna'):
        ws = {**warstwy_z([WB.szyna()]), 'fala': paski('LP', szyny.CEWKI_ODKRYTE, A, B)}; ws['bryla'] = dwustronne_porecze(ws['bryla'], B - A)
        for p in (1, 2): ws[f'poziom{p}'] = warstwy_z([szyny_z_przekroju(p, None, 'L', A, B)])['bryla']
        zapisz('wiraz-szyna', ws, modul='szyny', odmiana='wiraz', rodzaj='szyny', dlugosc=B - A, podzialka=szyny.L / szyny.CEWKI_ODKRYTE, **dodatek)
    def czesc(id_, f, modul, rodzaj=None):
        if not chce(modul, id_): return
        lista = f(); lista = list(lista) if isinstance(lista, (list, tuple)) else [lista]; r = rodzaj or next(o['rodzaj'] for o in lista if not o.name.startswith('Ekran')); r = 'wyroznione' if r == 'czolo' else r; ws = warstwy_z(lista); b, korony, miejsca = zielen_z(ws['bryla']); dr = {}
        if len(miejsca): ws['bryla'] = b; ws['korony'] = korony; dr['drzewa'] = [[round(float(v), 3) for v in w_] for w_ in miejsca]
        zapisz(id_, ws, modul=modul, odmiana=id_.split('-', 1)[1], rodzaj=r, dlugosc=szyny.L, **dr, **dodatek)
    uzyte = {}
    for n in range(BRAMA, KLIF):
        ids = opis['przesla'][str(n)]; k = powrot.odmiana(n)
        if powrot.zasieg_szyn(n): ids.append({161: 'szyny-powrot-brama', 856: 'szyny-powrot-klif'}.get(n, 'szyny-powrot'))      # za kurtyną portalu szyn nie ma
        if k is not None: uzyte[k] = True; ids.append(f'powrot-{nazwa_pliku(k)}')
        if (z := getattr(WB, 'BRAMOWNICE', {}).get(n)): ids.append(f'znak-{nazwa_pliku(z)}')
    for k in uzyte: czesc(f'powrot-{nazwa_pliku(k)}', powrot.ODMIANY[k], 'powrot')
    for z in sorted(set(getattr(WB, 'BRAMOWNICE', {}).values())): czesc(f'znak-{nazwa_pliku(z)}', lambda z=z: WB.bramownica(z == 'ostatnia'), 'znak', 'wyroznione')
    q = obwod.Obwod(baza.R_RINGU, obwod.PRZESLO_ROZJAZDU * baza.KROK); ile = round(q.dl / baza.KROK); luk = []
    for i in range(ile):
        k = WB.odmiana(i, ile); luk.append(['wiraz-szyna', *([f'wiraz-{nazwa_pliku(k)}'] if k is not None else [])])
    for k in WB.ODMIANY: czesc(f'wiraz-{nazwa_pliku(k)}', WB.ODMIANY[k], 'wiraz')
    opis['obwod'] = dict(luk=luk, zjazd=[['wiraz-szyna']])
    # łącznice dolnego pasa: szyna małego pasa w osi części, dźwigar i dworce z `lacznice_bryly.py`
    import lacznice
    try: import lacznice_bryly as LB
    except ModuleNotFoundError: LB = None
    if chce('lacznica', 'lacznica-szyna'):
        ws = warstwy_z([lacznice.szyna()]); W_ = szyny.Y_WEWN; ws['fala'] = pas_fali(przesuniete(paski('W', szyny.CEWKI_ODKRYTE, A, B), -W_), 1)
        for p in (1, 2): ws[f'poziom{p}'] = przesuniete(warstwy_z([szyny_z_przekroju(p, None, 'W', A, B)])['bryla'], -W_)
        zapisz('lacznica-szyna', ws, modul='szyny', odmiana='lacznica', rodzaj='szyny', dlugosc=B - A, podzialka=szyny.L / szyny.CEWKI_ODKRYTE, **dodatek)
    strona = lambda k: nazwa_pliku(k.replace('-', ' przed ').replace('+', ' za '))      # „liny-3” i „liny+3” to dwie różne części
    N_ = lacznice.RAMIE_PRZESEL; opis['obwod']['lacznice'] = []
    for c in lacznice.LACZNICE:
        klucze = [LB.odmiana(c, k) if LB else None for k in range(-N_, N_ + 1)]
        opis['obwod']['lacznice'].append(dict(srodek=c, przesla=[['lacznica-szyna', *([f'lacznica-{strona(k)}'] if k is not None else [])] for k in klucze]))
    if LB:
        for k in LB.ODMIANY: czesc(f'lacznica-{strona(k)}', LB.ODMIANY[k], 'lacznica')
    if hasattr(WB, 'slup'): czesc('zjazd-slup', WB.slup, 'zjazd', 'rampa'); opis['obwod']['podpora'] = dict(czesc='zjazd-slup', gora=735, dol=-1000, najnizszy=150)


def main():
    t0 = time.time(); opis = dict(przeslo=baza.KROK, pierwsze=PIERWSZE, koniec=KONIEC, przesla={}, zamkniecia={}, statki={},
                                  fala=dict(polowa=.82, zanik=[1.25, 1.15], koniec=fala.CIEN, moc=fala.MOC, barwa=[float(q) for q in fala.KOLOR], biel=[float(q) for q in fala.BIEL], maska=1.25))
    szyny_gry(); otoczenia(opis); rampa(opis); platformy_gry(opis); czola(opis); zejscie_gry(opis); obwod_gry(opis); opis['pierwsze'] = WYRZUTNIA
    opis['przesla'] = dict(sorted(opis['przesla'].items(), key=lambda q: int(q[0])))
    if not TYLKO:
        for f in WY.glob('*.bin'):
            if f.stem not in ZAPISANE: f.unlink(); f.with_suffix('.json').unlink(missing_ok=True)      # część, której koncepcja już nie ma
    WY.mkdir(parents=True, exist_ok=True); (WY / 'opis.json').write_text(json.dumps(opis, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'gotowe po {time.time() - t0:.0f} s: {len(list(WY.glob("*.bin")))} części w {WY}', flush=True)
    if ARG.get('gra') != '0': subprocess.run(['node', 'scripts/tor21-gry.mjs', *(ZAPISANE if TYLKO else [])], cwd=baza.REPO, check=True)


from blokada import LekkaPraca                                             # noqa: E402
if __name__ == '__main__':                                                   # `koncepcje/lewa/eksport_lewa.py` bierze stąd same funkcje
    with LekkaPraca(): main()
