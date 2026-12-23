// Część strony narzędzia `ring21-cienie.mjs` (gra importuje ją przez Vite): czas karty z nowymi i dawnymi cieniami na zmianę, lot
// kamery, stan okien mapy Słońca. Mapa: `__gra.stocznia.cienie()` (`src/3d/ringStocznia/cienSlonca21.js`).
const H = window.__gra, Core3D = H.wnetrze.Core3D, C = H.stocznia.cienie(), M = C.mapa, kam = H.wnetrze.kam;
const klatka = () => new Promise((ok) => requestAnimationFrame(ok));
const kw = (t, q) => t.length ? +[...t].sort((a, b) => a - b)[Math.floor(q * (t.length - 1))].toFixed(4) : null, sr = (t) => t.length ? +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(4) : null;

/** Od importu modułu: pipeline'y tworzone synchronicznie, czas procesora kroku mapy (z podaniem oka) i klatki. */
export const licznik = { potoki: 0, klatki: 0, ms: 0, zPraca: 0 };
/** Czas karty [ms] samych przebiegów mapy: grunt, dwa rysunki, kernele. Różnica całej klatki tonie w cudzej pracy na karcie. */
const przebiegi = { grunt: [], rysunek: [], kernele: [] };
{
  const { renderer } = Core3D, { backend } = renderer, { compute } = renderer, { beginRender } = backend, wynik = Core3D._handleGpuTimestamp, czekaja = { compute: new Map(), render: new Map() };
  const cele = new Set(Object.values(M.robocze.cele).flat().map((c) => c.texture)), listy = new Map([[M.kernele.grunt, przebiegi.grunt], ...M.kernele.poziomy.map((k) => [k.rozkazy, przebiegi.kernele])]);
  renderer.compute = function (k, ...a) { compute.call(this, k, ...a); const cel = listy.get(k); if (cel && backend.trackTimestamp) czekaja.compute.set(backend.getTimestampUID(k), cel); };
  backend.beginRender = function (kontekst) { beginRender.call(this, kontekst); if (this.trackTimestamp && cele.has(kontekst.textures?.[0])) czekaja.render.set(this.getTimestampUID(kontekst), przebiegi.rysunek); };
  Core3D._handleGpuTimestamp = function (typ, ms) {
    const czasy = backend.timestampQueryPool[typ]?.timestamps;
    if (czasy) for (const [uid, cel] of czekaja[typ] ?? []) if (czasy.has(uid)) { cel.push(czasy.get(uid)); czekaja[typ].delete(uid); }
    return wynik.call(this, typ, ms);
  };
}
/** Koszt kawałka mapy z przebiegów zebranych od `zerujPrzebiegi`: mediany części i ich suma (rysunki liczą się podwójnie). */
export function kawalek() {
  const [g, r, k] = [przebiegi.grunt, przebiegi.rysunek, przebiegi.kernele].map((t) => kw(t, .5) ?? 0);
  return { grunt: g, rysunek: r, kernele: k, razem: +(g + 2 * r + k).toFixed(4), p90: +(kw(przebiegi.grunt, .9) + 2 * kw(przebiegi.rysunek, .9) + kw(przebiegi.kernele, .9)).toFixed(4), probek: przebiegi.kernele.length };
}
export const zerujPrzebiegi = () => { for (const t of Object.values(przebiegi)) t.length = 0; };
{
  const urzadzenie = Core3D.renderer.backend.device;
  for (const n of ['createComputePipeline', 'createRenderPipeline']) { const f = urzadzenie[n].bind(urzadzenie); urzadzenie[n] = (d) => { licznik.potoki++; return f(d); }; }
  const { update } = C.krok, { ustawOko } = C;
  C.krok.update = (c) => { const t = performance.now(), n = M.licz.kawalki; update(c); licznik.ms += performance.now() - t; licznik.klatki++; if (M.licz.kawalki > n) licznik.zPraca++; };
  C.ustawOko = (...a) => { const t = performance.now(); ustawOko(...a); licznik.ms += performance.now() - t; };
}
export const stan = () => ({
  gotowe: C.gotowe, czynne: C.krok.czynny, predkosc: Math.round(M.okna.predkosc), licz: { ...M.licz }, budynki: { ...C.rzucajace.licz }, alfa: M.alfa,
  poziomy: M.okna.stan.map((s) => ({ e: s.e, moc: +s.moc.toFixed(3), wlaczony: s.wlaczony, zakres: [...s.zakres].map(Math.round), warstwa: s.okno?.warstwa ?? null, wymiana: !!s.nowe }))
});
export const nowe = async (v) => { C.ustawNowe(!!v); for (let k = 0; k < 4; k++) await klatka(); };

