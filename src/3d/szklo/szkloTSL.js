// Szkło nowej gry — jeden przepis TSL dla szyb okrętów i budynków.
//
// Szyba to zwykły, przezroczysty rysunek po bryłach nieprzezroczystych: tło pod nią (wnętrze) zostaje ostre, przygaszone
// o tyle, ile szkło zatrzymuje, a na wierzch idzie odbicie nieba, planety i Słońca. Bez kopii ekranu i bez drugiego passa
// (cel sceny ma MSAA — nie da się go czytać w trakcie passów).
//
// Wynik przepisu: vec4(rgb już pomnożone, a), składany jako rgb + tło · (1 − a) — `ustawMieszanieSzkla`. Alfa celu
// zostaje nietknięta, bo niesie znaczniki Słońca (reguła `slonce-gry`): Słońce widziane przez szybę dalej świeci blaskiem.
// Jedna alfa na piksel = szkło przygasza wszystkie barwy tak samo; odcień wchodzi cienką warstwą własnej barwy.
//
// Wszystkie wektory w osiach ŚWIATA względem oka kamery (`pozycjaWzglOka`) — małe liczby także 10 mln j. od środka układu.

import * as THREE from 'three/webgpu';
import {
  Fn, abs, cameraWorldMatrix, clamp, dFdx, dFdy, dot, exp, float, length, log, max, min, mix, normalViewGeometry,
  normalize, renderGroup, select, smoothstep, sqrt, uniform, vec3, vec4
} from 'three/tsl';
import { cienCialUniforms, luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { cienRinguNaOkret } from '../ringStocznia/cienPortu21.js';
import { poleRingu } from '../ringStocznia/poleSwiatla21.js';
import { ZRODLA } from '../swiatloZrodel.js';

const wspolny = (value) => uniform(value).setGroup(renderGroup);

/** Nastawy wspólne dla całego szkła gry (przełącznik „Szkło” w grze i hak narzędzi). */
export const NASTAWY_SZKLA = Object.freeze({
  odbicie: wspolny(1.0),        // mnożnik siły i sufitu odbicia
  przydymienie: wspolny(0.0),   // dodatkowe przydymienie wszystkich szyb
  slonce: wspolny(1.0),         // odblask Słońca
  sufitSlonca: wspolny(7.0),    // największa jasność odblasku (HDR — bloom robi z niego iskrę)
  niebo: wspolny(1.5),          // odbicie nieba
  planeta: wspolny(1.0),        // odbicie tarczy planety
  umbra: wspolny(0.12)          // ile odbicia nieba zostaje w pełnym cieniu ciała
});

export function ustawNastawySzkla(o = {}) {
  for (const k of Object.keys(o)) if (NASTAWY_SZKLA[k] && Number.isFinite(o[k])) NASTAWY_SZKLA[k].value = o[k];
  return Object.fromEntries(Object.entries(NASTAWY_SZKLA).map(([k, u]) => [k, u.value]));
}

const LUM = vec3(0.2126, 0.7152, 0.0722);
const N_SZKLA = 1.36;
const F0 = ((N_SZKLA - 1) / (N_SZKLA + 1)) ** 2;

/** Niebo widziane w szybie: prawie czarne, z pasem Drogi Mlecznej. Okno ma coś odbić także bez planety w pobliżu. */
function nieboWSzybie(R) {
  const pas = dot(R, vec3(0.36, 0.48, 0.80)).toVar();
  const droga = exp(pas.mul(pas).mul(-9.0));
  const gora = R.z.mul(0.5).add(0.5);
  return vec3(0.010, 0.017, 0.034).add(vec3(0.050, 0.070, 0.112).mul(gora.mul(gora))).add(vec3(0.085, 0.092, 0.118).mul(droga));
}

/** Tarcza największej planety w odbiciu: prawdziwe przecięcie promienia z kulą, jasna tylko strona dzienna. */
function planetaWSzybie(P, R) {
  const C = cienCialUniforms;
  const doB = vec3(0).toVar(); doB.assign(C.poswiata.xyz.sub(P));
  const r = float(0).toVar(); r.assign(max(C.poswiata.w, 1.0));
  // w promieniach planety — kwadraty milionów jednostek nie zjadają dokładności float32
  const o = vec3(0).toVar(); o.assign(doB.div(r));
  const wzdluz = float(0).toVar(); wzdluz.assign(dot(o, R));
  const bok = vec3(0).toVar(); bok.assign(o.sub(R.mul(wzdluz)));
  const h = float(0).toVar(); h.assign(length(bok));
  const kula = smoothstep(0.985, 1.0, h).oneMinus().mul(smoothstep(0.0, 0.05, wzdluz)).mul(select(C.poswiata.w.greaterThan(0.0), float(1.0), float(0.0)));
  const n = bok.negate().sub(R.mul(sqrt(max(float(1.0).sub(h.mul(h)), 0.0))));
  const doSlonca = normalize(C.slonce.xyz.sub(C.poswiata.xyz).add(vec3(0, 0, 1e-3)));
  const dzien = max(dot(n, doSlonca), 0.0);
  // cienka obwódka powietrza po stronie dziennej
  const powietrze = smoothstep(1.0, 1.05, h).oneMinus().mul(smoothstep(0.90, 1.0, h)).mul(max(dot(normalize(bok.negate()), doSlonca).add(0.15), 0.0)).mul(smoothstep(0.0, 0.05, wzdluz)).mul(select(C.poswiata.w.greaterThan(0.0), float(1.0), float(0.0)));
  return C.poswiataBarwa.mul(1 / Math.PI).mul(kula.mul(dzien).add(powietrze.mul(0.25)));
}

/**
 * Przepis: → vec4 (rgb pomnożone, a). Węzły:
 *   N — normalna (osie świata, dowolny zwrot), P — punkt względem oka, L — kierunek KU światłu Słońca (jednostkowy),
 *   odcien vec3, przydymienie, sila, sufit, chropowatosc — float (liczby albo węzły),
 *   otoczenie(R, P) — opcjonalnie: co jeszcze widać w odbiciu (ulica pod oranżerią, hala) → vec3,
 *   slonecznosc — opcjonalnie: 0…1, ile Słońca dochodzi do szyby poza cieniem planet (cień własny budynku),
 *   pekniecie — opcjonalnie: vec4 (linia pęknięcia 0…1, zmatowienie 0…1, …) — biały, matowy ślad na szkle,
 *   swiat — opcjonalnie: szkło na planecie w miejsce kosmosu: { niebo(R, P) → vec3 (całe odbicie: niebo i okolica),
 *           slonce vec3 (barwa światła × jego widoczność), sufitSlonca (największa jasność odblasku) }, bez pęknięć,
 *   okret — szyba okrętu: pod dachem bramy i w doku bez odblasku Słońca i nieba, za to z lampami ringu w odbiciu (F2 „Światło tylko ze źródeł”).
 */
export function szkloTSL({ N, P, L, odcien, przydymienie, sila, sufit, chropowatosc, otoczenie = null, slonecznosc = null, pekniecie = null, swiat = null, okret = false }) {
  const U = NASTAWY_SZKLA;
  return Fn(() => {
    // pochodne normalnej na początku, przed gałęziami (widoczność Słońca je ma)
    const n0 = vec3(0).toVar(); n0.assign(normalize(N));
    const zmiennosc = float(0).toVar();
    const nx = dFdx(n0), ny = dFdy(n0);
    zmiennosc.assign(min(dot(nx, nx).add(dot(ny, ny)).mul(0.5), 0.18));
    const p = vec3(0).toVar(); p.assign(P);
    const V = vec3(0).toVar(); V.assign(normalize(p.negate()));
    const strona = select(dot(n0, V).lessThan(0.0), float(-1.0), float(1.0));
    const n = vec3(0).toVar(); n.assign(n0.mul(strona));
    const nv = float(0).toVar(); nv.assign(clamp(dot(n, V), 0.0, 1.0));
    const R = vec3(0).toVar(); R.assign(n.mul(nv.mul(2.0)).sub(V));
    const l = vec3(0).toVar(); l.assign(L);

    // Fresnel: dwie powierzchnie tafli, potem siła i sufit rodzaju
    const m1 = float(0).toVar(); m1.assign(nv.oneMinus());
    const m2 = m1.mul(m1);
    const f1 = float(F0).add(m2.mul(m2).mul(m1).mul(1 - F0)).toVar();
    const granica = min(float(sufit).mul(U.odbicie), 0.9);
    const F = float(0).toVar(); F.assign(min(f1.mul(2.0).div(f1.add(1.0)).mul(sila).mul(U.odbicie), granica));

    // przepuszczanie: dłuższa droga w szkle pod kątem
    const T = vec3(odcien).mul(float(1.0).sub(clamp(float(przydymienie).add(U.przydymienie), 0.0, 0.95)));
    const cosT = sqrt(float(1.0).sub(nv.mul(nv).oneMinus().div(N_SZKLA * N_SZKLA)));
    const przepuszcza = vec3(0).toVar(); przepuszcza.assign(exp(log(max(T, 0.02)).div(cosT)));
    const jasno = float(0).toVar(); jasno.assign(dot(przepuszcza, LUM));

    const wid = vec3(0).toVar(); wid.assign(swiat ? swiat.slonce : widocznoscSlonca3D(p));
    const lum = float(0).toVar(); lum.assign(luminancjaWidocznosci(wid));
    const wCieniu = mix(U.umbra, float(1.0), lum);

    // odbicie: niebo, planeta i to, co poda budynek
    const wOdbiciu = vec3(0).toVar();
    wOdbiciu.assign(swiat ? swiat.niebo(R, p) : nieboWSzybie(R).mul(U.niebo).mul(wCieniu).add(planetaWSzybie(p, R).mul(U.planeta)));
    const zRingu = vec3(0).toVar();        // światło lamp ringu na pokruszonym szkle okrętu
    if (okret) {
      const cien = cienRinguNaOkret(p, n), pole = poleRingu(p, lum);
      wOdbiciu.mulAssign(pole.nieboKu(R, mix(U.umbra, float(1.0), cien.okolica)));
      wOdbiciu.addAssign(pole.jasnosc(R));
      if (pekniecie) zRingu.assign(pole.natezenie(n));
      slonecznosc = cien.s;
    }
    if (otoczenie) wOdbiciu.addAssign(otoczenie(R, p));

    // Słońce: GGX, szerokość z chropowatości, wielkości tarczy i krzywizny szyby w pikselu; druga, szeroka i słaba plama
    const C = cienCialUniforms;
    const h = normalize(l.add(V));
    const nh = float(0).toVar(); nh.assign(max(dot(n, h), 0.0));
    const nl = float(0).toVar(); nl.assign(max(dot(n, l), 0.0));
    const katSlonca = swiat ? float(0.0047) : clamp(C.slonce.w.div(max(length(C.slonce.xyz), 1.0)), 0.002, 0.06);
    const ch = float(chropowatosc).mul(chropowatosc).add(katSlonca.mul(0.5));
    const a2 = float(0).toVar(); a2.assign(clamp(ch.mul(ch).add(zmiennosc.mul(0.5)), 1e-6, 0.25));
    const mian = nh.mul(nh).mul(a2.sub(1.0)).add(1.0);
    const D = a2.div(max(mian.mul(mian).mul(Math.PI), 1e-7));
    const sz2 = 0.045;
    const mSz = nh.mul(nh).mul(sz2 - 1).add(1.0);
    const szeroka = float(sz2).div(max(mSz.mul(mSz).mul(Math.PI), 1e-7)).mul(0.012);
    const brama = smoothstep(0.0, 0.06, nl);
    let slonce = min(D.mul(0.25).mul(F).mul(brama), swiat ? float(swiat.sufitSlonca) : U.sufitSlonca).add(szeroka.mul(nl)).mul(U.slonce);
    if (slonecznosc) slonce = slonce.mul(slonecznosc);

    // własna barwa: cienka warstwa odcienia oświetlona Słońcem i planetą — na czarnym tle ledwie ją widać
    const pelnia = abs(dot(n, l)).mul(slonecznosc ? slonecznosc : 1.0);
    const barwa = przepuszcza.mul(jasno.oneMinus()).mul(0.030).mul(swiat ? wid.mul(pelnia) : wid.mul(pelnia).add(C.poswiataBarwa.mul(0.02)));

    const kolor = wOdbiciu.mul(F).add(wid.mul(slonce)).add(barwa);
    const alfa = clamp(float(1.0).sub(jasno.mul(F.oneMinus())), 0.02, 0.98);
    if (!pekniecie) return vec4(max(kolor, vec3(0.0)), alfa);
    // pokruszone szkło rozprasza światło: w słońcu białe, w cieniu planety prawie niewidoczne. Szyba okrętu nie świeci bez źródła i pod dachem ringu.
    const slad = clamp(pekniecie.x.add(pekniecie.y.mul(0.7)), 0.0, 1.0);
    const biel = vec3(0.80, 0.90, 0.97).mul(wid.mul(pelnia.mul(0.55).add(okret ? slonecznosc.mul(0.16) : 0.16)).add(C.poswiataBarwa.mul(0.03)).add(okret ? zRingu.mul(0.5).add(ZRODLA.nowe.oneMinus().mul(0.015)) : 0.015));
    return vec4(max(mix(kolor, biel, slad), vec3(0.0)), alfa.oneMinus().mul(slad.mul(0.8).oneMinus()).oneMinus());
  })();
}

/** Mieszanie szyby: rgb + tło · (1 − a), alfa celu bez zmian (znaczniki Słońca), bez zapisu głębi, jeden rysunek obu stron. */
export function ustawMieszanieSzkla(mat) {
  mat.transparent = true;
  mat.blending = THREE.CustomBlending;
  mat.blendEquation = THREE.AddEquation;
  mat.blendSrc = THREE.OneFactor;
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.blendEquationAlpha = THREE.AddEquation;
  mat.blendSrcAlpha = THREE.ZeroFactor;
  mat.blendDstAlpha = THREE.OneFactor;
  mat.premultipliedAlpha = false;
  mat.depthTest = true;
  mat.depthWrite = false;
  mat.side = THREE.DoubleSide;
  mat.forceSinglePass = true;   // pułapka 13 / 21: inaczej dwa rysunki i inna kolejność
  mat.map = null;               // pułapka 17
  mat.alphaMap = null;
  return mat;
}

/** Normalna siatki (geometria albo `normalLocal` z `positionNode`) w osiach świata. */
export function normalnaSwiata() {
  return cameraWorldMatrix.mul(vec4(normalViewGeometry, 0.0)).xyz;
}

/**
 * Materiał szyby. `odcien`, `przydymienie`, `sila`, `sufit`, `chropowatosc` — liczby (rodzaj szkła) albo węzły;
 * `L` — węzeł vec3 kierunku ku Słońcu; `N`, `P` — domyślnie normalna siatki i pozycja względem oka.
 * `pekniecie()` — opcjonalnie: węzeł vec4 (linia, zmatowienie, przechył kawałka x i y) — szyby, które się tłuką (okręty). Tylko one
 * biorą cień i światło ringu, bo szyby stojące na ringu mają własne (`slonecznosc`, `otoczenie`).
 * `swiat` — szkło na planecie: własne niebo i Słońce (opis przy `szkloTSL`).
 * `widok(mat)` — opcjonalny hak ośrodka (atmosfera planety): dostaje materiał z wynikiem NIEpomnożonym przez alfę.
 */
export function materialSzkla({ nazwa = 'szkło', L, N = null, P = null, odcien, przydymienie = 0, sila = 1, sufit = 0.4,
  chropowatosc = 0.05, otoczenie = null, slonecznosc = null, pekniecie = null, swiat = null, widok = null }) {
  const mat = ustawMieszanieSzkla(new THREE.MeshBasicNodeMaterial());
  mat.name = nazwa;
  const wezel = v => (Array.isArray(v) ? vec3(...v) : typeof v === 'number' ? float(v) : v);
  const tafla = (n, slad) => szkloTSL({ N: n, P: P ?? pozycjaWzglOka(), L, odcien: wezel(odcien), przydymienie: wezel(przydymienie),
    sila: wezel(sila), sufit: wezel(sufit), chropowatosc: wezel(chropowatosc), otoczenie, slonecznosc, pekniecie: slad, swiat, okret: !!pekniecie });
  const szyba = !pekniecie ? tafla(N ?? normalnaSwiata(), null) : Fn(() => {
    const k = vec4(0).toVar(); k.assign(pekniecie());
    // kawałki popękanej tafli siedzą odrobinę krzywo, więc każdy odbija inny skrawek nieba
    const n = vec3(0).toVar(); n.assign(normalize(normalize(N ?? normalnaSwiata()).add(vec3(k.z, k.w, k.z.add(k.w).negate()))));
    return tafla(n, k);
  })();
  if (!widok) { mat.fragmentNode = szyba; return mat; }
  // Ośrodek liczy barwę powierzchni: mgła(c) = c·T + powietrze·(1 − T). Szyba wnosi z niej tylko swój udział a, resztę
  // powietrza ma już tło — stąd podzielenie przez a przed ośrodkiem i pomnożenie po nim.
  mat.fragmentNode = Fn(() => {
    const c = vec4(szyba).toVar();
    return vec4(c.rgb.div(max(c.a, 0.02)), c.a);
  })();
  widok(mat);
  const zMgla = mat.fragmentNode;
  mat.fragmentNode = Fn(() => {
    const c = vec4(zMgla).toVar();
    return vec4(c.rgb.mul(c.a), c.a);
  })();
  return mat;
}
