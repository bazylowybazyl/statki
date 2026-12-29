// Spadanie zestrzelonych okrętów na planetę w PRAWDZIWEJ grze (`src/okrety-szkielet/spadanie.js`): rozpad w powietrzu i uderzenie.
//   node scripts/webgpu/spadanie-gra.mjs [--okret supercapital-tn] [--sceny moj,wrogi,upadek] [--cialo earth] [--takt 40] [--out .tmp/spadanie/gra]
// Pliki: <scena>-<chwila>.png i raport.json. Kod wyjścia 1: błąd strony albo konsoli, pipeline kompilowany w klatce, brak rozpadu.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/spadanie/gra', okret = args.okret || 'supercapital-tn', cialo = args.cialo || 'earth', D = Math.PI/180;
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number), [LON, LAT] = String(args.miejsce || '-68.6,-33.2').split(',').map(Number);
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5695)), chrome = await startChrome({ width: W, height: H });
const { cdp } = chrome, logi = await attachLogs(chrome), raport = { okret, cialo, sceny: {}, bledy: [] };
// Cisza: bez limitu gra w tle liczy kilkaset klatek na sekundę i karta hałasuje.
const takt = Number(args.takt ?? 40);
if (takt > 0) await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const r=requestAnimationFrame.bind(window),K=${1000/takt};window.requestAnimationFrame=cb=>{const t=performance.now();return setTimeout(()=>r(cb),Math.ceil((t+0.5)/K)*K-t)};window.cancelAnimationFrame=id=>clearTimeout(id);})()` });
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 480)*1000).unref();
const js = (s, ms = 120000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
let zle = 0;
const blad = t => { zle++; raport.bledy.push(t); console.log('ŹLE', t); };
const kamera = (kat, az, pole, przes = [0, 0, 0]) => js(`h.kamera({tryb:'wolna',kat:${kat},az:${az},przes:${JSON.stringify(przes)},zoom:innerHeight/${pole}})`);
const klawisze = (...k) => js(`h.ustaw({pauza:false,klawisze:${JSON.stringify(k)}})`);
const czas = s => js(`const t=h.stats().fizyka.czas; while(h.stats().fizyka.czas<t+${s}) await h.runFrames(2);`);
const spadek = () => js('return h.spadanie.stan().at(-1) ?? null');
async function nad(wys) {
  const R = await js(`return h.kule().find(k=>k.id==='${cialo}').R`), lon = (LON + 180)*D, lat = LAT*D, m = new Float64Array(9);
  const g = await js(`return h.planeta21.grunt(${lon},${lat})?.h ?? 0`);
  osieGlobu(lon, lat, m);
  const xyz = [...m.slice(6)].map(v => v*(R + wys + g));
  await js(`h.ustaw({pauza:false,klawisze:[]}); await h.ustawGracza('${cialo}',${xyz.join(',')}); await h.runFrames(20);`);
  if (!await waitFor(cdp, 'window.__gra.planeta21.stan()', 90000)) blad('brak stanu lotu');
}
async function zrzut(n) {
  await js('h.ustaw({pauza:true}); await h.runFrames(4)');
  const s = await spadek();
  raport.sceny[n] = { spadek: s && { ...s, c: undefined, zar: s.zar, czesci: s.czesci }, ...await js('const s=h.stats(); return {sync:s.pipelineSync, bledy:s.bledy, fps:s.fps, krok:s.fizyka?.fizMs}') };
  console.log(n, JSON.stringify(raport.sceny[n]));
  if (raport.sceny[n].bledy?.length) blad(n + ': ' + JSON.stringify(raport.sceny[n].bledy).slice(0, 300));
  await screenshotPng(cdp, join(out, `${n}.png`));
  await js('h.ustaw({pauza:false})');
}
const czekaj = (war, ms, co) => waitFor(cdp, `(s=>s&&(${war}))(window.__gra.spadanie.stan().at(-1))`, ms).then(ok => { if (!ok) blad('nie doczekano: ' + co); return ok; });

const SCENY = {
  // własny okręt: nurkowanie z orbity, reaktor w zero, kamera zostaje przy wraku do końca
  async moj() {
    await nad(70000); await kamera(64, 140, 2600); await klawisze('ArrowUp', 'KeyW', 'ShiftLeft'); await czas(2); await klawisze('KeyW', 'ShiftLeft'); await czas(5); await klawisze();
    await js("await h.spadanie.proba('moj')"); await czas(1.2); await zrzut('moj-1-wybuch');
    await czekaj('s.zar>0.5||s.h<32000', 90000, 'żar'); await zrzut('moj-2-zar');
    await czekaj('s.pekniec>=2', 90000, 'pękanie'); await czas(0.8); await zrzut('moj-3-peka'); await kamera(40, 60, 5200); await czas(2.5); await zrzut('moj-4-czesci');
    await kamera(74, 150, 2600); await czekaj('s.nad<1500||s.lezy', 120000, 'ziemia'); await zrzut('moj-5-nad-ziemia');
    await czekaj('s.lezy', 60000, 'uderzenie'); await czas(3); await zrzut('moj-6-uderzenie');
    await js('await h.reset()'); await czas(1);
  },
  // samo uderzenie: krótki spadek z 14 km i seria zdjęć od styku
  async upadek() {
    await nad(14000); await kamera(74, 150, 3400); await js("await h.spadanie.proba('moj')");
    await czekaj('s.nad<1500||s.lezy', 120000, 'ziemia');
    // Czekanie w samej stronie, klatka po klatce: odpytywanie z zewnątrz gubi pierwsze ćwierć sekundy.
    if (!await js(`for(let i=0;i<4000;i++){const s=h.spadanie.stan().at(-1); if(!s) return false; if(s.lezy) return true; await h.runFrames(1);} return false`)) return blad('nie doczekano styku');
    for (const [i, s] of [0.12, 0.3, 0.5, 1, 2, 4].entries()) { await czas(s); await zrzut('upadek-' + i); }
    await js('await h.reset()'); await czas(1);
  },
  // wrogi okręt obok: spada bez gracza, a potem gracz leci zobaczyć, co z niego zostało
  async wrogi() {
    await nad(24000); await kamera(62, 150, 3600); await js("await h.spadanie.proba('wrogi')"); await czas(0.8); await zrzut('wrogi-1-wybuch'); await czas(3); await zrzut('wrogi-2-spada');
    if (!await czekaj('s.lezy', 150000, 'uderzenie wroga')) return;
    await czas(2);
    const s = await spadek(), [x, y, z] = s.c;
    raport.miejsce = [x, y, z];
    await js(`const g=h.spadanie.wzgledem('${cialo}',[${x},${y},${z}]), r=Math.hypot(...g), f=(r+900)/r, s=1900/Math.hypot(g[0],g[1]); await h.ustawGracza('${cialo}',g[0]*f-g[1]*s,g[1]*f+g[0]*s,g[2]*f); await h.runFrames(30);`);
    for (const [i, az] of [30, 120, 210, 300].entries()) { await kamera(48, az, 5200); await czas(i ? 0.2 : 2); await zrzut('wrogi-3-miejsce-' + az); }
  }
};

try {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?${new URLSearchParams({ okretGracza: okret })}` });
  const t0 = Date.now();
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', Number(args.start || 420)*1000)) {
    for (const l of logi.errors()) blad('konsola: ' + String(l?.text ?? l).slice(0, 400));
    throw Error('gra nie wystartowała');
  }
  console.log('start gry', Math.round((Date.now() - t0)/1000), 's');
  const e = await js('return h.error'); if (e) throw Error(e);
  for (const n of String(args.sceny || 'moj,wrogi').split(',')) { try { await SCENY[n](); } catch (x) { blad(n + ': ' + (x.message || x)); } }
  const s = await js('const s=h.stats(); return [s.pipelineSync, s.pipelineSyncNazwy]');
  raport.sync = s; if (s[0]) blad('pipeline w klatce: ' + JSON.stringify(s[1]).slice(0, 400));
  for (const l of logi.errors()) blad('konsola: ' + String(l?.text ?? l).slice(0, 300));
} catch (e) { blad(e.stack || String(e)); }
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
await zamknij();
process.exit(zle ? 1 : 0);
