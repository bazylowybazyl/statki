# ROBOTY MIASTA — KONTROLA CIĘŻKICH MECHÓW bez obrazu. Uruchamiaj po każdej zmianie wymiarów, ruchu albo ładunku.
#   python scripts/blender/roboty-miasta/sprawdz.py ruch               poślizg i zagłębienie stóp, zakres siłowników, wyprost nóg i rąk
#   python scripts/blender/roboty-miasta/sprawdz.py ladunek [mech …]   czy ładunek nie wchodzi w maszynę w żadnej klatce marszu (pół minuty na mecha); `mech:kość:ruch` sprawdza inną kość
#   python scripts/blender/roboty-miasta/sprawdz.py kosci [mech …]     czy każda kość powstaje na trzech poziomach i czy bryły mieszczą się w podanym zakresie
#   python scripts/blender/roboty-miasta/sprawdz.py wymiary <zestaw>   pudło po wszystkich klatkach ruchu z gotowego zestawu (.tmp/roboty/mechy bez rozszerzenia)
import json, sys, traceback, warnings
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.path[:0] = [str(TU), str(TU.parent / 'pojazdy-miasta')]
import roboty
from kosci import Kosc
from ruch_mechow import NA_RADIAN
from sdf import _licz, zakres
import mech_budowlany as B
import mech_dzwigowy as D
import mech_ladowacz as L
import mech_przemyslowy as P

A = np.array; MECHY = ('ladowacz', 'dzwigowy', 'budowlany', 'przemyslowy')
# siłowniki: promień, długość korpusu i tłoczyska
SILOWNIKI = dict(ladowacz=dict(kolano=L.L_KOL, kostka=L.L_KOS, lokiec=L.L_LOK), dzwigowy=dict(bio1=D.BIO, bio2=D.BIO, kol1=D.KOL, kol2=D.KOL), budowlany=dict(bio1=B.BIO, bio2=B.BIO, kol1=B.KOL, kol2=B.KOL, wys=B.WYS, ram=B.RAM), przemyslowy=dict(kolano=P.KOL, kostka=P.KOS, lokiec=P.LOK))


def ruch(_=()):
    for r in SILOWNIKI:
        O = roboty.ROBOTY[r]; W = O['W']; dwa = 'pieta' in W
        for n, k, dl, dr, f in O['ruchy'](W):
            R_ = [f(i / k) for i in range(k)]; sl = pod = 0.0; h = W['kostka']
            pkt = [(A([W['pieta'], 0, -h]), 0), (A([W['palce'][0], 0, W['palce'][1]]), h + W['palce'][1])] if dwa else [(A([0, 0, -h]), 0)]
            for q in [q for q in R_[0] if q.startswith('stopa')]:
                for p, z0 in pkt:
                    T = [R[q][0] + R[q][1] @ p for R in R_]; ob = dl / NA_RADIAN / k * (1 if 'L' in n else -1) if n.startswith('obrot') else 0
                    for i in range(k):
                        a, b = T[i], T[(i + 1) % k]; pod = max(pod, z0 - a[2])
                        if dr == 1 and a[2] < z0 + .004 and b[2] < z0 + .004:
                            # w tym czasie maszyna przeszła `dl / k` metrów albo obróciła się o `ob`
                            c = A([b[0] * np.cos(ob) - b[1] * np.sin(ob), b[0] * np.sin(ob) + b[1] * np.cos(ob)]) if ob else A([b[0], b[1] + dl / k]) if n.startswith('bokiem') else A([b[0] + dl / k, b[1]]); sl = max(sl, abs(c[0] - a[0]), abs(c[1] - a[1]))
            print(f'{r} {n}: poślizg {sl * 1000:.1f} mm, zagłębienie {pod * 1000:.1f} mm')
            for s, (rr, kor, tlo) in SILOWNIKI[r].items():
                d = [np.linalg.norm(R[q][0] - R[q.replace(s + 'S', s + 'T')][0]) for R in R_ for q in R if q in (s + 'S', s + 'SL', s + 'SP')]; lo, hi = min(d), max(d)
                zle = [t for t, w in (('korpus za długi', lo < kor + rr * .6), ('tłoczysko wychodzi', hi > kor + tlo - rr * 1.2), ('tłoczysko przebija korpus', lo < tlo + rr * .2)) if w]
                if zle: print('   siłownik', s, f'{lo:.3f}…{hi:.3f}', 'korpus', kor, 'tłoczysko', tlo, zle)
            for a, c, dlu in [('udo', 'stopa', W['udo'] + W['golen'])] + ([('ramie', 'dlon', W['ramie'] + W['przed'])] if dwa else []):
                naj = max(np.linalg.norm(R[a + s][0] - R[c + s][0]) / dlu for R in R_ for s in ('L', 'P', '1L', '1P', '2L', '2P') if a + s in R and c + s in R)
                if naj > .985: print('  ', a, f'prawie proste: {naj:.3f}')


