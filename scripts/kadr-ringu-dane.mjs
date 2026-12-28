// REŻYSER KADRU W RINGU: dane z modeli i planów dla `punktyWidokowe.js` i `przeswitOka.js` → src/gra/stocznia/kadrRinguDane.json.
//   node scripts/kadr-ringu-dane.mjs            zapis (ok. 10 s)
//   node scripts/kadr-ringu-dane.mjs --sprawdz  tylko porównanie z zapisanym plikiem
// Uruchom po zmianie modeli ringu (`orbita-21.glb`, `porty-c.glb`), czół toru, planu miasta (`miasto-21.bin`) albo zestawu Palma Nova.
//
// CO JEST W PLIKU
//   pudla     — obrysy modeli i czół [luk0, bok0, z0, luk1, bok1, z1] w metrach, w osiach miejsca (łuk w kierunku lotu, bok w kosmos)
//   palma     — miejsca Palma Nova w planie miasta (x, g, h): budowle jedyne, szczyty kolejki, Welon i jego źródło nad dużą Ziemią
//   zabudowa  — wysokość dachów miasta w planie: najwyższy dom w oczku
//   kolumny   — WOLNE MIEJSCE przy modelach: na każde oczko (łuk × bok) trzy wysokości: `dol` — do niej jest pełno od dołu, `sufit` i `dach`
//               — spód i wierzch tego, co wisi wyżej. Powstają z trójkątów: gęste próbki w oczkach 59 × 59 × 40 m, potem wypełnianie od nieba
//               i od osi kanału, więc wnętrze zamkniętej bryły jest pełne, a przejazd pod dachem wolny. Oczko bierze najciaśniejszą z próbek.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { PROMIEN_WYPIEKU } from '../src/3d/ringStocznia/lukTN.js';
import { utworzKolejke } from '../src/game/miastoB/kolejka.js';

