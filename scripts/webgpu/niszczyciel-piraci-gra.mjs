// Niszczyciel piratów „Reaver” w PRAWDZIWEJ grze (2026-12-03 — model z Blendera `niszczyciel-piraci`, rama `pirate_destroyer`,
// src/3d/ships3d/ships/shipGlb.js): Vite + headless Chrome z GPU (CDP), gra swobodna, piracki niszczyciel z wezwania obok
// gracza, zrzuty na zatrzymanej klatce: cały okręt, dziób, śródokręcie, rufa, zwykły zoom, z daleka; liczniki pipeline'ów
// SYNCHRONICZNYCH (ma być 0), błędy konsoli.
//
//   node scripts/webgpu/niszczyciel-piraci-gra.mjs [--query renderWorker=1] [--query izo=0] [--out .tmp/niszczyciel-piraci-gra/zrzuty]
//        [--rozmiar 1600x900] [--port 5469] [--czekaj 1500] [--kurs 0] [--wieze S|M|L] [--lod 0|1|2]
//
// --wieze — próba: wymuszona klasa skali wież 3D (`npc.weaponTier`; bez przełącznika — klasa kadłuba, M, jak w grze).
// Domyślnie tryb narzędzi (off — render na wątku strony); tryb gracza: --query renderWorker=1. --kurs — kąt okrętu [°].
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/niszczyciel-piraci-gra/zrzuty');
const waitMs = Number(args.czekaj || 1500);
const kurs = Number(args.kurs || 0) * Math.PI / 180;
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');

const { server, base } = await startVite(Number(args.port || 5469));
const chrome = await startChrome({ width: W, height: H });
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

// Kamera RTS w punkcie okrętu przesuniętym o `dx` j. wzdłuż jego osi.
const cam = (dx, z) => ev(`(() => {
  const e = window.__mega;
  const c = window.camera;
  if (c.mode !== 'rts' && typeof c.enterRtsMode === 'function') c.enterRtsMode();
  c.x = c.targetX = e.x + Math.cos(e.angle) * ${dx}; c.y = c.targetY = e.y + Math.sin(e.angle) * ${dx};
  c.manualZoom = true; c.zoom = c.targetZoom = ${z};
  window.DevScene?.syncCamera?.();
  return true;
})()`);

// Tryb workera: obraz kroku jest na stronie dopiero, gdy worker odda bitmapę tej strony — bez czekania zrzut łapie
// starą klatkę (przy zajętym GPU worker kończy przygotowanie sceny długo po starcie gry: czarny albo zamrożony kadr).
const WORKER_GOTOWY = '!window.RenderWorkerHost || window.RenderWorkerHost.ring.lastComposed >= window.RenderWorkerHost.lastPostedK - (window.RenderWorkerHost.pacing ? window.RenderWorkerHost.pacer.age : 0)';
async function krok(n) {
  await ev(`window.__harness.step(${n}).then(() => true)`);
  await waitFor(cdp, WORKER_GOTOWY, 60000, 100);
}

async function shot(name) {
  await krok(4);
  await sleep(waitMs);
  await krok(2);
  const stan = await ev(`(async () => {
    if (window.RenderWorkerHost) return { tryb: 'worker' };
    const m = await import('/src/3d/ships3d/shipModels3DGame.js');
    return { tryb: 'off', modele: m.shipModels3DStats(), zoom: +(window.camera.zoom || 0).toFixed(3) };
  })()`);
  await screenshotPng(cdp, join(out, `${name}.png`));
  report.kadry[name] = stan;
  console.log(name.padEnd(10), JSON.stringify(stan));
}

