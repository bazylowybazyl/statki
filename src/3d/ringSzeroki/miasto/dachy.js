// DACHY KWARTAŁÓW I POSADZKA MIASTA w pikselu. Dach ma kratkę ulic tę samą, którą układa `miastoKwartal.js`, więc domy stoją przy narysowanych jezdniach. Dalej, niż stoją
// domy, ich miejsce zajmują klocki w barwie dzielnicy, dlatego dzielnice czyta się z orbity.
import { If, abs, atan, clamp, cos, dFdx, dFdy, exp, float, floor, fract, length, max, min, mix, sin, smoothstep, step, uint, vec2, vec3 } from 'three/tsl';
import { KOLO, TOR_Z } from '../../../game/ringSzeroki/miastoWojsko.js';
import { KOMORKA } from '../../../game/ringSzeroki/miastoKwartal.js';
import { SZER } from '../../../game/ringSzeroki/miastoOsie.js';
import { CIEPLE, JASNE, ZIMNE, f1, f2, f3, los1, pasCo, pasCoN, pasek } from './swiatlo.js';
import { WODA } from './woda.js';

const gdy = (px, m) => smoothstep(m * .35, m * .95, px);
const fala = (p, a, b) => sin(p.x.div(a).add(sin(p.y.div(b)).mul(1.7))).mul(.6).add(sin(p.y.div(a * .71).sub(p.x.div(b * 1.3))).mul(.4));
const szum = (p) => fala(p, 1, 1.37).mul(.5).add(.5);

/**
 * Aleja i ulica w przekroju z obrazu, który przyjął użytkownik: środkiem złota linia toru okrętów na kamiennej osi, po obu stronach pas ogrodów, kanał, drugi pas ogrodów, dopiero przy ścianach
 * jezdnie z autami, turkusowa linia i bulwar. `v` od osi, `u` wzdłuż, `k` — skala przekroju: 1 aleja (połowa 1540 m), 0,33 ulica (500 m, bez kanału, środkiem biegnie wiadukt).
 */
