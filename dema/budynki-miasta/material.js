// Budynki miasta — JEDEN materiał TSL wszystkich budynków (wszystkie węzły i modele) i materiał gruntu.
//
// Umowa pliku GLB (wersja 1): materiału glTF się NIE używa — barwę, szorstkość, metal i światła niesie atrybut
// `COLOR_0` (w three: `color`, VEC4, liniowo, znormalizowane u16):
//   R = ton elementu × 0,5 + 0,5   (ton −1…1: jasność × (1 + ton × 0,14))
//   G = id materiału / 15          (tabela materiałów z raportu eksportu `<nazwa>.json` → `materialy`)
//   B = rodzaj światła / 8         (0 — zwykła powierzchnia, 1 okna, 2 lampa ciepła, 3 lampa biała, 4 lampa czerwona,
//                                   5 neon A, 6 neon B, 7 żar; barwy z `swiatla`)
//   A = ziarno światła 0…1         (na element świecący / ścianę okien)
// Wartości id są stałe na trójkącie (wierzchołki rozdzielone) — dekodowanie `round(G · 15)`, `round(B · 8)`.
// Okna (rodzaj 1): `TEXCOORD_0` = komórki okien (u wzdłuż ściany, v w górę; eksporter zapisał v_pliku = 1 − v).
//
// Graf buduje się RAZ (`utworzMaterialy`); wszystko, co zależy od modelu, pory i kopii, to uniformy: tabela materiałów,
// tabela świateł, lampy, noc (`uNoc`), ziarno kopii (`uZiarno`), zasilanie (`uZasilanie` — mnoży wszystkie światła).
// Gotowe na partię: ziarno i zasilanie przejdą do atrybutów instancji bez zmiany reszty grafu.
//
// Umowa 1.1 — PALETY: każdy model ma własne tabele `materialy`, `swiatla` i parametry `okna` (udział świecących
// komórek, druga barwa okien). Tablice uniformów mieszczą `MAKS_PALET` palet (paleta p: materiały [16p, 16p + 16),
// światła [8p, 8p + 8)); siatka wybiera swoją przez `uPaleta` z `object.userData.bm.paleta` (`onObjectUpdate`) — ten sam
// graf i ta sama liczba buforów uniformów (6 tablic), bez względu na liczbę stylów na scenie. Parametry okien leżą
// w wolnych składowych tabeli świateł: wpis 0 palety = (barwa2 rgb, udzial2), wpis 1 (okna) .w = udzial.
//
// Za dnia (1 − `uNoc`): szyby (komórki okien, materiały 5 `szklo` i 8 `okna`) odbijają niebo analitycznie — gradient
// grunt → horyzont → zenit po kierunku odbicia, Fresnel (Schlick, F0 szkła powlekanego), jasność i rolety z haszu
// komórki; powierzchnie rozproszone dostają światło nieba (`NIEBO.otoczenie*`), którego mapa otoczenia sceny dema
// statków nie daje ścianom (jej horyzont jest ciemny — kosmos). Oba składniki idą w emisji, bez `uZasilanie`
// (to nie światło budynku) i pod progiem bloomu.
//
// Wiele budynków na jednej scenie (arkusz zestawu): lampy WSZYSTKICH budynków leżą w jednej tablicy w układzie ŚWIATA
// (`wpiszLampy` przelicza je z układu budynku przy każdej zmianie pozy), a każda siatka czyta swój zakres [od, od + n)
// i swoją macierz świat → budynek z `object.userData.bm` (`uniform().onObjectUpdate` — wartości per obiekt, graf jeden).
// Siatka bez `userData.bm` bierze `U.domyslne`. Grunt może czytać wszystkie lampy (od = 0, n = suma).
// Bez gałęzi `If` / `select`: rodzaje powierzchni wybierają maski 0 / 1 z `step` (pułapki 15, 39 — pochodne okien
// liczone przed jakimkolwiek wyborem). Funkcje pomocnicze wklejane (bez `setLayout`, pułapki 1 i 35).
//
// PARTIE (krok 3a, `materialBudynku(U, { partia: true })` — tryb miasta `?miasto=1`): ten sam graf dla wszystkich
// partii (`Mesh` + `InstancedBufferGeometry`, pułapka 24). Rekord instancji w dwóch atrybutach (przeplecione w jednym
// `InstancedInterleavedBuffer`, pułapka 42): `iBmA` = (x, y, cos obrotu, sin obrotu) — pozycja w świecie i obrót wokół
// pionu, `iBmB` = (ziarno świateł 0…1, stan 0 / 1 / 2, mnożnik wysokości k nad podium 16 m — 0 / 1 bez zmian, 0). Pozycja i normalna w `positionNode` (także pass cienia).
// Ziarno instancji zastępuje `uZiarno`, brud i szum gruntu liczą się w układzie budynku z wierzchołka (varying), nie
// z macierzy `uBudynekOdSwiata`. STAN: 1 uszkodzony — część okien i opraw gaśnie, osmalenie (ciemniej, plamy sadzy
// z szumu), 2 zniszczony — bryła ściśnięta w pionie do 10–20% (wysokość z haszu komórki 14 m → nierówna kupa gruzu),
// spalona ciemna barwa, bez świateł, nocą słaby żar w kilku miejscach. Bez `uZasilanie` dla żaru.
import * as THREE from 'three/webgpu';
import { zapalone } from '../budowa-miasta/zapalanie.tsl.js';
import {
  Fn, Loop, attribute, cameraWorldMatrix, clamp, dot, float, floor, fract, fwidth, int, inverseSqrt, max, min, mix,
  normalLocal, normalWorld, positionGeometry, positionViewDirection, positionWorld, reflect, round, smoothstep, step,
  uniform, uniformArray, uv, varying, vec2, vec3, vec4
} from 'three/tsl';

