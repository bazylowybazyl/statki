# BUDYNKI MIASTA B · wypiek: generator → naprawa ścian → poziomy 1 i 2 → wypiek/<id>.npz (układ stylu, +Y lico; obraca go dopiero zestaw.py).
#   python wypiek.py                      — wszystko, czego brakuje albo co się zmieniło
#   python wypiek.py wir fala_0 wydma     — wybrane id albo przedrostki;   swieze=1 — bez sprawdzania odcisku;   watki=3
# Pozycje 16 bitów na wymiar modelu, normalne 8 bitów, barwa z palety. Bez Blendera; poziomy liczy node (poziomy.mjs).
import hashlib
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent
KAT = TU / 'wypiek'
D, P = 'dominanta', 'powtarzalny'
# id: (moduł, parametry, rodzaj, budżet, najniższy kierunek oka przy szukaniu ścian tyłem)
LISTA = {
    'manta': ('terminal_manta', dict(statki=False), D, 60000, .03), 'lodzik': ('lodzik', {}, D, 60000, .0), 'wir': ('wir', {}, D, 60000, .0), 'meduza': ('meduza', {}, D, 60000, .0), 'wachlarz': ('wachlarz', {}, D, 60000, .03),
    'grzywacz': ('grzywacz', {}, D, 60000, .0), 'zagiel': ('hotel_zagiel', {}, D, 60000, .0), 'cien': ('wieza_cien', dict(teren='dol'), D, 60000, -.25), 'perla': ('hotel_perla', {}, D, 60000, .03), 'bukszpryt': ('bukszpryt', {}, D, 60000, .0), 'oko': ('oko', dict(statki=False), D, 60000, .0), 'stepka': ('klub_stepka', {}, D, 60000, .0),
    'kaskada': ('hotel_kaskada', {}, D, 62000, .0), **{f'fala_{i}': ('fala', dict(odmiana=i), P, 12000, .03) for i in range(4)}, **{f'lisc_{i}': ('willa_lisc', dict(odmiana=i % 3, **(dict(teren='ogrod') if i > 2 else {})), P, 3000, .03) for i in range(6)},      # 3…5: ta sama willa bez pomostu, na tarasach wysokich liści
    **{f'krople_{i}': ('krople', dict(odmiana=i), P, 6000, .03) for i in range(2)},
    **{f'podszewka_{i}': ('dolne_podszewka', dict(odmiana=i), P, 12000, -.2) for i in range(4)}, **{f'siec_{i}': ('targ_siec', dict(odmiana=i), P, 12000, .03) for i in range(3)}, **{f'skrytka_{i}': ('magazyn_skrytka', dict(odmiana=i), P, 12000, .03) for i in range(3)},
    **{f'wydma_{i}': ('wydma', dict(odmiana=i), P, 12000, .03) for i in range(3)}, **{f'posesja_{i}': ('posesja', dict(odmiana=i), P, 12000, .03) for i in range(3)}, **{f'polka_{i}': ('polka', dict(odmiana=i), P, 30000, -.35) for i in range(2)},
    'pomost_mariny': ('marina_zero', {}, P, 14500, .0), **{f'palec_mariny_{i}': ('marina_zero', dict(rodzaj='palec', odmiana=i), P, 12000, .0) for i in range(3)}, **{f'grobla_{i}': ('grobla', dict(odmiana=i), P, 14000, .03) for i in range(2)},
}
CEL2 = dict(grobla=520, palec_mariny=320, pomost_mariny=900, lisc=90, krople=200, siec=320)      # rzeczy długie i ażurowe: 1% to za mało, żeby zostały sobą, a sztuk jest niewiele
# Zapas: modele gotowe, ale w mieście stawia swoje część „Zapadlisko” (pierzeje, skupiska) i „Koło” (pawilon). Wypiek tylko na żądanie.
ZAPAS = {**{f'pierzeja_{r}_{i}': ('pierzeja', dict(rodzaj=r, odmiana=i), P, 8500, .03) for r in ('sierp', 'srodek') for i in range(3)}, **{f'skupisko_{i}': ('skupisko', dict(odmiana=i), P, 8000, .03) for i in range(4)}, 'pawilon': ('pawilon', {}, P, 1500, .03)}


def odcisk(id_):
    """Skrót wszystkiego, od czego zależy wypiek: moduł, wspólne pliki stylu, narzędzia."""
    import odlew
    m, par, *r = {**LISTA, **ZAPAS}[id_]; S = odlew.STYL; pliki = [S / 'elementy.py', S / 'hotele/hotele_wspolne.py', S / 'kasyna/kasyno_czesci.py', S / 'nabrzeze/nab.py', S / 'polswiatek/dol_narz.py', S / 'nabrzeze/palec_mariny.py', *(TU / q for q in ('odlew.py', 'naprawa.py', 'poziomy.py', 'poziomy.mjs', 'poziomy_reczne.py'))]; pliki += [q for k in (S / 'kasyna', S / 'hotele', S / 'nabrzeze', S / 'polswiatek', TU / 'nowe') for q in [k / f'{m}.py'] if q.exists()] + ([S / 'hotele/willa_lisc.py'] if m == 'posesja' else [])
    zr = Path(__file__).read_text(encoding='utf-8'); wlasne = zr[zr.index('CEL2 = '):zr.index('# Zapas: modele')] + zr[zr.index('# ── Kody wody i ludzie'):zr.index('def main()')]
    return hashlib.sha1(wlasne.encode() + b''.join(p.read_bytes().replace(b'\r\n', b'\n') for p in pliki) + repr((par, r)).encode()).hexdigest()[:16]


