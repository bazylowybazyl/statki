// Poziomy szczegółowości zabudowy ringu Terra Novy nad Planetą 21 — zrzuty, przeskoki i koszt na karcie (gra w Chrome).
//
//   node scripts/webgpu/ring21-lod.mjs [--out .tmp/ring21-lod] [--rozm 2560x1440] [--podejscia DZIELNICA,ULICE]
//        [--odleglosci 1500,3000,6000] [--krok 200] [--maski 1] [--abgpu 1] [--rundy 3] [--baza 1] [--wymus s|0|1|2]
//
// Dla każdego podejścia F2: zrzut ujęcia startowego i tej samej kamery z podanych odległości oka od celu, liczby
// instancji i trójkątów na siatkę, mediana i minimum czasu karty z 20 próbek. Wysokość kadru ustawia progi
// (`lodDomow21.js` liczy je z wielkości na ekranie) — mierz w wysokości, w której gra użytkownik (1440 wierszy).
//   --krok <m>   SPRAWDZIAN PRZESKOKU: dwa zrzuty tej samej kamery — listy z oka i z oka bliżej o <m> metrów
//                (`lod.oko`), czyli sam krok przebudowy list bez ruchu obrazu. Wynik: odsetek pikseli zmienionych
//                o > 8 / 255 obok szumu tła (dwa zrzuty bez kroku: jadące auta, chmury). Przenikanie postaci ma
//                dawać różnicę na poziomie szumu; mapa różnic w `<ujęcie>-krok-mapa.png` pokazuje, co przeskakuje.
//   --maski 1    zrzuty z wygaszoną jedną listą domów (bryły, modele dalekie, średnie, pełne) — gdzie w kadrze jest
//                który poziom.
//   --abgpu 1    CZAS KARTY NA ZMIANĘ w jednym uruchomieniu: zwykły wybór / same bryły / bez par przenikania /
//                wszystkie pary (`--rundy` okien po ~1,5 s na tryb). Tło komputera trafia po równo do każdego trybu —
//                osobne przebiegi różnią się bardziej tłem niż trybem. Wynik bierz z przebiegu, w którym mediana
//                i dolny decyl są blisko siebie (karta wolna).
//   --baza 1     pliki ringu zmienione względem HEAD podawane w wersji z HEAD (stan sprzed zmian w tych samych
//                ujęciach, bez ruszania katalogu roboczego); bez `--krok`, `--abgpu` i `--wymus` (HEAD może nie mieć haka).
//   --wymus      wszystkie domy w jednej postaci (porównanie barw i wyglądu postaci w tym samym kadrze).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
import { readPng, writePng } from './png.mjs';

const args = parseArgs();
const out = join(repo, args.out || (args.baza ? '.tmp/ring21-lod-baza' : '.tmp/ring21-lod'));
const [W, H] = String(args.rozm || '2560x1440').split('x').map(Number);
const PODEJSCIA = String(args.podejscia || 'DZIELNICA,ULICE').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const HAK = 'window.__gra', LOD = `${HAK}.stocznia.miasto().lod`;
const raport = { czas: new Date().toISOString(), rozm: [W, H], baza: !!args.baza, widoki: {}, bledy: [] };

let server, base;
if (args.baza) {
  const { createServer } = await import('vite');
  const zmienione = execFileSync('git', ['diff', '--name-only', 'HEAD', '--', 'src/3d/ringStocznia', 'src/gra/stocznia/modul.js'], { cwd: repo }).toString().split('\n').filter(Boolean);
  console.log('baza z HEAD dla:', zmienione.join(', ') || '(brak zmian)');
  const wtyczka = { name: 'ring21-lod-baza-head', enforce: 'pre', load(id) {
    const p = id.split('?')[0].replace(/\\/g, '/');
    for (const z of zmienione) if (p.endsWith('/' + z)) return execFileSync('git', ['show', 'HEAD:' + z], { cwd: repo, maxBuffer: 1 << 26 }).toString();
    return null;
  } };
  server = await createServer({ root: repo, logLevel: 'error', plugins: [wtyczka], server: { port: 5760 + Math.floor(Math.random() * 30), strictPort: false, hmr: false, watch: { ignored: ['**/*'] } } });
  await server.listen();
  base = `http://localhost:${server.httpServer.address().port}`;
} else ({ server, base } = await startVite(5760 + Math.floor(Math.random() * 30)));
const chrome = await startChrome({ width: W, height: H, takt: args.takt !== '0' });
// twardy limit przebiegu: zawieszony harness nie może trzymać Chrome z grą w pamięci
const limit = setTimeout(async () => { console.error('LIMIT CZASU'); try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } process.exit(3); }, (Number(args.limit) || 14) * 60000);
limit.unref();
// użytkownik może w tym czasie grać — drzewo Chrome narzędzia schodzi poniżej zwykłego priorytetu
execFile('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -match 'webgpu-cdp-' } | ForEach-Object { try { (Get-Process -Id $_.ProcessId).PriorityClass = 'BelowNormal' } catch {} }"], () => {});
const { cdp } = chrome;
const L = await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 90000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const wykonaj = (kod) => json(`(() => { ${kod}; return 1; })()`);
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(4); };
const zrzut = async (nazwa) => { await screenshotPng(cdp, join(out, `${nazwa}.png`)); return join(out, `${nazwa}.png`); };
const mediana = (t) => { const q = [...t].sort((a, b) => a - b); return +q[q.length >> 1].toFixed(3); };
const decyl = (t) => { const q = [...t].sort((a, b) => a - b); return +q[Math.floor(q.length * .1)].toFixed(3); };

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
const liczby = () => json(`(() => { const h = ${HAK}, s = h.stats(), C = h.wnetrze.Core3D, info = C.lastFrameRenderInfo?.total || {}, siatki = [];
  const g = C.scene.getObjectByName('RingStocznia');
  if (g) for (const m of g.children) if (m.visible && m.geometry) {
    const ic = m.geometry.isInstancedBufferGeometry ? m.geometry.instanceCount : 1;
    const dr = m.geometry.drawRange, n = m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
    if (ic > 0) siatki.push([m.name.replace('RingStocznia:', ''), ic, Math.round(Math.min(n, dr.count === Infinity ? n : dr.count) / 3 * ic)]);
  }
  siatki.sort((a, b) => b[2] - a[2]);
  return { trojkaty: info.triangles, rysunki: info.drawCalls, okoOdCelu: s.kamera.odleglosc, siatki: siatki.slice(0, 60), bledy: s.bledy, sync: s.pipelineSync }; })()`);
