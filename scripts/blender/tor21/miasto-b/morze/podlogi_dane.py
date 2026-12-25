# PALMA NOVA W GRZE · PODŁOGI ŚWIETLNE: siatka z samych obrysów i liczby jedenastu podłóg dla jednego materiału gry.
# Obrys to iloczyn odległości ze znakiem (te same warunki co `swiatla._wolne`), siatka jest przycięta dokładnie po nim, więc brzeg jest gładki.
import math
import numpy as np
from wspolne import PROJEKT  # noqa: F401
import swiatla as W
import uklad as U
import park as K

TAU = 2 * math.pi
NAZWY = list(W.PODLOGI)                               # kolejność = numer podłogi w grze
OBRAZ = dict(wir=0, wachlarz=1, meduza=2, lodzik=3, manta=4, grzywacz=5, kolo=6, przystan=7, park=8, perla=9, zagiel=9)
KROK = dict(park=11.0, przystan=16.0, zagiel=16.0, perla=18.0, kolo=20.0)


def _n(a): return np.asarray(a, float)
def krz(a, b): return a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]


def opis(n):
    """Liczby podłogi: miejsce i obrót, półosie cokołu, promień, podział na pola. To samo czyta materiał (`podlogi.js`)."""
    q = W.PODLOGI[n]; d = dict(id=n, tytul=q['tytul'], obraz=OBRAZ[n], cicha=bool(q.get('cicha')), woda=bool(q.get('woda')))
    if 'luk' in q:
        f0, f1 = (math.radians(k) for k in q['luk']); m = int((f1 - f0) * 3680.0 / q['dl'])
        d.update(rodzaj='luk', f0=f0, f1=f1, q0=q['q'][0], q1=q['q'][1], pas=q['pas'], ile=m, pol=[q['dl'], (q['q'][1] - q['q'][0]) / q['pas'] * 3500], pola=m * q['pas'])
    elif 'aleja' in q:
        sz, rz = q['aleja']; m = int(TAU * K.R0 / 30); d.update(rodzaj='aleja', s=[float(K.S[0]), float(K.S[1])], r=float(K.R0), sz=sz, rz=rz, ile=m, wieza=[float(K.LILIOWIEC['x']), float(K.LILIOWIEC['g'])], pola=m * rz + 72)
    elif 'prostokat' in q:
        (ax, ay), (cx, cy) = q['prostokat'], q['srodek']; nx, ny = round(2 * ax / q['dx']), round(2 * ay / q['dy']); x0, g0, k = W._miejsce(n)
        d.update(rodzaj='prostokat', s=[x0, g0], kat=math.radians(k), a=[ax, ay], c=[cx, cy], pol=[q['dx'], q['dy']], nx=nx, ny=ny, pola=nx * ny)
    else:
        x0, g0, k = W._miejsce(n); cx, cy = q.get('srodek', (0, 0)); ile = [q['sektory'] * (2 if j >= q['pierscienie'] / 2 and not q.get('cicha') and n != 'przystan' else 1) for j in range(q['pierscienie'])]
        d.update(rodzaj='kolo', s=[x0, g0], kat=math.radians(k), c=[cx, cy], r0=list(map(float, q['r0'])), r1=float(q['r1']), fala=0.0 if q.get('cicha') or n == 'przystan' else 1.0, skret=q['skret'], pierscienie=q['pierscienie'], sektory=q['sektory'],
                 prog=next((j for j, i in enumerate(ile) if i > q['sektory']), q['pierscienie']), pola=sum(ile))
    return d


def lokalne(n, x, g):
    """(X, Y) w układzie budynku, jak w `swiatla.komorki` (odjęty środek obrysu)."""
    x0, g0, k = W._miejsce(n); k = math.radians(k); cx, cy = W.PODLOGI[n].get('srodek', (0, 0)) if 'r0' in W.PODLOGI[n] else (0, 0); dx, dg = x - x0, g - g0
    return dx * math.cos(k) + dg * math.sin(k) - cx, dx * math.sin(k) - dg * math.cos(k) - cy


def _r0(q, a): ea, eb = q['r0']; return ea * eb / np.hypot(eb * np.cos(a), ea * np.sin(a))
def _r1(n, q, a): return q['r1'] * (1 + .035 * np.sin(3 * a + 1) + .02 * np.sin(5 * a)) if not q.get('cicha') and n != 'przystan' else q['r1'] + 0 * a


