# DRZEWA Z KARTEK Z LIŚĆMI — zestaw miasta: buk (gotowy, z dodatku Easy Tree) i brakujące kształty: topola, świerk, sosna, krzew.
# Czysty numpy i PIL, bez Blendera:   python scripts/blender/miasto-parki/drzewa.py [atlas] [model] [obrazki] [podglad]
# Czyta `dema/budynki-miasta/drzewa-liscie/drzewa-liscie.*` (buk: siatki, kępy liści, obrazki) i zapisuje obok zestaw `miasto`:
#   miasto.glb             siatki `drzewo__<odmiana>__lod<0|1>` w umowie zestawu buka (COLOR_0: ciemność wnętrza, liść 1 / kora 0, wiatr, faza)
#   miasto-liscie.png      atlas 4 × 4 kafle po 512 px: 0–7 kępy buka, 8–11 gałęzie świerka, 12–13 kępy sosny, 14–15 drobne liście
#   miasto-impostory*.png  obrazki z daleka: 8 stron × 3 wysokości na odmianę (barwa i normalna)
#   miasto.json            manifest; `odmiany[].gatunek` mówi, które drzewa lasu rysuje dana odmiana
# Zestawu buka nie zmienia: korzystają z niego Planeta 21 i ring. Średnia barwa igieł jest równa średniej liści, więc shader barwi je tak samo.
import json, math, struct, sys, time
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parents[3]; KAT = REPO / 'dema/budynki-miasta/drzewa-liscie'; OUT = REPO / '.tmp/modele-parki'
PI, T2 = math.pi, 2 * math.pi
KAFEL, KOL, WIE = 512, 4, 4                   # atlas 2048 × 2048
KLATKA, AZYMUTY, ELEWACJE = 128, 8, (20, 50, 80)
SREDNIA = np.array([.117, .217, .024])        # średnia barwa liści atlasu (liniowo), `SR_ATLASU` w `drzewaLiscie3D.js`
lin = lambda a: np.where(a <= .04045, a / 12.92, ((np.maximum(a, 0) + .055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 0) ** (1 / 2.4) - .055)
norm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
A = lambda *a: np.array(a, float)
czytaj = lambda p: np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255
def zapisz(p, a): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(p)


def pod_alfa(a, prog=.02):
    """Barwa z pikseli kryjących rozlana pod przezroczyste, żeby brzegi liści nie miały obwódki. Alfa bez zmian."""
    rgb, w = a[..., :3], (a[..., 3] > prog).astype(np.float32); piram = []; c, m = rgb * w[..., None], w
    while min(c.shape[:2]) > 1:
        piram.append((c, m)); h, s = c.shape[0] // 2, c.shape[1] // 2
        c = c[:h * 2, :s * 2].reshape(h, 2, s, 2, 3).sum((1, 3)); m = m[:h * 2, :s * 2].reshape(h, 2, s, 2).sum((1, 3))
    g = c / np.maximum(m, 1e-6)[..., None]
    for c, m in reversed(piram):
        up = np.repeat(np.repeat(g, 2, 0), 2, 1); up = np.pad(up, ((0, c.shape[0] - up.shape[0]), (0, c.shape[1] - up.shape[1]), (0, 0)), mode='edge')
        g = np.where((m > 0)[..., None], c / np.maximum(m, 1e-6)[..., None], up)
    out = a.copy(); out[..., :3] = np.where((w > .5)[..., None], rgb, g); return out


# ── atlas ──────────────────────────────────────────────────────────────────────────────────────────────────────────
class Plotno:
    """Kafel rysowany cztery razy większy; współrzędne 0…1, y w dół."""
    def __init__(s, ziarno): s.S = KAFEL * 4; s.im = Image.new('RGBA', (s.S, s.S), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im); s.L = np.random.default_rng(ziarno)
    def kreska(s, p, q, gr, kol): S = s.S; s.d.line([p[0] * S, p[1] * S, q[0] * S, q[1] * S], fill=tuple(int(255 * min(1, max(0, c))) for c in srgb(np.asarray(kol))) + (255,), width=max(1, int(round(gr * S))))
    def gotowe(s):
        a = np.asarray(s.im).astype(np.float32) / 255; a = np.dstack([lin(a[..., :3]) * a[..., 3:], a[..., 3]]).reshape(KAFEL, 4, KAFEL, 4, 4).mean((1, 3)); al = a[..., 3:]
        return np.dstack([a[..., :3] / np.maximum(al, 1e-4), np.clip(al * 1.15, 0, 1)])


def iglasta(s, p, q, dl, ile, jasnosc, gr=.0026, rozwarcie=1.05, gestosc=1.0):
    """Gałązka od p do q z igłami po obu stronach, pochylonymi ku końcowi."""
    p, q = np.asarray(p, float), np.asarray(q, float); L = s.L; t = q - p; dlug = np.linalg.norm(t)
    if dlug < 1e-4: return
    t = t / dlug; b = A(-t[1], t[0]); n = max(3, int(ile * dlug * gestosc))
    for u in np.sort(L.uniform(0, 1, n)):
        for zn in (-1, 1):
            k = rozwarcie * L.uniform(.55, 1.15); w = t * math.cos(k) + b * zn * math.sin(k); r = dl * L.uniform(.7, 1.2) * (1 - .45 * max(0, u - .75) / .25); m = p + t * dlug * u; j = jasnosc * L.uniform(.62, 1.3) * (.85 + .3 * u)
            s.kreska(m, m + w * r, gr, A(.105, .215, .034) * j * (1 + A(.18, 0, -.2) * L.uniform(-1, 1)))


def galaz_swierka(ziarno):
    """Płaska gałąź widziana z góry: nasada na dole kafla, wierzchołek u góry; boczne gałązki zwężają się ku końcowi."""
    s = Plotno(ziarno); L = s.L; os = lambda t: A(.5 + .035 * math.sin(t * 2.6 + ziarno) * t, .985 - .955 * t); profil = lambda t: .47 * min(1, (t + .10) / .28) ** .8 * (1 - t) ** .72 + .025
    for warstwa, jas in ((0, .50), (1, .80), (2, 1.08)):
        for i in range(27):
            t = (i + .5 + L.uniform(-.35, .35)) / 27
            for zn in (-1, 1):
                if L.uniform() > (.72, .84, .80)[warstwa]: continue
                k = math.radians(L.uniform(50, 68)); r = profil(t) * L.uniform(.72, 1.04) * (1, .97, .82)[warstwa]; p = os(t); q = p + A(zn * math.sin(k), -math.cos(k)) * r; q[0] = min(.985, max(.015, q[0])); q[1] = max(.012, q[1]); iglasta(s, p, q, .030, 150, jas)
                for v in (.32, .55, .76):
                    if r < .12 or L.uniform() > .85: continue
                    m = p + (q - p) * v; k2 = k + zn * 0 - math.radians(L.uniform(38, 52)); w = A(zn * math.sin(k2), -math.cos(k2)); iglasta(s, m, m + w * r * .34 * (1.15 - v * .6), .026, 170, jas * 1.05)
                if warstwa == 1: s.kreska(p, p + (q - p) * .7, .0028, A(.085, .055, .030))
        if warstwa == 1:
            for j in range(20): s.kreska(os(j / 20), os((j + 1) / 20), .0075 * (1.1 - j / 22), A(.095, .060, .033))
    iglasta(s, os(.80), os(1.0) + A(0, .012), .032, 190, 1.2); return s.gotowe()


def kepa_sosny(ziarno):
    """Kępa pęków długich igieł: pęki rozchodzą się promieniście z kilkunastu końcówek."""
    s = Plotno(ziarno); L = s.L; P = [(A(.5, .5) + A(math.cos(a), math.sin(a)) * .30 * math.sqrt(q)) for a, q in zip(np.arange(30) * 2.39996 + L.uniform(0, 6), (np.arange(30) + .5) / 30)]
    for p in P[:14]: s.kreska(A(.5, .56), p, .007, A(.090, .055, .032))
    for warstwa, jas in ((0, .48), (1, .82), (2, 1.12)):
        for k in L.permutation(len(P))[:(30, 26, 19)[warstwa]]:
            p = P[k] + L.normal(0, .018, 2); kier = math.atan2(p[1] - .5, p[0] - .5); ile = 105
            for a in L.normal(kier, 1.25, ile): r = L.uniform(.075, .150); w = A(math.cos(a), math.sin(a)); s.kreska(p + w * .008, p + w * r, .0027, A(.108, .212, .040) * jas * L.uniform(.6, 1.3) * (1 + A(.15, 0, -.2) * L.uniform(-1, 1)))
    return s.gotowe()


def drobne_liscie(buk, ziarno, wys=1.0):
    """Kępa z pomniejszonych kęp buka: te same liście, dwa razy drobniejsze, w stojącej elipsie. Dla topoli i krzewu."""
    L = np.random.default_rng(ziarno); out = np.zeros((KAFEL, KAFEL, 4), np.float32); n = 13; miejsca = []
    for i in range(n): a, r = i * 2.39996 + ziarno, math.sqrt((i + .5) / n); miejsca.append((.5 + .29 * r * math.cos(a) * (.82 if wys > 1 else 1), .5 + .29 * r * math.sin(a), L.uniform(.38, .47)))
    for i in L.permutation(n):
        x, y, m = miejsca[i]; w = int(KAFEL * m); k = Image.fromarray((np.clip(np.dstack([srgb(buk[int(L.integers(8))][..., :3]), buk[int(L.integers(8))][..., 3] * 0]), 0, 1) * 255).astype(np.uint8)); z = buk[int(L.integers(8))]
        im = Image.fromarray((np.clip(np.dstack([srgb(z[..., :3]), z[..., 3]]), 0, 1) * 255).astype(np.uint8), 'RGBA').rotate(float(L.uniform(0, 360)), resample=Image.BICUBIC).resize((w, w), Image.LANCZOS); t = np.asarray(im).astype(np.float32) / 255; t[..., :3] = lin(t[..., :3]) * L.uniform(.78, 1.16) * (.80 + .35 * (1 - y))
        x0, y0 = int(x * KAFEL - w / 2), int(y * KAFEL - w / 2); X0, Y0, X1, Y1 = max(0, x0), max(0, y0), min(KAFEL, x0 + w), min(KAFEL, y0 + w); t = t[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]; al = t[..., 3:]; c = out[Y0:Y1, X0:X1]; c[..., :3] = c[..., :3] * (1 - al) + t[..., :3] * al; c[..., 3:] = np.maximum(c[..., 3:], al)
    return out


def atlas():
    B = czytaj(KAT / 'liscie.png'); buk = [np.dstack([lin(k[..., :3]), k[..., 3]]) for k in (B[r * KAFEL:(r + 1) * KAFEL, c * KAFEL:(c + 1) * KAFEL] for r in range(2) for c in range(4))]
    nowe = [galaz_swierka(z) for z in (3, 8, 15, 21)] + [kepa_sosny(z) for z in (5, 12)] + [drobne_liscie(buk, 4, 1.2), drobne_liscie(buk, 9)]; wyj = np.zeros((KAFEL * WIE, KAFEL * KOL, 4), np.float32); wyj[:KAFEL * 2] = B
    for i, k in enumerate(nowe):
        m = k[..., 3] > .5; sr = k[m][:, :3].mean(0); k = np.dstack([np.clip(k[..., :3] * (SREDNIA / sr), 0, 1), k[..., 3]]); r, c = 2 + i // 4, i % 4; wyj[r * KAFEL:(r + 1) * KAFEL, c * KAFEL:(c + 1) * KAFEL] = np.dstack([srgb(k[..., :3]), k[..., 3]]); print('kafel', 8 + i, 'pokrycie %.2f' % m.mean(), 'średnia przed', sr.round(3))
    zapisz(KAT / 'miasto-liscie.png', pod_alfa(wyj))


# ── siatki ─────────────────────────────────────────────────────────────────────────────────────────────────────────
class Bufor:
    def __init__(s): s.P, s.N, s.UV, s.K, s.I = [], [], [], [], []
    def w(s, p, n, uv, k): s.P.append(np.asarray(p, float)); s.N.append(np.asarray(n, float)); s.UV.append(uv); s.K.append(k); return len(s.P) - 1
    def tr(s, *i): s.I += i


def uv_kafla(k, u, v):
    """uv glTF (v od góry obrazu) kafla k dla (u, v) 0…1 w jego obrębie, v od góry."""
    m = 4 / KAFEL; return ((k % KOL + m + u * (1 - 2 * m)) / KOL, (k // KOL + m + v * (1 - 2 * m)) / WIE)


def pien(B, os_, r, boki, wiatr=0.0, ciem=1.0):
    """Rura po łamanej; UV kory: v = długość / 1,6 m."""
    P = np.asarray(os_, float); T = norm(np.gradient(P, axis=0)); dl = 0.0; pier = []
    for i in range(len(P)):
        a = norm(np.cross(T[i], A(1, 0, 0) if abs(T[i][0]) < .9 else A(0, 1, 0))); b = np.cross(T[i], a); dl += np.linalg.norm(P[i] - P[i - 1]) if i else 0; c = ciem if np.isscalar(ciem) else ciem[i]
        pier.append([B.w(P[i] + (a * math.cos(f) + b * math.sin(f)) * r[i], a * math.cos(f) + b * math.sin(f), (k / boki, dl / 1.6), (c, 0., wiatr * i / max(1, len(P) - 1), .3)) for k, f in enumerate(np.linspace(0, T2, boki + 1))])
    for x, y in zip(pier, pier[1:]):
        for k in range(boki): B.tr(x[k], x[k + 1], y[k + 1]); B.tr(x[k], y[k + 1], y[k])


def kartka(B, c, t, b, h, kafel, nn, ciem, wiatr, faza, wypukla=True):
    """Ośmiokąt 3 × 3 wygięty w kopułę (8 trójkątów) albo płaski kwadrat (2). t, b — osie kartki, h — pół boku; `nn(p)` — normalna korony."""
    n = np.cross(t, b); m = 3 if wypukla else 2; I = {}
    for i in range(m):
        for j in range(m):
            u, v = i / (m - 1) * 2 - 1, j / (m - 1) * 2 - 1
            if wypukla and abs(u) == 1 and abs(v) == 1: u, v = u * .65, v * .65
            p = c + h * (u * t + v * b) - n * h * (.12 * (u * u + v * v) if wypukla else 0); I[i, j] = B.w(p, norm(nn(p) * .82 + n * .18), uv_kafla(kafel, (u + 1) / 2, (1 - v) / 2), (ciem(p), 1., wiatr, faza))
    for i in range(m - 1):
        for j in range(m - 1): a, b_, c_, d = I[i, j], I[i + 1, j], I[i + 1, j + 1], I[i, j + 1]; B.tr(a, b_, c_); B.tr(a, c_, d)


def osie(n, kat):
    """Osie kartki o normalnej n: b najbliżej pionu, obrócone o `kat`."""
    t = norm(np.cross(A(0, 0, 1), n)) if abs(n[2]) < .97 else A(1., 0, 0); b = np.cross(n, t); return t * math.cos(kat) + b * math.sin(kat), b * math.cos(kat) - t * math.sin(kat)


def topola(ziarno, H, Rm):
    """Smukła topola włoska: pień prawie do czubka i wrzecionowata korona od metra nad ziemią."""
    def f(lod):
        L = np.random.default_rng(ziarno); B = Bufor(); z0 = 1.0; R = lambda z: Rm * np.clip(np.sin(PI * np.clip((z - z0 + .35) / (H - z0 + .35), 0, 1) ** .72), 0, 1) ** .62 * (1 + .10 * math.sin(z * 1.9 + ziarno)); z = np.linspace(0, H * .86, 7 if lod == 0 else 3); pien(B, np.stack([.06 * np.sin(z * .4), .05 * np.cos(z * .5) - .05, z], 1), .24 * (1 - z / H) + .03, 6 if lod == 0 else 3)
        nn = lambda p: norm(A(p[0], p[1], .55 * (p[2] - H * .42) / (H * .5) * Rm)); ciem = lambda p: (.34 + .66 * min(1, max(0, (math.hypot(p[0], p[1]) / max(.3, R(p[2])) - .1) / .8))) * (.80 + .20 * min(1, p[2] / H)); n = 138 if lod == 0 else 38
        for i in range(n):
            u = (i + .5) / n; zz = z0 + .55 + (H - z0 - 1.0) * u; a = i * 2.39996 + L.uniform(-.3, .3); q = (.42 if i % 4 == 0 else .74) * L.uniform(.9, 1.1); c = A(R(zz) * q * math.cos(a), R(zz) * q * math.sin(a), zz); nk = norm(A(math.cos(a), math.sin(a), .12) + L.normal(0, .30, 3)); t, b = osie(nk, L.uniform(-.45, .45)); h = (.84 if lod == 0 else 1.42) * L.uniform(.88, 1.14) * (.58 + .42 * min(1, R(zz) / Rm)); kartka(B, c, t, b, h, 14 if L.uniform() < .7 else 15, nn, ciem, .35 + .65 * zz / H, L.uniform(), lod == 0)
        return B
    return f


def swierk(ziarno, H, Rm):
    """Świerk: okółki gałęzi krótszych ku górze, dolne opadają, górne się wznoszą; na gałęziach zwisy, więc z boku nie prześwituje."""
    def f(lod):
        L = np.random.default_rng(ziarno); B = Bufor(); z0 = .9; R = lambda z: Rm * max(0, 1 - (z - z0) / (H - z0)) ** .88 + .12; z = np.linspace(0, H * .96, 6 if lod == 0 else 3); pien(B, np.stack([0 * z, 0 * z, z], 1), .27 * (1 - z / H) + .025, 6 if lod == 0 else 3, ciem=.8)
        nn = lambda p: norm(A(p[0], p[1], .42 * math.hypot(p[0], p[1]) + .25)); ciem = lambda p: (.30 + .70 * min(1, (math.hypot(p[0], p[1]) / max(.3, R(p[2])) + .05) / .9)) * (.74 + .26 * min(1, p[2] / H)); pietra = 16 if lod == 0 else 9
        for i in range(pietra):
            u = (i + .35) / pietra; zz = z0 + 1.0 + (H - z0 - 1.7) * u ** .96; n = max(4, round((6.6 if lod == 0 else 3.6) * (1 - u) + 4.2)); a0 = L.uniform(0, T2)
            for j in range(n):
                a = a0 + T2 * j / n + L.uniform(-.16, .16); dl = (R(zz - .8 * (1 - u)) + .30) * L.uniform(.94, 1.16) * (1.12 if lod == 0 else 1.2); k = math.radians(-37 + 30 * u ** 1.6 + L.uniform(-6, 6)); d = A(math.cos(a) * math.cos(k), math.sin(a) * math.cos(k), math.sin(k)); bok = A(-math.sin(a), math.cos(a), 0); g = np.cross(d, bok); sz = dl * (.46 if lod == 0 else .60); kaf = 8 + int(L.integers(4)); faza = L.uniform(); p0 = A(0, 0, zz) + d * .04 * dl
                kol = lambda p, w: (ciem(p), 1., w, faza); I = {}
                for v in ((0, .5, 1) if lod == 0 else (0, 1)):
                    for s in (-1, 0, 1): p = p0 + d * dl * v + bok * s * sz + g * ((-.38 if s else 0) * sz + .22 * dl * (v * v - v)); I[v, s] = B.w(p, norm(nn(p) * .80 + g * .20), uv_kafla(kaf, (s + 1) / 2, 1 - v), kol(p, .25 + .75 * v * math.hypot(p[0], p[1]) / Rm))
                V = (0, .5, 1) if lod == 0 else (0, 1)
                for v, w in zip(V, V[1:]):
                    for s in (-1, 0): B.tr(I[v, s], I[v, s + 1], I[w, s + 1]); B.tr(I[v, s], I[w, s + 1], I[w, s])
                if lod == 0 and j % 3 == 0 and u < .8:      # zwis pod gałęzią: pionowa kartka wzdłuż niej
                    q = [p0 + d * dl * .16, p0 + d * dl * .92, p0 + d * dl * .92 - A(0, 0, sz * .62), p0 + d * dl * .16 - A(0, 0, sz * .85)]; w = [B.w(p, norm(nn(p) * .9 + bok * .1), uv_kafla(kaf, uu, vv), kol(p, .5)) for p, uu, vv in zip(q, (.5, .5, .92, .98), (.86, .14, .20, .80))]; B.tr(w[0], w[1], w[2]); B.tr(w[0], w[2], w[3])
        for a in (0, PI / 2) if lod == 0 else (0.4,):       # czubek: skrzyżowane kartki
            t = A(math.cos(a), math.sin(a), 0); h = 1.05; w = [B.w(A(0, 0, H - 1.9) + t * x * .42 + A(0, 0, y * 2 * h), norm(A(0, 0, .6) + t * x), uv_kafla(9, (x + 1) / 2, 1 - y), (.95, 1., 1., .5)) for x, y in ((-1, 0), (1, 0), (1, 1), (-1, 1))]; B.tr(w[0], w[1], w[2]); B.tr(w[0], w[2], w[3])
        return B
    return f


def sosna(ziarno, H, Rm):
    """Sosna: wysoki goły pień i spłaszczona, nierówna korona z kęp na końcach konarów."""
    def f(lod):
        L = np.random.default_rng(ziarno); B = Bufor(); z = np.linspace(0, H * .93, 8 if lod == 0 else 4); osie_ = np.stack([.35 * np.sin(z / H * 2.2), .28 * np.sin(z / H * 3.1 + 1) - .24, z], 1); pien(B, osie_, .27 * (1 - z / H) ** .8 + .05, 7 if lod == 0 else 4); os_ = lambda zz: A(np.interp(zz, z, osie_[:, 0]), np.interp(zz, z, osie_[:, 1]), zz)
        G = []; n = 14
        for i in range(n): u = (i + .5) / n; zz = H * (.56 + .38 * u); a = i * 2.39996 + ziarno; r = Rm * (.42 + .48 * math.sin(PI * min(1, u * .95 + .12))) * L.uniform(.72, 1.05) * (.45 if i == n - 1 else 1); p = os_(zz); k = p + A(r * math.cos(a), r * math.sin(a), .55 + .9 * u * L.uniform(.6, 1.2)); G.append((k, Rm * L.uniform(.50, .68))); (pien(B, [p, (p + k) / 2 + A(0, 0, .12), k], [.085, .06, .03], 3, .4, .7) if lod == 0 else None)
        G.append((os_(H * .93) + A(0, 0, .15), Rm * .58)); c0 = A(*np.mean([g for g, _ in G], 0)); nn = lambda p: norm(A(p[0] - c0[0], p[1] - c0[1], 1.5 * (p[2] - c0[2] + Rm * .35))); ile = (92 if lod == 0 else 34) / sum(r * r for _, r in G)
        for g, r in G:
            for i in range(max(2, round(ile * r * r))):
                a, e = i * 2.39996 + g[0], L.uniform(-.35, 1); d = norm(A(math.cos(a), math.sin(a), e)); c = g + d * r * .55 * A(1, 1, .62); nk = norm(d * .7 + A(0, 0, .55) + L.normal(0, .25, 3)); t, b = osie(nk, L.uniform(0, T2)); h = (1.08 if lod == 0 else 1.75) * L.uniform(.85, 1.12) * (r / (Rm * .58)); ciem = lambda p: .42 + .58 * min(1, max(0, (np.linalg.norm((p - g) / A(r, r, r * .7)) - .15) / .85)) * (.72 + .28 * min(1, max(0, (p[2] - g[2] + r) / (1.6 * r)))); kartka(B, c, t, b, h, 12 + int(L.integers(2)), nn, ciem, .75, L.uniform(), lod == 0)
        return B
    return f


def krzew(ziarno, H, Rm):
    """Krzew: kopuła drobnych liści od samej ziemi."""
    def f(lod):
        L = np.random.default_rng(ziarno); B = Bufor(); nn = lambda p: norm(A(p[0], p[1], .8 * (p[2] - H * .15))); ciem = lambda p: .36 + .64 * min(1, max(0, (np.linalg.norm(p / A(Rm, Rm, H)) - .25) / .72)); n = 30 if lod == 0 else 11
        for i in range(n):
            c_ = 1 - (i + .5) / n * .92; a = i * 2.39996; r = math.sqrt(1 - c_ * c_); q = .70 * L.uniform(.82, 1.08); c = A(r * math.cos(a) * Rm * q, r * math.sin(a) * Rm * q, H * (.14 + .66 * c_ * L.uniform(.85, 1.05))); nk = norm(A(r * math.cos(a), r * math.sin(a), c_ * .8 + .15) + L.normal(0, .25, 3)); t, b = osie(nk, L.uniform(0, T2)); kartka(B, c, t, b, (.52 if lod == 0 else .82) * L.uniform(.85, 1.15) * Rm / 1.2, 14 + int(L.integers(2)), nn, ciem, .6, L.uniform(), lod == 0)
        return B
    return f


NOWE = (('topola-1', 'topola', topola(1, 18.0, 1.95)), ('topola-2', 'topola', topola(6, 15.6, 2.15)), ('swierk-1', 'swierk', swierk(2, 17.0, 3.3)), ('swierk-2', 'swierk', swierk(9, 14.0, 3.5)), ('sosna-1', 'sosna', sosna(4, 16.5, 3.3)), ('krzew-1', 'krzew', krzew(3, 1.9, 1.35)))


def czytaj_glb(p):
    b = p.read_bytes(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); D = b[28 + n:]; CT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
    def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; return np.frombuffer(D, CT[a['componentType']], a['count'] * NC[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1).copy()
    return {m['name']: {**{k: acc(i) for k, i in m['primitives'][0]['attributes'].items()}, 'I': acc(m['primitives'][0]['indices']).ravel()} for m in j['meshes']}


def zapisz_glb(p, siatki):
    """Siatki {nazwa: {POSITION, NORMAL, TEXCOORD_0, COLOR_0, I}} w układzie glTF (+Y góra)."""
    dane = bytearray(); widoki, akc, meshes, nodes = [], [], [], []
    def dodaj(a, typ, comp, cel, minmax=False):
        off = len(dane); dane.extend(a.tobytes()); dane.extend(b'\0' * (-len(dane) % 4)); widoki.append({'buffer': 0, 'byteOffset': off, 'byteLength': a.nbytes, 'target': cel}); q = {'bufferView': len(widoki) - 1, 'componentType': comp, 'count': len(a), 'type': typ}
        if minmax: q['min'], q['max'] = a.min(0).tolist(), a.max(0).tolist()
        akc.append(q); return len(akc) - 1
    for nazwa, s in siatki.items():
        at = {'POSITION': dodaj(s['POSITION'].astype(np.float32), 'VEC3', 5126, 34962, True), 'NORMAL': dodaj(s['NORMAL'].astype(np.float32), 'VEC3', 5126, 34962), 'TEXCOORD_0': dodaj(s['TEXCOORD_0'].astype(np.float32), 'VEC2', 5126, 34962), 'COLOR_0': dodaj(s['COLOR_0'].astype(np.float32), 'VEC4', 5126, 34962)}
        meshes.append({'name': nazwa, 'primitives': [{'attributes': at, 'indices': dodaj(s['I'].astype(np.uint16), 'SCALAR', 5123, 34963)}]}); nodes.append({'name': nazwa, 'mesh': len(meshes) - 1})
    j = json.dumps({'asset': {'version': '2.0', 'generator': 'HULLFALL drzewa.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': akc, 'bufferViews': widoki, 'buffers': [{'byteLength': len(dane)}]}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    p.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(dane)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(dane), 0x4E4942) + bytes(dane))


def model():
    buk = json.loads((KAT / 'drzewa-liscie.json').read_text(encoding='utf8')); S = czytaj_glb(KAT / 'drzewa-liscie.glb'); odm = []
    for o in buk['odmiany']: odm.append({**o, 'gatunek': 'buk'})
    for s in S.values(): l = s['COLOR_0'][:, 1] > .5; s['TEXCOORD_0'][l, 1] *= 2 / WIE          # kępy buka zajmują górne dwa rzędy
    for nazwa, gat, f in NOWE:
        wpis = {'nazwa': nazwa, 'gatunek': gat, 'lod': []}
        for lod in (0, 1):
            B = f(lod); P, N = np.array(B.P), norm(np.array(B.N)); w = f'drzewo__{nazwa}__lod{lod}'; obr = lambda X: np.stack([X[:, 0], X[:, 2], -X[:, 1]], 1)
            S[w] = {'POSITION': obr(P), 'NORMAL': obr(N), 'TEXCOORD_0': np.array(B.UV), 'COLOR_0': np.clip(np.array(B.K, float), 0, 1), 'I': np.array(B.I)}; wpis['lod'].append({'wezel': w, 'trojkaty': len(B.I) // 3, 'wierzcholki': len(P)})
            if lod == 0:
                lo, hi = P.min(0), P.max(0); sr = (lo + hi) / 2; sr[2] = hi[2] / 2; lisc = P[np.array(B.K)[:, 1] > .5]; c = lisc.mean(0); wpis.update(wysokosc=round(float(hi[2]), 3), promien=round(float(np.linalg.norm(P[:, :2], axis=1).max()), 3), srodekKorony=c.round(3).tolist(), promienKorony=np.percentile(np.abs(lisc - c), 97, axis=0).round(3).tolist(), srodekObrazka=sr.round(3).tolist(), bokObrazka=round(float(np.linalg.norm(P - sr, axis=1).max() * 2.04), 3))
        odm.append(wpis); print(nazwa, 'lod0', wpis['lod'][0]['trojkaty'], 'lod1', wpis['lod'][1]['trojkaty'], 'trójkątów, wysokość', wpis['wysokosc'], 'promień', wpis['promien'])
    zapisz_glb(KAT / 'miasto.glb', S)
    man = {**buk, 'umowa': 'drzewa-liscie-2', 'gatunek': 'miasto', 'zrodlo': buk['zrodlo'] + '; topola, świerk, sosna, krzew: scripts/blender/miasto-parki/drzewa.py', 'glb': 'miasto.glb', 'atlas': {'plik': 'miasto-liscie.png', 'szer': KAFEL * KOL, 'wys': KAFEL * WIE, 'kafle': KOL * WIE}, 'odmiany': odm,
           'impostory': {**buk['impostory'], 'plik': 'miasto-impostory.png', 'normalne': 'miasto-impostory-n.png', 'szer': AZYMUTY * KLATKA, 'wys': len(odm) * len(ELEWACJE) * KLATKA}}
    (KAT / 'miasto.json').write_text(json.dumps(man, ensure_ascii=False, indent=1), encoding='utf8')


# ── obrazki z daleka ───────────────────────────────────────────────────────────────────────────────────────────────
class Raster:
    """Programowy rysunek drzewa jak w grze: kartki z atlasu z wyciętą alfą i mipmapą, kora, ciemność wnętrza korony, bez światła."""
    def __init__(s):
        def mipy(a): a = np.dstack([lin(a[..., :3]) * a[..., 3:], a[..., 3]]); m = [a]; [m.append((lambda q: q.reshape(q.shape[0] // 2, 2, q.shape[1] // 2, 2, 4).mean((1, 3)))(m[-1])) for _ in range(6)]; return m
        s.lisc = mipy(czytaj(KAT / 'miasto-liscie.png')); k = czytaj(KAT / 'kora.png'); k[..., 3] = 1; s.kora = mipy(k)
    def rysuj(s, S, sr, bok, az, el, px=KLATKA * 4):
        P = S['POSITION']; P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1) - sr; N = S['NORMAL']; N = np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1); a, e = T2 * az / AZYMUTY, math.radians(el); k = A(math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)); pr = norm(np.cross(-k, A(0, 0, 1))); g = np.cross(pr, -k)
        X, Y, Z = (P @ pr / bok + .5) * px, (.5 - P @ g / bok) * px, P @ k; I = S['I'].reshape(-1, 3); UV, C = S['TEXCOORD_0'], S['COLOR_0']; kol = np.zeros((px, px, 3)); nor = np.zeros((px, px, 3)); gl = np.full((px, px), -1e9); al = np.zeros((px, px)); fn = norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])); boczne = np.clip((np.abs(fn @ k) - .14) / .28, 0, 1); boczne = boczne * boczne * (3 - 2 * boczne)
        for q, (i0, i1, i2) in enumerate(I):
            x0, x1, x2, y0, y1, y2 = X[i0], X[i1], X[i2], Y[i0], Y[i1], Y[i2]; D = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); lisc = C[i0, 1] > .5
            if abs(D) < .02 or (lisc and boczne[q] < .45): continue
            u0, u1, v0, v1 = max(0, int(min(x0, x1, x2))), min(px, int(max(x0, x1, x2)) + 2), max(0, int(min(y0, y1, y2))), min(px, int(max(y0, y1, y2)) + 2)
            if u1 <= u0 or v1 <= v0: continue
            xx, yy = np.meshgrid(np.arange(u0, u1) + .5, np.arange(v0, v1) + .5); a0 = ((y1 - y2) * (xx - x2) + (x2 - x1) * (yy - y2)) / D; a1 = ((y2 - y0) * (xx - x2) + (x0 - x2) * (yy - y2)) / D; a2 = 1 - a0 - a1; z = a0 * Z[i0] + a1 * Z[i1] + a2 * Z[i2]; m = (a0 >= -1e-6) & (a1 >= -1e-6) & (a2 >= -1e-6) & (z > gl[v0:v1, u0:u1])
            if not m.any(): continue
            w = np.stack([a0[m], a1[m], a2[m]], 1); uv = w @ UV[[i0, i1, i2]]; T = s.lisc if lisc else s.kora; R = T[0].shape[0]; d1, d2 = UV[i1] - UV[i0], UV[i2] - UV[i0]; mip = min(6, max(0, int(round(math.log2(max(1, math.sqrt(abs(d1[0] * d2[1] - d1[1] * d2[0]) * R * R / abs(D))))))))
            M = T[mip]; h, sz = M.shape[:2]; t = M[np.minimum(h - 1, (uv[:, 1] % 1 * h).astype(int)), np.minimum(sz - 1, (uv[:, 0] % 1 * sz).astype(int))]; ok = t[:, 3] * (1 + .22 * min(4, mip)) * (boczne[q] if lisc else 1) > .5
            if not ok.any(): continue
            r, c = np.nonzero(m); r, c = r[ok] + v0, c[ok] + u0; w = w[ok]; gl[r, c] = z[m][ok]; kol[r, c] = t[ok][:, :3] / np.maximum(t[ok][:, 3:], 1e-3) * (.5 + .5 * (w @ C[[i0, i1, i2], 0]))[:, None]; nor[r, c] = norm(w @ N[[i0, i1, i2]]); al[r, c] = 1
        f = px // KLATKA; sr_ = lambda q: q.reshape(KLATKA, f, KLATKA, f, -1).mean((1, 3)); alfa = sr_(al[..., None]); kol = sr_(kol * al[..., None]) / np.maximum(alfa, 1e-4); nor = norm(sr_(nor * al[..., None]) / np.maximum(alfa, 1e-4)); return np.dstack([srgb(kol), alfa]), np.dstack([nor * .5 + .5, alfa])


def obrazki():
    man = json.loads((KAT / 'miasto.json').read_text(encoding='utf8')); S = czytaj_glb(KAT / 'miasto.glb'); R = Raster(); imp = man['impostory']; B, BN = np.zeros((imp['wys'], imp['szer'], 4), np.float32), np.zeros((imp['wys'], imp['szer'], 4), np.float32)
    s, sn = czytaj(KAT / 'impostory.png'), czytaj(KAT / 'impostory-n.png'); B[:len(s)], BN[:len(sn)] = s, sn
    for i, o in enumerate(man['odmiany']):
        if o['gatunek'] == 'buk': continue
        t = time.time(); y = i * len(ELEWACJE)
        for e, el in enumerate(ELEWACJE):
            for a in range(AZYMUTY): k, n = R.rysuj(S[o['lod'][0]['wezel']], A(*o['srodekObrazka']), o['bokObrazka'], a, el); q = (slice((y + e) * KLATKA, (y + e + 1) * KLATKA), slice(a * KLATKA, (a + 1) * KLATKA)); B[q], BN[q] = k, n
        print('obrazki', o['nazwa'], '%.1f s' % (time.time() - t), flush=True)
    zapisz(KAT / 'miasto-impostory.png', pod_alfa(B)); zapisz(KAT / 'miasto-impostory-n.png', pod_alfa(BN))


def podglad():
    """Wszystkie odmiany obok siebie, z boku i z kamery budowniczego (46°), z prostym światłem. Zapis: `.tmp/modele-parki/drzewa.png`."""
    man = json.loads((KAT / 'miasto.json').read_text(encoding='utf8')); S = czytaj_glb(KAT / 'miasto.glb'); R = Raster(); wiersze = []; Ls = norm(A(.5, -.62, .62))
    for lod, el in ((0, 8), (0, 46), (1, 46)):
        w = []
        for o in man['odmiany']:
            bok = 19.0 if o['gatunek'] != 'krzew' else 4.2; sr = A(0, 0, bok * .46); k, n = R.rysuj(S[o['lod'][lod]['wezel']], sr, bok, 6.5, el, 768); N = n[..., :3] * 2 - 1; sw = .34 + .95 * np.clip(N @ Ls, 0, 1); barwa = lin(k[..., :3]) * A(.94, .92, 1.12) * sw[..., None] * 1.5; tlo = A(.18, .24, .30); w.append(srgb(barwa * k[..., 3:] + tlo * (1 - k[..., 3:])))
        wiersze.append(np.concatenate(w, 1))
    im = Image.fromarray((np.clip(np.concatenate(wiersze, 0), 0, 1) * 255).astype(np.uint8)); im = im.resize((im.width * 13 // 10, im.height * 13 // 10), Image.LANCZOS); im.save(OUT / 'drzewa.png'); print('podgląd', im.size)


if __name__ == '__main__':
    for z in sys.argv[1:] or ('atlas', 'model', 'obrazki', 'podglad'): t = time.time(); {'atlas': atlas, 'model': model, 'obrazki': obrazki, 'podglad': podglad}[z](); print(z, 'gotowe w %.1f s' % (time.time() - t), flush=True)