/** Czas karty [ms] klatek przez `sekund` (rysunek + compute); `przesun(t)` — ruch kamery. */
export async function pomiar(sekund, przesun = null) {
  const t0 = performance.now(), probki = [], odstepy = [];
  let a = Core3D.gpuFrameSamples, start = null, klatek = 0, poprzednia = t0;
  for (;;) {
    const t = (performance.now() - t0) / 1000;
    if (t > sekund) break;
    przesun?.(t);
    await klatka();
    const teraz = performance.now();
    if (t < .5) { a = Core3D.gpuFrameSamples; start = { ...licznik, kawalki: M.licz.kawalki }; poprzednia = teraz; continue; }   // wyniki sprzed zmiany
    klatek++; odstepy.push(teraz - poprzednia); poprzednia = teraz;
    if (Core3D.gpuFrameSamples !== a) { a = Core3D.gpuFrameSamples; probki.push(Core3D.gpuFrameMs + Core3D.gpuComputeMs); }
  }
  const n = Math.max(1, licznik.klatki - start.klatki);
  return { karta: { srednia: sr(probki), mediana: kw(probki, .5), p95: kw(probki, .95) }, probki, fps: Math.round(klatek / (sekund - .5)), odstepP95: kw(odstepy, .95), procesorUs: +(1000 * (licznik.ms - start.ms) / n).toFixed(1), kawalkowNaKlatke: +((M.licz.kawalki - start.kawalki) / n).toFixed(3) };
}
/** Te same klatki z nowymi i dawnymi cieniami na zmianę: mediana różnic w parze, kwartyle, dolny kwantyl obu stanów. */
export async function pary(n) {
  const probka = async (v) => {
    C.ustawNowe(v);
    for (let k = 0; k < 9; k++) await klatka();
    const t = [];
    for (let k = 0, s = Core3D.gpuFrameSamples; k < 60 && t.length < 3; k++) { await klatka(); if (Core3D.gpuFrameSamples !== s) { s = Core3D.gpuFrameSamples; t.push(Core3D.gpuFrameMs); } }
    return Math.min(...t);
  };
  const w = [[], []];
  for (let k = 0; k < n; k++) for (const v of k % 2 ? [1, 0] : [0, 1]) w[v].push(await probka(!!v));
  C.ustawNowe(true);
  const d = w[1].map((x, k) => x - w[0][k]);
  return { przyrost: kw(d, .5), rozrzut: [kw(d, .25), kw(d, .75)], dawne: kw(w[0], .5), nowe: kw(w[1], .5), dolnyPrzyrost: +(kw(w[1], .05) - kw(w[0], .05)).toFixed(3) };
}
/** Lot kamery z prędkością `v` [m/s] pod kątem `kat` do osi ringu (0 — wzdłuż, 90 — w poprzek miasta); okręt stoi. */
export function lot(v, sekund, kat = 0) {
  const c = H.stocznia.stan().srodekRingu, p = kam.cam.position, r = Math.atan2(p.y - c.y, p.x - c.x), od = kam.przesCel.slice(), a = kat * Math.PI / 180;
  const x = Math.sin(r) * Math.cos(a) - Math.cos(r) * Math.sin(a), y = -Math.cos(r) * Math.cos(a) - Math.sin(r) * Math.sin(a);
  return pomiar(sekund, (t) => H.kamera({ przes: [od[0] + x * v * t, od[1] + y * v * t, od[2]] }));
}
export const przesuniecie = () => kam.przesCel.slice();
