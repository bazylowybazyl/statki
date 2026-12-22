// Zrzuty próby „Ziemia w prawdziwej skali” (dema/ziemia-proba.html).
//
//   node scripts/webgpu/ziemia-proba-demo.mjs [--out .tmp/ziemia-proba] [--width 1600 --height 900]
//     [--kadry glob,obrys,otwor,brzeg,…] [--gryzy maly,sredni,duzy] [--dzis] [--chmury 0] [--nazwa przedrostek]
//     [--zgodnosc]  zamiast kadrów: wysokość gruntu z shadera kontra `probka` w 48 miejscach
//     [--lot lon:lat:kurs:odchylenie:godzina]  ciągły lot 12 000 km → 60 m w 360 klatkach zamiast kadrów
//
// Kadr to id miejsca z dema/ziemia-proba/miejsca.js (z inną porą: „elektrownia@22”) albo własny:
// „lon:lat:wys:kurs:odchylenie:godzina”. `--styl korek` rysuje dawną czarną elektrownię.
// Wynik: `<out>/<przedrostek><kadr>-<gryz>.png` i `raport.json`. Kod 1 przy błędzie konsoli, GPU albo pipeline'ie w klatce.
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { attachLogs, evaluate, parseArgs, screenshotPng, startChrome, startVite, waitFor } from './wspolne.mjs';

const args = parseArgs(), lista = (x, d) => typeof x === 'string' ? x.split(',') : d;
const out = args.out || '.tmp/ziemia-proba', width = Number(args.width || 1600), height = Number(args.height || 900);
const kadry = lista(args.kadry, ['glob', 'obrys', 'otwor', 'brzeg', 'dno', 'ruiny', 'morze']), gryzy = lista(args.gryzy, ['sredni']);
const przedrostek = typeof args.nazwa === 'string' && args.nazwa ? args.nazwa + '-' : '';
mkdirSync(out, { recursive: true });

