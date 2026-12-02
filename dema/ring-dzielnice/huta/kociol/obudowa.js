// HUTA — KOCIOŁ: OBUDOWA (etap O1 — SAME BRYŁY do oceny kształtu; czysty JS — bez three i DOM).
//
// Decyzja użytkownika (2026-11-27, `.tmp/huta/kompleks/SPEC.md` § 15): „ZAMKNĄĆ GO… obudowa zamknięta, bez stojących nóg”.
// Wzory: zbliżenie zamkniętego kotła (bryła jednego kotła: piętrowy ośmiokąt — schodkowy cokół z pochylonych płyt, pas
// główny z wielkich płyt pochylonych do środka, kołnierz ścięty do środka, podesty z żółtymi barierkami) i `huta-ukos.jpg`
// / `huta-z-gory.jpg` (trzy kotły zrośnięte w jeden blok). D-24: ośmiokąt o apotemie 900 = pół rozstawu kotłów; D-25:
// WSPÓLNY cokół baterii (suma ośmiokątów, bez ścian między kotłami), pas główny i kołnierz każdego kotła osobno.
//
// Układ komory (`wytop/geometria.js`): y w górę (1:1 — hak wysokości obrazu ściska wszystko nad płaszczyzną gry × 0,42),
// pokład hali y −1300, płaszczyzna gry y −360 (pierścień podpór), wierzch korony y 400 (kołnierz r 640).
//
// PROFIL (odległość ściany od osi kotła wzdłuż normalnej ściany ośmiokąta `d` na wysokości `y`; ściany co 45°, ściana 0 —
// +x, ku linii): poziomy `POZIOMY`, profile `PROFILE`. Przekrój na poziomie = przecięcie ośmiu półpłaszczyzn, więc ściany
// o różnym profilu (ściana ku linii pionowa, ściany na szwie z sąsiadem pionowe na 900) składają się bez szpar.
// PORTY (zgrubnie): komórki ścian, których środek leży w pudle portu, nie rysują się (`PORTY`): skrzynia zatoki taśmy rudy
// przechodzi przez ścianę zachodnią; rury gałęzi wchodzą w ścianę ku linii (x 800) pod płaszczyzną gry.
import { Rej, RODZ } from './bryla.js';
import { KOMORA } from '../wytop/geometria.js';
import { NACZYNIE } from '../formowanie/geometria.js';

const TAU = Math.PI * 2;

/** Apotema obudowy przy pokładzie hali [j.] (D-24: pół rozstawu kotłów baterii 1 800). */
export const APOTEMA = 900;

/**
 * Poziomy profilu [y komory]: cokół (dwa stopnie z półką), opaska na wierzchu cokołu, pas główny (z pasem ostrzegawczym
 * w płaszczyźnie gry y −360), kołnierz ścięty do środka. PROPORCJE: w konwencji gry nad płaszczyzną zostaje tylko 319 j.
 * rysunku, a pod nią 940 j. do pokładu hali — cokół do samej płaszczyzny gry zajmowałby 3/4 wysokości bryły (z ukosa
 * „silos”, próba 1), więc pas główny zaczyna się 300 j. POD płaszczyzną gry (y −660): cokół 640 j., pas główny 300 + 265 j.
 * rysunku, kołnierz 43 j. — jak na zbliżeniu wzoru (cokół i pas główny po ok. 45 %, kołnierz krótki). Pochylenie pasa
 * głównego liniowe w RYSUNKU (bez załomu w płaszczyźnie gry).
 */
