# OKRĘTY I BROŃ Z GRY. Siatki odczytuje dekoduj.mjs; tu dostają tworzywa z GLB, kule laserowe na wieńcach (macierze z plyty.json) i pozę w osiach ringu.
import json
import numpy as np
import bpy
from warsztat import DANE, GRA
import modele
from bryly import Bufor, norm

modele.DANE[0] = DANE
KATALOG = {'velox': 'fregata-tn-aquila', 'niszczyciel': 'niszczyciel-tn-aquila', 'pancernik': 'pancernik-tn-aquila', 'aquila': 'supercapital-tn', 'augusta': 'augusta-tn'}
JEDNOSTKA = {'augusta': .003}                                       # km na jednostkę modelu; pozostałe modele są w metrach
WIENIEC = {'tnGlowna': 36.18, 'tnBateria': 16.08, 'tnDzialko': 6.4}  # bronie.js: WIENIEC_TN
RODZAJ = {'tnwielka': 'tnGlowna', 'tnglowna': 'tnGlowna', 'tnbateria': 'tnBateria', 'tndzialko': 'tnDzialko'}
_mat, _me = {}, {}


def _obr(v): return np.column_stack([v[:, 0], -v[:, 2], v[:, 1]])     # GLB (+Y góra) → +X dziób, +Y lewa burta, +Z góra


def tworzywo(m, silniki=0.0, swiatla=1.0):
    """Farba z GLB. `silniki` 0 — okręt wyłączony, 1 — żar pełny."""
    k = (m['nazwa'], tuple(m['barwa']), silniki, swiatla)
    if k in _mat: return _mat[k]
    x = bpy.data.materials.new(m['nazwa']); x.use_nodes = True; b = x.node_tree.nodes['Principled BSDF']; e = np.array(m['emisja'], float); n = m['nazwa'].lower(); zar = any(q in n for q in ('zar', 'rdzen', 'blask')); e = e * (silniki if zar else swiatla); kol = np.array(m['barwa'][:3]) * (.12 if zar and silniki < .05 else 1)
    b.inputs['Base Color'].default_value = (*kol, 1); b.inputs['Metallic'].default_value = min(m['metal'], .7); b.inputs['Roughness'].default_value = max(m['szorst'], .26)
    if 'kosc' in n or 'popiel' in n or 'piora' in n: b.inputs['Coat Weight'].default_value = .25; b.inputs['Coat Roughness'].default_value = .15
    if e.max() > 0: b.inputs['Emission Color'].default_value = (*(e / e.max()), 1); b.inputs['Emission Strength'].default_value = min(float(e.max()), 9.0)
    _mat[k] = x; return x


def _siatka(nazwa, P, N, I, M, mats):
    uz, od = np.unique(I, return_inverse=True); um, nm = np.unique(M, return_inverse=True); return modele.siatka(nazwa, P[uz], N[uz], np.ones((len(uz), 4)), od.reshape(-1, 3), nm, [mats[i] for i in um])


def czesc_glb(nazwa, obrot=True, silniki=0.0):
    """Cały plik jako jedna siatka w metrach (broń, statki, myśliwiec)."""
    if nazwa not in _me: q, P, N, C, I, M = modele.surowe(nazwa); _me[nazwa] = _siatka(nazwa, _obr(P) if obrot else P, _obr(N) if obrot else N, I, M, [tworzywo(m, silniki) for m in q['materialy']])
    return _me[nazwa]


def bron(okret, bez=lambda p, r: False):
    """Miejsca kul i działek: (rodzina, macierz 4 × 4 w ramie okrętu, jednostki modelu)."""
    wy = []
    for o in json.loads((GRA / f'assets/statki-szkielet/{KATALOG[okret]}/plyty.json').read_text(encoding='utf-8'))['obiekty']:
        if not o['nazwa'].startswith('czesc__bron-'): continue
        r = o['nazwa'][12:].split('-')[0]; f = RODZAJ.get(r)
        if not f: continue
        M = np.array(o['transformacja']['macierz'], float) if o.get('transformacja') else np.eye(4)
        if not o.get('transformacja'): M[:3, 3] = o['srodek']
        k = o['wieniec'] / WIENIEC[f] if o.get('wieniec') else o.get('skala', 1); R = M[:3, :3] / np.linalg.norm(M[:3, :3], axis=0); a = o.get('kursSpoczynkowy') or 0; c, s = np.cos(a), np.sin(a); Q = np.eye(4); Q[:3, :3] = R @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) * k; Q[:3, 3] = M[:3, 3]
        if not bez(M[:3, 3], r): wy.append((f, Q, r))
    return wy


def okret(nazwa, maska=None, silniki=0.0, swiatla=1.0):
    """Siatka okrętu w ramie modelu. `maska(środki, normalne, nazwy obiektów na trójkąt)` → które trójkąty zostają."""
    q, P, N, C, I, M = modele.surowe(nazwa); P, N = _obr(P), _obr(N)
    if maska is not None:
        ob = np.empty(len(I), object); nr = np.zeros(len(I), int)
        for i, (n, a, k) in enumerate(q['obiekty']): nr[a:a + k] = i
        nazwy = [n for n, _, _ in q['obiekty']]; ok = maska(P[I].mean(1), nr, nazwy); I, M = I[ok], M[ok]
    return _siatka(nazwa, P, N, I, M, [tworzywo(m, silniki, swiatla) for m in q['materialy']])


def w_gore(x, b, z, obrot, jedn):
    """Kula działowa na stojaku: emiter w górę. Bokiem jej szczelina i sworznie układają się w twarz."""
    c, s = np.cos(obrot), np.sin(obrot); M = np.eye(4); M[:3, :3] = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) @ np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0]]) * jedn; M[:3, 3] = (x, b, z); return M


def rama(x, b, z, kurs=0.0, jedn=.001, pochyl=0.0):
    """Macierz: rama okrętu (dziób, lewa, góra) → osie ringu (x, b, z) przy kącie kursu od +x ku +b."""
    c, s = np.cos(kurs), np.sin(kurs); M = np.eye(4); M[:3, :3] = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]) * jedn; M[:3, 3] = (x, b, z); return M
