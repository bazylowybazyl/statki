// Profil CPU i czasy klatek ringu Terra Novy nad Planetą 21 w prawdziwej grze (`gra.html?planeta21=ring`).
// Własny serwer Vite (wolny port, nigdy 5173), Chrome headless z WebGPU w takcie monitora, niski priorytet.
//
//   node scripts/webgpu/ring21-profil.mjs [--out .tmp/ring21-profil] [--rozm 1600x900] [--podejscie MAGISTRALA]
//        [--baza 1] [--porcje 0] [--lot 8] [--postoj 5] [--limit 14]
//   node scripts/webgpu/ring21-profil.mjs --porownaj .tmp/ring21-profil-baza,.tmp/ring21-profil
//   node scripts/webgpu/ring21-profil.mjs --ab 1 [--okno 5] [--rundy 3]
// `--ab 1` — przebudowa list miasta NARAZ kontra W PORCJACH w jednym uruchomieniu gry: w locie z W, z dopalaczem
// i przy obrocie kamery tryby zmieniają się co `--okno` sekund (ABAB…), więc oba dostają to samo tło komputera
// (osobne przebiegi różniły się bardziej tłem niż trybem). Wynik: czas pracy klatki i zgubione klatki na tryb.
//
// Cztery fazy: postój z kamerą gry, lot z W, lot z dopalaczem, obrót kamery wolnej. Dla każdej: czasy klatek rAF
// (p50 / p95 / p99), ms CPU i GPU klatki z haka gry, rysunki oraz profil próbkowy V8 (czas własny po funkcjach
// i plikach, w ms na klatkę). `--baza 1` podaje pliki ringu zmienione względem HEAD w wersji z HEAD (wtyczka Vite
// czyta `git show`) — pomiar „przed” bez ruszania katalogu roboczego; bazę i wersję roboczą mierz PO KOLEI, przy
// tym samym obciążeniu komputera (mecz albo inny harness w tle podnosi wszystkie liczby ~3×).
// `--porcje 0` wyłącza przebudowę list miasta w porcjach (naraz, jak przed 2026-12-21) — A/B samych przycięć:
// patrz na `zgubione` (klatki dłuższe niż 1,5 mediany, czyli co najmniej jeden pominięty takt) i `najdluzsza`.
// Wynik: <out>/raport.json i zrzut każdej fazy. Kod 1 — błąd strony; 3 — limit czasu przebiegu.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs();
if (args.porownaj) { porownaj(String(args.porownaj).split(',')); process.exit(0); }
const out = join(repo, args.out || (args.baza ? '.tmp/ring21-profil-baza' : '.tmp/ring21-profil'));
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const pod = String(args.podejscie || 'MAGISTRALA');
mkdirSync(out, { recursive: true });
const HAK = 'window.__gra';
const raport = { czas: new Date().toISOString(), rozm: [W, H], pod, baza: !!args.baza, fazy: {}, bledy: [] };

let server, base;
if (args.baza) {
  const { createServer } = await import('vite');
  const zmienione = execFileSync('git', ['diff', '--name-only', 'HEAD', '--', 'src/3d/ringStocznia', 'src/game/ringStocznia', 'src/gra/stocznia', 'src/3d/swiatloKanalu.js'], { cwd: repo }).toString().split('\n').filter(Boolean);
  console.log('baza z HEAD dla:', zmienione.join(', ') || '(brak zmian)');
  const wtyczka = { name: 'ring21-baza-head', enforce: 'pre', load(id) {
    const p = id.split('?')[0].replace(/\\/g, '/');
    for (const z of zmienione) if (p.endsWith('/' + z)) return execFileSync('git', ['show', 'HEAD:' + z], { cwd: repo, maxBuffer: 1 << 26 }).toString();
    return null;
  } };
  server = await createServer({ root: repo, logLevel: 'error', plugins: [wtyczka], server: { port: 5700 + Math.floor(Math.random() * 60), strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } });
  await server.listen();
  base = `http://localhost:${server.httpServer.address().port}`;
} else ({ server, base } = await startVite(5700 + Math.floor(Math.random() * 60)));
const chrome = await startChrome({ width: W, height: H, takt: args.takt !== '0' });
// twardy limit przebiegu: zawieszony harness nie może trzymać Chrome z grą w pamięci
const limit = setTimeout(async () => { console.error('LIMIT CZASU'); try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } process.exit(3); }, (Number(args.limit) || 14) * 60000);
limit.unref();
// użytkownik może w tym czasie grać — drzewo Chrome narzędzia schodzi poniżej zwykłego priorytetu
execFile('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -match 'webgpu-cdp-' } | ForEach-Object { try { (Get-Process -Id $_.ProcessId).PriorityClass = 'BelowNormal' } catch {} }"], () => {});
const { cdp } = chrome;
await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 90000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await json(`${HAK}.runFrames(4)`); };

