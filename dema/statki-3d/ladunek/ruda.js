// Generator statków 3D — ŁADUNEK RUDY we frachtowcu (moduł czysty: bez three, bez DOM; działa w Node).
//
// Frachtowiec (S / M / L) w trybie pary wiezie rudę w kontenerach (obiekty „kontener-…” modelu, pudła z adaptera GLB —
// `obraz/modelGlbDane.js`, `pudlaKontenerow` → `dane.raport.ladownie`; kontener 55 × 33 × 28 j.). Rudę i ziarno bierzemy z „fizycznej rudy” huty
// (`dema/ring-dzielnice/huta/ruda/rudy.js` — tabela pięciu rud, masa ziarna 1/128 t, komórka kraty 6 × 6 × 5,1 j., bajt
// cech ziarna: odcień, krój, skala, żyłka) — plików huty demo nie zmienia.
//
// ZAPAS: ruda w całym kontenerze jest zapasem KOMÓRKI siatki okrętu (bez ciał i bez rysowania — kontenery są zamknięte):
// ziarna na komórkę = objętość części kontenerów nad komórką × `WYPELNIENIE` / objętość komórki kraty (183,6 j³),
// wysokość ładunku nad komórką — zakres z kontenerów. Frachtowiec M: 22 kontenery, ok. 5,3 tys. ziaren (41 t).
// BUDZENIE (po każdym `stan()` ciała — `aktualizuj`):
//  - komórka z ładunkiem GINIE (zgniot, broń, rozdarcie, drobnica odłamu): kontener jest rozerwany — cały jej zapas
//    wysypuje się przez kilka kroków (`naKrok` ziaren na komórkę na krok): ziarno startuje w miejscu komórki w chwili
//    śmierci (poza i czas śmierci z `StanCiala` — ten sam zegar obrazu co kawałki złomu), lecąc z prędkością ginącej
//    komórki + rozrzut 3D (`rozrzut`: wyrzut z energii zderzenia, mocny pion — ziarna wychodzą nad i pod kadłub);
//    kolejne porcje tej samej komórki startują tam, gdzie leciałby jej środek (miejsce śmierci + v · t) — struga;
//  - komórka z ładunkiem przy RANIE (żywa, sąsiad zginął) — kontener rozdarty z boku: `udzialBrzegu` jej zapasu wysypuje
//    się raz, z ruchem jej ciała w tym punkcie (poza obrazu ciała, v + ω × r) i mniejszym rozrzutem;
//  - ODŁAM (komórka przeszła do innego ciała, a obok zginęła komórka) — jak rana.
// LOT (`PulaZiaren`): ziarno w próżni — p(t) = p0 + v (t − t0), obrót ω (t − t0) po orientacji startowej o (oś × kąt);
// tor liczy shader (`ladunek/obraz.js`), procesor dotyka ziarna tylko przy narodzinach, odbiciu i usunięciu. Odbicia od
// żywych kadłubów (`odbijZiarna`, test raz na krok — ten sam kadłub co kawałki złomu: `fizyka/odbicia.js`, `kadlubPod`):
// przepisanie wiersza w chwili odbicia (p0 = miejsce, t0 = chwila, v po odbiciu, o = bieżąca orientacja) — ciągłe w
// położeniu i orientacji. Bez zderzeń ziarno–ziarno (koszt; ziarna rozlatują się).
// PYŁ: każdy wysyp (rozerwanie, struga, rana, brzeg odłamu) zgłasza zdarzenie do `pyl` (`ladunek/pyl.js`) — kłąb w barwie
// rudy z miejsca i ruchu wysypu.
// BUDŻET: pula `max` wierszy; gdy brakuje wolnych, `budzet(czas, wKadrze)` usuwa najstarsze ziarna POZA KADREM (najpierw
// starsze niż 6 s, potem 2 s, potem dowolne poza kadrem); przy pełnej puli w kadrze nowe ziarna przepadają (liczone jako
// usunięte). BILANS: zapas + lecące + usunięte = stan początkowy (`bilans()` — test i hak strony).
// Losowość: hasz komórki i porcji (bez Math.random — fizyka dema bywa z ziarnem). Bez alokacji w kroku.
import { GRAIN, GRAIN_DRAW_R, TRAIT_BIG, TRAIT_SCALES, oreOf, traitFromHash } from '../../ring-dzielnice/huta/ruda/rudy.js';
import { kadlubPod, odbijPredkosc, przygotujKadlub } from '../fizyka/odbicia.js';

