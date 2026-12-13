// Zrzuty i pomiary NOWEJ GRY 3D (`gra.html`, krok 1 planu `docs/PLAN-nowa-gra-3d.md`, reguła `gra-3d`).
// Własny serwer Vite z drzewa (wolny port, NIGDY 5173 — tam gra użytkownika), Chrome headless z WebGPU, bez dźwięku.
//
//   node scripts/webgpu/gra-zrzuty.mjs [--out .tmp/gra] [--rozm 1600x900] [--sceny start,wolna,taran,ostrzal,wysokosc,zoom,pomiar,demo]
//
// Sceny: start (kamera 40° przy Ziemi z ringiem), wolna (wolna kamera), taran (okręt wgryziony w kukłę), ostrzal
// (kukła po ostrzale), wysokosc (gracz nad kukłą — zasłanianie; także z boku wolną kamerą), zoom (daleko / blisko),
// jedenSwiat (jeden świat 3D: Atlas przed Ziemią, za kulą Ziemi, nad biegunem na z = R + 500 — w kamerze 40° i wolnej, widoczność
// liczona z różnicy pikseli kadru z graczem i bez w prostokącie jego rzutu; pozycje i skale ciał w obu kamerach i po
// wielokrotnym Alt), szkielet (Atlas i każda kukła z bliska: z góry i z boku, w obu kamerach — przebicia belek przez płyty),
// pomiar (klatki strony i krok fizyki workera: 3 s lotu z ciągiem w górę, potem 2 s serii lekkiej broni w frachtowiec), demo (dema/statki-szkielet.html — czy
// działa jak przed przeniesieniem fizyki: błędy, uwagi, cztery modele, pipeline'y).
// Wynik: <out>/*.png, <out>/raport.json (katalog czyszczony z *.png i raportu na starcie; `scenyPrzebiegu`, ścieżki z --out). Kod wyjścia 1: błąd strony / konsoli, pipeline skompilowany w klatce po starcie.
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
import { readPng } from './png.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/gra');
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const sceny = String(args.sceny || 'start,wolna,taran,ostrzal,wysokosc,zoom,jedenSwiat,szkielet,pomiar,demo').split(',');
mkdirSync(out, { recursive: true });
// katalog z JEDNEGO przebiegu: stare zrzuty i raport tego katalogu precz (podkatalogi — np. inne rozdzielczości — zostają)
for (const n of readdirSync(out)) if (/\.png$|^raport\.json$/.test(n)) rmSync(join(out, n), { force: true });

