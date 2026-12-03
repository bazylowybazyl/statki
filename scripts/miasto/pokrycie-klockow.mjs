#!/usr/bin/env node
// POKRYCIE PŁYTY BRYŁAMI w modelach budynków miasta (`dema/budynki-miasta/`): raster z góry każdego modelu
// (komórka 2 m, próbka w środku komórki: najwyższa powierzchnia i jej materiał) → klasy komórek: pusto, płyta, podium,
// budynek, zieleń → udziały w prostokącie rzutu płyty, średnie dla rodzaj × zestaw i trybu `lz`, maski klas w komórce
// 4 m do nałożenia na mapę miasta (pozycja i obrót klocka z `dema/budynki-miasta/uklad.js`).
//
//   node scripts/miasto/pokrycie-klockow.mjs [--out .tmp/miasto-gestosc] [--podglad kwartal-01,kompleks-01,...]
//        [--tabela tests/helpers/pokrycieKlockow.json] [--tylko <wzorzec nazwy>] [--diag]
//
// Wynik: `<out>/pokrycie-klockow.json` (model: udziały, wysokości; średnie), `<out>/maski-klockow.json` (maski 4 m),
// `<out>/podglad/<model>-2m.png` (raster 2 m, +X w prawo, +Y w górę) i `<model>-maska4m.png` (maska), tabela do testów
// (`--tabela`, domyślnie `tests/helpers/pokrycieKlockow.json`; `--tabela 0` — bez zapisu).
//
// Czysty Node: własny czytnik GLB (JSON + BIN, akcesory POSITION / indeksy / COLOR_0, macierze węzłów), bez three i DOM.
// Umowa plików (`dema/budynki-miasta/README.md`): 1 j. = 1 m, początek = środek rzutu na gruncie, glTF +Y w górę,
// X bez zmian, Z_gltf = −Y_Blendera; COLOR_0.G = id materiału / 15 (tabela `materialy` w JSON modelu). Modele `lz`
// i `ccg` (umowa `ccg-1` / `ccg-2`) nie mają COLOR_0 — zieleni (barwa jest tylko w teksturach) nie da się tam odczytać.
//
// PROGI (dobrane po rozkładach wysokości powierzchni — `--diag`; opis w `PROGI` niżej):
//   płyta   — najwyższa powierzchnia ≤ pokład płyty rodzaju + 0,8 m (pokład: klocki 1,2 m — płyta z Blendera,
//             nabrzeże 3,0 m, `lz` 0,5 m — krawężnik; cele: bateria / osłona 3,0, baza 2,0, kapitol 4,0; `ccg` 0);
//   zieleń  — materiał ogrodu (slot id 11 `ogrod`: trawnik, park, korony drzew) i powierzchnia ≤ 20 m — tylko w paletach,
//             w których ten slot jest zielony (neon, terra; w mars i zlom to ciemny dach techniczny / plandeka);
//   podium  — tylko modele z `podium` w JSON (kompleks, zespół): powierzchnia nad płytą, ≤ 20 m (podium 16 m + gzyms);
//   budynek — reszta (w modelach bez podium także bryły niższe niż 20 m).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const KATALOG = path.join(KORZEN, 'dema', 'budynki-miasta');

/** Klasy komórek (kod = indeks). */
export const KLASY = Object.freeze(['pusto', 'plyta', 'podium', 'budynek', 'zielen']);
const K_PUSTO = 0, K_PLYTA = 1, K_PODIUM = 2, K_BUDYNEK = 3, K_ZIELEN = 4;

/**
 * Progi klasyfikacji [m] (rozkłady wysokości najwyższej powierzchni: `--diag`).
 * - `pokład` — wysokość nawierzchni płyty rodzaju, najczęstsza wysokość komórek ≤ 6 m (zgodna ze skryptami
 *   generatora: klocki `Z = 1.2`, nabrzeża `Z = 3.0`): kwartał, zespół, kompleks, arkologia, wieża 1,2 m; nabrzeże,
 *   bateria, osłona 3,0; baza 2,0; kapitol 4,0 (plac przed tarasami); `lz` — cokół z JSON (`cokol`, 0,5 m —
 *   krawężnik płyty); `ccg` 0 (wieża bez płyty).
 * - `nadPokladem` — zapas nad pokładem, który jeszcze jest płytą (park 0,3 m, staw 0,42 m, ścieżki, krawędzie); między
 *   pokładem + 0,8 m a ~4 m nad pokładem rozkład wysokości jest prawie pusty (< 0,3% komórek poza kwartałami `zlom`
 *   — sterty i kontenery 1–2 m), więc próg nie zależy od drobnej zmiany.
 * - `zielenMaks` / `podiumMaks` — górna granica zieleni i podium: podium kompleksu i zespołu ma dach 16 m, ogrody
 *   i gzyms 16,5–18 m; przedział 18–20 m ma < 1% komórek, dachy skrzydeł zaczynają się ~22 m.
 */
export const PROGI = Object.freeze({
  komorka: 2,
  komorkaMaski: 4,
  poklad: Object.freeze({
    kwartal: 1.2, kompleks: 1.2, zespol: 1.2, arkologia: 1.2, wieza: 1.2, nabrzeze: 3.0,
    bateria: 3.0, oslona: 3.0, baza: 2.0, kapitol: 4.0, lz: 0.5, ccg: 0
  }),
  nadPokladem: 0.8,
  zielenMaks: 20,
  podiumMaks: 20
});

