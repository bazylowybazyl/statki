// Część strony narzędzia `ring21-odbicia.mjs` (gra importuje ją przez Vite): liczniki pracy okna odbić, lot kamery wzdłuż
// ringu i odczyt teksli świateł odbitych z karty małym kernelem do bufora.
import { StorageBufferAttribute } from 'three/webgpu';
import { Fn, instanceIndex, select, storage, texture, texture3D, vec2, vec3 } from 'three/tsl';
import { PLAN_TN } from '../../src/game/ringStocznia/dzielnice21.js';
import { G } from '../../src/game/ringStocznia/odbiciaPlanu21.js';
import { GI } from '../../src/3d/ringStocznia/odbiciaRingu.js';

const H = window.__gra, Core3D = H.wnetrze.Core3D, O = H.stocznia.miasto().odbicia, kam = H.wnetrze.kam;
const klatka = () => new Promise((ok) => requestAnimationFrame(ok));

/** Od importu tego modułu: pipeline'y compute, rozkazy i kolumny okna, czas procesora (krok okna i podanie oka). */
export const licznik = { potoki: 0, rozkazy: 0, kolumny: 0, klatki: 0, ms: 0 };
/** Czas karty rozkazów każdego kernela [ms], osobno: różnica `gpuComputeMs` tonie w szumie innych efektów i cudzej pracy na karcie. */
const rozkazy = { stala: [], grunt: [], okno: [] };
{
  const urzadzenie = Core3D.renderer.backend.device, utworz = urzadzenie.createComputePipeline.bind(urzadzenie);
  urzadzenie.createComputePipeline = (d) => { licznik.potoki++; return utworz(d); };
  const krokOkna = O.okno.krok, { update } = O.krok, { ustawOko } = O;
  O.okno.krok = (...a) => { const n = krokOkna(...a); licznik.kolumny += n; if (n) licznik.rozkazy++; return n; };
  O.krok.update = (c) => { const t = performance.now(); update(c); licznik.ms += performance.now() - t; licznik.klatki++; };
  O.ustawOko = (...a) => { const t = performance.now(); ustawOko(...a); licznik.ms += performance.now() - t; };
  const { renderer } = Core3D, { compute } = renderer, wynik = Core3D._handleGpuTimestamp, nasze = new Map();
  renderer.compute = function (k, ...a) { compute.call(this, k, ...a); for (const n in rozkazy) if (k === O.kernele[n].kroki && this.backend.trackTimestamp) nasze.set(this.backend.getTimestampUID(k), rozkazy[n]); };
  Core3D._handleGpuTimestamp = function (typ, ms) {
    const czasy = typ === 'compute' ? this.renderer.backend.timestampQueryPool.compute?.timestamps : null;
    if (czasy) for (const [uid, cel] of nasze) if (czasy.has(uid)) { cel.push(czasy.get(uid)); nasze.delete(uid); }
    return wynik.call(this, typ, ms);
  };
}
export const zeruj = () => { for (const k of Object.keys(licznik)) if (k !== 'potoki') licznik[k] = 0; };

/** Średni czas karty na klatkę [ms] (rysunek i compute) przez `sekund`; `przesun(t)` — ruch kamery. */
export async function pomiar(sekund, przesun = null) {
  zeruj(); rozkazy.okno.length = 0;
  const t0 = performance.now(), probki = { rysunek: [], compute: [] };
  let a = Core3D.gpuFrameSamples, b = Core3D.gpuComputeSamples, moc = 1, klatek = 0;
  for (;;) {
    const t = (performance.now() - t0) / 1000;
    if (t > sekund) break;
    przesun?.(t);
    await klatka();
    klatek++;
    moc = Math.min(moc, O.okno.moc);
    if (t < .6) { a = Core3D.gpuFrameSamples; b = Core3D.gpuComputeSamples; continue; }   // wyniki sprzed zmiany
    if (Core3D.gpuFrameSamples !== a) { a = Core3D.gpuFrameSamples; probki.rysunek.push(Core3D.gpuFrameMs); }
    if (Core3D.gpuComputeSamples !== b) { b = Core3D.gpuComputeSamples; probki.compute.push(Core3D.gpuComputeMs); }
  }
  const L = { ...licznik };
  if (przesun) for (let k = 0; k < 90; k++) await klatka();   // spóźnione znaczniki ostatnich rozkazów
  const c = [...rozkazy.okno].sort((x, y) => x - y), kw = (q) => c.length ? +c[Math.floor(q * (c.length - 1))].toFixed(4) : null;
  const sr = (x) => x.length ? +(x.reduce((p, q) => p + q, 0) / x.length).toFixed(4) : null;
  return { rysunek: sr(probki.rysunek), compute: sr(probki.compute), probki: probki.rysunek.map((x) => +x.toFixed(3)), probkiCompute: probki.compute.map((x) => +x.toFixed(4)), fps: Math.round(klatek / sekund), rozkazy: L.rozkazy, kolumny: L.kolumny,
    rozkaz: [kw(.1), kw(.5), kw(.9)], oknoNaKlatke: +(kw(.5) * L.rozkazy / klatek).toFixed(4),
    procesorUs: +(1000 * L.ms / klatek).toFixed(1), mocMin: +moc.toFixed(3), zakres: [O.okno.e - O.okno.A, O.okno.B - O.okno.e] };
}
/** Czas karty z odbiciami i bez, na zmianę co kilkanaście klatek [ms]: mediana i kwartyle różnic w parze, mediany obu stanów
 *  i `dolnyPrzyrost`, różnica dolnych kwantyli. Gdy kartę dzieli drugi proces, główny pass dłuższy niż ok. 1 ms dostaje w części
 *  klatek skok o równe .25 ms, także bez odbić; mediana łapie wtedy skok, a dolny kwantyl samą pracę. */
