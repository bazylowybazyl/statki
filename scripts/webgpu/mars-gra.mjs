// Mars, Luna i Merkury w PRAWDZIWEJ grze (gra.html, F2 → „Lot planetarny”): zrzuty z zadanych miejsc i wysokości.
//   node scripts/webgpu/mars-gra.mjs [--start mars|luna|merkury] [--out .tmp/mars-gra/a] [--kadry glob,vallesNisko,…]
//     [--chmury 0|1] [--okret] [--width 1600 --height 900] [--oba] [--f2 id=wartosc,…] [--pomiar]
// --start      wartość przełącznika F2 „Lot planetarny” (domyślnie mars), każda planeta ma własne kadry
// --miejsca    "nazwa:E,N,nad,kat,az,pole;…" dowolne miejsca zamiast kadrów z tabeli (z --kadry można wybrać z obu)
// --oba        każdy kadr dwa razy: z chmurami i bez nich (<nazwa>.png, <nazwa>-czysto.png)
// --warianty   każdy kadr sześć razy: z Atlasem i bez niego, w pełnej ostrości, najlżej (F2 „Płynność nad planetą”) i bez
//              chmur. Z --pomiar daje porównanie w jednym przebiegu. Kadry z `pole` poniżej ok. 500 m stoją w kadłubie.
//              Bez tej opcji gra rysuje w pełnej ostrości, chyba że `--f2 plynnoscPlanet=auto`.
// --f2 a=b,c=d przełączniki gry przed startem (jak panel F2, przez adres)
// --etapy      w raporcie i na wyjściu czas karty każdego etapu klatki (`planeta-lotu/etapy.js`): kernele, passy sceny, post
// --pomiar     czas GPU klatki z ~60 klatek w raporcie: mediana (`gpu`) i 10% najkrótszych (`gpuDolne`, mniej zależne od
//              innych programów na karcie)
// --szybko     ten sam obraz planety na lekkiej stronie (`planeta-lotu/strona.js`): bez okrętów, pasa, ringu i fizyki.
//              Do strojenia wyglądu. Ostatnie zrzuty i pomiary rób w pełnej grze.
// --bez pole,…  (z --szybko) zamiast zrzutów: czas karty z pełnym profilem i bez tych pól, rysowane na przemian.
//               Średnik rozdziela osobne wersje: "kratery;lad". Wynik: 10% najkrótszych klatek (mediana) w ms.
//               "kamienie.rownina.glazy=0" zmienia pole zagnieżdżone, "chmury=lekkie" włącza oszczędne chmury.
// --zgodnosc   (z --szybko) wysokość gruntu z karty kontra fizyka w miejscach kadrów i 60 losowych. Same kadry idą
//              potem tylko razem z --bez.
// Demo `mars-proba-demo.mjs` rysuje scenę BEZ kuli orbitalnej i barwy z mapy, więc wygląd gry ocenia tylko to narzędzie.
// Kod wyjścia 1: błąd strony albo konsoli, pipeline kompilowany w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { lonSiatki } from '../../src/game/planeta21/marsDane.js';
import { PLANETY_LOTU } from '../../src/gra/planeta21/planetyLotu.js';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

