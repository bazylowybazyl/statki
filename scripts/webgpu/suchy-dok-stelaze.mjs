// Kadry podglądu stelaży suchego doku floty (`dema/suchy-dok-stelaze.html`, propozycja 2026-11-22): plan doku,
// parkowanie (pancernik na obrotnicy, Atlas), pole siłowe gaśnie, wyrzut stelaży w kilku chwilach. Headless Chrome przez
// CDP; strona z serwera Vite (domyślnie użytkownika, 5173). Podgląd to Canvas 2D — bez GPU i bez pomiarów.
//   node scripts/webgpu/suchy-dok-stelaze.mjs [--url http://localhost:5173] [--out .tmp/suchy-dok/kadry] [--w 2400 --h 1500]
//     [--tylko plan,plan-panel,obrotnica,nosiciel,atlas,wrota,trasy,wyrzut] [--wyrzut 4,10,15,19,24,30]
import { startChrome, evaluate, sleep, waitFor, screenshotPng, parseArgs } from './wspolne.mjs';

const args = parseArgs();
const base = (args.url || 'http://localhost:5173').replace(/\/$/, '');
const out = args.out || '.tmp/suchy-dok/kadry';
const W = Number(args.w || 2400);
const H = Number(args.h || 1500);
const only = (args.tylko || '').split(',').filter(Boolean);
const want = (n) => !only.length || only.includes(n);

const chrome = await startChrome({ width: W, height: H, takt: true, webgpu: false });
const { cdp } = chrome;
const shot = async (name, js, { panel = false, kadr = 'all', trasy = true } = {}) => {
  await evaluate(cdp, `(() => { document.body.classList.toggle('shot', ${!panel}); const A = window.__stelaze; A.state.paused = true; A.state.paths = ${trasy}; A.fit('${kadr}'); ${js}; return 1; })()`);
  await sleep(300);
  console.log(await screenshotPng(cdp, `${out}/${name}.png`));
};
try {
  await cdp.send('Page.navigate', { url: `${base}/dema/suchy-dok-stelaze.html` });
  if (!(await waitFor(cdp, '!!window.__stelaze', 30000))) throw new Error('podgląd nie wstał');
  await sleep(1500);
  // fazy przylotu (z planu strony): pancernik, nosiciel, Atlas
  const ph = JSON.parse(await evaluate(cdp, `(() => { const A = window.__stelaze; const f = (k) => { A.reset(); A.seekPark(k, 0); return A.state.parking.plan.phases.map((p) => ({ k: p.kind, t0: p.t0, T: p.T, turn: p.ride ? (p.ride.phases.find((q) => q.kind === 1) || null) : null })); }; const r = { P: f('battleship'), N: f('carrier'), Q: f('atlas'), t: A.times }; A.reset(); return JSON.stringify(r); })()`));
  const t = ph.t;
  if (want('plan')) await shot('1-plan-dok', 'A.reset()', { kadr: 'dock' });
  if (want('plan-panel')) await shot('1b-plan-caly', 'A.reset()', { panel: true });
  if (want('obrotnica')) {
    const ride = ph.P.find((p) => p.k === 'ride');
    const turn = ride.turn;
    await shot('2-parkowanie-obrotnica', `A.reset(); A.seekPark('battleship', ${ride.t0 + (turn ? turn.t0 + turn.T * 0.5 : ride.T * 0.6)})`, { kadr: 'dock' });
  }
  if (want('nosiciel')) {
    const st = ph.N.find((p) => p.k === 'strafe');
    await shot('3-parkowanie-nosiciel-bokiem', `A.reset(); A.seekPark('carrier', ${st.t0 + st.T * 0.6})`, { kadr: 'dock' });
  }
  if (want('atlas')) {
    const ride = ph.Q.find((p) => p.k === 'ride');
    await shot('4-atlas-do-domu', `A.reset(); A.seekPark('atlas', ${ride.t0 - 4})`, { kadr: 'dock' });
  }
  if (want('wrota')) await shot('5-pole-silowe-gasnie', `A.reset(); A.seekAlarm(${t.open0 + 0.9})`, { trasy: false });
  if (want('trasy')) await shot('6-trasy-wyrzutu', `A.reset(); A.seekAlarm(${t.launch0 - 0.3})`);
  if (want('wyrzut')) {
    for (const tau of (args.wyrzut || '4,10,15,19,24,30').split(',').map(Number)) {
      await shot(`7-wyrzut-${String(tau).padStart(2, '0')}s`, `A.reset(); A.seekAlarm(${t.launch0 + tau})`, { trasy: false });
    }
  }
} finally {
  const errs = (chrome.logs || []).filter((l) => /error|exception/i.test(l));
  if (errs.length) console.log(errs.slice(0, 10).join('\n'));
  await chrome.close();
}
