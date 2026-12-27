// Las i trawa Planety 21: zrzuty i czas karty w stałych kadrach, od oka stojącego na łące do 2 km.
//   node scripts/webgpu/las21-gra.mjs [--out .tmp/las21/a] [--kadry grunt,nisko,…] [--pomiar] [--czesci]
//     [--lot 24 --krok 4] [--width 2560 --height 1440] [--chmury 0|1] [--gra]
// --pomiar   czas karty: wersje na przemian w tej samej chwili, 10% najkrótszych klatek (mediana) w ms
// --las gesty,przestrzenny,dawny    to samo dla lasu, trawa stoi wtedy na `nowa`
// --trawa nowa,dawna   każdy kadr z każdą trawą (przełącznik F2), pomiar na przemian
// --bez wzór dodatkowy zrzut bez siatek roślin o nazwie pasującej do wzoru (np. "trawa|kępy": sam grunt)
// --ukryj wzór siatki schowane przez cały przebieg, np. "drzewa|buk|zagajniki" do porównań samej łąki
// --slonce n kąt Słońca wokół planety [°] na lekkiej stronie
// --czesci   do pomiaru dokłada klatki bez drzew, bez obrazków drzew, bez trawy i bez całej roślinności
// --wersje "L.prog.value=1.5|L.prog.value=2"   do pomiaru dokłada nowy las po zmianie (L — moduł lasu, lekka strona)
// --ustaw "L.prog.value=2"   to samo na stałe, także do zrzutów
// --lot n    zamiast jednego zrzutu n kolejnych położeń co --krok metrów w stronę patrzenia
// --klatka s czas wiatru i chmur na jedno położenie lotu (domyślnie stoi)
// --gra      prawdziwa gra (domyślnie lekka strona `planeta-lotu`, ten sam obraz planety bez okrętów i fizyki)
// --startLas razem z --gra sprawdza start z F2 nad lasem i zapisuje też widok z okrętem
// --sesja plik  po przebiegu Chrome zostaje i czeka na następne polecenia: każda nowa linia pliku to opcje kolejnego przebiegu, wczytanego
//               z bieżącym kodem. Linia `koniec` albo 100 s ciszy zamyka. Jedno miejsce w kolejce Chrome wystarcza na poprawianie.
// Kod wyjścia 1: błąd strony albo pipeline kompilowany w klatce.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

// E, N — stopnie w osiach siatki planety; oko — metry nad gruntem w miejscu kadru; kat — 0 z góry, 90 poziomo;
// az — obrót kamery. Oko stoi RAMIE metrów za punktem kadru.
const RAMIE = 10.7, POLE = 10;
const KADRY = {
  grunt: { E: 40.08647, N: 9.06795, oko: 2, kat: 89, az: 30 },          // łąka po las, oko człowieka
  zmierzch: { E: 31.2205, N: 16.04434, oko: 2, kat: 89, az: 60 },       // to samo w cieniu chmur o zachodzie
  nisko: { E: 40.08647, N: 9.06795, oko: 12, kat: 86, az: 30 },         // niski lot nad łąką, tu widać koniec trawy
  korony: { E: 37.53119, N: 8.44285, oko: 25, kat: 83, az: 30 },        // nad czubkami gęstego lasu
  lot120: { E: 40.08647, N: 9.06795, oko: 120, kat: 80, az: 30 },
  lot300: { E: 40.08647, N: 9.06795, oko: 300, kat: 76, az: 30 },
  las300: { E: 37.53119, N: 8.44285, oko: 300, kat: 76, az: 30 },
  wys2000: { E: 37.53119, N: 8.44285, oko: 2000, kat: 62, az: 30 }
};

