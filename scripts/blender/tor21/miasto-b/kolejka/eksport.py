# WIELKA KOLEJKA · pliki gry dla modułu `src/3d/miastoB/kolejka.js`: trasa, belka, wagony, fotele i pasażerowie. Czysty Python z numpy.
#   python eksport.py            → assets/terra-nova/miasto-b/kolejka.json, kolejka-tor.bin, kolejka-modele.bin
#   python eksport.py sprawdz    sama kontrola modeli (zwroty, zdegenerowane, poziomy), bez zapisu
#   python eksport.py wzorzec    liczby z projektu dla testu trasy (po zmianie trasy w projekcie)
# Podpory, dworzec, lej i tunel idą zwykłym zestawem miasta (`miasto-b/eksport.py kolejka`), bo są nieruchome.
#
# WIERZCHOŁEK 16 bajtów: u16 × 3 pozycja w pudle poziomu, u16 normalna (ośmiościan 8 + 8), u8 × 3 barwa (pierwiastek), u8 kod powierzchni,
# u8 odsłonięcie, u8 rodzaj parametru, u16 wartość parametru. Indeksy u16 względem pierwszego wierzchołka poziomu, nawinięcie: ramy toru (T, R, U)
# w ramie miasta są prawoskrętne, a model ma osie przód, bok, góra na liczbach, więc kolejność narożników zostaje.
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
if str(Path(__file__).resolve().parent) not in sys.path: sys.path.insert(0, str(Path(__file__).resolve().parent))
import belka as B                                                            # noqa: E402
import ludzie as L                                                           # noqa: E402
import projekt as J                                                          # noqa: E402
import wagon as W                                                            # noqa: E402
from ksztalty import Zbior, jedn                                             # noqa: E402

WY = J.REPO / 'assets/terra-nova/miasto-b'; WERSJA = 1


def slad():
    """Smuga światła za składem: wstęga między szynami i dwie po bokach, wzdłuż odcinka belki. Rysuje ją osobny, dodający materiał."""
    b = Zbior(); xs = np.linspace(-60, 60, 9)
    for y0, y1, h, w in ((-11.0, 11.0, -11.6, 0), (-15.6, -10.4, -12.4, 1), (10.4, 15.6, -12.4, 1)):
        Q = np.stack([np.column_stack([x, np.full(8, y), np.full(8, h)]) for x, y in ((xs[:-1], y0), (xs[1:], y0), (xs[1:], y1), (xs[:-1], y1))], 1); b.czworokaty(Q, (1.0, .36, .14, 0.), np.broadcast_to(np.array([(7, 0 if w else 0), (7, 0), (7, 1000), (7, 1000)], float) + (0, 2000 * w), (8, 4, 2)), np.broadcast_to((0, 0, 1.), (8, 4, 3)))
    return b


def pioropusz():
    """Lądowanie na wodzie: dwa skrzydła piany po bokach dziobu, zawinięte na zewnątrz. x — za dziobem, wartość parametru: 0 przy wodzie … 1000 na grzbiecie."""
    b = Zbior(); n, m = 13, 5; x = np.linspace(22, -150, n); u = np.linspace(0, 1, n)
    for z in (-1, 1):
        P = np.stack([np.column_stack([x - 6 * t, z * (15 + 34 * u ** .8 * (.35 + t) + 9 * t), 34 * np.sin(math.pi * np.clip(u, .02, 1) ** .55) * t ** .8]) for t in np.linspace(0, 1, m)], 1); par = np.stack([np.full((n - 1, m - 1), 8), np.zeros((n - 1, m - 1))], -1)
        for i in range(n - 1):
            for j in range(m - 1): b.czworokaty([[P[i, j], P[i + 1, j], P[i + 1, j + 1], P[i, j + 1]]], (.86, .93, .95, 0.), np.array([[(8, 1000 * j / (m - 1)), (8, 1000 * j / (m - 1)), (8, 1000 * (j + 1) / (m - 1)), (8, 1000 * (j + 1) / (m - 1))]]), np.broadcast_to((0, z * .5, .8), (1, 4, 3)))
    return b


