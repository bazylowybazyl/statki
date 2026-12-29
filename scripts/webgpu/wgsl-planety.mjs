// Shadery scen planet z lotem (`scenaPlanety`, `scenaRegolitu`) bez przeglądarki: porównanie ze wzorcem i limity karty.
// Scena jest wspólna dla Planety 21, Marsa, Ziemi, dema i Cytadeli. Zmiana dla jednej planety nie może ruszyć innej,
// a na zrzutach drobną różnicę łatwo przeoczyć. Tutaj porównujemy cały kod WGSL i wysokości z CPU.
//
//   node scripts/webgpu/wgsl-planety.mjs --zapisz .tmp/wgsl/przed      wzorzec (przed zmianą)
//   node scripts/webgpu/wgsl-planety.mjs --wzor .tmp/wgsl/przed        po zmianie: kod 1, gdy coś się różni
//   --tryby gra,trawa,las,demo,cytadela,mars,marsReguly,ziemia,ziemiaReguly,regolit,wenus,wenusReguly   podzbiór (domyślnie wszystkie, każdy w osobnym procesie)
//   --grunt 1                        tylko materiał gruntu (kilka sekund na planetę), bez porównania ze wzorcem
//   --walka 1                        materiały ze światłem wybuchów, jak w grze (osobny wzorzec; dema go nie mają)
//   --out <katalog>                  gdzie zapisać nowy przebieg (domyślnie .tmp/wgsl/teraz)
//
// Zawsze sprawdza zasoby na etap shadera i kończy z kodem 1, gdy przekraczają limit urządzenia.
// Teren jest syntetyczny, więc narzędzie nie potrzebuje danych planet ani GPU. Nie mówi, jak wygląda obraz.
import '../../tests/helpers/bezKarty.mjs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i];
  if (k.startsWith('--')) args[k.slice(2)] = process.argv[i + 1]?.startsWith('--') === false ? process.argv[++i] : true;
}
const TRYBY = ['gra', 'trawa', 'las', 'demo', 'cytadela', 'mars', 'marsReguly', 'ziemia', 'ziemiaReguly', 'regolit', 'wenus', 'wenusReguly'];
const tryby = typeof args.tryby === 'string' ? args.tryby.split(',') : TRYBY;
// Samplery i bufory uniformów gra bierze w domyślnym limicie WebGPU. Limit tekstur podnosi do możliwości karty
// (`GPU_REQUIRED_LIMITS` w Core3D), więc więcej niż 16 to tylko uwaga: na słabszej karcie taki shader nie powstanie.
const LIMITY = { samplery: 16, uniformy: 12 }, TEKSTURY = 16;

if (args.tryb) await zbuduj(args.tryb, args.out, !!args.walka);
else {
  const out = args.zapisz || args.out || '.tmp/wgsl/teraz';
  const wyniki = await Promise.all(tryby.map(tryb => new Promise(gotowe => {
    const p = spawn(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), '--tryb', tryb, '--out', out, ...(args.grunt ? ['--grunt'] : []), ...(args.walka ? ['--walka'] : [])], { stdio: ['ignore', 'pipe', 'pipe'] });
    let tekst = '';
    p.stdout.on('data', d => { tekst += d; });
    p.stderr.on('data', d => { tekst += d; });
    p.on('close', kod => gotowe({ tryb, kod, tekst }));
  })));
  let blad = false;
  for (const { tryb, kod, tekst } of wyniki) {
    if (kod) { blad = true; console.log(`${tryb}: budowa padła\n${tekst.split('\n').slice(-14).join('\n')}`); continue; }
    const { shadery, ms, cpu } = JSON.parse(readFileSync(`${out}/${tryb}.json`, 'utf8'));
    const ponad = Object.entries(shadery).filter(([, s]) => Object.entries(LIMITY).some(([k, max]) => s[k] > max));
    if (ponad.length) blad = true;
    console.log(`${tryb}: ${Object.keys(shadery).length} shaderów, budowa ${ms} ms, ponad limitem ${ponad.length}`);
    for (const [nazwa, s] of ponad) console.log(`  ${nazwa}: samplery ${s.samplery}, bufory uniformów ${s.uniformy}`);
    for (const [nazwa, s] of Object.entries(shadery)) if (s.tekstury > TEKSTURY) console.log(`  uwaga, ${nazwa}: ${s.tekstury} tekstur`);
    if (typeof args.wzor !== 'string' || args.grunt) continue;
    if (!existsSync(`${args.wzor}/${tryb}.json`)) { console.log('  brak we wzorcu'); continue; }
    const wzor = JSON.parse(readFileSync(`${args.wzor}/${tryb}.json`, 'utf8'));
    const rozne = [...new Set([...Object.keys(wzor.shadery), ...Object.keys(shadery)])]
      .filter(n => wzor.shadery[n]?.skrot !== shadery[n]?.skrot);
    if (wzor.cpu !== cpu) rozne.unshift('wysokości z CPU');
    if (rozne.length) blad = true;
    console.log(rozne.length ? `  różne od wzorca (${rozne.length}): ${rozne.join(', ')}` : '  zgodne ze wzorcem');
  }
  process.exitCode = blad ? 1 : 0;
}