/** Floatów na ziarno w buforze (4 × vec4): (p0, t0), (v, cechy), (ω — oś × tempo, 0), (o — oś × kąt orientacji, żywe). */
export const ZIARNO_FLOAT = 16;
/** Objętość komórki kraty rudy [j³] (huta: 6 × 6 × 5,1). */
export const OBJ_ZIARNA = GRAIN.cell * GRAIN.cell * GRAIN.layer;

/** Nastawy ładunku i lotu ziaren (jednostki: j., s, j/s, rad/s). */
export const NASTAWY_RUDY = Object.freeze({
  wypelnienie: 0.85,     // część objętości kontenera zajęta rudą
  max: 16384,            // ziaren w locie (pula; ponad — budżet)
  rezerwa: 512,          // wolnych wierszy, poniżej których `budzet` usuwa najstarsze poza kadrem
  naKrok: 14,            // ziaren na rozerwaną komórkę na krok (struga z rozdartego kontenera)
  naKrokMax: 1500,       // najwięcej nowych ziaren na krok (wszystkie komórki; więcej — najdłuższy krok rośnie ponad 3 ms)
  udzialBrzegu: 0.6,     // część zapasu komórki przy ranie / na brzegu odłamu, która się wysypuje
  // rozrzut: wyrzut = v0 + energia · k (energia = prędkość zderzenia / wciskania), kierunek z kuli z przewagą pionu
  v0: 30, k0: 0.08, k1: 0.3, vMax: 260,
  pion: 0.65,            // najmniejszy udział pionu w kierunku wyrzutu
  brzegK: 0.45,          // mnożnik wyrzutu ziaren z rany / brzegu odłamu (sypią się, nie wybuchają)
  obrotMin: 1.2, obrotMax: 7,   // rad/s — koziołkowanie (małe szybciej)
  energiaMin: 120,       // j/s — energia rozdarcia bez wciskania (okruchy, broń bez zapisu)
  // odbicia ziaren (te same prawa co kawałki złomu: `fizyka/odbicia.js`)
  zapasOdbicia: 4,       // j. — zapas punktu ziarna w teście kadłuba (≈ promień bryłki w rysunku)
  obrotZostaje: 0.5,
  // budżet: wiek progowy [s] kolejnych przebiegów usuwania poza kadrem
  wiek1: 6, wiek2: 2,
  odlotMax: 9000,        // j. od środka kadru — dalej ziarno znika bez względu na budżet (przy przeglądzie)
});

// hasz → 30 bitów (mieści się w małej liczbie całkowitej V8 — bez pakowania na stercie w gorących wywołaniach)
function hasz(k, s) {
  let h = (k * 374761393 + s * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) & 0x3fffffff;
}
const h01 = (k, s) => hasz(k, s) / 1073741824;

/**
 * Zapas ładunku na komórkę siatki z pudeł kontenerów: { zapas: Uint16Array(N), zLo, zHi: Float32Array(N), start }.
 * `siatka` — { nx, ny, cs, X0, Y0 } (układ okrętu, skala 1), `ladownie` — [{ min: [x, y, z], max: [x, y, z] }],
 * `szablon` — komórki okrętu (bez — wszystkie).
 */
export function zapasZKontenerow(siatka, ladownie, szablon = null, wypelnienie = NASTAWY_RUDY.wypelnienie) {
  const { nx, ny, cs, X0, Y0 } = siatka, N = nx * ny;
  const obj = new Float64Array(N), zLo = new Float32Array(N).fill(Infinity), zHi = new Float32Array(N).fill(-Infinity);
  for (const b of ladownie || []) {
    const ix0 = Math.max(0, Math.floor((b.min[0] - X0) / cs)), ix1 = Math.min(nx - 1, Math.floor((b.max[0] - X0) / cs));
    const iy0 = Math.max(0, Math.floor((b.min[1] - Y0) / cs)), iy1 = Math.min(ny - 1, Math.floor((b.max[1] - Y0) / cs));
    const h = Math.max(0, b.max[2] - b.min[2]);
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      const x0 = X0 + ix * cs, y0 = Y0 + iy * cs;
      const ox = Math.min(x0 + cs, b.max[0]) - Math.max(x0, b.min[0]), oy = Math.min(y0 + cs, b.max[1]) - Math.max(y0, b.min[1]);
      if (!(ox > 0 && oy > 0)) continue;
      const k = ix + iy * nx;
      obj[k] += ox * oy * h;
      if (b.min[2] < zLo[k]) zLo[k] = b.min[2];
      if (b.max[2] > zHi[k]) zHi[k] = b.max[2];
    }
  }
  const zapas = new Uint16Array(N);
  let start = 0;
  for (let k = 0; k < N; k++) {
    if (szablon && !szablon[k]) continue;
    const n = Math.min(65535, Math.floor((obj[k] * wypelnienie) / OBJ_ZIARNA));
    zapas[k] = n; start += n;
  }
  return { zapas, zLo, zHi, start };
}