function przekrojAlei(u, v, k, pu, px, czas) {
  const a = f1(abs(v)), P = (x0, x1) => pasek(a, k.mul(x0), k.mul(x1), px), szeroka = f1(step(.9, k)), park = f1(P(120, 400).add(P(590, 840))), woda = f1(P(424, 566).mul(szeroka)), brzeg = f1(P(416, 424).add(P(566, 574)).mul(szeroka)), jez = f1(P(870, 1170)), L = f1(k.mul(75).add(75)), doOsi = f1(min(abs(a.sub(k.mul(260))), abs(a.sub(k.mul(715)))));
  // ogrody: alejki co 150 m, wzdłuż oś alejki, co 600 m okrągły skwer z ławką drzew pośrodku
  const r = f1(length(vec2(fract(u.div(600)).sub(.5).mul(600), doOsi))), R = f1(k.mul(74).add(8)), pr = f1(max(px, pu).mul(.6).add(min(px, pu).mul(.4))), skwer = f1(pasek(r, float(-9), R, pr)), kolo = f1(pasek(r, k.mul(62).add(4), R, pr).add(pasek(r, float(-9), k.mul(26).add(3), pr))), al = f1(max(pasCoN(u.add(3.4), L, float(6.8), pu), pasek(doOsi, float(-5), float(5), px)).mul(skwer.oneMinus()).add(kolo).clamp(0, 1));
  const q18 = vec2(u, v).div(18), dr = f1(mix(step(.42, los1(floor(q18))).mul(smoothstep(.44, .36, length(fract(q18).sub(.5)))), .30, gdy(max(px, pu), 14)).mul(al.oneMinus()).mul(skwer.oneMinus())), ziel = f3(mix(mix(vec3(.050, .100, .032), vec3(.070, .125, .042), szum(vec2(u, v).div(31))), vec3(.020, .046, .017), dr));
  const [s, t] = [f1(max(pasCo(u, 26, .8, pu), pasCo(v, 13, .8, px))), f1(mix(los1(vec2(floor(u.div(26).add(fract(floor(v.div(13)).mul(.5)))), floor(v.div(13)))), .5, gdy(px, 13)))], bruk = f3(vec3(.34, .335, .32).mul(t.sub(.5).mul(.30).add(1)).mul(s.mul(.35).oneMinus()));
  const k0 = f3(mix(bruk, mix(ziel, vec3(.24, .23, .20), al), park)); k0.assign(mix(k0, vec3(.40, .39, .36), brzeg)); k0.assign(mix(k0, vec3(.006, .030, .040), woda));
  // jezdnia: dwanaście pasów, jasne linie, auta białe w jedną stronę i czerwone w drugą
  const W = f1(k.mul(25)), lane = f1(a.sub(k.mul(870)).div(W)), nr = f1(floor(lane)), linia = f1(pasCoN(a.sub(k.mul(870)).add(1), W, k.mul(1.2).add(.8), px).mul(pasCo(u, 24, 12, pu))), kier = step(0, v).mul(2).sub(1), droga = f1(u.mul(kier).sub(czas.mul(nr.mod(3).mul(7).add(34)))), kom = f1(floor(droga.div(13)));
  k0.assign(mix(k0, mix(vec3(.045, .047, .052), vec3(.36, .35, .32), linia), jez)); const rzadko = f1(szum(vec2(u.mul(.0016), nr.mul(7).add(kier.mul(31)))).mul(.17).add(.03)), auto = f1(mix(step(rzadko.oneMinus(), los1(vec2(kom, nr.add(kier.mul(40))))).mul(smoothstep(.20, .15, abs(fract(droga.div(13)).sub(.5)))).mul(smoothstep(.14, .09, abs(fract(lane).sub(.5)))), rzadko.mul(.05), gdy(max(px, pu), 7)).mul(jez));
  const lat = f1(pasCo(u, 52, 2.6, pu).mul(max(max(P(847, 853), P(1175, 1181)), max(P(101, 105), P(1501, 1505))).mul(szeroka).add(max(P(847, 853), P(1501, 1513)).mul(szeroka.oneMinus())))), poza = f1(jez.oneMinus().mul(park.oneMinus()).mul(woda.oneMinus())), plama = f1(mix(cos(u.mul(2 * Math.PI / 52)).mul(.5).add(.5), .5, gdy(pu, 26)).mul(P(60, 150).add(P(810, 870)).add(P(1170, 1230)).add(P(1440, 1540))).mul(.22));
  const swieci = f3(vec3(1, .60, .20).mul(pasek(a, float(-99), k.mul(11).add(3), px)).mul(1.7).add(vec3(.10, .74, .86).mul(P(1185, 1200)).mul(1.4)).add(mix(vec3(1, .86, .66), vec3(1, .10, .04), step(0, v.negate())).mul(auto).mul(1.3)).add(vec3(1, .74, .46).mul(lat).mul(4.2)));
  swieci.addAssign(k0.mul(vec3(...JASNE).mul(poza).mul(plama.add(.17)).add(vec3(...ZIMNE).mul(jez).mul(1.05)).add(vec3(...CIEPLE).mul(poza.mul(.05).add(park.mul(al.mul(.34).add(.17))))))); return { barwa: k0, swieci, polysk: f1(0), woda };
}

