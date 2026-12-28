// LĄD RINGU BEZ KARTY I BEZ CHROME: prawdziwe kernele i prawdziwy materiał gry (WGSL three) liczone na procesorze w wątkach.
//   node scripts/ring-teren/obraz.mjs [kadry=gory,rzeka] [szer=960] [mapa=wycinek.bin] [katalog=.tmp/teren-ringu/proc]
//   miasto=1 dokłada miasto wojskowe (lad=0: samo miasto, bez liczenia gruntu).
//   okna=plik.bin zapisuje policzone okna (wysokość, barwa, woda) zamiast obrazu: bierze je projekt miasta w Blenderze.
// Kadry z `scripts/webgpu/ring-teren-kadry.mjs`. Bez toru, okrętu, Ziemi w tle, poświaty postu i pyłu; światło, cień planet i ton jak w grze.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import v8 from 'node:v8';
import { tlumacz } from '../../tests/helpers/wgslNaJs.mjs';

const WATKI = Number(process.argv.find((q) => q.startsWith('watki='))?.slice(6) ?? 6);
v8.setFlagsFromString('--max-optimized-bytecode-size=8000000');

if (!isMainThread) {
  // Jeden wątek: tłumaczy kod kernela raz, potem liczy porcje punktów.
  const { m, okna, bok } = workerData, F = new Map(), pas = 8192, adres = (x, y) => (y % m.ny) * m.nx + Math.floor(y / m.ny) * pas + x;
  const v4 = [0, 0, 0, 1], tab = (t, kan) => ({
    store: ([x, y, z], v) => { const i = (z * bok * bok + y * bok + x) * kan, b = t instanceof Uint8Array; for (let k = 0; k < kan; k++) t[i + k] = b ? Math.max(0, Math.min(255, Math.round(v[k] * 255))) : v[k]; },
    load: (x, y, z) => { const i = (z * bok * bok + y * bok + x) * kan, b = t instanceof Uint8Array ? 1 / 255 : 1; for (let k = 0; k < kan; k++) v4[k] = t[i + k] * b; return v4; }
  });
  const lustra = { 'Ląd: mapa wysokości': { load: (x, y) => { const h = m.h[adres(x, y)]; return [(h >> 8) / 255, (h & 255) / 255, 0, 1]; } }, 'Ląd: lustra i zlewnie': { load: (x, y) => [m.bajt[adres(x, y)] / 255, 0, 0, 1] },
    'Ląd: wysokość': tab(okna.wys, 1), 'Ląd: brzeg i głębokość': tab(okna.ksztalt, 4), 'Ląd: spadek i horyzont': tab(okna.spadek, 4), 'Ląd: barwa': tab(okna.barwa, 4), 'Ląd: latarnie': { store: ([x, y, z], v) => { const i = (z * bok * bok / 4 + y * bok / 2 + x) * 4; for (let k = 0; k < 4; k++) okna.swiatlo[i + k] = Math.max(0, Math.min(255, Math.round(v[k] * 255))); } }, 'Ląd: nurt': { load: (x, y, z) => { const i = (z * bok * bok / 4 + y * bok / 2 + x) * 4; for (let k = 0; k < 4; k++) v4[k] = okna.nurt[i + k] / 255; return v4; }, store: ([x, y, z], v) => { const i = (z * bok * bok / 4 + y * bok / 2 + x) * 4; for (let k = 0; k < 4; k++) okna.nurt[i + k] = Math.max(0, Math.min(255, Math.round(v[k] * 255))); } } };
  let O = null, f = null;
  parentPort.on('message', (z) => {
    if (z.kernel) {
      if (!F.has(z.kernel.kod)) F.set(z.kernel.kod, tlumacz(z.kernel.kod));
      f = F.get(z.kernel.kod); O = { uniformy: z.kernel.uniformy, bufory: z.kernel.bufory, tekstury: Object.fromEntries(Object.entries(z.kernel.tekstury).map(([n, q]) => [n, lustra[q]])) };
    } else for (let i = z.od; i < z.do; i++) f(i, O);
    parentPort.postMessage(0);
  });
} else {
  const a = Object.fromEntries(process.argv.slice(2).map((q) => q.split('=')));
  const [{ KADRY }, { utworzRysownik, zapiszPng }, MAPA, { utworzLad }, { obrazLadu }, { srodowisko }, { mapaPodloza }, { fakturaBlachy }, { ustawTrybCieniCial3D }, cien, { daneCialZKul }, { zbudujDuzyUklad }, { kuleFizyki }] = await Promise.all([
    import('../webgpu/ring-teren-kadry.mjs'), import('../miasto-b/rysownik.mjs'), import('../../src/game/ringSzeroki/mapa.js'), import('../../src/game/ringSzeroki/teren.js'), import('../../src/3d/ringSzeroki/obraz.js'), import('../../tests/helpers/wgslNaJs.mjs'),
    import('../../dema/planeta-seamless/podloze.js'), import('../../src/3d/ringSzeroki/faktura.js'), import('../../src/3d/sunShadowMask.js'), import('../../src/3d/slonce/cienCial.js'), import('../../src/gra/swiatlo/modul.js'), import('../../src/gra/duzyUklad.js'), import('../../src/gra/naped/kule.js')]);
  const sab = (q) => { const b = new q.constructor(new SharedArrayBuffer(q.byteLength)); b.set(q); return b; }, katalog = a.katalog ?? '.tmp/teren-ringu/proc', szer = Number(a.szer ?? 960), wys = Math.round(szer * 9 / 16);
  mkdirSync(katalog, { recursive: true });
  const t0 = performance.now(), mow = (t) => console.log(((performance.now() - t0) / 1000).toFixed(1) + ' s', t);
  // Mapa: plik gry albo wycinek do prób, wklejony w pełny obwód.
  let m;
  if (a.mapa) {
    const w = v8.deserialize(readFileSync(a.mapa)); m = MAPA.pustaMapa(65536, w.ny); m.h.fill(1700); m.poziomy = w.poziomy; m.xy = w.xy; m.wz = w.wz; m.odnosniki = w.odnosniki;
    for (let y = 0; y < w.ny; y++) { m.h.set(w.h.subarray(y * w.nx, (y + 1) * w.nx), y * m.nx + w.x0); m.bajt.set(w.bajt.subarray(y * w.nx, (y + 1) * w.nx), y * m.nx + w.x0); }
    m.kratki = new Uint32Array(m.kx * m.ky + 1); const od = w.x0 / 8; let n = 0; const odn = [];
    for (let y = 0; y < m.ky; y++) for (let x = 0; x < m.kx; x++) { m.kratki[y * m.kx + x] = n; if (x >= od && x < od + w.kx) for (let k = w.kratki[y * w.kx + x - od]; k < w.kratki[y * w.kx + x - od + 1]; k++) { odn.push(w.odnosniki[k]); n++; } }
    m.kratki[m.kx * m.ky] = n; m.odnosniki = new Uint32Array(odn);
  } else { const p = gunzipSync(readFileSync(new URL('../../assets/terra-nova/lad-21.bin', import.meta.url))); m = MAPA.rozpakujMape(p.buffer.slice(p.byteOffset, p.byteOffset + p.byteLength)); }
  MAPA.ustawMapeLadu(m); m.h = sab(m.h); m.bajt = sab(m.bajt); mow('mapa');

  ustawTrybCieniCial3D(true);
  const uklad = zbudujDuzyUklad(20261213), ziemia = uklad.planets.find((p) => p.ringTN), o = ziemia.ringTN.plan.orbita, S = ziemia.ringTN.plan.srodek, SUN = uklad.SUN;
  const kule = kuleFizyki(uklad, { X: 0, Y: 0 }), dane = daneCialZKul(kule.map((k) => ({ ...k, y: -k.y })), uklad.planets); cien.ustawDaneCial(dane);
  const RY = await utworzRysownik(), { THREE } = RY, scena = new THREE.Scene(), C = { scene: scena, warmup: { add() {} }, addFxStep() {} }, lad = utworzLad(o);
  const SKALA = (await import('../../src/3d/ringSzeroki/skala.js')).fakturaSkaly(), NURT = (await import('../../dema/planeta-seamless/woda.js')).teksturaWody();
  const obraz = obrazLadu(C, lad, m, S, Math.atan2(-SUN.y - S.y, SUN.x - S.x), { zbocze: mapaPodloza(true), grunt: mapaPodloza(false), skala: SKALA, nurt: NURT, blacha: fakturaBlachy(), bezPylu: true }, a.fale === '0' ? null : (await import('./fale-cpu.mjs')).faleCpu(THREE, (await import('three/tsl')).uniform), a.las ? await obrazkiDrzew() : null), T = obraz.wypiek.T, N = T.wys.image.width, n = N * N * T.wys.image.depth;
  // Tekstury z danymi dostają mipmapy: na karcie liczy je three.
  for (const t of [mapaPodloza(true), mapaPodloza(false), SKALA, NURT]) mipmapy(t); 
  const SWIATLO = { color: { r: 1, g: .88, b: .72 }, intensity: 1.45 };      // światło Słońca gry
  const okna = { wys: new Float32Array(new SharedArrayBuffer(n * 4)), ksztalt: new Uint8Array(new SharedArrayBuffer(n * 4)), spadek: new Float32Array(new SharedArrayBuffer(n * 16)), barwa: new Uint8Array(new SharedArrayBuffer(n * 4)), swiatlo: new Uint8Array(new SharedArrayBuffer(n)), nurt: new Uint8Array(new SharedArrayBuffer(n)) };
  for (const k of Object.keys(okna)) T[k].image.data = okna[k];
  const watki = Array.from({ length: WATKI }, () => { const w = new Worker(new URL(import.meta.url), { workerData: { m: { nx: m.nx, ny: m.ny, h: m.h, bajt: m.bajt }, okna, bok: N }, resourceLimits: { maxOldGenerationSizeMb: 1200 } }); w.on('error', (e) => { console.error(e); process.exit(1); }); return w; });
  const jedno = (w, z) => new Promise((ok) => { w.once('message', ok); w.postMessage(z); });
  const bufory = new Map(), wspolny = (q) => { if (Array.isArray(q)) return Float32Array.from(q.flatMap((v) => typeof v === 'number' ? [v] : [v.x, v.y, v.z, v.w])); if (q.length < 5000) return sab(q); if (!bufory.has(q)) bufory.set(q, sab(q)); return bufory.get(q); };
  async function licz(kernel) {
    RY.renderer.compute(kernel);
    const lustra = new Map([T.wys, T.ksztalt, T.spadek, T.barwa, T.swiatlo, T.nurt, obraz.wypiek.mapa.wys, obraz.wypiek.mapa.bajt].map((t) => [t, t.name])), { kod, O } = srodowisko(RY.renderer, kernel, lustra), pr = (v) => typeof v === 'number' ? v : { x: v.x, y: v.y, z: v.z, w: v.w };
    const uniformy = {}, buf = {}; for (const k of Object.keys(O.uniformy)) uniformy[k] = pr(O.uniformy[k]); for (const k of Object.keys(O.bufory)) buf[k] = wspolny(O.bufory[k]);
    await Promise.all(watki.map((w) => jedno(w, { kernel: { kod, uniformy, bufory: buf, tekstury: O.tekstury } })));
    let nr = 0; const ile = obraz.okna.stan.punktow; await Promise.all(watki.map(async (w) => { while (nr < ile) { const od = nr; nr += 6000; await jedno(w, { od, do: Math.min(ile, od + 6000) }); } }));
  }
  const MIASTO = a.miasto ? await stolica() : null;
  for (const nazwa of (a.kadry ?? 'goryTor').split(',')) {
    const k = { ...KADRY[nazwa], ...Object.fromEntries(Object.entries(a).filter(([q]) => ['s', 'd', 'nad', 'kurs', 'kat', 'fov'].includes(q)).map(([q, v]) => [q, Number(v)])) }, rad = Math.PI / 180, ka = o.kat - k.s * 1000 / o.r, R = [Math.cos(ka), Math.sin(ka), 0], St = [R[1], -R[0], 0], ku = (k.kurs || 0) * rad, p = (k.kat || 0) * rad;
    const przod = [0, 1, 2].map((i) => St[i] * Math.cos(ku) * Math.cos(p) - R[i] * Math.sin(p) - (i === 2 ? Math.sin(ku) * Math.cos(p) : 0)), rho = o.r - 6000 - k.nad, oko = [S.x + rho * R[0], S.y + rho * R[1], -150000 + k.d * 1000];
    const kam = new THREE.PerspectiveCamera(k.fov ?? 50, szer / wys, 20, 4e7); kam.up.set(-R[0], -R[1], 0); kam.position.set(...oko); kam.lookAt(oko[0] + przod[0] * 1e4, oko[1] + przod[1] * 1e4, oko[2] + przod[2] * 1e4); kam.updateMatrixWorld(true);
    obraz.naraz(99); obraz.ustaw({ position: kam.position, przod, fov: k.fov ?? 50, viewW: szer, viewH: wys });
    for (let q = 0; q < 20; q++) obraz.podpory.ustaw(obraz.okna.stan, obraz.kam, obraz.mosty(obraz.okna.stan));
    if (a.powietrze) { obraz.powietrze(Number(a.powietrze)); obraz.niebo.position.copy(kam.position); obraz.niebo.updateMatrix(); }
    const tarcza = Float32Array.of(S.x, S.y, ziemia.ladowanie.R, 1); cien.aktualizujCienCial({ shaftDiscs: tarcza, shaftDiscCount: 1, cameraPersp: kam, _sunShadowLight: SWIATLO, sunShadowLight: SWIATLO, _sunLight: SWIATLO }, SUN, kam); cien.cienCialUniforms.wlaczony.value = 1;
    if (MIASTO) { obraz.zMiastem(true); const c = { przod, fov: k.fov ?? 50, aspect: szer / wys, viewH: wys }; for (let q = 0; q < 40; q++) MIASTO.ustaw(kam.position, c, 40, 9999); if (!MIASTO.opis) mow('pudeł ciężkich bloków ' + (MIASTO.opis = MIASTO.stan.wysokie)); mow('miasto ' + JSON.stringify(MIASTO.stan)); }
    if (obraz.okna.stan.punktow && a.lad !== '0') for (const q of obraz.wypiek.kernele) await licz(q);
    mow(`${nazwa}: okna (${obraz.okna.stan.punktow} punktów, od poziomu ${obraz.okna.stan.lMin}), płatów ${obraz.okna.stan.nPlatow}`);
    if (a.okna) {      // [{ l, oczko, x0, d0, nx, ny, h, barwa, ksztalt }]: metry od R01 i od dolnej krawędzi
      const J = lad.jednostka, wy = obraz.okna.okna.filter((q) => q.czynne && q.l < 11).map((q) => {
        const nx = q.dl, ny = q.wysokosc, h = new Float32Array(nx * ny), barwa = new Uint8Array(nx * ny * 3), ksztalt = new Uint8Array(nx * ny * 4);
        for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = (q.i0 + x) & (q.dl - 1), j = q.j0 + y, Y = q.wiersz + (((j % q.wierszy) + q.wierszy) % q.wierszy) % (q.wierszy > q.wysokosc ? N : 1e9) + (i >> 10) * q.wierszy, o = (q.warstwa * N + Y) * N + (i & (N - 1)), k = y * nx + x; h[k] = okna.wys[o]; for (let c = 0; c < 3; c++) barwa[k * 3 + c] = okna.barwa[o * 4 + c]; for (let c = 0; c < 4; c++) ksztalt[k * 4 + c] = okna.ksztalt[o * 4 + c]; }
        return { l: q.l, oczko: q.oczko, x0: q.i0 * q.oczko, d0: q.j0 * q.oczko, nx, ny, h, barwa, ksztalt };
      });
      const cz = [], opis = wy.map(({ h, barwa, ksztalt, ...r }) => { const od = cz.reduce((s, q) => s + q.byteLength, 0); cz.push(Buffer.from(h.buffer), Buffer.from(barwa.buffer), Buffer.from(ksztalt.buffer)); return { ...r, od }; });
      writeFileSync(a.okna, Buffer.concat(cz)); writeFileSync(a.okna + '.json', JSON.stringify(opis)); mow('okna zapisane: ' + opis.map((q) => q.l).join(', ')); continue;
    }
    const w = await RY.rysuj({ siatki: [...(MIASTO ? MIASTO.siatki.filter((q) => q.visible) : []), ...(a.lad === '0' ? [] : [obraz.model]), ...obraz.podpory.siatki.filter((q) => q.visible), ...(obraz.las?.mesh.visible ? [obraz.las.mesh] : []), ...(a.powietrze ? [obraz.niebo] : [])], kamera: kam, szer, wys, watki: WATKI });
    zapiszPng(`${katalog}/${nazwa}${a.koniec ?? ''}.png`, w, { swiecenie: 0 }); mow(`${nazwa}: obraz, NaN ${w.stat.nieliczby} ${JSON.stringify(w.stat.siatki)}`);
  }
  for (const w of watki) w.terminate();
  process.exit(0);

  // Miasto wojskowe z tym samym kodem co w grze, tylko bez workera.
  async function stolica() {
    const [{ utworzMiasto }, { miastoNaLadzie }, { czytajPlik }, { doPracy, objetosci, pracaMiasta }, { S_WOJSKA }] = await Promise.all(['3d/ringSzeroki/miasto/miasto.js', 'game/ringSzeroki/miastoStale.js', 'game/ringSzeroki/miastoModele.js', 'game/ringSzeroki/miastoPraca.js', 'game/ringSzeroki/doki.js'].map((q) => import('../../src/' + q)));
    const domy = czytajPlik(new Uint8Array(gunzipSync(readFileSync(new URL('../../assets/terra-nova/miasto-w/domy.bin', import.meta.url))))), M = utworzMiasto({ lad, s0: S_WOJSKA, srodek: S, M: miastoNaLadzie(lad, S_WOJSKA), domy }), praca = pracaMiasta({ kwartaly: M.M.kwartaly.map(doPracy), front: M.front, drzewa: M.drzewa, objetosc: objetosci(M.modele.lista) });
    M.naZadanie((id) => M.przyjmij(id, praca.licz(id))); if (a.wysokie !== '0') for (let w; (w = praca.wysokie(64));) M.przyjmijWysokie(w); mow('miasto gotowe'); return M;
  }
  // Obrazki drzew: `python scripts/ring-teren/drzewa-surowe.py` rozpakowuje webp do .tmp (Node ich nie czyta).
  async function obrazkiDrzew() {
    const { poziomyDrzew } = await import('../../src/3d/tor21/drzewaToru.js'), kat = '.tmp/teren-ringu/drzewa/', opis = JSON.parse(readFileSync(new URL('../../assets/terra-nova/tor21-drzewa/drzewa.json', import.meta.url), 'utf8'));
    const [W, H] = JSON.parse(readFileSync(kat + 'wymiar.json', 'utf8')), P = poziomyDrzew(readFileSync(kat + 'barwa.raw'), readFileSync(kat + 'ksztalt.raw'), W, H, 6);
    const t = (p, f) => { const q = new THREE.DataTexture(p[0].data, W, H, f); Object.assign(q, { mipmaps: p, generateMipmaps: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true }); return q; };
    return { opis, barwa: t(P.A, THREE.RGBAFormat), ksztalt: t(P.B, THREE.RGFormat) };
  }
  function mipmapy(t) {
    let { data, width: w, height: h } = t.image; const kan = data.length / w / h; t.mipmaps = [{ data, width: w, height: h }];
    while (w > 1) { const W = w >> 1, H = h >> 1, d = new Uint8Array(W * H * kan); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < kan; k++) d[(y * W + x) * kan + k] = (data[(2 * y * w + 2 * x) * kan + k] + data[(2 * y * w + 2 * x + 1) * kan + k] + data[((2 * y + 1) * w + 2 * x) * kan + k] + data[((2 * y + 1) * w + 2 * x + 1) * kan + k] + 2) >> 2; data = d; w = W; h = H; t.mipmaps.push({ data, width: w, height: h }); }
    t.generateMipmaps = false;
  }
}
void existsSync;
