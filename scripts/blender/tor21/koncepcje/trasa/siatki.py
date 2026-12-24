# SIATKI TRASY: gładkie powierzchnie z ostrą krawędzią (klingi, płaszczki, płetwy, muszla). Wspólny warsztat buduje bryły o
# płaskich ścianach; tu bufor zbiera kawałki, a `czesc` liczy normalne narożników: ściany o kącie mniejszym od progu wygładza
# średnią ważoną polem (duża płaszczyzna zostaje płaska, faza dostaje przejście), resztę zostawia ostrą. Bufor warsztatu
# (`w.block`, `w.beam`, `w.napis`…) wchodzi do tej samej części, więc obu zestawów można używać razem.
# Wynik ma pozycję, normalną i „Color” (barwa + kod powierzchni). Pochodzi z koncepcji „Struna” (rzezba.py). Moduły otoczeń mogą
# z niego korzystać albo mieć własne narzędzia; tego pliku nie zmieniają, bo od niego zależą szyny i platformy wszystkich.
import math
import numpy as np
import bpy
import warsztat as w
import baza

V3 = lambda *a: np.array(a, float)


def K(m, f=1.0):
    """Barwa materiału warsztatu z kodem alfy, jaśniejsza albo ciemniejsza `f` razy; krotka przechodzi bez zmian."""
    if isinstance(m, tuple): return (m[0] * f, m[1] * f, m[2] * f, m[3])
    return tuple(min(1.0, c * f) for c in w.pal[m].diffuse_color[:3]) + (w.KODY.get(m, 0.0),)


class _Bufor:
    def __init__(self): self.czysc()
    def czysc(self): self.v, self.f, self.c, self.n, self.gr, self.prog, self.ile, self.nr = [], [], [], [], [], [], 0, 0


B = _Bufor()


def dodaj(v, f, c, n=None, kat=38.0):
    """Kawałek: wierzchołki (n, 3), ściany (m, 4; trójkąt ma −1 na końcu), barwy (m, 4) albo (m, 4, 4) na narożnik.
    `n` — gotowe normalne narożników (m, 4, 3); bez nich liczy je `czesc` z progiem `kat`."""
    v, f, c = np.asarray(v, float), np.asarray(f, int), np.asarray(c, float)
    if not len(f): return
    if c.ndim == 1: c = np.tile(c, (len(f), 1))
    if c.ndim == 2: c = np.repeat(c[:, None], 4, 1)
    B.v.append(v); B.f.append(np.where(f >= 0, f + B.ile, -1)); B.c.append(c); B.ile += len(v)
    B.n.append(np.full((len(f), 4, 3), np.nan) if n is None else np.asarray(n, float))
    B.gr.append(np.full(len(f), B.nr)); B.prog.append(np.full(len(f), math.cos(math.radians(kat)))); B.nr += 1


def z_warsztatu(kat=32.0):
    """Przenosi bufor wspólnego warsztatu (block, beam, drum, napis…) jako jeden kawałek z wygładzaniem wg kąta."""
    if not w.V: return
    f, c = [], []
    for s, m in zip(w.F, w.M):
        for i in range(1, len(s) - 1, 2): f.append((s[0], s[i], s[i + 1], s[i + 2] if i + 2 < len(s) else -1)); c.append(K(m))
    dodaj(np.array(w.V, float), np.array(f), np.array(c), None, kat); w.V.clear(); w.F.clear(); w.M.clear()


