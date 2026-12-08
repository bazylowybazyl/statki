// MYŚLIWCE — PILOTOWANIE PRZEZ GRACZA w PRAWDZIWEJ grze (prototyp; blok „PILOTOWANIE MYŚLIWCA” w index.html, reguła
// `mysliwce`). Vite z tego katalogu + headless Chrome z WebGPU (CDP), gra swobodna z `?dev`, zegar krokowy harnessu
// (kroki tylko `__harness.step()`), mgła wojny wyłączona. Scena jak etap `bitwa` narzędzia obrazu
// (`mysliwce-obraz-gra.mjs`): okręt gracza nieśmiertelny w pustce między Wenus a Ziemią, piracki pancernik 3,6 km
// przed nim, pirackie myśliwce i przechwytujące dalej. Wejście gracza — PRAWDZIWE zdarzenia CDP (`Input.dispatchKeyEvent`,
// `Input.dispatchMouseEvent`), nie wywołania funkcji gry. Punkty (każdy = sprawdzenie w raporcie + zrzut):
//   1 start bez błędów konsoli · 2 Z — start eskadr gracza · 3 Backspace — przejęcie sterów (View3D 'pilot') ·
//   4 kursor w prawo — skręt, kamera za nosem, maszyna w kadrze; kursor w środek — skręt wygasa ·
//   5 kursor nad / pod środkiem — wznoszenie / opadanie, |z| ≤ 560 · 6 E trzymane — beczka (seria 4 zrzutów) ·
//   7 D — unik w prawo, drugi D od razu — odmowa (przerwa) · 8 W / S i kółko — dźwignia ciągu ·
//   9 LPM — działko maszyny, okręt bez wejścia lotu i bez ognia z LPM · 10 PPM — rakieta / torpeda / bomba ·
//   11 Backspace — powrót na okręt (mózg maszyny, kamera gry, W rusza okręt) · 12 pipeline'y sync od przejęcia (strona
//   i worker) — ma być 0 · 13 błędy konsoli w całym przebiegu.
// Każdy krok fizyki próbkowany w stronie (pętla `__harness.step(1)` w jednym wywołaniu CDP): kurs, ω, z, vz, manewr,
// prędkość, dźwignia, kamera pilota, miejsce maszyny na ekranie, pociski maszyny i okrętu, wejście lotu okrętu.
// Wynik w --out (domyślnie .tmp/pilot/gra/<tryb>): raport.json + zrzuty PNG. Gra użytkownika albo cudzy harness w tle —
// przerwanie przed startem (kod 3; `--czekaj <min>` — czekanie co 90 s). Limit czasu przebiegu `--limit` [min]
// (domyślnie 15; kod 2).
//   node scripts/webgpu/mysliwce-pilot-gra.mjs [--query renderWorker=1] [--out .tmp/pilot/gra/<tryb>] [--port 5477] [--czekaj 15] [--mgla 1]
import { readFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo, writeJson, sleep } from './wspolne.mjs';
import { gryUzytkownika, obceProcesy } from './sondaGpuWorkera.mjs';

const args = parseArgs();
const QUERY = String(args.query || '').replace(/^[?&]+/, '');
const TRYB_Z_ADRESU = /renderWorker=1/.test(QUERY) ? 'worker' : 'off';
const out = resolve(repo, args.out || join('.tmp/pilot/gra', TRYB_Z_ADRESU));
mkdirSync(out, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
const VW = 1600, VH = 900, CX = VW / 2, CY = VH / 2;
// `--mgla 1` — przebieg z mgłą wojny (domyślnie wyłączona: punkty sprawdzają sterowanie i broń, nie czujniki). Zrzuty
// z mgłą pokazują niebo i horyzont w kamerze pilota (mgła leży na płaszczyźnie gry, niebo ma zostać czyste).
const MGLA = String(args.mgla || '') === '1';

// `--czekaj <min>` — zajęty komputer: sprawdzanie co 90 s, start od razu po zwolnieniu (najwyżej tyle minut).
{
  const until = Date.now() + Number(args.czekaj || 0) * 60000;
  for (;;) {
    const gry = await gryUzytkownika();
    const obce = await obceProcesy();
    if (!gry.length && !obce.length) break;
    if (Date.now() + 90000 > until) {
      console.error('Przerwane: gra użytkownika albo cudzy harness w tle —', JSON.stringify({ gry, obce: obce.map((o) => o.cmd) }));
      process.exit(3);
    }
    console.log(new Date().toTimeString().slice(0, 8), 'zajęte —', JSON.stringify({ gry, n: obce.length, node: obce.filter((o) => /node/.test(o.cmd)).map((o) => o.cmd.slice(0, 90)) }));
    await sleep(90000);
  }
}

const { server, base } = await startVite(Number(args.port || 5477));
const chrome = await startChrome({ width: VW, height: VH });
const guard = setTimeout(async () => {
  console.error('LIMIT CZASU PRZEBIEGU');
  try { await chrome.close(); } catch {}
  try { await server.close(); } catch {}
  process.exit(2);
}, Number(args.limit || 15) * 60000);
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 180000) => evaluate(cdp, e, t);
const report = { query: QUERY, punkty: {} };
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

