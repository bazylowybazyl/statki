"""PORTY RINGU C: wycięcie spodów schowanych w kadłubie (H02, R01, M03, P04), bez Blendera (numpy).

Pod portami idzie tunel szybkiej kolei, a ich fundamenty stały dotąd w środku zamkniętego kadłuba, gdzie nikt ich nie widzi.
Wypada tylko to, co W CAŁOŚCI leży we wnętrzu (`WNETRZE`). Trójkąt, który z wnętrza wychodzi na zewnątrz (płyty kila), zostaje przecięty
na boku `CIECIE`, też jeszcze w środku kadłuba. Reszta — kil i galerie widziane z orbity — zostaje co do trójkąta: te same wierzchołki,
barwy i kolejność. Wycięte kawałki idą do osobnych siatek `<port>-Spod`: dawny mały ring (F2, dawny układ planet) ma cieńszy kadłub
i widać na nim, jak fundamenty łączą porty z habitatem, więc tylko tam `portyC.js` je dokłada.
Wołane z `porty-ringu-c.py` po eksporcie, działa też samo na gotowym pliku; plik już wycięty zostaje bez zmian.

  python scripts/blender/porty_spody.py assets/porty-c.glb assets/terra-nova/porty-c.montaz.json [wynik.glb wynik.json]
"""
import json
import struct
import sys
from pathlib import Path
import numpy as np

PORTY = ('H02', 'R01', 'M03', 'P04')      # R01-Arc i R01-Tunel stoją nad pokładem
ODSUNIECIE = 2060.0                       # bok = y modelu + 2060 (`lukTN.js`)
CIECIE = 7000.0                           # za rezerwą na tor z zachodu (bok 4450…6950)
# Wnętrze zamkniętego kadłuba [bok, z], z zapasem 40 m od blachy z boku i od spodu, 58 m pod pokładem (−842), 20 m pod dnem kanału (−2700)
# i 26 m za ścianą kanału. Przekrój kadłuba liczy `korpusOrbity21`; zgodności pilnuje `tests/portySpody.test.mjs`.
WNETRZE = np.array([(1700, -900), (10560, -900), (11160, -1140), (11465, -1140), (11760, -1385), (11760, -2520), (10385, -3860), (8215, -3860),
                    (7010, -4308), (-6000, -4308), (-6000, -2720), (1700, -2720)], float)


def _wewnatrz(b, z):
    w = np.zeros(b.shape, bool)
    for (a, c), (d, e) in zip(WNETRZE, np.roll(WNETRZE, 1, 0)):
        if c != e: w ^= ((c > z) != (e > z)) & (b < (d - a) * (z - c) / (e - c) + a)
    return w


def _przecina(b, z):
    """Czy bok trójkąta (n, 3) przecina krawędź wnętrza: przy wszystkich rogach w środku to jedyny sposób, żeby z niego wyjść."""
    w = np.zeros(len(b), bool); kr = lambda ax, ay, bx, by, cx, cy: (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    for i in range(3):
        j = (i + 1) % 3
        for (px, py), (qx, qy) in zip(WNETRZE, np.roll(WNETRZE, -1, 0)):
            d1, d2 = kr(px, py, qx, qy, b[:, i], z[:, i]), kr(px, py, qx, qy, b[:, j], z[:, j])
            d3, d4 = kr(b[:, i], z[:, i], b[:, j], z[:, j], px, py), kr(b[:, i], z[:, i], b[:, j], z[:, j], qx, qy)
            w |= (d1 * d2 <= 0) & (d3 * d4 <= 0)
    return w


def schowane(P):
    """P (n, 3, 3) w metrach modelu → trójkąty w całości we wnętrzu kadłuba."""
    b, z = P[:, :, 1] + ODSUNIECIE, P[:, :, 2]
    return _wewnatrz(b, z).all(1) & ~_przecina(b, z)


def _utnij(w, blizej):
    """Część wielokąta za cięciem (od strony kosmosu) albo, gdy `blizej`, przed nim. Wierzchołek: 3 pozycja [m], 3 normalna, 4 barwa."""
    r, zn, y = [], -1 if blizej else 1, CIECIE - ODSUNIECIE
    for a, c in zip(w, w[1:] + w[:1]):
        da, dc = zn * (a[1] - y), zn * (c[1] - y)
        if da >= 0: r.append(a)
        if da * dc < 0: r.append(a + (c - a) * (da / (da - dc)))
    return r


TYPY = {5126: '<f4', 5123: '<u2', 5125: '<u4'}
SKLAD = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}


