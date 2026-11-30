// SZYBKIE ZRZUTY TŁA STREFY (reguła `strefa-obraz` § „Tło strefy”): strona robocza `strefa-tlo-strona.html` — sam obraz
// strefy (`ZoneImage`, ten sam moduł co gra) z postem jak gra, bez startu całej gry. Dla każdego wariantu z `--tla`
// (osobne wczytanie strony): cała mapa, lot (190 jednostek ekranu / ly) w miejscu pustym, przy układzie ze szlakiem,
// przy chmurze i mgławicy-ozdobie — w ruchu 0,2 ly/s i w bezruchu, najbliższe przybliżenie (760); `--gpu 1` — mediana
// czasu GPU klatki (lot, cała mapa). Przybliżenia w JEDNOSTKACH EKRANU (wysokość okna / 720): ten sam kadr w każdym
// oknie. Headless w takcie, ~15 s na wariant. Wynik końcowy w grze sprawdza `strefa-obraz-gra.mjs`.
// STRAŻNIK GRY: przed startem i przed każdym kadrem — działająca gra użytkownika (`STRAZ_GRY`) przerywa przebieg (kod 4).
//
//   node scripts/webgpu/strefa-tlo.mjs [--out .tmp/tlo/<tag>] [--rozmiar 1280x720] [--tla stare,a,b,c] [--look c]
//        [--gpu 1] [--kadry 0] [--port 5531] [--czas 12] [--cisza 120] [--ciszaMaks 2400]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { parseArgs, startVite, startChrome, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';

/** Procesy gier użytkownika, przy których narzędzie nie obciąża karty. */
const STRAZ_GRY = /forzahorizon|League of Legends\.exe|rs2client/i;
function graDziala() {
  try { return STRAZ_GRY.test(execFileSync('tasklist', [], { windowsHide: true, timeout: 20000, maxBuffer: 16 << 20 }).toString()); } catch { return false; }
}
if (graDziala()) { console.log('gra użytkownika działa — przebieg nie rusza'); process.exit(4); }

const args = parseArgs();
const [W, H] = String(args.rozmiar || '1280x720').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/tlo/proba');
mkdirSync(out, { recursive: true });
const tla = String(args.tla || 'stare,a,b,c').split(',').filter(Boolean);

