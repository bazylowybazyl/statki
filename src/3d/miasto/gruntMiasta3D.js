// src/3d/miasto/gruntMiasta3D.js
//
// Obraz GRUNTU I DRÓG MIASTA (three.js r183 WebGPU, TSL): siatki z danych warstwy gruntu (`gruntMiasta` z
// src/game/cityPlan/grunt/ — liczy je strona albo worker i podaje tu same tablice) i JEDEN materiał budowany raz.
// Moduł nie czyta window ani DOM i nie importuje src/game (szew renderu): rodzaje powierzchni przychodzą jako lista
// nazw (`rodzaje`) razem z danymi.
//
// Siatka = kawałek miasta (1 km) w warstwie: 'grunt' (przyjmuje cień) albo 'estakady' (rzuca i przyjmuje). Atrybuty
// wierzchołka: position, normal, `pow` (rodzaj, s — wzdłuż drogi, t — w poprzek, p — położenie latarń / ρ terenu),
// `noc` (barwa nocnego światła × moc, odstęp latarń; < 0 — plama okrągła łaty skrzyżowania o promieniu −w).
// Wygląd: albedo z tabeli rodzaju × szum świata, wzory z (s, t) (kreski przerywane, pasy przejść, prowadnice toru,
// pierścienie placu); NOCĄ światło latarń jako emisja = albedo × barwa × plama (bez świateł punktowych), linie
// świetlne w jezdni — emiter HDR > 1 (bloom). Dzień / noc — uniform `uNoc` (bez przebudowy pipeline'u).
import * as THREE from 'three/webgpu';
import {
  Fn, abs, atan, attribute, clamp, diffuseColor, dot, exp, float, floor, fract, fwidth, int, length, max, min, mix,
  positionWorld, sin, smoothstep, step, uniform, uniformArray, vec2, vec3
} from 'three/tsl';
import { texture as teksturaTSL } from 'three/tsl';
import { barwaKoron, uniformPaletyKoron, ZIELEN_KORON } from './barwyKoron.js';
import { wezlyUlicy } from './ulica.tsl.js';
import { pikselGruntu, trawnikZBliska } from './trawnik.tsl.js';

/** Albedo liniowe wg nazwy rodzaju (brak w tabeli — szary). */
export const ALBEDO = Object.freeze({
  teren: [0.07, 0.095, 0.055], plyta: [0.34, 0.34, 0.33], jezdnia: [0.05, 0.053, 0.058], chodnik: [0.27, 0.265, 0.25],
  kraweznik: [0.42, 0.42, 0.41], farba: [0.7, 0.7, 0.68], kreska: [0.7, 0.7, 0.68], zebra: [0.7, 0.7, 0.68],
  beton: [0.36, 0.36, 0.35], bariera: [0.48, 0.48, 0.47], woda: [0.01, 0.026, 0.036], nabrzeze: [0.29, 0.29, 0.28],
  plac: [0.44, 0.42, 0.385], zielen: [0.06, 0.095, 0.04], swiatlo: [0.22, 0.24, 0.27], tor: [0.31, 0.32, 0.34],
  peron: [0.4, 0.4, 0.41], pole: [0.2, 0.2, 0.21], dzialka: [0.29, 0.29, 0.27], sciana: [0.22, 0.22, 0.21],
  dach: [0.5, 0.52, 0.55], pole_rdzen: [0.25, 0.25, 0.26], bruk: [0.25, 0.245, 0.23],
  park: [0.055, 0.1, 0.04],
  // wypełnienia między budynkami (`src/game/cityPlan/wypelnienia.js`)
  trawnik: [0.062, 0.108, 0.046], sciezka: [0.37, 0.36, 0.34], plac_zabaw: [0.025, 0.11, 0.105], plac_kamien: [0.47, 0.44, 0.4],
  boisko: [0.028, 0.055, 0.13], rabata: [0.045, 0.06, 0.03]
});

/**
 * Rabata (wypełnienia): kwiaty w czterech motywach barw [A, B] (magenta + fiolet, cyjan + biel, żółć + pomarańcz,
 * czerwień + róż), liście, ziemia, jasna obwódka; nocą kwiaty lekko świecą (moc poniżej neonów).
 */
const RABATA = Object.freeze({
  motywy: [[[0.75, 0.06, 0.55], [0.32, 0.1, 0.75]], [[0.1, 0.62, 0.75], [0.8, 0.85, 0.86]], [[0.85, 0.62, 0.05], [0.85, 0.3, 0.04]], [[0.75, 0.05, 0.06], [0.85, 0.35, 0.5]]],
  lisc: [0.035, 0.08, 0.03], ziemia: [0.05, 0.036, 0.026], obwodka: [0.3, 0.29, 0.27], komorka: 0.3, kwiat: 0.085, mocNocy: 0.32
});

