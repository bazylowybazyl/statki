#!/usr/bin/env node
// WYPIEK KOLIZJI RINGU TERRA NOVY: miasto, tor szybkiego ruchu, dworce, miasto rozrywki → assets/terra-nova/bryly21/*.bin
//   node scripts/kolizje21-miasto.mjs [tor|dworce|miasto|rozrywka …]     (bez nazw: wszystko; najwyżej 4 rdzenie, `--rdzenie=2` mniej)
// Uruchom po zmianie modeli toru (`tor21-gry.mjs`), dworców (`dworzec21-gry.mjs`), `orbita-21.glb`, planu miasta (`terra-nova-orbita.mjs`) albo zestawu
// Palma Nova (`miastoB-gry.mjs`). Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md. Pole jednego modelu: `kolizje21/pieczenie.mjs`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gunzipSync } from 'node:zlib';
import { upiecz } from './kolizje21/pieczenie.mjs';
import { zlozCegly, zapiszGzip } from './kolizje21/plik.mjs';
import { DAL } from '../src/game/ringStocznia/bryly21/miasto21.js';
import { DAL_B, osieEgzemplarza } from '../src/game/ringStocznia/bryly21/rozrywka21.js';
import { czytajCegly, odPudla, odczytajCegly } from '../src/game/ringStocznia/bryly21/cegly21.js';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const WYNIK = path.join(REPO, 'assets/terra-nova/bryly21');
const TN = path.join(REPO, 'assets/terra-nova'), json = (p) => JSON.parse(fs.readFileSync(path.join(TN, p), 'utf8'));

// ── Siatki modeli ──
let glb = null;
/** Siatki jednego pliku GLB: { nazwa: { pos, idx } } w metrach (`skala`). */
export async function siatkiGlb(plik, skala = 1) {
  glb ??= (async () => { const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]); await MeshoptDecoder.ready; return () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); })();
  const b = fs.readFileSync(plik), { scene } = await (await glb)().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''), wy = {};
  scene.updateMatrixWorld(true);
  scene.traverse((m) => { if (!m.isMesh) return; const g = m.geometry.clone().applyMatrix4(m.matrixWorld), A = g.attributes.position, n = A.count, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = A.getX(i) * skala; pos[i * 3 + 1] = A.getY(i) * skala; pos[i * 3 + 2] = A.getZ(i) * skala; } wy[m.name] = { pos, idx: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i) }; });
  return wy;
}
/** Kilka siatek jako jedna. */
export function razem(lista) {
  const w = lista, pos = new Float32Array(w.reduce((s, g) => s + g.pos.length, 0)), idx = new Uint32Array(w.reduce((s, g) => s + g.idx.length, 0)); let p = 0, i = 0;
  for (const g of w) { pos.set(g.pos, p); for (let q = 0; q < g.idx.length; q++) idx[i + q] = g.idx[q] + p / 3; p += g.pos.length; i += g.idx.length; } return { pos, idx };
}
const przytnij = (g, os, od, do_) => { const w = []; for (let t = 0; t < g.idx.length; t += 3) { const v = [0, 1, 2].map((k) => g.pos[g.idx[t + k] * 3 + os]); if (Math.max(...v) >= od && Math.min(...v) <= do_) w.push(g.idx[t], g.idx[t + 1], g.idx[t + 2]); } return { pos: g.pos, idx: Uint32Array.from(w) }; };

