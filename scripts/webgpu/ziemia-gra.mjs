// node scripts/webgpu/ziemia-gra.mjs [--tryb ziemia|ziemiaMiasto|ziemiaSol] [--kadry start,glob,krawedz,otwor,dno,kwiat,taras,ruiny,morze] [--lot]
//   Miasta po dziennej stronie: metropolia, zniwiarze, przyGruncie, saoPaulo, nadMiastem. [--ruiny dawne] rysuje dawne ruiny,
//   [--uklad duzy] układ dużych planet, [--query ziemiaZBliska=dawna&okretGracza=supercapital-tn] inne przełączniki F2, [--pomiar] dopisuje do kadru medianę, p10 i p90 czasu karty z co najmniej 40 próbek (wynik
//   z karty wraca po kilkunastu klatkach; p10 najmniej zależy od innych programów na karcie).
//   Kadr może być punktem `długość:szerokość:wysokość` (kamera startowa, bez zmian).
//   [--width 1600] [--height 900] [--out .tmp/ziemia-proba/gra]
// Ziemia w skali lotu we właściwej grze (F2 → Lot planetarny): start, kadry z Atlasem, --lot = wlot sterami do gryzu.
// Kod 1 przy błędzie konsoli, GPU albo pipeline'ie zbudowanym w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/ziemia-proba/gra', tryb = args.tryb || 'ziemia', D = Math.PI / 180;
// Kadr: długość i szerokość [°], wysokość nad gruntem [m] (ujemna: względem poziomu zera, w dziurze), kąt i azymut
// kamery [°], pole widzenia w kadrze [m].
const KADRY = {
  start: null,
  glob: { glob: true },
  krawedz: { lon: 15, lat: 19.6, wys: 9000, kat: 20, az: 180, pole: 5200 },
  otwor: { lon: 15, lat: 10, h: 60000, kat: 62, az: 0, pole: 900000 },
  dno: { lon: 15, lat: 13, h: -420000, kat: 8, az: 180, pole: 6000 },
  // Atlas nad płatkami elektrowni i przy najwyższym tarasie miasta.
  kwiat: { lon: 15, lat: 11.2, h: -610000, kat: 40, az: 200, pole: 260000 },
  taras: { lon: 15, lat: 17.7, h: -205000, kat: 24, az: 20, pole: 90000 },
  ruiny: { lon: 121.45, lat: 31.2, wys: 1400, kat: 30, az: 20, pole: 2600 },
  // W grze Szanghaj stoi w nocy (Słońce −69°), a te miejsca w dzień: Nowy Jork 13°, Buenos Aires 42°, Sao Paulo 63°.
  metropolia: { lon: -74.02, lat: 40.7, wys: 1400, kat: 32, az: 20, pole: 3200 },
  zniwiarze: { lon: -58.456, lat: -34.774, wys: 700, kat: 46, az: 300, pole: 3600 },
  przyGruncie: { lon: -74.02, lat: 40.7, wys: 420, kat: 14, az: 20, pole: 1500 },
  saoPaulo: { lon: -46.6, lat: -23.5, wys: 420, kat: 14, az: 60, pole: 1500 },
  nadMiastem: { lon: -46.6, lat: -23.5, wys: 14000, kat: 40, az: 60, pole: 9000 },
  morze: { lon: -83.15, lat: 17.95, wys: 900, kat: 24, az: 330, pole: 2600 }
};
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(5641);
const chrome = await startChrome({ width: Number(args.width || 1600), height: Number(args.height || 900) });
const cdp = chrome.cdp, logi = await attachLogs(chrome), raport = { tryb, kadry: [], bledy: [] };
const js = (s, ms = 60000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const stan = `const s=h.stats(), a=h.planeta21.stan();
  return {h:a&&Math.round(a.h),zapas:a&&Math.round(a.zapas),v:a&&Math.round(a.predkosc),wGryzie:a?.wGryzie,rho:a?.rho,rozbity:a?.rozbity,
    kamera:s.kamera.pozycja.map(Math.round),cel:s.kamera.cel.map(Math.round),...s.klatka,sync:s.pipelineSync,wlot:s.wlot,bledy:s.bledy}`;
async function zdjecie(nazwa) {
  const w = await js(stan);
  if (args.pomiar) Object.assign(w, await js(`const C=window.Core3D,g=[],c=[]; for(let i=0,b=C.gpuFrameId;i<1600&&(i<240||g.length<40);i++){const t=performance.now(); await h.runFrames(1); c.push(performance.now()-t);
    for(;b<C.gpuFrameId;b++){const m=C.gpuFrameMsOf(b); if(m===-2) break; if(m>=0) g.push(m);}} const q=(x,f)=>x.length?+x.sort((a,b)=>a-b)[Math.floor(x.length*f)].toFixed(2):null;
    return {kartaMs:q(g,.5),kartaP10:q(g,.1),kartaP90:q(g,.9),probek:g.length,klatkaMs:q(c,.5)}`));
  raport.kadry.push({ nazwa, ...w });
  console.log(nazwa, JSON.stringify(w).slice(0, 420));
  await screenshotPng(cdp, join(out, nazwa + '.png'));
}
try {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&planeta21=${tryb}${args.ruiny ? '&ruinyZiemi=' + args.ruiny : ''}${args.uklad ? '&ukladPlanet=' + args.uklad : ''}${args.query ? '&' + args.query : ''}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 200000)) throw new Error('Gra nie wystartowała');
  raport.startMs = Date.now() - t0;
  const blad = await js('return h.error');
  if (blad) throw new Error('Start gry: ' + blad);
  await js(`window.__bledyGpu=[];window.Core3D.renderer.backend.device.addEventListener('uncapturederror',e=>window.__bledyGpu.push(e.error.message))`);
  const R = await js("return h.kule().find(k=>k.id==='earth').R");
  raport.R = R;
  const kadry = String(args.kadry || (tryb === 'ziemia' ? Object.keys(KADRY).join() : 'start,glob')).split(',');
  for (const nazwa of kadry) {
    const [lon0, lat0, wys0] = nazwa.split(':').map(Number);
    const k = KADRY[nazwa] ?? (wys0 ? { lon: lon0, lat: lat0, wys: wys0 } : null);
    if (k?.glob) await js(`h.kamera({zoom:innerHeight/${2.6 * R}});await h.runFrames(40)`);
    else if (k) {
      const m = new Float64Array(9), lon = (k.lon + 180) * D, lat = k.lat * D;
      osieGlobu(lon, lat, m);
      const wys = k.h ?? k.wys + (await js(`return h.planeta21.grunt(${lon},${lat}).h`));
      const p = Array.from(m.slice(6), v => v * (R + wys));
      await js(`h.ustaw({klawisze:[],pauza:false});await h.ustawGracza('earth',${p.join()});
        ${k.pole ? `h.kamera({tryb:'wolna',kat:${k.kat},az:${k.az},przes:[0,0,0],zoom:innerHeight/${k.pole}});` : ''}await h.runFrames(70)`);
    } else await js('await h.runFrames(90)');
    // Rośliny i kamienie powstają porcjami przez 100–150 klatek po postawieniu kamery.
    if (!await waitFor(cdp, 'window.__gra.planeta21.rosliny()', 20000)) console.log(nazwa, 'rośliny niegotowe po 20 s');
    await zdjecie(nazwa.replaceAll(':', '_'));
  }
  if (args.lot) {
    // Wlot sterami: Atlas nad otworem opada (F z dopalaczem) aż pod krawędź, potem wraca nad nią.
    const m = new Float64Array(9);
    osieGlobu(195 * D, 10 * D, m);
    await js(`await h.ustawGracza('earth',${Array.from(m.slice(6), v => v * (R + 26000)).join()});
      h.kamera({tryb:'wolna',kat:24,az:20,przes:[0,0,0],zoom:innerHeight/2600});h.ustaw({klawisze:['KeyF','ShiftLeft']});await h.runFrames(30)`);
    const czekaj = async (war, limit = 90000) => {
      if (!await waitFor(cdp, `(a=>a&&(${war}))(window.__gra.planeta21.stan())`, limit)) raport.bledy.push('Lot: brak stanu ' + war + ' ' + JSON.stringify(await js(stan)));
    };
    await czekaj('a.h<6000'); await zdjecie('lot-nad-otworem');
    await czekaj('a.h<-9000'); await zdjecie('lot-w-gryzie');
    await js(`h.ustaw({klawisze:['KeyR','ShiftLeft']})`);
    await czekaj('a.h>4000'); await zdjecie('lot-powrot');
    await js('h.ustaw({klawisze:[]})');
  }
  const s = await js('const s=h.stats();return {sync:s.pipelineSync,nazwy:s.pipelineSyncNazwy,bledy:s.bledy,gpu:window.__bledyGpu}');
  if (s.sync) raport.bledy.push('Pipeline w klatce: ' + JSON.stringify(s.nazwy));
  raport.bledy.push(...s.bledy, ...s.gpu, ...logi.errors());
} catch (e) {
  raport.bledy.push(String(e.message || e), ...logi.errors());
  try { await screenshotPng(cdp, join(out, 'blad.png')); } catch { /* bez obrazu */ }
}
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
await chrome.close(); await server.close();
console.log(raport.bledy.length ? 'BŁĄD · ' + JSON.stringify(raport.bledy).slice(0, 3000) : `OK · start ${Math.round(raport.startMs / 1000)} s`);
process.exit(raport.bledy.length ? 1 : 0);