// Zmiana, po której listy miasta przebudowują się w porcjach: czekamy na ZATWIERDZENIE (licznik `stan.przebudow`),
// nie na czas — pod obciążeniem przebudowa trwa dłużej i zrzut łapałby jeszcze stary stan.
async function poPrzebudowie(kod) {
  const p0 = await json(`${HAK}.stocznia.miasto().stan.przebudow`), t0 = Date.now();
  await wykonaj(kod);
  while ((await json(`${HAK}.stocznia.miasto().stan.przebudow`)) === p0) { if (Date.now() - t0 > 15000) throw new Error('przebudowa list nie zatwierdziła się w 15 s'); await klatki(4); }
  await klatki(6);
}
const czasKarty = async (n = 20) => { const pr = []; for (let i = 0; i < n; i++) { await sleep(120); pr.push(await json(`(() => { const k = ${HAK}.stats().klatka; return [k.gpuMs, k.cpuMs]; })()`)); } return pr; };
// Różnica dwóch zrzutów: odsetek pikseli różnych o > 8 i > 32 (na 255); mapa różnic do pliku.
function roznica(fa, fb, mapa = null) {
  const a = readPng(fa), b = readPng(fb), n = a.width * a.height, m = mapa ? new Uint8Array(n * 4) : null;
  let d8 = 0, d32 = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4, r = Math.max(Math.abs(a.data[o] - b.data[o]), Math.abs(a.data[o + 1] - b.data[o + 1]), Math.abs(a.data[o + 2] - b.data[o + 2]));
    if (r > 8) d8++;
    if (r > 32) d32++;
    if (m) { const g = Math.min(255, r * 4); m[o] = r > 32 ? 255 : g; m[o + 1] = g; m[o + 2] = g; m[o + 3] = 255; }
  }
  if (m) writePng(mapa, { width: a.width, height: a.height, data: m });
  return { ponad8: +(100 * d8 / n).toFixed(3), ponad32: +(100 * d32 / n).toFixed(3) };
}
const LISTY_DOMOW = ['Daleka zabudowa', 'Daleka zabudowa-P', 'TN2-0', 'TN2-0-P', 'TN2-1', 'TN2-1-P', 'TN2-2', 'TN2-2-P'];
const licznikSiatki = (nazwa, wartosc = null) => json(`(() => { const g = ${HAK}.wnetrze.Core3D.scene.getObjectByName('RingStocznia'), m = g.children.find((q) => q.name === 'RingStocznia:21:${nazwa}');
  if (!m) return null; const n = m.geometry.instanceCount; ${wartosc === null ? '' : `m.geometry.instanceCount = ${wartosc};`} return n; })()`);

