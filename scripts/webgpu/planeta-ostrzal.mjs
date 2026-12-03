// Ostrzał z orbity w demie planety (dema/planeta-zblizenie.html): zrzuty celów obrony miasta przed i po trafieniach
// (dzień i noc), stan oblężenia, czas od trafienia do odświeżenia okien. Chrome bez okna przez CDP.
//   node scripts/webgpu/planeta-ostrzal.mjs --out .tmp/planeta-zblizenie/ostrzal [--q "miasto=neon"] [--szer 5120 --wys 1440]
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo } from './wspolne.mjs';

const args = parseArgs();
const out = resolve(repo, args.out || '.tmp/planeta-zblizenie/ostrzal');
mkdirSync(out, { recursive: true });
const W = Number(args.szer || 5120);
const H = Number(args.wys || 1440);
const { server, base } = await startVite(Number(args.port || 5463));
const chrome = await startChrome({ width: W, height: H });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 300000) => evaluate(cdp, e, t);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// okna pod kamerą pieką się kaskadą — czekaj, aż poziom się ustali i nie ma wypieku w toku
async function settle() {
  let prev = ''; let same = 0;
  for (let i = 0; i < 500 && same < 14; i++) {
    const st = await ev('(() => { const P = window.__zbl.S.body.patches; window.__zbl.advance(0.2); const a = P.active >= 0 ? P.slots[P.active].win : null; return (a ? a.key : 0) + ":" + P.stats.bakes + (P.job || P._refresh || P._refreshWide || P.slots.some((s, k) => k !== P.active && k !== P.under && s.mix > 0) ? "+" : ""); })()');
    if (st === prev && !st.endsWith('+')) same++; else same = 0;
    prev = st; await sleep(40);
  }
  await ev('(() => { window.__zbl.advance(0.5); return 1; })()');
  await sleep(400);
}
const look = (dirJs, zoom, sun) => ev(`(() => { const Z = window.__zbl; const S = Z.S; const d = ${dirJs}; const v0 = S.vents[0]; let at = S.vents.findIndex((v) => v.shot); const v = { ...v0, dir: v0.dir.clone().set(d[0], d[1], d[2]).normalize(), shot: true, city: undefined }; if (at >= 0) S.vents[at] = v; else at = S.vents.push(v) - 1; Z.setViewMode('top'); Z.goVent(at, ${zoom}, ${sun}); Z.advance(0.5); return 1; })()`);
const shot = async (name) => { await settle(); await screenshotPng(cdp, join(out, name)); console.log(name, await ev('document.getElementById("stat").textContent.split("\\n").slice(1).join(" | ")')); };
try {
  const q = new URLSearchParams({ test: '1', erupcja: '0', styl: 'terran', pogoda: 'off' });
  if (args.q) for (const [k, v] of new URLSearchParams(String(args.q))) q.set(k, v);
  await cdp.send('Page.navigate', { url: `${base}/dema/planeta-zblizenie.html?${q}` });
  if (!await waitFor(cdp, '!!(window.__zbl && window.__zbl.ready())', 600000, 500)) throw new Error('demo nie wstało');
  await ev('(() => { window.__zbl.S.cloudsOn = false; return 1; })()');
  console.log('cele:', await ev('JSON.stringify(window.__zbl.S.siege.targets.filter((t) => t.city === 0).map((t) => t.kind + " " + t.local.map((v) => v.toFixed(1)).join(",")))'));
  const city = 'S.cities[0].dir';
  // całe miasto: cele i granice osłon (dzień, noc)
  await look(city, 26, 20); await shot('miasto-przed.png');
  await look(city, 26, -30); await shot('miasto-przed-noc.png');
  // odsłonięta bateria z bliska: przed i po trafieniu
  const bat = 'S.siege.targets.find((t) => t.city === 0 && t.kind === "bateria" && t.id === 6).dir';
  await look(bat, 110, 20); await shot('bateria-przed.png');
  const t0 = Date.now();
  console.log('strzał w baterię:', await ev(`JSON.stringify((() => { const Z = window.__zbl; const S = Z.S; const r = Z.fireAt(${bat}); return { absorbed: r.absorbed, destroyed: r.destroyed, damaged: r.damaged }; })())`));
  await shot('bateria-po.png');
  console.log('odświeżenie okien po trafieniu (z czekaniem narzędzia):', Date.now() - t0, 'ms');
  await look(bat, 110, -30); await shot('bateria-po-noc.png');
  // trafienie pod osłonę (kapitol): pochłonięte
  console.log('strzał w kapitol pod osłoną:', await ev('JSON.stringify((() => { const Z = window.__zbl; const S = Z.S; const r = Z.fireAt(S.siege.targets.find((t) => t.city === 0 && t.kind === "kapitol").dir); return { absorbed: r.absorbed, by: r.by }; })())'));
  // seria: przycisk „Ogień” aż do otwarcia desantu (najwyżej 20 strzałów), potem kilka trafień w zabudowę
  console.log('seria:', await ev('(() => { const Z = window.__zbl; const S = Z.S; let n = 0; while (n < 20 && Z.fireNext()) n++; return n + " strzałów"; })()'));
  await ev(`(() => { const Z = window.__zbl; const S = Z.S; const c = S.cities[0]; const k = [[0.25, 0.1], [-0.3, 0.35], [0.1, -0.4]]; for (const [a, b] of k) { const d = c.dir.map((v, i) => v + (i === 0 ? a : i === 1 ? b : a * b) * c.radius); const l = Math.hypot(...d); Z.fireAt(d.map((v) => v / l)); } return 1; })()`);
  await look(city, 26, 20); await shot('miasto-po.png');
  await look(city, 26, -30); await shot('miasto-po-noc.png');
  const gen = 'S.siege.targets.find((t) => t.city === 0 && t.kind === "oslona").dir';
  await look(gen, 110, 20); await shot('generator-po.png');
  const errs = logs.errors().filter((l) => !/TimestampQueryPool/.test(l));
  if (errs.length) console.log('Dziennik:\n' + errs.slice(0, 10).join('\n'));
} finally { await chrome.close(); await server.close(); }
process.exit(0);
