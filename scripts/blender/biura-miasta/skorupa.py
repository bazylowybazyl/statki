# -*- coding: utf-8 -*-
"""BIURA TERRA NOVY: klocki wspólne (obrysy, szklana skóra, biała wstęga, hol, dachy).

Zasada stylu: blok mieszkalny to biała bryła z otworami, biuro odwrotnie, czyli gładka bryła SZKŁA w BIAŁEJ WSTĘDZE. Bez balkonów.
Siatka i materiały z generatora Terra Novy (`gb.siatka`, role umowy tn-1); układ: metry, +Z góra, front −Y, środek rzutu w początku.
Obrys = lista punktów (x, y) przeciwnie do zegara (patrząc z góry), bez powtórzonego początku.
"""
import math

PI, TAU = math.pi, math.tau
BIEL = (1.05, 1.0, 0.92)            # okładzina biur: ciepła biel (najjaśniejsza z barw mieszkaniówki)
BIEL2 = (0.80, 0.78, 0.73)
RAMA = (0.07, 0.075, 0.085)
CIEPLE, ZIMNE = (1.0, 0.80, 0.54), (0.72, 0.90, 1.0)
POSADZKA = (1.12, 1.08, 1.0)
TROJKAT = ((0.0, 0.0), (1.0, 0.0), (0.5, 1.0))          # UV modułu trójkątnej tafli


# ------------------------------------------------------------------------------------------------ obrysy
def prostokat(x0, x1, y0, y1, r=0.0, n=4):
    if r < 0.05: return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    P = []
    for cx, cy, a in ((x1 - r, y0 + r, -PI / 2), (x1 - r, y1 - r, 0.0), (x0 + r, y1 - r, PI / 2), (x0 + r, y0 + r, PI)):
        P += [(cx + r * math.cos(a + PI / 2 * i / n), cy + r * math.sin(a + PI / 2 * i / n)) for i in range(n + 1)]
    return P


def owal(cx, cy, a, b, n=48, faza=0.0):
    return [(cx + a * math.cos(faza + TAU * i / n), cy + b * math.sin(faza + TAU * i / n)) for i in range(n)]


def soczewka(dl, sz, n=12):
    """Dwa łuki spięte w ostrych końcach (±dl/2, 0): n odcinków na łuk."""
    a, s = dl / 2, sz / 2
    R = (a * a + s * s) / (2 * s)
    f = math.asin(a / R)
    D = [(R * math.sin(-f + 2 * f * i / n), R - s - R * math.cos(-f + 2 * f * i / n)) for i in range(n + 1)]
    return D + [(-x, -y) for x, y in D[1:-1]]


def obroc(P, kat, dx=0.0, dy=0.0):
    c, s = math.cos(kat), math.sin(kat)
    return [(x * c - y * s + dx, x * s + y * c + dy) for x, y in P]


def gesto(P, krok):
    """Dzieli długie odcinki obrysu na kawałki ≤ krok (tafle szkła)."""
    W = []
    for (x0, y0), (x1, y1) in zip(P, P[1:] + P[:1]):
        n = max(1, int(math.ceil(math.hypot(x1 - x0, y1 - y0) / krok - 0.05)))
        W += [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(n)]
    return W


def normalne(P):
    N = []
    for i in range(len(P)):
        (ax, ay), (bx, by), (cx, cy) = P[i - 1], P[i], P[(i + 1) % len(P)]
        u = (bx - ax, by - ay); v = (cx - bx, cy - by)
        lu, lv = math.hypot(*u) or 1.0, math.hypot(*v) or 1.0
        x, y = u[1] / lu + v[1] / lv, -u[0] / lu - v[0] / lv
        l = math.hypot(x, y) or 1.0
        m = min(1.6, 1.0 / max(0.3, l / 2))
        N.append((x / l * m, y / l * m))
    return N


def odsun(P, d):
    """Obrys odsunięty na zewnątrz o d (ujemne: do środka)."""
    return [(x + nx * d, y + ny * d) for (x, y), (nx, ny) in zip(P, normalne(P))]


