// node scripts/webgpu/regolit-gra.mjs [--tryb luna|merkury|wenus|lunaSol|merkurySol|wenusSol] [--kadry start,glob,nisko,niebo] [--lot] [--rozbicie] [--podroz]
//   [--width 1600] [--height 900] [--out .tmp/regolit/gra] [--f2 id=wartosc,…]
//   Kadry: start, glob, nisko, podSlonce, niebo (Luna: Ziemia i Słońce), zdaleka (okręt nad gruntem, oko w przejściu terenu w glob).
// Luna i Merkury we właściwej grze (F2 → Lot planetarny), z Atlasem, HUD-em i fizyką. Wygląd samego gruntu stroi się szybciej
// w `mars-gra.mjs --szybko --start luna`.
//   --lot        zejście sterami z orbity (F z dopalaczem), lądowanie, widok z ziemi (Y), start i powrót nad strefę lądowania
//   --rozbicie   nurkowanie w grunt: krater, dym w próżni, wrak
//   --podroz     TRAVEL TO spod Ziemi (tryby …Sol) i przejęcie sterów
// Kod 1 przy błędzie konsoli, GPU, nieudanym lądowaniu albo pipeline'ie zbudowanym w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ORBITA, osieGlobu } from '../../src/game/planeta21/uklad.js';
import { PLANETY_LOTU } from '../../src/gra/planeta21/planetyLotu.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), tryb = args.tryb || 'luna', out = args.out || '.tmp/regolit/gra-' + tryb, D = Math.PI / 180;
const id = Object.keys(PLANETY_LOTU).find(k => tryb in PLANETY_LOTU[k].tryby), [E, N] = PLANETY_LOTU[id].start;
// Kadr: miejsce [°], wysokość nad gruntem [m], kąt i azymut kamery [°], pole widzenia w kadrze [m].
const KADRY = {
  start: null,
  glob: { glob: true },
  nisko: { wys: 700, kat: 62, az: 20, pole: 2600 },
  podSlonce: { wys: 420, kat: 82, az: id === 'luna' ? 3 : 266, pole: 2200 },
  // Kamera pod horyzontem okrętu patrzy w górę: niebo z Ziemią (Luna) i gwiazdami.
  niebo: { wys: 900, kat: id === 'luna' ? 111 : 97, az: id === 'luna' ? 18 : 40, pole: 1700 },
  zdaleka: { wys: 300, kat: 25, az: 0, pole: 150000 }
};
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(5647);
const chrome = await startChrome({ width: Number(args.width || 1600), height: Number(args.height || 900) });
const cdp = chrome.cdp, logi = await attachLogs(chrome), raport = { tryb, kadry: [], bledy: [] };
const js = (s, ms = 60000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const stan = `const s=h.stats(), a=h.planeta21.stan(), C=window.Core3D, ms=[];
  for(let i=C.gpuFrameId-40;i<C.gpuFrameId;i++){const t=C.gpuFrameMsOf(i); if(t>=0) ms.push(t);} ms.sort((p,q)=>p-q);
  return {h:a&&Math.round(a.h),zapas:a&&Math.round(a.zapas),v:a&&Math.round(a.predkosc),vz:a&&Math.round(a.vz),grunt:a?.naGruncie,rozbity:a?.rozbity,powod:a?.powod,
    mach:a?.mach,gpu:ms.length?+ms[ms.length>>1].toFixed(2):null,...s.klatka,sync:s.pipelineSync,wlot:s.wlot,bledy:s.bledy}`;
async function zdjecie(nazwa) {
  const w = await js(stan);
  raport.kadry.push({ nazwa, ...w });
  console.log(nazwa, JSON.stringify(w).slice(0, 360));
  await screenshotPng(cdp, join(out, nazwa + '.png'));
}
const klawisz = async kod => { for (const type of ['keydown', 'keyup']) { await js(`window.dispatchEvent(new KeyboardEvent('${type}',{code:'${kod}',bubbles:true}));await h.runFrames(3)`); } };
const czekaj = async (war, limit = 120000) => {
  const jest = await waitFor(cdp, `(a=>a&&(${war}))(window.__gra.planeta21.stan())`, limit);
  if (!jest) raport.bledy.push('Brak stanu ' + war + ' ' + JSON.stringify(await js(stan)));
  return jest;
};
async function ustawNad(wys, kamera) {
  const m = new Float64Array(9), lon = (E + 180) * D, lat = N * D;
  osieGlobu(lon, lat, m);
  const h = wys + (await js(`return h.planeta21.grunt(${lon},${lat}).h`));
  await js(`h.ustaw({klawisze:[],pauza:false});await h.ustawGracza('${id}',${Array.from(m.slice(6), v => v * (raport.R + h)).join()});${kamera}await h.runFrames(60)`);
}
const wolna = k => `h.kamera({tryb:'wolna',kat:${k.kat},az:${k.az},przes:[0,0,0],zoom:innerHeight/${k.pole}});`;
try {
  const t0 = Date.now(), f2 = args.f2 ? '&' + String(args.f2).split(',').map(p => p.split('=').map(encodeURIComponent).join('=')).join('&') : '';
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&planeta21=${tryb}${f2}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 200000)) throw new Error('Gra nie wystartowała');
  raport.startMs = Date.now() - t0;
  const blad = await js('return h.error');
  if (blad) throw new Error('Start gry: ' + blad);
  await js(`window.__bledyGpu=[];window.Core3D.renderer.backend.device.addEventListener('uncapturederror',e=>window.__bledyGpu.push(e.error.message))`);
  raport.R = await js(`return h.kule().find(k=>k.id==='${id}').R`);
  const nadStartem = PLANETY_LOTU[id].tryby[tryb] === 'orbita';
  for (const nazwa of String(args.kadry ?? (nadStartem ? Object.keys(KADRY).join() : 'start')).split(',').filter(Boolean)) {
    const k = KADRY[nazwa];
    if (k?.glob) await js(`h.kamera({zoom:innerHeight/${2.6 * raport.R}});await h.runFrames(40)`);
    else if (k) await ustawNad(k.wys, wolna(k));
    else await js('await h.runFrames(90)');
    await waitFor(cdp, 'window.__gra.planeta21.rosliny()', 20000);
    await zdjecie(nazwa);
  }
  if (args.podroz) {
    await js(`h.naped.wybierz('${id}');h.naped.lecDoWybranego()`);
    if (await czekaj(`a.h<${ORBITA + 25000}&&a.predkosc<400`, 150000)) await zdjecie('podroz-przylot');
  }
  if (args.lot) {
    await ustawNad(ORBITA + 6000, wolna({ kat: 48, az: 25, pole: 3000 }));
    await js("h.ustaw({klawisze:['KeyF','ShiftLeft']})");
    if (await czekaj('a.h<60000')) await zdjecie('lot-60km');
    await js(wolna({ kat: 66, az: 25, pole: 2600 }));
    if (await czekaj('a.nad<9000')) await zdjecie('lot-9km');
    await js(wolna({ kat: 72, az: 25, pole: 2000 }));
    if (await czekaj('a.zapas<170')) await zdjecie('lot-pyl');
    if (await czekaj('a.naGruncie||a.rozbity')) {
      await js("h.ustaw({klawisze:[]});await h.runFrames(200)");
      await waitFor(cdp, 'window.__gra.planeta21.rosliny()', 20000);
      await zdjecie('lot-postoj');
      await js(wolna({ kat: 60, az: 200, pole: 1500 }) + 'await h.runFrames(40)');
      await zdjecie('lot-postoj2');
      await klawisz('KeyY');
      await js('await h.runFrames(60)');
      await waitFor(cdp, 'window.__gra.planeta21.rosliny()', 20000);
      await zdjecie('lot-z-ziemi');
      await klawisz('KeyY');
      const s = await js('return h.planeta21.stan()');
      if (s.rozbity || !s.naGruncie || s.woda) raport.bledy.push('Lądowanie: ' + JSON.stringify({ powod: s.powod, woda: s.woda }));
    }
    await js(wolna({ kat: 70, az: 25, pole: 2200 }) + "h.ustaw({klawisze:['KeyR','ShiftLeft']})");
    if (await czekaj('a.zapas>60')) await zdjecie('lot-start');
    if (await czekaj(`a.h>${ORBITA}`, 260000)) await zdjecie('lot-powrot');
    await js('h.ustaw({klawisze:[]})');
  }
  if (args.rozbicie) {
    await ustawNad(5000, wolna({ kat: 66, az: 25, pole: 2600 }));
    await js("h.ustaw({klawisze:['KeyW','ArrowUp','ShiftLeft']})");
    if (await czekaj('a.rozbity', 60000)) {
      await js("h.ustaw({klawisze:[]})");
      for (const [t, n] of [[0.4, 'a'], [2, 'b'], [9, 'c']]) { await new Promise(r => setTimeout(r, t * 1000)); await zdjecie('rozbicie-' + n); }
    }
  }
  const s = await js('const s=h.stats();return {sync:s.pipelineSync,nazwy:s.pipelineSyncNazwy,bledy:s.bledy,gpu:window.__bledyGpu}');
  if (s.sync) raport.bledy.push('Pipeline w klatce: ' + JSON.stringify(s.nazwy));
  raport.bledy.push(...s.bledy, ...s.gpu, ...logi.errors());
} catch (e) {
  raport.bledy.push(String(e.stack || e), ...logi.errors());
  try { await screenshotPng(cdp, join(out, 'blad.png')); } catch { /* bez obrazu */ }
}
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
await chrome.close(); await server.close();
console.log(raport.bledy.length ? 'BŁĄD · ' + JSON.stringify(raport.bledy).slice(0, 3000) : `OK · start ${Math.round(raport.startMs / 1000)} s`);
process.exit(raport.bledy.length ? 1 : 0);
