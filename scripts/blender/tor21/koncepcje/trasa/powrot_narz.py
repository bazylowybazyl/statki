# PASY OD PLANETY I WIRAŻ · narzędzia wspólne: ostrze z detalem (wzór z `o_struna.py`, skopiowany, żeby moduły nie zależały od siebie),
# listwa, lina, kotew, stopa z kołnierzem, płyta ze znakiem i litery zwrócone do nadlatującego. Korzystają z nich `powrot*.py` i `wiraz_bryly*.py`.
import math
import numpy as np
import warsztat as w
import siatki as R
from siatki import K, V3
from barwy import *

# Przekrój ostrza: płaski grzbiet, fazy do ostrych krawędzi, w grzbiecie rowek z nitką światła (0 i 8 — mosiężna krawędź, 3–5 rowek, 9–13 spód).
OSTRZE_U = np.array((-.50, -.485, -.30, -.175, -.165, -.145, -.135, .30, .485, .50, .27, .05, -.02, -.28))
OSTRZE_V = np.array((.00, .06, .46, .50, .42, .42, .50, .46, .06, .00, -.50, -.50, -.50, -.50))
PIETRO, OKNO_X = 3.5, 4.5
SYGNAL = w.nowy_kolor('Obwód • znak', (1.0, .62, .10), .89)             # litery i strzałki bramownic: bursztyn, czytelny na tle planety i nieba
SYGNAL_B = w.nowy_kolor('Obwód • znak biały', (.86, .95, 1.0), .89)
TLO = w.nowy_kolor('Obwód • tło znaku', (.012, .016, .022))
KURTYNA = w.nowy_kolor('Powrót • kurtyna światła', (.060, .125, .165), 1.0)      # świeci miękko, poniżej progu blasku: gardło ma 2,7 km szerokości i stoi na wprost gracza