const HAK = 'window.__gra';
// `scenyPrzebiegu` — sceny TEGO przebiegu (raport nie miesza się z wcześniejszymi zrzutami w tym samym katalogu)
const raport = { czas: new Date().toISOString(), rozm: [W, H], out: relative(repo, out).replace(/\\/g, '/'), scenyPrzebiegu: sceny.slice(), sceny: {}, bledyKonsoli: [], zrzuty: [] };
let kod = 0;
const { server, base } = await startVite(5560 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const { cdp } = chrome;
const L = await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 60000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const zrzut = async (nazwa) => { const f = join(out, `${nazwa}.png`); await screenshotPng(cdp, f); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/')); console.log(`  zrzut ${nazwa}.png`); };
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(4); };

async function gotowosc(hak, limit = 180000) {
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await ev(`(() => { const h = ${hak}; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) return Date.now() - t0;
    if (Date.now() - t0 > limit) throw new Error(`strona nie wstała w ${limit / 1000} s`);
    await sleep(500);
  }
}

/**
 * TRAVEL TO do celu `cel` (id z listy celów: planeta albo 'pas') z prawdziwą grą: rozkaz przez hak modułu napędu, czekanie
 * w czasie rzeczywistym na etapy z migawki, zrzuty: ładowanie skoku (rozpęd), skok w kamerze 40° i w wolnej, wyjście
 * (rampa / ślizg), przylot. → { cel, czas (gra), etapy [{ etap, t }], skoki, blad, pipelineSync w trakcie }.
 */
async function podroz(cel, prefix, limitS = 150) {
  const sync0 = (await json(`${HAK}.stats()`)).pipelineSync;
  // JEDNA KAMERA 3D (decyzja użytkownika 2026-12-13): podróż w kamerze perspektywy w pozie jak rzut izometryczny
  // (z południa, 40° od pionu); zrzuty skoku także z boku. Kamera ortho 40° znika z gry — tu jej już nie fotografujemy.
  const POZA_3D = `{ tryb: 'wolna', az: 0, kat: 40, zoom: ${(H / 4800).toFixed(4)}, przes: [0, 0, 0] }`;
  await json(`${HAK}.kamera(${POZA_3D})`);
  await json(`${HAK}.naped.lec('${cel}')`);
  const t0 = Date.now(), etapy = [];
  let ost = '', zrobione = new Set(), maxV = 0, start = null;
  for (;;) {
    await klatki(3);
    const st = await json(`${HAK}.naped.stan()`);
    const s = await json(`${HAK}.stats()`);
    if (s.gracz && s.gracz.v > maxV) maxV = s.gracz.v;
    const p = st?.podroz;
    const e = p ? `${p.rodzaj}:${p.etap}` : 'koniec';
    if (p && !start) start = p;
    if (e !== ost) { etapy.push({ etap: e, t: +((Date.now() - t0) / 1000).toFixed(2), v: s.gracz?.v, odcinek: p ? p.i : null }); ost = e; }
    if (p && p.etap === 'ladowanie' && !zrobione.has('lad')) { zrobione.add('lad'); await zrzut(`${prefix}-1-ladowanie-skoku`); }
    if (p && p.etap === 'skok' && st.warp.state === 'active' && st.warp.speed > 20000 && !zrobione.has('skok')) {
      zrobione.add('skok');
      await zrzut(`${prefix}-2-skok-3d`);
      await json(`${HAK}.kamera({ tryb: 'wolna', az: 70, kat: 72, zoom: ${(H / 4800).toFixed(4)} })`); await klatki(6);
      await zrzut(`${prefix}-3-skok-3d-z-boku`);
      await json(`${HAK}.kamera(${POZA_3D})`);
    }
    if (p && p.rodzaj === 'hiper' && p.etap === 'rozruch' && !zrobione.has('hiper')) { zrobione.add('hiper'); await zrzut(`${prefix}-1-hipercruise-rozruch`); }
    if (p && p.etap === 'slizg' && p.i === p.n - 1 && !zrobione.has('wyj')) { zrobione.add('wyj'); await zrzut(`${prefix}-4-wyjscie-slizg`); }
    if (!p && etapy.length > 1) break;
    if ((Date.now() - t0) / 1000 > limitS) { console.log(`PODRÓŻ ${cel}: limit ${limitS} s (etap ${e})`); kod = 1; break; }
  }
  await czekaj(600);
  await zrzut(`${prefix}-5-przylot`);
  const st = await json(`${HAK}.naped.stan()`), s = await json(`${HAK}.stats()`);
  const o = st.ostatniaPodroz;
  const syncW = s.pipelineSync - sync0;
  const wynik = { cel, ostatnia: o, etapy, maxV, czasRzeczywisty: +((Date.now() - t0) / 1000).toFixed(1), pipelineSyncPodroz: syncW, trasa: start ? start.trasa.length : 0, wlot: s.wlot };
  console.log(`podróż → ${cel}: ${o ? `${o.czas.toFixed(1)} s gry, ${Math.round(o.dystans / 1000)} tys. j., skoki ${o.skoki}, błąd dolotu ${Math.round(o.blad)} j.` : 'bez przylotu'}; v max ${Math.round(maxV)} j/s; pipeline'y sync w podróży ${syncW}`);
  if (!o || o.cel === undefined) kod = 1;
  if (s.wlot) { console.log(`PODRÓŻ ${cel}: okręt w kuli ${s.wlot.nazwa}`); kod = 1; }
  return wynik;
}

/** Pas asteroid po przylocie: kamera 40° i wolna (z ukosa i z boku — przesłanianie skał i okrętu), potem przelot naprzód. */
async function widokiPasa(prefix) {
  await json(`${HAK}.kamera({ tryb: 'gra', zoom: 0.12, przes: [0, 0, 0] })`); await czekaj(800);
  await zrzut(`${prefix}-1-kamera40`);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 40, zoom: 0.12 })`); await czekaj(800);
  await zrzut(`${prefix}-2-wolna-40`);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 30, kat: 80, zoom: 0.12 })`); await czekaj(800);
  await zrzut(`${prefix}-3-wolna-z-boku`);
  // przelot między skałami: dopalacz naprzód 5 s (kamera 40° i z boku)
  await json(`${HAK}.kamera({ tryb: 'gra', zoom: 0.12 })`);
  await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'ShiftLeft'] })`); await czekaj(5000);
  await zrzut(`${prefix}-4-przelot-kamera40`);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 90, kat: 75, zoom: 0.1 })`); await czekaj(1500);
  await zrzut(`${prefix}-5-przelot-wolna`);
  await json(`${HAK}.ustaw({ klawisze: ['KeyS'] })`); await czekaj(4000);
  await json(`${HAK}.ustaw({ klawisze: [] })`);
  await json(`${HAK}.kamera({ tryb: 'gra', zoom: ${(H / 4800).toFixed(4)} })`);
  const s = await json(`${HAK}.stats()`);
  return { gracz: s.gracz, pipelineSync: s.pipelineSync };
}