/**
 * PULA ZIAREN W LOCIE (wspólna dla okrętów sceny): bufor `dane` (Float32Array, `ZIARNO_FLOAT` na ziarno — ten sam bufor
 * czyta shader), wolne wiersze szukane kursorem od ostatnio zajętego, zakres zmienionych wierszy do wysyłki, liczniki.
 */
export class PulaZiaren {
  constructor(max = NASTAWY_RUDY.max, nastawy = NASTAWY_RUDY) {
    this.max = max;
    this.n = nastawy;
    this.dane = new Float32Array(max * ZIARNO_FLOAT);
    this.uzyte = 0;            // najwyższy zajęty wiersz + 1 (liczba instancji rysunku)
    this.zywe = 0;             // ziarna w locie
    this._kursor = 0;
    this.zm0 = Infinity; this.zm1 = -1;            // zakres wierszy do wysyłki
    this.wersja = 0;
    this.licz = { narodzone: 0, odbicia: 0, usuniete: 0, przepadle: 0, budzet: 0, testy: 0, wKadlubie: 0, odbiciaMs: 0, odbiciaMsMax: 0, odbiciaKroki: 0 };
    this._P = [0, 0, 0, 0]; this._v = [0, 0, 0]; this._t = [0, 0, 0]; this._nn = [0, 0, 0];
    /** Wejście `dodajWej` (bez liczb zmiennoprzecinkowych w argumentach gorącej ścieżki). */
    this.wej = new Float64Array(8);
    this._R = new Float64Array(9); this._Q = new Float64Array(9); this._o = [0, 0, 0];
  }
  wyczysc() {
    this.dane.fill(0);
    this.uzyte = 0; this.zywe = 0; this._kursor = 0;
    this.licz.narodzone = 0; this.licz.usuniete = 0; this.licz.przepadle = 0; this.licz.budzet = 0; this.licz.odbicia = 0;
    this.zm0 = 0; this.zm1 = this.max - 1; this.wersja++;
  }
  _zm(i) { if (i < this.zm0) this.zm0 = i; if (i > this.zm1) this.zm1 = i; }
  /** Wolny wiersz (kursor od ostatniego zajętego) albo −1 (pełna). */
  _wolny() {
    const D = this.dane, M = this.max;
    if (this.zywe >= M) return -1;
    for (let j = 0; j < M; j++) {
      const i = (this._kursor + j) % M;
      if (D[i * ZIARNO_FLOAT + 15] === 0) { this._kursor = (i + 1) % M; return i; }
    }
    return -1;
  }
  /** Nowe ziarno: miejsce, prędkość (świat dema), chwila, cechy, obrót i orientacja z haszu `h`. Zwraca wiersz albo −1. */
  dodaj(x, y, z, t0, vx, vy, vz, cechy, h, obrotK = 1) {
    const W = this.wej;
    W[0] = x; W[1] = y; W[2] = z; W[3] = t0; W[4] = vx; W[5] = vy; W[6] = vz; W[7] = obrotK;
    return this.dodajWej(cechy, h);
  }
  /**
   * To samo z wejściem w `this.wej` (Float64Array: x, y, z, t0, vx, vy, vz, mnożnik obrotu) — gorąca ścieżka bez liczb
   * zmiennoprzecinkowych w argumentach (V8 pakuje je na stercie). `cechy` i `h` — małe liczby całkowite.
   */
  dodajWej(cechy, h) {
    const i = this._wolny();
    if (i < 0) { this.licz.przepadle++; return -1; }
    const D = this.dane, o = i * ZIARNO_FLOAT, n = this.n, W = this.wej, obrotK = W[7];
    D[o] = W[0]; D[o + 1] = W[1]; D[o + 2] = W[2]; D[o + 3] = W[3];
    D[o + 4] = W[4]; D[o + 5] = W[5]; D[o + 6] = W[6]; D[o + 7] = cechy;
    // obrót: oś z kuli, tempo obrotMin…obrotMax (× obrotK — małe ziarna szybciej)
    const u = ((h & 0x7fff) / 32768) * 2 - 1, a = (((h >>> 15) & 0x7fff) / 32768) * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - u * u));
    const w = (n.obrotMin + (n.obrotMax - n.obrotMin) * h01(h, 3)) * obrotK;
    D[o + 8] = r * Math.cos(a) * w; D[o + 9] = r * Math.sin(a) * w; D[o + 10] = u * w; D[o + 11] = 0;
    // orientacja startowa: oś × kąt (0…π)
    const u2 = h01(h, 5) * 2 - 1, a2 = h01(h, 7) * Math.PI * 2, r2 = Math.sqrt(Math.max(0, 1 - u2 * u2)), k2 = h01(h, 11) * Math.PI;
    D[o + 12] = r2 * Math.cos(a2) * k2; D[o + 13] = r2 * Math.sin(a2) * k2; D[o + 14] = u2 * k2; D[o + 15] = 1;
    if (i + 1 > this.uzyte) this.uzyte = i + 1;
    this.zywe++; this.licz.narodzone++;
    this._zm(i);
    return i;
  }
  /** Usuwa ziarno i (liczone jako usunięte). */
  usun(i) {
    const D = this.dane, o = i * ZIARNO_FLOAT;
    if (D[o + 15] === 0) return;
    D[o + 15] = 0;
    this.zywe--; this.licz.usuniete++;
    this._zm(i);
  }
  /** Środek ziarna i w chwili t → out [x, y, z]. */
  pozycja(i, t, out) {
    const D = this.dane, o = i * ZIARNO_FLOAT, dt = Math.max(0, t - D[o + 3]);
    out[0] = D[o] + D[o + 4] * dt; out[1] = D[o + 1] + D[o + 5] * dt; out[2] = D[o + 2] + D[o + 6] * dt;
    return out;
  }
  /** Zakres wierszy do wysyłki (od poprzedniego wołania) → [start, ile] albo null; zeruje zakres. */
  zakres(out) {
    if (this.zm1 < this.zm0) return null;
    out[0] = this.zm0; out[1] = this.zm1 - this.zm0 + 1;
    this.zm0 = Infinity; this.zm1 = -1;
    return out;
  }

  /**
   * BUDŻET: gdy wolnych wierszy jest mniej niż `rezerwa`, usuwa najstarsze ziarna poza kadrem (`wKadrze(x, y, z, r)`)
   * — przebiegi po wieku (`wiek1`, `wiek2`, dowolny) aż do rezerwy; zawsze usuwa ziarna dalej niż `odlotMax` od
   * `srodek` ([x, y], świat dema; null — bez tego). Zwraca liczbę usuniętych.
   */
  budzet(czas, wKadrze, srodek = null) {
    const n = this.n, D = this.dane, P = this._P;
    let us = 0;
    if (srodek && this.zywe > 0) {
      const R2 = n.odlotMax * n.odlotMax;
      for (let i = 0; i < this.uzyte; i++) {
        if (D[i * ZIARNO_FLOAT + 15] === 0) continue;
        this.pozycja(i, czas, P);
        const dx = P[0] - srodek[0], dy = P[1] - srodek[1];
        if (dx * dx + dy * dy > R2) { this.usun(i); us++; }
      }
    }
    if (this.max - this.zywe >= n.rezerwa || typeof wKadrze !== 'function') { this.licz.budzet += us; return us; }
    for (const wiek of [n.wiek1, n.wiek2, -1]) {
      for (let i = 0; i < this.uzyte && this.max - this.zywe < n.rezerwa * 2; i++) {
        const o = i * ZIARNO_FLOAT;
        if (D[o + 15] === 0 || (wiek > 0 && czas - D[o + 3] < wiek)) continue;
        this.pozycja(i, czas, P);
        if (wKadrze(P[0], P[1], P[2], 8)) continue;
        this.usun(i); us++;
      }
      if (this.max - this.zywe >= n.rezerwa) break;
    }
    this.licz.budzet += us;
    return us;
  }

  /**
   * ODBICIA ZIAREN od żywych kadłubów (`kadluby` — jak w `fizyka/odbicia.js`: { st, pozy, mapa, zMin }) w chwili obrazu
   * tZ: ziarno w kadłubie, które się do niego zbliża, odbija się (prędkość jak kawałki złomu, obrót × `obrotZostaje`);
   * wiersz przepisany z ciągłym położeniem i orientacją. `co` > 1 — test co `co`-tego ziarna na krok (na zmianę).
   * Zwraca liczbę odbić. Bez alokacji.
   */
  odbijZiarna(kadluby, tZ, co = 1, faza = 0) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const D = this.dane, P = this._P, v = this._v, nn = this._nn, L = this.licz, m = this.n.zapasOdbicia;
    for (let h = 0; h < kadluby.length; h++) przygotujKadlub(kadluby[h]);
    let odb = 0;
    for (let i = faza % co; i < this.uzyte; i += co) {
      const o = i * ZIARNO_FLOAT;
      if (D[o + 15] === 0) continue;
      this.pozycja(i, tZ, P);
      for (let h = 0; h < kadluby.length; h++) {
        P[3] = m;
        const r = kadlubPod(kadluby[h], P, nn, L);
        if (!r) continue;
        v[0] = D[o + 4]; v[1] = D[o + 5]; v[2] = D[o + 6];
        if (!(odbijPredkosc(v, r, P, nn, this._t) < 0)) break;
        // orientacja w tZ: obrót ω (tZ − t0) po orientacji startowej o
        const dt = Math.max(0, tZ - D[o + 3]);
        const wx = D[o + 8], wy = D[o + 9], wz = D[o + 10], wl = Math.sqrt(wx * wx + wy * wy + wz * wz);
        obrotOs(wx, wy, wz, wl * dt, this._R);
        const ox = D[o + 12], oy = D[o + 13], oz = D[o + 14];
        obrotOs(ox, oy, oz, Math.sqrt(ox * ox + oy * oy + oz * oz), this._Q);
        mnoz(this._R, this._Q, this._Q2 || (this._Q2 = new Float64Array(9)));
        osKat(this._Q2, this._o);
        D[o] = P[0]; D[o + 1] = P[1]; D[o + 2] = P[2]; D[o + 3] = tZ;
        D[o + 4] = v[0]; D[o + 5] = v[1]; D[o + 6] = v[2];
        const k = this.n.obrotZostaje;
        D[o + 8] = wx * k; D[o + 9] = wy * k; D[o + 10] = wz * k;
        D[o + 12] = this._o[0]; D[o + 13] = this._o[1]; D[o + 14] = this._o[2];
        this._zm(i);
        odb++;
        break;
      }
    }
    L.odbicia += odb;
    const ms = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    L.odbiciaMs += ms; L.odbiciaKroki++; if (ms > L.odbiciaMsMax) L.odbiciaMsMax = ms;
    return odb;
  }
}

