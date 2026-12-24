# EKSPORT DWORCA DO GRY, krok 1 z 2: generatory → surowe narożniki w .tmp/dworzec21/surowe (sam numpy, bez Blendera; kilkanaście sekund).
#   python scripts/blender/dworzec21/eksport.py [część …]        potem: node scripts/dworzec21-gry.mjs [część …]
# Format czyta `czytajSurowe` z scripts/tor21-gry.mjs: <id>.json (warstwy, pola) i <id>.bin (Float32). Układ ringu brzegu kosmosu: y = g,
# metry, środek pola w x = 0; na brzegu miasta gra obraca moduł o 180°. Warstwy: poziom0…2 (nieprzezroczyste), szklo0 (szyby),
# tablice (powierzchnie ekranów i tablic: uv.x — metry w stronę czytania, uv.y — 0 dół, 1 góra).
import json
import sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent
sys.path.insert(0, str(TU))
import barwy
import drobne
import siatka
from wymiary import L, REPO, W

WY = REPO / '.tmp/dworzec21/surowe'
T = barwy.tabela()


def podziel(P, N, M, najdluzszy=120.0, najwezszy=7.0):
    """Długie, szerokie listwy tnie wzdłuż x, żeby zacienienie w wierzchołkach miało gdzie się zmieścić."""
    for _ in range(4):
        dl = np.maximum(np.linalg.norm(P[:, 1] - P[:, 0], axis=1), np.linalg.norm(P[:, 2] - P[:, 3], axis=1)); sz = np.maximum(np.linalg.norm(P[:, 3] - P[:, 0], axis=1), np.linalg.norm(P[:, 2] - P[:, 1], axis=1)); d = (np.maximum(dl, sz) > najdluzszy) & (np.minimum(dl, sz) > najwezszy) & ~np.all(P[:, 2] == P[:, 3], axis=1)
        if not d.any(): break
        r = np.where((dl >= sz)[d][:, None], [0, 1, 2, 3], [1, 2, 3, 0]); Q, K, q = np.take_along_axis(P[d], r[:, :, None], 1), np.take_along_axis(N[d], r[:, :, None], 1), M[d]; e, f = (Q[:, 0] + Q[:, 1]) / 2, (Q[:, 2] + Q[:, 3]) / 2; ne, nf = siatka._norm(K[:, 0] + K[:, 1]), siatka._norm(K[:, 2] + K[:, 3])
        P = np.concatenate([P[~d], np.stack([Q[:, 0], e, f, Q[:, 3]], 1), np.stack([e, Q[:, 1], Q[:, 2], f], 1)]); N = np.concatenate([N[~d], np.stack([K[:, 0], ne, nf, K[:, 3]], 1), np.stack([ne, K[:, 1], K[:, 2], nf], 1)]); M = np.concatenate([M[~d], q, q])
    return P, N, M


def narozniki(P, N, M, uv=None):
    """Czworokąty → trójkąty rozpisane na narożniki (n, 3), (n, 3), (n, 4)."""
    tr = np.all(P[:, 2] == P[:, 3], axis=1); a, b = [0, 1, 2], [0, 2, 3]; i = np.flatnonzero(~tr); K = lambda X: np.concatenate([X[:, a], X[i][:, b]]).reshape(-1, X.shape[-1]); C = np.repeat(T[M][:, None], 4, 1); return [K(P), K(N), K(C)] + ([K(uv)] if uv is not None else [])


CIENKA = (1.7, 1.7, 14.0)                                                       # węższe świecące pasy idą do osobnej siatki: gra nie daje im zejść poniżej piksela


