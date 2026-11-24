// UKŁADY GWIEZDNE W PRAWDZIWEJ GRZE (2026-11-24, reguła `uklady-gwiezdne`): start gry swobodnej w układach z sektora
// mapy gwiezdnej (`?uklad=<id>` — gwiazda z wpisu, planety z generatora planet, pasy z wpisu) i w Układzie Słonecznym.
// Na układ: świeża przeglądarka i serwer Vite → „Nowa gra” (bez kampanii) → klatki → kontrola (układ strony, planety
// i ich opis generatora, stacje, ruch v2 wyłączony poza Słońcem, miejsce startu w rogu świata, kurs na gwiazdę) →
// zrzuty (start, gwiazda, planety z bliska, mapa CIC układu) → błędy konsoli strony i workera, pipeline'y
// SYNCHRONICZNE workera (dziennik `[render.worker] pipeline sync`) i strony — ma być 0.
// Opcja `--zapis 1`: w pierwszym układzie proceduralnym zapis gracza → przeładowanie strony BEZ `?uklad=` → strona
// buduje układ z zapisu → „Wczytaj” → Atlas w zapisanym miejscu.
//
//   node scripts/webgpu/uklady-gra.mjs [--uklady sol,alfa-centauri,hf-0042] [--query renderWorker=1] [--zapis 1]
//        [--tag nazwa] [--out .tmp/uklady] [--port 5481] [--tylko start,gwiazda,planety,cic]
//
// Domyślnie tryb gracza (render w workerze — `renderWorker=1`); `--query renderWorker=0` — tryb `off` (Core3D strony).
// Wynik: <out>/<tag>/wynik.json, zrzuty <out>/<tag>/<układ>__<kadr>.png, dzienniki workera <układ>.worker.log.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';

const args = parseArgs();
const systems = String(args.uklady || 'sol,alfa-centauri,hf-0042').split(',').map((s) => s.trim()).filter(Boolean);
const query = args.query ? `&${args.query}` : '&renderWorker=1';
const tag = String(args.tag || 'uklady');
const out = resolve(repo, args.out || '.tmp/uklady', tag);
const only = args.tylko ? new Set(String(args.tylko).split(',')) : null;
const want = (k) => !only || only.has(k);
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
const IGNORE = /favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/;
const results = [];
let failed = false;

