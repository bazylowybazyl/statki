// Generator statków 3D — składanie siatek three z danych generatora (OkretDane, BRIEF § 5).
//
// Części sklejane po (warstwa, materiał) w siatki statyczne: JEDEN bufor z przeplotem na siatkę
// (position 3 + normal 3 + aDane 4 + aDane2 4 + aKomorka 1 + aKawalek 4 = 19 × float32; limit WebGPU to 8 buforów
// wierzchołków na pipeline), indeks Uint32. aDane2 = układ płyty (u, v, odległość od krawędzi, ziarno wzoru — kontrakt,
// typ Czesc); część bez pola `dane2` dostaje wartości „bez układu” (0, 0, 1000, 0), więc układ atrybutów jest ten sam
// w każdej siatce. aKomorka = komórka siatki fizyki pod wierzchołkiem (pole `komorka` części, `fizyka/przypiecie.js`);
// bez pola: −1 („brak” — zawsze widoczna w siatce okrętu). aKawalek = środek i promień kawałka (pole `kawalek`,
// `kawalkiCzesci`); bez pola: położenie wierzchołka, promień 0 — okręt próbny i warianty generatora wyglądają jak dotąd.
//
// FIZYKA (żywe zniszczenia): materiały liczą obraz z bufora stanu komórek (`materialy.js`, `fizyka/zgniot.js`):
//  - siatka OKRĘTU (ciało 0) i KOPIE dla wraków w SLOTACH 1 … WRAKI_MAX (`userData.s3dCialo` = wrak slotu; macierz =
//    poza ciała w ramie obrazu) — żywe komórki idą za węzłami (wgniecenia, fałd, zawias brzegu dziury);
//  - ODŁAMKI: jedna kopia na siatkę (`userData.s3dTryb` = 1, macierz = rama) — kawałki komórek zabitych przed chwilą.
//  Każda kopia ma WŁASNĄ BufferGeometry na wspólnych atrybutach i indeksie: trójkąty siatki są posortowane po kolumnie
//  komórki (ix, potem iy — `userData.kolumny`: początek kolumny w trójkątach), więc kopia rysuje tylko zakres kolumn
//  swojego ciała (`drawRange`), a nie całą siatkę ze zwiniętą resztą. Pusty zakres / brak komórek — kopia niewidoczna.
//  Drugi okręt (`zbudujZ`) dzieli z pierwszym geometrię (atrybuty i indeks), ma własne kopie, własny numer początku w
//  buforze stanu (`baza` → `userData.s3dBaza`) i własne sloty.
//  - ZŁOM (`fizyka/zlom.js`, pole `st.zlom` stanu): zgnieciona komórka rysuje się w kopii ciała swojej PODPORY (zakres
//    kolumn ciała obejmuje kolumny jego złomu); BRYŁY-WRAKI — jedna kopia na siatkę (`userData.s3dTryb` = 2, materiał
//    ciała — `materialy.dwustronny` zwraca dziś ten sam, macierz = rama) z WŁASNYM INDEKSEM: tylko trójkąty komórek żywych
//    brył (przepisywany przy zmianie złomu); styl 4 — GRUBE PŁYTY sterty: siatki instancji (`_utworzPlyty`, wzorzec
//    `wzorPlyty`, jeden materiał `materialy.plyty`) na slot ciała i kopię brył, instancje = lista komórek złomu
//    (`_listaPlyt`); płatki (kopia odłamków) — tylko komórki z losem PŁATKI. Bufory złomu, tabela
//    brył i indeksy kopii brył idą na GPU tylko przy zmianie (`zlom.wersja`).
// KOZIOŁKOWANIE ODŁAMÓW (`fizyka/koziol.js`, pole `kozly` — obiekt z metodą `poza(nr, czas, out)`; null — bez): kopia
// wraku, który koziołkuje, i płyty sterty jego slotu dostają macierz pozy ciała × przekształcenie kozła w układzie
// modelu (`_macierzKozla`) — złom przy ranie odłamu (ta sama kopia) jedzie z nim; obrys ciał (`obrysCial` — kadr „wszystko
// w kadrze” i bryła cienia) liczy rogi pudła odłamu po kozłowaniu. Bez kozła — macierz jak dotąd (co do bitu).
// RAMA OBRAZU: `ustawPozy(rama)` — punkt świata dema (X, Y) leży w ramie w (c·X − s·Y + tx, s·X + c·Y + ty); bez ramy —
// rama ciała 0 (okręt stoi w kadrze, wraki jadą względem niego).
// Każda siatka: castShadow + receiveShadow, wartości materiału w `userData.s3d`
// (czytają je uniformy obiektu z materialy.js — trzy materiały na cały okręt).
//
// Grupa okrętu obraca się wokół Z o kurs; warstwy to podgrupy: przełączanie widoczności i „rozbiór”
// (0…1: warstwy rozsuwają się w pionie — pancerz i detal w górę, szkielet zostaje, rdzeń w dół).
// Ten sam układ atrybutów i te same obiekty materiałów przy każdej przebudowie = bez nowych pipeline'ów.
import * as THREE from 'three/webgpu';
import { KOMOREK_MAX, WIERSZE, NASTAWY_ZYWE } from './materialy.js';
import { pozaWRamie } from '../fizyka/obrazStanu.js';
import { zapiszKomorki } from '../fizyka/zgniot.js';
import { zapiszRany } from '../fizyka/rany.js';
import { LOS, KOD_WARSTWY, WIERSZE_ZLOMU, WIERSZE_BRYLY } from '../fizyka/zlom.js';

/** Kolejność warstw, gdy wołający nie poda tabeli z kontraktu. */
export const WARSTWY_DOMYSLNE = Object.freeze(['rdzen', 'szkielet', 'systemy', 'pancerz', 'detal', 'emisja']);

/**
 * Rozbiór: przesunięcie warstwy w pionie w wysokościach kadłuba przy rozbiorze 1. Emisja jedzie z pancerzem
 * (okna siedzą w ścianach płyt), detal wyżej (wieże, kopuły, maszty nad płytami). Część z polem `nosnik`
 * (kontrakt) jedzie z warstwą nośnika: żar dyszy z silnikiem, lampka burty z kadłubem — widoczność dalej z własnej warstwy.
 */
export const ROZBIOR = Object.freeze({ rdzen: -1.1, szkielet: 0, systemy: 0.9, pancerz: 2.0, detal: 2.7, emisja: 2.0 });

/**
 * KOLEJNOŚĆ RYSOWANIA WARSTW (2026-12-08, koszt zbliżenia): wnętrze (rdzeń, szkielet, systemy) rysuje się PO pancerzu,
 * detalu i emisji (`renderOrder` 1) — głębia powłoki jest już w buforze, więc zasłonięte wnętrze odpada przed
 * cieniowaniem (w zbliżeniu po taranie ~6 ms GPU szło na wnętrze schowane pod płytami). Obraz bez zmian: nieprzezroczyste
 * z testem głębi, kolejność rozstrzyga tylko ściany w tej samej głębi wnętrza i powłoki (nie ma ich — warstwy leżą
 * jedna pod drugą). Reszta sceny (bryły złomu, płyty i arkusze sterty, ruda — `renderOrder` 0, pył i iskry —
 * przezroczyste) bez zmian. Tryb 'dawna' — wszystkie siatki warstw z `renderOrder` 0 (hak `fizyka.kolejnosc`).
 */
export const KOLEJNOSC_WNETRZA = Object.freeze({ rdzen: 1, szkielet: 1, systemy: 1 });
let _kolejnosc = 'warstwy';
/** renderOrder siatki warstwy `warstwa` w bieżącym trybie. */
export function kolejnoscWarstwy(warstwa) {
  return _kolejnosc === 'warstwy' ? (KOLEJNOSC_WNETRZA[warstwa] || 0) : 0;
}
/** Tryb kolejności ('warstwy' | 'dawna') i przestawienie siatek warstw pod `korzen` (scena). Zwraca tryb. */
export function ustawKolejnosc(tryb, korzen = null) {
  _kolejnosc = tryb === 'dawna' ? 'dawna' : 'warstwy';
  if (korzen) korzen.traverse((o) => { if (o.isMesh && typeof o.userData?.warstwa === 'string') o.renderOrder = kolejnoscWarstwy(o.userData.warstwa); });
  return _kolejnosc;
}

const KROK = 19;                 // float32 na wierzchołek
/** Najwięcej wraków z obrazem na okręt (kopie siatek z pozą); wraki ponad tę liczbę istniejących naraz znikają. */
export const WRAKI_MAX = 15;
/** Ciało kopii bez wraku: żadna komórka nie ma tego kodu, a część bez przypięcia rysuje tylko ciało 0 — kopia nie rysuje nic. */
const CIALO_BRAK = 9999;
const DALEKO_OD_KRAWEDZI = 1000; // dane2.z „brak krawędzi płyty” (ta sama liczba co w kontrakcie generatora)
const SIATKA_MAX = 400000;       // wierzchołków na siatkę (sekcje zamiast jednego bufora na miliony)
/** Odłamki komórki żyją najwyżej tyle [s] (`NASTAWY_ZYWE.zycieMax` + zapas) — potem kopia odłamków ich nie rysuje. */
const ZYCIE_ODLAMKOW = NASTAWY_ZYWE.zycieMax + 0.1;
/** Kopii brył-wraków na siatkę (jedna — własny indeks z trójkątami brył). */
export const BRYLY_KOPIE = 1;
const gladko = (t) => t * t * (3 - 2 * t);

function blad(lista, tekst) {
  if (lista.length < 24) lista.push(tekst);
}

/**
 * STYL 4 — WZORZEC GRUBEJ PŁYTY sterty (atrybuty wspólne dla wszystkich siatek płyt; `materialy.js`, `wezlyPlyty`): dwa
 * odcinki (przed i za załamaniem: a 0…½ i ½…1), w każdym siatka 3 × 5 punktów (a × w) na wierzchu (t = 0) i spodzie
 * (t = −1) oraz krawędzie cięcia na obrysie. position = (a, w, t), normal — w układzie płyty, aPlyta = (rola 0 wierzch /
 * 1 spód / 2 krawędź, poszarpanie wzdłuż −1 / 0 / +1 i w bok na obrysie, odcinek). Nawinięcie: lico na zewnątrz bryły.
 */
