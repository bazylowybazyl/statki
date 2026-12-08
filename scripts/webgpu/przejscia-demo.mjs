// Klatki kluczowe dema przejść strefy międzygwiezdnej (dema/przejscia-strefy.html) w headless Chrome z GPU (CDP),
// zegar ręczny (?test=1 → __przejscia.play / runUntil / advance / draw): 5–8 klatek na przejście (P1 wylot, P2 przylot
// z ekranem ładowania, P3 mapa układu ↔ mapa gwiezdna, P4 przechwycenie, P5 powrót z bitwy) + warianty P2 / P4 bez
// przeładowania; raport: stan przejścia każdej klatki (faza, u, zakrycie, zoom), błędy konsoli (ma być 0).
//
//   node scripts/webgpu/przejscia-demo.mjs [--tag v1] [--out .tmp/przejscia/<tag>] [--rozmiar 1600x900] [--seed 1]
//        [--tylko p1,p2,p3,p4,p5,warianty] [--cisza 20] [--ciszaMaks 900] [--mimoBezczynnego 1] [--mimoGry 1]
//
// AGENT: rysunek tylko przez `__przejscia.draw()` — pass sceny three renderuje się RAZ na klatkę rAF (reguła
// `mapa-gwiezdna`, „Obraz dema”); symulacja idzie krokami bez rysunku (strona w ?test=1 nie kręci własnej pętli).
// Strażniki: MECZ użytkownika (`League of Legends.exe`) albo RuneScape — koniec bez przebiegu, także w trakcie
// (sprawdzane co ~15 s); sam klient LoL — przebieg w takcie monitora (HULLFALL_HARNESS_TAKT=1), najwyżej
// 1920 × 1080; inny harness na maszynie — czekanie na ciszę.
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number).map((v, i) => Math.min(v, i ? 1080 : 1920));
const tag = String(args.tag || 'demo');
const out = resolve(repo, args.out || `.tmp/przejscia/${tag}`);
const seed = Number(args.seed || 1);
const only = args.tylko ? new Set(String(args.tylko).split(',')) : null;
const want = (id) => !only || only.has(id);
const CISZA = Number(args.cisza ?? 20);
const CISZA_MAKS = Number(args.ciszaMaks ?? 900);
mkdirSync(out, { recursive: true });

function ps(cmd) {
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { maxBuffer: 64 << 20, windowsHide: true, timeout: 30000 }, (err, stdout) => ok(String(stdout || ''))));
}
/** Procesy gry użytkownika: `mecz` (LoL w meczu, RuneScape) — harness nie rusza; `klient` — tylko z taktem. */
async function graUzytkownika() {
  const o = await ps(`Get-Process -Name 'League of Legends','LeagueClient','rs2client','forzahorizon6' -ErrorAction SilentlyContinue | ForEach-Object { $_.ProcessName }`);
  const names = o.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  return { mecz: names.filter((n) => /League of Legends|rs2client|forzahorizon6/i.test(n)), klient: names.some((n) => /LeagueClient/i.test(n)) };
}
let ostatniaKontrola = Date.now();
async function przerwijGdyMecz() {
  if (Date.now() - ostatniaKontrola < 15000) return;
  ostatniaKontrola = Date.now();
  const g = await graUzytkownika();
  if (g.mecz.length && args.mimoGry !== '1') throw new Error(`MECZ: użytkownik zaczął grać (${g.mecz.join(', ')}) — przebieg przerwany`);
}
/**
 * Cudze harnessy: `chrome` — działający Chrome z --remote-debugging-port (maszyna ZAJĘTA), `starsze` — procesy
 * `node scripts/….mjs` starsze od tego (kolejka). AGENT: sam czekający harness to nie zajętość — strażniki, które
 * liczyły każdy `node scripts/….mjs`, zakleszczały się nawzajem (2026-11-24: trzy sesje ruszyły po meczu w 35 s i
 * wszystkie stały). Starszy czekający ma pierwszeństwo najwyżej `KOLEJKA_S` s; potem ten przebieg rusza.
 */
const KOLEJKA_S = 60;
/** Czas CPU [s] wszystkich procesów cudzego Chrome harnessu (headless z profilem `webgpu-cdp-…`). */
async function cpuObcegoChrome() {
  const o = await ps(`(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -match 'webgpu-cdp-|remote-debugging-port' } | ForEach-Object { (Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).CPU } | Measure-Object -Sum).Sum`);
  return Number(String(o).trim().replace(',', '.')) || 0;
}
/**
 * Cudzy Chrome BEZCZYNNY: przyrost CPU wszystkich jego procesów < 0,3 s w 15 s (zawieszony harness — 2026-11-24
 * jeden wisiał godzinę i blokował wszystkie sesje). Tylko z `--mimoBezczynnego 1`.
 */
