# -*- coding: utf-8 -*-
"""Auta stojące przed wejściami: modele miasta z `dema/pojazdy-miasta/modele/pojazdy.bin` (sesja pojazdów), przodem w +x.
poziom 1 ma koła, lampy i wnętrze (ok. 2,7 tys. trójkątów), poziom 2 to prosta bryła (ok. 320)."""
import json, os
import numpy as np
_KAT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))), 'dema', 'pojazdy-miasta', 'modele', 'pojazdy'); _M = {}
MATERIALY = {'lakier': None, 'ceramika': 'ub-biel', 'grafit': 'ub-grafit', 'guma': 'czern', 'stal': 'stal-ciemna', 'zloto': 'zloto-okucia', 'szyba': 'szklo', 'szybaPelna': 'szklo', 'polysk': 'czern', 'czern': 'czern', 'skora': 'skora', 'tapicerka': 'skora', 'klosz': 'lampa-cicha', 'kloszTyl': 'tyl-auta', 'pas': 'ub-biel', 'odblask': 'tyl-auta', 'dach': None, 'ekran': 'czern', 'lopata': 'ub-grafit', 'ogien': 'czern', 'smuga': 'czern'}


def _model(nazwa, poziom):
    if not _M: _M['J'] = json.load(open(_KAT + '.json', encoding='utf-8')); _M['B'] = open(_KAT + '.bin', 'rb').read()
    J, b = _M['J'], _M['B']; m = next(q for q in J['modele'] if q['nazwa'] == nazwa); p = m['poziomy'][poziom]; n = p['wierzcholki']; t = lambda o, typ, k: np.frombuffer(b, typ, n * k, p[o]).reshape(n, k)
    I = np.frombuffer(b, '<u4' if p['idx32'] else '<u2', p['indeksy'], p['idx']).reshape(-1, 3).astype(int); P, N, D = t('poz', '<f4', 3).astype(float), t('norm', 'i1', 4)[:, :3] / 127.0, t('dane', 'u1', 4); return P[I], N[I], D[I[:, 0], 0], J['materialy']


def auto(S, x, y, kat, model='limuzyna', lakier='auto-czern', poziom=1, z=.14):
    """Auto w punkcie (x, y) zwrócone w stronę `kat` stopni. poziom 3 — dwa pudełka na najdalszy model budowli."""
    if poziom > 2:
        with S.wstaw((x, y, z), kat): S.skrzynka(-2.55, 2.55, -.95, .95, .18, .80, lakier); S.skrzynka(-1.7, 1.15, -.80, .80, .80, 1.32, 'szklo', gora=lakier)
        return
    P, N, m, nazwy = _model(model, poziom)
    with S.wstaw((x, y, z), kat):
        gr = S.grupa()
        for t, n, k in zip(P, N, m): S.lico(t, MATERIALY.get(nazwy[k]) or lakier, nor=n, grupa=gr)
