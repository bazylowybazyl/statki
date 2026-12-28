// PRZEKROJE BUDYNKÓW dla wnętrz widocznych podczas druku (`src/game/cityBuilder/wnetrzaDruku.js`). Z siatki każdego modelu tn-1 liczy,
// gdzie na danej wysokości jest wnętrze: przecięcie z płaszczyzną → siatka 0,25 m → zalanie z zewnątrz; dziedziniec odpada, bo nie ma
// nad sobą dachu. Zapisuje obrys jako trapezy i skrzydła (największe prostokąty) do `dema/budynki-miasta/tn2/wnetrza.json`.
//   node scripts/budowa-wnetrza.mjs [--tylko tn-kw,tn-pz] [--watki 6] [--rysuj <katalog>]
// Uruchomić po dodaniu albo zmianie modelu. Model z prawdziwym wnętrzem (pole `wnetrze` raportu, galerie) jest pomijany.
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const KAT = 'dema/budynki-miasta/tn2', PLIK = `${KAT}/wnetrza.json`, KROK = 0.25;
/** Bez wnętrza z tego skryptu: galerie (własne pasaże), budowle osobne (parki, turbiny, hale z własnym modelem środka). */
const POMIJANE = /^tn-(hg|bo)-/;
const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];

if (isMainThread) {
  const nazwy = readdirSync(KAT).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).filter((n) => !POMIJANE.test(n) && (!args.tylko || args.tylko.split(',').some((t) => n.startsWith(t))));
  const praca = [];
  for (const n of nazwy) { const r = JSON.parse(readFileSync(`${KAT}/${n}.json`, 'utf8')); if (!r.wnetrze) praca.push(n); }
  const licznik = new Int32Array(new SharedArrayBuffer(4)), wyn = args.tylko && existsSync(PLIK) ? JSON.parse(readFileSync(PLIK, 'utf8')).modele : {}, t0 = Date.now();
  await Promise.all(Array.from({ length: +(args.watki || 6) }, () => new Promise((ok) => new Worker(new URL(import.meta.url), { workerData: { praca, licznik, rysuj: args.rysuj } })
    .on('message', ({ n, m, blad }) => { if (blad) console.log(`${n}: ${blad}`); else wyn[n] = m; }).on('exit', ok).on('error', (e) => console.log(e)))));
  const modele = Object.fromEntries(Object.entries(wyn).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(PLIK, JSON.stringify({ opis: 'scripts/budowa-wnetrza.mjs; liczby w decymetrach', modele }));
  console.log(`${Object.keys(modele).length} modeli, ${praca.length} policzonych w ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(readFileSync(PLIK).length / 1024).toFixed(0)} KB, z wnętrzem własnym: ${nazwy.length - praca.length}`);
  process.exit(0);
}

