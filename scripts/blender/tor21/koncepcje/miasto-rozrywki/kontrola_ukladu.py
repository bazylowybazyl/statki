# MIASTO ROZRYWKI · kontrola układu bez renderu.
#   python kontrola_ukladu.py                                                                  kolejka, park, podłogi i hologramy: prześwity do budowli, gruntu, drzew, tras statków, Koła, mostu, Red, szybu
#   blender -b --factory-startup --python-exit-code 1 --python kontrola_ukladu.py              skrajnie toru i kanału, liczby egzemplarzy, trójkąty wzorów i całości
# Wyniki: konsola i .tmp/miasto-rozrywki/projekt/kontrola-atrakcje.json, kontrola.json.
import json
import math
import sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path[:0] = [str(TU), str(TU.parents[1] / 'wspolne')]; sys.stdout.reconfigure(encoding='utf-8')
try: import bpy
except ImportError: bpy = None


# ═══ Bez Blendera: atrakcje wobec miasta ═══════════════════════════════════════════════════════════════════════════════
class Raport:
    def __init__(self): self.W, self.zle = [], 0
    def __call__(self, co, wartosc, prog=None, jedn='m', opis=''):
        """prog — najmniejsza dopuszczalna wartość; bez niego to tylko informacja."""
        ok = prog is None or wartosc >= prog; self.zle += not ok; self.W.append(dict(co=co, wartosc=round(float(wartosc), 1), prog=prog, ok=bool(ok), opis=opis)); print(f'  {"ok  " if ok else "ŹLE "} {co:62} {wartosc:8.1f} {jedn}' + (f'  (co najmniej {prog:g})' if prog is not None else '') + (f'  {opis}' if opis else ''))


def _drzewa():
    """Wszystkie drzewa miasta (x, g, wierzchołek), liczone raz na zmianę bryły."""
    import miasto_numpy as M
    p = M.ROB / f'drzewa-{M.SKROT}.npy'
    if not p.exists():
        import wzory, zycie
        wzory.DRZEWA.clear(); zycie.zielen(); D = np.concatenate(wzory.DRZEWA); [q.unlink() for q in M.ROB.glob('drzewa-*.npy')]; np.save(p, np.column_stack([D[:, 0], D[:, 1], D[:, 2] + D[:, 3]]).astype(np.float32))
    return np.load(p)


def _przeswit(siec, p, P, T, U_, R, bok, dol, gora, zas=70.0):
    """Najmniejszy odstęp skrajni (±bok, dol … gora w ramie toru; dol może być tablicą) od punktów p. → (odstęp, nr próbki, nr punktu) na próbkę."""
    dol = np.broadcast_to(np.asarray(dol, float), (len(P),)); w = np.full(len(P), 1e9); kt = np.full(len(P), -1)
    for i in range(len(P)):
        j = siec.blisko(P[i], max(bok, -dol[i], gora) + zas)
        if len(j): d = p[j] - P[i]; od = np.maximum(np.maximum(np.abs(d @ R[i]) - bok, np.maximum(dol[i] - d @ U_[i], d @ U_[i] - gora)), np.abs(d @ T[i]) - 6); k = od.argmin(); w[i], kt[i] = od[k], j[k]
    return w, kt


def _trasy(r, nazwa, X, zapas_b=20.0, zapas_h=14.0, dol=None):
    """Punkty X (n × 3) wobec korytarzy statków: najmniejszy zapas (w poziomie albo w pionie, co większe)."""
    import uklad as U
    for n, Q, sz, wy in U.trasy():
        naj = 1e9; gdz = None
        for a in range(0, len(X), 4000): q = X[a:a + 4000]; b = np.hypot(q[:, None, 0] - Q[None, ::2, 0], q[:, None, 1] - Q[None, ::2, 1]) - sz; h = np.abs(q[:, None, 2] - Q[None, ::2, 2]) - wy; m = np.maximum(b - zapas_b, h - zapas_h); i = np.unravel_index(m.argmin(), m.shape); (naj, gdz) = (float(m[i]), q[i[0]]) if m[i] < naj else (naj, gdz)
        r(f'{nazwa} ↔ {n}', naj, 0.0, opis='' if naj > 60 else f'przy x {gdz[0]:.0f} g {gdz[1]:.0f} h {gdz[2]:.0f}')


