// Mechanizacja okrętów gracza przy planecie w PRAWDZIWEJ grze: klapy z płyt, zamykane silniki i ciąg wsteczny, żar, przyrządy.
//   node scripts/webgpu/mechanizacja-gry.mjs [--okret supercapital-tn] [--sceny gora,rufa,…] [--cialo earth] [--rozm 1600x900] [--takt 40] [--out .tmp/ladowanie/a]
// Pliki: <okręt>-<scena>.png i raport-<okręt>.json. Kod wyjścia 1: błąd strony albo konsoli, pipeline kompilowany w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/ladowanie/zrzuty', okret = args.okret || 'supercapital-tn', cialo = args.cialo || 'earth', D = Math.PI / 180;
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
// pustkowie na zachód od Buenos Aires: płasko i bez ruin
const [LON, LAT] = String(args.miejsce || '-68.6,-33.2').split(',').map(Number);
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5683));
const chrome = await startChrome({ width: W, height: H });
const { cdp } = chrome, logi = await attachLogs(chrome), raport = { okret, cialo, sceny: {}, bledy: [] };
// Cisza: bez limitu gra w tle liczy kilkaset klatek na sekundę i karta hałasuje. `--takt 0` zdejmuje limit.
const takt = Number(args.takt ?? 40);
if (takt > 0) await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const r=requestAnimationFrame.bind(window),K=${1000 / takt};window.requestAnimationFrame=cb=>{const t=performance.now();return setTimeout(()=>r(cb),Math.ceil((t+0.5)/K)*K-t)};window.cancelAnimationFrame=id=>clearTimeout(id);})()` });
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const js = (s, ms = 120000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
let zle = 0;
const blad = t => { zle++; raport.bledy.push(t); console.log('ŹLE', t); };

const stan = () => js(`const a=h.planeta21.stan(); return a && Object.fromEntries(['h','nad','zapas','predkosc','v','vz','mach','q','zar','klapy','klapyWl','rewers','kat','przechyl','stok','reczny','naGruncie','rozbity'].map(k=>[k, typeof a[k]==='number' ? +a[k].toFixed(3) : a[k]]))`);
async function kamera(kat, az, pole, przes = [0, 0, 0]) { await js(`h.kamera({tryb:'wolna',kat:${kat},az:${az},przes:${JSON.stringify(przes)},zoom:innerHeight/${pole}})`); }
/** Okręt nad miejscem próby: `nad` metrów nad gruntem, stery puszczone. */
async function nad(wys) {
  const R = await js(`return h.kule().find(k=>k.id==='${cialo}').R`), lon = (LON + 180) * D, lat = LAT * D, m = new Float64Array(9);
  const g = await js(`return h.planeta21.grunt(${lon},${lat})?.h ?? 0`);
  osieGlobu(lon, lat, m);
  const xyz = [...m.slice(6)].map(v => v * (R + wys + g));
  await js(`h.ustaw({pauza:false,klawisze:[]}); await h.ustawGracza('${cialo}',${xyz.join(',')}); await h.runFrames(20);`);
  if (!await waitFor(cdp, 'window.__gra.planeta21.stan()', 90000)) blad('brak stanu lotu');
}
const klawisze = (...k) => js(`h.ustaw({pauza:false,klawisze:${JSON.stringify(k)}})`);
const klik = kod => js(`for (const typ of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(typ,{code:'${kod}',bubbles:true})); await h.runFrames(2)`);
const czas = s => js(`const t=h.stats().fizyka.czas; while(h.stats().fizyka.czas<t+${s}) await h.runFrames(2);`);
async function zrzut(n) {
  await js('h.ustaw({pauza:true}); await h.runFrames(4)');
  const s = raport.sceny[n] = { lot: await stan(), ...await js('const s=h.stats(); return {sync:s.pipelineSync, bledy:s.bledy}') };
  console.log(n, JSON.stringify(s.lot));
  if (s.bledy?.length) blad(n + ': ' + JSON.stringify(s.bledy).slice(0, 300));
  await screenshotPng(cdp, join(out, `${okret}-${n}.png`));
  await js('h.ustaw({pauza:false})');
}

const SCENY = {
  // bryła okrętu z góry, z rufy i od spodu — w próżni nad planetą
  async gora() { await nad(150000); await kamera(20, 30, 1500); await czas(1); await zrzut('gora'); },
  async rufa() { await nad(150000); await kamera(74, 0, 900, [0, -420, 0]); await czas(1); await zrzut('rufa'); await kamera(60, 35, 1100); await js('await h.runFrames(6)'); await zrzut('rufa-skos'); },
  async orbita() { await js("h.kamera({tryb:'zablokowana'})"); await nad(150000); await czas(1); await zrzut('orbita'); },
  // zwykły lot W przy gruncie: ma się NIE palić
  async przelot() { await nad(900); await kamera(62, 150, 1900); await klawisze('KeyW'); await czas(9); await zrzut('przelot'); },
  async przelotShift() { await nad(1500); await kamera(62, 150, 1900); await klawisze('KeyW', 'ShiftLeft'); await czas(9); await zrzut('przelotShift'); },
  // klapy: otwieranie w trakcie, pełne z góry, z boku i od spodu
  async klapy() {
    await nad(3000); await kamera(48, 145, 1500); await klawisze('KeyW'); await czas(3); await klawisze(); await klik('KeyK');
    await czas(0.55); await zrzut('klapy-w-ruchu'); await czas(3); await zrzut('klapy');
    await kamera(20, 30, 1500); await js('await h.runFrames(6)'); await zrzut('klapy-gora');
    await kamera(84, 120, 1300); await js('await h.runFrames(6)'); await zrzut('klapy-bok');
    await kamera(52, 160, 420, [150, 60, 0]); await js('await h.runFrames(6)'); await zrzut('klapy-blisko');
  },
  async wsteczny() {
    // kamera z tyłu: az 0 patrzy na północ, czyli za okrętem
    await nad(3000); await kamera(66, 25, 900, [0, -420, 0]); await klawisze('KeyW'); await czas(4); await zrzut('ciag'); await klawisze('KeyS');
    await czas(0.45); await zrzut('wsteczny-w-ruchu'); await czas(0.9); await zrzut('wsteczny');
    await kamera(80, 8, 420, [0, -600, 0]); await js('await h.runFrames(6)'); await zrzut('wsteczny-rufa');
  },
  // wejście z orbity: nurkowanie z dopalaczem, ogień wysoko, potem hamowanie wszystkim
  async wejscie() {
    await nad(95000); await kamera(66, 150, 2300); await klawisze('ArrowUp', 'KeyW', 'ShiftLeft'); await czas(2.2); await klawisze('KeyW', 'ShiftLeft');
    if (!await waitFor(cdp, '(s=>s&&(s.zar>0.7||s.h<30000))(window.__gra.planeta21.stan())', 90000)) blad('brak żaru przy wejściu');
    await zrzut('wejscie'); await klawisze('KeyS'); await czas(2.5); await zrzut('wejscie-hamowanie');
  },
  // lądowanie do końca: podejście z klapami, przyziemienie
  async ladowanie() {
    await nad(1400); await kamera(64, 140, 1900); await klik('KeyK'); await klawisze('KeyF');
    if (!await waitFor(cdp, '(s=>s&&s.zapas<260)(window.__gra.planeta21.stan())', 90000)) blad('okręt nie schodzi');
    await zrzut('podejscie');
    if (!await waitFor(cdp, '(s=>s&&(s.naGruncie||s.rozbity))(window.__gra.planeta21.stan())', 90000)) blad('okręt nie siadł');
    await klawisze(); await czas(2); await zrzut('przyziemienie');
    const s = await stan(); if (!s?.naGruncie || s.rozbity) blad('złe lądowanie ' + JSON.stringify(s));
    await klawisze('KeyR'); await czas(5); if ((await stan())?.naGruncie) blad('okręt nie wystartował'); await zrzut('start');
  }
};

try {
  const q = new URLSearchParams({ okretGracza: okret, ...(args.query ? Object.fromEntries(new URLSearchParams(String(args.query))) : {}) });
  await cdp.send('Page.navigate', { url: `${base}/gra.html?${q}` });
  const t0 = Date.now(), START = Number(args.start || 420) * 1000;
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', START)) {
    // na czym stanęło: napis kurtyny, konsola i zrzut, bo sam brak startu nic nie mówi
    const kurtyna = await evaluate(cdp, "document.querySelector('#kurtyna')?.innerText ?? '(brak kurtyny)'", 10000).catch(e => 'strona nie odpowiada: ' + e.message);
    for (const l of logi.errors()) blad('konsola: ' + String(l?.text ?? l).slice(0, 400));
    await Promise.race([screenshotPng(cdp, join(out, `${okret}-brak-startu.png`)).catch(() => {}), new Promise(ok => setTimeout(ok, 15000))]);
    throw Error(`gra nie wystartowała w ${START / 1000} s, kurtyna: ${kurtyna}`);
  }
  console.log('start gry', Math.round((Date.now() - t0) / 1000), 's');
  const e = await js('return h.error'); if (e) throw Error(e);
  for (const n of String(args.sceny || Object.keys(SCENY).join(',')).split(',')) { try { await SCENY[n](); } catch (x) { blad(n + ': ' + (x.message || x)); } }
  const s = await js('const s=h.stats(); return [s.pipelineSync, s.pipelineSyncNazwy]');
  raport.sync = s; if (s[0]) blad('pipeline w klatce: ' + JSON.stringify(s[1]).slice(0, 400));
  for (const l of logi.errors()) blad('konsola: ' + String(l?.text ?? l).slice(0, 300));
} catch (e) { blad(e.stack || String(e)); }
writeFileSync(join(out, `raport-${okret}.json`), JSON.stringify(raport, null, 1));
await zamknij();
process.exit(zle ? 1 : 0);