def linie(P, M, prog):
    """Wąskie, długie, świecące czworokąty → maska i narożniki siatki linii: normalna to kierunek od osi pasa do krawędzi, U to pół szerokości / 8 m."""
    e = [np.linalg.norm(P[:, (k + 1) % 4] - P[:, k], axis=1) for k in range(4)]; a, c = (e[0] + e[2]) / 2, (e[1] + e[3]) / 2; sz, dl = np.minimum(a, c), np.maximum(a, c)
    m = (T[M, 3] > .55) & (T[M, 3] < 1.01) & (sz < prog) & (dl > sz * 3) & ~np.all(P[:, 2] == P[:, 3], axis=1)
    if not m.any(): return m, None
    Q = P[m]; obr = (a < c)[m]; Q = np.where(obr[:, None, None], np.roll(Q, -1, 1), Q)      # odtąd długie krawędzie to 0–1 i 2–3
    H = np.stack([Q[:, 0] - Q[:, 3], Q[:, 1] - Q[:, 2], Q[:, 2] - Q[:, 1], Q[:, 3] - Q[:, 0]], 1) / 2; h = np.linalg.norm(H, axis=2, keepdims=True); return m, narozniki(Q, H / np.maximum(h, 1e-6), M[m], np.concatenate([h / 8, 0 * h], 2))


def warstwy(buf, poziom, zostaw_szyby=False):
    P, N, M = buf.tablice(); w = {}; cz, ln = linie(P, M, CIENKA[poziom]); P, N, M = P[~cz], N[~cz], M[~cz]
    if ln is not None and poziom != 1: w[f'linie{poziom}'] = ln      # poziom 1 bierze linie pełnego modelu
    kod = T[M, 3]; szklo = np.abs(kod - .4725) < .0021; tab = M == barwy.TABLICA
    if poziom == 0:
        if szklo.any(): w['szklo0'] = narozniki(P[szklo], N[szklo], M[szklo])
        if tab.any():
            p, n = P[tab], N[tab]; os = np.stack([-n[:, 0, 1], n[:, 0, 0]], 1); os /= np.maximum(np.linalg.norm(os, axis=1, keepdims=True), 1e-9)      # w prawo dla patrzącego na lico: z × n
            u = np.einsum('ijk,ik->ij', p[:, :, :2], os); z0, z1 = p[:, :, 2].min(1), p[:, :, 2].max(1); q = narozniki(p, n, M[tab], np.stack([u, (p[:, :, 2] - z0[:, None]) / np.maximum(z1 - z0, 1e-6)[:, None]], 2)); q[2][:, 0] = np.clip(narozniki(p, n, M[tab], np.repeat((z1 - z0)[:, None], 4, 1)[:, :, None])[3][:, 0] / 256, 0, 1); q[2][:, 1:] = 0; w['tablice'] = q      # czerwień: wysokość pola / 256 m
        zost = ~szklo & ~tab & ~np.isin(M, barwy.KORONY); P, N, M = podziel(P[zost], N[zost], M[zost])
    elif zostaw_szyby: P, N, M = P[M != barwy.SZYBA], N[M != barwy.SZYBA], M[M != barwy.SZYBA]; M = np.where(M == barwy.GALERIA, barwy.OKNO_D, M)      # wielka hala: ta sama szyba także na poziomie 1
    else: M = np.where(M == barwy.GALERIA, barwy.OKNO_D, np.where(szklo, barwy.SZKLO_M, M))
    w[f'poziom{poziom}'] = narozniki(P, N, M); return w