try {
  for (const pod of PODEJSCIA) {
    L.clear();
    await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&planeta21=ring&podejscieC=${pod}${args.query ? '&' + args.query : ''}` });
    const ms = await gotowosc();
    console.log(`\n== ${pod} (gotowe po ${ms} ms)`);
    await czekaj(3000);
    await json(`${HAK}.ustaw({ pauza: true })`).catch(() => {});
    await wykonaj("document.body.classList.add('bez-hud')");
    if (args.wymus !== undefined && !args.baza) { await wykonaj(`${LOD}.wymus(${args.wymus === 's' ? "'s'" : Number(args.wymus)})`); await czekaj(800); }
    const w = raport.widoki[pod] = { ladowanieMs: ms };
    // ujęcia: start podejścia i ta sama kamera z innej odległości oka od celu (zoom = px na metr przy celu, FOV 50°)
    const ujecia = [['0-start', null]];
    for (const d of String(args.odleglosci || '1500,3000,6000').split(',').map(Number).filter(Boolean)) ujecia.push([`d${d}`, { zoom: H / (2 * d * Math.tan(25 * Math.PI / 180)) }]);
    for (const [nazwa, kam] of ujecia) {
      if (kam) { await json(`${HAK}.kamera(${JSON.stringify(kam)})`); await czekaj(1800); }
      const plik = await zrzut(`${pod}-${nazwa}`);
      const u = w[nazwa] = await liczby();
      const pr = await czasKarty();
      u.gpuMs = mediana(pr.map((p) => p[0])); u.gpuMin = +Math.min(...pr.map((p) => p[0])).toFixed(3); u.cpuMs = mediana(pr.map((p) => p[1]));
      const domy = Object.fromEntries(u.siatki.filter((s) => LISTY_DOMOW.includes(s[0].replace('21:', ''))).map((s) => [s[0].replace('21:', ''), s[1]]));
      console.log(`  ${nazwa.padEnd(8)} karta ${u.gpuMs} ms (min ${u.gpuMin}), trójkąty ${Math.round(u.trojkaty / 1000)} tys., listy domów ${JSON.stringify(domy)}`);
      if (args.maski) for (const s of LISTY_DOMOW) {
        const n = await licznikSiatki(s, 0);
        if (!n) continue;
        await klatki(3);
        await zrzut(`${pod}-${nazwa}-bez-${s.replace(/ /g, '_')}`);
        await licznikSiatki(s, n);
        await klatki(2);
      }
      if (args.abgpu && !args.baza) {
        const zwykly = `${LOD}.wymus(null); ${LOD}.pary()`;
        const tryby = [['zwykły wybór', zwykly], ['same bryły', `${LOD}.wymus('s')`], ['bez par przenikania', `${LOD}.wymus(null); ${LOD}.pary(0)`], ['wszystkie pary', `${LOD}.wymus(null); ${LOD}.pary(7)`]];
        const proby = Object.fromEntries(tryby.map(([t]) => [t, []])), przebudow = {};
        for (let r = 0; r < (Number(args.rundy) || 3); r++) for (const [t, kod] of (r % 2 ? [...tryby].reverse() : tryby)) {
          await poPrzebudowie(kod);
          const p0 = await json(`${HAK}.stocznia.miasto().stan.przebudow`);
          for (const p of await czasKarty(14)) proby[t].push(p[0]);
          przebudow[t] = (przebudow[t] || 0) + (await json(`${HAK}.stocznia.miasto().stan.przebudow`)) - p0;
        }
        await poPrzebudowie(zwykly);
        u.abgpu = Object.fromEntries(tryby.map(([t]) => [t, { mediana: mediana(proby[t]), decyl: decyl(proby[t]), przebudow: przebudow[t] }]));
        for (const [t, v] of Object.entries(u.abgpu)) console.log(`      ${t.padEnd(22)} ${v.mediana} ms (dolny decyl ${v.decyl}${v.przebudow ? `, przebudów w oknach ${v.przebudow}` : ''})`);
      }
      if (args.krok && !args.baza) {
        // krok przebudowy bez ruchu obrazu: oko list bliżej celu kamery o D metrów (poziomo), kamera stoi
        const D = Number(args.krok) > 1 ? Number(args.krok) : 200;
        const kier = await json(`(() => { const k = ${HAK}.stats().kamera, dx = k.cel[0] - k.pozycja[0], dy = k.cel[1] - k.pozycja[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; })()`);
        const przed = await zrzut(`${pod}-${nazwa}-krok0`);
        await poPrzebudowie(`${LOD}.oko(${kier[0] * D}, ${kier[1] * D}, 0)`);
        const po = await zrzut(`${pod}-${nazwa}-krok1`);
        await poPrzebudowie(`${LOD}.oko(0, 0, 0)`);
        u.krok = { metry: D, ...roznica(przed, po, join(out, `${pod}-${nazwa}-krok-mapa.png`)), szum: roznica(plik, przed) };
        console.log(`      krok ${D} m: ${u.krok.ponad8}% pikseli zmienionych o > 8 (o > 32: ${u.krok.ponad32}%); szum tła ${u.krok.szum.ponad8}%`);
      }
      if (u.bledy?.length || u.sync) raport.bledy.push(`${pod} ${nazwa}: błędy ${JSON.stringify(u.bledy).slice(0, 300)}, pipeline sync ${u.sync}`);
    }
  }
} catch (e) {
  raport.bledy.push(String(e?.stack || e));
  console.error(e);
} finally {
  raport.logi = (chrome.logs || []).filter((l) => /error|exception/i.test(l)).slice(0, 40);
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close();
  await server.close();
}
console.log('\nraport', join(out, 'raport.json'), raport.bledy.length ? '\nBŁĘDY:\n' + raport.bledy.join('\n') : '');
process.exit(raport.bledy.length ? 1 : 0);