def siec(P, barwa, zu=False, zv=False, kat=38.0, odwroc=False):
    """Siatka punktów P[u, v, 3] → czworokąty. `barwa`: jedna, tablica [u][v] albo funkcja (u, v). zu / zv — domknięcie."""
    P = np.asarray(P, float); nu, nv = P.shape[:2]; mu, mv = nu if zu else nu - 1, nv if zv else nv - 1
    i, j = np.meshgrid(np.arange(mu), np.arange(mv), indexing='ij'); i, j = i.ravel(), j.ravel()
    q = lambda a, b: (a % nu) * nv + b % nv
    f = np.stack([q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], 1)
    if odwroc: f = f[:, ::-1]
    if callable(barwa): c = np.array([barwa(a, b) for a, b in zip(i, j)])
    else: c = np.asarray(barwa, float); c = c if c.ndim == 1 else c.reshape(len(f), -1)
    dodaj(P.reshape(-1, 3), f, c, None, kat)


def wachlarz(p, barwa, odwroc=False):
    """Zamknięcie płaskiego albo prawie płaskiego obrysu wachlarzem od środka."""
    p = np.asarray(p, float); n = len(p); v = np.concatenate([p, p.mean(0)[None]]); i = np.arange(n)
    f = np.stack([i, (i + 1) % n, np.full(n, n), np.full(n, -1)], 1)
    if odwroc: f[:, :3] = f[:, 2::-1]
    dodaj(v, f, barwa)


# ── Krzywe ──
def krzywa(p, n, t=None):
    """Gładka krzywa przez punkty (Catmull–Rom wg długości cięciw), n + 1 próbek."""
    p = np.asarray(p, float); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) ** .7)]); d /= d[-1]
    m = np.gradient(p, d, axis=0) if len(p) > 2 else np.repeat((p[1] - p[0])[None], 2, 0)
    s = np.linspace(0, 1, n + 1) if t is None else np.asarray(t, float)
    k = np.clip(np.searchsorted(d, s, 'right') - 1, 0, len(p) - 2); h = d[k + 1] - d[k]; u = (s - d[k]) / h; u = u[:, None]; h = h[:, None]
    return (2 * u ** 3 - 3 * u ** 2 + 1) * p[k] + (u ** 3 - 2 * u ** 2 + u) * h * m[k] + (3 * u ** 2 - 2 * u ** 3) * p[k + 1] + (u ** 3 - u ** 2) * h * m[k + 1]


def wart(xs, ys, x):
    """Gładka funkcja jednej zmiennej przez punkty kontrolne (bez przestrzeleń)."""
    xs, ys, x = np.asarray(xs, float), np.asarray(ys, float), np.asarray(x, float)
    if xs[0] > xs[-1]: xs, ys = xs[::-1], ys[::-1]
    h = np.diff(xs); d = np.diff(ys) / h; m = np.concatenate([[d[0]], np.where(d[:-1] * d[1:] > 0, 2 * d[:-1] * d[1:] / np.where(d[:-1] + d[1:] == 0, 1, d[:-1] + d[1:]), 0), [d[-1]]])
    x = np.clip(x, xs[0], xs[-1]); k = np.clip(np.searchsorted(xs, x, 'right') - 1, 0, len(h) - 1); u = (x - xs[k]) / h[k]
    return (2 * u ** 3 - 3 * u ** 2 + 1) * ys[k] + (u ** 3 - 2 * u ** 2 + u) * h[k] * m[k] + (3 * u ** 2 - 2 * u ** 3) * ys[k + 1] + (u ** 3 - u ** 2) * h[k] * m[k + 1]


