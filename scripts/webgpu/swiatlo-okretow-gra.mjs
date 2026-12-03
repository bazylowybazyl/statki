// Światło okrętów 3D — warianty na JEDNEJ zatrzymanej klatce gry (audyt 2026-12-03, src/3d/ships3d/shipLight3D.tsl.js):
// gra wczytuje się raz (tryb gracza — render w workerze; wygląd ustawia kod w workerze: RenderWorkerHost.dev), flota TN obok gracza, a każdy kadr idzie
// w każdym wariancie wyglądu (setShipModels3DLook: key, fill, spec, amb, self, grid, gridSun, gridGain, umbra, elev, aoDir,
// lamp, beams; tonemap: aces | agx). Wariant = różnice wobec DAWNEGO wyglądu gry (GRA); domyślne warianty: `przed` —
// wariant D z wypełnieniem w cieniu planety (stan sprzed „cień planety = czerń”), `czern` — czerń bez świateł siatki,
// `nowy` — wygląd domyślny (czerń + własne lampy i światła efektów w cieniu).
//
//   node scripts/webgpu/swiatlo-okretow-gra.mjs [--out .tmp/swiatlo/strojenie] [--rozmiar 1600x900] [--query "izo=0"]
//        [--kadry tnPancernik@2,gracz@1] [--warianty '<JSON {nazwa: {…look, ton}}>'] [--port 5465]
//        [--gleboko 1]   gracz w głębi przestrzeni, w słońcu (bez flagi: start przy Ziemi, w cieniu planety)
//
// Wynik: <out>/<kadr>__<wariant>.png, <out>/raport.json: stan wyglądu, światła modeli i siatki w każdym wariancie,
// różnice pikseli między wariantami kadru (`roznice`: w słońcu `przed` ↔ `nowy` ma być 0), pipeline'y synchroniczne
// strony i workera na koniec — ma być 0.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';
import { readPng } from './png.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/swiatlo/strojenie');
const kadry = String(args.kadry || 'tnPancernik@2,gracz@1').split(',').filter(Boolean);
// niebo odbić tylko z adresu (--query statkiNiebo=1) — w biegu się nie przełącza
const GRA = { key: 1, fill: 1, spec: 1, amb: 1, self: 0, grid: 0, gridSun: 0, gridGain: 1, umbra: 1, elev: 0, aoDir: 0, lamp: 1, beams: 1, ton: 'aces' };
// wariant D audytu (SHIP_LIGHT_LOOKS.cycles bez czerni i świateł siatki)
const D = { key: 1.5, fill: 0.45, spec: 1.5, amb: 0.45, self: 1, elev: 0.61, aoDir: 0.6 };
const warianty = args.warianty ? JSON.parse(args.warianty) : {
  przed: { ...D },
  czern: { ...D, umbra: 0 },
  nowy: { ...D, umbra: 0, grid: 1 }
};
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');

const { server, base } = await startVite(Number(args.port || 5465));
const chrome = await startChrome({ width: W, height: H });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 180000) => evaluate(cdp, e, t);
const report = { warianty: {}, kadry: [], swiatla: {}, roznice: {}, bledy: [] };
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

const cam = (who, z, dx = 0, dy = 0) => ev(`(() => {
  const pick = ${JSON.stringify(who)};
  const list = window.__statki3d || {};
  const e = pick === 'gracz' ? window.ship : (list[pick] || window.ship);
  const a = e.angle || 0, ca = Math.cos(a), sa = Math.sin(a);
  const x = (e.pos ? e.pos.x : e.x) + ca * ${dx} - sa * ${dy}, y = (e.pos ? e.pos.y : e.y) + sa * ${dx} + ca * ${dy};
  const c = window.camera;
  if (c.mode !== 'rts' && typeof c.enterRtsMode === 'function') c.enterRtsMode();
  c.x = c.targetX = x; c.y = c.targetY = y; c.manualZoom = true; c.zoom = c.targetZoom = ${z};
  window.DevScene?.syncCamera?.();
  return true;
})()`);

// Wygląd w obu trybach: strona (off) — moduł strony; worker renderu — moduł workera (`st.mods.models` przez
// RenderWorkerHost.dev eval; własny import w workerze dałby DRUGI egzemplarz modułu, bez wpływu na obraz).
const look = (v) => {
  const val = JSON.stringify({ ...GRA, ...v });
  const wk = `const v = ${val}; st.mods.models.setShipModels3DLook(v); Core3D.setToneMapping?.({ mode: v.ton });`;
  return ev(`(async () => {
    if (window.RenderWorkerHost) { window.RenderWorkerHost.dev({ eval: ${JSON.stringify(wk)} }); return { worker: true }; }
    const m = await import('/src/3d/ships3d/shipModels3DGame.js'); const v = ${val};
    const r = m.setShipModels3DLook(v); window.Core3D.setToneMapping?.({ mode: v.ton }); return r;
  })()`);
};