def _glb(plik):
    b = Path(plik).read_bytes(); n = struct.unpack_from('<I', b, 12)[0]; return json.loads(b[20:20 + n]), b[28 + n:]


def _tablica(J, B, nr):
    a = J['accessors'][nr]; v = J['bufferViews'][a['bufferView']]; k = SKLAD[a['type']]
    t = np.frombuffer(B, TYPY[a['componentType']], a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)); return t.reshape(-1, k) if k > 1 else t


class _Siatka:
    """Wierzchołki portu razem z dopisanymi na cięciu i lista trójkątów; nieużyte wierzchołki wypadają przy zapisie."""
    def __init__(s, p, n, c): s.p, s.n, s.c, s.nowe = p, n, c, []

    def wachlarz(s, w):
        """Dopisuje wielokąt i zwraca jego trójkąty."""
        k = len(s.p) + len(s.nowe); s.nowe += w; return [(k, k + i, k + i + 1) for i in range(1, len(w) - 1)]

    def pelne(s):
        if not s.nowe: return s.p, s.n, s.c
        w = np.array(s.nowe); n = w[:, 3:6] / np.maximum(np.linalg.norm(w[:, 3:6], axis=1, keepdims=True), 1e-9)
        return np.concatenate([s.p, (w[:, :3] / 1000).astype('<f4')]), np.concatenate([s.n, n.astype('<f4')]), np.concatenate([s.c, np.round(w[:, 6:]).astype('<u2')])

    def gotowa(s, T):
        I = np.asarray(T, np.int64).ravel(); p, n, c = s.pelne(); uz = np.zeros(len(p), bool); uz[I] = True; nr = np.cumsum(uz) - 1
        return p[uz], n[uz], c[uz], nr[I].astype('<u4' if uz.sum() > 65535 else '<u2')


def _pudlo(p, T): q = p[np.asarray(T).ravel()].astype(float) * 1000; return [round(float(v), 2) for v in (*q.min(0), *q.max(0))]


def _wytnij_port(id, p, n, c, idx, M, log):
    """→ (siatka portu, jego podział, siatka wyciętych spodów, jej podział)."""
    s = _Siatka(p, n, c); tr = idx.reshape(-1, 3).astype(np.int64); P = p[tr].astype(float) * 1000; wypada = schowane(P); b = P[:, :, 1]; spod = list(tr[wypada])
    naroznik = lambda i: np.concatenate([p[i].astype(float) * 1000, n[i], c[i]]); w_metrach = lambda T: np.array([s.nowe[i - len(p)][:3] / 1000 for i in T], '<f4').astype(float) * 1000
    zamiast = {}      # numer przeciętego trójkąta → trójkąty, które z niego zostały
    for t in np.flatnonzero(~wypada & (b.min(1) + ODSUNIECIE < CIECIE - .5) & (b.max(1) + ODSUNIECIE > CIECIE + .5)):
        w = [naroznik(i) for i in tr[t]]; q = _utnij(w, True); srodek = np.array([(q[0][:3], q[i][:3], q[i + 1][:3]) for i in range(1, len(q) - 1)]); srodek[:, :, 1] = np.minimum(srodek[:, :, 1], CIECIE - ODSUNIECIE - 1e-3)
        if not schowane(srodek).all(): continue
        zostaje = []; spod += s.wachlarz(q)
        for T in s.wachlarz(_utnij(w, False)): (spod if schowane(w_metrach(T)[None])[0] else zostaje).append(T)
        zamiast[t] = zostaje
    czesci, wszystkie, start = {}, [], 0; pelne = None
    for kod, q in M.items():
        a, e = q['start'] // 3, (q['start'] + q['ile']) // 3; ciete = [t for t in sorted(zamiast) if a <= t < e]; zost = ~wypada[a:e]; zost[[t - a for t in ciete]] = False
        T = np.concatenate([tr[a:e][zost], np.array([x for t in ciete for x in zamiast[t]], np.int64).reshape(-1, 3)]); czesci[kod] = dict(q, start=start, ile=int(T.size)); start += T.size; wszystkie.append(T)
        if not len(T): raise ValueError(f'{id}/{kod}: część wypadła w całości')
        if not zost.all():
            pelne = s.pelne()[0] if pelne is None else pelne; czesci[kod]['pudlo'] = _pudlo(pelne, T); log(f'{id}/{kod}: {e - a} → {len(T)} trójkątów, przeciętych {len(ciete)}')
    spod = np.array(spod, np.int64); return s.gotowa(np.concatenate(wszystkie)), czesci, s.gotowa(spod), dict(spod=dict(start=0, ile=int(spod.size), pudlo=_pudlo(s.pelne()[0], spod)))


