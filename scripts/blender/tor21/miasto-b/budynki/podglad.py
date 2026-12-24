# BUDYNKI MIASTA B · obraz wypieku w studiu stylu (Blender, ta sama scena, światło i kadry co w wspolne_studio.py), dowolny poziom.
#   "$B" -b --factory-startup --python-exit-code 1 --python podglad.py -- budynek=wir poziom=0 kadr=1km,6km pora=dzien,noc szer=960 probki=24
#   … budynek=wir,meduza,wachlarz  — kilka budynków w jednym procesie;   poziomy=1 — trzy poziomy obok siebie;   3km=1 dokłada kadr z kanału z 3 km
# Kadry i pory jak w studiu. Wynik: .tmp/miasto-b/budynki/obrazy/<id>-p<poziom>/
import sys
from pathlib import Path
import numpy as np
TU = Path(__file__).resolve().parent
sys.path.insert(0, str(TU.parents[1] / 'koncepcje/rozrywka-budynki'))
import wspolne_studio as S  # noqa: E402  (czyści scenę, ustawia ścieżki, czyta ARG)
import bpy  # noqa: E402
sys.path.insert(0, str(TU)); import wypiek  # noqa: E402
S.WYNIKI = S.baza.REPO / '.tmp/miasto-b/budynki/obrazy'
WODNE = dict(manta='taras', lodzik='woda', krople='woda', pomost_mariny='woda', palec_mariny='woda')


def siatka(z, n):
    *lo, sk = z[n + '.o']; p = (z[n + '.p'].astype(float) * sk + lo).astype('f4'); nn = z[n + '.n'].astype('f4') / 127; k = z[n + '.k'][z[n + '.i']].copy(); a = k[:, 3]; k[np.abs(a - .52) < .004, 3] = .61
    me = S.baza.siatka(n, p, np.arange(len(p)), [('Color', 'FLOAT_COLOR', k)], S.baza.material_kodow(), plaskie=False); me.shade_smooth(); me.normals_split_custom_set(nn.tolist()); return me


class Modul:
    def __init__(self, id_):
        self.id = id_; import importlib, odlew; m = wypiek.LISTA.get(id_) or wypiek.ZAPAS[id_]; sys.path.insert(0, str(TU / 'nowe')); o = importlib.import_module(m[0]).OPIS; self.OPIS = {**o, 'budzet': m[3]}
    def zbuduj(self, teren='taras', **_):
        W = []; po = [0, 1, 2] if S.ARG.get('poziomy') == '1' else [int(S.ARG.get('poziom', 0))]
        with np.load(TU / f'wypiek/{self.id}.npz') as z:
            szer = float(np.ptp(z['p0.p'][:, 0]) * z['p0.o'][3]) * 1.12
            for j, i in enumerate(po):
                for n in [f'p{i}'] + (['sz'] if i == 0 and 'sz.p' in z.files else []):
                    me = siatka(z, n); o = bpy.data.objects.new(f'{self.id} {n}', me); W.append(o)
                    if j: me.transform(S.Vector.__class__ and __import__('mathutils').Matrix.Translation((-(j * szer), 0, 0)))
                D = z['drzewa'].reshape(-1, 10).copy()
                if len(D) and i < 2: D[:, 0] -= j * szer; S.DRZEWA.append(D)
            for i, n in enumerate(z['ekrany']):
                me = siatka(z, f'e{i}'); uv = me.uv_layers.new(name='UVMap').uv; q = z[f'e{i}.u'].copy(); q[:, 1] = 1 - q[:, 1]; uv.foreach_set('vector', q.astype('f4').ravel()); o = bpy.data.objects.new('Ekran · ' + str(n), me); o['ekran'] = True; o['plansza'] = 'fala' if self.id == 'manta' else 'karty' if self.id == 'wir' else 'cekiny'; o['moc'] = .62; o['wys'] = float(np.ptp(z[f'e{i}.p'][:, 2]) * z[f'e{i}.o'][3]); W.append(o)
            for q in z['lampy'].reshape(-1, 12).tolist(): S.E.lampa(q[:3], q[3:6], q[6], q[7:9], q[9:12])
        return W


def main():
    ids = S.ARG['budynek'].split(','); moj = S.ARG.get('moj', '')
    for id_ in ids:
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        S.DRZEWA.clear(); S.ARG['budynek'] = id_; m = Modul(id_); S.wczytaj = lambda n: m; H = 0
        with np.load(TU / f'wypiek/{id_}.npz') as z: H = float((z['p0.p'][:, 2].astype(float) * z['p0.o'][3] + z['p0.o'][2]).max())
        S.ARG['moj'] = ';'.join(q for q in (moj, f'3km:-1900,2300,1050:0,0,{H * .38:.0f}:{34 if H > 500 else 22}' if S.ARG.get('3km') == '1' else '') if q)
        if 'kadr' not in S.ARG and S.ARG['moj']: S.ARG['kadr'] = ''
        S.main(); kat = S.WYNIKI / id_; nowy = S.WYNIKI / f"{id_}-p{'012' if S.ARG.get('poziomy') == '1' else S.ARG.get('poziom', 0)}"; nowy.mkdir(parents=True, exist_ok=True)
        for f in kat.glob('*'): f.replace(nowy / f.name)
        kat.rmdir()


if __name__ == '__main__':
    with S.MiejsceBudowy(ile=2, log=S.log): main()
