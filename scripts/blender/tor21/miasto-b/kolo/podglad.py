# Zapis sceny dla podglad.mjs (obraz bez Blendera i bez karty). python podglad.py <kadr> [czesci=kolo,most] [poziom=0|1|2|auto] [t=12] [grunt=1]
# Wynik: .tmp/miasto-b/kolo/scena/<kadr>.{json,bin}; potem node podglad.mjs <kadr> [noc=1] [szer=1920] [zwrot=1]
import json
import sys
from pathlib import Path
import numpy as np
sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).resolve().parent))
import zestaw as Z                                                            # noqa: E402
from kolo_narzedzia import *                                                 # noqa: E402,F403
import uklad as U                                                             # noqa: E402

REPO = TU.parents[4]; WY = REPO / '.tmp/miasto-b/kolo/scena'
KOLO, PARK, PRZ = (10300, 1400), (17650, 1400), U.PRZYSTAN
def _gra(x): a = math.radians(22); return ((x - 3254, -2160, 1635 + 419), (x + 400, -2160 , 1635 + 419 - 3654 * math.sin(a)), 50)
KADRY = {
    'po_rampie': _gra(1500), 'kolo_6km': _gra(4300), '6_km_dalej': _gra(7500), 'zapadlisko': ((7500, -2150, -250), (10700, 1300, -820), 56), 'park': ((15560, 330, 600), (17850, 1470, 470), 60), 'park_3km': _gra(15200), 'park_6km': _gra(12200),
    'siodlo': ((8900, 1950, 420), (9330, 2830, 180), 55), 'siodlo2': ((10650, 850, 620), (11250, 0, 150), 60), 'obrecz': ((9650, 1300, 2060), (10300, 1400, 2350), 60), 'gondola': ((9860, 1180, 1990), (10180, 1330, 1985), 50), 'dol': ((9700, 700, -1150), (10350, 1500, -1330), 64), 'zdawka': ((9950, 2100, 60), (9480, 2600, -120), 60),
    'most': ((8900, 800, 330), (9900, 1130, 60), 58), 'most_wnetrze': ((8700, 335, 74), (9400, 800, 82), 62), 'most_spod': ((9200, 1500, -330), (10000, 1150, -90), 60), 'przystan': ((7350, -900, 420), (8002, -150, 60), 58), 'przystan_blisko': ((7760, -560, 95), (8040, -130, 90), 62), 'przystan_trzon': ((7000, -1100, -1300), (8002, -150, -1150), 72),
    'z_gory': ((6700, -5300, 11200), (11900, 3000, 0), 50), 'brama': ((17380, 260, 90), (17640, 590, 130), 60), 'sztorm': ((18900, 1250, 260), (18450, 1900, 160), 62), 'sztorm_dal': ((19700, 2300, 380), (18350, 1900, 150), 50), 'ryba': ((17000, 950, 190), (17350, 1250, 200), 62), 'harpun': ((16500, 900, 260), (17000, 1250, 330), 66),
    'bystrze': ((17150, 1950, 260), (17560, 2130, 140), 60), 'liliowiec': ((18150, 1350, 800), (18377, 1489, 790), 62), 'liliowiec_dol': ((18150, 1250, 90), (18377, 1489, 90), 66), 'ukwial': ((17120, 480, 190), (17360, 717, 190), 66), 'kolyska': ((16620, 1050, 170), (16920, 1349, 170), 62), 'sznur': ((17750, 160, 420), (17976, 454, 380), 72), 'aleja': ((17430, 610, 46), (17250, 780, 30), 66), 'wyspa': ((17150, 400, 260), (17480, 740, 20), 60), 'perly': ((18480, 1060, 80), (18363, 1182, 30), 60), 'wagon': None}


