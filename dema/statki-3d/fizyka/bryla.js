// Generator statków 3D — fizyka okrętu: BRYŁA 3D (okręt obrócony z poziomu w pion; bez three, bez DOM; Node i przeglądarka).
//
// Płaska siatka okrętu (`fizyka/cialo.js`) widzi tylko rzut z góry: dla okrętu postawionego w pionie trafienie zabrałoby
// całą kolumnę, czyli okręt od dziobu po rufę. Ten moduł buduje okręt jako BRYŁĘ silnika gry (`HullBodies.createSolid`,
// reguła `kadluby-belki`, „CIAŁA 3D”): regularna kratownica 3D w układzie MODELU okrętu (+X dziób, +Y lewa burta, +Z góra),
// komórka 15 j. jak siatka płaska, ustawiona w świecie kwaternionem (orientacja `ORIENTACJA_PION`: oś długości wzdłuż Z
// świata, pokład ku +Y świata — ku nadlatującemu taranowi).
//
// KRATOWNICA: kolumny = szablon PŁASKIEJ siatki zderzeń (ta sama maska rzutu brył i silników, domknięta i z okapem — kolumna
// (ix, iy) bryły to komórka (ix, iy) okrętu płaskiego), w pionie od `Z0` co 15 j.: komórka należy do bryły, gdy jej przedział
// z pokrywa ≥ 30% komórki z zakresem wysokości kolumny (spód i wierzch mas `gen/forma/masy.js` w kolumnie z zapasem okapu,
// beczki silników ±25 j.). Budowa jak bryły gry (`buildBeamStructure`, mostki między składowymi `bridgeVoxelComponents`).
// Masa zderzeń = masa okrętu płaskiego (ten sam okręt), pancerz zderzeń — profil pancernika, HP węzła — jak komórka płaska.
//
// API:
//   strukturaBryly()                 // kratownica (raz na proces): { structure, siatka3, szablon3, … }
//   const b = utworzBryleOkretu({ x, y, z, q })   // początek układu modelu w świecie dema, kwaternion model → świat
//   b.traf(X, Y, bron, { kierunek, sonda, z })    // pocisk w płaszczyźnie gry (pas broni); z — wysokość celu: |z| > pas → chybia
//   b.tnij(X0, Y0, X1, Y1, opc)                   // rzaz Hexlance'a (pas ± 35 j., w pasie broni)
//   b.tnijPrzekroj(opc)                           // rzaz przeciągnięty przez cały przekrój bryły w pasie (przejścia co 45 j.)
//   b.stan()                                      // StanBryly (niżej) — te same tablice przy każdym wołaniu
//   krokCial([plaski, bryla], dt) z cialo.js       // krok wspólny (bryła ma _przedKrokiem / _poKroku / perf)
//
// StanBryly (komórka k = ix + iy·nx + iz·nx·ny kratownicy w układzie MODELU: x ∈ [X0 + ix·cs, +cs), y, z — tak samo):
//   cialo Int16Array(N)    −2 poza szablonem, −1 martwa, 0 bryła, n ≥ 1 wrak nr n
//   przesun Float32Array(N·3)   wgniecenie węzła (węzeł − spoczynek) w osiach MODELU (układ ciała = układ modelu)
//   przesunOst             ostatnie wgniecenie (martwa — sprzed śmierci)
//   smierc Float32Array(N·4)    (czas śmierci, vx, vy, vz świata dema); smiercPoza Float32Array(N·8) — poza
//                          właściciela w chwili śmierci (qx, qy, qz, qw, tx, ty, tz, 0)
//   ciala [{ nr, zywe, wrak, qx, qy, qz, qw, m: Float64Array(9) (świat ← model, wierszami), tx, ty, tz,
//            x, y, z (środek masy), vx, vy, vz, wx, wy, wz, kat, pochylenie }]
//            punkt modelu p ciała leży w świecie w m·p + t
//   liczbaCial, wersja, krok, czas, noweSmierci, liczbaNowych — jak StanCiala (`fizyka/cialo.js`)
//   cialaPrzed, cialaPrzed2, cialaPrzed3, rodzicHistorii, czasPrzed, pola `gladko` / `gladkoSpline` bryły — historia póz
//   i zegar obrazu jak w `cialo.js` (`gladko.js`)
import { HullBodies, HEX_PITCH_PX, HULL_BODY_CONFIG } from '../../../src/game/hullBodies.js';
import { buildBeamStructure } from '../../../src/game/beamBody3D.js';
import { bridgeVoxelComponents } from '../../../src/game/voxelBody3D.js';
import { bodyRotation } from '../../../src/game/beamBand3D.js';
import { craterOptsFor, rocketCraterHit } from '../../../src/game/hullCraters.js';
import { MASTER_WEAPONS } from '../../../src/data/weapons.js';
import { masyPancernika, wRzucieMasy, wysokoscGory } from '../gen/forma/masy.js';
import { POL_KROKU, OPOZNIENIE_SPLINE, kopiujPozeBryly, mieszajPozeBryly, pozaStartuObrazuBryly, rekordPozyBryly } from './gladko.js';
import { normalizujSpec } from '../gen/kontrakt.js';
import { BRONIE, HEXLANCE, MASA_GRY, PROFIL, SILNIKI_RZUT, impulsBroni, utworzCialoOkretu, zarejestrujWlasciciela } from './cialo.js';

