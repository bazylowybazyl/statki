# WIELKA KOLEJKA · kontrola modeli bez Blendera: ściany odwrócone tyłem, trójkąty zdegenerowane, dziury, sylwetka i średnia barwa poziomów, budżet.
#   python kontrola.py           raport ze wszystkich modeli części (także tych, które rysuje zestaw miasta); kod wyjścia 1 przy błędzie
import sys
from pathlib import Path
import numpy as np
if str(Path(__file__).resolve().parent) not in sys.path: sys.path.insert(0, str(Path(__file__).resolve().parent))

BUDZET = dict(belka=(620, 175, 34), belka_naped=(780, 175, 34), wagon_dziob=(2750, 390, 42), wagon_srodek=(2000, 250, 32), wagon_koniec=(2100, 250, 34), tlum=(100,), fotel=(700, 40), slad=(60,), pioropusz=(200,), pasazer=(1500, 240, 64))
KIER = [np.array(k, float) / np.linalg.norm(k) for k in ((1, .4, .5), (-.6, 1, .3), (.2, -1, .8), (-1, -.5, -.4), (.1, .2, 1), (.4, .7, -.8))]
BIAS = 1e-3


def rzut(s, k, lo, r, n):
    """Rzut równoległy z kierunku k: maska pokrycia, średnia barwa (kod świecenia × 1,9) i ułamek pikseli, w których najbliższa ściana jest odwrócona tyłem."""
    u = np.cross(k, (0, 0, 1.) if abs(k[2]) < .9 else (1., 0, 0)); u /= np.linalg.norm(u); w = np.cross(u, k); T = s['poz'].reshape(-1, 3, 3).astype(float); X, Y, Z = (T - lo) @ u, (T - lo) @ w, (T - lo) @ k; g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) @ k; C = s['kol'].reshape(-1, 3, 4).mean(1); C = C[:, :3] * np.where(C[:, 3:] > .55, 1.9, 1.0); gl = np.full((n, n), -np.inf); ob = np.full((n, n), -1); sk = n / (2 * r); X, Y = X * sk + n / 2, Y * sk + n / 2
    for t in range(len(T)):
        x0, x1, y0, y1 = max(0, int(np.floor(X[t].min()))), min(n - 1, int(np.ceil(X[t].max()))), max(0, int(np.floor(Y[t].min()))), min(n - 1, int(np.ceil(Y[t].max())))
        if x0 > x1 or y0 > y1: continue
        px, py = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); pole = (X[t, 1] - X[t, 0]) * (Y[t, 2] - Y[t, 0]) - (Y[t, 1] - Y[t, 0]) * (X[t, 2] - X[t, 0])
        if abs(pole) < 1e-9: continue
        b1 = ((px - X[t, 0]) * (Y[t, 2] - Y[t, 0]) - (py - Y[t, 0]) * (X[t, 2] - X[t, 0])) / pole; b2 = ((X[t, 1] - X[t, 0]) * (py - Y[t, 0]) - (Y[t, 1] - Y[t, 0]) * (px - X[t, 0])) / pole; m = (b1 >= 0) & (b2 >= 0) & (b1 + b2 <= 1)
        if not m.any(): continue
        z = Z[t, 0] + b1 * (Z[t, 1] - Z[t, 0]) + b2 * (Z[t, 2] - Z[t, 0]) - (BIAS * r if g[t] < 0 else 0); c = gl[y0:y1 + 1, x0:x1 + 1]; m &= z > c; c[m] = z[m]; ob[y0:y1 + 1, x0:x1 + 1][m] = t
    m = ob >= 0; tyl = float((g[ob[m]] < 0).mean()) if m.any() else 0; return m, C[ob[m]].mean(0) if m.any() else np.zeros(3), tyl


def zwroty(s):
    T = s['poz'].reshape(-1, 3, 3).astype(float); g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); d = np.linalg.norm(g, axis=1); return int((d < 1e-8).sum()), int(((g * s['nor'].reshape(-1, 3, 3).sum(1)).sum(1) <= 0).sum()), int((~np.isfinite(s['poz'])).sum() + (~np.isfinite(s['nor'])).sum())


