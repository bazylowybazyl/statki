# NARZĘDZIA CZĘŚCI TORU LEWEJ STRONY. Klocki są te same co w trasie (`siatki`, `struna_bryly`); tu dochodzi to, czego trasa nie potrzebowała:
# skorupy i pierścienie z obrysu, gięcie gotowej części po profilu zjazdu, cięcie płaszczyzną i podział wzdłuż toru.
# Narożniki części to krotka (p, n, c, uv) — trzy wiersze na trójkąt, jak w `eksport_gry.narozniki`.
import math
import sys
from pathlib import Path
import numpy as np

TRASA = Path(__file__).resolve().parents[1] / 'trasa'
for _k in (TRASA, Path(__file__).resolve().parents[2] / 'wspolne'):
    if str(_k) not in sys.path: sys.path.insert(0, str(_k))
import warsztat as w                                                         # noqa: E402
import siatki as R                                                           # noqa: E402
import szyny                                                                 # noqa: E402
from siatki import K, V3                                                     # noqa: E402,F401
from barwy import *                                                          # noqa: E402,F403
from struna_bryly import Lico, brama_obrys, bok, czolo, luk_elipsy, odsun, porecz      # noqa: E402,F401

L, POL = szyny.L, szyny.L / 2
# ── Barwy lewej strony: porcelana i mosiądz Struny, ciepłe światło w wykopach i rurach, turkus kolei na krawędziach ──
CIEPLO = w.nowy_kolor('Lewa • ciepła wstęga', (1.0, .70, .36), .81)
CIEPLO_S = w.nowy_kolor('Lewa • ciepła linia, słabsza', (1.0, .56, .24), .61)
ZLOTO = w.nowy_kolor('Lewa • złoty pierścień', (1.0, .60, .24), .81)
DZIEN_L = w.nowy_kolor('Lewa • wstęga dzienna', (.62, .80, 1.0), .85)
TURKUS = w.nowy_kolor('Lewa • turkus kolei', (.10, .74, .86), .85)
BURSZTYN = w.nowy_kolor('Lewa • bursztyn', (1.0, .46, .07), .81)
STROP_L = w.nowy_kolor('Lewa • ceramika stropu', (.58, .585, .565))
BRAZ = w.nowy_kolor('Lewa • brąz', (.36, .235, .105), .17)
MIEDZ = w.nowy_kolor('Lewa • miedź cewek', (.62, .255, .085), .17)
TECHN = w.nowy_kolor('Lewa • panel techniczny', (.235, .255, .275))
TECHN_J = w.nowy_kolor('Lewa • panel techniczny jasny', (.40, .41, .405))
TAFLA = w.glazing                                    # czarna polerowana tafla: tylko na posadzkach (kod 0,35 w pionie to okna mieszkań)
EKRAN = w.nowy_kolor('Lewa • ekran zgaszony', (.010, .013, .017))
ZOLTY, CZARNY = w.signal, w.void
# posadzki: matowy kamień w dwóch tonach i farba; polerowana tafla zostaje tylko wąskim pasem przy klindze
KAMIEN = w.nowy_kolor('Lewa • posadzka', (.165, .180, .190), .06)
KAMIEN_J = w.nowy_kolor('Lewa • posadzka jaśniejsza', (.245, .255, .255), .06)
KAMIEN_C = w.nowy_kolor('Lewa • posadzka ciemna', (.105, .120, .132), .06)
FARBA = w.nowy_kolor('Lewa • farba biała', (.62, .61, .56), .06)
FARBA_T = w.nowy_kolor('Lewa • farba turkusowa', (.050, .300, .345), .06)
FARBA_Z = w.nowy_kolor('Lewa • farba żółta', (.56, .33, .045), .06)
TURKUS_S = w.nowy_kolor('Lewa • turkus stanu', (.07, .50, .58), .61)      # lampki stanu urządzeń: ciemniejsze od linii, która prowadzi
CZERWIEN = w.nowy_kolor('Lewa • semafor stój', (1.0, .07, .03), .81)
ZIELEN = w.nowy_kolor('Lewa • semafor wolna droga', (.10, 1.0, .30), .81)


