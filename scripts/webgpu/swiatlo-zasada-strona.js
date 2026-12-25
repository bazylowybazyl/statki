// Część strony narzędzia `swiatlo-zasada.mjs` (gra importuje ją przez Vite): ustawianie scen, zatrzymanie zegara efektów, wybuchy przy
// burcie, kadr z kadłubem na zadanej części ekranu, maski kadłuba i ringu, czas karty stanów na zmianę.
const H = window.__gra, G = H.wnetrze, { Core3D: C, kam, fiz, F, okr3d, u } = G, D2 = Math.PI / 180;
const klatka = () => new Promise((ok) => requestAnimationFrame(ok));
export const klatki = async (n) => { for (let i = 0; i < n; i++) await klatka(); return n; };
export const czekaj = async (ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) await klatka(); return 1; };
const kw = (t, q) => (t.length ? +[...t].sort((a, b) => a - b)[Math.floor(q * (t.length - 1))].toFixed(4) : null);

// ------------------------------------------------------------------------------------------------ liczniki od wczytania
/** Potoki budowane synchronicznie w klatce, osobno zwykłe klatki i klatki masek (te chowają obiekty). */
export const licznik = window.__zasadaLicznik ??= { potoki: 0, wMaskach: 0, maska: false, nazwy: [] };
if (!window.__zasadaHak) {
  window.__zasadaHak = true;
  const d = C.renderer.backend.device;
  for (const n of ['createComputePipeline', 'createRenderPipeline']) {
    const f = d[n].bind(d);
    d[n] = (o) => { if (licznik.maska) licznik.wMaskach++; else { licznik.potoki++; if (licznik.nazwy.length < 20) licznik.nazwy.push(o.label || n); } return f(o); };
  }
  C.gpuTimerSampleEvery = 1;
  const s = document.createElement('style');
  s.textContent = 'body.zasada > *:not(#gl) { display: none !important; }';
  document.head.appendChild(s);
}
export const interfejs = (wl) => { document.body.classList.toggle('zasada', !wl); document.body.classList.toggle('bez-hud', !wl); return 1; };   // `bez-hud` chowa też hologram okrętu, który rysuje Core3D
/** Pamięć karty zliczona hakiem narzędzia od początku strony [MB]: tekstury i bufory, które gra trzyma. */
export const pamiecNazwy = (wzor) => { const r = new RegExp(wzor), P = window.__zasadaKarta?.nazwy ?? {}, w = {}; for (const [k, v] of Object.entries(P)) if (r.test(k) && v > 0) w[k] = +(v / 1048576).toFixed(1); return w; };
export const pamiec = () => { const P = window.__zasadaKarta; return P ? { tekstury: Math.round(P.T / 1048576), bufory: Math.round(P.B / 1048576), razem: Math.round((P.T + P.B) / 1048576) } : null; };

// ------------------------------------------------------------------------------------------------ zegar
/** Zatrzymanie świata do zrzutu: fizyka w pauzie i zegar efektów (`Core3D.frameNowMs`) na jednej chwili. */
export async function stoj(wl) {
  if (wl) { H.ustaw({ pauza: true }); await klatki(2); C.fxNowMs = C.frameNowMs(); await klatki(2); return C.fxNowMs; }
  C.fxNowMs = NaN; H.ustaw({ pauza: false }); await klatki(2); return 0;
}
/** Zegar efektów naprzód o `ms` małymi krokami, fizyka dalej stoi: wybuch dochodzi zawsze do tego samego wieku. */
export async function krokZegara(ms) { const n = Math.max(1, Math.round(ms / 8)); for (let i = 0; i < n; i++) { C.fxNowMs += ms / n; await klatka(); } return C.fxNowMs; }

/** Snopy i błyski nawigacyjne mają własną gałąź i ocenę: w porównaniu światła nie świecą w żadnym stanie. */
export const bezSnopow = () => { H.reflektory?.ustaw?.(false); return 1; };
/**
 * Przelot kanałem z prędkością `v` [m/s] przez `ms`: czas karty każdej klatki, odstępy klatek, potoki. Mapy cienia liczą się wtedy porcjami.
 * Start zawsze z tego samego miejsca, więc dwa stany widzą ten sam odcinek ringu.
 */
