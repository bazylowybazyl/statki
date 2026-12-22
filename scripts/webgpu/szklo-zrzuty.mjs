// SZKŁO W GRZE — zrzuty i koszt (gra w Chrome headless, własny Vite; reguła `szklo`).
//
//   node scripts/webgpu/szklo-zrzuty.mjs [--out .tmp/szklo/zrzuty] [--rozm 1600x900] [--sceny slonce,cien,tla,warianty,trafienia,koszt]
//
// Obiekt próbny (F2 „Próba szkła” → lecę próbką) w otwartej przestrzeni przy Ziemi, stocznia ringu wyłączona.
//   slonce     — kamera gry 40° i wolna z kilku stron; cien — to samo w umbrze Ziemi; tla — szyba na tle pustego nieba i Słońca;
//   warianty   — przełącznik F2 „Szkło”; trafienia — ten sam kadr przed ostrzałem, tuż po i później;
//   koszt      — czas karty i liczba rysunków tej samej pozy ze szkłem i bez, na zmianę (`--rundy`).
// Kod wyjścia 1: błąd strony / konsoli albo pipeline skompilowany w klatce po starcie. Wynik: <out>/*.png, raport.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), out = join(repo, args.out || '.tmp/szklo/zrzuty'), HAK = 'window.__gra';
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const SCENY = String(args.sceny || 'slonce,cien,tla,warianty,trafienia').split(',');
mkdirSync(out, { recursive: true });
const raport = { czas: new Date().toISOString(), sceny: SCENY, zrzuty: [], bledy: [] };
const { server, base } = await startVite(5800 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H, takt: true });
const limit = setTimeout(async () => { console.error('LIMIT CZASU'); try { await chrome.close(); await server.close(); } catch { /* */ } process.exit(3); }, 280000); limit.unref();
const { cdp } = chrome; await attachLogs(chrome);
const json = async (w, t = 60000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(3); };
const zrzut = async (n) => { await screenshotPng(cdp, join(out, `${n}.png`)); raport.zrzuty.push(n); };
const wolna = (az, kat, zoom, przes = [0, 0, 0]) => json(`${HAK}.kamera({ tryb: 'wolna', az: ${az}, kat: ${kat}, zoom: ${zoom}, przes: [${przes}] })`);
const gra = (zoom) => json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom} })`);
const RAD = Math.PI / 180;
const stanSzyb = () => json(`(() => { const o = ${HAK}.wnetrze.okr3d.obrazGracza(), s = o.partie.szyby; return s ? { siatka: s.siatka.visible, zlom: s.zlom ? s.zlom.siatka?.visible ?? null : null, lod: o.partie.lod } : null; })()`);
try {
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?probaSzkla=${args.proba || 'gracz'}&stoczniaKlocki=wylaczona${args.query ? '&' + args.query : ''}` });
  for (;;) {
    let s = null; try { s = await json(`(() => { const h = ${HAK}; return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null; })()`, 20000); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) break;
    if (Date.now() - t0 > 150000) throw new Error('strona nie wstała');
    await sleep(400);
  }
  raport.startMs = Date.now() - t0;
  await json(`(document.body.classList.add('bez-hud'), 1)`);
  const kule = await json(`${HAK}.kule()`), E = kule.find((k) => k.id === 'earth'), S = kule.find((k) => /sun|slonce/i.test(k.id)) || { x: 6e7, y: 6e7 };
  // kierunek od Słońca (scena: y w górę), miejsce w słońcu z boku planety i w umbrze za nią
  const dl = Math.hypot(E.x - S.x, E.y - S.y), ux = (E.x - S.x) / dl, uy = -(E.y - S.y) / dl;
  const kursOd = Math.atan2(uy, ux), azSlonca = Math.atan2(-uy, -ux);
  raport.kule = { E, S, azSlonca };
  const jasno = async () => { await json(`${HAK}.ustawGracza('earth', ${-ux * 9e4 - uy * 9e4}, ${-uy * 9e4 + ux * 9e4}, 0, 0)`); await czekaj(500); };
  const ciemno = async () => { await json(`${HAK}.ustawGracza('earth', ${ux * E.R * 2.2}, ${uy * E.R * 2.2}, 0, 0)`); await czekaj(500); };
  const maly = async (n, p) => { await czekaj(350); await zrzut(`${p}-${n}`); };
  await jasno();
  raport.szyby = await stanSzyb();
  if (SCENY.includes('slonce')) {
    await gra(2.6); await maly('gra40', '1-slonce');
    await wolna(0.5, 58 * RAD, 4.2); await maly('wolna58', '1-slonce');
    await wolna(-2.3, 50 * RAD, 6, [40, 0, 40]); await maly('blisko', '1-slonce');
    await wolna(1.57, 74 * RAD, 4); await maly('wzdluz', '1-slonce');
  }
  if (SCENY.includes('tla')) {                       // oko nisko: szyba na tle pustki, a potem pod słońce
    await wolna(0.2, 86 * RAD, 4.5, [0, 0, 60]); await maly('pustka', '2-tla');
    await wolna(azSlonca - Math.PI / 2 + Math.PI, 86 * RAD, 4.5, [0, 0, 50]); await maly('slonceA', '2-tla');
    await wolna(azSlonca - Math.PI / 2, 86 * RAD, 4.5, [0, 0, 50]); await maly('slonceB', '2-tla');
  }
  if (SCENY.includes('warianty')) for (const v of ['czyste', 'przydymione', 'lustrzane']) {
    await json(`(${HAK}.przelaczniki.ustaw('szklo', '${v}'), 1)`); await wolna(0.5, 52 * RAD, 4.6); await maly(v, '3-wariant');
  }
  await json(`(${HAK}.przelaczniki.ustaw('szklo', 'czyste'), 1)`);
  if (SCENY.includes('koszt')) {
    await wolna(0.5, 45 * RAD, 4.2); await czekaj(600);
    const pokaz = (w) => json(`(() => { const s = ${HAK}.wnetrze.okr3d.obrazGracza().partie.szyby.siatka; s.layers.mask = ${w} ? 1 : 0; return 1; })()`);
    const P = { 1: [], 0: [] }, R = {};
    for (let r = 0; r < Number(args.rundy || 4); r++) for (const w of r % 2 ? [0, 1] : [1, 0]) {
      await pokaz(w); await czekaj(400);
      for (let i = 0; i < 14; i++) { await sleep(90); const k = await json(`(() => { const C = ${HAK}.wnetrze.Core3D; return [C.gpuFrameMs, C.lastFrameRenderInfo?.total?.drawCalls, C.lastFrameRenderInfo?.total?.triangles]; })()`); P[w].push(k[0]); R[w] = k.slice(1); }
    }
    await pokaz(1);
    const q = (t, p) => { const a = [...t].sort((x, y) => x - y); return +a[Math.floor(a.length * p)].toFixed(3); };
    raport.koszt = { ze: { mediana: q(P[1], .5), dolny: q(P[1], .1), rysunki: R[1] }, bez: { mediana: q(P[0], .5), dolny: q(P[0], .1), rysunki: R[0] } };
    console.log('koszt', JSON.stringify(raport.koszt));
  }
  if (SCENY.includes('cien')) {
    await ciemno(); raport.cienWid = await json(`${HAK}.swiatlo.widocznoscFizyki(0, 0, 0)`);
    await gra(2.6); await maly('gra40', '4-cien'); await wolna(0.5, 58 * RAD, 4.2); await maly('wolna58', '4-cien');
    await jasno();
  }
  if (SCENY.includes('trafienia')) {
    const kadr = async (n) => { await zrzut(`5-trafienie-${n}`); };
    await wolna(0.5, 52 * RAD, 4.6); await czekaj(500); await kadr('0-przed');
    const cel = args.proba === 'obok' ? 'proba-szkla' : 'proba-szkla';
    for (const [dx, dy] of [[-40, 10], [60, -20]]) await json(`${HAK}.strzal('ciezka', { cel: '${cel}', dx: ${dx}, dy: ${dy} })`);
    await klatki(8); await kadr('1-tuz-po'); await czekaj(500); await kadr('2-pol-sekundy');
    await json(`${HAK}.strzal('rakieta', { cel: '${cel}', dx: 10, dy: 0 })`); await czekaj(900); await kadr('3-rakieta');
    raport.poTrafieniach = await stanSzyb();
  }
  const st = await json(`(() => { const s = ${HAK}.stats(); return { sync: s.pipelineSync, bledy: s.bledy, uwagi: s.uwagi }; })()`);
  raport.stats = st; if (st.sync > 0) raport.bledy.push(`pipeline'y synchroniczne: ${st.sync}`); raport.bledy.push(...(st.bledy || []));
} catch (e) { raport.bledy.push(String(e?.stack || e)); } finally {
  raport.logi = (chrome.logs || []).filter((l) => /^\[(error|exception|warn)/i.test(l)).slice(0, 30);
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close(); await server.close();
}
console.log(JSON.stringify({ start: raport.startMs, szyby: raport.szyby, cien: raport.cienWid?.lum, stats: raport.stats, po: raport.poTrafieniach, zrzuty: raport.zrzuty.length }).slice(0, 1500));
console.log('logi', raport.logi.map((l) => l.slice(0, 260)).join('\n')); if (raport.bledy.length) console.log('BŁĘDY', raport.bledy.join('\n').slice(0, 2500));
process.exit(raport.bledy.length ? 1 : 0);