# ── Siatki ze zwrotem ──
def siec_ku(P, barwa, ku, zu=False, zv=False, kat=30.0):
    """Siatka punktów P[u, v, 3] ze ścianami zwróconymi ku `ku`: wektor (3,), albo funkcja punkt (n, 3) → wektor (n, 3)."""
    P = np.asarray(P, float); Q = np.concatenate([P, P[:1]]) if zu else P; Q = np.concatenate([Q, Q[:, :1]], 1) if zv else Q
    n = np.cross(Q[1:, 1:] - Q[:-1, :-1], Q[:-1, 1:] - Q[1:, :-1]).reshape(-1, 3); s = ((Q[1:, 1:] + Q[:-1, :-1]) / 2).reshape(-1, 3)
    k = ku(s) if callable(ku) else np.asarray(ku, float); od = float((n * k).sum()) < 0
    f = (lambda i, j: K(barwa(i, j))) if callable(barwa) and not isinstance(barwa, tuple) else K(barwa)
    R.siec(P, f, zu=zu, zv=zv, kat=kat, odwroc=od)


def obrys_n(Q, do_srodka=(0.0, 0.0)):
    """Normalne otwartego obrysu (y, h) zwrócone ku punktowi `do_srodka`, jednostkowe, średnie w wierzchołkach."""
    Q = np.asarray(Q, float); d = np.gradient(Q, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); n = np.stack([-d[:, 1], d[:, 0]], 1)
    zn = np.sign((n * (np.asarray(do_srodka) - Q)).sum(1)); zn[zn == 0] = 1; m = 1 if zn.sum() >= 0 else -1; return n * m


def wzdluz_x(Q, xs):
    """Obrys (n, 2) albo (stacje, n, 2) rozciągnięty na stacje xs → P[x, n, 3]."""
    Q = np.asarray(Q, float); xs = np.asarray(xs, float)
    if Q.ndim == 2: Q = np.repeat(Q[None], len(xs), 0)
    return np.concatenate([np.broadcast_to(xs[:, None, None], (*Q.shape[:2], 1)), Q], 2)


def do_osi(h=0.0):
    """Zwrot do wnętrza tunelu: ku osi toru na wysokości h."""
    return lambda s: np.stack([0 * s[:, 0], -s[:, 1], h - s[:, 2]], 1)


def skorupa(Q, M, xs, srodek=0.0, kat=26.0):
    """Skorupa tunelu z obrysu (y, h): M — barwa albo lista barw krawędzi."""
    siec_ku(wzdluz_x(Q, xs), (lambda i, j: M[j]) if isinstance(M, list) else M, do_osi(srodek), kat=kat)


def pierscien(Q, x0, prof, srodek=(0.0, 0.0), kat=24.0, N=None, konce=False):
    """Żebro w poprzek tunelu: profil [(dx, wysokość nad skorupą do środka, barwa do następnego), …] przeciągnięty po obrysie Q (y, h)."""
    Q = np.asarray(Q, float); N = obrys_n(Q, srodek) if N is None else N
    P = np.stack([np.concatenate([np.full((len(Q), 1), x0 + dx), Q + N * h], 1) for dx, h, _ in prof], 1)      # [n, k, 3]
    n = np.concatenate([np.zeros((len(Q), 1)), N], 1); sr = P.mean(1)
    g = np.cross(P[1:, 1:] - P[:-1, :-1], P[:-1, 1:] - P[1:, :-1]); s = (P[1:, 1:] + P[:-1, :-1]) / 2; baza = (P[1:, :1] + P[:-1, -1:]) / 2 - (n[1:, None] * 4)
    od = float((g * (s - baza)).sum()) < 0
    R.siec(P, lambda i, j: K(prof[j][2]), kat=kat, odwroc=od)
    if konce:
        for i, zn in ((0, -1), (-1, 1)): p = P[i]; t = (Q[1] - Q[0]) if i == 0 else (Q[-1] - Q[-2]); wielobok(p, prof[0][2], (0, zn * t[0], zn * t[1]))


def wielobok(p, m, ku):
    """Płaski wielokąt, także wklęsły, licem ku `ku`."""
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    p = np.asarray(p, float); t = tessellate_polygon([[Vector(q) for q in p]])
    if not t: return
    n = sum(np.cross(p[b] - p[a], p[c] - p[a]) for a, b, c in t); f = [(a, b, c, -1) if n @ np.asarray(ku, float) > 0 else (c, b, a, -1) for a, b, c in t]; R.dodaj(p, f, K(m), None, 1)


def listwa(P0, P1, m, ku):
    """Jeden arkusz między dwiema łamanymi tej samej długości."""
    siec_ku(np.stack([np.asarray(P0, float), np.asarray(P1, float)], 1), m, ku, kat=20)