export const MAKS_MATERIALOW = 16;
export const MAKS_SWIATEL = 8;
/** Liczba palet (zestawów tabel `materialy` / `swiatla` / `okna`) na scenę — różne tabele modeli arkusza. */
export const MAKS_PALET = 16;
/** Udział komórek okien świecących nocą, gdy raport nie ma `okna.udzial` (wartość z umowy 1). */
export const UDZIAL_OKIEN_DOMYSLNY = 0.55;

/**
 * Niebo dnia w materiale (radiancje liniowe, HDR sceny przed ACES). Odbicie szyb: dół (miasto i mgiełka pod
 * horyzontem) → horyzont → zenit. AGENT: kamera gry patrzy z góry (40° od pionu), więc pionowa szyba odbija kierunek
 * W DÓŁ (r.z ≈ −0,77) — stąd jasny „dół” (rozświetlone miasto, nie ciemna ziemia); zenit widzą szyby pochyłe i dachy.
 * F0 — szkło powlekane (zwykłe 0,04 dawało przy rzucie z góry same czarne szyby); `odbicieMaks` trzyma
 * odbicie pod progiem bloomu (~0,9) także przy kącie ślizgowym. Światło nieba ścian: irradiancja / π dla normalnej
 * poziomej (`otoczenieSciana`), pionowej w górę (`otoczenieGora` — dach ma już czaszę mapy otoczenia) i w dół.
 */
export const NIEBO = Object.freeze({
  zenit: [0.42, 0.53, 0.70],
  horyzont: [0.74, 0.77, 0.78],
  dol: [0.32, 0.34, 0.36],
  f0: 0.2,
  odbicieMaks: 0.6,
  otoczenieSciana: [0.33, 0.35, 0.37],
  otoczenieGora: [0.10, 0.11, 0.12],
  otoczenieDol: [0.05, 0.05, 0.045],
  roleta: [0.42, 0.40, 0.36]
});
/** Odcień z ziarna egzemplarza (partie, umowa 1.2): mnożnik przesunięcia tonu ścian (1 = wieża ±0,08, reszta ±0,04 w R). */
export const MNOZNIK_ODCIENIA = 1;
export const MAKS_LAMP = 32;
/** Pojemność wspólnej tablicy lamp (wszystkie budynki sceny). */
export const MAKS_LAMP_SUMA = 512;

/**
 * Moc świateł w HDR gry (mnożnik barwy z tabeli `swiatla`): [noc, dzień]. Noc — luminancja > 1, żeby łapał je bloom
 * (próg gry ~0,9); dzień — oprawa jasna, lekko świeci (czerwona przeszkodowa i żar wyraźniej). Okna: jasność szyby
 * przed losową jasnością komórki 0,35…1,25.
 */
export const MOC_SWIATEL = Object.freeze({
  1: [3.4, 0.0],     // okna
  2: [9.0, 0.35],    // lampa ciepła
  3: [10.0, 0.4],    // lampa biała
  4: [12.0, 1.6],    // lampa czerwona (przeszkodowa)
  5: [5.5, 0.55],    // neon A (cyjan)
  6: [5.5, 0.55],    // neon B (magenta)
  7: [6.0, 1.8]      // żar
});

// ------------------------------------------------------------------------------------------------ hasze i szum

/** Hasz 3 → 1 (Hoskins), wklejany. */
const hasz31 = (p) => {
  const p3 = fract(p.mul(0.1031));
  const q = p3.add(dot(p3, p3.zyx.add(31.32)));
  return fract(q.x.add(q.y).mul(q.z));
};
/** Hasz 3 → 3 (Hoskins), wklejany. */
const hasz33 = (p) => {
  const p3 = fract(p.mul(vec3(0.1031, 0.103, 0.0973)));
  const q = p3.add(dot(p3, p3.yxz.add(33.33)));
  return fract(q.xxy.add(q.yxx).mul(q.zyx));
};
/** Szum wartości 3D 0…1 (wołać wewnątrz `Fn`). */
function szum3(p) {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0)).toVar();
  const h = (x, y, z) => hasz31(i.add(vec3(x, y, z)));
  return mix(
    mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y),
    mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y),
    u.z
  );
}
/** Dwie oktawy szumu 3D, 0…1. */
const szum3x2 = (p) => szum3(p).mul(0.65).add(szum3(p.mul(2.07).add(vec3(13.1, 7.7, 3.3))).mul(0.35));

// ------------------------------------------------------------------------------------------------ uniformy

/**
 * Wspólne uniformy materiałów budynku i gruntu.
 * Per obiekt (`object.userData.bm`, bez niego `U.domyslne`): `uBudynekOdSwiata` — macierz świat → układ budynku
 * (Blender: +X przód, +Z góra, 1 j. = 1 m; brud proceduralny i szum gruntu), `uLampyOd` / `uLiczbaLamp` — zakres
 * lamp tej siatki we wspólnej tablicy (pozycje lamp w układzie świata).
 * AGENT: wartości domyślne per obiekt = 0 w chwili kompilacji (pułapka 46 reguły webgpu-tsl: zero po wartości
 * niezerowej z kompilacji nie trafia na GPU).
 */
