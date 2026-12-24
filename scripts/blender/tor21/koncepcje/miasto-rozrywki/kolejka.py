# MIASTO ROZRYWKI · wielka kolejka „GOLFSZTROM”: jedna linia przez cały ośrodek, od „Manty” po koniec Złotego Brzegu i z powrotem. Czysty numpy.
#   python kolejka.py            raport: sceny, prędkości, przeciążenia, przekroczenia
#   python kolejka.py podpory    miejsca masztów (przed Blenderem, po każdej zmianie trasy albo miasta)
# Krzywa to tor głowy pasażera; szyny leżą 12 m niżej, spód belki 36 m niżej (WYM). Osie x, g, h jak w uklad.py.
# Każdy łuk ma prędkość policzoną z energii (opór, tarcie, napęd magnetyczny w STREFACH), a przechył dobrany do odczuwanej siły (tor_kolejki.py).
import math
import sys
from functools import lru_cache
from pathlib import Path
import numpy as np
sys.dont_write_bytecode = True
if str(Path(__file__).resolve().parent) not in sys.path: sys.path.insert(0, str(Path(__file__).resolve().parent))
import uklad as U                                                            # noqa: E402
from tor_kolejki import Tor, petla_z_morza, gladko, G                        # noqa: E402

WYM = dict(szyna=-12.0, rozstaw=26.0, grzbiet=-27.0, skrajnia_bok=21.0, skrajnia_dol=-38.0, skrajnia_gora=16.0)       # metry w ramie toru
SKLAD = dict(wagonow=10, wagon=22.0, przerwa=5.0, szer=27.0, wys=20.0, miejsc=128); DL_SKLADU = SKLAD['wagonow'] * (SKLAD['wagon'] + SKLAD['przerwa']) - SKLAD['przerwa']
GRANICE = dict(pion=(-1.2, 5.0), bok=1.5)
KURS_PETLI = -58.0                                   # płaszczyzna pętli stoi w poprzek spojrzenia z kanału, więc widać pełne koło
rad = math.radians


def lok(s, kurs, Q):
    """Punkty lokalne (wzdłuż kursu, w prawo, w górę) → plan (x, g, h)."""
    c, q = math.cos(rad(kurs)), math.sin(rad(kurs)); Q = np.atleast_2d(np.asarray(Q, float)); return np.stack([s[0] + Q[:, 0] * c - Q[:, 1] * q, s[1] + Q[:, 0] * q + Q[:, 1] * c, s[2] + Q[:, 2]], 1)