def pasek_x(xs, a, b, m, ku):
    """Pas wzdłuż toru między punktami a i b przekroju (y, h)."""
    xs = np.asarray(xs, float); f = lambda q: np.column_stack([xs, np.full(len(xs), q[0]), np.full(len(xs), q[1])]); listwa(f(a), f(b), m, ku)


def profil_x(pr, xs, ku, kat=24.0):
    """Otwarty profil [(y, h, barwa do następnego), …] wzdłuż toru, licem ku `ku` (wektor albo funkcja)."""
    siec_ku(wzdluz_x([(y, h) for y, h, _ in pr], xs), lambda i, j: pr[j][2], ku, kat=kat)


def rura_x(y, h, r, m, xs, n=6):
    a = 2 * math.pi * (np.arange(n) + .5) / n; P = wzdluz_x(np.stack([y + r * np.cos(a), h + r * np.sin(a)], 1), xs)
    siec_ku(P, m, lambda s: s - np.stack([s[:, 0], 0 * s[:, 0] + y, 0 * s[:, 0] + h], 1), zv=True, kat=70)


def rura_p(p, r, m, n=6, konce=(False, False)):
    """Rura po łamanej, także gdy jej kawałki idą pionowo i poziomo: oś przekroju to ta z trzech, do której żaden odcinek nie jest równoległy."""
    p = np.asarray(p, float); r = np.broadcast_to(np.asarray(r, float), (len(p),)); T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); o = np.eye(3)[np.abs(T).max(0).argmin()]
    U = o - (T @ o)[:, None] * T; U /= np.linalg.norm(U, axis=1, keepdims=True); N = np.cross(T, U); a = 2 * math.pi * (np.arange(n) + .5) / n; k = np.stack([np.cos(a), np.sin(a)], 1); R.loft(p, U, N, lambda i: k * r[i], m, 60.0, konce)


def kostka(x0, x1, y0, y1, z0, z1, m, faza=0.0, spod=False, gora=None):
    """Prosta skrzynka z fazą górnych krawędzi; `gora` — inna barwa wierzchu."""
    x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); R.pudlo((x0 + x1) / 2, (y0 + y1) / 2, z0, x1 - x0, y1 - y0, z1 - z0, m, faza, spod)
    if gora is not None: g = min(faza, (x1 - x0) * .45, (y1 - y0) * .45); R.dodaj([(x0 + g, y0 + g, z1 + .12), (x1 - g, y0 + g, z1 + .12), (x1 - g, y1 - g, z1 + .12), (x0 + g, y1 - g, z1 + .12)], [(0, 1, 2, 3)], K(gora))


def odbij_y(f):
    """Woła `f(s)` dla obu stron toru; s = +1 kosmos, −1 planeta."""
    for s in (1, -1): f(s)