/** Plac z obrazu: kopuła dworca pośrodku, pierścienie ogrodów i wody ze świetlną krawędzią, szesnaście grobli, kręgi lądowisk na skraju. `x`, `y` od środka placu. Kopuła, wejścia i drzewa są bryłami. */
function plac(x, y, r, px) {
  const P = (x0, x1) => pasek(r, float(x0), float(x1), px), kat = f1(atan(y, x)), woda = f1(P(520, 640).add(P(1262, 1420))), ogrod = f1(P(652, 912).add(P(1432, 1650))), rant = f1(P(640, 652).add(P(1250, 1262)).add(P(1420, 1432))), zloto = f1(P(912, 924).add(P(1650, 1662))), turkus = f1(P(1961, 1971));
  // kamień w pierścieniach po 54 m, na przecięciach chłodne plamy latarni
  const pr = f1(floor(r.div(54))), w = f1(kat.div(2 * Math.PI).mul(floor(max(pr, 1).mul(6)))), pole = f1(mix(los1(vec2(floor(w), pr)), .5, gdy(px, 40))), dl = f1(r.mul(2 * Math.PI).div(floor(max(pr, 1).mul(6)))), fuga = f1(max(pasCo(r, 54, 1.6, px), pasCoN(w.mul(dl), dl, float(1.6), px))), d = f1(length(vec2(fract(r.div(54)).sub(.5), fract(w).sub(.5)))), kamien = f3(mix(mix(vec3(.36, .355, .34), vec3(.47, .46, .435), pole), vec3(.62, .60, .55), fuga));
  const odG = f1(fract(kat.sub(Math.PI / 16).div(Math.PI / 8).add(.5)).sub(.5).mul(Math.PI / 8)), bok = f1(abs(r.mul(sin(odG)))), grobla = f1(pasek(bok, float(-1), float(26), px).mul(P(300, 1960))), krG = f1(pasek(bok, float(24), float(27), px).mul(P(300, 1960)));
  const listki = f1(mix(los1(floor(vec2(x, y).div(7))), .5, gdy(px, 7))), ziel = f3(mix(vec3(.018, .042, .014), vec3(.050, .098, .030), listki)); const k = f3(kamien); k.assign(mix(k, ziel, ogrod)); k.assign(mix(k, vec3(.006, .030, .040), woda)); k.assign(mix(k, vec3(.66, .63, .58), rant)); k.assign(mix(k, kamien, grobla)); k.assign(mix(k, vec3(.60, .575, .53), krG));
  const m = f1(kat.sub(.06).div(Math.PI / 12)), i = f1(floor(m.add(.5))), f0 = f1(i.mul(Math.PI / 12).add(.06)), rl = f1(length(vec2(x, y).sub(vec2(cos(f0), sin(f0)).mul(1812)))), jest = f1(step(.5, abs(i.add(24).mod(3).sub(2)))), krag = f1(max(pasek(rl, float(89), float(95), px), pasek(rl, float(40), float(42), px).mul(.35)).mul(jest)); k.assign(mix(k, k.mul(.62), pasek(rl, float(-9), float(89), px).mul(jest)));
  const w144 = f1(kat.mul(144 / (2 * Math.PI))), lat = f1(P(976, 984).add(P(1116, 1124)).add(P(1696, 1704)).add(P(1926, 1934)).mul(pasCoN(w144.mul(r).mul(2 * Math.PI / 144), r.mul(2 * Math.PI / 144), float(7), px))), kam = f1(ogrod.add(woda).oneMinus().max(grobla));
  const swieci = f3(k.mul(vec3(...ZIMNE)).mul(kam).mul(mix(exp(d.mul(-4)), .24, gdy(px, 27)).mul(.40).add(.13)).add(vec3(1, .74, .42).mul(zloto.mul(grobla.oneMinus())).mul(1.5)).add(vec3(.10, .74, .86).mul(turkus.add(krag)).mul(1.7)).add(vec3(1, .86, .66).mul(lat).mul(3)).add(k.mul(vec3(...CIEPLE)).mul(ogrod).mul(.16)));
  return { barwa: k, swieci, polysk: f1(0), woda: f1(woda.mul(grobla.oneMinus())) };
}

