// ELEWACJE MIASTA WOJSKOWEGO w pikselu, przeniesione z tworzyw i paneli scen Blendera, które przyjął użytkownik (`scripts/blender/miasto_wojskowe/tworzywa_m.py`, `panele.py`).
// Ściany są spokojne: równa siatka pięter, duże gładkie pola, okna palą się całymi blokami pięter. Okno nie jest wypełniaczem (użytkownik dwa razy odrzucił takie ściany).
// Miejsce: u wzdłuż ściany, v w górę [m]. `px` — szerokość piksela na ścianie: każdy pas jest uśredniony po pikselu, więc z daleka zostaje odcień, a nie migotanie.
import { abs, exp, float, floor, fract, max, mix, smoothstep, sqrt, step, vec2, vec3 } from 'three/tsl';
import { LOS_BRAMY } from '../../../game/ringSzeroki/miastoDomy.js';
import { CIEPLE, JASNE, ZIMNE, f1, f3, los1, pasCo, pasek } from './swiatlo.js';

export const OKLADZINA = [.715, .680, .625], OKLADZINA2 = [.530, .517, .484], RAMA = [.070, .075, .085], SZYBA = [.026, .046, .060], ZIELEN = [.035, .070, .026];
const gdy = (px, m) => smoothstep(m * .35, m * .95, px);      // 0 — widać szczegół o rozmiarze m, 1 — został z niego odcień
const V3 = (c) => vec3(...c), mieszaj = (a, b, t) => mix(a, b, t);

/** Spoiny płyt A × B m o szerokości `sp`: ułamek piksela na spoinie i odchylenie tonu płyty −.5….5. */
export function plyty(u, v, A, B, sp, px) { const rz = floor(v.div(B)), x = u.div(A).add(fract(rz.mul(.5))), s = max(pasCo(x.mul(A).add(sp / 2), A, sp, px), pasCo(v.add(sp / 2), B, sp, px)); return [s, mix(los1(vec2(floor(x), rz)).sub(.5), 0, gdy(px, Math.min(A, B)))]; }

/**
 * Okna wieży i bramy idą za konstrukcją. Co siódme przęsło między żebrami (63 m) to atrium, które świeci równym pionowym pasem przez setki metrów, a co kilkadziesiąt kondygnacji pali się całe
 * podwójne piętro dookoła. Reszta ściany jest ciemna i spokojna. Losowych plam tu nie ma: użytkownik odrzucił okna użyte jako wypełniacz. → { pali, barwa, moc }
 */
export function palaWiezy(u, v, px, los) {
  const b = f1(floor(u.div(63))), atrium = f1(step(.86, los1(vec2(b, los.add(3)))).mul(step(los, LOS_BRAMY - .5))), vb = f1(v.add(los1(vec2(b, los)).mul(420)).div(448)), odc = f1(floor(vb)), pion = f1(atrium.mul(step(.30, los1(vec2(odc.add(los), b)))).mul(pasek(fract(vb).mul(448), float(14), float(420), px))), sr = f1(mix(pion, .09, gdy(px, 60)));
  const w = f1(v.add(14).div(196)), pietra = f1(step(.62, los1(vec2(floor(w), los.add(9)))).mul(pasek(fract(w).mul(196), float(0), float(28), px))); return { pali: f1(max(sr, pietra)), barwa: f3(mieszaj(V3(CIEPLE), vec3(1, .86, .68), los1(vec2(los, 4)))), moc: f1(max(sr.mul(.26), pietra.mul(.20))) };
}