// ── Spis zadań ──
/** Platformy jeżdżą: należą do ruchu. */
const BEZ_POLA = /^platforma-/;
const PRZEJSCIE = { y0: -2700, y1: 2700, z0: -900, z1: 5400 };
function zadaniaToru() {
  const Z = json('tor21/tor21.json'), w = [];
  for (const [id, c] of Object.entries(Z.czesci)) {
    if (BEZ_POLA.test(id)) continue; const plik = `tor21/${c.poziomy[0].plik}`, siatki = [c.poziomy[0].siatka, ...(c.szklo ? [c.szklo[0].siatka] : [])], q = { nazwa: id, plik, siatki };
    if (c.rodzaj === 'czolo') { w.push({ ...q, oczko: 40, drobne: 40 }); if (/srodek/.test(id)) w.push({ ...q, nazwa: id + ':przejscie', oczko: 16, okno: PRZEJSCIE, dane: { okno: PRZEJSCIE } }); continue; }
    if (/^tunel-/.test(id) && !/zamkniecie/.test(id)) w.push({ ...q, oczko: 16, ziarna: [[0, 0, 0], [0, -1550, -100], [0, 1550, -100]], granica: [-946, 946] });
    else w.push({ ...q, oczko: /^(wyrzutnia|rampa|szyny|lacznica-szyna|wiraz-szyna)/.test(id) ? 16 : /^(wiraz|lacznica|zjazd)/.test(id) ? 32 : 24 });
  }
  return w;
}
/** Miejsca części dla `src/game/ringStocznia/bryly21/tor21.js`: to, co z `tor21.json` jest potrzebne bez plików GLB. */
function opisToru() {
  const Z = json('tor21/tor21.json'), { pierwsze, koniec, przesla, wysokosci, czola, rampa, obwod } = Z;
  return { pierwsze, koniec, przesla, wysokosci, czola, rampa: { dlugosc: rampa.dlugosc, odcinek: rampa.odcinek, odcinki: rampa.odcinki, elementy: rampa.elementy, dlugoscWylotu: Z.czesci['rampa-wylot'].dlugosc }, obwod, obwodowe: Object.keys(Z.czesci).filter((id) => Z.czesci[id].obwod) };
}

// ── Dworce ──
function zadaniaDworcow() {
  // Skrajny moduł kończy się schodkami: im wyżej, tym bliżej dworca. Dalej za jego ścianą nic nie ma, widać wnękę w kadłubie (pole kanału).
  const zaKoncem = (zn) => [[-1360, -701, 742], [-1795, -1360, 806], [-2230, -1795, 874], [-1e9, -2230, 949]].map(([z0, z1, x]) => [1530, z0, 1e9, z1, Math.min(0, zn * x), Math.max(0, zn * x)]);
  const Z = json('dworzec21/dworzec21.json').czesci, w = [], G = 473, D = 1e9, zaSciana = [[1530, -D, D, -701]], podTarasem = [[1431, -D, D, -703], [2161, -D, D, -421]];      // za ścianą i pod tarasem jest kadłub i płyta miasta
  for (const [id, c] of Object.entries(Z)) {
    if (/^(czlo|wagon|kolejka-)|meble$/.test(id)) continue; const q = { nazwa: id, plik: 'dworzec21/' + c.plik, siatki: ['poziom0', ...(c.szklo ? [c.szklo.siatka ?? 'szklo0'] : []), ...(c.tablice ? [c.tablice.siatka ?? 'tablice'] : [])], drobne: 8 };
    // moduły ciągną się wzdłuż kanału, więc wolne miejsce wchodzi do nich od przodu i od góry, nie przez przecięte końce ani od strony kadłuba
    if (/^(perla-)?sciana-/.test(id)) w.push({ ...q, oczko: 12, sciany: ['y0', 'z1'], granica: [-G, G], pelne: zaSciana });
    else if (/^(perla-)?koniec/.test(id)) w.push({ ...q, oczko: 12, sciany: ['y0', 'z1'], granica: id.endsWith('-l') ? [-949, 0] : [0, 949], pelne: zaKoncem(id.endsWith('-l') ? -1 : 1) });
    else if (/^(perla-)?taras-(ogrody|rotunda)/.test(id)) w.push({ ...q, oczko: 12, sciany: ['y0', 'z1'], granica: [-G, G], pelne: podTarasem });
    else if (/^hala(-kladka)?$/.test(id)) w.push({ ...q, oczko: 12, sciany: ['z1'], ziarna: [[0, 1700, -560], [0, 2150, -560]], granica: [-G, G], pelne: [[0, -D, D, -706]] });
    else if (id === 'molo' || id === 'plyta') w.push({ ...q, oczko: id === 'molo' ? 12 : 16, sciany: ['z1', 'y1'], granica: [-G, G] });
    else if (/wieza$/.test(id)) w.push({ ...q, oczko: 10, sciany: ['y0', 'x0', 'x1', 'z1'], pelne: zaSciana });
    else if (/^miejski/.test(id)) w.push({ ...q, oczko: 8, pelnePod: -33 });
    else w.push({ ...q, oczko: 12 });
  }
  return w;
}