async function obcyChromeBezczynny() {
  const a = await cpuObcegoChrome();
  await sleep(15000);
  const b = await cpuObcegoChrome();
  return { bezczynny: b - a < 0.3, cpu15s: Math.round((b - a) * 100) / 100 };
}
async function obceProcesy() {
  const stdout = await ps(`Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='chrome.exe' OR Name='electron.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.ParentProcessId)|$($_.Name)|$($_.CreationDate.Ticks)|$($_.CommandLine)" }`);
  const all = [];
  const parent = new Map();
  let myTicks = Infinity;
  for (const line of stdout.split(/\r?\n/)) {
    const p = line.split('|');
    if (p.length < 5) continue;
    const pid = Number(p[0]);
    parent.set(pid, Number(p[1]));
    if (pid === process.pid) myTicks = Number(p[3]);
    all.push({ pid, name: p[2].toLowerCase(), ticks: Number(p[3]), c: p.slice(4).join('|') });
  }
  const mine = (pid) => { for (let i = 0; i < 4 && pid; i++) { if (pid === process.pid) return true; pid = parent.get(pid); } return false; };
  const row = ({ pid, c }) => ({ pid, cmd: c.slice(0, 160) });
  const foreign = all.filter(({ pid, c }) => c && !mine(pid));
  return {
    chrome: foreign.filter(({ name, c }) => name !== 'node.exe' && /--remote-debugging-port=\d+/.test(c) && !/--type=/.test(c)).map(row),
    starsze: foreign.filter(({ name, c, ticks }) => name === 'node.exe' && /scripts[\\/][^"'\s]*\.mjs/i.test(c) && ticks < myTicks).map(row)
  };
}
async function czekajNaCisze() {
  if (!(CISZA > 0)) return { pominieta: true };
  const t0 = Date.now();
  let quietFrom = Date.now();
  for (;;) {
    const { chrome, starsze } = await obceProcesy();
    const kolejka = starsze.length > 0 && Date.now() - t0 < KOLEJKA_S * 1000;
    if (chrome.length && !kolejka && args.mimoBezczynnego === '1') {
      const idle = await obcyChromeBezczynny();
      console.log(`cisza: cudzy Chrome — CPU ${idle.cpu15s} s w 15 s`);
      if (idle.bezczynny) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: false, obcyBezczynny: chrome.slice(0, 2) };
    }
    if (chrome.length || kolejka) {
      const co = chrome.length ? chrome : starsze;
      console.log(`cisza: ${chrome.length ? 'zajęte' : 'kolejka'} (${co.length}) — ${co.slice(0, 2).map((o) => o.cmd.slice(0, 100)).join(' | ')}`);
      if (Date.now() - t0 > CISZA_MAKS * 1000) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: true, obce: co.slice(0, 4) };
      await sleep(chrome.length ? 15000 : 5000);
      if (chrome.length) quietFrom = Date.now();
      continue;
    }
    if (Date.now() - quietFrom >= CISZA * 1000) return { czekano_s: Math.round((Date.now() - t0) / 1000), zajete: false, wyprzedzone: starsze.length };
    await sleep(5000);
  }
}

const gra = await graUzytkownika();
if (gra.mecz.length && args.mimoGry !== '1') {
  console.error(`użytkownik gra (${gra.mecz.join(', ')}) — harness nie rusza`);
  process.exit(3);
}
// Otwarty klient gry (bez meczu): Chrome w takcie monitora, bez wyłączania limitu klatek.
if (gra.klient) process.env.HULLFALL_HARNESS_TAKT = '1';
const cisza = await czekajNaCisze();
console.log('cisza:', JSON.stringify(cisza));
if (cisza.zajete) { console.error('maszyna zajęta przez inne harnessy — koniec bez przebiegu'); process.exit(3); }