export const POZIOMY = Object.freeze([-1300, -1010, -1010, -720, -720, -660, -660, -380, -340, 270, 372]);
/** Indeks poziomu, od którego zaczyna się wierzch cokołu — niżej ściany na szwie są wewnętrzne. */
const I_COKOL_TOP = 5;
/** Pas główny: d (780 → 700) liniowo w wysokości rysunku (pod płaszczyzną gry 1:1, nad nią × 0,42). */
export const pasD = (y) => { const h = y < -360 ? y + 360 : (y + 360) * 0.42; return 780 - 80 * (h + 300) / (300 + 630 * 0.42); };
const PAS = [780, pasD(-380), pasD(-340), 700, 652];
/** Profile ścian `d` [j.] na poziomach `POZIOMY`. */
export const PROFILE = Object.freeze({
  // ściana wolna: cokół 900 → 875 (półka do 850) → 825, opaska 830 na wierzchu cokołu, pas główny 780 → 700, kołnierz → 652
  wolna: Object.freeze([900, 875, 850, 825, 830, 830, ...PAS]),
  // ściana na szwie z sąsiadem (bateria): cokół pionowy na 900 (zrasta się z cokołem sąsiada), wyżej jak wolna
  szew: Object.freeze([900, 900, 900, 900, 900, 900, ...PAS]),
  // ściana ku linii (+x): cokół pionowy na 800 — rury gałęzi (oś x 920 względem kotła, płaszcz r 84, y −966…−798)
  // i kolektor zostają na zewnątrz z luzem 36 j.
  linia: Object.freeze([800, 800, 800, 800, 800, 800, ...PAS]),
  // ściany skośne ku linii (45°, 315°): przy pokładzie 870 — dok żużla (az 37,5°, r 900…1 140) zostaje na zewnątrz
  skosLinii: Object.freeze([870, 850, 835, 815, 820, 820, ...PAS])
});
/** TARAS pod pomostem wytopu (pomost bez słupów): blok od pokładu hali do spodu pomostu, od lica pomostu do jego końca. */
export const TARAS = Object.freeze({ x0: KOMORA.deck.x0 + 10, x1: KOMORA.deck.x1, z: 900, y0: -1300, y1: NACZYNIE.flange.y0, zEnd: 480 });
/** Wierzch (płyta między ośmiokątem kołnierza a koroną): wysokość [y] i promień wewnętrzny (pod koroną r 640). */
export const WIERZCH = Object.freeze({ y: POZIOMY[POZIOMY.length - 1], r: NACZYNIE.flange.rOut - 2 });

/** Porty (pudła osiowe w układzie komory): komórka ściany ze środkiem w pudle nie rysuje się. */
export const PORTY = Object.freeze([
  // skrzynia zatoki taśmy rudy (wnęka w ścianie zachodniej, pod pomostem wytopu) — także wierzch nad wykopem pomostu
  Object.freeze({ id: 'zatoka', x0: -1600, x1: -480, y0: -70, y1: 420, z0: KOMORA.bay.z0 - 26, z1: KOMORA.bay.z1 + 26 })
]);

/** Podesty serwisowe na kołnierzu (ściany, na których stoją; ściany 2 i 6 — tylko bez sąsiada). */
export const PODESTY = Object.freeze({ y: 270, d0: 690, d1: 790, half: 130, grub: 8, barH: 23 });

/** Suwnica nad otworem (`?obudowa=2`, propozycja): most wzdłuż z, dźwigary x ±`dx`, wózek odstawiony na `wozekZ`. */
export const SUWNICA = Object.freeze({ dx: 32, w: 12, y0: 440, h: 26, z: 690, wozekZ: 470 });

// barwy liniowe (albedo) — jak w `bryla.js`
const KOSC = [0.43, 0.41, 0.365];
const KOSC_D = [0.37, 0.355, 0.322];     // cokół — kość przybrudzona
const KOSC_C = [0.3, 0.292, 0.27];       // wierzch przy koronie (oprawa otworu)
const STAL = [0.115, 0.118, 0.128];
const STAL_C = [0.05, 0.052, 0.058];
const ZOLC = [0.62, 0.38, 0.03];
const plyty = (su, sv, brick = false) => (su * 1000 + sv) * (brick ? 1 : -1);

/** Rodzaj ściany k (0…7, normalna pod kątem k · 45° od +x) dla danych sąsiadów (z0 — sąsiad w −z, z1 — w +z). */
export function profileOf(k, szew = {}) {
  if (k === 0) return PROFILE.linia;
  if (k === 1 || k === 7) return PROFILE.skosLinii;
  if (k === 2 && szew.z1) return PROFILE.szew;
  if (k === 6 && szew.z0) return PROFILE.szew;
  return PROFILE.wolna;
}