let _wzorPlyty = null;
export function wzorPlyty() {
  if (_wzorPlyty) return _wzorPlyty;
  const P = [], Nn = [], A = [], I = [];
  const W = [-0.5, -0.25, 0, 0.25, 0.5];
  const wierz = (a, w, t, nx, ny, nz, rola, seg) => {
    P.push(a, w, t); Nn.push(nx, ny, nz);
    A.push(rola, a <= 0 ? -1 : a >= 1 ? 1 : 0, w <= -0.5 ? -1 : w >= 0.5 ? 1 : 0, seg);
    return P.length / 3 - 1;
  };
  const quad = (v0, v1, v2, v3) => { I.push(v0, v1, v2, v0, v2, v3); };
  for (let seg = 0; seg < 2; seg++) {
    const As = seg === 0 ? [0, 0.25, 0.5] : [0.5, 0.75, 1];
    for (const [t, nz, rola] of [[0, 1, 0], [-1, -1, 1]]) {
      const id = As.map((a) => W.map((w) => wierz(a, w, t, 0, 0, nz, rola, seg)));
      for (let i = 0; i < As.length - 1; i++) for (let j = 0; j < W.length - 1; j++) {
        const v00 = id[i][j], v10 = id[i + 1][j], v11 = id[i + 1][j + 1], v01 = id[i][j + 1];
        if (nz > 0) quad(v00, v10, v11, v01); else quad(v00, v01, v11, v10);
      }
    }
    // krawędź czoła (a = 0) / tyłu (a = 1): normalna −s / +s
    const aK = seg === 0 ? 0 : 1, sn = seg === 0 ? -1 : 1;
    for (let j = 0; j < W.length - 1; j++) {
      const g0 = wierz(aK, W[j], 0, sn, 0, 0, 2, seg), g1 = wierz(aK, W[j + 1], 0, sn, 0, 0, 2, seg);
      const d0 = wierz(aK, W[j], -1, sn, 0, 0, 2, seg), d1 = wierz(aK, W[j + 1], -1, sn, 0, 0, 2, seg);
      if (sn < 0) quad(g0, g1, d1, d0); else quad(g0, d0, d1, g1);
    }
    // boki (w = ±½): normalna ∓w
    for (const [w, wn] of [[-0.5, -1], [0.5, 1]]) {
      for (let i = 0; i < As.length - 1; i++) {
        const g0 = wierz(As[i], w, 0, 0, wn, 0, 2, seg), g1 = wierz(As[i + 1], w, 0, 0, wn, 0, 2, seg);
        const d0 = wierz(As[i], w, -1, 0, wn, 0, 2, seg), d1 = wierz(As[i + 1], w, -1, 0, wn, 0, 2, seg);
        if (wn < 0) quad(g0, d0, d1, g1); else quad(g0, g1, d1, d0);
      }
    }
  }
  _wzorPlyty = {
    position: new THREE.BufferAttribute(new Float32Array(P), 3),
    normal: new THREE.BufferAttribute(new Float32Array(Nn), 3),
    aPlyta: new THREE.BufferAttribute(new Float32Array(A), 4),
    index: new THREE.BufferAttribute(new Uint16Array(I), 1),
    trojkaty: I.length / 3,
  };
  return _wzorPlyty;
}

/**
 * Styl 5: wzorzec ARKUSZA sterty (siatka instancji `materialy.arkusze`): trzy odcinki osi (0 — od zawiasu do pierwszego
 * załamania, 1 — do drugiego, 2 — do końca; długości z ramy arkusza), w każdym siatka 4 × 9 punktów (a × w) na wierzchu
 * (t = 0) i spodzie (t = −1), krawędź cięcia na obrysie (czoło odcinka 0, koniec odcinka 2, boki). position = (a w
 * odcinku 0…1, w −½…½, t), aPlyta = (rola 0 wierzch / 1 spód / 2 krawędź, poszarpanie wzdłuż −1 / 0 / +1 na końcach
 * arkusza, w bok ±1 na bokach, odcinek). Gęsty obrys — poszarpana krawędź. Nawinięcie: lico na zewnątrz bryły.
 */
let _wzorArkusza = null;
export function wzorArkusza() {
  if (_wzorArkusza) return _wzorArkusza;
  const P = [], Nn = [], A = [], I = [];
  const W = [-0.5, -0.375, -0.25, -0.125, 0, 0.125, 0.25, 0.375, 0.5];
  const As = [0, 1 / 3, 2 / 3, 1];
  const wierz = (a, w, t, nx, ny, nz, rola, seg) => {
    P.push(a, w, t); Nn.push(nx, ny, nz);
    A.push(rola, seg === 0 && a <= 0 ? -1 : seg === 2 && a >= 1 ? 1 : 0, w <= -0.5 ? -1 : w >= 0.5 ? 1 : 0, seg);
    return P.length / 3 - 1;
  };
  const quad = (v0, v1, v2, v3) => { I.push(v0, v1, v2, v0, v2, v3); };
  for (let seg = 0; seg < 3; seg++) {
    for (const [t, nz, rola] of [[0, 1, 0], [-1, -1, 1]]) {
      const id = As.map((a) => W.map((w) => wierz(a, w, t, 0, 0, nz, rola, seg)));
      for (let i = 0; i < As.length - 1; i++) for (let j = 0; j < W.length - 1; j++) {
        const v00 = id[i][j], v10 = id[i + 1][j], v11 = id[i + 1][j + 1], v01 = id[i][j + 1];
        if (nz > 0) quad(v00, v10, v11, v01); else quad(v00, v01, v11, v10);
      }
    }
    // krawędź czoła arkusza (odcinek 0, a = 0) i końca (odcinek 2, a = 1): normalna −s / +s
    if (seg !== 1) {
      const aK = seg === 0 ? 0 : 1, sn = seg === 0 ? -1 : 1;
      for (let j = 0; j < W.length - 1; j++) {
        const g0 = wierz(aK, W[j], 0, sn, 0, 0, 2, seg), g1 = wierz(aK, W[j + 1], 0, sn, 0, 0, 2, seg);
        const d0 = wierz(aK, W[j], -1, sn, 0, 0, 2, seg), d1 = wierz(aK, W[j + 1], -1, sn, 0, 0, 2, seg);
        if (sn < 0) quad(g0, g1, d1, d0); else quad(g0, d0, d1, g1);
      }
    }
    // boki (w = ±½): normalna ∓w
    for (const [w, wn] of [[-0.5, -1], [0.5, 1]]) {
      for (let i = 0; i < As.length - 1; i++) {
        const g0 = wierz(As[i], w, 0, 0, wn, 0, 2, seg), g1 = wierz(As[i + 1], w, 0, 0, wn, 0, 2, seg);
        const d0 = wierz(As[i], w, -1, 0, wn, 0, 2, seg), d1 = wierz(As[i + 1], w, -1, 0, wn, 0, 2, seg);
        if (wn < 0) quad(g0, d0, d1, g1); else quad(g0, g1, d1, d0);
      }
    }
  }
  _wzorArkusza = {
    position: new THREE.BufferAttribute(new Float32Array(P), 3),
    normal: new THREE.BufferAttribute(new Float32Array(Nn), 3),
    aPlyta: new THREE.BufferAttribute(new Float32Array(A), 4),
    index: new THREE.BufferAttribute(new Uint16Array(I), 1),
    trojkaty: I.length / 3,
  };
  return _wzorArkusza;
}

/** Nowa geometria na tych samych atrybutach i indeksie (własny `drawRange`; bez kopii danych). */
export function geometriaZ(g) {
  const n = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) n.setAttribute(k, g.attributes[k]);
  n.setIndex(g.index);
  n.boundingSphere = g.boundingSphere;
  n.boundingBox = g.boundingBox;
  return n;
}

/**
 * Sprawdza część i zwraca liczbę wierzchołków albo −1 (część pominięta, powód w `uwagi`).
 */
function sprawdzCzesc(c, i, warstwy, uwagi) {
  const nazwa = `część ${i} (${c?.warstwa}/${c?.material})`;
  if (!c || !(c.pos instanceof Float32Array) || !(c.nor instanceof Float32Array) || !(c.idx instanceof Uint32Array)) {
    blad(uwagi, `${nazwa}: pos / nor muszą być Float32Array, idx — Uint32Array; pominięta`);
    return -1;
  }
  const n = c.pos.length / 3;
  if (!Number.isInteger(n) || c.nor.length !== c.pos.length || c.idx.length % 3 !== 0) {
    blad(uwagi, `${nazwa}: niespójne długości tablic (pos ${c.pos.length}, nor ${c.nor.length}, idx ${c.idx.length}); pominięta`);
    return -1;
  }
  if (c.dane && !(c.dane instanceof Float32Array && c.dane.length === n * 4)) {
    blad(uwagi, `${nazwa}: dane musi być Float32Array(4n); pominięta`);
    return -1;
  }
  if (c.dane2 && !(c.dane2 instanceof Float32Array && c.dane2.length === n * 4)) {
    blad(uwagi, `${nazwa}: dane2 musi być Float32Array(4n); pominięta`);
    return -1;
  }
  if (c.komorka && !(c.komorka instanceof Float32Array && c.komorka.length === n)) {
    blad(uwagi, `${nazwa}: komorka musi być Float32Array(n); pominięta`);
    return -1;
  }
  if (c.kawalek && !(c.kawalek instanceof Float32Array && c.kawalek.length === n * 4)) {
    blad(uwagi, `${nazwa}: kawalek musi być Float32Array(4n); pominięta`);
    return -1;
  }
  if (!warstwy.includes(c.warstwa)) {
    blad(uwagi, `${nazwa}: nieznana warstwa; pominięta`);
    return -1;
  }
  return n;
}

export class OkretObraz {
  /**
   * @param {{ materialy: ReturnType<import('./materialy.js').utworzMaterialy>, warstwy?: readonly string[], baza?: number, nazwa?: string }} o
   *   baza — pierwsza komórka okrętu w buforze stanu (drugi okręt: nx · ny); nazwa — przedrostek nazw siatek
   */
  constructor({ materialy, warstwy = WARSTWY_DOMYSLNE, baza = 0, nazwa = '' }) {
    this.materialy = materialy;
    this.nazwyWarstw = warstwy.slice();
    this.baza = baza | 0;
    this.nazwa = nazwa;
    /** Grupa okrętu — obrót wokół Z o kurs. */
    this.grupa = new THREE.Group();
    this.grupa.name = nazwa ? `okret ${nazwa}` : 'okret';
    /** @type {Record<string, THREE.Group>} */
    this.warstwy = {};
    for (const w of this.nazwyWarstw) {
      const g = new THREE.Group();
      g.name = `warstwa/${w}`;
      this.warstwy[w] = g;
      this.grupa.add(g);
    }
    this.siatki = [];
    /** Kopie siatek z przypięciem dla wraków: kopia (siatka i, slot j) — `userData.slot` = j, `userData.oryginal`. */
    this.kopie = [];
    /** Kopie ODŁAMKÓW (jedna na siatkę z przypięciem, `userData.s3dTryb` = 1). */
    this.odlamki = [];
    /** Kopie BRYŁ-WRAKÓW (jedna na siatkę z przypięciem, `userData.s3dTryb` = 2, własny indeks — `_indeksBryl`). */
    this.bryly = [];
    /** Styl 4: siatki GRUBYCH PŁYT sterty (instancje = komórki listy płyt): sloty 0 … WRAKI_MAX (tryb ciała) + kopia brył. */
    this.plyty = [];
    this._ilePlyt = 0;
    this._wersjaZlomu = -1;
    this._wersjaBryl = 0;
    /** Rozgrzewka: kopie brył widoczne w pełnym zakresie (kompilacja pipeline'ów pod kurtyną). */
    this._rozgrzewka = false;
    /** Kula cienia (rama obrazu: środek (0, 0, z), promień r) — bryły poza nią nie odświeżają mapy cienia; null — zawsze. */
    this.kulaCienia = null;
    this._brylyCien = false;
    this._poza = { c: 1, s: 0, tx: 0, ty: 0 };
    this._wrakiWidoczne = 0;
    /** Slot kopii → numer wraku (0 = wolny). */
    this._sloty = new Int32Array(WRAKI_MAX + 1);
    this._wrakiBezSlotu = 0;
    this.bounds = { min: [-1, -1, -1], max: [1, 1, 1] };
    this.wysokosc = 1;
    this.kurs = 0;
    this.rozbior = 0;
    this._stat = { trojkaty: 0, wierzcholki: 0, siatki: 0, czesci: 0, warstwy: {}, naprawione: { normalne: 0, pozycje: 0, dane: 0, indeksy: 0 }, uwagi: [], zUkladem: 0 };
    this._zwolnione = 0;
    this._siatka = null;            // { nx, ny } siatki fizyki (sortowanie trójkątów po kolumnach)
    // zakresy kolumn ciał (przy zmianie mapy komórek): ciało k → ix min / max (−1 — brak komórek)
    this._ixMin = new Int16Array(64).fill(-1);
    this._ixMax = new Int16Array(64).fill(-1);
    this._pudlo = new Float32Array(64 * 4);   // pudło komórek ciała w układzie okrętu (x0, y0, x1, y1)
    this._tmpZgniot = null;
    this._rama = null;
    this._czas = 0;
    this._pozy = null;              // pozy OBRAZU ciał (`fizyka/gladko.js`) albo null — ze stanu
    /** Koziołkowanie odłamów (`fizyka/koziol.js`: `poza(nr, czas, out)`) albo null. */
    this.kozly = null;
    this._koz = { r: new Float64Array(9), t: new Float64Array(3) };
    this._odlIx0 = -1; this._odlIx1 = -1;
    this.gMax = 0;
  }

