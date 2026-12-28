// PALMA NOVA: ODBICIA MIASTA W WODZIE I ŚWIATŁO PODŁÓG NA BUDOWLACH. Jedne mapy (`morzeSylwety.js`), dwa odczyty.
//
//   odbicieMiasta(…)      promień odbity od fali idzie po mapie sylwet: pustą lagunę przeskakuje, w zabudowie zbiera barwę i światło słupów
//   lunaMiasta(W)(P, N)   natężenie światła podłóg świetlnych i ekranów w punkcie ramy o normalnej N: im wyżej nad podłogą, tym szersza średnia
//
// Tak wychodzi długa, pionowa smuga pod wieżą: fala rozmywa odbicie w pionie dziesięć razy mocniej niż w bok. Rozmycie w bok daje poziom mapy,
// w pionie miękki szczyt i spód słupa. Nic nie rysuje się drugi raz.
import * as THREE from 'three/webgpu';
import { Break, Fn, If, Loop, abs, atan, clamp, dot, exp, float, fract, int, log2, max, min, mix, renderGroup, smoothstep, step, texture, uniform, uniformArray, vec2, vec3 } from 'three/tsl';
import { SIATKA_ODBIC, SKALA_B } from './morzeSylwety.js';
import { gladko, z1, z2, z3 } from './morzeSwiatlo.js';

/** Kroki promienia, jego zasięg [m], najkrótszy krok: stały [m] i ułamek przebytej drogi; ile światła budowli widać w dzień wobec nocy; wzmocnienie miasta w odbiciu z góry i przy samej tafli. */
export const ODBICIE = Object.freeze({ krokow: 24, zasieg: 12000, krok: [9, .076], dzien: .34, moc: [2.6, 1.4] });
/** Średnia barwa każdego z dziesięciu obrazów podłóg (`podlogi.js: OBRAZY`); test porównuje ją z obrazem. */
export const SREDNIE_PODLOG = Object.freeze([[.392, .129, .429], [.610, .261, .141], [.178, .303, .308], [.249, .585, .568], [.194, .485, .448], [.237, .395, .588], [.541, .343, .208], [.145, .423, .437], [.591, .570, .409], [.275, .200, .147]]);
/** Najwięcej świateł w powietrzu odbitych osobno: Welon i hologramy. */
export const SWIATEL_NAJ = 10;
const { x0, g0, krok: K, nx, ny, poziomow } = SIATKA_ODBIC;

function tekstura(nazwa, poziomy, typ, aniso) {
  const t = new THREE.DataTexture(poziomy[0].data, poziomy[0].width, poziomy[0].height, THREE.RGBAFormat, typ);
  return Object.assign(t, { name: 'Palma Nova • ' + nazwa, mipmaps: poziomy, generateMipmaps: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: aniso, colorSpace: THREE.NoColorSpace, needsUpdate: true });
}
/** Mapy do odbić z wyniku `mapySylwet`. */
export const teksturyOdbic = (S) => ({ slupy: tekstura('sylwety miasta', S.A, THREE.HalfFloatType, 1), swiatla: tekstura('światła miasta', S.B, THREE.UnsignedByteType, 1), belka: tekstura('belka kolejki i lampy wzgórz', S.C, THREE.UnsignedByteType, 1) });

// ── Łuna podłóg i ekranów: jedna na stronę, bo materiał zestawu powstaje wcześniej niż jej dane ──
let wspolna = null;
/** Tekstura łuny; pusta (bez światła), dopóki morze jej nie wypełni. */
export function mapaLuny() {
  if (wspolna) return wspolna; const poziomy = [];
  for (let p = 0, w = nx >> 1, h = ny >> 1; p < poziomow - 1; p++, w >>= 1, h >>= 1) poziomy.push({ data: new Uint16Array(w * h * 4), width: w, height: h });
  const t = tekstura('łuna podłóg i ekranów', poziomy, THREE.HalfFloatType, 1), moc = uniform(0).setName('mbLunaMoc').setGroup(renderGroup);
  return wspolna = { tekstura: t, moc, wypelnij(nowe) { nowe.forEach((q, i) => t.mipmaps[i].data?.set(q.data)); moc.value = 1; t.needsUpdate = true; }, dispose() { t.dispose(); moc.value = 0; wspolna = null; } };
}
const uvPlanu = (q, X0) => q.sub(vec2(x0 - X0, g0)).div(vec2(K * nx, K * ny));