def _luk(a, b, k):
    """Mniejsza z dwóch odległości, z łukiem zamiast rogu tam, gdzie obie krawędzie się spotykają (`k` — z jakiej odległości skręca)."""
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def brzeg(n, x, g):
    """Metry od krawędzi podłogi, dodatnie na niej."""
    x, g = _n(x), _n(g); q = W.PODLOGI[n]; mi = np.minimum
    if 'luk' in q:
        f0, f1 = (math.radians(k) for k in q['luk']); f = np.arctan2((g - U.ZAPAD['g']) / U.ZAPAD['b'], (x - U.ZAPAD['x']) / U.ZAPAD['a']); w = U.zapad_q(x, g); F = mi(mi((f - f0) * 3680, (f1 - f) * 3680), mi((w - q['q'][0]) * 3500, (q['q'][1] - w) * 3500))
    elif 'aleja' in q:
        od = lambda a, c: np.hypot(x - a, g - c); w = od(K.LILIOWIEC['x'], K.LILIOWIEC['g']); al = mi(26 - np.abs(od(*K.S) - K.R0), w - 140); F = np.maximum(al, mi(134 - w, w - 63)); F = mi(F, mi(od(K.UKWIAL['x'], K.UKWIAL['g']) - 60, od(*K.MUSZLA_B[:2]) - 182))
        for a, c, p in K.PERLY: F = mi(F, od(a, c) - p - 12)
        return mi(F, U.park_lad(x, g) - 26)
    elif 'prostokat' in q:
        X, Y = lokalne(n, x, g); (ax, ay), (cx, cy) = q['prostokat'], q['srodek']; F = mi(ax - np.abs(X - cx), ay - np.abs(Y - cy))
    else:
        X, Y = lokalne(n, x, g); r, a = np.hypot(X, Y), np.arctan2(Y, X); F = mi(_r1(n, q, a) - r, r - _r0(q, a))
    if n == 'przystan': f = np.arctan2(g - U.PRZYSTAN[1], x - U.PRZYSTAN[0]); k = (f - .3) / (TAU / 10); return mi(F, np.abs(k - np.round(k)) * TAU / 10 * np.hypot(x - U.PRZYSTAN[0], g - U.PRZYSTAN[1]) - 44)
    if q.get('woda'): return mi(F, mi(-14 - U.lad(x, g), q['r1'] * (.80 + .20 * np.cos(np.arctan2(g - U.LODZIK[1], x - U.LODZIK[0]) - 2.6)) + 20 - np.hypot(x - U.LODZIK[0], g - U.LODZIK[1])))
    if n != 'zagiel': lad = U.lad(x, g) - U.piasek(x, g) - 6; F = _luk(F, lad, 90) if n in ('wir', 'meduza', 'wachlarz') else mi(F, lad)      # wąski pas przed operą zniknąłby w łuku
    if n == 'kolo':
        cx, cg = next((a, b) for m, a, b, _, _ in U.JEDYNE if m == 'cien'); F = mi(F, mi(np.hypot(x - cx, g - cg) - 150, g - 40)); F = mi(F, mi(np.hypot(x - U.CZOLO_PNIA[0], g - U.CZOLO_PNIA[1]) - 190, np.hypot(x - U.WIR[0], g - U.WIR[1]) - 760))
        a, b = (np.array(U.punkt_zapadu(r, U.KURTYNA[0])) for r in (.99, 1.13)); F = mi(F, np.maximum(-U.kapsula(x, g, [a, b], U.KURTYNA[1] + 24), -500))
    if n == 'wir': xm, gm, _ = W._miejsce('meduza'); F = mi(_luk(_luk(F, np.hypot(x - xm, g - gm) - W.PODLOGI['meduza']['r1'] * 1.055, 260), g - 26, 200), x - 13330); F = mi(F, np.maximum(np.abs(x - U.WIR[0]) - 96, U.WIR[1] + 300 - g))
    if n in ('meduza', 'wachlarz'): F = _luk(F, g - 26, 200)
    if n == 'grzywacz': F = mi(F, g - 26)
    return F


def zakres(n):
    d = opis(n)
    if d['rodzaj'] == 'luk': return 6200, 13600, -20, 3560
    if d['rodzaj'] == 'aleja': s, r = d['s'], d['r'] + 160; return s[0] - r, s[0] + r, s[1] - r, s[1] + r
    s = d['s']; r = math.hypot(d['a'][0], d['a'][1] + abs(d['c'][1])) + 20 if d['rodzaj'] == 'prostokat' else d['r1'] * 1.08 + math.hypot(*d['c']) + 20
    return s[0] - r, s[0] + r, s[1] - r, s[1] + r