def atrakcje():
    import miasto_numpy as M
    M.atrapy(); import mapy, uklad as U, kolejka as F, park as PK, swiatla as W, bryly_kolejki as BK, bryly_parku as BP
    from rysunek import trojkaty
    r = Raport(); T = F.tor(); i = np.arange(0, len(T.P), 2); s = T.s[i]; P, Tk, R, U_ = F.ramka(s); t0, t1 = F.tunel(); L = T.L; tn = (s > t0 - 110) & (s < t1 + 60); woda = (s > F.s_zn('plusk') - 520) | (s < F.s_zn('odjazd') + 230); dol = F.WYM['skrajnia_dol'] - F.sierp(s); K = M.klocki(); si = M.Siec(K['p'])
    print('WIELKA KOLEJKA: jazda'); r('długość [km]', L / 1000, jedn='km'); r('czas przejazdu bez postoju', T.czas, jedn='s'); r('największa prędkość', T.v.max(), jedn='m/s'); r('przeciążenie w pionie: zapas do +5 g', 5 - T.pion.max(), 0.0, 'g', f'największe {T.pion.max():.2f} g'); r('przeciążenie w pionie: zapas do −1,2 g', T.pion.min() + 1.2, 0.0, 'g', f'najmniejsze {T.pion.min():.2f} g'); r('przeciążenie w bok: zapas do 1,5 g', 1.5 - np.abs(T.bok).max(), 0.0, 'g', f'największe {np.abs(T.bok).max():.2f} g'); r('obrót wokół osi: zapas do 90 °/s', 90 - np.abs(T.obr).max(), 0.0, '°/s'); r('miejsca, w których skład by stanął (prędkość podparta progiem 9 m/s)', -float(T.stop), 0.0, 'pkt')
    t = np.arange(0, 2 * F.czas_obiegu(), 2.0); nr = np.arange(F.SKLADOW); S_ = np.stack([F.polozenie(t, k) for k in nr]); E_ = np.stack([F.peron(t, k) for k in nr]); w = BK.okno_dworca(S_) > .5; naj = 1e9
    for a in nr:
        for c in nr[a + 1:]: m = w[a] & w[c] & (E_[a] == E_[c]); naj = min(naj, np.abs((S_[a] - S_[c] + L / 2) % L - L / 2)[m].min() if m.any() else 1e9)
    r('dworzec: odstęp składów na tym samym peronie', min(naj, 999) - F.DL_SKLADU, 20.0)
    print('WIELKA KOLEJKA: prześwity'); w, kt = _przeswit(si, K['p'], P, Tk, U_, R, F.WYM['skrajnia_bok'], dol, F.WYM['skrajnia_gora']); w[tn] = 1e9; nz = K['nazwy']; ob = np.where(kt >= 0, K['o'][np.maximum(kt, 0)], -1); j = int(w.argmin()); r('budowle: najbliższa ściana od skrajni', w[j], 6.0, opis=f'{nz[ob[j]]}, x {P[j, 0]:.0f} g {P[j, 1]:.0f} h {P[j, 2]:.0f}')
    for o in np.unique(ob[(w < 40) & (ob >= 0)]): m = (ob == o) & (w < 40); q = np.nonzero(m)[0][w[m].argmin()]; print(f'         {nz[o]:34} {w[q]:6.0f} m przy x {P[q, 0]:.0f} g {P[q, 1]:.0f} h {P[q, 2]:.0f} (s {s[q] / 1000:.2f} km)')
    m = (s > F.s_zn('kurtyna') - 70) & (s < F.s_zn('lej') - 400); r('Kurtyna i tunel: róg skrajni od rury (promień 57 m, środek 8 m pod osią)', 57 - np.hypot(21, np.maximum(-dol[m] - 8, 24)).max(), 5.0, opis='w świetle kołnierza Ø 116 m'); ro = P[:, None] + np.stack([x * R + np.where(np.array([y]) < 0, dol, y)[:, None] * U_ for x in (-21, 0, 21) for y in (-1, 16)], 1); H = mapy.czytaj('H', ro[..., 0], ro[..., 1], False); g = (ro[..., 2] - H).min(1); g[tn | woda | (np.hypot(P[:, 0] - U.LEJ['s'][0], P[:, 1] - U.LEJ['s'][1]) < 230)] = 1e9; j = int(g.argmin()); r('grunt i woda pod stępką', g[j], 8.0, opis=f'x {P[j, 0]:.0f} g {P[j, 1]:.0f}, poza dworcem i lądowaniem na wodzie')
    D = _drzewa(); sd = M.Siec(D); w, _ = _przeswit(sd, D, P, Tk, U_, R, F.WYM['skrajnia_bok'], dol, F.WYM['skrajnia_gora'], 40.0); w[tn | woda] = 1e9; j = int(w.argmin()); r('drzewa: najbliższy wierzchołek', min(w[j], 99), 4.0, opis=f'{len(D)} drzew, x {P[j, 0]:.0f} g {P[j, 1]:.0f}')
    r('pas gracza: najmniejsze g toru ponad −1060', P[:, 1].min() + 1060, 60.0); r('szyb okrętów w Zapadlisku: punktów toru w środku', -float(F.szyb_okretow(P[:, 0], P[:, 1], P[:, 2] - 40)[~tn].sum()), 0.0, 'pkt'); u, v = U.w_osi(P[:, 0], P[:, 1], U.KOLO['s']); rr = np.hypot(v, P[:, 2] - U.KOLO['h']); pl = (np.abs(u) < 320) & ~tn; r('Koło: tor od gondol (promień do 1430 m)', 1430 - 40 - rr[pl & (rr < 1700)].max(), 15.0); r('Koło: punktów toru w otworze nad mostem', -float((pl & (rr < 1430) & (P[:, 2] > 60)).sum()), 0.0, 'pkt', 'otwór dla okrętu zostaje pusty')
    for (c, a, b), n in zip(U.REDY, ('Zachodnia', 'Wschodnia')): r(f'Reda {n}: zapas toru', (np.sqrt(((P[:, 0] - c[0]) / a) ** 2 + ((P[:, 1] - c[1]) / b) ** 2).min() - 1) * min(a, b), 21.0)
    k = np.arange(0, len(P), 4); Q = P[k]; dd = np.linalg.norm(Q[:, None] - Q[None], axis=2); od = np.abs(s[k][:, None] - s[k][None]); od = np.minimum(od, L - od); dd[od < 900] = 1e9; j = np.unravel_index(dd.argmin(), dd.shape); r('tor nad torem: najmniejszy odstęp osi', dd[j], 70.0, opis=f'x {Q[j[0], 0]:.0f} g {Q[j[0], 1]:.0f}'); X = np.concatenate([P[~tn], (P + U_ * dol[:, None])[~tn]]); _trasy(r, 'tor', X)
    m = tn & (P[:, 2] < -200); r('tunel nad stropem toru szybkiego ruchu (h −2331)', P[m, 2].min() - 215 + 2331, 200.0, opis='z salą „Zaułka”')
    print('WIELKA KOLEJKA: podpory'); W_ = F.podpory(); r('podpór', len(W_), jedn='', opis=', '.join(f'{n}: {sum(q["rodzaj"] == n for q in W_)}' for n in ('maszt', 'para', 'wspornik', 'palec'))); X = M.chmura(trojkaty(BK.maszty())[0], 9.0)[0]; X = X[X[:, 2] > 17]; r('Redy: zapas masztów', min(float((np.sqrt(((X[:, 0] - c[0]) / a) ** 2 + ((X[:, 1] - c[1]) / b) ** 2).min() - 1) * min(a, b)) for c, a, b in U.REDY), 0.0); r('szyb okrętów: punktów masztów w środku', -float(F.szyb_okretow(X[:, 0], X[:, 1], X[:, 2]).sum()), 0.0, 'pkt'); r('pas gracza: najmniejsze g masztów ponad −1060', X[:, 1].min() + 1060, 60.0); _trasy(r, 'maszty', X[::3], 0.0, 0.0)
    styk = {}; Xs = X[::4]
    for a in Xs: j = si.blisko(a.astype(float), 5.0); j = j[np.linalg.norm(K['p'][j] - a, axis=1) < 5] if len(j) else j; [styk.__setitem__(str(nz[o]), styk.get(str(nz[o]), 0) + 1) for o in np.unique(K['o'][j])] if len(j) else None
    print('         styk masztów z bryłami (nasady wsporników na ścianach są zamierzone):', styk or 'brak'); r('maszty w budynkach: punktów', -float(sum(v for k_, v in styk.items() if not k_.startswith(('PN wodospady', 'PN ściany', 'PN Złoty', 'PN Zapora', 'PN zapora', 'PN podszewka', 'PN szyba', 'PN półki')))), 0.0, 'pkt')
    print('TRASY STATKÓW wobec budowli')
    for n, Q, sz, wy in U.trasy():
        ile, gdz = 0, None
        for q in Q[(np.linspace(0, len(Q) - 1, 600)).astype(int)]:
            j = si.blisko(q, max(sz, wy)); e = K['p'][j] - q; m = (np.hypot(e[:, 0], e[:, 1]) < sz) & (np.abs(e[:, 2]) < wy); ile += int(m.sum()); gdz = (str(nz[K['o'][j][m][0]]), q.round().tolist()) if m.any() else gdz
        r(f'{n}: punktów brył w korytarzu', -float(ile), 0.0, 'pkt', str(gdz or ''))
    print('PARK'); S = {n: M.chmura(trojkaty(b)[0], 6.0)[0] for n, b in BP.wszystko() if n not in ('składy', 'mostki')}; HA = PK.harpun(); skr = lambda k_: (16 * k_, -38 * k_, 16 * k_); ks = np.arange(0, len(T.P), 2); ks = ks[(np.hypot(T.P[ks, 0] - PK.S[0], T.P[ks, 1] - PK.S[1]) < 1700) & (T.P[ks, 2] > 25)]
    J = [('Sztorm', PK.sztorm(), .5, ('Sztorm',)), ('Latająca Ryba', PK.ryba(), .55, ('Latająca Ryba',))]; tory = [(n, q.P[::3], q.T[::3], q.U[::3], q.R[::3], skr(k_), bez) for n, q, k_, bez in J] + [('Harpun', *(HA[a][::6] for a in 'PTUR'), skr(.5), ('Harpun',)), ('Golfsztrom', T.P[ks], T.T[ks], T.U[ks], T.R[ks], (21, -58, 16), ())]
    for n, q in (('Sztorm', PK.sztorm()), ('Latająca Ryba', PK.ryba())): r(f'{n}: zapas do +5 g / −1,2 g', min(5 - q.pion.max(), q.pion.min() + 1.2), 0.0, 'g', f'{q.L / 1000:.1f} km, {q.v.max():.0f} m/s, {q.pion.min():.2f}…{q.pion.max():.2f} g'); r(f'{n}: miejsca, w których skład by stanął', -float(q.stop), 0.0, 'pkt')
    for n, Pt, Tt, Ut, Rt, (bo, do, go), bez in tory:
        for m, p in S.items():
            if any(q in m for q in bez): continue
            w, _ = _przeswit(M.Siec(p), p, Pt, Tt, Ut, Rt, bo, do, go, 40.0); j = int(w.argmin())
            if w[j] < 60: r(f'{n} ↔ {m}', w[j], 5.0, opis=f'x {Pt[j, 0]:.0f} g {Pt[j, 1]:.0f} h {Pt[j, 2]:.0f}')
        if n != 'Golfsztrom': w, kt = _przeswit(si, K['p'], Pt, Tt, Ut, Rt, bo, do, go, 40.0); r(f'{n} ↔ budowle miasta', min(w.min(), 99), 10.0)
    pal = M.chmura(trojkaty(BK.maszty())[0], 7.0)[0]; pal = pal[np.hypot(pal[:, 0] - PK.S[0], pal[:, 1] - PK.S[1]) < 1500]; sp = M.Siec(pal)
    for n, Pt, Tt, Ut, Rt, (bo, do, go), _ in tory[:3]: r(f'{n} ↔ maszty wielkiej kolejki', min(_przeswit(sp, pal, Pt, Tt, Ut, Rt, bo, do, go, 40.0)[0].min(), 99), 5.0)
    X = np.concatenate([p[::5] for p in S.values()]); _trasy(r, 'park', X, 0.0, 0.0); x, g = np.meshgrid(np.arange(PK.S[0] - 1100, PK.S[0] + 1100, 20.), np.arange(PK.S[1] - 1100, PK.S[1] + 1100, 20.)); m = U.park_lad(x, g) > 0; dal = np.maximum(np.maximum(-U.morze(x, g), U.palma_lad(x, g)), -1e3); r('cieśnina między wyspami parku a plażą i falochronem palmy', -float(dal[m].max()), 60.0)
    print('PODŁOGI I HOLOGRAMY'); ha = 0
    for n in W.PODLOGI: Kp = W.komorki(n); Q = Kp['Q']; d1, d2 = Q[:, 2] - Q[:, 0], Q[:, 3] - Q[:, 1]; a = .5 * np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 1e4; ha += a; r(f'podłoga „{n}”: zapas do limitu świecenia', W.UDZIAL_SPOKOJU - W.udzial(Kp, 3.0), 0.0, '', f'{a:.0f} ha, świeci {W.udzial(Kp, 3.0):.0%}'); (r(f'podłoga „{n}”: pas gracza', Q[..., 1].min() + 1060, 60.0) if Q[..., 1].min() < 0 else None)
    r('podłogi razem', ha, jedn='ha')
    for n in W.HOLOGRAMY:
        V = np.concatenate([W.trojkaty_hologramu(n, t)[0] for t in np.arange(0, 16, 1.0)]); r(f'hologram „{n}”: pas gracza', V[:, 1].min() + 1060, 60.0)
        if n == 'dno': r('hologram „dno”: niżej niż szyb okrętów', -1900 - V[:, 2].max(), 0.0)
    import rysunek
    kadry = [(x, rysunek.Oko(rysunek.kadr_gry(x))) for x in np.arange(0, 27001, 750.)]                      # napisy oczami gracza: największe litery w całości w kadrze 1920 × 1080
    for n in W.HOLOGRAMY:
        N = W.hologram(n, 3.0)['napisy']
        if not N: continue
        w = []
        for x, oko in kadry:
            px, py, z = oko.rzut(N[0][0])
            if z.min() > 300 and px.min() > 4 and px.max() < 1916 and py.min() > 4 and py.max() < 1076: w.append((float(np.ptp(py)), x))
        r(f'hologram „{n}”: litery w kadrze gry', max(w)[0] if w else 0, 16.0, 'px', f'przy x = {max(w)[1] / 1000:.1f} km' if w else '')
    f = W.trojkaty_hologramu('fortuna', 0.0, okret=400.0)[2][:, :3].max(); r('tarcza w Kole gaśnie przed okrętem: ile razy słabsza przy 400 m', W.trojkaty_hologramu('fortuna', 0.0)[2][:, :3].max() / f, 3.0, '×')
    p = M.REPO / '.tmp/miasto-rozrywki/projekt/kontrola-atrakcje.json'; p.write_text(json.dumps(dict(zle=r.zle, wyniki=r.W), ensure_ascii=False, indent=1), encoding='utf-8'); print('\nKONTROLA ATRAKCJI:', 'bez zastrzeżeń' if not r.zle else f'{r.zle} do poprawy'); return r.zle


