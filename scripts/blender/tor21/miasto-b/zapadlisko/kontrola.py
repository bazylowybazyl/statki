# ZAPADLISKO · kontrola liczbowa zestawu, bez Blendera: zwroty, dziury, trójkąty zerowe, kody, budżet, zgodność poziomów, styki z kanałem, prześwity.
#   python kontrola.py            wszystko (ok. minuty, gdy siatki są w pamięci)            python kontrola.py szybko     bez kadrów i prześwitów
# Kod wyjścia 1, gdy coś nie przechodzi. Uruchamia go też tests/miastoBZapadlisko.test.mjs.
import json
import math
import sys
import time
from pathlib import Path
import numpy as np

TU = Path(__file__).resolve().parent; sys.dont_write_bytecode = True; sys.path.insert(0, str(TU)); sys.stdout.reconfigure(encoding='utf-8')
import miejsca as M                                                          # noqa: E402
from miara import rzut                                                       # noqa: E402
import zestaw as Z                                                           # noqa: E402

U = M.U; T0 = time.time(); BLEDY = []
KODY = (0, .06, .11, .17, .23, .26, .35, .41, .44, .52, .61, .81, .85, .88, 1.0)      # kody z CZYTAJ.md i z umowy w grze, których tu wolno użyć
OTWARTE_Z = {'mur_': [(0, .1), (.6, .3), (-.6, .3)], 'polki': [(0, 1), (.5, .8), (-.5, .8)], 'row_kola': [(0, 1)], 'zapora': [(0, 1), (.4, .5)], 'bastion': [(0, 1), (.5, .8)], 'brama_dna': [(0, .2)], 'zp_nabrzeze': [(0, 1)], 'kurtyna_niecki': [(0, 1)]}


def blad(t): BLEDY.append(t); print('  ŹLE:', t)
def pokaz(t): print(f'[{time.time() - T0:5.1f} s] {t}', flush=True)


