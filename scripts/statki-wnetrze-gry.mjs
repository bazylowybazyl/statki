#!/usr/bin/env node
// ============================================================
// WNĘTRZE OKRĘTU → SIATKA WOKSELI DLA PRZEKROJU RAN (assets/ships3d/<model>_wnetrze.bin; 2026-12-08, wariant B „wnętrza
// ran”: ściana przekroju w dziurze kadłuba cieniowana z wypieczonego wnętrza — src/3d/ships3d/hullInterior3D.js).
//
// Źródło: PEŁNY eksport Blendera (z wnętrzem — warstwy `szkielet__`, `systemy__`, `pancerz__`, `detal__`, `emisja__`)
// z tabeli MODELE narzędzia `statki-glb-gry.mjs` (ten sam plik, te same pominięcia — wieże `detal__bron-*`, naklejki —
// i ten sam `uklad`), PRZED usunięciem geometrii niewidocznej. Wynik w UKŁADZIE MODELU GRY (jak pliki `<model>.glb`
// po wczytaniu: x — dziób, y — lewa burta, z — góra; glTF: x = X, y = −Z, z = Y).
//
// Kanały woksela (bajt 0..255 = udział materiału w wokselu, z progiem obecności):
//   R — pancerz i poszycie (`pancerz__*`),  G — kratownica szkieletu (`szkielet__*`),
//   B — systemy, rury, maszyny, detal (`systemy__*`, `detal__*`),  A — świecenie (materiały świecące: lampy, okna, żar,
//   rdzeń reaktora; obiekty `emisja__*`).
// Bryły ZAMKNIĘTE są WYPEŁNIONE: liczba nawinięcia wzdłuż promieni w trzech osiach (zwrot składowej po spawaniu wierzchołków —
// ujemna objętość = składowa odwrócona), więc przekrój płyty pancerza to pełny metal, a pustka między pokładami zostaje
// pustką. Bryły otwarte (i każda ściana — cienkie płyty, których promienie by nie trafiły) — sama powierzchnia z progiem
// obecności `OBECNOSC_POWIERZCHNI`. Udział z promieni × `WZMOCNIENIE` (płyta grubości ¼ woksela = pełny kanał).
//
// FORMAT PLIKU (little endian, nagłówek 32 B, potem dane):
//   0  4 B   magia 'HFW1'
//   4  u16   nx, u16 ny, u16 nz (liczba wokseli w osiach x, y, z), u16 kanały (4)
//   12 f32   ox, oy, oz — róg siatki (minimum) w j. modelu gry;  24 f32 oczko (bok woksela, j. modelu)
//   28 u32   zarezerwowane (0)
//   32 …     nx·ny·nz·4 bajtów RGBA, x najszybciej, potem y, potem z (układ Data3DTexture: szerokość nx, wysokość ny,
//            głębokość nz); woksel (i, j, k) obejmuje [o + i·oczko, o + (i + 1)·oczko] w każdej osi.
//
// Użycie:  node scripts/statki-wnetrze-gry.mjs pancernik-tn [--oczko=<j.>] [--wyjscie=assets/ships3d] [--zrodla=.tmp/blender]
//          (bez --oczko: długość modelu / WNETRZE_WOKSELI_NA_DLUGOSC — Bellator 5 j.)
//          (bez nazwy — wszystkie modele z tabeli MODELE, które mają eksport)
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODELE, czytajGlb, trojkatySceny, sciezkaZrodla } from './statki-glb-gry.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const WNETRZE_MAGIA = 'HFW1';
export const WNETRZE_NAGLOWEK = 32;
export const WNETRZE_OCZKO = 5;
/**
 * Oczko floty (decyzja sesji „Fizyka 3D” 2026-12-09): STAŁA liczba wokseli na długość modelu, nie stałe j. — pamięć karty
 * rośnie z sześcianem oczka (2,5 j. dla flagowca ~190 MB). 124 woksele na długość = 5 j. dla Bellatora (620 j.).
 */
export const WNETRZE_WOKSELI_NA_DLUGOSC = 124;
/** Udział z promieni × WZMOCNIENIE (do 1): płyta o grubości ¼ woksela daje pełny kanał. */
export const WZMOCNIENIE = 4;
/** Ściana bryły (każda, także otwartej) zaznacza woksel co najmniej na tyle. */
export const OBECNOSC_POWIERZCHNI = 0.55;
export const KANAL = Object.freeze({ PANCERZ: 0, SZKIELET: 1, SYSTEMY: 2, SWIATLO: 3 });

const SWIECACE = /^(lampa|okno|zar|rdzen|emisja|swiatlo|obrysPola|poleSilowe)/i;

