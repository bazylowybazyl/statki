// Zrzuty i pomiar strony „Gondola silnika Aquili” (`dema/gondola.html`). Własny Vite, Chrome headless z WebGPU przez kolejkę.
// Kod wyjścia 1: błąd strony / konsoli albo pipeline skompilowany w klatce.
// Sesja (`--sesja katalog`): jedno otwarcie strony i wiele prób pod rząd. Zadania to pliki `NN.json` w katalogu:
//   { "przeladuj": true, "okret": "olimp" | "zlomiarze", "kroki": [{ "ustaw": {…}, "przewin": 2, "zrzut": "nazwa", "wykonaj": "js" }] }, po wykonaniu `NN.gotowe.json`.
// Zadania i `koniec.json` przygotuj przed startem: sesja robi wszystkie i zamyka Chrome od razu. Bez niego kończy ją 50 s bez zadania albo 9 minut.
//
//   node scripts/webgpu/gondola-demo.mjs [--sceny ciag,dopalacz,hamowanie,postoj,rozruch,bezobudowy] [--widoki rufa,bok,lopatki,wnetrze,gora,okret]
//        [--kat az,kat] [--kadr 200] [--cel silnik,x] [--tlo ziemia] [--rozm 1600x900] [--film 1] (kolejne chwile hamowania) [--out .tmp/gondola/a] [--okret olimp|zlomiarze] [--koszt 1]
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), out = join(repo, args.out || '.tmp/gondola/zrzuty'), [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const sceny = String(args.sceny ?? 'ciag').split(',').filter(Boolean), widoki = String(args.widoki || 'rufa').split(',');
const SCENY = {
  ciag: [{ gaz: 1 }, 6], dopalacz: [{ gaz: 1, dopalacz: true }, 5], hamowanie: [{ gaz: 1, hamulec: true }, 6], postoj: [{ gaz: 0 }, 9], zimny: [{ wlaczony: false }, 25], stygnie: [{ wlaczony: false }, 3], rozruch: [{ wlaczony: false }, 12, { wlaczony: true }, 0.8]
};
mkdirSync(out, { recursive: true });
let kod = 0;
const { server, base } = await startVite(5700 + Math.floor(Math.random() * 60)), chrome = await startChrome({ width: W, height: H });
const zamknij = async () => { try { await chrome.close(); } catch { /* zamknięty */ } try { await server.close(); } catch { /* zamknięty */ } };
const straznik = setTimeout(async () => { console.error('LIMIT — przebieg przerwany'); await zamknij(); process.exit(2); }, Number(args.limit || (args.sesja ? 720 : 420)) * 1000);
const { cdp } = chrome, L = await attachLogs(chrome), D = 'window.__demo';
const json = async (w, t = 60000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const ustaw = (o) => json(`${D}.ustaw(${JSON.stringify(o)})`), stats = () => json(`${D}.stats()`), klatki = (n) => json(`${D}.runFrames(${n})`), przewin = (s) => json(`${D}.przewin(${s})`);
const kadr = { ...(args.kat ? { kat: String(args.kat).split(',').map(Number) } : {}), ...(args.kadr ? { kadr: Number(args.kadr) } : {}), ...(args.cel ? { cel: String(args.cel).split(',').map(Number) } : {}), ...(args.tlo ? { tlo: args.tlo } : {}), obudowa: args.obudowa !== '0' };
const zrzut = async (n) => { await klatki(3); await screenshotPng(cdp, join(out, `${n}.png`)); console.log('  ', n, JSON.stringify((await stats()).stan)); };
try {
  // Bez limitu strona liczy setki klatek na sekundę i karta hałasuje.
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: args.koszt ? '0' : '(()=>{const r=requestAnimationFrame.bind(window),K=25;window.requestAnimationFrame=cb=>{const t=performance.now();return setTimeout(()=>r(cb),Math.ceil((t+0.5)/K)*K-t)};window.cancelAnimationFrame=id=>clearTimeout(id);})()' });
  let okret = args.okret || 'aquila';
  const otworz = async () => {
    server.moduleGraph.invalidateAll();      // ten serwer nie patrzy na pliki: bez tego przeładowanie bierze stary kod
    await cdp.send('Page.navigate', { url: 'about:blank' });
    await cdp.send('Page.navigate', { url: `${base}/dema/gondola.html?pokaz=0${okret === 'aquila' ? '' : `&okret=${okret}`}` });
    for (const t0 = Date.now(); ; await sleep(300)) {
      let s = null;
      try { s = JSON.parse(await evaluate(cdp, `JSON.stringify({ r: !!${D}?.ready, e: ${D}?.error || null })`, 20000)); } catch { /* ładuje się */ }
      if (s?.e) throw new Error(`strona: ${s.e}`);
      if (s?.r) break;
      if (Date.now() - t0 > 150000) throw new Error('strona nie wstała w 150 s');
    }
    await evaluate(cdp, "document.body.classList.add('clean')");
  };
  if (args.sesja) {
    const kat = join(repo, args.sesja), START = Date.now();
    let ost = Date.now(), otwarta = false;
    console.log(`SESJA otwarta ${new Date().toLocaleTimeString()}`);
    while (Date.now() - START < 540000 && Date.now() - ost < 50000) {
      const plik = readdirSync(kat).filter((f) => /^\d+\.json$/.test(f)).sort()[0];
      if (!plik) { if (existsSync(join(kat, 'koniec.json'))) break; await sleep(250); continue; }
      let z = null;
      try { z = JSON.parse(readFileSync(join(kat, plik), 'utf8')); } catch { /* plik właśnie się zapisuje */ }
      if (!z) { await sleep(250); continue; }
      const w = { bledy: [], wyniki: {}, t0: Date.now() };
      renameSync(join(kat, plik), join(kat, plik.replace('.json', '.wtoku')));
      try {
        if (z.okret && z.okret !== okret) { okret = z.okret; otwarta = false; }
        if (z.przeladuj || !otwarta) { otwarta = true; await otworz(); await ustaw({ pauza: true, gaz: 1 }); }
        for (const k of z.kroki || []) {
          if (k.ustaw) await ustaw(k.ustaw);
          if (k.przewin) await przewin(k.przewin);
          if (k.wykonaj) w.wyniki[k.nazwa || k.zrzut || 'js'] = await json(`(async()=>{${k.wykonaj}})()`);
          if (k.zrzut) { await klatki(3); await screenshotPng(cdp, join(out, `${k.zrzut}.png`)); }
        }
      } catch (e) { w.bledy.push(String(e?.stack || e).slice(0, 1500)); }
      try { const q = await stats(); w.stan = q; w.bledy.push(...new Set([...q.bledy, ...L.errors()])); } catch { w.bledy.push(...L.errors()); }
      w.bledy = [...new Set(w.bledy.map((b) => String(b).slice(0, 1600)))].slice(0, 8); w.ms = Date.now() - w.t0;
      writeFileSync(join(kat, plik.replace('.json', '.tmp')), JSON.stringify(w, null, 1)); renameSync(join(kat, plik.replace('.json', '.tmp')), join(kat, plik.replace('.json', '.gotowe.json')));
      console.log(plik, w.ms, 'ms, błędy', w.bledy.length);
      ost = Date.now();
    }
    console.log('SESJA zamknięta');
    throw Object.assign(new Error('koniec sesji'), { koniec: true });
  }
  await otworz();
  if (args.panele === '1') await evaluate(cdp, "document.body.classList.remove('clean')");
  const s0 = await stats();
  console.log(`gotowe w ${s0.ladowanieMs} ms, gondola ${s0.trojkaty} trójkątów, błędy ${s0.bledy.length}`);
  for (const w of widoki) {
    for (const id of sceny) {
      const s = SCENY[id];
      if (!s) throw new Error(`nieznana scena ${id}`);
      await ustaw({ pauza: true, wlaczony: true, gaz: 1, dopalacz: false, hamulec: false, widok: w, ...kadr });
      await przewin(7);
      for (let i = 0; i < s.length; i += 2) { await ustaw(s[i]); await przewin(s[i + 1]); }
      await zrzut(`${w}-${id}`);
    }
    if (args.film) {
      await ustaw({ pauza: true, wlaczony: true, gaz: 1, dopalacz: false, hamulec: false, widok: w, ...kadr });
      await przewin(7); await ustaw({ hamulec: true });
      for (let i = 1; i <= 8; i++) { await przewin(i === 8 ? 0.9 : 0.28); await zrzut(`${w}-film-${i}`); }
    }
  }
  if (args.koszt) {
    for (const [n, o] of [['ciag', { gaz: 1, hamulec: false }], ['hamowanie', { hamulec: true }]]) for (const w of widoki) {
      await ustaw({ pauza: false, wlaczony: true, dopalacz: false, widok: w, ...o }); await sleep(5000);
      const gpu = async (wid) => { await json(`${D}.wnetrze.gondole.zestawy.forEach(z => { z.grupa.traverse(q => q.layers.${wid ? 'enable' : 'disable'}(0)); })`); await sleep(1800); const a = []; for (let i = 0; i < 12; i++) { await klatki(6); a.push((await stats()).klatka.gpuMs); } a.sort((x, y) => x - y); return a[6]; };
      const z = await gpu(true), bez = await gpu(false); await gpu(true);
      console.log(`  koszt ${n} / ${w}: klatka ${z.toFixed(2)} ms, bez gondoli ${bez.toFixed(2)} ms`);
    }
  }
  const s1 = await stats(), bl = [...new Set([...s1.bledy, ...L.errors()])];
  if (bl.length) { kod = 1; console.log(`BŁĘDY (${bl.length}):`); for (const b of bl.slice(0, 8)) console.log('  ', String(b).slice(0, 1400)); }
  if (s1.pipelineSync) { kod = 1; console.log(`PIPELINE'Y W KLATCE: ${s1.pipelineSync}`, s1.pipelineSyncNazwy); }
  writeFileSync(join(out, 'raport.json'), JSON.stringify(s1, null, 1));
  console.log(`koniec: ${JSON.stringify(s1.klatka)}`);
} catch (e) {
  if (e.koniec) kod = 0;
  else {
  kod = 1; console.error('PRZEBIEG:', String(e?.stack || e).slice(0, 2500));
  for (const b of L.errors().slice(0, 8)) console.log('  ', String(b).slice(0, 1400));
  try { await screenshotPng(cdp, join(out, 'blad.png')); } catch { /* nie odpowiada */ }
  }
} finally { clearTimeout(straznik); await zamknij(); }
process.exit(kod);