/** Płyta rodzaju [m] (długość wzdłuż X modelu × głębokość wzdłuż Y) — `uklad.js`: `KWARTAL`, `RZUT_*`, `NABRZEZE`. */
const PLYTA_RODZAJU = Object.freeze({
  kwartal: [224, 154], zespol: [470, 336], kompleks: [720, 516], nabrzeze: [140, 300]
});

// ————————————————————————————————————————————————————————————————— czytnik GLB

const ROZMIAR_TYPU = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const BAJTY_SKLADNIKA = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

/** GLB → { json, bin } (Buffer). */
export function czytajGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('to nie jest GLB');
  const dl = buf.readUInt32LE(8);
  let o = 12, json = null, bin = null;
  while (o < dl) {
    const n = buf.readUInt32LE(o), typ = buf.readUInt32LE(o + 4);
    const dane = buf.subarray(o + 8, o + 8 + n);
    if (typ === 0x4e4f534a) json = JSON.parse(dane.toString('utf8'));
    else if (typ === 0x004e4942) bin = dane;
    o += 8 + n;
  }
  if (!json) throw new Error('GLB bez części JSON');
  return { json, bin };
}

/** Akcesor → Float64Array (składniki znormalizowane → 0…1 / −1…1) i liczba składników. */
function czytajAkcesor(gltf, bin, i) {
  const a = gltf.accessors[i];
  if (a.sparse) throw new Error('akcesory rzadkie (sparse) nieobsługiwane');
  const n = ROZMIAR_TYPU[a.type], ile = a.count;
  const wynik = new Float64Array(ile * n);
  if (a.bufferView === undefined) return { dane: wynik, n };
  const bv = gltf.bufferViews[a.bufferView];
  const bs = BAJTY_SKLADNIKA[a.componentType];
  const krok = bv.byteStride || bs * n;
  const p0 = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const norm = !!a.normalized;
  for (let k = 0; k < ile; k++) {
    for (let c = 0; c < n; c++) {
      const p = p0 + k * krok + c * bs;
      let v;
      switch (a.componentType) {
        case 5126: v = dv.getFloat32(p, true); break;
        case 5125: v = dv.getUint32(p, true); break;
        case 5123: v = dv.getUint16(p, true); if (norm) v /= 65535; break;
        case 5122: v = dv.getInt16(p, true); if (norm) v = Math.max(v / 32767, -1); break;
        case 5121: v = dv.getUint8(p); if (norm) v /= 255; break;
        case 5120: v = dv.getInt8(p); if (norm) v = Math.max(v / 127, -1); break;
        default: throw new Error(`typ składnika ${a.componentType}`);
      }
      wynik[k * n + c] = v;
    }
  }
  return { dane: wynik, n };
}

/** Macierz 4 × 4 (kolumnowo, jak glTF) węzła z `matrix` albo TRS. */
function macierzWezla(w) {
  if (w.matrix) return Float64Array.from(w.matrix);
  const [tx, ty, tz] = w.translation || [0, 0, 0];
  const [qx, qy, qz, qw] = w.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = w.scale || [1, 1, 1];
  const xx = qx * qx, yy = qy * qy, zz = qz * qz, xy = qx * qy, xz = qx * qz, yz = qy * qz, wx = qw * qx, wy = qw * qy, wz = qw * qz;
  return Float64Array.from([
    (1 - 2 * (yy + zz)) * sx, 2 * (xy + wz) * sx, 2 * (xz - wy) * sx, 0,
    2 * (xy - wz) * sy, (1 - 2 * (xx + zz)) * sy, 2 * (yz + wx) * sy, 0,
    2 * (xz + wy) * sz, 2 * (yz - wx) * sz, (1 - 2 * (xx + yy)) * sz, 0,
    tx, ty, tz, 1
  ]);
}

function mnoz(a, b) {
  const r = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let w = 0; w < 4; w++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + w] * b[c * 4 + k];
    r[c * 4 + w] = s;
  }
  return r;
}

/**
 * Trójkąty modelu w układzie Blendera (+X przód, +Y lewo, +Z góra): `xyz` — 9 liczb na trójkąt, `mat` — id materiału
 * trójkąta z COLOR_0.G (−1: brak COLOR_0), `min` / `max` — zakres [x, y, z].
 */
