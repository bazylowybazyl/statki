# BUDYNKI MIASTA B · poziomy 1 (ok. 10%) i 2 (ok. 1%): ta sama sylwetka i średnia barwa, żeby zmiany nie było widać.
# Poziom 1: ta sama siatka odchudzona z wagą barwy i normalnej; linie światła i woda osobno, żeby nie znikły jako „drobiazg”.
# Poziom 2: powłoka z wokseli (sam obrys), odchudzona, z barwą zebraną z widocznych miejsc poziomu 0. Linie gestu znów osobno.
import json
import subprocess
from pathlib import Path
import numpy as np
import widok

TU = Path(__file__).resolve().parent
SWIECI = .55


def _spaw(p, *cechy, siatka=.02):
    """Narożniki o tym samym miejscu i cechach → wierzchołki. → (pierwszy narożnik wierzchołka, indeksy)."""
    k = np.concatenate([np.round(p / siatka).astype(np.int64), *cechy], 1); k = np.ascontiguousarray(k); v = k.view(np.dtype((np.void, k.dtype.itemsize * k.shape[1]))).ravel(); _, i, o = np.unique(v, return_index=True, return_inverse=True); return i, o.reshape(-1)


def _skladowe(idx, n):
    """Numer spójnego kawałka dla każdego trójkąta."""
    r = np.arange(n); F = idx.reshape(-1, 3)
    while True:
        m = r[F].min(1); s = r.copy(); np.minimum.at(s, F.ravel(), np.repeat(m, 3)); s = s[s]
        if (s == r).all(): return r[F[:, 0]]
        r = s


def _grupy(kol): a = kol[::3, 3]; w = (np.abs(a - .52) < .004) | (np.abs(a - .88) < .004); return np.where(w, 2, np.where(a > SWIECI, 1, 0))


def _surowa(S, m, kat, nazwa):
    p, n, k = (S[q].reshape(-1, 3, S[q].shape[1])[m].reshape(-1, S[q].shape[1]) for q in ('poz', 'nor', 'kol')); i, o = _spaw(p, np.round(n * 4).astype(np.int64), np.round(k * 100).astype(np.int64)); P = kat / nazwa
    t = p.reshape(-1, 3, 3); A = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1); z = np.zeros(len(i), np.uint8); z[o.reshape(-1, 3)[A > max(.004 * A.sum(), 160)].ravel()] = 1; z.tofile(f'{P}.z')      # rogi wielkich płaszczyzn stoją w miejscu
    p[i].astype('<f4').tofile(f'{P}.p'); o.astype('<u4').tofile(f'{P}.i'); np.concatenate([n[i], k[i, :3], k[i, 3:] * 1.5], 1).astype('<f4').tofile(f'{P}.a'); return p[i], n[i], k[i], o


def _wezel(zad, kat):
    q = kat / 'zadanie.json'; q.write_text(json.dumps(zad), encoding='utf-8'); w = subprocess.run(['node', str(TU / 'poziomy.mjs'), str(q)], capture_output=True, text=True, encoding='utf-8')
    if w.returncode: raise RuntimeError(w.stderr)
    return {j['z']: j for j in map(json.loads, w.stdout.strip().splitlines())}


def widac(S, dol=.03, ile=40):
    """Ile razy widać trójkąt od lica (waga przy zbieraniu barwy i wybór tego, co w ogóle warto trzymać z daleka)."""
    import naprawa
    T = S['poz'].reshape(-1, 3, 3).astype(float); F, _, m = widok.widocznosc(T, naprawa.krok_dla(T, 400000), ile, dol); return F