/** Kwaternion model → świat okrętu POSTAWIONEGO W PIONIE: dziób (+X modelu) w górę (+Z), pokład (+Z modelu) ku +Y świata. */
export const ORIENTACJA_PION = Object.freeze({ x: -0.5, y: -0.5, z: -0.5, w: 0.5 });
/** Spód kratownicy w osi Z modelu i liczba warstw (−45 … 90 j.: kil −41, pokład 33, nadbudówka do 83). */
export const Z0_BRYLY = -45;
export const NZ_BRYLY = 9;
/** Wysokość beczek silników MAIN w modelu (średnica ~0,08 L, oś dysz z = 0). */
const SILNIK_Z = 25;
/** Zapas okapu w rzucie przy zbieraniu wysokości kolumny [j.] (maska płaska ma okap 8 j.). */
const ZAPAS_KOLUMNY = 9;
/** Udział komórki w zakresie wysokości kolumny, od którego komórka należy do bryły. */
const POKRYCIE_Z = 0.3;
/** Pas broni gry (|z| ≤ pas — pociski, wiązki, rzaz). */
export const PAS_BRONI = HULL_BODY_CONFIG.weaponBand;
const SONDA_PRZED = 600, SONDA_ZA = 80;
const CZAS_NIGDY = -1e4;

const wSilniku = (x, y) => {
  const ay = y < 0 ? -y : y;
  for (const r of SILNIKI_RZUT) if (x >= r[0] && x <= r[1] && ay >= r[2] && ay <= r[3]) return true;
  return false;
};

let _struktura = null;
/**
 * Kratownica bryły pancernika (raz na proces). Zwraca { structure, siatka3: { nx, ny, nz, cs, X0, Y0, Z0 }, szablon3,
 * masaPlaska, pancerz, zakresZ: { lo, hi } (Float32Array na kolumnę), mostki, budowaMs }.
 */
export function strukturaBryly() {
  if (_struktura) return _struktura;
  const t0 = now();
  // szablon kolumn = siatka zderzeń okrętu płaskiego (maska rzutu brył i silników z okapem); ciało zwolnione od razu
  const wzor = utworzCialoOkretu();
  const s2 = wzor.siatka, szablon2 = wzor.szablon;
  const b2 = wzor.okret.beamHull.body;
  const masaPlaska = b2.mass, pancerz = b2.collisionArmor;
  wzor.zwolnij();
  const { nx, ny, cs, X0, Y0 } = s2;
  const nz = NZ_BRYLY, Z0 = Z0_BRYLY, N2 = nx * ny, N = N2 * nz;
  // — zakres wysokości kolumny: masy i beczki silników pod kwadratem kolumny poszerzonym o okap
  const masy = masyPancernika(normalizujSpec()).masy;
  const lo = new Float32Array(N2).fill(Infinity), hi = new Float32Array(N2).fill(-Infinity);
  for (let k = 0; k < N2; k++) {
    if (!szablon2[k]) continue;
    const ix = k % nx, iy = (k - ix) / nx;
    const x0 = X0 + ix * cs - ZAPAS_KOLUMNY, x1 = X0 + (ix + 1) * cs + ZAPAS_KOLUMNY;
    const y0 = Y0 + iy * cs - ZAPAS_KOLUMNY, y1 = Y0 + (iy + 1) * cs + ZAPAS_KOLUMNY;
    for (let a = 0; a <= 6; a++) for (let c = 0; c <= 6; c++) {
      const px = x0 + (x1 - x0) * a / 6, py = y0 + (y1 - y0) * c / 6;
      for (const m of masy) {
        if (!wRzucieMasy(m, px, py)) continue;
        if (m.zDol < lo[k]) lo[k] = m.zDol;
        const g = wysokoscGory(m, px, py);
        if (g > hi[k]) hi[k] = g;
      }
      if (wSilniku(px, py)) { if (-SILNIK_Z < lo[k]) lo[k] = -SILNIK_Z; if (SILNIK_Z > hi[k]) hi[k] = SILNIK_Z; }
    }
  }
  // kolumny szablonu bez masy w pobliżu (domknięcie maski) — zakres sąsiada (przegląd wszerz, kolejność stała)
  {
    const kolejka = [];
    for (let k = 0; k < N2; k++) if (szablon2[k] && lo[k] < Infinity) kolejka.push(k);
    for (let h = 0; h < kolejka.length; h++) {
      const k = kolejka[h], ix = k % nx, iy = (k - ix) / nx;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const jx = ix + dx, jy = iy + dy;
        if (jx < 0 || jy < 0 || jx >= nx || jy >= ny) continue;
        const j = jx + jy * nx;
        if (!szablon2[j] || lo[j] < Infinity) continue;
        lo[j] = lo[k]; hi[j] = hi[k];
        kolejka.push(j);
      }
    }
  }
  // — komórki 3D
  const maska = new Uint8Array(N);
  for (let k = 0; k < N2; k++) {
    if (!szablon2[k] || !(lo[k] < hi[k])) continue;
    let ile = 0;
    for (let iz = 0; iz < nz; iz++) {
      const z0 = Z0 + iz * cs, z1 = z0 + cs;
      if (Math.min(z1, hi[k]) - Math.max(z0, lo[k]) >= POKRYCIE_Z * cs) { maska[k + iz * N2] = 1; ile++; }
    }
    if (!ile) {
      const iz = Math.max(0, Math.min(nz - 1, Math.floor(((lo[k] + hi[k]) * 0.5 - Z0) / cs)));
      maska[k + iz * N2] = 1;
    }
  }
  const zaj = (ix, iy, iz) => ix >= 0 && iy >= 0 && iz >= 0 && ix < nx && iy < ny && iz < nz && maska[ix + iy * nx + iz * N2] === 1;
  // głębokość od powierzchni (przegląd wszerz po 6 sąsiadach)
  const glebokosc = new Int16Array(N);
  const kol = [];
  for (let k = 0; k < N; k++) {
    if (!maska[k]) continue;
    const iz = Math.floor(k / N2), r = k - iz * N2, iy = Math.floor(r / nx), ix = r - iy * nx;
    if (!zaj(ix - 1, iy, iz) || !zaj(ix + 1, iy, iz) || !zaj(ix, iy - 1, iz) || !zaj(ix, iy + 1, iz) || !zaj(ix, iy, iz - 1) || !zaj(ix, iy, iz + 1)) {
      glebokosc[k] = 1; kol.push(k);
    }
  }
  for (let h = 0; h < kol.length; h++) {
    const k = kol[h], iz = Math.floor(k / N2), r = k - iz * N2, iy = Math.floor(r / nx), ix = r - iy * nx;
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      if (!zaj(ix + dx, iy + dy, iz + dz)) continue;
      const j = ix + dx + (iy + dy) * nx + (iz + dz) * N2;
      if (glebokosc[j]) continue;
      glebokosc[j] = glebokosc[k] + 1;
      kol.push(j);
    }
  }
  const cells = [];
  for (let iz = 0; iz < nz; iz++) for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
    const k = ix + iy * nx + iz * N2;
    if (!maska[k]) continue;
    const surface = glebokosc[k] === 1;
    cells.push({
      ix, iy, iz,
      x: X0 + (ix + 0.5) * cs, y: Y0 + (iy + 0.5) * cs, z: Z0 + (iz + 0.5) * cs,
      surface, depth: glebokosc[k], coverage: surface ? 0.85 : 1, r: 0.55, g: 0.57, b: 0.6,
    });
  }
  const vox = { cells, solidMask: maska, nx, ny, nz, cellSize: cs, origin: { x: X0, y: Y0, z: Z0 } };
  const mostki = bridgeVoxelComponents(vox);
  const structure = buildBeamStructure(vox, { bulkheadEvery: 0, frameStride: 2, maxFrameSpan: 14 });
  const szablon3 = new Uint8Array(N);
  { const s = structure.nodeStore; for (let i = 0; i < s.count; i++) szablon3[s.ix[i] + s.iy[i] * nx + s.iz[i] * N2] = 1; }
  _struktura = {
    structure, siatka3: Object.freeze({ nx, ny, nz, cs, X0, Y0, Z0 }), szablon3, siatka2: s2, szablon2,
    masaPlaska, pancerz, zakresZ: { lo, hi }, mostki,
    wezly: structure.nodeStore.count, belki: structure.beamStore.count, budowaMs: now() - t0,
  };
  return _struktura;
}