export function trojkatyGlb(buf) {
  const { json: g, bin } = czytajGlb(buf);
  const czesci = [];
  let razem = 0;
  const odwiedz = (iw, rodzic) => {
    const w = g.nodes[iw];
    const m = mnoz(rodzic, macierzWezla(w));
    if (w.mesh !== undefined) {
      for (const p of g.meshes[w.mesh].primitives) {
        const tryb = p.mode ?? 4;
        if (tryb !== 4) continue;                       // tylko listy trójkątów (eksporter Blendera)
        const P = czytajAkcesor(g, bin, p.attributes.POSITION).dane;
        const C = p.attributes.COLOR_0 !== undefined ? czytajAkcesor(g, bin, p.attributes.COLOR_0) : null;
        const I = p.indices !== undefined ? czytajAkcesor(g, bin, p.indices).dane : null;
        const nt = (I ? I.length : P.length / 3) / 3;
        czesci.push({ m, P, C, I, nt });
        razem += nt;
      }
    }
    for (const d of w.children || []) odwiedz(d, m);
  };
  const scena = g.scenes?.[g.scene ?? 0];
  const korzenie = scena ? scena.nodes : g.nodes.map((_, i) => i);
  const jedn = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  for (const i of korzenie) odwiedz(i, jedn);

  const xyz = new Float64Array(razem * 9), mat = new Int16Array(razem);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let t = 0;
  for (const { m, P, C, I, nt } of czesci) {
    for (let k = 0; k < nt; k++, t++) {
      let id = -1;
      for (let v = 0; v < 3; v++) {
        const iv = I ? I[k * 3 + v] : k * 3 + v;
        const x = P[iv * 3], y = P[iv * 3 + 1], z = P[iv * 3 + 2];
        // macierz węzła (glTF), potem glTF → Blender: (x, y, z) → (x, −z, y)
        const gx = m[0] * x + m[4] * y + m[8] * z + m[12];
        const gy = m[1] * x + m[5] * y + m[9] * z + m[13];
        const gz = m[2] * x + m[6] * y + m[10] * z + m[14];
        const bx = gx, by = -gz, bz = gy;
        xyz[t * 9 + v * 3] = bx; xyz[t * 9 + v * 3 + 1] = by; xyz[t * 9 + v * 3 + 2] = bz;
        if (bx < min[0]) min[0] = bx; if (bx > max[0]) max[0] = bx;
        if (by < min[1]) min[1] = by; if (by > max[1]) max[1] = by;
        if (bz < min[2]) min[2] = bz; if (bz > max[2]) max[2] = bz;
        if (v === 0 && C) id = Math.round(C.dane[iv * C.n + 1] * 15);
      }
      mat[t] = id;
    }
  }
  return { xyz, mat, min, max, trojkaty: razem };
}

// ————————————————————————————————————————————————————————————————— raster z góry

/**
 * Raster z góry: siatka `nx × ny` komórek `krok` od (x0, y0); w komórce najwyższa powierzchnia w jej ŚRODKU
 * (`h`, −Infinity = brak geometrii) i materiał tej powierzchni (`m`). Trójkąt pionowy (rzut o polu ~0) nie trafia
 * w środki — ściany liczą się przez dachy, które zamykają.
 */
export function rasteruj(model, x0, y0, nx, ny, krok) {
  const h = new Float32Array(nx * ny).fill(-Infinity);
  const m = new Int16Array(nx * ny).fill(-1);
  const { xyz, mat } = model;
  const nt = mat.length;
  for (let t = 0; t < nt; t++) {
    const o = t * 9;
    const ax = xyz[o], ay = xyz[o + 1], az = xyz[o + 2];
    const bx = xyz[o + 3], by = xyz[o + 4], bz = xyz[o + 5];
    const cx = xyz[o + 6], cy = xyz[o + 7], cz = xyz[o + 8];
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-7) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / krok - 0.5));
    const i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / krok - 0.5));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / krok - 0.5));
    const j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - y0) / krok - 0.5));
    if (i0 > i1 || j0 > j1) continue;
    const id = mat[t];
    for (let j = j0; j <= j1; j++) {
      const py = y0 + (j + 0.5) * krok;
      for (let i = i0; i <= i1; i++) {
        const px = x0 + (i + 0.5) * krok;
        const l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / d;
        if (l1 < -1e-9) continue;
        const l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / d;
        if (l2 < -1e-9) continue;
        const l3 = 1 - l1 - l2;
        if (l3 < -1e-9) continue;
        const z = l1 * az + l2 * bz + l3 * cz;
        const k = j * nx + i;
        if (z > h[k]) { h[k] = z; m[k] = id; }
      }
    }
  }
  return { h, m };
}

/** Klasa komórki z wysokości i materiału najwyższej powierzchni. */
export function klasaKomorki(h, id, { poklad, podium, zielen }) {
  if (h === -Infinity) return K_PUSTO;
  if (zielen.has(id) && h <= PROGI.zielenMaks) return K_ZIELEN;
  if (h <= poklad + PROGI.nadPokladem) return K_PLYTA;
  if (podium && h <= PROGI.podiumMaks) return K_PODIUM;
  return K_BUDYNEK;
}

// ————————————————————————————————————————————————————————————————— zestaw modeli

const WZOR_MODELU = /^(kwartal|zespol|kompleks|arkologia|wieza|nabrzeze|bateria|oslona|baza|kapitol)(?:-(terra|mars|zlom))?-(\d+)$/;

/** Lista modeli: { nazwa, plik, json, rodzaj, zestaw, odmiana, tryb: 'klocki' | 'lz' | 'ccg', plyta?, wSrednich }. */
export function listaModeli() {
  const lista = [];
  const kModele = path.join(KATALOG, 'modele');
  for (const f of fs.readdirSync(kModele).filter((f) => f.endsWith('.glb')).sort()) {
    const nazwa = f.slice(0, -4);
    const plikJson = path.join(kModele, `${nazwa}.json`);
    const json = fs.existsSync(plikJson) ? JSON.parse(fs.readFileSync(plikJson, 'utf8')) : {};
    const w = WZOR_MODELU.exec(nazwa);
    lista.push({
      nazwa, plik: path.join(kModele, f), json, tryb: 'klocki',
      rodzaj: w ? w[1] : nazwa, zestaw: w ? (w[2] || 'neon') : (json.styl || '-'), odmiana: w ? w[3] : '',
      plyta: w ? PLYTA_RODZAJU[w[1]] || null : null, wSrednich: !!w
    });
  }
  const kLz = path.join(KATALOG, 'lz');
  const spis = JSON.parse(fs.readFileSync(path.join(kLz, 'spis.json'), 'utf8'));
  for (const s of spis.modele) {
    const plikJson = path.join(kLz, `${s.nazwa}.json`);
    lista.push({
      nazwa: s.nazwa, plik: path.join(kLz, `${s.nazwa}.glb`), tryb: 'lz', rodzaj: `lz-${s.rodzaj}`, zestaw: 'lz',
      odmiana: s.nazwa.split('-').pop(), oczka: s.oczka, plyta: s.rzut.slice(), wSrednich: true,
      json: fs.existsSync(plikJson) ? JSON.parse(fs.readFileSync(plikJson, 'utf8')) : {}
    });
  }
  const kCcg = path.join(KATALOG, 'ccg');
  for (const f of fs.readdirSync(kCcg).filter((f) => /^ccg-wieza-.*\.glb$/.test(f)).sort()) {
    const nazwa = f.slice(0, -4);
    const plikJson = path.join(kCcg, `${nazwa}.json`);
    const odmiana = nazwa.replace('ccg-wieza-', '');
    lista.push({
      nazwa, plik: path.join(kCcg, f), tryb: 'ccg', rodzaj: 'ccg', zestaw: 'ccg', odmiana, plyta: null,
      wSrednich: /^\d+$/.test(odmiana),                // `01p` — prostsza bryła tylko do arkusza, poza miastem
      json: fs.existsSync(plikJson) ? JSON.parse(fs.readFileSync(plikJson, 'utf8')) : {}
    });
  }
  return lista;
}