# ── Światło ──
# HIERARCHIA: mocne złoto mają tylko portale i główne żebra tunelu, turkus prowadzi po szynie. Ściany oświetlają lampy, a nie rysowane na nich kreski: małe oprawy,
# od których na ścianie jest plama światła, między nimi ciemniej. Oprawa jest za mała, żeby sama oświetliła halę, więc obok niej stoi `reflektor`: światło bez kształtu,
# które liczy wypiek (`lampy` w tor21-lewa-gry.mjs) i podgląd. W siatce jest trójkątem z kodem alfy 2; eksport przenosi go do warstwy `swiatla`.
KOD_REFLEKTORA = 2.0
def reflektor(p, ku, moc):
    """Światło w punkcie `p` świecące ku `ku`; moc = jasność × pole oprawy [m²]. Wstęga 100 × 3 m ma ok. 400. Idzie za częścią przy gięciu i odbiciu."""
    p, k = np.asarray(p, float), np.asarray(ku, float); k = k / np.linalg.norm(k); u = np.cross(k, (0, 0, 1) if abs(k[2]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); v = np.cross(k, u)
    R.dodaj([p + u, p - u * .5 + v * .87, p - u * .5 - v * .87], [(0, 1, 2, -1)], (moc / 1000, 0, 0, KOD_REFLEKTORA), [[k, k, k, k]])


def bez_swiatel(q):
    """Narożniki → (bryła, światła albo None)."""
    m = q[2][::3, 3] > 1.5
    if not m.any(): return q, None
    r = np.repeat(m, 3); w_ = lambda k: tuple(None if t is None else t[k] for t in q); return w_(~r), w_(r)


def kinkiet(F, u, v, moc=900.0, m=CIEPLO, sz=11.0, dol=False):
    """Oprawa na ścianie: porcelanowa muszla z mosiężnym brzegiem, z której światło idzie w górę (`dol` — w dół) po ścianie."""
    z = -1 if dol else 1; a, b = sorted((v - z * 13, v)); F.kostka(u - sz, u + sz, a, b, 0, 13, PORC, 5); c, d = sorted((v, v + z * 2.4)); F.kostka(u - sz - 2, u + sz + 2, c, d, 0, 15, MOS)
    c, d = sorted((v + z * 2.4, v + z * 5)); F.kostka(u - sz + 2, u + sz - 2, c, d, 2, 11, m)
    if moc: reflektor(F.p((u, v + z * 14), 24.0 if moc < 3000 else 36.0), F.v * z * .86 - F.w * .5, moc)


def zaluzja(F, u, v, sz, wys, n=6, w0=0.0, gl=10.0, m=TECHN_J):
    """Kratownica wentylacji: porcelanowa rama i jasne skośne lamele; z daleka szara, więc nie udaje okna. (u, v) — środek, `sz`, `wys` — połowy pola."""
    F.kostka(u - sz - 9, u + sz + 9, v - wys - 9, v + wys + 9, w0, w0 + gl * .6, KOSC, 5); F.plyta([(u - sz, v - wys), (u + sz, v - wys), (u + sz, v + wys), (u - sz, v + wys)], w0 + gl * .65, TECHN); d = 2 * wys / n
    for i in range(n): a = v - wys + i * d; F._dodaj(F.p(np.array([(u - sz, a + d * .10), (u + sz, a + d * .10), (u + sz, a + d * .92), (u - sz, a + d * .92)]), np.array([w0 + gl * 1.25, w0 + gl * 1.25, w0 + gl * .7, w0 + gl * .7])), [(0, 1, 2, 3)], K(m, 1.12), 1)


# AGENT: komory i rury układ stawia także w lustrze (`zwrot` −1: x → −x). Znaki na nich muszą więc być symetryczne: na posadzce litery równe względem poziomej osi
# (B C D E H K O X), na ścianie względem pionowej (A H M T X), bez strzałek kierunku. Kierunek pokazują części, które w lustrze nie stoją: wylot komory, portal, tunel.
def pletwa(p, x, g, m, brzeg=None, ile=None, ku=0):
    """Płetwa w płaszczyźnie (y, z): wielokąt `p` o grubości `g` wzdłuż toru w miejscu `x`; pierwszych `ile` krawędzi (bez podanego — wszystkie) dostaje ścianki, z barwą `brzeg`.
    `g` może być listą grubości w wierzchołkach: płetwa, która zwęża się ku ostrzu."""
    p = np.asarray(p, float); n = len(p); g = np.broadcast_to(np.asarray(g, float), (n,)) / 2; A, C_ = (np.column_stack([x + s * g, p]) for s in (-1, 1)); wielobok(A, m, (-1, 0, 0)); wielobok(C_, m, (1, 0, 0)); sr = p.mean(0)
    zn = np.sign((p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]).sum()); P = np.stack([A, C_], 1); k = n if ile is None else ile
    for i in range(k): j = (i + 1) % n; d = p[j] - p[i]; nor = np.array((d[1], -d[0])) * zn; siec_ku(np.array([P[i], P[j]]), brzeg or m, (0, nor[0], nor[1]), kat=20)


def luk_wkl(a, b, n=6, wyp=.55):
    """Łuk „Struny” od `a` do `b` (y, z): wychodzi pionowo z `a`, dochodzi poziomo do `b`; ćwierć elipsy."""
    t = np.linspace(0, math.pi / 2, n + 1); a, b = np.asarray(a, float), np.asarray(b, float); return np.column_stack([a[0] + (b[0] - a[0]) * (1 - np.cos(t)), a[1] + (b[1] - a[1]) * np.sin(t)])