export async function przelot(v, ms) {
  const p = H.stocznia.stan().punkty.podejscia.KANAL, c = Math.cos(p.kurs), s = Math.sin(p.kurs), t = [], dt = [], b0 = licznik.potoki;
  if (kam.ring) { kam.ring.podglad = false; kam.ring.start = null; }
  await F.ustawGracza(p.x - u.X, p.y - u.Y, p.z ?? 0, p.kurs, v * c, v * s, 0); H.kamera({ tryb: 'zablokowana', zoom: innerHeight / 4800 });
  await czekaj(2500);
  const g0 = gracz().p.slice(), t0 = performance.now(); let q = t0, n = C.gpuFrameSamples;
  while (performance.now() - t0 < ms) { await klatka(); const w = performance.now(); dt.push(w - q); q = w; if (C.gpuFrameSamples !== n) { n = C.gpuFrameSamples; t.push(C.gpuFrameMs + C.gpuComputeMs); } }
  const g1 = gracz().p, droga = Math.hypot(g1[0] - g0[0], g1[1] - g0[1]);
  await F.ustawGracza(g1[0], g1[1], g1[2], gracz().kurs); await klatki(4);
  return { predkosc: Math.round(droga / (performance.now() - t0) * 1000), karta: { mediana: kw(t, .5), p95: kw(t, .95), p99: kw(t, .99), najw: kw(t, 1), probek: t.length }, klatkaMs: { mediana: kw(dt, .5), p99: kw(dt, .99) }, potoki: licznik.potoki - b0 };
}
/** Okręt i kamera dalej o `m` metrów w kierunku dziobu, świat stoi: klatki filmu krok po kroku. */
export async function przesunOkret(m) { const g = gracz(); await F.ustawGracza(g.p[0] + m * Math.cos(g.kurs), g.p[1] + m * Math.sin(g.kurs), g.p[2], g.kurs); const o = okr3d.obrazGracza(); o.zapisz(); o.zapisz(); await klatki(6); return gracz().p; }

// ------------------------------------------------------------------------------------------------ miejsca
export const gracz = () => { const r = okr3d.obrazGracza().rama, o = fiz.gracz.d.obrys; return { p: [...r.pos], R: [...r.R], kurs: Math.atan2(r.R[3], r.R[0]), dl: o.x1 - o.x0, szer: o.y1 - o.y0, model: fiz.gracz.d.klucz }; };
/** Okręt gracza w punkcie sceny; kamera ringu nie czeka na dawne miejsce startu. */
export async function postaw(x, y, z, kurs) {
  if (kam.ring) { kam.ring.podglad = false; kam.ring.start = null; }
  await F.ustawGracza(x - u.X, y - u.Y, z, kurs);
  const o = okr3d.obrazGracza(); o.zapisz(); o.zapisz();
  await klatki(3); return gracz();
}
/** Punkt planu ringu: `s` — metry łuku od R01, `od` — od osi kanału (ujemne ku miastu), `z` — wysokość. */
export async function punktRingu(s, od, z) {
  const { punktOrbity21 } = await import('/src/game/ringStocznia/orbita21.js'), st = H.stocznia.stan();
  return punktOrbity21(st.srodekRingu, st.orbita, s, od, z);
}
/** Podejście z F2; `przesun` — ten sam układ miasta w innym miejscu ringu (łuk `s`), kamera podejścia zostaje. */
export async function podejscie(id, s = null) {
  const P = H.przelaczniki, st = H.stocznia.stan(), A = st.punkty.podejscia;
  if (!A[id]) throw new Error('nie ma podejścia ' + id);
  const bylo = A[id];
  if (s !== null) { const c = st.srodekRingu, o = st.orbita, p = await punktRingu(s, Math.hypot(bylo.x - c.x, bylo.y - c.y) - o.r, bylo.z); A[id] = { ...bylo, ...p }; }
  if (P.wartosc('podejscieC') === id) { P.ustaw('podejscieC', id === 'BRAMA' ? 'SLUZA' : 'BRAMA'); await klatki(4); }
  P.ustaw('podejscieC', id);
  await klatki(8); A[id] = bylo; return gracz();
}
/** Światło w miejscu gracza: widoczność Słońca (lustro procesora) i kierunek do Słońca w scenie. */
export function slonce() {
  const g = gracz(), k = H.kule().find((q) => q.id === 'sun'), dx = k.x - u.X - g.p[0], dy = -k.y - u.Y - g.p[1], l = Math.hypot(dx, dy);
  return { widac: +H.swiatlo.widocznoscFizyki(g.p[0], g.p[1], g.p[2]).lum.toFixed(4), kier: [dx / l, dy / l] };
}
export const kula = (id) => { const k = H.kule().find((q) => q.id === id); return k && { x: k.x, y: -k.y, R: k.R }; };

