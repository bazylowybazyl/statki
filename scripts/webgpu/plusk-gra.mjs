// Woda wzbita nad planetą w PRAWDZIWEJ grze (reguła `plusk-wody`): strzały w morze i jezioro, wodowanie, ślizg, katastrofa.
//   node scripts/webgpu/plusk-gra.mjs [--out .tmp/plusk/a] [--tryb orbita|mars|ziemia] [--sceny ciezka,lekka,rakieta,wodowanie,slizg,rozbicie]
//     [--miejsce morze|jezioro] [--dawny] [--koszt] [--width 1600 --height 900]
// Każda scena daje serię zrzutów w stałych chwilach po uderzeniu, z bliska (`-blisko`) albo z kamery gry (`-gra`).
// --wys, --odl  wysokość okrętu i odległość celu [m] — razem dają kąt strzału; --bok 1  kamera z boku toru pocisku
// --koszt  czas GPU klatki z pluskiem i bez niego, na przemian w czwartej chwili serii (pauza, ten sam kadr)
// --rozbior  drugi zrzut każdej chwili bez śladu w tafli (lej, fale, piana) — skąd bierze się dana krawędź
// Kod wyjścia 1: błąd strony albo konsoli, pipeline kompilowany w klatce, strzał bez trafienia w wodę.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/plusk/a', tryb = args.tryb || 'orbita', D = Math.PI / 180;
mkdirSync(out, { recursive: true });
const ID = tryb.startsWith('mars') ? 'mars' : tryb.startsWith('ziemia') ? 'earth' : 'planeta21';
const sceny = String(args.sceny || 'ciezka,lekka,rakieta,wodowanie,slizg,rozbicie').split(',');
// Długość siatki [rad] i szerokość; bez wpisu narzędzie samo szuka wody.
// Ziemia: oceany są wypompowane, zostało między innymi morze na Karaibach.
const MIEJSCA = { mars: { morze: [(-40 + 180) * D, 30 * D], jezioro: [(-80.24414 + 180) * D, -0.25 * D] }, earth: { morze: [(-83.15 + 180) * D, 17.95 * D] } };

