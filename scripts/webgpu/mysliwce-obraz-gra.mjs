// MYŚLIWCE 3D, etap E2 — obraz maszyn i bomb w PRAWDZIWEJ grze (reguła `mysliwce`, „OBRAZ 3D”). Vite + headless Chrome
// z WebGPU (CDP), gra swobodna z `?dev`, zegar krokowy harnessu (kroki tylko `__harness.step()`), mgła wojny wyłączona.
// Etapy:
//   porownanie — sześć maszyn (po jednej na rodzaj) w rzędzie w pustce, na wysokości `--alt`, kurs 0,5 rad: trzy zrzuty
//                tej samej klatki (świat stoi — `__harness.frames`): obraz 3D, dawny sprite kanwy (`FightersView.canvas2d`)
//                i tło bez maszyn; w Node maska różnicy z tłem → środek ciężkości, oś główna, długość i szerokość plamy
//                każdej maszyny w obu obrazach i rzut punktu (x, y, z) przez `worldToScreenInto` gry (zgodność miejsca,
//                skali i kursu 3D ↔ sprite);
//   bitwa      — Atlas (nieśmiertelny) i piracki pancernik w pustce między Wenus a Ziemią, starty eskadr gracza z hangarów,
//                wezwane bombowce / torpedowce / kanonierki Terra Novy i pirackie eskadry (przechwytujące, myśliwce);
//                po rozbiegu SERIA klatek w czasie gry (zbliżenie na pancernik) i kilka szerszych kadrów bitwy.
// Wynik w --out: zrzuty PNG, raport.json (porównanie, liczby maszyn i bomb w obrazie, pipeline'y kompilowane
// synchronicznie w klatkach od pojawienia się maszyn — strona i dziennik workera; ma być 0 — błędy strony i workera).
// Gra użytkownika albo cudzy harness w tle — przerwanie przed startem (kod 3; `--mimoGry 1` — mimo to).
//   malowanie  — dwa rzędy sześciu rodzajów: zwykłe i z frakcją piratów (malowanie zastępcze), zrzut malowanie.png;
//   node scripts/webgpu/mysliwce-obraz-gra.mjs [--alt 300] [--query renderWorker=1&izo=0] [--etapy porownanie,malowanie,bitwa]
//        [--seria 10] [--co 0.25] [--rozbieg 8] [--zblizenie 1700] [--kadr cel|piraci] [--out .tmp/mysliwce-3d/e2/<tag>] [--tag nazwa] [--port 5471]
//        [--pyl 0] (bez pyłu kosmicznego — jego smugi przy ruchu kadru wyglądają jak pionowe kreski w pochylonej kamerze)
import { readFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, repo, writeJson, sleep } from './wspolne.mjs';
import { readPng } from './png.mjs';
import { gryUzytkownika, obceProcesy } from './sondaGpuWorkera.mjs';

const args = parseArgs();
const ALT = Number(args.alt ?? 300);
const QUERY = String(args.query || '').replace(/^[?&]+/, '');
const TAG = args.tag || `alt${ALT}${QUERY ? '-' + QUERY.replace(/[^a-z0-9]+/gi, '_') : ''}`;
const out = resolve(repo, args.out || join('.tmp/mysliwce-3d/e2', TAG));
mkdirSync(out, { recursive: true });
const STAGES = new Set(String(args.etapy || 'porownanie,bitwa').split(','));
const SERIA = Number(args.seria || 10);
const CO = Number(args.co || 0.25);
const ROZBIEG = Number(args.rozbieg || 8);
// Wysokość kadru serii zbliżeń [j.] (`--zblizenie 700` — bliżej: nurkowanie i przelot nad pancernikiem).
const ZBLIZENIE = Number(args.zblizenie || 1700);
// Środek serii zbliżeń: `cel` (pancernik, domyślnie) albo `piraci` — środek najbliższej pary maszyn piratów i swoich
// (obie barwy w kadrze: malowanie piratów obok zwykłego).
const KADR = String(args.kadr || 'cel');
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');

if (args.mimoGry !== '1') {
  const gry = await gryUzytkownika();
  const obce = await obceProcesy();
  if (gry.length || obce.length) {
    console.error('Przerwane: gra użytkownika albo cudzy harness w tle —', JSON.stringify({ gry, obce: obce.map((o) => o.cmd) }));
    process.exit(3);
  }
}