/** Id materiałów zieleni z tabeli `materialy` modelu (nazwa ogrodu / trawy / parku). */
function idZieleni(json) {
  const ids = new Set();
  for (const mt of json.materialy || []) if (/ogrod|traw|park|ziele|drzew|las/i.test(mt.nazwa)) ids.add(mt.id);
  return ids;
}

/** Czy barwa materiału zieleni w palecie modelu jest zielona (G wyraźnie nad R i B). */
function zielenWidoczna(json, ids) {
  for (const mt of json.materialy || []) {
    if (!ids.has(mt.id) || !mt.barwa) continue;
    const [r, g, b] = mt.barwa;
    if (g > 1.2 * r && g > 1.2 * b) return true;
  }
  return false;
}

const zaokr = (v, n = 4) => +v.toFixed(n);
const wGore = (v, k) => Math.ceil(v / k - 1e-9) * k;

/**
 * Pomiar jednego modelu: raster 2 m na prostokącie obejmującym płytę i całą geometrię (siatka wyrównana do rogu płyty
 * co 4 m), udziały klas w płycie, maska 4 m (płyta; nabrzeże — płyta z kejami), diagnostyka wysokości.
 */
export function zmierzModel(wpis, { diag = false } = {}) {
  const model = trojkatyGlb(fs.readFileSync(wpis.plik));
  const kr = PROGI.komorka, km = PROGI.komorkaMaski;
  // prostokąt płyty [x0, x1, y0, y1] (układ modelu)
  let P;
  if (wpis.plyta) {
    const [dx, dy] = wpis.plyta;
    P = [-dx / 2, dx / 2, -dy / 2, dy / 2];
  } else {
    P = [Math.floor(model.min[0] / kr) * kr, Math.ceil(model.max[0] / kr) * kr, Math.floor(model.min[1] / kr) * kr, Math.ceil(model.max[1] / kr) * kr];
  }
  // prostokąt rastra: płyta ∪ geometria, rogi o wielokrotność 4 m od rogu płyty
  const X0 = P[0] - wGore(Math.max(0, P[0] - model.min[0]), km), Y0 = P[2] - wGore(Math.max(0, P[2] - model.min[1]), km);
  const X1 = X0 + wGore(Math.max(P[1], model.max[0]) - X0, km), Y1 = Y0 + wGore(Math.max(P[3], model.max[1]) - Y0, km);
  const nx = Math.round((X1 - X0) / kr), ny = Math.round((Y1 - Y0) / kr);
  const r = rasteruj(model, X0, Y0, nx, ny, kr);

  // slot ogrodu (id 11 `ogrod`) liczy się jako zieleń tylko w palecie, w której jest zielony (neon, terra); w `mars`
  // i `zlom` ten sam slot to ciemny dach techniczny / plandeka — zwykła powierzchnia
  const slot = wpis.tryb === 'klocki' ? idZieleni(wpis.json) : new Set();
  const widoczna = zielenWidoczna(wpis.json, slot);
  const zielen = widoczna ? slot : new Set();
  const podium = Number(wpis.json.podium) > 0;
  const poklad = wpis.tryb === 'lz' ? (Number(wpis.json.cokol) || PROGI.poklad.lz) : (PROGI.poklad[wpis.rodzaj] ?? 0);
  const ctx = { poklad, podium, zielen };
  const klasy = new Uint8Array(nx * ny);
  for (let k = 0; k < klasy.length; k++) klasy[k] = klasaKomorki(r.h[k], r.m[k], ctx);

  // udziały w płycie (komórki 2 m ze środkiem w płycie — płyty mają boki parzyste, więc dokładnie)
  const wPlycie = (i, j) => {
    const x = X0 + (i + 0.5) * kr, y = Y0 + (j + 0.5) * kr;
    return x > P[0] && x < P[1] && y > P[2] && y < P[3];
  };
  const licz = new Float64Array(KLASY.length), poza = new Float64Array(KLASY.length);
  let sumaHBud = 0, nBud = 0, objetosc = 0, hMax = -Infinity, nSlot = 0;
  const histH = diag ? new Map() : null, matPas = diag ? {} : null;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, c = klasy[k], h = r.h[k];
    if (h > hMax) hMax = h;
    if (!wPlycie(i, j)) { poza[c]++; continue; }
    licz[c]++;
    if (slot.has(r.m[k]) && h <= PROGI.zielenMaks) nSlot++;
    if (c === K_BUDYNEK) { sumaHBud += h; nBud++; }
    if (c === K_BUDYNEK || c === K_PODIUM) objetosc += Math.max(0, h - poklad) * kr * kr;
    if (diag && h !== -Infinity) {
      const b = h <= 4 ? Math.round(h * 10) / 10 : h <= 30 ? Math.round(h) : Math.round(h / 10) * 10;
      histH.set(b, (histH.get(b) || 0) + 1);
      const pas = h <= poklad + PROGI.nadPokladem ? 'plyta' : h <= 20 ? 'do20' : 'ponad20';
      const t = (matPas[pas] ||= {});
      t[r.m[k]] = (t[r.m[k]] || 0) + 1;
    }
  }
  const nPl = licz.reduce((a, b) => a + b, 0);
  const udzialy = Object.fromEntries(KLASY.map((n, c) => [n, zaokr(licz[c] / nPl)]));
  const pozaRzutem = {};
  for (let c = 1; c < KLASY.length; c++) if (poza[c] > 0) pozaRzutem[KLASY[c]] = Math.round(poza[c] * kr * kr);

  // maska 4 m: płyta (nabrzeże — płyta z kejami po stronie +X), większość z komórek 2 m w obrębie maski; remis —
  // szachownica (raz klasa wyższa, raz niższa), żeby krawędzie brył nie przesuwały udziałów w jedną stronę
  let M = [P[0], P[1], P[2], P[3]];
  if (wpis.rodzaj === 'nabrzeze') M = [P[0], Math.max(P[1], model.max[0]), P[2], P[3]];
  const mi0 = Math.round((M[0] - X0) / km), mj0 = Math.round((M[2] - Y0) / km);
  const mnx = Math.ceil((M[1] - M[0]) / km - 1e-9), mny = Math.ceil((M[3] - M[2]) / km - 1e-9);
  const kody = new Uint8Array(mnx * mny);
  const glosy = new Uint8Array(KLASY.length);
  for (let mj = 0; mj < mny; mj++) for (let mi = 0; mi < mnx; mi++) {
    glosy.fill(0);
    let n = 0;
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const i = (mi0 + mi) * 2 + a, j = (mj0 + mj) * 2 + b;
      const x = X0 + (i + 0.5) * kr, y = Y0 + (j + 0.5) * kr;
      if (x < M[0] || x > M[1] || y < M[2] || y > M[3] || i >= nx || j >= ny) continue;
      glosy[klasy[j * nx + i]]++; n++;
    }
    let naj = 0, ile = -1;
    const wyzsza = ((mi + mj) & 1) === 0;
    for (let c = 0; c < KLASY.length; c++) {
      if (glosy[c] > ile || (glosy[c] === ile && wyzsza)) { naj = c; ile = glosy[c]; }
    }
    kody[mj * mnx + mi] = n ? naj : K_PUSTO;
  }
  const maska = {
    nazwa: wpis.nazwa, rodzaj: wpis.rodzaj, zestaw: wpis.zestaw, krok: km, nx: mnx, ny: mny,
    x0: M[0], y0: M[2], rzut: rzutDlGl(P), rzutWMasce: [P[0] - M[0], P[2] - M[2], P[1] - P[0], P[3] - P[2]],
    kody: Buffer.from(kody).toString('base64')
  };
  // kontrola: udział budynku z maski (komórki maski w płycie) wobec rastra 2 m
  let mB = 0, mN = 0;
  for (let mj = 0; mj < mny; mj++) for (let mi = 0; mi < mnx; mi++) {
    const x = M[0] + (mi + 0.5) * km, y = M[2] + (mj + 0.5) * km;
    if (x < P[0] || x > P[1] || y < P[2] || y > P[3]) continue;
    mN++; if (kody[mj * mnx + mi] === K_BUDYNEK) mB++;
  }

  const wynik = {
    nazwa: wpis.nazwa, rodzaj: wpis.rodzaj, zestaw: wpis.zestaw, odmiana: wpis.odmiana, tryb: wpis.tryb,
    rzut: rzutDlGl(P), plyta: { x: [P[0], P[1]], y: [P[2], P[3]] }, poklad,
    udzialy,
    wysokoscMax: zaokr(hMax, 1),
    sredniaWysokoscBudynku: nBud ? zaokr(sumaHBud / nBud, 1) : 0,
    objetoscNaPlyte: zaokr(objetosc / (nPl * kr * kr), 2),
    pozaRzutem,
    // slotOgrodu — udział komórek płyty, w których najwyższa powierzchnia ≤ 20 m ma materiał ogrodu (także w paletach,
    // gdzie nie jest zielony — wtedy nie wchodzi do `zielen`)
    zielen: wpis.tryb === 'klocki' ? { idMaterialow: [...slot], widoczna, slotOgrodu: zaokr(nSlot / nPl) } : null,
    trojkaty: model.trojkaty,
    wSrednich: wpis.wSrednich,
    kontrolaMaski: { budynek4m: zaokr(mN ? mB / mN : 0) }
  };
  if (wpis.oczka) wynik.oczka = wpis.oczka;
  if (diag) wynik.diag = { histH: [...histH].sort((a, b) => a[0] - b[0]), matPas };
  return { wynik, maska, raster: { x0: X0, y0: Y0, nx, ny, krok: kr, h: r.h, klasy, P } };
}

