// START KAMPANII W K-7 w prawdziwej grze (prośby użytkownika 2026-12-04: „halę pokażemy ciemną, wszystkie światła
// wyłączone, po czym włączymy wszystko po kolei”, „jak gracz siedzi w Bellatorze, to slot jest dla Atlasa — chwytaki
// doku trzymają powietrze”): lot intro przewinięty, odsłonięcie dachu nad ciemną halą, kadry zapalania po kolei (stan
// `powerT` hali z rejestru), zbliżenia stanowiska C-01 z okrętem gracza (kampania — Atlas) i — z `--kadlub` — z innym kadłubem po ponownym
// zadokowaniu (dopasowanie stanowiska: wlewy fx / fz i zasięg kadłuba cx / cz z pozy), pipeline'y synchroniczne workera
// i błędy (ma być 0).
//
//   node scripts/webgpu/hala-start-gra.mjs [--query renderWorker=1] [--out .tmp/hala-start] [--chwile 0.5,2,3.5,5,6.5,9]
//        [--zoom 0.6] [--kadlub battleship] [--zapis flagship]
// --zapis <kadłub>: zapis wyposażenia z tym aktywnym kadłubem przed startem (kampania i tak sadza gracza w Atlasie —
// boardCampaignStartHull, prośba użytkownika 2026-12-04: „w pierwszej misji gracz leci Atlasem”).
// Zbliżenia (--zoom) kamerą gry ze strony — w trybie off (domyślnym); kadry zapalania w obu trybach.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo } from './wspolne.mjs';

