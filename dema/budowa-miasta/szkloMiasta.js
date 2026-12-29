// Szkło w mieście: zwykłe okna budowli tn-1 i prawdziwe szyby, przez które widać wnętrze (reguła `szklo`).
//
// ZWYKŁE OKNA zostają nieprzezroczyste i w tym samym rysunku co ściana. Każda tafla dostaje własne, małe pochylenie, więc
// Słońce zapala część szyb, a nie całe miasto naraz, i widać w nich niebo oraz domy naprzeciwko. Klucz tafli liczy procesor
// przy wczytaniu modelu (`oznaczTafle`) i chowa go w ułamku numeru roli: id lokalu mają wspólne wszystkie okna mieszkania,
// a numerów ról czyta się z tolerancją pół, więc reszta materiału niczego nie zauważa.
//
// SZYBY Z WNĘTRZEM (rola `szyba` i sklepienia galerii) to osobny przezroczysty rysunek na przepisie gry
// (`src/3d/szklo/szkloTSL.js`): niebo, Słońce i powietrze miasta wchodzą przez jego opcje `swiat` i `widok`.
//
// Strona podaje `U.szkloMiasta` przed budową materiałów:
//   niebo      uniformy `utworzNiebo` (barwy nieba i mgła płaskiej strony),
//   nieboKu    (kierunek) → vec3, niebo planety; bez niego gradient z `niebo`,
//   pozycja    węzeł vec3, punkt w metrach miasta (domyślnie pozycja świata),
//   powietrze  (vec4) → vec4, mgła planety; bez niej mgła z `niebo`,
//   wSloncu    (punkt sceny) → 0…1, cień budynków; bez niego odblask świeci także w cieniu.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, cameraViewMatrix, cameraWorldMatrix, cos, dot, float, floor, fract, fwidth, length, max, min, mix, normalView,
  normalize, positionView, positionWorld, rangeFogFactor, renderGroup, select, smoothstep, sqrt, step, uniform, vec2, vec3, vec4
} from 'three/tsl';
import { NIEBO, hasz31 } from '../budynki-miasta/material.js';
import { RODZAJE_SZKLA } from '../../src/3d/szklo/rodzaje.js';
import { materialSzkla, normalnaSwiata } from '../../src/3d/szklo/szkloTSL.js';

/** Rola `szyba`: ostatnie wolne miejsce palety tn-1 przy fladze +32. */
export const ROLA_SZYBY = 31;
const ROLA_SWIETLIKA = 14, ROLA_WITRYNY = 22;
/** Role z taflą w UV modułu: okno, klatka, drzwi, świetlik, witryna, okno biura, szkło hali, szyba. */
const ROLE_TAFLI = new Set([4, 5, 13, ROLA_SWIETLIKA, ROLA_WITRYNY, 23, 28, ROLA_SZYBY]);
/** Klucz tafli zajmuje ułamek roli do tej liczby. Musi zostać poniżej połowy, bo tak czyta rolę materiał. */
const ULAMEK = 0.4;

export const SZKLO_MIASTA = Object.freeze({
  /**
   * Największe pochylenie tafli zwykłego okna [rad]. Odblask szyby ma promień ok. 1,5°, więc 0,010 z oranżerii ringu nie
   * rozbiłoby go: cała ściana dalej zapalałaby się razem.
   */
  przechyl: 0.036,
  /** Odbicie zwykłego okna wobec dawnego. Zespolona szyba odbija ok. 0,1 na wprost, dawne 0,05 gubiło domy; sufit odbicia ten sam. */
  sila: 1.6,
  /** Tafla od tylu pikseli dostaje pełny nowy wygląd, poniżej drugiej liczby zostaje dawny. */
  piksele: [6, 2],
  /** Domy naprzeciwko: odległość [m], najniższy dach, dodatek najwyższego, piętro. */
  domy: Object.freeze({ odleglosc: 34, dach: 9, wyzej: 30, pietro: 3.4 }),
  noc: Object.freeze({ okna: 0.95, ulica: 0.22 }),
  /** Szyby z wnętrzem: sufit odblasku (z odbiciem nieba zostaje pod progiem bloomu 0,9), nocna poświata sali na szkle. */
  odblask: 0.30, poswiata: 0.05,
  /**
   * Błękit Terra Novy: cienka warstwa w szkle, która sama łapie światło. Bez niej sklepienie nad ciemną posadzką było czarną
   * kratką. `krycie` — ile zasłania z wnętrza, `sala` — ile dostaje nocą od lamp pasażu.
   */
  blekit: Object.freeze({ barwa: [0.15, 0.52, 0.60], krycie: 0.18, niebo: 0.9, sala: 0.10 }),
  /** Jasne ramy [m]: obwód tafli, słupy z modelu, szprosy. Oczko jest najbliżej `krok`, ale zawsze całe, bez resztek przy ramie. */
  rama: 0.12, slup: 0.07, szpros: 0.055, krok: 2.4, metal: [0.78, 0.80, 0.80],
  /** Najmniejsze pole tafli sklepienia galerii [m²]. Świetliki na dachach są mniejsze i nic pod nimi nie ma. */
  sklepienie: 16
});

