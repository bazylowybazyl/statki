// Statki 3D w PRAWDZIWEJ grze (2026-12-02 — gra ma tylko statki 3D, modele Terra Novy z Blendera: src/3d/ships3d/ships/
// shipGlb.js): Vite + headless Chrome z GPU (CDP), gra swobodna, flota Terra Novy i piratów każdej klasy obok gracza,
// zrzuty kadrów na zatrzymanej klatce, liczniki pipeline'ów SYNCHRONICZNYCH strony i workera renderu (ma być 0),
// błędy konsoli (strona i worker).
//
//   node scripts/webgpu/statki3d-gra.mjs [--query renderWorker=1] [--query izo=0] [--out .tmp/statki3d] [--rozmiar 1600x900]
//        [--gleboko 1] [--port 5463] [--czekaj 1500] [--kadry flota,gracz,tn,piraci,rany,tnCitadella,citadellaLod0,citadellaLod2,tnPancernik@2,gracz@1] [--warstwa 0] [--glb <katalog>] [--drgniecie 1]
//   (kadr `<klucz>@<zoom>[:dx;dy]` — kamera na okręcie (przesunięta w osiach okrętu) z tym zoomem, plik `<klucz>_z<zoom>…png`;
//   kadry rozdzielone przecinkami, więc przesunięcie po średniku; A/B tonu i AO modeli:
//   --query "statkiTon=0&statkiAo=0")
//
// Raport `wieze` (kadry pojedynczych okrętów, tryb off): klasa wież 3D (turretTier3D — u NPC klasa kadłuba) i promień
// wylotu lufy wież 3D wobec punktu wylotu rekordu Turret2D (tam gra stawia błysk i pocisk) — iloraz 1 = błysk na końcu lufy.
//
// Domyślnie tryb narzędzi (off — render na wątku strony); tryb gracza: --query renderWorker=1. Kamera gry pochylona
// (40°, domyślna) albo z góry: --query izo=0. --warstwa 0 — modele piszą prawdziwą głębię zamiast warstwy
// `modelSlabDepth` (A/B prążków; tylko tryb off, obraz względem efektów i skał inny). --glb <katalog> — pliki okrętów
// (`assets/ships3d/<plik>.glb`) podawane z katalogu, gdy tam są (A/B wersji narzędzia scripts/statki-glb-gry.mjs
// --wyjscie=<katalog> bez nadpisywania plików gry; tylko tryb off — worker pobiera sam). --drgniecie 1 — po każdym
// kadrze drugi z kamerą przesuniętą w poziomie o 1 px bufora (<kadr>-dr.png): po wyrównaniu obrazów walka głębi
// (migotanie przy ruchu) zostaje jako różnica w środku płaszczyzn, krawędzie i obraz — bez zmian. --cienie 0 — bez map cienia
// (Core3D.setPerfToggles, tylko tryb off). --kurs <rad> — kurs okrętu gracza przed zrzutami (−1.5708 — rufa do kamery). Wynik: <out>/<kadr>.png, <out>/raport.json, <out>/worker.log.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/statki3d');
const waitMs = Number(args.czekaj || 1500);
const kadry = String(args.kadry || 'flota,gracz,tn,piraci,rany').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');

