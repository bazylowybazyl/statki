# ROBOTY MIASTA — SPIS: z jakich kości składa się każdy robot, jaki ma szkielet i co potrafi. Kości z przyrostkiem L mają lustrzaną parę P.
import numpy as np
from siatka import A
import czlony as C
import mech_beben as BE
import ruch

# szkielet: wysokości i długości [m]; `bio` — biodro względem miednicy, `talia` i `brzuch` — dół i wysokość mieszka, `bark` i `szyja` względem tułowia
# `chwyt`: nadgarstek od środka niesionej skrzynki, w bok i w górę
PIERSCIEN = dict(biodro=.988, bio=(0, .126, 0), udo=.44, golen=.44, kostka=.10, talia=(0, 0, .068), brzuch=.098, bark=(.006, .398, .462), ramie=.32, przed=.29, szyja=(.008, 0, .515), krok=1.72, krokZ=1.36, chwyt=(.2865, .1745))

# `pola`: `progi` — od ilu pikseli wzrostu idzie pełny i średni poziom, `gladko` — mnożnik wagi normalnych przy odchudzaniu, `obrecz` — obręcz w cieniu na ziemi.
# `widac`: {kość: bit z `SW`} — część widoczna tylko z tym bitem (bęben na plecach), `przewod`: gdzie przewód schodzi z bębna, względem tułowia
# `zestaw`: do którego pliku trafia robot (`pakuj.mjs --zestaw`)
ROBOTY = {
    'pierscien': dict(zestaw='roboty', numer=15, tytul='Pierścień', kategoria='robot-chodzacy', rodzaj='chodzacy', pola=dict(progi=[330, 62, 1.6], widac={'stelaz': 'beben', 'beben': 'beben'}, przewod=list(BE.ZEJSCIE), obrecz=dict(rx=.232, ry=.322, z=.462, grub=.034)), pudlo=[[-.26, -.50, 0], [.30, .50, 1.92]], W=PIERSCIEN, kosci=[
        ('miednica', C.miednica), ('brzuch', C.brzuch), ('tulow', C.tulow), ('glowa', C.glowa), ('udoL', C.udo), ('golenL', C.golen), ('stopaL', C.stopa), ('ramieL', C.ramie), ('przedL', C.przedramie), ('dlonL', C.dlon), ('palce1L', C.palce1), ('palce2L', C.palce2), ('skrzynka', C.skrzynka), ('narzedzie', C.palnik), ('stelaz', BE.b_stelaz), ('beben', BE.b_beben)])
}


def rzeczy(R, W, co):
    """Skrzynia i narzędzie dołączone do pozy `R`; czego robot nie trzyma, ma skalę zero."""
    p, Q = R['tulow']; a, b = R['dlonL'], R['dlonP']; s = (a[0] + b[0]) / 2 + Q @ A(-.014, 0, -W['chwyt'][1]); R['skrzynka'] = (s, Q); p, Q = R['dlonP']; R['narzedzie'] = (p + Q @ A(.012, .034, -.104), Q @ np.array([[0., 0, 1], [0, 1, 0], [-1, 0, 0]])); return {'skrzynka': float(co == 'skrzynka'), 'narzedzie': float(co == 'narzedzie')}


def spoczynek(r):
    """Poza do światła otoczenia: {kość: (miejsce, obrót, skala)}. Rzeczy, które robot raz ma, a raz nie, stoją wtedy z boku, żeby go nie zaciemniały."""
    O = ROBOTY[r]; W = O['W']
    if 'spoczynek' in O: return O['spoczynek'](W)
    R = ruch.poza(W, ruch.stoi(W)); BE.do_pozy(R, 'stoi', 0); R['stelaz'] = (R['stelaz'][0] + A(-3, 0, 0), R['stelaz'][1]); R['beben'] = (R['beben'][0] + A(-5, 0, 0), R['beben'][1]); rzeczy(R, W, None); R['skrzynka'] = (R['skrzynka'][0] + A(3, 0, 0), R['skrzynka'][1]); R['narzedzie'] = (R['narzedzie'][0] + A(0, -3, 0), R['narzedzie'][1]); return {k: (*v[:2], v[2] if len(v) > 2 else 1) for k, v in R.items()}


def ruchy(r):
    """Klatki wszystkich ruchów robota; numer ruchu to czynność agenta (0 stoi, 1 idzie, 2 niesie, 3 pracuje); 4 ładuje się tylko w budowlach. Czwarta liczba wpisu: 0 — z czasu, 1 — z drogi, 2 — z podanej fazy."""
    O = ROBOTY[r]; W = O['W']; naz = nazwy_kosci(r); spis, K = [], []
    if 'ruchy' in O:
        for nazwa, n, dl, droga, f in O['ruchy'](W): spis.append([nazwa, n, dl, droga]); K += [ruch.tabela(f(i / (n - 1 if droga == 2 else n)), naz) for i in range(n)]
        return dict(ruchy=spis, klatki=np.stack(K), pudlo=O['pudlo'], pola=dict(krok=W['krok'], krokZ=W['krokZ']))
    def dodaj(nazwa, n, dl, droga, f, co=None):
        spis.append([nazwa, n, dl, droga])
        for i in range(n): R = BE.do_pozy(ruch.poza(W, f(i / n)), nazwa, i / n); sk = rzeczy(R, W, co); K.append(ruch.tabela(R, naz, sk))
    dodaj('stoi', 48, 9.0, 0, lambda t: ruch.stoi(W, t)); dodaj('idzie', 40, W['krok'], 1, lambda t: ruch.chod(W, t, W['krok'])); dodaj('niesie', 40, W['krokZ'], 1, lambda t: ruch.chod(W, t, W['krokZ'], True), 'skrzynka'); dodaj('pracuje', 80, 7.0, 0, lambda t: ruch.pracuje(W, t), 'narzedzie'); dodaj('laduje', 2, 10.0, 0, lambda t: ruch.laduje(W, t))
    return dict(ruchy=spis, klatki=np.stack(K), pudlo=O['pudlo'], pola=dict(krok=W['krok'], krokZ=W['krokZ']))


def nazwy_kosci(r):
    """Kolejność kości w pliku: najpierw wspólne i lewe, potem prawe."""
    n = [k for k, _ in ROBOTY[r]['kosci']]; return n + [k[:-1] + 'P' for k in n if k.endswith('L')]


from mechy import MECHY  # noqa: E402
ROBOTY.update(MECHY)