/** Komórka kratownicy pod punktem modelu (−1 poza kratownicą). */
export function komorka3(s, x, y, z) {
  const ix = Math.floor((x - s.X0) / s.cs), iy = Math.floor((y - s.Y0) / s.cs), iz = Math.floor((z - s.Z0) / s.cs);
  return ix >= 0 && iy >= 0 && iz >= 0 && ix < s.nx && iy < s.ny && iz < s.nz ? ix + iy * s.nx + iz * s.nx * s.ny : -1;
}

/**
 * Indeks „najbliższa komórka szablonu” w 3D (kotwica punktu modelu dla obrazu — części poza kratownicą: okapy, maszty,
 * lufy): kratownica powiększona o `zapasXY` / `zapasZ` komórek, w każdej numer najbliższej komórki szablonu (przegląd
 * wszerz po 26 sąsiadach od wszystkich komórek szablonu naraz, kolejność stała). Komórka szablonu — ona sama.
 * @returns {{ zx: number, zy: number, zz: number, ex: number, ey: number, ez: number, naj: Int32Array }}
 */
export function indeksNajblizszych3(s, szablon, zapasXY = 2, zapasZ = 3) {
  const zx = zapasXY, zy = zapasXY, zz = zapasZ;
  const ex = s.nx + 2 * zx, ey = s.ny + 2 * zy, ez = s.nz + 2 * zz, E = ex * ey * ez;
  const naj = new Int32Array(E).fill(-1);
  const kol = new Int32Array(E);
  let n = 0;
  for (let iz = 0; iz < s.nz; iz++) for (let iy = 0; iy < s.ny; iy++) for (let ix = 0; ix < s.nx; ix++) {
    const k = ix + iy * s.nx + iz * s.nx * s.ny;
    if (!szablon[k]) continue;
    const e = ix + zx + (iy + zy) * ex + (iz + zz) * ex * ey;
    naj[e] = k; kol[n++] = e;
  }
  for (let h = 0; h < n; h++) {
    const e = kol[h], kz = Math.floor(e / (ex * ey)), r = e - kz * ex * ey, ky = Math.floor(r / ex), kx = r - ky * ex;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const jx = kx + dx, jy = ky + dy, jz = kz + dz;
      if (jx < 0 || jy < 0 || jz < 0 || jx >= ex || jy >= ey || jz >= ez) continue;
      const j = jx + jy * ex + jz * ex * ey;
      if (naj[j] >= 0) continue;
      naj[j] = naj[e]; kol[n++] = j;
    }
  }
  // KOLUMNY: komórka płaskiej siatki (kotwica trójkąta, `aKomorka`) × wysokość (z zapasem zz) → najbliższa komórka
  // szablonu W TEJ SAMEJ kolumnie (−1 — kolumna bez komórek). Kotwica wierzchołka obrazu bierze kolumnę z przypięcia
  // płaskiego, a wysokość ze środka kawałka — kolumna ix kotwicy = kolumna sortowania trójkątów (zakresy kopii bez zapasu).
  const N2 = s.nx * s.ny, nxy = N2;
  const kolumny = new Int32Array(N2 * ez).fill(-1);
  for (let c = 0; c < N2; c++) {
    for (let jz = 0; jz < ez; jz++) {
      const iz = jz - zz;
      let best = -1, bd = Infinity;
      for (let kz = 0; kz < s.nz; kz++) {
        if (!szablon[c + kz * nxy]) continue;
        const d = Math.abs(kz - iz);
        if (d < bd) { bd = d; best = c + kz * nxy; }
      }
      kolumny[c + jz * N2] = best;
    }
  }
  return { zx, zy, zz, ex, ey, ez, naj, kolumny, szablon };
}

/**
 * Kotwica WIERZCHOŁKA obrazu bryły: kolumna = komórka płaskiego przypięcia `k2` (aKomorka), wysokość z środka kawałka
 * `z` (układ modelu) — najbliższa komórka szablonu w tej kolumnie; `k2` < 0 (bez przypięcia) — kotwica punktu (x, y, z).
 */