const { server, base } = await startVite(Number(args.port || 5463));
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
  if (!msg.sessionId && msg.method === 'Fetch.requestPaused') {
    const { requestId, request } = msg.params;
    const name = decodeURIComponent(new URL(request.url).pathname.split('/').pop() || '');
    // Vite podaje `new URL('….glb', import.meta.url)` modułem `….glb?import&url` — ten idzie dalej, podmiana tylko pobrania
    const file = args.glb && !/[?&]import/.test(request.url) ? resolve(repo, args.glb, name) : null;
    if (file && existsSync(file)) {
      report.glbPodmiana = [...(report.glbPodmiana || []), name];
      cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'model/gltf-binary' }], body: readFileSync(file).toString('base64') }).catch(() => {});
    } else cdp.send('Fetch.continueRequest', { requestId }).catch(() => {});
  }
  if (msg.sessionId && msg.method === 'Runtime.exceptionThrown') {
    workerLogs.push(`[exception] ${msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text}`.slice(0, 4000));
  }
});
await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
const syncWorker = () => workerLogs.filter((l) => l.includes('pipeline sync')).map((l) => l.replace(/^.*pipeline sync #\d+ k=\d+: /, ''));
const syncPage = () => ev(`(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa + ' (klatka ' + p.k + ', gra od ' + (window.__statkiStartK ?? '?') + ')'))()`);

// Kamera RTS w punkcie: encja wg klucza (gracz, grupa, cel ran) i zoom.
// dx, dy — przesunięcie kadru w osiach okrętu (dx wzdłuż kursu `angle`, dy w bok) [j.].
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

async function shot(name, info = null) {
  await ev('window.__harness.step(4).then(() => true)');
  await sleep(waitMs);
  const stan = await ev(`(async () => {
    if (window.RenderWorkerHost) return { tryb: 'worker' };
    const m = await import('/src/3d/ships3d/shipModels3DGame.js');
    return { tryb: 'off', modele: m.shipModels3DStats(), zoom: +(window.camera.zoom || 0).toFixed(3) };
  })()`);
  await screenshotPng(cdp, join(out, `${name}.png`));
  if (args.drgniecie) {
    await ev(`(() => { const c = window.camera, z = window.Core3D?.viewZoom ? window.Core3D.viewZoom(c) : c.zoom;
      window.__drX = c.x; c.x = c.targetX = c.x + 1 / z; window.DevScene?.syncCamera?.(); return true; })()`);
    await ev('window.__harness.step(1).then(() => true)');
    await sleep(waitMs);
    await screenshotPng(cdp, join(out, `${name}-dr.png`));
    await ev(`(() => { const c = window.camera; c.x = c.targetX = window.__drX; window.DevScene?.syncCamera?.(); return true; })()`);
  }
  report.kadry[name] = { info, ...stan };
  console.log(name.padEnd(10), JSON.stringify({ info, ...stan }));
}

try {
  await osobneLosowanieUuid(cdp);
  if (args.glb) await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*/assets/ships3d/*.glb*', requestStage: 'Request' }] });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4242};\n${INJECT}` });
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1${args.query ? `&${args.query}` : ''}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  report.menu = await ev(`(() => ({ opcjaStatki2D3D: !!document.querySelector('[data-visual-ships]'), etykieta: window.setVisualMode?.() }))()`);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30", 300000, 400)) throw new Error('gra nie ruszyła');
  // klatka dziennika harnessu w chwili startu gry — pipeline'y z mniejszym numerem powstały w menu / na ekranie ładowania
  await ev('(() => { window.__statkiStartK = window.__harness?.frameLog?.n ?? null; return true; })()');
  report.tryb = await ev('window.RenderWorkerHost ? "worker" : "off"');
  report.gracz = await ev(`(() => ({ kadlub: window.Game?.player?.activeHullId || window.ship.activeHullId, rama: window.ship.shipFrame, model: window.ship.model3DProfileId, w: window.ship.w, h: window.ship.h }))()`);
  report.syncStart = { strona: await syncPage(), worker: syncWorker() };
  // --gleboko 1: gracz w głębi przestrzeni, w słońcu (bez flagi: start przy Ziemi, w cieniu planety — czarny kadłub i światła
  // własne); punkt jak swiatlo-okretow-gra.mjs i koszt-klatki --scena kosmos
  // `--gleboko x,y` — własny punkt: kierunek słońca na okrętach = od punktu do słońca (środek świata 6 000 000, 6 000 000;
  // y gry rośnie w dół ekranu). Punkt domyślny ma słońce od strony kamery (cienie padają za bryły, obraz płaski);
  // `--gleboko 6400000,6500000` — słońce z lewej-góry kadru jak w demie statki-3d (cienie ku kamerze).
  if (args.gleboko) {
    const g = String(args.gleboko).split(',').map(Number);
    const gx = Number.isFinite(g[0]) && g.length === 2 ? g[0] : 6210000, gy = Number.isFinite(g[1]) && g.length === 2 ? g[1] : 5390000;
    await ev(`(() => { window.DevScene.teleport(${gx}, ${gy}, 0); return true; })()`);
    await ev('window.__harness.step(30).then(() => true)');
  }
  // Flota: Terra Nova (niebiescy sojusznicy) i piraci — każda klasa, w rzędach obok gracza.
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
    put('tnColossus', 'supercapital', 'friendly', 600, 3200, 0);
    put('tnCitadella', 'carrier', 'friendly', -2400, 1700, 0);
    put('pirFregata', 'frigate_pd', 'pirate', -900, -1500, Math.PI);
    put('pirNiszczyciel', 'destroyer', 'pirate', -400, -1500, Math.PI);
    put('pirPancernik', 'pirate_battleship', 'pirate', 500, -1600, Math.PI);
    put('pirSC', 'pirate_supercapital', 'pirate', 600, -3300, Math.PI);
    window.__statki3d = out;
    // Grupy kadrów: środek TN i środek piratów
    const mid = (keys) => { const l = keys.map((k) => out[k]).filter(Boolean); const x = l.reduce((a, e) => a + (e.pos ? e.pos.x : e.x), 0) / Math.max(1, l.length); const y = l.reduce((a, e) => a + (e.pos ? e.pos.y : e.y), 0) / Math.max(1, l.length); return { x, y }; };
    out.tn = mid(['tnFregata', 'tnNiszczyciel', 'tnPancernik']);
    out.piraci = mid(['pirFregata', 'pirNiszczyciel', 'pirPancernik']);
    return { n: Object.keys(out).length - 2, errs, ramy: Object.fromEntries(Object.entries(out).filter(([, e]) => e && e.type).map(([k, e]) => [k, (e.shipFrame || '') + (e.isPirate ? ' (pirat)' : '')])) };
  })()`);
  console.log('spawn:', JSON.stringify(report.spawn));
  await ev('window.__harness.hold(true)');
  if (args.kurs !== undefined) {
    // kurs okrętu gracza [rad] (kamera pochylona patrzy od dołu kadru: −π/2 — rufa do kamery, widać wnękę silników)
    report.kurs = await ev(`(() => { const s = window.ship; s.angle = ${Number(args.kurs)}; s.angVel = 0; s.angularVelocity = 0; return s.angle; })()`);
  }
  if (args.cienie === '0') {
    report.cienie = await ev(`(() => { if (window.RenderWorkerHost) return 'worker — bez zmian'; window.Core3D.setPerfToggles({ shadows: false }); return 'wyłączone'; })()`);
  }
  if (args.warstwa === '0') {
    report.warstwa = await ev(`(async () => { if (window.RenderWorkerHost) return 'worker — bez zmian';
      const m = await import('/src/3d/ships3d/modelSlabDepth.js'); m.setModelSlabDepthOn(false); return 'wyłączona'; })()`);
  }
  // Wezwania kapitałowe (supercapital) przylatują warpem w jeden punkt, niezależnie od spawnPos — po przylocie
  // rozstawienie wszystkich na ich miejscach (gra rusza encję, kadłub idzie za nią), bez prędkości.
  await ev('window.__harness.step(90).then(() => true)');
  report.rozstawienie = await ev(`(() => {
    const s = window.ship, out = window.__statki3d || {}; const at = {
      tnFregata: [-900, 1500, 0], tnNiszczyciel: [-400, 1500, 0], tnPancernik: [500, 1600, 0], tnColossus: [600, 3300, 0], tnCitadella: [-2400, 1700, 0],
      pirFregata: [-900, -1500, Math.PI], pirNiszczyciel: [-400, -1500, Math.PI], pirPancernik: [500, -1600, Math.PI], pirSC: [600, -3400, Math.PI] };
    let n = 0;
    for (const [k, [dx, dy, a]] of Object.entries(at)) {
      const e = out[k]; if (!e) continue;
      const x = s.pos.x + dx, y = s.pos.y + dy;
      e.x = x; e.y = y; if (e.pos) { e.pos.x = x; e.pos.y = y; }
      e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; }
      e.angle = a; e.angVel = 0; e.angularVelocity = 0;
      n++;
    }
    const mid = (keys) => { const l = keys.map((k) => out[k]).filter(Boolean); return { x: l.reduce((a, e) => a + e.x, 0) / Math.max(1, l.length), y: l.reduce((a, e) => a + e.y, 0) / Math.max(1, l.length) }; };
    out.tn = mid(['tnFregata', 'tnNiszczyciel', 'tnPancernik']);
    out.piraci = mid(['pirFregata', 'pirNiszczyciel', 'pirPancernik']);
    return n;
  })()`);
  // Kadłuby powstają leniwie (budżet na klatkę) — kroki, aż wszystkie mają belki.
  for (let i = 0; i < 40; i++) {
    const ok = await ev(`(() => Object.values(window.__statki3d || {}).filter((e) => e && e.type).every((e) => e.beamHull))()`);
    if (ok) break;
    await ev('window.__harness.step(10).then(() => true)');
  }
  report.kadluby = await ev(`(() => Object.fromEntries(Object.entries(window.__statki3d || {}).filter(([, e]) => e && e.type).map(([k, e]) => [k, { rama: e.shipFrame, belki: !!e.beamHull, model3D: !!e.__model3D, pirat: !!e.isPirate }])))()`);
  if (kadry.includes('rany')) {
    report.rany = await ev(`(async () => {
      const { HullBodies } = await import('/src/game/hullBodies.js');
      const e = window.__statki3d?.pirPancernik; if (!e?.beamHull) return { brak: true };
      const a = e.angle || 0, c = Math.cos(a), sn = Math.sin(a), r = (e.radius || 300) * 0.5;
      const bx = e.pos ? e.pos.x : e.x, by = e.pos ? e.pos.y : e.y;
      for (const f of [-0.6, 0.1, 0.5]) HullBodies.impact(e, bx + c * r * f, by + sn * r * f, 2600, { x: -sn * 400, y: c * 400 }, { craterRadius: 40 });
      return { wezly: e.beamHull.body.activeNodes };
    })()`);
  }
  if (kadry.includes('flota')) { await cam('gracz', 0.07); await shot('flota'); }
  if (kadry.includes('gracz')) { await cam('gracz', 0.32); await shot('gracz'); }
  if (kadry.includes('tn')) { await cam('tn', 0.3); await shot('tn'); }
  if (kadry.includes('piraci')) { await cam('piraci', 0.3); await shot('piraci'); }
  if (kadry.includes('rany')) { await cam('pirPancernik', 0.55); await shot('rany'); }
  const ZOOM = { tnFregata: 1.6, pirFregata: 1.6, tnNiszczyciel: 1.1, tnPancernik: 0.9, pirPancernik: 0.9, tnColossus: 0.42, pirSC: 0.42, tnCitadella: 0.6 };
  // Wylot lufy wieży 3D (czop + muzzleX, × skala wieży 3D × skala modelu) wobec punktu wylotu rekordu Turret2D (spec.m ×
  // rec.scale — tam gra stawia błysk i pocisk). Tylko tryb off (rekordy klatki strony).
  const wieze = (key) => ev(`(async () => {
    if (window.RenderWorkerHost) return null;
    const e = window.__statki3d?.[${JSON.stringify(key)}]; if (!e) return null;
    const { Turret2D } = await import('/src/vfx/turret2D.js');
    const { WEAPON3D_FAMILY, weapon3DScale } = await import('/src/3d/ships3d/weapons/weapons3D.js');
    const { buildTurretFamilyArrays } = await import('/src/3d/ships3d/turretBatch3D.js');
    const { MASTER_WEAPONS } = await import('/src/data/weapons.js');
    const { getEntityWeaponTier } = await import('/src/data/ships.js');
    const g = await import('/src/3d/ships3d/shipModels3DGame.js');
    const recs = Turret2D.recordsFor(e) || [];
    const id = g.shipModel3DIdFor(e);
    const tier3D = g.turretTier3D(e);
    const k = e.beamHull?.scale || 1;
    const bron = {};
    for (const rec of recs) {
      const fam = WEAPON3D_FAMILY[rec.weaponId]; if (!fam) continue;
      const m = buildTurretFamilyArrays(fam).model;
      const tip3D = ((m.trunnion?.[0] || 0) + (m.muzzleX || 0)) * weapon3DScale(MASTER_WEAPONS[rec.weaponId] || null, tier3D) * k;
      const mz = rec.spec.m[0]; const tip2D = Math.sqrt(mz[0] * mz[0] + mz[1] * mz[1]) * rec.scale;
      const b = bron[rec.weaponId] || (bron[rec.weaponId] = { n: 0, wylot3D: +tip3D.toFixed(1), wylot2D: +tip2D.toFixed(1), iloraz: +(tip3D / Math.max(1e-6, tip2D)).toFixed(2) });
      b.n++;
    }
    return { model: id, klasaKadluba: getEntityWeaponTier(e), klasaWiez3D: tier3D, skalaModelu: +k.toFixed(3), bron };
  })()`);
  for (const k of Object.keys(ZOOM)) if (kadry.includes(k)) {
    await cam(k, ZOOM[k]); await shot(k);
    const w = await wieze(k);
    if (w) { (report.wieze ||= {})[k] = w; console.log('   wieże', k, JSON.stringify(w)); }
  }
  // Citadella (lotniskowiec z Blendera): z bliska (LOD0 od ~0,83), z daleka (LOD2 poniżej ~0,12)
  if (kadry.includes('citadellaLod0')) { await cam('tnCitadella', 1.3); await shot('citadellaLod0'); }
  if (kadry.includes('citadellaLod2')) { await cam('tnCitadella', 0.1); await shot('citadellaLod2'); }
  // kadr z własnym zoomem: <klucz>@<zoom>[:dx;dy] (klucz: gracz, tn, piraci albo okręt z __statki3d; dx, dy — przesunięcie
  // w osiach okrętu), np. tnPancernik@2,gracz@1,gracz@3:-650;0
  for (const k of kadry) {
    const m = /^(\w+)@([\d.]+)(?::(-?[\d.]+);(-?[\d.]+))?$/.exec(k);
    if (m) { await cam(m[1], Number(m[2]), Number(m[3] || 0), Number(m[4] || 0)); await shot(k.replace('@', '_z').replace(':', '_').replace(';', '_')); }
  }
  // zbliżenia wież Yamato (wielkie działa w osi): Bellator — Yamato L, flagowiec gracza — dwie Yamato
  if (kadry.includes('yamatoL')) { await cam('tnPancernik', 2.4); await shot('yamatoL'); }
  if (kadry.includes('yamato')) { await cam('gracz', 1.1); await shot('yamato'); }
  await ev('window.__harness.step(60).then(() => true)');
  await sleep(1200);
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
  console.error(err);
  console.log(report.logi.join('\n'));
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(out, 'worker.log'), workerLogs.join('\n'));
  await chrome.close();
  await server.close();
  process.exit(0);
}
