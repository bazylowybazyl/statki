// HUTA — BATERIA TRZECH PIECÓW: OBRAZ GAŁĘZI RUR, KOLEKTORA I ZAWORÓW GAŁĘZI (etap 6 „montaż całości na żywo”).
//
// Z KAMERY GRY MA BYĆ WIDAĆ, KTÓRY KOCIOŁ LEJE: gałąź to PRZEWÓD POLA (ten sam język co struga w pierścieniach pola na
// wylewce i rękaw pola z grzebieniem bramek) — wzdłuż trasy z układu (`RURY`: wysokość, promień, łuk R 200, oś x 670 do boku
// kolektora) stoją co `KROK` j. OBRĘCZE z licem pola od środka, trzymają je dwie PROWADNICE po bokach i STĘPKA pod spodem,
// PODPORY z pokładu w miejscach z układu; między obręczami z góry widać METAL prowadzony polem. Pod kołnierzem własnego kotła
// (droga < `OPEN_FROM`) rura zostaje zamknięta jak dziś (otoczenie, opcja `fieldFrom`). ZAWÓR GAŁĘZI przy kolektorze: sześć
// klap jak zawór wylewki (otwarte — leżą wzdłuż przewodu, z góry widać płatek za korpusem) i lampka stanu (czerwień /
// zieleń). KOLEKTOR: walczak w kości z oknem pola na grzbiecie — przez okno żar metalu, gdy płynie. LISTWY napełnienia
// trzech zbiorników oparu separatora (konta separatora modelu).
//
// DANE (bez zapętlonej animacji — wszystko ze stanu modelu): profil wypełnienia gałęzi `line.branchFill(b, …)` (czoło —
// pakiety w drodze, kolumna — równo między ogonem a wargą), temperatura i skład metalu gałęzi (`view.branches`: `GAL.T`,
// `GAL.cu`, `GAL.al`), zawór gałęzi (`GAL.valve`), kolektor (`bat.kolektor`), zbiorniki (`bat.image().separator`). Obraz
// przenika stan dwóch ostatnich kroków ułamkiem kroku (`frame(…, alpha)`); OGON kolumny (dopływ z kotła skończony) to nić,
// która cienieje ku ogonowi na `OGON_NICI` j. (`shapeBranchProfile` — czysta funkcja, test monotoniczności) — wraz z ogonem
// biegnie ku kolektorowi i gaśnie, bez cofania.
//
// RYSUNKI: 2 — konstrukcja w MATERIALE STREFY HUTY (ten sam graf i pipeline co kotły — `kociol/materialTSL.js`; siatka
// w ramce kotła K-S ze stanem kotła K-S) i część ruchoma (`galezieTSL.js`: metal, lica pierścieni, klapy, lampki, żar
// kolektora, listwy — w ramce linii).
import * as THREE from 'three';
import { pathSample } from '../wytop/geometria.js';
import { HALA, SPUST } from '../formowanie/geometria.js';
import { GAL, GAL_N, METAL_FIZ } from '../formowanie/linia.js';
import { RODZ, Rej } from '../kociol/bryla.js';
import { KOM } from './komin.js';
import { KOMPLEKS } from './uklad.js';
import { GALEZIE, KOLEKTOR, KOTLY, LINIA_B, RURY, ZBIORNIKI_B } from './ukladBaterii.js';
import { GALEZIE_LOOK, GAL_KIND, GAL_NB, GAL_NBIN, createBranchMaterial, createBranchUniforms } from './galezieTSL.js';

const TAU = Math.PI * 2;
const DT = KOMPLEKS.DT;
/** Droga [j.] od wargi dyszy, od której gałąź jest przewodem pola (kołnierz kotła r 640 kończy się na ok. 692 j.). */
export const OPEN_FROM = 700;
/** Krok obręczy przewodu pola [j. drogi]. */
export const KROK = 64;
/**
 * PRZEWÓD: obręcz r 80…92 (szerokość 10), lico pola — pierścień-rurka r 84 (rurka 2,6) na czole obręczy od strony biegu
 * metalu, prowadnice ±96, stępka 98 pod osią.
 */
export const PRZEWOD = Object.freeze({ rIn: 80, rOut: 92, ringW: 10, emitR: 84, emitTube: 2.6, railOff: 96, railW: 8, railH: 16, keelY: 98, keelW: 14, keelH: 10 });
/** Ogon kolumny: długość, na której nić cienieje ku ogonowi [j.], i najcieńsza nić (udział przekroju na samym ogonie). */
export const OGON_NICI = 260;
export const NIC_MIN = 0.06;
/** Zawór gałęzi: apotem sześciokąta klap [j.], korpus (dwie obręcze r 82…104 co ±16 j.). */
const ZAWOR_G = Object.freeze({ apo: 76, rIn: 82, rOut: 104, half: 16, w: 8 });
/** Okno pola kolektora: połowa kąta wokół grzbietu [rad]. */
const KOL_WIN = 34 * Math.PI / 180;
const YK = KOMPLEKS.YK;

