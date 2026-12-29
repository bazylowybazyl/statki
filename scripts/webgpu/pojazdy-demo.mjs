// scripts/webgpu/pojazdy-demo.mjs
//
// Narzędzie dema pojazdów miasta (`dema/pojazdy-miasta.html`): pomiar i kadry w jednym Chrome (kolejka na cały komputer).
//   node scripts/webgpu/pojazdy-demo.mjs [--pomiar] [--kadry] [--out .tmp/pojazdy-miasta/demo] [--port 5661]
// Pomiar: 1000 i 5000 egzemplarzy, kamera budownicza, ulica i całe miasto w kadrze; czas karty z pojazdami i bez nich na tej samej scenie, czas
// procesora (ruch, układanie partii, rysunek), rysunki, trójkąty, potoki tworzone w klatce (ma być 0). Wynik: pomiar.json.
// Kadry: plansza modeli, poziomy szczegółu, każdy model z bliska, ulica i kamera budownicza, dzień i noc.
// Kod wyjścia 1: błąd strony albo potok w klatce.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { attachLogs, evaluate, startChrome, startVite, waitFor } from './wspolne.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
const OUT = arg('out', '.tmp/pojazdy-miasta/demo'), pomiar = !!arg('pomiar', false), kadry = !!arg('kadry', false) || !pomiar; mkdirSync(OUT, { recursive: true });
const { server, base } = await startVite(+arg('port', 5661)); let chrome, zle = false; const W = 1920, H = 1080;
try {
  chrome = await startChrome({ width: W, height: H }); const { cdp } = chrome, logi = await attachLogs(chrome);
  const otworz = async (q) => { await cdp.send('Page.navigate', { url: 'about:blank' }); await cdp.send('Page.navigate', { url: `${base}/dema/pojazdy-miasta.html?czysto=1${q}` }); await waitFor(cdp, 'window.__pojazdy?.ready || window.__pojazdy?.error', 120000); const e = await evaluate(cdp, 'window.__pojazdy?.error || null'); if (e) throw new Error(e); };
  const js = (k) => evaluate(cdp, `(async () => { const h = __pojazdy, D = Math.PI / 180, spij = (ms) => new Promise((r) => setTimeout(r, ms)); ${k} })()`);

  if (pomiar) {
    const wyn = [];
    for (const ruch of ['tysiac', 'piec']) {
      await otworz(`&ruch=${ruch}&gpuCzas=1`);
      for (const widok of ['budownicza', 'ulica', 'calosc']) for (const pora of ['dzien', 'noc']) {
        const w = await js(`h.ustawPore('${pora}'); if ('${widok}' === 'calosc') h.kadr({ x: 0, y: 0, z: 0, d: ${ruch === 'piec' ? 3300 : 1500}, az: -90 * D, el: 48 * D }); else { h.S.bezPlynnosci = false; h.widok('${widok}', true); } await spij(700);
          const mierz = async (jest) => { h.poj.grupa.visible = jest; await spij(250); h.gpu.length = 0; const k0 = h.S.klatki, t0 = performance.now(); await spij(1500); const g = [...h.gpu].sort((a, b) => a - b); return { gpu: g.length ? +g[g.length >> 1].toFixed(3) : null, gpu95: g.length ? +g[Math.floor(g.length * 0.95)].toFixed(3) : null, klatek: Math.round((h.S.klatki - k0) / (performance.now() - t0) * 1000) }; };
          const bez = await mierz(false), z = await mierz(true), s = h.stats(); return { ruch: '${ruch}', widok: '${widok}', pora: '${pora}', egzemplarze: s.egzemplarze, wKadrze: s.wKadrze, poziomy: s.poziomy, rysunki: s.rysunki, trojkaty: Math.round(s.trojkaty), msRuchu: s.msRuchu, msPartii: s.msPartii, msRysunku: s.msRysunku, gpuBez: bez.gpu, gpuZ: z.gpu, gpuZ95: z.gpu95, gpuPojazdow: bez.gpu !== null ? +(z.gpu - bez.gpu).toFixed(3) : null, klatek: z.klatek, sync: s.sync, syncNazwy: s.syncNazwy, bledy: s.bledy };`);
        wyn.push(w); console.log(JSON.stringify(w)); if (w.sync || w.bledy.length) zle = true;
      }
    }
    writeFileSync(join(OUT, 'pomiar.json'), JSON.stringify({ rozmiar: [W, H], wyn }, null, 1));
  }

  if (kadry) {
    await otworz('');
    const zapisz = async (nazwa, ujecia, kol = 1, w = W, h = H) => { const b64 = await js(`const u = (${ujecia})(h, D); const b = await h.arkusz(u, ${kol}, ${w}, ${h}); const t = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < t.length; i += 32768) s += String.fromCharCode(...t.subarray(i, i + 32768)); return btoa(s);`); writeFileSync(join(OUT, nazwa + '.png'), Buffer.from(b64, 'base64')); console.log(nazwa); };
    const ul = '({ x, y, d, az, el }) => ({ x, y, z: h.U().wysokosc(x, y) + 1, d, az: az * D, el: el * D })';
    for (const pora of ['dzien', 'noc']) {
      await js(`h.naScene('ulica'); h.ustawPore('${pora}'); await spij(400);`);
      await zapisz(`budownicza-${pora}`, `(h, D) => [(${ul})({ x: 20, y: 10, d: 430, az: -90, el: 42 })]`); await zapisz(`skrzyzowanie-${pora}`, `(h, D) => [(${ul})({ x: 84, y: 0, d: 150, az: -100, el: 40 })]`);
      await zapisz(`ulica-${pora}`, `(h) => [['rodzinny', -0.6, 0.17], ['sportowy', 0.65, 0.15], ['autobus', -0.55, 0.2], ['lotny', -0.7, 0.30], ['aerotaxi', 0.7, 0.35], ['patrol', -0.7, 0.36]].map(([n, az, el]) => ({ slot: h.wolny(n, az), az, el }))`, 2, 960, 540);
      await js(`h.naScene('plansza', 'modele'); await spij(300);`);
      await zapisz(`plansza-${pora}`, '(h, D) => [{ x: h.PL.x, y: h.PL.y + h.PL.sr[1] - 0.6, z: 0.7, d: h.PL.zas * 1.36, az: -90 * D, el: 34 * D }]');
      await zapisz(`modele-${pora}`, '(h, D) => h.PL.sloty.slice().sort((a, b) => a.m.numer - b.m.numer).map((p, i) => ({ slot: p.slot, az: i % 2 ? -2.5 : -0.62, el: 0.24, sam: 1 }))', 3, 800, 450);
      await zapisz(`plansza-z-budowniczej-${pora}`, '(h, D) => [{ x: h.PL.x, y: h.PL.y + h.PL.sr[1], z: 0.7, d: 430, az: -90 * D, el: 42 * D }]');
    }
    await js(`h.ustawPore('dzien'); h.naScene('plansza', 'poziomy'); await spij(300);`); await zapisz('poziomy', '(h, D) => [{ x: h.PL.x, y: h.PL.y + h.PL.sr[1], z: 0.7, d: 118, az: -90 * D, el: 48 * D }]', 1, 1600, 2000);
    const s = await js('return h.stats();'); console.log('potoki w klatce', s.sync, s.syncNazwy, 'błędy', s.bledy); if (s.sync || s.bledy.length) zle = true;
  }
  const bl = logi.all().filter((l) => /error|exception/i.test(JSON.stringify(l))); if (bl.length) { console.log('LOGI', JSON.stringify(bl).slice(0, 2000)); }
} catch (e) { zle = true; console.error(e.stack || e); } finally { await chrome?.close?.(); await server.close(); }
process.exit(zle ? 1 : 0);
