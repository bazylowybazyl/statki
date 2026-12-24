# Dane ruchu parku i gondoli dla gry: python dane_ruchu.py → assets/terra-nova/miasto-b/park-tory.json (czyta src/game/miastoB/park.js)
# oraz tests/dane/miastoB-park-wzor.json: położenia z park.py w kilku chwilach, wzór dla testu.
import json
import sys
from pathlib import Path
import numpy as np
sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).resolve().parent))
import kolo_ruch as RU                                                       # noqa: E402
from kolo_narzedzia import *                                                 # noqa: E402,F403
import kolo_obrecz as KO                                                     # noqa: E402
import park as K                                                             # noqa: E402
import uklad as U                                                            # noqa: E402

REPO = TU.parents[4]; ZAOKR = lambda a, n: np.round(np.asarray(a, float), n).ravel().tolist()
IDY = dict(sztorm_dziob=3, sztorm_wagon=21, ryba_dziob=4, ryba_wagon=20, harpun_dziob=1, harpun_wagon=4, lodz_bystrza=14, liliowiec_pierscien=1, ukwial_korona=1, kolyska_lupina=1, talerz_muszle=3)


def tor(T, co):
    n = len(T.s) // co; s = np.arange(n) * T.L / n; P, _, _, u = K.ramka_toru(T, s); return dict(dl=round(T.L, 4), czas=round(T.czas, 4), p=ZAOKR(P, 3), u=ZAOKR(u, 5), t=ZAOKR(np.interp(s, np.append(T.s, T.L), np.append(T.t, T.czas)), 4))


def dane():
    M, B, tt = K.harpun(), K.bystrze(), RU._czas_bystrza(); L, Q, Z = K.LILIOWIEC, K.UKWIAL, K.KOLYSKA; kr = slice(None, None, 3); z = lambda A: np.concatenate([A[kr], A[-1:]]) if (len(A) - 1) % 3 else A[kr]; tk = np.arange(0, M['t'][-1] + .05, .1)
    kr2 = np.unique(np.append(np.arange(0, len(tt), 2), len(tt) - 1))
    return dict(opis='Ruch parku „Wielka Rafa” i gondoli Koła; wytwarza scripts/blender/tor21/miasto-b/kolo/dane_ruchu.py', idy=IDY, sklady=RU.SKLADY, sztorm=tor(K.sztorm(), 2), ryba=tor(K.ryba(), 2),
                harpun=dict(dl=round(float(M['s'][-1]), 4), p=ZAOKR(z(M['P']), 3), u=ZAOKR(z(M['U']), 5), krok=.1, czas=round(float(M['t'][-1]), 4), faza=5.4, droga=ZAOKR(np.interp(tk, M['t'], M['droga']), 3)), bystrze=dict(p=ZAOKR(B['P'][kr2], 3), t=ZAOKR(tt[kr2], 4)),
                liliowiec=dict(x=L['x'], g=L['g'], start=L['start'], hamulec=L['hamulec'], dol=44.0, okres=75.0, wjazd=40.0, cisza=6.0, faza=40.0), ukwial=dict(x=Q['x'], g=Q['g'], h=Q['h'], omega=Q['omega']), kolyska=dict(x=Z['x'], g=Z['g'], os=Z['os'], wychyl=math.radians(Z['wychyl']), okres=float(K.kolyska_kat(0)[1]), kurs=math.radians(Z['kurs'])),
                perly=[dict(x=x, g=g, skala=r / 46.0, omega=.25 * (-1) ** j) for j, (x, g, r) in enumerate(K.PERLY)], plac=U.PARK['h'], gondole=dict(ile=32, x=float(U.KOLO['s'][0]), g=float(U.KOLO['s'][1]), h=KO.HS, promien=KO.R_GOND, os=math.radians(U.OS), faza=.05, okres=2400.0, zmiana=KO.H_ZMIANY))


def main():
    p = REPO / 'assets/terra-nova/miasto-b/park-tory.json'; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(dane(), ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    w = REPO / 'tests/dane/miastoB-park-wzor.json'; w.parent.mkdir(parents=True, exist_ok=True); w.write_text(json.dumps([dict(t=t, id=k, nr=i, m=ZAOKR(q, 4)) for t in (0.0, 12.0, 61.7, 208.3, 1000.0) for k in IDY for i, q in enumerate(RU.w_chwili(k, t)) if i < 3 or i % 5 == 0], separators=(',', ':')) + '\n', encoding='utf-8', newline='\n'); print(p.stat().st_size, w.stat().st_size)


if __name__ == '__main__': main()