async function gotowosc(limitMs = 300000) {
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await ev(`(() => { const h = ${HAK}; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) return Date.now() - t0;
    if (Date.now() - t0 > limitMs) throw new Error('strona nie wstała');
    await sleep(500);
  }
}

// Czas własny funkcji z drzewa próbek profilu, zsumowany po funkcji i po pliku.
function podsumuj(profile) {
  const { nodes, samples, timeDeltas } = profile;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const self = new Map();
  for (let i = 0; i < samples.length; i++) self.set(samples[i], (self.get(samples[i]) || 0) + (timeDeltas[i] || 0));
  const fn = new Map(), plik = new Map();
  let razem = 0, idle = 0;
  for (const [id, us] of self) {
    const cf = byId.get(id).callFrame;
    const url = (cf.url || '').replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*$/, '');
    if (cf.functionName === '(idle)') { idle += us; continue; }
    razem += us;
    const kf = `${cf.functionName || '(anonim)'} @ ${url.split('/').slice(-2).join('/')}:${cf.lineNumber + 1}`;
    fn.set(kf, (fn.get(kf) || 0) + us);
    const kp = url || cf.functionName;
    plik.set(kp, (plik.get(kp) || 0) + us);
  }
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, +(v / 1000).toFixed(1)]);
  return { razemMs: +(razem / 1000).toFixed(1), idleMs: +(idle / 1000).toFixed(1), funkcje: top(fn, 45), pliki: top(plik, 60) };
}

async function faza(nazwa, sekundy, przed = null) {
  if (przed) await przed();
  await czekaj(600);
  // Odstępy klatek (rAF → rAF) zależą też od karty i taktu; czas PRACY klatki (wywołanie pętli gry w rAF) — tylko
  // od procesora: to on pokazuje przycięcia od przebudów. Pętla gry zamawia klatkę przez `requestAnimationFrame`,
  // więc podmiana opakowuje każde jej kolejne wywołanie.
  await ev(`(() => { const w = window; w.__kl = []; w.__praca = []; let p = performance.now(); w.__klStop = false;
    if (!w.__rafOryginal) { w.__rafOryginal = w.requestAnimationFrame.bind(w);
      w.requestAnimationFrame = (cb) => w.__rafOryginal((t) => { const a = performance.now(); cb(t); if (w.__praca && !w.__klStop) w.__praca.push(performance.now() - a); }); }
    const f = (t) => { w.__kl.push(t - p); p = t; if (!w.__klStop) w.__rafOryginal(f); }; w.__rafOryginal((t) => { p = t; w.__rafOryginal(f); }); })()`);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  const pr = [], t0 = Date.now();
  while (Date.now() - t0 < sekundy * 1000) { await sleep(250); pr.push(await json(`(() => { const k = ${HAK}.stats().klatka; return [k.gpuMs, k.cpuMs, k.fps, k.rysunki]; })()`)); }
  const { profile } = await cdp.send('Profiler.stop');
  const [kl, praca] = await json('(() => { window.__klStop = true; return [window.__kl, window.__praca]; })()');
  kl.sort((a, b) => a - b);
  praca.sort((a, b) => a - b);
  const qp = (p) => +(praca[Math.min(praca.length - 1, Math.floor(praca.length * p))] || 0).toFixed(2);
  const takt = 1000 / 240;
  const q = (p) => +(kl[Math.min(kl.length - 1, Math.floor(kl.length * p))] || 0).toFixed(2);
  const sr = (j) => +(pr.reduce((a, b) => a + b[j], 0) / pr.length).toFixed(3);
  const stan = await json(`(() => { const h = ${HAK}, s = h.stats(), o = h.stocznia.stan().obraz; return { gracz: s.gracz, miasto: o?.przesla?.miasto, przesla: o?.przesla && { instancje: o.przesla.instancje, trojkaty: Math.round(o.przesla.trojkaty) }, trojkatyKlatki: h.wnetrze.Core3D.lastFrameRenderInfo?.total?.triangles, bledy: s.bledy, sync: s.pipelineSync, syncNazwy: s.pipelineSyncNazwy }; })()`);
  const mediana = q(0.5), zgubione = kl.filter((v) => v > 1.5 * mediana).length, podwojne = kl.filter((v) => v > 2.5 * mediana).length;
  const w = raport.fazy[nazwa] = { sekundy, klatek: kl.length, klatkaMs: { p50: mediana, p95: q(0.95), p99: q(0.99), najdluzsza: +(kl[kl.length - 2] || 0).toFixed(2) },
    zgubione: { ponad15: zgubione, ponad25: podwojne, naSekunde: +(zgubione / sekundy).toFixed(1) },
    pracaMs: { p50: qp(0.5), p95: qp(0.95), p99: qp(0.99), p999: qp(0.999), max: qp(1), ponadTakt240: +(praca.filter((v) => v > takt).length / sekundy).toFixed(1), ponad6ms: +(praca.filter((v) => v > 6).length / sekundy).toFixed(1) }, gpuMs: sr(0), cpuMs: sr(1), fps: sr(2), rysunki: sr(3), stan, profil: podsumuj(profile) };
  await screenshotPng(cdp, join(out, `${nazwa}.png`));
  console.log(nazwa.padEnd(16), 'praca klatki', JSON.stringify(w.pracaMs), '| odstępy', JSON.stringify(w.klatkaMs), 'zgubione', JSON.stringify(w.zgubione), 'cpu', w.cpuMs, 'gpu', w.gpuMs, 'kl/s', w.fps, 'rysunki', w.rysunki, 'trójkąty', stan.trojkatyKlatki, 'pipeline sync', stan.sync);
}

// Okno pomiaru bez profilu: odstępy klatek i czas pracy każdej klatki (wywołanie pętli gry w rAF).
async function okno(sekundy) {
  await ev(`(() => { const w = window; w.__kl = []; w.__praca = []; let p = 0; w.__klStop = false;
    if (!w.__rafOryginal) { w.__rafOryginal = w.requestAnimationFrame.bind(w);
      w.requestAnimationFrame = (cb) => w.__rafOryginal((t) => { const a = performance.now(); cb(t); if (w.__praca && !w.__klStop) w.__praca.push(performance.now() - a); }); }
    const f = (t) => { if (p) w.__kl.push(t - p); p = t; if (!w.__klStop) w.__rafOryginal(f); }; w.__rafOryginal(f); })()`);
  await sleep(sekundy * 1000);
  const [kl, praca] = await json('(() => { window.__klStop = true; return [window.__kl, window.__praca]; })()');
  return { kl, praca };
}
function miary(zb, sekundy) {
  const kl = [...zb.kl].sort((a, b) => a - b), praca = [...zb.praca].sort((a, b) => a - b);
  const q = (t, p) => +(t[Math.min(t.length - 1, Math.floor(t.length * p))] || 0).toFixed(2);
  const med = q(kl, 0.5);
  return { klatek: kl.length, praca: { p50: q(praca, .5), p95: q(praca, .95), p99: q(praca, .99), p999: q(praca, .999), max: q(praca, 1) },
    ponad6ms: +(praca.filter((v) => v > 6).length / sekundy).toFixed(2), ponadTakt: +(praca.filter((v) => v > 1000 / 240).length / sekundy).toFixed(1),
    zgubione: +(kl.filter((v) => v > 1.5 * med).length / sekundy).toFixed(2), podwojne: +(kl.filter((v) => v > 2.5 * med).length / sekundy).toFixed(2), odstepP99: q(kl, .99), odstepMax: q(kl, 1) };
}

try {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&planeta21=ring&podejscieC=${pod}${args.query ? '&' + args.query : ''}` });
  raport.ladowanieMs = await gotowosc();
  console.log('gotowe po', raport.ladowanieMs, 'ms');
  if (args.ab) {
    const dl = Number(args.okno) || 5, rundy = Number(args.rundy) || 3;
    await czekaj(6000);   // rozbieg świata (pas asteroid liczy się w pierwszych sekundach)
    raport.ab = {};
    for (const [nazwa, przed] of [
      ['postój (kontrola tła)', async () => {}],
      ['lot z W', async () => { await json(`${HAK}.ustaw({ klawisze: ['KeyW'] })`); await czekaj(2500); }],
      ['lot z dopalaczem', async () => { await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'ShiftLeft'] })`); await czekaj(2500); }],
      ['obrót kamery 37°/s', async () => { await json(`${HAK}.ustaw({ klawisze: [] })`); await json(`${HAK}.kamera({ tryb: 'wolna', zoom: ${H / 6000}, kat: 80, przes: [0, 0, 600] })`);
        await ev(`(() => { const h = ${HAK}; let a = h.wnetrze.kam.az; window.__obr = setInterval(() => { a += 0.6; h.kamera({ az: a }); }, 16); })()`); await czekaj(1000); }]
    ]) {
      await przed();
      const zb = { naraz: { kl: [], praca: [] }, porcje: { kl: [], praca: [] } };
      for (let r = 0; r < rundy; r++) for (const tryb of r % 2 ? ['porcje', 'naraz'] : ['naraz', 'porcje']) {
        await json(`${HAK}.stocznia.porcje(${tryb === 'porcje'})`);
        await sleep(500);
        const o = await okno(dl);
        zb[tryb].kl.push(...o.kl); zb[tryb].praca.push(...o.praca);
      }
      const w = raport.ab[nazwa] = { naraz: miary(zb.naraz, dl * rundy), porcje: miary(zb.porcje, dl * rundy) };
      console.log(`\n== ${nazwa}`);
      for (const t of ['naraz', 'porcje']) { const m = w[t]; console.log(`  ${t.padEnd(7)} praca klatki p50 ${m.praca.p50} p95 ${m.praca.p95} p99 ${m.praca.p99} p99,9 ${m.praca.p999} max ${m.praca.max} ms | klatek/s: ponad 6 ms ${m.ponad6ms}, ponad takt 240 Hz ${m.ponadTakt} | odstępy: zgubione ${m.zgubione}/s, podwójne ${m.podwojne}/s, p99 ${m.odstepP99} ms, max ${m.odstepMax} ms (klatek ${m.klatek})`); }
    }
    await ev('clearInterval(window.__obr)');
    await json(`${HAK}.stocznia.porcje(true)`);
    const st = await json(`(() => { const s = ${HAK}.stats(); return { bledy: s.bledy, sync: s.pipelineSync }; })()`);
    raport.ab.stan = st;
    console.log('błędy gry', st.bledy.length, 'pipeline sync', st.sync);
    throw null;   // koniec trybu A/B — sprzątanie w finally
  }
  if (args.porcje === '0') console.log('przebudowa w porcjach:', await json(`${HAK}.stocznia.porcje(false)`));
  raport.porcje = args.porcje !== '0';
  await czekaj(3000);
  await faza('1-postoj', Number(args.postoj) || 5);
  await faza('2-lot-W', Number(args.lot) || 8, async () => { await json(`${HAK}.ustaw({ klawisze: ['KeyW'] })`); await czekaj(1500); });
  await faza('3-lot-dopalacz', Number(args.lot) || 8, async () => { await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'ShiftLeft'] })`); await czekaj(1500); });
  await json(`${HAK}.ustaw({ klawisze: [] })`);
  await faza('4-obrot-kamery', 5, async () => {
    await json(`${HAK}.kamera({ tryb: 'wolna', zoom: ${H / 6000}, kat: 80, przes: [0, 0, 600] })`);
    await ev(`(() => { const h = ${HAK}; let a = h.wnetrze.kam.az; window.__obr = setInterval(() => { a += 0.6; h.kamera({ az: a }); }, 16); })()`);
  });
  await ev('clearInterval(window.__obr)');
} catch (e) {
  if (e !== null) { raport.bledy.push(String(e?.stack || e)); console.error(e); }
} finally {
  raport.logi = (chrome.logs || []).filter((l) => /error|exception/i.test(l)).slice(0, 40);
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close();
  await server.close();
}
console.log('raport', join(out, 'raport.json'));
process.exit(raport.bledy.length ? 1 : 0);