// ── Miasto: modele działek i spis działek z planu ──
let plan = null;
/** `miasto-21.bin`: działki planu [s, t, kąt, typ, długość, głębokość, wysokość, rodzaj] × n. */
export function planMiasta() { if (!plan) { const b = gunzipSync(fs.readFileSync(path.join(TN, 'miasto-21.bin'))), [, , , n, drog] = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + 32)); plan = { n, drog, domy: new Float32Array(b.buffer.slice(b.byteOffset + 32, b.byteOffset + 32 + n * 32)) }; } return plan; }
/** Klasy działek: jeden model w jednym rozmiarze. Zieleń (−1) nie jest bryłą. */
function klasyMiasta() {
  const { domy: d } = planMiasta(), klasy = new Map(); for (let j = 0; j < d.length; j += 8) { const typ = d[j + 3]; if (typ === -1) continue; const q = [typ, d[j + 4], d[j + 5], d[j + 6]].map((v) => +v.toFixed(2)), k = q.join('|'); if (!klasy.has(k)) klasy.set(k, q); }
  const w = [...klasy.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]), katalog = json('../../src/3d/haloRing/terraNova/katalog.json'), nazwa = ([typ, dl, gl]) => (typ === -2 ? 'Przystanek' : typ < 256 ? 'dom:' + katalog[typ].nazwa : typ < 262 ? null : typ < 280 ? 'Arkadia-' + (typ - 270) : typ < 290 ? `Pierzeja-${typ - 280}:${dl}x${gl}` : typ < 300 ? 'Skwer-' + (typ - 290) : 'Pawilon-' + (typ - 300));
  return w.map((q) => [...q, nazwa(q)]);
}
function zadaniaMiasta() {
  const orbita = 'orbita-21.glb', m = (nazwa, siatki, oczko, inne = {}) => ({ nazwa, plik: orbita, siatki, skala: 1000, oczko, ...inne }), grunt = { pelnePod: 0 }, w = [];
  for (let i = 0; i < 12; i++) w.push(m('Wieza-' + i, ['Wieza-' + i], 10, grunt));
  // bulwar razem z loggiami i jezdnią: zawsze stoją w komplecie
  for (let i = 0; i < 3; i++) w.push(m('Arkadia-' + i, ['Arkadia-' + i], 16, grunt), m('Skwer-' + i, ['Skwer-' + i], 10, grunt), m('Pawilon-' + i, ['Pawilon-' + i], 8, { drobne: 6, ...grunt }), m('Bulwar-' + i, ['Bulwar-' + i, 'Loggia-' + i, 'Bulwar-Jezdnia'], 12));
  w.push(m('Korona', ['Korona'], 16, grunt), m('Konsola', ['Konsola'], 16), m('Przystanek', ['Przystanek'], 8), m('Ogrod', ['Ogrod', 'Ogrod-Szklo'], 8), m('Peron', ['Peron', 'Peron-Szklo'], 8));
  for (const [typ, dl, gl, , nazwa] of klasyMiasta()) {
    if (typ >= 0 && typ < 256) w.push({ nazwa, plik: 'tn2.bin', dom: typ, oczko: 8, drobne: 6, ...grunt });
    else if (typ >= 280 && typ < 290) w.push(m(nazwa, ['Pierzeja-' + (typ - 280)], 8, { drobne: 6, skalaXY: [Math.min(1.05, dl / 95), Math.min(1.32, gl / 59)], ...grunt }));
  }
  return w;
}
/** Model TN2 (najdokładniejszy poziom) z `tn2.bin`. */
let tn2 = null;
async function modelDomu(nr) {
  tn2 ??= (async () => { const m = await import('../src/3d/haloRing/terraNova/modele.js'), b = gunzipSync(fs.readFileSync(path.join(TN, 'tn2.bin'))); return { ...m, v: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + m.WIERZCHOLKI * 16)) }; })();
  const { v, POCZATKI, TROJKATY } = await tn2, L = 2, pos = [], od = POCZATKI[L] + nr * TROJKATY[L] * 3; for (let i = 0; i < TROJKATY[L] * 3; i += 3) { if (v[(od + i) * 4 + 3] === 0) continue; for (let k = 0; k < 3; k++) pos.push(v[(od + i + k) * 4], v[(od + i + k) * 4 + 1], v[(od + i + k) * 4 + 2]); }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from({ length: pos.length / 3 }, (_, i) => i) };
}
/** Siatka `DAL`: odległość każdego jej punktu od pudeł działek (wieża: od większej z dwóch odmian), zaokrąglona w dół. */
function odZabudowy(d) {
  const PL = 36864, PW = 18432, KR = DAL.krata, nx = PL / KR, ny = PW / KR + 1, nz = DAL.pieter, V = new Float32Array(nx * ny * nz).fill(510), ZAS = 510;
  for (let j = 0; j < d.length; j += 8) {
    const typ = d[j + 3]; if (typ === -1) continue; const wieza = typ >= 256 && typ < 262, a = wieza ? 96 : typ >= 270 && typ < 280 ? 856 : typ >= 290 && typ < 300 ? 208 : d[j + 4] / 2, b = wieza ? 77 : typ >= 270 && typ < 280 ? 400 : typ >= 290 && typ < 300 ? 98 : d[j + 5] / 2, h = wieza ? 667 : typ === -2 ? 67 : d[j + 6], c = Math.cos(d[j + 2]), n = Math.sin(d[j + 2]), r = Math.hypot(a, b) + ZAS;
    for (let y = Math.max(0, Math.ceil((d[j + 1] - r) / KR)); y <= Math.min(ny - 1, (d[j + 1] + r) / KR); y++) for (let x = Math.ceil((d[j] - r) / KR); x <= (d[j] + r) / KR; x++) {
      const s = x * KR - d[j], t = y * KR - d[j + 1], X = Math.max(0, Math.abs(s * c + t * n) - a), Y = Math.max(0, Math.abs(s * n - t * c) - b), w = X * X + Y * Y, g = (x - nx * Math.floor(x / nx)) + nx * y;
      for (let k = 0; k < nz; k++) { const Z = Math.max(0, k * DAL.pietro - h), q = Math.sqrt(w + Z * Z); if (q < V[g + nx * ny * k]) V[g + nx * ny * k] = q; }
    }
  }
  const B = Buffer.alloc(V.length); for (let i = 0; i < B.length; i++) B[i] = Math.min(255, Math.floor(V[i] / DAL.krok)); for (let i = B.length - 1; i > 0; i--) B[i] = B[i] - B[i - 1] & 255; return B;
}
function naglowekMiasta() {
  const { n, drog, domy: d } = planMiasta(), klasy = klasyMiasta(), nr = new Map(klasy.map((q, i) => [q.slice(0, 4).join('|'), i])); if (klasy.length > 254) throw new Error('Za dużo klas działek: ' + klasy.length);
  const B = new Uint8Array(9 * n), wpisz = (a, ile, i, v) => { for (let b = 0; b < ile; b++) { B[(a + b) * n + i] = v % 256; v = Math.floor(v / 256); } }, PL = 36864, PW = 18432, TAU = 2 * Math.PI;
  for (let i = 0, j = 0; i < n; i++, j += 8) {
    if (d[j + 3] === -1) { B[8 * n + i] = 255; continue; } const s = d[j] - PL * Math.floor(d[j] / PL), kat = d[j + 2] - TAU * Math.floor(d[j + 2] / TAU);
    wpisz(0, 3, i, Math.min(2 ** 24 - 1, Math.round(s / PL * 2 ** 24))); wpisz(3, 3, i, Math.min(2 ** 24 - 1, Math.round(d[j + 1] / PW * 2 ** 24))); wpisz(6, 2, i, Math.round(kat / TAU * 65536) % 65536); B[8 * n + i] = nr.get([d[j + 3], d[j + 4], d[j + 5], d[j + 6]].map((v) => +v.toFixed(2)).join('|'));
  }
  return Buffer.concat([Buffer.from(JSON.stringify({ wersja: 1, n, drog, klasy }) + '\n'), B, odZabudowy(d)]);
}
// ── Palma Nova: nieruchome modele zestawu od 20 m promienia ──
let zestawB = null;
const palma = () => (zestawB ??= (async () => { const { KATALOG, plikiZKatalogu } = await import('./miastoB-scena.mjs'); return plikiZKatalogu(KATALOG); })());
const NAJMNIEJSZY = 20;
async function wybraneB() {
  const Z = await palma(), w = []; Z.modele.forEach((m, nr) => { if (m.ruch || m.czesc === 'lodzie') return; const L = (Z.miejsca.get(m.id) ?? []).filter((q) => m.r * (q[4] ?? 1) * Math.max(1, q[6] ?? 1, q[7] ?? 1) >= NAJMNIEJSZY); if (L.length) w.push({ nr, id: m.id, r: m.r, L }); }); return w;
}
async function zadaniaRozrywki() { return (await wybraneB()).map(({ nr, id, r }) => ({ nazwa: id, palma: nr, oczko: r < 45 ? 8 : r < 130 ? 10 : r < 450 ? 14 : 18, drobne: r < 130 ? 7 : 12 })); }
async function modelPalmy(nr) {
  const { STRIDE } = await import('../src/3d/miastoB/zestawPliki.js'), Z = await palma(), q = Z.modele[nr].poziomy[0], T = new Uint16Array(Z.wierzcholki.buffer, Z.wierzcholki.byteOffset, Z.wierzcholki.byteLength / 2), pud = q.pudlo, nowe = new Map(), pos = [], idx = new Uint32Array(q.ile);
  for (let i = 0; i < q.ile; i++) { const v = Z.indeksy[q.od + i] + q.baza; let k = nowe.get(v); if (k === undefined) { k = pos.length / 3; nowe.set(v, k); for (let a = 0; a < 3; a++) pos.push(T[v * (STRIDE / 2) + a] * (pud[a + 3] - pud[a]) / 65535 + pud[a]); } idx[i] = k; }
  return { pos: Float32Array.from(pos), idx };
}
/** Spis egzemplarzy w planie (bez planety) i siatka `DAL_B`. */
async function naglowekRozrywki(bajtyPol) {
  const W = await wybraneB(), Z = await palma(), modele = W.map((q) => q.id), kule = W.map((q) => { const m = Z.modele[q.nr]; return [q.id, ...m.srodek, m.r]; }), T = [], RAD = Math.PI / 180, { pola } = odczytajCegly(new Uint8Array(bajtyPol));
  W.forEach(({ L }, m) => { for (const [x, g, h, obrot = 0, sk = 1, , my = 1, mz = 1, pochyl = 0, przechyl = 0] of L) T.push(m, x, g, h, obrot * RAD, pochyl * RAD, przechyl * RAD, sk, sk * my, sk * mz); });
  const n = T.length / 10, [n0, n1, n2] = DAL_B.n, V = new Float32Array(n0 * n1 * n2).fill(510), M = new Float64Array(9);
  for (let i = 0; i < n; i++) {      // krzywizna ringu na 510 m nic nie zmienia: plan liczy się tu jak płaski (oś w głąb odwrotna do osi modeli)
    const q = 10 * i, F = pola[modele[T[q]]], [sx, sy, sz] = [T[q + 7], T[q + 8], T[q + 9]], sk = Math.min(sx, sy, sz), r = Math.hypot(Math.max(-F.x0, F.x1) * sx, Math.max(-F.y0, F.y1) * sy, Math.max(-F.z0, F.z1) * sz) + 510; osieEgzemplarza(-T[q + 4], -T[q + 5], -T[q + 6], M, 0);
    const zak = [0, 1, 2].map((k) => { const s = k < 2 ? DAL_B.krata : DAL_B.pietro, c = (T[q + 1 + k] - DAL_B.od[k]) / s; return [Math.max(0, Math.ceil(c - r / s)), Math.min(DAL_B.n[k] - 1, Math.floor(c + r / s))]; });
    for (let c = zak[2][0]; c <= zak[2][1]; c++) for (let b = zak[1][0]; b <= zak[1][1]; b++) for (let a = zak[0][0]; a <= zak[0][1]; a++) { const g = a + n0 * (b + n1 * c), dx = DAL_B.od[0] + a * DAL_B.krata - T[q + 1], dy = -(DAL_B.od[1] + b * DAL_B.krata - T[q + 2]), dz = DAL_B.od[2] + c * DAL_B.pietro - T[q + 3], x = (dx * M[0] + dy * M[1] + dz * M[2]) / sx, y = (dx * M[3] + dy * M[4] + dz * M[5]) / sy, z = (dx * M[6] + dy * M[7] + dz * M[8]) / sz; if (odPudla(F, x, y, z) * sk >= V[g]) continue; const d = Math.max(0, czytajCegly(F, x, y, z) * sk); if (d < V[g]) V[g] = d; }
  }
  const B = Buffer.alloc(V.length); for (let i = 0; i < B.length; i++) B[i] = Math.min(255, Math.floor(V[i] / DAL_B.krok)); for (let i = B.length - 1; i > 0; i--) B[i] = B[i] - B[i - 1] & 255;
  const odcisk = Object.entries(Z.opis.czesci).map(([k, c]) => `${k}:${c.odcisk}`).sort().join(' '); console.log(`Palma Nova: ${modele.length} modeli, ${n} egzemplarzy`);
  return Buffer.concat([Buffer.from(JSON.stringify({ wersja: 1, n, modele: kule, odcisk }) + '\n'), Buffer.from(Float32Array.from(T).buffer), B]);
}
const SPIS = { tor: { plik: 'tor21.bin', zadania: zadaniaToru, opis: opisToru }, miasto: { plik: 'miasto21.bin', zadania: zadaniaMiasta, reszta: naglowekMiasta }, dworce: { plik: 'dworce21.bin', zadania: zadaniaDworcow }, rozrywka: { plik: 'rozrywka21.bin', zadania: zadaniaRozrywki, reszta: naglowekRozrywki } };

