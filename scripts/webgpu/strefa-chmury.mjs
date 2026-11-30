// SZYBKIE ZRZUTY CHMUR STREFY (reguła `strefa-obraz`): strona robocza `strefa-chmury-strona.html` — sam obraz strefy
// (`ZoneImage`, ten sam moduł co gra) z postem jak gra, bez startu całej gry. Kadry: cały sektor, skupisko w całości,
// przy locie (190 jednostek ekranu / ly) i najbliżej (760), mgławica-ozdoba w tych samych przybliżeniach, burza;
// `--wszystkie 1` — każde skupisko i każda mgławica. Przybliżenia w JEDNOSTKACH EKRANU (wysokość okna / 720): ten sam
// kadr w 1280 × 720 i 5120 × 1440. Headless, jeden przebieg ~20 s. Wynik końcowy w grze sprawdza `strefa-obraz-gra.mjs`.
// STRAŻNIK GRY: przed startem i przed każdym kadrem — działająca gra użytkownika (`STRAZ_GRY`) przerywa przebieg (kod 4).
//
//   node scripts/webgpu/strefa-chmury.mjs [--out .tmp/chmury/<tag>] [--rozmiar 1920x1080] [--look a|b|c|pianka|stare] [--daleko 1]
//        [--skupisko ch-1] [--mglawica mg-2] [--wszystkie 1] [--port 5527] [--czas 12]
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
  const pick = info.clouds.find((c) => c.id === (args.skupisko || 'ch-1')) || info.clouds[0];
  const whole = (c) => Math.min(W, H) / (c.r * 2.3) / U;
  const px = pick.x + pick.r * 0.3;
  const py = pick.y - pick.r * 0.25;
  await shot(`10-${pick.id}-calosc`, { x: pick.x, y: pick.y, zoom: whole(pick) });
  // `--daleko 1`: tylko widok z daleka (cała mapa, całe skupisko, dwa inne skupiska) — szybka ocena budowy
  if (args.daleko === '1') {
    for (const c of info.clouds.filter((c) => c.id !== pick.id).slice(0, 3)) await shot(`10-${c.id}-calosc`, { x: c.x, y: c.y, zoom: whole(c) });
    await shot(`12-${pick.id}-lot-190`, { x: px, y: py, zoom: 190 });
    throw Object.assign(new Error('daleko'), { koniec: true });
  }
  await shot(`11-${pick.id}-srednio`, { x: px, y: py, zoom: 80 });
  await shot(`12-${pick.id}-lot-190`, { x: px, y: py, zoom: 190 });
  await shot(`13-${pick.id}-blisko-380`, { x: px, y: py, zoom: 380 });
  await shot(`14-${pick.id}-najblizej-760`, { x: px, y: py, zoom: 760 });
  // brzeg chmury: pierwszy punkt na promieniu od środka, gdzie gęstość spada poniżej połowy
  await shot(`15-${pick.id}-brzeg-190`, { x: pick.x + pick.r * 0.62, y: pick.y, zoom: 190 });
  await shot(`16-${pick.id}-brzeg-760`, { x: pick.x + pick.r * 0.62, y: pick.y, zoom: 760 });
  const st = info.storms.find((s) => s.cloud === pick.id) || info.storms[0];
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
    for (const c of info.clouds) await shot(`30-${c.id}-${c.form}`, { x: c.x, y: c.y, zoom: whole(c) });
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