def ladunek(kto):
    for r in kto or MECHY:
        r, *inne = r.split(':'); O = roboty.ROBOTY[r]; K_ = dict(O['kosci']); lad = inne[0] if inne else 'kontener' if 'kontener' in K_ else 'ladunek'; jaki = inne[1] if len(inne) > 1 else 'niesie'; K = Kosc(lad, 1); K_[lad](K); Pk = np.concatenate([w[0] for w in K.gotowe()]); Pk = Pk[np.random.default_rng(1).permutation(len(Pk))[:6000]]; k, f = next((q[1], q[4]) for q in O['ruchy'](O['W']) if q[0] == jaki); pola, naj = {}, {}
        for n, g in K_.items():
            if n != lad: K = Kosc(n, 1); (K_[g] if isinstance(g, str) else g)(K); pola[n] = [b['f'] for b in K.bryly]
        for i in range(0, k, 4):
            R = f(i / k); p0, Q0 = R[lad][:2]; S = Pk @ Q0.T + p0
            for n in R:
                b = n[:-1] + 'L' if n.endswith('P') else n
                if n == lad or not pola.get(b) or (len(R[n]) > 2 and not R[n][2]): continue
                p, Q = R[n][:2]; X = (S - p) @ Q * ([1, -1, 1] if b != n else [1, 1, 1]); d = float(np.min([_licz(g, X.astype(np.float32)) for g in pola[b]]))
                if d < naj.get(n, (9,))[0]: naj[n] = (d, i)
        print(r, jaki, lad, 'bliżej niż 6 cm od:', ', '.join(f'{n} {100 * d:.1f} cm (klatka {i})' for n, (d, i) in sorted(naj.items(), key=lambda t: t[1]) if d < .06) or 'niczego')


def kosci(kto):
    for r in kto or MECHY:
        ile = 0
        for k, f in roboty.ROBOTY[r]['kosci']:
            if isinstance(f, str): continue
            for l in (0, 1, 2):
                K = Kosc(k, l); ile += 1
                try: f(K)
                except Exception as e: t = traceback.extract_tb(e.__traceback__)[-1]; print(r, k, 'poziom', l, type(e).__name__, e, t.filename.split('\\')[-1], t.lineno); continue
                if l == 0:
                    for n, b in enumerate(K.bryly):
                        lo, hi = zakres(b['f'], b['R'], b['c'])
                        if (lo < A(b['c']) - b['R'] - .1).any() or (hi > A(b['c']) + b['R'] + .1).any(): print(r, k, 'bryła', n, b['mat'], 'wychodzi poza zakres R', b['R'])
        print(r, 'kości i poziomów:', ile)


def wymiary(arg):
    plik = arg[0] if arg else str(TU.parents[2] / '.tmp/roboty/mechy'); j = json.loads(Path(plik + '.json').read_text(encoding='utf-8')); b = Path(plik + '.bin').read_bytes()
    def obroty(q): x, y, z, w = q.T; return np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], 1).reshape(-1, 3, 3)
    for m in j['modele']:
        p = m['poziomy'][0]; W = np.frombuffer(b, np.float32, p['wierzcholki'] * 3, p['poz']).reshape(-1, 3); d = np.frombuffer(b, np.uint8, p['wierzcholki'] * 4, p['dane']).reshape(-1, 4); nk = len(m['czesci']); F = np.frombuffer(b, np.float32, m['klatki']['ile'], m['klatki']['od']).reshape(-1, nk, 8); kier = np.random.default_rng(1).normal(size=(60, 3)); od = 0
        rogi = [w[np.unique((w @ kier.T).argmax(0))] if len(w) else np.zeros((1, 3)) for w in (W[d[:, 2] == k] for k in range(nk))]; print(m['nazwa'], 'numer', m['numer'], 'kości', nk, 'trójkątów', [q['trojkaty'] for q in m['poziomy']])
        for n, ile, dl, dr in m['ruchy']:
            lo, hi = np.full(3, 9.), np.full(3, -9.)
            for i in range(od, od + ile):
                R = obroty(F[i, :, 4:])
                for k in range(nk):
                    if F[i, k, 3] > .5: w = rogi[k] @ R[k].T * F[i, k, 3] + F[i, k, :3]; lo = np.minimum(lo, w.min(0)); hi = np.maximum(hi, w.max(0))
            od += ile; print(f'   {n:<9} x {lo[0]:.2f}…{hi[0]:.2f}, y {lo[1]:.2f}…{hi[1]:.2f}, z {lo[2]:.2f}…{hi[2]:.2f}  długość {hi[0] - lo[0]:.1f}, szerokość {hi[1] - lo[1]:.1f}, wysokość {hi[2]:.1f}' + (f', dwa kroki {dl} m' if dr == 1 else ''))


if __name__ == '__main__':
    warnings.simplefilter('ignore'); co = sys.argv[1] if len(sys.argv) > 1 else 'ruch'; {'ruch': ruch, 'ladunek': ladunek, 'kosci': kosci, 'wymiary': wymiary}[co](sys.argv[2:])
