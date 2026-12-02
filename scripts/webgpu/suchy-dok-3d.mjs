// Kadry 3D suchego doku floty ze STELAŻAMI w demie portu (`dema/stocznia-ringu.html`) albo w demie ringu
// (`dema/ring-dzielnica.html?d=port`): dok w spoczynku, zbliżenie jodełki, pole siłowe gaśnie, fala 1 (wysuw i rozsuw
// nosicieli, start), powrót fali 1 i wysuw jodełek, fala 2 (ramiona zewnętrzne, wewnętrzne), pole wraca, przylot
// okrętu na obrotnicy; RZĄD DYŻURNY — wnęki skośne przy drodze (zbliżenie), wyjazd z wnęk, szeregi na drodze, skręt
// w pas wyjazdu K-7. Headless Chrome z WebGPU przez CDP; strona z serwera Vite (domyślnie 5173 — przy grze użytkownika
// podaj własny serwer: `--url http://localhost:5199`). Czas doku ustawia `fleet.seek(t)` (chwila alarmu), bez pętli strony.
//   node scripts/webgpu/suchy-dok-3d.mjs [--demo port|ring] [--url http://localhost:5173] [--out .tmp/suchy-dok/3d]
//     [--w 1920 --h 1080] [--tylko spoczynek,jodelka,wrota,rozsuw,start1,powrot,zewnetrzne,wewnetrzne,zamykanie,pole,przylot,
//      dyzur,dyzur-start,dyzur-droga,dyzur-pas]
import { startChrome, evaluate, sleep, waitFor, screenshotPng, parseArgs } from './wspolne.mjs';

const args = parseArgs();
const demo = args.demo === 'ring' ? 'ring' : 'port';
const base = (args.url || 'http://localhost:5173').replace(/\/$/, '');
const out = args.out || `.tmp/suchy-dok/3d-${demo}`;
const W = Number(args.w || 1920);
const H = Number(args.h || 1080);
const only = (args.tylko || '').split(',').filter(Boolean);
const want = (n) => !only.length || only.includes(n);

const chrome = await startChrome({ width: W, height: H, takt: true });
const { cdp } = chrome;
// wspólne wyrażenia: API dema, układ basenu, przebieg doku
const PRE = demo === 'port'
  ? `const D = window.__stocznia; const L = D.layout; const F = D.fleet; const dock = F.dock;
     const centerXZ = (x, z, k) => D.centerXZ(x, z, k); const frames = (n) => D.renderFrames(n);
     const home = () => { const h = L.home; D.teleport(h.sc, h.vc, h.berth.heading); };`
  : `const D = window.__dzielnica; const P = D.part('port'); const L = D.parts.find((q) => q.id === 'port').layout; const F = P.fleet; const dock = F.dock;
     const centerXZ = (x, z, k) => { const part = D.parts.find((q) => q.id === 'port'); const w = part.toWorld(x, z, [0, 0]); D.centerXZ(w[0], w[1], k); };
     const frames = (n) => D.renderFrames(n); const home = () => {};`;
