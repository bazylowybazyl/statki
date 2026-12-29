// Mruganie klatka po klatce: 90 kolejnych klatek obrazu 480 × 270 (mapa mrugania i pasek kadrów) po skoku w nowe miejsce, w ruchu i na postoju.
//   node scripts/webgpu/swiatlo-odbite-mruga.mjs <nazwa> [strona] [szybkie|dawne] [część nazwy próby]   (mapy w .tmp/swiatlo-odbite/chrome/mruga)
import { mkdirSync, writeFileSync } from 'node:fs';
import { attachLogs, evaluate, startChrome, startVite, waitFor } from './wspolne.mjs';
const [nazwa, strona = 'dema/swiatlo-odbite.html', sp = 'szybkie', tylko = ''] = process.argv.slice(2), { server, base } = await startVite(5474), chrome = await startChrome({ width: 1280, height: 720 }), logs = await attachLogs(chrome), ev = (e, t = 90000) => evaluate(chrome.cdp, e, t);
mkdirSync('.tmp/swiatlo-odbite/chrome/mruga', { recursive: true }); let padlo = false; const wyn = {};
try {
  await chrome.cdp.send('Page.navigate', { url: `${base}/${strona}?czysto=1` });
  if (!await waitFor(chrome.cdp, 'window.__odbite && (window.__odbite.ready || window.__odbite.error)', 200000, 300)) throw Error('demo nie wstało');
  const blad = await ev('window.__odbite.error'); if (blad) throw Error(blad);
  await ev(`(() => { const W = 480, H = 270, k = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = k.getContext('2d', { willReadFrequently: true });
    window.__nagraj = (n, co, krok = 1) => new Promise((ok) => { const kl = [], pasek = Object.assign(document.createElement('canvas'), { width: W * 3, height: H * 2 }), pc = pasek.getContext('2d'), kiedy = [1, 4, 10, 20, 40, n - 1], zr = document.querySelector('#root canvas'); let i = 0, kr = 0; const t0 = performance.now();
      const f = () => { if (kr++ % krok) return void requestAnimationFrame(f); c.drawImage(zr, 0, 0, W, H); const d = c.getImageData(0, 0, W, H).data, L = new Float32Array(W * H); for (let q = 0; q < L.length; q++) L[q] = 0.2126 * d[4 * q] + 0.7152 * d[4 * q + 1] + 0.0722 * d[4 * q + 2]; kl.push(L); { const g = kiedy.indexOf(i); if (g >= 0) pc.drawImage(k, (g % 3) * W, (g > 2 ? 1 : 0) * H); } co?.(i, performance.now() - t0); if (++i < n) requestAnimationFrame(f); else {
        // mruganie: o ile klatka odstaje od średniej sąsiednich (sam ruch i powolne zmiany znikają)
        const m = new Float32Array(W * H), okna = []; let ost = 0; for (let t = 1; t < n - 1; t++) { let s = 0; for (let q = 0; q < W * H; q++) { const v = Math.abs(kl[t][q] - (kl[t - 1][q] + kl[t + 1][q]) / 2); m[q] += v / (n - 2); s += v; } ost += s; if (t % 15 === 0) { okna.push(+(ost / 15 / W / H).toFixed(3)); ost = 0; } }
        const od = [1, 3, 6, 10, 20, 40, 60].filter((t) => t < n).map((t) => { let s = 0; for (let q = 0; q < W * H; q++) s += Math.abs(kl[t][q] - kl[n - 1][q]); return +(s / W / H).toFixed(2); });
        let mx = 0; for (const v of m) mx += v > 2 ? 1 : 0; const id = c.createImageData(W, H); for (let q = 0; q < W * H; q++) { id.data[4 * q] = id.data[4 * q + 1] = id.data[4 * q + 2] = Math.min(255, m[q] * 40); id.data[4 * q + 3] = 255; } c.putImageData(id, 0, 0);
        ok({ mruganie: okna, pikseliMruga: +(100 * mx / W / H).toFixed(2), doKonca: od, msNaKlatke: +((performance.now() - t0) / n).toFixed(1), mapa: k.toDataURL('image/png'), pasek: pasek.toDataURL('image/png') }); } };
      requestAnimationFrame(f); }); return 1; })()`);
  const LAS = { x: 230, y: 190, el: 16, d: 130, kurs: 0.8 }, LAS2 = { x: -260, y: 240, el: 18, d: 140, kurs: 2.2 }, k = (o) => JSON.stringify(o);
  await ev(`__odbite.ustaw({ pora: 'noc', porownanie: 'nowe', widok: 0, sposob: '${sp}', kamera: ${k({ x: 1100, y: 0, el: 25, d: 300, kurs: 0 })} }), 1`); await ev('__odbite.klatki(250).then(() => 1)');
  const N = { 'skok do lasu': `__odbite.ustaw({ kamera: ${k(LAS)} }), __nagraj(90)`, 'postój przy lesie': `__odbite.klatki(250).then(() => __nagraj(90))`, 'obrót przy lesie': `__nagraj(90, (i) => __odbite.ustaw({ kamera: { ...${k(LAS)}, kurs: 0.8 + i * 0.006, d: 130 + i * 0.6 } }))`, 'zaraz po obrocie': `__nagraj(90)`, 'skok do drugiego lasu': `__odbite.ustaw({ kamera: ${k(LAS2)} }), __nagraj(90)` };
  // płynny najazd na bloki, w obrazie i w samym świetle: tu drobne elementy pełzły po ścianach jak deszcz
  for (const [w, o] of [['obraz', 0], ['światło', 1]]) N[`najazd na bloki, ${w}`] = `__odbite.ustaw({ widok: ${o}, kamera: ${k({ x: -260, y: 240, el: 26, d: 170, kurs: 2.2 })} }), __odbite.klatki(200).then(() => __nagraj(90, (i) => __odbite.ustaw({ kamera: { x: -260, y: 240, el: 26, d: 170 - i * 0.9, kurs: 2.2 } })))`;
  N['tuż po najeździe, światło'] = `__nagraj(90)`; N['powrót do obrazu'] = `__odbite.ustaw({ widok: 0 }), __nagraj(6)`;
  // powolne zapalanie i gaszenie: 45 zdjęć co 12 klatek
  N['długi postój pod cytadelą'] = `__odbite.ustaw({ kamera: ${k({ x: 180, y: 160, el: 22, d: 260, kurs: 0.8 })} }), __odbite.klatki(300).then(() => __nagraj(45, null, 12))`;
  for (const [n, e] of Object.entries(N)) if (!tylko || n.includes(tylko)) { const w = await ev(e); writeFileSync(`.tmp/swiatlo-odbite/chrome/mruga/${nazwa}-${n.replaceAll(' ', '-')}.png`, Buffer.from(w.mapa.split(',')[1], 'base64')); writeFileSync(`.tmp/swiatlo-odbite/chrome/mruga/${nazwa}-${n.replaceAll(' ', '-')}-kadry.png`, Buffer.from(w.pasek.split(',')[1], 'base64')); delete w.mapa; delete w.pasek; wyn[n] = w; console.log(nazwa.padEnd(8), n.padEnd(22), JSON.stringify(w)); }
  const st = await ev('__odbite.stats()'); console.log(nazwa.padEnd(8), 'koszt', JSON.stringify({ swiatloKarta: st.swiatloMs, rysowanieKarta: st.rysunek?.p50, procesor: st.procesorMs }));
  const { data } = await chrome.cdp.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`.tmp/swiatlo-odbite/chrome/mruga/${nazwa}-kadr.png`, Buffer.from(data, 'base64'));
} catch (e) { console.log('PADŁO', e.stack); padlo = true; }
finally { const b = logs.errors(); for (const l of b.slice(0, 6)) console.log('BŁĄD', l.slice(0, 500)); console.log('koniec, błędów', b.length); await chrome.close(); await server.close(); }
process.exit(padlo ? 1 : 0);
