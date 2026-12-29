# -*- coding: utf-8 -*-
"""BIURA TERRA NOVY: dwa materiały podglądu dokładane do ról generatora (`gb.materialy`).

szklo-fasady — wielka tafla biura. Dzień jak `okno-biuro`; noc: jaśnieje tylko pas pod sufitem świecącego piętra, reszta szkła zostaje ciemna
    (całe jasne tafle robiły z wieży białą latarnię). par = (szer, wys, kwatery); los = (> 0,5: hol, świeci cała tafla; < 0,5: pali się; barwa światła).
szklo-atrium — wysokie tafle atrium i portali: jasne w dzień, nocą światło stropów.
dach-szklany — szklany szczyt wieży i kopuła: dzień jak `szklo-hali`, nocą przygaszony, z widoczną siatką szprosów.
W grze oba idą do wspólnego materiału tn-1 (rola 23 z flagą +32 i rola świetlika), bez nowych tekstur.
"""
from gb import materialy as M


def _szprosy(g, gr=0.07, sl=0.04):
    u, v, _ = g.sep(g.uv('M')); W, H, N = g.sep(g.attr('par')); x, y = g.mul(u, W), g.mul(v, H); pu = g.fr(g.mul(u, N))
    rama = g.lt(g.mn(g.mn(x, g.sub(W, x)), g.mn(y, g.sub(H, y))), gr); return u, v, g.mx(rama, g.lt(g.mul(g.mn(pu, g.jeden_minus(pu)), g.div(W, N)), sl))


def _fasada():
    g = M.G('szklo-fasady'); u, v, kr = _szprosy(g, 0.06, 0.03); r1, r2, r3 = g.sep(g.attr('los')); noc = g.stan()[0]; szk = g.stan()[3]
    s = g.gladki(v, 0.50, 0.99); pas = g.add(0.045, g.mul(g.mul(s, s), 0.95)); hol = g.gt(r1, 0.5)
    prof = g.mix(hol, pas, g.add(0.30, g.mul(v, 0.45))); pali = g.lt(r2, 0.5); jas = g.add(0.70, g.mul(g.fr(g.mul(r2, 91.7)), 0.30))
    kol = g.mixc(r3, (1.0, 0.66, 0.34), (1.0, 0.85, 0.64)); moc = g.mul(g.mul(prof, jas), g.mix(pali, 0.012, 1.0))
    return g.ust(barwa=g.mixc(kr, szk, g.attr('barwa')), szorst=g.mix(kr, 0.5, 0.42), lakier=g.jeden_minus(kr), lakier_szorst=0.03, emisja=g.skala(kol, g.mul(moc, g.jeden_minus(g.mul(kr, 0.85)))), sila=g.mul(noc, 1.7))


def _dach_szklany():
    g = M.G('dach-szklany'); u, v, kr = _szprosy(g, 0.08, 0.05); noc = g.stan()[0]; W, H, N = g.sep(g.attr('par'))
    kw = g.fr(g.mul(g.op('SINE', g.add(g.mul(g.op('FLOOR', g.mul(u, N)), 12.9898), g.mul(W, 7.31))), 43758.5453))
    return g.ust(barwa=g.mixc(kr, (0.20, 0.52, 0.56), g.attr('barwa')), szorst=g.mix(kr, 0.08, 0.45), lakier=g.jeden_minus(kr), lakier_szorst=0.04,
                 emisja=g.mixc(noc, (0.35, 0.85, 0.90), (1.0, 0.56, 0.22)), sila=g.mul(g.jeden_minus(kr), g.mix(noc, 0.20, g.add(0.06, g.mul(kw, 0.12)))))


def _atrium():
    """Wysokie tafle atrium i holu: dzień jak `szklo-hali`, nocą światło stropów co kondygnację (par.z = kwatery, tafla ma dwie kondygnacje)."""
    g = M.G('szklo-atrium'); u, v, kr = _szprosy(g, 0.08, 0.045); noc = g.stan()[0]; p = g.fr(g.mul(v, 2.0)); W, H, N = g.sep(g.attr('par'))
    s = g.gladki(p, 0.45, 0.98); strop = g.gt(p, 0.93); kw = g.fr(g.mul(g.op('SINE', g.add(g.mul(g.op('FLOOR', g.mul(v, 2.0)), 12.9898), g.mul(H, 3.17))), 43758.5453))
    prof = g.mul(g.add(0.14, g.mul(g.mul(s, s), 0.62)), g.add(0.75, g.mul(kw, 0.25)))
    return g.ust(barwa=g.mixc(kr, g.mixc(g.mul(strop, 0.35), (0.20, 0.52, 0.56), (0.62, 0.66, 0.64)), g.attr('barwa')), szorst=g.mix(kr, 0.08, 0.45), lakier=g.jeden_minus(kr), lakier_szorst=0.04,
                 emisja=g.mixc(noc, (0.35, 0.85, 0.90), (1.0, 0.72, 0.42)), sila=g.mul(g.jeden_minus(kr), g.mix(noc, 0.18, g.mul(prof, 1.5))))


def dodaj(): M.ROLE['szklo-fasady'] = _fasada; M.ROLE['dach-szklany'] = _dach_szklany; M.ROLE['szklo-atrium'] = _atrium