# ── Siatki ──
def siatki(C, R):
    """Zwroty, zera, NaN, kody, barwy, budżet."""
    for k, q in C.items():
        for p, s in enumerate(q['poziomy']):
            P, N, K, L = (s[a].astype(float) for a in ('poz', 'nor', 'kol', 'luna')); gd = f'{k}/{p}'
            if len(P) % 3 or not len(P): blad(f'{gd}: {len(P)} narożników'); continue
            if not all(np.isfinite(a).all() for a in (P, N, K, L)): blad(f'{gd}: NaN')
            t = P.reshape(-1, 3, 3); w = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); d = np.linalg.norm(w, axis=1); zero = int((d < 1e-4).sum()); zwrot = ((w * N.reshape(-1, 3, 3).mean(1)).sum(1) < -.15 * d).sum()
            if zero > len(t) * .002 + 1: blad(f'{gd}: {zero} trójkątów zerowych')
            if zwrot: blad(f'{gd}: {zwrot} trójkątów nawiniętych przeciw normalnej')
            if np.abs(np.linalg.norm(N, axis=1) - 1).max() > .02: blad(f'{gd}: normalne nie są jednostkowe')
            a = K[:, 3].reshape(-1, 3); obce = np.unique(a[:, 0].round(3)[np.abs(a[:, :1] - np.array(KODY)).min(1) > .004])
            if len(obce): blad(f'{gd}: kody spoza umowy {obce[:5]}')
            if (np.ptp(a, axis=1) > 1e-4).any(): blad(f'{gd}: kod zmienia się wewnątrz trójkąta')
            if K.min() < 0 or K[:, :3].max() > 1.0001 or L.min() < 0 or L.max() > 4: blad(f'{gd}: barwa {K.min():.3f}…{K[:, :3].max():.3f}, łuna do {L.max():.2f}')
        n = [len(s['poz']) // 3 for s in q['poziomy']]; b = q['opis']['budzet']
        if n[0] > b * 1.02: blad(f'{k}: {n[0]} trójkątów, budżet {b}')
        if not n[0] >= n[1] >= n[2]: blad(f'{k}: poziomy {n} nie maleją')
        for e in q['ekrany']:
            uv = e['siatka']['uv']
            if uv is None or uv[:, 1].min() < -1e-3 or uv[:, 1].max() > 1.001: blad(f'{k}: ekran {e["nazwa"]} bez poprawnego uv')
    for k in set(R) - set(C):
        if not any(k.startswith(w.split('_{')[0]) for w in Z.NAZWY_BUDYNKOW.values()): blad(f'rozstaw() ma nieznane id {k}')


# ── Poziomy: sylwetka i średnia barwa z kierunków, z których model widać ──
def poziomy(C):
    zle = 0
    for k, q in C.items():
        if k in ('zaulek_pod_fala', 'kurtyna_woda') or 'latarnia' in k or k.startswith(('mur_zloty', 'mur_bursztyn')) or k in ('zp_trawnik_1', 'zp_trawnik_2', 'zp_trawnik_3'): continue                       # sala oglądana od środka; lampa ma od pół do dwóch pikseli; trzy światła muru i cztery trawniki to ta sama bryła
        kier = next((v for a, v in OTWARTE_Z.items() if k.startswith(a)), [(0, .35), (1.6, .35), (3.2, .6), (.8, 1.2)]); ob, wn = 0.0, 0.0
        if k.startswith(('polki', 'zapora', 'row_kola', 'brama')):                                    # model patrzy ku środkowi przepaści, kierunek zależy od miejsca
            s = Z.SRODKI[k]; b = math.atan2(U.ZAPAD['g'] - s[1], U.ZAPAD['x'] - s[0]); kier = [(b + math.pi / 2 + a, .5 * e) for a, e in kier]
            if k == 'row_kola': kier = [(math.radians(U.OS + 90) - math.pi / 2 + .0 + math.pi / 2, .9)]
        W = {1: [], 2: []}; D = {1: [], 2: []}
        for ki in kier:
            m0, d0, n0, _, ok = rzut(q['poziomy'][0], ki, 110)
            for p in (1, 2): m, d, n, _, _ = rzut(q['poziomy'][p], ki, 110, ok); W[p].append((m & m0).sum() / max(1, (m | m0).sum())); D[p].append(max(np.abs(d - d0).max(), np.abs(n - n0).max()))
        for p, prog, prog_b in ((1, .85, .085), (2, .66, .13)):
            w, d = float(np.mean(W[p])), float(np.mean(D[p])); drobne = k.startswith(('zp_stragany', 'zp_sterta', 'zp_zuraw', 'zp_mostek', 'zp_schodnia', 'zp_staw', 'skupisko', 'zp_winda'))
            if w < prog - .36 * drobne: blad(f'{k}: poziom {p} trzyma sylwetkę w {w:.0%}'); zle += 1
            if d > prog_b * (1.6 if drobne else 1): blad(f'{k}: poziom {p} ma inną średnią barwę ({d:.3f})'); zle += 1
    pokaz(f'poziomy porównane: {zle} zastrzeżeń')


# ── Styki i prześwity ──
def styki(C):
    """Ściana kanału: bok bastionu ma zakrywać cały przekrój sąsiedniego przęsła (pomiar z orbita-21.glb), a wierzchy mają leżeć na tych samych wysokościach."""
    import struct
    f = open(Z.REPO / 'assets/terra-nova/orbita-21.glb', 'rb'); f.read(12); n, _ = struct.unpack('<II', f.read(8)); j = json.loads(f.read(n)); n2, _ = struct.unpack('<II', f.read(8)); b = f.read(n2); X = {}
    for nd in j['nodes']:
        if nd.get('name') in ('Pylon', 'Pasaz', 'Taras-0', 'Taras-1', 'Taras-2', 'Taras-3', 'Wneka-0', 'Wneka-1', 'Wneka-2'): a = j['accessors'][j['meshes'][nd['mesh']]['primitives'][0]['attributes']['POSITION']]; v = j['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 12); X[nd['name']] = np.array([np.frombuffer(b, '<f4', 3, o + i * st) for i in range(a['count'])]) * (1000 if a.get('max', [0])[0] < 20 else 1)
    kr = 1891.958; wym = {}
    for n_, p in X.items(): e = p[np.abs(np.abs(p[:, 0]) - np.abs(p[:, 0]).max()) < 12]; e = e[e[:, 2] > -2600]; wym[n_] = (-2160 - e[:, 1].max(), -2160 - e[:, 1].min(), e[:, 2].min() + 419, e[:, 2].max() + 419)      # g od–do, h od–do przy krawędzi modułu
    for id_, zn in (('bastion_zach', -1), ('bastion_wsch', 1)):
        s, p = Z.SRODKI[id_], C[id_]['poziomy'][0]['poz'].astype(float); p = p + s; x0 = U.ZAPAD['x'] + zn * 2.5 * kr; t = p.reshape(-1, 3, 3); m = (np.ptp(t[:, :, 0], axis=1) < .5) & (zn * (t[:, 0, 0] - x0) > 8); sc = t[m]      # ściany boczne filara, po stronie sąsiada
        if not len(sc): blad(f'{id_}: filar styku nie dochodzi do granicy przęsła'); continue
        for n_, (g0, g1, h0, h1) in wym.items():
            G, H = np.meshgrid(np.linspace(max(g0, -985), min(g1, 15) - 1, 14), np.linspace(h0 + 1, h1 - 6, 14)); ok = np.zeros(G.shape, bool)
            for q in sc: a, b_, c = q[:, 1:]; f_ = lambda u, v: (v[0] - u[0]) * (H - u[1]) - (v[1] - u[1]) * (G - u[0]); e = np.stack([f_(a, b_), f_(b_, c), f_(c, a)]); ok |= (e >= -1e-6).all(0) | (e <= 1e-6).all(0)
            if ok.mean() < .97: blad(f'{id_}: bok filara zakrywa {ok.mean():.0%} przekroju {n_} (g {g0:.0f}…{g1:.0f}, h {h0:.0f}…{h1:.0f})')
    pokaz('styki z kanałem: ' + ', '.join(f'{k} g {v[0]:.0f}…{v[1]:.0f} h {v[2]:.0f}…{v[3]:.0f}' for k, v in wym.items() if k in ('Pylon', 'Pasaz')))


def chmura(C, R, krok=9.0, poziom=1, bez=()):
    """Punkty wszystkich moich egzemplarzy w planie i numer modelu."""
    W, N, naz = [], [], []
    for k, r in R.items():
        if k not in C or k.startswith(bez): continue
        p = C[k]['poziomy'][poziom]['poz'].astype(float).reshape(-1, 3, 3); d = np.maximum(np.linalg.norm(p[:, 1] - p[:, 0], axis=1), np.maximum(np.linalg.norm(p[:, 2] - p[:, 0], axis=1), np.linalg.norm(p[:, 2] - p[:, 1], axis=1))); n = np.clip(np.ceil(d / krok), 1, 160).astype(int); S = []
        for e in np.unique(n): m = n == e; i, j = np.meshgrid(np.arange(e), np.arange(e)); z = i + j < e; a, b = (i[z] + 1 / 3) / e, (j[z] + 1 / 3) / e; q = p[m]; S.append((q[:, None, 0] + a[None, :, None] * (q[:, None, 1] - q[:, None, 0]) + b[None, :, None] * (q[:, None, 2] - q[:, None, 0])).reshape(-1, 3))
        S = np.concatenate(S); S = S[np.unique(np.floor(S / (krok * .6)).astype(int), axis=0, return_index=True)[1]]
        for e in r: c, s = math.cos(math.radians(e[3])), math.sin(math.radians(e[3])); y, z = (e[6], e[7]) if len(e) > 7 else (1, 1); q = S * (e[4], e[4] * y, e[4] * z); W.append(np.column_stack([e[0] + q[:, 0] * c - q[:, 1] * s, e[1] + q[:, 0] * s + q[:, 1] * c, e[2] + q[:, 2]]).astype(np.float32)); N.append(np.full(len(q), len(naz), np.int16))
        naz.append(k)
    return np.concatenate(W), np.concatenate(N), naz


def przeswity(C, R):
    """Skrajnia wielkiej kolejki, obręcz i gondole Koła, wolny szyb okrętów, wolna woda pasa gracza."""
    import kolejka as F
    P, N, naz = chmura(C, R, bez=('kurtyna_kolnierz', 'zaulek', 'kurtyna_woda', 'zp_latarnia', 'zp_trawnik')); pokaz(f'chmura {len(P) / 1e6:.1f} mln punktów'); q, a = M.qa(P[:, 0], P[:, 1])
    s = np.arange(F.s_zn('grzbiet'), F.s_zn('kurtyna') - 110, 9.0); T, Tk, Rk, Gk = F.ramka(s); lo, hi = T.min(0) - 70, T.max(0) + 70; m = ((P > lo) & (P < hi)).all(1); B, nb = P[m].astype(float), N[m]
    for i in range(0, len(s), 4):
        d = B - T[i]; w = np.abs(d @ Tk[i]) < 20
        if w.any():
            b, h = d[w] @ Rk[i], d[w] @ Gk[i]; z = (np.abs(b) < 21 + 6) & (h > -38 - 6 - F.sierp(s[i])) & (h < 16 + 6)
            if z.any(): blad(f'skrajnia kolejki w ({T[i][0]:.0f}, {T[i][1]:.0f}, {T[i][2]:.0f}): {sorted({naz[e] for e in nb[w][z]})}')
    u, v = M.od_kola(P[:, 0], P[:, 1]); r = np.hypot(v, P[:, 2] - U.KOLO['h']); z = (np.abs(u) < 134) & (r > 1690) & (r < 1917) | (np.abs(u) < 95) & (r > 1500) & (r < 1690) & (P[:, 2] < 900)
    if z.any(): blad(f'obręcz Koła i gondole: {({naz[e]: int((N[z] == e).sum()) for e in np.unique(N[z])})}')
    z = (np.abs(P[:, 0] - 9900) < 1500) & (q < M.PIETRA[3][0] - M.GZYMS - .012) & (P[:, 2] > -1840) & (P[:, 2] < 26) & (P[:, 1] > M.G_CIECIA)
    if z.any(): blad(f'wolny szyb okrętów: {({naz[e]: int((N[z] == e).sum()) for e in np.unique(N[z])})}')
    z = P[:, 1] < -1062
    if z.any(): blad(f'pas gracza (|y| < 1100): {({naz[e]: int((N[z] == e).sum()) for e in np.unique(N[z])})}')
    pr = np.hypot(P[:, 0] - U.PRZYSTAN[0], P[:, 1] - U.PRZYSTAN[1]); prom = np.interp(P[:, 2], [-2175, -2010, -1700, -1250, -760, -430, -190, -60, -8, 40], [300, 190, 110, 78, 74, 96, 190, 330, 418, 424]); z = (pr < prom + 4) & (P[:, 2] < 40) & ~np.isin(N, [i for i, n in enumerate(naz) if n.startswith(('polki', 'zp_nabrzeze', 'mur_'))])      # mur stoi 180 m za trzonem, galerie sięgają do niego
    if z.any(): blad(f'trzon Przystani Zero: {({naz[e]: int((N[z] == e).sum()) for e in np.unique(N[z])})}')
    pokaz('prześwity: kolejka, Koło, szyb okrętów, pas gracza, Przystań Zero')


def cudze(C, R):
    """Moje domy, schody i statki wobec prawdziwych brył Koła i kolejki z ostatniego eksportu (gdy jest): te same kostki 8 m."""
    import podglad as Q
    P, N, naz = chmura(C, R, bez=('polki', 'row_kola', 'mur_', 'kurtyna', 'zaulek', 'zp_latarnia', 'zp_trawnik', 'zapora', 'zp_nabrzeze', 'bastion', 'brama')); kl = lambda p: (np.floor(p[:, 0] / 8).astype(np.int64) << 40) + (np.floor(p[:, 1] / 8).astype(np.int64) << 20) + np.floor(p[:, 2] / 8).astype(np.int64) + (1 << 18); mk = kl(P); o = np.argsort(mk); mk = mk[o]; ile = 0
    for cz in ('kolo', 'kolejka'):
        for id_, w in (Q.surowe(cz) or {}).items():
            r = w['miejsca']
            if not len(r) or id_.startswith('gondola'): continue
            r = r[np.hypot((r[:, 0] - 9900) / 3500, (r[:, 1] + 620) / 4100) < 1.05]
            if not len(r): continue
            Q.wczytaj_surowy(w, id_); D, _, _ = chmura({id_: w}, {id_: r}); d = np.unique(kl(D)); i = np.searchsorted(mk, d); i[i == len(mk)] = 0; t = d[mk[i] == d]
            if len(t) > 3: m = np.isin(mk, t); s = P[o][m]; blad(f'{id_} ({cz}) wchodzi w {({naz[e]: int((N[o][m] == e).sum()) for e in np.unique(N[o][m])})} przy x {s[:, 0].min():.0f}…{s[:, 0].max():.0f}, g {s[:, 1].min():.0f}…{s[:, 1].max():.0f}, h {s[:, 2].min():.0f}…{s[:, 2].max():.0f}')
            ile += 1
    pokaz(f'bryły innych części: {ile} modeli')


def kadry():
    """Tyły ścian w kadrach gry: gracz nie może zajrzeć do środka bryły."""
    import podglad as Q
    for n, u in Q.tyly(('zapadlisko', 'bast3', 'sierp', 'srodek', 'brama2', 'bastion_z', 'bastion_w', 'row', 'wrak')).items():
        if u > .006: blad(f'kadr {n}: {u:.1%} pikseli to tyły ścian')


def main():
    szybko = 'szybko' in sys.argv; C, R = Z.czesci(), Z.rozstaw(); pokaz(f'{len(C)} modeli, {sum(map(len, R.values()))} egzemplarzy'); siatki(C, R); pokaz('siatki'); poziomy(C); styki(C)
    if not szybko: przeswity(C, R); cudze(C, R); kadry()
    n = {p: sum(len(C[k]['poziomy'][p]['poz']) // 3 * len(r) for k, r in R.items() if k in C) for p in range(3)}; pokaz(f'trójkąty wszystkich egzemplarzy na poziomach: {n}'); print('KONTROLA: ' + (f'{len(BLEDY)} BŁĘDÓW' if BLEDY else 'bez zastrzeżeń')); sys.exit(bool(BLEDY))


if __name__ == '__main__': main()