def zaokr(P, r, n=5):
    """Łamana otwarta z zaokrąglonymi wierzchołkami (promień skracany do połowy krótszego ramienia)."""
    W = [P[0]]
    for A, B, C in zip(P, P[1:], P[2:]):
        u = (A[0] - B[0], A[1] - B[1]); v = (C[0] - B[0], C[1] - B[1])
        lu, lv = math.hypot(*u), math.hypot(*v)
        u = (u[0] / lu, u[1] / lu); v = (v[0] / lv, v[1] / lv)
        fi = math.acos(max(-1.0, min(1.0, u[0] * v[0] + u[1] * v[1])))
        t = min(r / math.tan(fi / 2), lu * 0.499, lv * 0.499); rr = t * math.tan(fi / 2)
        S = (B[0] + (u[0] + v[0]) / math.hypot(u[0] + v[0], u[1] + v[1]) * rr / math.sin(fi / 2), B[1] + (u[1] + v[1]) / math.hypot(u[0] + v[0], u[1] + v[1]) * rr / math.sin(fi / 2))
        p, q = (B[0] + u[0] * t, B[1] + u[1] * t), (B[0] + v[0] * t, B[1] + v[1] * t)
        a0, a1 = math.atan2(p[1] - S[1], p[0] - S[0]), math.atan2(q[1] - S[1], q[0] - S[0])
        da = (a1 - a0 + PI) % TAU - PI
        W += [(S[0] + rr * math.cos(a0 + da * i / n), S[1] + rr * math.sin(a0 + da * i / n)) for i in range(n + 1)]
    return W + [P[-1]]


# ------------------------------------------------------------------------------------------------ płyty i pasy po obrysie
def plyta(S, P, z, mat, dol=False, **kw):
    S.wielokat([(x, y, z) for x, y in (P[::-1] if dol else P)], mat, **kw)


def pas(S, P, z0, z1, mat, do_srodka=False, gladki=False, **kw):
    for (ax, ay), (bx, by) in zip(P, P[1:] + P[:1]):
        q = ((ax, ay, z0), (bx, by, z0), (bx, by, z1), (ax, ay, z1))
        S.wielokat(q[::-1] if do_srodka else q, mat, gladki=gladki, **kw)


def pierscien(S, P, Q, z, mat, dol=False, **kw):
    """Pozioma powierzchnia między obrysem zewnętrznym P i wewnętrznym Q (ta sama liczba punktów)."""
    n = len(P)
    for i in range(n):
        j = (i + 1) % n
        q = ((*P[i], z), (*P[j], z), (*Q[j], z), (*Q[i], z))
        S.wielokat(q[::-1] if dol else q, mat, **kw)


def gzyms(S, P, z0, z1, wy, mat='okladzina', barwa=BIEL, zloto=False):
    """Pas wysunięty przed lico: biała krawędź stropu."""
    O = odsun(P, wy)
    pas(S, O, z0, z1, mat, barwa=barwa); pierscien(S, O, P, z1, mat, barwa=barwa); pierscien(S, O, P, z0, mat, dol=True, barwa=barwa)
    if zloto: pas(S, odsun(P, wy + 0.03), z0 + 0.12, z0 + 0.30, 'zloto')


def bryla(S, P, z0, z1, mat='okladzina', barwa=BIEL, gora=None, spod=False, bgora=None):
    pas(S, P, z0, z1, mat, barwa=barwa); plyta(S, P, z1, gora or mat, barwa=bgora or barwa)
    if spod: plyta(S, P, z0, mat, dol=True, barwa=barwa)


# ------------------------------------------------------------------------------------------------ przycinanie tafli
def przytnij(Q, f):
    """Wielokąt Q = [(punkt, (u, v))] przycięty do f(punkt) ≥ 0 (f liniowa na taflach); UV idą z punktami."""
    W = []
    for (p, a), (q, b) in zip(Q, Q[1:] + Q[:1]):
        fp, fq = f(p), f(q)
        if fp >= 0: W.append((p, a))
        if (fp >= 0) != (fq >= 0):
            t = fp / (fp - fq); W.append((tuple(p[i] + (q[i] - p[i]) * t for i in range(3)), (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)))
    return W