/** [dl, gl]: dłuższy bok płyty pierwszy. */
function rzutDlGl(P) {
  const a = P[1] - P[0], b = P[3] - P[2];
  return a >= b ? [a, b] : [b, a];
}

// ————————————————————————————————————————————————————————————————— średnie

const SKLADNIKI = ['pusto', 'plyta', 'podium', 'budynek', 'zielen'];

function srednia(wyniki) {
  const n = wyniki.length;
  const s = (f) => wyniki.reduce((a, w) => a + f(w), 0) / n;
  const bezZieleni = wyniki.some((w) => w.zielen === null);
  return {
    modele: n,
    rzut: [Math.round(s((w) => w.rzut[0])), Math.round(s((w) => w.rzut[1]))],
    udzialy: Object.fromEntries(SKLADNIKI.map((k) => [k, k === 'zielen' && bezZieleni ? null : zaokr(s((w) => w.udzialy[k]))])),
    rozrzutBudynku: [zaokr(Math.min(...wyniki.map((w) => w.udzialy.budynek)), 3), zaokr(Math.max(...wyniki.map((w) => w.udzialy.budynek)), 3)],
    wysokoscMax: zaokr(s((w) => w.wysokoscMax), 1),
    sredniaWysokoscBudynku: zaokr(s((w) => w.sredniaWysokoscBudynku), 1),
    objetoscNaPlyte: zaokr(s((w) => w.objetoscNaPlyte), 2),
    zielenWidoczna: bezZieleni ? null : wyniki.some((w) => w.zielen?.widoczna),
    slotOgrodu: bezZieleni ? null : zaokr(s((w) => w.zielen.slotOgrodu))
  };
}