  /**
   * Buduje siatki z danych generatora (poprzednie zwalnia). Zwraca statystyki.
   * @param {{ bounds: { min: number[], max: number[] }, czesci: object[] }} dane
   * @param {{ siatka?: { nx: number, ny: number } }} [opcje]  siatka fizyki — trójkąty sortowane po kolumnach komórek
   */
  zbuduj(dane, opcje = {}) {
    this.zwolnijSiatki();
    this._siatka = opcje.siatka && opcje.siatka.nx > 0 && opcje.siatka.ny > 0 ? { nx: opcje.siatka.nx, ny: opcje.siatka.ny } : null;
    const uwagi = [];
    const naprawione = { normalne: 0, pozycje: 0, dane: 0, indeksy: 0 };
    let zUkladem = 0;                  // wierzchołki z układem płyty (dane2.w ≥ 1)
    let przypiete = 0;                 // wierzchołki przypięte do komórek fizyki
    const czesci = Array.isArray(dane?.czesci) ? dane.czesci : [];
    if (!czesci.length) blad(uwagi, 'OkretDane.czesci jest puste');

    // — kubełki po (warstwa, materiał), w kolejności warstw kontraktu
    const kubelki = new Map();
    let policzone = 0;
    for (let i = 0; i < czesci.length; i++) {
      const c = czesci[i];
      const n = sprawdzCzesc(c, i, this.nazwyWarstw, uwagi);
      if (n <= 0 || c.idx.length === 0) continue;
      const nosnik = typeof c.nosnik === 'string' && c.nosnik !== c.warstwa && this.nazwyWarstw.includes(c.nosnik) ? c.nosnik : null;
      if (c.nosnik != null && !nosnik && c.nosnik !== c.warstwa) blad(uwagi, `część ${i} (${c.warstwa}/${c.material}): nieznany nośnik „${c.nosnik}” — jedzie z własną warstwą`);
      const klucz = `${c.warstwa}|${c.material}${nosnik ? `|${nosnik}` : ''}`;
      let k = kubelki.get(klucz);
      if (!k) { k = { warstwa: c.warstwa, material: c.material, nosnik, paczki: [[]], wierzcholki: [0], indeksy: [0] }; kubelki.set(klucz, k); }
      let p = k.paczki.length - 1;
      if (k.wierzcholki[p] > 0 && k.wierzcholki[p] + n > SIATKA_MAX) { k.paczki.push([]); k.wierzcholki.push(0); k.indeksy.push(0); p++; }
      k.paczki[p].push(c);
      k.wierzcholki[p] += n;
      k.indeksy[p] += c.idx.length;
      policzone++;
    }

    // — obrys: z danych, a gdy ich nie ma albo są złe — z pozycji
    const b = dane?.bounds;
    const dobry = b && Array.isArray(b.min) && Array.isArray(b.max) && [0, 1, 2].every((i) => Number.isFinite(b.min[i]) && Number.isFinite(b.max[i]) && b.max[i] > b.min[i]);
    const min = dobry ? b.min.slice(0, 3) : [Infinity, Infinity, Infinity];
    const max = dobry ? b.max.slice(0, 3) : [-Infinity, -Infinity, -Infinity];
    if (!dobry) blad(uwagi, 'OkretDane.bounds brak albo złe — obrys policzony z pozycji');

    const stWarstw = {};
    for (const w of this.nazwyWarstw) stWarstw[w] = { trojkaty: 0, siatki: 0 };
    let trojkaty = 0, wierzcholki = 0;

    const porzadek = [...kubelki.values()].sort((a, c) => this.nazwyWarstw.indexOf(a.warstwa) - this.nazwyWarstw.indexOf(c.warstwa));
    for (const k of porzadek) {
      const m = this.materialy.dla(k.material);
      if (!m.znany) blad(uwagi, `materiał „${k.material}” nie jest w MATERIALY — szary metal zastępczy`);
      for (let p = 0; p < k.paczki.length; p++) {
        const nW = k.wierzcholki[p];
        const buf = new Float32Array(nW * KROK);
        let idx = new Uint32Array(k.indeksy[p]);
        let w0 = 0, i0 = 0;
        let komorki = null;                // komórki fizyki, nad którymi siatka ma wierzchołki (null — bez przypięcia)
        for (const c of k.paczki[p]) {
          const n = c.pos.length / 3;
          const { pos, nor, dane: dn, dane2: uk, idx: ci, kawalek: kw } = c;
          const km = c.komorka || null;
          for (let v = 0; v < n; v++) {
            let kk = -1;
            if (km) {
              kk = Math.round(km[v]);
              if (!(kk >= 0 && kk < KOMOREK_MAX)) kk = -1;
              else { if (!komorki) komorki = new Uint8Array(KOMOREK_MAX); komorki[kk] = 1; przypiete++; }
            }
            buf[(w0 + v) * KROK + 14] = kk;
          }
          for (let v = 0; v < n; v++) {
            const o = (w0 + v) * KROK;
            let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
            if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) { x = 0; y = 0; z = 0; naprawione.pozycje++; }
            buf[o] = x; buf[o + 1] = y; buf[o + 2] = z;
            if (!dobry) {
              if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z;
              if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z;
            }
            // normalna: jednostkowa; zerowa albo nieskończona → +Z (normalize(0) w shaderze = NaN → bloom na cały ekran)
            let nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
            const d2 = nx * nx + ny * ny + nz * nz;
            if (!(d2 > 1e-12) || !Number.isFinite(d2)) { nx = 0; ny = 0; nz = 1; naprawione.normalne++; }
            else if (Math.abs(d2 - 1) > 2e-3) { const s = 1 / Math.sqrt(d2); nx *= s; ny *= s; nz *= s; }
            buf[o + 3] = nx; buf[o + 4] = ny; buf[o + 5] = nz;
            // dane: ton −1…1, AO 0…1 (brak = odsłonięte), id płyty ≥ 0, rodzaj lica 0…4
            let ton = 0, ao = 1, id = 0, lico = 0;
            if (dn) {
              ton = dn[v * 4]; ao = dn[v * 4 + 1]; id = dn[v * 4 + 2]; lico = dn[v * 4 + 3];
              if (!Number.isFinite(ton)) { ton = 0; naprawione.dane++; }
              if (!Number.isFinite(ao)) { ao = 1; naprawione.dane++; }
              if (!(id >= 0) || !Number.isFinite(id)) { id = 0; naprawione.dane++; }
              if (!(lico >= 0 && lico <= 4)) { lico = 0; naprawione.dane++; }
            }
            buf[o + 6] = ton < -1 ? -1 : ton > 1 ? 1 : ton;
            buf[o + 7] = ao < 0 ? 0 : ao > 1 ? 1 : ao;
            buf[o + 8] = id;
            buf[o + 9] = Math.round(lico);
            // dane2: u, v [j.], odległość od krawędzi płyty ≥ 0 (brak = daleko), ziarno wzoru ≥ 0 (0 = bez układu)
            let u = 0, w = 0, kr = DALEKO_OD_KRAWEDZI, wzor = 0;
            if (uk) {
              u = uk[v * 4]; w = uk[v * 4 + 1]; kr = uk[v * 4 + 2]; wzor = uk[v * 4 + 3];
              if (!Number.isFinite(u) || !Number.isFinite(w)) { u = 0; w = 0; wzor = 0; naprawione.dane++; }
              if (!(kr >= 0) || !Number.isFinite(kr)) { kr = DALEKO_OD_KRAWEDZI; naprawione.dane++; }
              if (!(wzor >= 0) || !Number.isFinite(wzor)) { wzor = 0; naprawione.dane++; }
            }
            buf[o + 10] = u; buf[o + 11] = w;
            buf[o + 12] = kr > DALEKO_OD_KRAWEDZI ? DALEKO_OD_KRAWEDZI : kr;
            buf[o + 13] = Math.round(wzor);
            if (wzor >= 0.5) zUkladem++;
            // kawałek: środek i promień (bez pola — sam wierzchołek)
            if (kw && Number.isFinite(kw[v * 4]) && Number.isFinite(kw[v * 4 + 1]) && Number.isFinite(kw[v * 4 + 2]) && Number.isFinite(kw[v * 4 + 3])) {
              buf[o + 15] = kw[v * 4]; buf[o + 16] = kw[v * 4 + 1]; buf[o + 17] = kw[v * 4 + 2]; buf[o + 18] = kw[v * 4 + 3];
            } else {
              buf[o + 15] = x; buf[o + 16] = y; buf[o + 17] = z; buf[o + 18] = 0;
            }
          }
          for (let j = 0; j < ci.length; j += 3) {
            const a = ci[j], bb = ci[j + 1], cc = ci[j + 2];
            if (a >= n || bb >= n || cc >= n) { naprawione.indeksy++; continue; }   // trójkąt poza częścią — pominięty
            idx[i0++] = w0 + a; idx[i0++] = w0 + bb; idx[i0++] = w0 + cc;
          }
          w0 += n;
        }
        if (i0 !== idx.length) idx = idx.slice(0, i0);
        // trójkąty po kolumnach komórek (ix, potem iy): kopia wraku rysuje zakres kolumn swojego ciała
        let kolumny = null, starty = null;
        if (komorki && this._siatka) {
          const r = sortujPoKolumnach(idx, buf, this._siatka.nx, this._siatka.ny);
          idx = r.idx; kolumny = r.kolumny; starty = r.starty;
        }
        const g = new THREE.BufferGeometry();
        const ib = new THREE.InterleavedBuffer(buf, KROK);
        g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
        g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
        g.setAttribute('aDane', new THREE.InterleavedBufferAttribute(ib, 4, 6));
        g.setAttribute('aDane2', new THREE.InterleavedBufferAttribute(ib, 4, 10));
        g.setAttribute('aKomorka', new THREE.InterleavedBufferAttribute(ib, 1, 14));
        g.setAttribute('aKawalek', new THREE.InterleavedBufferAttribute(ib, 4, 15));
        g.setIndex(new THREE.BufferAttribute(idx, 1));
        const siatka = new THREE.Mesh(g, m.material);
        siatka.name = `${this.nazwa ? `${this.nazwa}:` : ''}${k.warstwa}/${k.material}${k.paczki.length > 1 ? `#${p}` : ''}`;
        siatka.userData.s3d = m.wartosci;
        siatka.userData.nosnik = k.nosnik;
        siatka.userData.warstwa = k.warstwa;
        siatka.userData.komorki = komorki;
        siatka.userData.kolumny = kolumny;
        siatka.userData.starty = starty;
        siatka.userData.s3dBaza = this.baza;
        siatka.userData.s3dWarstwa = KOD_WARSTWY[k.warstwa] ?? 0;   // styl 2 złomu: powłoka / wnętrze (materialy.js)
        siatka.renderOrder = kolejnoscWarstwy(k.warstwa);
        siatka.castShadow = true;
        siatka.receiveShadow = true;
        siatka.frustumCulled = false;      // okręt i tak jest w kadrze; rozgrzewka i kamera cienia nie mogą go odciąć
        siatka.matrixAutoUpdate = false;   // siatka stoi w zerze swojej warstwy
        this.warstwy[k.warstwa].add(siatka);
        this.siatki.push(siatka);
        const t = idx.length / 3;
        trojkaty += t; wierzcholki += nW;
        stWarstw[k.warstwa].trojkaty += t;
        stWarstw[k.warstwa].siatki++;
      }
    }