export function kotwicaWierzcholka3(s, ind, k2, x, y, z) {
  if (!(k2 >= 0)) return kotwica3(s, ind, x, y, z);
  let jz = Math.floor((z - s.Z0) / s.cs) + ind.zz;
  if (jz < 0) jz = 0; else if (jz >= ind.ez) jz = ind.ez - 1;
  return ind.kolumny[k2 + jz * s.nx * s.ny];
}

/** Kotwica punktu modelu: komórka szablonu pod nim, poza szablonem — najbliższa (`indeksNajblizszych3`). */
export function kotwica3(s, ind, x, y, z) {
  let jx = Math.floor((x - s.X0) / s.cs) + ind.zx, jy = Math.floor((y - s.Y0) / s.cs) + ind.zy, jz = Math.floor((z - s.Z0) / s.cs) + ind.zz;
  if (jx < 0) jx = 0; else if (jx >= ind.ex) jx = ind.ex - 1;
  if (jy < 0) jy = 0; else if (jy >= ind.ey) jy = ind.ey - 1;
  if (jz < 0) jz = 0; else if (jz >= ind.ez) jz = ind.ez - 1;
  return ind.naj[jx + jy * ind.ex + jz * ind.ex * ind.ey];
}

const _wlBryly = new WeakSet();
const _sonda = { t: 0, x: 0, y: 0 };
const _vel = { x: 0, y: 0 };
const _ciec = { push: true };
const _imp = [0, 0, 0];
const _m = new Float64Array(9);

/**
 * Nowa bryła pionowego okrętu w świecie dema.
 * @param {{ x?: number, y?: number, z?: number, q?: { x: number, y: number, z: number, w: number }, masa?: number,
 *   pancerz?: number, masaGry?: number }} [o]  x, y, z — początek układu modelu w świecie; q — kwaternion model → świat
 *   (domyślnie `ORIENTACJA_PION`); masa — masa zderzeń (domyślnie masa okrętu płaskiego); pancerz — pancerz zderzeń
 */