const { server, base } = await startVite(Number(args.port || 5651));
const chrome = await startChrome({ width: Number(args.width || 1600), height: Number(args.height || 900) });
const { cdp } = chrome, logi = await attachLogs(chrome), raport = { tryb, sceny: {}, bledy: [] };
const js = (s, ms = 120000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const klik = kod => js(`for (const t of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(t,{code:'${kod}',bubbles:true}));`);
const poczekaj = (war, s = 40) => js(`const t0=performance.now(); while(performance.now()-t0<${s * 1000}){ const a=h.planeta21.stan(); if(${war}) return a; await h.runFrames(1); } throw Error('Nie doczekał: ${war.replace(/'/g, '')} '+JSON.stringify(h.planeta21.stan()))`);
let zle = 0;
async function zdjecie(nazwa) {
  await screenshotPng(cdp, join(out, nazwa + '.png'));
}
let kosztSceny = null;
/** Seria: chwile [s] czasu gry od teraz; gra stoi tylko na czas zrzutu. */
async function seria(nazwa, chwile) {
  const t0 = await js('return h.stats().fizyka.czas');
  for (const t of chwile) {
    await js(`h.ustaw({pauza:false}); while(h.stats().fizyka.czas<${t0 + t}) await h.runFrames(1); h.ustaw({pauza:true}); await h.runFrames(2);`);
    await zdjecie(`${nazwa}-${String(Math.round(t * 100)).padStart(4, '0')}`);
    if (args.rozbior) {
      await js('h.planeta21.pokazPlusk(true,false); await h.runFrames(3)'); await zdjecie(`${nazwa}-${String(Math.round(t * 100)).padStart(4, '0')}-bezTafli`);
      await js('h.planeta21.pokazPlusk(true); await h.runFrames(3)');
    }
    if (args.koszt && t === chwile[Math.min(3, chwile.length - 1)]) kosztSceny = { t, ...await koszt() };
  }
}
try {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&planeta21=${tryb}${args.dawny ? '&pluskOkretu=dawny' : ''}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 240000)) throw new Error('Gra nie wystartowała');
  const blad = await js('return h.error');
  if (blad) throw new Error('Gra: ' + blad);
  // Bez VSync Chrome wysyła setki klatek naraz: najwyżej cztery w kolejce karty, z przerwą dla innych programów.
  await js(`const C=window.Core3D, q=C.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[];
    window.__blGpu=[]; C.renderer.backend.device.addEventListener('uncapturederror',e=>window.__blGpu.push(e.error.message));
    let petla, ostatnia=0;
    window.requestAnimationFrame=f=>petla && petla!==f ? raf(f) : raf(async t=>{
      if(petla && petla!==f) return f(t);
      if(konce.length>=4) await konce.shift();
      const z=${Number(args.przerwa ?? 8)}+ostatnia-performance.now(); if(z>0) await new Promise(r=>setTimeout(r,z));
      ostatnia=performance.now(); const przed=C.gpuFrameId; f(performance.now());
      if(C.gpuFrameId!==przed){ petla=f; konce.push(q.onSubmittedWorkDone()); }
    }); await h.runFrames(10);`);
  const R = await js(`return h.kule().find(k=>k.id==='${ID}').R`);
  if (!args.hud) await klik('KeyH');
  const jezioro = args.miejsce === 'jezioro';
  const miejsce = MIEJSCA[ID]?.[jezioro ? 'jezioro' : 'morze'] ?? await js(jezioro
    ? `for(let j=0;j<1400;j++) for(let i=0;i<400;i++){ const lon=0.3+i*0.0007,lat=0.15+j*0.0007,g=h.planeta21.grunt(lon,lat); if(g.brt< -0.0012 && g.teren>30 && g.lodowiec<0.1 && !(g.snieg>0.3)) return [lon,lat]; } throw Error('Brak jeziora')`
    : `for(let j=0;j<20;j++) for(let i=0;i<16;i++){ const lon=0.46-i*0.03,lat=0.22-j*0.027; if(h.planeta21.grunt(lon,lat).teren < -180) return [lon,lat]; } throw Error('Brak morza')`);
  raport.miejsce = miejsce; raport.grunt = await js(`return h.planeta21.grunt(${miejsce[0]},${miejsce[1]})`);
  console.log('miejsce', miejsce, 'lustro', raport.grunt.h, 'dno', raport.grunt.teren);
  const m = new Float64Array(9);
  osieGlobu(...miejsce, m);
  async function start(wys, kam) {
    const xyz = Array.from(m.slice(6), v => v * (R + raport.grunt.h + wys));
    await js(`h.kamera({tryb:'wolna',kat:${kam.kat},az:${kam.az},przes:${JSON.stringify(kam.przes || [0, 0, 0])},zoom:innerHeight/${kam.pole}});
      h.ustaw({pauza:false,klawisze:[]}); h.planeta21.pomiar({chmury:${Number(args.chmury ?? 1)},czas:0});
      await h.ustawGracza('${ID}',${xyz.join(',')}); await h.runFrames(20); h.walka.ogien(false);`);
    await poczekaj(`a && Math.abs(a.h-${raport.grunt.h + wys})<60`);
  }
  /** Strzał grupy w punkt `dx`, `dy` od okrętu (osie lokalne), salwa trwa `s` sekund. */
  async function strzal(grupa, dx, dy, s) {
    const p = await js(`const p=h.planeta21.punkt(${dx},${dy}); h.walka.ustaw({tryb:'wieze',grupa:${grupa}}); h.walka.celuj({punkt:p.punkt}); return p`);
    if (!p.woda) console.log('uwaga: cel nie jest wodą', p);
    const przed = await js('return h.walka.stats().rdzen.woda');
    await js('h.ustaw({pauza:false}); const t=h.stats().fizyka.czas; while(h.stats().fizyka.czas<t+2.6) await h.runFrames(1); h.walka.ogien(true);');
    try { await js(`const t0=performance.now(); while(h.walka.stats().rdzen.woda<=${przed}) { if(performance.now()-t0>14000) throw Error('brak trafienia w wodę: '+JSON.stringify(h.walka.stats().rdzen)); await h.runFrames(1); } const t=h.stats().fizyka.czas; while(h.stats().fizyka.czas<t+${s}) await h.runFrames(1); h.walka.ogien(false);`); }
    catch (e) { zle++; raport.bledy.push(String(e.message).slice(0, 600)); }
    return przed;
  }
  const kam = { blisko: { kat: 74, az: 35, pole: 520 }, gra: { kat: 45, az: 35, pole: 3200 } };
  const chwile = String(args.chwile || '0.1,0.5,1.2,2.4,4,6.5,10').split(',').map(Number);
  for (const n of sceny) {
    if ((await js('return h.planeta21.stan()'))?.rozbity) { await js('h.ustaw({pauza:false}); await h.runFrames(4)'); await klik('F9'); await poczekaj('a && !a.rozbity && a.h>100000', 60); }
    const w = raport.sceny[n] = {};
    if (n === 'ciezka' || n === 'lekka' || n === 'rakieta') {
      const grupa = { lekka: 1, ciezka: 2, rakieta: 3 }[n], odl = Number(args.odl || { lekka: 900, ciezka: 1500, rakieta: 1900 }[n]);
      for (const k of String(args.kadry || 'blisko,gra').split(',')) {
        const c = { ...kam[k], pole: k === 'blisko' ? { lekka: 260, ciezka: 620, rakieta: 700 }[n] : kam[k].pole };
        const wys = Number(args.wys || 420);
        await start(wys, c);
        // Najbliższa żądanej odległości woda z mokrym otoczeniem — rzeka bywa węższa niż droga strzału.
        const [dx, dy] = await js(`const P=(x,y)=>h.planeta21.punkt(x,y).woda, r=45;
          for(const f of [1,0.85,1.15,0.7,1.3,0.55,1.5]) for(let a=0;a<360;a+=4){ const x=${odl}*f*Math.cos(a*Math.PI/180), y=${odl}*f*Math.sin(a*Math.PI/180);
            if(P(x,y)&&P(x+r,y)&&P(x-r,y)&&P(x,y+r)&&P(x,y-r)) return [x,y]; } return [${odl},0]`);
        const przes = k === 'blisko' ? [dx, dy, -wys + 60] : [dx * 0.5, dy * 0.5, -wys * 0.5];
        await js(`h.kamera({przes:${JSON.stringify(przes)}${args.bok ? `,az:${Math.round(Math.atan2(dy, dx) / D) + Number(args.azBok || 0)}` : ''}}); await h.runFrames(30)`);
        await strzal(grupa, dx, dy, n === 'lekka' ? 1.2 : 0);
        await seria(`${n}-${k}`, chwile);
        w[k] = await js('return {plusk:h.planeta21.plusk(),rdzen:h.walka.stats().rdzen.woda,sync:h.stats().pipelineSync}');
      }
    } else if (n === 'wodowanie') {
      await start(330, { kat: 72, az: 40, pole: 2100, przes: [0, 0, -60] });
      await js("h.ustaw({klawisze:['KeyF']})");
      await poczekaj('a.zapas<14');
      await seria(n, [0.4, 1, 1.8, 3, 5, 8]);
      w.stan = await js('return h.planeta21.stan()');
    } else if (n === 'slizg') {
      await start(210, { kat: 68, az: 40, pole: 2300, przes: [0, 0, -60] });
      await js("h.ustaw({klawisze:['KeyF']})"); await poczekaj('a.zapas<45');
      await js("h.ustaw({klawisze:['KeyF','KeyW']})"); await poczekaj('a.v>34 || a.naGruncie || a.rozbity');
      await js("h.ustaw({klawisze:['KeyF']})");
      await poczekaj('a.naGruncie || a.rozbity');
      w.styk = await js('const a=h.planeta21.stan(); h.ustaw({klawisze:[]}); return {v:a.v,uderzenie:a.uderzenie,poslizg:a.poslizg,rozbity:a.rozbity}');
      await seria(n, [0.2, 0.6, 1.2, 2.2, 3.6, 6]);
      w.stan = await js('return h.planeta21.stan()');
    } else if (n === 'rozbicie') {
      await start(1850, { kat: 70, az: 64, pole: 2600, przes: [0, 0, -100] });
      await js("h.ustaw({klawisze:['KeyW','ArrowUp','ShiftLeft']})");
      await poczekaj('a.rozbity', 60);
      await js('h.ustaw({klawisze:[]})');
      await seria(n, [0.15, 0.5, 1, 1.8, 3, 5, 8, 13]);
      w.stan = await js('return h.planeta21.stan()');
      await js('h.ustaw({pauza:false}); await h.runFrames(4)'); await klik('F9'); await poczekaj('a && !a.rozbity && a.h>100000', 60);
    }
    w.plusk = await js('return h.planeta21.plusk()');
    if (args.koszt) w.koszt = kosztSceny;
    console.log(n, JSON.stringify(w).slice(0, 900));
  }
  const st = await js('const s=h.stats(); return {bledy:s.bledy,sync:s.pipelineSync,nazwy:s.pipelineSyncNazwy,gpu:window.__blGpu}');
  raport.koniec = st;
  if (st.bledy.length || st.gpu.length || st.sync) { zle++; console.log('BŁĘDY', JSON.stringify(st).slice(0, 3000)); }
  raport.bledy.push(...logi.errors());
  if (raport.bledy.length) { zle++; console.log(raport.bledy.slice(0, 8).join('\n').slice(0, 3000)); }
} catch (e) {
  zle++; console.error(String(e?.stack || e).slice(0, 1500), logi.errors().slice(0, 6));
  try { await zdjecie('blad'); } catch { /* strona mogła paść */ }
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close(); await server.close();
}
console.log(zle ? 'ŹLE ' + zle : 'OK');
process.exit(zle ? 1 : 0);

/** Klatka w pauzie: na przemian z pluskiem i bez (siatki i tafla zgaszone), mediany czasu GPU. */
async function koszt() {
  return js(`const C=window.Core3D, w={z:[],bez:[]}; h.ustaw({pauza:true});
    for(let r=0;r<8;r++) for(const co of ['z','bez']) {
      h.planeta21.pokazPlusk(co==='z'); await h.runFrames(4); const od=C.gpuFrameId; await h.runFrames(24);
      for(let i=od;i<C.gpuFrameId;i++){ const t=C.gpuFrameMsOf(i); if(t>=0) w[co].push(t); }
    }
    h.planeta21.pokazPlusk(true);
    const q=(a,p)=>{a.sort((x,y)=>x-y);return +(a[Math.floor(a.length*p)]??-1).toFixed(3)};
    return {z:[q(w.z,0.1),q(w.z,0.5)],bez:[q(w.bez,0.1),q(w.bez,0.5)],probek:[w.z.length,w.bez.length],plusk:h.planeta21.plusk()};`, 180000);
}