// E, N — stopnie geograficzne; nad — metry nad gruntem (albo wys — nad poziomem morza); kat — od pionu (0 z góry,
// 90 poziomo); az — obrót kamery; pole — wysokość kadru w metrach przy okręcie (oko stoi 1,07 pola od niego).
const KADRY_CIAL = {};
KADRY_CIAL.mars = {
  glob: { E: -60, N: -7, wys: 141000, kat: 0, az: 0, pole: 8.6e6 },
  globBok: { E: -60, N: -7, wys: 141000, kat: 62, az: 20, pole: 900000 },
  przejscie: { E: -60, N: -7, wys: 141000, kat: 40, az: 0, pole: 60000 },
  podejscie: { E: -62, N: -8, wys: 60000, kat: 45, az: 0, pole: 40000 },
  vallesWysoko: { E: -70, N: -7, nad: 30000, kat: 58, az: 150, pole: 14000 },
  vallesNisko: { E: -71.5, N: -9.6, nad: 6000, kat: 72, az: 120, pole: 5000 },
  vallesSciana: { E: -80.78, N: -7.16, nad: 900, kat: 80, az: 0, pole: 700 },
  kanionDno: { E: -70.28, N: -4.42, nad: 1800, kat: 80, az: 0, pole: 1500 },
  plaskowyz: { E: -60, N: -7, nad: 8000, kat: 62, az: 30, pole: 5000 },
  plaskowyzNisko: { E: -60, N: -7, nad: 700, kat: 78, az: 60, pole: 500 },
  plaskowyzGrunt: { E: -60, N: -7, nad: 22, kat: 87, az: 60, pole: 26 },
  // Wysokość oka jak przy stojącym Atlasie.
  postoj: { E: -60, N: -7, nad: 120, kat: 74, az: 60, pole: 160 },
  wyzynyWysoko: { E: 5, N: -25, nad: 60000, kat: 50, az: 0, pole: 40000 },
  wyzyny: { E: 5, N: -25, nad: 9000, kat: 60, az: 30, pole: 6000 },
  wyzynyNisko: { E: 5, N: -25, nad: 900, kat: 76, az: 30, pole: 700 },
  wyzynyGrunt: { E: 5, N: -25, nad: 20, kat: 87, az: 30, pole: 24 },
  tharsis: { E: -104.5, N: 8, nad: 60000, kat: 62, az: 0, pole: 40000 },
  brzeg: { E: -40, N: 27, nad: 20000, kat: 60, az: 0, pole: 14000 },
  brzegNisko: { E: -40, N: 27, nad: 1500, kat: 78, az: 0, pole: 1200 },
  jezioro: { E: -80.24414, N: -0.4, nad: 9000, kat: 60, az: 0, pole: 7000 },
  jezioroNisko: { E: -80.24414, N: -0.25, nad: 500, kat: 80, az: 0, pole: 400 },
  nizWyzyny: { E: -13.3, N: -36.5, nad: 90000, kat: 35, az: 0, pole: 90000 },
  argyre: { E: -43, N: -44, nad: 30000, kat: 60, az: 180, pole: 22000 },
  czapaS: { E: -40, N: -84, nad: 60000, kat: 60, az: 0, pole: 50000 },
  // Ta sama kamera po obu stronach przejścia terenu w model orbitalny (145–245 km).
  prog150: { E: -60, N: -7, wys: 120000, kat: 0, az: 0, pole: 28000 },
  prog240: { E: -60, N: -7, wys: 120000, kat: 0, az: 0, pole: 112000 },
  zPlaskowyzu: { E: -60, N: -7, nad: 12, kat: 100, az: 60, pole: 20 }
};
// Luna: Słońce stoi na zachodzie, 22° nad kraterem Theophilus, coraz niżej ku wschodowi.
KADRY_CIAL.luna = {
  glob: { E: 26.64, N: -10.86, wys: 141000, kat: 0, az: 0, pole: 4.4e6 },
  globBok: { E: 26.64, N: -10.86, wys: 141000, kat: 62, az: 20, pole: 450000 },
  start: { E: 26.64, N: -10.86, wys: 141000, kat: 6, az: 0, pole: 3200 },
  przejscie: { E: 26.64, N: -10.86, wys: 141000, kat: 40, az: 0, pole: 60000 },
  podejscie: { E: 26.4, N: -12.8, nad: 50000, kat: 52, az: 0, pole: 36000 },
  krater: { E: 26.4, N: -11.9, nad: 14000, kat: 66, az: 0, pole: 9000 },
  dno: { E: 26.9, N: -11.6, nad: 3000, kat: 74, az: -30, pole: 2200 },
  dnoNisko: { E: 26.9, N: -11.6, nad: 600, kat: 78, az: 30, pole: 500 },
  grunt: { E: 26.9, N: -11.6, nad: 22, kat: 87, az: 30, pole: 26 },
  postoj: { E: 26.9, N: -11.6, nad: 120, kat: 74, az: -30, pole: 160 },
  morze: { E: 34.6, N: -15.2, nad: 9000, kat: 66, az: 20, pole: 6500 },
  morzeNisko: { E: 34.6, N: -15.2, nad: 700, kat: 78, az: 20, pole: 600 },
  gruntOdSlonca: { E: 26.9, N: -11.6, nad: 22, kat: 87, az: 215, pole: 26 },
  wyzyny: { E: 14, N: -31, nad: 12000, kat: 62, az: 0, pole: 9000 },
  wyzynyNisko: { E: 14, N: -31, nad: 900, kat: 77, az: 0, pole: 800 },
  terminator: { E: 42, N: 3, nad: 60000, kat: 58, az: -20, pole: 40000 },
  tycho: { E: -11.2, N: -44.6, nad: 40000, kat: 58, az: 0, pole: 30000 },
  noc: { E: 95, N: 5, nad: 60000, kat: 40, az: 0, pole: 60000 },
  prog150: { E: 26.64, N: -10.86, wys: 120000, kat: 0, az: 0, pole: 28000 },
  prog240: { E: 26.64, N: -10.86, wys: 120000, kat: 0, az: 0, pole: 112000 },
  ziemia: { E: 26.9, N: -11.6, nad: 40, kat: 103, az: 95, pole: 40 }
};
// Wenus: huty Lakshmi Planum, równiny lawowe Sedny i Rusałki, tessery Owdy, góra Maxwell, wulkany Maat i Sif.
KADRY_CIAL.venus = {
  glob: { E: -32.3, N: 40, wys: 141000, kat: 0, az: 0, pole: 15.5e6 },
  globBok: { E: -31.75, N: 69.58, wys: 141000, kat: 62, az: 20, pole: 900000 },
  start: { E: -31.75, N: 69.58, wys: 141000, kat: 40, az: 0, pole: 3200 },
  przejscie: { E: -31.75, N: 69.58, wys: 141000, kat: 40, az: 0, pole: 60000 },
  nadChmurami: { E: -31.75, N: 69.58, wys: 84000, kat: 70, az: 200, pole: 6000 },
  wierzch: { E: -31.75, N: 69.58, wys: 74000, kat: 80, az: 200, pole: 3200 },
  wChmurach: { E: -31.75, N: 69.58, wys: 62000, kat: 60, az: 200, pole: 3200 },
  podChmurami: { E: -32.3, N: 67, wys: 38000, kat: 62, az: 0, pole: 9000 },
  sufit: { E: -32.3, N: 67, wys: 40000, kat: 93, az: 0, pole: 9000 },
  fabryki: { E: -32.3, N: 69.0, nad: 14000, kat: 60, az: 0, pole: 9000 },
  fabrykiNisko: { E: -32.3, N: 69.75, nad: 2600, kat: 72, az: 0, pole: 2400 },
  plaskowyz: { E: -36, N: 66, nad: 3000, kat: 76, az: 20, pole: 2400 },
  rownina: { E: 0, N: 45, nad: 7000, kat: 66, az: 20, pole: 5200 },
  rowninaNisko: { E: 0, N: 45, nad: 700, kat: 77, az: 20, pole: 600 },
  rowninaGrunt: { E: 0, N: 45, nad: 22, kat: 86, az: 20, pole: 26 },
  postoj: { E: 0, N: 45, nad: 120, kat: 72, az: 20, pole: 160 },
  tessery: { E: 88, N: -6, nad: 12000, kat: 64, az: 0, pole: 9000 },
  tesseryNisko: { E: 88, N: -6, nad: 1800, kat: 76, az: 0, pole: 1500 },
  maxwell: { E: 1.5, N: 63.6, nad: 9000, kat: 74, az: 0, pole: 7000 },
  maat: { E: -165.4, N: 0.2, nad: 14000, kat: 70, az: 0, pole: 10000 },
  sif: { E: -7.5, N: 20.5, nad: 9000, kat: 72, az: 0, pole: 7000 },
  prog150: { E: -31.75, N: 69.58, wys: 141000, kat: 0, az: 0, pole: 28000 },
  prog240: { E: -31.75, N: 69.58, wys: 141000, kat: 0, az: 0, pole: 100000 }
};
// Merkury: Słońce na zachodzie, 12° nad ścianą krateru Strawiński.
KADRY_CIAL.mercury = {
  glob: { E: -80.5, N: 51.87, wys: 141000, kat: 0, az: 0, pole: 6.2e6 },
  globBok: { E: -80.5, N: 51.87, wys: 141000, kat: 62, az: 20, pole: 550000 },
  start: { E: -80.5, N: 51.87, wys: 141000, kat: 6, az: 0, pole: 3200 },
  przejscie: { E: -80.5, N: 51.87, wys: 141000, kat: 40, az: 0, pole: 60000 },
  podejscie: { E: -79.5, N: 51, nad: 50000, kat: 52, az: 0, pole: 36000 },
  krater: { E: -79.6, N: 51.6, nad: 9000, kat: 70, az: 40, pole: 6500 },
  sciana: { E: -80.8, N: 51.8, nad: 3000, kat: 76, az: 60, pole: 2400 },
  dnoNisko: { E: -80.5, N: 51.87, nad: 700, kat: 78, az: 60, pole: 600 },
  grunt: { E: -80.5, N: 51.87, nad: 22, kat: 87, az: 30, pole: 26 },
  gruntOdSlonca: { E: -80.5, N: 51.87, nad: 22, kat: 87, az: 215, pole: 26 },
  postoj: { E: -80.5, N: 51.87, nad: 120, kat: 74, az: 60, pole: 160 },
  caloris: { E: 163.2, N: 29.4, nad: 50000, kat: 50, az: 0, pole: 36000 },
  tolstoj: { E: -164, N: -16, nad: 60000, kat: 55, az: 0, pole: 45000 },
  noc: { E: 95, N: 5, nad: 60000, kat: 40, az: 0, pole: 60000 },
  prog150: { E: -80.5, N: 51.87, wys: 120000, kat: 0, az: 0, pole: 28000 },
  prog240: { E: -80.5, N: 51.87, wys: 120000, kat: 0, az: 0, pole: 112000 }
};