def obrys(pkt, krok=14.0, domkniety=True):
    """Obrys z zaokrągleniami: [(a, b, promień, materiał krawędzi do następnego punktu), …] → punkty (n, 2) i materiały n krawędzi.
    `krok` — najdłuższa cięciwa łuku [m] (i nie więcej niż 12° na odcinek)."""
    P, M = [], []; n = len(pkt)
    for i, (a, b, r, m) in enumerate(pkt):
        p = V3(a, b)
        if r <= 0 or (not domkniety and i in (0, n - 1)): P.append(p); M.append(m); continue
        q0, q1 = V3(*pkt[i - 1][:2]), V3(*pkt[(i + 1) % n][:2]); u, v = q0 - p, q1 - p; lu, lv = np.linalg.norm(u), np.linalg.norm(v); u, v = u / lu, v / lv
        kat = math.acos(max(-1, min(1, float(u @ v)))); t = min(r / math.tan(kat / 2), lu * .48, lv * .48); r = t * math.tan(kat / 2)
        sr = p + (u + v) / np.linalg.norm(u + v) * (r / math.sin(kat / 2)); a0 = p + u * t - sr; a1 = p + v * t - sr
        luk = math.pi - kat; ile = max(2, min(40, math.ceil(max(luk / math.radians(12), luk * r / krok))))
        w0 = math.atan2(a0[1], a0[0]); dw = math.atan2(a1[1], a1[0]) - w0; dw = (dw + math.pi) % (2 * math.pi) - math.pi
        for k in range(ile + 1):
            x = w0 + dw * k / ile; P.append(sr + r * V3(math.cos(x), math.sin(x))); M.append(m if k * 2 >= ile else pkt[i - 1][3])
        M[-1] = m
    if not domkniety: M = M[:-1]
    return np.array(P), M


def wyciag(P, M, x0=-946.0, x1=946.0, domkniety=True, kat=38.0, konce=False):
    """Profil w płaszczyźnie (y, z) wyciągnięty wzdłuż toru; na końcach ten sam przekrój, więc przęsła stykają się bez śladu.
    Materiał krawędzi: barwa albo słownik `panele(…)`. Obieg profilu: prawostronny patrząc w stronę −X, wnętrze po lewej."""
    P = np.asarray(P, float); n = len(P); m = n if domkniety else n - 1
    d = P[(np.arange(m) + 1) % n] - P[:m]; dl = np.linalg.norm(d, axis=1); ok = dl > 1e-6
    no = np.stack([d[:, 1], -d[:, 0]], 1) / np.maximum(dl, 1e-9)[:, None]
    pole = (P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]).sum()
    zn = 1.0 if pole > 0 or not domkniety else -1.0; no = no * zn
    prog = math.cos(math.radians(kat)); na, nb = no.copy(), no.copy()        # normalne na początku i końcu krawędzi
    for i in range(m):
        if not ok[i]: continue
        for j, tab, kto in (((i - 1) % n if domkniety else i - 1, na, i), ((i + 1) % n if domkniety else i + 1, nb, i)):
            if 0 <= j < m and ok[j] and no[i] @ no[j] > prog: q = no[i] * dl[i] + no[j] * dl[j]; tab[kto] = q / np.linalg.norm(q)
    v, f, c, nn = [], [], [], []
    def pas(i, a, b, kol):
        j = (i + 1) % n; k = len(v); v.extend(((a, *P[i]), (b, *P[i]), (b, *P[j]), (a, *P[j])))
        f.append((k, k + 1, k + 2, k + 3) if zn < 0 else (k + 3, k + 2, k + 1, k)); c.append(kol)
        A, C = (0, *na[i]), (0, *nb[i]); nn.append((A, A, C, C) if zn < 0 else (C, C, A, A))
    for i in range(m):
        if not ok[i] or M[i] is None: continue
        if isinstance(M[i], dict):
            for a, b, kol in M[i]['odcinki'](x0, x1): pas(i, a, b, kol)
        else: pas(i, x0, x1, K(M[i]))
    dodaj(v, f, c, nn)
    if konce:
        for x, od in ((x0, zn > 0), (x1, zn < 0)): zaslepka(np.stack([np.full(n, x), P[:, 0], P[:, 1]], 1), konce if not isinstance(konce, bool) else M[0], od)


def zaslepka(p, m, odwroc=False):
    """Zamknięcie płaskiego obrysu, także wklęsłego (trójkąty z Blendera)."""
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    t = tessellate_polygon([[Vector(q) for q in p]]); f = [(a, b, c, -1) if not odwroc else (c, b, a, -1) for a, b, c in t]
    if f: dodaj(p, np.array(f), K(m))