def siatka_gruntu(x0, x1, g0, g1, krok):
    X, G = np.meshgrid(np.arange(x0, x1 + 1, krok), np.arange(g0, g1 + 1, krok)); H = U.wysokosc(X, G); L = U.lad(X, G); zp = U.zapad(X, G); wz = H - 27; pk = U.park_lad(X, G)
    gl = np.clip(-L, 0, 900)[..., None]; woda = np.array((.05, .62, .66)) * np.exp(-gl / 160) + np.array((.008, .10, .20)) * (1 - np.exp(-gl / 160)); c = np.where((L > 0)[..., None], np.where((L < U.piasek(X, G))[..., None], (.72, .62, .45), np.where((wz > 6)[..., None], (.05, .10, .03), (.22, .21, .15))), woda); c = np.where((zp > 0)[..., None], np.where((H < -2000)[..., None], (.02, .022, .028), (.17, .12, .08)), c); kod = np.where((L <= 0) & (zp <= 0), .52, 0.); C = np.concatenate([c, kod[..., None]], -1)
    m = (G >= -979) & (U.obszar(X, G) | (zp > 0)); a, b, d, e = (lambda A: (A[:-1, :-1], A[:-1, 1:], A[1:, 1:], A[1:, :-1]))(np.stack([X, G, H], -1)); ok = m[:-1, :-1] & m[1:, 1:]; T = np.concatenate([np.stack([a, b, d], 2)[ok], np.stack([a, d, e], 2)[ok]]); K = np.concatenate([C[:-1, :-1][ok]] * 2); return gotowa((T, K), 30)


