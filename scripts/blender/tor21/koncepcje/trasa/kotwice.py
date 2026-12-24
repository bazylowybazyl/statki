# KOTWICE: przęsła 239, 397, 509 i 746, w których kończą się liny i cięciwa Struny, a zaczyna następne otoczenie (umowa: CZYTAJ.md).
#   struna_kotwica.py          wspólny szkielet: podstawa pod klingami, siodło, sploty, naciągi
#   struna_kotwica_miasto.py   239 i 746, ku miastu: kamień i porcelana, brama jest znakiem Terra Novy
#   struna_kotwica_fabryka.py  397 i 509, ku fabryce: tytan i miedź, brama techniczna z uzwojeniami
import odcinki

STRONA = {n: 1 if q[2] == 'struna' else -1 for n, q in odcinki.KOTWICE.items()}      # +1: Struna leży w stronę +X, −1: w stronę −X


def odmiana(n): return ('miasto' if n in (239, 746) else 'fabryka') + ('+' if STRONA[n] > 0 else '-')


def _miasto(s):
    import struna_kotwica_miasto as M; return lambda: M.kotwica(s, 'Kotwica · miasto → Struna' if s > 0 else 'Kotwica · Struna → miasto')


def _fabryka(s):
    import struna_kotwica_fabryka as F; return lambda: F.kotwica(s, 'Kotwica · fabryka → Struna' if s > 0 else 'Kotwica · Struna → fabryka')


ODMIANY = {'miasto+': lambda: _miasto(1)(), 'miasto-': lambda: _miasto(-1)(), 'fabryka+': lambda: _fabryka(1)(), 'fabryka-': lambda: _fabryka(-1)()}