/** Klatki kluczowe: [nazwa, opis, krok] — krok: { kind, phase, u } (do tej chwili przejścia) albo { plus: sekundy }. */
const P = (kind, phase, u) => ({ kind, phase, u });
const PLANS = {
  p1: { index: 0, reload: true, frames: [
    ['01-charge', 'Układ: ładowanie skoku — Atlas obraca się od gwiazdy, kadr obraca się kursem w górę, HUD gaśnie', P('depart', 'charge', 0.7)],
    ['02-out-kop', 'Układ: kop — smuga w przód, gwiazdy w smugi (skok gracza gry — scena zastępcza)', P('depart', 'out', 0.1)],
    ['03-out-smugi', 'Układ: lot — smugi gwiazd, blask przy dziobie rośnie', P('depart', 'out', 0.6)],
    ['04-out-blysk', 'Układ: czoło błysku wylewa się wzdłuż kursu', P('depart', 'out', 0.86)],
    ['05-in-odslona', 'Strefa: biel spływa za rufę ku gwieździe układu, smugi tunelu, zoom z 2000 px/ly', P('depart', 'in', 0.16)],
    ['06-in-odjazd', 'Strefa: odjazd kamery, blask gwiazdy maleje, fala refrakcji, ogon się rozwija', P('depart', 'in', 0.3)],
    ['07-in-koniec', 'Strefa: gwiazda schodzi do znaku mapy, zoom dochodzi do 190 px/ly', P('depart', 'in', 0.75)],
    ['08-lot', 'Strefa: po settle — HUD strefy, lot', { plus: 1.2 }]
  ] },
  p2: { index: 1, reload: true, frames: [
    ['01-charge', 'Strefa: punkt skoku, kurs na gwiazdę, HUD gaśnie', P('arrive', 'charge', 0.6)],
    ['02-out-wjazd', 'Strefa: kamera wjeżdża w gwiazdę, smugi tunelu', P('arrive', 'out', 0.5)],
    ['03-out-blysk', 'Strefa: 2000 px/ly — błysk w barwie gwiazdy wylewa się z niej', P('arrive', 'out', 0.86)],
    ['04-hold-start', 'Ekran ładowania „tunel”: wyłania się z błysku', P('arrive', 'hold', 0.06)],
    ['05-hold-tunel', 'Ekran ładowania „tunel”: nazwa celu, klasa gwiazdy, właściciel, postęp', P('arrive', 'hold', 0.55)],
    ['06-in-odslona', 'Układ: biel zbiega się w smugę wzdłuż kursu, gwiazdy jeszcze w smugach', P('arrive', 'in', 0.12)],
    ['07-in-wyjscie', 'Układ: wyjście z warpa — smuga zatrzaskuje się w kadłub, błysk zatrzymania', P('arrive', 'in', 0.47)],
    ['08-uklad', 'Układ: po settle — HUD układu, ślizg', { plus: 1.0 }]
  ] },
  p3: { index: 2, reload: true, frames: [
    ['01-cic', 'Mapa układu (CIC) otwarta', { plus: 2.2 }],
    ['02-open-out', 'Mapa układu kurczy się do punktu gwiazdy i gaśnie', P('mapOpen', 'out', 0.6)],
    ['03-open-in', 'Mapa gwiezdna odjeżdża od gwiazdy układu (420 px/ly), blask gwiazdy', P('mapOpen', 'in', 0.3)],
    ['04-open-in2', 'Mapa gwiezdna: zoom dochodzi do 190 px/ly', P('mapOpen', 'in', 0.75)],
    ['05-podglad', 'Podgląd mapy gwiezdnej z układu', { plus: 1.2 }],
    ['06-close-out', 'Powrót: przybliżenie na gwiazdę układu, kurtyna', P('mapClose', 'out', 0.7)],
    ['07-close-in', 'Mapa układu rozwija się z punktu gwiazdy', P('mapClose', 'in', 0.5)],
    ['08-cic', 'Mapa układu z powrotem', { plus: 0.8 }]
  ] },
  p4: { index: 3, reload: true, frames: [
    ['01-poscig', 'Strefa: pościg — banda z czerwonymi ogonami dogania Atlasa, alarm w HUD-zie', { plus: 2.6 }],
    ['02-charge', 'Alarm, kamera dojeżdża do Atlasa i bandy (420 px/ly), ogony zbiegają się', P('intercept', 'charge', 0.7)],
    ['03-out-zerwanie', 'Zerwanie tunelu: smugi i mapa łamią się (refrakcja), fala od punktu kontaktu', P('intercept', 'out', 0.42)],
    ['04-out-blysk', 'Poszarpany błysk w barwie bandy', P('intercept', 'out', 0.82)],
    ['05-hold-tunel', 'Ekran ładowania „tunel zerwany”', P('intercept', 'hold', 0.55)],
    ['06-in-wyjscie', 'Bitwa: biel zbiega do statku, resztki złamanych smug, Atlas wychodzi z warpa', P('intercept', 'in', 0.16)],
    ['07-settle-wrog', 'Bitwa: okręty wroga wychodzą z warpa w szyku', P('intercept', 'settle', 0.36)],
    ['08-settle-koniec', 'Bitwa: wróg na miejscu', P('intercept', 'settle', 0.9)]
  ] },
  p5: { index: 4, reload: true, frames: [
    ['01-charge', 'Bitwa po zwycięstwie: ładowanie skoku w strefę', P('disengage', 'charge', 0.7)],
    ['02-out-kop', 'Bitwa: kop, smugi gwiazd', P('disengage', 'out', 0.2)],
    ['03-out-blysk', 'Bitwa: czoło błysku', P('disengage', 'out', 0.86)],
    ['04-in-odslona', 'Strefa: biel zbiega do statku nad miejscem bitwy', P('disengage', 'in', 0.18)],
    ['05-in-odjazd', 'Strefa: odjazd kamery, fala refrakcji', P('disengage', 'in', 0.45)],
    ['06-in-koniec', 'Strefa: zoom lotu', P('disengage', 'in', 0.85)],
    ['07-lot', 'Strefa: po settle', { plus: 1.2 }]
  ] }
};
/** Warianty bez przeładowania strony (hold = minHold): styk out → in bez ekranu ładowania. */
const VARIANTS = [
  { id: 'p2-bez', index: 1, frames: [
    ['01-out-blysk', 'Przylot bez przeładowania: koniec out', P('arrive', 'out', 0.95)],
    ['02-in-poczatek', 'Przylot bez przeładowania: początek in', P('arrive', 'in', 0.06)],
    ['03-in-odslona', 'Przylot bez przeładowania: odsłona', P('arrive', 'in', 0.2)]
  ] },
  { id: 'p4-bez', index: 3, frames: [
    ['01-out-blysk', 'Przechwycenie bez przeładowania: koniec out', P('intercept', 'out', 0.95)],
    ['02-in-poczatek', 'Przechwycenie bez przeładowania: początek in', P('intercept', 'in', 0.06)],
    ['03-in-odslona', 'Przechwycenie bez przeładowania: odsłona', P('intercept', 'in', 0.22)]
  ] }
];