const start = parseArgs();
const { server, base } = await startVite(Number(start.port || 5643));
const chrome = await startChrome({ width: Number(start.width || 2560), height: Number(start.height || 1440) });
setTimeout(() => { console.error('Limit czasu przebiegu'); process.exit(3); }, Number(start.limit || (start.sesja ? 1200 : 240)) * 1000).unref();
const { cdp } = chrome, logs = await attachLogs(chrome);
const js = (s, ms = 90000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
let zle = 0;

async function przebieg(args) {
  const out = args.out || '.tmp/las21/a', raport = {};
  mkdirSync(out, { recursive: true });
  const wybrane = args.kadry ? String(args.kadry).split(',') : Object.keys(KADRY);
  for (const n of wybrane) if (!KADRY[n]) throw new Error('Nieznany kadr: ' + n + ' (są: ' + Object.keys(KADRY).join(', ') + ')');
  const t0 = Date.now(), f2 = args.f2 ? '&' + String(args.f2).split(',').join('&') : '';
  await cdp.send('Page.navigate', { url: 'about:blank' });
  const miejsce = args.gra && args.startLas ? 'las21' : 'orbita';
  await cdp.send('Page.navigate', { url: `${base}/${args.gra ? 'gra.html' : 'scripts/webgpu/planeta-lotu/strona.html'}?ukladPlanet=dzisiejszy&planeta21=${miejsce}&plynnoscPlanet=pelna${args.slonce !== undefined ? '&slonce=' + args.slonce : ''}${f2}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 200000)) throw new Error('Strona nie wystartowała');
  const blad = await js('return h.error');
  if (blad) throw new Error(blad);
  console.log('wczytane po', (Date.now() - t0) / 1000, 's');
  // Najwyżej cztery klatki w kolejce karty, inaczej pomiar i zrzuty czekają na setki zaległych.
  await js(`const C=window.Core3D, q=C.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[]; let petla;
    window.requestAnimationFrame=f=>petla && petla!==f ? raf(f) : raf(async t=>{
      if(petla && petla!==f) return f(t);
      if(konce.length>=4) await konce.shift();
      const przed=C.gpuFrameId; f(performance.now());
      if(C.gpuFrameId!==przed){ petla=f; konce.push(q.onSubmittedWorkDone()); }
    });
    window.__rosliny=[]; C.scene.traverse(o=>{ if(o.isMesh && /^Planeta 21 — /.test(o.name)) window.__rosliny.push(o); });
    // Widoczność siatek ustawia scena co klatkę, więc części gasimy warstwą.
    const ukryte=${args.ukryj ? `new RegExp(${JSON.stringify(String(args.ukryj))})` : 'null'};
    window.__bez=(wzor)=>{ for(const o of window.__rosliny){ o.__maska??=o.layers.mask; o.layers.mask=wzor && wzor.test(o.name) || ukryte && ukryte.test(o.name) ? 0 : o.__maska; } }; window.__bez(null);
    await h.runFrames(10);`);
  const R = await js("return h.kule().find(k=>k.id==='planeta21').R");
  if (miejsce === 'las21') {
    if (!await waitFor(cdp, 'window.__gra.planeta21.rosliny() && window.__gra.planeta21.stan()?.nad < 600', 30000)) throw new Error('Brak startu nad lasem');
    await js('await h.runFrames(30)');
    await screenshotPng(cdp, join(out, 'start.png'));
  }
  if (args.gra) await js("h.pokazGracza(false); window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyH',bubbles:true}));window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyH',bubbles:true}));");
  const m = new Float64Array(9), rad = Math.PI / 180;
  async function stan(k, droga = 0) {
    const N = k.N + droga * Math.cos(k.az * rad) / R / rad, E = k.E + droga * Math.sin(k.az * rad) / R / rad / Math.cos(k.N * rad);
    osieGlobu(E * rad, N * rad, m);
    const g = await js(`return h.planeta21.grunt(${E * rad},${N * rad})`);
    const wys = g.h + k.oko - RAMIE * Math.cos(k.kat * rad);
    await js(`h.ustaw({pauza:false,klawisze:[]}); h.kamera({tryb:'wolna',kat:${k.kat},az:${k.az},przes:[0,0,0],zoom:innerHeight/${POLE}});
      await h.ustawGracza('planeta21',${[m[6], m[7], m[8]].map(v => v * (R + wys)).join(',')}); await h.runFrames(4)`);
    await waitFor(cdp, 'window.__gra.planeta21.rosliny()', 20000);
  }
  for (const n of wybrane) {
    const k = KADRY[n];
    await stan(k);
    await js(`h.ustaw({pauza:true}); h.planeta21.pomiar({chmury:${Number(args.chmury ?? 1)},czas:${args.wiatr ? 'undefined' : 0}}); await h.runFrames(30)`);
    const w = raport[n] = await js(`const s=h.stats(); return { sync:s.pipelineSync, nazwy:s.pipelineSyncNazwy, bledy:s.bledy,
      siatki: window.__rosliny.filter(o=>o.visible).map(o=>[o.name.slice(13), o.geometry.instanceCount??1, Math.round((o.geometry.index?.count??0)/3)]) }`);
    console.log(n, JSON.stringify(w));
    if (w.sync || w.bledy.length) zle++;
    // Czas pogody i wiatru w locie biegnie po --klatka sekund na położenie.
    if (args.ustaw) await js(`(0,eval)('(L=>{'+${JSON.stringify(String(args.ustaw))}+'})')(h.las())`);
    const zegar = i => args.klatka ? js(`h.planeta21.pomiar({chmury:${Number(args.chmury ?? 1)},czas:${i * Number(args.klatka)}})`) : null;
    // Porównywana roślina: las albo trawa.
    const co = args.las ? 'lasPlanety' : 'trawaPlanety', trawy = args.las || args.trawa ? String(args.las || args.trawa).split(',') : [null];
    if (args.las) await js("h.przelaczniki.ustaw('trawaPlanety','nowa')");
    const wybierz = t => js(`${t ? `h.przelaczniki.ustaw('${co}','${t}');` : ''} await h.runFrames(3)`).then(() => waitFor(cdp, 'window.__gra.planeta21.rosliny()', 20000));
    for (const t of trawy) for (let i = 0; i < Number(args.lot || 1); i++) {
      if (i || (t && args.lot)) await stan(k, i * Number(args.krok || 4));
      await wybierz(t);
      await zegar(i);
      await js('await h.runFrames(8)');
      if (args.las && i === 0 && (t === 'gesty' || t === 'przestrzenny')) {
        const siatki = await js("return window.__rosliny.filter(o => o.visible && o.name.includes('gęsty las, obrazki')).map(o => o.name)");
        const obrazki = 'Planeta 21 — gęsty las, obrazki', zGlebia = t === 'przestrzenny';
        if (!siatki.includes(obrazki) || siatki.includes(obrazki + ' przestrzenne') !== zGlebia) throw new Error(n + ': ' + t + ', widać ' + JSON.stringify(siatki));
        // Poza pomiarem czasu pobierz oba liczniki rysowania pośredniego z tej samej klatki.
        const [plaskie, bryly] = await js(`const g = n => window.__rosliny.find(o=>o.name==='Planeta 21 — gęsty las, obrazki'+n).geometry;
          const a=g(''), b=g(' przestrzenne'), r=new Uint32Array(await window.Core3D.renderer.getArrayBufferAsync(a.indirect));
          return [r[a.indirectOffset/4+1], r[b.indirectOffset/4+1]]`);
        (w.zagajniki ??= {})[t] = { razem: plaskie + bryly, zGlebia: bryly };
        if (!zGlebia && bryly) throw new Error('Gęsty las używa głębi');
      }
      const nazwa = n + (t ? '-' + t : '') + (args.lot ? '-' + String(i).padStart(3, '0') : '');
      await screenshotPng(cdp, join(out, nazwa + '.png'));
      if (args.bez) {
        await js(`window.__bez(new RegExp(${JSON.stringify(String(args.bez))})); await h.runFrames(6)`);
        await screenshotPng(cdp, join(out, nazwa + '-bez.png'));
        await js('window.__bez(null)');
      }
    }
    if (args.pomiar) {
      if (args.lot) await stan(k);
      const wersje = [...trawy.map(t => [t ? (args.las ? 'las ' : 'trawa ') + t : 'całość', null, t]), ...(args.czesci ? [['bez drzew 3D', '(drzewa|buk z bliska|liście|kora)'], ['bez liści', 'liście'], ['bez obrazków drzew', '(zagajniki|obrazki)'], ['bez trawy', '(kępy|runo|trawa)'], ['bez roślin', '.']] : []).map(w => [...w, trawy[0]]),
        ...(args.wersje ? String(args.wersje).split('|').map(w => [w, null, trawy[0], w]) : [])];
      const pomiar = await js(`const C=window.Core3D, W=${JSON.stringify(wersje)}, kl=W.map(()=>[]);
        for(let r=0;r<${Number(args.rundy || 10)};r++) for(let q=0;q<W.length;q++){ const i=r%2?W.length-1-q:q;
          window.__bez(W[i][1] && new RegExp(W[i][1])); if (h.las) { h.las().prog.value=h.las().progDomyslny; if (W[i][3]) (0,eval)('(L=>{'+W[i][3]+'})')(h.las()); } if (W[i][2]) h.przelaczniki.ustaw('${co}', W[i][2]); await h.runFrames(3);
          for(let c=0;c<8;c++){ kl[i].push(C.gpuFrameId); await h.runFrames(1); } }
        await h.runFrames(30); window.__bez(null); if (h.las) h.las().prog.value=h.las().progDomyslny;
        const probki = kl.map(l => l.map(f=>C.gpuFrameMsOf(f)).filter(t=>t>=0));
        return { probki, gpu: probki.map((l,i)=>{ const ms=l.slice().sort((a,b)=>a-b), w=u=>+(ms[Math.floor(u*(ms.length-1))]??-1).toFixed(2); return [W[i][0], w(.1), w(.5), ms.length]; }) };`, 120000);
      Object.assign(w, pomiar);
      console.log('  karta [ms]:', raport[n].gpu.map(([a, d, s]) => `${a} ${d} (${s})`).join(' | '));
    }
    // Pierwszy wybór materiału może zdarzyć się po wstępnym sprawdzeniu, nawet w ostatnim kadrze serii.
    const koniec = await js('const s=h.stats(); return {sync:s.pipelineSync,nazwy:s.pipelineSyncNazwy,bledy:s.bledy}');
    Object.assign(w, koniec);
    if (w.sync || w.bledy.length) { console.error(n, koniec); zle++; }
  }
  if (args.js) console.log('js:', JSON.stringify(await js(String(args.js))));
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
}

let bylo = 0;
const zglos = e => { const b = logs.errors(), nowe = b.slice(bylo); bylo = b.length; if (e || nowe.length) { zle++; console.error(e ?? '', nowe.slice(0, 8).join('\n')); } };
try {
  await przebieg(start).then(() => zglos(), zglos);
  const linie = () => existsSync(start.sesja) ? readFileSync(start.sesja, 'utf8').split('\n').map(l => l.trim()).filter(Boolean) : [];
  for (let nr = 0, cisza = Date.now(); start.sesja && Date.now() - cisza < 100000;) {
    const l = linie()[nr];
    if (!l) { await new Promise(ok => setTimeout(ok, 500)); continue; }
    if (l === 'koniec') break;
    nr++;
    console.log('>', l);
    server.moduleGraph.invalidateAll();
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }).catch(() => {});
    await przebieg(parseArgs(l.match(/"[^"]*"|\S+/g).map(q => q.replace(/^"|"$/g, '')))).then(() => zglos(), zglos);
    console.log('gotowe', nr);
    cisza = Date.now();
  }
} finally {
  await chrome.close();
  await server.close();
}
process.exit(zle ? 1 : 0);
