// DACHY KWARTAŁÓW I POSADZKA MIASTA w pikselu. Dach ma kratkę ulic tę samą, którą układa `miastoKwartal.js`, więc domy stoją przy narysowanych jezdniach. Dalej, niż stoją
// domy, ich miejsce zajmują klocki w barwie dzielnicy, dlatego dzielnice czyta się z orbity.
import { If, abs, clamp, cos, float, floor, fract, length, max, min, mix, sin, smoothstep, step, uint, vec2, vec3 } from 'three/tsl';
import { ALEJA, KOLO, TOR_Z, ULICA } from '../../../game/ringSzeroki/miastoWojsko.js';
import { KOMORKA } from '../../../game/ringSzeroki/miastoKwartal.js';
import { SZER } from '../../../game/ringSzeroki/miastoOsie.js';
import { CIEPLE, ZIMNE, f1, f2, f3, los1, pasCo } from './swiatlo.js';

const gdy = (px, m) => smoothstep(m * .35, m * .95, px);
const fala = (p, a, b) => sin(p.x.div(a).add(sin(p.y.div(b)).mul(1.7))).mul(.6).add(sin(p.y.div(a * .71).sub(p.x.div(b * 1.3))).mul(.4));
/** Światła aut na pasie: `s` droga w kierunku jazdy, `e` od osi pasa. Z daleka zostaje sama smuga. */
const auta = (s, e, px, sol, rzadko) => { const o = f1(s.div(rzadko)), k = floor(o), jest = step(.42, los1(vec2(k, sol))), f = f1(abs(fract(o).sub(.5)).mul(rzadko)); return mix(jest.mul(smoothstep(11, 5, f)).mul(smoothstep(5.5, 2.5, abs(e))), float(.58 * 16 / rzadko * .13), gdy(px, 9)); };

/**
 * Jezdnia o szerokości `pol` × 2 wokół osi: `e` od osi, `s` wzdłuż. Bulwar z zielenią i kanałem albo podstawa wiaduktu na środku, pasy ruchu, chodniki, latarnie co 90 m.
 */
function jezdnia(e, s, pol, bulwar, px, czas, kolej) {
  const a = f1(abs(e)), W = bulwar ? 172 : 118, pasy = f1(pasCo(a.add(W * .32), W, W * .66, px)), chodnik = f1(smoothstep(pol - (bulwar ? 330 : 130), pol - (bulwar ? 322 : 124), a)), srodek = f1(smoothstep(bulwar ? 232 : 60, bulwar ? 226 : 56, a)), jazda = f1(chodnik.oneMinus().mul(srodek.oneMinus()));
  const k = f3(mix(vec3(.052, .053, .056), vec3(.034, .035, .038), pasy)), lampaS = f1(mix(cos(s.mul(2 * Math.PI / 90)).mul(.5).add(.5).pow(3), .31, gdy(px, 60))), odLampy = f1(max(smoothstep(70, 0, abs(a.sub(pol - (bulwar ? 330 : 130)))), smoothstep(60, 0, abs(a.sub(bulwar ? 236 : 62))))), szczyt = f1(odLampy.mul(lampaS).mul(1.5).add(.42));      // latarnie stoją rzędami przy krawężnikach i przy bulwarze
  k.assign(mix(k, vec3(.40, .39, .37), pasCo(a.add(1), 19, 1.4, px).mul(pasCo(s, 36, 20, px)).mul(pasy).mul(jazda).mul(.6)));
  k.assign(mix(k, vec3(.135, .131, .124).mul(pasCo(s, 13, .8, px).mul(.35).oneMinus()).mul(pasCo(a, 13, .8, px).mul(.35).oneMinus()), chodnik));
  if (bulwar) { const kepy = f1(mix(los1(floor(vec2(e, s).div(13))), .5, gdy(px, 13))); k.assign(mix(k, vec3(.026, .046, .018).mul(kepy.mul(.9).add(.5)), srodek)); k.assign(mix(k, vec3(.006, .020, .026), srodek.mul(smoothstep(44, 40, a)))); k.assign(mix(k, vec3(.21, .205, .195), srodek.mul(max(smoothstep(4, 3, abs(a.sub(70))), smoothstep(4, 3, abs(a.sub(180))))))); } else k.assign(mix(k, vec3(.10, .10, .098), srodek));
  const nr = f1(floor(a.add(W * .32).div(W))), wPrawo = step(0, e), kier = wPrawo.mul(2).sub(1), e2 = f1(fract(a.add(W * .32).div(W)).mul(W).sub(W * .33)), pas = f1(floor(e2.div(19))), eP = f1(e2.sub(pas.add(.5).mul(19))), v = nr.mul(6).add(38), droga = f1(s.mul(kier).sub(czas.mul(v)));
  const biale = f1(auta(droga, eP, px, nr.mul(7).add(pas).add(3), 74).mul(pasy).mul(jazda)), lampy = f3(vec3(...ZIMNE).mul(k.mul(3.0).add(.020)).mul(szczyt).mul(jazda.mul(.85).add(chodnik.mul(.62)).add(srodek.mul(bulwar ? .70 : .35))));
  const krawedz = f1(smoothstep(3.5, 1.5, abs(a.sub(pol - (bulwar ? 326 : 127)))).mul(gdy(px, 6).oneMinus()).add(gdy(px, 6).mul(clamp(float(4).div(px), 0, 1)).mul(clamp(float(1).sub(abs(a.sub(pol - (bulwar ? 326 : 127))).div(px)), 0, 1)))); lampy.addAssign(vec3(...ZIMNE).mul(krawedz).mul(.85)); if (kolej) lampy.addAssign(vec3(1, .62, .26).mul(srodek).mul(.16));      // torowisko pod wiaduktem świeci ciepło: linie kolei widać z góry
  return { barwa: k, swieci: f3(lampy.add(mix(vec3(1, .10, .045), vec3(1, .96, .86), step(.5, fract(nr.mul(.5).add(wPrawo.mul(.5))))).mul(biale).mul(1.15))) };
}