let WORKER = false;
async function waitGame(seconds) {
  let left = Math.max(1, Math.round(seconds * 60));
  while (left > 0) {
    const n = Math.min(120, left);
    await ev(`window.__harness.step(${n}).then(() => true)`, 600000);
    left -= n;
  }
}
async function settle() {
  await ev('window.__harness.frames(3).then(() => true)');
  if (WORKER) { await sleep(350); await ev('window.__harness.frames(3).then(() => true)'); await sleep(250); }
}
const shots = [];
async function snap(name) {
  await settle();
  const f = join(out, name);
  await screenshotPng(cdp, f);
  shots.push(f);
  return f;
}
// --- wejście przez CDP ---------------------------------------------------------------------------------------------
const KEYS = {
  Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
  Z: { key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, text: 'z' },
  E: { key: 'e', code: 'KeyE', windowsVirtualKeyCode: 69, text: 'e' },
  D: { key: 'd', code: 'KeyD', windowsVirtualKeyCode: 68, text: 'd' },
  W: { key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87, text: 'w' },
  S: { key: 's', code: 'KeyS', windowsVirtualKeyCode: 83, text: 's' }
};
const keyDown = (k) => cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...KEYS[k] });
const keyUp = (k) => { const { text, ...rest } = KEYS[k]; void text; return cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...rest }); };
const press = async (k) => { await keyDown(k); await keyUp(k); };
let mouseX = CX, mouseY = CY;
const mouseTo = (x, y) => { mouseX = x; mouseY = y; return cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' }); };
const mouseBtn = (type, button) => cdp.send('Input.dispatchMouseEvent', { type, x: mouseX, y: mouseY, button,
  buttons: type === 'mousePressed' ? (button === 'left' ? 1 : 2) : 0, clickCount: 1 });
const wheel = (dy) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mouseX, y: mouseY, deltaX: 0, deltaY: dy });

// Próbnik w stronie: n kroków fizyki po jednym, po każdym rekord stanu maszyny pilota (albo `window.__plCraft` po wyjściu).
const SAMPLER = `(() => {
  const V = window.View3D;
  const scr = { x: 0, y: 0, depth: 0, scale: 0, visible: false };
  window.__plSeen = window.__plSeen || new Set();
  window.__plShipSeen = window.__plShipSeen || new Set();
  window.__plSample = (c) => {
    const P = window.FighterPilot, s = window.ship;
    let craftShots = 0, shipShots = 0;
    for (const b of window.bullets) {
      if (!b) continue;
      if (c && b.source === c && !window.__plSeen.has(b.serial)) { window.__plSeen.add(b.serial); craftShots++; }
      if (b.source === s && !window.__plShipSeen.has(b.serial)) { window.__plShipSeen.add(b.serial); shipShots++; }
    }
    let sx = NaN, sy = NaN, vis = false;
    if (c && V && V.active) { const p = V.project(c.x, c.y, c.z || 0, scr); sx = p.x; sy = p.y; vis = p.depth > V.near; }
    const ti = s.thrusterInput || {};
    const vx = c ? +c.vx || 0 : 0, vy = c ? +c.vy || 0 : 0, vz = c ? +c.vz || 0 : 0;
    return c ? { a: c.angle, w: +c.__flOmega || 0, x: c.x, y: c.y, z: +c.z || 0, vz, v: Math.sqrt(vx * vx + vy * vy + vz * vz),
      vh: Math.sqrt(vx * vx + vy * vy), mvK: c.__mvK || 0, mvT: +c.__mvT || 0, mvDcd: +c.__mvDcd || 0, mvCd: +c.__mvCd || 0,
      thr: P.state.throttle, camYaw: P.camera.yaw, sx, sy, vis, viewMode: V ? V.mode : null, viewOn: V ? V.active : null,
      gunCD: +c.gunCD || 0, msl: c.mslAmmo, craftShots, shipShots, active: P.active,
      shipIn: { main: ti.main || 0, retro: ti.retro || 0, torque: ti.torque || 0, l: ti.leftSide || 0, r: ti.rightSide || 0 },
      shipV: Math.hypot(s.vel?.x || 0, s.vel?.y || 0) } : null;
  };
  window.__plRun = async (n) => {
    const rows = [];
    for (let i = 0; i < n; i++) {
      await window.__harness.step(1);
      rows.push(window.__plSample(window.FighterPilot.craft || window.__plCraft));
    }
    return rows;
  };
  return true;
})()`;
const run = (n) => ev(`window.__plRun(${n})`, 600000);
const unwrap = (rows) => { const out = []; let off = 0, prev = null;
  for (const r of rows) { if (!r) continue; let a = r.a + off; if (prev !== null) { while (a - prev > Math.PI) { off -= 2 * Math.PI; a -= 2 * Math.PI; } while (a - prev < -Math.PI) { off += 2 * Math.PI; a += 2 * Math.PI; } } out.push(a); prev = a; }
  return out; };