/** Posadzka: `x`, `y` w osiach miasta, `osie(x, y)` → odczyt tabeli osi, `doMuru` — metry do ściany nabrzeża (dalej niż 600: nie dotyczy). */
export function posadzka(x, y, px, osie, czas, doMuru) {
  const O = osie(x, y), yT = f1(y.sub(TOR_Z)), r = f1(length(vec2(x, yT))), barwa = f3(vec3(.062, .063, .068)), swieci = f3(vec3(0)), polysk = f1(0), woda = f1(0), rodzajW = f1(WODA.staw), p = f2(vec2(x, y));
  // Zaułki i podwórza: ciemna nawierzchnia, trawniki środkiem, latarnie przy ścianach. Po stronie mieszkań zieleni jest dużo więcej, z krętymi alejkami.
  const uLudzi = f1(smoothstep(-200, 200, x.sub(O.ludzie))), uTowaru = f1(smoothstep(200, -200, x.sub(O.towar))), n1 = f1(fala(p, 210, 260)), zie = f1(smoothstep(mix(float(.34), -.55, uLudzi).add(uTowaru), mix(float(.42), -.45, uLudzi).add(uTowaru), n1)), listki = f1(mix(los1(floor(p.div(11))), .5, gdy(px, 11))), gaj = f1(smoothstep(-.1, .35, fala(p.add(900), 240, 310))), tr = f3(mix(vec3(.060, .105, .034), vec3(.026, .054, .018), gaj).mul(listki.mul(.7).add(.65)));
  const alejka = f1(clamp(float(4.5).sub(abs(fala(p, 190, 260).add(.1)).mul(175)).div(max(px, 1)).add(.5), 0, 1).mul(clamp(float(9).div(max(px, 1)), 0, 1)).mul(uLudzi)), sp = f1(max(pasCo(x, 60, 1.6, px), pasCo(y, 60, 1.6, px))), doLampy = f1(length(vec2(fract(x.div(156)).sub(.5).mul(156), fract(y.div(104)).sub(.5).mul(104))));
  barwa.mulAssign(sp.mul(.5).add(1)); barwa.assign(mix(mix(barwa, tr, zie), vec3(.26, .24, .205), alejka)); swieci.assign(barwa.mul(vec3(...ZIMNE)).mul(zie.oneMinus().mul(.34).add(.10)).add(vec3(...ZIMNE).mul(mix(doLampy.div(-17).exp().mul(.13).add(smoothstep(3, 1.5, doLampy).mul(.7)), .015, gdy(px, 26))).mul(zie.oneMinus())).add(tr.mul(vec3(1, .95, .72)).mul(zie).mul(.30)).add(vec3(...CIEPLE).mul(alejka).mul(.12)));
  // Jedna ulica na piksel: późniejsza na liście leży na wierzchu. Graf liczy przekrój raz, więc shader nie rośnie z liczbą ulic.
  // Pasy filtruje się osobno w poprzek i wzdłuż drogi: pod ostrym kątem piksel jest długi, ale wąski, i linia toru nie może się wtedy rozlać.
  const e = f1(1e9), s = f1(0), k = f1(.3247), tor = f1(0), pe = f1(px), pw = f1(px), szer = (q) => f1(max(abs(dFdx(q)), abs(dFdy(q))).clamp(.02, 4000)), nach = f1(0), bierz = (d0, w0, skala, szyny = 0, poza = null, rodzaj = WODA.staw, s1 = 0) => { const d1 = f1(d0), w = f1(w0), a = szer(d1), b = szer(w), d = poza ? f1(d1.add(poza)) : d1, pol = skala === 1 ? 1540 : 500; If(abs(d).lessThan(pol), () => { e.assign(d); s.assign(w); k.assign(skala); tor.assign(szyny); pe.assign(a); pw.assign(b); rodzajW.assign(rodzaj); nach.assign(s1); }); }, U = 500 / 1540, pusto = step(r, 2190).mul(1e9);
  bierz(f1(y.sub(O.ulicaG)), x, U); bierz(f1(y.sub(O.ulicaD)), x, U); bierz(yT, x, U, 0, step(x, -23200).mul(1e9).add(pusto)); bierz(f1(x.sub(O.towar)), y, U, 1); bierz(f1(x.sub(O.ludzie)), y, U, 1); bierz(r.sub(KOLO.ulica), atan(yT, x).mul(KOLO.ulica), U); bierz(f1(y.sub(O.dokiG)), x, 1, 0, null, WODA.doki, O.sDokiG); bierz(f1(y.sub(O.dokiD)), x, 1, 0, null, WODA.doki, O.sDokiD); bierz(x.sub(O.aleja), y, 1, 0, pusto, WODA.aleja, O.sAleja);
  If(abs(e).lessThan(1e6), () => { const j = przekrojAlei(s, e, k, pw, pe, czas); barwa.assign(j.barwa); swieci.assign(j.swieci); woda.assign(j.woda); swieci.addAssign(vec3(1, .62, .26).mul(tor).mul(pasek(abs(e), float(-99), float(38), px)).mul(.10)); });
  If(r.lessThan(2230), () => { const j = plac(x, yT, r, px), w = f1(smoothstep(2215, 2185, r)); barwa.assign(mix(barwa, j.barwa, w)); swieci.assign(mix(swieci, j.swieci, w)); woda.assign(mix(woda, j.woda, w)); rodzajW.assign(WODA.plac); });
  // Nabrzeże: przy murze betonowa krawędź, dalej dwie jezdnie dla dźwigów i ładunku.
  If(doMuru.lessThan(560).and(abs(e).greaterThan(1e6)), () => { const M = (a, b) => pasek(doMuru, float(a), float(b), px), droga = f1(M(42, 80).add(M(106, 144))), linia = f1(M(60, 62).add(M(124, 126)).mul(pasCo(x, 18, 9, px))), plyta = f3(vec3(.255, .260, .270).mul(max(pasCo(x, 31, .7, px), pasCo(doMuru, 31, .7, px)).mul(-.35).add(1)));
    const ile = f1(smoothstep(560, 470, doMuru)); barwa.assign(mix(barwa, mix(mix(plyta, vec3(.055, .057, .062), droga), vec3(.55, .53, .48), linia), ile)); barwa.assign(mix(barwa, vec3(.66, .63, .58), M(0, 9))); barwa.assign(mix(barwa, vec3(.60, .38, .07), M(14, 17))); swieci.assign(mix(swieci, barwa.mul(vec3(...ZIMNE)).mul(mix(cos(x.mul(2 * Math.PI / 72)).mul(.5).add(.5).pow(2), .375, gdy(px, 36)).mul(M(24, 162).mul(.62)).add(.13)).add(vec3(...ZIMNE).mul(M(9, 11.5)).mul(.75)), ile)); });
  return { barwa, swieci, polysk, woda, rodzajW, bokOsi: e, nachylenie: nach };
}

