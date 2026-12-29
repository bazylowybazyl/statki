// Mapy planet na karcie (`src/3d/mapyPlanet.js`): prawdziwy renderer three r183 na atrapie karty. Pilnuje też wnętrza three, na którym
// stoi podmiana zasobu: użycie zniszczonej tekstury w grupie wiązań trafia do `A.zle`.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';

const A = atrapaGpu();
const THREE = await import('three/webgpu');
const { texture, uv } = await import('three/tsl');
const { KOMPRESOWANE, MapyPlanet, potrzebnaSzerokosc, stopien } = await import('../src/3d/mapyPlanet.js');
const { planKodowania } = await import('../src/3d/mapyBc7.js');

const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
await renderer.init();

/** Stanowisko: zegar i opóźnienia z testu, pliki o podanych wymiarach, dziennik rozkazów karty. */
function stanowisko(wymiary = { 'a.jpg': [8192, 4096] }) {
  const s = { t: 1000, zadania: [], pasy: [], kopie: [], otwarte: 0, wczytania: [], zepsute: false };
  const q = A.device.queue, tex = A.device.createCommandEncoder;
  q.copyExternalImageToTexture = (a, b, c) => s.pasy.push({ y: a.origin.y, flip: a.flipY, naKarcie: b.origin.y, h: c.height, w: c.width });
  A.device.createCommandEncoder = function (o) { const e = tex.call(this, o); e.copyTextureToTexture = (a, b, c) => s.kopie.push([a.mipLevel, b.mipLevel, c.width, c.height]); return e; };
  s.koniec = () => { A.device.createCommandEncoder = tex; };
  s.m = new MapyPlanet({ renderer: () => renderer, teraz: () => s.t, czekaj: (f) => s.zadania.push(f),
    wczytaj: async (url) => {
      s.wczytania.push(url);
      if (s.zepsute) throw new Error('404');
      const [width, height] = wymiary[url]; s.otwarte++;
      return { width, height, close() { s.otwarte--; } };
    } });
  s.cialo = (id, x, R = 1) => s.m.dodajCialo(id, (o) => { o.x = x; o.R = R; });
  s.obietnice = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  /** Ekran ładowania: kolejne zadania bez klatek. */
  s.laduj = async () => { for (let i = 0; i < 200; i++) { await s.obietnice(); const f = s.zadania.shift(); if (!f) { await s.obietnice(); if (!s.zadania.length) return; } else f(); } };
  s.klatki = async (n, x = 0, px = PX) => { for (let i = 0; i < n; i++) { s.t += 16; s.m.krok(x, 0, 0, px); await s.obietnice(); } };
  s.naKarcie = (t) => renderer.backend.get(t).texture;
  return s;
}

const PX = 1158;     // 1080 px przy 50°
/** Wysokość nad ciałem [promienie], od której wystarcza mapa `w`. */
const prog = (w) => potrzebnaSzerokosc(1, PX) / w;

test('szerokość mapy: dwa teksele na piksel w najbliższym punkcie, stopnie 2048 / 4096 / 8192', () => {
  const teksel = 2 * Math.PI / 2048, piksel = prog(2048) / PX;
  assert.ok(Math.abs(piksel / teksel - 2) < 1e-9);
  assert.deepEqual([1e-9, 2048, 2049, 4097, 1e9].map(stopien), [2048, 2048, 4096, 8192, 8192]);
});

test('każda odległość ma jeden stan spoczynku: krążenie wokół progu nie przełącza map', async () => {
  const s = stanowisko(), c = s.cialo('p', 0);
  s.m.mapa(c, 'a.jpg');
  s.m.startPrzy(0, 0, 0, PX);
  await s.laduj();
  for (const w of [2048, 4096]) {
    // Ruch ±10% wokół progu wczytania i wokół progu zwolnienia. Po pierwszych 20 s mapa ma stać.
    for (const srodek of [1.3, 1.7]) {
      const krazy = async (n) => { for (let i = 0; i < n; i++) await s.klatki(1, 1 + prog(w) * srodek * (1 + 0.1 * Math.sin(i / 200))); };
      await krazy(1257);
      const n = s.wczytania.length, k = s.kopie.length;
      await krazy(3770);
      assert.deepEqual([s.wczytania.length - n, s.kopie.length - k], [0, 0], `${w}, ${srodek}`);
    }
  }
  s.koniec();
});

