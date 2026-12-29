# ROBOTY MIASTA — BUDOWA: kości ze spisu (`roboty.py`) → surowe siatki w .tmp/roboty-miasta/surowe-kosci/<robot>.{bin,json}. Sam numpy.
#   python scripts/blender/roboty-miasta/buduj.py [pierscien … | --zestaw mechy] [--lod 0,1,2] [--kosci golenL,…] [--procesy 8]
#   LEKKO=1 python …: dwa procesy o najniższym priorytecie, gdy użytkownik gra na tym samym komputerze (tak samo `pakuj.mjs`)
# Każda kość i poziom to osobne zadanie w puli procesów; niezmienione bierze z pamięci (skrót kodu modeli). Potem `node pakuj.mjs`.
import hashlib, json, os, sys, time
from multiprocessing import Pool
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.path[:0] = [str(TU), str(TU.parent / 'pojazdy-miasta')]
REPO = TU.parents[2]; ROB = REPO / '.tmp/roboty-miasta'; SUR, PAM = ROB / 'surowe-kosci', ROB / 'pamiec-kosci'


def skrot(robot, kosc, lod):
    """Skrót kodu, od którego zależy kość: cały zestaw narzędzi i funkcja kości razem z tym, co woła."""
    import inspect, roboty
    F = dict(roboty.ROBOTY[robot]['kosci'])[kosc]; f = getattr(F, 'func', F); k = hashlib.sha1()
    for p in (TU / 'sdf.py', TU / 'kosci.py', TU.parent / 'pojazdy-miasta/siatka.py'): k.update(p.read_bytes())
    m = inspect.getmodule(f); kod = inspect.getsource(m); wid, kolejka = set(), [f.__name__]
    # funkcje modułu wołane po nazwie, przechodnio; stałe modułu wchodzą zawsze
    fun = {n: inspect.getsource(g) for n, g in vars(m).items() if inspect.isfunction(g) and inspect.getmodule(g) is m}; reszta = kod
    for z in fun.values(): reszta = reszta.replace(z, '')
    while kolejka:
        n = kolejka.pop()
        if n in wid or n not in fun: continue
        wid.add(n); k.update(fun[n].encode()); kolejka += [q for q in fun if q + '(' in fun[n]]
    # moduł, z którego kość bierze gotowe elementy, liczy się w całości
    if m.__name__.startswith('mech_'): k.update((TU / 'elementy.py').read_bytes())
    k.update(reszta.encode()); k.update(repr((robot, kosc, lod, getattr(F, 'keywords', None))).encode()); return k.hexdigest()[:20]


LEKKO = os.environ.get('LEKKO') == '1'
if LEKKO and os.name == 'nt': import ctypes; ctypes.windll.kernel32.SetPriorityClass(ctypes.c_void_p(-1), 0x40)      # IDLE_PRIORITY_CLASS; −1 to uchwyt bieżącego procesu (bez `c_void_p` traci górne bity i nic się nie zmienia)


def zrob(z):
    robot, kosc, lod, plik = z; import roboty
    from kosci import Kosc
    t = time.time(); K = Kosc(kosc, lod); dict(roboty.ROBOTY[robot]['kosci'])[kosc](K); W = K.gotowe(); np.savez(plik, **{f'{q}{i}': a for i, w in enumerate(W) for q, a in zip('PNDIS', w)}); return robot, kosc, lod, len(W), sum(len(w[3]) for w in W), time.time() - t