/** Wieża: białe stropy co 14 m, między nimi ciemne szkło z czterema piętrami, białe żebra co 63 m, cicha listwa co 140 m. */
export function elewacjaWiezy(u, v, px, los) {
  const strop = f1(pasCo(v.add(4.6), 14, 4.6, px)), zebro = f1(pasCo(u, 63, 4.4, px)), biel = f1(max(strop, zebro)), slup = f1(max(pasCo(u, 4.5, .24, px), pasCo(v, 3.5, .34, px)).mul(biel.oneMinus())), Q = palaWiezy(u, v, px, los), [s, t] = plyty(u, v, 21, 14, .3, px);
  const barwa = f3(mieszaj(mieszaj(vec3(.050, .072, .086), vec3(.13, .14, .145), slup), V3(OKLADZINA).mul(t.mul(.08).add(1)).mul(s.mul(.25).oneMinus()), biel)), wPietrze = f1(mix(fract(v.div(3.5)), .5, gdy(px, 3.5)));
  const podStropem = f1(mix(exp(fract(v.div(14)).mul(14).div(-2.2)), .14, gdy(px, 7)));      // światło spod okapu liże górną krawędź stropu
  return { barwa, polysk: f1(biel.oneMinus()), swieci: f3(Q.barwa.mul(biel.oneMinus()).mul(Q.pali).mul(Q.moc).mul(slup.mul(.8).oneMinus()).mul(wPietrze.mul(.45).add(.75)).add(barwa.mul(V3(JASNE)).mul(biel.mul(.17).add(podStropem.mul(.06)))).add(V3(CIEPLE).mul(pasCo(v, 140, .9, px)).mul(.9))) };
}
/** Gładka skorupa na plecach wieży: wielkie płyty, pionowe szczeliny okien co 56 m, światło od dołu każdej kondygnacji technicznej. */
export function skorupa(u, v, px, los) {
  const [s1, t1] = plyty(u, v, 56, 28, .9, px), [s2, t2] = plyty(u.add(4), v, 14, 7, .25, px), wys = fract(v.div(70)), szcz = f1(pasCo(u.add(28), 56, 3.4, px).mul(smoothstep(.19, .21, wys))), pali = f1(step(.62, los1(vec2(floor(u.add(28).div(56)), floor(v.div(70)).add(los)))));
  const barwa = f3(mieszaj(V3(OKLADZINA).mul(t1.mul(.10).add(t2.mul(.05)).add(1)).mul(max(s1.mul(.45), s2.mul(.20)).oneMinus()), vec3(.03, .05, .07), szcz)); return { barwa, polysk: f1(szcz.mul(.8).add(.25)), swieci: f3(V3(CIEPLE).mul(szcz).mul(pali).mul(.42).add(barwa.mul(V3(JASNE)).mul(exp(wys.mul(-4.5)).mul(.24).add(.13)))) };
}
/** Kopuła dworca: ciemne tafle w białych ramach, ciepła hala mocniejsza tam, gdzie patrzy się prosto w szybę. `nv` — |N · V|. */
export function kopula(u, v, px, nv) {
  const ram = f1(max(pasCo(u, 13, .6, px), pasCo(v, 9.5, .5, px))), l = f1(mix(los1(vec2(floor(u.div(13)), floor(v.div(9.5)))), .5, gdy(px, 9.5))); return { barwa: f3(mieszaj(vec3(.03, .05, .065), vec3(.66, .64, .60), ram)), polysk: f1(ram.oneMinus()), swieci: f3(vec3(1, .66, .36).mul(ram.oneMinus()).mul(nv.mul(nv).mul(nv).mul(.62).add(.13)).mul(l.mul(.5).add(.75)).mul(1.25)) };
}

/** Ściana techniczna: ciemne płyty 48 × 23 m, białe półki, piony rur, rzadkie lampy robocze, chłodna poświata u stóp. */
export function technika(u, v, px) {
  const [s, t] = plyty(u, v, 48, 23.3, 1.2, px), rury = f1(pasCo(u, 17, 3.2, px).mul(mix(step(.35, los1(vec2(floor(u.div(170)), 3))), .65, gdy(px, 100)))), polka = f1(pasCo(v, 23.3, 2.4, px)), k = f3(vec3(.20, .205, .215).mul(t.mul(.5).add(1)).mul(s.mul(.5).oneMinus()));
  k.assign(mix(k, vec3(.16, .13, .095), rury)); k.assign(mix(k, V3(OKLADZINA2), polka)); const lampa = f1(pasCo(u, 32.5, 1.6, px).mul(pasCo(v.sub(3), 23.3, 1.5, px)));
  return { barwa: k, polysk: f1(.15), swieci: f3(V3(ZIMNE).mul(lampa).mul(2.2).add(k.mul(V3(ZIMNE)).mul(exp(fract(v.div(23.3)).mul(-3.2)).mul(.10).add(exp(v.div(-30)).mul(.26))))) };
}