def lico(S, q, mat, tniecia=(), **kw):
    """Czworokąt tafli z UV modułu, przycięty kolejnymi funkcjami."""
    Q = list(zip(q, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))))
    for f in tniecia:
        if all(f(p) >= 0 for p, _ in Q): continue
        Q = przytnij(Q, f)
        if len(Q) < 3: return
    S.wielokat([p for p, _ in Q], mat, um=[u for _, u in Q], **kw)


def maska_xz(P):
    """Funkcje przycinania do wypukłej łamanej (x, z), marsz z obszarem po prawej (jak wnętrze `wstega`)."""
    return [lambda p, a=a, b=b: (b[1] - a[1]) * (p[0] - a[0]) - (b[0] - a[0]) * (p[2] - a[1]) for a, b in zip(P, P[1:]) if math.dist(a, b) > 1e-6]


# ------------------------------------------------------------------------------------------------ szklana skóra
FASADA = 'szklo-fasady'


def swiatla(los, pietra, klucz='swiatla'):
    """Noc biura: świecą całe piętra (nie rozsypane okna jak w mieszkaniach): pełne (1), część obwodu (0,45) i ciemne (0)."""
    l = los.pod(klucz)
    if pietra == 1: return [l.wybor([1.0, 0.45])]
    W = [l.wazony({1.0: 3, 0.45: 3.5, 0.0: 3.5}) for _ in range(pietra)]
    while sum(W) < 0.42 * pietra: W[l.i(0, pietra - 1)] = l.wybor([1.0, 0.45])          # budynek nie gaśnie w całości: najmniej ok. 40% pięter
    return W


def pokoje(l, kod, m):
    """Losy m pomieszczeń piętra; część obwodu = jeden ciągły odcinek (nie szachownica), ciemne = najwyżej jeden pokój."""
    a, w = l.u(), l.u(0.25, 0.6); jeden = l.i(0, max(0, m - 1)) if l.szansa(0.35) else -1; W = []
    for j in range(m):
        t = ((j + 0.5) / m - a) % 1.0; pali = kod >= 1.0 or (kod > 0.1 and t < w) or (kod <= 0.1 and j == jeden); W.append((0.2, l.u(0.01, 0.45) if pali else 0.8, l.u()))
    return W


def hol_los(l): return (0.9, l.u(0.05, 0.4), 0.15)