# ── Farba na posadzce ──
def malowany(tekst, x, y, z, wys, m=FARBA, gr=1.5, ku=1):
    """Napis na posadzce, czytany z lotu wzdłuż toru: góra liter ku +x (`ku` = −1: ku −x). Same płaskie pola, ok. 10 trójkątów na znak."""
    s = wys / 10; adv = 9.0 * s; t = tekst.upper(); y0 = (len(t) - 1) * adv / 2; v, f = [], []
    for i, zn in enumerate(t):
        for kr in w.glyph[zn]:
            for (a0, b0), (a1, b1) in zip(kr, kr[1:]):
                p, q = np.array((a0 - 3, b0 - 5.0)) * s, np.array((a1 - 3, b1 - 5.0)) * s; d = (q - p) / max(np.linalg.norm(q - p), 1e-6) * s * gr / 2; e = np.array((-d[1], d[0])); o = len(v)
                for c in (p - d - e, q + d - e, q + d + e, p - d + e): v.append((x + ku * c[1], y + ku * (y0 - i * adv - c[0]), z))
                f.append((o, o + 1, o + 2, o + 3))
    v = np.array(v); f = np.array(f); n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])[:, 2]; f[n < 0] = f[n < 0][:, ::-1]; R.dodaj(v, f, K(m), None, 1)


def pole_z(x0, x1, y0, y1, z, m):
    """Prostokąt farby albo kraty na posadzce, licem w górę."""
    x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); R.dodaj([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], K(m), None, 1)


def ramka_z(x0, x1, y0, y1, z, g, m, naroza=0.0):
    """Namalowana ramka pola; `naroza` — zostają tylko odcinki tej długości przy narożach."""
    if not naroza: pole_z(x0, x1, y0, y0 + g, z, m); pole_z(x0, x1, y1 - g, y1, z, m); pole_z(x0, x0 + g, y0, y1, z, m); pole_z(x1 - g, x1, y0, y1, z, m); return
    for a, b in ((x0, 1), (x1, -1)):
        for c, d in ((y0, 1), (y1, -1)): pole_z(a, a + b * naroza, c, c + d * g, z, m); pole_z(a, a + b * g, c, c + d * naroza, z, m)


def strzalka_z(x, y, z, dl, m, ku=1):
    """Strzałka na posadzce w stronę jazdy: dwa ukośne pasy."""
    g = dl * .32
    for s in (1, -1): p = np.array([(x - ku * dl / 2, y + s * dl * .62), (x - ku * dl / 2 + ku * g, y + s * dl * .62), (x + ku * dl / 2, y), (x + ku * dl / 2 - ku * g, y)]); n = np.cross((*(p[1] - p[0]), 0), (*(p[2] - p[0]), 0))[2]; p = p if n > 0 else p[::-1]; R.dodaj(np.column_stack([p, np.full(4, z)]), [(0, 1, 2, 3)], K(m), None, 1)


