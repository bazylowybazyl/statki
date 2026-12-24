# MIASTO ROZRYWKI „PALMA NOVA”: EKSPORT MODELI DO GRY (krok 1 z 2). Czysty Python z numpy, bez Blendera.
# Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Zestaw”.
#   python scripts/blender/tor21/miasto-b/eksport.py                    — wszystkie części, potem zestaw gry
#   python scripts/blender/tor21/miasto-b/eksport.py palma kolo         — wybrane części (nazwy katalogów)
#   python scripts/blender/tor21/miasto-b/eksport.py palma sprawdz=1    — sama kontrola, bez zapisu w assets
#   … gra=0                                                             — tylko surowe siatki
#   … swieze=1                                                          — bez pamięci gotowych modeli
# Krok 2: scripts/miastoB-gry.mjs (spawanie, poziomy, okluzja, pliki gry).
#
# Każda część (`miasto-b/<część>/zestaw.py`) idzie w osobnym procesie. Część, której brakuje albo która się wywaliła, wypada
# z komunikatem, a w zestawie gry zostaje jej poprzednia wersja.
# Surowe: .tmp/miasto-b/surowe/<część>/<id>.bin + <id>.json (układ jak w eksporcie toru) i rozstaw.json.
import hashlib
import importlib.util
import json
import re
import subprocess
import sys
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
REPO = TU.parents[3]
SUROWE = REPO / '.tmp/miasto-b/surowe'
WZOR_ID = re.compile(r'^[a-z][a-z0-9_]*$')
KOLUMNY = 10                                         # x, g, h, obrót, skala, ziarno, mnożnik Y, mnożnik Z, pochylenie, przechył


# ── Jedna część (proces potomny) ──
def tablice(s, gdzie, uv_wymagane=False):
    """Siatka z umowy → (poz, nor, kol, uv) float32 po sprawdzeniu; normalne płaskie, gdy ich nie ma."""
    p = np.asarray(s['poz'], np.float32).reshape(-1, 3)
    if len(p) % 3: raise ValueError(f'{gdzie}: {len(p)} narożników, a trójkąt ma trzy')
    k = np.asarray(s['kol'], np.float32)
    if k.shape != (len(p), 4): raise ValueError(f'{gdzie}: kol ma kształt {k.shape}, a ma być ({len(p)}, 4)')
    n = s.get('nor')
    if n is None:
        t = p.reshape(-1, 3, 3); q = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-12); n = np.repeat(q, 3, 0)
    n = np.asarray(n, np.float32)
    if n.shape != p.shape: raise ValueError(f'{gdzie}: nor ma kształt {n.shape}')
    dl = np.linalg.norm(n, axis=1, keepdims=True); n = n / np.where(dl > 1e-9, dl, 1)
    l = s.get('luna')
    if l is not None:
        l = np.asarray(l, np.float32)
        if l.shape != p.shape: raise ValueError(f'{gdzie}: luna ma kształt {l.shape}')
    uv = s.get('uv')
    if uv_wymagane and uv is None: raise ValueError(f'{gdzie}: ekran bez uv')
    if uv is not None: uv = np.asarray(uv, np.float32).reshape(-1, 2)
    for nazwa, t in (('poz', p), ('nor', n), ('kol', k), ('uv', uv), ('luna', l)):
        if t is not None and not np.isfinite(t).all(): raise ValueError(f'{gdzie}: NaN w {nazwa}')
    if len(k) and (k.min() < -1e-4 or k[:, 3].max() > 1.0001): raise ValueError(f'{gdzie}: barwa ujemna albo kod ponad 1')
    return p, n, k, uv, l


def json_gotowy(v):
    if isinstance(v, dict): return {str(k): json_gotowy(q) for k, q in v.items()}
    if isinstance(v, (list, tuple)): return [json_gotowy(q) for q in v]
    if isinstance(v, np.ndarray): return json_gotowy(v.tolist())
    if isinstance(v, np.generic): return v.item()
    return v


def zapisz(kat, id_, czesc):
    if not WZOR_ID.match(id_): raise ValueError(f'id „{id_}”: tylko małe litery, cyfry i _')
    poz = list(czesc.get('poziomy') or []); poz += [None] * (3 - len(poz)); opis = dict(czesc.get('opis') or {}); warstwy = {}
    if poz[0] is None: raise ValueError(f'{id_}: brak poziomu 0')
    drzewa = opis.pop('drzewa', None)
    for i, s in enumerate(poz[:3]):
        if s is not None: warstwy[f'poziom{i}'] = tablice(s, f'{id_}/poziom{i}')
    if (s := czesc.get('szklo')) is not None and len(s['poz']): warstwy['szklo'] = tablice(s, f'{id_}/szklo')
    for e in czesc.get('ekrany') or []: warstwy[f'ekran-{e["nazwa"]}'] = tablice(e['siatka'], f'{id_}/ekran {e["nazwa"]}', True)
    tab, od, h = {}, 0, hashlib.sha1()
    with open(kat / f'{id_}.bin', 'wb') as f:
        for nazwa, (p, n, k, uv, l) in warstwy.items():
            pola = {}
            for klucz, t, szer in (('p', p, 3), ('n', n, 3), ('c', k, 4), ('uv', uv, 2), ('l', l, 3)):
                if t is None: continue
                b = np.ascontiguousarray(t, '<f4').tobytes(); f.write(b); h.update(b); pola[klucz] = [od, szer]; od += len(b)
            tab[nazwa] = dict(narozniki=len(p), pola=pola)
    d = dict(id=id_, warstwy=tab, opis=json_gotowy(opis))
    if drzewa is not None and len(drzewa): d['drzewa'] = [[round(float(v), 3) for v in w] for w in np.asarray(drzewa, float).reshape(-1, 10)]
    h.update(json.dumps(d, sort_keys=True).encode()); d['odcisk'] = h.hexdigest(); (kat / f'{id_}.json').write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8')
    return ', '.join(f'{k} {q["narozniki"] // 3}' for k, q in tab.items())