// Jeden lot bez przerw. Zrzut co 30 klatek, czas CPU i odstęp każdej klatki, pipeline'y zliczane na końcu.
async function lot(cdp, [lon, lat, kurs = 0, odchylenie = 60, godzina = 10]) {
  const KLATEK = 360, PACZKA = 30, OD = 12e6, DO = 60;
  await evaluate(cdp, `__ziemia.gryz('${gryzy[0]}'); __ziemia.view(${JSON.stringify({ lon, lat, wys: OD, kurs, odchylenie: 0, godzina })}); __ziemia.frames(30)`);
  const czasy = [];
  for (let k = 0; k < KLATEK; k += PACZKA) {
    // Z orbity kamera patrzy w dół, przy ziemi podnosi się do zadanego kąta.
    const czesc = await evaluate(cdp, `(async () => {
      const t = [];
      for (let i = ${k + 1}; i <= ${k + PACZKA}; i++) {
        const u = i / ${KLATEK}, wys = ${OD} * (${DO / OD}) ** u;
        __ziemia.view({ wys, odchylenie: ${odchylenie} * Math.min(1, Math.max(0, 1.5 - Math.log10(Math.max(1, wys / 20000)))) });
        const a = performance.now();
        await __ziemia.frames(1);
        t.push([Math.round(wys), Math.round((performance.now() - a) * 10) / 10]);
      }
      return t;
    })()`);
    czasy.push(...czesc);
    const nazwa = `${przedrostek}lot-${String(k / PACZKA + 1).padStart(2, '0')}`;
    await screenshotPng(cdp, join(out, nazwa + '.png'));
    raport.kadry[nazwa] = await evaluate(cdp, '__ziemia.stats()');
  }
  const ms = czasy.map(c => c[1]).sort((a, b) => a - b);
  raport.lot = { mediana: ms[ms.length >> 1], p99: ms[Math.floor(ms.length * 0.99)], najdluzsze: czasy.slice().sort((a, b) => b[1] - a[1]).slice(0, 8) };
}
const { server, base } = await startVite(Number(args.port || 5511));
const raport = { kadry: {}, bledy: [] };
let chrome, kod = 0;
try {
  chrome = await startChrome({ width, height, takt: true });
  const { cdp } = chrome, logi = await attachLogs(chrome);
  await cdp.send('Page.navigate', { url: `${base}/dema/ziemia-proba.html?zrzut=1&czas=40&gryz=${gryzy[0]}${args.chmury === '0' ? '&chmury=0' : ''}${args.query ? '&' + args.query : ''}` });
  const koniec = Date.now() + Number(args.start || 75) * 1000;
  // Wyjątek w konsoli kończy czekanie od razu.
  while (!await waitFor(cdp, 'window.__ziemia?.ready || window.__ziemia?.error || window.__ziemia?.bledy.length', 1500)) {
    if (Date.now() < koniec && !logi.errors().length) continue;
    const etap = await evaluate(cdp, "document.querySelector('#start p')?.textContent + ' · ' + JSON.stringify(window.Core3D?.warmup?.stats?.lista?.slice(-3) ?? null)");
    throw Error(`Demo nie wystartowało. Etap: ${etap}\n${logi.errors().join('\n')}`);
  }
  const blad = await evaluate(cdp, 'window.__ziemia.error || window.__ziemia.bledy[0] || null');
  if (blad) throw Error(blad);
  await evaluate(cdp, "document.body.classList.add('bez-panelu')");
  if (typeof args.styl === 'string') await evaluate(cdp, `__ziemia.ustaw({ styl: '${args.styl}' })`);
  if (args.zgodnosc) {
    const los = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
    const punkty = [[86.92, 27.99], [-31.6, 37.6], [-74, 40.7], [-11.9, 38.1], [138.75, 9.33], [-70, -33]];
    for (let i = 0; punkty.length < 48; i++) punkty.push([los(2 * i) * 360 - 180, Math.asin(los(2 * i + 1) * 1.94 - 0.97) * 180 / Math.PI]);
    const w = raport.zgodnosc = (await evaluate(cdp, `__ziemia.zgodnosc(${JSON.stringify(punkty)})`)).filter(p => p.bok < 400);
    const r = w.map(p => Math.abs(p.roznica)).sort((a, b) => a - b);
    raport.zgodnoscSuma = { punktow: r.length, mediana: r[r.length >> 1], najwieksza: r.at(-1), najgorsze: w.sort((a, b) => Math.abs(b.roznica) - Math.abs(a.roznica)).slice(0, 6) };
    if (r.length < 40) throw Error('Za mało odczytów gruntu: ' + r.length);
    if (r.at(-1) > 2) raport.bledy.push(`Grunt z shadera odbiega od fizyki o ${r.at(-1).toFixed(1)} m`);
    // Pomiar buduje własny materiał w klatce.
    await evaluate(cdp, '__ziemia.sync.length = 0');
  } else if (typeof args.lot === 'string') await lot(cdp, args.lot.split(':').map(Number));
  else for (const kadr of kadry) for (const gryz of gryzy) {
    const p = kadr.split(':').map(Number);
    const widok = p.length > 1 ? { lon: p[0], lat: p[1], wys: p[2], kurs: p[3] || 0, odchylenie: p[4] || 0, godzina: p[5] || 10 } : { miejsce: kadr.split('@')[0], ...(kadr.includes('@') ? { godzina: Number(kadr.split('@')[1]) } : {}) };
    await evaluate(cdp, `__ziemia.gryz('${gryz}'); __ziemia.view(${JSON.stringify(widok)});`);
    await evaluate(cdp, '__ziemia.frames(24)');
    await waitFor(cdp, '!__ziemia.obraz.ruiny.grupa.visible || !__ziemia.obraz.grupa.visible || __ziemia.obraz.ruiny.stan.gotowe', 15000);
    // Rośliny i kamienie powstają porcjami przez 100–150 klatek po postawieniu kamery.
    await waitFor(cdp, '__ziemia.obraz.probka.roslinnoscGotowa !== false', 20000);
    await evaluate(cdp, '__ziemia.frames(6)');
    const nazwa = `${przedrostek}${p.length > 1 ? kadr.replaceAll(':', '_') : kadr.replace('@', '-godz')}-${gryz}`;
    await screenshotPng(cdp, join(out, nazwa + '.png'));
    raport.kadry[nazwa] = await evaluate(cdp, '__ziemia.stats()');
    if (args.dzis) {
      await evaluate(cdp, "__ziemia.tryb('dzis')");
      await waitFor(cdp, '__ziemia.stats().stara', 90000);
      await evaluate(cdp, '__ziemia.frames(12)');
      await screenshotPng(cdp, join(out, nazwa + '-dzis.png'));
      await evaluate(cdp, "__ziemia.tryb('silnik')");
    }
  }
  raport.sync = (await evaluate(cdp, '__ziemia.sync')) || [];
  raport.bledy = [...raport.bledy, ...logi.errors(), ...(await evaluate(cdp, '__ziemia.bledy'))];
  if (raport.bledy.length || raport.sync.length) kod = 1;
} catch (e) {
  raport.bledy.push(String(e.stack || e));
  kod = 1;
} finally {
  writeFileSync(join(out, `${przedrostek}raport.json`), JSON.stringify(raport, null, 2));
  await chrome?.close();
  await server.close();
}
const opis = Object.entries(raport.kadry).map(([n, s]) => `${n}: GPU ${s.gpuMs.toFixed(1)} ms`).join(' · ');
console.log(`${kod ? 'BŁĄD' : 'OK'} · ${opis}` + (raport.sync?.length ? `\nPipeline'y w klatce: ${raport.sync.join(', ')}` : '')
  + (raport.zgodnoscSuma ? '\nZgodność gruntu: ' + JSON.stringify(raport.zgodnoscSuma) : '')
  + (raport.lot ? `\nLot: klatka ${raport.lot.mediana} ms, p99 ${raport.lot.p99} ms, najdłuższe [m, ms]: ${raport.lot.najdluzsze.map(c => c.join(' m ')).join(' · ')}` : '')
  + (raport.bledy.length ? '\n' + raport.bledy.slice(0, 8).map(b => String(b).slice(0, 1500)).join('\n') : ''));
process.exit(kod);