// ------------------------------------------------------------------------------------------------ przełącznik i Słońce

// 1 albo −1, nigdy 0: uniform, który po kompilacji wraca do zera, zostaje na karcie przy starej wartości (pułapka 46).
const uNowe = uniform(-1);
/** Wygląd zwykłych okien: true — nowy, false — dawny. Strona, która nic nie ustawi, ma dawny. */
export function ustawNoweOkna(tak) { uNowe.value = tak ? 1 : -1; return !!tak; }

const wspolny = (v) => uniform(v).setGroup(renderGroup);
const SLONCE = { kierunek: wspolny(new THREE.Vector3(0, 0, 1)), barwa: wspolny(new THREE.Vector3(1, 1, 1)) };
/** Słońce (nocą księżyc) szyb z wnętrzem. `swiatlo` — światło kierunkowe sceny, barwa wobec Słońca dnia. */
export function ustawSlonceSzkla(swiatlo, moc = 3) {
  SLONCE.kierunek.value.copy(swiatlo.position).sub(swiatlo.target.position).normalize();
  const { r, g, b } = swiatlo.color, k = swiatlo.intensity / moc;
  SLONCE.barwa.value.set(r * k, g * k, b * k);
}

// ------------------------------------------------------------------------------------------------ klucz tafli (procesor)

/** Ułamek roli z położenia środka tafli [m]: ten sam w obu poziomach szczegółu modelu, nigdy 0. */
export function kluczTafli(x, y, z) {
  let h = 2166136261;
  h = Math.imul(h ^ Math.round(x * 20), 16777619); h ^= h >>> 13;
  h = Math.imul(h ^ Math.round(y * 20), 16777619); h ^= h >>> 13;
  h = Math.imul(h ^ Math.round(z * 20), 16777619); h ^= h >>> 13;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ULAMEK * ((((h ^ (h >>> 12)) >>> 0) % 1021) + 1) / 1022;
}
export const jestTafla = (rola) => ROLE_TAFLI.has(rola);

/**
 * Dopisuje klucz do ról tafli. `st` — dane wierzchołków co `krok` liczb: UV modułu na `uv`, rola na `rola`. Środek tafli to
 * punkt (0,5; 0,5) jej UV, więc wychodzi z każdego trójkąta osobno, także w budowlach odbitych lustrzanie.
 */
export function oznaczTafle(pos, st, idx, { krok, uv, rola }) {
  let n = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const oa = a * krok + rola, ob = b * krok + rola, oc = c * krok + rola;
    if (!ROLE_TAFLI.has(Math.round(st[oa]) % 32)) continue;
    let k = (st[oa] - Math.round(st[oa])) || (st[ob] - Math.round(st[ob])) || (st[oc] - Math.round(st[oc]));
    if (!k) {
      const ua = st[a * krok + uv], va = st[a * krok + uv + 1], u1 = st[b * krok + uv] - ua, v1 = st[b * krok + uv + 1] - va, u2 = st[c * krok + uv] - ua, v2 = st[c * krok + uv + 1] - va;
      const d = u1 * v2 - u2 * v1;
      if (Math.abs(d) < 1e-5) continue;       // bez UV tafli (szkło balustrad) zostaje dawny wygląd
      const p = ((0.5 - ua) * v2 - u2 * (0.5 - va)) / d, q = (u1 * (0.5 - va) - (0.5 - ua) * v1) / d;
      const A = a * 3, B = b * 3, C = c * 3, r = 1 - p - q;
      k = kluczTafli(pos[A] * r + pos[B] * p + pos[C] * q, pos[A + 1] * r + pos[B + 1] * p + pos[C + 1] * q, pos[A + 2] * r + pos[B + 2] * p + pos[C + 2] * q); n++;
    }
    if (st[oa] === Math.round(st[oa])) st[oa] += k;
    if (st[ob] === Math.round(st[ob])) st[ob] += k;
    if (st[oc] === Math.round(st[oc])) st[oc] += k;
  }
  return n;
}