def punkty():
    W = []
    def p(x, g, h, sig=60.0, zn=None): W.append((float(x), float(g), float(h), float(sig), zn))
    # 0. Dworzec „Muszla” na wodzie między wyspą Manty a Redą
    d0, kd = (3860., 1960., 36.), 206.0
    for s, zn in ((0, 'peron0'), (150, None), (300, 'peron1'), (450, None), (600, 'odjazd')): p(*lok(d0, kd, [(s, 0, 0)])[0], 5, zn)
    # 1. Wspinaczka i szpilka: niższa od Koła, z boku kadru
    p(*lok(d0, kd, [(790, 0, 95)])[0], 20, 'wsp'); p(2830, 1470, 520, 40); p(2560, 1300, 960, 40, 'gora0'); p(2330, 1010, 1190, 40, 'szczyt'); p(2400, 680, 1130, 50); p(2760, 640, 740, 60)
    # 2. Pierwszy spadek między terminalem a „Łodzikiem”, wyrzutnia tuż nad wodą, „Grzbiet” nad koroną zapory: lot swobodny w łuku wpisanym w obręcz Koła
    p(3560, 850, 92, 25, 'dno1'); p(3950, 960, 80, 12, 'wyrz0'); p(4350, 1015, 86, 15, 'wyrz1'); p(5450, 1050, 800, 60); p(6350, 1100, 1235, 40, 'grzbiet'); p(7250, 1230, 790, 70)
    # 3. Zapadlisko: przez dolny łuk Koła, pod Mostem Złudzeń, prosto w Kurtynę
    p(8000, 1430, 0, 70); p(8850, 1700, -590, 35, 'dno2'); p(9909, 1975, -580, 18, 'kolo'); p(11000, 1890, -470, 40); p(11800, 1770, -345, 22); p(12440, 1688, -325, 10, 'kurtyna')
    # 4. Za wodą: tunel pod laguną, „Zaułek Pod Falą”, wylot z leja wprost w pętlę
    p(13300, 1660, -640, 80); p(14300, 1800, -1130, 50, 'zaulek'); p(15300, 2030, -1190, 60, 'zaulek1'); p(16350, 2230, -980, 90)
    s0 = (*U.LEJ['s'], 0.); X, Z, f0, f1 = petla_z_morza(172., rad(58), 14., 1015., 112.); d = np.concatenate([[0], np.hypot(np.diff(X), np.diff(Z)).cumsum()]); p(*lok(s0, KURS_PETLI, [(-370, 0, -470)])[0], 40)
    for j, q in enumerate(np.linspace(0, d[-1], 17)): p(*lok(s0, KURS_PETLI, [(np.interp(q, d, X), 130 * gladko(.2, .95, q / d[-1]), np.interp(q, d, Z))])[0], 18, {0: 'lej', 8: 'petla', 16: 'petla1'}.get(j))
    # 5. Cieśnina między wyspami parku, wyrzutnia wzdłuż plaży, „Tęcza” nad mariną
    p(18420, 730, 66, 30, 'brama'); p(19000, 735, 74, 12, 'wyrz2'); p(19700, 775, 74, 10); p(20300, 775, 78, 12, 'wyrz3'); p(21150, 735, 470, 60); p(21950, 640, 840, 40, 'tecza'); p(22720, 560, 500, 60); p(23380, 520, 104, 25, 'dno3')
    # 6. Przez szczelinę między liśćmi „Wachlarza”
    k = rad(-58.); wx, wg = U.WACHLARZ; szcz = (wx + 230 * math.cos(k), wg + 230 * math.sin(k), 1125.)                   # między czwartym a piątym liściem, licząc od kanału, jest tu 100 m prześwitu
    for a, h, sg, zn in ((-330, -75, 25, None), (0, 0, 7, 'wachlarz'), (330, -75, 25, None)): p(*lok(szcz, 32., [(a, 0, h)])[0], sg, zn)
    p(26260, 1720, 400, 80)
    # 7. Złoty Brzeg: wyrzutnia, fala, wielka pochylona podkowa na końcu ośrodka
    p(27120, 1790, 92, 15, 'wyrz4'); p(27700, 1600, 86, 12); p(28300, 1370, 78, 15, 'wyrz5'); p(29900, 930, 720, 50, 'fala'); p(31150, 800, 96, 30, 'dno4'); p(32450, 860, 470, 70); p(33550, 1500, 900, 60); p(33900, 2450, 1010, 50, 'podkowa'); p(33300, 3350, 760, 70); p(32200, 3850, 330, 70); p(31100, 4060, 88, 30, 'nawrot1')
    # 8. Powrót pod wzgórzami: same garby, nigdzie prostej
    p(30050, 4400, 460, 60); p(28900, 4930, 90, 30); p(27750, 5000, 470, 60); p(26600, 4860, 88, 30); p(25500, 4680, 400, 60); p(24400, 4620, 86, 30); p(23450, 4560, 330, 60); p(22560, 4440, 100, 25, 'wsp2'); p(21850, 4650, 300, 40)
    # 9. Druga wspinaczka przez dżunglę, nawrót nad hotelem „Grot i Fok”
    p(21250, 5250, 610, 60); p(20600, 6300, 930, 50, 'gora2'); p(19950, 7350, 1120, 50); p(19150, 7600, 1140, 50, 'szczyt2'); p(18640, 7000, 1010, 60)
    # 10. „Naszyjnik”: fale nad wodą między czubkami liści palmy a falochronem
    for f, h, sg, zn in ((-13, 760, 60, 'naszyjnik0'), (-31, 330, 50, None), (-48, 560, 50, None), (-65, 570, 40, None), (-83, 170, 40, None), (-101, 400, 50, None), (-118, 250, 60, 'naszyjnik1')): a = rad(U.OS + f); p(U.PALMA[0] + 2720 * math.cos(a), U.PALMA[1] + 2720 * math.sin(a), h, sg, zn)
    # 11. Skok nad pniem, laguna i lądowanie na wodzie
    p(14600, 2760, 330, 80); p(13250, 3380, 560, 45, 'pien'); p(12000, 4180, 300, 80); p(10900, 4650, 70, 30); p(9500, 4980, 340, 60); p(8150, 4880, 72, 30); p(6750, 4850, 270, 60); p(5450, 4850, 76, 30); p(4660, 4420, 78, 30); p(4380, 3960, 62, 12); p(4240, 3560, 39, 12, 'plusk'); p(4190, 3000, 32, 8); p(4130, 2450, 34, 10); p(4010, 2110, 36, 8)
    return W