/** Przekrój obudowy na poziomie i: narożniki c_k (między ścianą k − 1 a k) [x, z]. */
export function sectionAt(i, szew = {}) {
  const d = [];
  for (let k = 0; k < 8; k++) d.push(profileOf(k, szew)[i]);
  const out = [];
  for (let k = 0; k < 8; k++) {
    const a0 = ((k - 1) * TAU) / 8; const a1 = (k * TAU) / 8;
    const n0 = [Math.cos(a0), Math.sin(a0)]; const n1 = [Math.cos(a1), Math.sin(a1)];
    const d0 = d[(k + 7) % 8]; const d1 = d[k];
    const det = n0[0] * n1[1] - n0[1] * n1[0];
    out.push([(d0 * n1[1] - d1 * n0[1]) / det, (n0[0] * d1 - n1[0] * d0) / det]);
  }
  return out;
}

const inPort = (x, y, z) => {
  for (const P of PORTY) if (x > P.x0 && x < P.x1 && y > P.y0 && y < P.y1 && z > P.z0 && z < P.z1) return P.id;
  return null;
};

/**
 * Ściana k między poziomami i a i + 1 jako siatka komórek (porty — komórki pominięte). Zwraca liczbę komórek pominiętych.
 */
function wallBand(B, k, i, S0, S1, cellU = 64, cellV = 90) {
  const a = S0[k]; const b = S0[(k + 1) % 8]; const c = S1[(k + 1) % 8]; const d = S1[k];
  const y0 = POZIOMY[i]; const y1 = POZIOMY[i + 1];
  const len = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - d[0], c[1] - d[1]));
  if (len < 1e-3) return 0;
  const flat = Math.abs(y1 - y0) < 1e-6;
  if (flat && Math.hypot(d[0] - a[0], d[1] - a[1]) < 1e-3 && Math.hypot(c[0] - b[0], c[1] - b[1]) < 1e-3) return 0;
  const nu = Math.max(1, Math.ceil(len / cellU));
  const nv = flat ? 1 : Math.max(1, Math.ceil((y1 - y0) / cellV));
  const ang = (k * TAU) / 8;
  const out = flat ? [0, 1, 0] : [Math.cos(ang), 0.2, Math.sin(ang)];
  const P = (u, v) => {
    const lo = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    const hi = [d[0] + (c[0] - d[0]) * u, d[1] + (c[1] - d[1]) * u];
    return [lo[0] + (hi[0] - lo[0]) * v, y0 + (y1 - y0) * v, lo[1] + (hi[1] - lo[1]) * v];
  };
  let skipped = 0;
  for (let iu = 0; iu < nu; iu++) {
    for (let iv = 0; iv < nv; iv++) {
      const u0 = iu / nu; const u1 = (iu + 1) / nu; const v0 = iv / nv; const v1 = (iv + 1) / nv;
      const m = P((u0 + u1) / 2, (v0 + v1) / 2);
      if (inPort(m[0], m[1], m[2])) { skipped++; continue; }
      B.face(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), out);
    }
  }
  return skipped;
}

/**
 * TARAS: pomost wytopu (x −1 500…−420, z ±900, spód y 354) przestaje stać na słupach — niesie go blok od pokładu hali
 * w kości cokołu; ściana zachodnia w licu pomostu (skrzynia zatoki taśmy przechodzi portem), boki z = ±900 (na szwie
 * z sąsiadem — wewnętrzne), czoło przy kotle x −420 od pasa głównego do boku. Wierzch zakrywa pomost.
 */
