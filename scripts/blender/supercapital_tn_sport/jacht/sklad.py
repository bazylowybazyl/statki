"""Składanie jachtu z modułów (własnych i niezmienionych modułów okrętu z folderu wyżej).

Każdy moduł ma pamięć podręczną zależną od treści źródeł, a brakujące liczą się równolegle.
python sklad.py <moduł> [gra] — liczy jeden moduł w osobnym procesie Blendera (woła go `zbuduj`).
Poziom `gra` to lekka wersja (`lekko.py`) z własną pamięcią; jej ludzie to lista miejsc, nie siatki.
Poziomy `dal1` i `dal2` to jeszcze rzadsze bryły, z których `oddalenie.py` składa model na oddalenie."""
import hashlib
import importlib
import math
import os
import pickle
import subprocess
import sys
import time
from pathlib import Path

TU = Path(__file__).resolve().parent
PAM = TU.parents[3] / '.tmp' / 'blender' / 'supercapital-tn-sport' / 'jacht' / 'pamiec'
WSPOLNE = ('warsztat', 'powierzchnie', 'linie', 'plyty', 'przesla', 'powloki', 'wspolne')
# kawałki budowane niezależnie od siebie: moduł albo moduł.funkcja; po dwukropku moduły, od których zależy
DZIALY = {'pancerz': (), 'dach': (), 'wnetrze': ('rzeczy',), 'hotel': ('rzeczy',), 'galerie': ('rzeczy', 'pancerz'), 'burty': ('rzeczy', 'burta'), 'kanaly': ('rzeczy', 'burty'), 'atrium': ('rzeczy', 'burty', 'kanaly'), 'dno': ('rzeczy', 'spod'), 'osprzet_j': ('osprzet', 'bron'), 'burta.swiatla_dziobowe': (), 'kabina.reaktor_': ('kadlub',), 'wanna': (), 'maszynownia.warga': (), 'naped': (), 'rufa_j': ('rzeczy', 'kanaly', 'burty')}


POZIOM = ['pelny']                          # albo 'gra', 'dal1', 'dal2'
LUDZIE = []                                 # miejsca ludzi z lekkiej wersji


def pamiec():
    return PAM if POZIOM[0] == 'pelny' else PAM.with_name(f'pamiec-{POZIOM[0]}')


def plik(m):
    return next(p for p in (TU / f'{m}.py', TU.parent / f'{m}.py') if p.exists())


def skrot(n):
    h = hashlib.sha1()
    for m in WSPOLNE + (n.partition('.')[0],) + tuple(DZIALY[n]):
        h.update(plik(m).read_bytes())
    if POZIOM[0] != 'pelny':
        h.update(plik('lekko').read_bytes())
    return h.hexdigest()[:16]


def policz(n):
    import warsztat as W
    t = time.time()
    lekko = None
    if POZIOM[0] != 'pelny':
        import lekko
        lekko.wlacz(POZIOM[0])
    m, _, f = n.partition('.')
    m = importlib.import_module(m)
    if lekko:
        lekko.po_wczytaniu()
    f = getattr(m, f or 'zbuduj')
    (W.obie if n in ('maszynownia.warga', 'maszynownia.wlot', 'burta.swiatla_dziobowe') else (lambda g: g()))(f)
    print(f'> {time.time() - t:.1f} s')
    wynik = [(c.dzial, c.nazwa, c.pivot, c.v, c.f, c.m, c.g) for c in W.CZESCI if c.f]
    if lekko:
        wynik = {'czesci': wynik, 'ludzie': lekko.LUDZIE, 'pomiar': dict(lekko.LICZNIK)}
    pam = pamiec()
    pam.mkdir(parents=True, exist_ok=True)
    for p in pam.glob(f'{n}-*.pkl'):
        p.unlink()
    (pam / f'{n}-{skrot(n)}.pkl').write_bytes(pickle.dumps(wynik, 5))


def zbuduj(tylko=None):
    import bpy
    import warsztat as W
    lista = [n for n in DZIALY if not tylko or n in tylko.split(',') or n.partition('.')[0] in tylko.split(',')]
    pam = pamiec()
    brak = [n for n in lista if not (pam / f'{n}-{skrot(n)}.pkl').exists()]
    pr = [(n, subprocess.Popen([bpy.app.binary_path, '--background', '--factory-startup', '--python-exit-code', '1', '-P', str(TU / 'sklad.py'), '--', n, POZIOM[0]],
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT)) for n in brak]
    zle = False
    for n, p in pr:
        wy = p.communicate()[0].decode('utf-8', 'replace')
        if p.returncode:
            print(f'moduł {n}: błąd budowy\n' + wy[-2600:])
            zle = True
        for l in wy.splitlines():
            if l.startswith('>'):
                print(n, l)
    if zle:
        raise SystemExit('budowa przerwana')
    for n in lista:
        w = pickle.loads((pam / f'{n}-{skrot(n)}.pkl').read_bytes())
        if isinstance(w, dict):
            LUDZIE.extend(w['ludzie'])
            w = w['czesci']
        for dz, nz, pv, v, f, m, g in w:
            c = W.Czesc(dz, nz, pv)
            c.v, c.f, c.m, c.g = v, f, m, g
            W.CZESCI.append(c)


def zapisz(skala, kat=24):
    """Siatki w jednostkach gry: obiekty mają skalę 1, początek w środku ciężkości albo w podanym punkcie obrotu."""
    import bpy
    import numpy as np
    import warsztat as W
    ile = 0
    for c in W.CZESCI:
        if not c.f:
            continue
        me = bpy.data.meshes.new(c.nazwa)
        V = np.array(c.v, dtype=np.float64) * skala
        P = np.array(c.pivot, float) * skala if c.pivot else V.mean(0)
        dl = np.fromiter((len(s) for s in c.f), np.int32, len(c.f))
        me.vertices.add(len(V))
        me.vertices.foreach_set('co', (V - P).astype(np.float32).ravel())
        me.loops.add(int(dl.sum()))
        me.loops.foreach_set('vertex_index', np.fromiter((i for s in c.f for i in s), np.int32, int(dl.sum())))
        me.polygons.add(len(dl))
        me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(dl)[:-1]].astype(np.int32))
        maty = list(dict.fromkeys(c.m))
        for m in maty:
            me.materials.append(W.PALETA[m])
        nr = {m: i for i, m in enumerate(maty)}
        me.polygons.foreach_set('material_index', np.fromiter((nr[m] for m in c.m), np.int32, len(dl)))
        me.polygons.foreach_set('use_smooth', np.array(c.g, dtype=bool))
        me.update(calc_edges=True)
        if me.validate():
            print('poprawiona siatka:', c.nazwa)
        me.set_sharp_from_angle(angle=math.radians(kat))
        ob = bpy.data.objects.new(c.nazwa, me)
        ob.location = P
        W.kolekcja(c.dzial).objects.link(ob)
        ile += int(dl.sum() - 2 * len(dl))
    bpy.context.view_layer.update()
    return ile


if __name__ == '__main__' and '--' in sys.argv:
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(TU), str(TU.parent)]
    arg = sys.argv[sys.argv.index('--') + 1:]
    POZIOM[0] = arg[1] if len(arg) > 1 else 'pelny'
    policz(arg[0])
    sys.stdout.flush()
    os._exit(0)                             # wynik już zapisany; zamykanie Blendera potrafi wisieć minutami