export function utworzBryleOkretu(o = {}) {
  HullBodies.init();
  const S = strukturaBryly();
  const { structure, siatka3: s } = S;
  const { nx, ny, nz, cs } = s;
  const N2 = nx * ny, N = N2 * nz;
  const q = o.q || ORIENTACJA_PION;
  const X = Number(o.x) || 0, Y = Number(o.y) || 0, Z = Number(o.z) || 0;
  const live = structure.nodeStore.count;
  const masa = Number(o.masa) > 0 ? Number(o.masa) : S.masaPlaska;
  const okret = {
    x: X, y: -Y, vx: 0, vy: 0, angle: 0, angVel: 0, mass: Number(o.masaGry) > 0 ? Number(o.masaGry) : MASA_GRY,
    type: 'battleship', name: 'pancernik-tn (pion)',
  };
  const hull = HullBodies.createSolid(okret, structure, {
    position: { x: X, y: Y, z: Z }, quaternion: { x: q.x, y: q.y, z: q.z, w: q.w },
    collisionArmor: Number(o.pancerz) > 0 ? Number(o.pancerz) : S.pancerz,
    massPerArea: masa / (cs * cs * live), hexPerNode: (cs / HEX_PITCH_PX) ** 2,
  });
  if (!hull) throw new Error('bryła okrętu: createSolid nie zbudował ciała');

  const st = {
    nx, ny, nz, cs, X0: s.X0, Y0: s.Y0, Z0: s.Z0, N, bryla: true,
    cialo: new Int16Array(N), przesun: new Float32Array(N * 3), przesunOst: new Float32Array(N * 3),
    smierc: new Float32Array(N * 4), smiercPoza: new Float32Array(N * 8),
    ciala: [], liczbaCial: 0, wersja: 0, krok: 0, czas: 0, noweSmierci: new Int32Array(N), liczbaNowych: 0,
    cialaPrzed: [], cialaPrzed2: [], cialaPrzed3: [], rodzicHistorii: [-1], czasPrzed: 0,
  };
  for (let k = 0; k < N; k++) { st.smierc[k * 4] = CZAS_NIGDY; st.smiercPoza[k * 8 + 3] = 1; }
  const _stare = new Int16Array(N).fill(-3);
  const _hak = new Uint8Array(N), _hakLista = new Int32Array(N);
  let _hakIle = 0;
  const encje = [okret], zywe = [okret];
  const _sr = [0, 0, 0];
  const licz = { zabiteNadPasem: 0, strzalyPozaPasem: 0, zabiteBronia: 0 };

  /** Środek komórki k (+ ostatnie wgniecenie) w świecie przy pozie ciała `nr` → `_sr`. */
  function srodekWSwiecie(k, nr) {
    const iz = Math.floor(k / N2), r = k - iz * N2, iy = Math.floor(r / nx), ix = r - iy * nx;
    const px = s.X0 + (ix + 0.5) * cs + st.przesunOst[k * 3];
    const py = s.Y0 + (iy + 0.5) * cs + st.przesunOst[k * 3 + 1];
    const pz = s.Z0 + (iz + 0.5) * cs + st.przesunOst[k * 3 + 2];
    const c = st.ciala[nr >= 0 && nr < st.ciala.length ? nr : 0], m = c.m;
    _sr[0] = m[0] * px + m[1] * py + m[2] * pz + c.tx;
    _sr[1] = m[3] * px + m[4] * py + m[5] * pz + c.ty;
    _sr[2] = m[6] * px + m[7] * py + m[8] * pz + c.tz;
    return _sr;
  }

  const bryla = {
    bryla: true, siatka: S.siatka2, siatka3: s, szablon: S.szablon3, szablon3: S.szablon3, okret, encje, zywe,
    skala: 1, profil: PROFIL, struktura: S, licz,
    perf: { silnikMs: 0, stanMs: 0 },

    /** Gładki obraz (`fizyka/gladko.js`): czas i poza śmierci komórek w bazie zegara obrazu strony. */
    gladko: false,
    /** …i wspólne jądro obrazu (`gladko.js`, tryb `spline`). */
    gladkoSpline: false,

    _nowyWrak(w, rodzic) {
      zarejestrujWlasciciela(w, bryla); _wlBryly.add(w);
      const nr = encje.length, r = rodzic ? encje.indexOf(rodzic) : -1;
      dopiszHistorie(nr);
      st.rodzicHistorii[nr] = -1;
      if (r >= 0 && st.cialaPrzed[r].zywe) {
        kopiujPozeBryly(st.cialaPrzed[r], st.cialaPrzed[nr]); st.cialaPrzed[nr].zywe = 1;
        kopiujPozeBryly(st.cialaPrzed2[r], st.cialaPrzed2[nr]); st.cialaPrzed2[nr].zywe = st.cialaPrzed2[r].zywe;
        kopiujPozeBryly(st.cialaPrzed3[r], st.cialaPrzed3[nr]); st.cialaPrzed3[nr].zywe = st.cialaPrzed3[r].zywe;
        st.rodzicHistorii[nr] = r;
      }
      encje.push(w); zywe.push(w);
    },

    _smiercWezla(body, i, vx, vy, vz) {
      const sn = body.nodeStore;
      const k = sn.ix[i] + sn.iy[i] * nx + sn.iz[i] * N2;
      if (k < 0 || k >= N) return;
      st.smierc[k * 4 + 1] = Number.isFinite(vx) ? vx : 0;
      st.smierc[k * 4 + 2] = Number.isFinite(vy) ? vy : 0;
      st.smierc[k * 4 + 3] = Number.isFinite(vz) ? vz : 0;
      if (!_hak[k]) { _hak[k] = 1; _hakLista[_hakIle++] = k; }
    },

    _dolozImpuls(od, rodzaj, X0, Y0, dx, dy) {
      for (let j = od; j < _hakIle; j++) {
        const k = _hakLista[j];
        const nr = st.cialo[k] >= 0 ? st.cialo[k] : 0;
        srodekWSwiecie(k, nr);
        if (Math.abs(_sr[2]) > PAS_BRONI + cs * 0.5) licz.zabiteNadPasem++;
        licz.zabiteBronia++;
        impulsBroni(rodzaj, X0, Y0, dx, dy, _sr[0], _sr[1], k, _imp);
        st.smierc[k * 4 + 1] += _imp[0];
        st.smierc[k * 4 + 2] += _imp[1];
        st.smierc[k * 4 + 3] += _imp[2];
      }
    },

    /**
     * ZAWIESZENIE (opcja dema, domyślnie wył.): po każdym kroku ciało 0 wraca na swoje z, bez prędkości pionowej i bez
     * obrotu poza osią Z świata (kurs wolny) — bryła „wisi” w płaszczyźnie gry. Silnik tego nie ma: para mieszana wypycha
     * węzły bryły z płata ciała płaskiego pionowo, więc swobodna bryła po taranie wyskakuje z płaszczyzny i przewraca się.
     * Wraki bryły są zawsze swobodne.
     */
    zawieszenie: false,
    _zPrzed: 0, _nPrzed: -1, _q0: { x: q.x, y: q.y, z: q.z, w: q.w },

    /** Przed krokiem wspólnym: bryłę i jej wraki całkuje silnik — tylko lista kroku (i stan do zawieszenia). */
    _przedKrokiem(dt, lista) {
      zapiszHistorie();
      const b = okret.beamHull && okret.beamHull.entity === okret ? okret.beamHull.body : null;
      if (b && !b.dead) { bryla._zPrzed = b.pos.z; bryla._nPrzed = b.activeNodes; }
      for (let k = 0; k < zywe.length; k++) lista.push(zywe[k]);
    },

    _poKroku() {
      if (bryla.zawieszenie) zawies(bryla);
      let j = 0;
      for (let k = 0; k < zywe.length; k++) {
        const h = zywe[k].beamHull;
        if (h && h.body && !h.body.dead && h.body.activeNodes > 0) zywe[j++] = zywe[k];
      }
      zywe.length = j;
      st.krok++;
      st.czas = st.krok / 60;
    },

    encja(k) { return encje[k] || null; },

    zwolnij() {
      for (const e of encje) if (e.beamHull) HullBodies.release(e);
      zywe.length = 0;
    },

    /**
     * Pocisk albo rakieta w punkt świata (X, Y) płaszczyzny gry; `opc.z` — wysokość celowanego punktu bryły: broń leci
     * w pasie |z| ≤ PAS_BRONI, cel nad / pod pasem jest dla niej nieosiągalny (wynik `poza: true`, nic nie ginie).
     */
    traf(X, Y, bron = 'yamato', opc = {}) {
      const w = MASTER_WEAPONS[BRONIE[bron] || bron];
      if (!w) throw new Error(`bryła okrętu: nieznana broń „${bron}”`);
      const wynik = { nr: -1, zabite: 0, x: X, y: Y, z: 0, krater: 0, poza: false };
      const zCel = Number.isFinite(opc.z) ? opc.z : 0;
      if (Math.abs(zCel) > PAS_BRONI + cs * 0.5) { wynik.poza = true; wynik.z = zCel; licz.strzalyPozaPasem++; return wynik; }
      let dx, dy;
      if (opc.kierunek) { dx = opc.kierunek[0]; dy = opc.kierunek[1]; }
      else { dx = okret.x - X; dy = -okret.y - Y; }
      const dl = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= dl; dy /= dl;
      const gx = X, gy = -Y, gdx = dx, gdy = -dy;
      const przed = Number(opc.sonda) > 0 ? Number(opc.sonda) : SONDA_PRZED;
      let best = null, bt = Infinity;
      for (const e of zywe) {
        const r = HullBodies.sweep(e, gx - gdx * przed, gy - gdy * przed, gx + gdx * SONDA_ZA, gy + gdy * SONDA_ZA, 0);
        if (r && r.t < bt) { bt = r.t; best = e; _sonda.t = r.t; _sonda.x = r.worldX; _sonda.y = r.worldY; }
      }
      if (!best) return wynik;
      const dmg = w.baseDamage, v = w.baseSpeed;
      _vel.x = gdx * v; _vel.y = gdy * v;
      const od = _hakIle;
      const wybuch = w.category === 'rocket' || w.category === 'torpedo';
      if (wybuch) {
        const krok = v / 60;
        wynik.zabite = rocketCraterHit(HullBodies, best, _sonda.x - gdx * krok, _sonda.y - gdy * krok, _sonda.x, _sonda.y, dmg, w, _vel);
      } else {
        HullBodies.impact(best, _sonda.x, _sonda.y, dmg, _vel, craterOptsFor(w, 'impact', dmg));
        wynik.zabite = HullBodies.impactResult.killed;
      }
      bryla._dolozImpuls(od, wybuch ? 'wybuch' : 'pocisk', _sonda.x, -_sonda.y, dx, dy);
      wynik.nr = encje.indexOf(best);
      wynik.x = _sonda.x; wynik.y = -_sonda.y; wynik.z = HullBodies.impactResult.z || 0;
      wynik.krater = HullBodies.impactResult.crater;
      return wynik;
    },

    /** Rzaz (Hexlance) odcinkiem świata (X0, Y0) → (X1, Y1) w pasie broni. Zwraca liczbę zabitych węzłów. */
    tnij(X0, Y0, X1, Y1, opc = {}) {
      const polSzer = Number(opc.polSzer) > 0 ? Number(opc.polSzer) : HEXLANCE.polSzer;
      _ciec.push = opc.ped !== false;
      let zabite = 0;
      const od = _hakIle;
      for (let k = 0, n = zywe.length; k < n; k++) zabite += HullBodies.cutSegment(zywe[k], X0, -Y0, X1, -Y1, polSzer, _ciec) || 0;
      let dx = X1 - X0, dy = Y1 - Y0;
      const dl = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= dl; dy /= dl;
      bryla._dolozImpuls(od, 'ciecie', X0, Y0, dx, dy);
      return zabite;
    },

    /**
     * Rzaz przeciągnięty przez CAŁY przekrój bryły w pasie broni: przejścia równoległe do osi X świata co `krok` j.
     * (domyślnie 45 — pas Hexlance'a ± 35 zachodzi), od najniższego do najwyższego Y żywych węzłów w pasie. Zwraca
     * { przejscia, zabite }.
     */
    tnijPrzekroj(opc = {}) {
      const krok = Number(opc.krok) > 0 ? Number(opc.krok) : 45;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const e of zywe) {
        const b = e.beamHull.body, sn = b.nodeStore, m = bodyRotation(b.quat, _m);
        for (let i = 0; i < sn.count; i++) {
          if (!sn.active[i]) continue;
          const lx = sn.x[i], ly = sn.y[i], lz = sn.z[i];
          const wz = b.pos.z + m[6] * lx + m[7] * ly + m[8] * lz;
          if (Math.abs(wz) > PAS_BRONI + cs * 0.5) continue;
          const wx = b.pos.x + m[0] * lx + m[1] * ly + m[2] * lz, wy = b.pos.y + m[3] * lx + m[4] * ly + m[5] * lz;
          if (wx < x0) x0 = wx; if (wx > x1) x1 = wx; if (wy < y0) y0 = wy; if (wy > y1) y1 = wy;
        }
      }
      if (!(x1 >= x0)) return { przejscia: 0, zabite: 0 };
      let zabite = 0, przejscia = 0;
      for (let y = y0 + krok * 0.5; ; y += krok) {
        zabite += bryla.tnij(x0 - 60, y, x1 + 60, y, opc);
        przejscia++;
        if (y + krok * 0.5 >= y1 || przejscia > 12) break;
      }
      return { przejscia, zabite };
    },

    /** Krok samej bryły (bez innych ciał). */
    krok(dt = 1 / 60) {
      const t0 = now();
      _lista.length = 0;
      bryla._przedKrokiem(dt, _lista);
      HullBodies.step(dt, _lista);
      bryla._poKroku();
      bryla.perf.silnikMs = now() - t0;
    },

    stan() {
      const t0 = now();
      const mapa = st.cialo, prz = st.przesun, ost = st.przesunOst, sz = S.szablon3;
      for (let k = 0; k < N; k++) {
        _stare[k] = mapa[k];
        if (mapa[k] >= 0) { ost[k * 3] = prz[k * 3]; ost[k * 3 + 1] = prz[k * 3 + 1]; ost[k * 3 + 2] = prz[k * 3 + 2]; }
        mapa[k] = sz[k] ? -1 : -2;
        prz[k * 3] = 0; prz[k * 3 + 1] = 0; prz[k * 3 + 2] = 0;
      }
      while (st.ciala.length < encje.length) {
        st.ciala.push({ nr: st.ciala.length, zywe: 0, wrak: false, qx: 0, qy: 0, qz: 0, qw: 1, m: new Float64Array(9), tx: 0, ty: 0, tz: 0,
          x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, kat: 0, pochylenie: 0 });
      }
      for (let nr = 0; nr < encje.length; nr++) {
        const e = encje[nr], r = st.ciala[nr], h = e.beamHull;
        r.wrak = nr > 0;
        if (!h || h.entity !== e || !h.body || h.body.dead || h.body.activeNodes <= 0) { r.zywe = 0; continue; }
        const b = h.body, sn = b.nodeStore;
        pozaBryly(b, s, r);
        let n = 0;
        for (let i = 0; i < sn.count; i++) {
          if (!sn.active[i]) continue;
          const k = sn.ix[i] + sn.iy[i] * nx + sn.iz[i] * N2;
          mapa[k] = nr;
          prz[k * 3] = sn.x[i] - sn.ox[i]; prz[k * 3 + 1] = sn.y[i] - sn.oy[i]; prz[k * 3 + 2] = sn.z[i] - sn.oz[i];
          n++;
        }
        r.zywe = n;
      }
      let zmiana = false;
      for (let k = 0; k < N; k++) if (mapa[k] !== _stare[k]) { zmiana = true; break; }
      if (zmiana) st.wersja++;
      st.liczbaCial = encje.length;
      st.liczbaNowych = 0;
      if (zmiana) {
        for (let k = 0; k < N; k++) {
          const stary = _stare[k];
          if (stary < 0 || mapa[k] !== -1) continue;
          const r = st.ciala[stary], o4 = k * 4, o8 = k * 8;
          st.smierc[o4] = st.czas;
          let pz = r;
          if (bryla.gladko) {
            st.smierc[o4] = st.czasPrzed - (bryla.gladkoSpline ? OPOZNIENIE_SPLINE : POL_KROKU);
            const a = st.cialaPrzed[stary], b = st.cialaPrzed2[stary];
            if (a && a.zywe) pz = bryla.gladkoSpline ? pozaStartuObrazuBryly(a, b, st.cialaPrzed3[stary], _pzS) : mieszajPozeBryly(a, 0.5, b && b.zywe ? b : a, 0.5, _pzS);
          }
          st.smiercPoza[o8] = pz.qx; st.smiercPoza[o8 + 1] = pz.qy; st.smiercPoza[o8 + 2] = pz.qz; st.smiercPoza[o8 + 3] = pz.qw;
          st.smiercPoza[o8 + 4] = pz.tx; st.smiercPoza[o8 + 5] = pz.ty; st.smiercPoza[o8 + 6] = pz.tz; st.smiercPoza[o8 + 7] = 0;
          if (!_hak[k]) {
            srodekWSwiecie(k, stary);
            const rx = _sr[0] - r.x, ry = _sr[1] - r.y, rz = _sr[2] - r.z;
            st.smierc[o4 + 1] = r.vx + r.wy * rz - r.wz * ry;
            st.smierc[o4 + 2] = r.vy + r.wz * rx - r.wx * rz;
            st.smierc[o4 + 3] = r.vz + r.wx * ry - r.wy * rx;
          }
          st.noweSmierci[st.liczbaNowych++] = k;
        }
      }
      for (let j = 0; j < _hakIle; j++) _hak[_hakLista[j]] = 0;
      _hakIle = 0;
      bryla.perf.stanMs = now() - t0;
      return st;
    },

    /** Punkt modelu (px, py, pz) ciała nr k → świat dema; out [X, Y, Z]. */
    naSwiat(k, px, py, pz, out = [0, 0, 0]) {
      const r = st.ciala[k], m = r.m;
      out[0] = m[0] * px + m[1] * py + m[2] * pz + r.tx;
      out[1] = m[3] * px + m[4] * py + m[5] * pz + r.ty;
      out[2] = m[6] * px + m[7] * py + m[8] * pz + r.tz;
      return out;
    },

    /** Zakres Y świata i liczba żywych węzłów bryły (ciało 0) w pasie broni — do ustawienia tarana. */
    przekrojWPasie() {
      const b = okret.beamHull && okret.beamHull.body;
      const out = { y0: Infinity, y1: -Infinity, x0: Infinity, x1: -Infinity, wPasie: 0, wezly: 0 };
      if (!b || b.dead) return out;
      const sn = b.nodeStore, m = bodyRotation(b.quat, _m);
      for (let i = 0; i < sn.count; i++) {
        if (!sn.active[i]) continue;
        out.wezly++;
        const lx = sn.x[i], ly = sn.y[i], lz = sn.z[i];
        const wz = b.pos.z + m[6] * lx + m[7] * ly + m[8] * lz;
        if (Math.abs(wz) > PAS_BRONI + cs * 0.5) continue;
        out.wPasie++;
        const wx = b.pos.x + m[0] * lx + m[1] * ly + m[2] * lz, wy = b.pos.y + m[3] * lx + m[4] * ly + m[5] * lz;
        if (wy < out.y0) out.y0 = wy; if (wy > out.y1) out.y1 = wy;
        if (wx < out.x0) out.x0 = wx; if (wx > out.x1) out.x1 = wx;
      }
      return out;
    },
  };
  const _lista = [];
  const _pzS = rekordPozyBryly();
  function dopiszHistorie(nr) {
    while (st.cialaPrzed.length <= nr) { st.cialaPrzed.push(rekordPozyBryly()); st.cialaPrzed2.push(rekordPozyBryly()); st.cialaPrzed3.push(rekordPozyBryly()); }
    while (st.rodzicHistorii.length <= nr) st.rodzicHistorii.push(-1);
  }
  /** Przed krokiem: P_{N−2} ← P_{N−1}, P_{N−1} ← poza z końca poprzedniego kroku (jak `cialo.js`). */
  function zapiszHistorie() {
    dopiszHistorie(encje.length - 1);
    for (let nr = 0; nr < encje.length; nr++) {
      const e = encje[nr], h = e.beamHull, a = st.cialaPrzed[nr], b = st.cialaPrzed2[nr], b3 = st.cialaPrzed3[nr];
      if (!h || h.entity !== e || !h.body || h.body.dead || h.body.activeNodes <= 0) { a.zywe = 0; b.zywe = 0; b3.zywe = 0; continue; }
      if (b.zywe) { kopiujPozeBryly(b, b3); b3.zywe = 1; }
      if (a.zywe) { kopiujPozeBryly(a, b); b.zywe = 1; }
      pozaBryly(h.body, s, a);
      a.zywe = 1;
      if (!b.zywe) { kopiujPozeBryly(a, b); b.zywe = 1; }
      if (!b3.zywe) { kopiujPozeBryly(b, b3); b3.zywe = 1; }
    }
    st.czasPrzed = st.czas;
  }
  zarejestrujWlasciciela(okret, bryla);
  _wlBryly.add(okret);
  bryla.stan();
  zapiszHistorie();
  return bryla;
}

