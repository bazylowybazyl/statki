// node scripts/webgpu/atlas-planeta21.mjs --width 2611 --height 1279 [--podroz] [--lot]
// --chmury [--kontrola] [--kadry dolina,stok,front,bok,nisko,wejscie,wysoko,orbita]
// --chmury --kadry podejscie,gory60,gory100,goryBok --gory (dodatkowo zejście na sterach)
// --chmury --gory --lot przedłuża pomiar do dolnego pułapu nad górami.
// --chmury --ruch [--rozmiar] obraca kamerę i wraca do tej samej pozycji i fazy pogody.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { readPng } from './png.mjs';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

// --kosmos mierzy te same pozycje i stery po włączeniu i wyłączeniu planety.
const args = parseArgs(), out = args.out || '.tmp/atlas21';
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(5622);
const chrome = await startChrome({ width: Number(args.width || 1440), height: Number(args.height || 900) });
const { cdp } = chrome, logs = await attachLogs(chrome);
const js = (s, ms = 60000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const raport = [];
async function kadr(nazwa, ile = 48) {
  const w = await js(`await h.runFrames(14);
    const C=window.Core3D, poczatek=C.gpuFrameId, t=performance.now();
    await h.runFrames(${ile});
    const ms=(performance.now()-t)/${ile}, s=h.stats();
    const probki=[];
    for (let i=poczatek; i<C.gpuFrameId; i++) {
      const koszt=C.gpuFrameMsOf(i);
      if (koszt>=0) probki.push(koszt);
    }
    probki.sort((a,b)=>a-b);
    const p=q=>+probki[Math.floor(q*probki.length)].toFixed(3);
    const gpuRazem=probki.length ? {n:probki.length,mediana:p(0.5),p95:p(0.95)} : null;
    return {ms,...s.klatka,seria:Math.round(1000/ms),gpuRazem,lot:h.planeta21.stan(),sync:s.pipelineSync,bledy:s.bledy}`);
  raport.push({ nazwa, ...w });
  console.log(nazwa, JSON.stringify(w).slice(0,600));
  await screenshotPng(cdp, join(out,nazwa+'.png'));
  assert.deepEqual(w.bledy, []);
}
async function uruchom(tryb) {
  await cdp.send('Page.navigate', { url: base + '/gra.html?planeta21=' + tryb });
  assert(await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 200000), 'Start gry');
  assert.equal(await js('return h.error'),null);
  await js(`const device=window.Core3D.renderer.backend.device;
    window.__bledyChmur=[];
    device.addEventListener('uncapturederror', e=>window.__bledyChmur.push(e.error.message))`);
  assert.equal(await js("return h.naped.cele().some(c=>c.id==='planeta21')"),tryb !== 'wyl');
}
async function kosmos() {
  let pozycja;
  for (const tryb of ['sol','wyl']) {
    await uruchom(tryb);
    if (!pozycja) pozycja = await js(`const ks=h.kule(), p=ks.find(k=>k.id==='planeta21'), s=ks.find(k=>k.id==='sun');
      return {x:p.x-s.x,y:s.y-p.y,R:p.R}`);
    const {x,y,R} = pozycja;
    await js("await h.runFrames(540);h.ustaw({klawisze:['KeyR']})");
    await kadr(tryb+'-ziemia', 960);
    for (const [n,dy,az] of [['glob',3*R,180],['pas',-3*R,0]]) {
      await js(`h.ustaw({klawisze:[]});
        await h.ustawGracza('sun',${x},${y+dy},0,0);
        h.kamera({tryb:'wolna',kat:89,az:${az}});
        h.ustaw({klawisze:['KeyW']});
        await h.runFrames(540)`);
      await kadr(tryb+'-'+n, 960);
    }
    assert.equal(await js('return h.stats().pipelineSync'), 0);
    assert.deepEqual(await js('return window.__bledyChmur'), []);
  }
  assert.deepEqual(logs.errors(),[]);
}
// Znacznik GPU dostajemy z opóźnieniem. Kojarzymy go z wysokością
// w chwili rysowania po numerze klatki Core3D, tak jak w panelu P.
async function zacznijZejscie(prog) {
  await js(`const C=window.Core3D, lot=[], wysokosc=new Float64Array(1024);
    const raf=window.__przywrocRaf || requestAnimationFrame.bind(window);
    let kolejny=C.gpuFrameId;
    function mierz() {
      const s=h.planeta21.stan(), f=C.gpuFrameId-1;
      if(!s || f<0) return;
      wysokosc[f%1024]=s.h;
      while(kolejny<=f) {
        const ms=C.gpuFrameMsOf(kolejny);
        if(ms===-2) break;
        if(ms>=0) lot.push([wysokosc[kolejny%1024],ms]);
        kolejny++;
      }
      if(s.h>${prog} && s.zapas>30) raf(mierz);
    }
    window.__pomiarLotu=lot;
    raf(mierz);
    h.ustaw({pauza:false,klawisze:['KeyF','ShiftLeft']})`);
}