// CISZA MASZYNY (jeden harness naraz, przerwa między przebiegami): czekanie, aż przez `--cisza` sekund (domyślnie 120)
// nie działa żaden cudzy `node scripts/….mjs` ani przeglądarka z portem debugowania; `--ciszaMaks` [s] — potem koniec (kod 3)
const CISZA = Number(args.cisza ?? 120);
const CISZA_MAKS = Number(args.ciszaMaks ?? 2400);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function obceProcesy() {
  const cmd = `Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='chrome.exe' OR Name='electron.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.ParentProcessId)|$($_.Name)|$($_.CommandLine)" }`;
  return new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { maxBuffer: 64 << 20, windowsHide: true, timeout: 30000 }, (err, stdout) => {
    const all = [];
    const parent = new Map();
    for (const line of String(stdout || '').split(/\r?\n/)) {
      const p = line.split('|');
      if (p.length < 4) continue;
      const pid = Number(p[0]);
      parent.set(pid, Number(p[1]));
      all.push({ pid, name: p[2].toLowerCase(), c: p.slice(3).join('|') });
    }
    const mine = (pid) => { for (let i = 0; i < 4 && pid; i++) { if (pid === process.pid) return true; pid = parent.get(pid); } return false; };
    ok(all.filter(({ pid, name, c }) => c && !mine(pid) && (name === 'node.exe' ? /scripts[\\/][^"'\s]*\.mjs/i.test(c) : /--remote-debugging-port=\d+/.test(c))));
  }));
}
if (CISZA > 0) {
  const t0 = Date.now();
  let quietFrom = Date.now();
  for (;;) {
    if (graDziala()) { console.log('gra użytkownika działa — przebieg nie rusza'); process.exit(4); }
    const obce = await obceProcesy();
    if (obce.length) {
      if (Date.now() - t0 > CISZA_MAKS * 1000) { console.log('maszyna zajęta przez inne harnessy — koniec bez przebiegu'); process.exit(3); }
      await sleep(15000);
      quietFrom = Date.now();
      continue;
    }
    if (Date.now() - quietFrom >= CISZA * 1000) break;
    await sleep(5000);
  }
  console.log(`cisza: czekano ${Math.round((Date.now() - t0) / 1000)} s`);
}
const { server, base } = await startVite(Number(args.port || 5531));
const chrome = await startChrome({ width: W, height: H, takt: true });
const { cdp, logs } = chrome;
const ev = (e) => evaluate(cdp, e, 120000);
let failed = false;
const raport = { args, rozmiar: [W, H], warianty: {} };

/** Miejsca kadrów z danych sektora: puste, układ ze szlakiem, chmura przy mgławicy-ozdobie. */
function miejsca(info) {
  const B = info.bounds;
  const dist = (ax, ay, bx, by) => Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);
  // PUSTE: punkt siatki najdalej od układów, chmur, mgławic i flot (z dala od brzegu sektora)
  let pusty = null;
  for (let y = B.y0 + 12; y <= B.y1 - 12; y += 1.5) {
    for (let x = B.x0 + 16; x <= B.x1 - 16; x += 1.5) {
      let m = Infinity;
      for (const s of info.systems) m = Math.min(m, dist(x, y, s.x, s.y));
      for (const f of info.fleets) m = Math.min(m, dist(x, y, f.x, f.y));
      for (const c of info.clouds) m = Math.min(m, dist(x, y, c.x, c.y) - c.r * 1.2);
      for (const n of info.nebulae) m = Math.min(m, dist(x, y, n.x, n.y) - Math.max(n.rx, n.ry) * 1.3);
      if (!pusty || m > pusty.m) pusty = { x, y, m };
    }
  }
  // UKŁAD ZE SZLAKIEM: układ najbliżej środka sektora z co najmniej dwoma szlakami, poza chmurami
  const deg = info.systems.map(() => 0);
  for (const [a, b] of info.lanes) { deg[a]++; deg[b]++; }
  const cx = (B.x0 + B.x1) / 2;
  const cy = (B.y0 + B.y1) / 2;
  let uk = null;
  info.systems.forEach((s, i) => {
    if (deg[i] < 2) return;
    if (info.clouds.some((c) => dist(s.x, s.y, c.x, c.y) < c.r * 1.3)) return;
    const d = dist(s.x, s.y, cx, cy);
    if (!uk || d < uk.d) uk = { x: s.x, y: s.y, d };
  });
  // CHMURA + MGŁAWICA: para o najmniejszym odstępie brzegów; kadr na brzegu chmury od strony mgławicy
  let para = null;
  for (const c of info.clouds) {
    for (const n of info.nebulae) {
      const d = dist(c.x, c.y, n.x, n.y);
      const gap = d - c.r - Math.max(n.rx, n.ry);
      if (!para || gap < para.gap) para = { gap, c, n, d };
    }
  }
  const k = para.c.r / para.d;
  const chm = { x: para.c.x + (para.n.x - para.c.x) * k, y: para.c.y + (para.n.y - para.c.y) * k };
  return { pusty, uklad: uk || info.systems[0], chmura: chm, para: { chmura: para.c.id, mglawica: para.n.id }, srodek: { x: cx, y: cy } };
}

try {
  for (const tlo of tla) {
    if (graDziala()) throw Object.assign(new Error('gra użytkownika ruszyła — przebieg przerwany'), { gra: true });
    await cdp.send('Page.navigate', { url: `${base}/scripts/webgpu/strefa-tlo-strona.html?tlo=${tlo}&look=${args.look || ''}` });
    if (!await waitFor(cdp, '!!(window.__tlo && (window.__tlo.ready || window.__tlo.error))', 180000, 300)) throw new Error('strona nie wstała');
    const err = await ev('window.__tlo.error');
    if (err) throw new Error(err);
    const info = await ev('window.__tlo.info()');
    const M = miejsca(info);
    const t = Number(args.czas || 12);
    const U = info.unit;
    const B = info.bounds;
    const fit = Math.min(W / (B.x1 - B.x0), H / (B.y1 - B.y0)) / U;
    const lot = { vx: 0.19, vy: -0.062, frames: 36, ship: true };
    const kadry = {
      '00-mapa': { x: M.srodek.x, y: M.srodek.y, zoom: fit },
      '10-lot-pusto': { x: M.pusty.x, y: M.pusty.y, zoom: 190, ...lot },
      // bezruch: 60 klatek — wygładzona prędkość kamery z poprzedniego kadru wygasa (pył prędkości znika)
      '11-lot-pusto-stop': { x: M.pusty.x, y: M.pusty.y, zoom: 190, ship: true, frames: 60 },
      '20-lot-uklad': { x: M.uklad.x + 0.9, y: M.uklad.y + 0.35, zoom: 190, ...lot },
      '30-lot-chmura': { x: M.chmura.x, y: M.chmura.y, zoom: 190, ...lot },
      '40-srednio-80': { x: M.uklad.x, y: M.uklad.y, zoom: 80, ...lot },
      '50-najblizej-uklad': { x: M.uklad.x + 0.25, y: M.uklad.y + 0.1, zoom: 760, ...lot },
      '51-najblizej-pusto': { x: M.pusty.x, y: M.pusty.y, zoom: 760, ...lot }
    };
    const r = { budowaMs: +info.buildMs.toFixed(1), tlo: info.backdrop, look: info.look, miejsca: M, gpu: {} };
    if (args.kadry !== '0') {
      for (const [name, v] of Object.entries(kadry)) {
        if (graDziala()) throw Object.assign(new Error('gra użytkownika ruszyła — przebieg przerwany'), { gra: true });
        await ev(`window.__tlo.shot(${JSON.stringify({ t, ...v })})`);
        await screenshotPng(cdp, join(out, `${tlo}-${name}.png`));
      }
    }
    if (args.gpu === '1') {
      for (const name of ['10-lot-pusto', '30-lot-chmura', '00-mapa']) {
        if (graDziala()) throw Object.assign(new Error('gra użytkownika ruszyła — przebieg przerwany'), { gra: true });
        r.gpu[name] = await ev(`window.__tlo.gpu(${JSON.stringify({ t, ...kadry[name], n: 24 })})`);
      }
    }
    raport.warianty[tlo] = r;
    console.log(`tło ${tlo.padEnd(6)} wygląd ${info.look} budowa obrazu ${r.budowaMs} ms`, args.gpu === '1' ? `GPU ms: ${Object.entries(r.gpu).map(([k, g]) => `${k} ${g ? g.med.toFixed(2) : '—'}`).join(', ')}` : '');
  }
  const bad = logs.filter((l) => /^\[(error|exception)\]/.test(l) || /warning.*(wgsl|shader|pipeline)/i.test(l));
  raport.logs = logs.slice(-120);
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 2));
  if (bad.length) { failed = true; console.log('BŁĘDY KONSOLI:\n' + bad.slice(0, 12).join('\n')); }
  console.log('katalog', out);
} catch (e) {
  failed = true;
  if (e && e.gra) process.exitCode = 4;
  console.log('BŁĄD', e?.stack || e);
  console.log(logs.slice(-15).join('\n'));
} finally {
  await chrome.close();
  await server.close();
}
process.exit(process.exitCode === 4 ? 4 : failed ? 1 : 0);