function obrotOs(ox, oy, oz, kat, m) {
  const l = Math.sqrt(ox * ox + oy * oy + oz * oz);
  if (!(l > 1e-9) || kat === 0) { m[0] = 1; m[1] = 0; m[2] = 0; m[3] = 0; m[4] = 1; m[5] = 0; m[6] = 0; m[7] = 0; m[8] = 1; return m; }
  const x = ox / l, y = oy / l, z = oz / l, c = Math.cos(kat), s = Math.sin(kat), C = 1 - c;
  m[0] = c + x * x * C; m[1] = x * y * C - z * s; m[2] = x * z * C + y * s;
  m[3] = y * x * C + z * s; m[4] = c + y * y * C; m[5] = y * z * C - x * s;
  m[6] = z * x * C - y * s; m[7] = z * y * C + x * s; m[8] = c + z * z * C;
  return m;
}
function mnoz(a, b, o) {
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return o;
}
function osKat(m, out) {
  const cs = Math.max(-1, Math.min(1, (m[0] + m[4] + m[8] - 1) / 2)), kat = Math.acos(cs);
  if (kat < 1e-7) { out[0] = 0; out[1] = 0; out[2] = 0; return out; }
  let x = m[7] - m[5], y = m[2] - m[6], z = m[3] - m[1], l = Math.sqrt(x * x + y * y + z * z);
  if (l < 1e-6) {
    x = Math.sqrt(Math.max(0, (m[0] + 1) / 2)); y = Math.sqrt(Math.max(0, (m[4] + 1) / 2)); z = Math.sqrt(Math.max(0, (m[8] + 1) / 2));
    if (x >= y && x >= z) { y = (m[1] + m[3]) / (4 * x); z = (m[2] + m[6]) / (4 * x); }
    else if (y >= z) { x = (m[1] + m[3]) / (4 * y); z = (m[5] + m[7]) / (4 * y); }
    else { x = (m[2] + m[6]) / (4 * z); y = (m[5] + m[7]) / (4 * z); }
    l = Math.sqrt(x * x + y * y + z * z) || 1;
  }
  out[0] = (x / l) * kat; out[1] = (y / l) * kat; out[2] = (z / l) * kat;
  return out;
}