export function srednieGrup(wyniki) {
  const grupy = new Map();
  const dodaj = (klucz, w) => { if (!grupy.has(klucz)) grupy.set(klucz, []); grupy.get(klucz).push(w); };
  for (const w of wyniki) {
    if (!w.wSrednich) continue;
    dodaj(`${w.rodzaj}|${w.zestaw}`, w);
    if (w.rodzaj === 'lz-megabudynek') dodaj(`${w.rodzaj}-${w.oczka.join('x')}|lz`, w);
  }
  const wynik = {};
  for (const [k, lista] of grupy) {
    const [rodzaj, zestaw] = k.split('|');
    (wynik[rodzaj] ||= {})[zestaw] = srednia(lista);
  }
  return wynik;
}

/**
 * Wieże `ccg` w mieście (`uklad.js`, `CCG`): siatka 4 × 3 wież w polu zespołu (krok 117 × 112 m) i 6 × 4 w polu
 * kompleksu (117 × 125 m) — udział rzutu wież w płycie zespołu / kompleksu ze średniej powierzchni zabudowy wieży.
 */
function ccgWPolach(wyniki) {
  const wieze = wyniki.filter((w) => w.rodzaj === 'ccg' && w.wSrednich);
  if (!wieze.length) return null;
  const pole = (w) => w.udzialy.budynek * w.rzut[0] * w.rzut[1];
  const sr = wieze.reduce((a, w) => a + pole(w), 0) / wieze.length;
  const wynik = { sredniRzutWiezyM2: Math.round(sr) };
  for (const [nazwa, n, plyta] of [['zespol', 12, PLYTA_RODZAJU.zespol], ['kompleks', 24, PLYTA_RODZAJU.kompleks]]) {
    wynik[nazwa] = { wiez: n, plyta, budynek: zaokr((n * sr) / (plyta[0] * plyta[1])) };
  }
  return wynik;
}

// ————————————————————————————————————————————————————————————————— PNG (podgląd)

const TABLICA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = TABLICA_CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function kawalek(typ, dane) {
  const dl = Buffer.alloc(4); dl.writeUInt32BE(dane.length);
  const td = Buffer.concat([Buffer.from(typ, 'ascii'), dane]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([dl, td, crc]);
}
export function pngRgb(w, h, rgb) {
  const surowe = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { surowe[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(surowe, y * (w * 3 + 1) + 1); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), kawalek('IHDR', ihdr), kawalek('IDAT', zlib.deflateSync(surowe)), kawalek('IEND', Buffer.alloc(0))]);
}

const BARWY = [[22, 22, 26], [120, 118, 110], [80, 110, 170], [235, 120, 60], [70, 170, 70]];

/** Podgląd siatki klas (wiersz 0 = najmniejsze y, rysowany na dole), skala `s` px na komórkę, ramka płyty. */
function podgladKlas(nx, ny, klasy, h, hMax, s, ramka) {
  const W = nx * s, H = ny * s, rgb = new Uint8Array(W * H * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = klasy[j * nx + i];
    let [r, g, b] = BARWY[c];
    if (h && c === K_BUDYNEK) { const t = 0.45 + 0.55 * Math.min(1, h[j * nx + i] / hMax); r *= t; g *= t; b *= t; }
    for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s; xx++) {
      const p = ((H - 1 - (j * s + yy)) * W + i * s + xx) * 3;
      rgb[p] = r; rgb[p + 1] = g; rgb[p + 2] = b;
    }
  }
  if (ramka) {
    const [i0, i1, j0, j1] = ramka.map((v) => Math.round(v * s));
    const kropka = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const p = ((H - 1 - y) * W + x) * 3; rgb[p] = 255; rgb[p + 1] = 230; rgb[p + 2] = 40; };
    for (let x = i0; x <= i1; x++) { kropka(x, j0); kropka(x, j1 - 1); }
    for (let y = j0; y <= j1; y++) { kropka(i0, y); kropka(i1 - 1, y); }
  }
  return pngRgb(W, H, rgb);
}