// ------------------------------------------------------------------------------------------------ rzut kadłuba
/**
 * Maska kadłuba gracza z trójkątów poszycia w tej klatce: siatka W × H [bajty 0 / 1], udział ekranu i prostokąt [części ekranu]. Rzut tą
 * samą kamerą co obraz. Nie zna zasłaniania przez ring, uchwyty doku ani inne okręty.
 */
export function rzutKadluba(W, HH) {
  const c = kam.cam, g = okr3d.obrazGracza().partie.grupa.matrixWorld.elements, d = fiz.gracz.d, { pos, tri } = d.glb.trafienia, com = d.com, n = pos.length / 3;
  const P = c.position, f = (HH / 2) / Math.tan(c.fov * D2 / 2), X = new Float32Array(n), Y = new Float32Array(n), M = new Uint8Array(W * HH);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) {
    const a = pos[i * 3] - com[0], b = pos[i * 3 + 1] - com[1], e = pos[i * 3 + 2] - com[2];
    const x = g[0] * a + g[4] * b + g[8] * e + g[12] - P.x, y = g[1] * a + g[5] * b + g[9] * e + g[13] - P.y, z = g[2] * a + g[6] * b + g[10] * e + g[14] - P.z;
    const w = x * c.przod[0] + y * c.przod[1] + z * c.przod[2];
    if (w < 1) { X[i] = NaN; continue; }
    X[i] = W / 2 + f * (x * c.prawo[0] + y * c.prawo[1] + z * c.prawo[2]) / w; Y[i] = HH / 2 - f * (x * c.gora[0] + y * c.gora[1] + z * c.gora[2]) / w;
    if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i]; if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i];
  }
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t], b = tri[t + 1], e = tri[t + 2], ax = X[a], ay = Y[a], bx = X[b], by = Y[b], ex = X[e], ey = Y[e], S = (bx - ax) * (ey - ay) - (ex - ax) * (by - ay);
    if (!(Math.abs(S) > 0)) continue;
    const q0 = Math.max(0, Math.floor(Math.min(ay, by, ey))), q1 = Math.min(HH - 1, Math.ceil(Math.max(ay, by, ey))), p0 = Math.max(0, Math.floor(Math.min(ax, bx, ex))), p1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, ex)));
    for (let y = q0; y <= q1; y++) for (let x = p0; x <= p1; x++) {
      const px = x + .5, py = y + .5, i = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / S, j = ((px - ax) * (ey - ay) - (ex - ax) * (py - ay)) / S;
      if (i >= 0 && j >= 0 && i + j <= 1) M[y * W + x] = 1;
    }
  }
  let k = 0; for (let i = 0; i < M.length; i++) k += M[i];
  return { M, udzial: k / M.length, prost: [x0 / W, y0 / HH, x1 / W, y1 / HH].map((v) => +v.toFixed(3)) };
}
/** Maska kadłuba dla Node: bity w base64. */
export function maskaKadluba(W, HH) {
  const r = rzutKadluba(W, HH), B = new Uint8Array(Math.ceil(r.M.length / 8)); let s = '';
  for (let i = 0; i < r.M.length; i++) if (r.M[i]) B[i >> 3] |= 1 << (i & 7);
  for (let i = 0; i < B.length; i += 8192) s += String.fromCharCode(...B.subarray(i, i + 8192));
  return { W, H: HH, udzial: +r.udzial.toFixed(4), prost: r.prost, bity: btoa(s) };
}