/** Czy tafla roli `rola` (W × H [m]) jest prawdziwą szybą z wnętrzem. `galeria` — model ma pasaż pod sklepieniem. */
export const szybaZWnetrzem = (rola, W, H, galeria) => rola === ROLA_SZYBY || (galeria && rola === ROLA_SWIETLIKA && W * H > SZKLO_MIASTA.sklepienie);
/** Galerie handlowe: pod sklepieniem jest pasaż z posadzką i witrynami, w obu poziomach szczegółu. */
export const MA_PASAZ = /^tn-hg-/;

// ------------------------------------------------------------------------------------------------ zwykłe okna (TSL)

const odw = (x) => float(1).sub(x);
/** Klucz tafli 0…1 z surowej roli wierzchołka (0 — nie tafla). */
export const kluczZRoli = (rola) => fract(rola).div(ULAMEK);
const witryna = (rola) => step(abs(floor(rola).sub(ROLA_WITRYNY)), 0.5);
/** Skrzydło okna: szprosy dzielą taflę na osobne szyby. Witryna ma w tym polu rodzaj sklepu, nie liczbę skrzydeł. */
const skrzydla = (rola, N) => mix(max(N, 1), float(1), witryna(rola));
const przechyl = (klucz, ziarno, skrzydlo) => {
  const q = vec3(klucz.mul(911), skrzydlo.mul(7.3).add(1.9), ziarno.mul(157)), a = hasz31(q).toVar(), b = hasz31(q.yzx.add(4.7)).toVar();
  return vec3(a, b, fract(a.mul(57).add(b.mul(31)))).sub(0.5).mul(2);
};
/** 1 — tafla na tyle duża na ekranie, żeby pokazać własne odbicie, 0 — z daleka. `fw` — fwidth UV modułu. */
const zBliska = (fw, n) => odw(smoothstep(1 / SZKLO_MIASTA.piksele[0], 1 / SZKLO_MIASTA.piksele[1], max(fw.x.mul(n), fw.y)));

/**
 * `normalNode` budowli: normalna siatki, na taflach z własnym pochyleniem. Bierze ją odblask Słońca, odbicie otoczenia
 * i odbicie nieba. `rola` — surowa rola wierzchołka, `uv` — UV modułu, `N` — liczba skrzydeł.
 */
export function normalnaTafli({ rola, ziarno, uv, N }) {
  return Fn(() => {
    const n = vec3(0).toVar(), fw = vec2(0).toVar(), klucz = float(0).toVar();
    n.assign(normalView); fw.assign(fwidth(uv)); klucz.assign(kluczZRoli(rola));
    If(klucz.greaterThan(0.001).and(uNowe.greaterThan(0)), () => {
      const ile = skrzydla(rola, N).toVar();
      // pokój za witryną liczy się z tej samej normalnej, więc witryna przechyla się słabiej
      const r = przechyl(klucz, ziarno, floor(uv.x.mul(ile))).mul(zBliska(fw, ile).mul(mix(float(1), float(0.3), witryna(rola))).mul(SZKLO_MIASTA.przechyl));
      n.assign(normalize(n.add(cameraViewMatrix.mul(vec4(r, 0)).xyz)));
    });
    return n;
  })();
}

const barwyNieba = (U) => U.szkloMiasta?.niebo ?? U.nieboMiasta;
/**
 * Co widać w szybie w kierunku odbicia `R` (jednostkowy, osie świata): niebo miasta, rząd domów naprzeciwko, ulica, a nocą okna
 * i światło ulicy. Domy są zmyślone, ale stoją w metrach miasta, więc odbicie jedzie z kamerą jak prawdziwe. `P` — punkt miasta,
 * `z` — wysokość nad progiem budynku. `pochodne` — wygładzanie z daleka (nie wolno w gałęzi, pułapka 15).
 * `cudze` — siła zapalonych okien w odbiciu, domyślnie pełna.
 */