// ————————————————————————————————————————————————————————————————— główny przebieg

function argument(n, d) { const k = process.argv.indexOf(`--${n}`); return k >= 0 ? process.argv[k + 1] : d; }

function glowny() {
  const OUT = path.resolve(KORZEN, argument('out', '.tmp/miasto-gestosc'));
  const PODGLAD = (argument('podglad', 'kwartal-01,kwartal-terra-03,kwartal-mars-01,kompleks-01,zespol-terra-02,nabrzeze-01,lz-kwartal-01,lz-mega-02') || '')
    .split(',').filter(Boolean);
  const TABELA = argument('tabela', 'tests/helpers/pokrycieKlockow.json');
  const TYLKO = argument('tylko', null);
  const DIAG = process.argv.includes('--diag');
  fs.mkdirSync(path.join(OUT, 'podglad'), { recursive: true });

  const t0 = performance.now();
  const lista = listaModeli().filter((w) => !TYLKO || new RegExp(TYLKO).test(w.nazwa));
  const wyniki = [], maski = {};
  for (const wpis of lista) {
    const { wynik, maska, raster } = zmierzModel(wpis, { diag: DIAG });
    wyniki.push(wynik);
    maski[wpis.nazwa] = maska;
    if (PODGLAD.includes(wpis.nazwa)) {
      const s = Math.max(1, Math.floor(900 / Math.max(raster.nx, raster.ny)));
      const ramka = [(raster.P[0] - raster.x0) / raster.krok, (raster.P[1] - raster.x0) / raster.krok, (raster.P[2] - raster.y0) / raster.krok, (raster.P[3] - raster.y0) / raster.krok];
      fs.writeFileSync(path.join(OUT, 'podglad', `${wpis.nazwa}-2m.png`), podgladKlas(raster.nx, raster.ny, raster.klasy, raster.h, wynik.wysokoscMax, s, ramka));
      const kody = Uint8Array.from(Buffer.from(maska.kody, 'base64'));
      const sm = Math.max(1, Math.floor(900 / Math.max(maska.nx, maska.ny)));
      const [rx, ry, rw, rh] = maska.rzutWMasce.map((v) => v / maska.krok);
      fs.writeFileSync(path.join(OUT, 'podglad', `${wpis.nazwa}-maska4m.png`), podgladKlas(maska.nx, maska.ny, kody, null, 1, sm, [rx, rx + rw, ry, ry + rh]));
    }
  }
  const srednie = srednieGrup(wyniki);
  const ccg = ccgWPolach(wyniki);
  const progi = {
    komorkaM: PROGI.komorka, komorkaMaskiM: PROGI.komorkaMaski, pokladM: PROGI.poklad, nadPoklademM: PROGI.nadPokladem,
    zielenMaksM: PROGI.zielenMaks, podiumMaksM: PROGI.podiumMaks,
    opis: 'h — najwyższa powierzchnia w środku komórki 2 m. płyta: h ≤ pokład + 0,8 m; zieleń: materiał ogrodu (id 11) '
      + 'w palecie, w której jest zielony (neon, terra), i h ≤ 20 m; podium (tylko kompleks, zespół): h ≤ 20 m; budynek: '
      + 'reszta; udziały — komórki ze środkiem w prostokącie płyty (rzut); objetoscNaPlyte — Σ (h − pokład) brył i podium '
      + '/ pole płyty [m³/m²]; slotOgrodu — udział id 11 ≤ 20 m bez względu na barwę'
  };
  fs.writeFileSync(path.join(OUT, 'pokrycie-klockow.json'), JSON.stringify({
    opis: 'Pokrycie płyty bryłami w modelach budynków miasta (dema/budynki-miasta) — scripts/miasto/pokrycie-klockow.mjs',
    data: new Date().toISOString().slice(0, 10), progi, klasy: KLASY, srednie, ccgWPolach: ccg, modele: wyniki
  }, null, 1));
  fs.writeFileSync(path.join(OUT, 'maski-klockow.json'), JSON.stringify({
    opis: 'Maski klas klocków miasta, komórka 4 m, układ MODELU (Blender: X = przód / długi bok płyty — u nabrzeża X to '
      + 'głębokość ku morzu, Y = lewo). Komórka (i, j) = prostokąt [x0 + i·krok, x0 + (i+1)·krok] × [y0 + j·krok, …]; '
      + 'kody[j·nx + i] = indeks w `klasy`. Na mapę miasta: punkt świata (px, py) klocka o pozycji (x, y) i obrocie θ '
      + 'z uklad.js → lx = (px−x)·cosθ + (py−y)·sinθ, ly = −(px−x)·sinθ + (py−y)·cosθ. Maska = płyta (nabrzeże: płyta '
      + 'z kejami w +X); rzutWMasce = [dx, dy, dl, gl] płyty od rogu maski [m]. Kładki kompleksów i zespołów nad ulicą '
      + '(poza płytą) nie są w masce. Ostatni wiersz / kolumna może wystawać 2 m poza płytę (bok płyty nie jest '
      + 'wielokrotnością 4 m) — klasa z komórek 2 m w płycie.',
    progi, klasy: KLASY, modele: maski
  }));
  if (TABELA && TABELA !== '0' && !TYLKO) zapiszTabele(path.resolve(KORZEN, TABELA), srednie, ccg);
  wypiszTabele(srednie, ccg, wyniki, performance.now() - t0, OUT);
}