/**
 * TSL: natężenie od podłóg i ekranów. P — punkt ramy miasta (po `zagnij`), N — normalna w ramie. Podłoga świeci w górę: ściana widzi jej połowę,
 * spód okapu całą, dach nic. Pół wysokości nad światłem to promień koła, z którego ono dochodzi, więc poziom mapy rośnie z wysokością.
 */
export function lunaMiasta(W, X0 = 18400) {
  const M = mapaLuny(), t = texture(M.tekstura, vec2(0));
  return Fn(([P, N]) => {
    const E = vec3(0).toVar(), q = z2(vec2(P.x, P.y.add(P.x.mul(P.x).mul(W.krzywizna).mul(.5)).negate().sub(2160)));
    If(M.moc.greaterThan(.01), () => {
      const uv = z2(uvPlanu(q, X0)), z = z3(t.sample(uv).level(3).rgb), a = z1(t.sample(uv).level(3).a), jas = z1(dot(z, vec3(.3, .6, .1)));
      If(jas.greaterThan(.0004), () => {
        const nad = z1(P.z.add(419).sub(a.div(jas))), dal = z1(abs(nad)), plama = z1(dal.mul(1.7).add(26)), naj = K * 2 * 2 ** (poziomow - 2), ku = vec2(N.x, N.y.negate()).mul(min(dal.mul(.55).add(16), 260)), s = z3(t.sample(uv.add(ku.div(vec2(K * nx, K * ny)))).level(clamp(log2(plama.div(K * 2)), 0, poziomow - 2)).rgb);
        E.assign(s.mul(clamp(float(.5).sub(N.z.mul(.5)), .03, 1)).mul(smoothstep(-90, -4, nad)).mul(min(float(naj * naj).div(plama.mul(plama)), 1)).mul(M.moc));      // plama większa niż najgrubszy poziom: dalej maleje z kwadratem
      });
    });
    return E;
  });
}

// ── Światła w powietrzu: Welon i hologramy ──
/** `welon` — źródło nad dużą Ziemią (`welon.json`): słup wody jest wtedy węższy i niższy. Tablice świateł odbijanych jako słupy: A = (x − X0, g, pół szerokości, moc), B = (h0, h1, 1 — oświetlone Słońcem, —), C = barwa. */
export function utworzSwiatlaPowietrza(uklad, welon = null) {
  const w = () => Array.from({ length: SWIATEL_NAJ }, () => new THREE.Vector4(0, 0, 0, 0)), A = w(), B = w(), C = w(), ile = uniform(1, 'int').setName('mbSwiatelIle').setGroup(renderGroup), [px, pg] = uklad.dane.palma.szczyt; let zrodlo = null;
  // Welon spada za palmą przed niebem: w dzień biały od Słońca, w nocy ledwo świeci
  A[0].set(px + 700 - uklad.X0, pg + 3720, welon ? welon.spadek.pol + 25 : 300, 1); B[0].set(1400, welon ? welon.warga : 7100, 1, 0); C[0].set(.10, .16, .20, 0);
  return {
    ile, a: uniformArray(A).setName('mbSwiatlaA'), b: uniformArray(B).setName('mbSwiatlaB'), c: uniformArray(C).setName('mbSwiatlaC'),
    /** `lista` — `odbicia` części „hologramy” (umowa w grze, „Woda i światło”). */
    hologramy(lista) { zrodlo = lista; const n = min_(lista?.length ?? 0, SWIATEL_NAJ - 1); for (let i = 0; i < n; i++) { const q = lista[i]; A[i + 1].set(q.x - uklad.X0, q.g, q.r, 0); B[i + 1].set(q.h0, q.h1, 0, 0); C[i + 1].set(q.barwa[0], q.barwa[1], q.barwa[2], 0); } ile.value = n + 1; this.klatka(); },
    /** Jasność hologramów z tej klatki. */
    klatka() { if (zrodlo) for (let i = 1; i < ile.value; i++) A[i].w = zrodlo[i - 1].moc ?? 1; }
  };
}
const min_ = Math.min;