/** Rabata w (s, t), p = promień + motyw / 100: { kol — barwa kwiatu, pokr — pokrycie piksela kwiatem, R, motyw }. */
const wzorRabaty = (s, t, p, ww) => {
  const R0 = floor(p.mul(10.0)).div(10.0), motyw = floor(fract(p.mul(10.0)).mul(10.0).add(0.5));
  const st = vec2(s, t), K = RABATA.komorka;
  const kom = floor(st.div(K)), f = fract(st.div(K)).sub(0.5).mul(K);
  const h = hasz21(kom.add(motyw.mul(7.31)));
  const przes = vec2(hasz21(kom.add(vec2(3.1, 1.7))), hasz21(kom.add(vec2(8.3, 5.2)))).sub(0.5).mul(K * 0.4);
  const d = length(f.sub(przes));
  // pokrycie piksela kwiatem: dysk r = `kwiat`, z daleka ograniczone polem kwiatu / pikselem (bez migotania)
  const pokr = float(1).sub(smoothstep(ww.mul(-0.5).add(RABATA.kwiat), ww.mul(0.5).add(RABATA.kwiat), d)).mul(min(float(1), float(RABATA.kwiat * 2).div(ww)))
    .mul(step(0.25, h));
  const m = (k) => step(k - 0.5, motyw).mul(step(motyw, k + 0.5));
  const A = vec3(...RABATA.motywy[0][0]).mul(m(0)).add(vec3(...RABATA.motywy[1][0]).mul(m(1))).add(vec3(...RABATA.motywy[2][0]).mul(m(2))).add(vec3(...RABATA.motywy[3][0]).mul(m(3)));
  const Bk = vec3(...RABATA.motywy[0][1]).mul(m(0)).add(vec3(...RABATA.motywy[1][1]).mul(m(1))).add(vec3(...RABATA.motywy[2][1]).mul(m(2))).add(vec3(...RABATA.motywy[3][1]).mul(m(3)));
  return { kol: mix(A, Bk, step(0.62, h)), pokr, R: R0, r: length(st) };
};

/** Boisko (wypełnienia): pola (koło środkowe, łuki przy końcach) i linie; nocą linie — neon HDR. */
const BOISKO = Object.freeze({ pole: [0.035, 0.11, 0.17], linia: [0.62, 0.8, 0.86], neon: [0.3, 0.9, 1.0], mocNeonu: 2.2, szerLinii: 0.09 });

/**
 * Boisko w układzie (s, t), p = dł. + szer. / 100: odległość od najbliższej linii (obrys 0,3 m od brzegu, linia środkowa,
 * koło środkowe r = 0,13 · szer., łuki pól przy końcach r = 0,3 · szer.) i maski pól. Wołać w `Fn`.
 */
const wzorBoiska = (s, t, p) => {
  const L = floor(p), W = fract(p).mul(100.0);
  const a = L.mul(0.5).sub(0.3), b = W.mul(0.5).sub(0.3);
  const as = abs(s), at = abs(t);
  const dObrys = abs(max(as.sub(a), at.sub(b)));
  const dSrodek = as.add(max(at.sub(b), 0.0));
  const rc = W.mul(0.13), rk = W.mul(0.3);
  const rS = length(vec2(s, t)), rK = length(vec2(as.sub(a), t));
  const dKolo = abs(rS.sub(rc));
  const dLuk = abs(rK.sub(rk)).add(max(as.sub(a), 0.0));
  return { d: min(min(dObrys, dSrodek), min(dKolo, dLuk)), wewn: step(as, a).mul(step(at, b)), rS, rK, rc, rk };
};

/** Plac zabaw (wypełnienia): barwy miękkiej nawierzchni i neon obręczy (noc — emiter HDR > 1, bloom). */
const ZABAWA = Object.freeze({
  guma: [0.025, 0.11, 0.105], guma2: [0.03, 0.045, 0.1], podloga: [0.09, 0.24, 0.2], obrecz: [0.42, 0.44, 0.47],
  neonDzien: [0.45, 0.76, 0.82], neon: [0.25, 0.95, 1.0], mocNeonu: 3.2,
  zBliska: { szer: 0.06, moc: 1.1, od: 0.012, doo: 0.06 }     // z poziomu oczu cienka, spokojna rurka; `od`…`doo` — piksel [m], od którego świeci jak z góry
});

/**
 * Linia neonu w obręczy placu zabaw: odległość od środka `rd`, promień `R`, piksel `ww` [m] → pokrycie piksela 0…1
 * (linia 0,18 m na R − 0,75; z daleka pokrycie maleje jak szerokość linii / piksel — bez migotania).
 */
const linia = (rd, R, ww, srodek, szer) => {
  const d = abs(rd.sub(R.sub(srodek)));
  const pol = float(szer).mul(0.5);
  return float(1).sub(smoothstep(ww.mul(-0.5).add(pol), ww.mul(0.5).add(pol), d)).mul(min(float(1), float(szer).div(ww)));
};

