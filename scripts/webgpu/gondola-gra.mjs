// Silniki Aquili i Olimpu W GRZE (`gra.html`, reguła `silniki`, „Gondola jako mechanizm”): zrzuty silników przy każdej pracy, przełącznik F2
// „Silniki Aquili i Olimpu” na żywo, okręty AI w bitwie, dalszy plan i koszt karty. Własny Vite, Chrome headless przez kolejkę.
// Kod 1: błąd strony / konsoli albo pipeline skompilowany w klatce.
//   node scripts/webgpu/gondola-gra.mjs [--sceny silnik,kamery,flota,daleko,koszt] [--rozm 1600x900] [--out .tmp/gondola/gra] [--okret supercapital-tn|olimp-mars]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), out = join(repo, args.out || '.tmp/gondola/gra'), [W, H] = String(args.rozm || '1600x900').split('x').map(Number), sceny = String(args.sceny || 'silnik,kamery,flota,daleko,koszt').split(',');
mkdirSync(out, { recursive: true });
let kod = 0;
const { server, base } = await startVite(5770 + Math.floor(Math.random() * 60)), chrome = await startChrome({ width: W, height: H });
const zamknij = async () => { try { await chrome.close(); } catch { /* zamknięty */ } try { await server.close(); } catch { /* zamknięty */ } };
const straznik = setTimeout(async () => { console.error('LIMIT — przebieg przerwany'); await zamknij(); process.exit(2); }, Number(args.limit || 540) * 1000);
const { cdp } = chrome, L = await attachLogs(chrome), G = 'window.__gra', raport = {};
const json = async (w, t = 90000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const klatki = (n) => json(`${G}.runFrames(${n})`), klawisze = (k = []) => json(`${G}.ustaw({ klawisze: ${JSON.stringify(k)} })`), f2 = (v) => json(`${G}.przelaczniki.ustaw('noweSilniki', '${v}')`);
const biegnij = async (s) => {
  const t0 = await json(`${G}.stats().fizyka.czas`), w0 = Date.now();
  await json(`${G}.ustaw({ pauza: false })`);
  while (await json(`${G}.stats().fizyka.czas`) < t0 + s) { if (Date.now() - w0 > 60000) throw new Error('fizyka stoi'); await klatki(1); }
  await json(`${G}.ustaw({ pauza: true })`); await klatki(3);
};
const silniki = () => json(`(() => { const S = ${G}.wnetrze.okr3d.silniki, z = [...S.zestawy.values()].map((q) => q.maszyny[0]); return { stat: { ...S.stat }, m: z.map(({ s, lod }) => ({ lod, gaz: s.gaz, hamulec: s.hamulec, ciag: +s.ciag.toFixed(2), wstecz: +s.wstecz.toFixed(2), plaszcz: +s.plaszcz.toFixed(2), drzwi: +s.drzwi.toFixed(2) })) }; })()`);
const zrzut = async (n) => { await klatki(3); await screenshotPng(cdp, join(out, `${n}.png`)); const s = await silniki(); raport[n] = s; console.log('  ', n, JSON.stringify(s.stat), JSON.stringify(s.m.slice(0, 3))); };
const kadr = async (n, az, kat, przes, zoom) => { await json(`${G}.kamera({ tryb: 'wolna', az: ${az}, kat: ${kat}, przes: [${przes}], zoom: ${zoom} })`); await klatki(4); await zrzut(n); };
const OLIMP = args.okret === 'olimp-mars';
// kadry rufy: Olimp jest trzy razy dłuższy
const RUFA = OLIMP ? [32, 58, [0, -1900, 0], 0.5] : [32, 62, [0, -520, 0], 1.7], BOK = OLIMP ? [118, 60, [500, -1950, 0], 0.62] : [86, 60, [0, -700, 0], 1.1], BOK_H = OLIMP ? [118, 60, [500, -1900, 0], 0.7] : [86, 60, [0, -430, 0], 2.6], GORA = OLIMP ? [0, 8, [0, -1700, 0], 0.5] : [0, 6, [0, -300, 0], 1.1];
try {
  await cdp.send('Page.navigate', { url: 'about:blank' });
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&tarcze=wyl&okretGracza=${args.okret || 'supercapital-tn'}` });
  for (const t0 = Date.now(); ; await sleep(400)) {
    let s = null;
    try { s = JSON.parse(await evaluate(cdp, `JSON.stringify({ r: !!${G}?.ready, e: ${G}?.error || null })`, 20000)); } catch { /* ładuje się */ }
    if (s?.e) throw new Error(`strona: ${s.e}`);
    if (s?.r) break;
    if (Date.now() - t0 > 180000) throw new Error('gra nie wstała w 180 s');
  }
  const s0 = await json(`${G}.stats()`);
  console.log(`gra gotowa w ${s0.czasy.ladowanieMs} ms; pipeline'y sync ${s0.pipelineSync}; błędy ${s0.bledy.length}`);
  await json(`${G}.ustaw({ pauza: true })`);
  for (const o of await json(`${G}.walka.okrety()`)) if (!o.gracz) await json(`${G}.walka.usunOkret(${o.id})`);
  await json(`${G}.ustawGracza('-', -210000, -60000, 0, Math.PI / 2)`); await klatki(10); await biegnij(0.5);
  await json("document.body.classList.add('bez-hud')");
  const sync0 = (await json(`${G}.stats()`)).pipelineSync;
  if (sceny.includes('silnik')) {
    await kadr('01-postoj', ...RUFA);
    await klawisze(['KeyW']); await biegnij(1.6); await kadr('02-ciag', ...RUFA);
    await klawisze(['KeyW', 'ShiftLeft']); await biegnij(1.2); await kadr('03-dopalacz', ...RUFA); await kadr('03-dopalacz-bok', ...BOK);
    await klawisze(['KeyS']);
    for (const [i, t] of [0.35, 0.35, 0.35, 0.7].entries()) { await biegnij(t); await kadr(`04-hamowanie-${i + 1}`, ...RUFA); }
    await kadr('04-hamowanie-bok', ...BOK_H); await kadr('04-hamowanie-gora', ...GORA);
    await f2('dawne'); await klatki(3); await kadr('05-dawne-hamowanie', ...RUFA);
    await klawisze(['KeyW']); await biegnij(1.5); await kadr('05-dawne-ciag', ...RUFA);
    await f2('nowe'); await biegnij(0.6); await kadr('06-znow-nowe', ...RUFA); await kadr('06-gora', ...GORA);
    await klawisze();
  }
  if (sceny.includes('kamery')) {
    await json("document.body.classList.remove('bez-hud')");
    await json(`${G}.kamera({ tryb: 'czynnosci', przes: [0, 0, 0] })`); await klawisze(['KeyW']); await biegnij(2.5); await zrzut('10-za-rufa-ciag');
    await klawisze(['KeyS']); await biegnij(2); await zrzut('11-za-rufa-hamowanie'); await klawisze();
    await json(`${G}.kamera({ tryb: 'zablokowana', zoom: 0.6 })`); await klatki(20); await zrzut('12-z-gory');
    await json("document.body.classList.add('bez-hud')");
  }
  if (sceny.includes('flota')) {
    const [x, y, z] = (await json(`${G}.walka.okrety()`)).find((o) => o.gracz).pozycja, ids = [];
    for (const [dx, dy] of [[-900, -200], [900, -200]]) ids.push(await json(`${G}.walka.dodajOkret('supercapital-tn', { x: ${x + dx}, y: ${y + dy}, z: ${z}, kurs: ${Math.PI / 2}, strona: 'tn', ai: true })`));
    ids.push(await json(`${G}.walka.dodajOkret('bellator', { x: ${x}, y: ${y + 9000}, z: ${z}, kurs: ${-Math.PI / 2}, strona: 'piraci', ai: true })`));
    await biegnij(3); await kadr('20-flota-ai', 20, 58, [0, -600, 0], 0.5);
    await biegnij(4); await kadr('21-flota-ai', 20, 58, [0, -200, 0], 0.4);
    raport.flota = (await json(`${G}.stats()`)).klatka;
    for (const id of ids) await json(`${G}.walka.usunOkret(${id})`);
  }
  if (sceny.includes('daleko')) for (const [n, zoom] of [['30-blisko', 0.72], ['31-sredni', 0.3], ['32-daleko', 0.12], ['33-kropka', 0.05]]) { await klawisze(['KeyW']); await biegnij(0.4); await kadr(n, 28, 60, [0, -100, 0], zoom); }
  if (sceny.includes('koszt')) {
    await json(`${G}.kamera({ tryb: 'wolna', az: ${RUFA[0]}, kat: ${RUFA[1]}, przes: [${RUFA[2]}], zoom: ${RUFA[3]} })`);
    for (const [n, k] of [['ciag', ['KeyW']], ['hamowanie', ['KeyS']]]) {
      await klawisze(k); await json(`${G}.ustaw({ pauza: false })`); await sleep(2500);
      const w = {};
      for (const v of ['nowe', 'dawne', 'nowe', 'dawne']) { await f2(v); await sleep(1500); const a = []; for (let i = 0; i < 12; i++) { await sleep(90); const q = (await json(`${G}.stats()`)).klatka; a.push([q.gpuMs, q.cpuMs, q.rysunki]); } a.sort((p, q) => p[0] - q[0]); (w[v] ??= []).push(a[6]); }
      raport[`koszt-${n}`] = w; console.log(`  koszt ${n} [karta ms, procesor ms, rysunki]: ${JSON.stringify(w)}`);
    }
    await f2('nowe'); await klawisze();
  }
  const s1 = await json(`${G}.stats()`), bl = [...new Set([...s1.bledy, ...L.errors()])];
  if (bl.length) { kod = 1; console.log(`BŁĘDY (${bl.length}):`); for (const b of bl.slice(0, 8)) console.log('  ', String(b).slice(0, 1400)); }
  if (s1.pipelineSync > sync0) { kod = 1; console.log(`PIPELINE'Y W KLATCE: ${s1.pipelineSync - sync0}`, s1.pipelineSyncNazwy.slice(-6)); }
  raport.koniec = { klatka: s1.klatka, krokMs: s1.fizyka.krokMs, pipelineSync: s1.pipelineSync, czasy: s1.czasy };
  console.log('koniec', JSON.stringify(raport.koniec.klatka));
} catch (e) {
  kod = 1; console.error('PRZEBIEG:', String(e?.stack || e).slice(0, 2500));
  for (const b of L.errors().slice(0, 8)) console.log('  ', String(b).slice(0, 1400));
  try { await screenshotPng(cdp, join(out, 'blad.png')); } catch { /* nie odpowiada */ }
} finally { writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1)); clearTimeout(straznik); await zamknij(); }
process.exit(kod);