function terrace(B, szew) {
  const T = TARAS;
  let skipped = 0;
  const wall = (a, b, out, y0, y1, cu = 64, cv = 110) => {
    if (y1 - y0 < 1e-6) return;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nu = Math.max(1, Math.ceil(len / cu)); const nv = Math.max(1, Math.ceil((y1 - y0) / cv));
    for (let iu = 0; iu < nu; iu++) for (let iv = 0; iv < nv; iv++) {
      const u0 = iu / nu; const u1 = (iu + 1) / nu; const v0 = y0 + (y1 - y0) * iv / nv; const v1 = y0 + (y1 - y0) * (iv + 1) / nv;
      const p = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      const P0 = p(u0); const P1 = p(u1);
      const mx = (P0[0] + P1[0]) / 2; const mz = (P0[1] + P1[1]) / 2;
      if (inPort(mx, (v0 + v1) / 2, mz)) { skipped++; continue; }
      B.face([P0[0], v0, P0[1]], [P1[0], v0, P1[1]], [P1[0], v1, P1[1]], [P0[0], v1, P0[1]], out);
    }
  };
  B.frame().nodec();
  // pasy jak na obudowie: cokół, opaska, pas główny z pasem ostrzegawczym w płaszczyźnie gry
  const bands = [[T.y0, -720, KOSC_D, RODZ.farba, plyty(180, 145, true), 0.8], [-720, -660, STAL, RODZ.stal, plyty(90, 60), 0.9], [-660, -380, KOSC, RODZ.farba, plyty(240, 140), 0.95], [-380, -340, ZOLC, RODZ.pasy, 44, 1], [-340, T.y1, KOSC, RODZ.farba, plyty(240, 315), 1]];
  for (const [y0, y1, col, kind, par, ao] of bands) {
    B.paint(col, kind, par).ao(ao);
    wall([T.x0, T.z], [T.x0, -T.z], [-1, 0, 0], y0, y1);
    if (!szew.z1) wall([T.x0, T.z], [T.x1, T.z], [0, 0, 1], y0, y1);
    if (!szew.z0) wall([T.x0, -T.z], [T.x1, -T.z], [0, 0, -1], y0, y1);
    for (const s of [-1, 1]) wall([T.x1, s * T.zEnd], [T.x1, s * T.z], [1, 0, 0], y0, y1);
  }
  return skipped;
}

/** Barierka (żółć) między punktami [x, z] na wysokości y — jak barierki pomostu wytopu (`bryla.js`). */
function railing(B, ax, az, bx, bz, y, h = PODESTY.barH) {
  const len = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.round(len / 60));
  B.paint(ZOLC, RODZ.farba, 0).ao(1);
  for (let i = 0; i <= n; i++) { const f = i / n; B.box(ax + (bx - ax) * f, y + h / 2, az + (bz - az) * f, 1.6, h / 2, 1.6); }
  B.beam([ax, y + h, az], [bx, y + h, bz], 2.6, 2.6);
  B.beam([ax, y + h / 2, az], [bx, y + h / 2, bz], 1.8, 1.8);
}

/** Podest serwisowy na ścianie k: płyta, dwa wsporniki skośne, barierka z trzech stron. */
function podest(B, k) {
  const Q = PODESTY;
  const ang = (k * TAU) / 8;
  const n = [Math.cos(ang), Math.sin(ang)]; const t = [-n[1], n[0]];
  const at = (d, s) => [n[0] * d + t[0] * s, n[1] * d + t[1] * s];
  B.frame().nodec();
  // płyta pomostu (krata) i czoło w stali
  B.paint(STAL, RODZ.zebra, 4).ao(1);
  const p = [at(Q.d0, -Q.half), at(Q.d1, -Q.half), at(Q.d1, Q.half), at(Q.d0, Q.half)];
  B.face([p[0][0], Q.y, p[0][1]], [p[1][0], Q.y, p[1][1]], [p[2][0], Q.y, p[2][1]], [p[3][0], Q.y, p[3][1]], [0, 1, 0]);
  B.paint(STAL_C, RODZ.stal, 0).ao(0.8);
  B.face([p[0][0], Q.y - Q.grub, p[0][1]], [p[1][0], Q.y - Q.grub, p[1][1]], [p[2][0], Q.y - Q.grub, p[2][1]], [p[3][0], Q.y - Q.grub, p[3][1]], [0, -1, 0]);
  B.face([p[1][0], Q.y - Q.grub, p[1][1]], [p[2][0], Q.y - Q.grub, p[2][1]], [p[2][0], Q.y, p[2][1]], [p[1][0], Q.y, p[1][1]], [n[0], 0, n[1]]);
  for (const s of [-1, 1]) {
    const e0 = s < 0 ? p[0] : p[3]; const e1 = s < 0 ? p[1] : p[2];
    B.face([e0[0], Q.y - Q.grub, e0[1]], [e1[0], Q.y - Q.grub, e1[1]], [e1[0], Q.y, e1[1]], [e0[0], Q.y, e0[1]], [t[0] * s, 0, t[1] * s]);
  }
  // wsporniki skośne od ściany pasa głównego do czoła podestu
  B.paint(STAL, RODZ.stal, 0).ao(0.9);
  const dWall = pasD;
  for (const s of [-0.7, 0.7]) {
    const yb = Q.y - 150;
    const w = at(dWall(yb) - 4, s * Q.half); const f = at(Q.d1 - 10, s * Q.half);
    B.beam([w[0], yb, w[1]], [f[0], Q.y - Q.grub, f[1]], 10, 10);
  }
  // barierka: czoło i dwa boki
  const r0 = at(Q.d0 + 2, -Q.half + 3); const r1 = at(Q.d1 - 3, -Q.half + 3); const r2 = at(Q.d1 - 3, Q.half - 3); const r3 = at(Q.d0 + 2, Q.half - 3);
  railing(B, r1[0], r1[1], r2[0], r2[1], Q.y);
  railing(B, r0[0], r0[1], r1[0], r1[1], Q.y);
  railing(B, r3[0], r3[1], r2[0], r2[1], Q.y);
}