/**
 * ŁADUNEK OKRĘTU: zapas komórek i wysyp do puli. `aktualizuj(st, pula, opc)` po KAŻDYM `stan()` ciała (krok i akcja);
 * `opc` — { energia (prędkość zderzenia [j/s]), pozy (pozy OBRAZU ciał w chwili tZ albo null), tZ (chwila obrazu α = 0) }.
 */
export class LadunekRudy {
  /**
   * @param {{ siatka: object, ladownie: object[], szablon?: ArrayLike<number>, ruda?: number|string, nastawy?: object, ziarno?: number }} o
   */
  constructor(o) {
    const s = o.siatka;
    this.nx = s.nx; this.ny = s.ny; this.cs = s.cs; this.X0 = s.X0; this.Y0 = s.Y0;
    const N = this.N = s.nx * s.ny;
    this.n = { ...NASTAWY_RUDY, ...(o.nastawy || {}) };
    this.ruda = oreOf(o.ruda ?? 0);
    this.ziarno = o.ziarno | 0;
    const z = zapasZKontenerow(s, o.ladownie, o.szablon || null, this.n.wypelnienie);
    this.zapasPoczatkowy = z.zapas.slice();
    this.zapas = z.zapas; this.zLo = z.zLo; this.zHi = z.zHi;
    this.start = z.start;
    this.komorkiLadunku = 0;
    for (let k = 0; k < N; k++) if (z.zapas[k] > 0) this.komorkiLadunku++;
    // komórki rozerwane: wysypują się przez kilka kroków (miejsce i prędkość z chwili śmierci)
    this._otwarta = new Uint8Array(N);              // 1 — rozerwana (sypie się), 2 — rana / brzeg (już wysypane raz)
    this._lista = new Int32Array(N); this._ile = 0;
    this._t0 = new Float64Array(N); this._x = new Float64Array(N * 3); this._v = new Float64Array(N * 3);
    this._stare = new Int16Array(N).fill(-3);
    this._wersja = -1;
    this._porcja = new Uint32Array(N);              // numer porcji komórki (hasz ziarna)
    this.wysypane = 0;                              // ziaren oddanych do puli (narodzone + przepadłe)
    this.usuniete = 0;                              // ziaren, które przepadły przy pełnej puli
    this._w = [0, 0, 0];
    this._s = new Float64Array(9);
    this._tStrugi = -Infinity;
    /** Pył z wysypów (`ladunek/pyl.js`, `PulaPylu`) albo null. */
    this.pyl = null;
  }
  /** Stan ładunku jak przy załadunku (nowe ciało). */
  napelnij(wl = true) {
    if (wl) this.zapas.set(this.zapasPoczatkowy); else this.zapas.fill(0);
    this._otwarta.fill(0); this._ile = 0; this._stare.fill(-3); this._wersja = -1; this._porcja.fill(0);
    this.start = 0;
    for (let k = 0; k < this.N; k++) this.start += this.zapas[k];
    this.wysypane = 0; this.usuniete = 0; this._tStrugi = -Infinity;
  }
  /** Ładunek wraca do komórek, które dziś żyją w `st` (przełącznik „ruda” w biegu); martwe — puste. */
  napelnijZywe(st) {
    this.napelnij(true);
    for (let k = 0; k < this.N; k++) if (st.cialo[k] < 0) this.zapas[k] = 0;
    this.start = this.zapasRazem();
  }
  /** Ziaren w zapasie. */
  zapasRazem() { let s = 0; for (let k = 0; k < this.N; k++) s += this.zapas[k]; return s; }

