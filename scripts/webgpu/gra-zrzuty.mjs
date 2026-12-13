// Zrzuty i pomiary NOWEJ GRY 3D (`gra.html`, krok 1 planu `docs/PLAN-nowa-gra-3d.md`, reguła `gra-3d`).
// Własny serwer Vite z drzewa (wolny port, NIGDY 5173 — tam gra użytkownika), Chrome headless z WebGPU, bez dźwięku.
//
//   node scripts/webgpu/gra-zrzuty.mjs [--out .tmp/gra] [--rozm 1600x900] [--sceny start,wolna,taran,ostrzal,wysokosc,zoom,pomiar,demo]
//
// Sceny: start (kamera 40° przy Ziemi z ringiem), wolna (wolna kamera), taran (okręt wgryziony w kukłę), ostrzal
// (kukła po ostrzale), wysokosc (gracz nad kukłą — zasłanianie; także z boku wolną kamerą), zoom (daleko / blisko),
// pomiar (klatki strony i kroki fizyki workera przez kilka s lotu i ostrzału), demo (dema/statki-szkielet.html — czy
// działa jak przed przeniesieniem fizyki: błędy, uwagi, cztery modele, pipeline'y).
// Wynik: <out>/*.png, <out>/raport.json. Kod wyjścia 1: błąd strony / konsoli, pipeline skompilowany w klatce po starcie.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/gra');
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const sceny = String(args.sceny || 'start,wolna,taran,ostrzal,wysokosc,zoom,pomiar,demo').split(',');
mkdirSync(out, { recursive: true });

const HAK = 'window.__gra';
const raport = { czas: new Date().toISOString(), rozm: [W, H], sceny: {}, bledyKonsoli: [], zrzuty: [] };
let kod = 0;
const { server, base } = await startVite(5560 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const { cdp } = chrome;
const L = await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 60000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const zrzut = async (nazwa) => { const f = join(out, `${nazwa}.png`); await screenshotPng(cdp, f); raport.zrzuty.push(`.tmp/gra/${nazwa}.png`); console.log(`  zrzut ${nazwa}.png`); };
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
      } else if (sc === 'pomiar') {
        // lot z ciągiem i w górę, potem ostrzał serią — średnie klatki strony i krok workera
        await json(`${HAK}.reset()`); await czekaj(300);
        const probki = [];
        await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'KeyR'] })`);
        for (let i = 0; i < 12; i++) { await czekaj(250); const s = await json(`${HAK}.stats()`); probki.push({ fps: s.klatka.fps, cpuMs: s.klatka.cpuMs, gpuMs: s.klatka.gpuMs, krokMs: s.fizyka.krokMs, z: s.gracz?.z, v: s.gracz?.v }); }
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        await zrzut('07-lot-w-gore');
        const sr = (k) => +(probki.reduce((a, p) => a + (p[k] || 0), 0) / probki.length).toFixed(3);
        raport.sceny.pomiar = { probki, srednio: { fps: sr('fps'), cpuMs: sr('cpuMs'), gpuMs: sr('gpuMs'), krokMs: sr('krokMs') }, krokMaxMs: (await json(`${HAK}.stats()`)).fizyka.krokMaxMs };
        console.log(`pomiar: ${JSON.stringify(raport.sceny.pomiar.srednio)}`);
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