def poziom1(S, F, cel, kat, blad=6.0, drobiazg=3.5):
    """Odchudzenie widocznej siatki. `drobiazg`: spójny kawałek mniejszy niż tyle metrów (ludzie, leżaki, poręcze) z 2,5 km i dalej jest niewidoczny."""
    g = _grupy(S['kol']); p = S['poz']; i, o = _spaw(p); sk = _skladowe(o, len(i)); T = p.reshape(-1, 3, 3); lo, hi = np.full((len(i), 3), 1e9), np.full((len(i), 3), -1e9); np.minimum.at(lo, sk, T.min(1)); np.maximum.at(hi, sk, T.max(1)); roz = np.linalg.norm(np.maximum(hi - lo, 0), axis=1)[sk]
    dobre = (F > 0) & (roz > drobiazg); prosty = dobre & (np.bincount(sk, minlength=len(i))[sk] <= 4) & (roz > 24); dobre &= ~prosty      # wielka płaska ściana z paru trójkątów: nie ma czego upraszczać, a odchudzanie potrafi ją skasować
    pole = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2; ud = np.array([(pole * dobre * (g == q)).sum() ** .5 for q in range(3)]); ile = np.array([(dobre & (g == q)).sum() for q in range(3)]); ud = ud / max(ud.sum(), 1e-9); cel = int(cel); C = np.minimum(np.maximum(ud * cel, np.minimum(ile, 24)), ile); cel = max(cel - int(prosty.sum()), cel // 2); C[0] = max(C[0], cel - C[1:].sum()); zad, dane = [], {}
    for q in range(3):
        m = dobre & (g == q)
        if not m.any(): continue
        dane[q] = _surowa(S, m, kat, f'g{q}'); P = str(kat / f'g{q}'); zad.append(dict(poz=P + '.p', idx=P + '.i', atr=P + '.a', zamki=P + '.z', cel=int(C[q]), blad=blad, wagi=[.35, .35, .35, 2.2, 2.2, 2.2, 3.0] if q == 0 else [.1, .1, .1, .5, .5, .5, .5], flagi=['ErrorAbsolute', 'Prune', 'Permissive'], sloppy=False, wynik=str(kat / f'w{q}')))
    _wezel(zad, kat); m3 = np.repeat(prosty, 3); W = [(S['poz'][m3], S['nor'][m3], S['kol'][m3])]
    for q, (pv, nv, kv, _) in dane.items():
        t = np.fromfile(kat / f'w{q}.idx', '<u4').reshape(-1, 3); T_ = pv[t]; nn = np.cross(T_[:, 1] - T_[:, 0], T_[:, 2] - T_[:, 0]); dl = np.linalg.norm(nn, axis=1, keepdims=True); ok = dl[:, 0] > 1e-3; t, nn = t[ok], (nn / np.maximum(dl, 1e-9))[ok]
        N = nv[t]; zg = (N * nn[:, None]).sum(2, keepdims=True); N = np.where(zg > .55, N, nn[:, None]); k = kv[t]; kod = np.where(k[:, 1, 3] == k[:, 2, 3], k[:, 1, 3], k[:, 0, 3]); z = np.abs(k[:, :, 3] - kod[:, None]) < .002; sr = (k[:, :, :3] * z[..., None]).sum(1) / z.sum(1)[:, None]; W.append((pv[t].reshape(-1, 3), N.reshape(-1, 3), np.repeat(np.column_stack([sr, kod]), 3, 0)))
    return dict(poz=np.concatenate([q[0] for q in W]).astype('f4'), nor=np.concatenate([q[1] for q in W]).astype('f4'), kol=np.concatenate([q[2] for q in W]).astype('f4'))


# ── Barwa z daleka ──
SZYBA_Z_DALEKA = np.array((.115, .088, .062))        # fasada 0,35 widziana z kilku kilometrów: ciemne szkło z ciepłymi oknami
def z_daleka(kol):
    """Barwa trójkąta taka, jaką widać z daleka, gdy okna i lampy zlewają się w jedno."""
    c, a = kol[:, :3].copy(), kol[:, 3]; c[np.abs(a - .35) < .01] = SZYBA_Z_DALEKA; return c


def zbierz_barwe(S, F, C, komorka):
    """Średnia barwa widocznych miejsc poziomu 0 wokół punktów C (m, 3). → (barwa matowa, udział okien, światło własne razem z udziałem)."""
    T = S['poz'].reshape(-1, 3, 3).astype(float); m = F > 0; P, nr = widok.punkty(T[m], max(1.2, komorka / 4)); nr = np.nonzero(m)[0][nr]; ile = np.bincount(nr, minlength=len(T)); w = (F / np.maximum(ile, 1))[nr]; kol = S['kol'][::3]; c = z_daleka(kol)[nr]; a = kol[nr, 3]
    kl = lambda q: ((q[:, 0] + 4096) << 40) | ((q[:, 1] + 4096) << 20) | (q[:, 2] + 4096); woda = np.abs(a - .52) < .004; sw = (a > SWIECI) * 1.0; mat = ((a <= SWIECI) & ~woda) * 1.0; okno = (np.abs(a - .35) < .01) * 1.0; moc = np.where(a > .77, 2.9, 1.0) * sw
    D = np.column_stack([c * (w * mat)[:, None], w * mat, w * okno, c * (w * moc)[:, None], w]); wyn, ok, sv, waga = np.zeros((len(C), 3)), np.zeros(len(C)), np.zeros((len(C), 3)), np.zeros(len(C))
    for mn in (1, 2, 4):
        h = komorka * mn; K = kl(np.floor(P / h).astype(np.int64)); u, j = np.unique(K, return_inverse=True); A = np.zeros((len(u), D.shape[1])); np.add.at(A, j.reshape(-1), D); b = np.floor(C / h).astype(np.int64); s = np.zeros((len(C), D.shape[1]))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1): q = kl(b + (dx, dy, dz)); i = np.clip(np.searchsorted(u, q), 0, len(u) - 1); t = u[i] == q; f = 1.0 if (dx, dy, dz) == (0, 0, 0) else .35; s[t] += A[i[t]] * f
        t = (waga <= 0) & (s[:, 3] > 0); wyn[t], ok[t], sv[t], waga[t] = s[t, :3] / s[t, 3:4], s[t, 4] / s[t, 3], s[t, 5:8] / s[t, 8:9], s[t, 3]
    return wyn, ok, sv


