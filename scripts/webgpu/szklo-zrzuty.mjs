// SZKŁO W GRZE — zrzuty i koszt (gra w Chrome headless, własny Vite; reguła `szklo`).
//
//   node scripts/webgpu/szklo-zrzuty.mjs [--out .tmp/szklo/zrzuty] [--rozm 1600x900] [--sceny slonce,cien,tla,warianty,trafienia,koszt]
//
// Obiekt próbny (F2 „Próba szkła” → lecę próbką) w otwartej przestrzeni przy Ziemi, stocznia ringu wyłączona.
//   slonce     — kamera gry 40° i wolna z kilku stron; cien — to samo w umbrze Ziemi; tla — szyba na tle pustego nieba i Słońca;
//   warianty   — przełącznik F2 „Szkło”; trafienia — ten sam kadr przed ostrzałem, tuż po i później;
//   ring       — (sama, osobne uruchomienie) oranżerie ringu Terra Novy: szkło nowe i dawne w trzech podejściach, koszt;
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
const limit = setTimeout(async () => { console.error('LIMIT CZASU'); try { await chrome.close(); await server.close(); } catch { /* */ } process.exit(3); }, 420000); limit.unref();
const { cdp } = chrome; await attachLogs(chrome);
const json = async (w, t = 60000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(3); };
const zrzut = async (n) => { await screenshotPng(cdp, join(out, `${n}.png`)); raport.zrzuty.push(n); };
const wolna = async (az, kat, zoom, przes = [0, 0, 0]) => {   // przes od środka próbki, także gdy stoi obok gracza
  const d = await json(`(() => { const F = ${HAK}.wnetrze.okr3d.fiz, p = ${PROBKA}.okret.model.bodies[0].pos, g = F.gracz.model.bodies[0].pos; return [p.x - g.x, p.y - g.y, p.z - g.z]; })()`);
  return json(`${HAK}.kamera({ tryb: 'wolna', az: ${az}, kat: ${kat}, zoom: ${zoom}, przes: [${przes.map((v, i) => v + d[i])}] })`);
};
const gra = (zoom) => json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom} })`);
const PROBKA = `${HAK}.wnetrze.okr3d.obrazy.find((o) => o.okret.d.klucz === 'proba-szkla')`;
const stanSzyb = () => json(`(() => { const o = ${PROBKA}, s = o.partie.szyby; return s ? { siatka: s.siatka.visible, zlom: s.zlom ? s.zlom.siatka?.visible ?? null : null, lod: o.partie.lod } : null; })()`);
try {
  const t0 = Date.now(), RING = SCENY.includes('ring'), OBOK = SCENY.includes('trafienia');   // strzał testowy pomija okręt gracza: próbka stoi obok
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&${RING ? 'planeta21=ring&podejscieC=OGRODY' : `probaSzkla=${args.proba || (OBOK ? 'obok' : 'gracz')}&stoczniaKlocki=wylaczona`}${args.query ? '&' + args.query : ''}` });
  for (;;) {
    let s = null; try { s = await json(`(() => { const h = ${HAK}; return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null; })()`, 20000); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) break;
    if (Date.now() - t0 > 300000) throw new Error('strona nie wstała');
    await sleep(400);
  }
  raport.startMs = Date.now() - t0;
  await json(`(document.body.classList.add('bez-hud'), 1)`);
  const q = (t, p) => { const a = [...t].sort((x, y) => x - y); return +a[Math.floor(a.length * p)].toFixed(3); };
  // czas karty na zmianę: `przelacz(1 | 0)` — ze szkłem i bez (albo nowe / dawne)
  const koszt = async (przelacz) => {
    const P = { 1: [], 0: [] }, R = {};
    for (let r = 0; r < Number(args.rundy || 4); r++) for (const w of r % 2 ? [0, 1] : [1, 0]) {
      await przelacz(w); await czekaj(400);
      for (let i = 0; i < 14; i++) { await sleep(90); const k = await json(`(() => { const C = ${HAK}.wnetrze.Core3D, t = C.lastFrameRenderInfo?.total; return [C.gpuFrameMs, t?.calls, t?.triangles]; })()`); P[w].push(k[0]); R[w] = k.slice(1); }
    }
    await przelacz(1);
    return { ze: { mediana: q(P[1], .5), dolny: q(P[1], .1), rysunki: R[1] }, bez: { mediana: q(P[0], .5), dolny: q(P[0], .1), rysunki: R[0] } };
  };
  const pokaz = (w) => json(`(() => { const s = ${PROBKA}.partie.szyby.siatka; s.layers.mask = ${w} ? 1 : 0; return 1; })()`);
  if (RING) {
    const szklo = (v) => json(`(${HAK}.przelaczniki.ustaw('szkloRingu', '${v}'), 1)`);
    for (const pod of (args.podejscia || 'OGRODY,WIECZOR,DEPTAK').split(',')) {
      if (pod !== 'OGRODY') { await json(`${HAK}.ustaw({ pauza: false })`); await json(`(${HAK}.przelaczniki.ustaw('podejscieC', '${pod}'), 1)`); }
      await czekaj(3500); await json(`${HAK}.ustaw({ pauza: true })`); await czekaj(300);
      for (const v of ['nowe', 'dawne']) { await szklo(v); await klatki(6); await zrzut(`6-ring-${pod}-${v}`); }
      raport[pod] = await json(`${HAK}.stocznia.miasto().szklo.siatki.map((s) => [s.name, s.visible, s.geometry.instanceCount])`);
      if (pod === 'OGRODY') { raport.kosztRingu = await koszt((w) => szklo(w ? 'nowe' : 'dawne')); console.log('koszt ringu nowe / dawne', JSON.stringify(raport.kosztRingu)); }
    }
  } else {
  const kule = await json(`${HAK}.kule()`), E = kule.find((k) => k.id === 'earth'), S = kule.find((k) => /sun|slonce/i.test(k.id)) || { x: 6e7, y: 6e7 };
  // kierunek od Słońca (scena: y w górę), miejsce w słońcu z boku planety i w umbrze za nią
  const dl = Math.hypot(E.x - S.x, E.y - S.y), ux = (E.x - S.x) / dl, uy = -(E.y - S.y) / dl;
  const kursOd = Math.atan2(uy, ux), azSlonca = Math.atan2(-uy, -ux) * 180 / Math.PI;   // kamera: stopnie, 0 = patrzy na północ
  raport.kule = { E, S, azSlonca };
  const jasno = async () => { await json(`${HAK}.ustawGracza('earth', ${-ux * 9e4 - uy * 9e4}, ${-uy * 9e4 + ux * 9e4}, 0, 0)`); await czekaj(500); };
  const ciemno = async () => { await json(`${HAK}.ustawGracza('earth', ${ux * E.R * 2.2}, ${uy * E.R * 2.2}, 0, 0)`); await czekaj(500); };
  const maly = async (n, p) => { await czekaj(350); await zrzut(`${p}-${n}`); };
  await jasno();
  if (OBOK) { for (let i = 0; i < 60 && !await json(`!!${PROBKA}`); i++) await czekaj(200); await json(`(${HAK}.przelaczniki.ustaw('tarcze', 'wyl'), 1)`); await czekaj(600); }
  raport.szyby = await stanSzyb();
  raport.siatkiOkretow = await json(`${HAK}.wnetrze.okr3d.obrazy.map((o) => [o.okret.d.klucz, !!o.partie.szyby, o.partie.grupa.children.length])`);
  if (SCENY.includes('slonce')) {
    await gra(2.6); await maly('gra40', '1-slonce');
    await wolna(28, 58, 3.2); await maly('wolna58', '1-slonce');
    await wolna(-132, 62, 7, [30, 0, 10]); await maly('blisko', '1-slonce');
    await wolna(-90, 74, 3.6); await maly('wzdluz', '1-slonce');
  }
  if (SCENY.includes('tla')) {                       // oko nisko: szyba na tle pustki, a potem pod słońce
    await wolna(12, 86, 3.4, [0, 0, 20]); await maly('pustka', '2-tla');
    await wolna(azSlonca + 90, 80, 3.4, [0, 0, 20]); await maly('slonceA', '2-tla');
    await wolna(azSlonca - 90, 86, 3.4, [0, 0, 20]); await maly('slonceB', '2-tla');
  }
  if (SCENY.includes('warianty')) for (const v of ['czyste', 'przydymione', 'lustrzane']) {
    await json(`(${HAK}.przelaczniki.ustaw('szklo', '${v}'), 1)`); await wolna(28, 56, 4); await maly(v, '3-wariant');
  }
  await json(`(${HAK}.przelaczniki.ustaw('szklo', 'czyste'), 1)`);
  if (SCENY.includes('warianty')) { await klatki(4); await pokaz(0); await klatki(4); await zrzut('3-wariant-bez-szkla'); await pokaz(1); }
  if (SCENY.includes('koszt')) {
    await wolna(28, 45, 4.2); await czekaj(600);
    raport.koszt = await koszt(pokaz);
    console.log('koszt', JSON.stringify(raport.koszt));
  }
  if (SCENY.includes('cien')) {
    await ciemno(); raport.cienWid = await json(`(() => { const p = ${PROBKA}.okret.model.bodies[0].pos; return ${HAK}.swiatlo.widocznoscFizyki(p.x, p.y, p.z); })()`);
    await gra(2.6); await maly('gra40', '4-cien'); await wolna(28, 58, 3.2); await maly('wolna58', '4-cien');
    await jasno();
  }
  if (SCENY.includes('trafienia')) {
    const kadr = (n) => zrzut(`5-trafienie-${n}`), strzaly = raport.strzaly = [];
    // przesunięcia i kąt kamery w osiach kadłuba (próbka stoi obrócona)
    const osie = () => json(`(() => { const R = ${PROBKA}.okret.model.ramaM.R; return [R[0], R[1], R[3], R[4]]; })()`);
    const swiat = (R, x, y) => [R[0] * x + R[1] * y, R[2] * x + R[3] * y];
    const strzal = async (bron, x, y) => { const [dx, dy] = swiat(await osie(), x, y); strzaly.push(await json(`${HAK}.strzal('${bron}', { cel: 'proba-szkla', dx: ${dx}, dy: ${dy} })`)); };
    const ujecie = async () => { const R = await osie(); return wolna(Math.atan2(R[2], R[0]) * 180 / Math.PI + 24, 50, 5, [...swiat(R, 0, 5), 0]); };
    const stan = () => json(`(() => { const o = ${PROBKA}, T = o.okret.stan; return { wolne: (T.wolne || []).length, zlom: o.partie.szyby?.zlom?.siatka?.visible ?? null }; })()`);
    await ujecie(); await czekaj(500); await kadr('0-przed');
    for (const [x, y] of [[-60, 25], [-20, 30], [30, 25]]) await strzal('lekka', x, y);
    await czekaj(600); await ujecie(); await klatki(2); await kadr('1-lekka'); strzaly.push(await stan());
    await strzal('ciezka', -40, 10); await klatki(5); await kadr('2-ciezka'); await czekaj(350); await ujecie(); await klatki(2); await kadr('3-po-chwili'); strzaly.push(await stan());
    await strzal('rakieta', 80, 30); await czekaj(500); await ujecie(); await klatki(2); await kadr('4-rakieta'); strzaly.push(await stan());
    await czekaj(1200); await ujecie(); await klatki(2); await kadr('5-odlot');
    raport.poTrafieniach = await stanSzyb();
  }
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