def wytnij(plik, montaz, wynik=None, wynik_montazu=None, log=print):
    J, B = _glb(plik); M = json.loads(Path(montaz).read_text(encoding='utf-8')); siatki = {}
    for w in J['nodes']:
        pr = J['meshes'][w['mesh']]['primitives'][0]; siatki[w['name']] = tuple(_tablica(J, B, k) for k in (*(pr['attributes'][q] for q in ('POSITION', 'NORMAL', 'COLOR_0')), pr['indices']))
    if any(k.endswith('-Spod') for k in siatki): log('spody portów: plik już wycięty'); return 0
    ubylo = 0
    for id in PORTY:
        przed = len(siatki[id][3]) // 3; siatki[id], M[id], siatki[id + '-Spod'], M[id + '-Spod'] = _wytnij_port(id, *siatki[id], M[id], log); ubylo += przed - len(siatki[id][3]) // 3
    acc, bv, dane, od, siec = [], [], [], 0, []
    for id, tab in siatki.items():
        nr = []
        for t, typ, sklad in zip(tab, (5126, 5126, 5123, 5125 if tab[3].dtype.itemsize == 4 else 5123), ('VEC3', 'VEC3', 'VEC4', 'SCALAR')):
            t = np.ascontiguousarray(t); a = dict(bufferView=len(bv), componentType=typ, count=len(t), type=sklad)
            if t is tab[0] or (sklad == 'VEC3' and not nr): a.update(max=[float(x) for x in t.max(0)], min=[float(x) for x in t.min(0)])
            if sklad == 'VEC4': a['normalized'] = True
            bv.append(dict(buffer=0, byteLength=t.nbytes, byteOffset=od, target=34963 if sklad == 'SCALAR' else 34962)); dane.append(t.tobytes() + b'\0' * (-t.nbytes % 4)); od += len(dane[-1]); nr.append(len(acc)); acc.append(a)
        siec.append(dict(name=id, primitives=[dict(attributes=dict(POSITION=nr[0], NORMAL=nr[1], COLOR_0=nr[2]), indices=nr[3])]))
    J.update(scenes=[dict(name='Scene', nodes=list(range(len(siec))))], nodes=[dict(mesh=i, name=q['name']) for i, q in enumerate(siec)], meshes=siec, accessors=acc, bufferViews=bv, buffers=[dict(byteLength=od)])
    j = json.dumps(J, ensure_ascii=False, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    Path(wynik or plik).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + od) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', od, b'BIN\0') + b''.join(dane))
    Path(wynik_montazu or montaz).write_text(json.dumps(M, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    log(f'spody portów: ubyło {ubylo} trójkątów'); return ubylo


if __name__ == '__main__': wytnij(*sys.argv[1:5])
