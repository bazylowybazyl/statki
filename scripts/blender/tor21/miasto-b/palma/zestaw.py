# PALMA NOVA · część „Palma” dla zestawu gry: czesci() i rozstaw() według docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md („Zestaw”, „Palma”).
#   lico_*          moduły tarasów liści i pnia (lico.py)                  prog_<zatoka><poziom>_<l|p>   mury łukowych wodospadów (progi.py)
#   ogrod_*, wyspa_*, pien_*, bulwar_*, szczyt_palmy   wierzch (grunt.py)  falochron_*, akwedukt         nabrzeza.py
# Linie i miejsca liczy ksztalt.py wprost z uklad.py. Kontrola: python sprawdz.py; obraz: widok.py (Blender).
import functools
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
if str(TU) not in sys.path: sys.path.insert(0, str(TU))
import ksztalt as K  # noqa: E402
import lico  # noqa: E402
import grunt  # noqa: E402
import progi  # noqa: E402
import nabrzeza  # noqa: E402
from ksztalt import U  # noqa: E402

BUDZET = dict(lico=1700, wodne_schody=7500, prog=3000, falochron=3000)      # trójkąty poziomu 0 na egzemplarz


def _drzewa_lica(id_, b):
    P = getattr(b, 'drzewa', None); return None if P is None else grunt.drzewa(P, 7.5, dict(palma=3, daktylowiec=1.5, krzew=2.5, bananowiec=1.2), grunt.los(83, len(P)))


def _strona(s): return 'l' if s < 0 else 'p'
# Bryły są otwarte tam, gdzie wchodzą jedna w drugą (tył lica, spód ogrodu, koniec progu): pilnuje tego sprawdz.py, nie eksport.
# Progi poziomów [m od kuli modelu]: moduły lica zmieniają się pierwsze, bo jest ich 1100 i mają najdrobniejszy rysunek.
PROGI = dict(lico=(1200, 8000, 90000), reszta=(1800, 9000, 90000))
def _opis(nazwa, budzet, drzewa=None, grupa='reszta'): return dict(nazwa=nazwa, budzet=budzet, otwarte=True, progi=PROGI[grupa], **({'drzewa': drzewa} if drzewa is not None and len(drzewa) else {}))


def _jedyny(nazwa, budzet, f):
    """Model wstawiany raz: f(poziom) → (siatka, środek (x, g), drzewa)."""
    w = [f(p) for p in range(3)]; return dict(poziomy=[q[0].wynik() for q in w], szklo=None, ekrany=[], opis=_opis(nazwa, budzet, w[0][2])), w[0][1]


@functools.lru_cache(None)
def _wszystko():
    C, R = {}, {}
    def raz(id_, nazwa, budzet, h, f): C[id_], s = _jedyny(nazwa, budzet, f); R[id_] = [(float(s[0]), float(s[1]), h, 0.0, 1.0, 0)]
    for id_, s in lico.zestaw().items(): C[id_] = dict(poziomy=[q.wynik() for q in s], szklo=None, ekrany=[], opis=_opis('Palma: ' + id_.replace('_', ' '), BUDZET['wodne_schody' if id_ == 'wodne_schody' else 'lico'] + 800 * (id_ == 'lico_naroze'), _drzewa_lica(id_, s[0]), 'lico'))
    for id_, s in nabrzeza.zestaw().items(): C[id_] = dict(poziomy=[q[0].wynik() for q in s], szklo=None, ekrany=[], opis=_opis('Palma: ' + id_.replace('_', ' '), BUDZET['falochron'] + 1500 * ('koniec' in id_), s[0][1]))
    for m in K.lico() + nabrzeza.wyspy(): id_, x, g, h, o, sx, z = m; R.setdefault(id_, []).append((x, g, h, o, sx, z, 1 / sx, 1 / sx))
    for i, s in U.LISCIE:
        for a, c, k in K.pietra(i): raz(f'ogrod_{i}{k}_{_strona(s)}', f'Palma: ogród liścia {i + 1}, piętro {k}', 9000, K.h_g(k), lambda p, i=i, s=s, k=k, a=a, c=c: grunt.pietro(i, s, k, a, c, p))
        raz(f'wyspa_{i}_{_strona(s)}', f'Palma: niski koniec liścia {i + 1}', 4000, U.H_PLAZY, lambda p, i=i, s=s: grunt.koniec_liscia(i, s, p))
    for p_ in K.progi():
        for s in (1, -1): raz(f'prog_{p_["nj"]}{p_["k"]}_{_strona(s)}', f'Palma: próg zatoki {p_["nj"]} na poziomie {p_["k"]}', BUDZET['prog'] if p_['nj'] < 8 else 14000, K.h_w(p_['k'] - 1), lambda p, p_=p_, s=s: progi.prog(p_, s, p))
    for k in range(1, 9): raz(f'pien_{k}', f'Palma: taras pnia {k}', 12000 if k == 8 else 4000, K.h_g(k), lambda p, k=k: grunt.pien(k, p))
    for k in range(4): raz(f'bulwar_{k}', 'Palma: bulwar na wodzie', 6500, U.H_BULWARU + 6.0, lambda p, k=k: grunt.bulwar(k, p))
    raz('szczyt_palmy', 'Palma: wyspa szczytu', 4000, K.h_g(8), grunt.szczyt)
    w = [nabrzeza.akwedukt(p) for p in range(3)]; C['akwedukt'] = dict(poziomy=[q[0].wynik() for q in w], szklo=None, ekrany=[], opis=_opis('Akwedukt na szczyt palmy', 15000)); R['akwedukt'] = [(*w[0][1], w[0][2], U.OS, 1.0, 0)]
    return C, {k: np.array(v, float) for k, v in R.items()}


def czesci(): return _wszystko()[0]
def rozstaw(): return _wszystko()[1]


if __name__ == '__main__':
    C, R = _wszystko(); n = {k: [len(s['poz']) // 3 for s in c['poziomy']] for k, c in C.items()}; dane = np.array(list(n.values())).sum(0); razem = sum(np.array(n[k]) * len(R[k]) for k in n)
    print(len(C), 'modeli,', sum(map(len, R.values())), 'sztuk; siatki', dane.tolist(), '; cała palma na jednym poziomie', razem.tolist(), '; drzew', sum(len(c['opis'].get('drzewa', ())) * len(R[k]) for k, c in C.items()))