def ostrze(C, ci, gr, swiatlo=None, okna=None, spod=GLEBIA, odbij=1, kat=16, wierzch=PORC, mos_od=0.0, gora=(0, 0, 1), jasne_od=0.0, ciemny=RAMIE, konce=(True, True)):
    """Ostrze wzdłuż krzywej, grzbietem w stronę `gora`. `swiatlo`, `okna` — zakresy (od, do) wzdłuż krzywej 0…1; `mos_od` — odkąd krawędzie są
    mosiężne; `jasne_od` — odkąd grzbiet jest jasny (wcześniej `ciemny`: pod pasami jasne wręgi zlewałyby się w biegu w biały dywan)."""
    n = len(C) - 1; T, U, N = R.osie(C)
    if N[n // 2] @ np.asarray(gora, float) < 0: N = -N
    rnd = np.random.default_rng(5); ton = 1 + .035 * (rnd.random(n + 1) * 2 - 1)
    def barwa(i, j):
        t = i / n; wm = wierzch if t >= jasne_od else ciemny
        if j in (0, 8): return K(MOS, .9) if t >= mos_od else K(spod)
        if j == 4: return K(NITKA) if swiatlo and swiatlo[0] < t < swiatlo[1] else K(CIEMNY)
        if j in (3, 5): return K(GRA)
        if j == 1: return K(wm, 1.05 * ton[i])
        if j == 7: return K(KOSC if wm is PORC else wm, ton[i])
        if j in (2, 6): return K(wm, ton[i])
        if j == 11 and okna and okna[0] < t < okna[1]: return K(w.glazing)
        if j in (9, 13): return K(spod, 1.5)
        return K(KOSC, .82) if spod is KOSC else K(spod)
    R.loft(C, U, N, lambda i: np.stack([OSTRZE_U * ci[i] * odbij, OSTRZE_V * gr[i]], 1), barwa, kat=kat, konce=konce)
    return U, N


def _na_zewnatrz(P, n=None):
    """Czy siatka punktów P[u, v] ma normalne zgodne z `n` (albo, bez `n`, od środka własnych punktów)."""
    P = np.asarray(P, float); nor = np.cross(P[1:, :-1] - P[:-1, :-1], P[:-1, 1:] - P[:-1, :-1]); sr = (P[:-1, :-1] + P[1:, 1:]) / 2
    return float((nor @ n).sum()) > 0 if n is not None else float((nor * (sr - P.reshape(-1, 3).mean(0))).sum()) > 0


def detal(C, ci, gr, U, N, od=.06, do=.62, ziarno=3, grupy=(.52, .95), pieter=6, winda=True, szwy=104.0):
    """Skala na grzbiecie ostrza między `od` a `do` (ułamki długości): szwy arkuszy, pokłady załogi (co trzecie piętro ciepła galeria,
    okno 4,5 m, balkony z poręczą), tor windy przy rowku światła, włazy i skrzynki przy szwach. `ci` ze znakiem odbicia ostrza.
    Zwrot ścian ustala się sam z normalnej grzbietu, więc działa na ostrzu odbitym i w lustrze."""
    los = np.random.default_rng(ziarno); n = len(C) - 1; dl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); D = dl[-1]
    lico = lambda u: float(np.interp(u, (-.30, -.175, -.135, .30), (.46, .50, .50, .46)))
    pkt = lambda s, u, h: np.array([np.interp(s, dl, (C[:, i] + U[:, i] * u * ci + N[:, i] * (lico(u) * gr + h))) for i in range(3)])
    nor = lambda s: np.array([np.interp(s, dl, N[:, i]) for i in range(3)]); szer = lambda s: abs(float(np.interp(s, dl, ci)))
    def plyta(s0, s1, u0, u1, h, m):
        q = np.array([pkt(s0, u0, h), pkt(s0, u1, h), pkt(s1, u1, h), pkt(s1, u0, h)]); R.dodaj(q if np.cross(q[1] - q[0], q[3] - q[0]) @ nor(s0) > 0 else q[::-1], [(0, 1, 2, 3)], K(m))
    def skrzynka(s, u, ds, du, h, m, m2=None):
        d = du / szer(s) / 2; v = np.array([pkt(s + a * ds / 2, u + b * d, q) for q in (-.5, h) for a, b in ((-1, -1), (-1, 1), (1, 1), (1, -1))]); f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
        R.dodaj(v, f if np.cross(v[5] - v[4], v[7] - v[4]) @ nor(s) > 0 else [q[::-1] for q in f], [K(m)] * 4 + [K(m2 or m)])
    def pasek(P, barwa): P = np.asarray(P); R.siec(P, barwa, kat=20, odwroc=not _na_zewnatrz(P))
    for k, s in enumerate(np.arange(od * D + 40, do * D - 30, szwy)):
        c = szer(s)
        if c < 40: continue
        for a, b in ((-.292, -.18), (-.13, .292)): plyta(s - .8, s + .8, a, b, 1.0, CIEMNY)
        if c > 120:
            for u in (-.25, .20 if k % 2 else .25): skrzynka(s + 7, u, 4.5, 7, 1.6, TYT, CIEMNY); skrzynka(s + 7, u + 6.5 / c, 3.2, 1.6, 2.2, MOS)
    for grupa in grupy:
        s0 = (od + (do - od) * grupa) * D
        for r in range(pieter):
            s = s0 + r * 3 * PIETRO; c = szer(s); i = min(n - 1, int(np.searchsorted(dl, s))); T = (C[i + 1] - C[i]) / np.linalg.norm(C[i + 1] - C[i]); a, b = -.112, .285; m = int((b - a) * c / OKNO_X)
            if m < 3: continue
            plyta(s - 1.35, s + 1.35, a, b, 1.0, K(OKNO, .30)); P = np.array([pkt(s, u, 1.5) for u in np.linspace(a + .008, b - .004, m + 1)])
            R.okna(P if np.cross(P[1] - P[0], T) @ nor(s) > 0 else P[::-1], T, los, 2.1, .78, .94, .3, OKNO)
        for s in (s0 - 4.0, s0 + (pieter + 3) * PIETRO - 5.2, s0 + (3 * pieter - 3) * PIETRO + 4.4):
            if szer(s) < 40: continue
            a, b = -.118, .292; pasek([[pkt(s + e, u, h) for e, h in ((-.7, .5), (-.7, 6.0), (.5, 6.0), (.5, .5))] for u in (a, (a + b) / 2, b)], lambda _, j: K((KOSC, PORC, KOSC)[j], (.7, 1, 1)[j]))
            plyta(s + 1.5, s + 1.72, a, b, 5.9, SAT)
    if winda:
        sz = np.arange(od * D + 20, do * D - 20, 60.0)
        for u0 in (-.128, -.118): pasek([[pkt(s, u0 + d / max(30.0, szer(s)), h) for d, h in ((0, .4), (0, 2.2), (.9, 2.2), (.9, .4))] for s in sz], K(SAT))
        s = D * (od + (do - od) * (.30 + .11 * (ziarno % 3))); skrzynka(s, -.123, 15, 9, 6.5, PORC, KOSC); skrzynka(s + 1, -.123, 8, 6.4, 7.2, w.soft)


SZESC = np.array(((-.5, 0), (-.2, .5), (.2, .5), (.5, 0), (.2, -.5), (-.2, -.5)))