test('ładowanie: bliska planeta pełna, daleka mała, obrazy zamknięte, pasy pokrywają mapę', async () => {
  const s = stanowisko({ 'a.jpg': [8192, 4096], 'b.jpg': [8192, 4096], 'c.jpg': [2048, 1024] });
  const bliska = s.m.mapa(s.cialo('bliska', 1.1), 'a.jpg'), dal = s.cialo('daleka', 1000), daleka = s.m.mapa(dal, 'b.jpg'), drobna = s.m.mapa(dal, 'c.jpg');
  s.m.startPrzy(0, 0, 0, PX);
  await s.laduj();
  assert.equal(s.naKarcie(bliska).width, 8192);
  assert.deepEqual([s.naKarcie(daleka).width, s.naKarcie(daleka).height, s.naKarcie(daleka).mipLevelCount], [2048, 1024, 12]);
  assert.equal(s.naKarcie(drobna).width, 2048);
  assert.deepEqual([daleka.image.width, daleka.image.height], [2048, 1024]);
  assert.equal(s.otwarte, 0, 'zdekodowane obrazy oddane');
  // Mała mapa to poziomy 2…13 pełnej, co do piksela.
  assert.equal(s.kopie.length, 12);
  s.kopie.forEach(([z, na, w, h], k) => assert.deepEqual([z, na, w, h], [k + 2, k, Math.max(1, 2048 >> k), Math.max(1, 1024 >> k)]));
  // Obrót w pionie w obrębie pasa: pas od góry pliku leży na dole tekstury.
  const wiersze = new Uint8Array(4096);
  for (const p of s.pasy.filter((q) => q.w === 8192).slice(0, 16)) { assert.ok(p.flip && p.y + p.h + p.naKarcie === 4096 && p.h * p.w * 4 <= 8 << 20); wiersze.fill(1, p.y, p.y + p.h); }
  assert.ok(wiersze.every((v) => v === 1));
  s.koniec();
});

test('dolot i odlot: ta sama tekstura, jeden pas na klatkę, bez nowego pipeline’u i bez zniszczonych zasobów', async () => {
  const s = stanowisko();
  const t = s.m.mapa(s.cialo('p', 100), 'a.jpg');
  t.colorSpace = THREE.SRGBColorSpace;
  s.m.startPrzy(0, 0, 0, PX);
  await s.laduj();
  const mat = new THREE.NodeMaterial();
  mat.fragmentNode = texture(t, uv());
  const scena = new THREE.Scene(), kam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 10);
  scena.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)); kam.position.z = 2;
  let potoki = 0; const cp = A.device.createRenderPipeline;
  const rysuj = () => { renderer.render(scena, kam); };
  rysuj(); rysuj();
  A.device.createRenderPipeline = function (d) { potoki++; return cp.call(this, d); };
  const mala = s.naKarcie(t), zywe = A.licz.tekstury;
  assert.equal(mala.width, 2048);
  s.pasy.length = 0;
  let naraz = 0;
  for (let i = 0; i < 40; i++) { const n = s.pasy.length; await s.klatki(1, 98); naraz = Math.max(naraz, s.pasy.length - n); rysuj(); }
  assert.equal(naraz, 1);
  assert.equal(s.pasy.length, 16);
  assert.equal(s.naKarcie(t).width, 8192);
  assert.ok(mala.zniszczona, 'mała oddana');
  assert.equal(A.licz.tekstury, zywe, 'pełna za małą');
  const pelna = s.naKarcie(t);
  await s.klatki(3, 0); rysuj();
  assert.equal(s.naKarcie(t), pelna, 'krótki odlot niczego nie zmienia');
  await s.klatki(250, 0); rysuj();
  assert.equal(s.naKarcie(t).width, 2048);
  assert.ok(pelna.zniszczona && A.licz.tekstury === zywe, 'pełna oddana');
  assert.equal(s.wczytania.length, 2, 'powrót do małej bez pliku');
  await s.klatki(40, 98); rysuj();
  assert.equal(s.naKarcie(t).width, 8192);
  A.device.createRenderPipeline = cp;
  assert.equal(potoki, 0);
  assert.equal(s.otwarte, 0);
  assert.deepEqual(A.zle, []);
  // Ktoś zmienia zawijanie i prosi o ponowną wysyłkę: obrazu już nie ma, więc zasób zostaje.
  s.pasy.length = 0;
  t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; rysuj();
  assert.equal(s.pasy.length, 0);
  assert.equal(s.naKarcie(t).width, 8192);
  assert.deepEqual(A.zle, []);
  s.koniec();
});

