// Jazda kamerą jak użytkownik (trzymany klawisz W i A): o ile kostki zostają w tyle, ile trwa klatka i na co idzie czas procesora.
//   node scripts/webgpu/swiatlo-odbite-ruch.mjs [nazwa] [szybkie,dawne]   (zdjęcia w .tmp/swiatlo-odbite/chrome/<nazwa>)
import { mkdirSync, writeFileSync } from 'node:fs';
import { attachLogs, evaluate, screenshotPng, sleep, startChrome, startVite, waitFor } from './wspolne.mjs';
const [nazwa = 'ruch', sposoby = 'szybkie'] = process.argv.slice(2), OUT = `.tmp/swiatlo-odbite/chrome/${nazwa}`; mkdirSync(OUT, { recursive: true });
const { server, base } = await startVite(5474), chrome = await startChrome({ width: 1280, height: 720 }), logs = await attachLogs(chrome), ev = (e, t = 60000) => evaluate(chrome.cdp, e, t);
let padlo = false;
const klaw = (type, code) => chrome.cdp.send('Input.dispatchKeyEvent', { type, code, key: code.slice(3).toLowerCase(), windowsVirtualKeyCode: code.charCodeAt(3) });
try {
  await chrome.cdp.send('Page.navigate', { url: `${base}/dema/swiatlo-odbite.html?czysto=1` });
  if (!await waitFor(chrome.cdp, 'window.__odbite && (window.__odbite.ready || window.__odbite.error)', 200000, 300)) throw Error('demo nie wstało');
  const blad = await ev('window.__odbite.error'); if (blad) throw Error(blad);
  await ev(`__odbite.ustaw({ pora: 'noc', porownanie: 'nowe', widok: 0 }), 1`); await ev('__odbite.klatki(100).then(() => 1)');
  for (const sp of sposoby.split(',')) for (const [m, k] of [['z daleka', { x: -300, y: -200, el: 26, d: 700, kurs: 0.3 }], ['przy ulicy', { x: 500, y: 60, el: 22, d: 180, kurs: 0.1 }]]) {
    await ev(`__odbite.ustaw({ sposob: '${sp}', widok: 3, kamera: ${JSON.stringify(k)} }), 1`); await ev('__odbite.klatki(150).then(() => 1)');
    await ev(`(() => { const w = window.__slad = [], st = __odbite.stan; let n0 = st.nr, t0 = performance.now(); window.__sluch = setInterval(() => { const t = performance.now(), s = __odbite.srodek; w.push([Math.round(t - t0), st.nr - n0, Math.round(s.x), Math.round(s.y), ...st.poziomy.map((p) => Math.round(Math.hypot(p.x - s.x, p.y - s.y)))]); }, 250); return 1; })()`);
    await chrome.cdp.send('Profiler.enable'); await chrome.cdp.send('Profiler.setSamplingInterval', { interval: 400 }); await chrome.cdp.send('Profiler.start');
    await klaw('keyDown', 'KeyW'); await sleep(3000); await screenshotPng(chrome.cdp, `${OUT}/${sp}-${m.replace(' ', '-')}-wruchu.png`); await sleep(400); await klaw('keyUp', 'KeyW');
    const { profile } = await chrome.cdp.send('Profiler.stop'), slad = await ev('clearInterval(window.__sluch), window.__slad'), po = await ev('__odbite.klatki(1).then(() => performance.now())');
    const q = await ev('__odbite.stats()');
    console.log(`== ${sp}, ${m}: krok kostki ${q.siatka.bok} m, procesor na światło ${q.procesorMs} ms, rysunków ${q.rysunkow}, przebudów ${q.przebudow}`);
    console.log('ms, klatek, środek x y, o ile w tyle poziomy 0 1 2 [m]:', slad.map((v) => v.join(' ')).join(' | '));
    // czas własny i łączny funkcji
    const wez = new Map(profile.nodes.map((n) => [n.id, n])), wl = new Map(), dt = profile.timeDeltas; profile.samples.forEach((id, i) => wl.set(id, (wl.get(id) || 0) + dt[i] / 1000));
    const laczny = new Map(), idz = (n, stos) => { const f = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber + 1}`; let s = wl.get(n.id) || 0; const nowy = !stos.has(f); if (nowy) stos.add(f); for (const c of n.children || []) s += idz(wez.get(c), stos); if (nowy) { stos.delete(f); laczny.set(f, (laczny.get(f) || 0) + s); } return s; };
    const razem = idz(profile.nodes[0], new Set()), klatek = slad.at(-1)[1];
    console.log(`czas ${razem.toFixed(0)} ms, klatek ${klatek}; łącznie na klatkę [ms]:`); console.log([...laczny].sort((a, b) => b[1] - a[1]).slice(0, 34).map(([f, v]) => `${(v / klatek).toFixed(2)} ${f}`).join('\n'));
  }
} catch (e) { console.log('PADŁO', e.stack); padlo = true; }
finally { const b = logs.errors(); for (const l of b.slice(0, 6)) console.log('BŁĄD', l.slice(0, 600)); console.log('błędów', b.length); await chrome.close(); await server.close(); }
process.exit(padlo ? 1 : 0);