# Napęd magnetyczny i hamulce: (od, do, prędkość docelowa, największe przyspieszenie [m/s²]). Poza nimi skład jedzie sam z siebie.
STREFY = [('plusk', 'peron0', 14, 7.0), ('peron0', 'odjazd', 14, 3.0), ('odjazd', 'gora0', 66, 8.0), ('gora0', 'szczyt', 62, 4.0), ('wyrz0', 'wyrz1', 178, 9.0), ('kurtyna', 'zaulek', 226, 6.0), ('wyrz2', 'wyrz3', 167, 8.0), ('wyrz4', 'wyrz5', 162, 8.0), ('wsp2', 'gora2', 74, 7.0)]


@lru_cache(None)
def tor(n_iter=30): return Tor(punkty(), STREFY, DL_SKLADU, petle=(('lej', 'petla1'),), n_iter=n_iter)


def ramka(s):
    """Rama toru w metrach drogi s (liczba albo tablica): położenie, kierunek jazdy, w prawo, w górę."""
    T = tor(); a = np.asarray(s, float) / T.krok; i = np.floor(a).astype(int); f = (a - i)[..., None]; n = len(T.P); W = []
    for q in (T.P, T.T, T.R, T.U): v = q[i % n] * (1 - f) + q[(i + 1) % n] * f; W.append(v if q is T.P else v / np.linalg.norm(v, axis=-1, keepdims=True))
    return tuple(W)


def s_zn(z): T = tor(); return float(T.sw[T.zn[z]])


# ── Ruch: składy jadą jeden za drugim w równych odstępach czasu; na dworcu każdy stoi POSTOJ s przy jednym z czterech peronów ──
SKLADOW, POSTOJ = 26, 90.0
def czas_obiegu(): return tor().czas + POSTOJ
def peron(t, nr=0):
    """Tor na dworcu (0 … 3): kolejno według przyjazdów. Stały przydział „nr mod 4” zderzałby składy przy liczbie niepodzielnej przez 4: ten sam tor co 68 s, a postój trwa 90 s. Numer zmienia się w połowie okrążenia."""
    ob = czas_obiegu(); return ((np.floor((np.asarray(t, float) + nr * ob / SKLADOW) / ob + .5) * SKLADOW).astype(int) - nr) % 4
def polozenie(t, nr=0):
    """Droga s środka składu nr w chwili t [s] (okresowo). Postój liczy się na peronie 1."""
    T = tor(); ob = czas_obiegu(); u = (np.asarray(t, float) + nr * ob / SKLADOW) % ob; t0 = float(np.interp(s_zn('peron1'), T.s, T.t)); j = np.where(u < t0, u, np.where(u < t0 + POSTOJ, t0, u - POSTOJ)); return np.interp(j, np.append(T.t, T.czas), np.append(T.s, T.L))