// ------------------------------------------------------------------------------------------------ kamera
/** Wolna kamera, która patrzy w kierunku (dx, dy) sceny pod kątem `kat` od pionu, zoom tak, żeby kadłub zajął `udzial` ekranu. */
export async function kadrKadluba(dx, dy, kat, udzial = .25) {
  const g = gracz(), az = Math.atan2(-dx, dy) / D2, E = [innerWidth, innerHeight], przes = [0, 0, 0], ogr = (v, m) => Math.max(-m, Math.min(m, v));
  // Od daleka ku bliży: z bliska część kadłuba bywa za okiem i rzut nic nie mówi. Ring trzyma własny człon zbliżenia, stąd zoom z kamery klatki.
  let zoom = .3 * E[0] / g.dl, r = null;
  for (let i = 0; i < 16; i++) {
    H.kamera({ tryb: 'wolna' }); H.kamera({ az, kat, zoom, przes }); await klatki(3);
    r = rzutKadluba(320, 180);
    const szer = Math.max((r.prost[2] - r.prost[0]) / 1.12, (r.prost[3] - r.prost[1]) / 1.12), m = Math.min(Math.sqrt(udzial / Math.max(.002, r.udzial)), 1 / Math.max(.05, szer));
    const sx = (r.prost[0] + r.prost[2] - 1) / 2, sy = (r.prost[1] + r.prost[3] - 1) / 2;
    if (Math.abs(m - 1) < .03 && Math.abs(sx) + Math.abs(sy) < .03) break;
    // rama okrętu leży w środku masy, a bliższa rufa rośnie w rzucie: cel kamery idzie na środek obrysu
    for (let k = 0; k < 3; k++) przes[k] += (kam.cam.prawo[k] * ogr(sx, .25) * E[0] - kam.cam.gora[k] * ogr(sy, .25) * E[1]) / kam.cam.zoom;
    zoom = Math.min(kam.zoomMaxWolna, zoom * ogr(m, 1.5) ** .65);
  }
  await czekaj(900);   // listy miasta i mapa cienia dochodzą po obrocie kamery
  return { az: +az.toFixed(1), kat, zoom: +zoom.toFixed(4), udzial: +r.udzial.toFixed(3), prost: r.prost };
}
/** Zwykła kamera gry ze zbliżeniem startowym; chwila na dojazd sprężyn. */
export async function kadrGry() {
  const z = innerHeight / 4800;
  H.kamera({ tryb: 'zablokowana', zoom: z }); if (kam.ring) kam.ring.podglad = false;
  await czekaj(1800); const r = rzutKadluba(320, 180);
  return { tryb: kam.tryb, zoom: +kam.cam.zoom.toFixed(4), udzial: +r.udzial.toFixed(3), prost: r.prost };
}

// ------------------------------------------------------------------------------------------------ maska ringu
const wRingu = (o) => { let t = false; o.traverse((q) => { if (!t && /^(RingStocznia|ringStocznia|Propaganda|Dworzec|DokOkretu)/.test(q.name || '')) t = true; }); return t || o === H.dok?.wnetrze?.()?.grupa; };
const maSwiatlo = (o) => { let t = false; o.traverse((q) => { if (q.isLight) t = true; }); return t; };
let schowane = null, barwa = null;
/**
 * Klatki maski: zostaje sam ring na jednolitym tle (`rgb` liniowo). Piksel zakryty ringiem jest taki sam na każdym tle, odkryty zmienia się
 * razem z nim. Świateł sceny nie chowa: ich zestaw jest w kluczu każdego materiału. `null` — koniec.
 */
