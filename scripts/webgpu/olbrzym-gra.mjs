// Gazowe olbrzymy z lotem w głąb chmur: zrzuty, pomiar i lot na sterach.
//   node scripts/webgpu/olbrzym-gra.mjs --szybko [--start jowisz] [--kadry orbita,strefa,…] [--out .tmp/olbrzym/a]
//     lekka strona (`planeta-lotu/strona.js`): ten sam obraz co w grze, bez okrętów i fizyki
//   --profil proba,…        po kadrach planety te same kadry z innymi profilami (`<kadr>-proba.png`), bez zmiany grafu
//   --miejsca nazwa:E,N,wys,kat,az,pole;…   własne kadry (E, N [°] od środka mapy, wys [km] nad 1 barem, pole kadru [m])
//   --para                  każdy kadr także z samą kulą (`<kadr>-kula.png`), do porównania barwy i położenia
//   --lekko orbita,…        po reszcie te kadry w najniższej rozdzielczości chmur (`<kadr>-lekko.png`), jak na starcie regulatora płynności
//   --czas 0                czas materiałów stoi (domyślnie)   --pomiar   czas karty w każdym kadrze
//   --width 1600 --height 900
// Bez --szybko: prawdziwa gra (gra.html, duży układ). --lot  zejście sterami w głąb i powrót na orbitę, --podroz  TRAVEL TO spod Ziemi.
//   --dol 80,30 --gora 120   wysokości zrzutów w locie [km], w dół i w górę   --niebo  na starcie także cztery strony nieba
//   --f2 okretGracza=supercapital-mars   lot innym okrętem (supercapital-tn to Aquila)
// Kod 1: błąd konsoli albo karty, pipeline zbudowany w klatce, nieudany lot.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kierunekMapy } from '../../src/game/olbrzymy/doba.js';
import { PLANETY_LOTU } from '../../src/gra/planeta21/planetyLotu.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