def panele(m, n, ton=.07, spoina=2.2, m_spoiny=None, ziarno=1, co=None):
    """Poszycie z `n` arkuszy na przęśle: każdy o odrobinę innym tonie, między nimi ciemna spoina. `co` = {numer: materiał}."""
    rnd = np.random.default_rng(ziarno); f = 1 + ton * (rnd.random(n) * 2 - 1); sp = K(m_spoiny or w.graphite)
    def odcinki(x0, x1):
        d = (x1 - x0) / n; w_ = []
        for i in range(n):
            a, b = x0 + i * d + spoina / 2, x0 + (i + 1) * d - spoina / 2
            w_ += [(x0 + i * d, a, sp), (a, b, K((co or {}).get(i, m), f[i])), (b, x0 + (i + 1) * d, sp)]
        return w_
    return dict(odcinki=odcinki)


def odcinki(lista):
    """Materiał wzdłuż toru wprost: [(x od, x do, barwa), …]; reszty nie ma."""
    return dict(odcinki=lambda x0, x1: [(a, b, K(m)) for a, b, m in lista])


# ── Wyciągnięcie wzdłuż krzywej ──
def loft(C, U, N, przekroj, barwa, kat=38.0, konce=(True, True)):
    """Przekroje wzdłuż krzywej: C[t] środek, U[t] oś cięciwy, N[t] oś grubości; `przekroj(i)` → (n, 2) w tych osiach [m];
    `barwa(i, j)` dla pola między przekrojami i, i + 1 i punktami j, j + 1."""
    C, U, N = (np.asarray(q, float) for q in (C, U, N)); P = []
    for i in range(len(C)): s = np.asarray(przekroj(i), float); P.append(C[i] + s[:, :1] * U[i] + s[:, 1:] * N[i])
    P = np.array(P); q = P.reshape(-1, 3); sr = P.mean(1)
    # zwrot ścian na zewnątrz: normalna pierwszego pola wobec środka przekroju
    a, b, c_ = P[0, 0], P[1, 0], P[0, 1]; nor = np.cross(P[1:, :-1] - P[:-1, :-1], P[:-1, 1:] - P[:-1, :-1]); od = float((nor * (P[:-1, :-1] - sr[:-1, None])).sum()) < 0
    siec(P, (lambda i, j: K(barwa(i, j))) if callable(barwa) else K(barwa), zv=True, kat=kat, odwroc=od)
    for k, i in ((0, 0), (1, -1)):
        if konce[k] and np.linalg.norm(P[i].max(0) - P[i].min(0)) > .5: zaslepka(P[i], barwa(0 if k == 0 else len(C) - 2, 0) if callable(barwa) else barwa, bool(k) != od)      # denka na zewnątrz, tak jak boki: pierwsze wg obiegu obrysu, drugie odwrotnie
    return P


def osie(C, os=(1, 0, 0)):
    """Ramy krzywej: styczna T, cięciwa U bliska osi `os` (prostopadła do T), grubość N."""
    C = np.asarray(C, float); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); o = np.asarray(os, float)
    U = o - (T @ o)[:, None] * T; U /= np.linalg.norm(U, axis=1, keepdims=True)
    return T, U, np.cross(T, U)


def rura(p, r, m, n=8, konce=(True, True), kat=60.0):
    """Rura po łamanej albo krzywej; r — promień albo lista promieni."""
    p = np.asarray(p, float); r = np.broadcast_to(np.asarray(r, float), (len(p),)); T, U, N = osie(p, (0, 0, 1) if abs((p[-1] - p[0])[2]) < .9 * np.linalg.norm(p[-1] - p[0]) else (1, 0, 0))
    a = 2 * math.pi * (np.arange(n) + .5) / n; k = np.stack([np.cos(a), np.sin(a)], 1)
    loft(p, U, N, lambda i: k * r[i], m, kat, konce)