/**
 * Mur tarasu. Wysokość liczy się od 70 m pod ulicą, piętro muru ma 70 m, panel 32 m. Panele stoją grupami po kilka, między grupami przypora 11 m. Rodzaj grupy: gładki mur z jednym szybem
 * światła, szkło, loggie z zielenią, ogród w niszy, przy ulicy arkada z witrynami. `ludzie` 0…1 — strona mieszkań (loggie zamiast szkła), `towar` 0…1 — maszynownie i bramy, `ton` — barwa dzielnicy.
 */
export function scianaTarasu(u, v, px, los, towar, ton, ludzie) {
  const h = f1(v.sub(70)), rz = f1(floor(h.div(70))), z = f1(h.sub(rz.mul(70))), gu = f1(u.div(192).add(los1(vec2(rz, los)).mul(4))), gr = f1(floor(gu)), fg = f1(fract(gu).mul(192)), typ = f1(los1(vec2(gr.add(los), rz.mul(3.7).add(1)))), dol = f1(step(rz, .5).mul(step(0, h))), daleko = f1(gdy(px, 110));
  const nr = f1(floor(fg.sub(11).div(32))), x = f1(fract(fg.sub(11).div(32)).mul(32).sub(16)), przyp = f1(pasek(fg, float(0), float(11), px)), P = (a, b) => pasek(z, float(a), float(b), px), X = (a, b) => pasek(x, float(a), float(b), px);
  // Udziały: [góra os, góra ludzie, dół os, dół ludzie]. Reszta to gładki mur.
  const U = (a, b, c, d) => mix(mix(float(a), float(b), ludzie), mix(float(c), float(d), ludzie), dol), g1 = f1(U(.36, .06, .26, .04)), g2 = f1(U(.36, .50, .26, .38)), g3 = f1(U(.50, .66, .26, .40)), g4 = f1(U(.50, .66, .64, .56)), jest = (a, b) => f1(mix(step(a, typ).mul(step(typ, b)), b.sub(a).max(0), daleko).mul(przyp.oneMinus()));
  const szklo = jest(float(-1).mul(daleko.oneMinus()), g1), logg = jest(g1, g2), ogrod = jest(g2, g3), arkada = f1(jest(g3, g4).mul(dol)), mur = f1(float(1).sub(szklo).sub(logg).sub(ogrod).sub(arkada).clamp(0, 1));
  const zapal = f1(mix(step(.76, los1(vec2(gr.mul(3).add(floor(nr.div(2))), rz.mul(7).add(los)))), .24, daleko)), jasnosc = f1(los1(vec2(gr.add(9), rz.add(los))).mul(.45).add(.55)), pok = f1(mix(los1(vec2(floor(u.div(5)), floor(z.div(4.33)).add(rz.mul(16)))), .5, gdy(px, 5)).mul(.6).add(.7));
  const otw = f1(max(pasCo(z.add(.8), 13, 1.6, px), max(X(-11.5, -9.7), X(9.7, 11.5))).oneMinus()), sl = f1(max(pasCo(x.add(16), 5, .24, px), pasCo(z, 4.33, .3, px)));
  const zL = f1(fract(z.div(16)).mul(16)), otwL = f1(pasek(zL, float(3.6), float(13.6), px).mul(max(X(-14.6, -1.2), X(1.2, 14.6))).mul(step(z, 64))), zielL = f1(pasek(zL, float(3.0), float(5.2), px).mul(max(X(-14.4, -1.4), X(1.4, 14.4))).mul(mix(step(.22, los1(vec2(floor(u.div(1.7)), floor(z.div(16))))), .75, gdy(px, 2))));
  const luk = f1(sqrt(max(x.div(13).mul(x.div(13)).oneMinus(), 0)).mul(9).add(20)), otwA = f1(X(-13, 13).mul(pasek(z, float(-40), luk, px))), loggA = f1(P(40, 51)), zO = f1(fract(z.sub(1).div(22)).mul(22)), polO = f1(max(pasek(zO, float(20.4), float(22), px), pasek(zO, float(-2), float(.8), px))), krzak = f1(mix(los1(floor(vec2(u, z).div(2.6))), .5, gdy(px, 2.6))), zielO = f1(pasek(zO, float(.8), krzak.mul(5).add(5), px).add(pasek(zO, krzak.mul(-7).add(20), float(20.4), px)).clamp(0, 1));
  const xSz = f1(mix(float(-9), 7, step(.5, los1(vec2(nr, gr))))), szyb = f1(pasek(x.sub(xSz), float(-1.6), float(1.6), px).mul(P(6, 62))), spoina = f1(max(pasek(abs(z.sub(33)), float(10.8), float(11.2), px), pasCo(x.add(16), 32, .3, px)));
  const gladka = f3(ton.mul(mix(los1(vec2(nr.add(gr.mul(6)), floor(z.div(22)).add(rz))).sub(.5), 0, gdy(px, 22)).mul(.08).add(1)).mul(spoina.mul(.35).oneMinus()));
  const okno = f1(szklo.mul(otw).add(logg.mul(otwL)).add(mur.mul(szyb)).add(arkada.mul(loggA)).clamp(0, 1)), barwa = f3(mieszaj(gladka, mieszaj(V3(SZYBA), V3(RAMA), sl), okno)), witr = f1(arkada.mul(otwA));
  barwa.assign(mix(barwa, V3(SZYBA), ogrod.mul(polO.oneMinus()))); barwa.assign(mix(barwa, V3(ZIELEN).mul(krzak.mul(.9).add(.55)), logg.mul(zielL).add(ogrod.mul(zielO)).clamp(0, 1))); barwa.assign(mix(barwa, vec3(.05, .05, .05), witr));
  // przypora wystaje: jaśniejsza krawędź, w środku ciemna bruzda z instalacją; gzyms z żywopłotem zamyka każde piętro
  barwa.assign(mix(barwa, ton.mul(1.10).mul(pasek(fg, float(4.1), float(6.9), px).mul(.6).oneMinus()), przyp)); const gzyms = f1(P(65.5, 70)), zywo = f1(P(68.6, 70).mul(mix(step(.45, los1(vec2(floor(u.div(34)), rz.add(los)))), .55, gdy(px, 34)))); barwa.assign(mix(barwa, ton.mul(1.08), gzyms)); barwa.assign(mix(barwa, V3(ZIELEN).mul(1.3), zywo));
  const lampaDol = f1(mix(exp(z.div(-13)), .19, gdy(px, 40))), lampaGora = f1(mix(exp(z.sub(66).div(9)), .13, gdy(px, 40))), swieci = f3(barwa.mul(V3(JASNE).mul(lampaDol.mul(.34).add(.050)).add(V3(CIEPLE).mul(lampaGora.mul(.05))))), wP = f1(mix(fract(z.div(4.33)), .5, gdy(px, 4.33)));
  swieci.addAssign(mieszaj(V3(CIEPLE), vec3(1, .86, .68), jasnosc).mul(okno.mul(zapal).mul(sl.oneMinus()).mul(gzyms.oneMinus())).mul(wP.mul(wP).mul(.34).add(.10)).mul(jasnosc).mul(pok)); const sklep = f1(mix(los1(vec2(floor(u.div(8.6)), rz)), .5, gdy(px, 8.6)));
  swieci.addAssign(mieszaj(V3(CIEPLE), vec3(1, .90, .74), sklep).mul(witr).mul(sklep.mul(.5).add(.42)).mul(P(11, 13).mul(.8).oneMinus()).mul(.82)); swieci.addAssign(vec3(1, .68, .30).mul(pasek(fg, float(10.4), float(11), px)).mul(.8).mul(mur));
  // Strona towaru: te same grupy, ale bez okien. Półki, piony rur, bramy przy ulicy.
  const T = technika(u, h.max(0), px), brama = f1(pasek(abs(fract(u.div(130)).sub(.5)).mul(130), float(-1), float(23), px).mul(pasek(h, float(0), float(34), px)).mul(mix(step(.35, los1(vec2(floor(u.div(130)), 5))), .65, gdy(px, 80)))), listwy = f1(brama.mul(pasCo(h, 5, 3.2, px)));
  barwa.assign(mix(barwa, mix(T.barwa.mul(ton.mul(2.6).add(.45)), vec3(.10, .10, .11), brama), towar)); swieci.assign(mix(swieci, T.swieci.add(vec3(1, .80, .55).mul(listwy).mul(.30)), towar)); return { barwa, swieci, polysk: f1(okno.add(witr).clamp(0, 1).mul(towar.oneMinus())) };
}