  aktualizuj(st, pula, opc = {}) {
    const n = this.n, N = this.N, nx = this.nx;
    const energia = Math.max(n.energiaMin, Number(opc.energia) || 0);
    const tZ = Number.isFinite(opc.tZ) ? opc.tZ : st.czas;
    this._pulaBiez = pula;
    let budzetKroku = n.naKrokMax;
    // 1. śmierci: komórka z ładunkiem — rozerwana (sypie się przez kolejne kroki)
    for (let q = 0; q < st.liczbaNowych; q++) {
      const k = st.noweSmierci[q];
      this._rana(st, k, opc, tZ, energia);
      if (this.zapas[k] === 0 || this._otwarta[k] === 1) continue;
      this._otwarta[k] = 1;
      this._lista[this._ile++] = k;
      const o4 = k * 4, c = st.smiercPoza[o4], s = st.smiercPoza[o4 + 1];
      const ix = k % nx, iy = (k - ix) / nx;
      const px = this.X0 + (ix + 0.5) * this.cs, py = this.Y0 + (iy + 0.5) * this.cs;
      this._t0[k] = st.smierc[o4];
      this._x[k * 3] = c * px - s * py + st.smiercPoza[o4 + 2]; this._x[k * 3 + 1] = s * px + c * py + st.smiercPoza[o4 + 3];
      this._x[k * 3 + 2] = 0.5 * (this.zLo[k] + this.zHi[k]);
      this._v[k * 3] = st.smierc[o4 + 1]; this._v[k * 3 + 1] = st.smierc[o4 + 2]; this._v[k * 3 + 2] = st.smierc[o4 + 3];
    }
    // 2. odłamy: komórka przeszła do innego ciała, a obok jest martwa — brzeg odłamu (raz)
    if (st.wersja !== this._wersja) {
      if (this._wersja !== -1) {
        for (let k = 0; k < N; k++) {
          const a = this._stare[k], b = st.cialo[k];
          if (a >= 0 && b >= 0 && a !== b && this.zapas[k] > 0 && this._otwarta[k] === 0 && this._maMartwego(st, k)) {
            budzetKroku -= this._wysypBrzeg(st, k, pula, opc, tZ, energia, budzetKroku);
          }
        }
      }
      this._stare.set(st.cialo); this._wersja = st.wersja;
    }
    // 3. rozerwane komórki sypią się porcjami — raz na chwilę obrazu (akcja bez kroku po kroku w tej samej klatce: bez porcji)
    if (!(tZ > this._tStrugi)) return;
    this._tStrugi = tZ;
    let j = 0;
    for (let q = 0; q < this._ile; q++) {
      const k = this._lista[q];
      const ile = Math.min(this.zapas[k], n.naKrok, Math.max(0, budzetKroku));
      if (ile > 0) {
        budzetKroku -= ile;
        const t = Math.max(tZ, this._t0[k]), dt = t - this._t0[k], S = this._s;
        S[0] = this._x[k * 3] + this._v[k * 3] * dt; S[1] = this._x[k * 3 + 1] + this._v[k * 3 + 1] * dt; S[2] = this._x[k * 3 + 2] + this._v[k * 3 + 2] * dt;
        S[3] = this._v[k * 3]; S[4] = this._v[k * 3 + 1]; S[5] = this._v[k * 3 + 2]; S[6] = t; S[7] = energia; S[8] = 1;
        this._sypnij(k, ile, pula);
      }
      if (this.zapas[k] > 0) this._lista[j++] = k;
    }
    this._ile = j;
  }