def zejdz_z_ekranu(A, ekrany, zapas, zasieg):
    """Uproszczona ściana potrafi wyjść przed ekran, który w grze jest osobną siatką bez poziomów, i go zasłonić. Wierzchołki leżące tuż
    za ekranem albo do `zasieg` metrów przed nim cofają się na `zapas` metrów za jego powierzchnię."""
    p = A['poz'].astype(float); za = np.zeros(len(p), bool); nt = np.repeat(np.cross(p[1::3] - p[::3], p[2::3] - p[::3]), 3, 0); nt /= np.maximum(np.linalg.norm(nt, axis=1, keepdims=True), 1e-9)
    for e in ekrany:
        T = e['poz'].reshape(-1, 3, 3).astype(float); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9); Q, nr = widok.punkty(T, max(3.0, float(np.ptp(T.reshape(-1, 3), axis=0).max()) / 260)); lo, hi = Q.min(0) - zasieg, Q.max(0) + zasieg; i = np.nonzero(((p > lo) & (p < hi)).all(1))[0]
        for a in range(0, len(i), 1500):
            j = i[a:a + 1500]; d = ((p[j, None] - Q[None]) ** 2).sum(2); k = d.argmin(1); n = g[nr[k]]; w = p[j] - Q[k]; s = (w * n).sum(1); bok = np.linalg.norm(w - s[:, None] * n, axis=1); m = (s > -zapas) & (s < zasieg) & (bok < 4 + zapas * .5); za[j] |= (np.abs(s) < 16) & (bok < 6) & ((nt[j] * n).sum(1) > .5); p[j[m]] -= n[m] * (s[m] + zapas)[:, None]
    zostaje = np.repeat(~za.reshape(-1, 3).all(1), 3)                           # trójkąt cały za ekranem i równoległy do niego: i tak go nie widać
    A['poz'] = p.astype('f4'); return {**A, **{q: A[q][zostaje] for q in ('poz', 'nor', 'kol')}}


