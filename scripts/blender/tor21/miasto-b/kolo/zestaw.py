# MIASTO B · część „Koło”: Koło Fortuny, Most Złudzeń, Przystań Zero i park „Wielka Rafa”. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md.
#   python zestaw.py [id …]     liczby trójkątów i wymiary;  python kontrola.py — pełna kontrola;  podglad.py + podglad.mjs — obrazy bez Blendera
import sys
import time
from pathlib import Path
import numpy as np
sys.dont_write_bytecode = True
if str(Path(__file__).resolve().parent) not in sys.path: sys.path.insert(0, str(Path(__file__).resolve().parent))
import kolo_narzedzia as N                                                   # noqa: E402  (ustawia ścieżkę do modułów projektu)
import importlib                                                             # noqa: E402

MODULY = [m for m in ('kolo_obrecz', 'kolo_most', 'kolo_przystan', 'kolo_tory', 'kolo_atrakcje', 'kolo_wyspy') if (N.TU / (m + '.py')).exists()]


def czesci(moduly=None):
    W = {}
    for m in moduly or MODULY: W.update(importlib.import_module(m).czesci())
    return W


def rozstaw(moduly=None):
    W = {}
    for m in moduly or MODULY: W.update({k: np.asarray(v, float).reshape(-1, len(v[0])) for k, v in importlib.import_module(m).rozstaw().items() if len(v)})
    return W


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); mod = [a for a in sys.argv[1:] if a.startswith('kolo_')] or MODULY; R = rozstaw(mod)
    for m in mod:
        t = time.time(); C = czesci([m]); print(f'— {m} {time.time() - t:.1f} s')
        for k, c in C.items():
            n = [len(q['poz']) // 3 for q in c['poziomy']]; p = c['poziomy'][0]['poz']; print(f'{k:16s} {n[0]:6d}/{c["opis"].get("budzet", 0):6d} {n[1]:5d} {n[2]:4d}  szkło {0 if c["szklo"] is None else len(c["szklo"]["poz"]) // 3:4d} ekrany {sum(len(e["siatka"]["poz"]) // 3 for e in c["ekrany"]):4d} ×{len(R.get(k, []))}  {(p.max(0) - p.min(0)).round().astype(int).tolist()} z {p[:, 2].min():.0f}…{p[:, 2].max():.0f}')