/** Dno basenu: wielkie płyty z żółtymi znakami stanowisk, lampy na skrzyżowaniach pól, przy murach i pirsach łagodna poświata. `doMuru` — metry do ściany nabrzeża. */
export function dno(x, y, px, doMuru) {
  const pl = (A, B, sp) => { const rz = floor(y.div(B)), o = x.div(A).add(fract(rz.mul(.5))); return [f1(max(pasCo(o.mul(A), A, sp, px), pasCo(y, B, sp, px))), f1(mix(los1(vec2(floor(o), rz)), .5, gdy(px, B)))]; }, [s1, t1] = pl(310, 155, 7), [s2, t2] = pl(62, 31, 1.6), n = f1(szum(vec2(x, y).div(700))), znak = f1(pasCo(x, 620, 7, px).mul(mix(step(.35, fract(y.div(90))), .65, gdy(px, 60))));
  const d = f1(length(vec2(fract(x.div(310)).sub(.5), fract(y.div(310)).sub(.5)))), lam = f1(mix(exp(d.mul(-7)), .12, gdy(px, 150))), punkt = f1(mix(smoothstep(.016, .010, d), 0, gdy(px, 9))), barwa = f3(mix(vec3(.175, .180, .190).mul(t1.sub(.5).mul(.55).add(t2.sub(.5).mul(.30)).add(1)).mul(max(s1.mul(.6), s2.mul(.35)).oneMinus()), vec3(.55, .42, .16), znak));
  const muru = f1(exp(max(doMuru, 0).div(-240))); return { barwa, swieci: f3(barwa.mul(vec3(...ZIMNE)).mul(n.mul(.16).add(.12).add(lam.mul(.62)).add(muru.mul(.55))).add(vec3(...ZIMNE).mul(punkt).mul(1.6)).add(vec3(.10, .74, .86).mul(pasek(doMuru, float(26), float(30), px)).mul(.9))), polysk: f1(0) };
}

/**
 * Odkryty stopień tarasu: ogrody, ścieżki i ciepłe lampy (`taras`). Dach kwartału (`dach`):
 * `okoX`, `okoY` — o ile metrów w bok ucieka promień do oka na każdy metr wysokości.
 * Dach kwartału. K — wiersz tabeli (`miastoBarwy.js`): kratka, udział zieleni, barwa, światło. `domy` 0…1 — 1 tam, gdzie prawdziwe domy już stoją i klocki mają zniknąć.
 */