/** Suwnica nad otworem (propozycja): dwa dźwigary wzdłuż z, czołownice z kołami na wierzchu, wózek odstawiony. */
function suwnica(B) {
  const S = SUWNICA;
  const yT = WIERZCH.y;
  B.frame().nodec();
  // czołownice na wierzchu obudowy (po obu stronach otworu w osi z)
  for (const s of [-1, 1]) {
    B.paint(ZOLC, RODZ.farba, plyty(60, 60)).ao(1);
    B.box(0, (yT + S.y0 + S.h) / 2, s * S.z, S.dx + 34, (S.y0 + S.h - yT) / 2, 22, 3);
    B.paint(ZOLC, RODZ.pasy, 16).ao(1);
    B.box(0, S.y0 + S.h + 2, s * S.z, S.dx + 30, 2, 18);
    B.paint(STAL_C, RODZ.stal, 0).ao(0.8);
    for (const sx of [-1, 1]) B.box(sx * (S.dx + 22), yT + 10, s * S.z, 9, 10, 26);
  }
  // dźwigary
  B.paint(ZOLC, RODZ.farba, plyty(120, 40)).ao(1);
  for (const sx of [-1, 1]) B.box(sx * S.dx, S.y0 + S.h / 2, 0, S.w / 2, S.h / 2, S.z);
  B.paint(STAL_C, RODZ.stal, 0).ao(0.9);
  for (let z = -S.z + 90; z < S.z - 40; z += 120) B.box(0, S.y0 + S.h - 2, z, S.dx, 2, 3);
  // wózek z wciągarką, odstawiony przy brzegu (kula wolna)
  B.paint(ZOLC, RODZ.farba, 0).ao(1);
  B.box(0, S.y0 + S.h + 16, S.wozekZ, S.dx + 18, 16, 46, 3);
  B.paint(STAL, RODZ.zebra, 6).ao(1);
  B.box(0, S.y0 + S.h + 34, S.wozekZ - 6, S.dx, 2, 30);
}

/**
 * Obudowa jednego kotła. `szew` — sąsiedzi baterii ({ z0, z1 }: kocioł 1 800 j. w −z / +z — ściany cokołu na szwie
 * wewnętrzne, nie rysują się), `suwnica` — most z suwnicą nad otworem (propozycja). Zwraca rejestrator (`n` wierzchołków)
 * z polem `info` (pominięte komórki portów, ściany szwu).
 */