def wyrownaj_miejscowo(S, F, A, komorka):
    """Barwa matowych ścian poziomu 1 dociągnięta do średniej okolicy w poziomie 0: znikły rzędy białych stopni i ludzie, a misa areny nie może przez to ściemnieć."""
    T = A['poz'].reshape(-1, 3, 3).astype(float); C = T.mean(1); pole = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1); b0, _, _ = zbierz_barwe(S, F, C, komorka); b1, _, _ = zbierz_barwe(A, np.maximum(pole, 1e-3), C, komorka); k = np.repeat(np.clip((b0 + .02) / (b1 + .02), .62, 1.6), 3, 0); m = A['kol'][:, 3] < .3; A['kol'][m, :3] = np.clip(A['kol'][m, :3] * k[m], 0, .92); return A


KIER = [(-.75, .62, .22), (.2, .95, .25), (.9, .1, .3), (-.3, -.92, .25)]


def _maski(T, ramki, px): return [widok.obraz(T, np.zeros((len(T), 1)), d, p, ramka=r)[1] for (d, r), p in zip(ramki, px)]
def _iou(A, B): return float(np.mean([(a & b).sum() / max(1, (a | b).sum()) for a, b in zip(A, B)]))


def poziom2(S, F, cel, kat, A=None, swiatlo=.22, wlasna=None, kier=None, noc=0):
    """Obrys z barwą z poziomu 0 i osobno najgrubsze linie światła. Kilka sposobów naraz (powłoka z wokseli o różnej grubości oczka, dalsze
    odchudzenie poziomu 1 = `A`), wygrywa ten, którego sylwetka z czterech stron najmniej się różni od poziomu 0."""
    g = _grupy(S['kol']); rozm = float(np.ptp(S['poz'], axis=0).max()); m = F > 0; _surowa(S, m, kat, 'p'); P = str(kat / 'p'); L = _linie(S, F, g, max(8, int(cel * swiatlo)), rozm, kat); na = max(12, cel - (len(L['poz']) // 3 if L else 0)); zad = []
    for r in (14, 22, 34, 50, 74, 110, 160): zad.append(dict(sposob='powloka', poz=P + '.p', idx=P + '.i', rozdzielczosc=r, cel=int(na), blad=rozm * .05, wynik=str(kat / f'q{r}')))
    for nazwa, Z in (('a', A), ('s', dict(poz=S['poz'].reshape(-1, 3, 3)[m].reshape(-1, 3)))):
        if Z is None: continue
        i, o = _spaw(Z['poz'], siatka=max(.05, rozm * .0008)); Z['poz'][i].astype('<f4').tofile(kat / f'{nazwa}.p'); o = o.reshape(-1, 3); o = o[(o[:, 0] != o[:, 1]) & (o[:, 1] != o[:, 2]) & (o[:, 0] != o[:, 2])]; o.astype('<u4').tofile(kat / f'{nazwa}.i'); zad.append(dict(sposob='wprost', poz=str(kat / f'{nazwa}.p'), idx=str(kat / f'{nazwa}.i'), cel=int(na), blad=rozm * .05, wynik=str(kat / f'q{nazwa}')))
    _wezel(zad, kat); T0 = S['poz'].reshape(-1, 3, 3)[m].astype(float); ra = [(np.array(d) / np.linalg.norm(d), None) for d in kier or KIER]; ra = [(d, widok.ramka(T0, d)) for d, _ in ra]; px = [max(r[2], r[3]) / 130 for _, r in ra]; M0 = _maski(T0, ra, px); naj = (-1,)
    for q in zad:
        k = q['wynik']; v, vn, t = np.fromfile(k + '.poz', '<f4').reshape(-1, 3).astype(float), np.fromfile(k + '.nor', '<f4').reshape(-1, 3).astype(float), np.fromfile(k + '.idx', '<u4').reshape(-1, 3)
        if not len(t) or len(t) > na * 1.5: continue
        vn = vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
        for od in (0.0, .0025, .005, .009) if q['sposob'] == 'powloka' else (0.0,):   # odchudzanie zjada wypukłości: lekkie odsunięcie na zewnątrz oddaje szerokość
            w = v + vn * od * rozm; i = _iou(M0, _maski(w[t], ra, px))
            if i > naj[0]: naj = (i, w, vn, t, q['wynik'].rsplit('q', 1)[1], od, q['sposob'])
    if wlasna is not None:                                                    # bryła z przepisu budynku: ma swoje normalne, bo jest z płaskich ścian
        v = wlasna.reshape(-1, 3); t = np.arange(len(v)).reshape(-1, 3); vn = np.repeat(np.cross(wlasna[:, 1] - wlasna[:, 0], wlasna[:, 2] - wlasna[:, 0]), 3, 0); vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9); naj = (_iou(M0, _maski(wlasna, ra, px)), v, vn, t, 'z przepisu', 0.0, 'wprost')
    _, v, vn, t, sp, od, sposob = naj; Q = v[t]; n = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); dl = np.linalg.norm(n, axis=1); ok = dl > 1e-2; Q, n, N = Q[ok], n[ok] / dl[ok, None], vn[t[ok]]; N = np.where((N * n[:, None]).sum(2, keepdims=True) > (.30 if sposob == 'powloka' else .5), N, n[:, None])
    C, nr = widok.punkty(Q, min(12.0, max(2.0, rozm / 60))); b, _, sv = zbierz_barwe(S, F, C, min(12.0, max(4.0, rozm / 70))); k = np.zeros((len(Q), 3)); np.add.at(k, nr, b); k /= np.maximum(np.bincount(nr, minlength=len(Q)), 1)[:, None]; kod = np.zeros(len(Q))
    if noc:                                                                  # mur, który żyje światłem z wnętrz: średnia łuna okien zapisana w ścianie (kod 0,57)
        l = np.zeros((len(Q), 3)); np.add.at(l, nr, sv); l /= np.maximum(np.bincount(nr, minlength=len(Q)), 1)[:, None]; m57 = (l.max(1) > noc) & (np.abs(n[:, 2]) < .6); k[m57] = np.clip(l[m57] * (1.25 if noc < .1 else .95) + k[m57] * .22, 0, .95); kod[m57] = .57
    W = dict(poz=Q.reshape(-1, 3).astype('f4'), nor=N.reshape(-1, 3).astype('f4'), kol=np.repeat(np.column_stack([k, kod]), 3, 0).astype('f4')); L = {**L, 'poz': (L['poz'] + L['nor'] * od * rozm).astype('f4')} if L else L; W = {q: np.concatenate([W[q], L[q]]) for q in W} if L else W; W['sposob'] = f'{sp} +{od * rozm:.1f} m'; return W