test('cel podróży wczytuje się z daleka, a planeta startu wtedy oddaje pamięć', async () => {
  const s = stanowisko();
  const a = s.m.mapa(s.cialo('start', 1), 'a.jpg'), b = s.m.mapa(s.cialo('cel', 5000), 'a.jpg');
  s.m.startPrzy(0, 0, 0, PX);
  await s.laduj();
  s.m.zapowiedz('cel');
  await s.klatki(40, 0);
  assert.equal(s.naKarcie(b).width, 8192);
  assert.equal(s.naKarcie(a).width, 8192, 'jeszcze blisko');
  await s.klatki(250, 40);
  assert.equal(s.naKarcie(a).width, 2048);
  s.koniec();
});

test('wypiek z mapy dalekiej planety czeka na pełną, a potem mapa wraca do małej', async () => {
  const s = stanowisko(), t = s.m.mapa(s.cialo('p', 5000), 'a.jpg');
  s.m.startPrzy(0, 0, 0, PX);
  await s.laduj();
  assert.equal(s.naKarcie(t).width, 2048);
  let pusc = null;
  s.m.trzymaj('p').then((f) => { pusc = f; });
  await s.klatki(10, 0);
  assert.equal(pusc, null, 'pasy jeszcze idą');
  await s.klatki(20, 0);
  assert.equal(typeof pusc, 'function');
  await s.klatki(250, 0);
  assert.equal(s.naKarcie(t).width, 8192, 'trzymana');
  pusc();
  await s.klatki(250, 0);
  assert.equal(s.naKarcie(t).width, 2048);
  (await s.m.trzymaj('nieznane'))();
  s.zepsute = true;
  assert.equal(typeof await (async () => { const e = console.error; console.error = () => {}; try { const o = s.m.trzymaj('p'); await s.klatki(5, 0); return await o; } finally { console.error = e; } })(), 'function', 'błąd pliku nie zatrzymuje wypieku');
  s.koniec();
});

test('średnia odległość bierze mapę 4096, a szybkie zbliżanie bez celu wczytuje pełną z wyprzedzeniem', async () => {
  const s = stanowisko(), t = s.m.mapa(s.cialo('p', 0), 'a.jpg');
  s.m.startPrzy(100, 0, 0, PX);
  await s.laduj();
  await s.klatki(60, 1 + prog(4096) * 1.4);
  assert.equal(s.naKarcie(t).width, 4096);
  await s.klatki(250, 100);
  assert.equal(s.naKarcie(t).width, 2048);
  // Skok ręczny: 1,6 promienia na sekundę. Pełna jest gotowa, zanim kadr odczyta z niej choć jeden teksel.
  let x = 14, gotowaPrzy = 0;
  while (x > 1.2) { x -= 1.6 * 0.016; await s.klatki(1, x); if (!gotowaPrzy && s.naKarcie(t).width === 8192) gotowaPrzy = x - 1; }
  assert.ok(gotowaPrzy > prog(4096), `pełna od ${gotowaPrzy.toFixed(2)} promienia, potrzebna od ${prog(4096).toFixed(2)}`);
  // Przestawienie okrętu o wiele promieni w jednej klatce nie jest zbliżaniem.
  await s.klatki(250, 100);
  const n = s.wczytania.length;
  await s.klatki(3, 30);
  assert.equal(s.wczytania.length, n);
  s.koniec();
});

test('mapa o innej szerokości niż potęga dwójki i mapa drobna wchodzą raz i zostają', async () => {
  const s = stanowisko({ 'a.jpg': [6000, 3000], 'b.jpg': [1024, 512] }), c = s.cialo('p', 5000), a = s.m.mapa(c, 'a.jpg'), b = s.m.mapa(c, 'b.jpg');
  s.m.startPrzy(0, 0, 0, PX);
  await s.laduj();
  await s.klatki(300, 0);
  await s.klatki(60, 4999);
  assert.deepEqual([s.naKarcie(a).width, s.naKarcie(b).width, s.wczytania.length, s.kopie.length, s.otwarte], [6000, 1024, 2, 0, 0]);
  s.koniec();
});

