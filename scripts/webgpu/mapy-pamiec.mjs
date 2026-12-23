// Pamięć gry (`gra.html`) z podziałem: procesy Chrome, tekstury i bufory karty, zdekodowane obrazy, sterta strony, a do tego
// kadry planet i przestoje klatek w podróży. Jedno wczytanie gry na przebieg.
//   node scripts/webgpu/mapy-pamiec.mjs [--out .tmp/mapy-pamiec/x] [--sceny pamiec,kadry,ab,podroze] [--ciala earth,mars,…]
//     [--cele mars,saturn] [--width 1920 --height 1080] [--f2 id=wartosc,…]
// pamiec  — po załadowaniu: prywatna pamięć procesów, podział z Chrome (memory-infra), żywe tekstury wg rozmiaru i nazwy, obrazy
//           (ImageBitmap) niezwolnione przez kod, bufory JS
// kadry   — każde ciało z 6 i 2 promieni od strony Słońca, świat w pauzie, stały kąt doby: do porównania dwóch wersji kodu
//           (`porownaj.mjs`)
// ab      — to samo ciało na mapach 2048 / 4096 i na pełnych, z odległości progu każdego stopnia, bez HUD-u, sama tarcza: różnica ma być taka jak między dwoma
//           zrzutami pełnej (szum: ruch ringu i powietrza)
// podroze — TRAVEL TO do `--cele`: czas wejścia pełnych map wobec dolotu, najdłuższe odstępy klatek, pamięć po dolocie. `--stale 1`: wszystkie
//           mapy pełne przez cały czas, bez wczytywania w locie (odniesienie dla klatek).
// Czeka w kolejce Chrome i na wolną pamięć (`HULLFALL_CHROME_MAX=1`).
// Kod wyjścia 1: błąd strony, pipeline kompilowany w klatce, podróż bez przylotu, różnica w `ab`.
process.env.HULLFALL_CHROME_MAX ??= '1';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor, sleep } from './wspolne.mjs';
import { readPng } from './png.mjs';

const args = parseArgs(), out = args.out || '.tmp/mapy-pamiec/x', sceny = String(args.sceny || 'pamiec').split(',');
const W = Number(args.width || 1920), H = Number(args.height || 1080), MB = 1048576;
mkdirSync(out, { recursive: true });

/** Zaczepy przed kodem strony: żywe zasoby karty i obrazy, których nikt nie zamknął. */
const ZACZEPY = `(() => {
  const B = { r8unorm: 1, r8uint: 1, rg8unorm: 2, r16float: 2, depth16unorm: 2, rg16float: 4, rgba16float: 8, rg32float: 8, 'depth32float-stencil8': 8, rgba32float: 16 };
  const bajty = f => /^bc[14]/.test(f) ? 0.5 : f.startsWith('bc') ? 1 : B[f] ?? 4;
  const P = window.__pam = { zywe: new Map(), obrazy: new Map(), nr: 0 };
  const ct = GPUDevice.prototype.createTexture, cb = GPUDevice.prototype.createBuffer;
  const pilnuj = (r, wpis) => { const id = ++P.nr; P.zywe.set(id, wpis); const d = r.destroy; r.destroy = function () { P.zywe.delete(id); return d.call(this); }; return r; };
  GPUDevice.prototype.createTexture = function (o) { const t = ct.call(this, o); let n = 0;
    for (let m = 0; m < t.mipLevelCount; m++) n += Math.max(1, t.width >> m) * Math.max(1, t.height >> m) * (t.dimension === '3d' ? Math.max(1, t.depthOrArrayLayers >> m) : t.depthOrArrayLayers);
    return pilnuj(t, ['T', n * bajty(t.format) * t.sampleCount, o.label || '', t.width + 'x' + t.height + (t.depthOrArrayLayers > 1 ? 'x' + t.depthOrArrayLayers : '') + ' ' + t.format]); };
  GPUDevice.prototype.createBuffer = function (o) { return pilnuj(cb.call(this, o), ['B', o.size, o.label || '', 'użycie ' + o.usage]); };
  const cib = window.createImageBitmap, zamknij = ImageBitmap.prototype.close, nr = new WeakMap();
  const zniknal = new FinalizationRegistry(id => P.obrazy.delete(id));
  window.createImageBitmap = async function (...a) { const b = await cib.apply(this, a), id = ++P.nr; nr.set(b, id); zniknal.register(b, id); P.obrazy.set(id, [b.width, b.height]); return b; };
  ImageBitmap.prototype.close = function () { P.obrazy.delete(nr.get(this)); return zamknij.call(this); };
})()`;