/** Zawieszenie ciała 0 bryły (opis przy `zawieszenie`): z, prędkość pionowa i obrót poza osią Z świata. */
function zawies(bryla) {
  const h = bryla.okret.beamHull;
  if (!h || h.entity !== bryla.okret || !h.body || h.body.dead) return;
  const b = h.body, q0 = bryla._q0;
  b.vel.z = 0; b.angVel.x = 0; b.angVel.y = 0;
  // przebudowa ciała w kroku (rozpad) przesuwa środek masy — wtedy z zostaje nowe
  if (b.activeNodes === bryla._nPrzed) b.pos.z = bryla._zPrzed;
  // obrót: d = q · q0⁻¹, zostaje skręt wokół Z świata (kurs), q = skręt · q0
  const q = b.quat, ix = -q0.x, iy = -q0.y, iz = -q0.z, iw = q0.w;
  const dw = q.w * iw - q.x * ix - q.y * iy - q.z * iz, dz = q.w * iz + q.x * iy - q.y * ix + q.z * iw;
  const l = Math.sqrt(dw * dw + dz * dz) || 1, tw = dw / l, tz = dz / l;
  q.x = tw * q0.x - tz * q0.y; q.y = tw * q0.y + tz * q0.x; q.z = tw * q0.z + tz * q0.w; q.w = tw * q0.w - tz * q0.z;
  b._rotTick = -1; b._hashTick = -1;
}