    if (!(max[0] > min[0])) { min[0] = min[1] = min[2] = -1; max[0] = max[1] = max[2] = 1; }
    this.bounds = { min, max };
    this.wysokosc = Math.max(20, max[2] - min[2]);
    // jawna kula i pudło każdej geometrii = obrys okrętu (bez przeglądania bufora przez three)
    const srodek = new THREE.Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    const r = Math.sqrt((max[0] - min[0]) ** 2 + (max[1] - min[1]) ** 2 + (max[2] - min[2]) ** 2) / 2;
    for (const s of this.siatki) {
      s.geometry.boundingSphere = new THREE.Sphere(srodek.clone(), r);
      s.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(min[0], min[1], min[2]), new THREE.Vector3(max[0], max[1], max[2]));
    }
    if (naprawione.normalne) blad(uwagi, `normalne zerowe albo nieskończone: ${naprawione.normalne} (zastąpione +Z)`);
    if (naprawione.pozycje) blad(uwagi, `pozycje nieskończone: ${naprawione.pozycje} (zastąpione zerem)`);
    if (naprawione.indeksy) blad(uwagi, `trójkąty z indeksem poza częścią: ${naprawione.indeksy} (pominięte)`);
    if (naprawione.dane) blad(uwagi, `pola aDane poza zakresem: ${naprawione.dane} (poprawione)`);

    this._stat = { trojkaty, wierzcholki, siatki: this.siatki.length, czesci: policzone, warstwy: stWarstw, naprawione, uwagi, zUkladem, przypiete };
    this._utworzKopie();
    this._utworzBryly();
    this._utworzPlyty();
    this._zastosujRozbior();
    this.grupa.updateMatrixWorld(true);
    return this.statystyki();
  }

  /**
   * Drugi okręt z tą samą geometrią co `wzor` (atrybuty i indeks wspólne, bez kopii danych na GPU): własne siatki,
   * kopie wraków i odłamków, własna `baza` w buforze stanu. Zwraca statystyki.
   * @param {OkretObraz} wzor
   */
  zbudujZ(wzor) {
    this.zwolnijSiatki();
    this._siatka = wzor._siatka ? { ...wzor._siatka } : null;
    this._wspolna = true;
    for (const w of wzor.siatki) {
      const s = new THREE.Mesh(geometriaZ(w.geometry), w.material);
      s.name = `${this.nazwa ? `${this.nazwa}:` : ''}${w.name.replace(/^[^:]*:/, '')}`;
      s.userData = { ...w.userData, s3dBaza: this.baza };
      s.castShadow = true; s.receiveShadow = true; s.frustumCulled = false; s.matrixAutoUpdate = false;
      s.renderOrder = kolejnoscWarstwy(w.userData.warstwa);
      this.warstwy[w.userData.warstwa].add(s);
      this.siatki.push(s);
    }
    this.bounds = { min: wzor.bounds.min.slice(), max: wzor.bounds.max.slice() };
    this.wysokosc = wzor.wysokosc;
    this._stat = { ...wzor._stat, warstwy: { ...wzor._stat.warstwy }, uwagi: [] };
    this._utworzKopie();
    this._utworzBryly();
    this._utworzPlyty();
    for (const w of this.nazwyWarstw) this.warstwy[w].visible = wzor.warstwy[w].visible;
    this.rozbior = -1;
    this.ustawRozbior(wzor.rozbior);
    this.grupa.updateMatrixWorld(true);
    return this.statystyki();
  }

  /** Kopie siatek z przypięciem: WRAKI_MAX slotów wraków + jedna kopia odłamków (własne geometrie na wspólnych danych). */
  _utworzKopie() {
    for (const s of this.siatki) {
      if (!s.userData.komorki) continue;
      for (let k = 1; k <= WRAKI_MAX; k++) {
        const kopia = new THREE.Mesh(geometriaZ(s.geometry), s.material);
        kopia.name = `${s.name}@wrak${k}`;
        kopia.userData = { s3d: s.userData.s3d, slot: k, s3dCialo: CIALO_BRAK, s3dBaza: this.baza, s3dWarstwa: s.userData.s3dWarstwa ?? 0, warstwa: s.userData.warstwa, nosnik: s.userData.nosnik, oryginal: s };
        kopia.renderOrder = kolejnoscWarstwy(s.userData.warstwa);
        kopia.castShadow = true;
        kopia.receiveShadow = true;
        kopia.frustumCulled = false;
        kopia.matrixAutoUpdate = false;
        kopia.visible = false;
        s.parent.add(kopia);
        this.kopie.push(kopia);
      }
      const odl = new THREE.Mesh(geometriaZ(s.geometry), s.material);
      odl.name = `${s.name}@odlamki`;
      odl.userData = { s3d: s.userData.s3d, s3dCialo: CIALO_BRAK, s3dBaza: this.baza, s3dTryb: 1, s3dWarstwa: s.userData.s3dWarstwa ?? 0, warstwa: s.userData.warstwa, nosnik: s.userData.nosnik, oryginal: s };
      odl.renderOrder = kolejnoscWarstwy(s.userData.warstwa);
      odl.castShadow = true;
      odl.receiveShadow = true;
      odl.frustumCulled = false;
      odl.matrixAutoUpdate = false;
      odl.visible = false;
      s.parent.add(odl);
      this.odlamki.push(odl);
    }
  }

  /**
   * Kopie BRYŁ-WRAKÓW: jedna na siatkę z przypięciem, materiał `materialy.dwustronny` (tryb 2, macierz = rama), WŁASNY
   * INDEKS (pojemność = indeks siatki): przy zmianie złomu kopia dostaje tylko trójkąty komórek żywych brył (trójkąty
   * siatki są posortowane po komórkach — `userData.starty`), więc nie rysuje zwiniętych trójkątów reszty okrętu.
   */
  _utworzBryly() {
    const dw = this.materialy && typeof this.materialy.dwustronny === 'function' ? (m) => this.materialy.dwustronny(m) : (m) => m;
    for (const s of this.siatki) {
      if (!s.userData.komorki) continue;
      for (let i = 0; i < BRYLY_KOPIE; i++) {
        const g = geometriaZ(s.geometry);
        const ia = new THREE.BufferAttribute(new Uint32Array(s.geometry.index.count), 1);
        g.setIndex(ia);
        g.setDrawRange(0, 0);
        const b = new THREE.Mesh(g, dw(s.material));
        b.name = `${s.name}@bryly${i}`;
        b.userData = { s3d: s.userData.s3d, s3dCialo: CIALO_BRAK, s3dBaza: this.baza, s3dTryb: 2, s3dWarstwa: s.userData.s3dWarstwa ?? 0, ciag: i, warstwa: s.userData.warstwa, nosnik: s.userData.nosnik, oryginal: s, trojkaty: 0 };
        b.renderOrder = kolejnoscWarstwy(s.userData.warstwa);
        b.castShadow = true;
        b.receiveShadow = true;
        b.frustumCulled = false;
        b.matrixAutoUpdate = false;
        b.visible = false;
        s.parent.add(b);
        this.bryly.push(b);
      }
    }
  }

  /**
   * Styl 4: siatki GRUBYCH PŁYT sterty (`materialy.plyty`, wzorzec `wzorPlyty`) — slot 0 (ciało 0 okrętu), sloty 1 …
   * WRAKI_MAX (wraki jak kopie ciał) i kopia brył (tryb 2, macierz = rama). Instancje = komórki listy płyt okrętu
   * (`_listaPlyt`); shader rysuje w kopii ciała płyty z podporą w tym ciele, w kopii brył — płyty stosów, które odpadły.
   * W warstwie pancerza (rozbiór i widoczność jak pancerz). Bez materiału płyt — nic.
   */
  _utworzPlyty() {
    // styl 5: arkusze (osobny materiał i wzorzec, ta sama lista instancji); style 1–4 — płyty stylu 4
    const ark = !!(this.materialy && this.materialy.arkusze && this.materialy.zlomStyl && this.materialy.zlomStyl.value === 5);
    this._arkusze = ark;
    const mp = this.materialy && (ark ? this.materialy.arkusze : this.materialy.plyty);
    if (!mp || !this.siatki.some((s) => s.userData.komorki)) return;
    const wz = ark ? wzorArkusza() : wzorPlyty();
    const wartosci = this.materialy.dla('pancerz').wartosci;
    const rodzic = this.warstwy.pancerz || this.grupa;
    for (let j = 0; j <= WRAKI_MAX + 1; j++) {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', wz.position);
      g.setAttribute('normal', wz.normal);
      g.setAttribute('aPlyta', wz.aPlyta);
      g.setIndex(wz.index);
      g.instanceCount = 0;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const m = new THREE.Mesh(g, mp.material);
      const bryly = j === WRAKI_MAX + 1;
      m.name = `${this.nazwa ? `${this.nazwa}:` : ''}${ark ? 'arkusze' : 'plyty'}@${bryly ? 'bryly' : j === 0 ? 'okret' : `wrak${j}`}`;
      m.userData = { s3d: wartosci, slot: bryly ? -1 : j, s3dCialo: j === 0 ? 0 : CIALO_BRAK, s3dBaza: this.baza, s3dTryb: bryly ? 2 : 0, warstwa: 'pancerz', maPlyty: false };
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.visible = false;
      rodzic.add(m);
      this.plyty.push(m);
    }
  }

  /**
   * Styl 4: lista komórek instancji płyt okrętu (złom z podporą, potem stosy-bryły — `ZlomOkretu.listaPlyt`) do bufora
   * `materialy.plyty.lista` od bazy okrętu, liczba instancji i to, które siatki płyt mają co rysować. Bez alokacji
   * (poza pierwszym wołaniem).
   */
  _listaPlyt(st) {
    const mp = this.materialy && this.materialy.plyty, zl = st.zlom;
    if (!mp || !this.plyty.length) return;
    let n = 0, nZl = 0, nSt = 0;
    if (zl && zl.wlaczony && (zl.styl === 4 || zl.styl === 5)) {
      const L = mp.lista.tablica;
      const sub = this._podListy && this._podListy.length >= st.cialo.length ? this._podListy : (this._podListy = new Float32Array(st.cialo.length));
      nZl = zl.listaPlyt(sub, LOS.ZLOM);
      for (let i = 0; i < nZl; i++) L[this.baza + i] = sub[i];
      nSt = zl.listaPlyt(sub, LOS.BRYLA_ZE_ZLOMU);
      for (let i = 0; i < nSt; i++) L[this.baza + nZl + i] = sub[i];
      n = nZl + nSt;
      if (n > 0) { mp.lista.atrybut.addUpdateRange(this.baza, n); mp.lista.atrybut.needsUpdate = true; }
    }
    this._ilePlyt = n;
    for (const m of this.plyty) {
      m.geometry.instanceCount = this._rozgrzewka ? Math.max(1, n) : n;
      const j = m.userData.slot;
      if (j < 0) { m.userData.maPlyty = nSt > 0; continue; }
      if (j > 0) m.userData.s3dCialo = this._sloty[j] > 0 ? this._sloty[j] : CIALO_BRAK;
      m.userData.maPlyty = nZl > 0 && (j === 0 || this._sloty[j] > 0);
    }
  }

  /**
   * Rozgrzewka (strona, przed kompilacją i w klatkach pod kurtyną): kopie brył widoczne w pełnym zakresie — ich
   * pipeline'y (pass sceny i cienia — dziś te same co ciała, zapas na własny materiał brył) powstają przed odsłonięciem. Bez brył w stanie shader zwija
   * wszystkie wierzchołki (nic nie widać). `false` — zakresy wracają ze stanu.
   */
  rozgrzewka(wl) {
    this._rozgrzewka = !!wl;
    for (const b of this.bryly) {
      // indeks kopii to zera (zdegenerowane trójkąty) albo trójkąty brył — rysunek bez obrazu, pipeline powstaje
      if (wl) { b.geometry.setDrawRange(0, 3); b.visible = true; }
      else b.visible = false;
    }
    // siatki płyt (styl 4): co najmniej jedna instancja (bez płyt w stanie shader zwija ją do punktu) — pipeline'y passa i cienia
    for (const m of this.plyty) {
      if (wl) { m.geometry.instanceCount = Math.max(1, this._ilePlyt); m.visible = true; }
      else { m.geometry.instanceCount = this._ilePlyt; m.visible = false; }
    }
    if (!wl) { this._wersjaZlomu = -1; if (this._stanZrodlo) this.ustawPozy(this._rama, this._czas); }
  }

  /**
   * Stan fizyki okrętu → obraz (`StanCiala` z `fizyka/cialo.js`). Wołać po `stan()`, w klatce, w której fizyka kroczyła.
   * Co wołanie: wiersze komórek do bufora shadera (wgniecenia zmieniają się w każdym kroku). Przy nowej wersji mapy
   * komórek: sloty wraków, zakresy kolumn ciał, widoczność kopii. Potem pozy (`ustawPozy` z ostatnią ramą). Bez alokacji
   * (poza rzadkim powiększeniem tablic na ciała). Zwraca true, gdy obraz się zmienił (mapa cienia do odświeżenia).
   * @param {object} st  StanCiala
   * @param {{ c: number, s: number, tx: number, ty: number } | null} [rama]
   * @param {{ liczbaCial: number, ciala: object[] } | null} [pozy]  pozy OBRAZU ciał (`fizyka/gladko.js` — interpolacja
   *   między krokami); bez — pozy ze stanu (`st.ciala`)
   * @param {Float32Array} [przesun]  pole wgnieceń OBRAZU (filtr `gladko.js`); bez — `st.przesun`
   */
  ustawStan(st, rama = this._rama, pozy = this._pozy, przesun = undefined) {
    if (st !== this._stanZrodlo) { this._stanZrodlo = st; this._wersja = undefined; this._sloty.fill(0); }   // nowe ciało (reset)
    // skala okrętu (`fizyka/skala.js`): pozy ciał mają (c, s) × k, macierz siatki dokłada k w osi Z
    this._skala = st.skala > 0 ? st.skala : 1;
    const N = st.cialo.length;
    const sk = this.materialy.stanKomorek;
    if ((this.baza + N) * WIERSZE * 4 > sk.tablica.length) throw new Error(`OkretObraz: ${this.baza} + ${N} komórek nie mieści się w buforze stanu`);
    if (!this._tmpZgniot || this._tmpZgniot.length < 2 * N) this._tmpZgniot = new Float32Array(2 * N);
    this.gMax = zapiszKomorki(st, sk.tablica, this.baza, this._tmpZgniot, przesun ? { przesun } : undefined);
    sk.atrybut.needsUpdate = true;
    // stopnie zniszczenia (`fizyka/rany.js`): bufor ran tylko przy zmianie (nowe ciało, nowa wersja ran); bez ran — zera
    const sr = this.materialy.stanRan;
    if (sr && (st !== this._ranyZrodlo || (st.wersjaRan | 0) !== this._wersjaRan)) {
      this._ranyZrodlo = st; this._wersjaRan = st.wersjaRan | 0;
      zapiszRany(st, sr.tablica, this.baza);
      sr.atrybut.addUpdateRange(this.baza * 4, N * 4); sr.atrybut.needsUpdate = true;
    }
    this._pozy = pozy || null;
    let zmiana = true;
    const zl = st.zlom || null;
    if (st.wersja !== this._wersja || (zl && zl.wersja !== this._wersjaZlomu)) {
      this._wersja = st.wersja;
      this._przeliczZakresy(st, N);
    }
    this.ustawPozy(rama, this._czas, this._pozy);
    return zmiana;
  }

  /**
   * Przy nowej mapie komórek albo nowym złomie: bufory złomu i tabela brył na GPU, sloty wraków, zakresy kolumn ciał
   * (z ich złomem), widoczność kopii, ciągi kolumn brył. Bez alokacji.
   */
  _przeliczZakresy(st, N) {
    const zl = st.zlom || null;
    if (zl) {
      this._wersjaZlomu = zl.wersja;
      const mz = this.materialy.zlomKomorek, mb = this.materialy.bryly;
      if (mz && mb) {
        // na GPU tylko zakres tego okrętu (dwa okręty dzielą bufory; three wysyła każdy zakres osobno i czyści listę)
        zl.zapiszZlom(mz.tablica, this.baza);
        mz.atrybut.addUpdateRange(this.baza * WIERSZE_ZLOMU * 4, zl.N * WIERSZE_ZLOMU * 4); mz.atrybut.needsUpdate = true;
        zl.zapiszBryly(mb.tablica);
        mb.atrybut.addUpdateRange(zl.bazaBryl * WIERSZE_BRYLY * 4, zl.M * WIERSZE_BRYLY * 4); mb.atrybut.needsUpdate = true;
      }
      this._wersjaBryl = zl.wersjaBryl | 0; zl._bZm0 = Infinity; zl._bZm1 = -1;
    }
    this._przydzielSloty(st, N);
    this._zakresyCial(st, N);
    for (const kopia of this.kopie) {
      const k = this._sloty[kopia.userData.slot], kom = kopia.userData.oryginal.userData.komorki;
      kopia.userData.s3dCialo = k > 0 ? k : CIALO_BRAK;
      let ma = false;
      if (k > 0 && k < st.liczbaCial && st.ciala[k].zywe > 0) {
        for (let c = 0; c < N; c++) if (st.cialo[c] === k && kom[c]) { ma = true; break; }
      }
      kopia.visible = ma && this._zakres(kopia, k);
    }
    for (const s of this.siatki) if (s.userData.komorki) s.visible = this._zakres(s, 0);
    this._indeksBryl(st, N);
    this._listaPlyt(st);
  }

  /** Tabela brył po odbiciach: zapis wierszy i wysyłka tylko zakresu zmienionych (`zl._bZm0 … _bZm1`). */
  _wyslijBryly(zl) {
    this._wersjaBryl = zl.wersjaBryl | 0;
    const mb = this.materialy.bryly;
    if (mb && zl._bZm1 >= zl._bZm0) {
      zl.zapiszBryly(mb.tablica);
      const W = WIERSZE_BRYLY * 4;
      mb.atrybut.addUpdateRange((zl.bazaBryl + zl._bZm0) * W, (zl._bZm1 - zl._bZm0 + 1) * W); mb.atrybut.needsUpdate = true;
    }
    zl._bZm0 = Infinity; zl._bZm1 = -1;
  }

  /**
   * Indeks kopii brył: trójkąty komórek ŻYWYCH brył (los BRYLA / BRYLA_ZE_ZLOMU) skopiowane z indeksu siatki (trójkąty
   * komórki są ciągłe — `userData.starty`), zakres rysowania = ich liczba, na GPU tylko zapisana część. Bez alokacji.
   */
  _indeksBryl(st, N) {
    const zl = st.zlom;
    const nx = st.nx, ny = st.ny;
    const lista = this._komBryl || (this._komBryl = new Int32Array(N));
    let n = 0;
    if (zl && zl.wlaczony) {
      for (let c = 0; c < N; c++) {
        const los = zl.los[c];
        if ((los !== LOS.BRYLA && los !== LOS.BRYLA_ZE_ZLOMU) || st.cialo[c] !== -1) continue;
        const b = zl.bryla[c];
        if (b < 0 || !zl.b.zywa[b]) continue;
        const ix = c % nx;
        lista[n++] = ix * ny + (c - ix) / nx;          // klucz sortowania trójkątów (kolumna, wiersz)
      }
    }
    // styl 2: siatki SAMEGO wnętrza (systemy, rdzeń; szkielet ma pas pod pokładem w górnej bryle) nie rysują w kopii brył
    // komórek, których wnętrze siedzi przy ścianie krateru (shader i tak zwinąłby te trójkąty)
    const styl2 = !!(zl && zl.wlaczony && zl.styl >= 2);
    for (const b of this.bryly) {
      const s = b.userData.oryginal, starty = s.userData.starty || s.userData.oryginal?.userData.starty;
      const zrodlo = s.geometry.index.array, ia = b.geometry.index, cel = ia.array;
      const tylkoWnetrze = styl2 && (b.userData.s3dWarstwa ?? 0) >= KOD_WARSTWY.systemy;
      let m = 0;
      if (starty) {
        for (let i = 0; i < n; i++) {
          const q = lista[i];
          if (tylkoWnetrze) {
            const c = (q % ny) * nx + (q - (q % ny)) / ny;            // klucz (kolumna, wiersz) → komórka
            if (zl.los[c] === LOS.BRYLA && zl.podpora[c] >= 0) continue;
          }
          const t0 = starty[q] * 3, t1 = starty[q + 1] * 3;
          if (t1 > t0) { cel.set(zrodlo.subarray(t0, t1), m); m += t1 - t0; }
        }
      }
      b.userData.trojkaty = m / 3;
      if (m > 0) { ia.clearUpdateRanges(); ia.addUpdateRange(0, m); ia.needsUpdate = true; }
      if (!this._rozgrzewka) b.geometry.setDrawRange(0, m);
    }
  }

  /** Pole wgnieceń OBRAZU (`fizyka/gladko.js` — filtr i interpolacja co klatkę) → bufor shadera. Bez alokacji. */
  ustawWgniecenia(przesun) {
    const st = this._stanZrodlo;
    if (!st || !this._tmpZgniot) return false;
    const sk = this.materialy.stanKomorek;
    this.gMax = zapiszKomorki(st, sk.tablica, this.baza, this._tmpZgniot, { przesun });
    sk.atrybut.needsUpdate = true;
    return true;
  }

  /** Źródło póz: pozy obrazu (gdy obejmują wszystkie ciała stanu) albo stan. */
  _zrodloPoz(st) {
    const p = this._pozy;
    return p && p.liczbaCial >= st.liczbaCial ? p : st;
  }

  /**
   * Pozy siatek w RAMIE obrazu (co klatkę: kopie ciał jadą z ciałami, odłamki z ramą) i zakres kopii odłamków przy
   * zegarze `czas` [s]. Bez alokacji.
   * @param {{ c: number, s: number, tx: number, ty: number } | null} rama  null — rama ciała 0 (okręt w kadrze)
   * @param {number} [czas]  zegar obrazu [s]
   * @param {{ liczbaCial: number, ciala: object[] } | null} [pozy]  pozy OBRAZU ciał (bez argumentu — ostatnie podane)
   */
  ustawPozy(rama, czas = this._czas, pozy) {
    this._rama = rama || null;
    this._czas = czas;
    if (pozy !== undefined) this._pozy = pozy || null;
    const st = this._stanZrodlo;
    if (!st) return false;
    let zmiana = false;
    const zl = st.zlom || null;
    // złom zmieniony bez nowego stanu (budżet brył usunął bryłę) — bufory i zakresy
    if (zl && zl.wersja !== this._wersjaZlomu) { this._przeliczZakresy(st, st.cialo.length); zmiana = true; }
    // odbicia kawałków (`fizyka/odbicia.js`): zmienione same wiersze tabeli brył — na GPU tylko ich zakres
    else if (zl && (zl.wersjaBryl | 0) !== this._wersjaBryl) { this._wyslijBryly(zl); zmiana = true; }
    const sp = this._zrodloPoz(st);
    const ramaR = rama || this._ramaCiala0(sp);
    const p = this._poza;
    // siatki okrętu: ciało 0
    const zyje0 = st.liczbaCial > 0 && st.ciala[0].zywe > 0;
    for (const s of this.siatki) {
      if (!s.userData.komorki) continue;
      if (!zyje0) { if (s.visible) { s.visible = false; zmiana = true; } continue; }
      if (pozaWRamie(sp, 0, ramaR, p) && this._macierz(s, p, s.position.z, this._skala)) zmiana = true;
    }
    let wraki = 0;
    for (const kopia of this.kopie) {
      if (!kopia.visible) continue;
      if (!pozaWRamie(sp, kopia.userData.s3dCialo, ramaR, p)) { kopia.visible = false; continue; }
      if (this.kozly && this.kozly.poza(kopia.userData.s3dCialo, czas, this._koz)) { this._macierzKozla(kopia, p, kopia.userData.oryginal.position.z, this._skala, this._koz); zmiana = true; }
      else if (this._macierz(kopia, p, kopia.userData.oryginal.position.z, this._skala)) zmiana = true;
      wraki++;
    }
    this._wrakiWidoczne = wraki;
    // odłamki: komórki martwe od mniej niż życia kawałka → zakres kolumn; macierz = rama (kawałki liczą się w świecie)
    const N = st.cialo.length, nx = st.nx;
    let ix0 = 1 << 30, ix1 = -1;
    const sm = st.smierc;
    const losy = zl && zl.wlaczony ? zl.los : null;
    const zw = st.zerwanie || null;                           // stopnie zniszczenia: płyty zerwane z żywej komórki
    let martweOdl = false;                                    // same płyty żywych — kopie siatek wnętrza niepotrzebne
    for (let k = 0; k < N; k++) {
      let t;
      const zywa = zw && st.cialo[k] >= 0;
      if (zywa) t = czas - zw[k * 4];
      else {
        if (st.cialo[k] !== -1) continue;
        if (losy && losy[k] !== LOS.PLATKI) continue;        // złom i bryły nie są płatkami
        t = czas - sm[k * 4];
      }
      if (!(t >= -1e-3 && t < ZYCIE_ODLAMKOW)) continue;      // czas śmierci w buforze jest float32
      if (!zywa) martweOdl = true;
      const ix = k % nx;
      if (ix < ix0) ix0 = ix;
      if (ix > ix1) ix1 = ix;
    }
    this._odlIx0 = ix1 >= 0 ? ix0 : -1; this._odlIx1 = ix1;
    p.c = ramaR.c; p.s = ramaR.s; p.tx = ramaR.tx; p.ty = ramaR.ty;
    for (const odl of this.odlamki) {
      const byla = odl.visible;
      odl.visible = ix1 >= 0 && (martweOdl || (odl.userData.s3dWarstwa ?? 0) <= KOD_WARSTWY.emisja) && this._zakresKolumn(odl, ix0, ix1, st);
      if (odl.visible !== byla) zmiana = true;
      if (odl.visible) { this._macierz(odl, p, odl.userData.oryginal.position.z); zmiana = true; }   // kawałki lecą: cień co klatkę
    }
    // bryły-wraki: kopia z własnym indeksem (trójkąty żywych brył); macierz = rama (bryły liczą się w świecie); cień
    // odświeżany, gdy któraś żywa bryła jest w kuli cienia (dalej jej ruch nie zmienia mapy cienia)
    let brylyWidac = false;
    for (const b of this.bryly) {
      const byla = b.visible;
      b.visible = this._rozgrzewka || b.userData.trojkaty > 0;
      if (b.visible !== byla) zmiana = true;
      if (b.visible) { this._macierz(b, p, b.userData.oryginal.position.z); brylyWidac = true; }
    }
    // płyty sterty (styl 4): slot 0 i wraki — poza ciała (jak kopie), kopia brył — rama (płyty liczą ruch brył same)
    for (const m of this.plyty) {
      const byla = m.visible;
      if (this._rozgrzewka) m.visible = true;
      else if (!m.userData.maPlyty) m.visible = false;
      else if (m.userData.slot < 0) { m.visible = true; this._macierz(m, p, 0); }
      else {
        const c = m.userData.slot === 0 ? 0 : m.userData.s3dCialo;
        m.visible = (c === 0 ? zyje0 : c !== CIALO_BRAK) && pozaWRamie(sp, c, ramaR, _pozaPl);
        if (m.visible) {
          if (c > 0 && this.kozly && this.kozly.poza(c, czas, this._koz)) this._macierzKozla(m, _pozaPl, 0, this._skala, this._koz);
          else this._macierz(m, _pozaPl, 0, this._skala);
        }
      }
      if (m.visible || m.visible !== byla) zmiana = true;
    }
    this._brylyCien = brylyWidac && !this._rozgrzewka && this._brylyWKuliCienia(zl, ramaR, czas);
    if (this._brylyCien) zmiana = true;
    return zmiana;
  }

  /** Czy któraś żywa bryła (kula bryły w ramie obrazu) przecina kulę cienia (`kulaCienia`; null — tak). */
  _brylyWKuliCienia(zl, rama, czas) {
    if (!zl) return false;
    const k = this.kulaCienia;
    if (!k) return true;
    const P = this._pBryly || (this._pBryly = [0, 0, 0]);
    const b = zl.b;
    for (let i = 0; i < zl.M; i++) {
      // dolne bryły stylu 2 lecą pod kadłubem: ich cień pada pod okręt (kamera go nie widzi) — nie odświeżają mapy cienia
      if (!b.zywa[i] || b.dolna[i]) continue;
      zl.pozycjaBryly(i, czas, P);
      const X = rama.c * P[0] - rama.s * P[1] + rama.tx, Y = rama.s * P[0] + rama.c * P[1] + rama.ty, Z = P[2] - k.z;
      const r = k.r + b.r[i];
      if (X * X + Y * Y + Z * Z < r * r) return true;
    }
    return false;
  }

  /**
   * Obrys (`out`) powiększony o kule ŻYWYCH brył w ramie obrazu (głębia kamery: bryły odlatujące wysoko nie wychodzą
   * poza bryłę głębi). Bez brył — bez zmian.
   */
  obrysBryl(out, rama = this._rama, czas = this._czas) {
    const st = this._stanZrodlo, zl = st && st.zlom;
    if (!zl) return out;
    const sp = this._zrodloPoz(st);
    const R = rama || this._ramaCiala0(sp);
    const P = this._pBryly || (this._pBryly = [0, 0, 0]);
    const b = zl.b;
    for (let i = 0; i < zl.M; i++) {
      if (!b.zywa[i]) continue;
      zl.pozycjaBryly(i, czas, P);
      const X = R.c * P[0] - R.s * P[1] + R.tx, Y = R.s * P[0] + R.c * P[1] + R.ty, Z = P[2], r = b.r[i];
      if (X - r < out.min[0]) out.min[0] = X - r; if (X + r > out.max[0]) out.max[0] = X + r;
      if (Y - r < out.min[1]) out.min[1] = Y - r; if (Y + r > out.max[1]) out.max[1] = Y + r;
      if (Z - r < out.min[2]) out.min[2] = Z - r; if (Z + r > out.max[2]) out.max[2] = Z + r;
    }
    return out;
  }

  /**
   * MIARA „CO ZOSTAJE”: trójkąty komórek zabitych (geometria nad martwymi komórkami szablonu, `trKom` — trójkąty na
   * komórkę) i ich część RYSOWANA teraz: złom (podpora żyje w ciele z obrazem), bryły (żywe), płatki (w życiu kawałka).
   * @param {ArrayLike<number>} trKom
   */
  miaraZlomu(trKom, czas = this._czas) {
    const st = this._stanZrodlo;
    const w = { zabite: 0, rysowane: 0, zlom: 0, bryly: 0, platki: 0, udzial: 0 };
    if (!st) return w;
    const zl = st.zlom && st.zlom.wlaczony ? st.zlom : null;
    const N = st.cialo.length, L = st.liczbaCial;
    for (let k = 0; k < N; k++) {
      if (st.cialo[k] !== -1) continue;
      const t = trKom[k] || 0;
      if (!t) continue;
      w.zabite += t;
      const los = zl ? zl.los[k] : LOS.PLATKI;
      if (los === LOS.ZLOM) {
        const c = st.cialo[zl.podpora[k]];
        let ma = c === 0 && L > 0 && st.ciala[0].zywe > 0;
        if (c > 0) for (let j = 1; j <= WRAKI_MAX; j++) if (this._sloty[j] === c) { ma = true; break; }
        if (ma) { w.rysowane += t; w.zlom += t; }
      } else if (los === LOS.BRYLA || los === LOS.BRYLA_ZE_ZLOMU) {
        if (zl.bryla[k] >= 0 && zl.b.zywa[zl.bryla[k]]) { w.rysowane += t; w.bryly += t; }
      } else if (los === LOS.PLATKI) {
        const tt = czas - st.smierc[k * 4];
        if (tt >= -1e-3 && tt < NASTAWY_ZYWE.zycieMax) { w.rysowane += t; w.platki += t; }
      }
    }
    w.udzial = w.zabite ? w.rysowane / w.zabite : 0;
    return w;
  }

  /** Rama ciała 0 (odwrotność jego pozy) — obraz w układzie okrętu, jak przed dwoma okrętami. */
  _ramaCiala0(st) {
    const r = st.ciala[0];
    const q = this._ramaTmp || (this._ramaTmp = { c: 1, s: 0, tx: 0, ty: 0 });
    if (!r) { q.c = 1; q.s = 0; q.tx = 0; q.ty = 0; return q; }
    q.c = r.c; q.s = -r.s;
    q.tx = -(r.c * r.tx + r.s * r.ty);
    q.ty = -(-r.s * r.tx + r.c * r.ty);
    return q;
  }

  /**
   * Macierz siatki = obrót o (c, s) wokół Z + przesunięcie (tx, ty, z·k). Okręt w skali k (`fizyka/skala.js`) ma w (c, s)
   * już k, a `k` dokłada je w osi Z (skala jednorodna). Zwraca true, gdy się zmieniła.
   */
  _macierz(m, p, z, k = 1) {
    const e = m.matrix.elements, zk = z * k;
    if (e[0] === p.c && e[1] === p.s && e[12] === p.tx && e[13] === p.ty && e[14] === zk && e[5] === p.c && e[10] === k && e[2] === 0 && e[6] === 0 && e[8] === 0) return false;
    e[0] = p.c; e[1] = p.s; e[2] = 0; e[3] = 0;
    e[4] = -p.s; e[5] = p.c; e[6] = 0; e[7] = 0;
    e[8] = 0; e[9] = 0; e[10] = k; e[11] = 0;
    e[12] = p.tx; e[13] = p.ty; e[14] = zk; e[15] = 1;
    m.matrixWorldNeedsUpdate = true;
    return true;
  }

  /**
   * Macierz siatki koziołkującego wraku: poza ciała (obrót o (c, s) wokół Z, przesunięcie (tx, ty, z·k)) × kozioł
   * w układzie modelu (`K` — r wierszami, t; v' = r·v + t). Zawsze zapisuje (kozioł się rusza).
   */
  _macierzKozla(m, p, z, k, K) {
    const e = m.matrix.elements, r = K.r, t = K.t;
    // A = [[c, −s, 0], [s, c, 0], [0, 0, k]]; M = A · r; T = A · t + (tx, ty, z·k)
    for (let j = 0; j < 3; j++) {
      const r0 = r[j], r1 = r[3 + j], r2 = r[6 + j];          // kolumna j macierzy r
      e[j * 4] = p.c * r0 - p.s * r1; e[j * 4 + 1] = p.s * r0 + p.c * r1; e[j * 4 + 2] = k * r2; e[j * 4 + 3] = 0;
    }
    e[12] = p.c * t[0] - p.s * t[1] + p.tx; e[13] = p.s * t[0] + p.c * t[1] + p.ty; e[14] = k * t[2] + z * k; e[15] = 1;
    m.matrixWorldNeedsUpdate = true;
    return true;
  }

  /** Kolumny komórek ciała k (przy zmianie mapy komórek) i pudło komórek w układzie okrętu. */
  _zakresyCial(st, N) {
    const L = st.liczbaCial;
    if (this._ixMin.length < L) {
      const n = Math.max(64, L * 2);
      this._ixMin = new Int16Array(n); this._ixMax = new Int16Array(n); this._pudlo = new Float32Array(n * 4);
    }
    this._ixMin.fill(-1, 0, L); this._ixMax.fill(-1, 0, L);
    const P = this._pudlo;
    for (let k = 0; k < L; k++) { P[k * 4] = Infinity; P[k * 4 + 1] = Infinity; P[k * 4 + 2] = -Infinity; P[k * 4 + 3] = -Infinity; }
    const nx = st.nx;
    for (let c = 0; c < N; c++) {
      const k = st.cialo[c];
      if (k < 0 || k >= L) continue;
      const ix = c % nx, iy = (c - ix) / nx;
      if (this._ixMin[k] < 0 || ix < this._ixMin[k]) this._ixMin[k] = ix;
      if (ix > this._ixMax[k]) this._ixMax[k] = ix;
      const x = st.X0 + ix * st.cs, y = st.Y0 + iy * st.cs;
      if (x < P[k * 4]) P[k * 4] = x;
      if (y < P[k * 4 + 1]) P[k * 4 + 1] = y;
      if (x + st.cs > P[k * 4 + 2]) P[k * 4 + 2] = x + st.cs;
      if (y + st.cs > P[k * 4 + 3]) P[k * 4 + 3] = y + st.cs;
    }
    // złom przy ranie rysuje kopia ciała PODPORY: jego kolumny wchodzą do zakresu tego ciała
    const zl = st.zlom;
    if (zl && zl.wlaczony) {
      for (let c = 0; c < N; c++) {
        if (!zl.wStosie(c) || st.cialo[c] !== -1) continue;          // złom tarana; styl 2 — też wnętrze brył przy ścianie
        const k = st.cialo[zl.podpora[c]];
        if (k < 0 || k >= L) continue;
        const ix = c % nx;
        if (this._ixMin[k] < 0 || ix < this._ixMin[k]) this._ixMin[k] = ix;
        if (ix > this._ixMax[k]) this._ixMax[k] = ix;
      }
    }
  }

  /** Zakres rysowania siatki `m` = kolumny ciała k. Zwraca false, gdy pusty. */
  _zakres(m, k) {
    if (k < 0 || k >= this._ixMin.length || this._ixMin[k] < 0) return this._pelnyZakres(m, false);
    return this._zakresKolumn(m, this._ixMin[k], this._ixMax[k]);
  }

  _pelnyZakres(m, pelny) {
    if (pelny) m.geometry.setDrawRange(0, Infinity);
    return pelny;
  }

  /** drawRange siatki z posortowanymi trójkątami: kolumny ix0 … ix1 (bez sortowania — cała siatka). */
  _zakresKolumn(m, ix0, ix1) {
    const kol = m.userData.kolumny || m.userData.oryginal?.userData.kolumny;
    if (!kol) { m.geometry.setDrawRange(0, Infinity); return true; }
    const nx = kol.length - 1;
    if (ix0 < 0) ix0 = 0;
    if (ix1 > nx - 1) ix1 = nx - 1;
    const t0 = kol[ix0], t1 = kol[ix1 + 1];
    if (!(t1 > t0)) return false;
    const dr = m.geometry.drawRange;
    if (dr.start !== t0 * 3 || dr.count !== (t1 - t0) * 3) m.geometry.setDrawRange(t0 * 3, (t1 - t0) * 3);
    return true;
  }

  /**
   * Sloty kopii → wraki (przy zmianie mapy komórek). Slot j (1 … WRAKI_MAX) pokazuje wrak `_sloty[j]` (0 = wolny).
   * Wrak trzyma swój slot, póki ma komórki; slot wraku zniszczonego wraca do puli. Bez obrazu zostają dopiero wraki
   * ponad WRAKI_MAX ISTNIEJĄCYCH NARAZ (`_wrakiBezSlotu`), nie wraki o numerze > WRAKI_MAX (numery tylko rosną).
   * Bez alokacji poza rzadkim powiększeniem tablicy liczników.
   */
  _przydzielSloty(st, N) {
    const L = st.liczbaCial;
    if (!this._ileKomorek || this._ileKomorek.length < L) this._ileKomorek = new Int32Array(Math.max(32, L * 2));
    const ile = this._ileKomorek;
    ile.fill(0, 0, L);
    for (let c = 0; c < N; c++) { const v = st.cialo[c]; if (v > 0 && v < L) ile[v]++; }
    const sl = this._sloty;
    for (let j = 1; j <= WRAKI_MAX; j++) {
      const k = sl[j];
      if (k > 0 && !(k < L && st.ciala[k].zywe > 0 && ile[k] > 0)) sl[j] = 0;
      else if (k > 0) ile[k] = -ile[k];        // ma slot (znak — „już przydzielony”)
    }
    let bez = 0;
    for (let k = 1; k < L; k++) {
      if (!(ile[k] > 0) || !(st.ciala[k].zywe > 0)) continue;
      let j = 1;
      while (j <= WRAKI_MAX && sl[j] !== 0) j++;
      if (j > WRAKI_MAX) { bez++; continue; }
      sl[j] = k;
    }
    this._wrakiBezSlotu = bez;
  }

  /**
   * Obrys (`out`) powiększony o pudła ŻYWYCH ciał okrętu (okręt i wraki) w ramie obrazu — kadr „cały okręt” i bryła
   * cienia obejmują odcięte części i drugi okręt. Z `pusty` = true obrys startuje od zera (tylko ciała).
   * @param {{ min: number[], max: number[] }} out
   */
  obrysCial(out, rama = this._rama) {
    const st = this._stanZrodlo;
    if (!st || !(st.cs > 0)) return out;
    const sp = this._zrodloPoz(st);
    const ramaR = rama || this._ramaCiala0(sp);
    const p = this._poza, zapas = 2 * st.cs, P = this._pudlo;
    for (let k = 0; k < st.liczbaCial && k < this._ixMin.length; k++) {
      if (this._ixMin[k] < 0 || !(st.ciala[k].zywe > 0)) continue;
      if (!pozaWRamie(sp, k, ramaR, p)) continue;
      const x0 = P[k * 4] - zapas, y0 = P[k * 4 + 1] - zapas, x1 = P[k * 4 + 2] + zapas, y1 = P[k * 4 + 3] + zapas;
      const kz = this._skala || 1;
      if (k > 0 && this.kozly && this.kozly.poza(k, this._czas, this._koz)) {
        // koziołkujący odłam: 8 rogów pudła (wysokość modelu) po kozłowaniu, potem poza
        const K = this._koz, r = K.r, t = K.t, z0 = this.bounds.min[2], z1 = this.bounds.max[2];
        for (let i = 0; i < 8; i++) {
          const x = i & 1 ? x1 : x0, y = i & 2 ? y1 : y0, z = i & 4 ? z1 : z0;
          const qx = r[0] * x + r[1] * y + r[2] * z + t[0], qy = r[3] * x + r[4] * y + r[5] * z + t[1], qz = (r[6] * x + r[7] * y + r[8] * z + t[2]) * kz;
          const X = p.c * qx - p.s * qy + p.tx, Y = p.s * qx + p.c * qy + p.ty;
          if (X < out.min[0]) out.min[0] = X; if (X > out.max[0]) out.max[0] = X;
          if (Y < out.min[1]) out.min[1] = Y; if (Y > out.max[1]) out.max[1] = Y;
          if (qz < out.min[2]) out.min[2] = qz; if (qz > out.max[2]) out.max[2] = qz;
        }
        continue;
      }
      for (let i = 0; i < 4; i++) {
        const x = i & 1 ? x1 : x0, y = i & 2 ? y1 : y0;
        const X = p.c * x - p.s * y + p.tx, Y = p.s * x + p.c * y + p.ty;
        if (X < out.min[0]) out.min[0] = X; if (X > out.max[0]) out.max[0] = X;
        if (Y < out.min[1]) out.min[1] = Y; if (Y > out.max[1]) out.max[1] = Y;
      }
      if (this.bounds.min[2] * kz < out.min[2]) out.min[2] = this.bounds.min[2] * kz;
      if (this.bounds.max[2] * kz > out.max[2]) out.max[2] = this.bounds.max[2] * kz;
    }
    return out;
  }

  /** Zgodność: obrys okrętu (`obrys`) powiększony o wraki w pozach (rama bieżąca). */
  dolozWraki(out, st) {
    if (st && st !== this._stanZrodlo) return out;
    return this.obrysCial(out);
  }

  /** Kurs okrętu w radianach (przeciwnie do zegara od +X świata). Zwraca true, gdy coś się zmieniło. */
  ustawKurs(rad) {
    if (rad === this.kurs) return false;
    this.kurs = rad;
    this.grupa.rotation.z = rad;
    return true;
  }

  /** Rozbiór 0…1. Zwraca true, gdy coś się zmieniło. */
  ustawRozbior(t) {
    const v = t < 0 ? 0 : t > 1 ? 1 : t;
    if (v === this.rozbior) return false;
    this.rozbior = v;
    this._zastosujRozbior();
    return true;
  }

  _zastosujRozbior() {
    const e = gladko(this.rozbior) * this.wysokosc;
    for (const w of this.nazwyWarstw) this.warstwy[w].position.z = (ROZBIOR[w] ?? 0) * e;
    // części z nośnikiem: przesunięcie względem własnej warstwy = różnica dróg nośnika i warstwy
    for (const s of this.siatki) {
      const nos = s.userData.nosnik;
      if (!nos) continue;
      const z = ((ROZBIOR[nos] ?? 0) - (ROZBIOR[s.userData.warstwa] ?? 0)) * e;
      if (s.position.z !== z) {
        s.position.z = z;
        // siatka z przypięciem: macierz (poza ciała) pisze ustawPozy — z wchodzi tam z position.z
        if (s.userData.komorki && this._stanZrodlo) this.ustawPozy(this._rama, this._czas);
        else s.updateMatrix();
      }
    }
  }

  /** Widoczność warstwy. Zwraca true, gdy coś się zmieniło. */
  ustawWarstwe(nazwa, widoczna) {
    const g = this.warstwy[nazwa];
    if (!g || g.visible === !!widoczna) return false;
    g.visible = !!widoczna;
    return true;
  }

  warstwaWidoczna(nazwa) {
    return !!this.warstwy[nazwa]?.visible;
  }

  /**
   * Obrys okrętu w układzie okrętu z uwzględnieniem rozbioru `t` (domyślnie bieżącego) — do dopasowania kadru.
   * @param {{ min: number[], max: number[] }} out
   */
  obrys(out, t = this.rozbior) {
    const e = gladko(t < 0 ? 0 : t > 1 ? 1 : t) * this.wysokosc;
    let dol = 0, gora = 0;
    for (const w of this.nazwyWarstw) {
      const d = (ROZBIOR[w] ?? 0) * e;
      if (d < dol) dol = d;
      if (d > gora) gora = d;
    }
    const { min, max } = this.bounds;
    out.min[0] = min[0]; out.min[1] = min[1]; out.min[2] = min[2] + dol;
    out.max[0] = max[0]; out.max[1] = max[1]; out.max[2] = max[2] + gora;
    return out;
  }

  /**
   * Kula okrętu ze środkiem NA OSI OBROTU (0, 0, z) — nie zależy od kursu, więc bryła cienia i głębia kamery
   * stoją w miejscu, gdy okręt się obraca. Zwraca promień, środek w `out` (x = y = 0).
   * @param {{ x: number, y: number, z: number }} out
   */
  kula(out, t = this.rozbior) {
    const o = this.obrys(_obrys, t);
    if (this._stanZrodlo && this._wrakiWidoczne > 0) this.obrysCial(o);   // wraki w bryle cienia i głębi
    const rx = Math.max(Math.abs(o.min[0]), Math.abs(o.max[0]));
    const ry = Math.max(Math.abs(o.min[1]), Math.abs(o.max[1]));
    const hz = (o.max[2] - o.min[2]) / 2;
    out.x = 0; out.y = 0; out.z = (o.min[2] + o.max[2]) / 2;
    return Math.sqrt(rx * rx + ry * ry + hz * hz);
  }

  /**
   * Statystyki: trójkąty, wierzchołki, rysunki (siatki w widocznych warstwach), podział na warstwy, uwagi; w trybie
   * fizyki — siatki i trójkąty, które ten okręt RYSUJE teraz (zakresy kopii, bez passa cienia).
   */
  statystyki() {
    const s = this._stat;
    let rysunki = 0, widoczne = 0;
    for (const w of this.nazwyWarstw) {
      if (!this.warstwy[w].visible) continue;
      rysunki += s.warstwy[w]?.siatki || 0;
      widoczne += s.warstwy[w]?.trojkaty || 0;
    }
    let rysSiatki = 0, rysTrojkaty = 0, rysOdlamki = 0, trOdlamkow = 0, rysKopie = 0, trKopii = 0, pelne = 0;
    const licz = (m) => {
      if (!m.visible || !m.parent?.visible) return 0;
      const ile = m.geometry.index ? Math.min(m.geometry.drawRange.count, m.geometry.index.count - m.geometry.drawRange.start) / 3 : 0;
      rysSiatki++; rysTrojkaty += ile;
      pelne += m.geometry.index ? m.geometry.index.count / 3 : 0;   // bez zakresów kolumn (cała siatka, jak przed)
      return ile;
    };
    for (const m of this.siatki) licz(m);
    for (const m of this.kopie) { const t = licz(m); if (m.visible && m.parent?.visible) { rysKopie++; trKopii += t; } }
    for (const m of this.odlamki) { const t = licz(m); if (m.visible && m.parent?.visible) { rysOdlamki++; trOdlamkow += t; } }
    let rysBryly = 0, trBryl = 0;
    for (const m of this.bryly) { const t = licz(m); if (m.visible && m.parent?.visible) { rysBryly++; trBryl += t; } }
    let rysPlyty = 0;
    for (const m of this.plyty) if (m.visible && m.parent?.visible && m.geometry.instanceCount > 0) rysPlyty++;
    return {
      trojkaty: s.trojkaty, wierzcholki: s.wierzcholki, rysunki, trojkatyWidoczne: widoczne, siatki: s.siatki, czesci: s.czesci,
      warstwy: s.warstwy, naprawione: s.naprawione, uwagi: (s.uwagi || []).slice(), zwolnione: this._zwolnione,
      wierzcholkiZUkladem: s.zUkladem,
      wierzcholkiPrzypiete: s.przypiete || 0, kopieWrakow: this.kopie.length, kopieWidoczne: rysKopie,
      wrakiWidoczne: this._wrakiWidoczne, wrakiBezSlotu: this._wrakiBezSlotu,
      rysowane: { siatki: rysSiatki, trojkaty: rysTrojkaty, trojkatyBezZakresow: pelne, kopie: rysKopie, trojkatyKopii: trKopii, odlamki: rysOdlamki, trojkatyOdlamkow: trOdlamkow, bryly: rysBryly, trojkatyBryl: trBryl, plyty: rysPlyty, instancjePlyt: this._ilePlyt, trojkatyPlyt: rysPlyty * this._ilePlyt * ((this._arkusze ? _wzorArkusza : _wzorPlyty)?.trojkaty || 0) }
    };
  }

  /** Zwalnia geometrie (materiały są wspólne i zostają; geometria wspólna z innym okrętem — tylko odpięcie). */
  zwolnijSiatki() {
    for (const k of this.kopie) k.parent?.remove(k);
    for (const k of this.odlamki) k.parent?.remove(k);
    for (const k of this.bryly) k.parent?.remove(k);
    for (const k of this.plyty) k.parent?.remove(k);
    this.plyty.length = 0;
    this._ilePlyt = 0;
    this.kopie.length = 0;
    this.odlamki.length = 0;
    this.bryly.length = 0;
    this._wersjaZlomu = -1;
    this._wersja = undefined;
    this._stanZrodlo = null;
    for (const s of this.siatki) {
      s.parent?.remove(s);
      if (!this._wspolna) s.geometry.dispose();
      this._zwolnione++;
    }
    this._wspolna = false;
    this.siatki.length = 0;
  }

  zwolnij() {
    this.zwolnijSiatki();
    this.grupa.parent?.remove(this.grupa);
  }
}