test('Ziemia → Mars → Ziemia z kompletem pięciu map: jedna mapa na klatkę, po dolocie pełny zostaje jeden komplet', async () => {
  const s = stanowisko(), planety = ['ziemia', 'mars'].map((id, i) => { const c = s.cialo(id, i * 100); return [0, 1, 2, 3, 4].map((k) => { const t = s.m.mapa(c, 'a.jpg'); if (k < 3) t.colorSpace = THREE.SRGBColorSpace; return t; }); });
  s.m.startPrzy(1.1, 0, 0, PX);
  await s.laduj();
  await s.klatki(1, 1.1);
  const pelnych = () => planety.flat().filter((t) => s.naKarcie(t).width === 8192).length, zywe = A.licz.tekstury;
  let wKlatce = 0, bylo = A.licz.zgloszenia;
  for (const [cel, x] of [['mars', 98.9], ['ziemia', 1.1], ['mars', 98.9]]) {
    s.m.zapowiedz(cel);
    const skad = cel === 'mars' ? 1.1 : 98.9;
    for (let i = 0; i <= 600; i++) { await s.klatki(1, skad + (x - skad) * i / 600); wKlatce = Math.max(wKlatce, A.licz.zgloszenia - bylo); bylo = A.licz.zgloszenia; }
    s.m.zapowiedz(null);
    await s.klatki(200, x);
    for (const t of planety[cel === 'mars' ? 1 : 0]) assert.equal(s.naKarcie(t).width, 8192, cel);
    assert.deepEqual([pelnych(), A.licz.tekstury], [5, zywe], cel);
  }
  assert.equal(wKlatce, 1, 'najwyżej jedna mapa zmienia się w klatce');
  assert.deepEqual(A.zle, []);
  s.koniec();
});

test('BC7: mapa nocy w mniejszym formacie, kolor bez zmian, kopia do małej całymi blokami, zepsuty koder nie zatrzymuje map', async () => {
  A.device.features.add('texture-compression-bc'); globalThis.GPUBufferUsage ??= {};
  for (const zepsuty of [false, true]) {
    const s = stanowisko({ 'mars_hf_night.jpg': [8192, 4096], 'mars_hf_color.jpg': [8192, 4096] }), c = s.cialo('p', 1.1);
    const cp = A.device.createComputePipelineAsync; if (zepsuty) A.device.createComputePipelineAsync = async () => { throw new Error('próba'); };
    const ostrzez = console.warn; console.warn = () => {};
    const noc = s.m.mapa(c, 'mars_hf_night.jpg'), kolor = s.m.mapa(c, 'mars_hf_color.jpg'); noc.colorSpace = THREE.SRGBColorSpace;
    const zywe = A.licz.tekstury;
    s.m.startPrzy(0, 0, 0, PX); await s.laduj();
    console.warn = ostrzez; A.device.createComputePipelineAsync = cp;
    assert.deepEqual([s.naKarcie(noc).format, s.naKarcie(kolor).format], [zepsuty ? 'rgba8unorm-srgb' : 'bc7-rgba-unorm-srgb', 'rgba8unorm']);
    assert.deepEqual([s.naKarcie(noc).width, s.naKarcie(noc).mipLevelCount], [8192, 14]);
    assert.equal(A.licz.tekstury, zywe + 2, 'źródło RGBA8 oddane');
    if (!zepsuty) {
      s.kopie.length = 0; await s.klatki(600, 1000);
      assert.equal(s.naKarcie(noc).width, 2048); assert.equal(s.naKarcie(noc).format, 'bc7-rgba-unorm-srgb');
      assert.ok(s.kopie.filter(([, , w]) => w === 4).length >= 3, 'poziomy mniejsze od bloku kopiuje się całym blokiem');
    }
    s.koniec();
  }
  A.device.features.delete('texture-compression-bc');
  assert.deepEqual(A.zle, []);
});