const r1 = (v, k = 1) => (Number.isFinite(v) ? +v.toFixed(k) : v);
const deg = (v) => r1(v * 180 / Math.PI, 1);
const check = (key, ok, data) => { report.punkty[key] = { ok: !!ok, ...data }; console.log(ok ? 'OK  ' : 'BŁĄD', key, JSON.stringify(data).slice(0, 400)); };

try {
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0'); localStorage.setItem('sc_fog_of_war', '${MGLA ? 1 : 0}');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed9107};\n${INJECT}` });
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1${QUERY ? '&' + QUERY : ''}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.DevScene)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30", 300000, 400)) throw new Error('gra nie ruszyła');
  report.tryb = await ev('window.RenderWorkerHost ? "worker" : "off"');
  WORKER = report.tryb === 'worker';
  if (WORKER) await sleep(4000);
  await ev('window.__harness.hold(true)');
  await ev('window.DevScene.preloadHullSprites()');
  console.log('tryb', report.tryb, '| query', QUERY || '-', '| wynik', out);
  report.bledyPoStarcie = logs.errors().filter((l) => !/favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/.test(l)).slice(0, 30);
  report.bledyWorkeraPoStarcie = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 30);

  // --- 1. scena: pustka, okręt nieśmiertelny, hangary, piracki pancernik i maszyny piratów ---------------------
  report.scena = await ev(`(() => {
    const pl = (window.planets || []).map((p) => ({ x: p.x ?? p.pos?.x, y: p.y ?? p.pos?.y, n: p.name || p.id })).filter((p) => Number.isFinite(p.x));
    const sun = window.SUN || { x: 0, y: 0 };
    const rOf = (re) => { const p = pl.find((q) => re.test(String(q.n))); return p ? Math.hypot(p.x - sun.x, p.y - sun.y) : NaN; };
    const R = (rOf(/venus|wenus/i) + rOf(/earth|ziemia/i)) / 2;
    let best = null;
    for (let k = 0; k < 96; k++) {
      const a = (k / 96) * Math.PI * 2, x = sun.x + Math.cos(a) * R, y = sun.y + Math.sin(a) * R;
      let dmin = Infinity; for (const p of pl) dmin = Math.min(dmin, Math.hypot(p.x - x, p.y - y));
      if (!best || dmin > best.dmin) best = { x, y, dmin };
    }
    window.DevScene.teleport(best.x, best.y, -Math.PI / 2); window.DevScene.syncCamera();
    window.__plGod = setInterval(() => {
      const s = window.ship; if (s && !s.destroyed) { if (s.hull) s.hull.val = s.hull.max; if (s.shield) s.shield.val = s.shield.max; }
      for (const n of window.npcs || []) if (n && !n.dead && n.__e2Keep) { n.hp = n.maxHp; if (n.shield) n.shield.val = n.shield.max; }
    }, 150);
    let hangars = window.getPlayerHangarTubes().length;
    if (!hangars) {
      const id = Object.keys(window.PlayerFit.presets).find((k) => window.PlayerFit.presets[k].start) || Object.keys(window.PlayerFit.presets)[0];
      window.Game.player.credits = 1e9;
      window.PlayerFit.apply(window.PlayerFit.plan(id, 'buy'));
      hangars = window.getPlayerHangarTubes().length;
    }
    return { hangars, x: Math.round(window.ship.pos.x), y: Math.round(window.ship.pos.y), kadlub: window.ship.hullId || window.ship.type || null };
  })()`);
  await waitGame(1);
  report.scena.bitwa = await ev(`(() => {
    const s = window.ship, a = s.angle, c = Math.cos(a), n = Math.sin(a);
    const at = (f, sd) => ({ x: s.pos.x + c * f - n * sd, y: s.pos.y + n * f + c * sd });
    const tpos = at(3600, 0);
    const tgt = [].concat(window.spawnCallInShip('battleship', { mode: 'pirate', spawnPos: tpos, pos: tpos, spawnAngle: a + Math.PI / 2 }) || [])[0];
    // pancernik nieśmiertelny (eskadry gracza i okręt biją go przez cały przebieg; odnowienie co 150 ms czasu ściany
    // nie nadąża za krokami harnessu) — cel dolotu, rakiety i działka maszyny pilota
    if (tgt) { tgt.__e2Keep = true; tgt.maxHp = 1e9; tgt.hp = 1e9; }
    window.__plTarget = tgt || null;
    const put = (key, mode, pos, ang) => { const r = [].concat(window.spawnCallInShip(key, { mode, spawnPos: pos, pos, spawnAngle: ang }) || []);
      for (const e of r) e.__e2Keep = true; return r.length; };
    const piraci = put('interceptor', 'pirate', at(6000, -1500), a + Math.PI) + put('fighter', 'pirate', at(6400, 1500), a + Math.PI);
    return { cel: tgt ? tgt.type : null, piraci };
  })()`);
  await waitGame(1.5);
  await ev(SAMPLER);
  await mouseTo(CX, CY);
  await snap('start.png');
  check('1_start', report.bledyPoStarcie.length === 0 && report.bledyWorkeraPoStarcie.length === 0,
    { bledyStrony: report.bledyPoStarcie.length, bledyWorkera: report.bledyWorkeraPoStarcie.length, scena: report.scena });

  // --- 2. Z — start eskadr gracza z hangarów ---------------------------------------------------------------------
  const airborne = `(() => { const l = (window.SQUAD && window.SQUAD.list) || []; return l.filter((f) => f && !f.dead && f.fighter === true && !f.__landed).length; })()`;
  const sqBefore = await ev(airborne);
  await press('Z');
  await waitGame(0.5);
  let zDroga = 'klawisz Z (CDP)';
  if (!(await ev(airborne) > 0) && !(await ev('!!window.isFighterLaunchInProgress?.()'))) {
    zDroga = 'launchMountedFighterSquadrons() — Z nie zadziałał';
    await ev('(() => { window.launchMountedFighterSquadrons(); return true; })()');
  }
  await waitGame(4);
  await ev(`(() => { for (const f of (window.SQUAD && window.SQUAD.list) || []) f.__e2Keep = true; return true; })()`);
  const sq = await ev(`(() => { const l = ((window.SQUAD && window.SQUAD.list) || []).filter((f) => f && !f.dead && f.fighter === true && !f.__landed);
    const r = {}; for (const f of l) r[f.fighterDoctrine] = (r[f.fighterDoctrine] || 0) + 1; return { wPowietrzu: l.length, rodzaje: r }; })()`);
  await snap('start-eskadr.png');
  check('2_start_eskadr', sq.wPowietrzu > 0 && zDroga.startsWith('klawisz'), { przed: sqBefore, ...sq, droga: zDroga });

  // --- 3. Backspace — przejęcie sterów -----------------------------------------------------------------------------
  await mouseTo(CX, CY);
  const pipesAt0 = await ev('window.__harness.pipes.n');
  const syncAt0 = syncWorker().length;
  await press('Backspace');
  await ev('window.__harness.step(1).then(() => true)');
  await ev('window.__harness.frames(2).then(() => true)');
  const take = await ev(`(() => { const P = window.FighterPilot, c = P.craft, V = window.View3D;
    if (c) { window.__plCraft = c; c.__e2Keep = true; c.maxHp = 1e9; c.hp = 1e9; }
    return { active: P.active, craft: !!c, mojaMaszyna: !!(c && (window.SQUAD.list || []).includes(c)), fighter: c ? c.fighter === true : null,
      doktryna: c ? c.fighterDoctrine : null, bron: c ? c.gun : null, rakieta: c ? (c.msl || null) : null, mslAmmo: c ? c.mslAmmo : null,
      pilotPlayer: c ? c.__pilotPlayer : null, aiPilota: c ? String(c.ai).includes('runPilotedFighterTick') : null,
      viewActive: V.active, viewMode: V.mode, pending: P.pending }; })()`);
  await snap('przejecie.png');
  check('3_przejecie', take.active && take.mojaMaszyna && take.fighter && take.viewActive && take.viewMode === 'pilot', take);
  if (!take.active) throw new Error('przejęcie sterów się nie udało — dalsze punkty bez sensu');
  report.maszyna = take;

  // --- 4. skręt w prawo ---------------------------------------------------------------------------------------------
  await run(20);
  await mouseTo(CX + VW * 0.25, CY);
  const turn = await run(90);
  await snap('skret.png');
  const ua = unwrap(turn);
  const camYaw = unwrap(turn.map((r) => ({ a: r.camYaw })));
  const inFrame = turn.filter((r) => r.vis && r.sx >= 0 && r.sx <= VW && r.sy >= 0 && r.sy <= VH).length;
  await mouseTo(CX, CY);
  const calm = await run(90);
  const wEnd = calm.slice(-10).map((r) => Math.abs(r.w));
  const turnD = { zmianaKursu_deg: deg(ua[ua.length - 1] - ua[0]), zmianaKameryYaw_deg: deg(camYaw[camYaw.length - 1] - camYaw[0]),
    rozjazdKameraNos_deg_koniec: deg(camYaw[camYaw.length - 1] - ua[ua.length - 1]), wKadrze: `${inFrame}/${turn.length}`,
    maszynaNaEkranie_koniec: { x: r1(turn[turn.length - 1].sx), y: r1(turn[turn.length - 1].sy) },
    omegaMax_degs: deg(Math.max(...turn.map((r) => Math.abs(r.w)))), omegaPoPowrocie_degs: deg(Math.max(...wEnd)),
    kursPoPowrocie_zmiana_deg: deg(unwrap(calm).at(-1) - unwrap(calm)[0]),
    // kursor w środku kadru = „lot prosto”: czy maszyna trzyma wysokość (z na początku skrętu, na końcu skrętu, po 1,5 s w środku)
    zSkretIPowrot: [r1(turn[0].z), r1(turn.at(-1).z), r1(calm.at(-1).z)], vzPoPowrocie: r1(calm.at(-1).vz) };
  check('4_skret', turnD.zmianaKursu_deg > 10 && turnD.zmianaKameryYaw_deg > 5 && inFrame === turn.length && turnD.omegaPoPowrocie_degs < 3, turnD);

  // --- 5. wznoszenie / opadanie ------------------------------------------------------------------------------------
  const z0 = calm.at(-1).z;
  await mouseTo(CX, CY - VH * 0.28);
  const up = await run(120);
  await snap('wznoszenie.png');
  await mouseTo(CX, CY + VH * 0.28);
  const down = await run(200);
  await snap('opadanie.png');
  await mouseTo(CX, CY);
  const lvl = await run(60);
  const allZ = [...up, ...down, ...lvl].map((r) => r.z);
  const climbD = { zStart: r1(z0), zPoWznoszeniu: r1(up.at(-1).z), zMaxW: r1(Math.max(...up.map((r) => r.z))), zPoOpadaniu: r1(down.at(-1).z),
    zMin: r1(Math.min(...allZ)), zMax: r1(Math.max(...allZ)), maxAbsZ: r1(Math.max(...allZ.map(Math.abs))),
    vzMaxW: r1(Math.max(...up.map((r) => r.vz))), vzMinO: r1(Math.min(...down.map((r) => r.vz))),
    wKadrze: `${[...up, ...down].filter((r) => r.vis && r.sx >= 0 && r.sx <= VW && r.sy >= 0 && r.sy <= VH).length}/${up.length + down.length}`,
    zPoWyrownaniu: r1(lvl.at(-1).z), vzPoWyrownaniu: r1(lvl.at(-1).vz) };
  check('5_wznoszenie', up.at(-1).z > z0 + 30 && down.at(-1).z < up.at(-1).z - 30 && climbD.maxAbsZ <= 560.5, climbD);

  // --- 6. beczka (E trzymane) --------------------------------------------------------------------------------------
  const a6 = (await run(1))[0];
  await keyDown('E');
  const roll = [];
  for (let i = 1; i <= 4; i++) {
    roll.push(...await run(12));
    await snap(`beczka-${i}.png`);
  }
  roll.push(...await run(12));
  await keyUp('E');
  const after = await run(90);
  const rollAll = [...roll, ...after];
  let starts = 0, prevK = a6.mvK;
  const segs = [];
  let segStart = -1;
  rollAll.forEach((r, i) => { if (r.mvK === 1 && prevK !== 1) { starts++; segStart = i; } if (r.mvK !== 1 && prevK === 1 && segStart >= 0) { segs.push((i - segStart) / 60); segStart = -1; } prevK = r.mvK; });
  const endIdx = rollAll.findIndex((r, i) => i >= roll.length && r.mvK === 0);
  const ra = unwrap(rollAll);
  const rollD = { mvK_poWcisnieciu: roll[0].mvK, mvDur_s: await ev('window.__plCraft.__mvDur'), startowBeczki: starts, czasyBeczek_s: segs.map((s) => r1(s, 2)),
    koniecManewruPoPuszczeniu_s: endIdx >= 0 ? r1((endIdx - roll.length) / 60, 2) : null, mvK_koniec: after.at(-1).mvK,
    kursPrzed_deg: deg(a6.a), kursPo_deg: deg(after.at(-1).a), zmianaKursu_deg: deg(ra.at(-1) - ra[0]),
    zZakres: [r1(Math.min(...rollAll.map((r) => r.z))), r1(Math.max(...rollAll.map((r) => r.z)))],
    ekranZakres: { x: [r1(Math.min(...roll.map((r) => r.sx))), r1(Math.max(...roll.map((r) => r.sx)))], y: [r1(Math.min(...roll.map((r) => r.sy))), r1(Math.max(...roll.map((r) => r.sy)))] } };
  check('6_beczka', roll.some((r) => r.mvK === 1) && after.at(-1).mvK === 0 && Math.abs(rollD.zmianaKursu_deg) < 15, rollD);

  // --- 7. unik (D), drugi D od razu — odmowa -----------------------------------------------------------------------
  await run(30);
  const b7 = (await run(1))[0];
  await press('D');
  const dodge1 = await run(3);
  await press('D');
  const dodge2 = await run(9);
  await snap('unik.png');   // w połowie uniku (przechył bryły, przesunięcie w bok)
  const dodge3 = await run(108);
  const dodge = [...dodge1, ...dodge2, ...dodge3];
  let dStarts = 0, pd = b7.mvDcd;
  for (const r of dodge) { if (r.mvDcd > pd + 0.5) dStarts++; pd = r.mvDcd; }
  // przesunięcie w bok względem toru prostego z kursu przed unikiem (oś w prawo = kurs + 90°, kąt rośnie zgodnie z ruchem wskazówek)
  const hx = Math.cos(b7.a), hy = Math.sin(b7.a), lx = -hy, ly = hx;
  const lat = dodge.slice(0, 30).map((r) => (r.x - b7.x) * lx + (r.y - b7.y) * ly);
  const dodgeD = { mvK_poD: dodge1[0].mvK, startowUniku_w2s: dStarts, przerwaPoUniku_s: r1(dodge1[0].mvDcd, 2),
    przesuniecieWBok_po0_5s: r1(lat[lat.length - 1]), predkoscPrzed: r1(b7.v), predkoscMinWUniku: r1(Math.min(...dodge.slice(0, 25).map((r) => r.v))),
    predkoscPo2s: r1(dodge.at(-1).v), czasUniku_s: r1(dodge.findIndex((r) => r.mvK !== 2) / 60, 2) };
  check('7_unik', dodge1[0].mvK === 2 && dStarts === 1 && dodgeD.przesuniecieWBok_po0_5s > 0 && dodgeD.predkoscMinWUniku < dodgeD.predkoscPrzed, dodgeD);

  // --- 8. dźwignia ciągu: W, S, kółko ----------------------------------------------------------------------------
  // najpierw w dół (S), żeby W miało dokąd rosnąć
  const t0 = (await run(1))[0];
  await keyDown('S');
  const sRows = await run(40);
  await keyUp('S');
  const sAfter = await run(60);
  await keyDown('W');
  const wRows = await run(40);
  await keyUp('W');
  const wAfter = await run(90);
  await wheel(100);   // w dół — ciąg −10%
  const wh1 = await run(2);
  await wheel(-100);
  await wheel(-100);
  const wh2 = await run(2);
  const thrD = { start: r1(t0.thr, 3), poS: r1(sRows.at(-1).thr, 3), predkoscPoS: r1(sAfter.at(-1).v), poW: r1(wRows.at(-1).thr, 3), predkoscPoW: r1(wAfter.at(-1).v),
    kolkoWDol: r1(wh1.at(-1).thr - wAfter.at(-1).thr, 3), kolkoWGore2x: r1(wh2.at(-1).thr - wh1.at(-1).thr, 3),
    okretWejscieW: wRows.some((r) => r.shipIn.main > 0 || r.shipIn.retro > 0 || r.shipIn.torque !== 0) };
  check('8_ciag', thrD.poS < thrD.start && thrD.poW > thrD.poS && thrD.predkoscPoW > thrD.predkoscPoS && thrD.kolkoWDol < 0 && thrD.kolkoWGore2x > 0 && !thrD.okretWejscieW, thrD);

  // --- dolot do pirackiego pancernika (kursor prowadzi nos na jego obraz; poza kadrem — na brzeg kadru w jego stronę) ---
  // do ~2,4 km — zasięg rakiet maszyny; potem ogień (9) i rakieta (10) z pancernikiem w kadrze
  const HOME = `(() => { const t = window.__plTarget, c = window.__plCraft, V = window.View3D; if (!t || t.dead || !c) return null;
    const dx = t.x - c.x, dy = t.y - c.y, d = Math.sqrt(dx * dx + dy * dy);
    const p = V.project(t.x, t.y, 0, {});
    if (p.depth > V.near && p.x > ${VW * 0.05} && p.x < ${VW * 0.95} && p.y > ${VH * 0.05} && p.y < ${VH * 0.95}) return { d, x: p.x, y: p.y, w: true };
    let da = Math.atan2(dy, dx) - c.angle; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    return { d, x: ${CX} + Math.sign(da) * ${VW * 0.3}, y: ${CY} + (c.z > 150 ? ${VH * 0.15} : (c.z < -150 ? ${-VH * 0.15} : 0)), w: false }; })()`;
  // zasięg rakiety maszyny jak w `pilotPickTargets` (Osa: 0,7 · zasięg, najwyżej 2,8 km; reszta 0,62 ·, najwyżej 3,8 km)
  const HOME_D = await ev(`(() => { const c = window.__plCraft, d = c && c.mslAmmo > 0 ? window.MASTER_WEAPONS[c.msl || ''] : null;
    if (!d || d.category === 'bomb') return 2400; const light = d.lightMissile === true || d.id === 'osa_micro_missile', torp = d.category === 'torpedo';
    const max = torp ? (Number(d.baseRange) || 4500) * 0.62 : Math.min(light ? 2800 : 3800, (Number(d.baseRange) || 3000) * (light ? 0.7 : 0.62));
    return Math.max(light ? 500 : 1100, max * 0.85); })()`);
  const homing = { kroki: 0, odleglosc: [], progOdleglosci: 0 };
  homing.progOdleglosci = Math.round(HOME_D);
  const homeRows = [];
  for (let i = 0; i < 300; i++) {
    const h = await ev(HOME);
    if (!h) break;
    if (i % 20 === 0) homing.odleglosc.push(Math.round(h.d));
    // bliżej: dźwignia w dół (kółko — 6 ząbków), żeby nalot nie minął pancernika w ułamku sekundy
    if (h.d < 6000 && !homing.zwolnij) { homing.zwolnij = true; for (let k = 0; k < 6; k++) await wheel(100); }
    if (h.w && h.d < HOME_D) { homing.wKadrze = true; homing.koniec = Math.round(h.d); await mouseTo(h.x, h.y); break; }
    await mouseTo(h.x, h.y);
    homeRows.push(...await run(6));
    homing.kroki += 6;
  }
  report.dolot = homing;
  console.log('dolot', JSON.stringify(homing));

  // Kolejność: najpierw PPM (rakieta z ~2,4 km), od razu potem LPM — przy 2600 j/s maszyna mija pancernik w ~1 s.
  const aim = await ev(`(() => { const t = window.__plTarget; if (!t || t.dead) return null; const p = window.View3D.project(t.x, t.y, 0, {});
    return p.depth > window.View3D.near && p.x > 0 && p.x < ${VW} && p.y > 0 && p.y < ${VH} ? { x: p.x, y: p.y } : null; })()`);
  if (aim) await mouseTo(aim.x, aim.y);

  // --- 10. PPM — rakieta / torpeda / bomba ------------------------------------------------------------------------
  const sec0 = (await run(3)).at(-1);
  const secT = await ev(`(() => { const t = window.FighterPilot.secTarget; return t ? (t.fighter ? 'maszyna' : t.type) : null; })()`);
  await mouseBtn('mousePressed', 'right');
  // seria: rakieta tuż po starcie (rakieta-a), dawny kadr (rakieta), dalej w locie (rakieta-b, -c) — korpus, płomień, smuga
  const secA = await run(3);
  await snap('rakieta-a.png');
  const secB = await run(3);
  const sec = [...secA, ...secB];
  await snap('rakieta.png');
  await mouseBtn('mouseReleased', 'right');
  const secAfter = await run(3);
  await snap('rakieta-b.png');
  report.rakietyMaszyn = await ev(`(() => { const out = []; for (const b of window.bullets) if (b && b.z3 === true && b.type === 'rocket')
    out.push({ bron: b.vfxKey, z: Math.round(b.z), v: Math.round(Math.hypot(b.vx - b.ivx, b.vy - b.ivy, b.vz - b.ivz)), cel: !!b.target, zycie: +b.life.toFixed(2) });
    return { lot: out, obraz: window.FightersView?.frame?.missileCount ?? null }; })()`);
  await run(6);
  await snap('rakieta-c.png');
  const secD = { rakieta: take.rakieta, mslAmmoPrzed: sec0.msl, mslAmmoPo: secAfter.at(-1).msl, celRakiety: secT,
    pociskiWTrakcie: sec.reduce((s, r) => s + r.craftShots, 0), odlegloscOdPancernika: homing.koniec ?? null };
  const hasMsl = Number(sec0.msl) > 0;
  secD.uwaga = !hasMsl ? 'maszyna bez rakiet / bomb — punkt nie do sprawdzenia' : (!secT ? 'brak celu rakiety (secTarget) — strzał nie poszedł, to nie błąd' : null);
  check('10_ppm', !hasMsl || !secT || secD.mslAmmoPo < secD.mslAmmoPrzed, secD);

  // --- 9. LPM — działko ----------------------------------------------------------------------------------------------
  // tło bez LPM: ostatnie 60 kroków dolotu (`homeRows`)
  const base9 = homeRows.slice(-60);
  await mouseBtn('mousePressed', 'left');
  const fire = await run(20);
  await snap('ogien.png');
  // seria ognia (pociski działka lecące w głąb kadru) — co 6 kroków
  const fire2a = await run(6);
  await snap('ogien-2.png');
  const fire2b = await run(6);
  await snap('ogien-3.png');
  const fire2 = [...fire2a, ...fire2b, ...(await run(58))];
  await mouseBtn('mouseReleased', 'left');
  const post9 = await run(30);
  const fireAll = [...fire, ...fire2];
  const n60 = (rows) => rows.slice(0, 60).reduce((s, r) => s + r.shipShots, 0);
  const fireD = { kursorNaCel: aim, pociskiMaszynyBezLPM_1s: base9.reduce((s, r) => s + r.craftShots, 0), pociskiMaszynyZLPM_1_5s: fireAll.reduce((s, r) => s + r.craftShots, 0),
    pociskiMaszynyPoPuszczeniu_0_5s: post9.reduce((s, r) => s + r.craftShots, 0), bron: take.bron,
    gunCDzakres: [r1(Math.min(...fireAll.map((r) => r.gunCD)), 3), r1(Math.max(...fireAll.map((r) => r.gunCD)), 3)],
    pociskiOkretuBezLPM_1s: base9.reduce((s, r) => s + r.shipShots, 0), pociskiOkretuZLPM_1s: n60(fireAll),
    okretWejscieLotu: fireAll.some((r) => r.shipIn.main > 0 || r.shipIn.retro > 0 || r.shipIn.torque !== 0 || r.shipIn.l || r.shipIn.r),
    fcTriggerMouse: await ev('!!(window.fcTrigger && window.fcTrigger.mouse)'),
    trafieniaPancernika: await ev('(() => { const t = window.__plTarget; return t ? { hp: Math.round(t.hp), maxHp: Math.round(t.maxHp) } : null; })()') };
  // wiązka (laser przechwytującego) nie tworzy pocisków — wtedy dowodem jest ruch gunCD
  const beam = await ev(`(window.MASTER_WEAPONS?.[${JSON.stringify(take.bron || 'ciws_mk1')}]?.category) || null`);
  fireD.kategoriaBroni = beam;
  check('9_ogien', (fireD.pociskiMaszynyZLPM_1_5s > 0 || (beam === 'beam' && fireD.gunCDzakres[1] > 0)) && fireD.pociskiMaszynyPoPuszczeniu_0_5s <= 1
    && !fireD.okretWejscieLotu && !fireD.fcTriggerMouse && fireD.pociskiOkretuZLPM_1s <= fireD.pociskiOkretuBezLPM_1s + 3, fireD);
  await mouseTo(CX, CY);
  await run(30);

  // --- 11. Backspace — powrót na okręt ----------------------------------------------------------------------------
  await press('Backspace');
  await ev('window.__harness.step(1).then(() => true)');
  await ev('window.__harness.frames(2).then(() => true)');
  const back = await ev(`(() => { const P = window.FighterPilot, c = window.__plCraft, V = window.View3D, cam = window.camera;
    return { active: P.active, craft: P.craft, pilotPlayer: c.__pilotPlayer, aiPilota: String(c.ai).includes('runPilotedFighterTick'), aiJest: typeof c.ai,
      viewActive: V.active, viewMode: V.mode, kameraGry: { mode: cam.mode, tilt: cam.tilt } }; })()`);
  await snap('powrot.png');
  const sv0 = await ev('Math.hypot(window.ship.vel?.x || 0, window.ship.vel?.y || 0)');
  await keyDown('W');
  const wShip = await run(60);
  await keyUp('W');
  const sv1 = await ev('Math.hypot(window.ship.vel?.x || 0, window.ship.vel?.y || 0)');
  back.okretWejscieW = wShip.some((r) => r.shipIn.main > 0);
  back.predkoscOkretu = [r1(sv0), r1(sv1)];
  const pa = await run(60);
  back.maszynaPoPowrocie = { zyje: !!pa.at(-1), mvK: pa.at(-1)?.mvK };
  check('11_powrot', !back.active && back.pilotPlayer === false && !back.aiPilota && back.aiJest === 'function' && back.viewMode !== 'pilot' && back.okretWejscieW, back);
  await snap('powrot-po-1s.png');
  // Ta sama walka z KAMERY GRY (pochylona, kadr 900 j. na maszynie, mózg AI): pociski i rakiety maszyn w zwykłym obrazie.
  // Kadr ustawiany tuż przed zrzutem (maszyna przelatuje kadr 1200 j. w ~0,5 s).
  const LOOK_CRAFT = `(() => { const m = window.__plCraft; if (!m || m.dead || !window.PortCargo?.look) return false;
    window.PortCargo.look(m.x + (m.vx || 0) * 0.05, m.y + (m.vy || 0) * 0.05, 1200); return true; })()`;
  for (let k = 1; k <= 4; k++) {
    await run(k === 1 ? 10 : 25);
    if (!(await ev(LOOK_CRAFT))) break;
    await run(3);
    await snap(`kamera-gry-${k}.png`);
  }
  await ev('window.PortCargo?.lookEnd?.()');

  // --- 12. pipeline'y kompilowane synchronicznie od przejęcia sterów ----------------------------------------------
  const ps = await ev(`(() => { const p = window.__harness.pipes; const out = []; let i = 0;
    for (const e of p.list) { if (i++ < ${pipesAt0}) continue; if (e.sync && !e.compute && !e.poza) out.push(e.nazwa); }
    return { strona: out.length, lista: out.slice(0, 12) }; })()`);
  const pw = syncWorker().slice(syncAt0);
  check('12_pipeline_sync', ps.strona === 0 && pw.length === 0, { strona: ps.strona, listaStrony: ps.lista, worker: pw.length, listaWorkera: pw.slice(0, 12) });
} catch (e) {
  report.blad = String(e?.stack || e);
  console.error(report.blad);
} finally {
  report.bledyWszystkie = logs.errors().slice(0, 60);
  report.bledyStrony = logs.errors().filter((l) => !/favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/.test(l)).slice(0, 30);
  report.bledyWorkera = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 30);
  report.ostrzezeniaWorkera = workerLogs.filter((l) => l.startsWith('[warning]')).slice(0, 20);
  report.punkty['13_bledy_konsoli'] = { ok: report.bledyStrony.length === 0 && report.bledyWorkera.length === 0, strona: report.bledyStrony.length, worker: report.bledyWorkera.length };
  report.zrzuty = shots;
  console.log('błędy strony', report.bledyStrony.length, '| workera', report.bledyWorkera.length);
  for (const l of [...report.bledyStrony, ...report.bledyWorkera].slice(0, 10)) console.log('  ', l.slice(0, 400));
  writeJson(join(out, 'raport.json'), report);
  try { await chrome.close(); } catch {}
  try { await server.close(); } catch {}
}
clearTimeout(guard);
process.exit(report.blad ? 1 : 0);
