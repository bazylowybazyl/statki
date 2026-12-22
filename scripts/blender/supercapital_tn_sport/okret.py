"""Składanie okrętu z modułów. Każdy moduł ma pamięć podręczną zależną od treści źródeł, a brakujące liczą się równolegle.

python okret.py <moduł> — liczy jeden moduł w osobnym procesie Blendera (woła go `zbuduj`)."""
import hashlib
import importlib
import pickle
import subprocess
import sys
import time
from pathlib import Path

TU = Path(__file__).resolve().parent
PAM = TU.parents[2] / '.tmp' / 'blender' / 'supercapital-tn-sport' / 'pamiec'
WSPOLNE = ('warsztat', 'powierzchnie', 'linie', 'plyty', 'przesla', 'powloki')
# kawałki budowane niezależnie od siebie: moduł albo moduł.funkcja
DZIALY = ('kadlub', 'wanna', 'maszynownia.kanaly', 'maszynownia.sciany', 'burta', 'kabina.pancerz', 'kabina.reaktor_', 'naped', 'spod', 'bron', 'osprzet.burty', 'osprzet.gora')


def skrot(n):
    h = hashlib.sha1()
    for m in WSPOLNE + (n.partition('.')[0],):
        h.update((TU / f'{m}.py').read_bytes())
    return h.hexdigest()[:16]


def policz(n):
    import warsztat as W
    stare = W.CZESCI[:]
    W.CZESCI.clear()
    t = time.time()
    m, _, f = n.partition('.')
    getattr(importlib.import_module(m), f or 'zbuduj')()
    print(f'> {time.time() - t:.1f} s')
    wynik = [(c.dzial, c.nazwa, c.pivot, c.v, c.f, c.m, c.g) for c in W.CZESCI if c.f]
    W.CZESCI[:] = stare
    PAM.mkdir(parents=True, exist_ok=True)
    for p in PAM.glob(f'{n}-*.pkl'):
        p.unlink()
    (PAM / f'{n}-{skrot(n)}.pkl').write_bytes(pickle.dumps(wynik, 5))


def zbuduj(tylko=None):
    import bpy
    import warsztat as W
    lista = [n for n in DZIALY if not tylko or n in tylko.split(',') or n.partition('.')[0] in tylko.split(',')]
    brak = [n for n in lista if not (PAM / f'{n}-{skrot(n)}.pkl').exists()]
    if brak:
        pr = [(n, subprocess.Popen([bpy.app.binary_path, '--background', '--factory-startup', '--python-exit-code', '1', '-P', str(TU / 'okret.py'), '--', n],
                                   stdout=subprocess.PIPE, stderr=subprocess.STDOUT)) for n in brak]
        for n, p in pr:
            wy = p.communicate()[0].decode('utf-8', 'replace')
            if p.returncode:
                print(wy[-3500:])
                raise SystemExit(f'moduł {n}: błąd budowy')
            for l in wy.splitlines():
                if l.startswith('>'):
                    print(n, l)
    for n in lista:
        for dz, nz, pv, v, f, m, g in pickle.loads((PAM / f'{n}-{skrot(n)}.pkl').read_bytes()):
            c = W.Czesc(dz, nz, pv)
            c.v, c.f, c.m, c.g = v, f, m, g
            W.CZESCI.append(c)


if __name__ == '__main__' and '--' in sys.argv:
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(TU))
    policz(sys.argv[sys.argv.index('--') + 1])
