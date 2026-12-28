# PALMA NOVA · część „Welon”: źródło wodospadu nad dużą Ziemią, gdzie miasto nie ma już dachu. Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Zestaw”.
#   python zestaw.py              trójkąty i wymiary;   podglad.py (Blender) i scripts/miasto-b/morze-podglad.mjs (bez karty) — obrazy
#   python zestaw.py zapisz       assets/terra-nova/miasto-b/welon.json: tory wody, wirniki i kapsuły dla gry. Potem `eksport.py welon`,
#                                 `node scripts/miasto-b-bryly.mjs`, `node scripts/kolizje21-miasto.mjs rozrywka`, `node scripts/kadr-ringu-dane.mjs`
# Nad Planetą 21 dach miasta zostaje i tych modeli nie ma (`src/game/miastoB/welon.js`).
import functools
import json
import math
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
if str(TU) not in sys.path: sys.path.insert(0, str(TU))
import ksztalt as K  # noqa: E402

BUDZET = dict(ramie=15000, pompa=9000, misa=7000, zbiornik=2000, wirnik=3000, lopatki=800)


def _model(nazwa, budzet, f, progi, **o):
    s = [f(p) for p in range(3)]; return dict(poziomy=[q.wynik() for q in s], szklo=None, ekrany=[], opis=dict(nazwa=nazwa, budzet=budzet, otwarte=True, progi=progi, **o))


@functools.lru_cache(None)
def czesci():
    L = K.lustrzane; d = (3200, 15000, 400000); C = {}
    C['welon_ramie_p'] = _model('Źródło Welonu: ramię prawe', BUDZET['ramie'], K.ramie, d); C['welon_ramie_l'] = _model('Źródło Welonu: ramię lewe', BUDZET['ramie'], lambda p: L(K.ramie(p)), d)
    C['welon_pompa_p'] = _model('Źródło Welonu: pompa prawa', BUDZET['pompa'], K.pompa, d); C['welon_pompa_l'] = _model('Źródło Welonu: pompa lewa', BUDZET['pompa'], lambda p: L(K.pompa(p)), d)
    C['welon_misa'] = _model('Źródło Welonu: misa', BUDZET['misa'], K.misa, d); C['welon_zbiornik'] = _model('Źródło Welonu: zbiornik', BUDZET['zbiornik'], K.zbiornik, (2500, 12000, 200000))
    r = lambda i: {'rodzaj': 'modul', 'modul': 'src/game/miastoB/welon.js', 'id': i}
    C['welon_wirnik'] = _model('Źródło Welonu: wirnik pompy', BUDZET['wirnik'], K.wirnik, (2400, 9000, 60000), ruch=r('welon_wirnik')); C['welon_wirnik_l'] = _model('Źródło Welonu: wirnik lewej pompy', BUDZET['wirnik'], lambda p: L(K.wirnik(p)), (2400, 9000, 60000), ruch=r('welon_wirnik_l')); C['welon_lopatki'] = _model('Źródło Welonu: wirnik w ramieniu', BUDZET['lopatki'], K.lopatki, (1300, 5000, 22000), ruch=r('welon_lopatki')); return C


def wirniki():
    """Rzeczy, które się kręcą: [(id, środek w planie, oś w osiach planu (obrót dodatni ku `bok`), bok, skala, okres [s])]."""
    W = []; x, g = K.zero()
    for zn in (1, -1):
        z = np.array([zn, 1, 1]); w = lambda v: K.obroc(np.asarray(v, float) * z); S = w((K.SR, K.YC, K.ZC)); W.append(('welon_wirnik' if zn > 0 else 'welon_wirnik_l', S + (x, g, 0), w((0, -1, 0)), w((1, 0, 0)), 1.0, 9.0 * zn))
        for i, (q, r) in enumerate(K.stacje()): P, T, F, B, a = K.rama_w(q); W.append(('welon_lopatki', w(P - F * .16 * a) + (x, g, 0), w(T), w(B), r / 100, (5.0 + .35 * (i % 3)) * zn * (-1) ** i))
    return W


def rozstaw():
    x, g = K.zero(); R = {k: np.array([[x, g, 0, K.KAT, 1, 0]], float) for k in ('welon_ramie_p', 'welon_ramie_l', 'welon_pompa_p', 'welon_pompa_l', 'welon_misa', 'welon_zbiornik')}
    for id_, S, *_, sk, _o in wirniki(): R.setdefault(id_, []).append((*S, K.KAT, sk, 0))
    return {k: np.array(v, float) for k, v in R.items()}