/** Posadzka: `x`, `y` w osiach miasta, `osie(x, y)` → odczyt tabeli osi. */
export function posadzka(x, y, px, osie, czas) {
  const O = osie(x, y), barwa = f3(vec3(.070, .070, .071)), swieci = f3(vec3(0)), yT = f1(y.sub(TOR_Z)), r = f1(length(vec2(x, yT)));
  // Zaułki i podwórza: ciemna nawierzchnia z polami, lampy na ścianach obok.
  const [sx, sy] = [pasCo(x, 52, 1.2, px), pasCo(y, 52, 1.2, px)]; barwa.mulAssign(max(sx, sy).mul(.6).add(1)); const doLampy = f1(length(vec2(fract(x.div(156)).sub(.5).mul(156), fract(y.div(104)).sub(.5).mul(104)))); swieci.assign(vec3(...ZIMNE).mul(mix(doLampy.div(-17).exp().mul(.16).add(smoothstep(3, 1.5, doLampy).mul(.8)), .022, gdy(px, 26)).add(.014)));
  // Po stronie mieszkań zaułki są zielone: trawa, drzewa i kręte alejki z ciepłymi lampami.
  const uLudzi = f1(smoothstep(-200, 200, x.sub(O.ludzie))); If(uLudzi.greaterThan(0), () => { const p = vec2(x, y), a = f1(fala(p, 190, 260).add(.1)), al = f1(clamp(float(4.5).sub(abs(a).mul(175)).div(max(px, 1)).add(.5), 0, 1).mul(clamp(float(9).div(max(px, 1)), 0, 1))), gaj = f1(smoothstep(-.1, .35, fala(p.add(900), 240, 310))), tr = f3(mix(vec3(.060, .105, .034), vec3(.026, .054, .018), gaj).mul(mix(los1(floor(p.div(11))), .5, gdy(px, 11)).mul(.7).add(.65))); barwa.assign(mix(barwa, mix(tr, vec3(.26, .24, .205), al), uLudzi)); swieci.assign(mix(swieci, tr.mul(vec3(1, .95, .72)).mul(.42).add(vec3(...CIEPLE).mul(al).mul(.12)), uLudzi)); });
  const wezel = (e, s, pol, bulwar, kolej = false) => If(abs(e).lessThan(pol), () => { const j = jezdnia(e, s, pol, bulwar, px, czas, kolej); barwa.assign(j.barwa); swieci.assign(j.swieci); });
  wezel(f1(y.sub(O.ulicaG)), x, ULICA / 2, false); wezel(f1(y.sub(O.ulicaD)), x, ULICA / 2, false); wezel(f1(x.sub(O.towar)), y, ULICA / 2, false, true); wezel(f1(x.sub(O.ludzie)), y, ULICA / 2, false, true); wezel(f1(yT.add(step(x, -23200).mul(1e5)).add(step(r, KOLO.wewnatrz).mul(1e5))), x, ULICA / 2, false);
  wezel(f1(r.sub(KOLO.ulica)), f1(x.div(r.add(1)).mul(KOLO.ulica)), ULICA / 2, false); wezel(f1(y.sub(O.dokiG)), x, ALEJA / 2, true); wezel(f1(y.sub(O.dokiD)), x, ALEJA / 2, true); wezel(f1(x.sub(O.aleja).add(step(r, KOLO.wewnatrz).mul(1e5))), y, ALEJA / 2, true);
  If(r.lessThan(KOLO.wewnatrz), () => {      // plac: kamienne kręgi, promienie, pierścień zieleni i lustro wody
    const kr = f1(pasCo(r, 210, 26, px)), pr = f1(max(pasCo(x.add(yT).mul(.7071), 640, 20, px), pasCo(x.sub(yT).mul(.7071), 640, 20, px))), k = f3(mix(vec3(.235, .226, .210), vec3(.075, .075, .078), max(kr, pr.mul(.8)))), z = f1(smoothstep(1500, 1496, r).mul(smoothstep(1040, 1044, r))), w = f1(smoothstep(640, 636, r));
    k.assign(mix(k, vec3(.040, .080, .026), z.mul(kr.oneMinus()))); k.assign(mix(k, vec3(.005, .018, .024), w)); barwa.assign(k); swieci.assign(vec3(...ZIMNE).mul(k.mul(1.9).add(.02)).mul(kr.mul(.9).add(.5)).add(vec3(...CIEPLE).mul(smoothstep(4, 1.5, abs(r.sub(640))).add(smoothstep(4, 1.5, abs(r.sub(1500)))).mul(1.6)).mul(gdy(px, 12).oneMinus())));
  });
  return { barwa, swieci };
}

