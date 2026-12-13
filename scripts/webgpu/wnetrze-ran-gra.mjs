// Wnętrze ran okrętów w PRAWDZIWEJ grze (2026-12-09; docs/AUDYT-wnetrze-ran-2026-12-08.md): Bellator TN w głębi przestrzeni
// (w słońcu), trafienia w burtę zwróconą do kamery pochylonej, zrzuty po każdym trafieniu, seria w to samo miejsce, warianty
// opcji „Wnętrze ran” (Przekrój / Ciemne / Wyłączone) i „Rany od broni” (Kula / Słup) na tej samej klatce, przecięcie
// okrętu na pół (rzaz w poprzek — dwie połowy jak po taranie), widok z góry, pipeline'y synchroniczne strony i workera.
//
//   node scripts/webgpu/wnetrze-ran-gra.mjs [--query renderWorker=1] [--out .tmp/wnetrze-ran] [--rozmiar 1600x900]
//        [--czekaj 900] [--port 5467] [--etapy kula,seria,warianty,przekroj,zgory] [--rany off] [--krater stary] [--wrak stary]
//
// Etap `smierc` — śmierć i rozpad czterech kadłubów (Bellator, frachtowiec TN z odciętym dziobem, fregata, Reaver): zrzuty
// przed, zaraz po, 0,5 s, 5 s, 10 s z diagnostyką egzemplarzy (żaden wrak ani odłam nie rysuje pełnej sztywnej bryły).
// Etapy ROZGRYWKI (2026-12-09, tryb gracza `--query renderWorker=1`; `--etapy ostrzal,wrak,taran`): `ostrzal` — wieże gracza
// (AUTO) strzelają w pirata (Iron Skull) w kadrze gry (zoom 0,45) aż do śmierci, `wrak` — Reaver ogniem do śmierci, zrzut
// tuż przed i wraku po 2–300 klatkach, `taran` — Atlas dziobem w burtę frachtowca; przy zrzutach diagnostyka egzemplarzy
// modułu modeli z workera (`shipModels3DDiag`: sztywna bryła = pełny model, skóra, węzły). `--rany off` — przypisanie
// przyczyny: trzy opcje ran wyłączone (Wnętrze ran: Wyłączone, Rany od broni: Słup, Głębia zgniotu: Wył.); `--krater stary` —
// A/B krateru od pokładu (kula w połowie wysokości także w głębi kadłuba); `--wrak stary` — A/B rannego kadłuba bez gotowej
// skóry (sztywna bryła = pełny model do czasu zbudowania skóry).
//
// Trafienia: HullBodies.impact strony (haki gry → rekordy mapy ran → worker), bez źródła broni (stempel ogólny):
//   „mały kaliber” — obrażenia z budżetu HP (bez krateru na miarę rany), „armata” — krater 24,7 j., „Yamato” — krater 60 j.
// Wynik: <out>/<etap>_<nr>_<opis>.png, <out>/raport.json, <out>/worker.log.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo, osobneLosowanieUuid } from './wspolne.mjs';
import { decodePng } from './png.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/wnetrze-ran');
const waitMs = Number(args.czekaj || 900);
const etapy = String(args.etapy || 'kula,seria,warianty,glebia,przekroj,zgory').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');

const { server, base } = await startVite(Number(args.port || 5467));
const chrome = await startChrome({ width: W, height: H });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 180000) => evaluate(cdp, e, t);
const report = { zrzuty: [], bledy: [] };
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
const syncPage = () => ev(`(() => (window.__harness?.pipes?.list || []).filter((p) => p.sync && !p.compute && !p.budowa).map((p) => p.nazwa + ' (klatka ' + p.k + ', gra od ' + (window.__wrStartK ?? '?') + ')'))()`);

// Kamera RTS na Bellatorze: przesunięcie w osiach okrętu (dx wzdłuż kursu, dy w bok), zoom.
const cam = (z, dx = 0, dy = 0) => ev(`(() => {
  const e = window.__wr?.e || window.ship;
  const a = e.angle || 0, ca = Math.cos(a), sa = Math.sin(a);
  const x = (e.pos ? e.pos.x : e.x) + ca * ${dx} - sa * ${dy}, y = (e.pos ? e.pos.y : e.y) + sa * ${dx} + ca * ${dy};
  const c = window.camera;
  if (c.mode !== 'rts' && typeof c.enterRtsMode === 'function') c.enterRtsMode();
  c.x = c.targetX = x; c.y = c.targetY = y; c.manualZoom = true; c.zoom = c.targetZoom = ${z};
  window.DevScene?.syncCamera?.();
  return true;
})()`);
let nr = 0;
async function shot(name, info = null) {
  await step(4);
  await sleep(waitMs);
  const file = `${String(++nr).padStart(2, '0')}_${name}.png`;
  await screenshotPng(cdp, join(out, file));
  const stan = await ev(`(() => { const e = window.__wr?.e; const b = e?.beamHull?.body; return { wezly: b ? b.activeNodes : null }; })()`);
  report.zrzuty.push({ plik: file, ...stan, ...(info || {}) });
  console.log(file, JSON.stringify({ ...stan, ...(info || {}) }));
}
// Trafienie w burtę od strony kamery pochylonej (+y gry = dół kadru) w punkcie `dx` wzdłuż kadłuba: wejście z sweep.
const hit = (dx, kind) => ev(`(async () => {
  const { HullBodies } = await import('/src/game/hullBodies.js');
  const e = window.__wr.e; const a = e.angle || 0, ca = Math.cos(a), sa = Math.sin(a);
  const cx = (e.pos ? e.pos.x : e.x) + ca * ${dx}, cy = (e.pos ? e.pos.y : e.y) + sa * ${dx};
  const nx = -sa, ny = ca;   // burta +y (do kamery)
  const r = HullBodies.sweep(e, cx + nx * 600, cy + ny * 600, cx - nx * 600, cy - ny * 600, 2);
  if (!r) return { trafienie: false };
  const px = r.worldX, py = r.worldY;
  const K = ${JSON.stringify(kind)};
  const opt = K === 'armata' ? { craterRadius: 24.7 } : K === 'yamato' ? { craterRadius: 60 } : undefined;
  const dmg = K === 'maly' ? 900 : K === 'armata' ? 2600 : 9000;
  const before = e.beamHull.body.activeNodes;
  HullBodies.impact(e, px + nx * 2, py + ny * 2, dmg, { x: -nx * 900, y: -ny * 900 }, opt);
  return { trafienie: true, zabite: before - e.beamHull.body.activeNodes, x: +px.toFixed(1), y: +py.toFixed(1) };
})()`);
// Okręt PRZYPIĘTY w miejscu (wezwany sojusznik leci w szyku skrzydła gracza — bez tego kadr i burta uciekały): kroki po 2
// klatki z powrotem pozy i zerowaniem prędkości.
const PIN = `(() => { const w = window.__wr; if (!w?.e) return true; const e = w.e;
  e.x = w.x; e.y = w.y; if (e.pos) { e.pos.x = w.x; e.pos.y = w.y; } e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; }
  e.angle = w.a || 0; e.angVel = 0; e.angularVelocity = 0; return true; })()`;