def modele():
    """id → ([siatka na poziom], opcje wypieku)."""
    M = {}; W2 = {r: [W.wagon(r, p).siatka() for p in range(3)] for r in ('dziob', 'srodek', 'koniec')}
    for id_, n in (('belka', False), ('belka_naped', True)): M[id_] = ([B.belka(n, p).siatka() for p in range(3)], dict(okres=120.0, zasieg=26.0, bez=1.75))
    for r, s in W2.items(): M['wagon_' + r] = (s, dict(zasieg=9.0))
    M['tlum'] = ([W.tlum().siatka()], dict(ao=.9)); M['fotel'] = ([L.fotel(0).siatka(), L.fotel(1).siatka()], dict(zasieg=.8))
    fot = L.fotel(0).siatka()
    for i, s in enumerate(L.ludzie()): M[f'pasazer_{i:02d}'] = (list(s), dict(ao=1.0, fotel=fot))
    M['slad'] = ([slad().siatka()], dict(ao=1.0)); M['pioropusz'] = ([pioropusz().siatka()], dict(ao=1.0)); return M


# ── Zakamarki: ile półkuli nad wierzchołkiem jest odsłonięte ──
def odsloniecie(s, zasieg=10.0, okres=None, promieni=48, bez=None):
    """Promienie z każdego różnego narożnika (pozycja + normalna) na trójkąty modelu; `okres` — belka powtarza się wzdłuż x, `bez` — obejma w środku odcinka nie zasłania ściany, na której leży."""
    p, n = s['poz'].astype(float), s['nor'].astype(float); kl = np.round(np.column_stack([p * 200, n * 20])).astype(np.int64); _, ix, od = np.unique(kl, axis=0, return_index=True, return_inverse=True); od = od.ravel(); P, N = p[ix], n[ix]
    T = p.reshape(-1, 3, 3); T = T if bez is None else T[~(np.abs(T[..., 0]) <= bez).all(1)]; T = np.concatenate([T + (d, 0, 0) for d in ((-okres, 0, okres) if okres else (0,))]); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); T = T[np.linalg.norm(g, axis=1) > 1e-7]; a, e1, e2 = T[:, 0], T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]; sr, rr = T.mean(1), np.linalg.norm(T - T.mean(1, keepdims=True), axis=2).max(1)
    i = np.arange(promieni) + .5; fi, r = i * 2.399963, np.sqrt(i / promieni); D0 = np.column_stack([r * np.cos(fi), r * np.sin(fi), np.sqrt(1 - r * r)]); wy = np.empty(len(P))
    for v in range(len(P)):
        t = jedn(np.cross(N[v], (1., 0, 0) if abs(N[v][0]) < .8 else (0, 1., 0))); b = np.cross(N[v], t); D = D0[:, :1] * t + D0[:, 1:2] * b + D0[:, 2:] * N[v]; o = P[v] + N[v] * .012 * zasieg; m = np.linalg.norm(sr - o, axis=1) < rr + zasieg
        if not m.any(): wy[v] = 1; continue
        A, E1, E2 = a[m], e1[m], e2[m]; h = np.cross(D[:, None], E2[None]); det = (E1[None] * h).sum(-1); det = np.where(np.abs(det) < 1e-12, 1e-12, det); S = o - A; u = (S[None] * h).sum(-1) / det; q = np.cross(S, E1); w = (D[:, None] * q[None]).sum(-1) / det; d = (E2 * q).sum(-1)[None] / det; ok = (u >= 0) & (w >= 0) & (u + w <= 1) & (d > 1e-4) & (d < zasieg); blisko = np.where(ok, d, zasieg).min(1); wy[v] = np.clip(blisko / zasieg, 0, 1).mean()
    return wy[od]


def _wypiek(zad):
    id_, poziom, s, o = zad
    ao = np.full(len(s['poz']), o['ao']) if 'ao' in o else odsloniecie(s, o['zasieg'], o.get('okres'), bez=o.get('bez')); return id_, poziom, ao


def spakuj(s, ao):
    """Siatka → (bajty wierzchołków n × 16, indeksy u16, pudło)."""
    p, n = s['poz'].astype(float), jedn(s['nor']); lo, hi = p.min(0), p.max(0); hi = np.maximum(hi, lo + 1e-3); q = np.round((p - lo) / (hi - lo) * 65535).astype(np.uint16); o = n / np.abs(n).sum(1, keepdims=True); xy = np.where(o[:, 2:] < 0, (1 - np.abs(o[:, 1::-1])) * np.where(o[:, :2] >= 0, 1, -1), o[:, :2]); k8 = np.round((xy * .5 + .5) * 255).astype(np.uint16); par = s.get('par'); par = np.zeros((len(p), 2)) if par is None else par
    B_ = np.zeros((len(p), 16), np.uint8); B_[:, :6] = q.view(np.uint8).reshape(-1, 6); B_[:, 6:8] = (k8[:, 0] * 256 + k8[:, 1]).astype('<u2').view(np.uint8).reshape(-1, 2); B_[:, 8:11] = np.round(np.sqrt(np.clip(s['kol'][:, :3], 0, 1)) * 255); B_[:, 11] = np.round(np.clip(s['kol'][:, 3], 0, 1) * 255); B_[:, 12] = np.round(np.clip(ao, 0, 1) * 255); B_[:, 13] = np.round(par[:, 0]); B_[:, 14:16] = np.round(par[:, 1]).astype('<u2').view(np.uint8).reshape(-1, 2)
    u, ix, od = np.unique(B_, axis=0, return_index=True, return_inverse=True); kol = np.argsort(ix); nr = np.empty(len(ix), int); nr[kol] = np.arange(len(ix)); I = nr[od.ravel()].reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    if len(ix) > 65535: raise ValueError('za dużo wierzchołków na u16')
    return B_[ix[kol]], I.astype('<u2').ravel(), [*lo.tolist(), *hi.tolist()]


