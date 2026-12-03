// Lekka rakieta Osa i błyski / fale w 3D w PRAWDZIWEJ grze (czyszczenie po 2D, 2026-12-03 — kanwa 2D bez CanvasVFX):
// Vite + headless Chrome z GPU (CDP), gra swobodna, salwa Os gracza (`fireWeaponCore`) w pirata przed dziobem, kadry
// w locie i po trafieniu, fala `spawnShockwave` (rekord GLINT), liczniki pipeline'ów synchronicznych strony i workera
// (ma być 0), błędy konsoli. Kamera gry pochylona (domyślna) albo z góry: --query izo=0.
//
//   node scripts/webgpu/osa-gra.mjs [--query renderWorker=1] [--out .tmp/osa-gra/<k>] [--rozmiar 1600x900] [--port 5481]
//        [--limit 60]
//
// Wynik: <out>/lot-<n>.png, <out>/trafienie.png, <out>/fala.png, <out>/raport.json.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/osa-gra/kadr');
const limit = Number(args.limit || 60);
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');

const { server, base } = await startVite(Number(args.port || 5481));
const chrome = await startChrome({ width: W, height: H, takt: true });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 180000) => evaluate(cdp, e, t);
const report = { kadry: {}, bledy: [] };
const workerLogs = [];
let msgId = 900000;
cdp.on((msg) => {
  if (msg.method === 'Target.attachedToTarget') {
    const sessionId = msg.params.sessionId;
    for (const method of ['Runtime.enable', 'Runtime.runIfWaitingForDebugger']) cdp.ws.send(JSON.stringify({ id: ++msgId, method, sessionId }));
  }
  if (msg.sessionId && msg.method === 'Runtime.consoleAPICalled') {
    workerLogs.push(`[${msg.params.type}] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 4000));
  }
  if (msg.sessionId && msg.method === 'Runtime.exceptionThrown') {
    workerLogs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`.slice(0, 4000));
  }
});
await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
const syncWorker = () => workerLogs.filter((l) => l.includes('pipeline sync')).map((l) => l.replace(/^.*pipeline sync #\d+ k=\d+: /, ''));
const syncPage = () => ev(`(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa))()`);

const stan = () => ev(`(() => {
  const osy = (window.bullets || []).filter((b) => b && b.vfxKey === 'osa_micro_missile');
  const fx = window.WeaponFx?.stats ? { pociski: window.WeaponFx.stats.bullets, trafienia: window.WeaponFx.stats.impacts } : null;
  const cel = window.__osaCel;
  return { osy: osy.length, renderedByThree: osy.filter((b) => b.__renderedByThree === true).length,
    bulletRocket: osy.filter((b) => b.bulletRocket === true).length, fx, celHp: cel ? Math.round(cel.hp ?? cel.hull ?? 0) : null,
    tryb: window.RenderWorkerHost ? 'worker' : 'off' };
})()`);

async function shot(name, steps) {
  await ev(`window.__harness.step(${steps}).then(() => true)`);
  await sleep(700);
  const s = await stan();
  await screenshotPng(cdp, join(out, `${name}.png`));
  report.kadry[name] = s;
  console.log(name.padEnd(12), JSON.stringify(s));
}

try {
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4242};\n${INJECT}` });
  const q = ['dev=1', limit > 0 ? `limitKlatek=${limit}` : '', args.query || ''].filter(Boolean).join('&');
  await cdp.send('Page.navigate', { url: `${base}/index.html?${q}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30", 300000, 400)) throw new Error('gra nie ruszyła');
  report.syncStart = { strona: await syncPage(), worker: syncWorker() };
  await ev('window.__harness.hold(true)');
  // cel: fregata piratów 2600 j. przed dziobem, bez walki; kamera nad środkiem toru
  report.cel = await ev(`(() => {
    const s = window.ship, a = s.angle || 0, d = 2600;
    const r = window.spawnCallInShip('frigate_pd', { mode: 'pirate', spawnPos: { x: s.pos.x + Math.cos(a) * d, y: s.pos.y + Math.sin(a) * d }, spawnAngle: a + Math.PI });
    const e = Array.isArray(r) ? r[0] : r;
    if (e) e.combatDisabled = true;
    window.__osaCel = e || null;
    const c = window.camera;
    if (c.mode !== 'rts' && typeof c.enterRtsMode === 'function') c.enterRtsMode();
    c.x = c.targetX = s.pos.x + Math.cos(a) * d * 0.5; c.y = c.targetY = s.pos.y + Math.sin(a) * d * 0.5;
    c.manualZoom = true; c.zoom = c.targetZoom = 0.42;
    window.DevScene?.syncCamera?.();
    return { ok: !!e, typ: e?.type || null };
  })()`);
  await ev('window.__harness.step(90).then(() => true)');
  // cel mógł przylecieć warpem w inne miejsce — z powrotem przed dziób, bez prędkości
  await ev(`(() => {
    const s = window.ship, e = window.__osaCel, a = s.angle || 0, d = 2600;
    if (!e) return false;
    const x = s.pos.x + Math.cos(a) * d, y = s.pos.y + Math.sin(a) * d;
    e.x = x; e.y = y; if (e.pos) { e.pos.x = x; e.pos.y = y; } e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; }
    return true;
  })()`);
  // salwa sześciu Os z burt dziobu (wachlarz ±12°)
  report.salwa = await ev(`(() => {
    const s = window.ship, e = window.__osaCel, a = s.angle || 0;
    let n = 0;
    for (let i = 0; i < 6; i++) {
      const off = (i - 2.5) * 0.08, side = (i % 2 ? 1 : -1) * 90;
      const px = s.pos.x + Math.cos(a) * 500 - Math.sin(a) * side, py = s.pos.y + Math.sin(a) * 500 + Math.cos(a) * side;
      const r = window.fireWeaponCore(s, e, 'osa_micro_missile', { pos: { x: px, y: py }, dir: { x: Math.cos(a + off), y: Math.sin(a + off) } });
      if (r !== null) n++;
    }
    return { wywolania: n, osy: (window.bullets || []).filter((b) => b.vfxKey === 'osa_micro_missile').length };
  })()`);
  console.log('salwa:', JSON.stringify(report.salwa));
  await shot('lot-1', 10);
  await shot('lot-2', 12);
  await shot('trafienie', 30);
  // fala (rekord GLINT, rodzaj 1) — jak teleport dev, na środku kadru
  await ev(`(() => { const c = window.camera; window.spawnShockwave(c.x, c.y, { maxR: 1400, maxLife: 0.6, color: 'rgba(120, 200, 255,' }); return true; })()`);
  await shot('fala', 14);
  await shot('fala-2', 10);
  await ev('window.__harness.step(30).then(() => true)');
  await sleep(800);
  report.syncKoniec = { strona: await syncPage(), worker: syncWorker() };
  console.log('sync start strona', report.syncStart.strona.length, 'worker', report.syncStart.worker.length, '| koniec strona', report.syncKoniec.strona.length, 'worker', report.syncKoniec.worker.length);
  for (const l of [...report.syncKoniec.strona, ...report.syncKoniec.worker]) console.log('   sync:', l);
  report.bledy = logs.errors().filter((l) => !/favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/.test(l)).slice(0, 40);
  report.bledyWorkera = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 20);
  if (report.bledy.length || report.bledyWorkera.length) console.log('BŁĘDY:\n' + [...report.bledy, ...report.bledyWorkera].join('\n'));
} catch (err) {
  report.wyjatek = String(err?.stack || err);
  report.logi = logs.all().slice(-80);
  console.error(err);
  console.log(report.logi.join('\n'));
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(out, 'worker.log'), workerLogs.join('\n'));
  await chrome.close();
  await server.close();
  process.exit(0);
}