async function openPage(port) {
  const { server, base } = await startVite(port);
  const chrome = await startChrome({ width: 1600, height: 900 });
  const logs = await attachLogs(chrome);
  const { cdp } = chrome;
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
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4243};\n${INJECT}` });
  return { server, base, chrome, cdp, logs, workerLogs };
}

const READY = '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene && window.PlayerSave)';
const MENU = 'document.readyState === "complete" && (!window.__menuBackdrop || !!window.__menuBackdrop.ready || !!window.RenderWorkerHost)';
const RUNNING = "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30";

async function newGame(cdp, ev) {
  await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
  await sleep(700);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, RUNNING, 300000, 400)) throw new Error('gra nie ruszyła');
}

const STATE = `(() => {
  const S = window.SUN, s = window.ship, P = window.planets || [];
  const dx = S.x - s.pos.x, dy = S.y - s.pos.y;
  const toSun = Math.atan2(dy, dx);
  const dAng = Math.atan2(Math.sin(s.angle - toSun), Math.cos(s.angle - toSun));
  return {
    uklad: window.CURRENT_SYSTEM_ID, reczny: window.SYSTEM_HANDMADE, swiat: window.WORLD ? [window.WORLD.w, window.WORLD.h] : null,
    slonce: { x: Math.round(S.x), y: Math.round(S.y), r: S.r, label: S.label, color: S.color },
    statek: { x: Math.round(s.pos.x), y: Math.round(s.pos.y), angle: +s.angle.toFixed(4), odGwiazdy: Math.round(Math.hypot(dx, dy)), kursNaGwiazde: +dAng.toFixed(4) },
    planety: P.map((p) => ({ id: p.id, name: p.name, r: Math.round(p.r), orbitAU: p.orbitAU, gen: p.gen || null, x: Math.round(p.x), y: Math.round(p.y) })),
    stacje: (window.stations || []).length, maleCiala: (window.smallBodies || []).length,
    ruchV2: !!window.TrafficV2, komety: (window.cometLandmarks || []).length,
    pas: window.ASTEROID_BELT ? { inner: Math.round(window.ASTEROID_BELT.inner), outer: Math.round(window.ASTEROID_BELT.outer) } : null,
    polePasa: window.__beltWorld?.field?.regions?.map((r) => r.beltId) || null,
    fabula: !!(window.StoryGame && window.StoryGame.active)
  };
})()`;

for (const [i, sys] of systems.entries()) {
  const r = { uklad: sys, zrzuty: [] };
  const t0 = Date.now();
  const page = await openPage(Number(args.port || 5481) + i);
  const { cdp, logs, workerLogs } = page;
  const ev = (e, t = 600000) => evaluate(cdp, e, t);
  const shot = async (name) => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const f = join(out, `${sys}__${name}.png`);
    writeFileSync(f, Buffer.from(data, 'base64'));
    r.zrzuty.push(f);
  };
  const syncWorker = () => workerLogs.filter((l) => l.includes('pipeline sync')).map((l) => l.replace(/^.*pipeline sync #\d+ k=\d+: /, ''));
  const syncPage = () => ev(`(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa))()`);
  try {
    await cdp.send('Page.navigate', { url: `${page.base}/index.html?dev=1&uklad=${encodeURIComponent(sys)}${query}` });
    if (!await waitFor(cdp, READY, 240000, 400)) throw new Error('gra nie wstała');
    await waitFor(cdp, MENU, 240000, 500);
    await newGame(cdp, ev);
    r.tryb = await ev('window.RenderWorkerHost ? "worker" : "off"');
    await ev('(() => { window.setFogOfWar?.(false); return true; })()');
    // planety generatora: wypiek w workerze (dziennik) albo na stronie (genPlanetsState) — czekamy na koniec
    const genDone = () => workerLogs.some((l) => l.includes('[planety generatora]')) || logs.all().some((l) => l.includes('[planety generatora]'));
    const hasGen = await ev('(window.planets || []).some((p) => p.gen)');
    if (hasGen) for (let k = 0; k < 120 && !genDone(); k++) await sleep(500);
    r.wypiek = [...workerLogs, ...logs.all()].filter((l) => l.includes('[planety generatora]')).slice(0, 4);
    r.stan = await ev(STATE);
    r.syncWorkerStart = syncWorker();
    r.syncStronaStart = await syncPage();
    await ev('window.__harness.frames(6)');
    if (want('start')) { await ev('window.__harness.frames(20)'); await shot('start'); }
    await ev('window.__harness.hold(true)');
    await ev(`(() => { Object.defineProperty(window.camera, 'minZoom', { get: () => 0.00002, set: () => {}, configurable: true });
      window.camera.maxZoom = 8; return true; })()`);
    const view = async (name, expr) => {
      const info = await ev(expr);
      await ev('window.__harness.frames(14)');
      await waitFor(cdp, 'window.__harness.scene.uploadsIdle()', 60000, 250);
      await ev('window.__harness.frames(8)');
      await shot(name);
      return info;
    };
    if (want('gwiazda')) {
      r.gwiazda = await view('gwiazda', `(() => { const S = window.SUN; window.__harness.scene.hideHud(true);
        window.__harness.scene.cam(S.x, S.y, 420 / (1.7 * S.r)); return { r: S.r }; })()`);
      r.brzeg = await view('gwiazda-brzeg', `(() => { const S = window.SUN; window.__harness.scene.hideHud(true);
        window.__harness.scene.cam(S.x + S.r + 6000, S.y, 0.04); return { zoom: 0.04 }; })()`);
    }
    if (want('planety')) {
      // do trzech planet: każdy rodzaj raz, najpierw olbrzym (pierścienie), potem planety z powierzchnią
      const picks = await ev(`(() => {
        const P = (window.planets || []).filter((p) => p && p.gen);
        const seen = new Set(); const out = [];
        const order = [...P.filter((p) => p.gen.type === 'gas' || p.gen.type === 'ice_giant'), ...P.filter((p) => p.gen.type !== 'gas' && p.gen.type !== 'ice_giant')];
        for (const p of order) { if (seen.has(p.gen.type)) continue; seen.add(p.gen.type); out.push(p.id); if (out.length >= 3) break; }
        if (!out.length) for (const p of (window.planets || []).slice(2, 5)) out.push(p.id);
        return out;
      })()`);
      r.planetyZrzuty = [];
      for (const id of picks) {
        const info = await view(`planeta-${id}`, `(() => {
          const p = (window.planets || []).find((q) => q.id === ${JSON.stringify(id)});
          window.__harness.scene.hideHud(true);
          // planeta tła: kula r · 4,5 na z = −50 000 (perspektywa) — kadr dobrany tak, by tarcza wypełniła ~⅓ ekranu
          const zoom = 160 / Math.max(500, p.r * 4.5);
          window.DevScene.teleport(p.x + p.r * 10, p.y, Math.PI);
          window.__harness.scene.cam(p.x, p.y, zoom);
          return { id: p.id, gen: p.gen, r: Math.round(p.r), zoom: +zoom.toFixed(5) };
        })()`);
        r.planetyZrzuty.push(info);
      }
    }
    if (want('cic')) {
      r.cic = await view('cic', `(() => {
        const s = window.ship, S = window.SUN, C = window.CICDisplay; if (!C) return null;
        let m = 1e5; for (const p of window.planets || []) if (p && p.orbitRadius > m) m = p.orbitRadius;
        const z = Math.min(innerWidth, innerHeight) * 0.42 / (m * 1.2);
        C.open(); C.setView({ zoom: z, panX: S.x - s.pos.x, panY: S.y - s.pos.y });
        return { zoom: +z.toExponential(3) };
      })()`);
      await ev('(() => { window.CICDisplay?.close(); return true; })()');
    }
    await ev('window.__harness.step(120).then(() => true)');
    await sleep(1200);
    r.syncWorker = syncWorker();
    r.syncStrona = await syncPage();
    r.warmupCiezkie = await ev('(window.Core3D?.warmup?.stats?.ciezkie || []).slice(0, 6)');

    // ZAPIS: pierwszy układ proceduralny — zapis, przeładowanie bez ?uklad=, „Wczytaj”
    if (args.zapis && sys !== 'sol' && !results.some((x) => x.zapis)) {
      await ev('window.__harness.hold(false)');
      const before = await ev(`(() => { const s = window.ship; s.pos.x += 3000; s.pos.y += 2000; s.vel.x = 0; s.vel.y = 0; s.angle = 0.7;
        window.PlayerSave.set({ credits: 4321 }); return window.PlayerSave.player(); })()`);
      await ev('window.__harness.frames(20)');
      const saved = await ev('(() => { window.PlayerSave.write(); const g = JSON.parse(localStorage.getItem("game")); return { systemId: g.systemId, x: g.player.x, y: g.player.y, credits: g.player.credits }; })()');
      workerLogs.length = 0;
      await cdp.send('Page.navigate', { url: `${page.base}/index.html?dev=1${query}` });
      if (!await waitFor(cdp, READY, 240000, 400)) throw new Error('po przeładowaniu gra nie wstała');
      await waitFor(cdp, MENU, 240000, 500);
      const afterReload = await ev('(() => ({ uklad: window.CURRENT_SYSTEM_ID, wczytaj: !document.getElementById("btn-load-game").disabled }))()');
      await ev('(() => { document.getElementById("btn-load-game").click(); return true; })()');
      if (!await waitFor(cdp, RUNNING, 300000, 400)) throw new Error('wczytanie nie ruszyło');
      await ev('window.__harness.frames(10)');
      const loaded = await ev('window.PlayerSave.player()');
      r.zapis = {
        zapisano: saved, poPrzeladowaniu: afterReload, wczytano: { x: Math.round(loaded.x), y: Math.round(loaded.y), credits: loaded.credits, uklad: await ev('window.CURRENT_SYSTEM_ID') },
        ok: saved.systemId === sys && afterReload.uklad === sys && afterReload.wczytaj && Math.abs(loaded.x - saved.x) < 50 && Math.abs(loaded.y - saved.y) < 50 && loaded.credits === 4321
      };
      void before;
      // kadr po wczytaniu: kurtyna ładowania zjechała, kadłub z obrazem (wypiek skóry w tle)
      for (let k = 0; k < 40 && !(await ev('window.__harness.scene.hullsReady ? window.__harness.scene.hullsReady() : true')); k++) await ev('window.__harness.frames(4)');
      await ev('window.__harness.frames(90)');
      await waitFor(cdp, 'window.__harness.scene.uploadsIdle()', 60000, 250);
      await shot('po-wczytaniu');
      if (!r.zapis.ok) failed = true;
    }
  } catch (e) {
    r.blad = String(e?.stack || e);
    failed = true;
  } finally {
    r.s = Math.round((Date.now() - t0) / 1000);
    r.bledyStrony = page.logs.errors().filter((l) => !IGNORE.test(l)).slice(0, 12);
    r.bledyWorkera = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 12);
    if (r.bledyStrony.length || r.bledyWorkera.length || (r.syncWorker || []).length || (r.syncStrona || []).length) failed = true;
    writeFileSync(join(out, `${sys}.worker.log`), workerLogs.join('\n'));
    writeFileSync(join(out, `${sys}.strona.log`), page.logs.all().join('\n'));
    results.push(r);
    const st = r.stan || {};
    console.log(`${sys} (${r.tryb || '?'}, ${r.s} s): układ ${st.uklad}, planet ${st.planety?.length ?? '-'} (gen ${st.planety?.filter((p) => p.gen).length ?? '-'}),`
      + ` stacji ${st.stacje ?? '-'}, ruch v2 ${st.ruchV2}, pas ${st.pas ? 'tak' : 'nie'}; statek od gwiazdy ${st.statek?.odGwiazdy}, kurs Δ ${st.statek?.kursNaGwiazde}`
      + ` | sync worker ${r.syncWorker?.length ?? '-'} strona ${r.syncStrona?.length ?? '-'} | błędy ${r.bledyStrony.length + r.bledyWorkera.length}`
      + (r.zapis ? ` | zapis ${r.zapis.ok ? 'OK' : 'ŹLE'}` : '') + (r.blad ? ` | BŁĄD ${r.blad.slice(0, 300)}` : ''));
    for (const l of r.wypiek || []) console.log('   ', l.slice(0, 200));
    for (const l of [...r.bledyStrony, ...r.bledyWorkera].slice(0, 6)) console.log('   !', l.slice(0, 300));
    for (const l of (r.syncWorker || []).slice(0, 6)) console.log('   sync:', l.slice(0, 200));
    writeFileSync(join(out, 'wynik.json'), JSON.stringify(results, null, 1));
    await page.chrome.close();
    await page.server.close();
  }
}
console.log(`${failed ? 'SĄ PROBLEMY' : 'OK'} — ${join(out, 'wynik.json')}`);
process.exit(failed ? 1 : 0);