export function utworzUniformy() {
  const zera = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0));
  const domyslne = { od: 0, n: 0, paleta: 0, odSwiata: new THREE.Matrix4() };
  const bm = (object) => (object && object.userData && object.userData.bm) || domyslne;
  const U = {
    domyslne,
    uNoc: uniform(0),
    uZasilanie: uniform(1),
    uZiarno: uniform(0),
    uBrud: uniform(1),
    uLampyOd: uniform(0).onObjectUpdate(({ object }) => bm(object).od),
    uLiczbaLamp: uniform(0).onObjectUpdate(({ object }) => bm(object).n),
    uPaleta: uniform(0).onObjectUpdate(({ object }) => bm(object).paleta || 0),
    uBudynekOdSwiata: uniform(new THREE.Matrix4()).onObjectUpdate(({ object }) => bm(object).odSwiata),
    // tabele materiałów wszystkich palet: (r, g, b, szorstkość) i (metal, 0, 0, 0); paleta p — wpisy [16p, 16p + 16)
    uMatBarwa: uniformArray(zera(MAKS_MATERIALOW * MAKS_PALET), 'vec4').setName('bmMatBarwa'),
    uMatPar: uniformArray(zera(MAKS_MATERIALOW * MAKS_PALET), 'vec4').setName('bmMatPar'),
    // tabele świateł palet: (r, g, b, 0) — wpis 0 = (barwa2 okien, udzial2), wpis 1 (okna) .w = udzial; paleta p —
    // wpisy [8p, 8p + 8). Moce (moc nocą, moc za dnia, 0, 0) wspólne (`MOC_SWIATEL`).
    uSwBarwa: uniformArray(zera(MAKS_SWIATEL * MAKS_PALET), 'vec4').setName('bmSwBarwa'),
    uSwMoc: uniformArray(zera(MAKS_SWIATEL), 'vec4').setName('bmSwMoc'),
    // lampy rzucające światło (wszystkie budynki): (x, y, z, zasięg) w układzie ŚWIATA i (r, g, b) × moc
    uLampyPoz: uniformArray(zera(MAKS_LAMP_SUMA), 'vec4').setName('bmLampyPoz'),
    uLampyBarwa: uniformArray(zera(MAKS_LAMP_SUMA), 'vec4').setName('bmLampyBarwa')
  };
  return U;
}

/** Lampy z raportu (+ dodatkowe), poprawne wpisy, najwyżej `MAKS_LAMP` na budynek — w układzie budynku. */
export function lampyRaportu(raport, lampyDodatkowe = null) {
  const wszystkie = [...(Array.isArray(raport.lampy) ? raport.lampy : []), ...(lampyDodatkowe || [])];
  return wszystkie.filter((l) => l && Array.isArray(l.p) && Array.isArray(l.barwa)).slice(0, MAKS_LAMP);
}

/**
 * Układa lampy budynków we wspólnej tablicy: `budynki[i] = { lampy, bm }` (`bm` — obiekt `userData.bm` siatek
 * budynku: dostaje `od`, `n`). Barwa × moc; pozycje dopisuje `wpiszPozycjeLamp`. Zwraca liczbę wszystkich lamp.
 */
export function wpiszLampy(U, budynki) {
  const lp = U.uLampyPoz.array, lb = U.uLampyBarwa.array;
  for (let i = 0; i < MAKS_LAMP_SUMA; i++) { lp[i].set(0, 0, 0, 0); lb[i].set(0, 0, 0, 0); }
  let n = 0;
  for (const b of budynki) {
    b.bm.od = n;
    let k = 0;
    for (const l of b.lampy) {
      if (n >= MAKS_LAMP_SUMA) break;
      const moc = Number.isFinite(l.moc) ? l.moc : 100;
      lp[n].w = Math.max(0.5, Number.isFinite(l.zasieg) ? l.zasieg : 20);
      lb[n].set(l.barwa[0] * moc, l.barwa[1] * moc, l.barwa[2] * moc, 0);
      n++; k++;
    }
    b.bm.n = k;
  }
  return n;
}

const _v = new THREE.Vector3();
/** Pozycje lamp budynku w układzie świata: `swiatOdBudynku` — macierz układ budynku → świat (po `wpiszLampy`). */
export function wpiszPozycjeLamp(U, b, swiatOdBudynku) {
  const lp = U.uLampyPoz.array;
  for (let k = 0; k < b.bm.n; k++) {
    const p = b.lampy[k].p;
    _v.set(p[0], p[1], p[2]).applyMatrix4(swiatOdBudynku);
    lp[b.bm.od + k].x = _v.x; lp[b.bm.od + k].y = _v.y; lp[b.bm.od + k].z = _v.z;
  }
}

/** Klucz palety raportu: modele o tych samych tabelach dzielą paletę. */
export function kluczPalety(raport) {
  return JSON.stringify([raport.materialy || null, raport.swiatla || null, raport.okna || null]);
}

/**
 * Tabele z raportu eksportu (`materialy`, `swiatla`, `okna`) do palety `paleta` (0…`MAKS_PALET` − 1) — bez przebudowy
 * grafu. Moce świateł (`MOC_SWIATEL`) są wspólne i wpisują się zawsze.
 */