def toczenie(srodek, os, prof, m, n=24, kat=40.0, luk=(0, 2 * math.pi), bok=None):
    """Bryła obrotowa: `prof` = [(wzdłuż osi, promień, materiał do następnego)], oś przez `srodek`. Ściany są zwrócone na
    zewnątrz niezależnie od kierunku profilu (znak objętości), bo gra rysuje tylko jedną ich stronę."""
    o = np.asarray(os, float); o /= np.linalg.norm(o); b = np.asarray(bok, float) if bok is not None else (np.array((0, 0, 1.0)) if abs(o[2]) < .9 else np.array((1.0, 0, 0)))
    u = b - (b @ o) * o; u /= np.linalg.norm(u); v = np.cross(o, u); pelny = abs(luk[1] - luk[0] - 2 * math.pi) < 1e-6
    a = np.linspace(*luk, n, endpoint=not pelny); k = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v; s = np.asarray(srodek, float)
    P = np.array([s + o * q[0] + k * q[1] for q in prof])
    obj = sum((q[0] - p[0]) * (p[1] ** 2 + p[1] * q[1] + q[1] ** 2) for p, q in zip(prof, prof[1:]))
    siec(P, lambda i, j: K(prof[i][2] if len(prof[i]) > 2 and prof[i][2] is not None else m), zv=pelny, kat=kat, odwroc=(obj >= 0) == (luk[1] > luk[0]))