# ── Praca na narożnikach ──
def zegnij(q, prof, x_srodka, dl_szyny=1.0, bezwzgledne=True, x0=0.0):
    """Część zbudowana prosto (x wzdłuż szyny, h nad jej osią) położona na profilu zjazdu. `x_srodka` — miejsce szyny (od szczytu) dla x = 0;
    wynik ma x liczone od `x0` (od szczytu) i z bezwzględne. Tak samo gnie szyny shader (`TRYB.rampa`): x zostaje drogą po ringu."""
    p, n, c, uv = q; X = x_srodka + p[:, 0] * dl_szyny; a = prof.kat(X); s, k = np.sin(a), np.cos(a); x, z = prof.punkt(X, p[:, 2])
    P = np.column_stack([x - x0, p[:, 1], z]).astype(np.float32); N = np.column_stack([n[:, 0] * k - n[:, 2] * s, n[:, 1], n[:, 0] * s + n[:, 2] * k]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    return P, N.astype(np.float32), c, uv


def tnij(q, nor, d):
    """Zostaje część po stronie nor · p ≤ d; trójkąty na płaszczyźnie są przycinane równo, atrybuty idą liniowo."""
    p, n, c, uv = q; T = p.reshape(-1, 3, 3).astype(float); o = T @ np.asarray(nor, float) - d; w_ = o <= 0; ile = w_.sum(1); bierz = lambda t, m: t.reshape(-1, 3, t.shape[1])[m]
    if (ile == 3).all(): return q
    tab = [t for t in (p, n, c, uv) if t is not None]; wyn = [[bierz(t, ile == 3).astype(float)] for t in tab]
    for k in (1, 2):
        m = ile == k
        if not m.any(): continue
        r = np.arange(m.sum()); i = (w_[m] if k == 1 else ~w_[m]).argmax(1); oo = o[m]; a, b, e = i, (i + 1) % 3, (i + 2) % 3
        u = (oo[r, a] / (oo[r, a] - oo[r, b]))[:, None]; v = (oo[r, a] / (oo[r, a] - oo[r, e]))[:, None]
        for lista, t in zip(wyn, tab):
            q_ = bierz(t, m).astype(float); A, B_, E = q_[r, a], q_[r, b], q_[r, e]; AB, AE = A + (B_ - A) * u, A + (E - A) * v
            if k == 1: lista.append(np.stack([A, AB, AE], 1))
            else: lista += [np.stack([AB, B_, E], 1), np.stack([AB, E, AE], 1)]
    w2 = [np.concatenate(l).reshape(-1, l[0].shape[2]).astype(np.float32) for l in wyn]
    pol = np.linalg.norm(np.cross(w2[0][1::3] - w2[0][::3], w2[0][2::3] - w2[0][::3]), axis=1) > .02; w2 = [t.reshape(-1, 3, t.shape[1])[pol].reshape(-1, t.shape[1]) for t in w2]
    return (*w2, *([None] if uv is None else []))


def podziel_x(q, xs):
    """Długie trójkąty pocięte płaszczyznami x = xs[i]: bez tego część nie zegnie się na łuku. Powierzchnia zostaje ta sama."""
    for x in xs:
        p = q[0].reshape(-1, 3, 3)[:, :, 0]; m = (p.min(1) < x - .05) & (p.max(1) > x + .05)
        if not m.any(): continue
        bierz = lambda w_: tuple(None if t is None else t.reshape(-1, 3, t.shape[1])[w_].reshape(-1, t.shape[1]) for t in q)
        a = bierz(m); b = bierz(~m); q = sklej([b, tnij(a, (1, 0, 0), x), tnij(a, (-1, 0, 0), -x)])
    return q


def przesun(q, x=0.0, y=0.0, z=0.0): return (q[0] + np.array((x, y, z), np.float32), *q[1:])
def lustro_y(q): kol = np.arange(len(q[0])).reshape(-1, 3)[:, ::-1].ravel(); f = np.array((1, -1, 1), np.float32); return (q[0] * f)[kol], (q[1] * f)[kol], q[2][kol], None if q[3] is None else q[3][kol]
def lustro_x(q): kol = np.arange(len(q[0])).reshape(-1, 3)[:, ::-1].ravel(); f = np.array((-1, 1, 1), np.float32); return (q[0] * f)[kol], (q[1] * f)[kol], q[2][kol], None if q[3] is None else q[3][kol]


def sklej(lista):
    lista = [q for q in lista if q is not None and len(q[0])]
    if any(q[3] is None for q in lista): lista = [(p, n, c, None) for p, n, c, _ in lista]
    return tuple(None if lista[0][k] is None else np.concatenate([q[k] for q in lista]) for k in range(4))


def zbierz_bufor(nazwa='część'):
    """Bufor `siatki` → narożniki, bez zostawiania obiektu w pliku."""
    import bpy
    o = R.czesc(nazwa); q = narozniki(o); me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return q


def narozniki(o):
    me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); lp = np.empty(3 * n, np.int32); me.loop_triangles.foreach_get('loops', lp)
    li = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); vi = li[lp]
    v = np.empty(3 * len(me.vertices), np.float32); me.vertices.foreach_get('co', v); nl = np.empty(3 * len(me.loops), np.float32); me.corner_normals.foreach_get('vector', nl)
    a = me.color_attributes['Color']; c = np.empty(4 * len(a.data), np.float32); a.data.foreach_get('color', c); c = c.reshape(-1, 4)[vi if a.domain == 'POINT' else lp]
    return v.reshape(-1, 3)[vi].copy(), nl.reshape(-1, 3)[lp].copy(), c.copy(), None


def ekran(p00, p10, p11, p01):
    """Arkusz na propagandę: lewy dół, prawy dół, prawa góra, lewa góra dla patrzącego. UV: U w metrach od środka w prawo, V 0 na dole, 1 na górze."""
    p = np.array([p00, p10, p11, p01], float); n = np.cross(p[1] - p[0], p[3] - p[0]); n /= np.linalg.norm(n); s = np.linalg.norm(p[1] - p[0]) / 2; kol = [0, 1, 2, 0, 2, 3]
    uv = np.array([(-s, 0), (s, 0), (s, 1), (-s, 1)]); return p[kol].astype(np.float32), np.repeat(n[None], 6, 0).astype(np.float32), np.tile(np.array(K(EKRAN), np.float32), (6, 1)), uv[kol].astype(np.float32)