/** Kanał obiektu i materiału eksportu (−1 — pominięty). Materiał świecący → kanał świecenia. */
export function kanalTrojkata(nazwaObiektu, nazwaMaterialu) {
  if (SWIECACE.test(String(nazwaMaterialu || ''))) return KANAL.SWIATLO;
  const p = String(nazwaObiektu || '').split('__')[0];
  if (p === 'pancerz') return KANAL.PANCERZ;
  if (p === 'szkielet') return KANAL.SZKIELET;
  if (p === 'emisja') return KANAL.SWIATLO;
  return KANAL.SYSTEMY;   // systemy, detal i obiekty bez warstwy
}

/**
 * Trójkąty sceny eksportu (trojkatySceny) → listy per kanał w układzie modelu gry (Float64Array, 9 liczb na trójkąt).
 * `uklad` — jak w narzędziu (skala, dx, dy w osiach okrętu).
 */
export function trojkatyKanalow(obiekty, materialy, uklad = null) {
  const s = uklad && Number(uklad.skala) > 0 ? Number(uklad.skala) : 1;
  const dx = uklad ? Number(uklad.dx) || 0 : 0, dy = uklad ? Number(uklad.dy) || 0 : 0;
  const listy = [[], [], [], []];
  for (const [nazwa, o] of obiekty) {
    const t = o.tri;
    for (let k = 0; k < o.mat.length; k++) {
      const c = kanalTrojkata(nazwa, materialy[o.mat[k]]);
      if (c < 0) continue;
      const L = listy[c];
      for (let v = 0; v < 3; v++) {
        const i = k * 9 + v * 3;
        // glTF (X, Y, Z) → model gry (x, y, z) = (X, −Z, Y); układ: x·s + dx, y·s + dy, z·s
        L.push(t[i] * s + dx, -t[i + 2] * s + dy, t[i + 1] * s);
      }
    }
  }
  return listy.map((L) => Float64Array.from(L));
}

// ------------------------------------------------------------------------------------------------ składowe brył

/** Spawanie wierzchołków (krata 1/1000 j.) → indeksy (3 na trójkąt). */
function spawajIndeksy(T) {
  const nT = T.length / 9;
  const mapa = new Map();
  const idx = new Uint32Array(nT * 3);
  let n = 0;
  for (let v = 0; v < nT * 3; v++) {
    const k = `${Math.round(T[v * 3] * 1000)},${Math.round(T[v * 3 + 1] * 1000)},${Math.round(T[v * 3 + 2] * 1000)}`;
    let i = mapa.get(k);
    if (i === undefined) { i = n++; mapa.set(k, i); }
    idx[v] = i;
  }
  return { idx, nV: n };
}

/**
 * Składowe spójne trójkątów (po wspólnych wierzchołkach): dla każdego trójkąta numer składowej, zwrot (+1 / −1 — znak
 * objętości składowej) i czy składowa jest ZAMKNIĘTA (każda krawędź w dwóch trójkątach o przeciwnym kierunku).
 * @returns {{ skladowa: Int32Array, zwrot: Int8Array, zamknieta: Uint8Array }} per trójkąt
 */
export function skladoweBryl(T) {
  const nT = T.length / 9;
  const { idx, nV } = spawajIndeksy(T);
  const rodzic = new Int32Array(nV);
  for (let i = 0; i < nV; i++) rodzic[i] = i;
  const znajdz = (a) => { while (rodzic[a] !== a) { rodzic[a] = rodzic[rodzic[a]]; a = rodzic[a]; } return a; };
  for (let t = 0; t < nT; t++) {
    const a = znajdz(idx[t * 3]), b = znajdz(idx[t * 3 + 1]), c = znajdz(idx[t * 3 + 2]);
    rodzic[b] = a; rodzic[znajdz(c)] = a;
  }
  // krawędzie skierowane: licznik (a→b) − (b→a) na parę; zamknięta = wszystkie pary zrównoważone i każda krawędź 2×
  const kraw = new Map();
  for (let t = 0; t < nT; t++) {
    for (let e = 0; e < 3; e++) {
      const a = idx[t * 3 + e], b = idx[t * 3 + (e + 1) % 3];
      if (a === b) continue;
      const k = a < b ? a * 4294967296 + b : b * 4294967296 + a;
      const w = kraw.get(k) || [0, 0];
      w[a < b ? 0 : 1]++;
      kraw.set(k, w);
    }
  }
  const otwarta = new Set();
  for (const [k, w] of kraw) {
    if (w[0] !== 1 || w[1] !== 1) otwarta.add(znajdz(Math.floor(k / 4294967296)));
  }
  // objętość ze znakiem per składowa (twierdzenie o dywergencji)
  const obj = new Map();
  for (let t = 0; t < nT; t++) {
    const o = t * 9;
    const ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3], by = T[o + 4], bz = T[o + 5], cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
    const v = (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    const r = znajdz(idx[t * 3]);
    obj.set(r, (obj.get(r) || 0) + v);
  }
  const skladowa = new Int32Array(nT), zwrot = new Int8Array(nT), zamknieta = new Uint8Array(nT);
  for (let t = 0; t < nT; t++) {
    const r = znajdz(idx[t * 3]);
    skladowa[t] = r;
    zwrot[t] = (obj.get(r) || 0) < 0 ? -1 : 1;
    zamknieta[t] = otwarta.has(r) ? 0 : 1;
  }
  return { skladowa, zwrot, zamknieta };
}