export function taras(x, y, px, K) {
  const p = f2(vec2(x, y)), n1 = f1(fala(p.add(K.opis.y.mul(70)), 62, 84)), zie = f1(smoothstep(-.42, -.30, n1).mul(K.sciana.w.mul(.9).oneMinus())), listki = f1(mix(los1(floor(p.div(4))), .5, gdy(px, 4))), krzak = f1(mix(step(.52, los1(floor(p.div(9)))), .48, gdy(px, 9))), tr = f3(mix(vec3(.040, .085, .026), vec3(.024, .050, .016), krzak).mul(listki.mul(.6).add(.75))), pl = f1(max(pasCo(x, 13, .5, px), pasCo(y, 13, .5, px))), k = f3(mix(vec3(.33, .325, .315).mul(pl.mul(.35).oneMinus()), tr, zie));
  const lampa = f1(mix(cos(x.add(y).mul(2 * Math.PI / 46)).mul(.5).add(.5).pow(3), .31, gdy(px, 40))); return { barwa: k, swieci: f3(k.mul(vec3(...CIEPLE)).mul(lampa.mul(.55).add(.10))), polysk: f1(0) };
}
export function dach(x, y, px, pk, K, domy, okoX, okoY) {
  const p = f2(vec2(x, y).sub(K.kratka.xy)), c = K.kratka.z, s = K.kratka.w, q = f2(vec2(p.x.mul(c).add(p.y.mul(s)), p.y.mul(c).sub(p.x.mul(s)))), co = K.opis.x.mul(KOMORKA), los = K.opis.y, zielen = K.opis.z, rodzaj = K.dach.w, ton = K.dach.xyz, barwa = f3(ton), swieci = f3(vec3(0)), polysk = f1(0), staw = f1(0);
  // ulice dachu: jezdnia 14 m, po bokach chodniki i lampy
  const pasU = (t) => f1(clamp(float(13).sub(abs(fract(t.div(co)).mul(co).sub(13))).div(max(px, .5)).add(.5), 0, 1).mul(clamp(float(26).div(max(px, 1)), 0, 1))), u1 = pasU(q.x), u2 = pasU(q.y), ulica = f1(max(u1, u2)), jezd = f1(max(u1.mul(smoothstep(7.5, 6.5, abs(fract(q.x.div(co)).mul(co).sub(13)))), u2.mul(smoothstep(7.5, 6.5, abs(fract(q.y.div(co)).mul(co).sub(13))))));
  const kaf = f1(K.opis.w.mul(KOMORKA)), g = f1(gdy(pk, 70)), W0 = f1(kaf.mul(.42).add(22));
  // Klocek w miejscu `p` kratki: czy stoi, jego losy i zieleń.
  const klockiW = (a) => { const blok = floor(a.div(co)), wB = f2(fract(a.div(co)).mul(co).sub(26)), kb = floor(wB.div(kaf)), sol = f1(blok.x.mul(13.1).add(blok.y.mul(7.7)).add(los)), wK = f2(fract(wB.div(kaf)).mul(kaf)), brzeg = f1(min(min(wK.x, kaf.sub(wK.x)), min(wK.y, kaf.sub(wK.y)))), l = f1(los1(kb.add(vec2(sol, sol.mul(1.3))))); return { stoi: f1(smoothstep(4, 9, brzeg).mul(step(0, min(wB.x, wB.y))).mul(gdy(pk, 26).oneMinus()).add(gdy(pk, 26).mul(.72))), l2: f1(los1(kb.add(vec2(sol.add(31), sol)))), zielen: f1(mix(step(l, zielen), zielen, g)) }; };
  // Dachy klocków leżą wyżej niż ulica, więc pod ostrym kątem przesuwają się względem niej. Gdzie wzrok trafia między nimi, widać ścianę z oknami.
  const przes = f2(vec2(okoX.mul(c).add(okoY.mul(s)), okoY.mul(c).sub(okoX.mul(s))).clamp(-3, 3).mul(W0)), T = klockiW(q.sub(przes)), D = klockiW(q.sub(przes.mul(.35))), klocek = T.stoi, l2 = T.l2, jestZielen = T.zielen, sciana = f1(D.stoi.mul(T.stoi.oneMinus()).mul(D.zielen.oneMinus()));
  const trawa = f3(vec3(.050, .098, .030).mul(mix(los1(floor(q.div(9))), .5, gdy(px, 9)).mul(.5).add(.75)));
  // z daleka: klocki domów w barwie dzielnicy, jaśniejsze i ciemniejsze, część świeci oknami
  const zGory = f1(smoothstep(8, 34, pk)), daleki = f3(mix(ton.mul(zGory.mul(.04).add(.22)), mix(ton.mul(mix(l2.mul(l2), .33, g).mul(zGory.mul(.15).add(1.75)).add(zGory.mul(.12).add(.28))), trawa, jestZielen), klocek)); const oswietlony = f1(mix(step(.72, l2).mul(2.6).add(.25), .98, g)).mul(jestZielen.mul(.85).oneMinus()).mul(klocek);
  // z bliska: chodniki i ogrody pod prawdziwymi domami
  const [a, b] = [pasCo(q.x, 6.5, .4, px), pasCo(q.y, 6.5, .4, px)], bliski = f3(mix(mix(ton, vec3(.16, .158, .152), .55).mul(max(a, b).mul(-.28).add(1)), trawa, f1(mix(step(los1(floor(q.div(KOMORKA)).add(los)), zielen.mul(.8).add(.10)), zielen, gdy(px, KOMORKA)))));
  barwa.assign(mix(daleki, bliski, domy)); daleki.assign(mix(daleki, K.sciana.xyz.mul(.75), sciana)); swieci.assign(K.swiatlo.xyz.mul(oswietlony.mul(1.05).add(sciana.mul(D.l2.mul(2.6).add(.5)))).mul(domy.oneMinus()));
  const lampa = f1(mix(cos(q.x.add(q.y).mul(2 * Math.PI / 52)).mul(.5).add(.5).pow(4).mul(1.8).add(.35), .85, gdy(px, 40)));
  barwa.assign(mix(barwa, mix(vec3(.15, .148, .142), vec3(.040, .041, .044), jezd), ulica)); swieci.assign(mix(swieci.add(vec3(...ZIMNE).mul(.012)), mix(vec3(...ZIMNE), vec3(...CIEPLE), step(rodzaj, .5).mul(K.sciana.w.oneMinus()).mul(.35)).mul(barwa.mul(.9).add(.022)).mul(lampa).mul(mix(step(.45, los1(vec2(floor(q.x.div(co)).add(floor(q.y.div(co)).mul(3)), los))).mul(1.1).add(.45), 1, gdy(px, 300))), ulica));
  // Zieleń, woda, pola, tory i kopce mają własny rysunek zamiast klocków.
  If(rodzaj.greaterThan(.5), () => {
    const f = f1(fala(q, 210, 330)), szer = f1(clamp(float(9).div(max(px, 1)), 0, 1)), alejka = (e, m) => clamp(float(4.5).sub(abs(e).mul(m)).div(max(px, 1)).add(.5), 0, 1), sciezka = f1(max(alejka(f.sub(.12), 190), alejka(fala(q.yx.add(700), 260, 190).add(.2), 170)).mul(szer)), las = f1(smoothstep(-.05, .30, fala(q.add(1300), 330, 470))), park = f3(mix(trawa.mul(1.1), vec3(.020, .046, .016).mul(mix(los1(floor(q.div(11))), .5, gdy(px, 11)).mul(.9).add(.6)), las)); park.assign(mix(park, vec3(.25, .235, .205), sciezka.mul(.9)));
    const jasne = f3(vec3(...CIEPLE).mul(sciezka).mul(.085)); If(rodzaj.lessThan(2.5), () => { barwa.assign(park); swieci.assign(jasne.add(vec3(.95, 1, .80).mul(park).mul(.34)));      // latarnie alejek świecą na trawę

      If(rodzaj.greaterThan(1.5), () => { const sr = p, rr = f1(length(sr).add(fala(sr, 420, 610).mul(150))), woda = f1(smoothstep(780, 770, rr)); barwa.assign(mix(barwa, vec3(.42, .36, .25), smoothstep(806, 800, rr))); barwa.assign(mix(barwa, vec3(.016, .075, .105), woda)); swieci.assign(mix(swieci, vec3(.004, .022, .034).add(vec3(...CIEPLE).mul(smoothstep(700, 770, rr)).mul(.05)), woda)); staw.assign(woda); });
    }).ElseIf(rodzaj.lessThan(3.5), () => { const pl = floor(q.div(vec2(430, 260))), lp = f1(los1(pl.add(los))); barwa.assign(mix(mix(vec3(.105, .135, .040), vec3(.235, .195, .080), step(.45, lp)), vec3(.150, .108, .065), step(.78, lp)).mul(pasCo(q.y, 13, 5, px).mul(-.22).add(1))); barwa.assign(mix(barwa, vec3(.045, .070, .024), max(pasCo(q.x.add(5), 430, 10, px), pasCo(q.y.add(5), 260, 10, px)))); const dom = f1(step(.86, los1(pl.add(los).add(8)))), odD = f1(length(q.sub(pl.add(.5).mul(vec2(430, 260))))); swieci.assign(vec3(1, .64, .32).mul(dom).mul(mix(exp(odD.div(-26)).mul(.42), .018, gdy(pk, 60)))); })      // przy co siódmym polu lampa gospodarstwa
      .ElseIf(rodzaj.lessThan(4.5), () => { const tor = f1(pasCo(q.y, 14, 3, px)), wagon = f1(step(.45, los1(vec2(floor(q.x.div(330)), floor(q.y.div(14)).add(los)))).mul(pasCo(q.x, 66, 60, px)).mul(pasCo(q.y.add(4), 14, 10, px))), kw = f1(los1(vec2(floor(q.x.div(66)), floor(q.y.div(14)).add(5)))); barwa.assign(mix(vec3(.052, .048, .044), vec3(.17, .165, .16), tor)); barwa.assign(mix(barwa, mix(mix(vec3(.36, .115, .06), vec3(.52, .27, .055), step(.35, kw)), mix(vec3(.62, .60, .55), vec3(.025, .15, .17), step(.8, kw)), step(.6, kw)), wagon.mul(gdy(px, 40).mul(.4).oneMinus()))); swieci.assign(vec3(1, .86, .62).mul(mix(pasCo(q.x, 260, 26, px).mul(pasCo(q.y, 210, 26, px)).mul(.9), .012, gdy(px, 60))).add(.006)); })
      .ElseIf(rodzaj.lessThan(5.5), () => { const pole = f1(max(pasCo(q.x, 360, 8, px), pasCo(q.y, 240, 8, px))); barwa.assign(mix(mix(vec3(.170, .140, .092), vec3(.115, .120, .070), smoothstep(-.2, .3, f)), vec3(.40, .39, .35), pole.mul(.75))); swieci.assign(vec3(...ZIMNE).mul(pasCo(q.x, 360, 24, px).mul(pasCo(q.y, 240, 24, px)).mul(1.0).add(.008))); })
      .Else(() => { barwa.assign(mix(vec3(.066, .084, .040).mul(f.mul(.2).add(1)), vec3(.11, .11, .105), ulica)); swieci.assign(vec3(...CIEPLE).mul(ulica).mul(lampa).mul(.050)); });
  });
  return { barwa, swieci, polysk, woda: staw };
}