export async function pary(n) {
  const probka = async (gi) => {
    GI.gi.value = gi;
    for (let k = 0; k < 9; k++) await klatka();   // wyniki sprzed zmiany
    const t = [];
    for (let k = 0, s = Core3D.gpuFrameSamples; k < 60 && t.length < 3; k++) { await klatka(); if (Core3D.gpuFrameSamples !== s) { s = Core3D.gpuFrameSamples; t.push(Core3D.gpuFrameMs); } }
    return Math.min(...t);
  };
  const w = [[], []];
  for (let k = 0; k < n; k++) for (const gi of k % 2 ? [1, 0] : [0, 1]) w[gi].push(await probka(gi));
  GI.gi.value = 1;
  const kw = (t, q) => +[...t].sort((a, b) => a - b)[Math.floor(q * (t.length - 1))].toFixed(3), d = w[1].map((x, k) => x - w[0][k]);
  const dolne = w.map((t) => kw(t, .05));
  return { przyrost: kw(d, .5), rozrzut: [kw(d, .25), kw(d, .75)], mediana: w.map((t) => kw(t, .5)), dolne, dolnyPrzyrost: +(dolne[1] - dolne[0]).toFixed(3) };
}
/** Lot kamery wzdłuż ringu z prędkością `v` [m/s]: przesunięcie wolnej kamery, okręt stoi. Kamera zostaje na końcu trasy. */
export function lot(v, sekund) {
  const c = H.stocznia.stan().srodekRingu, p = kam.cam.position, kat = Math.atan2(p.y - c.y, p.x - c.x), od = kam.przesCel.slice();
  const ds = Math.sin(kat), dc = -Math.cos(kat);
  return pomiar(sekund, (t) => H.kamera({ przes: [od[0] + ds * v * t, od[1] + dc * v * t, od[2]] }));
}
/** Czas karty wypieku ścian i gruntu [ms] bez czekania na resztę ładowania: `n` rozkazów rozłożonych po całym planie (te same
 *  wartości trafiają w te same teksele), średnia bez jednej dziesiątej najdłuższych razy liczba rozkazów. */
export async function wypiekKarty(n = 64) {
  const w = {};
  for (const [nazwa, wszystkich] of [['stala', G.NX / G.KOLUMN_WYPIEKU], ['grunt', G.MY / G.WIERSZY_GRUNTU]]) {
    const k = O.kernele[nazwa], c = rozkazy[nazwa];
    c.length = 0;
    for (let i = 0; i < n; i++) {
      O.U.od.value = Math.floor(i * wszystkich / n) * k.LINII;
      k.kroki.forEach((x, j) => { x.count = k.grupy[j][k.LINII]; });
      Core3D.renderer.compute(k.kroki);
      await klatka();
    }
    for (let i = 0; i < 90; i++) await klatka();
    const s = [...c].sort((x, y) => x - y).slice(0, Math.ceil(.9 * c.length));
    w[nazwa] = +(s.reduce((p, q) => p + q, 0) / s.length * wszystkich).toFixed(0);
  }
  return w;
}
export const przesuniecie = () => kam.przesCel.slice();
export const stanOkna = () => ({ A: O.okno.A, B: O.okno.B, e: O.okno.e, moc: +O.okno.moc.toFixed(3), resety: O.okno.resety, czasy: O.czasy, slonce: { ...H.wnetrze.okr3d.kierunekSlonca } });

