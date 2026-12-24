# BUDYNKI MIASTA B · kontrola liczbowa wypieku i rozstawienia. Kod wyjścia 1 przy zastrzeżeniach.
#   python kontrola.py                    — wszystko, ok. minuty;   python kontrola.py wir wydma — wybrane;   tyly=0 — bez rzutów (kilka sekund)
# Sprawdza: budżet, trójkąty zerowe, NaN, kody powierzchni, zgodność nawinięcia z normalną, ściany widziane od tyłu (czyli też dziury: przez
# otwór w bryle widać jej wnętrze od tyłu), sylwetkę i średnią barwę poziomów 1 i 2, rozmiar plików, miejsca i odstępy w rozstawieniu.
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np
TU = Path(__file__).resolve().parent
sys.path.insert(0, str(TU))
import widok  # noqa: E402
import wypiek  # noqa: E402
import zestaw  # noqa: E402

KODY = (0, .06, .11, .17, .23, .35, .52, .57, .61, .81, .85, .88, .89, .925, 1.0)      # słownik CZYTAJ.md i kontrakt w grze; 0,28 i 0,70 zajmuje logika ringu
Z_PRZODU = ('podszewka',)                             # moduły stojące w murze: tył jest zakryty, ogląda się je tylko od lica
MIN_L1, MIN_L2, BARWA = .93, .84, .05
MALE = dict(grzywacz=(.91, .84), podszewka=(.91, .84), lisc=(.89, .70), krople=(.85, .60), siec=(.82, .70), palec_mariny=(.80, .60), pomost_mariny=(.88, .72), grobla=(.85, .70), bukszpryt=(.88, .75), skrytka=(.90, .80), oko=(.85, .75), meduza=(.89, .76), fala=(.90, .84), stepka=(.92, .80), posesja=(.92, .80))      # ażury i rzeczy płaskie: poręcze i maszty znikają z daleka


def model(id_, tyly=True):
    zle = []; q = TU / f'wypiek/{id_}.npz'; o = zestaw._przedrostek(id_)
    if not q.exists(): return id_, ['brak wypieku'], ''
    c = zestaw._czesc(id_, q); n = [len(s['poz']) // 3 for s in c['poziomy']]
    with np.load(q) as z: m = z['miara']; swiezy = str(z['odcisk']) == wypiek.odcisk(id_)
    if not swiezy: zle.append('wypiek starszy niż kod')
    if n[0] > c['opis']['budzet']: zle.append(f'budżet {n[0]} > {c["opis"]["budzet"]}')
    if n[1] > max(.34 * n[0], 460) or n[2] > max(.066 * n[0], wypiek.CEL2.get(o, 0) + 6, 110): zle.append(f'poziomy {n}')
    for i, s in [*enumerate(c['poziomy']), *([('szkło', c['szklo'])] if c['szklo'] else []), *((e['nazwa'], e['siatka']) for e in c['ekrany'])]:
        T = s['poz'].reshape(-1, 3, 3).astype(float); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); a = np.linalg.norm(g, axis=1)
        if not all(np.isfinite(s[k]).all() for k in ('poz', 'nor', 'kol')): zle.append(f'{i}: NaN')
        if (a < 1e-3).any(): zle.append(f'{i}: {(a < 1e-3).sum()} zerowych trójkątów')
        zgodne = ((g / np.maximum(a, 1e-9)[:, None]) * s['nor'].reshape(-1, 3, 3).mean(1)).sum(1) > 0; w = (a * ~zgodne).sum() / a.sum()
        if w > .004: zle.append(f'{i}: {w:.1%} powierzchni z normalną przeciw nawinięciu')
        k = np.unique(np.round(s['kol'][:, 3], 3)); obce = [float(v) for v in k if min(abs(v - q) for q in KODY + ((.471, .472, .473, .474) if i == 'szkło' else ())) > .004]
        if obce: zle.append(f'{i}: kody {obce}')
        if s['kol'][:, :3].max() > 1.001: zle.append(f'{i}: barwa ponad 1')
        if i not in (0, 1, 2, 'szkło') and s['uv'] is None: zle.append(f'{i}: ekran bez uv')
    l1, l2 = MALE.get(o, (MIN_L1, MIN_L2))
    if m[0] < l1 or m[2] < l2: zle.append(f'sylwetka {m[0]:.3f} / {m[2]:.3f}')
    if abs(m[1]) > BARWA or abs(m[3]) > BARWA: zle.append(f'barwa {m[1]:+.3f} / {m[3]:+.3f}')
    t = ''
    if tyly:
        import naprawa
        s = c['poziomy'][0]; T = s['poz'].reshape(-1, 3, 3).astype(float); kier = widok.kierunki(20, .05); kier = kier if o not in Z_PRZODU else np.array([d for d in kier if d[1] < -.35]); u = widok.udzial_tylu(T, naprawa.krok_dla(T, 250000), kier=kier); t = f', od tyłu {u[0]:.1%} / {u[1]:.1%}'
        if u[0] > .025 or u[1] > .05: zle.append(f'ściany od tyłu {u[0]:.1%} średnio, {u[1]:.1%} najwięcej')
    return id_, zle, f'{n[0]} / {n[1]} / {n[2]} z {c["opis"]["budzet"]}, sylwetka {m[0]:.3f} / {m[2]:.3f}, barwa {m[1]:+.3f} / {m[3]:+.3f}{t}'