const { server, base } = await startVite(Number(args.port || 5437));
const chrome = await startChrome({ width: W, height: H });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 240000) => evaluate(cdp, e, t);
const report = { tag, rozmiar: `${W}x${H}`, seed, cisza, takt: process.env.HULLFALL_HARNESS_TAKT === '1', klatki: {} };

async function runPlan(id, plan, reload) {
  await ev(`window.__przejscia.play(${plan.index}, ${reload})`);
  for (const [name, opis, step] of plan.frames) {
    await przerwijGdyMecz();
    let ok;
    if (step.plus !== undefined) {
      // „plus” po przejściu: najpierw do końca bieżącego przejścia, potem jeszcze `plus` sekund.
      ok = await ev(`(() => { const M = window.__przejscia; for (let i = 0; i < 1800 && M.driver.active; i++) M.advance(1 / 60); return M.advance(${step.plus}); })()`);
    } else {
      ok = await ev(`window.__przejscia.runUntil(${JSON.stringify(step.kind)}, ${JSON.stringify(step.phase)}, ${step.u}, 40)`);
    }
    if (!ok) throw new Error(`${id}/${name}: przejście nie doszło do ${JSON.stringify(step)}`);
    const info = await ev('window.__przejscia.draw()');
    const file = `${id}-${name}.png`;
    await screenshotPng(cdp, join(out, file));
    report.klatki[`${id}-${name}`] = { opis, ...info };
    console.log('klatka', file.padEnd(28), JSON.stringify({ tryb: info.mode, przejscie: info.transition, zakrycie: info.cover, zoom: info.zoom }));
  }
}

try {
  await cdp.send('Page.navigate', { url: `${base}/dema/przejscia-strefy.html?test=1&seed=${seed}` });
  if (!await waitFor(cdp, '!!(window.__przejscia && (window.__przejscia.ready || window.__przejscia.error))', 240000, 400)) throw new Error('demo nie wstało');
  const err = await ev('window.__przejscia.error || null');
  if (err) throw new Error(`demo: ${err}`);
  report.wypieki = await ev('window.__przejscia.waitBakes()');
  report.sylwetki = await ev('window.__przejscia.waitShips()');
  // ten sam ciąg losowości obrazu w każdym przebiegu
  await ev('window.fxRandom && window.fxRandom.seed && window.fxRandom.seed(12345)');
  for (const id of Object.keys(PLANS)) if (want(id)) await runPlan(id, PLANS[id], true);
  if (want('warianty')) for (const v of VARIANTS) await runPlan(v.id, v, false);
  report.bledy = logs.errors().filter((l) => !/favicon|DevTools|\[vite\]/.test(l)).slice(0, 30);
} catch (e) {
  report.blad = String(e?.stack || e);
  report.bledy = logs.errors().filter((l) => !/favicon|DevTools|\[vite\]/.test(l)).slice(0, 30);
  console.log('BŁĄD', report.blad);
} finally {
  await chrome.close();
  await server.close();
}
writeFileSync(join(out, 'raport.json'), JSON.stringify(report, null, 2) + '\n');
console.log('klatki:', Object.keys(report.klatki).length, '→', out);
console.log('błędy strony:', (report.bledy || []).length, (report.bledy || []).slice(0, 6).join(' | '));
process.exit(/^Error: MECZ/.test(report.blad || '') ? 3 : report.blad || (report.bledy || []).length ? 1 : 0);