// barwy liniowe (albedo) — paleta wzorca kotła (`kociol/bryla.js`)
const STAL = [0.115, 0.118, 0.128];
const STAL_C = [0.05, 0.052, 0.058];
const KOSC = [0.43, 0.41, 0.365];
const CZERWIEN = [0.42, 0.036, 0.022];
const ZOLC = [0.62, 0.38, 0.03];

/** Koniec drogi z przewodem pola [j.]: gałęzie boczne — bok kolektora (koniec ścieżki), K-S — czoło kolektora (`sKol`). */
export const branchEnd = (b) => (KOTLY[b].dz === 0 ? GALEZIE[b].sKol : RURY[b].path.len);

/**
 * KSZTAŁT PROFILU DO OBRAZU (czysta funkcja, bez alokacji): `raw` — wypełnienie przedziałów drogi z modelu
 * (`line.branchFill`), `L` — długość drogi gałęzi, `pipeOn` — kolumna, `jetOn` — dopływ z kotła trwa, `tail` — ogon kolumny
 * [j.]. W kolumnie po końcu dopływu nić od ogonu cienieje na `OGON_NICI` j. (udział × (NIC_MIN … 1) — gładko), poza tym
 * profil bez zmian. Wynik w `out` (może być tym samym buforem co `raw`).
 */
export function shapeBranchProfile(raw, L, pipeOn, jetOn, tail, out, tau = OGON_NICI) {
  const n = raw.length;
  const bl = L / n;
  const taper = pipeOn > 0 && jetOn <= 0 && tail >= 0;
  for (let k = 0; k < n; k++) {
    let f = raw[k];
    if (taper && f > 0) {
      const u = ((k + 0.5) * bl - tail) / tau;
      if (u < 1) { const w = u <= 0 ? 0 : u * u * (3 - 2 * u); f *= NIC_MIN + (1 - NIC_MIN) * w; }
    }
    out[k] = f;
  }
  return out;
}

/** T̃ metalu (skala barwy linii: (T − T0) / (T1 − T0) mieszanki) przy temperaturze T [K] i składzie (miedź, glin). */
const MS = METAL_FIZ[0]; const MC = METAL_FIZ[1]; const MA = METAL_FIZ[2];
const T0S = MS.T0; const T1S = MS.T1; const T0C = MC.T0 - MS.T0; const T1C = MC.T1 - MS.T1; const T0A = MA.T0 - MS.T0; const T1A = MA.T1 - MS.T1;
export function metalTnorm(T, cu, al) {
  const t0 = T0S + T0C * cu + T0A * al;
  const t1 = T1S + T1C * cu + T1A * al;
  return (T - t0) / (t1 - t0);
}

/** Rama drogi w s: punkt, styczna, bok (poziomo), góra przekroju. */
function frameAt(path, s, q, out) {
  pathSample(path, s, q);
  const tx = q[3]; const ty = q[4]; const tz = q[5];
  let lx = tz; let lz = -tx;
  const ll = Math.hypot(lx, lz) || 1;
  lx /= ll; lz /= ll;
  // góra = t × l (l = (lx, 0, lz))
  const ux = ty * lz; const uy = tz * lx - tx * lz; const uz = -ty * lx;
  out.p = [q[0], q[1], q[2]];
  out.t = [tx, ty, tz];
  out.l = [lx, 0, lz];
  const ul = Math.hypot(ux, uy, uz) || 1;
  out.u = [ux / ul, uy / ul, uz / ul];
  return out;
}
const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const rad = (F, th) => add3(F.l.map((v) => v * Math.cos(th)), F.u, Math.sin(th));

/** Pozycje obręczy gałęzi b (droga [j.]) — bez obręczy przy zaworze (korpus zaworu zajmuje ±40 j.). */
export function ringStations(b) {
  const out = [];
  const sV = GALEZIE[b].sValve;
  const sE = branchEnd(b) - 24;
  for (let s = OPEN_FROM + 10; s <= sE; s += KROK) if (Math.abs(s - sV) > 40) out.push(s);
  return out;
}