async function raportZejscia() {
  const probki = await js("return window.__pomiarLotu");
  writeFileSync(join(out, 'zejscie.json'), JSON.stringify(probki));
  for (const [dol,gora] of [[120000,135000],[85000,120000],[40000,85000],[12000,40000],[1240,12000],[600,1240]]) {
    const ms=probki.filter(([h])=>h>=dol && h<gora).map(([,t])=>t).sort((a,b)=>a-b);
    if(!ms.length) continue;
    const p=q=>+ms[Math.floor(q*ms.length)].toFixed(2);
    const wyn={nazwa:'lot-'+dol+'-'+gora,probki:ms.length,gpuMs:p(0.5),p95:p(0.95)};
    raport.push(wyn);
    console.log(wyn);
  }
}

// Ruch w obie strony i powrót do tej samej klatki. Pomiar obejmuje okna
// po bokach kadłuba. Pomijamy radar, celownik, silniki oraz animowane HUD-y.
async function obrot(nazwa, kat, chmury) {
  const [w, h] = await js('return [innerWidth,innerHeight]');
  async function rozmiar(width, height) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    assert(await waitFor(cdp, 'innerWidth===' + width + ' && innerHeight===' + height, 5000));
    await js('await h.runFrames(4)');
  }
  for (const znak of [1, -1]) {
    if (args.rozmiar) {
      if (znak === 1) await rozmiar((w - 30) | 1, (h - 20) | 1);
      else await rozmiar(w, h);
    }
    await js(`for(let i=1;i<=16;i++) {
      const t=${znak}>0 ? i/16 : 1-i/16;
      h.kamera({az:t*23,kat:${kat}-t*8,zoom:innerHeight/(3200+t*200)});
      h.planeta21.pomiar({chmury:${chmury},czas:t});
      await h.runFrames(1)
    }
    await h.runFrames(${znak < 0 ? 32 : 3})`);
    const suf = znak > 0 ? '-obrot' : '-powrot';
    await screenshotPng(cdp,join(out,nazwa+suf+'.png'));
  }
  const a=readPng(join(out,nazwa+'.png')), b=readPng(join(out,nazwa+'-powrot.png'));
  assert.equal(a.width,b.width);
  assert.equal(a.height,b.height);
  let suma=0, zmienione=0, liczba=0;
  for (let y=Math.floor(a.height*0.25);y<a.height*0.70;y++) {
    for (let x=Math.floor(a.width*0.12);x<a.width*0.88;x++) {
      if (x>a.width*0.36 && x<a.width*0.65) continue;
      const i=(y*a.width+x)*4;
      const e=Math.max(Math.abs(a.data[i]-b.data[i]), Math.abs(a.data[i+1]-b.data[i+1]), Math.abs(a.data[i+2]-b.data[i+2]));
      suma+=e;
      if (e>2) zmienione++;
      liczba++;
    }
  }
  const wroc={nazwa:nazwa+'-powrot',srednia:+(suma/liczba).toFixed(4),powyzej2:zmienione,piksele:liczba};
  raport.push(wroc);
  console.log(wroc);
  // W małych oknach w pola pomiaru wchodzi ruchomy HUD. W pełnym kadrze
  // zostawiamy 0,5% na korony drzew, które odświeżają się po ruchu.
  if (a.width >= 1920 && a.height >= 1080) {
    assert(zmienione <= liczba * 0.005,
      `${nazwa} po powrocie kamery zmieniło się ${zmienione} z ${liczba} pikseli o więcej niż 2/255`);
  }
  assert.equal(await js('return h.stats().pipelineSync'), 0);
  assert.deepEqual(await js('return window.__bledyChmur'), []);
}

