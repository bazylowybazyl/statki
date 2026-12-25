# MAŁA ARCHITEKTURA PALMA NOVA → assets/terra-nova/miasto-b/zielen.{json,bin}. Bez Blendera, kilkanaście sekund:
#   python scripts/blender/tor21/miasto-b/zielen/wypiek.py [sprawdz=1]
# Te same kroki co zestaw miasta (`../eksport.py`, `scripts/miastoB-gry.mjs`), tylko do własnego pliku: miejsca liczy strona, a nie rozstaw().
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

TU = Path(__file__).resolve().parent; sys.path[:0] = [str(TU), str(TU.parent), str(TU.parents[1] / 'koncepcje/miasto-rozrywki')]
import eksport as E  # noqa: E402
import modele as M  # noqa: E402

SUROWE, WYNIK = E.REPO / '.tmp/miasto-b/surowe-zielen', E.REPO / '.tmp/miasto-b/zestaw-zielen'


def main():
    sys.stdout.reconfigure(encoding='utf-8'); kat = SUROWE / 'zielen'; shutil.rmtree(kat, ignore_errors=True); kat.mkdir(parents=True); C = M.czesci()
    for id_, c in C.items(): print(f'  {id_}: {E.zapisz(kat, id_, c)}', flush=True)
    (kat / 'rozstaw.json').write_text(json.dumps(dict(czesc='zielen', modele=list(C), miejsca={id_: [[0, 0, 0, 0, 1, 0]] for id_ in C})), encoding='utf-8'); shutil.rmtree(WYNIK, ignore_errors=True); spr = 'sprawdz=1' in sys.argv
    r = subprocess.run(['node', 'scripts/miastoB-gry.mjs', *(['--sprawdz'] if spr else [])], cwd=E.REPO, env={**os.environ, 'MIASTOB_SUROWE': str(SUROWE), 'MIASTOB_ZESTAW': str(WYNIK)}).returncode
    if r or spr: return r
    A = E.REPO / 'assets/terra-nova/miasto-b'; shutil.copyfile(WYNIK / 'zielen.bin', A / 'zielen.bin'); m = json.loads((WYNIK / 'miasto-b.json').read_text('utf-8')); [q.pop('kontrola', None) for q in m['modele'].values()]; (A / 'zielen.json').write_text(json.dumps(m, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n'); print((A / 'zielen.bin').stat().st_size // 1024, 'kB +', (A / 'zielen.json').stat().st_size // 1024, 'kB'); return 0


if __name__ == '__main__': sys.exit(main())