async function zbuduj(tryb, out, walka = false) {
  mkdirSync(`${out}/${tryb}`, { recursive: true });
  const THREE = await import('three/webgpu');
  const { computeDrainage } = await import('../../src/3d/planetGen/planetGenDrainage.js');
  const { AMPLITUDY, probka, przygotujPole, stok, szum3D } = await import('../../src/game/planeta21/pole.js');
  const { PLACE_M, PLACE_T } = await import('../../src/data/formatTerenu.js');
  const { scenaPlanety } = await import('../../dema/planeta-seamless/planeta.js');

  // Mały glob z morzem, wyżynami i spływem.
  const R = 5675000, w = 256, h = 128, n = w * h;
  const szum = szum3D(7), km = new Float32Array(n), opad = new Float32Array(n);
  const heightM = new Int16Array(n), temp = new Uint8Array(n), moist = new Uint8Array(n);
  const kod = (v, Z) => Math.max(0, Math.min(255, Math.round((v - Z.lo) / (Z.hi - Z.lo) * 255)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const lat = Math.PI * ((y + 0.5) / h - 0.5), lon = 2 * Math.PI * (x + 0.5) / w, i = y * w + x;
    const a = -Math.cos(lat) * Math.cos(lon), b = Math.sin(lat), c = Math.cos(lat) * Math.sin(lon);
    const z = 5200 * stok(szum, a * 1.7, b * 1.7, c * 1.7) + 2600 * stok(szum, c * 5, a * 5, b * 5) + 500;
    const m = 0.35 + stok(szum, b * 3, c * 3, a * 3);
    heightM[i] = Math.round(z); km[i] = z / 1000;
    temp[i] = kod(1.05 - 1.5 * Math.abs(b) ** 2 - Math.max(0, z) * 0.00012, PLACE_T);
    moist[i] = kod(m, PLACE_M); opad[i] = 0.05 + Math.max(0, m);
  }
  const splyw = computeDrainage(km, opad, w, h, { seed: 21 });
  let p = przygotujPole({ width: w, height: h, data: splyw.data, stats: splyw.stats, uniforms: [w, h, 1, 21], heightM, temp, moist }, R, 21);

  if (tryb.startsWith('mars')) {
    // Mars w grze: globus z orbity, jeziora w kraterach, gęstszy pomiar i profil planety.
    const { PROFIL_MARSA } = await import('../../src/game/planeta21/profilMarsa.js');
    const W = 4 * w, H = 4 * h, wys = new Int16Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) wys[y * W + x] = 8 * Math.round(p.mapa[4 * ((y >> 2) * w + (x >> 2))] / 8);
    p.graniePomiaru = true; p.jeziora = new Uint16Array(n); p.jeziora[5000] = 900;
    p.rzezba = { wys, w: W, h: H };
    p.amplitudy = AMPLITUDY.map((a, i) => a * ([0, 0.05, 0.4][i] ?? 1));
    p.szczyt = 26000; p.profil = PROFIL_MARSA;
  }

  if (tryb.startsWith('ziemia')) {
    const { opisZiemi } = await import('../../src/game/planeta21/ziemia.js');
    const { graniePomiaru, profil, rzezba, amplitudy } = opisZiemi(0.16, true, tryb === 'ziemiaReguly');
    Object.assign(p, { graniePomiaru, profil, gryz: 0.16 });
    // Drobny pomiar: jedna tekstura dla kuli i gruntu, jak w `utworzZiemieLotu`.
    if (rzezba) Object.assign(p, { amplitudy, jeziora: new Uint16Array(n), rzezba: { w: rzezba.w, h: rzezba.h, wys: new Int16Array(rzezba.w * rzezba.h),
      tekstura: (await import('../../src/3d/planetaReguly/globZRegul.js')).zestawPlanety('ziemia').dane.tekstury[0] },
      gory: { ...(await import('../../src/game/planeta21/goryPomiaru.js')).rozpakujGory(Uint32Array.from({ length: 4 + 512 * 256 }, (_, i) => [0, 186, 44][i] ?? 0).buffer), karta: (await import('../../src/3d/planetaReguly/globZRegul.js')).zestawPlanety('ziemia').gory } });
  }

  const wenus = tryb === 'wenus' || tryb === 'wenusReguly', suchy = tryb === 'regolit' || wenus;
  if (suchy) {
    // Luna i Merkury: bez powietrza i cieczy. Nachylenia od równin po wyżyny, sama wysokość płaska.
    const { poleRegolitu } = await import('../../src/game/planeta21/regolit.js');
    const { PROFIL_LUNY } = await import('../../src/game/planeta21/profileRegolitu.js');
    const { CIALA_LOTU } = await import('../../src/game/planeta21/uklad.js');
    const { PROFIL_WENUS } = await import('../../src/game/planeta21/profilWenus.js'), dane = new Uint8Array(33 * n).map((_, i) => i < n ? i % 256 : 0).buffer;
    p = wenus ? poleRegolitu(dane, CIALA_LOTU.venus, PROFIL_WENUS) : poleRegolitu(dane, CIALA_LOTU.luna, PROFIL_LUNY);
  }

  const cpu = createHash('sha1');
  for (let i = 0; i < 6000; i++) {
    const lon = (i * 0.61803399 % 1) * 2 * Math.PI, lat = Math.asin(((i * 0.7548777) % 1) * 1.98 - 0.99);
    const s = probka(p, lon, lat, {}, i % 3 === 0 ? 10 ** (1 + i % 5) : 0);
    cpu.update(Object.keys(s).sort().filter(k => typeof s[k] === 'number').map(k => k + '=' + s[k]).join(';'));
  }

  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const buki = () => {
    const g = new THREE.BoxGeometry();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
    const odmiany = [0, 1, 2].map(i => ({ lod: [{ wezel: 'buk' }, { wezel: 'buk' }], srodekObrazka: [0, 0, 7 + i], bokObrazka: 18 + i }));
    return { manifest: { odmiany, impostory: { azymuty: 8, elewacje: [20, 50, 80] } }, geometrie: new Map([['buk', g]]),
      tekstury: { kora: new THREE.Texture(), liscie: new THREE.Texture(), imp: new THREE.Texture(), impN: new THREE.Texture() } };
  };
  // Prawdziwy zestaw z `assets/las`, tylko tekstury puste.
  const zestawLasu = async () => {
    const { rozpakujGestyLas } = await import('../../dema/planeta-seamless/gestyLas.js'), { readFileSync } = await import('node:fs'), b = readFileSync('assets/las/buk.bin');
    return rozpakujGestyLas(JSON.parse(readFileSync('assets/las/buk.json', 'utf8')), b.buffer.slice(b.byteOffset, b.byteOffset + b.length), { liscie: new THREE.Texture(), obrazki: new THREE.Texture(), obrazkiN: new THREE.Texture(), glebia: tryb === 'las' ? new THREE.Texture() : null });
  };
  const kamera = new THREE.PerspectiveCamera(51, 1.8, 1, R);
  const cel = new THREE.RenderTarget(1, 1, { type: THREE.FloatType });
  let model;
  const glebia = { tekstura: cel.texture, uzyta: false, warm(o) { model = o; this.uzyta = true; } };
  const t0 = performance.now();
  let s, dodatkowe;
  if (suchy) {
    const { scenaRegolitu } = await import('../../dema/planeta-seamless/scenaRegolitu.js');
    let zestaw = null;
    dodatkowe = [];
    if (tryb === 'wenusReguly') {
      const { kaflePlanety, zestawPlanety } = await import('../../src/3d/planetaReguly/globZRegul.js');
      zestaw = zestawPlanety('wenus');
      dodatkowe.push(kaflePlanety('wenus').kernel);
    }
    s = scenaRegolitu(p, kamera, null, { dzien: new THREE.Texture(), noc: new THREE.Texture(), poczatek: 145000, koniec: 245000 },
      wenus ? { mapyGruntu: {}, poziom: 3800, zestaw } : undefined);
    if (s.oslona) {
      // Pokrywa chmur i materiał okrętu we mgle.
      s.oslona.pokrywa.krok.warm({ renderer: { compute: k => dodatkowe.push(k) } });
      const { Fn, normalView, positionView, vec4, vec3 } = await import('three/tsl'), okret = new THREE.MeshBasicNodeMaterial();
      okret.name = 'okręt we mgle';
      okret.fragmentNode = Fn(() => s.oslona.widok(vec4(0.5), positionView, false, normalView, vec3(0.4)))();
      dodatkowe.push(new THREE.Mesh(new THREE.BoxGeometry(), okret));
    }
  } else if (tryb === 'demo') {
    s = scenaPlanety(p, null, false, null, buki(), kamera);
    dodatkowe = [s.promienie.wypiek, s.wypiekFrontow];
  } else if (tryb === 'cytadela') {
    const { oddzialywanie } = await import('../../dema/ladowanie-cytadeli/oddzialywanie.js');
    const { planetaLadowania, krokiPlanety } = await import('../../dema/ladowanie-cytadeli/planeta.js');
    const { PoleZabudowy } = await import('../../src/game/cityBuilder/terenBudowy.js');
    const { utworzTerenMiasta } = await import('../../dema/budowa-miasta/terenMiasta.tsl.js');
    const { mapaCieniaMiasta } = await import('../../dema/ladowanie-cytadeli/cienMiasta.js');
    // Bryła gazu za falą Iglicy jak w demie (`tunel.js`): zajmuje próbnik także w gruncie, a tam nie ma już zapasu.
    const { texture3D } = await import('three/tsl'), gaz = new THREE.Storage3DTexture(4, 4, 4);
    const efekty = oddzialywanie({ oslona: { r: 104 }, hamulce: [] }, R, { gaz: p => texture3D(gaz, p.div(576).add(0.5), 0) });
    const { nocPlanety } = await import('../../dema/ladowanie-cytadeli/nocPlanety.js');
    efekty.glebia = glebia;
    const { utworzSwiatloMiasta } = await import('../../dema/budowa-miasta/swiatloMiasta.js');
    const zabudowa = new PoleZabudowy(), cien = mapaCieniaMiasta(new THREE.DirectionalLight()), teren = utworzTerenMiasta(zabudowa, cien);
    const swiatlo = utworzSwiatloMiasta({ pole: zabudowa, wysokosci: teren.wysokosci, doMiasta: teren.U.doMiasta });
    const { utworzTuneleTerenu } = await import('../../dema/budowa-miasta/tuneleTerenu.tsl.js');
    const tunele = utworzTuneleTerenu(teren.U.doMiasta), hakiMiasta = teren.haki;
    teren.haki = l => tunele.haki(hakiMiasta(l));
    s = planetaLadowania(p, kamera, efekty, buki(), await zestawLasu(), () => cel, true, teren, nocPlanety(zabudowa, teren.U.doMiasta, swiatlo));
    s.scena.children[0].material.maskNode = tunele.pozaOtworem;     // jak w `start.js`: otwory także w gruncie z mniejszej rozdzielczości
    dodatkowe = [s.przelot.wypiek, s.wypiekFrontow];
    // Światło pożarów miasta: ta sama siatka świateł, którą w grze świecą wybuchy.
    const { swiatloPozarow } = await import('../../dema/budowa-miasta/ogienSwiatlo.js'), { LightGrid } = await import('../../src/3d/fx/lightGrid.js');
    const swiatloOgnia = swiatloPozarow({ core: { fx: { grid: new LightGrid() } }, planeta: s, kamera });
    swiatloOgnia.krok.warm({ renderer: { compute: k => dodatkowe.push(...k) } });
    tunele.przygotuj();
    tunele.ustaw([{ klucz: 't', p: [[-300, 0, 0], [300, 0, 0]], pol: 13, we: 7.5 }], { punkt: x => ({ z: 40 * Math.exp(-x * x / 16200), woda: 1e3 }) });
    dodatkowe.push(...tunele.grupa.children);
    for (const krok of krokiPlanety(s)) krok.warm({ renderer: { compute: k => dodatkowe.push(...[k].flat()) } });
    dodatkowe.push(model);
    // Promienie Słońca nad miastem: marsz z głębi kadru (MSAA jak w Core3D), filtr i odczyt w poście.
    const { utworzPromienieMiasta } = await import('../../dema/ladowanie-cytadeli/promienieMiasta.js'), { vec4 } = await import('three/tsl');
    const promienie = utworzPromienieMiasta({ cel: new THREE.RenderTarget(4, 4, { samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }), planeta: s, kamera, grunt: { cien, teren } });
    const post = new THREE.MeshBasicNodeMaterial();
    post.name = 'promienie w poście';
    post.fragmentNode = vec4(promienie.obraz(), 1);
    dodatkowe.push(...promienie.kernele, new THREE.Mesh(new THREE.PlaneGeometry(), post));
    // Pożar lasu po lądowaniu: płomienie wybierane na karcie, iskry i dym.
    const { utworzOgienLasu } = await import('../../dema/ladowanie-cytadeli/ogienLasu.js');
    const zapis = (elewacje, n) => ({ tekstura: Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }),
      opis: { klatek: n, kolumn: 16, klatka: [80, 128], fps: 30, wys: 14, szer: 7, glebia: 7, skok: 0.02, elewacje: elewacje.map(el => ({ el })) } });
    const ogien = utworzOgienLasu({ atlasy: { plomien: zapis([8, 34, 60, 84], 48), dym: { ...zapis([12], 16), opis: JSON.parse(readFileSync('assets/ogien/ogien.json', 'utf8')).atlasy.dym } }, planeta: s, ladowisko: efekty.ladowisko, srodek: () => new THREE.Vector3(), p, kamera });
    ogien.krok.warm({ renderer: { compute: k => dodatkowe.push(...k) } });
    dodatkowe.push(...ogien.grupa.children);
  } else {
    const { wirChmur } = await import('../../src/gra/planeta21/wirChmur.js');
    // Mapy globu z filtrem, jak w grze: bez niego three nie wiąże samplera i licznik jest zaniżony.
    const mapa = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); if (tryb.startsWith('ziemia')) t.minFilter = t.magFilter = THREE.LinearFilter; return t; };
    let zestaw = null;
    const jadraMarsa = [];
    if (tryb === 'marsReguly') {
      const { kaflePlanety, zestawPlanety } = await import('../../src/3d/planetaReguly/globZRegul.js');
      const { chmuryMarsa } = await import('../../src/3d/marsLot/chmuryMarsa.js');
      zestaw = zestawPlanety('mars');
      jadraMarsa.push(kaflePlanety('mars').kernel);
      chmuryMarsa().warm({ compute: k => jadraMarsa.push(k), backend: { generateMipmaps() {} } });
    }
    const globus = zestaw ? { poczatek: 145000, koniec: 245000 } : tryb === 'mars' || tryb.startsWith('ziemia') ? { dzien: mapa(), noc: mapa(), ...(tryb.startsWith('ziemia') ? { chmury: mapa() } : {}), poczatek: 145000, koniec: 245000 } : undefined;
    s = scenaPlanety(p, null, false, wirChmur({ R }, new THREE.Matrix4(), { mapa: { W: 0, H: 0 } }), buki(), kamera, null, true, true, glebia, globus, null, { zestaw, nowaTrawa: tryb === 'trawa' || tryb === 'las', gestyLas: tryb === 'las' ? await zestawLasu() : null });
    const jadra = (tryb.startsWith('ziemia') && await gruntZiemi(s, p, globus, tryb === 'ziemiaReguly')) || [];
    s.chmuryLotu.krok.warm({ renderer: { compute: k => jadra.push(k) } });
    for (const q of [s.trawaNowa, s.lasNowy]) q?.krok.warm({ renderer: { compute: k => jadra.push(...k) } });
    dodatkowe = [model, ...jadraMarsa, ...jadra, s.promienie.wypiek, s.przelot.wypiek, s.wypiekFrontow];
  }

  if (walka && tryb !== 'demo' && tryb !== 'cytadela') {
    const { walkaPlanety } = await import('../../dema/planeta-seamless/walkaTSL.js'), { LightGrid } = await import('../../src/3d/fx/lightGrid.js');
    const { cienWzgorz } = await import('../../dema/planeta-seamless/cienWzgorz.js');
    s.uniformy.walka = walkaPlanety(new LightGrid(), s.uniformy, cienWzgorz(s.wysokosc));
    dodatkowe.push(...s.uniformy.walka.wzgorza.kernele);
    for (const q of [s.trawaNowa, s.lasNowy]) q?.swiatlo.warm({ renderer: { compute: k => dodatkowe.push(...k) } });
  }

  if (s.uniformy && (glebia.uzyta || suchy)) {
    // Gra: grunt cieniowany w mniejszym celu i jego odczyt w kadrze.
    const { gruntWSkali } = await import('../../dema/planeta-seamless/gruntWSkali.js');
    const barwa = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType });
    let maly;
    const wSkali = gruntWSkali({ glebiaPlanety: () => ({ tekstura: barwa.texture, warm(o) { maly = o; } }) }, s.scena.children[0], s.uniformy, s.chmuryLotu?.naEkran);
    wSkali.krok.warm();
    dodatkowe.push(maly, wSkali.kadr);
  }

  // Numery buforów zależą od kolejności tworzenia węzłów w całym procesie.
  const ujednolic = kodShadera => {
    const nr = new Map();
    return kodShadera.replace(/NodeBuffer_\d+|bufferObject_\d+|StorageBuffer_\d+/g, t => {
      if (!nr.has(t)) nr.set(t, t.replace(/\d+/, '#' + nr.size));
      return nr.get(t);
    });
  };
  const shadery = {};
  let nr = 0;
  for (const o of args.grunt ? [s.scena.children[0]] : [...s.scena.children, ...dodatkowe]) {
    const t1 = performance.now();
    const b = renderer.backend.createNodeBuilder(o, renderer);
    if (o.material) { b.material = b.context.material = o.material; b.scene = s.scena; b.camera = kamera; }
    b.build();
    const plik = String(nr++).padStart(2, '0') + '-' + (o.name || o.material?.name || 'bez-nazwy').replace(/[^\w]+/g, '_');
    for (const [etap, surowy] of [['v', b.vertexShader], ['f', b.fragmentShader], ['c', b.computeShader]]) {
      if (!surowy) continue;
      const tekst = ujednolic(surowy), ile = r => (tekst.match(r) || []).length;
      if (/\b(NaN|Infinity|undefined)\b/.test(tekst)) throw new Error(`${plik}.${etap}: NaN albo undefined w kodzie`);
      writeFileSync(`${out}/${tryb}/${plik}.${etap}.wgsl`, tekst);
      shadery[`${plik}.${etap}`] = { skrot: createHash('sha1').update(tekst).digest('hex').slice(0, 12), znaki: tekst.length,
        ms: Math.round(performance.now() - t1), tekstury: ile(/var \w+ : texture_(?!storage)/g), samplery: ile(/var \w+ : sampler/g), uniformy: ile(/var<uniform>/g) };
    }
  }
  writeFileSync(`${out}/${tryb}.json`, JSON.stringify({ cpu: cpu.digest('hex'), ms: Math.round(performance.now() - t0), shadery }, null, 1));
}