export async function tloMaski(rgb) {
  licznik.maska = true;
  if (!schowane && rgb) {
    schowane = [];
    const schowaj = (o) => { let w = o.visible; Object.defineProperty(o, 'visible', { configurable: true, enumerable: true, get: () => false, set: (v) => { w = v; } }); schowane.push([o, () => w]); };
    const zejdz = (o) => { if (o.isLight || wRingu(o)) return; if (maSwiatlo(o)) o.children.forEach(zejdz); else schowaj(o); };
    C.scene.children.slice().forEach(zejdz);
    const f = C._renderPassScene;
    barwa = [0, 0, 0];
    C._renderPassScene = function (r, s, k, czysc, kolor) { if (czysc && kolor) r.setClearColor((barwa[0] * 255 << 16) | (barwa[1] * 255 << 8) | (barwa[2] * 255), 1); return f.call(this, r, s, k, czysc, kolor); };
    schowane.oddaj = () => { C._renderPassScene = f; };
  }
  if (rgb) { barwa.splice(0, 3, ...rgb); await klatki(3); return schowane.length; }
  if (schowane) { schowane.oddaj(); for (const [o, w] of schowane) Object.defineProperty(o, 'visible', { configurable: true, enumerable: true, writable: true, value: w() }); schowane = null; }
  await klatki(3); licznik.maska = false; return 0;
}
/** Co stoi w scenie na najwyższym poziomie (do sprawdzenia, czy maska bierze właściwe rzeczy). */
export const spisSceny = () => C.scene.children.map((o) => `${o.name || o.type}${o.visible ? '' : ' (ukryte)'}${wRingu(o) ? ' [ring]' : ''}`);

// ------------------------------------------------------------------------------------------------ bitwa
let wrog = null, obrazWalki = null;
/** Obraz walki strony (pule rakiet i trafień) z najbliższej klatki. */
async function chwycObrazWalki() {
  if (obrazWalki) return obrazWalki;
  const { ObrazWalki } = await import('/src/gra/walka/efekty.js'), P = ObrazWalki.prototype, f = P.przedRenderem;
  P.przedRenderem = function (...a) { obrazWalki = this; return f.apply(this, a); };
  for (let i = 0; i < 60 && !obrazWalki; i++) await klatka();
  P.przedRenderem = f; return obrazWalki;
}
/** Punkt poszycia gracza najdalej w stronę `d` (jednostkowy, scena) przy ułamku długości `ul` (−0,5 rufa … 0,5 dziób), układ fizyki. */
export function burta(d, ul) {
  const g = gracz(), dd = fiz.gracz.d, { pos } = dd.glb.trafienia, com = dd.com, R = g.R, y = R[1] * d[0] + R[4] * d[1], zn = y < 0 ? -1 : 1, x0 = (dd.obrys.x0 + dd.obrys.x1) / 2 + ul * g.dl;
  let naj = -1e9, q = [x0, 0, 0];
  for (let i = 0; i < pos.length; i += 3) { if (Math.abs(pos[i] - x0) > g.dl * .03) continue; const v = pos[i + 1] * zn; if (v > naj) { naj = v; q = [pos[i], pos[i + 1], pos[i + 2]]; } }
  const l = q.map((v, k) => v - com[k]);
  return { p: [0, 1, 2].map((k) => g.p[k] + R[k * 3] * l[0] + R[k * 3 + 1] * l[1] + R[k * 3 + 2] * l[2]), n: [R[1] * zn, R[4] * zn, R[7] * zn] };
}
/** Przeciwnik przy ciemnej burcie, wieże na nim, salwa z obu grup i pauza w chwili, gdy pociski są w locie. */
export async function salwa(ciemna, model, { przod = 1500, bok = 1500 } = {}) {
  const W = H.walka, g = gracz(), f = [Math.cos(g.kurs), Math.sin(g.kurs)];
  wrog = await W.dodajOkret(model, { x: g.p[0] + f[0] * przod + ciemna[0] * bok, y: g.p[1] + f[1] * przod + ciemna[1] * bok, z: g.p[2], kurs: g.kurs + 2.6 });
  W.ustaw({ tryb: 'wieze', grupa: null }); W.ustawAuto(1, false); W.ustawAuto(2, false);
  W.celuj({ okret: wrog, lokalny: [0, 0, 20] });
  await czekaj(3800);
  // z 2 km pocisk leci ułamek sekundy, więc chwilę liczy się od czwartego wystrzału, nie z liczby pocisków
  const strzaly = () => W.stats().obraz.strzaly, od = strzaly(), t0 = performance.now(); W.ogien(true);
  while (performance.now() - t0 < 8000 && strzaly() - od < 4) await klatka();
  const cz = fiz.czas; while (fiz.czas < cz + .1 && performance.now() - t0 < 9000) await klatka();
  await stoj(true); W.ogien(false);
  return { wrog, strzaly: strzaly() - od, pociski: W.stats().pociski, ms: Math.round(performance.now() - t0) };
}
/**
 * Trafienie rakiety w ciemną burtę i wybuch `odl` metrów od niej, zegar stoi. Obraz rysują pule gry. Ich światło ma stałą moc ze szczytu błysku
 * (wzór: `ring21-swiatlo.mjs`) i włącza się osobno (`blyski`): para z nim i bez niego pokazuje samo oświetlenie, bez kuli ognia na kadłubie.
 */