def jedna(nazwa):
    kat = TU / nazwa; wy = SUROWE / nazwa; wy.mkdir(parents=True, exist_ok=True); t0 = time.time()
    for k in (TU.parent / 'wspolne', TU.parent / 'koncepcje/miasto-rozrywki', kat): sys.path.insert(0, str(k))
    spec = importlib.util.spec_from_file_location('zestaw', kat / 'zestaw.py'); m = importlib.util.module_from_spec(spec); sys.modules['zestaw'] = m; spec.loader.exec_module(m)
    ok, zle = [], []
    for id_, cz in m.czesci().items():
        try: print(f'  {id_}: {zapisz(wy, id_, cz)}', flush=True); ok.append(id_)
        except Exception as e: zle.append(id_); print(f'  !! {id_}: {e}', flush=True)
    miejsca = {}
    for id_, t in m.rozstaw().items():
        t = np.asarray(t, float); t = t.reshape(-1, t.shape[-1]) if t.size else np.zeros((0, 6))
        if not 6 <= t.shape[1] <= KOLUMNY: raise ValueError(f'rozstaw „{id_}”: {t.shape[1]} kolumn, a ma być od 6 do {KOLUMNY}')
        if not np.isfinite(t).all(): raise ValueError(f'rozstaw „{id_}”: NaN')
        if len(t): miejsca[id_] = [[round(float(v), 4) for v in w] for w in t]
    for id_ in ok:
        if id_ not in miejsca: print(f'  -- {id_}: bez miejsca w rozstaw() tej części', flush=True)
    for f in wy.glob('*.bin'):                       # model, którego część już nie ma
        if f.stem not in ok + zle: f.unlink(); f.with_suffix('.json').unlink(missing_ok=True)
    (wy / 'rozstaw.json').write_text(json.dumps(dict(czesc=nazwa, modele=ok, miejsca=miejsca)), encoding='utf-8')
    print(f'  {len(ok)} modeli, {sum(map(len, miejsca.values()))} sztuk, {time.time() - t0:.1f} s', flush=True)
    if zle: sys.exit(3)


# ── Wszystkie ──
def main():
    chce = [a for a in sys.argv[1:] if '=' not in a]; arg = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
    sa = sorted(q.parent.name for q in TU.glob('*/zestaw.py')); brak = [q for q in chce if q not in sa]
    for q in brak: print(f'!! {q}: nie ma pliku miasto-b/{q}/zestaw.py')
    for q in sorted(p.name for p in TU.iterdir() if p.is_dir() and p.name not in sa and not p.name.startswith(('_', '.'))): print(f'-- {q}: bez zestaw.py, pomijam')
    lista = [q for q in sa if not chce or q in chce]; dobre = []
    def zrob(q): return q, subprocess.run([sys.executable, str(Path(__file__).resolve()), '--czesc', q], capture_output=True, text=True, encoding='utf-8', errors='replace', env={**__import__('os').environ, 'PYTHONIOENCODING': 'utf-8', 'PYTHONDONTWRITEBYTECODE': '1', 'OPENBLAS_NUM_THREADS': '2'})
    with ThreadPoolExecutor(max_workers=int(arg.get('watki', 3))) as pula:
        for q, w in pula.map(zrob, lista):
            print(f'{q}:'); print(w.stdout.rstrip())
            if w.returncode in (0, 3): dobre.append(q)
            else: print(f'!! część „{q}” się wywaliła, zostaje jej poprzednia wersja:\n' + '\n'.join('     ' + l for l in w.stderr.strip().splitlines()[-8:]))
    if not dobre: print('Nic do zrobienia.'); return 1 if chce else 0
    if arg.get('gra') == '0': return 0
    return subprocess.run(['node', 'scripts/miastoB-gry.mjs', *dobre, *(['--sprawdz'] if arg.get('sprawdz') == '1' else []), *(['--swieze'] if arg.get('swieze') == '1' else [])], cwd=REPO).returncode


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    if '--czesc' in sys.argv:
        try: jedna(sys.argv[sys.argv.index('--czesc') + 1])
        except SystemExit: raise
        except Exception: traceback.print_exc(); sys.exit(1)
    else: sys.exit(main())