# ── Kody wody i ludzie (kontrakt w grze): baseny 0,52; krawędzie przelewowe i strugi 0,88 ──
def kody_wody(S, E, H):
    k = S['kol']; n = np.abs(S['nor'][:, 2]); jest = lambda m: (np.abs(k - np.array(E.K(m), 'f4')) < .004).all(1)
    for m in (E.BASEN, E.BASEN_C, H.TON): k[jest(m), 3] = .52
    for m in (E.PRZELEW, H.STRUGA): k[jest(m), 3] = .88
    p = jest(H.PIANA) & (n < .75); k[p, 3] = .88


def bez_ludzi(E):
    """Sylwetki z graniastosłupów są dla obrazów projektu. W grze po tych samych posadzkach chodzą prawdziwi ludzie (`ludzieNaTarasach`), a klocki obok nich wyglądały jak skrzynki."""
    E.ludzie = lambda *a, **k: None


def odcedz(S, E, id_):
    """Barwy zależne od miejsca w mieście, przyjęte w projekcie (miasto-rozrywki/wzory.py)."""
    c = S['kol']
    if id_.startswith('siec'): m = c[:, 3] < .3; sz = c[m, :3].mean(1, keepdims=True); c[m, :3] = (c[m, :3] * .55 + sz * .45) * (.62, .50, .42)      # targ na dnie: spłowiałe płachty


def ociepl(k):
    """Podszewka na dwóch górnych murach: neony stają się złotem, beton jaśnieje."""
    c = k.copy(); m = (c[:, 3] > .78) & ((c[:, 2] > c[:, 1] * 1.15) | (c[:, 1] > c[:, 0] * 1.3)); c[m] = (.80, .46, .18, .81); b = c[:, 3] < .3; c[b, :3] = c[b, :3] * .4 + np.array((.36, .31, .235)) * .75; return c


def ujmij(W, nazwa, S, uv=None):
    """Siatka w oszczędnym zapisie. Trójkąty zerowe odpadają (po zaokrągleniu do 1/65535 wymiaru)."""
    p, n, k = S['poz'], S['nor'], S['kol']; lo = p.min(0); sk = float(max(np.ptp(p, axis=0).max(), 1e-3)) / 65535; q = np.clip(np.round((p - lo) / sk), 0, 65535).astype(np.uint16); t = (q.astype(float) * sk).reshape(-1, 3, 3); ok = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) > 2e-3; ok = np.repeat(ok, 3); q, n, k = q[ok], n[ok], k[ok]
    pal, i = np.unique(np.round(k * 2000).astype(np.int32), axis=0, return_inverse=True); W[nazwa + '.p'] = q; W[nazwa + '.o'] = np.array([*lo, sk], 'f8'); W[nazwa + '.n'] = np.clip(np.round(n * 127), -127, 127).astype(np.int8); W[nazwa + '.i'] = i.reshape(-1).astype(np.uint16); W[nazwa + '.k'] = (pal / 2000).astype('f4')
    if uv is not None: W[nazwa + '.u'] = uv[ok].astype('f4')


