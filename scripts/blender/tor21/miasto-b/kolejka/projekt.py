# WIELKA KOLEJKA · dane z projektu (`koncepcje/miasto-rozrywki/kolejka.py`): trasa, podpory, dworzec. Projekt tylko czytamy; zmienia go sesja prowadząca.
#   python projekt.py podpory      zapisuje podpory projektu obok tego pliku (po każdej zmianie trasy), bo szukanie miejsc trwa minuty i czyta całe miasto
import hashlib
import json
import math
import sys
from functools import lru_cache
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent; REPO = TU.parents[4]; KON = TU.parents[1] / 'koncepcje/miasto-rozrywki'
sys.dont_write_bytecode = True
if str(KON) not in sys.path: sys.path.append(str(KON))
import kolejka as F                                                          # noqa: E402
import uklad as U                                                            # noqa: E402

PLIK_PODPOR = TU / 'podpory.json'; X0 = 18400.0                              # X0: zero ramy miasta w planie (umowa w grze)


def odcisk():
    """Skrót tego, z czego wynikają podpory: trasa i układ, bez względu na końce linii."""
    return hashlib.sha1(b''.join((KON / n).read_bytes().replace(b'\r\n', b'\n') for n in ('kolejka.py', 'tor_kolejki.py', 'uklad.py'))).hexdigest()[:10]


def zapisz_podpory():
    W = None
    for baza in (REPO, *REPO.parents[:3]):                                       # policzone przez sesję prowadzącą: ta sama treść plików projektu
        for p in sorted((baza / '.tmp/miasto-rozrywki/atrakcje/calosc/robocze').glob('podpory-*.json')):
            k = baza / KON.relative_to(REPO)
            if k.exists() and all((k / n).read_bytes().replace(b'\r\n', b'\n') == (KON / n).read_bytes().replace(b'\r\n', b'\n') for n in ('kolejka.py', 'tor_kolejki.py', 'uklad.py')): W = json.loads(p.read_text(encoding='utf-8')); print('z', p)
        if W: break
    if W is None: print('liczę od nowa (kilka minut)'); W = [{k: (np.round(v, 4).tolist() if isinstance(v, np.ndarray) else [np.round(q, 4).tolist() for q in v] if k == 'ramiona' else v) for k, v in q.items()} for q in F.podpory()]
    PLIK_PODPOR.write_text(json.dumps(dict(odcisk=odcisk(), podpory=W), ensure_ascii=False), encoding='utf-8', newline='\n'); return len(W)


@lru_cache(None)
def podpory():
    d = json.loads(PLIK_PODPOR.read_text(encoding='utf-8'))
    if d['odcisk'] != odcisk(): print('UWAGA: trasa kolejki zmieniła się po policzeniu podpór: `python projekt.py podpory`', file=sys.stderr)
    return [{k: (np.array(v, float) if k in ('gl', 'st', 'bok', 'gora', 'ramiona') else v) for k, v in q.items()} for q in d['podpory']]


# ── Dworzec: rozjazd czterech torów (jak `bryly_kolejki.ramka_toru`) ──
TORY = (-69.0, -23.0, 23.0, 69.0)
WYJAZD = (F.STREFY[1][2], F.STREFY[2][3])            # prędkość przy peronach i przyspieszenie wyjazdu
def okno_dworca(s):
    """Udział rozjazdu; wyjazd gładki w czasie jazdy, nie w drodze (przyspieszający skład dostaje w bok mniej niż pół g)."""
    a, c = F.s_zn('peron0'), F.s_zn('odjazd'); L = F.tor().L; d = (np.asarray(s, float) - a + L / 2) % L - L / 2; v0, ac = WYJAZD
    czas = lambda q: np.where(q < 0, q / v0, (np.sqrt(v0 ** 2 + 2 * ac * np.maximum(q, 0)) - v0) / ac); return F.gladko(-420, -120, d) * (1 - F.gladko(float(czas(-60.0)), float(czas(190.0)), czas(d - c + a)))


def ramka(s, tor=None):
    P, T, R, U_ = F.ramka(s)
    if tor is None: return P, T, R, U_
    w = okno_dworca(s) * TORY[tor]; poz = np.stack([-T[..., 1], T[..., 0], 0 * T[..., 0]], -1); return P + poz * np.asarray(w)[..., None], T, R, U_


def dane_trasy():
    """Tablice dla gry: punkty (x − X0, g, h), kierunek i „góra” toru w planie, chwila przejazdu; krok taki sam jak w projekcie."""
    T = F.tor(); z = {k: float(F.s_zn(k)) for k in T.zn}
    P = (T.P - (X0, 0, 0)).astype('<f4'); q = lambda v: np.round(np.clip(v, -1, 1) * 32767).astype('<i2')
    opis = dict(L=float(T.L), krok=float(T.krok), n=len(T.P), czas=float(T.czas), postoj=F.POSTOJ, skladow=F.SKLADOW, wagonow=F.SKLAD['wagonow'], wagon=F.SKLAD['wagon'], przerwa=F.SKLAD['przerwa'], dl=F.DL_SKLADU, miejsc=F.SKLAD['miejsc'], x0=X0, znaki={k: round(v, 3) for k, v in z.items()},
                strefy=[[round(z[a], 3), round(z[b], 3), v] for a, b, v, _ in F.STREFY], luki=[[round(float(a), 3), round(float(c), 3), g] for _, a, c, g in F.luki()], tunel=[round(float(v), 3) for v in F.tunel()], tory=list(TORY), wyjazd=list(WYJAZD), wym=F.WYM)
    return opis, dict(p=P, t=q(T.T), u=q(T.U), czas=T.t.astype('<f4'))


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    if 'podpory' in sys.argv: print('podpór:', zapisz_podpory())
    else: o, t = dane_trasy(); print(o); print({k: (v.shape, v.dtype) for k, v in t.items()}, len(podpory()))
