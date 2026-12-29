// Cienie Słońca na ringu 21 bez karty: prawdziwe miasto (plan, domy TN2, duże budynki z Blendera), renderer three na atrapie
// urządzenia z licznikiem pipeline'ów i kierunek Słońca z gry.
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { describePlanet } from '../../src/3d/planetGen/planetGenSpec.js';
import { wczytajModele } from '../../src/3d/haloRing/terraNova/modele.js';
import { wczytajDzielnice21 } from '../../src/3d/ringStocznia/daneDzielnic21.js';
import { wczytajPrzesla21 } from '../../src/3d/ringStocznia/przesla21.js';
import { przesuniecieSwiatla } from '../../src/data/kierunekSwiatlaSlonca.js';
import { rozwiniecie21 } from '../../src/game/ringStocznia/dzielnice21.js';
import { ukladStoczni } from '../../src/game/ringStocznia/ukladStoczni.js';
import { ustawPrzerwe21 } from '../../src/game/tor21/przerwa21.js';
import { zbudujUklad } from '../../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../../src/gra/stocznia/stanStoczni.js';
import { atrapaGpu } from './atrapaGpu.mjs';

const plik = (sciezka) => readFileSync(new URL('../../assets/' + sciezka, import.meta.url));
const glb = (nazwa) => { const b = plik(nazwa + '.glb'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

/** Ring nad Planetą 21: układ, orbita i kierunek do Słońca nad miejscem o łuku `s` (jednostkowy, osie sceny). */
export function ring() {
  const mapa = zbudujUklad(undefined, { orbity: 10 });
  dodajPlanete(mapa, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
  const uklad = ukladStoczni(wejscieStoczni(mapa, [], 'C')), orbita = uklad.droga.orbita, u = rozwiniecie21(orbita), c = uklad.srodekRingu;
  const slonce = (s) => {
    const k = orbita.kat - s / orbita.r, v = przesuniecieSwiatla(mapa.SUN.x - c.x - orbita.r * Math.cos(k), -mapa.SUN.y - c.y - orbita.r * Math.sin(k)), l = Math.hypot(...v);
    return { x: v[0] / l, y: v[1] / l, z: v[2] / l };
  };
  return { mapa, uklad, orbita, u, slonce };
}
/** Same dane miasta: działki planu i wypiek domów (bez modeli z Blendera). */
export async function daneMiasta() {
  const stary = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(readFileSync(url));
  try { const [dz, tn2] = await Promise.all([wczytajDzielnice21(new Uint8Array(plik('terra-nova/miasto-21.bin'))), wczytajModele()]); return { domy: dz.domy, plan: dz.mapa, tn2 }; } finally { globalThis.fetch = stary; }
}
/** Całe miasto gry z siatkami (jak w `ring21Lod.test.mjs`). `przerwa` — z wyciętym odcinkiem na tor. */
export async function miastoGry(R, przerwa = false) {
  const stary = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(readFileSync(url));
  ustawPrzerwe21(R.orbita, przerwa || null);
  try {
    return await wczytajPrzesla21(R.uklad, uniform(new T.Vector3(0, 0, 1)), glb('terra-nova/orbita-21'), glb('terra-nova/frachtowiec-m03/M03-pokaz'), (p, l) => glb('ships3d/' + p + '_lod' + l));
  } finally { globalThis.fetch = stary; }
}
/** Renderer na atrapie karty; `potoki` — nazwy tworzonych pipeline'ów, `kody` — moduły WGSL. */
export async function rendererAtrapy() {
  const A = atrapaGpu({ szer: 64, wys: 64 }), potoki = [], kody = [];
  A.device.limits.maxComputeWorkgroupsPerDimension = 65535;
  for (const n of ['createComputePipeline', 'createRenderPipeline', 'createComputePipelineAsync', 'createRenderPipelineAsync']) { const f = A.device[n]; A.device[n] = (d) => { potoki.push(`${n} ${d.label}`); return f(d); }; }
  const modul = A.device.createShaderModule;
  A.device.createShaderModule = (d) => { kody.push(d.code); return modul(d); };
  const renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
  await renderer.init();
  return { A, renderer, potoki, kody };
}

// ── KERNELE I ODCZYT W NODE ─────────────────────────────────────────────────────────────────────────────────────────────
import { OKNA } from '../../src/game/slonce/oknaMapy.js';
import { MAPA_SLONCA } from '../../src/3d/slonce/mapaSlonca.js';
import { srodowisko, tlumacz } from './wgslNaJs.mjs';
import { zmienneWMain } from './wgslZmienne.mjs';

/** Prawdziwy WGSL kernela jako funkcja (nr wątku). Atomy i tekstury warstwowe przepisane na to, co zna `wgslNaJs`: wątki idą po kolei. */
export function kernelJs(renderer, kernel, lustra) {
  const { kod, O } = srodowisko(renderer, kernel, lustra), stale = [];
  const wgsl = zmienneWMain(kod).replace(/atomic<u32>/g, 'u32')
    .replace(/let (\w+) = atomicAdd\( &(\w+)\.value\[ 0u \], 1u \);/g, (_, n, b) => { stale.push(n); return `${n} = ${b}.value[ 0u ]; ${b}.value[ 0u ] = ${b}.value[ 0u ] + 1u;`; })
    .replace(/let (\w+) = atomicLoad\( &([^;]+) \);/g, (_, n, b) => { stale.push(n); return `${n} = ${b};`; }).replace(/atomicStore\( &([^,]+), ([^;]+) \);/g, '$1 = $2;')
    .replace(/textureStore\( (\w+), (\w+), ([\w.]+), (\w+) \);/g, 'textureStore( $1, vec3<u32>( $2, u32( $3 ) ), $4 );');
  const f = tlumacz(wgsl.replace(/(fn main[\s\S]*?\{)/, (_, m) => m + '\n' + stale.map((n) => `\tvar ${n} : u32;`).join('\n') + '\n'));
  return (nr) => f(nr, O);
}
/** Tekstura warstwowa rgba8: zapis z zaokrągleniem jak na karcie, odczyt teksla, którego nikt nie zapisał, jest błędem. */
export function teksturaWarstwowa(N, warstw) {
  const T = Array.from({ length: warstw }, () => new Float32Array(4 * N * N).fill(NaN)), mod = (a) => ((a % N) + N) % N;
  const load = (x, y, l) => {
    const o = 4 * (mod(y) * N + mod(x)), t = T[l];
    if (Number.isNaN(t[o])) throw new Error(`odczyt teksla spoza policzonego okna: ${x}, ${y}, warstwa ${l}`);
    return [t[o], t[o + 1], t[o + 2], t[o + 3]];
  };
  return {
    load,
    /** Kwadrat teksli wraca do stanu „niezapisane”. */
    zapomnij(x, y, l, n) { for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = 4 * (mod(y + j) * N + mod(x + i)); T[l].fill(NaN, o, o + 4); } },
    store([x, y, l], v) { T[l].set(v.map((q) => Math.round(Math.min(1, Math.max(0, q)) * 255) / 255), 4 * (y * N + x)); },
    sample(u, v, l) {
      const x = u * N - .5, y = v * N - .5, i = Math.floor(x), j = Math.floor(y), c = [0, 0, 0, 0];
      for (let b = 0; b < 4; b++) { const q = (b & 1 ? x - i : 1 - x + i) * (b & 2 ? y - j : 1 - y + j); if (q > 1e-6) load(i + (b & 1), j + (b >> 1), l).forEach((w, k) => { c[k] += q * w; }); }
      return c;
    }
  };
}
/**
 * Mapa Słońca `M` policzona na procesorze prawdziwym WGSL: `kawalek` robi to, co karta w jednej klatce, dla paska wierszy (os 1) i
 * kolumn (os 0). `trojkaty(ile)` — trójkąty ostatniej listy względem oka. Okna muszą być założone (`M.zbierz` na atrapie).
 */
export function mapaNaProcesorze(renderer, M, trojkaty) {
  const { BOK: N, PAS, MARGINES: Mg, POZIOMY, WARSTW } = OKNA, WIERSZY = PAS + 2 * Mg, { NAD, PONAD, DRUGA, DALEKO } = MAPA_SLONCA;
  const powierzchnie = teksturaWarstwowa(N, WARSTW), widocznosc = teksturaWarstwowa(N, WARSTW), lustra = new Map([[M.tekstury.powierzchnie, powierzchnie], [M.tekstury.widocznosc, widocznosc]]);
  const { D, cele, rysunki } = M.robocze, G = D.grunt.value.array, cel = {}, funkcje = new Map();
  for (const C of Object.values(cele)) for (const c of C) { const l = { load: (x, y) => cel[c.texture.id].load(x, y) }; lustra.set(c.texture, l); }
  const f = (k) => funkcje.get(k) ?? funkcje.set(k, kernelJs(renderer, k, lustra)).get(k);
  /** `z` — { l, os, a, b, dl }; `tylkoPowierzchnie` — bez promieni (rzadszy poziom, z którego czyta gęstszy). */
  function kawalek({ l, os = 1, a, b, dl }, tylkoPowierzchnie = false) {
    const okno = M.okna.stan[l].okno, e = POZIOMY[l], n = NAD[l], O = okno.osie, u = os ? 0 : 3, v = os ? 3 : 0, okoA = os ? okno.u : okno.v, okoB = os ? okno.v : okno.u, szer = (dl + 2 * Mg) * n, wys = WIERSZY * n;
    M.policz(renderer, { okno, poziom: l, warstwa: okno.warstwa, os, a, b, dl });
    const W = { A: O.slice(u, u + 3), B: O.slice(v, v + 3), L: O.slice(6), a0: (a - Mg) * e - okoA, a1: (a + dl + Mg) * e - okoA, b0: (b - Mg) * e - okoB, b1: (b + PAS + Mg) * e - okoB };
    const K = M.kernele, { wstep, polcien, wypiek } = K.poziomy[l], ile = dl * PAS;
    for (let i = 0; i < (dl + 2 * Mg) * WIERSZY; i++) f(K.grunt)(i);
    rysunek(trojkaty(rysunki.geometria.instanceCount), W, { s: n, szer, wys, odbij: !os, grunt: (i, j) => G[i * WIERSZY + j], ponad: PONAD, druga: DRUGA, daleko: DALEKO })
      .forEach((r, k) => { cel[cele[n][k].texture.id] = { load: (x, y) => x < szer ? r.load(x, y) : [0, 0, 0, 1] }; });   // reszta celu jest wyczyszczona
    D.wartosci.value.array.fill(0); D.licznik.value.array[0] = 0;
    if (!tylkoPowierzchnie) {
      for (let i = 0; i < ile; i++) f(wstep)(i);
      // tyle grup, ile karta weźmie z rozkazu pośredniego
      f(K.policz)(0);
      if (D.args.array[0] !== Math.ceil(D.ile.value.array[0] / 64)) throw new Error(`rozkaz półcienia: ${D.args.array[0]} grup na ${D.ile.value.array[0]} pozycji listy`);
      for (let i = 0; i < 64 * D.args.array[0]; i++) f(polcien)(i);
    }
    for (let i = 0; i < ile; i++) f(wypiek)(i);
    return { okno, W, grunt: G, lista: D.ile.value.array[0] / (3 * ile) };
  }
  /** Rzadsze poziomy pod kwadratem teksli (u, v) + bok poziomu `l`: tyle, ile sięgają promienie. */
  function podKawalek(l, u, v, szer, wys = PAS) {
    for (let p = POZIOMY.length - 1; p > l; p--) {
      const s = M.okna.siega[l][p], R = M.okna.stan[p].okno, o = M.okna.stan[l].okno, e = POZIOMY[l], m = POZIOMY[p];
      if (!(s > 0)) continue;
      // miejsce względem oka; osie epok różnią się najwyżej o ułamek stopnia, stąd stały zapas
      const z = s + 80, u0 = Math.floor((u * e - o.u + R.u - z) / m / PAS) * PAS, u1 = Math.ceil(((u + szer) * e - o.u + R.u + z) / m / PAS) * PAS, v1 = ((v + wys) * e - o.v + R.v + z) / m;
      for (let q = Math.floor((v * e - o.v + R.v - z) / m / PAS) * PAS; q < v1; q += PAS) kawalek({ l: p, a: u0, b: q, dl: u1 - u0 }, true);
    }
  }
  return { kawalek, podKawalek, powierzchnie, widocznosc, lustra, kernel: f };
}
/** Trójkąty egzemplarzy z ostatniej listy względem oka (lustro `rzucajacy21.punkt`): po 9 liczb. */
export function trojkaty(R, egzemplarzy) {
  const { domy, duze } = R.biblioteka, T = R.pary.array, K = R.rek.array, w = [];
  for (let q = 0; q < egzemplarzy; q++) {
    const x = T[2 * q], i = T[2 * q + 1], b = x >>> 31 ? duze.array : domy.array, od0 = x & 0xffffff, ile = 3 * (((x >>> 24) & 31) + 1), z = 8 * i, S = R.start[(x >>> 29) & 3];
    const sx = Math.floor(K[z + 3]) / 1000, sy = (K[z + 3] % 1) * 4, [qx, qy, qz, qw] = K.subarray(z + 4, z + 8);
    for (let v = 0; v < ile; v++) {
      const o = 4 * (od0 + v), X = b[o] * sx, Y = b[o + 1] * sy, Z = b[o + 2], tx = 2 * (qy * Z - qz * Y), ty = 2 * (qz * X - qx * Z), tz = 2 * (qx * Y - qy * X);
      w.push(K[z] + S.x + X + qw * tx + qy * tz - qz * ty, K[z + 1] + S.y + Y + qw * ty + qz * tx - qx * tz, K[z + 2] + S.z + Z + qw * tz + qx * ty - qy * tx);
    }
  }
  return Float64Array.from(w);
}
/** Rysunek od strony Słońca: cele robocze dla kawałka `W` (`wycinek` mapy), W1 — najbliższa powierzchnia, W2 — następna zwrócona do
 *  Słońca. `grunt(kolumna, wiersz)` — położenie gruntu w tekselu. Zwraca { load } w układzie pikseli karty (wiersz odbity jak w passie). */
export function rysunek(tr, W, { s, szer, wys, odbij, grunt, ponad, druga, daleko }) {
  const d = (v, i, A) => v[i] * A[0] + v[i + 1] * A[1] + v[i + 2] * A[2], cele = [new Float32Array(szer * wys), new Float32Array(szer * wys)], kx = szer / (W.a1 - W.a0), ky = wys / (W.b1 - W.b0);
  for (let nr = 0; nr < 2; nr++) for (let i = 0; i < tr.length; i += 9) {
    const P = [0, 3, 6].map((k) => [(d(tr, i + k, W.A) - W.a0) * kx, (d(tr, i + k, W.B) - W.b0) * ky, d(tr, i + k, W.L)]);
    const pole = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
    // przód trójkąta: normalna ku Słońcu; osie (U, V, −L) są prawoskrętne, a kolumny (V, U, L) lewoskrętnie zamienione
    if (Math.abs(pole) < 1e-12 || (nr && (odbij ? pole < 0 : pole > 0))) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(P[0][0], P[1][0], P[2][0]) - .5)), x1 = Math.min(szer - 1, Math.floor(Math.max(P[0][0], P[1][0], P[2][0]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(P[0][1], P[1][1], P[2][1]) - .5)), y1 = Math.min(wys - 1, Math.floor(Math.max(P[0][1], P[1][1], P[2][1]) - .5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5, a = ((P[1][0] - px) * (P[2][1] - py) - (P[2][0] - px) * (P[1][1] - py)) / pole, b = ((P[2][0] - px) * (P[0][1] - py) - (P[0][0] - px) * (P[2][1] - py)) / pole, c = 1 - a - b;
      if (a < 0 || b < 0 || c < 0) continue;
      const w = a * P[0][2] + b * P[1][2] + c * P[2][2] + daleko, o = y * szer + x;
      if (w - daleko - grunt(Math.floor(x / s), Math.floor(y / s)) > ponad || (nr && w + druga > cele[0][o]) || w <= cele[nr][o]) continue;
      cele[nr][o] = w;
    }
  }
  return cele.map((c) => ({ load: (x, y) => [c[(odbij ? wys - 1 - y : y) * szer + x], 0, 0, 1] }));
}
/** Najprostszy wzorzec: czy promień z punktu `o` w kierunku `v` trafia w trójkąt. Trójkąty w kratkach płaszczyzny prostopadłej do L. */
export function promienie(tr, U, V, bok = 12) {
  const K = new Map(), rz = (i, A) => tr[i] * A[0] + tr[i + 1] * A[1] + tr[i + 2] * A[2];
  for (let i = 0; i < tr.length; i += 9) {
    const u = [rz(i, U), rz(i + 3, U), rz(i + 6, U)], v = [rz(i, V), rz(i + 3, V), rz(i + 6, V)];
    for (let y = Math.floor(Math.min(...v) / bok); y * bok <= Math.max(...v); y++) for (let x = Math.floor(Math.min(...u) / bok); x * bok <= Math.max(...u); x++) { const k = x * 65536 + y; let l = K.get(k); if (!l) K.set(k, l = []); l.push(i); }
  }
  const trafia = (i, o, v) => {
    const ax = tr[i + 3] - tr[i], ay = tr[i + 4] - tr[i + 1], az = tr[i + 5] - tr[i + 2], bx = tr[i + 6] - tr[i], by = tr[i + 7] - tr[i + 1], bz = tr[i + 8] - tr[i + 2];
    const px = v[1] * bz - v[2] * by, py = v[2] * bx - v[0] * bz, pz = v[0] * by - v[1] * bx, det = ax * px + ay * py + az * pz;
    if (Math.abs(det) < 1e-9) return false;
    const sx = o[0] - tr[i], sy = o[1] - tr[i + 1], sz = o[2] - tr[i + 2], a = (sx * px + sy * py + sz * pz) / det;
    if (a < 0 || a > 1) return false;
    const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, b = (v[0] * qx + v[1] * qy + v[2] * qz) / det;
    return b >= 0 && a + b <= 1 && (bx * qx + by * qy + bz * qz) / det > 1e-3;
  };
  /** Zasłonięty na odcinku `zasieg` [m]? Promień idzie prawie wzdłuż L, więc przechodzi przez kilka kratek. */
  return (o, v, zasieg) => {
    const u0 = o[0] * U[0] + o[1] * U[1] + o[2] * U[2], v0 = o[0] * V[0] + o[1] * V[1] + o[2] * V[2], du = (v[0] * U[0] + v[1] * U[1] + v[2] * U[2]) * zasieg, dv = (v[0] * V[0] + v[1] * V[1] + v[2] * V[2]) * zasieg;
    const krokow = Math.ceil(Math.max(Math.abs(du), Math.abs(dv)) / (bok * .25)) + 1;
    let bylo = NaN;
    for (let q = 0; q <= krokow; q++) {
      const k = Math.floor((u0 + du * q / krokow) / bok) * 65536 + Math.floor((v0 + dv * q / krokow) / bok);
      if (k === bylo) continue;
      bylo = k;
      const l = K.get(k);
      if (l) for (const i of l) if (trafia(i, o, v)) return true;
    }
    return false;
  };
}
