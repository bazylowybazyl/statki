# WSPÓLNY WARSZTAT: przepisy brył, tworzyw, nieba i obrazu z projektu ringu (`ring_tn`), żeby stocznia i ring były jedną rodziną.
# Gdy `ring_tn` nie ma jeszcze w tej gałęzi, bierze go z historii gita (ustalony commit), a nie z cudzej kopii roboczej.
import subprocess
import sys
from pathlib import Path

TU = Path(__file__).resolve().parent
REPO = TU.parents[2]
sys.dont_write_bytecode = True
for p in (TU.parent / 'tor21/wspolne', TU): sys.path.insert(0, str(p))
from blokada import Blokada, MiejsceBudowy, wspolne_repo                                    # noqa: E402,F401

GRA = wspolne_repo()
WY = GRA / '.tmp/stocznia-wojskowa'
DANE = WY / 'dane'
RING_COMMIT = 'becac328'


def _ring():
    k = TU.parent / 'ring_tn'
    if k.is_dir(): return k
    cel = WY / 'warsztat-ring' / RING_COMMIT; k = cel / 'scripts/blender/ring_tn'
    if not k.is_dir():
        cel.mkdir(parents=True, exist_ok=True); tar = cel / 'ring.tar'
        subprocess.run(['git', 'archive', '--format=tar', '-o', str(tar), RING_COMMIT, 'scripts/blender/ring_tn'], cwd=REPO, check=True)
        import tarfile
        with tarfile.open(tar) as t: t.extractall(cel, filter='data')
        tar.unlink()
    return k


RING = _ring()
sys.path.append(str(RING))