// =====================================================================================================================
// KONSTRUKCJA (materiał strefy huty — `Rej` wzorca kotła, układ kotła K-S: x linii + 250)
function buildConstruction() {
  const R = new Rej(260000);
  const OX = -KOTLY[1].dx;
  R.frameAt(OX, 0, 0);
  const q = new Float64Array(6);
  const F = {};
  const P = PRZEWOD;
  const raw = (p, n, u, v) => R.raw(p[0] + OX, p[1], p[2], n[0], n[1], n[2], u, v);
  /** Pierścień przekroju (rIn…rOut, szerokość w) wokół osi drogi w s. */
  const band = (path, s, rIn, rOut, w, sides = 24) => {
    frameAt(path, s, q, F);
    const a = add3(F.p, F.t, -w / 2);
    const b = add3(F.p, F.t, w / 2);
    for (let k = 0; k < sides; k++) {
      const t0 = -Math.PI / 2 + (k / sides) * TAU; const t1 = -Math.PI / 2 + ((k + 1) / sides) * TAU;
      const n0 = rad(F, t0); const n1 = rad(F, t1);
      for (const [r, sg] of [[rOut, 1], [rIn, -1]]) {
        const A0 = add3(a, n0, r); const A1 = add3(a, n1, r); const B0 = add3(b, n0, r); const B1 = add3(b, n1, r);
        const N0 = n0.map((v) => v * sg); const N1 = n1.map((v) => v * sg);
        raw(A0, N0, t0 * r, 0); raw(B0, N0, t0 * r, w); raw(B1, N1, t1 * r, w);
        raw(A0, N0, t0 * r, 0); raw(B1, N1, t1 * r, w); raw(A1, N1, t1 * r, 0);
      }
      for (const [c, sg] of [[a, -1], [b, 1]]) {
        const nn = F.t.map((v) => v * sg);
        const I0 = add3(c, n0, rIn); const I1 = add3(c, n1, rIn); const O0 = add3(c, n0, rOut); const O1 = add3(c, n1, rOut);
        raw(I0, nn, 0, 0); raw(O0, nn, 0, 0); raw(O1, nn, 0, 0);
        raw(I0, nn, 0, 0); raw(O1, nn, 0, 0); raw(I1, nn, 0, 0);
      }
    }
  };
  /** Pręt wzdłuż drogi (s0…s1) przesunięty o (bok, góra) od osi, przekrój w × h — odcinki belek. */
  const rail = (path, s0, s1, off, up, w, h, step = 24) => {
    let prev = null;
    for (let s = s0; ; s += step) {
      const sc = Math.min(s, s1);
      frameAt(path, sc, q, F);
      const p = add3(add3(F.p, F.l, off), F.u, up);
      if (prev) R.beam(prev, p, w, h);
      prev = p;
      if (sc >= s1) break;
    }
  };
  for (let b = 0; b < GAL_NB; b++) {
    const path = RURY[b].path;
    const s0 = OPEN_FROM;
    const s1 = branchEnd(b);
    // OBRĘCZE (stal) w stałym kroku
    R.paint(STAL, RODZ.stal, 0);
    for (const s of ringStations(b)) band(path, s, P.rIn, P.rOut, P.ringW);
    // PROWADNICE po bokach (ciemna stal, listwa w żółci na wierzchu) i STĘPKA pod spodem
    for (const sd of [-1, 1]) {
      R.paint(STAL_C, RODZ.stal, 0);
      rail(path, s0, s1, sd * P.railOff, 0, P.railW, P.railH);
      R.paint(ZOLC, RODZ.farba, 0);
      rail(path, s0 + 6, s1 - 6, sd * P.railOff, P.railH / 2 + 0.8, P.railW - 2, 1.6);
    }
    R.paint(STAL, RODZ.stal, 0);
    rail(path, s0, s1, 0, -P.keelY, P.keelW, P.keelH);
    // PODPORY z pokładu hali: słup do stępki (przewód) albo siodło z obejmą (zamknięta rura pod kotłem)
    const sup = KOTLY[b].dz === 0 ? SPUST.cols.map((x) => [x, 0]) : RURY[b].podpory;
    for (const [x, z] of sup) {
      let sBest = 0; let dBest = Infinity;
      for (let s = 0; s <= path.len; s += 4) { pathSample(path, s, q); const d = Math.hypot(q[0] - x, q[2] - z); if (d < dBest) { dBest = d; sBest = s; } }
      frameAt(path, sBest, q, F);
      const y = F.p[1];
      const open = sBest >= OPEN_FROM;
      const top = open ? y - P.keelY - P.keelH / 2 : y - SPUST.rOut - 14;
      R.paint(STAL, RODZ.stal, 0);
      R.beam([x, HALA.deckY + 16, z], [x, top, z], 16, 16);
      R.paint(STAL_C, RODZ.stal, 0);
      R.box(x, HALA.deckY + 8, z, 34, 8, 34);
      if (open) R.box(x, top + 4, z, 22, 4, 22);
      else {
        R.box(x, top + 6, z, 26, 6, 40);
        R.tube([x - F.t[0] * 7, y, z - F.t[2] * 7], [x + F.t[0] * 7, y, z + F.t[2] * 7], SPUST.rOut + 4, SPUST.rOut + 4, 24, true);
      }
    }
    // ZAWÓR GAŁĘZI: korpus (dwie obręcze), napęd z boku z kołem w żółci (klapy i lampka — część ruchoma)
    {
      const sV = GALEZIE[b].sValve;
      const Z = ZAWOR_G;
      R.paint(STAL, RODZ.stal, 0);
      band(path, sV - Z.half, Z.rIn, Z.rOut, Z.w);
      band(path, sV + Z.half, Z.rIn, Z.rOut, Z.w);
      frameAt(path, sV, q, F);
      R.paint(STAL_C, RODZ.stal, 0);
      for (const sd of [-1, 1]) R.beam(add3(add3(F.p, F.t, sd * Z.half), F.u, -Z.rOut + 2), add3(add3(F.p, F.t, sd * Z.half), F.u, -P.keelY), 10, 10);
      const box = add3(F.p, F.l, Z.rOut + 34);
      R.paint(CZERWIEN, RODZ.farba, 0);
      R.box(box[0], box[1], box[2], 22, 26, 22);
      R.paint(STAL_C, RODZ.stal, 0);
      R.beam(add3(F.p, F.l, Z.rOut - 4), add3(F.p, F.l, Z.rOut + 14), 10, 10);
      // koło ręczne na wierzchu napędu (ośmiokąt prętów)
      R.paint(ZOLC, RODZ.farba, 0);
      const hc = [box[0], box[1] + 34, box[2]];
      for (let k = 0; k < 8; k++) {
        const a0 = (k / 8) * TAU; const a1 = ((k + 1) / 8) * TAU;
        R.tube([hc[0] + Math.cos(a0) * 18, hc[1], hc[2] + Math.sin(a0) * 18], [hc[0] + Math.cos(a1) * 18, hc[1], hc[2] + Math.sin(a1) * 18], 2.2, 2.2, 6);
      }
      R.paint(STAL_C, RODZ.stal, 0);
      R.tube([hc[0], box[1] + 26, hc[2]], [hc[0], hc[1], hc[2]], 3, 3, 8);
    }
  }
  // KOLEKTOR: walczak w kości (x0…x1, r 100) z OKNEM POLA na grzbiecie (±34°), dennice, kołnierze, pasy w czerwieni, stopy
  {
    const K = KOLEKTOR;
    const y = K.y;
    const ring = (rr, a, sg) => [0, y + Math.cos(a) * rr, Math.sin(a) * rr, 0, Math.cos(a) * sg, Math.sin(a) * sg];
    const n = 36;
    const surf = (rr, sg, x0, x1) => {
      for (let k = 0; k < n; k++) {
        const a0 = KOL_WIN + (k / n) * (TAU - 2 * KOL_WIN); const a1 = KOL_WIN + ((k + 1) / n) * (TAU - 2 * KOL_WIN);
        const A = ring(rr, a0, sg); const B = ring(rr, a1, sg);
        const v = (x, P2) => raw([x, P2[1], P2[2]], [0, P2[4], P2[5]], 0, 0);
        v(x0, A); v(x1, A); v(x1, B); v(x0, A); v(x1, B); v(x0, B);
      }
    };
    R.paint(KOSC, RODZ.farba, 0);
    surf(K.r, 1, K.x0, K.x1);
    R.paint(STAL_C, RODZ.stal, 0);
    surf(K.r - 4, -1, K.x0 + 2, K.x1 - 2);
    // brzegi okna (grubość płaszcza)
    for (const sg of [-1, 1]) {
      const a = sg * KOL_WIN;
      const o = [Math.cos(a), Math.sin(a)];
      const nn = [0, -Math.sin(a) * sg, Math.cos(a) * sg].map((v) => v);
      const p = (x, r) => [x, y + o[0] * r, o[1] * r];
      raw(p(K.x0, K.r - 4), nn, 0, 0); raw(p(K.x1, K.r - 4), nn, 0, 0); raw(p(K.x1, K.r), nn, 0, 0);
      raw(p(K.x0, K.r - 4), nn, 0, 0); raw(p(K.x1, K.r), nn, 0, 0); raw(p(K.x0, K.r), nn, 0, 0);
    }
    // dennice (pełne tarcze — zamykają okno od czół)
    R.paint(KOSC, RODZ.farba, 0);
    for (const [x, sg] of [[K.x0, -1], [K.x1, 1]]) {
      for (let k = 0; k < 48; k++) {
        const a0 = (k / 48) * TAU; const a1 = ((k + 1) / 48) * TAU;
        raw([x, y, 0], [sg, 0, 0], 0, 0);
        raw([x, y + Math.cos(a0) * K.r, Math.sin(a0) * K.r], [sg, 0, 0], 0, 0);
        raw([x, y + Math.cos(a1) * K.r, Math.sin(a1) * K.r], [sg, 0, 0], 0, 0);
      }
    }
    // kołnierze przy dennicach, pasy w czerwieni, króćce gałęzi bocznych
    R.paint(STAL_C, RODZ.stal, 0);
    for (const x of [K.x0 + 4, K.x1 - 4]) R.tube([x - 5, y, 0], [x + 5, y, 0], K.r + 8, K.r + 8, 48, true);
    R.paint(CZERWIEN, RODZ.farba, 0);
    for (const x of [K.x0 + 18, K.x1 - 18]) R.tube([x - 4, y, 0], [x + 4, y, 0], K.r + 1.2, K.r + 1.2, 48, false);
    R.paint(STAL, RODZ.stal, 0);
    for (const sz of [-1, 1]) R.tube([K.x, y, sz * (K.r - 6)], [K.x, y, sz * (K.r + 16)], PRZEWOD.rOut + 6, PRZEWOD.rOut + 6, 32, true);
    // stopy (siodła) na pokładzie hali
    R.paint(STAL, RODZ.stal, 0);
    for (const x of [K.x0 + 22, K.x1 - 22]) {
      R.box(x, (y - K.r + HALA.deckY) / 2, 0, 14, (y - K.r - HALA.deckY) / 2, K.r * 0.8);
      R.box(x, HALA.deckY + 7, 0, 30, 7, K.r);
    }
  }
  if (R.over) throw new Error(`gałęzie: za mała pojemność siatki konstrukcji (brakuje ${R.over} wierzchołków)`);
  const g = new THREE.BufferGeometry();
  const nV = R.n;
  const attr = (arr, size) => new THREE.BufferAttribute(arr.slice(0, nV * size), size);
  g.setAttribute('position', attr(R.pos, 3));
  g.setAttribute('aN', attr(R.nor, 3));
  g.setAttribute('aC', attr(R.col, 3));
  g.setAttribute('aK', attr(R.kk, 2));
  g.setAttribute('aU', attr(R.uv, 3));
  g.setAttribute('aD', attr(R.dec, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(900, -900, 0), 3000);
  return { geometry: g, verts: nV };
}

// =====================================================================================================================
// CZĘŚĆ RUCHOMA (materiał `galezieTSL.js`, ramka linii)
/** Rejestrator siatki ruchomej: pozycja (oś dla metalu), normalna / promień, (rodzaj, gałąź, s, parametr), zawias, oś zawiasu. */
function dynBuilder(cap) {
  const B = { n: 0, pos: new Float32Array(cap * 3), nor: new Float32Array(cap * 3), g: new Float32Array(cap * 4), h: new Float32Array(cap * 3), t: new Float32Array(cap * 3) };
  B.v = (p, n, kind, b, s, par, h = null, t = null) => {
    const i = B.n++;
    if (i >= cap) throw new Error('gałęzie: za mała pojemność siatki ruchomej');
    B.pos.set(p, i * 3); B.nor.set(n, i * 3);
    B.g[i * 4] = kind; B.g[i * 4 + 1] = b; B.g[i * 4 + 2] = s; B.g[i * 4 + 3] = par;
    if (h) B.h.set(h, i * 3);
    if (t) B.t.set(t, i * 3);
  };
  return B;
}
function buildDynamic() {
  const B = dynBuilder(120000);
  const q = new Float64Array(6);
  const F = {};
  const P = PRZEWOD;
  const SIDES = 16;
  for (let b = 0; b < GAL_NB; b++) {
    const path = RURY[b].path;
    const s0 = OPEN_FROM - 10;
    const s1 = branchEnd(b);
    // METAL: pierścienie wierzchołków co ≤ 8 j. drogi (oś + kierunek promienia; promień liczy shader z wypełnienia)
    const ss = [];
    for (let s = s0; s < s1; s += 8) ss.push(s);
    ss.push(s1);
    const rings = ss.map((s) => { frameAt(path, s, q, F); return { s, p: F.p.slice(), n: Array.from({ length: SIDES + 1 }, (_, j) => rad(F, -Math.PI / 2 + (j / SIDES) * TAU)) }; });
    for (let i = 0; i + 1 < rings.length; i++) {
      const A = rings[i]; const C = rings[i + 1];
      for (let j = 0; j < SIDES; j++) {
        const th0 = -Math.PI / 2 + (j / SIDES) * TAU; const th1 = -Math.PI / 2 + ((j + 1) / SIDES) * TAU;
        B.v(A.p, A.n[j], GAL_KIND.metal, b, A.s, th0); B.v(C.p, C.n[j], GAL_KIND.metal, b, C.s, th0); B.v(C.p, C.n[j + 1], GAL_KIND.metal, b, C.s, th1);
        B.v(A.p, A.n[j], GAL_KIND.metal, b, A.s, th0); B.v(C.p, C.n[j + 1], GAL_KIND.metal, b, C.s, th1); B.v(A.p, A.n[j + 1], GAL_KIND.metal, b, A.s, th1);
      }
    }
    // LICA PÓL: pierścień-rurka na czole każdej obręczy od strony biegu metalu (z góry — kreska w poprzek przewodu)
    for (const s of ringStations(b)) {
      frameAt(path, s, q, F);
      const c = add3(F.p, F.t, P.ringW / 2 + P.emitTube);
      const n = 32; const m = 6;
      const pt = (u, v) => {
        const r = rad(F, u);
        const nn = add3(r.map((x) => x * Math.cos(v)), F.t, Math.sin(v));
        return { p: add3(add3(c, r, P.emitR + P.emitTube * Math.cos(v)), F.t, P.emitTube * Math.sin(v)), n: nn };
      };
      for (let k = 0; k < n; k++) {
        const u0 = (k / n) * TAU; const u1 = ((k + 1) / n) * TAU;
        for (let j = 0; j < m; j++) {
          const v0 = (j / m) * TAU; const v1 = ((j + 1) / m) * TAU;
          const A = pt(u0, v0); const Bq = pt(u1, v0); const C = pt(u1, v1); const D = pt(u0, v1);
          B.v(A.p, A.n, GAL_KIND.emiter, b, s, 0); B.v(Bq.p, Bq.n, GAL_KIND.emiter, b, s, 0); B.v(C.p, C.n, GAL_KIND.emiter, b, s, 0);
          B.v(A.p, A.n, GAL_KIND.emiter, b, s, 0); B.v(C.p, C.n, GAL_KIND.emiter, b, s, 0); B.v(D.p, D.n, GAL_KIND.emiter, b, s, 0);
        }
      }
    }
    // KLAPY ZAWORU: sześciokąt w płaszczyźnie przekroju (oś = bieg metalu d; e1 — góra, e2 = d × e1, więc e1 × e2 = d),
    // klapa k — trójkąt (środek, wierzchołki sześciokąta), zawias = bok sześciokąta; kąt dodatni wychyla środek z biegiem metalu
    {
      const sV = GALEZIE[b].sValve;
      frameAt(path, sV, q, F);
      const d = F.t;
      const e1 = F.u;
      const e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
      const apo = ZAWOR_G.apo;
      const rv = apo / Math.cos(Math.PI / 6);
      const C0 = F.p;
      const pt = (a, r) => add3(add3(C0, e1, Math.cos(a) * r), e2, Math.sin(a) * r);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        const H = pt(a, apo);
        const T = add3(e1.map((v) => -v * Math.sin(a)), e2, Math.cos(a));
        const P0 = pt(a - Math.PI / 6, rv); const P1 = pt(a + Math.PI / 6, rv);
        B.v(C0, d, GAL_KIND.klapa, b, sV, k, H, T); B.v(P0, d, GAL_KIND.klapa, b, sV, k, H, T); B.v(P1, d, GAL_KIND.klapa, b, sV, k, H, T);
      }
      // LAMPKA stanu na napędzie (bok + góra)
      const lp = add3(add3(C0, F.l, ZAWOR_G.rOut + 34), F.u, 27.5);
      const box = (c, hx, hy, hz) => {
        const fc = [[[1, 0, 0], hx], [[-1, 0, 0], hx], [[0, 1, 0], hy], [[0, 0, 1], hz], [[0, 0, -1], hz]];
        for (const [n, hh] of fc) {
          const ax = n[0] !== 0 ? [0, 1, 0] : [1, 0, 0];
          const ay = [n[1] * ax[2] - n[2] * ax[1], n[2] * ax[0] - n[0] * ax[2], n[0] * ax[1] - n[1] * ax[0]];
          const sx = n[0] !== 0 ? hy : hx; const sy = n[2] !== 0 ? hy : hz;
          const cc = add3(c, n, hh);
          const p = (i, j) => add3(add3(cc, ax, i * sx), ay, j * sy);
          B.v(p(-1, -1), n, GAL_KIND.lampa, b, sV, 0); B.v(p(1, -1), n, GAL_KIND.lampa, b, sV, 0); B.v(p(1, 1), n, GAL_KIND.lampa, b, sV, 0);
          B.v(p(-1, -1), n, GAL_KIND.lampa, b, sV, 0); B.v(p(1, 1), n, GAL_KIND.lampa, b, sV, 0); B.v(p(-1, 1), n, GAL_KIND.lampa, b, sV, 0);
        }
      };
      box(lp, 6, 2.5, 6);
    }
  }
  // KOLEKTOR: żar metalu (płat na wysokości osi pod oknem) i lica okna pola (dwa pasy na brzegach okna)
  {
    const K = KOLEKTOR;
    const y = K.y;
    const quad = (A, Bq, C, D, n, kind, b, s, par) => {
      B.v(A, n, kind, b, s, par); B.v(Bq, n, kind, b, s, par); B.v(C, n, kind, b, s, par);
      B.v(A, n, kind, b, s, par); B.v(C, n, kind, b, s, par); B.v(D, n, kind, b, s, par);
    };
    const hw = Math.sin(KOL_WIN) * K.r;
    quad([K.x0 + 10, y + 6, -hw], [K.x1 - 10, y + 6, -hw], [K.x1 - 10, y + 6, hw], [K.x0 + 10, y + 6, hw], [0, 1, 0], GAL_KIND.kolektor, 0, 0, 0);
    for (const sg of [-1, 1]) {
      const a = sg * KOL_WIN;
      const p = (x, r) => [x, y + Math.cos(a) * r, Math.sin(a) * r];
      const n = [0, -Math.sin(a) * sg, Math.cos(a) * sg].map((v) => -v);
      quad(p(K.x0 + 8, K.r - 5), p(K.x1 - 8, K.r - 5), p(K.x1 - 8, K.r - 12), p(K.x0 + 8, K.r - 12), n, GAL_KIND.okno, 0, 0, 0);
    }
  }
  // LISTWY ZBIORNIKÓW OPARU (wierzch każdego zbiornika, 200 j. wzdłuż x; parametr — położenie wzdłuż 0…1)
  {
    const T = ZBIORNIKI_B;
    const xc = (T.x0 + T.x1) / 2 - LINIA_B.x;
    const yb = T.y + T.r + 1.6 + YK;
    T.zs.forEach((zz, k) => {
      const z = zz - LINIA_B.z;
      const N = 20;
      for (let i = 0; i < N; i++) {
        const u0 = i / N; const u1 = (i + 1) / N;
        const xa = xc - 100 + 200 * u0; const xb = xc - 100 + 200 * u1;
        const n = [0, 1, 0];
        B.v([xa, yb, z - 3.5], n, GAL_KIND.listwa, k, 0, u0); B.v([xb, yb, z - 3.5], n, GAL_KIND.listwa, k, 0, u1); B.v([xb, yb, z + 3.5], n, GAL_KIND.listwa, k, 0, u1);
        B.v([xa, yb, z - 3.5], n, GAL_KIND.listwa, k, 0, u0); B.v([xb, yb, z + 3.5], n, GAL_KIND.listwa, k, 0, u1); B.v([xa, yb, z + 3.5], n, GAL_KIND.listwa, k, 0, u0);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  const n = B.n;
  g.setAttribute('position', new THREE.BufferAttribute(B.pos.slice(0, n * 3), 3));
  g.setAttribute('aN', new THREE.BufferAttribute(B.nor.slice(0, n * 3), 3));
  g.setAttribute('aG', new THREE.BufferAttribute(B.g.slice(0, n * 4), 4));
  g.setAttribute('aH', new THREE.BufferAttribute(B.h.slice(0, n * 3), 3));
  g.setAttribute('aT', new THREE.BufferAttribute(B.t.slice(0, n * 3), 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(600, -900, 0), 4000);
  return { geometry: g, verts: n };
}

let _shared = null;
/** Geometrie (raz na stronę) — konstrukcja i część ruchoma. */
function sharedGeometry() {
  if (_shared) return _shared;
  _shared = { con: buildConstruction(), dyn: buildDynamic() };
  return _shared;
}

export class GalezieObraz {
  /**
   * @param {object} o
   * @param {import('three').Object3D} o.lineRoot     ramka linii (układ komory linii)
   * @param {import('three').Object3D} o.kRoot        ramka kotła K-S (konstrukcja w materiale strefy huty)
   * @param {object} o.kettleMaterial                 materiał kotłów (`KociolObraz.material` — ten sam graf i pipeline)
   * @param {object} o.kettleState                    stan kotła K-S (`userData.kociol` — kamera w układzie kotła K-S)
   * @param {object} o.lineU                          zestaw wartości LINII (kamera, słońce, czas — `userData.wytop`)
   */
  constructor({ lineRoot, kRoot, kettleMaterial, kettleState, lineU }) {
    const G = sharedGeometry();
    this.verts = { konstrukcja: G.con.verts, ruchoma: G.dyn.verts };
    this.con = new THREE.Mesh(G.con.geometry, kettleMaterial);
    this.con.name = 'Galezie_konstrukcja';
    this.con.frustumCulled = false;
    this.con.userData.kociol = kettleState;
    this.con.userData.wytop = lineU;
    kRoot.add(this.con);
    this.GU = createBranchUniforms();
    this.material = createBranchMaterial(this.GU);
    this.mesh = new THREE.Mesh(G.dyn.geometry, this.material);
    this.mesh.name = 'Galezie_metal_pole';
    this.mesh.frustumCulled = false;
    this.mesh.userData.wytop = lineU;
    lineRoot.add(this.mesh);
    this.meshes = [this.con, this.mesh];
    // profile: poprzedni i bieżący krok (kształt do obrazu), przenikanie ułamkiem kroku
    this.raw = new Float64Array(GAL_NBIN);
    this.prev = new Float64Array(GAL_NB * GAL_NBIN);
    this.cur = new Float64Array(GAL_NB * GAL_NBIN);
    // stan gałęzi: [T̃, cu, al, faza, L, zawór poprzedni, zawór bieżący, prędkość, metal] × 3
    this.st = new Float64Array(GAL_NB * 12);
    this.lastStep = -10;
    this.kol = new Float64Array(5);
    this.kolGlow = 0;
    this.kolPrev = 0;
    this.kolT = 1; this.kolCu = 0; this.kolAl = 0;
    this.stats = { kroki: 0, leje: -1 };
  }

  setLayers(l) { for (const m of this.meshes) m.layers.set(l); }
  /** (słońce czytają materiały z zestawu linii i globalnych kotła — bez własnych uniformów) */
  setSun() {}
  warmupMeshes() { return this.meshes.slice(); }

  /** Po krokach modelu: profil i stan gałęzi z bieżącego kroku (poprzedni → do przenikania). */
  takeStep(bat) {
    const line = bat.line;
    if (!line) return;
    const BS = line.view.branches;
    const jump = bat.steps !== this.lastStep + 1;
    this.lastStep = bat.steps;
    this.stats.kroki++;
    for (let b = 0; b < GAL_NB; b++) {
      const g = b * GAL_N;
      const o = b * GAL_NBIN;
      const S = this.st;
      const so = b * 12;
      // profil: kształt z modelu (czoło z pakietów, kolumna między ogonem a wargą, nić ogona)
      line.branchFill(b, this.raw);
      for (let k = 0; k < GAL_NBIN; k++) this.prev[o + k] = jump ? 0 : this.cur[o + k];
      const L = BS[g + GAL.L];
      shapeBranchProfile(this.raw, L, BS[g + GAL.pipeOn], BS[g + GAL.jetOn], BS[g + GAL.tail], this.raw);
      for (let k = 0; k < GAL_NBIN; k++) this.cur[o + k] = this.raw[k];
      if (jump) for (let k = 0; k < GAL_NBIN; k++) this.prev[o + k] = this.cur[o + k];
      const m = BS[g + GAL.mass];
      if (m > 0) {
        S[so] = metalTnorm(BS[g + GAL.T], BS[g + GAL.cu], BS[g + GAL.al]);
        S[so + 1] = BS[g + GAL.cu];
        S[so + 2] = BS[g + GAL.al];
      }
      // prędkość metalu (wzór płynie z nią): kolumna — prędkość na wardze, czoło — pakiety (ok. 600 j./s)
      const v = BS[g + GAL.pipeOn] > 0 ? BS[g + GAL.lipV] : (m > 0 ? 560 : 0);
      S[so + 7] = v;
      S[so + 3] += v * DT;
      if (S[so + 3] > 1e6) S[so + 3] -= 1e6;
      S[so + 4] = L;
      S[so + 5] = jump ? BS[g + GAL.valve] : S[so + 6];
      S[so + 6] = BS[g + GAL.valve];
      S[so + 8] = m > 0 ? 1 : 0;
    }
    // KOLEKTOR: żar od środka z masy metalu w kolektorze (i na odcinku do wargi) — wygładzony w czasie symulacji (0,35 s)
    const K = this.kol;
    bat.kolektor(K);
    this.kolPrev = jump ? -1 : this.kolGlow;
    const want = K[0] > 0.05 ? Math.min(1, K[0] / 3) : 0;
    this.kolGlow = this.kolPrev < 0 ? want : this.kolGlow + (want - this.kolGlow) * (1 - Math.exp(-DT / 0.35));
    if (this.kolPrev < 0) this.kolPrev = this.kolGlow;
    if (K[4] >= 0) { this.kolT = metalTnorm(K[1], K[2], K[3]); this.kolCu = K[2]; this.kolAl = K[3]; }
  }

  /**
   * Klatka: profil i stan gałęzi przenikane ułamkiem kroku `alpha`, kolektor (`kolOut` z `bat.kolektor`: masa [t], T [K],
   * miedź, glin, gałąź), listwy zbiorników (`sepSt` — konta separatora `KOM`). `dt` — czas klatki (wygładzanie żaru kolektora).
   */
  frame(bat, alpha, dt, kolOut, sepSt) {
    const GU = this.GU;
    const a = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
    const P = GU.prof.array;
    const prev = this.prev; const cur = this.cur;
    for (let i = 0; i < P.length; i++) {
      const k = i * 4;
      P[i].set(prev[k] + (cur[k] - prev[k]) * a, prev[k + 1] + (cur[k + 1] - prev[k + 1]) * a, prev[k + 2] + (cur[k + 2] - prev[k + 2]) * a, prev[k + 3] + (cur[k + 3] - prev[k + 3]) * a);
    }
    const S = this.st;
    const A = GU.gal.array;
    for (let b = 0; b < GAL_NB; b++) {
      const so = b * 12;
      A[b * 2].set(S[so], S[so + 1], S[so + 2], S[so + 3] + S[so + 7] * a * DT);
      A[b * 2 + 1].set(S[so + 4] || RURY[b].L, S[so + 5] + (S[so + 6] - S[so + 5]) * a, S[so + 8], 0);
    }
    // kolektor: żar od środka, gdy płynie metal (stan kroku przenikany ułamkiem kroku — `takeStep`)
    const glow = this.kolPrev + (this.kolGlow - this.kolPrev) * a;
    GU.kol.value.set(this.kolT || 1, this.kolCu || 0, this.kolAl || 0, glow);
    void kolOut; void dt;
    if (sepSt) {
      GU.tank.value.set(sepSt[KOM.tank0], sepSt[KOM.tank1], sepSt[KOM.tank2], sepSt[KOM.tankFill]);
      GU.tank2.value.set(sepSt[KOM.tankDrain] >= 0 ? Math.floor(sepSt[KOM.tankDrain]) : -1, 1, 0, 0);
    }
    this.stats.leje = bat.pouring;
  }
}
GalezieObraz.OPEN_FROM = OPEN_FROM;
export { GALEZIE_LOOK };
