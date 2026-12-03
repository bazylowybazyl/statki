// Sonda światła okrętów w grze (tryb off): po starcie i teleporcie w głąb przestrzeni wypisuje słońce gry (barwa, moc),
// światła sceny, wygląd modeli (setShipModels3DLook) i widoczność słońca w miejscu gracza. Diagnostyka różnic gra ↔ demo.
//   node scripts/webgpu/sonda-swiatla-okretow.mjs [--gleboko x,y] [--query a=b]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, repo, osobneLosowanieUuid } from './wspolne.mjs';

const args = parseArgs();
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
const { server, base } = await startVite(Number(args.port || 5467));
const chrome = await startChrome({ width: 1920, height: 1080 });
await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 180000) => evaluate(cdp, e, t);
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
  const g = String(args.gleboko || '6210000,5390000').split(',').map(Number);
  await ev(`(() => { window.DevScene.teleport(${g[0]}, ${g[1]}, 0); return true; })()`);
  await ev('window.__harness.step(40).then(() => true)');
  const out = await ev(`(async () => {
    const C = window.Core3D; const lights = [];
    C.scene.traverse((o) => { if (o.isLight) lights.push({ typ: o.type, moc: +o.intensity.toFixed(3), barwa: o.color.toArray().map((v) => +v.toFixed(3)), cien: !!o.castShadow, poz: o.position.toArray().map((v) => Math.round(v)) }); });
    const m = await import('/src/3d/ships3d/shipModels3DGame.js');
    const s = await import('/src/3d/sunShadowMask.js');
    return { tryb: window.RenderWorkerHost ? 'worker' : 'off', lights, look: m.setShipModels3DLook({}), sunVis: s.sunVisibilityAtWorld ? s.sunVisibilityAtWorld(window.ship.pos.x, window.ship.pos.y) : null,
      env: C.scene.environment ? 'scena ma environment' : null };
  })()`);
  console.log(JSON.stringify(out.look));
  // zrzuty gracza w wariantach światła (--zrzuty <katalog>): całość, samo słońce, samo niebo
  if (args.zrzuty) {
    const { mkdirSync } = await import('node:fs');
    const { screenshotPng, sleep } = await import('./wspolne.mjs');
    mkdirSync(args.zrzuty, { recursive: true });
    await ev(`(() => { const c = window.camera; c.manualZoom = true; c.zoom = c.targetZoom = ${Number(args.zoom || 1)}; window.DevScene?.syncCamera?.(); return true; })()`);
    const W = { calosc: {}, slonce: { fill: 0, spec: 0 }, niebo: { key: 0 }, czysty: { grime: 0, tone: 0, dirt: 0, aoDir: 0, ao: 0 } };
    const baza = out.look;
    for (const [n, w] of Object.entries(W)) {
      await ev(`import('/src/3d/ships3d/shipModels3DGame.js').then((m) => { m.setShipModels3DLook(${JSON.stringify({ key: baza.key, fill: baza.fill, spec: baza.spec, grime: baza.grime, tone: baza.tone, dirt: baza.dirt, aoDir: baza.aoDir, ao: baza.ao, ...w })}); return true; })`);
      await ev('window.__harness.step(2).then(() => true)');
      await sleep(600);
      await screenshotPng(cdp, join(args.zrzuty, `${n}.png`));
    }
  }
} finally {
  try { chrome.kill?.(); } catch {}
  try { await chrome.close?.(); } catch {}
  try { await server.close?.(); } catch {}
  process.exit(0);
}