/** Prywatna pamięć procesów Chrome tego przebiegu [MB]. */
function procesy() {
  const t = execFileSync('powershell', ['-NoProfile', '-Command', `$p=@(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'"); $g=$p|?{$_.ParentProcessId -eq ${process.pid}}; $p|?{$_.ParentProcessId -in $g.ProcessId}|%{ $t=if($_.CommandLine -match '--type=([a-z-]+)'){$matches[1]}; '{0}={1}' -f $t,[math]::Round($_.PrivatePageCount/1MB) }`], { encoding: 'utf8' });
  const r = {};
  for (const l of t.trim().split(/\r?\n/)) { const [k, v] = l.split('='); r[k] = Math.max(r[k] || 0, Number(v)); }
  return { strona: r.renderer, karta: r['gpu-process'] };
}

const { server, base } = await startVite(Number(args.port || 5701));
const chrome = await startChrome({ width: W, height: H, extraArgs: ['--disable-features=BackForwardCache'] });
const t00 = Date.now(), { cdp } = chrome, logs = await attachLogs(chrome);
const js = (s, ms = 90000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const raport = { sceny: {}, adres: args.f2 || '' };
let zle = 0;
const blad = (...a) => { zle++; console.error('ŹLE', ...a); };
const zrzut = (n) => screenshotPng(cdp, join(out, n + '.png'));

/** Podział pamięci z samego Chrome: [proces][zasobnik] w MB (`disabled-by-default-memory-infra`). */
async function podzialChrome() {
  const zdarzenia = [];
  let koniec;
  const gotowe = new Promise((ok) => { koniec = ok; });
  cdp.on((m) => { if (m.method === 'Tracing.dataCollected') zdarzenia.push(...m.params.value); if (m.method === 'Tracing.tracingComplete') koniec(); });
  await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['disabled-by-default-memory-infra'], excludedCategories: ['*'], memoryDumpConfig: { triggers: [] } } });
  await cdp.send('Tracing.requestMemoryDump', { deterministic: false, levelOfDetail: 'detailed' });
  await cdp.send('Tracing.end');
  await Promise.race([gotowe, sleep(20000)]);
  const nazwy = {}, wynik = {};
  for (const e of zdarzenia) if (e.name === 'process_name') nazwy[e.pid] = e.args.name;
  for (const e of zdarzenia) {
    const a = e.ph === 'v' && e.args?.dumps?.allocators;
    if (!a) continue;
    const w = wynik[nazwy[e.pid] || e.pid] ??= {};
    for (const [k, v] of Object.entries(a)) { const n = parseInt(v.attrs?.size?.value ?? '0', 16) / MB; if (n >= 24 && k.split('/').length <= 4) w[k] = Math.round(n); }
  }
  return wynik;
}
const zywe = () => js(`const g = {}; let T = 0, B = 0;
  for (const [t, n, l, o] of window.__pam.zywe.values()) { if (t === 'T') T += n; else B += n; const k = o + (l ? ' · ' + l : ''); (g[k] ??= [0, 0]); g[k][0] += n; g[k][1]++; }
  const o = {}; let O = 0; for (const [w, h] of window.__pam.obrazy.values()) { O += w * h * 4; const k = w + 'x' + h; o[k] = (o[k] || 0) + 1; }
  const m = n => Math.round(n / 1048576);
  return { tekstury: m(T), bufory: m(B), obrazyMB: m(O), obrazy: Object.entries(o).sort((a, b) => parseInt(b[0]) - parseInt(a[0])).slice(0, 14),
    mapy8K: [...window.__pam.zywe.values()].filter(w => w[0] === 'T' && w[3].startsWith('8192x4096')).length,
    lista: Object.entries(g).sort((a, b) => b[1][0] - a[1][0]).slice(0, 45).map(([k, v]) => [m(v[0]), v[1], k]) }`);