/** Barwa tła za miastem w kierunku odbitym: światła w powietrzu i mur portu po drugiej stronie kanału. `kier` — kierunek w planie, `wznos` — tangens. */
function daleko({ S, q, kier, wznos, h, rozm, noc, E, odb }) {
  // port po drugiej stronie kanału: rząd świecących bram, jasny u dołu
  const t = z1(q.y.add(3260).div(max(kier.y.negate(), .02))), hp = z1(h.add(t.mul(wznos))), jest = z1(gladko(.03, .14, kier.y.negate()).mul(gladko(17000, 9000, t)).mul(clamp(float(640).sub(hp).div(t.mul(rozm).mul(1.2).add(60)).add(.5), 0, 1))), brama = z1(fract(q.x.add(kier.x.mul(t)).div(946)).sub(.5).abs());
  odb.assign(mix(odb, vec3(.50, .44, .36).mul(E).mul(.8).add(vec3(1, .60, .26).mul(gladko(.40, .16, brama).mul(.34).add(.07)).mul(noc.mul(.75).add(.25))), jest.mul(.85)));
  Loop(S.ile, ({ i }) => {
    const A = S.a.element(i).toVar(), B = S.b.element(i).toVar(), c = z2(A.xy.sub(q)), wzdluz = z1(dot(c, kier)), bok = z1(abs(c.x.mul(kier.y).sub(c.y.mul(kier.x))));
    If(wzdluz.greaterThan(20).and(bok.lessThan(A.z.mul(1.5).add(wzdluz.mul(.10)))), () => {
      const hr = h.add(wzdluz.mul(wznos)), szer = z1(A.z.add(wzdluz.mul(rozm).mul(wznos).mul(.8))), m = z1(wzdluz.mul(rozm).mul(1.5).add(20)), moc = z1(gladko(1.05, .55, bok.div(szer)).mul(min(A.z.div(szer).mul(1.1), 1)).mul(clamp(hr.sub(B.x).div(m).add(.5), 0, 1)).mul(clamp(B.y.sub(hr).div(m).add(.5), 0, 1)));
      const C = z3(S.c.element(i).xyz), biel = z3(vec3(.78, .86, .90).mul(E).mul(.85).add(C.mul(noc.mul(.8).add(.05)))); odb.assign(mix(odb, mix(C.mul(A.w), biel, B.z), moc.mul(mix(min(A.w, 1).mul(.8), .85, B.z))));
    });
  });
}

/**
 * Odbicie w kierunku `kier` (plan, długość 1) wznoszącym się o `wznos` na metr. `q` — miejsce w planie (x − X0, g), `h` — lustro, `rozm` — ile tangensa
 * rozrzuca fala, `E` — natężenie na ścianie w Słońcu, `niebo` — to, co dostaje każda ściana, `odb` — barwa nieba w odbiciu (zmieniana w miejscu),
 * `moc` — wzmocnienie samego miasta.
 */