  /** Czy komórka k ma martwego sąsiada (8 kierunków). */
  _maMartwego(st, k) {
    const nx = this.nx, ix = k % nx, iy = (k - ix) / nx;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = ix + dx, y = iy + dy;
      if (x < 0 || y < 0 || x >= nx || y >= this.ny) continue;
      if (st.cialo[x + y * nx] === -1) return true;
    }
    return false;
  }
  /** Rana: żywi sąsiedzi zabitej komórki k z ładunkiem wysypują raz `udzialBrzegu` zapasu. */
  _rana(st, k, opc, tZ, energia) {
    const nx = this.nx, ix = k % nx, iy = (k - ix) / nx;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const x = ix + dx, y = iy + dy;
      if (x < 0 || y < 0 || x >= nx || y >= this.ny) continue;
      const j = x + y * nx;
      if (st.cialo[j] < 0 || this.zapas[j] === 0 || this._otwarta[j] !== 0) continue;
      this._wysypBrzeg(st, j, this._pulaBiez, opc, tZ, energia, this.n.naKrokMax);
    }
  }
  /** Wysyp z żywej komórki k (rana, brzeg odłamu): część zapasu, ruch ciała w punkcie. Zwraca liczbę ziaren. */
  _wysypBrzeg(st, k, pula, opc, tZ, energia, limit) {
    if (!pula) return 0;
    this._otwarta[k] = 2;
    const nr = st.cialo[k];
    const P = opc.pozy && opc.pozy.liczbaCial === st.liczbaCial ? opc.pozy.ciala : st.ciala;
    const r = P[nr], rf = st.ciala[nr];
    if (!r || !rf || !r.zywe) return 0;
    const ile = Math.min(Math.round(this.zapas[k] * this.n.udzialBrzegu), Math.max(0, limit));
    if (!(ile > 0)) return 0;
    const ix = k % this.nx, iy = (k - ix) / this.nx;
    const px = this.X0 + (ix + 0.5) * this.cs, py = this.Y0 + (iy + 0.5) * this.cs;
    const X = r.c * px - r.s * py + r.tx, Y = r.s * px + r.c * py + r.ty, S = this._s;
    S[0] = X; S[1] = Y; S[2] = 0.5 * (this.zLo[k] + this.zHi[k]);
    S[3] = (Number(rf.vx) || 0) - (Number(rf.w) || 0) * (Y - (Number(r.y) || 0));
    S[4] = (Number(rf.vy) || 0) + (Number(rf.w) || 0) * (X - (Number(r.x) || 0));
    S[5] = 0; S[6] = tZ; S[7] = energia; S[8] = this.n.brzegK;
    this._sypnij(k, ile, pula);
    return ile;
  }
  /**
   * `ile` ziaren z komórki k: rozrzut w obrębie komórki (xy ± ½ boku, z w zakresie ładunku), prędkość bazowa + wyrzut
   * (energia, kierunek z kuli z przewagą pionu), cechy z haszu (odcień, krój, skala, żyłka). Wejście w `this._s`:
   * (X, Y, Z, vx, vy, vz, t0, energia, mnożnik wyrzutu) — bez liczb zmiennoprzecinkowych w argumentach.
   */
  _sypnij(k, ile, pula) {
    const n = this.n, cs = this.cs, S = this._s;
    const X = S[0], Y = S[1], Z = S[2], vx = S[3], vy = S[4], vz = S[5], t0 = S[6], energia = S[7], kWyrz = S[8];
    const W = pula.wej;
    // pył (`ladunek/pyl.js`): kłąb z miejsca i ruchu wysypu; pierwsza porcja rozerwanej komórki — kłąb rozerwania
    if (this.pyl && this.pyl.wlaczony) {
      const P = this.pyl.wej;
      P[0] = X; P[1] = Y; P[2] = Z; P[3] = vx; P[4] = vy; P[5] = vz; P[6] = t0; P[7] = ile;
      P[8] = this._otwarta[k] === 1 && this._porcja[k] === 0 ? 1 : 0;
      this.pyl.zdarzenie();
    }
    const zLo = this.zLo[k], zHi = this.zHi[k];
    for (let i = 0; i < ile; i++) {
      const p = this._porcja[k]++;
      const h = hasz(k * 977 + this.ziarno * 31337, p * 7 + 1);
      const ox = (h01(h, 1) - 0.5) * cs, oy = (h01(h, 2) - 0.5) * cs;
      const oz = zLo + (zHi - zLo) * h01(h, 4) - 0.5 * (zLo + zHi);
      // wyrzut: kierunek z kuli, pion co najmniej `pion` (znak z haszu — nad i pod kadłub)
      const u = h01(h, 8) * 2 - 1, a = h01(h, 9) * Math.PI * 2;
      let dz = u, rr = Math.sqrt(Math.max(0, 1 - u * u));
      if (Math.abs(dz) < n.pion) { dz = (dz < 0 ? -1 : 1) * n.pion; rr = Math.sqrt(1 - n.pion * n.pion); }
      const dx = rr * Math.cos(a), dy = rr * Math.sin(a);
      const sp = Math.min(n.vMax, (n.v0 + energia * (n.k0 + (n.k1 - n.k0) * h01(h, 10) * h01(h, 10))) * kWyrz);
      const cechy = traitFromHash(h, 0);
      const skala = TRAIT_SCALES[(cechy >>> 5) & 3];
      const obrotK = Math.min(1.8, Math.max(0.6, 1 / skala));
      W[0] = X + ox; W[1] = Y + oy; W[2] = Z + oz; W[3] = t0; W[4] = vx + dx * sp; W[5] = vy + dy * sp; W[6] = vz + dz * sp; W[7] = obrotK;
      const res = pula.dodajWej(cechy, h);
      this.zapas[k]--;
      this.wysypane++;
      if (res < 0) this.usuniete++;
    }
  }
}

/** Promień bryłki ziarna w rysunku z cech (jak huta: skala 0,74…1,2 × promień rudy; krój 3 ze skalą 3 — × 1,5). */
export function promienZiarna(cechy, ruda) {
  const scale = (cechy >>> 5) & 3, shape = (cechy >>> 3) & 3;
  const big = scale === 3 && shape === 3 ? TRAIT_BIG : 1;
  return GRAIN_DRAW_R * (ruda ? ruda.grainScale : 1) * TRAIT_SCALES[scale] * big;
}

/**
 * BILANS ZIAREN sceny: Σ stan początkowy ładunków = Σ zapas + ziarna w locie + usunięte z puli (budżet, odlot) + przepadłe
 * (pełna pula). Zwraca { start, zapas, lecace, usuniete, roznica } (różnica 0 — bilans się zgadza).
 */
export function bilansRudy(ladunki, pula) {
  let start = 0, zapas = 0;
  for (const l of ladunki) { if (!l) continue; start += l.start; zapas += l.zapasRazem(); }
  const lecace = pula ? pula.zywe : 0, usuniete = pula ? pula.licz.usuniete + pula.licz.przepadle : 0;
  return { start, zapas, lecace, usuniete, roznica: start - (zapas + lecace + usuniete) };
}
