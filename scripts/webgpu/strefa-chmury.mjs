// SZYBKIE ZRZUTY CHMUR STREFY (reguła `strefa-obraz`): strona robocza `strefa-chmury-strona.html` — sam obraz strefy
// (`ZoneImage`, ten sam moduł co gra) z postem jak gra, bez startu całej gry. Kadry: cały sektor, cała ławica, zoom
// lotu (190 jednostek ekranu / ly) w środku ławicy, w przesmyku i na skraju, najbliżej (760), burza, mgławica-ozdoba;
// `--wszystkie 1` — każda ławica i każda mgławica. Przybliżenia w JEDNOSTKACH EKRANU (wysokość okna / 720): ten sam
// kadr w 1280 × 720 i 5120 × 1440. Headless, jeden przebieg ~20 s. Wynik końcowy w grze sprawdza `strefa-obraz-gra.mjs`.
// STRAŻNIK GRY: przed startem i przed każdym kadrem — działająca gra użytkownika (`STRAZ_GRY`) przerywa przebieg (kod 4).
//
//   node scripts/webgpu/strefa-chmury.mjs [--out .tmp/chmury/<tag>] [--rozmiar 1920x1080] [--look a|b|c|pianka|stare] [--daleko 1]
//        [--lawica law-1] [--mglawica mg-2] [--wszystkie 1] [--port 5527] [--czas 12]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs, startVite, startChrome, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';

/** Procesy gier użytkownika, przy których narzędzie nie obciąża karty (zgłoszenia użytkownika i sesji prowadzącej). */
const STRAZ_GRY = /forzahorizon|League of Legends\.exe|rs2client/i;
function graDziala() {
  try { return STRAZ_GRY.test(execFileSync('tasklist', [], { windowsHide: true, timeout: 20000, maxBuffer: 16 << 20 }).toString()); } catch { return false; }
}
if (graDziala()) { console.log('gra użytkownika działa — przebieg nie rusza'); process.exit(4); }

