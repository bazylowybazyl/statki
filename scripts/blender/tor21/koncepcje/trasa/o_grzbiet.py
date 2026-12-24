# OTOCZENIE „GRZBIET” (przedmieście miasta A, przęsła 160–238): liniowe miasto po stronie kosmosu na kręgosłupie, który trzyma szynę
# oporową. Tarasy, ogrody pod szkłem, pierścień z sadem, wieże i przystań stoją w nieregularnej kolejności, między pasami biegnie
# zielona aleja, od planety wiszą kopuły widokowe. Forma z koncepcji „Grzbiet”, szyny wspólne (szyny.py), umowa: CZYTAJ.md.
#   o_grzbiet_narz.py       paleta, żebra, sklepienia, fasady z piętrami 3,5 m, korony drzew
#   o_grzbiet_podstawa.py   to, co biegnie przez każde przęsło: kręgosłup, aleje, wręgi, kładka; zamknięcie przy kotwicy
#   o_grzbiet_miasto.py     odmiany miasta: oranżerie, tarasy, wieże, pierścień, ogród wiszący
#   o_grzbiet_przystan.py   przystań małych statków
import numpy as np
import siatki as R
import szyny
import o_grzbiet_podstawa as P
import o_grzbiet_miasto as M
import o_grzbiet_przystan as Z

# Kolejność z koncepcji: bez dwóch takich samych obok siebie i bez powtórki krótszej niż 29 przęseł. W środku kadru (km 405, przęsło 214)
# stoją tarasy, dalej pierścień, a za rufą oranżerie i niska przystań, tak samo jak przy km 1000 w obrazach koncepcji.
KOLEJNOSC = 'BSADCBACASBACBACDABCASBCABDCA'
NR_SRODKA = 214


def odmiana(n): return KOLEJNOSC[(n - NR_SRODKA) % len(KOLEJNOSC)]


def _przeslo(nazwa, ziarno, miasto, rodzaj='przeslo'):
    def buduj():
        rng = np.random.default_rng(ziarno); P.podstawa(np.random.default_rng(210)); miasto(rng)
        o = R.czesc('Grzbiet · ' + nazwa, rodzaj); kol = o.data.color_attributes['Color'].data; b = sum(len(p.vertices) - 2 for p in o.data.polygons if not .005 < kol[p.vertices[0]].color[3] < .0145); bud = szyny.BUDZET[rodzaj]; print(f'    {nazwa} {b}, budżet otoczenia {bud}' + ('' if b <= bud else '  !! PONAD BUDŻET'), flush=True); return o
    return buduj


def _a(r): M.oranzerie(r); M.ogrod_wiszacy(r, -300, 330)
def _b(r): M.tarasy(r); P.belweder(610.0, r); M.ogrod_wiszacy(r, -330, 170)
def _c(r): Z.przystan(r); M.ogrod_wiszacy(r, -120, 400, 2)
def _d(r): M.wieze(r); P.belweder(-300.0, r)


ODMIANY = {'A': _przeslo('oranżerie', 1, _a), 'B': _przeslo('tarasy', 2, _b), 'C': _przeslo('przystań', 3, _c), 'D': _przeslo('wieże', 4, _d),
           'S': _przeslo('pierścień mocy', 5, lambda r: M.pierscien(r), 'wyroznione')}


def zamkniecie(strona): return P.zamkniecie() if strona == 'koniec' else None
