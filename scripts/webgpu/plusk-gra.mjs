// Woda wzbita nad planetą w PRAWDZIWEJ grze (reguła `plusk-wody`): strzały w morze i jezioro, wodowanie, ślizg, katastrofa.
//   node scripts/webgpu/plusk-gra.mjs [--out .tmp/plusk/a] [--tryb orbita|mars|ziemia] [--sceny ciezka,lekka,rakieta,wodowanie,slizg,rozbicie]
//     [--miejsce morze|jezioro] [--dawny] [--koszt] [--width 1600 --height 900]
// Każda scena daje serię zrzutów w stałych chwilach po uderzeniu, z bliska (`-blisko`) albo z kamery gry (`-gra`).
// --wys, --odl  wysokość okrętu i odległość celu [m] — razem dają kąt strzału; --bok 1  kamera z boku toru pocisku
// --koszt  czas GPU klatki z pluskiem i bez niego, na przemian w czwartej chwili serii (pauza, ten sam kadr)
// --rozbior  drugi zrzut każdej chwili bez śladu w tafli (lej, fale, piana) — skąd bierze się dana krawędź
// --fale  porównanie tej samej klatki z krótkimi falami GPU i bez nich, kontrola źródeł
// --sceny dysze --kosztFal  pomiar GPU w zawisie przy włączonych i wyłączonych falach (przełącznik F2)
// --ocean [--kadry blisko,gora,wysoko] [--rundy 4]  pomiar oceanu na żywo (F2), para PNG w pauzie
// --rzeka [--kadry blisko,gora,kontrola] [--rundy 4]  pomiar nurtu Planety 21, kontrola nad otwartym morzem, opcjonalny kadr brzeg
// --rzeka --tryb marsRzeka  start z F2 nad rzeką na Marsie w dużym układzie, potem ten sam pomiar
// --brzegi [--kadry blisko,skos,kontrola]  kamienie i powalone drzewa, porównanie po odbudowie płatów
// --odBrzegu m (dodatnie w stronę lądu), --wzdluz m (z prądem), --obrot stopnie, --pien n (od 1, 0 = sama linia brzegu)
// --klip  przy --ocean albo --rzeka seria klatek z bliska, co 1/20 s
// Kod wyjścia 1: błąd strony albo konsoli, pipeline kompilowany w klatce, strzał bez trafienia w wodę.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bazaLotu, geografia, osieGlobu } from '../../src/game/planeta21/uklad.js';
import { readPng } from './png.mjs';
import { limitKlatek, pomiarPlanety } from './pomiar-planety.mjs';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/plusk/a', tryb = args.tryb || 'orbita', D = Math.PI / 180;
mkdirSync(out, { recursive: true });
const ID = tryb.startsWith('mars') ? 'mars' : tryb.startsWith('ziemia') ? 'earth' : 'planeta21';
const nurt = args.rzeka || args.brzegi, marsRzeka = nurt && tryb === 'marsRzeka';
if (nurt && (args.ocean || !marsRzeka && ID !== 'planeta21' || args.miejsce === 'jezioro')) throw Error('--rzeka i --brzegi wymagają Planety 21 albo --tryb marsRzeka');
const wariant = args.brzegi ? { id: 'brzegiRzek', nowy: 'nowe', stary: 'dawne' }
  : args.rzeka ? { id: 'rzekaGPU', nowy: 'nowa', stary: 'dawna' }
  : args.ocean ? { id: 'oceanFFT', nowy: 'fft', stary: 'dawny' } : null;