def miejsca():
    zle = []; R = zestaw.rozstaw(); U = zestaw.U; modele = set(wypiek.LISTA) | {i.replace('podszewka_', 'podszewka_ciepla_') for i in wypiek.LISTA if i.startswith('podszewka_')}; W = []
    for k, v in R.items():
        if k not in modele: zle.append(f'rozstaw {k}: nie ma modelu')
        if not np.isfinite(v).all() or v.shape[1] != 8 or (v[:, 4] <= 0).any(): zle.append(f'rozstaw {k}: złe liczby')
        with np.load(TU / f'wypiek/{k}.npz') as z: r = float(np.ptp(z['p0.p'][:, :2].astype(float) * z['p0.o'][3], axis=0).min()) / 2 * .8
        for q in v: W.append((k, *q[:3], r * q[4] * min(1, q[6])))
    P = np.array([w[1:4] for w in W]); r = np.array([w[4] for w in W]); duze = np.array([zestaw._przedrostek(w[0]) not in ('lisc', 'pomost_mariny', 'palec_mariny', 'grobla', 'polka', 'krople') for w in W]); i = np.nonzero(duze)[0]; d = np.hypot(*(P[i, None, :2] - P[None, i, :2]).transpose(2, 0, 1)); s = r[i, None] + r[None, i]; np.fill_diagonal(d, 1e9)
    for a, b in np.argwhere((d < s * .92) & (np.abs(P[i, None, 2] - P[None, i, 2]) < 60)):
        if a < b: zle.append(f'nachodzą: {W[i[a]][0]} ({P[i[a], 0]:.0f}, {P[i[a], 1]:.0f}) i {W[i[b]][0]} ({P[i[b], 0]:.0f}, {P[i[b], 1]:.0f}), {d[a, b]:.0f} m zamiast {s[a, b]:.0f}')
    return zle, {k: len(v) for k, v in R.items()}


def main():
    sys.stdout.reconfigure(encoding='utf-8'); arg = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a); co = [a for a in sys.argv[1:] if '=' not in a]; ids = [i for i in wypiek.LISTA if not co or any(i == c or i.startswith(c + '_') for c in co)]; ile = 0
    with ThreadPoolExecutor(3) as pula:
        for id_, zle, opis in pula.map(lambda i: model(i, arg.get('tyly') != '0'), ids): ile += len(zle); print(('ok  ' if not zle else '!!  ') + f'{id_}: {opis}' + ''.join(f'\n      {z}' for z in zle), flush=True)
    mb = sum(p.stat().st_size for p in (TU / 'wypiek').glob('*.npz')) / 1e6
    if mb > 40: ile += 1; print(f'!!  wypiek {mb:.1f} MB > 40')
    if not co: zle, sztuk = miejsca(); ile += len(zle); print(f'rozstawienie: {sum(sztuk.values())} sztuk, {sztuk}' + ''.join(f'\n      !! {z}' for z in zle))
    print(f'wypiek {mb:.1f} MB; zastrzeżeń: {ile}'); return int(ile > 0)


if __name__ == '__main__': sys.exit(main())