globalThis.self ??= globalThis; globalThis.ProgressEvent ??= class { constructor(t, o) { Object.assign(this, o); } };
globalThis.Request = class { constructor(u) { this.url = String(u); } };
globalThis.fetch = async (r) => new Response(readFileSync((r.url ?? r).replace(/^\//, '')));
const { wczytajBudowleTn } = await import('../dema/budowa-miasta/budowleTn.js');
const { praca, licznik, rysuj } = workerData;
for (;;) {
  const i = Atomics.add(licznik, 0, 1);
  if (i >= praca.length) break;
  const n = praca[i];
  try { const w = await wczytajBudowleTn(n, { katalog: KAT }); parentPort.postMessage({ n, m: przekroje(w.lod0.geo, w.raport, n) }); } catch (e) { parentPort.postMessage({ n, blad: String(e?.stack || e).slice(0, 400) }); }
}

function przekroje(geo, raport, nazwa) {
  const P = geo.attributes.position.array, I = geo.index.array, [x0, y0] = raport.zakres.min, [x1, y1] = raport.zakres.max;
  const W = Math.ceil((x1 - x0) / KROK) + 4, H = Math.ceil((y1 - y0) / KROK) + 4, X0 = x0 - 2 * KROK, Y0 = y0 - 2 * KROK;
  // najwyższy punkt nad komórką: dziedziniec ma tylko grunt, uskok wieży — dach podium
  const gora = new Float32Array(W * H).fill(-1);
  const v = (t, k) => { const o = I[t + k] * 3; return [P[o], P[o + 1], P[o + 2]]; };
  for (let t = 0; t < I.length; t += 3) {
    const a = v(t, 0), b = v(t, 1), c = v(t, 2), det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(det) < 1e-6) continue;
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0], c[0]) - X0) / KROK)), i1 = Math.min(W - 1, Math.ceil((Math.max(a[0], b[0], c[0]) - X0) / KROK));
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1], c[1]) - Y0) / KROK)), j1 = Math.min(H - 1, Math.ceil((Math.max(a[1], b[1], c[1]) - Y0) / KROK));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = X0 + (i + 0.5) * KROK - a[0], y = Y0 + (j + 0.5) * KROK - a[1], q = (x * (c[1] - a[1]) - y * (c[0] - a[0])) / det, r = (y * (b[0] - a[0]) - x * (b[1] - a[1])) / det;
      if (q < -1e-4 || r < -1e-4 || q + r > 1.0002) continue;
      const z = a[2] + q * (b[2] - a[2]) + r * (c[2] - a[2]);
      if (z > gora[j * W + i]) gora[j * W + i] = z;
    }
  }
  const wys = raport.wysokoscBezPary ?? raport.wysokosc, h0 = raport.h0 || Math.min(4.5, wys / 2), hp = raport.hp || 3.3, hala = (raport.kondygnacje || 1) <= 1 && wys > 9;
  const poziomy = [];
  if (hala) for (let z = 1.6; z < wys - 1; z += Math.max(3, wys / 12)) poziomy.push(z); else { poziomy.push(Math.min(h0 * 0.5, 2)); for (let z = h0 + hp * 0.55; z < wys - 0.8; z += hp) poziomy.push(z); }
  const grupy = [];
  const mur = new Uint8Array(W * H), poza = new Uint8Array(W * H), stos = new Int32Array(W * H);
  for (const z of poziomy) {
    mur.fill(0); poza.fill(0);
    for (let t = 0; t < I.length; t += 3) {
      const a = v(t, 0), b = v(t, 1), c = v(t, 2);
      if (Math.min(a[2], b[2], c[2]) > z || Math.max(a[2], b[2], c[2]) < z) continue;
      const q = [];
      for (const [p, r] of [[a, b], [b, c], [c, a]]) if ((p[2] > z) !== (r[2] > z)) { const f = (z - p[2]) / (r[2] - p[2]); q.push([p[0] + f * (r[0] - p[0]), p[1] + f * (r[1] - p[1])]); }
      if (q.length < 2) continue;
      const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), n = Math.max(1, Math.ceil(L / (KROK * 0.45)));
      for (let k = 0; k <= n; k++) { const i = Math.floor((q[0][0] + (q[1][0] - q[0][0]) * k / n - X0) / KROK), j = Math.floor((q[0][1] + (q[1][1] - q[0][1]) * k / n - Y0) / KROK); if (i >= 0 && j >= 0 && i < W && j < H) mur[j * W + i] = 1; }
    }
    let ile = 0;
    const wejdz = (k) => { if (!poza[k] && !mur[k]) { poza[k] = 1; stos[ile++] = k; } };
    wejdz(0);
    while (ile) { const k = stos[--ile], i = k % W, j = (k - i) / W; if (i > 0) wejdz(k - 1); if (i < W - 1) wejdz(k + 1); if (j > 0) wejdz(k - W); if (j < H - 1) wejdz(k + W); }
    // dziedziniec i taras niższej części: zamknięte ścianami, ale bez dachu nad głową
    for (let k = 0; k < poza.length; k++) if (gora[k] < z + 0.4) poza[k] = 1;
    const srodek = new Uint8Array(W * H);
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (!poza[k] && !poza[k - 1] && !poza[k + 1] && !poza[k - W] && !poza[k + W]) srodek[k] = 1; }
    // bez ząbków od balkonów i pilastrów węższych niż ~1,9 m: w pokoju ich nie widać, a każdy to osobny pas stropu
    const R = otworz(srodek, W, H, 4);
    let pole = 0;
    for (const q of R) pole += q;
    if (pole * KROK * KROK < 12) continue;
    const o = grupy[grupy.length - 1];
    let rozne = Infinity;
    if (o) { rozne = 0; for (let k = 0; k < R.length; k++) rozne += R[k] ^ o.R[k]; }
    if (o && rozne < 0.02 * o.pole) o.z1 = z; else grupy.push({ z0: z, z1: z, R, pole });
  }
  const dm = (q) => Math.round(q * 10);
  if (rysuj) { mkdirSync(rysuj, { recursive: true }); for (const [g, G] of grupy.entries()) writeFileSync(`${rysuj}/${nazwa}-${g}-${G.z0.toFixed(0)}.pgm`, Buffer.concat([Buffer.from(`P5 ${W} ${H} 255\n`), Buffer.from(G.R.map((q) => q * 200 + 30))])); }
  return { h: dm(wys), h0: dm(h0), hp: dm(hp), ...(hala ? { hala: 1 } : {}), pietra: grupy.map((G) => ({ od: dm(G.z0), do: dm(G.z1), obrys: trapezy(G.R, W, H, X0, Y0).map((t) => t.map(dm)), dach: dm(dachNad(G.R, gora, W, 0, W, 0, H)),
    skrzydla: skrzydla(G.R, W, H).map(([a, b, c, d]) => [X0 + a * KROK, X0 + b * KROK, Y0 + c * KROK, Y0 + d * KROK, dachNad(G.R, gora, W, a, b, c, d)].map(dm)) })) };
}

