# MIASTO ROZRYWKI · spadająca woda: Welon, przelewy palmy, Kurtyna, potoki. `m1` = (−1 … 1 w poprzek, metry spadku, numer · 2 + siła 0 … 1).
import materialy as M


def mat_spadku():
    m, g = M.material('PN · spadająca woda')
    if g is None: return m
    a = g.atrybut('m1'); nr = g.floor(a.z * .5); sila = a.z - nr * 2.0; u, s, r = a.x, a.y, nr * 7.31
    nit = g.szum(g.vec(u * 3.4 + r, s * (1 / 210), r), 1.0, 5, .66); kl = g.szum(g.vec(u * 1.4 + r, s * (1 / 46), r + 5.0), 1.0, 4, .62); dr = g.szum(g.vec(u * 7.0 + r, s * (1 / 15), r), 1.0, 3, .6)
    gest = g.clamp((nit - .5) * 1.9 + (kl - .5) * 1.4 + (dr - .5) * .5 + sila * 1.55 - .42) * (1 - g.smooth(.52, 1.0, g.abs(u) + (kl - .5) * .8 + (dr - .5) * .25)); kolor = g.mix((.42, .62, .68), (.88, .92, .93), g.smooth(.34, .62, nit * .5 + kl * .35 + dr * .15))
    M.zakoncz(m, g, kolor, kolor * (.17, .19, .20), .6, 0.0, .2, przezr=1 - g.clamp(gest)); m.cycles.emission_sampling = 'NONE'; return m