let zrodla = [];
export async function wybuchy(ciemna, { odl = 330 } = {}) {
  const O = await chwycObrazWalki(), [{ WeaponFx }, { ActiveCarrier }, { FX_LAYER_Z }, { SimClock }] = await Promise.all([import('/src/3d/weapons/weaponFx.js'), import('/src/game/carrierVelocity.js'), import('/src/3d/weapons/gpuFx.js'), import('/src/game/simClock.js')]);
  const a = burta(ciemna, .22), b = burta(ciemna, -.12), e = [b.p[0] + ciemna[0] * odl, b.p[1] + ciemna[1] * odl, b.p[2]], T = new Float64Array(9);
  const rakieta = (p, n, wiek) => { T.set([p[0], p[1], p[2], n[0], n[1], n[2], 0, 0, 0]); O.rakiety.trafienia.dodaj(O.rakiety.efekty, T, 0, fiz.czas - wiek, false); };
  rakieta(a.p.map((v, k) => v + a.n[k] * 6), a.n, .03);
  for (let i = 0; i < 3; i++) rakieta([e[0] + 40 * (i - 1), e[1] + 25 * (i % 2), e[2] + 20 * (i - 1)], [0, 0, 1], .03 + .02 * i);
  ActiveCarrier.set({ vx: 0, vy: 0, t0: SimClock.sim, clock: 0, z: e[2] - FX_LAYER_Z });
  try { WeaponFx.bombBlast(u.X + e[0], -(u.Y + e[1]), 1.4, null); } finally { ActiveCarrier.clear(); }
  await krokZegara(56);
  zrodla = [{ co: 'trafienie w burtę', p: a.p.map((v, k) => v + a.n[k] * 45), barwa: [1, .72, .45], moc: 6, zasieg: 900 }, { co: `wybuch ${odl} m od burty`, p: e, barwa: [1, .72, .45], moc: 6, zasieg: 2200 }];
  return zrodla.map(({ co, moc, zasieg }) => ({ co, moc, zasieg }));
}
/** Światło ustawionych wybuchów wł. / wył. Własne błyski receptur gasną w ćwierć sekundy, więc zawsze schodzą. */
export async function blyski(wl) {
  C.fx.lights.clear(); let n = 0;
  if (wl) for (const z of zrodla) if (C.fx.lights.flash(u.X + z.p[0], -(u.Y + z.p[1]), ...z.barwa, z.moc, z.zasieg, 20, .01, 0, z.p[2]) >= 0) n++;
  await klatki(4); return { przyjete: n, siatka: swiatla() };
}
/** Światła w siatce gry tej klatki: ile i pięć najmocniejszych względem gracza. */
export function swiatla() {
  const g = C.fx.grid, L = g.lights, p = gracz().p, t = [];
  for (let i = 0; i < g.count; i++) { const o = i * 16; t.push({ d: Math.round(Math.hypot(L[o] + g.originX - u.X - p[0], L[o + 1] + g.originY - u.Y - p[1], L[o + 2] - p[2])), r: Math.round(L[o + 3]), moc: +Math.max(L[o + 4], L[o + 5], L[o + 6]).toFixed(2) }); }
  return { ile: t.length, okretow: H.swiatlo.swiatlaWlasne().okrety, naj: t.sort((a, b) => b.moc * b.r * b.r - a.moc * a.r * a.r).slice(0, 5) };
}
export async function poBitwie() {
  zrodla = []; C.fx.lights.clear(); H.walka.ogien(false); H.walka.celuj(null); await stoj(false);
  if (wrog !== null) { await H.walka.usunOkret(wrog); wrog = null; }
  await klatki(20); return 1;
}