try {
  if (sceny.some((s) => s !== 'demo')) {
    await cdp.send('Page.navigate', { url: `${base}/gra.html` });
    raport.gotowoscMs = await gotowosc(HAK);
    const s0 = await json(`${HAK}.stats()`);
    raport.start = s0;
    console.log(`gra gotowa w ${raport.gotowoscMs} ms; czasy ${JSON.stringify(s0.czasy)}; pipeline'y sync ${s0.pipelineSync}; błędy ${s0.bledy.length}`);

    for (const sc of sceny) {
      if (sc === 'start') {
        await czekaj(1500);
        await zrzut('01-kamera40-ziemia-ring');
        raport.sceny.start = await json(`${HAK}.stats()`);
      } else if (sc === 'wolna') {
        // ku Ziemi (start leży po stronie Słońca — Ziemia na południowym wschodzie): okręty, ring i planeta w jednym kadrze
        await json(`${HAK}.kamera({ tryb: 'wolna', az: -160, kat: 70, zoom: 0.14 })`);
        await czekaj(800);
        await zrzut('02-wolna-kamera');
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 70, kat: 80, zoom: 0.25 })`);
        await czekaj(600);
        await zrzut('02b-wolna-kamera-z-boku');
        await json(`${HAK}.kamera({ tryb: 'gra' })`);
        raport.sceny.wolna = (await json(`${HAK}.stats()`)).kamera;
      } else if (sc === 'taran') {
        await json(`${HAK}.reset()`); await czekaj(400);
        raport.sceny.taranWynik = await json(`${HAK}.taran(300, 'prawa')`);
        await czekaj(700);
        await zrzut('03-taran-w-toku');
        await czekaj(1500);
        await zrzut('03b-taran-po');
        const st = await json(`${HAK}.stats()`);
        raport.sceny.taran = { kukly: st.fizyka.kukly, gracz: st.fizyka.gracz, krokMaxMs: st.fizyka.krokMaxMs };
      } else if (sc === 'ostrzal') {
        await json(`${HAK}.reset()`); await czekaj(400);
        const strzaly = [];
        for (const [b, dx, dy] of [['ciezka', 0, 0], ['ciezka', 120, 20], ['rakieta', -150, 0], ['ciezka', 260, -30], ['rakieta', 60, 40]]) {
          strzaly.push(await json(`${HAK}.strzal('${b}', { cel: 'bellator', dx: ${dx}, dy: ${dy}, kierunek: [0.15, 0.55, -0.82] })`));
          await klatki(6);
        }
        for (let i = 0; i < 12; i++) { strzaly.push(await json(`${HAK}.strzal('lekka', { cel: 'frachtowiec', dx: ${-200 + i * 35}, dy: 0, kierunek: [0, 0.6, -0.8] })`)); await klatki(2); }
        await czekaj(2500);
        await zrzut('04-kukly-po-ostrzale');
        // z bliska: wolna kamera nad pierwszą kukłą (cel kamery przesunięty od gracza do kukły)
        const g0 = (await json(`${HAK}.stats()`)).fizyka;
        const bp = g0.kukly[0].pozycja, gp = g0.gracz.pozycja;
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 15, kat: 50, zoom: 0.6, przes: [${bp[0] - gp[0]}, ${bp[1] - gp[1]}, ${bp[2] - gp[2]}] })`);
        await czekaj(500);
        await zrzut('04b-bellator-po-ostrzale-z-bliska');
        await json(`${HAK}.kamera({ tryb: 'gra', przes: [0, 0, 0] })`);
        raport.sceny.ostrzal = { strzaly, kukly: (await json(`${HAK}.stats()`)).fizyka.kukly };
      } else if (sc === 'wysokosc') {
        await json(`${HAK}.reset()`); await czekaj(400);
        raport.sceny.wysokoscTaran = await json(`${HAK}.taran(40, 'gora')`);
        await czekaj(300);
        const st = await json(`${HAK}.stats()`);
        await json(`${HAK}.kamera({ zoom: 0.4 })`); await czekaj(200);
        await zrzut('05-gracz-nad-kukla');
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 90, kat: 84, zoom: 0.3 })`);
        await czekaj(500);
        await zrzut('05b-gracz-nad-kukla-z-boku');
        await json(`${HAK}.kamera({ tryb: 'gra' })`);
        raport.sceny.wysokosc = { gracz: st.gracz, kukly: st.fizyka.kukly.map((k) => ({ model: k.model, pozycja: k.pozycja })) };
      } else if (sc === 'zoom') {
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.kamera({ zoom: 0.04 })`); await czekaj(500); await zrzut('06-zoom-daleko');
        await json(`${HAK}.kamera({ zoom: 1.6 })`); await czekaj(500); await zrzut('06b-zoom-blisko');
        await json(`${HAK}.kamera({ zoom: ${(H / 4800).toFixed(4)} })`); await czekaj(300);
      } else if (sc === 'jedenSwiat') {
        // JEDEN ŚWIAT 3D: te same pozycje ciał w obu kamerach, prawdziwe przesłanianie przez kulę Ziemi (obie kamery)
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.ustaw({ pauza: true })`);
        const kule = await json(`${HAK}.kule()`), Z = kule.find((k) => k.id === 'earth'), R = Z.R;
        const miejsca = [
          { nazwa: 'przed', dx: 0, dy: -(R + 9000), z: 0, widoczny: true },
          { nazwa: 'za', dx: 0, dy: R + 3000, z: 0, widoczny: false },
          { nazwa: 'biegun', dx: 0, dy: 0, z: R + 500, widoczny: true }
        ];
        // kamera 40° (rzut równoległy) i wolna z tego samego kierunku (azymut 0, 40° od pionu) z daleka (oko za kulą)
        const kamery = [{ nazwa: '40', o: { tryb: 'gra', zoom: 0.03 } }, { nazwa: 'wolna', o: { tryb: 'wolna', az: 0, kat: 40, zoom: 0.008 } }];
        const wyniki = [];
        const roznica = (a, b, r) => {
          let n = 0, w = 0;
          const x0 = Math.max(0, Math.floor(r.x0)), x1 = Math.min(a.width - 1, Math.ceil(r.x1)), y0 = Math.max(0, Math.floor(r.y0)), y1 = Math.min(a.height - 1, Math.ceil(r.y1));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const i = (y * a.width + x) * 4; w++;
            if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > 20) n++;
          }
          return { pikseleRoznicy: n, pikseleProstokata: w };
        };
        const pozycjeA = {};
        for (const m of miejsca) {
          await json(`${HAK}.ustawGracza('earth', ${m.dx}, ${m.dy}, ${m.z}, ${Math.PI / 2})`);
          for (const k of kamery) {
            await json(`${HAK}.kamera(${JSON.stringify(k.o)})`);
            await czekaj(600);
            const plikA = `08-jeden-swiat-${m.nazwa}-${k.nazwa}`;
            await zrzut(plikA);
            const rzut = await json(`${HAK}.rzutGracza()`);
            await json(`${HAK}.pokazGracza(false)`); await czekaj(300);
            const fB = join(out, `_bez-gracza.png`); await screenshotPng(cdp, fB);
            await json(`${HAK}.pokazGracza(true)`); await czekaj(200);
            const d = roznica(readPng(join(out, `${plikA}.png`)), readPng(fB), rzut);
            rmSync(fB, { force: true });
            const widoczny = d.pikseleRoznicy >= Math.max(12, 0.01 * d.pikseleProstokata);
            const st = await json(`${HAK}.stats()`);
            wyniki.push({ miejsce: m.nazwa, kamera: k.nazwa, oczekiwany: m.widoczny, widoczny, ...d, rzut, gracz: st.gracz?.pozycja, wlot: st.wlot });
            if (widoczny !== m.widoczny) { console.log(`JEDEN ŚWIAT: ${m.nazwa} / ${k.nazwa} — widoczny ${widoczny}, oczekiwany ${m.widoczny} (${d.pikseleRoznicy} px różnicy)`); kod = 1; }
            pozycjeA[k.nazwa] = await json(`${HAK}.pozycjeCial()`);
          }
          // pozycje i skale ciał: te same w obu kamerach
          const a = pozycjeA['40'], b = pozycjeA.wolna;
          for (let i = 0; i < a.length; i++) {
            const pa = a[i], pb = b[i];     // ta sama lista ciał (kolejność `window._entities`)
            if (!pb || Math.abs(pa.x - pb.x) > 1e-6 || Math.abs(pa.y - pb.y) > 1e-6 || Math.abs(pa.z - pb.z) > 1e-6 || Math.abs(pa.s - pb.s) > 1e-6 * Math.max(1, pa.s)) {
              console.log(`JEDEN ŚWIAT: ciało ${pa.id} różni się między kamerami ${JSON.stringify(pa)} ↔ ${JSON.stringify(pb)}`); kod = 1;
            }
          }
        }
        // wielokrotny Alt (przełącznik kamery) nie rusza świata: ciała i gracz te same
        await json(`${HAK}.kamera({ tryb: 'gra', zoom: ${(H / 4800).toFixed(4)} })`); await czekaj(300);
        const przed = { ciala: await json(`${HAK}.pozycjeCial()`), gracz: (await json(`${HAK}.stats()`)).gracz.pozycja };
        for (let i = 0; i < 7; i++) { const t = i % 2 ? 'gra' : 'wolna'; await json(`${HAK}.kamera({ tryb: '${t}' })`); await czekaj(120); }
        await json(`${HAK}.kamera({ tryb: 'gra' })`); await czekaj(300);
        const po = { ciala: await json(`${HAK}.pozycjeCial()`), gracz: (await json(`${HAK}.stats()`)).gracz.pozycja };
        const altStaly = JSON.stringify(przed) === JSON.stringify(po);
        if (!altStaly) { console.log('JEDEN ŚWIAT: Alt zmienił pozycje świata'); kod = 1; }
        await json(`${HAK}.ustaw({ pauza: false })`);
        raport.sceny.jedenSwiat = { R, wyniki, altStaly, ciala: pozycjeA['40'] };
        console.log(`jeden świat: ${wyniki.map((w) => `${w.miejsce}/${w.kamera}: ${w.widoczny ? 'widoczny' : 'zasłonięty'} (${w.pikseleRoznicy} px)`).join('; ')}; Alt bez zmian ${altStaly}`);
      } else if (sc === 'szkielet') {
        // Atlas i każda kukła z bliska (z góry i z boku, obie kamery): czy bryły belek przebijają poszycie (obraz = fizyka)
        await json(`${HAK}.reset()`); await czekaj(400);
        const st0 = (await json(`${HAK}.stats()`)).fizyka;
        const okr = [{ m: 'atlas', p: st0.gracz.pozycja, zoom: 0.55 }, ...st0.kukly.map((k) => ({ m: k.model, p: k.pozycja, zoom: 1.1 }))];
        const gp = st0.gracz.pozycja;
        for (const o of okr) {
          const przes = [o.p[0] - gp[0], o.p[1] - gp[1], o.p[2] - gp[2]];
          for (const [nazwa, kam] of [['gora', { tryb: 'wolna', az: 0, kat: 5, zoom: o.zoom }], ['bok', { tryb: 'wolna', az: 90, kat: 82, zoom: o.zoom }], ['40', { tryb: 'wolna', az: 0, kat: 40, zoom: o.zoom }]]) {
            await json(`${HAK}.kamera(${JSON.stringify({ ...kam, przes })})`); await czekaj(400);
            await zrzut(`10-szkielet-${o.m}-${nazwa}`);
          }
        }
        await json(`${HAK}.kamera({ tryb: 'gra', przes: [0, 0, 0], zoom: ${(H / 4800).toFixed(4)} })`); await czekaj(200);
        raport.sceny.szkielet = { okrety: okr.map((o) => o.m), szkielet: (await json(`${HAK}.stats()`)).fizyka.szkielet, okrety3: (await json(`${HAK}.stats()`)).fizyka.okretySzkielet };
      } else if (sc === 'lot' || sc === 'pas' || sc === 'powrot') {
        // KROK 2 — LOT OD PLANETY DO PLANETY (TRAVEL TO): lot: Ziemia → Mars; pas: Mars → pas asteroid → Jowisz;
        // powrot: Jowisz → Ziemia (kukły na miejscu). Zrzuty: rozpęd / ładowanie, skok w kamerze 40° i wolnej, wyjście, przylot.
        const trasy = { lot: [['mars', 'mars']], pas: [['pas', 'pas'], ['jupiter', 'jowisz']], powrot: [['earth', 'ziemia'], ['start', 'start']] }[sc];
        const nr = { lot: '11', pas: '12', powrot: '13' }[sc];
        // lot zaczyna od startu gry (sceny wcześniej przestawiają gracza, np. „jeden świat” — nad biegun Ziemi)
        if (sc === 'lot') { await json(`${HAK}.reset()`); await czekaj(600); }
        raport.sceny[sc] = [];
        for (const [cel, nazwa] of trasy) {
          raport.sceny[sc].push(await podroz(cel, `${nr}-${nazwa}`));
          if (cel === 'pas') raport.sceny.pasWidoki = await widokiPasa(`${nr}b-pas`);
        }
        if (sc === 'powrot') {
          const st = await json(`${HAK}.stats()`);
          const kk = st.fizyka.kukly.map((k) => ({ model: k.model, pozycja: k.pozycja, dzialajacy: k.dzialajacy }));
          const gp = st.fizyka.gracz.pozycja;
          // kukły stoją przy starcie (początek fizyki): odległość od niego i od gracza po powrocie do celu „start”
          raport.sceny.powrotKukly = { kukly: kk, gracz: gp, odGracza: kk.map((k) => Math.round(Math.hypot(k.pozycja[0] - gp[0], k.pozycja[1] - gp[1]))) };
          await json(`${HAK}.kamera({ tryb: 'gra', zoom: 0.18, przes: [0, 0, 0] })`); await czekaj(800);
          await zrzut(`${nr}c-start-kukly-na-miejscu`);
          console.log(`powrót: kukły ${JSON.stringify(raport.sceny.powrotKukly.odGracza)} j. od gracza, pierwsza na ${JSON.stringify(kk[0].pozycja)}`);
          if (kk.some((k) => Math.hypot(k.pozycja[0], k.pozycja[1]) > 20000) || raport.sceny.powrotKukly.odGracza.some((d) => d > 20000)) { console.log('POWRÓT: kukły nie na miejscu'); kod = 1; }
          await json(`${HAK}.kamera({ tryb: 'gra', zoom: ${(H / 4800).toFixed(4)} })`);
        }
      } else if (sc === 'kilwaterWolna') {
        // A/B: obraz skoku (kilwater) w wolnej kamerze perspektywy — skok kursem z miejsca startu, zrzuty ładowania i lotu
        await json(`${HAK}.reset()`); await czekaj(500);
        await json(`${HAK}.naped.kadr({ kilwaterWolna: true })`);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 200, kat: 55, zoom: 0.09 })`); await czekaj(500);
        await json(`${HAK}.naped.warp()`);
        const zr = new Set(), t0 = Date.now();
        for (;;) {
          await klatki(2);
          const st = await json(`${HAK}.naped.stan()`);
          const w = st.warp;
          if (w.state === 'charging' && w.charge > 0.5 && !zr.has('l')) { zr.add('l'); await zrzut('15-kilwater-wolna-1-ladowanie'); }
          if (w.state === 'active' && w.speed > 30000 && !zr.has('s')) { zr.add('s'); await zrzut('15-kilwater-wolna-2-skok'); }
          if (w.exitRamp && w.exitRamp.age > w.exitRamp.tBrake + 0.1 && !zr.has('h')) { zr.add('h'); await zrzut('15-kilwater-wolna-3-hamowanie'); break; }
          if (Date.now() - t0 > 60000) break;
        }
        await json(`${HAK}.naped.kadr({ kilwaterWolna: false })`);
        await json(`${HAK}.kamera({ tryb: 'gra' })`);
        raport.sceny.kilwaterWolna = { zrzuty: [...zr], obraz: await json(`${HAK}.naped.obraz()`) };
      } else if (sc === 'drganie') {
        // DRGANIE OBRAZU OKRĘTU DALEKO OD ZIEMI (dług FLOAT32): gracz przy Jowiszu w spoczynku — różnica pozycji płyt
        // obrazu (rama) między klatkami i różnica pikseli dwóch zrzutów w odstępie (kadr okrętu z bliska)
        await json(`${HAK}.naped.przerwij()`);
        const kule = await json(`${HAK}.kule()`), J = kule.find((k) => k.id === 'jupiter');
        const wyn = {};
        for (const [nazwa, id, dx, dy] of [['ziemia', 'earth', -60000, 0], ['jowisz', 'jupiter', -(J.R + 12000), 0]]) {
          await json(`${HAK}.ustawGracza('${id}', ${dx}, ${dy}, 0, ${Math.PI / 2})`);
          await czekaj(1500);
          await json(`${HAK}.kamera({ tryb: 'gra', zoom: 1.2 })`); await czekaj(800);
          const d = await json(`${HAK}.naped.drganie(90)`);
          await zrzut(`14-drganie-${nazwa}-a`);
          await klatki(30);
          await zrzut(`14-drganie-${nazwa}-b`);
          const a = readPng(join(out, `14-drganie-${nazwa}-a.png`)), b = readPng(join(out, `14-drganie-${nazwa}-b.png`));
          let n = 0; for (let i = 0; i < a.data.length; i += 4) if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > 24) n++;
          wyn[nazwa] = { ...d, pikseleRoznicy: n, odPoczatku: (await json(`${HAK}.stats()`)).gracz.pozycja };
          console.log(`drganie ${nazwa}: ${JSON.stringify(wyn[nazwa])}`);
        }
        raport.sceny.drganie = wyn;
        await json(`${HAK}.kamera({ tryb: 'gra', zoom: ${(H / 4800).toFixed(4)} })`);
      } else if (sc === 'pomiar') {
        // lot z ciągiem i w górę, potem ostrzał serią — średnie klatki strony i krok workera
        await json(`${HAK}.reset()`); await czekaj(300);
        const probki = [];
        await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'KeyR'] })`);
        for (let i = 0; i < 12; i++) { await czekaj(250); const s = await json(`${HAK}.stats()`); probki.push({ fps: s.klatka.fps, cpuMs: s.klatka.cpuMs, gpuMs: s.klatka.gpuMs, krokMs: s.fizyka.krokMs, z: s.gracz?.z, v: s.gracz?.v }); }
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        await zrzut('07-lot-w-gore');
        // seria lekkiej broni (Tempest) w frachtowiec, 2 s — klatka i krok przy strzałach i odłamkach
        const probkiOgnia = [];
        for (let i = 0; i < 8; i++) {
          for (let k = 0; k < 3; k++) await json(`${HAK}.strzal('lekka', { cel: 'frachtowiec', dx: ${-180} + ${i * 45 + k * 12}, dy: 0, kierunek: [0, 0.6, -0.8] })`);
          await czekaj(250);
          const s = await json(`${HAK}.stats()`);
          probkiOgnia.push({ fps: s.klatka.fps, cpuMs: s.klatka.cpuMs, gpuMs: s.klatka.gpuMs, krokMs: s.fizyka.krokMs });
        }
        await zrzut('07b-seria-w-frachtowiec');
        const sr = (P, k) => +(P.reduce((a, p) => a + (p[k] || 0), 0) / P.length).toFixed(3);
        const srednio = (P) => ({ fps: sr(P, 'fps'), cpuMs: sr(P, 'cpuMs'), gpuMs: sr(P, 'gpuMs'), krokMs: sr(P, 'krokMs') });
        raport.sceny.pomiar = { probki, probkiOgnia, srednio: srednio(probki), srednioOgien: srednio(probkiOgnia), krokMaxMs: (await json(`${HAK}.stats()`)).fizyka.krokMaxMs };
        console.log(`pomiar: lot ${JSON.stringify(raport.sceny.pomiar.srednio)}; ogień ${JSON.stringify(raport.sceny.pomiar.srednioOgien)}`);
      }
    }
    const sK = await json(`${HAK}.stats()`);
    raport.koniec = { pipelineSync: sK.pipelineSync, pipelineSyncNazwy: sK.pipelineSyncNazwy, bledy: sK.bledy, uwagi: sK.uwagi, klatka: sK.klatka, fizyka: { krokMs: sK.fizyka.krokMs, krokMaxMs: sK.fizyka.krokMaxMs, zdalna: sK.fizyka.zdalna } };
    if (sK.pipelineSync > 0) { console.log(`PIPELINE'Y SYNC: ${sK.pipelineSync} ${JSON.stringify(sK.pipelineSyncNazwy)}`); kod = 1; }
    if (sK.bledy.length) { console.log(`BŁĘDY STRONY: ${JSON.stringify(sK.bledy.slice(0, 8))}`); kod = 1; }
  }
  raport.bledyKonsoli = L.errors();
  if (raport.bledyKonsoli.length) { console.log(`BŁĘDY KONSOLI (${raport.bledyKonsoli.length}): ${raport.bledyKonsoli.slice(0, 8).join('\n')}`); kod = 1; }

  if (sceny.includes('demo')) {
    L.clear();
    await cdp.send('Page.navigate', { url: `${base}/dema/statki-szkielet.html?panel=0` });
    const ms = await gotowosc('window.__szkielet');
    await json('window.__szkielet.runFrames(30)');
    const s = await json('window.__szkielet.stats()');
    await zrzut('09-demo-szkieletu');
    raport.demo = { gotowoscMs: ms, bledy: s.bledy, uwagi: s.uwagi, pipelineSync: s.pipelineSync, modele: Object.keys(s.dane || {}).filter((k) => !['gracz', 'kukly'].includes(k)), watek: s.fizyka.watek, konsola: L.errors() };
    console.log(`demo: ${JSON.stringify(raport.demo)}`);
    if (s.bledy.length || s.uwagi.length || s.pipelineSync || raport.demo.modele.length !== 4 || raport.demo.konsola.length) kod = 1;
  }
} catch (e) {
  console.error(e);
  raport.wyjatek = String(e?.stack || e);
  raport.bledyKonsoli = L.errors();
  try { await zrzut('99-blad'); } catch { /* bez zrzutu */ }
  kod = 1;
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close();
  await server.close();
}
console.log(`raport: ${join(out, 'raport.json')} — kod ${kod}`);
process.exit(kod);
