// OBRYSY DO DRUKU (`src/game/cityBuilder/glowicaDruku.js`): na jakiej wysokości modelu tn-1 stoją jakie bryły. Głowica jedzie tylko nad
// nimi, więc komin drukuje się krótkimi ruchami nad kominem, a dwie wieże po kolei. Wynik: `dema/budynki-miasta/tn2/druk.json`.
//   node scripts/budowa-obrysy-druku.mjs [--tylko tn-fz,tn-fk] [--watki 6]
// Uruchomić po dodaniu albo zmianie modelu. Budowle osobne (`tn-bo-*`) drukarki nie mają, więc są pomijane.
//
// Model dzieli się na plastry po 0,5 m. W plastrze komórka jest pełna, gdy leży na niej kawałek siatki albo gdy jest zamknięta ścianami
// i ma nad sobą dach (drukuje się też wnętrze). Pełne komórki łączą się w części o rozłącznych prostokątach; każda ma maskę 24 × 24, czyli
// co stoi pod belką w danym miejscu przejazdu. Sąsiednie plastry o tych samych częściach to jeden poziom.
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { CZESCI, MASKA, polaczCzesci } from '../src/game/cityBuilder/obrysyDruku.js';

const KAT = 'dema/budynki-miasta/tn2', PLIK = `${KAT}/druk.json`, PLASTER = 0.5;
const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];

if (isMainThread) {
  const praca = readdirSync(KAT).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).filter((n) => !/^tn-bo-/.test(n) && (!args.tylko || args.tylko.split(',').some((t) => n.startsWith(t))));
  const licznik = new Int32Array(new SharedArrayBuffer(4)), wyn = args.tylko && existsSync(PLIK) ? JSON.parse(readFileSync(PLIK, 'utf8')).modele : {}, t0 = Date.now();
  let bledy = 0;
  await Promise.all(Array.from({ length: +(args.watki || 6) }, () => new Promise((ok) => new Worker(new URL(import.meta.url), { workerData: { praca, licznik } })
    .on('message', ({ n, m, blad }) => { if (blad) { bledy++; console.log(`${n}: ${blad}`); } else wyn[n] = m; }).on('exit', ok).on('error', (e) => { bledy++; console.log(e); }))));
  const modele = Object.fromEntries(Object.entries(wyn).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(PLIK, JSON.stringify({ opis: 'scripts/budowa-obrysy-druku.mjs; liczby w decymetrach: [od, do, [[x0, x1, y0, y1, maska], …]]', modele }));
  const poziomy = Object.values(modele).map((m) => m.p.length);
  console.log(`${poziomy.length} modeli, ${praca.length} policzonych w ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(readFileSync(PLIK).length / 1024).toFixed(0)} KB, poziomów ${Math.min(...poziomy)}–${Math.max(...poziomy)}, błędów ${bledy}`);
  process.exit(bledy ? 1 : 0);
}

globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class { constructor(t, o) { Object.assign(this, o); } };
globalThis.Request = class { constructor(u) { this.url = String(u); } };
globalThis.fetch = async (r) => new Response(readFileSync((r.url ?? r).replace(/^\//, '')));
const { wczytajBudowleTn } = await import('../dema/budowa-miasta/budowleTn.js');
const { praca, licznik } = workerData;
for (;;) {
  const i = Atomics.add(licznik, 0, 1);
  if (i >= praca.length) break;
  const n = praca[i];
  try { const w = await wczytajBudowleTn(n, { katalog: KAT }); parentPort.postMessage({ n, m: obrysy(w.lod0.geo, w.raport) }); } catch (e) { parentPort.postMessage({ n, blad: String(e?.stack || e).slice(0, 400) }); }
}

function obrysy(geo, raport) {
  const P = geo.attributes.position.array, I = geo.index.array;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, h = 0;
  for (const i of I) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z > h) h = z; }
  const K = Math.max(x1 - x0, y1 - y0) > 90 ? 0.5 : 0.25, W = Math.ceil((x1 - x0) / K) + 4, H = Math.ceil((y1 - y0) / K) + 4, X0 = x0 - 2 * K, Y0 = y0 - 2 * K, n = Math.ceil(h / PLASTER - 1e-6);
  const gora = new Float32Array(W * H).fill(-1), kosze = Array.from({ length: n }, () => []);
  const pas = (z) => Math.min(n - 1, Math.max(0, Math.floor(z / PLASTER)));
  /** Wielokąt [x, y, …] na siatkę: wnętrze po środkach komórek i brzeg co pół komórki (ściana pionowa to sama kreska). */
  const maluj = (q, f) => {
    let jMin = Infinity, jMax = -Infinity;
    for (let k = 0; k < q.length; k += 2) {
      const ax = (q[k] - X0) / K, ay = (q[k + 1] - Y0) / K, m = (k + 2) % q.length, bx = (q[m] - X0) / K, by = (q[m + 1] - Y0) / K, s = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2));
      for (let r = 0; r <= s; r++) f(Math.floor(ax + (bx - ax) * r / s), Math.floor(ay + (by - ay) * r / s));
      if (ay < jMin) jMin = ay; if (ay > jMax) jMax = ay;
    }
    for (let j = Math.ceil(jMin - 0.5); j <= jMax - 0.5; j++) {
      let a = Infinity, b = -Infinity;
      for (let k = 0; k < q.length; k += 2) {
        const m = (k + 2) % q.length, ay = (q[k + 1] - Y0) / K, by = (q[m + 1] - Y0) / K, y = j + 0.5;
        if ((ay > y) === (by > y)) continue;
        const x = (q[k] - X0) / K + (q[m] - q[k]) / K * (y - ay) / (by - ay);
        if (x < a) a = x; if (x > b) b = x;
      }
      for (let i = Math.ceil(a - 0.5); i <= b - 0.5; i++) f(i, j);
    }
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, zMin = Math.min(P[a + 2], P[b + 2], P[c + 2]), zMax = Math.max(P[a + 2], P[b + 2], P[c + 2]);
    maluj([P[a], P[a + 1], P[b], P[b + 1], P[c], P[c + 1]], (i, j) => { if (zMax > gora[j * W + i]) gora[j * W + i] = zMax; });
    for (let k = pas(zMin); k <= pas(zMax); k++) kosze[k].push(t);
  }
  /** Trójkąt przycięty do plastra [z0, z1]. */
  const przytnij = (t, z0, z1) => {
    let q = [0, 1, 2].map((k) => { const o = I[t + k] * 3; return [P[o], P[o + 1], P[o + 2]]; });
    for (const [z, zn] of [[z0, 1], [z1, -1]]) {
      const r = [];
      for (let k = 0; k < q.length; k++) {
        const a = q[k], b = q[(k + 1) % q.length], da = (a[2] - z) * zn, db = (b[2] - z) * zn;
        if (da >= -1e-6) r.push(a);
        if ((da > 1e-6 && db < -1e-6) || (da < -1e-6 && db > 1e-6)) { const s = da / (da - db); r.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, z]); }
      }
      q = r;
    }
    return q.flatMap((v) => [v[0], v[1]]);
  };
  const pelne = new Uint8Array(W * H), poza = new Uint8Array(W * H), stos = new Int32Array(W * H), nr = new Int32Array(W * H), poziomy = [];
  for (let s = 0; s < n; s++) {
    pelne.fill(0); poza.fill(0); nr.fill(0);
    for (const t of kosze[s]) { const q = przytnij(t, s * PLASTER, (s + 1) * PLASTER); if (q.length >= 4) maluj(q, (i, j) => { pelne[j * W + i] = 1; }); }
    let ile = 0;
    const wejdz = (k) => { if (!poza[k] && !pelne[k]) { poza[k] = 1; stos[ile++] = k; } };
    wejdz(0);
    while (ile) { const k = stos[--ile], i = k % W; if (i > 0) wejdz(k - 1); if (i < W - 1) wejdz(k + 1); if (k >= W) wejdz(k - W); if (k < W * (H - 1)) wejdz(k + W); }
    for (let k = 0; k < poza.length; k++) if (!poza[k] && !pelne[k] && gora[k] > (s + 1) * PLASTER + 0.2) pelne[k] = 1;
    // części: spójne kawałki, potem łączenie bliskich i zachodzących prostokątów
    const czesci = [];
    let id = 0;
    for (let k0 = 0; k0 < pelne.length; k0++) {
      if (!pelne[k0] || nr[k0]) continue;
      id++; ile = 0; stos[ile++] = k0; nr[k0] = id;
      let i0 = W, i1 = 0, j0 = H, j1 = 0;
      while (ile) {
        const k = stos[--ile], i = k % W, j = (k - i) / W;
        if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const q = k + dj * W + di; if (i + di >= 0 && i + di < W && q >= 0 && q < pelne.length && pelne[q] && !nr[q]) { nr[q] = id; stos[ile++] = q; } }
      }
      czesci.push([X0 + i0 * K, X0 + (i1 + 1) * K, Y0 + j0 * K, Y0 + (j1 + 1) * K]);
    }
    const c = polaczCzesci(czesci).map((r) => ({ r, m: maska(r) }));
    const o = poziomy[poziomy.length - 1];
    if (!c.length) { if (o) o.do = (s + 1) * PLASTER; continue; }            // szpara w siatce: dalej ta sama część
    if (o && tosame(o.c, c)) { o.do = (s + 1) * PLASTER; o.c.forEach((q, i) => { q.r = [Math.min(q.r[0], c[i].r[0]), Math.max(q.r[1], c[i].r[1]), Math.min(q.r[2], c[i].r[2]), Math.max(q.r[3], c[i].r[3])]; q.m = q.m.map((v, k) => v | c[i].m[k]); }); } else poziomy.push({ od: s * PLASTER, do: (s + 1) * PLASTER, c });
  }
  /** Wiersze maski (y), bity (x): 1 — w komórce coś stoi. */
  function maska([a, b, c, d]) {
    if (Math.max(b - a, d - c) < CZESCI.bezMaski) return new Array(MASKA).fill(2 ** MASKA - 1);
    const w = new Array(MASKA).fill(0);
    for (let j = Math.floor((c - Y0) / K + 0.01); j < (d - Y0) / K - 0.01; j++) for (let i = Math.floor((a - X0) / K + 0.01); i < (b - X0) / K - 0.01; i++) {
      if (!pelne[j * W + i]) continue;
      const u0 = Math.floor(((X0 + i * K - a) / (b - a)) * MASKA + 1e-6), u1 = Math.min(MASKA - 1, Math.ceil(((X0 + (i + 1) * K - a) / (b - a)) * MASKA - 1e-6) - 1), v0 = Math.floor(((Y0 + j * K - c) / (d - c)) * MASKA + 1e-6), v1 = Math.min(MASKA - 1, Math.ceil(((Y0 + (j + 1) * K - c) / (d - c)) * MASKA - 1e-6) - 1);
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) w[v] |= 1 << u;
    }
    return w;
  }
  function tosame(a, b) {
    if (a.length !== b.length) return false;
    return a.every((q, i) => {
      const p = b[i];
      if (q.r.some((v, k) => Math.abs(v - p.r[k]) > 1.05)) return false;
      let rozne = 0;
      for (let k = 0; k < MASKA; k++) for (let x = q.m[k] ^ p.m[k]; x; x &= x - 1) rozne++;
      return rozne < 0.14 * MASKA * MASKA;
    });
  }
  const dm = (v, wGore) => (wGore ? Math.ceil(v * 10 - 1e-6) : Math.floor(v * 10 + 1e-6)), PELNA = 2 ** MASKA - 1;
  return { h: dm(h, true), p: poziomy.map((q) => [Math.round(q.od * 10), Math.round(q.do * 10), q.c.map(({ r, m }) => [dm(r[0]), dm(r[1], true), dm(r[2]), dm(r[3], true), ...(m.every((v) => v === PELNA) ? [] : [m.map((v) => v.toString(16).padStart(6, '0')).join('')])])]) };
}