// Dziura gryzu i grunt w barwach globu, jak w `utworzZiemieLotu`. Bez miasta, bo jego bryły powstają w workerze strony.
async function gruntZiemi(s, p, { dzien, noc, chmury }, zRegul = false) {
  const THREE = await import('three/webgpu');
  const { utworzGryz } = await import('../../src/3d/ziemiaLot/gryz3D.js');
  const { teksturaMasek, utworzGruntZOrbity } = await import('../../src/3d/ziemiaLot/gruntZOrbity.js');
  const { atmosferaPlanetyUniformy } = await import('../../src/3d/atmosferaPlanet.tsl.js');
  const { ATMOSFERY_PLANET } = await import('../../src/data/atmosferyPlanet.js');
  const { PLANET_MAPS } = await import('../../src/3d/planetMaps.js');
  const v = value => ({ value }), { strength, color, beta } = PLANET_MAPS.earthLot.haze, barwa = new THREE.Vector3(...color);
  const cialo = { cloudUniforms: { cloudTexture: v(chmury), uOpacity: v(0.62) }, uniforms: { uHazeStrength: v(strength), uHazeColor: v(barwa), uHazeBeta: v(new THREE.Vector3(...beta)), uBrightness: v(1.2),
    uSunIntensity: v(1), dayTexture: v(dzien), nightTexture: v(noc), normalTexture: v(Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })) },
    _atmGry: { uniforms: atmosferaPlanetyUniformy(ATMOSFERY_PLANET.earth), mgielka: { baza: barwa, mnoznik: 0.6 } } };
  const gryz = utworzGryz(p), Z = gryz.uniformy.pion;
  gryz.ustawRozmiar(p.gryz);
  if (zRegul) (await import('../../src/3d/planetaReguly/globZRegul.js')).kaflePlanety('ziemia');
  s.uniformy.zOrbity = utworzGruntZOrbity(cialo, p.R, gryz.spieczonyGrunt(Z), zRegul ? null : teksturaMasek(new Uint8Array(4), 1, 1),
    zRegul ? (await import('../../src/3d/planetaReguly/globZRegul.js')).zestawPlanety('ziemia') : null);
  gryz.wytnijGrunt(s.scena.children[0].material, Z);
  if (!zRegul) return;
  // Kula z reguł z chmurami silnika i dziurą gryzu.
  const { kaflePlanety, materialZRegul } = await import('../../src/3d/planetaReguly/globZRegul.js');
  const kula = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), materialZRegul('ziemia', { ...cialo.uniforms, uPlanetBloom: v(0), specularTexture: v(null), hasNightTexture: v(0), sunPosition: v(new THREE.Vector3()), uSpecular: v(1),
    uRingShadowStrength: v(0), uRingShadowRadius: v(0), uRingShadowReach: v(1), uRingShadowCenter: v(new THREE.Vector2()), uSunShadowRecv: v(0), uPitMode: v(0), uBite: v(new THREE.Vector4()) }));
  kula.name = kula.material.name = 'Ziemia z reguł — kula';
  s.uniformy.luna = (await import('../../src/3d/planetaReguly/globZRegul.js')).zestawPlanety('ziemia').luna;
  s.uniformy.zOrbity.wepnijPogode(s.przelot.pogoda, s.uniformy.obloki);
  gryz.wytnijKule(kula, { smuga: true, szczegol: s.uniformy.zOrbity.szczegolKuli, przed: s.uniformy.zOrbity.przedKula });
  const glebiaKuli = gryz.glebiaKuli(kula);
  s.scena.add(kula, glebiaKuli);
  return [kaflePlanety('ziemia').kernel];
}