def listwa(P, ci, gr, m, m_kraw=None, os=(1, 0, 0), n=None, konce=(True, True)):
    """Smukłe ramię o przekroju sześciokąta wzdłuż łamanej albo krzywej (gładzonej do `n` odcinków): `ci` wzdłuż osi `os`, `gr` w poprzek."""
    P = np.asarray(P, float)
    if n: t = np.linspace(0, 1, n + 1); s = np.linspace(0, 1, len(P)); ci, gr = (R.wart(s, np.broadcast_to(np.asarray(q, float), (len(P),)), t) for q in (ci, gr)); P = R.krzywa(P, n)
    ci, gr = (np.broadcast_to(np.asarray(q, float), (len(P),)) for q in (ci, gr)); T, U, N = R.osie(P, os)
    R.loft(P, U, N, lambda k: SZESC * (ci[k], gr[k]), (lambda i, j: K(m_kraw) if j in (2, 5) else K(m)) if m_kraw else m, 30, konce); return P, U, N


def kotew(d, kier, r, m=MOS):
    """Zakotwienie naciągu: gniazdo, mosiężna nakrętka, tłumik drgań."""
    R.toczenie(np.asarray(d, float) - V3(0, 0, 3), kier, [(0, 0, GRA), (0, r * 2.3, GRA), (r * 3, r * 2.3, GRA), (r * 3.2, r * 1.9, m), (r * 5, r * 1.9, m), (r * 5.2, r * 1.5, GRA), (r * 13, r * 1.05, GRA), (r * 13, 0, GRA)], GRA, 8)


def lina(X, y, z, r, m, n=6):
    """Lina wzdłuż toru: `y`, `z` — liczby albo tablice jak `X`. Bez denek: końce leżą w styku przęseł."""
    X = np.asarray(X, float); y, z = (np.broadcast_to(np.asarray(q, float), X.shape) for q in (y, z)); a = 2 * math.pi * (np.arange(n) + .5) / n
    R.siec(np.stack([np.repeat(X[:, None], n, 1), y[:, None] + r * np.cos(a), z[:, None] + r * np.sin(a)], 2), K(m), zv=True, kat=70, odwroc=True)


def kolnierz(x, y, z, n, dx, dy, m=MOS, wys=12.0):
    """Kołnierz pod poszyciem klingi w punkcie (y, z) o normalnej na zewnątrz `n` (ny, nz): grafitowa uszczelka i mosiężna opaska ze światłem na czołach."""
    ny, nz = n; ty, tz = -nz, ny
    for k, (h0, h1, s, mm) in enumerate(((-8, wys * .45, 1.0, GRA), (wys * .45, wys, .86, m))):
        v = [(x + sx * dx / 2 * s, y + ny * h + sy * ty * dy / 2 * s, z + nz * h + sy * tz * dy / 2 * s) for h in (h0, h1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]; od = np.cross(np.subtract(v[1], v[0]), np.subtract(v[4], v[0])) @ (np.asarray(v[0]) - np.mean(v, 0)) < 0
        R.dodaj(v, [q[::-1] for q in f] if od else f, K(mm), None, 20)


def stopa(a, y, z, n, szer=120, wys=26, m=RAMIE, swiatlo=True):
    """Słup od punktu `a` na wrędze do brzucha klingi w (y, z): ostrze na sztorc z mosiężną krawędzią, wchodzi 10 m w poszycie; cokół na
    wrędze, kołnierz pod klingą i (opcjonalnie) nitka światła na krawędzi natarcia."""
    a = np.asarray(a, float); b = V3(a[0] - 10, y, z + 10); t = np.linspace(0, 1, 9); P = a + (b - a) * t[:, None]
    ci = R.wart((0, .5, 1), (szer * 1.5, szer * .72, szer * 1.25), t); gr = R.wart((0, .5, 1), (wys * 1.6, wys, wys * 1.5), t); U = np.tile(V3(1, 0, 0), (9, 1)); N = np.tile(V3(0, 1, 0), (9, 1))
    R.loft(P, U, N, lambda k: SZESC * (ci[k], gr[k]), lambda i, j: K(MOS, .85) if j in (2, 5) else K(m, 1.1 if j in (0, 1) else .8), 30)
    R.pudlo(a[0], a[1], a[2] - 14, szer * 1.9, wys * 3.2, 26, GLEBIA, 8); R.pudlo(a[0], a[1], a[2] + 10, szer * 1.6, wys * 2.4, 7, MOS, 2)
    kolnierz(b[0] + 2, y, z, n, szer * 1.5, wys * 2.6)
    if swiatlo:
        for zn in (-1, 1): q = P[2:8] + V3(zn * .5, 0, 0) * ci[2:8, None] + V3(zn * 1.2, 0, 0); R.siec(np.stack([q + V3(0, -1.6, 0), q + V3(0, 1.6, 0)], 1), K(NITKA), kat=5, odwroc=zn > 0); R.siec(np.stack([q + V3(0, -1.6, 0), q + V3(0, 1.6, 0)], 1), K(NITKA), kat=5, odwroc=zn < 0)


def kula_swiatla(p, r, m=LAMPKA, os=(0, 0, 1)):
    """Latarnia: dwustożek światła w grafitowej oprawie."""
    R.toczenie(np.asarray(p, float) - np.asarray(os, float) * r * 1.6, os, [(0, 0, GRA), (0, r * .5, GRA), (r * .5, r, GRA), (r * .7, r, m), (r * 2.5, r, m), (r * 2.7, r, GRA), (r * 3.2, r * .4, GRA), (r * 3.2, 0, GRA)], GRA, 8)


# ── Znaki: wszystko zwrócone do nadlatującego (lico w −X), lewa strona kadru to +Y ──
def plaski(x, P, m, gr=0.0, m_bok=None):
    """Wielokąt (y, z) w płaszczyźnie X = x licem w −X; `gr` > 0 — bryła o tej grubości (w +X) z bokami i tyłem."""
    P = np.asarray(P, float); pole = (P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]).sum()
    if pole < 0: P = P[::-1]                                                  # przeciwnie do zegara w (y, z) = normalna +X; lico odwracamy
    n = len(P); R.zaslepka(np.column_stack([np.full(n, x), P]), m, True)
    if gr > 0:
        R.zaslepka(np.column_stack([np.full(n, x + gr), P]), m_bok or m, False)
        v = np.concatenate([np.column_stack([np.full(n, x), P]), np.column_stack([np.full(n, x + gr), P])]); i = np.arange(n); j = (i + 1) % n; R.dodaj(v, np.stack([i, j, j + n, i + n], 1), K(m_bok or m), None, 20)


