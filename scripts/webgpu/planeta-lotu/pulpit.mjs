// Pulpit do prób obrazu planet: jedno Chrome bez okna, sterowane poleceniami, więc poprawka nie czeka na nowe wczytanie
// Chrome w kolejce. Trzyma miejsce w kolejce, dlatego zamyka się po 5 min bez polecenia; po serii zamknij go od razu.
//   node scripts/webgpu/planeta-lotu/pulpit.mjs start [5120 1440]        w tle; gotowy, gdy wypisze „pulpit gotowy”
//   node scripts/webgpu/planeta-lotu/pulpit.mjs laduj "gra.html?planeta21=mars&plynnoscPlanet=pelna"
//   node scripts/webgpu/planeta-lotu/pulpit.mjs laduj "scripts/webgpu/planeta-lotu/strona.html?planeta21=luna"   sama planeta, ok. 25 s
//   node scripts/webgpu/planeta-lotu/pulpit.mjs js "return h.stats()"    ciało funkcji async, h = __gra, C = Core3D
//   node scripts/webgpu/planeta-lotu/pulpit.mjs png .tmp/a/kadr.png  |  bledy  |  koniec
// `laduj` zawsze bierze pliki z dysku: serwer narzędzi nie śledzi zmian i sam podawałby moduły z pierwszego wczytania.
const PORT = 5991, [polecenie = 'start', ...reszta] = process.argv.slice(2);
if (polecenie !== 'start') {
  const png = polecenie === 'png', adres = `http://127.0.0.1:${PORT}/${polecenie}` + (png ? '?n=' + encodeURIComponent(reszta[0]) : '');
  const odp = await (await fetch(adres, { method: 'POST', body: png ? '' : reszta.join(' ') })).text();
  console.log(odp.trim());
  process.exit(odp.startsWith('BŁĄD') ? 1 : 0);
}
const { createServer } = await import('node:http');
const { mkdirSync } = await import('node:fs');
const { dirname, resolve } = await import('node:path');
const { startVite, startChrome, evaluate, attachLogs, screenshotPng, waitFor } = await import('../wspolne.mjs');
const W = Number(reszta[0] || 5120), H = Number(reszta[1] || 1440);
const { server, base } = await startVite(5640);
const chrome = await startChrome({ width: W, height: H }), { cdp } = chrome, logs = await attachLogs(chrome);
let ostatnie = Date.now(), zajete = Promise.resolve();
const js = (s, ms = 170000) => evaluate(cdp, '(async()=>{const h=window.__gra,C=window.Core3D;' + s + '})()', ms);
// Pętla czeka na kartę (najwyżej cztery klatki w kolejce) z krótką przerwą, żeby nie zabierać jej innym.
const RYTM = `const q=C.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[]; let petla, ostatnia=0;
  window.requestAnimationFrame=f=>petla && petla!==f ? raf(f) : raf(async t=>{ if(petla && petla!==f) return f(t); if(konce.length>=4) await konce.shift();
    const z=(window.__przerwa??3)+ostatnia-performance.now(); if(z>0) await new Promise(r=>setTimeout(r,z)); ostatnia=performance.now();
    const przed=C.gpuFrameId; f(performance.now()); if(C.gpuFrameId!==przed){ petla=f; konce.push(q.onSubmittedWorkDone()); } }); await h.runFrames(10);`;
async function laduj(sciezka) {
  const t = Date.now();
  // Serwer narzędzi nie śledzi plików: bez tego podaje moduły z pierwszego wczytania.
  server.moduleGraph.invalidateAll();
  await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Page.navigate', { url: base + '/' + sciezka });
  await new Promise(r => setTimeout(r, 500));
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 240000)) return 'nie wstała: ' + logs.errors().slice(-3).join(' ').slice(0, 1500);
  const e = await js('return h.error'); if (e) return 'BŁĄD ' + String(e).slice(0, 1500);
  await js(RYTM);
  return `gotowe w ${((Date.now() - t) / 1000).toFixed(1)} s`;
}
async function koniec() { try { await chrome.close(); await server.close(); } catch { /* */ } process.exit(0); }
setInterval(() => { if (Date.now() - ostatnie > 300000) { console.log('bezczynny'); koniec(); } }, 5000);
createServer(async (rq, rs) => {
  ostatnie = Date.now();
  let b = ''; for await (const c of rq) b += c;
  const u = new URL(rq.url, 'http://x');
  const praca = zajete.then(async () => {
    try {
      if (u.pathname === '/laduj') return await laduj(b);
      if (u.pathname === '/js') return JSON.stringify(await js(b)) ?? 'null';
      if (u.pathname === '/png') { const p = resolve(u.searchParams.get('n')); mkdirSync(dirname(p), { recursive: true }); await screenshotPng(cdp, p); return p; }
      if (u.pathname === '/bledy') return logs.errors().slice(-8).join('\n').slice(0, 4000);
      if (u.pathname === '/koniec') { setTimeout(koniec, 50); return 'koniec'; }
      return '?';
    } catch (e) { return 'BŁĄD ' + String(e?.stack || e).slice(0, 1500); }
  });
  zajete = praca.then(() => { ostatnie = Date.now(); });
  rs.end(await praca + '\n');
}).listen(PORT, '127.0.0.1', () => console.log('pulpit gotowy'));