const args = parseArgs(), tryb = args.start || 'jowisz', out = args.out || '.tmp/olbrzym/a', D = Math.PI / 180;
const id = Object.keys(PLANETY_LOTU).find(k => tryb in PLANETY_LOTU[k].tryby);
// Wysokość [km] nad 1 barem, kat od pionu [°] (90 to horyzont), az [°], pole [m] w pionie kadru przy okręcie.
const KADRY_CIAL = { jupiter: {
  kula: { E: -46.5, N: -15.4, wys: 141, kat: 0, az: 0, pole: 3.4e7 },
  daleko: { E: -46.5, N: -15.4, wys: 141, kat: 0, az: 0, pole: 4.2e6 },
  przejscie: { E: -46.5, N: -15.4, wys: 141, kat: 0, az: 0, pole: 2.3e6 },
  zTysiaca: { E: -46.5, N: -15.4, wys: 141, kat: 0, az: 0, pole: 1.3e6 },
  podPrzejsciem: { E: -46.5, N: -15.4, wys: 141, kat: 0, az: 0, pole: 7e5 },
  plama: { E: -47.6, N: -14, wys: 141, kat: 58, az: 180, pole: 4e5 },
  orbita: { E: -46.5, N: -15.4, wys: 141, kat: 60, az: 180, pole: 3200 },
  uskok: { E: -40, N: -9.5, wys: 60, kat: 72, az: 0, pole: 3200 },
  nadChmurami: { E: -46.5, N: -15.4, wys: 45, kat: 80, az: 180, pole: 3200 },
  naBrzegu: { E: -46.5, N: -15.4, wys: 22, kat: 84, az: 180, pole: 3200 },
  poludnie: { E: 10, N: -12, wys: 45, kat: 78, az: 0, pole: 3200 },
  poludnieNisko: { E: 10, N: -12, wys: 30, kat: 74, az: 20, pole: 5200 },
  poludnieZGory: { E: 10, N: -12, wys: 141, kat: 0, az: 0, pole: 7e5 },
  wChmurze: { E: -30, N: -4, wys: 14, kat: 84, az: 90, pole: 3200 },
  // Pod białą strefą: przerwa między pokrywą a piętrem wodorosiarczku, potem nad chmurami wodnymi i w mroku.
  pietro2: { E: -30, N: -4, wys: -14, kat: 82, az: 90, pole: 3200 },
  strop: { E: -46.5, N: -15.4, wys: -25, kat: 74, az: 20, pole: 5200 },
  pietro3: { E: -30, N: -4, wys: -53, kat: 82, az: 90, pole: 3200 },
  glebia: { E: -30, N: -4, wys: -100, kat: 84, az: 90, pole: 3200 }
}, saturn: {
  kula: { E: 20, N: 27, wys: 141, kat: 0, az: 0, pole: 3.4e7 },
  pasy: { E: 20, N: 27, wys: 141, kat: 0, az: 0, pole: 4.2e6 },
  podPrzejsciem: { E: 20, N: 27, wys: 141, kat: 0, az: 0, pole: 7e5 },
  orbita: { E: 20, N: 27, wys: 141, kat: 60, az: 180, pole: 3200 },
  szesciokat: { E: 20, N: 89.8, wys: 141, kat: 0, az: 0, pole: 8.5e6 },
  okoZGory: { E: 20, N: 89.9, wys: 141, kat: 0, az: 0, pole: 1.7e6 },
  wOku: { E: 20, N: 89.7, wys: -8, kat: 85, az: 20, pole: 5200 },
  scianaOka: { E: 20, N: 87.6, wys: 40, kat: 83, az: 0, pole: 5200 },
  bokSzesciokata: { E: 20, N: 77.2, wys: 24, kat: 84, az: 0, pole: 5200 },
  nadChmurami: { E: 20, N: 27, wys: 48, kat: 80, az: 180, pole: 3200 },
  wChmurze: { E: 20, N: 27, wys: 4, kat: 84, az: 20, pole: 3200 },
  strop: { E: 20, N: 27, wys: -38, kat: 82, az: 20, pole: 5200 },
  pietro2: { E: 20, N: 27, wys: -48, kat: 76, az: 90, pole: 5200 },
  podDrugim: { E: 20, N: 27, wys: -92, kat: 82, az: 20, pole: 5200 },
  pietro3: { E: 20, N: 27, wys: -128, kat: 78, az: 90, pole: 5200 },
  glebia: { E: 20, N: 27, wys: -168, kat: 82, az: 20, pole: 5200 }
}, neptune: {
  // Wielka Ciemna Plama ma środek w (25, −22), białe chmury leżą na jej południowym brzegu.
  daleko: { E: 25, N: -24, wys: 141, kat: 0, az: 0, pole: 4.2e6 }, przejscie: { E: 25, N: -24, wys: 141, kat: 0, az: 0, pole: 2.3e6 },
  podPrzejsciem: { E: 25, N: -25, wys: 141, kat: 0, az: 0, pole: 7e5 }, bezChmur: { E: 60, N: -12, wys: 141, kat: 0, az: 0, pole: 7e5 },
  start: { E: 34, N: -27.5, wys: 141, kat: 62, az: 40, pole: 3200 }, dziura: { E: 30, N: -26, wys: 48, kat: 66, az: 40, pole: 5200 },
  nadChmurami: { E: 24, N: -31, wys: 85, kat: 76, az: 0, pole: 3200 }, podBialymi: { E: 24, N: -29, wys: 34, kat: 80, az: 0, pole: 3200 },
  wDziurze: { E: 25, N: -22, wys: -22, kat: 80, az: 30, pole: 3200 }, podPokrywa: { E: 60, N: -12, wys: -28, kat: 78, az: 20, pole: 5200 },
  glebia: { E: 25, N: -22, wys: -75, kat: 80, az: 20, pole: 5200 }
} };
// Planeta bez własnych kadrów: te same ujęcia nad jej miejscem startu.
const ogolne = ([E, N]) => ({
  daleko: { E, N, wys: 141, kat: 0, az: 0, pole: 4.2e6 }, przejscie: { E, N, wys: 141, kat: 0, az: 0, pole: 2.3e6 }, podPrzejsciem: { E, N, wys: 141, kat: 0, az: 0, pole: 7e5 },
  orbita: { E, N, wys: 141, kat: 60, az: 180, pole: 3200 }, nadChmurami: { E, N, wys: 45, kat: 80, az: 180, pole: 3200 },
  podPokrywa: { E, N, wys: -28, kat: 78, az: 20, pole: 5200 }, glebia: { E, N, wys: -100, kat: 82, az: 20, pole: 5200 }
});
const KADRY = KADRY_CIAL[id] ?? ogolne(PLANETY_LOTU[id].start);
for (const [nazwa, liczby] of args.miejsca ? String(args.miejsca).split(';').map(w => w.split(':')) : []) {
  const [E, N, wys, kat, az, pole] = liczby.split(',').map(Number);
  KADRY[nazwa] = { E, N, wys, kat, az, pole };
}
const wybrane = args.kadry ? String(args.kadry).split(',') : args.miejsca ? String(args.miejsca).split(';').map(w => w.split(':')[0]) : Object.keys(KADRY);
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5663));
const chrome = await startChrome({ width: Number(args.width || 1600), height: Number(args.height || 900) });
const { cdp } = chrome, logi = await attachLogs(chrome), raport = { tryb, kadry: {}, bledy: [] };
const js = (s, ms = 90000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
// Rysowanie i obliczenia osobno: klatka, której znaczniki obliczeń nie zmieściły się w puli, podaje samo rysowanie.
const czasKarty = `const C=window.Core3D, R=[], O=[]; let r=C.gpuFrameSamples, o=C.gpuComputeSamples;
  await h.runFrames(16); r=C.gpuFrameSamples; o=C.gpuComputeSamples;
  for(let i=0;i<110;i++){ await h.runFrames(1); if(C.gpuFrameSamples!==r){r=C.gpuFrameSamples; R.push(C.gpuFrameMs);} if(C.gpuComputeSamples!==o){o=C.gpuComputeSamples; O.push(C.gpuComputeMs);} }
  const w=(l,u)=>l.length?+l.sort((p,q)=>p-q)[Math.floor(u*(l.length-1))].toFixed(2):null;
  return {rysowanie:w(R,.5),obliczenia:w(O,.5),razem:R.length&&O.length?+(w(R,.5)+w(O,.5)).toFixed(2):null,razemDolne:R.length&&O.length?+(w(R,.1)+w(O,.1)).toFixed(2):null,probek:[R.length,O.length]}`;
let zle = 0;
try {
  const t0 = Date.now(), f2 = args.f2 ? '&' + String(args.f2).split(',').map(p => p.split('=').map(encodeURIComponent).join('=')).join('&') : '';
  const strona = args.szybko ? 'scripts/webgpu/planeta-lotu/strona.html?ukladPlanet=dzisiejszy' : 'gra.html?ukladPlanet=duzy';
  await cdp.send('Page.navigate', { url: `${base}/${strona}&planeta21=${args.podroz ? 'wyl' : tryb}${f2}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 300000)) throw new Error('Gra nie wystartowała');
  const blad = await js('return h.error');
  if (blad) throw new Error('Start: ' + blad);
  raport.startMs = Date.now() - t0;
  // Najwyżej cztery klatki w kolejce karty (jak `mars-gra.mjs`), inaczej zegar karty nie nadąża z rozliczaniem.
  await js(`const q=window.Core3D.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[]; let ost=0;
    window.requestAnimationFrame=f=>raf(async()=>{ if(konce.length>=4) await konce.shift(); const z=${Number(args.przerwa ?? 5)}+ost-performance.now();
      if(z>0) await new Promise(r=>setTimeout(r,z)); ost=performance.now(); const p=window.Core3D.gpuFrameId; f(performance.now());
      if(window.Core3D.gpuFrameId!==p) konce.push(q.onSubmittedWorkDone()); }); await h.runFrames(6)`);
  const cialo = await js(`return h.kule().find(k=>k.id==='${id}')`), { R } = cialo;
  if (args.czas !== 'biegnie' && !args.lot && !args.podroz) await js(`h.planeta21.pomiar({czas:${Number(args.czas || 0)}})`);
  const profile = ['', ...(args.profil ? String(args.profil).split(',') : [])], lekko = args.lekko ? String(args.lekko).split(',').map(n => ['lekko', n]) : [];
  for (const [profil, nazwa] of args.lot || args.podroz ? [] : [...lekko, ...profile.flatMap(p => wybrane.map(n => [p, n]))]) {
    const k = KADRY[nazwa], plik = nazwa + (profil && '-' + profil);
    await js(`h.wnetrze.obraz.skalaChmur(${profil === 'lekko' ? 0.4 : 1})`);
    if (profil && profil !== 'lekko' && nazwa === wybrane[0]) await js(`const m=await import('/src/game/olbrzymy/profile/${profil}.js'); h.wnetrze.obraz.scena.ustawProfil(Object.values(m)[0])`);
    if (!k) throw new Error('Nieznany kadr ' + nazwa);
    await js(`h.ustaw({klawisze:[],pauza:false}); await h.ustawGracza('${id}',${kierunekMapy(cialo, (k.E + 180) * D, k.N * D).map(v => v * (R + k.wys * 1000)).join()});
      h.kamera({tryb:'wolna',kat:${k.kat},az:${k.az},przes:[0,0,0],zoom:innerHeight/${k.pole}}); await h.runFrames(10)`);
    const w = raport.kadry[plik] = args.pomiar ? await js(czasKarty) : {};
    await screenshotPng(cdp, join(out, plik + '.png'));
    if (args.para && !profil) {
      await js('h.planeta21.pomiar({czas:0,chmury:0}); await h.runFrames(6)');
      await screenshotPng(cdp, join(out, nazwa + '-kula.png'));
      await js('h.planeta21.pomiar({czas:0}); await h.runFrames(4)');
    }
    console.log(plik, JSON.stringify(w));
  }
  const stan = async () => js(`const a=h.planeta21.stan(), C=window.Core3D, ms=[]; for(let i=C.gpuFrameId-40;i<C.gpuFrameId;i++){const t=C.gpuFrameMsOf(i); if(t>=0) ms.push(t);} ms.sort((p,q)=>p-q);
    return a && {h:Math.round(a.h), vz:Math.round(a.vz), bar:+(a.cis/1e5).toFixed(3), T:Math.round(a.temp), rozbity:a.rozbity, naGruncie:a.naGruncie, gpu:ms.length?+ms[ms.length>>1].toFixed(2):null, panel:document.querySelector('#lot-planetarny:not([hidden])')?.innerText.replace(/\s+/g,' ')}`);
  const wolna = (kat, az, pole) => js(`h.kamera({tryb:'wolna',kat:${kat},az:${az},przes:[0,0,0],zoom:innerHeight/${pole}}); await h.runFrames(12)`);
  if (args.podroz) {
    // spod Ziemi, bez przeładowania strony: dane planety wchodzą w skoku
    await js(`h.kamera({tryb:'gra',zoom:0.19}); await h.naped.lec('${id}')`);
    const t1 = Date.now(); let w = null;
    while (Date.now() - t1 < 150000) {
      w = await js('await h.runFrames(4); return {p:!!h.naped.stan()?.podroz, w:h.planeta21.wymiana(), o:h.naped.stan()?.ostatniaPodroz?.id, a:!!h.planeta21.stan()}');
      if (!w.p && Date.now() - t1 > 1500) break;
    }
    // Automat oddaje stery krok przed włączeniem strefy lotu, a dane planety mogą dojść chwilę po przylocie.
    await waitFor(cdp, 'window.__gra.planeta21.stan()', 15000);
    w = await js('return {p:!!h.naped.stan()?.podroz, w:h.planeta21.wymiana(), o:h.naped.stan()?.ostatniaPodroz?.id, a:!!h.planeta21.stan()}');
    raport.podroz = { s: (Date.now() - t1) / 1000, ...w, stan: await stan() };
    if (w.o !== id || w.w?.aktywna !== id || !w.a) raport.bledy.push('Podróż: ' + JSON.stringify(raport.podroz));
    await wolna(62, 180, 3200); await screenshotPng(cdp, join(out, 'podroz-przylot.png'));
    console.log('podróż', JSON.stringify(raport.podroz));
    await js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',bubbles:true})); await h.runFrames(4); window.dispatchEvent(new KeyboardEvent('keyup',{code:'Space',bubbles:true})); const t=performance.now(); while(performance.now()-t<9000 && Math.abs(h.planeta21.stan()?.kat ?? 0)>0.03) await h.runFrames(4)");
  }
  if (args.lot) {
    const progi = (a, domyslne) => typeof a === 'string' ? a.split(',').map(Number) : domyslne;
    raport.lot = [];
    // kadr, który gracz widzi zaraz po wyborze startu w F2, bez ruszania kamery
    if (args.niebo) await screenshotPng(cdp, join(out, 'start-gracza.png'));
    await wolna(74, 20, Number(args.pole || 5200));
    const zapisz = async n => { const s = await stan(); raport.lot.push({ n, ...s }); await screenshotPng(cdp, join(out, `lot-${n}.png`)); console.log(n, JSON.stringify(s)); };
    await zapisz('start');
    if (args.niebo) {
      for (const az of [0, 90, 180, 270]) { await wolna(88, az, Number(args.pole || 5200)); await screenshotPng(cdp, join(out, `niebo-${az}.png`)); }
      await wolna(74, 20, Number(args.pole || 5200));
    }
    for (const [klawisze, wysokosci, znak] of [["'KeyF','ShiftLeft'", progi(args.dol, [80, 30, 5, -25, -55, -95]), 1], ["'KeyR','ShiftLeft'", progi(args.gora, [-40, 15, 120]), -1]]) {
      await js(`h.ustaw({klawisze:[${klawisze}]})`);
      for (const p of wysokosci) {
        const t1 = Date.now(); let a = null;
        while (Date.now() - t1 < 150000) { a = await js('await h.runFrames(3); return h.planeta21.stan()'); if (!a || a.rozbity || (a.h - p * 1000) * znak <= 0) break; }
        await zapisz((znak > 0 ? 'w-dol' : 'w-gore') + p);
        if (!a || a.rozbity || a.naGruncie || (a.h - p * 1000) * znak > 0) { raport.bledy.push('Lot nie doszedł do ' + p + ' km'); break; }
      }
    }
    await js('h.ustaw({klawisze:[]}); await h.runFrames(5)');
  }
  const s = await js('return h.stats()');
  raport.sync = s.pipelineSync; raport.syncNazwy = s.pipelineSyncNazwy; raport.czasy = s.czasy;
  raport.bledy.push(...(s.bledy ?? []));
} catch (e) { raport.bledy.push(String(e?.stack || e)); }
finally {
  raport.konsola = logi.errors().slice(0, 12);
  if (raport.bledy.length || raport.konsola.length || raport.sync) zle++;
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  console.log('start', raport.startMs, 'sync', raport.sync, raport.syncNazwy ?? '', raport.bledy.slice(0, 4).join('\n').slice(0, 3000), JSON.stringify(raport.konsola).slice(0, 2500));
  await chrome.close?.();
  await server.close?.();
}
process.exit(zle ? 1 : 0);