def zapisz(nazwa, bufory, zegary=()):
    """bufory: [detal 2, detal 1, detal 0] albo krótsza lista."""
    WY.mkdir(parents=True, exist_ok=True); W_ = {}
    for i, b in enumerate(bufory): W_.update(warstwy(b, i, i == 1 and nazwa in ('hala', 'hala-kladka')))
    dane, opis, o = [], {}, 0
    for k, q in W_.items():
        pola = {}
        for litera, t in zip(('p', 'n', 'c', 'uv'), q): t = np.asarray(t, '<f4'); pola[litera] = [o, t.shape[1]]; dane.append(t.tobytes()); o += len(dane[-1])
        opis[k] = dict(narozniki=len(q[0]), pola=pola)
    (WY / f'{nazwa}.bin').write_bytes(b''.join(dane)); D = bufory[0].drzewa
    (WY / f'{nazwa}.json').write_text(json.dumps(dict(id=nazwa, warstwy=opis, zegary=[{k: round(float(v), 3) for k, v in q.items()} for q in zegary], drzewa=[[round(float(v), 2) for v in q[:5]] + [q[5]] for q in D]), ensure_ascii=False), encoding='utf-8')
    print(f'{nazwa:22s} ' + '  '.join(f'{k} {v["narozniki"] // 3}' for k, v in opis.items()) + (f'  drzew {len(D)}' if D else ''), flush=True)


def czesci():
    import boki, dal, hala, koniec, molo, plyta, pociag, sciana, taras, wieza
    hala.Z_MEBLAMI[0] = False
    r = {
        'sciana-ekran': lambda: [*(sciana.sciana('ekran', d) for d in (2, 1)), dal.sciana('ekran')], 'sciana-loggia': lambda: [*(sciana.sciana('loggia', d) for d in (2, 1)), dal.sciana('loggia')], 'meble': lambda: [sciana.meble()],
        'wieza': lambda: [*(wieza.wieza(d, False) for d in (2, 1)), dal.wieza()],
        'hala': lambda: [*(hala.hala(d, False) for d in (2, 1)), dal.hala()], 'hala-kladka': lambda: [*(hala.hala(d, True) for d in (2, 1)), dal.hala()],
        'taras-rotunda': lambda: [*(taras.taras('rotunda', d) for d in (2, 1)), dal.taras('rotunda')], 'taras-ogrody': lambda: [*(taras.taras('ogrody', d) for d in (2, 1)), dal.taras('ogrody')], 'hala-meble': lambda: [hala.meble(2), hala.meble(1)], 'molo': lambda: [*(molo.molo(d) for d in (2, 1)), dal.molo()], 'plyta': lambda: [plyta.plyta(d) for d in (2, 1, 0)],
        'wagon': lambda: [pociag.wagon(d) for d in (2, 1, 0)], 'czlo': lambda: [pociag.czlo(d) for d in (2, 1, 0)],
    }
    for n, f in {'koniec': lambda: [*(koniec.koniec(d) for d in (2, 1)), dal.koniec_()], 'hala-koniec': lambda: [boki.hala_koniec(d) for d in (2, 1, 0)], 'taras-koniec': lambda: [boki.taras_koniec(d) for d in (2, 1, 0)]}.items():
        r[n] = f; r[n + '-l'] = lambda f=f: [b.lustro() for b in f()]                 # drugi koniec dworca
    for modul in ('perla', 'perla_wezel', 'miejski_gra'):                                            # odmiany z osobnych plików: funkcja `czesci()` jak ta
        if (TU / f'{modul}.py').exists():
            m = __import__(modul)
            if hasattr(m, 'czesci'): r.update(m.czesci())
    return r


def zegary():
    """Miejsca tarcz na częściach: {część: [dict(x, g, z, r, kat)]}; wskazówki rysuje gra."""
    import boki, wieza
    r = {'wieza': wieza.ZEGARY, 'hala-koniec': boki.ZEGARY, 'hala-koniec-l': [dict(q, x=-q['x'], kat=-q['kat']) for q in boki.ZEGARY]}
    for modul in ('perla', 'perla_wezel', 'miejski_gra'):
        if (TU / f'{modul}.py').exists():
            m = __import__(modul)
            if hasattr(m, 'zegary'): r.update(m.zegary())
    return r


if __name__ == '__main__':
    ktore = sys.argv[1:]; C = czesci(); Z = zegary()
    for n, f in C.items():
        if not ktore or any(n.startswith(k) for k in ktore): zapisz(n, f(), Z.get(n, ()))