# ═══ Łuki, tunel, podpory ══════════════════════════════════════════════════════════════════════════════════════════════
def luki():
    """Łuki, które niosą się same: (nazwa, od, do, największe pogrubienie stępki [m]). Mają kształt lotu swobodnego, więc belka jest w nich ściskana, a nie zginana."""
    z = s_zn; return [('szpilka', z('wsp') + 150, z('dno1') - 260, 34.0), ('Grzbiet', z('wyrz1') + 120, z('dno2') - 1100, 48.0), ('pętla', z('lej') + 60, z('petla1') - 40, 20.0), ('Tęcza', z('wyrz3') + 120, z('dno3') - 200, 42.0), ('Wachlarz, wjazd', z('dno3') + 200, z('wachlarz') - 190, 30.0), ('Wachlarz, zjazd', z('wachlarz') + 190, z('wyrz4') - 420, 30.0), ('fala', z('wyrz5') + 120, z('dno4') - 260, 36.0), ('podkowa', z('dno4') + 260, z('nawrot1') - 380, 34.0)]


def sierp(s):
    """Pogrubienie stępki w metrze toru s: najgrubiej pośrodku łuku, zero na końcach."""
    s = np.asarray(s, float); w = np.zeros(s.shape)
    for _, a, c, g in luki(): q = np.clip((s - a) / (c - a), 0, 1); w = np.maximum(w, g * np.sin(math.pi * q) ** .7 * ((s > a) & (s < c)))
    return w


def tunel(): return s_zn('kurtyna') - 60, s_zn('lej') - 10
def szyb_okretow(x, g, h): return (np.abs(np.asarray(x) - 9900) < 1500) & (np.asarray(g) < 1380) & (np.asarray(h) < 26) & (np.asarray(h) > -1900)      # wolny szyb w Zapadlisku: 3,0 × 2,0 km, otwarty na kanał


def _zakazane(x, g):
    """Miejsca bez stóp masztów: Redy, Zapadlisko poza ścianami, most, pomosty mariny, lej, przerwy falochronu palmy, środek wysp parku."""
    x, g = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(g, float)); z = U.zapad(x, g) > -8
    for (a, b), ra, rb in U.REDY: z |= ((x - a) / (ra + 60)) ** 2 + ((g - b) / (rb + 60)) ** 2 < 1
    m = U.MARINA; z |= (g > m['g'][0] - 60) & (g < m['g'][1] + 60) & (np.abs(x[:, None] - np.array(U.POMOSTY)[None]).min(1) < 330); z |= U.w_leju(x, g, 60) | (g < 60); u, v = U.w_osi(x, g); f = np.degrees(np.arctan2(v, u)); r = np.hypot(u, v); z |= (np.abs(r - U.R_FALOCHRONU) < 420) & (np.abs(np.abs(f) - 66.5) < 6)
    return z


def _maszt_wolny(gl, st, r):
    """Czy między głową a stopą nic nie stoi i czy maszt nie wchodzi w trasę statków."""
    import miasto_numpy as M
    p = M.klocki()['p']; global _SX
    if '_SX' not in globals(): _SX = np.argsort(p[:, 0])
    X = p[_SX, 0]; lo, hi = np.minimum(gl, st) - r, np.maximum(gl, st) + r; i, j = np.searchsorted(X, (lo[0], hi[0])); q = p[_SX[i:j]]; q = q[(q[:, 1] > lo[1]) & (q[:, 1] < hi[1]) & (q[:, 2] > st[2] + 3) & (q[:, 2] < gl[2] - 45)]
    if len(q):
        t = np.clip((q[:, 2] - st[2]) / max(gl[2] - st[2], 1), 0, 1); e = np.where(t < .6, t * .15, .1 + (t - .6) * 2.25) ; c = st[:2] + (gl[:2] - st[:2]) * e[:, None]
        if (np.hypot(q[:, 0] - c[:, 0], q[:, 1] - c[:, 1]) < r).any(): return False
    for _, Q, sz, wy in U.trasy():
        t = (Q[:, 2] + wy - st[2]) / max(gl[2] - st[2], 1); m = (Q[:, 2] - wy < gl[2] + 20)
        if (m & (np.hypot(Q[:, 0] - (st[0] + gl[0]) / 2, Q[:, 1] - (st[1] + gl[1]) / 2) < sz + r + np.hypot(*(gl - st)[:2]) / 2)).any(): return False
    return True


