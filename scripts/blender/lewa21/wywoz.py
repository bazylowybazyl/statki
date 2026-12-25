# POKŁAD LEWEJ STRONY DO GRY, krok 1 z 2: generatory → surowe narożniki w .tmp/lewa21/surowe (sam numpy, bez Blendera; kilkanaście sekund).
#   python scripts/blender/lewa21/wywoz.py [id …]        potem: node scripts/lewa21-gry.mjs [id …]
# Format czyta `czytajSurowe` z scripts/tor21-gry.mjs: <id>.json (warstwy, pola) i <id>.bin (Float32). Osie jak na ringu: x wzdłuż (0 w środku modułu),
# y = bok od osi kanału, z od płaszczyzny gry, metry. Warstwy: poziom0…2 bryły, szklo0 szyby, linie0…2 wąskie pasy światła (gra nie daje im zejść poniżej
# piksela), kregi0…2 okręgi łóż (jak linie; V = numer łoża w module), lampa0…2 lampa masztu, ekrany powierzchnie na treść (UV w metrach: U od środka, V od dołu).
import json
import sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; REPO = next(p for p in TU.parents if (p / '.git').exists())
sys.path.insert(0, str(TU))
import barwy_lewa as B
import czesci
import eksport as E                                                            # wspólne kroki zestawu dworca: narożniki, linie, podział długich ścian
from siatka import Bufor

WY = REPO / '.tmp/lewa21/surowe'
CIENKIE = (6.0, 12.0, 20.0)                                                    # pas węższy niż tyle metrów idzie do linii: progi 2,5 / 12 / 335 km to 2, 10 i 280 m na piksel
SZYBY_DALEJ = {'hala', 'hala-czolo'}                                           # te same szyby także na poziomie 1; gdzie indziej poziom 1 ma szkło malowane
NAZWY_EKRANOW = {'znak-stacji': 'odjazdy', 'hala': 'kierunek', 'pawilon-a': 'zejscie', 'pawilon-b': 'zejscie'}


def ekrany(P, N, M, id_):
    """Ekrany: każdy czworokąt to osobna powierzchnia; barwa niesie wysokość / 256 m i numer / 255."""
    lista, uv, kol = [], [], []
    for i, (p, n) in enumerate(zip(P, N)):
        os = np.array([-n[0, 1], n[0, 0], 0]); os /= np.linalg.norm(os); sr = (p.min(0) + p.max(0)) / 2; u = (p - sr) @ os; v = p[:, 2] - p[:, 2].min(); uv.append(np.column_stack([u, v])); kol.append((v.max() / 256, i / 255, 0, 1.0))
        lista.append(dict(nazwa=NAZWY_EKRANOW.get(id_, 'ekran'), nr=i, srodek=[round(float(q), 2) for q in sr], ku=[round(float(q), 3) for q in n[0, :2]], szer=round(float(np.ptp(u)), 2), wys=round(float(v.max()), 2)))
    q = E.narozniki(P, N, M, np.array(uv)); k = np.repeat(np.array(kol), 3, 0); q[2] = np.concatenate([k, k]); return lista, q      # `narozniki` daje najpierw pierwsze trójkąty wszystkich pól, potem drugie


def pasy_lozy(b):
    """Okręgi łóż: czworokąty barw KREG (świecą zawsze) i KREG_Z (tylko przy zajętym łożu) z numerem łoża."""
    w = []
    for i, nr in getattr(b, 'kregi', []): m = np.isin(b.m[i], (B.KREG, B.KREG_Z)); w.append((b.p[i][m], np.full(m.sum(), nr), b.m[i][m]))
    return tuple(np.concatenate([q[k] for q in w]) for k in range(3)) if w else (np.zeros((0, 4, 3)), np.zeros(0, int), np.zeros(0, int))


def linia(P, M, V=None):
    """Czworokąty → narożniki siatki linii: normalna od osi pasa do krawędzi, U = pół szerokości / 8 m, V = numer łoża."""
    e = [np.linalg.norm(P[:, (k + 1) % 4] - P[:, k], axis=1) for k in range(4)]; obr = (e[0] + e[2]) < (e[1] + e[3]); Q = np.where(obr[:, None, None], np.roll(P, -1, 1), P)
    H = np.stack([Q[:, 0] - Q[:, 3], Q[:, 1] - Q[:, 2], Q[:, 2] - Q[:, 1], Q[:, 3] - Q[:, 0]], 1) / 2; h = np.linalg.norm(H, axis=2, keepdims=True); v = np.zeros_like(h) if V is None else np.broadcast_to(np.asarray(V, float)[:, None, None], h.shape)
    return E.narozniki(Q, H / np.maximum(h, 1e-6), M, np.concatenate([h / 8, v], 2))