// Zestawienie dwóch raportów (katalogi względem repo): czasy klatek i ms na klatkę w grupach plików.
function porownaj(katalogi) {
  const [A, B] = katalogi.map((d) => JSON.parse(readFileSync(join(repo, d, 'raport.json'), 'utf8')));
  const GRUPY = [
    ['wysyłka buforów (writeBuffer)', /^writeBuffer/],
    ['kod natywny przeglądarki ((program))', /^\(program\)/],
    ['three', /vite-deps|node_modules/],
    ['ring: ruch uliczny, piesi, tabor', /transport21|ruchUlic21|piesi21|tabor21|oprawy21|ruchPromow21|bramy21/],
    ['ring: rama i przekrój miasta', /daneDzielnic21|dzielnice21/],
    ['ring: miasto, nawierzchnia, przęsła', /metropolia21|nawierzchnia21|przesla21|klockiStoczni3D|montazTN|orbita21|tabliceBram21|lukTN|gra\/stocznia/]
  ];
  for (const k of Object.keys(A.fazy)) {
    const a = A.fazy[k], b = B.fazy[k];
    if (!b) continue;
    if (a.pracaMs && b.pracaMs) console.log(`\n== ${k}: PRACA klatki (CPU) p50 ${a.pracaMs.p50} → ${b.pracaMs.p50} ms, p99 ${a.pracaMs.p99} → ${b.pracaMs.p99}, p99,9 ${a.pracaMs.p999} → ${b.pracaMs.p999}, max ${a.pracaMs.max} → ${b.pracaMs.max}; klatek ponad takt 240 Hz na sekundę ${a.pracaMs.ponadTakt240} → ${b.pracaMs.ponadTakt240}, ponad 6 ms ${a.pracaMs.ponad6ms} → ${b.pracaMs.ponad6ms}`);
    if (a.zgubione && b.zgubione) console.log(`\n== ${k}: zgubione klatki na sekundę ${a.zgubione.naSekunde} → ${b.zgubione.naSekunde}, w tym podwójne ${a.zgubione.ponad25} → ${b.zgubione.ponad25} (z ${a.klatek} i ${b.klatek}), najdłuższa ${a.klatkaMs.najdluzsza} → ${b.klatkaMs.najdluzsza} ms`);
    console.log(`\n== ${k}: klatka p50 ${a.klatkaMs.p50} → ${b.klatkaMs.p50} ms, p95 ${a.klatkaMs.p95} → ${b.klatkaMs.p95}, p99 ${a.klatkaMs.p99} → ${b.klatkaMs.p99}; CPU klatki ${a.cpuMs} → ${b.cpuMs} ms, GPU ${a.gpuMs} → ${b.gpuMs} ms, ${a.fps} → ${b.fps} kl/s, rysunki ${a.rysunki} → ${b.rysunki}`);
    const na = (f, re) => f.profil.pliki.filter(([n]) => re.test(n)).reduce((s, [, v]) => s + v, 0) / f.klatek;
    for (const [n, re] of GRUPY) console.log('   ', n.padEnd(40), na(a, re).toFixed(2).padStart(6), '→', na(b, re).toFixed(2).padStart(6), 'ms/klatkę');
    console.log('   ', 'cały wątek strony'.padEnd(40), (a.profil.razemMs / a.klatek).toFixed(2).padStart(6), '→', (b.profil.razemMs / b.klatek).toFixed(2).padStart(6), 'ms/klatkę');
  }
}