if bpy is None: sys.exit(1 if atrakcje() else 0)

# ═══ W Blenderze: skrajnie toru i kanału, trójkąty ═════════════════════════════════════════════════════════════════════
bpy.ops.wm.read_factory_settings(use_empty=True)
import baza                                                                  # noqa: E402
import koncepcja as K                                                        # noqa: E402
import trasa                                                                 # noqa: E402
from blokada import MiejsceBudowy                                            # noqa: E402

RUCH = ('PN jachty', 'PN liniowce', 'PN promy', 'PN smugi', 'PN łodzie', 'PN kilwatery', 'PN regaty', 'PN ruch:', 'PN hologram')


def punkty(o):
    v = np.empty(3 * len(o.data.vertices), np.float32); o.data.vertices.foreach_get('co', v); M = np.array(o.matrix_world); return v.reshape(-1, 3).astype(float) @ M[:3, :3].T + M[:3, 3]


def main():
    baza.przygotuj('centrum'); K.zbuduj('centrum', baza, oko=np.asarray(K.KADRY['po_rampie']()['oko'], float)); W, zle, ident = [], [], None; bpy.context.view_layer.update()
    for o in baza._kolekcja('Miasto rozrywki').objects:
        mod = o.modifiers.get('Instancje') if o.type == 'MESH' else None; P = punkty(o); n, wz, prom, P_ = 1, o, 0.0, P
        if mod:
            ident = next(i.identifier for i in mod.node_group.interface.items_tree if i.name == 'Wzór'); wz = getattr(mod.properties.inputs, ident).value; n = len(P); s = np.empty(3 * n, np.float32); o.data.attributes['skala'].data.foreach_get('vector', s); s = s.reshape(-1, 3); b = np.array(wz.bound_box); prom = np.hypot(np.abs(b[:, 0]).max() * s[:, 0].max(), np.abs(b[:, 1]).max() * s[:, 1].max()); lo, hi = b[:, 2].min() * s[:, 2], b[:, 2].max() * s[:, 2]
        t = len(wz.data.polygons); W.append(dict(nazwa=o.name, sztuk=n, trojkaty_wzoru=t, razem=t * n))
        if o.name.startswith(RUCH) or o.name in ('PN mgła', 'PN drzewa'): continue
        x = trasa.R_RINGU * np.arctan2(P[:, 0], trasa.R_RINGU + P[:, 1]); y = np.hypot(P[:, 0], P[:, 1] + trasa.R_RINGU) - trasa.R_RINGU; z0, z1 = (P[:, 2] + lo, P[:, 2] + hi) if mod else (P[:, 2], P[:, 2]); os_, _ = trasa.os_tab(trasa.KM_KORONY + x / 1000)
        for nazwa, m in (('pas główny', (np.abs(y) - prom < 1000) & (z1 > os_ - 450) & (z0 < os_ + 700)), ('pasy boczne', (np.abs(np.abs(y) - 1550) - prom < 300) & (z1 > -3850) & (z0 < -3300)), ('strop tunelu', (np.abs(y) - prom < 2900) & (z0 < -2750))):
            if m.any(): zle.append((o.name, nazwa, int(m.sum()), [round(float(q)) for q in (x[m][0], y[m][0], z0[m][0])]))
    W.sort(key=lambda q: -q['razem']); s = sum(q['razem'] for q in W); print(f'\nrazem {s / 1e6:.1f} mln trójkątów w {len(W)} obiektach (bryła, bez poziomów uproszczonych)'); [print(f'{q["nazwa"]:34} {q["sztuk"]:7} × {q["trojkaty_wzoru"]:7} = {q["razem"] / 1e6:7.2f} mln') for q in W[:45]]
    print('\nSKRAJNIE:', 'wolne' if not zle else ''); [print('  ', q) for q in zle]; p = baza.WYNIKI.parents[1] / 'miasto-rozrywki/projekt/kontrola.json'; p.write_text(json.dumps(dict(skrajnie=zle, obiekty=W), ensure_ascii=False, indent=1), encoding='utf-8')


with MiejsceBudowy(): main()