def warstwy(b, poziom, id_):
    P, N, M = b.tablice(); T = B.tabela(); w = {}; opis = []; tr = np.all(P[:, 2] == P[:, 3], axis=1)
    K, nr, mk = pasy_lozy(b)
    if len(K): w[f'kregi{poziom}'] = linia(K, mk, nr)
    z = ~np.isin(M, (B.KREG, B.KREG_Z)); P, N, M, tr = P[z], N[z], M[z], tr[z]; kod = T[M, 3]
    lampa = M == B.LAMPA_ST
    if lampa.any(): w[f'lampa{poziom}'] = E.narozniki(P[lampa], N[lampa], M[lampa])
    e = [np.linalg.norm(P[:, (k + 1) % 4] - P[:, k], axis=1) for k in range(4)]; a, c = (e[0] + e[2]) / 2, (e[1] + e[3]) / 2; sz, dl = np.minimum(a, c), np.maximum(a, c)
    cz = (kod > .55) & (kod < 1.01) & ~lampa & ~tr & (sz < CIENKIE[poziom]) & (dl > sz * 3) & (M != B.LITERY)
    if cz.any(): w[f'linie{poziom}'] = linia(P[cz], M[cz])
    z = ~cz & ~lampa; P, N, M, kod = P[z], N[z], M[z], kod[z]; szklo = np.abs(kod - .4725) < .0021; tab = M == B.TABLICA
    if poziom == 0:
        if szklo.any(): w['szklo0'] = E.narozniki(P[szklo], N[szklo], M[szklo])
        if tab.any(): opis, w['ekrany'] = ekrany(P[tab], N[tab], M[tab], id_)
        z = ~szklo & ~tab & ~np.isin(M, B.barwy.KORONY); P, N, M = E.podziel(P[z], N[z], M[z], *DZIEL.get(id_, (120.0, 7.0)))
    elif id_ in SZYBY_DALEJ: P, N, M = P[~szklo], N[~szklo], M[~szklo]
    else: M = np.where(szklo, B.SZKLO_M, M)
    w[f'poziom{poziom}'] = E.narozniki(P, N, M); return w, opis


# najdłuższy i najwęższy bok ściany, którą się dzieli pod zacienienie w wierzchołkach
DZIEL = {'keja-gladka': (240.0, 20.0), 'keja-rozdzielnia': (240.0, 20.0), 'keja-wezwanie': (240.0, 20.0), 'skraj': (480.0, 20.0), 'hala': (120.0, 12.0), 'parking-l': (240.0, 30.0), 'parking-m': (240.0, 30.0), 'parking-s': (240.0, 60.0), 'parking-dworzec': (240.0, 60.0), 'parking-koniec': (480.0, 30.0)}


def zapisz(id_, odm=None):
    """`odm` — odmiana z własną siatką (id w grze: `<id>~<odmiana>`)."""
    bufory = [czesci.CZESCI[id_](d, odm or 0) for d in (2, 1, 0)]; E.T = B.tabela(); W, ek = {}, []
    if id_ == 'Pochylnia-DAL': bufory = bufory[2:]                             # sam daleki plan, reszta jest w orbita-21.glb
    for i, b in enumerate(bufory): w, o = warstwy(b, i if len(bufory) > 1 else 2, id_); W.update(w); ek += o
    dane, opis, o = [], {}, 0
    for k, q in W.items():
        pola = {}
        for litera, t in zip(('p', 'n', 'c', 'uv'), q): t = np.asarray(t, '<f4'); pola[litera] = [o, t.shape[1]]; dane.append(t.tobytes()); o += len(dane[-1])
        opis[k] = dict(narozniki=len(q[0]), pola=pola)
    n = id_ if odm is None else f'{id_}~{odm}'; WY.mkdir(parents=True, exist_ok=True); (WY / f'{n}.bin').write_bytes(b''.join(dane)); D = bufory[0].drzewa
    (WY / f'{n}.json').write_text(json.dumps(dict(id=n, warstwy=opis, ekrany=ek, drzewa=[[round(float(v), 2) for v in q[:5]] + [q[5]] for q in D]), ensure_ascii=False), encoding='utf-8')
    print(f'{n:20s} ' + '  '.join(f'{k} {v["narozniki"] // 3}' for k, v in opis.items()) + (f'  drzew {len(D)}' if D else ''), flush=True)


if __name__ == '__main__':
    for id_, (_, _, odmian) in czesci.SPIS.items():
        if len(sys.argv) > 1 and not any(id_.startswith(k) for k in sys.argv[1:]): continue
        for o in range(odmian): zapisz(id_, o if o else None)
