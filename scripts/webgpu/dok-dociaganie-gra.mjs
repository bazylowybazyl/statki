// DOCIĄGANIE ZAMKAMI POLA w hali K-7, gra swobodna, w PRAWDZIWEJ grze (prośba użytkownika 2026-12-04: krótszy okręt
// „też ma się dosuwać do słupków paliwowych”; src/game/k7BerthService.js): kadłub krótszy niż Atlas (domyślnie Bellator)
// staje na środku stanowiska C-01 hali 0 Ziemi dziobem ku bramie (jak w kampanii), po postoju zamki pola dociągają go
// do miejsca fabuły przy słupkach (k7BerthShift) i podpina się obsługa. Kadry postoju, dociągania, podpinania,
// podpięcia (zbliżenie); zapis klatka po klatce (stan automatu, poza, prędkość, odległość do celu); potem drugi
// postój i krótki obrót (D) w dociąganiu — ręczne sterowanie zrywa dociąganie (awaryjne odpięcie). Pipeline'y
// synchroniczne po starcie (strona i worker) i błędy — ma być 0.
//
//   node scripts/webgpu/dok-dociaganie-gra.mjs [--query renderWorker=1] [--out .tmp/dok-dociaganie] [--kadlub battleship]
//        [--zoom 0.32] [--noc]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo } from './wspolne.mjs';