/**
 * Trójkąty siatki posortowane po kolumnie komórki (ix rosnąco, w kolumnie iy rosnąco; kolejność w komórce bez zmian —
 * sortowanie przez zliczanie). Komórka trójkąta = aKomorka pierwszego wierzchołka (wszystkie trzy mają tę samą,
 * `przypnijCzesc`); bez komórki (−1) — kolumna 0. Zwraca nowy indeks i `kolumny` (Int32Array nx + 1: początek kolumny
 * w trójkątach).
 */
export function sortujPoKolumnach(idx, buf, nx, ny) {
  const nT = idx.length / 3, kl = nx * ny;
  const klucz = new Int32Array(nT);
  const ile = new Int32Array(kl + 1);
  for (let t = 0; t < nT; t++) {
    const k = Math.round(buf[idx[t * 3] * KROK + 14]);
    let q = 0;
    if (k >= 0 && k < kl) { const ix = k % nx, iy = (k - ix) / nx; q = ix * ny + iy; }
    klucz[t] = q; ile[q + 1]++;
  }
  for (let q = 0; q < kl; q++) ile[q + 1] += ile[q];
  const pocz = ile.slice(0, kl);
  const out = new Uint32Array(idx.length);
  for (let t = 0; t < nT; t++) {
    const o = pocz[klucz[t]]++;
    out[o * 3] = idx[t * 3]; out[o * 3 + 1] = idx[t * 3 + 1]; out[o * 3 + 2] = idx[t * 3 + 2];
  }
  const kolumny = new Int32Array(nx + 1);
  for (let ix = 0; ix <= nx; ix++) kolumny[ix] = ile[Math.min(kl, ix * ny)];
  // starty komórek: trójkąty komórki k = ix + iy·nx to [starty[ix·ny + iy], starty[ix·ny + iy + 1]) (kopie brył)
  return { idx: out, kolumny, starty: ile };
}

const _obrys = { min: [0, 0, 0], max: [0, 0, 0] };
const _pozaPl = { c: 1, s: 0, tx: 0, ty: 0 };