// Stała faza pogody, ta sama pozycja i ta sama kamera do pomiaru kosztu i różnic obrazu.
// GPU klatki i compute są osobnymi licznikami. Zbieramy tylko nowe wyniki.
async function chmury() {
  await uruchom('orbita');
  // Chrome bez synchronizacji potrafi zakolejkować setki klatek. Trzymamy
  // najwyżej trzy w locie, żeby czasy GPU pochodziły z mierzonej pozycji.
  await js(`const q=window.Core3D.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window);
    window.__przywrocRaf=raf;
    const konce=[];
    window.requestAnimationFrame=f=>raf(async ()=>{
      if(konce.length>=3) await konce.shift();
      f(performance.now());
      konce.push(q.onSubmittedWorkDone());
    });
    await q.onSubmittedWorkDone()`);
  const R = await js("return h.kule().find(k=>k.id==='planeta21').R");
  const dolina = [28.518*Math.PI/180,20.4415*Math.PI/180];
  const gory = [0.624807081,0.222799269], front = [0.916,0.69];
  const kadry = [
    ['dolina',dolina,4200,40], ['stok',gory,6800,40], ['front',front,6400,40],
    ['bok',front,3800,82], ['nisko',dolina,420,82], ['wejscie',dolina,94500,40],
    ['wysoko',dolina,23000,40], ['orbita',dolina,141000,40],
    ['podejscie',gory,82600,40], ['grzbiet',gory,4500,40], ['niz',front,78600,40],
    ['gory60',gory,60000,40], ['gory100',gory,100000,40], ['goryBok',gory,82600,71],
    ['gory36',gory,36000,40], ['gory20',gory,20000,40], ['gory12',gory,12000,40],
    ['pod',dolina,420,40], ['horyzont',dolina,4100,82]
  ];
  for (const [n, [lon,lat], wys, kat] of kadry) {
    if (args.kadry && !String(args.kadry).split(',').includes(n)) continue;
    const m = new Float64Array(9);
    osieGlobu(lon,lat,m);
    const xyz = m.slice(6).map(v=>v*(R+wys));
    await js(`h.ustaw({pauza:false}); h.kamera({tryb:'wolna',kat:${kat},az:0,zoom:innerHeight/3200});
      await h.ustawGracza('planeta21',${xyz.join(',')});
      await h.runFrames(12)`);
    assert(await waitFor(cdp,'window.__gra.planeta21.stan() && window.__gra.stats().fizyka.czas > 0',10000));
    await js("h.ustaw({pauza:true}); await h.runFrames(3)");
    for (const wl of args.kontrola ? [1,0] : [1]) {
      const w = await js(`h.planeta21.pomiar({chmury:${wl},czas:0});
        await h.runFrames(32);
        const C=window.Core3D, r=[], k=[], t=performance.now(), n=64;
        let a=C.gpuFrameSamples,b=C.gpuComputeSamples;
        for (let i=0;i<n;i++) {
          await h.runFrames(1);
          if(a!==C.gpuFrameSamples){a=C.gpuFrameSamples;r.push(C.gpuFrameMs)}
          if(b!==C.gpuComputeSamples){b=C.gpuComputeSamples;k.push(C.gpuComputeMs)}
        }
        const ms=(performance.now()-t)/n;
        function med(v){return +(v.sort((x,y)=>x-y)[v.length>>1]||0).toFixed(3)}
        const s=h.stats();
        return {render:med(r),compute:med(k),probki:[r.length,k.length],ms:+ms.toFixed(2),fps:Math.round(1000/ms),
          wys:Math.round(h.planeta21.stan().h),sync:s.pipelineSync,bledy:s.bledy}`);
      const nazwa = n+(wl?'':'-bez');
      console.log(nazwa,JSON.stringify(w));
      raport.push({nazwa,...w});
      if (wl || args.ruch) {
        await screenshotPng(cdp,join(out,nazwa+'.png'));
        if (args.ruch) await obrot(nazwa, kat, wl);
      }
      assert.deepEqual(w.bledy,[]);
      assert.ok(w.probki.every(p=>p>=3), 'Brak świeżych pomiarów GPU');
      assert.equal(w.sync,0);
    }
  }
  if (args.lot || args.gory) {
    // Nad górami zostawiamy ograniczenie kolejki. Inaczej Chrome bez
    // synchronizacji potrafi skończyć zejście przed powrotem znaczników.
    const m = new Float64Array(9);
    osieGlobu(...(args.gory ? gory : front), m);
    const xyz = m.slice(6).map(v=>v*(R+(args.gory ? 112000 : 11950)));
    if (!args.gory) await js('window.requestAnimationFrame=window.__przywrocRaf');
    await js(`
      h.planeta21.pomiar(null); h.kamera({tryb:'gra'}); h.ustaw({pauza:false});
      await h.ustawGracza('planeta21',${xyz.join(',')});
      await h.runFrames(32)`);
    const doWys = args.gory ? (args.lot ? 600 : 35000) : 3100;
    // Czas kompilacji, liczba kadrów i wolniejsza wersja A/B nie mogą
    // przesunąć frontu przed dolotem. Wiatr wciąż wieje w czasie gry.
    await js(`const {SimClock}=await import('/src/game/simClock.js');
      const start=SimClock.render;
      h.planeta21.pomiar({get czas(){return SimClock.render-start}})`);
    await zacznijZejscie(doWys);
    assert(await waitFor(cdp,`window.__gra.planeta21.stan()?.h < ${args.gory ? 85000 : 6200}`,40000));
    await kadr(args.gory ? 'lot-gory' : 'lot-front', 96);
    if (args.gory && args.lot) {
      assert(await waitFor(cdp,'window.__gra.planeta21.stan()?.h < 12000',60000));
      await kadr('lot-gran', 12);
    }
    assert(await waitFor(cdp,`window.__gra.planeta21.stan()?.h < ${doWys} || window.__gra.planeta21.stan()?.zapas < 30`,60000));
    await js('h.ustaw({klawisze:[]})');
    await raportZejscia();
    if (args.gory) {
      const pasma = ['lot-40000-85000','lot-85000-120000'];
      if (args.lot) pasma.push('lot-12000-40000','lot-1240-12000');
      for (const nazwa of pasma) {
        assert.ok(raport.some(w=>w.nazwa===nazwa && w.probki>=5), 'Za mało pomiarów GPU w ' + nazwa);
      }
    }
    assert.equal(await js('return h.stats().pipelineSync'), 0);
  }
  assert.deepEqual(logs.errors(),[]);
}
async function lot() {
  await uruchom(args.podroz ? 'sol' : 'orbita');
  if (args.podroz) {
    await kadr('ziemia', 720);
    console.log(await js("return h.naped.lec('planeta21')"));
    if (!await waitFor(cdp, 'window.__gra.naped.stan()?.ostatniaPodroz?.id === "planeta21" && window.__gra.planeta21.stan()?.h < 160000', 200000)) {
      console.error(await js('return h.naped.stan()'));
      assert.fail('TRAVEL TO nie dotarł na orbitę');
    }
    console.log(await js('return h.naped.stan().ostatniaPodroz'));
  }
  await js("h.ustaw({klawisze:['KeyW']})");
  assert(await waitFor(cdp,'window.__gra.planeta21.stan()?.v > 100',10000));
  await kadr('orbita', 960);
  await js('h.ustaw({klawisze:[]})');
  if (args.lot) {
    await zacznijZejscie(600);
    for (const [n,prog] of [['wejscie',95000],['atmosfera',23000],['chmury',4300],['grunt',600]]) {
      assert(await waitFor(cdp, 'window.__gra.planeta21.stan()?.h < '+prog, 90000), n);
      await kadr(n, 12);
    }
    await raportZejscia();
    await js("h.ustaw({klawisze:[]}); h.kamera({tryb:'wolna',kat:80,zoom:1})");
    await kadr('horyzont');
    assert.match(await js("return h.naped.lec('earth')"), /137 km/);
    await js("h.ustaw({klawisze:['KeyW']})");
    assert(await waitFor(cdp,'window.__gra.planeta21.stan()?.v > 100',10000));
    await kadr('przelot');
    await js("h.kamera({tryb:'gra'}); h.ustaw({klawisze:['KeyR','ShiftLeft']})");
    assert(await waitFor(cdp,'window.__gra.planeta21.stan()?.h > 137000',120000));
    await js('h.ustaw({klawisze:[]})');
    await kadr('powrot', 480);
    if (args.powrot) {
      assert(await waitFor(cdp,'Math.abs(window.__gra.planeta21.stan()?.vz) < 1',45000), 'Wyhamowanie pionu');
      console.log(await js("return h.naped.lec('earth')"));
      assert(await waitFor(cdp,'window.__gra.naped.stan()?.ostatniaPodroz?.id === "earth"',200000), 'Powrót do Ziemi');
      await kadr('powrot-ziemia', 480);
      assert.equal(await js("return h.planeta21.stan()"), null);
    }
  } else if (args.podroz) {
    // Po prawdziwym dolocie dodatkowy kadr całej kuli w polu widzenia.
    await js("await h.ustawGracza('planeta21',0,-3*h.kule().find(k=>k.id==='planeta21').R,0);h.kamera({tryb:'wolna',kat:89,az:0});h.ustaw({klawisze:['KeyW']});await h.runFrames(180)");
    await kadr('glob', 960);
  } else {
    for (const h of [26000,4800,550]) {
      await js("await h.ustawGracza('planeta21',h.kule().find(k=>k.id==='planeta21').R+"+h+",0,0);await h.runFrames(18)");
      await kadr('wys-'+h);
    }
  }
  const s = await js('return h.stats()');
  assert.equal(s.pipelineSync,0, JSON.stringify(s.pipelineSyncNazwy));
  assert.deepEqual(logs.errors(),[]);
}
try {
  if (args.chmury) await chmury();
  else if (args.kosmos) await kosmos();
  else await lot();
  assert.deepEqual(await js('return window.__bledyChmur'), []);
} catch (e) {
  console.error(e.message.slice(0,700), logs.errors().slice(-3));
  try { await screenshotPng(cdp,join(out,'blad.png')); } catch {}
  process.exitCode = 1;
} finally {
  writeFileSync(join(out,'wynik.json'),JSON.stringify({raport,bledy:logs.errors()},null,2));
  await chrome.close();
  await server.close();
}
