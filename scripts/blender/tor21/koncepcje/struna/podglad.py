# WŁASNE UJĘCIA DO OCENY SZCZEGÓŁÓW (gra ich nie pokaże), tym samym renderem co wspolne/render.py:
#   blender -b --factory-startup --python-exit-code 1 --python …/koncepcje/struna/podglad.py -- koncepcja=struna widok=<nazwa> szer=1280 probki=32
# Widoki: studnia, ucho, spod, poklad, liniowiec, kurier, jacht, niszczyciel, fregata (statek najbliższy Atlasa w miejscu, w którym występuje).
import runpy
import sys
from pathlib import Path
WSP = Path(__file__).resolve().parents[2] / 'wspolne'
sys.path.insert(0, str(WSP)); sys.dont_write_bytecode = True
import statki
import trasa
Z = trasa.Z_TUNELU


def _statek(nazwa, bok=1):
    def f():
        st = statki.postaw; statki.postaw = lambda *a, **k: st(*a, **{**k, 'rozmycie': False}); statki._ruch_pod_prad = lambda *a: None      # statki pod prąd bez smug, żeby było widać platformę
        for m in ('odkryty', 'koniec_a', 'czolo_b'):
            q = sorted((abs(x), x, pas) for n, x, pas, _ in statki.rozklad(m) if n == nazwa and (m != 'koniec_a' or x > 66000))
            if q: break
        _, x, pas = q[0]; y = statki.PASY[pas]; lo, hi = statki.wymiary(nazwa); d = hi[0] - lo[0] + 90; s = 1 if pas == 'wewnetrzny' else -1
        return dict(miejsce=m, okret=None, **trasa.z_punktu(trasa.punkt(x + s * d * .95, y + d * .85 * bok, Z + d * .28), trasa.punkt(x, y, Z - 120), 40))
    return f


for n in ('liniowiec', 'kurier', 'jacht', 'niszczyciel', 'fregata'): setattr(statki, 'kadr_' + n, _statek(n)); setattr(statki, 'kadr_' + n + '_plan', _statek(n, -1))
statki.kadr_studnia = lambda: dict(miejsce='centrum', okret=None, **trasa.z_punktu(trasa.punkt(-20300, 500, Z + 300), trasa.punkt(-18100, -2200, Z + 330), 50))
statki.kadr_ucho = lambda: dict(miejsce='odkryty', okret=None, **trasa.z_punktu(trasa.punkt(4300, 900, Z + 500), trasa.punkt(6300, 2350, Z + 520), 50))
statki.kadr_spod = lambda: dict(miejsce='odkryty', okret=trasa.rama('odkryty', 0.0), **trasa.z_punktu(trasa.punkt(-2600, -3300, Z - 1500), trasa.punkt(300, 300, Z - 420), 50))
statki.kadr_poklad = lambda: dict(miejsce='odkryty', okret=trasa.rama('odkryty', 0.0), **trasa.z_punktu(trasa.punkt(-1900, 330, Z - 330), trasa.punkt(-500, -40, Z - 400), 50))
runpy.run_path(str(WSP / 'render.py'), run_name='__main__')