/** Różnica dwóch zrzutów w środkowym kwadracie (tarcza ciała): największa na kanał, średnia i odsetek pikseli różnych o więcej niż 2 / 255. */
function roznica(a, b) {
  const A = readPng(join(out, a + '.png')), B = readPng(join(out, b + '.png')), bok = Math.round(A.height * 0.3), x0 = (A.width - bok) >> 1, y0 = (A.height - bok) >> 1;
  let max = 0, ile = 0, suma = 0;
  for (let y = y0; y < y0 + bok; y++) for (let x = x0; x < x0 + bok; x++) {
    const i = (y * A.width + x) * 4, m = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]));
    if (m > max) max = m; if (m > 2) ile++; suma += m;
  }
  return { max, srednia: +(suma / bok / bok).toFixed(4), pct: +(100 * ile / bok / bok).toFixed(3) };
}

/**
 * Okręt `d` promieni od środka ciała `id`, kamera patrzy na jego środek. Planety stoją ciasno, więc miejsce wybiera się tak, żeby nic nie
 * zasłaniało tarczy i żeby okręt nie wypadł przy innym ciele. Zaczyna od strony Słońca, potem obraca się i podnosi nad płaszczyznę.
 */
async function staw(id, d) {
  const kule = raport.kule ??= await js('return h.kule()'), k = kule.find((c) => c.id === id), s = kule.find((c) => c.id === 'sun'), kat0 = Math.atan2(k.y - s.y, s.x - k.x);
  let naj = null;
  for (const w of [0, 0.5, 0.9]) for (const o of [0.7, -0.7, 1.1, -1.1, 0.3, -0.3]) {
    const p = [Math.cos(kat0 + o) * Math.cos(w) * d * k.R, Math.sin(kat0 + o) * Math.cos(w) * d * k.R, Math.sin(w) * d * k.R];
    let luz = Infinity;                                                          // odstęp innych ciał [ich promienie] od okrętu i od linii wzroku
    for (const c of kule) {
      if (c === k) continue;
      const q = [c.x - k.x, k.y - c.y, 0], t = Math.max(0, Math.min(1, (q[0] * p[0] + q[1] * p[1]) / (d * k.R) ** 2)), e = [q[0] - p[0] * t, q[1] - p[1] * t, -p[2] * t];
      luz = Math.min(luz, (Math.hypot(...e) - k.R * (1 - t)) / c.R, Math.hypot(q[0] - p[0], q[1] - p[1], p[2]) / c.R / 2);
    }
    if (!naj || (naj.luz < 1.2 && luz > naj.luz)) naj = { p, luz };
  }
  if (naj.luz < 1.02) blad(`${id} z ${d.toFixed(2)} R: coś zasłania ciało`, naj.luz.toFixed(2));
  const [x, y, z] = naj.p, az = -Math.atan2(-x, -y) * 180 / Math.PI, kat = Math.min(88, Math.atan2(Math.hypot(x, y), z) * 180 / Math.PI);
  await js(`h.ustaw({pauza:false}); await h.ustawGracza('${id}',${x},${y},${z},0); await h.runFrames(8); h.ustaw({pauza:true});
    h.kamera({tryb:'wolna',az:${az},kat:${kat},przes:[0,0,0],zoom:innerHeight/6000}); await h.runFrames(6);`);
  // stały kąt doby i chmur: dwa przebiegi pokazują tę samą stronę ciała
  await js(`for (const e of window._entities) if (e.data?.id === '${id}') { e._spinY = e._cloudSpinY = 1; } await h.runFrames(4);`);
}

