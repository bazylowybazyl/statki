// SZYBKIE ZRZUTY CHMUR STREFY (reguła `strefa-obraz`): strona robocza `strefa-chmury-strona.html` — sam obraz strefy
// (`ZoneImage`, ten sam moduł co gra) z postem jak gra, bez startu całej gry. Kadry: cały sektor, każde skupisko w
// całości, wybrane skupisko w trzech przybliżeniach (mapa / średnie / lot) i burza. Headless, jeden przebieg ~20 s.
// Wynik końcowy w prawdziwej grze sprawdza `strefa-obraz-gra.mjs`.
//
//   node scripts/webgpu/strefa-chmury.mjs [--out .tmp/chmury/<tag>] [--rozmiar 1920x1080] [--look chmury|stare]
//        [--skupisko ch-1] [--wszystkie 1] [--port 5527] [--czas 12]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';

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
  await cdp.send('Page.navigate', { url: `${base}/scripts/webgpu/strefa-chmury-strona.html?look=${args.look || 'chmury'}` });
  if (!await waitFor(cdp, '!!(window.__chmury && (window.__chmury.ready || window.__chmury.error))', 180000, 300)) throw new Error('strona nie wstała');
  const err = await ev('window.__chmury.error');
  if (err) throw new Error(err);
  const info = await ev('window.__chmury.info()');
  const t = Number(args.czas || 12);
  const shot = async (name, v) => {
    const r = await ev(`window.__chmury.shot(${JSON.stringify({ t, ...v })})`);
    await screenshotPng(cdp, join(out, `${name}.png`));
    console.log(name.padEnd(28), JSON.stringify(v), `chmury ${r.nebula.toFixed(2)} burza ${r.storm.toFixed(2)}`);
  };
  const B = info.bounds;
  const fit = Math.min(W / (B.x1 - B.x0), H / (B.y1 - B.y0));
  await shot('00-sektor', { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2, zoom: fit });
  const pick = info.clouds.find((c) => c.id === (args.skupisko || 'ch-1')) || info.clouds[0];
  const whole = (c) => Math.min(W, H) / (c.r * 2.3);
  await shot(`10-${pick.id}-calosc`, { x: pick.x, y: pick.y, zoom: whole(pick) });
  await shot(`11-${pick.id}-srednio`, { x: pick.x + pick.r * 0.25, y: pick.y - pick.r * 0.2, zoom: 80 });
  await shot(`12-${pick.id}-lot`, { x: pick.x + pick.r * 0.3, y: pick.y - pick.r * 0.25, zoom: 190 });
  await shot(`13-${pick.id}-brzeg-lot`, { x: pick.x + pick.r * 0.62, y: pick.y, zoom: 190 });
  const st = info.storms.find((s) => s.cloud === pick.id) || info.storms[0];
  if (st) {
    await shot('20-burza', { x: st.x, y: st.y, zoom: 110, frames: 40 });
  }
  if (args.wszystkie === '1') {
    for (const c of info.clouds) await shot(`30-${c.id}-${c.form}`, { x: c.x, y: c.y, zoom: whole(c) });
    // mgławice-ozdoby na swoich miejscach (z otoczeniem — czy chmury ich nie zasłaniają)
    for (const n of info.nebulae) await shot(`40-${n.id}-${n.kind}`, { x: n.x, y: n.y, zoom: Math.min(W, H) / (n.rx * 3.2) });
  }
  const bad = logs.filter((l) => /^\[(error|exception)\]/.test(l) || /warning.*(wgsl|shader|pipeline)/i.test(l));
  writeFileSync(join(out, 'raport.json'), JSON.stringify({ args, info, logs: logs.slice(-200) }, null, 2));
  if (bad.length) { failed = true; console.log('BŁĘDY KONSOLI:\n' + bad.slice(0, 12).join('\n')); }
  console.log('katalog', out);
} catch (e) {
  failed = true;
  console.log('BŁĄD', e?.stack || e);
  console.log(logs.slice(-15).join('\n'));
} finally {
  await chrome.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