def _wysokosc(n, x, g): return W._poziom(n, x, g)


def siatka(n):
    """→ (wierzchołki (m, 4): x, g, h, metry od krawędzi; trójkąty (k, 3) z normalną w górę w osiach planu)."""
    kr = KROK.get(n, 24.0); x0, x1, g0, g1 = zakres(n); x, g = np.arange(x0, x1 + kr, kr), np.arange(g0, g1 + kr, kr); X, G = np.meshgrid(x, g); F = brzeg(n, X, G)
    F = np.where(np.abs(F) < .02, .02, F); ny, nx = X.shape; i = np.arange(ny * nx).reshape(ny, nx); a, b, c, e = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel(); par = (np.add.outer(np.arange(ny - 1), np.arange(nx - 1)).ravel() % 2 == 0)[:, None]
    T = np.concatenate([np.where(par, np.stack([a, b, c], 1), np.stack([a, b, e], 1)), np.where(par, np.stack([a, c, e], 1), np.stack([b, c, e], 1))]); P = [np.column_stack([X.ravel(), G.ravel()])]; f = F.ravel(); w = f[T] > 0; ile = w.sum(1); wyn = [T[ile == 3]]; nr = X.size; pam = {}
    def przeciecie(p, q):
        """Miejsce, gdzie obrys przecina bok siatki: dwa kroki siecznej, wspólny wierzchołek dla sąsiednich trójkątów."""
        nonlocal nr
        k = np.minimum(p, q).astype(np.int64) << 32 | np.maximum(p, q); u, od = np.unique(k, return_inverse=True); lo, hi = u >> 32, u & 0xffffffff; A, B = P[0][lo], P[0][hi]; t0, t1 = np.zeros(len(u)), np.ones(len(u)); f0, f1 = f[lo].copy(), f[hi].copy()
        for _ in range(9): t = np.clip(t0 + (t1 - t0) * f0 / (f0 - f1), t0 + .02 * (t1 - t0), t1 - .02 * (t1 - t0)); q_ = A + (B - A) * t[:, None]; v = brzeg(n, q_[:, 0], q_[:, 1]); s = v * f0 > 0; t0, f0 = np.where(s, t, t0), np.where(s, v, f0); t1, f1 = np.where(s, t1, t), np.where(s, f1, v); f0, f1 = np.where(f0 == 0, 1e-9, f0), np.where(f1 == 0, -1e-9 * np.sign(f0), f1)
        n_ = np.empty(len(u), np.int64); q_ = A + (B - A) * ((t0 + t1) / 2)[:, None]
        for j, kk in enumerate(u.tolist()):
            if kk not in pam: pam[kk] = nr; nr += 1; P.append(q_[j:j + 1])
            n_[j] = pam[kk]
        return n_[od.ravel()]
    for m in (1, 2):
        t = T[ile == m]
        if not len(t): continue
        r = np.arange(len(t)); j = (w[ile == m] if m == 1 else ~w[ile == m]).argmax(1); p, q, s = t[r, j], t[r, (j + 1) % 3], t[r, (j + 2) % 3]; pq, ps = przeciecie(p, q), przeciecie(p, s)
        wyn += [np.stack([p, pq, ps], 1)] if m == 1 else [np.stack([pq, q, s], 1), np.stack([pq, s, ps], 1)]
    V = np.concatenate(P); T = np.concatenate(wyn); d = np.concatenate([f, np.zeros(len(V) - len(f))]); uz, T = np.unique(T, return_inverse=True); T = T.reshape(-1, 3); V, d = V[uz], np.maximum(d[uz], 0)
    s = krz(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); T = T[np.abs(s) > .5]; s = s[np.abs(s) > .5]; T[s < 0] = T[s < 0][:, ::-1]
    return np.column_stack([V, _wysokosc(n, V[:, 0], V[:, 1]), d]), T