const { server, base } = await startVite(Number(args.port || 5471));
const chrome = await startChrome({ width: 1600, height: 900 });
const guard = setTimeout(async () => { console.error('LIMIT CZASU PRZEBIEGU'); try { await chrome.close(); } catch {} process.exit(2); },
  Number(args.limit || 15) * 60000);
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 120000) => evaluate(cdp, e, t);
const report = { query: QUERY, alt: ALT, etapy: {} };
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

async function waitGame(seconds) {
  let left = Math.max(1, Math.round(seconds * 60));
  while (left > 0) {
    const n = Math.min(120, left);
    await ev(`window.__harness.step(${n}).then(() => true)`, 600000);
    left -= n;
  }
}
// Klatki bez czasu gry (świat stoi) — w workerze obraz przychodzi z opóźnieniem: kilka klatek i chwila czasu ściany.
async function settle(worker) {
  await ev('window.__harness.frames(3).then(() => true)');
  if (worker) { await sleep(350); await ev('window.__harness.frames(3).then(() => true)'); await sleep(250); }
}
const LOOK = (x, y, h) => `window.PortCargo.look(${x}, ${y}, ${h})`;

// --- analiza plam (maska różnicy z tłem) -------------------------------------------------------------------------
// `axis` [rad] — kierunek nosa na ekranie z rzutu gry: długość i szerokość plamy wzdłuż i w poprzek niego (oś główna
// z momentów bywa dowolna dla prawie kwadratowych obrysów — bombowiec, kanonierka).
function blob(img, bg, cx, cy, R, axis = NaN) {
  const { width: W, height: H, data } = img;
  const b = bg.data;
  let n = 0, sx = 0, sy = 0;
  const pts = [];
  for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(H, Math.ceil(cy + R)); y++) {
    for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(W, Math.ceil(cx + R)); x++) {
      const i = (y * W + x) * 4;
      const d = Math.abs(data[i] - b[i]) + Math.abs(data[i + 1] - b[i + 1]) + Math.abs(data[i + 2] - b[i + 2]);
      if (d < 36) continue;
      n++; sx += x; sy += y; pts.push(x, y);
    }
  }
  if (n < 6) return { n };
  const mx = sx / n, my = sy / n;
  let cxx = 0, cyy = 0, cxy = 0;
  for (let k = 0; k < pts.length; k += 2) { const dx = pts[k] - mx, dy = pts[k + 1] - my; cxx += dx * dx; cyy += dy * dy; cxy += dx * dy; }
  const ang0 = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const ang = Number.isFinite(axis) ? axis : ang0;
  const ux = Math.cos(ang), uy = Math.sin(ang);
  const along = [], across = [];
  for (let k = 0; k < pts.length; k += 2) {
    const dx = pts[k] - mx, dy = pts[k + 1] - my;
    along.push(dx * ux + dy * uy); across.push(-dx * uy + dy * ux);
  }
  const span = (a) => { a.sort((p, q) => p - q); return a[Math.floor(a.length * 0.98)] - a[Math.floor(a.length * 0.02)]; };
  return { n, x: +mx.toFixed(1), y: +my.toFixed(1), osDeg: +(ang0 * 180 / Math.PI).toFixed(1), dl: +span(along).toFixed(1), szer: +span(across).toFixed(1) };
}
const angDiff = (a, b) => { let d = Math.abs(a - b) % 180; if (d > 90) d = 180 - d; return +d.toFixed(1); };