def szklo(S, P, z0, hs, los, pas_h=0.5, mat_pas=None, gora=None, bez=None, pokoj=3, sw=None, szpros=1.5, mat=FASADA):
    """Piętra ze szkła po obrysie P. mat_pas: None = ciemny pas stropu (jednolita tafla), 'okladzina' = biały pas.
    gora(x, y) -> z: ścięcie szczytu; bez(k, x, y) -> True: wycięcie (ogród w bryle). Zwraca wysokość góry."""
    sw = sw or swiatla(los, len(hs)); z = z0; n = len(P)
    for k, h in enumerate(hs):
        poko = pokoje(los.pod('pietro', k), sw[k], n // pokoj + 1)
        for i in range(n):
            (ax, ay), (bx, by) = P[i], P[(i + 1) % n]
            if bez and bez(k, (ax + bx) / 2, (ay + by) / 2): continue
            ta, tb = (gora(ax, ay), gora(bx, by)) if gora else (1e9, 1e9)
            for za, zb, sz in ((z, z + pas_h, False), (z + pas_h, z + h, True)):
                if max(ta, tb) <= za: continue
                q = [(ax, ay, za), (bx, by, za), (bx, by, zb), (ax, ay, zb)]; W = math.hypot(bx - ax, by - ay)
                tn = (lambda p: gora(p[0], p[1]) - p[2],) if gora and min(ta, tb) < zb else ()
                if sz: lico(S, q, mat, tn, par=(W, h - pas_h, max(1, int(round(W / szpros)))), los=poko[i // pokoj], barwa=RAMA)
                elif mat_pas: lico(S, q, mat_pas, tn, barwa=BIEL)
                else: lico(S, q, 'szklo-ciemne', tn)
        z += h
    return z


def zebra(S, P, z0, z1, co=1, wy=0.55, sz=0.24, barwa=BIEL, gora=None, start=0, mat='okladzina'):
    """Białe pionowe żebra (łamacze światła) na wierzchołkach obrysu."""
    N = normalne(P); n = len(P)
    for i in range(start, n, co):
        (x, y), (nx, ny) = P[i], N[i]
        l = math.hypot(nx, ny); nx /= l; ny /= l; tx, ty = -ny, nx
        zt = min(z1, gora(x, y) - 0.2) if gora else z1
        if zt - z0 < 1.0: continue
        a = (x - tx * sz / 2, y - ty * sz / 2); b = (x + tx * sz / 2, y + ty * sz / 2)
        c = (b[0] + nx * wy, b[1] + ny * wy); d = (a[0] + nx * wy, a[1] + ny * wy)
        for p, q in ((a, d), (d, c), (c, b)): S.wielokat(((*p, z0), (*q, z0), (*q, zt), (*p, zt)), mat, barwa=barwa)
        S.wielokat(((*a, zt), (*d, zt), (*c, zt), (*b, zt)), mat, barwa=barwa)


def krawedz_skosu(S, P, gora, wys=1.5, wy=0.55, barwa=BIEL):
    """Biała krawędź wokół skośnego szczytu: pas na obrysie, który idzie za płaszczyzną cięcia."""
    O = odsun(P, wy); I = odsun(P, -0.5); n = len(P)
    for i in range(n):
        j = (i + 1) % n; za, zb = gora(*P[i]), gora(*P[j]); a, b, c, d = O[i], O[j], I[i], I[j]
        S.wielokat(((*a, za - wys), (*b, zb - wys), (*b, zb + 0.5), (*a, za + 0.5)), 'okladzina', barwa=barwa); S.wielokat(((*a, za + 0.5), (*b, zb + 0.5), (*d, zb + 0.5), (*c, za + 0.5)), 'okladzina', barwa=barwa)
        S.wielokat(((*d, zb), (*c, za), (*c, za + 0.5), (*d, zb + 0.5)), 'okladzina', barwa=barwa); S.wielokat(((*b, zb - wys), (*a, za - wys), (*P[i], za - wys), (*P[j], zb - wys)), 'okladzina', barwa=barwa)
        e, f = odsun(P, wy + 0.03)[i], odsun(P, wy + 0.03)[j]; S.wielokat(((*e, za - 0.35), (*f, zb - 0.35), (*f, zb - 0.12), (*e, za - 0.12)), 'zloto')


# ------------------------------------------------------------------------------------------------ biała wstęga w płaszczyźnie frontu
def _strona(pts, g):
    """Łamana (x, z) przesunięta w prawo od kierunku marszu o g (z uciosem)."""
    W = []
    for i in range(len(pts)):
        a = pts[max(0, i - 1)]; b = pts[i]; c = pts[min(len(pts) - 1, i + 1)]
        u = (b[0] - a[0], b[1] - a[1]); v = (c[0] - b[0], c[1] - b[1])
        if i == 0: u = v
        if i == len(pts) - 1: v = u
        lu, lv = math.hypot(*u) or 1, math.hypot(*v) or 1
        nx, nz = u[1] / lu + v[1] / lv, -u[0] / lu - v[0] / lv
        l = math.hypot(nx, nz) or 1; m = min(1.5, 2.0 / l)
        W.append((b[0] + nx / l * m * g, b[1] + nz / l * m * g))
    return W


def wstega(S, pts, y0, y1, g, barwa=BIEL, zloto=True, mat='okladzina', gora=None):
    """Wstęga: gruba biała płyta wygięta wzdłuż łamanej (x, z); lico zewnętrzne po lewej stronie marszu. gora: materiał górnych połaci."""
    I = _strona(pts, g)
    for i in range(len(pts) - 1):
        p, q, a, b = pts[i], pts[i + 1], I[i], I[i + 1]
        poziom = q[0] - p[0] > 0.9 * math.hypot(q[0] - p[0], q[1] - p[1])
        m, bb = (gora if (gora and poziom) else (mat, barwa))
        S.wielokat(((p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], y1, q[1]), (p[0], y1, p[1])), m, barwa=bb)
        S.wielokat(((a[0], y1, a[1]), (b[0], y1, b[1]), (b[0], y0, b[1]), (a[0], y0, a[1])), mat, barwa=barwa)
        S.wielokat(((a[0], y0, a[1]), (b[0], y0, b[1]), (q[0], y0, q[1]), (p[0], y0, p[1])), mat, barwa=barwa)
        S.wielokat(((p[0], y1, p[1]), (q[0], y1, q[1]), (b[0], y1, b[1]), (a[0], y1, a[1])), mat, barwa=barwa)
        if zloto:
            for y, s in ((y0 - 0.03, 1), (y1 + 0.03, -1)):
                k0, k1 = 0.70, 0.86
                f = lambda A, B, k: (A[0] + (B[0] - A[0]) * k, y, A[1] + (B[1] - A[1]) * k)
                w = (f(p, a, k1), f(q, b, k1), f(q, b, k0), f(p, a, k0)); S.wielokat(w if s > 0 else w[::-1], 'zloto')
    for p, a, pocz in ((pts[0], I[0], True), (pts[-1], I[-1], False)):
        w = ((p[0], y0, p[1]), (p[0], y1, p[1]), (a[0], y1, a[1]), (a[0], y0, a[1])); S.wielokat(w if pocz else w[::-1], mat, barwa=barwa)


def tafla(S, x0, x1, z0, hs, y, los, tyl=False, krok=3.0, pas_h=0.5, sw=None, mat_pas=None, pokoj=2, mat=FASADA, maska=(), hala=False):
    """Płaska szklana ściana frontu (albo tyłu) z pięter hs; maska: funkcje przycinania (`maska_xz`)."""
    sw = sw or swiatla(los, len(hs)); n = max(1, int(round((x1 - x0) / krok))); z = z0
    for k, h in enumerate(hs):
        lk = los.pod('t', k, tyl); poko = [hol_los(lk) for _ in range(n // pokoj + 1)] if hala else pokoje(lk, sw[k], n // pokoj + 1)
        f = lambda a, b, c, d, m, **kw: lico(S, ((b, y, c), (a, y, c), (a, y, d), (b, y, d)) if tyl else ((a, y, c), (b, y, c), (b, y, d), (a, y, d)), m, maska, **kw)
        for i in range(n):
            a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
            if mat_pas: f(a, b, z, z + pas_h, mat_pas, barwa=BIEL)
            else: f(a, b, z, z + pas_h, 'szklo-ciemne')
            f(a, b, z + pas_h, z + h, mat, par=(b - a, h - pas_h, max(1, int(round((b - a) / 1.5)))), los=poko[i // pokoj], barwa=RAMA)
        z += h
    return z


# ------------------------------------------------------------------------------------------------ hol i otoczenie
def lampa(S, x0, x1, y0, y1, z0, z1, barwa=CIEPLE, moc=1.0, dzien=0.0, bez='d'):
    S.prost(x0, x1, y0, y1, z0, z1, 'swiatlo', bez=bez, barwa=barwa, par=(moc, dzien, 0.0))


def hol(S, P, z0, h, los, cof=2.2, slupy=2, szpros=2.0):
    """Hol: szkło na całą wysokość cofnięte pod bryłę, białe słupy na obrysie, światło sufitu."""
    I = gesto(odsun(P, -cof), 3.6); l = los.pod('hol'); n = len(I)
    for i in range(n):
        (ax, ay), (bx, by) = I[i], I[(i + 1) % n]; W = math.hypot(bx - ax, by - ay)
        S.wielokat(((ax, ay, z0), (bx, by, z0), (bx, by, z0 + h), (ax, ay, z0 + h)), FASADA, par=(W, h, max(1, int(round(W / szpros)))), los=hol_los(l), barwa=RAMA)
    plyta(S, P, z0 + h, 'okladzina', dol=True, barwa=BIEL)
    pierscien_swiatla(S, odsun(P, -cof * 0.45), odsun(P, -cof * 0.62), z0 + h - 0.05)
    G = gesto(P, 6.0)
    for i in range(0, len(G), slupy):
        x, y = odsun(G, -0.9)[i]; S.walec((x, y, z0), (x, y, z0 + h), 0.42, 'okladzina', n=8, czapki='', barwa=BIEL)


def pierscien_swiatla(S, P, Q, z):
    pierscien(S, P, Q, z, 'swiatlo', dol=True, barwa=CIEPLE, par=(0.9, 0.3, 0.0))


def okap(S, x0, x1, y0, y1, z, g=0.35):
    """Biały okap nad wejściem z ciepłym światłem od spodu i złotą krawędzią."""
    P = prostokat(x0, x1, y0, y1, min(1.6, (y1 - y0) * 0.45), 4)
    bryla(S, P, z, z + g, spod=True); pas(S, odsun(P, 0.03), z + 0.08, z + 0.20, 'zloto')
    plyta(S, odsun(P, -0.5), z - 0.02, 'swiatlo', dol=True, barwa=CIEPLE, par=(1.2, 0.3, 0.0))


def chodnik(S, dl, gl, r=3.0, barwa=(1.0, 0.96, 0.87)):
    P = prostokat(-dl / 2, dl / 2, -gl / 2, gl / 2, r, 5); bryla(S, P, 0.0, 0.14, 'nawierzchnia', barwa=barwa)


def latarenki(S, dl, gl, krok=11.0, m=0.7):
    for y in (-gl / 2 + m, gl / 2 - m):
        n = max(1, int(dl / krok))
        for i in range(n + 1):
            x = -dl / 2 + 2.5 + (dl - 5.0) * i / n
            S.prost(x - 0.08, x + 0.08, y - 0.08, y + 0.08, 0.14, 1.2, 'grafit', bez='d'); lampa(S, x - 0.11, x + 0.11, y - 0.11, y + 0.11, 1.2, 1.4, moc=0.8)


# ------------------------------------------------------------------------------------------------ dachy
def attyka(S, P, z, h=0.9, t=0.55, zloto=True, barwa=BIEL):
    I = odsun(P, -t)
    pas(S, P, z, z + h, 'okladzina', barwa=barwa); pas(S, I, z, z + h, 'okladzina', do_srodka=True, barwa=barwa); pierscien(S, P, I, z + h, 'okladzina', barwa=barwa)
    if zloto: pas(S, odsun(P, 0.03), z + h - 0.34, z + h - 0.16, 'zloto')
    return I


def ladowisko(S, x, y, z, R, stopa=0.5):
    """Okrągłe lądowisko maszyn latających: jasna tarcza na grafitowej stopie, złoty krąg, światła na obwodzie."""
    n = 32; bryla(S, owal(x, y, R, R, n), z, z + stopa, 'grafit', barwa=(1, 1, 1))
    bryla(S, owal(x, y, R - 0.5, R - 0.5, n), z + stopa, z + stopa + 0.12, 'dach', barwa=(1.25, 1.2, 1.12)); zz = z + stopa + 0.14
    S.wycinek(x, y, R * 0.60, R * 0.69, 0.0, TAU, zz, 'zloto', n=n); S.wycinek(x, y, 0.0, R * 0.16, 0.0, TAU, zz, 'grafit', n=12)
    for i in range(8):
        a = TAU * i / 8; px, py = x + (R - 0.25) * math.cos(a), y + (R - 0.25) * math.sin(a); lampa(S, px - 0.16, px + 0.16, py - 0.16, py + 0.16, z + stopa, z + stopa + 0.3, ZIMNE, 1.0, 0.1)


def drzewo(S, x, y, z, los, h=5.0):
    k = h * los.u(0.85, 1.2); S.walec((x, y, z), (x, y, z + k * 0.45), 0.11 * h / 5, 'drewno', n=5, czapki='')
    S.blob((x, y, z + k * 0.66), k * 0.34, 'lisc', los, barwa=los.wybor([(1.0, 1.0, 1.0), (1.25, 1.1, 0.7), (0.8, 1.0, 0.9)]))


def ogrod(S, P, z, los, drzew=8, h=4.6, sciezka=True, wolne=None):
    """Ogród na dachu: trawnik z żywopłotem i drzewami, jasna ścieżka w środku. wolne(x, y) -> True: tu bez drzew."""
    bryla(S, P, z, z + 0.35, 'okladzina', barwa=BIEL2, gora='trawa', bgora=(1, 1, 1)); I = odsun(P, -0.5)
    X = [p[0] for p in P]; Y = [p[1] for p in P]; x0, x1, y0, y1 = min(X), max(X), min(Y), max(Y)
    if sciezka and x1 - x0 > 7 and y1 - y0 > 5: plyta(S, owal((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) * 0.24, (y1 - y0) * 0.20, 20), z + 0.38, 'nawierzchnia', barwa=POSADZKA)
    def w(x, y):
        c = False
        for (ax, ay), (bx, by) in zip(I, I[1:] + I[:1]):
            if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax: c = not c
        return c
    st = []; proby = 0
    while len(st) < drzew and proby < drzew * 40:
        proby += 1; x, y = los.u(x0, x1), los.u(y0, y1)
        if not w(x, y) or (wolne and wolne(x, y)) or any((x - a) ** 2 + (y - b) ** 2 < 7.0 for a, b in st): continue
        if sciezka and ((x - (x0 + x1) / 2) / ((x1 - x0) * 0.27)) ** 2 + ((y - (y0 + y1) / 2) / ((y1 - y0) * 0.24)) ** 2 < 1: continue
        st.append((x, y)); drzewo(S, x, y, z + 0.3, los, h)


def technika(S, x0, x1, y0, y1, z, h=2.8, wentyle=True):
    """Niska maszynownia w białej osłonie z żaluzjami, na niej wentylatory."""
    P = prostokat(x0, x1, y0, y1, min(1.0, (x1 - x0) / 4, (y1 - y0) / 4), 3); bryla(S, P, z, z + h, gora='dach', bgora=POSADZKA)
    S.pf(x0 + 1.2, x1 - 1.2, z + 0.5, z + h - 0.6, y0 - 0.03, 'urzadzenia', par=(2.0, 0.0, 0.0)); S.pp(y0 + 1.2, y1 - 1.2, z + 0.5, z + h - 0.6, x1 + 0.03, 'urzadzenia', par=(2.0, 0.0, 0.0))
    if wentyle:
        n = max(1, int((x1 - x0 - 1.5) / 2.2))
        for i in range(n): cx = x0 + (x1 - x0) * (i + 0.5) / n; cy = (y0 + y1) / 2; S.prost(cx - 0.8, cx + 0.8, cy - 0.8, cy + 0.8, z + h, z + h + 0.4, 'grafit', bez='dg'); S.pg(cx - 0.8, cx + 0.8, cy - 0.8, cy + 0.8, z + h + 0.4, 'urzadzenia', par=(3.0, 0.0, 0.0))


def swietlik_okragly(S, x, y, z, R, los):
    bryla(S, owal(x, y, R, R, 20), z, z + 0.5, barwa=BIEL); n = 20
    P = owal(x, y, R - 0.25, R - 0.25, n)
    for i in range(n): S.wielokat(((*P[i], z + 0.5), (*P[(i + 1) % n], z + 0.5), (x, y, z + 0.5 + R * 0.28)), 'dach-szklany', um=TROJKAT, par=(R, R, 1), los=(0.1, 0.1, 0.5), barwa=BIEL)


def kopula(S, P, z, h, pier=6, wyk=2.0):
    """Szklane przekrycie dziedzińca nad obrysem P: siatka tafli wznosząca się o h."""
    cx = sum(p[0] for p in P) / len(P); cy = sum(p[1] for p in P) / len(P); n = len(P)
    f = lambda i, s: (cx + (P[i % n][0] - cx) * s, cy + (P[i % n][1] - cy) * s, z + h * (1 - s ** wyk))
    for j in range(pier):
        s0, s1 = 1 - j / pier, 1 - (j + 1) / pier
        for i in range(n):
            q = (f(i, s0), f(i + 1, s0), f(i + 1, s1), f(i, s1)) if j < pier - 1 else (f(i, s0), f(i + 1, s0), (cx, cy, z + h))
            W = math.dist(q[0], q[1]); S.wielokat(q, 'dach-szklany', um=TROJKAT if len(q) == 3 else None, par=(W, math.dist(q[1], q[2]), 1), los=(0.1, 0.1, 0.5), barwa=BIEL, gladki=True)


def atrium(S, x0, x1, y, z0, z1, tyl=False, krok=2.5, pietro=3.9, maska=()):
    """Szklana ściana atrium na całą wysokość: wielkie jasne tafle, nocą świeci równo."""
    n = max(1, int(round((x1 - x0) / krok))); m = max(1, int(round((z1 - z0) / (2 * pietro))))
    for i in range(n):
        for j in range(m):
            a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; c, d = z0 + (z1 - z0) * j / m, z0 + (z1 - z0) * (j + 1) / m
            lico(S, ((b, y, c), (a, y, c), (a, y, d), (b, y, d)) if tyl else ((a, y, c), (b, y, c), (b, y, d), (a, y, d)), 'szklo-atrium', maska, par=(b - a, d - c, 1), los=(0.1, 0.1, 0.5), barwa=RAMA)


def portal(S, x, y, sz=15.0, h=12.6, g=1.0, r=5.0, wy=2.2):
    """Hol wejściowy: biały łuk wysunięty przed lico, w nim szkło na dwa–trzy piętra (nocą świeci), drzwi i okap."""
    L = zaokr([(x - sz / 2, 0.14), (x - sz / 2, h), (x + sz / 2, h), (x + sz / 2, 0.14)], r, 8); wstega(S, L, y - wy, y + 1.0, g)
    atrium(S, x - sz / 2, x + sz / 2, y - 0.7, 0.14, h, krok=2.6, maska=maska_xz([(a, b) for a, b in _strona(L, g * 0.5)]))
    d = sz * 0.26; S.pf(x - d, x + d, 0.14, 4.6, y - 0.78, 'drzwi', par=(2 * d, 4.4, max(3, int(d / 0.8))), barwa=RAMA); okap(S, x - d - 1.8, x + d + 1.8, y - wy - 2.4, y - 0.4, 4.9)


def pawilon(S, x0, x1, y0, y1, z, los, pietra=2, r=3.0, dach='ogrod'):
    """Niski szklany pawilon na cokole: białe stropy, ogród albo świetliki na dachu."""
    P = prostokat(x0, x1, y0, y1, min(r, (x1 - x0) * 0.4, (y1 - y0) * 0.4), 5); k = z; hs = [4.4] + [3.8] * (pietra - 1); zt = szklo(S, gesto(P, 3.2), z, hs, los.pod('paw'), 0.35, pokoj=2)
    for h in hs: k += h; gzyms(S, P, k - 0.35, k + 0.3, 0.8, zloto=k > zt - 0.1)
    plyta(S, P, zt + 0.28, 'dach', barwa=POSADZKA)
    if dach == 'ogrod': ogrod(S, prostokat(x0 + 1.4, x1 - 1.4, y0 + 1.4, y1 - 1.4, min(r, 2.0)), zt + 0.3, los.pod('dp'), max(3, int((x1 - x0) * (y1 - y0) / 26)), 4.2, sciezka=False)
    elif dach == 'swietliki':
        n = max(1, int((x1 - x0) / 6))
        for i in range(n): swietlik_okragly(S, x0 + (x1 - x0) * (i + 0.5) / n, (y0 + y1) / 2, zt + 0.28, min(2.1, (y1 - y0) * 0.3), los)


def woda(S, P, z):
    """Płytki basen z jasnym obrzeżem."""
    bryla(S, P, z, z + 0.4, 'okladzina', barwa=BIEL2); plyta(S, odsun(P, -0.6), z + 0.42, 'swiatlo', barwa=(0.10, 0.62, 0.72), par=(0.1, 0.55, 1.0))


def szpaler(S, pkt, z, los, h=5.0):
    """Rząd drzew w okrągłych donicach."""
    for x, y in pkt: bryla(S, owal(x, y, 1.15, 1.15, 10), z, z + 0.5, 'okladzina', barwa=BIEL2, gora='trawa', bgora=(1, 1, 1)); drzewo(S, x, y, z + 0.4, los, h)