// Hasz i szum wartości 2D (wklejane — bez funkcji z layoutem, pułapki 1 i 35).
const hasz21 = (p) => {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031));
  const q = p3.add(dot(p3, p3.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
};
const szum = (p) => {
  const i = floor(p).toVar(), f = fract(p).toVar();
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0)).toVar();
  const h = (x, y) => hasz21(i.add(vec2(x, y)));
  return mix(mix(h(0, 0), h(1, 0), u.x), mix(h(0, 1), h(1, 1), u.x), u.y);
};

// ------------------------------------------------------------------------------------------------ lasy na gruncie
// Mapa pokrycia terenu (`mapaLasow`, src/game/cityPlan/lasy.js — liczy ją strona, tu przychodzą bajty RGBA8:
// R las, G łąka, B drzewostan 0 bór … 1 liściasty, A wiek). Tylko rodzaj `teren` (w obrysie mapa ma zera).

/** Barwy lasu na gruncie (liniowo). */
export const LAS_GRUNT = Object.freeze({
  laka: [0.072, 0.112, 0.044], lakaSucha: [0.1, 0.105, 0.05],
  sciolka: [0.042, 0.036, 0.025], mech: [0.04, 0.064, 0.026],
  // barwa koron z daleka = średnia z obrazu drzew przy ~1 px/m (oświetlone korony + cienie między nimi), nie barwa cienia
  koronyBor: [0.036, 0.066, 0.047], koronyLisc: [0.062, 0.112, 0.042],
  kopula: 7.0,                    // średnica „kopuły” korony w barwie z daleka [m]
  daleko: [1.2, 2.5]              // piksel [m]: od tylu barwa koron, pełna od drugiej liczby
});