def _linie(S, F, g, cel, rozm, kat):
    m = (g >= 1) & (F > 0)                                                      # światło i duże lustra wody: basen na pierścieniu „Wiru” też jest podpisem
    if not m.any(): return None
    p = S['poz'].reshape(-1, 3, 3)[m]; i, o = _spaw(p.reshape(-1, 3), siatka=.3); sk = _skladowe(o, len(i)); pole = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) / 2; A = np.bincount(sk, pole, len(i)); lo, hi = np.full((len(i), 3), 1e9), np.full((len(i), 3), -1e9); np.minimum.at(lo, sk, p.min(1)); np.maximum.at(hi, sk, p.max(1)); dl = np.linalg.norm(np.maximum(hi - lo, 0), axis=1)
    dobre = (A[sk] > (rozm * .011) ** 2) & (dl[sk] > rozm * .06)               # tylko to, co z 8 km ma co najmniej piksel
    if not dobre.any(): return None
    q = np.nonzero(m)[0][dobre]; z = np.zeros(len(g), bool); z[q] = True; pv, nv, kv, _ = _surowa(S, z, kat, 'l'); P = str(kat / 'l'); _wezel([dict(poz=P + '.p', idx=P + '.i', atr=P + '.a', cel=cel, blad=rozm * .012, wagi=[0, 0, 0, .1, .1, .1, .1], flagi=['ErrorAbsolute', 'Prune', 'Permissive'], wynik=str(kat / 'lw'))], kat); t = np.fromfile(kat / 'lw.idx', '<u4').reshape(-1, 3)
    if len(t) > cel * 1.6: t = t[np.argsort(-np.linalg.norm(np.cross(pv[t[:, 1]] - pv[t[:, 0]], pv[t[:, 2]] - pv[t[:, 0]]), axis=1))[:int(cel * 1.6)]]
    Q = pv[t]; n = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); d = np.linalg.norm(n, axis=1); ok = d > 1e-2; n = n[ok] / d[ok, None]; Q = Q[ok] + n[:, None] * rozm * .0012      # linia tuż przed powłoką
    return dict(poz=Q.reshape(-1, 3).astype('f4'), nor=np.repeat(n, 3, 0).astype('f4'), kol=np.repeat(kv[t[ok, 0]], 3, 0).astype('f4'))