export function wczytajTabele(U, raport, paleta = 0) {
  const p = Math.max(0, Math.min(MAKS_PALET - 1, paleta | 0));
  const m0 = p * MAKS_MATERIALOW, s0 = p * MAKS_SWIATEL;
  const mb = U.uMatBarwa.array, mp = U.uMatPar.array;
  for (let i = 0; i < MAKS_MATERIALOW; i++) { mb[m0 + i].set(0.5, 0.5, 0.5, 0.8); mp[m0 + i].set(0, 0, 0, 0); }
  for (const m of raport.materialy || []) {
    const i = m.id | 0;
    if (i < 0 || i >= MAKS_MATERIALOW || !Array.isArray(m.barwa)) continue;
    mb[m0 + i].set(m.barwa[0], m.barwa[1], m.barwa[2], Number.isFinite(m.szorstkosc) ? m.szorstkosc : 0.8);
    mp[m0 + i].set(Number.isFinite(m.metal) ? m.metal : 0, 0, 0, 0);
  }
  const sb = U.uSwBarwa.array, sm = U.uSwMoc.array;
  for (let i = 0; i < MAKS_SWIATEL; i++) {
    sb[s0 + i].set(0, 0, 0, 0);
    const moc = i >= 1 ? (MOC_SWIATEL[i] || [4, 0.3]) : [0, 0];
    sm[i].set(moc[0], moc[1], 0, 0);
  }
  for (const s of raport.swiatla || []) {
    const i = s.id | 0;
    if (i < 1 || i >= MAKS_SWIATEL || !Array.isArray(s.barwa)) continue;
    sb[s0 + i].set(s.barwa[0], s.barwa[1], s.barwa[2], 0);
  }
  // okna (umowa 1.1): udział świecących komórek, druga barwa dla części z nich
  const o = raport.okna && typeof raport.okna === 'object' ? raport.okna : {};
  const udzial = Number.isFinite(o.udzial) ? Math.max(0, Math.min(1, o.udzial)) : UDZIAL_OKIEN_DOMYSLNY;
  sb[s0 + 1].w = udzial;
  const b2 = Array.isArray(o.barwa2) && o.barwa2.length >= 3 ? o.barwa2 : null;
  const udzial2 = b2 && Number.isFinite(o.udzial2) ? Math.max(0, Math.min(1, o.udzial2)) : 0;
  if (b2) sb[s0].set(b2[0], b2[1], b2[2], udzial2);
}

// ------------------------------------------------------------------------------------------------ wspólne kawałki grafu

// AGENT: pozycja i normalna fragmentu w układzie budynku liczone tu z `positionWorld` / `normalWorld` × macierz
// świat → budynek: w demie budynek stoi w początku świata. Przy wpięciu w grę (świat 5–10 mln j., float32 na GPU)
// pozycja ma iść z UKŁADU LOKALNEGO modelu (atrybut pozycji z przekształceniem węzła wieży / kołyski albo pozycja
// z wierzchołka przez varying), nie z `positionWorld` — inaczej brud i światło lamp drgają z precyzją świata.
function ukladBudynku(U) {
  const pB = U.uBudynekOdSwiata.mul(vec4(positionWorld, 1.0)).xyz;
  const nB = U.uBudynekOdSwiata.mul(vec4(normalWorld, 0.0)).xyz.normalize();
  return { pB, nB };
}

/**
 * Światło lamp (bez cieni): Σ barwa · moc · n·l · zanik(d) — zanik gładko do zera na zasięgu; lampy [od, od + n)
 * wspólnej tablicy, pozycja i normalna fragmentu w układzie świata. Wołać w `Fn`.
 */
function swiatloLamp(U) {
  // AGENT: pozycja i normalna jako zmienne PRZED pętlą — inaczej `normalWorld` / `normalView` dostają pierwsze
  // przypisanie w ciele pętli, a przy 0 lampach oświetlenie three czytało zerową normalną (NaN → czarny grunt;
  // pułapki 29 i 39 reguły webgpu-tsl).
  const pB = vec3(0.0).toVar();
  pB.assign(positionWorld);
  const nB = vec3(0.0, 0.0, 1.0).toVar();
  nB.assign(normalWorld.normalize());
  const od = int(0).toVar();
  od.assign(int(U.uLampyOd));
  const suma = vec3(0.0).toVar();
  Loop({ start: od, end: od.add(int(U.uLiczbaLamp)), type: 'int', condition: '<' }, ({ i }) => {
    const lp = U.uLampyPoz.element(i);
    const lb = U.uLampyBarwa.element(i);
    const d = lp.xyz.sub(pB).toVar();
    const d2 = max(dot(d, d), 1e-4).toVar();
    const ndl = max(dot(nB, d.mul(inverseSqrt(d2))), 0.0);
    const x = d2.div(lp.w.mul(lp.w));
    const okno = clamp(float(1.0).sub(x.mul(x)), 0.0, 1.0);
    const zanik = okno.mul(okno).div(d2.add(1.0));
    suma.addAssign(lb.rgb.mul(ndl.mul(zanik)));
  });
  return suma;
}

// ------------------------------------------------------------------------------------------------ budynek

/**
 * Materiał budynku. Zwraca `MeshStandardNodeMaterial` — jeden dla wszystkich węzłów i modeli.
 * @param {ReturnType<typeof utworzUniformy>} U
 */