const shot = async (name, js) => {
  await evaluate(cdp, `(() => { ${PRE} ${js}; return 1; })()`);
  await sleep(500);
  console.log(await screenshotPng(cdp, `${out}/${name}.png`));
};
try {
  const page = demo === 'port' ? '/dema/stocznia-ringu.html?shot=1&view=4' : '/dema/ring-dzielnica.html?d=port&shot=1';
  await cdp.send('Page.navigate', { url: `${base}${page}` });
  const readyExpr = demo === 'port' ? '!!(window.__stocznia && window.__stocznia.ready)' : '!!(window.__dzielnica && window.__dzielnica.ready)';
  if (!(await waitFor(cdp, readyExpr, 120000))) throw new Error('demo nie wstało');
  await sleep(1500);
  if (demo === 'port') await evaluate(cdp, 'window.__stocznia.fleet.speed(0)');
  const T = JSON.parse(await evaluate(cdp, `(() => { ${PRE} return JSON.stringify(dock.T); })()`));
  const [w1, w2] = T.waves;
  // punkt w układzie doku → x, z kompleksu
  const at = (x, y) => `dock.R.frame.at(${x}, ${y})`;
  const rackAt = (id, dy = 0) => `(() => { const r = dock.R.rackById.get('${id}'); const p = dock.rackPose(r, {}); return dock.R.frame.at(p.x, p.y + ${dy}); })()`;
  const sim = (name, t, cx, cy, k) => shot(name, `home(); F.seek(${t}); const p = ${at(cx, cy)}; centerXZ(p[0], p[1], ${k}); frames(2)`);
  if (want('spoczynek')) await shot('01-dok-spoczynek', `F.reset(); home(); const p = ${at(0, 6400)}; centerXZ(p[0], p[1], 0.085); frames(2)`);
  if (want('jodelka')) await shot('02-jodelka-zblizenie', `F.reset(); home(); const p = ${rackAt('PL')}; centerXZ(p[0], p[1], 0.3); frames(2)`);
  if (want('wrota')) await sim('03-pole-silowe-gasnie', T.open0 + 0.9, 0, 9000, 0.065);
  if (want('rozsuw')) await sim('04-fala1-wysuw-rozsuw-nosicieli', w1.release - 1.2, 0, 8600, 0.075);
  if (want('start1')) await sim('05-fala1-start', w1.release + 3.5, 0, 10200, 0.055);
  if (want('powrot')) await sim('06-fala1-wraca-jodelki-wysuw', w2.release - 1.5, 0, 9400, 0.065);
  if (want('zewnetrzne')) await sim('07-fala2-ramiona-zewnetrzne', w2.release + 3.5, 0, 10400, 0.055);
  if (want('wewnetrzne')) await sim('08-fala2-ramiona-wewnetrzne', w2.releaseLast - 2, 0, 10600, 0.05);
  if (want('zamykanie')) await sim('09-pole-silowe-wraca', T.closeStart + 0.9, 0, 9600, 0.06);
  if (want('pole')) await shot('09b-pole-silowe-zblizenie', `F.reset(); home(); const p = ${at(-2600, 9050)}; centerXZ(p[0], p[1], 0.3); frames(2)`);
  if (want('przylot')) {
    // pancernik na obrotnicy: przylot, aż wózek stanie w węźle i się obraca
    await shot('10-przylot-obrotnica', `F.reset(); home(); const s = F.park('battleship'); const P2 = dock.S.parking.plan; const ride = P2.phases.find((q) => q.kind === 'ride'); const turn = ride.ride.phases.find((q) => q.kind === 1); dock.step(ride.t0 + turn.t0 + turn.T * 0.55); const p = ${rackAt('PP', -700)}; centerXZ(p[0], p[1], 0.2); frames(2)`);
  }
  // rząd dyżurny: punkt (s, v) łuku → x, z kompleksu przez ramkę doku
  const arcAt = (s, v) => `(() => { const q = dock.R.frame.arcLocal(${s}, ${v}); return dock.R.frame.at(q.x, q.y); })()`;
  const dutySim = (name, t, s, v, k) => shot(name, `home(); F.seek(${t}); const p = ${arcAt(s, v)}; centerXZ(p[0], p[1], ${k}); frames(2)`);
  if (want('dyzur')) await shot('11-dyzur-wneki-skosne', `F.reset(); home(); const p = ${arcAt(3500, 3800)}; centerXZ(p[0], p[1], 0.36); frames(2)`);
  if (want('dyzur-start')) await dutySim('12-dyzur-wyjazd-z-wnek', T.duty ? 3.2 : 3, 2600, 3300, 0.3);
  if (want('dyzur-droga')) await dutySim('13-dyzur-szeregi-na-drodze', 10, 2600, 2900, 0.14);
  if (want('dyzur-pas')) await dutySim('14-dyzur-skret-w-pas-wyjazdu-k7', 17, -200, 4300, 0.12);
} finally {
  const errs = (chrome.logs || []).filter((l) => /error|exception/i.test(l));
  if (errs.length) console.log(errs.slice(0, 10).join('\n'));
  await chrome.close();
}
