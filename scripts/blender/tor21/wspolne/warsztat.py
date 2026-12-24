# WARSZTAT TERRA NOVY DLA KONCEPCJI: pomocnicy z r01-warsztat.py, r01-terra-nova.py i `tarcza_xz` z r01-orbita.py, w metrach
# i bez czyszczenia sceny (oryginał przy wczytaniu kasuje wszystko, dlatego nie wykonuj go wprost).
#   import warsztat as w
#   w.block(0, 0, -780, 1892, 1400, 60, w.graphite, 40, 12)      # środek x, y; dół z; szerokość x, głębokość y, wysokość; ścięcie, faza
#   w.beam((-900, 0, -700), (900, 0, −700), 40, w.steel)          # belka między punktami
#   czesc = w.czesc('Przęsło toru')                               # bierze wszystko od ostatniego `czesc` i czyści bufor
import ast
import sys
from pathlib import Path
import bpy

_KAT = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists()) / 'scripts/blender'


def _wczytaj():
    for nazwa in ('r01-warsztat.py', 'r01-terra-nova.py'):
        plik = _KAT / nazwa
        kod = plik.read_text(encoding='utf-8').replace('bpy.ops.wm.read_factory_settings(use_empty=True)', '')
        q = dict(globals()); q['__file__'] = str(plik); q['Path'] = Path
        exec(compile(kod, str(plik), 'exec'), q)
        globals().update({k: v for k, v in q.items() if not k.startswith('__')})
        # Funkcje mają własny słownik globalny `q`, więc bufory V, F, M są wspólne przez ten sam obiekt listy.
    zr = (_KAT / 'r01-orbita.py').read_text(encoding='utf-8')
    for w in ast.parse(zr).body:
        if isinstance(w, ast.FunctionDef) and w.name == 'tarcza_xz': exec(ast.get_source_segment(zr, w), globals())


_wczytaj()

# Litery i cyfry, których r01-terra-nova.py nie ma, w tym samym szablonie: pole 6 × 10, ścięte narożniki, jedna grubość kreski.
_KOLO = [[6, 8], [6, 9], [5, 10], [1, 10], [0, 9], [0, 1], [1, 0], [5, 0], [6, 1]]
for _z, _s in {
    'B': [[[0, 0], [0, 10], [5, 10], [6, 9], [6, 6], [5, 5], [0, 5]], [[4, 5], [5, 5], [6, 4], [6, 1], [5, 0], [0, 0]]],
    'C': [_KOLO + [[6, 2]]],
    'F': [[[6, 10], [0, 10], [0, 0]], [[0, 5], [5, 5]]],
    'G': [_KOLO + [[6, 5], [3.4, 5]]],
    'H': [[[0, 0], [0, 10]], [[6, 0], [6, 10]], [[0, 5], [6, 5]]],
    'I': [[[3, 0], [3, 10]], [[1, 10], [5, 10]], [[1, 0], [5, 0]]],
    'J': [[[2.5, 10], [6, 10], [6, 1], [5, 0], [1, 0], [0, 1], [0, 3]]],
    'L': [[[0, 10], [0, 0], [6, 0]]],
    'M': [[[0, 0], [0, 10], [3, 5], [6, 10], [6, 0]]],
    'P': [[[0, 0], [0, 10], [5, 10], [6, 9], [6, 6], [5, 5], [0, 5]]],
    'Q': [[[1, 0], [0, 1], [0, 9], [1, 10], [5, 10], [6, 9], [6, 1], [5, 0], [1, 0]], [[3.6, 2.6], [6.4, -.4]]],
    'S': [[[6, 8], [6, 9], [5, 10], [1, 10], [0, 9], [0, 6], [1, 5], [5, 5], [6, 4], [6, 1], [5, 0], [1, 0], [0, 1], [0, 2]]],
    'U': [[[0, 10], [0, 1], [1, 0], [5, 0], [6, 1], [6, 10]]],
    'W': [[[0, 10], [0, 0], [3, 5], [6, 0], [6, 10]]],
    'X': [[[0, 0], [6, 10]], [[0, 10], [6, 0]]],
    'Y': [[[0, 10], [0, 7], [3, 4], [6, 7], [6, 10]], [[3, 4], [3, 0]]],
    'Z': [[[0, 10], [6, 10], [0, 0], [6, 0]]],
    '3': [[[0, 8], [1, 10], [5, 10], [6, 9], [6, 6], [5, 5], [2, 5]], [[4, 5], [5, 5], [6, 4], [6, 1], [5, 0], [1, 0], [0, 2]]],
    '4': [[[4.6, 0], [4.6, 10], [0, 3], [6, 3]]],
    '5': [[[6, 10], [0, 10], [0, 5.6], [5, 5.6], [6, 4.6], [6, 1], [5, 0], [1, 0], [0, 2]]],
    '6': [[[6, 8], [6, 9], [5, 10], [1, 10], [0, 9], [0, 1], [1, 0], [5, 0], [6, 1], [6, 4.6], [5, 5.6], [0, 5.6]]],
    '7': [[[0, 10], [6, 10], [2, 0]]],
    '8': [[[1, 0], [0, 1], [0, 4], [1, 5], [0, 6], [0, 9], [1, 10], [5, 10], [6, 9], [6, 6], [5, 5], [6, 4], [6, 1], [5, 0], [1, 0]], [[1, 5], [5, 5]]],
    '9': [[[0, 2], [0, 1], [1, 0], [5, 0], [6, 1], [6, 9], [5, 10], [1, 10], [0, 9], [0, 5.4], [1, 4.4], [6, 4.4]]],
    '-': [[[1.4, 5], [4.6, 5]]], '.': [[[3, 0], [3, .5]]], '/': [[[0, 0], [6, 10]]],
}.items(): glyph.setdefault(_z, _s)
ZNAKI = ''.join(sorted(glyph))                       # wszystko, co umie `napis`
_napis_r01 = napis