export function okolicaWSzybie(U, R, P, z, pochodne = false, cudze = null) {
  const A = barwyNieba(U), S = U.szkloMiasta ?? {}, { odleglosc, dach, wyzej, pietro } = SZKLO_MIASTA.domy, NOC = SZKLO_MIASTA.noc;
  return Fn(() => {
    const r = vec3(0).toVar(), poziomo = vec2(0).toVar(), h = float(0).toVar(), s = float(0).toVar();
    r.assign(R);
    // punkt, w którym promień trafia w pierzeję naprzeciwko, i jego wysokość
    poziomo.assign(r.xy.div(max(length(r.xy), 0.08)));
    h.assign(r.z.div(max(length(r.xy), 0.08)).mul(odleglosc).add(z));
    s.assign(dot(poziomo.mul(odleglosc).add(P.xy), vec2(0.0437, 0.0571)));
    const drobno = float(0).toVar(), brzeg = float(1.1).toVar();
    if (pochodne) { const fh = fwidth(h), fs = fwidth(s); drobno.assign(smoothstep(0.25, 0.7, max(fh.div(pietro), fs.mul(7)))); brzeg.assign(max(fh, 1.1)); }

    const horyzont = vec3(0).toVar(); horyzont.assign(A?.uHoryzont ?? vec3(...NIEBO.horyzont));
    const niebo = vec3(0).toVar();
    // jasna aureola wokół Słońca ma sufit: w szybach świeci odblask, nie niebo
    niebo.assign(S.nieboKu ? min(S.nieboKu(r), vec3(1)) : mix(horyzont, A?.uZenit ?? vec3(...NIEBO.zenit), sqrt(smoothstep(0, 0.37, r.z))));

    const nr = floor(s).toVar(), f = fract(s).toVar();
    const a = hasz31(vec3(nr, 3.7, 9.1)).toVar(), b = hasz31(vec3(nr.add(1), 3.7, 9.1)).toVar();
    const dom = mix(a, b, smoothstep(0.45, 0.55, f)).toVar();
    const jest = smoothstep(brzeg.negate(), brzeg, dom.mul(dom).mul(wyzej).add(dach).sub(h));
    // okna domów: miękkie plamy, bo szyba w ramie nie jest lustrem i ostre kwadraty wyglądają jak naklejki
    const ku = s.mul(7).toVar(), kv = h.div(pietro).toVar();
    const okno = mix(smoothstep(-0.1, 0.7, cos(ku.mul(2 * Math.PI))).mul(smoothstep(-0.1, 0.7, cos(kv.mul(2 * Math.PI)))), float(0.2), drobno).toVar();
    const los = hasz31(vec3(floor(ku.add(0.5)), floor(kv.add(0.5)), 5.1)).toVar();
    const pali = mix(step(0.52, los), float(0.48), drobno), barwaOkna = mix(vec3(1, 0.62, 0.30), vec3(0.70, 0.87, 1), step(0.9, los));
    const dzien = mix(horyzont.mul(vec3(1.02, 0.93, 0.80)).mul(dom.mul(0.35).add(0.5)), horyzont.mul(vec3(0.16, 0.20, 0.22)), okno.mul(0.7));
    const ulica = vec3(1, 0.62, 0.32).mul(odw(smoothstep(0, 10, h))).mul(NOC.ulica);
    const swiatlo = okno.mul(pali).mul(NOC.okna), noc = barwaOkna.mul(cudze ? swiatlo.mul(cudze) : swiatlo).add(ulica).mul(U.uZasilanie ?? 1);
    const nocy = float(0).toVar(); nocy.assign(U.uNoc);
    const wynik = mix(niebo, mix(dzien, noc, nocy), jest).toVar();
    // niżej promień trafia w ulicę, zanim dojdzie do domów
    return mix(mix(horyzont.mul(vec3(0.50, 0.50, 0.48)), ulica, nocy), wynik, smoothstep(-1.2, 0.4, h));
  })();
}