/** Ostatni plik zostaje w pamięci wątku: z `orbita-21.glb` idzie kilkadziesiąt modeli. */
let ostatni = { plik: '' }; const plikGlb = async (p, sk) => { if (ostatni.plik !== p) ostatni = { plik: p, S: await siatkiGlb(p, sk) }; return ostatni.S; };
async function wykonaj(z) {
  const { nazwa, plik, siatki, skala, okno, dom, palma: modelB, skalaXY, dane, ...par } = z; let g;
  if (modelB !== undefined) g = await modelPalmy(modelB); else if (dom !== undefined) g = await modelDomu(dom); else { const S = await plikGlb(path.join(TN, plik), skala ?? 1); g = razem(siatki.map((n) => { if (!S[n]) throw new Error(`${plik}: brak ${n}`); return S[n]; })); }
  if (skalaXY) for (let i = 0; i < g.pos.length; i += 3) { g.pos[i] *= skalaXY[0]; g.pos[i + 1] *= skalaXY[1]; } if (okno) { g = przytnij(przytnij(g, 1, okno.y0, okno.y1), 2, okno.z0, okno.z1); par.pudlo = pudlo(g, okno); }
  return upiecz({ ...g, ...par });
}
function pudlo(g, o) { let a = 1e9, b = -1e9; for (const i of g.idx) { const x = g.pos[i * 3]; if (x < a) a = x; if (x > b) b = x; } return [a, o.y0, o.z0, b, o.y1, o.z1]; }