def porownaj(A, B, kier=None, pikseli=170):
    """Sylwetka i barwa poziomu B wobec A w rzutach z czterech stron i z góry pod kątem. → dict(iou, barwa (średnia różnica względna jasności), rgb)."""
    kier = kier or KIER; Ta, Tb = (q['poz'].reshape(-1, 3, 3).astype(float) for q in (A, B)); ka, kb = (np.column_stack([z_daleka(q['kol'][::3]), (q['kol'][::3, 3] > SWIECI) * 1.0]) for q in (A, B)); I, D, R = [], [], []
    for d in kier:
        d = np.array(d) / np.linalg.norm(d); r = widok.ramka(Ta, d); px = max(r[2], r[3]) / pikseli; a, ma = widok.obraz(Ta, ka, d, px, ramka=r); b, mb = widok.obraz(Tb, kb, d, px, ramka=r); I.append((ma & mb).sum() / max(1, (ma | mb).sum())); ca, cb = a[ma][:, :3].mean(0), b[mb][:, :3].mean(0); D.append(float(cb.mean() / ca.mean() - 1)); R.append((a[ma][:, 3].mean(), b[mb][:, 3].mean() if mb.any() else 0))
    return dict(iou=float(np.mean(I)), iou_min=float(np.min(I)), barwa=float(np.mean(D)), swiatlo=tuple(float(q) for q in np.mean(R, 0)))


def wyrownaj_barwe(A, B, razy=2, kier=None):
    """Mnożnik barwy matowych ścian B, po którym średnia jasność w rzutach zgadza się z A (osobno R, G, B)."""
    for _ in range(razy):
        kier = kier or KIER; f = []
        for d in kier:
            d = np.array(d) / np.linalg.norm(d); Ta, Tb = (q['poz'].reshape(-1, 3, 3).astype(float) for q in (A, B)); r = widok.ramka(Ta, d); px = max(r[2], r[3]) / 150; a, ma = widok.obraz(Ta, z_daleka(A['kol'][::3]), d, px, ramka=r); b, mb = widok.obraz(Tb, z_daleka(B['kol'][::3]), d, px, ramka=r); f.append(a[ma].mean(0) / np.maximum(b[mb].mean(0), 1e-4))
        k = np.clip(np.mean(f, 0), .5, 1.8); m = (B['kol'][:, 3] < .3); B['kol'][m, :3] = np.clip(B['kol'][m, :3] * (1 + (k - 1) * 1.15), 0, .92)
    return B