/**
 * Odbicie w tafli zwykłego okna, przed pomnożeniem przez gładkość. `dawne` — dzisiejsze odbicie nieba: zostaje na szkle bez klucza,
 * z daleka i w przełączniku „dawne”. `fw` — fwidth UV modułu, `fresnel`, `maks` — jak w dawnym.
 * `cudze` = 0 w domu ze znanymi mieszkańcami: zmyślone okna z naprzeciwka wyglądały na ciemnej szybie jak kawałki zapalonych mieszkań.
 */
export function odbicieOkna(U, { dawne, R, rola, uv: fw, N, z, fresnel, maks, gladkie, cudze = null }) {
  const P = U.szkloMiasta?.pozycja ?? positionWorld;
  return Fn(() => {
    const w = vec3(0).toVar(), ile = float(0).toVar(), kier = vec3(0).toVar(), miejsce = vec3(0).toVar(), F = float(0).toVar();
    w.assign(dawne); kier.assign(R); miejsce.assign(P); F.assign(fresnel);
    ile.assign(zBliska(fw, skrzydla(rola, N)).mul(step(0.001, kluczZRoli(rola))).mul(step(0, uNowe)));
    If(ile.mul(gladkie).greaterThan(0.004), () => {
      w.assign(mix(w, min(okolicaWSzybie(U, kier, miejsce, z, false, cudze).mul(F).mul(SZKLO_MIASTA.sila), vec3(maks)), ile));
    });
    return w;
  })();
}

// ------------------------------------------------------------------------------------------------ szyby z wnętrzem (TSL)

/** Mgła płaskiej strony (`utworzNiebo`) na barwie niepomnożonej przez krycie. */
const mglaNieba = (A) => (k) => vec4(mix(k.rgb, A.uHoryzont, rangeFogFactor(A.uMglaOd, A.uMglaDo).mul(A.uMgla)), k.a);

/**
 * Materiał szyb z wnętrzem: przepis gry z niebem, Słońcem i powietrzem miasta, rama i szprosy narysowane na płaszczyźnie tafli.
 * Pozycję i rekordy partii daje `materialTn` (`positionNode` ustawia on). `rola` — surowa rola, `ziarno`, `stan` — z rekordu,
 * `par` = (W, H, N), `uv` — UV modułu, `z` — wysokość w budowli, `linia` — wygładzona kreska, `druk` = { wBud, pod } linii druku.
 */