async function piecz(rodzaj, rdzenie, tylko) {
  const { plik, zadania, reszta, opis } = SPIS[rodzaj], Z = (await zadania()).filter((z) => !tylko || tylko.some((t) => z.nazwa.includes(t))), wyniki = new Map(), t0 = Date.now(); let nr = 0;
  await Promise.all(Array.from({ length: Math.min(rdzenie, Z.length) }, () => new Promise((ok, zle) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { kolizje21: true } }), dalej = () => { if (nr >= Z.length) { w.terminate(); ok(); return; } w.postMessage(Z[nr++]); };
    w.on('error', zle); w.on('message', ({ nazwa, pole, blad }) => { if (blad) { zle(new Error(nazwa + ': ' + blad)); return; } wyniki.set(nazwa, pole); const r = pole.raport; console.log(`${wyniki.size}/${Z.length} ${nazwa}: oczko ${pole.oczko}, cegieł ${r.cegiel}, gubi ${r.gubi}, najgorzej ${r.najgorzej} m, zaniża [${r.zaniza}], ${r.ms} ms`); dalej(); }); dalej();
  })));
  if (tylko) return wyniki;
  const lista = Z.map((z) => ({ nazwa: z.nazwa, pole: wyniki.get(z.nazwa), dane: z.dane })), { bajty, worek } = zlozCegly(lista, { wersja: 1, ...opis?.() }), dodatek = reszta ? await reszta(bajty) : null;
  const razemB = dodatek ? Buffer.concat([dodatek, bajty]) : bajty, ile = zapiszGzip(path.join(WYNIK, plik), razemB);
  console.log(`${plik}: ${(ile / 1048576).toFixed(2)} MB (rozpakowane ${(razemB.length / 1048576).toFixed(1)} MB), pól ${lista.length}, cegły ${(worek / 1048576).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s`); return wyniki;
}

if (!isMainThread && workerData?.kolizje21) parentPort.on('message', async (z) => { try { const pole = await wykonaj(z); parentPort.postMessage({ nazwa: z.nazwa, pole }); } catch (e) { parentPort.postMessage({ nazwa: z.nazwa, blad: e.stack }); } });
else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv.slice(2), opcja = (n) => arg.find((a) => a.startsWith(`--${n}=`))?.split('=')[1], co = arg.filter((a) => !a.startsWith('--'));
  for (const r of co.length ? co : Object.keys(SPIS)) await piecz(r, Math.min(4, +(opcja('rdzenie') ?? 4)), opcja('tylko')?.split(','));
}
export { SPIS, piecz };