/**
 * Poza ciała bryły (świat ← model): obrót z kwaternionu ciała (układ ciała = układ modelu), przesunięcie początku modelu
 * (węzeł komórki i leży w układzie ciała w latticeMin + (i + ½)·cs, punkt modelu p — w latticeMin + (p − O)).
 */
export function pozaBryly(b, s, r) {
  const m = bodyRotation(b.quat, r.m);
  const lm = b.latticeMin;
  const ox = lm.x - s.X0, oy = lm.y - s.Y0, oz = lm.z - s.Z0;
  r.qx = b.quat.x; r.qy = b.quat.y; r.qz = b.quat.z; r.qw = b.quat.w;
  r.tx = b.pos.x + m[0] * ox + m[1] * oy + m[2] * oz;
  r.ty = b.pos.y + m[3] * ox + m[4] * oy + m[5] * oz;
  r.tz = b.pos.z + m[6] * ox + m[7] * oy + m[8] * oz;
  r.x = b.pos.x; r.y = b.pos.y; r.z = b.pos.z;
  r.vx = b.vel.x; r.vy = b.vel.y; r.vz = b.vel.z;
  r.wx = b.angVel.x; r.wy = b.angVel.y; r.wz = b.angVel.z;
  r.kat = Math.atan2(m[3], m[0]);
  // pochylenie: kąt osi długości (+X modelu) od osi Z świata [°]
  r.pochylenie = Math.acos(Math.max(-1, Math.min(1, m[6]))) * 180 / Math.PI;
  return r;
}