const args = parseArgs();
const [W, H] = String(args.rozmiar || '1920x1080').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/chmury/proba');
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5527));
const chrome = await startChrome({ width: W, height: H, takt: true });
const { cdp, logs } = chrome;
const ev = (e) => evaluate(cdp, e, 120000);
let failed = false;
try {
  await cdp.send('Page.navigate', { url: `${base}/scripts/webgpu/strefa-chmury-strona.html?look=${args.look || ''}` });
  if (!await waitFor(cdp, '!!(window.__chmury && (window.__chmury.ready || window.__chmury.error))', 180000, 300)) throw new Error('strona nie wstała');
  const err = await ev('window.__chmury.error');
  if (err) throw new Error(err);
  const info = await ev('window.__chmury.info()');
  const t = Number(args.czas || 12);
  const shot = async (name, v) => {
    if (graDziala()) throw Object.assign(new Error('gra użytkownika ruszyła — przebieg przerwany'), { gra: true });
    const r = await ev(`window.__chmury.shot(${JSON.stringify({ t, ...v })})`);
    await screenshotPng(cdp, join(out, `${name}.png`));
    console.log(name.padEnd(28), JSON.stringify(v), `chmury ${r.nebula.toFixed(2)} burza ${r.storm.toFixed(2)}`);
  };
  // przybliżenia w jednostkach ekranu na ly (px okna = jednostki × `unit`)
  const U = info.unit;
  const B = info.bounds;
  const fit = Math.min(W / (B.x1 - B.x0), H / (B.y1 - B.y0)) / U;
  await shot('00-sektor', { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2, zoom: fit });
  // ŁAWICA (`--lawica law-1`) i jej skupiska: środek ławicy, przesmyk między dwoma skupiskami, skraj
  const shoal = info.shoals.find((q) => q.id === (args.lawica || 'law-1')) || info.shoals[0];
  const mine = info.clouds.filter((q) => q.shoal === shoal.id);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = mine.slice().sort((a, b) => dist(a, shoal) - dist(b, shoal))[0];
  const far = mine.slice().sort((a, b) => dist(b, shoal) - dist(a, shoal))[0];
  let pair = null;
  for (const a of mine) for (const b of mine) {
    if (a === b) continue;
    const gapLy = dist(a, b) - a.r - b.r;
    if (!pair || gapLy < pair.gap) pair = { a, b, gap: gapLy };
  }
  const strait = pair ? { x: pair.a.x + (pair.b.x - pair.a.x) * (pair.a.r + pair.gap / 2) / dist(pair.a, pair.b), y: pair.a.y + (pair.b.y - pair.a.y) * (pair.a.r + pair.gap / 2) / dist(pair.a, pair.b) } : mid;
  const fd = Math.max(1e-6, dist(far, shoal));
  const edge = { x: far.x + (far.x - shoal.x) / fd * far.r * 0.9, y: far.y + (far.y - shoal.y) / fd * far.r * 0.9 };
  // najgęstszy kłąb skupiska środkowego (największy dodatni)
  let lobe = { x: mid.x, y: mid.y, r: mid.r };
  for (let i = 0; i < mid.lobes.length; i += 4) if (mid.lobes[i + 3] > 0 && (lobe.r === mid.r || mid.lobes[i + 2] > lobe.r)) lobe = { x: mid.lobes[i], y: mid.lobes[i + 1], r: mid.lobes[i + 2] };
  await shot(`05-${shoal.id}-lawica`, { x: shoal.x, y: shoal.y, zoom: Math.min(W, H) / (shoal.r * 2.3) / U });
  await shot('10-lot-srodek', { x: mid.x, y: mid.y, zoom: 190 });
  if (args.daleko === '1') throw Object.assign(new Error('daleko'), { koniec: true });
  await shot('11-lot-przesmyk', { x: strait.x, y: strait.y, zoom: 190 });
  await shot('12-lot-skraj', { x: edge.x, y: edge.y, zoom: 190 });
  await shot('13-blisko-380', { x: lobe.x, y: lobe.y, zoom: 380 });
  await shot('14-najblizej-760', { x: lobe.x, y: lobe.y, zoom: 760 });
  await shot('15-brzeg-760', { x: lobe.x + lobe.r * 0.8, y: lobe.y, zoom: 760 });
  const st = info.storms.find((q) => mine.some((m) => m.id === q.cloud)) || info.storms[0];
  if (st) {
    await shot('20-burza-190', { x: st.x, y: st.y, zoom: 190, frames: 40 });
    await shot('21-burza-760', { x: st.x, y: st.y, zoom: 760, frames: 40 });
  }
  // mgławica-ozdoba (największa) w tych samych przybliżeniach
  const nb = info.nebulae.find((n) => n.id === (args.mglawica || 'mg-2')) || info.nebulae[0];
  await shot(`25-${nb.id}-calosc`, { x: nb.x, y: nb.y, zoom: Math.min(W, H) / (nb.rx * 3.2) / U });
  await shot(`26-${nb.id}-lot-190`, { x: nb.x, y: nb.y, zoom: 190 });
  await shot(`27-${nb.id}-blisko-380`, { x: nb.x, y: nb.y + nb.ry * 0.3, zoom: 380 });
  await shot(`28-${nb.id}-najblizej-760`, { x: nb.x + nb.rx * 0.2, y: nb.y + nb.ry * 0.3, zoom: 760 });
  if (args.wszystkie === '1') {
    for (const q of info.shoals) await shot(`30-${q.id}-${q.form}`, { x: q.x, y: q.y, zoom: Math.min(W, H) / (q.r * 2.3) / U });
    // mgławice-ozdoby na swoich miejscach (z otoczeniem — czy chmury ich nie zasłaniają)
    for (const n of info.nebulae) await shot(`40-${n.id}-${n.kind}`, { x: n.x, y: n.y, zoom: Math.min(W, H) / (n.rx * 3.2) / U });
  }
  const bad = logs.filter((l) => /^\[(error|exception)\]/.test(l) || /warning.*(wgsl|shader|pipeline)/i.test(l));
  writeFileSync(join(out, 'raport.json'), JSON.stringify({ args, info, logs: logs.slice(-200) }, null, 2));
  if (bad.length) { failed = true; console.log('BŁĘDY KONSOLI:\n' + bad.slice(0, 12).join('\n')); }
  console.log('katalog', out);
} catch (e) {
  failed = !(e && e.koniec);
  if (e && e.gra) process.exitCode = 4;
  if (!(e && e.koniec)) {
    console.log('BŁĄD', e?.stack || e);
    console.log(logs.slice(-15).join('\n'));
  }
} finally {
  await chrome.close();
  await server.close();
}
process.exit(process.exitCode === 4 ? 4 : failed ? 1 : 0);
