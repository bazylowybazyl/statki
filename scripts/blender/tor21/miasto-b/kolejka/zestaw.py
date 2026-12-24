# WIELKA KOLEJKA „GOLFSZTROM” · część „kolejka” zestawu miasta (umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Kolejka”).
# Podpory, dworzec, lej i tunel rysuje zestaw miasta (mają miejsca w `rozstaw()`). Belkę, wagony, fotele i ludzi rysuje moduł kolejki:
# tu są tylko jako siatki, bez miejsc; do plików gry zapisuje je `eksport.py`.
import math
import sys
from functools import lru_cache
from pathlib import Path
import numpy as np
if str(Path(__file__).resolve().parent) not in sys.path: sys.path.insert(0, str(Path(__file__).resolve().parent))
import belka as B                                                            # noqa: E402
import dworzec as D                                                          # noqa: E402
import lej as LE                                                             # noqa: E402
import ludzie as L                                                           # noqa: E402
import podpory as P                                                          # noqa: E402
import projekt as J                                                          # noqa: E402
import wagon as W                                                            # noqa: E402

F = J.F


def _cz(f, opis=None, **k): return dict(poziomy=[f(p).siatka() for p in range(3)], szklo=k.get('szklo'), ekrany=k.get('ekrany', []), opis=opis or {})
def _bez_rys(d): d['opis']['rysuje'] = 'kolejka'; return d


@lru_cache(None)
def czesci(wszystko=None):
    """Wszystkie modele części. Eksport zestawu miasta (`eksport.py --czesc kolejka`) dostaje tylko te, które sam rysuje: reszta leżałaby w pliku gry drugi raz."""
    W_ = {}; wszystko = '--czesc' not in sys.argv if wszystko is None else wszystko
    for i, q in enumerate(J.podpory()):
        if q['rodzaj'] in ('maszt', 'para'): W_[f'kolejka_trzon_{i:03d}'] = _cz(lambda p, q=q: P.trzon(q, p), dict(nazwa=f'Golfsztrom, trzon {i}', budzet=1500))
        elif q['rodzaj'] == 'wspornik': W_[f'kolejka_wspornik_{i:03d}'] = _cz(lambda p, q=q: P.wspornik(q, p), dict(nazwa=f'Golfsztrom, wspornik {i}', budzet=3600))
        else: W_[f'kolejka_palec_{i:03d}'] = _cz(lambda p, q=q: P.palec(q, p)[0], dict(nazwa=f'Golfsztrom, palec pętli {i}', budzet=3600))
    for w in (0, 1): W_[f'kolejka_stopa_{("lad", "woda")[w]}'] = _cz(lambda p, w=w: P.stopa(bool(w), p), dict(nazwa='Golfsztrom, stopa podpory', budzet=1700))
    for o in (0, 1): W_[f'kolejka_glowica{("", "_ostra")[o]}'] = _cz(lambda p, o=o: P.glowica(bool(o), 'porc', p), dict(nazwa='Golfsztrom, głowica podpory', budzet=1500))
    W_['kolejka_glowica_rdza'] = _cz(lambda p: P.glowica(False, 'rdza', p), dict(nazwa='Golfsztrom, głowica wspornika', budzet=1500))
    W_['kolejka_dworzec'] = _cz(D.dworzec, dict(nazwa='Dworzec „Muszla”', budzet=52000, drzewa=D.drzewa()), ekrany=[dict(nazwa='dworzec', siatka=D.ekran())])
    W_['kolejka_lej'] = _cz(LE.lej, dict(nazwa='Lej w lagunie parku', budzet=12000, otwarte=True)); W_['kolejka_tunel'] = _cz(LE.tunel, dict(nazwa='Tunel za Kurtyną', budzet=3000, otwarte=True))
    if not wszystko: return W_
    # ── rysuje moduł kolejki ──
    for n, w in (('belka', False), ('belka_naped', True)): W_['kolejka_' + n] = _bez_rys(_cz(lambda p, w=w: B.belka(w, p), dict(budzet=1000)))
    for r in ('dziob', 'srodek', 'koniec'): W_['kolejka_wagon_' + r] = _bez_rys(_cz(lambda p, r=r: W.wagon(r, p), dict(budzet=3000)))
    W_['kolejka_fotel'] = _bez_rys(dict(poziomy=[L.fotel(0).siatka(), L.fotel(1).siatka(), L.fotel(1).siatka()], szklo=None, ekrany=[], opis=dict(budzet=900)))
    for i, s in enumerate(L.ludzie()): W_[f'kolejka_pasazer_{i:02d}'] = _bez_rys(dict(poziomy=list(s), szklo=None, ekrany=[], opis=dict(budzet=1800)))
    return W_


def _katy(T, U):
    """Rama głowicy (przód T, góra U w planie) → obrót, pochylenie, przechył [°] jak w `rozstaw()`: Rz · Ry · Rx na osiach planu."""
    ob = math.atan2(T[1], T[0]); po = math.asin(max(-1, min(1, T[2]))); c, s = math.cos(ob), math.sin(ob); bok0 = np.array([-s, c, 0.]); gora0 = np.cross(T, bok0); bok = np.cross(U, T)
    return math.degrees(ob), math.degrees(po), math.degrees(math.atan2(bok @ gora0, bok @ bok0))


def rozstaw():
    R = {}; dod = lambda id_, w: R.setdefault(id_, []).append(w); widziane = set()
    for i, q in enumerate(J.podpory()):
        st = q['st']; pal = q['rodzaj'] == 'palec'; id_ = f"kolejka_{dict(maszt='trzon', para='trzon').get(q['rodzaj'], q['rodzaj'])}_{i:03d}"; dod(id_, (*st, 0, 1, i, 1, 1, 0, 0))
        if q['rodzaj'] != 'wspornik': dod('kolejka_stopa_' + ('woda' if q['woda'] else 'lad'), (*st, (i * 37) % 45, q['r'] / 10, i, 1, 1, 0, 0))
        s = round(q['s'], 2)
        if s in widziane: continue                                                # para masztów ma wspólną głowicę
        widziane.add(s)
        if pal: glow = [(c[1] + st, c[2], c[3], c[4]) for c in P.palec(q, 0)[1]]
        else: Pp, T, _, U = F.ramka(q['s']); g = float(F.sierp(np.array([q['s']]))[0]); glow = [(Pp - U * (36 + g), U, T, g)]
        for gl, U, T, g in glow: k = _katy(T, U); dod('kolejka_glowica' + ('_ostra' if g > 3 else '_rdza' if q['rodzaj'] == 'wspornik' and q['gl'][2] < -500 else ''), (*gl, k[0], 1, i, (2.4 + .035 * g + .6) / 4.0 if g > 3 else 1, 1, k[1], k[2]))
    x, g, h, k = D.miejsce(); dod('kolejka_dworzec', (x, g, h, k, 1, 0, 1, 1, 0, 0)); dod('kolejka_lej', (*LE.C0, 0, 1, 0, 1, 1, 0, 0)); dod('kolejka_tunel', (*LE.miejsce_tunelu(), 0, 1, 0, 1, 1, 0, 0))
    return {k: np.array(v, float) for k, v in R.items()}


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); C, R = czesci(), rozstaw(); s = lambda k, p: len(C[k]['poziomy'][p]['poz']) // 3
    print(len(C), 'modeli;', sum(len(v) for v in R.values()), 'sztuk;', 'trójkąty wszystkich sztuk na poziom', [sum(s(k, p) * len(v) for k, v in R.items()) for p in range(3)])
