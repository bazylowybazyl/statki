// Znaczniki wrogów i celów misji w PRAWDZIWEJ grze (2026-11-20; src/ui/iffMarkers.js, src/ui/missionTargetMarkers.js,
// src/game/outOfAction.js). Misja 1, skok dev:
//
//   node scripts/webgpu/znaczniki-wrogow-gra.mjs [--fazy defences,shipyard] [--zoom 0.06] [--rozmiar 1600x900]
//        [--out .tmp/znaczniki-wrogow] [--query renderWorker=1]
//
// defences — prezentacja celów po kolei (kadry co ~0,7 s od wskazania celów), potem same ramki; kwadraty IFF (drony
//   małe czerwone); okręt w remoncie z bliska (bez pasków kadłuba i kwadratu); sojuszniczy niszczyciel postawiony przy
//   okrętach w remoncie — czy jego mózg albo wieże biorą je na cel (ma być 0 próbek).
// shipyard — cele habitatu: podstawa wieży i reaktory, z daleka i z bliska (ramka skupiona, nie na cały ekran).
// Wynik: <out>/*.png, <out>/raport.json (kolejka prezentacji, liczba kwadratów, cele, próbki celów sojusznika, błędy).
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, screenshotPng, sleep, repo, writeJson } from './wspolne.mjs';

const args = parseArgs();
const [W, H] = (args.rozmiar || '1600x900').split('x').map(Number);
const out = resolve(repo, args.out || '.tmp/znaczniki-wrogow');
const fazy = String(args.fazy || 'defences,shipyard').split(',').filter(Boolean);
const zoomFar = Number(args.zoom || 0.06);
mkdirSync(out, { recursive: true });

const { server, base } = await startVite(Number(args.port || 5374));
const chrome = await startChrome({ width: W, height: H });
const logs = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 120000) => evaluate(cdp, e, t);
const report = { fazy: {}, bledy: [] };

const state = () => ev(`(() => {
  const S = window.StoryGame, site = S.site;
  const T = S.ui.targets;
  const outOf = (e) => !!e && (e.isBridgeHulk === true || (e.combatDisabled === true && e.shipPower && (e.shipPower.state === 0 || e.shipPower.state === 3)));
  return {
    faza: S.phase, czas: +S.time.toFixed(2),
    cele: T ? [...T.keys()].length : 0,
    prezentacja: window.MissionTargetMarkers?.stats?.() || null,
    kwadraty: window.IffMarkers?.count?.() ?? null,
    wRemoncie: site ? site.repairList.filter((e) => e && !e.dead).length : 0,
    wRemoncieWylaczone: site ? site.repairList.filter((e) => e && !e.dead && outOf(e)).length : 0,
    zZaloga: site ? site.crewList.filter((e) => e && !e.dead).length : 0,
    zoom: +(window.camera?.zoom || 0).toFixed(4)
  };
})()`);

async function shot(name, extra = null) {
  await waitFor(cdp, '!window.RenderWorkerHost || window.RenderWorkerHost.ring.lastComposed >= window.RenderWorkerHost.lastPostedK - (window.RenderWorkerHost.pacing ? window.RenderWorkerHost.pacer.age : 0)', 5000, 50);
  await screenshotPng(cdp, join(out, `${name}.png`));
  const st = await state();
  console.log(name.padEnd(26), JSON.stringify({ ...st, ...(extra || {}) }));
  return { name, ...st, ...(extra || {}) };
}

const setZoom = (z) => ev(`(() => { const c = window.camera; c.manualZoom = true; c.zoom = c.targetZoom = c.zoomBase = ${z}; return true; })()`);
// kamera nad punktem świata (tryb RTS — kadr nie jedzie za statkiem)
const lookAt = (expr, z) => ev(`(() => {
  const p = (${expr}); const c = window.camera;
  if (!p) return false;
  if (c.mode !== 'rts' && typeof c.enterRtsMode === 'function') c.enterRtsMode();
  c.x = c.targetX = p.x; c.y = c.targetY = p.y; c.manualZoom = true; c.zoom = c.targetZoom = c.zoomBase = ${z};
  return true;
})()`);