const args = parseArgs();
const out = resolve(repo, args.out || '.tmp/dok-dociaganie');
mkdirSync(out, { recursive: true });
const ZOOM = Number(args.zoom || 0.32);
const HULL = String(args.kadlub || 'battleship');
const { server, base } = await startVite(Number(args.port || 5399));
const chrome = await startChrome({ width: 1600, height: 900 });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 120000) => evaluate(cdp, e, t);
const res = { kadlub: HULL, kadry: [] };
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
await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  try { localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '1'); } catch (e) {}
  const R = { pipes: [] };
  const name = (m, o) => ((m && m.name) || (m && m.type) || '?') + ' @ ' + ((o && o.name) || (o && o.type) || '?');
  const hook = setInterval(() => {
    const r = window.Core3D && window.Core3D.renderer;
    const pu = r && r.backend && r.backend.pipelineUtils;
    if (!pu) return;
    clearInterval(hook);
    const render = pu.createRenderPipeline;
    pu.createRenderPipeline = function (ro, promises) {
      if (R.pipes.length < 8192) R.pipes.push({ sync: !promises, nazwa: name(ro && ro.material, ro && ro.object) });
      return render.call(this, ro, promises);
    };
  }, 10);
  window.__pipeRec = R;
})();` });

const KEYS = { d: { key: 'd', code: 'KeyD', windowsVirtualKeyCode: 68 }, w: { key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 } };
const down = (k) => cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...KEYS[k] });
const up = (k) => cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...KEYS[k] });
const pause = (on) => ev(`window.__setGamePaused(${on ? 'true' : 'false'})`);
const setZoom = (z) => ev(`(() => { const c = window.camera; if (!c) return false; c.minZoom = Math.min(c.minZoom, ${z}); c.maxZoom = Math.max(c.maxZoom, ${z}); c.manualZoom = true; c.zoom = c.targetZoom = c.zoomBase = ${z}; return true; })()`);
const state = () => ev(`(() => {
  const e = window.__haloWorld?.entry('earth');
  const r = e?.service?.halls?.[0]?.berths?.find((q) => q.id === 'C-01');
  const p = e?.collider?.registry?.halls?.[0]?.poses?.get('C-01');
  const s = window.ship, T = window.__tgt;
  return {
    stan: r ? ['idle', 'settle', 'dock', 'docked', 'release', 'foreign', 'tow'][r.state] : null, t: r ? +r.t.toFixed(2) : null,
    v: s ? +Math.hypot(s.vel.x, s.vel.y).toFixed(1) : null,
    doCelu: s && T ? +Math.hypot(s.pos.x - T.x, s.pos.y - T.y).toFixed(1) : null,
    poza: p ? Object.fromEntries(['clamp', 'extension', 'seat', 'lock', 'flow', 'fx0', 'fz0', 'fx1', 'fz1', 'cz0', 'cz1'].map((k) => [k, +(+p[k]).toFixed(2)])) : null
  };
})()`);
const shot = async (name) => {
  await screenshotPng(cdp, join(out, `${name}.png`));
  const s = await state();
  res.kadry.push({ name, ...s });
  console.log(name.padEnd(26), JSON.stringify(s));
};
// kadr w chwili stanu automatu: pauza gry (zrzut CDP trwa ~1 s — kadr w stanie, nie po nim), zrzut, wznowienie
const pausedShot = async (st, t, name) => {
  await ev(`(() => { window.__pausedAt = null; window.__pauseAt = { state: '${st}', t: ${t} }; return true; })()`);
  if (!await waitFor(cdp, '!!window.__pausedAt', 40000, 20)) throw new Error(`automat nie doszedł do ${st} ${t}`);
  await sleep(400);
  await shot(name);
  await pause(false);
};

try {
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1${args.query ? '&' + args.query : ''}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  await sleep(1500);
  await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
  await sleep(900);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && !!window.shipDriveState?.calib", 300000, 400)) throw new Error('gra nie ruszyła');
  await sleep(2500);
  res.zmiana = await ev(`(() => { const ok = window.DevScene.setHull('${HULL}'); return { ok: !!ok, w: ship.w, h: ship.h, typ: ship.type }; })()`);
  console.log('kadłub', JSON.stringify(res.zmiana));
  await sleep(1500);
  res.pipesStart = await ev('window.__pipeRec.pipes.length');
  if (args.noc) await ev('(() => { const W = window.__haloWorld; W.daylight = () => 0; return true; })()');
  // Postój na środku C-01 (miejsce Atlasa) dziobem ku bramie (+z hali), cel — miejsce fabuły (k7BerthShift).
  const park = `(async () => {
    const m = await import('/src/game/hallDustInput.js');
    const f = await import('/src/game/k7BerthFit.js');
    const e = window.__haloWorld.entry('earth');
    const owner = e.collider.registry.halls[0];
    const a = m.hallToGameAffine(e.collider.place, owner.frame, {});
    const at = (hx, hz) => ({ x: a.p0x + hx * a.ax + hz * a.bx, y: a.p0y + hx * a.ay + hz * a.by });
    const b = owner.layout.berths.find((q) => q.id === 'C-01');
    const sh = f.k7BerthShift(ship.w) * f.k7BerthShiftDir(b);
    window.__tgt = at(b.x, b.z + sh);
    const p = at(b.x + (window.__parkDx || 0), b.z + (window.__parkDz || 0));
    const heading = Math.atan2(a.by, a.bx) + (window.__parkTurn || 0);
    window.DevScene.teleport(p.x, p.y, heading);
    ship.vel.x = 0; ship.vel.y = 0; ship.angVel = 0;
    window.DevScene.syncCamera();
    return { sh: +sh.toFixed(1), cel: window.__tgt, start: p };
  })()`;
  res.postoj = await ev(park);
  console.log('postój', JSON.stringify(res.postoj));
  // zapis klatka po klatce + pauza w zadanej chwili automatu
  await ev(`(() => {
    const e = window.__haloWorld.entry('earth');
    const names = ['idle', 'settle', 'dock', 'docked', 'release', 'foreign', 'tow'];
    const rec = window.__svcRec = [];
    const t0 = window.__svcT0 = performance.now();
    const log = () => {
      const r = e.service.halls[0].berths.find((q) => q.id === 'C-01');
      const p = e.collider.registry.halls[0].poses.get('C-01');
      const s = window.ship, T = window.__tgt;
      const pa = window.__pauseAt;
      if (pa && names[r.state] === pa.state && r.t >= pa.t) { window.__pauseAt = null; window.__setGamePaused(true); window.__pausedAt = { state: names[r.state], t: r.t }; }
      if (rec.length < 30000) rec.push({ t: +((performance.now() - t0) / 1000).toFixed(3), stan: names[r.state], v: +Math.hypot(s.vel.x, s.vel.y).toFixed(1),
        d: +Math.hypot(s.pos.x - T.x, s.pos.y - T.y).toFixed(2), kat: +s.angle.toFixed(5), clamp: +p.clamp.toFixed(3), ext: +p.extension.toFixed(3) });
      requestAnimationFrame(log);
    };
    requestAnimationFrame(log);
    return true;
  })()`);
  await setZoom(ZOOM);
  await sleep(800);
  await shot('a00-postoj-srodek');
  await pausedShot('tow', 0.4, 'a01-zamki-pola');
  await pausedShot('tow', 4.0, 'a02-dociaganie');
  await pausedShot('dock', 2.4, 'a03-ramiona');
  await pausedShot('docked', 0, 'a04-podpiete');
  await pause(true);
  await setZoom(ZOOM * 2);
  await sleep(1200);
  await shot('a05-podpiete-zblizenie');
  await setZoom(ZOOM);
  await pause(false);
  const rec = await ev('window.__svcRec');
  const first = (f) => rec.find(f) || null;
  const tow0 = first((r) => r.stan === 'tow');
  const dock0 = first((r) => r.stan === 'dock');
  const docked0 = first((r) => r.stan === 'docked');
  res.dociaganie = {
    postojOd: first((r) => r.stan === 'settle')?.t ?? null,
    dociaganieOd: tow0?.t ?? null,
    podpinanieOd: dock0?.t ?? null,
    podpieteOd: docked0?.t ?? null,
    czasDociagania: tow0 && dock0 ? +(dock0.t - tow0.t).toFixed(2) : null,
    vMax: Math.max(0, ...rec.filter((r) => r.stan === 'tow').map((r) => r.v)),
    ramionaWDociaganiu: rec.some((r) => r.stan === 'tow' && r.ext > 0),
    odlegloscKoniec: docked0 ? rec[rec.length - 1].d : null
  };
  console.log('dociąganie', JSON.stringify(res.dociaganie));
  res.kurs = await ev(`(async () => { const e = window.__haloWorld.entry('earth'); const m = await import('/src/game/hallDustInput.js'); const a = m.hallToGameAffine(e.collider.place, e.collider.registry.halls[0].frame, {});
    const want = Math.atan2(a.by, a.bx); const d = Math.atan2(Math.sin(ship.angle - want), Math.cos(ship.angle - want)); return { bladStopnie: +(d * 180 / Math.PI).toFixed(4) }; })()`);
  console.log('kurs', JSON.stringify(res.kurs));
  writeFileSync(join(out, 'zapis.json'), JSON.stringify(rec));

  // Zerwanie: odlot W (awaryjne odpięcie jak dawniej), potem drugi postój 300 j. bliżej słupków i obrót D w dociąganiu.
  await down('w'); await sleep(2500); await up('w');
  await sleep(2500);
  await ev(`(() => { window.__parkDz = 300; window.__parkDx = 80; window.__parkTurn = 0.1; return true; })()`);
  res.postoj2 = await ev(park);
  await ev(`(() => { window.__svcRec.length = 0; window.__svcT0 = performance.now(); return true; })()`);
  if (!await waitFor(cdp, `(() => { const r = window.__haloWorld.entry('earth').service.halls[0].berths.find((q) => q.id === 'C-01'); return r.state === 6 && r.t > 1.5; })()`, 30000, 20)) throw new Error('brak drugiego dociągania');
  await down('d'); await sleep(250); await up('d');
  await sleep(300);
  await shot('b00-zerwane');
  const rec2 = await ev('window.__svcRec');
  const brk = rec2.find((r, i) => i > 0 && rec2[i - 1].stan === 'tow' && r.stan !== 'tow');
  res.zerwanie = { poDociaganiu: brk?.stan ?? null, t: brk?.t ?? null, v: brk?.v ?? null };
  console.log('zerwanie', JSON.stringify(res.zerwanie));
  const pipes = await ev('window.__pipeRec.pipes');
  res.syncStrony = pipes.slice(res.pipesStart).filter((p) => p.sync).map((p) => p.nazwa);
} catch (e) {
  console.error('BŁĄD', e);
  res.wyjatek = String(e && e.stack || e);
} finally {
  res.bledy = logs.errors().slice(0, 20);
  res.syncWorkera = workerLogs.filter((l) => /pipeline sync/.test(l));
  res.bledyWorkera = workerLogs.filter((l) => /\[error\]|\[exception\]/.test(l)).slice(0, 20);
  console.log('pipeline sync strony:', res.syncStrony?.length ?? '?', 'workera:', res.syncWorkera.length, 'błędy workera:', res.bledyWorkera.length, 'błędy strony:', res.bledy.length);
  for (const l of [...(res.syncStrony || []), ...res.syncWorkera, ...res.bledyWorkera, ...res.bledy.map(String)].slice(0, 10)) console.log('  ', String(l).slice(0, 300));
  writeFileSync(join(out, 'wyniki.json'), JSON.stringify(res, null, 2));
  await chrome.close();
  await server.close();
  process.exit(0);
}