export function materialBudynku(U, { partia = false, podnies = false } = {}) {
  // — partia: rekord instancji, pozycja i normalna w świecie (etap wierzchołków), stan i ziarno do fragmentu
  let positionNode = null;
  let ziarnoKopii = U.uZiarno;
  let stan = float(0.0);
  let ukladPartii = null;
  // umowa 1.2 (osiedla: `kompleks`, `zespol` z polem `wieze`): `iBmB.w` = 1 — `COLOR_0.A` = (nr wieży + 0,02 + 0,96 ·
  // ziarno światła) / 16, nr 0 = część wspólna; 0 — inne klocki (A = ziarno światła); −1 — cele oblężenia (bez
  // odcienia z ziarna)
  let umowa12 = float(0.0), klocek = float(0.0), nrWiezy = float(0.0);
  const kolA = attribute('color', 'vec4').w;
  if (partia) {
    const iA = attribute('iBmA', 'vec4');
    const iB = attribute('iBmB', 'vec4');
    // sylwetka z ziarna egzemplarza: wieża nr ≥ 1 — wysokość nad podium × mix(0,80; 1,0; hasz(ziarno, nr))
    const nrW = podnies ? float(0) : floor(kolA.mul(16.0)).mul(step(0.5, iB.w));
    const kt = mix(float(1.0), mix(0.8, 1.0, hasz31(vec3(iB.x.mul(613.7), nrW.mul(7.31), 2.9))), step(0.5, nrW));
    positionNode = Fn(() => {
      const p = vec3(0.0).toVar();
      p.assign(positionGeometry);
      const zn = step(1.5, iB.y);
      // gruz: wysokość × 0,10…0,20 z haszu komórki 14 m (nierówne płyty kupy), wyżej pojedyncze sterczące resztki
      const h = hasz31(vec3(floor(p.x.div(14.0)), floor(p.y.div(14.0)), iB.x.mul(53.0)));
      const k = mix(0.1, 0.2, h).add(step(0.93, h).mul(0.12));
      // obwiednia wysokości dzielnicy: `iBmB.z` = mnożnik k (kompleksy, zespoły 0,78…1; reszta 1; 0 = brak → 1) —
      // podium 16 m i kładki-porty bez zmian, nad nim wysokość × k
      const kw = mix(float(1.0), iB.z, step(0.01, iB.z));
      const zk = min(p.z, 16.0).add(max(p.z.sub(16.0), 0.0).mul(kw).mul(kt));
      const zp = zk.mul(mix(1.0, k, zn)), z = podnies ? zp.add(iB.w) : zp;
      const c = iA.z, s = iA.w;
      const nl = attribute('normal', 'vec3');
      normalLocal.assign(vec3(nl.x.mul(c).sub(nl.y.mul(s)), nl.x.mul(s).add(nl.y.mul(c)), nl.z));
      return vec3(p.x.mul(c).sub(p.y.mul(s)).add(iA.x), p.x.mul(s).add(p.y.mul(c)).add(iA.y), z);
    })();
    const inst = varying(iB, 'vBmInst').setInterpolation('flat');
    ziarnoKopii = inst.x;
    stan = inst.y;
    umowa12 = podnies ? float(0) : step(0.5, inst.w);
    klocek = podnies ? float(1) : step(-0.5, inst.w);
    ukladPartii = {
      pB: varying(positionGeometry, 'vBmLok'),
      nB: varying(attribute('normal', 'vec3'), 'vBmNLok')
    };
  }
  const uszk = step(0.5, stan).mul(step(stan, 1.5));
  const zniszcz = step(1.5, stan);

  const kol = attribute('color', 'vec4');
  // umowa 1.2: numer wieży i ziarno światła z A; inaczej A = ziarno światła
  nrWiezy = floor(kol.w.mul(16.0)).mul(umowa12);
  const ziarnoSw = mix(kol.w, fract(kol.w.mul(16.0)), umowa12);
  // hasz egzemplarza i wieży (ziarno kopii; nr 0 / inne klocki — hasz samego egzemplarza)
  const haszWiezy = hasz31(vec3(ziarnoKopii.mul(613.7), nrWiezy.mul(7.31), 5.3));
  const wieza = step(0.5, nrWiezy);
  // odcień z ziarna: przesunięcie tonu ścian — wieża ±0,08, część wspólna i inne klocki ±0,04 (kanał R; ton ×2),
  // cele bez zmian
  const przesTonu = haszWiezy.sub(0.5).mul(mix(0.08, 0.16, wieza)).mul(2.0).mul(klocek).mul(MNOZNIK_ODCIENIA);
  const ton = kol.x.mul(2.0).sub(1.0).add(przesTonu);
  const idM = int(round(kol.y.mul(15.0)));
  const rodzajF0 = round(kol.z.mul(8.0));
  // neony z ziarna (umowa 1.2): połowa wież / egzemplarzy zamienia rodzaje światła 5 ↔ 6 (barwa i moc emisji)
  const zamiana = step(0.5, fract(haszWiezy.mul(7.0))).mul(umowa12);
  const r5 = step(4.5, rodzajF0).mul(step(rodzajF0, 5.5)), r6 = step(5.5, rodzajF0).mul(step(rodzajF0, 6.5));
  const rodzajF = rodzajF0.add(r5.sub(r6).mul(zamiana));
  const rodzaj = int(rodzajF);
  // maski rodzaju powierzchni (0 / 1)
  const mOkno = step(0.5, rodzajF).mul(step(rodzajF, 1.5));
  const mLampa = step(1.5, rodzajF);
  // paleta obiektu: indeksy wpisów w tablicach materiałów i świateł
  const iMat = (i) => int(U.uPaleta).mul(MAKS_MATERIALOW).add(i);
  const iSw = (i) => int(U.uPaleta).mul(MAKS_SWIATEL).add(i);
  // szkło (5) i okna (8) — powierzchnie czyste, odbijające niebo
  const idMF = float(idM);
  const czysta = step(4.5, idMF).mul(step(idMF, 5.5)).add(step(7.5, idMF).mul(step(idMF, 8.5)));

  // — okna: komórki z TEXCOORD_0 (v w górę po odwróceniu zapisu eksportera); krawędzie szyby wygładzone o piksel.
  // Dwa wyniki (dwie funkcje na tych samych komórkach): `okna` = (światło nocne rgb, szyba 0…1), `oknaDzien` =
  // (roleta 0…1, jasność odbicia, 0, 0). Hasze z komórki, ziarna ściany (alfa) i ziarna kopii — deterministyczne.
  const komorkaOkna = () => {
    const t = uv().toVar();
    const k = vec2(t.x, float(1.0).sub(t.y)).toVar();
    const w = max(fwidth(k), vec2(1e-4)).toVar();                          // pochodne przed czymkolwiek innym
    const f = fract(k).toVar();
    const zk = ziarnoSw.mul(97.0).add(ziarnoKopii.mul(131.0));
    const h = hasz33(vec3(floor(k.x), floor(k.y), zk)).toVar();
    const h2 = hasz33(vec3(floor(k.x).add(41.7), floor(k.y).add(17.3), zk.add(5.9))).toVar();
    return { w, f, h, h2 };
  };
  const okna = Fn(() => {
    const { w, f, h, h2 } = komorkaOkna();
    const szx = smoothstep(float(0.13).sub(w.x), float(0.13).add(w.x), f.x).mul(float(1.0).sub(smoothstep(float(0.87).sub(w.x), float(0.87).add(w.x), f.x)));
    const szy = smoothstep(float(0.20).sub(w.y), float(0.20).add(w.y), f.y).mul(float(1.0).sub(smoothstep(float(0.84).sub(w.y), float(0.84).add(w.y), f.y)));
    const szyba = szx.mul(szy);
    // barwa okien z palety (wpis 1) ± odchyłka komórki (dla barwy neon 1 / 0,74 / 0,46 — dawne 1 / 0,62…0,86 / 0,30…0,66);
    // część świecących komórek w drugiej barwie (wpis 0: barwa2, udzial2), udział świecących — wpis 1 .w
    const sw1 = U.uSwBarwa.element(iSw(1)).toVar();
    const sw0 = U.uSwBarwa.element(iSw(0)).toVar();
    // uszkodzony: ~55% komórek gaśnie (hasz komórki); zniszczony gasi wszystko w emisji
    const gasnie = uszk.mul(step(0.45, fract(h.x.mul(13.7).add(h.z.mul(5.3)))));
    const swieci = float(1.0).sub(step(sw1.w, h.x)).mul(float(1.0).sub(gasnie));
    const barwa1 = sw1.rgb.mul(mix(vec3(1.0, 0.837838, 0.652174), vec3(1.0, 1.162162, 1.434783), h.y));
    const druga = float(1.0).sub(step(sw0.w, h2.x));
    const barwa = mix(barwa1, sw0.rgb.mul(mix(0.9, 1.1, h.y)), druga);
    const jas = mix(0.35, 1.25, h.z);
    return vec4(barwa.mul(jas.mul(swieci).mul(szyba)), szyba);
  })().toVar('bmOkna');
  const oknaDzien = Fn(() => {
    const { w, f, h2 } = komorkaOkna();
    // roleta w ~20% komórek: opuszczona od góry szyby do losowej wysokości
    const jest = float(1.0).sub(step(0.2, h2.y));
    const wys = mix(0.25, 0.95, fract(h2.y.mul(17.0)));
    const fy = f.y.sub(0.20).div(0.64);
    const wy = w.y.div(0.64);
    const roleta = jest.mul(smoothstep(float(1.0).sub(wys).sub(wy), float(1.0).sub(wys).add(wy), fy));
    const jasOdb = mix(0.6, 1.4, h2.z);
    return vec4(roleta, jasOdb, 0.0, 0.0);
  })().toVar('bmOknaDzien');

  const { pB, nB } = ukladPartii || ukladBudynku(U);

  // — barwa i szorstkość (rgb, szorstkość)
  const powierzchnia = Fn(() => {
    const mat = U.uMatBarwa.element(iMat(idM)).toVar();
    const p = pB.toVar();
    const n = nB.toVar();
    const jasTon = float(1.0).add(ton.mul(0.14));
    // brud: duże plamy, ziarno, pionowe zacieki na ścianach, kurz na poziomych, ciemniej przy gruncie
    const plamy = szum3x2(p.mul(0.024).add(vec3(ziarnoKopii.mul(17.0), 3.1, 0.0))).toVar();
    const drobne = szum3(p.mul(2.2));
    const gora = smoothstep(0.5, 0.9, n.z).toVar();
    const zaciekiPion = smoothstep(0.50, 0.86, szum3x2(p.mul(vec3(0.22, 0.22, 0.012)).add(vec3(0.0, 0.0, ziarnoKopii))));
    const kurz = smoothstep(0.52, 0.85, szum3(p.mul(0.05).add(vec3(5.0, 9.0, 1.0))));
    const smuga = mix(zaciekiPion, kurz, gora).mul(0.5).mul(U.uBrud);
    const przyGruncie = mix(0.55, 1.0, smoothstep(0.0, 5.0, p.z.add(plamy.sub(0.5).mul(3.0))));
    const jasBrud = mix(1.0, float(0.84).add(plamy.mul(0.32)).mul(float(0.96).add(drobne.mul(0.08))), U.uBrud);
    const brudna = mix(mat.rgb.mul(jasTon).mul(jasBrud), mat.rgb.mul(0.32), smuga).mul(mix(1.0, przyGruncie, U.uBrud)).toVar();
    const szorstBrud = clamp(mat.w.add(plamy.sub(0.5).mul(0.2)).add(smuga.mul(0.15)), 0.04, 1.0);
    // szkło (5) i okna (8) bez brudu
    const zwykla = mix(brudna, mat.rgb.mul(jasTon), czysta);
    const zwyklaSz = mix(szorstBrud, mat.w, czysta);
    // okna: rama ciemna i szorstka, szyba z barwy materiału 8 (ciemna, gładka; odbicie nieba w emisji), roleta —
    // jasna, matowa tkanina za szybą
    const szklo = U.uMatBarwa.element(iMat(8)).toVar();
    const roleta = oknaDzien.x;
    const szybaBarwa = mix(szklo.rgb, vec3(...NIEBO.roleta).mul(mix(0.85, 1.1, oknaDzien.y.sub(0.6).div(0.8))), roleta);
    const oknoBarwa = mix(vec3(0.055, 0.058, 0.062), szybaBarwa, okna.w);
    const oknoSz = mix(0.6, mix(szklo.w, 0.85, roleta), okna.w);
    // oprawa światła: jasna, matowa w barwie światła
    const sw = U.uSwBarwa.element(iSw(rodzaj)).rgb;
    const lampaBarwa = vec3(0.25).add(sw.mul(0.6));
    const barwaCala = mix(mix(zwykla, oknoBarwa, mOkno), lampaBarwa, mLampa);
    const szorstCala = mix(mix(zwyklaSz, oknoSz, mOkno), 0.35, mLampa);
    // stan: osmalenie (uszkodzony) — ciemniej i plamy sadzy; zniszczony — spalona, ciemna barwa gruzu
    const sadza = szum3x2(p.mul(0.019).add(vec3(ziarnoKopii.mul(29.0), 7.1, 2.3))).toVar();
    const plamaSadzy = smoothstep(0.5, 0.68, sadza).mul(uszk);
    const osmalona = barwaCala.mul(0.74).mul(mix(1.0, 0.28, plamaSadzy));
    const spalona = mix(vec3(0.05, 0.045, 0.04), barwaCala.mul(0.16), 0.35).mul(float(0.65).add(sadza.mul(0.7)));
    const barwa = mix(mix(barwaCala, osmalona, uszk), spalona, zniszcz);
    const szorst = mix(szorstCala, 0.95, max(plamaSadzy, zniszcz));
    return vec4(barwa, szorst);
  })().toVar('bmPowierzchnia');

  const metal = U.uMatPar.element(iMat(idM)).x.mul(float(1.0).sub(mOkno).sub(mLampa).max(0.0));

  // — emisja: okna i oprawy (dzień / noc) + światło lamp (tylko nocą) + za dnia odbicie nieba w szybach i światło
  // nieba na powierzchniach rozproszonych
  const emisja = Fn(() => {
    const moc = U.uSwMoc.element(rodzaj).toVar();
    const mocTeraz = mix(moc.y, moc.x, zapalone(U, fract(ziarnoKopii.mul(83.0).add(ziarnoSw.mul(17.0)))));
    const sw = U.uSwBarwa.element(iSw(rodzaj)).rgb;
    const eOkna = okna.rgb.mul(mocTeraz).mul(mOkno);
    // uszkodzony: połowa opraw (neonów, lamp) gaśnie — hasz ziarna oprawy
    const eLampy = sw.mul(mocTeraz).mul(mLampa).mul(float(1.0).sub(uszk.mul(step(0.5, fract(ziarnoSw.mul(37.0).add(ziarnoKopii.mul(11.0)))))));
    const rozproszone = powierzchnia.rgb.mul(float(1.0).sub(metal)).mul(1.0 / Math.PI);
    const odLamp = swiatloLamp(U).mul(rozproszone).mul(U.uNoc);
    const swiatla = eOkna.add(eLampy).add(odLamp).mul(U.uZasilanie).mul(float(1.0).sub(zniszcz));
    // żar w gruzie: kilka plam (szum 3D w układzie budynku), nocą wyraźnie, w dzień ledwie
    // plamy ~25 m tylko w skupiskach (szum ~140 m) — kilka miejsc żaru na budynek, nie cała kupa
    const zar = smoothstep(0.78, 0.92, szum3(pB.mul(0.04).add(vec3(ziarnoKopii.mul(41.0), 1.7, 5.3))))
      .mul(smoothstep(0.55, 0.75, szum3(pB.mul(0.007).add(vec3(3.3, ziarnoKopii.mul(23.0), 0.7))))).mul(zniszcz);
    const eZar = vec3(1.0, 0.3, 0.06).mul(zar.mul(mix(0.03, 1.3, U.uNoc)));

    // dzień: normalna i kierunek do kamery w świecie (Z w górę); kamera ortograficzna — `positionViewDirection` = +Z
    // widoku, perspektywiczna — od fragmentu do kamery
    const n = vec3(0.0, 0.0, 1.0).toVar();
    n.assign(normalWorld.normalize());
    const v = vec3(0.0, 0.0, 1.0).toVar();
    v.assign(cameraWorldMatrix.mul(vec4(positionViewDirection, 0.0)).xyz.normalize());
    const r = reflect(v.negate(), n).toVar();
    const wDol = smoothstep(0.0, 0.9, r.z.negate());
    const doZenitu = smoothstep(-0.02, 1.0, r.z);
    const niebo = mix(mix(vec3(...NIEBO.horyzont), vec3(...NIEBO.dol), wDol), vec3(...NIEBO.zenit), doZenitu);
    const x = float(1.0).sub(clamp(dot(n, v), 0.0, 1.0)).toVar();
    const x2 = x.mul(x);
    const fresnel = float(NIEBO.f0).add(float(1.0 - NIEBO.f0).mul(x2.mul(x2).mul(x)));
    const maskaSzkla = mOkno.mul(okna.w).mul(float(1.0).sub(oknaDzien.x))
      .add(float(1.0).sub(mOkno).sub(mLampa).max(0.0).mul(czysta))
      .mul(float(1.0).sub(zniszcz)).mul(float(1.0).sub(uszk.mul(0.5)));
    const jasOdb = mix(1.0, oknaDzien.y, mOkno);
    const odbicie = min(niebo.mul(fresnel.mul(jasOdb)), vec3(NIEBO.odbicieMaks)).mul(maskaSzkla);
    // światło nieba: ściana (normalna pozioma) najwięcej, dach mniej (ma czaszę mapy otoczenia), spód najmniej
    const irr = mix(mix(vec3(...NIEBO.otoczenieSciana), vec3(...NIEBO.otoczenieGora), max(n.z, 0.0)), vec3(...NIEBO.otoczenieDol), max(n.z.negate(), 0.0));
    const otoczenie = powierzchnia.rgb.mul(float(1.0).sub(metal)).mul(irr).mul(float(1.0).sub(mLampa));
    return swiatla.add(eZar).add(odbicie.add(otoczenie).mul(float(1.0).sub(U.uNoc)));
  })();

  const m = new THREE.MeshStandardNodeMaterial();
  m.name = partia ? 'budynek (partia)' : 'budynek';
  if (positionNode) m.positionNode = positionNode;   // pass cienia bierze `positionNode` materiału (Renderer r183)
  m.colorNode = vec4(powierzchnia.rgb, 1.0);     // pass cienia czyta colorNode.a — jawne 1
  m.roughnessNode = powierzchnia.a;
  m.metalnessNode = metal;
  m.emissiveNode = emisja;
  return m;
}