// ------------------------------------------------------------------------------------------------ dok
export async function dokuj() {
  const D = H.dok; if (!D?.miejsca?.()) return { faza: 'brak modułu doku' };
  for (let i = 0; i < 900 && !D.obraz()?.gotowy; i++) await klatka();
  await D.ustaw(0, 6000); await czekaj(1500);
  const w = await D.akcja('dok.dok'), t0 = performance.now();
  while (performance.now() - t0 < 70000 && D.stan()?.faza !== 'stoi') await klatka();
  await czekaj(2500);
  return { odp: w ?? null, faza: D.stan()?.faza ?? null, s: +((performance.now() - t0) / 1000).toFixed(1) };
}

// ------------------------------------------------------------------------------------------------ stany i czas karty
/** Przełącznik całości po id albo po nazwie z panelu F2; null, gdy gra go jeszcze nie ma. */
export function przelacznik(id = null) { const p = H.przelaczniki.lista().find((q) => (id ? q.id === id : /tylko ze źródeł/i.test(q.nazwa))); return p ? { id: p.id, tryb: p.tryb, wartosc: p.wartosc, opcje: p.opcje.map((o) => o.wartosc) } : null; }
export async function stan(id, v) { if (id) H.przelaczniki.ustaw(id, v); await klatki(4); return v; }
/** Czas karty [ms] (rysunek + kernele) tych samych klatek, stany na zmianę: dolny kwartyl, mediana i różnica w parach. */
export async function karta(id, stany, rund = 8) {
  const T = stany.map(() => []), zmierz = async () => {
    await klatki(8); const t = []; let s = C.gpuFrameSamples;
    for (let k = 0; k < 90 && t.length < 6; k++) { await klatka(); if (C.gpuFrameSamples !== s) { s = C.gpuFrameSamples; t.push(C.gpuFrameMs + C.gpuComputeMs); } }
    return kw(t, .25);
  };
  for (let r = 0; r < rund; r++) for (let k = 0; k < stany.length; k++) { const i = r % 2 ? stany.length - 1 - k : k; await stan(id, stany[i]); const v = await zmierz(); if (v !== null) T[i].push(v); }
  const w = Object.fromEntries(stany.map((s, i) => [s, { q1: kw(T[i], .25), mediana: kw(T[i], .5), q3: kw(T[i], .75), rund: T[i].length }]));
  if (stany.length === 2) { const d = T[1].map((v, i) => v - T[0][i]).filter(Number.isFinite); w.drozej = { mediana: kw(d, .5), q1: kw(d, .25), q3: kw(d, .75) }; }
  return w;
}
export const koniec = () => { const s = H.stats(); return { bledy: s.bledy, uwagi: s.uwagi, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy, licznik: { ...licznik }, pamiec: pamiec() }; };