export function materialSzybMiasta(U, { rola, ziarno, stan, par, uv, z, linia, druk = null, pozar = null }) {
  const Rm = RODZAJE_SZKLA.miasto, W = SZKLO_MIASTA, S = U.szkloMiasta ?? {}, A = barwyNieba(U);
  const klucz = kluczZRoli(rola), ile = max(par.z, 1), szer = par.x.div(ile);
  // goła tafla na ulicy (`par.z` = 0, szyba wiaty): bez ramy, bez błękitu sklepień i bez poświaty sali, bo za nią jest dwór
  const goly = odw(step(0.5, par.z)), krycie = mix(float(W.blekit.krycie), float(0.03), goly);
  // liczba oczek w poprzek i w górę tafli; każde przechyla się osobno
  const oczka = vec2(ile.mul(max(floor(szer.div(W.krok).add(0.5)), 1)), max(floor(par.y.div(W.krok).add(0.5)), 1));
  const N = Fn(() => {
    const g = vec3(0).toVar(), q = vec2(0).toVar(), fq = vec2(0).toVar(); g.assign(normalnaSwiata()); q.assign(uv.mul(oczka)); fq.assign(fwidth(q));
    const nr = floor(q);
    // oczko mniejsze niż parę pikseli migotałoby odblaskiem
    return normalize(g.add(przechyl(klucz, ziarno, nr.x.add(nr.y.mul(13))).mul(odw(smoothstep(0.17, 0.5, max(fq.x, fq.y))).mul(Rm.tafla))));
  })();
  const cien = S.wSloncu ? S.wSloncu(cameraWorldMatrix.mul(vec4(positionView, 1)).xyz) : null;
  const powietrze = S.powietrze ?? (A?.uMglaOd ? mglaNieba(A) : (k) => k);
  /** Rama z taflą i powietrzem na wyniku przepisu (barwa jeszcze niepomnożona przez krycie). */
  const wykoncz = (mat) => {
    const szklo = mat.fragmentNode;
    const zRama = Fn(() => {
      const c = vec4(0).toVar(); c.assign(szklo);
      const x = uv.x.mul(par.x).toVar(), y = uv.y.mul(par.y).toVar(), q = uv.mul(oczka).toVar(), oczko = par.xy.div(oczka).toVar();
      const kratka = (v, bok, gr) => { const u = fract(v); return linia(min(u, odw(u)).mul(bok), gr, bok); };
      const brzeg = min(min(x, par.x.sub(x)), min(y, par.y.sub(y)));
      // mała tafla dostaje węższą ramę
      const rama = max(max(linia(brzeg, min(float(W.rama), min(par.x, par.y).mul(0.035)), par.y), kratka(uv.x.mul(ile), szer, W.slup)),
        max(kratka(q.x, oczko.x, W.szpros), kratka(q.y, oczko.y, W.szpros)).mul(step(1.5, oczka.x.mul(oczka.y)))).mul(odw(goly)).toVar();
      const horyzont = A?.uHoryzont ?? vec3(...NIEBO.horyzont), zenit = A?.uZenit ?? vec3(...NIEBO.zenit);
      const slonce = SLONCE.barwa.mul(abs(dot(normalnaSwiata(), SLONCE.kierunek)).mul(cien ?? 1).mul(0.955)).toVar();
      const nocy = U.uNoc.mul(U.uZasilanie ?? 1).toVar(), lampy = vec3(1, 0.78, 0.50);
      const metal = vec3(...W.metal).mul(slonce.mul(0.9).add(horyzont.mul(0.6)).add(lampy.mul(nocy.mul(0.05))));
      const B = W.blekit, blekit = vec3(...B.barwa).mul(slonce.add(mix(horyzont, zenit, 0.5).mul(B.niebo)).add(lampy.mul(nocy.mul(B.sala))));
      // warstwa leży pod odbiciem: świeci przez to, co szkło przepuszcza, i tyle samo zasłania z wnętrza
      const tlo = odw(c.a).toVar(), szkloA = odw(tlo.mul(odw(krycie))).toVar();
      // nocą szkło lekko rozprasza światło sali, inaczej widać samą dziurę z lampami
      const tafla = c.rgb.mul(c.a).add(blekit.mul(tlo.mul(krycie))).add(lampy.mul(nocy.mul(W.poswiata).mul(odw(goly))));
      const a = mix(szkloA, float(1), rama).toVar();
      const barwa = mix(tafla, metal, rama).div(max(a, 0.02));
      // gruz nie ma szyb, uszkodzony budynek stracił część tafli, a drukowany ma je do linii druku
      const cala = select(stan.lessThan(0.5), float(1), select(stan.lessThan(1.5), step(0.45, hasz31(vec3(klucz.mul(613), ziarno.mul(61), 2.7))),
        // pożar: szyba pęka tam, gdzie doszedł ogień
        pozar ? select(stan.lessThan(4), float(0), step(pozar.sadza, hasz31(vec3(klucz.mul(613), ziarno.mul(61), 5.1)).mul(0.3).add(0.12))) : float(0)));
      const jest = druk ? cala.mul(mix(float(1), step(0, druk.pod), druk.wBud)) : cala;
      return vec4(barwa, a.mul(jest));
    })();
    mat.fragmentNode = powietrze(zRama);
  };
  const mat = materialSzkla({
    nazwa: 'budowle tn-1 (szyby z wnętrzem)', L: SLONCE.kierunek, N, odcien: Rm.odcien, przydymienie: Rm.przydymienie, sila: Rm.sila, sufit: Rm.sufit,
    chropowatosc: Rm.chropowatosc, slonecznosc: cien, widok: wykoncz,
    swiat: { niebo: (R) => okolicaWSzybie(U, R, S.pozycja ?? positionWorld, z, true), slonce: SLONCE.barwa, sufitSlonca: W.odblask }
  });
  mat.fog = false;            // mgła sceny doszłaby do barwy już pomnożonej przez krycie; daje ją `powietrze`
  mat.toneMapped = false;
  return mat;
}