/**
 * Promień w ramie obrazu (o + t·d) → pierwszy punkt nad ŻYWĄ komórką bryły któregoś ciała (marsz co `krok` j. przez kule
 * ciał). `rama` — świat → rama (c, s, tx, ty). Wynik w `out`: { k, x, y, z, t } — punkt w układzie MODELU ciała k.
 */
export function trafPromienBryly(o, d, st, out, krok = 2, rama = null) {
  const rc = rama ? rama.c : 1, rs = rama ? rama.s : 0, rtx = rama ? rama.tx : 0, rty = rama ? rama.ty : 0;
  const R = 0.5 * Math.sqrt((st.nx * st.cs) ** 2 + (st.ny * st.cs) ** 2 + (st.nz * st.cs) ** 2) + st.cs;
  let najlepsze = Infinity, jest = false;
  for (let k = 0; k < st.liczbaCial; k++) {
    const c = st.ciala[k];
    if (!c.zywe) continue;
    const m = c.m;
    // środek kratownicy ciała w świecie → rama
    const cx = st.X0 + st.nx * st.cs * 0.5, cy = st.Y0 + st.ny * st.cs * 0.5, cz = st.Z0 + st.nz * st.cs * 0.5;
    const wx = m[0] * cx + m[1] * cy + m[2] * cz + c.tx, wy = m[3] * cx + m[4] * cy + m[5] * cz + c.ty, wz = m[6] * cx + m[7] * cy + m[8] * cz + c.tz;
    const sx = rc * wx - rs * wy + rtx, sy = rs * wx + rc * wy + rty, sz = wz;
    const ox = o[0] - sx, oy = o[1] - sy, oz = o[2] - sz;
    const bq = ox * d[0] + oy * d[1] + oz * d[2], cq = ox * ox + oy * oy + oz * oz - R * R;
    const disc = bq * bq - cq;
    if (disc < 0) continue;
    const sq = Math.sqrt(disc);
    const ta = -bq - sq, tb = Math.min(-bq + sq, najlepsze);
    const n = Math.min(4000, Math.ceil((tb - ta) / krok) + 1);
    for (let i = 0; i <= n; i++) {
      const t = ta + (tb - ta) * (i / n);
      // rama → świat → model ciała k
      const fx = o[0] + d[0] * t - rtx, fy = o[1] + d[1] * t - rty, Z = o[2] + d[2] * t;
      const X = rc * fx + rs * fy, Y = -rs * fx + rc * fy;
      const qx = X - c.tx, qy = Y - c.ty, qz = Z - c.tz;
      const px = m[0] * qx + m[3] * qy + m[6] * qz, py = m[1] * qx + m[4] * qy + m[7] * qz, pz = m[2] * qx + m[5] * qy + m[8] * qz;
      const kom = komorka3(st, px, py, pz);
      if (kom < 0 || st.cialo[kom] !== k) continue;
      if (t < najlepsze) { najlepsze = t; jest = true; out.k = k; out.x = px; out.y = py; out.z = pz; out.t = t; }
      break;
    }
  }
  return jest;
}

function now() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}