const args = parseArgs(), out = args.out || '.tmp/mars-gra/a', tryb = args.start || 'mars';
const cialo = Object.keys(PLANETY_LOTU).find(id => tryb in PLANETY_LOTU[id].tryby), KADRY = KADRY_CIAL[cialo] ?? (args.miejsca ? {} : null);
if (!KADRY) throw new Error('Brak kadrów dla startu ' + tryb);
mkdirSync(out, { recursive: true });
const wlasne = args.miejsca ? String(args.miejsca).split(';').map(w => w.split(':')) : [];
for (const [nazwa, liczby] of wlasne) {
  const [E, N, nad, kat, az, pole] = liczby.split(',').map(Number);
  KADRY[nazwa] = { E, N, nad, kat, az, pole };
}
const wybrane = args.kadry ? String(args.kadry).split(',') : wlasne.length ? wlasne.map(w => w[0]) : Object.keys(KADRY);
for (const n of wybrane) if (!KADRY[n]) throw new Error('Nieznany kadr: ' + n + ' (są: ' + Object.keys(KADRY).join(', ') + ')');

const chrome = await startChrome({ width: Number(args.width || 1600), height: Number(args.height || 900) });
// Serwer dopiero po dostaniu miejsca w kolejce: uruchomiony wcześniej podaje pliki sprzed czekania.
const { server, base } = await startVite(Number(args.port || 5623));
const { cdp } = chrome, logs = await attachLogs(chrome);
const js = (s, ms = 90000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const raport = { kadry: {} };
let zle = 0;
try {
  const wybory = args.f2 ? String(args.f2).split(',') : [];
  if (!wybory.some(p => p.startsWith('plynnoscPlanet='))) wybory.push('plynnoscPlanet=pelna');
  const f2 = '&' + wybory.map(p => p.split('=').map(encodeURIComponent).join('=')).join('&');
  const strona = args.szybko ? 'scripts/webgpu/planeta-lotu/strona.html' : 'gra.html';
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/${strona}?ukladPlanet=dzisiejszy&planeta21=${tryb}${f2}${args.slonce !== undefined ? '&slonce=' + args.slonce : ''}${args.bez ? '&bez=' + encodeURIComponent(args.bez) : ''}` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 240000)) throw new Error('Gra nie wystartowała');
  const blad = await js('return h.error');
  if (blad) throw new Error('Gra: ' + blad);
  console.log('wczytane po', Math.round((Date.now() - t0) / 100) / 10, 's', JSON.stringify(await js('return h.stats().czasy')));
  // Bez VSync Chrome wysyła setki klatek naraz. Pętla gry czeka, aż karta skończy poprzednie (najwyżej cztery w kolejce),
  // z przerwą, żeby zrzuty nie zabierały karty komuś, kto w tym czasie gra.
  await js(`const C=window.Core3D, q=C.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[];
    let petla, ostatnia=0;
    window.requestAnimationFrame=f=>petla && petla!==f ? raf(f) : raf(async t=>{
      if(petla && petla!==f) return f(t);
      if(konce.length>=4) await konce.shift();
      const zostalo=${Number(args.przerwa ?? 16)}+ostatnia-performance.now();
      if(zostalo>0) await new Promise(r=>setTimeout(r,zostalo));
      ostatnia=performance.now();
      const przed=C.gpuFrameId; f(performance.now());
      if(C.gpuFrameId!==przed){ petla=f; konce.push(q.onSubmittedWorkDone()); }
    }); await h.runFrames(10);`);
  if (args.etapy) await js("window.__etapy=(await import('/scripts/webgpu/planeta-lotu/etapy.js')).licznikEtapow(window.Core3D);");
  const R = await js(`return h.kule().find(k=>k.id==='${cialo}').R`);
  await js(`h.pokazGracza(${args.okret ? 'true' : 'false'});`);
  await js("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyH',bubbles:true}));window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyH',bubbles:true}));");
  const m = new Float64Array(9);
  if (args.zgodnosc) {
    const los = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
    const punkty = Object.values(KADRY).map(k => [lonSiatki(k.E), k.N * Math.PI / 180]);
    for (let i = 0; i < 60; i++) punkty.push([los(2 * i) * 2 * Math.PI, Math.asin(los(2 * i + 1) * 1.94 - 0.97)]);
    const w = (await js(`return h.zgodnosc(${JSON.stringify(punkty)})`)).filter(p => p.bok < 400);
    const r = w.map(p => Math.abs(p.roznica)).sort((a, b) => a - b), stopnie = x => +(x * 180 / Math.PI).toFixed(2);
    raport.zgodnosc = { punktow: r.length, mediana: +r[r.length >> 1].toFixed(5), najwieksza: +r.at(-1).toFixed(4),
      kontrola20m: +w.map(p => Math.abs(p.kontrola)).sort((a, b) => a - b)[w.length >> 1].toFixed(2),
      najgorsze: w.sort((a, b) => Math.abs(b.roznica) - Math.abs(a.roznica)).slice(0, 8).map(p => ({ E: stopnie(p.lon - Math.PI), N: stopnie(p.lat),
        karta: +p.gpu.toFixed(1), fizyka: +p.cpu.toFixed(1) })) };
    console.log('Zgodność gruntu:', JSON.stringify(raport.zgodnosc));
    if (r.length < 60 || r.at(-1) > 2) zle++;
  }
  if (!args.zgodnosc || args.bez) for (const n of wybrane) {
    const k = KADRY[n], lon = lonSiatki(k.E), lat = k.N * Math.PI / 180;
    osieGlobu(lon, lat, m);
    const g = await js(`return h.planeta21.grunt(${lon},${lat})`);
    const wys = k.wys ?? g.h + k.nad;
    const xyz = [m[6], m[7], m[8]].map(v => v * (R + wys));
    await js(`h.ustaw({pauza:false,klawisze:[]});
      h.kamera({tryb:'wolna',kat:${k.kat},az:${k.az},przes:[0,0,0],zoom:innerHeight/${k.pole}});
      await h.ustawGracza('${cialo}',${xyz.join(',')}); await h.runFrames(6)`);
    await waitFor(cdp, `(()=>{const a=window.__gra.planeta21.stan();return a && Math.abs(a.h-${wys})<${Math.max(60, wys * 0.02)}})()`, 8000);
    const wersje = args.warianty ? [0, 1].flatMap(o => [['pelna', 1], ['najlzejsza', 1], ['czysto', 0]].map(([w, c]) => ['-' + w + (o ? '-atlas' : ''), c, w, o])) :
      args.oba ? [['', 1], ['-czysto', 0]] : [['', Number(args.chmury ?? 1)]];
    // Limit siania roślin rozkłada je na kilkadziesiąt klatek.
    await waitFor(cdp, 'window.__gra.planeta21.rosliny()', 20000);
    for (const [suf, chmury, jakosc, okret] of wersje) {
      if (jakosc) await js(`h.pokazGracza(${!!okret}); return h.przelaczniki.ustaw('plynnoscPlanet','${jakosc === 'najlzejsza' ? jakosc : 'pelna'}')`);
      await js(`h.ustaw({pauza:true}); h.planeta21.pomiar({chmury:${chmury},czas:${Number(args.czas || 0)}}); await h.runFrames(${Number(args.klatek || 40)})`);
      if (args.bez) {
        const w = raport.kadry[n + suf] = await js('return h.porownaj()');
        const cechy = String(args.bez).split(';');
        console.log((n + suf).padEnd(24), `z: ${w[0].dolne} (${w[0].mediana})`, ...w.slice(1).map((x, i) => `| bez ${cechy[i]}: ${x.dolne} (${x.mediana})`));
        continue;
      }
      const s = await js(`const C=window.Core3D; ${args.pomiar ? 'const od=C.gpuFrameId; await h.runFrames(60); const ms=[]; for(let i=od;i<C.gpuFrameId;i++){const t=C.gpuFrameMsOf(i); if(t>=0) ms.push(t);} ms.sort((a,b)=>a-b);' : ''}
        const s=h.stats(), a=h.planeta21.stan(), c=s.kamera.pozycja, k=h.kule().find(x=>x.id==='${cialo}');
        const oko=Math.sqrt((c[0]-k.x)**2+(c[1]+k.y)**2+c[2]**2)-k.R;
        return {oko:Math.round(oko),okret:a&&Math.round(a.h),sync:s.pipelineSync,nazwy:s.pipelineSyncNazwy,bledy:s.bledy,
          rysunki:s.klatka.rysunki${args.pomiar ? ',gpu:ms.length?+ms[ms.length>>1].toFixed(2):null,gpuDolne:ms.length?+ms[Math.floor(ms.length*0.1)].toFixed(2):null,probek:ms.length' : ''}}`);
      if (args.etapy) {
        s.etapy = await js('const l=window.__etapy; l.zeruj(); await h.runFrames(160); return l.wynik()');
        console.log((n + suf).padEnd(24), s.etapy.filter(e => e.ms >= 0.03).map(e => `${e.nazwa} ${e.ms.toFixed(2)}${e.razy === 1 ? '' : '×' + e.razy}`).join(' | '));
      }
      raport.kadry[n + suf] = { ...s, grunt: Math.round(g.h), susza: +(g.susza || 0).toFixed(2), piasek: +(g.piasek || 0).toFixed(2) };
      console.log(n + suf, JSON.stringify(raport.kadry[n + suf]).slice(0, 400));
      if (s.bledy.length || s.sync) zle++;
      await screenshotPng(cdp, join(out, n + suf + '.png'));
    }
  }
  raport.bledy = logs.errors();
  if (raport.bledy.length) { zle++; console.error(raport.bledy.slice(0, 12).join('\n')); }
} catch (e) {
  zle++;
  console.error(e, logs.errors().slice(0, 12));
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close();
  await server.close();
}
process.exit(zle ? 1 : 0);
