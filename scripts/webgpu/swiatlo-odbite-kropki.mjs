// Kropki na ścianach i dachach z bliska, w nocy: ile ich jest, jak długo żyją i dokąd płyną. Kamera stoi, więc wszystko, co się rusza, jest błędem.
//   node scripts/webgpu/swiatlo-odbite-kropki.mjs <nazwa> [strona] [szybkie,dawne]   (kadry w .tmp/swiatlo-odbite/chrome/kropki)
import { mkdirSync, writeFileSync } from 'node:fs';
import { attachLogs, evaluate, startChrome, startVite, waitFor } from './wspolne.mjs';
const [nazwa = 'kropki', strona = 'dema/swiatlo-odbite.html', sposoby = 'szybkie,dawne'] = process.argv.slice(2), OUT = '.tmp/swiatlo-odbite/chrome/kropki'; mkdirSync(OUT, { recursive: true });
const { server, base } = await startVite(5474), chrome = await startChrome({ width: 1280, height: 720 }), logs = await attachLogs(chrome), ev = (e, t = 90000) => evaluate(chrome.cdp, e, t);
let padlo = false;
try {
  await chrome.cdp.send('Page.navigate', { url: `${base}/${strona}?czysto=1` });
  if (!await waitFor(chrome.cdp, 'window.__odbite && (window.__odbite.ready || window.__odbite.error)', 200000, 300)) throw Error('demo nie wstało');
  const blad = await ev('window.__odbite.error'); if (blad) throw Error(blad);
  await ev(`(() => { const W = 640, H = 360;
    // wycinek 640 × 360 ze środka obrazu 1:1, 60 kolejnych klatek
    window.__kropki = (n) => new Promise((ok) => { const k = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = k.getContext('2d', { willReadFrequently: true }), zr = document.querySelector('#root canvas'), ox = (zr.width - W) >> 1, oy = (zr.height - H) >> 1, kl = [], pasek = Object.assign(document.createElement('canvas'), { width: W * 2, height: H * 2 }), pc = pasek.getContext('2d'); let i = 0;
      const f = () => { c.drawImage(zr, ox, oy, W, H, 0, 0, W, H); const d = c.getImageData(0, 0, W, H).data, L = new Float32Array(W * H); for (let q = 0; q < L.length; q++) L[q] = 0.2126 * d[4 * q] + 0.7152 * d[4 * q + 1] + 0.0722 * d[4 * q + 2]; kl.push(L); const g = [0, 8, 16, 24].indexOf(i); if (g >= 0) pc.drawImage(k, (g % 2) * W, (g >> 1) * H); if (++i < n) requestAnimationFrame(f); else {
        // reszta po odjęciu średniej w czasie: same kropki
        const sr = new Float32Array(W * H); let jas = 0; for (const L of kl) for (let q = 0; q < sr.length; q++) sr[q] += L[q] / n; for (const v of sr) jas += v / sr.length;
        const R = kl.map((L) => L.map((v, q) => v - sr[q])); let kropek = 0, moc = 0; for (const r of R) for (const v of r) { if (v > 10) kropek++; moc += Math.abs(v); }
        // dokąd: przesunięcie, przy którym klatka t + krok najlepiej pasuje do klatki t
        const ruch = [4, 8].map((krok) => { let naj = -1, gdzie = [0, 0], zero = 0; for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) { let s = 0; for (let t = 4; t < n - krok; t += 6) { const a = R[t], b = R[t + krok]; for (let y = 8; y < H - 8; y += 2) for (let x = 8; x < W - 8; x += 2) s += a[y * W + x] * b[(y + dy) * W + x + dx]; } if (!dx && !dy) zero = s; if (s > naj) { naj = s; gdzie = [dx, dy]; } } return { krok, gdzie, zgodnosc: +(zero / naj).toFixed(2) }; });
        const mp = c.createImageData(W, H); for (let q = 0; q < W * H; q++) { let m = 0; for (const r of R) m = Math.max(m, r[q]); mp.data[4 * q] = mp.data[4 * q + 1] = mp.data[4 * q + 2] = Math.min(255, m * 5); mp.data[4 * q + 3] = 255; } c.putImageData(mp, 0, 0);
        ok({ jasnosc: +jas.toFixed(1), kropek: +(100 * kropek / n / W / H).toFixed(3), szum: +(moc / n / W / H).toFixed(3), ruch, pasek: pasek.toDataURL('image/png'), mapa: k.toDataURL('image/png') }); } };
      requestAnimationFrame(f); }); return 1; })()`);
  await ev(`__odbite.ustaw({ pora: 'noc', porownanie: 'nowe' }), 1`);
  for (const [m, k] of [['bloki', { x: -260, y: 240, el: 24, d: 95, kurs: 2.2 }], ['ulica', { x: 702, y: 78, el: 26, d: 90, kurs: 0.4 }]]) for (const sp of sposoby.split(',')) {
    await ev(`__odbite.ustaw({ sposob: '${sp}', widok: 1, kamera: ${JSON.stringify(k)} }), 1`); await ev('__odbite.klatki(260).then(() => 1)');
    for (const [w, o] of [['światło', 1], ['obraz', 0]]) { await ev(`__odbite.ustaw({ widok: ${o} }), __odbite.klatki(6).then(() => 1)`); const r = await ev('__kropki(60)'); for (const q of ['pasek', 'mapa']) { writeFileSync(`${OUT}/${nazwa}-${sp}-${m}-${o}-${q}.png`, Buffer.from(r[q].split(',')[1], 'base64')); delete r[q]; } console.log(nazwa.padEnd(8), sp.padEnd(8), m.padEnd(6), w.padEnd(8), JSON.stringify(r)); }
  }
} catch (e) { console.log('PADŁO', e.stack); padlo = true; }
finally { const b = logs.errors(); for (const l of b.slice(0, 6)) console.log('BŁĄD', l.slice(0, 500)); console.log('koniec, błędów', b.length); await chrome.close(); await server.close(); }
process.exit(padlo ? 1 : 0);