def napis(text, x, y, z, h, m, deck=False, gr=1.28):
    """Litery z brył: środek napisu w (x, y, z), wysokość h, znak co 0,9 h, grubość kreski 0,1 h · gr.
    Domyślnie stoją na ścianie patrzącej w +Y (czyta się je od strony kosmosu, lico na y, góra w +Z); `deck=True` — leżą na pokładzie,
    lico na z, góra liter ku planecie (−Y). Na inną ścianę: zrób osobną `czesc` i obróć instancję. Małe litery stają się wielkimi."""
    text = text.upper(); zle = sorted(set(text) - set(glyph))
    if zle: raise ValueError('napis: brak znaków ' + ' '.join(zle) + ' (bez polskich znaków diakrytycznych); są: ' + ZNAKI)
    _napis_r01(text, x, y, z, h, m, deck, gr)


# Kody alfy powierzchni (kontrakt i `export()` z r01-warsztat.py); reszta materiałów to 0 = metal / ceramika.
KODY = {slab: .06, signal: .11, brass: .17, vent: .23, glazing: .35, szklo_ogrodu: .47, soft: .61, alert: .70, strip: .81, polar: .85,
        enamel: .89, scuk: .925, aqua: 1.0}


def czesc(nazwa, material=None):
    """Obiekt-wzór ze wszystkiego, co dodano od ostatniego wywołania; barwa i kod alfy w atrybucie „Color”."""
    import baza
    if not V: raise ValueError('Pusty bufor warsztatu: ' + nazwa)
    barwy = {k: (*pal[k].diffuse_color[:3], KODY.get(k, 0.0)) for k in set(M)}
    o = baza.czesc(nazwa, list(V), list(F), [barwy[k] for k in M], material)
    V.clear(); F.clear(); M.clear()
    return o


def tafla(punkty, m=None, na_zewnatrz=None):
    """Szyba: jeden arkusz bez grubości z punktów obrysu (wypukły, płaski). Normalna z prawej dłoni po kolejności punktów albo
    — pewniej — w stronę `na_zewnatrz` = (x, y, z). Materiały: `w.szyba` (dachy ogrodów), `w.galeria` (pasaż, hale w stalowych
    ramach), `w.szyba_b` (wielkie okna studni), `w.szyba_c` (przydymione). Działa z każdą funkcją warsztatu, ale bryła
    (`block`) robi z szyby pudło z sześciu szyb, więc do szkła używaj `tafla`."""
    p = [tuple(map(float, q)) for q in punkty]
    if na_zewnatrz is not None:
        n = [0.0] * 3
        for a, b in zip(p, p[1:] + p[:1]):
            for k in range(3): i, j = (k + 1) % 3, (k + 2) % 3; n[k] += (a[i] - b[i]) * (a[j] + b[j])
        if n[0] * na_zewnatrz[0] + n[1] * na_zewnatrz[1] + n[2] * na_zewnatrz[2] < 0: p.reverse()
    o = len(V); V.extend(p); F.append(tuple(range(o, o + len(p)))); M.append(szyba if m is None else m)


def nowy_kolor(nazwa, rgb, kod=0.0):
    """Własna barwa z kodem alfy (0,28 — burty promów — i 0,70 — światła progu portalu —
    zajmuje logika ringu; `alert` ma 0,70, więc na czerwone światła zrób własny kolor z kodem 0,81)."""
    k = mat(nazwa, rgb); KODY[k] = kod
    return k


# Przezroczyste szkło gry (wzory i liczby: `materialy.szklo`). Trójkąty tej barwy dostają w `baza.siatka` osobny materiał.
from materialy import SZKLA as _SZKLA                # noqa: E402
szyba, szyba_b, szyba_c, galeria = (nowy_kolor('TN • barwa ' + n, _SZKLA[n][1]['odcien'], _SZKLA[n][0]) for n in ('szyba', 'szyba_b', 'szyba_c', 'galeria'))