def dane():
    """Dla gry: gdzie zaczyna się Welon, słupy wody w ramionach, wirniki i kapsuły (reżyser kadru). Wszystko w planie (x, g, h)."""
    zer = np.array([*K.zero(), 0.0]); pl = lambda P: K.obroc(P) + zer; r = lambda a, n=1: np.round(np.asarray(a, float), n).tolist()
    # po lustrze misy, przez wargę (jej lico stoi 20 m przed zerem), potem lot: im niżej, tym bardziej pionowo
    d = np.array([-7.0, -7, -5, 6, 30, 90, 200, 400, 700, 1100, 1600, 2150, 2700, 3200, K.WARGA - K.STOPA[2]]); y = np.where(d > 0, -24 - (K.RZUT - 24) * np.sqrt(np.maximum(d, 0) / d[-1]), 0); y[:3] = 40, 6, -16; spadek = pl(np.stack([0 * d, y, K.WARGA - d], 1)); kaps = []; P, s, a, _ = K.tor(); q = np.linspace(0, s[-1], 34); O, A = K._wez(q)
    for zn in (1, -1):
        z = (zn, 1, 1); lan = lambda C, R: kaps.append([[*r(p), float(round(v))] for p, v in zip(pl(np.asarray(C, float) * z), R)])
        lan(O, 1.32 * A + 6); lan([(K.SR, K.YC - 60, K.ZC), (K.SR, K.YC + 250, K.ZC)], (290, 250)); lan([(K.SR + 60, K.YC + 200, 0), (K.SR + 10, K.YC + 60, 620), (K.SR, K.YC + 20, 1300)], (600, 330, 400)); lan([(K.SR, K.YC + 640, 0), (K.SR, K.YC + 460, 900), (K.SR, K.YC + 300, K.ZC)], (420, 290, 180))
    u = np.linspace(-1, 1, 9); lan2 = pl(np.stack([440 * u, 200 + 60 * (1 - u * u), K.WARGA - 60 + 60 * u * u], 1)); kaps.append([[*r(p), 250.0 - 70 * abs(float(v))] for p, v in zip(lan2, u)]); kaps.append([[*r(p), 60.0] for p in pl(np.stack([462 * u, 25 + 180 * np.abs(u) ** 2.4, K.WARGA + 20 + 90 * u * u], 1))])
    f = np.linspace(-1.08, 1.08, 9); lan3 = pl(np.stack([1180 * np.sin(f), K.YC + 560 + 620 * (np.cos(f) - .47), 0 * f], 1)); kaps.append([[*r(p), 420.0] for p in lan3]); C = czesci(); b = np.concatenate([pl(C[k]['poziomy'][0]['poz'].astype(float)) for k in C if 'ruch' not in C[k]['opis']])
    slupy = [dict(p=r(pl(O_)), r=r(R)) for O_, R in (K.slup(1), K.slup(-1))]; c = K.obroc(np.array([[1.0, 0, 0], [0, 1.0, 0]]))
    return dict(opis='Źródło Welonu nad dużą Ziemią. Zapisuje scripts/blender/tor21/miasto-b/welon/zestaw.py, nie poprawiać ręcznie.', spadek=dict(p=r(spadek), pol=K.POL, bok=r(c[0, :2], 5), wglab=r(c[1, :2], 5)), warga=K.WARGA, kat=K.KAT, slupy=slupy,
                wirniki=[dict(id=i, p=r(S), os=r(o, 5), bok=r(k, 5), skala=round(float(sk), 4), okres=ok) for i, S, o, k, sk, ok in wirniki()], kapsuly=kaps, pudlo=[*r(b.min(0), 0), *r(b.max(0), 0)])


def podglad():
    """Całość w jednym buforze dla `podglad.py` (osie lokalne po obrocie, przesunięte do x = 18780)."""
    b = K.Siatka(); C = czesci(); x, g = K.zero()
    def dodaj(s, f): b.P.append(f(s['poz'].reshape(-1, 3, 3).astype(float))); n = s['nor'].reshape(-1, 3, 3).astype(float); b.N.append(f(n, 0)); b.C.append(s['kol'].reshape(-1, 3, 4).astype(float))
    for k, c in C.items():
        if 'ruch' not in c['opis']: dodaj(c['poziomy'][0], lambda v, t=1: K.obroc(v) + np.array([x - 18780, g, 0]) * t)
    for id_, S, os, bok, sk, _ in wirniki():
        y = np.cross(os, bok); M = np.stack([bok, -np.asarray(os), np.cross(-np.asarray(os), bok)] if id_.startswith('welon_wirnik') else [bok, y, os]); M[2 if id_.startswith('welon_wirnik') else 1] *= 1; dodaj(C[id_]['poziomy'][0], lambda v, t=1, M=M, S=S, sk=sk: (v @ M) * (sk if t else 1) + (S - (18780, 0, 0)) * t)
    for zn in (1, -1):
        O, r = K.slup(zn); O = K.obroc(O) + (x - 18780, g, 0); f = np.linspace(0, 2 * math.pi, 13); T, F, B = K.ramy(O, (-.5, -.8, .1)); K.skora(b, O[:, None] + (B[:, None] * np.cos(f)[:, None] + F[:, None] * np.sin(f)[:, None]) * r[:, None, None], (.8, .9, .94, .88), 1, O)
    return b, dict(lip=(x - 18780, g, K.WARGA), pol=K.POL, kat=K.KAT, rzut=K.RZUT)


if __name__ == '__main__':
    if 'zapisz' in sys.argv: q = TU.parents[4] / 'assets/terra-nova/miasto-b/welon.json'; q.write_text(json.dumps(dane(), ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n'); print(q, q.stat().st_size, 'B'); sys.exit()
    sys.stdout.reconfigure(encoding='utf-8'); C, R, s = czesci(), rozstaw(), np.zeros(3, int)
    for k, c in C.items(): n = np.array([len(q['poz']) // 3 for q in c['poziomy']]); s += n * len(R[k]); p = c['poziomy'][0]['poz']; print(f'{k:16s} {n.tolist()} × {len(R[k])}  {p.min(0).round().tolist()} … {p.max(0).round().tolist()}')
    print('razem', s.tolist())