test('BC7 bez koloru: z map gry kompresują się tylko noc, chmury i woda', async () => {
  const { PLANET_MAPS, MOON_MAPS } = await import('../src/3d/planetMaps.js'), ROLE = { night: true, clouds: true, wysokieChmury: true, day: false, normal: false, bump: false };
  for (const [id, mapy] of Object.entries({ ...PLANET_MAPS, ...MOON_MAPS })) for (const [rola, plik] of Object.entries(mapy)) {
    if (typeof plik !== 'string' || rola === 'reguly') continue;   // planeta z reguł nie ma plików map
    const nazwa = plik.slice(plik.lastIndexOf('/') + 1);
    assert.equal(KOMPRESOWANE.test(nazwa), rola === 'spec' ? nazwa.includes('water') : ROLE[rola], `${id}: ${nazwa}`);
  }
  assert.equal(KOMPRESOWANE.test('venus_atmosphere.jpg'), false, 'kolor Wenus bez „color” w nazwie');
});

test('BC7: plan kodowania pokrywa każdy blok każdego poziomu raz', () => {
  const plan = planKodowania(8192, 4096, 14), wiersze = {};
  for (const q of plan) { assert.equal(q.y, wiersze[q.l] ?? 0); wiersze[q.l] = q.y + q.n; }
  for (let l = 0; l < 14; l++) assert.equal(wiersze[l], Math.ceil(Math.max(1, 4096 >> l) / 4));
});

test('błąd pliku: następna próba po chwili, gra leci dalej', async () => {
  const s = stanowisko(), blad = console.error;
  let ile = 0; console.error = () => { ile++; };
  try {
    s.zepsute = true;
    const t = s.m.mapa(s.cialo('p', 1), 'a.jpg');
    await s.klatki(20, 0);
    assert.equal(s.wczytania.length, 1);
    s.zepsute = false; s.t += 10001;
    await s.klatki(40, 0);
    assert.equal(s.naKarcie(t).width, 8192);
    assert.equal(ile, 1);
    // Po udanej próbie wypiek znowu czeka na pełną mapę, a nie bierze małej.
    await s.klatki(250, 5000);
    assert.equal(s.naKarcie(t).width, 2048);
    let gotowe = false; s.m.trzymaj('p').then(() => { gotowe = true; });
    await s.klatki(5, 5000); assert.equal(gotowe, false);
    await s.klatki(30, 5000); assert.equal(gotowe, true);
  } finally { console.error = blad; s.koniec(); }
});

test('zwykła tekstura z pliku oddaje obraz po pierwszym wysłaniu, a późniejsza zmiana ustawień nie wysyła pustki', async () => {
  const { zwolnijPoWyslaniu } = await import('../src/3d/canvas2d.js');
  const t = zwolnijPoWyslaniu(new THREE.Texture());
  let zamkniete = 0, wyslane = 0;
  A.device.queue.copyExternalImageToTexture = () => { wyslane++; };
  t.image = { width: 6144, height: 3072, close() { zamkniete++; } };
  t.needsUpdate = true;
  renderer.initTexture(t);
  assert.deepEqual([wyslane, zamkniete, t.image.width, t.image.height], [1, 1, 6144, 3072]);
  t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
  renderer.initTexture(t);
  assert.deepEqual([wyslane, zamkniete], [1, 1]);
});

test('gazowe olbrzymy: numer poziomu mipmapy liczy się od pełnej mapy, w każdym rodzaju grafu', async () => {
  const [{ createJupiterSurfaceMaterial, createSaturnSurfaceMaterial }, { createLodowyMaterial }, { materialZCieniemPierscieni }] = await Promise.all([import('../src/3d/planet3d.assets.tsl.js'),
    import('../src/3d/lodowyOlbrzym.tsl.js'), import('../src/3d/pierscienie/planetaZPierscieniami.js')]);
  const U = new Proxy({}, { get: (o, k) => typeof k === 'string' ? o[k] ??= { value: null } : undefined });
  const P = { id: 'saturn', os: [0, 0, 1], R: 1, od: 1.2, do: 2 };
  const kod = (material) => {
    const b = renderer.backend.createNodeBuilder(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), material), renderer);
    Object.assign(b, { material, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera() }); b.context.material = material; b.build();
    return b.fragmentShader;
  };
  for (const [nazwa, zrob] of [['jowisz', () => createJupiterSurfaceMaterial(U)], ['saturn', () => createSaturnSurfaceMaterial(U)], ['saturn z pierścieniami', () => materialZCieniemPierscieni(P, U, true)], ['lodowy', () => createLodowyMaterial(U)]]) {
    assert.match(kod(zrob()), /textureDimensions/, nazwa);
  }
});