def sprawdz_modele(M, glosno=True):
    """M: id → ([siatka na poziom], opcje). Zwraca listę błędów."""
    zle = []
    for id_, (L, o) in M.items():
        bu = BUDZET.get(id_) or BUDZET.get(id_.split('_')[0]) or (99999,) * 3; lo, hi = L[0]['poz'].min(0), L[0]['poz'].max(0); c, r = (lo + hi) / 2, float(np.linalg.norm(hi - lo)) / 2 * 1.02; W = []; arkusz = id_ in ('slad', 'pioropusz', 'tlum'); osoba = 'fotel' in id_ or 'pasazer' in id_; kier = KIER[:5] if osoba else KIER
        for i, s in enumerate(L):
            z, n, nan = zwroty(s); ile = len(s['poz']) // 3
            if z or n or nan: zle.append(f'{id_}/{i}: zdegenerowane {z}, nawinięcie niezgodne z normalną {n}, NaN {nan}')
            if ile > bu[min(i, len(bu) - 1)]: zle.append(f'{id_}/{i}: {ile} trójkątów, limit {bu[min(i, len(bu) - 1)]}')
            if o.get('okres'): s = {k: np.concatenate([s[k] + (np.array([d, 0, 0], np.float32) if k == 'poz' else 0) for d in (-o['okres'], 0, o['okres'])]) for k in ('poz', 'nor', 'kol')}      # belka ma otwarte końce: zakrywają je sąsiednie odcinki
            W.append((ile, [rzut(s, k, c, r, (150, 60, 24)[i]) for k in kier] if not arkusz else []))
            if not arkusz:                                                       # każdy poziom: brak spodu w dalekim poziomie to z kanału dziura na wylot
                t = 0 if 'wagon' in id_ else np.mean([q[2] for q in W[i][1][:5 if osoba else 6]])      # wagony niżej, razem w składzie; pod fotelem i pasażerem jest pokład
                if t > (.035, .05, .06)[i]: zle.append(f'{id_}/{i}: {t * 100:.1f}% pikseli to ściany widziane od tyłu (dziura)')
        op = ''
        for i in range(1, len(L)):
            if arkusz: break
            iou, kol = [], []
            wz = L[0] if not (o.get('fotel') and i == 2) else {k: np.concatenate([L[0][k], o['fotel'][k]]) for k in ('poz', 'nor', 'kol')}
            if o.get('okres'): wz = {k: np.concatenate([wz[k] + (np.array([d, 0, 0], np.float32) if k == 'poz' else 0) for d in (-o['okres'], 0, o['okres'])]) for k in ('poz', 'nor', 'kol')}
            for k, (m, c1, _) in zip(kier, W[i][1]): m0, c0, _ = rzut(wz, k, c, r, (150, 60, 24)[i]); iou.append((m & m0).sum() / max(1, (m | m0).sum())); kol.append(np.abs(c1 - c0).max())
            op += f' | poziom {i}: sylwetka {np.mean(iou) * 100:.0f}%, barwa ±{np.mean(kol):.3f}'
            if np.mean(iou) < (.80, .54 if o.get('fotel') else .62)[i - 1]: zle.append(f'{id_}/{i}: sylwetka {np.mean(iou) * 100:.0f}%')
            if np.mean(kol) > .11: zle.append(f'{id_}/{i}: barwa odbiega o {np.mean(kol):.3f}')
        if glosno: print(f'{id_}: {[w[0] for w in W]}' + (f' tyłem {np.mean([q[2] for q in W[0][1]]) * 100:.1f}%' if W[0][1] else '') + op)
    if 'wagon_dziob' in M:                                                       # skład w całości: końce wagonów zasłania sąsiad, więc każda ściana od tyłu to już dziura
        for i, prog in enumerate((.035, .06, .07)):
            s = {k: np.concatenate([M[f'wagon_{w}'][0][i][k] + (np.array([-27.0 * j, 0, 0], np.float32) if k == 'poz' else 0) for j, w in enumerate(('dziob', 'srodek', 'koniec'))]) for k in ('poz', 'nor', 'kol')}; lo, hi = s['poz'].min(0), s['poz'].max(0); t = [rzut(s, k, (lo + hi) / 2, float(np.linalg.norm(hi - lo)) / 2 * 1.02, (260, 160, 90)[i])[2] for k in KIER]
            if glosno: print(f'skład z trzech wagonów, poziom {i}: tyłem ' + ' '.join(f'{q * 100:.0f}%' for q in t))
            if max(t) > prog * 2 or np.mean(t) > prog: zle.append(f'skład/{i}: {np.mean(t) * 100:.1f}% pikseli to ściany widziane od tyłu (dziura)')
    for z in zle: print('  !!', z)
    return zle


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); import eksport as E, zestaw as Z; M = E.modele(); C = Z.czesci(); wsp = {k: (c['poziomy'], {}) for k, c in C.items() if c['opis'].get('rysuje') != 'kolejka' and ('trzon' not in k or k.endswith(('000', '020', '086'))) and 'tunel' not in k and 'lej' not in k and 'dworzec' not in k}
    sys.exit(1 if sprawdz_modele({**M, **wsp}) else 0)