// ------------------------------------------------------------------------------------------------ wypiek

/**
 * Siatka wokseli wnętrza z list trójkątów per kanał (układ modelu gry).
 * @param {Float64Array[]} listy — 4 listy (R, G, B, A), 9 liczb na trójkąt
 * @param {{ oczko?: number, granice?: { min: number[], max: number[] } }} o
 * @returns {{ nx, ny, nz, origin: number[], oczko: number, dane: Uint8Array, raport: object }}
 */
export function wypieczWnetrze(listy, { oczko = WNETRZE_OCZKO, granice = null } = {}) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  if (granice) { for (let k = 0; k < 3; k++) { min[k] = granice.min[k]; max[k] = granice.max[k]; } }
  else {
    for (const T of listy) for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) {
      const v = T[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  if (!(max[0] > min[0])) throw new Error('wnętrze: brak trójkątów');
  const origin = [0, 1, 2].map((k) => min[k] - oczko);
  const n = [0, 1, 2].map((k) => Math.max(2, Math.ceil((max[k] - min[k]) / oczko) + 2));
  const [nx, ny, nz] = n;
  const nVox = nx * ny * nz;
  const kan = [new Float32Array(nVox), new Float32Array(nVox), new Float32Array(nVox), new Float32Array(nVox)];
  const raport = { oczko, n, trojkaty: [], zamkniete: [], promienie: 0, przeciecia: 0 };
  const vox = (i, j, k) => i + j * nx + k * nx * ny;
  for (let c = 0; c < 4; c++) {
    const T = listy[c];
    const nT = T.length / 9;
    raport.trojkaty.push(nT);
    if (!nT) { raport.zamkniete.push(0); continue; }
    const S = skladoweBryl(T);
    let zam = 0;
    for (let t = 0; t < nT; t++) zam += S.zamknieta[t];
    raport.zamkniete.push(zam);
    const pole = kan[c];
    // (1) promienie w trzech osiach przez bryły zamknięte: udział odcinków z liczbą nawinięcia > 0 w wokselu
    for (let os = 0; os < 3; os++) {
      const u = (os + 1) % 3, w = (os + 2) % 3;   // osie siatki promieni
      const nu = n[u] * 2, nw = n[w] * 2;          // 2 × 2 promienie na woksel
      const h = oczko / 2;
      // przesunięcie o drobną niewymierną część — promień nie trafia w krawędź / wierzchołek trójkąta
      const du = origin[u] + h * 0.5 + 0.0123457, dw = origin[w] + h * 0.5 + 0.0234567;
      const licz = new Uint32Array(nu * nw + 1);
      // przebieg 1 — liczba przecięć na promień; przebieg 2 — zapis (pozycja wzdłuż osi, znak)
      const przejdz = (zapis, poz, znak, kursor) => {
        for (let t = 0; t < nT; t++) {
          if (!S.zamknieta[t]) continue;
          const o = t * 9;
          const au = T[o + u], aw = T[o + w], bu = T[o + 3 + u], bw = T[o + 3 + w], cu = T[o + 6 + u], cw = T[o + 6 + w];
          const den = (bw - cw) * (au - cu) + (cu - bu) * (aw - cw);
          if (Math.abs(den) < 1e-12) continue;   // ściana równoległa do osi promieni
          // normalna (składowa osi) — zwrot przecięcia
          const e1 = [T[o + 3] - T[o], T[o + 4] - T[o + 1], T[o + 5] - T[o + 2]];
          const e2 = [T[o + 6] - T[o], T[o + 7] - T[o + 1], T[o + 8] - T[o + 2]];
          const nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
          const sgn = Math.sign(nrm[os]) * S.zwrot[t];
          if (!sgn) continue;
          const iu0 = Math.max(0, Math.ceil((Math.min(au, bu, cu) - du) / h)), iu1 = Math.min(nu - 1, Math.floor((Math.max(au, bu, cu) - du) / h));
          const iw0 = Math.max(0, Math.ceil((Math.min(aw, bw, cw) - dw) / h)), iw1 = Math.min(nw - 1, Math.floor((Math.max(aw, bw, cw) - dw) / h));
          for (let iw = iw0; iw <= iw1; iw++) {
            const pw = dw + iw * h;
            for (let iu = iu0; iu <= iu1; iu++) {
              const pu = du + iu * h;
              const l1 = ((bw - cw) * (pu - cu) + (cu - bu) * (pw - cw)) / den;
              const l2 = ((cw - aw) * (pu - cu) + (au - cu) * (pw - cw)) / den;
              const l3 = 1 - l1 - l2;
              if (l1 < 0 || l2 < 0 || l3 < 0) continue;
              const r = iu + iw * nu;
              if (!zapis) { licz[r + 1]++; continue; }
              const q = kursor[r]++;
              poz[q] = l1 * T[o + os] + l2 * T[o + 3 + os] + l3 * T[o + 6 + os];
              znak[q] = sgn;
            }
          }
        }
      };
      przejdz(false);
      for (let r = 0; r < nu * nw; r++) licz[r + 1] += licz[r];
      const nP = licz[nu * nw];
      raport.przeciecia += nP;
      raport.promienie += nu * nw;
      if (!nP) continue;
      const poz = new Float64Array(nP), znak = new Int8Array(nP), kursor = licz.slice(0, nu * nw);
      przejdz(true, poz, znak, kursor);
      const ord = [];
      const udzial = new Float32Array(nVox);
      for (let r = 0; r < nu * nw; r++) {
        const a = licz[r], b = licz[r + 1];
        if (b - a < 2) continue;
        ord.length = 0;
        for (let q = a; q < b; q++) ord.push(q);
        ord.sort((x, y) => poz[x] - poz[y]);
        const iu = r % nu, iw = (r - iu) / nu;
        const vu = iu >> 1, vw = iw >> 1;
        let nawin = 0, start = 0;
        for (const q of ord) {
          // zwrot ściany: normalna zgodna z osią = wyjście (−1), przeciwna = wejście (+1)
          const przed = nawin;
          nawin -= znak[q];
          if (przed <= 0 && nawin > 0) start = poz[q];
          else if (przed > 0 && nawin <= 0) {
            // odcinek [start, poz] wewnątrz bryły → udział w wokselach wzdłuż osi
            const t0 = (start - origin[os]) / oczko, t1 = (poz[q] - origin[os]) / oczko;
            for (let k = Math.max(0, Math.floor(t0)); k <= Math.min(n[os] - 1, Math.floor(t1)); k++) {
              const ov = Math.min(t1, k + 1) - Math.max(t0, k);
              if (ov <= 0) continue;
              const ijk = [0, 0, 0];
              ijk[os] = k; ijk[u] = vu; ijk[w] = vw;
              udzial[vox(ijk[0], ijk[1], ijk[2])] += ov * 0.25;   // 4 promienie na woksel
            }
          }
        }
      }
      for (let v = 0; v < nVox; v++) {
        const x = Math.min(1, udzial[v] * WZMOCNIENIE);
        if (x > pole[v]) pole[v] = x;
      }
    }
    // (2) powierzchnie (każda ściana — cienkie płyty i bryły otwarte): próbki co ⅓ woksela
    const krok = oczko / 3;
    for (let t = 0; t < nT; t++) {
      const o = t * 9;
      const ax = T[o], ay = T[o + 1], az = T[o + 2];
      const ux = T[o + 3] - ax, uy = T[o + 4] - ay, uz = T[o + 5] - az;
      const vx = T[o + 6] - ax, vy = T[o + 7] - ay, vz = T[o + 8] - az;
      const la = Math.sqrt(ux * ux + uy * uy + uz * uz), lb = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const na = Math.max(1, Math.ceil(la / krok)), nb = Math.max(1, Math.ceil(lb / krok));
      for (let i = 0; i <= na; i++) {
        for (let j = 0; j <= nb; j++) {
          const s = i / na, r = j / nb;
          if (s + r > 1) continue;
          const px = ax + ux * s + vx * r, py = ay + uy * s + vy * r, pz = az + uz * s + vz * r;
          const ii = Math.floor((px - origin[0]) / oczko), jj = Math.floor((py - origin[1]) / oczko), kk = Math.floor((pz - origin[2]) / oczko);
          if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue;
          const v = vox(ii, jj, kk);
          if (pole[v] < OBECNOSC_POWIERZCHNI) pole[v] = OBECNOSC_POWIERZCHNI;
        }
      }
    }
  }
  const dane = new Uint8Array(nVox * 4);
  let zajete = 0;
  for (let v = 0; v < nVox; v++) {
    let any = 0;
    for (let c = 0; c < 4; c++) {
      const b = Math.round(Math.max(0, Math.min(1, kan[c][v])) * 255);
      dane[v * 4 + c] = b;
      any |= b;
    }
    if (any) zajete++;
  }
  raport.zajete = zajete;
  raport.woksele = nVox;
  return { nx, ny, nz, origin, oczko, dane, raport };
}

/** Wynik wypieku → bufor pliku (nagłówek 32 B + dane RGBA). */
export function zapiszWnetrze(w) {
  const buf = Buffer.alloc(WNETRZE_NAGLOWEK + w.dane.length);
  buf.write(WNETRZE_MAGIA, 0, 'ascii');
  buf.writeUInt16LE(w.nx, 4); buf.writeUInt16LE(w.ny, 6); buf.writeUInt16LE(w.nz, 8); buf.writeUInt16LE(4, 10);
  buf.writeFloatLE(w.origin[0], 12); buf.writeFloatLE(w.origin[1], 16); buf.writeFloatLE(w.origin[2], 20);
  buf.writeFloatLE(w.oczko, 24);
  buf.writeUInt32LE(0, 28);
  Buffer.from(w.dane.buffer, w.dane.byteOffset, w.dane.byteLength).copy(buf, WNETRZE_NAGLOWEK);
  return buf;
}

/** Eksport Blendera (Buffer) → wynik wypieku (te same pominięcia i `uklad` co plik gry). */
export function wypieczZEksportu(buf, { oczko = null, uklad = null, bezMaterialow = [] } = {}) {
  const glb = czytajGlb(buf);
  const { obiekty, materialy } = trojkatySceny(glb, { bezMaterialow });
  const listy = trojkatyKanalow(obiekty, materialy, uklad);
  return wypieczWnetrze(listy, { oczko: oczko > 0 ? oczko : oczkoDlaModelu(listy) });
}

/** Oczko z długości modelu (oś x, wszystkie kanały): długość / WNETRZE_WOKSELI_NA_DLUGOSC, zaokrąglone do 0,25 j. */
export function oczkoDlaModelu(listy) {
  let lo = Infinity, hi = -Infinity;
  for (const T of listy) for (let i = 0; i < T.length; i += 3) { if (T[i] < lo) lo = T[i]; if (T[i] > hi) hi = T[i]; }
  if (!(hi > lo)) return WNETRZE_OCZKO;
  return Math.max(1, Math.round((hi - lo) / WNETRZE_WOKSELI_NA_DLUGOSC * 4) / 4);
}

const glowny = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (glowny) {
  const arg = process.argv.slice(2);
  const opcja = (n, d) => { const a = arg.find((s) => s.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
  const wybrane = arg.filter((s) => !s.startsWith('--'));
  const lista = wybrane.length ? MODELE.filter((m) => wybrane.includes(m.zrodlo)) : MODELE;
  if (!lista.length) { console.error(`brak modelu: ${wybrane.join(', ')}`); process.exit(1); }
  const wyjscie = path.resolve(KORZEN, opcja('wyjscie', path.join('assets', 'ships3d')));
  const zrodla = path.resolve(opcja('zrodla', path.join(KORZEN, '.tmp', 'blender')));
  const oczko = Number(opcja('oczko', 0));
  fs.mkdirSync(wyjscie, { recursive: true });
  for (const m of lista) {
    const zr = sciezkaZrodla(m, zrodla);
    if (!fs.existsSync(zr)) { console.warn(`${m.zrodlo}: brak eksportu ${zr} — pominięty`); continue; }
    const t0 = Date.now();
    const w = wypieczZEksportu(fs.readFileSync(zr), { oczko, uklad: m.uklad || null, bezMaterialow: m.bezMaterialow || [] });
    const plik = path.join(wyjscie, `${m.zrodlo}_wnetrze.bin`);
    const out = zapiszWnetrze(w);
    fs.writeFileSync(plik, out);
    const r = w.raport;
    console.log(`${m.zrodlo}: ${w.nx} × ${w.ny} × ${w.nz} wokseli po ${w.oczko} j. (zajęte ${r.zajete} z ${r.woksele}), trójkąty R/G/B/A ${r.trojkaty.join(' / ')} (w bryłach zamkniętych ${r.zamkniete.join(' / ')}), ${(out.length / 1048576).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s → ${path.relative(KORZEN, plik)}`);
  }
}