@lru_cache(None)
def podpory():
    """Podpory z pamięci na dysku. Liczy je zwykły Python (`python kolejka.py podpory`), bo szukanie wolnych miejsc potrzebuje punktów całego miasta (miasto_numpy), a tych Blender nie zbuduje."""
    import hashlib, json
    import miasto_numpy as M
    p = M.ROB / f'podpory-{hashlib.sha1(b"".join((Path(__file__).resolve().parent / n).read_bytes() for n in ("kolejka.py", "tor_kolejki.py")) + M.SKROT.encode()).hexdigest()[:8]}.json'; wek = ('gl', 'st', 'bok', 'gora')
    if not p.exists():
        if 'bpy' in sys.modules and hasattr(sys.modules['bpy'], 'app') and isinstance(getattr(sys.modules['bpy'].app, 'version', None), tuple): raise SystemExit('Brak podpór kolejki: najpierw `python kolejka.py podpory`')
        W = _szukaj_podpor(); [q.unlink() for q in M.ROB.glob('podpory-*.json')]; p.write_text(json.dumps([{k: (np.round(v, 4).tolist() if k in wek + ('ramiona',) else v) for k, v in q.items()} for q in W], ensure_ascii=False), encoding='utf-8')
    return [{k: (np.array(v, float) if k in wek + ('ramiona',) else v) for k, v in q.items()} for q in json.loads(p.read_text(encoding='utf-8'))]