const args = parseArgs();
const out = resolve(repo, args.out || '.tmp/hala-start');
mkdirSync(out, { recursive: true });
const { server, base } = await startVite(Number(args.port || 5398));
const chrome = await startChrome({ width: 1600, height: 900 });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 120000) => evaluate(cdp, e, t);
const res = { kadry: [] };
const workerLogs = [];
let msgId = 900000;
cdp.on((msg) => {
  if (msg.method === 'Target.attachedToTarget') {
    for (const method of ['Runtime.enable', 'Runtime.runIfWaitingForDebugger']) cdp.ws.send(JSON.stringify({ id: ++msgId, method, sessionId: msg.params.sessionId }));
  }
  if (msg.sessionId && msg.method === 'Runtime.consoleAPICalled') workerLogs.push(`[${msg.params.type}] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 600));
  if (msg.sessionId && msg.method === 'Runtime.exceptionThrown') workerLogs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`.slice(0, 600));
});
await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
const zapis = args.zapis ? `localStorage.setItem('loadout', JSON.stringify({ activeHullId: '${args.zapis}', ownedHullIds: ['${args.zapis}', 'atlas'] }));` : '';
await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('sc_story_campaign', '1'); localStorage.setItem('sc_story_tutorial', '1'); ${zapis} } catch (e) {}` });
const pw = () => ev(`(() => { const h = window.__haloWorld?.hall('earth', 0); return h ? h.powerT : 'brak'; })()`);
const shot = async (name) => {
  await screenshotPng(cdp, join(out, `${name}.png`));
  const p = await pw();
  res.kadry.push({ name, powerT: p });
  console.log(name.padEnd(28), 'powerT', p);
};
const camOn = (z, dx) => ev(`(() => { const c = window.camera; if (!c) return false; const a = ship.angle, L = (ship.w || 1600) * 0.3 * ${dx};
  if (c.mode !== 'rts' && c.enterRtsMode) c.enterRtsMode();
  c.x = c.targetX = ship.pos.x + Math.cos(a) * L; c.y = c.targetY = ship.pos.y + Math.sin(a) * L;
  c.manualZoom = true; c.minZoom = Math.min(c.minZoom, ${z}); c.maxZoom = Math.max(c.maxZoom, ${z}); c.zoom = c.targetZoom = ${z}; window.DevScene?.syncCamera?.(); return true; })()`);
const fit = () => ev(`(() => { const h = window.__haloWorld?.hall('earth', 0); const p = h?.poses?.get('C-01'); return p ? Object.fromEntries(['clamp','extension','lock','fx0','fz0','fx1','fz1','cx0','cx1','cz0','cz1'].map((k) => [k, +(+p[k]).toFixed(1)])) : null; })()`);
try {
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1${args.query ? '&' + args.query : ''}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  await sleep(1500);
  await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
  await sleep(900);
  await ev(`(() => { document.querySelector('[data-story-campaign="1"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.flight)', 300000, 200)) throw new Error('brak lotu w tle menu');
  await ev(`(() => { const S = window.StoryGame; S.REVEAL_SEC = 1.0; S.REVEAL_DELAY_SEC = 0.2; const f = window.__menuBackdrop.flight; f.devTime = NaN; f.t = f.duration; return true; })()`);
  if (!await waitFor(cdp, '!!window.StoryGame.reveal', 120000, 50)) throw new Error('brak odsłonięcia');
  res.typ = await ev(`({ kadlub: ship.activeHullId, rama: window.Game?.player?.shipFrame, w: ship.w, h: ship.h, zapis: JSON.parse(localStorage.getItem('loadout') || '{}').activeHullId || null })`);
  console.log('okręt', JSON.stringify(res.typ));
  if (!await waitFor(cdp, '!window.StoryGame.reveal', 30000, 30)) throw new Error('koniec odsłonięcia');
  await sleep(400);
  await shot('0-ciemna');
  const marks = (args.chwile || '0.5,2.0,3.5,5.0,6.5,9').split(',').map(Number);
  for (const m of marks) {
    await waitFor(cdp, `(() => { const h = window.__haloWorld?.hall('earth', 0); return !h || h.powerT !== h.powerT || h.powerT >= ${m}; })()`, 30000, 20);
    await shot(`1-t${String(m).replace('.', '_')}`);
  }
  if (args.zoom) {
    const Z = Number(args.zoom);
    await camOn(Z, 0); await sleep(1500); await shot('2-gracz');
    await camOn(Z * 1.7, 1); await sleep(1500); await shot('3-gracz-dziob');
    await camOn(Z * 1.7, -1); await sleep(1500); await shot('3b-gracz-rufa');
    res.fitGracz = await fit();
    console.log('dopasowanie okrętu gracza', JSON.stringify(res.fitGracz));
    if (args.kadlub) {
      res.zmiana = await ev(`(() => { const ok = window.DevScene.setHull('${args.kadlub}'); window.StoryGame._dockPlace('C-01'); window.StoryGame._applyHallState?.(true); return { ok: !!ok, w: ship.w, h: ship.h, typ: ship.type }; })()`);
      console.log('kadłub', JSON.stringify(res.zmiana));
      await sleep(2500);
      await camOn(Z * 1.6, 0); await sleep(1500); await shot('4-inny');
      await camOn(Z * 2.4, 0.6); await sleep(1500); await shot('5-inny-dziob');
      res.fitInny = await fit();
      console.log('dopasowanie', JSON.stringify(res.fitInny));
    }
  }
} catch (e) {
  console.error('BŁĄD', e);
  res.wyjatek = String(e && e.stack || e);
} finally {
  res.bledy = logs.errors().slice(0, 20);
  res.syncWorkera = workerLogs.filter((l) => /pipeline sync/.test(l));
  res.bledyWorkera = workerLogs.filter((l) => /\[error\]|\[exception\]/.test(l)).slice(0, 20);
  console.log('pipeline sync workera:', res.syncWorkera.length, 'błędy workera:', res.bledyWorkera.length, 'błędy strony:', res.bledy.length);
  for (const l of [...res.syncWorkera, ...res.bledyWorkera].slice(0, 8)) console.log('  ', l.slice(0, 300));
  writeFileSync(join(out, 'wyniki.json'), JSON.stringify(res, null, 2));
  await chrome.close();
  await server.close();
  process.exit(0);
}