// ------------------------------------------------------------------------------------------------ grunt

/**
 * Grunt: stonowana ziemia / beton, szum w dwóch skalach i drobne łaty, barwa bazowa z materiału 10 (`grunt`).
 * Przyjmuje cień słońca (`receiveShadow`) i światło lamp budynku (nocą).
 */
export function materialGruntu(U) {
  // szum gruntu w układzie z `uBudynekOdSwiata` siatki gruntu: pojedynczy budynek — układ budynku (grunt obraca się
  // z nim), arkusz — świat (macierz jednostkowa)
  const { pB } = ukladBudynku(U);
  const powierzchnia = Fn(() => {
    const p = pB.toVar();
    const baza = U.uMatBarwa.element(int(U.uPaleta).mul(MAKS_MATERIALOW).add(10)).rgb.toVar();
    const a = szum3x2(vec3(p.xy.mul(0.004), 0.5)).toVar();
    const b = szum3x2(vec3(p.xy.mul(0.05), 4.5));
    const c = szum3(vec3(p.xy.mul(0.9), 9.5));
    // stonowany i bliski szarości (wzór — grunt renderu Cycles): łagodne duże łaty, ciemniejsze plamy, drobne ziarno
    const szary = vec3(dot(baza, vec3(0.2126, 0.7152, 0.0722)));
    const tonBazy = mix(szary, baza, 0.55).toVar();
    const barwa = mix(tonBazy.mul(0.86), tonBazy.mul(1.14), smoothstep(0.3, 0.75, a)).toVar();
    const ciemne = smoothstep(0.45, 0.85, b).mul(0.22);
    const wynik = mix(barwa, tonBazy.mul(0.55), ciemne).mul(float(0.94).add(c.mul(0.12)));
    return vec4(wynik, clamp(float(0.95).sub(ciemne.mul(0.1)), 0.0, 1.0));
  })().toVar('bmGrunt');
  const emisja = Fn(() => {
    const odLamp = swiatloLamp(U).mul(powierzchnia.rgb).mul(1.0 / Math.PI);
    return odLamp.mul(U.uNoc).mul(U.uZasilanie);
  })();
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = 'grunt';
  m.colorNode = vec4(powierzchnia.rgb, 1.0);
  m.roughnessNode = powierzchnia.a;
  m.metalnessNode = float(0.0);
  m.emissiveNode = emisja;
  return m;
}

/**
 * Materiały budynku i gruntu na wspólnych uniformach (graf RAZ). `partia` — dodatkowo materiał partii instancji
 * (tryb miasta): ten sam graf budynku z rekordem instancji, jeden dla wszystkich partii. `podnies` — `iBmB.w` rekordu to
 * wysokość egzemplarza [m] zamiast flagi umowy 1.2 (miasto na zboczu).
 */
export function utworzMaterialy({ partia = false, podnies = false } = {}) {
  const U = utworzUniformy();
  return { U, budynek: materialBudynku(U), partia: partia ? materialBudynku(U, { partia: true, podnies }) : null, grunt: materialGruntu(U) };
}

/** Pomocniki grafu dla innych materiałów strony (`ccg.js` — próba wież z kupionego generatora): hasz, szum. */
export { hasz31, szum3, szum3x2 };