/** Odczyt osi ulic z bufora: `T` — bufor liczb, `o` — opis z `tabelaOsi`. x, y w metrach od środka miasta. */
export function odczytOsi(T, o, jednostka, s0, od) {
  const krok = 2 ** 8 * jednostka, x0 = o.i0 * jednostka - s0, w = (t, n) => { const i = uint(clamp(floor(t), 0, n - 2)).toVar(); return [i, f1(clamp(t.sub(float(i)), 0, 1))]; };
  return (x, y) => { const [i, t] = w(f1(y.add(SZER).div(krok)), o.nD), [j, s] = w(f1(x.sub(x0).div(krok)), o.nX), oi = i.mul(uint(5)).add(uint(od)).toVar(), oj = j.mul(uint(4)).add(uint(od + o.odX)).toVar(), p = (k) => f1(mix(T.element(oi.add(uint(k))), T.element(oi.add(uint(k + 5))), t)), l = (k) => f1(mix(T.element(oj.add(uint(k))), T.element(oj.add(uint(k + 4))), s)); const nachP = (k) => f1(T.element(oi.add(uint(k + 5))).sub(T.element(oi.add(uint(k)))).div(krok)), nachL = (k) => f1(T.element(oj.add(uint(k + 4))).sub(T.element(oj.add(uint(k)))).div(krok)); return { aleja: p(0), towar: p(1), ludzie: p(2), dokiG: l(0), dokiD: l(1), ulicaG: l(2), ulicaD: l(3), sAleja: nachP(0), sDokiG: nachL(0), sDokiD: nachL(1) }; };
}