def zapisz(kadr, czesci=None, poziom='0', t=12.0, grunt=True, dodaj=None):
    kam = KADRY[kadr]; R = Z.rozstaw(); WY.mkdir(parents=True, exist_ok=True); s = [m for m in Z.MODULY if not czesci or m.removeprefix('kolo_') in czesci or any(k in czesci for k in _spis(m))]; C = Z.czesci(s); si, eg, bufor, od = [], [], [], 0; oko = np.array(kam[0])
    def siatka(q):
        nonlocal od
        A = np.concatenate([q['poz'], q['nor'], q['kol']], 1).astype('<f4'); bufor.append(A.tobytes()); si.append([od, len(A)]); od += len(A); return len(si) - 1
    try: import kolo_ruch as RU
    except ImportError: RU = None
    for k, c in C.items():
        if czesci and k not in czesci and not any(m.removeprefix('kolo_') in czesci for m in s if k in _spis(m)): continue
        r = R.get(k); r = np.zeros((0, 6)) if r is None else r; nr = {}
        if RU is not None: q = RU.w_chwili(k, t); r = r if q is None else q
        PR = c['opis'].get('progi') or (900 + 2 * float(np.linalg.norm(c['poziomy'][0]['poz'], axis=1).max()), 2400 + 5 * float(np.linalg.norm(c['poziomy'][0]['poz'], axis=1).max()))
        for e in r:
            if 'ruch' in c['opis'] and c['opis']['ruch'].get('rodzaj') == 'obreg': ok = e[2] > c['opis']['ruch'].get('powyzej', -1e9) and e[2] <= c['opis']['ruch'].get('ponizej', 1e9)
            else: ok = True
            if not ok: continue
            q = np.concatenate([c['poziomy'][0]['poz'][::29]]); pr = float(np.linalg.norm(q, axis=1).max()); d = max(0, np.linalg.norm(e[:3] - oko) - pr); lv = int(poziom) if poziom != 'auto' else (0 if d < PR[0] else 1 if d < PR[1] else 2)
            if lv not in nr: nr[lv] = siatka(c['poziomy'][lv])
            if len(e) == 12: M = e[:9].reshape(3, 3); p = e[9:]
            else: M = obrot_z(math.radians(e[3])) * e[4]; p = e[:3]
            eg.append([nr[lv], *M.ravel().tolist(), *p.tolist(), 0])
            for n, sz in [('s', c['szklo'])] * (c['szklo'] is not None) + [(f'e{i}', x['siatka']) for i, x in enumerate(c['ekrany'])]:
                if n not in nr: nr[n] = siatka(sz)
                eg.append([nr[n], *M.ravel().tolist(), *p.tolist(), 1 if n == 's' else 2])
    if grunt and any(k in C for k in ('aleja_parku', 'liliowiec')):                      # wyspy i aleja świetlna gęściej, zastępczo
        P_ = siatka_gruntu(PARK[0] - 1050, PARK[0] + 1050, PARK[1] - 1050, PARK[1] + 1050, 10); P_['poz'][:, 2] += .05; eg.append([siatka(P_), 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0]); from kolo_wyspy import odcinki, bieg
        F_ = Siatka()
        for a, b in odcinki(U.PARK['r'], 40): k_ = np.linspace(a, b, max(3, int((b - a) * 1.2))); P2 = np.stack([bieg(U.PARK['r'] + d, k_, 24.55) + (*PARK, 0) for d in np.linspace(-26, 26, 5)], 1); c_ = np.where(((np.arange(len(k_) - 1)[:, None] + np.arange(4)) % 3 == 0)[..., None], np.array((.55, .20, .42, .81)), np.array((.05, .05, .07, .0))); F_.czworokaty(np.stack([P2[:-1, :-1], P2[:-1, 1:], P2[1:, 1:], P2[1:, :-1]], 2).reshape(-1, 4, 3)[:, ::-1], c_.reshape(-1, 4)) if len(k_) > 2 else None
        eg.append([siatka(gotowa(F_)), 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0])
    if grunt:
        for k, c in C.items():                                                            # drzewa zastępczo: pień i dwa stożki
            D = c['opis'].get('drzewa')
            if D is None or k not in R: continue
            r = R[k][0]; D = D[np.linalg.norm(D[:, :3] + r[:3] - oko, axis=1) < 1500]; Q = Siatka(1); m = np.tile([.055, .115, .028, 0], (len(D), 1)); m[:, :3] *= D[:, 7:10]
            if len(D): Q.prety(D[:, :3], D[:, :3] + np.outer(D[:, 3], [0, 0, .75]), D[:, 3] * .02, (.17, .125, .08, 0), 3); Q.kepy(D[:, :3] + np.outer(D[:, 3], [0, 0, .55]), D[:, 4] * .9, m, .9); eg.append([siatka(gotowa(Q)), 1, 0, 0, 0, 1, 0, 0, 0, 1, *r[:3].tolist(), 0])
    if grunt:
        cx = kam[0][0] + (kam[1][0] - kam[0][0]) * .5; a = (max(-900, kam[0][0] - 200), min(37000, kam[0][0] + 16000)) if kam[0][1] < -1500 else (cx - 3500, cx + 5000)
        for x0, x1, g0, g1, kr in ((a[0], a[1], -979, 9000, 60 if kam[0][1] < -1500 else 40),): eg.append([siatka(siatka_gruntu(x0, x1, g0, g1, kr)), 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0])
        Q = Siatka(); Q.pudla([(cx, -2160, -2595)], (40000, 2300, 20), (.05, .055, .065, 0)); Q.pudla([(3000 - 900, -400, -2000)], (7000, 780, 2020), KREM); Q.pudla([(24000, -400, -2000)], (20800, 780, 2020), KREM); eg.append([siatka(gotowa(Q)), 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0])
    (WY / f'{kadr}.bin').write_bytes(b''.join(bufor)); (WY / f'{kadr}.json').write_text(json.dumps(dict(siatki=si, egz=eg, kamera=dict(oko=[float(q) for q in kam[0]], cel=[float(q) for q in kam[1]], fov=kam[2])))); print(kadr, len(eg), 'egzemplarzy', od // 3, 'trójkątów w siatkach')


_S = {}
def _spis(m):
    if m not in _S: _S[m] = list(sys.modules[m].rozstaw() if m in sys.modules else __import__(m).rozstaw())
    return _S[m]


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); A = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
    if 'moj' in A: n, a, b, f = A['moj'].split(':'); KADRY[n] = (tuple(map(float, a.split(','))), tuple(map(float, b.split(','))), float(f)); sys.argv.append(n)
    for k in [a for a in sys.argv[1:] if '=' not in a]: zapisz(k, A['czesci'].split(',') if 'czesci' in A else None, A.get('poziom', '0'), float(A.get('t', 12)), A.get('grunt', '1') != '0')