try {
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4242};\n${INJECT}` });
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1&renderWorker=1${args.query ? `&${args.query}` : ''}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  // start gry z menu (pojedynczy gracz) i pierwsze klatki pętli
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30", 300000, 400)) throw new Error('gra nie ruszyła');
  await ev('window.__harness.step(90).then(() => true)');
  // --gleboko 1: gracz w głębi przestrzeni (bez cienia planet — punkt jak koszt-klatki --scena kosmos)
  if (args.gleboko) report.teleport = await ev('(() => { window.DevScene.teleport(6210000, 5390000, 0); return true; })()');
  if (args.gleboko) await ev('window.__harness.step(30).then(() => true)');
  // flota TN obok gracza (jak statki3d-gra.mjs): wezwania i rozstawienie bez prędkości
  report.spawn = await ev(`(async () => {
    const s = window.ship; const errs = []; const out = {};
    const put = (key, k, mode, x, y, a) => {
      try {
        const r = window.spawnCallInShip(k, { mode, spawnPos: { x: s.pos.x + x, y: s.pos.y + y }, spawnAngle: a });
        const e = Array.isArray(r) ? r[0] : r;
        if (e) { e.combatDisabled = true; out[key] = e; }
      } catch (err) { errs.push(k + '/' + mode + ': ' + String(err?.message || err)); }
    };
    put('tnFregata', 'frigate_pd', 'friendly', -900, 1500, 0);
    put('tnNiszczyciel', 'destroyer', 'friendly', -400, 1500, 0);
    put('tnPancernik', 'battleship', 'friendly', 500, 1600, 0);
    window.__statki3d = out;
    return { n: Object.keys(out).length, errs };
  })()`);
  await ev('window.__harness.hold(true)');
  report.stan = await ev(`(async () => { const s = await import('/src/game/story/storyGame.js');
    return { pauza: window.__isGamePaused?.(), zamrozony: s.StoryGame?.worldFrozen, zegar: window.__harness?.clock?.mode, menu: !document.querySelector('#mainMenu, .main-menu')?.classList.contains('hidden') }; })()`);
  console.log('stan:', JSON.stringify(report.stan));
  for (let i = 0; i < 60 && !(await ev('!!window.camera')); i++) await ev('(window.__setGamePaused?.(false), window.__harness.step(10).then(() => true))');
  console.log('spawn:', JSON.stringify(report.spawn), 'kamera:', await ev('!!window.camera'));
  await ev('window.__harness.step(90).then(() => true)');
  report.rozstawienie = await ev(`(() => {
    const s = window.ship, out = window.__statki3d || {}; const at = { tnFregata: [-900, 1500, 0], tnNiszczyciel: [-400, 1500, 0], tnPancernik: [500, 1600, 0] };
    let n = 0;
    for (const [k, [dx, dy, a]] of Object.entries(at)) {
      const e = out[k]; if (!e) continue;
      const x = s.pos.x + dx, y = s.pos.y + dy;
      e.x = x; e.y = y; if (e.pos) { e.pos.x = x; e.pos.y = y; }
      e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; }
      e.angle = a; e.angVel = 0; e.angularVelocity = 0; n++;
    }
    return n;
  })()`);
  for (let i = 0; i < 40; i++) {
    const ok = await ev(`(() => Object.values(window.__statki3d || {}).filter((e) => e && e.type).every((e) => e.beamHull))()`);
    if (ok) break;
    await ev('window.__harness.step(10).then(() => true)');
  }
  for (const k of kadry) {
    const m = /^(\w+)@([\d.]+)(?::(-?[\d.]+);(-?[\d.]+))?$/.exec(k);
    if (!m) continue;
    const name = k.replace('@', '_z').replace(':', '_').replace(';', '_');
    await cam(m[1], Number(m[2]), Number(m[3] || 0), Number(m[4] || 0));
    // kamera dojeżdża w biegu gry, potem pauza: świat stoi, a klatki dalej się rysują (gałąź pauzy pętli) — warianty
    // jednego kadru na tej samej pozie okrętów
    await ev('window.__harness.step(20).then(() => true)');
    await ev('(window.__setGamePaused?.(true), true)');
    for (const [wn, v] of Object.entries(warianty)) {
      report.warianty[wn] = await look(v);
      await ev('window.__harness.step(4).then(() => true)');
      await sleep(600);
      await ev('window.__harness.step(4).then(() => true)');
      await sleep(900);
      await screenshotPng(cdp, join(out, `${name}__${wn}.png`));
      // światła modeli i siatka w tej klatce (worker: dziennik konsoli; off: moduł strony)
      const tag = `SWIATLA ${name}__${wn} `;
      const code = `console.log(${JSON.stringify(tag)} + JSON.stringify({ modele: st.mods.models.shipModels3DStats().lights, siatka: Core3D.fx.grid.stats }));`;
      const direct = await ev(`(async () => {
        if (window.RenderWorkerHost) { window.RenderWorkerHost.dev({ eval: ${JSON.stringify(code)} }); return null; }
        const m = await import('/src/3d/ships3d/shipModels3DGame.js');
        return { modele: m.shipModels3DStats().lights, siatka: window.Core3D.fx.grid.stats };
      })()`);
      if (direct) report.swiatla[`${name}__${wn}`] = direct;
      else {
        await ev('window.__harness.step(2).then(() => true)');
        await sleep(300);
        const line = workerLogs.filter((l) => l.includes(tag)).pop();
        try { report.swiatla[`${name}__${wn}`] = line ? JSON.parse(line.slice(line.indexOf(tag) + tag.length)) : null; } catch { report.swiatla[`${name}__${wn}`] = null; }
      }
      console.log(name, wn, JSON.stringify(report.warianty[wn]), JSON.stringify(report.swiatla[`${name}__${wn}`]));
    }
    // różnice pikseli między wariantami tego kadru (udział pikseli z różnicą > 2/255 i największa różnica kanału)
    const names = Object.keys(warianty);
    for (let a = 0; a < names.length; a++) {
      for (let b = a + 1; b < names.length; b++) {
        try {
          const A = readPng(join(out, `${name}__${names[a]}.png`)), B = readPng(join(out, `${name}__${names[b]}.png`));
          let n = 0, mx = 0;
          for (let i = 0; i < A.data.length; i += 4) {
            const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]));
            if (d > 2) n++;
            if (d > mx) mx = d;
          }
          report.roznice[`${name}: ${names[a]} ↔ ${names[b]}`] = { piksele: +(100 * n / (A.width * A.height)).toFixed(3), max: mx };
        } catch (e) { report.roznice[`${name}: ${names[a]} ↔ ${names[b]}`] = String(e?.message || e); }
      }
    }
    report.kadry.push(name);
    await ev('(window.__setGamePaused?.(false), true)');
  }
  if (args.debug) {
    const code = `const out = [];
      Core3D.scene.traverse((o) => { if (!o.isMesh || !/^kadłub 3D/.test(o.name)) return;
        const u = o.material?.uniforms || {};
        const L = Core3D._sunShadowLight; const w = L.position.clone().sub(L.target.position).normalize(); const inv = o.matrixWorld.clone().invert(); const loc = w.clone().transformDirection(inv); const e = o.matrixWorld.elements;
        out.push({ m: [e[0], e[1], e[4], e[5]].map((v) => +v.toFixed(3)), wsun: w.toArray().map((v) => +v.toFixed(3)), lsun: loc.toArray().map((v) => +v.toFixed(3)) });
        out.push({ n: o.name, vis: o.visible, hm: o.userData.hmScale, tex: !!u.hullHeight?.value, info: u.hullHeightInfo?.value?.toArray?.(), rect: u.hullHeightRect?.value?.toArray?.(), mat: o.material?.name, key: o.material?.customProgramCacheKey?.() });
      });
      out.push({ look: st.mods.models.setShipModels3DLook({}) });
      const lights = []; Core3D.scene.traverse((o) => { if (o.isLight) lights.push([o.type, o.castShadow, +o.intensity.toFixed(3), o.layers.mask]); }); out.push({ lights });
      const L = Core3D._sunShadowLight; out.push({ sun: L ? [L.position.x - L.target.position.x, L.position.y - L.target.position.y, L.position.z - L.target.position.z] : null });
      console.log('DBG ' + JSON.stringify(out).slice(0, 3500));`;
    await ev(`(() => { window.RenderWorkerHost?.dev({ eval: ${JSON.stringify(code)} }); return true; })()`);
    await ev('window.__harness.step(4).then(() => true)');
    await sleep(1500);
    for (const l of workerLogs.filter((l) => l.includes('DBG'))) console.log(l);
  }
  console.log('różnice:', JSON.stringify(report.roznice));
  // na koniec wygląd domyślny gry (ostatni wariant listy bywa inny) i klatki w biegu — pipeline'y synchroniczne
  await look({ ...D, umbra: 0, grid: 1 });
  await ev('window.__harness.step(30).then(() => true)');
  report.sync = await ev(`(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa))()`);
  console.log('pipeline-y sync strony:',report.sync.length, report.sync.slice(0, 10).join(' | '));
  report.syncWorker = workerLogs.filter((l) => l.includes('pipeline sync')).map((l) => l.replace(/^.*pipeline sync #\d+ k=\d+: /, ''));
  report.bledyWorkera = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 20);
  console.log('pipeline-y sync workera:', report.syncWorker.length, report.syncWorker.slice(0, 10).join(' | '));
  if (report.bledyWorkera.length) console.log('BLEDY WORKERA:\n' + report.bledyWorkera.join('\n'));
  report.bledy = logs.errors().filter((l) => !/favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/.test(l)).slice(0, 40);
  if (report.bledy.length) console.log('BŁĘDY:\n' + report.bledy.join('\n'));
} catch (err) {
  report.wyjatek = String(err?.stack || err);
  report.logi = logs.all().slice(-80);
  console.error(err);
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(report, null, 2));
  await chrome.close();
  await server.close();
  process.exit(0);
}