def wzorzec():
    """Liczby z projektu dla `tests/miastoBKolejka.test.mjs`: położenia składów w losowych chwilach i ramy toru w losowych miejscach."""
    L = np.random.default_rng(81); F = J.F; T = F.tor(); t, nr = L.uniform(0, 9000, 400), L.integers(0, F.SKLADOW, 400); s = L.uniform(0, T.L, 500); s[:120] = F.s_zn('peron0') + L.uniform(-440, 820, 120); s %= T.L; tor = np.where(np.arange(500) < 100, L.integers(0, 4, 500), -1); r = lambda v, k=4: [round(float(x), k) for x in np.ravel(v)]
    ramy = [r(np.stack(J.ramka(np.array(a), None if b < 0 else int(b)))) for a, b in zip(s, tor)]; d = dict(odcisk=J.odcisk(), chwile=[[round(float(a), 6), int(b), round(float(F.polozenie(a, b)), 4), int(F.peron(a, b))] for a, b in zip(t, nr)], miejsca=[[round(float(a), 5), int(b), *q, round(float(F.sierp(np.array([a]))[0]), 4)] for a, b, q in zip(s, tor, ramy)])
    p = J.REPO / 'tests/helpers/kolejkaWzorzec.json'; p.write_text(json.dumps(d, separators=(',', ':')), encoding='utf-8', newline='\n'); print(p.name, p.stat().st_size)


def main():
    if 'wzorzec' in sys.argv: wzorzec(); return 0
    M = modele(); sys.path.insert(0, str(Path(__file__).resolve().parent)); import kontrola as KO; zle = KO.sprawdz_modele(M)
    if 'sprawdz' in sys.argv: return 1 if zle else 0
    if zle: print('modele z błędami, nie zapisuję'); return 1
    zad = [(id_, i, s, o) for id_, (L_, o) in M.items() for i, s in enumerate(L_)]; AO = {}
    with ProcessPoolExecutor(6) as pula:
        for id_, i, ao in pula.map(_wypiek, zad): AO[id_, i] = ao
    v, ind, opis, nv, ni = [], [], {}, 0, 0
    for id_, (L_, o) in M.items():
        poz = []
        for i, s in enumerate(L_): b, I, pud = spakuj(s, AO[id_, i]); poz.append(dict(od=ni, ile=len(I), baza=nv, n=len(b), pudlo=[round(x, 5) for x in pud])); v.append(b); ind.append(I); nv += len(b); ni += len(I)
        opis[id_] = poz
    wyrown = lambda b: b + bytes(-len(b) % 4); vb, ib = np.concatenate(v).tobytes(), wyrown(np.concatenate(ind).tobytes()); tr, T = J.dane_trasy(); WY.mkdir(parents=True, exist_ok=True)
    (WY / 'kolejka-modele.bin').write_bytes(vb + ib); (WY / 'kolejka-tor.bin').write_bytes(T['p'].tobytes() + T['t'].tobytes() + T['u'].tobytes() + T['czas'].tobytes())
    tr.update(wersja=WERSJA, miejsca=dict(rzedy=[round(float(x), 4) for x in W.RZEDY], kolumny=[round(float(y), 4) for y in W.MIEJSCA]), modele=opis, wierzcholki=nv, indeksy=ni, odcisk=J.odcisk())
    wzorzec(); (WY / 'kolejka.json').write_text(json.dumps(tr, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='\n'); print(f'{len(opis)} modeli, {nv} wierzchołków, {ni // 3} trójkątów;', {p.name: p.stat().st_size for p in WY.glob('kolejka*') if 'kolejka.bin' != p.name}); return 0


if __name__ == '__main__': sys.stdout.reconfigure(encoding='utf-8'); sys.exit(main())
