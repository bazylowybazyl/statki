// Generator statków 3D — ISKRY przy zniszczeniach (obraz dema; strona dema/statki-3d.js, ?iskry=0 — wyłączone).
//
// Skąd: komórki, które zginęły od poprzedniego `stan()` ciała (`StanCiala.noweSmierci`, `fizyka/cialo.js`) — przyczyna
// mówi, jaki to snop:
//  - ZGNIOT (taran, zgniot w styku): snop WZDŁUŻ linii styku (styczna do kierunku wciskania `kop`) i w górę / w dół od
//    płaszczyzny gry, trochę wstecz; liczba i prędkość rosną z prędkością wciskania |kop| (≈ prędkość względna w styku),
//    więc 800 j/s sypie wyraźnie gęściej i szybciej niż 300 — póki trwa zgniatanie, każdy krok dokłada snop;
//  - BROŃ (trafienie klikiem, cięcie C): wybuch we wszystkie strony z przewagą kierunku pędu broni (`ped`);
//  - ROZDARCIE (pęknięcie kadłuba, okruchy rozpadu): rzadszy snop, w górę albo w dół.
// Fizyka (próżnia): iskra dziedziczy prędkość komórki, z której wyleciała (`smierc` — prędkość świata ginącego węzła),
// dostaje wyrzut w pełnym 3D, leci po prostej (bez grawitacji i oporu), żyje 0,3–1,5 s (rozrzut, więcej krótkich).
// Losowość: własny PRNG puli (mulberry32 z ziarna) — nigdy Math.random.
//
// Obraz: JEDNA partia instancji (jeden rysunek): kwad rozciągnięty na ekranie wzdłuż prędkości (smuga od miejsca sprzed
// `smuga` s do bieżącego), szerokość w px, start biały ponad progiem bloomu (barwa żaru `barwaZaru` z obraz/materialy.js
// — ta sama skala co żar ran: T ≈ 4 → ~10 HDR), stygnie przez żółć i pomarańcz do wiśni i gaśnie. Mieszanie (One, One),
// bez zapisu głębi, z testem głębi, `forceSinglePass`. Dane instancji w PIERŚCIENIU (`InstancedInterleavedBuffer` podany
// do węzła wprost — pułapka 42 reguły webgpu-tsl), 3 × vec4 na iskrę: (p0 świat dema, t0), (v, życie), (ziarno, rozmiar,
// temperatura startu, 0). Pozycje w ŚWIECIE DEMA (jak pozy ciał — bez dużych liczb), siatka wisi w grupie okrętu z
// przesunięciem ramy obrazu (`ustawRame`). Zapis do bufora tylko w miejscu, wysyłka zakresami (najwyżej dwa na klatkę —
// pierścień), zero alokacji w klatce.
import * as THREE from 'three/webgpu';
import {
  Fn, abs, cameraProjectionMatrix, clamp, float, instancedBufferAttribute, length, max, mix, modelViewMatrix, positionGeometry,
  screenSize, smoothstep, step, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { blendAddytywnePremul } from '../../../src/3d/tsl/mieszanie.js';
import { barwaZaru } from './materialy.js';

/** Nastawy iskier (jednostki: j., s, j/s, px). */
export const NASTAWY_ISKIER = Object.freeze({
  max: 12288,            // iskier w pierścieniu (starsze nadpisywane)
  zycieMin: 0.3, zycieMax: 1.5,   // s — życie (rozkład z przewagą krótkich: min + (max − min)·u²)
  naKrok: 1400,          // najwięcej nowych iskier na jedno `stan()` (krok fizyki) — snop przy 800 j/s nie zjada pierścienia
  // ZGNIOT: liczba na komórkę = e / zgniotNa (e = |kop| [j/s]), w granicach zgniotMin…zgniotMax; prędkość wyrzutu
  // zgniotV0 + e · (zgniotK0…zgniotK1)
  zgniotNa: 68, zgniotMin: 1, zgniotMax: 11,
  zgniotV0: 30, zgniotK0: 0.3, zgniotK1: 1.15,
  zgniotPion: 0.85,      // udział składowej pionowej (snop w górę i w dół od płaszczyzny gry)
  zgniotWstecz: 0.35,    // udział kierunku przeciwnego wciskaniu (iskry wyrzucane ze szczeliny)
  // BROŃ: na komórkę, prędkość bronV0…bronV1 + |ped| · bronK (do bronPedMax)
  bronNa: 7, bronV0: 90, bronV1: 320, bronK: 0.6, bronPedMax: 700,
  bronBezPedu: 260,      // j/s — energia cięcia (rzaz bez pędu broni)
  // ROZDARCIE: liczba e / rozdarcieNa (1…rozdarcieMax), prędkość 40 + e · (0,2…0,6)
  rozdarcieNa: 110, rozdarcieMax: 4,
  // ZGNIOT BEZ ŚMIERCI (fałdowanie w styku): prędkość odkształcenia względem sąsiada ponad próg [j/s] → iskry
  odksztProg: 120, odksztNa: 135, odksztMax: 2, odksztNaKrok: 90,
  odksztK: 1.6,          // prędkość wyrzutu: zgniotV0 + odkształcenie × odksztK × (0,4…1,2)
  // ZMIANA STOPNIA ZNISZCZENIA (`fizyka/rany.js`, przyczyna BROŃ): iskier na komórkę na każdy przekroczony stopień,
  // prędkość wyrzutu ranyV0…ranyV1 (półkula górna) + prędkość komórki
  ranyNa: 5, ranyV0: 60, ranyV1: 240,
  // AGENT: 12-02 użytkownik: „troszeczkę za mocne, troszkę mniejsze” — przedtem temperatura 4,2, smuga 0,035, szerokość
  // 1,15, jasność 1,0, zgniotNa 55 / zgniotMax 14, odksztNa 110
  temperatura: 4.05,     // temperatura startu (skala żaru: ≥ 3,2 — biel z bloomem), × (0,8…1,25); test pilnuje startu ≥ 3,2
  smuga: 0.028,          // s — długość smugi w czasie (ślad od miejsca sprzed tylu sekund)
  szerokosc: 1.0,        // px — połowa szerokości smugi (× rozmiar iskry 0,7…1,4)
  jasnosc: 0.72,         // mnożnik barwy
});

/** Przyczyny śmierci komórki (`fizyka/cialo.js`, `PRZYCZYNA`). */
const ZGNIOT = 1, BRON = 2, ROZDARCIE = 3;
/** Liczb Float32 na iskrę (3 × vec4). */
export const ISKRA_FLOAT = 12;
const CZAS_PUSTY = -1e9;
/** Losowań na iskrę w emisji (pakiet). */
const LOSOWAN = 20;

/**
 * PULA ISKIER (czysta — bez GPU): pierścień w `dane` (Float32Array max × 12), głowa zapisu, zakres zmian od ostatniego
 * `zakresy()` (sloty [lo, hi) z zawinięciem — najwyżej dwa odcinki). PRNG mulberry32 (`los()`; emisja liczy go w miejscu).
 */
export class PulaIskier {
  constructor(max = NASTAWY_ISKIER.max, ziarno = 0x51a3c9) {
    this.max = max | 0;
    this.dane = new Float32Array(this.max * ISKRA_FLOAT);
    for (let i = 0; i < this.max; i++) this.dane[i * ISKRA_FLOAT + 3] = CZAS_PUSTY;
    this.glowa = 0;             // następny slot do zapisu
    this.uzyte = 0;             // najwyższy slot kiedykolwiek zapisany + 1 (licznik instancji rysunku)
    this.zapisane = 0;          // zapisanych od ostatniego `zakresy()` (≥ max — cały bufor)
    this.od = 0;                // pierwszy slot zapisany od ostatniego `zakresy()`
    this.calosc = true;         // pierwszy przebieg / czyszczenie: wysyłka całości
    // stan PRNG w tablicy typowanej (liczba > 2^31 w polu obiektu to HeapNumber — alokacja na każde losowanie)
    this._s = new Int32Array([ziarno | 0]);
    this._r = new Float64Array(LOSOWAN);   // pakiet losowań jednej iskry (emisja)
    this.licz = { emitowane: 0, wywolania: 0 };
  }
  /** [0, 1) z mulberry32. */
  los() {
    const S = this._s;
    S[0] = (S[0] + 0x6D2B79F5) | 0;
    let t = S[0];
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Wszystkie iskry gasną (reset sceny, nowy taran — zegar obrazu zaczyna od nowa). */
  wyczysc() {
    for (let i = 0; i < this.max; i++) this.dane[i * ISKRA_FLOAT + 3] = CZAS_PUSTY;
    this.glowa = 0; this.zapisane = 0; this.od = 0; this.calosc = true;
  }
  /** Jedna iskra: start (x, y, z) w świecie dema w chwili t0, prędkość, życie, ziarno 0…1, rozmiar, temperatura. */
  dodaj(x, y, z, vx, vy, vz, t0, zycie, ziarno, rozm, temp) {
    const i = this.glowa, o = i * ISKRA_FLOAT, d = this.dane;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t0;
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = zycie;
    d[o + 8] = ziarno; d[o + 9] = rozm; d[o + 10] = temp; d[o + 11] = 0;
    if (this.zapisane === 0) this.od = i;
    this.zapisane++;
    this.glowa = i + 1 === this.max ? 0 : i + 1;
    if (i + 1 > this.uzyte) this.uzyte = i + 1;
    this.licz.emitowane++;
  }
  /**
   * Zakresy slotów do wysyłki od ostatniego wywołania → out [lo0, n0, lo1, n1] (n = 0 — brak odcinka); zeruje licznik.
   * Zwraca liczbę odcinków (0, 1, 2).
   */
  zakresy(out) {
    out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0;
    if (this.calosc) { this.calosc = false; this.zapisane = 0; out[1] = this.max; return 1; }
    const n = this.zapisane;
    if (n === 0) return 0;
    this.zapisane = 0;
    if (n >= this.max) { out[1] = this.max; return 1; }
    const lo = this.od, hi = lo + n;
    if (hi <= this.max) { out[0] = lo; out[1] = n; return 1; }
    out[0] = lo; out[1] = this.max - lo; out[2] = 0; out[3] = hi - this.max;
    return 2;
  }
}

/**
 * EMISJA z nowych śmierci jednego stanu ciała (`st` — StanCiala albo stan obrazu w skali: noweSmierci, przyczyna, kop,
 * ped, smierc, smiercPoza, przesunOst, siatka X0, Y0, cs, nx). `zMin` / `zMax` — wysokości geometrii nad komórkami
 * obrazu (Float32Array, NaN / ±∞ — brak: −20…30 j.). Bez alokacji. Zwraca liczbę iskier.
 */
export function iskryZeSmierci(pula, st, zMin, zMax, N = NASTAWY_ISKIER) {
  const n = st.liczbaNowych | 0;
  if (n <= 0) return 0;
  pula.licz.wywolania++;
  const sm = st.smierc, sp = st.smiercPoza, po = st.przesunOst, kop = st.kop, ped = st.ped, prz = st.przyczyna;
  const cs = +st.cs, nxs = st.nx | 0, X0 = +st.X0, Y0 = +st.Y0, naKrok = N.naKrok | 0;
  const D = pula.dane, max = pula.max | 0;
  // PRNG (mulberry32) bez wywołań w pętli: pakiet losowań na iskrę liczony w miejscu do tablicy puli (wywołanie zwracające
  // double poza budżetem wstawiania V8 pakuje wynik na stercie — alokacja na każde losowanie). Stan — lokalny int32.
  const R = pula._r;
  let x = pula._s[0] | 0;
  let ile = 0, glowa = pula.glowa | 0;
  const start = glowa;
  for (let j = 0; j < n && ile < naKrok; j++) {
    const k = st.noweSmierci[j] | 0;
    const pr = prz ? prz[k] | 0 : ZGNIOT;
    const k3 = k * 3, k4 = k * 4;
    const c = +sp[k4], s = +sp[k4 + 1], tx = +sp[k4 + 2], ty = +sp[k4 + 3];
    const kz = Math.sqrt(c * c + s * s) || 1;
    const ix = k % nxs, iy = (k - ix) / nxs;
    const ox0 = X0 + (ix + 0.5) * cs + (po ? +po[k * 2] : 0), oy0 = Y0 + (iy + 0.5) * cs + (po ? +po[k * 2 + 1] : 0);
    let z0 = zMin ? +zMin[k] : NaN, z1 = zMax ? +zMax[k] : NaN;
    if (!(z1 >= z0) || !(z0 > -1e6) || !(z1 < 1e6)) { z0 = -20; z1 = 30; }
    const bvx = +sm[k4 + 1], bvy = +sm[k4 + 2], bvz = +sm[k4 + 3], t0 = +sm[k4];
    let ex = kop ? +kop[k3] : 0, ey = kop ? +kop[k3 + 1] : 0;
    let e = Math.sqrt(ex * ex + ey * ey);
    let liczba = 0;
    if (pr === BRON) {
      const px = ped ? +ped[k3] : 0, py = ped ? +ped[k3 + 1] : 0, pz = ped ? +ped[k3 + 2] : 0;
      const p = Math.sqrt(px * px + py * py + pz * pz);
      if (p > 1) { ex = px / p; ey = py / p; e = Math.min(p, N.bronPedMax); } else { ex = 0; ey = 0; e = N.bronBezPedu; }
      liczba = N.bronNa | 0;
    } else if (pr === ROZDARCIE) {
      if (e > 1e-6) { ex /= e; ey /= e; }
      liczba = Math.max(1, Math.min(N.rozdarcieMax, Math.round(e / N.rozdarcieNa))) | 0;
    } else {
      if (e > 1e-6) { ex /= e; ey /= e; } else { ex = 1; ey = 0; }
      liczba = Math.max(N.zgniotMin, Math.min(N.zgniotMax, Math.round(e / N.zgniotNa))) | 0;
    }
    for (let q = 0; q < liczba && ile < naKrok; q++) {
      for (let r = 0; r < LOSOWAN; r++) {
        x = (x + 0x6D2B79F5) | 0;
        let t = Math.imul(x ^ (x >>> 15), x | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        R[r] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      }
      // miejsce: losowo w komórce (układ okrętu) i po wysokości geometrii nad nią
      const ox = ox0 + (R[2] - 0.5) * cs, oy = oy0 + (R[3] - 0.5) * cs;
      // kierunek z kuli (równomiernie) + przewaga rodzaju
      const u = R[4] * 2 - 1, a = R[5] * Math.PI * 2, rr = Math.sqrt(Math.max(0, 1 - u * u));
      let dx = rr * Math.cos(a), dy = rr * Math.sin(a), dz = u, v = 0;
      if (pr === BRON) {
        dx += ex * 0.8; dy += ey * 0.8;
        v = N.bronV0 + (N.bronV1 - N.bronV0) * R[6] + e * N.bronK * R[7];
      } else if (pr === ROZDARCIE) {
        dz += (R[8] < 0.5 ? -0.6 : 0.6);
        v = 40 + e * (0.2 + 0.4 * R[9]);
      } else {
        // snop wzdłuż linii styku (styczna ⊥ kierunek wciskania), w górę i w dół, trochę wstecz
        const zn = R[10] < 0.5 ? -1 : 1, st2 = 0.6 + 0.6 * R[11];
        const pion = (R[12] * 2 - 1) * N.zgniotPion, wst = N.zgniotWstecz * (0.3 + 0.7 * R[13]);
        dx = dx * 0.35 - ey * zn * st2 - ex * wst; dy = dy * 0.35 + ex * zn * st2 - ey * wst; dz = dz * 0.35 + pion;
        v = N.zgniotV0 + e * (N.zgniotK0 + (N.zgniotK1 - N.zgniotK0) * R[14]);
      }
      const dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      v /= dl;
      const uz = R[15];
      const o = glowa * ISKRA_FLOAT;
      D[o] = c * ox - s * oy + tx; D[o + 1] = s * ox + c * oy + ty; D[o + 2] = (z0 + (z1 - z0) * R[16]) * kz; D[o + 3] = t0;
      D[o + 4] = bvx + dx * v; D[o + 5] = bvy + dy * v; D[o + 6] = bvz + dz * v;
      D[o + 7] = N.zycieMin + (N.zycieMax - N.zycieMin) * uz * uz;
      D[o + 8] = R[17]; D[o + 9] = 0.7 + 0.7 * R[18]; D[o + 10] = N.temperatura * (0.8 + 0.45 * R[19]); D[o + 11] = 0;
      glowa = glowa + 1 === max ? 0 : glowa + 1;
      ile++;
    }
  }
  pula._s[0] = x;
  if (ile > 0) {
    if (pula.zapisane === 0) pula.od = start;
    pula.zapisane += ile;
    pula.glowa = glowa;
    if (pula.zapisane >= max || start + ile >= max) pula.uzyte = max;
    else if (start + ile > pula.uzyte) pula.uzyte = start + ile;
    pula.licz.emitowane += ile;
  }
  return ile;
}

/**
 * EMISJA ZE ZMIAN STOPNIA ZNISZCZENIA (`fizyka/rany.js`; przyczyna — BROŃ): komórki, którym stopień wzrósł od
 * poprzedniego `stan()` (`st.noweRany`, `ranyStare`, `stopien`) — snop z wierzchu komórki (stopień 1: zerwany pancerz,
 * przy pokładzie) albo z jej wnętrza (stopień 2: wypalone systemy), w górę i na boki, z prędkością komórki w chwili zmiany
 * (`ranaV` — ruch ciała + wyrzut płyt). Liczba: `ranyNa` na każdy przekroczony stopień. Bez alokacji. Zwraca liczbę iskier.
 */
export function iskryZRan(pula, st, zMin, zMax, N = NASTAWY_ISKIER) {
  const n = st.liczbaNowychRan | 0;
  if (n <= 0 || !st.stopien) return 0;
  pula.licz.wywolania++;
  const S = st.stopien, Sp = st.ranyStare, T = st.tStopnia, P = st.ranaPoza, V = st.ranaV;
  const cs = +st.cs, nxs = st.nx | 0, X0 = +st.X0, Y0 = +st.Y0, naKrok = N.naKrok | 0;
  const D = pula.dane, max = pula.max | 0, R = pula._r;
  let x = pula._s[0] | 0;
  let ile = 0, glowa = pula.glowa | 0;
  const start = glowa;
  for (let j = 0; j < n && ile < naKrok; j++) {
    const k = st.noweRany[j] | 0, k4 = k * 4;
    const s0 = Sp[j] | 0, s1 = S[k] | 0;
    if (s1 <= s0) continue;
    const c = +P[k4], s = +P[k4 + 1], tx = +P[k4 + 2], ty = +P[k4 + 3];
    const kz = Math.sqrt(c * c + s * s) || 1;
    const ix = k % nxs, iy = (k - ix) / nxs;
    const ox0 = X0 + (ix + 0.5) * cs, oy0 = Y0 + (iy + 0.5) * cs;
    let z0 = zMin ? +zMin[k] : NaN, z1 = zMax ? +zMax[k] : NaN;
    if (!(z1 >= z0) || !(z0 > -1e6) || !(z1 < 1e6)) { z0 = -20; z1 = 30; }
    // stopień 1 — wierzch komórki (górne 15% wysokości), 2 — wnętrze (środek wysokości)
    const zLo = s1 >= 2 ? z0 + (z1 - z0) * 0.35 : z0 + (z1 - z0) * 0.85, zHi = s1 >= 2 ? z0 + (z1 - z0) * 0.8 : z1;
    const bvx = +V[k * 3], bvy = +V[k * 3 + 1], bvz = +V[k * 3 + 2] * 0.4, t0 = +T[k];
    const liczba = Math.max(1, Math.round((s1 - s0) * N.ranyNa)) | 0;
    for (let q = 0; q < liczba && ile < naKrok; q++) {
      for (let r = 0; r < LOSOWAN; r++) {
        x = (x + 0x6D2B79F5) | 0;
        let t = Math.imul(x ^ (x >>> 15), x | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        R[r] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      }
      const ox = ox0 + (R[2] - 0.5) * cs, oy = oy0 + (R[3] - 0.5) * cs;
      // kierunek z półkuli górnej (snop z rany w górę i na boki)
      const u = 0.15 + 0.85 * R[4], a = R[5] * Math.PI * 2, rr = Math.sqrt(Math.max(0, 1 - u * u));
      const dx = rr * Math.cos(a), dy = rr * Math.sin(a), dz = u;
      const v = N.ranyV0 + (N.ranyV1 - N.ranyV0) * R[6];
      const uz = R[15];
      const o = glowa * ISKRA_FLOAT;
      D[o] = c * ox - s * oy + tx; D[o + 1] = s * ox + c * oy + ty; D[o + 2] = (zLo + (zHi - zLo) * R[16]) * kz; D[o + 3] = t0;
      D[o + 4] = bvx + dx * v; D[o + 5] = bvy + dy * v; D[o + 6] = bvz + dz * v;
      D[o + 7] = N.zycieMin + (N.zycieMax - N.zycieMin) * uz * uz;
      D[o + 8] = R[17]; D[o + 9] = 0.7 + 0.7 * R[18]; D[o + 10] = N.temperatura * (0.8 + 0.45 * R[19]); D[o + 11] = 0;
      glowa = glowa + 1 === max ? 0 : glowa + 1;
      ile++;
    }
  }
  pula._s[0] = x;
  if (ile > 0) {
    if (pula.zapisane === 0) pula.od = start;
    pula.zapisane += ile;
    pula.glowa = glowa;
    if (pula.zapisane >= max || start + ile >= max) pula.uzyte = max;
    else if (start + ile > pula.uzyte) pula.uzyte = start + ile;
    pula.licz.emitowane += ile;
  }
  return ile;
}

/**
 * EMISJA ZE ZGNIOTU BEZ ŚMIERCI (zginanie i gniecenie w styku — np. styk „banan”, w którym kadłub się fałduje, a komórki
 * nie giną): komórki, których WGNIECENIE zmienia się względem sąsiada (prawy i górny, to samo ciało) szybciej niż
 * `odksztProg` j/s — lokalne ściskanie / rozrywanie metalu, nie zginanie całego kadłuba (to przesuwa sąsiadów razem).
 * Liczba z nadwyżki prędkości odkształcenia, snop wzdłuż linii zgniotu (styczna do różnicy wgnieceń), w górę i w dół;
 * prędkość bazowa = ruch ciała w punkcie. `prev` (Float32Array 2·N) — wgniecenia z poprzedniego wywołania (pisane tu);
 * pierwsze wywołanie po `prev.fill(NaN)` tylko zapamiętuje. `t0` — chwila emisji w zegarze obrazu, `dt` — krok [s].
 */
export function iskryZeZgniotu(pula, st, prev, zMin, zMax, t0, dt, N = NASTAWY_ISKIER) {
  const prz = st.przesun, cialo = st.cialo, nxs = st.nx | 0, nys = st.ny | 0, NK = nxs * nys;
  if (!(prev[0] === prev[0])) { for (let i = 0; i < NK * 2; i++) prev[i] = prz[i]; return 0; }
  const cs = +st.cs, X0 = +st.X0, Y0 = +st.Y0, prog = N.odksztProg, naKrok = N.odksztNaKrok | 0, idt = 1 / Math.max(dt, 1e-4);
  const D = pula.dane, max = pula.max | 0, R = pula._r;
  let x = pula._s[0] | 0;
  let ile = 0, glowa = pula.glowa | 0;
  const start = glowa;
  for (let k = 0; k < NK && ile < naKrok; k++) {
    const nr = cialo[k] | 0;
    if (nr < 0) continue;
    const ix = k % nxs, iy = (k - ix) / nxs;
    const dkx = +prz[k * 2] - +prev[k * 2], dky = +prz[k * 2 + 1] - +prev[k * 2 + 1];
    // największa różnica przyrostów wgnieceń z sąsiadem (prawy, górny) tego samego ciała
    let ex = 0, ey = 0, e2 = 0;
    if (ix + 1 < nxs && (cialo[k + 1] | 0) === nr) {
      const ax = dkx - (+prz[(k + 1) * 2] - +prev[(k + 1) * 2]), ay = dky - (+prz[(k + 1) * 2 + 1] - +prev[(k + 1) * 2 + 1]);
      const a2 = ax * ax + ay * ay;
      if (a2 > e2) { e2 = a2; ex = ax; ey = ay; }
    }
    if (iy + 1 < nys && (cialo[k + nxs] | 0) === nr) {
      const ax = dkx - (+prz[(k + nxs) * 2] - +prev[(k + nxs) * 2]), ay = dky - (+prz[(k + nxs) * 2 + 1] - +prev[(k + nxs) * 2 + 1]);
      const a2 = ax * ax + ay * ay;
      if (a2 > e2) { e2 = a2; ex = ax; ey = ay; }
    }
    const e = Math.sqrt(e2) * idt;
    if (!(e > prog)) continue;
    ex /= Math.sqrt(e2); ey /= Math.sqrt(e2);
    // liczba: nadwyżka / odksztNa, część ułamkowa losowo
    x = (x + 0x6D2B79F5) | 0;
    let t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const u0 = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    const liczba = Math.min(N.odksztMax, Math.floor((e - prog) / N.odksztNa + u0)) | 0;
    if (liczba <= 0) continue;
    const B = st.ciala[nr];
    const c = +B.c, s = +B.s, tx = +B.tx, ty = +B.ty;
    const kz = Math.sqrt(c * c + s * s) || 1;
    // kierunek zgniotu w świecie (osie okrętu → świat)
    const wx = (c * ex - s * ey) / kz, wy = (s * ex + c * ey) / kz;
    let z0 = zMin ? +zMin[k] : NaN, z1 = zMax ? +zMax[k] : NaN;
    if (!(z1 >= z0) || !(z0 > -1e6) || !(z1 < 1e6)) { z0 = -20; z1 = 30; }
    for (let q = 0; q < liczba && ile < naKrok; q++) {
      for (let r = 0; r < LOSOWAN; r++) {
        x = (x + 0x6D2B79F5) | 0;
        let t2 = Math.imul(x ^ (x >>> 15), x | 1);
        t2 ^= t2 + Math.imul(t2 ^ (t2 >>> 7), t2 | 61);
        R[r] = ((t2 ^ (t2 >>> 14)) >>> 0) / 4294967296;
      }
      // miejsce: między komórką a sąsiadem (szew zgniotu), po wysokości geometrii
      const ox = X0 + (ix + 0.5 + R[0]) * cs + +prz[k * 2], oy = Y0 + (iy + 0.5 + (R[1] - 0.5)) * cs + +prz[k * 2 + 1];
      const X = c * ox - s * oy + tx, Y = s * ox + c * oy + ty;
      const u = R[4] * 2 - 1, a = R[5] * Math.PI * 2, rr = Math.sqrt(Math.max(0, 1 - u * u));
      const zn = R[10] < 0.5 ? -1 : 1, st2 = 0.6 + 0.6 * R[11];
      const pion = (R[12] * 2 - 1) * N.zgniotPion;
      let dx = rr * Math.cos(a) * 0.35 - wy * zn * st2, dy = rr * Math.sin(a) * 0.35 + wx * zn * st2, dz = u * 0.35 + pion;
      const dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const v = (N.zgniotV0 + e * N.odksztK * (0.4 + 0.8 * R[14])) / dl;
      // ruch ciała w punkcie (v + ω × r)
      const bvx = +B.vx - +B.w * (Y - +B.y), bvy = +B.vy + +B.w * (X - +B.x);
      const uz = R[15];
      const o = glowa * ISKRA_FLOAT;
      D[o] = X; D[o + 1] = Y; D[o + 2] = (z0 + (z1 - z0) * R[16]) * kz; D[o + 3] = t0;
      D[o + 4] = bvx + dx * v; D[o + 5] = bvy + dy * v; D[o + 6] = dz * v;
      D[o + 7] = N.zycieMin + (N.zycieMax - N.zycieMin) * uz * uz * 0.8;
      D[o + 8] = R[17]; D[o + 9] = 0.6 + 0.6 * R[18]; D[o + 10] = N.temperatura * (0.7 + 0.4 * R[19]); D[o + 11] = 0;
      glowa = glowa + 1 === max ? 0 : glowa + 1;
      ile++;
    }
  }
  for (let i = 0; i < NK * 2; i++) prev[i] = prz[i];
  pula._s[0] = x;
  if (ile > 0) {
    if (pula.zapisane === 0) pula.od = start;
    pula.zapisane += ile;
    pula.glowa = glowa;
    if (pula.zapisane >= max || start + ile >= max) pula.uzyte = max;
    else if (start + ile > pula.uzyte) pula.uzyte = start + ile;
    pula.licz.emitowane += ile;
  }
  return ile;
}

/**
 * OBRAZ ISKIER: siatka (kwad × instancje z pierścienia), materiał TSL budowany RAZ. `grupa` — rodzic (grupa okrętu:
 * obrót kursu kadru); `ustawRame(rama)` — przesunięcie świata dema do ramy obrazu; `aktualizuj(czas)` — zegar obrazu
 * i wysyłka zmienionych zakresów (przed rysunkiem klatki).
 */
export class IskryObraz {
  constructor({ max = NASTAWY_ISKIER.max, nastawy = NASTAWY_ISKIER, ziarno } = {}) {
    this.N = nastawy;
    this.pula = new PulaIskier(max, ziarno);
    const buf = new THREE.InstancedInterleavedBuffer(this.pula.dane, ISKRA_FLOAT, 1);
    // zakresy wysyłki: dwa stałe obiekty, czyszczenie zakresów po wysyłce wyłączone (lista ustawiana przed każdą)
    this._r0 = { start: 0, count: 0 }; this._r1 = { start: 0, count: 0 };
    buf.clearUpdateRanges = () => {};
    this.bufor = buf;
    this._z = [0, 0, 0, 0];
    this.uCzas = uniform(0);
    this.uSmuga = uniform(nastawy.smuga);
    this.uSzer = uniform(nastawy.szerokosc);
    this.uJasnosc = uniform(nastawy.jasnosc);
    const geo = new THREE.InstancedBufferGeometry();
    // kwad: x — wzdłuż smugi (0 ogon … 1 głowa), y — w poprzek (−1…1)
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.instanceCount = 1;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    this.material = utworzMaterialIskier(buf, this.uCzas, this.uSmuga, this.uSzer, this.uJasnosc);
    const m = new THREE.Mesh(geo, this.material);
    m.name = 'iskry';
    m.frustumCulled = false;
    m.castShadow = false; m.receiveShadow = false;
    m.renderOrder = 10;
    this.siatka = m;
  }
  /** Przesunięcie i obrót ramy obrazu (świat dema → rama: c, s, tx, ty). */
  ustawRame(r) {
    this.siatka.position.set(r.tx, r.ty, 0);
    this.siatka.rotation.z = Math.atan2(r.s, r.c);
  }
  /** Zegar obrazu i wysyłka slotów zapisanych od poprzedniej klatki (najwyżej dwa zakresy, bez alokacji). */
  aktualizuj(czas) {
    this.uCzas.value = czas;
    const p = this.pula, z = this._z;
    const n = p.zakresy(z);
    this.siatka.geometry.instanceCount = Math.max(1, p.uzyte);
    if (n === 0) return;
    const R = this.bufor.updateRanges, F = ISKRA_FLOAT;
    R.length = 0;
    this._r0.start = z[0] * F; this._r0.count = z[1] * F; R.push(this._r0);
    if (n > 1) { this._r1.start = z[2] * F; this._r1.count = z[3] * F; R.push(this._r1); }
    this.bufor.needsUpdate = true;
  }
  wyczysc() { this.pula.wyczysc(); }
  zwolnij() {
    this.siatka.parent?.remove(this.siatka);
    this.siatka.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Materiał iskier (graf raz): wierzchołek liczy głowę p0 + v·wiek i ogon p0 + v·(wiek − smuga), rzutuje oba na ekran
 * (macierz model-widok three — w double na CPU) i rozpina kwad w px wzdłuż smugi; iskra martwa albo jeszcze nie urodzona —
 * wierzchołek poza bryłą obcinania. Fragment: barwa żaru z temperatury (T start × (1 − wiek/życie)²), miękki profil
 * w poprzek, jaśniejsza głowa, gaśnięcie pod koniec życia. Wyjście z clampem (bez NaN w HDR).
 */
export function utworzMaterialIskier(buf, uCzas, uSmuga, uSzer, uJasnosc) {
  const A = instancedBufferAttribute(buf, 'vec4', ISKRA_FLOAT, 0);
  const B = instancedBufferAttribute(buf, 'vec4', ISKRA_FLOAT, 4);
  const C = instancedBufferAttribute(buf, 'vec4', ISKRA_FLOAT, 8);
  const vUV = varyingProperty('vec2', 'v_iskraUV');
  const vT = varyingProperty('vec2', 'v_iskraT');      // (temperatura, gaśnięcie)
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'statki3d/iskry';
  m.lights = false;
  m.fog = false;
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = true;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  blendAddytywnePremul(m);
  m.vertexNode = Fn(() => {
    const a = vec4(A).toVar(), b = vec4(B).toVar(), c = vec4(C).toVar();
    const wiek = float(uCzas.sub(a.w)).toVar();
    const zycie = float(max(b.w, 1e-3)).toVar();
    const zyje = float(step(0.0, wiek).mul(step(wiek, zycie))).toVar();
    const tw = float(clamp(wiek, 0.0, zycie)).toVar();
    const glowa = vec3(a.xyz.add(b.xyz.mul(tw))).toVar();
    const ogon = vec3(a.xyz.add(b.xyz.mul(max(tw.sub(uSmuga), 0.0)))).toVar();
    const cg = vec4(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(glowa, 1.0)))).toVar();
    const co = vec4(cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(ogon, 1.0)))).toVar();
    const pol = vec2(screenSize.mul(0.5)).toVar();
    const wg = float(max(abs(cg.w), 1e-6)).toVar(), wo = float(max(abs(co.w), 1e-6)).toVar();
    const pg = vec2(cg.xy.div(wg).mul(pol)).toVar(), po = vec2(co.xy.div(wo).mul(pol)).toVar();
    const d = vec2(pg.sub(po)).toVar();
    const L = float(length(d)).toVar();
    const jest = float(step(0.01, L)).toVar();
    const kier = vec2(mix(vec2(1.0, 0.0), d.div(max(L, 0.01)), jest)).toVar();
    const prost = vec2(kier.y.negate(), kier.x).toVar();
    const w = float(uSzer.mul(c.y)).toVar();
    const wzdluz = float(positionGeometry.x).toVar(), wpoprz = float(positionGeometry.y).toVar();
    const p = vec2(mix(po.sub(kier.mul(w)), pg.add(kier.mul(w)), wzdluz).add(prost.mul(w.mul(wpoprz)))).toVar();
    const zc = float(mix(co.z.div(wo), cg.z.div(wg), wzdluz)).toVar();
    const klip = vec4(p.div(max(pol, vec2(1.0))), zc, 1.0).toVar();
    const tt = float(tw.div(zycie)).toVar();
    const jeszcze = float(tt.oneMinus()).toVar();
    vUV.assign(vec2(wzdluz, wpoprz));
    vT.assign(vec2(c.z.mul(jeszcze).mul(jeszcze), float(1.0).sub(smoothstep(0.72, 1.0, tt)).mul(zyje)));
    return mix(vec4(2.0, 2.0, 2.0, 1.0), klip, zyje);
  })();
  m.colorNode = Fn(() => {
    const poprz = float(float(1.0).sub(vUV.y.mul(vUV.y))).toVar();
    const glow = float(mix(0.35, 1.0, clamp(vUV.x, 0.0, 1.0))).toVar();
    const k = float(clamp(poprz.mul(glow).mul(vT.y).mul(uJasnosc), 0.0, 4.0)).toVar();
    return vec4(clamp(barwaZaru(vT.x).mul(k), vec3(0.0), vec3(60.0)), 1.0);
  })();
  return m;
}