def piecz(id_):
    import odlew, naprawa, poziomy
    from poziomy_reczne import RECZNE
    m, par, rodz, budzet, dol = {**LISTA, **ZAPAS}[id_]; t0 = time.time(); bez_ludzi(odlew.srodowisko()); S = odlew.zbuduj(m, **par); import hotele_wspolne as H; import elementy as E
    if not np.isfinite(S['poz']).all(): raise ValueError(f'{id_}: NaN')
    kody_wody(S, E, H); odcedz(S, E, id_); a = S['kol'][:, 3]; sz = (a > naprawa.SZKLA[0]) & (a < naprawa.SZKLA[1]); G = {q: S[q][sz] for q in ('poz', 'nor', 'kol')}; B = {q: S[q][~sz] for q in ('poz', 'nor', 'kol')}; ile = len(B['poz']) // 3
    r = naprawa.napraw(B, dol=dol); n0 = len(B['poz']) // 3; W = {}; ujmij(W, 'p0', B); F = poziomy.widac(B, min(dol, .03), 32)
    kier = [(-.75, .62, .22), (.0, .95, .25), (.7, .7, .1), (-.3, .8, .5)] if id_.startswith('podszewka') else None      # moduł muru ogląda się tylko od lica
    with tempfile.TemporaryDirectory() as tmp:
        k = Path(tmp)      # poziomy powstają bez szyb: gra rysuje szkło osobno do 1,8 progu, dalej zostają same żebra i widać przez nie wnętrze
        A = poziomy.poziom1(B, F, max(n0 // 10, min(n0, 420)), k); 
        if rodz == P and len(A['poz']) // 3 > n0 * .26: A = poziomy.poziom1(B, F, max(n0 // 10, 420), k, 7.0, 4.0)      # gęste piony hoteli: przy setce sztuk poziom 1 musi być naprawdę lekki
        C = poziomy.poziom2(B, F, CEL2.get(id_.rstrip('0123456789').rstrip('_'), int(np.clip(n0 * .025, 70, 1500))), k, A, wlasna=RECZNE[id_](B) if id_ in RECZNE else None, kier=kier, noc=.045 if id_.startswith('podszewka') else .20 if rodz == D else 0)
    if S['ekrany']: A = poziomy.zejdz_z_ekranu(A, S['ekrany'], 5.0, 9.0); C = poziomy.zejdz_z_ekranu(C, S['ekrany'], 8.0, 22.0)
    if n0 > 14500: poziomy.wyrownaj_miejscowo(B, F, A, 11.0)
    poziomy.wyrownaj_barwe(B, A, kier=kier); poziomy.wyrownaj_barwe(B, C, kier=kier); ujmij(W, 'p1', A); ujmij(W, 'p2', C); q1, q2 = poziomy.porownaj(B, A, kier), poziomy.porownaj(B, C, kier)
    if len(G['poz']): ujmij(W, 'sz', G)
    W['ekrany'] = np.array([e['ekran'] for e in S['ekrany']])
    for i, e in enumerate(S['ekrany']): ujmij(W, f'e{i}', dict(poz=e['poz'], nor=e['nor'], kol=e['kol']), np.stack([e['uv'][:, 0], 1 - e['uv'][:, 1]], 1))
    W['drzewa'] = S['drzewa'].astype('f4'); W['lampy'] = np.array([[*p, *d, mo, *ro, *ba] for p, d, mo, ro, ba in S['lampy']], 'f4').reshape(-1, 12); W['nazwa'] = np.array(S['opis']['nazwa']); W['miara'] = np.array([q1['iou'], q1['barwa'], q2['iou'], q2['barwa']]); W['odcisk'] = np.array(odcisk(id_)); W['budzet'] = np.array(budzet); W['rodzaj'] = np.array(rodz)
    KAT.mkdir(exist_ok=True); np.savez_compressed(KAT / f'{id_}.npz', **W); print(f"{id_}: {len(W['p0.p']) // 3} / {len(W['p1.p']) // 3} / {len(W['p2.p']) // 3} trójkątów, budżet {budzet}, odwrócone {r['odwrocone']}, podwojone {r['podwojone']}, szyby {len(G['poz']) // 3}, ekrany {len(S['ekrany'])}, drzewa {len(S['drzewa'])}; sylwetka {q1['iou']:.3f} / {q2['iou']:.3f}, barwa {q1['barwa']:+.3f} / {q2['barwa']:+.3f}, poziom 2: {C['sposob']}; {(KAT / f'{id_}.npz').stat().st_size / 1024:.0f} kB, {time.time() - t0:.0f} s", flush=True)


def main():
    arg = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a); co = [a for a in sys.argv[1:] if '=' not in a]; W = {**LISTA, **(ZAPAS if co else {})}; ids = [i for i in W if not co or any(i == c or i.startswith(c + '_') for c in co)]
    def swiezy(i):
        p = KAT / f'{i}.npz'
        if not p.exists() or arg.get('swieze') == '1': return False
        with np.load(p) as z: return str(z['odcisk']) == odcisk(i)
    do = [i for i in ids if not swiezy(i)]; print(f'do wypieku: {len(do)} z {len(ids)}', flush=True)
    def jeden(i): r = subprocess.run([sys.executable, '-W', 'ignore', str(Path(__file__).resolve()), '--jeden', i], capture_output=True, text=True, encoding='utf-8', env={**__import__('os').environ, 'PYTHONIOENCODING': 'utf-8', 'OPENBLAS_NUM_THREADS': '1'}); print((r.stdout.strip() or '') + (('\n!! ' + i + ': ' + r.stderr.strip()[-900:]) if r.returncode else ''), flush=True); return r.returncode
    with ThreadPoolExecutor(int(arg.get('watki', 3))) as pula: zle = sum(map(bool, pula.map(jeden, do)))
    print(f"razem {sum(p.stat().st_size for p in KAT.glob('*.npz')) / 1e6:.1f} MB, błędów {zle}"); return int(zle > 0)


if __name__ == '__main__':
    sys.path.insert(0, str(TU))
    if '--jeden' in sys.argv: piecz(sys.argv[sys.argv.index('--jeden') + 1])
    else: sys.exit(main())