/** Pasek nabrzeża i dno basenu. */
export function dno(x, y, px) {
  const pole = f1(max(pasCo(x, 310, 7, px), pasCo(y, 310, 7, px))), doLampy = f1(length(vec2(fract(x.div(620)).sub(.5).mul(620), fract(y.div(310)).sub(.5).mul(310)))), lampa = f1(mix(smoothstep(8, 5, doLampy).add(doLampy.div(-55).exp().mul(.075)), .006, gdy(px, 60))), n = f1(fala(vec2(x, y), 900, 1300)); return { barwa: f3(mix(vec3(.062, .063, .066).mul(n.mul(.18).add(1)), vec3(.24, .15, .035), pole.mul(.55))), swieci: f3(vec3(...ZIMNE).mul(lampa.mul(1.1).add(.006))) };
}

/**
 * `okoX`, `okoY` — o ile metrów w bok ucieka promień do oka na każdy metr wysokości.
 * Dach kwartału. K — wiersz tabeli (`miastoBarwy.js`): kratka, udział zieleni, barwa, światło. `domy` 0…1 — 1 tam, gdzie prawdziwe domy już stoją i klocki mają zniknąć.
 */
export function dach(x, y, px, K, domy, okoX, okoY) {
  const p = f2(vec2(x, y).sub(K.kratka.xy)), c = K.kratka.z, s = K.kratka.w, q = f2(vec2(p.x.mul(c).add(p.y.mul(s)), p.y.mul(c).sub(p.x.mul(s)))), co = K.opis.x.mul(KOMORKA), los = K.opis.y, zielen = K.opis.z, rodzaj = K.dach.w, ton = K.dach.xyz, barwa = f3(ton), swieci = f3(vec3(0)), polysk = f1(0);
  // ulice dachu: jezdnia 14 m, po bokach chodniki i lampy
  const pasU = (t) => f1(clamp(float(13).sub(abs(fract(t.div(co)).mul(co).sub(13))).div(max(px, .5)).add(.5), 0, 1).mul(clamp(float(26).div(max(px, 1)), 0, 1))), u1 = pasU(q.x), u2 = pasU(q.y), ulica = f1(max(u1, u2)), jezd = f1(max(u1.mul(smoothstep(7.5, 6.5, abs(fract(q.x.div(co)).mul(co).sub(13)))), u2.mul(smoothstep(7.5, 6.5, abs(fract(q.y.div(co)).mul(co).sub(13))))));
  const kaf = f1(K.opis.w.mul(KOMORKA)), g = f1(gdy(px, 70)), W0 = f1(kaf.mul(.42).add(22));
  // Klocek w miejscu `p` kratki: czy stoi, jego losy i zieleń.
  const klockiW = (a) => { const blok = floor(a.div(co)), wB = f2(fract(a.div(co)).mul(co).sub(26)), kb = floor(wB.div(kaf)), sol = f1(blok.x.mul(13.1).add(blok.y.mul(7.7)).add(los)), wK = f2(fract(wB.div(kaf)).mul(kaf)), brzeg = f1(min(min(wK.x, kaf.sub(wK.x)), min(wK.y, kaf.sub(wK.y)))), l = f1(los1(kb.add(vec2(sol, sol.mul(1.3))))); return { stoi: f1(smoothstep(4, 9, brzeg).mul(step(0, min(wB.x, wB.y))).mul(gdy(px, 26).oneMinus()).add(gdy(px, 26).mul(.72))), l2: f1(los1(kb.add(vec2(sol.add(31), sol)))), zielen: f1(mix(step(l, zielen), zielen, g)) }; };
  // Dachy klocków leżą wyżej niż ulica, więc pod ostrym kątem przesuwają się względem niej. Gdzie wzrok trafia między nimi, widać ścianę z oknami.
  const przes = f2(vec2(okoX.mul(c).add(okoY.mul(s)), okoY.mul(c).sub(okoX.mul(s))).clamp(-3, 3).mul(W0)), T = klockiW(q.sub(przes)), D = klockiW(q.sub(przes.mul(.35))), klocek = T.stoi, l2 = T.l2, jestZielen = T.zielen, sciana = f1(D.stoi.mul(T.stoi.oneMinus()).mul(D.zielen.oneMinus()));
  const trawa = f3(vec3(.050, .098, .030).mul(mix(los1(floor(q.div(9))), .5, gdy(px, 9)).mul(.5).add(.75)));
  // z daleka: klocki domów w barwie dzielnicy, jaśniejsze i ciemniejsze, część świeci oknami
  const daleki = f3(mix(ton.mul(.30), mix(ton.mul(mix(l2, .5, g).mul(1.35).add(.42)), trawa, jestZielen), klocek)); const oswietlony = f1(mix(step(.72, l2).mul(2.6).add(.25), .98, g)).mul(jestZielen.mul(.85).oneMinus()).mul(klocek);
  // z bliska: chodniki i ogrody pod prawdziwymi domami
  const [a, b] = [pasCo(q.x, 6.5, .4, px), pasCo(q.y, 6.5, .4, px)], bliski = f3(mix(mix(ton, vec3(.16, .158, .152), .55).mul(max(a, b).mul(-.28).add(1)), trawa, f1(mix(step(los1(floor(q.div(KOMORKA)).add(los)), zielen.mul(.8).add(.10)), zielen, gdy(px, KOMORKA)))));
  barwa.assign(mix(daleki, bliski, domy)); daleki.assign(mix(daleki, K.sciana.xyz.mul(.75), sciana)); swieci.assign(K.swiatlo.xyz.mul(oswietlony.mul(1.05).add(sciana.mul(D.l2.mul(2.6).add(.5)))).mul(domy.oneMinus()));
  const lampa = f1(mix(cos(q.x.add(q.y).mul(2 * Math.PI / 52)).mul(.5).add(.5).pow(4).mul(1.8).add(.35), .85, gdy(px, 40)));
  barwa.assign(mix(barwa, mix(vec3(.15, .148, .142), vec3(.040, .041, .044), jezd), ulica)); swieci.assign(mix(swieci.add(vec3(...ZIMNE).mul(.012)), mix(vec3(...ZIMNE), vec3(...CIEPLE), step(rodzaj, .5).mul(K.sciana.w.oneMinus()).mul(.35)).mul(barwa.mul(.9).add(.022)).mul(lampa).mul(mix(step(.45, los1(vec2(floor(q.x.div(co)).add(floor(q.y.div(co)).mul(3)), los))).mul(1.1).add(.45), 1, gdy(px, 300))), ulica));
  // Zieleń, woda, pola, tory i kopce mają własny rysunek zamiast klocków.
  If(rodzaj.greaterThan(.5), () => {
    const f = f1(fala(q, 210, 330)), szer = f1(clamp(float(9).div(max(px, 1)), 0, 1)), alejka = (e, m) => clamp(float(4.5).sub(abs(e).mul(m)).div(max(px, 1)).add(.5), 0, 1), sciezka = f1(max(alejka(f.sub(.12), 190), alejka(fala(q.yx.add(700), 260, 190).add(.2), 170)).mul(szer)), las = f1(smoothstep(-.05, .30, fala(q.add(1300), 330, 470))), park = f3(mix(trawa.mul(1.1), vec3(.020, .046, .016).mul(mix(los1(floor(q.div(11))), .5, gdy(px, 11)).mul(.9).add(.6)), las)); park.assign(mix(park, vec3(.25, .235, .205), sciezka.mul(.9)));
    const jasne = f3(vec3(...CIEPLE).mul(sciezka).mul(.085)); If(rodzaj.lessThan(2.5), () => { barwa.assign(park); swieci.assign(jasne.add(vec3(.95, 1, .80).mul(park).mul(.34)));      // latarnie alejek świecą na trawę

      If(rodzaj.greaterThan(1.5), () => { const sr = p, rr = f1(length(sr).add(fala(sr, 420, 610).mul(150))), woda = f1(smoothstep(780, 770, rr)); barwa.assign(mix(barwa, vec3(.42, .36, .25), smoothstep(806, 800, rr))); barwa.assign(mix(barwa, vec3(.016, .075, .105), woda)); swieci.assign(mix(swieci, vec3(.004, .022, .034).add(vec3(...CIEPLE).mul(smoothstep(700, 770, rr)).mul(.05)), woda)); polysk.assign(woda.mul(2.2)); });
    }).ElseIf(rodzaj.lessThan(3.5), () => { const pl = floor(q.div(vec2(430, 260))), lp = f1(los1(pl.add(los))); barwa.assign(mix(mix(vec3(.105, .135, .040), vec3(.235, .195, .080), step(.45, lp)), vec3(.150, .108, .065), step(.78, lp)).mul(pasCo(q.y, 13, 5, px).mul(-.22).add(1))); barwa.assign(mix(barwa, vec3(.045, .070, .024), max(pasCo(q.x.add(5), 430, 10, px), pasCo(q.y.add(5), 260, 10, px)))); swieci.assign(vec3(0)); })
      .ElseIf(rodzaj.lessThan(4.5), () => { const tor = f1(pasCo(q.y, 14, 3, px)), wagon = f1(step(.45, los1(vec2(floor(q.x.div(330)), floor(q.y.div(14)).add(los)))).mul(pasCo(q.x, 66, 60, px)).mul(pasCo(q.y.add(4), 14, 10, px))), kw = f1(los1(vec2(floor(q.x.div(66)), floor(q.y.div(14)).add(5)))); barwa.assign(mix(vec3(.052, .048, .044), vec3(.17, .165, .16), tor)); barwa.assign(mix(barwa, mix(mix(vec3(.36, .115, .06), vec3(.52, .27, .055), step(.35, kw)), mix(vec3(.62, .60, .55), vec3(.025, .15, .17), step(.8, kw)), step(.6, kw)), wagon.mul(gdy(px, 40).mul(.4).oneMinus()))); swieci.assign(vec3(1, .86, .62).mul(mix(pasCo(q.x, 260, 26, px).mul(pasCo(q.y, 210, 26, px)).mul(.9), .012, gdy(px, 60))).add(.006)); })
      .ElseIf(rodzaj.lessThan(5.5), () => { const pole = f1(max(pasCo(q.x, 360, 8, px), pasCo(q.y, 240, 8, px))); barwa.assign(mix(mix(vec3(.170, .140, .092), vec3(.115, .120, .070), smoothstep(-.2, .3, f)), vec3(.40, .39, .35), pole.mul(.75))); swieci.assign(vec3(...ZIMNE).mul(pasCo(q.x, 360, 24, px).mul(pasCo(q.y, 240, 24, px)).mul(1.0).add(.008))); })
      .Else(() => { barwa.assign(mix(vec3(.066, .084, .040).mul(f.mul(.2).add(1)), vec3(.11, .11, .105), ulica)); swieci.assign(vec3(...CIEPLE).mul(ulica).mul(lampa).mul(.050)); });
  });
  return { barwa, swieci, polysk };
}

/** Odczyt osi ulic z bufora: `T` — bufor liczb, `o` — opis z `tabelaOsi`. x, y w metrach od środka miasta. */
export function odczytOsi(T, o, jednostka, s0, od) {
  const krok = 2 ** 8 * jednostka, x0 = o.i0 * jednostka - s0, w = (t, n) => { const i = uint(clamp(floor(t), 0, n - 2)).toVar(); return [i, f1(clamp(t.sub(float(i)), 0, 1))]; };
  return (x, y) => { const [i, t] = w(f1(y.add(SZER).div(krok)), o.nD), [j, s] = w(f1(x.sub(x0).div(krok)), o.nX), oi = i.mul(uint(5)).add(uint(od)).toVar(), oj = j.mul(uint(4)).add(uint(od + o.odX)).toVar(), p = (k) => f1(mix(T.element(oi.add(uint(k))), T.element(oi.add(uint(k + 5))), t)), l = (k) => f1(mix(T.element(oj.add(uint(k))), T.element(oj.add(uint(k + 4))), s)); return { aleja: p(0), towar: p(1), ludzie: p(2), dokiG: l(0), dokiD: l(1), ulicaG: l(2), ulicaD: l(3) }; };
}