try {
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4242};\n${INJECT}` });
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1${args.query ? `&${args.query}` : ''}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30", 300000, 400)) throw new Error('gra nie ruszyła');
  report.tryb = await ev('window.RenderWorkerHost ? "worker" : "off"');
  report.syncStart = { strona: await syncPage(), worker: syncWorker() };
  // Reaver jak w grze: piracki niszczyciel z wezwania (rama `pirate_destroyer`, uzbrojenie frakcji), bez walki.
  report.spawn = await ev(`(() => {
    const s = window.ship;
    const r = window.spawnCallInShip('destroyer', { mode: 'pirate', spawnPos: { x: s.pos.x + 300, y: s.pos.y - 900 }, spawnAngle: ${kurs} });
    const npc = Array.isArray(r) ? r[0] : r;
    if (!npc) return { blad: 'spawnCallInShip' };
    npc.combatDisabled = true;
    if (${JSON.stringify(args.wieze || '')}) npc.weaponTier = ${JSON.stringify(args.wieze || '')};
    window.__mega = npc;
    return { id: npc.id, x: npc.x, y: npc.y, rama: npc.shipFrame, pirat: npc.isPirate };
  })()`);
  console.log('spawn:', JSON.stringify(report.spawn));
  // Kadłub na belkach buduje się w krokach gry; model z pliku — po wczytaniu GLB.
  for (let i = 0; i < 40; i++) {
    await ev('window.__harness.step(10).then(() => true)');
    if (await ev('!!(window.__mega && window.__mega.beamHull)')) break;
    await sleep(250);
  }
  await cam(0, 2.0);
  await krok(30);
  await sleep(2500);
  await krok(10);
  report.kadlub = await ev(`(() => { const e = window.__mega; const h = e.beamHull; return {
    belki: !!h, wezly: h?.body?.nodeCount ?? h?.body?.n ?? null, w: e.w, h: e.h, rama: e.shipFrame, typ: e.type,
    mostki: e.bridgeState?.bridges?.map((b) => ({ x: b.def?.x, y: b.def?.y, poziom: b.def?.level, komorki: b.total })) ?? null,
    rdzenie: (e.reactorCores || []).map((c) => ({ komorki: c.cellX?.length, stan: c.state })),
    zbiornik: e.fuelTank ? { komorki: e.fuelTank.cellX?.length } : null,
    model: e.__model3DIdResolved ?? null, hp: e.hp
  }; })()`);
  console.log('kadłub:', JSON.stringify(report.kadlub));
  // wezwanie przylatuje — po przylocie okręt na miejsce, bez prędkości
  await ev(`(() => { const e = window.__mega, s = window.ship; const x = s.pos.x + 300, y = s.pos.y - 900;
    e.x = x; e.y = y; if (e.pos) { e.pos.x = x; e.pos.y = y; } e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; }
    e.angle = ${kurs}; e.desiredAngle = ${kurs}; e.angVel = 0; e.angularVelocity = 0; return true; })()`);
  await ev('window.__harness.hold && window.__harness.hold(true)');
  // --lod 0|1|2: wymuszony poziom szczegółów modeli (tylko tryb narzędzi — w trybie gracza moduł modeli żyje w workerze)
  if (args.lod != null && args.lod !== '') {
    report.lod = await ev(`(async () => { if (window.RenderWorkerHost) return 'worker — bez wymuszenia';
      const m = await import('/src/3d/ships3d/shipModels3DGame.js'); return m.setShipGlbLodMode(${Number(args.lod)}); })()`);
    console.log('wymuszony LOD:', report.lod);
  }
  await krok(20);
  await cam(0, 2.6); await shot('caly');
  await cam(105, 3.2); await shot('dziob');
  await cam(0, 3.2); await shot('srodek');
  await cam(-110, 3.2); await shot('rufa');
  await cam(0, 1.0); await shot('zwykly-zoom');
  await cam(0, 0.4); await shot('daleko');
  report.syncKoniec = { strona: await syncPage(), worker: syncWorker() };
  console.log('sync start strona', report.syncStart.strona.length, 'worker', report.syncStart.worker.length, '| koniec strona', report.syncKoniec.strona.length, 'worker', report.syncKoniec.worker.length);
  for (const l of [...report.syncKoniec.strona, ...report.syncKoniec.worker]) console.log('   sync:', l);
  report.bledy = logs.errors().filter((l) => !/favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/.test(l)).slice(0, 40);
  report.bledyWorkera = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 20);
  report.statkiGlb = [...logs.all(), ...workerLogs].filter((l) => /statki GLB|ships3D/.test(l)).slice(0, 20);
  if (report.bledy.length || report.bledyWorkera.length) console.log('BŁĘDY:\n' + [...report.bledy, ...report.bledyWorkera].join('\n'));
} catch (err) {
  report.wyjatek = String(err?.stack || err);
  report.logi = logs.all().slice(-80);
  console.log('WYJĄTEK', report.wyjatek);
  console.log(report.logi.join('\n'));
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(out, 'worker.log'), workerLogs.join('\n'));
  await chrome.close();
  await server.close();
  process.exit(0);
}