const plik = (n) => new URL('../' + n, import.meta.url), WYNIK = plik('src/gra/stocznia/kadrRinguDane.json');
const bufor = (n) => { const b = readFileSync(plik(n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const json = (n) => JSON.parse(readFileSync(plik(n), 'utf8'));
/** Oczko kolumn [m] wzdłuż i w poprzek ringu; próbki wypełniania: połowa i czwarta część oczka. */
export const DL = 236.5, SZ = 118.25;
const DX = DL / 4, DY = SZ / 2, Z0 = -2840;
/** Prążek wysokości [m] i ich liczba: czoła miast sięgają 9,3 km, reszta 5,7 km. */
const ZWYKLE = Object.freeze({ dz: 40, nz: 230 }), WYSOKIE = Object.freeze({ dz: 50, nz: 250 });
/** Port stoi 2060 m od osi kanału w stronę kosmosu (`przekrojC().port`). */
const PORT = 2060;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function scena(n) { await MeshoptDecoder.ready; const { scene } = await loader.parseAsync(bufor(n), ''); scene.updateMatrixWorld(true); return scene; }
/** Trójkąty siatki w metrach jako 9 liczb; `zmien(p)` przestawia punkt [x, y, z] w miejscu. */
function trojkaty(m, skala, zmien) {
  const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix.count, T = new Float64Array(n * 3), q = [0, 0, 0], e = m.matrixWorld.elements;
  for (let i = 0; i < n; i++) {
    const j = ix.getX(i), x = p.getX(j), y = p.getY(j), z = p.getZ(j);
    q[0] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * skala; q[1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * skala; q[2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * skala;
    zmien?.(q); T.set(q, 3 * i);
  }
  return T;
}
function pudlo(...listy) {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const T of listy) for (let i = 0; i < T.length; i++) { const k = i % 3; if (T[i] < b[k]) b[k] = T[i]; if (T[i] > b[k + 3]) b[k + 3] = T[i]; }
  return b.map(Math.round);
}

/** Kadłub ringu pod wszystkim: pokład, krawędź i dno kanału (`korpusOrbity21`). */
const kadlub = (y) => { const a = Math.abs(y); return a >= 1780 ? -842 : a >= 1540 ? -712 : -2700; };

/**
 * Kolumny z trójkątów `listy` w prostokącie [x0, x1] × [y0, y1]. `ziarna` — punkty [x, y, z], w których na pewno jest wolno (wnętrze przejazdu);
 * niebo nad wszystkim jest wolne zawsze.
 */
function kolumny(listy, [x0, x1, y0, y1], ziarna = [], kadlubRingu = true, { dz: DZ, nz: NZ } = ZWYKLE) {
  const nx = Math.round((x1 - x0) / DL), ny = Math.round((y1 - y0) / SZ), sx = nx * 4, sy = ny * 2, W = sx * sy, V = new Uint8Array(W * NZ);
  for (const T of listy) for (let i = 0; i < T.length; i += 9) {
    const a = T.subarray(i, i + 9); let dl = 0;
    if (Math.max(a[0], a[3], a[6]) < x0 || Math.min(a[0], a[3], a[6]) > x1 || Math.max(a[1], a[4], a[7]) < y0 || Math.min(a[1], a[4], a[7]) > y1) continue;
    for (const [p, q] of [[0, 3], [3, 6], [6, 0]]) dl = Math.max(dl, Math.hypot(a[p] - a[q], a[p + 1] - a[q + 1], a[p + 2] - a[q + 2]));
    const n = Math.max(1, Math.ceil(dl / 32));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const f = u / n, g = v / n, h = 1 - f - g, ix = Math.floor((a[0] * h + a[3] * f + a[6] * g - x0) / DX), iy = Math.floor((a[1] * h + a[4] * f + a[7] * g - y0) / DY), iz = Math.floor((a[2] * h + a[5] * f + a[8] * g - Z0) / DZ);
      if (ix >= 0 && iy >= 0 && iz >= 0 && ix < sx && iy < sy && iz < NZ) V[ix + sx * iy + W * iz] = 1;
    }
  }
  if (kadlubRingu) for (let iy = 0; iy < sy; iy++) { const g = Math.min(kadlub(y0 + (iy + .02) * DY), kadlub(y0 + (iy + .98) * DY)), kz = Math.floor((g - Z0) / DZ); for (let iz = 0; iz < kz; iz++) for (let ix = 0; ix < sx; ix++) V[ix + sx * iy + W * iz] = 1; }
  // wolne = to, do czego można dolecieć z nieba albo z ziaren
  const stos = [], wez = (i) => { if (!V[i]) { V[i] = 2; stos.push(i); } };
  for (let i = W * (NZ - 1); i < W * NZ; i++) wez(i);
  for (const [x, y, z] of ziarna) wez(Math.floor((x - x0) / DX) + sx * Math.floor((y - y0) / DY) + W * Math.floor((z - Z0) / DZ));
  while (stos.length) {
    const i = stos.pop(), iz = (i / W) | 0, r = i - iz * W, iy = (r / sx) | 0, ix = r - iy * sx;
    if (ix) wez(i - 1); if (ix < sx - 1) wez(i + 1); if (iy) wez(i - sx); if (iy < sy - 1) wez(i + sx); if (iz) wez(i - W); if (iz < NZ - 1) wez(i + W);
  }
  // Oczko: odcinek wolny we wszystkich próbkach, ten z poziomem lotu (z = 0), a gdy tam jest pełno — najniższy powyżej.
  const K = { x0, dx: DL, nx, y0, dy: SZ, ny, dz: DZ, szczyt: Z0 + NZ * DZ, dol: new Int16Array(nx * ny), sufit: new Int16Array(nx * ny), dach: new Int16Array(nx * ny) }, zero = Math.floor(-Z0 / DZ);
  const wolne = new Uint8Array(NZ);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    wolne.fill(1);
    for (let b = 0; b < 2; b++) for (let a = 0; a < 4; a++) { const o = i * 4 + a + sx * (j * 2 + b); for (let z = 0; z < NZ; z++) if (V[o + W * z] !== 2) wolne[z] = 0; }
    let d = zero; if (wolne[d]) while (d > 0 && wolne[d - 1]) d--; else while (d < NZ - 1 && !wolne[d]) d++;
    let g = d; while (g < NZ && wolne[g]) g++;
    let t = NZ; while (t > g && wolne[t - 1]) t--;      // wierzch najwyższej rzeczy: miejsca między piętrami nie liczymy
    const k = i + nx * j, z = (n) => Z0 + n * DZ;
    K.dol[k] = z(d); K.sufit[k] = g >= NZ ? z(NZ) : z(g); K.dach[k] = g >= NZ ? z(NZ) : z(t);
  }
  return K;
}
/** Zapis: trzy tablice w prążkach, powtórzenia jako (ile, wartość), base64. `sufit` = `szczyt`, gdy nic nie wisi. */
function spakuj(K) {
  const wy = [], bajt = (z) => Math.max(0, Math.min(255, Math.round((z - Z0) / K.dz)));
  for (const T of [K.dol, K.sufit, K.dach]) for (let i = 0; i < T.length;) { const b = bajt(T[i]); let n = 1; while (i + n < T.length && n < 255 && bajt(T[i + n]) === b) n++; wy.push(n, b); i += n; }
  return { x0: K.x0, dx: K.dx, nx: K.nx, y0: K.y0, dy: K.dy, ny: K.ny, dz: K.dz, szczyt: K.szczyt, dane: Buffer.from(wy).toString('base64') };
}

export async function policz({ tylkoPudla = false } = {}) {
  const pudla = {}, kol = {}, R21 = await scena('assets/terra-nova/orbita-21.glb'), porty = await scena('assets/porty-c.glb');
  const m21 = (n) => trojkaty(R21.getObjectByName(n), 1000), port = (n, zmien) => trojkaty(porty.getObjectByName(n), 1000, zmien);
  // ── Brama G: trzy modele o wspólnym początku na osi portalu ──
  const G = ['Portal', 'Odprawa', 'Przelot'].map(m21);
  pudla.bramaG = pudlo(...G); pudla.portalG = pudlo(G[0]);
  for (const n of ['Korona', 'Arkadia-0', 'Arkadia-1', 'Arkadia-2']) pudla[n] = pudlo(m21(n));
  // ── Porty. Łuk i tunel R01 są wypieczone na małym promieniu: rozwijamy je na metry łuku ──
  const Rw = PROMIEN_WYPIEKU, przesun = (q) => { q[1] += PORT; }, rozwin = (q) => { const y = q[1] + Rw + PORT, d = Math.hypot(q[0], y); q[0] = Math.atan2(q[0], y) * Rw; q[1] = d - Rw; };
  const P = { R01: [port('R01', przesun), port('R01-Arc', rozwin), port('R01-Tunel', rozwin)], H02: [port('H02', przesun)], M03: [port('M03', przesun)], P04: [port('P04', przesun)] };
  for (const [n, T] of Object.entries(P)) pudla[n] = pudlo(T[0]);
  pudla.tunelR01 = pudlo(P.R01[2]);
  // ── Czoła miast: x od krawędzi w kierunku lotu, wysokość od osi pasów (−3600) ──
  const tor = json('assets/terra-nova/tor21/tor21.json'), zPasow = -3600;
  for (const [n, c] of Object.entries(tor.czola)) { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const id of c.czesci) tor.czesci[id].poziomy[0].prostokat.forEach((v, k) => { b[k] = k < 3 ? Math.min(b[k], v) : Math.max(b[k], v); }); pudla[n] = b.map((v, k) => Math.round(v + (k % 3 === 2 ? zPasow : 0))); }
  for (const n of ['znak-zapowiedz', 'znak-ostatnia', 'wiraz-brama', 'rampa-wylot', 'lacznica-dworzec-ogrody', 'lacznica-dworzec-towarowy', 'lacznica-dworzec-maszt']) pudla[n] = tor.czesci[n].poziomy[0].prostokat.map(Math.round);
  // ── Budowle toru w przerwie: najwyższy punkt przęsła nad płaszczyzną gry (setki m) ──
  const wierzch = []; for (const [k, lista] of Object.entries(tor.przesla)) { let z = -1e9; for (const id of lista) { const c = tor.czesci[id]; if (c) z = Math.max(z, c.poziomy[0].prostokat[5] + (tor.wysokosci[k]?.[id] ?? 0)); } wierzch[+k - tor.pierwsze] = Math.ceil((z + zPasow) / 50); }
  const wierzchToru = { od: tor.pierwsze, krok: 50, z: wierzch };
  // ── Dworzec miejski ──
  const dw = json('assets/terra-nova/dworzec21/dworzec21.json').czesci; for (const n of ['miejski-tn', 'miejski-perla']) pudla[n] = dw[n].poziomy[0].pudlo.map(Math.round);
  const wynik = { opis: 'Dane reżysera kadru w ringu z modeli i planów. Zapisuje scripts/kadr-ringu-dane.mjs, nie poprawiać ręcznie.', pudla, palma: palmaNova(), zabudowa: zabudowa(), wierzchToru };
  if (tylkoPudla) return wynik;
  // ── Zwykłe przęsło: krawędź po obu stronach (jedna kolumna: najwięcej z odmian), dok ──
  const obroc = (T) => { const w = T.slice(); for (let i = 0; i < w.length; i += 3) { w[i] = -w[i]; w[i + 1] = -w[i + 1]; } return w; }, wPrzeslo = (T, dx) => { const w = T.slice(); for (let i = 0; i < w.length; i += 3) w[i] += dx; return w; };
  const zebro = (n, kosmos) => [-473, 473].map((dx) => wPrzeslo(kosmos ? obroc(m21(n)) : m21(n), dx)), wiele = (typ, n, kosmos) => Array.from({ length: n }, (_, i) => zebro(`${typ}-${i}`, kosmos)).flat();
  const PRZ = [-946, 946, -14 * SZ, 14 * SZ];
  kol.krawedz = sciesnij(kolumny([...zebro('Pylon', true), ...zebro('Pylon', false), ...wiele('Taras', 4, false), ...wiele('Wneka', 3, true), ...wiele('Wneka', 3, false)], PRZ, [[0, 0, 0]]));
  kol.pasaz = sciesnij(kolumny([m21('Pasaz'), ...[-1, 0, 1].map((k) => { const T = m21('Peron'); for (let i = 0; i < T.length; i += 3) { T[i] += k * 473; T[i + 1] -= 1925; T[i + 2] -= 419; } return T; })], [-946, 946, -19 * SZ, -13 * SZ]));
  const ZAKL = [-946, 946, 14 * SZ, 70 * SZ];
  kol.pochylnia = kolumny([m21('Pochylnia')], ZAKL);
  kol.bramaG = kolumny(G, [-12 * DL, 12 * DL, 12 * SZ, 128 * SZ], [[0, 60 * SZ, 0]]);
  const PAS = [-51 * SZ, 113 * SZ], CZOLO = [-188 * SZ, 105 * SZ];
  for (const [n, T] of Object.entries(P)) kol[n] = n === 'R01' ? kolumny(T, [-40 * DL, 76 * DL, ...PAS], [[0, 0, 0], [11900, 0, 0]]) : kolumny(T, [-32 * DL, 32 * DL, ...PAS], [[0, 0, 0]]);
  for (const [n, c] of Object.entries(tor.czola)) {
    const T = []; for (const id of c.czesci) { const s = await scena('assets/terra-nova/tor21/' + tor.czesci[id].poziomy[1].plik), m = s.getObjectByName('poziom1'); T.push(trojkaty(m, 1, (q) => { q[2] += zPasow; })); }
    const b = pudlo(...T), i0 = Math.floor(b[0] / DL), i1 = Math.ceil(b[3] / DL); kol[n] = kolumny(T, [i0 * DL, i1 * DL, ...CZOLO], [[0, 0, 0]], false, WYSOKIE);
  }
  wynik.kolumny = Object.fromEntries(Object.entries(kol).map(([n, K]) => [n, spakuj(K)]));
  return wynik;
}
/** Jedna kolumna na całe przęsło: najwyższe dno i najniższy sufit w rzędzie. */
function sciesnij(K) {
  const w = { ...K, dx: K.nx * K.dx, nx: 1, dol: new Int16Array(K.ny), sufit: new Int16Array(K.ny), dach: new Int16Array(K.ny) };
  for (let j = 0; j < K.ny; j++) { let d = -1e9, s = 1e9, t = -1e9; for (let i = 0; i < K.nx; i++) { const k = i + K.nx * j; d = Math.max(d, K.dol[k]); s = Math.min(s, K.sufit[k]); t = Math.max(t, K.dach[k]); } w.dol[j] = d; w.sufit[j] = s; w.dach[j] = t; }
  return w;
}

/** Najwyższy dach w oczku 256 × 128 m planu miasta [m / 4], plan 36 864 × 18 432 m. Zapis: powtórzenia (ile, wartość) jak w kolumnach. */
function zabudowa() {
  const p = readFileSync(plik('assets/terra-nova/miasto-21.bin')), b = p[0] === 0x1f ? gunzipSync(p) : p, n = b.readUInt32LE(12), d = new Float32Array(b.buffer.slice(b.byteOffset + 32, b.byteOffset + 32 + n * 32));
  const ns = 144, nt = 144, a = 256, c128 = 128, H = new Uint8Array(ns * nt), palace = [];
  for (let j = 0; j < d.length; j += 8) {
    const typ = d[j + 3]; if (typ < 0) continue;      // drzewa i skwery są niższe niż pierwsza kondygnacja
    const h = Math.ceil(d[j + 6] / 4), c = Math.abs(Math.cos(d[j + 2])), s = Math.abs(Math.sin(d[j + 2])), wieza = typ >= 256 && typ < 270, x = wieza ? 80 : d[j + 4] / 2, y = wieza ? 65 : d[j + 5] / 2, rs = x * c + y * s, rt = x * s + y * c;
    if (typ >= 270 && typ < 280) palace.push([Math.round(d[j]), Math.round(d[j + 1]), typ - 270]);
    for (let q = Math.max(0, Math.floor((d[j + 1] - rt) / c128)); q <= Math.min(nt - 1, Math.floor((d[j + 1] + rt) / c128)); q++) for (let i = Math.floor((d[j] - rs) / a); i <= Math.floor((d[j] + rs) / a); i++) { const k = (i % ns + ns) % ns + ns * q; if (h > H[k]) H[k] = h; }
  }
  const wy = []; for (let i = 0; i < H.length;) { let n = 1; while (i + n < H.length && n < 255 && H[i + n] === H[i]) n++; wy.push(n, H[i]); i += n; }
  return { ns, nt, oczko: c128, krok: 4, palace, dane: Buffer.from(wy).toString('base64') };
}

/** Budowle jedyne, szczyty wielkiej kolejki i Welon: miejsca w planie Palma Nova i obrysy z zestawu modeli. */
function palmaNova() {
  const kat = 'assets/terra-nova/miasto-b/', D = json(kat + 'uklad.json'), M = json(kat + 'miasto-b.json'), K = json(kat + 'kolejka.json'), budowle = {};
  for (const q of D.jedyne) { const p = M.modele[q.id].pudlo, e = Object.values(M.rozstaw).map((r) => r[q.id]).find(Boolean)[0]; budowle[q.id] = { h: +e[2].toFixed(1), pudlo: p.map(Math.round) }; }
  for (const id of ['kolo', 'przystan', 'bastion_zach', 'bastion_wsch', 'most', 'sznur', 'liliowiec']) { const e = Object.values(M.rozstaw).map((r) => r[id]).find(Boolean)?.[0]; if (e) budowle[id] = { x: +e[0].toFixed(1), g: +e[1].toFixed(1), h: +e[2].toFixed(1), obrot: +e[3].toFixed(1), pudlo: M.modele[id].pudlo.map(Math.round) }; }
  // szczyty: najwyższe miejsce toru w promieniu 1 km drogi, co najmniej 800 m nad laguną
  const tor = utworzKolejke(K, bufor(kat + 'kolejka-tor.bin')), n = tor.n, w = new Float64Array(12), H = new Float64Array(n), pkt = (i) => tor.ramka((i % n) * tor.krok, w), szczyty = [];
  for (let i = 0; i < n; i++) H[i] = pkt(i)[2];
  for (let i = 0; i < n; i++) { let naj = H[i] > 800; for (let j = -200; naj && j <= 200; j++) if (H[(i + j + n) % n] > H[i] || (H[(i + j + n) % n] === H[i] && j < 0)) naj = false; if (naj) { pkt(i); szczyty.push([w[0], w[1], w[2]].map(Math.round)); } }
  const W = json(kat + 'morze.json').wodospady.smugi.filter((s) => s.r === 'welon'), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const s of W) for (const p of s.p) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[k]); b[k + 3] = Math.max(b[k + 3], p[k]); }
  // źródło Welonu nad dużą Ziemią: kapsuły ramion, pomp i misy oraz obrys samego widoku (woda z misą, 1 km na boki)
  const Q = json(kat + 'welon.json'), P = Q.spadek.p, sr = P.reduce((s, p) => s + p[0], 0) / P.length, G = P.map((p) => p[1]), zrodlo = { kat: Q.kat, kapsuly: Q.kapsuly, welon: [sr - 1000, Math.min(...G), P.at(-1)[2], sr + 1000, Math.max(...G), Q.warga].map(Math.round) };
  return { budowle, szczyty: szczyty.sort((a, c) => a[0] - c[0]), welon: b.map(Math.round), zrodlo };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t = Date.now(), d = JSON.stringify(await policz()) + '\n';
  if (process.argv.includes('--sprawdz')) { const jest = readFileSync(WYNIK, 'utf8') === d; console.log(jest ? 'kadrRinguDane.json aktualne' : 'kadrRinguDane.json NIEAKTUALNE: puść scripts/kadr-ringu-dane.mjs'); process.exitCode = jest ? 0 : 1; }
  else { writeFileSync(WYNIK, d); console.log(`kadrRinguDane.json ${(d.length / 1024).toFixed(0)} kB, ${((Date.now() - t) / 1000).toFixed(1)} s`); }
}