const sceny = wariant && !args.sceny ? [] : String(args.sceny || 'ciezka,lekka,rakieta,wodowanie,slizg,rozbicie').split(',');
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
    if (args.fale) {
      await js('h.planeta21.pokazFale(false); await h.runFrames(3)');
      await zdjecie(`${nazwa}-${String(Math.round(t * 100)).padStart(4, '0')}-bezFal`);
      await js('h.planeta21.pokazFale(true); await h.runFrames(3)');
    }
    if (args.rozbior) {
      await js('h.planeta21.pokazPlusk(true,false); await h.runFrames(3)'); await zdjecie(`${nazwa}-${String(Math.round(t * 100)).padStart(4, '0')}-bezTafli`);
      await js('h.planeta21.pokazPlusk(true); await h.runFrames(3)');
    }
    if (args.koszt && t === chwile[Math.min(3, chwile.length - 1)]) kosztSceny = { t, ...await koszt() };
  }
}
try {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=${marsRzeka ? 'duzy' : 'dzisiejszy'}&planeta21=${tryb}${args.dawny ? '&pluskOkretu=dawny' : ''}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 240000)) throw new Error('Gra nie wystartowała');
  const blad = await js('return h.error');
  if (blad) throw new Error('Gra: ' + blad);
  await js(`await (${limitKlatek})(h,${Number(args.przerwa ?? 8)},${!!wariant})`);
  const R = await js(`return h.kule().find(k=>k.id==='${ID}').R`);
  if (marsRzeka) {
    await js('await h.runFrames(60)');
    raport.start = await js('return h.planeta21.stan()');
    await zdjecie('mars-start');
  }
  if (!args.hud) await klik('KeyH');
  const jezioro = args.miejsce === 'jezioro';
  let miejsce = MIEJSCA[ID]?.[jezioro ? 'jezioro' : 'morze'] ?? await js(jezioro
    ? `for(let j=0;j<1400;j++) for(let i=0;i<400;i++){ const lon=0.3+i*0.0007,lat=0.15+j*0.0007,g=h.planeta21.grunt(lon,lat); if(g.brt< -0.0012 && g.teren>30 && g.lodowiec<0.1 && !(g.snieg>0.3)) return [lon,lat]; } throw Error('Brak jeziora')`
    : `for(let j=0;j<20;j++) for(let i=0;i<16;i++){ const lon=0.46-i*0.03,lat=0.22-j*0.027; if(h.planeta21.grunt(lon,lat).teren < -180) return [lon,lat]; } throw Error('Brak morza')`);
  // Po zmianie danych planety zapisany punkt mógł znaleźć się na suchym lądzie.
  if (!jezioro) miejsce = await js(`const [x,y]=${JSON.stringify(miejsce)};
    for(let i=0;i<96;i++) for(let j=0;j<Math.max(1,i*6);j++){
      const a=i?j*Math.PI/(i*3):0, lon=x+i*0.0015*Math.cos(a), lat=y+i*0.0015*Math.sin(a);
      if(h.planeta21.grunt(lon,lat).teren < -60) return [lon,lat];
    } throw Error('Brak morza w otoczeniu zapisanego punktu')`);
  raport.miejsce = miejsce; raport.grunt = await js(`return h.planeta21.grunt(${miejsce[0]},${miejsce[1]})`);
  if (!(raport.grunt.h > raport.grunt.teren || raport.grunt.brt < 0)) throw Error('Punkt pomiaru jest na lądzie');
  console.log('miejsce', miejsce, 'lustro', raport.grunt.h, 'dno', raport.grunt.teren);
  const m = new Float64Array(9);
  async function start(wys, kam, punkt = raport.rzeka?.gora ?? raport) {
    osieGlobu(...punkt.miejsce, m);
    const xyz = Array.from(m.slice(6), v => v * (R + punkt.grunt.h + wys));
    await js(`h.kamera({tryb:'wolna',kat:${kam.kat},az:${kam.az},przes:${JSON.stringify(kam.przes || [0, 0, 0])},zoom:innerHeight/${kam.pole}});
      h.ustaw({pauza:false,klawisze:[]}); h.planeta21.pomiar({chmury:${Number(args.chmury ?? 1)},czas:${wariant ? 'undefined' : 0}});
      await h.ustawGracza('${ID}',${xyz.join(',')}); await h.runFrames(20); h.walka.ogien(false);`);
    await poczekaj(`a && Math.abs(a.h-${punkt.grunt.h + wys})<60`);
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
  if (wariant) {
    // Okręt poza zasięgiem nacisku dysz, cel kamery na powierzchni. Zegar fal biegnie podczas pomiaru.
    const { id, nowy, stary } = wariant, rodzaj = args.brzegi ? 'brzegi' : args.rzeka ? 'rzeka' : 'ocean';
    const gotowe = args.brzegi ? czekajNaBrzeg : 'null';
    const kadry = { blisko: { kat: 79, az: 35, pole: 58 }, gora: { kat: 14, az: 35, pole: 440 } };
    if (nurt) {
      const p = raport.rzeka = await js(`return (${wybierzRzeke})(h.planeta21,${R},${!!marsRzeka},${!!args.brzegi})`);
      console.log('rzeka', p.gora.miejsce, 'szerokość [m]', p.szerokosc, 'spadek', p.blisko.grunt.spadek);
      kadry.blisko = { kat: 79, az: azymutNurtu(p.blisko), pole: 46 };
      kadry.gora = { kat: 14, az: azymutNurtu(p.gora), pole: p.szerokosc * 1.4 };
      kadry.kontrola = kadry.blisko;
      if (args.kadry) kadry.brzeg = { kat: 60, az: azymutNurtu(p.brzeg) - p.strona * 38, pole: 18 };
    } else kadry.wysoko = { kat: 20, az: 35, pole: 20000 };
    const rundy = Number(args.rundy || 4);
    if (!Number.isInteger(rundy) || rundy < 1 || rundy > 8) throw Error('--rundy od 1 do 8 (historia zegara GPU)');
    raport.ekran = await js(`h.pokazGracza(false); h.przelaczniki.ustaw('plynnoscPlanet','pelna');
      return { szer: innerWidth, wys: innerHeight, skala: h.planeta21.plynnosc() }`);
    if (args.brzegi) {
      const p = raport.rzeka.linia, az = azymutNurtu(p);
      await start(1500, { kat: 0, az, pole: 54, przes: [0, 0, -1500] }, p);
      const cel = raport.brzeg = await znajdzBrzeg(p, az, raport.rzeka.strona);
      console.log('brzeg', cel);
      for (const k in kadry) delete kadry[k];
      kadry.blisko = { kat: 75, az: az - raport.rzeka.strona * 24 + cel.obrot, pole: 13, przes: cel.przes };
      kadry.skos = { kat: 47, az: az - raport.rzeka.strona * 51 + cel.obrot, pole: 41, przes: cel.przes };
      kadry.kontrola = { kat: 47, az: 35, pole: 41 };
    }
    for (const n of args.kadry ? String(args.kadry).split(',') : Object.keys(kadry)) {
      if (!kadry[n]) throw Error('Nieznany kadr wody ' + n);
      const punkt = args.brzegi && n !== 'kontrola' ? raport.rzeka.linia : raport.rzeka?.[n] ?? raport;
      await start(1500, { przes: [0, 0, -1500], ...kadry[n] }, punkt);
      const w = raport.sceny[n] = await js(`return (${pomiarPlanety})(h,${rundy},${JSON.stringify(wariant)},${gotowe})`, args.brzegi ? 300000 : 120000);
      console.log(n, 'GPU [ms]', stary, w[stary].gpu, nowy, w[nowy].gpu, 'różnica median i średnich', w.roznica);
      if (!w[stary].gpu || !w[nowy].gpu) raport.bledy.push(n + ' — brak próbki GPU');
      if (args.ocean && (w.dawny.kroki || (w.fft.kroki > 0) !== (n !== 'wysoko'))) raport.bledy.push(n + ' — niezgodna aktywność FFT');
      for (const v of args.ocean && n === 'blisko' ? [nowy, stary, 'spokoj', 'sztorm'] : [nowy, stary]) {
        await js(`h.ustaw({pauza:true}); h.przelaczniki.ustaw('${id}','${v}'); await h.runFrames(6); await (${gotowe})?.(h)`);
        await zdjecie(rodzaj + '-' + n + '-' + v);
      }
      if (n === 'blisko' && args.klip) {
        await js(`h.przelaczniki.ustaw('${id}','${nowy}'); await (${gotowe})?.(h)`);
        for (let i = 0; i < 96; i++) {
          await js(`h.planeta21.pomiar({chmury:${Number(args.chmury ?? 1)},czas:${i / 20}}); await h.runFrames(2)`);
          await zdjecie((nurt ? 'nurt-' : 'fala-') + String(i).padStart(3, '0'));
        }
      }
    }
    await js(`h.pokazGracza(true); h.przelaczniki.ustaw('${id}','${nowy}')`);
  }
  for (const n of sceny) {
    if ((await js('return h.planeta21.stan()'))?.rozbity) { await js('h.ustaw({pauza:false}); await h.runFrames(4)'); await klik('F9'); await poczekaj('a && !a.rozbity && a.h>100000', 60); }
    const w = raport.sceny[n] = {};
    const przed = await js('return h.planeta21.fale()');
    if (n === 'ciezka' || n === 'lekka' || n === 'rakieta') {
      const grupa = { lekka: 1, ciezka: 2, rakieta: 3 }[n], odl = Number(args.odl || { lekka: 900, ciezka: 1500, rakieta: 1900 }[n]);
      for (const k of wariant ? ['blisko'] : String(args.kadry || 'blisko,gra').split(',')) {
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
    } else if (n === 'dysze') {
      await start(275, { kat: 56, az: 60, pole: 990, przes: [0, 0, -250] });
      await seria(n, [1, 2.5, 4]);
      if (args.kosztFal) {
        w.kosztFal = await js(`const C=window.Core3D, wyniki={gpu:[],wyl:[]};
          h.ustaw({pauza:false});
          for(let i=0;i<5;i++) for(const tryb of ['wyl','gpu']){
            h.przelaczniki.ustaw('faleWody',tryb); await h.runFrames(10);
            const f=h.planeta21.fale();
            if(f.wl!==(tryb==='gpu') || (f.pola>0)!==f.wl) throw Error('F2: '+JSON.stringify(f));
            const od=C.gpuFrameId; await h.runFrames(30);
            for(let j=od;j<C.gpuFrameId;j++){const v=C.gpuFrameMsOf(j); if(v>0) wyniki[tryb].push(v);}
          }
          const med=a=>{a.sort((x,y)=>x-y);return [a.length,a[a.length>>1]]};
          return {gpu:med(wyniki.gpu),wyl:med(wyniki.wyl)}`);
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
    w.fale = await js('return h.planeta21.fale()');
    if (args.fale) {
      const typ = n === 'rozbicie' ? 'odlamki' : ['dysze','wodowanie','slizg'].includes(n) ? 'dysze' : 'strzaly';
      console.log(n, 'fale', w.fale);
      if (!(w.fale?.[typ] > przed[typ] && w.fale.kroki > przed.kroki)) {
        zle++; raport.bledy.push(n + ' — brak fal GPU ze źródła ' + typ);
      }
    }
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

/** Współrzędne EN generatora i lokalna baza kamery mają ten sam pion, ale inne osie poziome. */
function azymutNurtu({ miejsce, grunt }) {
  const m = new Float64Array(9), b = new Float64Array(9);
  osieGlobu(...miejsce, m);
  bazaLotu(m[6], m[7], m[8], 1, b, 1);
  const os = i => m[i] * grunt.nurtE + m[i + 3] * grunt.nurtN;
  const rzut = i => os(0) * b[i] + os(1) * b[i + 1] + os(2) * b[i + 2];
  return Math.atan2(-rzut(0), rzut(3)) / D;
}

/** W grze, na wypieku danego GPU. Szeroki, płynący odcinek w dziennej części planety, z odsłoniętym brzegiem. */
async function wybierzRzeke(planeta, R, mars, brzegiRzek) {
  const { naRzece } = await import('/src/game/planeta21/dorzecza.js');
  const p = planeta.dorzecza(), lista = [];
  const mokro = g => g.rzeka < 0 && g.jezioro > 0 && g.h > 0 && g.spadek > 0 &&
    g.lodowiec < 0.1 && g.kra < 0.1 && g.goraLodowa < 0.1 && g.snieg < 0.2 && !g.sucho;
  const punkt = (lon, lat) => ({ miejsce: [lon, lat], grunt: planeta.grunt(lon, lat) });
  if (mars) {
    const { PLANETY_LOTU, miejsceLotu } = await import('/src/gra/planeta21/planetyLotu.js');
    const gora = punkt(...miejsceLotu({}, PLANETY_LOTU.mars.miejsca.marsRzeka.start));
    if (!mokro(gora.grunt)) throw Error('Start nad rzeką na Marsie wypadł poza nurtem');
    lista.push({ gora, ocena: 1 });
  } else for (let i = 0; i < p.poziomy.length; i++) {
    const szer = p.rzeki[4 * i + 2];
    if (szer < 8 || p.poziomy[i] < 50 || p.poziomy[i] > 1700) continue;
    const { lon, lat } = naRzece(p, i, 0.37), d = Math.abs(lon - 0.61) + Math.abs(lat - 0.21);
    if (d > 0.36) continue;
    const gora = punkt(lon, lat), g = gora.grunt;
    if (!mokro(g) || g.rzeka > -0.006) continue;
    const ocena = Math.min(16, szer) - 22 * d + 0.9 * Math.min(g.spadek * 1000, 18) + 6 * g.skalna;
    lista.push({ gora, ocena });
  }
  lista.sort((a, b) => b.ocena - a.ocena);
  for (const { gora } of lista) {
    const { miejsce: [lon, lat], grunt: g } = gora, rownoleznik = R * Math.cos(lat);
    const wBok = d => punkt(lon + d * g.nurtN / rownoleznik, lat - d * g.nurtE / R);
    // Pierwszy brzeg od osi po obu stronach, z pełną rzeźbą gruntu.
    const brzegi = [];
    for (const strona of [-1, 1]) {
      let a = 0;
      while (a < 900 && mokro(wBok(strona * (a + 12)).grunt)) a += 12;
      if (a < 60 || a >= 900) break;
      let b = a + 12;
      for (let i = 0; i < 7; i++) {
        const d = (a + b) / 2;
        if (mokro(wBok(strona * d).grunt)) a = d; else b = d;
      }
      const lad = wBok(strona * (b + 15)).grunt;
      if (!(lad.brt > 0 && lad.teren > 0)) break;
      brzegi.push({ strona, d: a, skala: lad.skalna });
    }
    if (brzegi.length < 2) continue;
    for (const { strona, d } of brzegi.sort((a, b) => b.skala - a.skala)) {
      // Na Marsie przy krawędzi występują szerokie, zalesione łachy.
      const blisko = mars ? gora : wBok(strona * (d - 22)), brzeg = wBok(strona * (d - (mars ? 114 : 5)));
      const { miejsce: [x, y], grunt: z } = blisko;
      if (![z, brzeg.grunt].every(mokro)) continue;
      // Wolna kamera stoi ok. 48 m w górę rzeki od celu. Zakole nie może wprowadzić jej w skarpę.
      if (![-48, -24, 40].every(t => mokro(planeta.grunt(x + t * z.nurtE / rownoleznik, y + t * z.nurtN / R)))) continue;
      const linia = brzegiRzek ? wBok(strona * d) : undefined;
      return { blisko, gora, brzeg, linia, strona, szerokosc: Math.round(brzegi[0].d + brzegi[1].d) };
    }
  }
  throw Error('Brak szerokiego odcinka rzeki z widocznym brzegiem');
}

// Przekrój na zdjęciu pionowo w dół. W stronę środka rzeki jest turkusowa woda, w drugą trawa i skały.
// Głosy z kilku odległości od każdego punktu pozwalają ominąć pojedynczy głaz i pianę.
function liniaBrzegu({ width: w, height: h, data }, pole, strona) {
  const skala = h / pole, wyniki = [];
  const piksel = (x, y) => 4 * (Math.round(h / 2 - y * skala) * w + Math.round(w / 2 + x * skala));
  const bok = Math.min(42, w / skala / 2 - 12);
  for (let y = -21; y <= 21; y++) {
    let najlepszy = null;
    for (let x = -bok; x <= bok; x += 0.5) {
      let zgodne = 0;
      for (const dy of [-1, 0, 1]) for (const d of [1, 2, 4, 7, 11]) {
        const a = piksel(x - d * strona, y + dy), b = piksel(x + d * strona, y + dy);
        if (data[a + 2] > data[a] + 13 && data[a + 1] > data[a] + 10) zgodne++;
        if (Math.max(data[b], data[b + 1]) > data[b + 2] + 6) zgodne++;
      }
      const ocena = zgodne - Math.abs(x) * 0.1 - Math.abs(y) * 0.07;
      if (zgodne >= 20 && (!najlepszy || ocena > najlepszy.ocena)) najlepszy = { x, y, ocena };
    }
    if (najlepszy) wyniki.push(najlepszy);
  }
  return wyniki.sort((a, b) => b.ocena - a.ocena);
}

/** Podgląd w rzucie z góry o tym samym azymucie co nurt. Przesunięcia w metrach, x w prawo, y w dół rzeki. */
async function znajdzBrzeg(p, az, strona) {
  const { k, cam } = await js(`h.ustaw({pauza:true}); h.przelaczniki.ustaw('brzegiRzek','nowe'); await h.runFrames(6);
    return { k:h.kule().find(v=>v.id==='${ID}'), cam:h.kameraKlatki() }`);
  const m = new Float64Array(9), cos = Math.cos(az * D), sin = Math.sin(az * D);
  osieGlobu(...p.miejsce, m);
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  // Cel kamery podąża za interpolowaną ramą. Usuń jej przesunięcie względem wybranego punktu brzegu.
  const d = [k.x, -k.y, 0].map((v, i) => v + m[i+6]*(k.R + p.grunt.h) - cam.cel[i]);
  const dx = dot(d, cam.prawo), dy = dot(d, cam.gora), dz = -dot(d, cam.przod);
  const przes = (x, y, z) => [(x + dx)*cos - (y + dy)*sin, (x + dx)*sin + (y + dy)*cos, -1500 + dz + z];
  const { c, pnie } = await js(`h.kamera({przes:${JSON.stringify(przes(0,0,0))}}); await (${czekajNaBrzeg})(h);
    const pnie=[];
    window.Core3D.scene.traverse(o=>{
      if(o.name!=='Rzeka — powalone drzewa' || !o.visible || !o.userData.offset) return;
      const g=o.geometry, a=g.attributes.korzen, os=g.attributes.osPnia, b=o.userData.offset;
      for(let i=0;i<Math.min(g.instanceCount,a.count);i++)
        pnie.push([a.getX(i)+b.x,a.getY(i)+b.y,a.getZ(i)+b.z,os.getW(i)]);
    });
    return {c:h.kameraKlatki(),pnie}`);
  const plik = 'brzegi-przeglad';
  await zdjecie(plik);
  const linia = liniaBrzegu(readPng(join(out, plik + '.png')), 54, strona);
  const oko = {}, poziom = geografia(c.position.x - k.x, c.position.y + k.y, c.position.z, oko) - k.R - c.odleglosc;
  osieGlobu(oko.lon, oko.lat, m);
  const a = Math.sin(oko.lon), b = Math.cos(oko.lon), u = Math.sin(oko.lat), v = Math.cos(oko.lat);
  const lista = [];
  for (const [X, Y, Z, skala] of pnie) {
    // Korzeń względem punktu pod kamerą w osiach generatora → EN → osie sceny → prawo i góra obrazu.
    const e = a*X + b*Z, n = u*b*X + v*Y - u*a*Z, z = -v*b*X + u*Y + v*a*Z - poziom;
    const r = [0, 1, 2].map(i => m[i]*e + m[i+3]*n);
    const x = dot(r, c.prawo), y = dot(r, c.gora);
    if (Math.abs(y) > 22 || Math.abs(x) > 42 || Math.abs(z) > 5) continue;
    const pas = linia.find(l => Math.abs(l.y - y) < 1.6);
    const od = Math.abs(x - (pas?.x ?? 0));
    const ocena = skala * 3 - od * 0.5 - Math.abs(y) * 0.08;
    lista.push({ x, y, z, skala, ocena, linia: pas?.x });
  }
  lista.sort((a, b) => b.ocena - a.ocena);
  const pien = lista[Number(args.pien ?? 1) - 1];
  const punkt = pien ?? linia[0] ?? { x: 0, y: 0 };
  const x = punkt.x + strona * Number(args.odBrzegu || 0), y = punkt.y + Number(args.wzdluz || 0);
  const obrot = Number(args.obrot || 0);
  if (![x, y, obrot].every(Number.isFinite)) throw Error('Przesunięcie i obrót brzegu muszą być liczbami');
  return { przes: przes(x, y, (pien?.z ?? 0) + 0.2), obrot, x, y, pien, pnie: lista.length, linia: linia[0], korekta: [dx, dy, dz] };
}

// Stan okien dotyczy ostatniego rysunku. Po przełączeniu F2 poczekaj najpierw na nowy rysunek i kilka kolejnych gotowych.
async function czekajNaBrzeg(h) {
  const limit = performance.now() + 30000;
  for (let gotowe = 0; gotowe < 3;) {
    await h.runFrames(4);
    gotowe = h.planeta21.rosliny() ? gotowe + 1 : 0;
    if (performance.now() > limit) throw Error('Nie zakończyła się odbudowa płatów brzegu');
  }
}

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