/** Tekstura mapy pokrycia (RGBA8, filtr liniowy, bez mipmap); null — zastępcza 1 × 1 zer. */
function teksturaPokrycia(mapa) {
  const t = mapa
    ? new THREE.DataTexture(mapa.dane, mapa.W, mapa.H, THREE.RGBAFormat, THREE.UnsignedByteType)
    : new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false; t.flipY = false; t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/**
 * Mapa pokrycia do materiału (`utworzMaterialGruntu({ pokrycie: true })`): `mapa` = { dane: Uint8Array RGBA W · H
 * (wiersz j = y0 + (j + ½) krok), W, H, x0, y0, krok }, `slonce` — kierunek słońca na gruncie [x, y] (opcjonalnie).
 */
export function ustawPokrycie(U, mapa, slonce = null) {
  if (!U?.pokrycie) return false;
  const LP = U.pokrycie;
  LP.wezel.value = teksturaPokrycia(mapa);
  LP.uRama.value.set(mapa.x0, mapa.y0, 1 / (mapa.W * mapa.krok), 1 / (mapa.H * mapa.krok));
  if (slonce) { const l = Math.hypot(slonce[0], slonce[1]) || 1; LP.uSlonce.value.set(slonce[0] / l, slonce[1] / l); }
  return true;
}

/**
 * Las i łąka za obrysem (wołać w `Fn` barwy gruntu): łąka zamiast pól, pod lasem ściółka z mchem z bliska, z daleka
 * (piksel > `daleko[0]` m) BARWA KORON — kopuły w komórkach ~7 m ze światłocieniem od słońca, odcień wg drzewostanu (bór
 * ciemniejszy, sinozielony); wzory drobniejsze niż piksel gasną. Bez mapy (zera) — `kol` bez zmian.
 */
function lasyNaGruncie(kol, xy, pole, n1, n2, n3, LP) {
  const G = LAS_GRUNT;
  // pochodne na początku (bez rozgałęzień)
  const wXY = max(fwidth(xy), vec2(1e-4)).toVar();
  const ww = max(wXY.x, wXY.y).toVar();
  // poza prostokątem mapy (kawałki terenu sięgają do pełnego kilometra) — zera, nie powielony brzeg (ClampToEdge)
  const uvM = xy.sub(LP.uRama.xy).mul(LP.uRama.zw).toVar();
  const wMapie = step(0.0, uvM.x).mul(step(uvM.x, 1.0)).mul(step(0.0, uvM.y)).mul(step(uvM.y, 1.0));
  const mp = LP.wezel.mul(wMapie).toVar();
  const lasM = mp.x.mul(pole), lakaM = mp.y.mul(pole);
  // łąka: zieleń z suchymi płatami
  const laka = mix(vec3(...G.laka), vec3(...G.lakaSucha), smoothstep(0.55, 0.85, n1)).mul(n2.mul(0.24).add(0.88)).mul(n3.mul(0.12).mul(float(1).sub(smoothstep(0.5, 1.2, ww))).add(0.94));
  const k1 = mix(kol, laka, lakaM).toVar();
  // ściółka z mchem (z bliska)
  const mech = smoothstep(0.45, 0.72, szum(xy.mul(0.31)));
  const sciolka = mix(vec3(...G.sciolka), vec3(...G.mech), mech).mul(n3.mul(0.25).mul(float(1).sub(smoothstep(0.6, 1.5, ww))).add(0.87));
  // korony z daleka: kopuły w komórkach (rzędy na mijankę), światłocień od słońca, ton komórki z haszu
  const q = xy.div(G.kopula).toVar();
  const rzad = floor(q.y);
  const qq = vec2(q.x.add(fract(rzad.mul(0.5))), q.y).toVar();
  const f = fract(qq).sub(0.5).toVar();
  const kop = clamp(float(1).sub(dot(f, f).mul(3.2)), 0.0, 1.0);
  const swiatlo = clamp(dot(f, LP.uSlonce).mul(1.6).add(0.78), 0.35, 1.25).mul(kop.mul(0.35).add(0.65));
  const tonKom = hasz21(floor(qq)).mul(0.3).add(0.85);
  // kopuła 7 m przy pikselu > ~2,5 m ma mniej niż 3 px — wzór gaśnie wcześniej (inaczej mora z kratki komórek)
  const kontrast = float(1).sub(smoothstep(G.kopula * 0.16, G.kopula * 0.36, ww));
  const cien = mix(float(0.86), swiatlo.mul(tonKom), kontrast);
  // plamistość drzewostanu w skali ~25 m (zostaje, gdy kopuły zgasną — las z daleka nie jest płaską plamą)
  const kepy = szum(xy.mul(0.04).add(vec2(3.7, 9.1))).mul(0.3).add(0.85);
  // drzewostan liściasty w barwach koron drzew z kartek (opcja `barwyKoron`): ta sama paleta i plamy co drzewa, mnożnik
  // względem zieleni palety (bór zostaje zielony)
  const lisc = LP.uBarwyKoron
    ? vec3(...G.koronyLisc).mul(mix(vec3(1.0), barwaKoron(LP.uPaleta, xy.x, xy.y, 0.5).div(vec3(...ZIELEN_KORON)), LP.uBarwyKoron))
    : vec3(...G.koronyLisc);
  const korony = mix(vec3(...G.koronyBor), lisc, mp.z).mul(mp.w.mul(-0.12).add(1.04)).mul(n1.mul(0.22).add(0.89)).mul(kepy).mul(cien);
  const daleko = smoothstep(G.daleko[0], G.daleko[1], ww);
  return mix(k1, mix(sciolka, korony, daleko), lasM);
}

/**
 * Materiał gruntu (jeden na stronę). `rodzaje` — lista nazw rodzajów (kod = indeks); `pokrycie: true` — z mapą
 * pokrycia terenu (lasy, łąki — `ustawPokrycie`; bez wywołania obraz jak bez lasów). Zwraca { material, U }:
 * `pozycja` — węzeł położenia w metrach miasta, gdy scena nie stoi razem z miastem (planeta pod okiem); bez niego położenie w scenie.
 * `ulica` — tekstury z `wczytajUlice` (`ulica.tsl.js`): jezdnia, krawężnik i chodnik na zdjęciach; bez nich dawny obraz.
 * U.uNoc (0 dzień, 1 noc), U.uMocLatarn (mnożnik plam latarń), U.pokrycie (lasy: węzeł tekstury, rama, słońce).
 */
export function utworzMaterialGruntu({ rodzaje, pokrycie = false, barwyKoron = false, pozycja = positionWorld, ulica = null }) {
  const kod = Object.fromEntries(rodzaje.map((n, k) => [n, k]));
  // LASY (`pokrycie: true`): mapa pokrycia terenu jako tekstura (zastępcza 1 × 1 zer — obraz jak bez lasów; prawdziwa —
  // `ustawPokrycie`), rama mapy (x0, y0, 1 / szer., 1 / wys. [m]) i kierunek słońca na gruncie (światłocień koron);
  // `barwyKoron: true` — korony liściaste z daleka w barwach palety (`barwyKoron.js`, U.pokrycie.uBarwyKoron 1 / 0)
  const LP = pokrycie ? { tex: teksturaPokrycia(null), uRama: uniform(new THREE.Vector4(0, 0, 0, 0)), uSlonce: uniform(new THREE.Vector2(-0.55, 0.45)), wezel: null } : null;
  if (LP && barwyKoron) { LP.uBarwyKoron = uniform(1); LP.uPaleta = uniformPaletyKoron(); }
  // węzeł tekstury budowany RAZ poza `Fn` (podmiana `.value` dotyczy tego węzła); poziom 0 — bez pochodnych (pułapka 28)
  if (LP) LP.wezel = teksturaTSL(LP.tex, pozycja.xy.sub(LP.uRama.xy).mul(LP.uRama.zw), float(0));
  const barwy = rodzaje.map((n) => new THREE.Vector3(...(ALBEDO[n] || [0.3, 0.3, 0.3])));
  const uBarwy = uniformArray(barwy, 'vec3').setName('gruntBarwy');
  const uNoc = uniform(0);
  const uMocLatarn = uniform(0.8);

  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'grunt miasta';
  m.map = null;                 // pułapka 17: pass cienia
  const P = attribute('pow', 'vec4'), NC = attribute('noc', 'vec4');

  const jestK = (k, nazwa) => (kod[nazwa] === undefined ? float(0) : float(1).sub(step(0.5, abs(k.sub(kod[nazwa])))));

  m.colorNode = Fn(() => {
    const k = P.x.toVar();
    const s = P.y.toVar(), t = P.z.toVar(), p = P.w.toVar();
    const jest = (nazwa) => jestK(k, nazwa);
    const xy = pozycja.xy.toVar();
    const n1 = szum(xy.mul(0.021)).toVar(), n2 = szum(xy.mul(0.13)).toVar(), n3 = szum(xy.mul(0.9)).toVar();
    const baza = uBarwy.element(int(k.add(0.5))).toVar();
    const asfalt = vec3(...(ALBEDO.jezdnia)).mul(n1.mul(0.25).add(0.88)).mul(n3.mul(0.18).add(0.91)).toVar();
    const kol = vec3(0).toVar();
    kol.assign(baza.mul(n1.mul(0.22).add(0.88)).mul(n2.mul(0.12).add(0.94)));
    // jezdnia: łaty nawierzchni (szum świata)
    kol.assign(mix(kol, asfalt.mul(smoothstep(0.62, 0.7, n2).mul(-0.12).add(1.0)), jest('jezdnia')));
    // kreska przerywana: 4 m linii, 5 m przerwy (wzdłuż s)
    const kreska = step(fract(s.div(9.0)), 0.45);
    kol.assign(mix(kol, asfalt, jest('kreska').mul(float(1).sub(kreska))));
    // przejście dla pieszych: pasy 0,5 m co 1 m w poprzek (wzdłuż t)
    const zebra = step(fract(t.div(1.0)), 0.5);
    kol.assign(mix(kol, asfalt, jest('zebra').mul(float(1).sub(zebra))));
    // plac: pierścienie płyt co 12 m
    const r = length(vec2(s, t)).toVar();
    const pierscien = step(0.5, fract(r.div(12.0)));
    kol.assign(mix(kol, kol.mul(pierscien.mul(0.12).add(0.92)), jest('plac')));
    // tor kolei: prowadnice (ciemne) przy |t| ∈ [1,6; 3,0]
    const prowadnica = step(1.6, abs(t)).mul(step(abs(t), 3.0));
    kol.assign(mix(kol, kol.mul(0.45), jest('tor').mul(prowadnica)));
    // nabrzeże: spoiny płyt co 20 m (miękkie, bez migotania z daleka)
    const spoina = max(smoothstep(0.965, 0.995, fract(xy.x.div(20.0))), smoothstep(0.965, 0.995, fract(xy.y.div(20.0))));
    kol.assign(mix(kol, kol.mul(float(1).sub(spoina.mul(0.18))), jest('nabrzeze')));
    // bruk (ziemia miasta poza zabudową i drogami — kliny, placyki): płyty 8 m
    const spoinaB = max(smoothstep(0.95, 0.99, fract(xy.x.div(8.0))), smoothstep(0.95, 0.99, fract(xy.y.div(8.0))));
    kol.assign(mix(kol, kol.mul(float(1).sub(spoinaB.mul(0.14))), jest('bruk')));
    // teren: w mieście trawniki parkowe, za obrysem (p = ρ > 1) pola uprawne w łatach
    const pole = smoothstep(1.0, 1.06, p).mul(jest('teren'));
    const laty = szum(xy.mul(0.004));
    const polaB = mix(vec3(0.11, 0.1, 0.06), vec3(0.075, 0.095, 0.05), step(0.5, laty)).mul(n2.mul(0.2).add(0.9));
    kol.assign(mix(kol, polaB, pole));
    // lasy: maska rodzaju `teren` (mapa ma zera w mieście); nie `pole` — ρ jest stałe na czworokącie terenu (schodki)
    if (LP) kol.assign(lasyNaGruncie(kol, xy, jest('teren'), n1, n2, n3, LP));

    // — WYPEŁNIENIA MIĘDZY BUDYNKAMI (`src/game/cityPlan/wypelnienia.js`): trawnik, płyty (chodnik, ścieżka, plac
    //   miejski), plac zabaw, plac z kamienia. Pochodne na początku (bez rozgałęzień); wzór drobniejszy niż piksel gaśnie
    //   z odległością (`blisko*`) — z daleka średnia barwa bez migotania
    const st = vec2(s, t).toVar();
    const wST = max(fwidth(st), vec2(1e-4)).toVar();
    const ww = max(wST.x, wST.y).toVar();
    const wP = max(fwidth(xy), vec2(1e-4)).toVar();
    const wwP = max(wP.x, wP.y).toVar(), pikselTrawy = pikselGruntu(xy).toVar();
    // trawnik: z daleka żółtawe placki i pasy koszenia wzdłuż kwartału (p ≥ 1; 2,5 m), z bliska źdźbła i kępy (`trawnik.tsl.js`); p = 2 — brzeg podwórka, gdzie
    // `t` to odległość od krawężnika
    const kepy = szum(xy.mul(1.3)).sub(0.5).mul(float(1).sub(smoothstep(0.12, 0.45, wwP)));
    const placki = smoothstep(0.55, 0.82, szum(xy.mul(0.06).add(vec2(7.3, 1.9))));
    const koszenie = sin(s.mul(Math.PI * 2 / 5.0)).mul(0.05).mul(step(0.5, p)).mul(float(1).sub(smoothstep(0.7, 1.5, ww)));
    const trawa = vec3(...ALBEDO.trawnik).mul(n1.mul(0.2).add(0.9)).mul(n2.mul(0.16).add(0.92)).mul(kepy.mul(0.4).add(1.0))
      .mul(mix(vec3(1.0), vec3(1.16, 1.06, 0.78), placki.mul(0.7))).mul(koszenie.add(1.0)).toVar();
    if (kod.trawnik !== undefined) trawnikZBliska({ barwa: trawa, warunek: abs(k.sub(kod.trawnik)).lessThan(0.5), xy, piksel: pikselTrawy, n1, n2, n3, placki, brzeg: mix(float(9), t, step(1.5, p)), albedo: vec3(...ALBEDO.trawnik).mul(koszenie.add(1.0)), szum });
    kol.assign(mix(kol, trawa, jest('trawnik')));
    // płyty 1,2 × 0,6 m na mijankę (wzdłuż s), spoina 2 cm, ton płyty z haszu
    const rzad = floor(t.div(0.6)).toVar();
    const kx = s.div(1.2).add(fract(rzad.mul(0.5))).toVar();
    const fx = fract(kx).toVar(), fy = fract(t.div(0.6)).toVar();
    const dSp = min(min(fx, float(1).sub(fx)).mul(1.2), min(fy, float(1).sub(fy)).mul(0.6));
    const spoinaP = float(1).sub(smoothstep(ww.negate().add(0.01), ww.add(0.01), dSp)).mul(float(1).sub(smoothstep(0.03, 0.09, ww)));
    const tonP = hasz21(vec2(floor(kx), rzad)).sub(0.5).mul(0.14).mul(float(1).sub(smoothstep(0.2, 0.6, ww)));
    const plyty = vec3(...ALBEDO.sciezka).mul(n1.mul(0.16).add(0.92)).mul(n2.mul(0.1).add(0.95)).mul(tonP.add(1.0)).mul(float(1).sub(spoinaP.mul(0.45)));
    kol.assign(mix(kol, plyty, jest('sciezka')));
    // plac zabaw (p = promień): miękka nawierzchnia w sześciu sektorach (morska zieleń / indygo), jasna podłoga pod
    // urządzeniem głównym, cienkie orbity co 2,2 m, jasna obręcz 0,5 m i linia neonu (za dnia — jasna)
    const rd = length(st).toVar();
    const Rz = max(p, 1.0).toVar();
    // kąt wokół środka; atan2(0, 0) jest w WGSL nieokreślony (NaN rozlałby bloom) — s przesunięte w samym środku
    const katSt = atan(t, s.add(step(abs(s).add(abs(t)), 0.0).mul(1e-3))).div(Math.PI * 2).add(0.5).toVar();
    const sektor = step(0.5, fract(katSt.mul(6.0)));
    const podloga = float(1).sub(smoothstep(Rz.mul(0.4), Rz.mul(0.4).add(0.15), rd));
    const orbita = linia(fract(rd.div(2.2)).mul(2.2), float(1.1), ww, 0, 0.1);
    const obrecz = smoothstep(Rz.sub(0.5).sub(ww), Rz.sub(0.5).add(ww), rd);
    const neonZ = linia(rd, Rz, ww, 0.75, 0.18);
    const guma = mix(vec3(...ZABAWA.guma), vec3(...ZABAWA.guma2), sektor.mul(0.75)).mul(n2.mul(0.16).add(0.92)).mul(n3.mul(0.1).add(0.95)).toVar();
    guma.assign(mix(guma, vec3(...ZABAWA.podloga), podloga));
    guma.assign(mix(guma, guma.mul(1.4).add(0.02), orbita.mul(0.6)));
    const zabawa = mix(mix(guma, vec3(...ZABAWA.obrecz), obrecz), vec3(...ZABAWA.neonDzien), neonZ);
    kol.assign(mix(kol, zabawa, jest('plac_zabaw')));
    // plac z kamienia (p = promień): pierścienie 1,2 m w dwóch tonach (gasną z daleka), spoiny promieniste i obwodowe
    // z bliska, medalion z ciemnego kamienia (r < 2,4 m), ciemna obwódka 0,6 m
    const pierscienK = floor(rd.div(1.2)).toVar();
    const tonK = step(0.5, fract(pierscienK.mul(0.5))).mul(float(1).sub(smoothstep(0.25, 0.7, ww)));
    const segK = fract(katSt.add(hasz21(vec2(pierscienK, 3.0))).mul(max(floor(pierscienK.add(0.5).mul(1.2 * 6.2832 / 1.1)), 1.0)));
    const fR = fract(rd.div(1.2));
    const dK = min(min(fR, float(1).sub(fR)).mul(1.2), min(segK, float(1).sub(segK)).mul(max(rd, 0.3).mul(6.2832).div(max(floor(pierscienK.add(0.5).mul(1.2 * 6.2832 / 1.1)), 1.0))));
    const spoinaK = float(1).sub(smoothstep(ww.negate().add(0.01), ww.add(0.01), dK)).mul(float(1).sub(smoothstep(0.03, 0.09, ww)));
    const kamien = mix(vec3(...ALBEDO.plac_kamien), vec3(...ALBEDO.plac_kamien).mul(0.78), tonK).mul(n1.mul(0.14).add(0.93)).mul(n2.mul(0.1).add(0.95)).toVar();
    kamien.assign(mix(kamien, vec3(0.13, 0.13, 0.14), float(1).sub(smoothstep(2.3, 2.45, rd))));
    kamien.assign(mix(kamien, vec3(0.2, 0.2, 0.21), smoothstep(Rz.sub(0.6).sub(ww), Rz.sub(0.6).add(ww), rd)));
    kol.assign(mix(kol, kamien.mul(float(1).sub(spoinaK.mul(0.4))), jest('plac_kamien')));
    // boisko (p = dł. + szer. / 100): granat, jaśniejsze koło środkowe i pola przy końcach, ciemniejszy pas za obrysem,
    // jasne linie (nocą neon w emisji)
    const B_ = wzorBoiska(s, t, p);
    const pola = float(1).sub(smoothstep(B_.rk.sub(ww), B_.rk.add(ww), B_.rK)).max(float(1).sub(smoothstep(B_.rc.sub(ww), B_.rc.add(ww), B_.rS)));
    const granat = vec3(...ALBEDO.boisko).mul(n2.mul(0.12).add(0.94)).toVar();
    const boisko = mix(mix(granat.mul(0.68), mix(granat, vec3(...BOISKO.pole), pola), B_.wewn), vec3(...BOISKO.linia), linia(B_.d, float(0), ww, 0, BOISKO.szerLinii));
    kol.assign(mix(kol, boisko, jest('boisko')));
    // rabata: liście i ziemia (szum), kwiaty w kropkach w barwach motywu, jasna obwódka 0,12 m
    const Rb = wzorRabaty(s, t, p, ww);
    const lisc = mix(vec3(...RABATA.ziemia), vec3(...RABATA.lisc), smoothstep(0.3, 0.7, szum(xy.mul(2.1)))).mul(n2.mul(0.16).add(0.92));
    const obwodkaR = smoothstep(Rb.R.sub(0.12).sub(ww), Rb.R.sub(0.12).add(ww), Rb.r);
    kol.assign(mix(kol, mix(mix(lisc, Rb.kol, Rb.pokr), vec3(...RABATA.obwodka), obwodkaR), jest('rabata')));
    return kol;
  })();

  m.roughnessNode = Fn(() => {
    const k = P.x.toVar(), t = P.z;
    const jest = (nazwa) => jestK(k, nazwa);
    const prowadnica = step(1.6, abs(t)).mul(step(abs(t), 3.0));
    const sz = float(0.9).toVar();
    sz.assign(mix(sz, 0.78, clamp(jest('jezdnia').add(jest('kreska')).add(jest('zebra')), 0.0, 1.0)));
    sz.assign(mix(sz, 0.55, jest('farba')));
    sz.assign(mix(sz, 0.07, jest('woda')));
    sz.assign(mix(sz, 0.4, clamp(jest('dach').add(jest('swiatlo')), 0.0, 1.0)));
    sz.assign(mix(sz, 0.35, jest('tor').mul(prowadnica)));
    sz.assign(mix(sz, 0.96, jest('trawnik')));
    sz.assign(mix(sz, 0.84, jest('sciezka')));
    sz.assign(mix(sz, 0.75, jest('plac_kamien')));
    sz.assign(mix(sz, 0.62, jest('boisko')));
    sz.assign(mix(sz, 0.9, jest('rabata')));
    return sz;
  })();
  m.metalnessNode = float(0.0);
  let niebo = null;
  if (ulica) {
    const u = wezlyUlicy({ tekstury: ulica, P, NC, kod, pozycja, stara: m.colorNode, staraSz: m.roughnessNode, hasz21, szum });
    m.colorNode = u.barwa; m.roughnessNode = u.szorstkosc; m.normalNode = u.normalna; niebo = u.niebo;
  }

  // noc: plamy latarń (emisja = albedo × barwa × plama) i linie świetlne (emiter HDR); albedo z `diffuseColor`
  m.emissiveNode = Fn(() => {
    const k = P.x.toVar();
    const s = P.y.toVar(), t = P.z.toVar(), p = P.w.toVar();
    const S0 = NC.w.toVar();
    // tryb siatki (plac): w > 1000 — latarnie w kratce (w − 1000) m po współrzędnych świata
    const siatka = step(1000.0, S0);
    const S = mix(S0, S0.sub(1000.0), siatka).toVar();
    const aS = max(abs(S), 1.0).toVar();
    const maSw = step(0.001, abs(S));
    const xy = pozycja.xy;
    const dS = mix(fract(s.div(aS).add(0.5)).sub(0.5).mul(aS), fract(xy.x.div(aS).add(0.5)).sub(0.5).mul(aS), siatka);
    const dT = mix(abs(t).sub(p), fract(xy.y.div(aS).add(0.5)).sub(0.5).mul(aS), siatka);
    // plama latarni: wydłużona w poprzek drogi (latarnie przy krawężniku świecą na jezdnię i chodnik), tło 30%
    const rS = aS.mul(mix(0.3, 0.42, siatka)), rT = aS.mul(mix(0.46, 0.42, siatka));
    const qS = dS.div(rS), qT = dT.div(rT);
    const plamaLin = exp(qS.mul(qS).add(qT.mul(qT)).negate());
    const promL = aS.mul(0.75);
    const plamaOkr = exp(s.mul(s).add(t.mul(t)).div(promL.mul(promL)).negate());
    // kratka placu: tło wyższe (równa poświata, lekka modulacja), drogi: tło 30%
    const tlo = mix(0.3, 0.62, siatka);
    const plama = mix(plamaLin, plamaOkr, step(S, 0.0)).mul(float(1).sub(tlo)).add(tlo).mul(maSw);
    const oswietlenie = diffuseColor.rgb.mul(NC.xyz).mul(plama).mul(uMocLatarn);
    // neon obręczy placu zabaw (wypełnienia): ta sama linia co w barwie, emiter HDR > 1 nocą
    const ww = max(max(fwidth(s), fwidth(t)), 1e-4);
    const Zb = ZABAWA.zBliska, daleko = smoothstep(Zb.od, Zb.doo, ww).toVar();
    const neonZ = linia(length(vec2(s, t)), max(p, 1.0), ww, 0.75, mix(Zb.szer, 0.18, daleko)).mul(jestK(k, 'plac_zabaw')).mul(mix(Zb.moc / ZABAWA.mocNeonu, 1, daleko));
    // linie boiska — neon; kwiaty rabat — lekka poświata
    const Re = wzorRabaty(s, t, p, ww);
    const neonB = linia(wzorBoiska(s, t, p).d, float(0), ww, 0, BOISKO.szerLinii).mul(jestK(k, 'boisko'));
    return mix(oswietlenie, NC.xyz, jestK(k, 'swiatlo')).add(vec3(...ZABAWA.neon).mul(ZABAWA.mocNeonu).mul(neonZ))
      .add(vec3(...BOISKO.neon).mul(BOISKO.mocNeonu).mul(neonB))
      .add(Re.kol.mul(Re.pokr).mul(RABATA.mocNocy).mul(jestK(k, 'rabata'))).mul(uNoc).mul(step(-5000.0, S0));   // mniej: miejsce bez prądu (`swiatlaStrefy`)
  })();
  if (niebo) m.emissiveNode = m.emissiveNode.add(niebo);
  return { material: m, U: LP ? { uNoc, uMocLatarn, pokrycie: LP } : { uNoc, uMocLatarn } };
}

/**
 * Siatki z danych gruntu: kawałek → THREE.Mesh (pozycja = róg kawałka). Zwraca { grupa, siatki, trojkaty }.
 * Siatki warstwy 'estakady' rzucają cień; wszystkie go przyjmują.
 */
export function zbudujSiatkiGruntu(dane, material) {
  const grupa = new THREE.Group();
  grupa.name = 'grunt miasta';
  const siatki = [];
  let trojkaty = 0;
  for (const k of dane.kawalki) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(k.pozycje, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(k.normalne, 3));
    g.setAttribute('pow', new THREE.BufferAttribute(k.pow, 4));
    g.setAttribute('noc', new THREE.BufferAttribute(k.noc, 4));
    g.setIndex(new THREE.BufferAttribute(k.indeksy, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = `grunt ${k.warstwa} ${k.ix},${k.iy}`;
    mesh.position.set(k.ox, k.oy, 0);
    mesh.receiveShadow = true;
    mesh.castShadow = k.warstwa === 'estakady';
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.userData.warstwa = k.warstwa;
    grupa.add(mesh);
    siatki.push(mesh);
    trojkaty += k.indeksy.length / 3;
  }
  return { grupa, siatki, trojkaty };
}