def pudlo(x, y, z, dx, dy, dz, m, faza=0.0, spod=True):
    """Skrzynka z fazą górnych krawędzi; (x, y) środek, z spód, wymiary pełne."""
    a, b = dx / 2, dy / 2; g = min(faza, a * .9, b * .9, dz * .9); war = [(z, a, b), (z + dz - g, a, b)] + ([(z + dz, a - g, b - g)] if g else [])
    v = [(x + sx * p, y + sy * q, h) for h, p, q in war for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; f = []
    for i in range(len(war) - 1): f += [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for j in range(4)]
    n = len(v); f.append((n - 4, n - 3, n - 2, n - 1))
    if spod: f.append((3, 2, 1, 0))
    dodaj(v, f, K(m), None, 30)


def okna(P, gora, los, wys=2.4, wyp=.62, zapal=.72, odsun=.5, m=None):
    """Pojedyncze ciepłe okna między kolejnymi punktami P (środki szczelin); `gora` — kierunek wysokości okna na ścianie."""
    P = np.asarray(P, float); g = np.broadcast_to(np.asarray(gora, float), P.shape); m = m or w.soft; d = P[1:] - P[:-1]; n = np.cross(d, g[:-1]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    if odsun < 0: n, odsun = -n, -odsun
    v, f, c = [], [], []
    for i in range(len(d)):
        if los.random() > zapal: continue
        a, b = P[i] + n[i] * odsun, P[i] + d[i] * wyp + n[i] * odsun; h = g[i] * wys / 2; o = len(v); v += [a - h, b - h, b + h, a + h]; f.append((o, o + 1, o + 2, o + 3)); c.append(K(m, los.choice((.4, .75, 1.1))))
    dodaj(v, f, c)


def tafla(p, m=None, na_zewnatrz=None):
    """Szyba: jeden arkusz bez grubości z czworokąta albo trójkąta `p`, z normalną w stronę `na_zewnatrz` (domyślnie w górę).
    Materiał z warsztatu: `w.szyba`, `w.szyba_b`, `w.szyba_c`, `w.galeria`. Za szybą musi być oświetlone wnętrze."""
    p = np.asarray(p, float); n = np.cross(p[1] - p[0], p[-1] - p[0]); o = V3(0, 0, 1) if na_zewnatrz is None else np.asarray(na_zewnatrz, float)
    if n @ o < 0: p = p[::-1]
    dodaj(p, [tuple(range(len(p))) + (-1,) * (4 - len(p))], K(w.szyba if m is None else m), None, 1.0)


def trojkaty():
    return int(sum(1 + (q[:, 3] >= 0).sum() + len(q) - 1 for q in B.f))


# ── Zamknięcie części ──
def _normalne(v, f, gr, prog, gotowe):
    tr = f[:, 3] < 0; g = np.where(tr[:, None] & (np.arange(4) == 3), f[:, :1], f)
    a, b, c, d = (v[g[:, i]] for i in range(4)); pole = np.cross(c - a, d - b); pole = np.where(tr[:, None], np.cross(b - a, c - a), pole)
    dl = np.linalg.norm(pole, axis=1); n = pole / np.maximum(dl, 1e-12)[:, None]; wyn = np.repeat(n[:, None], 4, 1)
    licz = np.isnan(gotowe[:, 0, 0]); wyn[~licz] = gotowe[~licz]
    s = np.nonzero(np.repeat(licz[:, None], 4, 1) & ~(tr[:, None] & (np.arange(4) == 3))); sc, na = s
    if not len(sc): return wyn
    kl = np.concatenate([gr[sc, None], np.round(v[f[sc, na]] * 50).astype(np.int64)], 1); _, nr = np.unique(kl, axis=0, return_inverse=True); nr = nr.reshape(-1)
    kol = np.argsort(nr, kind='stable'); poc = np.searchsorted(nr[kol], np.arange(nr.max() + 2)); ile = np.diff(poc)
    suma = np.zeros((len(sc), 3)); moje = np.arange(len(sc)); lp = np.empty(len(sc), int); lp[kol] = np.arange(len(sc))
    for k in range(int(ile.max())):                                          # k-ty sąsiad każdego narożnika w jego wierzchołku
        m = ile[nr] > k; i = moje[m]; j = kol[poc[nr[i]] + k]
        zg = (n[sc[i]] * n[sc[j]]).sum(1) > prog[sc[i]]; np.add.at(suma, i[zg], pole[sc[j[zg]]])
    dl = np.linalg.norm(suma, axis=1); zle = dl < 1e-9; suma[zle] = n[sc[zle]]; dl[zle] = 1; wyn[sc, na] = suma / dl[:, None]
    return wyn


def czesc(nazwa, rodzaj=None, **pola):
    """Zamyka bufor (razem z buforem wspólnego warsztatu) w obiekt-wzór."""
    z_warsztatu()
    v, f, c, n0, gr, prog = np.concatenate(B.v), np.concatenate(B.f), np.concatenate(B.c), np.concatenate(B.n), np.concatenate(B.gr), np.concatenate(B.prog); B.czysc()
    n = _normalne(v, f, gr, prog, n0); tr = f[:, 3] < 0
    m = np.ones((len(f), 4), bool); m[tr, 3] = False; nr = np.cumsum(m.ravel()).reshape(-1, 4) - 1
    vv, cc, nn = v[f[m]], c[m], n[m]; q = nr[~tr]; pv = [v[f[~tr, i]] for i in range(4)]
    kr = np.linalg.norm(pv[0] - pv[2], axis=1) <= np.linalg.norm(pv[1] - pv[3], axis=1)
    t = np.concatenate([nr[tr, :3], np.where(kr[:, None], q[:, [0, 1, 2]], q[:, [0, 1, 3]]), np.where(kr[:, None], q[:, [0, 2, 3]], q[:, [1, 2, 3]])])
    p = vv[t]; t = t[np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) > 1e-4]      # bez trójkątów zerowych
    me = baza.siatka(nazwa, vv, t.ravel(), [('Color', 'FLOAT_COLOR', cc)], baza.material_kodow(), plaskie=False)
    me.shade_smooth(); me.normals_split_custom_set_from_vertices(nn.tolist())
    o = bpy.data.objects.new(nazwa, me)
    if rodzaj: o['rodzaj'] = rodzaj
    for k, q in pola.items(): o[k] = q
    print(f'  {nazwa}: {len(t)} trójkątów', flush=True)
    return o


def po_osi(o, xs, nazwa=None):
    """Prosta część `o` (X wzdłuż toru) powtórzona w punktach `xs` i WYGIĘTA wzdłuż osi lotu, złączona w jedną siatkę: na rampie.
    Bez wygięcia sztywne odcinki 466 m pod osią rozchodzą się na każdym styku o 25 m. → (część, x do `baza.postaw`).
    Na łuku (na rampie cięciwa odcinka odchodzi od osi o 3 m) wszystko idzie po łamanej z węzłami co ćwierć przęsła: inaczej między
    paskiem z jednego kawałka i paskiem z dwunastu arkuszy zostaje szpara, przez którą widać wnętrze klingi."""
    me = o.data; me.calc_loop_triangles(); n = len(me.vertices); v = np.empty(3 * n, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3).astype(float)
    t = np.empty(3 * len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('vertices', t); a = me.color_attributes['Color']; c = np.empty(4 * len(a.data), np.float32); a.data.foreach_get('color', c)
    nl = np.empty(3 * len(me.loops), np.float32); me.corner_normals.foreach_get('vector', nl); li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); nn = np.zeros((n, 3)); nn[li] = nl.reshape(-1, 3)
    xs = np.asarray(xs, float); xm = float(xs[len(xs) // 2]); M0 = np.linalg.inv(baza.rama(baza.S.miejsce, xm)); V, N = [], []; d = baza.KROK / 4; s0 = baza.MIEJSCA[baza.S.miejsce] * 1000
    def os_(s):
        """Osie i punkt drogi `s` (po łuku od początku miejsca): przód z pochyleniem, od planety, góra, początek."""
        h, p = baza.trasa.os_tab((s0 + s) / 1000); k = s / baza.R_RINGU; z0 = np.zeros(len(s)); T = np.stack([np.cos(k), -np.sin(k), z0], 1); z = lambda q: np.stack([z0, z0, q], 1)
        return T * np.cos(p)[:, None] + z(np.sin(p)), np.stack([np.sin(k), np.cos(k), z0], 1), -T * np.sin(p)[:, None] + z(np.cos(p)), np.stack([baza.R_RINGU * np.sin(k), -2 * baza.R_RINGU * np.sin(k / 2) ** 2, h], 1)
    def na_osi(s): _, bok, go, P = os_(s); return P + bok * v[:, 1:2] + go * v[:, 2:]
    for x in xs:
        s = x + v[:, 0]; q = np.linspace(s.min(), s.max(), 9 + int(np.ptp(s) / d)); luk = np.abs(np.gradient(baza.trasa.os_tab((s0 + q) / 1000)[1], q)).max() * d * d / 8 > .02
        if luk: i = np.floor((s0 + s) / d + 1e-3); u = ((s0 + s) / d - i)[:, None]; P = na_osi(i * d - s0) * (1 - u) + na_osi((i + 1) * d - s0) * u
        else: P = na_osi(s)
        pr, bok, go, _ = os_(s); V.append(P @ M0[:3, :3].T + M0[:3, 3]); N.append((pr * nn[:, :1] + bok * nn[:, 1:2] + go * nn[:, 2:]) @ M0[:3, :3].T)
    q = baza.siatka(nazwa or o.name, np.concatenate(V), (t[None] + (np.arange(len(xs)) * n)[:, None]).ravel(), [('Color', 'FLOAT_COLOR', np.tile(c.reshape(-1, 4), (len(xs), 1)))], baza.material_kodow(), plaskie=False)
    q.shade_smooth(); q.normals_split_custom_set_from_vertices(np.concatenate(N).tolist()); w_ = bpy.data.objects.new(nazwa or o.name, q)
    for k in o.keys(): w_[k] = o[k]
    return w_, xm
