// ELEWACJE MIASTA WOJSKOWEGO w pikselu: piętra, okna, spoiny i maszynownie z miejsca (u wzdłuż ściany, v w górę) [m]. Okna palą się całymi grupami, reszta ściany jest spokojna.
// Każda funkcja dostaje `px` — szerokość piksela na ścianie w metrach — i przy dużym pikselu przechodzi w średnią, więc miasto z daleka nie migocze.
import { abs, float, floor, fract, max, mix, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { CIEPLE, JASNE, ZIMNE, f1, f3, los1, pasCo } from './swiatlo.js';

export const OKLADZINA = [.70, .665, .61], RAMA = [.070, .075, .085], SZYBA = [.022, .036, .044];
const gdy = (px, m) => smoothstep(m * .35, m * .95, px);      // 0 — widać szczegół o rozmiarze m, 1 — został z niego odcień

/** Spoiny płyt A × B m: ułamek ciemnienia i odchylenie tonu płyty. */
export function plyty(u, v, A, B, px) { const rz = floor(v.div(B)), k = floor(u.div(A).add(fract(rz.mul(.5)))), s = max(pasCo(u.add(fract(rz.mul(.5)).mul(A)), A, .7, px), pasCo(v, B, .5, px)); return [s, mix(los1(vec2(k, rz)).sub(.5), 0, gdy(px, Math.min(A, B)))]; }

/** Które okna się palą: całe ciągi po 14 okien na dwóch piętrach, w ciągu gaśnie co czwarte. → jasność 0…1 (średnio ok. `gesto` × .5). */
export function pala(u, v, W, H, px, ziarno, gesto) {
  const ku = floor(u.div(W)), kv = floor(v.div(H)), g = f1(los1(vec2(floor(ku.div(14).add(los1(vec2(kv, ziarno)).mul(3))).add(ziarno), floor(kv.div(2)).add(ziarno.mul(1.7))))), o = f1(los1(vec2(ku.add(ziarno.mul(3.1)), kv.add(17)))), grupa = f1(smoothstep(float(1).sub(gesto), float(1).sub(gesto).add(.06), g));
  // Wygaszone wnętrze nie jest czarne: zostaje w nim światło korytarzy.
  const blisko = f1(grupa.mul(step(.24, o)).mul(o.mul(.4).add(.4)).mul(.9).add(o.mul(.10).add(.07))), srednia = f1(mix(grupa.mul(.42).add(.11), gesto.mul(.42).add(.11), gdy(px, W * 8))); return mix(blisko, srednia, gdy(px, W));
}

/** Wieża: co 14 m biały okap, pod nim pas szkła z czterema piętrami, białe żebra co 63 m, co piąty okap ciepła listwa. → { barwa, swieci, polysk } */
export function elewacjaWiezy(u, v, px, ziarno, gesto = float(.34)) {
  const okap = f1(pasCo(v, 14, 3.6, px)), zebro = f1(pasCo(u, 63, 7, px)), biel = f1(max(okap, zebro)), slupek = f1(pasCo(u, 5.25, .5, px)), strop = f1(pasCo(v.add(1.6), 3.5, .6, px).mul(okap.oneMinus()));
  const swiatlo = f1(pala(u, v, 5.25, 7, px, ziarno, gesto)), rama = f1(max(slupek, strop).mul(.8)), t = f1(los1(vec2(floor(u.div(15.75)), floor(v.div(14)))));
  const szklo = f3(mix(vec3(...SZYBA), vec3(...RAMA), rama)), [s, ton] = plyty(u, v, 21, 14, px), barwa = f3(mix(szklo, vec3(...OKLADZINA).mul(ton.mul(.10).add(1)).mul(s.mul(.3).oneMinus()), biel));
  const kolor = mix(vec3(...JASNE), vec3(...CIEPLE), smoothstep(.45, .8, t)), listwa = f1(pasCo(v, 70, 1.4, px)), odLamp = f1(fract(v.div(70)).mul(-2.6).exp());
  // Listwa na każdym piątym okapie świeci w górę po białych żebrach: stąd wieża jest jasna u dołu każdego odcinka i ciemnieje ku następnemu.
  return { barwa, polysk: f1(biel.oneMinus()), swieci: f3(vec3(...JASNE).mul(barwa).mul(biel).mul(odLamp.mul(.34).add(.045)).add(kolor.mul(swiatlo).mul(biel.oneMinus()).mul(rama.mul(.75).oneMinus()).mul(.62)).add(vec3(...CIEPLE).mul(listwa).mul(1.5))) };
}
/** Gładka skorupa: porcelana z rzadkimi spoinami i jednym cichym pasem świateł serwisowych co 280 m. */
export function skorupa(u, v, px) { const [a, b] = plyty(u, v, 84, 28, px), [c, d] = plyty(u.add(17), v, 252, 140, px); const barwa = f3(vec3(.74, .705, .65).mul(b.mul(.07).add(d.mul(.08)).add(1)).mul(max(a.mul(.35), c.mul(.5)).oneMinus())), odLamp = f1(fract(v.div(280)).mul(-2.2).exp()); return { barwa, polysk: f1(.35), swieci: f3(vec3(...JASNE).mul(barwa).mul(odLamp.mul(.30).add(.035)).add(vec3(...CIEPLE).mul(pasCo(v, 280, 1.1, px)).mul(pasCo(u, 42, 5, px)).mul(1.1))) }; }

/** Ściana techniczna: ciemne płyty, żebra, rurociągi w pasach, rzadkie lampy robocze. */
export function technika(u, v, px) {
  const [s, t] = plyty(u, v, 32, 14, px), zebro = f1(pasCo(u, 96, 9, px)), pasmo = f1(fract(v.div(98))), rury = f1(step(.55, pasmo).mul(step(pasmo, .85)).mul(gdy(px, 30).oneMinus())), rura = f1(abs(fract(v.div(9.8)).sub(.5)).mul(2)), k = f3(mix(vec3(.105, .110, .120), vec3(.050, .062, .085), step(.5, los1(vec2(floor(u.div(96)), 3)))).mul(t.mul(.5).add(1)).mul(s.mul(.5).oneMinus()));
  k.assign(mix(k, mix(vec3(.24, .235, .225), vec3(.26, .145, .05), step(.62, los1(vec2(floor(v.div(9.8)), 9)))).mul(rura.oneMinus().mul(.9).add(.25)), rury.mul(.85))); k.assign(mix(k, vec3(.36, .345, .315), zebro));
  const lampa = f1(pasCo(u, 48, 3, px).mul(pasCo(v.add(6), 49, 1.6, px))); return { barwa: k, polysk: f1(.2), swieci: f3(vec3(...ZIMNE).mul(lampa).mul(2.6)) };
}

/**
 * Ściana tarasu kwartału. Wysokość liczy się od 70 m pod ulicą, piętro tarasu ma 70 m. Co 84 m inny panel: gładki mur, loggie, szkło, ogród; przy ulicy arkada z witrynami.
 * `towar` 0…1 — strona towaru: ciemne mury, bramy i rury zamiast okien. `ton` — barwa dzielnicy.
 */
export function scianaTarasu(u, v, px, ziarno, towar, ton, zielono) {
  const h = f1(v.sub(70)), P = 84, kp = floor(u.div(P)), pietro = floor(h.div(70)), l = f1(los1(vec2(kp.add(ziarno), pietro.mul(7).add(ziarno.mul(.7))))), w = f1(fract(h.div(70)).mul(70)), x = f1(fract(u.div(P)).mul(P)), daleko = f1(gdy(px, 60));
  const [s, t] = plyty(u, h, 14, 7, px), mur = f3(ton.mul(t.mul(.10).add(1)).mul(s.mul(.30).oneMinus()));
  // panele: 0…0,40 mur, …0,62 loggie, …0,80 szkło, reszta ogród w niszy
  const loggie = f1(step(.40, l).mul(step(l, .62)).mul(daleko.oneMinus()).add(daleko.mul(.22))), szklo = f1(step(.62, l).mul(step(l, .80)).mul(daleko.oneMinus()).add(daleko.mul(.18))), ogrod = f1(step(.80, l).mul(daleko.oneMinus()).add(daleko.mul(.20)));
  const wPolu = f1(smoothstep(5, 6.5, x).mul(smoothstep(P - 5, P - 6.5, x)).mul(smoothstep(8, 9.5, w)).mul(smoothstep(62, 60.5, w)).mul(gdy(px, 14).oneMinus()).add(gdy(px, 14).mul(.68)));
  const pieterko = f1(pasCo(w, 9, 2.6, px)), okno = f1(pasCo(u, 7, 5.6, px).mul(pieterko.oneMinus())), swieca = f1(pala(u, h, 7, 9, px, ziarno, float(.30)));
  const barwa = f3(mur), swieci = f3(vec3(0)); const miejskie = f1(towar.oneMinus());
  barwa.assign(mix(barwa, mix(ton.mul(.8), vec3(...SZYBA), okno), loggie.mul(wPolu).mul(miejskie))); barwa.assign(mix(barwa, mix(vec3(...RAMA), vec3(...SZYBA), okno), szklo.mul(wPolu).mul(miejskie)));
  const bok = f1(loggie.add(szklo).mul(wPolu).mul(miejskie)); swieci.addAssign(mix(vec3(...CIEPLE), vec3(...JASNE), szklo).mul(okno).mul(swieca).mul(bok).mul(.80));
  barwa.assign(mix(barwa, vec3(.035, .075, .024).mul(los1(floor(vec2(u, h).div(3))).mul(.8).mul(gdy(px, 5).oneMinus()).add(.6)), ogrod.mul(wPolu).mul(zielono).mul(miejskie)));
  // przypory co 84 m i gzyms na każdym piętrze: rysują cień i trzymają skalę
  const przypora = f1(pasCo(u.add(3), P, 6, px)), gzyms = f1(pasCo(h.add(3.5), 70, 3.5, px)); barwa.assign(mix(barwa, ton.mul(1.12), max(przypora, gzyms))); swieci.mulAssign(max(przypora, gzyms).oneMinus());
  // strona towaru: brama w co trzecim panelu przy ulicy, wyżej rury i żaluzje
  const T = technika(u, h, px), brama = f1(step(los1(vec2(kp.add(ziarno), 5)), .36).mul(step(16, x)).mul(step(x, 68)).mul(step(h, 38)).mul(step(1, h)).mul(gdy(px, 40).oneMinus()).add(gdy(px, 40).mul(.10).mul(step(h, 38)).mul(step(0, h))));
  barwa.assign(mix(barwa, mix(T.barwa.mul(ton.mul(3.2).add(.35)), ton, max(przypora, gzyms)), towar)); swieci.addAssign(T.swieci.mul(towar)); swieci.assign(mix(swieci, vec3(1, .72, .40).mul(.62).mul(pasCo(h, 4, 3.6, px)), brama.mul(towar)));
  // parter: arkada z witrynami, słup co 12 m
  const parter = f1(step(0, h).mul(step(h, 17)).mul(miejskie)), slup = f1(pasCo(u, 12, 2.6, px)), witryna = f1(los1(vec2(floor(u.div(36)).add(ziarno), 2)).mul(.8).add(.25)); barwa.assign(mix(barwa, mix(vec3(.05, .05, .05), ton, slup), parter)); swieci.assign(mix(swieci, mix(vec3(...CIEPLE), vec3(...JASNE), step(.7, witryna)).mul(witryna).mul(slup.oneMinus()).mul(.62), parter.mul(step(h, 13).mul(.94).add(.06))));
  swieci.addAssign(vec3(...ZIMNE).mul(gzyms).mul(pasCo(u, 10.5, 6, px)).mul(.24).mul(towar.mul(.5).oneMinus())); return { barwa, swieci, polysk: f1(max(szklo.mul(wPolu).mul(miejskie), .15)) };
}

