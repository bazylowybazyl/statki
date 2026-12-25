# EKSPORT CZĘŚCI TORU LEWEJ STRONY: surowe siatki z tego katalogu, a potem zestaw gry (scripts/tor21-lewa-gry.mjs → assets/terra-nova/tor21/).
#   B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
#   "$B" -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/koncepcje/lewa/eksport_lewa.py                 # wszystko
#   … eksport_lewa.py -- tylko=wykop,portal                                                                                      # wybrane (początek id)
#   … eksport_lewa.py -- gra=0                                                                                                   # same surowe siatki
# Surowe: .tmp/blender/tor21/lewa-surowe/<id>.bin + <id>.json (format jak w ../../eksport_gry.py). Spis części: czesci_lewa.py. Bez karty i bez sceny.
import subprocess
import sys
import time
from pathlib import Path
import bpy

TU = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
ARG = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) if '=' in a)
sys.argv = sys.argv[:1]                              # wspólny eksport czyta parametry polecenia; nasze zostają u nas
for k in (TU.parents[1], TU): sys.path.insert(0, str(k))
import eksport_gry as E                                                      # noqa: E402
import czesci_lewa as C                                                      # noqa: E402
from narz_lewa import bez_swiatel                                            # noqa: E402

TYLKO = [q for q in ARG.get('tylko', '').split(',') if q]
E.WY = E.baza.REPO / '.tmp/blender/tor21/lewa-surowe'


def main():
    t0 = time.time(); zrobione = []
    for id_, (buduj, opis) in C.CZESCI.items():
        if TYLKO and not any(id_.startswith(q) for q in TYLKO): continue
        t = time.time(); ws = buduj(); ws = ws if isinstance(ws, dict) else {'bryla': ws}; czyste = {k: bez_swiatel(q) for k, q in ws.items()}; ws = {k: q for k, (q, _) in czyste.items()}
        if czyste['bryla'][1] is not None: ws['swiatla'] = czyste['bryla'][1]      # reflektory: tylko dla wypieku i podglądu
        E.zapisz(id_, ws, **{'modul': 'lewa', 'odmiana': id_, 'lewa': True, **opis}); zrobione.append(id_)
        p = ws['bryla'][0]; print(f'   {time.time() - t:.1f} s, obrys {p.min(0).round(1).tolist()} … {p.max(0).round(1).tolist()}', flush=True)
    przed = set(E.ZAPISANE); dodatek = C.z_trasy(E, lambda n: not TYLKO or any(q.startswith(n) or n.startswith(q) for q in TYLKO)); zrobione += [i for i in E.ZAPISANE if i not in przed and i not in zrobione]
    C.zapisz_opis(E.WY / 'opis.json', dodatek)
    if not TYLKO:
        for f in E.WY.glob('*.bin'):
            if f.stem not in zrobione: f.unlink(); f.with_suffix('.json').unlink(missing_ok=True)
    print(f'gotowe po {time.time() - t0:.0f} s: {len(zrobione)} części w {E.WY}', flush=True)
    if ARG.get('gra') != '0': subprocess.run(['node', 'scripts/tor21-lewa-gry.mjs', *(zrobione if TYLKO else [])], cwd=E.baza.REPO, check=True)


from blokada import LekkaPraca                                               # noqa: E402
with LekkaPraca(): main()