async function load(faza) {
  const url = `${base}/index.html?dev=1&story=${faza}${args.query ? '&' + args.query : ''}`;
  await cdp.send('Page.navigate', { url });
  if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.StoryGame)', 240000, 400)) throw new Error('gra nie wstała');
  // menu → Nowa gra → kampania, jeden gracz (skok dev ?story=X startuje fazę w kampanii; jak fabula-gra.mjs)
  await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready)', 240000, 500);
  await ev(`(() => { localStorage.setItem('sc_story_campaign', '1'); localStorage.setItem('sc_story_tutorial', '1'); return true; })()`);
  await sleep(1200);
  await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
  await sleep(900);
  await ev(`(() => { document.querySelector('[data-story-campaign="1"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
  if (!await waitFor(cdp, `window.StoryGame.active && window.StoryGame.phase === '${faza}'`, 300000, 300)) throw new Error(`brak fazy ${faza}`);
}

try {
  if (fazy.includes('defences')) {
    const r = report.fazy.defences = { kadry: [] };
    await load('defences');
    await setZoom(zoomFar);
    // prezentacja: od chwili wskazania celów
    await waitFor(cdp, 'window.StoryGame.ui.targets.size > 0', 60000, 50);
    for (let i = 0; i < 6; i++) {
      r.kadry.push(await shot(`def-${String(i).padStart(2, '0')}-prezentacja`));
      await sleep(700);
    }
    await sleep(2500);
    r.kadry.push(await shot('def-10-same-ramki'));
    // okręt w remoncie z bliska: bez pasków i kwadratu
    await lookAt(`(() => { const s = window.StoryGame.site; const e = s.repairList.find((n) => n && !n.dead); return e ? { x: e.x, y: e.y } : null; })()`, 0.35);
    await sleep(900);
    r.kadry.push(await shot('def-20-w-remoncie-z-bliska'));
    // sojusznik przy okrętach w remoncie: próbki celu mózgu i wież przez 8 s
    const spawned = await ev(`(() => {
      const s = window.StoryGame.site;
      const rep = s.repairList.filter((n) => n && !n.dead);
      if (!rep.length) return null;
      const e = rep[Math.floor(rep.length / 2)];
      const res = window.spawnCallInShip('destroyer', { mode: 'friendly', spawnPos: { x: e.x + 1200, y: e.y + 900 }, pos: { x: e.x + 1200, y: e.y + 900 } });
      const n = Array.isArray(res) ? res[0] : res;
      if (!n) return null;
      window.__iffAlly = n;
      window.__iffSamples = { n: 0, celRemont: 0, wiezeRemont: 0, celInny: 0, wiezeInne: 0 };
      return { x: Math.round(n.x), y: Math.round(n.y) };
    })()`);
    r.sojusznik = spawned;
    for (let i = 0; i < 16 && spawned; i++) {
      await sleep(500);
      await ev(`(() => {
        const n = window.__iffAlly, s = window.StoryGame.site, S = window.__iffSamples;
        if (!n || n.dead) return false;
        const rep = new Set(s.repairList);
        S.n++;
        const t = n.forceTarget || n.target;
        if (t && rep.has(t)) S.celRemont++; else if (t) S.celInny++;
        for (const w of n.autoWeapons || []) {
          const c = w.cachedTarget;
          if (!c || c.type === 'rocket' || c.type === 'torpedo') continue;
          if (rep.has(c)) S.wiezeRemont++; else S.wiezeInne++;
        }
        return true;
      })()`);
    }
    r.probkiSojusznika = await ev('window.__iffSamples || null');
    await lookAt(`(() => { const n = window.__iffAlly; return n ? { x: n.x, y: n.y } : null; })()`, 0.12);
    await sleep(700);
    r.kadry.push(await shot('def-30-sojusznik-przy-remoncie', { probki: r.probkiSojusznika }));
    // kwadraty IFF wszystkich stron: wróg spoza celów misji (czerwony), statek niezależny (niebieski), sojusznik (zielony)
    r.iff = await ev(`(() => {
      const n = window.__iffAlly;
      if (!n) return null;
      const put = (key, mode, dx, dy) => {
        const res = window.spawnCallInShip(key, { mode, spawnPos: { x: n.x + dx, y: n.y + dy }, pos: { x: n.x + dx, y: n.y + dy } });
        return Array.isArray(res) ? res[0] : res;
      };
      const wrog = put('destroyer', 'pirate', 2600, -1400);
      const neutralny = put('frigate_pd', 'dummy', -2600, -1200);
      return { wrog: !!wrog, neutralny: !!neutralny, wrogiFlaga: wrog?.friendly, neutralnyFrakcja: neutralny?.factionId || neutralny?.faction || null };
    })()`);
    await lookAt(`(() => { const n = window.__iffAlly; return n ? { x: n.x, y: n.y - 600 } : null; })()`, 0.1);
    await sleep(1200);
    r.kadry.push(await shot('def-40-kwadraty-iff', { iff: r.iff }));
  }

  if (fazy.includes('shipyard')) {
    const r = report.fazy.shipyard = { kadry: [] };
    await load('shipyard');
    await waitFor(cdp, 'window.StoryGame.ui.targets.size > 0', 60000, 50);
    await lookAt(`(() => { const s = window.StoryGame.site; return s.station ? { x: s.station.x, y: s.station.y } : null; })()`, 0.05);
    for (let i = 0; i < 5; i++) {
      r.kadry.push(await shot(`hab-${String(i).padStart(2, '0')}-prezentacja`));
      await sleep(700);
    }
    await sleep(2000);
    r.kadry.push(await shot('hab-10-z-daleka'));
    await lookAt(`(() => { const s = window.StoryGame.site; return s.station ? { x: s.station.x, y: s.station.y } : null; })()`, 0.4);
    await sleep(900);
    r.kadry.push(await shot('hab-20-z-bliska'));
    await lookAt(`(() => { const s = window.StoryGame.site; const st = s.structures?.antigrav1; return st ? { x: st.x, y: st.y } : null; })()`, 0.5);
    await sleep(900);
    r.kadry.push(await shot('hab-30-reaktor-z-bliska'));
    r.cele = await ev(`(() => [...window.StoryGame.ui.targets].map(([id, m]) => ({ id, label: m.label, radius: m.radius, group: m.group })))()`);
  }
  if (fazy.includes('port')) {
    // gra swobodna przy Ziemi: statki ruchu v2 w locie — niebieskie kwadraty (neutralni)
    const r = report.fazy.port = { kadry: [] };
    const url = `${base}/index.html?dev=1${args.query ? '&' + args.query : ''}`;
    await cdp.send('Page.navigate', { url });
    if (!await waitFor(cdp, '!!(window.Core3D && window.Core3D.isInitialized && window.ship && window.StoryGame)', 240000, 400)) throw new Error('gra nie wstała');
    await waitFor(cdp, '!!(window.__menuBackdrop && window.__menuBackdrop.ready)', 240000, 500);
    await ev(`(() => { localStorage.setItem('sc_story_campaign', '0'); return true; })()`);
    await sleep(1200);
    await ev(`(() => { document.getElementById('btn-new-game')?.click(); return true; })()`);
    await sleep(900);
    await ev(`(() => { document.querySelector('[data-story-campaign="0"]')?.click(); document.getElementById('btn-mode-single')?.click(); return true; })()`);
    if (!await waitFor(cdp, '!!(window.TrafficBubble && window.TrafficBubble.list.length > 10)', 240000, 500)) throw new Error('brak ruchu w bańce');
    await sleep(4000);
    // kamera nad najbliższym statkiem ruchu w locie
    const lot = await ev(`(() => {
      const L = window.TrafficBubble.list, s = window.ship;
      let best = null, bd = Infinity;
      for (const a of L) {
        if (a.phase === 'docked' || a.phase === 'hold' || a.phase === 'station' || a.mode === 'warp') continue;
        const d = Math.hypot(a.cx - s.pos.x, a.cy - s.pos.y);
        if (d < bd) { bd = d; best = a; }
      }
      return best ? { x: best.cx, y: best.cy, faza: best.phase, frakcja: best.factionId, d: Math.round(bd) } : null;
    })()`);
    r.lot = lot;
    for (const z of [0.05, 0.015]) {
      await lookAt(`(${JSON.stringify(lot)})`, z);
      await sleep(1200);
      r.kadry.push(await shot(`port-${z}`, { lot }));
    }
  }

  report.bledy = logs.errors().slice(0, 80);
  if (report.bledy.length) console.log('BŁĘDY:\n' + report.bledy.join('\n'));
} catch (err) {
  report.wyjatek = String(err?.stack || err);
  report.logi = logs.all().slice(-80);
  console.error(err);
  console.log(report.logi.join('\n'));
} finally {
  writeJson(join(out, 'raport.json'), report);
  await chrome.close();
  await server.close();
}