/** Wysokość dachu nad kawałkiem rzutu: dziesiąty centyl najwyższych punktów, więc bez masztów, nadbudówek i attyki. */
function dachNad(R, gora, W, i0, i1, j0, j1) {
  const g = [];
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (R[j * W + i]) g.push(gora[j * W + i]);
  g.sort((a, b) => a - b);
  return g[Math.floor(g.length * 0.1)];
}

/** Otwarcie kwadratem o połówce `r` komórek (zwężenie i rozszerzenie), osiami. */
function otworz(R, W, H, r) {
  const os = (A, n, m, krok, skok, zwez) => {
    const B = new Uint8Array(A.length);
    for (let q = 0; q < m; q++) {
      let suma = 0;
      const w = (i) => (i >= 0 && i < n ? A[q * skok + i * krok] : 0);
      for (let i = -r; i < r; i++) suma += w(i);
      for (let i = 0; i < n; i++) { suma += w(i + r); B[q * skok + i * krok] = zwez ? (suma === 2 * r + 1 ? 1 : 0) : suma > 0 ? 1 : 0; suma -= w(i - r); }
    }
    return B;
  };
  let A = os(R, W, H, 1, W, true); A = os(A, H, W, W, 1, true); A = os(A, W, H, 1, W, false); return os(A, H, W, W, 1, false);
}

/** Obrys → trapezy [y0, y1, xa0, xb0, xa1, xb1]: pasy wzdłuż y, których końce biegną prosto (zaokrąglone naroża — kilka krótkich pasów). */
function trapezy(R, W, H, X0, Y0) {
  const wiersz = (j) => { const w = []; for (let i = 0, a = -1; i <= W; i++) { const q = i < W && R[j * W + i]; if (q && a < 0) a = i; if (!q && a >= 0) { if (i - a >= 3) w.push([a, i]); a = -1; } } return w; };
  const out = [];
  let otwarte = [];
  const zamknij = (o) => { if (o.j1 - o.j0 >= 2 || o.b[0] - o.a[0] > 8) out.push([Y0 + o.j0 * KROK, Y0 + o.j1 * KROK, X0 + o.a[0] * KROK, X0 + o.b[0] * KROK, X0 + o.a[o.a.length - 1] * KROK, X0 + o.b[o.b.length - 1] * KROK]); };
  /** Czy końce pasa z nowym wierszem dalej leżą na prostej (do 1 komórki). */
  const prosto = (T) => { const n = T.length - 1; for (let k = 1; k < n; k++) if (Math.abs(T[0] + (T[n] - T[0]) * k / n - T[k]) > 1.01) return false; return true; };
  for (let j = 0; j <= H; j++) {
    const w = j < H ? wiersz(j) : [], nowe = [];
    for (const [a, b] of w) {
      const o = otwarte.find((q) => !q.zajety && Math.abs(q.a[q.a.length - 1] - a) < 8 && Math.abs(q.b[q.b.length - 1] - b) < 8);
      if (o && prosto([...o.a, a]) && prosto([...o.b, b])) { o.zajety = true; o.a.push(a); o.b.push(b); o.j1 = j + 1; nowe.push(o); } else nowe.push({ j0: j, j1: j + 1, a: [a], b: [b] });
    }
    for (const o of otwarte) if (!o.zajety) zamknij(o);
    otwarte = nowe; for (const o of otwarte) o.zajety = false;
  }
  return out;
}

/** Skrzydła: kolejne największe prostokąty wpisane w obrys (dom pierzejowy: jedno, kwartał: cztery wokół dziedzińca) [i0, i1, j0, j1]. */
function skrzydla(R, W, H) {
  const Q = Uint8Array.from(R), out = [], wys = new Int32Array(W + 1), stos = new Int32Array(W + 1);
  let calosc = 0; for (const q of R) calosc += q;
  for (let n = 0; n < 9; n++) {
    let naj = 0, best = null;
    wys.fill(0);
    for (let j = 0; j < H; j++) {
      let s = 0;
      for (let i = 0; i <= W; i++) {
        if (i < W) wys[i] = Q[j * W + i] ? wys[i] + 1 : 0;
        const h = i < W ? wys[i] : 0;
        while (s && wys[stos[s - 1]] >= h) { const g = wys[stos[--s]], a = s ? stos[s - 1] + 1 : 0, p = g * (i - a); if (p > naj && g >= 12 && i - a >= 12) { naj = p; best = [a, i, j + 1 - g, j + 1]; } if (!g) break; }
        stos[s++] = i;
      }
    }
    if (!best || naj < 0.03 * calosc) break;
    out.push(best);
    for (let j = best[2]; j < best[3]; j++) for (let i = best[0]; i < best[1]; i++) Q[j * W + i] = 0;
  }
  return out;
}