export function buildHousing({ szew = {}, suwnica: zSuwnica = false, cap = 90000 } = {}) {
  const B = new Rej(cap);
  const S = POZIOMY.map((_, i) => sectionAt(i, szew));
  let skipped = 0;
  let seamFaces = 0;
  B.frame().nodec();
  for (let i = 0; i + 1 < POZIOMY.length; i++) {
    const y0 = POZIOMY[i]; const y1 = POZIOMY[i + 1];
    for (let k = 0; k < 8; k++) {
      const onSeam = (k === 2 && szew.z1) || (k === 6 && szew.z0);
      if (onSeam && i < I_COKOL_TOP) { seamFaces++; continue; }
      // barwy pięter: cokół (kość przybrudzona, płyty 180 × 240), opaska w płaszczyźnie gry (pasy), pas główny (wielkie
      // płyty 240 × 300 na przemian), kołnierz (kość), półki stopni (stal)
      const flat = Math.abs(y1 - y0) < 1e-6;
      if (flat) B.paint(i === 5 ? KOSC_D : STAL, i === 5 ? RODZ.farba : RODZ.stal, plyty(120, 120)).ao(0.85);
      else if (i === 0) B.paint(KOSC_D, RODZ.farba, plyty(180, 145, true)).ao(0.75);
      else if (i === 2) B.paint(KOSC_D, RODZ.farba, plyty(180, 145, true)).ao(0.85);
      else if (i === 4) B.paint(STAL, RODZ.stal, plyty(90, 60)).ao(0.9);
      else if (i === 6) B.paint(KOSC, RODZ.farba, plyty(240, 140)).ao(0.95);
      else if (i === 7) B.paint(ZOLC, RODZ.pasy, 44).ao(1);
      else if (i === 8) B.paint(KOSC, RODZ.farba, plyty(240, 315)).ao(1);
      else B.paint(KOSC, RODZ.farba, plyty(160, 110)).ao(0.95);
      skipped += wallBand(B, k, i, S[i], S[i + 1], 64, i === 6 || i === 8 ? 105 : 90);
    }
  }
  // WIERZCH: od ośmiokąta kołnierza do koła pod koroną (ciemniejsza oprawa otworu)
  const top = S[S.length - 1];
  const yT = WIERZCH.y;
  B.paint(KOSC_C, RODZ.farba, plyty(200, 100)).ao(0.85);
  const segs = 16;
  for (let k = 0; k < 8; k++) {
    const a = top[k]; const b = top[(k + 1) % 8];
    for (let j = 0; j < segs; j++) {
      const f0 = j / segs; const f1 = (j + 1) / segs;
      const o0 = [a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0];
      const o1 = [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1];
      const t0 = Math.atan2(o0[1], o0[0]); const t1 = Math.atan2(o1[1], o1[0]);
      const i0 = [Math.cos(t0) * WIERZCH.r, Math.sin(t0) * WIERZCH.r]; const i1 = [Math.cos(t1) * WIERZCH.r, Math.sin(t1) * WIERZCH.r];
      const mx = (o0[0] + o1[0] + i0[0] + i1[0]) / 4; const mz = (o0[1] + o1[1] + i0[1] + i1[1]) / 4;
      if (inPort(mx, yT, mz)) { skipped++; continue; }
      B.face([i0[0], yT, i0[1]], [o0[0], yT, o0[1]], [o1[0], yT, o1[1]], [i1[0], yT, i1[1]], [0, 1, 0]);
    }
  }
  // TARAS pod pomostem wytopu
  skipped += terrace(B, szew);
  // PODESTY serwisowe na kołnierzu: skosy ku linii zawsze, ściany ±z bez sąsiada
  const podesty = [1, 7];
  if (!szew.z1) podesty.push(2);
  if (!szew.z0) podesty.push(6);
  for (const k of podesty) podest(B, k);
  if (zSuwnica) suwnica(B);
  B.frame().nodec();
  if (B.over) throw new Error(`obudowa: za mała pojemność siatki (brakuje ${B.over} wierzchołków)`);
  B.info = { skipped, seamFaces, podesty: podesty.slice(), suwnica: !!zSuwnica };
  return B;
}

/** Obrys cokołu w płaszczyźnie gry [x, z] (przekrój na wierzchu cokołu) — do rachunków portów i zasady G. */
export function plinthOutline(szew = {}) { return sectionAt(I_COKOL_TOP, szew); }
/** Obrys przy pokładzie hali [x, z]. */
export function baseOutline(szew = {}) { return sectionAt(0, szew); }
/** Odległość punktu [x, z] od wnętrza ośmiokąta o profilu na poziomie i (> 0 — na zewnątrz, wzdłuż najbliższej normalnej). */
export function outsideBy(x, z, i, szew = {}) {
  let m = -Infinity;
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    m = Math.max(m, x * Math.cos(a) + z * Math.sin(a) - profileOf(k, szew)[i]);
  }
  return m;
}
