# WIELKA KOLEJKA · podgląd modeli na procesorze.   python model.py <co> [w=1280 …]      obrazy: .tmp/miasto-b/kolejka/
import json
import subprocess
import sys
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent; WY = TU.parents[4] / '.tmp/miasto-b/kolejka'; sys.dont_write_bytecode = True


def surowe(nazwa, *siatki):
    """Siatki (albo pary siatka, przesunięcie) → plik dla `podglad.mjs`."""
    W = []
    for s in siatki: s, t = s if isinstance(s, tuple) else (s, (0, 0, 0)); p = s.get('par'); W.append(np.column_stack([s['poz'] + np.asarray(t, np.float32), s['nor'], s['kol'], np.zeros((len(s['poz']), 2), np.float32) if p is None else p]))
    WY.mkdir(parents=True, exist_ok=True); p = WY / f'{nazwa}.surowe'; np.concatenate(W).astype('<f4').tofile(p); return p


def obraz(nazwa, siatki, **o): p = surowe(nazwa, *siatki); w = WY / f'{nazwa}.png'; subprocess.run(['node', str(TU / 'podglad.mjs'), str(p), str(w), json.dumps(o)], check=True); p.unlink(); return w


if __name__ == '__main__':
    import wagon as W, belka as B
    co = sys.argv[1]; o = {k: json.loads(v) for k, v in (a.split('=', 1) for a in sys.argv[2:])}
    if co == 'sklad':
        p = o.pop('poziom', 0); P = 27.0; s = [(W.wagon('dziob', p).siatka(), (0, 0, 0)), (W.wagon('srodek', p).siatka(), (-P, 0, 0)), (W.wagon('koniec', p).siatka(), (-2 * P, 0, 0)), (B.belka(False, p).siatka(), (0, 0, 0)), (B.belka(True, p).siatka(), (-120, 0, 0))] + ([(W.tlum().siatka(), (-P * i, 0, 0)) for i in range(3)] if p == 0 else []); obraz(o.pop('nazwa', f'sklad{p}'), s, **{**dict(oko=[62, 58, 22], cel=[-12, 0, -8], fov=42, w=1600, h=900), **o})
    if co == 'rzad':
        import ludzie as LU
        p = o.pop('poziom', 0); f = LU.fotel(min(p, 1)).siatka(); L = LU.ludzie(); s = []
        for i, x in enumerate(W.RZEDY[-3:]):
            for j, y in enumerate(W.MIEJSCA[4:12]): s += ([(f, (x, y, 0))] if p < 2 else []) + [(L[(i * 5 + j * 3) % 14][p], (x, y, 0))]
        obraz(o.pop('nazwa', f'rzad{p}'), s + [(W.wagon('dziob', 0).siatka(), (0, 0, 0))], **{**dict(oko=[14.0, 6.5, 1.6], cel=[6.0, 0, -.9], fov=45, w=1600, h=900), **o})
    if co in ('podpora', 'wspornik', 'palec'):
        # podpora z projektu razem z odcinkiem belki wygiętym na procesorze, w osiach planu względem stopy
        import podpory as PD, projekt as J
        F = J.F; W_ = [q for q in J.podpory() if q['rodzaj'] == (o.pop('rodzaj', 'para') if co == 'podpora' else co)]; q = W_[o.pop('nr', 0)]; p = o.pop('poziom', 0); st = q['st']; s = []
        def belka_w(s0, naped=False):
            m = B.belka(naped, p).siatka(); c = s0 + m['poz'][:, 0].astype(float); P, T, R, U = F.ramka(c); g = F.sierp(c); par = m['par']; w = np.where(par[:, 0] == 1, par[:, 1] / 4095, np.where((par[:, 0] == 2) & (par[:, 1] >= 4096), 1, 0)); y, z = m['poz'][:, 1] + np.sign(m['poz'][:, 1]) * .035 * g * w, m['poz'][:, 2] - g * w
            m['poz'] = (P + R * y[:, None] + U * z[:, None] - st).astype(np.float32); m['nor'] = (T * m['nor'][:, :1] + R * m['nor'][:, 1:2] + U * m['nor'][:, 2:]).astype(np.float32); return m
        def glow(gl, U, T, g, styl='porc'): M = np.stack([T, np.cross(U, T), U], 1); m = PD.glowica(g > 3, styl, p).siatka(); m['poz'] = (m['poz'] @ M.T + gl).astype(np.float32); m['nor'] = (m['nor'] @ M.T).astype(np.float32); return m
        def stopa(x, woda, r): m = PD.stopa(woda, p).siatka(); m['poz'] = (m['poz'] * r / 10 + x).astype(np.float32); return m
        def na_rame(m, i):                                                    # plan (lewoskrętny) → X lot, Y kosmos, Z góra; belka i głowica są już obrócone ramą toru
            m = {k: (None if v is None else v.copy()) for k, v in m.items()}; m['poz'][:, 1] *= -1; m['nor'][:, 1] *= -1; t = m['poz'].reshape(-1, 3, 3); zle = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * m['nor'].reshape(-1, 3, 3).sum(1)).sum(1) < 0
            for k in ('poz', 'nor', 'kol', 'par'):
                if m.get(k) is not None: a = m[k].reshape(len(t), 3, -1); a[zle] = a[zle][:, ::-1]
            return m
        P0, T0, R0, U0 = F.ramka(q['s']); g0 = float(F.sierp(np.array([q['s']]))[0]); s += [belka_w(q['s'] + 120 * i) for i in range(-9 if co == 'palec' else -3, 12 if co == 'palec' else 4)]
        if co == 'podpora':
            for w in [v for v in W_ if abs(v['s'] - q['s']) < 1]: m = PD.trzon(w, p).siatka(); m['poz'] += (w['st'] - st).astype(np.float32); s += [m, stopa(w['st'] - st, w['woda'], w['r'])]
            s.append(glow(PD.os_trzonu(q)[0] - st, U0, T0, g0))
        elif co == 'wspornik': s += [PD.wspornik(q, p).siatka(), glow(q['gl'] - st, U0, T0, g0, 'rdza' if q['gl'][2] < -500 else 'porc')]
        else: b, cele = PD.palec(q, p); s += [b.siatka(), stopa(np.zeros(3), q['woda'], q['r'])] + [glow(c[1], c[2], c[3], c[4]) for c in cele]
        s = [na_rame(m, i) for i, m in enumerate(s)]
        u = o.pop('gl', 0)
        if u: c = (P0 - U0 * (36 + g0) - st) * (1, -1, 1) * u; o['oko'] = (np.array(o['oko']) + c).tolist(); o['cel'] = (np.array(o['cel']) + c).tolist()
        obraz(o.pop('nazwa', f'{co}{p}'), s, **{**dict(oko=[500, 700, 500], cel=[0, 0, 350], fov=45, w=1600, h=900), **o})
    if co == 'dworzec':
        # model w układzie lokalnym (u, v, h) → podgląd odbity w v, żeby był prawoskrętny; tło: woda na h 14, cztery odcinki belki w dworcu
        import dworzec as DW, projekt as J
        p = o.pop('poziom', 0); F = J.F; C, d, pp = DW.rama(); s = [DW.dworzec(p).siatka()] + ([DW.ekran()] if p == 0 else [])
        for t in range(4):
            for i in range(7):
                m = B.belka(True, p).siatka(); c = F.s_zn('peron0') - 230 + 120 * i + m['poz'][:, 0].astype(float); P, T, R, U = J.ramka(c, t); X = P + R * m['poz'][:, 1:2] + U * m['poz'][:, 2:] - C; N = T * m['nor'][:, :1] + R * m['nor'][:, 1:2] + U * m['nor'][:, 2:]
                m['poz'] = np.column_stack([X @ d, X @ pp, X[:, 2]]).astype(np.float32); m['nor'] = np.column_stack([N @ d, N @ pp, N[:, 2]]).astype(np.float32); s.append(m)
        from ksztalty import Zbior
        w = Zbior(); w.czworokaty([[(-900, -900, 14), (900, -900, 14), (900, 1300, 14), (-900, 1300, 14)]], (.02, .22, .27, 0.), N=np.broadcast_to((0, 0, 1.), (1, 4, 3))); s.append(w.siatka())
        for r, tor, od in (('sklad', 1, 60.0),):
            for i in range(10): m = W.wagon('dziob' if i == 0 else 'koniec' if i == 9 else 'srodek', p).siatka(); P, T, R, U = J.ramka(np.array([F.s_zn('peron1') + (4.5 - i) * 27.0]), tor); X = P[0] + T[0] * m['poz'][:, :1] + R[0] * m['poz'][:, 1:2] + U[0] * m['poz'][:, 2:] - C; N = T[0] * m['nor'][:, :1] + R[0] * m['nor'][:, 1:2] + U[0] * m['nor'][:, 2:]; m['poz'] = np.column_stack([X @ d, X @ pp, X[:, 2]]).astype(np.float32); m['nor'] = np.column_stack([N @ d, N @ pp, N[:, 2]]).astype(np.float32); s.append(m)
        for m in s:
            m['poz'] = m['poz'] * np.array([1, -1, 1], np.float32); m['nor'] = m['nor'] * np.array([1, -1, 1], np.float32); t = m['poz'].reshape(-1, 3, 3); zle = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * m['nor'].reshape(-1, 3, 3).sum(1)).sum(1) < 0
            for k in ('poz', 'nor', 'kol', 'par'):
                if m.get(k) is not None: m[k] = m[k].copy(); a = m[k].reshape(len(t), 3, -1); a[zle] = a[zle][:, ::-1]
        obraz(o.pop('nazwa', f'dworzec{p}'), s, **{**dict(oko=[700, -900, 330], cel=[60, -120, 30], fov=45, w=1600, h=900), **o})
    if co == 'zwrot':                                                         # model z zestawu; różowe są ściany widziane od tyłu
        import zestaw as Z
        m = Z.czesci()[o.pop('id')]['poziomy'][o.pop('poziom', 0)]; lo, hi = m['poz'].min(0), m['poz'].max(0); c, r = (lo + hi) / 2, float(np.linalg.norm(hi - lo)); k = np.array(o.pop('kier', [.6, .7, .4])); m = {**m, 'poz': m['poz'] * np.array([1, -1, 1], np.float32), 'nor': m['nor'] * np.array([1, -1, 1], np.float32)}
        for q in ('poz', 'nor', 'kol', 'par'):
            if m.get(q) is not None: m[q] = m[q].reshape(len(m['poz']) // 3, 3, -1)[:, ::-1].reshape(len(m['poz']), -1)
        c = c * (1, -1, 1); obraz(o.pop('nazwa', 'zwrot'), [m], **{**dict(oko=(c + k / np.linalg.norm(k) * r * o.pop('odl', 1.25)).tolist(), cel=c.tolist(), fov=45, w=1200, h=900, tyl=1), **o})