/** Teksele `id` = [tekstura (0 stala, 1 okno, 2 grunt), x, y, warstwa]… → Float32Array rgba. */
async function czytaj(id) {
  const n = id.length / 4, wej = storage(new StorageBufferAttribute(id, 4), 'vec4', n), wyj = new StorageBufferAttribute(new Float32Array(4 * n), 4), cel = storage(wyj, 'vec4', n);
  const kernel = Fn(() => {
    const e = wej.element(instanceIndex).toVar(), c = e.yzw.add(.5).toVar(), z = (t, x, y, w) => texture3D(t, vec3(0)).sample(c.div(vec3(x, y, w))).level(0);
    const a = z(O.tekstury.stala, G.NX, G.NY, G.WARSTW + G.NOCY), b = z(O.tekstury.okno, G.OKNO, G.NY, G.WARSTW);
    cel.element(instanceIndex).assign(select(e.x.lessThan(.5), a, select(e.x.lessThan(1.5), b, texture(O.tekstury.grunt, vec2(0)).sample(c.xy.div(vec2(G.MX, G.MY))).level(0))));
  })().compute(n, [64]);
  Core3D.renderer.compute(kernel);
  const w = new Float32Array(await Core3D.renderer.getArrayBufferAsync(wyj));
  kernel.dispose();
  return w;
}
const mod = (a, b) => ((a % b) + b) % b;
/** Losowe teksele: po `n` z każdej tekstury, z okna tylko kolumny policzone. `id` niesie bezwzględny numer kolumny. */
export async function proba(n) {
  let z = 77; const los = (k) => Math.floor((z = (z * 16807) % 2147483647) / 2147483647 * k), { A, B } = O.okno, id = [];
  for (let q = 0; q < n; q++) id.push(0, los(G.NX), los(G.NY), los(G.WARSTW + G.NOCY), 1, A + los(B - A), los(G.NY), los(G.WARSTW), 2, los(G.MX), los(G.MY), 0);
  const wej = Float32Array.from(id, (x, k) => k % 4 === 1 && id[k - 1] === 1 ? mod(x, G.OKNO) : x);
  return { id, teksele: [...await czytaj(wej)], ...stanOkna() };
}
/** Cztery mapy 480 × 270 wokół oka z góry (teksel gruntu 9 m co 2): niebo gruntu, odbicie Słońca w górę, niebo i noc ścian 1 m nad ulicą. */
export async function mapy() {
  const st = H.stocznia.stan(), c = st.srodekRingu, p = kam.cam.position, bok = Math.hypot(p.x - c.x, p.y - c.y) - st.orbita.r;
  const X = 480, Y = 270, s0 = mod(O.okno.e, G.NX), t0 = Math.round((PLAN_TN.brzeg - bok) / G.T), id = new Float32Array(16 * X * Y);
  for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
    const i = mod(s0 + x - X / 2, G.NX), j = Math.min(G.NY - 1, Math.max(0, t0 + y - Math.floor(Y / 2))), kol = mod(O.okno.e + x - X / 2, G.OKNO), k = y * X + x;
    id.set([2, 2 * i, 2 * j, 0], 4 * k); id.set([1, kol, j, 0], 4 * (X * Y + k)); id.set([0, i, j, 0], 4 * (2 * X * Y + k)); id.set([0, i, j, G.WARSTW], 4 * (3 * X * Y + k));
  }
  const w = await czytaj(id), obraz = new Uint8Array(4 * X * Y);
  for (let k = 0; k < X * Y; k++) {
    const o = (p, e) => w[4 * (p * X * Y + k) + e], noc = (o(3, 0) * 2 - 1) * G.NOC_MAX;
    const v = [o(0, 0), o(1, 3) * 6, o(2, 0) * G.NIEBO_ILE + G.NIEBO_OD, noc * Math.abs(noc) * 12];
    for (let p = 0; p < 4; p++) obraz[4 * k + p] = Math.round(255 * Math.min(1, Math.max(0, v[p])));
  }
  let b = ''; for (let k = 0; k < obraz.length; k += 8192) b += String.fromCharCode(...obraz.subarray(k, k + 8192));
  return { X, Y, dane: btoa(b) };
}
