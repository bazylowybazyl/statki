# -*- coding: utf-8 -*-
"""Ludzie za szkłem i przy wejściach: gotowe pozy z `assets/ludzie/postacie.bin` (Microsoft Rocketbox, MIT), te same, którymi chodzą mieszkańcy miasta.
Kierunek: postać patrzy w +x, `kat` obraca ją przeciwnie do zegara."""
import json, math, os, struct
import numpy as np
_PLIK = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))), 'assets', 'ludzie', 'postacie.bin'); _D = {}
KLATKI = {'rozmowa': (0, 4), 'idzie': (4, 12), 'siedzi': (16, 3)}


def _wczytaj():
    b = open(_PLIK, 'rb').read(); assert b[:4] == b'LUD1'; n = struct.unpack_from('<I', b, 4)[0]; G = json.loads(b[8:8 + n].decode('utf-8')); o = 8 + n
    _D.update(G=G, I=np.frombuffer(b, '<u4', G['idx'][1], o), V=np.frombuffer(b, '<u4', G['wierz'][1] * 2, o + G['idx'][1] * 4).reshape(-1, 2))


def postac(nr, poza='rozmowa', ktora=0, poziom=0):
    """(trójkąty (n, 3, 3) [m], normalne, numer części na trójkąt: 0 skóra, 1 góra, 2 dół, 3 włosy, 4 buty, 5 dodatek). poziom: 0 pełna, 1 uproszczona."""
    if not _D: _wczytaj()
    G = _D['G']; m = G['modele'][nr % 16 + 16 * poziom]; od, ile = KLATKI[poza]; k = od + ktora % ile; I = _D['I'][m['idx'][0]:m['idx'][0] + m['idx'][1]]; W = _D['V'][m['wierz'][0] + k * m['wierz'][1]:][:m['wierz'][1]]; s16 = lambda v: (v & 65535).astype(np.uint16).astype(np.int16).astype(float); s8 = lambda v: (v & 255).astype(np.uint8).astype(np.int8).astype(float)
    P = np.stack([s16(W[:, 0]), s16(W[:, 0] >> 16), s16(W[:, 1])], 1) * G['zasieg'] / 32767; x, y = s8(W[:, 1] >> 16) / 127, s8(W[:, 1] >> 24) / 127; z = 1 - abs(x) - abs(y); t = np.maximum(-z, 0); N = np.stack([x - np.where(x < 0, -1, 1) * t, y - np.where(y < 0, -1, 1) * t, z], 1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    T = (I & 4095).astype(int).reshape(-1, 3); return P[T], N[T], (I >> 12).astype(int)[::3]


# Goście kasyna: dorośli w długich strojach. Dzieci (6, 12) nie wolno tu wstawiać. Uproszczone wersje części postaci mają kolce zamiast włosów,
# więc z daleka zastępuje je podobna osoba.
GOSCIE, PROSTE, PORTIER = (0, 3, 10, 5, 4, 15, 9, 7), {3: 5, 7: 15, 9: 10, 2: 5}, 14
SKORY, WLOSY = ('skora-1', 'skora-2', 'skora-3', 'skora-2', 'skora-4'), ('wlosy-1', 'wlosy-2', 'wlosy-3', 'wlosy-1', 'wlosy-4')
STROJE = (('ub-czern', 'ub-czern', 'ub-biel'), ('ub-bordo', 'ub-bordo', 'ub-zloty'), ('ub-granat', 'ub-grafit', 'ub-biel'), ('ub-krem', 'ub-czern', 'ub-bordo'), ('ub-szmaragd', 'ub-szmaragd', 'ub-zloty'), ('ub-grafit', 'ub-grafit', 'ub-krem'), ('ub-biel', 'ub-granat', 'ub-czern'))


def osoba(S, x, y, z, kat=0.0, nr=0, poza='rozmowa', ktora=None, stroj=None, poziom=0, przed='', kto=None):
    """Jedna osoba w siatce `S`; `nr` wybiera gościa i strój, `kto` — konkretną postać (np. `PORTIER`)."""
    k = GOSCIE[nr % len(GOSCIE)] if kto is None else kto; stroj = 0 if k == 15 and (nr if stroj is None else stroj) % len(STROJE) in (3, 5) else stroj; P, N, c = postac(PROSTE.get(k, k) if poziom else k, poza, nr if ktora is None else ktora, poziom); g, d, a = STROJE[(nr * 5 + 2 if stroj is None else stroj) % len(STROJE)]; mat = [przed + m for m in (SKORY[nr % 5], g, d, WLOSY[(nr * 3) % 5], 'ub-czern', a)]
    with S.wstaw((x, y, z), kat):
        gr = S.grupa()
        for t, n, k in zip(P, N, c): S.lico(t, mat[k], nor=n, grupa=gr)