# ── Próbki barwy dla testu w Node ──
def punkty(n, x, g):
    """Słownik K jak `swiatla.komorki`, ale w dowolnych punktach: numer pola z tych samych podziałów."""
    q, d = W.PODLOGI[n], opis(n); x, g = _n(x), _n(g); K_ = dict(nazwa=n, Q=np.stack([x, g, 0 * x], 1)[:, None])
    if d['rodzaj'] == 'luk':
        f = np.arctan2((g - U.ZAPAD['g']) / U.ZAPAD['b'], (x - U.ZAPAD['x']) / U.ZAPAD['a']); w = U.zapad_q(x, g); i = np.clip(np.floor((f - d['f0']) / (d['f1'] - d['f0']) * d['ile']), 0, d['ile'] - 1); j = np.clip(np.floor((w - d['q0']) / (d['q1'] - d['q0']) * d['pas']), 0, d['pas'] - 1); K_.update(X=(f - d['f0']) * 3680, Y=(w - d['q0']) * 3500, pole=(i * d['pas'] + j).astype(int))
    elif d['rodzaj'] == 'aleja':
        dx, dg = x - d['s'][0], g - d['s'][1]; r, a = np.hypot(dx, dg), np.arctan2(dg, dx); wx, wg = x - d['wieza'][0], g - d['wieza'][1]; rw, aw = np.hypot(wx, wg), np.arctan2(wg, wx); plac = rw < 137; i = np.floor(np.mod(a, TAU) / TAU * d['ile']); j = np.clip(np.floor((r - d['r'] + d['sz']) / (2 * d['sz'] / d['rz'])), 0, d['rz'] - 1); ip = np.floor(np.mod(aw, TAU) / TAU * 24); jp = np.clip(np.floor((rw - 63) / 24), 0, 2)
        K_.update(X=a * d['r'], Y=r - d['r'], pole=np.where(plac, d['ile'] * d['rz'] + ip * 3 + jp, i * d['rz'] + j).astype(int))
    elif d['rodzaj'] == 'prostokat':
        X, Y = lokalne(n, x, g); i, j = np.clip(np.floor((X - d['c'][0] + d['a'][0]) / d['pol'][0]), 0, d['nx'] - 1), np.clip(np.floor((Y - d['c'][1] + d['a'][1]) / d['pol'][1]), 0, d['ny'] - 1); K_.update(X=X, Y=Y, pole=(i * d['ny'] + j).astype(int))
    else:
        X, Y = lokalne(n, x, g); r, a = np.hypot(X, Y), np.arctan2(Y, X); r0, r1 = _r0(q, a), _r1(n, q, a); u1 = (r - r0) / (r1 - r0); j = np.clip(np.floor(u1 * d['pierscienie']), 0, d['pierscienie'] - 1); ile = np.where(j >= d['prog'], 2, 1) * d['sektory']; ap = np.mod(a - d['skret'] * np.maximum(u1 - .25, 0), TAU); i = np.minimum(np.floor(ap / TAU * ile), ile - 1); od = d['sektory'] * (j + np.maximum(j - d['prog'], 0)); K_.update(X=X, Y=Y, r=r, a=a, u=np.clip((r - r0) / (q['r1'] - r0), 0, 1.1), pole=(od + i).astype(int))
    return K_


def probki(ile=60, ziarno=11):
    """[{podloga, t, x, g, pole, rgb}] losowe punkty na każdej podłodze, wartości wprost z `swiatla.barwy`."""
    L = np.random.default_rng(ziarno); wy = []
    for nr, n in enumerate(NAZWY):
        x0, x1, g0, g1 = zakres(n); x, g = L.uniform(x0, x1, 60000), L.uniform(g0, g1, 60000); m = brzeg(n, x, g) > 1; x, g = np.round(x[m][:ile], 2), np.round(g[m][:ile], 2); K_ = punkty(n, x, g)
        for t in (0.0, 3.0, 7.37, 512.9): C = W.barwy(K_, t); wy.append(dict(podloga=nr, t=t, x=x.tolist(), g=g.tolist(), pole=K_['pole'].tolist(), rgb=np.round(C, 5).tolist()))
    return wy


if __name__ == '__main__':
    s = 0
    for n in NAZWY:
        V, T = siatka(n); p = np.abs(krz(V[T[:, 1], :2] - V[T[:, 0], :2], V[T[:, 2], :2] - V[T[:, 0], :2])).sum() / 2e4; s += len(T); print(f'{n:9} {len(T):6d} trójkątów {p:6.1f} ha  h {V[:, 2].min():.1f}…{V[:, 2].max():.1f}  pól {opis(n)["pola"]} / {len(np.unique(W.komorki(n)["pole"]))}')
        # numery pól zgadzają się z komórkami projektu
        K0 = W.komorki(n); c = K0['Q'].mean(1); k = punkty(n, c[:, 0], c[:, 1]); print('          zgodne pola', round(float((k['pole'] == K0['pole'][::4]).mean()), 4))
    print('razem', s)