try {
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { try {
    localStorage.setItem('sc_story_campaign', '0'); localStorage.setItem('sc_story_tutorial', '0'); localStorage.setItem('sc_fog_of_war', '0');
  } catch {} })();\nwindow.__HARNESS_SEED__ = ${0x5eed4e02};\n${INJECT}` });
  await cdp.send('Page.navigate', { url: `${base}/index.html?dev=1&mysliwceAlt=${ALT}${QUERY ? '&' + QUERY : ''}` });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.DevScene)', 240000, 400)) throw new Error('gra nie wstała');
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready) || !!window.RenderWorkerHost', 240000, 500);
  await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, "document.getElementById('loading')?.classList.contains('hidden') && (window.__frameId || 0) > 30", 300000, 400)) throw new Error('gra nie ruszyła');
  report.tryb = await ev('window.RenderWorkerHost ? "worker" : "off"');
  const WORKER = report.tryb === 'worker';
  if (WORKER) await sleep(4000);
  report.syncStart = syncWorker().length;
  // `--pyl 0` — bez pyłu kosmicznego (A/B: smugi pyłu przy ruchu kadru kamery serii vs pociski i wiązki w 3D).
  if (args.pyl === '0') await ev(`(() => { if (window.OPTIONS) window.OPTIONS.spaceDust = 'off'; return true; })()`);
  await ev('window.__harness.hold(true)');
  await ev('window.DevScene.preloadHullSprites()');
  console.log('tryb', report.tryb, '| alt', ALT, '| query', QUERY || '-');

  // Pustka między Wenus a Ziemią (jak mysliwce-zachowanie-gra.mjs), Atlas nieśmiertelny, hangary (preset startowy).
  report.start = await ev(`(() => {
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
    window.__e2God = setInterval(() => {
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
    return { hangars, x: window.ship.pos.x, y: window.ship.pos.y, canvas2d: window.FightersView.canvas2d };
  })()`);
  await waitGame(1);
  const pipesAt0 = await ev('window.__harness.pipes.n');
  const syncAt0 = syncWorker().length;

  if (STAGES.has('porownanie')) {
    // Sześć maszyn (jedna na rodzaj) w rzędzie 2 km przed Atlasem, w poprzek kadru, kurs 0,5 rad, wysokość ALT; świat stoi.
    const KINDS = [['fighter', 12], ['interceptor', 12], ['strike', 13], ['bomber', 16], ['torpedo', 15], ['gunship', 20]];
    const prep = await ev(`(() => {
      const s = window.ship, a = s.angle;
      const cx = s.pos.x + Math.cos(a) * 2000, cy = s.pos.y + Math.sin(a) * 2000;
      const pos = { x: cx, y: cy };
      const got = [].concat(window.spawnCallInShip('fighter', { mode: 'friendly', spawnPos: pos, pos, spawnAngle: 0 }) || [],
        window.spawnCallInShip('fighter', { mode: 'friendly', spawnPos: pos, pos, spawnAngle: 0 }) || []);
      const K = ${JSON.stringify(KINDS)};
      const list = [];
      got.forEach((f, i) => {
        if (i >= K.length) { f.dead = true; return; }
        f.fighterDoctrine = K[i][0]; f.radius = K[i][1]; f.friendly = true; f.__e2Keep = true;
        list.push(f);
      });
      window.__e2Row = list; window.__e2Center = { x: cx, y: cy };
      return { maszyn: list.length, cx, cy };
    })()`);
    // przylot wezwania (warp) — chwila czasu gry, potem rząd: jeden krok fizyki po ustawieniu (poza interpolacji `__p*`
    // zgodna z ustawioną; pilot bez zamiaru nie rusza maszyny), dalej świat stoi
    await waitGame(2);
    const place = () => `(() => {
      const c = window.__e2Center;
      window.__e2Row.forEach((f, i) => {
        f.x = c.x + (i - 2.5) * 150; f.y = c.y; f.z = ${ALT}; f.vx = 0; f.vy = 0; f.vz = 0; f.angle = 0.5;
        f.__flOmega = 0; f.__flOn = false; f.__flWz = ${ALT}; if (f.pos) { f.pos.x = f.x; f.pos.y = f.y; }
        if (f.__fxBank) f.__fxBank[0] = 0;
      });
      return true;
    })()`;
    await ev(place());
    await ev(LOOK('window.__e2Center.x', 'window.__e2Center.y', 520));
    await waitGame(0.5);
    await ev(place());
    await ev('window.__harness.step(1).then(() => true)');
    await settle(WORKER);
    const f3d = join(out, 'porownanie-3d.png');
    await screenshotPng(cdp, f3d);
    const proj = await ev(`(() => window.__e2Row.map((f) => { const p = window.worldToScreenInto(f.x, f.y, window.camera, { x: 0, y: 0 }, f.z);
      const q = window.worldToScreenInto(f.x + Math.cos(f.angle) * 10, f.y + Math.sin(f.angle) * 10, window.camera, { x: 0, y: 0 }, f.z);
      return { x: +p.x.toFixed(1), y: +p.y.toFixed(1), nos: Math.atan2(q.y - p.y, q.x - p.x), r: f.radius, zoom: window.camera.zoom, rodzaj: f.fighterDoctrine }; }))()`);
    const stats3d = await ev('({ maszyn: window.FightersView.frame.count })');
    await ev('window.FightersView.canvas2d = true');
    await settle(WORKER);
    const f2d = join(out, 'porownanie-2d.png');
    await screenshotPng(cdp, f2d);
    // tło: maszyny daleko (pozy z kroku i interpolacji razem — ta sama klatka bez nich)
    await ev(`(() => { for (const f of window.__e2Row) { f.x += 1e6; if (Number.isFinite(f.__px)) f.__px += 1e6; } return true; })()`);
    await settle(WORKER);
    const fbg = join(out, 'porownanie-tlo.png');
    await screenshotPng(cdp, fbg);
    await ev('window.FightersView.canvas2d = false');
    const i3 = readPng(f3d), i2 = readPng(f2d), ib = readPng(fbg);
    const rows = proj.map((p) => {
      const R = Math.max(24, 2.2 * p.r * p.zoom);
      const a = blob(i3, ib, p.x, p.y, R, p.nos), b = blob(i2, ib, p.x, p.y, R, p.nos);
      const row = { rodzaj: p.rodzaj, rzut: { x: p.x, y: p.y }, obraz3d: a, sprite2d: b };
      if (a.n >= 6 && b.n >= 6) {
        row.przesuniecie3dSprite_px = +Math.hypot(a.x - b.x, a.y - b.y).toFixed(1);
        row.przesuniecie3dRzut_px = +Math.hypot(a.x - p.x, a.y - p.y).toFixed(1);
        row.dlugosc3dDoSprite = +(a.dl / b.dl).toFixed(2);
        row.szerokosc3dDoSprite = +(a.szer / b.szer).toFixed(2);
        row.roznicaOsiGlownej_deg = angDiff(a.osDeg, b.osDeg);
        row.nosEkran_deg = +(p.nos * 180 / Math.PI).toFixed(1);
        row.dlugosc_px = (2 * p.r * p.zoom).toFixed(1);
      }
      return row;
    });
    report.etapy.porownanie = { prep, obraz: stats3d, rzedy: rows };
    for (const r of rows) console.log('porównanie', r.rodzaj, JSON.stringify({ d3dSprite: r.przesuniecie3dSprite_px, d3dRzut: r.przesuniecie3dRzut_px,
      dl: r.dlugosc3dDoSprite, szer: r.szerokosc3dDoSprite, os: r.roznicaOsiGlownej_deg, n3d: r.obraz3d.n, n2d: r.sprite2d.n }));
    await ev(`(() => { for (const f of window.__e2Row) f.dead = true; window.PortCargo.lookEnd(); return true; })()`);
    await waitGame(0.5);
  }

  if (STAGES.has('malowanie')) {
    // Malowanie piratów (znak zastępczy): dwa rzędy po sześć rodzajów na wysokości ALT — wyżej zwykłe (sojusznicy),
    // niżej z frakcją piratów (ten sam materiał, wartość instancji); świat stoi. Zrzut: malowanie.png.
    const KINDS = ['fighter', 'interceptor', 'strike', 'bomber', 'torpedo', 'gunship'];
    await ev(`(() => {
      const s = window.ship, a = s.angle;
      const cx = s.pos.x + Math.cos(a) * 2600, cy = s.pos.y + Math.sin(a) * 2600;
      const pos = { x: cx, y: cy };
      const got = [];
      for (let k = 0; k < 4; k++) got.push(...[].concat(window.spawnCallInShip('fighter', { mode: 'friendly', spawnPos: pos, pos, spawnAngle: 0 }) || []));
      const K = ${JSON.stringify(KINDS)};
      const list = [];
      got.forEach((f, i) => { if (i >= 12) { f.dead = true; return; } f.fighterDoctrine = K[i % 6]; f.__e2Keep = true; list.push(f); });
      window.__e2Paint = list; window.__e2PaintC = { x: cx, y: cy };
      return list.length;
    })()`);
    await waitGame(2);
    const placeP = () => `(() => {
      const c = window.__e2PaintC;
      window.__e2Paint.forEach((f, i) => {
        const pir = i >= 6;
        f.isPirate = pir; f.factionId = pir ? 'pirates' : f.factionId; f.friendly = !pir;
        f.x = c.x + ((i % 6) - 2.5) * 150; f.y = c.y + (pir ? 110 : -110); f.z = ${ALT}; f.vx = 0; f.vy = 0; f.vz = 0; f.angle = 0.5;
        f.__flOmega = 0; f.__flOn = false; f.__flWz = ${ALT}; if (f.pos) { f.pos.x = f.x; f.pos.y = f.y; }
        if (f.__fxBank) f.__fxBank[0] = 0;
      });
      return true;
    })()`;
    await ev(placeP());
    await ev(LOOK('window.__e2PaintC.x', 'window.__e2PaintC.y', Number(args.malowanieKadr || 320)));
    await waitGame(0.5);
    await ev(placeP());
    await ev('window.__harness.step(1).then(() => true)');
    await settle(WORKER);
    const fp = join(out, 'malowanie.png');
    await screenshotPng(cdp, fp);
    report.etapy.malowanie = { plik: fp, malowaniePiratow: await ev('[...window.FightersView.frame.paint.slice(0, window.FightersView.frame.count)].filter((p) => p === 1).length'),
      wObrazie: await ev('window.FightersView.frame.count') };
    console.log('malowanie', JSON.stringify(report.etapy.malowanie));
    await ev(`(() => { for (const f of window.__e2Paint) f.dead = true; window.PortCargo.lookEnd(); return true; })()`);
    await waitGame(0.5);
  }

  if (STAGES.has('bitwa')) {
    const st = {};
    st.setup = await ev(`(() => {
      const s = window.ship, a = s.angle, c = Math.cos(a), n = Math.sin(a);
      const at = (f, sd) => ({ x: s.pos.x + c * f - n * sd, y: s.pos.y + n * f + c * sd });
      const tpos = at(3600, 0);
      const tgt = [].concat(window.spawnCallInShip('battleship', { mode: 'pirate', spawnPos: tpos, pos: tpos, spawnAngle: a + Math.PI / 2 }) || [])[0];
      if (tgt) tgt.__e2Keep = true;
      window.__e2Target = tgt || null;
      let wezwane = 0, piraci = 0;
      const put = (key, mode, pos, ang) => { const r = [].concat(window.spawnCallInShip(key, { mode, spawnPos: pos, pos, spawnAngle: ang }) || []);
        for (const e of r) e.__e2Keep = true; return r.length; };
      wezwane += put('bomber', 'friendly', at(-500, -1500), a);
      wezwane += put('torpedo_bomber', 'friendly', at(-500, 1500), a);
      wezwane += put('gunship', 'friendly', at(-900, 0), a);
      piraci += put('interceptor', 'pirate', at(7000, -1500), a + Math.PI);
      piraci += put('fighter', 'pirate', at(7400, 1500), a + Math.PI);
      const plan = window.launchMountedFighterSquadrons() || [];
      return { cel: tgt ? tgt.type : null, wezwane, piraci, starty: plan.length };
    })()`);
    await waitGame(2.5);
    await ev(`(() => { for (const f of (window.SQUAD && window.SQUAD.list) || []) f.__e2Keep = true; return true; })()`);
    await waitGame(Math.max(0.5, ROZBIEG - 2.5));
    if (WORKER) { await sleep(2500); await settle(true); }
    const STATE = `(() => { const fr = window.FightersView.frame; let wys = 0, n3 = 0;
      const all = (window.npcs || []).filter((n) => n && !n.dead && (n.fighter || n.type === 'fighter' || n.type === 'interceptor'));
      for (const f of all) { wys += Math.abs(f.z || 0); n3++; }
      return { maszyn: all.length, piraci: all.filter((f) => f.isPirate === true || f.factionId === 'pirates' || f.faction === 'pirates').length, malowaniePiratow: [...fr.paint.slice(0, fr.count)].filter((p) => p === 1).length, wObrazie: fr.count, bomb: fr.bombCount, sredniaWysokosc: n3 ? Math.round(wys / n3) : 0,
        rodzaje: [...fr.kind.slice(0, fr.count)].reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {}) }; })()`;
    st.poRozbiegu = await ev(STATE);
    console.log('bitwa', JSON.stringify(st.setup), JSON.stringify(st.poRozbiegu));
    const seria = [];
    // dojazd kamery fabularnej i sprężyna zoomu (czas gry) — przed pierwszym kadrem serii
    const FOCUS = `(() => { const t = window.__e2Target; let fx = t && !t.dead ? t.x : NaN, fy = t && !t.dead ? t.y : NaN;
      if (${JSON.stringify(KADR)} === 'piraci') {
        const fs = (window.npcs || []).filter((n) => n && !n.dead && (n.fighter || n.type === 'fighter' || n.type === 'interceptor'));
        let best = Infinity;
        const pir = (e) => e.isPirate === true || e.factionId === 'pirates' || e.faction === 'pirates';
        for (const a of fs) { if (!pir(a)) continue; for (const b of fs) { if (pir(b) || b.friendly !== true) continue;
          const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2; if (d < best) { best = d; fx = (a.x + b.x) / 2; fy = (a.y + b.y) / 2; } } }
      }
      if (!Number.isFinite(fx)) return false;
      return ${LOOK('fx', 'fy', ZBLIZENIE)}; })()`;
    await ev(FOCUS);
    await waitGame(1.2);
    for (let i = 0; i < SERIA; i++) {
      await ev(FOCUS);
      // przejście kamery fabularnej (0,05 s) idzie czasem gry — pierwszy kadr też po krótkim kroku
      await waitGame(i > 0 ? CO : 1 / 60);
      await settle(WORKER);
      const f = join(out, `bitwa-zblizenie-${String(i).padStart(2, '0')}.png`);
      await screenshotPng(cdp, f);
      seria.push({ plik: f, stan: await ev(STATE) });
    }
    st.seria = seria.map((s) => ({ plik: s.plik, ...s.stan }));
    const szerokie = [];
    for (let i = 0; i < 4; i++) {
      await ev(`(() => { const fs = (window.npcs || []).filter((n) => n && !n.dead && (n.fighter || n.type === 'fighter'));
        const t = window.__e2Target; let cx = t ? t.x : window.ship.pos.x, cy = t ? t.y : window.ship.pos.y;
        if (fs.length) { cx = 0; cy = 0; for (const f of fs) { cx += f.x; cy += f.y; } cx /= fs.length; cy /= fs.length; }
        return ${LOOK('cx', 'cy', 7000)}; })()`);
      await waitGame(i === 0 ? 1.5 : 0.5);
      await settle(WORKER);
      const f = join(out, `bitwa-szeroko-${i}.png`);
      await screenshotPng(cdp, f);
      szerokie.push({ plik: f, stan: await ev(STATE) });
    }
    st.szerokie = szerokie.map((s) => ({ plik: s.plik, ...s.stan }));
    st.bomby = await ev('window.FighterBombs ? { ...(window.FighterBombs.stats || {}) } : null');
    report.etapy.bitwa = st;
    await ev('window.PortCargo.lookEnd()');
  }

  // Pipeline'y kompilowane synchronicznie w klatkach od pojawienia się maszyn (render, bez compute) — strona i worker.
  report.pipeSync = await ev(`(() => { const p = window.__harness.pipes; const out = []; let i = 0;
    for (const e of p.list) { if (i++ < ${pipesAt0}) continue; if (e.sync && !e.compute && !e.poza) out.push(e.nazwa); }
    return { strona: out.length, lista: out.slice(0, 12) }; })()`);
  report.pipeSyncWorker = syncWorker().slice(syncAt0);
  report.obrazStats = await ev(`(() => { try { return window.FightersView.frame.count; } catch { return null; } })()`);
} catch (e) {
  report.blad = String(e?.stack || e);
  console.error(report.blad);
} finally {
  report.bledyStrony = logs.errors().filter((l) => !/favicon|powerPreference|\[vite\]|DevTools|Unable to decode audio|AudioSys/.test(l)).slice(0, 20);
  report.bledyWorkera = workerLogs.filter((l) => l.startsWith('[exception]') || l.startsWith('[error]')).slice(0, 20);
  console.log('pipeline sync od maszyn: strona', report.pipeSync?.strona ?? '-', '| worker', report.pipeSyncWorker?.length ?? '-');
  console.log('błędy strony', report.bledyStrony.length, '| workera', report.bledyWorkera.length);
  for (const l of [...report.bledyStrony, ...report.bledyWorkera].slice(0, 8)) console.log('  ', l.slice(0, 300));
  writeJson(join(out, 'raport.json'), report);
  await chrome.close();
  await server.close();
}
clearTimeout(guard);
process.exit(0);