def litery(tekst, x, y, z, wys, m, gr=1.28):
    """Napis czytany przez nadlatującego w +X: środek w (x, y, z), lico w −X, tekst biegnie od +Y (lewa strona kadru) do −Y, góra w +Z."""
    R.z_warsztatu(); w.napis(tekst, 0, 0, 0, wys, m, gr=gr); v = np.array(w.V, float); f = [tuple(q) for q in w.F]; mm = list(w.M); w.V.clear(); w.F.clear(); w.M.clear()
    q = np.column_stack([-v[:, 1] + x, v[:, 0] + y, v[:, 2] + z])             # obrót o ćwierć obrotu wokół Z: lico z +Y idzie w −X, bieg tekstu z −X w −Y
    for s, k in zip(f, mm): w.V.extend(map(tuple, q[list(s)])); w.F.append(tuple(range(len(w.V) - len(s), len(w.V)))); w.M.append(k)
    R.z_warsztatu()


def strzalka(x, y, z, dl, kat, m, gr=10.0, m_bok=TLO, szer=None):
    """Strzałka w płaszczyźnie znaku: środek (y, z), długość `dl`, `kat` w stopniach od pionu w prawo kadru (0 — prosto w górę, 90 — w prawo)."""
    s = szer or dl * .16; g = dl * .34; a = math.radians(kat); P = np.array(((-s, -dl / 2), (s, -dl / 2), (s, dl / 2 - g), (g * .95, dl / 2 - g), (0, dl / 2), (-g * .95, dl / 2 - g), (-s, dl / 2 - g)))
    c, t = math.cos(a), math.sin(a); Q = np.stack([-(P[:, 0] * c + P[:, 1] * t), -P[:, 0] * t + P[:, 1] * c], 1)        # w prawo kadru = −Y
    plaski(x, Q + (y, z), m, gr, m_bok)


def szewron(x, y, z, wys, m, gr=10.0, m_bok=TLO, w_prawo=True):
    """Szewron ostrego zakrętu: grot w prawo kadru (−Y) albo w lewo."""
    h = wys / 2; a = wys * .42; b = wys * .30; P = np.array(((0, -h), (b, -h), (b + a, 0), (b, h), (0, h), (a, 0)))
    plaski(x, np.stack([(-P[:, 0] if w_prawo else P[:, 0]) + (a + b) / 2 * (1 if w_prawo else -1), P[:, 1]], 1) + (y, z), m, gr, m_bok)


class lustro_x:
    """Wszystko, co wpadnie do buforów w środku `with`, zostaje odbite w X (x → −x) razem ze zwrotem ścian: część dla drugiego miasta."""
    def __enter__(s): R.z_warsztatu(); s.n = len(R.B.v)
    def __exit__(s, *_):
        R.z_warsztatu()
        for i in range(s.n, len(R.B.v)):
            R.B.v[i] = R.B.v[i] * (-1, 1, 1); f = R.B.f[i]; tr = f[:, 3] < 0; R.B.f[i] = np.where(tr[:, None], f[:, [2, 1, 0, 3]], f[:, ::-1])
            R.B.c[i] = np.where(tr[:, None, None], R.B.c[i][:, [2, 1, 0, 3]], R.B.c[i][:, ::-1]); n = R.B.n[i] * (-1, 1, 1); R.B.n[i] = np.where(tr[:, None, None], n[:, [2, 1, 0, 3]], n[:, ::-1])