try {
  const f2 = args.f2 ? '?' + String(args.f2).split(',').map((p) => p.split('=').map(encodeURIComponent).join('=')).join('&') : '';
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: ZACZEPY });
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html${f2}` });
  let szczyt = { strona: 0, karta: 0 }, czekamy = true;
  const mierz = (async () => { while (czekamy) { try { const p = procesy(); szczyt = { strona: Math.max(szczyt.strona, p.strona || 0), karta: Math.max(szczyt.karta, p.karta || 0) }; } catch { /* proces jeszcze wstaje */ } await sleep(1500); } })();
  const jest = await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 300000);
  czekamy = false; await mierz;
  if (!jest) throw new Error('Gra nie wystartowała');
  const e = await js('return h.error');
  if (e) throw new Error('Gra: ' + e);
  // hak modułu map (wersja kodu bez niego mierzy się tak samo)
  await js("try { const m = await import('/src/3d/mapyPlanet.js'); window.__mapyPlanet = m.mapyPlanet.narzedzia(); } catch { /* stara wersja */ }");
  raport.wczytanie = { s: (Date.now() - t0) / 1000, szczytMB: szczyt };
  console.log('wczytane', JSON.stringify(raport.wczytanie));

  if (sceny.includes('pamiec')) {
    // mapy dochodzą też po odsłonięciu gry: czekamy, aż kolejka wysyłek na kartę opustoszeje
    await js('for (let i = 0; i < 400 && (window.Core3D._textureUploadQueue.length || window.__mapyPlanet?.wToku?.()); i++) await new Promise(r => setTimeout(r, 50)); await h.runFrames(20)');
    await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await sleep(2500);
    const w = raport.sceny.pamiec = { procesy: procesy(), sterta: await cdp.send('Runtime.getHeapUsage'), karta: await zywe() };
    console.log('procesy MB', JSON.stringify(w.procesy), '| tekstury', w.karta.tekstury, 'bufory', w.karta.bufory, '| map 8K', w.karta.mapy8K,
      '| obrazy', w.karta.obrazyMB, JSON.stringify(w.karta.obrazy), '| ArrayBuffer', Math.round(w.sterta.backingStorageSize / MB), 'sterta', Math.round(w.sterta.usedSize / MB));
    w.chrome = await podzialChrome();
    for (const [p, z] of Object.entries(w.chrome)) if (/Renderer|GPU/.test(p)) console.log(p, JSON.stringify(Object.entries(z).sort((a, b) => b[1] - a[1]).slice(0, 26)));
    for (const x of w.karta.lista.slice(0, 24)) console.log(String(x[0]).padStart(5), 'MB', String(x[1]).padStart(4), x[2]);
    await zrzut('00-start');
  }
  const ciala = String(args.ciala || 'earth,mars,mercury,venus,luna,jupiter,saturn,uranus,neptune').split(',');
  if (sceny.includes('kadry')) for (const id of ciala) for (const d of String(args.odleglosci || '6,2').split(',').map(Number)) {
    await staw(id, d);
    await js('for (let i = 0; i < 300 && window.__mapyPlanet && !window.__mapyPlanet.gotowe(); i++) await new Promise(r => setTimeout(r, 50)); await h.runFrames(6)');
    await zrzut(`10-${id}-${d}R`);
  }
  if (sceny.includes('ab')) {
    const w = raport.sceny.ab = [];
    await js("document.body.classList.add('bez-hud'); h.pokazGracza(false)");
    for (const szer of [2048, 4096]) {
      const d = await js(`return window.__mapyPlanet.progR(${szer})`);
      for (const id of ciala) {
        await staw(id, d);
        const n = (x) => `20-${id}-${szer}-${x}`;
        await js(`await window.__mapyPlanet.wymus('${id}',8192); await h.runFrames(4)`); await zrzut(n('pelna')); await js('await h.runFrames(4)'); await zrzut(n('pelna2'));
        await js(`await window.__mapyPlanet.wymus('${id}',${szer}); await h.runFrames(4)`); await zrzut(n('mala'));
        await js(`await window.__mapyPlanet.wymus('${id}',0)`);
        const r = { id, szer, promieni: +d.toFixed(2), szum: roznica(n('pelna'), n('pelna2')), mala: roznica(n('pelna'), n('mala')) };
        w.push(r); console.log('ab', JSON.stringify(r));
        if (r.szum.max > 8) blad('kadr zmienia się sam, porównanie nic nie mówi', id, szer);
        if (r.mala.max > r.szum.max + 2) blad('mniejsza mapa różni się od pełnej', id, szer);
      }
    }
    await js("document.body.classList.remove('bez-hud'); h.pokazGracza(true)");
  }
  if (sceny.includes('podroze')) {
    const w = raport.sceny.podroze = [];
    if (args.stale) await js("for (const c of window.__mapyPlanet.stan().ciala) await window.__mapyPlanet.wymus(c.id, 8192)");
    // Kolejka karty najwyżej cztery klatki w przód, klatka co najmniej co 8 ms. Odstępy to starty kolejnych klatek GRY, a przy każdym czas
    // wątku strony w tej klatce i to, co się w niej działo.
    await js(`const C=window.Core3D, q=C.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[], K=window.__kl={max:[],ost:0}; let ost=0;
      window.requestAnimationFrame=f=>raf(async()=>{ if(konce.length>=4) await konce.shift(); const z=8+ost-performance.now(); if(z>0) await new Promise(r=>setTimeout(r,z));
        const t=ost=performance.now(), p=C.gpuFrameId, M=window.__mapyPlanet?.stan(); f(t);
        if(C.gpuFrameId!==p){ konce.push(q.onSubmittedWorkDone()); if(K.ost) K.max.push([t-K.ost,performance.now()-t,M?.praca||'',h.naped.stan()?.podroz?.etap||'',h.planeta21.wymiana()?.wToku?.praca||'']); K.ost=t; } });
      await h.runFrames(5)`);
    for (const id of String(args.cele || 'mars,saturn,earth').split(',')) {
      await js("window.__kl.max.length=0; h.ustaw({pauza:false,klawisze:[]}); h.kamera({tryb:'gra',zoom:0.19}); await h.runFrames(10)");
      const przed = await js('return h.stats().pipelineSync'), t = Date.now();
      await js(`await h.naped.lec('${id}')`);
      const r = { id }; let p = null;
      while (Date.now() - t < 200000) {
        p = await js(`await h.runFrames(3); const M=window.__mapyPlanet; return {lot:!!h.naped.stan()?.podroz, pelne: M ? M.pelne('${id}') : true}`);
        if (p.pelne && r.mapyS === undefined) r.mapyS = (Date.now() - t) / 1000;
        if (!p.lot && Date.now() - t > 1500) { r.dolotS ??= (Date.now() - t) / 1000; if (p.pelne) break; if ((Date.now() - t) / 1000 - r.dolotS > 20) break; }
      }
      r.sync = (await js('return h.stats().pipelineSync')) - przed;
      r.klatki = await js(`const a=window.__kl.max.slice(), q=(b,p)=>{const s=b.sort((x,y)=>x-y); return s.length ? +s[Math.floor(p*(s.length-1))].toFixed(1) : null}, ms=x=>+x.toFixed(1);
        const op=b=>({ile:b.length, odstep:[.5,.95,.99,1].map(p=>q(b.map(x=>x[0]),p)), strona:[.5,.95,.99,1].map(p=>q(b.map(x=>x[1]),p))});
        return {wszystkie:op(a), mapyWToku:op(a.filter(x=>x[2])), bezMap:op(a.filter(x=>!x[2])), najdluzsze:a.sort((x,y)=>y[0]-x[0]).slice(0,8).map(([d,c,m,e,w])=>[ms(d),ms(c),m,e,w])}`);
      await sleep(1500); r.pamiec = procesy(); { const z = await zywe(); r.tekstury = z.tekstury; r.mapy8K = z.mapy8K; r.obrazyMB = z.obrazyMB; }
      await zrzut(`30-${id}-przylot`);
      w.push(r); console.log('podróż', JSON.stringify(r));
      if (!r.dolotS || r.sync) blad('podróż', id);
    }
  }
  const s = await js('return h.stats()');
  raport.sync = s.pipelineSync; raport.bledy = [...new Set([...s.bledy, ...logs.errors()])];
  if (await js('return !!window.__mapyPlanet')) { raport.mapy = await js('return window.__mapyPlanet.stan()'); console.log('mapy', JSON.stringify(raport.mapy)); }
  if (raport.sync) blad('pipeline w klatce', raport.sync, s.pipelineSyncNazwy);
  if (raport.bledy.length) blad(raport.bledy.slice(0, 8).join('\n'));
} catch (e) { blad(e.stack, logs.errors().slice(0, 8)); } finally {
  raport.s = (Date.now() - t00) / 1000;
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close(); await server.close();
}
console.log('koniec', raport.s, 's, źle:', zle);
process.exit(zle ? 1 : 0);