def main():
    import roboty, ruch
    from kosci import odbij
    a = sys.argv[1:]; opc = {a[i][2:]: a[i + 1] for i in range(len(a) - 1) if a[i].startswith('--')}; kto = [q for q in a if q in roboty.ROBOTY] or [r for r, O in roboty.ROBOTY.items() if O['zestaw'] == opc.get('zestaw', 'roboty')]; lody = [int(q) for q in opc.get('lod', '0,1,2').split(',')]; tylko = opc.get('kosci', '').split(',') if 'kosci' in opc else None
    SUR.mkdir(parents=True, exist_ok=True); PAM.mkdir(parents=True, exist_ok=True); zad, pliki = [], {}
    for r in kto:
        baza = roboty.ROBOTY[r].get('baza'); wspolne = dict(roboty.ROBOTY[baza]['kosci']) if baza else {}
        for k, f in roboty.ROBOTY[r]['kosci']:
            if isinstance(f, str): continue                              # ta sama bryła co inna kość
            o = baza if wspolne.get(k) is f else r                       # wariant bierze niezmienione kości z pamięci maszyny, z której powstał
            for l in lody:
                if l not in roboty.ROBOTY[r].get('lody', lody): continue      # pełny poziom ciężkiej maszyny nie idzie do miasta: kamera nie podchodzi tak blisko
                p = PAM / f'{o}-{k}-{l}-{skrot(o, k, l)}.npz'; pliki[r, k, l] = p
                if not p.exists() and (not tylko or k in tylko) and (o, k, l, str(p)) not in zad: [q.unlink() for q in PAM.glob(f'{o}-{k}-{l}-*.npz')]; zad.append((o, k, l, str(p)))
    zad.sort(key=lambda z: z[2]); t0 = time.time()
    if zad:
        with Pool(min(2 if LEKKO else int(opc.get('procesy', 8)), len(zad))) as pula:
            for r, k, l, n, tr, t in pula.imap_unordered(zrob, zad): print(f'{r} {k:<10} poziom {l}: brył {n:>3}, trójkątów {tr:>8}, {t:5.1f} s', flush=True)
    for r in kto:
        O = roboty.ROBOTY[r]; bajty, kaw = 0, []; naz = roboty.nazwy_kosci(r); SP = roboty.spoczynek(r); wzor = {k: f for k, f in O['kosci'] if isinstance(f, str)}
        opis = dict(nazwa=r, zestaw=O['zestaw'], numer=O['numer'], tytul=O['tytul'], kategoria=O['kategoria'], rodzaj=O['rodzaj'], kosci=naz, spoczynek=[[*map(float, SP[k][0]), *map(float, (SP[k][1] * SP[k][2]).ravel())] for k in naz], poziomy=[], **O.get('pola', {}))
        def dopisz(t):
            nonlocal bajty; b = np.ascontiguousarray(t).tobytes(); od = bajty; kaw.append(b); bajty += len(b); q = -len(b) % 4
            if q: kaw.append(b'\0' * q); bajty += q
            return od
        for l in [q for q in lody if q in O.get('lody', lody)]:
            L = []
            for i, k in enumerate(naz):
                k0 = k if k in dict(O['kosci']) else k[:-1] + 'L'; odb = k0 != k; baza = wzor.get(k0, k0)
                if not pliki[r, baza, l].exists(): continue
                with np.load(pliki[r, baza, l]) as Z: W = [(*(Z[f'{q}{j}'] for q in 'PNDI'), str(Z[f'S{j}'])) for j in range(len(Z.files) // 5)]
                for P, N, D, I, s_ in (odbij(W) if odb else [w for w in W if w[4] != 'P']): L.append(dict(kosc=i, sk=int(s_ == 'sk'), wierz=len(P), idx=int(I.size), P=dopisz(P.astype(np.float32)), N=dopisz(N.astype(np.float32)), D=dopisz(D.astype(np.uint8)), I=dopisz(np.ascontiguousarray(I).astype(np.uint32))))
            opis['poziomy'].append(dict(lod=l, bryly=L))
        (SUR / f'{r}.bin').write_bytes(b''.join(kaw)); (SUR / f'{r}.json').write_text(json.dumps(opis), encoding='utf-8')
    for r in kto: ruch.zapisz(str(SUR / f'{r}.ruch'), {r: roboty.ruchy(r)})
    print('gotowe w', round(time.time() - t0, 1), 's')


if __name__ == '__main__': main()