const KOLEJNOSC = ['kwartal', 'zespol', 'kompleks', 'arkologia', 'wieza', 'nabrzeze', 'ccg', 'lz-kwartal', 'lz-landmark',
  'lz-megabudynek', 'lz-megabudynek-2x1', 'lz-megabudynek-2x2', 'lz-centrum'];
const ZESTAWY = ['neon', 'terra', 'mars', 'zlom', 'lz', 'ccg'];

function zapiszTabele(plik, srednie, ccg) {
  const tabela = {};
  for (const r of KOLEJNOSC) {
    if (!srednie[r]) continue;
    for (const z of ZESTAWY) {
      const s = srednie[r][z];
      if (!s) continue;
      (tabela[r] ||= {})[z] = {
        budynek: +s.udzialy.budynek.toFixed(3), podium: +s.udzialy.podium.toFixed(3),
        zielen: s.udzialy.zielen === null ? null : +s.udzialy.zielen.toFixed(3), rzut: s.rzut
      };
    }
  }
  fs.mkdirSync(path.dirname(plik), { recursive: true });
  const opis = 'Średnie udziały klas w prostokącie płyty (rzut [dl, gl] m) modeli budynków miasta, rodzaj × zestaw — '
      + 'pomiar geometrii GLB z góry (komórka 2 m, najwyższa powierzchnia h): budynek = h ponad pokład płyty + 0,8 m '
      + '(pokład 1,2 m; nabrzeże 3,0; lz 0,5; ccg 0), w kompleksie i zespole ponad 20 m; podium = 2,0 … 20 m tylko '
      + 'kompleks i zespół; zielen = materiał ogrodu (id 11) z h ≤ 20 m, tylko gdy paleta zestawu maluje go na zielono '
      + '(mars i zlom: 0 — ten slot to tam ciemny dach / plandeka); lz i ccg nie mają id materiału (zielen null). '
      + 'Rzut: płyta rodzaju (kwartał 224 × 154, zespół 470 × 336, kompleks 720 × 516, nabrzeże 300 × 140 bez kei, lz '
      + 'ze spisu); wieza, arkologia, ccg — zakres modelu (pojedyncza bryła bez płyty, udział względem jej prostokąta). '
      + 'lz-megabudynek — średnia modeli 2 × 1 (474 × 154) i 2 × 2 (474 × 334), osobno w wierszach -2x1 / -2x2. '
      + 'ccgWPolach — udział rzutu wież ccg w płycie zespołu (4 × 3) i kompleksu (6 × 4) w trybie ?ccg. '
      + 'Odświeżenie: node scripts/miasto/pokrycie-klockow.mjs (modele z dema/budynki-miasta/modele, lz, ccg).';
  const ccgW = ccg ? { zespol: +ccg.zespol.budynek.toFixed(3), kompleks: +ccg.kompleks.budynek.toFixed(3) } : null;
  // wpis zestawu w jednym wierszu (plik czyta się jak tabelę)
  const bloki = Object.entries(tabela).map(([r, zestawy]) => `  ${JSON.stringify(r)}: {\n${
    Object.entries(zestawy).map(([z, v]) => `   ${JSON.stringify(z)}: ${JSON.stringify(v)}`).join(',\n')}\n  }`);
  fs.writeFileSync(plik, `{\n "opis": ${JSON.stringify(opis)},\n "tabela": {\n${bloki.join(',\n')}\n },\n "ccgWPolach": ${JSON.stringify(ccgW)}\n}\n`);
}

function wypiszTabele(srednie, ccg, wyniki, ms, OUT) {
  const p = (v) => (v === null || v === undefined ? '   —  ' : `${(v * 100).toFixed(1).padStart(5)}%`);
  console.log(`modele: ${wyniki.length}, czas ${(ms / 1000).toFixed(1)} s → ${path.relative(KORZEN, OUT)}`);
  console.log('rodzaj           zestaw  n   rzut        budynek  podium  zieleń   płyta   pusto   hBud  hMax  m³/m²');
  const rodzaje = [...KOLEJNOSC, 'bateria', 'oslona', 'baza', 'kapitol'];
  for (const r of rodzaje) {
    if (!srednie[r]) continue;
    for (const z of ZESTAWY) {
      const s = srednie[r][z];
      if (!s) continue;
      const u = s.udzialy;
      console.log(`${r.padEnd(17)}${z.padEnd(7)}${String(s.modele).padStart(2)}  ${`${s.rzut[0]}×${s.rzut[1]}`.padEnd(10)} ${p(u.budynek)}  ${p(u.podium)}  ${p(u.zielen)}  ${p(u.plyta)}  ${p(u.pusto)}  ${String(s.sredniaWysokoscBudynku).padStart(5)} ${String(Math.round(s.wysokoscMax)).padStart(5)} ${String(s.objetoscNaPlyte).padStart(6)}`);
    }
  }
  if (ccg) console.log(`ccg w polach: rzut wieży ${ccg.sredniRzutWiezyM2} m², zespół 4×3 → budynek ${p(ccg.zespol.budynek)}, kompleks 6×4 → ${p(ccg.kompleks.budynek)}`);
  const odch = wyniki.map((w) => Math.abs(w.kontrolaMaski.budynek4m - w.udzialy.budynek));
  console.log(`kontrola maski 4 m: |Δ budynek| średnio ${(odch.reduce((a, b) => a + b, 0) / odch.length * 100).toFixed(2)} pp, najwyżej ${(Math.max(...odch) * 100).toFixed(2)} pp`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) glowny();