async function step(n) {
  for (let i = 0; i < n; i += 2) { await ev(PIN); await ev('window.__harness.step(2).then(() => true)'); }
  await ev(PIN);
}
const gfx = (attr, value) => ev(`(() => { const b = document.querySelector('[data-gfx-${attr}="${value}"]'); if (!b) return false; b.click(); return true; })()`);

try {
  await osobneLosowanieUuid(cdp);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4243};\n${INJECT}` });
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1${args.query ? `&${args.query}` : ''}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.__harness && window.DevScene)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30", 300000, 400)) throw new Error('gra nie ruszyła');
  await ev('(() => { window.__wrStartK = window.__harness?.frameLog?.n ?? null; return true; })()');
  report.tryb = await ev('window.RenderWorkerHost ? "worker" : "off"');
  report.syncStart = { strona: await syncPage(), worker: syncWorker() };
  // głęboka przestrzeń w słońcu (jak statki3d-gra --gleboko 1)
  await ev('(() => { window.DevScene.teleport(6210000, 5390000, 0); return true; })()');
  await ev('window.__harness.step(30).then(() => true)');
  report.spawn = await ev(`(() => {
    const s = window.ship;
    const r = window.spawnCallInShip('battleship', { mode: 'friendly', spawnPos: { x: s.pos.x + 2600, y: s.pos.y + 300 }, spawnAngle: 0 });
    const e = Array.isArray(r) ? r[0] : r;
    if (!e) return { ok: false };
    e.combatDisabled = true;
    window.__wr = { e, x: s.pos.x + 2600, y: s.pos.y + 300 };
    return { ok: true, rama: e.shipFrame };
  })()`);
  await ev('window.__harness.hold(true)');
  await ev('window.__harness.step(90).then(() => true)');
  await ev(`(() => { const s = window.ship, e = window.__wr.e; const x = s.pos.x + 2600, y = s.pos.y + 300;
    e.x = x; e.y = y; if (e.pos) { e.pos.x = x; e.pos.y = y; } e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; }
    e.angle = 0; e.angVel = 0; e.angularVelocity = 0; return true; })()`);
  for (let i = 0; i < 40; i++) {
    if (await ev('!!window.__wr.e.beamHull')) break;
    await step(10);
  }
  await step(60);
  // `--rany off` — przypisanie przyczyny: wszystkie trzy opcje ran wyłączone (obraz ran jak przed zmianą)
  if (args.rany === 'off') {
    report.ranyOff = [await gfx('wound-interior', 'off'), await gfx('weapon-wound', 'column'), await gfx('wound-depth', 'off')];
    await step(6);
  }
  report.opcje = await ev(`(() => ({ wnetrze: document.querySelector('[data-gfx-wound-interior].active, [data-gfx-wound-interior][aria-pressed="true"]')?.dataset.gfxWoundInterior || null }))()`);

  // ── ROZGRYWKA (2026-12-09, zgłoszenie użytkownika: kratery niewidoczne, wrak wraca jako pełny model, taran zdwaja frachtowiec):
  // prawdziwy ogień wież gracza, prawdziwa śmierć NPC i prawdziwy taran — bez haków zabijających komórki.
  const gameCam = (who, z) => ev(`(() => { const e = ${who}; if (!e) return false; const c = window.camera;
    if (c.mode !== 'rts' && typeof c.enterRtsMode === 'function') c.enterRtsMode();
    const x = e.pos ? e.pos.x : e.x, y = e.pos ? e.pos.y : e.y; c.x = c.targetX = x; c.y = c.targetY = y; c.manualZoom = true; c.zoom = c.targetZoom = ${z};
    window.DevScene?.syncCamera?.(); return true; })()`);
  const spawnAt = (key, mode, dx, dy, ang, name) => ev(`(() => { const s = window.ship;
    const r = window.spawnCallInShip(${JSON.stringify(key)}, { mode: ${JSON.stringify(mode)}, spawnPos: { x: s.pos.x + ${dx}, y: s.pos.y + ${dy} }, spawnAngle: ${ang} });
    const e = Array.isArray(r) ? r[0] : r; if (!e) return { ok: false };
    e.combatDisabled = true; (window.__wrG ||= {})[${JSON.stringify(name)}] = { e, x: s.pos.x + ${dx}, y: s.pos.y + ${dy}, a: ${ang} };
    return { ok: true, typ: e.type, rama: e.shipFrame, hp: e.hp }; })()`).then(async (r) => {
      if (!r?.ok) return r;
      // przylot z warpa bez przypinania (przypięcie w trakcie ślizgu zostawiało okręt w obrazie przylotu — sprite zamiast
      // modelu), potem przypięcie w miejscu, w którym stanął
      await ev('window.__harness.step(180).then(() => true)');
      await ev(`(() => { const o = window.__wrG[${JSON.stringify(name)}]; const e = o.e; o.x = e.pos ? e.pos.x : e.x; o.y = e.pos ? e.pos.y : e.y; o.a = e.angle || 0; return true; })()`);
      return r;
    });
  // przypięcie celu (bez ruchu i obrotu) i gracza (stoi, kurs na cel) — strzelają wieże gry w trybie AUTO
  const pinG = (name) => `(() => { const o = window.__wrG?.[${JSON.stringify(name)}]; const s = window.ship;
    if (o && !o.e.dead) { const e = o.e; e.x = o.x; e.y = o.y; if (e.pos) { e.pos.x = o.x; e.pos.y = o.y; } e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; } e.angle = o.a; e.angVel = 0; e.angularVelocity = 0; }
    if (s.vel) { s.vel.x = 0; s.vel.y = 0; } s.vx = 0; s.vy = 0; return true; })()`;
  const runG = async (name, frames) => { for (let i = 0; i < frames; i += 4) { await ev(pinG(name)); await ev('window.__harness.step(4).then(() => true)'); } };
  // Diagnostyka modułu modeli w workerze (tryb gracza): egzemplarze klatki — sztywna bryła (pełny model) / skóra, węzły
  const diag = async (tag) => {
    if (!await ev('!!window.RenderWorkerHost')) return null;
    const n0 = workerLogs.length;
    const code = `console.log('DIAG ${tag} ' + JSON.stringify(st.mods.models.shipModels3DDiag ? st.mods.models.shipModels3DDiag() : null))`;
    await ev(`(window.RenderWorkerHost.dev({ eval: ${JSON.stringify(code)} }), true)`);
    for (let i = 0; i < 6; i++) {
      await step(1);
      const l = workerLogs.slice(n0).find((x) => x.includes(`DIAG ${tag} `));
      if (l) { try { return JSON.parse(l.slice(l.indexOf(`DIAG ${tag} `) + tag.length + 6)); } catch { return l; } }
    }
    return null;
  };
  // kamera na największym wraku w promieniu 1500 j. od punktu (wraki dryfują po śmierci)
  const camWreck = (p, z) => ev(`(() => { const p = ${JSON.stringify(p)};
    const ws = (window.wrecks || []).filter((w) => w && !w.dead).map((w) => ({ x: w.pos ? w.pos.x : w.x, y: w.pos ? w.pos.y : w.y, n: w.beamHull?.body?.activeNodes || 0 }))
      .filter((w) => Math.hypot(w.x - p.x, w.y - p.y) < 1500);
    ws.sort((a, b) => b.n - a.n);
    window.__wrG.camAt = ws[0] ? { x: ws[0].x, y: ws[0].y } : { x: p.x, y: p.y };
    return ws.map((w) => ({ n: w.n, x: Math.round(w.x - p.x), y: Math.round(w.y - p.y) })); })()`).then(async (ws) => { await gameCam('window.__wrG.camAt', z); return ws; });
  // wstrzymanie ognia w cel: okręt „wyłączony” (isOutOfAction — wieże gracza i skrzydła go pomijają); obraz bez błysków
  const ceaseFire = (name, off) => ev(`(() => { const e = window.__wrG?.[${JSON.stringify(name)}]?.e; if (!e || !e.shipPower) return false;
    if (${off}) { if (e.__wrPwr === undefined) e.__wrPwr = e.shipPower.state; e.shipPower.state = 0; }
    else if (e.__wrPwr !== undefined) { e.shipPower.state = e.__wrPwr; delete e.__wrPwr; }
    return true; })()`);
  if (args.krater === 'stary') {
    // A/B poprawki „krater od pokładu”: dawna kula w połowie wysokości także w głębi kadłuba (worker renderu i strona)
    await ev(`(window.RenderWorkerHost?.dev({ eval: 'st.mods.models.setShipWoundLook({ bowl: false });' }), true)`);
    report.kraterStary = true;
  }
  if (args.wrak === 'stary') {
    // A/B poprawki „ranny kadłub bez gotowej skóry”: sztywna bryła (pełny model) do czasu zbudowania skóry, jak przedtem
    await ev(`(window.RenderWorkerHost?.dev({ eval: 'st.mods.models.setShipWoundLook({ rigidBuild: true });' }), true)`);
    report.wrakStary = true;
  }
  if (etapy.includes('ostrzal')) {
    // pirat (Iron Skull) 1100 j. przed gracza burtą do kamery; wieże gracza same strzelają (AUTO); kadr rozgrywki (zoom 0,45);
    // pula HP × 4 — okręt ma przeżyć 5 serii (rany widać na żywym okręcie); zrzut po każdej serii przy wstrzymanym ogniu
    report.ostrzal = { spawn: await spawnAt('pirate_battleship', 'pirate', 1100, 250, 0, 'cel') };
    await ev(`(() => { const e = window.__wrG.cel.e; e.maxHp = (e.maxHp || e.hp) * 4; e.hp = e.maxHp; return e.hp; })()`);
    await runG('cel', 60);
    await gameCam('window.__wrG.cel.e', 0.45); await shot('ostrzal_0_przed');
    for (let k = 1; k <= 5; k++) {
      await runG('cel', 120);
      await ceaseFire('cel', true); await runG('cel', 60);
      const st = await ev(`(() => { const e = window.__wrG.cel.e; return { hp: Math.round(e.hp), wezly: e.beamHull?.body?.activeNodes, martwy: !!e.dead }; })()`);
      await gameCam('window.__wrG.cel.e', 0.45); await shot(`ostrzal_${k}_gra`, st);
      await ceaseFire('cel', false);
    }
    await ceaseFire('cel', true);
    await runG('cel', 240);   // wystygnięcie
    await gameCam('window.__wrG.cel.e', 0.45); await shot('ostrzal_wystygle_gra', { diag: await diag('ostrzal_wystygle') });
    await gameCam('window.__wrG.cel.e', 1.0); await shot('ostrzal_wystygle_z1');
    await gameCam('window.__wrG.cel.e', 2.0); await shot('ostrzal_wystygle_z2');
    // cel zostaje „wyłączony” — wieże gracza i skrzydła biorą cele kolejnych etapów
  }
  if (etapy.includes('wrak')) {
    // kolejka skór „zajęta” (bitwa z wieloma okrętami): okręt przylatuje i ginie, zanim zwykła kolejka zbuduje jego skórę
    await ev(`(window.RenderWorkerHost?.dev({ eval: 'st.mods.models.setShipWoundLook({ skinBusy: true });' }), true)`);
    // niszczyciel piratów (Reaver) z dala od wraku etapu ostrzału; wieże gracza (AUTO) strzelają aż do śmierci zwykłą drogą
    // gry (pula HP obniżona, żeby nie czekać minut); zrzut tuż przed śmiercią i wraku po 2–300 klatkach
    report.wrak = { spawn: await spawnAt('destroyer', 'pirate', 1300, -450, Math.PI, 'wrak') };
    // po przylocie (ślizg z warpa niesie okręt dalej) — na miejsce w zasięgu wież gracza
    await ev(`(() => { const o = window.__wrG.wrak, s = window.ship; o.x = s.pos.x + 1300; o.y = s.pos.y - 450; return true; })()`);
    await runG('wrak', 60);
    const hp0 = await ev(`(() => { const e = window.__wrG.wrak.e; e.hp = Math.max(1, e.hp * 0.12); return e.hp; })()`);
    let przed = false, n = 0, deathPos = null;
    for (; n < 120; n++) {
      const st = await ev(`(() => { const e = window.__wrG.wrak.e; return { hp: Math.round(e.hp), martwy: !!e.dead, wrak: !!e.isWreck, x: e.pos ? e.pos.x : e.x, y: e.pos ? e.pos.y : e.y }; })()`);
      if (!przed && st.hp < hp0 * 0.4 && !st.martwy) {
        await gameCam('window.__wrG.wrak.e', 0.6); await shot('wrak_tuz_przed', { hp: st.hp, diag: await diag('wrak_tuz_przed') }); przed = true;
      }
      if (st.martwy || st.wrak) { deathPos = { x: st.x, y: st.y }; break; }
      await runG('wrak', 8);
    }
    report.wrak.krokow = n;
    if (deathPos) for (const [i, f] of [[1, 2], [2, 8], [3, 20], [4, 60], [5, 120], [6, 300]]) {
      await ev('window.__harness.step(' + f + ').then(() => true)');
      const ws = await camWreck(deathPos, 0.6);
      await shot(`wrak_po_${i}`, { wraki: ws, diag: await diag(`wrak_po_${i}`) });
    }
  }
  if (etapy.includes('taran')) {
    // kolejka skór „zajęta” (jak w bitwie z wieloma okrętami, po awansie statku ruchu tuż przed kontaktem): frachtowiec
    // przylatuje i dostaje taran, zanim zwykła kolejka zbuduje jego skórę — idą tylko zadania pilne
    await ev(`(window.RenderWorkerHost?.dev({ eval: 'st.mods.models.setShipWoundLook({ skinBusy: true });' }), true)`);
    // duży frachtowiec (NPC, long_haul_freighter) burtą przed Atlasem; Atlas jedzie dziobem w jego burtę (prędkość ustawiana co krok jak u pilota);
    // kadr na frachtowcu (potem na jego szczątkach), diagnostyka egzemplarzy — czy kadłub nie rysuje się dwa razy
    report.taran = { spawn: await spawnAt('freighter-large', 'friendly', 0, -1250, 0, 'fr') };
    await ev('window.__harness.step(30).then(() => true)');
    // na miejsce przed dziobem Atlasa (ślizg z warpa niesie okręt dalej), burtą do dziobu
    const frPos = await ev(`(() => { const e = window.__wrG.fr.e, s = window.ship; const x = s.pos.x, y = s.pos.y - 1250;
      e.x = x; e.y = y; if (e.pos) { e.pos.x = x; e.pos.y = y; } e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; } e.angle = 0; e.angVel = 0;
      return { x, y }; })()`);
    await ev('window.__harness.step(4).then(() => true)');
    await camWreck(frPos, 0.5); await gameCam('window.__wrG.fr.e', 0.5);
    await shot('taran_przed', { diag: await diag('taran_przed') });
    await ev(`(() => { const s = window.ship; s.angle = -Math.PI / 2; s.angVel = 0; s.angularVelocity = 0; return true; })()`);
    for (let k = 0; k < 90; k++) {
      await ev(`(() => { const s = window.ship; const o = window.__wrG.fr; if (o && !o.e.dead) { const e = o.e; e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; } }
        s.angle = -Math.PI / 2; s.angVel = 0; if (s.vel) { s.vel.x = 0; s.vel.y = -450; } s.vx = 0; s.vy = -450; return true; })()`);
      await ev('window.__harness.step(2).then(() => true)');
      if (k % 6 === 5 && k < 60 || k % 15 === 14) {
        const ws = await camWreck(frPos, 0.5);
        const fr = await ev(`(() => { const e = window.__wrG.fr.e; return { frMartwy: !!e.dead, frWezly: e.beamHull?.body?.activeNodes ?? null }; })()`);
        if (!fr.frMartwy) await gameCam('window.__wrG.fr.e', 0.5);
        await shot(`taran_${k}`, { ...fr, wraki: ws, diag: await diag(`taran_${k}`) });
      }
    }
    await ev(`(() => { const s = window.ship; if (s.vel) { s.vel.x = 0; s.vel.y = 0; } s.vx = 0; s.vy = 0; return true; })()`);
    await ev('window.__harness.step(120).then(() => true)');
    const ws = await camWreck(frPos, 0.5);
    await shot('taran_po', { wraki: ws, frMartwy: await ev('!!window.__wrG.fr.e.dead'), diag: await diag('taran_po') });
    await ev(`(window.RenderWorkerHost?.dev({ eval: 'st.mods.models.setShipWoundLook({ skinBusy: false });' }), true)`);
  }
  if (etapy.includes('smierc')) {
    // ŚMIERĆ I ROZPAD na czterech drogach kadłubów (2026-12-09, użytkownik: „pełny model na wraku to błąd ogólny”): Bellator TN,
    // frachtowiec TN M (ruch, model z `uklad`, plik wspólny S/M/L) z odciętym dziobem, fregata TN, Reaver (pirat, własny model).
    // Rany zwykłymi trafieniami (HullBodies.impact w burtę i pokład), śmierć drogą gry (applyDamageToNPC — wrak z puli HP),
    // frachtowiec: rzaz za dziobem (dziób odpada osobną częścią), potem śmierć. Zrzuty: przed, zaraz po (2 kl.), 0,5 s, 5 s, 10 s;
    // diagnostyka egzemplarzy (sztywna bryła = pełny model) przy każdym.
    const LISTA = [
      { name: 'bellator', key: 'battleship', mode: 'friendly', dx: 2600, dy: -1400, z: 0.5 },
      { name: 'frachtowiec', key: 'freighter-large', mode: 'friendly', dx: 2600, dy: 1400, z: 0.7, rzaz: 0.32, hits: 1 },
      { name: 'fregata', key: 'frigate_pd', mode: 'friendly', dx: -2600, dy: 1400, z: 1.2 },
      { name: 'reaver', key: 'destroyer', mode: 'pirate', dx: -2600, dy: -1400, z: 1.0 }
    ];
    report.smierc = {};
    const hitG = (name, u, side, kind) => ev(`(async () => {
      const { HullBodies } = await import('/src/game/hullBodies.js');
      const e = window.__wrG[${JSON.stringify(name)}].e; if (!e?.beamHull) return { trafienie: false };
      const a = e.angle || 0, ca = Math.cos(a), sa = Math.sin(a), L = 0.5 * (e.beamHull.body.radius || 200);
      const cx = (e.pos ? e.pos.x : e.x) + ca * ${u} * L, cy = (e.pos ? e.pos.y : e.y) + sa * ${u} * L;
      const nx = -sa * ${side}, ny = ca * ${side};
      const r = HullBodies.sweep(e, cx + nx * 900, cy + ny * 900, cx - nx * 900, cy - ny * 900, 2);
      if (!r) return { trafienie: false };
      const K = ${JSON.stringify(kind)};
      const opt = K === 'armata' ? { craterRadius: 24.7 } : { craterRadius: 45 };
      const before = e.beamHull.body.activeNodes;
      // druga rana 1,5 krateru w głąb (pokład)
      const d = ${side > 0 ? 1 : 1} * (K === 'armata' ? 30 : 55);
      HullBodies.impact(e, r.worldX + nx * 2, r.worldY + ny * 2, K === 'armata' ? 2600 : 6000, { x: -nx * 900, y: -ny * 900 }, opt);
      HullBodies.impact(e, r.worldX - nx * d, r.worldY - ny * d, K === 'armata' ? 2600 : 6000, { x: -nx * 900, y: -ny * 900 }, opt);
      return { trafienie: true, zabite: before - e.beamHull.body.activeNodes }; })()`);
    for (const S of LISTA) {
      const R = report.smierc[S.name] = { spawn: await spawnAt(S.key, S.mode, S.dx, S.dy, 0, S.name) };
      if (!R.spawn.ok) continue;
      await ev(`(() => { const o = window.__wrG[${JSON.stringify(S.name)}], s = window.ship; o.x = s.pos.x + ${S.dx}; o.y = s.pos.y + ${S.dy}; o.a = 0; o.e.combatDisabled = true; return true; })()`);
      for (let i = 0; i < 40 && !await ev(`!!window.__wrG[${JSON.stringify(S.name)}].e.beamHull`); i++) await runG(S.name, 4);
      await runG(S.name, 30);
      R.trafienia = [];
      for (const [u, side, kind] of [[0.25, 1, 'armata'], [-0.3, 1, 'duzy'], [0.05, -1, 'duzy'], [-0.55, 1, 'armata']].slice(0, S.hits ?? 4)) {
        R.trafienia.push(await hitG(S.name, u, side, kind)); await runG(S.name, 6);
      }
      await runG(S.name, 60);
      const who = `window.__wrG[${JSON.stringify(S.name)}].e`;
      await gameCam(who, S.z); await shot(`smierc_${S.name}_0_ranny`, { diag: await diag(`smierc_${S.name}_0`) });
      if (S.rzaz) {
        // rzaz w poprzek kadłuba za dziobem (dziób odpada osobną częścią)
        R.rzaz = await ev(`(async () => { const { HullBodies } = await import('/src/game/hullBodies.js');
          const e = ${who}; const L = e.beamHull.body.radius || 300, n0 = e.beamHull.body.activeNodes;
          // oś kadłuba nieznana (obrót sprite'a) — rzaz próbny w czterech kierunkach od środka, pierwszy, który tnie
          for (const da of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            const a = (e.angle || 0) + da, ca = Math.cos(a), sa = Math.sin(a);
            const cx = (e.pos ? e.pos.x : e.x) + ca * L * ${1 - 2 * S.rzaz}, cy = (e.pos ? e.pos.y : e.y) + sa * L * ${1 - 2 * S.rzaz};
            HullBodies.cutSegment(e, cx + sa * 600, cy - ca * 600, cx - sa * 600, cy + ca * 600, 16);
            if ((e.beamHull?.body?.activeNodes ?? 0) < n0) return { przed: n0, po: e.beamHull?.body?.activeNodes ?? null, kier: da };
          }
          return { przed: n0, po: e.beamHull?.body?.activeNodes ?? null }; })()`);
        await ev('window.__harness.step(2).then(() => true)');
        await gameCam(who, S.z); await shot(`smierc_${S.name}_1_rzaz`, { rzaz: R.rzaz, diag: await diag(`smierc_${S.name}_rzaz`) });
        await ev('window.__harness.step(300).then(() => true)');
        const p0 = await ev(`(() => { const e = ${who}; return { x: e.pos ? e.pos.x : e.x, y: e.pos ? e.pos.y : e.y }; })()`);
        await camWreck(p0, S.z * 0.8); await shot(`smierc_${S.name}_2_rzaz_5s`, { martwy: await ev(`!!${who}.dead`), diag: await diag(`smierc_${S.name}_rzaz5`) });
      }
      const pos = await ev(`(() => { const e = ${who}; return { x: e.pos ? e.pos.x : e.x, y: e.pos ? e.pos.y : e.y, martwy: !!e.dead }; })()`);
      if (!pos.martwy) await ev(`(window.applyDamageToNPC(${who}, 1e12, 'default'), true)`);
      for (const [tag, f] of [['3_zaraz', 2], ['4_0.5s', 28], ['5_5s', 270], ['6_10s', 300]]) {
        await ev('window.__harness.step(' + f + ').then(() => true)');
        const ws = await camWreck(pos, S.z * 0.8);
        await shot(`smierc_${S.name}_${tag}`, { wraki: ws, diag: await diag(`smierc_${S.name}_${tag}`) });
      }
    }
  }
  if (etapy.includes('kula')) {
    await cam(1.3, 0, 170); await shot('kula_przed');
    let i = 0;
    for (const [dx, kind] of [[-200, 'maly'], [-60, 'armata'], [120, 'yamato'], [230, 'maly']]) {
      const r = await hit(dx, kind);
      await step(30);
      await shot(`kula_${++i}_${kind}`, { bron: kind, ...r });
    }
    // po wystygnięciu żaru (5 s) — kształt ran bez poświaty
    await step(300);
    await cam(1.3, 0, 170); await shot('kula_wystygle');
    await cam(2.6, -60, 200); await shot('kula_armata_zblizenie');
    await cam(2.0, 120, 200); await shot('kula_yamato_zblizenie');
  }
  if (etapy.includes('czystosc')) {
    // KRYTERIUM „WNĘTRZE TYLKO PRZEZ DZIURĘ” (2026-12-09): ten sam kadr z wnętrzem Wyłączone / Przekrój / znów Wyłączone;
    // różne piksele (|Δ| > 8 w kanale) POZA maską rany (kolumny martwych komórek kadłuba od dna do szczytu modelu, promień
    // 1,5 komórki w px) — dla A↔B ma być tyle co szum A↔A2 (miganie lamp, odłamki).
    await step(240);
    await cam(1.6, 40, 170);
    const shots = {};
    for (const [nazwa, v] of [['A', 'off'], ['B', 'section'], ['A2', 'off']]) {
      await gfx('wound-interior', v); await step(6);
      await shot(`czystosc_${nazwa}_${v}`);
      shots[nazwa] = join(out, report.zrzuty[report.zrzuty.length - 1].plik);
    }
    await gfx('wound-interior', 'section'); await step(6);
    const maska = await ev(`(async () => {
      const { HullBodies } = await import('/src/game/hullBodies.js');
      const e = window.__wr.e, b = e.beamHull.body, s = b.nodeStore, cs = b.cellSize;
      const z = Number(window.camera.zoom) || 1, o = { x: 0, y: 0 }, w = { x: 0, y: 0 }, out = [];
      for (let i = 0; i < s.count; i++) {
        if (s.active[i]) continue;
        const c = HullBodies.cellWorld(e, s.ix[i], s.iy[i], w); if (!c) continue;
        const p0 = window.worldToScreenInto(c.x, c.y, window.camera, { x: 0, y: 0 }, -130);
        const p1 = window.worldToScreenInto(c.x, c.y, window.camera, { x: 0, y: 0 }, 150);
        out.push([p0.x, p0.y, p1.x, p1.y]);
      }
      return { kolumny: out, r: 1.5 * cs * z, dpr: window.devicePixelRatio || 1 };
    })()`);
    const png = (f) => decodePng(readFileSync(f));
    const A = png(shots.A), B = png(shots.B), A2 = png(shots.A2);
    const Wp = A.width, Hp = A.height, ch = A.data.length / (Wp * Hp);
    const inMask = new Uint8Array(Wp * Hp);
    const r = maska.r * maska.dpr, r2 = r * r;
    for (const [x0, y0, x1, y1] of maska.kolumny) {
      const ax = x0 * maska.dpr, ay = y0 * maska.dpr, bx = x1 * maska.dpr, by = y1 * maska.dpr;
      const minX = Math.max(0, Math.floor(Math.min(ax, bx) - r)), maxX = Math.min(Wp - 1, Math.ceil(Math.max(ax, bx) + r));
      const minY = Math.max(0, Math.floor(Math.min(ay, by) - r)), maxY = Math.min(Hp - 1, Math.ceil(Math.max(ay, by) + r));
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
      for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
        const ex = x - (ax + dx * t), ey = y - (ay + dy * t);
        if (ex * ex + ey * ey <= r2) inMask[x + y * Wp] = 1;
      }
    }
    const diff = (P, Q) => { let n = 0, nIn = 0; for (let i = 0; i < Wp * Hp; i++) {
      let d = 0; for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(P.data[i * ch + c] - Q.data[i * ch + c]));
      if (d > 8) { if (inMask[i]) nIn++; else n++; } } return { pozaMaska: n, wMasce: nIn }; };
    let maskN = 0; for (let i = 0; i < Wp * Hp; i++) maskN += inMask[i];
    report.czystosc = { kolumny: maska.kolumny.length, pikseliMaski: maskN, AB: diff(A, B), AA2: diff(A, A2) };
    console.log('czystosc', JSON.stringify(report.czystosc));
  }
  if (etapy.includes('seria')) {
    // seria w jedno miejsce burty jak ogień ciągły: każde trafienie wchodzi tam, gdzie pocisk napotka metal (sweep — rana
    // pogłębia się w kadłub, każdy nowy krater w zasięgu poprzednich rozszerza pion); zrzut po wystygnięciu żaru (4 s)
    const dx = -130;
    for (let k = 1; k <= 10; k++) {
      report[`seria${k}`] = await hit(dx, 'armata');
      await step(12);
      if ([1, 2, 3, 5, 7, 10].includes(k)) {
        await step(240);
        await cam(2.4, dx, 200); await shot(`seria_${k}`, { trafien: k, ...report[`seria${k}`] });
      }
    }
  }
  if (etapy.includes('warianty')) {
    await cam(1.6, 60, 130);
    for (const v of ['section', 'dark', 'off']) { await gfx('wound-interior', v); await step(6); await shot(`wariant_wnetrze_${v}`); }
    await gfx('wound-interior', 'section');
    await gfx('weapon-wound', 'column'); await step(6); await shot('wariant_rana_slup');
    await gfx('weapon-wound', 'sphere'); await step(6); await shot('wariant_rana_kula');
  }
  if (etapy.includes('glebia')) {
    // KROK D: rany po wystygnięciu z głębią zgniotu włączoną / wyłączoną na tej samej klatce (płatki, postrzępienie)
    await cam(2.6, -60, 200); await gfx('wound-depth', 'on'); await step(6); await shot('glebia_armata_wl');
    await gfx('wound-depth', 'off'); await step(6); await shot('glebia_armata_wyl');
    await cam(2.0, 120, 200); await gfx('wound-depth', 'on'); await step(6); await shot('glebia_yamato_wl');
    await gfx('wound-depth', 'off'); await step(6); await shot('glebia_yamato_wyl');
    await gfx('wound-depth', 'on'); await step(6);
  }
  if (etapy.includes('zgniot')) {
    // KROK D: taran — drugi Bellator wjeżdża dziobem w burtę pierwszego (cel przypięty, taranujący pchany stałą prędkością);
    // seria klatek w trakcie zgniotu (drgania), potem zbliżenie po zatrzymaniu
    report.zgniot = await ev(`(() => {
      const base = window.__wr.e;
      const r = window.spawnCallInShip('battleship', { mode: 'friendly', spawnPos: { x: base.x + 60, y: base.y + 900 }, spawnAngle: -Math.PI / 2 });
      const e = Array.isArray(r) ? r[0] : r; if (!e) return { ok: false };
      e.combatDisabled = true; window.__wr.taran = { e, x: base.x + 60, y: base.y + 900 };
      return { ok: true };
    })()`);
    const pinT = (vy) => `(() => { const o = window.__wr.taran; if (!o) return false; const e = o.e;
      ${vy === null ? 'e.x = o.x; e.y = o.y; if (e.pos) { e.pos.x = o.x; e.pos.y = o.y; } e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; }'
        : `e.x = o.x; if (e.pos) e.pos.x = o.x; e.vx = 0; e.vy = ${vy}; if (e.vel) { e.vel.x = 0; e.vel.y = ${vy}; } o.y = e.pos ? e.pos.y : e.y;`}
      e.angle = -Math.PI / 2; e.angVel = 0; e.angularVelocity = 0; return true; })()`;
    for (let i = 0; i < 60; i++) { await ev(pinT(null)); await step(2); if (await ev('!!window.__wr.taran?.e?.beamHull')) break; }
    await cam(1.0, 60, 330);
    await gfx('wound-depth', 'on');
    for (let k = 0; k < 75; k++) {
      await ev(pinT(-350)); await step(2);
      if (k >= 45 && k % 5 === 0) await shot(`zgniot_klatka_${k}`, { taran: await ev('(() => { const e = window.__wr.taran.e; return { y: +(e.pos ? e.pos.y : e.y).toFixed(1), wezlyCelu: window.__wr.e.beamHull?.body?.activeNodes }; })()') });
    }
    for (let i = 0; i < 30; i++) { await ev(pinT(null)); await step(2); }
    await cam(1.8, 60, 220); await shot('zgniot_wl');
    await gfx('wound-depth', 'off'); await step(6); await shot('zgniot_wyl');
    await gfx('wound-depth', 'on'); await step(6);
    await ev('window.toggleCameraTilt ? window.toggleCameraTilt() : null'); await step(6);
    await cam(1.8, 60, 220); await shot('zgniot_zgory_wl');
    await gfx('wound-depth', 'off'); await step(6); await shot('zgniot_zgory_wyl');
    await gfx('wound-depth', 'on'); await step(6);
    await ev('window.toggleCameraTilt ? window.toggleCameraTilt() : null'); await step(6);
  }
  if (etapy.includes('koszt')) {
    // KOSZT KLATKI: trzy uszkodzone Bellatory w kadrze (każdy kilka trafień w burtę), gra w pauzie, obraz biegnie —
    // mediana Core3D.gpuFrameMs (worker: kanał zwrotny) dla wariantów wnętrza ran naprzemiennie (A/B/C, dwa okrążenia)
    report.koszt = { ustawienie: await ev(`(async () => {
      const { HullBodies } = await import('/src/game/hullBodies.js');
      const s = window.ship, base = window.__wr.e; const list = [base];
      for (const dy of [-700, 700]) {
        const r = window.spawnCallInShip('battleship', { mode: 'friendly', spawnPos: { x: base.x, y: base.y + dy }, spawnAngle: 0 });
        const e = Array.isArray(r) ? r[0] : r; if (e) { e.combatDisabled = true; list.push(e); }
      }
      window.__wr.inne = list.slice(1).map((e, i) => ({ e, x: base.x, y: base.y + (i ? 700 : -700) }));
      return list.length;
    })()`) };
    const pinAll = `(() => { for (const o of window.__wr.inne || []) { const e = o.e; e.x = o.x; e.y = o.y; if (e.pos) { e.pos.x = o.x; e.pos.y = o.y; } e.vx = 0; e.vy = 0; if (e.vel) { e.vel.x = 0; e.vel.y = 0; } e.angle = 0; e.angVel = 0; e.angularVelocity = 0; } return true; })()`;
    for (let i = 0; i < 60; i++) { await ev(pinAll); await step(2); if (await ev('(window.__wr.inne || []).every((o) => o.e.beamHull)')) break; }
    report.koszt.trafienia = await ev(`(async () => {
      const { HullBodies } = await import('/src/game/hullBodies.js');
      let n = 0;
      for (const o of window.__wr.inne) {
        const e = o.e;
        for (const [dx, cr] of [[-200, 24.7], [-40, 60], [120, 24.7], [220, 40]]) {
          const r = HullBodies.sweep(e, e.x + dx, e.y + 600, e.x + dx, e.y - 600, 2);
          if (r) { HullBodies.impact(e, r.worldX, r.worldY + 2, 6000, { x: 0, y: -900 }, { craterRadius: cr }); n++; }
        }
      }
      return n;
    })()`);
    for (let i = 0; i < 150; i++) { await ev(pinAll); await step(2); }
    // z bliska (LOD0 — tylko tam działa głębia zgniotu): uszkodzony Bellator nad przypiętym, cały w kadrze
    await cam(1.6, 0, -700);
    await shot('koszt_kadr');
    await ev('(() => { window.__setGamePaused?.(true); window.__harness.hold(false); return true; })()');
    const gpu = () => ev(`new Promise((res) => {
      const host = window.RenderWorkerHost, C = window.Core3D;
      const read = () => host && host.stats ? { n: host.stats[2], ms: host.stats[0] } : { n: C.gpuFrameSamples, ms: C.gpuFrameMs };
      const outv = []; let last = read().n;
      const id = setInterval(() => { const r = read(); if (r.n !== last) { last = r.n; if (r.ms > 0) outv.push(r.ms); } }, 20);
      setTimeout(() => { clearInterval(id); outv.sort((a, b) => a - b);
        const q = (f) => outv.length ? +outv[Math.min(outv.length - 1, Math.floor(f * outv.length))].toFixed(3) : null;
        res({ probek: outv.length, med: q(0.5), p90: q(0.9) }); }, 4000);
    })`, 30000);
    report.koszt.pomiary = [];
    const WAR = [['off', 'off'], ['dark', 'off'], ['section', 'off'], ['section', 'on']];
    for (let round = 0; round < 2; round++) {
      for (const [v, dep] of WAR) {
        await gfx('wound-interior', v); await gfx('wound-depth', dep);
        await sleep(1500);
        const g = await gpu();
        report.koszt.pomiary.push({ wariant: v, glebia: dep, ...g });
        console.log('koszt', v, 'głębia', dep, JSON.stringify(g));
      }
    }
    await gfx('wound-interior', 'section'); await gfx('wound-depth', 'on');
    await ev('(() => { window.__harness.hold(true); window.__setGamePaused?.(false); return true; })()');
  }
  if (etapy.includes('przekroj')) {
    // okręt obrócony dziobem w dół kadru (π/2): ściana cięcia rufowej połowy patrzy na kamerę pochyloną
    await ev('(() => { window.__wr.a = Math.PI / 2; return true; })()');
    await step(10);
    // rzaz w poprzek kadłuba w połowie (dwie połowy jak po taranie; rzaz = cała wysokość)
    report.przeciecie = await ev(`(async () => {
      const { HullBodies } = await import('/src/game/hullBodies.js');
      const e = window.__wr.e; const a = e.angle || 0, ca = Math.cos(a), sa = Math.sin(a);
      const cx = (e.pos ? e.pos.x : e.x) - ca * 40, cy = (e.pos ? e.pos.y : e.y) - sa * 40;
      const before = e.beamHull.body.activeNodes;
      HullBodies.cutSegment(e, cx + sa * 400, cy - ca * 400, cx - sa * 400, cy + ca * 400, 16);
      return { zabite: before - (e.beamHull?.body?.activeNodes || 0) };
    })()`);
    await step(40);
    // połowy rozsunięte (rufowa — wrak rodu — o 260 j. w stronę rufy), żar przekroju stygnie 5 s
    report.rozsuniecie = await ev(`(() => {
      const e = window.__wr.e, key = e.beamHull?.dmgKey;
      const list = (window.wrecks || []).filter((w) => w?.beamHull?.dmgKey === key);
      // rozsunięcie wzdłuż osi okrętu (dziób w dół kadru: oś y gry)
      for (const w of list) { const dy = (w.y - e.y) < 0 ? -260 : 260; w.y += dy; if (w.pos) w.pos.y = w.y; w.vx = 0; w.vy = 0; if (w.vel) { w.vel.x = 0; w.vel.y = 0; } w.angVel = 0; w.angularVelocity = 0; }
      window.__wr.wrecks = list.map((w) => ({ w, x: w.x, y: w.y, a: w.angle }));
      return { wraki: list.length };
    })()`);
    // dym i żar przekroju stygną (12 s)
    await step(720);
    await cam(0.9, -40, 0); await shot('przekroj_calosc');
    // rufowa połowa: ściana cięcia do kamery; dziobowa: cięcie widać od góry (dawne „podłogi”)
    await cam(2.2, -300, 0); await shot('przekroj_zblizenie');
    await cam(2.2, 220, 0); await shot('przekroj_zblizenie_dziob');
    await cam(2.2, -300, 0);
    await gfx('wound-interior', 'dark'); await step(6); await shot('przekroj_zblizenie_ciemne');
    await gfx('wound-interior', 'off'); await step(6); await shot('przekroj_zblizenie_dawny');
    await gfx('wound-interior', 'section');
  }
  if (etapy.includes('zgory')) {
    report.zgory = await ev('window.toggleCameraTilt ? window.toggleCameraTilt() : null');
    await step(6);
    await cam(1.3, 0, 120); await shot('zgory_burta');
    await cam(2.0, -40, 0); await shot('zgory_przekroj');
    await ev('window.toggleCameraTilt ? window.toggleCameraTilt() : null');
  }
  await ev('window.__harness.step(60).then(() => true)');
  await sleep(1200);
  report.syncKoniec = { strona: await syncPage(), worker: syncWorker() };
  console.log('sync start strona', report.syncStart.strona.length, 'worker', report.syncStart.worker.length, '| koniec strona', report.syncKoniec.strona.length, 'worker', report.syncKoniec.worker.length);
  for (const l of [...report.syncKoniec.strona, ...report.syncKoniec.worker]) console.log('   sync:', l);
  report.bledy = logs.errors().filter((l) => !/favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/.test(l)).slice(0, 40);
  report.bledyWorkera = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 20);
  report.wnetrzeLog = [...logs.all(), ...workerLogs].filter((l) => /wnętrze|statki GLB/.test(l)).slice(0, 20);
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