def _szukaj_podpor():
    """Rzadkie podpory: lista dict(rodzaj, s, gl — punkt pod stępką, st — stopa, r — promień u dołu, bok, gora). Rodzaje: „maszt” (jeden, wygięty), „para” (dwa ramiona przy wysokim torze),
    „palec” (trzyma pętlę z zewnątrz w jej płaszczyźnie), „wspornik” (ze ściany Zapadliska)."""
    import mapy
    T = tor(); L = T.L; z = s_zn; lu = luki(); t0, t1 = tunel(); W = []; grunt = lambda x, g: float(mapy.czytaj('H', np.array([x]), np.array([g]), False)[0]); woda = lambda x, g: float(mapy.czytaj('L', np.array([x]), np.array([g]))[0]) < 0
    def stawiaj(s, rodzaj, dod=()):
        for ds in (0, 40, -40, 80, -80, 120, -120, 160, 200, 240):
            P, T_, R, U_ = ramka(s + ds)
            if U_[2] < .25 or any(abs((s + ds - q['s'] + L / 2) % L - L / 2) < 300 for q in W): continue
            gl = P - U_ * 36; h0 = grunt(gl[0], gl[1]); d = gl[2] - h0
            if d < 16: return None
            lat = np.array([R[0], R[1], 0.]); lat /= np.linalg.norm(lat) + 1e-9; pary = rodzaj == 'para' or d > 330
            for roz in ((.15 * d + 40,) if pary else (24 + .10 * d, 60 + .12 * d)):
                for strony in (((-1, 1),) if pary else ((-1,), (1,))):
                    st = [np.array([gl[0] + q * roz * lat[0], gl[1] + q * roz * lat[1], 0.]) for q in strony]; st = [np.array([a[0], a[1], grunt(a[0], a[1])]) for a in st]; r0 = 6.0 + .0145 * d
                    if any(bool(_zakazane(a[0], a[1])[0]) or a[2] > gl[2] - 30 or not _maszt_wolny(gl, a, r0 * 2.5 + 14) for a in st): continue
                    for a in st: W.append(dict(rodzaj='para' if pary else 'maszt', s=float((s + ds) % L), gl=gl, st=a, r=r0, bok=R, gora=U_, woda=woda(a[0], a[1])))
                    return s + ds
        return None
    s = z('odjazd') + 330
    while s < L:
        w_luku = [(n, a, c) for n, a, c, _ in lu if a - 20 < s < c + 20]
        if w_luku: s = w_luku[0][2] + 30; continue
        if t0 - 2600 < s < t1 + 150: s = t1 + 160 if s > t0 - 2600 else s; continue
        if s > z('plusk') - 420: break
        q = stawiaj(s, 'maszt'); P = ramka(s)[0]; d = P[2] - 36 - grunt(P[0], P[1]); s = (q if q is not None else s) + float(np.clip(430 + .75 * d, 460, 860)) * (1 if q is not None else .35)
    for n, a, c, _ in lu:                                                                     # nasady łuków i maszty tam, gdzie łuk skręca w planie
        if n == 'pętla': continue
        for f in dict(szpilka=(.0, .40, .62, 1.0), podkowa=(.0, .22, .42, .60, .80, 1.0), Grzbiet=(.0,)).get(n, (.0, 1.0)): stawiaj(a + (c - a) * f, 'maszt')
    # Zapadlisko: wsporniki ze ścian, zawsze od strony najbliższej wyższej ściany.
    for s in np.arange(z('dno2') - 500, t0 - 300, 640.0):
        P, T_, R, U_ = ramka(s); gl = P - U_ * 36; q = float(U.zapad_q(gl[0], gl[1])); k = math.atan2((gl[1] - U.ZAPAD['g']) / U.ZAPAD['b'], (gl[0] - U.ZAPAD['x']) / U.ZAPAD['a']); gorne = [(p, h) for p, h in U.PIETRA if p > q]; u, _ = U.w_osi(gl[0], gl[1], U.KOLO['s'])
        if not gorne or abs(u) < 420: continue
        p = min(gorne)[0]; x, g = U.punkt_zapadu(p + .003, k); kraw = U.H_BULWARU if p == 1.0 else [h for r_, h in U.PIETRA if r_ > p][-1]
        if math.hypot(x - gl[0], g - gl[1]) < 620: W.append(dict(rodzaj='wspornik', s=float(s), gl=gl, st=np.array([x, g, min(kraw, gl[2] + 60) - 190.0]), r=13.0, bok=R, gora=U_, woda=False))
    # Pętla: dwa palce w jej płaszczyźnie, z zewnątrz; przez środek nic nie idzie, żeby nie udawała koła widokowego.
    s = np.arange(z('lej') + 120, z('petla1') - 60, 6.0); P, _, _, U_ = ramka(s); e = np.array([math.cos(rad(KURS_PETLI)), math.sin(rad(KURS_PETLI)), 0.]); a = (P - P[0]) @ e; H = P[:, 2].max()
    for zn in (-1, 1):
        m = a * zn > (a * zn).max() - 260; j = np.nonzero(m)[0]; gl_ = [j[np.argmin(np.abs(P[j, 2] - f * H))] for f in (.40, .56, .70)]; i = gl_[2]; kon = P[i] - U_[i] * (42 + float(sierp(s[i]))); st = P[gl_[0]] + e * zn * 250; st = np.array([st[0], st[1], grunt(st[0], st[1])]); W.append(dict(rodzaj='palec', s=float(s[i]), gl=kon, st=st, r=17.0, bok=np.cross(e, [0, 0, 1.]), gora=U_[i], woda=woda(st[0], st[1]), ramiona=[P[q] - U_[q] * (32 + float(sierp(s[q]))) for q in gl_]))
    return W


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    if 'podpory' in sys.argv: print('podpór:', len(podpory()))
    else: tor().raport()