export function odbicieMiasta({ O, X0, q, kier, wznos, h, rozm, E, niebo, noc, odb, moc, odl = float(0) }) {
  daleko({ S: O.S, q, kier, wznos, h, rozm, noc, E: E.add(niebo), odb });
  const slupy = texture(O.T.slupy, vec2(0)), swiatla = texture(O.T.swiatla, vec2(0)), belka = texture(O.T.belka, vec2(0)), sk = vec2(1 / (K * nx), 1 / (K * ny)), t = z1(float(8)), przez = z1(float(1)), suma = z3(vec3(0)), kr = z1(float(ODBICIE.krok[0])), wzrost = z1(mix(float(ODBICIE.krok[1]), ODBICIE.krok[1] * 1.5, gladko(1500, 6000, odl))), uv0 = z2(uvPlanu(q, X0));
  Loop(int(ODBICIE.krokow), () => {
    If(przez.lessThan(.09).or(t.greaterThan(ODBICIE.zasieg)).or(t.mul(wznos).add(h).greaterThan(2300)), () => { Break(); });
    kr.assign(t.mul(wzrost).add(ODBICIE.krok[0]));
    // Poziom mapy to większa z dwóch liczb: rozrzut fali w bok albo kawałek kroku. Sam odczyt poziomu jest na karcie parę razy tańszy niż próbka z gradientem.
    const uv = z2(uv0.add(kier.mul(t).mul(sk))), poziom = z1(clamp(log2(max(t.mul(rozm).mul(wznos.mul(.9).add(.05)), kr.mul(.28)).div(K)), 0, poziomow - 1)), A = z3(vec3(0)), pusto = z1(float(0)), s = slupy.sample(uv).level(poziom).toVar(); A.assign(s.xyz); pusto.assign(s.w);
    If(A.z.greaterThan(.006), () => {
      const hr = z1(h.add(t.mul(wznos))), m = z1(t.mul(rozm).mul(1.25).add(6)), spod = z1(A.y.div(A.z)), jest = z1(clamp(A.x.div(A.z).sub(hr).div(m).add(.5), 0, 1).mul(clamp(hr.sub(spod).div(m).add(.5), 0, 1))), kryje = z1(float(1).sub(exp(A.z.mul(mix(kr, min(kr, 20), step(20, spod))).mul(jest).div(-K))));      // co wisi, jest cienkie: belka kryje na swojej grubości, a nie na całym kroku
      If(kryje.mul(przez).greaterThan(.018), () => {
        const b = swiatla.sample(uv).level(poziom).toVar(), kam = z1(clamp(b.a.mul(2).sub(1), 0, 1).mul(SKALA_B.kamien)), las = z1(clamp(float(1).sub(b.a.mul(2)), 0, 1).mul(SKALA_B.las)), swiatlo = z3(b.rgb.mul(b.rgb).mul(SKALA_B.swiatlo).mul(mix(float(ODBICIE.dzien), 1, noc)));
        // tylko słup, który wisi, może być belką, a lampy ma tylko las w nocy: żar za składem to chwila przejazdu z mapy wobec zegara, zanika jak smuga na belce (e razy co ok. 630 m)
        If(spod.greaterThan(20).or(las.mul(noc).greaterThan(.004)), () => {
          const c = belka.sample(uv).level(max(poziom.sub(1), 0)).toVar(), wiek = z1(fract(O.faza.sub(atan(c.y.sub(.5), c.x.sub(.5)).div(2 * Math.PI)).add(1))); swiatlo.addAssign(vec3(1, .36, .12).mul(c.z).mul(exp(wiek.mul(-7))).mul(.8).add(vec3(1, .72, .42).mul(las.mul(noc).mul(c.w).mul(3))));
        });
        suma.addAssign(vec3(1, .95, .87).mul(kam).add(vec3(.75, 1.25, .42).mul(las)).mul(E.add(niebo)).add(swiatlo).mul(kryje.mul(przez))); przez.mulAssign(kryje.oneMinus());
      });
    });
    // z pustego miejsca skok prosto w przeszkodę: stały krok przeskakiwał cienką belkę kolejki co drugi promień
    t.addAssign(mix(kr, max(pusto.add(10), kr.mul(.35)), step(1, pusto)));
  });
  odb.assign(odb.mul(przez).add(suma.mul(moc)));
}

/** Światło budowli na gruncie i lesie dookoła nich: ile świecących ścian przypada na metr gruntu, z dwóch wielkości plamy. `q` — plan (x − X0, g). */
export function poswiataZabudowy({ O, X0, q }) {
  const uv = z2(uvPlanu(q, X0)), slupy = texture(O.T.slupy, vec2(0)), swiatla = texture(O.T.swiatla, vec2(0)), suma = z3(vec3(0));
  for (const [p, moc] of [[2, .26], [4, .60]]) { const s = slupy.sample(uv).level(p), b = z3(swiatla.sample(uv).level(p).rgb); suma.addAssign(b.mul(b).mul(SKALA_B.swiatlo).mul(clamp(s.x.sub(max(s.y, s.z.mul(14))).div(K), 0, 14)).mul(moc / 6)); }
  return suma;
}
/** Lampy wzgórz w miejscu planu: 0…1. */
export const lampyWzgorz = ({ O, X0, q, poziom = 0 }) => texture(O.T.belka, vec2(0)).sample(uvPlanu(q, X0)).level(poziom).a;
